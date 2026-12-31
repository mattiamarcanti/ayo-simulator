// Database online (Supabase): account del giocatore e registrazione di tutto quello che fa.
//
// - Il gioco funziona sempre come prima, anche senza internet: localStorage resta il salvataggio vero.
//   Il database è una copia (player_state) più lo storico (partite, acquisti, livelli, handshake, eventi).
// - Ogni attività diventa una riga in una coda salvata nel telefono (OUTBOX_KEY) e parte a gruppi quando
//   c'è rete: ogni FLUSH_MS, poco dopo un'attività, quando l'app va in sottofondo o torna la rete.
//   Ogni riga ha un id creato qui: se un invio si ripete, il database ignora i doppioni.
// - Account: al primo avvio si sceglie solo il nome (createPlayer); il database gli associa un codice di
//   recupero che il giocatore non vede (lo legge l'amministratore nella vista player_overview). Su un
//   telefono nuovo nome + codice, chiesto all'amministratore, riportano i progressi (recoverPlayer).
//   Il giocatore e il suo codice restano nel telefono (PLAYER_KEY), mai mostrati: servono solo a
//   ricollegarsi da soli se la sessione anonima si perde.
// - Le attività arrivano da save.js (onSaveEvent), dalle scene (sceneOpened in nav.js) e dai Risultati
//   (trackGameRun). Prima di scegliere il nome restano in coda e partono dopo.
// - Più dispositivi con lo stesso giocatore (es. telefono e computer): all'apertura del gioco (syncAtStart,
//   chiamato dal Boot) e quando si torna al gioco dopo almeno PULL_MS, prima di mandare il proprio
//   salvataggio si guarda quello online (pullState). Vince il più recente, secondo l'ora dell'ultima
//   modifica fatta dal giocatore (updatedAt nel salvataggio, vedi writeSave in save.js). Se vince quello
//   online, sostituisce quello del dispositivo e la schermata si ricostruisce (in un minigioco si torna
//   alla Home: la partita era partita da progressi vecchi). Va bene giocando su un dispositivo alla volta:
//   giocando su due insieme, i progressi di uno si perdono.
// - Modifiche dell'admin (monete, livello, felicità dal pannello admin/): restano in attesa nel database;
//   il telefono le guarda a ogni invio (al massimo ogni CHANGES_MS, e sempre all'apertura e al ritorno),
//   le applica sopra i suoi progressi (applyAdminChange in save.js) e le segna come fatte (applyChanges).
import { CLOUD_ENABLED } from './config.js';
import * as api from './supabase.js';
import { applyAdminChange, getSaveSnapshot, getSaveUpdatedAt, onSaveEvent, replaceSave, touchSave } from '../save.js';

const PLAYER_KEY = 'ayo-simulator-player';
const OUTBOX_KEY = 'ayo-simulator-outbox';
const MAX_OUTBOX = 1500; // oltre, si buttano gli eventi più vecchi (partite e acquisti restano)
const BATCH = 200; // righe per richiesta
const FLUSH_MS = 30000;
const SOON_MS = 4000; // invio poco dopo un'attività
const STATE_MS = 4000; // il salvataggio parte qualche secondo dopo l'ultima modifica
const MAX_USAGE = 200; // aperture del gioco col tempo ancora da mandare
const MAX_ERRORS = 20; // errori JavaScript registrati al massimo per ogni apertura del gioco
const PULL_MS = 30000; // tornando al gioco dopo almeno questo tempo si riguarda il salvataggio online
const CHANGES_MS = 60000; // ogni quanto, al massimo, si chiede se l'admin ha cambiato qualcosa
const USAGE_KEY = 'ayo-simulator-usage'; // tempo di gioco da mandare: { id della sessione: secondi }
const USAGE_TICK_MS = 5000;
const USAGE_MAX_STEP_MS = 15000; // un salto più lungo tra due conteggi = telefono sospeso, non gioco
const APPLIED_KEY = 'ayo-simulator-admin-changes'; // modifiche dell'admin già applicate (per non rifarle)
// schermate che si possono ricostruire se arriva un salvataggio più recente da un altro dispositivo
const SAFE_SCENES = ['Home', 'Minigames', 'Shop', 'Wardrobe', 'Characters', 'Settings', 'Leaderboard'];

