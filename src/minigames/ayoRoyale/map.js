// Ayo Battle: la mappa, diversa a ogni partita. Solo calcoli (niente three.js), così si prova anche senza
// disegnarla. Una griglia SIZE × SIZE di caselle; x va a destra, z verso il basso dello schermo.
//
// Si parte da una mappa vuota e si buttano dentro dei "pezzi" (muri, cespugli, laghetti, stanze...) in punti a
// caso, ognuno ripetuto con una simmetria: così la mappa sembra disegnata e nessuno parte svantaggiato.
// Quali pezzi e quanti dipende dalla disposizione (LAYOUTS). Tra un ostacolo e l'altro resta sempre almeno
// una casella libera, quindi si arriva dappertutto.

export const SIZE = 48;
export const T = { FLOOR: 0, WALL: 1, WALL2: 2, BUSH: 3, WATER: 4, KEEP: 5 }; // KEEP: mura dei castelli e bordo del campo (Battaglia a Squadre), non si rompono
export const PLAYERS = 10;

// Numeri casuali ripetibili da un seme.
export function makeRng(seed) {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  next.range = (lo, hi) => lo + next() * (hi - lo);
  next.int = (lo, hi) => Math.floor(next.range(lo, hi + 1));
  next.pick = (list) => list[Math.floor(next() * list.length)];
  return next;
}

// Quanti pezzi di ogni tipo provare a mettere (contando una volta sola quelli simmetrici).
export const LAYOUTS = [
  { id: 'labyrinth', name: 'Labirinto', wall: 13, wallBush: 5, corner: 7, bush: 7, pond: 1, room: 1, pillars: 1 },
  { id: 'jungle', name: 'Boscaglia', wall: 4, wallBush: 7, corner: 3, bush: 18, pond: 1, room: 0, pillars: 2 },
  { id: 'lakes', name: 'Laghetti', wall: 4, wallBush: 5, corner: 3, bush: 8, pond: 6, room: 0, pillars: 1 },
  { id: 'ruins', name: 'Rovine', wall: 6, wallBush: 4, corner: 6, bush: 8, pond: 1, room: 3, pillars: 3 },
  { id: 'open', name: 'Campo aperto', wall: 4, wallBush: 4, corner: 3, bush: 8, pond: 1, room: 0, pillars: 3 },
  { id: 'mixed', name: 'Quartiere', wall: 7, wallBush: 6, corner: 5, bush: 9, pond: 2, room: 1, pillars: 2 },
];

const N = SIZE;
const at = (x, z) => z * N + x;
const inside = (x, z) => x >= 0 && z >= 0 && x < N && z < N;
export const isSolid = (t) => t === T.WALL || t === T.WALL2 || t === T.WATER || t === T.KEEP;

const SYMMETRIES = {
  rot4: (x, z) => [[x, z], [N - 1 - z, x], [N - 1 - x, N - 1 - z], [z, N - 1 - x]],
  mirror4: (x, z) => [[x, z], [N - 1 - x, z], [x, N - 1 - z], [N - 1 - x, N - 1 - z]],
  rot2: (x, z) => [[x, z], [N - 1 - x, N - 1 - z]],
};

