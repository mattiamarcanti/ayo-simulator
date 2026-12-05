// Un giocatore di Ayo Volley in 3D, in stile cartone animato come i giochi sportivi "stilizzati":
// forme morbide (cosce, polpacci, bicipiti e busto modellati), colori a tre toni netti e un contorno scuro
// (come il contorno dei disegni in pixel art). Lo scheletro è quello delle animazioni di art.js: le stesse
// pose chiave e gli stessi tempi del disegno 2D, con i fotogrammi in mezzo calcolati al volo.
// La faccia del personaggio è un'immagine sempre rivolta verso la telecamera (guarda a destra o a sinistra).
//
// Se il personaggio ha un modello fatto con VRoid Studio (file .vrm), al posto del corpo disegnato nel
// codice e della faccia si usa il modello, mosso dalle stesse animazioni (VrmBody.js).
//
// Sta sul piano del campo: (x, y) è il punto a terra, z l'altezza del salto. Guarda nella direzione
// `heading` (angolo sul piano): verso la rete quando sta per colpire o batte (locked), verso dove corre
// quando corre, altrimenti verso la palla (lookAt). Stesse funzioni di VolleyPlayer (il giocatore 2D).
import { FACE_NECK, HEAD_CROP } from '../../characters.js';
import { ANIMS, BODY_COLORS, FRAME_POSES, KITS, POSES } from './art.js';
import { getThree } from './three.js';
import { VrmBody } from './VrmBody.js';

export const RUN_SPEED = 130; // pixel al secondo
const TURN_SPEED = 10; // radianti al secondo
const LOOK_DEADZONE = 0.35; // radianti: per piccole differenze non si gira (niente tremolii)
// Distanza dal centro del corpo, di lato: anche, spalle e mani unite (bagher).
const LAT = { hip: 3.6, shoulder: 7.3, joined: 1.6 };
const OUTLINE = 0.55; // spessore del contorno
// In 3D le gambe sono un po' più lunghe che nel disegno 2D (figura più slanciata, da atleta).
const LEG_STRETCH = 1.18;
// Lunghezze dei pezzi (pixel del disegno): busto fino al collo, petto e spalle lungo il busto, braccio,
// avambraccio (fino al polso), coscia, tibia, piede (dalla caviglia alla punta) e tallone.
// Busto e braccia hanno le proporzioni del modello 3D di Ayo (assets/ayo/ayo.vrm): così le sue mani
// arrivano proprio dove il gioco fa toccare il pallone.
const LEN = { torso: 23.5, chest: 15, shoulder: 20.7, upper: 9.6, fore: 8.8, thigh: 15 * LEG_STRETCH, shin: 15 * LEG_STRETCH, foot: 5, heel: 1.5 };
const TOE_OUT = 10; // le punte dei piedi un po' in fuori
const DEG = Math.PI / 180;
// apertura di lato di braccia tese che si uniscono davanti (bagher): le mani si toccano al centro
const JOINED_OUT = -Math.asin((LAT.shoulder - LAT.joined) / (LEN.upper + LEN.fore)) / DEG;
// Varianti delle animazioni: ogni giocatore ha il suo stile (style) e fa sempre la sua.
// ready: ognuno la sua (secondo lo stile). cheer e sad: una a caso, e durante la festa (o la
// delusione) ogni tanto si cambia, così non sono mai uguali.
const VARIANTS = {
  ready: ['ready', 'ready2', 'ready3'],
  cheer: ['cheer', 'cheer2', 'cheer3', 'cheer4', 'cheer5', 'cheer6', 'cheer7', 'cheer8', 'cheer9', 'cheer10'],
  sad: ['sad', 'sad2', 'sad3', 'sad4', 'sad5', 'sad6', 'sad7', 'sad8', 'sad9'],
};
const RANDOM_VARIANTS = ['cheer', 'sad'];
// Gesti dell'attesa (art.js), diversi per stile: ognuno ha i suoi preferiti.
const FIDGETS = [
  ['fShift', 'fShiftR', 'fLook', 'fHips', 'fStretch', 'fShake', 'fCalf', 'fKnees', 'fWipe', 'fSide'],
  ['fHop', 'fHop', 'fCalf', 'fSwing', 'fShake', 'fLeg', 'fSquat', 'fShift', 'fLook', 'fClap'],
  ['fClap', 'fShiftR', 'fSide', 'fHips', 'fLook', 'fWipe', 'fSwing', 'fStretch', 'fKnees', 'fLeg'],
];
// durante lo scambio (non nella pausa tra un punto e l'altro) solo i gesti piccoli
const CALM_ONLY = ['fHop', 'fClap', 'fStretch', 'fSide', 'fKnees', 'fSquat', 'fLeg', 'fSwing'];
const WALK_SPEED = 32; // gironzolare nel campo

// Braccia vive: sopra all'animazione le braccia non stanno mai ferme. Oscillano piano (come quando si
// respira e si sta in piedi), restano indietro quando il corpo accelera o si gira (inerzia, con una
// molla) e i polsi si piegano un po' seguendo il movimento. LIVE: quanto, per animazione (0 = niente:
// nei colpi la mano deve stare esattamente dove arriva il pallone). Le fidget (f*) valgono come idle.
const LIVE = {
  idle: 1, walk: 1, ready: 0.85, defense: 0.75, cheer: 0.9, sad: 0.8, run: 0.7, shuffle: 0.7, backpedal: 0.7,
  hold: 0, land: 0.6, softLand: 0.6, blockLand: 0.5, approach: 0.4, fidget: 0.8,
};
const SWAY = { swing: 6, swing2: 3, out: 3.5, elbow: 7 }; // gradi
const INERTIA = { acc: 0.05, turn: 9, max: 28 }; // gradi per (px/s²), gradi per (rad/s), massimo
const SPRING = { k: 55, damp: 9 };
// Mani: 0 = aperte e rilassate, 1 = pugno. Per le animazioni non scritte qui: rilassate.
const GRIP = { cheer: 1, cheer2: 1, cheer7: 1, cheer8: 0.8, sad9: 1, run: 0.45, approach: 0.3, fShake: 0, set: 0, setPrep: 0 };
const WRIST = 0.12; // piega del polso a riposo (radianti)
const STROLL = [8, 24]; // quanto si allontana gironzolando dal suo posto
// Animazioni di corsa: si sceglie da sola quella giusta per la direzione (vedi update).
const RUN_ANIMS = ['run', 'shuffle', 'backpedal'];

