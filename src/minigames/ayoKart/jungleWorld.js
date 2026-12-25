// Il mondo 3D del Circuito di Ayo delle Amazzoni: foresta fitta con gli alberi giganti e le liane sopra la pista, il
// fiume coi ponti di legno (`bridges` nel circuito), la laguna con le ninfee giganti, le palafitte, le rovine con la
// piramide a gradoni e i testoni di Ayo coperti di muschio, il salto davanti alla cascata, il tronco cavo gigante;
// pappagalli, tucani, coccodrilli e pesci che saltano. Parte da KartWorld (world.js); i pezzi in comune col deserto
// sono in landKit.js.
//
// Il fiume è il piano dell'acqua di KartWorld ad altezza 0: si vede dove `carve` scava il terreno sotto lo zero.
import { KartWorld, fbm, mix, smooth } from './world.js';
import { ayoHead, border, cliff, drift, image, inRange, move, scatter, strip, strips, vault } from './landKit.js';
import { bannerTexture, grassTexture, rng } from './textures.js';

const SKY = { zenith: '#3f9ce2', horizon: '#d2efca', haze: '#e6f6da', ground: '#3f7a35' };
const BED = -3; // fondo del fiume
const FALLS = { x: 42, z: -224, w: 20 }; // la cascata, davanti al salto
const PYRAMID = { x: -31, z: -144 };
const BIRDS = 14;

export class JungleWorld extends KartWorld {
  skyColors() {
    return SKY;
  }

  startBanner() {
    return bannerTexture('AYO DELLE AMAZZONI', '#4fae3a', '#1f6a2c');
  }

  buildLights() {
    super.buildLights();
    this.hemi.color.set('#dcf5d0');
    this.hemi.groundColor.set('#5a6a35');
    this.hemi.intensity = 1.05;
    this.sun.color.set('#fff0c4');
    this.sun.intensity = 2.6;
    // foschia della foresta, più vicina che negli altri circuiti
    this.scene.fog.near = 90;
    this.scene.fog.far = 620;
  }

  // ------------------------------------------------------------------ terreno

  isVoid(s) {
    return s.gap || s.bridge;
  }

  voidHeight() {
    return BED;
  }

  voidReach() {
    return [12, 32];
  }

  naturalHeight(x, z) {
    const n = fbm(x * 0.011 + 5, z * 0.011 - 2, 4);
    let h = 3.5 + n * 6 + smooth(10, -175, z) * 11;
    h += Math.max(0, Math.hypot(x, (z + 75) / 1.05) - 200) * (0.12 + n * 0.5);
    // la rupe della cascata
    h += smooth(-223, -231, z) * smooth(105, 60, Math.abs(x - FALLS.x)) * 27;
    return h;
  }

