// Pubblicità di "Grand Theft Ayo: la storia", il prossimo gioco di Ayo (Impostazioni, sezione PROSSIMAMENTE).
// Un'illustrazione in pixel art disegnata nel codice, nello stile dei giochi di crimine in città: tramonto
// rosa e viola su una città sul mare, sole a strisce, palme, grattacieli con le finestre accese, elicottero
// col faro, cinque stelle "ricercato" e, in primo piano su un marciapiede del lungomare sotto un lampione alto,
// Ayo in pixel art (coi suoi PNG, vestito da strada: felpa da maranza, jeans baggy, Jordan 1, collana, occhiali
// e Bastone Nukk).
// Il logo "GRAND THEFT AYO - LA STORIA" è scritto sopra col font del gioco. Logo e disegno sono originali.
//
// Il disegno è largo circa 150 pixel, ingrandito per un fattore intero fino alla larghezza data.
import { BODY_PARTS, bodyTextureKey } from '../config.js';
import { tr } from '../i18n.js';
import { fontFor } from './text.js';
import { getItem, itemTextureKey } from '../catalog.js';
import { PixelCanvas, makeRng } from '../pixel.js';

const BASE_W = 150; // larghezza indicativa del disegno, in pixel
const MAX_W = 190; // oltre, Ayo diventerebbe troppo piccolo rispetto alla scena (schermi da 320 punti)
const RATIO = 0.9; // altezza / larghezza: Ayo (98 pixel) ci sta intero, e sopra c'è posto per il lampione
// Ayo nella pubblicità, dal basso verso l'alto come in LAYER_ORDER (accessori in ordine di disegno)
const AYO_LOOK = [
  { body: 'head' },
  { item: 'pants_jeans_baggy' },
  { item: 'shoes_jordan_1' },
  { body: 'arms' },
  { item: 'sweatshirt_maranza' },
  { item: 'necklace_trap' },
  { item: 'glasses_fast' },
  { item: 'held_stick_nukk' },
];

const SKY = ['#1b0b3a', '#2a1053', '#431665', '#621c70', '#8a2577', '#b33375', '#d9466f', '#f06a62', '#ff9658'];
const INK = '#120822';
const OUTLINE = '#1a0a2a'; // contorno di Ayo, viola scurissimo come le ombre della scena

// Crea il banner con l'angolo in alto a sinistra in (x, y), largo al massimo `width` punti.
// Restituisce { objects, width, height }: gli oggetti vanno aggiunti alla scena o a un contenitore.
export function createGtaBanner(scene, x, y, width) {
  const s = Math.max(1, Math.floor(width / BASE_W));
  const w = Math.min(MAX_W, Math.floor(width / s));
  const h = Math.round(w * RATIO);
  const key = `ad:gta:${w}x${h}x${s}`;
  if (!scene.textures.exists(key)) scene.textures.addCanvas(key, drawBanner(scene, w, h, logoBottom(s)).canvas);

  const image = new Phaser.GameObjects.Image(scene, x, y, key).setOrigin(0).setScale(s);
  const objects = [image];

  // logo (in unità del disegno: 1 = s punti)
  const { small, big, tiny, storyY } = logoSizes(s);
  const shadow = (text, color = '#1a0b2e') => text.setShadow(s, s, color, 0, false, true);
  const text = (ty, label, size, color) => {
    const words = tr(label);
    const font = fontFor(words, size);
    const t = new Phaser.GameObjects.Text(scene, x + 5 * s, y + ty * s, words, { fontFamily: font.family, fontSize: `${font.size}px`, color });
    objects.push(shadow(t));
    return t;
  };
  text(5, 'GRAND', small, '#f4f4f4');
  text(14, 'THEFT', small, '#f4f4f4');
  text(24, 'AYO', big, '#ff5fa2');
  text(storyY, 'LA STORIA', tiny, '#ffcd75');

  return { objects, width: w * s, height: h * s };
}

