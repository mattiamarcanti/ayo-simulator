-- Migrazione 008: tempi di Ayodoku separati per modalità (normale, grande, Ayo doppio).
-- ayodoku_times() riceve anche la modalità; senza, dà i tempi di quella normale come prima.
--
-- Da eseguire nel SQL Editor dopo la 007. Non tocca le tabelle né i dati: rifà una funzione. Si può rieseguire.

begin;

drop function if exists public.ayodoku_times(int);
drop function if exists public.ayodoku_times(int, text);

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

revoke execute on function public.ayodoku_times(int, text) from public, anon;
grant execute on function public.ayodoku_times(int, text) to authenticated;

commit;
