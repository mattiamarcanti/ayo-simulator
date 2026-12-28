// Gioco online: sala d'attesa e inviti tra giocatori collegati in quel momento. La usano Ayo Volley e Ayodoku,
// ognuno con la sua sala.
//
// Tutti quelli nella sala d'attesa (OnlineLobbyScene) stanno nel canale Realtime del loro gioco: ognuno si fa
// vedere con la presence (nome, livello, vestiti per la faccia, stato e quello che aggiunge il gioco) e gli
// inviti sono messaggi broadcast con il destinatario (`to`), che gli altri ignorano. Niente passa dal database.
//
// Un gioco è descritto da { id, channel, version, events, meta }:
// - channel: nome del canale; version: per riconoscere i telefoni con una versione diversa della sala
// - events: { invite, match }, i nomi delle attività nel database online
// - meta(): cosa aggiungere a quello che gli altri vedono di me (es. la squadra)
//
// Messaggi:  invite { id, from, to, data }   reply { id, from, to, accept, reason }   cancel { id, from, to }
// (`data`, facoltativo: come si gioca, es. la modalità di Ayodoku)
// Stati (`status` nella presence): free = libero, inviting = ha sfidato qualcuno, invited = ha una sfida
// da rispondere, playing = ha accettato (partita trovata). Chi non è libero risponde da solo "occupato".
//
// La sala vive qui e non nella scena, così una rotazione del telefono (la scena si ricostruisce) non fa
// uscire nessuno. Si esce col pulsante indietro (leaveLobby) o poco dopo che la scena si chiude
// (releaseLobby), se non si riapre subito.
import { getPlayer, isCloudEnabled, track, uuid } from '../cloud/cloud.js';
import { joinChannel } from '../cloud/realtime.js';
import { getEquipped, levelInfo } from '../save.js';

export const INVITE_MS = 30000; // tempo per rispondere a una sfida
const RELEASE_MS = 600;
const REPEAT_MS = 2500; // una sfida che l'altro non ha ricevuto si rimanda
const LOCAL = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);

let lobby = null;
let releaseTimer = null;

// Chi sono online: il nome del gioco online. In locale (prove) va bene anche senza account:
// ?nick=Nome nell'indirizzo, altrimenti "Prova" con un numero.
function identity() {
  const player = getPlayer();
  if (player && isCloudEnabled()) return { id: player.id, name: player.name };
  if (!LOCAL) return null;
  let nick = null;
  try {
    nick = new URLSearchParams(location.search).get('nick');
  } catch {
    // niente
  }
  return { id: null, name: (nick || `Prova ${Math.floor(Math.random() * 900 + 100)}`).slice(0, 16) };
}

// Si può entrare nella sala? { ok, reason } con il motivo da mostrare se no.
export function onlineAvailability() {
  if (!LOCAL && !isCloudEnabled()) return { ok: false, reason: 'Il gioco online è spento.' };
  if (!identity()) return { ok: false, reason: 'Per giocare online serve un nome: apri il gioco con internet e sceglilo.' };
  if (navigator.onLine === false) return { ok: false, reason: 'Serve internet per giocare online.' };
  return { ok: true, reason: null };
}

// Entra nella sala d'attesa di un gioco (o riprende quella già aperta). `listener(event, data)` riceve:
// players, status, incoming, outgoing, answer { accepted, reason }, cancelled { reason }, match.
export function enterLobby(game, listener) {
  clearTimeout(releaseTimer);
  releaseTimer = null;
  if (lobby && lobby.game.id !== game.id) leaveLobby();
  if (!lobby) {
    const me = identity();
    if (!me) return null;
    lobby = createLobby(game, me);
  }
  lobby.listener = listener;
  return lobby;
}

// La scena della sala si chiude: si esce, a meno che si riapra subito (es. telefono girato).
export function releaseLobby() {
  if (!lobby) return;
  lobby.listener = null;
  clearTimeout(releaseTimer);
  releaseTimer = setTimeout(leaveLobby, RELEASE_MS);
}

export function leaveLobby() {
  clearTimeout(releaseTimer);
  releaseTimer = null;
  if (!lobby) return;
  lobby.close();
  lobby = null;
}

