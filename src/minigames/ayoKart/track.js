// Le piste di Ayo Kart (CIRCUITS), scelte nella schermata iniziale:
// - "Circuito di Ayolandia" (kart): un giro di circa un chilometro tra la spiaggia, il paese bianco sulla
//   collina, un tornante, il trampolino col deltaplano sopra il lago e la discesa verso il mare;
// - "Circuito di Ayolandia Beach" (moto d'acqua): un percorso nell'acqua di una laguna tropicale,
//   segnato dalle boe, attorno all'isola del villaggio, sotto l'arco di roccia e il pontile;
// - "Circuito di Ayoplanet" (navicelle spaziali): una pista arcobaleno sospesa nello spazio, tra pianeti,
//   asteroidi e una stazione spaziale; in alcuni tratti non ci sono barriere e chi esce dal bordo cade nel
//   vuoto (e viene riportato in pista), poi c'è un salto sopra il vuoto e la pista passa sopra se stessa.
//
// Una pista è una curva chiusa (Catmull-Rom) che passa per i punti di `points`: [x, z, altezza], in metri.
// La curva viene campionata ogni metro circa (samples): per ogni campione si sa dove sta il centro della
// strada, la direzione (tangent) e la destra (right). Tutto il gioco ragiona su questi campioni:
// - query(pos) dice su che campione si trova un punto, quanto è spostato di lato (lateral) e l'altezza
//   della strada lì (per i kart, gli oggetti lanciati, l'IA);
// - la distanza percorsa (indice del campione × spacing) serve per i giri e la classifica.
//
// Il segmento tra il punto i e il punto i + 1 può avere un tipo (`segments`): 'ramp' (trampolino) e
// 'gap' (niente strada: si vola col deltaplano sopra il lago). `features` mette sulla pista cubi degli
// oggetti, pannelli turbo, monete e trampolini piccoli (`kickers`), indicando segmento e punto (0-1). Sull'acqua (`water`) la pista è tutta all'altezza 0 (il livello del mare): al posto dei
// cordoli ci sono le boe, al posto dell'erba l'acqua bassa (rallenta), al posto dei muretti le file di
// galleggianti.
import { getThree } from '../ayoVolley/three.js';

