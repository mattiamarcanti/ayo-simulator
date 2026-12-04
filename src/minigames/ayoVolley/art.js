// Disegni di Ayo Volley, fatti nel codice: il corpo dei giocatori con tutte le animazioni,
// il pallone e il campo visto dall'alto. Le facce sono a parte (characters.js) e vanno sopra al corpo:
// il corpo è uguale per tutti, cambia solo la faccia (e la divisa della squadra).
//
// Il corpo è uno scheletro (busto, braccia, gambe) con proporzioni umane: le gambe sono circa una volta
// e mezza il busto, le braccia un po' più lunghe del busto. Ogni pezzo è un "cilindro" che si assottiglia
// (coscia più grossa del polpaccio, braccio più grosso dell'avambraccio), ombreggiato con la luce
// dall'alto a sinistra e con un contorno scuro che lo stacca da quello che c'è dietro.
//
// Le animazioni sono fatte di pose chiave (KEYS): i fotogrammi in mezzo si calcolano da soli,
// così i movimenti sono fluidi. Gli angoli sono in gradi: 0 = verso il basso, 90 = in avanti,
// 180 = verso l'alto, -90 = indietro. Il corpo guarda a destra (a sinistra si specchia).
import { PixelCanvas, makeRng, makeSheet } from '../../pixel.js';

const OUT = '#1b1326'; // contorno esterno
const LINE = '#2b1d2b'; // contorno interno (braccio davanti al busto...)

// Colori: ogni materiale ha base, ombra e luce. "far" = la parte del corpo più lontana (più scura).
const SKIN = { base: '#f4b37f', shade: '#d38b5b', light: '#ffd2a4' };
const SKIN_FAR = { base: '#dc9d6a', shade: '#b8744a', light: '#eab688' };
const SOCK = { base: '#f4f4f4', shade: '#c8ccd8', light: '#ffffff' };
const SOCK_FAR = { base: '#d6dae4', shade: '#aab2c0', light: '#e8ecf4' };
const SHOE = { base: '#f0f0f0', shade: '#8a93a6', light: '#ffffff' };
const SHOE_FAR = { base: '#c8ccd8', shade: '#6e7488', light: '#e0e4ec' };

const mat = (base, shade, light) => ({ base, shade, light });
// colori del corpo in 3D (Player3D.js)
export const BODY_COLORS = { skin: SKIN.base, sock: SOCK.base, shoe: SHOE.base, sole: '#3a3a48' };

// Divise delle due squadre
export const KITS = {
  home: {
    jersey: mat('#3a7fd0', '#2a5fa8', '#6aa8ec'),
    jerseyFar: mat('#2f6bb4', '#234e8a', '#4a8ad0'),
    shorts: mat('#1f2f5a', '#141f3e', '#34497e'),
    shortsFar: mat('#18264a', '#0f1830', '#263a66'),
    trim: '#ffd23f',
  },
  away: {
    jersey: mat('#e04a3a', '#a8352a', '#ff7a5a'),
    jerseyFar: mat('#c03e30', '#8a2a22', '#e05a48'),
    shorts: mat('#2a2a38', '#18181f', '#44445c'),
    shortsFar: mat('#202030', '#121218', '#363648'),
    trim: '#ffffff',
  },
  // spiaggia: canottiera senza maniche, pantaloncini colorati e piedi scalzi
  homeBeach: {
    jersey: mat('#4ec8ff', '#2f8fd0', '#9ae4ff'),
    jerseyFar: mat('#3aaee6', '#2478b0', '#7ad0f4'),
    shorts: mat('#ffd23f', '#d8a420', '#fff08a'),
    shortsFar: mat('#e8bc30', '#b88a18', '#f8de6a'),
    trim: '#ffffff',
    sleeveless: true,
    barefoot: true,
  },
  awayBeach: {
    jersey: mat('#ff6a8a', '#d04466', '#ffa0b8'),
    jerseyFar: mat('#e85878', '#b03a58', '#f88aa4'),
    shorts: mat('#f4f4f4', '#c8ccd8', '#ffffff'),
    shortsFar: mat('#d8dce6', '#aab2c0', '#eceff4'),
    trim: '#ffd23f',
    sleeveless: true,
    barefoot: true,
  },
};

// Divisa di una squadra ('home' o 'away') sul campo 'indoor' o 'beach'.
export const kitFor = (team, mode) => (mode === 'beach' ? `${team}Beach` : team);

