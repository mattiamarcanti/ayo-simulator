-- Migrazione 004: l'admin cambia monete, livello e felicità di un giocatore (pagina admin/).
--
-- Da eseguire UNA VOLTA nel SQL Editor (dopo la 003).
--
-- Come funziona
-- - Il salvataggio vero sta nel telefono del giocatore: se l'admin scrivesse direttamente in
--   player_state, il telefono lo sovrascriverebbe al primo invio. Quindi la modifica resta "in attesa"
--   in private.admin_changes; il telefono la prende alla prima occasione (pending_changes), la applica
--   sopra i suoi progressi, la segna come fatta (ack_changes) e manda il salvataggio aggiornato.
-- - null = quel valore non cambia. Il livello porta i punti aura al minimo di quel livello e sblocca i
--   personaggi dei livelli raggiunti; la felicità aggiunge o toglie handshake degli ultimi 10 giorni.

begin;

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

commit;