export const CIRCUITS = {
  ayolandia: {
    id: 'ayolandia',
    name: 'Circuito di Ayolandia',
    vehicle: 'kart',
    laps: 3,
    halfWidth: 9, // metà larghezza della strada
    curb: 1.3, // cordoli bianchi e rossi ai bordi
    offroad: 5.5, // erba (o sabbia) tra il cordolo e il muro: rallenta
    wall: 1.1, // altezza del muretto
    // [x, z, altezza]; il primo punto è la linea del traguardo
    points: [
      [-60, 40, 0.6], [20, 40, 0.6], [95, 40, 0.6], [148, 30, 0.9], [178, 0, 1.6], [190, -42, 3.2],
      [180, -85, 5.2], [158, -112, 7.2], [170, -148, 9.6], [160, -185, 11.5], [125, -205, 12],
      [88, -196, 12], [68, -170, 12], [36, -158, 12.4], [6, -158, 15.2], [-74, -158, 6.4],
      [-114, -150, 4.6], [-148, -122, 3.2], [-165, -78, 2.2], [-160, -28, 1.3], [-138, 14, 0.7],
      [-108, 36, 0.6],
    ],
    // tipo dei segmenti (dal punto i al punto i + 1)
    segments: { 13: 'ramp', 14: 'gap' },
    // il paese bianco: segmenti con le case ai lati
    town: [4, 12],
    features: {
      // file di cubi degli oggetti
      itemRows: [
        { seg: 1, at: 0.45 }, { seg: 6, at: 0.6 }, { seg: 12, at: 0.15 }, { seg: 16, at: 0.25 }, { seg: 19, at: 0.55 },
      ],
      // pannelli turbo: lateral = spostamento dal centro (metri, positivo = a destra)
      boostPads: [
        { seg: 3, at: 0.55, lateral: -3.5 }, { seg: 13, at: 0.2, lateral: -3 }, { seg: 13, at: 0.2, lateral: 3 },
        { seg: 13, at: 0.62, lateral: 0 }, { seg: 10, at: 0.35, lateral: 3.5 }, { seg: 18, at: 0.45, lateral: 3 },
      ],
      // trampolini piccoli: si salta un po' (lateral come sopra)
      kickers: [{ seg: 2, at: 0.55, lateral: 0 }, { seg: 17, at: 0.55, lateral: -2.5 }],
      // file di monete: count monete a 3 m l'una dall'altra
      coins: [
        { seg: 0, at: 0.35, lateral: 3, count: 5 }, { seg: 2, at: 0.15, lateral: -4, count: 5 },
        { seg: 4, at: 0.5, lateral: 3, count: 4 }, { seg: 7, at: 0.6, lateral: -2, count: 4 },
        { seg: 9, at: 0.6, lateral: 4, count: 4 }, { seg: 11, at: 0.3, lateral: -3.5, count: 5 },
        { seg: 15, at: 0.35, lateral: 0, count: 5 }, { seg: 18, at: 0.1, lateral: -3, count: 4 },
        { seg: 20, at: 0.4, lateral: 2.5, count: 5 },
      ],
    },
  },
  ayolandia_beach: {
    id: 'ayolandia_beach',
    name: 'Circuito di Ayolandia Beach',
    vehicle: 'jetski',
    water: true,
    laps: 3,
    halfWidth: 9, // metà larghezza del canale tra le boe
    curb: 1.6, // la fila di boe rosse e verdi
    offroad: 6, // acqua bassa (sabbia sotto): rallenta
    wall: 0.9, // galleggianti arancioni e bianchi
    // [x, z, altezza]: tutto a livello del mare
    points: [
      [-50, 62, 0], [30, 62, 0], [100, 52, 0], [152, 22, 0], [175, -25, 0], [165, -78, 0],
      [128, -112, 0], [78, -108, 0], [44, -74, 0], [0, -62, 0], [-32, -96, 0], [-62, -140, 0],
      [-118, -152, 0], [-168, -122, 0], [-188, -62, 0], [-168, -2, 0], [-118, 48, 0],
    ],
    segments: {},
    // dove stanno le cose più grandi del paesaggio (segmento + punto 0-1)
    scenery: {
      arch: { seg: 5, at: 0.45 }, // arco di roccia sopra il percorso
      pier: { seg: 14, at: 0.45 }, // pontile di legno che passa sopra il percorso
    },
    features: {
      itemRows: [
        { seg: 1, at: 0.55 }, { seg: 4, at: 0.7 }, { seg: 8, at: 0.5 }, { seg: 11, at: 0.6 }, { seg: 15, at: 0.3 },
      ],
      boostPads: [
        { seg: 2, at: 0.6, lateral: 3 }, { seg: 6, at: 0.4, lateral: -3 }, { seg: 9, at: 0.55, lateral: 0 },
        { seg: 12, at: 0.45, lateral: -3.5 }, { seg: 13, at: 0.6, lateral: 3.5 }, { seg: 16, at: 0.5, lateral: 0 },
      ],
      coins: [
        { seg: 0, at: 0.3, lateral: -3, count: 5 }, { seg: 2, at: 0.2, lateral: -4, count: 5 },
        { seg: 3, at: 0.5, lateral: 3.5, count: 4 }, { seg: 5, at: 0.2, lateral: 0, count: 5 },
        { seg: 7, at: 0.4, lateral: -2.5, count: 4 }, { seg: 10, at: 0.3, lateral: 3, count: 5 },
        { seg: 12, at: 0.15, lateral: 2.5, count: 4 }, { seg: 14, at: 0.2, lateral: -3, count: 5 },
        { seg: 16, at: 0.15, lateral: 3, count: 4 },
      ],
    },
  },
  ayoplanet: {
    id: 'ayoplanet',
    name: 'Circuito di Ayoplanet',
    vehicle: 'ship',
    space: true,
    laps: 3,
    halfWidth: 10, // metà larghezza della pista arcobaleno
    curb: 0.8, // bordo luminoso
    offroad: 0, // niente erba: oltre il bordo c'è il vuoto
    wall: 1.3, // barriera di energia (solo dove la pista non è aperta)
    // [x, z, altezza]: la pista galleggia nello spazio, sale, salta e passa sopra se stessa
    points: [
      [-70, 40, 20], [20, 40, 20], [95, 42, 22], [140, 20, 25], [160, -25, 29], [148, -72, 33],
      [105, -105, 36], [55, -112, 38], [15, -112, 41], [-30, -112, 36], [-64, -90, 34], [-52, -40, 37],
      [-16, 0, 43], [-12, 45, 46], [-20, 95, 44], [-52, 128, 40], [-102, 134, 35], [-146, 108, 30],
      [-160, 68, 25], [-134, 42, 21],
    ],
    // trampolino sul vuoto: dal segmento 8 al 9 non c'è pista (si vola)
    segments: { 7: 'ramp', 8: 'gap' },
    // segmenti senza barriere: uscendo dal bordo si cade nel vuoto (e si viene riportati in pista)
    open: [1, 2, 12, 13, 14],
    features: {
      itemRows: [
        { seg: 0, at: 0.7 }, { seg: 5, at: 0.3 }, { seg: 10, at: 0.35 }, { seg: 13, at: 0.6 }, { seg: 17, at: 0.3 },
      ],
      boostPads: [
        { seg: 1, at: 0.5, lateral: -4 }, { seg: 1, at: 0.5, lateral: 4 }, { seg: 4, at: 0.5, lateral: 3 },
        { seg: 7, at: 0.6, lateral: 0 }, { seg: 11, at: 0.5, lateral: 0 }, { seg: 16, at: 0.4, lateral: -3.5 },
      ],
      coins: [
        { seg: 1, at: 0.7, lateral: 7, count: 5 }, { seg: 3, at: 0.3, lateral: -3, count: 4 },
        { seg: 6, at: 0.3, lateral: 2, count: 5 }, { seg: 9, at: 0.45, lateral: 0, count: 4 },
        { seg: 12, at: 0.3, lateral: -6, count: 5 }, { seg: 14, at: 0.4, lateral: 5, count: 4 },
        { seg: 15, at: 0.5, lateral: 0, count: 5 }, { seg: 18, at: 0.3, lateral: -3, count: 4 },
        { seg: 19, at: 0.5, lateral: 3, count: 4 },
      ],
    },
  },
};

