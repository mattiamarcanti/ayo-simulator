// Sfondi a più livelli (parallasse), terreno e piattaforme di ogni zona, disegnati nel codice.
// Ogni livello che scorre si ripete orizzontalmente senza giunture (larghezza TW).
import { PixelCanvas, makeRng, mix } from '../../pixel.js';
import { wordCells } from './coinWords.js';
import { bologna, colli } from './bologna.js';

// --------------------------------------------------------------- aiuti di disegno

function sample(stops, t) {
  for (let i = 1; i < stops.length; i++) {
    const [t1, c1] = stops[i];
    const [t0, c0] = stops[i - 1];
    if (t <= t1) return mix(c0, c1, (t - t0) / Math.max(0.0001, t1 - t0));
  }
  return stops[stops.length - 1][1];
}

// Cielo a fasce con una riga retinata tra una fascia e l'altra.
export function skyGradient(p, w, h, stops, band = 6) {
  for (let y = 0; y < h; y += band) {
    p.rect(0, y, w, band, sample(stops, y / h));
    if (y + band < h) p.dither(0, y + band - 1, w, 1, sample(stops, (y + band) / h), y / band);
  }
}

// Profilo periodico (si ripete ogni TW pixel): somma di sinusoidi con frequenze intere.
export function periodic(TW, rng, comps) {
  const phases = comps.map(() => rng() * Math.PI * 2);
  return Array.from({ length: TW }, (_, x) => comps.reduce(
    (sum, [f, a], i) => sum + a * Math.sin((2 * Math.PI * f * x) / TW + phases[i]), 0,
  ));
}

// Profilo pieno; sul versante in discesa una fascia d'ombra sotto la cresta.
export function ridge(p, heights, baseY, bottom, color, shadeColor = null, shadeDepth = 14) {
  heights.forEach((h, x) => {
    const top = Math.round(baseY - h);
    p.rect(x, top, 1, bottom - top, color);
    if (shadeColor && heights[(x + 1) % heights.length] < h) {
      p.rect(x, top, 1, Math.min(shadeDepth, bottom - top), shadeColor);
    }
  });
}

// Disegna qualcosa in x e, se sborda, anche dall'altra parte (per i livelli che si ripetono).
export function wrap(TW, x, w, draw) {
  draw(x);
  if (x + w > TW) draw(x - TW);
  if (x < 0) draw(x + TW);
}

function stars(p, w, h, rng, count, colors) {
  for (let i = 0; i < count; i++) p.px(rng.int(0, w - 1), rng.int(0, h - 1), rng.pick(colors));
}

export function halo(p, x, y, r, rgb) {
  for (const [k, a] of [[2.2, 0.06], [1.7, 0.08], [1.3, 0.12]]) p.circle(x, y, Math.round(r * k), `rgba(${rgb},${a})`);
}

export function cloud(p, x, y, s, color = '#ffffff', shadow = '#dceefc') {
  p.circle(x, y, 6 * s, color).circle(x + 9 * s, y - 3 * s, 8 * s, color).circle(x + 19 * s, y, 6 * s, color);
  p.rect(x - 4 * s, y, 28 * s, 5 * s, color).rect(x - 4 * s, y + 4 * s, 28 * s, 2 * s, shadow);
}

function pine(p, x, bottom, h, dark, light, snow = null) {
  const w = Math.round(h * 0.45);
  p.rect(x - 1, bottom - 4, 3, 4, '#4a3424');
  for (let k = 0; k < 3; k++) {
    const top = bottom - 4 - h + k * (h / 4);
    const half = Math.round((w * (k + 2)) / 4);
    p.poly([[x + 0.5, top], [x - half, top + h / 2], [x + half + 1, top + h / 2]], k % 2 ? light : dark);
    if (snow) p.rect(x - half + 2, Math.round(top + h / 2) - 1, half * 2 - 2, 1, snow);
  }
}

function palm(p, x, bottom, h, rng) {
  let px = x;
  for (let y = 0; y < h; y += 4) {
    px += Math.sin(y / 18) * 0.8;
    p.rect(Math.round(px) - 2, bottom - y - 4, 5, 4, y % 8 ? '#8a6a44' : '#a8865c');
  }
  const tx = Math.round(px);
  const ty = bottom - h;
  for (let k = 0; k < 7; k++) {
    const a = Math.PI + (k / 6) * Math.PI + rng() * 0.2;
    const len = 18 + rng.int(0, 8);
    for (let s = 0; s < len; s++) {
      const fx = tx + Math.cos(a) * s;
      const fy = ty + Math.sin(a) * s * 0.6 + (s * s) / 40;
      p.rect(Math.round(fx), Math.round(fy), 2, 2, s % 3 ? '#2f8a4a' : '#4aa85a');
    }
  }
  p.circle(tx, ty + 2, 3, '#6a4a2c');
}

// Scritta con l'alfabeto delle monete (coinWords.js), un quadretto s × s per pixel. Restituisce la larghezza.
export function pixelText(p, x, y, text, color, s = 1) {
  const { cells, width } = wordCells(text);
  for (const [cx, cy] of cells) p.rect(x + cx * s, y + cy * s, s, s, color);
  return width * s;
}

export const textWidth = (text, s = 1) => wordCells(text).width * s;

// Stalattiti che scendono dal soffitto.
function stalactites(p, w, rng, color, light) {
  for (let x = rng.int(0, 10); x < w; x += rng.int(8, 22)) {
    const len = rng.int(8, 30);
    const half = Math.max(2, Math.round(len / 5));
    p.poly([[x - half, 0], [x + half + 1, 0], [x + 0.5, len]], color);
    p.rect(x - half + 1, 0, 1, Math.round(len * 0.6), light);
  }
}

// Mattoni sfalsati in un rettangolo (le righe alterne sono spostate di mezzo mattone).
function bricks(p, x0, y0, w, h, body, mortar, bw = 12, bh = 6) {
  p.rect(x0, y0, w, h, body);
  for (let y = y0; y < y0 + h; y += bh) {
    p.rect(x0, y, w, 1, mortar);
    const off = ((y - y0) / bh) % 2 ? bw / 2 : 0;
    for (let x = x0 + off; x < x0 + w; x += bw) p.rect(x, y, 1, Math.min(bh, y0 + h - y), mortar);
  }
}

// Tubo fluorescente acceso sul soffitto.
function ceilingLight(p, x, y, len, rgb = '234,246,255') {
  p.rect(x, y, len, 3, '#eaf6ff').rect(x, y + 3, len, 1, '#9aa8b8');
  p.rect(x - 6, y + 4, len + 12, 6, `rgba(${rgb},0.08)`).rect(x - 2, y + 4, len + 4, 3, `rgba(${rgb},0.12)`);
}

// --------------------------------------------------------------- zone

