// Catalogo degli oggetti, letto da data/items.json durante il Boot.
import { MULTI_SLOTS, OUTFIT_COVERS, OUTFIT_LOCKS, SLOTS, SPECIAL_COVERS } from './config.js';

const items = [];
const byId = new Map();

// Più oggetti possono condividere la stessa immagine (es. varianti colore via tint):
// la texture è identificata dal percorso dell'immagine.
export const itemTextureKey = (imagePath) => `item:${imagePath}`;

// Tutte le immagini di un oggetto: `image` e, per gli outfit, quelle in `parts`.
// Funziona anche sui dati grezzi del JSON (serve al Boot prima di initCatalog).
export function imagePathsOf(item) {
  const paths = [];
  if (typeof item?.image === 'string') paths.push(item.image);
  // le versioni speciali di Ayo hanno anche la faccia (`face`, PNG 50×98 come la testa di Ayo)
  if (typeof item?.face === 'string') paths.push(item.face);
  // i pantaloni corti hanno sotto le gambe con le mutande (`under`)
  if (typeof item?.under === 'string') paths.push(item.under);
  // gli sfondi possono avere una striscia che resta in cima allo schermo (`top`)
  if (typeof item?.top === 'string') paths.push(item.top);
  for (const field of ['parts', 'variants']) {
    if (!item?.[field] || typeof item[field] !== 'object') continue;
    for (const path of Object.values(item[field])) if (typeof path === 'string') paths.push(path);
  }
  return paths;
}

// Un oggetto si disegna con un'immagine (`image`), con più immagini (`parts`, gli outfit)
// oppure con uno sfondo disegnato nel codice (`builtin`, es. "sky").
function hasLook(item) {
  return imagePathsOf(item).length > 0 || typeof item.builtin === 'string';
}

export function initCatalog(list) {
  items.length = 0;
  byId.clear();
  if (!Array.isArray(list)) {
    console.warn('data/items.json non è una lista: catalogo vuoto');
    return;
  }
  for (const item of list) {
    const valid = item
      && typeof item.id === 'string'
      && SLOTS.includes(item.slot)
      && hasLook(item);
    if (!valid) {
      console.warn('Oggetto ignorato, mancano id, slot o immagine:', item);
      continue;
    }
    if (byId.has(item.id)) {
      console.warn(`Oggetto ignorato, id duplicato: ${item.id}`);
      continue;
    }
    items.push(item);
    byId.set(item.id, item);
  }
}

export const getItem = (id) => (id == null ? null : byId.get(id) ?? null);

export const getItems = () => items.slice();

export const isMultiSlot = (slot) => MULTI_SLOTS.includes(slot);

// Per ogni slot il primo oggetto marcato "default", altrimenti null.
// Negli slot multipli: la lista degli oggetti "default" (di solito vuota).
export function defaultEquipped() {
  const equipped = Object.fromEntries(SLOTS.map((slot) => [slot, isMultiSlot(slot) ? [] : null]));
  for (const item of items) {
    if (!item.default) continue;
    if (isMultiSlot(item.slot)) equipped[item.slot].push(item.id);
    else if (equipped[item.slot] === null) equipped[item.slot] = item.id;
  }
  return equipped;
}

// Slot che si possono lasciare vuoti: i multipli e quelli senza oggetto di default.
export const canBeEmpty = (slot) => isMultiSlot(slot) || defaultEquipped()[slot] === null;

// Id indossati in uno slot, sempre come lista (anche per gli slot singoli).
export function wornIds(equipped, slot) {
  const value = equipped?.[slot];
  if (Array.isArray(value)) return value.filter((id) => typeof id === 'string');
  return typeof value === 'string' ? [value] : [];
}

export const isWorn = (equipped, slot, id) => wornIds(equipped, slot).includes(id);

// Oggetti indossati in uno slot, nell'ordine del catalogo (= ordine di disegno negli slot multipli).
export function wornItems(equipped, slot) {
  const ids = wornIds(equipped, slot);
  return items.filter((item) => item.slot === slot && ids.includes(item.id));
}

// Copia di uno stato "indossati" (le liste degli slot multipli non vengono condivise).
export const copyEquipped = (equipped) => Object.fromEntries(
  Object.entries(equipped).map(([slot, value]) => [slot, Array.isArray(value) ? [...value] : value]),
);

// L'outfit indossato, se copre `slot`: sempre accessori, maglia, pantaloni e scarpe (OUTFIT_COVERS),
// più gli slot dei suoi `parts` e quelli in `covers` (facoltativo, es. ["held"] per niente in mano).
export function outfitCovering(equipped, slot) {
  const outfit = getItem(equipped?.outfit);
  if (!outfit) return null;
  const covers = OUTFIT_COVERS.includes(slot) || outfit.parts?.[slot]
    || (Array.isArray(outfit.covers) && outfit.covers.includes(slot));
  return covers ? outfit : null;
}

