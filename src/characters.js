// Personaggi: il catalogo che si vede nella sezione Personaggi (si sbloccano con le monete) e che si usa
// nei minigiochi con le squadre (Ayo Volley). Catalogo in data/characters.json, letto durante il Boot.
// Ayo non è nel catalogo: c'è sempre ed è già sbloccato.
//
// Ogni personaggio:
//   {
//     "id": "marco",                          nome interno (finisce nel salvataggio: non cambiarlo)
//     "name": "Marco",                        nome mostrato
//     "face": "assets/characters/marco.png",  (facoltativo) la faccia (vedi sotto); senza, una sagoma con "?"
//     "arms": "assets/characters/braccia scure.png", (facoltativo) le braccia, se non sono quelle di Ayo
//     "torso": "assets/characters/corpo donna sopra.png", (facoltativi, insieme) il corpo intero già vestito
//     "legs": "assets/characters/corpo donna sotto.png",  (le ragazze): busto con le braccia, e gambe
//     "model": "assets/characters/marco.vrm", (facoltativo) il personaggio 3D fatto con VRoid Studio
//     "price": 200,                           monete per sbloccarlo; null = non ancora in vendita
//     "default": true,                        (facoltativo) sbloccato fin dall'inizio
//     "description": "Alza come un professionista",
//     "driving": "Spericolato",               (facoltativo) stile di guida, solo una scritta (DRIVING_STYLES)
//     "stats": {                              (facoltativo) statistiche da 0 a 100, per minigioco
//       "volley": { "attack": 80, "set": 60, "receive": 70, "serve": 75 }
//     }
//   }
//
// I gruppi di statistiche e i loro nomi sono in STAT_GROUPS: per un minigioco nuovo basta aggiungere
// un gruppo lì e i valori nel catalogo. Quelle che mancano valgono DEFAULT_STAT.
// Ayo Volley: attack = forza della schiacciata, set = qualità del palleggio,
// receive = ricezione (indicatore più largo), serve = forza della battuta.
//
// La faccia è un PNG trasparente disegnato come il livello della testa di Ayo:
// 50×98 con la testa nello stesso punto (il modo più comodo: un livello in più nel file Piskel di Ayo).
// Il gioco ne ritaglia il riquadro della testa (HEAD_CROP). Un PNG più piccolo si usa intero,
// con il collo in basso al centro. Finché la faccia non c'è si vede una sagoma grigia col "?" (MISSING_FACE).
// Le braccia (facoltative, es. "braccia scure.png" per i personaggi di colore) sono un PNG 50×98 come
// il livello delle braccia di Ayo: si vedono nella sezione Personaggi (armsLayerTexture).
// Il corpo (facoltativo, per le ragazze) sono due PNG 50×98 senza testa, già vestiti e allineati: "torso"
// (busto e braccia, che si muovono col respiro) e "legs" (gambe e scarpe, ferme). Nella sezione Personaggi
// si vedono al posto di braccia e vestiti (bodyLayerTexture).
// Il corpo e le animazioni sono uguali per tutti (vedi ayoVolley/art.js).
import { BODY_PARTS, TEST_MODE, bodyTextureKey } from './config.js';
import { getItem, itemTextureKey, outfitCovering, specialWorn, wornItems } from './catalog.js';
import { BATTLE_STAT_NAMES, battleGain, battleStats } from './minigames/ayoRoyale/kits.js';
import { getTextureBounds, hasArt } from './textures.js';

export const AYO_ID = 'ayo';
// Ayo in 3D, fatto con VRoid Studio (vedi VROID.md). Se il file non c'è si usa il corpo disegnato nel codice.
export const AYO_MODEL = 'assets/ayo/ayo.vrm';

// Riquadro della testa dentro un PNG 50×98. Il collo finisce alla riga NECK_Y, al centro.
export const HEAD_CROP = { x: 13, y: 0, w: 26, h: 30 };
export const FACE_NECK = { x: 13.5, y: 28 };