// Misure del corpo in pixel (la testa, a parte, è 26×30)
const TORSO = 19; // dall'anca alla base del collo
const UPPER = 12;
const FORE = 11;
const THIGH = 15;
const SHIN = 15;
const FOOT = 5;
export const FRAME_W = 88;
export const FRAME_H = 80;
// punto tra i piedi: l'origine dello sprite. Deve stare al centro in orizzontale,
// altrimenti specchiando lo sprite (giocatore girato a sinistra) il corpo si staccherebbe dalla testa.
export const FEET = { x: FRAME_W / 2, y: 77 };
const FPS = 15; // fotogrammi al secondo con cui si campionano le animazioni

// ------------------------------------------------------------------ pose chiave
// legF/legB: gamba davanti e dietro [coscia, piega del ginocchio (negativa = indietro)].
// armF/armB: braccio davanti e dietro [braccio, piega del gomito (positiva = in avanti/su)].
// lean: busto in avanti. air: in aria (il salto vero lo fa il gioco spostando lo sprite).
// armOver: il braccio davanti passa davanti alla faccia (mani alzate). toeF/toeB: piedi in punta.
const KEYS = {
  // attesa: in piedi, ginocchia appena piegate, braccia avanti pronte
  READY: { lean: 6, legF: [16, -26], legB: [-4, -20], armF: [20, 52], armB: [12, 56] },
  READY2: { lean: 7, legF: [18, -31], legB: [-3, -25], armF: [22, 50], armB: [14, 54] },
  STAND: { lean: 2, legF: [6, -4], legB: [-6, -4], armF: [70, 60], armB: [58, 66] },
  // bagher: braccia tese e unite davanti, gambe che spingono
  BUMP_PREP: { joined: true, lean: 16, legF: [34, -64], legB: [6, -54], armF: [30, 0], armB: [28, 0] },
  BUMP_HIT: { joined: true, lean: 10, legF: [22, -38], legB: [-2, -30], armF: [52, 0], armB: [50, 0] },
  BUMP_FOLLOW: { joined: true, lean: 5, legF: [12, -12], legB: [-6, -10], armF: [80, 0], armB: [78, 0] },
  // palleggio: mani davanti alla fronte, poi tutto il corpo si distende verso l'alto
  SET_PREP: { joined: true, lean: 3, legF: [22, -40], legB: [2, -32], armF: [146, 30], armB: [140, 30], armOver: true },
  SET_HIT: { joined: true, lean: 1, legF: [10, -12], legB: [-4, -10], armF: [160, 14], armB: [154, 14], armOver: true },
  SET_FOLLOW: { joined: true, lean: 0, legF: [4, -2], legB: [-6, -2], armF: [172, 2], armB: [166, 2], armOver: true, toeF: 40, toeB: 40 },
  // schiacciata: carica con le braccia indietro, salto, braccio ad arco, colpo, chiusura
  SPIKE_LOAD: { lean: 20, legF: [40, -76], legB: [10, -62], armF: [-70, 12], armB: [-62, 12] },
  AIR_UP: { air: true, lean: 3, legF: [18, -30], legB: [-6, -22], armF: [158, 4], armB: [150, 4], armOver: true, toeF: 40, toeB: 40 },
  AIR_COCK: { air: true, lean: -8, legF: [6, -58], legB: [-14, -46], armF: [205, 85], armB: [148, 0], toeF: 40, toeB: 40 },
  HIT: { air: true, lean: 6, legF: [20, -40], legB: [-2, -30], armF: [156, 4], armB: [62, 20], armOver: true, toeF: 40, toeB: 40 },
  FOLLOW: { air: true, lean: 14, legF: [26, -46], legB: [4, -34], armF: [44, 0], armB: [12, 30], toeF: 50, toeB: 50 },
  LAND: { lean: 12, legF: [32, -60], legB: [8, -50], armF: [24, 30], armB: [14, 30] },
  // battuta: lancio con una mano, l'altro braccio carico, colpo e chiusura
  TOSS: { lean: 0, legF: [12, -6], legB: [-10, -6], armF: [210, 92], armB: [128, 0] },
  SERVE_HIT: { lean: 5, legF: [18, -8], legB: [-16, -14], armF: [156, 4], armB: [82, 12], armOver: true, toeB: 50 },
  SERVE_FOLLOW: { lean: 10, legF: [20, -10], legB: [-20, -20], armF: [66, 0], armB: [20, 20], toeB: 40 },
  DIVE: { lean: 60, legF: [-10, -20], legB: [-32, -26], armF: [96, 0], armB: [94, 0] },
  CHEER: { air: true, lean: 0, legF: [20, -40], legB: [-6, -30], armF: [146, 30], armB: [206, -20], armOver: true, toeF: 40, toeB: 40 },
  CHEER2: { lean: 0, legF: [6, -4], legB: [-6, -4], armF: [152, 24], armB: [198, -14], armOver: true },
  SAD: { lean: 12, legF: [6, -6], legB: [-6, -6], armF: [6, 0], armB: [-2, 0] },
};

