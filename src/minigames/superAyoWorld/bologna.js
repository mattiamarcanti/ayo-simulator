// Sfondi di Bologna: Centro storico (id bologna) e Colli bolognesi (id colli).
//
// Le cose famose compaiono UNA VOLTA SOLA (richiesta dell'autore). Uno strato del fondale si ripete quando
// finisce il suo disegno (TW), quindi quelli coi monumenti sono più lunghi di quanto si possa scorrere in uno
// scenario: lo scorrimento arriva al massimo a circa 6800 pixel, quindi TW > 6800 × factor + larghezza dello
// schermo. E perché si vedano tutti, i monumenti stanno nei primi 4700 × factor pixel circa.
// Il campo `once` sono disegni a parte, che compaiono una volta: il tram che attraversa lo schermo, la Vespa,
// il cartello dei colli (vedi updatePassers in SuperAyoWorldScene.js).
import { makeRng } from '../../pixel.js';
import { cloud, halo, periodic, pixelText, ridge, skyGradient, textWidth } from './scenery.js';

const STONE = '#f0dcb8';
const HOLE = '#5a3430';

// Arco pieno: larghezza w (dispari), dal punto più alto y fino a terra.
function arch(p, cx, y, w, bottom, color) {
  const r = (w - 1) / 2;
  p.disc(cx, y + r, r, color).rect(cx - r, y + r, w, bottom - y - r, color);
}

// File di mattoni appena visibili.
function brickRows(p, x, y0, y1, w, color) {
  for (let y = y0; y < y1; y += 5) for (let k = ((y - y0) / 5) % 2 ? 3 : 8; k < w - 5; k += 11) p.rect(x + k, y, 4, 1, color);
}

// Merli a coda di rondine.
function merlons(p, x, y, w, color, step = 11) {
  for (let k = 0; k + 7 <= w; k += step) p.rect(x + k, y - 7, 7, 7, color).rect(x + k, y - 9, 2, 2, color).rect(x + k + 5, y - 9, 2, 2, color);
}

// ---- Centro storico

// Torre di mattoni coi merli in cima; lean = di quanti pixel pende la punta.
function brickTower(p, x, top, h, w, lean) {
  for (let y = top; y < h; y++) {
    const dx = Math.round(lean * (1 - (y - top) / (h - top)));
    p.rect(x + dx, y, w, 1, '#b8684a').rect(x + dx, y, 3, 1, '#d48a68').rect(x + dx + w - 6, y, 6, 1, '#964e38');
    if (y % 4 === 0) for (let k = (y / 4) % 2 ? 3 : 6; k < w - 6; k += 7) p.rect(x + dx + k, y, 3, 1, '#a85a40');
  }
  const cx = x + lean;
  if (w < 30) {
    // coronamento sporgente e, sugli Asinelli, la cella con la cupoletta
    p.rect(cx - 3, top, w + 6, 8, '#c47656').rect(cx - 3, top, w + 6, 1, '#e09a78').rect(cx - 3, top + 7, w + 6, 1, '#8a4430');
    for (let k = -3; k < w + 3; k += 6) p.rect(cx + k, top - 4, 3, 4, '#c47656');
    if (w > 24) p.rect(cx + 7, top - 14, 12, 12, '#b8684a').rect(cx + 11, top - 11, 4, 7, '#5a2e24').ellipse(cx + 13, top - 15, 7, 4, '#8a7a74').rect(cx + 13, top - 23, 1, 5, '#4a3a38');
  } else {
    p.rect(cx, top, w, 2, '#d48a68');
  }
  for (let y = top + 24; y < h - 30; y += 34) p.rect(x + Math.round(lean * (1 - (y - top) / (h - top))) + Math.round(w / 2) - 1, y, 3, 7, '#5a2e24');
}

// Palazzo col portico: cols campate da 34 pixel, alto tall, con gli archi, le botteghe illuminate e le persiane.
function porticoHouse(p, x, h, cols, rng, tall) {
  const w = cols * 34;
  const [wall, light, dark] = rng.pick([['#d8804a', '#eca474', '#b8623a'], ['#c85a42', '#e07e62', '#a44430'], ['#e0aa5a', '#f0c884', '#c08a40'], ['#d8937a', '#ecb4a0', '#b8725c']]);
  const shutter = rng.pick(['#4a7a5a', '#4a7a5a', '#5a6a54']);
  const top = h - Math.min(tall, Math.round(h * 0.6));
  const arcade = h - 58;
  p.rect(x, top, w, h - top, wall).rect(x + w - 4, top, 4, h - top, dark);
  // tetto di coppi e cornicione
  p.poly([[x - 3, top], [x + 5, top - 9], [x + w - 5, top - 9], [x + w + 3, top]], '#b45a40').rect(x - 3, top, w + 6, 3, '#f0dcb8').rect(x - 1, top + 3, w + 2, 1, dark);
  for (let k = 6; k < w - 4; k += 5) p.rect(x + k, top - 7, 1, 7, '#98482f');
  for (let y = top + 14; y < arcade - 26; y += 36) {
    for (let c = 0; c < cols; c++) {
      const wx = x + c * 34 + 12;
      p.rect(wx - 1, y - 2, 12, 2, light).rect(wx, y, 10, 18, rng.chance(0.25) ? '#ffe2a0' : '#5a4450').rect(wx + 5, y, 1, 18, light);
      p.rect(wx - 6, y, 5, 18, shutter).rect(wx + 11, y, 5, 18, shutter);
      for (let k = 2; k < 18; k += 3) p.rect(wx - 6, y + k, 5, 1, '#3a5a44').rect(wx + 11, y + k, 5, 1, '#3a5a44');
      p.rect(wx - 2, y + 18, 14, 2, '#f0dcb8');
      if (rng.chance(0.25)) p.rect(wx, y + 15, 10, 3, '#4a9a58').rect(wx + 2, y + 14, 2, 2, '#ff6a7a').rect(wx + 6, y + 14, 2, 2, '#ff6a7a');
    }
  }
  // portico
  p.rect(x, arcade - 4, w, 3, '#f0dcb8').rect(x, arcade - 1, w, 1, dark);
  for (let c = 0; c < cols; c++) {
    const ax = x + c * 34;
    p.circle(ax + 17, arcade + 18, 13, light).rect(ax + 4, arcade + 18, 27, h - arcade - 18, light);
    p.circle(ax + 17, arcade + 18, 11, '#5a3430').rect(ax + 6, arcade + 18, 23, h - arcade - 18, '#5a3430');
    // bottega in fondo al portico
    const glow = rng.pick(['#ffd88a', '#ffc46a', '#8a5a48', '#f8e0a8']);
    p.rect(ax + 10, arcade + 26, 15, h - arcade - 30, glow).rect(ax + 17, arcade + 26, 1, h - arcade - 30, '#7a4a3c').rect(ax + 9, arcade + 22, 17, 4, rng.pick(['#a83a3a', '#3a6a4a', '#7a4a3c']));
    p.rect(ax + 16, arcade + 8, 3, 4, '#ffe9a8');
  }
  // colonne con base e capitello, davanti agli archi
  for (let c = 0; c <= cols; c++) {
    const cx = Math.min(x + w - 6, Math.max(x, x + c * 34 - 3));
    p.rect(cx, arcade + 18, 6, h - arcade - 18, '#e8d0a8').rect(cx + 4, arcade + 18, 2, h - arcade - 18, '#c4a880').rect(cx - 1, arcade + 16, 8, 3, '#f6e8cc').rect(cx - 1, h - 4, 8, 4, '#c4a880');
  }
}

