// Il mondo 3D del Circuito di Ayo del Sahara: dune, oasi col laghetto e le palme, villaggio di fango, canyon di roccia
// rossa con l'arco, tempio con le colonne, sabbie mobili sotto il salto, costole di un animale gigante sopra la pista,
// piramidi, la sfinge con la faccia di Ayo, la carovana di cammelli, i mulinelli di sabbia e la sabbia nel vento.
// Parte da KartWorld (world.js) come la montagna; i pezzi in comune con la giungla sono in landKit.js.
import { KartWorld, fbm, mix, smooth } from './world.js';
import { ayoHead, border, cliff, drift, image, inRange, move, strip, strips } from './landKit.js';
import { bannerTexture, grassTexture, rng } from './textures.js';

const SKY = { zenith: '#1f95e6', horizon: '#ffeecb', haze: '#fff3d8', ground: '#d8a45c' };
const PIT = 5.5; // fondo delle sabbie mobili
const WATER = 5.4; // acqua dell'oasi
const SPHINX = { x: 57, z: -4, turn: -0.95 };
const DEVILS = [[178, -78], [-8, -148], [-168, -70]]; // mulinelli di sabbia
const CAMELS = 7;

export class DesertWorld extends KartWorld {
  skyColors() {
    return SKY;
  }

  startBanner() {
    return bannerTexture('AYO DEL SAHARA', '#f2a531', '#b3541a');
  }

  buildLights() {
    super.buildLights();
    this.hemi.color.set('#ffeccb');
    this.hemi.groundColor.set('#c58a4c');
    this.hemi.intensity = 0.8;
    this.sun.color.set('#ffe0ad');
    this.sun.intensity = 2.7;
  }

  get oasis() {
    return this.track.def.scenery.oasis;
  }

  oasisAt(x, z) {
    return Math.hypot(x - this.oasis.x, z - this.oasis.z);
  }

  // ------------------------------------------------------------------ terreno

  voidHeight() {
    return PIT;
  }

  voidReach() {
    return [12, 34];
  }

  // La buca delle sabbie mobili: un imbuto sotto il salto, che comincia dove finisce la strada (d = distanza dalla
  // strada, che lì davanti cresce più in fretta della distanza dalla linea del salto).
  carve(x, z, h, d) {
    const pit = this.pitAt(x, z);
    if (pit > 30 || d <= pit) return h;
    return mix(h, PIT, smooth(0.5, 7, d - pit) * (1 - smooth(13, 28, pit)));
  }

  // Dune con la cresta affilata, piccole attorno alla pista e altissime lontano.
  naturalHeight(x, z) {
    const bend = fbm(x * 0.006 + 3, z * 0.006 - 7, 2) * 7;
    const crest = (1 - Math.abs(Math.sin((x * 0.9 + z * 0.5) * 0.03 + bend))) ** 1.5;
    const d = Math.hypot(x, z + 75);
    let h = 5 + smooth(-20, -190, z) * 11 + fbm(x * 0.02, z * 0.02, 3) * 4 + crest * 7;
    h += smooth(180, 340, d) * (crest * 34 + 12);
    const o = this.oasis;
    return mix(h, WATER - 2.4, 1 - smooth(o.r - 5, o.r + 12, this.oasisAt(x, z)));
  }

  terrainColor(c, { x, z, h, ny }) {
    const K = this.tints ?? (this.tints = Object.fromEntries(Object.entries({
      sand: '#eab566', shade: '#cb8640', crest: '#f8d794', grass: '#6fa03c', wet: '#a87a42', pit: '#7a4522',
    }).map(([k, v]) => [k, new this.THREE.Color(v)])));
    c.copy(K.sand).lerp(K.shade, smooth(0.35, 0.75, fbm(x * 0.03, z * 0.03, 3)) * 0.55);
    c.lerp(K.crest, smooth(0.985, 1, ny) * 0.35);
    c.lerp(K.shade, smooth(0.93, 0.7, ny) * 0.7);
    // le pareti della buca delle sabbie mobili
    if (h < 15 && this.pitAt(x, z) < 30) c.lerp(K.pit, smooth(15, 7, h) * 0.75);
    const o = this.oasisAt(x, z);
    if (o < this.oasis.r + 16) {
      c.lerp(K.grass, (1 - smooth(this.oasis.r + 5, this.oasis.r + 15, o + fbm(x * 0.2, z * 0.2, 2) * 6)) * 0.85);
      c.lerp(K.wet, smooth(WATER + 0.3, WATER - 0.6, h));
    }
    return true;
  }

  // Il laghetto dell'oasi; `waterLevel` è dove finisce chi cade nelle sabbie mobili.
  buildWater() {
    const THREE = this.THREE;
    super.buildWater();
    const o = this.oasis;
    this.water.geometry.dispose();
    this.water.geometry = new THREE.CircleGeometry(o.r + 6, 40);
    this.water.position.set(o.x, WATER, o.z);
    this.water.material.color.set('#1fa7b4');
    this.waterNormal.repeat.set(5, 5);
    this.waterLevel = PIT + 2;
  }

  // ------------------------------------------------------------------ pista