// Statistiche per minigioco: nome del gruppo e, per ognuna, [id, nome mostrato].
// `traits` (DOTI) non è un minigioco: sono le doti del personaggio, mostrate per prime.
export const STAT_GROUPS = {
  traits: {
    label: 'DOTI',
    stats: [['wow', 'Effetto Wow'], ['aura', 'Aura'], ['sympathy', 'Simpatia']],
  },
  volley: {
    label: 'VOLLEY',
    stats: [['serve', 'Battuta'], ['receive', 'Ricezione'], ['set', 'Palleggio'], ['attack', 'Schiacciata']],
  },
  // Ayo Battle: non sono nel catalogo, si calcolano dalle mosse (kits.js)
  battle: { label: 'BATTLE', stats: BATTLE_STAT_NAMES },
};
export const DEFAULT_STAT = 70; // chi non ha il valore nel catalogo
const AYO_STATS = {
  traits: { wow: 80, aura: 80, sympathy: 82 },
  volley: { serve: 81, receive: 75, set: 76, attack: 82 },
};

// Versione speciale di Ayo indossata (Ayo Robot, Baby Ayo: oggetti con slot "special" in data/items.json),
// o null. La fornisce save.js. Con una versione speciale, ovunque al posto di Ayo c'è lei: nome (`name`),
// faccia (`face`), statistiche (`stats`, con i +1 degli handshake come Ayo), personaggio 3D (`model`) e
// descrizione nella sezione Personaggi (`bio`).
let currentSpecial = () => null;
export const setAyoSpecial = (fn) => { currentSpecial = fn; };
export const ayoSpecial = () => currentSpecial() ?? null;
const ayoStats = () => ({ ...(ayoSpecial()?.stats ?? AYO_STATS), battle: battleStats(AYO_ID) });

// Statistiche di Ayo come "gruppo.chiave" (es. "volley.attack"): i +1 degli handshake (vedi save.js).
// Ogni handshake ne fa salire due: una di Ayo Volley ('volley') e una di Ayo Battle ('battle').
export const ayoStatIds = (group) => STAT_GROUPS[group].stats.map(([key]) => `${group}.${key}`);
// Quanto fa salire un handshake: '1', o per Ayo Battle l'aumento vero (es. '69' di vita).
export function statGain(id) {
  const [group, key] = String(id).split('.');
  return group === 'battle' ? battleGain(key) : '1';
}
export function ayoBaseStat(id) {
  const [group, key] = id.split('.');
  const v = Number(ayoStats()[group]?.[key]);
  return Number.isFinite(v) ? v : DEFAULT_STAT;
}
// Nome mostrato di una statistica "gruppo.chiave" (es. "Schiacciata").
export function statLabel(id) {
  const [group, key] = String(id).split('.');
  return STAT_GROUPS[group]?.stats.find(([k]) => k === key)?.[1] ?? id;
}
// I punti in più di Ayo li fornisce save.js (felicità), così questo file non dipende dal salvataggio.
let ayoBonus = () => ({});
export const setAyoStatBonus = (fn) => { ayoBonus = fn; };
// I punti in più di Ayo in un gruppo: { attack: 2, ... }
export function ayoGroupBonus(group) {
  const out = {};
  for (const [id, n] of Object.entries(ayoBonus())) {
    const [g, key] = id.split('.');
    if (g === group) out[key] = n;
  }
  return out;
}

const characters = [];
const byId = new Map();

export const faceSourceKey = (id) => `face-src:${id}`;
export const armsSourceKey = (path) => `arms-src:${path}`;
export const bodySourceKey = (path) => `body-src:${path}`;

export function initCharacters(list) {
  characters.length = 0;
  byId.clear();
  if (!Array.isArray(list)) {
    console.warn('data/characters.json non è una lista: nessun personaggio');
    return;
  }
  for (const c of list) {
    const valid = c && typeof c.id === 'string' && c.id !== AYO_ID && typeof c.name === 'string'
      && [c.face, c.arms, c.torso, c.legs].every((path) => path == null || typeof path === 'string');
    if (!valid) {
      console.warn('Personaggio ignorato, mancano id o name:', c);
      continue;
    }
    if (byId.has(c.id)) {
      console.warn(`Personaggio ignorato, id duplicato: ${c.id}`);
      continue;
    }
    characters.push(c);
    byId.set(c.id, c);
  }
}