// San Petronio: la facciata mai finita, marmo bianco e rosa sotto e mattoni grezzi sopra (170 pixel di larghezza).
function sanPetronio(p, x, h) {
  const W = 170;
  const top = Math.round(h * 0.04);
  const mid = Math.round(h * 0.6);
  const brick = '#a8583e';
  // sagoma a gradoni: la navata al centro è più alta
  p.rect(x, top + 46, W, h, brick).rect(x + 38, top + 14, W - 76, h, brick).poly([[x + 38, top + 14], [x + W / 2, top], [x + W - 38, top + 14]], brick);
  for (let y = top + 16; y < mid; y += 4) {
    const inset = y < top + 46 ? 38 : 0;
    for (let k = inset + ((y / 4) % 2 ? 2 : 6); k < W - inset - 4; k += 9) p.rect(x + k, y, 4, 1, '#8e4630');
    // file di mattoni sporgenti
    if ((y - top) % 24 < 4) p.rect(x + inset, y, W - inset * 2, 1, '#c4745a');
  }
  p.disc(x + W / 2, top + 38, 10, '#8e4630').disc(x + W / 2, top + 38, 7, '#4a2a28');
  for (const k of [18, W - 20]) p.disc(x + k, top + 66, 6, '#8e4630').disc(x + k, top + 66, 4, '#4a2a28');
  // marmo
  p.rect(x, mid, W, h - mid, '#f0e4d8').rect(x, mid, W, 2, '#ffffff').rect(x, mid + 2, W, 1, '#c8b4a8');
  for (let y = mid + 12; y < h; y += 14) p.rect(x, y, W, 3, '#dca898');
  for (const k of [0, 38, W - 42, W - 4]) p.rect(x + k, mid, 4, h - mid, '#dccabc').rect(x + k, mid, 1, h - mid, '#ffffff');
  // i tre portali
  for (const [cx, w, tall] of [[W / 2, 17, 52], [21, 10, 36], [W - 21, 10, 36]]) {
    const y = h - tall;
    p.poly([[x + cx - w - 5, y + 6], [x + cx, y - 16], [x + cx + w + 5, y + 6]], '#ffffff');
    p.disc(x + cx, y + 8, w, '#c89884').rect(x + cx - w, y + 8, w * 2 + 1, tall, '#c89884');
    p.disc(x + cx, y + 8, w - 4, '#5a3a34').rect(x + cx - w + 4, y + 8, w * 2 - 7, tall, '#5a3a34').rect(x + cx, y + 14, 1, tall, '#3a2422');
  }
  // gradinata
  p.rect(x - 4, h - 6, W + 8, 3, '#e8dccc').rect(x - 7, h - 3, W + 14, 3, '#cdbcaa');
}

// Fontana del Nettuno: la statua di bronzo col tridente sul piedistallo e la vasca.
function nettuno(p, x, h) {
  const stone = '#d8c8b0';
  const shade = '#b4a28a';
  const bronze = '#5a7a6a';
  p.rect(x - 38, h - 16, 77, 16, stone).rect(x - 38, h - 16, 77, 2, '#f0e4d0').rect(x - 38, h - 3, 77, 3, shade).rect(x - 34, h - 14, 69, 2, '#8ac4e0');
  p.rect(x - 14, h - 50, 29, 36, stone).rect(x + 8, h - 50, 7, 36, shade).rect(x - 18, h - 52, 37, 4, '#f0e4d0').rect(x - 6, h - 42, 13, 12, shade);
  p.rect(x - 21, h - 26, 8, 12, bronze).rect(x + 14, h - 26, 8, 12, bronze);
  for (const s of [-1, 1]) for (let k = 0; k < 12; k++) p.px(x + s * (18 + k), h - 28 + Math.round((k * k) / 11), '#c8ecfa');
  // la statua
  p.rect(x - 5, h - 72, 4, 21, bronze).rect(x + 2, h - 72, 4, 21, bronze).poly([[x - 7, h - 90], [x + 8, h - 90], [x + 6, h - 70], [x - 5, h - 70]], bronze).rect(x - 6, h - 89, 3, 16, '#7a9c8a');
  p.circle(x, h - 95, 4, bronze).rect(x - 3, h - 93, 6, 5, '#4a6658').line(x + 7, h - 88, x + 15, h - 80, bronze).line(x + 7, h - 87, x + 15, h - 79, bronze);
  p.line(x - 7, h - 88, x - 14, h - 80, bronze).line(x - 14, h - 80, x - 10, h - 74, bronze);
  p.rect(x + 15, h - 106, 2, 56, '#4a6658').rect(x + 11, h - 106, 10, 2, '#4a6658').rect(x + 11, h - 112, 1, 7, '#4a6658').rect(x + 15, h - 114, 2, 8, '#4a6658').rect(x + 20, h - 112, 1, 7, '#4a6658');
}

// Bicicletta appoggiata.
function bike(p, x, h) {
  const c = '#7a6a78';
  for (const wx of [x, x + 30]) p.ring(wx, h - 11, 9, 10, c).px(wx, h - 11, c);
  p.line(x, h - 11, x + 9, h - 24, '#b0605a').line(x + 9, h - 24, x + 25, h - 24, '#b0605a').line(x + 25, h - 24, x + 14, h - 11, '#b0605a').line(x + 14, h - 11, x, h - 11, '#b0605a').line(x + 9, h - 24, x + 14, h - 11, '#b0605a').line(x + 30, h - 11, x + 24, h - 29, '#b0605a');
  p.rect(x + 5, h - 27, 8, 2, '#5a4a50').rect(x + 20, h - 30, 7, 2, '#5a4a50').rect(x + 27, h - 30, 8, 7, '#c8a47a');
}

// Via Indipendenza vista d'infilata: i portici che si allontanano ai due lati e lo striscione col nome (W = 230).
function viaIndipendenza(p, x, h, rng) {
  const W = 230;
  const [L, R] = [86, 144]; // dove finiscono i palazzi, in fondo alla via
  const far = h - 26;
  // in fondo: Porta Galliera e gli alberi della Montagnola
  for (let k = 0; k < 9; k++) p.disc(x + L + 2 + k * 7, far - 20 - (k % 3) * 5, 9, k % 2 ? '#5f8f58' : '#74a267');
  p.rect(x + 100, far - 34, 30, 34, '#c4704e').rect(x + 100, far - 34, 30, 2, '#e09a78');
  merlons(p, x + 100, far - 34, 30, '#c4704e', 8);
  arch(p, x + 115, far - 20, 11, far, HOLE);
  // la strada
  p.poly([[x + L, far], [x + R, far], [x + W, h], [x, h]], '#b8a898');
  for (const [a, b] of [[103, 62], [108, 82], [122, 148], [127, 168]]) p.line(x + a, far, x + b, h, '#8a7a70');
  const side = (near, end, wall, light, dark) => {
    // near = bordo vicino, end = bordo lontano; t va da 0 (vicino) a 1 (lontano)
    const at = (t) => near + (end - near) * t;
    const persp = (n, of) => 1 - (1 - n / of) ** 1.7;
    const roof = (t) => h - 214 + t * 118;
    const base = (t) => h - t * 26;
    const row = (t, f) => roof(t) + (base(t) - roof(t)) * f;
    p.poly([[at(0), roof(0)], [at(1), roof(1)], [at(1), base(1)], [at(0), base(0)]], wall);
    p.poly([[at(0), roof(0) - 7], [at(1), roof(1) - 3], [at(1), roof(1) + 1], [at(0), roof(0) + 3]], '#b45a40');
    p.poly([[at(0), row(0, 0.7)], [at(1), row(1, 0.7)], [at(1), row(1, 0.72)], [at(0), row(0, 0.72)]], STONE);
    for (let k = 0; k < 6; k++) {
      const [t0, t1] = [persp(k + 0.18, 6), persp(k + 0.82, 6)];
      const m = (t0 + t1) / 2;
      p.poly([[at(t0), base(t0)], [at(t0), row(t0, 0.82)], [at(m), row(m, 0.755)], [at(t1), row(t1, 0.82)], [at(t1), base(t1)]], HOLE);
      p.poly([[at(t0), base(t0) - 3], [at(t0), row(t0, 0.88)], [at(m), row(m, 0.88)], [at(m), base(m) - 3]], k % 2 ? '#ffd88a' : '#ffc46a');
      for (const f of [0.12, 0.34, 0.55]) {
        const [a, b] = [t0 + (t1 - t0) * 0.2, t0 + (t1 - t0) * 0.8];
        p.poly([[at(a), row(a, f)], [at(b), row(b, f)], [at(b), row(b, f + 0.11)], [at(a), row(a, f + 0.11)]], rng.chance(0.3) ? '#ffe2a0' : '#5a4450');
      }
      const c = persp(k, 6);
      p.poly([[at(c), base(c)], [at(c), row(c, 0.76)], [at(c + 0.03), row(c + 0.03, 0.76)], [at(c + 0.03), base(c + 0.03)]], light);
    }
    p.poly([[at(1), roof(1)], [at(0.97), roof(0.97)], [at(0.97), base(0.97)], [at(1), base(1)]], dark);
  };
  side(x, x + L, '#e0a45c', '#f6d8a4', '#b87f3e');
  side(x + W, x + R, '#cf7050', '#eeb090', '#a24e36');
  // gente che passeggia in fondo
  for (const [px, c] of [[104, '#3a6ab0'], [111, '#b03a4a'], [119, '#e8d8b0'], [126, '#3a7a5a']]) p.rect(x + px, far - 3, 3, 7, c).rect(x + px, far - 6, 3, 3, '#e8b890');
  // striscione tra i due palazzi
  const text = 'VIA INDIPENDENZA';
  const tw = textWidth(text);
  const sx = x + Math.round((W - tw) / 2);
  const sy = h - 132;
  p.line(x + 22, sy - 14, sx - 5, sy, '#4a3a38').line(x + W - 22, sy - 14, sx + tw + 4, sy, '#4a3a38');
  p.rect(sx - 5, sy - 1, tw + 10, 13, '#8a2a2a').rect(sx - 4, sy, tw + 8, 11, '#fff6e4');
  pixelText(p, sx, sy + 3, text, '#8a2a2a');
}

