// Sprite di Super Ayo World, disegnati nel codice alla stessa scala dei pixel di Ayo (1×).
// Le texture si creano una volta sola e restano per tutta la sessione.
import { PixelCanvas, makeFromRows, makeRng, makeSheet } from '../../pixel.js';

const OUT = '#1b1326'; // contorno scuro comune

// Tavole su cui viaggia Ayo. deckTop = riga della texture su cui poggiano i piedi.
export const BOARDS = {
  skate: { key: 'saw:board:skate', deckTop: 4 },
  jet: { key: 'saw:board:jet', deckTop: 3 },
  sand: { key: 'saw:board:sand', deckTop: 4 },
  surf: { key: 'saw:board:surf', deckTop: 4 },
  snow: { key: 'saw:board:snow', deckTop: 4 },
  cloud: { key: 'saw:board:cloud', deckTop: 7 },
};

// Indici dei fotogrammi in 'saw:powerups'. 'ghost' non si raccoglie: è l'icona di Ayo colpito.
// 'mystery' è la sfera arcobaleno che esce dal blocco arcobaleno (il potere si scopre nel riquadro in alto).
export const POWERUPS = ['giant', 'tiny', 'star', 'magnet', 'heart', 'flip', 'ghost', 'mystery'];

// Colori delle fasce arcobaleno (blocco e sfera dei poteri).
const RAINBOW = ['#ff4f6a', '#ff9a3c', '#ffd23f', '#5ee87a', '#4ec8ff', '#a86bff'];

export function createCommonTextures(scene) {
  drawCoins(scene);
  drawHearts(scene);
  drawBlocks(scene);
  drawPowerups(scene);
  drawEffects(scene);
  drawBoards(scene);
  drawPortal(scene);
  drawSign(scene);
  drawPassage(scene);
  drawIcons(scene);
  drawBooster(scene);
  drawLaneProps(scene);
  drawJetpack(scene);
}

// Tratto col jetpack: lo zaino (stessa misura di Ayo, si sovrappone a lui), l'icona da raccogliere,
// le barre elettriche, il missile e il cartello che lo annuncia.
function drawJetpack(scene) {
  // fotogrammi: 0 = fiammella, 1 e 2 = spinta piena
  makeSheet(scene, 'saw:jetpack', 50, 98, 3, (p, i) => {
    for (const x0 of [3, 40]) {
      p.rect(x0 + 1, 24, 5, 2, '#c9ced6');
      p.rect(x0, 26, 7, 30, '#c9ced6').rect(x0, 26, 2, 30, '#ffffff').rect(x0 + 5, 26, 2, 30, '#8a93a3');
      p.rect(x0, 34, 7, 3, '#e53b3b').rect(x0, 46, 7, 3, '#e53b3b');
      p.rect(x0 + 1, 56, 5, 3, '#3a3a48');
      if (i === 0) {
        p.rect(x0 + 2, 59, 3, 3, '#ff9a3c').px(x0 + 3, 61, '#ffd23f');
      } else {
        const h = i === 1 ? 15 : 12;
        p.poly([[x0, 59], [x0 + 7, 59], [x0 + 3.5, 59 + h]], '#ef5a2a');
        p.poly([[x0 + 1, 59], [x0 + 6, 59], [x0 + 3.5, 59 + h - 4]], '#ffb03b');
        p.rect(x0 + 2, 59, 3, Math.round(h / 2) - 1, '#fff3b0');
      }
    }
  }, { outline: OUT });

  makeSheet(scene, 'saw:jetpackicon', 24, 26, 1, (p) => {
    p.rect(10, 6, 4, 4, '#5a6478');
    for (const x0 of [3, 14]) {
      p.rect(x0 + 1, 1, 5, 2, '#c9ced6');
      p.rect(x0, 3, 7, 15, '#c9ced6').rect(x0, 3, 2, 15, '#ffffff').rect(x0 + 5, 3, 2, 15, '#8a93a3');
      p.rect(x0, 8, 7, 2, '#e53b3b');
      p.rect(x0 + 1, 18, 5, 2, '#3a3a48');
      p.poly([[x0 + 1, 20], [x0 + 6, 20], [x0 + 3.5, 24]], '#ffb03b');
    }
  }, { outline: OUT });

  makeSheet(scene, 'saw:zapnode', 16, 16, 1, (p) => {
    p.circle(8, 8, 6, '#5a6478').circle(8, 8, 4, '#2b2f3c').circle(8, 8, 2, '#ffe14d').px(7, 7, '#ffffff');
    p.rect(4, 4, 2, 1, '#9aa3ad');
  }, { outline: OUT });

  // pezzo di scarica elettrica che si ripete lungo la barra (senza contorno: si affianca senza giunture)
  const zig = [6, 5, 4, 3, 4, 5, 6, 7, 8, 7, 6, 5, 4, 5, 6, 6];
  makeSheet(scene, 'saw:zapbeam', 16, 12, 1, (p) => {
    p.rect(0, 2, 16, 8, 'rgba(78,240,255,0.22)');
    p.rect(0, 4, 16, 4, 'rgba(78,240,255,0.45)');
    p.rect(0, 5, 16, 2, '#9ff6ff');
    zig.forEach((y, x) => p.px(x, y, '#ffffff'));
    p.px(3, 2, '#ffe14d').px(11, 9, '#ffe14d');
  });

  // missile che arriva da destra (punta a sinistra)
  makeSheet(scene, 'saw:rocket', 38, 16, 2, (p, i) => {
    p.poly([[1, 8], [9, 3], [9, 13]], '#e53b3b');
    p.rect(9, 3, 18, 10, '#d7dee8').rect(9, 3, 18, 2, '#ffffff').rect(9, 11, 18, 2, '#9aa3ad');
    p.rect(13, 3, 3, 10, '#e53b3b');
    p.poly([[21, 3], [27, 3], [28, 1]], '#e53b3b').poly([[21, 13], [27, 13], [28, 15]], '#e53b3b');
    p.rect(27, 5, 3, 6, '#3a3a48');
    if (i === 0) p.poly([[30, 5], [37, 8], [30, 11]], '#ffb03b').rect(30, 7, 3, 2, '#fff3b0');
    else p.poly([[30, 6], [35, 8], [30, 10]], '#ffd23f');
  }, { outline: OUT });

  makeSheet(scene, 'saw:warn', 24, 22, 2, (p, i) => {
    p.poly([[12, 1], [23, 20], [1, 20]], i ? '#ff4040' : '#ffd23f');
    p.rect(11, 7, 2, 7, OUT).rect(11, 16, 2, 2, OUT);
  }, { outline: OUT });
}

// Pedana che fa partire il tratto in volo.
function drawBooster(scene) {
  makeSheet(scene, 'saw:booster', 56, 14, 2, (p, i) => {
    p.rect(0, 6, 56, 8, '#2b2b36').rect(0, 6, 56, 1, '#5a5f6e');
    for (let k = 0; k < 4; k++) {
      const x = 6 + k * 12;
      const c = (k + i) % 2 ? '#ffd23f' : '#ff9a3c';
      p.poly([[x, 12], [x + 5, 7], [x + 10, 12]], c);
    }
    p.rect(0, 2, 4, 4, i ? '#4ef0ff' : '#ff4fa0').rect(52, 2, 4, 4, i ? '#ff4fa0' : '#4ef0ff');
  }, { outline: OUT });
}

// Pini e bandierine per la discesa a corsie.
function drawLaneProps(scene) {
  makeSheet(scene, 'saw:pine', 40, 64, 1, (p) => {
    p.rect(18, 54, 4, 10, '#5a3a22');
    for (let k = 0; k < 3; k++) {
      const top = 2 + k * 15;
      const half = 9 + k * 5;
      p.poly([[20, top], [20 - half, top + 24], [20 + half, top + 24]], k % 2 ? '#2a5a48' : '#1f4a3a');
      p.rect(20 - half + 3, top + 23, half * 2 - 6, 2, '#f4f8ff');
    }
    p.rect(17, 2, 6, 3, '#ffffff');
  }, { outline: OUT });

  makeSheet(scene, 'saw:flag', 16, 40, 2, (p, i) => {
    p.rect(2, 2, 2, 38, '#3a3a48');
    p.poly([[4, 3], [15, 8], [4, 14]], i ? '#2f6fd6' : '#e53b3b');
    p.rect(4, 4, 3, 2, i ? '#7fb0ff' : '#ff8a8a');
  }, { outline: OUT });
}

// Cartello di legno con la freccia (cambio di zona dentro la stessa location).
function drawSign(scene) {
  makeSheet(scene, 'saw:sign', 44, 52, 1, (p) => {
    p.rect(20, 20, 4, 32, '#6a4a2c').rect(20, 20, 1, 32, '#8a6440');
    p.rect(2, 4, 40, 18, '#b07a4a').rect(2, 4, 40, 2, '#d09a68').rect(2, 20, 40, 2, '#8a5a34');
    p.rect(9, 12, 18, 2, '#f4f1ea').poly([[26, 7.5], [34, 13], [26, 18.5]], '#f4f1ea');
  }, { outline: OUT });
}

// ---------------------------------------------------------------- passaggio sotto terra

// Freccia (verso il basso; capovolta indica di salire), tombino, pioli della scala
// e la terra vista in sezione che scorre mentre Ayo scende o sale.
function drawPassage(scene) {
  makeSheet(scene, 'saw:arrow', 22, 24, 1, (p) => {
    p.rect(7, 0, 8, 12, '#ffd23f').rect(7, 0, 2, 12, '#fff08a');
    p.poly([[0, 11], [22, 11], [11, 23]], '#ffd23f').rect(3, 12, 4, 2, '#fff08a');
  }, { outline: OUT });
  makeSheet(scene, 'saw:cover', 44, 10, 1, (p) => {
    p.ellipse(22, 5, 20, 4, '#4a4e5c').ellipse(22, 4, 18, 3, '#6a7080');
    for (let x = 10; x < 36; x += 5) p.rect(x, 3, 3, 1, '#4a4e5c');
    p.rect(19, 5, 6, 1, '#8a93a3');
  }, { outline: OUT });
  makeSheet(scene, 'saw:ladder', 28, 12, 1, (p) => {
    p.rect(2, 0, 4, 12, '#8a6440').rect(2, 0, 1, 12, '#b08a5c').rect(22, 0, 4, 12, '#8a6440').rect(22, 0, 1, 12, '#b08a5c');
    p.rect(6, 5, 16, 3, '#a8794a').rect(6, 5, 16, 1, '#c89a68');
  });

  // terra in sezione: si ripete in alto e in basso (niente tocca i bordi tranne il tubo, che è largo quanto tutto)
  if (scene.textures.exists('saw:earth')) return;
  const W = 128;
  const H = 256;
  const p = new PixelCanvas(W, H);
  const rng = makeRng(21);
  p.rect(0, 0, W, H, '#5a3a22');
  p.rect(0, 50, W, 34, '#4a2e1a').dither(0, 49, W, 1, '#4a2e1a').dither(0, 84, W, 1, '#4a2e1a', 1);
  p.rect(0, 170, W, 22, '#6a4630').dither(0, 169, W, 1, '#6a4630').dither(0, 192, W, 1, '#6a4630', 1);
  for (let i = 0; i < 260; i++) p.px(rng.int(0, W - 1), rng.int(0, H - 1), rng.pick(['#3e2614', '#6e4a2c', '#4a2e1a']));
  // tubo che attraversa la terra
  p.rect(0, 118, W, 10, '#6a7080').rect(0, 118, W, 2, '#9aa3b4').rect(0, 126, W, 2, '#4a4e5c');
  for (const x of [20, 84]) p.rect(x, 116, 6, 14, '#5a6170').rect(x, 116, 6, 1, '#8a93a3');
  // sassi
  for (let i = 0; i < 9; i++) {
    const x = rng.int(10, W - 12);
    const y = rng.pick([rng.int(8, 40), rng.int(94, 108), rng.int(140, 160), rng.int(200, 244)]);
    const rx = rng.int(3, 7);
    const ry = rng.int(2, 4);
    p.ellipse(x, y, rx, ry, '#7a7480').ellipse(x - 1, y - 1, rx - 1, ry - 1, '#9a94a0').px(x - rx + 2, y - 1, '#c8c2cc');
  }
  // osso, conchiglia fossile, lombrico e una moneta sepolta
  p.rect(30, 22, 14, 3, '#e8e0d0').circle(29, 22, 2, '#e8e0d0').circle(29, 25, 2, '#e8e0d0').circle(45, 22, 2, '#e8e0d0').circle(45, 25, 2, '#e8e0d0');
  p.ellipse(96, 150, 8, 6, '#c8b494').ring(96, 150, 2, 3, '#8a7454').line(92, 146, 100, 154, '#8a7454');
  for (let k = 0; k < 7; k++) p.rect(60 + k * 2, 210 + Math.round(Math.sin(k) * 2), 2, 2, '#e88a9a');
  p.circle(110, 66, 3, '#f7b733').px(109, 65, '#fff1a8');
  // radici in alto
  for (const x of [14, 70, 112]) {
    let rx = x;
    for (let y = 0; y < 30; y++) {
      rx += rng.int(-1, 1);
      p.px(rx, y, '#3a2414');
    }
  }
  scene.textures.addCanvas('saw:earth', p.canvas);
}

