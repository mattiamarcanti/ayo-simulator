-- Migrazione 005: notifiche sul telefono (Web Push).
--
-- Da eseguire UNA VOLTA nel SQL Editor, dopo la 004 e dopo aver pubblicato la Edge Function "push"
-- (supabase/functions/push/index.ts, con "Verify JWT" spento: le istruzioni sono in cima a quel file).
--
-- Come funziona
-- - Il giocatore accende le notifiche in Impostazioni: il telefono dà un indirizzo (endpoint) e due chiavi,
--   salvati in private.push_subscriptions. La riga è legata al dispositivo (player_devices): se l'admin
--   scollega i telefoni o cancella il giocatore sparisce da sola.
-- - Una notifica è una riga in push_messages più una riga in push_queue per ogni telefono. private.push_kick()
--   sveglia la Edge Function, che prende la coda (push_claim), spedisce e riferisce com'è andata (push_done).
-- - Le chiavi del server (VAPID) le crea la Edge Function la prima volta e restano qui: niente chiavi segrete
--   da copiare a mano né nel repository. La funzione si fa riconoscere con un codice segreto creato qui sotto.
-- - Promemoria dell'handshake: ogni sera alle 19 (ora italiana) a chi non l'ha ancora fatto.

begin;

create extension if not exists pg_net with schema extensions;  -- richieste HTTP dal database
create extension if not exists pg_cron with schema pg_catalog; -- lavori a orario

-- Una riga sola: indirizzo della funzione, codice segreto e chiavi VAPID (null finché non le crea la funzione).
create table private.push_config (
  id boolean primary key default true check (id),
  url text not null,
  secret text not null default encode(extensions.gen_random_bytes(32), 'hex'),
  public_key text,
  private_key jsonb
);
insert into private.push_config (url) values ('https://ewegszlhfipkzxnfnadu.supabase.co/functions/v1/push');

-- I telefoni con le notifiche accese. Solo indirizzi dei servizi di notifiche veri (Google, Apple, Mozilla,
-- Microsoft): la funzione manda richieste a questi indirizzi, quindi non devono poter essere qualunque cosa.
create table private.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  auth_uid uuid not null references private.player_devices (auth_uid) on delete cascade,
  endpoint text not null unique check (
    char_length(endpoint) <= 1000
    and endpoint ~ '^https://(fcm\.googleapis\.com|jmt17\.google\.com|([a-z0-9-]+\.)*push\.apple\.com|([a-z0-9-]+\.)*push\.services\.mozilla\.com|([a-z0-9-]+\.)*notify\.windows\.com)/'
  ),
  p256dh text not null check (p256dh ~ '^[A-Za-z0-9_-]{87}$'),
  auth text not null check (auth ~ '^[A-Za-z0-9_-]{22}$'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index push_subscriptions_device_idx on private.push_subscriptions (auth_uid);

create table private.push_messages (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('admin', 'handshake')),
  player_id uuid references public.players (id) on delete cascade, -- null = tutti
  title text not null check (char_length(title) between 1 and 60),
  body text not null check (char_length(body) between 1 and 300),
  ttl int not null default 86400,                                  -- secondi: oltre, non si consegna più
  created_at timestamptz not null default now()
);

create table private.push_queue (
  id uuid primary key default gen_random_uuid(),
  message_id uuid not null references private.push_messages (id) on delete cascade,
  subscription_id uuid references private.push_subscriptions (id) on delete set null,
  attempts int not null default 0,
  claimed_at timestamptz,
  done_at timestamptz,
  status int                                                       -- risposta del servizio (201 = consegnata)
);
create index push_queue_pending_idx on private.push_queue (message_id) where done_at is null;

alter table private.push_config enable row level security;
alter table private.push_subscriptions enable row level security;
alter table private.push_messages enable row level security;
alter table private.push_queue enable row level security;

-- Sveglia la Edge Function (la richiesta parte a fine transazione, quando la coda è già salvata).
create function private.push_kick()
returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_config private.push_config%rowtype;
begin
  select * into v_config from private.push_config;
  perform net.http_post(
    url := v_config.url,
    body := '{}'::jsonb,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-push-secret', v_config.secret),
    timeout_milliseconds := 30000
  );
end
$$;

-- ─── Per il gioco ───────────────────────────────────────────────────────────────────────────────

-- Chiave pubblica con cui il telefono si iscrive. null = non ancora creata: intanto sveglia la funzione,
-- che la crea, e il gioco riprova dopo un attimo.
create function public.push_public_key()
returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_key text;
begin
  select c.public_key into v_key from private.push_config c;
  if v_key is null then
    perform private.push_kick();
  end if;
  return v_key;
end
$$;