export const PAINTERS = {
  pescarola: {
    sky(p, w, h, rng) {
      skyGradient(p, w, h, [[0, '#0d0a1f'], [0.55, '#231a40'], [0.85, '#46305e'], [1, '#6a3f66']]);
      stars(p, w, Math.round(h * 0.5), rng, 50, ['#8a86a8', '#5e5a80']);
      const mx = Math.round(w * 0.74);
      const my = Math.round(h * 0.16);
      halo(p, mx, my, 14, '242,236,214');
      p.circle(mx, my, 14, '#f2ecd6').circle(mx - 4, my - 3, 3, '#d8d0b4').circle(mx + 5, my + 4, 2, '#d8d0b4');
    },
    layers: [
      { factor: 0.12, TW: 512, height: 0.5, draw(p, TW, h, rng) {
        let x = 0;
        while (x < TW) {
          const w = Math.min(rng.int(24, 60), TW - x);
          const bh = rng.int(Math.round(h * 0.3), Math.round(h * 0.95));
          p.rect(x, h - bh, w, bh, '#1e1836');
          if (rng.chance(0.3)) p.rect(x + Math.round(w / 2), h - bh - 10, 1, 10, '#1e1836');
          for (let wy = h - bh + 6; wy < h - 6; wy += 7) {
            for (let wx = x + 3; wx < x + w - 3; wx += 6) if (rng.chance(0.07)) p.rect(wx, wy, 2, 3, '#e8c35a');
          }
          x += w;
        }
      } },
      { factor: 0.35, TW: 640, height: 0.46, draw(p, TW, h, rng) {
        let x = 0;
        while (x < TW) {
          const w = Math.min(rng.int(70, 130), TW - x);
          const bh = rng.int(Math.round(h * 0.55), h - 6);
          const wall = rng.pick(['#2e2748', '#352c52', '#2a2342']);
          p.rect(x, h - bh, w, bh, wall).rect(x, h - bh, w, 2, '#4a3f6a').rect(x + w - 4, h - bh, 4, bh, '#221c38');
          if (rng.chance(0.5)) p.rect(x + 10, h - bh - 8, 12, 8, '#221c38');
          for (let wy = h - bh + 10; wy < h - 34; wy += 14) {
            for (let wx = x + 7; wx < x + w - 12; wx += 13) {
              const lit = rng.chance(0.28);
              p.rect(wx, wy, 6, 8, lit ? rng.pick(['#ffcf5a', '#ffb347', '#9fd8ff']) : '#1a1530');
              if (lit) p.rect(wx, wy, 6, 2, '#fff0b8');
            }
            p.rect(x + 4, wy + 10, w - 10, 1, '#1a1530');
          }
          // graffiti alla base
          for (let k = 0; k < 2; k++) {
            if (!rng.chance(0.7)) continue;
            const gx = x + rng.int(4, Math.max(5, w - 30));
            const c = rng.pick(['#ff4fa0', '#4ef0ff', '#ffd23f', '#7dff6b']);
            p.rect(gx, h - 22, 22, 9, '#120e22').rect(gx + 1, h - 21, 20, 7, c);
            p.rect(gx + 4, h - 19, 3, 3, '#120e22').rect(gx + 10, h - 19, 6, 2, '#120e22');
          }
          x += w + rng.int(0, 6);
        }
      } },
      { factor: 0.7, TW: 576, height: 0.36, draw(p, TW, h) {
        for (const lx of [70, 358]) {
          p.poly([[lx + 19, h - 150], [lx - 16, h], [lx + 58, h]], 'rgba(255,220,120,0.07)');
          p.rect(lx, h - 156, 4, 156, '#151320').rect(lx, h - 156, 22, 3, '#151320');
          p.rect(lx + 14, h - 155, 11, 5, '#2a2838').rect(lx + 16, h - 150, 7, 2, '#ffe9a0');
          halo(p, lx + 19, h - 149, 5, '255,233,160');
        }
        p.rect(0, h - 24, TW, 2, '#14121e').rect(0, h - 14, TW, 1, '#14121e');
        for (let x = 0; x < TW; x += 16) p.rect(x, h - 26, 2, 26, '#14121e');
      } },
    ],
    ground(p, D) {
      p.rect(0, 0, 64, D, '#2a2b36');
      p.rect(0, 0, 64, 3, '#c2c6d2').rect(0, 3, 64, 7, '#8a8f9e').rect(0, 10, 64, 2, '#4a4e5c');
      p.rect(31, 0, 1, 10, '#6e7382').rect(63, 0, 1, 10, '#6e7382');
      const rng = makeRng(7);
      for (let i = 0; i < 70; i++) p.px(rng.int(0, 63), rng.int(14, D - 1), rng.pick(['#383a48', '#22232e']));
      p.rect(10, 40, 18, 3, '#e8c35a').rect(42, 40, 18, 3, '#e8c35a');
      for (let y = 70; y < D; y += 8) p.dither(0, y, 64, 1, '#1e1f28');
    },
    platform(p) {
      p.rect(0, 2, 32, 6, '#8a5a3c').rect(0, 2, 32, 1, '#b07a50').rect(0, 7, 32, 1, '#5e3a24');
      p.px(3, 4, '#d8d0c4').px(28, 4, '#d8d0c4').rect(12, 5, 6, 1, '#6e4630');
      p.rect(0, 9, 32, 3, '#6a7080').rect(0, 9, 32, 1, '#9aa3b4');
    },
    loop: ['#ff4fa0', '#4a4058', '#221c38'],
  },

  space: {
    sky(p, w, h, rng) {
      skyGradient(p, w, h, [[0, '#04020c'], [0.5, '#0c0624'], [0.85, '#1d0b3c'], [1, '#2c0f4a']]);
      for (const [x, y, r, c] of [[0.2, 0.3, 60, '255,79,160'], [0.75, 0.55, 70, '78,240,255'], [0.5, 0.8, 50, '160,90,255']]) {
        p.circle(Math.round(w * x), Math.round(h * y), r, `rgba(${c},0.05)`);
        p.circle(Math.round(w * x), Math.round(h * y), Math.round(r * 0.6), `rgba(${c},0.06)`);
      }
      stars(p, w, h, rng, Math.round((w * h) / 900), ['#ffffff', '#bcd4ff', '#ffe9b0', '#8a86c8']);
      // galassia a spirale
      const gx = Math.round(w * 0.3);
      const gy = Math.round(h * 0.22);
      for (let arm = 0; arm < 2; arm++) {
        for (let t = 0; t < 9; t += 0.07) {
          const r = 2 + t * 3.2;
          const a = t + arm * Math.PI;
          const c = t < 3 ? '#fff4d8' : t < 6 ? '#c8a8ff' : '#6a5aa8';
          p.px(Math.round(gx + Math.cos(a) * r), Math.round(gy + Math.sin(a) * r * 0.55), c);
        }
      }
      p.ellipse(gx, gy, 3, 2, '#ffffff');
      for (let i = 0; i < 6; i++) {
        const sx = rng.int(10, w - 10);
        const sy = rng.int(10, h - 10);
        p.rect(sx - 2, sy, 5, 1, '#ffffff').rect(sx, sy - 2, 1, 5, '#ffffff');
      }
    },
    layers: [
      { factor: 0.04, TW: 900, height: 1, draw(p, TW, h) {
        const px = 220;
        const py = Math.round(h * 0.38);
        const r = 44;
        p.ellipse(px, py, r + 24, 7, 'rgba(240,220,180,0.55)');
        p.circle(px, py, r, '#c86b4a');
        for (let y = -r; y <= r; y += 9) p.ellipse(px, py + y, Math.round(Math.sqrt(r * r - y * y)), 2, '#e08a5a');
        p.circle(px + 16, py - 10, r - 6, 'rgba(255,255,255,0.06)');
        p.rect(px - r - 24, py, (r + 24) * 2, 2, 'rgba(240,220,180,0.7)');
        p.circle(640, Math.round(h * 0.6), 14, '#5ab4ff').circle(646, Math.round(h * 0.6) - 3, 11, '#2a5a9a');
      } },
      { factor: 0.15, TW: 640, height: 0.7, draw(p, TW, h, rng) {
        for (let i = 0; i < 9; i++) {
          const r = rng.int(3, 11);
          const x = rng.int(0, TW);
          const y = rng.int(r, h - r);
          wrap(TW, x - r, r * 2, (ox) => {
            p.circle(ox + r, y, r, '#3a3050').circle(ox + r - 1, y - 1, Math.max(1, r - 3), '#4a4066');
            p.px(ox + r + 1, y + 1, '#2a2240');
          });
        }
      } },
      { factor: 0.35, TW: 800, height: 0.55, draw(p, TW, h) {
        const x = 300;
        const y = Math.round(h * 0.4);
        p.rect(x - 70, y - 2, 140, 4, '#2c2848');
        for (let k = -1; k <= 1; k += 2) {
          p.rect(x + k * 80 - 22, y - 16, 44, 32, '#2a3a6a');
          for (let gx = 0; gx < 44; gx += 6) p.rect(x + k * 80 - 22 + gx, y - 16, 1, 32, '#1c2848');
        }
        p.circle(x, y, 18, '#2c2848').rect(x - 10, y - 26, 20, 52, '#2c2848');
        for (let k = 0; k < 5; k++) p.rect(x - 6 + (k % 3) * 5, y - 20 + k * 8, 2, 2, '#4ef0ff');
        p.rect(x - 1, y - 40, 2, 14, '#2c2848').px(x, y - 41, '#ff4fa0');
      } },
    ],
    ground(p, D) {
      p.rect(0, 0, 64, D, '#1a1e30');
      p.rect(0, 0, 64, 2, '#4ef0ff').rect(0, 2, 64, 10, '#9aa6bc').rect(0, 2, 64, 1, '#c8d2e4');
      for (let x = 4; x < 64; x += 16) p.px(x, 7, '#5a6478');
      p.rect(0, 12, 64, 3, '#5a6478');
      for (let y = 15; y < D; y += 32) {
        p.line(0, y, 31, y + 31, '#2c3350').line(63, y, 32, y + 31, '#2c3350');
        p.rect(31, y + 14, 2, 2, '#4ef0ff');
      }
      for (let y = 60; y < D; y += 6) p.dither(0, y, 64, 1, '#10121e', y);
    },
    platform(p) {
      p.rect(0, 1, 32, 8, '#9aa6bc').rect(0, 1, 32, 1, '#4ef0ff').rect(0, 8, 32, 1, '#5a6478');
      p.px(4, 4, '#5a6478').px(27, 4, '#5a6478');
      p.rect(3, 10, 26, 2, 'rgba(78,240,255,0.5)');
    },
    loop: ['#4ef0ff', '#5a6478', '#2c3350'],
  },

  desert: {
    sky(p, w, h) {
      skyGradient(p, w, h, [[0, '#3f8fd8'], [0.45, '#7cc0ec'], [0.75, '#cfe8f0'], [1, '#ffe1a0']]);
      const sx = Math.round(w * 0.7);
      const sy = Math.round(h * 0.2);
      halo(p, sx, sy, 22, '255,240,200');
      p.circle(sx, sy, 22, '#fff4c8').circle(sx, sy, 17, '#fffbe6');
    },
    layers: [
      { factor: 0.08, TW: 800, height: 0.3, draw(p, TW, h, rng) {
        const hs = periodic(TW, rng, [[2, 14], [3, 9], [7, 3]]).map((v) => v + h * 0.55);
        ridge(p, hs, h, h, '#f2d8a0', '#e6c78c');
      } },
      { factor: 0.25, TW: 720, height: 0.3, draw(p, TW, h, rng) {
        const hs = periodic(TW, rng, [[2, 16], [5, 6]]).map((v) => v + h * 0.5);
        ridge(p, hs, h, h, '#e3b46a', '#cf9e56');
        // carovana di cammelli sulla cresta
        for (let k = 0; k < 3; k++) {
          const cx = 230 + k * 34;
          const cy = Math.round(h - hs[cx]);
          const c = '#7a4f2c';
          p.ellipse(cx, cy - 12, 9, 4, c).circle(cx - 2, cy - 16, 3, c);
          p.rect(cx + 7, cy - 18, 3, 7, c).rect(cx + 8, cy - 20, 5, 3, c);
          for (const lx of [-6, -2, 3, 6]) p.rect(cx + lx, cy - 9, 2, 9, c);
        }
        // oasi
        p.ellipse(560, Math.round(h - hs[560]) + 4, 26, 4, '#5ab4e8');
        palm(p, 545, Math.round(h - hs[545]) + 2, 34, rng);
        palm(p, 580, Math.round(h - hs[580]) + 2, 26, rng);
      } },
      { factor: 0.6, TW: 640, height: 0.12, draw(p, TW, h, rng) {
        for (let i = 0; i < 6; i++) {
          const x = rng.int(0, TW - 20);
          if (rng.chance(0.5)) p.ellipse(x, h - 4, 7, 4, '#c09a6a').ellipse(x - 1, h - 6, 4, 2, '#d8b484');
          else for (let k = 0; k < 6; k++) p.line(x, h, x - 6 + k * 2.4, h - 8 - (k % 2) * 3, '#8a7a4a');
        }
      } },
    ],
    ground(p, D) {
      p.rect(0, 0, 64, D, '#e8c27a');
      p.rect(0, 0, 64, 2, '#f8e2b0');
      for (let y = 6; y < D; y += 7) {
        for (let x = 0; x < 64; x++) {
          const yy = y + Math.round(Math.sin(((x + y * 3) / 64) * Math.PI * 4) * 1.5);
          if ((x + y) % 5) p.px(x, yy, y < 40 ? '#d6aa62' : '#c89a58');
        }
      }
      for (let y = 90; y < D; y += 5) p.dither(0, y, 64, 1, '#c08e4e', y);
    },
    platform(p) {
      p.rect(0, 1, 32, 10, '#d6aa62').rect(0, 1, 32, 2, '#f0d09a').rect(0, 10, 32, 1, '#a87a3e');
      p.line(9, 4, 12, 9, '#b88a4a').line(22, 3, 20, 8, '#b88a4a');
    },
    loop: ['#ffd23f', '#c4622d', '#7a3d1a'],
  },

  // Bologna: Centro storico e Colli bolognesi (disegni in bologna.js)
  bologna,
  colli,

  medina: {
    sky(p, w, h) {
      skyGradient(p, w, h, [[0, '#3b8fe8'], [0.5, '#6fb6f2'], [1, '#b8e2ff']]);
      cloud(p, Math.round(w * 0.15), Math.round(h * 0.18), 1);
      cloud(p, Math.round(w * 0.65), Math.round(h * 0.3), 2);
    },
    layers: [
      { factor: 0.1, TW: 768, height: 0.42, draw(p, TW, h, rng) {
        const hs = periodic(TW, rng, [[1, 18], [3, 8]]).map((v) => v + h * 0.45);
        ridge(p, hs, h, h, '#e9e2d4');
        for (let x = 0; x < TW; x += rng.int(9, 16)) {
          const top = Math.round(h - hs[x]);
          const bw = rng.int(8, 14);
          const bh = rng.int(8, 22);
          p.rect(x, top - bh + 6, bw, bh, '#f6f3ec').rect(x + bw - 3, top - bh + 6, 3, bh, '#ddd5c6');
          if (rng.chance(0.4)) p.rect(x + 3, top - bh + 10, 2, 3, '#4f86e0');
          if (rng.chance(0.08)) p.circle(x + Math.round(bw / 2), top - bh + 6, Math.round(bw / 2), '#f6f3ec');
        }
        const mx = 420;
        const mt = Math.round(h - hs[mx]);
        p.rect(mx, mt - 62, 14, 66, '#ece4d2').rect(mx + 10, mt - 62, 4, 66, '#d8cfbc');
        p.rect(mx - 2, mt - 66, 18, 4, '#ece4d2').rect(mx + 3, mt - 74, 8, 8, '#ece4d2').px(mx + 7, mt - 76, '#d8b84a');
        for (let y = mt - 54; y < mt - 10; y += 12) p.rect(mx + 5, y, 3, 5, '#7aa0d8');
      } },
      { factor: 0.38, TW: 768, height: 0.55, draw(p, TW, h, rng) {
        let x = 0;
        while (x < TW) {
          const w = Math.min(rng.int(70, 120), TW - x);
          const bh = rng.int(Math.round(h * 0.5), h - 16);
          const top = h - bh;
          p.rect(x, top, w, bh, '#f4f1ea').rect(x + w - 6, top, 6, bh, '#dcd6cc').rect(x, top, w, 3, '#e4ded2');
          p.rect(x - 1, top - 4, w + 2, 4, '#e8e2d6');
          // porta blu ad arco
          if (w > 40) {
            const dx = x + Math.round(w / 2) - 9;
            p.rect(dx, h - 30, 18, 30, '#2f6fd6').circle(dx + 9, h - 30, 9, '#2f6fd6').rect(dx - 2, h - 2, 22, 2, '#cfc8ba');
            for (let s = 0; s < 4; s++) p.px(dx + 4 + (s % 2) * 9, h - 22 + Math.floor(s / 2) * 10, '#ffd23f');
          }
          for (let wy = top + 12; wy < h - 44; wy += 26) {
            const wx = x + rng.int(8, Math.max(9, w - 26));
            p.rect(wx, wy, 14, 14, '#2f6fd6').rect(wx + 2, wy + 2, 10, 10, '#173a7a');
            for (let g = 0; g < 3; g++) p.rect(wx + 3 + g * 3, wy + 2, 1, 10, '#6aa0f0');
            if (rng.chance(0.4)) p.rect(wx - 2, wy + 14, 18, 4, '#3a9a4a');
          }
          if (rng.chance(0.4)) {
            const bx = x + rng.int(0, Math.max(1, w - 30));
            for (let k = 0; k < 6; k++) p.circle(bx + rng.int(0, 26), top + rng.int(2, 30), rng.int(3, 6), '#e84f9a');
          }
          if (rng.chance(0.5) && w > 50) {
            const ax = x + 6;
            for (let s = 0; s < w - 12; s += 8) p.rect(ax + s, h - 50, 8, 6, (s / 8) % 2 ? '#f4f1ea' : '#e8603a');
          }
          x += w + rng.int(2, 10);
        }
      } },
      { factor: 0.72, TW: 640, height: 0.42, draw(p, TW, h, rng) {
        palm(p, 110, h, Math.round(h * 0.8), rng);
        palm(p, 440, h, Math.round(h * 0.65), rng);
      } },
    ],
    ground(p, D) {
      p.rect(0, 0, 64, D, '#d9b48a');
      for (let x = 0; x < 64; x += 4) {
        p.rect(x, 0, 4, 4, (x / 4) % 2 ? '#f4f4f4' : '#2f6fd6');
        p.rect(x, 4, 4, 4, (x / 4) % 2 ? '#2f6fd6' : '#ffd23f');
      }
      p.rect(0, 8, 64, 2, '#1a3f8a');
      for (let y = 10; y < D; y += 8) {
        p.rect(0, y + 7, 64, 1, '#b8916a');
        const off = ((y - 10) / 8) % 2 ? 8 : 0;
        for (let x = off; x < 64; x += 16) p.rect(x, y, 1, 8, '#b8916a');
      }
      for (let y = 80; y < D; y += 5) p.dither(0, y, 64, 1, '#b8916a', y);
    },
    platform(p) {
      for (let x = 0; x < 32; x += 8) p.rect(x, 0, 8, 4, (x / 8) % 2 ? '#f4f1ea' : '#e8603a');
      for (let x = 0; x < 32; x += 4) p.poly([[x, 4], [x + 4, 4], [x + 2, 7]], (x / 4) % 4 < 2 ? '#e8603a' : '#f4f1ea');
      p.rect(0, 8, 32, 4, '#8a5a34').rect(0, 8, 32, 1, '#a8774f');
    },
    loop: ['#2f6fd6', '#f4f1ea', '#1a3f8a'],
  },

  sea: {
    sky(p, w, h) {
      skyGradient(p, w, h, [[0, '#4aa8ec'], [0.6, '#8fd0f6'], [1, '#d8f2ff']]);
      const sx = Math.round(w * 0.24);
      const sy = Math.round(h * 0.16);
      halo(p, sx, sy, 18, '255,250,220');
      p.circle(sx, sy, 18, '#fffbe6');
      cloud(p, Math.round(w * 0.6), Math.round(h * 0.12), 1);
      cloud(p, Math.round(w * 0.85), Math.round(h * 0.34), 1);
    },
    layers: [
      { factor: 0.05, TW: 900, height: 0.34, draw(p, TW, h, rng) {
        const horizon = 40;
        for (let y = horizon; y < h; y += 4) p.rect(0, y, TW, 4, mix('#5ab8ee', '#2f8fd0', (y - horizon) / (h - horizon)));
        for (let i = 0; i < 90; i++) p.rect(rng.int(0, TW - 6), rng.int(horizon + 4, h - 2), rng.int(2, 6), 1, '#bfe8ff');
        // costa con le case bianche e blu
        p.poly([[480, horizon + 1], [520, horizon - 26], [700, horizon - 30], [760, horizon + 1]], '#c8b89a');
        for (let x = 528; x < 690; x += rng.int(7, 11)) {
          const y = horizon - 26 - rng.int(0, 10);
          p.rect(x, y, 7, 7, '#f6f3ec');
          if (rng.chance(0.5)) p.rect(x + 2, y + 2, 2, 3, '#2f6fd6');
        }
      } },
      { factor: 0.22, TW: 700, height: 0.22, draw(p, TW, h) {
        for (const [x, s] of [[150, 1], [480, 0.7]]) {
          const b = h - 6;
          p.poly([[x - 16 * s, b - 6 * s], [x + 18 * s, b - 6 * s], [x + 12 * s, b], [x - 10 * s, b]], '#f4f4f4');
          p.rect(x - 10 * s, b - 4 * s, 22 * s, 2, '#c43a3a');
          p.rect(x, b - 40 * s, 2, 34 * s, '#6a4a2c');
          p.poly([[x + 2, b - 40 * s], [x + 2, b - 8 * s], [x + 22 * s, b - 8 * s]], '#ffffff');
          p.poly([[x - 1, b - 34 * s], [x - 1, b - 9 * s], [x - 16 * s, b - 9 * s]], '#f0f4f8');
        }
      } },
    ],
    ground(p, D) {
      p.rect(0, 0, 64, D, '#1f78c0');
      for (let x = 0; x < 64; x++) {
        const y = 2 + Math.round(Math.sin((x / 64) * Math.PI * 4) * 1.5);
        p.rect(x, 0, 1, y, '#bfe8ff').px(x, y, '#ffffff');
      }
      p.rect(0, 5, 64, 4, '#4fb8ee').rect(0, 9, 64, 22, '#2f8fd8').rect(0, 31, 64, 50, '#2378c0');
      p.rect(0, 81, 64, Math.max(0, D - 81), '#1c62a8');
      const rng = makeRng(3);
      for (let i = 0; i < 16; i++) p.rect(rng.int(0, 58), rng.int(12, D - 2), rng.int(3, 6), 1, '#7fd0ff');
    },
    platform(p) {
      p.rect(0, 2, 32, 8, '#a8794a').rect(0, 2, 32, 2, '#c89a68');
      for (let x = 7; x < 32; x += 8) p.rect(x, 2, 1, 8, '#7a5634');
      p.rect(0, 10, 32, 2, '#bfe8ff');
    },
    loop: ['#ffffff', '#e04848', '#2f6fd6'],
  },

  dolomiti: {
    sky(p, w, h) {
      skyGradient(p, w, h, [[0, '#2a6fd8'], [0.5, '#5fa4ec'], [0.9, '#bfe2ff'], [1, '#e8f4ff']]);
      cloud(p, Math.round(w * 0.1), Math.round(h * 0.14), 1);
    },
    layers: [
      { factor: 0.06, TW: 900, height: 0.62, draw(p, TW, h, rng) {
        const base = periodic(TW, rng, [[3, 34], [7, 16], [13, 8], [29, 4]]);
        const hs = base.map((v, x) => v + h * 0.55 + Math.abs(Math.sin((x / TW) * Math.PI * 11)) * 26);
        const snowLine = h * 0.72;
        hs.forEach((v, x) => {
          const top = Math.round(h - v);
          const right = hs[(x + 1) % TW] < v;
          p.rect(x, top, 1, h - top, right ? '#b98a86' : '#d9a99a');
          if (x % 7 === 0) p.rect(x, top + 6, 1, Math.max(0, h - top - 30), '#c8988c');
          if (v > snowLine) p.rect(x, top, 1, Math.round((v - snowLine) * 0.6) + 2, right ? '#dfe8f6' : '#ffffff');
        });
      } },
      { factor: 0.2, TW: 720, height: 0.42, draw(p, TW, h, rng) {
        const hs = periodic(TW, rng, [[2, 24], [5, 10], [11, 4]]).map((v) => v + h * 0.55);
        hs.forEach((v, x) => {
          const top = Math.round(h - v);
          p.rect(x, top, 1, h - top, hs[(x + 1) % TW] < v ? '#5a6c88' : '#6c7f9c');
          if (v > h * 0.72) p.rect(x, top, 1, 4, '#e8f0fa');
        });
        for (let x = 0; x < TW; x += 5) pine(p, x + rng.int(0, 3), h, rng.int(10, 18), '#1f4a3a', '#2a5a48');
      } },
      { factor: 0.45, TW: 640, height: 0.4, draw(p, TW, h, rng) {
        p.line(0, 16, TW, 16, '#2a2a38');
        p.rect(318, 16, 6, h - 16, '#3a3a48').rect(306, 14, 30, 4, '#3a3a48');
        for (let y = 24; y < h; y += 12) p.line(318, y, 323, y + 12, '#2a2a38');
        for (const cx of [150, 470]) {
          p.rect(cx, 16, 2, 18, '#2a2a38').rect(cx - 9, 34, 20, 4, '#e53b3b').rect(cx - 9, 38, 2, 6, '#2a2a38');
        }
        for (let i = 0; i < 8; i++) {
          const x = rng.int(0, TW);
          const ph = rng.int(Math.round(h * 0.35), Math.round(h * 0.75));
          wrap(TW, x - 20, 40, (ox) => pine(p, ox + 20, h, ph, '#1e4636', '#2a5a48', '#f4f8ff'));
        }
      } },
    ],
    ground(p, D) {
      p.rect(0, 0, 64, D, '#e6f0ff');
      p.rect(0, 0, 64, 3, '#ffffff');
      for (let x = 0; x < 64; x += 8) p.rect(x + 2, 3, 4, 1, '#ffffff');
      p.rect(0, 20, 64, 40, '#d4e2f6').rect(0, 60, 64, 60, '#c2d4ee').rect(0, 120, 64, Math.max(0, D - 120), '#b2c6e6');
      const rng = makeRng(11);
      for (let i = 0; i < 24; i++) p.px(rng.int(0, 63), rng.int(4, D - 1), '#ffffff');
      for (let i = 0; i < 6; i++) p.rect(rng.int(0, 50), rng.int(8, 60), rng.int(6, 14), 1, '#c2d4ee');
    },
    platform(p) {
      p.rect(0, 3, 32, 9, '#7a8494').rect(0, 11, 32, 1, '#5c6474').px(8, 7, '#5c6474').px(22, 8, '#5c6474');
      p.rect(0, 0, 32, 4, '#ffffff').rect(4, 4, 6, 1, '#ffffff').rect(20, 4, 4, 1, '#ffffff');
    },
    loop: ['#ffffff', '#e53b3b', '#7a8494'],
  },

  // Pescarola, Centro Sportivo: palazzi e alberi, la tribuna con i fari, la rete col canestro e la pista di atletica.
  sport: {
    sky(p, w, h, rng) {
      skyGradient(p, w, h, [[0, '#3a78d0'], [0.55, '#78b4ee'], [0.9, '#bfe0f6'], [1, '#ffe2b0']]);
      const sx = Math.round(w * 0.22);
      const sy = Math.round(h * 0.14);
      halo(p, sx, sy, 12, '255,240,190');
      p.circle(sx, sy, 12, '#fff2c0').circle(sx, sy, 9, '#fff8de');
      for (let k = 0; k < 4; k++) {
        cloud(p, rng.int(0, w - 40), rng.int(Math.round(h * 0.08), Math.round(h * 0.45)), rng.pick([1, 1, 2]));
      }
    },
    layers: [
      { factor: 0.12, TW: 512, height: 0.48, draw(p, TW, h, rng) {
        let x = 0;
        while (x < TW) {
          const w = Math.min(rng.int(30, 70), TW - x);
          const bh = rng.int(Math.round(h * 0.3), Math.round(h * 0.8));
          p.rect(x, h - bh, w, bh, '#8aa0bc').rect(x, h - bh, w, 2, '#a8bcd4');
          for (let wy = h - bh + 6; wy < h - 8; wy += 8) {
            for (let wx = x + 4; wx < x + w - 4; wx += 7) p.rect(wx, wy, 3, 4, '#a8bcd4');
          }
          x += w + rng.int(6, 24);
        }
        for (let k = 0; k < 16; k++) {
          const r = rng.int(10, 18);
          const tx = rng.int(0, TW - 1);
          wrap(TW, tx - r, r * 2 + 1, (xx) => p.circle(xx + r, h - r + 4, r, k % 2 ? '#4f8a5e' : '#5a9a68'));
        }
        p.rect(0, h - 6, TW, 6, '#4f8a5e');
      } },
      { factor: 0.35, TW: 640, height: 0.42, draw(p, TW, h, rng) {
        // tribuna con il pubblico
        const top = Math.round(h * 0.4);
        p.rect(0, top, TW, h - top, '#4a5a78');
        for (let y = top + 7; y < h - 8; y += 6) {
          p.rect(0, y, TW, 1, '#3a4864');
          for (let x = rng.int(0, 3); x < TW - 2; x += rng.int(3, 6)) {
            if (rng.chance(0.65)) p.rect(x, y - 3, 2, 3, rng.pick(['#ff4f6a', '#ffd23f', '#4ec8ff', '#f4f4f4', '#7dff6b', '#ff9a3c']));
          }
        }
        p.rect(0, h - 8, TW, 8, '#3a4864');
        p.rect(0, top - 8, TW, 4, '#c8d0dc').rect(0, top - 4, TW, 4, '#8a93a6');
        for (let x = 20; x < TW; x += 80) p.rect(x, top - 4, 3, h - top + 4, '#6a7488');
        // torri dei fari
        for (const lx of [110, 430]) {
          p.rect(lx, 10, 4, h - 10, '#5a6170');
          p.rect(lx - 12, 0, 28, 13, '#3a404c');
          for (let k = 0; k < 4; k++) for (let j = 0; j < 2; j++) p.rect(lx - 10 + k * 7, 2 + j * 6, 5, 4, '#fff6c8');
        }
      } },
      { factor: 0.7, TW: 576, height: 0.3, draw(p, TW, h) {
        // rete metallica a rombi
        const ft = Math.max(0, h - 58);
        for (let y = ft; y < h; y++) {
          for (let x = 0; x < TW; x++) {
            if ((x + y) % 8 === 0 || (x - y + 4096) % 8 === 0) p.px(x, y, 'rgba(40,52,64,0.45)');
          }
        }
        p.rect(0, ft, TW, 3, '#5a6170').rect(0, ft, TW, 1, '#8a93a6');
        for (let x = 0; x < TW; x += 48) p.rect(x, ft, 3, h - ft, '#4a5060');
        // canestro
        const bx = 300;
        const top = Math.max(0, h - 130);
        p.rect(bx, top + 12, 5, h - top - 12, '#3a404c');
        p.rect(bx - 24, top, 26, 18, '#f4f4f4').rect(bx - 24, top, 26, 1, '#c8d0dc');
        p.rect(bx - 16, top + 6, 10, 8, '#e53b3b').rect(bx - 14, top + 8, 6, 4, '#f4f4f4');
        p.rect(bx - 34, top + 15, 12, 2, '#ff7a1c');
        for (let k = 0; k < 4; k++) p.line(bx - 33 + k * 3, top + 17, bx - 31 + k * 2, top + 25, '#f4f4f4');
      } },
    ],
    ground(p, D) {
      p.rect(0, 0, 64, D, '#5a2a22');
      p.rect(0, 0, 64, 3, '#7ad86a').rect(0, 3, 64, 14, '#c4483a').rect(0, 3, 64, 1, '#e06a58');
      p.rect(0, 9, 64, 1, '#f4f4f4').rect(0, 16, 64, 1, '#9a3428');
      const rng = makeRng(11);
      for (let i = 0; i < 40; i++) p.px(rng.int(0, 63), rng.int(4, 15), '#a83a2e');
      for (let i = 0; i < 60; i++) p.px(rng.int(0, 63), rng.int(20, D - 1), rng.pick(['#6a3428', '#4a221c']));
      for (let y = 70; y < D; y += 8) p.dither(0, y, 64, 1, '#3e1c18');
    },
    platform(p) {
      // panchina
      p.rect(0, 2, 32, 4, '#3a7fd0').rect(0, 2, 32, 1, '#6aa8ec').rect(0, 6, 32, 2, '#24548e');
      p.rect(3, 8, 3, 4, '#5a6170').rect(26, 8, 3, 4, '#5a6170');
      p.rect(0, 9, 32, 1, '#5a6170');
    },
    loop: ['#ffffff', '#d84a3a', '#5a6170'],
  },

  // Sottoterra, Resti romani: grotta con l'acquedotto, le colonne, le torce e il pavimento a mosaico.
  roman: {
    sky(p, w, h, rng) {
      skyGradient(p, w, h, [[0, '#0c0806'], [0.6, '#1e1410'], [1, '#3a2618']]);
      stars(p, w, h, rng, Math.round((w * h) / 500), ['#2a1e16', '#160e0a', '#3a2a1e']);
      stalactites(p, w, rng, '#2a1e16', '#3e2e22');
    },
    layers: [
      { factor: 0.1, TW: 640, height: 0.56, draw(p, TW, h) {
        // acquedotto a due piani di archi
        const top = Math.round(h * 0.3);
        bricks(p, 0, top, TW, h - top, '#4a3828', '#3a2a1e', 16, 8);
        for (const [y0, arch, pier] of [[top + 10, 22, 64], [Math.round(h * 0.62), 26, 64]]) {
          for (let x = 0; x < TW; x += pier) {
            const cx = x + pier / 2;
            p.circle(cx, y0 + arch, arch, '#140c08').rect(cx - arch, y0 + arch, arch * 2 + 1, h, '#140c08');
          }
          p.rect(0, y0 - 4, TW, 3, '#5e4632');
        }
        p.rect(0, top, TW, 3, '#6e5440');
      } },
      { factor: 0.35, TW: 576, height: 0.5, draw(p, TW, h, rng) {
        // colonne, alcune spezzate
        const xs = [40, 136, 232, 328, 424, 520];
        const tall = xs.map(() => rng.chance(0.6));
        xs.forEach((x, k) => {
          const ch = tall[k] ? h - 10 : rng.int(Math.round(h * 0.35), Math.round(h * 0.7));
          const top = h - ch;
          p.rect(x, top, 18, ch, '#c9b48e').rect(x, top, 4, ch, '#e6d6b4').rect(x + 14, top, 4, ch, '#8f7a58');
          for (let fx = x + 6; fx < x + 14; fx += 3) p.rect(fx, top, 1, ch, '#a8946e');
          p.rect(x - 4, h - 8, 26, 8, '#a8946e').rect(x - 4, h - 8, 26, 2, '#c9b48e');
          if (tall[k]) {
            p.rect(x - 5, top, 28, 6, '#e6d6b4').rect(x - 5, top + 5, 28, 2, '#8f7a58');
            if (tall[(k + 1) % xs.length] && k < xs.length - 1) p.rect(x + 18, top, xs[k + 1] - x - 18, 8, '#b8a47e');
          } else {
            p.poly([[x, top], [x + 5, top - 5], [x + 10, top - 1], [x + 14, top - 6], [x + 18, top]], '#c9b48e');
          }
        });
        // pezzi di colonna a terra
        for (const x of [90, 380]) p.ellipse(x, h - 6, 14, 6, '#a8946e').ellipse(x - 10, h - 6, 4, 6, '#c9b48e');
      } },
      { factor: 0.7, TW: 640, height: 0.4, draw(p, TW, h) {
        // torce accese
        for (const x of [120, 440]) {
          const ty = Math.max(20, h - 120);
          halo(p, x + 2, ty - 4, 18, '255,170,60');
          p.rect(x, ty, 4, h - ty, '#3a2618').rect(x - 3, ty, 10, 3, '#5a3a22');
          p.ellipse(x + 2, ty - 5, 5, 7, '#ff7a1c').ellipse(x + 2, ty - 3, 3, 4, '#ffd23f').px(x + 2, ty - 1, '#fff3b0');
        }
        // anfore appoggiate
        for (const x of [260, 560]) {
          p.ellipse(x, h - 12, 7, 10, '#a84e22').rect(x - 3, h - 26, 6, 6, '#a84e22').rect(x - 4, h - 27, 8, 2, '#8a3a18');
          p.rect(x - 5, h - 14, 10, 2, '#3a2618');
        }
      } },
    ],
    ground(p, D) {
      p.rect(0, 0, 64, D, '#3a2618');
      p.rect(0, 0, 64, 2, '#f4ead4');
      // mosaico: fascia a onde rosse e nere su fondo chiaro
      for (let y = 2; y < 18; y += 2) {
        for (let x = 0; x < 64; x += 2) {
          const wave = Math.round(5 + Math.sin((x / 64) * Math.PI * 4) * 3);
          const row = (y - 2) / 2;
          let c = (x / 2 + row) % 2 ? '#e6d6b4' : '#d8c6a0';
          if (row === wave) c = '#b8442e';
          else if (row === wave + 1) c = '#2a1e16';
          if (row === 0 || row === 7) c = '#8f2e1e';
          p.rect(x, y, 2, 2, c);
        }
      }
      p.rect(0, 18, 64, 2, '#8f7a58');
      const rng = makeRng(5);
      for (let i = 0; i < 50; i++) p.px(rng.int(0, 63), rng.int(22, D - 1), rng.pick(['#4a3424', '#2a1c12', '#5a4230']));
      for (let y = 70; y < D; y += 8) p.dither(0, y, 64, 1, '#24160e');
    },
    platform(p) {
      // lastra di marmo
      p.rect(0, 1, 32, 10, '#e6d6b4').rect(0, 1, 32, 2, '#f4ead4').rect(0, 10, 32, 2, '#8f7a58');
      p.line(8, 3, 12, 7, '#c9b48e').line(12, 7, 11, 10, '#c9b48e').line(22, 4, 26, 6, '#c9b48e');
    },
    loop: ['#d8b04a', '#8f7a58', '#3a2618'],
  },

  // Sottoterra, Metropolitana: galleria, banchina con le piastrelle bianche, la M rossa e i manifesti.
  metro: {
    sky(p, w, h, rng) {
      skyGradient(p, w, h, [[0, '#0a0a10'], [0.7, '#16161e'], [1, '#24242e']]);
      p.rect(0, 0, w, 16, '#2a2a34').rect(0, 16, w, 2, '#1a1a22');
      for (let x = rng.int(10, 40); x < w - 50; x += 110) ceilingLight(p, x, 18, 44);
      for (const y of [24, 30]) p.line(0, y, w, y + 4, '#3a3a44');
    },
    layers: [
      { factor: 0.1, TW: 600, height: 0.6, draw(p, TW, h) {
        // galleria con le costole e l'imbocco buio da cui arriva un treno
        p.rect(0, 0, TW, h, '#1c1c24');
        for (let x = 0; x < TW; x += 40) p.rect(x, 0, 4, h, '#24242e');
        for (const cx of [150, 450]) {
          const r = Math.min(120, Math.round(h * 0.42));
          p.circle(cx, h - r + 10, r + 6, '#3a3a44').circle(cx, h - r + 10, r, '#08080c');
          p.rect(cx - r - 6, h - r + 10, r * 2 + 13, r, '#3a3a44').rect(cx - r, h - r + 10, r * 2 + 1, r, '#08080c');
        }
        halo(p, 140, h - 14, 4, '255,240,200');
        halo(p, 160, h - 14, 4, '255,240,200');
        p.circle(140, h - 14, 2, '#fff6d8').circle(160, h - 14, 2, '#fff6d8');
      } },
      { factor: 0.35, TW: 768, height: 0.5, draw(p, TW, h, rng) {
        // parete della stazione: piastrelle bianche, fascia rossa, manifesti e il nome della fermata
        p.rect(0, 0, TW, h, '#e8e8e0');
        for (let y = 0; y < h; y += 6) p.rect(0, y, TW, 1, '#cfcfc6');
        for (let x = 0; x < TW; x += 8) p.rect(x, 0, 1, h, '#d8d8d0');
        p.rect(0, 0, TW, 4, '#a8a8a0');
        const band = Math.round(h * 0.28);
        p.rect(0, band, TW, 8, '#e53b3b').rect(0, band + 8, TW, 2, '#a82a2a');
        for (let k = 0; k < 4; k++) {
          const x = 40 + k * 192;
          const py = band + 18;
          const ph = Math.min(60, h - py - 16);
          if (ph < 24) continue;
          p.rect(x, py, 44, ph, '#2a2a34');
          const c = rng.pick(['#ffd23f', '#4ec8ff', '#ff4fa0', '#7dff6b', '#ff9a3c']);
          p.rect(x + 2, py + 2, 40, ph - 4, c).rect(x + 6, py + 6, 32, 6, '#ffffff');
          p.circle(x + 22, py + ph / 2 + 6, 8, '#2a2a34').circle(x + 22, py + ph / 2 + 6, 5, '#ffffff');
          // la M della metropolitana
          const mx = x + 92;
          p.rect(mx, py, 24, 24, '#e53b3b').rect(mx, py, 24, 2, '#ff6b6b');
          pixelText(p, mx + 2, py + 2, 'M', '#ffffff', 4);
        }
        // targa col nome della fermata
        const name = 'AYO';
        const tw = textWidth(name, 2);
        const tx = 390 - Math.round(tw / 2);
        p.rect(tx - 8, band - 22, tw + 16, 18, '#1a3a8a').rect(tx - 8, band - 22, tw + 16, 2, '#3a6ae0');
        pixelText(p, tx, band - 18, name, '#ffffff', 2);
        p.rect(0, h - 6, TW, 6, '#a8a8a0');
      } },
      { factor: 0.7, TW: 640, height: 0.36, draw(p, TW, h) {
        // pilastri con la fascia blu e le panchine
        for (const x of [60, 380]) {
          p.rect(x, 0, 22, h, '#d8d8d0').rect(x, 0, 4, h, '#f4f4f0').rect(x + 18, 0, 4, h, '#a8a8a0');
          p.rect(x, Math.round(h * 0.45), 22, 6, '#1f5ad0');
          p.rect(x + 3, Math.round(h * 0.2), 16, 16, '#e53b3b');
          pixelText(p, x + 6, Math.round(h * 0.2) + 3, 'M', '#ffffff', 2);
        }
        for (const x of [180, 500]) {
          p.rect(x, h - 18, 50, 4, '#e8b830').rect(x, h - 18, 50, 1, '#ffd860').rect(x, h - 26, 50, 3, '#e8b830');
          p.rect(x + 4, h - 14, 3, 14, '#5a6170').rect(x + 43, h - 14, 3, 14, '#5a6170');
        }
      } },
    ],
    ground(p, D) {
      p.rect(0, 0, 64, D, '#3a3a44');
      p.rect(0, 0, 64, 2, '#e8e8e0').rect(0, 2, 64, 6, '#ffd23f');
      for (let x = 1; x < 64; x += 4) p.px(x, 4, '#d8a820').px(x + 2, 6, '#d8a820');
      p.rect(0, 8, 64, 10, '#8a8a94');
      for (let x = 0; x < 64; x += 16) p.rect(x, 8, 1, 10, '#6e6e78');
      p.rect(0, 18, 64, 2, '#5a5a64');
      const rng = makeRng(9);
      for (let i = 0; i < 50; i++) p.px(rng.int(0, 63), rng.int(22, D - 1), rng.pick(['#44444e', '#2e2e38']));
      for (let y = 70; y < D; y += 8) p.dither(0, y, 64, 1, '#24242c');
    },
    platform(p) {
      // passerella di grata metallica
      p.rect(0, 2, 32, 8, '#5a6170').rect(0, 2, 32, 2, '#8a93a3');
      for (let x = 2; x < 32; x += 4) p.rect(x, 5, 2, 4, '#3a404c');
      p.rect(0, 10, 32, 2, '#ffd23f');
      for (let x = 0; x < 32; x += 8) p.rect(x, 10, 4, 2, '#2a2a38');
    },
    loop: ['#e53b3b', '#c8c8c0', '#3a404c'],
  },

  // Sottoterra, Fognature: gallerie di mattoni, tubi che scaricano, grate con la luce della strada e l'acqua verde.
  sewer: {
    sky(p, w, h, rng) {
      skyGradient(p, w, h, [[0, '#0a100a'], [0.6, '#142014'], [1, '#22301e']]);
      bricks(p, 0, 0, w, 22, '#1e2a1c', '#141e12');
      for (const gx of [Math.round(w * 0.25), Math.round(w * 0.72)]) {
        p.poly([[gx, 22], [gx + 24, 22], [gx + 60, h], [gx - 20, h]], 'rgba(210,255,170,0.05)');
        p.rect(gx, 16, 24, 6, '#2a2a22');
        for (let x = gx + 2; x < gx + 24; x += 4) p.rect(x, 17, 2, 4, '#c8e8a0');
      }
      stars(p, w, h, rng, 20, ['#2a3a28']);
    },
    layers: [
      { factor: 0.1, TW: 640, height: 0.65, draw(p, TW, h) {
        bricks(p, 0, 0, TW, h, '#2a3a28', '#1e2a1c', 14, 7);
        for (let cx = 80; cx < TW; cx += 160) {
          const r = Math.min(70, Math.round(h * 0.32));
          const cy = h - r;
          p.circle(cx, cy, r + 5, '#3a4a34').rect(cx - r - 5, cy, r * 2 + 11, r, '#3a4a34');
          p.circle(cx, cy, r, '#0a120a').rect(cx - r, cy, r * 2 + 1, r, '#0a120a');
        }
      } },
      { factor: 0.35, TW: 576, height: 0.5, draw(p, TW, h) {
        // tubi orizzontali e verticali, scarichi con la cascatella verde
        const py = Math.round(h * 0.25);
        p.rect(0, py, TW, 10, '#5c6474').rect(0, py, TW, 2, '#8a93a3').rect(0, py + 8, TW, 2, '#3a404c');
        for (let x = 0; x < TW; x += 72) p.rect(x, py - 2, 6, 14, '#4a5060');
        for (const x of [60, 300]) {
          p.rect(x, py + 10, 10, h - py - 10, '#6e5a44').rect(x, py + 10, 3, h - py - 10, '#8a7458');
          for (let y = py + 24; y < h; y += 30) p.rect(x - 2, y, 14, 4, '#5a4a38');
        }
        for (const x of [180, 450]) {
          const oy = Math.round(h * 0.55);
          p.circle(x, oy, 9, '#4a5060').circle(x, oy, 6, '#141e12');
          p.rect(x - 4, oy + 2, 9, h - oy - 2, '#6abf3a').rect(x - 2, oy + 2, 3, h - oy - 2, '#9adf4a');
          p.ellipse(x, h - 3, 12, 3, '#c8f08a');
        }
        // scaletta
        p.rect(390, py + 12, 2, h - py - 12, '#7a8494').rect(404, py + 12, 2, h - py - 12, '#7a8494');
        for (let y = py + 18; y < h; y += 8) p.rect(390, y, 16, 2, '#7a8494');
      } },
      { factor: 0.7, TW: 640, height: 0.3, draw(p, TW, h, rng) {
        // pilastri di mattoni col muschio e gli occhietti dei topi nei buchi
        for (const x of [100, 420]) {
          bricks(p, x, 0, 30, h, '#3a4a34', '#24301e', 10, 5);
          for (let k = 0; k < 6; k++) {
            const mx = x + rng.int(0, 28);
            p.rect(mx, 0, 2, rng.int(4, 14), '#4a8f2a');
          }
        }
        for (const x of [250, 560]) {
          p.ellipse(x, h - 6, 10, 6, '#0a0e08');
          p.px(x - 3, h - 7, '#ff3b3b').px(x + 1, h - 7, '#ff3b3b');
        }
      } },
    ],
    ground(p, D) {
      // acqua verde che scorre (si muove come quella del mare)
      p.rect(0, 0, 64, D, '#1e3a1a');
      for (let x = 0; x < 64; x++) {
        const y = 2 + Math.round(Math.sin((x / 64) * Math.PI * 4) * 1.5);
        p.rect(x, 0, 1, y, '#9adf4a').px(x, y, '#c8f08a');
      }
      p.rect(0, 5, 64, 4, '#5a9a3a').rect(0, 9, 64, 22, '#3f7a2e').rect(0, 31, 64, 50, '#2e5a26');
      p.rect(0, 81, 64, Math.max(0, D - 81), '#24481e');
      const rng = makeRng(13);
      for (let i = 0; i < 14; i++) p.rect(rng.int(0, 58), rng.int(12, D - 2), rng.int(2, 5), 1, '#6abf3a');
      for (let i = 0; i < 6; i++) p.circle(rng.int(2, 61), rng.int(14, 60), 1, '#9adf4a');
    },
    platform(p) {
      // passerella di ferro arrugginito
      p.rect(0, 2, 32, 7, '#7a5a3a').rect(0, 2, 32, 2, '#a8774f');
      for (let x = 2; x < 32; x += 5) p.rect(x, 5, 3, 3, '#3a2a1a');
      p.rect(0, 9, 32, 3, '#5a4028').px(6, 10, '#9adf4a').px(20, 11, '#9adf4a');
    },
    loop: ['#9adf4a', '#5c6474', '#2e4430'],
  },

  // New Ancorvis, Produzione: il laboratorio delle protesi, col logo sul muro, i banconi, le fresatrici e i forni.
  production: {
    sky(p, w, h, rng) {
      skyGradient(p, w, h, [[0, '#b8c8d8'], [0.5, '#d8e2ec'], [1, '#eef2f6']]);
      p.rect(0, 0, w, 12, '#8a96a6').rect(0, 12, w, 2, '#6a7686');
      for (let x = rng.int(6, 30); x < w - 50; x += 100) ceilingLight(p, x, 14, 46);
      // logo dell'azienda sul muro
      const s = w >= 300 ? 3 : 2;
      const name = 'NEW ANCORVIS';
      const tw = textWidth(name, s);
      const tx = Math.round((w - tw) / 2) + 8 * s;
      const ty = Math.round(h * 0.36);
      p.ellipse(tx - 9 * s, ty + 2 * s, 5 * s, 4 * s, '#1f7ae0');
      p.poly([[tx - 14 * s, ty + 3 * s], [tx - 10 * s, ty + 3 * s], [tx - 12 * s, ty + 9 * s]], '#1f7ae0');
      p.poly([[tx - 8 * s, ty + 3 * s], [tx - 4 * s, ty + 3 * s], [tx - 6 * s, ty + 9 * s]], '#1f7ae0');
      pixelText(p, tx, ty, name, '#1f7ae0', s);
      p.rect(tx, ty + 7 * s, tw, s, '#8ab8ec');
    },
    layers: [
      { factor: 0.12, TW: 640, height: 0.5, draw(p, TW, h) {
        // vetrate su un altro reparto
        const top = Math.round(h * 0.2);
        p.rect(0, top, TW, h - top, '#c8d2de');
        for (let x = 10; x < TW; x += 80) {
          p.rect(x, top + 8, 70, h - top - 24, '#2a5a8a').rect(x + 2, top + 10, 66, h - top - 28, '#a8cdec');
          p.rect(x + 34, top + 10, 2, h - top - 28, '#2a5a8a');
          p.poly([[x + 8, top + 10], [x + 18, top + 10], [x + 4, h - 20], [x + 2, h - 20]], 'rgba(255,255,255,0.35)');
          for (let k = 0; k < 2; k++) p.rect(x + 10 + k * 34, h - 40, 18, 22, '#8aa8c8');
        }
        p.rect(0, h - 14, TW, 14, '#9aa8b8');
      } },
      { factor: 0.35, TW: 720, height: 0.45, draw(p, TW, h) {
        // banconi con lampade, modelli in gesso, forni e fresatrici
        const bench = h - 30;
        for (const x of [20, 380]) {
          p.rect(x, bench, 150, 6, '#f4f8fc').rect(x, bench + 6, 150, 3, '#9aa8b8');
          p.rect(x + 4, bench + 9, 4, 21, '#6a7686').rect(x + 142, bench + 9, 4, 21, '#6a7686');
          // lampada a braccio
          p.rect(x + 20, bench - 4, 10, 4, '#5a6170').line(x + 25, bench - 4, x + 36, bench - 30, '#5a6170');
          p.line(x + 36, bench - 30, x + 54, bench - 22, '#5a6170').rect(x + 50, bench - 24, 12, 6, '#1f7ae0');
          p.poly([[x + 50, bench - 18], [x + 62, bench - 18], [x + 70, bench], [x + 44, bench]], 'rgba(255,250,210,0.35)');
          // modelli in gesso con i denti
          for (const mx of [x + 70, x + 96]) {
            p.ellipse(mx, bench - 3, 9, 3, '#e88a9a');
            for (let t = -6; t <= 6; t += 3) p.rect(mx + t, bench - 7, 2, 3, '#ffffff');
          }
          // forno per la ceramica
          p.rect(x + 112, bench - 26, 30, 26, '#dfe6ee').rect(x + 112, bench - 26, 30, 2, '#ffffff');
          p.rect(x + 117, bench - 20, 20, 12, '#3a2010').rect(x + 119, bench - 18, 16, 8, '#ff9a3c').rect(x + 121, bench - 16, 12, 4, '#ffd23f');
        }
        // fresatrici
        for (const x of [230, 600]) {
          p.rect(x, 4, 60, h - 4, '#f4f8fc').rect(x, 4, 60, 3, '#ffffff').rect(x + 56, 4, 4, h - 4, '#b4c2d0');
          p.rect(x + 8, 16, 38, 36, '#2a3442').rect(x + 10, 18, 34, 32, 'rgba(150,210,255,0.4)');
          p.rect(x + 25, 18, 4, 18, '#c8d0dc').rect(x + 18, 40, 18, 4, '#f8f8f4');
          p.rect(x + 48, 16, 6, 8, '#1f7ae0').circle(x + 51, 30, 2, '#2fc46a');
          p.rect(x, h - 6, 60, 6, '#5a6170');
        }
      } },
      { factor: 0.7, TW: 640, height: 0.34, draw(p, TW, h) {
        // armadietti coi cassetti e un dentone di cartone
        for (const x of [80, 400]) {
          p.rect(x, h - 70 > 0 ? h - 70 : 0, 44, 70, '#c8d2de').rect(x, Math.max(0, h - 70), 44, 3, '#eef2f6');
          for (let y = Math.max(0, h - 64); y < h - 4; y += 14) {
            p.rect(x + 3, y, 38, 12, '#dfe6ee').rect(x + 17, y + 5, 10, 2, '#1f7ae0');
          }
        }
        const tx = 260;
        const ty = Math.max(16, h - 86);
        p.rect(tx + 14, ty + 50, 4, h - ty - 50, '#6a7686');
        p.ellipse(tx + 16, ty + 18, 16, 14, '#ffffff').rect(tx, ty + 18, 33, 12, '#ffffff');
        p.poly([[tx + 1, ty + 28], [tx + 14, ty + 28], [tx + 8, ty + 50]], '#ffffff').poly([[tx + 18, ty + 28], [tx + 32, ty + 28], [tx + 25, ty + 50]], '#ffffff');
        p.px(tx + 10, ty + 16, '#1a2a3a').px(tx + 22, ty + 16, '#1a2a3a').line(tx + 11, ty + 23, tx + 21, ty + 23, '#e88a9a');
        p.rect(tx + 24, ty + 8, 4, 6, '#eef6ff');
      } },
    ],
    ground(p, D) {
      p.rect(0, 0, 64, D, '#8a96a6');
      p.rect(0, 0, 64, 2, '#ffffff').rect(0, 2, 64, 16, '#c8d2de');
      p.rect(0, 7, 64, 3, '#1f7ae0');
      for (let x = 0; x < 64; x += 16) p.rect(x, 2, 1, 16, '#b4c2d0');
      p.rect(0, 18, 64, 2, '#6a7686');
      const rng = makeRng(17);
      for (let i = 0; i < 40; i++) p.px(rng.int(0, 63), rng.int(22, D - 1), rng.pick(['#7a8696', '#9aa6b6']));
      for (let y = 70; y < D; y += 8) p.dither(0, y, 64, 1, '#6a7686');
    },
    platform(p) {
      // ripiano d'acciaio
      p.rect(0, 2, 32, 6, '#dfe6ee').rect(0, 2, 32, 2, '#ffffff').rect(0, 8, 32, 2, '#9aa8b8');
      p.rect(0, 10, 32, 2, '#1f7ae0').rect(3, 4, 4, 2, '#1f7ae0');
    },
    loop: ['#1f7ae0', '#dfe6ee', '#5a6170'],
  },

  // New Ancorvis, Collaudo: controllo delle protesi, col tabellone dei risultati, le lenti, il nastro e i semafori.
  testing: {
    sky(p, w, h, rng) {
      skyGradient(p, w, h, [[0, '#a8c0b8'], [0.5, '#d0e2dc'], [1, '#eef6f2']]);
      p.rect(0, 0, w, 12, '#7a9088').rect(0, 12, w, 2, '#5a7068');
      for (let x = rng.int(6, 30); x < w - 50; x += 100) ceilingLight(p, x, 14, 46, '220,255,235');
      // cartello appeso
      const s = w >= 300 ? 3 : 2;
      const name = 'COLLAUDO';
      const tw = textWidth(name, s);
      const tx = Math.round((w - tw) / 2);
      const ty = Math.round(h * 0.36);
      p.line(tx, 14, tx + 4, ty - 4, '#5a6170').line(tx + tw, 14, tx + tw - 4, ty - 4, '#5a6170');
      p.rect(tx - 6, ty - 5, tw + 12, 5 * s + 10, '#1a3a2a').rect(tx - 6, ty - 5, tw + 12, 2, '#2fc46a');
      pixelText(p, tx, ty, name, '#c8ffd8', s);
    },
    layers: [
      { factor: 0.12, TW: 640, height: 0.5, draw(p, TW, h) {
        // tabellone dei controlli e grafici sul muro
        const top = Math.round(h * 0.2);
        p.rect(0, top, TW, h - top, '#c8dad4');
        for (const x of [40, 360]) {
          p.rect(x, top + 10, 120, 70, '#2a3442').rect(x + 4, top + 14, 112, 62, '#16202a');
          for (let k = 0; k < 8; k++) {
            const bh = 10 + ((k * 37) % 40);
            p.rect(x + 10 + k * 13, top + 70 - bh, 8, bh, k % 3 ? '#2fc46a' : '#ffd23f');
          }
          pixelText(p, x + 86, top + 20, 'OK', '#2fc46a', 2);
        }
        p.rect(0, h - 14, TW, 14, '#9ab0a8');
      } },
      { factor: 0.35, TW: 720, height: 0.45, draw(p, TW, h) {
        // nastro trasportatore con le dentiere, lampade a lente e scanner
        const belt = h - 26;
        p.rect(0, belt, TW, 8, '#3a404c').rect(0, belt, TW, 2, '#5a6170');
        for (let x = 4; x < TW; x += 16) p.circle(x, belt + 12, 3, '#9aa3ad');
        for (let x = 0; x < TW; x += 120) p.rect(x + 2, belt + 14, 4, h - belt - 14, '#5a6170');
        for (let x = 30; x < TW; x += 60) {
          p.ellipse(x, belt - 3, 10, 3, '#e88a9a');
          for (let t = -8; t <= 8; t += 3) p.rect(x + t, belt - 7, 2, 3, '#ffffff');
        }
        for (const x of [120, 480]) {
          // scanner con la luce verde
          p.rect(x, 0, 60, 14, '#f2f6fa').rect(x, 12, 60, 2, '#b4c2d0').rect(x + 26, 14, 8, 6, '#5a6170');
          p.poly([[x + 28, 20], [x + 32, 20], [x + 50, belt], [x + 10, belt]], 'rgba(47,196,106,0.2)');
          p.line(x + 10, belt - 1, x + 50, belt - 1, '#2fc46a');
        }
        for (const x of [300, 660]) {
          // lampada a lente
          p.line(x, belt, x + 10, belt - 40, '#5a6170');
          p.circle(x + 16, belt - 44, 10, '#9aa3ad').circle(x + 16, belt - 44, 7, '#e6f6ff').rect(x + 12, belt - 48, 3, 2, '#ffffff');
        }
      } },
      { factor: 0.7, TW: 640, height: 0.34, draw(p, TW, h) {
        // semafori di collaudo e cassette OK / KO
        for (const [x, green] of [[90, true], [410, false]]) {
          const ty = Math.max(10, h - 90);
          p.rect(x + 6, ty + 30, 4, h - ty - 30, '#3a404c');
          p.rect(x, ty, 16, 32, '#2a2a38');
          p.circle(x + 8, ty + 8, 4, green ? '#3a4a3a' : '#ff3048').circle(x + 8, ty + 22, 4, green ? '#2fc46a' : '#3a4a3a');
          halo(p, x + 8, green ? ty + 22 : ty + 8, 5, green ? '47,196,106' : '255,48,72');
        }
        for (const [x, label, c] of [[220, 'OK', '#2fc46a'], [540, 'KO', '#e53b3b']]) {
          p.rect(x, h - 24, 40, 24, c).rect(x, h - 24, 40, 3, '#ffffff');
          pixelText(p, x + 10, h - 17, label, '#ffffff', 2);
        }
      } },
    ],
    ground(p, D) {
      p.rect(0, 0, 64, D, '#8aa098');
      p.rect(0, 0, 64, 2, '#ffffff').rect(0, 2, 64, 16, '#dfe8e4');
      for (let x = 0; x < 64; x += 8) for (let y = 2; y < 18; y += 8) if ((x + y) % 16 === 2) p.rect(x, y, 8, 8, '#cfdcd6');
      p.rect(0, 15, 64, 2, '#2fc46a');
      p.rect(0, 18, 64, 2, '#6a8078');
      const rng = makeRng(19);
      for (let i = 0; i < 40; i++) p.px(rng.int(0, 63), rng.int(22, D - 1), rng.pick(['#7a9088', '#9ab0a8']));
      for (let y = 70; y < D; y += 8) p.dither(0, y, 64, 1, '#6a8078');
    },
    platform(p) {
      // pezzo di nastro trasportatore
      p.rect(0, 2, 32, 5, '#3a404c').rect(0, 2, 32, 1, '#5a6170');
      for (let x = 2; x < 32; x += 6) p.rect(x, 3, 3, 1, '#2fc46a');
      p.rect(0, 7, 32, 3, '#9aa3ad');
      for (let x = 3; x < 32; x += 8) p.circle(x, 10, 2, '#5a6170');
    },
    loop: ['#2fc46a', '#dfe6ee', '#5a6170'],
  },

  // New Ancorvis, Laser melting: stanza buia con le stampanti 3D per il metallo, i laser e le bombole.
  lasermelt: {
    sky(p, w, h, rng) {
      skyGradient(p, w, h, [[0, '#0c0a10'], [0.6, '#1a1620'], [1, '#2a2028']]);
      p.rect(0, 0, w, 14, '#22222a');
      for (const y of [18, 28]) {
        p.rect(0, y, w, 6, '#3a3a44').rect(0, y, w, 1, '#5a5a64');
        for (let x = rng.int(0, 30); x < w; x += 60) p.rect(x, y - 1, 4, 8, '#2a2a34');
      }
      for (let i = 0; i < 4; i++) {
        const x = rng.int(0, w);
        p.circle(x, Math.round(h * 0.8), 40, 'rgba(255,120,40,0.04)');
      }
    },
    layers: [
      { factor: 0.1, TW: 640, height: 0.55, draw(p, TW, h) {
        // file di stampanti lontane con le finestrelle arancioni
        p.rect(0, Math.round(h * 0.3), TW, h, '#1c1c24');
        for (let x = 10; x < TW; x += 64) {
          const top = Math.round(h * 0.38);
          p.rect(x, top, 50, h - top, '#2c3038').rect(x, top, 50, 2, '#3a404c');
          p.rect(x + 10, top + 14, 30, 22, '#140a06').rect(x + 12, top + 30, 26, 4, '#ff7a1c').px(x + 25, top + 28, '#fff3b0');
          p.rect(x + 4, h - 10, 42, 4, '#ffd23f');
          for (let k = 0; k < 42; k += 6) p.rect(x + 4 + k, h - 10, 3, 4, '#2a2a38');
        }
      } },
      { factor: 0.35, TW: 576, height: 0.5, draw(p, TW, h) {
        // stampanti vicine: dentro il laser fonde la polvere di metallo
        for (const x of [40, 330]) {
          const top = 8;
          p.rect(x, top, 150, h - top, '#4a505c').rect(x, top, 150, 4, '#6a7280').rect(x + 146, top, 4, h - top, '#2c3038');
          const cx = x + 12;
          const cy = top + 16;
          const cw = 90;
          const chh = Math.min(72, Math.max(40, h - top - 46));
          p.rect(cx, cy, cw, chh, '#2c3038').rect(cx + 3, cy + 3, cw - 6, chh - 6, '#140a06');
          const bed = cy + chh - 14;
          p.rect(cx + 3, bed, cw - 6, 11, '#8a8a8a').rect(cx + 3, bed, cw - 6, 1, '#c8c8c8');
          // pezzi in costruzione sul piatto
          for (let k = 0; k < 4; k++) p.rect(cx + 14 + k * 18, bed - 6, 8, 6, '#b8bcc4');
          // raggio laser e punto di fusione
          const lx = cx + 48;
          p.line(lx, cy + 3, lx, bed, '#ff3048').line(lx + 1, cy + 3, lx + 1, bed, '#ffd0d6');
          halo(p, lx, bed, 8, '255,150,60');
          p.circle(lx, bed, 3, '#fff3b0');
          for (const [dx, dy] of [[-6, -4], [5, -7], [9, -3], [-10, -8], [2, -11]]) p.px(lx + dx, bed + dy, '#ffd23f');
          // pannello di controllo e cartello del laser
          p.rect(x + 110, top + 16, 30, 20, '#16202a').rect(x + 113, top + 19, 24, 3, '#4ef0ff').rect(x + 113, top + 25, 16, 2, '#2fc46a');
          p.poly([[x + 125, top + 44], [x + 115, top + 62], [x + 135, top + 62]], '#ffd23f');
          p.rect(x + 124, top + 50, 2, 6, '#2a2a38').px(x + 124, top + 58, '#2a2a38');
        }
      } },
      { factor: 0.7, TW: 640, height: 0.32, draw(p, TW, h) {
        // rastrelliere di bombole e transenne a strisce
        for (const x of [70, 400]) {
          for (let k = 0; k < 3; k++) {
            const bx = x + k * 14;
            p.rect(bx, h - 48, 10, 48, '#9aa3ad').rect(bx, h - 48, 3, 48, '#c8d0dc').ellipse(bx + 5, h - 48, 5, 3, '#4a8a4a');
          }
          p.rect(x - 4, h - 30, 48, 3, '#3a404c');
        }
        for (const x of [230, 560]) {
          p.rect(x, h - 30, 4, 30, '#2a2a38').rect(x + 56, h - 30, 4, 30, '#2a2a38');
          for (let k = 0; k < 60; k += 8) p.rect(x + k, h - 28, 4, 6, '#ffd23f').rect(x + k + 4, h - 28, 4, 6, '#2a2a38');
        }
      } },
    ],
    ground(p, D) {
      // lamiera mandorlata con la fascia di sicurezza
      p.rect(0, 0, 64, D, '#2c3038');
      p.rect(0, 0, 64, 2, '#8a93a3');
      for (let x = 0; x < 64; x += 8) p.rect(x, 2, 4, 5, '#ffd23f').rect(x + 4, 2, 4, 5, '#2a2a38');
      p.rect(0, 7, 64, 11, '#4a505c');
      for (let y = 8; y < 18; y += 4) for (let x = (y / 4) % 2 ? 2 : 0; x < 64; x += 4) p.rect(x, y, 2, 1, '#6a7280');
      p.rect(0, 18, 64, 2, '#1e2028');
      const rng = makeRng(23);
      for (let i = 0; i < 40; i++) p.px(rng.int(0, 63), rng.int(22, D - 1), rng.pick(['#3a3e48', '#24262e']));
      for (let y = 70; y < D; y += 8) p.dither(0, y, 64, 1, '#1a1c22');
    },
    platform(p) {
      // grata d'acciaio col bordo a strisce
      p.rect(0, 2, 32, 7, '#3a404c').rect(0, 2, 32, 1, '#6a7280');
      for (let x = 2; x < 32; x += 4) p.rect(x, 4, 2, 4, '#1e2028');
      for (let x = 0; x < 32; x += 8) p.rect(x, 9, 4, 3, '#ffd23f').rect(x + 4, 9, 4, 3, '#2a2a38');
    },
    loop: ['#ff7a1c', '#4a505c', '#2c3038'],
  },
};

