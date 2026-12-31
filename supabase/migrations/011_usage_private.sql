-- Migrazione 011: ogni giocatore vede solo il suo tempo di gioco e le sue partite; quelli di tutti li legge solo
-- l'admin, nel suo pannello.
--
-- Da eseguire nel SQL Editor dopo la 010. Rifà una funzione e ne aggiunge una, i dati restano. Si può rieseguire.

begin;

-- Tempo di gioco (secondi) e partite finite del giocatore di questo telefono: una riga sola.
create or replace function public.usage_times()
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

-- Per l'admin: tempo di gioco e partite finite di tutti i giocatori, da chi ha giocato di più.
create or replace function public.admin_usage()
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

revoke execute on function public.usage_times(), public.admin_usage() from public, anon;
grant execute on function public.usage_times(), public.admin_usage() to authenticated;

-- le API vedono subito la funzione nuova
notify pgrst, 'reload schema';

commit;
