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
--
-- Tabelle
-- - player_state: la "foto" attuale, una riga per giocatore (il salvataggio intero più qualche numero
--   copiato in colonne, per ordinare e confrontare).
-- - sessions, game_runs, purchases, level_ups, handshakes, events: lo storico. Il gioco può solo
--   aggiungere righe, mai modificarle o cancellarle (tranne last_active_at delle sessioni).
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
-- - La classifica si legge con la funzione leaderboard(): mostra a tutti solo nome e punteggio.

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
  stat text check (char_length(stat) <= 60),                  -- es. 'traits.aura'; null se erano tutte a 100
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

-- Classifica di un minigioco: il miglior punteggio (moltiplicato per la felicità) di ogni giocatore.
create function public.leaderboard(p_minigame text, p_limit int default 20)
returns table (place int, player_name text, best_score int, achieved_at timestamptz)
language sql stable security definer set search_path = ''
as $$
  select (rank() over (order by b.final_score desc))::int, p.name, b.final_score, b.ended_at
  from (
    select distinct on (g.player_id) g.player_id, g.final_score, g.ended_at
    from public.game_runs g
    where g.minigame_id = p_minigame and g.completed
    order by g.player_id, g.final_score desc, g.ended_at
  ) b
  join public.players p on p.id = b.player_id
  order by b.final_score desc, b.ended_at
  limit least(greatest(coalesce(p_limit, 20), 1), 100)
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

-- sessioni: l'unica modifica permessa è l'ora dell'ultima attività
grant update (last_active_at) on public.sessions to authenticated;
create policy "aggiorna le proprie" on public.sessions
  for update to authenticated
  using (player_id = (select public.current_player_id()))
  with check (player_id = (select public.current_player_id()));

-- funzioni: solo per chi è entrato (anche come utente anonimo)
revoke execute on function
  public.current_player_id(),
  public.create_player(text),
  public.recover_player(text, text),
  public.leaderboard(text, int)
from public, anon;
grant execute on function
  public.current_player_id(),
  public.create_player(text),
  public.recover_player(text, text),
  public.leaderboard(text, int)
to authenticated;

revoke execute on all functions in schema private from public;

-- Le tabelle di private non sono esposte dalle API e le usano solo le funzioni qui sopra (che girano col
-- proprietario e quindi non sono limitate dalla RLS): la RLS senza regole è solo un lucchetto in più.
alter table private.player_devices enable row level security;
alter table private.player_secrets enable row level security;
