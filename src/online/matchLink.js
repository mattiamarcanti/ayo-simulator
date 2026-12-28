// Gioco online: il collegamento tra i due telefoni durante una partita. Lo usano Ayo Volley (ayoVolley/onlineMatch.js)
// e Ayodoku (ayodoku/duel.js).
//
// Quando una sfida della sala (lobby.js) viene accettata, i due telefoni entrano in un canale Realtime tutto
// loro (`<channel>-<id>`). Ognuno gioca la partita sul suo telefono: niente stato condiviso, solo le mosse.
//
// Messaggi:
//   hello { profile, got, last }  chi sono: quello che dice il gioco. `got` = ho già il tuo, `last` = mosse mandate finora
//   ready { got }            sono pronto a giocare (caricato quello che serve)
//   move  { seq, ... }       una mossa della partita, in ordine (seq da 1); chi ne perde una la richiede
//   resend { from }          rimandami le mosse da `from` in poi (dopo una connessione persa)
//   spot  { i, x, y }        Ayo Volley: ho spostato un mio giocatore col dito (solo per vederlo uguale, non conta)
//   bye   { reason }         esco dalla partita (chi resta vince)
// Chi sparisce dalla presence per più di GONE_MS ha abbandonato (evento `gone`); chi è stato lui senza
// connessione per più di GONE_MS riceve `dropped`.
import { joinChannel } from '../cloud/realtime.js';

export const GONE_MS = 20000; // tempo per tornare dopo una connessione persa
const HELLO_MS = 4000; // ogni quanto ci si risaluta: se un messaggio si è perso, l'altro lo richiede
const FREEZE_MS = 5000; // il telefono è rimasto fermo (app in secondo piano) se tra due secondi ne passano così tanti

let link = null;

export const currentMatch = () => link;

// Apre il collegamento per la partita trovata nella sala: match = { id, host, opponent, data }.
// channel: inizio del nome del canale; profile: come mi presento all'altro (con `v`, la versione del gioco online).
export function openMatch(match, { channel, profile }) {
  closeMatch();
  link = createLink(match, channel, profile);
  return link;
}

export function closeMatch(reason = null) {
  if (!link) return;
  const old = link;
  link = null;
  old.close(reason);
}

function createLink(match, channelName, profile) {
  const role = match.host ? 'host' : 'guest';
  const otherRole = match.host ? 'guest' : 'host';
  const listeners = new Set();
  const state = {
    id: match.id,
    host: match.host,
    data: match.data ?? null, // come si gioca (deciso da chi ha sfidato)
    opponentName: String(match.opponent?.name ?? '?'),
    mine: profile,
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
  let joinedOnce = false;
  let lastTick = Date.now();
  let lastHello = Date.now();
  let downAt = null; // da quando sono io a non avere la connessione (null = tutto bene)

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

  const hello = (got) => send('hello', { profile: state.mine, got, last: sent.length });

  // Le mosse dell'altro che mi mancano, se ne ha mandate fino a `last`.
  const askMissing = (last) => {
    for (let seq = nextRead; seq <= last; seq += 1) {
      if (!inbox.has(seq)) {
        send('resend', { from: seq });
        return;
      }
    }
  };

  const onBroadcast = (event, msg) => {
    if (state.closed || msg.mid !== state.id || msg.to !== role) return;
    downAt = null;
    switch (event) {
      case 'hello':
        if (msg.profile?.v !== profile.v) return;
        if (!state.theirs) {
          state.theirs = msg.profile;
          emit('hello', state.theirs);
        }
        if (!msg.got) hello(true);
        if (typeof msg.last === 'number') askMissing(msg.last);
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
      downAt = null;
      clearTimeout(goneTimer);
      goneTimer = null;
      if (state.left) {
        state.left = false;
        emit('back');
      }
    } else if (seen && !goneTimer && channel.isJoined()) {
      // torno dopo tanto e l'altro non c'è più: ero sparito io
      if (downAt && Date.now() - downAt > GONE_MS) emit('dropped');
      state.left = true;
      emit('away');
      goneTimer = setTimeout(() => opponentGone('lost'), GONE_MS);
    }
  };

  const channel = joinChannel(`${channelName}-${state.id}`, {
    presenceKey: role,
    onPresence,
    onBroadcast,
    onStatus: (s) => {
      state.status = s;
      if (s === 'joined') {
        // appena entrato (o rientrato): mi presento e chiedo le mosse perse
        hello(Boolean(state.theirs));
        if (state.readyMe) send('ready', { got: state.readyThem });
        if (joinedOnce) send('resend', { from: nextRead });
        joinedOnce = true;
      } else if (joinedOnce) {
        downAt ??= Date.now();
      }
      emit('status', s);
    },
  });
  channel.track({ role, v: profile.v });

  // Ogni secondo: da quanto manca la mia connessione? Con l'app in secondo piano il telefono si ferma e il
  // collegamento può essere caduto senza che lo sappia: si conta da quando si è fermato, e si fa un saluto (chi
  // risponde c'è ancora).
  const ticker = setInterval(() => {
    const now = Date.now();
    if (joinedOnce && now - lastTick > FREEZE_MS) {
      downAt ??= lastTick;
      if (channel.isJoined()) hello(false);
    }
    lastTick = now;
    if (channel.isJoined() && now - lastHello > HELLO_MS) {
      lastHello = now;
      hello(Boolean(state.theirs));
      if (state.readyMe && !state.readyThem) send('ready', { got: false });
    }
    if (downAt && !channel.isJoined() && now - downAt > GONE_MS) emit('dropped');
  }, 1000);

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
      clearInterval(ticker);
      reader = null;
      listeners.clear();
      // un attimo perché il bye parta
      setTimeout(() => channel.leave(), reason ? 300 : 0);
    },
  });
}
