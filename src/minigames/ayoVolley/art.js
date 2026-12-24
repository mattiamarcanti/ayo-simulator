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
    ring: '#4ec8ff', // cerchio sotto i piedi e nome
  },
  away: {
    jersey: mat('#e04a3a', '#a8352a', '#ff7a5a'),
    jerseyFar: mat('#c03e30', '#8a2a22', '#e05a48'),
    shorts: mat('#2a2a38', '#18181f', '#44445c'),
    shortsFar: mat('#202030', '#121218', '#363648'),
    trim: '#ffffff',
    ring: '#ff5a4a',
  },
  // spiaggia: canottiera senza maniche, pantaloncini colorati e piedi scalzi
  homeBeach: {
    jersey: mat('#4ec8ff', '#2f8fd0', '#9ae4ff'),
    jerseyFar: mat('#3aaee6', '#2478b0', '#7ad0f4'),
    shorts: mat('#ffd23f', '#d8a420', '#fff08a'),
    shortsFar: mat('#e8bc30', '#b88a18', '#f8de6a'),
    trim: '#ffffff',
    ring: '#2a8fff',
    sleeveless: true,
    barefoot: true,
  },
  awayBeach: {
    jersey: mat('#ff6a8a', '#d04466', '#ffa0b8'),
    jerseyFar: mat('#e85878', '#b03a58', '#f88aa4'),
    shorts: mat('#f4f4f4', '#c8ccd8', '#ffffff'),
    shortsFar: mat('#d8dce6', '#aab2c0', '#eceff4'),
    trim: '#ffd23f',
    ring: '#ff3a6a',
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
// legF/legB: gamba destra (F, quella davanti nel disegno) e sinistra [coscia, piega del ginocchio
//   (negativa = indietro), apertura di lato]. wide: apertura di lato di tutte e due (gradi).
// armF/armB: braccio destro (F) e sinistro [braccio, piega del gomito (positiva = in avanti/su),
//   apertura di lato del braccio, apertura di lato dell'avambraccio (negativa = verso il centro)].
// lean: busto in avanti; tilt: busto piegato di lato (+ = verso destra); twist: spalle girate
//   (+ = spalla destra indietro, come quando si carica la schiacciata). shift: anca più avanti dei piedi.
// air: in aria (il salto vero lo fa il gioco spostando il giocatore); lift: in aria, quanto più su
//   (i saltelli della festa). floor: sdraiato, appoggia anche busto, ginocchia e mani (il tuffo).
// joined: mani unite davanti (bagher). armOver: nel disegno 2D il braccio destro passa davanti alla faccia.
// toeF/toeB: angolo dei piedi (0 = punta in giù, 90 = in piano).
// Le aperture di lato, il twist e il tilt servono al 3D: il disegno 2D li ignora.
const KEYS = {
  // --- attesa tranquilla (tra un'azione e l'altra): in piedi, braccia lungo il corpo, e si muovono:
  // spostano il peso da una gamba all'altra, saltellano sulle punte, battono le mani per darsi la carica
  RELAX: { lean: 3, wide: 7, legF: [6, -6], legB: [-6, -4], armF: [6, 14, 15, 9], armB: [2, 12, 15, 9] },
  RELAX_L: { lean: 3, tilt: -3, twist: -5, wide: 8, legF: [10, -18], legB: [-3, -2], armF: [10, 16, 15, 9], armB: [0, 10, 15, 9], toeF: 72 },
  RELAX_R: { lean: 3, tilt: 3, twist: 5, wide: 8, legF: [4, -2], legB: [-8, -18], armF: [2, 10, 15, 9], armB: [8, 16, 15, 9], toeB: 72 },
  HOP_DOWN: { lean: 6, wide: 8, legF: [14, -26], legB: [2, -22], armF: [10, 16, 15, 9], armB: [8, 16, 15, 9] },
  HOP_UP: { air: 1, lift: 3, lean: 4, wide: 7, legF: [6, -8], legB: [-4, -8], armF: [4, 12, 15, 9], armB: [2, 12, 15, 9], toeF: 45, toeB: 45 },
  CLAP_OPEN: { lean: 4, wide: 8, legF: [6, -8], legB: [-6, -6], armF: [38, 70, 14, -18], armB: [36, 72, 14, -18] },
  CLAP: { lean: 5, wide: 8, legF: [6, -8], legB: [-6, -6], armF: [40, 70, 14, -58], armB: [38, 72, 14, -58] },
  BREATH: { lean: 1, wide: 7, legF: [6, -6], legB: [-6, -4], armF: [3, 10, 15, 9], armB: [1, 9, 15, 9] },
  HIPS: { lean: 2, wide: 9, legF: [7, -6], legB: [-7, -5], armF: [-30, 73, 40, -51], armB: [-30, 73, 40, -51] },
  HIPS_L: { lean: 3, tilt: -3, twist: -8, wide: 10, legF: [11, -18], legB: [-4, -3], armF: [-30, 73, 40, -51], armB: [-30, 73, 40, -51], toeF: 72 },
  STRETCH_UP: { lean: -4, wide: 7, legF: [4, -2], legB: [-4, -2], armF: [172, 6, 14, -6], armB: [172, 6, 14, -6], armOver: true },
  STRETCH_UP2: { lean: -7, wide: 7, legF: [3, -1], legB: [-3, -1], armF: [180, 0, 8, -10], armB: [180, 0, 8, -10], armOver: true, toeF: 50, toeB: 50 },
  SIDE_L: { lean: 0, tilt: -15, wide: 10, legF: [6, -6], legB: [-6, -4], armF: [170, 16, 8, -14], armB: [-30, 73, 40, -51], armOver: true },
  SIDE_R: { lean: 0, tilt: 15, wide: 10, legF: [6, -6], legB: [-6, -4], armF: [-30, 73, 40, -51], armB: [170, 16, 8, -14] },
  SHAKE_A: { lean: 4, wide: 8, legF: [6, -6], legB: [-6, -4], armF: [6, 6, 24, 18], armB: [2, 10, 6, -4] },
  SHAKE_B: { lean: 4, wide: 8, legF: [6, -6], legB: [-6, -4], armF: [2, 10, 6, -4], armB: [6, 6, 24, 18] },
  SWING_F: { lean: 6, wide: 8, legF: [12, -16], legB: [-2, -10], armF: [28, 12, 12, 4], armB: [28, 12, 12, 4] },
  SWING_B: { lean: 9, wide: 8, legF: [14, -22], legB: [0, -14], armF: [-38, 8, 12, 4], armB: [-38, 8, 12, 4] },
  LOOK_L: { lean: 2, tilt: -2, twist: -24, wide: 8, legF: [8, -10], legB: [-5, -3], armF: [8, 14, 15, 9], armB: [0, 10, 15, 9] },
  LOOK_R: { lean: 2, tilt: 2, twist: 24, wide: 8, legF: [5, -3], legB: [-8, -10], armF: [0, 10, 15, 9], armB: [8, 14, 15, 9] },
  LEG_UP: { lean: 3, wide: 6, legF: [36, -52], legB: [-4, -2], armF: [4, 14, 18, 9], armB: [2, 12, 18, 9] },
  LEG_BACK: { lean: 5, wide: 6, legF: [-16, -44], legB: [-2, -2], armF: [4, 14, 18, 9], armB: [2, 12, 18, 9] },
  LEG_UP2: { lean: 3, wide: 6, legF: [4, -2], legB: [36, -52], armF: [2, 12, 18, 9], armB: [4, 14, 18, 9] },
  LEG_BACK2: { lean: 5, wide: 6, legF: [2, -2], legB: [-16, -44], armF: [2, 12, 18, 9], armB: [4, 14, 18, 9] },
  SQUAT: { lean: 22, wide: 13, legF: [48, -96], legB: [28, -88], armF: [6, 16, 20, 9], armB: [4, 26, 20, 9] },
  KNEES: { lean: 52, wide: 12, legF: [38, -76], legB: [31, -70], armF: [-2, 4, 2, -2], armB: [-4, 4, 2, -2] },
  KNEES2: { lean: 48, tilt: 3, wide: 12, legF: [36, -72], legB: [30, -68], armF: [0, 4, 2, -2], armB: [-2, 4, 2, -2] },
  CALF: { lean: 2, wide: 7, legF: [4, -2], legB: [-4, -2], armF: [4, 12, 15, 9], armB: [2, 10, 15, 9], toeF: 42, toeB: 42 },
  WIPE_A: { lean: 8, wide: 8, legF: [8, -8], legB: [-6, -6], armF: [14, 22, 4, -14], armB: [12, 24, 4, -14] },
  WIPE_B: { lean: 6, wide: 8, legF: [8, -8], legB: [-6, -6], armF: [4, 8, 15, -10], armB: [2, 10, 15, -10] },
  // --- pronti a ricevere (quando l'avversario batte) e difesa bassa: gambe piegate, braccia sciolte giù
  READY: { lean: 18, wide: 11, legF: [22, -42], legB: [2, -36], armF: [4, 16, 16, 9], armB: [2, 16, 16, 9] },
  READY_SWAY: { lean: 20, tilt: 4, twist: 5, wide: 12, legF: [26, -50], legB: [4, -40], armF: [8, 16, 18, 9], armB: [0, 16, 15, 9] },
  READY_SWAY2: { lean: 19, tilt: -4, twist: -5, wide: 12, legF: [20, -38], legB: [6, -46], armF: [0, 16, 15, 9], armB: [8, 16, 18, 9] },
  BOUNCE_UP: { lean: 12, wide: 9, legF: [14, -22], legB: [-4, -18], armF: [2, 14, 16, 9], armB: [0, 14, 16, 9], toeF: 62, toeB: 62 },
  BOUNCE_DOWN: { lean: 18, wide: 11, legF: [25, -48], legB: [5, -42], armF: [8, 26, 18, 9], armB: [6, 28, 18, 9] },
  TALL: { lean: 8, tilt: -2, wide: 8, legF: [12, -18], legB: [-6, -10], armF: [6, 16, 15, 9], armB: [2, 12, 15, 9] },
  TALL2: { lean: 10, tilt: 3, twist: 8, wide: 9, legF: [15, -26], legB: [-4, -16], armF: [2, 12, 22, 14], armB: [8, 16, 22, 14] },
  DEFENSE: { lean: 26, wide: 17, legF: [34, -70], legB: [10, -62], armF: [8, 16, 22, 9], armB: [6, 16, 22, 9] },
  DEFENSE2: { lean: 28, tilt: -3, twist: -4, wide: 18, legF: [37, -78], legB: [12, -68], armF: [10, 26, 24, 9], armB: [4, 16, 20, 9] },
  STAND: { lean: 4, wide: 5, legF: [8, -8], legB: [-8, -6], armF: [44, 70, 10, -16], armB: [40, 74, 10, -16] },
  STAND2: { lean: 6, tilt: 2, wide: 6, legF: [10, -12], legB: [-7, -9], armF: [46, 68, 10, -16], armB: [42, 72, 10, -16] },

  // --- bagher: piattaforma di braccia tese e unite, le gambe spingono (il resto del corpo quasi fermo)
  BUMP_PREP: { joined: 1, lean: 34, wide: 16, legF: [44, -90], legB: [16, -78], armF: [40, 0], armB: [38, 0] },
  BUMP_HIT: { joined: 1, lean: 26, wide: 15, legF: [32, -60], legB: [8, -50], armF: [56, 0], armB: [54, 0] },
  BUMP_FOLLOW: { joined: 1, lean: 16, wide: 13, legF: [18, -26], legB: [-6, -18], armF: [74, 0], armB: [72, 0], toeB: 62 },
  // bagher basso in affondo (palla lontana o bassa): gamba destra avanti piegata, sinistra distesa dietro
  DIG_PREP: { joined: 1, lean: 42, wide: 14, shift: 3, legF: [60, -104], legB: [-18, -46], armF: [30, 0], armB: [28, 0] },
  DIG_HIT: { joined: 1, lean: 36, wide: 14, shift: 4, legF: [56, -96], legB: [-20, -40], armF: [44, 0], armB: [42, 0] },
  DIG_FOLLOW: { joined: 1, lean: 26, wide: 12, shift: 3, legF: [42, -70], legB: [-14, -30], armF: [66, 0], armB: [64, 0], toeB: 62 },
  // tuffo: si allunga in avanti e finisce disteso a terra
  DIVE_REACH: { lean: 56, wide: 10, shift: 6, legF: [58, -70], legB: [-26, -30], armF: [92, 6, 14, 0], armB: [88, 6, 14, 0] },
  DIVE: { floor: 1, lean: 82, wide: 12, shift: 16, legF: [-72, -6], legB: [-66, -14], armF: [100, 0, 16, 2], armB: [96, 0, 16, 2], toeF: 0, toeB: 0 },

  // --- palleggio: mani a "finestra" sopra la fronte, gomiti larghi; poi gambe e braccia si distendono
  SET_PREP: { lean: 4, wide: 8, legF: [26, -52], legB: [4, -42], armF: [140, 30, 30, -42], armB: [136, 32, 30, -42], armOver: true },
  SET_HIT: { lean: 2, wide: 8, legF: [16, -28], legB: [0, -22], armF: [150, 16, 26, -34], armB: [146, 18, 26, -34], armOver: true },
  SET_FOLLOW: { lean: -2, wide: 7, legF: [6, -6], legB: [-6, -4], armF: [164, 6, 12, -8], armB: [160, 6, 12, -8], armOver: true, toeF: 55, toeB: 55 },
  // palleggio in salto
  JSET_LOAD: { lean: 8, wide: 8, legF: [32, -66], legB: [12, -58], armF: [132, 46, 30, -42], armB: [128, 48, 30, -42], armOver: true },
  JSET_AIR: { air: 1, lean: 2, wide: 6, legF: [16, -40], legB: [-4, -34], armF: [140, 40, 30, -42], armB: [136, 42, 30, -42], armOver: true, toeF: 30, toeB: 30 },
  JSET_HIT: { air: 1, lean: 0, wide: 6, legF: [14, -34], legB: [-4, -30], armF: [150, 26, 26, -34], armB: [146, 28, 26, -34], armOver: true, toeF: 30, toeB: 30 },
  JSET_FOLLOW: { air: 1, lean: -2, wide: 6, legF: [16, -40], legB: [-2, -36], armF: [166, 6, 12, -8], armB: [162, 6, 12, -8], armOver: true, toeF: 30, toeB: 30 },
  SOFT_LAND: { lean: 12, wide: 10, legF: [28, -58], legB: [10, -50], armF: [26, 30, 20, 0], armB: [22, 32, 20, 0] },

  // --- schiacciata: ultimo passo con le braccia indietro, stacco a due piedi con le braccia che
  // salgono, "arco" in aria (gomito alto dietro la testa, l'altro braccio indica la palla, spalle girate),
  // colpo col braccio teso in alto, chiusura col braccio che scende davanti al corpo, atterraggio morbido
  APPROACH: { lean: 24, wide: 7, legF: [48, -46], legB: [-26, -56], armF: [-56, 14, 12, 0], armB: [-50, 14, 12, 0], toeB: 70 },
  SPIKE_LOAD: { lean: 34, wide: 10, legF: [48, -96], legB: [28, -88], armF: [-78, 8, 16, 0], armB: [-74, 8, 16, 0] },
  TAKEOFF: { air: 1, lean: 12, wide: 6, legF: [4, -8], legB: [-10, -12], armF: [150, 8, 10, 0], armB: [146, 8, 10, 0], toeF: 20, toeB: 20 },
  AIR_UP: { air: 1, lean: 4, wide: 6, legF: [16, -42], legB: [-6, -52], armF: [170, 6, 14, 0], armB: [164, 6, 10, 0], armOver: true, toeF: 30, toeB: 30 },
  AIR_COCK: { air: 1, lean: -10, tilt: -6, twist: 36, wide: 7, legF: [2, -76], legB: [-10, -64], armF: [196, 60, 50, -30], armB: [154, 6, -6, 0], toeF: 30, toeB: 30 },
  HIT: { air: 1, lean: 10, tilt: -4, twist: -20, wide: 7, legF: [24, -48], legB: [4, -42], armF: [166, 6, 6, 0], armB: [40, 96, 14, -36], armOver: true, toeF: 30, toeB: 30 },
  FOLLOW: { air: 1, lean: 26, twist: -36, wide: 8, legF: [36, -58], legB: [14, -48], armF: [38, 14, -24, -32], armB: [14, 50, 16, -10], toeF: 40, toeB: 40 },
  FOLLOW2: { air: 1, lean: 24, twist: -18, wide: 8, legF: [34, -56], legB: [12, -46], armF: [24, 16, 14, 4], armB: [-10, 40, 16, 0], toeF: 40, toeB: 40 },
  LAND: { lean: 26, wide: 14, legF: [44, -90], legB: [24, -80], armF: [16, 26, 22, 0], armB: [10, 30, 22, 0] },
  // palla corta: braccio teso, la spinge piano con le dita
  TIP_HIT: { air: 1, lean: 4, twist: -6, wide: 6, legF: [18, -44], legB: [0, -40], armF: [170, 12, 6, -4], armB: [110, 40, 4, -10], armOver: true, toeF: 30, toeB: 30 },
  TIP_FOLLOW: { air: 1, lean: 10, twist: -8, wide: 7, legF: [24, -48], legB: [4, -42], armF: [150, 24, 6, -4], armB: [70, 60, 10, -10], armOver: true, toeF: 35, toeB: 35 },

  // --- battuta dal basso dei piedi (float): lancio con la sinistra, destra caricata ad arco, colpo, chiusura
  TOSS: { lean: -2, twist: 30, wide: 7, legF: [-12, -14], legB: [14, -10], armF: [196, 60, 50, -30], armB: [168, 4, 4, 0], toeF: 60 },
  SERVE_HIT: { lean: 6, twist: -14, wide: 7, legF: [-14, -22], legB: [16, -12], armF: [166, 6, 6, 0], armB: [36, 90, 12, -34], armOver: true, toeF: 40 },
  SERVE_FOLLOW: { lean: 16, twist: -26, wide: 8, legF: [6, -30], legB: [14, -16], armF: [50, 16, -18, -26], armB: [10, 50, 14, -10], toeF: 50 },
  // battuta in salto: lancio alto con la destra, poi rincorsa e schiacciata
  JS_TOSS: { lean: 2, wide: 6, legF: [10, -14], legB: [-10, -10], armF: [176, 4, 8, 0], armB: [30, 40, 12, -6] },

  // --- muro: a rete con le mani alte, piega le gambe, salta con le braccia tese sopra la rete
  BLOCK_READY: { lean: 4, wide: 10, legF: [16, -34], legB: [2, -30], armF: [140, 36, 14, -6], armB: [140, 36, 14, -6], armOver: true },
  BLOCK_LOAD: { lean: 10, wide: 11, legF: [34, -74], legB: [18, -66], armF: [118, 50, 14, -6], armB: [118, 50, 14, -6], armOver: true },
  BLOCK_AIR: { air: 1, lean: 4, wide: 7, legF: [6, -14], legB: [-2, -14], armF: [168, 4, 6, -2], armB: [168, 4, 6, -2], armOver: true, toeF: 25, toeB: 25 },
  BLOCK_PRESS: { air: 1, lean: 8, wide: 7, legF: [10, -22], legB: [0, -22], armF: [156, 8, 6, -2], armB: [156, 8, 6, -2], armOver: true, toeF: 25, toeB: 25 },
  BLOCK_LAND: { lean: 14, wide: 12, legF: [32, -70], legB: [16, -62], armF: [120, 40, 14, -6], armB: [120, 40, 14, -6], armOver: true },

  // --- festa: saltelli coi pugni in alto, "sì!" col pugno, bicipiti
  CHEER_DOWN: { lean: 12, wide: 11, legF: [28, -58], legB: [10, -50], armF: [24, 120, 18, -24], armB: [22, 122, 18, -24] },
  CHEER_UP: { air: 1, lift: 14, lean: -2, wide: 9, legF: [22, -62], legB: [-8, -54], armF: [168, 8, 30, 16], armB: [168, 8, 30, 16], armOver: true, toeF: 30, toeB: 30 },
  FIST_A: { lean: 10, tilt: -4, twist: 10, wide: 12, legF: [20, -40], legB: [0, -30], armF: [10, 130, 14, -10], armB: [8, 40, 10, 0] },
  FIST_B: { lean: 2, tilt: 3, twist: -6, wide: 10, legF: [50, -90], legB: [0, -8], armF: [120, 40, 14, 0], armB: [4, 40, 10, 0] },
  FLEX: { lean: 0, wide: 12, legF: [10, -10], legB: [-10, -10], armF: [92, 86, 78, 20], armB: [92, 86, 78, 20] },
  FLEX2: { lean: -4, tilt: 3, wide: 12, legF: [12, -14], legB: [-10, -12], armF: [96, 80, 80, 24], armB: [96, 80, 80, 24] },
  PLANE_L: { lean: 8, tilt: -16, twist: -10, wide: 10, legF: [16, -24], legB: [-8, -10], armF: [92, 0, 86, 0], armB: [92, 0, 86, 0] },
  PLANE_R: { lean: 8, tilt: 16, twist: 10, wide: 10, legF: [8, -10], legB: [-14, -24], armF: [92, 0, 86, 0], armB: [92, 0, 86, 0] },
  V_ARMS: { lean: -8, wide: 11, legF: [8, -6], legB: [-8, -6], armF: [150, 6, 40, 10], armB: [150, 6, 40, 10], armOver: true },
  V_ARMS2: { lean: -12, wide: 11, legF: [6, -4], legB: [-6, -4], armF: [158, 4, 44, 12], armB: [158, 4, 44, 12], armOver: true, toeF: 55, toeB: 55 },
  POINT_SKY: { lean: -6, tilt: 3, wide: 9, legF: [8, -6], legB: [-8, -6], armF: [176, 2, 6, 0], armB: [-30, 73, 40, -51], armOver: true },
  POINT_SKY2: { lean: -9, tilt: 4, wide: 9, legF: [6, -4], legB: [-8, -6], armF: [168, 4, 12, 0], armB: [-30, 73, 40, -51], armOver: true },
  ROAR: { lean: 22, wide: 16, legF: [34, -64], legB: [12, -58], armF: [10, 120, 34, -20], armB: [10, 120, 34, -20] },
  ROAR2: { lean: 30, wide: 17, legF: [40, -78], legB: [16, -70], armF: [-16, 130, 36, -20], armB: [-16, 130, 36, -20] },
  TUCK_UP: { air: 1, lift: 16, lean: 8, wide: 9, legF: [72, -112], legB: [62, -110], armF: [150, 20, 30, 10], armB: [150, 20, 30, 10], armOver: true },
  DANCE_L: { lean: 4, tilt: -7, twist: -14, wide: 9, legF: [18, -30], legB: [-4, -6], armF: [30, 100, 26, -10], armB: [-12, 96, 26, -10] },
  DANCE_R: { lean: 4, tilt: 7, twist: 14, wide: 9, legF: [-4, -6], legB: [18, -30], armF: [-12, 96, 26, -10], armB: [30, 100, 26, -10] },
  CLAP_HIGH_OPEN: { lean: -4, wide: 10, legF: [8, -6], legB: [-8, -6], armF: [158, 20, 34, -24], armB: [158, 20, 34, -24], armOver: true },
  CLAP_HIGH: { lean: -4, wide: 10, legF: [8, -6], legB: [-8, -6], armF: [162, 16, 22, -64], armB: [162, 16, 22, -64], armOver: true },

  // --- punto perso: mani sulla testa, mani sui fianchi, mani sulle ginocchia
  SAD_HEAD: { lean: -4, wide: 7, legF: [6, -6], legB: [-6, -6], armF: [160, 20, 35, -58], armB: [160, 20, 35, -58] },
  SAD_HEAD2: { lean: -7, tilt: 3, wide: 7, legF: [8, -8], legB: [-6, -6], armF: [164, 16, 35, -58], armB: [160, 20, 35, -58] },
  SAD_HIPS: { lean: 14, wide: 9, legF: [8, -8], legB: [-8, -8], armF: [-30, 73, 40, -51], armB: [-30, 73, 40, -51] },
  SAD_HIPS2: { lean: 18, tilt: -3, wide: 9, legF: [10, -12], legB: [-8, -8], armF: [-30, 73, 40, -51], armB: [-30, 73, 40, -51] },
  SAD_KNEES: { lean: 55, wide: 12, legF: [40, -80], legB: [32, -72], armF: [-4, 4, 2, -2], armB: [-6, 4, 2, -2] },
  SAD_KNEES2: { lean: 52, wide: 12, legF: [38, -76], legB: [31, -70], armF: [-2, 4, 2, -2], armB: [-4, 4, 2, -2] },
  SLUMP: { lean: 18, twist: -12, wide: 7, legF: [6, -6], legB: [-6, -4], armF: [2, 4, 6, 2], armB: [0, 4, 6, 2] },
  SLUMP2: { lean: 20, twist: 12, wide: 7, legF: [6, -6], legB: [-6, -4], armF: [0, 4, 6, 2], armB: [2, 4, 6, 2] },
  FACEPALM: { lean: 14, wide: 8, legF: [8, -8], legB: [-6, -6], armF: [86, 92, 4, -46], armB: [-30, 73, 40, -51] },
  FACEPALM2: { lean: 20, tilt: -3, twist: -6, wide: 8, legF: [10, -12], legB: [-6, -6], armF: [90, 90, 4, -46], armB: [-30, 73, 40, -51] },
  CROUCH_HEAD: { lean: 30, wide: 14, legF: [70, -130], legB: [60, -126], armF: [128, 20, 35, -58], armB: [128, 20, 35, -58], armOver: true },
  CROUCH_HEAD2: { lean: 36, tilt: 3, wide: 14, legF: [72, -134], legB: [62, -130], armF: [122, 22, 35, -58], armB: [122, 22, 35, -58], armOver: true },
  OPEN_ARMS: { lean: -4, wide: 9, legF: [8, -6], legB: [-8, -6], armF: [30, 40, 60, 30], armB: [30, 40, 60, 30] },
  OPEN_ARMS2: { lean: -8, tilt: 3, wide: 9, legF: [6, -4], legB: [-8, -6], armF: [40, 40, 70, 30], armB: [40, 40, 70, 30] },
  KNEEL: { floor: 1, lean: 40, wide: 10, legF: [86, -88], legB: [-4, -92], armF: [0, 10, 12, 0], armB: [0, 10, 12, 0], toeB: 0 },
  KNEEL2: { floor: 1, lean: 50, tilt: 3, wide: 10, legF: [86, -88], legB: [-4, -92], armF: [-6, 30, 16, 0], armB: [-6, 30, 16, 0], toeB: 0 },
  STOMP_UP: { lean: 12, wide: 8, legF: [40, -62], legB: [-6, -4], armF: [-10, 30, 22, 0], armB: [-10, 30, 22, 0] },
  STOMP: { lean: 16, wide: 9, legF: [12, -8], legB: [-6, -6], armF: [-14, 36, 24, 0], armB: [-14, 36, 24, 0] },
};

// Valori che una posa può non scrivere.
const DEFAULT_ARM_OUT = 10;
const DEFAULT_WIDE = 5;

// Posa completa: tutti i campi, numeri (anche air, floor e joined, così si mescolano senza scatti).
function normalize(pose) {
  if (pose.normalized) return pose;
  const wide = pose.wide ?? DEFAULT_WIDE;
  const leg = (l) => [l[0], l[1], l[2] ?? wide];
  const arm = (a) => [a[0], a[1], a[2] ?? DEFAULT_ARM_OUT, a[3] ?? 0];
  const out = {
    normalized: true,
    lean: pose.lean ?? 0, tilt: pose.tilt ?? 0, twist: pose.twist ?? 0, shift: pose.shift ?? 0, lift: pose.lift ?? 0,
    air: pose.air ? 1 : 0, floor: pose.floor ? 1 : 0, joined: pose.joined ? 1 : 0, armOver: Boolean(pose.armOver),
    legF: leg(pose.legF), legB: leg(pose.legB), armF: arm(pose.armF), armB: arm(pose.armB),
  };
  out.toeF = footAngle({ ...pose, legF: out.legF }, 'F');
  out.toeB = footAngle({ ...pose, legB: out.legB }, 'B');
  return out;
}
for (const name of Object.keys(KEYS)) KEYS[name] = normalize(KEYS[name]);

// Corsa: la coscia va avanti più che indietro, il ginocchio si piega quando la gamba torna avanti,
// le braccia (piegate ad angolo retto) vanno al contrario delle gambe e le spalle girano un po'.
function runPose(phase) {
  const leg = (q) => [8 + 34 * Math.sin(q), -(10 + 92 * Math.max(0, Math.cos(q)) ** 1.5)];
  const arm = (q) => [-2 - 36 * Math.sin(q), 78, 12, -10];
  return {
    lean: 13, tilt: 2 * Math.sin(phase), twist: 12 * Math.sin(phase), wide: 3,
    legF: leg(phase), legB: leg(phase + Math.PI), armF: arm(phase), armB: arm(phase + Math.PI),
  };
}

// Passi laterali (chi guarda la rete e si sposta di lato): le gambe si aprono e si chiudono, busto basso.
function shufflePose(phase) {
  const open = (1 - Math.cos(phase)) / 2;
  return {
    lean: 20, tilt: 3 * Math.sin(phase), wide: 5 + 20 * open,
    legF: [24 + 4 * open, -50 + 12 * open], legB: [6 + 4 * open, -44 + 12 * open],
    armF: [6 + 6 * open, 22, 18 + 6 * open, 2], armB: [4 + 6 * open, 24, 18 + 6 * open, 2],
  };
}

// Corsa all'indietro: passi corti, busto più dritto, braccia sciolte che oscillano.
function backPose(phase) {
  const leg = (q) => [4 + 18 * Math.sin(q), -(14 + 60 * Math.max(0, -Math.cos(q)) ** 1.4)];
  return {
    lean: 8, tilt: 2 * Math.sin(phase), wide: 6,
    legF: leg(phase), legB: leg(phase + Math.PI), armF: [8 + 14 * Math.sin(phase), 26, 16, 2], armB: [8 - 14 * Math.sin(phase), 26, 16, 2],
    toeF: 70, toeB: 70,
  };
}

// Camminata (quando gironzolano nel campo): passi tranquilli, braccia lungo il corpo che oscillano.
function walkPose(phase) {
  const leg = (q) => [4 + 20 * Math.sin(q), -(6 + 40 * Math.max(0, Math.cos(q)) ** 1.5)];
  const arm = (q) => [2 - 16 * Math.sin(q), 10 + 8 * Math.max(0, -Math.sin(q)), 10, 4];
  return {
    lean: 4, tilt: 1.5 * Math.sin(phase), twist: 7 * Math.sin(phase), wide: 6,
    legF: leg(phase), legB: leg(phase + Math.PI), armF: arm(phase), armB: arm(phase + Math.PI),
  };
}

// Animazioni: pose chiave con il tempo (secondi) in cui vanno raggiunte, oppure una funzione (gen) che
// dà la posa in un punto del ciclo. fade: quanto dura il passaggio dalla posa di prima (Player3D).
// Le varianti (ready, ready2... cheer, cheer2...) e i gesti dell'attesa (FIDGETS) li sceglie Player3D.
const ANIM_DEFS = {
  // attesa: respira e sposta appena il peso; ogni tanto fa un gesto (FIDGETS) o gironzola (walk)
  idle: { keys: [['RELAX', 0], ['BREATH', 1.1], ['RELAX', 2.2], ['RELAX_L', 3.2], ['RELAX', 4.2], ['BREATH', 5.2], ['RELAX_R', 6.2], ['RELAX', 7.2]], loop: true, fps: 8 },
  walk: { gen: walkPose, count: 12, loop: true, fps: 12 },
  // gesti dell'attesa: partono e finiscono in RELAX
  fShift: { keys: [['RELAX', 0], ['RELAX_L', 0.6], ['RELAX_L', 1.5], ['RELAX', 2.1]], fps: 10, fade: 0.25 },
  fShiftR: { keys: [['RELAX', 0], ['RELAX_R', 0.6], ['RELAX_R', 1.5], ['RELAX', 2.1]], fps: 10, fade: 0.25 },
  fHop: { keys: [['RELAX', 0], ['HOP_DOWN', 0.2], ['HOP_UP', 0.38], ['HOP_DOWN', 0.56], ['HOP_UP', 0.74], ['HOP_DOWN', 0.92], ['HOP_UP', 1.1], ['RELAX', 1.45]], fps: 14, fade: 0.2 },
  fClap: { keys: [['RELAX', 0], ['CLAP_OPEN', 0.3], ['CLAP', 0.42], ['CLAP_OPEN', 0.54], ['CLAP', 0.66], ['CLAP_OPEN', 0.78], ['RELAX', 1.2]], fps: 14, fade: 0.2 },
  fHips: { keys: [['RELAX', 0], ['HIPS', 0.45], ['HIPS', 1.2], ['HIPS_L', 1.9], ['HIPS', 2.7], ['RELAX', 3.2]], fps: 10, fade: 0.25 },
  fStretch: { keys: [['RELAX', 0], ['STRETCH_UP', 0.55], ['STRETCH_UP2', 1.2], ['STRETCH_UP2', 1.6], ['RELAX', 2.3]], fps: 10, fade: 0.25 },
  fSide: { keys: [['RELAX', 0], ['SIDE_L', 0.55], ['SIDE_L', 1.2], ['RELAX', 1.75], ['SIDE_R', 2.3], ['SIDE_R', 2.95], ['RELAX', 3.5]], fps: 10, fade: 0.25 },
  fShake: { keys: [['RELAX', 0], ['SHAKE_A', 0.15], ['SHAKE_B', 0.3], ['SHAKE_A', 0.45], ['SHAKE_B', 0.6], ['SHAKE_A', 0.75], ['SHAKE_B', 0.9], ['RELAX', 1.15]], fps: 16, fade: 0.2 },
  fSwing: { keys: [['RELAX', 0], ['SWING_F', 0.32], ['SWING_B', 0.68], ['SWING_F', 1.04], ['SWING_B', 1.4], ['RELAX', 1.8]], fps: 12, fade: 0.2 },
  fLook: { keys: [['RELAX', 0], ['LOOK_L', 0.6], ['LOOK_L', 1.3], ['LOOK_R', 2.1], ['LOOK_R', 2.7], ['RELAX', 3.3]], fps: 10, fade: 0.25 },
  fLeg: { keys: [['RELAX', 0], ['LEG_UP', 0.3], ['LEG_BACK', 0.6], ['LEG_UP', 0.9], ['RELAX', 1.25], ['LEG_UP2', 1.55], ['LEG_BACK2', 1.85], ['LEG_UP2', 2.15], ['RELAX', 2.5]], fps: 12, fade: 0.2 },
  fSquat: { keys: [['RELAX', 0], ['SQUAT', 0.45], ['RELAX', 0.95], ['SQUAT', 1.4], ['RELAX', 1.9]], fps: 12, fade: 0.2 },
  fKnees: { keys: [['RELAX', 0], ['KNEES', 0.55], ['KNEES2', 1.4], ['KNEES', 2.2], ['RELAX', 2.8]], fps: 10, fade: 0.25 },
  fCalf: { keys: [['RELAX', 0], ['CALF', 0.25], ['RELAX', 0.5], ['CALF', 0.75], ['RELAX', 1.0], ['CALF', 1.25], ['RELAX', 1.5]], fps: 12, fade: 0.2 },
  fWipe: { keys: [['RELAX', 0], ['WIPE_A', 0.3], ['WIPE_B', 0.55], ['WIPE_A', 0.8], ['WIPE_B', 1.05], ['RELAX', 1.4]], fps: 12, fade: 0.2 },
  // pronti a ricevere: tre modi (ognuno ha il suo)
  ready: { keys: [['READY', 0], ['READY_SWAY', 0.8], ['READY', 1.6], ['READY_SWAY2', 2.4], ['READY', 3.2]], loop: true, fps: 8 },
  ready2: { keys: [['BOUNCE_UP', 0], ['BOUNCE_DOWN', 0.22], ['BOUNCE_UP', 0.44], ['BOUNCE_DOWN', 0.66], ['READY_SWAY', 1.3], ['BOUNCE_UP', 1.8]], loop: true, fps: 12 },
  ready3: { keys: [['TALL', 0], ['TALL2', 0.9], ['TALL', 1.8], ['READY_SWAY2', 2.6], ['TALL', 3.4]], loop: true, fps: 8 },
  defense: { keys: [['DEFENSE', 0], ['DEFENSE2', 0.6], ['DEFENSE', 1.2]], loop: true, fps: 8 },
  run: { gen: runPose, count: 10, loop: true, fps: 16 },
  shuffle: { gen: shufflePose, count: 6, loop: true, fps: 16 },
  backpedal: { gen: backPose, count: 8, loop: true, fps: 16 },
  hold: { keys: [['STAND', 0], ['STAND2', 0.8], ['STAND', 1.6]], loop: true, fps: 6 },
  bumpPrep: { keys: [['BUMP_PREP', 0]] },
  bump: { keys: [['BUMP_PREP', 0], ['BUMP_HIT', 0.07], ['BUMP_FOLLOW', 0.3]], fade: 0.04 },
  digPrep: { keys: [['DIG_PREP', 0]] },
  dig: { keys: [['DIG_PREP', 0], ['DIG_HIT', 0.07], ['DIG_FOLLOW', 0.3]], fade: 0.04 },
  dive: { keys: [['DIVE_REACH', 0], ['DIVE', 0.16]], fade: 0.08 },
  setPrep: { keys: [['SET_PREP', 0]] },
  set: { keys: [['SET_PREP', 0], ['SET_HIT', 0.07], ['SET_FOLLOW', 0.26]], fade: 0.04 },
  jumpSetUp: { keys: [['SET_PREP', 0], ['JSET_LOAD', 0.08], ['JSET_AIR', 0.26]], fade: 0.06 },
  jumpSet: { keys: [['JSET_AIR', 0], ['JSET_HIT', 0.07], ['JSET_FOLLOW', 0.24]], fade: 0.04 },
  softLand: { keys: [['JSET_FOLLOW', 0], ['SOFT_LAND', 0.08], ['READY', 0.4]], fade: 0.05 },
  approach: { keys: [['READY', 0], ['APPROACH', 0.14]], fade: 0.08 },
  spikeLoad: { keys: [['APPROACH', 0], ['SPIKE_LOAD', 0.1]], fade: 0.06 },
  spikeAir: { keys: [['SPIKE_LOAD', 0], ['TAKEOFF', 0.06], ['AIR_UP', 0.14], ['AIR_COCK', 0.26]], fade: 0.03 },
  spikeHit: { keys: [['AIR_COCK', 0], ['HIT', 0.06], ['FOLLOW', 0.22]], fade: 0.03 },
  spikeHit2: { keys: [['AIR_COCK', 0], ['HIT', 0.06], ['FOLLOW2', 0.22]], fade: 0.03 },
  tipHit: { keys: [['AIR_COCK', 0], ['TIP_HIT', 0.08], ['TIP_FOLLOW', 0.24]], fade: 0.03 },
  land: { keys: [['FOLLOW', 0], ['LAND', 0.08], ['READY', 0.45]], fade: 0.05 },
  serveToss: { keys: [['STAND', 0], ['TOSS', 0.3]] },
  serveHit: { keys: [['TOSS', 0], ['SERVE_HIT', 0.1], ['SERVE_FOLLOW', 0.32]], fade: 0.03 },
  jumpServeToss: { keys: [['STAND', 0], ['JS_TOSS', 0.22], ['READY', 0.6]] },
  blockReady: { keys: [['BLOCK_READY', 0]] },
  blockUp: { keys: [['BLOCK_READY', 0], ['BLOCK_LOAD', 0.1], ['BLOCK_AIR', 0.26], ['BLOCK_PRESS', 0.4]], fade: 0.06 },
  blockLand: { keys: [['BLOCK_PRESS', 0], ['BLOCK_LAND', 0.08], ['READY', 0.45]], fade: 0.05 },
  cheer: { keys: [['CHEER_DOWN', 0], ['CHEER_UP', 0.2], ['CHEER_DOWN', 0.42]], loop: true, fps: 14 },
  cheer2: { keys: [['FIST_A', 0], ['FIST_B', 0.2], ['FIST_A', 0.4]], loop: true, fps: 12 },
  cheer3: { keys: [['FLEX', 0], ['FLEX2', 0.3], ['FLEX', 0.6]], loop: true, fps: 10 },
  cheer4: { keys: [['PLANE_L', 0], ['PLANE_R', 0.5], ['PLANE_L', 1]], loop: true, fps: 10 },
  cheer5: { keys: [['V_ARMS', 0], ['V_ARMS2', 0.4], ['V_ARMS', 0.8]], loop: true, fps: 10 },
  cheer6: { keys: [['POINT_SKY', 0], ['POINT_SKY2', 0.5], ['POINT_SKY', 1]], loop: true, fps: 10 },
  cheer7: { keys: [['ROAR', 0], ['ROAR2', 0.25], ['ROAR', 0.5]], loop: true, fps: 12 },
  cheer8: { keys: [['CHEER_DOWN', 0], ['TUCK_UP', 0.22], ['CHEER_DOWN', 0.46]], loop: true, fps: 14 },
  cheer9: { keys: [['DANCE_L', 0], ['DANCE_R', 0.3], ['DANCE_L', 0.6]], loop: true, fps: 12 },
  cheer10: { keys: [['CLAP_HIGH_OPEN', 0], ['CLAP_HIGH', 0.13], ['CLAP_HIGH_OPEN', 0.26]], loop: true, fps: 16 },
  sad: { keys: [['SAD_HEAD', 0], ['SAD_HEAD2', 0.8], ['SAD_HEAD', 1.6]], loop: true, fps: 6 },
  sad2: { keys: [['SAD_HIPS', 0], ['SAD_HIPS2', 0.9], ['SAD_HIPS', 1.8]], loop: true, fps: 6 },
  sad3: { keys: [['SAD_KNEES', 0], ['SAD_KNEES2', 0.8], ['SAD_KNEES', 1.6]], loop: true, fps: 6 },
  sad4: { keys: [['SLUMP', 0], ['SLUMP2', 0.5], ['SLUMP', 1]], loop: true, fps: 8 },
  sad5: { keys: [['FACEPALM', 0], ['FACEPALM2', 0.8], ['FACEPALM', 1.6]], loop: true, fps: 6 },
  sad6: { keys: [['CROUCH_HEAD', 0], ['CROUCH_HEAD2', 0.8], ['CROUCH_HEAD', 1.6]], loop: true, fps: 6 },
  sad7: { keys: [['OPEN_ARMS', 0], ['OPEN_ARMS2', 0.5], ['OPEN_ARMS', 1]], loop: true, fps: 8 },
  sad8: { keys: [['KNEEL', 0], ['KNEEL2', 0.9], ['KNEEL', 1.8]], loop: true, fps: 6 },
  sad9: { keys: [['STOMP_UP', 0], ['STOMP', 0.16], ['STOMP', 0.6], ['STOMP_UP', 0.8]], loop: true, fps: 10 },
  jump: { keys: [['AIR_UP', 0]] },
};
// animazioni che servono anche al disegno 2D (sezione Personaggi): le altre si usano solo in 3D
const SHEET_ANIMS = ['idle', 'run'];


// Angolo del piede: quello della posa se c'è, altrimenti in piano se la tibia è dritta,
// in punta se è indietro, a tallone se è avanti.
function footAngle(pose, side) {
  const given = pose[`toe${side}`];
  if (given !== undefined) return given;
  const [t, k] = pose[`leg${side}`];
  return Math.max(40, Math.min(120, t + k + 90));
}
const lerpN = (a, b, u) => a + (b - a) * u;

// Una posa completa come lista di numeri (e ritorno), per la curva che passa per le pose chiave.
const SCALARS = ['lean', 'tilt', 'twist', 'shift', 'lift', 'air', 'floor', 'joined', 'toeF', 'toeB'];
const LIMBS = [['legF', 3], ['legB', 3], ['armF', 4], ['armB', 4]];
const toVec = (p) => [...SCALARS.map((k) => p[k]), ...LIMBS.flatMap(([k]) => p[k])];
function fromVec(v, armOver) {
  const out = { normalized: true, armOver };
  SCALARS.forEach((k, i) => { out[k] = v[i]; });
  let i = SCALARS.length;
  for (const [k, n] of LIMBS) {
    out[k] = v.slice(i, i + n);
    i += n;
  }
  return out;
}

// Velocità di un valore in una posa chiave (Fritsch-Carlson): se il movimento continua nella stessa
// direzione passa dalla posa senza fermarsi; se cambia direzione (o la posa resta ferma) lì si ferma.
// Così il corpo non si "blocca" a ogni posa chiave, ma non va mai oltre le pose (niente scatti).
function slope(p0, p1, p2, t0, t1, t2) {
  const h0 = Math.max(1e-6, t1 - t0);
  const h1 = Math.max(1e-6, t2 - t1);
  const d0 = (p1 - p0) / h0;
  const d1 = (p2 - p1) / h1;
  if (d0 * d1 <= 0) return 0;
  return (3 * (h0 + h1)) / ((2 * h1 + h0) / d0 + (h1 + 2 * h0) / d1);
}

// Fotogrammi di un'animazione: la curva morbida (Hermite) che passa esattamente per le pose chiave
// nei loro tempi (quindi la mano è sul pallone nel momento del colpo).
function sampleAnim(def) {
  if (def.gen) return Array.from({ length: def.count }, (_, i) => normalize(def.gen((i / def.count) * Math.PI * 2)));
  const keys = def.keys;
  if (keys.length === 1) return [KEYS[keys[0][0]]];
  const fps = def.fps ?? FPS;
  const n = keys.length;
  const total = keys[n - 1][1];
  const vecs = keys.map(([name]) => toVec(KEYS[name]));
  const times = keys.map(([, t]) => t);
  // vicini di ogni posa chiave (nei loop il primo e l'ultimo sono la stessa posa: si gira intorno)
  const prev = (k) => (k > 0 ? [vecs[k - 1], times[k - 1]] : def.loop && n > 2 ? [vecs[n - 2], times[n - 2] - total] : null);
  const next = (k) => (k < n - 1 ? [vecs[k + 1], times[k + 1]] : def.loop && n > 2 ? [vecs[1], times[1] + total] : null);
  const tangents = vecs.map((v, k) => {
    const a = prev(k);
    const b = next(k);
    if (!a || !b) return v.map(() => 0);
    return v.map((x, i) => slope(a[0][i], x, b[0][i], a[1], times[k], b[1]));
  });
  const count = def.loop ? Math.round(total * fps) : Math.floor(total * fps) + 1;
  const poses = [];
  for (let f = 0; f < count; f++) {
    const t = Math.min(total, f / fps);
    let k = 0;
    while (k < n - 2 && t > times[k + 1]) k += 1;
    const t0 = times[k];
    const t1 = times[k + 1];
    const h = t1 - t0;
    const u = h > 0 ? (t - t0) / h : 1;
    const u2 = u * u;
    const u3 = u2 * u;
    const h00 = 2 * u3 - 3 * u2 + 1;
    const h10 = u3 - 2 * u2 + u;
    const h01 = -2 * u3 + 3 * u2;
    const h11 = u3 - u2;
    const v = vecs[k].map((p0, i) => h00 * p0 + h10 * h * tangents[k][i] + h01 * vecs[k + 1][i] + h11 * h * tangents[k + 1][i]);
    const armOver = (u < 0.5 ? KEYS[keys[k][0]] : KEYS[keys[k + 1][0]]).armOver;
    poses.push(fromVec(v, armOver));
  }
  if (!def.loop) poses[poses.length - 1] = KEYS[keys[n - 1][0]];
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

// L'anca a terra: il punto più basso dei piedi tocca il suolo. In aria resta dove sarebbe da in piedi
// (più lift); a metà tra le due (air tra 0 e 1) sta in mezzo, così i saltelli sono morbidi.
function skeleton(pose) {
  const lowest = (j) => Math.max(...[j.legF, j.legB].flatMap((l) => [l.ankle.y + 2, l.toe.y + 1.5, l.heel.y + 1.5]));
  const rel = joints(pose, { x: 0, y: 0 });
  const stand = joints(KEYS.STAND, { x: 0, y: 0 });
  const hipY = FEET.y - lerpN(lowest(rel), lowest(stand) + (pose.lift ?? 0), pose.air ?? 0);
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

const FRAMES = []; // tutte le pose campionate (complete, vedi normalize), nell'ordine dei fotogrammi
export const ANIMS = {};
const SHEET_FRAMES = new Set(); // fotogrammi da disegnare in 2D
for (const [name, def] of Object.entries(ANIM_DEFS)) {
  const poses = sampleAnim(def);
  const frames = poses.map((pose) => FRAMES.push(pose) - 1);
  if (SHEET_ANIMS.includes(name)) frames.forEach((i) => SHEET_FRAMES.add(i));
  ANIMS[name] = { frames, fps: def.fps ?? FPS, loop: Boolean(def.loop), fade: def.fade ?? 0.2 };
}

const pointsOf = (pose) => {
  const j = skeleton(pose);
  const rel = (q) => ({ x: q.x - FEET.x, y: q.y - FEET.y });
  return { neck: rel(j.neck), handF: rel(j.armF.hand) };
};
// Collo e mano davanti di ogni fotogramma (rispetto ai piedi) e delle pose chiave (per sapere dove colpire).
export const FRAME_POINTS = FRAMES.map(pointsOf);
export const POSE_POINTS = Object.fromEntries(Object.entries(KEYS).map(([name, pose]) => [name, pointsOf(pose)]));

// Le pose di ogni fotogramma e le pose chiave: il corpo in 3D (Player3D.js) le trasforma in articolazioni.
export const FRAME_POSES = FRAMES;
export const POSES = KEYS;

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
    if (!SHEET_FRAMES.has(i)) return;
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

// Icona della card nella pagina Minigiochi: il pallone che passa sopra la rete in un palazzetto.
function drawIcon(scene) {
  makeSheet(scene, 'volley:icon', 36, 36, 1, (p) => {
    // tribune al buio coi riflettori
    p.rect(0, 0, 36, 24, '#2a2350').rect(0, 14, 36, 10, '#3a2f6a');
    p.poly([[4, 0], [9, 0], [20, 24], [2, 24]], '#41357a').poly([[27, 0], [32, 0], [34, 24], [20, 24]], '#41357a');
    p.rect(4, 0, 5, 2, '#fff3c0').rect(27, 0, 5, 2, '#fff3c0');
    for (let i = 0; i < 12; i++) p.rect(i * 3, 16 + (i % 2) * 3, 2, 2, ['#ff6a75', '#5ea8ef', '#ffd23f', '#f4f4f4'][(i * 7) % 4]);
    // campo
    p.rect(0, 24, 36, 12, '#d9833a').rect(0, 24, 36, 1, '#f0a860').poly([[5, 26], [31, 26], [36, 36], [0, 36]], '#2f6fd6');
    p.rect(5, 26, 26, 1, '#f4f4f4').line(5, 26, 0, 35, '#f4f4f4').line(30, 26, 35, 35, '#f4f4f4');
    // rete
    for (let x = 3; x < 36; x += 4) p.rect(x, 21, 1, 11, '#c8ccd8');
    for (let y = 24; y < 32; y += 4) p.rect(0, y, 36, 1, '#c8ccd8');
    p.rect(0, 31, 36, 1, '#f4f4f4');
    p.rect(0, 18, 36, 5, OUT).rect(0, 19, 36, 3, '#ffffff').rect(0, 21, 36, 1, '#c8ccd8');
    // antenna a strisce
    p.rect(3, 6, 4, 26, OUT);
    for (let y = 7; y < 31; y += 3) p.rect(4, y, 2, 3, (y - 7) % 2 ? '#ffffff' : '#ff3340');
    // pallone che arriva dalla sinistra
    p.rect(8, 5, 5, 1, '#ffffff').rect(9, 9, 3, 1, '#ffffff').rect(8, 14, 4, 1, '#ffffff');
    p.disc(22, 12, 9, OUT).disc(22, 12, 8, '#ffd23f');
    p.poly([[14, 10], [21, 7], [30, 9], [31, 13], [22, 11], [14, 15]], '#2f6fd6');
    p.poly([[16, 18], [22, 15], [29, 17], [25, 20], [19, 20]], '#2f6fd6');
    p.rect(17, 6, 4, 1, '#fff8d0').rect(16, 7, 3, 1, '#fff8d0');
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
