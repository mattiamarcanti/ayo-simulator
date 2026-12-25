// Il mondo 3D di Ayolandia SkyFly: si vola coi deltaplani nel cielo sopra Ayolandia. Parte da KartWorld
// (world.js) in due modi:
// - sotto c'è tutta l'isola di Ayolandia, quella del primo circuito (terreno, mare, strada, paese, palme,
//   alberi, tribuna, faro), costruita con la pista del Circuito di Ayolandia (`onIsland`) e circondata dal
//   mare; da lassù non fa ombre, così pesa poco;
// - in alto c'è il percorso: una corrente d'aria trasparente con le scie di vento che scorrono, banchi di
//   nuvole ai lati (rallentano, come l'erba) e, oltre, i festoni di bandierine appesi ai palloncini (al posto
//   dei muretti). I pannelli turbo sono anelli di vento da attraversare.
// Paesaggio del cielo: nuvole, arcobaleno e tunnel di nuvole sopra il percorso, isole volanti (quella grande
// col faro è al centro della spirale), mongolfiere, il dirigibile AYO, l'aereo con lo striscione, i gabbiani.
import { KartWorld, fbm, gridSlot, mergeAll, mix, smooth } from './world.js';
import { bannerTexture, checkerTexture } from './textures.js';
import { CIRCUITS, Track } from './track.js';

const SKY = { zenith: '#2676e0', horizon: '#c4e6ff', haze: '#c4e6ff', ground: '#6fbfe0' };
const RAINBOW = ['#ff4d5e', '#ff9a3a', '#ffe04a', '#4fdc6e', '#3fc4ff', '#5a78ff', '#b06bff'];
const PARTY = ['#ff4f5a', '#ffd23f', '#3fc8ff', '#5fe06a', '#ff8ad8', '#ff9a3a'];
const LANE_Y = -0.5; // la corrente d'aria si disegna un po' sotto i deltaplani
const SEA_FLOOR = -8;

export class SkyWorld extends KartWorld {
  skyColors() {
    return SKY;
  }

  // Esegue `build` con la pista del Circuito di Ayolandia al posto di quella nel cielo: così i pezzi di
  // KartWorld costruiscono l'isola di sotto.
  onIsland(build) {
    const lane = this.track;
    this.island ??= new Track(CIRCUITS.ayolandia);
    this.track = this.island;
    try {
      build();
    } finally {
      this.track = lane;
    }
  }

  // ------------------------------------------------------------------ cielo e isola

  buildSky() {
    super.buildSky();
    // si vede lontano: foschia più leggera, e la telecamera non disegna le cose a meno di mezzo metro
    // (così in lontananza mare e spiagge non sfarfallano)
    this.scene.fog.near = 220;
    this.scene.fog.far = 1500;
    this.camera.near = 0.5;
  }

  buildLights() {
    super.buildLights();
    // da sotto arriva la luce del mare e delle nuvole; le ombre solo tra i deltaplani
    this.hemi.groundColor.set('#8fbfe0');
    this.hemi.intensity = 1.05;
    this.sun.shadow.camera.far = 200;
  }

  // Lontano dal centro la terra scende nel mare: da lassù si vedono le coste tutto attorno.
  naturalHeight(x, z) {
    const edge = 375 + (fbm(x * 0.007 + 9, z * 0.007 - 4, 3) - 0.5) * 170;
    return mix(super.naturalHeight(x, z), SEA_FLOOR, smooth(edge - 80, edge + 25, Math.hypot(x, z + 80)));
  }

  buildTerrain() {
    this.onIsland(() => super.buildTerrain());
    this.terrain.receiveShadow = false;
  }