// La finestrella di Via Piella, aperta sul Canale delle Moline (W = 104).
function finestrella(p, x, h) {
  const W = 104;
  const top = h - 176;
  p.rect(x, top, W, 176, '#d8804a').rect(x + W - 4, top, 4, 176, '#b8623a');
  p.poly([[x - 3, top], [x + 5, top - 9], [x + W - 5, top - 9], [x + W + 3, top]], '#b45a40').rect(x - 3, top, W + 6, 3, STONE);
  for (const wx of [16, 47, 78]) p.rect(x + wx, top + 16, 11, 20, '#5a4450').rect(x + wx - 6, top + 16, 5, 20, '#4a7a5a').rect(x + wx + 12, top + 16, 5, 20, '#4a7a5a').rect(x + wx - 2, top + 36, 15, 2, STONE);
  // dentro la finestra: il canale tra le case
  const [wx, wy, ww, wh] = [x + 16, h - 112, 72, 84];
  p.rect(wx - 5, wy - 5, ww + 10, wh + 10, '#f6e8cc').rect(wx - 5, wy + wh + 3, ww + 10, 3, '#c4a880');
  p.rect(wx, wy, ww, wh, '#a8d4f0');
  p.poly([[wx, wy], [wx + 28, wy + 24], [wx + 28, wy + 60], [wx, wy + wh]], '#d89a5a').poly([[wx + ww, wy], [wx + 46, wy + 24], [wx + 46, wy + 60], [wx + ww, wy + wh]], '#c4624a');
  p.rect(wx + 28, wy + 30, 18, 28, '#e8b878').poly([[wx + 26, wy + 30], [wx + 37, wy + 22], [wx + 48, wy + 30]], '#a84e38');
  p.poly([[wx + 28, wy + 58], [wx + 46, wy + 58], [wx + ww, wy + wh], [wx, wy + wh]], '#3f8f98');
  for (let k = 0; k < 6; k++) p.rect(wx + 30 - k * 3, wy + 61 + k * 4, 9 + k * 3, 1, '#9adce0').rect(wx + 42 + (k % 3) * 3, wy + 63 + k * 3, 6, 1, '#6cbcc4');
  for (const [a, b] of [[5, 16], [15, 25], [5, 40], [15, 42], [62, 18], [53, 27], [62, 42], [53, 44]]) p.rect(wx + a, wy + b, 5, 9, '#5a4450').rect(wx + a - 1, wy + b + 9, 7, 2, '#4a9a58');
  p.rect(wx + 33, wy + 36, 3, 5, '#5a4450').rect(wx + 39, wy + 36, 3, 5, '#5a4450');
  // le antine aperte
  p.rect(wx - 14, wy, 9, wh, '#7a4a30').rect(wx + ww + 5, wy, 9, wh, '#7a4a30').rect(wx - 12, wy + 4, 5, wh - 8, '#94603e').rect(wx + ww + 7, wy + 4, 5, wh - 8, '#94603e');
}

// Cattedrale di San Pietro: il campanile con la guglia e la facciata barocca di mattoni e pietra (W = 206).
function sanPietro(p, x, h) {
  const [brick, light, dark] = ['#b8604a', '#d08468', '#944634'];
  // campanile
  const ct = h - 322;
  p.rect(x, ct, 38, 322, brick).rect(x, ct, 4, 322, light).rect(x + 32, ct, 6, 322, dark);
  brickRows(p, x, ct + 8, h - 10, 38, dark);
  p.poly([[x + 3, ct - 4], [x + 19, ct - 58], [x + 35, ct - 4]], '#8a5a4a').poly([[x + 3, ct - 4], [x + 19, ct - 58], [x + 15, ct - 4]], '#a8705c');
  p.rect(x + 18, ct - 70, 2, 13, '#d8b84a').rect(x + 15, ct - 66, 8, 2, '#d8b84a');
  for (const y of [0, 64, 128, 206]) p.rect(x - 2, ct + y - 4, 42, 4, STONE).rect(x - 2, ct + y, 42, 1, dark);
  for (const y of [14, 78]) for (const k of [11, 27]) arch(p, x + k, ct + y, 9, ct + y + 36, '#4a2a28');
  arch(p, x + 19, ct + 146, 9, ct + 172, '#4a2a28');
  // facciata: ordine basso largo, ordine alto stretto col timpano
  const fx = x + 44;
  const W = 162;
  const low = h - 124;
  const high = h - 212;
  p.rect(fx + 32, high, W - 64, 90, brick).rect(fx, low, W, 124, brick);
  brickRows(p, fx + 32, high + 6, low, W - 64, dark);
  brickRows(p, fx, low + 14, h - 6, W, dark);
  // volute ai lati dell'ordine alto
  p.poly([[fx + 32, low], [fx + 32, high + 40], [fx + 6, low]], STONE).poly([[fx + W - 32, low], [fx + W - 32, high + 40], [fx + W - 6, low]], STONE);
  p.poly([[fx + 26, high], [fx + W / 2, high - 32], [fx + W - 26, high]], STONE).poly([[fx + 38, high - 3], [fx + W / 2, high - 25], [fx + W - 38, high - 3]], light);
  p.disc(fx + W / 2, high - 10, 5, '#f6e8cc').rect(fx + W / 2 - 1, high - 46, 2, 14, '#d8b84a').rect(fx + W / 2 - 4, high - 42, 8, 2, '#d8b84a');
  p.rect(fx + 28, high, W - 56, 5, '#f6e8cc').rect(fx - 3, low - 3, W + 6, 8, '#f6e8cc').rect(fx - 3, low + 5, W + 6, 1, dark);
  for (const k of [34, 54, W - 61, W - 41]) p.rect(fx + k, high + 5, 7, low - high - 8, STONE).rect(fx + k + 5, high + 5, 2, low - high - 8, '#c8b090');
  for (const k of [2, 34, 52, W - 59, W - 41, W - 9]) p.rect(fx + k, low + 6, 7, 118, STONE).rect(fx + k + 5, low + 6, 2, 118, '#c8b090').rect(fx + k - 1, h - 8, 9, 8, '#c8b090');
  // finestrone, nicchie e portali
  arch(p, fx + W / 2, high + 16, 29, low - 12, STONE);
  arch(p, fx + W / 2, high + 20, 21, low - 14, '#4a3a50');
  p.rect(fx + W / 2, high + 20, 1, low - high - 34, '#c8b090').rect(fx + W / 2 - 10, high + 44, 21, 1, '#c8b090');
  for (const [cx, w, tall] of [[W / 2, 27, 74], [21, 17, 52], [W - 21, 17, 52]]) {
    const y = h - tall;
    p.poly([[fx + cx - w / 2 - 5, y], [fx + cx, y - 13], [fx + cx + w / 2 + 6, y]], '#f6e8cc').rect(fx + cx - w / 2 - 3, y, w + 6, tall, '#f6e8cc');
    p.rect(fx + cx - w / 2 + 1, y + 5, w - 2, tall - 5, '#5a3a2a').rect(fx + cx, y + 5, 1, tall, '#3a2420');
  }
  p.rect(fx - 4, h - 4, W + 8, 4, '#e8dccc');
}