// Corsa: otto fotogrammi calcolati. La coscia oscilla avanti e indietro, il ginocchio si piega
// quando la gamba torna in avanti, le braccia vanno al contrario delle gambe.
function runPose(phase) {
  const leg = (q) => [30 * Math.sin(q), -(10 + 80 * Math.max(0, Math.cos(q)) ** 1.3)];
  const arm = (q) => [10 - 40 * Math.sin(q), 80];
  return { lean: 7, legF: leg(phase), legB: leg(phase + Math.PI), armF: arm(phase + Math.PI), armB: arm(phase) };
}

// Animazioni: pose chiave con il tempo (secondi) in cui vanno raggiunte.
const ANIM_DEFS = {
  idle: { keys: [['READY', 0], ['READY2', 0.5], ['READY', 1]], loop: true, fps: 6 },
  run: { run: 8, loop: true, fps: 14 },
  hold: { keys: [['STAND', 0]] },
  bumpPrep: { keys: [['READY', 0], ['BUMP_PREP', 0.12]] },
  bump: { keys: [['BUMP_PREP', 0], ['BUMP_HIT', 0.08], ['BUMP_FOLLOW', 0.26]] },
  setPrep: { keys: [['READY', 0], ['SET_PREP', 0.14]] },
  set: { keys: [['SET_PREP', 0], ['SET_HIT', 0.08], ['SET_FOLLOW', 0.24]] },
  spikeLoad: { keys: [['READY', 0], ['SPIKE_LOAD', 0.1]] },
  spikeAir: { keys: [['SPIKE_LOAD', 0], ['AIR_UP', 0.1], ['AIR_COCK', 0.26]] },
  spikeHit: { keys: [['AIR_COCK', 0], ['HIT', 0.06], ['FOLLOW', 0.22]] },
  land: { keys: [['FOLLOW', 0], ['LAND', 0.08], ['READY', 0.4]] },
  serveToss: { keys: [['STAND', 0], ['TOSS', 0.3]] },
  serveHit: { keys: [['TOSS', 0], ['SERVE_HIT', 0.1], ['SERVE_FOLLOW', 0.3]] },
  dive: { keys: [['READY', 0], ['DIVE', 0.14]] },
  cheer: { keys: [['CHEER2', 0], ['CHEER', 0.25], ['CHEER2', 0.5]], loop: true, fps: 8 },
  sad: { keys: [['READY', 0], ['SAD', 0.25]] },
  jump: { keys: [['AIR_UP', 0]] },
};

const smooth = (u) => u * u * (3 - 2 * u);

// Angolo del piede: quello della posa se c'è, altrimenti in piano se la tibia è dritta,
// in punta se è indietro, a tallone se è avanti.
function footAngle(pose, side) {
  const given = pose[`toe${side}`];
  if (given !== undefined) return given;
  const [t, k] = pose[`leg${side}`];
  return Math.max(40, Math.min(120, t + k + 90));
}
const lerpN = (a, b, u) => a + (b - a) * u;

// Posa a metà tra due pose chiave.
function blend(a, b, u) {
  const v = smooth(u);
  const pair = (p, q) => [lerpN(p[0], q[0], v), lerpN(p[1], q[1], v)];
  const pick = u < 0.5 ? a : b;
  return {
    lean: lerpN(a.lean, b.lean, v),
    legF: pair(a.legF, b.legF),
    legB: pair(a.legB, b.legB),
    armF: pair(a.armF, b.armF),
    armB: pair(a.armB, b.armB),
    toeF: lerpN(footAngle(a, 'F'), footAngle(b, 'F'), v),
    toeB: lerpN(footAngle(a, 'B'), footAngle(b, 'B'), v),
    air: pick.air,
    armOver: pick.armOver,
    joined: pick.joined,
  };
}

