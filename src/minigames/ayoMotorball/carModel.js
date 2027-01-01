// Ayo Motorball: la macchina in 3D, disegnata nel codice: una spider sportiva coi parafanghi larghi, l'alettone e due
// bombolette di lacca al posto degli scarichi, da cui esce il turbo. Al volante c'è il personaggio 3D, come nei kart
// (KartModel: volante, ruote che sterzano, mani sul volante, facce sul muso e sul retro).
// CarView la mette nello stadio: posizione, capriole, turbo, scia, demolizioni.
import { KartModel } from '../ayoKart/kartModel.js';
import { CAR } from './physics.js';

// Colori delle squadre: 0 = Ayo (azzurra), 1 = avversari (rossa). css: scritte; glow: luci e particelle (lineari).
export const TEAMS = [
  { name: 'AZZURRI', css: '#4fa8ff', deep: '#1d5fd0', glow: [0.25, 0.65, 1.8] },
  { name: 'ROSSI', css: '#ff5a5f', deep: '#c8202c', glow: [1.8, 0.4, 0.2] },
];
// [carrozzeria, dettagli] di ogni posto in squadra
const PAINTS = [
  [['#1c6cf0', '#ffd23f'], ['#28a4f2', '#f4f4f4'], ['#2b3fc9', '#7fe9ff']],
  [['#e62f3c', '#22252f'], ['#ff6a1f', '#ffe08a'], ['#b81f5a', '#ffffff']],
];
// colori della lacca che esce dal turbo
const SPRAY = [
  [[0.35, 0.8, 1.6], [1.5, 1.2, 0.35], [0.9, 1.1, 1.6]],
  [[1.7, 0.5, 0.25], [1.7, 1.0, 0.3], [1.6, 0.4, 0.9]],
];
const DRIVER_FAR = 42; // metri: oltre, il pilota non si disegna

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

  buildKart(colors) {
    const THREE = this.THREE;
    const { trim, dark, chrome, rubber, mats, parts, put } = this.kit(colors);
    const sphere = (w = 20, h = 12) => new THREE.SphereGeometry(1, w, h);
    // scafo: muso basso, abitacolo, coda larga
    put(parts.paint, this.hull([
      [-1.42, 0.5, 0.36, 0.72], [-1.3, 0.66, 0.26, 0.84], [-0.9, 0.72, 0.2, 0.86], [-0.55, 0.7, 0.18, 0.72], [0.1, 0.66, 0.18, 0.62],
      [0.5, 0.64, 0.18, 0.66], [0.95, 0.58, 0.2, 0.6], [1.3, 0.48, 0.22, 0.48], [1.48, 0.34, 0.26, 0.4],
    ]), 0, 0, 0);
    // parafanghi sopra le ruote
    for (const s of [-1, 1]) {
      put(parts.paint, sphere(), s * 0.68, 0.52, 0.9, 0, 0, 0, 0.24, 0.27, 0.52);
      put(parts.paint, sphere(), s * 0.7, 0.58, -0.88, 0, 0, 0, 0.27, 0.34, 0.6);
      put(parts.trim, new THREE.BoxGeometry(0.06, 0.1, 1.0), s * 0.7, 0.24, 0.02); // minigonne
      put(parts.dark, new THREE.BoxGeometry(0.05, 0.16, 0.34), s * 0.665, 0.52, -0.3, 0, s * 0.1); // prese d'aria
      // alettone
      put(parts.dark, new THREE.BoxGeometry(0.05, 0.36, 0.1), s * 0.42, 1.0, -1.2, -0.2);
      put(parts.trim, new THREE.BoxGeometry(0.05, 0.24, 0.42), s * 0.8, 1.2, -1.26);
      // roll bar dietro alla testa
      put(parts.chrome, new THREE.TorusGeometry(0.15, 0.03, 8, 16, Math.PI), s * 0.2, 0.92, -0.72);
      put(parts.chrome, new THREE.CylinderGeometry(0.03, 0.03, 0.2, 8), s * 0.35, 0.84, -0.72);
    }
    put(parts.paint, new THREE.BoxGeometry(1.6, 0.05, 0.36), 0, 1.2, -1.26, 0.14);
    // strisce da corsa
    for (const s of [-1, 1]) {
      put(parts.trim, new THREE.BoxGeometry(0.1, 0.02, 0.84), s * 0.12, 0.632, 0.66, 0.085);
      put(parts.trim, new THREE.BoxGeometry(0.1, 0.02, 0.4), s * 0.12, 0.862, -1.08);
    }
    // abitacolo: vasca scura, sedile, cruscotto
    put(parts.dark, sphere(24, 12), 0, 0.64, -0.2, 0, 0, 0, 0.46, 0.1, 0.62);
    put(parts.dark, new THREE.CapsuleGeometry(0.2, 0.3, 6, 14), 0, 0.84, -0.66, -0.22, 0, 0, 1.2, 1, 0.45);
    put(parts.dark, new THREE.CylinderGeometry(0.3, 0.34, 0.1, 20, 1, false, -Math.PI / 2, Math.PI), 0, 0.68, 0.16, 0, 0, 0, 1.4, 1, 0.8);
    // paraurti, mascherina, diffusore
    put(parts.dark, new THREE.CapsuleGeometry(0.07, 0.8, 4, 10), 0, 0.24, 1.42, 0, 0, Math.PI / 2);
    put(parts.dark, new THREE.BoxGeometry(0.5, 0.1, 0.05), 0, 0.34, 1.47);
    put(parts.dark, new THREE.BoxGeometry(1.1, 0.16, 0.2), 0, 0.26, -1.36);
    // le due bombolette di lacca
    for (const s of [-1, 1]) {
      put(parts.chrome, new THREE.CylinderGeometry(0.12, 0.12, 0.5, 16), s * 0.28, 0.52, -1.42, Math.PI / 2);
      put(parts.trim, new THREE.CylinderGeometry(0.123, 0.123, 0.24, 16), s * 0.28, 0.52, -1.42, Math.PI / 2);
      put(parts.dark, new THREE.CylinderGeometry(0.06, 0.1, 0.1, 14), s * 0.28, 0.52, -1.71, Math.PI / 2);
    }
    this.flush(parts, mats, this.tilt, true);
    // parabrezza basso
    const glass = this.mat('glass', () => new THREE.MeshPhysicalMaterial({ color: '#bfe6ff', transparent: true, opacity: 0.35, roughness: 0.05, metalness: 0.1, side: THREE.DoubleSide, depthWrite: false }));
    const screen = new THREE.Mesh(this.geo(new THREE.CylinderGeometry(0.5, 0.58, 0.26, 20, 1, true, -1.05, 2.1)), glass);
    screen.position.set(0, 0.76, 0.02);
    screen.scale.z = 0.8;
    screen.userData.noShadow = true;
    this.tilt.add(screen);
    // fari e luci dietro
    const lamp = this.mat('lamp', () => new THREE.MeshBasicMaterial({ color: '#fff4c8', toneMapped: false }));
    const tail = this.mat('tail', () => new THREE.MeshBasicMaterial({ color: '#ff3040', toneMapped: false }));
    const bulb = this.geo(sphere(12, 8));
    for (const s of [-1, 1]) {
      const a = new THREE.Mesh(bulb, lamp);
      a.position.set(s * 0.6, 0.5, 1.36);
      a.scale.set(0.12, 0.07, 0.07);
      const b = new THREE.Mesh(bulb, tail);
      b.position.set(s * 0.56, 0.66, -1.42);
      b.scale.set(0.13, 0.05, 0.05);
      for (const m of [a, b]) m.userData.noShadow = true;
      this.tilt.add(a, b);
    }
    this.addSteeringWheel(dark, trim, 0.06);
    for (const s of [-1, 1]) {
      this.addWheel(s * 0.74, 0.35, -0.88, 0.35, 0.34, false, { rubber, chrome, trim });
      this.addWheel(s * 0.73, 0.32, 0.9, 0.32, 0.28, true, { rubber, chrome, trim });
    }
  }

  // Le facce del pilota e le fiamme del turbo stanno in altri posti rispetto al kart.
  buildCommon(colors, face) {
    const n = this.tilt.children.length;
    super.buildCommon(colors, face);
    if (face) {
      const [back, front] = [this.tilt.children[n], this.tilt.children[n + 1]];
      back.position.set(0, 0.96, -1.47);
      back.rotation.set(0.12, Math.PI, 0);
      back.scale.setScalar(0.8);
      front.position.set(0, 0.625, 1.0);
      front.rotation.set(-1.28, 0, 0);
      front.scale.setScalar(0.85);
    }
    this.flames.forEach((f, i) => f.g.position.set((i ? 1 : -1) * 0.28, 0.52, -1.72));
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
    world.scene.add(this.root);
    // alone a terra del colore della squadra (dorato per Ayo)
    this.ring = new THREE.Mesh(
      new THREE.RingGeometry(1.5, 1.72, 40),
      new THREE.MeshBasicMaterial({ color: car.isPlayer ? '#ffd23f' : TEAMS[car.team].css, transparent: true, opacity: 0.75, depthWrite: false, toneMapped: false, fog: false }),
    );
    this.ring.rotation.x = -Math.PI / 2;
    this.ring.renderOrder = 2;
    world.scene.add(this.ring);
    this.was = this.snap();
    this.now = this.snap();
    this.drive = { steer: 0, speed: 0, boostTime: 0, boostPower: 0.8, boostColor: '#ff7a1a', onGround: true, lean: 0, look: 0, mood: null, auraTime: 0, index: car.index };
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
    this.ring.visible = !gone && b[1] < 6;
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
    const x = new world.THREE.Vector3().crossVectors(u, f).normalize();
    f.crossVectors(x, u);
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
    this.ring.position.set(this.pos.x, 0.06, this.pos.z);
    this.ring.material.opacity = 0.75 * Math.max(0, 1 - this.pos.y / 6);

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
      if (speed > CAR.supersonic) {
        for (const q of [-0.75, 0.75]) {
          const [px, py, pz] = back(1.3, 0.4);
          const sx = s[7] * fz - s[8] * fy;
          const sz = s[6] * fy - s[7] * fx;
          particles.spark({ x: px + sx * q, y: py, z: pz + sz * q, life: 0.5, size: 0.3, color: [1.1, 1.1, 1.2], alpha: 0.7 });
        }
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