// Palazzo del Podestà, in Piazza Maggiore: il portico coi bugnati, i finestroni e la torre dell'Arengo (W = 190).
function podesta(p, x, h) {
  const W = 190;
  const top = h - 164;
  const [stone, dark] = ['#dcae7e', '#b4845a'];
  // torre dell'Arengo, con la campana
  const tx = x + 78;
  p.rect(tx, top - 104, 34, 110, '#b8604a').rect(tx, top - 104, 4, 110, '#d08468').rect(tx + 28, top - 104, 6, 110, '#944634');
  brickRows(p, tx, top - 60, top, 34, '#944634');
  arch(p, tx + 17, top - 96, 19, top - 64, '#5a2e28');
  p.rect(tx + 13, top - 86, 8, 9, '#c8a03a').rect(tx + 11, top - 78, 12, 2, '#e0bc5a').rect(tx - 3, top - 62, 40, 3, STONE).rect(tx - 3, top - 107, 40, 4, STONE);
  p.poly([[tx - 2, top - 107], [tx + 17, top - 124], [tx + 36, top - 107]], '#a04e38');
  p.rect(x, top, W, 164, stone).rect(x + W - 5, top, 5, 164, dark).rect(x - 3, top - 5, W + 6, 6, '#f6e8cc').rect(x - 3, top + 1, W + 6, 1, dark);
  // ordine alto: finestroni ad arco tra le lesene, balaustra
  for (let c = 0; c < 6; c++) {
    const cx = x + 17 + c * 31;
    arch(p, cx, top + 24, 19, h - 92, '#f6e8cc');
    arch(p, cx, top + 27, 13, h - 92, '#5a4048');
    p.rect(cx, top + 27, 1, 44, '#f6e8cc').disc(cx, top + 14, 3, '#5a4048');
  }
  for (let c = 0; c <= 6; c++) p.rect(x + Math.min(W - 5, c * 31), top + 6, 4, 66, '#f0cca0');
  p.rect(x - 2, h - 92, W + 4, 4, '#f6e8cc').rect(x - 2, h - 82, W + 4, 3, '#f6e8cc');
  for (let k = 2; k < W; k += 5) p.rect(x + k, h - 88, 2, 6, '#f6e8cc');
  // portico: archi larghi e pilastri a bugne
  for (let c = 0; c < 6; c++) {
    const cx = x + 17 + c * 31;
    arch(p, cx, h - 74, 27, h, '#f0cca0');
    arch(p, cx, h - 71, 21, h, HOLE);
    p.rect(cx - 6, h - 34, 13, 32, c % 2 ? '#ffd88a' : '#8a5a48').rect(cx - 1, h - 60, 3, 4, '#ffe9a8');
  }
  for (let c = 0; c <= 6; c++) {
    const cx = x + Math.min(W - 9, Math.max(0, c * 31 - 3));
    p.rect(cx, h - 58, 9, 58, '#e8c090');
    for (let y = h - 56; y < h; y += 7) p.rect(cx + 1, y, 3, 4, '#fbe4c0').rect(cx + 5, y + 3, 3, 4, dark);
  }
  // targa della piazza
  const text = 'PIAZZA MAGGIORE';
  const tw = textWidth(text);
  p.rect(x + 95 - tw / 2 - 4, top + 5, tw + 8, 10, '#8a7060').rect(x + 95 - tw / 2 - 3, top + 6, tw + 6, 8, '#fff6e4');
  pixelText(p, x + 95 - Math.round(tw / 2), top + 7, text, '#5a3430');
}

// Palazzo d'Accursio, il Comune: mattoni e merli, la torre dell'orologio, il portale col papa di bronzo (W = 214).
function accursio(p, x, h) {
  const W = 214;
  const top = h - 158;
  const [brick, light, dark] = ['#b4583e', '#cc7a5c', '#904230'];
  p.rect(x, top, W, 158, brick).rect(x + W - 5, top, 5, 158, dark);
  merlons(p, x + 2, top, W - 4, brick, 13);
  brickRows(p, x, top + 10, h - 4, W, dark);
  p.rect(x, top + 6, W, 2, STONE);
  // torre dell'orologio
  const tw = 56;
  const tt = h - 256;
  p.rect(x + 14, tt, tw, 256, light).rect(x + 14 + tw - 6, tt, 6, 256, brick).rect(x + 14, tt, 3, 256, '#e09a7c');
  p.rect(x + 11, tt - 4, tw + 6, 5, '#f6e8cc').rect(x + 11, tt + 70, tw + 6, 4, '#f6e8cc').rect(x + 30, tt - 26, 24, 22, light).rect(x + 28, tt - 28, 28, 3, '#f6e8cc');
  arch(p, x + 42, tt - 22, 11, tt - 4, '#4a2a28');
  p.ellipse(x + 42, tt - 31, 11, 7, '#8a9a94').rect(x + 41, tt - 48, 2, 12, '#5a6a64').disc(x + 42, tt - 48, 2, '#d8b84a');
  // l'orologio
  const [cx, cy] = [x + 41, tt + 34];
  p.disc(cx, cy, 25, '#e8d8b8').disc(cx, cy, 23, '#3a4a6a').disc(cx, cy, 20, '#fffaf0');
  for (let k = 0; k < 12; k++) p.rect(Math.round(cx + Math.sin((k * Math.PI) / 6) * 17) - 1, Math.round(cy - Math.cos((k * Math.PI) / 6) * 17) - 1, 2, 2, '#3a4a6a');
  p.line(cx, cy, cx + 9, cy - 8, '#2a2a38').line(cx, cy + 1, cx + 9, cy - 7, '#2a2a38').line(cx, cy, cx - 5, cy - 14, '#2a2a38').disc(cx, cy, 2, '#c83a3a');
  // finestroni gotici
  for (const wx of [92, 176, 200]) {
    arch(p, x + wx, top + 24, 17, top + 64, STONE);
    arch(p, x + wx, top + 27, 11, top + 64, '#4a3440');
    p.rect(x + wx, top + 27, 1, 37, STONE).rect(x + wx - 9, top + 64, 19, 3, STONE);
  }
  // portale di pietra con la statua
  const px = x + 136;
  p.rect(px - 27, h - 80, 55, 80, '#e8d4b4').rect(px - 31, h - 84, 63, 5, '#fff2dc').rect(px - 23, h - 76, 5, 76, '#fff2dc').rect(px + 19, h - 76, 5, 76, '#fff2dc');
  arch(p, px, h - 62, 31, h, '#4a2c26');
  p.rect(px - 20, h - 136, 41, 52, '#e8d4b4').poly([[px - 24, h - 136], [px, h - 150], [px + 25, h - 136]], '#fff2dc');
  arch(p, px, h - 130, 25, h - 86, '#8a5a48');
  p.poly([[px - 9, h - 86], [px - 5, h - 110], [px + 5, h - 110], [px + 9, h - 86]], '#4a6a5c').disc(px, h - 114, 4, '#4a6a5c').poly([[px - 4, h - 117], [px, h - 126], [px + 4, h - 117]], '#6a8a7a').line(px + 5, h - 107, px + 10, h - 114, '#4a6a5c');
  // finestre basse
  for (const wx of [24, 48, 88, 174, 196]) p.rect(x + wx - 1, h - 62, 14, 24, STONE).rect(x + wx + 1, h - 60, 10, 20, '#4a3440').rect(x + wx + 5, h - 60, 1, 20, '#8a7a70').rect(x + wx + 1, h - 51, 10, 1, '#8a7a70');
  // bandiere sopra il portale
  for (const [bx, cols] of [[-34, ['#2f9a4a', '#f4f4f4', '#d83a3a']], [26, ['#d83a3a', '#f4f4f4', '#d83a3a']]]) {
    cols.forEach((c, k) => p.rect(px + bx + k * 4, h - 106, 4, 13, c));
    p.rect(px + bx - 1, h - 107, 1, 22, '#4a3a38');
  }
}

// Le Due Torri: gli Asinelli, altissima, e la Garisenda, bassa e storta, davanti ai palazzi (W = 152).
function dueTorri(p, x, h, rng) {
  porticoHouse(p, x, h, 4, rng, 150);
  p.rect(x + 136, h - 96, 16, 96, '#c85a42');
  // Garisenda: massiccia, senza merli, pende da una parte
  brickTower(p, x + 86, h - 208, h, 36, 18);
  p.rect(x + 82, h - 20, 44, 20, '#cdbca0').rect(x + 82, h - 20, 44, 2, '#e8dcc4');
  // Asinelli, con la rocchetta merlata alla base
  brickTower(p, x + 30, Math.max(34, h - 452), h, 29, 0);
  p.rect(x + 20, h - 46, 50, 46, '#c47656').rect(x + 20, h - 46, 50, 2, '#e09a78');
  merlons(p, x + 20, h - 46, 50, '#c47656', 10);
  for (const k of [32, 45, 58]) arch(p, x + k, h - 34, 9, h, HOLE);
}

