// Ayo Volley online: il collegamento tra i due telefoni durante una partita.
//
// Quando una sfida della sala (online.js) viene accettata, i due telefoni entrano in un canale Realtime
// tutto loro (`ayo-volley-match-<id>`). Ognuno gioca la partita sul suo telefono, con la sua squadra
// vicina alla telecamera ('home') e l'altro di là dalla rete ('away'): niente stato condiviso, solo le
// mosse. Ogni volta che un giocatore decide qualcosa (dove battere, la barra della ricezione, a chi
// alzare, dove schiacciare) il suo telefono calcola anche la fortuna del colpo e manda il risultato:
// l'altro telefono lo rigioca uguale, specchiato (vedi onlinePlay.js).
//
// Messaggi:
//   hello { profile, got }   chi sono: nome, squadra, campo, vestiti di Ayo, statistiche. `got` = ho già il tuo
//   ready { got }            ho caricato i personaggi 3D
//   move  { seq, ... }       una mossa della partita, in ordine (seq da 1); chi ne perde una la richiede
//   resend { from }          rimandami le mosse da `from` in poi (dopo una connessione persa)
//   spot  { i, x, y }        ho spostato un mio giocatore col dito (solo per vederlo uguale, non conta)
//   bye   { reason }         esco dalla partita (chi resta vince)
// Chi sparisce dalla presence per più di GONE_MS ha abbandonato.
import { joinChannel } from '../../cloud/realtime.js';
import { AYO_ID, AYO_MODEL, characterStats, modelPath } from '../../characters.js';
import { specialWorn } from '../../catalog.js';
import { getEquipped, getVolleySetup } from '../../save.js';

const VERSION = 1;
export const GONE_MS = 20000; // tempo per tornare dopo una connessione persa

let link = null;

export const currentMatch = () => link;

// Il modello 3D di un personaggio; quello di Ayo dipende dai vestiti (versione speciale) di chi lo gioca.
export function modelFor(id, equipped) {
  if (id !== AYO_ID) return modelPath(id);
  try {
    return specialWorn(equipped)?.model ?? AYO_MODEL;
  } catch {
    return AYO_MODEL;
  }
}

// Il nome di Ayo per chi lo gioca (Ayo Robot, Baby Ayo...).
export function ayoNameFor(equipped) {
  try {
    return specialWorn(equipped)?.name ?? 'Ayo';
  } catch {
    return 'Ayo';
  }
}

function myProfile(name) {
  const setup = getVolleySetup();
  return {
    v: VERSION,
    name,
    team: setup.home,
    mode: setup.mode,
    equipped: getEquipped(),
    // le statistiche le calcola ognuno sul suo telefono: quelle di Ayo hanno i +1 degli handshake
    stats: setup.home.map((id) => characterStats(id, 'volley')),
  };
}

// Apre il collegamento per la partita trovata nella sala: match = { id, host, opponent }.
export function openMatch(match, myName) {
  closeMatch();
  link = createLink(match, myName);
  return link;
}

export function closeMatch(reason = null) {
  if (!link) return;
  const old = link;
  link = null;
  old.close(reason);
}

