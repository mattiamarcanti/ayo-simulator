-- Migrazione 007: scheda Record della Classifica del gioco.
-- - leaderboard() dice anche il punteggio di base e il moltiplicatore della felicità di ogni record;
-- - ayodoku_times(), nuova: classifica dei tempi di Ayodoku;
-- - kart_times(), nuova: classifica dei tempi di Ayo Kart, per circuito.
--
-- Da eseguire nel SQL Editor. Non tocca le tabelle né i dati: rifà una funzione e ne aggiunge altre due. Si può rieseguire.
-- Vale anche per le partite già giocate: tempo, punteggio di base e moltiplicatore sono già salvati.

begin;

drop function if exists public.leaderboard(text, int);
drop function if exists public.ayodoku_times(int);
drop function if exists public.kart_times(int);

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

-- Tempi di Ayodoku: il tempo più basso (in millisecondi) di ogni giocatore tra le partite vinte.
create function public.ayodoku_times(p_limit int default 20)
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
      where g.minigame_id = 'ayodoku' and g.completed and g.stats ->> 'won' = 'true'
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

revoke execute on function public.leaderboard(text, int), public.ayodoku_times(int), public.kart_times(int) from public, anon;
grant execute on function public.leaderboard(text, int), public.ayodoku_times(int), public.kart_times(int) to authenticated;

commit;
