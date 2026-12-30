// Ayo Battle: muri e cespugli in 3D degli scenari (themes.js), disegnati nel codice: portici, casette bianche, cabine da
// spiaggia, colonne, denti giganti... Ogni forma riempie una casella (1 × 1, alta circa 1,1) e ha già i suoi colori nei
// vertici; una forma può avere più varianti, mescolate nella mappa.
//
// La telecamera guarda dall'alto e da davanti (lato +z): contano soprattutto il tetto e la facciata.
import { getThree } from '../ayoVolley/three.js';
import { mergeAll } from '../ayoKart/world.js';
import { css } from './themes.js';

// Come si mettono nelle caselle: turn = true (girate a caso), 'quarter' (di 90 in 90 gradi), false (facciata davanti);
// spread = quanto cambia l'altezza da una all'altra.
export const PLACING = {
  garage: { turn: false, spread: 0.02 }, bin: { turn: 'quarter', spread: 0.04 },
  bleacher: { turn: false, spread: 0 }, ball: { turn: 'quarter', spread: 0.02 },
  portico: { turn: false, spread: 0.05 }, parmigiano: { turn: true, spread: 0.08 },
  hay: { turn: 'quarter', spread: 0.06 }, cask: { turn: true, spread: 0.05 },
  medina: { turn: false, spread: 0.06 }, jar: { turn: true, spread: 0.1 },
  cabin: { turn: false, spread: 0.02 }, umbrella: { turn: true, spread: 0.06 },
  sandstone: { turn: 'quarter', spread: 0.12 }, cactus: { turn: true, spread: 0.14 },
  ruin: { turn: 'quarter', spread: 0.05 }, column: { turn: true, spread: 0.06 },
  tiles: { turn: false, spread: 0 }, turnstile: { turn: false, spread: 0 },
  mossy: { turn: 'quarter', spread: 0.06 }, pipe: { turn: true, spread: 0.1 },
  cabinet: { turn: false, spread: 0 }, tooth: { turn: 'quarter', spread: 0.06 },
  hazard: { turn: false, spread: 0 }, denture: { turn: false, spread: 0.02 },
  laser: { turn: false, spread: 0 }, robot: { turn: false, spread: 0 },
  ice: { turn: 'quarter', spread: 0.1 }, pine: { turn: true, spread: 0.12 },
  module: { turn: false, spread: 0 }, crystals: { turn: true, spread: 0.15 },
  // cespugli: solo quelli che non girano a caso
  planter: { turn: false, spread: 0.1 }, bristles: { turn: false, spread: 0.1 }, curtain: { turn: false, spread: 0 },
};

const WHITE = [0, 0, 97];
const DARK = [230, 20, 18];
const TAU = Math.PI * 2;

