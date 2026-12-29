// "Beyond the AyoVerse": lo scenario dove tutto è a caso. Ogni volta che ci si entra nasce un mondo nuovo:
// - nemici, ostacoli e colpi presi da tutti gli altri scenari, mescolati e coi colori cambiati;
// - cielo, cose che galleggiano, piante, terreno, colonne e muro disegnati con colori e forme a caso;
// - un paesaggio "rubato" a un altro scenario, ricolorato;
// - tavola di Ayo, gravità, meteo e nemico speciale a caso.
// rollAyoverse() prepara lo scenario e lo registra in ZONE_ART (art.js) e PAINTERS (scenery.js) con un id tutto
// suo ("ayoverse-1", "ayoverse-2"...): il resto del gioco lo tratta come uno scenario qualunque.
// clearAyoverse() butta via i mondi vecchi, che non torneranno più.
import { makeRng, mix } from '../../pixel.js';
import { ZONE_ART, zoneKey } from './art.js';
import { PAINTERS, pixelText, skyGradient, wrap } from './scenery.js';
import { ZONES } from './zones.js';

const OUT = '#1b1326';
const VARIANTS = 4; // disegni diversi per ogni tipo di nemico e di ostacolo, in un mondo
const VEHICLES = ['skate', 'jet', 'sand', 'surf', 'snow'];
const WEATHERS = ['confetti', 'confetti', 'rain', 'snow', 'dust', 'sparks', null];
const WALLS = ['shutter', 'gate', 'bricks', 'hazard', 'ice', 'rock'];
// scenari all'aperto: il loro paesaggio più lontano lascia vedere il cielo (gli altri hanno una parete)
const OPEN_AIR = ['pescarola', 'sport', 'bologna', 'colli', 'medina', 'sea', 'desert', 'dolomiti'];

let count = 0;

// ---------------------------------------------------------------- colori

function hsl(h, s, l) {
  const a = (s / 100) * Math.min(l / 100, 1 - l / 100);
  const ch = (n) => {
    const k = (n + (((h % 360) + 360) % 360) / 30) % 12;
    return Math.round(255 * (l / 100 - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)))).toString(16).padStart(2, '0');
  };
  return `#${ch(0)}${ch(8)}${ch(4)}`;
}

// Colori del mondo: tinte ben distanti tra loro, così terreno, cielo e nemici non si confondono.
function makePalette(r) {
  const h = r.int(0, 359);
  const step = r.pick([90, 120, 150, 200]);
  const dark = r.chance(0.45);
  const sky = dark
    ? [hsl(h, 60, 9), hsl(h + 30, 60, 18), hsl(h + step / 2, 55, 30), hsl(h + step, 60, 44)]
    : [hsl(h, 75, 56), hsl(h + 30, 80, 68), hsl(h + step / 2, 85, 78), hsl(h + step, 90, 86)];
  const g = h + 180 + r.int(-30, 30); // il terreno è del colore opposto al cielo
  return {
    dark,
    sky,
    haze: sky[2],
    ground: { top: hsl(g, 80, 62), light: hsl(g, 85, 78), body: hsl(g + 25, 50, dark ? 34 : 40), deep: hsl(g + 25, 50, dark ? 24 : 30), dot: hsl(g + step, 75, 60) },
    pit: hsl(g + 25, 55, 8),
    bright: () => hsl(r.int(0, 359), r.int(75, 95), r.int(55, 68)),
  };
}

// Cambia i colori di un rettangolo già disegnato: gira le tinte e colora anche i grigi.
// Il quasi nero e il quasi bianco restano (occhi, denti, contorni). Con haze sfuma verso quel colore (lontananza).
function recolor(p, x, y, w, h, shift, haze = null, amount = 0) {
  const img = p.ctx.getImageData(x, y, w, h);
  const d = img.data;
  const hz = haze ? parseInt(haze.slice(1), 16) : 0;
  const fog = [(hz >> 16) & 255, (hz >> 8) & 255, hz & 255];
  const cache = new Map(); // i colori sono pochi: si calcolano una volta
  for (let i = 0; i < d.length; i += 4) {
    if (!d[i + 3]) continue;
    const id = (d[i] << 16) | (d[i + 1] << 8) | d[i + 2];
    let out = cache.get(id);
    if (!out) {
      out = shiftColor(d[i], d[i + 1], d[i + 2], shift).map((v, k) => Math.round(v * (1 - amount) + fog[k] * amount));
      cache.set(id, out);
    }
    [d[i], d[i + 1], d[i + 2]] = out;
  }
  p.ctx.putImageData(img, x, y);
}