export const CIRCUIT_IDS = Object.keys(CIRCUITS);
// nome dei mezzi (card della schermata iniziale e titolo della gara)
export const VEHICLE_NAMES = { kart: 'Kart', jetski: "Moto d'acqua", ship: 'Navicelle' };
export const getCircuit = (id) => CIRCUITS[id] ?? CIRCUITS.ayolandia;

const SPACING = 1; // metri tra un campione e l'altro (circa)

export class Track {
  constructor(def = CIRCUITS.ayolandia) {
    const THREE = getThree();
    this.def = def;
    this.halfWidth = def.halfWidth;
    this.curb = def.curb;
    this.offroad = def.offroad;
    // dove sta il muro (dal centro)
    this.wallAt = def.halfWidth + def.curb + def.offroad;
    const pts = def.points.map(([x, z, y]) => new THREE.Vector3(x, y, z));
    this.curve = new THREE.CatmullRomCurve3(pts, true, 'centripetal');
    this.length = this.curve.getLength();
    const n = Math.round(this.length / SPACING);
    this.n = n;
    this.spacing = this.length / n;
    const nPts = pts.length;
    this.samples = [];
    for (let i = 0; i < n; i++) {
      const u = i / n;
      const t = this.curve.getUtoTmapping(u);
      const pos = this.curve.getPointAt(u);
      const seg = Math.min(nPts - 1, Math.floor(t * nPts));
      this.samples.push({ i, pos, seg, segAt: t * nPts - seg, type: def.segments[seg] ?? 'road' });
    }
    for (let i = 0; i < n; i++) {
      const s = this.samples[i];
      const a = this.samples[(i - 1 + n) % n].pos;
      const b = this.samples[(i + 1) % n].pos;
      const t = new THREE.Vector3().subVectors(b, a);
      const flat = new THREE.Vector3(t.x, 0, t.z).normalize();
      s.tangent = flat;
      s.right = new THREE.Vector3(-flat.z, 0, flat.x);
      s.heading = Math.atan2(flat.x, flat.z);
      // pendenza (metri in su per metro in avanti)
      s.slope = (b.y - a.y) / Math.max(0.01, Math.hypot(t.x, t.z));
      s.gap = s.type === 'gap';
      // nello spazio: tratto senza barriere (oltre il bordo si cade)
      s.open = Boolean(def.space && (def.open ?? []).includes(s.seg));
    }
    // curvatura: quanto gira la strada nei prossimi metri (per l'IA e i cordoli)
    for (let i = 0; i < n; i++) {
      const s = this.samples[i];
      const ahead = this.samples[(i + 6) % n];
      s.turn = angleDiff(ahead.heading, s.heading) / (6 * this.spacing); // radianti al metro
    }
    // trampolino: l'ultimo campione prima del vuoto, e l'ultimo del vuoto (-1 se non ci sono)
    this.rampEnd = this.samples.findIndex((s, i) => s.type === 'ramp' && this.samples[(i + 1) % n].gap);
    this.gapEnd = this.samples.findIndex((s, i) => s.gap && !this.samples[(i + 1) % n].gap);
    this.buildGrid();
  }

  sample(i) {
    const n = this.n;
    return this.samples[((i % n) + n) % n];
  }