function sampleAnim(def) {
  if (def.run) return Array.from({ length: def.run }, (_, i) => runPose((i / def.run) * Math.PI * 2));
  const keys = def.keys;
  if (keys.length === 1) return [KEYS[keys[0][0]]];
  const fps = def.fps ?? FPS;
  const total = keys[keys.length - 1][1];
  const count = def.loop ? Math.round(total * fps) : Math.floor(total * fps) + 1;
  const poses = [];
  for (let i = 0; i < count; i++) {
    const t = Math.min(total, i / fps);
    let k = 0;
    while (k < keys.length - 2 && t > keys[k + 1][1]) k += 1;
    const [n0, t0] = keys[k];
    const [n1, t1] = keys[k + 1];
    poses.push(blend(KEYS[n0], KEYS[n1], t1 > t0 ? (t - t0) / (t1 - t0) : 1));
  }
  if (!def.loop) poses[poses.length - 1] = KEYS[keys[keys.length - 1][0]];
  return poses;
}

// ------------------------------------------------------------------ scheletro

const rad = (a) => (a * Math.PI) / 180;
const step = (p, a, len) => ({ x: p.x + Math.sin(rad(a)) * len, y: p.y + Math.cos(rad(a)) * len });
const lerp = (a, b, t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });

function joints(pose, hip) {
  const up = 180 - pose.lean;
  const neck = step(hip, up, TORSO);
  const chest = step(hip, up, TORSO - 6);
  const shoulder = step(hip, up, TORSO - 3);
  // vista di tre quarti: la spalla e l'anca davanti sono un po' più avanti di quelle dietro
  const sh = { F: { x: shoulder.x + 1.5, y: shoulder.y }, B: { x: shoulder.x - 2.5, y: shoulder.y - 0.5 } };
  const hp = { F: { x: hip.x + 0.5, y: hip.y }, B: { x: hip.x - 1.5, y: hip.y - 0.5 } };
  const leg = (side) => {
    const [t, k] = pose[`leg${side}`];
    const knee = step(hp[side], t, THIGH);
    const ankle = step(knee, t + k, SHIN);
    const foot = footAngle(pose, side);
    return { hip: hp[side], knee, ankle, toe: step(ankle, foot, FOOT), heel: step(ankle, foot + 180, 1.5) };
  };
  const arm = (side) => {
    const [s, e] = pose[`arm${side}`];
    const elbow = step(sh[side], s, UPPER);
    return { shoulder: sh[side], elbow, hand: step(elbow, s + e, FORE) };
  };
  return { hip, neck, chest, shoulder, up, legF: leg('F'), legB: leg('B'), armF: arm('F'), armB: arm('B') };
}

// L'anca a terra: il punto più basso dei piedi tocca il suolo. In aria resta dove sarebbe da in piedi.
function skeleton(pose) {
  const lowest = (j) => Math.max(...[j.legF, j.legB].flatMap((l) => [l.ankle.y + 2, l.toe.y + 1.5, l.heel.y + 1.5]));
  const rel = joints(pose, { x: 0, y: 0 });
  const stand = joints(KEYS.STAND, { x: 0, y: 0 });
  const hipY = FEET.y - (pose.air ? lowest(stand) : lowest(rel));
  return joints(pose, { x: FEET.x - pose.lean * 0.1, y: hipY });
}

// ------------------------------------------------------------------ disegno

// Cilindro che si assottiglia da a (raggio ra) a b (raggio rb), ombreggiato con la luce in alto a sinistra.
function capsule(p, a, b, ra, rb, m) {
  const minX = Math.floor(Math.min(a.x - ra, b.x - rb)) - 1;
  const maxX = Math.ceil(Math.max(a.x + ra, b.x + rb)) + 1;
  const minY = Math.floor(Math.min(a.y - ra, b.y - rb)) - 1;
  const maxY = Math.ceil(Math.max(a.y + ra, b.y + rb)) + 1;
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len2 = dx * dx + dy * dy || 1e-6;
  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      const cx = x + 0.5;
      const cy = y + 0.5;
      const t = Math.max(0, Math.min(1, ((cx - a.x) * dx + (cy - a.y) * dy) / len2));
      const ox = cx - (a.x + dx * t);
      const oy = cy - (a.y + dy * t);
      const r = ra + (rb - ra) * t;
      const d = Math.hypot(ox, oy);
      if (d > r) continue;
      const light = (ox * -0.55 + oy * -0.83) / Math.max(r, 0.8);
      p.px(x, y, light > 0.4 ? m.light : light < -0.3 ? m.shade : m.base);
    }
  }
}

const flat = (c) => ({ base: c, shade: c, light: c });