// Grandezze del logo (font in punti, multipli di 8) e righe del disegno dove stanno le scritte.
function logoSizes(s) {
  const small = 8 * s;
  const big = 8 * Math.round(1.5 * s);
  const tiny = 8 * Math.max(1, Math.floor(s / 2));
  const storyY = 24 + big / s + 1;
  return { small, big, tiny, storyY, bottom: storyY + tiny / s };
}
const logoBottom = (s) => logoSizes(s).bottom;

function drawBanner(scene, w, h, logoEnd) {
  const p = new PixelCanvas(w, h);
  const rng = makeRng(77);
  const horizon = Math.round(h * 0.86); // dove finisce la città e comincia il marciapiede

  // cielo a fasce con la retinatura tra una fascia e l'altra
  const band = horizon / SKY.length;
  const skyAt = (yy) => SKY[Math.min(SKY.length - 1, Math.max(0, Math.floor(yy / band)))];
  SKY.forEach((color, i) => {
    const y0 = Math.round(i * band);
    p.rect(0, y0, w, Math.round((i + 1) * band) - y0, color);
    if (i > 0) p.dither(0, y0 - 1, w, 2, SKY[i - 1], i);
  });
  // stelline in cielo, a destra del logo
  for (let i = 0; i < 14; i++) p.px(rng.int(48, w - 1), rng.int(0, Math.round(band * 2)), rng.chance(0.3) ? '#ffd6f0' : '#c9b6ff');

  // sole a strisce sull'orizzonte
  const sun = { x: Math.round(w * 0.4), y: horizon - Math.round(h * 0.16), r: Math.round(h * 0.2) };
  p.circle(sun.x, sun.y, sun.r, '#ffd86b');
  p.ellipse(sun.x, sun.y + Math.round(sun.r * 0.35), sun.r, Math.round(sun.r * 0.65), '#ffb35c');
  for (let k = 0; k < 5; k++) {
    const yy = sun.y - Math.round(sun.r * 0.1) + k * 3;
    p.rect(sun.x - sun.r, yy, sun.r * 2 + 1, 1 + (k > 2 ? 1 : 0), skyAt(yy));
  }

  // elicottero col faro
  const heli = { x: Math.round(w * 0.2), y: Math.round(h * 0.16) };
  const ctx = p.ctx;
  ctx.save();
  ctx.globalAlpha = 0.16;
  p.poly([[heli.x - 1, heli.y + 2], [heli.x + 2, heli.y + 2], [heli.x + 14, horizon], [heli.x - 9, horizon]], '#fff3c4');
  ctx.restore();
  p.ellipse(heli.x, heli.y, 4, 2, INK);
  p.rect(heli.x + 3, heli.y - 1, 8, 1, INK);
  p.rect(heli.x + 10, heli.y - 3, 1, 3, INK);
  p.rect(heli.x - 7, heli.y - 4, 15, 1, INK);
  p.rect(heli.x, heli.y - 3, 1, 1, INK);
  p.rect(heli.x - 3, heli.y + 3, 7, 1, INK);
  p.px(heli.x - 3, heli.y, '#ff4d4d');

  // grattacieli lontani e vicini, con le finestre accese
  const city = (color, minH, maxH, minW, maxW, lit) => {
    let bx = -rng.int(0, 4);
    while (bx < w) {
      const bw = rng.int(minW, maxW);
      const bh = rng.int(minH, maxH);
      const top = horizon - bh;
      p.rect(bx, top, bw, bh, color);
      if (rng.chance(0.35)) p.rect(bx + Math.floor(bw / 2), top - rng.int(2, 5), 1, 5, color); // antenna
      for (let yy = top + 2; yy < horizon - 2; yy += 3) {
        for (let xx = bx + 1; xx < bx + bw - 1; xx += 2) {
          if (rng.chance(lit)) p.px(xx, yy, rng.chance(0.75) ? '#ffcf6e' : '#ff7ab8');
        }
      }
      bx += bw + rng.int(0, 2);
    }
  };
  city('#3c1552', Math.round(h * 0.16), Math.round(h * 0.42), 5, 11, 0.18);
  city('#260d3c', Math.round(h * 0.08), Math.round(h * 0.26), 6, 14, 0.28);

  // palme dietro la ringhiera, verso la città
  palm(p, Math.round(w * 0.05), horizon, Math.round(h * 0.5), 1);
  palm(p, Math.round(w * 0.55), horizon, Math.round(h * 0.36), -1);
  palm(p, w - 3, horizon, Math.round(h * 0.56), -1);

  // ringhiera tra il marciapiede e la città (lungomare)
  const railTop = horizon - 6;
  for (let xx = 2; xx < w; xx += 8) p.rect(xx, railTop, 1, 6, '#1d0f2e');
  p.rect(0, railTop, w, 1, '#7a4a7a');
  p.rect(0, railTop + 1, w, 1, '#1d0f2e');
  p.rect(0, railTop + 3, w, 1, '#1d0f2e');

  // marciapiede: lastre di pietra con le fughe, bordo in alto preso dalla luce del tramonto
  const depth = h - horizon;
  p.rect(0, horizon, w, depth, '#3d2a4e');
  p.rect(0, horizon, w, 1, '#6a4a78');
  const joint = horizon + Math.round(depth * 0.4);
  p.rect(0, joint, w, 1, '#2c1d3b');
  for (let xx = 6; xx < w; xx += 14) p.rect(xx, horizon + 1, 1, joint - horizon - 1, '#2c1d3b');
  for (let xx = 0; xx < w; xx += 18) p.rect(xx, joint + 1, 1, h - joint - 4, '#2c1d3b');
  p.rect(0, h - 3, w, 1, '#5b4169'); // cordolo davanti
  p.rect(0, h - 2, w, 1, '#1a0f26');

  // Ayo in primo piano a destra, in piedi sul marciapiede e illuminato dalla scena:
  // la luce del lampione dall'alto, il tramonto da sinistra e le insegne rosa da destra.
  const figure = new PixelCanvas(52, 100);
  for (const layer of AYO_LOOK) {
    const tex = layer.body ? bodyTextureKey(layer.body) : imageKey(layer.item);
    if (!tex || !scene.textures.exists(tex)) continue;
    figure.ctx.drawImage(scene.textures.get(tex).getSourceImage(), 1, 1);
  }
  lightFigure(figure);
  figure.outline(OUTLINE);
  const feet = figureFeet(figure); // riga dei piedi nel disegno di Ayo
  const fx = w - 52 - Math.round(w * 0.05);
  const feetY = h - 6;
  const fy = feetY - feet;

  // lampione molto più alto di Ayo: il palo esce dal bordo in alto, la lampada pende sopra la sua testa
  const lampX = fx - 2;
  const lampBase = feetY - 3; // un po' più indietro di Ayo sul marciapiede
  const headX = fx + 15;
  const armY = 3;
  ctx.save();
  ctx.globalAlpha = 0.07;
  p.poly([[headX, armY + 5], [headX + 7, armY + 5], [fx + 48, feetY + 1], [fx + 2, feetY + 1]], '#ffd9a0');
  ctx.globalAlpha = 0.2;
  p.ellipse(fx + 26, feetY, 24, 3, '#ffcf8a');
  ctx.restore();
  p.rect(lampX, 0, 2, lampBase, '#120a20');
  p.rect(lampX - 1, lampBase - 3, 4, 3, '#120a20'); // piede del palo
  p.rect(lampX + 2, armY, headX - lampX + 2, 1, '#120a20');
  p.rect(lampX + 2, armY + 1, 2, 1, '#120a20'); // attacco del braccio
  p.rect(headX - 1, armY + 1, 9, 3, '#120a20');
  p.rect(headX, armY + 4, 7, 1, '#fff1c9');

  // alone rosa dietro Ayo (le insegne della città), a cerchi come nella pixel art
  ctx.save();
  for (const [r, a] of [[30, 0.07], [22, 0.08], [14, 0.08]]) {
    ctx.globalAlpha = a;
    p.circle(fx + 26, fy + 40, r, '#ff5fa2');
  }
  ctx.restore();

  // ombra sotto i piedi
  ctx.save();
  ctx.globalAlpha = 0.55;
  p.ellipse(fx + 26, feetY + 1, 15, 2, '#07030f');
  ctx.restore();
  ctx.drawImage(figure.canvas, fx, fy);

  // cinque stelle "ricercato" sotto il logo
  const starsY = logoEnd + 3;
  for (let i = 0; i < 5; i++) star(p, 5 + i * 7, starsY);

  // cornice
  p.rect(0, 0, w, 1, INK).rect(0, h - 1, w, 1, INK).rect(0, 0, 1, h, INK).rect(w - 1, 0, 1, h, INK);
  return p;
}