  buildWater() {
    super.buildWater();
    this.water.receiveShadow = false;
    // da 100 metri di altezza le onde sono piccole e il mare luccica meno (se no sembra di volare rasenti)
    this.waterNormal.repeat.set(620, 620);
    this.water.material.normalScale.set(0.22, 0.22);
    this.water.material.roughness = 0.3;
    this.water.material.color.set('#1496c4');
    // fondale tutto attorno al terreno, dello stesso blu
    const THREE = this.THREE;
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(4200, 4200), new THREE.MeshStandardMaterial({ color: '#1a5f79', roughness: 1 }));
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(0, SEA_FLOOR - 0.6, -80);
    this.scene.add(floor);
  }

  // ------------------------------------------------------------------ corrente d'aria

  buildRoad() {
    const THREE = this.THREE;
    // la strada e il traguardo del Circuito di Ayolandia, visti dall'alto
    this.onIsland(() => {
      super.buildRoad();
      super.buildStart();
    });
    this.scene.traverse((o) => {
      if (o.isMesh) o.castShadow = o.receiveShadow = false;
    });
    const T = this.track;
    const hw = T.halfWidth;
    const edge = hw + T.curb;
    this.windTex = windTexture(THREE, this.r);
    const lane = new THREE.Mesh(
      this.ribbon((s) => this.at(s, -hw, LANE_Y), (s) => this.at(s, hw, LANE_Y), { vScale: 36 }),
      new THREE.MeshBasicMaterial({ map: this.windTex, transparent: true, opacity: 0.8, depthWrite: false, side: THREE.DoubleSide }),
    );
    lane.renderOrder = 1;
    // bordi: strisce bianche che scorrono
    this.edgeTex = dashTexture(THREE);
    const edgeMat = new THREE.MeshBasicMaterial({ map: this.edgeTex, transparent: true, depthWrite: false, side: THREE.DoubleSide });
    this.scene.add(lane);
    for (const k of [-1, 1]) {
      const m = new THREE.Mesh(this.ribbon((s) => this.at(s, k * hw, LANE_Y + 0.02), (s) => this.at(s, k * edge, LANE_Y + 0.02), { vScale: 5 }), edgeMat);
      m.renderOrder = 1;
      this.scene.add(m);
    }
    this.buildCloudBanks();
    this.buildFestoons();
  }

  // Materiale delle nuvole: bianche al sole, azzurrine sotto (senza riflessi: pesano poco).
  cloudMaterial() {
    return this._cloudMat ?? (this._cloudMat = new this.THREE.MeshLambertMaterial({ color: '#ffffff', emissive: '#c3dcf5', emissiveIntensity: 0.55 }));
  }

  // Un gruppo di pezzi uguali diviso in tratti lungo il percorso: così si disegnano solo quelli inquadrati.
  // items: [{ matrix, idx, color? }]
  alongLane(geo, material, items, { shadow = false } = {}) {
    const n = this.track.n;
    const chunks = new Map();
    for (const it of items) {
      const key = Math.floor((it.idx / n) * 12);
      if (!chunks.has(key)) chunks.set(key, []);
      chunks.get(key).push(it);
    }
    for (const list of chunks.values()) {
      const m = this.instance(geo, material, list.map((i) => i.matrix), { colors: list[0].color ? list.map((i) => i.color) : null, shadow });
      m.receiveShadow = false;
    }
  }

  // Tratto del tunnel di nuvole, in campioni della pista: [inizio, fine].
  tunnelRange() {
    const { seg, from, to } = this.track.def.scenery.tunnel;
    return [this.track.indexAt(seg, from), this.track.indexAt(seg, to)];
  }

  // Banchi di nuvole ai due lati della corrente: dove rallenta (`offroad`).
  buildCloudBanks() {
    const THREE = this.THREE;
    const T = this.track;
    const r = this.r;
    const geo = new THREE.IcosahedronGeometry(1, 1);
    smoothSphere(geo);
    const items = [];
    const inner = T.halfWidth + T.curb;
    for (let i = 0; i < T.n; i += 3.4 / T.spacing) {
      const s = T.sample(Math.round(i));
      for (const k of [-1, 1]) {
        const out = r();
        const size = 1.3 + out * 1.0 + r() * 0.5;
        const p = this.at(s, k * (inner + size * 0.75 + out * (T.offroad - 2.6)), -1.5 - r() * 0.5 + out * 0.35);
        items.push({ idx: s.i, matrix: this.matrix(p.x, p.y, p.z, r() * 6, size, size * 0.72) });
      }
    }
    this.alongLane(geo, this.cloudMaterial(), items);
  }

  // Festoni di bandierine colorate tra un palloncino e l'altro, dove si rimbalza (`wallAt`).
  buildFestoons() {
    const THREE = this.THREE;
    const T = this.track;
    const [a, b] = this.tunnelRange();
    const skip = (s) => s.i >= a - 2 && s.i <= b + 2;
    const H = T.def.wall;
    const step = 9; // metri tra un palloncino e l'altro
    const sag = (s) => Math.sin(((s.i * T.spacing) % step) / step * Math.PI) * 0.35;
    const flags = new THREE.MeshLambertMaterial({ map: flagsTexture(THREE), transparent: true, alphaTest: 0.5, side: THREE.DoubleSide, emissive: '#ffffff', emissiveIntensity: 0.12 });
    const balloons = [];
    const strings = [];
    for (const k of [-1, 1]) {
      this.scene.add(new THREE.Mesh(
        this.ribbon((s) => this.at(s, k * T.wallAt, H - 0.75 - sag(s)), (s) => this.at(s, k * T.wallAt, H - sag(s)), { vScale: 4.8, skip }),
        flags,
      ));
      for (let d = 0, n = 0; d < T.length - step / 2; d += step, n++) {
        const s = T.sample(Math.round(d / T.spacing));
        if (skip(s)) continue;
        const p = this.at(s, k * T.wallAt, H + 0.95);
        balloons.push({ idx: s.i, matrix: this.matrix(p.x, p.y, p.z, 0, 0.62, 0.76), color: new THREE.Color(PARTY[(n + (k > 0 ? 2 : 0)) % PARTY.length]) });
        strings.push({ idx: s.i, matrix: this.matrix(p.x, H / 2 + s.pos.y - 0.2, p.z) });
      }
    }
    this.alongLane(new THREE.SphereGeometry(1, 12, 8), new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.25 }), balloons);
    this.alongLane(new THREE.CylinderGeometry(0.03, 0.03, H + 0.9, 5), new THREE.MeshLambertMaterial({ color: '#ffffff' }), strings);
  }

  // ------------------------------------------------------------------ traguardo

  // Linea a scacchi sulla corrente, caselle della griglia e lo striscione tenuto da due mongolfiere, con le
  // luci del via.
  buildStart() {
    const THREE = this.THREE;
    const T = this.track;
    const s = T.sample(0);
    const hw = T.halfWidth;
    const checker = checkerTexture(8);
    checker.repeat.set(hw, 1);
    const line = new THREE.Mesh(new THREE.PlaneGeometry(hw * 2, 2.4), new THREE.MeshBasicMaterial({ map: checker, transparent: true, opacity: 0.9, side: THREE.DoubleSide }));
    line.rotation.order = 'YXZ';
    line.rotation.set(-Math.PI / 2, s.heading, 0);
    line.position.copy(this.at(s, 0, LANE_Y + 0.05));
    line.renderOrder = 2;
    this.scene.add(line);
    const slotMat = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.9 });
    const slotGeo = new THREE.PlaneGeometry(3, 0.28);
    for (let k = 0; k < 12; k++) {
      const p = gridSlot(T, k);
      const ss = T.sample(Math.round(p.idx));
      const m = new THREE.Mesh(slotGeo, slotMat);
      m.rotation.order = 'YXZ';
      m.rotation.set(-Math.PI / 2, ss.heading, 0);
      m.position.copy(T.pointAt(p.idx + 1.4, p.lateral, LANE_Y + 0.05));
      m.renderOrder = 2;
      this.scene.add(m);
    }
    const gate = new THREE.Group();
    const span = T.wallAt + 5;
    for (const [side, colors] of [[-1, ['#ff4f5a', '#ffffff']], [1, ['#2f8fe8', '#ffd23f']]]) {
      const b = new THREE.Mesh(this.balloonGeometry(colors), this.balloonMaterial());
      b.position.set(side * span, 16, 0);
      gate.add(b);
    }
    const frame = new THREE.MeshStandardMaterial({ color: '#2b2f3d', roughness: 0.4, metalness: 0.5 });
    const tex = bannerTexture('AYOLANDIA SKYFLY', '#2f8fe8', '#1b4fae');
    const cloth = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6, emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: 0.15 });
    const banner = new THREE.Mesh(new THREE.BoxGeometry(17, 2.9, 0.2), [frame, frame, frame, frame, cloth, cloth]);
    banner.position.y = 9.6;
    gate.add(banner);
    const ropes = [];
    for (const side of [-1, 1]) for (const y of [8.3, 10.9]) ropes.push(new THREE.Vector3(side * 8.5, y, 0), new THREE.Vector3(side * (span - 1), 8.2, 0));
    gate.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(ropes), new THREE.LineBasicMaterial({ color: '#3a2f2a' })));
    const box = new THREE.Mesh(new THREE.BoxGeometry(3.6, 1.1, 0.5), frame);
    box.position.y = 7.5;
    gate.add(box);
    this.startLights = [];
    for (let i = 0; i < 3; i++) {
      const m = new THREE.Mesh(new THREE.SphereGeometry(0.32, 16, 12), new THREE.MeshStandardMaterial({ color: '#331114', emissive: '#000000', roughness: 0.3 }));
      m.position.set((i - 1) * 1.0, 7.5, -0.3);
      gate.add(m);
      this.startLights.push(m);
    }
    gate.position.copy(this.at(s, 0, 0));
    gate.rotation.y = s.heading;
    this.scene.add(gate);
  }

  // Al posto dei pannelli turbo, anelli di vento verticali da attraversare: un cerchio arancione acceso con
  // dentro un vortice che gira.
  buildFeatures() {
    super.buildFeatures();
    const THREE = this.THREE;
    const T = this.track;
    const ring = new THREE.TorusGeometry(2.15, 0.17, 12, 40);
    const inner = new THREE.TorusGeometry(1.86, 0.06, 8, 40);
    const disc = new THREE.CircleGeometry(1.9, 32);
    const ringMat = new THREE.MeshStandardMaterial({ color: '#ff9a1f', emissive: '#ff6a00', emissiveIntensity: 0.75, roughness: 0.3 });
    const innerMat = new THREE.MeshBasicMaterial({ color: '#fff0a8', toneMapped: false });
    this.swirlTex = swirlTexture(THREE);
    const swirlMat = new THREE.MeshBasicMaterial({ map: this.swirlTex, transparent: true, opacity: 0.6, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
    this.windRings = [];
    for (const pad of this.boostPads) {
      pad.mesh.removeFromParent();
      pad.mesh.geometry.dispose();
      const s = T.sample(Math.round(pad.idx));
      const g = new THREE.Group();
      const swirl = new THREE.Mesh(disc, swirlMat);
      swirl.renderOrder = 3;
      g.add(new THREE.Mesh(ring, ringMat), new THREE.Mesh(inner, innerMat), swirl);
      g.position.copy(T.pointAt(pad.idx, pad.lateral, 1.35));
      g.rotation.order = 'YXZ';
      g.rotation.set(-Math.atan(s.slope), s.heading, 0);
      this.scene.add(g);
      this.windRings.push({ g, swirl });
    }
  }

  // ------------------------------------------------------------------ paesaggio

  buildScenery() {
    this.buildIsland();
    this.buildClouds();
    this.buildTunnel();
    this.buildRainbow();
    this.buildFloatingIslands();
    this.buildStand();
    this.buildHotAirBalloons();
    this.buildAirship();
    this.buildPlane();
    this.buildBirds();
  }

  // Quello che sta sull'isola di sotto (senza ombre: è lontana).
  buildIsland() {
    const before = new Set(this.scene.children);
    this.onIsland(() => {
      this.buildPalms();
      this.buildTrees();
      this.buildRocks();
      // da lassù ne basta la metà
      for (const o of this.scene.children) if (!before.has(o) && o.isInstancedMesh) o.count = Math.ceil(o.count / 2);
      this.buildTown();
      this.buildGrandstand();
      this.buildBeach();
      this.buildLighthouse();
      this.buildMountains();
    });
    for (const o of this.scene.children) {
      if (!before.has(o)) o.traverse((m) => { m.castShadow = m.receiveShadow = false; });
    }
  }

  // C'è posto per una cosa di raggio `radius` in (x, y, z)? Deve stare fuori dal corridoio in cui si vola.
  clearOf(x, y, z, radius, margin = 5) {
    const T = this.track;
    for (let i = 0; i < T.n; i += 4) {
      const p = T.samples[i].pos;
      if (Math.abs(p.y + 2 - y) < radius + 8 && Math.hypot(p.x - x, p.z - z) < T.wallAt + radius + margin) return false;
    }
    return true;
  }

  // Tre forme di nuvola fatte di palle schiacciate sotto.
  cloudGeometries() {
    const THREE = this.THREE;
    const r = this.r;
    return [0, 1, 2].map((k) => {
      const parts = [];
      const n = 6 + k * 2;
      for (let i = 0; i < n; i++) {
        const u = n > 1 ? i / (n - 1) - 0.5 : 0;
        const size = (0.34 + r() * 0.16) * (1.15 - Math.abs(u) * 1.1);
        const g = new THREE.IcosahedronGeometry(size, 1);
        smoothSphere(g);
        g.translate(u * 2 + (r() - 0.5) * 0.15, size * 0.55, (r() - 0.5) * 0.7);
        const p = g.attributes.position;
        for (let v = 0; v < p.count; v++) if (p.getY(v) < 0) p.setY(v, p.getY(v) * 0.25); // pancia piatta
        g.deleteAttribute('uv');
        parts.push(g);
      }
      return mergeAll(THREE, parts);
    });
  }

  // Nuvole a varie altezze: attorno al percorso, sotto (tra noi e l'isola) e un mare di nuvole all'orizzonte.
  buildClouds() {
    const r = this.r;
    const sets = this.cloudGeometries().map((geo) => ({ geo, mats: [] }));
    const put = (x, y, z, size) => sets[Math.floor(r() * 3)].mats.push(this.matrix(x, y, z, r() * 6.28, size, size * (0.75 + r() * 0.35)));
    let n = 0;
    for (let k = 0; k < 900 && n < 70; k++) {
      const x = -330 + r() * 640;
      const z = -300 + r() * 500;
      const y = 62 + r() * 125;
      const size = 6 + r() * 11;
      if (!this.clearOf(x, y, z, size * 1.3)) continue;
      put(x, y, z, size);
      n += 1;
    }
    for (let i = 0; i < 46; i++) {
      const a = (i / 46) * Math.PI * 2 + r() * 0.1;
      const d = 640 + r() * 520;
      put(Math.cos(a) * d, 26 + r() * 60, -60 + Math.sin(a) * d, 45 + r() * 55);
    }
    for (const { geo, mats } of sets) this.instance(geo, this.cloudMaterial(), mats, { shadow: false }).receiveShadow = false;
  }

  // Tunnel di nuvole attorno al percorso, nella picchiata.
  buildTunnel() {
    const THREE = this.THREE;
    const T = this.track;
    const r = this.r;
    const [a, b] = this.tunnelRange();
    const geo = new THREE.IcosahedronGeometry(1, 2);
    smoothSphere(geo);
    const mats = [];
    const R = T.wallAt + 5;
    for (let i = a, k = 0; i <= b; i += 5 / T.spacing, k++) {
      const s = T.sample(Math.round(i));
      for (let j = 0; j < 13; j++) {
        const u = ((j + (k % 2) * 0.5) / 13) * Math.PI * 2;
        const size = 4 + r() * 1.4;
        const p = this.at(s, Math.cos(u) * R, 1 + Math.sin(u) * R * 0.82);
        mats.push(this.matrix(p.x, p.y, p.z, r() * 6, size));
      }
    }
    this.instance(geo, this.cloudMaterial(), mats, { shadow: false }).receiveShadow = false;
  }

  // Arcobaleno sopra il percorso: ci si passa sotto; i piedi finiscono in due nuvole.
  buildRainbow() {
    const THREE = this.THREE;
    const T = this.track;
    const { seg, at } = T.def.scenery.rainbow;
    const s = T.sample(T.indexAt(seg, at));
    const g = new THREE.Group();
    const R = 34;
    RAINBOW.forEach((color, i) => {
      const out = R - i * 1.3;
      const m = new THREE.Mesh(new THREE.RingGeometry(out - 1.3, out, 72, 1, 0, Math.PI), new THREE.MeshBasicMaterial({
        color, transparent: true, opacity: 0.62, side: THREE.DoubleSide, depthWrite: false, toneMapped: false,
      }));
      m.renderOrder = 2;
      g.add(m);
    });
    g.position.copy(this.at(s, 0, -7));
    g.rotation.y = s.heading;
    this.scene.add(g);
    const [geo] = this.cloudGeometries();
    const mats = [-1, 1].map((k) => {
      const p = this.at(s, k * (R - 4), -12);
      return this.matrix(p.x, p.y, p.z, s.heading, 9);
    });
    this.instance(geo, this.cloudMaterial(), mats, { shadow: false }).receiveShadow = false;
  }

  // Un'isola volante: prato bitorzoluto sopra, roccia che si stringe sotto. `r` = raggio, `depth` = altezza
  // della roccia.
  floatingIsland(x, y, z, radius, depth, seed) {
    const THREE = this.THREE;
    const N = 30;
    const rows = [[0, 0.12], [0.55, 0.1], [0.9, 0.04], [1, -0.04], [0.92, -0.2], [0.68, -0.45], [0.38, -0.75], [0, -1]];
    const pos = [];
    const col = [];
    const colors = ['#74cf55', '#69c44c', '#5cb846', '#a88457', '#94714a', '#85674a', '#76604c', '#6b584a'].map((c) => new THREE.Color(c));
    const point = (j, i) => {
      const a = ((i % N) / N) * Math.PI * 2;
      const [k, h] = rows[j];
      const n = fbm(Math.cos(a) * 2 + seed, Math.sin(a) * 2 + j * 0.9, 3) - 0.5;
      const rr = radius * k * (1 + n * 0.55);
      return [Math.cos(a) * rr, h > 0 ? h * radius * 0.5 : h * depth * (1 + n * 0.4), Math.sin(a) * rr];
    };
    for (let j = 0; j < rows.length - 1; j++) {
      for (let i = 0; i < N; i++) {
        const quad = [point(j, i), point(j + 1, i), point(j + 1, i + 1), point(j, i + 1)].map((p) => new THREE.Vector3(...p));
        const c = colors[j].clone().multiplyScalar(0.9 + fbm(i * 0.9 + seed, j * 1.7, 2) * 0.25);
        for (const v of [quad[0], quad[2], quad[1], quad[0], quad[3], quad[2]]) {
          pos.push(v.x, v.y, v.z);
          col.push(c.r, c.g, c.b);
        }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.computeVertexNormals();
    this._rockMat ??= new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
    const m = new THREE.Mesh(g, this._rockMat);
    m.position.set(x, y, z);
    this.scene.add(m);
    return m;
  }

  // Isole volanti: quella grande col faro al centro della spirale e altre sparse, con alberi, casette e
  // cascate che cadono nel vuoto.
  buildFloatingIslands() {
    const THREE = this.THREE;
    const r = this.r;
    const big = this.track.def.scenery.island;
    const spots = [{ ...big, radius: 14, depth: 34, big: true }];
    for (let k = 0; k < 600 && spots.length < 9; k++) {
      const radius = 9 + r() * 9;
      const x = -300 + r() * 600;
      const z = -260 + r() * 420;
      const y = 92 + r() * 55;
      if (!this.clearOf(x, y - radius * 0.7, z, radius * 1.25, 8)) continue;
      const near = this.track.nearest(x, z, 110);
      if (!near || spots.some((s) => Math.hypot(s.x - x, s.z - z) < 70)) continue;
      spots.push({ x, y, z, radius, depth: radius * (1.3 + r() * 0.6) });
    }
    const trunks = [];
    const crowns = [];
    const houses = [];
    const top = (s) => s.y + s.radius * 0.045;
    spots.forEach((s, i) => {
      this.floatingIsland(s.x, s.y, s.z, s.radius, s.depth, i * 5.3 + 1);
      const trees = s.big ? 9 : 5 + Math.floor(r() * 5);
      for (let k = 0; k < trees; k++) {
        const a = r() * 6.28;
        const d = s.radius * (s.big ? 0.55 + r() * 0.2 : 0.15 + r() * 0.55);
        const size = 0.7 + r() * 0.5;
        const m = this.matrix(s.x + Math.cos(a) * d, top(s) - 0.1, s.z + Math.sin(a) * d, r() * 6, size);
        trunks.push(m);
        crowns.push(m);
      }
      // casetta bianca con la cupola azzurra
      if (!s.big && i % 2) {
        const a = r() * 6.28;
        houses.push(this.matrix(s.x + Math.cos(a) * s.radius * 0.3, top(s) - 0.2, s.z + Math.sin(a) * s.radius * 0.3, r() * 6, 1));
      }
      // cascata dal bordo
      if (i % 2 === 0) this.waterfall(s, r() * 6.28);
    });
    this.buildLighthouse(big.x, big.z, big.y + 0.9);
    const trunk = new THREE.CylinderGeometry(0.28, 0.4, 2.4, 7);
    trunk.translate(0, 1.2, 0);
    const crown = this.merge([
      { geo: new THREE.IcosahedronGeometry(1.9, 1), color: '#58b844', matrix: new THREE.Matrix4().makeTranslation(0, 3.7, 0) },
      { geo: new THREE.IcosahedronGeometry(1.4, 1), color: '#6fcb52', matrix: new THREE.Matrix4().makeTranslation(0.9, 3.1, 0.5) },
      { geo: new THREE.IcosahedronGeometry(1.2, 1), color: '#4aa83e', matrix: new THREE.Matrix4().makeTranslation(-0.5, 4.8, -0.3) },
    ]);
    const lambert = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
    this.instance(trunk, new THREE.MeshLambertMaterial({ color: '#7a5232' }), trunks, { shadow: false });
    this.instance(crown, lambert, crowns, { shadow: false });
    const house = this.merge([
      { geo: new THREE.BoxGeometry(5, 3.6, 4.4), color: '#f6f2e8', matrix: new THREE.Matrix4().makeTranslation(0, 1.8, 0) },
      { geo: new THREE.BoxGeometry(5.3, 0.4, 4.7), color: '#e6decb', matrix: new THREE.Matrix4().makeTranslation(0, 3.7, 0) },
      { geo: new THREE.SphereGeometry(1.6, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), color: '#2f7fd0', matrix: new THREE.Matrix4().makeTranslation(0, 3.8, 0) },
      { geo: new THREE.BoxGeometry(1.1, 2.1, 0.2), color: '#2f7fd0', matrix: new THREE.Matrix4().makeTranslation(0, 1.05, 2.2) },
    ]);
    this.instance(house, new THREE.MeshLambertMaterial({ vertexColors: true }), houses, { shadow: false });
  }

  // Cascata: un velo d'acqua che scorre dal bordo di un'isola volante e si perde nell'aria.
  waterfall(s, angle) {
    const THREE = this.THREE;
    this.fallTex ??= fallTexture(THREE, this.r);
    this._fallMat ??= new THREE.MeshBasicMaterial({ map: this.fallTex, transparent: true, depthWrite: false, side: THREE.DoubleSide });
    const w = s.radius * 0.36;
    const h = s.depth * 1.5;
    const geo = new THREE.PlaneGeometry(w, h, 1, 10);
    const p = geo.attributes.position;
    const col = new Float32Array(p.count * 4);
    for (let i = 0; i < p.count; i++) {
      const t = Math.max(0, Math.min(1, 0.5 - p.getY(i) / h)); // 0 in alto, 1 in fondo
      p.setX(i, p.getX(i) * (1 + t * 0.5));
      p.setZ(i, Math.sqrt(t) * 3);
      col.set([1, 1, 1, 0.95 * (1 - t) ** 0.8], i * 4);
    }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 4));
    this._fallMat.vertexColors = true;
    const m = new THREE.Mesh(geo, this._fallMat);
    m.position.set(s.x + Math.sin(angle) * s.radius * 0.86, s.y - h / 2 + 0.1, s.z + Math.cos(angle) * s.radius * 0.86);
    m.rotation.y = angle;
    m.renderOrder = 2;
    this.scene.add(m);
  }

  // La tribuna galleggia su una nuvola accanto al rettilineo d'arrivo.
  buildStand() {
    const T = this.track;
    const off = T.wallAt + 4.5;
    const group = this.buildGrandstand({ side: -1, up: -1.6, off });
    group.traverse((m) => { m.castShadow = m.receiveShadow = false; });
    const THREE = this.THREE;
    const geo = new THREE.IcosahedronGeometry(1, 2);
    smoothSphere(geo);
    const s = T.sample(Math.round(T.n - 18));
    const mats = [];
    for (let i = 0; i < 24; i++) {
      const along = -25 + (i % 12) * 4.6;
      const side = off + 1.5 + Math.floor(i / 12) * 6;
      const p = this.at(s, -side, -4.1 - this.r() * 0.8).addScaledVector(s.tangent, along);
      mats.push(this.matrix(p.x, p.y, p.z, this.r() * 6, 3.4 + this.r() * 1.2, 2.5));
    }
    this.instance(geo, this.cloudMaterial(), mats, { shadow: false }).receiveShadow = false;
  }

  balloonMaterial() {
    return this._balloonMat ?? (this._balloonMat = new this.THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55 }));
  }

  // Mongolfiera a spicchi di due colori, col cesto e le corde (l'origine è al centro del pallone).
  balloonGeometry([a, b]) {
    const THREE = this.THREE;
    const profile = [[0.02, -6.4], [1.3, -6.2], [2.4, -4.8], [4.2, -2.4], [5.3, 0], [5.4, 1.6], [4.7, 3.6], [3.1, 5.0], [1.2, 5.6], [0, 5.7]];
    const env = new THREE.LatheGeometry(profile.map(([x, y]) => new THREE.Vector2(x, y)), 32).toNonIndexed();
    env.computeVertexNormals();
    const p = env.attributes.position;
    const col = new Float32Array(p.count * 3);
    const A = new THREE.Color(a);
    const B = new THREE.Color(b);
    for (let i = 0; i < p.count; i += 3) {
      const x = (p.getX(i) + p.getX(i + 1) + p.getX(i + 2)) / 3;
      const z = (p.getZ(i) + p.getZ(i + 1) + p.getZ(i + 2)) / 3;
      const y = (p.getY(i) + p.getY(i + 1) + p.getY(i + 2)) / 3;
      const gore = Math.floor(((Math.atan2(z, x) + Math.PI) / (Math.PI * 2)) * 8 + 0.001) % 2;
      const c = y > 4.4 || y < -5 ? B : gore ? A : B;
      for (let k = 0; k < 3; k++) col.set([c.r, c.g, c.b], (i + k) * 3);
    }
    env.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const rope = [[-0.8, -0.8], [0.8, -0.8], [-0.8, 0.8], [0.8, 0.8]].map(([x, z]) => ({
      geo: new THREE.CylinderGeometry(0.04, 0.04, 2.2, 5), color: '#4a3626', matrix: new THREE.Matrix4().makeTranslation(x, -7.2, z),
    }));
    const rest = this.merge([
      ...rope,
      { geo: new THREE.BoxGeometry(2.1, 1.5, 2.1), color: '#a06a35', matrix: new THREE.Matrix4().makeTranslation(0, -8.6, 0) },
      { geo: new THREE.BoxGeometry(2.3, 0.25, 2.3), color: '#6e4520', matrix: new THREE.Matrix4().makeTranslation(0, -7.9, 0) },
    ]);
    return mergeAll(THREE, [env, rest]);
  }

  // Mongolfiere di tanti colori attorno al percorso; salgono e scendono piano (world.update).
  buildHotAirBalloons() {
    const THREE = this.THREE;
    const r = this.r;
    const combos = [['#ff4f5a', '#ffd23f'], ['#3fc8ff', '#ffffff'], ['#b45cff', '#ffd23f'], ['#5fe06a', '#ffffff'], ['#ff8ad8', '#ffffff'], ['#ff9a3a', '#2f7fe0']];
    const geos = combos.map((c) => this.balloonGeometry(c));
    this.balloons = [];
    for (let k = 0; k < 800 && this.balloons.length < 14; k++) {
      const x = -290 + r() * 580;
      const z = -230 + r() * 400;
      const y = 95 + r() * 75;
      const size = 0.9 + r() * 0.7;
      const near = this.track.nearest(x, z, 95);
      if (!near || !this.clearOf(x, y, z, 10 * size + 4, 3)) continue;
      if (this.balloons.some((b) => b.g.position.distanceTo(new THREE.Vector3(x, y, z)) < 45)) continue;
      const g = new THREE.Mesh(geos[this.balloons.length % geos.length], this.balloonMaterial());
      g.position.set(x, y, z);
      g.scale.setScalar(size);
      g.rotation.y = r() * 6;
      this.scene.add(g);
      this.balloons.push({ g, y, phase: k * 1.7 });
    }
  }

  // Dirigibile AYO che gira largo attorno al percorso.
  buildAirship() {
    const THREE = this.THREE;
    const g = new THREE.Group();
    const hull = new THREE.SphereGeometry(1, 40, 24);
    hull.rotateZ(Math.PI / 2);
    const body = new THREE.Mesh(hull, new THREE.MeshStandardMaterial({ map: airshipTexture(THREE), roughness: 0.4 }));
    body.scale.set(26, 8, 8);
    g.add(body);
    const red = new THREE.MeshStandardMaterial({ color: '#e8343f', roughness: 0.5 });
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      const fin = new THREE.Mesh(new THREE.BoxGeometry(7, 7, 0.5), red);
      fin.position.set(-21, Math.cos(a) * 6, Math.sin(a) * 6);
      fin.rotation.x = a;
      g.add(fin);
    }
    const cabin = new THREE.Mesh(new THREE.CapsuleGeometry(1.6, 8, 6, 14), new THREE.MeshStandardMaterial({ color: '#f4f4f4', roughness: 0.4 }));
    cabin.rotation.z = Math.PI / 2;
    cabin.position.set(3, -8.6, 0);
    g.add(cabin);
    this.scene.add(g);
    this.airship = g;
  }

  // Aereo rosso a elica con lo striscione FORZA AYO!
  buildPlane() {
    const THREE = this.THREE;
    const M = () => new THREE.Matrix4();
    const geo = this.merge([
      { geo: new THREE.CapsuleGeometry(0.8, 5, 6, 14), color: '#e8343f', matrix: M().makeRotationX(Math.PI / 2) },
      { geo: new THREE.BoxGeometry(10, 0.18, 1.6), color: '#ffffff', matrix: M().makeTranslation(0, 1.3, 0.9) },
      { geo: new THREE.BoxGeometry(9, 0.18, 1.5), color: '#ffd23f', matrix: M().makeTranslation(0, -0.5, 0.9) },
      { geo: new THREE.BoxGeometry(3.4, 0.14, 1), color: '#ffffff', matrix: M().makeTranslation(0, 0.3, -3) },
      { geo: new THREE.BoxGeometry(0.14, 1.6, 1.1), color: '#ffd23f', matrix: M().makeTranslation(0, 1, -3.1) },
      { geo: new THREE.CylinderGeometry(0.08, 0.08, 1.8, 6), color: '#444444', matrix: M().makeTranslation(3.4, 0.4, 0.9) },
      { geo: new THREE.CylinderGeometry(0.08, 0.08, 1.8, 6), color: '#444444', matrix: M().makeTranslation(-3.4, 0.4, 0.9) },
    ]);
    const g = new THREE.Group();
    g.add(new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4 })));
    const prop = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.24, 0.08), new THREE.MeshLambertMaterial({ color: '#2b2f3d' }));
    prop.position.z = 3.5;
    g.add(prop);
    const tex = bannerTexture('FORZA AYO!', '#ffffff', '#ffe9ec');
    const banner = new THREE.PlaneGeometry(22, 4, 16, 1);
    banner.rotateY(-Math.PI / 2);
    banner.translate(0, 0, -17);
    const back = banner.clone().rotateY(Math.PI);
    back.translate(0, 0, -34);
    const cloth = new THREE.MeshLambertMaterial({ map: tex, emissive: '#ffffff', emissiveIntensity: 0.15 });
    g.add(new THREE.Mesh(banner, cloth), new THREE.Mesh(back, cloth));
    this.scene.add(g);
    this.plane = { g, prop };
  }

  // Stormi di gabbiani a V che battono le ali (due triangoli l'uno, piegati ogni fotogramma).
  buildBirds() {
    const THREE = this.THREE;
    const wing = new THREE.BufferGeometry();
    wing.setAttribute('position', new THREE.Float32BufferAttribute([
      0, 0, 0.5, 1.5, 0.55, -0.1, 0, 0, -0.35,
      0, 0, 0.5, 0, 0, -0.35, -1.5, 0.55, -0.1,
      0, 0, 0.75, 0.13, 0, -0.6, -0.13, 0, -0.6,
    ], 3));
    wing.computeVertexNormals();
    this.birds = [];
    for (let f = 0; f < 4; f++) {
      const flock = { r: 70 + f * 38, y: 118 + f * 13, speed: (f % 2 ? -1 : 1) * (0.09 - f * 0.012), phase: f * 1.7, cx: f % 2 ? -80 : 60, cz: -50 };
      for (let i = 0; i < 7; i++) this.birds.push({ flock, row: Math.ceil(i / 2), side: i % 2 ? 1 : -1, beat: this.r() * 6 });
    }
    this.birdMesh = this.instance(wing, new THREE.MeshLambertMaterial({ color: '#ffffff', emissive: '#8fb0cc', emissiveIntensity: 0.35, side: THREE.DoubleSide }), this.birds.map(() => new THREE.Matrix4()), { shadow: false });
    this.birdMesh.frustumCulled = false;
  }

  updateBirds(t) {
    const THREE = this.THREE;
    const m = this._bm ?? (this._bm = new THREE.Matrix4());
    const q = this._bq ?? (this._bq = new THREE.Quaternion());
    const e = this._be ?? (this._be = new THREE.Euler());
    const p = this._bp ?? (this._bp = new THREE.Vector3());
    const sc = this._bs ?? (this._bs = new THREE.Vector3());
    this.birds.forEach((b, i) => {
      const f = b.flock;
      const dir = Math.sign(f.speed);
      const a = t * f.speed + f.phase - (dir * b.row * 3) / f.r;
      const rr = f.r + b.side * b.row * 2.6;
      p.set(f.cx + Math.cos(a) * rr, f.y + Math.sin(t * 0.7 + b.beat) * 0.6, f.cz + Math.sin(a) * rr);
      e.set(0, dir > 0 ? -a : Math.PI - a, 0);
      q.setFromEuler(e);
      sc.set(1.2, Math.sin(t * 7 + b.beat) * 1.4, 1.2);
      m.compose(p, q, sc);
      this.birdMesh.setMatrixAt(i, m);
    });
    this.birdMesh.instanceMatrix.needsUpdate = true;
  }

  // ------------------------------------------------------------------ ogni fotogramma

  update(dt, focus) {
    super.update(dt, focus);
    const t = this.time;
    this.windTex.offset.y = (-t * 0.75) % 1;
    this.edgeTex.offset.y = (-t * 1.2) % 1;
    this.fallTex.offset.y = (t * 0.5) % 1;
    for (const w of this.windRings) {
      w.swirl.rotation.z = -t * 3.2;
      w.g.scale.setScalar(1 + Math.sin(t * 5) * 0.03);
    }
    this.updateBirds(t);
    const a = t * 0.022 + 2.2;
    this.airship.position.set(Math.cos(a) * 285, 168 + Math.sin(t * 0.4) * 2, -40 + Math.sin(a) * 235);
    this.airship.rotation.y = Math.atan2(-Math.cos(a) * 235, -Math.sin(a) * 285);
    const b = -t * 0.11;
    this.plane.g.position.set(-10 + Math.cos(b) * 235, 158 + Math.sin(t * 0.5) * 3, -40 + Math.sin(b) * 170);
    this.plane.g.rotation.y = Math.atan2(Math.sin(b) * 235, -Math.cos(b) * 170);
    this.plane.prop.rotation.z = t * 30;
  }
}