// Buco nel terreno: pozzo buio con le pareti di terra, alto quanto il terreno (depth).
export function shaftTexture(scene, depth) {
  const key = `saw:shaft:${depth}`;
  if (scene.textures.exists(key)) return key;
  const p = new PixelCanvas(76, depth);
  const rng = makeRng(4);
  for (let y = 0; y < depth; y++) {
    const jagL = 4 + Math.round(Math.sin(y * 0.4) * 2 + rng() * 2);
    const jagR = 4 + Math.round(Math.cos(y * 0.35) * 2 + rng() * 2);
    p.rect(0, y, jagL + 4, 1, '#4a2e1a').rect(76 - jagR - 4, y, jagR + 4, 1, '#3a2414');
    p.rect(jagL + 4, y, 68 - jagL - jagR, 1, y < 40 ? '#1a0e08' : '#0a0604');
  }
  p.dither(10, 0, 56, 30, '#2a1a0e');
  for (let i = 0; i < 30; i++) p.px(rng.int(0, 8), rng.int(0, depth - 1), '#6e4a2c').px(rng.int(67, 75), rng.int(0, depth - 1), '#5a3a22');
  // bordo rotto in cima
  p.rect(0, 0, 76, 3, '#2a1a0e').rect(0, 0, 10, 2, '#5a3a22').rect(66, 0, 10, 2, '#5a3a22');
  scene.textures.addCanvas(key, p.canvas);
  return key;
}

// ---------------------------------------------------------------- monete, cuori, blocchi

function drawCoins(scene) {
  makeSheet(scene, 'saw:coin', 14, 14, 4, (p, i) => {
    const rx = [5, 3, 1, 3][i];
    p.ellipse(7, 7, rx, 5, '#f7b733');
    if (rx > 1) p.ellipse(7, 7, rx - 1, 4, '#ffd45c');
    if (rx > 2) {
      p.rect(7 - Math.floor(rx / 2), 4, 1, 6, '#fff1a8');
      p.rect(7 + rx - 1, 4, 1, 6, '#e08a1e');
    }
  }, { outline: '#6b3a12' });
}

function drawHearts(scene) {
  makeSheet(scene, 'saw:heart', 13, 12, 2, (p, i) => {
    const c = i === 0 ? '#ff3d5a' : '#3a3550';
    p.circle(4, 4, 3, c).circle(8, 4, 3, c).poly([[1, 5], [12, 5], [6.5, 11]], c);
    if (i === 0) p.rect(3, 3, 2, 2, '#ffb3c0').px(3, 5, '#ffb3c0');
  }, { outline: OUT });
}

const QMARK = ['.###.', '#...#', '....#', '..##.', '..#..', '.....', '..#..'];

function drawBlocks(scene) {
  makeSheet(scene, 'saw:qblock', 22, 22, 2, (p, i) => {
    const [face, light, dark] = i === 0 ? ['#f2a516', '#ffd35c', '#b8650c'] : ['#8a5a3c', '#a8774f', '#5e3a24'];
    p.rect(1, 1, 20, 20, face);
    p.rect(1, 1, 20, 2, light).rect(1, 1, 2, 20, light);
    p.rect(1, 19, 20, 2, dark).rect(19, 1, 2, 20, dark);
    for (const [x, y] of [[3, 3], [17, 3], [3, 17], [17, 17]]) p.rect(x, y, 2, 2, dark);
    if (i === 0) {
      QMARK.forEach((row, y) => [...row].forEach((ch, x) => {
        if (ch === '#') p.rect(9 + x, 7 + y + 1, 1, 1, dark).rect(8 + x, 7 + y, 1, 1, '#fff6d8');
      }));
    }
  }, { outline: '#3a1d0e' });

  // Blocco arcobaleno: contiene un potere. Le fasce scorrono (fotogrammi 0-5); usato diventa marrone ('saw:qblock' 1).
  makeSheet(scene, 'saw:rbblock', 22, 22, RAINBOW.length, (p, i) => {
    for (let y = 1; y < 21; y++) {
      for (let x = 1; x < 21; x++) p.px(x, y, RAINBOW[(Math.floor((x + y) / 4) + RAINBOW.length - i) % RAINBOW.length]);
    }
    p.rect(1, 1, 20, 2, 'rgba(255,255,255,0.55)').rect(1, 1, 2, 20, 'rgba(255,255,255,0.55)');
    p.rect(1, 19, 20, 2, 'rgba(26,12,40,0.35)').rect(19, 1, 2, 20, 'rgba(26,12,40,0.35)');
    p.rect(6, 5, 10, 12, 'rgba(26,12,40,0.45)');
    QMARK.forEach((row, y) => [...row].forEach((ch, x) => {
      if (ch === '#') p.rect(9 + x, 7 + y + 1, 1, 1, '#2a1240').rect(8 + x, 7 + y, 1, 1, '#ffffff');
    }));
  }, { outline: '#2a1240' });

  makeSheet(scene, 'saw:spring', 24, 20, 2, (p, i) => {
    const top = i === 0 ? 3 : 10;
    p.rect(1, 16, 22, 3, '#5a6170').rect(1, 16, 22, 1, '#8a93a3');
    const coilTop = top + 3;
    const turns = 4;
    const step = (16 - coilTop) / turns;
    for (let k = 0; k < turns; k++) {
      const y = coilTop + k * step;
      p.line(5, y, 19, y + step / 2, '#e03c3c').line(19, y + step / 2, 5, y + step, '#e03c3c');
    }
    p.rect(2, top, 20, 3, '#d9dee6').rect(2, top, 20, 1, '#ffffff');
  }, { outline: OUT });
}

function drawPowerups(scene) {
  makeSheet(scene, 'saw:powerups', 20, 20, POWERUPS.length, (p, i) => {
    const kind = POWERUPS[i];
    if (kind === 'giant') {
      // lattina "GIGA": rossa con fascia gialla e fulmine
      p.rect(6, 3, 9, 15, '#e53b3b').rect(6, 3, 2, 15, '#ff7070');
      p.rect(6, 2, 9, 2, '#c9ced6').rect(6, 17, 9, 1, '#9aa1ad');
      p.rect(6, 7, 9, 5, '#ffd23f');
      p.px(11, 7, '#e53b3b').px(10, 8, '#e53b3b').rect(9, 9, 3, 1, '#e53b3b').px(10, 10, '#e53b3b').px(9, 11, '#e53b3b');
    } else if (kind === 'tiny') {
      // pozione azzurra
      p.rect(8, 2, 4, 2, '#9c6b3c');
      p.rect(8, 4, 4, 4, '#cfeeff');
      p.circle(10, 12, 6, '#cfeeff');
      p.circle(10, 13, 5, '#4aa8ff').rect(5, 10, 11, 2, '#7cc4ff');
      p.rect(7, 9, 1, 2, '#ffffff').px(8, 8, '#ffffff');
    } else if (kind === 'star') {
      const pts = [];
      for (let k = 0; k < 10; k++) {
        const r = k % 2 === 0 ? 9 : 4;
        const a = -Math.PI / 2 + (k * Math.PI) / 5;
        pts.push([10 + r * Math.cos(a), 10.5 + r * Math.sin(a)]);
      }
      p.poly(pts, '#ffe14d');
      p.poly(pts.map(([x, y]) => [10 + (x - 10) * 0.55, 10.5 + (y - 10.5) * 0.55]), '#fff6b0');
      p.rect(8, 9, 1, 2, OUT).rect(11, 9, 1, 2, OUT);
    } else if (kind === 'magnet') {
      p.rect(3, 4, 5, 10, '#e53b3b').rect(12, 4, 5, 10, '#e53b3b').rect(3, 12, 14, 5, '#e53b3b');
      p.rect(4, 12, 12, 1, '#ff7070').rect(3, 4, 1, 12, '#ff7070');
      p.rect(3, 2, 5, 3, '#e6edf5').rect(12, 2, 5, 3, '#e6edf5');
    } else if (kind === 'heart') {
      p.circle(6, 7, 4, '#ff3d5a').circle(13, 7, 4, '#ff3d5a').poly([[2, 8], [18, 8], [10, 17]], '#ff3d5a');
      p.rect(4, 5, 2, 2, '#ffc0cc').rect(10, 11, 1, 3, '#ffffff').rect(9, 12, 3, 1, '#ffffff');
    } else if (kind === 'flip') {
      // due frecce che girano: il mondo si capovolge
      for (let dy = -8; dy <= 8; dy++) {
        for (let dx = -8; dx <= 8; dx++) {
          const d = Math.hypot(dx, dy);
          if (d < 5 || d > 8.4 || Math.abs(dy) < 2) continue;
          p.px(10 + dx, 10 + dy, dy < 0 ? '#c34dff' : '#5ee87a');
        }
      }
      p.poly([[13, 9], [20, 9], [16.5, 13.5]], '#c34dff');
      p.poly([[0, 11], [7, 11], [3.5, 6.5]], '#5ee87a');
    } else if (kind === 'mystery') {
      // sfera arcobaleno con il punto di domanda
      RAINBOW.forEach((color, k) => p.circle(10, 10, 9 - k, color));
      p.circle(10, 10, 5, '#ffffff');
      QMARK.forEach((row, y) => [...row].forEach((ch, x) => {
        if (ch === '#') p.rect(8 + x, 6 + y, 1, 1, '#2a1240');
      }));
    } else {
      // cuore incrinato: Ayo è stato colpito e lampeggia
      p.circle(6, 7, 4, '#ff8fa3').circle(13, 7, 4, '#ff8fa3').poly([[2, 8], [18, 8], [10, 17]], '#ff8fa3');
      p.rect(4, 5, 2, 2, '#ffd6de');
      p.line(10, 4, 8, 8, OUT).line(8, 8, 11, 11, OUT).line(11, 11, 9, 15, OUT);
    }
  }, { outline: OUT });
}

function drawEffects(scene) {
  makeSheet(scene, 'saw:dot', 2, 2, 1, (p) => p.rect(0, 0, 2, 2, '#ffffff'));
  makeSheet(scene, 'saw:dot3', 3, 3, 1, (p) => p.rect(0, 0, 3, 3, '#ffffff'));
  makeSheet(scene, 'saw:streak', 1, 6, 1, (p) => p.rect(0, 0, 1, 6, '#ffffff'));
  makeSheet(scene, 'saw:spark', 7, 7, 1, (p) => {
    p.rect(3, 0, 1, 7, '#ffffff').rect(0, 3, 7, 1, '#ffffff').rect(2, 2, 3, 3, '#ffffff');
  });
  // alone di luce a fasce (pixel art, niente sfumature morbide)
  makeSheet(scene, 'saw:glow', 33, 33, 1, (p) => {
    p.circle(16, 16, 16, 'rgba(255,255,255,0.10)');
    p.circle(16, 16, 12, 'rgba(255,255,255,0.12)');
    p.circle(16, 16, 8, 'rgba(255,255,255,0.18)');
    p.circle(16, 16, 4, 'rgba(255,255,255,0.25)');
  });
  makeSheet(scene, 'saw:explosion', 52, 52, 6, (p, i) => {
    const c = 26;
    if (i === 0) {
      p.circle(c, c, 8, '#fff3b0').circle(c, c, 5, '#ffffff');
    } else if (i === 1) {
      p.circle(c, c, 15, '#ffb03b').circle(c, c, 11, '#fff3b0').circle(c, c, 6, '#ffffff');
    } else if (i === 2) {
      p.circle(c, c, 20, '#ef5a2a').circle(c, c, 16, '#ffb03b').circle(c, c, 10, '#fff3b0');
      for (let k = 0; k < 8; k++) {
        const a = (k * Math.PI) / 4;
        p.circle(Math.round(c + Math.cos(a) * 19), Math.round(c + Math.sin(a) * 19), 4, '#ffb03b');
      }
    } else if (i === 3) {
      p.circle(c, c, 23, '#b8322a').circle(c, c, 19, '#ef5a2a').circle(c - 3, c - 3, 12, '#ffb03b');
      p.dither(c - 23, c - 23, 46, 46, 'rgba(0,0,0,0)');
    } else if (i === 4) {
      p.circle(c, c, 23, '#4a3a4e').circle(c - 4, c - 2, 14, '#6e5468').circle(c + 4, c + 3, 8, '#b8322a');
    } else {
      for (const [x, y, r] of [[c - 10, c - 6, 9], [c + 8, c - 8, 8], [c + 2, c + 9, 10], [c - 12, c + 8, 6]]) {
        p.circle(x, y, r, '#3d3346');
      }
      p.dither(0, 0, 52, 52, 'rgba(0,0,0,0)');
    }
  });
}

// ---------------------------------------------------------------- tavole

