// Salvataggio in localStorage. Il catalogo deve essere già caricato prima di loadSave().
import { SLOTS, TEST_MODE } from './config.js';
import { defaultEquipped, getItem } from './catalog.js';

const STORAGE_KEY = 'ayo-simulator-save';
export const SAVE_VERSION = 1;

// MIGRATIONS[n] trasforma un salvataggio dalla versione n alla n + 1.
// Quando si aggiunge un campo: SAVE_VERSION + 1 e una voce qui, es.
//   1: (data) => ({ ...data, nuovoCampo: valoreIniziale }),
const MIGRATIONS = {};

let state = null;

function initialState() {
  const equipped = defaultEquipped();
  return {
    version: SAVE_VERSION,
    points: 0,
    owned: Object.values(equipped).filter(Boolean),
    equipped,
    records: {},
    settings: { sound: true },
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
    owned: [...owned],
    equipped: {},
    records: data.records && typeof data.records === 'object' ? data.records : {},
    settings: { sound: data.settings?.sound !== false },
  };
  for (const slot of SLOTS) {
    const id = data.equipped?.[slot] ?? null;
    clean.equipped[slot] = canWear(slot, id, clean.owned) ? id : base.equipped[slot];
  }
  return clean;
}

function ownsItem(owned, id) {
  if (owned.includes(id)) return true;
  return TEST_MODE.ownAllItems && getItem(id) !== null;
}

function canWear(slot, id, owned) {
  if (id === null) return defaultEquipped()[slot] === null; // vuoto solo negli slot senza default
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

export function writeSave() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    return true;
  } catch (error) {
    console.warn('Impossibile salvare', error);
    return false;
  }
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

export const getEquipped = () => ({ ...state.equipped });

export const isOwned = (id) => ownsItem(state.owned, id);

export function equip(slot, id) {
  if (!SLOTS.includes(slot) || !canWear(slot, id, state.owned)) return false;
  if (state.equipped[slot] === id) return true;
  state.equipped[slot] = id;
  writeSave();
  return true;
}

export function addPoints(amount) {
  state.points = Math.max(0, state.points + Math.floor(amount));
  writeSave();
  return state.points;
}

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
  return { ok: true };
}
