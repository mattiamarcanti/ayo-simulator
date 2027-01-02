-- Ayo Simulator: schema del database su Supabase.
--
-- Da eseguire UNA VOLTA SOLA in un progetto nuovo:
--   Supabase → SQL Editor → New query → incollare tutto il file → Run.
-- È lo schema completo, aggiornato. Le modifiche a un database che esiste già sono in supabase/migrations/
-- (il progetto attuale è partito dalla prima versione di questo file, più le migrazioni dalla 002).
--
-- Identità dei giocatori
-- - Ogni telefono (o browser) entra con un utente anonimo di Supabase Auth (auth.uid()): niente email
--   né password. Va attivato in Authentication → Sign In / Providers → "Allow anonymous sign-ins".
-- - Il giocatore (public.players) è separato dall'utente: un giocatore può avere più dispositivi
--   (private.player_devices), es. Safari e l'app sulla Home, oppure il telefono nuovo.
-- - create_player(nome) crea il giocatore e il suo codice di recupero. Il giocatore il codice non lo
--   vede: lo legge l'amministratore nella vista player_overview, e lo dà a chi cambia telefono.
--   (Il gioco lo riceve e lo tiene nel telefono solo per ricollegarsi da solo se perde la sessione.)
-- - recover_player(nome, codice) collega il dispositivo a un giocatore che esiste già e restituisce il
--   suo salvataggio. Dopo 5 codici sbagliati il recupero di quel nome si blocca per 15 minuti.
-- - private.reset_recovery_code(nome), solo per l'amministratore: codice nuovo (il vecchio non vale più).
-- - Pannello dell'amministratore (pagina admin/ del sito): si entra con email e password di Supabase Auth
--   e si leggono i dati con le funzioni admin_*, che rispondono solo agli utenti in private.admins
--   (vedi l'ultima sezione di questo file).
--
-- Tabelle
-- - player_state: la "foto" attuale, una riga per giocatore (il salvataggio intero più qualche numero
--   copiato in colonne, per ordinare e confrontare).
-- - sessions, game_runs, purchases, level_ups, handshakes, events: lo storico. Il gioco può solo
--   aggiungere righe, mai modificarle o cancellarle (tranne last_active_at e playing delle sessioni).
-- - Ogni riga dello storico ha un id (uuid) creato dal telefono: le righe partono da una coda offline e
--   possono essere rispedite, e con l'id già deciso un doppio invio viene ignorato.
-- - player_id ha come valore predefinito current_player_id(): il gioco non lo manda mai.
-- - Gli id di oggetti, personaggi e minigiochi sono quelli dei file JSON del gioco (i cataloghi non
--   sono nel database).
--
-- Permessi
-- - Supabase di base dà ogni permesso ai ruoli anon e authenticated: qui si toglie tutto e si concede
--   solo il necessario, e su ogni tabella c'è la Row Level Security (ognuno vede solo le sue righe).
-- - Le viste player_overview (col codice di recupero) e daily_activity sono solo per l'amministratore
--   (dashboard di Supabase).
-- - Le classifiche si leggono con le funzioni leaderboard() (un minigioco: solo nome, punteggio e
--   moltiplicatore della felicità),
--   ayodoku_times() e kart_times() (nome e miglior tempo) e
--   aura_leaderboard() (tutti i giocatori: nome, punti aura e vestiti di Ayo).

create extension if not exists pgcrypto with schema extensions; -- gen_random_bytes per i codici

-- Schema non esposto dalle API: ci arrivano solo le funzioni del database.
create schema if not exists private;
revoke all on schema private from public;


-- ─── Giocatori e dispositivi ────────────────────────────────────────────────────────────────────

create table public.players (
  id uuid primary key default gen_random_uuid(),
  name text not null check (
    name = btrim(name) and char_length(name) between 2 and 16 and name !~ '[[:cntrl:]]'
  ),
  created_at timestamptz not null default now()
);
-- nomi unici senza distinguere maiuscole e minuscole ("Ayo" e "ayo" sono lo stesso nome)
create unique index players_name_key on public.players (lower(name));

-- quale giocatore usa ogni utente anonimo (cioè ogni dispositivo)
create table private.player_devices (
  auth_uid uuid primary key references auth.users (id) on delete cascade,
  player_id uuid not null references public.players (id) on delete cascade,
  linked_at timestamptz not null default now()
);
create index player_devices_player_idx on private.player_devices (player_id);

-- codice di recupero (lo vede solo l'amministratore) e tentativi sbagliati
create table private.player_secrets (
  player_id uuid primary key references public.players (id) on delete cascade,
  code text not null,
  failed_attempts int not null default 0,
  locked_until timestamptz,
  updated_at timestamptz not null default now()
);

-- Il giocatore del dispositivo che fa la richiesta (null se non ne ha ancora uno).
create function public.current_player_id()
returns uuid
language sql stable security definer set search_path = ''
as $$
  select d.player_id from private.player_devices d where d.auth_uid = auth.uid()
$$;

-- Codice di recupero, es. "K7QM-2XPA-H9RD": 12 caratteri senza quelli che si confondono (0/O, 1/I/L).
create function private.make_recovery_code()
returns text
language plpgsql volatile set search_path = ''
as $$
declare
  v_chars constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  v_bytes bytea := extensions.gen_random_bytes(12);
  v_code text := '';
begin
  for i in 0..11 loop
    if i > 0 and i % 4 = 0 then
      v_code := v_code || '-';
    end if;
    v_code := v_code || substr(v_chars, get_byte(v_bytes, i) % char_length(v_chars) + 1, 1);
  end loop;
  return v_code;
end
$$;

-- Il codice si confronta senza trattini, spazi e maiuscole/minuscole.
create function private.normalize_code(p_code text)
returns text
language sql immutable set search_path = ''
as $$
  select upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g'))
$$;

create function private.touch_updated_at()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end
$$;


-- ─── Stato attuale ──────────────────────────────────────────────────────────────────────────────

create table public.player_state (
  player_id uuid primary key default public.current_player_id()
    references public.players (id) on delete cascade,
  save jsonb not null check (jsonb_typeof(save) = 'object'),  -- il salvataggio intero, come in localStorage
  save_version int not null,
  coins int not null default 0,
  aura int not null default 0,
  level int not null default 1,
  happiness int not null default 0,
  saved_at timestamptz not null,                             -- ora del telefono
  updated_at timestamptz not null default now()              -- ora del server
);

create trigger player_state_touch
before update on public.player_state
for each row execute function private.touch_updated_at();


-- ─── Storico ────────────────────────────────────────────────────────────────────────────────────

-- ogni apertura del gioco
create table public.sessions (
  id uuid primary key,
  player_id uuid not null default public.current_player_id()
    references public.players (id) on delete cascade,
  started_at timestamptz not null,
  last_active_at timestamptz not null,
  standalone boolean not null default false,                 -- true = app aggiunta alla Home
  device text check (char_length(device) <= 300),
  app_version text check (char_length(app_version) <= 40),
  playing text check (char_length(playing) <= 40),           -- minigioco della partita in corso (null = nessuna)
  active_s int check (active_s >= 0),                        -- secondi col gioco sullo schermo, misurati dal telefono
  created_at timestamptz not null default now()
);
create index sessions_player_idx on public.sessions (player_id, started_at desc);

-- le partite dei minigiochi (completed = false: partita lasciata a metà)
create table public.game_runs (
  id uuid primary key,
  player_id uuid not null default public.current_player_id()
    references public.players (id) on delete cascade,
  session_id uuid,
  minigame_id text not null check (char_length(minigame_id) <= 40),
  started_at timestamptz,
  ended_at timestamptz not null,
  duration_ms int check (duration_ms >= 0),
  completed boolean not null default true,
  base_score int not null default 0 check (base_score >= 0),
  multiplier numeric(4, 2) not null default 1 check (multiplier >= 1),
  final_score int not null default 0 check (final_score >= 0),
  coins_earned int not null default 0 check (coins_earned >= 0),
  aura_earned int not null default 0 check (aura_earned >= 0),
  is_record boolean not null default false,
  -- quello che il minigioco manda ai Risultati (monete raccolte, vittoria, squadre, campo...)
  stats jsonb not null default '{}' check (jsonb_typeof(stats) = 'object' and octet_length(stats::text) <= 8000),
  created_at timestamptz not null default now()
);
create index game_runs_player_idx on public.game_runs (player_id, ended_at desc);
create index game_runs_score_idx on public.game_runs (minigame_id, final_score desc);

-- acquisti nel negozio e nella sezione Personaggi (price = prezzo pagato in quel momento)
create table public.purchases (
  id uuid primary key,
  player_id uuid not null default public.current_player_id()
    references public.players (id) on delete cascade,
  session_id uuid,
  kind text not null check (kind in ('item', 'character')),
  target_id text not null check (char_length(target_id) <= 60),
  price int not null check (price >= 0),
  coins_after int check (coins_after >= 0),
  client_at timestamptz not null,
  created_at timestamptz not null default now()
);
create index purchases_player_idx on public.purchases (player_id, client_at desc);

-- salite di livello, coi personaggi sbloccati a quel livello
create table public.level_ups (
  id uuid primary key,
  player_id uuid not null default public.current_player_id()
    references public.players (id) on delete cascade,
  session_id uuid,
  game_run_id uuid,                                           -- la partita che l'ha fatto salire
  level int not null check (level >= 2),
  aura_total int not null check (aura_total >= 0),
  unlocked text[] not null default '{}',
  client_at timestamptz not null,
  created_at timestamptz not null default now()
);
create index level_ups_player_idx on public.level_ups (player_id, client_at desc);

create table public.handshakes (
  id uuid primary key,
  player_id uuid not null default public.current_player_id()
    references public.players (id) on delete cascade,
  session_id uuid,
  day date not null,                                          -- giorno del telefono
  type text not null check (char_length(type) <= 40),         -- tipo di handshake (Il Ciocco, Barça Sign)
  stat text check (char_length(stat) <= 60),                  -- es. 'traits.aura+battle.hp' (prima una sola); null se erano tutte a 100
  attempts int not null default 1 check (attempts >= 1),      -- tentativi prima del verde nel Ciocco
  happiness_after int check (happiness_after between 0 and 10),
  client_at timestamptz not null,
  created_at timestamptz not null default now()
);
create index handshakes_player_idx on public.handshakes (player_id, day desc);

-- tutto il resto: scene aperte, vestiti cambiati, impostazioni, import/export, errori...
create table public.events (
  id uuid primary key,
  player_id uuid not null default public.current_player_id()
    references public.players (id) on delete cascade,
  session_id uuid,
  type text not null check (type ~ '^[a-z][a-z0-9_]{0,39}$'),
  data jsonb not null default '{}' check (jsonb_typeof(data) = 'object' and octet_length(data::text) <= 8000),
  client_at timestamptz not null,                             -- ora del telefono
  created_at timestamptz not null default now()               -- ora del server (diversa se partito offline)
);
create index events_player_idx on public.events (player_id, client_at desc);
create index events_type_idx on public.events (type, client_at desc);


-- ─── Funzioni chiamate dal gioco ────────────────────────────────────────────────────────────────
-- Rispondono sempre con { ok: true, ... } oppure { ok: false, error: '...' }.

-- Primo accesso: crea il giocatore col nome scelto e lo collega a questo dispositivo.
-- Errori: not_signed_in, invalid_name, name_taken.
create function public.create_player(p_name text)
returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_name text := btrim(coalesce(p_name, ''));
  v_player uuid;
  v_code text;
begin
  if auth.uid() is null then
    return jsonb_build_object('ok', false, 'error', 'not_signed_in');
  end if;
  if char_length(v_name) not between 2 and 16 or v_name ~ '[[:cntrl:]]' then
    return jsonb_build_object('ok', false, 'error', 'invalid_name');
  end if;

  begin
    insert into public.players (name) values (v_name) returning id into v_player;
  exception when unique_violation then
    return jsonb_build_object('ok', false, 'error', 'name_taken');
  end;

  insert into private.player_devices (auth_uid, player_id) values (auth.uid(), v_player)
  on conflict (auth_uid) do update set player_id = excluded.player_id, linked_at = now();

  v_code := private.make_recovery_code();
  insert into private.player_secrets (player_id, code) values (v_player, v_code);

  -- il gioco non mostra il codice: lo tiene nel telefono per ricollegarsi da solo se perde la sessione
  return jsonb_build_object('ok', true, 'player_id', v_player, 'name', v_name, 'recovery_code', v_code);
end
$$;

-- Recupero su un dispositivo nuovo: nome + codice di recupero (dato dall'amministratore).
-- Restituisce il salvataggio (save: null se il giocatore non ne ha ancora mandato uno).
-- Errori: not_signed_in, wrong_name_or_code, locked (con locked_until).
create function public.recover_player(p_name text, p_code text)
returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_code text := private.normalize_code(p_code);
  v_player uuid;
  v_name text;
  v_secret private.player_secrets%rowtype;
begin
  if auth.uid() is null then
    return jsonb_build_object('ok', false, 'error', 'not_signed_in');
  end if;

  select p.id, p.name into v_player, v_name
  from public.players p
  where lower(p.name) = lower(btrim(coalesce(p_name, '')));
  if v_player is null then
    return jsonb_build_object('ok', false, 'error', 'wrong_name_or_code');
  end if;

  select * into v_secret from private.player_secrets s where s.player_id = v_player for update;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'wrong_name_or_code');
  end if;
  if v_secret.locked_until is not null and v_secret.locked_until > now() then
    return jsonb_build_object('ok', false, 'error', 'locked', 'locked_until', v_secret.locked_until);
  end if;

  if private.normalize_code(v_secret.code) is distinct from v_code or v_code = '' then
    -- al quinto errore si blocca per 15 minuti e il conteggio riparte
    update private.player_secrets s
       set failed_attempts = case when s.failed_attempts + 1 >= 5 then 0 else s.failed_attempts + 1 end,
           locked_until = case when s.failed_attempts + 1 >= 5 then now() + interval '15 minutes' else s.locked_until end,
           updated_at = now()
     where s.player_id = v_player;
    return jsonb_build_object('ok', false, 'error', 'wrong_name_or_code');
  end if;

  update private.player_secrets s
     set failed_attempts = 0, locked_until = null, updated_at = now()
   where s.player_id = v_player;

  insert into private.player_devices (auth_uid, player_id) values (auth.uid(), v_player)
  on conflict (auth_uid) do update set player_id = excluded.player_id, linked_at = now();

  return jsonb_build_object(
    'ok', true,
    'player_id', v_player,
    'name', v_name,
    'recovery_code', v_secret.code,
    'save', (select st.save from public.player_state st where st.player_id = v_player)
  );
end
$$;

-- Per l'amministratore (SQL Editor): codice nuovo per un giocatore, es.
--   select private.reset_recovery_code('Ayo');
-- Il codice vecchio non vale più (anche il telefono che lo aveva salvato: se perde la sessione,
-- per ricollegarsi servirà il recupero col codice nuovo).
create function private.reset_recovery_code(p_name text)
returns text
language plpgsql volatile set search_path = ''
as $$
declare
  v_player uuid;
  v_code text := private.make_recovery_code();
begin
  select p.id into v_player from public.players p where lower(p.name) = lower(btrim(p_name));
  if v_player is null then
    raise exception 'Nessun giocatore si chiama %', p_name;
  end if;
  insert into private.player_secrets (player_id, code) values (v_player, v_code)
  on conflict (player_id) do update
    set code = excluded.code, failed_attempts = 0, locked_until = null, updated_at = now();
  return v_code;
end
$$;

-- Classifica di un minigioco: il miglior punteggio (moltiplicato per la felicità) di ogni giocatore, con il
-- punteggio di base e il moltiplicatore di quella partita.
create function public.leaderboard(p_minigame text, p_limit int default 20)
returns table (place int, player_name text, best_score int, achieved_at timestamptz, base_score int, multiplier numeric)
language sql stable security definer set search_path = ''
as $$
  select (rank() over (order by b.final_score desc))::int, p.name, b.final_score, b.ended_at, b.base_score, b.multiplier
  from (
    select distinct on (g.player_id) g.player_id, g.final_score, g.ended_at, g.base_score, g.multiplier
    from public.game_runs g
    where g.minigame_id = p_minigame and g.completed
    order by g.player_id, g.final_score desc, g.ended_at
  ) b
  join public.players p on p.id = b.player_id
  order by b.final_score desc, b.ended_at
  limit least(greatest(coalesce(p_limit, 20), 1), 100)
$$;

-- Tempi di Ayodoku: il tempo più basso (in millisecondi) di ogni giocatore tra le partite vinte di una modalità
-- (p_minigame: ayodoku = normale, ayodoku_big, ayodoku_double).
create function public.ayodoku_times(p_limit int default 20, p_minigame text default 'ayodoku')
returns table (place int, player_name text, best_ms int, achieved_at timestamptz)
language sql stable security definer set search_path = ''
as $$
  select (rank() over (order by b.ms))::int, p.name, b.ms, b.ended_at
  from (
    select distinct on (t.player_id) t.player_id, t.ms, t.ended_at
    from (
      select g.player_id, g.ended_at,
        case when g.stats ->> 'timeMs' ~ '^[0-9]{1,9}$' then (g.stats ->> 'timeMs')::int end as ms
      from public.game_runs g
      where g.minigame_id = p_minigame and g.minigame_id like 'ayodoku%' and g.completed and g.stats ->> 'won' = 'true'
    ) t
    where t.ms > 0
    order by t.player_id, t.ms, t.ended_at
  ) b
  join public.players p on p.id = b.player_id
  order by b.ms, b.ended_at
  limit least(greatest(coalesce(p_limit, 20), 1), 100)
$$;

-- Tempi di Ayo Kart: per ogni circuito, il tempo di gara più basso (in millisecondi) di ogni giocatore.
-- Una riga per giocatore e circuito, prima i primi di tutti i circuiti; p_limit = righe per circuito.
create function public.kart_times(p_limit int default 20)
returns table (circuit text, place int, player_name text, best_ms int, achieved_at timestamptz)
language sql stable security definer set search_path = ''
as $$
  select r.circuit, r.place, p.name, r.ms, r.ended_at
  from (
    select b.*,
      (rank() over (partition by b.circuit order by b.ms))::int as place,
      row_number() over (partition by b.circuit order by b.ms, b.ended_at) as n
    from (
      select distinct on (t.circuit, t.player_id) t.circuit, t.player_id, t.ms, t.ended_at
      from (
        select g.player_id, g.ended_at, g.stats ->> 'circuit' as circuit,
          case when g.stats ->> 'timeMs' ~ '^[0-9]{1,9}$' then (g.stats ->> 'timeMs')::int end as ms
        from public.game_runs g
        where g.minigame_id = 'ayo_kart' and g.completed
      ) t
      where t.ms > 0 and t.circuit is not null
      order by t.circuit, t.player_id, t.ms, t.ended_at
    ) b
  ) r
  join public.players p on p.id = r.player_id
  where r.n <= least(greatest(coalesce(p_limit, 20), 1), 100)
  order by r.n, r.circuit
$$;

-- Classifica generale: tutti i giocatori in ordine di punti aura, coi vestiti che il loro Ayo ha addosso
-- (il livello lo calcola il gioco dai punti aura). Chi non ha ancora mandato un salvataggio ha 0 aura.
-- happiness = handshake degli ultimi 10 giorni, contati adesso (ora italiana): scende da sola anche se il
-- giocatore non apre più il gioco. seen_seconds = secondi dall'ultima attività (null = mai entrato).
-- playing = il minigioco (o la modalità) della partita in corso nell'ultima apertura del gioco, null se non sta
-- giocando: vale solo se il giocatore è online.
-- Risponde solo a chi ha già un giocatore; is_me = la riga di chi chiede.
create function public.aura_leaderboard(p_limit int default 500)
returns table (
  place int, player_name text, aura int, equipped jsonb, is_me boolean, happiness int, seen_seconds int,
  playing text
)
language sql stable security definer set search_path = ''
as $$
  select
    (rank() over (order by coalesce(st.aura, 0) desc))::int,
    p.name,
    coalesce(st.aura, 0),
    case when jsonb_typeof(st.save -> 'equipped') = 'object' then st.save -> 'equipped' end,
    p.id = public.current_player_id(),
    (select least(count(distinct h ->> 'day'), 10)::int
     from jsonb_array_elements(
       case when jsonb_typeof(st.save -> 'handshakes') = 'array' then st.save -> 'handshakes' else '[]'::jsonb end) h
     where h ->> 'day' between to_char((now() at time zone 'Europe/Rome')::date - 9, 'YYYY-MM-DD')
                           and to_char((now() at time zone 'Europe/Rome')::date, 'YYYY-MM-DD')),
    (select greatest(extract(epoch from now() - max(s.last_active_at)), 0)::int
     from public.sessions s where s.player_id = p.id),
    (select s.playing from public.sessions s where s.player_id = p.id
     order by s.last_active_at desc limit 1)
  from public.players p
  left join public.player_state st on st.player_id = p.id
  where public.current_player_id() is not null
  order by coalesce(st.aura, 0) desc, p.created_at
  limit least(greatest(coalesce(p_limit, 500), 1), 1000)
$$;

-- Tempo di gioco (secondi) e partite finite del giocatore di questo telefono: una riga sola.
create function public.usage_times()
returns table (player_name text, active_s bigint, games int, is_me boolean)
language sql stable security definer set search_path = ''
as $$
  select
    p.name,
    coalesce((select sum(s.active_s) from public.sessions s where s.player_id = p.id), 0)::bigint,
    (select count(*) from public.game_runs g where g.player_id = p.id and g.completed)::int,
    true
  from public.players p
  where p.id = public.current_player_id()
$$;


-- ─── Viste per l'amministratore (dashboard di Supabase) ─────────────────────────────────────────

-- riepilogo per giocatore, col codice di recupero da dare a chi cambia telefono
create view public.player_overview with (security_invoker = true) as
select
  p.name,
  sec.code as recovery_code,
  st.level,
  st.aura,
  st.coins,
  st.happiness,
  (select max(x.last_active_at) from public.sessions x where x.player_id = p.id) as last_seen,
  (select count(*) from public.sessions x where x.player_id = p.id) as sessions,
  (select count(*) from public.game_runs g where g.player_id = p.id) as games,
  (select coalesce(sum(u.price), 0) from public.purchases u where u.player_id = p.id) as coins_spent,
  (select count(*) from public.handshakes h where h.player_id = p.id) as handshakes,
  p.created_at,
  st.updated_at as last_sync
from public.players p
left join public.player_state st on st.player_id = p.id
left join private.player_secrets sec on sec.player_id = p.id;

create view public.daily_activity with (security_invoker = true) as
select
  (g.ended_at at time zone 'Europe/Rome')::date as day,
  p.name,
  g.minigame_id,
  count(*) as games,
  coalesce(sum(g.duration_ms), 0) / 60000 as minutes,
  max(g.final_score) as best_score,
  sum(g.coins_earned) as coins,
  sum(g.aura_earned) as aura
from public.game_runs g
join public.players p on p.id = g.player_id
group by 1, 2, 3;


-- ─── Permessi e Row Level Security ──────────────────────────────────────────────────────────────

revoke all on public.players, public.player_state, public.sessions, public.game_runs,
  public.purchases, public.level_ups, public.handshakes, public.events,
  public.player_overview, public.daily_activity
from anon, authenticated;

-- players: si legge solo il proprio; si può cambiare solo il nome
alter table public.players enable row level security;
grant select on public.players to authenticated;
grant update (name) on public.players to authenticated;
create policy "legge il proprio" on public.players
  for select to authenticated using (id = (select public.current_player_id()));
create policy "rinomina il proprio" on public.players
  for update to authenticated
  using (id = (select public.current_player_id()))
  with check (id = (select public.current_player_id()));

-- player_state: ognuno legge, crea e aggiorna solo la sua riga
alter table public.player_state enable row level security;
grant select, insert, update on public.player_state to authenticated;
create policy "legge il proprio" on public.player_state
  for select to authenticated using (player_id = (select public.current_player_id()));
create policy "crea il proprio" on public.player_state
  for insert to authenticated with check (player_id = (select public.current_player_id()));
create policy "aggiorna il proprio" on public.player_state
  for update to authenticated
  using (player_id = (select public.current_player_id()))
  with check (player_id = (select public.current_player_id()));

-- storico: si leggono e si aggiungono solo righe proprie, niente modifiche né cancellazioni
alter table public.sessions enable row level security;
alter table public.game_runs enable row level security;
alter table public.purchases enable row level security;
alter table public.level_ups enable row level security;
alter table public.handshakes enable row level security;
alter table public.events enable row level security;
do $$
declare
  t text;
begin
  foreach t in array array['sessions', 'game_runs', 'purchases', 'level_ups', 'handshakes', 'events'] loop
    execute format('grant select, insert on public.%I to authenticated', t);
    execute format(
      'create policy "legge le proprie" on public.%I for select to authenticated '
      'using (player_id = (select public.current_player_id()))', t);
    execute format(
      'create policy "aggiunge le proprie" on public.%I for insert to authenticated '
      'with check (player_id = (select public.current_player_id()))', t);
  end loop;
end
$$;

-- sessioni: si possono cambiare solo l'ora dell'ultima attività, la partita in corso e il tempo di gioco
grant update (last_active_at, playing, active_s) on public.sessions to authenticated;
create policy "aggiorna le proprie" on public.sessions
  for update to authenticated
  using (player_id = (select public.current_player_id()))
  with check (player_id = (select public.current_player_id()));

-- funzioni: solo per chi è entrato (anche come utente anonimo)
revoke execute on function
  public.current_player_id(),
  public.create_player(text),
  public.recover_player(text, text),
  public.leaderboard(text, int),
  public.aura_leaderboard(int),
  public.usage_times(),
  public.ayodoku_times(int, text),
  public.kart_times(int)
from public, anon;
grant execute on function
  public.current_player_id(),
  public.create_player(text),
  public.recover_player(text, text),
  public.leaderboard(text, int),
  public.aura_leaderboard(int),
  public.usage_times(),
  public.ayodoku_times(int, text),
  public.kart_times(int)
to authenticated;

revoke execute on all functions in schema private from public;

-- Le tabelle di private non sono esposte dalle API e le usano solo le funzioni qui sopra (che girano col
-- proprietario e quindi non sono limitate dalla RLS): la RLS senza regole è solo un lucchetto in più.
alter table private.player_devices enable row level security;
alter table private.player_secrets enable row level security;


-- ─── Pannello dell'amministratore (pagina admin/) ──────────────────────────────────────────────
-- Dopo aver creato il progetto: Authentication → Users → Add user (email e password, "Auto Confirm
-- User"), poi
--   insert into private.admins (user_id) select id from auth.users where email = 'tua@email.it';

create table private.admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  added_at timestamptz not null default now()
);
alter table private.admins enable row level security;

create function private.is_admin()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from private.admins a where a.user_id = auth.uid())
$$;

create function private.require_admin()
returns void
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not private.is_admin() then
    raise exception 'not_admin' using errcode = '42501';
  end if;
end
$$;

-- La pagina chiede se l'utente entrato è un amministratore.
create function public.admin_check()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select private.is_admin()
$$;

-- Numeri generali e attività degli ultimi 14 giorni (giorni di Roma).
create function public.admin_overview()
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_today date := (now() at time zone 'Europe/Rome')::date;
begin
  perform private.require_admin();
  return jsonb_build_object(
    'players', (select count(*) from public.players),
    'new_players_7d', (select count(*) from public.players p where p.created_at > now() - interval '7 days'),
    'active_today', (select count(distinct s.player_id) from public.sessions s
                     where (s.last_active_at at time zone 'Europe/Rome')::date = v_today),
    'online_now', (select count(distinct s.player_id) from public.sessions s
                   where s.last_active_at > now() - interval '3 minutes'),
    'games_today', (select count(*) from public.game_runs g
                    where (g.ended_at at time zone 'Europe/Rome')::date = v_today),
    'games', (select count(*) from public.game_runs),
    'coins_spent', (select coalesce(sum(u.price), 0) from public.purchases u),
    'purchases', (select count(*) from public.purchases),
    'errors_7d', (select count(*) from public.events e where e.type = 'error' and e.client_at > now() - interval '7 days'),
    'days', (
      select coalesce(jsonb_agg(jsonb_build_object('day', d.day, 'players', d.players, 'games', d.games) order by d.day desc), '[]')
      from (
        select x.day::date as day,
          (select count(distinct s.player_id) from public.sessions s
            where (s.last_active_at at time zone 'Europe/Rome')::date = x.day::date) as players,
          (select count(*) from public.game_runs g
            where (g.ended_at at time zone 'Europe/Rome')::date = x.day::date) as games
        from generate_series((v_today - 13)::timestamp, v_today::timestamp, interval '1 day') as x(day)
      ) d
    )
  );
end
$$;

-- Tutti i giocatori, con lo stato attuale e qualche totale.
create function public.admin_players()
returns table (
  id uuid,
  name text,
  created_at timestamptz,
  recovery_code text,
  failed_attempts int,
  locked_until timestamptz,
  devices int,
  level int,
  aura int,
  coins int,
  happiness int,
  equipped jsonb,
  last_seen timestamptz,
  sessions int,
  games int,
  coins_spent int,
  last_sync timestamptz
)
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform private.require_admin();
  return query
  select
    p.id, p.name, p.created_at,
    sec.code, coalesce(sec.failed_attempts, 0), sec.locked_until,
    (select count(*) from private.player_devices d where d.player_id = p.id)::int,
    st.level, st.aura, st.coins, st.happiness, st.save -> 'equipped',
    (select max(s.last_active_at) from public.sessions s where s.player_id = p.id),
    (select count(*) from public.sessions s where s.player_id = p.id)::int,
    (select count(*) from public.game_runs g where g.player_id = p.id)::int,
    (select coalesce(sum(u.price), 0) from public.purchases u where u.player_id = p.id)::int,
    st.updated_at
  from public.players p
  left join public.player_state st on st.player_id = p.id
  left join private.player_secrets sec on sec.player_id = p.id
  order by 13 desc nulls last, p.created_at desc;
end
$$;

-- Per l'admin: tempo di gioco e partite finite di tutti i giocatori, da chi ha giocato di più.
create function public.admin_usage()
returns table (player_id uuid, player_name text, active_s bigint, games int)
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform private.require_admin();
  return query
  select
    p.id,
    p.name,
    coalesce((select sum(s.active_s) from public.sessions s where s.player_id = p.id), 0)::bigint,
    (select count(*) from public.game_runs g where g.player_id = p.id and g.completed)::int
  from public.players p
  order by 3 desc, 4 desc, 2;
end
$$;

-- Un giocatore: dati, salvataggio intero, dispositivi e totali per minigioco.
create function public.admin_player(p_player uuid)
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_result jsonb;
begin
  perform private.require_admin();
  select jsonb_build_object(
    'id', p.id,
    'name', p.name,
    'created_at', p.created_at,
    'recovery_code', sec.code,
    'failed_attempts', coalesce(sec.failed_attempts, 0),
    'locked_until', sec.locked_until,
    'level', st.level,
    'aura', st.aura,
    'coins', st.coins,
    'happiness', st.happiness,
    'save', st.save,
    'saved_at', st.saved_at,
    'last_sync', st.updated_at,
    'devices', (
      select coalesce(jsonb_agg(jsonb_build_object('linked_at', d.linked_at) order by d.linked_at), '[]')
      from private.player_devices d where d.player_id = p.id
    ),
    'last_session', (
      select jsonb_build_object('started_at', s.started_at, 'last_active_at', s.last_active_at,
                                'standalone', s.standalone, 'device', s.device)
      from public.sessions s where s.player_id = p.id order by s.started_at desc limit 1
    ),
    'sessions', (select count(*) from public.sessions s where s.player_id = p.id),
    'coins_spent', (select coalesce(sum(u.price), 0) from public.purchases u where u.player_id = p.id),
    'handshakes', (select count(*) from public.handshakes h where h.player_id = p.id),
    'minigames', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'minigame_id', g.minigame_id, 'games', g.games, 'best', g.best, 'minutes', g.minutes,
        'coins', g.coins, 'aura', g.aura, 'last', g.last) order by g.games desc), '[]')
      from (
        select x.minigame_id, count(*) as games, max(x.final_score) as best,
          round(coalesce(sum(x.duration_ms), 0) / 60000.0) as minutes,
          sum(x.coins_earned) as coins, sum(x.aura_earned) as aura, max(x.ended_at) as last
        from public.game_runs x where x.player_id = p.id
        group by x.minigame_id
      ) g
    )
  ) into v_result
  from public.players p
  left join public.player_state st on st.player_id = p.id
  left join private.player_secrets sec on sec.player_id = p.id
  where p.id = p_player;
  return v_result; -- null se il giocatore non c'è