// Porta Ayo nella luce della scena: colori un po' più scuri e viola (è il tramonto), un filo di luce
// calda sul bordo sinistro (il sole), rosa su quello destro (le insegne) e gialla in alto (il lampione).
function lightFigure(figure) {
  const { w, h, ctx } = figure;
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  const solid = (x, y) => x >= 0 && y >= 0 && x < w && y < h && d[(y * w + x) * 4 + 3] > 0;
  const out = new Uint8ClampedArray(d);
  const blend = (i, [r, g, b], t) => {
    out[i] += (r - out[i]) * t;
    out[i + 1] += (g - out[i + 1]) * t;
    out[i + 2] += (b - out[i + 2]) * t;
  };
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (!solid(x, y)) continue;
      const i = (y * w + x) * 4;
      out[i] = d[i] * 0.78 + 18;
      out[i + 1] = d[i + 1] * 0.62 + 6;
      out[i + 2] = d[i + 2] * 0.8 + 30;
      if (!solid(x - 1, y)) blend(i, [255, 170, 100], 0.55);
      else if (!solid(x - 2, y)) blend(i, [255, 150, 110], 0.2);
      if (!solid(x + 1, y)) blend(i, [255, 120, 190], 0.4);
      if (!solid(x, y - 1)) blend(i, [255, 225, 160], 0.4);
    }
  }
  img.data.set(out);
  ctx.putImageData(img, 0, 0);
}

