  -- Migrazione 009: a cosa sta giocando chi è online (scheda Giocatori della Classifica).
  -- Il telefono scrive nella sua sessione il minigioco della partita in corso; aura_leaderboard() lo restituisce.
  --
  -- Da eseguire nel SQL Editor dopo la 008. Aggiunge una colonna e rifà una funzione, i dati restano. Si può rieseguire.
  
  begin;
  
  alter table public.sessions add column if not exists playing text check (char_length(playing) <= 40);
  grant update (last_active_at, playing) on public.sessions to authenticated;
  
  drop function if exists public.aura_leaderboard(int);
  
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
  
  revoke execute on function public.aura_leaderboard(int) from public, anon;
  grant execute on function public.aura_leaderboard(int) to authenticated;
  
  -- le API vedono subito la colonna nuova
  notify pgrst, 'reload schema';
  
  commit;