end
$$;

-- Storico di tutto, dal più recente: partite, accessi, acquisti, livelli, handshake ed eventi.
-- kind = 'session', 'game', 'purchase', 'level_up', 'handshake' oppure il tipo dell'evento
-- (es. 'equip', 'scene_open', 'error'). Filtri facoltativi: un giocatore, i tipi da includere
-- (p_kinds) o da escludere (p_exclude). Pagine: p_before = l'ora dell'ultima riga già vista.
create function public.admin_activity(
  p_player uuid default null,
  p_kinds text[] default null,
  p_exclude text[] default null,
  p_before timestamptz default null,
  p_limit int default 100
)
returns table (id uuid, at timestamptz, kind text, player_id uuid, player_name text, data jsonb)
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_before timestamptz := coalesce(p_before, 'infinity');
  v_limit int := least(greatest(coalesce(p_limit, 100), 1), 500);
begin
  perform private.require_admin();
  return query
  with feed as (
    (select s.id, s.started_at as at, 'session'::text as kind, s.player_id,
       jsonb_build_object('last_active_at', s.last_active_at, 'standalone', s.standalone, 'device', s.device) as data
     from public.sessions s
     where s.started_at < v_before and (p_player is null or s.player_id = p_player)
       and (p_kinds is null or 'session' = any (p_kinds)) and (p_exclude is null or not 'session' = any (p_exclude))
     order by s.started_at desc limit v_limit)
    union all
    (select g.id, g.ended_at, 'game', g.player_id,
       jsonb_build_object('minigame_id', g.minigame_id, 'final_score', g.final_score, 'base_score', g.base_score,
         'multiplier', g.multiplier, 'coins', g.coins_earned, 'aura', g.aura_earned, 'is_record', g.is_record,
         'duration_ms', g.duration_ms, 'stats', g.stats)
     from public.game_runs g
     where g.ended_at < v_before and (p_player is null or g.player_id = p_player)
       and (p_kinds is null or 'game' = any (p_kinds)) and (p_exclude is null or not 'game' = any (p_exclude))
     order by g.ended_at desc limit v_limit)
    union all
    (select u.id, u.client_at, 'purchase', u.player_id,
       jsonb_build_object('kind', u.kind, 'target_id', u.target_id, 'price', u.price, 'coins_after', u.coins_after)
     from public.purchases u
     where u.client_at < v_before and (p_player is null or u.player_id = p_player)
       and (p_kinds is null or 'purchase' = any (p_kinds)) and (p_exclude is null or not 'purchase' = any (p_exclude))
     order by u.client_at desc limit v_limit)
    union all
    (select l.id, l.client_at, 'level_up', l.player_id,
       jsonb_build_object('level', l.level, 'aura_total', l.aura_total, 'unlocked', to_jsonb(l.unlocked))
     from public.level_ups l
     where l.client_at < v_before and (p_player is null or l.player_id = p_player)
       and (p_kinds is null or 'level_up' = any (p_kinds)) and (p_exclude is null or not 'level_up' = any (p_exclude))
     order by l.client_at desc limit v_limit)
    union all
    (select h.id, h.client_at, 'handshake', h.player_id,
       jsonb_build_object('type', h.type, 'stat', h.stat, 'attempts', h.attempts, 'happiness_after', h.happiness_after, 'day', h.day)
     from public.handshakes h
     where h.client_at < v_before and (p_player is null or h.player_id = p_player)
       and (p_kinds is null or 'handshake' = any (p_kinds)) and (p_exclude is null or not 'handshake' = any (p_exclude))
     order by h.client_at desc limit v_limit)
    union all
    (select e.id, e.client_at, e.type, e.player_id, e.data
     from public.events e
     where e.client_at < v_before and (p_player is null or e.player_id = p_player)
       and (p_kinds is null or e.type = any (p_kinds)) and (p_exclude is null or not e.type = any (p_exclude))
     order by e.client_at desc limit v_limit)
  )
  select f.id, f.at, f.kind, f.player_id, p.name, f.data
  from feed f
  join public.players p on p.id = f.player_id
  order by f.at desc
  limit v_limit;