// Santo Stefano, le "Sette Chiese": il Crocifisso, il Santo Sepolcro e i Santi Vitale e Agricola (W = 262).
function setteChiese(p, x, h) {
  const [brick, light, dark] = ['#b8664a', '#d08a68', '#924a34'];
  const gable = (gx, w, wallH, peak) => {
    p.rect(x + gx, h - wallH, w, wallH, brick).poly([[x + gx, h - wallH], [x + gx + w / 2, h - peak], [x + gx + w, h - wallH]], brick);
    brickRows(p, x + gx, h - wallH, h - 4, w, dark);
    for (const s of [0, 1, 2]) {
      p.line(x + gx - 3, h - wallH + s, x + gx + w / 2, h - peak - 3 + s, s ? '#a04e38' : '#c87058');
      p.line(x + gx + w + 2, h - wallH + s, x + gx + w / 2, h - peak - 3 + s, s ? '#a04e38' : '#c87058');
    }
  };
  // campanile dietro
  p.rect(x + 104, h - 214, 24, 214, light).rect(x + 122, h - 214, 6, 214, brick).poly([[x + 101, h - 214], [x + 116, h - 232], [x + 131, h - 214]], '#a04e38').rect(x + 102, h - 172, 28, 2, STONE);
  for (const k of [111, 121]) arch(p, x + k, h - 206, 7, h - 180, '#4a2a28');
  // Santo Sepolcro: a pianta rotonda, tetto a ombrello con la lanterna
  p.rect(x + 100, h - 104, 74, 104, light).rect(x + 160, h - 104, 14, 104, brick).rect(x + 100, h - 104, 12, 104, '#e0a07e');
  p.poly([[x + 95, h - 103], [x + 137, h - 134], [x + 179, h - 103]], '#a85a40');
  for (const k of [108, 122, 137, 152, 166]) p.line(x + 137, h - 134, x + k, h - 104, '#8a4430');
  p.rect(x + 131, h - 146, 13, 14, light).poly([[x + 129, h - 146], [x + 137, h - 156], [x + 146, h - 146]], '#a85a40').rect(x + 137, h - 142, 2, 7, '#4a2a28');
  for (let k = 0; k < 74; k += 8) for (const y of [98, 90]) p.rect(x + 100 + k + (y === 90 ? 4 : 0), h - y, 4, 4, '#f6e8cc');
  p.rect(x + 100, h - 82, 74, 2, STONE);
  for (const k of [111, 137, 163]) { arch(p, x + k, h - 74, 13, h - 34, '#f6e8cc'); arch(p, x + k, h - 71, 7, h - 36, '#4a2a28'); }
  arch(p, x + 137, h - 30, 17, h, '#4a2c26');
  // il Crocifisso, la più alta
  gable(0, 98, 116, 172);
  for (const k of [2, 90]) p.rect(x + k, h - 114, 6, 114, light);
  p.disc(x + 49, h - 128, 11, '#f6e8cc').disc(x + 49, h - 128, 8, '#4a3a50').rect(x + 49, h - 136, 1, 17, '#f6e8cc').rect(x + 41, h - 128, 17, 1, '#f6e8cc');
  p.rect(x + 48, h - 190, 2, 16, '#d8b84a').rect(x + 45, h - 186, 8, 2, '#d8b84a');
  for (const k of [22, 76]) { arch(p, x + k, h - 100, 13, h - 60, '#f6e8cc'); arch(p, x + k, h - 97, 7, h - 62, '#4a3a50'); }
  arch(p, x + 49, h - 62, 31, h, '#f6e8cc');
  arch(p, x + 49, h - 57, 23, h, '#5a3a2a');
  p.rect(x + 49, h - 46, 1, 46, '#3a2420').rect(x + 72, h - 48, 18, 12, '#f6e8cc').rect(x + 70, h - 50, 22, 3, '#fff6e4').rect(x + 79, h - 36, 4, 8, '#c8b090'); // il pulpito
  // Santi Vitale e Agricola, romanica
  gable(176, 86, 84, 124);
  for (const k of [178, 202, 230, 254]) p.rect(x + k, h - 86, 6, 86, light);
  arch(p, x + 219, h - 96, 9, h - 74, '#4a2a28');
  arch(p, x + 219, h - 50, 23, h, '#f6e8cc');
  arch(p, x + 219, h - 46, 17, h, '#5a3a2a');
  for (const k of [193, 246]) arch(p, x + k, h - 62, 7, h - 34, '#4a2a28');
  p.rect(x - 4, h - 3, 270, 3, '#e8dccc');
}

// Il Quadrilatero: davanti al portico le tende del mercato, coi salumi appesi e le cassette (3 campate).
function mercato(p, x, h, rng) {
  porticoHouse(p, x, h, 3, rng, 212);
  for (const [k, a] of [[2, '#c83a3a'], [52, '#3a8a5a']]) {
    for (let s = 0; s < 46; s += 6) p.poly([[x + k + s, h - 60], [x + k + s + 6, h - 60], [x + k + s + 7, h - 46], [x + k + s, h - 46]], (s / 6) % 2 ? '#fff2dc' : a);
    for (let s = 5; s < 44; s += 9) p.rect(x + k + s, h - 46, 1, 4, '#5a3a30').rect(x + k + s - 2, h - 42, 5, s % 2 ? 11 : 8, s % 2 ? '#e88a94' : '#9a3a34').px(x + k + s - 1, h - 39, '#fff0ec');
    p.rect(x + k + 1, h - 20, 44, 4, '#c89a64').rect(x + k + 3, h - 16, 40, 16, '#8a5a38');
    for (let s = 3; s < 42; s += 6) p.disc(x + k + s + 2, h - 22, 3, rng.pick(['#e84a3a', '#ff9a2c', '#7ab84a', '#f2cf4a']));
  }
}

// Tavolini dell'osteria sotto l'ombrellone (W = 70).
function osteria(p, x, h) {
  p.rect(x + 34, h - 62, 2, 62, '#6a5448').poly([[x, h - 56], [x + 35, h - 74], [x + 70, h - 56]], '#b83a3a').rect(x, h - 56, 70, 3, '#fff2dc');
  for (const k of [12, 42]) p.rect(x + k, h - 24, 18, 3, '#c89a64').rect(x + k + 8, h - 22, 2, 22, '#6a5448');
  p.rect(x + 17, h - 32, 4, 8, '#8a1e4a').rect(x + 48, h - 29, 4, 5, '#fff2dc');
}

const TRAM_W = 564;
const TRAM_H = 92;

// Il tram di Bologna: carrozze rosse coi vetri neri, tetto e muso color oro. È simmetrico, con un muso per parte
// (richiesta dell'autore): si disegna la metà destra e la sinistra è la stessa allo specchio, scritte escluse.
function drawTram(p) {
  const [red, redDark, gold, goldLight, goldDark, black] = ['#d3303c', '#a01e2c', '#c99a45', '#e9c578', '#94692a', '#1b1c26'];
  const cars = [[174, 82], [260, 188]];
  const MID = TRAM_W / 2;
  p.at(MID - 172); // la metà del tram è alla colonna 172 di questi disegni
  // carrelli e ruote
  for (const x of [194, 282, 374]) {
    p.rect(x, 74, 44, 10, '#3a3d48').rect(x + 3, 72, 38, 5, '#6a6e7c').rect(x + 16, 77, 12, 6, '#8a8e9c');
    for (const k of [8, 36]) p.disc(x + k, 84, 6, '#2a2c36').disc(x + k, 84, 3, '#8a8e9c');
  }
  // soffietti tra una carrozza e l'altra
  for (const x of [169, 255]) p.rect(x, 14, 6, 62, '#2a2c36').rect(x + 2, 14, 1, 62, '#8a8e9c');
  for (const [x, w] of cars) {
    const last = w > 100;
    p.rect(x, 12, last ? w - 46 : w, 64, red);
    p.rect(x + 1, 5, last ? w - 48 : w - 2, 13, gold).rect(x + 2, 4, last ? w - 50 : w - 4, 2, goldLight).rect(x, 17, last ? w - 46 : w, 1, goldDark);
    p.rect(x, 72, last ? w - 46 : w, 4, redDark);
    // vetri e porte
    const glass = last ? 104 : w - 8;
    p.rect(x + 4, 27, glass, 27, black);
    for (let k = 8; k < glass - 12; k += 26) p.poly([[x + k + 8, 28], [x + k + 14, 28], [x + k + 6, 53], [x + k, 53]], '#343a50');
    for (let k = 12; k < glass - 8; k += 17) if (k % 3) p.disc(x + k, 46, 4, '#4a4456').rect(x + k - 5, 49, 11, 5, '#3c3848');
    const dx = x + (last ? 14 : 48);
    p.rect(dx, 25, 24, 48, black).rect(dx + 11, 25, 2, 48, '#4a4e60').rect(dx + 7, 48, 3, 9, '#f2cf4a').rect(dx + 14, 48, 3, 9, '#f2cf4a').rect(dx, 73, 24, 2, '#5fd08a').rect(dx + 2, 27, 3, 36, '#343a50').rect(dx + 16, 27, 3, 36, '#343a50');
  }
  // l'oro che dal muso scende in diagonale sulla fiancata rossa
  p.poly([[352, 76], [382, 50], [382, 18], [392, 5], [406, 5], [432, 56], [444, 64], [444, 76]], gold).poly([[366, 76], [392, 58], [430, 58], [444, 66], [444, 76]], '#d9ac58');
  p.poly([[384, 5], [406, 5], [410, 12], [384, 12]], goldLight).line(382, 20, 382, 50, goldDark).rect(352, 74, 92, 2, goldDark);
  // finestrino laterale e parabrezza inclinato
  p.poly([[388, 54], [391, 22], [398, 20], [414, 54]], goldDark).poly([[390, 52], [393, 24], [397, 23], [411, 52]], black).poly([[393, 46], [395, 27], [398, 27], [402, 46]], '#6fa0d0');
  p.poly([[402, 7], [411, 7], [438, 57], [421, 57]], black).poly([[409, 12], [412, 12], [430, 48], [425, 48]], '#4a6a94');
  // mascherina nera coi fari a LED e luce arancione
  p.poly([[421, 57], [438, 57], [447, 66], [446, 74], [430, 74]], black).rect(430, 60, 10, 2, '#ffffff').line(433, 68, 445, 70, '#ff4a4a').rect(378, 64, 4, 3, '#ff9a2c');
  // l'altra metà, allo specchio
  p.at(0);
  p.ctx.clearRect(0, 0, MID, TRAM_H);
  p.ctx.save();
  p.ctx.scale(-1, 1);
  p.ctx.drawImage(p.canvas, MID, 0, MID, TRAM_H, -MID, 0, MID, TRAM_H);
  p.ctx.restore();
  // scritte, dritte da tutte e due le parti (x = distanza dal centro)
  for (const [text, x, y] of [['TPER', 152, 20], ['BOLOGNA', 132, 60]]) {
    pixelText(p, MID + x, y, text, '#ffffff');
    pixelText(p, MID - x - textWidth(text), y, text, '#ffffff');
  }
}