  // Indice del campione al punto `at` (0-1) del segmento `seg`.
  indexAt(seg, at) {
    const target = seg + at;
    let best = 0;
    let bestD = Infinity;
    for (const s of this.samples) {
      const d = Math.abs(s.seg + s.segAt - target);
      if (d < bestD) {
        bestD = d;
        best = s.i;
      }
    }
    return best;
  }

  // Punto della pista al campione i (anche frazionario), spostato di lato di `lateral` metri e in alto di `up`.
  pointAt(i, lateral = 0, up = 0, out = null) {
    const THREE = getThree();
    const a = this.sample(Math.floor(i));
    const b = this.sample(Math.floor(i) + 1);
    const f = i - Math.floor(i);
    out ??= new THREE.Vector3();
    out.lerpVectors(a.pos, b.pos, f);
    const rx = a.right.x + (b.right.x - a.right.x) * f;
    const rz = a.right.z + (b.right.z - a.right.z) * f;
    out.x += rx * lateral;
    out.z += rz * lateral;
    out.y += up;
    return out;
  }

  // Griglia per trovare in fretta il campione più vicino a un punto (celle da 12 m).
  buildGrid() {
    this.cell = 12;
    this.grid = new Map();
    for (const s of this.samples) {
      const key = this.key(Math.floor(s.pos.x / this.cell), Math.floor(s.pos.z / this.cell));
      if (!this.grid.has(key)) this.grid.set(key, []);
      this.grid.get(key).push(s);
    }
  }

  key(cx, cz) {
    return cx * 100003 + cz;
  }

  // Campione più vicino (in pianta) a (x, z) entro `radius` metri, anche tra quelli del vuoto se `gaps`.
  nearest(x, z, radius = 40, { gaps = true } = {}) {
    const r = Math.ceil(radius / this.cell);
    const cx = Math.floor(x / this.cell);
    const cz = Math.floor(z / this.cell);
    let best = null;
    let bestD = radius * radius;
    for (let i = -r; i <= r; i++) {
      for (let j = -r; j <= r; j++) {
        const list = this.grid.get(this.key(cx + i, cz + j));
        if (!list) continue;
        for (const s of list) {
          if (!gaps && s.gap) continue;
          const d = (s.pos.x - x) ** 2 + (s.pos.z - z) ** 2;
          if (d < bestD) {
            bestD = d;
            best = s;
          }
        }
      }
    }
    return best ? { sample: best, dist: Math.sqrt(bestD) } : null;
  }

  // Dove sta il punto (x, z) rispetto alla pista. `hint` = indice del campione di prima (si cerca vicino).
  // Restituisce { idx (frazionario), lateral, y (altezza del centro strada), sample }.
  query(x, z, hint = null, out = {}) {
    const n = this.n;
    let best = -1;
    let bestD = Infinity;
    if (hint != null) {
      const h = Math.round(hint);
      for (let k = -24; k <= 24; k++) {
        const s = this.samples[(((h + k) % n) + n) % n];
        const d = (s.pos.x - x) ** 2 + (s.pos.z - z) ** 2;
        if (d < bestD) {
          bestD = d;
          best = s.i;
        }
      }
    }
    if (best < 0 || bestD > 30 * 30) {
      const near = this.nearest(x, z, 80);
      if (near) best = near.sample.i;
      else if (best < 0) best = 0;
    }
    // proiezione sul tratto tra il campione e quello dopo (o prima)
    const s = this.samples[best];
    const dx = x - s.pos.x;
    const dz = z - s.pos.z;
    let along = dx * s.tangent.x + dz * s.tangent.z;
    let i0 = best;
    if (along < 0) {
      i0 = (best - 1 + n) % n;
      along += this.spacing;
    }
    const a = this.samples[i0];
    const b = this.samples[(i0 + 1) % n];
    const f = Math.max(0, Math.min(1, along / this.spacing));
    const px = a.pos.x + (b.pos.x - a.pos.x) * f;
    const pz = a.pos.z + (b.pos.z - a.pos.z) * f;
    const rx = a.right.x + (b.right.x - a.right.x) * f;
    const rz = a.right.z + (b.right.z - a.right.z) * f;
    out.idx = i0 + f;
    out.lateral = (x - px) * rx + (z - pz) * rz;
    out.y = a.pos.y + (b.pos.y - a.pos.y) * f;
    out.sample = f < 0.5 ? a : b;
    return out;
  }

  // Distanza in avanti (in campioni) da `from` a `to`, tra -n/2 e n/2.
  delta(from, to) {
    const n = this.n;
    let d = (to - from) % n;
    if (d > n / 2) d -= n;
    if (d < -n / 2) d += n;
    return d;
  }
}

export function angleDiff(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}