function createLink(match, myName) {
  const role = match.host ? 'host' : 'guest';
  const otherRole = match.host ? 'guest' : 'host';
  const listeners = new Set();
  const state = {
    id: match.id,
    host: match.host,
    opponentName: String(match.opponent?.name ?? '?'),
    mine: myProfile(myName),
    theirs: null,
    readyMe: false,
    readyThem: false,
    gone: false, // l'avversario ha abbandonato (o è sparito troppo a lungo)
    left: false, // l'avversario c'era (presence)
    status: 'connecting',
    closed: false,
  };
  const sent = []; // mosse mandate (per rimandarle)
  const inbox = new Map(); // seq → mossa ricevuta
  let nextRead = 1; // la prossima mossa da consegnare alla partita
  let reader = null; // { resolve } di chi aspetta la prossima mossa
  let goneTimer = null;
  let seen = false;

  const emit = (event, data) => {
    for (const fn of [...listeners]) {
      try {
        fn(event, data);
      } catch (error) {
        console.error(error);
      }
    }
  };

  const deliver = () => {
    if (!reader || !inbox.has(nextRead)) return;
    const move = inbox.get(nextRead);
    inbox.delete(nextRead);
    nextRead += 1;
    const r = reader;
    reader = null;
    r(move);
  };

  const opponentGone = (reason) => {
    if (state.gone || state.closed) return;
    state.gone = true;
    emit('gone', { reason });
  };

  const send = (event, payload = {}) => channel.send(event, { ...payload, to: otherRole, mid: state.id });

  const onBroadcast = (event, msg) => {
    if (state.closed || msg.mid !== state.id || msg.to !== role) return;
    switch (event) {
      case 'hello':
        if (msg.profile?.v !== VERSION) return;
        if (!state.theirs) {
          state.theirs = msg.profile;
          emit('hello', state.theirs);
        }
        if (!msg.got) send('hello', { profile: state.mine, got: true });
        break;
      case 'ready':
        if (!state.readyThem) {
          state.readyThem = true;
          emit('ready');
        }
        if (!msg.got && state.readyMe) send('ready', { got: true });
        break;
      case 'move':
        if (typeof msg.seq !== 'number' || msg.seq < nextRead || inbox.has(msg.seq)) return;
        inbox.set(msg.seq, msg.move);
        // ne manca qualcuna prima: la richiedo
        if (msg.seq > nextRead && !inbox.has(nextRead)) send('resend', { from: nextRead });
        deliver();
        break;
      case 'resend':
        for (const item of sent) if (item.seq >= msg.from) send('move', item);
        break;
      case 'spot':
        emit('spot', msg);
        break;
      case 'bye':
        opponentGone(msg.reason ?? 'quit');
        break;
      default:
        break;
    }
  };

  const onPresence = (list) => {
    if (state.closed) return;
    const here = Boolean(list[otherRole]);
    if (here) {
      seen = true;
      clearTimeout(goneTimer);
      goneTimer = null;
      if (state.left) {
        state.left = false;
        emit('back');
      }
    } else if (seen && !goneTimer && channel.isJoined()) {
      state.left = true;
      emit('away');
      goneTimer = setTimeout(() => opponentGone('lost'), GONE_MS);
    }
  };

  const channel = joinChannel(`ayo-volley-match-${state.id}`, {
    presenceKey: role,
    onPresence,
    onBroadcast,
    onStatus: (s) => {
      const was = state.status;
      state.status = s;
      if (s === 'joined') {
        // appena entrato (o rientrato): mi presento e chiedo le mosse perse
        send('hello', { profile: state.mine, got: Boolean(state.theirs) });
        if (state.readyMe) send('ready', { got: state.readyThem });
        if (was === 'offline') send('resend', { from: nextRead });
      }
      emit('status', s);
    },
  });
  channel.track({ role, v: VERSION });

  return Object.assign(state, {
    on(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    setReady() {
      if (state.readyMe) return;
      state.readyMe = true;
      send('ready', { got: state.readyThem });
    },
    // Manda una mossa (in ordine).
    sendMove(move) {
      const item = { seq: sent.length + 1, move };
      sent.push(item);
      send('move', item);
    },
    // La prossima mossa dell'avversario (promessa). Dopo la fine non arriva più niente.
    nextMove() {
      return new Promise((resolve) => {
        reader = resolve;
        deliver();
      });
    },
    sendSpot(i, x, y) {
      send('spot', { i, x: Math.round(x), y: Math.round(y) });
    },
    close(reason = null) {
      if (state.closed) return;
      if (reason) send('bye', { reason });
      state.closed = true;
      clearTimeout(goneTimer);
      reader = null;
      listeners.clear();
      // un attimo perché il bye parta
      setTimeout(() => channel.leave(), reason ? 300 : 0);
    },
  });
}
