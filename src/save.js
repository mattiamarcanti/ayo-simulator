// Salvataggio in localStorage. Il catalogo deve essere già caricato prima di loadSave().
import { AURA, HAPPINESS_LEVELS, HAPPINESS_SCORE_STEP, PUSH_REWARD, SLOTS, TEST_MODE } from './config.js';
import {
  blockedBy, canBeEmpty, copyEquipped, defaultEquipped, getItem, isMultiSlot, outfitCovering, outfitLocking, specialWorn,
  takeOffItem, wearItem, wornIds,
} from './catalog.js';
import {
  AYO_ID, DRIVING_STYLES, ayoBaseStat, ayoStatIds, getCharacter, getCharacters, isFreeCharacter, setAyoSpecial, setAyoStatBonus,
  unlockLevel,
} from './characters.js';
import { pickRandom } from './utils.js';

const STORAGE_KEY = 'ayo-simulator-save';
export const SAVE_VERSION = 6;

// MIGRATIONS[n] trasforma un salvataggio dalla versione n alla n + 1.
// Quando si aggiunge un campo: SAVE_VERSION + 1 e una voce qui, es.
//   1: (data) => ({ ...data, nuovoCampo: valoreIniziale }),
const MIGRATIONS = {
  // v2: gli accessori diventano una lista, per indossarne più di uno
  1: (data) => {
    const accessory = data.equipped?.accessory;
    return {
      ...data,
      equipped: { ...data.equipped, accessory: typeof accessory === 'string' ? [accessory] : [] },
    };
  },
  // v3: personaggi sbloccati e compagni scelti per la squadra
  2: (data) => ({ ...data, characters: [], team: [] }),
  // v4: niente più squadra fissa: le squadre (e il campo) si scelgono prima di ogni partita di Ayo Volley
  3: (data) => {
    const { team, ...rest } = data;
    const mates = Array.isArray(team) ? team : [];
    return { ...rest, volley: { home: [AYO_ID, mates[0] ?? null, mates[1] ?? null], away: [null, null, null], mode: 'indoor' } };
  },
  // v5: felicità di Ayo, i giorni in cui si è fatto l'handshake
  4: (data) => ({ ...data, handshakes: [] }),
  // v6: punti aura (livello di Ayo)
  5: (data) => ({ ...data, aura: 0 }),
};

// Ayo Volley: 3 giocatori per squadra (id del personaggio o AYO_ID). I posti vuoti di defaultVolley
// li riempie cleanVolley coi personaggi sbloccati.
export const VOLLEY_TEAM = 3;
export const VOLLEY_MODES = ['indoor', 'beach'];
const defaultVolley = () => ({ home: [AYO_ID, null, null], away: [null, null, null], mode: 'indoor' });

let state = null;

// Chi vuole sapere cosa succede al salvataggio (il database online, src/cloud/cloud.js): fn(type, data).
// type: 'save' (scritto in localStorage), 'purchase', 'level_up', 'handshake', 'equip', 'unequip',
// 'setting', 'save_replaced'.
const listeners = [];
export const onSaveEvent = (fn) => { listeners.push(fn); };
function notify(type, data = {}) {
  for (const fn of listeners) {
    try {
      fn(type, data);
    } catch (error) {
      console.warn('Errore in un ascoltatore del salvataggio', error);
    }
  }
}

// le statistiche di Ayo mostrate e usate nei minigiochi comprendono i +1 degli handshake
setAyoStatBonus(() => (state ? getStatBonus() : {}));
// la versione speciale di Ayo indossata (Ayo Robot, Baby Ayo): ovunque al posto di Ayo
setAyoSpecial(() => (state ? specialWorn(state.equipped) : null));

function initialState() {
  const equipped = defaultEquipped();
  return {
    version: SAVE_VERSION,
    points: 0,
    aura: 0,
    owned: Object.values(equipped).flat().filter(Boolean),
    equipped,
    records: {},
    kartTimes: {},
    drivingStyle: DRIVING_STYLES[0],
    settings: { sound: true },
    characters: [],
    volley: defaultVolley(),
    players: { kart: AYO_ID, battle: AYO_ID },
    handshakes: [],
    pushReward: false,
    updatedAt: 0,
  };
}

