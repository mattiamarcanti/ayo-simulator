// Battaglia a Squadre: il campo in 3D, oltre a quello che disegna già Arena: mura e piazza dei castelli, torri, cannoni,
// Palazzo e barriere. Tutto disegnato nel codice (Builder di bossView.js).
import { getThree } from '../ayoVolley/three.js';
import { C } from '../ayoKart/particles.js';
import { mergeAll } from '../ayoKart/world.js';
import { Builder } from './bossView.js';
import { T } from './map.js';
import { CASTLE, N } from './teamMap.js';

export const TEAM_COLORS = ['#3f8cff', '#ff4a4a'];
const DARK = ['#1f4fae', '#a8232c'];
const STONE = '#c9ced9';
const STONE_2 = '#a3aabb';
const INK = '#2a2e3f';
const GOLD = '#ffc425';
const HALF = N / 2;

// Fulmini delle torri, uno per ogni avversario nel cerchio: da freddi a roventi, secondo da quanto è dentro (`heat`).
const ZAP_COLORS = [['#a8dcff', '#3a4dff'], ['#ffd257', '#ff1f1f']];
const ZAP_HOT = 8; // secondi per arrivare al colore più caldo
const ZAP_MAX = 12; // fulmini disegnati insieme
const ZAP_PARTS = 9;
const RAY_TIME = 0.32; // secondi in cui si vede il raggio del Palazzo

