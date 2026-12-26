// Sfondi della Home (slot "background" del catalogo).
//
// Uno sfondo può essere:
// - "builtin": disegnato nel codice (per ora solo "sky", il cielo azzurro col prato);
// - "image": un PNG in pixel art, ingrandito per un fattore intero fino a coprire tutta l'area,
//   allineato in basso al centro (i bordi in eccesso vengono tagliati). Con "ground" (riga del PNG su cui
//   poggia Ayo) l'immagine si allinea invece a quella riga, così Ayo sta sempre nello stesso punto del
//   disegno (es. sulla sabbia), nella Home come nel guardaroba.
//   "top" (facoltativo) è un secondo PNG largo uguale che resta sempre in cima all'area, qualunque sia
//   l'altezza dello schermo (es. la testata di una rivista). "date" (facoltativo) scrive sul PNG mese e
//   anno di oggi (backgroundDate.js).
import { COLORS } from './config.js';
import { dateKey, drawBackgroundDate } from './backgroundDate.js';
import { itemTextureKey } from './catalog.js';
import { SKY_GROUND, SKY_H, SKY_W, drawSkyArt } from './skyArt.js';
import { iconKey } from './ui/icons.js';
import { hex } from './utils.js';

const BUILTIN = {
  sky: drawSky,
};

// Disegna lo sfondo `item` nel rettangolo { x, y, w, h }.
// `groundY` è la riga su cui poggiano i piedi di Ayo (usata dagli sfondi disegnati nel codice).
// Restituisce un Container (non aggiunto alla scena) con un metodo animate(delta) per le animazioni.
export function createBackground(scene, item, rect, groundY) {
  const container = new Phaser.GameObjects.Container(scene, 0, 0);
  container.animate = () => {};

  const key = backgroundTexture(scene, item);
  if (key) {
    const image = Number.isInteger(item.ground) && groundY != null
      ? groundedImage(scene, key, rect, groundY, item.ground)
      : coverImage(scene, key, rect);
    container.add(image);
    const topKey = item.top && itemTextureKey(item.top);
    if (topKey && scene.textures.exists(topKey)) container.add(topImage(scene, topKey, rect, image.scaleX));
  } else {
    const draw = BUILTIN[item?.builtin] ?? drawSky;
    draw(scene, container, rect, groundY);
  }
  return container;
}

// Texture del PNG di uno sfondo, con la data di oggi se ha "date" (rifatta quando cambia il mese); null se manca.
function backgroundTexture(scene, item) {
  const key = item?.image && itemTextureKey(item.image);
  if (!key || !scene.textures.exists(key)) return null;
  if (!item.date) return key;
  const dated = `${key}:${dateKey()}`;
  if (!scene.textures.exists(dated)) {
    const source = scene.textures.get(key).getSourceImage();
    const texture = scene.textures.createCanvas(dated, source.width, source.height);
    texture.context.drawImage(source, 0, 0);
    drawBackgroundDate(texture.context, item.date);
    texture.refresh();
  }
  return dated;
}

function coverImage(scene, key, { x, y, w, h }) {
  const { width: iw, height: ih } = scene.textures.get(key).getSourceImage();
  const scale = Math.max(1, Math.ceil(Math.max(w / iw, h / ih)));
  const cropW = Math.min(iw, Math.ceil(w / scale));
  const cropH = Math.min(ih, Math.ceil(h / scale));
  return new Phaser.GameObjects.Image(scene, Math.round(x + w / 2), y + h, key)
    .setOrigin(0.5, 1)
    .setScale(scale)
    .setCrop(Math.floor((iw - cropW) / 2), ih - cropH, cropW, cropH);
}

// Come coverImage, ma con la riga `ground` del PNG sulla riga `groundY` dello schermo: il fattore è il
// più piccolo intero che copre la larghezza e tutta l'altezza sopra e sotto quella riga.
function groundedImage(scene, key, { x, y, w, h }, groundY, ground) {
  const { width: iw, height: ih } = scene.textures.get(key).getSourceImage();
  const row = Phaser.Math.Clamp(ground, 1, ih - 1);
  const scale = Math.max(1, Math.ceil(Math.max(w / iw, (groundY - y) / row, (y + h - groundY) / (ih - row))));
  const cropW = Math.min(iw, Math.ceil(w / scale));
  const cropTop = Math.max(0, row - Math.ceil((groundY - y) / scale));
  const cropBottom = Math.min(ih, row + Math.ceil((y + h - groundY) / scale));
  return new Phaser.GameObjects.Image(scene, Math.round(x + w / 2), groundY - row * scale, key)
    .setOrigin(0.5, 0)
    .setScale(scale)
    .setCrop(Math.floor((iw - cropW) / 2), cropTop, cropW, cropBottom - cropTop);
}