-- Accende le notifiche su questo telefono (o aggiorna l'iscrizione: il gioco la rimanda a ogni apertura).
create function public.push_subscribe(p_endpoint text, p_p256dh text, p_auth text)
returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
begin
  if public.current_player_id() is null then
    return jsonb_build_object('ok', false, 'error', 'no_player');
  end if;
  insert into private.push_subscriptions (auth_uid, endpoint, p256dh, auth)
  values (auth.uid(), p_endpoint, p_p256dh, p_auth)
  on conflict (endpoint) do update
    set auth_uid = excluded.auth_uid, p256dh = excluded.p256dh, auth = excluded.auth, updated_at = now();
  -- un dispositivo ha una sola iscrizione buona: l'ultima
  delete from private.push_subscriptions s where s.auth_uid = auth.uid() and s.endpoint <> p_endpoint;
  return jsonb_build_object('ok', true);
end
$$;

-- Spegne le notifiche su questo telefono.
create function public.push_unsubscribe()
returns void
language sql volatile security definer set search_path = ''
as $$
  delete from private.push_subscriptions s where s.auth_uid = auth.uid()
$$;

-- ─── Per la Edge Function ───────────────────────────────────────────────────────────────────────
-- Le può chiamare chiunque, ma senza il codice segreto non rispondono.

create function private.require_push_secret(p_secret text)
returns void
language plpgsql stable security definer set search_path = ''
as $$
begin
  if p_secret is null or not exists (select 1 from private.push_config c where c.secret = p_secret) then
    raise exception 'bad_secret' using errcode = '42501';
  end if;
end
$$;

-- Salva le chiavi VAPID appena create; se ci sono già restano quelle.
create function public.push_store_keys(p_secret text, p_public text, p_private jsonb)
returns void
language plpgsql volatile security definer set search_path = ''
as $$
begin
  perform private.require_push_secret(p_secret);
  update private.push_config c set public_key = p_public, private_key = p_private where c.public_key is null;
end
$$;

-- Le chiavi e le prossime notifiche da spedire. Una notifica presa e mai conclusa si riprova dopo 5 minuti,
-- al massimo 3 volte e non oltre la sua scadenza.
create function public.push_claim(p_secret text, p_limit int default 50)
returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_items jsonb;
begin
  perform private.require_push_secret(p_secret);
  with picked as (
    select q.id
    from private.push_queue q
    join private.push_messages m on m.id = q.message_id
    where q.done_at is null and q.subscription_id is not null and q.attempts < 3
      and (q.claimed_at is null or q.claimed_at < now() - interval '5 minutes')
      and m.created_at + make_interval(secs => m.ttl) > now()
    order by m.created_at
    limit least(greatest(p_limit, 1), 200)
    for update of q skip locked
  ), claimed as (
    update private.push_queue q set claimed_at = now(), attempts = q.attempts + 1
    from picked where q.id = picked.id
    returning q.id, q.message_id, q.subscription_id
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', c.id, 'endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth, 'ttl', m.ttl,
    'payload', jsonb_build_object('title', m.title, 'body', m.body, 'tag', m.kind || '-' || m.id))), '[]')
  into v_items
  from claimed c
  join private.push_messages m on m.id = c.message_id
  join private.push_subscriptions s on s.id = c.subscription_id;

  return (
    select jsonb_build_object('public_key', c.public_key, 'private_key', c.private_key, 'items', v_items)
    from private.push_config c
  );
end
$$;

-- Com'è andata: [{ id, status }]. 404 e 410 = il telefono ha tolto le notifiche: l'iscrizione si cancella.
-- 0 (servizio irraggiungibile), 429 e 5xx restano in coda e si riprovano.
create function public.push_done(p_secret text, p_results jsonb)
returns void
language plpgsql volatile security definer set search_path = ''
as $$
begin
  perform private.require_push_secret(p_secret);
  update private.push_queue q
     set status = r.status,
         done_at = case when r.status = 0 or r.status = 429 or r.status >= 500 then null else now() end
    from jsonb_to_recordset(p_results) as r(id uuid, status int)
   where q.id = r.id;
  delete from private.push_subscriptions s
   using private.push_queue q, jsonb_to_recordset(p_results) as r(id uuid, status int)
   where q.id = r.id and s.id = q.subscription_id and r.status in (404, 410);
end
$$;

-- ─── Lavori a orario ────────────────────────────────────────────────────────────────────────────