// ------------------------------------------------------------------ scheletro in 3D

// Gira il punto q attorno a c: di `a` gradi attorno all'asse di lato (z: + = in avanti) o in avanti (x).
const DEGR = Math.PI / 180;
function rotZ(q, c, a) {
  const s = Math.sin(a * DEGR);
  const k = Math.cos(a * DEGR);
  const x = q.x - c.x;
  const y = q.y - c.y;
  return { x: c.x + x * k - y * s, y: c.y + x * s + y * k, z: q.z };
}
function rotX(q, c, a) {
  const s = Math.sin(a * DEGR);
  const k = Math.cos(a * DEGR);
  const y = q.y - c.y;
  const z = q.z - c.z;
  return { x: q.x, y: c.y + y * k - z * s, z: c.z + y * s + z * k };
}
// Braccio mosso: tutto il braccio avanti/indietro (swing) e di lato (out) attorno alla spalla, e
// l'avambraccio piegato in più (elbow) attorno al gomito.
function swingArm(A, swing, outA, elbowA) {
  let elbow = rotX(rotZ(A.elbow, A.shoulder, swing), A.shoulder, outA);
  let hand = rotX(rotZ(A.hand, A.shoulder, swing), A.shoulder, outA);
  hand = rotZ(hand, elbow, elbowA);
  return { shoulder: A.shoulder, elbow, hand };
}

const lerp = (a, b, u) => a + (b - a) * u;
const smooth = (u) => u * u * (3 - 2 * u);
const add = (p, d, k) => ({ x: p.x + d.x * k, y: p.y + d.y * k, z: p.z + d.z * k });

// Direzione: angolo `a` (gradi; 0 = giù, 90 = avanti, 180 = su) nel piano avanti F / su, aperta di
// `out` gradi verso il lato R (side = +1 destra, -1 sinistra). F e R sono orizzontali.
function dir(a, out, F, R, side) {
  const s = Math.sin(a * DEG);
  const c = Math.cos(a * DEG);
  const so = Math.sin(out * DEG) * side;
  const co = Math.cos(out * DEG);
  return { x: F.x * s * co + R.x * so, y: -c * co, z: F.z * s * co + R.z * so };
}

// Articolazioni in 3D di una posa (completa, da art.js), con l'anca sopra i piedi in (0, 0, 0):
// x in avanti, y in alto, z di lato (+ = destra). Braccio e gamba F sono i destri, B i sinistri.
function limbs(pose) {
  const hip = { x: -pose.lean * 0.1 + pose.shift, y: 0, z: 0 };
  const F = { x: 1, y: 0, z: 0 };
  const R = { x: 0, y: 0, z: 1 };
  // busto: in avanti (lean) e di lato (tilt); le spalle girano attorno al busto (twist)
  const l = pose.lean * DEG;
  const t = pose.tilt * DEG;
  const n = Math.hypot(Math.sin(l), Math.cos(l), Math.sin(t));
  const up = { x: Math.sin(l) / n, y: Math.cos(l) / n, z: Math.sin(t) / n };
  const tw = pose.twist * DEG;
  const Fc = { x: Math.cos(tw), y: 0, z: Math.sin(tw) };
  const Rc = { x: -Math.sin(tw), y: 0, z: Math.cos(tw) };
  const neck = add(hip, up, LEN.torso);
  const chest = add(hip, up, LEN.chest);
  const shoulders = add(hip, up, LEN.shoulder);
  const leg = (key, side) => {
    const [a, k, out] = pose[key];
    const h = add(hip, R, side * LAT.hip);
    const knee = add(h, dir(a, out, F, R, side), LEN.thigh);
    const ankle = add(knee, dir(a + k, out * 0.45, F, R, side), LEN.shin);
    const toeOut = { x: Math.cos(TOE_OUT * DEG), y: 0, z: side * Math.sin(TOE_OUT * DEG) };
    const foot = dir(pose[key === 'legF' ? 'toeF' : 'toeB'], 0, toeOut, R, side);
    return { hip: h, knee, ankle, toe: add(ankle, foot, LEN.foot), heel: add(ankle, foot, -LEN.heel) };
  };
  const arm = (key, side) => {
    const [a, e, out, fore] = pose[key];
    const sh = add(shoulders, Rc, side * LAT.shoulder);
    const elbow = add(sh, dir(a, lerp(out, JOINED_OUT, pose.joined), Fc, Rc, side), LEN.upper);
    const hand = add(elbow, dir(a + e, lerp(fore, JOINED_OUT, pose.joined), Fc, Rc, side), LEN.fore);
    return { shoulder: sh, elbow, hand };
  };
  return { hip, chest, neck, legF: leg('legF', 1), legB: leg('legB', -1), armF: arm('armF', 1), armB: arm('armB', -1) };
}

