// Immagini disegnate nel codice per il 3D di Ayo Kart (asfalto, cordoli, muretti, cubi degli oggetti...):
// tutte su <canvas>, niente file da scaricare. Ogni funzione restituisce una texture di three.js.
import { getThree } from '../ayoVolley/three.js';

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')];
}

function texture(c, { repeat = true, srgb = true, aniso = 8 } = {}) {
  const THREE = getThree();
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) {
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
  }
  t.anisotropy = aniso;
  return t;
}

// numeri casuali sempre uguali (così la pista è identica a ogni partita)
export function rng(seed = 1) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function speckle(ctx, w, h, count, colors, size = 1, random = Math.random) {
  for (let i = 0; i < count; i++) {
    ctx.fillStyle = colors[Math.floor(random() * colors.length)];
    ctx.fillRect(Math.floor(random() * w), Math.floor(random() * h), size, size);
  }
}

// Asfalto: grigio con granelli, righe bianche ai bordi. u = di traverso (0-1), v = lungo la pista.
export function asphaltTexture() {
  const [c, ctx] = canvas(256, 256);
  const r = rng(7);
  ctx.fillStyle = '#5b5e6b';
  ctx.fillRect(0, 0, 256, 256);
  // macchie larghe e granelli
  for (let i = 0; i < 70; i++) {
    ctx.fillStyle = `rgba(${r() < 0.5 ? '40,42,52' : '120,124,138'},${0.05 + r() * 0.06})`;
    ctx.beginPath();
    ctx.ellipse(r() * 256, r() * 256, 10 + r() * 30, 6 + r() * 20, r() * 3, 0, Math.PI * 2);
    ctx.fill();
  }
  speckle(ctx, 256, 256, 5000, ['#4b4e5a', '#6a6d7a', '#72768a', '#53566a'], 1, r);
  speckle(ctx, 256, 256, 500, ['#8a8ea0', '#3c3e48'], 2, r);
  // righe bianche continue ai bordi
  ctx.fillStyle = '#f2f2ee';
  ctx.fillRect(6, 0, 6, 256);
  ctx.fillRect(244, 0, 6, 256);
  // segni di gomma nelle curve (più scuri al centro delle corsie)
  ctx.fillStyle = 'rgba(30,30,36,0.12)';
  ctx.fillRect(70, 0, 22, 256);
  ctx.fillRect(164, 0, 22, 256);
  return texture(c);
}

// Cordoli: strisce rosse e bianche (due strisce per ripetizione).
export function curbTexture() {
  const [c, ctx] = canvas(32, 64);
  ctx.fillStyle = '#f4f4f0';
  ctx.fillRect(0, 0, 32, 32);
  ctx.fillStyle = '#e0303a';
  ctx.fillRect(0, 32, 32, 32);
  ctx.fillStyle = 'rgba(0,0,0,0.15)';
  ctx.fillRect(0, 0, 4, 64);
  return texture(c);
}

// Erba (o sabbia) a granelli, da moltiplicare per il colore dei vertici.
export function grassTexture() {
  const [c, ctx] = canvas(128, 128);
  const r = rng(11);
  ctx.fillStyle = '#d8d8d8';
  ctx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 40; i++) {
    ctx.fillStyle = `rgba(${r() < 0.5 ? '255,255,255' : '150,150,150'},${0.08 + r() * 0.1})`;
    ctx.beginPath();
    ctx.arc(r() * 128, r() * 128, 6 + r() * 16, 0, Math.PI * 2);
    ctx.fill();
  }
  speckle(ctx, 128, 128, 1800, ['#ffffff', '#bcbcbc', '#a8a8a8', '#e8e8e8'], 1, r);
  return texture(c);
}

// Muretto ai lati della pista: pannelli colorati, alcuni con le scritte.
export function wallTexture() {
  const [c, ctx] = canvas(512, 64);
  const panels = [
    { bg: '#e8343f', fg: '#ffffff', text: 'AYO KART' },
    { bg: '#f4f4f0', fg: '#2f5fae', text: '' },
    { bg: '#2f5fae', fg: '#ffd23f', text: 'AURA' },
    { bg: '#f4f4f0', fg: '#e8343f', text: '' },
  ];
  panels.forEach((p, i) => {
    ctx.fillStyle = p.bg;
    ctx.fillRect(i * 128, 0, 128, 64);
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    ctx.fillRect(i * 128, 56, 128, 8);
    ctx.fillStyle = 'rgba(255,255,255,0.25)';
    ctx.fillRect(i * 128, 0, 128, 4);
    if (p.text) {
      ctx.fillStyle = p.fg;
      ctx.font = 'bold 30px "Arial Black", Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(p.text, i * 128 + 64, 31);
    } else {
      ctx.fillStyle = p.fg;
      for (let k = 0; k < 3; k++) {
        ctx.beginPath();
        ctx.moveTo(i * 128 + 22 + k * 32, 14);
        ctx.lineTo(i * 128 + 40 + k * 32, 32);
        ctx.lineTo(i * 128 + 22 + k * 32, 50);
        ctx.lineTo(i * 128 + 30 + k * 32, 50);
        ctx.lineTo(i * 128 + 48 + k * 32, 32);
        ctx.lineTo(i * 128 + 30 + k * 32, 14);
        ctx.fill();
      }
    }
  });
  return texture(c);
}