// Disegna un pezzo fatto di più cilindri: prima il contorno (tutti un pixel più grossi), poi i colori.
function part(p, pieces, outline = true) {
  if (outline) for (const [a, b, ra, rb] of pieces) capsule(p, a, b, ra + 1, rb + 1, flat(LINE));
  for (const [a, b, ra, rb, m] of pieces) capsule(p, a, b, ra, rb, m);
}

function drawLeg(p, leg, kit, near) {
  const skin = near ? SKIN : SKIN_FAR;
  const sock = near ? SOCK : SOCK_FAR;
  const shorts = near ? kit.shorts : kit.shortsFar;
  const shoe = near ? SHOE : SHOE_FAR;
  if (kit.barefoot) {
    // a piedi nudi: niente calzini né scarpe
    part(p, [
      [leg.hip, leg.knee, 3.6, 2.9, skin],
      [leg.knee, leg.ankle, 2.9, 1.9, skin],
      [leg.hip, lerp(leg.hip, leg.knee, 0.4), 4.1, 3.7, shorts],
      [leg.heel, leg.toe, 1.9, 1.4, skin],
    ], false);
    return;
  }
  part(p, [
    [leg.hip, leg.knee, 3.6, 2.9, skin],
    [leg.knee, leg.ankle, 2.9, 1.9, skin],
    [lerp(leg.knee, leg.ankle, 0.82), leg.ankle, 2.0, 1.9, sock],
    [leg.hip, lerp(leg.hip, leg.knee, 0.45), 4.1, 3.7, shorts],
    [leg.heel, leg.toe, 2.1, 1.8, shoe],
  ], false);
  // suola scura e striscia colorata sulla scarpa
  p.px(Math.round(leg.toe.x), Math.round(leg.toe.y + 1), '#3a3a48').px(Math.round(leg.heel.x), Math.round(leg.heel.y + 1), '#3a3a48');
  if (near) p.px(Math.round((leg.heel.x + leg.toe.x) / 2), Math.round((leg.heel.y + leg.toe.y) / 2), kit.trim);
}

// Il braccio davanti ha il contorno scuro: così si stacca dal busto quando ci passa sopra.
function drawArm(p, arm, kit, near) {
  const skin = near ? SKIN : SKIN_FAR;
  const jersey = near ? kit.jersey : kit.jerseyFar;
  const cuff = lerp(arm.shoulder, arm.elbow, 0.45);
  const pieces = [
    [arm.shoulder, arm.elbow, 2.9, 2.3, skin],
    [arm.elbow, arm.hand, 2.3, 1.8, skin],
    [arm.hand, arm.hand, 2.3, 2.3, skin],
  ];
  if (!kit.sleeveless) pieces.push([arm.shoulder, cuff, 3.6, 3.1, jersey]);
  part(p, pieces, near);
}

function drawTorso(p, j, kit) {
  const waist = step(j.hip, j.up + 180, 2);
  part(p, [
    [j.hip, j.chest, 5.2, 6.6, kit.jersey],
    [j.armB.shoulder, j.armF.shoulder, 3.9, 3.9, kit.jersey],
    [waist, step(j.hip, j.up, 1), 5.1, 5.0, kit.shorts],
  ], false);
  // collo e colletto
  capsule(p, step(j.neck, j.up, -1.5), step(j.neck, j.up, 2.5), 2.4, 2.3, SKIN);
  capsule(p, step(j.neck, j.up, -2.2), step(j.neck, j.up, -0.8), 2.9, 2.9, flat(kit.trim));
  // fascia chiara sul fianco della maglia
  capsule(p, step(j.hip, j.up, 3), step(j.hip, j.up, TORSO - 7), 0.6, 0.6, flat(kit.jersey.light));
}

// layer 'body': tutto tranne il braccio davanti quando passa davanti alla faccia;
// layer 'over': solo quel braccio, che si disegna sopra la testa.
function drawPose(p, pose, kit, layer) {
  const j = skeleton(pose);
  if (layer === 'over') {
    if (pose.armOver) drawArm(p, j.armF, kit, true);
    return;
  }
  drawArm(p, j.armB, kit, false);
  drawLeg(p, j.legB, kit, false);
  drawTorso(p, j, kit);
  drawLeg(p, j.legF, kit, true);
  if (!pose.armOver) drawArm(p, j.armF, kit, true);
}

// ------------------------------------------------------------------ fotogrammi

const FRAMES = []; // tutte le pose campionate, nell'ordine dei fotogrammi
export const ANIMS = {};
for (const [name, def] of Object.entries(ANIM_DEFS)) {
  const poses = sampleAnim(def);
  ANIMS[name] = { frames: poses.map((pose) => FRAMES.push(pose) - 1), fps: def.fps ?? FPS, loop: Boolean(def.loop) };
}