// Quanto scende il punto più basso: i piedi; sdraiato (floor) anche ginocchia, mani e busto.
function lowest(j, floor) {
  const feet = (L) => Math.min(L.ankle.y - 2, L.toe.y - 1.5, L.heel.y - 1.5);
  let low = Math.min(feet(j.legF), feet(j.legB));
  if (floor > 0) {
    const body = Math.min(
      j.legF.knee.y - 2.7, j.legB.knee.y - 2.7, j.armF.hand.y - 2, j.armB.hand.y - 2,
      j.armF.elbow.y - 2.3, j.armB.elbow.y - 2.3, j.chest.y - 3.5, j.hip.y - 4, j.neck.y - 3,
    );
    low = lerp(low, Math.min(low, body), floor);
  }
  return low;
}

let standHip = null;
// Posa → articolazioni rispetto ai piedi (a terra y = 0). A terra il punto più basso tocca il suolo;
// in aria l'anca sta dove sarebbe da in piedi (più lift), a metà (air tra 0 e 1) in mezzo.
function to3D(pose) {
  standHip ??= -lowest(limbs(POSES.STAND), 0);
  const j = limbs(pose);
  const y = lerp(-lowest(j, pose.floor), standHip + pose.lift, pose.air);
  const move = (q) => ({ x: q.x, y: q.y + y, z: q.z });
  const leg = (L) => ({ hip: move(L.hip), knee: move(L.knee), ankle: move(L.ankle), toe: move(L.toe), heel: move(L.heel) });
  const arm = (A) => ({ shoulder: move(A.shoulder), elbow: move(A.elbow), hand: move(A.hand) });
  return {
    hip: move(j.hip), chest: move(j.chest), neck: move(j.neck),
    legF: leg(j.legF), legB: leg(j.legB), armF: arm(j.armF), armB: arm(j.armB),
    air: pose.air, floor: pose.floor, twist: pose.twist,
  };
}

let frames3 = null;
const poses3 = {};
const frameJoints = (i) => (frames3 ??= FRAME_POSES.map(to3D))[i];
// Articolazioni di una posa chiave (POSES in art.js), per sapere dove sarà la mano al momento del colpo.
export const poseJoints = (name) => (poses3[name] ??= to3D(POSES[name]));

const mix = (a, b, u) => ({ x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u, z: a.z + (b.z - a.z) * u });
const along = (p, d, k) => ({ x: p.x + d.x * k, y: p.y + d.y * k, z: p.z + d.z * k });
function unit(a, b) {
  const x = b.x - a.x;
  const y = b.y - a.y;
  const z = b.z - a.z;
  const l = Math.hypot(x, y, z) || 1;
  return { x: x / l, y: y / l, z: z / l };
}

// Posa a metà tra due pose (articolazioni).
function blendJoints(a, b, u) {
  if (u <= 0.001 || a === b) return a;
  if (u >= 0.999) return b;
  const out = {};
  for (const [k, va] of Object.entries(a)) {
    const vb = b[k];
    if (typeof va === 'number') out[k] = va + (vb - va) * u;
    else if ('x' in va) out[k] = mix(va, vb, u);
    else out[k] = Object.fromEntries(Object.entries(va).map(([n, q]) => [n, mix(q, vb[n], u)]));
  }
  return out;
}

// ------------------------------------------------------------------ forme

// Profili delle forme "tornite" (come al tornio, attorno all'asse del pezzo): [raggio, altezza da 0 a 1].
// L'altezza 0 è il primo punto del pezzo (es. l'anca per la coscia), 1 l'ultimo (il ginocchio).
const PROFILES = {
  // busto dall'anca al collo: fianchi, vita, petto largo, spalle che scendono verso il collo
  torso: [[0, 0], [5.0, 0], [5.3, 0.1], [5.0, 0.28], [5.7, 0.5], [6.6, 0.68], [6.8, 0.78], [6.1, 0.9], [3.6, 0.98], [0, 1]],
  // bacino coi pantaloncini
  shorts: [[0, 0], [5.5, 0], [6.1, 0.35], [6.0, 0.7], [5.3, 1], [0, 1]],
  thigh: [[0, 0], [3.6, 0.02], [3.8, 0.3], [3.2, 0.75], [2.7, 1], [0, 1]],
  // polpaccio: più grosso in alto, sottile alla caviglia
  shin: [[0, 0], [2.6, 0], [3.0, 0.25], [2.6, 0.55], [1.9, 0.85], [1.7, 1], [0, 1]],
  shortsLeg: [[0, 0], [4.1, 0], [4.2, 0.6], [3.9, 1], [0, 1]],
  upperArm: [[0, 0], [2.9, 0.02], [3.1, 0.35], [2.6, 0.8], [2.3, 1], [0, 1]],
  forearm: [[0, 0], [2.3, 0], [2.55, 0.25], [2.0, 0.8], [1.75, 1], [0, 1]],
  sleeve: [[0, 0], [3.7, 0], [3.6, 0.6], [3.4, 1], [0, 1]],
  // mano: una "manopola" un po' schiacciata
  hand: [[0, 0], [1.6, 0.05], [2.1, 0.4], [1.9, 0.75], [1.1, 0.95], [0, 1]],
  // scarpa: un ovale allungato, con la suola sotto
  shoe: [[0, 0], [2.0, 0.08], [2.8, 0.35], [2.7, 0.7], [1.9, 0.92], [0, 1]],
  sole: [[0, 0], [2.2, 0.06], [3.0, 0.35], [2.9, 0.7], [2.1, 0.94], [0, 1]],
  foot: [[0, 0], [1.6, 0.1], [2.1, 0.45], [1.8, 0.8], [1.0, 0.97], [0, 1]],
  sock: [[0, 0], [2.1, 0], [2.0, 1], [0, 1]],
  neck: [[0, 0], [2.4, 0], [2.2, 1], [0, 1]],
  collar: [[0, 0], [3.1, 0], [3.0, 1], [0, 1]],
};