export class TeamWorld {
  constructor(arena, match) {
    const THREE = getThree();
    this.THREE = THREE;
    this.arena = arena;
    this.match = match;
    this.scene = arena.scene;
    this.time = 0;
    this.b = new Builder();
    this.stone = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, metalness: 0.05 });
    this.glow = TEAM_COLORS.map((color) => new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 1.1, roughness: 0.3, flatShading: true }));
    this.buildWalls();
    this.buildPiazzas();
    this.buildStructures();
    this.buildBarriers();
    this.buildBolts();
  }

  geometry() {
    const g = mergeAll(this.THREE, this.b.parts);
    this.b.parts = [];
    return g;
  }

  mesh(geometry, material, parent = this.scene, shadow = true) {
    const m = new this.THREE.Mesh(geometry, material);
    m.castShadow = m.receiveShadow = shadow;
    parent.add(m);
    return m;
  }

  // ------------------------------------------------------------------ mura e piazza

  buildWalls() {
    const { arena, THREE } = this;
    const box = (w, h, d, x, y, z) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
    const { paint } = arena.props;
    const white = [0, 0, 100];
    const low = paint(box(1, 0.75, 1, 0, 0.375, 0), white);
    // merli: due per casella, sui bordi
    const high = paint(mergeAll(THREE, [box(1, 1.3, 1, 0, 0.65, 0), box(0.34, 0.3, 0.34, -0.25, 1.45, 0.3), box(0.34, 0.3, 0.34, 0.25, 1.45, -0.3)].map((g) => {
      const out = g.toNonIndexed();
      out.deleteAttribute('uv');
      return out;
    })), white);
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 });
    const castle = (z) => z <= CASTLE.wall || z >= N - 1 - CASTLE.wall;
    const cells = arena.cells(T.KEEP);
    const opts = { turn: false, spread: 0, cast: true, receive: true };
    arena.instances([low], mat, cells.filter(([, z]) => !castle(z)), { ...opts, tint: [218, 10, 66] });
    arena.instances([high], mat, cells.filter(([, z]) => z <= CASTLE.wall), { ...opts, tint: [4, 34, 66] });
    arena.instances([high.clone()], mat, cells.filter(([, z]) => z >= N - 1 - CASTLE.wall), { ...opts, tint: [216, 38, 68] });
  }

  // Lastre di pietra e, in mezzo, lo stemma della squadra.
  buildPiazzas() {
    const { THREE, arena } = this;
    const [w, h, px] = [20, 7, 36];
    for (const team of [0, 1]) {
      const canvas = document.createElement('canvas');
      canvas.width = w * px;
      canvas.height = h * px;
      const c = canvas.getContext('2d');
      c.fillStyle = team ? '#8f7f86' : '#7f8a9e';
      c.fillRect(0, 0, canvas.width, canvas.height);
      for (let j = 0; j < h; j++) {
        for (let i = -1; i < w; i++) {
          const l = 66 + ((i * 7 + j * 13) % 5) * 1.6;
          c.fillStyle = team ? `hsl(352, 14%, ${l}%)` : `hsl(218, 18%, ${l}%)`;
          c.beginPath();
          c.roundRect((i + (j % 2) / 2) * px + 1.5, j * px + 1.5, px - 3, px - 3, 5);
          c.fill();
        }
      }
      c.fillStyle = TEAM_COLORS[team];
      c.fillRect(0, team ? canvas.height - 7 : 0, canvas.width, 7);
      const y = canvas.height * (team ? 0.66 : 0.34);
      for (const [r, color] of [[62, DARK[team]], [55, TEAM_COLORS[team]], [44, DARK[team]]]) {
        c.fillStyle = color;
        c.beginPath();
        c.arc(canvas.width / 2, y, r, 0, 7);
        c.fill();
      }
      c.fillStyle = '#ffffff';
      c.beginPath();
      for (let i = 0; i < 10; i++) {
        const a = -Math.PI / 2 + (i * Math.PI) / 5;
        c.lineTo(canvas.width / 2 + Math.cos(a) * (i % 2 ? 14 : 34), y + 2 + Math.sin(a) * (i % 2 ? 14 : 34));
      }
      c.fill();
      const g = new THREE.PlaneGeometry(w, h);
      g.rotateX(-Math.PI / 2);
      const m = this.mesh(g, new THREE.MeshStandardMaterial({ map: arena.canvasTexture(canvas), roughness: 0.95 }), this.scene, false);
      m.receiveShadow = true;
      m.position.set(HALF, 0.03, team ? 1 + h / 2 : N - 1 - h / 2);
    }
  }

  // ------------------------------------------------------------------ torri, cannoni e Palazzo

  towerGeometry(team) {
    const { b } = this;
    const color = TEAM_COLORS[team];
    b.tube(1.02, 1.12, 0.32, 0, 0.16, 0, STONE_2, 'y', { sides: 8 }).tube(0.7, 0.88, 1.75, 0, 1.15, 0, STONE, 'y', { sides: 12 });
    b.tube(0.82, 0.84, 0.14, 0, 0.72, 0, DARK[team], 'y', { sides: 12 }).tube(0.77, 0.79, 0.14, 0, 1.5, 0, DARK[team], 'y', { sides: 12 });
    b.tube(1, 0.72, 0.3, 0, 2.1, 0, STONE_2, 'y', { sides: 12 }).tube(1, 1, 0.16, 0, 2.3, 0, color, 'y', { sides: 12 });
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      b.box(0.3, 0.34, 0.22, Math.sin(a) * 0.88, 2.52, Math.cos(a) * 0.88, STONE, [0, a, 0]);
    }
    // stendardi sui quattro lati e feritoie
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      b.box(0.44, 0.95, 0.06, Math.sin(a) * 0.83, 1.25, Math.cos(a) * 0.83, color, [0, a, 0]).box(0.2, 0.2, 0.08, Math.sin(a) * 0.84, 1.35, Math.cos(a) * 0.84, '#ffffff', [0, a, 0]);
      b.box(0.12, 0.36, 0.06, Math.sin(a + 0.785) * 0.8, 1.15, Math.cos(a + 0.785) * 0.8, INK, [0, a + 0.785, 0]);
    }
    b.tube(0.2, 0.42, 0.4, 0, 2.55, 0, INK, 'y', { sides: 8 });
    return this.geometry();
  }

  coreGeometry(team) {
    const { b } = this;
    const color = TEAM_COLORS[team];
    b.box(3.9, 0.3, 2.9, 0, 0.15, 0, STONE_2).box(3.1, 1.75, 2.1, 0, 1.1, 0, STONE).box(3.3, 0.18, 2.3, 0, 2, 0, color);
    for (let i = -3; i <= 3; i++) for (const z of [-1.05, 1.05]) b.box(0.26, 0.28, 0.2, i * 0.45, 2.2, z, STONE);
    for (const x of [-1.6, 1.6]) {
      for (const z of [-1.1, 1.1]) {
        b.tube(0.42, 0.48, 2.5, x, 1.35, z, STONE, 'y', { sides: 10 }).tube(0.5, 0.5, 0.14, x, 2.55, z, DARK[team], 'y', { sides: 10 });
        b.tube(0.02, 0.56, 0.95, x, 3.05, z, color, 'y', { sides: 10 });
      }
    }
    // mastio al centro
    b.tube(0.78, 0.86, 1.6, 0, 2.8, 0, STONE, 'y', { sides: 12 }).tube(0.92, 0.8, 0.22, 0, 3.6, 0, DARK[team], 'y', { sides: 12 });
    // portoni e finestre davanti e dietro
    for (const s of [-1, 1]) {
      b.box(0.86, 1.15, 0.12, 0, 0.75, s * 1.06, '#7a4a1e').box(1.04, 0.16, 0.16, 0, 1.38, s * 1.06, GOLD).box(0.06, 1.1, 0.14, 0, 0.75, s * 1.07, INK);
      for (const x of [-0.95, 0.95]) b.box(0.36, 0.5, 0.1, x, 1.2, s * 1.05, '#ffe9a0').box(0.44, 0.08, 0.14, x, 0.93, s * 1.05, INK);
      b.box(0.24, 0.42, 0.1, 0, 2.95, s * 0.8, '#ffe9a0');
    }
    return this.geometry();
  }

  rubbleGeometry(size) {
    const { b } = this;
    const r = this.arena.r;
    for (let i = 0; i < 9 * size; i++) {
      const a = r.range(0, 6.28);
      const d = r.range(0, 0.95) * size;
      const s = r.range(0.2, 0.5);
      b.box(s, s * r.range(0.5, 0.9), s, Math.cos(a) * d, s * 0.25, Math.sin(a) * d, r.pick([STONE, STONE_2, '#7a8090', '#5c6070']), [r.range(-0.5, 0.5), r.range(0, 3), r.range(-0.5, 0.5)]);
    }
    b.tube(0.95 * size, 1.05 * size, 0.1, 0, 0.05, 0, '#4a4d5c', 'y', { sides: 9 });
    return this.geometry();
  }

  buildStructures() {
    const { THREE, b } = this;
    const crystal = new THREE.OctahedronGeometry(0.36, 0).scale(1, 1.35, 1);
    const bubble = new THREE.SphereGeometry(1, 20, 12);
    this.bubbleMat = TEAM_COLORS.map((color) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.2, depthWrite: false, side: THREE.DoubleSide }));
    const towers = [0, 1].map((t) => this.towerGeometry(t));
    const cores = [0, 1].map((t) => this.coreGeometry(t));
    const base = [0, 1].map((t) => {
      b.tube(0.95, 1.05, 0.45, 0, 0.22, 0, STONE_2, 'y', { sides: 10 }).tube(0.8, 0.8, 0.12, 0, 0.5, 0, TEAM_COLORS[t], 'y', { sides: 10 });
      return this.geometry();
    });
    const gun = [0, 1].map((t) => {
      // davanti è +Z
      b.box(0.24, 0.6, 0.8, -0.42, 0.3, 0, DARK[t]).box(0.24, 0.6, 0.8, 0.42, 0.3, 0, DARK[t]);
      b.tube(0.27, 0.36, 1.7, 0, 0.5, 0.5, '#3a4050', 'z', { sides: 14 }).tube(0.36, 0.36, 0.2, 0, 0.5, 1.3, GOLD, 'z', { sides: 14 }).ball(0.37, 0, 0.5, -0.35, '#3a4050');
      b.tube(0.2, 0.2, 0.06, 0, 0.5, 1.4, INK, 'z', { sides: 12 });
      return this.geometry();
    });
    const rubble = this.rubbleGeometry(1);
    const ruins = this.rubbleGeometry(1.9);
    this.views = this.match.structures.map((s) => {
      const group = new THREE.Group();
      group.position.set(s.x, 0, s.z);
      this.scene.add(group);
      const body = new THREE.Group();
      group.add(body);
      const v = { s, group, body, shake: 0, top: 3 };
      if (s.kind === 'tower') {
        this.mesh(towers[s.team], this.stone, body);
        v.crystal = this.mesh(crystal, this.glow[s.team], body);
        v.crystal.position.y = 3.25;
        v.top = 3.9;
      } else if (s.kind === 'cannon') {
        this.mesh(base[s.team], this.stone, body);
        v.gun = new THREE.Group();
        v.gun.position.y = 0.5;
        v.gun.rotation.y = s.team ? 0 : Math.PI;
        body.add(v.gun);
        v.barrel = this.mesh(gun[s.team], this.stone, v.gun);
        v.top = 2;
      } else {
        this.mesh(cores[s.team], this.stone, body);
        v.crystal = this.mesh(crystal, this.glow[s.team], body);
        v.crystal.scale.setScalar(1.7);
        v.crystal.position.y = 4.4;
        v.top = 5.2;
        v.mark = this.mesh(new THREE.RingGeometry(0.84, 1, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: s.team ? ZAP_COLORS[1][1] : TEAM_COLORS[0], transparent: true, depthWrite: false }), this.scene, false);
        v.mark.renderOrder = 3;
        v.mark.visible = false;
      }
      v.rubble = this.mesh(s.kind === 'core' ? ruins : rubble, this.stone, group);
      v.rubble.visible = false;
      // finché non si può attaccare è chiusa in una bolla
      v.bubble = this.mesh(bubble, this.bubbleMat[s.team], group, false);
      const wide = s.kind === 'core' ? 2.6 : 1.3;
      v.bubble.scale.set(wide, s.kind === 'core' ? 3.4 : s.kind === 'tower' ? 3.3 : 1.7, wide);
      v.bubble.renderOrder = 4;
      {
        // il cerchio vero (range in teams.js): dentro colpisce e la si può colpire, fuori no
        const ring = new THREE.RingGeometry(s.range - 0.12, s.range, 72).rotateX(-Math.PI / 2);
        const disc = new THREE.CircleGeometry(s.range, 72).rotateX(-Math.PI / 2);
        const flat = (opacity) => new THREE.MeshBasicMaterial({ color: TEAM_COLORS[s.team], transparent: true, opacity, depthWrite: false });
        v.ring = this.mesh(ring, flat(0.8), group, false);
        v.disc = this.mesh(disc, flat(0.1), group, false);
        v.ring.position.y = 0.075;
        v.disc.position.y = 0.07;
        v.ring.renderOrder = v.disc.renderOrder = 2;
      }
      return v;
    });
  }

  // ------------------------------------------------------------------ barriere

  buildBarriers() {
    const { THREE, b } = this;
    const material = (color) => new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
      uniforms: { time: this.arena.uniforms.time, color: { value: new THREE.Color(color).convertLinearToSRGB() }, fade: { value: 1 } },
      vertexShader: 'varying vec2 vP; varying float vY; void main() { vP = position.xy; vY = uv.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform float time; uniform vec3 color; uniform float fade; varying vec2 vP; varying float vY;
        void main() {
          float lines = smoothstep(0.35, 0.5, abs(fract((vP.x + vP.y) * 1.2 - time * 0.6) - 0.5));
          float edge = smoothstep(0.88, 1.0, vY) + smoothstep(0.14, 0.0, vY);
          float a = 0.3 + lines * 0.28 + edge * 0.5;
          gl_FragColor = vec4(mix(color, vec3(1.0), edge * 0.55 + lines * 0.15), a * fade);
        }`,
    });
    this.gates = this.match.barriers.map((g) => {
      const w = g.x1 - g.x0;
      const h = g.gate ? 2 : 1.3;
      const group = new THREE.Group();
      group.position.set((g.x0 + g.x1) / 2, 0, g.z + 0.5);
      this.scene.add(group);
      const field = this.mesh(new THREE.PlaneGeometry(w, h).translate(0, h / 2, 0), material(TEAM_COLORS[g.team]), group, false);
      const floor = this.mesh(new THREE.PlaneGeometry(w, 0.55).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: TEAM_COLORS[g.team], transparent: true, opacity: 0.45, depthWrite: false }), group, false);
      field.renderOrder = 5;
      floor.position.y = 0.06;
      floor.renderOrder = 2;
      const n = g.gate ? 1 : Math.round(w / 5);
      for (let i = 0; i <= n; i++) {
        const x = -w / 2 + (i * w) / n;
        if (g.gate) b.box(0.9, 2.5, 1.15, x, 1.25, 0, STONE).box(1.05, 0.25, 1.3, x, 2.5, 0, TEAM_COLORS[g.team]).box(0.5, 1, 0.1, x, 1.3, 0.6, DARK[g.team]);
        else b.tube(0.13, 0.2, 1.45, x, 0.72, 0, INK, 'y', { sides: 8 }).ball(0.2, x, 1.5, 0, TEAM_COLORS[g.team]);
      }
      const posts = this.mesh(this.geometry(), this.stone, group);
      return { g, group, field, floor, posts, gone: 0 };
    });
  }

  // ------------------------------------------------------------------ fulmini delle torri

  // Un disegno solo per tutti: per ogni fulmine tre strisce spezzate (alone, colore e cuore bianco) girate verso la telecamera.
  buildBolts() {
    const { THREE } = this;
    const g = new THREE.BufferGeometry();
    const n = (ZAP_MAX * ZAP_PARTS * 3 + 10) * 6; // e i raggi dei due Palazzi
    this.boltPos = new Float32Array(n * 3);
    this.boltColor = new Float32Array(n * 4);
    g.setAttribute('position', new THREE.BufferAttribute(this.boltPos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('color', new THREE.BufferAttribute(this.boltColor, 4).setUsage(THREE.DynamicDrawUsage));
    g.setDrawRange(0, 0);
    this.bolts = this.mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide }), this.scene, false);
    this.bolts.frustumCulled = false;
    this.bolts.renderOrder = 6;
    this.zapColors = ZAP_COLORS.map((pair) => pair.map((c) => new THREE.Color(c)));
  }

  drawBolts(dt) {
    const { THREE, boltPos: pos, boltColor: col, arena } = this;
    const eye = arena.camera.position;
    const color = new THREE.Color();
    let n = 0;
    let bolts = 0;
    // una striscia lungo i punti, girata verso la telecamera; layers: [mezza larghezza, colore, opacità]
    const ribbon = (points, side, len, layers) => {
      for (const [w, rgb, alpha] of layers) {
        const at = (p, k) => p.map((c, j) => c + (side[j] / len) * w * k);
        for (let i = 0; i < points.length - 1; i++) {
          const [p, q] = [points[i], points[i + 1]];
          for (const c of [at(p, -1), at(p, 1), at(q, 1), at(p, -1), at(q, 1), at(q, -1)]) {
            pos.set(c, n * 3);
            col.set([...rgb, alpha], n * 4);
            n += 1;
          }
        }
      }
    };
    // di lato rispetto a chi guarda, tra a e b
    const across = (a, b) => {
      const d = [b.x - a.x, b.y - a.y, b.z - a.z];
      const e = [eye.x - b.x, eye.y - b.y, eye.z - b.z];
      const side = [d[1] * e[2] - d[2] * e[1], d[2] * e[0] - d[0] * e[2], d[0] * e[1] - d[1] * e[0]];
      return { d, side, len: Math.hypot(...side) || 1 };
    };
    const chest = (f) => (f.flying ? 2.6 : f.boss ? 1.7 : 0.95);
    for (const v of this.views) {
      if (!v.s.ray) continue;
      v.mark.visible = false;
      if (v.group.visible && v.s.alive && v.s.isOpen) this.drawRay(v, ribbon, across, chest);
    }
    for (const v of this.views) {
      const { s } = v;
      if (!v.group.visible || !s.alive || !s.isOpen || s.kind !== 'tower') continue;
      for (const [f, heat] of s.heat) {
        if (!f.alive || f.shield > 0 || bolts >= ZAP_MAX || !this.match.inRing(f, s)) continue;
        bolts += 1;
        const hot = Math.min(1, heat / ZAP_HOT);
        color.lerpColors(...this.zapColors[s.team], hot);
        const a = { x: s.x, y: v.crystal.position.y, z: s.z };
        const b = { x: f.x, y: chest(f), z: f.z };
        const { d, side, len } = across(a, b);
        const kick = s.attackTime < 0.18 ? 1.6 : 1; // più grosso quando fa danno
        const wide = (0.07 + hot * 0.08) * kick;
        const tint = [color.r, color.g, color.b];
        const points = [];
        for (let i = 0; i <= ZAP_PARTS; i++) {
          const u = i / ZAP_PARTS;
          const off = i % ZAP_PARTS ? (Math.random() - 0.5) * (0.35 + hot * 0.35) : 0;
          points.push([a.x + d[0] * u + (side[0] / len) * off, a.y + d[1] * u + (side[1] / len) * off + Math.sin(u * Math.PI) * 0.25, a.z + d[2] * u + (side[2] / len) * off]);
        }
        ribbon(points, side, len, [[wide * 3, tint, 0.22], [wide, tint, 0.9], [wide * 0.35, [1, 1, 1], 0.95]]);
        if (Math.random() < dt * (8 + hot * 20)) arena.particles.burst(b.x, b.y, b.z, [[color.r * 1.6, color.g * 1.6, color.b * 1.6], C.white], 3, 3 + hot * 3, 0.35, 0.25);
      }
    }
    const { geometry } = this.bolts;
    geometry.setDrawRange(0, n);
    geometry.attributes.position.needsUpdate = geometry.attributes.color.needsUpdate = n > 0;
  }

  // Il raggio del Palazzo: prima un filo di luce che segue chi sta per essere colpito, sempre più forte; poi il colpo, grosso e dritto.
  drawRay(v, ribbon, across, chest) {
    const { s } = v;
    v.mark.visible = Boolean(s.target);
    const color = this.zapColors[s.team][s.team ? 1 : 0];
    const tint = [color.r, color.g, color.b];
    const a = { x: s.x, y: v.crystal.position.y, z: s.z };
    const line = (b, layers) => {
      const { side, len } = across(a, b);
      ribbon([[a.x, a.y, a.z], [b.x, b.y, b.z]], side, len, layers);
    };
    if (s.beam && s.attackTime < RAY_TIME) {
      const k = 1 - s.attackTime / RAY_TIME;
      line({ x: s.beam.x, y: chest(s.beam.f), z: s.beam.z }, [[0.95 * k, tint, 0.28 * k], [0.42 * k, tint, 0.9], [0.18 * k, [1, 1, 1], 1]]);
    }
    if (s.target) {
      const k = 1 - Math.min(1, s.wait / s.every);
      const wide = 0.045 + k * 0.07 + Math.sin(this.time * 30) * 0.012;
      line({ x: s.target.x, y: chest(s.target), z: s.target.z }, [[wide * 3, tint, 0.16 + k * 0.24], [wide, tint, 0.55 + k * 0.4], [wide * 0.3, [1, 1, 1], k * 0.9]]);
      // il cerchio a terra si stringe: quando è piccolo parte il colpo
      v.mark.position.set(s.target.x, 0.09, s.target.z);
      v.mark.scale.setScalar((s.target.boss ? 1.3 : 0.75) + (1 - k) * 1.1);
      v.mark.material.opacity = 0.45 + k * 0.5;
    }
  }

  // Il raggio è partito: scintille addosso a chi colpisce.
  ray(s, f) {
    const color = this.zapColors[s.team][s.team ? 1 : 0];
    this.arena.particles.burst(f.x, f.flying ? 2.6 : 1, f.z, [[color.r * 1.6, color.g * 1.6, color.b * 1.6], C.white, C.gold], 22, 6, 0.5, 0.35);
  }

  // ------------------------------------------------------------------ cosa succede

  view(s) {
    return this.views[s.index];
  }

  hit(s) {
    this.view(s).shake = 0.16;
  }

  down(s, effects) {
    const v = this.view(s);
    v.body.visible = false;
    v.rubble.visible = true;
    if (v.ring) v.ring.visible = v.disc.visible = false;
    if (v.mark) v.mark.visible = false;
    const big = s.kind === 'core';
    effects.explode(s.x, s.z, 'petard', big ? 4 : 2.4);
    effects.debris(s.x, s.z, STONE, big ? 60 : 30);
    this.arena.particles.burst(s.x, 2, s.z, [C.fire, C.gold, C.white], big ? 90 : 40, big ? 12 : 8, 1, 0.5);
  }

  // open: la barriera che si apre (l'animazione è in update).
  openBarrier(g, effects) {
    for (let x = g.x0 + 0.5; x < g.x1; x += 1.5) effects.spark(x, g.z + 0.5, 'star', 5);
  }

  // Tutto visibile per un fotogramma, per prepararlo prima della partita.
  update(dt, viewer) {
    this.time += dt;
    const smoke = this.arena.particles;
    for (const v of this.views) {
      const { s } = v;
      v.group.visible = this.arena.near(s, 24, 17);
      if (!v.group.visible) continue;
      v.shake = Math.max(0, v.shake - dt);
      v.body.position.x = v.shake > 0 ? Math.sin(this.time * 90) * 0.05 : 0;
      v.bubble.visible = s.alive && !s.isOpen;
      if (!s.alive) {
        if (this.match.over && s.kind === 'core' && Math.random() < dt * 14) smoke.burst(s.x + (Math.random() - 0.5) * 3, 1, s.z + (Math.random() - 0.5) * 2, [C.fire, C.gold], 10, 6, 0.6, 0.4);
        continue;
      }
      if (v.crystal) {
        v.crystal.rotation.y = this.time * 1.6;
        v.crystal.position.y = (s.kind === 'core' ? 4.4 : 3.25) + Math.sin(this.time * 2 + s.x) * 0.08;
        const k = (s.kind === 'core' ? 1.7 : 1) * (s.attackTime < 0.25 ? 1.5 - s.attackTime * 2 : 1) * (s.ray && s.target ? 1.25 - Math.min(1, s.wait / s.every) * 0.25 : 1);
        v.crystal.scale.setScalar(k);
      }
      if (v.gun) {
        if (s.target) {
          let d = Math.atan2(s.target.x - s.x, s.target.z - s.z) - v.gun.rotation.y;
          d = Math.atan2(Math.sin(d), Math.cos(d));
          v.gun.rotation.y += d * Math.min(1, dt * 6);
        }
        v.barrel.position.z = -Math.max(0, 0.3 - s.attackTime) * 1.2;
      }
      if (v.ring) {
        const d = Math.hypot(viewer.x - s.x, viewer.z - s.z);
        const near = viewer.team !== s.team && s.isOpen && d < s.range + 4;
        v.ring.visible = v.disc.visible = near;
        // il cerchio si scalda insieme alla torre
        const hot = Math.min(1, (s.heat.get(viewer) ?? 0) / ZAP_HOT);
        const aimed = hot > 0 || s.target === viewer;
        v.disc.material.opacity = aimed ? 0.16 + hot * 0.2 + Math.sin(this.time * 6) * 0.03 : 0.08;
      }
      // mezza distrutta: fumo
      if (s.hp < s.maxHp * 0.5 && Math.random() < dt * (s.hp < s.maxHp * 0.25 ? 12 : 5)) {
        smoke.puff({ x: s.x + (Math.random() - 0.5) * s.w * 0.5, y: 1.8, z: s.z, vy: 1.6, life: 1, size: 0.5, grow: 0.9, color: C.smoke, drag: 1, alpha: 0.5 });
      }
    }
    this.drawBolts(dt);
    for (const w of this.gates) {
      if (!w.g.open) continue;
      if (w.gone >= 1) continue;
      w.gone = Math.min(1, w.gone + dt * 1.2);
      w.field.material.uniforms.fade.value = 1 - w.gone;
      w.floor.material.opacity = 0.45 * (1 - w.gone);
      if (!w.g.gate) w.posts.position.y = -1.8 * w.gone;
      if (w.gone >= 1) w.field.visible = w.floor.visible = false;
    }
  }
}
