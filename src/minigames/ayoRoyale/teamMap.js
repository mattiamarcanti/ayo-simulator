// Ayo Battle, Battaglia a Squadre: la mappa. Un campo lungo, dal castello di Ayo (in basso) a quello degli avversari
// (in alto). Solo calcoli, come map.js: gli stessi pezzi, ma su una griglia più grande (N × N).
//
// La metà di ogni squadra, dal centro verso il suo castello: due torri, una barriera, due torri, una barriera, due
// torri, le mura del castello col cancello, e dentro la piazza coi cannoni e il Palazzo da distruggere. Tutto è
// ripetuto girando la mappa di mezzo giro, quindi le due squadre hanno lo stesso campo.
// Tra due torri ci sono almeno 10 caselle e, a metà campo, 16 tra una squadra e l'altra (richiesta dell'autore: prima
// erano 6 e 10 e i cerchi delle torri si coprivano a vicenda, non si capiva più chi stava sparando).
// Le misure qui sotto sono quelle della metà in alto (squadra 1); `flip` le porta in basso (squadra 0, Ayo).
import { LAYOUTS, PIECES, T, isSolid, makeRng } from './map.js';

export const N = 76; // caselle per lato: più della mappa normale, così le torri stanno larghe
const at = (x, z) => z * N + x;

export const TEAM_SIZE = 5;
const MID = N / 2;
export const FIELD = { x0: MID - 18, x1: MID + 18 }; // colonne in cui si gioca
export const CASTLE = { x0: MID - 10, x1: MID + 10, wall: 8 }; // la piazza: colonne x0..x1-1, righe 1..wall-1
const GATE = { x0: MID - 3, x1: MID + 3 }; // colonne del cancello nelle mura
const BARRIERS = [27, 19]; // righe delle barriere dietro alla prima e alla seconda coppia di torri

// kind: tower (line 0 = la più avanzata), cannon, core (il Palazzo). x, z: centro; w, h: caselle occupate.
const BUILDINGS = [
  { kind: 'tower', line: 0, side: 0, x: MID - 13, z: 30 }, { kind: 'tower', line: 0, side: 1, x: MID + 13, z: 30 },
  { kind: 'tower', line: 1, side: 0, x: MID - 7, z: 22 }, { kind: 'tower', line: 1, side: 1, x: MID + 7, z: 22 },
  { kind: 'tower', line: 2, side: 0, x: MID - 13, z: 14 }, { kind: 'tower', line: 2, side: 1, x: MID + 13, z: 14 },
  { kind: 'cannon', line: 3, side: 0, x: MID - 7, z: 6 }, { kind: 'cannon', line: 3, side: 1, x: MID + 7, z: 6 },
  { kind: 'core', line: 3, side: 0, x: MID, z: 2.5, w: 4, h: 3 },
];
const GARAGE = { x: MID + 5, z: 4 }; // la piattaforma dei veicoli
const WAIT = [[-4.5, 4.5], [-3, 5.5], [-1.5, 6.2], [1.5, 6.2], [3, 5.5]].map(([x, z]) => [MID + x, z]); // dove aspetta chi è stato eliminato

const flip = (o) => ({ ...o, x: N - o.x, z: N - o.z });