// I pezzi: elenchi di [dx, dz, tipo].
export const PIECES = {
  wall(r) {
    const len = r.int(3, 7);
    const type = r() < 0.7 ? T.WALL : T.WALL2;
    const thick = r() < 0.25 ? 2 : 1;
    const out = [];
    for (let i = 0; i < len; i++) for (let j = 0; j < thick; j++) out.push([i, j, type]);
    return out;
  },
  wallBush(r) {
    const len = r.int(3, 6);
    const type = r() < 0.7 ? T.WALL : T.WALL2;
    const both = r() < 0.4;
    const out = [];
    for (let i = 0; i < len; i++) {
      out.push([i, 0, type], [i, 1, T.BUSH]);
      if (r() < 0.6) out.push([i, 2, T.BUSH]);
      if (both) out.push([i, -1, T.BUSH]);
    }
    return out;
  },
  corner(r) {
    const a = r.int(2, 5);
    const b = r.int(2, 5);
    const type = r() < 0.7 ? T.WALL : T.WALL2;
    const out = [[0, 0, type]];
    for (let i = 1; i < a; i++) out.push([i, 0, type]);
    for (let j = 1; j < b; j++) out.push([0, j, type]);
    if (r() < 0.6) out.push([1, 1, T.BUSH], [2, 1, T.BUSH], [1, 2, T.BUSH]);
    return out;
  },
  bush(r) {
    const w = r.range(1.2, 3);
    const h = r.range(1.2, 3);
    return blob(r, w, h, T.BUSH);
  },
  pond(r) {
    const w = r.range(1.6, 3.4);
    const h = r.range(1.3, 2.6);
    const out = blob(r, w, h, T.WATER);
    // qualche canna sulla riva
    const side = r() < 0.5 ? 1 : -1;
    for (let i = -1; i <= 1; i++) out.push([i, side * (Math.ceil(h) + 1), T.BUSH]);
    return unique(out);
  },
  room(r) {
    const w = r.int(5, 7);
    const h = r.int(5, 6);
    const doorA = r.int(1, w - 3);
    const doorB = r.int(1, h - 3);
    const out = [];
    for (let i = 0; i < w; i++) {
      if (i !== doorA && i !== doorA + 1) out.push([i, 0, T.WALL], [w - 1 - i, h - 1, T.WALL]);
    }
    for (let j = 1; j < h - 1; j++) {
      if (j !== doorB && j !== doorB + 1) out.push([0, j, T.WALL], [w - 1, h - 1 - j, T.WALL]);
    }
    if (r() < 0.5) out.push([2, 2, T.BUSH], [3, 2, T.BUSH], [2, 3, T.BUSH]);
    return unique(out);
  },
  pillars(r) {
    const type = r() < 0.5 ? T.WALL : T.WALL2;
    const out = [];
    const cols = r.int(2, 3);
    const rows = r.int(1, 2);
    for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) out.push([i * 3, j * 3, type]);
    return out;
  },
};

function blob(r, w, h, type) {
  const out = [];
  for (let z = -4; z <= 4; z++) {
    for (let x = -4; x <= 4; x++) {
      const d = (x / w) ** 2 + (z / h) ** 2;
      if (d <= 1 || (type === T.BUSH && d < 1.5 && r() < 0.4)) out.push([x, z, type]);
    }
  }
  return out;
}

function unique(list) {
  const seen = new Map();
  for (const c of list) if (!seen.has(`${c[0]},${c[1]}`)) seen.set(`${c[0]},${c[1]}`, c);
  return [...seen.values()];
}

// Gira e specchia un pezzo a caso.
function turn(r, piece) {
  const k = r.int(0, 3);
  const flip = r() < 0.5;
  return piece.map(([x, z, t]) => {
    let a = flip ? -x : x;
    let b = z;
    for (let i = 0; i < k; i++) [a, b] = [-b, a];
    return [a, b, t];
  });
}