export const bologna = {
  sky(p, w, h, rng) {
    skyGradient(p, w, h, [[0, '#4f8fd6'], [0.4, '#8fc0ea'], [0.75, '#f6dcb4'], [1, '#f8b880']]);
    const sx = Math.round(w * 0.2);
    const sy = Math.round(h * 0.34);
    halo(p, sx, sy, 15, '255,236,190');
    p.circle(sx, sy, 15, '#fff0c4').circle(sx, sy, 11, '#fff9e4');
    cloud(p, Math.round(w * 0.6), Math.round(h * 0.2), 2, '#fff4ea', '#f6d4c0');
    cloud(p, Math.round(w * 0.12), Math.round(h * 0.24), 1, '#fff4ea', '#f6d4c0');
    // rondoni
    for (let k = 0; k < 9; k++) {
      const [x, y] = [rng.int(10, w - 10), rng.int(Math.round(h * 0.2), Math.round(h * 0.5))];
      p.line(x - 4, y - 2, x, y, '#3a3450').line(x, y, x + 4, y - 2, '#3a3450');
    }
  },
  layers: [
    // colline lontane (San Luca sta nello scenario dei Colli)
    { factor: 0.07, TW: 900, height: 0.5, draw(p, TW, h, rng) {
      const hs = periodic(TW, rng, [[1, 14], [2, 18], [5, 6]]).map((v) => v + h * 0.7);
      ridge(p, hs, h, h, '#a9bfa0', '#9ab292');
    } },
    // una distesa di tetti rossi
    { factor: 0.2, TW: 860, height: 0.52, draw(p, TW, h, rng) {
      for (let row = 0; row < 3; row++) {
        const base = Math.round(h * (0.24 + row * 0.16));
        for (let x = rng.int(-20, 0); x < TW; x += rng.int(34, 58)) {
          const w = rng.int(40, 66);
          const y = base - rng.int(0, 16);
          if (x + w > TW) break;
          p.rect(Math.max(0, x), y, w + Math.min(0, x), h - y, rng.pick(['#e2b490', '#dca584', '#e8c09c']));
          p.poly([[x - 3, y], [x + 8, y - 11], [x + w - 8, y - 11], [x + w + 3, y]], row % 2 ? '#c47a62' : '#cc866c');
          for (let k = x + 4; k < x + w - 2; k += 5) p.rect(k, y - 8, 1, 8, '#b66c56');
          for (let wx = x + 7; wx < x + w - 8; wx += 12) p.rect(wx, y + 8, 5, 8, '#9a7064');
          if (rng.chance(0.4)) p.rect(x + 14, y - 19, 6, 10, '#bc806a').rect(x + 13, y - 20, 8, 2, '#a46a56');
        }
      }
    } },
    // la passeggiata: da Via Indipendenza a Piazza Maggiore, alle Due Torri e a Santo Stefano, ogni cosa una volta
    { factor: 0.42, TW: 3400, height: 0.84, draw(p, TW, h, rng) {
      const petronio = Math.min(h, 325);
      let x = 0;
      const house = (cols, tall) => { porticoHouse(p, x, h, cols, rng, tall); x += cols * 34 + 4; };
      const place = (w, draw) => { draw(p, x, h, rng); x += w + 4; };
      house(4, 184);
      place(230, viaIndipendenza);
      house(3, 212);
      bike(p, x - 92, h);
      place(104, finestrella);
      house(2, 184);
      place(206, sanPietro);
      house(3, 212);
      place(190, podesta);
      place(214, accursio);
      nettuno(p, x - 214, h);
      x += 4;
      p.at(0, h - petronio);
      sanPetronio(p, x, petronio);
      p.at(0, 0);
      x += 178;
      place(102, mercato);
      place(152, dueTorri);
      house(3, 212);
      osteria(p, x - 90, h);
      place(262, setteChiese);
      while (TW - x >= 72) house(Math.min(4, Math.floor((TW - x - 2) / 34)), rng.pick([240, 212, 184]));
    } },
    { factor: 0.7, TW: 720, height: 0.2, draw(p, TW, h) {
      for (const lx of [40, 330, 590]) {
        // lampione a tre luci
        p.rect(lx, h - 92, 3, 92, '#4a5a54').rect(lx - 3, h - 8, 9, 8, '#4a5a54').rect(lx - 13, h - 84, 29, 2, '#4a5a54');
        for (const [dx, dy] of [[-15, -92], [12, -92], [-1, -98]]) p.rect(lx + dx, h + dy, 6, 9, '#ffeeb8').rect(lx + dx - 1, h + dy - 2, 8, 2, '#4a5a54');
      }
    } },
  ],
  // il tram parte quando la telecamera arriva ad at (tra San Pietro e Piazza Maggiore) e attraversa lo schermo
  // una volta, da sinistra a destra, davanti ai palazzi (speed = pixel al secondo sullo schermo)
  once: [{ name: 'tram', over: 2, at: 1700, speed: 250, w: TRAM_W, h: TRAM_H, draw: drawTram }],
  ground(p, D) {
    // lastre di pietra del portico, poi sampietrini
    p.rect(0, 0, 64, D, '#8a6a58');
    p.rect(0, 0, 64, 2, '#f6e8cc').rect(0, 2, 64, 9, '#d8c4a4').rect(0, 11, 64, 2, '#a08868');
    for (const x of [0, 32]) p.rect(x, 2, 1, 9, '#b8a282').poly([[x + 12, 6.5], [x + 17, 3], [x + 22, 6.5], [x + 17, 10]], '#b4553a');
    const rng = makeRng(17);
    for (let y = 13, row = 0; y < D; y += 8, row++) {
      for (let x = row % 2 ? -4 : 0; x < 64; x += 8) {
        const c = row % 2 && x < 0 ? '#9a7a66' : rng.pick(['#9a7a66', '#a68672', '#907060']);
        p.rect(x + 1, y + 1, 6, 6, c).rect(x + 1, y + 1, 5, 1, '#b89a84');
        if (x < 0) p.rect(61, y + 1, 3, 6, c).rect(61, y + 1, 3, 1, '#b89a84');
      }
    }
    for (let y = 80; y < D; y += 6) p.dither(0, y, 64, 1, '#6a4e40', y);
  },
  platform(p) {
    // balcone di pietra coi gerani
    p.rect(0, 4, 32, 5, '#e8d8b8').rect(0, 4, 32, 1, '#fff4dc').rect(0, 9, 32, 2, '#b8a282').rect(3, 11, 4, 2, '#b8a282').rect(25, 11, 4, 2, '#b8a282');
    for (let x = 0; x < 32; x += 4) p.rect(x, 1, 4, 3, x % 8 ? '#3f8a4a' : '#4aa058').rect(x + 1, x % 8 ? 0 : 1, 2, 2, x % 8 ? '#ff5a6a' : '#ff8aa0');
  },
  loop: ['#c4623c', '#f0dcb0', '#8a3c22'],
};

// ---- Colli bolognesi

const COLLE = 560; // dove sta San Luca nel suo strato

