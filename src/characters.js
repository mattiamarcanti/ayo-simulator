// Personaggi: i compagni di squadra che si scelgono nella sezione Personaggi (per ora servono ad Ayo Volley).
// Catalogo in data/characters.json, letto durante il Boot. Ayo non è nel catalogo: è sempre in squadra.
//
// Ogni personaggio:
//   {
//     "id": "marco",                          nome interno (finisce nel salvataggio: non cambiarlo)
//     "name": "Marco",                        nome mostrato
//     "face": "assets/characters/marco.png",  la faccia (vedi sotto)
//     "price": 200,                           punti per sbloccarlo; null = non ancora in vendita
//     "default": true,                        (facoltativo) sbloccato fin dall'inizio
//     "description": "Alza come un professionista"
//   }
//
// La faccia è un PNG trasparente disegnato come il livello della testa di Ayo:
// 50×98 con la testa nello stesso punto (il modo più comodo: un livello in più nel file Piskel di Ayo).
// Il gioco ne ritaglia il riquadro della testa (HEAD_CROP). Un PNG più piccolo si usa intero,
// con il collo in basso al centro. Il corpo e le animazioni sono uguali per tutti (vedi ayoVolley/art.js).
import { BODY_PARTS, TEST_MODE, bodyTextureKey } from './config.js';
import { itemTextureKey, wornItems } from './catalog.js';
import { getTextureBounds, hasArt } from './textures.js';

export const AYO_ID = 'ayo';
export const TEAM_SIZE = 3; // Ayo + 2 compagni (Ayo Volley è 3 contro 3)
export const COMPANIONS = TEAM_SIZE - 1;

// Riquadro della testa dentro un PNG 50×98. Il collo finisce alla riga NECK_Y, al centro.
export const HEAD_CROP = { x: 13, y: 0, w: 26, h: 30 };
export const FACE_NECK = { x: 13.5, y: 28 };

const characters = [];
const byId = new Map();

export const faceSourceKey = (id) => `face-src:${id}`;

export function initCharacters(list) {
  characters.length = 0;
  byId.clear();
  if (!Array.isArray(list)) {
    console.warn('data/characters.json non è una lista: nessun personaggio');
    return;
  }
  for (const c of list) {
    const valid = c && typeof c.id === 'string' && c.id !== AYO_ID && typeof c.name === 'string' && typeof c.face === 'string';
    if (!valid) {
      console.warn('Personaggio ignorato, mancano id, name o face:', c);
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

// Posseduto fin dall'inizio (o in modalità prova).
export const isFreeCharacter = (c) => Boolean(c?.default) || TEST_MODE.ownAllCharacters === true;

// Facce di prova: un Ayo "pulito", senza accessori (i posti liberi in squadra e gli avversari).
export const PLAIN_AYO_FACE = 'face:ayo-plain';

// Texture della faccia di un personaggio, ritagliata e pronta da mettere sul corpo.
// Per Ayo si usano la testa scelta nel guardaroba e gli accessori che stanno sulla testa.
export function faceTexture(scene, who, equipped = null) {
  if (who === AYO_ID && equipped) return ayoFace(scene, equipped);
  if (who === AYO_ID || who == null) return composeFace(scene, PLAIN_AYO_FACE, [bodyTextureKey('head')]);
  const c = getCharacter(who);
  const source = c ? faceSourceKey(c.id) : null;
  if (!source || !scene.textures.exists(source)) return composeFace(scene, PLAIN_AYO_FACE, [bodyTextureKey('head')]);
  return composeFace(scene, `face:${c.id}`, [source]);
}

function ayoFace(scene, equipped) {
  const layers = [];
  let head = bodyTextureKey('head');
  for (const item of wornItems(equipped, 'accessory')) {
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