// Ultima riga con qualcosa di disegnato (le suole).
function figureFeet(figure) {
  const { w, h, ctx } = figure;
  const d = ctx.getImageData(0, 0, w, h).data;
  for (let y = h - 1; y >= 0; y--) {
    for (let x = 0; x < w; x++) if (d[(y * w + x) * 4 + 3] > 0) return y;
  }
  return h - 1;
}

const imageKey = (id) => {
  const item = getItem(id);
  return item?.image ? itemTextureKey(item.image) : null;
};

function palm(p, x, baseY, height, lean) {
  let tx = x;
  let ty = baseY;
  for (let i = 0; i < height; i++) {
    const bend = Math.round(lean * (i * i) / (height * 4));
    tx = x + bend;
    ty = baseY - i;
    p.rect(tx, ty, 2, 1, INK);
  }
  // foglie: sei rami che si piegano verso il basso
  const fronds = [[-1, -0.6], [-1, 0.1], [-0.5, -1], [0.5, -1], [1, 0.1], [1, -0.6]];
  for (const [dx, dy] of fronds) {
    const len = 9;
    for (let k = 1; k <= len; k++) {
      const sag = (k * k) / (len * 2.2);
      const fx = Math.round(tx + 1 + dx * k);
      const fy = Math.round(ty + dy * k * 0.6 + sag);
      p.rect(fx, fy, 1, 2, INK);
    }
  }
  p.rect(tx - 1, ty - 1, 4, 3, INK);
}

// Stella 5×5 con l'ombra scura sotto a destra.
function star(p, x, y) {
  const shape = (ox, oy, color) => {
    p.rect(ox + 2, oy, 1, 1, color);
    p.rect(ox + 1, oy + 1, 3, 1, color);
    p.rect(ox, oy + 2, 5, 1, color);
    p.rect(ox + 1, oy + 3, 3, 1, color);
    p.rect(ox, oy + 4, 2, 1, color).rect(ox + 3, oy + 4, 2, 1, color);
  };
  shape(x + 1, y + 1, INK);
  shape(x, y, '#ffcd75');
}