function migrate(data) {
  let version = Number.isInteger(data.version) ? data.version : 1;
  if (version > SAVE_VERSION) throw new Error(`Salvataggio di una versione più recente (${version})`);
  while (version < SAVE_VERSION) {
    const step = MIGRATIONS[version];
    if (!step) throw new Error(`Manca la migrazione dalla versione ${version}`);
    data = step(data);
    version += 1;
  }
  return { ...data, version: SAVE_VERSION };
}

// Ripulisce i dati letti: valori mancanti o non validi tornano a quelli iniziali.
function sanitize(data) {
  const base = initialState();
  const owned = new Set(base.owned);
  if (Array.isArray(data.owned)) {
    // gli id sconosciuti si tengono: l'oggetto potrebbe tornare nel catalogo
    for (const id of data.owned) if (typeof id === 'string') owned.add(id);
  }

  const clean = {
    version: SAVE_VERSION,
    points: Number.isFinite(data.points) ? Math.max(0, Math.floor(data.points)) : 0,
    aura: Number.isFinite(data.aura) ? Math.max(0, Math.floor(data.aura)) : 0,
    owned: [...owned],
    equipped: {},
    records: data.records && typeof data.records === 'object' ? data.records : {},
    // Ayo Kart: miglior tempo (ms) per circuito
    kartTimes: Object.fromEntries(Object.entries(data.kartTimes ?? {}).filter(([, ms]) => Number.isFinite(ms) && ms > 0)),
    // stile di guida di Ayo (solo una scritta nella sezione Personaggi)
    drivingStyle: DRIVING_STYLES.includes(data.drivingStyle) ? data.drivingStyle : DRIVING_STYLES[0],
    settings: { sound: data.settings?.sound !== false },
    // gli id sconosciuti si tengono: il personaggio potrebbe tornare nel catalogo
    characters: Array.isArray(data.characters) ? [...new Set(data.characters.filter((id) => typeof id === 'string'))] : [],
    // premio per aver acceso le notifiche già ricevuto
    pushReward: data.pushReward === true,
    // ora (ms) dell'ultima modifica fatta dal giocatore: tra due dispositivi vince il salvataggio più recente
    updatedAt: Number.isFinite(data.updatedAt) ? data.updatedAt : 0,
  };
  // i personaggi del livello già raggiunto (es. se il catalogo cambia): sbloccati senza avviso
  clean.characters.push(...levelUnlocks(clean.aura, clean.characters));
  clean.volley = cleanVolley(data.volley, clean.characters);
  // con chi si gioca in Ayo Kart e Ayo Battle (getPlayer controlla che sia sbloccato)
  const chosen = (game) => (typeof data.players?.[game] === 'string' ? data.players[game] : AYO_ID);
  clean.players = { kart: chosen('kart'), battle: chosen('battle') };
  clean.handshakes = cleanHandshakes(data.handshakes);
  for (const slot of SLOTS) {
    if (isMultiSlot(slot)) {
      // si rimettono uno alla volta, così i doppioni e le incompatibilità si risolvono da soli
      let list = { [slot]: [] };
      for (const id of wornIds(data.equipped, slot)) {
        if (canWear(slot, id, clean.owned)) list = wearItem(list, slot, id);
      }
      clean.equipped[slot] = list[slot];
      continue;
    }
    const id = data.equipped?.[slot] ?? null;
    clean.equipped[slot] = canWear(slot, id, clean.owned) ? id : base.equipped[slot];
  }
  return clean;
}

