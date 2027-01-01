// Ayo Motorball: la macchina in 3D, disegnata nel codice: una sportiva scoperta, squadrata, con le ruote grandi, i parafanghi
// larghi, l'alettone, i neon del colore della squadra e due bombolette di lacca al posto degli scarichi, da cui esce il turbo. Al volante c'è il personaggio 3D, come nei kart
// (KartModel: volante, ruote che sterzano, mani sul volante, facce sul muso e sul retro).
// CarView la mette nello stadio: posizione, capriole, turbo, scia, demolizioni.
import { KartModel } from '../ayoKart/kartModel.js';
import { CAR } from './physics.js';

// Colori delle squadre: 0 = Ayo (azzurra), 1 = avversari (rossa). css: scritte; glow: luci e particelle (lineari).
export const TEAMS = [
  { name: 'AZZURRI', css: '#4fa8ff', deep: '#1d5fd0', glow: [0.25, 0.65, 1.8] },
  { name: 'ROSSI', css: '#ff5a5f', deep: '#c8202c', glow: [1.8, 0.4, 0.2] },
];
// [carrozzeria, dettagli, neon] di ogni posto in squadra
const PAINTS = [
  [['#1f7bff', '#ffd23f', '#5fd0ff'], ['#19b2f5', '#f4f4f4', '#5fd0ff'], ['#4a4ff0', '#7fe9ff', '#5fd0ff']],
  [['#f0303c', '#2b2e3a', '#ff8a4a'], ['#ff7420', '#fff0c8', '#ff8a4a'], ['#d8246e', '#ffffff', '#ff8a4a']],
];
// colori della lacca che esce dal turbo
const SPRAY = [
  [[0.35, 0.8, 1.6], [1.5, 1.2, 0.35], [0.9, 1.1, 1.6]],
  [[1.7, 0.5, 0.25], [1.7, 1.0, 0.3], [1.6, 0.4, 0.9]],
];
const FLAMES = ['#2f9dff', '#ff6a1a'];
const DRIVER_FAR = 42; // metri: oltre, il pilota e i pezzi piccoli non si disegnano

class CarModel extends KartModel {
  constructor(options) {
    super({ ...options, vehicle: 'car' });
  }