// Il santuario della Madonna di San Luca: corpo rosso, tamburo, cupola e le due tribune curve (base in y).
function sanLuca(p, x, y) {
  const [wall, light, dark, trim] = ['#d8785a', '#eca084', '#b0583e', '#f6e0c4'];
  // corpo ellittico
  p.rect(x - 52, y - 40, 104, 48, wall).ellipse(x, y - 40, 52, 11, '#c8a08c').ellipse(x, y - 41, 46, 8, '#b48a78').rect(x - 52, y - 38, 104, 4, trim).rect(x + 38, y - 34, 14, 42, dark).rect(x - 52, y - 34, 12, 42, light);
  for (const k of [-40, -24, 24, 40]) { arch(p, x + k, y - 28, 9, y - 8, trim); arch(p, x + k, y - 26, 5, y - 9, '#6a3a38'); }
  // tamburo con le finestre, cupola e lanterna
  p.rect(x - 27, y - 70, 55, 30, light).rect(x + 16, y - 70, 12, 30, wall).rect(x - 30, y - 73, 61, 4, trim).rect(x - 30, y - 44, 61, 3, trim);
  for (const k of [-18, 0, 18]) { arch(p, x + k, y - 65, 9, y - 47, trim); arch(p, x + k, y - 63, 5, y - 47, '#6a3a38'); }
  for (let k = 0; k <= 24; k++) {
    const half = Math.round(27 * Math.sqrt(1 - (k / 25) ** 2));
    p.rect(x - half, y - 74 - k, half * 2 + 1, 1, '#8f9a98').rect(x - half, y - 74 - k, Math.round(half * 0.7), 1, '#b4c0bc').rect(x + Math.round(half * 0.55), y - 74 - k, Math.round(half * 0.45), 1, '#707c7c');
  }
  p.rect(x - 4, y - 110, 9, 13, trim).rect(x - 1, y - 107, 3, 8, '#6a3a38').ellipse(x, y - 111, 6, 3, '#8f9a98').rect(x, y - 124, 1, 11, '#d8b84a').rect(x - 3, y - 121, 7, 1, '#d8b84a');
  // campanile
  p.rect(x + 31, y - 78, 13, 42, wall).rect(x + 40, y - 78, 4, 42, dark).rect(x + 29, y - 80, 17, 3, trim).poly([[x + 30, y - 80], [x + 37, y - 92], [x + 45, y - 80]], '#8f9a98').rect(x + 35, y - 72, 5, 9, '#6a3a38');
  // pronao e le tribune ai lati, a portico
  p.rect(x - 17, y - 34, 35, 42, trim).poly([[x - 20, y - 34], [x, y - 45], [x + 21, y - 34]], trim).poly([[x - 12, y - 35], [x, y - 42], [x + 13, y - 35]], light);
  arch(p, x, y - 27, 13, y + 8, '#5a3430');
  for (const s of [-1, 1]) {
    for (let k = 0; k < 6; k++) {
      const ax = x + s * (22 + k * 9);
      p.rect(ax - 5, y - 14 + k, 10, 24 - k, light).rect(ax - 5, y - 16 + k, 10, 2, trim);
      arch(p, ax, y - 9 + k, 7, y + 9, '#6a3a38');
    }
  }
}

// Cipresso.
function cypress(p, x, y, tall, dark = '#2f5a3a', light = '#47794c') {
  for (let k = 0; k < tall; k++) {
    const half = Math.round(Math.min(1, (k / tall) * 2.2) * tall * 0.13 * (k > tall * 0.85 ? 0.8 : 1));
    p.rect(x - half, y - tall + k, half * 2 + 1, 1, dark).rect(x - half, y - tall + k, Math.max(1, half), 1, light);
  }
  p.rect(x, y - 1, 1, 3, '#5a3a24');
}

// Casa colonica coi coppi.
function farmhouse(p, x, y, wall) {
  p.rect(x, y - 34, 58, 36, wall).rect(x + 52, y - 34, 6, 36, '#a8623e').poly([[x - 4, y - 33], [x + 10, y - 48], [x + 48, y - 48], [x + 62, y - 33]], '#b45a40').rect(x - 4, y - 34, 66, 2, '#8a4430');
  for (let k = x + 8; k < x + 52; k += 6) p.rect(k, y - 45, 1, 11, '#98482f');
  for (const wx of [8, 24, 40]) p.rect(x + wx, y - 27, 7, 9, '#5a4450').rect(x + wx - 3, y - 27, 3, 9, '#4a7a5a').rect(x + wx + 7, y - 27, 3, 9, '#4a7a5a');
  arch(p, x + 29, y - 14, 13, y + 2, HOLE);
  p.rect(x + 42, y - 56, 6, 10, '#c4704e').rect(x + 41, y - 57, 8, 2, '#8a4430');
}

// La Vespa parcheggiata sul ciglio.
function vespa(p, x, h) {
  const [body, light, dark] = ['#8fc4b4', '#bfe4d6', '#5f9484'];
  p.disc(x + 8, h - 7, 6, '#3a3d48').disc(x + 8, h - 7, 3, '#b8bcc8').disc(x + 45, h - 7, 6, '#3a3d48').disc(x + 45, h - 7, 3, '#b8bcc8');
  p.poly([[x, h - 9], [x + 2, h - 22], [x + 12, h - 29], [x + 27, h - 28], [x + 30, h - 9]], body).poly([[x + 4, h - 20], [x + 13, h - 27], [x + 20, h - 27], [x + 8, h - 18]], light).rect(x + 28, h - 11, 14, 4, dark);
  p.poly([[x + 38, h - 9], [x + 41, h - 36], [x + 45, h - 36], [x + 47, h - 12]], body).rect(x + 41, h - 36, 2, 24, light).poly([[x + 38, h - 10], [x + 45, h - 18], [x + 53, h - 9]], body);
  p.rect(x + 38, h - 42, 9, 6, body).disc(x + 47, h - 39, 3, '#fff3c0').rect(x + 34, h - 43, 7, 2, '#3a3d48').rect(x + 8, h - 33, 21, 4, '#7a4a34').rect(x, h - 18, 3, 3, '#d85a4a');
}

