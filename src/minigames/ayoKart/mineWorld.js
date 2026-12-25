// Il mondo 3D del Circuito di Ayolandia Sotterranea: una grande caverna sotto l'isola. Parte da KartWorld
// (world.js), da cui tiene cubi, monete, pannelli turbo, luci del via e la costruzione del terreno, e cambia tutto il
// resto: pavimento di roccia coi burroni e la lava, soffitto con le stalattiti, gallerie coi travi di legno, ponti di
// legno, lanterne, cristalli, funghi luminosi, pepite, capanne dei minatori, cascate di lava. Le rotaie (rails in
// track.js) si disegnano da `strip`: due barre d'acciaio e le traversine lungo il percorso di ogni rotaia e di ogni
// scambio. Le cose ripetute sono "instanced": tutto il legno sono scatole tese tra due punti (`beam`).
import { gridSlot, KartWorld, fbm, mix, smooth } from './world.js';
import { bannerTexture, checkerTexture, dotTexture, grassTexture, rng } from './textures.js';

const SKY = { zenith: '#1b1024', horizon: '#33191c', haze: '#4a2118', ground: '#a8431a' };
const AREA = { size: 620, segments: 190, cx: -12, cz: 14 };
const CEIL_SEGMENTS = 96;
const LAVA = -7; // altezza della lava
const FLOOR = -15; // fondo dei burroni sotto la lava
const GAUGE = 0.52; // mezza distanza tra le due barre di una rotaia
const TUNNEL = { w: 12.6, h: 10.2 }; // mezza larghezza e altezza delle gallerie
const WOOD = ['#8a5c34', '#7a4f2b', '#98683c', '#6b4526'];

export class MineWorld extends KartWorld {
  skyColors() {
    return SKY;
  }

  // ------------------------------------------------------------------ aria, luci e riflessi