  buildRoad() {
    const THREE = this.THREE;
    const T = this.track;
    const hw = T.halfWidth;
    const edge = hw + T.curb;
    const sand = grassTexture();
    strip(this, -hw, hw, 0, 0, new THREE.MeshStandardMaterial({ map: trackTexture(THREE), roughness: 0.95 }), { vScale: 12 });
    strips(this, hw, edge, 0.01, 0.12, new THREE.MeshStandardMaterial({ map: stonesTexture(THREE), roughness: 0.9 }), { vScale: 5 });
    strips(this, edge, T.wallAt, 0.12, 0.3, new THREE.MeshStandardMaterial({ map: sand, color: '#f0bd6c', roughness: 1 }), { vScale: 8, uv: (v) => [0, v, 0.8, v] });
    border(this, { map: mudWallTexture(THREE), height: T.def.wall, top: '#e0a560', outer: '#c07f42', vScale: 7 });
    this.buildRampEdge();
  }

  // ------------------------------------------------------------------ paesaggio

  buildScenery() {
    this.stoneMat = new this.THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, flatShading: true });
    this.buildVillage();
    this.buildPalms();
    this.buildTufts();
    this.buildGrandstand();
    this.buildCanyon();
    this.buildTemple();
    this.buildPit();
    this.buildRibs();
    this.buildSphinx();
    this.buildPyramids();
    this.buildCaravan();
    this.buildDevils();
    this.buildMountains();
    this.buildBalloons();
    this.wind = drift(this, { count: 900, wind: [9, -0.5, 3], size: [0.025, 0.035], color: '#ffe0a4', alpha: 0.75, sway: 0.5 });
  }

  // Palme attorno all'oasi e qualcuna nel villaggio.
  palmSpots() {
    const r = this.r;
    const o = this.oasis;
    const spots = [];
    for (let k = 0; k < 150 && spots.length < 46; k++) {
      const a = r() * 6.28;
      const d = o.r + 3 + r() * r() * 14;
      const [x, z] = [o.x + Math.cos(a) * d, o.z + Math.sin(a) * d];
      if (this.free(x, z, 3) && !spots.some(([a2, b2]) => Math.hypot(a2 - x, b2 - z) < 3)) spots.push([x, z]);
    }
    const T = this.track;
    for (let i = 4; i < T.n; i += 11) {
      const s = T.sample(i);
      if (!inRange(s, T.def.scenery.village)) continue;
      const p = this.at(s, (r() < 0.5 ? -1 : 1) * (T.wallAt + 2.6 + r() * 2), 0);
      if (this.free(p.x, p.z, 1.6) && !this.nearStand(s, p)) spots.push([p.x, p.z]);
    }
    return spots;
  }

  // Vicino alla tribuna (a sinistra, appena prima del traguardo) non si mette niente.
  nearStand(s, p) {
    const T = this.track;
    const stand = this.at(T.sample(T.n - 18), -(T.wallAt + 7), 0);
    return Math.hypot(stand.x - p.x, stand.z - p.z) < 31;
  }

  // Case di fango squadrate con le merlature, le travi che sporgono e le porte azzurre; tende del mercato.
  buildVillage() {
    const THREE = this.THREE;
    const T = this.track;
    const r = rng(41);
    const parts = [];
    const placed = [];
    const walls = ['#d99a58', '#cc8a4a', '#e2aa6a', '#c57f45'];
    const cloth = ['#e2453c', '#2f8fc4', '#f3b62e', '#7b4bc0', '#2fa77a'];
    for (let i = 0; i < T.n; i += 8) {
      const s = T.sample(i);
      if (!inRange(s, T.def.scenery.village)) continue;
      for (const side of [-1, 1]) {
        if (r() < 0.2) continue;
        const tent = r() < 0.32;
        const w = tent ? 4.5 : 6 + r() * 5;
        const l = tent ? 5 : 6 + r() * 5;
        const p = this.at(s, side * (T.wallAt + 2.4 + w / 2 + (tent ? 0 : r() * 9)), 0);
        const near = T.nearest(p.x, p.z, 50);
        if (near && near.dist < T.wallAt + 1.4 + Math.max(w, l) * 0.55) continue;
        if (this.nearStand(s, p) || this.oasisAt(p.x, p.z) < this.oasis.r + 14) continue;
        if (Math.hypot(p.x - SPHINX.x, p.z - SPHINX.z) < 26) continue;
        if (placed.some((q) => Math.hypot(q.x - p.x, q.z - p.z) < (q.size + Math.max(w, l)) * 0.6)) continue;
        placed.push({ x: p.x, z: p.z, size: Math.max(w, l) });
        const base = new THREE.Matrix4().makeRotationY(s.heading).setPosition(p.x, Math.min(this.groundHeight(p.x, p.z), s.pos.y) - 0.6, p.z);
        const add = (geo, color, m) => parts.push({ geo, color, matrix: base.clone().multiply(m) });
        // la facciata verso la pista (la destra della pista è -X qui)
        const f = side;
        if (tent) {
          const color = cloth[Math.floor(r() * cloth.length)];
          for (const x of [-1, 1]) for (const z of [-1, 1]) add(new THREE.CylinderGeometry(0.08, 0.08, 3.6, 6), '#7a5230', move(THREE, x * 2, 1.8, z * 2.2));
          for (let k = 0; k < 6; k++) add(new THREE.BoxGeometry(4.6, 0.1, 0.9), k % 2 ? '#f6ecd6' : color, move(THREE, 0, 3.6 - Math.abs(k - 2.5) * 0.16, -2.25 + k * 0.9));
          add(new THREE.BoxGeometry(1.2, 1, 4), '#8a5c34', move(THREE, f * 1.1, 1.1, 0));
          for (let k = 0; k < 5; k++) add(new THREE.ConeGeometry(0.34, 0.6, 8), cloth[k], move(THREE, f * 1.1, 1.9, -1.5 + k * 0.75));
          continue;
        }
        const h = 4.5 + Math.floor(r() * 3) * 2.4;
        const wall = walls[Math.floor(r() * walls.length)];
        add(new THREE.BoxGeometry(w, h + 1, l), wall, move(THREE, 0, (h + 1) / 2, 0));
        for (const [x, z, sx, sz] of [[w / 2 - 0.2, 0, 0.4, l], [-w / 2 + 0.2, 0, 0.4, l], [0, l / 2 - 0.2, w, 0.4], [0, -l / 2 + 0.2, w, 0.4]]) add(new THREE.BoxGeometry(sx, 0.7, sz), wall, move(THREE, x, h + 1.3, z));
        // merli a punta sugli angoli, travi che sporgono, porta e finestre
        for (const x of [-1, 1]) for (const z of [-1, 1]) add(new THREE.ConeGeometry(0.75, 1.7, 4), wall, new THREE.Matrix4().makeRotationY(Math.PI / 4).setPosition(x * (w / 2 - 0.5), h + 2.4, z * (l / 2 - 0.5)));
        for (let z = -l / 2 + 1; z < l / 2 - 0.5; z += 1.5) add(new THREE.CylinderGeometry(0.1, 0.1, 1.3, 6), '#6b4425', new THREE.Matrix4().makeRotationZ(Math.PI / 2).setPosition(f * (w / 2 + 0.3), h + 0.1, z));
        add(new THREE.BoxGeometry(0.12, 2.6, 1.5), '#2f86b5', move(THREE, f * (w / 2 + 0.03), 1.9, 0));
        for (const z of [-0.3, 0.3]) for (let y = 3.6; y < h; y += 2.4) add(new THREE.BoxGeometry(0.1, 1, 0.7), '#5a3018', move(THREE, f * (w / 2 + 0.03), y + 0.4, z * l));
        if (r() < 0.35) {
          const t = 2.6;
          add(new THREE.BoxGeometry(t, h * 0.9, t), wall, move(THREE, -f * w * 0.2, h + h * 0.45, 0));
          for (const x of [-1, 1]) for (const z of [-1, 1]) add(new THREE.ConeGeometry(0.45, 1.2, 4), wall, new THREE.Matrix4().makeRotationY(Math.PI / 4).setPosition(-f * w * 0.2 + x, h * 1.9 + 0.5, z));
        }
      }
    }
    const m = new THREE.Mesh(this.merge(parts), this.stoneMat);
    m.castShadow = true;
    m.receiveShadow = true;
    this.scene.add(m);
  }

  // Ciuffi d'erba secca e sassi sparsi sulla sabbia.
  buildTufts() {
    const THREE = this.THREE;
    const r = this.r;
    const blades = [];
    for (let k = 0; k < 9; k++) {
      const m = new THREE.Matrix4().makeRotationY(k * 0.7).multiply(new THREE.Matrix4().makeRotationX(0.35 + (k % 3) * 0.18)).multiply(move(THREE, 0, 0.55, 0));
      blades.push({ geo: new THREE.ConeGeometry(0.07, 1.1 + (k % 3) * 0.25, 3), color: k % 2 ? '#b99a4a' : '#8f8f42', matrix: m });
    }
    const tufts = [];
    const rocks = [];
    for (let k = 0; k < 1500 && tufts.length < 260; k++) {
      const x = -210 + r() * 430;
      const z = -260 + r() * 350;
      if (!this.free(x, z, 1.2) || this.oasisAt(x, z) < this.oasis.r + 4 || this.pitAt(x, z) < 34) continue;
      const y = this.groundHeight(x, z);
      if (k % 5 === 0) rocks.push(new THREE.Matrix4().compose(new THREE.Vector3(x, y + 0.2, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(r() * 3, r() * 3, 0)), new THREE.Vector3(0.6 + r() * 1.8, 0.5 + r() * 1.1, 0.6 + r() * 1.5)));
      else tufts.push(this.matrix(x, y - 0.05, z, r() * 6, 0.7 + r() * 0.8));
    }
    this.instance(this.merge(blades), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }), tufts, { shadow: false });
    this.instance(new THREE.DodecahedronGeometry(1, 0), new THREE.MeshStandardMaterial({ color: '#b5703f', roughness: 0.95, flatShading: true }), rocks);
  }

  // Distanza dal vuoto del salto.
  pitAt(x, z) {
    if (!this.gapSamples) this.gapSamples = this.track.samples.filter((s) => s.gap && s.i % 3 === 0);
    const mid = this.gapSamples[this.gapSamples.length >> 1].pos;
    const far = Math.hypot(mid.x - x, mid.z - z);
    if (far > 90) return far - 30;
    return Math.min(...this.gapSamples.map((s) => Math.hypot(s.pos.x - x, s.pos.z - z)));
  }

  // Strati della roccia rossa, dall'arancione al bordeaux.
  strata(c, y, n) {
    const K = this.rockTints ?? (this.rockTints = ['#c9683a', '#a8482a', '#dd8a50', '#8f3a26', '#d2764a'].map((v) => new this.THREE.Color(v)));
    c.copy(K[Math.abs(Math.floor(y * 0.55 + n * 2.4)) % K.length]);
  }

  // Canyon: due pareti di roccia a strati e l'arco naturale sopra la pista.
  buildCanyon() {
    const THREE = this.THREE;
    const T = this.track;
    const [from, to] = T.def.scenery.canyon.map((p) => T.indexOf(p));
    const color = (c, y, n) => this.strata(c, y, n);
    const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, flatShading: true, side: THREE.DoubleSide });
    for (const k of [-1, 1]) cliff(this, from, to, k, { height: 17, color, material });
    // arco
    const s = T.sample(T.indexOf(T.def.scenery.arch));
    const g = new THREE.TorusGeometry(T.wallAt + 2.4, 3.6, 9, 26, Math.PI).toNonIndexed();
    const p = g.attributes.position;
    const col = [];
    const c = new THREE.Color();
    for (let i = 0; i < p.count; i++) {
      const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
      const n = fbm(x * 0.35 + 20, y * 0.35 + z * 0.5, 3);
      const k = 1 + (n - 0.4) * 0.22;
      p.setXYZ(i, x * k, y * k * 0.92, z * (1 + n * 0.7));
      this.strata(c, y + s.pos.y, n);
      col.push(c.r, c.g, c.b);
    }
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.computeVertexNormals();
    const arch = new THREE.Mesh(g, material);
    arch.position.copy(this.at(s, 0, -1.5));
    arch.rotation.y = s.heading;
    arch.castShadow = true;
    this.scene.add(arch);
  }

  // Tempio: due file di colonne dipinte con le travi di pietra sopra la pista, e all'ingresso due obelischi e due
  // testoni di Ayo.
  buildTemple() {
    const THREE = this.THREE;
    const T = this.track;
    const [from, to] = T.def.scenery.temple.map((p) => T.indexOf(p));
    const at = (y) => move(THREE, 0, y, 0);
    const column = this.merge([
      { geo: new THREE.BoxGeometry(3.2, 1, 3.2), color: '#d8ab6c', matrix: at(0.1) },
      { geo: new THREE.CylinderGeometry(1.05, 1.25, 8.4, 14), color: '#e3b97c', matrix: at(4.8) },
      ...[1.6, 4.4, 7.6].map((y, i) => ({ geo: new THREE.CylinderGeometry(1.27 - i * 0.05, 1.29 - i * 0.05, 0.5, 14), color: ['#2f86b5', '#c8452f', '#e8b030'][i], matrix: at(y) })),
      { geo: new THREE.CylinderGeometry(1.75, 1.0, 1.6, 14), color: '#3f9a78', matrix: at(9.7) },
      { geo: new THREE.BoxGeometry(3.2, 0.8, 3.2), color: '#d8ab6c', matrix: at(10.8) },
    ]);
    const columns = [];
    const lintels = [];
    const x = T.wallAt + 2.2;
    for (let i = from; i <= to; i += 9) {
      const s = T.sample(i);
      for (const k of [-1, 1]) {
        const p = this.at(s, k * x, -0.6);
        columns.push(this.matrix(p.x, p.y, p.z, s.heading));
      }
      // una trave ogni due colonne, qualcuna manca (è un tempio antico)
      if (((i - from) / 9) % 5 !== 3) {
        const p = this.at(s, 0, 11.3);
        lintels.push(this.matrix(p.x, p.y, p.z, s.heading));
      }
    }
    this.instance(column, this.stoneMat, columns);
    const beam = this.merge([
      { geo: new THREE.BoxGeometry(x * 2 + 3.4, 1.5, 2.6), color: '#dcae70' },
      { geo: new THREE.BoxGeometry(x * 2 + 3.5, 0.4, 2.7), color: '#2f86b5', matrix: at(-0.25) },
      { geo: new THREE.BoxGeometry(x * 2 + 3.9, 0.4, 3.2), color: '#e8c48c', matrix: at(0.9) },
    ]);
    this.instance(beam, this.stoneMat, lintels);
    const obelisk = this.merge([
      { geo: new THREE.BoxGeometry(3.4, 1.4, 3.4), color: '#c9955a', matrix: at(0.4) },
      { geo: new THREE.CylinderGeometry(0.95, 1.5, 15, 4), color: '#dca868', matrix: new THREE.Matrix4().makeRotationY(Math.PI / 4).setPosition(0, 8.2, 0) },
      { geo: new THREE.ConeGeometry(0.98, 1.8, 4), color: '#ffcf4a', matrix: new THREE.Matrix4().makeRotationY(Math.PI / 4).setPosition(0, 16.6, 0) },
    ]);
    const s = T.sample(from - 8);
    this.instance(obelisk, this.stoneMat, [-1, 1].map((k) => {
      const p = this.at(s, k * (T.wallAt + 3), 0);
      return this.matrix(p.x, this.groundHeight(p.x, p.z) - 0.5, p.z, s.heading);
    }));
    this.head = ayoHead(this, 6.4, sandstone);
    const h = T.sample(from - 18);
    this.instance(this.head, this.stoneMat, [-1, 1].map((k) => {
      const p = this.at(h, k * (T.wallAt + 5.4), 0);
      return this.matrix(p.x, this.groundHeight(p.x, p.z) - 0.6, p.z, h.heading + Math.PI - k * 0.4);
    }));
  }

  // Sabbie mobili sotto il salto: un imbuto di sabbia che gira.
  buildPit() {
    const THREE = this.THREE;
    const T = this.track;
    const s = T.sample(Math.round((T.rampEnd + T.gapEnd) / 2));
    const g = new THREE.CircleGeometry(30, 48);
    this.vortexTex = vortexTexture(THREE);
    const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: this.vortexTex, roughness: 1 }));
    m.rotation.x = -Math.PI / 2;
    m.position.set(s.pos.x, PIT + 1.2, s.pos.z);
    m.receiveShadow = true;
    this.vortex = m;
    this.scene.add(m);
  }

  // Le costole di un animale gigante, sbiancate dal sole, ad arco sopra la pista.
  buildRibs() {
    const THREE = this.THREE;
    const T = this.track;
    const from = T.indexOf(18.25);
    const bone = new THREE.MeshStandardMaterial({ color: '#f3e6c8', roughness: 0.7 });
    const W = T.wallAt + 1.6;
    const curve = new THREE.CatmullRomCurve3([[1, -1], [1.12, 4], [1.0, 9], [0.62, 13.2], [0.12, 15]].map(([x, y]) => new THREE.Vector3(x * W, y, 0)));
    const parts = [];
    const spine = [];
    const tube = new THREE.TubeGeometry(curve, 18, 0.55, 8);
    for (let k = 0; k < 7; k++) {
      const s = T.sample(from + k * 6);
      const scale = 0.82 + Math.sin((k / 6) * Math.PI) * 0.2;
      for (const side of [-1, 1]) {
        const p = this.at(s, 0, 0);
        parts.push(new THREE.Matrix4().compose(p, new THREE.Quaternion().setFromEuler(new THREE.Euler(0, s.heading + (side < 0 ? Math.PI : 0), 0)), new THREE.Vector3(1, scale, 1)));
      }
      for (const d of [0, 3]) {
        const q = this.at(T.sample(from + k * 6 + d), 0, 15 * scale);
        spine.push(this.matrix(q.x, q.y, q.z, s.heading));
      }
    }
    this.instance(tube, bone, parts);
    this.instance(this.merge([
      { geo: new THREE.CapsuleGeometry(0.9, 1.4, 4, 10), color: '#f3e6c8', matrix: new THREE.Matrix4().makeRotationX(Math.PI / 2) },
      { geo: new THREE.ConeGeometry(0.4, 1.8, 6), color: '#e8d8b4', matrix: move(THREE, 0, 1.4, 0) },
    ]), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 }), spine);
    // il teschio accanto alla pista, all'inizio delle costole
    const s = T.sample(from - 9);
    const p = this.at(s, T.wallAt + 5, 0);
    const skull = new THREE.Mesh(this.merge([
      { geo: new THREE.SphereGeometry(3, 16, 12), color: '#f3e6c8', matrix: new THREE.Matrix4().makeScale(0.9, 0.8, 1).setPosition(0, 2.2, 0) },
      { geo: new THREE.BoxGeometry(2.6, 1.6, 5), color: '#efe0be', matrix: move(THREE, 0, 1.2, 3.4) },
      ...[-1, 1].map((k) => ({ geo: new THREE.SphereGeometry(0.75, 10, 8), color: '#3a2616', matrix: move(THREE, k * 1.5, 2.8, 2.0) })),
      ...[-1, 1].flatMap((k) => [0, 1, 2].map((i) => ({ geo: new THREE.ConeGeometry(0.22, 0.9, 6), color: '#fff6e0', matrix: new THREE.Matrix4().makeRotationX(Math.PI).setPosition(k * 1.1, 0.4, 3 + i * 1.1) }))),
    ]), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75 }));
    skull.position.set(p.x, this.groundHeight(p.x, p.z) - 0.3, p.z);
    skull.rotation.y = s.heading + Math.PI - 0.7;
    skull.castShadow = true;
    this.scene.add(skull);
  }

  // La sfinge: corpo di leone accucciato e la faccia di Ayo col copricapo a strisce.
  buildSphinx() {
    const THREE = this.THREE;
    const stone = '#dba866';
    const dark = '#c18f50';
    const at = (x, y, z) => move(THREE, x, y, z);
    const parts = [
      { geo: new THREE.BoxGeometry(16, 1.6, 32), color: '#c99a5c', matrix: at(0, 0.4, 1) },
      { geo: new THREE.CapsuleGeometry(4.2, 13, 6, 16), color: stone, matrix: new THREE.Matrix4().makeRotationX(Math.PI / 2).setPosition(0, 4.6, -3) },
      { geo: new THREE.SphereGeometry(4.6, 16, 12), color: stone, matrix: at(0, 6.4, 5) },
      { geo: new THREE.CylinderGeometry(0.6, 0.8, 12, 8), color: dark, matrix: new THREE.Matrix4().makeRotationX(Math.PI / 2).setPosition(6, 1.9, -6) },
    ];
    for (const k of [-1, 1]) {
      parts.push({ geo: new THREE.CapsuleGeometry(1.5, 9, 6, 12), color: stone, matrix: new THREE.Matrix4().makeRotationX(Math.PI / 2).setPosition(k * 3.4, 2.4, 10.5) });
      parts.push({ geo: new THREE.SphereGeometry(4, 14, 10), color: dark, matrix: new THREE.Matrix4().makeScale(0.7, 1, 1.2).setPosition(k * 3.6, 4, -8) });
      for (const x of [-0.8, 0, 0.8]) parts.push({ geo: new THREE.BoxGeometry(0.18, 1.2, 1.4), color: dark, matrix: at(k * 3.4 + x, 2.2, 16) });
      // copricapo: due ali a strisce ai lati della testa
      for (let i = 0; i < 9; i++) {
        parts.push({ geo: new THREE.BoxGeometry(1.1 + i * 0.32, 1.02, 2.2), color: i % 2 ? '#2a6fa8' : '#f0b838', matrix: at(k * (4.1 + i * 0.16), 18.4 - i, 4.6) });
      }
    }
    for (let i = 0; i < 5; i++) parts.push({ geo: new THREE.BoxGeometry(8.6 - i * 1.1, 1.02, 3 - i * 0.2), color: i % 2 ? '#f0b838' : '#2a6fa8', matrix: at(0, 18.2 + i * 0.8, 3.9) });
    const g = new THREE.Group();
    const body = new THREE.Mesh(this.merge(parts), this.stoneMat);
    const head = new THREE.Mesh(ayoHead(this, 8, sandstone), this.stoneMat);
    head.position.set(0, 9.4, 5.2);
    for (const m of [body, head]) {
      m.castShadow = true;
      m.receiveShadow = true;
      g.add(m);
    }
    g.position.set(SPHINX.x, this.groundHeight(SPHINX.x, SPHINX.z) - 0.4, SPHINX.z);
    g.rotation.y = SPHINX.turn;
    this.scene.add(g);
  }

  // Piramidi di blocchi, con la punta dorata.
  buildPyramids() {
    const THREE = this.THREE;
    const map = blocksTexture(THREE);
    for (const [x, z, r, h] of [[262, -96, 100, 100], [330, 60, 74, 72], [-262, -20, 84, 86], [-222, -128, 44, 44], [60, 260, 110, 104]]) {
      const g = new THREE.ConeGeometry(r, h, 4, 1);
      const uv = g.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * (r / 6), uv.getY(i) * (h / 14));
      const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map, roughness: 0.95, flatShading: true }));
      m.position.set(x, 6 + h / 2, z);
      m.rotation.y = Math.PI / 4;
      const tip = new THREE.Mesh(new THREE.ConeGeometry(r * 0.1, h * 0.1, 4), new THREE.MeshStandardMaterial({ color: '#ffcb45', metalness: 0.9, roughness: 0.25 }));
      tip.position.set(x, 6.4 + h * 0.95, z);
      tip.rotation.y = Math.PI / 4;
      this.scene.add(m, tip);
    }
  }

  // La carovana: cammelli con la sella colorata che girano piano attorno all'oasi.
  buildCaravan() {
    const THREE = this.THREE;
    const fur = '#c89a5e';
    const at = (x, y, z) => move(THREE, x, y, z);
    const tilt = (x, y, z, a) => new THREE.Matrix4().makeRotationX(a).setPosition(x, y, z);
    const parts = [
      { geo: new THREE.CapsuleGeometry(0.62, 1.3, 6, 12), color: fur, matrix: tilt(0, 2.2, 0, Math.PI / 2) },
      { geo: new THREE.SphereGeometry(0.55, 12, 9), color: '#b98849', matrix: at(0, 3.0, -0.1) },
      { geo: new THREE.CapsuleGeometry(0.2, 1.3, 5, 10), color: fur, matrix: tilt(0, 2.75, 1.55, 0.7) },
      { geo: new THREE.CapsuleGeometry(0.2, 0.5, 5, 10), color: fur, matrix: tilt(0, 3.45, 2.2, 1.7) },
      { geo: new THREE.BoxGeometry(1.36, 0.8, 1.1), color: '#ffffff', matrix: at(0, 2.45, -0.1) },
      { geo: new THREE.BoxGeometry(1.4, 0.18, 1.16), color: '#f3c23a', matrix: at(0, 2.12, -0.1) },
      { geo: new THREE.CylinderGeometry(0.05, 0.09, 0.9, 6), color: '#8a6232', matrix: tilt(0, 2.1, -1.35, 0.3) },
    ];
    for (const x of [-0.36, 0.36]) {
      for (const z of [-0.8, 0.8]) {
        parts.push({ geo: new THREE.CylinderGeometry(0.15, 0.1, 1.9, 7), color: '#b98849', matrix: tilt(x, 0.95, z, x * z > 0 ? 0.16 : -0.16) });
      }
      parts.push({ geo: new THREE.SphereGeometry(0.05, 6, 5), color: '#1a120a', matrix: at(x * 0.5, 3.56, 2.25) });
      parts.push({ geo: new THREE.ConeGeometry(0.07, 0.22, 5), color: fur, matrix: at(x * 0.4, 3.72, 1.95) });
    }
    const colors = ['#e2453c', '#2f8fc4', '#f3b62e', '#7b4bc0', '#2fa77a', '#e86aa0', '#f07c2e'].map((c) => new THREE.Color(c).lerp(new THREE.Color('#ffffff'), 0.35));
    this.camels = this.instance(this.merge(parts), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }), Array.from({ length: CAMELS }, () => new THREE.Matrix4()), { colors: colors.slice(0, CAMELS) });
    this.camels.frustumCulled = false;
    this.moveCamels();
  }

  moveCamels() {
    const o = this.oasis;
    const R = o.r + 9;
    for (let i = 0; i < CAMELS; i++) {
      const a = this.time * 0.035 - i * 0.17;
      const [x, z] = [o.x + Math.cos(a) * R, o.z + Math.sin(a) * R];
      const step = Math.sin(this.time * 4 + i * 1.3);
      const m = this.matrix(x, this.groundHeight(x, z) + Math.abs(step) * 0.08 - 0.05, z, -a, 1.25);
      this.camels.setMatrixAt(i, m);
    }
    this.camels.instanceMatrix.needsUpdate = true;
  }

  // Mulinelli di sabbia: tre imbuti trasparenti uno dentro l'altro, che girano e vagano piano.
  buildDevils() {
    const THREE = this.THREE;
    const map = twisterTexture(THREE);
    const profile = [[1.2, 0], [1.6, 3], [2.4, 8], [4, 14], [6.5, 20], [9.5, 25]].map(([x, y]) => new THREE.Vector2(x, y));
    const g = new THREE.LatheGeometry(profile, 20);
    const mats = [0.55, 0.4, 0.28].map((opacity) => new THREE.MeshBasicMaterial({ map, color: '#f3c680', transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide }));
    this.devils = DEVILS.map(([x, z], i) => {
      const group = new THREE.Group();
      mats.forEach((mat, k) => {
        const m = new THREE.Mesh(g, mat);
        m.scale.set(0.7 + k * 0.35, 1, 0.7 + k * 0.35);
        m.renderOrder = 2;
        group.add(m);
      });
      this.scene.add(group);
      return { group, x, z, phase: i * 2.1 };
    });
  }

  // Montagne piatte di roccia all'orizzonte.
  buildMountains() {
    const THREE = this.THREE;
    const r = rng(77);
    const haze = new THREE.Color(this.colors.horizon);
    const c = new THREE.Color();
    const parts = [];
    for (let i = 0; i < 20; i++) {
      const a = (i / 20) * Math.PI * 2 + (r() - 0.5) * 0.2;
      const d = 760 + r() * 420;
      const h = 80 + r() * 130;
      const w = 90 + r() * 130;
      const g = new THREE.CylinderGeometry(w * 0.72, w * 1.15, h, 18, 5).toNonIndexed();
      const p = g.attributes.position;
      const colors = [];
      for (let v = 0; v < p.count; v++) {
        const [x, y, z] = [p.getX(v), p.getY(v), p.getZ(v)];
        const ang = Math.atan2(z, x);
        const k = 0.75 + fbm(Math.cos(ang) * 3 + i * 5, Math.sin(ang) * 3 + y * 0.004, 3) * 0.6;
        p.setX(v, x * k * 1.4);
        p.setZ(v, z * k);
        this.strata(c, y * 0.12, k);
        c.lerp(haze, 0.5 + smooth(760, 1180, d) * 0.25);
        colors.push(c.r, c.g, c.b);
      }
      g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
      g.computeVertexNormals();
      g.translate(Math.sin(a) * d, h / 2 - 12, -75 - Math.cos(a) * d);
      for (const key of ['uv']) g.deleteAttribute(key);
      parts.push(g);
    }
    for (const g of parts) this.scene.add(new THREE.Mesh(g, this.mesaMat ?? (this.mesaMat = new THREE.MeshLambertMaterial({ vertexColors: true, fog: false, flatShading: true }))));
  }

  // ------------------------------------------------------------------ ogni fotogramma

  update(dt, focus) {
    super.update(dt, focus);
    this.wind();
    this.vortex.rotation.z = this.time * 0.5;
    this.moveCamels();
    for (const d of this.devils) {
      const t = this.time * 0.22 + d.phase;
      const [x, z] = [d.x + Math.cos(t) * 9, d.z + Math.sin(t * 1.4) * 7];
      d.group.position.set(x, this.groundHeight(x, z) - 0.5, z);
      d.group.children.forEach((m, k) => {
        m.rotation.y = -this.time * (5 - k * 1.3);
        m.position.x = Math.sin(this.time * 1.7 + k) * 0.5;
      });
    }
  }
}