export const getCharacters = () => characters.slice();

export const getCharacter = (id) => (id == null ? null : byId.get(id) ?? null);

// Stile di guida (sezione Personaggi, sotto KART): solo una scritta, non cambia niente nel gioco.
// Ogni personaggio ha il suo nel catalogo ("driving"); quello di Ayo lo sceglie il giocatore con le
// frecce, tra questi (il primo è quello iniziale). Al massimo 11 lettere, così sta nella riga.
export const DRIVING_STYLES = [
  'Sportivo', 'Spericolato', 'Tamarro', 'Aggressivo', 'Fulmineo', 'Elegante', 'Preciso', 'Furbo',
  'Pazzo', 'Tranquillo', 'Rilassato', 'Sbruffone', 'Distratto', 'Prudente', 'Nervoso', 'Leggendario',
];
// Stile di guida di un personaggio del catalogo (per Ayo: getDrivingStyle in save.js).
export const characterDriving = (id) => getCharacter(id)?.driving ?? '-';

// Posseduto fin dall'inizio (o in modalità prova).
export const isFreeCharacter = (c) => Boolean(c?.default) || TEST_MODE.ownAllCharacters === true;

// Livello di Ayo a cui il personaggio si sblocca da solo ("unlockLevel" nel catalogo), o null se si compra.
export const unlockLevel = (c) => (Number.isInteger(c?.unlockLevel) && c.unlockLevel > 0 ? c.unlockLevel : null);

// Faccia di Ayo "pulita", senza accessori (quando non si conoscono i suoi vestiti).
export const PLAIN_AYO_FACE = 'face:ayo-plain';

// Texture della faccia di un personaggio, ritagliata e pronta da mettere sul corpo.
// Per Ayo si usano la testa scelta nel guardaroba e gli accessori che stanno sulla testa.
export function faceTexture(scene, who, equipped = null) {
  if (who === AYO_ID) {
    // versione speciale: quella dei vestiti passati, o quella indossata adesso
    const special = equipped ? specialWorn(equipped) : ayoSpecial();
    const face = special && specialFace(scene, special);
    if (face) return face;
    if (equipped) return ayoFace(scene, equipped);
  }
  if (who === AYO_ID || who == null) return composeFace(scene, PLAIN_AYO_FACE, [bodyTextureKey('head')]);
  const c = getCharacter(who);
  if (!c) return composeFace(scene, PLAIN_AYO_FACE, [bodyTextureKey('head')]);
  const source = faceSourceKey(c.id);
  if (!scene.textures.exists(source)) return missingFace(scene);
  return composeFace(scene, `face:${c.id}`, [source]);
}

// Vestiti dei personaggi nella sezione Personaggi: maglietta bianca, cargo neri e scarpe nere
// (id di data/items.json). Ayo invece è vestito come nel guardaroba.
export const CHARACTER_OUTFIT = { shirt: 'shirt_white', pants: 'pants_cargo_black', shoes: 'shoes_black' };

// La testa di un personaggio come livello 50×98, da mettere al posto di quella di Ayo (AyoSprite, opzione
// `head`): il PNG della faccia se è 50×98, altrimenti la faccia ritagliata (o la sagoma col "?") messa
// nel punto della testa.
export function headLayerTexture(scene, who) {
  const source = faceSourceKey(who);
  if (scene.textures.exists(source)) {
    const img = scene.textures.get(source).getSourceImage();
    if (img.width === 50 && img.height === 98) return source;
  }
  const key = `head-layer:${who}`;
  if (scene.textures.exists(key)) return key;
  const face = faceTexture(scene, who);
  const canvas = document.createElement('canvas');
  canvas.width = 50;
  canvas.height = 98;
  canvas.getContext('2d').drawImage(scene.textures.get(face).getSourceImage(), HEAD_CROP.x, HEAD_CROP.y);
  scene.textures.addCanvas(key, canvas);
  return key;
}