  buildSky() {
    const THREE = this.THREE;
    this.scene.fog.near = 45;
    this.scene.fog.far = 330;
    this.scene.fog.color.set(SKY.horizon);
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(900, 16, 10), new THREE.MeshBasicMaterial({ color: SKY.horizon, side: THREE.BackSide, fog: false, depthWrite: false }));
    this.sky.renderOrder = -10;
    this.scene.add(this.sky);
    // luci vere: poche. Gli aloni di lanterne e cristalli sono punti luminosi (buildGlows)
    this.glows = [];
    this.beams = [];
  }

  buildLights() {
    const THREE = this.THREE;
    super.buildLights();
    this.hemi.color.set('#b6a6ff');
    this.hemi.groundColor.set('#ff7d3c');
    this.hemi.intensity = 1.15;
    this.sun.color.set('#ffdcb0');
    this.sun.intensity = 1.55;
    // la lanterna del carrello del giocatore
    this.lamp = new THREE.PointLight('#ffb765', 60, 34, 1.7);
    this.scene.add(this.lamp);
  }

  // Riflessi: buio con qualche lanterna e la lava sotto.
  buildEnvironment() {
    const THREE = this.THREE;
    const env = new THREE.Scene();
    const add = (geo, color, x, y, z) => {
      const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide }));
      m.position.set(x, y, z);
      env.add(m);
    };
    add(new THREE.SphereGeometry(50, 16, 10), '#4a3a56', 0, 0, 0);
    add(new THREE.SphereGeometry(48, 16, 6, 0, Math.PI * 2, Math.PI * 0.62, Math.PI * 0.38), '#c2501c', 0, 0, 0);
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2;
      add(new THREE.SphereGeometry(4 + (i % 3) * 1.6, 10, 8), i % 3 === 1 ? '#7fe6ff' : '#ffe2a6', Math.cos(a) * 34, 14 + (i % 3) * 8, Math.sin(a) * 34);
    }
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envTarget = pmrem.fromScene(env, 0.03);
    this.scene.environment = this.envTarget.texture;
    pmrem.dispose();
    env.traverse((o) => {
      o.geometry?.dispose();
      o.material?.dispose();
    });
  }

  // ------------------------------------------------------------------ pavimento, soffitto e lava

  terrainArea() {
    return AREA;
  }

  isVoid(s) {
    return s.gap || this.track.def.bridges.includes(s.seg);
  }

  voidHeight() {
    return FLOOR;
  }

  voidReach() {
    return [15, 42];
  }

  // Pavimento mosso, laghi di lava, colonne di roccia che salgono fino al soffitto e la parete tutta intorno.
  naturalHeight(x, z) {
    let h = 1 + fbm(x * 0.022 + 5, z * 0.022 - 3, 3) * 11;
    h = mix(h, FLOOR, smooth(0.44, 0.35, fbm(x * 0.012 + 40, z * 0.012 + 11, 2)));
    h += smooth(0.6, 0.74, fbm(x * 0.019 + 9, z * 0.019 + 4, 3)) * 62;
    const e = Math.hypot((x - AREA.cx) / 236, (z - AREA.cz) / 172);
    return h + smooth(0.9, 1.16, e) * 75;
  }

  terrainColor(c, { x, z, h, ny, d }) {
    const K = this.rock ?? (this.rock = Object.fromEntries(Object.entries({
      a: '#6d5868', b: '#8a6a58', steep: '#4d3d50', gravel: '#8d7159', hot: '#ff6a1c', dark: '#35232c',
    }).map(([k, v]) => [k, new this.THREE.Color(v)])));
    c.copy(K.a).lerp(K.b, smooth(0.35, 0.7, fbm(x * 0.045, z * 0.045, 3)));
    c.lerp(K.steep, smooth(0.86, 0.55, ny));
    if (d < 1e8) c.lerp(K.gravel, smooth(this.track.wallAt + 8, this.track.wallAt, d) * 0.7);
    c.lerp(K.dark, smooth(1, -4, h) * 0.6);
    c.lerp(K.hot, smooth(-3.5, LAVA - 0.5, h));
    return true;
  }

  buildTerrain() {
    super.buildTerrain();
    this.buildCeiling();
  }

  // Soffitto: alto sopra i ponti, più basso altrove; la parete del pavimento lo raggiunge tutto intorno.
  buildCeiling() {
    const THREE = this.THREE;
    const T = this.track;
    const n = CEIL_SEGMENTS + 1;
    const step = AREA.size / CEIL_SEGMENTS;
    const x0 = AREA.cx - AREA.size / 2;
    const z0 = AREA.cz - AREA.size / 2;
    const H = new Float32Array(n * n);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) H[j * n + i] = 25 + fbm((x0 + i * step) * 0.03, (z0 + j * step) * 0.03, 3) * 14;
    // sopra la pista ci deve sempre essere spazio
    for (const s of T.samples) {
      if (s.i % 3) continue;
      const gx = Math.round((s.pos.x - x0) / step);
      const gz = Math.round((s.pos.z - z0) / step);
      for (let j = gz - 6; j <= gz + 6; j++) {
        for (let i = gx - 6; i <= gx + 6; i++) {
          if (i < 0 || j < 0 || i >= n || j >= n) continue;
          const d = Math.hypot(x0 + i * step - s.pos.x, z0 + j * step - s.pos.z);
          H[j * n + i] = Math.max(H[j * n + i], s.pos.y + 19 - Math.max(0, d - 16) * 0.6);
        }
      }
    }
    this.ceil = { H, n, step, x0, z0 };
    const pos = [];
    const uv = [];
    const col = [];
    const index = [];
    const a = new THREE.Color('#4b3b52');
    const b = new THREE.Color('#6c5262');
    const c = new THREE.Color();
    for (let j = 0; j < n; j++) {
      for (let i = 0; i < n; i++) {
        const x = x0 + i * step;
        const z = z0 + j * step;
        pos.push(x, H[j * n + i], z);
        uv.push(x / 9, z / 9);
        c.copy(a).lerp(b, fbm(x * 0.05, z * 0.05 + 7, 3));
        col.push(c.r, c.g, c.b);
        if (i < CEIL_SEGMENTS && j < CEIL_SEGMENTS) {
          const k = j * n + i;
          index.push(k, k + 1, k + n, k + 1, k + n + 1, k + n); // guarda in giù
        }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(index);
    g.computeVertexNormals();
    this.scene.add(new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, map: grassTexture(), roughness: 1, flatShading: true })));
  }

  ceilingAt(x, z) {
    const { H, n, step, x0, z0 } = this.ceil;
    const i = Math.max(0, Math.min(n - 1, Math.round((x - x0) / step)));
    const j = Math.max(0, Math.min(n - 1, Math.round((z - z0) / step)));
    return H[j * n + i];
  }

  buildWater() {
    const THREE = this.THREE;
    this.waterLevel = LAVA;
    this.lavaTex = lavaTexture(THREE);
    const map = this.lavaTex;
    map.repeat.set(AREA.size / 26, AREA.size / 26);
    const lava = new THREE.Mesh(new THREE.PlaneGeometry(AREA.size, AREA.size), new THREE.MeshBasicMaterial({ map, toneMapped: false }));
    lava.rotation.x = -Math.PI / 2;
    lava.position.set(AREA.cx, LAVA, AREA.cz);
    this.scene.add(lava);
  }

  // ------------------------------------------------------------------ rotaie

  // Massicciata di ghiaia, rotaie, scambi, ponti e gallerie.
  buildRoad() {
    const THREE = this.THREE;
    const T = this.track;
    const w = T.wallAt;
    const gravel = grassTexture();
    const bed = new THREE.Mesh(
      this.ribbon((s) => this.at(s, -w, -0.32), (s) => this.at(s, w, -0.32), { vScale: 7, skip: (s) => this.isVoid(s), uv: (v) => [0, v, 3, v] }),
      new THREE.MeshStandardMaterial({ map: gravel, color: '#8a6c55', roughness: 1 }),
    );
    bed.receiveShadow = true;
    this.scene.add(bed);
    const steel = { pos: [], index: [] };
    const gold = { pos: [], index: [] };
    this.sleepers = [];
    for (const R of T.rails) {
      const path = (idx) => ({ lat: T.railLat(R.id, idx), up: T.railUp(R.id, idx) });
      // tratti continui della rotaia
      let from = -1;
      const start = R.on.findIndex((v, i) => v && !R.on[(i - 1 + T.n) % T.n]);
      if (start < 0) {
        this.strip(steel, path, 0, T.n);
        continue;
      }
      for (let k = 0; k <= T.n; k++) {
        const on = k < T.n && R.on[(start + k) % T.n];
        if (on && from < 0) from = start + k;
        if (!on && from >= 0) {
          this.strip(R.gold ? gold : steel, path, from, start + k - 1 - from);
          from = -1;
        }
      }
    }
    for (const sw of T.switches) {
      const g = T.rails[sw.from].gold || T.rails[sw.to].gold;
      this.strip(g ? gold : steel, (idx) => T.switchAt(sw, Math.max(0, Math.min(1, (idx - sw.start) / sw.len))), sw.start, Math.floor(sw.len), 0.012);
    }
    const mesh = ({ pos, index }, mat) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setIndex(index);
      g.computeVertexNormals();
      const m = new THREE.Mesh(g, mat);
      m.receiveShadow = true;
      this.scene.add(m);
    };
    mesh(steel, new THREE.MeshStandardMaterial({ color: '#dfe5f2', metalness: 0.85, roughness: 0.25, side: THREE.DoubleSide }));
    mesh(gold, new THREE.MeshStandardMaterial({ color: '#ffc93a', metalness: 0.9, roughness: 0.22, emissive: '#8a5200', emissiveIntensity: 0.6, side: THREE.DoubleSide }));
    const colors = this.sleepers.map((_, i) => new THREE.Color(WOOD[(i * 7) % WOOD.length]));
    this.instance(new THREE.BoxGeometry(1.75, 0.12, 0.3), new THREE.MeshStandardMaterial({ roughness: 0.95 }), this.sleepers, { colors, shadow: false });
    this.buildBridges();
    this.buildTunnels();
    this.buildSigns();
  }

  // Un pezzo di rotaia lungo `path` (campione → { lat, up }), da `from` per `len` campioni: due barre (sopra e
  // fianchi) e le traversine.
  strip(out, path, from, len, lift = 0) {
    const THREE = this.THREE;
    const T = this.track;
    const P = (idx) => {
      const p = path(idx);
      return T.pointAt(idx, p.lat, p.up + lift);
    };
    const half = 0.055;
    for (const side of [-1, 1]) {
      let base = -1;
      for (let k = 0; k <= len; k++) {
        const idx = from + k;
        const p = P(idx);
        const q = P(idx + 0.5);
        const o = P(idx - 0.5);
        const dx = q.x - o.x;
        const dz = q.z - o.z;
        const d = Math.hypot(dx, dz) || 1;
        const nx = -dz / d;
        const nz = dx / d;
        const v = out.pos.length / 3;
        for (const [off, y] of [[-half, -0.13], [-half, 0], [half, 0], [half, -0.13]]) out.pos.push(p.x + nx * (side * GAUGE + off), p.y + y, p.z + nz * (side * GAUGE + off));
        if (base >= 0) for (let f = 0; f < 3; f++) out.index.push(base + f, base + f + 1, v + f, base + f + 1, v + f + 1, v + f);
        base = v;
      }
    }
    for (let k = 0; k < len; k += 1.25) {
      const p = P(from + k);
      const q = P(from + k + 0.6);
      const flat = Math.hypot(q.x - p.x, q.z - p.z) || 1;
      this.sleepers.push(new THREE.Matrix4().compose(
        new THREE.Vector3(p.x, p.y - 0.19 - lift, p.z),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.atan((q.y - p.y) / flat), Math.atan2(q.x - p.x, q.z - p.z), 0, 'YXZ')),
        new THREE.Vector3(1, 1, 1),
      ));
    }
  }

  // Trave di legno da `a` a `b`, spessa `w` (si disegnano tutte insieme in buildWood).
  beam(a, b, w = 0.35, color = null) {
    this.beams.push({ a: a.clone(), b: b.clone(), w, color });
  }

  buildWood() {
    const THREE = this.THREE;
    const up = new THREE.Vector3(0, 1, 0);
    const mats = this.beams.map(({ a, b, w }) => {
      const d = new THREE.Vector3().subVectors(b, a);
      const len = d.length();
      return new THREE.Matrix4().compose(a.clone().add(b).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(up, d.normalize()), new THREE.Vector3(w, len, w));
    });
    const colors = this.beams.map((o, i) => new THREE.Color(o.color ?? WOOD[(i * 5) % WOOD.length]));
    this.instance(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ roughness: 0.92 }), mats, { colors });
  }

  // Da che a che spostamento di lato arrivano le rotaie a un campione.
  extent(idx) {
    let a = 0;
    let b = 0;
    for (const R of this.track.rails) {
      if (!this.track.railOn(R.id, idx) && R.gold) continue;
      a = Math.min(a, this.track.railLat(R.id, idx) - 1.4);
      b = Math.max(b, this.track.railLat(R.id, idx) + 1.4);
    }
    return [a, b];
  }

  // C'è un altro tratto di pista sotto questo punto? (i piloni non ci vanno in mezzo)
  overTrack(x, z, y) {
    return this.track.samples.some((s) => s.pos.y < y - 6 && (s.pos.x - x) ** 2 + (s.pos.z - z) ** 2 < 13 * 13);
  }

  // Ponti di legno: travi di traverso ogni 5 m, longheroni sotto le rotaie, piloni con le croci fino in fondo.
  buildBridges() {
    const T = this.track;
    const STEP = 5;
    const onBridge = (i) => {
      const s = T.sample(i);
      return this.isVoid(s) && !s.gap;
    };
    for (let i = 0; i < T.n; i += STEP) {
      const s = T.sample(i);
      const gold = T.rails.find((R) => R.gold && T.railOn(R.id, i));
      // rotaia d'oro rialzata: cavalletti fino alla massicciata (o alla trave del ponte)
      if (gold && T.railUp(gold.id, i) > 0.4) {
        const lat = T.railLat(gold.id, i);
        const h = T.railUp(gold.id, i) - 0.3;
        for (const k of [-1, 1]) this.beam(this.at(s, lat + k * 1.05, -0.4), this.at(s, lat + k * 0.6, h), 0.22);
        this.beam(this.at(s, lat - 1.0, h - 0.05), this.at(s, lat + 1.0, h - 0.05), 0.2);
      }
      for (const R of T.rails) {
        if (R.gold || T.railUp(R.id, i) < 0.5 || !T.railOn(R.id, i)) continue;
        const lat = T.railLat(R.id, i);
        for (const k of [-1, 1]) this.beam(this.at(s, lat + k * 0.9, -0.4), this.at(s, lat + k * 0.6, T.railUp(R.id, i) - 0.3), 0.2);
      }
      if (!onBridge(i)) continue;
      const [a, b] = this.extent(i);
      this.beam(this.at(s, a, -0.5), this.at(s, b, -0.5), 0.42);
      if (onBridge(i + STEP)) {
        const e = T.sample(i + STEP);
        for (const lat of [-5.6, -1.9, 1.9, 5.6]) this.beam(this.at(s, lat, -0.82), this.at(e, lat, -0.82), 0.3);
        // corrimano di corda e paletti
        const [a2, b2] = this.extent(i + STEP);
        for (const [l0, l1] of [[a, a2], [b, b2]]) {
          this.beam(this.at(s, l0, -0.5), this.at(s, l0, 0.9), 0.14);
          this.beam(this.at(s, l0, 0.85), this.at(e, l1, 0.85), 0.07, '#d8b98a');
        }
      }
      if (i % (STEP * 2)) continue;
      const feet = [a + 0.8, b - 0.8].map((lat) => {
        const top = this.at(s, lat, -0.6);
        const foot = this.at(s, lat * 1.25, 0);
        if (this.overTrack(foot.x, foot.z, s.pos.y)) return null;
        foot.y = Math.max(LAVA - 1, this.groundHeight(foot.x, foot.z) - 0.5);
        this.beam(top, foot, 0.5);
        return [top, foot];
      });
      if (feet[0] && feet[1]) {
        const at = ([t, f], u) => t.clone().lerp(f, u);
        this.beam(at(feet[0], 0.35), at(feet[1], 0.35), 0.28);
        this.beam(at(feet[0], 0.05), at(feet[1], 0.35), 0.2);
        this.beam(at(feet[1], 0.35), at(feet[0], 0.75), 0.2);
      }
    }
  }

  // Gallerie: volta di roccia bitorzoluta attorno alle rotaie, coi telai di legno e le lanterne.
  buildTunnels() {
    const THREE = this.THREE;
    const T = this.track;
    const mat = new THREE.MeshStandardMaterial({ map: grassTexture(), vertexColors: true, roughness: 1, side: THREE.DoubleSide, flatShading: true });
    const c1 = new THREE.Color('#5a4656');
    const c2 = new THREE.Color('#86665a');
    const c = new THREE.Color();
    this.inTunnel = (idx) => this.tunnelRanges.some(([a, b]) => idx >= a && idx <= b);
    this.tunnelRanges = T.def.tunnels.map(([a, b]) => [T.indexOf(a), T.indexOf(b)]);
    const ARC = 14;
    for (const [from, to] of this.tunnelRanges) {
      const pos = [];
      const col = [];
      const uv = [];
      const index = [];
      const rows = Math.ceil((to - from) / 2.5);
      for (let j = 0; j <= rows; j++) {
        const s = T.sample(Math.round(from + ((to - from) * j) / rows));
        for (let i = 0; i <= ARC; i++) {
          const a = (i / ARC) * Math.PI;
          const k = 1 + fbm(j * 0.35 + from, i * 0.7, 3) * 0.28;
          const p = this.at(s, -Math.cos(a) * TUNNEL.w * k, Math.sin(a) * TUNNEL.h * k - 1);
          pos.push(p.x, p.y, p.z);
          uv.push(i * 0.4, j * 0.3);
          c.copy(c1).lerp(c2, fbm(i * 0.6 + from, j * 0.25, 2));
          col.push(c.r, c.g, c.b);
          if (i < ARC && j < rows) {
            const v = j * (ARC + 1) + i;
            index.push(v, v + 1, v + ARC + 1, v + 1, v + ARC + 2, v + ARC + 1);
          }
        }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      g.setIndex(index);
      g.computeVertexNormals();
      this.scene.add(new THREE.Mesh(g, mat));
      const frames = Math.round((to - from) / 11);
      for (let k = 0; k <= frames; k++) {
        const i = Math.round(from + ((to - from) * k) / frames);
        this.frame(i, k === 0 || k === frames ? 0.8 : 0.5);
      }
    }
  }

  // Telaio di legno attorno alle rotaie (due pali, un architrave, due saette) con le lanterne appese.
  frame(i, w) {
    const s = this.track.sample(i);
    const x = 11.4;
    const h = 7.6;
    for (const k of [-1, 1]) {
      this.beam(this.at(s, k * x, -0.6), this.at(s, k * (x - 0.6), h), w);
      this.beam(this.at(s, k * (x - 0.4), h - 2.4), this.at(s, k * (x - 3.2), h), w * 0.6);
      this.lantern(this.at(s, k * 6.6, h - 1.1));
    }
    this.beam(this.at(s, -x, h), this.at(s, x, h), w);
  }

  lantern(p, color = '#ffb347') {
    (this.lanterns ??= []).push(p);
    this.glows.push({ p, color, size: 5 });
  }

  // Cartelli sopra le rotaie: freccia prima degli scambi, croce rossa prima dei tratti crollati.
  buildSigns() {
    const THREE = this.THREE;
    const T = this.track;
    const geo = new THREE.PlaneGeometry(1.9, 1.3);
    const make = (kind, dir) => new THREE.MeshBasicMaterial({ map: signTexture(THREE, kind, dir), toneMapped: false, side: THREE.DoubleSide });
    const mats = { left: make('arrow', -1), right: make('arrow', 1), goldLeft: make('gold', -1), goldRight: make('gold', 1), stop: make('stop', 1) };
    const place = (idx, rail, mat, glow) => {
      const s = T.sample(Math.round(idx));
      const lat = T.railLat(rail, idx);
      const up = T.railUp(rail, idx);
      const m = new THREE.Mesh(geo, mat);
      m.position.copy(this.at(s, lat, up + 4.5));
      m.rotation.y = s.heading + Math.PI;
      this.scene.add(m);
      for (const k of [-1, 1]) this.beam(this.at(s, lat + k * 1.35, up - 0.3), this.at(s, lat + k * 1.05, up + 5.2), 0.16);
      this.beam(this.at(s, lat - 1.25, up + 5.25), this.at(s, lat + 1.25, up + 5.25), 0.16);
      this.glows.push({ p: m.position, color: glow, size: 4 });
    };
    for (const sw of T.switches) {
      if (sw.auto) continue;
      const g = T.rails[sw.to].gold;
      place(sw.start - 13 / T.spacing, sw.from, mats[(g ? 'gold' : '') + (sw.dir < 0 ? (g ? 'Left' : 'left') : g ? 'Right' : 'right')], g ? '#ffc93a' : '#7fe6ff');
    }
    for (const R of T.rails) for (const [a] of R.broken) for (const d of [30, 3]) place(a - d / T.spacing, R.id, mats.stop, '#ff4030');
  }

  // ------------------------------------------------------------------ traguardo

  buildStart() {
    const THREE = this.THREE;
    const T = this.track;
    const s = T.sample(0);
    const hw = T.halfWidth;
    const checker = checkerTexture(8);
    checker.repeat.set(hw, 1);
    const line = new THREE.Mesh(new THREE.PlaneGeometry(hw * 2, 2), new THREE.MeshStandardMaterial({ map: checker, roughness: 0.7 }));
    line.rotation.order = 'YXZ';
    line.rotation.set(-Math.PI / 2, s.heading, 0);
    line.position.copy(this.at(s, 0, -0.06));
    this.scene.add(line);
    const slotGeo = new THREE.PlaneGeometry(1.5, 0.22);
    const slotMat = new THREE.MeshBasicMaterial({ color: '#ffe9b0' });
    for (let k = 0; k < 12; k++) {
      const p = gridSlot(T, k);
      const m = new THREE.Mesh(slotGeo, slotMat);
      m.rotation.order = 'YXZ';
      m.rotation.set(-Math.PI / 2, T.sample(Math.round(p.idx)).heading, 0);
      m.position.copy(T.pointAt(p.idx + 1.4, p.lateral, -0.04));
      this.scene.add(m);
    }
    // portale di tronchi con lo striscione e le luci del via
    const x = T.wallAt + 0.6;
    for (const k of [-1, 1]) {
      for (const d of [-0.5, 0.5]) this.beam(this.at(s, k * x, -0.8).addScaledVector(s.tangent, d), this.at(s, k * x, 10).addScaledVector(s.tangent, d), 0.7);
      this.beam(this.at(s, k * x, 6.2), this.at(s, k * (x - 3.4), 9.4), 0.4);
      this.lantern(this.at(s, k * (x - 1.4), 5.4));
    }
    for (const y of [6.7, 9.6]) this.beam(this.at(s, -x - 0.8, y), this.at(s, x + 0.8, y), 0.55);
    const gate = new THREE.Group();
    const map = bannerTexture('AYOLANDIA SOTTERRANEA', '#c9762a', '#7a3a14');
    const wood = new THREE.MeshStandardMaterial({ color: '#5a3a20', roughness: 0.9 });
    const face = new THREE.MeshStandardMaterial({ map, emissiveMap: map, emissive: '#ffffff', emissiveIntensity: 0.45, roughness: 0.7 });
    const board = new THREE.Mesh(new THREE.BoxGeometry(19, 2.3, 0.4), [wood, wood, wood, wood, face, face]);
    board.position.y = 8.15;
    gate.add(board);
    this.startLights = [];
    for (let i = 0; i < 3; i++) {
      const m = new THREE.Mesh(new THREE.SphereGeometry(0.32, 16, 12), new THREE.MeshStandardMaterial({ color: '#331114', emissive: '#000000', roughness: 0.3 }));
      m.position.set((i - 1) * 1.0, 6.15, -0.35);
      gate.add(m);
      this.startLights.push(m);
    }
    gate.position.copy(this.at(s, 0, 0));
    gate.rotation.y = s.heading;
    this.scene.add(gate);
  }

  // ------------------------------------------------------------------ paesaggio

  buildScenery() {
    this.buildGrandstand({ side: -1, up: -0.4 });
    this.buildStones();
    this.buildCrystals();
    this.buildMushrooms();
    this.buildGold();
    this.buildCamp();
    this.buildLavaFalls();
    this.buildPosts();
    this.buildWood();
    this.buildLanterns();
    this.buildGlows();
  }

  // Punti a caso sul pavimento, vicino alla pista ma non sopra (né nella lava, né nelle gallerie).
  spots(count, { near = 60, clear = 3, min = LAVA + 1.5, seed = 1, max = 30 } = {}) {
    const r = rng(seed);
    const T = this.track;
    const out = [];
    for (let k = 0; k < count * 14 && out.length < count; k++) {
      const s = T.sample(Math.floor(r() * T.n));
      const lat = (r() < 0.5 ? -1 : 1) * (T.wallAt + clear + r() * (near - T.wallAt - clear));
      const x = s.pos.x + s.right.x * lat;
      const z = s.pos.z + s.right.z * lat;
      const hit = T.nearest(x, z, T.wallAt + clear + 2);
      if (hit && hit.dist < T.wallAt + clear) continue;
      if (Math.abs(x - AREA.cx) > 280 || Math.abs(z - AREA.cz) > 280) continue;
      const y = this.groundHeight(x, z);
      if (y < min || y > max) continue;
      out.push({ x, y, z, r: r() });
    }
    return out;
  }

  // Massi, stalagmiti e stalattiti.
  buildStones() {
    const THREE = this.THREE;
    const r = rng(77);
    const rock = new THREE.MeshStandardMaterial({ roughness: 1, flatShading: true });
    const tint = (n) => Array.from({ length: n }, () => new THREE.Color().setHSL(0.93 + r() * 0.12, 0.13, 0.26 + r() * 0.14));
    const cone = new THREE.ConeGeometry(1, 1, 7, 3);
    const p = cone.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const k = 1 + (fbm(p.getX(i) * 2 + 4, p.getY(i) * 5 + p.getZ(i), 2) - 0.5) * 0.6;
      p.setX(i, p.getX(i) * k);
      p.setZ(i, p.getZ(i) * k);
    }
    cone.translate(0, 0.5, 0);
    cone.computeVertexNormals();
    const up = this.spots(150, { seed: 5, near: 70 }).map((s) => this.matrix(s.x, s.y - 0.5, s.z, s.r * 6, 0.8 + s.r * 2, 3 + s.r * 9));
    this.instance(cone, rock, up, { colors: tint(up.length) });
    const T = this.track;
    const down = [];
    for (let k = 0; k < 420; k++) {
      const s = T.sample(Math.floor(r() * T.n));
      const lat = (r() - 0.5) * 100;
      const x = s.pos.x + s.right.x * lat;
      const z = s.pos.z + s.right.z * lat;
      const y = this.ceilingAt(x, z);
      const near = T.nearest(x, z, 18);
      const len = 3 + r() * (near ? 4 : 12);
      down.push(new THREE.Matrix4().compose(new THREE.Vector3(x, y + 1.5, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI, r() * 6, 0)), new THREE.Vector3(0.7 + r() * 1.6, len + 1.5, 0.7 + r() * 1.6)));
    }
    this.instance(cone, rock, down, { colors: tint(down.length), shadow: false });
    const boulders = this.spots(130, { seed: 9, near: 45, clear: 1.5 }).map((s) => this.matrix(s.x, s.y + 0.1, s.z, s.r * 6, 0.6 + s.r * 1.8, 0.5 + s.r * 1.2));
    this.instance(new THREE.DodecahedronGeometry(1, 0), rock, boulders, { colors: tint(boulders.length) });
  }

  // Ciuffi di cristalli che si illuminano da soli, di tre colori.
  buildCrystals() {
    const THREE = this.THREE;
    const parts = [[0, 0, 0, 1], [0.35, 0.5, 0.35, 0.7], [-0.4, 0.2, -0.4, 0.75], [0.1, -0.55, 0.45, 0.55], [-0.3, -0.4, 0.2, 0.6]].map(([x, z, tilt, k]) => {
      const geo = new THREE.CylinderGeometry(0.24 * k, 0.3 * k, 2.2 * k, 6);
      const tip = new THREE.ConeGeometry(0.24 * k, 0.55 * k, 6);
      const m = new THREE.Matrix4().compose(new THREE.Vector3(x, 0, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(z * 0.8, 0, -x * 0.9)), new THREE.Vector3(1, 1, 1));
      void tilt;
      return [
        { geo, color: '#ffffff', matrix: m.clone().multiply(new THREE.Matrix4().makeTranslation(0, 1.0 * k, 0)) },
        { geo: tip, color: '#ffffff', matrix: m.clone().multiply(new THREE.Matrix4().makeTranslation(0, 2.37 * k, 0)) },
      ];
    }).flat();
    const geo = this.merge(parts);
    const all = this.spots(110, { seed: 21, near: 42, clear: 1.2 });
    ['#3fd8ff', '#ff5ad0', '#6dff8e'].forEach((color, k) => {
      const list = all.filter((_, i) => i % 3 === k);
      const mats = list.map((s) => this.matrix(s.x, s.y - 0.2, s.z, s.r * 6, 0.9 + s.r * 1.7));
      this.instance(geo, new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.75, roughness: 0.12, metalness: 0.1, flatShading: true }), mats, { shadow: false });
      for (const s of list) this.glows.push({ p: new THREE.Vector3(s.x, s.y + 1.8, s.z), color, size: 7 });
    });
  }

  buildMushrooms() {
    const THREE = this.THREE;
    const stem = new THREE.CylinderGeometry(0.16, 0.26, 1.6, 8);
    stem.translate(0, 0.8, 0);
    const cap = new THREE.SphereGeometry(0.95, 14, 7, 0, Math.PI * 2, 0, Math.PI / 2);
    cap.scale(1, 0.7, 1);
    cap.translate(0, 1.45, 0);
    const list = this.spots(70, { seed: 33, near: 34, clear: 0.6 });
    const mats = list.map((s) => this.matrix(s.x, s.y - 0.1, s.z, s.r * 6, 0.6 + s.r * 1.6));
    this.instance(stem, new THREE.MeshStandardMaterial({ color: '#f2e2c8', roughness: 0.8 }), mats, { shadow: false });
    this.instance(cap, new THREE.MeshStandardMaterial({ color: '#36d6c0', emissive: '#19b39e', emissiveIntensity: 0.8, roughness: 0.5, side: THREE.DoubleSide }), mats, { shadow: false });
  }

  // Pepite sparse lungo la massicciata e carrelli parcheggiati pieni d'oro.
  buildGold() {
    const THREE = this.THREE;
    const gold = new THREE.MeshStandardMaterial({ color: '#ffc428', metalness: 1, roughness: 0.28, emissive: '#7a4a00', emissiveIntensity: 0.5, flatShading: true });
    const mats = this.spots(150, { seed: 41, near: 24, clear: 0.4 }).map((s) => this.matrix(s.x, s.y + 0.1, s.z, s.r * 6, 0.18 + s.r * 0.4));
    const T = this.track;
    const r = rng(8);
    const cart = this.merge([
      { geo: new THREE.BoxGeometry(1.5, 0.9, 2.2), color: '#6b4a30', matrix: new THREE.Matrix4().makeTranslation(0, 1.0, 0) },
      { geo: new THREE.BoxGeometry(1.62, 0.12, 2.32), color: '#2c2d36', matrix: new THREE.Matrix4().makeTranslation(0, 1.44, 0) },
      { geo: new THREE.BoxGeometry(1.1, 0.14, 2.3), color: '#2c2d36', matrix: new THREE.Matrix4().makeTranslation(0, 0.5, 0) },
      ...[-0.7, 0.7].flatMap((z) => [-0.6, 0.6].map((x) => ({ geo: new THREE.CylinderGeometry(0.28, 0.28, 0.14, 12), color: '#4a4c58', matrix: new THREE.Matrix4().makeRotationZ(Math.PI / 2).setPosition(x, 0.28, z) }))),
    ]);
    const carts = [];
    for (let i = 30; i < T.n; i += 62) {
      const s = T.sample(i);
      if (this.isVoid(s) || this.inTunnel(i)) continue;
      const p = this.at(s, (r() < 0.5 ? -1 : 1) * (T.wallAt + 2.6), 0);
      const near = T.nearest(p.x, p.z, 14);
      if (near && near.dist < T.wallAt + 1.6) continue;
      p.y = this.groundHeight(p.x, p.z);
      carts.push(this.matrix(p.x, p.y, p.z, s.heading + (r() - 0.5) * 0.8, 1));
      for (let k = 0; k < 9; k++) mats.push(this.matrix(p.x + (r() - 0.5) * 0.9, p.y + 1.5 + r() * 0.3, p.z + (r() - 0.5) * 0.9, r() * 6, 0.25 + r() * 0.16));
    }
    this.instance(cart, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 }), carts);
    this.instance(new THREE.IcosahedronGeometry(1, 0), gold, mats, { shadow: false });
  }

  // Accampamento dei minatori vicino al via: capanne con le finestre accese, casse, barili e la grande ruota.
  buildCamp() {
    const THREE = this.THREE;
    const T = this.track;
    const r = rng(64);
    const parts = [];
    const windows = [];
    const add = (geo, color, m, base) => parts.push({ geo, color, matrix: base.clone().multiply(m) });
    const move = (x, y, z) => new THREE.Matrix4().makeTranslation(x, y, z);
    for (let i = 20; i < T.n; i += 23) {
      const s = T.sample(i);
      if (this.isVoid(s) || this.inTunnel(i) || !(s.seg <= 1 || s.seg >= 15 || s.seg === 5 || s.seg === 13)) continue;
      const side = r() < 0.5 ? -1 : 1;
      const w = 4 + r() * 2.5;
      const p = this.at(s, side * (T.wallAt + 7 + r() * 5), 0);
      const near = T.nearest(p.x, p.z, 24);
      if (near && near.dist < T.wallAt + 4.5) continue;
      p.y = this.groundHeight(p.x, p.z) - 0.4;
      if (p.y < LAVA + 3 || p.y > s.pos.y + 7) continue;
      const base = new THREE.Matrix4().makeRotationY(s.heading).setPosition(p);
      const h = 3 + r();
      add(new THREE.BoxGeometry(w, h, w), WOOD[i % 4], move(0, h / 2, 0), base);
      for (const k of [-1, 1]) add(new THREE.BoxGeometry(w * 0.66, 0.2, w + 0.9), '#a5452f', move(k * w * 0.27, h + w * 0.17, 0).multiply(new THREE.Matrix4().makeRotationZ(-k * 0.6)), base);
      add(new THREE.BoxGeometry(0.1, 1.9, 1.1), '#3a2414', move(-side * (w / 2 + 0.03), 0.95, -w * 0.2), base);
      windows.push(base.clone().multiply(move(-side * (w / 2 + 0.06), h * 0.6, w * 0.22)));
      this.glows.push({ p: new THREE.Vector3().setFromMatrixPosition(windows[windows.length - 1]), color: '#ffb347', size: 5 });
      for (let k = 0; k < 3; k++) {
        const box = 0.8 + r() * 0.5;
        if (k < 2) add(new THREE.BoxGeometry(box, box, box), '#b98a52', move(-side * (w / 2 + 1.2 + k * 0.3), box / 2 + 0.3, w * 0.5 + k * 1.2), base);
        else add(new THREE.CylinderGeometry(0.5, 0.5, 1.3, 12), '#a83a2c', move(-side * (w / 2 + 1), 0.95, -w * 0.6), base);
      }
    }
    if (parts.length) {
      const m = new THREE.Mesh(this.merge(parts), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }));
      m.castShadow = true;
      m.receiveShadow = true;
      this.scene.add(m);
      this.instance(new THREE.BoxGeometry(0.1, 0.9, 1.1), new THREE.MeshBasicMaterial({ color: '#ffd883', toneMapped: false }), windows, { shadow: false });
    }
    // la ruota dell'argano, che gira
    const s = T.sample(T.indexOf(0.55));
    const wheel = [];
    wheel.push({ geo: new THREE.TorusGeometry(5, 0.35, 8, 36), color: '#6b4526' }, { geo: new THREE.TorusGeometry(4.1, 0.16, 6, 32), color: '#3a3c48' });
    for (let k = 0; k < 8; k++) wheel.push({ geo: new THREE.BoxGeometry(0.3, 10, 0.3), color: WOOD[k % 4], matrix: new THREE.Matrix4().makeRotationZ((k / 8) * Math.PI) });
    this.wheel = new THREE.Mesh(this.merge(wheel), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }));
    this.wheel.castShadow = true;
    const at = this.at(s, T.wallAt + 9, 0);
    const y = this.groundHeight(at.x, at.z);
    this.wheel.position.set(at.x, y + 6.4, at.z);
    this.wheel.rotation.y = s.heading + Math.PI / 2;
    this.scene.add(this.wheel);
    for (const d of [-1.1, 1.1]) for (const k of [-1, 1]) {
      this.beam(at.clone().setY(y - 0.5).addScaledVector(s.tangent, k * 4).addScaledVector(s.right, d), at.clone().setY(y + 6.6).addScaledVector(s.right, d), 0.45);
    }
  }

  // Cascate di lava che scendono dal soffitto nei burroni.
  buildLavaFalls() {
    const THREE = this.THREE;
    const T = this.track;
    this.fallTex = lavaTexture(THREE);
    this.fallTex.repeat.set(1, 3);
    const mat = new THREE.MeshBasicMaterial({ map: this.fallTex, side: THREE.DoubleSide, toneMapped: false });
    for (const [p, lat, w] of [[4.55, 31, 9], [8.7, -30, 8], [9.8, 30, 9], [12.5, 27, 10], [11.4, -34, 8]]) {
      const s = T.sample(T.indexOf(p));
      const at = this.at(s, lat, 0);
      const near = T.nearest(at.x, at.z, 20);
      if (near && near.dist < 15) continue;
      const top = this.ceilingAt(at.x, at.z) + 3;
      const geo = new THREE.PlaneGeometry(w, top - LAVA, 6, 1);
      const v = geo.attributes.position;
      for (let i = 0; i < v.count; i++) v.setZ(i, Math.cos((v.getX(i) / w) * Math.PI) * 1.8);
      const m = new THREE.Mesh(geo, mat);
      m.position.set(at.x, (top + LAVA) / 2, at.z);
      m.rotation.y = Math.atan2(s.pos.x - at.x, s.pos.z - at.z);
      this.scene.add(m);
      for (let k = 0; k < 5; k++) this.glows.push({ p: new THREE.Vector3(at.x, LAVA + 2 + k * 8, at.z), color: '#ff5a14', size: 24 });
    }
  }

  // Pali con la lanterna lungo la massicciata (fuori dalle gallerie) e sui ponti.
  buildPosts() {
    const T = this.track;
    for (let i = 12; i < T.n; i += 24) {
      const s = T.sample(i);
      if (s.gap || this.inTunnel(i)) continue;
      const bridge = this.isVoid(s);
      const [a, b] = this.extent(i);
      const k = (i / 12) % 4 < 2 ? -1 : 1;
      const x = bridge ? (k < 0 ? a : b) : k * (T.wallAt + 0.3);
      this.beam(this.at(s, x, -0.6), this.at(s, x, 4.6), 0.24);
      this.beam(this.at(s, x, 4.4), this.at(s, x - k * 1.3, 4.6), 0.18);
      this.lantern(this.at(s, x - k * 1.2, 4));
    }
  }

  buildLanterns() {
    const THREE = this.THREE;
    const mats = this.lanterns.map((p) => this.matrix(p.x, p.y, p.z));
    this.instance(new THREE.CylinderGeometry(0.17, 0.2, 0.46, 8), new THREE.MeshBasicMaterial({ color: '#ffe2a0', toneMapped: false }), mats, { shadow: false });
    const cap = this.merge([
      { geo: new THREE.ConeGeometry(0.32, 0.24, 8), color: '#2b2c36', matrix: new THREE.Matrix4().makeTranslation(0, 0.36, 0) },
      { geo: new THREE.CylinderGeometry(0.26, 0.26, 0.08, 8), color: '#2b2c36', matrix: new THREE.Matrix4().makeTranslation(0, -0.26, 0) },
    ]);
    this.instance(cap, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.5 }), mats, { shadow: false });
  }

  // Aloni di luce: punti morbidi che si sommano allo sfondo, un gruppo per misura.
  buildGlows() {
    const THREE = this.THREE;
    const map = dotTexture();
    for (const size of new Set(this.glows.map((g) => g.size))) {
      const list = this.glows.filter((g) => g.size === size);
      const c = new THREE.Color();
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(list.flatMap(({ p }) => [p.x, p.y, p.z]), 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(list.flatMap(({ color }) => {
        c.set(color);
        return [c.r, c.g, c.b];
      }), 3));
      const pts = new THREE.Points(g, new THREE.PointsMaterial({ map, size, vertexColors: true, transparent: true, opacity: 0.34, blending: THREE.AdditiveBlending, depthWrite: false }));
      pts.frustumCulled = false;
      this.scene.add(pts);
    }
  }

  // ------------------------------------------------------------------ ogni fotogramma

  update(dt, focus) {
    super.update(dt, focus);
    const t = this.time;
    this.lavaTex.offset.set(t * 0.006, Math.sin(t * 0.12) * 0.05);
    this.fallTex.offset.y = (t * 0.22) % 1;
    this.wheel.rotation.z = t * 0.35;
    this.lamp.position.set(focus.x, focus.y + 3.2, focus.z);
    this.lamp.intensity = 58 + Math.sin(t * 13) * 4 + Math.sin(t * 7.3) * 4;
    // braci che salgono dalla lava attorno al giocatore
    if (Math.random() < 0.5) {
      const x = focus.x + (Math.random() - 0.5) * 70;
      const z = focus.z + (Math.random() - 0.5) * 70;
      if (this.groundHeight(x, z) < LAVA) {
        this.particles.spark({ x, y: LAVA + 0.5 + Math.random() * 14, z, vx: (Math.random() - 0.5) * 1.5, vy: 2 + Math.random() * 3, vz: (Math.random() - 0.5) * 1.5, life: 2.2, size: 0.28, color: [1.8, 0.7, 0.2] });
      }
    }
  }
}

