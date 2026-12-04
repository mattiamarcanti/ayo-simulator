// Giri della morte di forme diverse. Ogni forma è una curva chiusa che parte dal basso,
// sale a destra, passa in cima e scende a sinistra; Ayo la percorre all'interno.
// Il percorso è campionato ogni STEP pixel: per ogni punto c'è la normale verso l'interno.
import { PixelCanvas } from '../../pixel.js';

// a/b: semiassi (larghezza e altezza a metà), n: "quadratura" (2 = ellisse, più alto = più squadrato),
// drop: forma a goccia con la punta in alto, shift: l'uscita è più avanti dell'entrata (giro a spirale).
// bonus: punti per averlo completato.
export const LOOP_SHAPES = {
  round: { a: 150, b: 150, n: 2, bonus: 500 },
  tall: { a: 116, b: 176, n: 2, bonus: 600 },
  square: { a: 140, b: 140, n: 4.5, bonus: 700 },
  drop: { a: 138, b: 168, drop: 0.45, bonus: 700 },
  wide: { a: 168, b: 124, n: 2.5, bonus: 600 },
  spiral: { a: 128, b: 150, n: 2, shift: 84, bonus: 800 },
};

export const LOOP_IDS = Object.keys(LOOP_SHAPES);

const STEP = 2;
const SAMPLES = 1440;
const PAD = 12;

const signedPow = (v, e) => Math.sign(v) * Math.abs(v) ** e;

// Punto della curva per l'angolo phi (da -π/2, in basso, a 3π/2), senza scala né spostamento.
function rawPoint(s, phi) {
  const c = Math.cos(phi);
  const sn = Math.sin(phi);
  if (s.drop) return [c * Math.max(0, (1 - sn) / 2) ** s.drop, 1 + sn];
  const e = 2 / s.n;
  return [signedPow(c, e), 1 + signedPow(sn, e)];
}

// Larghezza occupata (per farlo stare nello schermo).
export const loopSpan = (shape) => 2 * shape.a + (shape.shift ?? 0);

// Percorso della superficie su cui poggia la tavola, in coordinate locali:
// (0, 0) è il punto d'entrata sul terreno, y negativa verso l'alto.
export function buildLoopPath(shape, scale = 1) {
  const raw = [];
  for (let i = 0; i <= SAMPLES; i++) raw.push(rawPoint(shape, -Math.PI / 2 + (i / SAMPLES) * Math.PI * 2));
  // la goccia va riportata alla larghezza voluta
  const maxX = Math.max(...raw.map(([x]) => Math.abs(x)));
  const a = shape.a * scale;
  const b = shape.b * scale;
  const shift = (shape.shift ?? 0) * scale;
  const pts = raw.map(([x, y], i) => [(x / maxX) * a + shift * (i / SAMPLES), -y * b]);

  // lunghezza cumulata e ricampionamento a passo costante
  const cum = [0];
  for (let i = 1; i < pts.length; i++) {
    cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  }
  const length = cum[cum.length - 1];
  const out = [];
  let j = 0;
  for (let d = 0; d <= length; d += STEP) {
    while (j < cum.length - 2 && cum[j + 1] < d) j++;
    const t = (d - cum[j]) / Math.max(0.0001, cum[j + 1] - cum[j]);
    out.push({ x: pts[j][0] + (pts[j + 1][0] - pts[j][0]) * t, y: pts[j][1] + (pts[j + 1][1] - pts[j][1]) * t });
  }

  // normale verso l'interno, mediata su qualche punto per non avere scatti nelle curve strette
  const W = 5;
  out.forEach((p, i) => {
    const p0 = out[Math.max(0, i - W)];
    const p1 = out[Math.min(out.length - 1, i + W)];
    let tx = p1.x - p0.x;
    let ty = p1.y - p0.y;
    const len = Math.hypot(tx, ty) || 1;
    tx /= len;
    ty /= len;
    p.nx = ty;
    p.ny = -tx;
  });

  const xs = out.map((p) => p.x);
  const ys = out.map((p) => p.y);
  return {
    pts: out,
    length: (out.length - 1) * STEP,
    shift,
    minX: Math.min(...xs),
    maxX: Math.max(...xs),
    minY: Math.min(...ys),
    maxY: Math.max(...ys),
    height: -Math.min(...ys),
    at(s) {
      const i = Math.max(0, Math.min(out.length - 1, Math.round(s / STEP)));
      return out[i];
    },
  };
}

// Disegna il binario attorno al percorso. Restituisce dove sta il punto d'entrata nella texture.
export function makeLoopTexture(scene, key, path, colors) {
  const ox = Math.ceil(-path.minX) + PAD;
  const oy = Math.ceil(-path.minY) + PAD;
  if (scene.textures.exists(key)) return { ox, oy };
  const [rail, track, dark] = colors;
  const w = Math.ceil(path.maxX - path.minX) + PAD * 2;
  const h = Math.ceil(path.maxY - path.minY) + PAD * 2;
  const p = new PixelCanvas(w, h);
  // il binario sta all'esterno della superficie
  const center = (q) => [Math.round(q.x + ox - q.nx * 5), Math.round(q.y + oy - q.ny * 5)];
  for (const q of path.pts) p.circle(...center(q), 7, '#1b1326');
  for (const q of path.pts) p.circle(...center(q), 5, track);
  for (const q of path.pts) p.rect(Math.round(q.x + ox - q.nx * 2), Math.round(q.y + oy - q.ny * 2), 2, 2, rail);
  path.pts.forEach((q, i) => {
    if (i % 12 !== 0) return;
    const [cx, cy] = center(q);
    p.rect(cx - 1, cy - 1, 2, 2, dark);
  });
  scene.textures.addCanvas(key, p.canvas);
  return { ox, oy };
}