end
$$;

-- ─── Gestione dei giocatori ──────────────────────────────────────────────────────────────────────

-- Nome nuovo. Errori: not_found, invalid_name, name_taken.
create function public.admin_rename_player(p_player uuid, p_name text)
returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_name text := btrim(coalesce(p_name, ''));
begin
  perform private.require_admin();
  if char_length(v_name) not between 2 and 16 or v_name ~ '[[:cntrl:]]' then
    return jsonb_build_object('ok', false, 'error', 'invalid_name');
  end if;
  begin
    update public.players p set name = v_name where p.id = p_player;
  exception when unique_violation then
    return jsonb_build_object('ok', false, 'error', 'name_taken');
  end;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'not_found');
  end if;
  return jsonb_build_object('ok', true, 'name', v_name);
end
$$;

-- Codice di recupero nuovo (il vecchio non vale più) e tentativi sbagliati azzerati.
create function public.admin_reset_code(p_player uuid)
returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_code text := private.make_recovery_code();
begin
  perform private.require_admin();
  if not exists (select 1 from public.players p where p.id = p_player) then
    return jsonb_build_object('ok', false, 'error', 'not_found');
  end if;
  insert into private.player_secrets (player_id, code) values (p_player, v_code)
  on conflict (player_id) do update
    set code = excluded.code, failed_attempts = 0, locked_until = null, updated_at = now();
  return jsonb_build_object('ok', true, 'recovery_code', v_code);
