// Catalogo degli oggetti, letto da data/items.json durante il Boot.
import { SLOTS } from './config.js';

const items = [];
const byId = new Map();

// Più oggetti possono condividere la stessa immagine (es. varianti colore via tint):
// la texture è identificata dal percorso dell'immagine.
export const itemTextureKey = (imagePath) => `item:${imagePath}`;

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
      && typeof item.image === 'string'
      && SLOTS.includes(item.slot);
    if (!valid) {
      console.warn('Oggetto ignorato, mancano id, slot o image:', item);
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

// Per ogni slot il primo oggetto marcato "default", altrimenti null.
export function defaultEquipped() {
  const equipped = Object.fromEntries(SLOTS.map((slot) => [slot, null]));
  for (const item of items) {
    if (item.default && equipped[item.slot] === null) equipped[item.slot] = item.id;
  }
  return equipped;
}