function drawBoards(scene) {
  makeSheet(scene, BOARDS.skate.key, 46, 14, 1, (p) => {
    p.rect(4, 4, 38, 3, '#2b2b36').rect(1, 2, 4, 3, '#2b2b36').rect(41, 2, 4, 3, '#2b2b36');
    p.rect(4, 7, 38, 1, '#e0893e').rect(1, 5, 3, 1, '#e0893e').rect(42, 5, 3, 1, '#e0893e');
    p.rect(8, 4, 6, 1, '#ff4fa0').rect(30, 4, 6, 1, '#4ef0ff');
    p.rect(9, 8, 6, 2, '#9aa3ad').rect(31, 8, 6, 2, '#9aa3ad');
    p.circle(11, 11, 2, '#f3e6c4').circle(35, 11, 2, '#f3e6c4');
    p.px(11, 11, '#b8a27a').px(35, 11, '#b8a27a');
  }, { outline: OUT });

  makeSheet(scene, BOARDS.jet.key, 48, 14, 1, (p) => {
    p.rect(5, 3, 40, 4, '#d7dee8').rect(44, 4, 2, 2, '#d7dee8').rect(5, 3, 40, 1, '#ffffff');
    p.rect(7, 5, 34, 1, '#3ee0ff');
    p.rect(8, 7, 32, 2, '#2a3550').rect(10, 9, 28, 1, '#3ee0ff');
    p.rect(1, 3, 5, 5, '#5a6478').rect(0, 4, 2, 3, '#ff9a3c');
  }, { outline: OUT });

  makeSheet(scene, BOARDS.sand.key, 46, 12, 1, (p) => {
    p.rect(4, 4, 38, 4, '#c98a4b').rect(2, 3, 3, 3, '#c98a4b').rect(41, 3, 3, 3, '#c98a4b');
    p.rect(4, 4, 38, 1, '#e8aa6a');
    for (let x = 7; x < 40; x += 6) p.rect(x, 6, 3, 1, '#a86a35');
    p.rect(14, 3, 5, 1, '#3a3a48').rect(27, 3, 5, 1, '#3a3a48');
  }, { outline: OUT });

  makeSheet(scene, BOARDS.surf.key, 58, 12, 1, (p) => {
    p.poly([[2, 6], [9, 3], [44, 3], [56, 6], [44, 9], [9, 9]], '#f4f1e8');
    p.rect(8, 4, 38, 1, '#ffffff');
    p.rect(7, 6, 42, 1, '#e04848').rect(10, 7, 34, 1, '#2f8fd8');
    p.poly([[10, 9], [15, 9], [11, 12]], '#2b6cb0');
  }, { outline: OUT });

  makeSheet(scene, BOARDS.snow.key, 48, 12, 1, (p) => {
    p.rect(4, 4, 40, 4, '#5ad1ff').rect(1, 3, 4, 3, '#5ad1ff').rect(43, 3, 4, 3, '#5ad1ff');
    p.rect(4, 7, 40, 1, '#2f7fc0');
    for (let x = 8; x < 40; x += 5) p.rect(x, 5, 2, 1, '#ff5fa2');
    p.rect(14, 2, 6, 2, '#1d1d26').rect(28, 2, 6, 2, '#1d1d26');
  }, { outline: OUT });

  makeSheet(scene, BOARDS.cloud.key, 62, 28, 1, (p) => {
    p.circle(14, 16, 9, '#ffffff').circle(28, 12, 11, '#ffffff').circle(43, 14, 10, '#ffffff').circle(52, 18, 7, '#ffffff');
    p.rect(8, 16, 48, 8, '#ffffff');
    p.rect(8, 21, 48, 3, '#d6e6f7').circle(20, 9, 3, '#ffffff');
    p.rect(24, 5, 6, 2, '#f0f8ff');
  }, { outline: '#7f93b8' });
}

function drawPortal(scene) {
  const rings = ['#7b2cff', '#c34dff', '#ff6bd6', '#4ee8ff'];
  makeSheet(scene, 'saw:portal', 60, 92, 4, (p, i) => {
    p.ellipse(30, 46, 27, 44, '#2b1250');
    for (let k = 0; k < 7; k++) {
      p.ellipse(30, 46, Math.max(2, 25 - k * 3.4), Math.max(4, 42 - k * 6), rings[(k + i) % rings.length]);
    }
    p.ellipse(30, 46, 3, 7, '#ffffff');
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2 + i * 0.5;
      p.rect(Math.round(30 + Math.cos(a) * 26), Math.round(46 + Math.sin(a) * 43), 2, 2, '#ffffff');
    }
  }, { outline: '#120626' });
}

function drawIcons(scene) {
  makeFromRows(scene, 'saw:pause', [
    '11..11',
    '11..11',
    '11..11',
    '11..11',
    '11..11',
    '11..11',
    '11..11',
    '11..11',
  ], { 1: '#f4f4f4' });

  // icona della card nella pagina Minigiochi: lo skate che salta tra una moneta e un blocco arcobaleno
  makeSheet(scene, 'saw:icon', 36, 36, 1, (p) => {
    p.rect(0, 0, 36, 36, '#3b7fd9').rect(0, 9, 36, 27, '#5ea8ef').rect(0, 18, 36, 18, '#8fcaf8');
    // nuvola e colline
    p.disc(31, 24, 2, '#ffffff').disc(34, 23, 3, '#ffffff').rect(28, 25, 8, 2, '#ffffff');
    p.disc(6, 34, 9, '#2f9a58').disc(30, 36, 9, '#2f9a58').disc(18, 38, 8, '#278a4d');
    // terreno: erba e terra
    p.rect(0, 30, 36, 6, '#a5663a').rect(0, 30, 36, 3, '#38b764').rect(0, 29, 36, 1, OUT).rect(0, 30, 36, 1, '#a7f070');
    for (let x = 1; x < 36; x += 5) p.rect(x, 33, 2, 1, '#38b764').px(x + 3, 34, '#7d4a28');
    // blocco arcobaleno
    p.rect(2, 2, 13, 13, OUT);
    ['#ff4d5e', '#ff9a3d', '#ffd23f', '#5fd35f', '#4fa8ff', '#a86aff'].forEach((c, i) => {
      for (let y = 0; y < 11; y++) p.rect(Math.max(3, 3 + i * 3 - Math.floor(y / 2)), 3 + y, Math.min(14, 6 + i * 3 - Math.floor(y / 2)) - Math.max(3, 3 + i * 3 - Math.floor(y / 2)), 1, c);
    });
    p.rect(3, 3, 11, 1, '#ffffff').rect(3, 3, 1, 11, '#ffffff');
    p.rect(8, 5, 1, 7, '#ffffff').rect(5, 8, 7, 1, '#ffffff').rect(7, 7, 3, 3, '#ffffff');
    // moneta
    p.disc(23, 7, 5, OUT).disc(23, 7, 4, '#f7b733').disc(23, 7, 3, '#ffd45c').rect(22, 5, 2, 5, '#f7b733').rect(22, 5, 1, 5, '#fff1a8');
    // skate in salto, col muso in su
    for (const [x, y] of [[12, 27], [26, 20]]) p.disc(x, y, 3, OUT);
    p.polyOutlined([[3, 21], [8, 22], [27, 13], [30, 8], [32, 9], [30, 15], [9, 25], [3, 23]], '#ff4d5e', OUT);
    p.line(3, 21, 8, 22, '#ff9aa4').line(9, 22, 27, 13, '#ff9aa4').line(28, 12, 30, 9, '#ff9aa4');
    for (const [x, y] of [[12, 27], [26, 20]]) p.disc(x, y, 2, '#f3e6c4').px(x, y, '#9aa3ad');
    // linee della velocità
    p.rect(0, 26, 6, 1, '#ffffff').rect(2, 28, 5, 1, '#ffffff').rect(1, 18, 5, 1, '#ffffff');
  });
}

// ---------------------------------------------------------------- nemici delle zone