export function generateTeamMap(seed) {
  const r = makeRng(seed);
  const layout = r.pick(LAYOUTS);
  const tiles = new Array(N * N).fill(T.WATER); // fuori dal campo: acqua
  const put = (x, z, t) => { tiles[at(x, z)] = tiles[at(N - 1 - x, N - 1 - z)] = t; };

  for (let z = 0; z < N / 2; z++) {
    const [a, b] = z <= CASTLE.wall ? [CASTLE.x0, CASTLE.x1] : [FIELD.x0, FIELD.x1];
    for (let x = a - 1; x <= b; x++) put(x, z, x === a - 1 || x === b || z === 0 ? T.KEEP : T.FLOOR);
  }
  for (let x = FIELD.x0 - 1; x <= FIELD.x1; x++) if (x < GATE.x0 || x >= GATE.x1) put(x, CASTLE.wall, T.KEEP);

  const buildings = [1, 0].flatMap((team) => BUILDINGS.map((b) => ({ w: 2, h: 2, ...(team ? b : flip(b)), team })));

  // Barriere: ogni metà si apre quando cade la torre che ha davanti; il cancello quando sono cadute tutte e sei.
  const barriers = [1, 0].flatMap((team) => {
    const rows = BARRIERS.flatMap((z, line) => [0, 1].map((side) => ({
      line, side, z, x0: side ? N / 2 : FIELD.x0, x1: side ? FIELD.x1 : N / 2,
    })));
    rows.push({ line: 2, gate: true, z: CASTLE.wall, x0: GATE.x0, x1: GATE.x1 });
    // z: la riga di caselle; girando la mappa la colonna x diventa N - 1 - x
    return rows.map((b) => (team ? { ...b, team } : { ...b, team, z: N - 1 - b.z, x0: N - b.x1, x1: N - b.x0 }));
  });

  // Dove non vanno messi ostacoli: attorno alle torri, alle barriere e al cancello.
  const keep = new Set();
  for (const b of buildings) {
    for (let z = Math.floor(b.z - 3); z < b.z + 3; z++) for (let x = Math.floor(b.x - 3); x < b.x + 3; x++) keep.add(at(x, z));
  }
  for (const b of barriers) for (let x = b.x0; x < b.x1; x++) for (let d = -1; d <= 1; d++) keep.add(at(x, b.z + d));

  const place = (cells) => {
    const all = cells.flatMap(([x, z, t]) => [[x, z, t], [N - 1 - x, N - 1 - z, t]]);
    const done = [];
    const fits = all.every(([x, z, t]) => {
      const solid = isSolid(t);
      if (x < FIELD.x0 || x >= FIELD.x1 || z <= CASTLE.wall || z >= N - 1 - CASTLE.wall || tiles[at(x, z)] !== T.FLOOR) return false;
      if (!solid) return !barriers.some((b) => b.z === z && x >= b.x0 && x < b.x1);
      if (keep.has(at(x, z))) return false;
      for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) if (isSolid(tiles[at(x + dx, z + dz)])) return false;
      return true;
    });
    if (!fits) return false;
    for (const [x, z, t] of all) {
      tiles[at(x, z)] = t;
      done.push(at(x, z));
    }
    return true;
  };
  for (const kind of ['pond', 'wall', 'corner', 'wallBush', 'pillars', 'bush']) {
    let left = Math.round((layout[kind] ?? 0) * 0.95 + 0.3);
    for (let tries = 0; left > 0 && tries < 160; tries++) {
      const px = r.int(FIELD.x0, FIELD.x1 - 1);
      const pz = r.int(CASTLE.wall + 1, N / 2);
      const turned = PIECES[kind](r).map(([x, z, t]) => (tries % 2 ? [z, x, t] : [x, z, t]));
      if (place(turned.map(([x, z, t]) => [x + px, z + pz, t]))) left -= 1;
    }
  }

  // Casse: sette per parte, nelle stesse posizioni girate.
  const crates = [];
  for (let tries = 0; crates.length < 14 && tries < 600; tries++) {
    const x = r.int(FIELD.x0 + 1, FIELD.x1 - 2);
    const z = r.int(CASTLE.wall + 2, N / 2 - 1);
    if (tiles[at(x, z)] !== T.FLOOR || keep.has(at(x, z)) || crates.some((c) => Math.hypot(c.x - x - 0.5, c.z - z - 0.5) < 5)) continue;
    let free = true;
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) if (isSolid(tiles[at(x + dx, z + dz)])) free = false;
    if (free) crates.push({ x: x + 0.5, z: z + 0.5 }, { x: N - x - 0.5, z: N - z - 0.5 });
  }

  const both = (o) => [flip(o), o]; // [squadra 0, squadra 1]
  const waits = both({ x: 0, z: 0 }).map((_, team) => WAIT.map(([x, z]) => (team ? { x, z } : { x, z: N - z })));
  return {
    seed, size: N, tiles, layout, buildings, barriers, crates, waits,
    garages: both(GARAGE),
    spawns: waits.flat(),
    center: { x: N / 2, z: N / 2 },
  };
}