end
$$;

-- Toglie il blocco di 15 minuti dopo 5 codici sbagliati.
create function public.admin_unlock(p_player uuid)
returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
begin
  perform private.require_admin();
  update private.player_secrets s set failed_attempts = 0, locked_until = null, updated_at = now()
  where s.player_id = p_player;
  return jsonb_build_object('ok', true);
end
$$;

-- Scollega tutti i telefoni del giocatore e gli fa un codice nuovo (col vecchio i telefoni si
-- ricollegherebbero da soli). Il giocatore e il suo storico restano: con nome e codice nuovo si recupera.
create function public.admin_unlink_devices(p_player uuid)
returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_count int;
  v_reset jsonb;
begin
  perform private.require_admin();
  delete from private.player_devices d where d.player_id = p_player;
  get diagnostics v_count = row_count;
  v_reset := public.admin_reset_code(p_player);
  return v_reset || jsonb_build_object('devices', v_count);
end
$$;

-- Cancella il giocatore con tutto il suo storico. Non si torna indietro.
create function public.admin_delete_player(p_player uuid)
returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
begin
  perform private.require_admin();
  delete from public.players p where p.id = p_player;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'not_found');
  end if;
  return jsonb_build_object('ok', true);
end
$$;

-- ─── Permessi ───────────────────────────────────────────────────────────────────────────────────