// Disegni per ogni zona. Ogni voce: [larghezza, altezza, fotogrammi, draw(p, i), opzioni?].
// Tutti i nemici guardano a sinistra (verso Ayo che arriva).
export const ZONE_ART = {
  pescarola: {
    walker: [30, 16, 2, (p, i) => { // topo
      p.ellipse(16, 10, 9, 4, '#8a6650').ellipse(16, 12, 6, 2, '#b08a6e');
      p.circle(7, 9, 4, '#8a6650').px(3, 10, '#ff9ab4').px(2, 10, '#ff9ab4');
      p.circle(9, 5, 2, '#b08a6e').px(9, 5, '#ff9ab4').px(6, 8, '#ff3b3b');
      const w = i ? 1 : -1;
      p.line(25, 10, 28, 7 + w, '#c98a9a').line(28, 7 + w, 29, 4, '#c98a9a');
      const lx = i ? [11, 19] : [13, 21];
      p.rect(lx[0], 13, 2, 2, '#5c4234').rect(lx[1], 13, 2, 2, '#5c4234');
    }],
    flyer: [26, 20, 2, (p, i) => { // corvo (contorno chiaro: il cielo è scuro)
      p.ellipse(13, 11, 6, 4, '#3a3650').circle(7, 8, 3, '#3a3650');
      p.poly([[4, 7], [0, 9], [4, 10]], '#f2b23a').px(6, 7, '#ff4040');
      p.poly([[18, 11], [25, 8], [25, 13]], '#3a3650');
      if (i === 0) p.poly([[10, 9], [17, 1], [20, 9]], '#6a6490');
      else p.poly([[10, 12], [18, 19], [21, 12]], '#6a6490');
    }, { outline: '#b9b2e0' }],
    shooter: [34, 18, 2, (p, i) => { // drone con laser
      p.rect(10, 7, 14, 7, '#5a6274').rect(10, 7, 14, 1, '#8a93a6');
      p.rect(3, 5, 28, 2, '#3a404c').rect(5, 3, 2, 3, '#3a404c').rect(27, 3, 2, 3, '#3a404c');
      p.rect(i ? 2 : 0, 2, i ? 5 : 9, 1, '#c8d0dc').rect(i ? 27 : 25, 2, i ? 5 : 9, 1, '#c8d0dc');
      p.circle(12, 11, 2, '#ff3048').px(11, 10, '#ffd0d6');
      p.px(20, 8, i ? '#3a404c' : '#ff3048');
      p.rect(15, 14, 4, 2, '#3a404c');
    }],
    obstacle: [24, 28, 2, (p, i) => {
      if (i === 0) { // bidone
        p.rect(3, 7, 18, 20, '#3f6b4a');
        for (let x = 5; x < 20; x += 4) p.rect(x, 9, 1, 16, '#2f5238');
        p.rect(2, 4, 20, 4, '#4e8059').rect(2, 4, 20, 1, '#6ea879').rect(9, 2, 6, 2, '#2f5238');
        p.rect(4, 7, 2, 20, '#5a8a66');
      } else { // cono
        p.poly([[12, 3], [5, 23], [19, 23]], '#ff7a1c');
        p.rect(8, 10, 8, 3, '#f4f4f4').rect(7, 17, 10, 3, '#f4f4f4');
        p.rect(2, 23, 20, 4, '#ff7a1c').rect(2, 23, 20, 1, '#ffa05c');
      }
    }],
    explosive: [20, 26, 1, (p) => { // tanica di benzina
      p.rect(2, 3, 16, 21, '#d43a3a').rect(2, 3, 3, 21, '#ff6b6b');
      p.rect(2, 7, 16, 1, '#8f1f24').rect(2, 19, 16, 1, '#8f1f24');
      p.poly([[10, 10], [6, 17], [14, 17]], '#ffd23f').rect(10, 12, 1, 3, OUT).px(10, 16, OUT);
      p.rect(13, 1, 3, 3, '#3a3a48');
    }],
    bullet: [14, 6, 1, (p) => p.rect(1, 1, 12, 4, '#ff3048').rect(2, 2, 10, 2, '#ffd0d6')],
  },

  space: {
    walker: [26, 24, 2, (p, i) => { // alieno
      p.line(9, 6, 7, 1, '#5ee87a').line(16, 6, 18, 1, '#5ee87a');
      p.circle(7, 1, 1, '#ffd84d').circle(18, 1, 1, '#ffd84d');
      p.ellipse(13, 14, 9, 8, '#5ee87a').rect(5, 17, 17, 3, '#3cc05a');
      p.circle(12, 11, 4, '#ffffff').circle(10, 11, 2, '#1a1020').px(9, 10, '#ffffff');
      p.rect(9, 17, 5, 1, '#1a6a2a');
      const f = i ? [6, 17] : [8, 15];
      p.rect(f[0], 21, 4, 2, '#3cc05a').rect(f[1], 21, 4, 2, '#3cc05a');
    }],
    flyer: [24, 26, 2, (p, i) => { // medusa spaziale
      p.ellipse(12, 8, 10, 7, '#c04fd0').rect(2, 8, 21, 3, '#9a35ad');
      p.ellipse(12, 6, 6, 3, '#e58af0').px(8, 4, '#ffffff');
      p.px(9, 8, '#ffffff').px(14, 8, '#ffffff');
      for (let k = 0; k < 5; k++) {
        const x = 4 + k * 4;
        const w = (k + i) % 2 ? 1 : -1;
        p.line(x, 11, x + w, 17, '#e58af0').line(x + w, 17, x, 23, '#e58af0');
      }
    }],
    shooter: [42, 22, 2, (p, i) => { // UFO
      p.ellipse(21, 8, 8, 6, '#9fe8ff').rect(16, 5, 2, 3, '#ffffff').px(21, 8, '#5ee87a').px(20, 7, '#5ee87a');
      p.ellipse(21, 13, 19, 4, '#b8c2d4').rect(3, 13, 37, 1, '#8a93a6');
      p.ellipse(21, 16, 10, 2, '#6f7a90');
      const lights = ['#ffde3b', '#ff4fa0', '#4ef0ff'];
      for (let k = 0; k < 6; k++) p.rect(7 + k * 5, 12, 2, 2, lights[(k + i) % 3]);
    }],
    obstacle: [26, 24, 2, (p, i) => {
      if (i === 0) { // cassa spaziale
        p.rect(3, 3, 20, 20, '#7b8496').rect(5, 5, 16, 16, '#5c6475');
        for (let x = 3; x < 23; x += 4) p.rect(x, 3, 2, 3, '#ffd23f');
        p.rect(11, 9, 4, 8, '#4ef0ff');
      } else { // asteroide
        p.ellipse(13, 13, 11, 9, '#8a7a6e').ellipse(11, 11, 8, 6, '#a08e80');
        p.circle(9, 13, 2, '#6a5c52').circle(17, 9, 2, '#6a5c52').circle(16, 17, 1, '#6a5c52');
      }
    }],
    explosive: [18, 26, 1, (p) => { // bombola di carburante
      p.rect(3, 4, 12, 20, '#ffd23f').rect(3, 4, 2, 20, '#fff08a');
      for (let y = 8; y < 22; y += 6) p.rect(3, y, 12, 2, '#1d1d26');
      p.rect(6, 1, 6, 3, '#e53b3b');
    }],
    bullet: [10, 10, 1, (p) => p.circle(5, 5, 4, '#7dff6b').circle(5, 5, 2, '#eaffd8')],
    special: [24, 24, 1, (p) => { // meteora
      p.circle(12, 12, 9, '#ff8a3c').circle(13, 13, 8, '#8a5a44');
      p.circle(10, 11, 2, '#6a3f30').circle(15, 15, 2, '#6a3f30').px(16, 10, '#6a3f30');
      p.rect(6, 6, 3, 2, '#ffd27a');
    }],
  },

  desert: {
    walker: [32, 20, 2, (p, i) => { // scorpione
      p.ellipse(17, 14, 8, 3, '#c27a2c').ellipse(17, 13, 6, 2, '#e09a4a');
      p.circle(26, 12, 2, '#c27a2c').circle(28, 9, 2, '#c27a2c').circle(28, 6, 2, '#c27a2c');
      p.circle(26, 3, 2, '#c27a2c').px(24, 3, '#3a1d0e').px(23, 4, '#3a1d0e');
      p.circle(6, 13, 3, '#c27a2c').rect(2, 11, 3, 2, '#c27a2c').rect(2, 15, 3, 1, '#c27a2c');
      p.px(10, 12, OUT).px(12, 12, OUT);
      const o = i ? 1 : 0;
      for (let k = 0; k < 3; k++) p.rect(12 + k * 4 + o, 17, 1, 2, '#8a5418');
    }],
    flyer: [32, 22, 2, (p, i) => { // avvoltoio
      p.ellipse(16, 12, 7, 4, '#4a3428').circle(7, 9, 3, '#e8a090');
      p.poly([[4, 9], [1, 11], [5, 11]], '#d8c070').px(6, 8, OUT);
      p.rect(9, 10, 4, 2, '#f0e6d0');
      p.poly([[21, 12], [31, 10], [30, 15]], '#4a3428');
      if (i === 0) p.poly([[12, 10], [20, 1], [25, 10]], '#5e4434');
      else p.poly([[12, 13], [21, 21], [25, 13]], '#5e4434');
    }],
    shooter: [26, 24, 2, (p, i) => { // serpente che sputa veleno
      p.ellipse(14, 19, 10, 4, '#6aa83a').ellipse(14, 18, 7, 2, '#8cc858');
      for (let x = 7; x < 22; x += 4) p.rect(x, 18, 2, 1, '#3f6a20');
      p.rect(9, 8, 5, 10, '#6aa83a').rect(9, 8, 2, 10, '#8cc858');
      p.ellipse(8, 7, 5, 3, '#6aa83a').px(6, 6, '#ffd23f').px(6, 5, OUT);
      if (i) p.rect(2, 7, 3, 2, '#c43a3a');
      else p.rect(2, 8, 2, 1, '#c43a3a');
    }],
    obstacle: [26, 24, 2, (p, i) => {
      if (i === 0) { // roccia
        p.ellipse(13, 16, 11, 7, '#b89a76').ellipse(11, 14, 8, 5, '#d0b48e');
        p.rect(6, 19, 15, 2, '#8a6e52').px(16, 12, '#8a6e52');
      } else { // anfora
        p.ellipse(13, 15, 7, 8, '#c4622d').rect(10, 3, 6, 6, '#c4622d').rect(9, 2, 8, 2, '#a84e22');
        p.rect(6, 6, 2, 6, '#a84e22').rect(18, 6, 2, 6, '#a84e22');
        p.rect(7, 13, 12, 2, '#2f6fd6').rect(9, 9, 2, 10, '#e07a40');
      }
    }],
    explosive: [20, 24, 1, (p) => { // barile di polvere da sparo
      p.ellipse(10, 13, 8, 10, '#8a5a34').rect(3, 6, 14, 1, '#3a2a20').rect(3, 19, 14, 1, '#3a2a20');
      p.rect(5, 5, 2, 15, '#a8774f');
      p.line(12, 3, 15, 0, '#d8c070').px(15, 0, '#ff6a2a').px(16, 0, '#ffd23f');
    }],
    bullet: [10, 8, 1, (p) => p.ellipse(5, 4, 4, 3, '#9af04a').px(4, 3, '#eaffd8')],
  },

  // Bologna: si corre (e si mangia) sotto i portici
  colli: {
    walker: [30, 22, 2, (p, i) => { // cinghiale
      p.ellipse(17, 11, 11, 7, '#6a4a34').ellipse(16, 9, 9, 4, '#84604a').rect(12, 3, 13, 2, '#3a2418').rect(15, 2, 7, 1, '#3a2418');
      p.ellipse(7, 12, 5, 5, '#6a4a34').rect(1, 12, 5, 5, '#c08a7a').rect(1, 13, 1, 2, OUT).rect(3, 13, 1, 2, OUT).rect(4, 16, 3, 1, '#ffffff').rect(5, 14, 1, 2, '#ffffff');
      p.poly([[8, 7], [11, 2], [13, 8]], '#4a3022').rect(7, 9, 2, 3, OUT).line(5, 8, 8, 9, OUT);
      p.rect(27, 7, 2, 2, '#3a2418').rect(28, 5, 1, 2, '#3a2418');
      for (const x of i ? [9, 14, 20, 25] : [11, 13, 22, 24]) p.rect(x, 16, 3, 5, '#4a3022').rect(x, 20, 3, 1, OUT);
    }],
    flyer: [28, 22, 2, (p, i) => { // ape
      if (i === 0) p.ellipse(15, 4, 4, 4, '#e4f4ff').ellipse(21, 5, 3, 4, '#c8e4f6');
      else p.ellipse(17, 8, 7, 2, '#e4f4ff').ellipse(22, 9, 4, 2, '#c8e4f6');
      p.ellipse(15, 13, 10, 6, '#ffcf3a').ellipse(13, 10, 6, 2, '#ffe68a').rect(14, 7, 3, 13, '#3a2a1c').rect(20, 9, 3, 9, '#3a2a1c').poly([[24, 11], [27, 13], [24, 15]], '#3a2a1c');
      p.rect(7, 10, 3, 4, OUT).px(7, 10, '#ffffff').line(5, 8, 9, 9, OUT).rect(7, 16, 4, 1, OUT).line(8, 7, 5, 3, OUT).line(11, 7, 10, 3, OUT);
    }],
    shooter: [30, 28, 2, (p, i) => { // botte di Pignoletto che lancia acini d'uva
      p.ellipse(15, 16, 12, 11, '#a86a3a').rect(5, 8, 20, 17, '#a86a3a').ellipse(11, 14, 6, 8, '#c4864e');
      for (const x of [9, 15, 21]) p.rect(x, 7, 1, 19, '#7a4824');
      p.rect(4, 10, 23, 2, '#8a93a3').rect(4, 21, 23, 2, '#8a93a3');
      p.ellipse(15, 6, 9, 2, '#6a3a1c');
      for (const [x, y] of [[9, 5], [14, 4], [19, 5], [12, 3], [17, 3]]) p.circle(x, y - (i ? 1 : 0), 2, x % 2 ? '#7a3a9a' : '#9a5ab8').px(x - 1, y - 1 - (i ? 1 : 0), '#d8a8ec');
      p.rect(8, 14, 3, 4, OUT).rect(17, 14, 3, 4, OUT).px(8, 14, '#ffffff').px(17, 14, '#ffffff').line(6, 12, 10, 13, OUT).line(20, 12, 16, 13, OUT).rect(11, i ? 19 : 20, 5, i ? 2 : 1, OUT);
      p.rect(5, 25, 5, 3, '#5a3418').rect(20, 25, 5, 3, '#5a3418');
    }],
    obstacle: [26, 26, 2, (p, i) => {
      if (i === 0) { // cassetta piena d'uva
        for (const [x, y] of [[5, 7], [10, 5], [15, 6], [20, 7], [7, 10], [13, 9], [18, 10]]) p.circle(x, y, 3, (x + y) % 2 ? '#7a3a9a' : '#a8c84a').px(x - 1, y - 1, '#f4e8ff');
        p.rect(12, 0, 2, 4, '#5a8a3a').rect(14, 1, 5, 2, '#74b452');
        p.rect(1, 12, 24, 14, '#c89a5e').rect(1, 12, 24, 1, '#ecc68c').rect(1, 16, 24, 1, '#8a5e30').rect(1, 21, 24, 1, '#8a5e30').rect(1, 12, 3, 14, '#a8763e').rect(22, 12, 3, 14, '#a8763e');
      } else { // catasta di legna
        for (const [x, y] of [[6, 20], [19, 20], [12, 11]]) p.disc(x, y, 5, '#7a4e2c').disc(x, y, 4, '#e0b47a').ring(x, y, 1, 2, '#b8864e').px(x, y, '#8a5e30');
        p.rect(10, 5, 5, 1, '#6fae48');
      }
    }],
    explosive: [20, 28, 1, (p) => { // damigiana di vino agitata
      p.rect(8, 4, 5, 8, '#5f9a6a').disc(10, 17, 9, '#5f9a6a').ellipse(7, 13, 3, 3, '#a8d8a8');
      p.rect(7, 1, 7, 4, '#d8b070').rect(1, 18, 18, 8, '#c89a5e').rect(1, 18, 18, 1, '#ecc68c');
      for (let x = 2; x < 18; x += 4) p.rect(x, 19, 2, 3, '#a8763e').rect(x + 2, 22, 2, 3, '#a8763e');
      p.px(4, 1, '#f4ffc8').px(16, 0, '#f4ffc8').px(17, 3, '#ffffff').px(3, 5, '#ffffff');
    }],
    bullet: [12, 12, 1, (p) => p.circle(6, 6, 4, '#7a3a9a').circle(5, 5, 2, '#a868c8').px(4, 4, '#f0d0ff').rect(6, 1, 1, 2, '#5a8a3a')], // acino
    special: [30, 30, 1, (p) => { // rotoballa di fieno
      p.disc(15, 15, 13, '#c4923a').disc(15, 15, 11, '#ecc45c').ring(15, 15, 7, 8, '#c4923a').ring(15, 15, 3, 4, '#c4923a').rect(14, 14, 3, 3, '#a87428');
      for (const [x, y] of [[8, 7], [22, 9], [20, 22], [7, 20], [15, 5]]) p.rect(x, y, 3, 1, '#ffe6a0');
    }],
  },
  bologna: {
    walker: [26, 22, 2, (p, i) => { // tortellino che cammina
      p.ring(13, 11, 4, 8, '#f2cf7a').ellipse(13, 15, 9, 3, '#f2cf7a').poly([[8, 5], [13, 0], [19, 5], [13, 8]], '#ffe4a0').ellipse(12, 5, 4, 1, '#fff2c8');
      p.ellipse(13, 17, 7, 1, '#d8a850').rect(19, 8, 2, 6, '#d8a850').rect(11, 9, 5, 5, '#c89040');
      p.rect(7, 9, 2, 3, OUT).rect(12, 9, 2, 3, OUT).line(6, 7, 8, 8, OUT).line(14, 7, 12, 8, OUT).rect(8, 14, 5, 1, OUT);
      const f = i ? [6, 17] : [8, 15];
      p.rect(f[0], 18, 4, 3, '#b8442e').rect(f[1], 18, 4, 3, '#b8442e');
    }],
    flyer: [32, 24, 2, (p, i) => { // fetta di mortadella con le ali
      if (i === 0) p.poly([[8, 11], [0, 1], [11, 6]], '#ffffff').poly([[22, 11], [31, 1], [20, 6]], '#ffffff');
      else p.poly([[8, 11], [0, 19], [10, 16]], '#ffffff').poly([[22, 11], [31, 19], [21, 16]], '#ffffff');
      p.disc(15, 12, 9, '#c8606a').disc(15, 12, 8, '#f49aa4');
      for (const [x, y] of [[10, 7], [18, 6], [20, 14], [12, 17], [16, 18]]) p.rect(x, y, 2, 2, '#fff0ec');
      p.rect(14, 5, 1, 1, '#6aa84a').rect(21, 11, 1, 1, '#6aa84a').rect(9, 14, 1, 1, '#6aa84a');
      p.rect(10, 10, 2, 3, OUT).rect(16, 10, 2, 3, OUT).rect(12, 15, 4, 1, OUT);
    }],
    shooter: [30, 26, 2, (p, i) => { // pentola di ragù che lancia polpette
      p.rect(4, 10, 22, 14, '#9aa3b4').rect(4, 10, 4, 14, '#d0d8e4').rect(22, 10, 4, 14, '#6a7384').rect(3, 9, 24, 2, '#d0d8e4');
      p.rect(0, 13, 4, 3, '#4a4e5c').rect(26, 13, 4, 3, '#4a4e5c');
      p.rect(6, i ? 6 : 7, 18, 3, '#c43a22').circle(10, i ? 5 : 7, 2, '#e0583a').circle(18, i ? 4 : 7, 3, '#e0583a').px(17, i ? 3 : 6, '#ffb08a');
      if (i) p.rect(8, 1, 2, 2, '#e0583a').rect(21, 0, 2, 2, '#c43a22');
      p.rect(8, 14, 3, 3, OUT).rect(15, 14, 3, 3, OUT).line(7, 12, 10, 13, OUT).line(18, 12, 15, 13, OUT).rect(10, 20, 6, 1, OUT);
      p.rect(6, 23, 18, 3, '#ff9a3c').rect(9, 23, 3, 2, '#ffd23f').rect(17, 23, 3, 2, '#ffd23f');
    }],
    obstacle: [26, 28, 2, (p, i) => {
      if (i === 0) { // fittone di pietra, con la catena
        p.rect(7, 8, 12, 19, '#cfc0a8').rect(7, 8, 3, 19, '#efe4d0').rect(16, 8, 3, 19, '#a08e76').ellipse(13, 7, 6, 5, '#cfc0a8').ellipse(11, 5, 3, 2, '#efe4d0');
        p.rect(6, 12, 14, 2, '#a08e76').rect(4, 24, 18, 4, '#b4a28a');
        for (const [x, y] of [[1, 15], [3, 17], [5, 18], [20, 18], [22, 17], [24, 15]]) p.rect(x, y, 2, 2, '#4a4e5c');
      } else { // forma di parmigiano con lo spicchio tagliato
        p.rect(2, 12, 22, 13, '#d89a34').ellipse(13, 12, 11, 4, '#f6d888').ellipse(13, 25, 11, 2, '#b87820').rect(2, 13, 3, 11, '#f0b850');
        p.poly([[13, 12], [20, 15], [20, 26], [13, 22]], '#fbe8b0').poly([[13, 12], [13, 22], [9, 26], [9, 16]], '#f0d080');
        for (const [x, y] of [[15, 16], [17, 20], [11, 18]]) p.px(x, y, '#d8b060');
        for (const x of [4, 6, 22]) p.rect(x, 18, 1, 3, '#a86a18');
      }
    }],
    explosive: [18, 30, 1, (p) => { // bottiglia di lambrusco agitata
      p.rect(7, 4, 5, 9, '#3a5a34').poly([[7, 11], [12, 11], [16, 17], [3, 17]], '#3a5a34').rect(3, 16, 13, 13, '#3a5a34').rect(4, 16, 2, 12, '#6a9a5a');
      p.rect(6, 1, 7, 4, '#d8b070').rect(6, 6, 7, 1, '#e8c84a');
      p.rect(3, 18, 13, 7, '#f6ecd8').rect(6, 20, 7, 3, '#8a1e4a').rect(3, 18, 13, 1, '#8a1e4a');
      p.px(4, 1, '#ff9ac0').px(14, 0, '#ff9ac0').px(15, 3, '#ffd0e0').px(3, 4, '#ffd0e0');
    }],
    bullet: [12, 12, 1, (p) => p.circle(6, 6, 5, '#a8442c').circle(5, 5, 3, '#c8603e').px(4, 3, '#ffb08a').rect(7, 8, 2, 1, '#7a2c1c')], // polpetta
    special: [30, 30, 1, (p) => { // mortadella intera che rotola
      p.disc(15, 15, 13, '#b04a54').disc(15, 15, 11, '#f49aa4').disc(13, 12, 7, '#fab0b8');
      for (const [x, y] of [[9, 8], [19, 7], [22, 15], [17, 21], [9, 20], [14, 14], [7, 14]]) p.rect(x, y, 3, 2, '#fff0ec');
      for (const [x, y] of [[14, 6], [20, 19], [11, 17], [18, 12]]) p.rect(x, y, 2, 2, '#6aa84a');
    }],
  },

  medina: {
    walker: [28, 20, 2, (p, i) => { // gatto arrabbiato
      p.ellipse(16, 12, 8, 4, '#e8913a').rect(10, 9, 10, 1, '#b8662a').rect(13, 13, 1, 3, '#b8662a').rect(18, 12, 1, 3, '#b8662a');
      p.circle(6, 9, 4, '#e8913a').poly([[3, 6], [3, 2], [6, 5]], '#e8913a').poly([[7, 5], [10, 2], [10, 6]], '#e8913a');
      p.px(4, 8, '#7dff6b').px(7, 8, '#7dff6b').rect(5, 11, 2, 1, '#ff9fb0');
      p.line(24, 11, 27, 4 + (i ? 1 : 0), '#e8913a');
      const lx = i ? [10, 19] : [12, 21];
      p.rect(lx[0], 15, 2, 4, '#b8662a').rect(lx[1], 15, 2, 4, '#b8662a');
    }],
    flyer: [22, 18, 2, (p, i) => { // piccione
      p.ellipse(12, 10, 6, 4, '#9aa0b0').circle(6, 7, 3, '#8a90a0').rect(5, 9, 4, 2, '#5fbf9f');
      p.poly([[3, 7], [1, 8], [3, 8]], '#e8a060').px(5, 6, '#ff6a2a');
      p.poly([[17, 10], [21, 8], [21, 12]], '#6a7080');
      if (i === 0) p.poly([[9, 8], [14, 1], [17, 8]], '#b0b6c4');
      else p.poly([[9, 11], [15, 17], [17, 11]], '#b0b6c4');
    }],
    shooter: [26, 24, 2, (p, i) => { // lanciafuochi d'artificio
      p.rect(4, 18, 18, 5, '#8a5a34').rect(4, 18, 18, 1, '#a8774f');
      p.poly([[7, 18], [3, 4], [9, 2], [13, 17]], '#3a6ee8');
      p.poly([[5, 9], [10, 8], [11, 11], [6, 12]], '#ffd23f');
      p.rect(2, 1, 8, 3, '#e53b3b');
      if (i) for (const [x, y] of [[1, 0], [5, 0], [9, 1], [3, 2]]) p.px(x, y, '#ffffff');
    }],
    obstacle: [26, 22, 2, (p, i) => {
      if (i === 0) { // cassetta di arance
        p.rect(2, 9, 22, 12, '#b07a4a');
        for (let x = 2; x < 24; x += 6) p.rect(x, 9, 1, 12, '#8a5a34');
        p.rect(2, 14, 22, 1, '#8a5a34');
        for (let x = 5; x < 22; x += 5) p.circle(x, 7, 3, '#ff8a1c');
        p.px(6, 5, '#ffd08a').px(16, 5, '#ffd08a');
      } else { // vaso
        p.ellipse(13, 14, 9, 7, '#c4622d').rect(8, 3, 10, 5, '#c4622d').rect(7, 2, 12, 2, '#a84e22');
        p.rect(5, 13, 16, 2, '#2f6fd6').rect(7, 10, 2, 9, '#e07a40');
      }
    }],
    explosive: [20, 26, 1, (p) => { // bombola del gas
      p.rect(3, 6, 14, 18, '#e8603a').ellipse(10, 6, 7, 3, '#e8603a').rect(3, 6, 3, 18, '#ff8a60');
      p.rect(8, 1, 4, 3, '#9aa3ad').rect(3, 20, 14, 1, '#a8401e');
      p.rect(7, 11, 6, 5, '#f4f4f4').rect(9, 12, 2, 3, '#e53b3b');
    }],
    bullet: [12, 8, 1, (p) => { // razzo
      p.rect(3, 2, 8, 4, '#e53b3b').poly([[0, 4], [3, 1], [3, 7]], '#ffd23f').rect(10, 3, 2, 2, '#ffd23f');
    }],
  },

  sea: {
    walker: [28, 18, 2, (p, i) => { // granchio
      p.ellipse(14, 12, 9, 5, '#e8503a').ellipse(14, 10, 6, 2, '#ff7a5c');
      p.line(10, 7, 10, 4, '#e8503a').line(17, 7, 17, 4, '#e8503a');
      p.rect(9, 3, 3, 2, '#ffffff').px(10, 3, OUT).rect(16, 3, 3, 2, '#ffffff').px(17, 3, OUT);
      const up = i ? 2 : 0;
      p.circle(3, 8 - up, 3, '#e8503a').px(1, 6 - up, '#1b1326').circle(25, 8 - (2 - up), 3, '#e8503a');
      for (let k = 0; k < 3; k++) p.line(8 + k * 6, 16, 8 + k * 6 + (i ? 1 : -1), 17, '#a8301e');
    }],
    flyer: [32, 18, 2, (p, i) => { // gabbiano
      p.ellipse(16, 10, 8, 3, '#f4f4f4').circle(8, 8, 3, '#f4f4f4');
      p.poly([[5, 8], [1, 9], [5, 10]], '#ffcf3a').px(7, 7, OUT);
      p.poly([[23, 9], [30, 8], [29, 12]], '#c8ced8');
      if (i === 0) p.poly([[12, 9], [19, 1], [26, 1], [21, 9]], '#9aa6b8').rect(24, 1, 3, 2, OUT);
      else p.poly([[12, 11], [20, 17], [27, 17], [21, 11]], '#9aa6b8').rect(25, 16, 3, 2, OUT);
    }],
    shooter: [26, 26, 2, (p, i) => { // polpo che spara inchiostro
      p.ellipse(14, 9, 9, 8, '#c04fd0').ellipse(15, 6, 5, 3, '#e58af0');
      p.circle(9, 10, 2, '#ffffff').px(8, 10, OUT).circle(16, 10, 2, '#ffffff').px(15, 10, OUT);
      p.circle(5, 14, i ? 3 : 2, '#9a35ad');
      for (let k = 0; k < 5; k++) {
        const x = 7 + k * 4;
        p.line(x, 16, x + ((k + i) % 2 ? 2 : -2), 24, '#c04fd0');
      }
    }],
    obstacle: [22, 30, 2, (p, i) => {
      if (i === 0) { // boa
        p.ellipse(11, 22, 9, 6, '#e53b3b').rect(4, 21, 15, 3, '#f4f4f4');
        p.rect(9, 6, 4, 14, '#f4f4f4').rect(9, 10, 4, 3, '#e53b3b').rect(9, 16, 4, 3, '#e53b3b');
        p.circle(11, 4, 3, '#ffd23f');
      } else { // scoglio
        p.ellipse(11, 22, 10, 8, '#4a5866').ellipse(9, 19, 6, 5, '#62727f').rect(1, 27, 21, 2, '#ffffff');
      }
    }],
    explosive: [24, 24, 1, (p) => { // mina marina
      p.circle(12, 12, 8, '#3a3f4a').circle(10, 10, 4, '#555c6a');
      for (let k = 0; k < 8; k++) {
        const a = (k * Math.PI) / 4;
        p.rect(Math.round(11 + Math.cos(a) * 10), Math.round(11 + Math.sin(a) * 10), 2, 2, '#9aa3ad');
      }
      p.circle(12, 12, 2, '#ff3048');
    }],
    bullet: [10, 10, 1, (p) => p.circle(5, 5, 4, '#1b1430').px(4, 3, '#6a5a8a')],
    special: [46, 26, 1, (p) => { // squalo
      p.ellipse(22, 15, 18, 7, '#7d8ea0').ellipse(22, 18, 14, 4, '#e8eef4');
      p.poly([[22, 9], [28, 0], [30, 9]], '#7d8ea0').poly([[38, 14], [45, 7], [44, 21]], '#7d8ea0');
      p.px(9, 12, OUT).rect(5, 17, 9, 2, '#ffffff').rect(5, 18, 9, 1, '#c43a3a');
      for (let x = 15; x < 22; x += 2) p.px(x, 13, '#5c6c80');
    }],
  },

  dolomiti: {
    walker: [24, 22, 2, (p, i) => { // marmotta
      p.ellipse(13, 13, 8, 7, '#8a6440').ellipse(13, 15, 5, 4, '#c8a47a');
      p.circle(7, 7, 4, '#8a6440').circle(5, 4, 1, '#6a4a2c').circle(10, 4, 1, '#6a4a2c');
      p.px(6, 6, OUT).rect(3, 8, 2, 1, '#3a2a20').rect(4, 10, 2, 2, '#ffffff');
      const lx = i ? [7, 15] : [9, 17];
      p.rect(lx[0], 19, 3, 2, '#6a4a2c').rect(lx[1], 19, 3, 2, '#6a4a2c');
    }],
    flyer: [36, 22, 2, (p, i) => { // aquila
      p.ellipse(18, 12, 8, 4, '#5a3a22').circle(8, 9, 3, '#f0ece0');
      p.poly([[5, 9], [1, 11], [5, 12]], '#ffcf3a').px(7, 8, OUT);
      p.poly([[24, 12], [35, 10], [34, 15]], '#f0ece0');
      if (i === 0) p.poly([[12, 10], [20, 0], [30, 2], [24, 10]], '#6e4a2e');
      else p.poly([[12, 13], [21, 21], [30, 20], [24, 13]], '#6e4a2e');
    }],
    shooter: [32, 30, 2, (p, i) => { // cannone sparaneve
      p.line(10, 29, 14, 18, '#5a6170').line(22, 29, 17, 18, '#5a6170');
      p.rect(9, 10, 18, 10, '#e0e8f0').rect(9, 10, 18, 2, '#ffffff');
      p.rect(9, 14, 18, 2, '#e53b3b').ellipse(26, 15, 4, 6, '#9aa6b8');
      p.rect(2, 12, 8, 6, '#c8d2de').rect(1, 11, 2, 8, '#5a6170');
      if (i) for (const [x, y] of [[0, 9], [0, 20], [2, 8]]) p.rect(x, y, 2, 2, '#ffffff');
    }],
    obstacle: [24, 30, 2, (p, i) => {
      if (i === 0) { // pupazzo di neve
        p.circle(12, 22, 7, '#ffffff').circle(12, 11, 5, '#ffffff').rect(6, 25, 13, 2, '#d6e4f5');
        p.px(10, 10, OUT).px(13, 10, OUT).rect(6, 12, 5, 1, '#ff8a1c');
        p.rect(8, 4, 8, 2, '#2a2a38').rect(9, 1, 6, 3, '#2a2a38').rect(7, 16, 10, 2, '#e53b3b');
      } else { // roccia innevata
        p.ellipse(12, 22, 11, 7, '#7a8494').ellipse(11, 18, 9, 4, '#ffffff').rect(4, 26, 17, 2, '#5c6474');
      }
    }],
    explosive: [20, 26, 1, (p) => { // cassa di dinamite
      p.rect(2, 8, 16, 16, '#c43a3a').rect(2, 8, 16, 2, '#e85a5a');
      p.rect(5, 13, 10, 5, '#f4f4f4').rect(6, 14, 1, 3, '#c43a3a').rect(9, 14, 2, 3, '#c43a3a').rect(13, 14, 1, 3, '#c43a3a');
      p.ellipse(10, 7, 9, 2, '#ffffff');
    }],
    bullet: [10, 10, 1, (p) => p.circle(5, 5, 4, '#ffffff').circle(6, 6, 2, '#d6e4f5')],
    special: [30, 30, 1, (p) => { // palla di neve gigante
      p.circle(15, 15, 13, '#ffffff').circle(17, 17, 10, '#e6eefa');
      p.rect(9, 8, 3, 2, '#7a8494').rect(18, 20, 2, 2, '#7a8494').line(20, 9, 23, 6, '#6a4a2c');
      p.rect(7, 7, 2, 2, '#ffffff');
    }],
  },
  sport: {
    walker: [22, 22, 2, (p, i) => { // pallone da calcio arrabbiato che rotola
      p.circle(11, 11, 9, '#f4f4f4');
      const patches = i ? [[11, 3], [3, 13], [18, 14], [11, 19]] : [[6, 4], [17, 6], [12, 18], [3, 16]];
      for (const [x, y] of patches) p.circle(x, y, 2, '#2a2a38');
      p.rect(4, 8, 4, 4, '#ffffff').rect(11, 8, 4, 4, '#ffffff');
      p.rect(4, 9, 2, 2, OUT).rect(11, 9, 2, 2, OUT);
      p.line(4, 6, 8, 7, OUT).line(11, 7, 15, 6, OUT);
    }],
    flyer: [28, 22, 2, (p, i) => { // pallone da pallavolo con le ali
      if (i === 0) p.poly([[14, 11], [22, 1], [27, 4], [20, 12]], '#ffffff');
      else p.poly([[14, 13], [22, 21], [27, 18], [20, 12]], '#ffffff');
      p.circle(11, 12, 8, '#ffd23f');
      p.ellipse(11, 12, 3, 8, '#3a7fd0').rect(3, 11, 16, 2, '#f4f4f4');
      p.rect(7, 6, 2, 2, '#fff6c8');
      p.rect(5, 10, 2, 2, OUT);
    }],
    shooter: [30, 26, 2, (p, i) => { // sparapalline da tennis
      p.rect(6, 22, 3, 3, '#3a3a48').rect(20, 22, 3, 3, '#3a3a48');
      p.rect(4, 8, 22, 14, '#3f8a4a').rect(4, 8, 22, 2, '#5ec06c').rect(4, 19, 22, 3, '#2f6a38');
      p.rect(9, 2, 14, 7, '#2f6a38').rect(10, 3, 12, 4, '#d4f04a');
      p.rect(0, 12, 6, 6, '#5a6170').rect(0, 12, 6, 1, '#8a93a6');
      p.rect(14, 12, 8, 4, '#f4f4f4').px(16, 13, '#3f8a4a');
      if (i) p.rect(0, 10, 2, 2, '#ffffff').rect(0, 18, 2, 2, '#ffffff');
    }],
    obstacle: [24, 28, 2, (p, i) => {
      if (i === 0) { // ostacolo da atletica
        p.rect(3, 10, 2, 17, '#5a6170').rect(19, 10, 2, 17, '#5a6170');
        p.rect(1, 25, 6, 2, '#3a3a48').rect(17, 25, 6, 2, '#3a3a48');
        p.rect(1, 6, 22, 6, '#f4f4f4');
        for (let x = 1; x < 23; x += 8) p.rect(x, 6, 4, 6, '#e53b3b');
      } else { // borsone della palestra
        p.ellipse(12, 21, 11, 6, '#3a7fd0').rect(2, 20, 21, 2, '#24548e');
        p.rect(4, 17, 16, 1, '#ffd23f').ellipse(12, 15, 6, 3, '#2a2a38').ellipse(12, 15, 4, 1, '#3a7fd0');
      }
    }],
    explosive: [20, 26, 1, (p) => { // bottiglia di gassosa agitata
      p.rect(8, 1, 4, 3, '#e53b3b');
      p.rect(7, 4, 6, 4, '#7ad8a0').rect(4, 8, 12, 16, '#7ad8a0').rect(4, 8, 3, 16, '#bff2d4');
      p.rect(4, 13, 12, 6, '#f4f4f4').rect(7, 15, 6, 2, '#e53b3b');
      for (const [x, y] of [[11, 10], [13, 21], [9, 22], [12, 6]]) p.px(x, y, '#ffffff');
    }],
    bullet: [10, 10, 1, (p) => { // pallina da tennis
      p.circle(5, 5, 4, '#d4f04a').line(2, 2, 4, 6, '#ffffff').line(5, 7, 8, 4, '#ffffff');
    }],
  },

  // Sottoterra, Resti romani
  roman: {
    walker: [22, 28, 2, (p, i) => { // legionario in miniatura con lo scudo
      p.poly([[10, 0], [14, 0], [16, 4], [8, 4]], '#d83a2e'); // cresta
      p.ellipse(12, 7, 5, 4, '#d8b04a').rect(7, 7, 10, 2, '#b08a30');
      p.rect(8, 9, 7, 4, '#f0c8a0').px(9, 10, OUT).rect(9, 12, 3, 1, '#b07a5a');
      p.rect(8, 13, 9, 8, '#c83a2e').rect(8, 13, 9, 2, '#d8b04a').rect(8, 18, 9, 1, '#b08a30');
      p.rect(1, 11, 8, 12, '#c83a2e').rect(1, 11, 8, 1, '#d8b04a').rect(1, 22, 8, 1, '#d8b04a');
      p.circle(5, 17, 2, '#d8b04a');
      const lx = i ? [9, 14] : [10, 13];
      p.rect(lx[0], 21, 2, 5, '#f0c8a0').rect(lx[1], 21, 2, 5, '#f0c8a0');
      p.rect(lx[0], 26, 3, 2, '#6a4a2c').rect(lx[1], 26, 3, 2, '#6a4a2c');
    }],
    flyer: [26, 16, 2, (p, i) => { // pipistrello (contorno chiaro: le grotte sono buie)
      p.ellipse(13, 8, 4, 4, '#3a2a3e').poly([[10, 4], [10, 1], [12, 4]], '#3a2a3e').poly([[14, 4], [16, 1], [16, 4]], '#3a2a3e');
      p.px(11, 7, '#ff3b3b').px(14, 7, '#ff3b3b').px(12, 10, '#ffffff').px(14, 10, '#ffffff');
      if (i === 0) {
        p.poly([[9, 6], [0, 1], [2, 6], [0, 10], [9, 10]], '#5a4060');
        p.poly([[17, 6], [26, 1], [24, 6], [26, 10], [17, 10]], '#5a4060');
      } else {
        p.poly([[9, 7], [1, 14], [4, 12], [6, 15], [9, 11]], '#5a4060');
        p.poly([[17, 7], [25, 14], [22, 12], [20, 15], [17, 11]], '#5a4060');
      }
    }, { outline: '#a89ab0' }],
    shooter: [34, 26, 2, (p, i) => { // catapulta romana
      p.rect(2, 18, 30, 4, '#8a5a34').rect(2, 18, 30, 1, '#a8774f');
      p.circle(7, 22, 3, '#5a3a22').circle(27, 22, 3, '#5a3a22').px(7, 22, '#a8774f').px(27, 22, '#a8774f');
      p.rect(20, 8, 3, 11, '#6e4a2c').rect(16, 8, 11, 2, '#6e4a2c');
      if (i) {
        p.line(21, 17, 6, 3, '#a8774f').line(22, 17, 7, 3, '#a8774f');
        p.ellipse(5, 3, 4, 2, '#6e4a2c');
      } else {
        p.line(21, 17, 30, 6, '#a8774f').line(22, 17, 31, 6, '#a8774f');
        p.ellipse(31, 6, 3, 2, '#6e4a2c').circle(31, 4, 2, '#9a9088');
      }
    }],
    obstacle: [24, 28, 2, (p, i) => {
      if (i === 0) { // colonna spezzata
        p.rect(5, 8, 14, 18, '#e6d6b4');
        for (let x = 7; x < 18; x += 3) p.rect(x, 8, 1, 18, '#c9b48e');
        p.poly([[5, 8], [8, 3], [12, 6], [15, 2], [19, 8]], '#e6d6b4');
        p.rect(3, 24, 18, 4, '#c9b48e').rect(3, 24, 18, 1, '#f4ead4');
      } else { // busto di marmo
        p.rect(6, 22, 12, 6, '#c9b48e').rect(6, 22, 12, 1, '#f4ead4');
        p.ellipse(12, 18, 8, 4, '#f4ead4');
        p.circle(12, 9, 6, '#f4ead4').rect(8, 3, 9, 3, '#e6d6b4');
        for (const x of [7, 10, 13, 16]) p.circle(x, 4, 1, '#c9b48e');
        p.px(10, 9, '#c9b48e').px(14, 9, '#c9b48e').rect(11, 13, 3, 1, '#c9b48e').rect(17, 8, 1, 4, '#c9b48e');
      }
    }],
    explosive: [20, 26, 1, (p) => { // orcio d'olio con la fiamma
      p.ellipse(10, 16, 8, 9, '#c4622d').rect(7, 4, 6, 4, '#c4622d').rect(6, 3, 8, 2, '#a84e22');
      p.rect(4, 13, 12, 2, '#3a2a20').rect(5, 10, 2, 10, '#e07a40');
      p.ellipse(10, 2, 2, 2, '#ff9a3c').px(10, 0, '#ffd23f');
    }],
    bullet: [10, 10, 1, (p) => p.circle(5, 5, 4, '#9a9088').circle(4, 4, 2, '#c8beb4')], // palla di pietra
  },

  // Sottoterra, Metropolitana
  metro: {
    walker: [24, 24, 2, (p, i) => { // valigia col trolley che corre
      p.rect(9, 0, 2, 8, '#5a6170').rect(15, 0, 2, 8, '#5a6170').rect(9, 0, 8, 2, '#3a404c');
      p.rect(4, 7, 18, 13, '#2f6fd6').rect(4, 7, 18, 2, '#5a94f0').rect(4, 13, 18, 1, '#1a4aa0');
      p.rect(7, 10, 4, 2, '#ffffff').rect(14, 10, 4, 2, '#ffffff').px(7, 10, OUT).px(14, 10, OUT);
      p.line(7, 8, 10, 9, OUT).line(18, 8, 15, 9, OUT).rect(10, 16, 6, 1, OUT);
      p.circle(i ? 7 : 8, 21, 2, '#2a2a38').circle(i ? 19 : 18, 21, 2, '#2a2a38');
    }],
    flyer: [24, 18, 2, (p, i) => { // giornale che svolazza
      const y = i ? 2 : 0;
      p.poly([[2, 6 - y], [12, 3 + y], [22, 6 - y], [22, 16 - y], [12, 13 + y], [2, 16 - y]], '#ece8dc');
      p.line(12, 3 + y, 12, 13 + y, '#b8b4a8');
      p.rect(4, 7 - y, 6, 2, '#2a2a38').rect(14, 6 + y, 6, 2, '#2a2a38');
      for (let k = 0; k < 3; k++) p.rect(4, 10 - y + k * 2, 6, 1, '#9a968a').rect(14, 9 + y + k * 2, 6, 1, '#9a968a');
    }, { outline: '#8a8a96' }],
    shooter: [24, 32, 2, (p, i) => { // obliteratrice che spara biglietti
      p.rect(5, 26, 14, 6, '#3a404c');
      p.rect(7, 12, 10, 14, '#8a93a3');
      p.rect(2, 2, 20, 12, '#e8b830').rect(2, 2, 20, 2, '#ffd860').rect(2, 12, 20, 2, '#b08a20');
      p.rect(5, 5, 9, 5, '#1d2a1d').rect(6, 6, 2, 1, '#7dff6b').rect(9, 6, 4, 1, '#7dff6b').rect(6, 8, 6, 1, '#7dff6b');
      p.rect(0, 7, 3, 3, '#2a2a38');
      p.circle(18, 7, 2, i ? '#ff3048' : '#7dff6b');
    }],
    obstacle: [24, 28, 2, (p, i) => {
      if (i === 0) { // cartello "pavimento bagnato"
        p.poly([[12, 1], [4, 27], [6, 27], [12, 6], [18, 27], [20, 27]], '#ffd23f');
        p.poly([[12, 2], [5, 25], [19, 25]], '#ffd23f');
        p.poly([[12, 9], [8, 21], [16, 21]], '#2a2a38').poly([[12, 12], [10, 19], [14, 19]], '#ffd23f');
        p.rect(11, 13, 2, 4, '#2a2a38').px(11, 18, '#2a2a38');
      } else { // cestino con le cartacce
        p.rect(5, 8, 14, 19, '#6a7080').rect(5, 8, 14, 2, '#9aa3b4');
        for (let x = 7; x < 18; x += 3) p.rect(x, 11, 1, 15, '#4a5060');
        p.circle(9, 6, 3, '#ece8dc').circle(15, 5, 2, '#e53b3b').rect(11, 3, 3, 4, '#ece8dc');
      }
    }],
    explosive: [16, 28, 1, (p) => { // estintore
      p.rect(3, 8, 10, 19, '#e53b3b').ellipse(8, 8, 5, 3, '#e53b3b').rect(3, 8, 3, 19, '#ff7a7a');
      p.rect(5, 1, 5, 5, '#2a2a38').rect(9, 2, 6, 2, '#2a2a38').line(14, 4, 15, 14, '#2a2a38');
      p.rect(4, 14, 8, 6, '#f4f4f4').rect(6, 16, 4, 2, '#e53b3b');
    }],
    bullet: [14, 8, 1, (p) => { // biglietto
      p.rect(0, 1, 14, 6, '#ece8dc').rect(0, 1, 14, 1, '#ffffff').rect(2, 3, 6, 1, '#2f6fd6').rect(9, 3, 1, 3, '#9a968a');
    }],
  },

  // Sottoterra, Fognature (si va col surf sull'acqua verde)
  sewer: {
    walker: [24, 18, 2, (p, i) => { // melma che striscia
      const s = i ? 1 : 0;
      p.ellipse(12, 12 + s, 10 + s, 5 - s, '#6abf3a').ellipse(12, 10 + s, 7, 3 - s, '#9adf4a');
      p.rect(2, 15, 20, 2, '#4a8f2a');
      p.circle(8, 9 + s, 2, '#ffffff').circle(15, 9 + s, 2, '#ffffff').px(7, 9 + s, OUT).px(14, 9 + s, OUT);
      p.rect(9, 13 + s, 5, 1, '#2a5a1a').px(19, 6, '#9adf4a').px(4, 7 + s, '#c8f08a');
    }],
    flyer: [22, 16, 2, (p, i) => { // mosca
      p.ellipse(12, 10, 6, 3, '#2a3a2a').rect(8, 8, 8, 1, '#3f5a3f').rect(8, 11, 8, 1, '#3f5a3f');
      p.circle(6, 9, 3, '#2a3a2a').circle(5, 8, 2, '#c43a3a').px(4, 7, '#ff8a8a');
      p.line(8, 13, 7, 15, '#2a3a2a').line(12, 13, 12, 15, '#2a3a2a');
      if (i === 0) p.ellipse(13, 4, 5, 3, 'rgba(220,240,255,0.85)');
      else p.ellipse(15, 6, 6, 2, 'rgba(220,240,255,0.85)');
    }, { outline: '#c8e0a8' }],
    shooter: [28, 30, 2, (p, i) => { // tubo che sputa la melma
      p.rect(16, 0, 8, 22, '#7a8494').rect(16, 0, 2, 22, '#9aa3b4').rect(22, 0, 2, 22, '#5c6474');
      p.rect(4, 14, 18, 8, '#7a8494').rect(4, 14, 18, 2, '#9aa3b4').rect(4, 20, 18, 2, '#5c6474');
      p.rect(0, 12, 6, 12, '#5c6474').rect(0, 12, 6, 2, '#7a8494');
      p.rect(14, 22, 12, 8, '#4a5060');
      for (const [x, y] of [[18, 4], [18, 16], [8, 16]]) p.px(x, y, '#3a404c');
      p.rect(0, 15, 2, 6, '#2a3a2a');
      if (i) p.circle(0, 18, 3, '#9adf4a');
      else p.rect(1, 22, 2, 4, '#9adf4a');
    }],
    obstacle: [26, 24, 2, (p, i) => {
      if (i === 0) { // copertone
        p.ellipse(13, 15, 12, 8, '#2a2a30').ellipse(13, 15, 6, 4, '#4a6a4e');
        p.ellipse(13, 12, 11, 4, '#3a3a42');
        for (let k = 0; k < 6; k++) p.rect(3 + k * 4, 9, 2, 2, '#4a4a54');
        p.rect(1, 21, 24, 2, '#9adf4a');
      } else { // cassa di legno che galleggia
        p.rect(3, 6, 20, 15, '#8a5a34').rect(3, 6, 20, 2, '#a8774f');
        p.line(3, 8, 22, 20, '#6e4a2c').line(3, 20, 22, 8, '#6e4a2c');
        p.rect(3, 13, 20, 1, '#6e4a2c').rect(1, 20, 24, 3, '#6abf3a').rect(1, 20, 24, 1, '#9adf4a');
      }
    }],
    explosive: [20, 26, 1, (p) => { // bidone tossico
      p.rect(2, 4, 16, 21, '#e8c020').rect(2, 4, 3, 21, '#ffe060');
      p.rect(2, 8, 16, 1, '#a88a10').rect(2, 20, 16, 1, '#a88a10');
      p.circle(10, 14, 4, '#2a2a38').circle(10, 14, 2, '#e8c020').px(10, 14, '#2a2a38');
      p.rect(4, 0, 6, 5, '#9adf4a').ellipse(7, 1, 3, 1, '#c8f08a');
    }],
    bullet: [10, 10, 1, (p) => p.circle(5, 5, 4, '#6abf3a').circle(4, 4, 2, '#c8f08a')], // spruzzo di melma
    special: [46, 22, 1, (p) => { // alligatore delle fogne
      p.ellipse(26, 13, 16, 6, '#4a7a3a').ellipse(26, 16, 13, 3, '#b8c88a');
      p.poly([[40, 10], [46, 14], [40, 17]], '#4a7a3a');
      p.rect(1, 9, 14, 5, '#4a7a3a').rect(1, 14, 14, 3, '#3a6a2a');
      for (let x = 2; x < 14; x += 3) p.px(x, 14, '#ffffff').px(x + 1, 13, '#ffffff');
      p.circle(13, 7, 2, '#4a7a3a').px(12, 6, '#ffd23f').px(13, 6, OUT);
      for (let x = 18; x < 40; x += 4) p.rect(x, 7, 2, 2, '#3a6a2a');
      p.rect(18, 18, 3, 3, '#3a6a2a').rect(32, 18, 3, 3, '#3a6a2a');
    }],
  },

  // New Ancorvis, Produzione (il laboratorio delle protesi dentali)
  production: {
    walker: [20, 26, 2, (p, i) => { // dente arrabbiato che cammina
      p.ellipse(10, 9, 9, 8, '#f8f8f4').rect(1, 9, 19, 6, '#f8f8f4');
      p.poly([[2, 14], [9, 14], [6, 21]], '#f8f8f4').poly([[11, 14], [18, 14], [14, 21]], '#f8f8f4');
      p.rect(15, 3, 3, 8, '#ffffff').rect(3, 12, 14, 1, '#dcdcd4');
      p.rect(4, 7, 3, 3, OUT).rect(11, 7, 3, 3, OUT).px(4, 7, '#ffffff').px(11, 7, '#ffffff');
      p.line(3, 5, 7, 6, OUT).line(10, 6, 14, 5, OUT).rect(7, 11, 5, 1, OUT);
      const lx = i ? [4, 13] : [5, 12];
      p.rect(lx[0], 21, 2, 3, '#2a2a38').rect(lx[1], 21, 2, 3, '#2a2a38');
      p.rect(lx[0] - 1, 24, 4, 2, '#1f7ae0').rect(lx[1] - 1, 24, 4, 2, '#1f7ae0');
    }],
    flyer: [30, 16, 2, (p, i) => { // manipolo (il trapano del dentista) con l'elica
      p.rect(8, 6, 18, 5, '#c8d0dc').rect(8, 6, 18, 1, '#ffffff').rect(8, 10, 18, 1, '#8a96a6');
      p.rect(22, 6, 2, 5, '#1f7ae0').rect(4, 5, 5, 7, '#9aa8b8').rect(4, 5, 5, 1, '#dfe6ee');
      p.rect(0, 10, 5, 2, '#9aa8b8').rect(0, 12, 2, 3, '#ffd23f');
      p.rect(15, 2, 2, 4, '#5a6170');
      if (i) p.rect(9, 1, 14, 1, '#3a404c');
      else p.rect(13, 1, 6, 1, '#3a404c').px(11, 0, '#3a404c').px(20, 2, '#3a404c');
    }],
    shooter: [30, 30, 2, (p, i) => { // fresatrice che spara corone
      p.rect(2, 24, 26, 6, '#5a6170');
      p.rect(4, 4, 22, 20, '#dfe6ee').rect(4, 4, 22, 2, '#ffffff').rect(24, 4, 2, 20, '#9aa8b8');
      p.rect(7, 8, 12, 12, '#2a3442').rect(8, 9, 10, 10, 'rgba(150,210,255,0.35)');
      p.rect(12, 9, 2, 6, '#c8d0dc').rect(12, 15, 2, 2, '#ffd23f').rect(9, 17, 8, 2, '#f8f8f4');
      p.rect(0, 12, 5, 5, '#9aa8b8').rect(0, 13, 2, 3, '#2a2a38');
      p.rect(20, 8, 4, 2, '#1f7ae0').circle(22, 14, 1, i ? '#ff3048' : '#2fc46a');
    }],
    obstacle: [26, 26, 2, (p, i) => {
      if (i === 0) { // scatola con il logo
        p.rect(2, 8, 22, 17, '#c8965a').rect(2, 8, 22, 3, '#dcae74').rect(12, 8, 2, 6, '#e8d8b0');
        p.ellipse(13, 18, 5, 4, '#ffffff').poly([[8, 18], [11, 18], [10, 23]], '#ffffff').poly([[15, 18], [18, 18], [16, 23]], '#ffffff');
        p.rect(4, 14, 3, 1, '#1f7ae0');
      } else { // modello in gesso della dentatura
        p.rect(3, 20, 20, 5, '#e8e0d0').rect(3, 20, 20, 1, '#f8f4ea');
        p.ellipse(13, 17, 10, 4, '#e88a9a').ellipse(13, 15, 9, 3, '#f4a8b4');
        for (let x = 5; x < 22; x += 3) p.rect(x, 10, 2, 5, '#ffffff').px(x, 10, '#e8e8e0');
      }
    }],
    explosive: [18, 26, 1, (p) => { // tanica di resina infiammabile
      p.rect(2, 6, 14, 19, '#f0f0ea').rect(2, 6, 3, 19, '#ffffff').rect(2, 23, 14, 2, '#c8c8c0');
      p.rect(6, 1, 6, 5, '#1f7ae0').rect(6, 1, 6, 1, '#5aa8ff');
      p.poly([[9, 11], [5, 19], [13, 19]], '#ff7a1c').poly([[9, 14], [7, 18], [11, 18]], '#ffd23f');
    }],
    bullet: [10, 10, 1, (p) => { // corona dentale
      p.ellipse(5, 4, 4, 3, '#f8f8f4').rect(2, 5, 6, 3, '#f8f8f4').px(3, 1, '#ffffff').rect(2, 8, 6, 1, '#ffd23f');
    }],
  },

  // New Ancorvis, Collaudo
  testing: {
    walker: [24, 20, 2, (p, i) => { // dentiera a molla che saltella
      const o = i ? 3 : 1;
      p.ellipse(12, 15, 10, 3, '#f4a8b4').rect(2, 12, 21, 3, '#e88a9a');
      for (let x = 4; x < 21; x += 3) p.rect(x, 10, 2, 3, '#ffffff');
      p.ellipse(12, 6 - o, 10, 3, '#f4a8b4').rect(2, 7 - o, 21, 3, '#e88a9a');
      for (let x = 4; x < 21; x += 3) p.rect(x, 9 - o, 2, 3, '#ffffff');
      p.rect(22, 6, 2, 2, '#9aa3ad').rect(23, 3, 1, 8, '#9aa3ad');
      p.rect(5, 18, 4, 2, '#ff9a3c').rect(15, 18, 4, 2, '#ff9a3c');
    }],
    flyer: [24, 24, 2, (p, i) => { // lente d'ingrandimento con l'occhio
      p.line(16, 16, 22, 22, '#6a4a2c').line(17, 16, 23, 22, '#6a4a2c').line(16, 17, 22, 23, '#6a4a2c');
      p.circle(10, 10, 9, '#5a6170').circle(10, 10, 7, '#cfe8ff');
      p.circle(10, 10, 4, '#ffffff').circle(i ? 9 : 10, 10, 2, '#2fc46a').px(i ? 9 : 10, 10, OUT);
      p.rect(5, 5, 3, 2, '#ffffff');
    }],
    shooter: [34, 18, 2, (p, i) => { // drone ispettore con lo scanner
      p.rect(10, 7, 14, 7, '#f2f6fa').rect(10, 7, 14, 1, '#ffffff').rect(10, 13, 14, 1, '#b4c2d0');
      p.rect(3, 5, 28, 2, '#5a6170').rect(5, 3, 2, 3, '#5a6170').rect(27, 3, 2, 3, '#5a6170');
      p.rect(i ? 2 : 0, 2, i ? 5 : 9, 1, '#c8d0dc').rect(i ? 27 : 25, 2, i ? 5 : 9, 1, '#c8d0dc');
      p.circle(12, 11, 2, '#2fc46a').px(11, 10, '#c8ffd8');
      p.rect(17, 9, 5, 2, '#2fc46a').rect(15, 14, 4, 2, '#5a6170');
    }],
    obstacle: [24, 28, 2, (p, i) => {
      if (i === 0) { // microscopio
        p.rect(3, 24, 18, 4, '#3a404c').rect(3, 24, 18, 1, '#5a6170');
        p.rect(14, 8, 4, 16, '#dfe6ee').rect(14, 8, 1, 16, '#ffffff');
        p.rect(6, 16, 12, 2, '#9aa8b8');
        p.poly([[6, 4], [10, 1], [16, 10], [12, 13]], '#f2f6fa').line(10, 1, 16, 10, '#ffffff');
        p.rect(9, 13, 3, 3, '#3a404c').rect(4, 2, 4, 3, '#3a404c');
      } else { // cassetta degli scarti col bollino
        p.rect(2, 10, 20, 17, '#c43a3a').rect(2, 10, 20, 2, '#e85a5a').rect(2, 25, 20, 2, '#8a2424');
        p.rect(6, 15, 12, 6, '#ffffff').rect(8, 17, 2, 2, '#c43a3a').rect(11, 17, 2, 2, '#c43a3a').rect(14, 17, 2, 2, '#c43a3a');
        p.rect(4, 6, 6, 4, '#f8f8f4').rect(13, 7, 5, 3, '#f8f8f4');
      }
    }],
    explosive: [20, 26, 1, (p) => { // serbatoio dell'aria compressa
      p.rect(3, 6, 14, 18, '#2f8a4a').ellipse(10, 6, 7, 3, '#2f8a4a').rect(3, 6, 3, 18, '#5ec06c');
      p.rect(7, 0, 6, 4, '#9aa3ad').circle(10, 1, 2, '#f4f4f4').px(10, 0, '#e53b3b');
      p.rect(5, 12, 10, 6, '#f4f4f4').rect(7, 14, 6, 2, '#2f8a4a').rect(3, 22, 14, 2, '#1f5a30');
    }],
    bullet: [14, 4, 1, (p) => p.rect(0, 0, 14, 4, '#2fc46a').rect(1, 1, 12, 2, '#c8ffd8')], // raggio dello scanner
  },

  // New Ancorvis, Laser melting (le stampanti 3D che fondono la polvere di metallo)
  lasermelt: {
    walker: [26, 20, 2, (p, i) => { // carrello robot che porta la polvere
      p.rect(3, 6, 20, 9, '#ffd23f').rect(3, 6, 20, 2, '#fff08a').rect(3, 13, 20, 2, '#c89a10');
      for (let x = 5; x < 22; x += 6) p.poly([[x, 13], [x + 3, 8], [x + 5, 8], [x + 2, 13]], '#2a2a38');
      p.rect(2, 3, 6, 4, '#3a404c').circle(4, 5, 1, i ? '#ff3048' : '#ff9a3c');
      p.rect(10, 2, 10, 4, '#9aa3ad').rect(10, 2, 10, 1, '#c8d0dc');
      p.rect(3, 15, 20, 3, '#2a2a38');
      for (let x = 5; x < 22; x += 4) p.circle(x + (i ? 1 : 0), 17, 1, '#5a6170');
    }],
    flyer: [20, 20, 2, (p, i) => { // scintilla viva
      const r = i ? 6 : 5;
      p.circle(10, 10, r + 2, 'rgba(255,154,60,0.4)').circle(10, 10, r, '#ff7a1c').circle(10, 9, r - 2, '#ffd23f');
      p.px(8, 9, OUT).px(12, 9, OUT).rect(9, 12, 3, 1, '#a83a10');
      const tips = i ? [[10, 0], [0, 10], [19, 10], [10, 19]] : [[3, 3], [16, 3], [3, 16], [16, 16]];
      for (const [x, y] of tips) p.rect(x, y, 2, 2, '#fff3b0');
    }],
    shooter: [24, 32, 2, (p, i) => { // testa laser che spara
      p.rect(4, 26, 16, 6, '#2c3038').rect(10, 14, 4, 12, '#6a7280');
      p.rect(4, 4, 18, 11, '#4a505c').rect(4, 4, 18, 2, '#6a7280').rect(20, 4, 2, 11, '#2c3038');
      p.rect(0, 7, 5, 5, '#2c3038').rect(0, 8, 2, 3, i ? '#ffffff' : '#ff3048');
      p.rect(8, 8, 10, 2, '#ffd23f').rect(8, 8, 2, 2, '#2c3038').rect(12, 8, 2, 2, '#2c3038').rect(16, 8, 2, 2, '#2c3038');
      if (i) p.circle(1, 9, 3, 'rgba(255,80,80,0.6)');
    }],
    obstacle: [26, 24, 2, (p, i) => {
      if (i === 0) { // piatto di stampa con le corone sui supporti
        p.rect(1, 18, 24, 6, '#9aa3ad').rect(1, 18, 24, 1, '#dfe6ee').rect(1, 22, 24, 2, '#6a7280');
        for (let x = 3; x < 24; x += 7) {
          for (let k = 0; k < 4; k++) p.px(x + k, 14 + (k % 2), '#c8d0dc').px(x + k, 16 + ((k + 1) % 2), '#c8d0dc');
          p.ellipse(x + 2, 11, 3, 3, '#c8ccd4').px(x + 1, 9, '#ffffff');
        }
      } else { // contenitore della polvere di metallo
        p.rect(4, 6, 18, 18, '#6a7280').rect(4, 6, 4, 18, '#9aa3ad').rect(4, 4, 18, 3, '#2c3038');
        p.rect(8, 11, 10, 7, '#ffd23f').rect(9, 13, 3, 3, '#2c3038').rect(13, 13, 4, 1, '#2c3038').rect(13, 15, 3, 1, '#2c3038');
      }
    }],
    explosive: [18, 28, 1, (p) => { // bombola di argon
      p.rect(3, 8, 12, 19, '#9aa3ad').ellipse(9, 8, 6, 3, '#4a8a4a').rect(3, 8, 3, 19, '#c8d0dc');
      p.rect(7, 1, 4, 4, '#3a404c').rect(5, 2, 8, 1, '#3a404c');
      p.rect(5, 14, 8, 6, '#2f6a38').rect(6, 16, 2, 2, '#ffffff').rect(9, 16, 2, 2, '#ffffff');
    }],
    bullet: [16, 4, 1, (p) => p.rect(0, 0, 16, 4, '#ff3048').rect(1, 1, 14, 2, '#ffd0d6')], // colpo laser
    special: [24, 24, 1, (p) => { // goccia di metallo fuso
      p.circle(12, 13, 9, '#ff7a1c').circle(12, 13, 6, '#ffb04a').circle(11, 12, 3, '#fff3b0');
      p.poly([[8, 6], [12, 0], [16, 6]], '#ff7a1c').rect(11, 3, 2, 3, '#ffb04a');
    }],
  },
};