// Squadre di Ayo Volley valide: personaggi sbloccati, ognuno al massimo una volta.
// Ayo gioca sempre nella tua squadra: se manca, prende il primo posto libero (o il primo posto).
// I posti vuoti li prendono i personaggi sbloccati non ancora in campo, nell'ordine del catalogo (all'inizio
// ne sono sbloccati 5: con Ayo bastano per due squadre da 3). Se non bastassero, anche quelli da sbloccare.
function cleanVolley(raw, characters) {
  const base = defaultVolley();
  if (!raw || typeof raw !== 'object') return base;
  const used = new Set();
  const team = (list, fallback) => Array.from({ length: VOLLEY_TEAM }, (_, i) => {
    const id = Array.isArray(list) ? list[i] ?? null : fallback[i];
    if (id === null || used.has(id)) return null;
    if (id !== AYO_ID && !ownsCharacterIn(characters, id)) return null;
    used.add(id);
    return id;
  });
  const home = team(raw.home, base.home);
  const away = team(raw.away, base.away).map((id) => (id === AYO_ID ? null : id));
  if (!home.includes(AYO_ID)) {
    const free = home.indexOf(null);
    home[free >= 0 ? free : 0] = AYO_ID;
  }
  const all = getCharacters().map((c) => c.id);
  const spare = [...all.filter((id) => ownsCharacterIn(characters, id)), ...all.filter((id) => !ownsCharacterIn(characters, id))]
    .filter((id) => !home.includes(id) && !away.includes(id));
  for (const list of [home, away]) {
    for (let i = 0; i < list.length; i++) if (list[i] === null && spare.length) list[i] = spare.shift();
  }
  return { home, away, mode: VOLLEY_MODES.includes(raw.mode) ? raw.mode : base.mode };
}

function ownsCharacterIn(list, id) {
  const c = getCharacter(id);
  return Boolean(c && (list.includes(id) || isFreeCharacter(c)));
}

function ownsItem(owned, id) {
  if (owned.includes(id)) return true;
  return TEST_MODE.ownAllItems && getItem(id) !== null;
}

function canWear(slot, id, owned) {
  if (id === null) return canBeEmpty(slot);
  const item = getItem(id);
  return Boolean(item && item.slot === slot && ownsItem(owned, id));
}

export function loadSave() {
  let data = null;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) data = migrate(JSON.parse(raw));
  } catch (error) {
    console.warn('Salvataggio illeggibile, si riparte da capo', error);
    data = null;
  }
  state = sanitize(data && typeof data === 'object' ? data : initialState());
  return state;
}

// `touch` = è una modifica del giocatore: aggiorna l'ora dell'ultima modifica (updatedAt), che decide
// quale salvataggio vince tra due dispositivi (vedi cloud.js). false per le modifiche automatiche
// (handshake scaduti) e per i salvataggi presi da un altro dispositivo, che tengono la loro ora.
export function writeSave({ touch = true } = {}) {
  if (touch) state.updatedAt = Math.max(Date.now(), (state.updatedAt ?? 0) + 1);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (error) {
    console.warn('Impossibile salvare', error);
    return false;
  }
  notify('save');
  return true;
}

// Sostituisce tutto il salvataggio (es. quello recuperato dal database su un telefono nuovo).
// Restituisce false se i dati non sono un salvataggio valido (e allora non cambia niente).
export function replaceSave(data, reason = 'recover') {
  let next;
  try {
    if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('Salvataggio non valido');
    next = sanitize(migrate(JSON.parse(JSON.stringify(data))));
  } catch (error) {
    console.warn('Salvataggio non sostituito', error);
    return false;
  }
  state = next;
  pendingUnlocks.splice(0);
  writeSave({ touch: false });
  notify('save_replaced', { reason });
  return true;
}

// Ora dell'ultima modifica fatta dal giocatore (ms, 0 = mai): vedi writeSave.
export const getSaveUpdatedAt = () => state?.updatedAt ?? 0;

// I progressi di questo dispositivo diventano i più recenti (es. "tieni quelli di qui" nel recupero).
export function touchSave() {
  if (state) writeSave();
}