revoke execute on function
  public.admin_check(),
  public.admin_overview(),
  public.admin_players(),
  public.admin_usage(),
  public.admin_player(uuid),
  public.admin_activity(uuid, text[], text[], timestamptz, int),
  public.admin_rename_player(uuid, text),
  public.admin_reset_code(uuid),
  public.admin_unlock(uuid),
  public.admin_unlink_devices(uuid),
  public.admin_delete_player(uuid)
from public, anon;
grant execute on function
  public.admin_check(),
  public.admin_overview(),
  public.admin_players(),
  public.admin_usage(),
  public.admin_player(uuid),
  public.admin_activity(uuid, text[], text[], timestamptz, int),
  public.admin_rename_player(uuid, text),
  public.admin_reset_code(uuid),
  public.admin_unlock(uuid),
  public.admin_unlink_devices(uuid),
  public.admin_delete_player(uuid)
to authenticated;

revoke execute on all functions in schema private from public;


-- ─── Modifiche dell'admin (monete, livello, felicità) ──────────────────────────────────────────
-- L'admin le chiede dal pannello (admin_set_player); restano in attesa finché il telefono del
-- giocatore non le prende (pending_changes), le applica sopra i suoi progressi e le segna (ack_changes).

create table private.admin_changes (
  id uuid primary key default gen_random_uuid(),
  player_id uuid not null references public.players (id) on delete cascade,
  coins int check (coins between 0 and 1000000000),
  level int check (level between 1 and 100),
  happiness int check (happiness between 0 and 10),
  created_at timestamptz not null default now(),
  applied_at timestamptz,
  check (coins is not null or level is not null or happiness is not null)
);
create index admin_changes_pending_idx on private.admin_changes (player_id, created_at) where applied_at is null;
alter table private.admin_changes enable row level security;