// Le braccia di un personaggio come livello 50×98 (AyoSprite, opzione `arms`), o null = quelle di Ayo.
export function armsLayerTexture(scene, who) {
  const path = getCharacter(who)?.arms;
  return path && scene.textures.exists(armsSourceKey(path)) ? armsSourceKey(path) : null;
}

// Il corpo intero di un personaggio, { torso, legs } (AyoSprite, opzione `body`), o null = braccia e
// vestiti come gli altri.
export function bodyLayerTexture(scene, who) {
  const c = getCharacter(who);
  const keys = [c?.torso, c?.legs].map((path) => path && bodySourceKey(path));
  if (!keys.every((key) => key && scene.textures.exists(key))) return null;
  return { torso: keys[0], legs: keys[1] };
}

// Faccia non ancora disegnata: una testa grigia in pixel art con il "?" (come gli oggetti "in arrivo").
export const MISSING_FACE = 'face:missing';
const QUESTION = ['.###.', '#...#', '....#', '...#.', '..#..', '.....', '..#..'];
function missingFace(scene) {
  if (scene.textures.exists(MISSING_FACE)) return MISSING_FACE;
  const { w, h } = HEAD_CROP;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  const cx = FACE_NECK.x;
  const inHead = (x, y, grow = 0) => ((x + 0.5 - cx) / (8.5 + grow)) ** 2 + ((y + 0.5 - 13) / (11 + grow)) ** 2 <= 1;
  const inNeck = (x, y, grow = 0) => Math.abs(x + 0.5 - cx) <= 3.5 + grow && y >= 20 && y < h - 1 + grow;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const body = inHead(x, y) || inNeck(x, y);
      const edge = !body && (inHead(x, y, 1) || inNeck(x, y, 1));
      if (!body && !edge) continue;
      ctx.fillStyle = edge ? '#1a1c2c' : y > 13 && inHead(x, y) ? '#566c86' : '#6f87a0';
      ctx.fillRect(x, y, 1, 1);
    }
  }
  ctx.fillStyle = '#f4f4f4';
  QUESTION.forEach((row, y) => [...row].forEach((ch, x) => ch === '#' && ctx.fillRect(Math.round(cx - 2.5) + x, 8 + y, 1, 1)));
  scene.textures.addCanvas(MISSING_FACE, canvas);
  return MISSING_FACE;
}

// Faccia di una versione speciale di Ayo (`face`, PNG 50×98 come la testa di Ayo). Di solito è il riquadro
// della testa (HEAD_CROP), allargato quanto serve se la testa è più grande (quella di Baby Ayo), così non
// si taglia; il collo resta al centro in basso come nelle altre facce.
function specialFace(scene, special) {
  const source = special.face && itemTextureKey(special.face);
  if (!source || !scene.textures.exists(source)) return null;
  const key = `face:special:${special.id}`;
  if (scene.textures.exists(key)) return key;
  const img = scene.textures.get(source).getSourceImage();
  const b = getTextureBounds(scene, source) ?? { x: HEAD_CROP.x, y: 0, width: HEAD_CROP.w, height: HEAD_CROP.h };
  // allargato in modo uguale a destra e a sinistra, così il collo resta al centro
  const grow = Math.max(0, HEAD_CROP.x - b.x, b.x + b.width - (HEAD_CROP.x + HEAD_CROP.w));
  const x = HEAD_CROP.x - grow;
  const w = HEAD_CROP.w + grow * 2;
  // più alta del riquadro: senza le righe vuote sopra i capelli, così nelle card non copre il nome
  const y = b.y + b.height > HEAD_CROP.h ? b.y : 0;
  const h = Math.max(HEAD_CROP.h, b.y + b.height) - y;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(img, x, y, w, h, 0, 0, w, h);
  scene.textures.addCanvas(key, canvas);
  return key;
}

