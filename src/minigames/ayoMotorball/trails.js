// Ayo Motorball: quello che aiuta a capire dove sono e dove vanno macchine e pallone.
//
// - Ribbons: nastri di luce dietro alle ruote (velocità supersonica), al turbo e al pallone, in un disegno solo.
// - Guides: ombra e cerchio sotto a ogni macchina, appoggiati alla superficie su cui corre (prato, parete, soffitto) o a quello
//   che ha sotto quando vola; per Ayo anche la freccia del pollice, il filo fino a terra e il segno di dove atterrerà.
import { surface } from './field.js';
import { CAR, GRAVITY } from './physics.js';

const S = { d: 0, x: 0, y: 0, z: 0 };
const POINTS = 22; // punti per nastro

export class Ribbons {
  constructor(world, count) {
    const { THREE } = world;
    this.world = world;
    this.list = Array.from({ length: count }, () => ({ pts: [], color: [1, 1, 1] }));
    this.pos = new Float32Array(count * POINTS * 6);
    this.col = new Float32Array(count * POINTS * 8);
    const index = [];
    for (let r = 0; r < count; r++) {
      for (let i = 0; i < POINTS - 1; i++) {
        const a = (r * POINTS + i) * 2;
        index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('color', new THREE.BufferAttribute(this.col, 4).setUsage(THREE.DynamicDrawUsage));
    g.setIndex(index);
    this.geometry = g;
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, fog: false }));
    m.frustumCulled = false;
    m.renderOrder = 3;
    world.scene.add(m);
  }

  // Aggiunge un punto al nastro i; power: quanto si vede (0 = il nastro finisce lì).
  add(i, x, y, z, { width = 0.14, power = 1, color = null, life = 0.45 } = {}) {
    const r = this.list[i];
    const last = r.pts[0];
    if (last && Math.hypot(x - last.x, y - last.y, z - last.z) > 6) r.pts.length = 0;
    if (!power && !(r.pts[0]?.power)) return;
    if (color) r.color = color;
    r.pts.unshift({ x, y, z, width, power, age: 0, life });
    if (r.pts.length > POINTS) r.pts.pop();
  }

  update(dt) {
    const cam = this.world.camera.position;
    const { pos, col } = this;
    this.list.forEach((r, n) => {
      const { pts, color } = r;
      for (const p of pts) p.age += dt;
      while (pts.length && pts[pts.length - 1].age > pts[pts.length - 1].life) pts.pop();
      for (let i = 0; i < POINTS; i++) {
        const k = n * POINTS + i;
        const p = pts[Math.min(i, pts.length - 1)];
        if (!p) {
          pos.fill(0, k * 6, k * 6 + 6);
          col.fill(0, k * 8, k * 8 + 8);
          continue;
        }
        // largo verso la telecamera: di lato rispetto alla direzione del nastro
        const a = pts[Math.max(0, Math.min(i, pts.length - 1) - 1)];
        const b = pts[Math.min(i + 1, pts.length - 1)];
        const [dx, dy, dz] = [a.x - b.x, a.y - b.y, a.z - b.z];
        const [vx, vy, vz] = [cam.x - p.x, cam.y - p.y, cam.z - p.z];
        let [sx, sy, sz] = [dy * vz - dz * vy, dz * vx - dx * vz, dx * vy - dy * vx];
        const l = Math.hypot(sx, sy, sz) || 1;
        const t = Math.max(0, 1 - p.age / p.life);
        const w = (p.width * (0.35 + 0.65 * t)) / l;
        sx *= w;
        sy *= w;
        sz *= w;
        pos.set([p.x + sx, p.y + sy, p.z + sz, p.x - sx, p.y - sy, p.z - sz], k * 6);
        const alpha = i < pts.length ? t * p.power : 0;
        col.set([...color, alpha, ...color, alpha], k * 8);
      }
    });
    this.geometry.attributes.position.needsUpdate = true;
    this.geometry.attributes.color.needsUpdate = true;
  }

  clear() {
    for (const r of this.list) r.pts.length = 0;
  }
}

// Il punto di superficie sotto a (x, y, z), cadendo dritto: { x, y, z } con la sua normale in S.
function below(x, y, z) {
  for (let i = 0; i < 14; i++) {
    surface(x, y, z, S);
    if (S.d < 0.05) break;
    y -= S.d;
  }
  return y;
}

