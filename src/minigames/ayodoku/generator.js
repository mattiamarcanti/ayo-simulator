// Ayodoku: la mappa delle modalità normale e grande, diversa a ogni partita (Ayo doppio: double.js). Solo calcoli (niente Phaser), così si prova anche da sola.
//
// Una mappa è una griglia n × n divisa in n zone di colore, con un Ayo per riga, per colonna e per colore,
// e nessun Ayo che ne tocca un altro (nemmeno in obliquo). Le caselle si numerano riga × n + colonna.
// Un errore fa perdere la partita, quindi ogni mappa:
// - ha una soluzione sola (findOther);
// - si risolve con ragionamenti semplici, senza mai tirare a indovinare (solveByLogic).

const MAX_REPAIRS = 60; // ritocchi alle zone prima di ripartire da una mappa nuova
const MAX_STEPS = 4000; // passi al massimo per cercare un'altra soluzione (findOther)
const TOUCH_MAX = 3; // regola 4 di solveByLogic: caselle rimaste a un colore perché il ragionamento si veda a occhio
const MAX_POLISH = 300; // ritocchi alle zone per farla risolvere coi ragionamenti facili (makeLogical)
const MAX_SINGLES = 2; // colori con una casella sola (Ayo è lì di sicuro): di più, la mappa è troppo facile

export const pick = (list, rng) => list[Math.floor(rng() * list.length)];

