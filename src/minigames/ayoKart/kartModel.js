// Il mezzo in 3D, disegnato nel codice, con sopra il pilota: il personaggio 3D fatto con VIVERSE/VRoid
// (file .vrm), oppure un pupazzo con la sua faccia se il modello manca. Sul retro e sul davanti c'è la
// faccia del pilota, così si riconosce chi hai davanti. Otto mezzi (`vehicle`):
// - 'kart': carrozzeria lucida, pance laterali, motore con gli scarichi, alettone, ruote che girano e
//   sterzano, volante; il pilota è seduto con le gambe in avanti e le mani sul volante;
// - 'jetski' (moto d'acqua): scafo bianco, coperta e cofano del colore del pilota, sella lunga, manubrio
//   che gira, getto d'acqua dietro; il pilota sta a cavalcioni, piegato in avanti, mani sul manubrio.
// - 'ship' (navicella spaziale): fusoliera a punta, due motori con gli ugelli che si illuminano, ali a
//   freccia, cloche; fluttua sopra la pista con una luce azzurra sotto; il pilota è seduto come nel kart.
// - 'hangglider' (deltaplano): vela a triangolo coi colori del pilota e la sua faccia sopra, chiglia, tiranti
//   e trapezio; il pilota vola a pancia in giù (`pitch` in RIGS), le gambe nell'imbrago e le mani sulla barra.
// - 'minecart' (carrello da miniera): vasca di assi del colore del pilota coi bordi di ferro, quattro ruote da
//   rotaia; il pilota sta in piedi dentro e si tiene alla sbarra davanti.
// - 'snowmobile' (motoslitta): cofano a punta, parabrezza, sella, cingolo dietro e due sci davanti che girano
//   (this.skis); il pilota sta a cavalcioni come sulla moto d'acqua.
// - 'buggy' (deserto): telaio di tubi aperto, ruote grosse coi tasselli, molle, motore dietro, fari sul tetto e
//   bandierina; il pilota è seduto come nel kart, più in alto.
// - 'quad' (giungla): quattro ruote grosse, parafanghi del colore del pilota, portapacchi, manubrio; il pilota
//   sta a cavalcioni.
//
// Spazio del mezzo: +Z in avanti, +Y in alto, quindi la destra del pilota è -X (e la sinistra +X).
// root: posizione e direzione; tilt: inclinazione su salite, curve e onde, testacoda, ribaltamenti.
import { getThree } from '../ayoVolley/three.js';
import { VrmBody } from '../ayoVolley/VrmBody.js';
import { gliderTexture, sailTexture } from './textures.js';
import { mergeAll } from './world.js';

const WHEEL = { y: 0.76, z: 0.22, radius: 0.17, tilt: -0.75 }; // volante del kart
const BAR = { y: 1.12, z: 0.24, half: 0.34 }; // manubrio della moto d'acqua (metà larghezza)
const BAR_TURN = 0.4; // di quanto gira il manubrio a sterzo pieno (radianti)
// Come sta seduto il pilota: bacino (seat), busto in avanti (lean), direzioni di cosce, stinchi e piedi
// (spazio del mezzo, x verso il lato della gamba), gomiti (elbow, verso fuori-giù-dietro).
const RIGS = {
  kart: {
    seat: { y: 0.5, z: -0.36 }, lean: -0.2, thigh: [0.2, 0.16, 1], shin: [0.04, -0.55, 1], foot: [0, 0.5, 1], elbow: [1, -0.7, -0.3],
  },
  jetski: {
    seat: { y: 0.96, z: -0.36 }, lean: 0.42, thigh: [0.55, -0.5, 0.72], shin: [0.14, -1, -0.22], foot: [0.05, -0.15, 1], elbow: [1, -0.5, -0.6],
  },
  ship: {
    seat: { y: 0.74, z: -0.34 }, lean: -0.1, thigh: [0.2, 0.08, 1], shin: [0.05, -0.45, 1], foot: [0, 0.5, 1], elbow: [1, -0.6, -0.3],
  },
  // sdraiato in avanti: tutto il corpo è girato di `pitch` radianti, il busto (spine) si solleva un po'
  hangglider: {
    pitch: 1.42, spine: [0, 0.24, 1], neck: [0, 0.75, 0.7], headUp: 0.5,
    seat: { y: 0.92, z: -0.42 }, lean: 0, thigh: [0.09, -0.02, -1], shin: [0.03, 0.06, -1], foot: [0, -0.3, -1], elbow: [1, -0.15, -0.5],
  },
};
// in piedi, con le ginocchia un po' piegate, dentro il carrello
RIGS.minecart = {
  seat: { y: 1.12, z: -0.2 }, lean: 0.2, thigh: [0.12, -0.92, 0.34], shin: [0.04, -1, -0.32], foot: [0.1, -0.1, 1], elbow: [1, -0.6, -0.4],
};
RIGS.snowmobile = { ...RIGS.jetski, seat: { y: 0.94, z: -0.4 } };
RIGS.buggy = { ...RIGS.kart, seat: { y: 0.68, z: -0.36 } };
RIGS.quad = { ...RIGS.jetski, seat: { y: 1.04, z: -0.34 }, thigh: [0.6, -0.42, 0.72], shin: [0.1, -1, -0.12] };
const QUAD_BAR = { y: 1.2, z: 0.24, half: 0.35 }; // manubrio del quad
const BUGGY_WHEEL_UP = 0.18; // quanto è più alto il volante del buggy rispetto al kart
const CART_BAR = { y: 1.3, z: 0.34, half: 0.32 }; // sbarra del carrello
const SLED_BAR = { y: 1.1, z: 0.2, half: 0.34 }; // manubrio della motoslitta
const GLIDER_BAR = { y: 0.72, z: 0.22, half: 0.3, grip: 0.05 }; // barra del trapezio del deltaplano (metà larghezza, polsi sopra la barra)
const SAIL = { y: 1.92, nose: 1.15, span: 1.8, tip: -0.75, tail: -0.62 }; // vela: altezza, muso, metà apertura, punte, coda
const SHIP_BAR = { y: 1.02, z: 0.26, half: 0.27 }; // cloche della navicella (metà larghezza)
const FINGERS = ['Index', 'Middle', 'Ring', 'Little'];

// Colori del kart di ogni pilota: [carrozzeria, dettagli]
const PAINTS = [
  ['#ff3340', '#ffd23f'], ['#2f7fe0', '#f4f4f4'], ['#3cc85a', '#1d2a44'], ['#ff8a1a', '#2b2f3d'],
  ['#b45cff', '#ffd23f'], ['#ff5ab4', '#ffffff'], ['#1fd1c8', '#2b2f3d'], ['#f4f4f4', '#e8343f'],
  ['#2b3045', '#ff8a1a'], ['#ffd23f', '#2f7fe0'], ['#8a3df0', '#3fe0ff'], ['#e8e8f0', '#1a1a1e'],
];
export const paintFor = (index) => PAINTS[index % PAINTS.length];

export class KartModel {
  // paint: [colore, dettagli]; face: <canvas> della faccia; vrm: modello del pilota (o null);
  // vehicle: 'kart', 'jetski', 'ship', 'hangglider', 'minecart', 'snowmobile', 'buggy' o 'quad'
  constructor({ paint, face, vrm, vehicle = 'kart' }) {
    const THREE = getThree();
    this.THREE = THREE;
    this.vehicle = vehicle;
    this.rig = RIGS[vehicle] ?? RIGS.kart;
    this.root = new THREE.Group();
    this.tilt = new THREE.Group();
    this.root.add(this.tilt);
    this.disposables = [];
    this.wheels = [];
    this.barTurn = vehicle === 'hangglider' ? 0.2 : vehicle === 'minecart' ? 0.08 : BAR_TURN;
    if (vehicle === 'jetski') this.buildJetski(paint);
    else if (vehicle === 'ship') this.buildShip(paint);
    else if (vehicle === 'hangglider') this.buildHangGlider(paint, face);
    else if (vehicle === 'minecart') this.buildMinecart(paint);
    else if (vehicle === 'snowmobile') this.buildSnowmobile(paint);
    else if (vehicle === 'buggy') this.buildBuggy(paint);
    else if (vehicle === 'quad') this.buildQuad(paint);
    else this.buildKart(paint);
    this.buildCommon(paint, face);
    this.driver = vrm ? new VrmDriver(vrm, this.tilt, this.rig) : new DummyDriver(this.tilt, face, paint, this.rig);
    this.root.traverse((o) => {
      if (o.isMesh && !o.userData.noShadow) {
        o.castShadow = true;
        o.receiveShadow = true;
      }
    });
  }

  mat(key, make) {
    this.mats ??= new Map();
    if (!this.mats.has(key)) {
      const m = make();
      this.mats.set(key, m);
      this.disposables.push(m);
    }
    return this.mats.get(key);
  }

