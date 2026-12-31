-- Migrazione 010: tempo di gioco e partite di ogni giocatore (Impostazioni → "Tempo di gioco").
-- Il telefono conta i secondi in cui il gioco è davvero sullo schermo (non in sottofondo) e li scrive nella sua
-- sessione (active_s); usage_times() li somma per giocatore e conta le partite finite.
--
-- Da eseguire nel SQL Editor dopo la 009. Aggiunge una colonna e una funzione, i dati restano. Si può rieseguire.

begin;

alter table public.sessions add column if not exists active_s int check (active_s >= 0);
grant update (active_s) on public.sessions to authenticated;

-- Le aperture del gioco di prima non hanno il tempo misurato: si stima dalle attività registrate. Contano le
-- partite (dall'inizio alla fine) e le pause fino a 5 minuti tra un'attività e la successiva; una pausa più lunga
-- vuol dire gioco in sottofondo. Una "partita" di più di un'ora è un telefono lasciato lì: vale solo la sua fine.
with marks as (
  select id as session_id, started_at as a, started_at as b from public.sessions
  union all
  select session_id,
    case when type = 'minigame_quit' and jsonb_typeof(data -> 'duration_ms') = 'number'
           and (data ->> 'duration_ms')::numeric between 0 and 3600000
         then client_at - (data ->> 'duration_ms')::numeric::int * interval '1 millisecond'
         else client_at end,
    client_at
  from public.events
  union all
  select session_id,
    case when started_at between ended_at - interval '1 hour' and ended_at then started_at else ended_at end,
    ended_at
  from public.game_runs
  union all
  select session_id, client_at, client_at from public.purchases
  union all
  select session_id, client_at, client_at from public.handshakes
), ordered as (
  select session_id, a, b,
    max(b) over (partition by session_id order by a, b rows between unbounded preceding and 1 preceding) as prev_b
  from marks
  where session_id is not null
), estimate as (
  select session_id, sum(
    case
      when prev_b is null or a - prev_b > interval '5 minutes' then b - a -- comincia dopo una pausa lunga
      else greatest(b - prev_b, interval '0') -- continua (o si sovrappone a) quello che c'era prima
    end) as active
  from ordered
  group by session_id
)
update public.sessions s
set active_s = extract(epoch from e.active)::int
from estimate e
where e.session_id = s.id and s.active_s is null;

-- Tempo di gioco (secondi) e partite finite di tutti i giocatori, da chi ha giocato di più.
-- Risponde solo a chi ha già un giocatore; is_me = la riga di chi chiede.
create or replace function public.usage_times()
returns table (player_name text, active_s bigint, games int, is_me boolean)
language sql stable security definer set search_path = ''
as $$
  select
    p.name,
    coalesce((select sum(s.active_s) from public.sessions s where s.player_id = p.id), 0)::bigint,
    (select count(*) from public.game_runs g where g.player_id = p.id and g.completed)::int,
    p.id = public.current_player_id()
  from public.players p
  where public.current_player_id() is not null
  order by 2 desc, 3 desc, 1
  limit 1000
$$;

revoke execute on function public.usage_times() from public, anon;
grant execute on function public.usage_times() to authenticated;

-- le API vedono subito la colonna e la funzione nuove
notify pgrst, 'reload schema';

commit;