  // Carrozzeria "a sezioni": a ogni z una sagoma arrotondata [z, metà larghezza, sotto, sopra].
  hull(sections, power = 2.6, around = 20) {
    const THREE = this.THREE;
    const rows = sections.map(([z, w, lo, hi]) => Array.from({ length: around }, (_, i) => {
      const a = (i / around) * Math.PI * 2;
      const c = Math.cos(a);
      const s = Math.sin(a);
      const k = (v) => Math.sign(v) * Math.abs(v) ** (2 / power);
      return [k(c) * w, (lo + hi) / 2 + (k(s) * (hi - lo)) / 2, z];
    }));
    const pos = [];
    const tri = (a, b, c) => pos.push(...a, ...b, ...c);
    for (let r = 0; r < rows.length - 1; r++) {
      for (let i = 0; i < around; i++) {
        const j = (i + 1) % around;
        tri(rows[r][i], rows[r][j], rows[r + 1][j]);
        tri(rows[r][i], rows[r + 1][j], rows[r + 1][i]);
      }
    }
    for (const [row, flip] of [[rows[0], true], [rows[rows.length - 1], false]]) {
      const m = [0, row.reduce((s, p) => s + p[1], 0) / around, row[0][2]];
      for (let i = 0; i < around; i++) {
        const j = (i + 1) % around;
        if (flip) tri(m, row[j], row[i]);
        else tri(m, row[i], row[j]);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    // curve lisce: la normale di ogni punto è la media di quelle delle facce che lo toccano
    g.computeVertexNormals();
    const n = g.attributes.normal;
    const sum = new Map();
    const key = (i) => `${pos[i * 3].toFixed(3)},${pos[i * 3 + 1].toFixed(3)},${pos[i * 3 + 2].toFixed(3)}`;
    for (let i = 0; i < n.count; i++) {
      const s = sum.get(key(i)) ?? [0, 0, 0];
      s[0] += n.getX(i);
      s[1] += n.getY(i);
      s[2] += n.getZ(i);
      sum.set(key(i), s);
    }
    for (let i = 0; i < n.count; i++) {
      const s = sum.get(key(i));
      const l = Math.hypot(...s) || 1;
      n.setXYZ(i, s[0] / l, s[1] / l, s[2] / l);
    }
    return g;
  }

  // Gomma larga con la spalla arrotondata, cerchio a cinque razze e filo luminoso del colore della squadra, in un pezzo solo.
  addRacingWheel(x, y, z, r, w, front, [, accent], glow) {
    const THREE = this.THREE;
    const out = x > 0 ? 1 : -1;
    const list = [];
    const put = (geo, c, place) => {
      const g = geo.index ? geo.toNonIndexed() : geo;
      place?.(g);
      const k = new THREE.Color(c);
      const n = g.attributes.position.count;
      g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: n * 3 }, (_, i) => [k.r, k.g, k.b][i % 3]), 3));
      list.push(g);
    };
    const profile = [[0.62, -0.5], [0.9, -0.5], [0.985, -0.38], [1, -0.2], [1, 0.2], [0.985, 0.38], [0.9, 0.5], [0.62, 0.5]].map(([a, b]) => new THREE.Vector2(a * r, b * w));
    put(new THREE.LatheGeometry(profile, 26), '#1b1b21', (g) => g.rotateZ(Math.PI / 2));
    // tasselli
    for (let i = 0; i < 18; i++) {
      for (const s of [-1, 1]) {
        put(new THREE.BoxGeometry(w * 0.4, r * 0.05, r * 0.16), '#26262e', (g) => g.translate(s * w * 0.25, r * 1.005, 0).rotateX(((i + (s > 0 ? 0.5 : 0)) / 18) * Math.PI * 2));
      }
    }
    put(new THREE.CylinderGeometry(r * 0.64, r * 0.64, w * 0.7, 22), '#12131a', (g) => g.rotateZ(Math.PI / 2));
    for (let i = 0; i < 5; i++) put(new THREE.BoxGeometry(0.05, r * 0.56, r * 0.17), '#e6e9f2', (g) => g.translate(out * w * 0.43, r * 0.32, 0).rotateX((i / 5) * Math.PI * 2));
    put(new THREE.TorusGeometry(r * 0.64, r * 0.045, 6, 26), glow, (g) => g.rotateY(Math.PI / 2).translate(out * w * 0.47, 0, 0));
    put(new THREE.CylinderGeometry(r * 0.17, r * 0.2, 0.08, 10), accent, (g) => g.rotateZ(Math.PI / 2).translate(out * w * 0.46, 0, 0));
    const pos = [];
    const nor = [];
    const col = [];
    for (const g of list) {
      pos.push(...g.attributes.position.array);
      nor.push(...g.attributes.normal.array);
      col.push(...g.attributes.color.array);
      g.dispose();
    }
    const g = this.geo(new THREE.BufferGeometry());
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    const pivot = new THREE.Group();
    pivot.position.set(x, y, z);
    const spin = new THREE.Group();
    spin.add(new THREE.Mesh(g, this.mat('wheel', () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.25 }))));
    pivot.add(spin);
    this.tilt.add(pivot);
    this.wheels.push({ pivot, spin, r, front });
  }

  // Parafango: un arco squadrato sopra la ruota, da (z - l) a (z + l).
  arch(list, put, x, z, l, lo, hi, w) {
    put(list, this.hull([
      [-l, w * 0.72, 0.3, 0.46], [-l * 0.82, w * 0.9, lo - 0.18, hi - 0.14], [-l * 0.45, w, lo - 0.02, hi - 0.02], [0, w, lo + 0.02, hi],
      [l * 0.45, w, lo - 0.02, hi - 0.03], [l * 0.82, w * 0.9, lo - 0.2, hi - 0.2], [l, w * 0.7, 0.3, 0.42],
    ], 4, 14), x, 0, z);
  }

  buildKart(colors) {
    const THREE = this.THREE;
    const { trim, dark, mats, parts, put } = this.kit(colors);
    mats.paint.emissive.set(colors[0]).multiplyScalar(0.07);
    const light = colors[2];
    const box = (list, x, y, z, w, h, d, rx = 0, ry = 0, rz = 0) => put(list, new THREE.BoxGeometry(w, h, d), x, y, z, rx, ry, rz);
    // scafo squadrato: muso a cuneo, fianchi bassi, coda alta
    put(parts.paint, this.hull([
      [-1.34, 0.5, 0.4, 0.78], [-1.26, 0.6, 0.32, 0.9], [-0.86, 0.66, 0.26, 0.93], [-0.62, 0.66, 0.24, 0.86], [-0.5, 0.66, 0.24, 0.74],
      [0.3, 0.64, 0.24, 0.72], [0.42, 0.62, 0.24, 0.79], [0.8, 0.56, 0.26, 0.7], [1.2, 0.5, 0.28, 0.56], [1.42, 0.44, 0.32, 0.48], [1.46, 0.4, 0.35, 0.45],
    ], 4.5, 24), 0, 0, 0);
    for (const s of [-1, 1]) {
      this.arch(parts.paint, put, s * 0.76, 0.92, 0.56, 0.72, 0.87, 0.17);
      this.arch(parts.paint, put, s * 0.78, -0.86, 0.64, 0.82, 1.0, 0.2);
      // passaruota scuri, minigonna con la lama colorata, prese d'aria
      box(parts.dark, s * 0.6, 0.5, 0.92, 0.1, 0.4, 0.84);
      box(parts.dark, s * 0.6, 0.54, -0.86, 0.1, 0.5, 0.96);
      box(parts.dark, s * 0.68, 0.24, 0.03, 0.16, 0.14, 0.86);
      box(parts.trim, s * 0.775, 0.27, 0.03, 0.03, 0.07, 0.8);
      box(parts.dark, s * 0.655, 0.56, -0.2, 0.05, 0.2, 0.34, 0, s * 0.16);
      box(parts.trim, s * 0.668, 0.69, 0.06, 0.03, 0.05, 0.62);
      // lame sul muso e strisce
      box(parts.trim, s * 0.15, 0.735, 0.78, 0.13, 0.025, 0.72, 0.24);
      box(parts.trim, s * 0.15, 0.925, -1.0, 0.13, 0.025, 0.46, -0.02);
      box(parts.dark, s * 0.36, 0.42, 1.4, 0.24, 0.1, 0.16, 0, s * 0.3);
      // alettone: montanti, piano, paratie
      box(parts.dark, s * 0.42, 1.1, -1.2, 0.06, 0.42, 0.14, -0.3);
      box(parts.trim, s * 0.9, 1.34, -1.34, 0.05, 0.25, 0.48, 0.05);
      box(parts.dark, s * 0.4, 0.3, -1.34, 0.05, 0.2, 0.3);
      // roll bar
      this.tube(put, parts.chrome, [s * 0.4, 0.84, -0.66], [s * 0.3, 1.44, -0.76], 0.04);
      this.tube(put, parts.chrome, [s * 0.3, 1.4, -0.76], [s * 0.42, 0.9, -1.14], 0.03);
    }
    this.tube(put, parts.chrome, [-0.3, 1.43, -0.76], [0.3, 1.43, -0.76], 0.04);
    put(parts.paint, this.hull([[-0.24, 0.88, -0.02, 0.03], [-0.1, 0.9, -0.035, 0.04], [0.16, 0.9, -0.02, 0.025], [0.24, 0.9, -0.012, 0.012]], 5, 16), 0, 1.38, -1.34, 0.16);
    // presa d'aria sul cofano, splitter davanti, estrattore dietro
    box(parts.dark, 0, 0.76, 0.66, 0.15, 0.12, 0.34, 0.2);
    put(parts.dark, this.hull([[-0.2, 0.76, 0.2, 0.28], [0.06, 0.74, 0.19, 0.27], [0.18, 0.56, 0.2, 0.26]], 5, 16), 0, 0, 1.38);
    box(parts.trim, 0, 0.245, 1.5, 0.9, 0.03, 0.1);
    box(parts.dark, 0, 0.3, -1.3, 1.1, 0.16, 0.26);
    // abitacolo: bordo, vasca, sedile, cruscotto
    put(parts.dark, this.hull([[-0.56, 0.4, 0.66, 0.765], [-0.46, 0.5, 0.66, 0.78], [0.2, 0.5, 0.66, 0.775], [0.34, 0.42, 0.66, 0.8]], 5, 18), 0, 0, 0);
    put(parts.dark, new THREE.CapsuleGeometry(0.2, 0.34, 6, 14), 0, 0.9, -0.66, -0.2, 0, 0, 1.25, 1, 0.45);
    box(parts.trim, 0, 1.18, -0.69, 0.3, 0.05, 0.13, -0.2);
    box(parts.dark, 0, 0.79, 0.28, 0.76, 0.12, 0.16, -0.5);
    // motore a vista dietro al sedile e le due bombolette di lacca, da cui esce il turbo
    for (const s of [-1, 1]) {
      for (const z of [-0.98, -1.12]) put(parts.chrome, new THREE.CylinderGeometry(0.045, 0.06, 0.16, 10), s * 0.3, 0.97, z, 0, 0, -s * 0.5);
      put(parts.chrome, new THREE.CylinderGeometry(0.155, 0.155, 0.5, 18), s * 0.27, 0.58, -1.42, Math.PI / 2);
      put(parts.trim, new THREE.CylinderGeometry(0.16, 0.16, 0.2, 18), s * 0.27, 0.58, -1.42, Math.PI / 2);
      put(parts.dark, new THREE.CylinderGeometry(0.17, 0.13, 0.14, 18, 1, true), s * 0.27, 0.58, -1.7, Math.PI / 2);
      put(parts.dark, new THREE.CircleGeometry(0.13, 16), s * 0.27, 0.58, -1.69, 0, Math.PI);
    }
    this.flush(parts, mats, this.tilt, true);
    // luci: fari a lama, stop a tutta larghezza, ugelli e fili sotto le minigonne, in un pezzo per colore
    const glass = this.mat('glass', () => new THREE.MeshPhysicalMaterial({ color: '#bfe6ff', transparent: true, opacity: 0.32, roughness: 0.05, metalness: 0.1, side: THREE.DoubleSide, depthWrite: false }));
    const screen = new THREE.Mesh(this.geo(new THREE.CylinderGeometry(0.44, 0.58, 0.28, 20, 1, true, -1.0, 2.0)), glass);
    screen.position.set(0, 0.88, 0.02);
    screen.scale.z = 0.8;
    screen.userData.noShadow = true;
    this.tilt.add(screen);
    const lights = { lamp: [], tail: [], neon: [] };
    for (const s of [-1, 1]) {
      box(lights.lamp, s * 0.38, 0.535, 1.33, 0.24, 0.045, 0.06, 0.3, s * 0.35, s * -0.18);
      box(lights.lamp, s * 0.76, 0.6, 1.4, 0.14, 0.05, 0.05, 0.5);
      box(lights.tail, s * 0.44, 0.78, -1.325, 0.28, 0.06, 0.05);
      box(lights.tail, s * 0.78, 0.66, -1.44, 0.2, 0.08, 0.05);
      put(lights.neon, new THREE.TorusGeometry(0.15, 0.018, 6, 20), s * 0.27, 0.58, -1.765);
      box(lights.neon, s * 0.72, 0.165, 0.03, 0.05, 0.02, 0.84);
    }
    const bright = (c) => new THREE.MeshBasicMaterial({ color: c, toneMapped: false });
    this.flush(lights, { lamp: this.mat('lamp', () => bright('#fff4c8')), tail: this.mat('tail', () => bright('#ff2a3c')), neon: this.mat('neon', () => bright(light)) }, this.tilt, true);
    this.addSteeringWheel(dark, trim, 0.08);
    for (const s of [-1, 1]) {
      this.addRacingWheel(s * 0.8, 0.42, -0.86, 0.42, 0.36, false, colors, light);
      this.addRacingWheel(s * 0.78, 0.37, 0.92, 0.37, 0.3, true, colors, light);
    }
  }

  // Le facce del pilota e le fiamme del turbo stanno in altri posti rispetto al kart.
  buildCommon(colors, face) {
    const n = this.tilt.children.length;
    super.buildCommon(colors, face);
    if (face) {
      const [back, front] = [this.tilt.children[n], this.tilt.children[n + 1]];
      back.position.set(0, 1.36, -1.6);
      back.rotation.set(0.1, Math.PI, 0);
      back.scale.setScalar(0.95);
      front.position.set(0, 0.645, 1.06);
      front.rotation.set(-1.25, 0, 0);
      front.scale.setScalar(0.8);
    }
    this.flames.forEach((f, i) => {
      f.g.position.set((i ? 1 : -1) * 0.27, 0.58, -1.74);
      f.outer.scale.set(1.7, 1.7, 2);
      f.core.scale.set(1.7, 1.7, 2);
    });
  }
}