  // Materiali comuni, liste dei pezzi per materiale e `put` per aggiungere un pezzo (spostato, girato,
  // ingrandito) a una lista. I pezzi di ogni lista diventano una sola mesh (flush).
  kit([color, accent]) {
    const THREE = this.THREE;
    const mats = {
      paint: this.mat('paint', () => new THREE.MeshPhysicalMaterial({ color, metalness: 0.35, roughness: 0.22, clearcoat: 1, clearcoatRoughness: 0.08 })),
      trim: this.mat('accent', () => new THREE.MeshStandardMaterial({ color: accent, metalness: 0.2, roughness: 0.35 })),
      dark: this.mat('dark', () => new THREE.MeshStandardMaterial({ color: '#24262f', metalness: 0.3, roughness: 0.55 })),
      chrome: this.mat('chrome', () => new THREE.MeshStandardMaterial({ color: '#eef0f6', metalness: 1, roughness: 0.12 })),
      rubber: this.mat('rubber', () => new THREE.MeshStandardMaterial({ color: '#17171b', roughness: 0.92 })),
      hull: this.mat('hull', () => new THREE.MeshPhysicalMaterial({ color: '#f4f6f8', metalness: 0.1, roughness: 0.3, clearcoat: 0.8, clearcoatRoughness: 0.15 })),
    };
    const parts = { paint: [], trim: [], dark: [], chrome: [], rubber: [], hull: [] };
    const put = (list, geo, x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) => {
      const m = new THREE.Matrix4().compose(
        new THREE.Vector3(x, y, z),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)),
        new THREE.Vector3(sx, sy, sz),
      );
      const g = geo.index ? geo.toNonIndexed() : geo;
      g.applyMatrix4(m);
      for (const key of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(key)) g.deleteAttribute(key);
      if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
      list.push(g);
    };
    return { ...mats, mats, parts, put };
  }

  // smooth: tiene le curve lisce dei pezzi (senza, ogni pezzo ha le facce piatte)
  flush(parts, mats, parent = this.tilt, smooth = false) {
    const THREE = this.THREE;
    for (const [key, list] of Object.entries(parts)) {
      if (!list.length) continue;
      const g = mergeAll(THREE, list);
      if (!smooth) g.computeVertexNormals();
      this.disposables.push(g);
      parent.add(new THREE.Mesh(g, mats[key]));
    }
  }

  buildKart(colors) {
    const THREE = this.THREE;
    const { trim, dark, chrome, rubber, mats, parts, put } = this.kit(colors);
    // vasca della carrozzeria (vista dall'alto, arrotondata)
    const shape = new THREE.Shape();
    const outline = [[-0.6, -1.0], [0.6, -1.0], [0.66, 0.2], [0.44, 0.92], [0.2, 1.14], [-0.2, 1.14], [-0.44, 0.92], [-0.66, 0.2]];
    shape.moveTo(...outline[0]);
    for (const p of outline.slice(1)) shape.lineTo(...p);
    shape.closePath();
    const tub = new THREE.ExtrudeGeometry(shape, { depth: 0.16, bevelEnabled: true, bevelSize: 0.07, bevelThickness: 0.07, bevelSegments: 3, curveSegments: 4 });
    tub.rotateX(Math.PI / 2);
    put(parts.paint, tub, 0, 0.36, 0);
    // muso a cupola
    put(parts.paint, new THREE.SphereGeometry(0.5, 22, 14), 0, 0.36, 0.6, 0, 0, 0, 0.84, 0.44, 1.08);
    // pance laterali
    for (const side of [-1, 1]) {
      put(parts.trim, new THREE.CapsuleGeometry(0.16, 0.86, 6, 12), side * 0.64, 0.33, -0.12, Math.PI / 2);
      put(parts.dark, new THREE.CapsuleGeometry(0.05, 0.7, 4, 8), side * 0.82, 0.33, -0.12, Math.PI / 2);
    }
    // paraurti davanti e dietro
    put(parts.dark, new THREE.CapsuleGeometry(0.08, 1.0, 4, 10), 0, 0.24, 1.26, 0, 0, Math.PI / 2);
    put(parts.dark, new THREE.CapsuleGeometry(0.08, 1.2, 4, 10), 0, 0.28, -1.12, 0, 0, Math.PI / 2);
    // sedile
    put(parts.dark, new THREE.BoxGeometry(0.52, 0.1, 0.46), 0, 0.42, -0.34);
    put(parts.dark, new THREE.BoxGeometry(0.54, 0.62, 0.12), 0, 0.74, -0.64, -0.28);
    // motore e scarichi
    put(parts.dark, new THREE.BoxGeometry(0.64, 0.36, 0.44), 0, 0.52, -0.94);
    put(parts.chrome, new THREE.CylinderGeometry(0.12, 0.12, 0.5, 14), 0, 0.74, -0.94, 0, 0, Math.PI / 2);
    for (let k = -2; k <= 2; k++) put(parts.dark, new THREE.BoxGeometry(0.03, 0.14, 0.36), k * 0.06, 0.78, -0.94);
    for (const side of [-1, 1]) put(parts.chrome, new THREE.CylinderGeometry(0.06, 0.05, 0.44, 12), side * 0.2, 0.52, -1.2, Math.PI / 2);
    // alettone
    put(parts.paint, new THREE.BoxGeometry(1.4, 0.06, 0.32), 0, 1.04, -1.12, 0.12);
    for (const side of [-1, 1]) {
      put(parts.trim, new THREE.BoxGeometry(0.05, 0.26, 0.38), side * 0.7, 0.98, -1.12);
      put(parts.dark, new THREE.BoxGeometry(0.05, 0.42, 0.06), side * 0.3, 0.82, -1.06);
    }
    // piantone dello sterzo
    put(parts.dark, new THREE.CylinderGeometry(0.03, 0.03, 0.46, 8), 0, 0.58, 0.38, WHEEL.tilt);
    this.flush(parts, mats);
    this.addSteeringWheel(dark, trim);
    for (const side of [-1, 1]) {
      this.addWheel(side * 0.76, 0.3, -0.72, 0.3, 0.34, false, { rubber, chrome, trim });
      this.addWheel(side * 0.7, 0.25, 0.84, 0.25, 0.26, true, { rubber, chrome, trim });
    }
  }

  // Volante (this.wheel, gira con lo sterzo), `up` metri più in alto di quello del kart.
  addSteeringWheel(dark, trim, up = 0) {
    const THREE = this.THREE;
    this.wheelUp = up;
    this.wheel = new THREE.Group();
    this.wheel.position.set(0, WHEEL.y + up, WHEEL.z);
    this.wheel.rotation.x = WHEEL.tilt;
    this.wheelSpin = new THREE.Group();
    this.wheel.add(this.wheelSpin);
    const ring = new THREE.Mesh(this.geo(new THREE.TorusGeometry(WHEEL.radius, 0.028, 8, 24)), dark);
    const hub = new THREE.Mesh(this.geo(new THREE.CylinderGeometry(0.05, 0.05, 0.04, 12)), trim);
    hub.rotation.x = Math.PI / 2;
    const spoke = new THREE.Mesh(this.geo(new THREE.BoxGeometry(WHEEL.radius * 2, 0.03, 0.02)), dark);
    this.wheelSpin.add(ring, hub, spoke);
    this.tilt.add(this.wheel);
  }

  // Ruota di raggio r e larghezza w; front: sterza. knobs: tasselli da fuoristrada attorno alla gomma.
  addWheel(x, y, z, r, w, front, { rubber, chrome, trim }, knobs = false) {
    const THREE = this.THREE;
    const pivot = new THREE.Group();
    pivot.position.set(x, y, z);
    const spin = new THREE.Group();
    pivot.add(spin);
    const core = knobs ? r * 0.92 : r;
    const tire = new THREE.Mesh(this.geo(new THREE.CylinderGeometry(core, core, w, 22)), rubber);
    tire.rotation.z = Math.PI / 2;
    const side = new THREE.Mesh(this.geo(new THREE.TorusGeometry(core * 0.86, core * 0.16, 6, 22)), rubber);
    side.rotation.y = Math.PI / 2;
    side.position.x = (x > 0 ? 1 : -1) * w * 0.42;
    const rim = new THREE.Mesh(this.geo(new THREE.CylinderGeometry(r * 0.58, r * 0.58, w + 0.02, 16)), chrome);
    rim.rotation.z = Math.PI / 2;
    const cap = new THREE.Mesh(this.geo(new THREE.CylinderGeometry(r * 0.3, r * 0.3, w + 0.05, 6)), trim);
    cap.rotation.z = Math.PI / 2;
    spin.add(tire, side, rim, cap);
    if (knobs) {
      const list = [];
      for (let k = 0; k < 14; k++) {
        const a = (k / 14) * Math.PI * 2;
        for (const s of [-1, 1]) {
          const g = new THREE.BoxGeometry(w * 0.4, r * 0.13, r * 0.2).toNonIndexed();
          g.translate(s * w * 0.27, r * 0.94, 0);
          g.rotateX(a + s * 0.11);
          list.push(g);
        }
      }
      spin.add(new THREE.Mesh(this.geo(mergeAll(THREE, list)), rubber));
    }
    this.tilt.add(pivot);
    this.wheels.push({ pivot, spin, r, front });
  }

  // Tubo dritto tra due punti [x, y, z], nella lista `list` (vedi kit).
  tube(put, list, a, b, r = 0.035) {
    const THREE = this.THREE;
    const [A, B] = [new THREE.Vector3(...a), new THREE.Vector3(...b)];
    const g = new THREE.CylinderGeometry(r, r, A.distanceTo(B), 8);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize()));
    const m = A.add(B).multiplyScalar(0.5);
    put(list, g, m.x, m.y, m.z);
  }

  // Buggy: pavimento e muso del colore del pilota, gabbia di tubi attorno al sedile col tettuccio, bracci lunghi e
  // molle delle sospensioni, motore dietro con le trombette, fari sul muso e sul tetto, antenna con la bandierina.
  buildBuggy(colors) {
    const THREE = this.THREE;
    const { trim, dark, chrome, rubber, mats, parts, put } = this.kit(colors);
    const T = (list, a, b, r) => this.tube(put, list, a, b, r);
    // pavimento, muso a cuneo e fianchi
    put(parts.dark, new THREE.BoxGeometry(0.9, 0.08, 1.7), 0, 0.42, -0.15);
    put(parts.paint, new THREE.SphereGeometry(0.5, 22, 14), 0, 0.56, 0.66, 0.12, 0, 0, 0.8, 0.42, 1.2);
    put(parts.trim, new THREE.BoxGeometry(0.16, 0.03, 0.8), 0, 0.77, 0.7, 0.16);
    for (const s of [-1, 1]) {
      put(parts.paint, new THREE.CapsuleGeometry(0.13, 0.95, 6, 14), s * 0.5, 0.56, -0.18, Math.PI / 2, 0, 0, 0.7, 1, 1.25);
      put(parts.trim, new THREE.BoxGeometry(0.02, 0.07, 0.9), s * 0.6, 0.6, -0.18);
    }
    // sedile
    put(parts.dark, new THREE.BoxGeometry(0.52, 0.12, 0.46), 0, 0.58, -0.36);
    put(parts.dark, new THREE.CapsuleGeometry(0.2, 0.42, 6, 14), 0, 0.95, -0.66, -0.2, 0, 0, 1.25, 1, 0.5);
    // gabbia: due archi, traverse sul tetto, tubi verso il muso e verso la coda
    for (const s of [-1, 1]) {
      T(parts.paint, [s * 0.52, 0.5, 0.42], [s * 0.42, 1.86, 0.02], 0.04);
      T(parts.paint, [s * 0.54, 0.5, -0.72], [s * 0.42, 1.88, -0.62], 0.04);
      T(parts.paint, [s * 0.42, 1.86, 0.02], [s * 0.42, 1.88, -0.62], 0.04);
      T(parts.paint, [s * 0.42, 1.88, -0.62], [s * 0.4, 0.72, -1.3], 0.035);
      T(parts.paint, [s * 0.52, 0.55, 0.42], [s * 0.3, 0.6, 1.12], 0.035);
      T(parts.dark, [s * 0.56, 0.88, 0.3], [s * 0.55, 0.88, -0.7], 0.03);
      // bracci e molle delle sospensioni
      T(parts.chrome, [s * 0.3, 0.46, 0.92], [s * 0.78, 0.34, 0.98], 0.032);
      T(parts.chrome, [s * 0.3, 0.58, 0.78], [s * 0.78, 0.38, 0.94], 0.028);
      T(parts.trim, [s * 0.34, 0.86, 0.62], [s * 0.7, 0.42, 0.94], 0.05);
      T(parts.chrome, [s * 0.4, 0.44, -0.6], [s * 0.76, 0.38, -0.9], 0.036);
      T(parts.trim, [s * 0.46, 1.06, -0.78], [s * 0.74, 0.46, -0.92], 0.055);
    }
    for (const [y, z] of [[1.86, 0.02], [1.88, -0.62]]) T(parts.paint, [-0.42, y, z], [0.42, y, z], 0.04);
    put(parts.trim, new THREE.BoxGeometry(0.8, 0.03, 0.6), 0, 1.91, -0.3); // tettuccio
    T(parts.dark, [-0.34, 0.5, 1.2], [0.34, 0.5, 1.2], 0.045); // paraurti
    // motore con le trombette e gli scarichi alti
    put(parts.dark, new THREE.BoxGeometry(0.56, 0.4, 0.5), 0, 0.66, -1.02);
    put(parts.chrome, new THREE.CylinderGeometry(0.12, 0.12, 0.5, 14), 0, 0.92, -1.02, 0, 0, Math.PI / 2);
    for (const s of [-1, 1]) {
      put(parts.chrome, new THREE.CylinderGeometry(0.09, 0.04, 0.22, 12), s * 0.14, 1.08, -1.02);
      put(parts.chrome, new THREE.CylinderGeometry(0.055, 0.045, 0.5, 12), s * 0.24, 0.72, -1.38, Math.PI / 2 - 0.35);
    }
    T(parts.dark, [0, 0.72, 0.52], [0, WHEEL.y + BUGGY_WHEEL_UP, WHEEL.z + 0.02], 0.03); // piantone
    T(parts.dark, [-0.44, 1.8, -0.62], [-0.46, 2.75, -0.72], 0.012); // antenna
    this.flush(parts, mats, this.tilt, true);
    // bandierina, fari sul muso e sul tetto
    const flag = new THREE.Mesh(this.geo(new THREE.PlaneGeometry(0.42, 0.26)), this.mat('flag', () => new THREE.MeshStandardMaterial({ color: colors[1], side: THREE.DoubleSide, roughness: 0.7 })));
    flag.position.set(-0.46, 2.6, -0.92);
    flag.rotation.y = Math.PI / 2;
    this.tilt.add(flag);
    this.addLamps([[-0.2, 0.62, 1.2], [0.2, 0.62, 1.2], [-0.28, 1.98, 0.02], [0, 1.98, 0.04], [0.28, 1.98, 0.02]], dark);
    this.addSteeringWheel(dark, trim, BUGGY_WHEEL_UP);
    for (const s of [-1, 1]) {
      this.addWheel(s * 0.86, 0.4, -0.92, 0.4, 0.4, false, { rubber, chrome, trim }, true);
      this.addWheel(s * 0.86, 0.33, 0.96, 0.33, 0.26, true, { rubber, chrome, trim }, true);
    }
  }

  // Fari tondi accesi, con la ghiera scura dietro.
  addLamps(spots, dark) {
    const THREE = this.THREE;
    const light = this.mat('lamp', () => new THREE.MeshBasicMaterial({ color: '#fff4c8', toneMapped: false }));
    const glass = this.geo(new THREE.SphereGeometry(0.075, 12, 8));
    const ring = this.geo(new THREE.CylinderGeometry(0.1, 0.07, 0.1, 14));
    ring.rotateX(Math.PI / 2);
    for (const p of spots) {
      const g = new THREE.Mesh(glass, light);
      g.position.set(p[0], p[1], p[2] + 0.03);
      g.userData.noShadow = true;
      const b = new THREE.Mesh(ring, dark);
      b.position.set(...p);
      this.tilt.add(g, b);
    }
  }

  // Quad: carena e serbatoio del colore del pilota, quattro parafanghi, sella, pedane, portapacchi di tubi davanti e
  // dietro (con la borsa), paraurti, marmitta e manubrio.
  buildQuad(colors) {
    const THREE = this.THREE;
    const { trim, dark, chrome, rubber, mats, parts, put } = this.kit(colors);
    const T = (list, a, b, r) => this.tube(put, list, a, b, r);
    // telaio e motore
    put(parts.dark, new THREE.BoxGeometry(0.42, 0.3, 1.3), 0, 0.5, 0);
    put(parts.chrome, new THREE.CylinderGeometry(0.15, 0.15, 0.5, 14), 0, 0.48, 0.02, 0, 0, Math.PI / 2);
    // carena davanti e serbatoio
    put(parts.paint, new THREE.SphereGeometry(0.42, 22, 14), 0, 0.82, 0.72, 0.1, 0, 0, 0.8, 0.55, 1.0);
    put(parts.paint, new THREE.SphereGeometry(0.34, 20, 12), 0, 0.88, 0.22, 0, 0, 0, 0.78, 0.7, 1.15);
    put(parts.trim, new THREE.BoxGeometry(0.12, 0.03, 0.6), 0, 1.05, 0.68, 0.18);
    // parafanghi: mezzi cilindri sopra le ruote
    for (const s of [-1, 1]) {
      for (const [z, r] of [[0.78, 0.48], [-0.78, 0.52]]) {
        const g = new THREE.CylinderGeometry(r, r, 0.42, 16, 1, false, -0.95, 1.9);
        g.rotateZ(Math.PI / 2);
        put(parts.paint, g, s * 0.62, 0.42, z);
        put(parts.trim, new THREE.BoxGeometry(0.03, 0.05, 0.5), s * 0.84, 0.42 + r * 0.99, z);
      }
      put(parts.dark, new THREE.BoxGeometry(0.34, 0.05, 0.62), s * 0.44, 0.36, 0.0); // pedane
      // bracci e molle
      T(parts.chrome, [s * 0.18, 0.46, 0.78], [s * 0.6, 0.36, 0.78], 0.035);
      T(parts.trim, [s * 0.2, 0.84, 0.66], [s * 0.54, 0.42, 0.78], 0.045);
      T(parts.chrome, [s * 0.18, 0.46, -0.78], [s * 0.6, 0.38, -0.78], 0.035);
      T(parts.trim, [s * 0.2, 0.86, -0.66], [s * 0.54, 0.44, -0.78], 0.045);
    }
    // sella e borsa dietro
    put(parts.dark, new THREE.CapsuleGeometry(0.2, 0.6, 6, 14), 0, 0.84, -0.4, Math.PI / 2, 0, 0, 1.0, 1, 0.72);
    put(parts.trim, new THREE.CapsuleGeometry(0.15, 0.4, 6, 14), 0, 1.16, -1.0, 0, 0, Math.PI / 2);
    // portapacchi e paraurti di tubi
    for (const [z, y] of [[-0.82, 1.0], [-1.16, 1.0], [0.66, 1.1], [1.0, 1.04]]) T(parts.dark, [-0.4, y, z], [0.4, y, z], 0.022);
    for (const x of [-0.4, -0.13, 0.13, 0.4]) {
      T(parts.dark, [x, 1.0, -0.82], [x, 1.0, -1.16], 0.02);
      T(parts.dark, [x, 1.1, 0.66], [x, 1.04, 1.0], 0.02);
    }
    T(parts.dark, [-0.34, 0.5, 1.22], [0.34, 0.5, 1.22], 0.04);
    for (const s of [-1, 1]) {
      T(parts.dark, [s * 0.34, 0.5, 1.22], [s * 0.2, 0.84, 1.06], 0.035);
      T(parts.dark, [s * 0.34, 0.5, 1.22], [s * 0.16, 0.42, 0.7], 0.035);
      T(parts.dark, [s * 0.3, 0.8, -0.7], [s * 0.38, 1.0, -0.86], 0.025);
    }
    put(parts.chrome, new THREE.CylinderGeometry(0.075, 0.06, 0.5, 12), 0.24, 0.66, -1.2, Math.PI / 2 - 0.15); // marmitta
    put(parts.chrome, new THREE.CylinderGeometry(0.075, 0.06, 0.5, 12), -0.24, 0.66, -1.2, Math.PI / 2 - 0.15);
    T(parts.dark, [0, 0.95, 0.42], [0, QUAD_BAR.y, QUAD_BAR.z], 0.035); // piantone
    this.flush(parts, mats, this.tilt, true);
    this.addLamps([[-0.2, 0.86, 1.08], [0.2, 0.86, 1.08]], dark);
    this.barAt = QUAD_BAR;
    this.addBar(QUAD_BAR, chrome, rubber);
    for (const s of [-1, 1]) {
      this.addWheel(s * 0.66, 0.38, -0.78, 0.38, 0.36, false, { rubber, chrome, trim }, true);
      this.addWheel(s * 0.66, 0.35, 0.78, 0.35, 0.3, true, { rubber, chrome, trim }, true);
    }
  }

  // Moto d'acqua: scafo bianco a V, coperta e cofano del colore del pilota, fascia dei dettagli, sella
  // lunga, pedane scure, manubrio (this.bar, gira con lo sterzo), maniglia e getto d'acqua dietro.
  buildJetski(colors) {
    const THREE = this.THREE;
    const { dark, chrome, rubber, mats, parts, put } = this.kit(colors);
    const outline = [
      [-0.5, -1.45], [0.5, -1.45], [0.6, -0.9], [0.62, 0], [0.55, 0.6], [0.38, 1.1], [0.16, 1.5], [0, 1.6],
      [-0.16, 1.5], [-0.38, 1.1], [-0.55, 0.6], [-0.62, 0], [-0.6, -0.9],
    ];
    const slab = (scale, depth, bevel) => {
      const shape = new THREE.Shape();
      shape.moveTo(outline[0][0] * scale, outline[0][1] * scale);
      for (const [x, y] of outline.slice(1)) shape.lineTo(x * scale, y * scale);
      shape.closePath();
      const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 3, curveSegments: 4 });
      g.rotateX(Math.PI / 2); // la sagoma vista dall'alto diventa orizzontale, lo spessore va verso il basso
      return g;
    };
    // scafo (bianco) con la carena a V sotto
    put(parts.hull, slab(1, 0.26, 0.08), 0, 0.3, 0);
    put(parts.hull, new THREE.CapsuleGeometry(0.36, 2.1, 6, 14), 0, 0.02, 0.05, Math.PI / 2, 0, 0, 1.3, 1, 0.5);
    // fascia colorata tra scafo e coperta
    put(parts.trim, slab(1.015, 0.05, 0.03), 0, 0.37, 0);
    // coperta e cofano
    put(parts.paint, slab(0.93, 0.14, 0.06), 0, 0.5, 0);
    put(parts.paint, new THREE.SphereGeometry(0.5, 24, 14), 0, 0.55, 0.64, 0, 0, 0, 0.92, 0.5, 1.25);
    put(parts.dark, new THREE.SphereGeometry(0.22, 16, 10), 0, 0.9, 0.3, 0, 0, 0, 1.15, 0.7, 1);
    // parabrezza fumé
    put(parts.dark, new THREE.BoxGeometry(0.46, 0.02, 0.28), 0, 0.98, 0.5, -0.65);
    // sella lunga con la gobba dietro
    put(parts.dark, new THREE.CapsuleGeometry(0.21, 1.0, 6, 14), 0, 0.72, -0.52, Math.PI / 2, 0, 0, 1.05, 1, 0.7);
    put(parts.trim, new THREE.CapsuleGeometry(0.17, 0.25, 6, 12), 0, 0.8, -1.02, Math.PI / 2, 0, 0, 1.1, 1, 0.7);
    for (const side of [-1, 1]) {
      // pedane antiscivolo ai lati della sella
      put(parts.rubber, new THREE.BoxGeometry(0.24, 0.04, 1.15), side * 0.42, 0.565, -0.42);
      // pinne dietro
      put(parts.trim, new THREE.BoxGeometry(0.05, 0.14, 0.42), side * 0.6, 0.12, -1.12);
      // specchietti
      put(parts.dark, new THREE.BoxGeometry(0.12, 0.08, 0.03), side * 0.36, 0.86, 0.6, 0, side * 0.3, 0);
    }
    // piattaforma di poppa, maniglia e getto d'acqua
    put(parts.rubber, new THREE.BoxGeometry(0.9, 0.04, 0.32), 0, 0.53, -1.26);
    put(parts.chrome, new THREE.TorusGeometry(0.14, 0.022, 8, 16, Math.PI), 0, 0.82, -1.22, 0, Math.PI / 2, 0);
    put(parts.chrome, new THREE.CylinderGeometry(0.1, 0.12, 0.3, 14), 0, 0.08, -1.5, Math.PI / 2);
    // piantone del manubrio
    put(parts.dark, new THREE.CylinderGeometry(0.035, 0.05, 0.32, 10), 0, 1.0, 0.27, -0.35);
    this.flush(parts, mats);
    // manubrio
    this.barAt = BAR;
    this.bar = new THREE.Group();
    this.bar.position.set(0, BAR.y, BAR.z);
    const bar = new THREE.Mesh(this.geo(new THREE.CylinderGeometry(0.022, 0.022, BAR.half * 2 + 0.06, 10)), chrome);
    bar.rotation.z = Math.PI / 2;
    this.bar.add(bar);
    for (const side of [-1, 1]) {
      const grip = new THREE.Mesh(this.geo(new THREE.CylinderGeometry(0.034, 0.034, 0.15, 10)), rubber);
      grip.rotation.z = Math.PI / 2;
      grip.position.x = side * (BAR.half - 0.02);
      this.bar.add(grip);
    }
    this.bar.add(new THREE.Mesh(this.geo(new THREE.BoxGeometry(0.12, 0.06, 0.08)), dark));
    this.tilt.add(this.bar);
  }

  // Navicella spaziale: fusoliera a punta del colore del pilota, pancia scura, due motori ai lati con gli
  // ugelli che si illuminano (this.thrusters, più forti con la velocità), ali a freccia con le luci rossa e
  // verde, deriva, abitacolo aperto col parabrezza, cloche (this.bar) e la luce azzurra sotto, perché
  // fluttua sopra la pista.
  buildShip(colors) {
    const THREE = this.THREE;
    const { dark, chrome, mats, parts, put } = this.kit(colors);
    const outline = [
      [-0.48, -1.3], [0.48, -1.3], [0.6, -0.6], [0.58, 0.3], [0.4, 1.0], [0.16, 1.6], [-0.16, 1.6], [-0.4, 1.0],
      [-0.58, 0.3], [-0.6, -0.6],
    ];
    const shape = new THREE.Shape();
    shape.moveTo(...outline[0]);
    for (const p of outline.slice(1)) shape.lineTo(...p);
    shape.closePath();
    const body = new THREE.ExtrudeGeometry(shape, { depth: 0.2, bevelEnabled: true, bevelSize: 0.08, bevelThickness: 0.08, bevelSegments: 3, curveSegments: 4 });
    body.rotateX(Math.PI / 2);
    put(parts.paint, body, 0, 0.62, 0);
    // pancia scura arrotondata e muso
    put(parts.dark, new THREE.CapsuleGeometry(0.38, 1.9, 6, 14), 0, 0.36, 0.05, Math.PI / 2, 0, 0, 1.25, 1, 0.42);
    put(parts.paint, new THREE.SphereGeometry(0.45, 22, 14), 0, 0.6, 1.0, 0, 0, 0, 0.78, 0.42, 1.35);
    put(parts.trim, new THREE.SphereGeometry(0.2, 16, 10), 0, 0.66, 1.62, 0, 0, 0, 0.6, 0.5, 0.9);
    // fascia dei dettagli lungo i fianchi
    for (const side of [-1, 1]) put(parts.trim, new THREE.BoxGeometry(0.04, 0.07, 1.8), side * 0.66, 0.5, -0.1, 0, side * 0.03, 0);
    // abitacolo: sedile, schienale, cruscotto e piantone della cloche
    put(parts.dark, new THREE.BoxGeometry(0.5, 0.1, 0.46), 0, 0.66, -0.36);
    put(parts.dark, new THREE.BoxGeometry(0.52, 0.6, 0.12), 0, 0.96, -0.66, -0.25);
    put(parts.dark, new THREE.BoxGeometry(0.66, 0.18, 0.3), 0, 0.8, 0.56, -0.35);
    put(parts.dark, new THREE.CylinderGeometry(0.03, 0.04, 0.3, 8), 0, 0.88, 0.32, -0.5);
    // motori ai lati
    for (const side of [-1, 1]) {
      put(parts.trim, new THREE.CylinderGeometry(0.21, 0.25, 1.3, 18), side * 0.8, 0.52, -0.5, Math.PI / 2);
      put(parts.paint, new THREE.SphereGeometry(0.21, 16, 10), side * 0.8, 0.52, 0.15, 0, 0, 0, 1, 1, 1.4);
      put(parts.chrome, new THREE.TorusGeometry(0.23, 0.045, 8, 20), side * 0.8, 0.52, -1.16);
      put(parts.dark, new THREE.CylinderGeometry(0.19, 0.19, 0.06, 18), side * 0.8, 0.52, -1.15, Math.PI / 2);
      // ali a freccia, un po' all'ingiù
      put(parts.paint, new THREE.BoxGeometry(0.95, 0.05, 0.62), side * 1.42, 0.44, -0.62, 0, side * 0.42, side * -0.1);
      put(parts.trim, new THREE.BoxGeometry(0.06, 0.24, 0.4), side * 1.86, 0.5, -0.88, 0, side * 0.42, 0);
    }
    // deriva sul retro
    put(parts.trim, new THREE.BoxGeometry(0.05, 0.5, 0.5), 0, 0.9, -1.05, -0.45);
    this.flush(parts, mats);
    // parabrezza
    const glass = this.mat('glass', () => new THREE.MeshPhysicalMaterial({ color: '#9ff3ff', transparent: true, opacity: 0.38, roughness: 0.05, metalness: 0.1, clearcoat: 1 }));
    const shield = new THREE.Mesh(this.geo(new THREE.SphereGeometry(0.42, 20, 10, 0, Math.PI, 0, Math.PI / 2)), glass);
    shield.rotation.y = -Math.PI / 2;
    shield.scale.set(0.8, 0.55, 1.05);
    shield.position.set(0, 0.84, 0.66);
    shield.userData.noShadow = true;
    this.tilt.add(shield);
    // ugelli che si illuminano (luce dei motori) e luci delle ali
    const glow = (color, opacity) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
    this.thrusters = [];
    const plumeGeo = this.geo(new THREE.ConeGeometry(0.17, 1, 14, 1, true));
    plumeGeo.rotateX(-Math.PI / 2);
    plumeGeo.translate(0, 0, -0.5);
    for (const side of [-1, 1]) {
      const disc = new THREE.Mesh(this.geo(new THREE.CircleGeometry(0.17, 18)), glow('#7fe8ff', 0.95));
      disc.position.set(side * 0.8, 0.52, -1.19);
      disc.rotation.y = Math.PI;
      const plume = new THREE.Mesh(plumeGeo, glow('#36b8ff', 0.55));
      plume.position.set(side * 0.8, 0.52, -1.2);
      this.disposables.push(disc.material, plume.material);
      for (const o of [disc, plume]) o.userData.noShadow = true;
      this.tilt.add(disc, plume);
      this.thrusters.push({ disc, plume });
      const tip = new THREE.Mesh(this.geo(new THREE.SphereGeometry(0.06, 10, 8)), glow(side > 0 ? '#ff4040' : '#40ff70', 1));
      tip.position.set(side * 1.86, 0.64, -0.92);
      tip.userData.noShadow = true;
      this.disposables.push(tip.material);
      this.tilt.add(tip);
    }
    // luce azzurra sotto: la navicella fluttua
    this.hover = new THREE.Mesh(this.geo(new THREE.CircleGeometry(1, 24)), glow('#58d8ff', 0.4));
    this.hover.rotation.x = Math.PI / 2;
    this.hover.scale.set(0.8, 1.5, 1);
    this.hover.position.set(0, 0.14, 0);
    this.hover.userData.noShadow = true;
    this.disposables.push(this.hover.material);
    this.tilt.add(this.hover);
    // cloche
    this.barAt = SHIP_BAR;
    this.bar = new THREE.Group();
    this.bar.position.set(0, SHIP_BAR.y, SHIP_BAR.z);
    const bar = new THREE.Mesh(this.geo(new THREE.CylinderGeometry(0.024, 0.024, SHIP_BAR.half * 2, 10)), chrome);
    bar.rotation.z = Math.PI / 2;
    this.bar.add(bar);
    for (const side of [-1, 1]) {
      const grip = new THREE.Mesh(this.geo(new THREE.CylinderGeometry(0.035, 0.035, 0.13, 10)), dark);
      grip.position.set(side * (SHIP_BAR.half - 0.02), 0.04, 0);
      this.bar.add(grip);
    }
    this.tilt.add(this.bar);
  }

  // Deltaplano: vela a triangolo (sailTexture: colori e faccia del pilota) un po' curva e con le punte più
  // basse, tubi del bordo d'attacco e chiglia, antenna coi tiranti sopra, trapezio (this.bar, segue lo sterzo),
  // imbrago con le gambe dentro, le cinghie che lo appendono e due bombolette di lacca per il turbo.
  buildHangGlider(colors, face) {
    const THREE = this.THREE;
    const { chrome, rubber, mats, parts, put } = this.kit(colors);
    const { y: Y, nose, span, tip, tail } = SAIL;
    // forma della vela: bordo d'attacco e d'uscita lungo l'ala (u da -1 a 1), altezza
    const lead = (u) => nose + (tip - nose) * Math.abs(u) ** 0.94;
    const trail = (u) => tail + (tip - 0.22 - tail) * Math.abs(u) + Math.abs(Math.sin(u * Math.PI * 3)) * 0.05;
    const up = (u, v) => Y - 0.3 * Math.abs(u) ** 1.6 + Math.sin(v * Math.PI) * 0.13 * (1 - Math.abs(u) * 0.7) + Math.sin(Math.abs(u) * Math.PI) * 0.09 * v;
    const NU = 28;
    const NV = 6;
    const sail = new THREE.PlaneGeometry(1, 1, NU, NV);
    const p = sail.attributes.position;
    const uv = sail.attributes.uv;
    for (let j = 0; j <= NV; j++) {
      for (let i = 0; i <= NU; i++) {
        const k = j * (NU + 1) + i;
        const u = 1 - (i / NU) * 2; // da sinistra (+X) a destra: visto da dietro l'immagine è dritta
        const v = j / NV;
        const x = u * span;
        const z = lead(u) + (trail(u) - lead(u)) * v;
        p.setXYZ(k, x, up(u, v), z);
        // immagine vista dall'alto (non si deforma con la curva dell'ala)
        uv.setXY(k, i / NU, (z - (tip - 0.24)) / (nose - (tip - 0.24)));
      }
    }
    sail.computeVertexNormals();
    this.geo(sail);
    const tex = sailTexture(colors[0], colors[1], face);
    this.disposables.push(tex);
    const mat = this.mat('sail', () => new THREE.MeshStandardMaterial({ map: tex, side: THREE.DoubleSide, roughness: 0.55, emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: 0.12 }));
    this.tilt.add(new THREE.Mesh(sail, mat));
    // tubi: da un punto all'altro
    const tube = (list, a, b, r) => {
      const A = new THREE.Vector3(...a);
      const d = new THREE.Vector3(...b).sub(A);
      const g = new THREE.CylinderGeometry(r, r, d.length(), 8).toNonIndexed();
      g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize()));
      const m = A.addScaledVector(d, 0.5);
      put(list, g, m.x, m.y, m.z);
    };
    for (const side of [-1, 1]) {
      for (let i = 0; i < 6; i++) {
        const [a, b] = [(side * i) / 6, (side * (i + 1)) / 6];
        tube(parts.dark, [a * span, up(a, 0), lead(a)], [b * span, up(b, 0), lead(b)], 0.032);
      }
      // traversa sotto la vela
      tube(parts.chrome, [0, Y - 0.02, 0.1], [side * span * 0.62, up(0.62, 0.3) - 0.04, 0.02], 0.022);
    }
    tube(parts.chrome, [0, Y - 0.01, nose], [0, Y - 0.01, tail - 0.3], 0.026); // chiglia
    tube(parts.chrome, [0, Y, 0.05], [0, Y + 0.5, 0.02], 0.02); // antenna
    // imbrago: sacco con le gambe dentro, fascia al petto e cinghie
    put(parts.trim, new THREE.CapsuleGeometry(0.19, 0.62, 6, 16), 0, 0.9, -0.86, Math.PI / 2, 0, 0, 1.12, 1, 0.92);
    put(parts.dark, new THREE.CapsuleGeometry(0.2, 0.1, 4, 16), 0, 0.9, -0.62, Math.PI / 2, 0, 0, 1.12, 1, 0.94);
    // bombolette di lacca ai lati (da qui escono le fiamme del turbo)
    for (const side of [-1, 1]) {
      put(parts.chrome, new THREE.CylinderGeometry(0.075, 0.075, 0.42, 14), side * 0.29, 0.92, -0.92, Math.PI / 2);
      put(parts.paint, new THREE.CylinderGeometry(0.078, 0.078, 0.18, 14), side * 0.29, 0.92, -0.9, Math.PI / 2);
      put(parts.dark, new THREE.CylinderGeometry(0.035, 0.05, 0.08, 10), side * 0.29, 0.92, -1.17, Math.PI / 2);
    }
    this.flush(parts, mats);
    // tiranti e cinghie
    const T = [0, Y + 0.5, 0.02];
    const at = (u, v, d = 0) => [u * span, up(u, v) + d, lead(u) + (trail(u) - lead(u)) * v];
    const pairs = [T, at(0.62, 0.1), T, at(-0.62, 0.1), T, [0, Y, nose], T, [0, Y, tail - 0.25]];
    for (const side of [-1, 1]) {
      const h = [side * GLIDER_BAR.half, GLIDER_BAR.y, GLIDER_BAR.z];
      pairs.push(h, at(side * 0.62, 0.1), h, [0, Y, nose], h, [0, Y, tail - 0.25]);
      pairs.push([side * 0.16, 1.0, -0.5], [0, Y, -0.08], [side * 0.14, 1.0, -0.95], [0, Y, -0.1]);
    }
    this.tilt.add(new THREE.LineSegments(
      this.geo(new THREE.BufferGeometry().setFromPoints(pairs.map((v) => new THREE.Vector3(...v)))),
      this.mat('line', () => new THREE.LineBasicMaterial({ color: '#2b2b33' })),
    ));
    // trapezio: due montanti dalla chiglia alla barra
    this.barAt = GLIDER_BAR;
    this.bar = new THREE.Group();
    this.bar.position.set(0, GLIDER_BAR.y, GLIDER_BAR.z);
    const B = GLIDER_BAR;
    const bar = { chrome: [], rubber: [] };
    tube(bar.chrome, [-B.half - 0.06, 0, 0], [B.half + 0.06, 0, 0], 0.022);
    for (const side of [-1, 1]) {
      tube(bar.chrome, [side * (B.half + 0.05), 0, 0], [side * 0.05, Y - B.y - 0.02, -B.z], 0.022);
      tube(bar.rubber, [side * (B.half - 0.1), 0, 0], [side * (B.half + 0.02), 0, 0], 0.033);
    }
    this.flush(bar, { chrome, rubber }, this.bar);
    this.tilt.add(this.bar);
  }

  // Carrello da miniera: vasca svasata di assi (colore del pilota e, una sì e una no, dei dettagli), cerchi e
  // spigoli di ferro coi bulloni, respingenti, due assi con le ruote (this.wheels) e la sbarra (this.bar).
  buildMinecart(colors) {
    const THREE = this.THREE;
    const { dark, chrome, mats, parts, put } = this.kit(colors);
    const y0 = 0.46;
    const y1 = 1.02;
    const h = y1 - y0;
    const bottom = [0.5, 0.78]; // mezza larghezza e mezza lunghezza in basso
    const top = [0.68, 1.02]; // e in alto
    const rows = 4;
    const tiltX = Math.atan((top[0] - bottom[0]) / h);
    const tiltZ = Math.atan((top[1] - bottom[1]) / h);
    for (let i = 0; i < rows; i++) {
      const t = (i + 0.5) / rows;
      const w = bottom[0] + (top[0] - bottom[0]) * t;
      const l = bottom[1] + (top[1] - bottom[1]) * t;
      const y = y0 + h * t;
      const list = i === 2 ? parts.trim : parts.paint;
      for (const s of [-1, 1]) {
        put(list, new THREE.BoxGeometry(0.06, h / rows - 0.012, l * 2), s * w, y, 0, 0, 0, -s * tiltX);
        put(list, new THREE.BoxGeometry(w * 2, h / rows - 0.012, 0.06), 0, y, s * l, s * tiltZ);
      }
    }
    // fondo, telaio e respingenti
    put(parts.dark, new THREE.BoxGeometry(bottom[0] * 2, 0.08, bottom[1] * 2), 0, y0, 0);
    for (const s of [-1, 1]) {
      put(parts.dark, new THREE.BoxGeometry(0.12, 0.14, 1.9), s * 0.4, 0.36, 0);
      put(parts.dark, new THREE.BoxGeometry(0.86, 0.14, 0.12), 0, 0.36, s * 0.9);
      put(parts.chrome, new THREE.CylinderGeometry(0.1, 0.1, 0.16, 12), 0.28, 0.36, s * 1.03, Math.PI / 2);
      put(parts.chrome, new THREE.CylinderGeometry(0.1, 0.1, 0.16, 12), -0.28, 0.36, s * 1.03, Math.PI / 2);
      // bordo in alto
      put(parts.chrome, new THREE.CapsuleGeometry(0.045, top[1] * 2, 4, 8), s * top[0], y1 + 0.02, 0, Math.PI / 2);
      put(parts.chrome, new THREE.CapsuleGeometry(0.045, top[0] * 2, 4, 8), 0, y1 + 0.02, s * top[1], 0, 0, Math.PI / 2);
      for (const u of [-1, 1]) {
        // spigoli e cerchi di ferro
        const lean = new THREE.Vector3(s * (top[0] - bottom[0]), h, u * (top[1] - bottom[1]));
        const e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), lean.clone().normalize()));
        put(parts.dark, new THREE.CylinderGeometry(0.06, 0.06, lean.length(), 8), s * (top[0] + bottom[0]) / 2, (y0 + y1) / 2, u * (top[1] + bottom[1]) / 2, e.x, e.y, e.z);
        put(parts.dark, new THREE.BoxGeometry(0.05, h, 0.09), s * ((top[0] + bottom[0]) / 2 + 0.03), (y0 + y1) / 2, u * 0.42, 0, 0, -s * tiltX);
        for (const v of [0.15, 0.5, 0.85]) put(parts.chrome, new THREE.SphereGeometry(0.03, 8, 6), s * (bottom[0] + (top[0] - bottom[0]) * v + 0.06), y0 + h * v, u * 0.42);
      }
    }
    // montanti della sbarra e lanterna davanti
    for (const s of [-1, 1]) put(parts.dark, new THREE.CylinderGeometry(0.025, 0.03, 0.72, 8), s * CART_BAR.half * 0.8, 1.0, 0.52, -0.5);
    put(parts.dark, new THREE.CylinderGeometry(0.11, 0.13, 0.05, 10), 0, 0.98, 1.16);
    put(parts.dark, new THREE.ConeGeometry(0.13, 0.1, 10), 0, 1.24, 1.16);
    this.flush(parts, mats);
    const lamp = new THREE.Mesh(this.geo(new THREE.CylinderGeometry(0.085, 0.085, 0.2, 10)), this.mat('lamp', () => new THREE.MeshBasicMaterial({ color: '#ffe08a', toneMapped: false })));
    lamp.position.set(0, 1.1, 1.16);
    lamp.userData.noShadow = true;
    this.tilt.add(lamp);
    // assi con le ruote (col bordino, come quelle dei treni)
    for (const z of [-0.55, 0.55]) {
      const pivot = new THREE.Group();
      pivot.position.set(0, 0.2, z);
      const spin = new THREE.Group();
      pivot.add(spin);
      const w = { dark: [], chrome: [] };
      put(w.dark, new THREE.CylinderGeometry(0.045, 0.045, 1.1, 8), 0, 0, 0, 0, 0, Math.PI / 2);
      for (const s of [-1, 1]) {
        put(w.chrome, new THREE.CylinderGeometry(0.2, 0.2, 0.1, 18), s * 0.52, 0, 0, 0, 0, Math.PI / 2);
        put(w.dark, new THREE.CylinderGeometry(0.245, 0.245, 0.035, 18), s * 0.46, 0, 0, 0, 0, Math.PI / 2);
        for (let k = 0; k < 3; k++) put(w.dark, new THREE.BoxGeometry(0.03, 0.34, 0.05), s * 0.575, 0, 0, (k * Math.PI) / 3);
      }
      this.flush(w, { dark, chrome }, spin);
      this.tilt.add(pivot);
      this.wheels.push({ pivot, spin, r: 0.2, front: false });
    }
    this.barAt = CART_BAR;
    this.addBar(CART_BAR, chrome, dark);
  }

  // Motoslitta: cofano a punta del colore del pilota, parabrezza, fari, sella, tunnel sopra il cingolo con le
  // costole, pedane, portapacchi con la bomboletta di lacca, e due sci che girano con lo sterzo (this.skis).
  buildSnowmobile(colors) {
    const THREE = this.THREE;
    const { chrome, rubber, trim, dark, mats, parts, put } = this.kit(colors);
    // cingolo
    put(parts.rubber, new THREE.CapsuleGeometry(0.19, 1.25, 6, 14), 0, 0.2, -0.62, Math.PI / 2, 0, 0, 1.35, 1, 1);
    for (let k = 0; k < 9; k++) put(parts.rubber, new THREE.BoxGeometry(0.52, 0.05, 0.05), 0, 0.02, -1.22 + k * 0.15);
    for (const s of [-1, 1]) for (const z of [-1.2, -0.75, -0.3]) put(parts.chrome, new THREE.CylinderGeometry(0.11, 0.11, 0.04, 12), s * 0.27, 0.2, z, 0, 0, Math.PI / 2);
    // tunnel e fianchi
    put(parts.paint, new THREE.BoxGeometry(0.62, 0.12, 1.55), 0, 0.46, -0.6);
    for (const s of [-1, 1]) {
      put(parts.paint, new THREE.BoxGeometry(0.05, 0.2, 1.4), s * 0.31, 0.36, -0.55);
      put(parts.trim, new THREE.BoxGeometry(0.03, 0.06, 1.3), s * 0.34, 0.42, -0.55);
      put(parts.rubber, new THREE.BoxGeometry(0.24, 0.04, 1.0), s * 0.45, 0.3, -0.32); // pedane
    }
    // cofano: pancia, muso e gobba davanti al manubrio
    put(parts.dark, new THREE.SphereGeometry(0.5, 22, 12), 0, 0.36, 0.55, 0, 0, 0, 0.86, 0.45, 1.25);
    put(parts.paint, new THREE.SphereGeometry(0.5, 24, 14), 0, 0.52, 0.55, 0, 0, 0, 0.9, 0.6, 1.3);
    put(parts.paint, new THREE.SphereGeometry(0.34, 20, 12), 0, 0.76, 0.42, -0.2, 0, 0, 1.0, 0.7, 1.15);
    for (const s of [-1, 1]) put(parts.trim, new THREE.BoxGeometry(0.03, 0.12, 0.75), s * 0.43, 0.58, 0.55, 0, s * -0.12, s * 0.25);
    put(parts.dark, new THREE.BoxGeometry(0.42, 0.02, 0.34), 0, 1.04, 0.58, -0.75); // parabrezza fumé
    // sella e portapacchi con la bomboletta
    put(parts.dark, new THREE.CapsuleGeometry(0.2, 0.85, 6, 14), 0, 0.7, -0.5, Math.PI / 2, 0, 0, 1.05, 1, 0.75);
    put(parts.trim, new THREE.CapsuleGeometry(0.16, 0.2, 6, 12), 0, 0.8, -1.0, Math.PI / 2, 0, 0, 1.1, 1, 0.8);
    put(parts.chrome, new THREE.CylinderGeometry(0.09, 0.09, 0.4, 14), 0, 0.62, -1.24, 0, 0, Math.PI / 2);
    put(parts.dark, new THREE.CylinderGeometry(0.035, 0.05, 0.34, 10), 0, 0.98, 0.24, -0.35); // piantone
    for (const s of [-1, 1]) put(parts.chrome, new THREE.CylinderGeometry(0.055, 0.045, 0.3, 10), s * 0.2, 0.42, -1.42, Math.PI / 2);
    // bracci degli sci
    for (const s of [-1, 1]) {
      put(parts.chrome, new THREE.CylinderGeometry(0.03, 0.03, 0.42, 8), s * 0.46, 0.34, 0.72, 0, 0, s * 1.0);
      put(parts.dark, new THREE.CylinderGeometry(0.045, 0.045, 0.34, 8), s * 0.58, 0.26, 0.74);
    }
    this.flush(parts, mats, this.tilt, true);
    // fari
    const light = this.mat('lamp', () => new THREE.MeshBasicMaterial({ color: '#fff4c8', toneMapped: false }));
    for (const s of [-1, 1]) {
      const l = new THREE.Mesh(this.geo(new THREE.SphereGeometry(0.08, 12, 8)), light);
      l.position.set(s * 0.2, 0.6, 1.13);
      l.userData.noShadow = true;
      this.tilt.add(l);
    }
    // sci
    this.skis = [];
    for (const s of [-1, 1]) {
      const ski = new THREE.Group();
      ski.position.set(s * 0.58, 0.05, 0.74);
      const p = { trim: [], dark: [] };
      put(p.trim, new THREE.BoxGeometry(0.17, 0.035, 1.05), 0, 0, 0);
      put(p.trim, new THREE.BoxGeometry(0.17, 0.035, 0.32), 0, 0.075, 0.64, -0.5);
      put(p.dark, new THREE.TorusGeometry(0.1, 0.018, 6, 12, Math.PI), 0, 0.12, 0.74, 0, 0, 0);
      put(p.dark, new THREE.BoxGeometry(0.06, 0.1, 0.3), 0, 0.06, 0);
      this.flush(p, { trim, dark }, ski, true);
      this.tilt.add(ski);
      this.skis.push(ski);
    }
    this.barAt = SLED_BAR;
    this.addBar(SLED_BAR, chrome, rubber);
  }

  // Manubrio (o sbarra) con le manopole, in this.bar.
  addBar(B, metal, grip) {
    const THREE = this.THREE;
    this.bar = new THREE.Group();
    this.bar.position.set(0, B.y, B.z);
    const bar = new THREE.Mesh(this.geo(new THREE.CylinderGeometry(0.024, 0.024, B.half * 2 + 0.06, 10)), metal);
    bar.rotation.z = Math.PI / 2;
    this.bar.add(bar);
    for (const side of [-1, 1]) {
      const g = new THREE.Mesh(this.geo(new THREE.CylinderGeometry(0.035, 0.035, 0.15, 10)), grip);
      g.rotation.z = Math.PI / 2;
      g.position.x = side * (B.half - 0.02);
      this.bar.add(g);
    }
    this.tilt.add(this.bar);
  }

  // Parti uguali per i mezzi (in posti diversi): facce del pilota, fiamme del turbo, aura, ombra.
  buildCommon(colors, face) {
    const THREE = this.THREE;
    const jet = this.vehicle === 'jetski';
    const ship = this.vehicle === 'ship';
    const hang = this.vehicle === 'hangglider';
    const cart = this.vehicle === 'minecart';
    const sled = this.vehicle === 'snowmobile';
    const buggy = this.vehicle === 'buggy';
    const quad = this.vehicle === 'quad';
    // facce del pilota: dietro e davanti, un po' inclinate (si vedono bene e lasciano vedere il pilota)
    // (sul deltaplano la faccia è disegnata sulla vela)
    if (face && !hang) {
      const tex = new THREE.CanvasTexture(face);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.magFilter = THREE.NearestFilter;
      tex.minFilter = THREE.NearestFilter;
      tex.generateMipmaps = false;
      this.disposables.push(tex);
      const plateMat = this.mat('plate', () => new THREE.MeshStandardMaterial({ map: tex, transparent: true, alphaTest: 0.3, roughness: 0.6 }));
      const plateBg = this.mat('plateBg', () => new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.5 }));
      const back = new THREE.Group();
      const disc = new THREE.Mesh(this.geo(new THREE.CircleGeometry(0.27, 24)), plateBg);
      const pic = new THREE.Mesh(this.geo(new THREE.PlaneGeometry(0.46, 0.46)), plateMat);
      pic.position.z = 0.005;
      back.add(disc, pic);
      if (ship) {
        back.position.set(0, 0.74, -1.36);
        back.rotation.set(0.3, Math.PI, 0);
        back.scale.setScalar(0.76);
      } else if (jet) {
        back.position.set(0, 0.66, -1.34);
        back.rotation.set(0.25, Math.PI, 0);
        back.scale.setScalar(0.78);
      } else if (cart) {
        back.position.set(0, 0.76, -1.0);
        back.rotation.set(-0.4, Math.PI, 0);
        back.scale.setScalar(1);
      } else if (sled) {
        back.position.set(0, 0.86, -1.3);
        back.rotation.set(0.25, Math.PI, 0);
        back.scale.setScalar(0.8);
      } else if (buggy) {
        back.position.set(0, 1.62, -0.86);
        back.rotation.set(0.1, Math.PI, 0);
        back.scale.setScalar(0.95);
      } else if (quad) {
        back.position.set(0, 0.86, -1.32);
        back.rotation.set(0.12, Math.PI, 0);
        back.scale.setScalar(0.85);
      } else {
        back.position.set(0, 0.5, -1.2);
        back.rotation.set(0.35, Math.PI, 0);
        back.scale.setScalar(0.82);
      }
      this.tilt.add(back);
      const front = back.clone();
      if (ship) {
        front.position.set(0, 0.74, 1.24);
        front.rotation.set(-1.15, 0, 0);
        front.scale.setScalar(0.7);
      } else if (jet) {
        front.position.set(0, 0.79, 1.0);
        front.rotation.set(-1.05, 0, 0);
        front.scale.setScalar(0.72);
      } else if (cart) {
        front.position.set(0.36, 0.76, 0.98);
        front.rotation.set(0.4, 0, 0);
        front.scale.setScalar(0.8);
      } else if (sled) {
        front.position.set(0, 0.83, 0.84);
        front.rotation.set(-1.1, 0, 0);
        front.scale.setScalar(0.66);
      } else if (buggy) {
        front.position.set(0, 0.76, 0.98);
        front.rotation.set(-0.95, 0, 0);
        front.scale.setScalar(0.8);
      } else if (quad) {
        front.position.set(0, 0.74, 1.22);
        front.rotation.set(-0.2, 0, 0);
        front.scale.setScalar(0.62);
      } else {
        front.position.set(0, 0.6, 1.02);
        front.rotation.set(-0.9, 0, 0);
        front.scale.setScalar(0.85);
      }
      this.tilt.add(front);
      for (const g of [back, front]) g.traverse((o) => { o.userData.noShadow = true; });
    }
    // fiamme del turbo (dagli scarichi del kart, dal getto della moto d'acqua)
    this.flames = [];
    const flameGeo = this.geo(new THREE.ConeGeometry(0.11, 0.6, 12, 1, true));
    flameGeo.rotateX(-Math.PI / 2);
    flameGeo.translate(0, 0, -0.3);
    const coreGeo = this.geo(new THREE.ConeGeometry(0.06, 0.34, 10, 1, true));
    coreGeo.rotateX(-Math.PI / 2);
    coreGeo.translate(0, 0, -0.17);
    for (const side of [-1, 1]) {
      const outer = new THREE.Mesh(flameGeo, new THREE.MeshBasicMaterial({ color: '#ff7a1a', transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
      const core = new THREE.Mesh(coreGeo, new THREE.MeshBasicMaterial({ color: '#fff3c0', transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
      const g = new THREE.Group();
      g.add(outer, core);
      if (ship) g.position.set(side * 0.8, 0.52, -1.25);
      else if (jet) g.position.set(side * 0.07, 0.12, -1.66);
      else if (hang) g.position.set(side * 0.29, 0.92, -1.2);
      else if (cart) g.position.set(side * 0.34, 0.4, -1.12);
      else if (sled) g.position.set(side * 0.2, 0.42, -1.58);
      else if (buggy) g.position.set(side * 0.24, 0.82, -1.64);
      else if (quad) g.position.set(side * 0.24, 0.7, -1.46);
      else g.position.set(side * 0.2, 0.52, -1.42);
      g.visible = false;
      outer.userData.noShadow = true;
      core.userData.noShadow = true;
      this.disposables.push(outer.material, core.material);
      this.tilt.add(g);
      this.flames.push({ g, outer, core });
    }
    // deltaplano (si apre sul trampolino; solo il kart: la navicella vola coi motori)
    this.glider = new THREE.Group();
    if (this.vehicle !== 'kart') this.glider.visible = false;
    const wingGeo = this.geo(new THREE.PlaneGeometry(3.2, 1.2, 14, 1));
    const p = wingGeo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i);
      const y = p.getY(i);
      p.setXYZ(i, x, -0.42 * (x / 1.6) ** 2, -y);
    }
    wingGeo.computeVertexNormals();
    const wing = new THREE.Mesh(wingGeo, this.mat('wing', () => new THREE.MeshStandardMaterial({ map: gliderTexture(colors[0]), side: THREE.DoubleSide, roughness: 0.6 })));
    this.disposables.push(wing.material.map);
    wing.position.y = 2.45;
    const lines = new THREE.LineSegments(
      this.geo(new THREE.BufferGeometry().setFromPoints([
        [1.5, 2.05, 0.45], [0.5, 0.95, -0.55], [1.5, 2.05, -0.45], [0.5, 0.95, -0.55],
        [-1.5, 2.05, 0.45], [-0.5, 0.95, -0.55], [-1.5, 2.05, -0.45], [-0.5, 0.95, -0.55],
      ].map((v) => new THREE.Vector3(...v)))),
      this.mat('line', () => new THREE.LineBasicMaterial({ color: '#2b2b33' })),
    );
    this.glider.add(wing, lines);
    this.glider.visible = false;
    this.glider.scale.setScalar(0.01);
    this.tilt.add(this.glider);
    // aura viola (oggetto Aura)
    this.aura = new THREE.Mesh(this.geo(new THREE.SphereGeometry(1.6, 24, 16)), new THREE.MeshBasicMaterial({
      color: '#b45cff', transparent: true, opacity: 0.28, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
    }));
    this.disposables.push(this.aura.material);
    this.aura.scale.set(1, 0.8, jet || ship ? 1.6 : 1.25);
    this.aura.position.y = jet ? 0.95 : ship ? 0.75 : hang ? 1.3 : 0.85;
    if (hang) this.aura.scale.set(1.25, 0.8, 1.05);
    if (cart) this.aura.scale.set(1, 1, 1.15);
    if (cart) this.aura.position.y = 1.15;
    if (buggy) {
      this.aura.scale.set(1.1, 0.95, 1.35);
      this.aura.position.y = 1.05;
    }
    this.aura.visible = false;
    this.aura.userData.noShadow = true;
    this.tilt.add(this.aura);
    // sotto: ombra morbida (anche quando le ombre vere sono spente o il kart è lontano); sull'acqua una
    // macchia di schiuma chiara
    const blob = new THREE.Mesh(this.geo(new THREE.CircleGeometry(1.25, 20)), new THREE.MeshBasicMaterial({
      color: jet ? '#ffffff' : hang ? '#1d4f86' : sled ? '#3f6ea8' : '#000000', transparent: true, opacity: jet || hang || sled ? 0.2 : 0.28, depthWrite: false,
    }));
    this.disposables.push(blob.material);
    blob.rotation.x = -Math.PI / 2;
    blob.scale.set(jet || sled ? 0.7 : hang ? 1.3 : 0.85, jet ? 1.6 : hang ? 0.7 : 1.25, 1);
    blob.renderOrder = 1;
    blob.userData.noShadow = true;
    this.blob = blob;
    void colors;
  }

  geo(g) {
    this.disposables.push(g);
    return g;
  }

  // Ogni fotogramma: ruote, volante o manubrio, fiamme, aura e pilota.
  // s = stato del kart (vedi Kart in kart.js); dt in secondi; near = vicino alla telecamera (pilota animato).
  update(s, dt, near) {
    const steerAngle = -s.steer * 0.42; // (rotazione positiva = verso sinistra)
    const spin = (s.speed * dt) / 0.28;
    for (const w of this.wheels) {
      if (w.front) w.pivot.rotation.y = steerAngle;
      w.spin.rotation.x += spin * (0.28 / w.r);
    }
    if (this.wheelSpin) this.wheelSpin.rotation.z = s.steer * 1.3;
    if (this.bar) this.bar.rotation.y = -s.steer * this.barTurn;
    for (const ski of this.skis ?? []) ski.rotation.y = -s.steer * 0.35;
    // fiamme: colore del turbo
    const boosting = s.boostTime > 0;
    for (const f of this.flames) {
      f.g.visible = boosting;
      if (!boosting) continue;
      const flick = 0.75 + Math.random() * 0.5;
      const k = Math.min(1.6, 0.7 + s.boostPower * 0.9);
      f.g.scale.set(flick * 0.9, flick * 0.9, flick * k);
      f.outer.material.color.set(s.boostColor ?? '#ff7a1a');
    }
    // motori della navicella: più accesi con la velocità e col turbo, luce sotto che pulsa
    if (this.thrusters) {
      const t = performance.now() / 1000;
      const v = Math.min(1.5, Math.max(0, s.speed) / 22 + (s.boostTime > 0 ? 0.5 : 0));
      for (const th of this.thrusters) {
        const flick = 0.9 + Math.random() * 0.2;
        th.plume.scale.set(1, 1, (0.35 + v * 1.1) * flick);
        th.plume.material.opacity = 0.3 + v * 0.3;
        th.disc.material.opacity = 0.6 + v * 0.25;
      }
      this.hover.material.opacity = (s.onGround ? 0.32 : 0.16) + Math.sin(t * 7 + (s.index ?? 0)) * 0.06;
    }
    // deltaplano (solo il kart)
    const open = s.gliding && this.vehicle === 'kart' ? 1 : 0;
    const g = this.glider;
    const sc = g.scale.x + (Math.max(0.01, open) - g.scale.x) * Math.min(1, dt * (open ? 6 : 10));
    g.scale.setScalar(sc);
    g.visible = sc > 0.05;
    // aura
    this.aura.visible = s.auraTime > 0;
    if (this.aura.visible) {
      const t = performance.now() / 1000;
      this.aura.material.opacity = 0.2 + Math.sin(t * 12) * 0.08;
      this.aura.material.color.setHSL(0.78 + Math.sin(t * 5) * 0.05, 1, 0.6);
    }
    if (this.driverShown !== false) this.driver.update(s, dt, near, this);
  }

  // I piloti lontani non si disegnano (nel 3D pesano soprattutto loro): resta il kart con la faccia.
  showDriver(visible) {
    const obj = this.driver.vrm?.scene ?? this.driver.group;
    if (obj) obj.visible = visible;
    this.driverShown = visible;
  }

  // Punti delle mani (spazio del mezzo): sul volante del kart girato di `steer` × 1.3 radianti, o sulle
  // manopole del manubrio della moto d'acqua girato di `steer` × BAR_TURN.
  handTargets(steer) {
    const THREE = this.THREE;
    if (this.bar) {
      const B = this.barAt;
      const a = -steer * this.barTurn;
      const at = (x) => new THREE.Vector3(x * Math.cos(a), B.y + (B.grip ?? 0.01), B.z - x * Math.sin(a));
      return { left: at(B.half - 0.03), right: at(-(B.half - 0.03)) };
    }
    const turn = steer * 1.3;
    const n = new THREE.Vector3(0, -Math.sin(WHEEL.tilt), Math.cos(WHEEL.tilt)); // normale del volante
    const X = new THREE.Vector3(1, 0, 0);
    const Y = new THREE.Vector3().crossVectors(n, X);
    const c = new THREE.Vector3(0, WHEEL.y + (this.wheelUp ?? 0), WHEEL.z).addScaledVector(n, -0.03);
    const r = WHEEL.radius;
    const at = (a) => c.clone().addScaledVector(X, Math.cos(a) * r).addScaledVector(Y, Math.sin(a) * r);
    // la sinistra del pilota è +X; girando a destra il volante va in senso orario per il pilota
    return { left: at(turn + 0.25), right: at(Math.PI + turn - 0.25) };
  }

  dispose() {
    for (const d of this.disposables) d.dispose?.();
    this.driver.dispose?.();
  }
}

// ------------------------------------------------------------------ pilota VRM

export class VrmDriver {
  constructor(vrm, parent, rig) {
    const THREE = getThree();
    this.THREE = THREE;
    this.vrm = vrm;
    this.rig = rig;
    this.v0 = vrm.meta?.metaVersion === '0';
    // modello più leggero (immagini più piccole, niente rilievi): lo stesso trattamento di Ayo Volley
    VrmBody.prototype.lighten.call({ THREE, vrm });
    this.bone = (name) => vrm.humanoid.getNormalizedBoneNode(name);
    const scene = vrm.scene;
    scene.rotation.y = this.v0 ? Math.PI : 0; // guarda avanti (+Z)
    scene.updateMatrixWorld(true);
    const hips = this.bone('hips');
    const hipsY = hips.getWorldPosition(new THREE.Vector3()).y;
    this.s = Math.max(0.72, Math.min(1.08, 0.86 / Math.max(0.4, hipsY)));
    scene.scale.setScalar(this.s);
    scene.position.set(0, rig.seat.y - hips.position.y * this.s, rig.seat.z);
    // sdraiato in avanti (deltaplano): il corpo gira attorno al bacino, che resta nel punto `seat`
    if (rig.pitch) {
      scene.rotation.set(rig.pitch, scene.rotation.y, 0);
      scene.position.set(0, rig.seat.y, rig.seat.z).sub(hips.position.clone().multiplyScalar(this.s).applyQuaternion(scene.quaternion));
      this.unpitch = scene.quaternion.clone().invert();
    }
    // capelli e vestiti si muovono rispetto al kart, non al mondo (altrimenti a 80 all'ora volano via)
    for (const joint of vrm.springBoneManager?.joints ?? []) joint.center = scene;
    parent.add(scene);
    this.ready = false;
    this.v = Array.from({ length: 8 }, () => new THREE.Vector3());
    this.q = Array.from({ length: 4 }, () => new THREE.Quaternion());
    this.blinkIn = 1 + Math.random() * 3;
    this.blinkT = 0;
    this.moodValue = 0;
    this.mood = null;
    this.gripSet = false;
  }

  // da spazio del kart a spazio del modello (direzioni)
  dir(x, y, z, out) {
    if (this.unpitch) return out.set(x, y, z).normalize().applyQuaternion(this.unpitch);
    return this.v0 ? out.set(-x, y, -z).normalize() : out.set(x, y, z).normalize();
  }

  // da spazio del kart a spazio del modello (punti)
  point(p, out) {
    const sp = this.vrm.scene.position;
    out.set(p.x - sp.x, p.y - sp.y, p.z - sp.z);
    if (this.unpitch) out.applyQuaternion(this.unpitch);
    else if (this.v0) out.set(-out.x, out.y, -out.z);
    return out.multiplyScalar(1 / this.s);
  }

  // Posizione e rotazione di un osso nello spazio del modello.
  frame(node, pos, quat) {
    const chain = [];
    for (let n = node; n && n !== this.vrm.scene; n = n.parent) chain.push(n);
    pos.set(0, 0, 0);
    quat.identity();
    for (let i = chain.length - 1; i >= 0; i--) {
      const n = chain[i];
      pos.add(this.v[7].copy(n.position).applyQuaternion(quat));
      quat.multiply(n.quaternion);
    }
  }

  // Gira l'osso `name` perché punti (verso l'osso `child`) nella direzione `d` (spazio del modello).
  aim(name, child, d) {
    const node = this.bone(name);
    const c = this.bone(child);
    if (!node || !c) return;
    const parentQ = this.q[0];
    this.frame(node.parent, this.v[6], parentQ);
    const rest = this.v[5].copy(c.position).normalize();
    const local = this.v[4].copy(d).applyQuaternion(this.q[1].copy(parentQ).invert());
    node.quaternion.setFromUnitVectors(rest, local);
  }

  // Braccio a due ossa: la mano in `target` (spazio del modello), il gomito verso `pole`.
  arm(side, target, pole) {
    const up = this.bone(`${side}UpperArm`);
    const low = this.bone(`${side}LowerArm`);
    const hand = this.bone(`${side}Hand`);
    if (!up || !low || !hand) return;
    const S = this.v[0];
    this.frame(up, S, this.q[2]);
    const a = low.position.length();
    const b = hand.position.length();
    const d = this.v[1].subVectors(target, S);
    const dist = d.length();
    const L = Math.max(Math.abs(a - b) + 1e-3, Math.min(a + b - 1e-3, dist));
    d.normalize();
    const x = (a * a - b * b + L * L) / (2 * L);
    const h = Math.sqrt(Math.max(0, a * a - x * x));
    const p = this.v[2].copy(pole).addScaledVector(d, -pole.dot(d)).normalize();
    const E = this.v[3].copy(S).addScaledVector(d, x).addScaledVector(p, h);
    const H = d.multiplyScalar(L).add(S); // (d è v[1]: da qui in poi è la mano)
    this.aim(`${side}UpperArm`, `${side}LowerArm`, this.v[2].subVectors(E, S).normalize());
    this.aim(`${side}LowerArm`, `${side}Hand`, H.sub(E).normalize());
  }

  pose(s, model) {
    const t = this.v;
    const lean = Math.max(-1, Math.min(1, s.lean ?? 0));
    // busto un po' indietro (kart) o in avanti (moto d'acqua), piegato verso l'interno della curva
    const R = this.rig;
    if (R.pitch) {
      // deltaplano: busto quasi orizzontale, spostato verso l'interno della curva, testa su che guarda avanti
      this.aim('spine', 'chest', this.dir(-lean * 0.25, R.spine[1], R.spine[2], new this.THREE.Vector3()));
      this.aim('neck', 'head', this.dir(-lean * 0.2, R.neck[1], R.neck[2], new this.THREE.Vector3()));
    } else {
      this.aim('spine', 'chest', this.dir(-lean * 0.22, 1, R.lean, new this.THREE.Vector3()));
      // collo dritto e testa verso la curva
      this.aim('neck', 'head', this.dir(-lean * 0.1, 1, 0.12 - Math.max(0, R.lean) * 0.5, new this.THREE.Vector3()));
    }
    const head = this.bone('head');
    if (head) head.rotation.set(R.pitch ? R.headUp * (this.v0 ? 1 : -1) : 0.05, -s.steer * 0.35 + (s.look ?? 0), lean * 0.08);
    // gambe: in avanti verso i pedali (kart) o a cavalcioni con i piedi sulle pedane (moto d'acqua)
    for (const [side, sx] of [['left', 1], ['right', -1]]) {
      this.aim(`${side}UpperLeg`, `${side}LowerLeg`, this.dir(sx * R.thigh[0], R.thigh[1], R.thigh[2], t[0]));
      this.aim(`${side}LowerLeg`, `${side}Foot`, this.dir(sx * R.shin[0], R.shin[1], R.shin[2], t[1]));
      if (this.bone(`${side}Toes`)) this.aim(`${side}Foot`, `${side}Toes`, this.dir(sx * R.foot[0], R.foot[1], R.foot[2], t[2]));
    }
    // mani sul volante o sul manubrio
    const hands = model.handTargets(s.steer);
    const target = new this.THREE.Vector3();
    const pole = new this.THREE.Vector3();
    this.arm('left', this.point(hands.left, target), this.dir(R.elbow[0], R.elbow[1], R.elbow[2], pole));
    this.arm('right', this.point(hands.right, target), this.dir(-R.elbow[0], R.elbow[1], R.elbow[2], pole));
    if (!this.gripSet) {
      this.gripSet = true;
      this.curl(0.85);
    }
  }

  curl(grip) {
    for (const side of ['left', 'right']) {
      const s = (side === 'left' ? -1 : 1) * (this.v0 ? -1 : 1);
      FINGERS.forEach((f, n) => {
        ['Proximal', 'Intermediate', 'Distal'].forEach((part, i) => {
          const c = ([0.35, 0.55, 0.4][i] + ([1.35, 1.5, 1.0][i] - [0.35, 0.55, 0.4][i]) * grip) * (1 + n * 0.08);
          this.bone(`${side}${f}${part}`)?.rotation.set(0, 0, s * c);
        });
      });
      this.bone(`${side}ThumbProximal`)?.rotation.set(0, -s * 0.6, 0);
    }
  }

  update(s, dt, near, model) {
    if (!near && this.ready) {
      // lontano dalla telecamera: si aggiorna di rado e senza capelli che si muovono
      this.skip = (this.skip ?? 0) + 1;
      if (this.skip % 6) return;
      this.pose(s, model);
      this.vrm.humanoid.update();
      return;
    }
    this.pose(s, model);
    const em = this.vrm.expressionManager;
    if (em) {
      const target = s.mood ? 1 : 0;
      if (s.mood) this.mood = s.mood;
      this.moodValue += (target - this.moodValue) * Math.min(1, dt * 6);
      for (const name of ['happy', 'sad', 'angry', 'surprised']) em.setValue(name, this.mood === name ? this.moodValue : 0);
      this.blinkIn -= dt;
      if (this.blinkIn <= 0) {
        this.blinkT += dt;
        const u = this.blinkT / 0.15;
        em.setValue('blink', u < 1 ? Math.sin(u * Math.PI) : 0);
        if (u >= 1) {
          this.blinkT = 0;
          this.blinkIn = 1.5 + Math.random() * 3.5;
        }
      }
    }
    if (!this.ready) {
      this.vrm.scene.updateMatrixWorld(true);
      this.vrm.springBoneManager?.reset();
      this.ready = true;
    }
    this.vrm.update(Math.min(dt, 1 / 30));
  }

  dispose() {
    const THREE = this.THREE;
    this.vrm.scene.removeFromParent();
    this.vrm.scene.traverse((o) => {
      o.geometry?.dispose();
      for (const m of [].concat(o.material ?? [])) {
        for (const key of Object.keys(m)) if (m[key]?.isTexture) m[key].dispose();
        m.dispose?.();
      }
    });
    void THREE;
  }
}

// ------------------------------------------------------------------ pilota senza modello 3D

class DummyDriver {
  constructor(parent, face, [color], rig) {
    const SEAT = rig.seat;
    const THREE = getThree();
    this.group = new THREE.Group();
    // sdraiato in avanti sul deltaplano: tutto il pupazzo gira attorno al bacino
    this.root = this.group;
    if (rig.pitch) {
      this.root = new THREE.Group();
      this.root.position.set(0, SEAT.y, SEAT.z);
      this.root.rotation.x = rig.pitch;
      this.group.position.set(0, -SEAT.y, -SEAT.z);
      this.root.add(this.group);
    }
    this.disposables = [];
    const shirt = new THREE.MeshStandardMaterial({ color: '#f4f4f4', roughness: 0.7 });
    const skin = new THREE.MeshStandardMaterial({ color: '#d9a07a', roughness: 0.7 });
    const pants = new THREE.MeshStandardMaterial({ color: color, roughness: 0.6 });
    this.disposables.push(shirt, skin, pants);
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.2, 0.35, 4, 10), shirt);
    body.position.set(0, SEAT.y + 0.35, SEAT.z - 0.05);
    body.rotation.x = -0.2;
    const legs = new THREE.Mesh(new THREE.CapsuleGeometry(0.12, 0.6, 4, 8), pants);
    legs.rotation.x = Math.PI / 2;
    legs.position.set(0, SEAT.y + 0.05, SEAT.z + 0.41);
    if (rig.pitch) {
      legs.rotation.x = 0;
      legs.position.set(0, SEAT.y - 0.4, SEAT.z);
    }
    this.group.add(body, legs);
    for (const side of [-1, 1]) {
      const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.06, 0.42, 4, 8), shirt);
      arm.position.set(side * 0.2, SEAT.y + 0.36, SEAT.z + 0.3);
      arm.rotation.x = 1.1;
      this.group.add(arm);
    }
    if (face) {
      const tex = new THREE.CanvasTexture(face);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.magFilter = THREE.NearestFilter;
      tex.minFilter = THREE.NearestFilter;
      tex.generateMipmaps = false;
      const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex }));
      sprite.scale.set(0.8, 0.8, 1);
      sprite.position.set(0, SEAT.y + 0.92, SEAT.z);
      this.group.add(sprite);
      this.disposables.push(tex, sprite.material);
    } else {
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.2, 14, 10), skin);
      head.position.set(0, SEAT.y + 0.85, SEAT.z);
      this.group.add(head);
    }
    parent.add(this.root);
  }

  update(s) {
    this.group.rotation.z = (s.lean ?? 0) * -0.12;
  }

  dispose() {
    this.group.traverse((o) => o.geometry?.dispose());
    for (const d of this.disposables) d.dispose();
  }
}