// Scacchi bianchi e neri (traguardo).
export function checkerTexture(cells = 8) {
  const [c, ctx] = canvas(128, 128);
  const s = 128 / cells;
  for (let y = 0; y < cells; y++) {
    for (let x = 0; x < cells; x++) {
      ctx.fillStyle = (x + y) % 2 ? '#141418' : '#f8f8f8';
      ctx.fillRect(x * s, y * s, s, s);
    }
  }
  return texture(c);
}

// Striscione del traguardo.
export function bannerTexture(text = 'AYO KART', top = '#ff4f5a', bottom = '#b8202e') {
  const [c, ctx] = canvas(512, 96);
  const g = ctx.createLinearGradient(0, 0, 0, 96);
  g.addColorStop(0, top);
  g.addColorStop(1, bottom);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 96);
  for (let x = 0; x < 512; x += 16) {
    ctx.fillStyle = (x / 16) % 2 ? '#111' : '#fff';
    ctx.fillRect(x, 0, 16, 10);
    ctx.fillStyle = (x / 16) % 2 ? '#fff' : '#111';
    ctx.fillRect(x, 86, 16, 10);
  }
  ctx.font = 'bold 54px "Arial Black", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 8;
  ctx.strokeStyle = '#5a0d16';
  // scritta più piccola se è lunga
  ctx.font = `bold ${Math.min(54, Math.floor(54 * 470 / ctx.measureText(text).width))}px "Arial Black", Arial, sans-serif`;
  ctx.strokeText(text, 256, 50);
  ctx.fillStyle = '#ffd23f';
  ctx.fillText(text, 256, 50);
  return texture(c, { repeat: false });
}

// Pannello turbo: frecce gialle e arancioni che scorrono.
export function boostTexture() {
  const [c, ctx] = canvas(64, 128);
  ctx.fillStyle = '#2b1640';
  ctx.fillRect(0, 0, 64, 128);
  for (let k = 0; k < 2; k++) {
    const y = k * 64;
    const g = ctx.createLinearGradient(0, y + 56, 0, y + 8);
    g.addColorStop(0, '#ff7a1a');
    g.addColorStop(1, '#ffe14a');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(6, y + 58);
    ctx.lineTo(32, y + 26);
    ctx.lineTo(58, y + 58);
    ctx.lineTo(58, y + 40);
    ctx.lineTo(32, y + 8);
    ctx.lineTo(6, y + 40);
    ctx.closePath();
    ctx.fill();
  }
  ctx.strokeStyle = '#ffe14a';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, -2, 60, 132);
  return texture(c);
}

// Strisce gialle e nere (trampolini).
export function hazardTexture() {
  const [c, ctx] = canvas(64, 64);
  ctx.fillStyle = '#ffcc1a';
  ctx.fillRect(0, 0, 64, 64);
  ctx.fillStyle = '#1c1c22';
  for (let k = -64; k < 128; k += 32) {
    ctx.beginPath();
    ctx.moveTo(k, 0);
    ctx.lineTo(k + 16, 0);
    ctx.lineTo(k + 16 + 64, 64);
    ctx.lineTo(k + 64, 64);
    ctx.fill();
  }
  return texture(c);
}

// Cubo degli oggetti: arcobaleno col punto di domanda.
export function itemBoxTexture() {
  const [c, ctx] = canvas(128, 128);
  const g = ctx.createLinearGradient(0, 0, 128, 128);
  ['#ff4f6a', '#ffb13b', '#ffe94a', '#5fe06a', '#3fc8ff', '#7a6bff', '#ff5adf'].forEach((col, i, a) => g.addColorStop(i / (a.length - 1), col));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  ctx.fillRect(0, 0, 128, 10);
  ctx.fillRect(0, 0, 10, 128);
  ctx.fillStyle = 'rgba(0,0,0,0.2)';
  ctx.fillRect(118, 0, 10, 128);
  ctx.fillRect(0, 118, 128, 10);
  ctx.font = 'bold 92px "Arial Black", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 10;
  ctx.strokeStyle = 'rgba(60,20,90,0.85)';
  ctx.strokeText('?', 64, 70);
  ctx.fillStyle = '#ffffff';
  ctx.fillText('?', 64, 70);
  return texture(c, { repeat: false });
}