const lerp = (a, b, k) => a + (b - a) * k;

export class CarView {
  // car: la macchina della partita (match.js); slot: posto in squadra (0-2)
  constructor(world, car, { face, vrm, slot }) {
    const THREE = world.THREE;
    this.world = world;
    this.car = car;
    this.slot = slot;
    this.model = new CarModel({ paint: PAINTS[car.team][slot], face, vrm });
    this.root = this.model.root;
    this.root.matrixAutoUpdate = true;
    // l'ombra la fanno solo carrozzeria e ruote: luci, cromature e pilota non la cambiano e costerebbero un disegno in più l'uno
    this.root.traverse((o) => {
      if (o.isSkinnedMesh || o.material?.isMeshBasicMaterial || o.material?.transparent || o.material?.metalness > 0.7 || o.geometry?.attributes.position.count < 1000) o.castShadow = false;
    });
    // pezzi piccoli: da lontano non si vedono e non si disegnano
    const flames = new Set();
    this.model.flames.forEach((f) => f.g.traverse((o) => flames.add(o)));
    this.details = [];
    this.root.traverse((o) => {
      if (o.isMesh && !o.isSkinnedMesh && !flames.has(o) && (o.geometry.attributes.position.count < 300 || o.material.metalness > 0.7)) this.details.push(o);
    });
    // di notte la vernice si accende un po', altrimenti il blu sparisce
    if (world.look.stars) this.model.mat('paint').emissive.multiplyScalar(2.6);
    world.scene.add(this.root);
    // com'è messa adesso (per nastri, ombra e telecamera): tetto, muso, fianco, ruote a terra
    this.up = new THREE.Vector3(0, 1, 0);
    this.ahead = new THREE.Vector3(0, 0, 1);
    this.side = new THREE.Vector3(1, 0, 0);
    this.landed = true;
    this.was = this.snap();
    this.now = this.snap();
    this.drive = { steer: 0, speed: 0, boostTime: 0, boostPower: 0.8, boostColor: FLAMES[car.team], onGround: true, lean: 0, look: 0, mood: null, auraTime: 0, index: car.index };
    this.q = new THREE.Quaternion();
    this.q2 = new THREE.Quaternion();
    this.m = new THREE.Matrix4();
    this.v = new THREE.Vector3();
    this.v2 = new THREE.Vector3();
    this.pos = new THREE.Vector3();
    this.mood = null;
    this.moodTime = 0;
    this.emit = 0;
    this.grow = 1;
  }