// ------------------------------------------------------------------ forme e immagini disegnate nel codice

// Le palle di nuvola hanno le ombreggiature morbide (la direzione della superficie è quella dal centro).
function smoothSphere(geo) {
  const p = geo.attributes.position;
  const n = geo.attributes.normal;
  for (let i = 0; i < p.count; i++) {
    const l = Math.hypot(p.getX(i), p.getY(i), p.getZ(i)) || 1;
    n.setXYZ(i, p.getX(i) / l, p.getY(i) / l, p.getZ(i) / l);
  }
}

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')];
}

function tex(THREE, c, repeat = true) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) {
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
  }
  t.anisotropy = 8;
  return t;
}

// Corrente d'aria: un velo bianco appena visibile con le scie del vento che corrono in avanti.
function windTexture(THREE, r) {
  const W = 256;
  const H = 512;
  const [c, ctx] = canvas(W, H);
  ctx.fillStyle = 'rgba(232,246,255,0.36)';
  ctx.fillRect(0, 0, W, H);
  ctx.lineCap = 'round';
  for (let i = 0; i < 44; i++) {
    const x = 6 + r() * (W - 12);
    const y = r() * H;
    const len = 50 + r() * 130;
    for (const dy of [-H, 0, H]) {
      const g = ctx.createLinearGradient(0, y + dy, 0, y + dy + len);
      g.addColorStop(0, 'rgba(255,255,255,0)');
      g.addColorStop(0.5, `rgba(255,255,255,${0.35 + r() * 0.4})`);
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.strokeStyle = g;
      ctx.lineWidth = 1 + (i % 3);
      ctx.beginPath();
      ctx.moveTo(x, y + dy);
      ctx.lineTo(x, y + dy + len);
      ctx.stroke();
    }
  }
  return tex(THREE, c);
}

