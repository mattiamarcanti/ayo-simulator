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
import { ANIMS, BODY_COLORS, FRAME_JOINTS, KITS, POSE_JOINTS } from './art.js';
import { getThree } from './three.js';
import { VrmBody } from './VrmBody.js';

export const RUN_SPEED = 130; // pixel al secondo
const TURN_SPEED = 10; // radianti al secondo
const LOOK_DEADZONE = 0.35; // radianti: per piccole differenze non si gira (niente tremolii)
// Distanza dal centro del corpo, di lato. Le gambe si aprono un po' verso il basso (piedi alla larghezza
// delle spalle, come nella posizione d'attesa della pallavolo) e i gomiti stanno un po' in fuori.
const LAT = { hip: 3.4, knee: 4.2, foot: 5.0, shoulder: 7.4, elbowOut: 1.4, joined: 1.6 };
// Nel disegno di tre quarti la spalla e l'anca davanti sono un po' più avanti di quelle dietro:
// in 3D si rimettono in linea (spostamento in avanti e in basso, in pixel del disegno).
const SHIFT = { armF: [-1.5, 0], armB: [2.5, 0.5], legF: [-0.5, 0], legB: [1.5, 0.5] };
const OUTLINE = 0.55; // spessore del contorno
// In 3D le gambe sono un po' più lunghe che nel disegno 2D (figura più slanciata, da atleta):
// tutto ciò che sta sopra l'anca si alza di conseguenza, i piedi restano a terra.
const LEG_STRETCH = 1.18;

// ------------------------------------------------------------------ scheletro in 3D

// Articolazioni in 3D, rispetto ai piedi: x in avanti, y in alto, z di lato (+ = destra).
// Braccio e gamba "davanti" (F) sono a destra, quelli "dietro" (B) a sinistra.
function to3D(j) {
  const lift = -j.hip.y * (LEG_STRETCH - 1);
  const v = (q, lat, [dx, dy] = [0, 0]) => ({ x: q.x + dx, y: -(q.y + dy) + lift, z: lat });
  const vl = (q, lat, [dx, dy] = [0, 0]) => ({ x: q.x + dx, y: -(q.y + dy) * LEG_STRETCH, z: lat });
  const leg = (key, side) => {
    const l = j[key];
    const s = SHIFT[key];
    return {
      hip: vl(l.hip, side * LAT.hip, s),
      knee: vl(l.knee, side * LAT.knee, s),
      ankle: vl(l.ankle, side * LAT.foot, s),
      toe: vl(l.toe, side * LAT.foot, s),
      heel: vl(l.heel, side * LAT.foot, s),
    };
  };
  const arm = (key, side) => {
    const a = j[key];
    const s = SHIFT[key];
    const sh = side * LAT.shoulder;
    const hand = side * (j.joined ? LAT.joined : LAT.shoulder);
    const elbow = j.joined ? sh + (hand - sh) * 0.45 : sh + side * LAT.elbowOut;
    return { shoulder: v(a.shoulder, sh, s), elbow: v(a.elbow, elbow, s), hand: v(a.hand, hand, s) };
  };
  return {
    hip: v(j.hip, 0), chest: v(j.chest, 0), neck: v(j.neck, 0),
    legF: leg('legF', 1), legB: leg('legB', -1), armF: arm('armF', 1), armB: arm('armB', -1),
    air: j.air ? 1 : 0,
  };
}

let frames3 = null;
let poses3 = null;
const frameJoints = (i) => (frames3 ??= FRAME_JOINTS.map(to3D))[i];
// Articolazioni di una posa chiave (KEYS in art.js), per sapere dove sarà la mano al momento del colpo.
export const poseJoints = (name) => (poses3 ??= Object.fromEntries(Object.entries(POSE_JOINTS).map(([k, j]) => [k, to3D(j)])))[name];