function profileGeometry(view, name, t = 0) {
  const THREE = view.THREE;
  return view.geometry(`lathe:${name}:${t}`, () => {
    const pts = PROFILES[name].map(([r, y]) => new THREE.Vector2(r > 0 ? r + t : 0, y));
    return new THREE.LatheGeometry(pts, 14).translate(0, -0.5, 0);
  });
}

function sphereGeometry(view, r) {
  return view.geometry(`sphere:${r}`, () => new view.THREE.SphereGeometry(r, 12, 9));
}

// ------------------------------------------------------------------ pezzi del corpo

// Ogni pezzo: una forma tornita (shape) tra due punti `ends`, oppure una sfera (r) in `at`.
// oval: schiacciato (x = avanti/indietro, z = di lato); shiftX: spostato lungo il suo asse x (la suola).
function bodySpec(kit) {
  const C = { ...BODY_COLORS, jersey: kit.jersey.base, shorts: kit.shorts.base, trim: kit.trim };
  const parts = [];
  const seg = (color, shape, ends, extra = {}) => parts.push({ type: 'seg', color, shape, ends, ...extra });
  const ball = (color, r, at, extra = {}) => parts.push({ type: 'ball', color, r, at, ...extra });
  const up = (J) => unit(J.hip, J.neck);

  for (const L of ['legF', 'legB']) {
    seg(C.skin, 'thigh', (J) => [J[L].hip, J[L].knee]);
    ball(C.skin, 2.7, (J) => J[L].knee);
    seg(C.skin, 'shin', (J) => [J[L].knee, J[L].ankle]);
    seg(C.shorts, 'shortsLeg', (J) => [along(J[L].hip, unit(J[L].hip, J[L].knee), -1.5), mix(J[L].hip, J[L].knee, 0.36)]);
    // il piede va dal tallone alla punta, un po' più lungo dei due punti
    const footEnds = (J) => {
      const d = unit(J[L].heel, J[L].toe);
      return [along(J[L].heel, d, -1.6), along(J[L].toe, d, 1.6)];
    };
    if (kit.barefoot) {
      seg(C.skin, 'foot', footEnds, { oval: { x: 0.7, z: 0.95 } });
    } else {
      seg(C.sock, 'sock', (J) => [mix(J[L].knee, J[L].ankle, 0.72), J[L].ankle]);
      seg(C.sole, 'sole', footEnds, { oval: { x: 0.55, z: 1.0 }, shiftX: 0.9 });
      seg(C.shoe, 'shoe', footEnds, { oval: { x: 0.72, z: 0.95 } });
    }
  }

  // bacino (pantaloncini), busto (maglia col numero), collo e colletto
  seg(C.shorts, 'shorts', (J) => [along(J.hip, up(J), -3.5), along(J.hip, up(J), 2)], { oval: { x: 0.78, z: 1.12 } });
  seg(C.jersey, 'torso', (J) => [along(J.hip, up(J), -2), along(J.neck, up(J), 0.5)], { oval: { x: 0.66, z: 1.08 }, jersey: true });
  seg(C.skin, 'neck', (J) => [along(J.neck, up(J), -2), along(J.neck, up(J), 3)]);
  seg(C.trim, 'collar', (J) => [along(J.neck, up(J), -2.2), along(J.neck, up(J), -0.6)], { noOutline: true });

  for (const A of ['armF', 'armB']) {
    if (kit.sleeveless) {
      ball(C.skin, 3.0, (J) => J[A].shoulder);
    } else {
      ball(C.jersey, 3.7, (J) => J[A].shoulder);
      seg(C.jersey, 'sleeve', (J) => [along(J[A].shoulder, unit(J[A].shoulder, J[A].elbow), -1), mix(J[A].shoulder, J[A].elbow, 0.42)]);
    }
    seg(C.skin, 'upperArm', (J) => [J[A].shoulder, J[A].elbow]);
    ball(C.skin, 2.3, (J) => J[A].elbow);
    seg(C.skin, 'forearm', (J) => [J[A].elbow, J[A].hand]);
    seg(C.skin, 'hand', (J) => {
      const d = unit(J[A].elbow, J[A].hand);
      return [along(J[A].hand, d, -1.2), along(J[A].hand, d, 3.2)];
    }, { oval: { x: 1, z: 0.72 } });
  }
  return parts;
}

// Maglia col numero dietro (grande) e davanti (piccolo) e una striscia sui fianchi.
// La forma tornita gira attorno all'asse: u = 0.25 è davanti, 0.75 dietro, 0 e 0.5 i fianchi.
function jerseyCanvas(kit, number) {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 32;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = kit.jersey.base;
  ctx.fillRect(0, 0, 64, 32);
  ctx.fillStyle = kit.jersey.light;
  for (const x of [0, 31]) ctx.fillRect(x, 4, 2, 22);
  ctx.fillStyle = kit.trim;
  for (const x of [63, 32]) ctx.fillRect(x, 4, 1, 22);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const text = String(number);
  const draw = (x, y, size) => {
    ctx.font = `bold ${size}px monospace`;
    ctx.fillStyle = '#1b1326';
    for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) ctx.fillText(text, x + dx, y + dy);
    ctx.fillStyle = kit.trim;
    ctx.fillText(text, x, y);
  };
  draw(48, 14, 13);
  draw(16, 10, 7);
  return canvas;
}

// ------------------------------------------------------------------ giocatore