// Crea le texture della zona per lo schermo W × H con il terreno a groundY.
// Restituisce i dati per costruire lo sfondo e il terreno.
export function createScenery(scene, zone, W, H, groundY) {
  const painter = PAINTERS[zone];
  const size = `${W}x${H}x${groundY}`;
  const rng = makeRng(zone.length * 977 + 13);

  const skyKey = `saw:bg:${zone}:sky:${size}`;
  if (!scene.textures.exists(skyKey)) {
    const p = new PixelCanvas(W, groundY + 8);
    painter.sky(p, W, groundY + 8, rng);
    scene.textures.addCanvas(skyKey, p.canvas);
  }

  const layers = painter.layers.map((layer, i) => {
    const h = Math.max(16, Math.round(groundY * layer.height));
    const key = `saw:bg:${zone}:${i}:${size}`;
    if (!scene.textures.exists(key)) {
      const p = new PixelCanvas(layer.TW, h);
      layer.draw(p, layer.TW, h, makeRng(zone.length * 31 + i * 7 + 1));
      scene.textures.addCanvas(key, p.canvas);
    }
    return { key, factor: layer.factor, height: h };
  });

  // cose che passano una volta sola in tutto lo scenario (es. il tram di Bologna)
  const once = (painter.once ?? []).map((o) => {
    const key = `saw:once:${zone}:${o.name}`;
    if (!scene.textures.exists(key)) {
      const p = new PixelCanvas(o.w, o.h);
      o.draw(p, o.w, o.h);
      scene.textures.addCanvas(key, p.canvas);
    }
    return { ...o, key };
  });

  const depth = H - groundY + 64;
  const groundKey = `saw:ground:${zone}:${depth}`;
  if (!scene.textures.exists(groundKey)) {
    const p = new PixelCanvas(64, depth);
    painter.ground(p, depth);
    scene.textures.addCanvas(groundKey, p.canvas);
  }

  const platformKey = `saw:plat:${zone}`;
  if (!scene.textures.exists(platformKey)) {
    const p = new PixelCanvas(32, 14);
    painter.platform(p);
    scene.textures.addCanvas(platformKey, p.canvas);
  }

  // colori del binario dei giri della morte (disegnati in loops.js): [rotaia, binario, bulloni]
  return { skyKey, layers, once, groundKey, groundDepth: depth, platformKey, loopColors: painter.loop };
}