function shiftColor(r, g, b, shift) {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 510;
  if (l < 0.13 || l > 0.93) return [r, g, b];
  const c = max - min;
  const s = c / 255 / Math.max(0.001, 1 - Math.abs(2 * l - 1));
  let h = 210; // i grigi partono da qui
  if (c > 0) {
    if (max === r) h = 60 * (((g - b) / c) % 6);
    else if (max === g) h = 60 * ((b - r) / c + 2);
    else h = 60 * ((r - g) / c + 4);
  }
  const n = parseInt(hsl(h + shift, Math.min(100, Math.max(45, s * 110)), l * 100).slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

// ---------------------------------------------------------------- nemici

// Prende i disegni dagli altri scenari. Ogni ruolo ha più varianti ("walker", "walker:1"...), da scenari diversi.
function buildArt(id, r, pal, sources, special) {
  const art = {};
  const shooterTypes = {};
  const outline = pal.dark ? '#e6dcff' : OUT; // sul cielo scuro il contorno è chiaro
  const add = (name, zone, role) => {
    const [w, h, frames, draw] = ZONE_ART[zone.id][role];
    const shift = r.int(30, 330);
    art[name] = [w, h, frames, (p, i) => {
      draw(p, i);
      recolor(p, p.ox, 0, w, h, shift);
    }, { outline }];
  };
  const some = () => {
    const pool = [...sources];
    return Array.from({ length: Math.min(VARIANTS, pool.length) }, () => pool.splice(r.int(0, pool.length - 1), 1)[0]);
  };
  for (const role of ['walker', 'flyer', 'obstacle', 'explosive', 'shooter']) {
    some().forEach((zone, k) => {
      const suffix = k ? `:${k}` : '';
      add(role + suffix, zone, role);
      if (role !== 'shooter') return;
      // chi spara si porta dietro il suo colpo e il suo modo di sparare
      add(`bullet${suffix}`, zone, 'bullet');
      shooterTypes[zoneKey(id, `shooter${suffix}`)] = zone.shooter;
    });
  }
  if (special) add('special', special, 'special');
  return { art, shooterTypes };
}

// ---------------------------------------------------------------- cose che galleggiano nel cielo

// Ogni cosa sta in un quadrato di circa 60 × 60 attorno a (x, y). c() dà un colore vivace a caso.
const THINGS = [
  (p, x, y, r, c) => { // isola volante con l'albero
    p.poly([[x - 26, y], [x + 27, y], [x + 8, y + 24], [x - 4, y + 28]], '#8a5a4a').rect(x - 27, y - 3, 55, 5, c());
    p.rect(x - 2, y - 17, 4, 14, '#6a4a2c').circle(x, y - 22, 10, c());
  },
  (p, x, y, r, c) => { // cubo
    p.poly([[x, y - 24], [x + 22, y - 12], [x, y], [x - 22, y - 12]], c());
    p.poly([[x - 22, y - 12], [x, y], [x, y + 25], [x - 22, y + 13]], c()).poly([[x, y], [x + 22, y - 12], [x + 22, y + 13], [x, y + 25]], c());
  },
  (p, x, y) => { // Ayocoin gigante
    p.disc(x, y, 22, '#e08a1e').disc(x, y, 20, '#f7b733').disc(x, y, 15, '#ffd45c').rect(x - 3, y - 10, 6, 20, '#fff1a8');
  },
  (p, x, y, r, c) => { // ciambella con gli zuccherini
    p.ring(x, y, 8, 23, '#d89a58').ring(x, y, 10, 21, c());
    for (let k = 0; k < 14; k++) p.rect(x + Math.cos(k * 1.9) * (13 + (k % 3) * 3), y + Math.sin(k * 1.9) * (13 + (k % 3) * 3), 3, 2, c());
  },
  (p, x, y, r, c) => { // occhio che guarda
    p.disc(x, y, 21, '#ffffff').disc(x - 6, y + 2, 11, c()).disc(x - 7, y + 2, 6, OUT).rect(x - 11, y - 3, 4, 4, '#ffffff');
  },
  (p, x, y, r, c) => { // dente
    p.ellipse(x, y - 8, 18, 13, '#ffffff').poly([[x - 18, y - 6], [x - 1, y - 2], [x - 10, y + 24]], '#ffffff').poly([[x + 1, y - 2], [x + 18, y - 6], [x + 10, y + 24]], '#ffffff');
    p.ellipse(x - 7, y - 12, 5, 4, c());
  },
  (p, x, y, r, c) => { // mongolfiera
    const [a, b] = [c(), c()];
    p.disc(x, y - 8, 19, a).ellipse(x, y - 8, 10, 19, b).ellipse(x, y - 8, 4, 19, a);
    p.line(x - 9, y + 9, x - 5, y + 20, '#ffffff').line(x + 9, y + 9, x + 5, y + 20, '#ffffff').rect(x - 6, y + 20, 13, 8, '#8a5a34');
  },
  (p, x, y, r, c) => { // pianeta con l'anello
    const ring = c();
    p.disc(x, y, 17, c()).ellipse(x - 5, y - 6, 8, 4, 'rgba(255,255,255,0.35)').rect(x - 28, y + 1, 57, 3, ring).rect(x - 24, y + 4, 49, 1, '#ffffff');
  },
  (p, x, y, r, c) => { // pallone da pallavolo
    p.disc(x, y, 20, '#ffffff').ellipse(x, y, 7, 20, c()).ellipse(x, y, 20, 6, c()).disc(x, y, 5, '#ffffff');
  },
  (p, x, y, r, c) => { // cassetta musicale
    p.rect(x - 24, y - 15, 48, 31, c()).rect(x - 20, y - 11, 40, 14, '#ffffff').rect(x - 20, y - 11, 40, 4, c());
    p.disc(x - 9, y - 1, 4, OUT).disc(x + 9, y - 1, 4, OUT).rect(x - 12, y + 10, 24, 6, OUT);
  },
  (p, x, y, r, c) => { // ombrello
    p.ellipse(x, y - 4, 24, 17, c()).ellipse(x, y - 4, 10, 17, c()).rect(x - 1, y - 23, 2, 44, OUT).rect(x - 7, y + 19, 7, 2, OUT);
    p.ctx.clearRect(p.ox + x - 25, p.oy + y, 24, 14);
    p.ctx.clearRect(p.ox + x + 1, p.oy + y, 25, 14);
  },
  (p, x, y, r, c) => { // punto di domanda (o altro) in un blocco
    p.rect(x - 20, y - 20, 40, 40, c()).rect(x - 20, y - 20, 40, 4, 'rgba(255,255,255,0.5)').rect(x - 20, y + 16, 40, 4, 'rgba(0,0,0,0.25)');
    pixelText(p, x - 7, y - 10, r.pick(['?', '!', 'A', '0']), '#ffffff', 4);
  },
  (p, x, y, r, c) => pixelText(p, x - 25, y - 7, r.pick(['AYO', 'WOW', 'EHI', 'BOH']), c(), 3), // scritta che galleggia
];

// ---------------------------------------------------------------- piante strane in primo piano

const PLANTS = [
  (p, x, h, r, c) => { // fungo
    const cap = c();
    const w = Math.round(h * 0.42);
    p.rect(x - 4, 0, 9, h, '#f4ead8').rect(x + 2, 0, 3, h, '#d8c8b0');
    p.ellipse(x, 0, w, Math.round(h * 0.3), cap).rect(x - w, 1, w * 2 + 1, 3, 'rgba(0,0,0,0.25)');
    for (const [dx, dy] of [[-0.55, -4], [0.1, -9], [0.55, -3]]) p.circle(x + Math.round(w * dx), dy, 3, '#ffffff');
  },
  (p, x, h, r, c) => { // lecca-lecca
    const [a, b] = [c(), c()];
    p.rect(x - 1, 0, 3, h, '#ffffff');
    for (let k = 14, i = 0; k > 1; k -= 3, i++) p.disc(x, 0, k, i % 2 ? b : a);
  },
  (p, x, h, r, c) => { // cristalli
    for (const [dx, k, lean] of [[-9, 0.6, -5], [9, 0.7, 6], [0, 1, 0]]) {
      const col = c();
      const top = h - h * k;
      p.poly([[x + dx - 6, h], [x + dx - 6 + lean, top + 9], [x + dx + lean, top], [x + dx + 7 + lean, top + 9], [x + dx + 7, h]], col);
      p.poly([[x + dx - 6, h], [x + dx - 6 + lean, top + 9], [x + dx + lean, top], [x + dx - 1, h]], 'rgba(255,255,255,0.35)');
    }
  },
  (p, x, h, r, c) => { // tentacolo con le ventose
    const [a, b] = [c(), c()];
    for (let y = 0; y < h; y++) {
      const half = 2 + (y / h) * 6;
      const cx = x + Math.sin(y / 11) * 7;
      p.rect(cx - half, y, half * 2, 1, a);
      if (y % 8 < 3) p.rect(cx - half + 1, y, 3, 1, b);
    }
  },
  (p, x, h, r, c) => { // fiore gigante
    const petal = c();
    p.rect(x - 1, 0, 3, h, '#3fae5a').ellipse(x + 8, Math.round(h * 0.6), 7, 3, '#3fae5a');
    for (let k = 0; k < 6; k++) p.disc(Math.round(x + Math.cos(k * 1.047) * 10), Math.round(Math.sin(k * 1.047) * 10), 6, petal);
    p.disc(x, 0, 6, c());
  },
  (p, x, h, r, c) => { // bastoncino di zucchero
    const a = c();
    for (let y = 0; y < h; y++) p.rect(x - 3, y, 7, 1, (y >> 2) % 2 ? '#ffffff' : a);
    for (let k = 0; k <= 14; k++) p.disc(Math.round(x + 9 - Math.cos((k / 14) * Math.PI) * 9), Math.round(-Math.sin((k / 14) * Math.PI) * 9), 3, (k >> 2) % 2 ? '#ffffff' : a);
  },
];

// ---------------------------------------------------------------- sfondo e terreno

// Il mondo si ridisegna uguale se cambia lo schermo: ogni pezzo ha il suo seme.
function buildPainter(seed, r, pal, waves) {
  const far = r.pick(OPEN_AIR.filter((id) => PAINTERS[id]));
  const mid = r.pick(ZONES.filter((z) => PAINTERS[z.id]?.layers[1])).id;
  const [farShift, midShift] = [r.int(0, 359), r.int(0, 359)];
  const style = r.pick(['stars', 'rays', 'rainbow', 'bubbles', 'tiles']);
  const floor = waves ? 'waves' : r.pick(['checker', 'stripes', 'dots', 'bricks']);
  const [plat, plat2] = [pal.bright(), pal.bright()];

  // paesaggio di un altro scenario, ricolorato e un po' sfumato nel cielo
  const borrowed = (id, i, shift, haze) => {
    const layer = PAINTERS[id].layers[i];
    return { ...layer, draw(p, TW, h, rng) {
      layer.draw(p, TW, h, rng);
      recolor(p, 0, 0, TW, h, shift, pal.haze, haze);
    } };
  };

  return {
    sky(p, w, h) {
      const s = makeRng(seed + 1);
      skyGradient(p, w, h, [[0, pal.sky[0]], [0.4, pal.sky[1]], [0.75, pal.sky[2]], [1, pal.sky[3]]]);
      drawSky(p, w, h, s, style, () => hsl(s.int(0, 359), 85, pal.dark ? 62 : 72), pal.dark);
    },
    layers: [
      borrowed(far, 0, farShift, 0.4),
      { factor: 0.2, TW: 900, height: 0.8, draw(p, TW, h) {
        const s = makeRng(seed + 2);
        const c = () => hsl(s.int(0, 359), s.int(75, 95), s.int(55, 70));
        let bag = [];
        for (let x = 45, k = 0; x < TW - 40; x += 90, k++) {
          if (!bag.length) bag = [...THINGS];
          const thing = bag.splice(s.int(0, bag.length - 1), 1)[0];
          const y = Math.round(h * (k % 2 ? 0.28 : 0.55)) + s.int(-20, 20);
          wrap(TW, x + s.int(-14, 14), 0, (ox) => thing(p, ox, y, s, c));
        }
        recolor(p, 0, 0, TW, h, 0, pal.haze, 0.15);
      } },
      borrowed(mid, 1, midShift, 0.35),
      { factor: 0.65, TW: 640, height: 0.3, draw(p, TW, h) {
        const s = makeRng(seed + 3);
        const c = () => hsl(s.int(0, 359), s.int(65, 90), s.int(45, 62));
        for (let x = 40; x < TW - 30; x += s.int(70, 130)) {
          const tall = Math.min(h - 26, s.int(26, 84));
          p.at(0, h - tall);
          s.pick(PLANTS)(p, x, tall, s, c);
        }
        p.at(0, 0);
        recolor(p, 0, 0, TW, h, 0, pal.haze, 0.42); // sbiadite: non devono sembrare ostacoli
      } },
    ],
    ground: (p, D) => drawGround(p, D, floor, pal.ground, seed),
    platform(p) {
      p.rect(0, 1, 32, 9, plat).rect(0, 1, 32, 2, mix(plat, '#ffffff', 0.5)).rect(0, 9, 32, 2, mix(plat, '#000000', 0.4));
      for (let x = 0; x < 32; x += 8) p.rect(x + 2, 4, 4, 4, plat2);
    },
    loop: [pal.bright(), pal.ground.body, pal.ground.deep],
  };
}

function drawSky(p, w, h, r, style, c, dark) {
  if (style === 'stars') {
    for (let i = 0; i < 90; i++) {
      const [x, y, col] = [r.int(0, w), r.int(0, h), c()];
      p.px(x, y, col);
      if (i % 5 === 0) p.rect(x - 2, y, 5, 1, col).rect(x, y - 2, 1, 5, col);
    }
  } else if (style === 'rays') {
    const [cx, cy] = [Math.round(w * 0.6), Math.round(h * 0.4)];
    for (let k = 0; k < 14; k += 2) {
      const [a, b] = [(k / 14) * Math.PI * 2, ((k + 1) / 14) * Math.PI * 2];
      p.poly([[cx, cy], [cx + Math.cos(a) * h, cy + Math.sin(a) * h], [cx + Math.cos(b) * h, cy + Math.sin(b) * h]], `rgba(255,255,255,${dark ? 0.08 : 0.22})`);
    }
  } else if (style === 'rainbow') {
    const R = Math.round(w * 0.75);
    for (let k = 0; k < 6; k++) {
      p.ctx.globalAlpha = 0.6;
      p.ring(Math.round(w * 0.5), Math.round(h * 0.95), R - k * 9, R - k * 9 + 8, hsl(k * 60, 85, 65));
      p.ctx.globalAlpha = 1;
    }
  } else if (style === 'bubbles') {
    for (let i = 0; i < 26; i++) {
      const [x, y, q] = [r.int(0, w), r.int(0, h), r.int(5, 26)];
      p.ctx.globalAlpha = 0.35;
      p.disc(x, y, q, c());
      p.ctx.globalAlpha = 1;
      p.rect(x - Math.round(q / 2), y - Math.round(q / 2), 2, 2, '#ffffff');
    }
  } else {
    // cielo a scacchi
    for (let y = 0; y < h; y += 24) for (let x = (y / 24) % 2 ? 24 : 0; x < w; x += 48) p.rect(x, y, 24, 24, `rgba(255,255,255,${dark ? 0.05 : 0.16})`);
  }
  // uno o due soli (o lune) di colori a caso, ogni tanto con la faccia
  for (let k = r.int(1, 2); k > 0; k--) {
    const [x, y, q, col] = [Math.round(w * (k === 1 ? 0.76 : 0.22)), Math.round(h * r.pick([0.2, 0.3, 0.4])), r.int(16, 28), c()];
    p.disc(x, y, q + 7, 'rgba(255,255,255,0.15)').disc(x, y, q, col).disc(x - 3, y - 3, q - 6, mix(col, '#ffffff', 0.3));
    if (r.chance(0.6)) {
      p.rect(x - 8, y - 5, 3, 5, OUT).rect(x + 5, y - 5, 3, 5, OUT);
      p.rect(x - 6, y + 5, 13, 2, OUT).rect(x - 8, y + 3, 2, 2, OUT).rect(x + 7, y + 3, 2, 2, OUT);
    }
  }
}

// Terreno: si ripete ogni 64 pixel, quindi i motivi sono larghi 8, 16 o 32.
function drawGround(p, D, floor, g, seed) {
  p.rect(0, 0, 64, D, g.body);
  if (floor === 'checker') {
    for (let y = 0; y < D; y += 16) for (let x = (y / 16) % 2 ? 16 : 0; x < 64; x += 32) p.rect(x, y, 16, 16, g.deep);
  } else if (floor === 'stripes') {
    for (let y = 0; y < D; y++) for (let x = 0; x < 64; x++) if ((x + y) % 32 < 16) p.px(x, y, g.deep);
  } else if (floor === 'dots') {
    for (let y = 26; y < D + 8; y += 16) for (let x = (y - 26) % 32 ? 24 : 8; x < 64; x += 32) p.disc(x, y, 4, g.deep).disc(x, y, 2, g.dot);
  } else if (floor === 'bricks') {
    for (let y = 0; y < D; y += 12) {
      p.rect(0, y, 64, 1, g.deep);
      for (let x = (y / 12) % 2 ? 8 : 0; x < 64; x += 16) p.rect(x, y, 1, 12, g.deep);
    }
  } else {
    // acqua: scorre
    for (let y = 16; y < D; y += 14) for (let x = 0; x < 64; x++) p.rect(x, y + Math.round(Math.sin((x / 32) * Math.PI * 2 + y) * 3), 1, 3, g.deep);
  }
  // glassa che cola dal bordo
  const r = makeRng(seed + 4);
  const drops = Array.from({ length: 8 }, () => r.int(4, 14));
  for (let x = 0; x < 64; x++) p.rect(x, 0, 1, 9 + Math.round(drops[x >> 3] * Math.sin((((x % 8) + 0.5) / 8) * Math.PI)), g.top);
  p.rect(0, 0, 64, 3, g.light);
  for (let k = 0; k < 7; k++) p.rect(r.int(1, 60), r.int(4, 7), 3, 1, k % 2 ? g.dot : '#ffffff');
  for (let y = 80; y < D; y += 8) p.dither(0, y, 64, 1, g.deep);
}

// ---------------------------------------------------------------- lo scenario

// base: la voce di zones.js. Restituisce lo scenario pronto da giocare, diverso ogni volta.
export function rollAyoverse(base) {
  const seed = Math.floor(Math.random() * 1e9);
  const r = makeRng(seed);
  const id = `ayoverse-${++count}`;
  const pal = makePalette(r);
  const sources = ZONES.filter((zone) => !zone.random);

  // ogni tanto il terreno è acqua che scorre: si va col surf, senza buchi, e può saltare fuori uno squalo
  const waves = r.chance(0.25);
  const special = r.pick(sources.filter((zone) => zone.special && (zone.special !== 'shark' || waves)));
  const { art, shooterTypes } = buildArt(id, r, pal, sources, special);
  ZONE_ART[id] = art;
  PAINTERS[id] = buildPainter(seed, r, pal, waves);

  const light = !waves && r.chance(0.3); // come nello Spazio: salti più lenti, alti uguali
  const [body, accent, line] = [r.int(0, 359), pal.bright(), pal.bright()];
  const colors = [hsl(body, 65, 58), hsl(body, 75, 76), hsl(body, 60, 36), accent];
  return {
    ...base,
    id,
    vehicle: waves ? 'surf' : r.pick(VEHICLES),
    gravity: light ? 1400 : 2000,
    jumpScale: light ? 0.84 : 1,
    shooterTypes,
    special: special.special,
    noGaps: waves,
    waves,
    weather: r.pick(WEATHERS),
    pillar: colors,
    wall: { style: r.pick(WALLS), colors },
    pit: pal.pit,
    lane: {
      bg: pal.ground.body,
      specks: [pal.ground.deep, pal.ground.dot, pal.ground.light],
      track: pal.dark ? pal.sky[1] : pal.sky[2],
      edge: pal.ground.top,
      line,
      decor: Object.keys(art).filter((name) => name.startsWith('obstacle')).flatMap((name) => [[zoneKey(id, name), 0, 2], [zoneKey(id, name), 1, 2]]),
    },
  };
}

// Toglie disegni e texture dei mondi passati, tranne quello in uso (keep). Va chiamata quando non sono più sullo schermo.
export function clearAyoverse(scene, keep = null) {
  const old = Object.keys(ZONE_ART).filter((id) => id.startsWith('ayoverse-') && id !== keep);
  if (!old.length) return;
  for (const key of scene.textures.getTextureKeys()) if (key.split(':').some((part) => old.includes(part))) scene.textures.remove(key);
  for (const id of old) {
    delete ZONE_ART[id];
    delete PAINTERS[id];
  }
}
