// Ayodoku, modalità "Ayo doppio": la mappa. Come generator.js, ma ogni riga, ogni colonna e ogni colore
// ha due Ayo. Restano le stesse promesse: una soluzione sola, e ci si arriva con ragionamenti che si
// vedono a occhio (solveDouble), guardando una riga, una colonna o un colore alla volta.
import { connectedWithout, growRegions, pick, shuffle, sideNeighbours } from './generator.js';

const PER = 2; // Ayo per riga, colonna e colore
const MAX_REPAIRS = 60; // ritocchi alle zone prima di ripartire da una mappa nuova
const MAX_STEPS = 4000; // passi al massimo per cercare un'altra soluzione (findOther)
const LOOK_MAX = 6; // regola 4 di solveDouble: caselle rimaste perché il ragionamento si veda a occhio
const PAIR_MAX = 5; // passi al massimo tra i due Ayo di un colore

// Le caselle di ogni riga, colonna e (con regions) colore: units[0..n-1] righe, poi colonne, poi colori.
const unitsOf = (n, regions) => {
  const units = Array.from({ length: n * 3 }, () => []);
  regions.forEach((region, c) => {
    units[Math.floor(c / n)].push(c);
    units[n + (c % n)].push(c);
    units[n * 2 + region].push(c);
  });
  return units;
};

// Dove sono gli Ayo: le due colonne di ogni riga.
function placePairs(n, rng) {
  const used = new Array(n).fill(0);
  const rows = [];
  const pairs = [];
  for (let a = 0; a < n; a++) for (let b = a + 2; b < n; b++) pairs.push([a, b]);
  let steps = 0;
  const place = (row) => {
    if (row === n) return true;
    if (++steps > 2000) return false;
    // una colonna deve ancora poter arrivare a due: al massimo un Ayo per riga rimasta, mai in righe vicine
    if (used.some((u) => PER - u > Math.ceil((n - row) / 2))) return false;
    for (const [a, b] of shuffle(pairs.slice(), rng)) {
      if (used[a] === PER || used[b] === PER) continue;
      if (row > 0 && rows[row - 1].some((c) => Math.abs(c - a) < 2 || Math.abs(c - b) < 2)) continue;
      used[a]++;
      used[b]++;
      rows.push([a, b]);
      if (place(row + 1)) return true;
      rows.pop();
      used[a]--;
      used[b]--;
    }
    return false;
  };
  return place(0) ? rows.flatMap(([a, b], row) => [row * n + a, row * n + b]) : null;
}

// Mette in coppia gli Ayo vicini e unisce ogni coppia con una striscia di caselle dello stesso colore.
function pairRegions(n, ayos, near, rng) {
  const regions = new Array(n * n).fill(-1);
  const alone = new Set(ayos);
  for (let region = 0; region < n; region++) {
    // il più vicino a un Ayo a caso, passando solo da caselle libere
    const from = pick([...alone], rng);
    alone.delete(from);
    const back = new Map([[from, null]]);
    let edge = [from];
    let to = null;
    for (let step = 0; step < PAIR_MAX && to === null && edge.length; step++) {
      const next = [];
      for (const c of shuffle(edge, rng)) {
        for (const d of shuffle(near[c].slice(), rng)) {
          if (back.has(d) || regions[d] >= 0) continue;
          back.set(d, c);
          if (alone.has(d)) to = d;
          else next.push(d);
          if (to !== null) break;
        }
        if (to !== null) break;
      }
      edge = next;
    }
    if (to === null) return null;
    alone.delete(to);
    for (let c = to; c !== null; c = back.get(c)) regions[c] = region;
  }
  return regions;
}

// Un'altra soluzione oltre a quella voluta (le sue caselle), o null se non ce n'è. Dopo MAX_STEPS passi
// smette di cercare e dice null lo stesso: che la soluzione sia una sola lo dimostra comunque solveDouble.
function findOther(n, regions, ayos) {
  const wanted = new Set(ayos);
  const cols = new Array(n).fill(0);
  const kinds = new Array(n).fill(0);
  const last = Array.from({ length: n }, (_, r) => Math.floor(regions.lastIndexOf(r) / n));
  const cells = [];
  let steps = 0;
  const search = (row, before) => {
    if (++steps > MAX_STEPS) return false;
    if (row === n) return cells.some((c) => !wanted.has(c));
    for (let a = 0; a < n - 2; a++) {
      if (cols[a] === PER || (before && before.some((c) => Math.abs(c - a) < 2))) continue;
      const ra = regions[row * n + a];
      if (kinds[ra] === PER) continue;
      cols[a]++;
      kinds[ra]++;
      for (let b = a + 2; b < n; b++) {
        if (cols[b] === PER || (before && before.some((c) => Math.abs(c - b) < 2))) continue;
        const rb = regions[row * n + b];
        if (kinds[rb] === PER) continue;
        cols[b]++;
        kinds[rb]++;
        cells.push(row * n + a, row * n + b);
        // i colori che finiscono in questa riga devono essere a posto, e le colonne devono potercela fare
        const ok = last.every((l, r) => l !== row || kinds[r] === PER)
          && cols.every((u) => PER - u <= Math.ceil((n - row - 1) / 2));
        if (ok && search(row + 1, [a, b])) return true;
        cells.length -= 2;
        cols[b]--;
        kinds[rb]--;
      }
      cols[a]--;
      kinds[ra]--;
    }
    return false;
  };
  return search(0, null) ? cells : null;
}