-- ─── Per l'admin ────────────────────────────────────────────────────────────────────────────────

-- Nuova modifica in attesa. Errori: not_found, nothing.
create function public.admin_set_player(
  p_player uuid,
  p_coins int default null,
  p_level int default null,
  p_happiness int default null
)
returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_id uuid;
begin
  perform private.require_admin();
  if p_coins is null and p_level is null and p_happiness is null then
    return jsonb_build_object('ok', false, 'error', 'nothing');
  end if;
  if not exists (select 1 from public.players p where p.id = p_player) then
    return jsonb_build_object('ok', false, 'error', 'not_found');
  end if;
  insert into private.admin_changes (player_id, coins, level, happiness)
  -- (greatest/least ignorano i null: senza case un valore vuoto diventerebbe 0 o 1)
  values (
    p_player,
    case when p_coins is not null then greatest(p_coins, 0) end,
    case when p_level is not null then least(greatest(p_level, 1), 100) end,
    case when p_happiness is not null then least(greatest(p_happiness, 0), 10) end
  )
  returning id into v_id;
  return jsonb_build_object('ok', true, 'id', v_id);
end
$$;

-- Annulla una modifica non ancora applicata dal telefono.
create function public.admin_cancel_change(p_change uuid)
returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
begin
  perform private.require_admin();
  delete from private.admin_changes c where c.id = p_change and c.applied_at is null;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'not_found');
  end if;
  return jsonb_build_object('ok', true);
