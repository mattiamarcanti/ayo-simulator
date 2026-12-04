// Sfondi a più livelli (parallasse), terreno e piattaforme di ogni zona, disegnati nel codice.
// Ogni livello che scorre si ripete orizzontalmente senza giunture (larghezza TW).
import { PixelCanvas, makeRng, mix } from '../../pixel.js';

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
function skyGradient(p, w, h, stops, band = 6) {
  for (let y = 0; y < h; y += band) {
    p.rect(0, y, w, band, sample(stops, y / h));
    if (y + band < h) p.dither(0, y + band - 1, w, 1, sample(stops, (y + band) / h), y / band);
  }
}

// Profilo periodico (si ripete ogni TW pixel): somma di sinusoidi con frequenze intere.
function periodic(TW, rng, comps) {
  const phases = comps.map(() => rng() * Math.PI * 2);
  return Array.from({ length: TW }, (_, x) => comps.reduce(
    (sum, [f, a], i) => sum + a * Math.sin((2 * Math.PI * f * x) / TW + phases[i]), 0,
  ));
}

// Profilo pieno; sul versante in discesa una fascia d'ombra sotto la cresta.
function ridge(p, heights, baseY, bottom, color, shadeColor = null, shadeDepth = 14) {
  heights.forEach((h, x) => {
    const top = Math.round(baseY - h);
    p.rect(x, top, 1, bottom - top, color);
    if (shadeColor && heights[(x + 1) % heights.length] < h) {
      p.rect(x, top, 1, Math.min(shadeDepth, bottom - top), shadeColor);
    }
  });
}

// Disegna qualcosa in x e, se sborda, anche dall'altra parte (per i livelli che si ripetono).
function wrap(TW, x, w, draw) {
  draw(x);
  if (x + w > TW) draw(x - TW);
  if (x < 0) draw(x + TW);
}

function stars(p, w, h, rng, count, colors) {
  for (let i = 0; i < count; i++) p.px(rng.int(0, w - 1), rng.int(0, h - 1), rng.pick(colors));
}

function halo(p, x, y, r, rgb) {
  for (const [k, a] of [[2.2, 0.06], [1.7, 0.08], [1.3, 0.12]]) p.circle(x, y, Math.round(r * k), `rgba(${rgb},${a})`);
}

function cloud(p, x, y, s, color = '#ffffff', shadow = '#dceefc') {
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

// --------------------------------------------------------------- zone

const PAINTERS = {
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
  return { skyKey, layers, groundKey, groundDepth: depth, platformKey, loopColors: painter.loop };
}
