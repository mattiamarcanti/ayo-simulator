-- Migrazione 003: pannello dell'amministratore (pagina admin/ del sito).
--
-- Da eseguire UNA VOLTA nel SQL Editor (dopo la 002). Poi:
--   1. Authentication → Users → Add user → Create new user: email e password tue, con
--      "Auto Confirm User" spuntato.
--   2. Nel SQL Editor, con la tua email:
--        insert into private.admins (user_id) select id from auth.users where email = 'tua@email.it';
--
-- Come funziona
-- - La pagina admin/ entra con email e password (Supabase Auth). Chi entra così non vede niente in più
--   degli altri: tutto passa da funzioni admin_* che controllano che l'utente sia in private.admins.
--   Chiunque può trovare la pagina (il repository è pubblico): la protezione è nel database.
-- - Le funzioni girano col proprietario (security definer), quindi leggono tutte le righe; le tabelle
--   e la Row Level Security restano come prima per il gioco.

begin;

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
  public.admin_player(uuid),
  public.admin_activity(uuid, text[], text[], timestamptz, int),
  public.admin_rename_player(uuid, text),
  public.admin_reset_code(uuid),
  public.admin_unlock(uuid),
  public.admin_unlink_devices(uuid),
  public.admin_delete_player(uuid)
to authenticated;

revoke execute on all functions in schema private from public;

commit;