const mix = (a, b, u) => ({ x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u, z: a.z + (b.z - a.z) * u });
const along = (p, d, k) => ({ x: p.x + d.x * k, y: p.y + d.y * k, z: p.z + d.z * k });
function unit(a, b) {
  const x = b.x - a.x;
  const y = b.y - a.y;
  const z = b.z - a.z;
  const l = Math.hypot(x, y, z) || 1;
  return { x: x / l, y: y / l, z: z / l };
}

// Posa a metà tra due fotogrammi.
function blendJoints(a, b, u) {
  if (u <= 0.001 || a === b) return a;
  const out = {};
  for (const [k, va] of Object.entries(a)) {
    const vb = b[k];
    if (typeof va === 'number') out[k] = u < 0.5 ? va : vb;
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
  constructor(scene, view, { kit, face, x, y, team, name, number = 1, vrm = null }) {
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

    this.group = new THREE.Group();
    this.group.scale.setScalar(this.S);
    view.world.add(this.group);
    this.watch = null; // la palla da seguire con lo sguardo ({ x, y, z })
    this.shadow = view.blob(10);
    const k = KITS[kit];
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

  get moving() {
    return this.move !== null;
  }

  get airborne() {
    return this.jumpState !== null;
  }

  // Animazione da ANIMS. Quelle che non si ripetono restano sull'ultimo fotogramma.
  play(name, { onEnd = null } = {}) {
    const def = ANIMS[name];
    if (!def) return this;
    this.anim = { name, def, t: 0, onEnd };
    this.setFrame(def.frames[0]);
    this.body?.setMood(name === 'cheer' ? 'happy' : name === 'sad' ? 'sad' : null);
    return this;
  }

  setFrame(frame) {
    this.frame = frame;
    this.joints = null;
    return this;
  }

  // Corre fino a (x, y). onArrive quando arriva.
  runTo(x, y, { speed = RUN_SPEED, onArrive = null, rest = 'idle' } = {}) {
    if (Math.hypot(x - this.x, y - this.y) < 1) {
      this.move = null;
      onArrive?.();
      return this;
    }
    this.move = { x, y, speed: speed * this.S, onArrive, rest };
    if (!this.airborne) this.play('run');
    return this;
  }

  timeTo(x, y, speed = RUN_SPEED) {
    return Math.hypot(x - this.x, y - this.y) / (speed * this.S);
  }

  // Salto alto `height` che dura `duration` secondi.
  jump(height, duration, { onLand = null } = {}) {
    this.jumpState = { t: 0, T: duration, H: height, onLand };
    return this;
  }

  // Punto del corpo ('handF' = mano destra, quella che schiaccia, o 'neck') sul piano del campo:
  // { x, y (a terra), z (altezza) }. Senza `pose` vale la posa di adesso; con `pose` una posa chiave
  // (KEYS in art.js) con il giocatore rivolto verso la rete, fermo in `at`.
  point(which, pose = null, at = this) {
    const J = pose ? poseJoints(pose) : this.currentJoints();
    const q = which === 'neck' ? J.neck : J.armF.hand;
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
      if (!this.locked && dist > 3) target = Math.atan2(dy, dx);
      if (dist <= step) {
        this.x = m.x;
        this.y = m.y;
        this.move = null;
        if (!this.airborne && this.anim?.name === 'run') this.play(m.rest);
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
    if (this.anim) {
      const a = this.anim;
      const { frames, fps, loop } = a.def;
      a.t += dt;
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
      this.joints = blendJoints(frameJoints(frames[i]), frameJoints(frames[next]), frac);
    }
    this.render();
    if (this.body) {
      const w = this.watch;
      this.body.update(dt, w ? this.view.toWorld(w.x, w.y, w.z, this.lookWorld) : null);
    }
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
    return this;
  }

  destroy() {
    this.view.world.remove(this.group);
    this.view.world.remove(this.shadow);
    this.head?.material.dispose();
    this.jerseyMat?.dispose();
    this.jerseyMap?.dispose();
  }
}
