-- Migrazione 012: striscia rossa "NUOVO" sulle card del gioco (oggetti del negozio, personaggi, minigiochi e modalità).
-- L'admin la mette e la toglie dalla scheda Novità del suo pannello; il gioco legge l'elenco e la disegna.
--
-- Da eseguire nel SQL Editor dopo la 011. Aggiunge una tabella e due funzioni, i dati restano. Si può rieseguire.

begin;

-- Una riga per ogni card con la striscia. id = tipo e id del gioco: item:shirt_indie, character:nucchio,
-- game:ayo_kart (card della pagina Minigiochi), mode:ayodoku_big (card di una modalità).
create table if not exists private.new_badges (
  id text primary key check (id ~ '^(item|character|game|mode):[a-z0-9_]{1,60}$'),
  added_at timestamptz not null default now()
);
alter table private.new_badges enable row level security;

-- Le card con la striscia, dall'ultima aggiunta: le leggono il gioco e il pannello.
create or replace function public.new_badges()
returns text[]
language sql stable security definer set search_path = ''
as $$
  select coalesce(array_agg(b.id order by b.added_at desc, b.id), '{}') from private.new_badges b
$$;

-- Per l'admin: mette (p_on) o toglie la striscia a queste card. Restituisce l'elenco aggiornato.
create or replace function public.admin_set_badges(p_ids text[], p_on boolean)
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

-- le API vedono subito le funzioni nuove
notify pgrst, 'reload schema';

commit;