let tmp = null;
function temps(THREE) {
  tmp ??= { x: new THREE.Vector3(), y: new THREE.Vector3(), z: new THREE.Vector3(), m: new THREE.Matrix4() };
  return tmp;
}

export class Player3D {
  constructor(scene, view, { kit, face, x, y, team, name, number = 1, vrm = null, style = 0 }) {
    const THREE = getThree();
    this.THREE = THREE;
    this.scene = scene;
    this.view = view;
    this.S = view.L.S;
    this.x = x;
    this.y = y;
    this.z = 0;
    this.team = team;
    this.name = name;
    this.move = null;
    this.jumpState = null;
    this.anim = null;
    this.frame = 0;
    this.joints = null;
    this.applied = null;
    this.lookAt = null; // punto { x, y } da guardare quando è fermo (la palla)
    this.locked = false; // sta per colpire o batte: guarda la rete e non si gira
    // verso la rete: la tua squadra (vicina alla telecamera) va verso y più piccole
    this.netHeading = team === 'away' ? Math.PI / 2 : -Math.PI / 2;
    this.heading = this.netHeading;
    this.flipped = false;
    // stile del giocatore: quale variante fa delle animazioni (attesa, festa, delusione) e a che ritmo,
    // così i giocatori non si muovono tutti uguali e tutti insieme
    this.style = style;
    this.tempo = 0.88 + Math.random() * 0.24;
    this.fade = null;
    this.idle = null; // attesa: tra quanto fa un gesto o gironzola ({ t })
    this.chain = null; // festa / delusione: tra quanto cambia gesto ({ t })
    this.anchor = { x, y }; // il suo posto: gironzola qui intorno
    this.lastFidget = null;
    // braccia vive: fasi a caso (ognuno oscilla a modo suo), molle dell'inerzia, quanto (live)
    this.live = 0;
    this.grip = 0;
    this.phase = Array.from({ length: 8 }, () => Math.random() * Math.PI * 2);
    this.springs = { F: { s: 0, v: 0, o: 0, w: 0 }, B: { s: 0, v: 0, o: 0, w: 0 } };
    this.motion = { x, y, vf: 0, vr: 0, af: 0, ar: 0, h: this.heading, turn: 0, t: 0 };

    this.group = new THREE.Group();
    this.group.scale.setScalar(this.S);
    view.world.add(this.group);
    this.watch = null; // la palla da seguire con lo sguardo ({ x, y, z })
    this.shadow = view.blob(10);
    const k = KITS[kit];
    // cerchio del colore della squadra sotto i piedi
    this.teamRing = view.teamRing(13, k.ring);
    if (vrm) {
      // personaggio fatto con VRoid Studio
      this.body = new VrmBody(vrm, { colors: { jersey: k.jersey.base, shorts: k.shorts.base }, standHip: poseJoints('STAND').hip.y });
      this.group.add(this.body.object);
      this.parts = [];
      this.head = null;
      this.lookLocal = new THREE.Vector3();
      this.lookWorld = new THREE.Vector3();
      this.play('idle');
      this.render();
      return;
    }
    this.body = null;
    this.jerseyMap = view.canvasTexture(jerseyCanvas(k, number));
    const jerseyMat = view.material('#ffffff', this.jerseyMap);
    this.jerseyMat = jerseyMat;
    this.parts = bodySpec(k).map((spec) => {
      const geo = spec.type === 'ball' ? sphereGeometry(view, spec.r) : profileGeometry(view, spec.shape);
      const mesh = new THREE.Mesh(geo, spec.jersey ? jerseyMat : view.material(spec.color));
      if (!spec.noOutline) {
        const hull = spec.type === 'ball' ? sphereGeometry(view, spec.r + OUTLINE) : profileGeometry(view, spec.shape, OUTLINE);
        mesh.add(new THREE.Mesh(hull, view.outlineMaterial()));
      }
      this.group.add(mesh);
      return { spec, mesh };
    });
    this.faces = view.faceTextures(face);
    this.headCenter = FACE_NECK.x / HEAD_CROP.w;
    this.head = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.faces.normal, alphaTest: 0.5 }));
    this.head.scale.set(HEAD_CROP.w, HEAD_CROP.h, 1);
    this.head.center.set(this.headCenter, 1 - (FACE_NECK.y + 2) / HEAD_CROP.h);
    this.group.add(this.head);
    this.play('idle');
    this.render();
  }

  // gironzolare non conta: per il gioco chi gironzola è fermo (e lo si può fermare in ogni momento)
  get moving() {
    return this.move !== null && !this.move.stroll;
  }

  get airborne() {
    return this.jumpState !== null;
  }

  // Animazione da ANIMS. Quelle che non si ripetono restano sull'ultimo fotogramma.
  // idle, cheer e sad hanno più varianti: ognuno fa quella del suo stile.
  // Si passa dalla posa di prima alla nuova in `fade` secondi (quello dell'animazione se manca).
  play(name, { onEnd = null, fade = null, fidget = false } = {}) {
    const variants = VARIANTS[name];
    let key = name;
    if (variants && RANDOM_VARIANTS.includes(name)) {
      const others = variants.filter((v) => v !== this.anim?.key);
      key = others[Math.floor(Math.random() * others.length)];
    } else if (variants) {
      key = variants[this.style % variants.length];
    }
    const def = ANIMS[key];
    if (!def) return this;
    // un'animazione nuova ferma il gironzolare (tranne la camminata stessa)
    if (this.move?.stroll && key !== 'walk') this.move = null;
    // attesa: ogni tanto un gesto o due passi; festa e delusione: ogni tanto cambiano gesto
    if (name === 'idle') this.idle = { t: 0.6 + Math.random() * 2.2 };
    else if (!fidget && key !== 'walk') this.idle = null;
    this.chain = RANDOM_VARIANTS.includes(name) ? { t: 0.9 + Math.random() * 0.8 } : null;
    const from = this.anim ? this.currentJoints() : null;
    // le animazioni che si ripetono partono da un punto a caso (i giocatori non vanno a tempo tra loro)
    const t = def.loop && name !== 'run' ? Math.random() * (def.frames.length / def.fps) : 0;
    this.anim = { name, key, def, t, onEnd };
    this.frame = def.frames[0];
    const T = fade ?? def.fade;
    this.fade = from && T > 0 ? { from, t: 0, T } : null;
    this.joints = from;
    this.body?.setMood(name === 'cheer' ? 'happy' : name === 'sad' ? 'sad' : null);
    return this;
  }

  // Corre fino a (x, y). onArrive quando arriva; rest = l'animazione all'arrivo.
  // anim: l'animazione mentre si muove (se manca, la corsa giusta per la direzione: vedi runAnim).
  // sideStep: si sposta senza girarsi (passi laterali o all'indietro), come chi segue la palla in difesa.
  runTo(x, y, { speed = RUN_SPEED, onArrive = null, rest = 'idle', anim = null, sideStep = false } = {}) {
    this.anchor = { x, y };
    if (Math.hypot(x - this.x, y - this.y) < 1) {
      this.move = null;
      onArrive?.();
      return this;
    }
    this.move = { x, y, speed: speed * this.S, onArrive, rest, anim, sideStep };
    // se sta già correndo così non ricomincia l'animazione (es. mentre lo trascini col dito)
    const run = anim ?? this.runAnim();
    if (!this.airborne && this.anim?.name !== run) this.play(run);
    return this;
  }

  // Attesa: ogni tanto un gesto (FIDGETS) oppure, nella pausa tra un punto e l'altro (scene.calm),
  // due passi lì intorno al suo posto.
  idleAction() {
    const calm = this.scene.calm;
    if (calm && Math.random() < 0.4) {
      const a = Math.random() * Math.PI * 2;
      const r = (STROLL[0] + Math.random() * (STROLL[1] - STROLL[0])) * this.S;
      const home = this.anchor;
      const q = this.scene.clampSide(this.team, { x: home.x + Math.cos(a) * r, y: home.y + Math.sin(a) * r }, 10);
      if (Math.hypot(q.x - this.x, q.y - this.y) > 4 * this.S) {
        const anchor = this.anchor;
        this.move = { x: q.x, y: q.y, speed: WALK_SPEED * this.S, onArrive: null, rest: 'idle', anim: 'walk', stroll: true };
        this.play('walk');
        this.anchor = anchor;
        return;
      }
    }
    const list = FIDGETS[this.style % FIDGETS.length].filter((f) => f !== this.lastFidget && (calm || !CALM_ONLY.includes(f)));
    const f = list[Math.floor(Math.random() * list.length)];
    this.lastFidget = f;
    this.play(f, { fidget: true, onEnd: () => this.play('idle') });
    this.idle = null;
  }

  // Corsa giusta per la direzione: chi guarda la rete (locked) e si sposta di lato fa i passi laterali,
  // all'indietro corre all'indietro; gli altri si girano e corrono.
  runAnim() {
    const m = this.move;
    if (!m || !(this.locked || m.sideStep)) return 'run';
    let d = Math.atan2(m.y - this.y, m.x - this.x) - this.heading;
    d = Math.abs(Math.atan2(Math.sin(d), Math.cos(d)));
    return d < 0.9 ? 'run' : d > 2.3 ? 'backpedal' : 'shuffle';
  }

  timeTo(x, y, speed = RUN_SPEED) {
    return Math.hypot(x - this.x, y - this.y) / (speed * this.S);
  }

  // Salto alto `height` che dura `duration` secondi.
  jump(height, duration, { onLand = null } = {}) {
    this.jumpState = { t: 0, T: duration, H: height, onLand };
    return this;
  }

  // Punto del corpo ('handF' = mano destra, quella che schiaccia, 'hands' = tra le due mani, o 'neck')
  // sul piano del campo: { x, y (a terra), z (altezza) }. Senza `pose` vale la posa di adesso; con `pose`
  // una posa chiave (POSES in art.js) con il giocatore rivolto verso la rete, fermo in `at`.
  point(which, pose = null, at = this) {
    const J = pose ? poseJoints(pose) : this.currentJoints();
    // platform = in mezzo agli avambracci uniti, poco prima dei polsi (dove si colpisce col bagher)
    const fore = (A) => mix(A.elbow, A.hand, 0.7);
    const q = which === 'neck' ? J.neck
      : which === 'hands' ? mix(J.armF.hand, J.armB.hand, 0.5)
      : which === 'platform' ? mix(fore(J.armF), fore(J.armB), 0.5)
      : J.armF.hand;
    const h = pose ? this.netHeading : this.heading;
    const c = Math.cos(h);
    const s = Math.sin(h);
    // avanti = (cos h, sin h), destra = (-sin h, cos h)
    return {
      x: at.x + (c * q.x - s * q.z) * this.S,
      y: at.y + (s * q.x + c * q.z) * this.S,
      z: (at.z ?? 0) + q.y * this.S,
    };
  }

  // Direzione in avanti sul piano.
  forward() {
    return { x: Math.cos(this.heading), y: Math.sin(this.heading) };
  }

  currentJoints() {
    return this.joints ?? frameJoints(this.frame);
  }

  update(dt) {
    let target = null;
    let deadzone = 0;
    if (this.move) {
      const m = this.move;
      const dx = m.x - this.x;
      const dy = m.y - this.y;
      const dist = Math.hypot(dx, dy);
      const step = m.speed * dt;
      if (!this.locked && !m.sideStep && dist > 3) target = Math.atan2(dy, dx);
      if (dist <= step) {
        this.x = m.x;
        this.y = m.y;
        this.move = null;
        if (!this.airborne && (RUN_ANIMS.includes(this.anim?.name) || this.anim?.name === m.anim)) this.play(m.rest);
        m.onArrive?.();
      } else {
        this.x += (dx / dist) * step;
        this.y += (dy / dist) * step;
      }
    }
    if (this.locked) target = this.netHeading;
    else if (target === null && this.lookAt && !this.airborne) {
      const dx = this.lookAt.x - this.x;
      const dy = this.lookAt.y - this.y;
      // la palla vicinissima (o in mano) non fa girare
      if (Math.hypot(dx, dy) > 30 * this.S) {
        target = Math.atan2(dy, dx);
        deadzone = LOOK_DEADZONE;
      }
    }
    if (target !== null && dt > 0) {
      let d = target - this.heading;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      if (Math.abs(d) > deadzone || this.turning) {
        // una volta che si gira, arriva fino in fondo
        this.turning = Math.abs(d) > 0.02;
        const turn = TURN_SPEED * dt;
        this.heading += Math.abs(d) <= turn ? d : Math.sign(d) * turn;
      }
    }
    if (this.jumpState) {
      const j = this.jumpState;
      j.t += dt;
      const u = Math.min(1, j.t / j.T);
      this.z = j.H * 4 * u * (1 - u);
      if (u >= 1) {
        this.z = 0;
        this.jumpState = null;
        j.onLand?.();
      }
    }
    // attesa: dopo un po' un gesto o due passi
    if (this.idle && !this.move && !this.airborne && !this.locked && this.anim?.name === 'idle') {
      this.idle.t -= dt;
      if (this.idle.t <= 0) this.idleAction();
    }
    // festa e delusione: ogni tanto cambiano gesto
    if (this.chain && !this.move && !this.airborne) {
      this.chain.t -= dt;
      if (this.chain.t <= 0) this.play(this.anim.name, { fade: 0.25 });
    }
    // corsa: quella giusta per la direzione (passi laterali, all'indietro...)
    if (this.move && !this.airborne && RUN_ANIMS.includes(this.anim?.name)) {
      const want = this.runAnim();
      if (want !== this.anim.name) this.play(want, { fade: 0.1 });
    }
    if (this.anim) {
      const a = this.anim;
      const { frames, fps, loop } = a.def;
      a.t += dt * (loop && a.name !== 'run' ? this.tempo : 1);
      const pos = a.t * fps;
      let i = Math.floor(pos);
      let frac = pos - i;
      let next;
      if (loop) {
        i %= frames.length;
        next = (i + 1) % frames.length;
      } else if (i >= frames.length - 1) {
        i = frames.length - 1;
        next = i;
        frac = 0;
        if (a.onEnd && pos >= frames.length) {
          const done = a.onEnd;
          a.onEnd = null;
          done();
        }
      } else {
        next = i + 1;
      }
      this.frame = frames[i];
      let J = blendJoints(frameJoints(frames[i]), frameJoints(frames[next]), frac);
      // passaggio morbido dalla posa di prima
      if (this.fade) {
        const f = this.fade;
        f.t += dt;
        const u = Math.min(1, f.t / f.T);
        J = blendJoints(f.from, J, smooth(u));
        if (u >= 1) this.fade = null;
      }
      this.joints = this.liveArms(J, dt);
    }
    this.render();
    if (this.body) {
      const w = this.watch;
      this.body.update(dt, w ? this.view.toWorld(w.x, w.y, w.z, this.lookWorld) : null);
    }
  }

  // Braccia vive (vedi LIVE): restituisce J con le braccia un po' mosse. Le articolazioni di J possono
  // essere quelle (condivise) dei fotogrammi: non si toccano, si fanno nuove.
  liveArms(J, dt) {
    const mo = this.motion;
    // velocità e accelerazione del corpo (avanti / destra del giocatore) e quanto gira
    if (dt > 0) {
      const c = Math.cos(this.heading);
      const sn = Math.sin(this.heading);
      const dx = (this.x - mo.x) / this.S / dt;
      const dy = (this.y - mo.y) / this.S / dt;
      const vf = dx * c + dy * sn;
      const vr = -dx * sn + dy * c;
      const k = Math.min(1, dt * 10);
      mo.af += ((vf - mo.vf) / dt - mo.af) * k;
      mo.ar += ((vr - mo.vr) / dt - mo.ar) * k;
      mo.vf = vf;
      mo.vr = vr;
      let dh = this.heading - mo.h;
      dh = Math.atan2(Math.sin(dh), Math.cos(dh));
      mo.turn += (dh / dt - mo.turn) * k;
      mo.h = this.heading;
      mo.x = this.x;
      mo.y = this.y;
      mo.t += dt * this.tempo;
    }
    const name = this.anim?.name;
    const key = this.anim?.key;
    const want = LIVE[name] ?? (name?.startsWith('f') ? LIVE.fidget : 0);
    // si accende piano, si spegne in fretta (prima di un colpo le braccia tornano subito precise)
    this.live += (want - this.live) * Math.min(1, dt * (want < this.live ? 12 : 4));
    const gripWant = GRIP[key] ?? GRIP[name] ?? 0;
    this.grip += (gripWant - this.grip) * Math.min(1, dt * 8);
    const amp = this.live;
    const t = mo.t;
    const ph = this.phase;
    const clamp = (v) => Math.max(-INERTIA.max, Math.min(INERTIA.max, v));
    // inerzia: accelerando in avanti le braccia restano indietro; girandosi restano fuori dalla curva
    const lagSwing = clamp(-mo.af * INERTIA.acc);
    const lagOut = clamp(mo.ar * INERTIA.acc * 0.6);
    const lagTurn = clamp(-mo.turn * INERTIA.turn);
    const out = { ...J };
    const wrist = {};
    for (const [key2, side, i] of [['armF', 1, 0], ['armB', -1, 4]]) {
      const sp = this.springs[key2 === 'armF' ? 'F' : 'B'];
      const swingT = amp * (SWAY.swing * Math.sin(t * 1.1 + ph[i]) + SWAY.swing2 * Math.sin(t * 2.3 + ph[i + 1])) + amp * lagSwing;
      const outT = amp * (SWAY.out * Math.sin(t * 0.8 + ph[i + 2])) + amp * (lagOut * side + lagTurn * side);
      // molla: le braccia arrivano dove dovrebbero con un po' di ritardo e un piccolo rimbalzo
      if (dt > 0) {
        sp.v += ((swingT - sp.s) * SPRING.k - sp.v * SPRING.damp) * dt;
        sp.s += sp.v * dt;
        sp.w += ((outT - sp.o) * SPRING.k - sp.w * SPRING.damp) * dt;
        sp.o += sp.w * dt;
      }
      const elbow = amp * SWAY.elbow * (0.5 + 0.5 * Math.sin(t * 1.4 + ph[i + 3]));
      // il polso si piega un po' a riposo e segue (in ritardo) il movimento del braccio
      wrist[key2] = amp * (WRIST + 0.12 * Math.sin(t * 1.7 + ph[i + 3]) - sp.v * 0.004);
      if (amp < 0.01) continue;
      out[key2] = swingArm(J[key2], sp.s, -sp.o * side, elbow);
    }
    out.wristF = wrist.armF;
    out.wristB = wrist.armB;
    out.grip = this.grip;
    return out;
  }

  // Dove sta la palla nello spazio del giocatore (x avanti, y su, z destra), per girare la testa.
  ballLocal() {
    const w = this.watch;
    if (!w) return null;
    const dx = (w.x - this.x) / this.S;
    const dy = (w.y - this.y) / this.S;
    const c = Math.cos(this.heading);
    const s = Math.sin(this.heading);
    return this.lookLocal.set(dx * c + dy * s, (w.z - this.z) / this.S, -dx * s + dy * c);
  }

  // Mette i pezzi del corpo al loro posto per la posa di adesso.
  applyPose(J) {
    const { x: X, y: Y, z: Z, m } = temps(this.THREE);
    for (const { spec, mesh } of this.parts) {
      if (spec.type === 'ball') {
        const p = spec.at(J);
        mesh.position.set(p.x, p.y, p.z);
        continue;
      }
      const [a, b] = spec.ends(J);
      const len = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z) || 0.01;
      Y.set(b.x - a.x, b.y - a.y, b.z - a.z).divideScalar(len);
      // l'asse "di lato" del pezzo resta il più possibile verso destra
      Z.set(0, 0, 1).addScaledVector(Y, -Y.z);
      if (Z.lengthSq() < 1e-4) Z.set(1, 0, 0);
      Z.normalize();
      X.crossVectors(Y, Z);
      m.makeBasis(X, Y, Z);
      mesh.quaternion.setFromRotationMatrix(m);
      mesh.position.set((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
      if (spec.shiftX) mesh.position.addScaledVector(X, spec.shiftX);
      mesh.scale.set(spec.oval?.x ?? 1, len, spec.oval?.z ?? 1);
    }
  }

  render() {
    const J = this.currentJoints();
    this.view.toWorld(this.x, this.y, this.z, this.group.position);
    // in avanti (asse x del gruppo) = (cos h, 0, sin h) nel mondo
    this.group.rotation.y = -this.heading;
    const k = Math.max(0.5, 1 - this.z / (80 * this.S));
    this.view.toWorld(this.x, this.y, 0, this.shadow.position).setY(0.3);
    this.shadow.scale.set(k, 1, k);
    this.view.toWorld(this.x, this.y, 0, this.teamRing.position).setY(0.35);
    this.teamRing.scale.set(k, 1, k);
    if (this.body) {
      // la testa segue la palla, quindi la posa si rifà a ogni fotogramma
      this.body.pose(J, this.ballLocal());
      return;
    }
    if (J !== this.applied) {
      this.applyPose(J);
      this.applied = J;
    }
    this.head.position.set(J.neck.x, J.neck.y, J.neck.z);
    // la faccia (disegnata di tre quarti, verso destra) guarda dalla parte in cui va il giocatore sullo
    // schermo; se va dritto verso la rete (o verso la telecamera), guarda dalla parte della palla
    const c = Math.cos(this.heading);
    let flip = this.flipped;
    if (Math.abs(c) > 0.35) flip = c < 0;
    else if (this.lookAt && Math.abs(this.lookAt.x - this.x) > 12 * this.S) flip = this.lookAt.x < this.x;
    if (flip !== this.flipped) {
      this.flipped = flip;
      this.head.material.map = flip ? this.faces.flipped : this.faces.normal;
      this.head.center.x = flip ? 1 - this.headCenter : this.headCenter;
    }
  }

  setVisible(visible) {
    this.group.visible = visible;
    this.shadow.visible = visible;
    this.teamRing.visible = visible;
    return this;
  }

  destroy() {
    this.view.world.remove(this.group);
    this.view.world.remove(this.shadow);
    this.view.world.remove(this.teamRing);
    this.head?.material.dispose();
    this.jerseyMat?.dispose();
    this.jerseyMap?.dispose();
  }
}