// Striscia "top": in alto al centro, ingrandita come lo sfondo.
function topImage(scene, key, { x, y, w }, scale) {
  const { width: iw, height: ih } = scene.textures.get(key).getSourceImage();
  const cropW = Math.min(iw, Math.ceil(w / scale));
  return new Phaser.GameObjects.Image(scene, Math.round(x + w / 2), y, key)
    .setOrigin(0.5, 0)
    .setScale(scale)
    .setCrop(Math.floor((iw - cropW) / 2), 0, cropW, ih);
}

// Cielo a fasce, prato con bordo a scacchiera e due nuvole che scorrono.
function drawSky(scene, container, { x, y, w, h }, groundY) {
  const g = new Phaser.GameObjects.Graphics(scene);
  container.add(g);

  const bands = 8;
  const top = Phaser.Display.Color.ValueToColor(hex(COLORS.skyTop));
  const bottom = Phaser.Display.Color.ValueToColor(hex(COLORS.skyBottom));
  for (let i = 0; i < bands; i++) {
    const c = Phaser.Display.Color.Interpolate.ColorWithColor(top, bottom, bands - 1, i);
    const y0 = Math.round(y + ((groundY - y) * i) / bands);
    const y1 = Math.round(y + ((groundY - y) * (i + 1)) / bands);
    g.fillStyle(Phaser.Display.Color.GetColor(c.r, c.g, c.b));
    g.fillRect(x, y0, w, y1 - y0);
  }

  g.fillStyle(hex(COLORS.grass));
  g.fillRect(x, groundY, w, y + h - groundY);
  g.fillStyle(hex(COLORS.grassLight));
  g.fillRect(x, groundY, w, 4);
  for (let px = x; px < x + w; px += 8) {
    g.fillRect(px, groundY + 4, 4, 4);
    g.fillRect(px + 4, groundY + 8, 4, 4);
  }

  const skyTop = y + 12;
  const skyBottom = groundY - 48;
  if (skyBottom <= skyTop) return;

  const clouds = [];
  for (let i = 0; i < 2; i++) {
    const cloud = new Phaser.GameObjects.Image(scene, 0, 0, iconKey('cloud')).setScale(3 - i);
    cloud.x = Phaser.Math.Between(x, x + w);
    cloud.y = Math.round(Phaser.Math.Linear(skyTop, skyBottom, i === 0 ? 0.15 : 0.6));
    cloud.speed = i === 0 ? 7 : 4; // pixel al secondo
    clouds.push(cloud);
  }
  container.add(clouds);
  container.animate = (delta) => {
    for (const cloud of clouds) {
      cloud.x += (cloud.speed * delta) / 1000;
      if (cloud.x - cloud.displayWidth / 2 > x + w) cloud.x = x - cloud.displayWidth / 2;
    }
  };
}

// Colori delle card dei minigiochi nella Home, intonati allo sfondo: { face, light } (stringhe "#rrggbb").
// "cardColor" nel catalogo li fissa a mano; per uno sfondo PNG senza "cardColor" si calcolano dal colore
// medio dell'immagine (più scuro per la faccia della card, più chiaro per il bordo luminoso);
// il cielo disegnato nel codice tiene il verde acqua di sempre.
const SKY_CARDS = { face: COLORS.teal, light: COLORS.mist };
const cardColorCache = new Map();

export function backgroundCardColors(scene, item) {
  if (typeof item?.cardColor === 'string') return shadesOf(Phaser.Display.Color.HexStringToColor(item.cardColor));
  const key = item?.image && itemTextureKey(item.image);
  if (!key || !scene.textures.exists(key)) return SKY_CARDS;
  if (!cardColorCache.has(key)) cardColorCache.set(key, shadesOf(averageColor(scene, key), true));
  return cardColorCache.get(key);
}

function averageColor(scene, key) {
  const img = scene.textures.get(key).getSourceImage();
  const canvas = document.createElement('canvas');
  canvas.width = img.width;
  canvas.height = img.height;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(img, 0, 0);
  const data = ctx.getImageData(0, 0, img.width, img.height).data;
  let r = 0, g = 0, b = 0, n = 0;
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 128) continue;
    r += data[i]; g += data[i + 1]; b += data[i + 2]; n++;
  }
  return n ? new Phaser.Display.Color(r / n, g / n, b / n) : Phaser.Display.Color.HexStringToColor(COLORS.teal);
}

// faccia scura (ci si legge il testo bianco) e bordo chiaro dello stesso colore;
// `vivid`: un colore medio spesso è smorto, gli si dà un po' di saturazione
function shadesOf(color, vivid = false) {
  const { h, s, l } = rgbToHsl(color);
  const sat = vivid ? Math.max(s, 0.4) : s;
  const toHex = (hh, ss, ll) => {
    const c = Phaser.Display.Color.HSLToColor(hh, ss, ll);
    return `#${[c.r, c.g, c.b].map((v) => v.toString(16).padStart(2, '0')).join('')}`;
  };
  return {
    face: toHex(h, sat, vivid ? 0.36 : l),
    light: toHex(h, Math.min(1, sat), vivid ? 0.68 : Math.min(0.85, l + 0.3)),
  };
}