// Ruoli presenti in ogni zona: walker, flyer, shooter, obstacle, explosive, bullet, special.
// Un quinto elemento facoltativo ({ outline }) cambia il contorno, utile sugli sfondi scuri.
export function createZoneTextures(scene, zone) {
  const art = ZONE_ART[zone];
  for (const [role, [w, h, frames, draw, opts]] of Object.entries(art)) {
    makeSheet(scene, zoneKey(zone, role), w, h, frames, draw, { outline: OUT, ...opts });
  }
}

export const zoneKey = (zone, role) => `saw:${zone}:${role}`;

// Colonne del tratto in volo e muro da sfondare: dipendono dai colori della zona (zones.js).
export function createZoneExtras(scene, zone) {
  const [body, light, dark, accent] = zone.pillar;
  makeSheet(scene, `saw:pillar:${zone.id}`, 28, 16, 1, (p) => {
    p.rect(0, 0, 28, 16, body);
    p.rect(1, 0, 3, 16, light).rect(24, 0, 3, 16, dark);
    p.rect(0, 15, 28, 1, dark).rect(13, 0, 1, 8, dark).rect(7, 8, 1, 7, dark).rect(20, 8, 1, 7, dark);
    p.rect(9, 3, 2, 2, accent).rect(17, 11, 2, 2, accent);
    p.rect(0, 0, 1, 16, OUT).rect(27, 0, 1, 16, OUT);
  });
  makeSheet(scene, `saw:pillarcap:${zone.id}`, 36, 12, 1, (p) => {
    p.rect(0, 0, 36, 12, OUT).rect(1, 1, 34, 10, body).rect(1, 1, 34, 3, light).rect(1, 9, 34, 2, dark);
    p.rect(4, 6, 28, 2, accent);
  });
  makeSheet(scene, `saw:wall:${zone.id}`, 72, 128, 3, (p, i) => drawWall(p, i, zone.wall.style, zone.wall.colors), { outline: OUT });
}