end
$$;

-- La pagina di un giocatore ora mostra anche le modifiche dell'admin ('changes').
create or replace function public.admin_player(p_player uuid)
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_result jsonb;
begin
  perform private.require_admin();
  select jsonb_build_object(
    'id', p.id,
    'name', p.name,
    'created_at', p.created_at,
    'recovery_code', sec.code,
    'failed_attempts', coalesce(sec.failed_attempts, 0),
    'locked_until', sec.locked_until,
    'level', st.level,
    'aura', st.aura,
    'coins', st.coins,
    'happiness', st.happiness,
    'save', st.save,
    'saved_at', st.saved_at,
    'last_sync', st.updated_at,
    'devices', (
      select coalesce(jsonb_agg(jsonb_build_object('linked_at', d.linked_at) order by d.linked_at), '[]')
      from private.player_devices d where d.player_id = p.id
    ),
    'last_session', (
      select jsonb_build_object('started_at', s.started_at, 'last_active_at', s.last_active_at,
                                'standalone', s.standalone, 'device', s.device)
      from public.sessions s where s.player_id = p.id order by s.started_at desc limit 1
    ),
    'sessions', (select count(*) from public.sessions s where s.player_id = p.id),
    'coins_spent', (select coalesce(sum(u.price), 0) from public.purchases u where u.player_id = p.id),
    'handshakes', (select count(*) from public.handshakes h where h.player_id = p.id),
    'minigames', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'minigame_id', g.minigame_id, 'games', g.games, 'best', g.best, 'minutes', g.minutes,
        'coins', g.coins, 'aura', g.aura, 'last', g.last) order by g.games desc), '[]')
      from (
        select x.minigame_id, count(*) as games, max(x.final_score) as best,
          round(coalesce(sum(x.duration_ms), 0) / 60000.0) as minutes,
          sum(x.coins_earned) as coins, sum(x.aura_earned) as aura, max(x.ended_at) as last
        from public.game_runs x where x.player_id = p.id
        group by x.minigame_id
      ) g
    ),
    -- modifiche dell'admin: quelle in attesa e le ultime applicate dal telefono
    'changes', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', c.id, 'coins', c.coins, 'level', c.level, 'happiness', c.happiness,
        'created_at', c.created_at, 'applied_at', c.applied_at) order by c.created_at desc), '[]')
      from (
        select * from private.admin_changes x
        where x.player_id = p.id
        order by x.applied_at is null desc, x.created_at desc
        limit 10
      ) c
    )
  ) into v_result
  from public.players p
  left join public.player_state st on st.player_id = p.id
  left join private.player_secrets sec on sec.player_id = p.id
  where p.id = p_player;
  return v_result; -- null se il giocatore non c'è