// La versione speciale di Ayo indossata (Ayo Robot, Baby Ayo: slot `special`), oppure null.
export const specialWorn = (equipped) => {
  const item = getItem(equipped?.special);
  return item?.slot === 'special' ? item : null;
};

// La versione speciale indossata, se nasconde `slot` (vestiti, oggetto in mano, outfit: SPECIAL_COVERS).
export const specialCovering = (equipped, slot) => (SPECIAL_COVERS.includes(slot) ? specialWorn(equipped) : null);

// Due oggetti che non si possono indossare insieme: sostituiscono lo stesso livello del corpo
// (balaklava e casco) oppure uno dei due ha l'altro in `excludes` (col casco niente occhiali).
function clash(a, b) {
  if (!a || !b || a.id === b.id) return false;
  if (a.replaces && a.replaces === b.replaces) return true;
  return Boolean(a.excludes?.includes(b.id) || b.excludes?.includes(a.id));
}

// L'oggetto indossato che vieta di mettere `id` (es. il casco per gli occhiali, la Giacca North Face
// per la Collana Trap), oppure null. Vale anche tra schede diverse. Non contano gli oggetti che si
// vedono sotto l'outfit né quello che `id` andrebbe a sostituire (stessa scheda, un oggetto solo);
// uno che sostituisce lo stesso livello del corpo non vieta niente: viene semplicemente tolto.
export function blockedBy(equipped, slot, id) {
  const item = getItem(id);
  if (!item) return null;
  for (const other of SLOTS) {
    if ((other === slot && !isMultiSlot(slot)) || outfitCovering(equipped, other)) continue;
    const blocker = wornItems(equipped, other).find((worn) => worn.excludes?.includes(item.id));
    if (blocker) return blocker;
  }
  return null;
}

// L'immagine di un oggetto addosso ad Ayo: di solito `image`, ma con `variants` ({ id: immagine })
// un'altra immagine quando Ayo indossa anche quell'oggetto e si vede (es. il casco moto con la
// Giacca North Face, il cui collo alto copre il fondo del casco).
export function wornImage(item, equipped) {
  for (const [id, path] of Object.entries(item?.variants ?? {})) {
    const other = getItem(id);
    if (other && wornIds(equipped, other.slot).includes(id) && !outfitCovering(equipped, other.slot)) return path;
  }
  return item?.image ?? null;
}

// L'outfit indossato, se impedisce di scegliere qualcosa in `slot` (accessori e scarpe, OUTFIT_LOCKS).
export function outfitLocking(equipped, slot) {
  return OUTFIT_LOCKS.includes(slot) ? outfitCovering(equipped, slot) : null;
}

// Nuovo stato "indossati" dopo aver messo `id` nello slot (null = svuota lo slot).
// - Negli slot multipli l'oggetto si aggiunge agli altri, togliendo quelli con cui non sta
//   insieme (`clash`: mettendo il casco si tolgono balaklava e occhiali). Anche un oggetto di
//   un'altra scheda toglie gli accessori che vieta (la Giacca North Face toglie la collana). Che un oggetto sia
//   vietato (`blockedBy`) lo controlla prima chi lo indossa; l'anteprima del negozio lo mostra
//   comunque, togliendo ciò che lo vieta.
// - Scegliere un capo in uno slot coperto dall'outfit toglie l'outfit:
//   gli altri slot tornano a mostrare i capi scelti prima.
export function wearItem(equipped, slot, id) {
  const next = copyEquipped(equipped);
  const item = getItem(id);
  if (isMultiSlot(slot)) {
    next[slot] = id === null ? [] : [
      ...wornIds(equipped, slot).filter((other) => other !== id && !clash(item, getItem(other))),
      id,
    ];
  } else {
    next[slot] = id;
  }
  for (const other of MULTI_SLOTS) {
    if (other !== slot && item) next[other] = wornIds(next, other).filter((worn) => !clash(item, getItem(worn)));
  }
  if (slot !== 'outfit' && id !== null && outfitCovering(equipped, slot)) next.outfit = null;
  // scegliendo qualcosa che la versione speciale nasconde (vestiti, outfit...) torna Ayo normale
  if (SPECIAL_COVERS.includes(slot) && next.special) next.special = null;
  return next;
}

// Nuovo stato dopo aver tolto `id` (solo se lo slot può restare senza quell'oggetto).
export function takeOffItem(equipped, slot, id) {
  const next = copyEquipped(equipped);
  if (isMultiSlot(slot)) next[slot] = wornIds(equipped, slot).filter((other) => other !== id);
  else if (next[slot] === id && canBeEmpty(slot)) next[slot] = null;
  return next;
}
