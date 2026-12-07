-- 002: il codice di recupero lo vede solo l'amministratore, non il giocatore.
--
-- Prima nel database c'era solo l'impronta del codice (non si poteva rileggere) e il gioco lo mostrava
-- al giocatore. Adesso il codice è salvato in chiaro nello schema private (che le API non espongono:
-- lo leggono solo la dashboard di Supabase e le funzioni del database) e il giocatore non lo vede mai.
-- Se cambia telefono, chiede il codice all'amministratore, che lo legge nella vista player_overview.
--
-- Da eseguire UNA VOLTA nel SQL Editor del progetto che ha già lo schema 001 (supabase/schema.sql
-- della prima versione). Su un progetto nuovo basta supabase/schema.sql, che contiene già tutto.
--
-- I codici di prima non si possono rileggere (c'era solo l'impronta): i giocatori che esistono già
-- ricevono un codice nuovo.

begin;

alter table private.player_secrets add column code text;
update private.player_secrets set code = private.make_recovery_code();
alter table private.player_secrets alter column code set not null;
alter table private.player_secrets drop column code_hash;

-- Primo accesso: crea il giocatore e il suo codice. Il codice torna al gioco solo perché il telefono
-- possa ricollegarsi da solo se perde la sessione: il gioco non lo mostra.
create or replace function public.create_player(p_name text)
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

  return jsonb_build_object('ok', true, 'player_id', v_player, 'name', v_name, 'recovery_code', v_code);
end
$$;

-- Recupero su un dispositivo nuovo: nome + codice (dato dall'amministratore).
create or replace function public.recover_player(p_name text, p_code text)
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

-- Il giocatore non può più cambiarsi il codice da solo.
drop function public.new_recovery_code();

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
revoke execute on function private.reset_recovery_code(text) from public;

-- Riepilogo per l'amministratore, ora col codice di recupero accanto al nome.
drop view public.player_overview;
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
revoke all on public.player_overview from anon, authenticated;

commit;