function createLobby(game, me) {
  const key = uuid(); // una per apertura: lo stesso giocatore su due telefoni sono due voci
  const state = {
    key,
    game,
    me,
    listener: null,
    status: 'connecting',
    players: {}, // chiave → { name, level, equipped, status, ...quello del gioco }
    outgoing: null, // { id, to, player, data, until, timer, repeat }
    incoming: null, // { id, from, player, data, until, timer }
    match: null, // { id, opponentKey, opponent, host, data }
  };

  let answered = null; // l'ultima risposta data a una sfida (per ripeterla, se si è persa)

  const emit = (event, data) => {
    try {
      state.listener?.(event, data);
    } catch (error) {
      console.error(error);
    }
  };

  const busy = () => Boolean(state.outgoing || state.incoming || state.match);
  const myStatus = () => (state.match ? 'playing' : state.outgoing ? 'inviting' : state.incoming ? 'invited' : 'free');

  const meta = () => ({
    ...game.meta?.(),
    v: game.version,
    name: me.name,
    playerId: me.id,
    level: levelInfo().level,
    equipped: getEquipped(),
    status: myStatus(),
  });

  const updatePresence = () => channel.track(meta());

  const send = (event, payload) => channel.send(event, { ...payload, from: key });

  function clearOutgoing() {
    clearTimeout(state.outgoing?.timer);
    clearInterval(state.outgoing?.repeat);
    state.outgoing = null;
  }

  function clearIncoming() {
    clearTimeout(state.incoming?.timer);
    state.incoming = null;
  }

  const onPresence = (list) => {
    const players = {};
    for (const [k, m] of Object.entries(list)) {
      if (k !== key && m?.v === game.version) players[k] = m;
    }
    state.players = players;
    // chi se ne va porta via la sua sfida
    if (state.outgoing && !players[state.outgoing.to] && channel.isJoined()) {
      clearOutgoing();
      updatePresence();
      emit('cancelled', { reason: 'left' });
    }
    if (state.incoming && !players[state.incoming.from] && channel.isJoined()) {
      clearIncoming();
      updatePresence();
      emit('cancelled', { reason: 'left' });
    }
    emit('players', players);
  };

  const onBroadcast = (event, msg) => {
    if (msg.to !== key || !msg.from) return;
    if (event === 'invite') {
      if (msg.id === state.incoming?.id) return;
      if (msg.id === answered?.id) {
        send('reply', answered);
        return;
      }
      if (busy()) {
        send('reply', { id: msg.id, to: msg.from, accept: false, reason: 'busy' });
        return;
      }
      const player = state.players[msg.from] ?? { name: msg.name ?? '?' };
      state.incoming = {
        id: msg.id,
        from: msg.from,
        player,
        data: msg.data ?? null,
        until: Date.now() + INVITE_MS,
        // senza risposta, la sfida scade da sola
        timer: setTimeout(() => decline('timeout'), INVITE_MS),
      };
      updatePresence();
      emit('incoming', state.incoming);
    } else if (event === 'reply') {
      if (state.outgoing?.id !== msg.id) return;
      const { to, player, data } = state.outgoing;
      clearOutgoing();
      if (msg.accept) {
        state.match = { id: msg.id, opponentKey: to, opponent: player, host: true, data };
        track(game.events.match, { opponent: player.name, host: true, ...data });
        updatePresence();
        emit('answer', { accepted: true });
        emit('match', state.match);
      } else {
        updatePresence();
        emit('answer', { accepted: false, reason: msg.reason ?? 'declined' });
      }
    } else if (event === 'cancel') {
      if (state.incoming?.id === msg.id) {
        clearIncoming();
      } else if (state.match?.id === msg.id) {
        state.match = null;
      } else {
        return;
      }
      updatePresence();
      emit('cancelled', { reason: msg.reason ?? 'cancelled' });
    }
  };

  const channel = joinChannel(game.channel, {
    presenceKey: key,
    onPresence,
    onBroadcast,
    onStatus: (s) => {
      state.status = s;
      emit('status', s);
    },
  });
  updatePresence();

  // Sfida un giocatore della sala (data: come si gioca, lo decide chi sfida).
  function invite(to, data = null) {
    const player = state.players[to];
    if (!player || busy() || player.status !== 'free') return false;
    const id = uuid();
    state.outgoing = {
      id,
      to,
      player,
      data,
      until: Date.now() + INVITE_MS,
      timer: setTimeout(() => cancelInvite('timeout'), INVITE_MS),
    };
    const sendInvite = () => send('invite', { id, to, name: me.name, ...(data ? { data } : {}) });
    sendInvite();
    // chi l'ha ricevuta risulta "invited"; altrimenti si è persa la sfida (o la risposta)
    state.outgoing.repeat = setInterval(() => {
      if (state.players[to]?.status !== 'invited') sendInvite();
    }, REPEAT_MS);
    track(game.events.invite, { opponent: player.name, ...data });
    updatePresence();
    emit('outgoing', state.outgoing);
    return true;
  }

  // Ritira la sfida fatta (anche quando scade il tempo).
  function cancelInvite(reason = 'cancelled') {
    if (!state.outgoing) return;
    const { id, to } = state.outgoing;
    clearOutgoing();
    send('cancel', { id, to, reason });
    updatePresence();
    emit(reason === 'timeout' ? 'answer' : 'cancelled', reason === 'timeout' ? { accepted: false, reason: 'timeout' } : { reason: 'mine' });
  }

  function accept() {
    if (!state.incoming) return;
    const { id, from, player, data } = state.incoming;
    clearIncoming();
    answered = { id, to: from, accept: true };
    send('reply', answered);
    state.match = { id, opponentKey: from, opponent: player, host: false, data };
    track(game.events.match, { opponent: player.name, host: false, ...data });
    updatePresence();
    emit('match', state.match);
  }

  function decline(reason = 'declined') {
    if (!state.incoming) return;
    const { id, from } = state.incoming;
    clearIncoming();
    answered = { id, to: from, accept: false, reason };
    send('reply', answered);
    updatePresence();
    emit('cancelled', { reason: reason === 'timeout' ? 'expired' : 'mine' });
  }

  // Si va a giocare: la partita trovata non è più della sala (uscendo non si avvisa l'avversario,
  // che sta andando a giocare anche lui).
  function handOff() {
    state.match = null;
  }

  // Fine della partita trovata: si torna liberi nella sala.
  function endMatch() {
    if (!state.match) return;
    state.match = null;
    updatePresence();
  }

  function close() {
    if (state.outgoing) send('cancel', { id: state.outgoing.id, to: state.outgoing.to, reason: 'left' });
    if (state.incoming) send('reply', { id: state.incoming.id, to: state.incoming.from, accept: false, reason: 'left' });
    if (state.match) send('cancel', { id: state.match.id, to: state.match.opponentKey, reason: 'left' });
    clearOutgoing();
    clearIncoming();
    state.match = null;
    channel.leave();
  }

  return Object.assign(state, { invite, cancelInvite, accept, decline, handOff, endMatch, close, refresh: updatePresence });
}
