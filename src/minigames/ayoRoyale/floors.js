// Ayo Battle: i disegni del pavimento di ogni scenario (campo `floor` di themes.js), su una tela con `px` pixel per casella.
// Sono solo disegni: ci si cammina sopra. I colori vengono dallo scenario: ground, ground2 e line.
import { css } from './themes.js';

const TAU = Math.PI * 2;

// c: la tela; n: caselle per lato; r: numeri a caso; theme: lo scenario.
export function paintFloor(c, px, n, r, theme) {
  const { ground: a, ground2: b, line } = theme;
  const size = n * px;
  const cell = (x, z, color, w = 1, h = 1, gap = 0) => {
    c.fillStyle = color;
    c.fillRect(x * px + gap, z * px + gap, w * px - gap * 2, h * px - gap * 2);
  };
  // due toni a scacchi larghi due caselle: si capiscono le distanze
  const checks = (jitter = 1) => {
    for (let z = 0; z < n; z++) for (let x = 0; x < n; x++) cell(x, z, css((Math.floor(x / 2) + Math.floor(z / 2)) % 2 ? a : b, r.range(-jitter, jitter)));
  };
  const scatter = (density, draw) => {
    for (let i = Math.round(density * n * n); i > 0; i--) draw(r.range(0, size), r.range(0, size));
  };
  const blob = (x, y, w, h, color, alpha = 1) => {
    c.globalAlpha = alpha;
    c.fillStyle = color;
    c.beginPath();
    c.ellipse(x, y, w, h, 0, 0, TAU);
    c.fill();
    c.globalAlpha = 1;
  };
  const stroke = (points, color, width, alpha = 1) => {
    c.globalAlpha = alpha;
    c.strokeStyle = color;
    c.lineWidth = width;
    c.beginPath();
    points.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
    c.stroke();
    c.globalAlpha = 1;
  };
  const wave = (y, from, to, color, width, alpha, amp = 7, len = 0.03) => {
    const pts = [];
    const phase = r.range(0, TAU);
    for (let x = from; x <= to; x += 10) pts.push([x, y + Math.sin(x * len + phase) * amp]);
    stroke(pts, color, width, alpha);
  };
  // lastre sfalsate, larghe w caselle e alte h, con le fughe
  const slabs = (w, h, joint, jitter, gap = 1.5) => {
    cell(0, 0, joint, n, n);
    for (let z = 0, row = 0; z < n; z += h, row++) {
      for (let x = row % 2 ? -w / 2 : 0; x < n; x += w) cell(x, z, css(row % 2 ? a : b, r.range(-jitter, jitter)), w, h, gap);
    }
  };

  const FLOORS = {
    // Via Agucchi: asfalto con le strisce, i tombini, le rattoppature e le pozzanghere
    asphalt() {
      checks(0.8);
      scatter(3, (x, y) => { c.fillStyle = css(a, r.pick([-7, 6])); c.fillRect(x, y, 2, 2); });
      scatter(0.03, (x, y) => { c.fillStyle = css(a, -5); c.fillRect(x, y, r.range(40, 110), r.range(30, 70)); });
      for (let k = 6; k < n; k += 12) {
        for (let t = 0; t < n; t += 2) {
          cell(t + 0.4, k - 0.06, css(line), 1.1, 0.12);
          cell(k - 0.06, t + 0.4, '#e4e6ee', 0.12, 1.1);
        }
      }
      for (let z = 6; z < n; z += 12) {
        for (let x = 6; x < n; x += 12) {
          if (r() < 0.55) for (let k = 0; k < 5; k++) cell(x - 2.4 + k, z + 1, '#dfe2ea', 0.55, 2.4); // zebre
          else {
            blob((x + 2) * px, (z + 2.2) * px, px * 0.42, px * 0.42, css(a, -14)); // tombino
            for (let k = -1; k <= 1; k++) cell(x + 1.75, z + 2.17 + k * 0.16, css(a, -2), 0.5, 0.06);
          }
        }
      }
      scatter(0.05, (x, y) => { const w = r.range(18, 46); blob(x, y, w, w * 0.5, '#8fa6cc', 0.32); blob(x - w * 0.25, y - w * 0.1, w * 0.35, w * 0.1, '#ffffff', 0.35); });
    },

    // Centro Sportivo: terra rossa coi campi da pallavolo (18 × 9, una casella = un metro), le linee e la rete vista dall'alto
    courts() {
      checks(0.8);
      const [W, H] = [18, 9];
      const [cols, rows] = [Math.round(n / 24), Math.round(n / 16)];
      const thick = 0.1 * px;
      for (let j = 0; j < rows; j++) {
        for (let i = 0; i < cols; i++) {
          const x0 = Math.round((n / cols) * (i + 0.5) - W / 2);
          const z0 = Math.round((n / rows) * (j + 0.5) - H / 2);
          const color = (i + j) % 2 ? line : [146, 40, 40];
          for (let z = 0; z < H; z++) {
            // la zona d'attacco (tre metri dalla rete) è più scura
            for (let x = 0; x < W; x++) cell(x0 + x, z0 + z, css(color, (Math.abs(x + 0.5 - W / 2) < 3 ? -6 : 0) + ((x + z) % 2 ? 1.2 : -1.2)));
          }
          c.fillStyle = '#ffffff';
          for (const x of [0, W / 2 - 3, W / 2 + 3, W]) c.fillRect((x0 + x) * px - thick / 2, z0 * px - thick / 2, thick, H * px + thick);
          for (const z of [0, H]) c.fillRect(x0 * px - thick / 2, (z0 + z) * px - thick / 2, W * px + thick, thick);
          const nx = (x0 + W / 2) * px;
          const top = (z0 - 0.5) * px;
          const len = (H + 1) * px;
          c.fillStyle = 'rgba(20, 16, 40, 0.28)';
          c.fillRect(nx + 5, top + 5, 13, len);
          c.fillStyle = '#23253a';
          c.fillRect(nx - 8, top, 16, len);
          c.fillStyle = '#f4f4f4';
          for (let y = top; y < top + len; y += 8) c.fillRect(nx - 8, y, 16, 2);
          for (const x of [-9, -1, 7]) c.fillRect(nx + x, top, 2, len);
          for (const y of [top, top + len]) blob(nx, y, 11, 11, '#d6303f');
        }
      }
    },

    // Centro storico: sampietrini, le lastre chiare di una via e i rombi rossi del portico
    cobbles() {
      cell(0, 0, css(b, -9), n, n);
      const s = 0.5;
      for (let z = 0, row = 0; z < n; z += s, row++) {
        for (let x = row % 2 ? -s / 2 : 0; x < n; x += s) cell(x, z, css((Math.floor(x / 2) + Math.floor(z / 2)) % 2 ? a : b, r.range(-3, 3)), s, s, 1.6);
      }
      for (let k = 9; k < n; k += 18) {
        for (let t = 0; t < n; t += 2) {
          for (const [x, z, w, h] of [[t, k, 2, 1.6], [k, t, 1.6, 2]]) cell(x, z, css(line, r.range(-2, 2)), w, h, 2);
        }
        for (let t = 1; t < n; t += 4) {
          c.fillStyle = '#b4553a';
          for (const [x, z] of [[t, k + 0.8], [k + 0.8, t]]) {
            c.beginPath();
            for (const [dx, dz] of [[0, -0.42], [0.42, 0], [0, 0.42], [-0.42, 0]]) c.lineTo((x + dx) * px, (z + dz) * px);
            c.fill();
          }
        }
      }
    },

    // Colli bolognesi: prato coi fiori, e i solchi di terra dei filari
    meadow() {
      checks(1.4);
      for (let k = 4; k < n; k += 11) {
        const x = (k + r.range(0, 4)) * px;
        const z = r.range(0, n - 14) * px;
        for (let i = 0; i < 5; i++) stroke([[x + i * 26, z], [x + i * 26 + 40, z + 13 * px]], css(line), 7, 0.42);
      }
      scatter(0.5, (x, y) => { c.fillStyle = css(a, -9); for (let k = 0; k < 3; k++) c.fillRect(x + k * 4 - 4, y - (k % 2) * 3, 2, 7); });
      scatter(0.1, (x, y) => {
        const color = r.pick(['#ffffff', '#ffd84a', '#e4483a', '#c58cff']);
        for (let k = 0; k < 5; k++) blob(x + Math.cos(k * 1.26) * 4, y + Math.sin(k * 1.26) * 4, 2.6, 2.6, color);
        blob(x, y, 2, 2, '#fff2a8');
      });
    },

    // Tunisi: pietra chiara e le piastrelle blu e bianche
    zellige() {
      slabs(2, 1, css(b, -10), 2.5);
      for (let z = 5; z < n; z += 12) {
        for (let x = 5; x < n; x += 12) {
          for (let j = 0; j < 4; j++) {
            for (let i = 0; i < 4; i++) {
              const X = x + i;
              const Z = z + j;
              cell(X, Z, (i + j) % 2 ? '#f6f2e8' : css(line), 1, 1, 1);
              c.fillStyle = (i + j) % 2 ? css(line) : '#ffd23f';
              c.beginPath();
              for (let k = 0; k < 16; k++) {
                const d = (k % 2 ? 0.17 : 0.36) * px;
                c.lineTo((X + 0.5) * px + Math.cos((k / 16) * TAU) * d, (Z + 0.5) * px + Math.sin((k / 16) * TAU) * d);
              }
              c.fill();
            }
          }
          c.strokeStyle = '#1a3f8a';
          c.lineWidth = 5;
          c.strokeRect(x * px - 2, z * px - 2, 4 * px + 4, 4 * px + 4);
        }
      }
    },

    // Mare: la spiaggia bagnata dalle onde, conchiglie e stelle marine
    shore() {
      checks(0.7);
      for (let z = 1; z < n; z += 3.2) wave(z * px, 0, size, css(a, -7), 3, 0.5, 9, 0.02);
      for (let k = 0; k < n / 7; k++) {
        const y = (k * 7 + r.range(1, 4)) * px;
        const x = r.range(-6, n - 8) * px;
        const len = r.range(8, 16) * px;
        for (let i = 0; i < 4; i++) wave(y + i * 9, x, x + len, i === 3 ? '#ffffff' : css(line), i === 3 ? 4 : 9, i === 3 ? 0.75 : 0.3, 8, 0.024);
      }
      scatter(0.07, (x, y) => {
        if (r() < 0.3) {
          c.fillStyle = '#ee6a4a';
          c.beginPath();
          for (let k = 0; k < 10; k++) c.lineTo(x + Math.cos((k / 10) * TAU) * (k % 2 ? 4 : 11), y + Math.sin((k / 10) * TAU) * (k % 2 ? 4 : 11));
          c.fill();
        } else {
          blob(x, y, 5, 4, r.pick(['#fff4e4', '#f4b8a8', '#e8d0f0']));
          c.fillStyle = 'rgba(120, 80, 60, 0.5)';
          c.fillRect(x - 1, y - 3, 1.5, 6);
        }
      });
    },

    // Deserto: le onde di sabbia, sassi e ossa
    dunes() {
      checks(0.8);
      for (let z = 0; z < n; z += 0.8) wave(z * px, r.range(-6, n * 0.4) * px, r.range(n * 0.5, n + 4) * px, css(r() < 0.5 ? line : a, r() < 0.5 ? 0 : 9), 3, 0.32, 8, 0.022);
      scatter(0.12, (x, y) => { blob(x, y + 2, 7, 4, css(b, -14)); blob(x, y, 6, 4, css(line, 4)); });
      scatter(0.012, (x, y) => {
        stroke([[x, y], [x + 26, y + 8]], '#f8f0dc', 5);
        for (const [dx, dy] of [[0, -3], [-2, 3], [27, 5], [25, 11]]) blob(x + dx, y + dy, 4, 4, '#f8f0dc');
      });
    },

    // Resti romani: lastre consumate e i mosaici a cornici rosse e nere
    mosaic() {
      slabs(2, 2, css(b, -14), 3, 2);
      const tones = ['#2e2830', css(line), '#efe2c4', '#efe2c4', css(line), '#caa050'];
      for (let z = 4; z < n; z += 13) {
        for (let x = 4; x < n; x += 13) {
          const side = 6;
          const step = 4; // tessere per casella
          for (let j = 0; j < side * step; j++) {
            for (let i = 0; i < side * step; i++) {
              if (r() < 0.05) continue; // qualcuna è andata persa
              const edge = Math.min(i, j, side * step - 1 - i, side * step - 1 - j);
              const ring = Math.hypot(i - 11.5, j - 11.5);
              const color = edge < 4 ? tones[edge] : ring < 7.2 ? tones[1 + (Math.floor((Math.atan2(j - 11.5, i - 11.5) / TAU + 0.5) * 12 + ring * 0.35) % 2 ? 0 : 1)] : ring < 8.2 ? tones[0] : tones[2];
              cell(x + i / step, z + j / step, color, 1 / step, 1 / step, 0.9);
            }
          }
        }
      }
      scatter(0.05, (x, y) => stroke([[x, y], [x + r.range(-20, 20), y + r.range(6, 18)], [x + r.range(-30, 30), y + r.range(20, 40)]], css(b, -20), 2, 0.6));
    },

    // Metropolitana: la banchina, la riga gialla coi bottoni per i ciechi e i binari
    platform() {
      cell(0, 0, css(b, -8), n, n);
      for (let z = 0; z < n; z++) for (let x = 0; x < n; x++) cell(x, z, css((Math.floor(x / 2) + Math.floor(z / 2)) % 2 ? a : b, r.range(-1, 1)), 1, 1, 0.8);
      for (let z = 9; z < n - 4; z += 19) {
        cell(0, z, css([240, 8, 26]), n, 3);
        for (let x = 0; x < n; x += 0.8) cell(x, z + 0.35, css([24, 26, 30]), 0.34, 2.3);
        for (const k of [0.8, 2]) { cell(0, z + k, '#c4cad8', n, 0.16); cell(0, z + k + 0.16, '#5a5f70', n, 0.07); }
        for (const k of [-0.62, 3.12]) {
          cell(0, z + k, css(line), n, 0.5);
          for (let x = 0.2; x < n; x += 0.4) for (const d of [0.14, 0.36]) blob(x * px, (z + k + d) * px, 2.6, 2.6, '#c08a14');
        }
      }
    },

    // Fognature: pietra bagnata, canaline verdi e chiazze di melma
    wet() {
      slabs(1.5, 1, css(b, -10), 2.6, 1.8);
      for (let k = 7; k < n; k += 15) {
        cell(0, k, css(line, -26), n, 0.9);
        cell(0, k + 0.16, css(line, -6), n, 0.58);
        for (let x = 0; x < n; x += 1.5) cell(x + r.range(0, 0.6), k + r.range(0.2, 0.6), css(line, 22), r.range(0.3, 0.8), 0.06);
      }
      scatter(0.08, (x, y) => { const w = r.range(8, 26); blob(x, y, w, w * 0.6, css(line, -10), 0.5); blob(x - w * 0.3, y - w * 0.2, w * 0.25, w * 0.12, '#f0ffd8', 0.5); });
    },

    // Laboratorio (Produzione e Collaudo): piastrelle lucide, le corsie colorate e i dentini disegnati
    lab() {
      cell(0, 0, css(b, -9), n, n);
      for (let z = 0; z < n; z += 2) for (let x = 0; x < n; x += 2) cell(x, z, css((x + z) % 4 ? a : b, r.range(-0.8, 0.8)), 2, 2, 1);
      scatter(0.05, (x, y) => stroke([[x, y], [x + 26, y - 26]], '#ffffff', 5, 0.35));
      for (let k = 7; k < n; k += 16) {
        for (const [x, z, w, h] of [[0, k, n, 0.22], [0, k + 0.5, n, 0.1], [k, 0, 0.22, n], [k + 0.5, 0, 0.1, n]]) cell(x, z, css(line), w, h);
      }
      for (let z = 14; z < n; z += 16) {
        for (let x = 14; x < n; x += 16) {
          // un dente in un cerchio
          blob(x * px, z * px, px * 1.5, px * 1.5, css(line));
          c.fillStyle = '#ffffff';
          c.beginPath();
          c.moveTo((x - 0.7) * px, (z - 0.5) * px);
          c.quadraticCurveTo((x - 0.35) * px, (z - 1.05) * px, x * px, (z - 0.65) * px);
          c.quadraticCurveTo((x + 0.35) * px, (z - 1.05) * px, (x + 0.7) * px, (z - 0.5) * px);
          c.quadraticCurveTo((x + 0.75) * px, (z + 0.2) * px, (x + 0.4) * px, (z + 0.9) * px);
          c.quadraticCurveTo((x + 0.15) * px, (z + 0.2) * px, x * px, (z + 0.2) * px);
          c.quadraticCurveTo((x - 0.15) * px, (z + 0.2) * px, (x - 0.4) * px, (z + 0.9) * px);
          c.quadraticCurveTo((x - 0.75) * px, (z + 0.2) * px, (x - 0.7) * px, (z - 0.5) * px);
          c.fill();
        }
      }
    },

    // Laser melting: la resina chiara di un reparto di produzione, le corsie gialle, i cartelli di pericolo laser e le righe
    // rosse che i proiettori segnano a terra
    factory() {
      cell(0, 0, css(b, -7), n, n);
      for (let z = 0; z < n; z += 4) for (let x = 0; x < n; x += 4) cell(x, z, css((x + z) % 8 ? a : b, r.range(-0.6, 0.6)), 4, 4, 1);
      scatter(0.05, (x, y) => stroke([[x, y], [x + 34, y - 34]], '#ffffff', 6, 0.22));
      for (let k = 7; k < n; k += 16) {
        for (const [x, z, w, h] of [[0, k, n, 0.16], [0, k + 1.84, n, 0.16], [k, 0, 0.16, n], [k + 1.84, 0, 0.16, n]]) cell(x, z, '#f7c62f', w, h);
        // le fasce gialle e nere dove le corsie si incrociano
        for (let m = 7; m < n; m += 16) {
          for (let t = 0; t < 2; t += 0.5) for (const at of [-0.5, 2.1]) {
            cell(k + t, m + at, '#f7c62f', 0.25, 0.4);
            cell(k + t + 0.25, m + at, '#23232e', 0.25, 0.4);
          }
        }
      }
      // righe laser: alone, rosso e il cuore quasi bianco
      for (let k = 3; k < n; k += 8) {
        for (const pts of [[[0, k * px], [size, k * px]], [[k * px, 0], [k * px, size]]]) {
          stroke(pts, css(line), 11, 0.16);
          stroke(pts, css(line), 4, 0.6);
          stroke(pts, css(line, 34), 1.4, 0.95);
        }
      }
      // cartello: triangolo giallo col raggio che parte a stella
      for (let z = 15; z < n; z += 16) {
        for (let x = 15; x < n; x += 16) {
          const [X, Z] = [x * px, z * px];
          const tri = (s) => {
            c.beginPath();
            c.moveTo(X, Z - s * px);
            c.lineTo(X + s * 0.95 * px, Z + s * 0.66 * px);
            c.lineTo(X - s * 0.95 * px, Z + s * 0.66 * px);
            c.closePath();
            c.fill();
          };
          c.fillStyle = '#23232e';
          tri(1.5);
          c.fillStyle = '#f7c62f';
          tri(1.2);
          const [sx, sz] = [X - 0.12 * px, Z + 0.2 * px];
          for (let i = 0; i < 8; i++) stroke([[sx, sz], [sx + Math.cos((i / 8) * TAU) * 0.32 * px, sz + Math.sin((i / 8) * TAU) * 0.32 * px]], '#23232e', 4);
          stroke([[sx, sz], [sx + 0.72 * px, sz]], '#23232e', 5);
          blob(sx, sz, px * 0.13, px * 0.13, '#23232e');
        }
      }
    },

    // Montagna: neve coi segni degli sci e le impronte
    snow() {
      checks(0.8);
      for (let k = 0; k < n / 5; k++) {
        const y = r.range(0, size);
        const x = r.range(-4, n - 6) * px;
        const len = r.range(6, 14) * px;
        const state = [r.range(-0.4, 0.4), r.range(0, TAU)];
        for (const d of [0, 9]) {
          const pts = [];
          for (let t = 0; t <= len; t += 12) pts.push([x + t, y + d + t * state[0] + Math.sin(t * 0.018 + state[1]) * 16]);
          stroke(pts, css(b, -9), 4, 0.6);
        }
      }
      scatter(0.35, (x, y) => blob(x, y, r.range(4, 14), r.range(2, 6), '#ffffff', 0.55));
      scatter(0.03, (x, y) => { for (let k = 0; k < 6; k++) blob(x + k * 15, y + (k % 2 ? 7 : 0), 4.5, 3, css(b, -13)); });
    },

    // Spazio: polvere lunare coi crateri
    moon() {
      checks(0.9);
      scatter(1.2, (x, y) => blob(x, y, 2, 1.6, css(a, r.pick([-8, 8]))));
      scatter(0.075, (x, y) => {
        const d = r.range(9, 44);
        blob(x, y, d * 1.16, d * 0.92, css(a, 9));
        blob(x + d * 0.05, y + d * 0.06, d, d * 0.78, css(b, -10));
        blob(x + d * 0.14, y + d * 0.16, d * 0.76, d * 0.55, css(b, -4));
      });
      scatter(0.015, (x, y) => { blob(x, y, 9, 6, css(line, -8), 0.45); blob(x, y, 4, 3, css(line, 14)); });
    },
  };
  FLOORS[theme.floor]();
}