// Finché c'è un'altra soluzione, una sua casella passa alla zona accanto: quella soluzione non vale più.
function makeUnique(n, regions, ayos, near, rng) {
  for (let i = 0; i < MAX_REPAIRS; i++) {
    const other = findOther(n, regions, ayos);
    if (!other) return true;
    const moved = shuffle(other.filter((c) => !ayos.includes(c)), rng).some((cell) => {
      const targets = near[cell].map((d) => regions[d]).filter((r) => r !== regions[cell]);
      if (!targets.length || !connectedWithout(cell, regions, near)) return false;
      regions[cell] = pick(targets, rng);
      return true;
    });
    if (!moved) return false;
  }
  return false;
}

// Risolve la mappa solo coi ragionamenti facili da vedere per una persona. true se ci arriva in fondo:
// 1. una riga, colonna o colore ha già i suoi due Ayo: il resto è X (come le caselle attorno a un Ayo);
// 2. restano tante caselle quanti Ayo mancano: sono tutti lì;
// 3. le caselle rimaste a un colore stanno tutte in una riga (o colonna) a cui mancano altrettanti Ayo:
//    nel resto di quella riga ci sono X. E al contrario, da una riga (o colonna) a un colore;
// 4. a una riga, colonna o colore restano poche caselle (LOOK_MAX): si provano i modi di metterci gli Ayo
//    che mancano. Una casella che c'è in tutti ha Ayo, una che tocca un Ayo in tutti ha una X.
export function solveDouble(n, regions) {
  const size = n * n;
  const state = new Array(size).fill(0); // 0 libera, 1 X, 2 Ayo
  const units = unitsOf(n, regions);
  const unitsAt = (c) => [Math.floor(c / n), n + (c % n), n * 2 + regions[c]];
  const touch = (a, b) => a !== b && Math.abs(Math.floor(a / n) - Math.floor(b / n)) < 2 && Math.abs((a % n) - (b % n)) < 2;
  const around = Array.from({ length: size }, (_, a) => Array.from({ length: size }, (__, b) => b).filter((b) => touch(a, b)));
  const need = new Array(n * 3).fill(PER);
  let changed;

  const close = (c) => {
    if (state[c]) return;
    state[c] = 1;
    changed = true;
  };
  const place = (c) => {
    state[c] = 2;
    changed = true;
    for (const u of unitsAt(c)) need[u]--;
    around[c].forEach(close);
    for (const u of unitsAt(c)) if (need[u] === 0) units[u].forEach(close);
  };
  const open = (u) => units[u].filter((c) => !state[c]);

  for (;;) {
    changed = false;
    if (need.every((k) => k === 0)) return true;
    // regola 2 (la 1 la fa place)
    for (let u = 0; u < n * 3; u++) {
      if (!need[u]) continue;
      const cells = open(u);
      if (cells.length < need[u]) return false;
      if (cells.length > need[u]) continue;
      for (const c of cells) if (!state[c]) place(c);
    }
    if (changed) continue;
    // regola 3
    for (let u = 0; u < n * 3 && !changed; u++) {
      if (!need[u]) continue;
      const cells = open(u);
      for (const v of unitsAt(cells[0])) {
        // righe e colonne si incrociano in una casella sola: conta solo tra un colore e una linea
        if (v === u || need[v] !== need[u] || !cells.every((c) => unitsAt(c).includes(v))) continue;
        for (const c of open(v)) if (!cells.includes(c)) close(c);
      }
    }
    if (changed) continue;
    // regola 4
    for (let u = 0; u < n * 3 && !changed; u++) {
      const cells = need[u] ? open(u) : [];
      if (!cells.length || cells.length > LOOK_MAX) continue;
      const ways = need[u] === 1 ? cells.map((c) => [c])
        : cells.flatMap((a, i) => cells.slice(i + 1).filter((b) => !touch(a, b)
          && unitsAt(a).every((v) => v === u || need[v] > 1 || !unitsAt(b).includes(v))).map((b) => [a, b]));
      if (!ways.length) return false;
      const sure = cells.filter((c) => ways.every((way) => way.includes(c)));
      for (const c of sure) if (!state[c]) place(c);
      if (changed) break;
      for (let c = 0; c < size; c++) if (!state[c] && ways.every((way) => way.some((a) => touch(a, c)))) close(c);
      for (const c of cells) if (!ways.some((way) => way.includes(c))) close(c);
    }
    if (!changed) return false;
  }
}

// Un tentativo di mappa, come tryPuzzle in generator.js.
export function tryDouble(n, rng = Math.random) {
  const near = sideNeighbours(n);
  const ayos = placePairs(n, rng);
  const pairs = ayos && pairRegions(n, ayos, near, rng);
  if (!pairs) return null;
  const regions = growRegions(n, pairs, near, rng);
  if (!makeUnique(n, regions, ayos, near, rng) || !solveDouble(n, regions)) return null;
  const colors = shuffle([...Array(n).keys()], rng);
  return { size: n, per: PER, regions: regions.map((r) => colors[r]), ayos };
}