// Copia del salvataggio e i numeri principali, per il database online.
export function getSaveSnapshot() {
  if (!state) return null;
  return {
    save: JSON.parse(JSON.stringify(state)),
    version: SAVE_VERSION,
    coins: state.points,
    aura: state.aura,
    level: levelInfo().level,
    happiness: getHappiness(),
  };
}

// Il salvataggio ha qualcosa da perdere (monete, livello, acquisti, record, handshake).
export function hasProgress() {
  if (!state) return false;
  return state.points > 0 || state.aura > 0 || state.characters.length > 0 || state.handshakes.length > 0
    || Object.keys(state.records).length > 0 || state.owned.length > initialState().owned.length;
}

// Chiede al browser di non cancellare i dati quando manca spazio (dove è supportato).
export function requestPersistentStorage() {
  try {
    navigator.storage?.persist?.().catch(() => {});
  } catch {
    // non supportato: pazienza
  }
}

export const getPoints = () => state.points;

export const getEquipped = () => copyEquipped(state.equipped);

export const isOwned = (id) => ownsItem(state.owned, id);

// Indossa un oggetto (negli slot multipli si aggiunge agli altri; null svuota lo slot).
// Un capo scelto in uno slot coperto dall'outfit toglie l'outfit.
// Non si indossa un oggetto vietato da uno già indossato (`excludes`: col casco niente occhiali),
// a meno che l'outfit copra quello slot: allora si toglie l'oggetto che lo vietava.
export function equip(slot, id) {
  if (!SLOTS.includes(slot) || !canWear(slot, id, state.owned)) return false;
  if (!outfitCovering(state.equipped, slot) && blockedBy(state.equipped, slot, id)) return false;
  // con un outfit non si scelgono accessori né scarpe (OUTFIT_LOCKS)
  if (id !== null && outfitLocking(state.equipped, slot)) return false;
  if (setEquipped(wearItem(state.equipped, slot, id))) notify('equip', { slot, id });
  return true;
}

// Toglie un oggetto: serve soprattutto negli slot multipli (es. un solo accessorio).
export function unequip(slot, id) {
  if (!SLOTS.includes(slot)) return false;
  if (setEquipped(takeOffItem(state.equipped, slot, id))) notify('unequip', { slot, id });
  return true;
}

// Restituisce true se è cambiato qualcosa.
function setEquipped(next) {
  if (JSON.stringify(next) === JSON.stringify(state.equipped)) return false;
  state.equipped = next;
  writeSave();
  return true;
}

export const isSoundOn = () => state?.settings?.sound !== false;

export function setSound(on) {
  if (isSoundOn() === Boolean(on)) return;
  state.settings = { ...state.settings, sound: Boolean(on) };
  writeSave();
  notify('setting', { sound: Boolean(on) });
}

// Record personale di un minigioco (0 se non c'è ancora).
export function getRecord(minigameId) {
  const value = state.records?.[minigameId];
  return Number.isFinite(value) ? value : 0;
}

// Salva il punteggio se batte il record. Restituisce true se è un nuovo record.
export function submitRecord(minigameId, score) {
  const value = Math.max(0, Math.floor(score));
  if (value <= getRecord(minigameId)) return false;
  state.records = { ...state.records, [minigameId]: value };
  writeSave();
  return true;
}


// Ayo Kart: miglior tempo (ms) di Ayo su ogni circuito ({ ayolandia: 151400, ... }); null se non c'è.
export function getKartTime(circuit) {
  const value = state.kartTimes?.[circuit];
  return Number.isFinite(value) && value > 0 ? value : null;
}

// Salva il tempo di una gara finita se è il migliore su quel circuito. Restituisce true se è un nuovo record.
export function submitKartTime(circuit, ms) {
  const value = Math.round(ms);
  if (!circuit || !(value > 0)) return false;
  const best = getKartTime(circuit);
  if (best !== null && value >= best) return false;
  state.kartTimes = { ...state.kartTimes, [circuit]: value };
  writeSave();
  return true;
}