const CRACKS = [
  [[36, 30, 28, 50], [28, 50, 34, 66], [36, 30, 47, 44], [47, 44, 42, 60]],
  [[20, 76, 30, 92], [30, 92, 24, 108], [50, 80, 58, 96], [58, 96, 51, 112], [34, 66, 40, 84], [42, 60, 54, 70]],
];

function drawWall(p, i, style, [body, light, dark, accent]) {
  if (style === 'shutter') {
    // saracinesca di un negozio, con i graffiti
    p.rect(0, 0, 72, 128, '#3a3c48').rect(4, 10, 64, 118, body);
    for (let y = 12; y < 128; y += 6) p.rect(4, y, 64, 2, light).rect(4, y + 4, 64, 1, dark);
    p.rect(0, 0, 72, 10, '#5a5f6e').rect(0, 0, 72, 2, '#8a93a3');
    p.ellipse(24, 58, 14, 9, accent).ellipse(48, 76, 12, 7, '#4ef0ff').rect(14, 92, 40, 4, '#ffd23f');
    p.rect(30, 116, 12, 4, dark);
  } else if (style === 'gate') {
    // portone della medina, ad arco con le borchie
    p.rect(0, 30, 72, 98, '#f4f1ea').ellipse(36, 30, 36, 30, '#f4f1ea');
    p.rect(8, 36, 56, 92, body).ellipse(36, 36, 28, 24, body);
    p.rect(35, 20, 2, 108, dark).rect(8, 36, 3, 92, light);
    for (let y = 44; y < 124; y += 14) for (const x of [16, 28, 44, 56]) p.rect(x, y, 3, 3, accent);
    p.circle(30, 84, 3, accent).circle(42, 84, 3, accent);
  } else if (style === 'bricks') {
    // muro di mattoni (rovine romane, fognature)
    p.rect(0, 0, 72, 128, dark);
    for (let y = 0, row = 0; y < 128; y += 8, row++) {
      for (let x = row % 2 ? -8 : 0; x < 72; x += 16) {
        p.rect(Math.max(0, x + 1), y + 1, Math.min(14, 71 - x, x + 15), 6, (row + x) % 3 ? body : light);
      }
    }
    p.rect(0, 0, 72, 4, accent).rect(0, 120, 72, 8, dark);
  } else if (style === 'hazard') {
    // portone industriale con le strisce di sicurezza
    p.rect(0, 0, 72, 128, dark).rect(4, 14, 64, 114, body);
    for (let y = 18; y < 120; y += 14) p.rect(4, y, 64, 2, light).rect(4, y + 2, 64, 1, dark);
    p.rect(0, 120, 72, 8, '#2a2a38');
    // strisce oblique pixel per pixel, così non sconfinano nei fotogrammi accanto
    for (const top of [0, 120]) {
      for (let y = 0; y < (top ? 8 : 12); y++) {
        for (let x = 0; x < 72; x++) if ((x - y + 120) % 12 < 6) p.px(x, top + y, accent);
      }
    }
    p.rect(0, 12, 72, 2, dark).rect(28, 60, 16, 10, dark).rect(30, 62, 12, 6, accent);
  } else if (style === 'ice') {
    // blocco di ghiaccio
    p.rect(2, 4, 68, 124, body).rect(2, 4, 68, 6, light).rect(2, 4, 6, 124, light).rect(64, 4, 6, 124, dark);
    for (let k = 0; k < 5; k++) p.line(14 + k * 10, 20 + k * 18, 30 + k * 10, 10 + k * 18, accent);
    p.rect(10, 110, 50, 2, dark).rect(0, 120, 72, 8, '#ffffff');
  } else {
    // masso
    p.ellipse(36, 74, 34, 52, body).ellipse(30, 60, 26, 34, light);
    p.ellipse(44, 96, 22, 24, dark).ellipse(36, 78, 28, 40, body);
    p.circle(22, 48, 6, dark).circle(48, 66, 5, dark).circle(30, 100, 7, dark);
    p.circle(21, 47, 3, light).rect(10, 122, 52, 6, accent);
  }
  // crepe: più si tocca, più si rompe
  for (let k = 0; k < i; k++) {
    for (const [x0, y0, x1, y1] of CRACKS[k]) p.line(x0, y0, x1, y1, OUT).line(x0 + 1, y0, x1 + 1, y1, '#ffffff');
  }
  if (i === 2) p.poly([[30, 40], [40, 36], [44, 48], [34, 52]], OUT).poly([[18, 96], [26, 92], [28, 104]], OUT);
}

export const hasRole = (zone, role) => Boolean(ZONE_ART[zone]?.[role]);

// Uno scenario può avere più disegni per lo stesso ruolo ("walker", "walker:1", "walker:2"...: lo fa
// Beyond the AyoVerse, vedi ayoverse.js): ogni volta ne esce uno a caso. Gli altri scenari ne hanno uno solo.
export function variantKey(zone, role) {
  const names = Object.keys(ZONE_ART[zone]).filter((name) => name === role || name.startsWith(`${role}:`));
  return zoneKey(zone, names[Math.floor(Math.random() * names.length)] ?? role);
}