  // Distanza dalla riva del fiume, del ruscello o della laguna (negativa dentro l'acqua).
  riverAt(x, z) {
    const S = this.track.def.scenery;
    let best = Math.hypot(x - S.lagoon.x, z - S.lagoon.z) - S.lagoon.r;
    for (const [line, half] of [[S.river, 7.5], [S.stream, 6]]) {
      for (let i = 0; i < line.length - 1; i++) {
        const [ax, az] = line[i];
        const [bx, bz] = line[i + 1];
        const t = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2)));
        best = Math.min(best, Math.hypot(x - ax - (bx - ax) * t, z - az - (bz - az) * t) - half);
      }
    }
    return best;
  }

  carve(x, z, h, d) {
    if (z < FALLS.z - 1) return h; // sopra la cascata niente fiume scavato
    const river = this.riverAt(x, z) + (fbm(x * 0.08, z * 0.08, 2) - 0.5) * 3;
    if (river > 9) return h;
    return mix(h, BED, (1 - smooth(-2, 9, river)) * smooth(this.track.wallAt + 1, this.track.wallAt + 8, d));
  }

  terrainColor(c, { x, z, h, ny, d }) {
    const K = this.tints ?? (this.tints = Object.fromEntries(Object.entries({
      floor: '#5f9a3c', dark: '#2f6a2a', moss: '#86b848', mud: '#7d5a36', rock: '#75705f', bed: '#4f5a36',
    }).map(([k, v]) => [k, new this.THREE.Color(v)])));
    const n = fbm(x * 0.04, z * 0.04, 3);
    c.copy(K.floor).lerp(K.dark, smooth(0.35, 0.65, n)).lerp(K.moss, smooth(0.62, 0.8, fbm(x * 0.09 + 9, z * 0.09, 2)) * 0.6);
    c.lerp(K.rock, smooth(0.78, 0.58, ny) * (d > this.track.wallAt + 4 ? 1 : 0.5));
    c.lerp(K.mud, smooth(1.9, 0.5, h));
    c.lerp(K.bed, smooth(-0.2, -1.6, h));
    return true;
  }

  buildWater() {
    super.buildWater();
    this.water.material.color.set('#2f8f86');
    this.water.material.opacity = 0.88;
  }

  // ------------------------------------------------------------------ pista e ponti

  buildRoad() {
    const THREE = this.THREE;
    const T = this.track;
    const hw = T.halfWidth;
    const edge = hw + T.curb;
    const skip = (s) => s.gap || s.bridge;
    const grass = grassTexture();
    strip(this, -hw, hw, 0, 0, new THREE.MeshStandardMaterial({ map: dirtTexture(THREE), roughness: 0.88 }), { vScale: 13, skip });
    strips(this, hw, edge, 0.01, 0.1, new THREE.MeshStandardMaterial({ map: rootsTexture(THREE), roughness: 0.95 }), { vScale: 6, skip });
    strips(this, edge, T.wallAt, 0.1, 0.32, new THREE.MeshStandardMaterial({ map: grass, color: '#5d9a3a', roughness: 1 }), { vScale: 8, skip, uv: (v) => [0, v, 0.7, v] });
    border(this, { map: logsTexture(THREE), height: T.def.wall, thick: 0.5, top: '#8a6238', outer: '#5c3f22', vScale: 8, skip });
    this.buildBridges();
    this.buildRampEdge();
  }

  // Ponti di assi sul fiume: tavolato largo quanto la pista, travi ai bordi, pali fin sul fondo e corde.
  buildBridges() {
    const THREE = this.THREE;
    const T = this.track;
    const W = T.wallAt + 0.5;
    // (il tavolato copre anche il metro prima e il metro dopo, dove la terra finisce)
    const deck = (s) => !(s.bridge || T.sample(s.i + 1).bridge || T.sample(s.i - 1).bridge);
    const planks = planksTexture(THREE);
    const mat = new THREE.MeshStandardMaterial({ map: planks, roughness: 0.85 });
    strip(this, -W, W, 0.02, 0.02, mat, { vScale: 6, skip: deck, uv: (v) => [0, v, 3, v] });
    const sideMat = new THREE.MeshStandardMaterial({ color: '#5a3c20', roughness: 0.95, side: THREE.DoubleSide });
    const ropeMat = new THREE.MeshStandardMaterial({ color: '#c9a566', roughness: 1, side: THREE.DoubleSide });
    for (const k of [-1, 1]) {
      const wall = (y0, y1, x, m) => {
        const mesh = new THREE.Mesh(this.ribbon((s) => this.at(s, k * x, y0), (s) => this.at(s, k * x, y1), { skip: deck }), m);
        this.scene.add(mesh);
      };
      wall(-0.8, 0.02, W, sideMat);
      wall(0.55, 0.68, T.wallAt, ropeMat);
      wall(1.0, 1.14, T.wallAt, ropeMat);
    }
    const posts = [];
    const piles = [];
    for (let i = 0; i < T.n; i += 4) {
      const s = T.sample(i);
      if (!s.bridge) continue;
      for (const k of [-1, 1]) {
        const p = this.at(s, k * T.wallAt, 0.55);
        posts.push(this.matrix(p.x, p.y, p.z));
      }
      if (i % 8 === 0) {
        for (const x of [-W + 0.6, -W / 3, W / 3, W - 0.6]) {
          const p = this.at(s, x, 0);
          const h = p.y - BED + 1;
          piles.push(new THREE.Matrix4().makeScale(1, h, 1).setPosition(p.x, p.y - 0.1 - h / 2, p.z));
        }
      }
    }
    this.instance(new THREE.CylinderGeometry(0.14, 0.16, 1.5, 7), new THREE.MeshStandardMaterial({ color: '#7a5430', roughness: 0.95 }), posts);
    this.instance(new THREE.CylinderGeometry(0.32, 0.36, 1, 8), new THREE.MeshStandardMaterial({ color: '#5f4226', roughness: 0.95 }), piles);
  }

  // ------------------------------------------------------------------ paesaggio

  buildScenery() {
    this.leafMat = new this.THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, flatShading: true });
    this.plantMat = new this.THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, side: this.THREE.DoubleSide });
    this.stoneMat = new this.THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, flatShading: true });
    this.buildVillage();
    this.buildGrandstand();
    this.buildRuins();
    this.buildLog();
    this.buildFalls();
    this.buildTrees();
    this.buildPalms();
    this.buildUndergrowth();
    this.buildVines();
    this.buildLagoon();
    this.buildBirds();
    this.buildRiverLife();
    this.buildMountains();
    this.pollen = drift(this, { count: 380, wind: [0.5, 0.25, 0.3], size: [0.03, 0.05], color: '#fff6a8', alpha: 0.7, sway: 1.6 });
  }

  nearStand(x, z) {
    const T = this.track;
    const stand = this.at(T.sample(T.n - 18), -(T.wallAt + 7), 0);
    return Math.hypot(stand.x - x, stand.z - z) < 31;
  }

  // Posto libero nella foresta: lontano da pista, acqua, case, piramide, tribuna e cascata.
  wild(x, z, clear) {
    if (!this.free(x, z, clear, 1.2) || this.nearStand(x, z)) return false;
    if (Math.hypot(x - PYRAMID.x, z - PYRAMID.z) < 25 || (Math.abs(x - FALLS.x) < 24 && z < -196)) return false;
    return !(this.houses ?? []).some((p) => Math.hypot(p.x - x, p.z - z) < 7.5);
  }

  // Alberi giganti a ombrello (coi contrafforti alla base) e alberi più bassi, fitti attorno alla pista.
  buildTrees() {
    const THREE = this.THREE;
    const r = this.r;
    const at = (x, y, z) => move(THREE, x, y, z);
    const flat = (x, y, z, sx, sy) => new THREE.Matrix4().makeScale(sx, sy, sx).setPosition(x, y, z);
    const giant = [{ geo: new THREE.CylinderGeometry(0.65, 1.1, 17, 8), color: '#8a7355', matrix: at(0, 8.5, 0) }];
    for (let k = 0; k < 4; k++) giant.push({ geo: new THREE.ConeGeometry(0.9, 5, 4), color: '#7a6448', matrix: new THREE.Matrix4().makeRotationY((k * Math.PI) / 2).multiply(at(1, 2.2, 0)) });
    for (const [a, l] of [[0.4, 4.4], [2.5, 4.8], [4.4, 4.2]]) giant.push({ geo: new THREE.CylinderGeometry(0.2, 0.34, l, 5), color: '#7a6448', matrix: new THREE.Matrix4().makeRotationY(a).multiply(new THREE.Matrix4().makeRotationZ(-0.95).setPosition(1.8, 16, 0)) });
    const crown = [
      { geo: new THREE.IcosahedronGeometry(1, 1), color: '#ffffff', matrix: flat(0, 19.4, 0, 6.2, 2.7) },
      { geo: new THREE.IcosahedronGeometry(1, 1), color: '#dfe8d6', matrix: flat(3.9, 17.9, 1.5, 4.0, 1.9) },
      { geo: new THREE.IcosahedronGeometry(1, 1), color: '#eef4e4', matrix: flat(-3.3, 18.1, 2.8, 3.8, 1.9) },
      { geo: new THREE.IcosahedronGeometry(1, 1), color: '#d6e2cc', matrix: flat(-1.1, 17.7, -3.9, 4.1, 1.9) },
    ];
    const low = [{ geo: new THREE.CylinderGeometry(0.26, 0.46, 7, 6), color: '#6d5236', matrix: at(0, 3.5, 0) }];
    const lowCrown = [
      { geo: new THREE.IcosahedronGeometry(1, 1), color: '#ffffff', matrix: flat(0, 8, 0, 3, 2.5) },
      { geo: new THREE.IcosahedronGeometry(1, 0), color: '#e0ead4', matrix: flat(1.8, 6.7, 0.7, 2.1, 1.6) },
      { geo: new THREE.IcosahedronGeometry(1, 0), color: '#d2dfc6', matrix: flat(-1.5, 6.9, -1, 2.1, 1.7) },
    ];
    const big = [];
    const small = [];
    const add = (list, x, z, gap, s) => {
      if (list.some((p) => Math.hypot(p.x - x, p.z - z) < gap)) return;
      list.push({ x, z, s, y: this.groundHeight(x, z), a: r() * 6.28 });
    };
    // i giganti lungo la pista: le chiome la coprono in parte
    const T = this.track;
    for (let i = 0; i < T.n; i += 9) {
      const s = T.sample(i);
      if (s.gap || s.bridge) continue;
      for (const k of [-1, 1]) {
        if (r() < 0.45) continue;
        const p = this.at(s, k * (T.wallAt + 3.4 + r() * 5), 0);
        if (this.wild(p.x, p.z, 2.6)) add(big, p.x, p.z, 11, 0.9 + r() * 0.35);
      }
    }
    for (let k = 0; k < 3000 && (big.length < 190 || small.length < 330); k++) {
      const x = -250 + r() * 510;
      const z = -300 + r() * 420;
      if (!this.wild(x, z, 4)) continue;
      if (k % 2 && big.length < 190) add(big, x, z, 11, 0.95 + r() * 0.6);
      else if (small.length < 330) add(small, x, z, 4.5, 0.8 + r() * 0.8);
    }
    this.giants = big;
    const greens = ['#3f9440', '#2f8038', '#5aa83e', '#2a7046', '#78b440'];
    const plant = (list, trunk, top) => {
      const mats = list.map((p) => this.matrix(p.x, p.y - 0.5, p.z, p.a, p.s));
      scatter(this, this.merge(trunk), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }), mats);
      scatter(this, this.merge(top), this.leafMat, mats, { colors: list.map(() => new THREE.Color(greens[Math.floor(r() * greens.length)])) });
    };
    plant(big, giant, crown);
    plant(small, low, lowCrown);
  }

  palmSpots() {
    const r = this.r;
    const spots = [];
    for (let k = 0; k < 900 && spots.length < 70; k++) {
      const x = -170 + r() * 350;
      const z = -230 + r() * 310;
      if (this.wild(x, z, 2.4) && this.riverAt(x, z) < 26 && !this.giants.some((p) => Math.hypot(p.x - x, p.z - z) < 4)) spots.push([x, z]);
    }
    return spots;
  }

  // Sottobosco: piante dalle foglie grandi, felci e fiori, soprattutto lungo la staccionata.
  buildUndergrowth() {
    const THREE = this.THREE;
    const r = this.r;
    // foglia ricurva lunga l e larga w, girata di a attorno alla pianta
    const leaf = (l, w, lift, a, color) => {
      const g = new THREE.PlaneGeometry(1, 1, 2, 3);
      const p = g.attributes.position;
      for (let v = 0; v < p.count; v++) {
        const t = p.getY(v) + 0.5;
        const x = p.getX(v) * w * Math.sin(Math.PI * Math.min(0.96, 0.12 + t * 0.84));
        p.setXYZ(v, x, l * (lift * t - 0.75 * t * t) + Math.abs(x) * 0.35 + 0.1, l * t * 0.85);
      }
      g.computeVertexNormals();
      return { geo: g, color, matrix: new THREE.Matrix4().makeRotationY(a) };
    };
    const ring = (n, l, w, lift, colors) => Array.from({ length: n }, (_, i) => leaf(l * (0.85 + (i % 3) * 0.12), w, lift + (i % 2) * 0.35, (i / n) * Math.PI * 2, colors[i % colors.length]));
    const broad = this.merge(ring(7, 2.1, 0.95, 1.25, ['#3f9a3a', '#2f8434', '#57ad40']));
    const fern = this.merge(ring(9, 1.7, 0.4, 0.95, ['#6cb83e', '#549f36']));
    const flower = this.merge([
      ...ring(5, 1.1, 0.5, 1.0, ['#3f9a3a']),
      ...Array.from({ length: 6 }, (_, i) => ({ geo: new THREE.ConeGeometry(0.13, 0.62, 5), color: '#ffffff', matrix: new THREE.Matrix4().makeRotationY(i * 1.05).multiply(new THREE.Matrix4().makeRotationX(1.0).setPosition(0, 1.25, 0.26)) })),
      { geo: new THREE.SphereGeometry(0.13, 7, 5), color: '#ffe45a', matrix: move(THREE, 0, 1.25, 0) },
    ]);
    const lists = [[], [], []];
    const put = (x, z) => {
      const k = r() < 0.46 ? 0 : r() < 0.72 ? 1 : 2;
      lists[k].push(this.matrix(x, this.groundHeight(x, z) - 0.1, z, r() * 6.28, 0.8 + r() * 0.8));
    };
    const T = this.track;
    for (let i = 0; i < T.n; i += 3) {
      const s = T.sample(i);
      if (s.gap || s.bridge) continue;
      for (const k of [-1, 1]) {
        if (r() < 0.3) continue;
        const p = this.at(s, k * (T.wallAt + 1.5 + r() * r() * 7), 0);
        if (this.free(p.x, p.z, 1, 0.9) && !this.nearStand(p.x, p.z)) put(p.x, p.z);
      }
    }
    for (let k = 0; k < 420; k++) {
      const x = -160 + r() * 330;
      const z = -215 + r() * 290;
      if (this.wild(x, z, 2)) put(x, z);
    }
    scatter(this, broad, this.plantMat, lists[0], { shadow: false });
    scatter(this, fern, this.plantMat, lists[1], { shadow: false });
    const petals = ['#ff5a9e', '#ff7a2e', '#ffd23f', '#c86bff', '#ff4545'].map((v) => new THREE.Color(v));
    scatter(this, flower, this.plantMat, lists[2], { shadow: false, colors: lists[2].map(() => petals[Math.floor(r() * petals.length)].clone().lerp(new THREE.Color('#ffffff'), 0.15)) });
  }

  // Liane da una parte all'altra della pista, con le foglie che pendono.
  buildVines() {
    const THREE = this.THREE;
    const T = this.track;
    const r = rng(52);
    const parts = [];
    for (let i = 30; i < T.n - 40; i += 34 + Math.floor(r() * 16)) {
      const s = T.sample(i);
      if (s.gap || s.bridge || inRange(s, [17, 19.3]) || inRange(s, T.def.scenery.log)) continue;
      const y = 12 + r() * 2.5;
      const sag = 2.6 + r() * 2;
      const W = T.wallAt + 3.5;
      const e = T.sample(i + Math.round((r() - 0.5) * 12));
      const [a, b] = [this.at(s, -W, y), this.at(e, W, y + r() * 2)];
      const pts = Array.from({ length: 9 }, (_, k) => a.clone().lerp(b, k / 8).setY(mix(a.y, b.y, k / 8) - sag * 4 * (k / 8) * (1 - k / 8)));
      const curve = new THREE.CatmullRomCurve3(pts);
      parts.push({ geo: new THREE.TubeGeometry(curve, 16, 0.13, 5), color: '#5a7a34' });
      for (let k = 1; k < 16; k++) {
        const p = curve.getPoint(k / 16);
        const l = 0.7 + r() * 1.7;
        parts.push({ geo: new THREE.ConeGeometry(0.22, l, 4), color: k % 3 ? '#4f9a38' : '#7dbb42', matrix: new THREE.Matrix4().makeRotationX(Math.PI).setPosition(p.x, p.y - l / 2, p.z) });
      }
      // i pali a cui sono legate
      for (const p of [a, b]) {
        const g = this.groundHeight(p.x, p.z);
        parts.push({ geo: new THREE.CylinderGeometry(0.3, 0.5, p.y - g + 2.5, 7), color: '#6d5236', matrix: move(THREE, p.x, (p.y + g) / 2 + 0.4, p.z) });
        parts.push({ geo: new THREE.IcosahedronGeometry(2.6, 1), color: '#3f8f3a', matrix: new THREE.Matrix4().makeScale(1, 0.6, 1).setPosition(p.x, p.y + 1.8, p.z) });
      }
    }
    const m = new THREE.Mesh(this.merge(parts), this.leafMat);
    m.castShadow = true;
    this.scene.add(m);
  }

  // Palafitte col tetto di paglia lungo il rettilineo d'arrivo, con le torce.
  buildVillage() {
    const THREE = this.THREE;
    const T = this.track;
    const r = rng(61);
    const parts = [];
    this.houses = [];
    this.torches = [];
    for (let i = 0; i < T.n; i += 11) {
      const s = T.sample(i);
      if (!inRange(s, T.def.scenery.village)) continue;
      for (const k of [-1, 1]) {
        const torch = this.at(s, k * (T.wallAt + 1.3), 0);
        if (i % 22 === 0 && !this.nearStand(torch.x, torch.z)) {
          torch.y = this.groundHeight(torch.x, torch.z);
          parts.push({ geo: new THREE.CylinderGeometry(0.1, 0.14, 3.4, 6), color: '#6b4a2a', matrix: move(THREE, torch.x, torch.y + 1.5, torch.z) });
          parts.push({ geo: new THREE.CylinderGeometry(0.28, 0.16, 0.5, 8), color: '#3a2a1a', matrix: move(THREE, torch.x, torch.y + 3.3, torch.z) });
          this.torches.push(torch.setY(torch.y + 3.6));
        }
        const w = 5.5 + r() * 2.5;
        const p = this.at(s, k * (T.wallAt + 4.5 + w / 2 + r() * 5), 0);
        if (this.nearStand(p.x, p.z) || !this.free(p.x, p.z, w / 2 + 1.5, 1) || this.houses.some((q) => q.distanceTo(p) < 12)) continue;
        this.houses.push(p.clone());
        const base = new THREE.Matrix4().makeRotationY(s.heading + (r() - 0.5) * 0.3).setPosition(p.x, this.groundHeight(p.x, p.z), p.z);
        const add = (geo, color, m) => parts.push({ geo, color, matrix: base.clone().multiply(m) });
        for (const x of [-1, 1]) for (const z of [-1, 0, 1]) add(new THREE.CylinderGeometry(0.16, 0.18, 4, 6), '#6b4a2a', move(THREE, x * w * 0.42, 1, z * w * 0.42));
        add(new THREE.BoxGeometry(w * 1.15, 0.25, w * 1.15), '#9a7040', move(THREE, 0, 2.6, 0));
        add(new THREE.BoxGeometry(w * 0.84, 2.4, w * 0.84), ['#b98a4e', '#a87a42', '#c79a5c'][this.houses.length % 3], move(THREE, 0, 3.9, 0));
        for (let z = -2; z <= 2; z++) add(new THREE.BoxGeometry(0.08, 2.4, 0.08), '#7a5430', move(THREE, k * w * 0.43, 3.9, z * w * 0.18));
        add(new THREE.BoxGeometry(0.1, 1.8, 1.1), '#4a2f18', move(THREE, k * w * 0.43, 3.6, 0));
        add(new THREE.ConeGeometry(w * 0.9, 1.6, 10), '#a8843e', move(THREE, 0, 5.5, 0));
        add(new THREE.ConeGeometry(w * 0.72, 3, 10), '#cba552', move(THREE, 0, 6.8, 0));
        add(new THREE.BoxGeometry(0.1, 0.1, 3.2), '#8a6238', new THREE.Matrix4().makeRotationZ(0).setPosition(k * w * 0.6, 3.5, 0));
      }
    }
    const m = new THREE.Mesh(this.merge(parts), this.stoneMat);
    m.castShadow = true;
    m.receiveShadow = true;
    this.scene.add(m);
  }

  // Rovine: la piramide a gradoni con la scala, il portale di pietra sopra la pista, colonne spezzate e i testoni di
  // Ayo col muschio.
  buildRuins() {
    const THREE = this.THREE;
    const T = this.track;
    const r = rng(71);
    const at = (x, y, z) => move(THREE, x, y, z);
    const parts = [];
    const stone = () => ['#8f8c78', '#9c9880', '#828270', '#7f8a62'][Math.floor(r() * 4)];
    const y0 = this.groundHeight(PYRAMID.x, PYRAMID.z) - 3;
    const P = (geo, color, m) => parts.push({ geo, color, matrix: at(PYRAMID.x, y0, PYRAMID.z).multiply(m) });
    for (let i = 0; i < 6; i++) {
      const w = 30 - i * 4.4;
      P(new THREE.BoxGeometry(w, 3.6, w), i % 2 ? '#8b8973' : '#97947d', at(0, 1.8 + i * 3.6, 0));
      P(new THREE.BoxGeometry(w + 0.5, 0.5, w + 0.5), '#6f8f48', at(0, 3.5 + i * 3.6, 0)); // muschio sui gradoni
    }
    for (const turn of [0, Math.PI]) {
      const side = new THREE.Matrix4().makeRotationY(turn);
      for (let k = 0; k < 24; k++) P(new THREE.BoxGeometry(5, 0.95, 1), k % 2 ? '#a8a48c' : '#b2ae96', side.clone().multiply(at(0, 0.45 + k * 0.9, 16.2 - k * 0.58)));
    }
    P(new THREE.BoxGeometry(7, 4.4, 7), '#a09c84', at(0, 23.6, 0));
    P(new THREE.BoxGeometry(2, 3, 7.2), '#26241c', at(0, 23, 0));
    P(new THREE.BoxGeometry(8.4, 0.9, 8.4), '#6f8f48', at(0, 26.2, 0));
    // portale sopra la pista
    const s = T.sample(T.indexOf(T.def.scenery.gate));
    const gate = new THREE.Matrix4().makeRotationY(s.heading).setPosition(s.pos);
    const G = (geo, color, m) => parts.push({ geo, color, matrix: gate.clone().multiply(m) });
    const W = T.wallAt + 2.2;
    for (const k of [-1, 1]) {
      for (let i = 0; i < 5; i++) G(new THREE.BoxGeometry(3.6 - (i % 2) * 0.3, 2.5, 3.6 - (i % 2) * 0.3), stone(), at(k * W, i * 2.4, 0));
    }
    G(new THREE.BoxGeometry(W * 2 + 5, 2.2, 3.6), '#97947d', at(0, 12, 0));
    G(new THREE.BoxGeometry(W * 2 + 6, 0.8, 4.4), '#6f8f48', at(0, 13.4, 0));
    for (let i = -4; i <= 4; i++) G(new THREE.BoxGeometry(1.4, 1.2, 0.5), i % 2 ? '#c8a64a' : '#5f8f7a', at(i * 3, 12, 1.75).multiply(at(0, 0, 0)));
    for (let i = -4; i <= 4; i++) G(new THREE.BoxGeometry(1.4, 1.2, 0.5), i % 2 ? '#c8a64a' : '#5f8f7a', at(i * 3, 12, -1.75));
    for (let i = -5; i <= 5; i++) G(new THREE.ConeGeometry(0.3, 1.4 + (i * i) % 3, 4), '#4f9a38', new THREE.Matrix4().makeRotationX(Math.PI).setPosition(i * 2.6 + 0.8, 10.2, 1.6));
    // colonne spezzate e blocchi caduti ai lati
    const [from, to] = T.def.scenery.ruins.map((p) => T.indexOf(p));
    for (let i = from; i < to; i += 9) {
      const q = T.sample(i);
      for (const k of [-1, 1]) {
        if (Math.abs(i - s.i) < 9 || r() < 0.25) continue;
        const p = this.at(q, k * (T.wallAt + 2.4 + r() * 1.6), 0);
        const y = this.groundHeight(p.x, p.z);
        const h = 2 + r() * 5;
        parts.push({ geo: new THREE.CylinderGeometry(0.9, 1, h, 10), color: stone(), matrix: at(p.x, y + h / 2 - 0.4, p.z) });
        parts.push({ geo: new THREE.CylinderGeometry(1.02, 1.02, 0.4, 10), color: '#6f8f48', matrix: at(p.x, y + h - 0.4, p.z) });
        parts.push({ geo: new THREE.BoxGeometry(1.6, 1.1, 1.3), color: stone(), matrix: new THREE.Matrix4().makeRotationY(r() * 3).setPosition(p.x + 2.4 * q.tangent.x, y + 0.3, p.z + 2.4 * q.tangent.z) });
      }
    }
    const m = new THREE.Mesh(this.merge(parts), this.stoneMat);
    m.castShadow = true;
    m.receiveShadow = true;
    this.scene.add(m);
    // testoni: due al portale e altri nella foresta, che guardano chi arriva
    const head = ayoHead(this, 5.2, mossy);
    const heads = [];
    for (const [p, k, x] of [[11.85, -1, 5], [12.72, 1, 5], [14.35, 1, 5], [5.6, 1, 5], [3.4, -1, 5.5], [23.6, 1, 5.5]]) {
      const q = T.sample(T.indexOf(p));
      const v = this.at(q, k * (T.wallAt + x), 0);
      this.houses.push(v.clone());
      heads.push(this.matrix(v.x, this.groundHeight(v.x, v.z) - 0.7, v.z, q.heading + Math.PI - k * 0.45));
    }
    this.instance(head, this.stoneMat, heads);
  }

  // Il tronco cavo di un albero gigante: ci si passa dentro. Fuori corteccia e muschio, dentro legno e funghi.
  buildLog() {
    const THREE = this.THREE;
    const T = this.track;
    const [from, to] = T.def.scenery.log.map((p) => T.indexOf(p));
    const W = T.wallAt + 1.1;
    const H = 12.5;
    const inside = [new THREE.Color('#8a5c30'), new THREE.Color('#b98548')];
    const bark = [new THREE.Color('#5a4128'), new THREE.Color('#7a5c3c'), new THREE.Color('#5f9238')];
    vault(this, from, to, W, H, {
      color: (c, i, j) => c.copy(inside[0]).lerp(inside[1], smooth(0.3, 0.7, fbm(i * 1.4, j * 0.12, 3))),
      material: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, emissive: '#4a2a10', emissiveIntensity: 0.35, side: THREE.DoubleSide, flatShading: true }),
    });
    vault(this, from, to, W + 1.8, H + 1.8, {
      color: (c, i, j) => c.copy(bark[0]).lerp(bark[1], fbm(i * 1.7, j * 0.2, 2)).lerp(bark[2], smooth(4, 7, Math.min(i, 16 - i)) * smooth(0.35, 0.55, fbm(i * 0.5, j * 0.3 + 4, 2))),
      material: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, side: THREE.DoubleSide, flatShading: true }),
    });
    // anelli di legno alle due bocche
    const ringMat = new THREE.MeshStandardMaterial({ color: '#d2a468', roughness: 0.9, flatShading: true });
    for (const i of [from, to]) {
      const s = T.sample(i);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(1, 0.09, 6, 30, Math.PI), ringMat);
      ring.scale.set(W + 1.8, H + 1.8, 14);
      ring.position.copy(this.at(s, 0, -0.7));
      ring.rotation.y = s.heading;
      this.scene.add(ring);
    }
    // funghi luminosi lungo le pareti
    const r = rng(15);
    const caps = [];
    const colors = [];
    const tints = ['#5affc8', '#ffd45a', '#ff8ad0', '#7ab8ff'].map((v) => new THREE.Color(v));
    for (let i = from + 3; i < to - 2; i += 2) {
      const s = T.sample(i);
      for (const k of [-1, 1]) {
        const a = 0.12 + r() * 0.75;
        const p = this.at(s, k * Math.cos(a) * W, Math.sin(a) * H - 0.7);
        caps.push(this.matrix(p.x, p.y, p.z, r() * 6, 0.35 + r() * 0.55));
        colors.push(tints[Math.floor(r() * tints.length)]);
      }
    }
    const cap = new THREE.SphereGeometry(1, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2);
    this.instance(cap, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), caps, { colors, shadow: false });
  }

  // La cascata che cade dalla rupe nella gola del salto.
  buildFalls() {
    const THREE = this.THREE;
    const top = this.groundHeight(FALLS.x, FALLS.z - 10) + 0.6;
    this.fallsTex = fallsTexture(THREE);
    const add = (w, dz, opacity, x = 0) => {
      const map = this.fallsTex.clone();
      map.needsUpdate = true;
      map.repeat.set(w / 10, 1.4);
      const g = new THREE.PlaneGeometry(w, top + 1, 8, 8);
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const t = p.getY(i) / (top + 1) + 0.5;
        p.setZ(i, dz - 5 * t ** 5 + Math.cos(p.getX(i) * 0.7) * 0.4);
      }
      g.computeVertexNormals();
      const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map, transparent: true, opacity, depthWrite: false, roughness: 0.4, emissive: '#a8dcea', emissiveIntensity: 0.25, side: THREE.DoubleSide }));
      m.position.set(FALLS.x + x, (top + 1) / 2 - 1, FALLS.z);
      m.renderOrder = 2;
      this.scene.add(m);
      return map;
    };
    this.fallMaps = [add(FALLS.w, 0, 0.95), add(FALLS.w * 0.6, 1.4, 0.75, -2)];
    // rocce ai lati e ai piedi
    const r = rng(83);
    const rocks = [];
    for (let i = 0; i < 26; i++) {
      const k = i % 2 ? 1 : -1;
      const foot = i > 15;
      const s = foot ? 1.2 + r() * 1.6 : 2 + r() * 2.6;
      rocks.push(new THREE.Matrix4().compose(
        new THREE.Vector3(FALLS.x + (foot ? (r() - 0.5) * FALLS.w * 1.3 : k * (FALLS.w / 2 + 1 + r() * 2.5)), foot ? 0 : (i / 15) * top, FALLS.z + (foot ? 3 + r() * 5 : -1 + r() * 2)),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(r() * 3, r() * 3, 0)), new THREE.Vector3(s, s, s),
      ));
    }
    this.instance(new THREE.DodecahedronGeometry(1, 0), new THREE.MeshStandardMaterial({ color: '#6c6c5c', roughness: 0.9, flatShading: true }), rocks);
  }

  // Laguna: ninfee giganti coi fiori e due canoe.
  buildLagoon() {
    const THREE = this.THREE;
    const r = rng(91);
    const L = this.track.def.scenery.lagoon;
    const pads = [];
    const flowers = [];
    for (let k = 0; k < 60 && pads.length < 26; k++) {
      const a = r() * 6.28;
      const d = Math.sqrt(r()) * (L.r - 1);
      const s = 0.8 + r() * 1.1;
      const p = new THREE.Vector3(L.x + Math.cos(a) * d, 0.08, L.z + Math.sin(a) * d);
      if (pads.some((q) => q.p.distanceTo(p) < q.s + s + 0.1)) continue;
      pads.push({ p, s });
      if (pads.length % 3 === 0) flowers.push(this.matrix(p.x + s * 0.3, 0.2, p.z, a, 0.8));
    }
    const pad = this.merge([
      { geo: new THREE.CylinderGeometry(1, 0.96, 0.08, 18, 1, false, 0.2, 5.9), color: '#5aa845' },
      { geo: new THREE.TorusGeometry(0.98, 0.07, 5, 18, 5.9), color: '#9a5a4a', matrix: new THREE.Matrix4().makeRotationX(Math.PI / 2).multiply(new THREE.Matrix4().makeRotationZ(1.37)) },
    ]);
    this.instance(pad, this.plantMat, pads.map(({ p, s }) => this.matrix(p.x, p.y, p.z, s * 9, s, 1)));
    const petals = [];
    for (let i = 0; i < 10; i++) petals.push({ geo: new THREE.ConeGeometry(0.16, 0.8, 4), color: i % 2 ? '#ff9ac8' : '#ffd6ea', matrix: new THREE.Matrix4().makeRotationY(i * 0.63).multiply(new THREE.Matrix4().makeRotationX(i % 2 ? 0.95 : 0.5).setPosition(0, 0.25, 0.2)) });
    this.instance(this.merge(petals), this.plantMat, flowers);
    const canoe = this.merge([
      { geo: new THREE.CapsuleGeometry(0.55, 4.6, 5, 10), color: '#7a4f2a', matrix: new THREE.Matrix4().makeScale(1, 0.55, 1).multiply(new THREE.Matrix4().makeRotationX(Math.PI / 2)) },
      { geo: new THREE.CapsuleGeometry(0.4, 4.4, 5, 10), color: '#3a2614', matrix: new THREE.Matrix4().makeScale(1, 0.4, 1).multiply(new THREE.Matrix4().makeRotationX(Math.PI / 2)).premultiply(move(THREE, 0, 0.2, 0)) },
      { geo: new THREE.BoxGeometry(1.2, 0.08, 0.3), color: '#c89a5a', matrix: move(THREE, 0, 0.32, -0.8) },
      { geo: new THREE.BoxGeometry(1.2, 0.08, 0.3), color: '#c89a5a', matrix: move(THREE, 0, 0.32, 0.9) },
    ]);
    this.instance(canoe, this.stoneMat, [this.matrix(L.x + 6, 0.15, L.z + 5, 0.7), this.matrix(L.x - 7, 0.15, L.z + 7, 2.2)]);
  }

  // Pappagalli in volo a stormi (ali che battono) e tucani posati sulla staccionata.
  buildBirds() {
    const THREE = this.THREE;
    const at = (x, y, z) => move(THREE, x, y, z);
    const body = this.merge([
      { geo: new THREE.CapsuleGeometry(0.2, 0.6, 5, 10), color: '#ffffff', matrix: new THREE.Matrix4().makeRotationX(Math.PI / 2) },
      { geo: new THREE.SphereGeometry(0.2, 10, 8), color: '#ffffff', matrix: at(0, 0.1, 0.55) },
      { geo: new THREE.ConeGeometry(0.09, 0.28, 6), color: '#2a2420', matrix: new THREE.Matrix4().makeRotationX(2).setPosition(0, 0.06, 0.78) },
      { geo: new THREE.BoxGeometry(0.16, 0.05, 1.3), color: '#ffd84a', matrix: at(0, 0, -1) },
    ]);
    const wing = (k) => {
      const g = new THREE.PlaneGeometry(1.2, 0.6);
      g.rotateX(-Math.PI / 2);
      g.translate(k * 0.68, 0, 0);
      const tip = new THREE.PlaneGeometry(0.5, 0.42);
      tip.rotateX(-Math.PI / 2);
      tip.translate(k * 1.45, 0, -0.08);
      return this.merge([{ geo: g, color: '#ffffff' }, { geo: tip, color: '#ffd84a' }]);
    };
    const colors = ['#e8262e', '#1f78e0', '#22a84a', '#ff7a1a'].map((v) => new THREE.Color(v));
    const zero = Array.from({ length: BIRDS }, () => new THREE.Matrix4());
    const tint = { colors: zero.map((_, i) => colors[i % colors.length]), shadow: false };
    this.birds = [body, wing(-1), wing(1)].map((g) => this.instance(g, this.plantMat, zero, tint));
    for (const m of this.birds) m.frustumCulled = false;
    this.flocks = [[20, 24, -20, 46], [-80, 34, -90, 40], [70, 40, -150, 50]];
    this.moveBirds();
    // tucani
    const toucan = this.merge([
      { geo: new THREE.CapsuleGeometry(0.24, 0.4, 5, 10), color: '#16161c', matrix: new THREE.Matrix4().makeRotationX(-0.4).setPosition(0, 0.45, 0) },
      { geo: new THREE.SphereGeometry(0.23, 10, 8), color: '#16161c', matrix: at(0, 0.92, 0.12) },
      { geo: new THREE.SphereGeometry(0.2, 10, 8), color: '#fff6e0', matrix: at(0, 0.78, 0.2) },
      { geo: new THREE.CapsuleGeometry(0.1, 0.5, 5, 8), color: '#ff9a1e', matrix: new THREE.Matrix4().makeRotationX(Math.PI / 2 + 0.2).setPosition(0, 0.88, 0.55) },
      { geo: new THREE.SphereGeometry(0.09, 8, 6), color: '#1a1a1a', matrix: at(0, 0.8, 0.9) },
      ...[-1, 1].map((k) => ({ geo: new THREE.SphereGeometry(0.06, 6, 5), color: '#4ac8ff', matrix: at(k * 0.19, 0.98, 0.24) })),
      { geo: new THREE.BoxGeometry(0.22, 0.05, 0.6), color: '#16161c', matrix: new THREE.Matrix4().makeRotationX(-0.9).setPosition(0, 0.1, -0.35) },
    ]);
    const T = this.track;
    const r = rng(19);
    const perched = [];
    for (let i = 20; i < T.n; i += 29) {
      const s = T.sample(i);
      if (s.gap || s.bridge) continue;
      const k = r() < 0.5 ? -1 : 1;
      const p = this.at(s, k * (T.wallAt + 0.25), T.def.wall);
      perched.push(this.matrix(p.x, p.y, p.z, s.heading + Math.PI - k * 0.9, 1.15));
    }
    scatter(this, toucan, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 }), perched, { shadow: false });
  }

  moveBirds() {
    const THREE = this.THREE;
    const flap = new THREE.Matrix4();
    for (let i = 0; i < BIRDS; i++) {
      const [x, y, z, R] = this.flocks[i % this.flocks.length];
      const row = Math.floor(i / this.flocks.length);
      const a = this.time * (8 / R) - row * 0.07 + i * 2.1 - row * this.flocks.length * 2.1;
      const rr = R + (row % 2 ? 2.4 : -2.4) * Math.ceil(row / 2);
      const m = this.matrix(x + Math.cos(a) * rr, y + Math.sin(this.time * 0.7 + i) * 1.5, z + Math.sin(a) * rr, -a, 1.5);
      m.multiply(flap.makeRotationZ(0.3));
      this.birds[0].setMatrixAt(i, m);
      const w = Math.sin(this.time * 9 + i * 1.9) * 0.65 + 0.15;
      this.birds[1].setMatrixAt(i, m.clone().multiply(flap.makeRotationZ(-w)));
      this.birds[2].setMatrixAt(i, m.clone().multiply(flap.makeRotationZ(w)));
    }
    for (const b of this.birds) b.instanceMatrix.needsUpdate = true;
  }

  // Coccodrilli che galleggiano nel fiume e pesci che saltano accanto ai ponti.
  buildRiverLife() {
    const THREE = this.THREE;
    const at = (x, y, z) => move(THREE, x, y, z);
    const croc = this.merge([
      { geo: new THREE.CapsuleGeometry(0.5, 2, 5, 10), color: '#5a7a3a', matrix: new THREE.Matrix4().makeScale(1.1, 0.6, 1).multiply(new THREE.Matrix4().makeRotationX(Math.PI / 2)) },
      { geo: new THREE.BoxGeometry(0.62, 0.3, 1.4), color: '#66883f', matrix: at(0, 0.02, 2.1) },
      { geo: new THREE.ConeGeometry(0.4, 2.6, 6), color: '#5a7a3a', matrix: new THREE.Matrix4().makeRotationX(-Math.PI / 2).setPosition(0, -0.05, -2.6) },
      ...[-1, 1].map((k) => ({ geo: new THREE.SphereGeometry(0.16, 8, 6), color: '#ffe04a', matrix: at(k * 0.24, 0.3, 1.5) })),
      ...[-1, 1].map((k) => ({ geo: new THREE.SphereGeometry(0.07, 6, 5), color: '#111111', matrix: at(k * 0.27, 0.36, 1.62) })),
      ...[0, 1, 2, 3, 4, 5].map((i) => ({ geo: new THREE.ConeGeometry(0.13, 0.3, 4), color: '#466030', matrix: at(0, 0.36, 0.8 - i * 0.5) })),
    ]);
    const S = this.track.def.scenery;
    this.crocs = [[-12, -44], [4, -2], [33, 5], [84, -118], [66, -146], [S.lagoon.x - 3, S.lagoon.z - 6]].map(([x, z], i) => ({ x, z, phase: i * 1.8 }));
    this.crocMesh = this.instance(croc, this.stoneMat, this.crocs.map(() => new THREE.Matrix4()));
    const fish = this.merge([
      { geo: new THREE.SphereGeometry(0.4, 10, 8), color: '#ff8a3a', matrix: new THREE.Matrix4().makeScale(0.5, 0.8, 1.3) },
      { geo: new THREE.ConeGeometry(0.34, 0.5, 4), color: '#ffc04a', matrix: new THREE.Matrix4().makeRotationX(Math.PI / 2).setPosition(0, 0, -0.65) },
      ...[-1, 1].map((k) => ({ geo: new THREE.SphereGeometry(0.07, 6, 5), color: '#111111', matrix: at(k * 0.18, 0.1, 0.3) })),
    ]);
    this.fish = [];
    for (const p of [8, 22.75, 18.5]) {
      const s = this.track.sample(this.track.indexOf(p));
      for (let k = 0; k < 4; k++) {
        const q = this.at(s, (k % 2 ? 1 : -1) * (this.track.wallAt + 3 + k), 0);
        this.fish.push({ x: q.x, z: q.z, a: s.heading + k * 1.5, phase: k * 0.8 + p, h: s.gap ? 7 : s.pos.y + 3.5 });
      }
    }
    this.fishMesh = this.instance(fish, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35, metalness: 0.2 }), this.fish.map(() => new THREE.Matrix4()));
    for (const m of [this.crocMesh, this.fishMesh]) m.frustumCulled = false;
    this.moveRiverLife();
  }

  moveRiverLife() {
    const THREE = this.THREE;
    const pitch = new THREE.Matrix4();
    this.crocs.forEach((c, i) => {
      const a = this.time * 0.18 + c.phase;
      this.crocMesh.setMatrixAt(i, this.matrix(c.x + Math.cos(a) * 2.2, 0.02 + Math.sin(this.time + i) * 0.05, c.z + Math.sin(a) * 2.2, -a, 1.1));
    });
    this.crocMesh.instanceMatrix.needsUpdate = true;
    this.fish.forEach((f, i) => {
      // un salto ogni 3 secondi circa, lungo 1,4 secondi
      const u = ((this.time + f.phase) % 3.1) / 1.4;
      const y = u < 1 ? 4 * u * (1 - u) * f.h - 0.4 : -2;
      const m = this.matrix(f.x + Math.sin(f.a) * u * 3.4, y, f.z + Math.cos(f.a) * u * 3.4, f.a, 1.2);
      this.fishMesh.setMatrixAt(i, m.multiply(pitch.makeRotationX((u - 0.5) * 2)));
    });
    this.fishMesh.instanceMatrix.needsUpdate = true;
  }

  // All'orizzonte: colline verdi e montagne dalla cima piatta tra la foschia.
  buildMountains() {
    const THREE = this.THREE;
    const r = rng(44);
    const haze = new THREE.Color(this.colors.horizon);
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true, fog: false, flatShading: true });
    const c = new THREE.Color();
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2 + (r() - 0.5) * 0.2;
      const d = 640 + r() * 420;
      const h = 130 + r() * 190;
      const w = 80 + r() * 110;
      const g = new THREE.CylinderGeometry(w * 0.8, w * 1.35, h, 18, 6).toNonIndexed();
      const p = g.attributes.position;
      const colors = [];
      for (let v = 0; v < p.count; v++) {
        const [x, y, z] = [p.getX(v), p.getY(v), p.getZ(v)];
        const ang = Math.atan2(z, x);
        const t = y / h + 0.5;
        const k = 0.72 + fbm(Math.cos(ang) * 3 + i * 5, Math.sin(ang) * 3 + t * 1.2, 3) * 0.66;
        p.setXYZ(v, x * k * 1.25, y, z * k);
        c.set(t > 0.9 || t < 0.38 ? '#3f8a44' : '#7d8a78').lerp(haze, 0.42 + smooth(640, 1060, d) * 0.3);
        colors.push(c.r, c.g, c.b);
      }
      g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
      g.computeVertexNormals();
      g.translate(Math.sin(a) * d, h / 2 - 15, -75 - Math.cos(a) * d);
      this.scene.add(new THREE.Mesh(g, mat));
    }
  }

  // ------------------------------------------------------------------ ogni fotogramma

  update(dt, focus) {
    super.update(dt, focus);
    this.pollen();
    this.moveBirds();
    this.moveRiverLife();
    this.fallMaps.forEach((m, i) => {
      m.offset.y = this.time * (0.75 + i * 0.25);
    });
    const P = this.particles;
    // spruzzi ai piedi della cascata e fuoco delle torce, solo da vicino
    if (Math.hypot(focus.x - FALLS.x, focus.z - FALLS.z) < 130 && Math.random() < 0.7) {
      P.puff({ x: FALLS.x + (Math.random() - 0.5) * FALLS.w, y: 1, z: FALLS.z + 3 + Math.random() * 3, vx: Math.random() - 0.5, vy: 2 + Math.random() * 3, vz: 1.5 + Math.random() * 2, life: 2, size: 2, grow: 3.4, color: [0.88, 0.97, 1], drag: 0.6, alpha: 0.3 });
    }
    const t = this.torches[Math.floor(Math.random() * this.torches.length)];
    if (t && t.distanceTo(focus) < 60) P.spark({ x: t.x, y: t.y, z: t.z, vx: Math.random() - 0.5, vy: 1.5 + Math.random(), vz: Math.random() - 0.5, life: 0.5, size: 0.5, color: [1.8, 0.75, 0.15] });
  }
}