// Stile di guida di Ayo (sezione Personaggi): solo una scritta, non cambia niente nel gioco.
export const getDrivingStyle = () => (DRIVING_STYLES.includes(state?.drivingStyle) ? state.drivingStyle : DRIVING_STYLES[0]);

// step = +1 o -1: lo stile dopo o prima nell'elenco (DRIVING_STYLES), in giro.
export function cycleDrivingStyle(step) {
  const i = DRIVING_STYLES.indexOf(getDrivingStyle());
  state.drivingStyle = DRIVING_STYLES[(i + step + DRIVING_STYLES.length) % DRIVING_STYLES.length];
  writeSave();
  notify('setting', { drivingStyle: state.drivingStyle });
  return state.drivingStyle;
}
export function addPoints(amount) {
  state.points = Math.max(0, state.points + Math.floor(amount));
  writeSave();
  return state.points;
}

// Premio per chi accende le notifiche: una volta sola per giocatore (sta nel salvataggio, quindi vale anche
// spegnendole e riaccendendole o cambiando telefono). Restituisce gli Ayocoins dati (0 se già ricevuto).
export const canClaimPushReward = () => !state.pushReward;
export function claimPushReward() {
  if (state.pushReward) return 0;
  state.pushReward = true;
  addPoints(PUSH_REWARD);
  return PUSH_REWARD;
}

// ------------------------------------------------------------------ livello e punti aura
// Nel salvataggio c'è solo il totale dei punti aura fatti (`aura`): il livello si ricava da lì.
// Per passare dal livello n al n + 1 servono AURA.first × AURA.factor^(n - 1) punti aura, arrotondati
// (con factor 1.5, ogni livello chiede una volta e mezza il precedente).

export const getAura = () => state.aura;

// Punti aura per passare dal livello `level` al successivo.
export const auraToLevelUp = (level) => Math.round(AURA.first * AURA.factor ** (level - 1));

// Livello e avanzamento per un totale di punti aura:
// { level, into (punti aura fatti in questo livello), need (quanti ne servono in tutto), missing }
export function levelInfo(aura = getAura()) {
  let level = 1;
  let rest = Math.max(0, Math.floor(aura));
  while (rest >= auraToLevelUp(level)) {
    rest -= auraToLevelUp(level);
    level += 1;
  }
  const need = auraToLevelUp(level);
  return { level, into: rest, need, missing: need - rest };
}

export const getLevel = () => levelInfo().level;

// Aggiunge punti aura. Se si sale di livello, i personaggi di quel livello si sbloccano e restano in attesa
// di essere annunciati (takeUnlocks). `context.gameRunId`: la partita che li ha fatti (per il database).
export function addAura(amount, context = {}) {
  const before = levelInfo().level;
  state.aura = Math.max(0, state.aura + Math.floor(amount));
  const unlocked = levelUnlocks(state.aura, state.characters);
  state.characters.push(...unlocked);
  pendingUnlocks.push(...unlocked.filter((id) => !isFreeCharacter(getCharacter(id))));
  writeSave();
  // un avviso per ogni livello raggiunto, coi personaggi che si sbloccano proprio a quel livello
  const after = levelInfo().level;
  for (let level = before + 1; level <= after; level++) {
    notify('level_up', {
      level,
      auraTotal: state.aura,
      unlocked: unlocked.filter((id) => unlockLevel(getCharacter(id)) === level),
      gameRunId: context.gameRunId ?? null,
    });
  }
  return state.aura;
}

// I personaggi con "unlockLevel" già raggiunto con questi punti aura e non ancora nella lista `owned`.
function levelUnlocks(aura, owned) {
  const { level } = levelInfo(aura);
  return getCharacters().filter((c) => unlockLevel(c) !== null && unlockLevel(c) <= level && !owned.includes(c.id)).map((c) => c.id);
}

// Punti aura totali con cui si comincia il livello `level` (il minimo di quel livello).
export function auraAtLevel(level) {
  let aura = 0;
  for (let l = 1; l < level; l++) aura += auraToLevelUp(l);
  return aura;
}