export function shuffle(list, rng) {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

// Caselle accanto (sopra, sotto, a lato) di ogni casella.
export function sideNeighbours(n) {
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

// Le zone crescono a caso partendo dalle caselle già assegnate in `regions` (-1 = libera), ognuna con la sua
// voglia di allargarsi: così ce ne sono di grandi e di piccolissime (con `contrast` più alto, di piccole ce ne sono di più).
export function growRegions(n, regions, near, rng, contrast = 2) {
  const weight = Array.from({ length: n }, () => 0.08 + rng() ** contrast);
  let left = regions.filter((r) => r < 0).length;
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

// Un'altra soluzione oltre a quella voluta (colonna di ogni riga), o null se non ce n'è. Dopo MAX_STEPS passi
// smette di cercare e dice null lo stesso: che la soluzione sia una sola lo dimostra comunque solveByLogic.
function findOther(n, regions, solution) {
  // colori che finiscono in una certa riga: passata quella devono avere già il loro Ayo
  const ending = new Array(n).fill(0);
  for (let r = 0; r < n; r++) ending[Math.floor(regions.lastIndexOf(r) / n)] |= 1 << r;
  const cols = new Array(n);
  let steps = 0;
  const search = (row, usedCols, usedRegions, same) => {
    if (++steps > MAX_STEPS) return false;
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
export function connectedWithout(cell, regions, near) {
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

// Quali caselle esclude un Ayo in ogni casella per la sua posizione (riga, colonna, vicine): per ogni casella n
// numeri, uno per riga, coi bit delle colonne escluse. Si calcola una volta sola per n.
const blockedCache = new Map();
function blockedBy(n) {
  if (!blockedCache.has(n)) {
    const all = 2 ** n - 1;
    blockedCache.set(n, Array.from({ length: n * n }, (_, c) => {
      const row = Math.floor(c / n);
      const bit = 1 << (c % n);
      return Array.from({ length: n }, (__, r) => {
        if (r === row) return all & ~bit;
        return (Math.abs(r - row) < 2 ? bit | (bit << 1) | (bit >> 1) : bit) & all;
      });
    }));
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
export const solveByLogic = (n, regions) => reason(n, regions).length === n;

// Le caselle ancora aperte quando i ragionamenti facili non bastano più: se sono n la mappa è risolta (una per Ayo),
// nessuna se la mappa è impossibile. Si chiama migliaia di volte: le caselle sono bit, un numero per riga.
function reason(n, regions) {
  const blocked = blockedBy(n);
  const open = new Array(n).fill(2 ** n - 1);
  // zone[g * n + r]: le caselle del colore g nella riga r
  const zone = new Array(n * n).fill(0);
  regions.forEach((g, c) => { zone[g * n + Math.floor(c / n)] |= 1 << (c % n); });
  let changed;
  // lascia aperte nella riga r solo le caselle di `mask`
  const keep = (r, mask) => {
    const next = open[r] & mask;
    if (next === open[r]) return;
    open[r] = next;
    changed = true;
  };
  const place = (r, bit) => {
    const col = 31 - Math.clz32(bit);
    const g = regions[r * n + col];
    const out = blocked[r * n + col];
    for (let y = 0; y < n; y++) keep(y, y === r ? bit : ~(out[y] | zone[g * n + y]));
  };
  const single = (mask) => (mask & (mask - 1)) === 0;

  do {
    changed = false;
    // righe
    for (let r = 0; r < n; r++) {
      const mask = open[r];
      if (!mask) return [];
      if (single(mask)) place(r, mask);
      const g = regions[r * n + 31 - Math.clz32(mask)];
      if (!(mask & ~zone[g * n + r])) for (let y = 0; y < n; y++) if (y !== r) keep(y, ~zone[g * n + y]);
    }
    // colonne
    for (let col = 0; col < n; col++) {
      const bit = 1 << col;
      let count = 0;
      let row = 0;
      let g = -1; // il colore di tutta la colonna, -2 se sono diversi
      for (let r = 0; r < n; r++) {
        if (!(open[r] & bit)) continue;
        count++;
        row = r;
        const here = regions[r * n + col];
        g = g === -1 || g === here ? here : -2;
      }
      if (!count) return [];
      if (count === 1) place(row, bit);
      if (g >= 0) for (let y = 0; y < n; y++) keep(y, ~zone[g * n + y] | bit);
    }
    // colori
    for (let g = 0; g < n; g++) {
      const cells = [];
      let cols = 0;
      let rows = 0;
      let row = 0;
      for (let r = 0; r < n; r++) {
        const mask = open[r] & zone[g * n + r];
        if (!mask) continue;
        cols |= mask;
        rows++;
        row = r;
        for (let m = mask; m && cells.length <= TOUCH_MAX; m &= m - 1) cells.push(r * n + 31 - Math.clz32(m & -m));
      }
      if (!rows) return [];
      if (rows === 1 && single(cols)) place(row, cols);
      if (rows === 1) keep(row, zone[g * n + row]);
      if (single(cols)) for (let y = 0; y < n; y++) keep(y, ~cols | zone[g * n + y]);
      if (cells.length > TOUCH_MAX) continue;
      for (let y = 0; y < n; y++) keep(y, ~cells.reduce((mask, c) => mask & blocked[c][y], -1));
    }
  } while (changed);
  const cells = [];
  for (let c = 0; c < n * n; c++) if (open[Math.floor(c / n)] & (1 << (c % n))) cells.push(c);
  return cells;
}

// Dove i ragionamenti facili si fermano, una casella ancora aperta passa a una zona accanto: si tiene il ritocco
// se le caselle aperte non aumentano. Gli Ayo non si toccano, quindi la soluzione resta quella voluta, e alla
// fine è la sola perché ci si arriva ragionando. Si scelgono più spesso i colori piccoli, che fanno partire i ragionamenti. Sulle griglie grandi ricominciare da capo sarebbe lentissimo.
function makeLogical(n, regions, solution, near, rng, maxCells) {
  const sizes = new Array(n).fill(0);
  regions.forEach((r) => { sizes[r]++; });
  let open = reason(n, regions);
  for (let i = 0; i < MAX_POLISH && open.length > n; i++) {
    const free = open.filter((c) => solution[Math.floor(c / n)] !== c % n);
    if (!free.length) return false;
    const [cell] = [pick(free, rng), pick(free, rng), pick(free, rng)].sort((a, b) => sizes[regions[a]] - sizes[regions[b]]);
    const from = regions[cell];
    const targets = near[cell].map((d) => regions[d]).filter((r) => r !== from && sizes[r] < maxCells);
    if (!targets.length || sizes[from] < 3 || !connectedWithout(cell, regions, near)) continue;
    const to = pick(targets, rng);
    regions[cell] = to;
    const after = reason(n, regions);
    if (after.length > open.length) {
      regions[cell] = from;
      continue;
    }
    open = after;
    sizes[from]--;
    sizes[to]++;
  }
  return open.length === n;
}

// Un tentativo di mappa: { size, per (Ayo per riga, colonna e colore), regions (il colore di ogni casella, 0..n-1),
// ayos (le caselle con Ayo) }, o null se non è venuta bene. maxShare: la parte di griglia che un colore può
// prendersi al massimo (1 = nessun limite). polish: per le griglie grandi, ritocca la mappa coi ragionamenti
// (makeLogical) invece di cercarne le altre soluzioni. Un tentativo dura pochi millisecondi: chi chiama
// riprova finché ne esce una, senza bloccare lo schermo (AyodokuScene).
export function tryPuzzle(n, { maxShare = 1, polish = false, rng = Math.random } = {}) {
  const near = sideNeighbours(n);
  const solution = placeAyos(n, rng);
  const seeds = new Array(n * n).fill(-1);
  solution.forEach((col, row) => { seeds[row * n + col] = row; });
  const regions = growRegions(n, seeds, near, rng, polish ? 3 : 2);
  if (maxShare < 1 && seeds.some((_, r) => regions.filter((k) => k === r).length > maxShare * n * n)) return null;
  if (polish ? !makeLogical(n, regions, solution, near, rng, maxShare * n * n) : !makeUnique(n, regions, solution, near, rng)) return null;
  const singles = solution.filter((_, r) => regions.indexOf(r) === regions.lastIndexOf(r)).length;
  if (singles > MAX_SINGLES || !solveByLogic(n, regions)) return null;
  // i colori non seguono l'ordine delle righe
  const colors = shuffle([...Array(n).keys()], rng);
  return { size: n, per: 1, regions: regions.map((r) => colors[r]), ayos: solution.map((col, row) => row * n + col) };
}
