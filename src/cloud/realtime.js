// Client minimo per Supabase Realtime (WebSocket, protocollo Phoenix 1.0.0), senza librerie.
// Serve per giocare online tra telefoni: sapere chi è collegato in quel momento (presence) e mandarsi
// messaggi (broadcast). I messaggi passano da Supabase ma non finiscono nel database: niente tabelle.
//
// Si usano canali pubblici: basta la chiave pubblica (in Supabase, Realtime → Settings, l'accesso pubblico
// ai canali deve restare attivo). Se il telefono ha la sessione anonima del gioco, la si manda comunque.
//
//   const ch = joinChannel('ayo-volley-lobby', { presenceKey, onPresence, onBroadcast, onStatus });
//   ch.track({ name: 'Ayo' });          // cosa vedono gli altri di me (si richiama per cambiarlo)
//   ch.send('invite', { to: 'k2' });    // a tutti gli altri nel canale
//   ch.leave();
//
// Se la connessione cade si ricollega da sola (RETRY_MS) e ripete l'ultimo track.
import { SUPABASE_KEY, SUPABASE_URL } from './config.js';
import { realtimeToken } from './supabase.js';

const HEARTBEAT_MS = 25000;
const RETRY_MS = [1000, 2000, 5000, 10000];
const SOCKET_URL = `${SUPABASE_URL.replace(/^http/, 'ws')}/realtime/v1/websocket?apikey=${encodeURIComponent(SUPABASE_KEY)}&vsn=1.0.0`;

// status: 'connecting' | 'joined' | 'offline' | 'closed'
export function joinChannel(name, { presenceKey = '', onPresence = () => {}, onBroadcast = () => {}, onStatus = () => {} } = {}) {
  const topic = `realtime:${name}`;
  let ws = null;
  let ref = 0;
  let joinRef = null;
  let joined = false;
  let closed = false;
  let heartbeat = null;
  let retry = null;
  let attempts = 0;
  let meta = null; // ultimo track, ripetuto dopo ogni riconnessione
  let presence = {}; // chiave → [meta con phx_ref]
  let early = []; // chi è entrato o uscito prima che arrivasse l'elenco iniziale (null = elenco arrivato)
  const queue = []; // messaggi mandati prima di entrare nel canale

  const status = (s) => {
    try {
      onStatus(s);
    } catch (error) {
      console.error(error);
    }
  };

  const raw = (message) => {
    if (ws?.readyState === WebSocket.OPEN) ws.send(JSON.stringify(message));
  };

  const push = (event, payload) => {
    ref += 1;
    const message = { topic, event, payload, ref: String(ref), join_ref: joinRef };
    if (joined) raw(message);
    else queue.push(message);
  };

  // Elenco di chi c'è: { chiave: meta } (una connessione per chiave: l'ultima vince).
  const emitPresence = () => {
    const list = {};
    for (const [key, metas] of Object.entries(presence)) {
      if (metas.length) list[key] = metas[metas.length - 1];
    }
    try {
      onPresence(list);
    } catch (error) {
      console.error(error);
    }
  };

  const applyDiff = ({ joins = {}, leaves = {} }) => {
    for (const [key, { metas = [] }] of Object.entries(leaves)) {
      const gone = new Set(metas.map((m) => m.phx_ref));
      presence[key] = (presence[key] ?? []).filter((m) => !gone.has(m.phx_ref));
      if (!presence[key].length) delete presence[key];
    }
    for (const [key, { metas = [] }] of Object.entries(joins)) {
      const fresh = new Set(metas.map((m) => m.phx_ref));
      presence[key] = [...(presence[key] ?? []).filter((m) => !fresh.has(m.phx_ref)), ...metas];
    }
    emitPresence();
  };

  const onMessage = (event) => {
    let msg;
    try {
      msg = JSON.parse(event.data);
    } catch {
      return;
    }
    if (msg.topic !== topic) return;
    switch (msg.event) {
      case 'phx_reply':
        if (msg.ref === joinRef) {
          if (msg.payload?.status === 'ok') {
            joined = true;
            attempts = 0;
            status('joined');
            if (meta) raw({ topic, event: 'presence', payload: { type: 'presence', event: 'track', payload: meta }, ref: String(++ref), join_ref: joinRef });
            while (queue.length) raw({ ...queue.shift(), join_ref: joinRef });
          } else {
            console.warn('Realtime: ingresso nel canale rifiutato', msg.payload);
            reconnect();
          }
        }
        break;
      case 'presence_state':
        presence = {};
        for (const [key, { metas = [] }] of Object.entries(msg.payload ?? {})) presence[key] = metas;
        // l'elenco può essere più vecchio di loro: senza riapplicarli, chi entra insieme a me non si vedrebbe
        for (const diff of early ?? []) applyDiff(diff);
        early = null;
        emitPresence();
        break;
      case 'presence_diff':
        early?.push(msg.payload ?? {});
        applyDiff(msg.payload ?? {});
        break;
      case 'broadcast':
        try {
          onBroadcast(msg.payload?.event, msg.payload?.payload ?? {});
        } catch (error) {
          console.error(error);
        }
        break;
      case 'phx_error':
      case 'phx_close':
        if (!closed) reconnect();
        break;
      default:
        break;
    }
  };

  const connect = async () => {
    if (closed) return;
    status('connecting');
    const token = await realtimeToken();
    if (closed) return;
    try {
      ws = new WebSocket(SOCKET_URL);
    } catch {
      reconnect();
      return;
    }
    ws.onopen = () => {
      ref += 1;
      joinRef = String(ref);
      raw({
        topic,
        event: 'phx_join',
        payload: {
          config: { broadcast: { ack: false, self: false }, presence: { key: presenceKey, enabled: true }, postgres_changes: [], private: false },
          ...(token ? { access_token: token } : {}),
        },
        ref: joinRef,
        join_ref: joinRef,
      });
      clearInterval(heartbeat);
      heartbeat = setInterval(() => raw({ topic: 'phoenix', event: 'heartbeat', payload: {}, ref: String(++ref) }), HEARTBEAT_MS);
    };
    ws.onmessage = onMessage;
    ws.onclose = () => {
      if (!closed) reconnect();
    };
    ws.onerror = () => {};
  };

  function reconnect() {
    if (closed || retry) return;
    joined = false;
    clearInterval(heartbeat);
    const old = ws;
    ws = null;
    if (old) {
      old.onclose = null;
      old.onmessage = null;
      try {
        old.close();
      } catch {
        // già chiusa
      }
    }
    // senza connessione nessuno è più visibile
    presence = {};
    early = [];
    emitPresence();
    status('offline');
    const wait = RETRY_MS[Math.min(attempts, RETRY_MS.length - 1)];
    attempts += 1;
    retry = setTimeout(() => {
      retry = null;
      connect();
    }, wait);
  }

  connect();

  return {
    track(next) {
      meta = next;
      if (joined) push('presence', { type: 'presence', event: 'track', payload: meta });
    },
    send(event, payload = {}) {
      push('broadcast', { type: 'broadcast', event, payload });
    },
    isJoined: () => joined,
    leave() {
      if (closed) return;
      if (joined) raw({ topic, event: 'phx_leave', payload: {}, ref: String(++ref), join_ref: joinRef });
      closed = true;
      clearTimeout(retry);
      clearInterval(heartbeat);
      const old = ws;
      ws = null;
      // un attimo per far partire il phx_leave
      setTimeout(() => {
        try {
          old?.close();
        } catch {
          // già chiusa
        }
      }, 100);
      status('closed');
    },
  };
}