// Personaggi appena sbloccati salendo di livello, da annunciare (con la faccia) una volta sola:
// li prende la prima schermata che li mostra (Risultati, o la Home se si è usciti prima).
const pendingUnlocks = [];
export const takeUnlocks = () => pendingUnlocks.splice(0);

// Restituisce { ok: true } oppure { ok: false, reason } con reason tra
// 'unknown', 'owned', 'no-price', 'points'.
export function buyItem(id) {
  const item = getItem(id);
  if (!item) return { ok: false, reason: 'unknown' };
  if (isOwned(id)) return { ok: false, reason: 'owned' };
  if (!Number.isFinite(item.price)) return { ok: false, reason: 'no-price' };
  if (state.points < item.price) return { ok: false, reason: 'points' };
  state.points -= item.price;
  state.owned.push(id);
  writeSave();
  notify('purchase', { kind: 'item', id, price: item.price, coinsAfter: state.points });
  return { ok: true };
}

// ------------------------------------------------------------------ personaggi

export const ownsCharacter = (id) => ownsCharacterIn(state.characters, id);

// Ayo è sempre disponibile; gli altri se sbloccati.
export const canPlayCharacter = (id) => id === AYO_ID || ownsCharacter(id);

// Il personaggio con cui si gioca in Ayo Kart ('kart') e in Ayo Battle ('battle'): Ayo o uno sbloccato.
export function getPlayer(game) {
  const id = state.players?.[game];
  return id && canPlayCharacter(id) && (id === AYO_ID || getCharacter(id)) ? id : AYO_ID;
}

export function setPlayer(game, id) {
  if (!canPlayCharacter(id) || id === state.players?.[game]) return;
  state.players = { ...state.players, [game]: id };
  writeSave();
}

// Le squadre e il campo dell'ultima partita di Ayo Volley (si ripropongono la volta dopo).
export const getVolleySetup = () => JSON.parse(JSON.stringify(cleanVolley(state.volley, state.characters)));

export function setVolleySetup(setup) {
  const next = cleanVolley(setup, state.characters);
  if (JSON.stringify(next) === JSON.stringify(state.volley)) return;
  state.volley = next;
  writeSave();
}

// Restituisce { ok: true } oppure { ok: false, reason } con reason tra
// 'unknown', 'owned', 'no-price', 'points'.
export function buyCharacter(id) {
  const c = getCharacter(id);
  if (!c) return { ok: false, reason: 'unknown' };
  if (ownsCharacter(id)) return { ok: false, reason: 'owned' };
  if (!Number.isFinite(c.price)) return { ok: false, reason: 'no-price' };
  if (state.points < c.price) return { ok: false, reason: 'points' };
  state.points -= c.price;
  state.characters.push(id);
  writeSave();
  notify('purchase', { kind: 'character', id, price: c.price, coinsAfter: state.points });
  return { ok: true };
}

// ------------------------------------------------------------------ felicità e handshake
// Un handshake al giorno (giorno solare del telefono, da mezzanotte a mezzanotte). La felicità di Ayo
// è il numero di giorni, tra gli ultimi HAPPINESS_DAYS (oggi compreso), in cui si è fatto l'handshake.
// Ogni handshake dà anche un aumento a due statistiche di Ayo scelte a caso, che resta finché quel giorno è tra
// gli ultimi HAPPINESS_DAYS: quando esce, la felicità scende di 1 e quegli aumenti se ne vanno.
// Nel salvataggio `handshakes` è la lista [{ day: "AAAA-MM-GG", stat: "volley.attack", battle: "battle.hp" }]:
// ogni handshake fa salire una statistica di Ayo Volley (`stat`) e una di Ayo Battle (`battle`). Quelli di prima
// possono avere in `stat` anche una delle doti ("traits.aura"): vale finché non escono.

export const HAPPINESS_DAYS = 10;
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