export function generateMap(seed) {
  const r = makeRng(seed);
  const tiles = new Uint8Array(N * N);
  const layout = r.pick(LAYOUTS);
  const symmetry = r.pick(['rot4', 'rot4', 'mirror4', 'rot2']);
  const images = SYMMETRIES[symmetry];
  const times = symmetry === 'rot2' ? 2 : 1; // con due sole copie servono il doppio dei pezzi

  // Un pezzo con tutte le sue copie; se una non ci sta non se ne mette nessuna.
  const place = (cells) => {
    const done = [];
    const copies = images(0, 0).length;
    for (let c = 0; c < copies; c++) {
      const copy = cells.map(([x, z, t]) => [...images(x, z)[c], t]);
      const fits = copy.every(([x, z, t]) => {
        if (x < 1 || z < 1 || x > N - 2 || z > N - 2 || tiles[at(x, z)] !== T.FLOOR) return false;
        if (!isSolid(t)) return true;
        // intorno agli ostacoli resta una casella libera (così non si chiude nessun passaggio)
        for (let dz = -1; dz <= 1; dz++) {
          for (let dx = -1; dx <= 1; dx++) {
            if (inside(x + dx, z + dz) && isSolid(tiles[at(x + dx, z + dz)])) return false;
          }
        }
        return true;
      });
      if (!fits) {
        for (const k of done) tiles[k] = T.FLOOR;
        return false;
      }
      for (const [x, z, t] of copy) {
        tiles[at(x, z)] = t;
        done.push(at(x, z));
      }
    }
    return true;
  };

  for (const kind of ['room', 'pond', 'wall', 'corner', 'wallBush', 'pillars', 'bush']) {
    let left = Math.round((layout[kind] ?? 0) * times);
    for (let tries = 0; left > 0 && tries < left * 30 + 40; tries++) {
      const px = r.int(1, N - 2);
      const pz = r.int(1, N - 2);
      const cells = turn(r, PIECES[kind](r)).map(([x, z, t]) => [x + px, z + pz, t]);
      if (place(cells)) left -= 1;
    }
  }

  // partenze: in cerchio vicino al bordo, con un po' di spazio libero intorno
  const spawns = [];
  const turnBy = r.range(0, Math.PI * 2);
  for (let i = 0; i < PLAYERS; i++) {
    const a = turnBy + (i / PLAYERS) * Math.PI * 2;
    const x = Math.round(N / 2 - 0.5 + Math.cos(a) * N * 0.41);
    const z = Math.round(N / 2 - 0.5 + Math.sin(a) * N * 0.41);
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) tiles[at(x + dx, z + dz)] = T.FLOOR;
    spawns.push({ x: x + 0.5, z: z + 0.5 });
  }

  fillHoles(tiles, spawns[0]);

  // casse coi Cubi Potenza: una vicino a ogni partenza, le altre in giro (di più verso il centro)
  const crates = [];
  const addCrate = (x, z, gap) => {
    if (x < 2 || z < 2 || x > N - 3 || z > N - 3) return false;
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) if (isSolid(tiles[at(x + dx, z + dz)])) return false;
    if (tiles[at(x, z)] !== T.FLOOR) return false;
    if (spawns.some((s) => Math.hypot(s.x - x - 0.5, s.z - z - 0.5) < 3)) return false;
    if (crates.some((c) => Math.hypot(c.x - x - 0.5, c.z - z - 0.5) < gap)) return false;
    crates.push({ x: x + 0.5, z: z + 0.5 });
    return true;
  };
  for (const s of spawns) {
    for (let tries = 0; tries < 60; tries++) {
      const a = r.range(0, Math.PI * 2);
      const d = r.range(3.2, 6.5);
      if (addCrate(Math.floor(s.x + Math.cos(a) * d), Math.floor(s.z + Math.sin(a) * d), 3)) break;
    }
  }
  for (let tries = 0; crates.length < 22 && tries < 500; tries++) {
    const a = r.range(0, Math.PI * 2);
    const d = r.range(0, N * 0.3);
    addCrate(Math.floor(N / 2 + Math.cos(a) * d), Math.floor(N / 2 + Math.sin(a) * d), 4);
  }

  // dove si chiude la nube alla fine: un punto a caso, libero, non troppo lontano dal centro
  let center = { x: N / 2, z: N / 2 };
  for (let tries = 0; tries < 80; tries++) {
    const x = Math.floor(N / 2 + r.range(-8, 8));
    const z = Math.floor(N / 2 + r.range(-8, 8));
    if (!isSolid(tiles[at(x, z)])) {
      center = { x: x + 0.5, z: z + 0.5 };
      break;
    }
  }
  return { seed, size: N, tiles, spawns, crates, center, layout, symmetry };
}

// Le caselle libere dove non si può arrivare diventano muro (non dovrebbero essercene).
function fillHoles(tiles, start) {
  const seen = new Uint8Array(N * N);
  const queue = [at(Math.floor(start.x), Math.floor(start.z))];
  seen[queue[0]] = 1;
  while (queue.length) {
    const k = queue.pop();
    const x = k % N;
    const z = (k - x) / N;
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      if (!inside(x + dx, z + dz)) continue;
      const j = at(x + dx, z + dz);
      if (seen[j] || isSolid(tiles[j])) continue;
      seen[j] = 1;
      queue.push(j);
    }
  }
  for (let k = 0; k < tiles.length; k++) if (!seen[k] && !isSolid(tiles[k])) tiles[k] = T.WALL;
}