  // Lo stato della macchina che serve per disegnarla (anche nel replay).
  snap() {
    const c = this.car;
    return [c.x, c.y, c.z, c.f[0], c.f[1], c.f[2], c.u[0], c.u[1], c.u[2], c.steer, Math.hypot(c.vx, c.vy, c.vz),
      c.flip ? c.flip.t / CAR.flipTime : 0, c.flip?.x ?? 0, c.flip?.z ?? 0, c.boosting ? 1 : 0, c.grounded ? 1 : 0, c.out > 0 ? 1 : 0, c.drift ? 1 : 0];
  }

  feel(mood, time = 2) {
    this.mood = mood;
    this.moodTime = time;
  }

  // a e b: due stati (snap), k: quanto si è tra l'uno e l'altro. near: pilota animato.
  show(a, b, k, dt, quiet = false) {
    const { root, model, drive, world } = this;
    const gone = b[16] > 0;
    root.visible = !gone;
    if (gone) {
      this.grow = 0;
      return;
    }
    // salti di posizione (calcio d'inizio, ritorno in campo): niente interpolazione
    if (a[16] > 0 || Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) > 3) a = b;
    const g = (i) => lerp(a[i], b[i], k);
    this.pos.set(g(0), g(1), g(2));
    const f = this.v.set(g(3), g(4), g(5)).normalize();
    const u = this.v2.set(g(6), g(7), g(8)).normalize();
    const x = this.side.crossVectors(u, f).normalize();
    f.crossVectors(x, u);
    this.up.copy(u);
    this.ahead.copy(f);
    this.landed = b[15] > 0;
    this.m.makeBasis(x, u, f);
    this.q.setFromRotationMatrix(this.m);
    root.position.copy(this.pos);
    // capriola: un giro intero attorno al centro della macchina, nella direzione dello scatto
    if (b[11] > 0) {
      const t = a[11] <= b[11] ? g(11) : b[11];
      const angle = Math.PI * 2 * (1 - (1 - t) ** 1.6);
      this.q2.setFromAxisAngle(this.v.set(b[13], 0, -b[12]), angle);
      root.position.addScaledVector(u, CAR.mid);
      u.applyQuaternion(this.q2);
      root.position.addScaledVector(u, -CAR.mid);
      this.q.premultiply(this.q2);
    }
    root.quaternion.copy(this.q);
    this.grow = Math.min(1, this.grow + dt * 4);
    root.scale.setScalar(0.3 + 0.7 * this.grow);