// Colore dei blocchetti dei testoni: arenaria, più scura dove il disegno è scuro.
function sandstone(c, light, x, y) {
  c.set('#8a5a30').lerp(new c.constructor('#f0c587'), Math.min(1, light * 1.15)).multiplyScalar(0.94 + ((x * 7 + y * 13) % 5) * 0.025);
}

// ------------------------------------------------------------------ immagini

// Sabbia battuta coi solchi delle ruote.
function trackTexture(THREE) {
  return image(THREE, 512, 256, (ctx) => {
    const r = rng(8);
    ctx.fillStyle = '#d69a55';
    ctx.fillRect(0, 0, 512, 256);
    for (let i = 0; i < 90; i++) {
      ctx.fillStyle = r() < 0.5 ? 'rgba(240,190,120,0.16)' : 'rgba(150,95,45,0.12)';
      ctx.beginPath();
      ctx.ellipse(r() * 512, r() * 256, 14 + r() * 50, 5 + r() * 14, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    for (const x of [96, 150, 330, 392]) {
      ctx.fillStyle = 'rgba(120,72,32,0.3)';
      ctx.fillRect(x, 0, 24, 256);
      ctx.fillStyle = 'rgba(95,55,24,0.4)';
      for (let y = 0; y < 256; y += 16) {
        ctx.fillRect(x + 2, y, 8, 7);
        ctx.fillRect(x + 14, y + 8, 8, 7);
      }
    }
    for (let i = 0; i < 1600; i++) {
      ctx.fillStyle = r() < 0.5 ? 'rgba(255,220,160,0.5)' : 'rgba(110,65,30,0.4)';
      ctx.fillRect(r() * 512, r() * 256, 2, 2);
    }
  });
}

// Bordo di pietre chiare e rosse.
function stonesTexture(THREE) {
  return image(THREE, 64, 256, (ctx) => {
    const r = rng(9);
    ctx.fillStyle = '#a8703c';
    ctx.fillRect(0, 0, 64, 256);
    for (let i = 0; i < 8; i++) {
      ctx.fillStyle = i % 2 ? '#f5e4c0' : '#c9512f';
      ctx.beginPath();
      ctx.roundRect(4 + r() * 4, i * 32 + 2, 52, 27, 9);
      ctx.fill();
      ctx.fillStyle = 'rgba(80,40,20,0.16)';
      ctx.fillRect(8, i * 32 + 22, 44, 6);
    }
  });
}

// Muretto di mattoni di fango con la fascia a rombi colorati.
function mudWallTexture(THREE) {
  return image(THREE, 256, 64, (ctx) => {
    const r = rng(14);
    ctx.fillStyle = '#c98a4c';
    ctx.fillRect(0, 0, 256, 64);
    for (let y = 0; y < 64; y += 16) {
      for (let x = (y / 16) % 2 ? -16 : 0; x < 256; x += 32) {
        ctx.fillStyle = `rgb(${200 + r() * 28},${140 + r() * 24},${80 + r() * 18})`;
        ctx.fillRect(x + 1, y + 1, 30, 14);
      }
    }
    ctx.fillStyle = '#f3e2bd';
    ctx.fillRect(0, 18, 256, 28);
    for (let x = 0; x < 256; x += 32) {
      const color = ['#c8402c', '#1f7fae', '#e6a21f', '#2c8f6a'][(x / 32) % 4];
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(x + 16, 20);
      ctx.lineTo(x + 30, 32);
      ctx.lineTo(x + 16, 44);
      ctx.lineTo(x + 2, 32);
      ctx.fill();
      ctx.fillStyle = '#f3e2bd';
      ctx.fillRect(x + 12, 28, 8, 8);
    }
  });
}

// Blocchi di pietra delle piramidi.
function blocksTexture(THREE) {
  return image(THREE, 256, 256, (ctx) => {
    const r = rng(23);
    ctx.fillStyle = '#a87640';
    ctx.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 256; y += 32) {
      for (let x = (y / 32) % 2 ? -21 : 0; x < 256; x += 43) {
        const v = r() * 34;
        ctx.fillStyle = `rgb(${212 + v * 0.8},${164 + v},${100 + v})`;
        ctx.fillRect(x + 1, y + 2, 41, 29);
      }
      ctx.fillStyle = 'rgba(90,50,20,0.3)';
      ctx.fillRect(0, y + 28, 256, 4);
    }
  });
}

// Spirale delle sabbie mobili, più scura al centro.
function vortexTexture(THREE) {
  return image(THREE, 512, 512, (ctx) => {
    const g = ctx.createRadialGradient(256, 256, 10, 256, 256, 256);
    g.addColorStop(0, '#1e0f06');
    g.addColorStop(0.3, '#7a4822');
    g.addColorStop(1, '#c98a48');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 512, 512);
    ctx.lineCap = 'round';
    for (let k = 0; k < 7; k++) {
      ctx.strokeStyle = k % 2 ? 'rgba(236,180,110,0.12)' : 'rgba(70,36,14,0.16)';
      for (let i = 0; i < 90; i++) {
        const a = (k / 7) * Math.PI * 2 + i * 0.075;
        const d = 12 + i * 2.75;
        ctx.lineWidth = 2 + i * 0.13;
        ctx.beginPath();
        ctx.arc(256 + Math.cos(a) * d, 256 + Math.sin(a) * d, 0.5 + i * 0.05, 0, 7);
        ctx.stroke();
      }
    }
  });
}

// Strisce oblique di sabbia dei mulinelli (trasparente).
function twisterTexture(THREE) {
  return image(THREE, 256, 256, (ctx) => {
    const r = rng(33);
    ctx.clearRect(0, 0, 256, 256);
    for (let i = 0; i < 46; i++) {
      const y = r() * 256;
      const w = 60 + r() * 150;
      const x = r() * 256;
      ctx.strokeStyle = `rgba(255,255,255,${0.25 + r() * 0.5})`;
      ctx.lineWidth = 3 + r() * 9;
      for (const dx of [0, -256]) {
        ctx.beginPath();
        ctx.moveTo(x + dx, y);
        ctx.lineTo(x + dx + w, y - w * 0.18);
        ctx.stroke();
      }
    }
  });
}
