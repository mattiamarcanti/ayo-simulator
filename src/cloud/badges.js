// Le card con la striscia "NUOVO": le sceglie l'admin nella scheda Novità del suo pannello (funzione new_badges del
// database, supabase/migrations/012_new_badges.sql). L'ultimo elenco letto resta nel telefono, quindi si vede anche
// offline e subito all'apertura. La disegna src/ui/newRibbon.js.
// Gli id hanno davanti il tipo: item:shirt_indie, character:nucchio, game:ayo_kart, mode:ayodoku_big.
import { CLOUD_ENABLED } from './config.js';
import * as api from './supabase.js';

const KEY = 'ayo-simulator-new';
const REFRESH_MS = 60000; // l'elenco si richiede cambiando schermata, al massimo ogni minuto

const listeners = new Set();
let ids = new Set(readIds());
let lastLoad = 0;
let missing = false; // il database non ha ancora la funzione (migrazione 012): si riprova alla prossima apertura

function readIds() {
  try {
    const list = JSON.parse(localStorage.getItem(KEY));
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

// `type`: 'item', 'character', 'game' o 'mode'.
export const isNew = (type, id) => ids.has(`${type}:${id}`);

// Chiama `listener` quando l'elenco cambia. Restituisce la funzione per smettere.
export function onBadges(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

// Senza una sessione (primo avvio, prima di scegliere il nome) non si chiede niente.
export async function refreshBadges() {
  if (!CLOUD_ENABLED || missing || !api.hasSession() || Date.now() - lastLoad < REFRESH_MS) return;
  lastLoad = Date.now();
  let list;
  try {
    list = await api.rpc('new_badges');
  } catch (error) {
    if (error.status === 404) missing = true;
    else lastLoad = 0; // offline o altro: si riprova alla prossima schermata
    return;
  }
  if (!Array.isArray(list)) return;
  const changed = list.length !== ids.size || list.some((id) => !ids.has(id));
  if (!changed) return;
  ids = new Set(list);
  try {
    localStorage.setItem(KEY, JSON.stringify(list));
  } catch {
    // spazio pieno: vale fino alla chiusura
  }
  for (const listener of [...listeners]) listener();
}