function dashTexture(THREE) {
  const [c, ctx] = canvas(8, 64);
  ctx.fillStyle = 'rgba(255,255,255,0.45)';
  ctx.fillRect(0, 0, 8, 64);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 8, 8, 36);
  return tex(THREE, c);
}

// Bandierine: u = dal basso (0) alla corda (1), v = lungo il festone.
function flagsTexture(THREE) {
  const W = 64;
  const H = 384;
  const [c, ctx] = canvas(W, H);
  const h = H / PARTY.length;
  PARTY.forEach((color, i) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(W - 6, i * h + 4);
    ctx.lineTo(W - 6, (i + 1) * h - 4);
    ctx.lineTo(4, (i + 0.5) * h);
    ctx.closePath();
    ctx.fill();
  });
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(W - 8, 0, 8, H);
  return tex(THREE, c);
}

// Vortice degli anelli di vento: tre bracci a spirale.
function swirlTexture(THREE) {
  const [c, ctx] = canvas(256, 256);
  ctx.lineCap = 'round';
  for (let k = 0; k < 4; k++) {
    for (let i = 0; i < 40; i++) {
      const u = i / 40;
      const a = (k / 4) * Math.PI * 2 + u * 2.6;
      const rad = 14 + u * 108;
      ctx.fillStyle = `rgba(255,${200 + Math.round(u * 40)},${110 + Math.round(u * 60)},${0.15 + u * 0.6})`;
      ctx.beginPath();
      ctx.arc(128 + Math.cos(a) * rad, 128 + Math.sin(a) * rad, 3 + u * 8, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  return tex(THREE, c, false);
}

// Cascata: righe bianche e azzurre verticali che scorrono.
function fallTexture(THREE, r) {
  const [c, ctx] = canvas(64, 256);
  ctx.fillStyle = 'rgba(150,215,255,0.75)';
  ctx.fillRect(0, 0, 64, 256);
  for (let i = 0; i < 60; i++) {
    ctx.fillStyle = `rgba(255,255,255,${0.3 + r() * 0.6})`;
    ctx.fillRect(r() * 64, r() * 256, 1 + r() * 3, 20 + r() * 70);
  }
  return tex(THREE, c);
}

// Dirigibile: bianco con la fascia rossa e AYO sui due fianchi (la sfera è girata: u gira attorno alla
// lunghezza, v va dalla coda al muso).
function airshipTexture(THREE) {
  const [c, ctx] = canvas(1024, 512);
  ctx.fillStyle = '#f7f7f4';
  ctx.fillRect(0, 0, 1024, 512);
  ctx.fillStyle = '#e8343f';
  ctx.fillRect(0, 0, 1024, 70);
  ctx.fillRect(0, 442, 1024, 70);
  ctx.fillStyle = '#ffd23f';
  ctx.fillRect(0, 70, 1024, 14);
  ctx.fillRect(0, 428, 1024, 14);
  ctx.font = 'bold 150px "Arial Black", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#1b4fae';
  // su ogni fianco la scritta va lungo la lunghezza (v), quindi nell'immagine è girata di un quarto
  for (const [x, dir] of [[256, 1], [768, -1]]) {
    ctx.save();
    ctx.translate(x, 256);
    ctx.rotate((dir * Math.PI) / 2);
    ctx.scale(0.72, 0.95);
    ctx.fillText('AYO', 0, 0);
    ctx.restore();
  }
  return tex(THREE, c, false);
}
