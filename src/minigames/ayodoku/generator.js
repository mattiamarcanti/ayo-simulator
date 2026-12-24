// Ayodoku: la mappa, diversa a ogni partita. Solo calcoli (niente Phaser), così si prova anche da sola.
//
// Una mappa è una griglia n × n divisa in n zone di colore, con un Ayo per riga, per colonna e per colore,
// e nessun Ayo che ne tocca un altro (nemmeno in obliquo). Le caselle si numerano riga × n + colonna.
// Un errore fa perdere la partita, quindi ogni mappa:
// - ha una soluzione sola (findOther);
// - si risolve con ragionamenti semplici, senza mai tirare a indovinare (solveByLogic).

const MAX_REPAIRS = 60; // ritocchi alle zone prima di ripartire da una mappa nuova
const TOUCH_MAX = 3; // regola 4 di solveByLogic: caselle rimaste a un colore perché il ragionamento si veda a occhio
const MAX_SINGLES = 2; // colori con una casella sola (Ayo è lì di sicuro): di più, la mappa è troppo facile

const pick = (list, rng) => list[Math.floor(rng() * list.length)];

function shuffle(list, rng) {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

// Caselle accanto (sopra, sotto, a lato) di ogni casella.
function sideNeighbours(n) {
  return Array.from({ length: n * n }, (_, c) => {
    const x = c % n;
    const list = [];
    if (c >= n) list.push(c - n);
    if (c < n * (n - 1)) list.push(c + n);
    if (x > 0) list.push(c - 1);
    if (x < n - 1) list.push(c + 1);
    return list;
  });
}

// Dove sono gli Ayo: la colonna di ogni riga. Tra due righe vicine almeno due colonne di distanza.
function placeAyos(n, rng) {
  const cols = [];
  const place = (row) => {
    if (row === n) return true;
    for (const col of shuffle([...Array(n).keys()], rng)) {
      if (cols.includes(col) || (row > 0 && Math.abs(cols[row - 1] - col) < 2)) continue;
      cols.push(col);
      if (place(row + 1)) return true;
      cols.pop();
    }
    return false;
  };
  return place(0) ? cols : null;
}

// Le zone crescono a caso partendo dagli Ayo, ognuna con la sua voglia di allargarsi: così ce ne sono
// di grandi e di piccolissime.
function growRegions(n, cols, near, rng) {
  const regions = new Array(n * n).fill(-1);
  cols.forEach((col, row) => { regions[row * n + col] = row; });
  const weight = cols.map(() => 0.08 + rng() ** 2);
  let left = n * n - n;
  while (left > 0) {
    const edges = [];
    let total = 0;
    for (let c = 0; c < n * n; c++) {
      if (regions[c] >= 0) continue;
      for (const d of near[c]) {
        if (regions[d] < 0) continue;
        total += weight[regions[d]];
        edges.push([c, regions[d], total]);
      }
    }
    const at = rng() * total;
    const [cell, region] = edges.find((e) => e[2] >= at) ?? edges.at(-1);
    regions[cell] = region;
    left--;
  }
  return regions;
}

// Un'altra soluzione oltre a quella voluta (colonna di ogni riga), o null se è l'unica.
function findOther(n, regions, solution) {
  // colori che finiscono in una certa riga: passata quella devono avere già il loro Ayo
  const ending = new Array(n).fill(0);
  for (let r = 0; r < n; r++) ending[Math.floor(regions.lastIndexOf(r) / n)] |= 1 << r;
  const cols = new Array(n);
  const search = (row, usedCols, usedRegions, same) => {
    if (row === n) return !same;
    for (let col = 0; col < n; col++) {
      if (usedCols & (1 << col)) continue;
      if (row > 0 && Math.abs(cols[row - 1] - col) < 2) continue;
      const bit = 1 << regions[row * n + col];
      if (usedRegions & bit || ending[row] & ~(usedRegions | bit)) continue;
      cols[row] = col;
      if (search(row + 1, usedCols | (1 << col), usedRegions | bit, same && solution[row] === col)) return true;
    }
    return false;
  };
  return search(0, 0, 0, true) ? cols : null;
}

// La zona resta tutta attaccata anche senza la casella `cell`?
function connectedWithout(cell, regions, near) {
  const region = regions[cell];
  const total = regions.reduce((sum, r) => sum + (r === region ? 1 : 0), 0) - 1;
  const start = near[cell].find((d) => regions[d] === region);
  if (start === undefined) return false;
  const seen = new Set([cell, start]);
  const queue = [start];
  while (queue.length) {
    for (const d of near[queue.pop()]) {
      if (regions[d] !== region || seen.has(d)) continue;
      seen.add(d);
      queue.push(d);
    }
  }
  return seen.size - 1 === total;
}

// Finché c'è un'altra soluzione, una sua casella passa alla zona accanto: quella soluzione non vale più.
function makeUnique(n, regions, solution, near, rng) {
  for (let i = 0; i < MAX_REPAIRS; i++) {
    const other = findOther(n, regions, solution);
    if (!other) return true;
    const rows = shuffle([...Array(n).keys()].filter((row) => other[row] !== solution[row]), rng);
    const moved = rows.some((row) => {
      const cell = row * n + other[row];
      const targets = near[cell].map((d) => regions[d]).filter((r) => r !== regions[cell]);
      if (!targets.length || !connectedWithout(cell, regions, near)) return false;
      regions[cell] = pick(targets, rng);
      return true;
    });
    if (!moved) return false;
  }
  return false;
}

// Quali caselle esclude un Ayo in ogni casella per la sua posizione (riga, colonna, vicine): una volta sola per n.
const blockedCache = new Map();
function blockedBy(n) {
  if (!blockedCache.has(n)) {
    const cells = [...Array(n * n).keys()];
    blockedCache.set(n, cells.map((a) => cells.map((b) => {
      const dy = Math.abs(Math.floor(a / n) - Math.floor(b / n));
      const dx = Math.abs((a % n) - (b % n));
      return a !== b && (!dx || !dy || (dx < 2 && dy < 2));
    })));
  }
  return blockedCache.get(n);
}

// Risolve la mappa solo coi ragionamenti facili da vedere per una persona. true se ci arriva in fondo:
// 1. in una riga, colonna o colore è rimasta una casella sola: lì c'è Ayo;
// 2. un colore sta tutto in una riga (o colonna): nel resto di quella riga ci sono X;
// 3. una riga (o colonna) è rimasta tutta di un colore: le altre caselle di quel colore sono X;
// 4. a un colore restano poche caselle (TOUCH_MAX) e un Ayo qui le escluderebbe tutte: qui c'è una X.
// Niente ragionamenti su due o più colori insieme ("rosso e rosa occupano queste due colonne"): sono giusti,
// ma chi gioca non li vede e gli sembra di dover indovinare (richiesta dell'autore).
export function solveByLogic(n, regions) {
  const size = n * n;
  const open = new Array(size).fill(true);
  const rowOf = (c) => Math.floor(c / n);
  const colOf = (c) => c % n;
  const regionOf = (c) => regions[c];
  const kinds = [rowOf, colOf, regionOf];
  const units = kinds.flatMap((of) => Array.from({ length: n }, (_, i) => [...Array(size).keys()].filter((c) => of(c) === i)));
  const blocked = blockedBy(n);
  const conflict = (a, b) => blocked[a][b] || (a !== b && regions[a] === regions[b]);

  const close = (c) => {
    if (!open[c]) return false;
    open[c] = false;
    return true;
  };

  // regole 2 e 3: se le caselle rimaste di un `a` stanno tutte in un solo `b`, gli altri `a` escono da quel `b`
  const lock = (a, b) => {
    let changed = false;
    for (let i = 0; i < n; i++) {
      const places = new Set();
      for (let c = 0; c < size; c++) if (open[c] && a(c) === i) places.add(b(c));
      if (places.size !== 1) continue;
      const [place] = places;
      for (let c = 0; c < size; c++) if (open[c] && b(c) === place && a(c) !== i) changed = close(c) || changed;
    }
    return changed;
  };

  for (;;) {
    const left = units.map((unit) => unit.filter((c) => open[c]));
    if (left.some((cells) => !cells.length)) return false;
    if (left.every((cells) => cells.length === 1)) return true;
    let changed = false;
    for (const cells of left) {
      if (cells.length === 1) for (let d = 0; d < size; d++) if (conflict(cells[0], d)) changed = close(d) || changed;
    }
    if (changed) continue;
    if (lock(regionOf, rowOf) || lock(regionOf, colOf) || lock(rowOf, regionOf) || lock(colOf, regionOf)) continue;
    const small = left.slice(n * 2).filter((cells) => cells.length <= TOUCH_MAX);
    for (let c = 0; c < size; c++) {
      if (open[c] && small.some((cells) => cells.every((d) => conflict(c, d)))) changed = close(c) || changed;
    }
    if (!changed) return false;
  }
}

// Una mappa nuova: { size, regions (il colore di ogni casella, 0..n-1), ayos (le caselle con Ayo) }.
export function generatePuzzle(n, rng = Math.random) {
  const near = sideNeighbours(n);
  for (;;) {
    const solution = placeAyos(n, rng);
    const regions = growRegions(n, solution, near, rng);
    if (!makeUnique(n, regions, solution, near, rng)) continue;
    const singles = solution.filter((_, r) => regions.indexOf(r) === regions.lastIndexOf(r)).length;
    if (singles > MAX_SINGLES || !solveByLogic(n, regions)) continue;
    // i colori non seguono l'ordine delle righe
    const colors = shuffle([...Array(n).keys()], rng);
    return { size: n, regions: regions.map((r) => colors[r]), ayos: solution.map((col, row) => row * n + col) };
  }
}