// Muri bianchi delle case del paese con finestre e porte blu (un riquadro = 4 × 4 metri).
export function houseTexture() {
  const [c, ctx] = canvas(128, 128);
  const r = rng(23);
  ctx.fillStyle = '#f3efe6';
  ctx.fillRect(0, 0, 128, 128);
  speckle(ctx, 128, 128, 700, ['#e6e0d2', '#faf7f0', '#ddd6c6'], 1, r);
  // finestra ad arco con le persiane azzurre
  ctx.fillStyle = '#1f6fb8';
  ctx.fillRect(36, 34, 56, 58);
  ctx.beginPath();
  ctx.arc(64, 34, 28, Math.PI, 0);
  ctx.fill();
  ctx.fillStyle = '#16324f';
  ctx.fillRect(48, 40, 32, 46);
  ctx.beginPath();
  ctx.arc(64, 40, 16, Math.PI, 0);
  ctx.fill();
  ctx.fillStyle = '#3d8fd8';
  for (let y = 44; y < 86; y += 6) ctx.fillRect(38, y, 8, 3), ctx.fillRect(82, y, 8, 3);
  // davanzale
  ctx.fillStyle = '#d8cfbd';
  ctx.fillRect(32, 92, 64, 5);
  // angolo bianco per i tetti (u, v vicino a 0)
  ctx.fillStyle = '#efeae0';
  ctx.fillRect(0, 0, 12, 12);
  return texture(c);
}

// Tribuna: tanta gente colorata.
export function crowdTexture() {
  const [c, ctx] = canvas(256, 64);
  const r = rng(31);
  ctx.fillStyle = '#3a3f55';
  ctx.fillRect(0, 0, 256, 64);
  const shirts = ['#ff4f5a', '#ffd23f', '#3fc8ff', '#5fe06a', '#ffffff', '#ff8a3d', '#b45cff', '#2f5fae'];
  const skins = ['#f1c9a5', '#d9a07a', '#a86b45', '#6b4228', '#ffdcbc'];
  for (let row = 0; row < 3; row++) {
    for (let x = 2 + (row % 2) * 5; x < 256; x += 10 + Math.floor(r() * 3)) {
      const y = 8 + row * 20;
      ctx.fillStyle = shirts[Math.floor(r() * shirts.length)];
      ctx.fillRect(x - 3, y + 6, 8, 10);
      ctx.fillStyle = skins[Math.floor(r() * skins.length)];
      ctx.fillRect(x - 1, y, 5, 6);
      if (r() < 0.3) ctx.fillRect(x + (r() < 0.5 ? -5 : 6), y - 2, 2, 8); // braccio alzato
    }
  }
  return texture(c);
}

// Faro: strisce rosse e bianche.
export function stripesTexture(a = '#f4f4f0', b = '#d8303a', n = 4) {
  const [c, ctx] = canvas(16, 64);
  for (let i = 0; i < n * 2; i++) {
    ctx.fillStyle = i % 2 ? b : a;
    ctx.fillRect(0, (i * 64) / (n * 2), 16, 64 / (n * 2));
  }
  return texture(c);
}

// Nuvola morbida (per gli sprite nel cielo).
export function cloudTexture(seed = 1) {
  const [c, ctx] = canvas(256, 128);
  const r = rng(seed);
  for (let i = 0; i < 26; i++) {
    const x = 40 + r() * 176;
    const y = 50 + r() * 40 - Math.abs(x - 128) * 0.12;
    const rad = 18 + r() * 30;
    const g = ctx.createRadialGradient(x, y, 0, x, y, rad);
    g.addColorStop(0, 'rgba(255,255,255,0.9)');
    g.addColorStop(0.6, 'rgba(250,252,255,0.55)');
    g.addColorStop(1, 'rgba(240,246,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, rad, 0, Math.PI * 2);
    ctx.fill();
  }
  // un po' d'ombra sotto
  const shade = ctx.createLinearGradient(0, 60, 0, 128);
  shade.addColorStop(0, 'rgba(0,0,0,0)');
  shade.addColorStop(1, 'rgba(120,150,190,0.35)');
  ctx.globalCompositeOperation = 'source-atop';
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, 256, 128);
  return texture(c, { repeat: false });
}