const pointsOf = (pose) => {
  const j = skeleton(pose);
  const rel = (q) => ({ x: q.x - FEET.x, y: q.y - FEET.y });
  return { neck: rel(j.neck), handF: rel(j.armF.hand) };
};
// Collo e mano davanti di ogni fotogramma (rispetto ai piedi) e delle pose chiave (per sapere dove colpire).
export const FRAME_POINTS = FRAMES.map(pointsOf);
export const POSE_POINTS = Object.fromEntries(Object.entries(KEYS).map(([name, pose]) => [name, pointsOf(pose)]));

// Tutte le articolazioni di ogni fotogramma (rispetto ai piedi): servono al corpo in 3D (Player3D.js).
// joined: le mani sono unite (bagher e palleggio); air: è in aria (i piedi non toccano terra).
function jointsOf(pose) {
  const j = skeleton(pose);
  const r = (q) => ({ x: q.x - FEET.x, y: q.y - FEET.y });
  const leg = (l) => ({ hip: r(l.hip), knee: r(l.knee), ankle: r(l.ankle), toe: r(l.toe), heel: r(l.heel) });
  const arm = (a) => ({ shoulder: r(a.shoulder), elbow: r(a.elbow), hand: r(a.hand) });
  return {
    hip: r(j.hip), chest: r(j.chest), neck: r(j.neck),
    legF: leg(j.legF), legB: leg(j.legB), armF: arm(j.armF), armB: arm(j.armB),
    joined: Boolean(pose.joined),
    air: Boolean(pose.air),
  };
}
export const FRAME_JOINTS = FRAMES.map(jointsOf);
export const POSE_JOINTS = Object.fromEntries(Object.entries(KEYS).map(([name, pose]) => [name, jointsOf(pose)]));

export const bodyKey = (kit) => `volley:body:${kit}`;
export const armKey = (kit) => `volley:arm:${kit}`;

// Foglio di fotogrammi a griglia (in una riga sola sarebbe troppo largo per i telefoni).
const COLS = 12;
function makeGrid(scene, key, draw) {
  if (scene.textures.exists(key)) return;
  const rows = Math.ceil(FRAMES.length / COLS);
  const sheet = document.createElement('canvas');
  sheet.width = COLS * FRAME_W;
  sheet.height = rows * FRAME_H;
  const ctx = sheet.getContext('2d');
  FRAMES.forEach((pose, i) => {
    const p = new PixelCanvas(FRAME_W, FRAME_H);
    draw(p, pose);
    p.outline(OUT);
    ctx.drawImage(p.canvas, (i % COLS) * FRAME_W, Math.floor(i / COLS) * FRAME_H);
  });
  const texture = scene.textures.addCanvas(key, sheet);
  FRAMES.forEach((_, i) => texture.add(i, 0, (i % COLS) * FRAME_W, Math.floor(i / COLS) * FRAME_H, FRAME_W, FRAME_H));
}

// Disegna le divise `kits` (di solito quelle del campo scelto: disegnarle tutte richiede un attimo).
export function createVolleyTextures(scene, kits = ['home', 'away']) {
  for (const kit of kits) {
    makeGrid(scene, bodyKey(kit), (p, pose) => drawPose(p, pose, KITS[kit], 'body'));
    makeGrid(scene, armKey(kit), (p, pose) => drawPose(p, pose, KITS[kit], 'over'));
  }
  drawBall(scene);
  drawIcon(scene);
  makeSheet(scene, 'volley:arrow', 11, 8, 1, (p) => p.poly([[1, 1], [10, 1], [5.5, 7]], '#ffd23f'), { outline: OUT });
  makeSheet(scene, 'volley:dot', 3, 3, 1, (p) => p.rect(0, 0, 3, 3, '#ffffff'));
}

// Pallone a spicchi gialli e blu che gira (4 fotogrammi).
function drawBall(scene) {
  const colors = ['#ffd23f', '#2f6fd6', '#f4f4f4'];
  makeSheet(scene, 'volley:ball', 13, 13, 4, (p, i) => {
    for (let y = 0; y < 13; y++) {
      for (let x = 0; x < 13; x++) {
        const dx = x - 6;
        const dy = y - 6;
        if (dx * dx + dy * dy > 30) continue;
        const a = Math.atan2(dy, dx) + (i * Math.PI) / 6 + dx * 0.12;
        const k = Math.floor(((a + Math.PI * 4) / ((Math.PI * 2) / 3)) % 3);
        p.px(x, y, colors[k]);
      }
    }
    p.px(4, 3, '#ffffff').px(3, 4, '#ffffff');
  }, { outline: OUT });
}