// Messaggi per il giocatore, dagli errori di Supabase e delle funzioni del database.
const MESSAGES = {
  offline: 'Serve internet. Riprova quando sei online.',
  name_taken: 'Questo nome è già preso. Scegline un altro.',
  invalid_name: 'Il nome deve avere da 2 a 16 caratteri.',
  wrong_name_or_code: 'Nome o codice sbagliato.',
  locked: 'Troppi tentativi sbagliati. Riprova tra 15 minuti.',
  no_player: 'Questo telefono non ha ancora un account.',
  disabled: 'Il gioco online è spento.',
  error: 'Qualcosa è andato storto. Riprova.',
};
export const cloudMessage = (code) => MESSAGES[code] ?? MESSAGES.error;

const read = (key, fallback) => {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? fallback;
  } catch {
    return fallback;
  }
};
const write = (key, value) => {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // spazio pieno: resta in memoria
  }
};

export function uuid() {
  if (crypto.randomUUID) return crypto.randomUUID();
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

const nowIso = () => new Date().toISOString();

let player = read(PLAYER_KEY, null); // { id, name, recoveryCode }
let outbox = read(OUTBOX_KEY, []); // [{ table, row }]
if (!Array.isArray(outbox)) outbox = [];

const sessionId = uuid();
let started = false;
let minigames = [];
let lastScene = null;
let run = null; // partita in corso: { minigameId, sceneKey, startedAt }
let playing = null; // minigioco (o modalità) della partita sullo schermo, null altrove: lo vedono gli altri nella Classifica
let playingColumn = true; // false se il database non ha ancora la colonna sessions.playing (migrazione 009)
let usageMs = 0; // tempo col gioco sullo schermo in questa apertura
let usageAt = 0; // ultimo conteggio
let usageVisible = false; // il gioco era sullo schermo all'ultimo conteggio
let usageSent = -1; // secondi già arrivati al database
let usageColumn = true; // false se il database non ha ancora la colonna sessions.active_s (migrazione 010)
let linked = false; // questo telefono è collegato al giocatore (verificato in questa apertura)
let stateDirty = true; // il salvataggio va mandato (all'avvio sempre)
let flushing = null;
let soonTimer = null;
let stateTimer = null;
let lastSync = null;
let lastError = null;
let errorCount = 0;
let needPull = true; // va guardato il salvataggio online prima di mandare il nostro
let lastPull = 0;
let lastChanges = 0; // ultima volta che si è chiesto se ci sono modifiche dell'admin
let currentScene = null; // l'ultima scena aperta (per ricostruirla dopo un salvataggio arrivato online)

export const isCloudEnabled = () => CLOUD_ENABLED;
// Il giocatore di questo telefono: { id, name } (il codice di recupero non esce da qui: non si mostra).
export const getPlayer = () => (player ? { id: player.id, name: player.name } : null);
// Va chiesto il nome: gioco online acceso e nessun account su questo telefono.
export const needsName = () => CLOUD_ENABLED && !player;

function storePlayer(next) {
  player = next;
  write(PLAYER_KEY, player);
}

// ------------------------------------------------------------------ avvio

// Da chiamare una volta, dopo aver caricato il salvataggio. `list` = MINIGAMES del registro.
export function initCloud(list = []) {
  minigames = list;
  if (started || !CLOUD_ENABLED) return;
  started = true;

  onSaveEvent(onSave);
  queue('sessions', {
    id: sessionId,
    started_at: nowIso(),
    last_active_at: nowIso(),
    standalone: navigator.standalone === true || matchMedia('(display-mode: standalone)').matches,
    device: navigator.userAgent.slice(0, 300),
    app_version: null,
  }, false);

  countUsage();
  setInterval(countUsage, USAGE_TICK_MS);
  setInterval(() => flush(), FLUSH_MS);
  addEventListener('online', () => flush());
  document.addEventListener('visibilitychange', () => {
    countUsage();
    if (document.visibilityState === 'hidden') {
      flush();
    } else if (Date.now() - lastPull > PULL_MS) {
      // di ritorno al gioco: nel frattempo si potrebbe aver giocato su un altro dispositivo
      // (o l'admin potrebbe aver cambiato qualcosa)
      needPull = true;
      lastChanges = 0;
      flush();
    }
  });
  addEventListener('error', (event) => trackError(event.message, event.filename, event.lineno));
  addEventListener('unhandledrejection', (event) => trackError(String(event.reason?.message ?? event.reason), null, null));
  scheduleFlush(1500);
}

// Tempo di gioco: conta solo quando il gioco è sullo schermo. Resta nel telefono (USAGE_KEY) finché non arriva al
// database, così conta anche quello giocato offline e poi chiuso.
function countUsage() {
  const now = Date.now();
  if (usageVisible) usageMs += Math.min(Math.max(now - usageAt, 0), USAGE_MAX_STEP_MS);
  usageAt = now;
  const counted = usageVisible;
  usageVisible = document.visibilityState === 'visible';
  if (!counted) return;
  const usage = read(USAGE_KEY, {});
  usage[sessionId] = Math.round(usageMs / 1000);
  const ids = Object.keys(usage);
  if (ids.length > MAX_USAGE) delete usage[ids[0]];
  write(USAGE_KEY, usage);
}

function trackError(message, source, line) {
  if (errorCount >= MAX_ERRORS) return;
  errorCount += 1;
  track('error', {
    message: String(message ?? '').slice(0, 300),
    source: source ? String(source).slice(-120) : null,
    line: line ?? null,
    scene: lastScene,
  });
}

// ------------------------------------------------------------------ coda delle attività

function queue(table, row, soon = true) {
  if (!CLOUD_ENABLED) return;
  outbox.push({ table, row });
  while (outbox.length > MAX_OUTBOX) {
    const i = outbox.findIndex((entry) => entry.table === 'events');
    outbox.splice(i >= 0 ? i : 0, 1);
  }
  write(OUTBOX_KEY, outbox);
  if (soon) scheduleFlush(SOON_MS);
}

// Evento generico (tabella events): tipo in minuscolo con _ (es. 'scene_open') e dati.
export function track(type, data = {}) {
  queue('events', { id: uuid(), session_id: sessionId, type, data, client_at: nowIso() });
}

function onSave(type, data) {
  const at = nowIso();
  switch (type) {
    case 'save':
      stateDirty = true;
      clearTimeout(stateTimer);
      stateTimer = setTimeout(() => flush(), STATE_MS);
      break;
    case 'purchase':
      queue('purchases', {
        id: uuid(), session_id: sessionId, kind: data.kind, target_id: data.id, price: data.price,
        coins_after: data.coinsAfter, client_at: at,
      });
      break;
    case 'level_up':
      queue('level_ups', {
        id: uuid(), session_id: sessionId, game_run_id: data.gameRunId ?? null, level: data.level,
        aura_total: data.auraTotal, unlocked: data.unlocked ?? [], client_at: at,
      });
      break;
    case 'handshake':
      // stat: le due statistiche salite, es. "volley.attack+battle.hp"
      queue('handshakes', {
        id: uuid(), session_id: sessionId, day: data.day, type: data.type ?? 'unknown',
        stat: [data.stat, data.battle].filter(Boolean).join('+') || null,
        attempts: data.attempts ?? 1, happiness_after: data.happiness ?? null, client_at: at,
      });
      break;
    case 'admin_change':
    case 'equip':
    case 'unequip':
    case 'setting':
    case 'save_replaced':
      track(type, data);
      break;
    default:
      break;
  }
}

// Scena aperta (da enterScene in nav.js). Tiene anche il conto delle partite: una partita comincia
// quando si entra nella scena di gioco di un minigioco (non in quella di preparazione, es. la scelta
// delle squadre) e finisce nei Risultati (trackGameRun) oppure uscendo prima (evento minigame_quit).
export function sceneOpened(scene) {
  if (!CLOUD_ENABLED) return;
  currentScene = scene;
  const key = scene.scene.key;
  if (key !== lastScene) {
    lastScene = key;
    track('scene_open', { scene: key });
  }
  const game = scene.minigameId ? minigames.find((g) => (g.modes ?? [g]).some(({ id }) => id === scene.minigameId)) : null;
  if (game) {
    const isSetup = (game.scenes?.length ?? 0) > 1 && key === game.sceneKey;
    setPlaying(isSetup ? null : scene.minigameId);
    // nella sala d'attesa online la partita non è ancora cominciata
    if (!isSetup && !scene.isLobby && run?.sceneKey !== key) run = { minigameId: scene.minigameId, sceneKey: key, startedAt: Date.now() };
  } else {
    setPlaying(null);
    if (run && key !== 'Results') {
      track('minigame_quit', { minigame_id: run.minigameId, duration_ms: Date.now() - run.startedAt });
      run = null;
    }
  }
}

// Gli altri lo vedono nella Classifica dopo il prossimo invio (touchSession), che parte tra poco.
function setPlaying(id) {
  if (playing === id) return;
  playing = id;
  scheduleFlush(SOON_MS);
}

// Partita finita (dai Risultati). Restituisce l'id della partita (per collegarci i livelli raggiunti).
export function trackGameRun({ minigameId, baseScore, multiplier, finalScore, coins, aura, isRecord, stats }) {
  const id = uuid();
  if (!CLOUD_ENABLED) return id;
  const ended = Date.now();
  const startedAt = run?.minigameId === minigameId ? run.startedAt : null;
  run = null;
  let cleanStats = {};
  try {
    cleanStats = JSON.parse(JSON.stringify(stats ?? {}));
    if (JSON.stringify(cleanStats).length > 7000) cleanStats = {};
  } catch {
    cleanStats = {};
  }
  queue('game_runs', {
    id,
    session_id: sessionId,
    minigame_id: minigameId,
    started_at: startedAt ? new Date(startedAt).toISOString() : null,
    ended_at: new Date(ended).toISOString(),
    duration_ms: startedAt ? ended - startedAt : null,
    completed: true,
    base_score: Math.max(0, Math.floor(baseScore ?? 0)),
    multiplier: Math.max(1, Number(multiplier) || 1),
    final_score: Math.max(0, Math.floor(finalScore ?? 0)),
    coins_earned: Math.max(0, Math.floor(coins ?? 0)),
    aura_earned: Math.max(0, Math.floor(aura ?? 0)),
    is_record: Boolean(isRecord),
    stats: cleanStats,
  });
  return id;
}

// ------------------------------------------------------------------ invio

function scheduleFlush(ms) {
  if (soonTimer) return;
  soonTimer = setTimeout(() => {
    soonTimer = null;
    flush();
  }, ms);
}

// Manda la coda e il salvataggio. Si può chiamare quando si vuole: un solo invio alla volta.
export function flush() {
  if (!CLOUD_ENABLED || !player) return Promise.resolve(false);
  if (!flushing) flushing = doFlush().finally(() => { flushing = null; });
  return flushing;
}

async function doFlush() {
  try {
    if (!(await ensureLinked())) return false;
    if (needPull) await pullState();
    if (Date.now() - lastChanges > CHANGES_MS) await applyChanges();
    await sendOutbox();
    if (stateDirty) await pushState();
    await touchSession();
    await sendUsage();
    lastSync = new Date();
    lastError = null;
    return true;
  } catch (error) {
    lastError = error.offline ? 'offline' : 'error';
    if (error.status === 401 || error.status === 403 || error.code === '42501') linked = false;
    if (!error.offline) console.warn('[cloud] invio non riuscito', error);
    return false;
  }
}

// Questo telefono è collegato al giocatore? Se la sessione anonima è cambiata (sessione scaduta o
// cancellata), si ricollega col codice di recupero salvato. Aggiorna anche il nome (cambiato altrove).
async function ensureLinked() {
  if (linked) return true;
  const current = await api.rpc('current_player_id');
  if (current !== player.id) {
    if (!player.recoveryCode) return false;
    const result = await api.rpc('recover_player', { p_name: player.name, p_code: player.recoveryCode });
    if (result?.error === 'wrong_name_or_code') {
      // l'admin ha scollegato i telefoni (codice nuovo) o cancellato il giocatore: alla prossima
      // apertura il gioco richiede il nome (o il recupero col codice nuovo). I progressi restano qui.
      storePlayer(null);
      return false;
    }
    if (!result?.ok || result.player_id !== player.id) return false;
  }
  const rows = await api.selectRows('players', `select=name&id=eq.${player.id}`);
  if (rows?.[0]?.name && rows[0].name !== player.name) storePlayer({ ...player, name: rows[0].name });
  linked = true;
  return true;
}

async function sendOutbox() {
  const entries = outbox.slice();
  const byTable = new Map();
  for (const entry of entries) {
    if (!byTable.has(entry.table)) byTable.set(entry.table, []);
    byTable.get(entry.table).push(entry);
  }
  // le sessioni prima: gli aggiornamenti di last_active_at ne hanno bisogno
  const tables = [...byTable.keys()].sort((a, b) => (a === 'sessions' ? -1 : b === 'sessions' ? 1 : 0));
  for (const table of tables) {
    const list = byTable.get(table);
    for (let i = 0; i < list.length; i += BATCH) {
      const chunk = list.slice(i, i + BATCH);
      try {
        await api.insertRows(table, chunk.map((e) => e.row));
      } catch (error) {
        if (error.offline || error.status === 401 || error.status === 403 || error.status === 429 || error.status >= 500) throw error;
        // dati rifiutati dal database (es. un valore non valido): si riprova riga per riga e si buttano
        // solo quelle sbagliate, così una riga rotta non blocca la coda per sempre
        for (const entry of chunk) {
          try {
            await api.insertRows(table, [entry.row]);
          } catch (rowError) {
            if (rowError.offline || rowError.status >= 500) throw rowError;
            console.warn('[cloud] riga scartata', table, entry.row, rowError);
          }
        }
      }
      removeFromOutbox(chunk);
    }
  }
}

function removeFromOutbox(sent) {
  const done = new Set(sent);
  outbox = outbox.filter((entry) => !done.has(entry));
  write(OUTBOX_KEY, outbox);
}

// Il salvataggio online è più recente di quello del dispositivo (si è giocato altrove)? Allora lo prende.
async function pullState() {
  const rows = await api.selectRows('player_state', `select=save&player_id=eq.${player.id}`);
  needPull = false;
  lastPull = Date.now();
  const remote = rows?.[0]?.save;
  const remoteAt = Number(remote?.updatedAt) || 0;
  const localAt = getSaveUpdatedAt();
  if (!remote || remoteAt < localAt) {
    stateDirty = true; // il nostro è più recente (o online non c'è niente): si manda
    return false;
  }
  if (remoteAt === localAt || !replaceSave(remote, 'sync')) return false;
  stateDirty = false; // è già quello online
  refreshScene({ leaveGame: true });
  return true;
}

// Modifiche dell'admin in attesa: si applicano in ordine, poi si segnano come fatte nel database.
// Quelle già applicate (APPLIED_KEY) non si rifanno, se la conferma non era arrivata al database.
async function applyChanges() {
  lastChanges = Date.now();
  let rows;
  try {
    rows = await api.rpc('pending_changes');
  } catch (error) {
    if (error.offline) throw error;
    console.warn("[cloud] modifiche dell'admin non lette", error); // es. migrazione 004 non ancora eseguita
    return false;
  }
  if (!Array.isArray(rows) || !rows.length) return false;
  const applied = read(APPLIED_KEY, []);
  for (const change of rows) {
    if (applied.includes(change.id)) continue;
    applyAdminChange({ coins: change.coins, level: change.level, happiness: change.happiness });
    applied.push(change.id);
  }
  write(APPLIED_KEY, applied.slice(-50));
  stateDirty = true;
  refreshScene({ leaveGame: false });
  await api.rpc('ack_changes', { p_ids: rows.map((c) => c.id) });
  return true;
}

// Dopo un salvataggio arrivato da un altro dispositivo o una modifica dell'admin: la schermata aperta si
// ricostruisce coi dati nuovi. `leaveGame`: in un minigioco (partito coi progressi vecchi) si torna alla
// Home; senza, la partita continua e i dati nuovi si vedono dopo. Il Boot sceglie da solo dopo.
function refreshScene({ leaveGame = false } = {}) {
  const scene = currentScene;
  if (!scene?.sys?.isActive()) return;
  const key = scene.scene.key;
  if (SAFE_SCENES.includes(key)) scene.scene.restart();
  else if (leaveGame && key !== 'Boot' && key !== 'Welcome') scene.scene.start('Home');
}

// All'apertura del gioco (dal Boot): aspetta al massimo `ms` il salvataggio online più recente, così la
// Home parte già coi progressi giusti. Se la rete è lenta si va avanti: arriverà dopo (refreshScene).
export function syncAtStart(ms = 3000) {
  if (!CLOUD_ENABLED || !player) return Promise.resolve(false);
  return Promise.race([flush().catch(() => false), new Promise((resolve) => setTimeout(() => resolve(false), ms))]);
}

async function pushState() {
  const snap = getSaveSnapshot();
  if (!snap) return;
  stateDirty = false;
  try {
    await api.upsertRow('player_state', {
      player_id: player.id,
      save: snap.save,
      save_version: snap.version,
      coins: snap.coins,
      aura: snap.aura,
      level: snap.level,
      happiness: snap.happiness,
      saved_at: nowIso(),
    }, 'player_id');
  } catch (error) {
    stateDirty = true;
    throw error;
  }
}

// Ora dell'ultima attività e partita in corso di questa apertura del gioco (dopo che la sessione è arrivata al database).
async function touchSession() {
  if (outbox.some((e) => e.table === 'sessions' && e.row.id === sessionId)) return;
  const update = (values) => api.updateRows('sessions', `id=eq.${sessionId}`, { last_active_at: nowIso(), ...values });
  if (!playingColumn) return update();
  try {
    await update({ playing });
  } catch (error) {
    if (error.code !== 'PGRST204' && error.code !== '42703') throw error;
    playingColumn = false; // migrazione 009 non ancora eseguita: resta solo "Online"
    await update();
  }
}

// Tempo di gioco di questa apertura e di quelle prima rimaste da mandare (es. giocate offline).
async function sendUsage() {
  if (!usageColumn) return;
  countUsage();
  for (const [id, seconds] of Object.entries(read(USAGE_KEY, {}))) {
    if (id === sessionId && seconds === usageSent) continue;
    if (outbox.some((e) => e.table === 'sessions' && e.row.id === id)) continue; // la sessione non c'è ancora
    try {
      await api.updateRows('sessions', `id=eq.${id}`, { active_s: seconds });
    } catch (error) {
      if (error.code !== 'PGRST204' && error.code !== '42703') throw error;
      usageColumn = false; // migrazione 010 non ancora eseguita: il tempo resta nel telefono, si riprova alla prossima apertura
      return;
    }
    if (id === sessionId) {
      usageSent = seconds;
    } else {
      const usage = read(USAGE_KEY, {});
      delete usage[id];
      write(USAGE_KEY, usage);
    }
  }
}

// Stato per le Impostazioni: { pending: attività in coda, lastSync: Date o null, problem: 'offline' | 'error' | null }
export const syncStatus = () => ({ pending: outbox.length, lastSync, problem: lastError });

// Funzione del database che ha bisogno del giocatore (es. le notifiche, push.js): prima controlla che questo
// telefono sia collegato.
export async function playerRpc(name, args) {
  if (!CLOUD_ENABLED || !player || !(await ensureLinked())) throw new Error('Telefono non collegato a un giocatore');
  return api.rpc(name, args);
}

// Classifica di tutti i giocatori per punti aura: { ok: true, rows: [{ place, player_name, aura, equipped, is_me,
// happiness, seen_seconds, playing }] } (seen_seconds = secondi dall'ultima attività, null = mai entrato; playing = id
// del minigioco o della modalità della partita in corso, vale solo se è online) oppure
// { ok: false, error }. Prima manda i progressi di questo telefono, così la propria riga è aggiornata.
export async function auraLeaderboard() {
  if (!CLOUD_ENABLED) return { ok: false, error: 'disabled' };
  if (!player) return { ok: false, error: 'no_player' };
  try {
    await flush();
    const rows = await playerRpc('aura_leaderboard');
    return { ok: true, rows: Array.isArray(rows) ? rows : [] };
  } catch (error) {
    if (!error?.offline) console.warn('[cloud] classifica non letta', error);
    return failure(error);
  }
}

// Tempo di gioco e partite finite di tutti i giocatori, da chi ha giocato di più: { ok: true, rows: [{ player_name,
// active_s, games, is_me }] } oppure { ok: false, error }. Prima manda il tempo di questo telefono.
export async function usageTimes() {
  if (!CLOUD_ENABLED) return { ok: false, error: 'disabled' };
  if (!player) return { ok: false, error: 'no_player' };
  try {
    await flush();
    const rows = await playerRpc('usage_times');
    return { ok: true, rows: Array.isArray(rows) ? rows : [] };
  } catch (error) {
    if (!error?.offline) console.warn('[cloud] tempi di gioco non letti', error);
    return failure(error);
  }
}

// Record dei minigiochi: { ok: true, scores: { idMinigioco: righe }, times: { idModalità: righe }, kartTimes: righe } oppure { ok: false, error }.
// Righe: [{ place, player_name, best_score, base_score, multiplier }] (al massimo 100; base_score = punteggio prima
// del moltiplicatore della felicità), nei tempi di Ayodoku best_ms al posto di
// best_score, in quelli di Ayo Kart anche circuit (tutti i circuiti insieme); null = quella classifica non si è potuta leggere.
// `ids` sono minigiochi e modalità, `timeIds` le modalità di Ayodoku.
export async function gameRecords(ids, timeIds) {
  if (!CLOUD_ENABLED) return { ok: false, error: 'disabled' };
  if (!player) return { ok: false, error: 'no_player' };
  const board = async (name, args) => {
    try {
      const rows = await playerRpc(name, { ...args, p_limit: 100 });
      return Array.isArray(rows) ? rows : null;
    } catch (error) {
      if (error?.offline) throw error;
      console.warn('[cloud] record non letti', name, args, error);
      return null;
    }
  };
  try {
    await flush();
    const byId = async (list, read) => Object.fromEntries(await Promise.all(list.map(async (id) => [id, await read(id)])));
    const [times, kartTimes, scores] = await Promise.all([
      // la modalità normale si chiede senza p_minigame: funziona anche prima della migrazione 008
      byId(timeIds, (id) => board('ayodoku_times', id === 'ayodoku' ? {} : { p_minigame: id })),
      board('kart_times'),
      byId(ids, (id) => board('leaderboard', { p_minigame: id })),
    ]);
    return { ok: true, scores, times, kartTimes };
  } catch (error) {
    return failure(error);
  }
}

// ------------------------------------------------------------------ account

// Errore delle chiamate di rete in un codice di MESSAGES.
const failure = (error) => ({ ok: false, error: error?.offline ? 'offline' : 'error' });

// Primo accesso: crea il giocatore col nome scelto. Poi manda subito tutto (anche i progressi già fatti).
// Restituisce { ok: true, name } oppure { ok: false, error }.
export async function createPlayer(name) {
  if (!CLOUD_ENABLED) return { ok: false, error: 'disabled' };
  try {
    const result = await api.rpc('create_player', { p_name: String(name ?? '').trim() });
    if (!result?.ok) return { ok: false, error: result?.error ?? 'error' };
    storePlayer({ id: result.player_id, name: result.name, recoveryCode: result.recovery_code });
    linked = true;
    stateDirty = true;
    track('player_created', { name: result.name });
    flush();
    return { ok: true, name: result.name };
  } catch (error) {
    return failure(error);
  }
}

// Recupero su un altro telefono: collega questo telefono al giocatore e restituisce il suo salvataggio
// (save: null se non ne ha ancora mandato uno). Il salvataggio di questo telefono non cambia finché non
// si chiama applyRecoveredSave.
export async function recoverPlayer(name, code) {
  if (!CLOUD_ENABLED) return { ok: false, error: 'disabled' };
  try {
    // se il telefono aveva già un giocatore, le sue attività in coda partono prima del cambio
    if (player) await flush();
    const result = await api.rpc('recover_player', { p_name: String(name ?? '').trim(), p_code: String(code ?? '') });
    if (!result?.ok) return { ok: false, error: result?.error ?? 'error' };
    storePlayer({ id: result.player_id, name: result.name, recoveryCode: result.recovery_code ?? normalizeCode(code) });
    linked = true;
    return { ok: true, name: result.name, save: result.save ?? null };
  } catch (error) {
    return failure(error);
  }
}

// Usa il salvataggio recuperato su questo telefono (se `save` è null si tengono i progressi di qui).
export function applyRecoveredSave(save) {
  if (save) replaceSave(save, 'recover');
  else touchSave(); // "tieni quelli di qui": diventano i più recenti, quelli online non li sostituiscono
  needPull = false;
  lastPull = Date.now();
  stateDirty = true;
  track('save_recovered', { replaced: Boolean(save) });
  flush();
}

export async function renamePlayer(name) {
  if (!CLOUD_ENABLED) return { ok: false, error: 'disabled' };
  if (!player) return { ok: false, error: 'no_player' };
  const clean = String(name ?? '').trim();
  if (clean.length < 2 || clean.length > 16) return { ok: false, error: 'invalid_name' };
  try {
    if (!(await ensureLinked())) return { ok: false, error: 'no_player' };
    await api.updateRows('players', `id=eq.${player.id}`, { name: clean });
    const old = player.name;
    storePlayer({ ...player, name: clean });
    track('player_renamed', { from: old, to: clean });
    return { ok: true, name: clean };
  } catch (error) {
    if (error.code === '23505') return { ok: false, error: 'name_taken' };
    if (error.code === '23514') return { ok: false, error: 'invalid_name' };
    return failure(error);
  }
}

// Come il database: senza trattini né spazi, in maiuscolo, poi a gruppi di 4 ("K7QM-2XPA-H9RD").
function normalizeCode(code) {
  const clean = String(code ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  return clean.match(/.{1,4}/g)?.join('-') ?? clean;
}