// r: numeri a caso (makeRng). Restituisce { wall(forma), bush(forma, colore) }, ognuna una lista di geometrie (le varianti), e
// paint per colorarne altre.
export function createProps(r) {
  const THREE = getThree();
  const rgb = new THREE.Color();

  // Colora una geometria: `color` [h, s, l], o una funzione (x, y, z) -> [h, s, l]. Le facce verso l'alto sono più chiare.
  // flat: la stessa luce su tutte le facce (vetri, luci, disegni sulle facciate).
  const paint = (geometry, color, { flat = false, smooth = false } = {}) => {
    const g = geometry.index ? geometry.toNonIndexed() : geometry;
    if (g !== geometry) geometry.dispose();
    if (!smooth) g.computeVertexNormals();
    for (const key of Object.keys(g.attributes)) if (key !== 'position' && key !== 'normal') g.deleteAttribute(key);
    const { position: p, normal: n } = g.attributes;
    const colors = new Float32Array(p.count * 3);
    const byPoint = typeof color === 'function';
    if (!byPoint) rgb.set(css(color));
    for (let i = 0; i < p.count; i++) {
      if (byPoint) rgb.set(css(color(p.getX(i), p.getY(i), p.getZ(i))));
      const k = flat ? 1 : 0.76 + 0.26 * Math.max(0, n.getY(i));
      colors.set([rgb.r * k, rgb.g * k, rgb.b * k], i * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    return g;
  };
  const join = (parts) => mergeAll(THREE, parts.flat(Infinity).filter(Boolean));

  // Blocco con lo spigolo di sopra smussato (senza la faccia di sotto).
  const block = (w, h, d, color, { x = 0, y = 0, z = 0, b = 0.05, ry = 0, top = null } = {}) => {
    const c = Math.min(b, w / 2.2, d / 2.2, h / 1.2);
    const ring = (dx, yy, dz) => [[-dx, yy, dz], [dx, yy, dz], [dx, yy, -dz], [-dx, yy, -dz]];
    const rings = [ring(w / 2, 0, d / 2), ring(w / 2, h - c, d / 2), ring(w / 2 - c, h, d / 2 - c)];
    const pos = [];
    const quad = (p, q, s, t) => pos.push(...p, ...q, ...s, ...p, ...s, ...t);
    for (let k = 0; k < 2; k++) for (let i = 0; i < 4; i++) quad(rings[k][i], rings[k][(i + 1) % 4], rings[k + 1][(i + 1) % 4], rings[k + 1][i]);
    quad(...rings[2]);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    if (ry) g.rotateY(ry);
    const done = paint(g, top ? (px, py) => (py > h - 1e-4 ? top : color) : color);
    done.translate(x, y, z);
    return done;
  };
  const tube = (top, bottom, h, color, { x = 0, y = 0, z = 0, seg = 12, open = false, rx = 0, rz = 0, flat = false } = {}) => {
    const g = new THREE.CylinderGeometry(top, bottom, h, seg, 1, open);
    if (rx) g.rotateX(rx);
    if (rz) g.rotateZ(rz);
    g.translate(x, y + (rx || rz ? 0 : h / 2), z);
    return paint(g, color, { flat });
  };
  const ball = (s, color, x, y, z, { detail = 1, sy = 1, flat = false } = {}) => {
    const g = new THREE.IcosahedronGeometry(s, detail);
    g.scale(1, sy, 1);
    g.translate(x, y, z);
    return paint(g, color, { flat });
  };
  const lathe = (profile, color, seg = 14) => paint(new THREE.LatheGeometry(profile.map(([x, y]) => new THREE.Vector2(x, y)), seg), color);
  const disc = (radius, color, y, seg = 14, x = 0, z = 0) => {
    const g = new THREE.CircleGeometry(radius, seg);
    g.rotateX(-Math.PI / 2);
    g.translate(x, y, z);
    return paint(g, color, { flat: true });
  };

  // Disegni piatti su una facciata: punti [x, y] nel piano; side 0 davanti (+z), 1 destra, 2 dietro, 3 sinistra; at = quanto è
  // lontana dal centro. `y` sul tetto con roof().
  const face = (points, color, side = 0, at = 0.503) => {
    const g = new THREE.ShapeGeometry(new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y))));
    g.translate(0, 0, at);
    g.rotateY((side * Math.PI) / 2);
    return paint(g, color, { flat: true });
  };
  const rect = (x, y, w, h) => [[x - w / 2, y], [x + w / 2, y], [x + w / 2, y + h], [x - w / 2, y + h]];
  const arch = (x, y, w, h) => {
    const out = [[x - w / 2, y], [x + w / 2, y]];
    for (let i = 0; i <= 8; i++) out.push([x + (Math.cos((i / 8) * Math.PI) * w) / 2, y + h - w / 2 + (Math.sin((i / 8) * Math.PI) * w) / 2]);
    return out;
  };
  const roof = (points, color, y) => {
    const g = new THREE.ShapeGeometry(new THREE.Shape(points.map(([x, z]) => new THREE.Vector2(x, -z))));
    g.rotateX(-Math.PI / 2);
    g.translate(0, y, 0);
    return paint(g, color, { flat: true });
  };
  const flat = (x, z, w, h) => [[x - w / 2, z - h / 2], [x + w / 2, z - h / 2], [x + w / 2, z + h / 2], [x - w / 2, z + h / 2]].reverse();
  const sides = (draw) => [0, 1, 2, 3].map(draw);
  const front = (draw) => [0, 1, 3].map(draw); // dietro non si vede mai

  const barrel = (color, hoop, inside) => [
    lathe([[0.36, 0], [0.45, 0.3], [0.48, 0.55], [0.45, 0.8], [0.37, 1.08], [0.3, 1.08], [0.29, 0.98]], color),
    [0.24, 0.78].map((y) => tube(0.478, 0.478, 0.1, hoop, { y, open: true, seg: 14 })),
    disc(0.3, inside, 1.0),
  ];

  const WALLS = {
    // --- Via Agucchi: i garage di cemento con la saracinesca, e i cassonetti
    garage: () => [[[4, 46, 46], 0], [[212, 34, 44], 1]].map(([shutter, extra]) => join([
      block(1, 1.04, 1, [220, 9, 62], { b: 0.04, top: [222, 10, 36] }),
      [[0, 0.46, 1, 0.08], [0, -0.46, 1, 0.08], [0.46, 0, 0.08, 1], [-0.46, 0, 0.08, 1]].map(([x, z, w, d]) => block(w, 0.09, d, [220, 9, 72], { x, y: 1.02, z, b: 0.02 })),
      face(rect(0, 0, 0.74, 0.76), shutter), [0.14, 0.29, 0.44, 0.59].map((y) => face(rect(0, y, 0.74, 0.03), [shutter[0], shutter[1], shutter[2] - 14], 0, 0.506)),
      extra ? [block(0.32, 0.2, 0.26, [200, 8, 76], { x: 0.12, y: 1.04, z: -0.1 }), disc(0.09, [220, 12, 30], 1.245, 8, 0.12, -0.1)]
        : [tube(0.07, 0.07, 0.24, [10, 32, 48], { x: -0.22, y: 1.04, z: 0.12, seg: 6 })],
    ])),
    bin: () => [join([
      tube(0.6, 0.5, 0.74, [146, 52, 34], { y: 0.1, seg: 4 }).rotateY(Math.PI / 4),
      tube(0.41, 0.41, 0.86, [146, 50, 46], { y: 0.84, rz: Math.PI / 2, seg: 12 }).scale(1, 0.98, 1),
      [-0.3, 0.3].flatMap((x) => [-0.28, 0.28].map((z) => block(0.12, 0.14, 0.16, DARK, { x, z, b: 0.02 }))),
      face(rect(0, 0.36, 0.42, 0.22), WHITE, 0, 0.415), face(rect(0, 0.36, 0.42, 0.22), WHITE, 2, 0.415),
      block(0.96, 0.07, 0.1, [146, 40, 26], { y: 0.86, z: 0.4 }),
    ])],

    // --- Centro Sportivo: le gradinate coi seggiolini, e i palloni giganti
    bleacher: () => [join([
      block(1, 0.36, 1, [214, 12, 76], { b: 0.02 }), block(1, 0.7, 0.66, [214, 12, 74], { z: -0.17, b: 0.02 }), block(1, 1.04, 0.33, [214, 12, 72], { z: -0.335, b: 0.02 }),
      [[0.33, 0.36], [0, 0.7], [-0.33, 1.04]].map(([z, y], row) => [-0.25, 0.25].map((x, i) => {
        const color = (row + i) % 2 ? [212, 74, 52] : [4, 72, 54];
        return [block(0.4, 0.09, 0.24, color, { x, y, z, b: 0.03 }), block(0.4, 0.24, 0.07, color, { x, y, z: z - 0.12, b: 0.03 })];
      })),
    ])],
    // un cubo gonfiato a sfera, ogni faccia con tre strisce come il pallone vero
    ball: () => {
      const N = 6;
      const box = new THREE.BoxGeometry(2, 2, 2, N, N, N);
      const g = box.toNonIndexed();
      box.dispose();
      const p = g.attributes.position;
      const colors = new Float32Array(p.count * 3);
      const tints = [];
      for (let i = 0; i < p.count; i += 3) {
        const mid = ['getX', 'getY', 'getZ'].map((get) => (p[get](i) + p[get](i + 1) + p[get](i + 2)) / 3);
        const side = mid.findIndex((v) => Math.abs(v) > 0.999);
        const across = mid[(side + 1) % 3];
        tints.push(Math.abs(across) < 1 / 3 ? [0.92, 0.92, 0.92] : across > 0 ? [0.9, 0.62, 0.05] : [0.07, 0.25, 0.75]);
      }
      const v = new THREE.Vector3();
      for (let i = 0; i < p.count; i++) {
        v.fromBufferAttribute(p, i).normalize().multiplyScalar(0.54);
        p.setXYZ(i, v.x, v.y, v.z);
      }
      g.rotateZ(0.5);
      g.rotateX(0.35);
      const { normal } = g.attributes;
      for (let i = 0; i < p.count; i++) {
        v.fromBufferAttribute(p, i).normalize();
        normal.setXYZ(i, v.x, v.y, v.z); // liscio, senza spigoli
        const k = 0.8 + 0.25 * Math.max(0, v.y);
        colors.set(tints[Math.floor(i / 3)].map((t) => t * k), i * 3);
      }
      g.deleteAttribute('uv');
      g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      g.translate(0, 0.5, 0);
      return [g];
    },

    // --- Bologna: i palazzi coi portici, le persiane verdi e i tetti di coppi; le forme di parmigiano
    portico: () => [[16, 62, 48], [32, 74, 58], [8, 56, 42]].map((wall) => join([
      block(1, 1.06, 1, wall, { b: 0.01 }),
      front((s) => [
        [-0.25, 0.25].map((x) => [face(arch(x, 0, 0.42, 0.56), [38, 46, 82], s), face(arch(x, 0, 0.32, 0.5), [16, 40, 20], s, 0.506)]),
        face(rect(0, 0.62, 1, 0.05), [38, 46, 82], s),
        [-0.25, 0.25].map((x) => face(rect(x, 0.74, 0.2, 0.24), [150, 44, 30], s)),
      ]),
      // il tetto: file di coppi
      block(1.04, 0.07, 1.04, [38, 40, 78], { y: 1.02, b: 0.02 }),
      [-0.4, -0.2, 0, 0.2, 0.4].map((x, i) => tube(0.1, 0.1, 1.02, [14, 58, i % 2 ? 44 : 50], { x, y: 1.08, rx: Math.PI / 2, seg: 6 })),
    ])),
    parmigiano: () => {
      const wheel = (y, size, from, len) => {
        const g = new THREE.CylinderGeometry(size, size, 0.42, 16, 1, false, from, len);
        g.translate(0, y + 0.21, 0);
        // le due facce del taglio, visibili da tutte e due le parti
        const cuts = len > 6 ? [] : [from, from + len].flatMap((a) => [0, Math.PI].map((turn) => paint(new THREE.PlaneGeometry(size, 0.42)
          .rotateY(turn).translate(size / 2, y + 0.21, 0).rotateY(a - Math.PI / 2), [48, 80, 78], { flat: true })));
        return [
          paint(g, (px, py, pz) => (Math.hypot(px, pz) > size * 0.98 ? [38, 78, 52] : [44, 86, 66])),
          cuts,
          [0.1, 0.3].map((dy) => tube(size + 0.006, size + 0.006, 0.03, [32, 70, 40], { y: y + dy, open: true, seg: 16 })),
        ];
      };
      return [
        join([wheel(0, 0.5, 0, TAU), wheel(0.44, 0.47, 0.5, 5.2)]),
        join([wheel(0, 0.5, 0, TAU), wheel(0.44, 0.48, 0, TAU), disc(0.2, [32, 70, 44], 0.868)]),
      ];
    },

    // --- Colli: le balle di fieno e le botti piene di vino
    hay: () => [join([
      block(1, 0.54, 1, [42, 66, 52], { b: 0.07 }), block(0.96, 0.52, 0.94, [46, 76, 62], { y: 0.53, b: 0.08, ry: 0.05 }),
      [-0.22, 0.22].map((x) => [block(0.05, 0.545, 0.97, [16, 60, 40], { x, y: 0.53, b: 0.06, ry: 0.05 }), block(0.05, 0.05, 1.02, [16, 60, 40], { x, y: 0.26, b: 0.01 })]),
      [...Array(16)].map(() => {
        const [x, z] = [r.range(-0.42, 0.42), r.range(-0.4, 0.4)];
        return block(r.range(0.1, 0.22), 0.02, 0.03, [r.range(42, 50), 82, r.range(50, 76)], { x, y: 1.05, z, b: 0.005, ry: r.range(0, 3) });
      }),
    ])],
    cask: () => [join([barrel([26, 52, 40], [220, 10, 34], [328, 66, 28]), [[0.1, 0.06], [-0.1, 0.1], [0.02, -0.12]].map(([x, z]) => ball(0.075, [290, 48, 44], x, 1.02, z, { detail: 0 }))])],

    // --- Tunisi: le case bianche con porte e finestre blu, qualcuna con la cupola; le giare
    medina: () => [0, 1, 2].map((kind) => join([
      block(1, 1.06, 1, [44, 26, 92], { b: 0.03, top: [40, 24, 84] }),
      [[0, 0.45, 1, 0.1], [0, -0.45, 1, 0.1], [0.45, 0, 0.1, 1], [-0.45, 0, 0.1, 1]].map(([x, z, w, d]) => block(w, 0.1, d, [44, 26, 96], { x, y: 1.04, z, b: 0.03 })),
      front((s) => (kind === 1 && s === 0
        ? [-0.24, 0.24].map((x) => [face(arch(x, 0.34, 0.3, 0.46), [210, 70, 78], s), face(arch(x, 0.38, 0.22, 0.38), [212, 78, 42], s, 0.506)])
        : [face(arch(0, 0, 0.5, 0.8), [44, 60, 66], s), face(arch(0, 0, 0.4, 0.74), [212, 78, 46], s, 0.506), face(rect(0, 0, 0.03, 0.6), [212, 78, 30], s, 0.509), [-0.1, 0.1].map((x) => face(rect(x - 0.02, 0.3, 0.05, 0.05), [46, 90, 60], s, 0.509))])),
      kind === 0 && [paint(new THREE.SphereGeometry(0.36, 12, 5, 0, TAU, 0, Math.PI / 2).translate(0, 1.05, 0), [212, 72, 52]), ball(0.06, [46, 90, 60], 0, 1.44, 0, { detail: 0 })],
      kind === 2 && [-0.3, -0.1, 0.1, 0.3].map((x, i) => block(0.2, 0.05, 0.62, i % 2 ? WHITE : [212, 74, 54], { x, y: 1.08, b: 0.01 })),
    ])),
    jar: () => [join([
      lathe([[0.2, 0], [0.42, 0.26], [0.48, 0.52], [0.38, 0.84], [0.22, 0.98], [0.3, 1.14], [0.24, 1.14], [0.18, 1.02]], (x, y) => (y > 0.5 && y < 0.6 ? [212, 70, 50] : y > 1.05 ? [18, 56, 60] : [16, 58, 46])),
      tube(0.492, 0.485, 0.09, [212, 72, 48], { y: 0.46, open: true }), tube(0.46, 0.475, 0.05, WHITE, { y: 0.58, open: true }), disc(0.2, DARK, 1.06),
    ])],

    // --- Mare: le cabine a righe e gli ombrelloni
    cabin: () => [[205, 72, 52], [354, 70, 56], [46, 88, 58]].map((color) => join([
      block(0.98, 0.86, 0.94, WHITE, { b: 0.01 }),
      front((s) => [-0.39, -0.13, 0.13, 0.39].map((x, i) => (i % 2 ? null : face(rect(x + 0.02, 0, 0.16, 0.86), color, s, s ? 0.493 : 0.473)))),
      face(rect(0.02, 0, 0.36, 0.68), [30, 46, 46], 0, 0.478), face(rect(0.02, 0.03, 0.3, 0.62), color, 0, 0.482),
      // tetto a due falde, col colmo da davanti a dietro
      [-1, 1].map((k) => {
        const g = new THREE.BufferGeometry();
        const [x0, x1, y0, y1, z] = [0, k * 0.54, 1.22, 0.82, 0.5];
        const quad = [[x0, y0, z], [x1, y1, z], [x1, y1, -z], [x0, y0, -z]];
        const order = k > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2];
        g.setAttribute('position', new THREE.Float32BufferAttribute(order.flatMap((i) => quad[i]), 3));
        return paint(g, color);
      }),
      face([[-0.5, 0.85], [0.5, 0.85], [0, 1.2]], WHITE, 0, 0.47), block(0.07, 0.05, 1.02, WHITE, { y: 1.19, b: 0.02 }),
    ])),
    umbrella: () => [[354, 74, 54], [190, 74, 44], [42, 90, 56]].map((color) => {
      const cone = new THREE.ConeGeometry(0.66, 0.36, 8, 1, true).toNonIndexed();
      const p = cone.attributes.position;
      cone.translate(0, 1.12, 0);
      const top = paint(cone, WHITE);
      rgb.set(css(color));
      const c = top.attributes.color;
      for (let i = 0; i < p.count; i += 3) {
        const a = Math.atan2(p.getZ(i) + p.getZ(i + 1) + p.getZ(i + 2), p.getX(i) + p.getX(i + 1) + p.getX(i + 2));
        if (Math.floor(((a + Math.PI) / TAU) * 8 + 0.01) % 2) for (let k = i; k < i + 3; k++) c.setXYZ(k, rgb.r, rgb.g, rgb.b);
      }
      return join([top, tube(0.04, 0.04, 1.3, WHITE, { seg: 6 }), ball(0.06, color, 0, 1.34, 0, { detail: 0 }), tube(0.12, 0.42, 0.24, [42, 58, 66], { seg: 9 }), block(0.3, 0.26, 0.24, [200, 70, 56], { x: 0.24, z: 0.24, top: WHITE })]);
    }),

    // --- Deserto: la roccia a strati e i cactus fioriti
    sandstone: () => [0, 1].map(() => {
      const layers = [[1.02, 0.3, [18, 54, 46]], [0.96, 0.24, [28, 62, 58]], [0.92, 0.28, [20, 58, 50]], [0.78, 0.24, [32, 66, 64]]];
      let y = 0;
      return join(layers.map(([w, h, color], i) => {
        const j = i ? 0.04 : 0;
        const g = block(w, h + 0.02, w * r.range(0.94, 1), color, { x: r.range(-j, j), y, z: r.range(-j, j), b: 0.07, ry: i ? r.range(-0.12, 0.12) : 0 });
        y += h;
        return g;
      }));
    }),
    cactus: () => {
      const arm = (w, h, x, y) => {
        const g = new THREE.CapsuleGeometry(w, h, 3, 8);
        g.translate(x, y, 0);
        return paint(g, (px, py, pz) => (Math.floor((Math.atan2(pz, px - x) / TAU + 0.5) * 8 + 0.02) % 2 ? [132, 46, 36] : [118, 44, 46]));
      };
      return [join([arm(0.25, 0.86, 0, 0.66), arm(0.13, 0.28, 0.4, 0.8), arm(0.13, 0.32, -0.4, 0.64), arm(0.11, 0.1, 0.27, 0.62), arm(0.11, 0.1, -0.27, 0.46), ball(0.14, [334, 82, 62], 0, 1.38, 0, { detail: 0 }), ball(0.09, [46, 92, 60], 0.4, 1.1, 0, { detail: 0 }), ball(0.09, [334, 82, 62], -0.4, 0.97, 0, { detail: 0 })])];
    },

    // --- Resti romani: i muri di mattoni rotti in cima e le colonne
    ruin: () => [0, 1].map(() => join([
      [-0.25, 0.25].flatMap((x) => [-0.25, 0.25].map((z) => {
        const rows = r.int(4, 6);
        return [...Array(rows)].map((_, i) => block(0.5, 0.19, 0.5, [r.range(8, 20), r.range(44, 58), r.range(38, 50)], { x, y: i * 0.2, z, b: 0.03 }));
      })),
      block(1.01, 0.05, 1.01, [38, 34, 70], { y: 0.36, b: 0.01 }), block(0.24, 0.1, 0.16, [12, 50, 44], { x: 0.3, y: 1, z: 0.1, ry: 0.6 }),
    ])),
    column: () => [0, 1].map((broken) => join([
      block(0.94, 0.14, 0.94, [40, 30, 72], { b: 0.03 }), tube(0.38, 0.42, 0.1, [40, 32, 82], { y: 0.14, seg: 14 }),
      // le scanalature: spicchi chiari e scuri
      paint(new THREE.CylinderGeometry(0.3, 0.33, broken ? 0.62 : 0.9, 20, 1).translate(0, 0.24 + (broken ? 0.31 : 0.45), 0), (x, y, z) => (Math.round((Math.atan2(z, x) / TAU) * 20 + 20) % 2 ? [40, 26, 66] : [42, 36, 84])),
      broken ? [tube(0.22, 0.3, 0.12, [40, 30, 74], { y: 0.86, seg: 6 }), tube(0.17, 0.17, 0.3, [40, 32, 80], { x: 0.34, y: 0.24, z: 0.3, rz: Math.PI / 2, seg: 8 })]
        : [tube(0.42, 0.3, 0.1, [42, 38, 84], { y: 1.12, seg: 14 }), block(0.86, 0.1, 0.86, [42, 38, 86], { y: 1.21, b: 0.03 }), [-0.36, 0.36].flatMap((x) => [-0.36, 0.36].map((z) => tube(0.09, 0.09, 0.16, [40, 32, 76], { x, y: 1.17, z, rx: Math.PI / 2, seg: 8 })))],
    ])),

    // --- Metropolitana: i pilastri di piastrelle bianche con la fascia rossa (qualcuno con la M) e le obliteratrici
    tiles: () => [0, 0, 1].map((sign) => join([
      block(1, 1.04, 1, [240, 8, 60], { b: 0.02 }),
      [-0.25, 0.25].flatMap((x) => [-0.25, 0.25].map((z) => block(0.47, 0.06, 0.47, [60, 14, 92], { x, y: 1.03, z, b: 0.025 }))),
      front((s) => [[0.03, [60, 12, 90]], [0.28, [60, 12, 90]], [0.53, [354, 74, 48]], [0.78, [60, 12, 90]]].map(([y, color]) => [-0.25, 0.25].map((x) => face(rect(x, y, 0.47, 0.22), color, s)))),
      sign && [block(0.66, 0.08, 0.66, [354, 76, 46], { y: 1.08, b: 0.03 }),
        roof([[-0.22, 0.2], [-0.12, 0.2], [-0.12, -0.02], [0, 0.12], [0.12, -0.02], [0.12, 0.2], [0.22, 0.2], [0.22, -0.2], [0.13, -0.2], [0, -0.04], [-0.13, -0.2], [-0.22, -0.2]], WHITE, 1.166)],
    ])),
    turnstile: () => [join([
      block(0.86, 0.16, 0.86, [235, 12, 34], { b: 0.03 }), block(0.68, 0.94, 0.6, [46, 92, 54], { y: 0.14, b: 0.07 }),
      face(rect(0, 0.66, 0.46, 0.26), [200, 40, 18], 0, 0.303), face(rect(-0.06, 0.74, 0.26, 0.05), [130, 80, 60], 0, 0.306), face(rect(0, 0.42, 0.34, 0.06), DARK, 0, 0.303), face(rect(0.05, 0.32, 0.18, 0.13), WHITE, 0, 0.306),
      block(0.5, 0.05, 0.42, [354, 74, 50], { y: 1.07, b: 0.03 }), [-0.42, 0.42].map((x) => tube(0.05, 0.05, 0.36, [220, 12, 78], { x, y: 0.62, z: 0.1, rx: Math.PI / 2, seg: 7 })),
    ])],

    // --- Fognature: pietre col muschio e tubi arrugginiti pieni di melma
    mossy: () => [0, 1].map(() => join([
      [[-0.25, -0.25], [0.25, -0.25], [-0.25, 0.25], [0.25, 0.25]].map(([x, z]) => [0, 1].map((i) => block(0.5, 0.52, 0.5, [116, r.range(12, 20), r.range(44, 54)], { x, y: i * 0.5, z, b: 0.05 }))),
      [...Array(4)].map(() => ball(r.range(0.16, 0.28), [94, 56, r.range(34, 44)], r.range(-0.3, 0.3), 1, r.range(-0.3, 0.3), { detail: 0, sy: 0.45 })),
      front((s) => [-0.3, 0.05, 0.32].map((x) => { const len = r.range(0.16, 0.42); return face([[x - 0.09, 0.99], [x + 0.09, 0.99], [x + 0.02, 0.99 - len], [x - 0.02, 0.99 - len]].reverse(), [92, 58, 38], s); })),
    ])),
    pipe: () => [join([
      tube(0.36, 0.36, 0.96, [20, 48, 40], { seg: 14, open: true }), [0, 0.42].map((y) => tube(0.45, 0.45, 0.12, [22, 42, 32], { y, seg: 14 })),
      tube(0.47, 0.47, 0.16, [24, 48, 46], { y: 0.94, seg: 14 }), disc(0.35, [80, 82, 48], 1.112), disc(0.14, [72, 90, 68], 1.118, 10, 0.08, 0.06),
      [0, 1, 2, 3, 4, 5].map((i) => block(0.07, 0.05, 0.07, [40, 20, 66], { x: Math.cos((i / 6) * TAU) * 0.41, y: 1.09, z: Math.sin((i / 6) * TAU) * 0.41, b: 0.01 })),
      face([[-0.1, 1.08], [-0.13, 0.6], [-0.05, 0.42], [0.02, 0.62], [0.08, 0.5], [0.1, 1.08]], [80, 78, 46], 0, 0.462),
    ])],

    // --- Produzione: i banconi del laboratorio con gli strumenti, e i dentoni
    cabinet: () => [0, 1, 2].map((kind) => join([
      block(1, 0.82, 1, [212, 24, 90], { b: 0.01 }), block(1.02, 0.09, 1.02, [212, 72, 50], { y: 0.81, b: 0.03, top: [212, 60, 60] }),
      front((s) => [[-0.25, 0.44], [0.25, 0.44], [-0.25, 0.08], [0.25, 0.08]].map(([x, y]) => [face(rect(x, y, 0.44, 0.31), [212, 22, 80], s), face(rect(x, y + 0.22, 0.16, 0.04), [212, 70, 46], s, 0.507)])),
      kind === 0 && [block(0.56, 0.36, 0.14, [215, 16, 30], { y: 0.94, z: -0.16, b: 0.03 }), face(rect(0, 0.98, 0.48, 0.27), [190, 90, 62], 0, -0.086), block(0.5, 0.04, 0.2, WHITE, { y: 0.9, z: 0.18, b: 0.01 })],
      kind === 1 && [block(0.7, 0.05, 0.5, [215, 12, 68], { y: 0.9, b: 0.02 }), [-0.22, 0, 0.22].flatMap((x) => [-0.12, 0.12].map((z) => block(0.13, 0.13, 0.13, [44, 40, 94], { x, y: 0.95, z, b: 0.04 })))],
      kind === 2 && [tube(0.16, 0.2, 0.08, [212, 20, 40], { x: 0, y: 0.9, z: 0 }), tube(0.05, 0.05, 0.34, [212, 14, 74], { x: 0.1, y: 0.94, z: -0.06, seg: 7 }), block(0.3, 0.1, 0.12, [212, 70, 50], { x: 0, y: 1.22, z: -0.04, b: 0.03 }), tube(0.055, 0.045, 0.2, DARK, { x: -0.08, y: 1.05, z: -0.04, seg: 7 })],
    ])),
    tooth: () => [join([
      [-0.2, 0.2].flatMap((x) => [-0.2, 0.2].map((z) => tube(0.21, 0.1, 0.42, [42, 46, 80], { x, z, seg: 7 }))),
      block(0.94, 0.52, 0.94, [46, 34, 95], { y: 0.34, b: 0.16 }),
      [-0.21, 0.21].flatMap((x) => [-0.21, 0.21].map((z) => ball(0.27, [48, 34, 96], x * 0.95, 0.8, z * 0.95, { detail: 1, sy: 0.75 }))), disc(0.1, [40, 40, 76], 0.93, 8),
    ])],

    // --- Collaudo: le macchine di prova con le strisce di pericolo, e le dentiere
    hazard: () => [0, 1].map((kind) => join([
      block(1, 1.02, 1, [150, 12, 88], { b: 0.05, top: [150, 14, 78] }),
      front((s) => [
        face(rect(0, 0.06, 1, 0.26), [48, 96, 56], s), [0, 1, 2, 3].map((i) => { const x = -0.5 + i * 0.25; return face([[x, 0.06], [x + 0.125, 0.06], [x + 0.25, 0.32], [x + 0.125, 0.32]], DARK, s, 0.506); }),
        face(rect(0, 0.42, 0.8, 0.4), [160, 30, 24], s),
        kind ? [-0.24, -0.08, 0.08, 0.24].map((x, i) => face(rect(x, 0.48, 0.1, [0.12, 0.26, 0.18, 0.3][i]), [140, 82, 56], s, 0.506)) : face([[-0.24, 0.6], [-0.18, 0.66], [-0.06, 0.55], [0.22, 0.75], [0.26, 0.69], [-0.06, 0.46]].reverse(), [140, 82, 56], s, 0.506),
      ]),
      kind ? [tube(0.3, 0.34, 0.08, [150, 12, 62], { y: 1.0 }), tube(0.17, 0.2, 0.2, [140, 84, 58], { y: 1.06, seg: 10 })]
        : [[-0.24, 0.24].map((x) => block(0.34, 0.07, 0.62, [150, 14, 60], { x, y: 1.0, b: 0.02 })), [-0.24, 0.24].flatMap((x) => [-0.16, 0, 0.16].map((z) => roof(flat(x, z, 0.24, 0.06), DARK, 1.073)))],
    ])),
    denture: () => {
      const jaw = (y, up) => {
        const gum = new THREE.TorusGeometry(0.34, 0.13, 6, 12, Math.PI);
        gum.rotateX(Math.PI / 2); // l'arco dei denti davanti
        gum.scale(1.12, 1.15, 1.2);
        gum.translate(0, y, -0.08);
        return [paint(gum, [350, 66, up ? 58 : 62]), [...Array(8)].map((_, i) => {
          const a = ((i + 0.5) / 8) * Math.PI;
          return block(0.13, 0.17, 0.12, [46, 34, 95], { x: Math.cos(a) * 0.4, y: up ? y - 0.25 : y + 0.08, z: Math.sin(a) * 0.43 - 0.08, b: 0.035, ry: Math.PI / 2 - a });
        })];
      };
      return [join([jaw(0.15, false), jaw(0.78, true), paint(new THREE.CircleGeometry(0.4, 12, 0, Math.PI).rotateX(-Math.PI / 2).scale(1, 1, -1.05).translate(0, 0.87, -0.1), [350, 60, 66]), block(0.84, 0.86, 0.14, [350, 58, 50], { z: -0.24, b: 0.06 }), [-0.36, 0.36].map((x) => tube(0.07, 0.07, 0.4, [44, 60, 58], { x, y: 0.28, z: -0.14, seg: 7 }))])];
    },

    // --- Laser melting: il reparto di produzione. Le macchine a taglio laser, bianche, col raggio dietro al vetro e il tetto
    // trasparente (il raggio che si muove lì sopra è in lasers.js), e i bracci robot che saldano col laser
    laser: () => [0, 1, 2].map((kind) => join([
      block(1, 1.02, 1, [214, 14, 86], { b: 0.04 }),
      [[0, 0.46, 1, 0.08], [0, -0.46, 1, 0.08], [0.46, 0, 0.08, 0.84], [-0.46, 0, 0.08, 0.84]].map(([x, z, w, d]) => block(w, 0.08, d, [214, 14, 92], { x, y: 1.0, z, b: 0.02 })),
      roof(flat(0, 0, 0.84, 0.84), [232, 42, 13], 1.03), roof(flat(0, 0, 0.56, 0.56), [214, 12, 38], 1.036),
      [-0.14, 0.14].map((x) => roof(flat(x, 0, 0.025, 0.56), [214, 14, 54], 1.04)),
      sides((s) => [face(rect(0, 0, 1, 0.12), [222, 22, 26], s), face(rect(0, 0.12, 1, 0.035), [350, 88, 54], s)]),
      front((s) => {
        const x = kind === 1 ? -0.14 : 0;
        const w = kind === 1 ? 0.56 : 0.8;
        const beam = [0.08, -0.2, -0.06][kind];
        return [
          face(rect(x, 0.26, w, 0.58), [222, 18, 60], s, 0.504), face(rect(x, 0.3, w - 0.08, 0.5), [234, 46, 12], s, 0.506),
          face(rect(x, 0.3, w - 0.08, 0.1), [214, 12, 46], s, 0.508), // il piano col pezzo
          face(rect(beam, 0.66, 0.13, 0.14), [214, 12, 74], s, 0.509), // la testa del laser
          face(rect(beam, 0.38, 0.09, 0.3), [350, 92, 34], s, 0.51), face(rect(beam, 0.38, 0.035, 0.3), [350, 100, 66], s, 0.512),
          face(rect(beam, 0.36, 0.2, 0.05), [350, 100, 72], s, 0.513), face(rect(beam, 0.37, 0.08, 0.03), WHITE, s, 0.515),
          // quadro comandi
          kind === 1 && [face(rect(0.31, 0.26, 0.24, 0.58), [222, 18, 42], s, 0.504), face(rect(0.31, 0.58, 0.18, 0.2), [192, 92, 62], s, 0.507), [[0.25, 132], [0.31, 48], [0.37, 354]].map(([bx, hue]) => face(rect(bx, 0.42, 0.045, 0.05), [hue, 88, 56], s, 0.507))],
        ];
      }),
      // la colonnina luminosa
      kind === 2 && [[354, 88, 56], [46, 96, 56], [136, 76, 50]].map((color, n) => tube(0.055, 0.055, 0.09, color, { x: 0.4, y: 1.26 - n * 0.09, z: -0.4, seg: 8, flat: true })),
    ])),
    robot: () => [0, 1].map((kind) => {
      const m = kind ? -1 : 1;
      const arm = (from, to, w, color) => {
        const [dx, dy] = [to[0] - from[0], to[1] - from[1]];
        return paint(new THREE.CylinderGeometry(w * 0.8, w, Math.hypot(dx, dy), 8, 1).rotateZ(-Math.atan2(dx, dy)).translate((from[0] + to[0]) / 2, (from[1] + to[1]) / 2, -0.1), color);
      };
      const [base, elbow, wrist] = [[-0.24 * m, 0.52], [-0.2 * m, 1.12], [0.2 * m, 1.16]];
      const YELLOW = [46, 92, 54];
      return join([
        block(0.98, 0.44, 0.98, [222, 14, 42], { b: 0.05, top: [222, 12, 54] }),
        front((s) => [...Array(5)].map((_, n) => face([[-0.45 + n * 0.19, 0.14], [-0.36 + n * 0.19, 0.14], [-0.28 + n * 0.19, 0.3], [-0.37 + n * 0.19, 0.3]], YELLOW, s, 0.494))),
        tube(0.2, 0.23, 0.14, [222, 14, 28], { x: base[0], y: 0.43, z: -0.1 }),
        arm(base, elbow, 0.13, YELLOW), arm(elbow, wrist, 0.11, YELLOW), ball(0.15, [222, 14, 28], elbow[0], elbow[1], -0.1), ball(0.12, [222, 14, 28], wrist[0], wrist[1], -0.1),
        tube(0.08, 0.04, 0.18, [214, 14, 86], { x: wrist[0], y: 0.92, z: -0.1, seg: 8 }),
        // il raggio e il pezzo che salda
        tube(0.022, 0.022, 0.4, [350, 100, 64], { x: wrist[0], y: 0.54, z: -0.1, seg: 6, flat: true }),
        block(0.34, 0.1, 0.44, [214, 16, 74], { x: wrist[0], y: 0.43, z: -0.04, b: 0.02 }),
        disc(0.1, [350, 100, 66], 0.535, 10, wrist[0], -0.1), disc(0.045, WHITE, 0.54, 8, wrist[0], -0.1),
      ]);
    }),

    // --- Montagna: i blocchi di ghiaccio con la neve sopra e gli abeti innevati
    ice: () => [0, 1].map(() => join([
      block(1, 0.98, 1, [200, 72, 70], { b: 0.1 }), front((s) => [face([[-0.36, 0.2], [-0.24, 0.2], [0.02, 0.8], [-0.1, 0.8]], [196, 80, 86], s), face([[0.12, 0.12], [0.18, 0.12], [0.38, 0.62], [0.32, 0.62]], [196, 80, 82], s)]),
      block(0.94, 0.14, 0.94, [210, 40, 97], { y: 0.94, b: 0.09 }), ball(0.3, [210, 40, 98], r.range(-0.15, 0.15), 1.04, r.range(-0.15, 0.15), { detail: 1, sy: 0.45 }),
    ])),
    pine: () => [join([
      tube(0.09, 0.12, 0.3, [22, 40, 30], { seg: 6 }),
      [[0.5, 0.5, 0.2], [0.41, 0.46, 0.5], [0.3, 0.44, 0.8]].map(([w, h, y], i) => [
        paint(new THREE.ConeGeometry(w, h, 9).translate(0, y + h / 2, 0), [152, 38, 28 + i * 4]),
        paint(new THREE.ConeGeometry(w * 0.68, h * 0.66, 9).translate(0, y + h * 0.7, 0), [208, 36, 95]),
      ]),
    ])],

    // --- Spazio: i moduli della stazione coi pannelli solari e i cristalli
    module: () => [0, 1, 2].map((kind) => join([
      block(1, 0.98, 1, [220, 12, 72], { b: 0.12, top: [220, 14, 62] }),
      front((s) => [face(rect(0, 0.2, 0.74, 0.5), [222, 18, 42], s), kind === 1 ? face([...Array(12)].map((_, i) => [Math.cos((i / 12) * TAU) * 0.17, 0.45 + Math.sin((i / 12) * TAU) * 0.17]), [186, 92, 66], s, 0.506) : [0.3, 0.52].map((y) => face(rect(0, y, 0.56, 0.07), [186, 92, 62], s, 0.506)), face(rect(0, 0.06, 1, 0.05), [32, 94, 56], s)]),
      kind === 0 && [block(0.78, 0.06, 0.78, [220, 14, 86], { y: 0.97, b: 0.02 }), [-0.19, 0.19].flatMap((x) => [-0.24, 0, 0.24].map((z) => roof(flat(x, z, 0.33, 0.2), [222, 72, 42], 1.036)))],
      kind === 1 && [paint(new THREE.SphereGeometry(0.32, 12, 5, 0, TAU, 0, Math.PI / 2).translate(0, 0.97, 0), [190, 74, 72]), tube(0.36, 0.38, 0.07, [220, 12, 86], { y: 0.96 })],
      kind === 2 && [tube(0.05, 0.07, 0.2, [220, 12, 50], { y: 0.96, seg: 6 }), paint(new THREE.CylinderGeometry(0.32, 0.08, 0.13, 12, 1).rotateX(0.5).translate(0, 1.22, 0.04), [220, 12, 90]), ball(0.06, [4, 86, 60], 0, 1.35, 0.1, { detail: 0 })],
    ])),
    crystals: () => [[186, 88, 60], [288, 72, 62]].map(([h, s, l]) => join([[0, 0, 0.3, 1.42, 0], [0.25, 0.16, 0.2, 0.95, -0.35], [-0.26, 0.1, 0.2, 1.05, 0.35], [0.02, 0.3, 0.17, 0.7, 0.1]].map(([x, z, w, height, tilt]) => [
      new THREE.CylinderGeometry(w * 0.75, w, height * 0.72, 6, 1).translate(0, height * 0.36, 0), new THREE.ConeGeometry(w * 0.75, height * 0.28, 6, 1).translate(0, height * 0.86, 0),
    ].map((g, i) => paint(g, (px, y) => [h, s, i ? 84 : y > height * 0.4 ? l + 8 : l - 14]).rotateZ(tilt).translate(x, 0, z))))),
  };

  // ------------------------------------------------------------------ cespugli

  const shade = ([h, s, l], dl) => [h, s, l + dl];
  // Ciuffo di palle di foglie, più scuro sotto. `top`: il colore in cima (fiori, brina).
  const clump = (color, { top = null, n = 6 } = {}) => [...Array(n)].map((_, i) => {
    const last = i === n - 1;
    const a = (i / (n - 1)) * TAU;
    const d = last ? 0 : 0.29;
    const y = last ? 0.66 : r.range(0.3, 0.48);
    const s = r.range(0.29, 0.38);
    return paint(new THREE.IcosahedronGeometry(s, 1).translate(Math.cos(a) * d, y, Math.sin(a) * d), (x, py) => (top && py > y + s * 0.62 ? top : shade(color, (py - 0.55) * 26)));
  });
  const dots = (n, size, colors, low = 0.5) => [...Array(n)].map((_, i) => {
    const a = (i / n) * TAU + r.range(-0.3, 0.3);
    const d = r.range(0.1, 0.52);
    return paint(new THREE.OctahedronGeometry(size * r.range(0.9, 1.35), 0).rotateY(r.range(0, 1.5)).translate(Math.cos(a) * d, Math.max(low, 0.98 - d * d * 1.5), Math.sin(a) * d), r.pick(colors));
  });
  // Fili dritti (erba, alghe, setole): piramidi a tre lati, piegate. Luce uguale per tutti, così il prato resta uniforme.
  const blades = (color, { n = 30, h = [0.62, 1.05], w = [0.09, 0.15], lean = 0.2, tip = shade(color, 12), y = 0 } = {}) => {
    const pos = [];
    const col = [];
    for (let i = 0; i < n; i++) {
      const [x, z] = [r.range(-0.47, 0.47), r.range(-0.47, 0.47)];
      const [height, width, a] = [r.range(...h), r.range(...w), r.range(0, TAU)];
      const [bx, bz] = [x + r.range(-lean, lean), z + r.range(-lean, lean)];
      const base = [0, 1, 2].map((k) => [x + Math.cos(a + k * 2.094) * width, y, z + Math.sin(a + k * 2.094) * width]);
      const dark = rgb.set(css(shade(color, -15))).toArray();
      const light = rgb.set(css(shade(tip, r.range(-5, 5)))).toArray();
      for (let k = 0; k < 3; k++) {
        pos.push(...base[(k + 1) % 3], ...base[k], bx, y + height, bz);
        col.push(...dark, ...dark, ...light);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    return g;
  };
  // Foglia di palma: una striscia ad arco, piegata a V.
  const frond = (color, a, len, h, y0 = 0) => {
    const pos = [];
    const N = 4;
    const at = (u, k) => {
      const w = Math.sin(Math.min(1, u * 1.2 + 0.12) * Math.PI) * 0.17 * k;
      const d = u * len;
      const y = y0 + Math.sin(u * Math.PI * 0.78) * h - Math.abs(k) * 0.05;
      return [Math.cos(a) * d - Math.sin(a) * w, y, Math.sin(a) * d + Math.cos(a) * w];
    };
    for (let i = 0; i < N; i++) {
      const [u, v] = [i / N, (i + 1) / N];
      for (const k of [-1, 1]) {
        const q = [at(u, 0), at(u, k), at(v, k), at(v, 0)];
        pos.push(...(k > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]).flatMap((j) => q[j]));
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    return paint(g, (x, y, z) => shade(color, -10 + Math.hypot(x, z) * 30));
  };

  const BUSHES = {
    hedge: (c) => [clump(c)],
    grass: (c) => [blades(c)],
    geranium: (c) => [clump(c), dots(12, 0.085, [[354, 80, 52], [340, 78, 62], [2, 84, 58]])],
    // filare: il palo, le foglie e i grappoli
    vine: (c) => [clump(c), tube(0.04, 0.05, 1.1, [28, 40, 34], { seg: 5 }), [...Array(4)].map((_, i) => {
      const a = (i / 4) * TAU + 0.6;
      const [x, z] = [Math.cos(a) * 0.4, Math.sin(a) * 0.4];
      return [[0, 0.78, 0.15], [0.1, 0.66, 0.13], [-0.07, 0.62, 0.13], [0.02, 0.48, 0.1]].map(([dx, y, s]) => paint(new THREE.OctahedronGeometry(s * 1.15, 0).translate(x + dx, y, z), [282, 46, i % 2 ? 36 : 44]));
    })],
    bougainvillea: (c) => [clump([112, 40, 34]), dots(18, 0.13, [c, shade(c, 10), [312, 62, 60]], 0.42)],
    palms: (c) => [[...Array(8)].map((_, i) => frond(shade(c, r.range(-4, 6)), (i / 8) * TAU + r.range(-0.2, 0.2), 0.62, r.range(0.5, 0.9))), blades(c, { n: 9, h: [0.7, 1] }), dots(3, 0.07, [[354, 80, 60], [46, 90, 62]], 0.5)],
    planter: (c) => [block(0.98, 0.2, 0.98, [235, 10, 72], { b: 0.03, top: [24, 36, 24] }), [...Array(9)].map((_, i) => frond(shade(c, r.range(-4, 6)), (i / 9) * TAU, 0.52, r.range(0.5, 0.86), 0.16)), blades(c, { n: 8, h: [0.6, 0.86], y: 0.16 })],
    algae: (c) => [blades(c, { n: 22, h: [0.7, 1.1], w: [0.1, 0.17], lean: 0.32, tip: [c[0] - 14, 70, 48] }), dots(5, 0.08, [[72, 86, 62]], 0.3)],
    // le setole di uno spazzolino gigante, a ciuffi
    bristles: (c) => [block(0.98, 0.1, 0.98, WHITE, { b: 0.04 }), [0, 1, 2, 3].flatMap((i) => [0, 1, 2, 3].map((j) => {
      const h = r.range(0.7, 0.9);
      return tube(0.11, 0.085, h, (x, y) => ((i + j) % 2 ? shade(c, y > h * 0.7 ? 14 : 0) : y > h * 0.7 ? WHITE : [c[0], 44, 76]), { x: (i - 1.5) * 0.245, y: 0.09, z: (j - 1.5) * 0.245, seg: 6 });
    }))],
    // le tende a strisce che proteggono dai laser: tre file appese ai loro binari, che continuano da una casella all'altra
    curtain: (c) => [block(1, 0.04, 1, [222, 14, 42], { b: 0.01 }), [-0.33, 0, 0.33].map((z, row) => [
      block(1, 0.06, 0.07, [214, 14, 88], { y: 0.94, z, b: 0.01 }),
      [...Array(7)].map((_, n) => block(0.15, 0.9 - r.range(0, 0.05), 0.025, shade(c, ((n + row) % 2 ? 7 : -3) + r.range(-3, 3)), { x: (n - 3) / 7, y: 0.05, z: z + r.range(-0.03, 0.03), ry: r.range(-0.3, 0.3), b: 0.005 })),
    ])],
    frosted: (c) => [clump(c, { top: [208, 34, 95] })],
    alien: (c) => [[...Array(6)].map((_, i) => {
      const a = (i / 6) * TAU;
      const d = i % 2 ? 0.36 : 0.18;
      const [x, z, h] = [Math.cos(a) * d, Math.sin(a) * d, r.range(0.5, 0.85)];
      return [tube(0.05, 0.1, h, c, { x, z, seg: 6 }), ball(r.range(0.13, 0.18), i % 2 ? [180, 84, 60] : [320, 78, 64], x, h + 0.06, z, { detail: 1 })];
    }), blades(shade(c, -4), { n: 14, h: [0.4, 0.75], tip: [310, 70, 64] })],
  };

  return {
    paint,
    wall: (shape) => WALLS[shape](),
    bush: (shape, color) => [join(BUSHES[shape](color))],
  };
}