// Mappa delle onde del mare (normal map ripetibile, fatta da somme di seni).
export function waterNormalTexture() {
  const THREE = getThree();
  const N = 128;
  const h = new Float32Array(N * N);
  const r = rng(5);
  const waves = Array.from({ length: 9 }, () => ({
    kx: Math.round((r() - 0.5) * 8), ky: Math.round((r() - 0.5) * 8) || 1, p: r() * 6.28, a: 0.4 + r(),
  }));
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      let v = 0;
      for (const w of waves) v += Math.sin(((x * w.kx + y * w.ky) / N) * Math.PI * 2 + w.p) * w.a;
      h[y * N + x] = v;
    }
  }
  const data = new Uint8Array(N * N * 4);
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const dx = h[y * N + ((x + 1) % N)] - h[y * N + ((x - 1 + N) % N)];
      const dy = h[((y + 1) % N) * N + x] - h[((y - 1 + N) % N) * N + x];
      const nx = -dx * 0.35;
      const ny = -dy * 0.35;
      const len = Math.hypot(nx, ny, 1);
      const i = (y * N + x) * 4;
      data[i] = ((nx / len) * 0.5 + 0.5) * 255;
      data[i + 1] = ((ny / len) * 0.5 + 0.5) * 255;
      data[i + 2] = ((1 / len) * 0.5 + 0.5) * 255;
      data[i + 3] = 255;
    }
  }
  const t = new THREE.DataTexture(data, N, N, THREE.RGBAFormat);
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
}

// Pallino morbido (particelle).
export function dotTexture() {
  const [c, ctx] = canvas(64, 64);
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.35, 'rgba(255,255,255,0.8)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  return texture(c, { repeat: false, srgb: false });
}

// Pallone da pallavolo (giallo e blu, come quello di Ayo Volley).
export function volleyballTexture(fire = false) {
  const [c, ctx] = canvas(128, 64);
  ctx.fillStyle = fire ? '#ff7a1a' : '#ffd23f';
  ctx.fillRect(0, 0, 128, 64);
  ctx.fillStyle = fire ? '#c8201a' : '#2f6fd6';
  ctx.fillRect(0, 14, 128, 12);
  ctx.fillRect(0, 40, 128, 10);
  ctx.fillStyle = '#ffffff';
  for (let x = 0; x < 128; x += 32) ctx.fillRect(x, 0, 3, 64);
  return texture(c);
}

// Ala del deltaplano: strisce colorate.
// Vela del deltaplano vista dall'alto (il muso in alto): spicchi del colore del pilota e dei dettagli, le
// stecche, e in mezzo un tondo bianco con la faccia del pilota, così da dietro si riconosce chi è.
export function sailTexture(color, accent, face) {
  const W = 512;
  const H = 296;
  const [c, ctx] = canvas(W, H);
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, W, H);
  const cx = W / 2;
  // spicchi a V che partono dal muso
  const wedge = (a, b, col) => {
    for (const side of [-1, 1]) {
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.moveTo(cx, -20);
      ctx.lineTo(cx + side * a, H);
      ctx.lineTo(cx + side * b, H);
      ctx.closePath();
      ctx.fill();
    }
  };
  wedge(120, 178, '#ffffff');
  wedge(235, 330, accent);
  // punte delle ali bianche
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, 26, H);
  ctx.fillRect(W - 26, 0, 26, H);
  // stecche
  ctx.fillStyle = 'rgba(0,0,0,0.16)';
  for (let k = 1; k <= 5; k++) for (const side of [-1, 1]) ctx.fillRect(cx + side * k * 44 - 1, 0, 2, H);
  if (face) {
    const y = 176;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(cx, y, 74, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 6;
    ctx.strokeStyle = 'rgba(0,0,0,0.55)';
    ctx.stroke();
    ctx.imageSmoothingEnabled = false;
    const k = Math.max(1, Math.floor(118 / Math.max(face.width, face.height)));
    ctx.drawImage(face, Math.round(cx - (face.width * k) / 2), Math.round(y - (face.height * k) / 2), face.width * k, face.height * k);
  }
  return texture(c, { repeat: false });
}

export function gliderTexture(color) {
  const [c, ctx] = canvas(128, 32);
  const cols = [color, '#ffffff', color, '#ffd23f', color, '#ffffff', color];
  cols.forEach((col, i) => {
    ctx.fillStyle = col;
    ctx.fillRect((i * 128) / cols.length, 0, 128 / cols.length + 1, 32);
  });
  ctx.fillStyle = 'rgba(0,0,0,0.2)';
  ctx.fillRect(0, 28, 128, 4);
  return texture(c, { repeat: false });
}