function rgbToHsl({ r, g, b }) {
  const rn = r / 255, gn = g / 255, bn = b / 255;
  const max = Math.max(rn, gn, bn), min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  if (max === min) return { h: 0, s: 0, l };
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h;
  if (max === rn) h = (gn - bn) / d + (gn < bn ? 6 : 0);
  else if (max === gn) h = (bn - rn) / d + 2;
  else h = (rn - gn) / d + 4;
  return { h: h / 6, s, l };
}

// Sfondo a grandezza naturale (1 pixel del disegno = 1 pixel) nel rettangolo `rect`, per la Classifica: Ayo ci sta
// davanti a scala 1, coi piedi su `groundY`, nelle stesse proporzioni della Home. Fermo: niente nuvole che si muovono.
export function backgroundWindow(scene, item, rect, groundY) {
  const container = new Phaser.GameObjects.Container(scene, 0, 0);
  const key = backgroundTexture(scene, item);
  const ground = key ? item.ground : SKY_GROUND;
  const image = Number.isInteger(ground)
    ? groundedImage(scene, key ?? skyTexture(scene), rect, groundY, ground)
    : coverImage(scene, key, rect);
  container.add(image);
  const topKey = key && item.top && itemTextureKey(item.top);
  if (topKey && scene.textures.exists(topKey)) container.add(topImage(scene, topKey, rect, image.scaleX));
  return container;
}

// Miniatura di uno sfondo per le card di negozio e guardaroba, centrata in (cx, cy): in verticale, con la
// parte che si vede nella Home del telefono (THUMB_CROP, attorno alla riga "ground"), striscia "top" compresa.
const THUMB_CROP = { x: 6, w: 78, h: 116, above: 105 };

export function backgroundThumbnail(scene, item, cx, cy, maxWidth, maxHeight) {
  const h = Math.min(maxHeight, Math.floor((maxWidth * THUMB_CROP.h) / THUMB_CROP.w));
  const w = Math.round((h * THUMB_CROP.w) / THUMB_CROP.h);
  const rect = { x: Math.round(cx - w / 2), y: Math.round(cy - h / 2), w, h };

  const thumb = new Phaser.GameObjects.Container(scene, 0, 0);
  const frame = new Phaser.GameObjects.Graphics(scene);
  frame.fillStyle(hex(COLORS.ink));
  frame.fillRect(rect.x - 2, rect.y - 2, w + 4, h + 4);
  thumb.add(frame);

  const key = backgroundTexture(scene, item);
  const texture = key ? thumbTexture(scene, item, key, w, h) : thumbTexture(scene, { ground: SKY_GROUND }, skyTexture(scene), w, h);
  thumb.add(new Phaser.GameObjects.Image(scene, rect.x, rect.y, texture).setOrigin(0, 0));
  return thumb;
}

// Lo sfondo rimpicciolito una volta sola e smussato: rimpicciolendo a pixel il disegno non si capirebbe.
function thumbTexture(scene, item, key, w, h) {
  const thumbKey = `thumb:${key}:${w}x${h}`;
  if (scene.textures.exists(thumbKey)) return thumbKey;
  const source = scene.textures.get(key).getSourceImage();
  const crop = THUMB_CROP;
  const bottom = Number.isInteger(item.ground) ? item.ground - crop.above + crop.h : source.height;
  const cropY = Phaser.Math.Clamp(bottom - crop.h, 0, Math.max(0, source.height - crop.h));
  const texture = scene.textures.createCanvas(thumbKey, w, h);
  const ctx = texture.context;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  const cropX = Math.round((source.width - crop.w) / 2);
  ctx.drawImage(source, cropX, cropY, crop.w, crop.h, 0, 0, w, h);
  const topKey = item.top && itemTextureKey(item.top);
  if (topKey && scene.textures.exists(topKey)) {
    const top = scene.textures.get(topKey).getSourceImage();
    ctx.drawImage(top, cropX, 0, crop.w, top.height, 0, 0, w, (top.height * h) / crop.h);
  }
  texture.refresh();
  return thumbKey;
}

// Il cielo della Home come disegno intero, per rimpicciolirlo come gli sfondi PNG.
function skyTexture(scene) {
  const key = 'background:sky';
  if (!scene.textures.exists(key)) {
    const texture = scene.textures.createCanvas(key, SKY_W, SKY_H);
    drawSkyArt(texture.context);
    texture.refresh();
  }
  return key;
}