// Icona della card nella Home: pallone sopra la rete in un palazzetto.
function drawIcon(scene) {
  makeSheet(scene, 'volley:icon', 36, 36, 1, (p) => {
    p.rect(0, 0, 36, 24, '#2a2350').rect(0, 18, 36, 6, '#3a2f6a');
    p.rect(0, 24, 36, 12, '#d9833a').rect(6, 24, 24, 12, '#2f6fd6').rect(0, 24, 36, 1, '#f4f4f4');
    p.rect(17, 10, 2, 16, '#c8ccd8');
    for (let y = 11; y < 18; y += 2) p.rect(15, y, 6, 1, '#f4f4f4');
    p.rect(14, 9, 8, 2, '#ffffff');
    p.circle(26, 7, 5, '#ffd23f').rect(24, 3, 2, 9, '#2f6fd6').px(24, 5, '#ffffff');
    p.rect(6, 26, 1, 10, '#f4f4f4').rect(29, 26, 1, 10, '#f4f4f4');
  });
}

// ------------------------------------------------------------------ campo visto dall'alto

// Pavimento del palazzetto con il campo, per lo schermo W × L.panelTop.
// L: misure dalla scena (courtLeft/Right/Top/Bottom, netY, half).
export function createCourt(scene, L, mode = 'indoor') {
  if (mode === 'beach') return createBeach(scene, L);
  const key = `volley:court:${L.W}x${L.panelTop}x${L.courtTop}x${L.courtLeft}`;
  if (scene.textures.exists(key)) return key;
  const { W } = L;
  const H = L.panelTop;
  const p = new PixelCanvas(W, H);
  const rng = makeRng(42);

  // parquet a listoni
  for (let y = 0; y < H; y += 6) {
    p.rect(0, y, W, 6, (y / 6) % 2 ? '#b86e32' : '#c47a3a');
    p.rect(0, y + 5, W, 1, '#9a5a28');
    for (let x = rng.int(0, 40); x < W; x += rng.int(30, 70)) p.rect(x, y, 1, 5, '#9a5a28');
  }
  for (let i = 0; i < 400; i++) p.px(rng.int(0, W - 1), rng.int(0, H - 1), rng.pick(['#d08a48', '#a8622c']));

  // zona libera arancione attorno al campo
  const pad = 14;
  const fx = L.courtLeft - pad;
  const fy = L.courtTop - pad - 6;
  const fw = L.courtRight - L.courtLeft + pad * 2;
  const fh = L.courtBottom - L.courtTop + (pad + 6) * 2;
  p.rect(fx - 2, fy - 2, fw + 4, fh + 4, '#7a4420');
  p.rect(fx, fy, fw, fh, '#e08a3c');
  for (let y = fy; y < fy + fh; y += 4) p.rect(fx, y, fw, 1, '#d8823a');

  // campo blu a fasce, con le righe
  const cw = L.courtRight - L.courtLeft;
  const ch = L.courtBottom - L.courtTop;
  p.rect(L.courtLeft, L.courtTop, cw, ch, '#2f6fd6');
  for (let y = L.courtTop; y < L.courtBottom; y += 16) p.rect(L.courtLeft, y, cw, 8, '#2c68cc');
  const line = '#f4f4f4';
  p.rect(L.courtLeft - 1, L.courtTop - 1, cw + 2, 2, line).rect(L.courtLeft - 1, L.courtBottom - 1, cw + 2, 2, line);
  p.rect(L.courtLeft - 1, L.courtTop - 1, 2, ch + 2, line).rect(L.courtRight - 1, L.courtTop - 1, 2, ch + 2, line);
  p.rect(L.courtLeft, L.netY - 1, cw, 2, line);
  const attack = Math.round(L.half / 3);
  for (const y of [L.netY - attack, L.netY + attack]) {
    for (let x = L.courtLeft; x < L.courtRight; x += 8) p.rect(x, y, 5, 1, '#dfe6f4');
  }
  // ombra della rete sul pavimento
  p.rect(L.courtLeft - 12, L.netY + 2, cw + 24, 3, 'rgba(10,8,30,0.28)');

  // tabelloni pubblicitari in alto e in basso
  for (const y of [Math.max(0, L.hudBottom), H - 10]) {
    for (let x = 0; x < W; x += 52) {
      const c = rng.pick(['#4ef0ff', '#ffd23f', '#ff4fa0', '#7dff6b', '#e04a3a']);
      p.rect(x + 1, y, 50, 9, '#0c0a1c').rect(x + 5, y + 3, 12 + rng.int(0, 22), 3, c);
    }
  }
  scene.textures.addCanvas(key, p.canvas);
  return key;
}