const pad = (n) => String(n).padStart(2, '0');
const dayKey = (date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

// Il giorno di oggi (o di `back` giorni fa) secondo l'ora locale del telefono.
export function todayKey(back = 0) {
  const now = new Date();
  return dayKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() - back));
}

// Il giorno più vecchio che conta ancora: i giorni (come "AAAA-MM-GG") si confrontano come testo.
const oldestDay = () => todayKey(HAPPINESS_DAYS - 1);
const isRecent = (h) => h.day >= oldestDay() && h.day <= todayKey();

// Tiene solo gli handshake validi, uno per giorno (in locale, con TEST_MODE.repeatHandshake, anche più
// di uno), al massimo gli ultimi HAPPINESS_DAYS.
// (Accetta anche i giorni scritti da soli, come nella prima versione: gli si dà una statistica a caso.)
// Agli handshake di prima delle statistiche di Ayo Battle se ne dà una secondo il giorno (sempre la stessa).
function cleanHandshakes(list) {
  if (!Array.isArray(list)) return [];
  const byDay = new Map();
  const battleIds = ayoStatIds('battle');
  const statIds = [...ayoStatIds('volley'), ...ayoStatIds('traits')];
  list.forEach((entry, i) => {
    const h = typeof entry === 'string' ? { day: entry, stat: randomAyoStat() } : entry;
    if (!h || typeof h.day !== 'string' || !DAY_RE.test(h.day)) return;
    byDay.set(TEST_MODE.repeatHandshake ? i : h.day, {
      day: h.day,
      stat: statIds.includes(h.stat) ? h.stat : null,
      battle: battleIds.includes(h.battle) ? h.battle : battleIds[Number(h.day.slice(-2)) % battleIds.length],
    });
  });
  // sort è stabile: gli handshake dello stesso giorno restano nell'ordine in cui sono stati fatti
  return [...byDay.values()].sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : 0)).slice(-HAPPINESS_DAYS);
}

const recentHandshakes = () => state.handshakes.filter(isRecent);

// Felicità di Ayo, da 0 a HAPPINESS_DAYS.
export const getHappiness = () => recentHandshakes().length;

// Gli ultimi HAPPINESS_DAYS giorni, dal più vecchio a oggi: true se quel giorno si è fatto l'handshake.
export function getHandshakeDays() {
  const done = new Set(state.handshakes.map((h) => h.day));
  return Array.from({ length: HAPPINESS_DAYS }, (_, i) => done.has(todayKey(HAPPINESS_DAYS - 1 - i)));
}

// Umore e colore della felicità di adesso (o di `happiness`), da HAPPINESS_LEVELS.
export const getHappinessLevel = (happiness = getHappiness()) =>
  HAPPINESS_LEVELS.find((l) => happiness >= l.min) ?? HAPPINESS_LEVELS.at(-1);

// Moltiplicatore del punteggio dei minigiochi secondo la felicità (es. 1.6), e il punteggio moltiplicato.
export const getScoreMultiplier = () => Math.round((1 + getHappiness() * HAPPINESS_SCORE_STEP) * 100) / 100;
export const multiplyScore = (score, multiplier = getScoreMultiplier()) => Math.floor(score * multiplier + 1e-9);
// Come si scrive: "×1.6", "×2".
export const formatMultiplier = (multiplier) => `×${Number(multiplier.toFixed(2))}`;

export const hasHandshakeToday = () => state.handshakes.some((h) => h.day === todayKey());

// Si può fare l'handshake: se oggi non è ancora stato fatto, o sempre in locale (TEST_MODE.repeatHandshake).
export const canHandshake = () => TEST_MODE.repeatHandshake || !hasHandshakeToday();

// I punti in più delle statistiche di Ayo: { "volley.attack": 2, "traits.aura": 1, ... }
export function getStatBonus() {
  const bonus = {};
  for (const h of recentHandshakes()) for (const id of [h.stat, h.battle]) if (id) bonus[id] = (bonus[id] ?? 0) + 1;
  return bonus;
}

