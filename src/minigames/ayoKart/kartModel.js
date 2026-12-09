// Il kart in 3D, disegnato nel codice (carrozzeria lucida, pance laterali, motore con gli scarichi,
// alettone, ruote che girano e sterzano, volante), con sopra il pilota: il personaggio 3D fatto con
// VIVERSE/VRoid (file .vrm), seduto con le mani sul volante, oppure un pupazzo con la sua faccia se il
// modello manca. Sul retro e sul muso c'è la faccia del pilota, così si riconosce chi hai davanti.
//
// Spazio del kart: +Z in avanti, +Y in alto, quindi la destra del pilota è -X (e la sinistra +X).
// root: posizione e direzione; tilt: inclinazione su salite e curve, saltelli, testacoda, acrobazie.
import { getThree } from '../ayoVolley/three.js';
import { VrmBody } from '../ayoVolley/VrmBody.js';
import { gliderTexture } from './textures.js';
import { mergeAll } from './world.js';

const SEAT = { y: 0.5, z: -0.36 }; // dove sta il bacino del pilota
const WHEEL = { y: 0.76, z: 0.22, radius: 0.17, tilt: -0.75 }; // volante
const FINGERS = ['Index', 'Middle', 'Ring', 'Little'];

// Colori del kart di ogni pilota: [carrozzeria, dettagli]
const PAINTS = [
  ['#ff3340', '#ffd23f'], ['#2f7fe0', '#f4f4f4'], ['#3cc85a', '#1d2a44'], ['#ff8a1a', '#2b2f3d'],
  ['#b45cff', '#ffd23f'], ['#ff5ab4', '#ffffff'], ['#1fd1c8', '#2b2f3d'], ['#f4f4f4', '#e8343f'],
  ['#2b3045', '#ff8a1a'], ['#ffd23f', '#2f7fe0'], ['#8a3df0', '#3fe0ff'], ['#e8e8f0', '#1a1a1e'],
];
export const paintFor = (index) => PAINTS[index % PAINTS.length];