// Spiaggia: sabbia con le onde dei passi, il mare in alto, ombrelloni ai lati e righe di corda blu.
function createBeach(scene, L) {
  const key = `volley:beach:${L.W}x${L.panelTop}x${L.courtTop}x${L.courtLeft}`;
  if (scene.textures.exists(key)) return key;
  const { W } = L;
  const H = L.panelTop;
  const p = new PixelCanvas(W, H);
  const rng = makeRng(7);
  p.rect(0, 0, W, H, '#ecd08e');
  for (let i = 0; i < 1600; i++) p.px(rng.int(0, W - 1), rng.int(0, H - 1), rng.pick(['#e2c27a', '#f6e0a8', '#d8b46a']));
  // impronte e piccole dune
  for (let i = 0; i < 40; i++) {
    const x = rng.int(0, W - 6);
    const y = rng.int(0, H - 4);
    p.rect(x, y, 3, 2, '#d6b066').rect(x + 3, y + 2, 3, 2, '#d6b066');
  }
  // mare con le onde, sopra al campo
  const shore = Math.max(0, L.courtTop - 40);
  for (let y = 0; y < shore; y += 2) {
    const t = y / Math.max(1, shore);
    p.rect(0, y, W, 2, t < 0.4 ? '#1f7ac8' : t < 0.75 ? '#2f9ae0' : '#5ec0ee');
  }
  for (let x = 0; x < W; x += 1) {
    const wy = shore + Math.round(Math.sin(x / 9) * 2);
    p.rect(x, wy - 2, 1, 3, '#ffffff').rect(x, wy + 1, 1, 2, '#c8b07a');
  }
  for (let i = 0; i < 30; i++) p.rect(rng.int(0, W - 8), rng.int(2, Math.max(3, shore - 6)), rng.int(3, 8), 1, '#9adcf8');
  // ombrelloni e asciugamani ai lati del campo
  const side = (x, y, c1, c2) => {
    p.rect(x - 1, y, 2, 10, '#8a6a44');
    for (let a = 0; a < 8; a++) {
      const c = a % 2 ? c1 : c2;
      p.poly([[x, y], [x + Math.cos((a / 8) * Math.PI * 2) * 11, y + Math.sin((a / 8) * Math.PI * 2) * 6], [x + Math.cos(((a + 1) / 8) * Math.PI * 2) * 11, y + Math.sin(((a + 1) / 8) * Math.PI * 2) * 6]], c);
    }
  };
  side(Math.round(L.courtLeft / 2), Math.round(L.netY - L.half * 0.5), '#ff4f6a', '#ffffff');
  side(Math.round((L.courtRight + W) / 2), Math.round(L.netY + L.half * 0.55), '#3a7fd0', '#ffd23f');
  p.rect(Math.max(2, L.courtLeft - 22), Math.round(L.netY + L.half * 0.4), 14, 26, '#ff9a3c').rect(Math.max(2, L.courtLeft - 22), Math.round(L.netY + L.half * 0.4) + 6, 14, 3, '#ffffff');
  // righe del campo: corde blu
  const cw = L.courtRight - L.courtLeft;
  const ch = L.courtBottom - L.courtTop;
  const rope = '#2f5fae';
  p.rect(L.courtLeft - 1, L.courtTop - 1, cw + 2, 3, rope).rect(L.courtLeft - 1, L.courtBottom - 2, cw + 2, 3, rope);
  p.rect(L.courtLeft - 1, L.courtTop - 1, 3, ch + 2, rope).rect(L.courtRight - 2, L.courtTop - 1, 3, ch + 2, rope);
  for (const [x, y] of [[L.courtLeft, L.courtTop], [L.courtRight, L.courtTop], [L.courtLeft, L.courtBottom], [L.courtRight, L.courtBottom]]) {
    p.rect(x - 3, y - 3, 6, 6, '#ffd23f');
  }
  p.rect(L.courtLeft - 12, L.netY + 2, cw + 24, 3, 'rgba(90,60,20,0.25)');
  scene.textures.addCanvas(key, p.canvas);
  return key;
}
