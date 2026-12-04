// Salvataggio in localStorage. Il catalogo deve essere già caricato prima di loadSave().
import { SLOTS, TEST_MODE } from './config.js';
import {
  canBeEmpty, copyEquipped, defaultEquipped, getItem, isMultiSlot, takeOffItem, wearItem, wornIds,
} from './catalog.js';
import { COMPANIONS, getCharacter, isFreeCharacter } from './characters.js';

const STORAGE_KEY = 'ayo-simulator-save';
export const SAVE_VERSION = 3;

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
};

let state = null;

function initialState() {
  const equipped = defaultEquipped();
  return {
    version: SAVE_VERSION,
    points: 0,
    owned: Object.values(equipped).flat().filter(Boolean),
    equipped,
    records: {},
    settings: { sound: true },
    characters: [],
    team: [],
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
    // gli id sconosciuti si tengono: il personaggio potrebbe tornare nel catalogo
    characters: Array.isArray(data.characters) ? [...new Set(data.characters.filter((id) => typeof id === 'string'))] : [],
    team: [],
  };
  if (Array.isArray(data.team)) {
    for (const id of data.team) {
      if (clean.team.length < COMPANIONS && !clean.team.includes(id) && ownsCharacterIn(clean.characters, id)) clean.team.push(id);
    }
  }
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

export const getEquipped = () => copyEquipped(state.equipped);

export const isOwned = (id) => ownsItem(state.owned, id);

// Indossa un oggetto (negli slot multipli si aggiunge agli altri; null svuota lo slot).
// Un capo scelto in uno slot coperto dall'outfit toglie l'outfit.
export function equip(slot, id) {
  if (!SLOTS.includes(slot) || !canWear(slot, id, state.owned)) return false;
  setEquipped(wearItem(state.equipped, slot, id));
  return true;
}

// Toglie un oggetto: serve soprattutto negli slot multipli (es. un solo accessorio).
export function unequip(slot, id) {
  if (!SLOTS.includes(slot)) return false;
  setEquipped(takeOffItem(state.equipped, slot, id));
  return true;
}

function setEquipped(next) {
  if (JSON.stringify(next) === JSON.stringify(state.equipped)) return;
  state.equipped = next;
  writeSave();
}

export const isSoundOn = () => state?.settings?.sound !== false;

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

// ------------------------------------------------------------------ personaggi

export const ownsCharacter = (id) => ownsCharacterIn(state.characters, id);

// Compagni scelti per la squadra (al massimo COMPANIONS, Ayo escluso: c'è sempre).
export const getTeam = () => state.team.filter((id) => ownsCharacter(id));

export function setTeam(ids) {
  const next = [];
  for (const id of ids) if (next.length < COMPANIONS && !next.includes(id) && ownsCharacter(id)) next.push(id);
  if (JSON.stringify(next) === JSON.stringify(state.team)) return false;
  state.team = next;
  writeSave();
  return true;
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
  return { ok: true };
}