export class KartModel {
  // paint: [colore, dettagli]; face: <canvas> della faccia; vrm: modello del pilota (o null)
  constructor({ paint, face, vrm }) {
    const THREE = getThree();
    this.THREE = THREE;
    this.root = new THREE.Group();
    this.tilt = new THREE.Group();
    this.root.add(this.tilt);
    this.disposables = [];
    this.build(paint, face);
    this.driver = vrm ? new VrmDriver(vrm, this.tilt) : new DummyDriver(this.tilt, face, paint);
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

  build([color, accent], face) {
    const THREE = this.THREE;
    const paint = this.mat('paint', () => new THREE.MeshPhysicalMaterial({ color, metalness: 0.35, roughness: 0.22, clearcoat: 1, clearcoatRoughness: 0.08 }));
    const trim = this.mat('accent', () => new THREE.MeshStandardMaterial({ color: accent, metalness: 0.2, roughness: 0.35 }));
    const dark = this.mat('dark', () => new THREE.MeshStandardMaterial({ color: '#24262f', metalness: 0.3, roughness: 0.55 }));
    const chrome = this.mat('chrome', () => new THREE.MeshStandardMaterial({ color: '#eef0f6', metalness: 1, roughness: 0.12 }));
    const rubber = this.mat('rubber', () => new THREE.MeshStandardMaterial({ color: '#17171b', roughness: 0.92 }));
    const parts = { paint: [], trim: [], dark: [], chrome: [] };
    const put = (list, geo, x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) => {
      const m = new THREE.Matrix4().compose(
        new THREE.Vector3(x, y, z),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)),
        new THREE.Vector3(sx, sy, sz),
      );
      let g = geo.index ? geo.toNonIndexed() : geo;
      g.applyMatrix4(m);
      for (const key of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(key)) g.deleteAttribute(key);
      list.push(g);
    };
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
    const meshes = [
      [parts.paint, paint], [parts.trim, trim], [parts.dark, dark], [parts.chrome, chrome],
    ];
    for (const [list, material] of meshes) {
      const g = mergeAll(THREE, list);
      g.computeVertexNormals();
      this.disposables.push(g);
      this.tilt.add(new THREE.Mesh(g, material));
    }
    // volante
    this.wheel = new THREE.Group();
    this.wheel.position.set(0, WHEEL.y, WHEEL.z);
    this.wheel.rotation.x = WHEEL.tilt;
    this.wheelSpin = new THREE.Group();
    this.wheel.add(this.wheelSpin);
    const ring = new THREE.Mesh(this.geo(new THREE.TorusGeometry(WHEEL.radius, 0.028, 8, 24)), dark);
    const hub = new THREE.Mesh(this.geo(new THREE.CylinderGeometry(0.05, 0.05, 0.04, 12)), trim);
    hub.rotation.x = Math.PI / 2;
    const spoke = new THREE.Mesh(this.geo(new THREE.BoxGeometry(WHEEL.radius * 2, 0.03, 0.02)), dark);
    this.wheelSpin.add(ring, hub, spoke);
    this.tilt.add(this.wheel);
    // facce del pilota: dietro (sopra il motore) e sul muso
    if (face) {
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
      back.position.set(0, 0.5, -1.2);
      back.scale.setScalar(0.82);
      back.rotation.set(0.35, Math.PI, 0); // un po' inclinata all'indietro: si vede bene da dietro e lascia vedere il pilota
      this.tilt.add(back);
      const front = back.clone();
      front.position.set(0, 0.6, 1.02);
      front.rotation.set(-0.9, 0, 0);
      front.scale.setScalar(0.85);
      this.tilt.add(front);
      for (const g of [back, front]) g.traverse((o) => { o.userData.noShadow = true; });
    }
    // ruote
    this.wheels = [];
    const makeWheel = (x, y, z, r, w, front) => {
      const pivot = new THREE.Group();
      pivot.position.set(x, y, z);
      const spin = new THREE.Group();
      pivot.add(spin);
      const tire = new THREE.Mesh(this.geo(new THREE.CylinderGeometry(r, r, w, 22)), rubber);
      tire.rotation.z = Math.PI / 2;
      const side = new THREE.Mesh(this.geo(new THREE.TorusGeometry(r * 0.86, r * 0.16, 6, 22)), rubber);
      side.rotation.y = Math.PI / 2;
      side.position.x = (x > 0 ? 1 : -1) * w * 0.42;
      const rim = new THREE.Mesh(this.geo(new THREE.CylinderGeometry(r * 0.58, r * 0.58, w + 0.02, 16)), chrome);
      rim.rotation.z = Math.PI / 2;
      const cap = new THREE.Mesh(this.geo(new THREE.CylinderGeometry(r * 0.3, r * 0.3, w + 0.05, 6)), trim);
      cap.rotation.z = Math.PI / 2;
      spin.add(tire, side, rim, cap);
      this.tilt.add(pivot);
      this.wheels.push({ pivot, spin, r, front });
    };
    for (const side of [-1, 1]) {
      makeWheel(side * 0.76, 0.3, -0.72, 0.3, 0.34, false);
      makeWheel(side * 0.7, 0.25, 0.84, 0.25, 0.26, true);
    }
    // fiamme degli scarichi (turbo)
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
      g.position.set(side * 0.2, 0.52, -1.42);
      g.visible = false;
      outer.userData.noShadow = true;
      core.userData.noShadow = true;
      this.disposables.push(outer.material, core.material);
      this.tilt.add(g);
      this.flames.push({ g, outer, core });
    }
    // deltaplano (si apre sul trampolino)
    this.glider = new THREE.Group();
    const wingGeo = this.geo(new THREE.PlaneGeometry(3.2, 1.2, 14, 1));
    const p = wingGeo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i);
      const y = p.getY(i);
      p.setXYZ(i, x, -0.42 * (x / 1.6) ** 2, -y);
    }
    wingGeo.computeVertexNormals();
    const wing = new THREE.Mesh(wingGeo, this.mat('wing', () => new THREE.MeshStandardMaterial({ map: gliderTexture(color), side: THREE.DoubleSide, roughness: 0.6 })));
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
    this.aura.scale.set(1, 0.8, 1.25);
    this.aura.position.y = 0.85;
    this.aura.visible = false;
    this.aura.userData.noShadow = true;
    this.tilt.add(this.aura);
    // ombra morbida sotto (anche quando le ombre vere sono spente o il kart è lontano)
    const blob = new THREE.Mesh(this.geo(new THREE.CircleGeometry(1.25, 20)), new THREE.MeshBasicMaterial({ color: '#000000', transparent: true, opacity: 0.28, depthWrite: false }));
    this.disposables.push(blob.material);
    blob.rotation.x = -Math.PI / 2;
    blob.scale.set(0.85, 1.25, 1);
    blob.userData.noShadow = true;
    this.blob = blob;
  }

  geo(g) {
    this.disposables.push(g);
    return g;
  }

  // Ogni fotogramma: ruote, volante, fiamme, deltaplano, aura e pilota.
  // s = stato del kart (vedi Kart in kart.js); dt in secondi; near = vicino alla telecamera (pilota animato).
  update(s, dt, near) {
    const steerAngle = s.steer * 0.42;
    const spin = (s.speed * dt) / 0.28;
    for (const w of this.wheels) {
      if (w.front) w.pivot.rotation.y = steerAngle * (s.drift ? 0.4 : 1) + (s.drift ? -s.drift * 0.25 : 0);
      w.spin.rotation.x += spin * (0.28 / w.r);
    }
    this.wheelSpin.rotation.z = s.steer * 1.3;
    // fiamme: colore del turbo (blu, arancione, viola) o del turbo normale
    const boosting = s.boostTime > 0;
    for (const f of this.flames) {
      f.g.visible = boosting;
      if (!boosting) continue;
      const flick = 0.75 + Math.random() * 0.5;
      const k = Math.min(1.6, 0.7 + s.boostPower * 0.9);
      f.g.scale.set(flick * 0.9, flick * 0.9, flick * k);
      f.outer.material.color.set(s.boostColor ?? '#ff7a1a');
    }
    // deltaplano
    const open = s.gliding ? 1 : 0;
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

  // Punti delle mani sul volante (spazio del kart), con il volante girato di `turn` radianti.
  handTargets(turn) {
    const THREE = this.THREE;
    const n = new THREE.Vector3(0, -Math.sin(WHEEL.tilt), Math.cos(WHEEL.tilt)); // normale del volante
    const X = new THREE.Vector3(1, 0, 0);
    const Y = new THREE.Vector3().crossVectors(n, X);
    const c = new THREE.Vector3(0, WHEEL.y, WHEEL.z).addScaledVector(n, -0.03);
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

class VrmDriver {
  constructor(vrm, parent) {
    const THREE = getThree();
    this.THREE = THREE;
    this.vrm = vrm;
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
    scene.position.set(0, SEAT.y - hips.position.y * this.s, SEAT.z);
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
    return this.v0 ? out.set(-x, y, -z).normalize() : out.set(x, y, z).normalize();
  }

  // da spazio del kart a spazio del modello (punti)
  point(p, out) {
    const sp = this.vrm.scene.position;
    out.set(p.x - sp.x, p.y - sp.y, p.z - sp.z);
    if (this.v0) out.set(-out.x, out.y, -out.z);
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
    const H = this.v[1].copy(S).addScaledVector(d, L);
    this.aim(`${side}UpperArm`, `${side}LowerArm`, this.v[2].subVectors(E, S).normalize());
    this.aim(`${side}LowerArm`, `${side}Hand`, H.sub(E).normalize());
  }

  pose(s, model) {
    const t = this.v;
    const lean = Math.max(-1, Math.min(1, s.lean ?? 0));
    // busto un po' indietro, piegato verso l'interno della curva
    this.aim('spine', 'chest', this.dir(-lean * 0.22, 1, -0.2, new this.THREE.Vector3()));
    // collo dritto e testa verso la curva
    this.aim('neck', 'head', this.dir(-lean * 0.1, 1, 0.12, new this.THREE.Vector3()));
    const head = this.bone('head');
    if (head) head.rotation.set(0.05, -s.steer * 0.35 + (s.look ?? 0), lean * 0.08);
    // gambe in avanti verso i pedali
    for (const [side, sx] of [['left', 1], ['right', -1]]) {
      this.aim(`${side}UpperLeg`, `${side}LowerLeg`, this.dir(sx * 0.2, 0.16, 1, t[0]));
      this.aim(`${side}LowerLeg`, `${side}Foot`, this.dir(sx * 0.04, -0.55, 1, t[1]));
      if (this.bone(`${side}Toes`)) this.aim(`${side}Foot`, `${side}Toes`, this.dir(0, 0.5, 1, t[2]));
    }
    // mani sul volante
    const hands = model.handTargets(s.steer * 1.3);
    const target = new this.THREE.Vector3();
    const pole = new this.THREE.Vector3();
    this.arm('left', this.point(hands.left, target), this.dir(1, -0.7, -0.3, pole));
    this.arm('right', this.point(hands.right, target), this.dir(-1, -0.7, -0.3, pole));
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
  constructor(parent, face, [color]) {
    const THREE = getThree();
    this.group = new THREE.Group();
    this.disposables = [];
    const shirt = new THREE.MeshStandardMaterial({ color: '#f4f4f4', roughness: 0.7 });
    const skin = new THREE.MeshStandardMaterial({ color: '#d9a07a', roughness: 0.7 });
    const pants = new THREE.MeshStandardMaterial({ color: color, roughness: 0.6 });
    this.disposables.push(shirt, skin, pants);
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.2, 0.35, 4, 10), shirt);
    body.position.set(0, 0.85, SEAT.z - 0.05);
    body.rotation.x = -0.2;
    const legs = new THREE.Mesh(new THREE.CapsuleGeometry(0.12, 0.6, 4, 8), pants);
    legs.rotation.x = Math.PI / 2;
    legs.position.set(0, 0.55, 0.05);
    this.group.add(body, legs);
    for (const side of [-1, 1]) {
      const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.06, 0.42, 4, 8), shirt);
      arm.position.set(side * 0.2, 0.86, -0.06);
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
      sprite.position.set(0, 1.42, SEAT.z);
      this.group.add(sprite);
      this.disposables.push(tex, sprite.material);
    } else {
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.2, 14, 10), skin);
      head.position.set(0, 1.35, SEAT.z);
      this.group.add(head);
    }
    parent.add(this.group);
  }

  update(s) {
    this.group.rotation.z = (s.lean ?? 0) * -0.12;
  }

  dispose() {
    this.group.traverse((o) => o.geometry?.dispose());
    for (const d of this.disposables) d.dispose();
  }
}