function ayoFace(scene, equipped) {
  const layers = [];
  let head = bodyTextureKey('head');
  // gli accessori, oppure il pezzo dell'outfit che li copre (il cappello di Babbo Natale)
  const hat = getItem(equipped.outfit)?.parts?.accessory;
  const worn = outfitCovering(equipped, 'accessory') ? (hat ? [{ image: hat }] : []) : wornItems(equipped, 'accessory');
  for (const item of worn) {
    if (!item.image || !hasArt(scene, item.image)) continue;
    const key = itemTextureKey(item.image);
    if (BODY_PARTS[item.replaces] && item.replaces === 'head') {
      head = key;
      continue;
    }
    // solo gli accessori della testa (occhiali...): la collana resta fuori dal ritaglio
    const b = getTextureBounds(scene, key);
    if (b && b.y < HEAD_CROP.h - 6) layers.push(key);
  }
  const keys = [head, ...layers];
  return composeFace(scene, `face:ayo:${keys.join('|')}`, keys);
}

// Sovrappone le immagini (PNG 50×98 o facce già ritagliate) in una texture HEAD_CROP.w × HEAD_CROP.h.
function composeFace(scene, key, sources) {
  if (scene.textures.exists(key)) return key;
  const canvas = document.createElement('canvas');
  canvas.width = HEAD_CROP.w;
  canvas.height = HEAD_CROP.h;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  for (const source of sources) {
    if (!scene.textures.exists(source)) continue;
    const img = scene.textures.get(source).getSourceImage();
    if (img.width === 50 && img.height === 98) {
      ctx.drawImage(img, HEAD_CROP.x, HEAD_CROP.y, HEAD_CROP.w, HEAD_CROP.h, 0, 0, HEAD_CROP.w, HEAD_CROP.h);
    } else {
      // faccia già ritagliata: collo in basso al centro
      const x = Math.round(FACE_NECK.x - img.width / 2);
      const y = Math.round(FACE_NECK.y + 2 - img.height);
      ctx.drawImage(img, x, y);
    }
  }
  scene.textures.addCanvas(key, canvas);
  return key;
}

// Statistiche di un personaggio per un minigioco, da 0 a 100.
export function statValues(id, group = 'volley') {
  const raw = id === AYO_ID ? ayoStats()[group] : group === 'battle' ? battleStats(id) : getCharacter(id)?.stats?.[group];
  const bonus = id === AYO_ID ? ayoGroupBonus(group) : {};
  const out = {};
  for (const [key] of STAT_GROUPS[group].stats) {
    const v = Number(raw?.[key]) + (bonus[key] ?? 0);
    out[key] = Math.round(Math.max(0, Math.min(100, Number.isFinite(v) ? v : DEFAULT_STAT)));
  }
  return out;
}

// Le stesse statistiche da 0 a 1, per i calcoli dei minigiochi.
export function characterStats(id, group = 'volley') {
  const values = statValues(id, group);
  return Object.fromEntries(Object.entries(values).map(([k, v]) => [k, v / 100]));
}

// Chi partecipa a una partita di Ayo Kart o Ayo Battle: chi gioca per primo, poi altri a caso tra tutti gli
// altri personaggi (Ayo compreso, e anche quelli da sbloccare), in tutto `count`.
export function drawPlayers(player, count) {
  const others = [AYO_ID, ...characters.map((c) => c.id)].filter((id) => id !== player);
  return [player, ...Phaser.Utils.Array.Shuffle(others).slice(0, count - 1)];
}

// Gli stessi partecipanti con un altro giocatore: se era già tra gli avversari, i due si scambiano.
export function changePlayer(ids, player) {
  return ids.map((id, i) => (i === 0 ? player : id === player ? ids[0] : id));
}

// File del personaggio 3D (.vrm) o null.
export function modelPath(id) {
  if (id === AYO_ID || id == null) return ayoSpecial()?.model ?? AYO_MODEL;
  const model = getCharacter(id)?.model;
  return typeof model === 'string' ? model : null;
}

// Nome mostrato.
export function characterName(id) {
  if (id === AYO_ID) return ayoSpecial()?.name ?? 'Ayo';
  return getCharacter(id)?.name ?? 'Ayo';
}