// Una statistica di Ayo a caso di Ayo Volley ('volley') o di Ayo Battle ('battle'), tra quelle che non sono già a 100 (null se lo sono tutte).
function randomAyoStat(group = 'volley') {
  const bonus = state ? getStatBonus() : {};
  const free = ayoStatIds(group).filter((id) => ayoBaseStat(id) + (bonus[id] ?? 0) < 100);
  return free.length ? pickRandom(free) : null;
}

// Registra l'handshake di oggi e fa salire una statistica a caso di Ayo Volley e una di Ayo Battle.
// Restituisce { stat, battle } ("volley.attack", "battle.hp", o null se erano tutte a 100), oppure false se era già
// stato fatto.
// `info` (per il database): { type: tipo di handshake, attempts: tentativi prima di riuscirci }.
export function doHandshake(info = {}) {
  if (!canHandshake()) return false;
  const stat = randomAyoStat();
  const battle = randomAyoStat('battle');
  const day = todayKey();
  state.handshakes = cleanHandshakes([...state.handshakes, { day, stat, battle }]);
  writeSave();
  notify('handshake', { day, stat, battle, type: info.type ?? null, attempts: info.attempts ?? 1, happiness: getHappiness() });
  return { stat, battle };
}

// Porta la felicità a `target` (0-HAPPINESS_DAYS): toglie gli handshake più vecchi, oppure ne aggiunge
// nei giorni passati che non l'hanno (oggi per ultimo, così l'handshake di oggi resta da fare), ognuno
// coi suoi due +1 a caso, come un handshake vero.
function setHappiness(target) {
  const n = Math.min(HAPPINESS_DAYS, Math.max(0, Math.round(target)));
  const kept = recentHandshakes().sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : 0));
  state.handshakes = kept.slice(Math.max(0, kept.length - n));
  const days = [...Array.from({ length: HAPPINESS_DAYS - 1 }, (_, i) => todayKey(i + 1)), todayKey()];
  for (const day of days) {
    if (getHappiness() >= n) break;
    if (state.handshakes.some((h) => h.day === day)) continue;
    state.handshakes = cleanHandshakes([...state.handshakes, { day, stat: randomAyoStat(), battle: randomAyoStat('battle') }]);
  }
}

// Modifica decisa dall'admin nel pannello (arriva dal database, vedi cloud.js): monete, livello e felicità
// (null = non cambia). Il livello porta i punti aura al minimo di quel livello e sblocca i personaggi dei
// livelli raggiunti (annunciati come salendo di livello giocando).
export function applyAdminChange({ coins = null, level = null, happiness = null } = {}) {
  const before = { coins: state.points, level: getLevel(), happiness: getHappiness() };
  let unlocked = [];
  if (Number.isFinite(coins)) state.points = Math.max(0, Math.floor(coins));
  if (Number.isFinite(level)) {
    state.aura = auraAtLevel(Math.max(1, Math.floor(level)));
    unlocked = levelUnlocks(state.aura, state.characters);
    state.characters.push(...unlocked);
    pendingUnlocks.push(...unlocked.filter((id) => !isFreeCharacter(getCharacter(id))));
  }
  if (Number.isFinite(happiness)) setHappiness(happiness);
  writeSave();
  const after = { coins: state.points, level: getLevel(), happiness: getHappiness() };
  notify('admin_change', { before, after, unlocked });
  return after;
}

// Toglie dal salvataggio gli handshake usciti dagli ultimi HAPPINESS_DAYS e li restituisce
// (con le statistiche che perdono il +1), per avvisare il giocatore. Lo chiama la Home.
export function expireHandshakes() {
  const old = state.handshakes.filter((h) => !isRecent(h) && h.day < todayKey());
  if (!old.length) return [];
  state.handshakes = state.handshakes.filter((h) => !old.includes(h));
  writeSave({ touch: false }); // automatico: non rende questo salvataggio "più recente" di un altro dispositivo
  return old;
}