-- Promemoria dell'handshake: a chi ha le notifiche accese e oggi non l'ha ancora fatto (secondo l'ultimo
-- salvataggio arrivato online). pg_cron usa l'ora UTC: il lavoro parte alle 17 e alle 18 UTC, e solo quando
-- in Italia sono le 19 fa qualcosa (così va bene con l'ora solare e con quella legale).
create function private.push_handshake_reminder()
returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_now timestamp := now() at time zone 'Europe/Rome';
  v_message uuid;
begin
  -- pulizia: lo storico delle notifiche dura 60 giorni
  delete from private.push_messages m where m.created_at < now() - interval '60 days';

  if extract(hour from v_now) <> 19 then
    return;
  end if;
  if exists (
    select 1 from private.push_messages m
    where m.kind = 'handshake' and (m.created_at at time zone 'Europe/Rome')::date = v_now::date
  ) then
    return;
  end if;

  insert into private.push_messages (kind, title, body, ttl)
  values ('handshake', 'Ayo ti aspetta!', 'Oggi non gli hai ancora fatto l''handshake: fallo entro mezzanotte o la sua felicità scende.', 14400)
  returning id into v_message;

  insert into private.push_queue (message_id, subscription_id)
  select v_message, s.id
  from private.push_subscriptions s
  join private.player_devices d on d.auth_uid = s.auth_uid
  left join public.player_state st on st.player_id = d.player_id
  where not coalesce(st.save -> 'handshakes', '[]'::jsonb)
    @> jsonb_build_array(jsonb_build_object('day', to_char(v_now, 'YYYY-MM-DD')));

  if found then
    perform private.push_kick();
  else
    delete from private.push_messages m where m.id = v_message; -- l'hanno già fatto tutti
  end if;
end
$$;

-- Riprova le notifiche rimaste in coda (servizio irraggiungibile, funzione non partita...).
create function private.push_retry()
returns void
language plpgsql volatile security definer set search_path = ''
as $$
begin
  if exists (
    select 1 from private.push_queue q
    join private.push_messages m on m.id = q.message_id
    where q.done_at is null and q.subscription_id is not null and q.attempts < 3
      and (q.claimed_at is null or q.claimed_at < now() - interval '5 minutes')
      and m.created_at + make_interval(secs => m.ttl) > now()
  ) then
    perform private.push_kick();
  end if;
end
$$;

select cron.schedule('ayo-push-handshake', '0 17,18 * * *', 'select private.push_handshake_reminder()');
select cron.schedule('ayo-push-retry', '*/10 * * * *', 'select private.push_retry()');

-- ─── Per l'admin ────────────────────────────────────────────────────────────────────────────────

-- Manda una notifica a un giocatore (tutti i suoi telefoni) o a tutti (p_player null).
-- Errori: invalid_text, no_devices.
create function public.admin_send_push(p_title text, p_body text, p_player uuid default null)
returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_title text := btrim(coalesce(p_title, ''));
  v_body text := btrim(coalesce(p_body, ''));
  v_message uuid;
  v_devices int;
begin
  perform private.require_admin();
  if char_length(v_title) not between 1 and 60 or char_length(v_body) not between 1 and 300 then
    return jsonb_build_object('ok', false, 'error', 'invalid_text');
  end if;
  if not exists (
    select 1 from private.push_subscriptions s
    join private.player_devices d on d.auth_uid = s.auth_uid
    where p_player is null or d.player_id = p_player
  ) then
    return jsonb_build_object('ok', false, 'error', 'no_devices');
  end if;

  insert into private.push_messages (kind, player_id, title, body)
  values ('admin', p_player, v_title, v_body) returning id into v_message;
  insert into private.push_queue (message_id, subscription_id)
  select v_message, s.id
  from private.push_subscriptions s
  join private.player_devices d on d.auth_uid = s.auth_uid
  where p_player is null or d.player_id = p_player;
  get diagnostics v_devices = row_count;

  perform private.push_kick();
  return jsonb_build_object('ok', true, 'devices', v_devices);
end
$$;

-- Per la scheda Notifiche: se il servizio è pronto, chi le ha accese e le ultime spedite.
create function public.admin_push_info()
returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
begin
  perform private.require_admin();
  return jsonb_build_object(
    'ready', public.push_public_key() is not null, -- se mancano le chiavi, intanto sveglia la funzione
    'players', (
      select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'name', x.name, 'devices', x.devices) order by lower(x.name)), '[]')
      from (
        select p.id, p.name, count(*) as devices
        from private.push_subscriptions s
        join private.player_devices d on d.auth_uid = s.auth_uid
        join public.players p on p.id = d.player_id
        group by p.id, p.name
      ) x
    ),
    'messages', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', m.id, 'kind', m.kind, 'player_id', m.player_id, 'player_name', p.name, 'title', m.title,
        'body', m.body, 'created_at', m.created_at,
        'devices', (select count(*) from private.push_queue q where q.message_id = m.id),
        'delivered', (select count(*) from private.push_queue q where q.message_id = m.id and q.status between 200 and 299)
      ) order by m.created_at desc), '[]')
      from (select * from private.push_messages x order by x.created_at desc limit 20) m
      left join public.players p on p.id = m.player_id
    )
  );
end
$$;

-- ─── Permessi ───────────────────────────────────────────────────────────────────────────────────

revoke execute on function
  public.push_public_key(),
  public.push_subscribe(text, text, text),
  public.push_unsubscribe(),
  public.admin_send_push(text, text, uuid),
  public.admin_push_info(),
  public.push_store_keys(text, text, jsonb),
  public.push_claim(text, int),
  public.push_done(text, jsonb)
from public, anon, authenticated;
grant execute on function
  public.push_public_key(),
  public.push_subscribe(text, text, text),
  public.push_unsubscribe(),
  public.admin_send_push(text, text, uuid),
  public.admin_push_info()
to authenticated;
-- la Edge Function usa la chiave pubblica (anon): la protezione è il codice segreto
grant execute on function
  public.push_store_keys(text, text, jsonb),
  public.push_claim(text, int),
  public.push_done(text, jsonb)
to anon;
revoke execute on all functions in schema private from public;

commit;

-- Prima sveglia: la funzione crea le chiavi VAPID.
select private.push_kick();