export class Guides {
  // views: le CarView; colors: il colore di ognuna; me: l'indice di quella di Ayo
  constructor(world, views, colors, me) {
    const { THREE } = world;
    this.world = world;
    this.views = views;
    this.me = me;
    const flat = new THREE.PlaneGeometry(1, 1);
    const decal = (map, color, opts = {}) => {
      const m = new THREE.Mesh(flat, new THREE.MeshBasicMaterial({ map, color, transparent: true, depthWrite: false, toneMapped: false, fog: false, side: THREE.DoubleSide, ...opts }));
      m.renderOrder = 2;
      world.scene.add(m);
      return m;
    };
    const t = decalTextures(world);
    this.marks = views.map((v, i) => ({
      blob: decal(t.blob, '#000000', { toneMapped: true }),
      ring: decal(i === me ? t.ring : t.thin, colors[i]),
    }));
    this.arrow = decal(t.arrow, colors[me]);
    this.land = decal(t.land, colors[me]);
    this.line = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1, 6, 1, true), new THREE.MeshBasicMaterial({ color: colors[me], transparent: true, opacity: 0.55, depthWrite: false, toneMapped: false, fog: false }));
    world.scene.add(this.line);
    this.z = new THREE.Vector3(0, 0, 1);
    this.n = new THREE.Vector3();
    this.v = new THREE.Vector3();
    this.w = new THREE.Vector3();
    this.m = new THREE.Matrix4();
    this.air = 0;
  }

  // Appoggia un disegno alla superficie: normale n, un po' staccato.
  lay(mesh, x, y, z, n, size, lift = 0.05) {
    mesh.position.set(x, y, z).addScaledVector(n, lift);
    mesh.quaternion.setFromUnitVectors(this.z, n);
    mesh.scale.set(size, size, 1);
  }

  // car: la macchina di Ayo, per freccia e atterraggio (null = solo ombre e cerchi, come nei replay)
  update(dt, car = null) {
    const { n, v, w } = this;
    this.views.forEach((view, i) => {
      const { blob, ring } = this.marks[i];
      const on = view.root.visible;
      blob.visible = ring.visible = on;
      if (!on) return;
      const { pos, up, landed } = view;
      let { x, y, z } = pos;
      let high = 0;
      if (landed) n.copy(up);
      else {
        y = below(x, y, z);
        n.set(S.x, S.y, S.z);
        high = Math.max(0, pos.y - y);
      }
      if (i === this.me) this.drop = { x, y, z, high };
      const k = Math.max(0, 1 - high / 14);
      this.lay(blob, x, y, z, n, 4.2 + high * 0.12, 0.04);
      blob.material.opacity = 0.55 * (0.35 + 0.65 * k);
      this.lay(ring, x, y, z, n, 4 + high * 0.16, 0.06);
      ring.material.opacity = i === this.me ? 0.85 : 0.6 * (0.4 + 0.6 * k);
    });
    const { arrow, land, line, drop } = this;
    const me = this.views[this.me];
    const show = car && !(car.out > 0) && me.root.visible;
    this.air = show && !car.grounded ? this.air + dt : 0;
    // filo fino a quello che c'è sotto
    line.visible = Boolean(show && this.air > 0 && drop.high > 1.4);
    if (line.visible) {
      line.position.set(drop.x, drop.y + drop.high / 2, drop.z);
      line.scale.y = drop.high;
      line.material.opacity = Math.min(0.5, (drop.high - 1.4) * 0.3);
    }
    // dove atterrerà, se non tocca più niente
    land.visible = false;
    if (show && this.air > 0.15) {
      let { x, y, z } = car;
      let { vy } = car;
      for (let t = 0; t < 3; t += 0.05) {
        vy -= GRAVITY * 0.05;
        x += car.vx * 0.05;
        y += vy * 0.05;
        z += car.vz * 0.05;
        surface(x, y, z, S);
        if (S.d > 0.12) continue;
        if (Math.hypot(x - car.x, y - car.y, z - car.z) < 3.5) break;
        n.set(S.x, S.y, S.z);
        land.visible = true;
        this.lay(land, x - S.x * S.d, y - S.y * S.d, z - S.z * S.d, n, 3.4 + Math.sin(this.world.time * 8) * 0.3, 0.08);
        land.rotateZ(this.world.time * 1.6);
        land.material.opacity = Math.min(0.95, (this.air - 0.15) * 4);
        break;
      }
    }
    // freccia: dove spinge il pollice. Si vede quando si sterza, e sempre sulle pareti
    const wish = show && car.grounded ? car.input.wish : null;
    const push = wish ? Math.min(1, Math.hypot(...wish)) : 0;
    let alpha = 0;
    if (push > 0.2) {
      n.copy(me.up);
      v.set(...wish).addScaledVector(n, -v.dot(n));
      if (v.lengthSq() > 0.02) {
        v.normalize();
        const turn = 1 - v.dot(w.set(...car.f));
        alpha = Math.min(1, Math.max((turn - 0.06) * 2.2, n.y < 0.8 ? 0.85 : 0)) * push;
        w.crossVectors(v, n);
        this.m.makeBasis(w, v, n);
        arrow.quaternion.setFromRotationMatrix(this.m);
        arrow.position.copy(me.pos).addScaledVector(v, 3.1).addScaledVector(n, 0.07);
        arrow.scale.set(1.9, 1.9, 1);
      }
    }
    this.arrowAlpha = (this.arrowAlpha ?? 0) + (alpha - (this.arrowAlpha ?? 0)) * Math.min(1, dt * 12);
    arrow.visible = this.arrowAlpha > 0.03;
    arrow.material.opacity = this.arrowAlpha * 0.9;
  }
}