    const speed = b[10];
    const d = this.pos.distanceTo(world.camera.position);
    const near = d < 24;
    drive.steer = g(9);
    drive.speed = speed;
    drive.lean += (b[9] * Math.min(1, speed / 18) - drive.lean) * Math.min(1, dt * 8);
    drive.boostTime = b[14];
    drive.onGround = b[15] > 0;
    this.moodTime -= dt;
    drive.mood = this.moodTime > 0 ? this.mood : null;
    const show = d < DRIVER_FAR;
    if (show !== this.shown) {
      this.shown = show;
      model.showDriver(show);
      for (const o of this.details) o.visible = show;
    }
    // in curva la scocca si piega un po' verso l'esterno
    model.tilt.rotation.z = b[15] ? drive.lean * 0.07 : 0;
    model.update(drive, dt, near);
    if (!quiet) this.trail(b, dt, d, speed);
  }

  trail(s, dt, d, speed) {
    if (d > 70) return;
    const { particles } = this.world;
    this.emit += dt * 60;
    const n = Math.min(3, Math.floor(this.emit));
    this.emit -= Math.floor(this.emit);
    const [fx, fy, fz] = [s[3], s[4], s[5]];
    const { x, y, z } = this.pos;
    const back = (k, up) => [x - fx * k + s[6] * up, y - fy * k + s[7] * up, z - fz * k + s[8] * up];
    for (let i = 0; i < n; i++) {
      const r = () => Math.random() - 0.5;
      if (s[14]) {
        // lacca colorata
        const c = SPRAY[this.car.team][Math.floor(Math.random() * 3)];
        const [px, py, pz] = back(1.9, 0.52);
        particles.spark({ x: px + r() * 0.4, y: py + r() * 0.2, z: pz + r() * 0.4, vx: -fx * 5 + r() * 2, vy: -fy * 5 + r() * 2, vz: -fz * 5 + r() * 2, life: 0.35, size: 0.5, grow: 0.5, color: c, drag: 2, alpha: 0.8 });
        particles.puff({ x: px, y: py, z: pz, vx: r() * 2, vy: 0.6 + r(), vz: r() * 2, life: 0.7, size: 0.35, grow: 1.5, color: [0.8 + r() * 0.3, 0.85, 1], drag: 2, alpha: 0.22 });
      }
      if (s[17] && s[15] && y < 0.5) {
        const [px, , pz] = back(0.9, 0);
        particles.puff({ x: px + r(), y: 0.2, z: pz + r(), vx: r() * 2, vy: 1 + Math.random(), vz: r() * 2, life: 0.5, size: 0.4, grow: 0.9, color: [0.5, 0.75, 0.4], alpha: 0.35, drag: 1 });
      }
    }
  }

  dispose() {
    this.root.removeFromParent();
    this.model.dispose();
  }
}