end
$$;

-- ─── Per il gioco ───────────────────────────────────────────────────────────────────────────────

-- Le modifiche dell'admin non ancora applicate, dalla più vecchia.
create function public.pending_changes()
returns table (id uuid, coins int, level int, happiness int, created_at timestamptz)
language sql stable security definer set search_path = ''
as $$
  select c.id, c.coins, c.level, c.happiness, c.created_at
  from private.admin_changes c
  where c.player_id = public.current_player_id() and c.applied_at is null
  order by c.created_at
$$;

-- Il telefono le ha applicate.
create function public.ack_changes(p_ids uuid[])
returns void
language sql volatile security definer set search_path = ''
as $$
  update private.admin_changes c set applied_at = now()
  where c.id = any (p_ids) and c.player_id = public.current_player_id() and c.applied_at is null
$$;

-- ─── Permessi ───────────────────────────────────────────────────────────────────────────────────

revoke execute on function
  public.admin_set_player(uuid, int, int, int),
  public.admin_cancel_change(uuid),
  public.pending_changes(),
  public.ack_changes(uuid[])
from public, anon;
grant execute on function
  public.admin_set_player(uuid, int, int, int),
  public.admin_cancel_change(uuid),
  public.pending_changes(),
  public.ack_changes(uuid[])
to authenticated;


-- ─── Notifiche sul telefono (Web Push) ──────────────────────────────────────────────────────────
-- Prima di eseguire questo file va pubblicata la Edge Function "push" (supabase/functions/push/index.ts, con
-- "Verify JWT" spento). In un progetto nuovo vanno cambiati l'indirizzo qui sotto e quelli in cima a quel file.
-- Il telefono si iscrive (push_subscribe); una notifica è una riga in push_messages più una in push_queue per
-- ogni telefono; push_kick() sveglia la funzione, che prende la coda (push_claim), spedisce e riferisce
-- (push_done). Le chiavi del server (VAPID) le crea la funzione la prima volta.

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

-- ─── Striscia "NUOVO" sulle card ────────────────────────────────────────────────────────────────

-- Una riga per ogni card con la striscia. id = tipo e id del gioco: item:shirt_indie, character:nucchio,
-- game:ayo_kart (card della pagina Minigiochi), mode:ayodoku_big (card di una modalità).
create table private.new_badges (
  id text primary key check (id ~ '^(item|character|game|mode):[a-z0-9_]{1,60}$'),
  added_at timestamptz not null default now()
);
alter table private.new_badges enable row level security;

-- Le card con la striscia, dall'ultima aggiunta: le leggono il gioco e il pannello.
create function public.new_badges()
returns text[]
language sql stable security definer set search_path = ''
as $$
  select coalesce(array_agg(b.id order by b.added_at desc, b.id), '{}') from private.new_badges b
$$;

-- Per l'admin: mette (p_on) o toglie la striscia a queste card. Restituisce l'elenco aggiornato.
create function public.admin_set_badges(p_ids text[], p_on boolean)
returns text[]
language plpgsql volatile security definer set search_path = ''
as $$
begin
  perform private.require_admin();
  if p_on then
    insert into private.new_badges (id)
    select distinct x from unnest(p_ids) as x
    on conflict (id) do nothing;
  else
    delete from private.new_badges b where b.id = any (p_ids);
  end if;
  return public.new_badges();
end
$$;

revoke execute on function public.new_badges(), public.admin_set_badges(text[], boolean) from public, anon;
grant execute on function public.new_badges(), public.admin_set_badges(text[], boolean) to authenticated;