export const colli = {
  sky(p, w, h, rng) {
    skyGradient(p, w, h, [[0, '#3f8ee0'], [0.5, '#86c2f0'], [0.85, '#d4ecf6'], [1, '#fff0cc']]);
    const [sx, sy] = [Math.round(w * 0.82), Math.round(h * 0.2)];
    halo(p, sx, sy, 16, '255,246,200');
    p.circle(sx, sy, 16, '#fff4c8').circle(sx, sy, 12, '#fffbe6');
    for (const [x, y, s] of [[0.06, 0.2, 2], [0.5, 0.32, 1], [0.3, 0.42, 1]]) cloud(p, Math.round(w * x), Math.round(h * y), s);
    for (let k = 0; k < 5; k++) {
      const [x, y] = [rng.int(10, w - 10), rng.int(Math.round(h * 0.3), Math.round(h * 0.5))];
      p.line(x - 4, y - 2, x, y, '#4a5a7a').line(x, y, x + 4, y - 2, '#4a5a7a');
    }
  },
  layers: [
    // l'Appennino azzurro in fondo
    { factor: 0.05, TW: 900, height: 0.5, draw(p, TW, h, rng) {
      const back = periodic(TW, rng, [[2, 20], [3, 14], [7, 5]]).map((v) => v + h * 0.72);
      ridge(p, back, h, h, '#a4c2dc', '#98b8d4');
      const front = periodic(TW, rng, [[1, 12], [4, 14], [6, 6]]).map((v) => v + h * 0.54);
      ridge(p, front, h, h, '#8fb8b0', '#84aca4');
    } },
    // il Colle della Guardia con San Luca (una volta sola: lo strato è più lungo dello scenario) e il suo portico
    { factor: 0.16, TW: 1700, height: 0.86, draw(p, TW, h, rng) {
      const hs = periodic(TW, rng, [[3, 12], [5, 11], [11, 4]]).map((v, x) => v * (Math.abs(x - COLLE) < 60 ? 0.3 : 1) + h * 0.3 + h * 0.25 * Math.exp(-(((x - COLLE) / 190) ** 2)));
      // la cima è un pianoro, con lo spazio per il santuario
      const summit = hs[COLLE];
      for (let x = COLLE - 130; x <= COLLE + 130; x++) {
        const t = Math.max(0, (Math.abs(x - COLLE) - 82) / 48);
        hs[x] = summit * (1 - t) + hs[x] * t;
      }
      const at = (x) => Math.round(h - hs[Math.max(0, Math.min(TW - 1, Math.round(x)))]);
      ridge(p, hs, h, h, '#7fae5e', '#73a255');
      // campi e boschi
      for (let k = 0; k < 46; k++) {
        const x = rng.int(20, TW - 60);
        const y = at(x + 18) + rng.int(26, 120);
        p.poly([[x, y], [x + rng.int(26, 40), y - 7], [x + rng.int(40, 54), y + 6], [x + 10, y + 14]], rng.pick(['#93bf69', '#a9c873', '#c8cc7c', '#6f9f54']));
      }
      for (let k = 0; k < 230; k++) {
        const x = rng.int(8, TW - 9);
        const r = rng.int(4, 8);
        const y = at(x) + rng.int(4, 130);
        p.disc(x, y, r, rng.pick(['#5a8f4a', '#669a52', '#4f8446'])).disc(x - 1, y - 2, Math.max(1, r - 3), '#7cb062');
      }
      for (let x = 24; x < TW; x += rng.int(50, 110)) if (Math.abs(x - COLLE) > 90 && (x < COLLE || x > COLLE + 420)) cypress(p, x, at(x) + 3, rng.int(16, 26));
      // il portico che scende dal colle, arco dopo arco, fino al Meloncello
      const end = COLLE + 392;
      for (let x = COLLE + 62; x < end; x += 9) {
        const y = at(x + 4) + Math.round((x - COLLE) * 0.12);
        p.rect(x, y - 13, 9, 14, '#e8a078').rect(x, y - 16, 9, 3, '#b45a40').rect(x, y - 13, 9, 1, '#f6e0c4').rect(x + 2, y - 9, 5, 10, '#7a4440').rect(x + 3, y - 10, 3, 1, '#7a4440');
      }
      const my = at(end + 12) + 47;
      p.rect(end, my - 30, 30, 32, '#eca888').rect(end - 2, my - 32, 34, 3, '#f6e0c4').poly([[end, my - 32], [end + 15, my - 42], [end + 30, my - 32]], '#b45a40');
      arch(p, end + 15, my - 22, 17, my + 2, '#7a4440');
      // il santuario in cima
      const top = at(COLLE);
      sanLuca(p, COLLE, top - 6);
      for (const k of [-84, -72, 74]) cypress(p, COLLE + k, top + 4, 30);
    } },
    // colline vicine: vigne a filari, calanchi, case coloniche, cipressi e rotoballe
    { factor: 0.4, TW: 1280, height: 0.36, draw(p, TW, h, rng) {
      const hs = periodic(TW, rng, [[2, 16], [3, 12], [7, 4]]).map((v) => v + h * 0.5);
      const at = (x) => Math.round(h - hs[((Math.round(x) % TW) + TW) % TW]);
      ridge(p, hs, h, h, '#9ccc5e', '#8abf50');
      // vigne
      for (const [x0, x1] of [[40, 230], [690, 900]]) {
        for (let r = 0; r < 7; r++) {
          for (let x = x0 + r * 4; x < x1 - r * 3; x++) {
            const y = at(x) + 12 + r * 12;
            if (x % 13 === 0) p.rect(x, y - 4, 1, 8, '#7a5a3a');
            p.rect(x, y - 3 - ((x >> 1) % 3), 1, 5, x % 5 < 3 ? '#4f8a3a' : '#66a24a');
            if (x % 9 === 4) p.rect(x, y + 1, 2, 2, '#6a3a78');
          }
        }
      }
      // calanchi: argilla grigia a solchi
      for (let x = 330; x < 470; x++) {
        const y = at(x) + 8;
        const deep = Math.round(62 * Math.sin(((x - 330) / 140) * Math.PI));
        const c = Math.abs(((x * 3) % 22) - 11);
        p.rect(x, y, 1, deep, c < 4 ? '#b8ac94' : c < 8 ? '#d0c4aa' : '#e4dac2');
      }
      farmhouse(p, 536, at(566) + 12, '#e0a45c');
      farmhouse(p, 980, at(1010) + 12, '#cf7a56');
      for (const [x, t] of [[516, 44], [606, 50], [618, 38], [960, 46], [1050, 52], [280, 40], [1180, 48], [1194, 40], [1208, 44]]) cypress(p, x, at(x) + 14, t);
      for (const x of [262, 296, 1100, 1130, 1160]) {
        // rotoballe viste di lato (tonde sembravano Ayocoins)
        const y = at(x) + 16;
        p.rect(x, y, 20, 13, '#c8b070').rect(x + 1, y - 1, 18, 1, '#dcc88c').rect(x, y + 10, 20, 3, '#a89054').ellipse(x + 19, y + 6, 3, 6, '#b49c60').rect(x + 5, y, 1, 13, '#a89054').rect(x + 11, y, 1, 13, '#a89054');
      }
      // fascia d'erba in basso, uguale ai due bordi
      p.rect(0, h - 10, TW, 10, '#8abf50');
    } },
    // ciglio della strada: staccionata, papaveri e girasoli
    { factor: 0.7, TW: 900, height: 0.17, draw(p, TW, h, rng) {
      for (let x = 60; x < 330; x += 34) p.rect(x, h - 30, 4, 30, '#a88a68').rect(x, h - 30, 4, 1, '#c8aa86');
      p.rect(56, h - 25, 280, 3, '#b89a76').rect(56, h - 14, 280, 3, '#b89a76');
      for (let k = 0; k < 60; k++) {
        const x = rng.int(4, TW - 6);
        p.rect(x, h - rng.int(4, 9), 1, 9, '#6fa84a').rect(x + 2, h - rng.int(3, 7), 1, 7, '#84b858');
        if (k % 3 === 0) p.disc(x, h - 9, 2, '#e0705a').px(x, h - 9, '#5a3430');
      }
      for (let x = 410; x < 560; x += 15) {
        const t = 34 + ((x * 7) % 13);
        p.rect(x, h - t, 2, t, '#6a9a48').rect(x - 5, h - t + 16, 6, 3, '#84b858').rect(x + 2, h - t + 22, 6, 3, '#84b858').disc(x + 1, h - t, 6, '#ecc458').disc(x + 1, h - t, 3, '#8a6040');
      }
    } },
  ],
  // il cartello dei colli e la Vespa parcheggiata, una volta sola
  once: [
    { name: 'sign', over: 2, at: 640, factor: 0.7, w: 90, h: 58, draw(p, w, h) {
      const tw = textWidth('COLLI BOLOGNESI');
      p.rect(8, 14, 3, h, '#8a8e9c').rect(tw + 2, 14, 3, h, '#8a8e9c').rect(0, 0, tw + 10, 17, '#f0e4d4').rect(1, 1, tw + 8, 15, '#94664a');
      pixelText(p, 5, 6, 'COLLI BOLOGNESI', '#fff6e4');
    } },
    { name: 'vespa', over: 2, at: 1560, factor: 0.7, w: 56, h: 46, draw: (p, w, h) => vespa(p, 1, h) },
  ],
  ground(p, D) {
    // la stradina asfaltata dei colli, l'erba e la terra coi sassi
    p.rect(0, 0, 64, D, '#8a5e3a');
    p.rect(0, 0, 64, 9, '#737783').rect(0, 0, 64, 2, '#a8acb8').rect(0, 8, 64, 1, '#565a66');
    p.rect(6, 4, 20, 2, '#f4f0e0').rect(38, 4, 20, 2, '#f4f0e0');
    p.rect(0, 9, 64, 6, '#6fae48').rect(0, 9, 64, 1, '#92cc62');
    for (let x = 0; x < 64; x += 4) p.rect(x, 15, 2, 2 + ((x * 3) % 5), '#6fae48');
    const rng = makeRng(23);
    for (let k = 0; k < 46; k++) p.rect(rng.int(0, 60), rng.int(24, D - 3), rng.int(1, 3), 1, rng.pick(['#a4744a', '#70492c']));
    for (let k = 0; k < 12; k++) {
      const [x, y] = [rng.int(3, 54), rng.int(28, D - 6)];
      p.ellipse(x + 3, y, 4, 2, '#b8a48c').rect(x + 1, y - 1, 3, 1, '#d4c4ac');
    }
    for (let y = 70; y < D; y += 6) p.dither(0, y, 64, 1, '#70492c', y);
  },
  platform(p) {
    // pergolato: travi di legno, foglie di vite e grappoli
    p.rect(0, 3, 32, 4, '#a8774f').rect(0, 3, 32, 1, '#cfa074').rect(0, 7, 32, 1, '#6a4428');
    for (let x = 0; x < 32; x += 8) p.rect(x, 0, 6, 4, x % 16 ? '#5a9a42' : '#74b452').rect(x + 1, 0, 2, 1, '#a0d478');
    for (const x of [4, 20]) p.rect(x, 8, 6, 2, '#7a3a8a').rect(x + 1, 10, 4, 2, '#6a2e7a').rect(x + 2, 12, 2, 1, '#6a2e7a').px(x + 1, 8, '#c090d0');
    p.rect(13, 8, 4, 2, '#5a9a42').rect(28, 8, 4, 2, '#74b452');
  },
  loop: ['#8a5a34', '#86bf56', '#5a3a20'],
};