function decalTextures(world) {
  const { THREE } = world;
  const make = (draw) => {
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    const x = c.getContext('2d');
    x.translate(128, 128);
    x.strokeStyle = x.fillStyle = '#ffffff';
    draw(x);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  };
  const circle = (x, r, w, a0 = 0, a1 = Math.PI * 2) => {
    x.lineWidth = w;
    x.beginPath();
    x.arc(0, 0, r, a0, a1);
    x.stroke();
  };
  const halo = (x, r, w, alpha) => {
    const g = x.createRadialGradient(0, 0, r - w, 0, 0, r + w);
    g.addColorStop(0, 'rgba(255,255,255,0)');
    g.addColorStop(0.5, `rgba(255,255,255,${alpha})`);
    g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g;
    x.fillRect(-128, -128, 256, 256);
  };
  return {
    blob: make((x) => {
      const g = x.createRadialGradient(0, 0, 10, 0, 0, 92);
      g.addColorStop(0, 'rgba(255,255,255,0.9)');
      g.addColorStop(0.55, 'rgba(255,255,255,0.55)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      x.fillStyle = g;
      x.fillRect(-128, -128, 256, 256);
    }),
    // quello di Ayo: anello pieno con quattro tacche
    ring: make((x) => {
      halo(x, 104, 22, 0.45);
      circle(x, 104, 7);
      for (let i = 0; i < 4; i++) circle(x, 113, 11, (i * Math.PI) / 2 + 0.6, (i * Math.PI) / 2 + 0.97);
    }),
    thin: make((x) => {
      halo(x, 100, 18, 0.35);
      circle(x, 100, 6);
    }),
    land: make((x) => {
      halo(x, 92, 26, 0.35);
      for (let i = 0; i < 4; i++) circle(x, 92, 14, (i * Math.PI) / 2 + 0.25, (i * Math.PI) / 2 + 1.3);
      x.fillStyle = '#ffffff';
      for (let i = 0; i < 4; i++) {
        x.rotate(Math.PI / 2);
        x.beginPath();
        x.moveTo(30, 0);
        x.lineTo(62, -17);
        x.lineTo(62, 17);
        x.fill();
      }
    }),
    arrow: make((x) => {
      x.lineJoin = 'miter';
      for (const [y, a] of [[-62, 1], [0, 0.6], [62, 0.3]]) {
        x.globalAlpha = a;
        x.beginPath();
        x.moveTo(-84, y + 42);
        x.lineTo(0, y - 30);
        x.lineTo(84, y + 42);
        x.lineTo(84, y + 76);
        x.lineTo(0, y + 6);
        x.lineTo(-84, y + 76);
        x.fill();
      }
    }),
  };
}

export const RIBBONS_PER_CAR = 2;

// I nastri di una macchina: bianchi alle ruote se è supersonica, del colore del turbo se lo usa.
export function carRibbons(ribbons, view, speed, boosting, color) {
  const fast = speed > CAR.supersonic;
  const { pos, up, ahead, side } = view;
  for (const k of [0, 1]) {
    const s = k ? 0.78 : -0.78;
    ribbons.add(view.car.index * RIBBONS_PER_CAR + k, pos.x - ahead.x * 1.2 + side.x * s + up.x * 0.34, pos.y - ahead.y * 1.2 + side.y * s + up.y * 0.34, pos.z - ahead.z * 1.2 + side.z * s + up.z * 0.34, {
      power: fast ? 0.5 : boosting ? 0.4 : 0, width: fast ? 0.09 : 0.07, color: fast ? [0.9, 1, 1.2] : color, life: fast ? 0.5 : 0.3,
    });
  }
}