// Pietra dei testoni: grigia, scura dove il disegno è scuro, col muschio a chiazze.
function mossy(c, light, x, y) {
  c.set('#4c4c40').lerp(new c.constructor('#dcd8c0'), Math.min(1, light * 1.25));
  // (più in alto che in basso, così la faccia si riconosce)
  if (fbm(x * 0.28, y * 0.28, 2) > 0.42 + y * 0.016) c.lerp(new c.constructor('#7fb04a'), 0.55);
}

// ------------------------------------------------------------------ immagini

// Sentiero di terra umida coi solchi delle ruote, le pozzanghere e le foglie cadute.
function dirtTexture(THREE) {
  return image(THREE, 512, 256, (ctx) => {
    const r = rng(12);
    ctx.fillStyle = '#8f6540';
    ctx.fillRect(0, 0, 512, 256);
    for (let i = 0; i < 110; i++) {
      ctx.fillStyle = r() < 0.5 ? 'rgba(190,140,90,0.18)' : 'rgba(70,42,22,0.16)';
      ctx.beginPath();
      ctx.ellipse(r() * 512, r() * 256, 12 + r() * 46, 6 + r() * 16, r() * 3, 0, Math.PI * 2);
      ctx.fill();
    }
    for (const x of [110, 168, 320, 380]) {
      ctx.fillStyle = 'rgba(66,38,18,0.38)';
      ctx.fillRect(x, 0, 26, 256);
      ctx.fillStyle = 'rgba(48,26,12,0.4)';
      for (let y = 0; y < 256; y += 16) ctx.fillRect(x + 3 + ((y / 16) % 2) * 10, y, 9, 9);
    }
    for (let i = 0; i < 60; i++) {
      ctx.fillStyle = ['#5f8f35', '#a8a03c', '#c07a2e'][Math.floor(r() * 3)];
      ctx.save();
      ctx.translate(r() * 512, r() * 256);
      ctx.rotate(r() * 6);
      ctx.beginPath();
      ctx.ellipse(0, 0, 6, 2.6, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    for (let i = 0; i < 1100; i++) {
      ctx.fillStyle = r() < 0.5 ? 'rgba(210,165,110,0.4)' : 'rgba(50,28,14,0.4)';
      ctx.fillRect(r() * 512, r() * 256, 2, 2);
    }
  });
}

// Bordo del sentiero: terra scura con le radici.
function rootsTexture(THREE) {
  return image(THREE, 64, 256, (ctx) => {
    const r = rng(27);
    ctx.fillStyle = '#4f3a22';
    ctx.fillRect(0, 0, 64, 256);
    ctx.lineCap = 'round';
    for (let i = 0; i < 11; i++) {
      const y = r() * 256;
      for (const [w, color] of [[9, '#2f2010'], [6, '#a07848']]) {
        ctx.strokeStyle = color;
        ctx.lineWidth = w;
        ctx.beginPath();
        ctx.moveTo(-4, y);
        ctx.quadraticCurveTo(32, y + 26 * (i % 2 ? 1 : -1), 68, y + 8);
        ctx.stroke();
      }
    }
    for (let i = 0; i < 40; i++) {
      ctx.fillStyle = r() < 0.6 ? '#5f9a38' : '#7fb544';
      ctx.fillRect(r() * 64, r() * 256, 4, 4);
    }
  });
}

// Staccionata: tre tronchi uno sopra l'altro legati con le corde.
function logsTexture(THREE) {
  return image(THREE, 256, 64, (ctx) => {
    const r = rng(37);
    for (let k = 0; k < 3; k++) {
      const y = k * 21.4;
      const g = ctx.createLinearGradient(0, y, 0, y + 21);
      g.addColorStop(0, '#5e3f22');
      g.addColorStop(0.35, '#b07f4a');
      g.addColorStop(1, '#4a3018');
      ctx.fillStyle = g;
      ctx.fillRect(0, y, 256, 21.4);
      for (let i = 0; i < 16; i++) {
        ctx.fillStyle = 'rgba(60,36,16,0.35)';
        ctx.fillRect(r() * 256, y + 3 + r() * 14, 14 + r() * 40, 1.5);
      }
    }
    for (const x of [28, 156]) {
      for (let i = 0; i < 5; i++) {
        ctx.fillStyle = i % 2 ? '#e2c68a' : '#c4a060';
        ctx.fillRect(x + i * 4, 0, 4, 64);
      }
    }
    for (let i = 0; i < 22; i++) {
      ctx.fillStyle = r() < 0.5 ? '#5f9a38' : '#7fb544';
      ctx.beginPath();
      ctx.arc(r() * 256, r() * 14 + 50 * (i % 2), 3 + r() * 5, 0, 7);
      ctx.fill();
    }
  });
}

// Assi dei ponti (messe di traverso).
function planksTexture(THREE) {
  return image(THREE, 256, 256, (ctx) => {
    const r = rng(47);
    for (let y = 0; y < 256; y += 32) {
      const v = r() * 30;
      ctx.fillStyle = `rgb(${158 + v},${112 + v * 0.8},${66 + v * 0.6})`;
      ctx.fillRect(0, y, 256, 32);
      ctx.fillStyle = 'rgba(50,28,12,0.75)';
      ctx.fillRect(0, y + 29, 256, 3);
      for (let i = 0; i < 9; i++) {
        ctx.fillStyle = 'rgba(80,48,22,0.3)';
        ctx.fillRect(r() * 256, y + 4 + r() * 22, 20 + r() * 80, 1.5);
      }
      ctx.fillStyle = '#3a2614';
      for (const x of [12, 240]) ctx.fillRect(x, y + 12, 5, 5);
    }
  });
}

// Acqua che cade: righe verticali bianche e azzurre.
function fallsTexture(THREE) {
  return image(THREE, 256, 512, (ctx) => {
    const r = rng(57);
    ctx.fillStyle = 'rgba(120,205,220,0.82)';
    ctx.fillRect(0, 0, 256, 512);
    for (let i = 0; i < 240; i++) {
      ctx.fillStyle = `rgba(${r() < 0.75 ? '255,255,255' : '70,165,190'},${0.2 + r() * 0.5})`;
      const y = r() * 512;
      const h = 50 + r() * 190;
      const x = r() * 256;
      const w = 2 + r() * 7;
      ctx.fillRect(x, y, w, h);
      ctx.fillRect(x, y - 512, w, h);
    }
  });
}