// ------------------------------------------------------------------ immagini

function image(THREE, w, h, draw, repeat = true) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'));
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) {
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
  }
  t.anisotropy = 4;
  return t;
}

// Lava: crosta scura a placche con le crepe incandescenti (ripetibile: le macchie passano da un bordo all'altro).
function lavaTexture(THREE) {
  return image(THREE, 256, 256, (ctx) => {
    const r = rng(19);
    const cells = Array.from({ length: 26 }, () => [r() * 256, r() * 256]);
    const img = ctx.createImageData(256, 256);
    for (let y = 0; y < 256; y++) {
      for (let x = 0; x < 256; x++) {
        let d1 = 1e9;
        let d2 = 1e9;
        const wx = x + Math.sin((y / 256) * Math.PI * 4) * 7;
        const wy = y + Math.sin((x / 256) * Math.PI * 6) * 6;
        for (const [cx, cy] of cells) {
          let dx = Math.abs(wx - cx) % 256;
          let dy = Math.abs(wy - cy) % 256;
          if (dx > 128) dx = 256 - dx;
          if (dy > 128) dy = 256 - dy;
          const d = Math.hypot(dx, dy);
          if (d < d1) {
            d2 = d1;
            d1 = d;
          } else if (d < d2) d2 = d;
        }
        const e = Math.min(1, (d2 - d1) / 20); // 0 = crepa, 1 = centro della placca
        const hot = (1 - e) ** 1.4;
        const k = (y * 256 + x) * 4;
        img.data[k] = 150 + hot * 105;
        img.data[k + 1] = 34 + hot * 170;
        img.data[k + 2] = 12 + hot * 60;
        img.data[k + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
  });
}

// Cartelli: 'arrow' (azzurro) e 'gold' (dorato) con la freccia, 'stop' rosso con la croce.
function signTexture(THREE, kind, dir) {
  return image(THREE, 192, 128, (ctx) => {
    const [bg, fg] = { arrow: ['#14607e', '#ffffff'], gold: ['#7a4c00', '#ffd23f'], stop: ['#a81420', '#ffffff'] }[kind];
    ctx.fillStyle = fg;
    ctx.fillRect(0, 0, 192, 128);
    ctx.fillStyle = bg;
    ctx.fillRect(8, 8, 176, 112);
    ctx.fillStyle = fg;
    ctx.strokeStyle = fg;
    ctx.translate(96, 64);
    if (kind === 'stop') {
      ctx.lineWidth = 20;
      ctx.beginPath();
      for (const k of [-1, 1]) {
        ctx.moveTo(-32, -32 * k);
        ctx.lineTo(32, 32 * k);
      }
      ctx.stroke();
      return;
    }
    ctx.scale(dir, 1);
    ctx.beginPath();
    for (const [i, [x, y]] of [[-62, -14], [8, -14], [8, -42], [64, 0], [8, 42], [8, 14], [-62, 14]].entries()) ctx[i ? 'lineTo' : 'moveTo'](x, y);
    ctx.fill();
  }, false);
}
