// Il mondo 3D del Circuito di Ayo delle Nevi: valle, passo e cime innevate. Parte da KartWorld (world.js), da cui tiene
// cielo, luci, costruzione del terreno, griglia e portale, cubi, monete, turbo e trampolini, e cambia il resto: neve
// sul terreno (roccia dove è ripido), pista battuta coi paletti blu e arancioni e le reti rosse, trampolino da
// salto con gli sci (buildSkiJump: rincorsa su una torre di pali, dente, pendio coi metri), tunnel di ghiaccio, abeti innevati, chalet, lago ghiacciato, funivia che va su e giù, pupazzi di
// neve, porte dello slalom e la neve che cade attorno alla telecamera.
import { KartWorld, fbm, mergeAll, mix, smooth } from './world.js';
import { bannerTexture, grassTexture, rng } from './textures.js';

const SKY = { zenith: '#2673d6', horizon: '#c6e3fa', haze: '#eaf5ff', ground: '#dcebf8' };

const LAKE = { x: 36, z: -8, r: 34, y: 10.5 }; // lago ghiacciato
const TUNNEL_H = 10.5; // altezza del tunnel di ghiaccio
const FLAKES = 1100;

export class SnowWorld extends KartWorld {
  skyColors() {
    return SKY;
  }

  startBanner() {
    return bannerTexture('AYO DELLE NEVI', '#3aa0f0', '#1b4fa8');
  }

  buildLights() {
    super.buildLights();
    this.hemi.color.set('#d4e8ff');
    this.hemi.groundColor.set('#a9c3e4');
    this.hemi.intensity = 0.95;
    this.sun.color.set('#fff0d6');
    this.sun.intensity = 2.35;
  }

  // ------------------------------------------------------------------ terreno


  // La valle a sud, il versante che sale verso nord e le montagne tutto intorno.
  naturalHeight(x, z) {
    const n = fbm(x * 0.0085 + 2.3, z * 0.0085 - 5.1, 4);
    let h = 8 + n * 13 + smooth(50, -190, z) * 34;
    const d = Math.hypot(x / 1.08, z + 55);
    h += Math.max(0, d - 205) * (0.25 + n * 0.85);
    // conca in fondo al trampolino da sci
    h = mix(h, 28 + n * 4, 1 - smooth(45, 105, Math.hypot(x + 128, z + 158)));
    return mix(h, LAKE.y - 2.5, 1 - smooth(LAKE.r - 4, LAKE.r + 16, Math.hypot(x - LAKE.x, z - LAKE.z)));
  }

  terrainColor(c, { x, z, h, ny, d }) {
    const K = this.tints ?? (this.tints = Object.fromEntries(Object.entries({
      snow: '#f6faff', shade: '#cfe0f4', rock: '#6f7482',
    }).map(([k, v]) => [k, new this.THREE.Color(v)])));
    c.copy(K.snow).lerp(K.shade, smooth(0.4, 0.75, fbm(x * 0.022, z * 0.022, 3)) * 0.8);
    c.lerp(K.rock, smooth(0.8, 0.62, ny + (fbm(x * 0.06, z * 0.06, 2) - 0.5) * 0.12) * (d > this.track.wallAt + 6 ? 1 : 0.4));
    return true;
  }

  // Campione della pista a `d` metri dallo stacco del trampolino da sci.
  skiAt(d) {
    if (!this.skiSamples) this.skiSamples = this.track.samples.filter((s) => s.ski != null && !s.step);
    return this.skiSamples.reduce((best, s) => (Math.abs(s.ski - d) < Math.abs(best.ski - d) ? s : best));
  }

  // Niente mare: il lago ghiacciato nella valle.
  buildWater() {
    const THREE = this.THREE;
    this.waterLevel = 0;
    const ice = new THREE.Mesh(
      new THREE.CircleGeometry(LAKE.r + 9, 48),
      new THREE.MeshStandardMaterial({ map: iceTexture(THREE), color: '#d9f2ff', roughness: 0.08, metalness: 0.15, envMapIntensity: 1.3 }),
    );
    ice.rotation.x = -Math.PI / 2;
    ice.position.set(LAKE.x, LAKE.y, LAKE.z);
    ice.receiveShadow = true;
    this.scene.add(ice);
  }

  // ------------------------------------------------------------------ pista

  buildRoad() {
    const THREE = this.THREE;
    const T = this.track;
    const hw = T.halfWidth;
    const edge = hw + T.curb;
    const wall = T.wallAt;
    const groomed = groomedTexture(THREE);
    const fresh = grassTexture();
    const flat = (a, b, ya, yb, mat, opts) => {
      const m = new THREE.Mesh(this.ribbon((s) => this.at(s, a, ya), (s) => this.at(s, b, yb), opts), mat);
      m.receiveShadow = true;
      this.scene.add(m);
      return m;
    };
    flat(-hw, hw, 0, 0, new THREE.MeshStandardMaterial({ map: groomed, color: '#eaf3ff', roughness: 0.75 }), { vScale: 6, uv: (v) => [0, v, 5, v] });
    const blue = new THREE.MeshStandardMaterial({ color: '#8fc3ee', roughness: 0.6 });
    const deep = new THREE.MeshStandardMaterial({ map: fresh, color: '#ffffff', roughness: 1 });
    for (const k of [-1, 1]) {
      const pair = (a, b, ya, yb, mat, opts) => (k < 0 ? flat(-b, -a, yb, ya, mat, opts) : flat(a, b, ya, yb, mat, opts));
      pair(hw, edge, 0.01, 0.1, blue, { vScale: 5 });
      pair(edge, wall, 0.1, 0.35, deep, { vScale: 8, uv: (v) => [0, v, 0.8, v] });
      // (la rincorsa del trampolino ha le sponde al posto della scarpata e delle reti: buildSkiJump)
      pair(wall, wall + 1.8, 0.35, -1.6, deep, { vScale: 8, skip: (s) => s.inrun || s.step });
    }
    // reti rosse di sicurezza coi pali
    const H = T.def.wall;
    const net = new THREE.MeshStandardMaterial({ map: netTexture(THREE), transparent: true, alphaTest: 0.35, side: THREE.DoubleSide, roughness: 0.8 });
    for (const k of [-1, 1]) {
      const m = new THREE.Mesh(this.ribbon((s) => this.at(s, k * wall, 0.25), (s) => this.at(s, k * wall, 0.25 + H), { vScale: 2.4, uv: (v) => [v, 0, v, 1], skip: (s) => s.inrun || s.step }), net);
      this.scene.add(m);
    }
    const posts = [];
    const sticks = [];
    const stickColors = [];
    for (let i = 0; i < T.n; i += 5) {
      const s = T.sample(i);
      if (s.inrun) continue;
      for (const k of [-1, 1]) {
        const p = this.at(s, k * wall, 0.8);
        posts.push(this.matrix(p.x, p.y, p.z));
        if (i % 10) continue;
        const q = this.at(s, k * (edge - 0.2), 0.75);
        sticks.push(this.matrix(q.x, q.y, q.z));
        stickColors.push(new THREE.Color(k < 0 ? '#ff7a1a' : '#2a6fe8'));
      }
    }
    this.instance(new THREE.CylinderGeometry(0.06, 0.06, 1.9, 6), new THREE.MeshStandardMaterial({ color: '#d8303a', roughness: 0.6 }), posts, { shadow: false });
    this.instance(new THREE.CylinderGeometry(0.07, 0.07, 1.5, 6), new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.5 }), sticks, { colors: stickColors, shadow: false });
    this.buildSkiJump();
  }

  // Trampolino da salto con gli sci. Dall'alto in basso: portale della partenza, rincorsa coi binari di ghiaccio tra
  // due sponde blu, su una torre di pali incrociati, dente con la riga rossa, pendio dell'atterraggio con le righe e i
  // cartelli dei metri (rossa a 60, il "punto K"), torre dei giudici e tribune in fondo.
  buildSkiJump() {
    const THREE = this.THREE;
    const T = this.track;
    const hw = T.halfWidth;
    const W = T.wallAt + 0.25;
    const up = new THREE.Vector3(0, 1, 0);
    const parts = []; // tutto quello che ha un colore solo, in un'unica geometria
    const box = (w, h, d, color, p, rotY = 0, rotX = 0) => parts.push({
      geo: new THREE.BoxGeometry(w, h, d), color, matrix: new THREE.Matrix4().compose(p, new THREE.Quaternion().setFromEuler(new THREE.Euler(rotX, rotY, 0, 'YXZ')), new THREE.Vector3(1, 1, 1)),
    });
    const beam = (a, b, r, color) => {
      const d = new THREE.Vector3().subVectors(b, a);
      parts.push({
        geo: new THREE.CylinderGeometry(r, r, 1, 7), color,
        matrix: new THREE.Matrix4().compose(a.clone().add(b).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(up, d.clone().normalize()), new THREE.Vector3(1, d.length(), 1)),
      });
    };
    const add = (geo, mat, cast = false) => {
      const m = new THREE.Mesh(geo, mat);
      m.castShadow = cast;
      m.receiveShadow = true;
      this.scene.add(m);
      return m;
    };
    const notInrun = (s) => !s.inrun;

    // rincorsa: binari di ghiaccio, sponde con la scritta, fondo
    add(this.ribbon((s) => this.at(s, -hw, 0.03), (s) => this.at(s, hw, 0.03), { vScale: 8, skip: notInrun }), new THREE.MeshStandardMaterial({ map: inrunTexture(THREE), roughness: 0.25, metalness: 0.05 }));
    const board = new THREE.MeshStandardMaterial({ map: boardTexture(THREE), side: THREE.DoubleSide, roughness: 0.6 });
    // (due facce per sponda, così la scritta si legge da dentro e da fuori)
    for (const k of [-1, 1]) {
      for (const [x, flip] of [[k * W, -k], [k * (W + 0.15), k]]) {
        add(this.ribbon((s) => this.at(s, x, -1.5), (s) => this.at(s, x, 1.35), { vScale: 11, skip: notInrun, uv: (v) => [flip * v, 0, flip * v, 1] }), board, x === k * W);
      }
    }
    add(this.ribbon((s) => this.at(s, W, -1.5), (s) => this.at(s, -W, -1.5), { vScale: 6, skip: notInrun }), new THREE.MeshStandardMaterial({ color: '#8d9bb4', roughness: 0.8 }));

    // torre: cavalletti di pali con le croci, dalla rincorsa al terreno
    const steel = '#e9eef6';
    let prev = null;
    for (let d = -46; d <= -3; d += 8.6) {
      const s = this.skiAt(d);
      const legs = [-1, 1].map((k) => {
        const top = this.at(s, k * (W - 1.2), -1.5);
        const foot = this.at(s, k * (W + 0.6), 0);
        foot.y = this.groundHeight(foot.x, foot.z) - 0.6;
        return { top, foot };
      });
      for (const { top, foot } of legs) if (top.y > foot.y) beam(foot, top, 0.42, steel);
      const tall = legs[0].top.y - legs[0].foot.y > 2.5;
      if (tall) {
        beam(legs[0].foot, legs[1].top, 0.2, '#c3cede');
        beam(legs[1].foot, legs[0].top, 0.2, '#c3cede');
        if (prev) for (const k of [0, 1]) beam(prev[k].foot, legs[k].top, 0.2, '#c3cede');
      }
      prev = tall ? legs : null;
    }

    // fari lungo la rincorsa
    const lamps = [];
    for (let d = -50; d <= -2; d += 12) {
      const s = this.skiAt(d);
      for (const k of [-1, 1]) {
        const p = this.at(s, k * (W + 0.3), 0);
        beam(p.clone().setY(p.y - 1.2), p.clone().setY(p.y + 5.4), 0.1, '#3a4258');
        const q = this.at(s, k * (W - 0.3), 5.5);
        lamps.push(this.matrix(q.x, q.y, q.z, s.heading));
      }
    }
    this.instance(new THREE.BoxGeometry(1.5, 0.5, 0.35), new THREE.MeshBasicMaterial({ color: '#fff3c4' }), lamps, { shadow: false });

    // portale in cima, coi semafori verdi
    const top = this.skiAt(-57);
    for (const k of [-1, 1]) {
      const p = this.at(top, k * (W + 1.3), 0);
      box(2.6, 13, 3.4, '#1b4fa8', p.clone().setY(p.y + 4), top.heading);
      box(3, 0.6, 3.8, '#fbfdff', p.clone().setY(p.y + 10.8), top.heading);
      for (let y = 2; y <= 6.5; y += 1.5) box(0.5, 0.7, 0.2, '#5dff7a', this.at(top, k * (W + 0.6), y).addScaledVector(top.tangent, -1.75), top.heading);
    }
    const beamAt = this.at(top, 0, 9);
    box(W * 2 + 1, 3, 1.6, '#1b4fa8', beamAt, top.heading);
    box(W * 2 + 1.4, 0.5, 2.2, '#fbfdff', beamAt.clone().setY(beamAt.y + 1.75), top.heading);
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(W * 1.5, 2.8), new THREE.MeshStandardMaterial({ map: bannerTexture('TRAMPOLINO', '#e8303c', '#a3141f'), roughness: 0.5 }));
    sign.position.copy(beamAt).addScaledVector(top.tangent, -0.85);
    sign.rotation.y = top.heading + Math.PI;
    this.scene.add(sign);

    // dente: riga rossa e parete sotto
    const lip = T.sample(T.jumpAt);
    const line = (s, len, color, y = 0.05) => box(hw * 2, 0.04, len, color, this.at(s, 0, y), s.heading, -Math.atan(s.slope));
    line(this.skiAt(-1.2), 1.2, '#e8303c', 0.06);
    box(W * 2 + 0.4, 5, 0.8, '#1b4fa8', this.at(lip, 0, -2.52).addScaledVector(lip.tangent, -0.3), lip.heading);
    box(W * 2 + 0.4, 0.5, 0.9, '#e8303c', this.at(lip, 0, -0.27).addScaledVector(lip.tangent, -0.3), lip.heading);

    // pendio: righe e cartelli dei metri
    const signs = [];
    for (let d = 20; d <= 80; d += 10) {
      const s = this.skiAt(d);
      line(s, d === 60 ? 0.9 : 0.35, d === 60 ? '#e8303c' : '#3f86d8');
      for (const k of [-1, 1]) {
        const p = this.at(s, k * (T.wallAt + 0.5), 0);
        beam(p.clone().setY(p.y - 0.8), p.clone().setY(p.y + 2.4), 0.09, '#3a4258');
        box(2.5, 1.6, 0.08, '#3a4258', p.clone().setY(p.y + 2.9).addScaledVector(s.tangent, 0.06), s.heading); // retro
        const g = new THREE.PlaneGeometry(2.4, 1.5).toNonIndexed();
        const uv = g.attributes.uv;
        for (let i = 0; i < uv.count; i++) uv.setX(i, (uv.getX(i) + d / 10 - 2) / 7);
        g.rotateY(s.heading + Math.PI);
        g.translate(p.x, p.y + 2.9, p.z);
        signs.push(g);
      }
    }
    add(mergeAll(THREE, signs), new THREE.MeshStandardMaterial({ map: metresTexture(THREE), side: THREE.DoubleSide, roughness: 0.6 }));

    // torre dei giudici, a destra del pendio
    const js = this.skiAt(44);
    const face = js.heading;
    const base = this.at(js, T.wallAt + 8, 0);
    const gy = this.groundHeight(base.x, base.z);
    const H = js.pos.y + 13 - gy;
    box(5, H, 7, '#c9d3e2', base.clone().setY(gy + H / 2 - 1), face);
    box(7, 4.2, 12, '#1b4fa8', base.clone().setY(gy + H), face);
    box(7.6, 0.6, 12.6, '#fbfdff', base.clone().setY(gy + H + 2.4), face);
    for (let i = -2; i <= 2; i++) {
      const w = base.clone().addScaledVector(js.right, -3.55).addScaledVector(js.tangent, i * 2.3).setY(gy + H + 0.3);
      box(0.12, 1.9, 1.8, '#ffe3a0', w, face);
    }
    add(this.merge(parts), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.65 }), true);
  }

  // ------------------------------------------------------------------ paesaggio

  buildScenery() {
    this.buildPines();
    this.buildSnowRocks();
    this.buildChalets();
    this.buildGrandstand();
    // tribune in fondo al trampolino
    // (a sinistra un po' più in là: lì la pista comincia a girare)
    for (const side of [-1, 1]) this.buildGrandstand({ side, at: this.skiAt(82).i, off: this.track.wallAt + (side < 0 ? 6 : 3.2) });
    this.buildIceTunnel();
    this.buildSlalom();
    this.buildSnowmen();
    this.buildCableCar();
    this.buildMountains();
    this.buildSnowfall();
  }

  // Abeti con la neve sui rami, più fitti a boschetti.
  buildPines() {
    const THREE = this.THREE;
    const r = this.r;
    const parts = [{ geo: new THREE.CylinderGeometry(0.22, 0.32, 1.6, 6), color: '#5d4029', matrix: new THREE.Matrix4().makeTranslation(0, 0.8, 0) }];
    [[1.9, 2.6, 1.0], [1.5, 2.3, 2.5], [1.05, 2.0, 3.9]].forEach(([rad, h, y], i) => {
      parts.push({ geo: new THREE.ConeGeometry(rad, h, 8), color: ['#1f5a3c', '#246645', '#2a7350'][i], matrix: new THREE.Matrix4().makeTranslation(0, y + h / 2, 0) });
      parts.push({ geo: new THREE.ConeGeometry(rad * 0.8, h * 0.72, 8), color: '#f3f8ff', matrix: new THREE.Matrix4().makeRotationY(0.3).setPosition(0, y + h * 0.68, 0) });
    });
    const geo = this.merge(parts);
    const mats = [];
    for (let k = 0; k < 2600 && mats.length < 480; k++) {
      const x = -330 + r() * 660;
      const z = -340 + r() * 560;
      if (fbm(x * 0.013 + 7, z * 0.013, 2) < 0.44 || !this.free(x, z, 4)) continue;
      if (Math.hypot(x - LAKE.x, z - LAKE.z) < LAKE.r + 12 || this.nearSki(x, z)) continue;
      const y = this.groundHeight(x, z);
      const slope = Math.abs(this.groundHeight(x + 3, z) - y) + Math.abs(this.groundHeight(x, z + 3) - y);
      if (slope > 5.5 || y > 78) continue;
      mats.push(this.matrix(x, y - 0.3, z, r() * 6.28, 0.9 + r() * 1.1));
    }
    this.instance(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, flatShading: true }), mats);
  }

  // Troppo vicino al trampolino da sci (torre, giudici e tribune)?
  nearSki(x, z) {
    const near = this.track.nearest(x, z, 36);
    return near != null && near.sample.ski != null;
  }

  // Rocce col cappello di neve.
  buildSnowRocks() {
    const THREE = this.THREE;
    const r = this.r;
    const geo = this.merge([
      { geo: new THREE.DodecahedronGeometry(1, 0), color: '#757a88' },
      { geo: new THREE.SphereGeometry(0.92, 9, 5, 0, Math.PI * 2, 0, Math.PI / 2), color: '#f8fbff', matrix: new THREE.Matrix4().makeScale(1, 0.5, 1).setPosition(0, 0.52, 0) },
    ]);
    const mats = [];
    for (let k = 0; k < 700 && mats.length < 90; k++) {
      const x = -260 + r() * 520;
      const z = -270 + r() * 400;
      if (!this.free(x, z, 1.8) || Math.hypot(x - LAKE.x, z - LAKE.z) < LAKE.r + 8 || this.nearSki(x, z)) continue;
      mats.push(this.matrix(x, this.groundHeight(x, z) + 0.1, z, r() * 6, 0.7 + r() * 2.2));
    }
    this.instance(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, flatShading: true }), mats);
  }

  // Chalet di legno coi tetti innevati e le finestre accese, vicino al via e lungo la salita.
  buildChalets() {
    const THREE = this.THREE;
    const T = this.track;
    const r = rng(31);
    const parts = [];
    const glass = [];
    const placed = [];
    const [from, to] = T.def.scenery.village;
    const move = (x, y, z) => new THREE.Matrix4().makeTranslation(x, y, z);
    this.chimneys = [];
    for (let i = 0; i < T.n; i += 12) {
      const s = T.sample(i);
      const inVillage = s.seg >= from && s.seg <= to;
      if (!inVillage && (r() > 0.12 || (s.seg >= 9 && s.seg <= 13))) continue;
      for (const side of [-1, 1]) {
        if (r() < 0.25) continue;
        const w = 7 + r() * 3;
        const l = 8 + r() * 4;
        const p = this.at(s, side * (T.wallAt + 6 + w / 2 + r() * 9), 0);
        const near = T.nearest(p.x, p.z, 40);
        if (near && near.dist < T.wallAt + 3 + l * 0.7) continue;
        if (placed.some((q) => q.distanceTo(p) < 17) || Math.hypot(p.x - LAKE.x, p.z - LAKE.z) < LAKE.r + 14) continue;
        placed.push(p.clone());
        p.y = Math.min(this.groundHeight(p.x, p.z), this.groundHeight(p.x + 4, p.z), this.groundHeight(p.x, p.z + 4)) - 0.6;
        const base = new THREE.Matrix4().makeRotationY(s.heading + (r() - 0.5) * 0.3).setPosition(p);
        const add = (geo, color, m) => parts.push({ geo, color, matrix: base.clone().multiply(m) });
        const h = 4.4 + r() * 1.4;
        const face = -side * (w / 2);
        add(new THREE.BoxGeometry(w + 0.3, 2, l + 0.3), '#a9a6a4', move(0, 1, 0)); // zoccolo di pietra
        add(new THREE.BoxGeometry(w, h, l), ['#8a5430', '#7a4726', '#9a6238'][placed.length % 3], move(0, 2 + h / 2, 0));
        // timpano: un prisma sotto il tetto
        const tri = new THREE.CylinderGeometry(w * 0.577, w * 0.577, l, 3, 1);
        tri.rotateX(Math.PI / 2);
        tri.rotateZ(Math.PI);
        add(tri, '#7a4726', move(0, 2 + h + w * 0.2, 0).multiply(new THREE.Matrix4().makeScale(1, 0.72, 1)));
        for (const k of [-1, 1]) {
          const roof = move(k * w * 0.31, 2 + h + w * 0.2, 0).multiply(new THREE.Matrix4().makeRotationZ(-k * 0.72));
          add(new THREE.BoxGeometry(w * 0.86, 0.25, l + 2), '#5a3420', roof);
          add(new THREE.BoxGeometry(w * 0.88, 0.5, l + 2.2), '#fbfdff', roof.clone().multiply(move(0, 0.34, 0)));
        }
        add(new THREE.BoxGeometry(0.9, 2.6, 0.9), '#8f8b88', move(w * 0.22, 2 + h + w * 0.42, l * 0.2));
        add(new THREE.BoxGeometry(1.3, 0.18, l), '#6a3f22', move(face * 1.18, 4, 0)); // balcone
        add(new THREE.BoxGeometry(0.1, 0.8, l), '#6a3f22', move(face * 1.35, 4.4, 0));
        this.chimneys.push(new THREE.Vector3(w * 0.22, 2 + h + w * 0.42 + 1.5, l * 0.2).applyMatrix4(base));
        // finestre anche sulle due facciate
        for (const k of [-1, 1]) for (const [x, y] of [[-0.27, 4], [0.27, 4], [0, 2.9 + h]]) glass.push(base.clone().multiply(move(x * w, y, k * (l / 2 + 0.05))).multiply(new THREE.Matrix4().makeRotationY(Math.PI / 2)));
        for (const z of [-0.3, 0.05, 0.36]) for (const y of [1.6, 5.2]) if (y > 2 || z !== 0.05) glass.push(base.clone().multiply(move(face * 1.03, y, z * l)));
      }
    }
    const m = new THREE.Mesh(this.merge(parts), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88 }));
    m.castShadow = true;
    m.receiveShadow = true;
    this.scene.add(m);
    this.instance(new THREE.BoxGeometry(0.12, 1.1, 1.2), new THREE.MeshStandardMaterial({ color: '#ffe3a0', emissive: '#ffbf4a', emissiveIntensity: 0.8, roughness: 0.3 }), glass, { shadow: false });
  }

  // Tunnel di ghiaccio azzurro sopra la pista, coi ghiaccioli.
  buildIceTunnel() {
    const THREE = this.THREE;
    const T = this.track;
    const [from, to] = T.def.scenery.iceTunnel.map((p) => T.indexOf(p));
    const W = T.wallAt + 0.9;
    const ARC = 16;
    const rows = Math.round((to - from) / 3);
    const pos = [];
    const col = [];
    const index = [];
    const c1 = new THREE.Color('#1f7fc8');
    const c2 = new THREE.Color('#9fdcf8');
    const c = new THREE.Color();
    for (let j = 0; j <= rows; j++) {
      const s = T.sample(Math.round(from + ((to - from) * j) / rows));
      for (let i = 0; i <= ARC; i++) {
        const a = (i / ARC) * Math.PI;
        const k = 1 + fbm(j * 0.4, i * 0.8 + 3, 3) * 0.2;
        const p = this.at(s, -Math.cos(a) * W * k, Math.sin(a) * TUNNEL_H * k - 0.6);
        pos.push(p.x, p.y, p.z);
        c.copy(c1).lerp(c2, smooth(0.32, 0.68, fbm(i * 0.7 + 8, j * 0.45, 3)));
        col.push(c.r, c.g, c.b);
        if (i < ARC && j < rows) {
          const v = j * (ARC + 1) + i;
          index.push(v, v + 1, v + ARC + 1, v + 1, v + ARC + 2, v + ARC + 1);
        }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(index);
    g.computeVertexNormals();
    const mesh = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.12, metalness: 0.05, emissive: '#0d4f8c', emissiveIntensity: 0.4, envMapIntensity: 0.55, side: THREE.DoubleSide, flatShading: true }));
    this.scene.add(mesh);
    const r = rng(12);
    const icicles = [];
    for (let i = from; i <= to; i += 2) {
      const s = T.sample(i);
      for (let k = 0; k < 2; k++) {
        const u = (r() - 0.5) * 1.3;
        const p = this.at(s, u * W * 0.9, TUNNEL_H * Math.sqrt(1 - Math.min(0.9, (u * 0.9) ** 2)) - 0.2);
        const len = 0.8 + r() * 1.6;
        icicles.push(new THREE.Matrix4().compose(p.setY(p.y - len / 2 + 0.4), new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI, 0, 0)), new THREE.Vector3(0.22 + r() * 0.2, len, 0.22 + r() * 0.2)));
      }
    }
    this.instance(new THREE.ConeGeometry(1, 1, 6), new THREE.MeshStandardMaterial({ color: '#d6f3ff', emissive: '#6fc4f0', emissiveIntensity: 0.35, roughness: 0.08 }), icicles, { shadow: false });
  }

  // Porte dello slalom: coppie di paletti con la bandiera, rosse e blu, ai bordi della discesa.
  buildSlalom() {
    const THREE = this.THREE;
    const T = this.track;
    const [from, to] = T.def.scenery.slalom.map((p) => T.indexOf(p));
    const poles = [];
    const flags = [];
    const colors = [];
    const poleColors = [];
    let n = 0;
    for (let i = from; i < to; i += 13) {
      const s = T.sample(i);
      const color = new THREE.Color(n++ % 2 ? '#2466e0' : '#e8303c');
      for (const k of [-1, 1]) {
        const x = k * (T.halfWidth + T.curb + 0.4);
        for (const d of [0, 1.5]) {
          const p = this.at(s, x + k * d, 1.2);
          poles.push(this.matrix(p.x, p.y, p.z));
          poleColors.push(color);
        }
        const p = this.at(s, x + k * 0.75, 1.75);
        flags.push(this.matrix(p.x, p.y, p.z, s.heading));
        colors.push(color);
      }
    }
    this.instance(new THREE.CylinderGeometry(0.05, 0.05, 2.4, 6), new THREE.MeshStandardMaterial({ roughness: 0.5 }), poles, { colors: poleColors, shadow: false });
    this.instance(new THREE.BoxGeometry(1.4, 0.9, 0.04), new THREE.MeshStandardMaterial({ roughness: 0.7 }), flags, { colors, shadow: false });
  }

  // Pupazzi di neve con sciarpa, carota e cilindro, che guardano la pista.
  buildSnowmen() {
    const THREE = this.THREE;
    const T = this.track;
    const at = (x, y, z) => new THREE.Matrix4().makeTranslation(x, y, z);
    const geo = this.merge([
      { geo: new THREE.SphereGeometry(1, 14, 10), color: '#fdfeff', matrix: at(0, 0.8, 0) },
      { geo: new THREE.SphereGeometry(0.74, 14, 10), color: '#fdfeff', matrix: at(0, 2.1, 0) },
      { geo: new THREE.SphereGeometry(0.52, 14, 10), color: '#fdfeff', matrix: at(0, 3.1, 0) },
      { geo: new THREE.TorusGeometry(0.5, 0.13, 6, 14), color: '#e8303c', matrix: new THREE.Matrix4().makeRotationX(Math.PI / 2).setPosition(0, 2.72, 0) },
      { geo: new THREE.BoxGeometry(0.22, 0.8, 0.12), color: '#e8303c', matrix: at(0.3, 2.35, 0.66) },
      { geo: new THREE.ConeGeometry(0.1, 0.6, 7), color: '#ff8a1a', matrix: new THREE.Matrix4().makeRotationX(Math.PI / 2).setPosition(0, 3.1, 0.75) },
      ...[-0.18, 0.18].map((x) => ({ geo: new THREE.SphereGeometry(0.07, 7, 5), color: '#15151a', matrix: at(x, 3.28, 0.46) })),
      ...[1.8, 2.1, 2.4].map((y) => ({ geo: new THREE.SphereGeometry(0.07, 7, 5), color: '#15151a', matrix: at(0, y, 0.74) })),
      { geo: new THREE.CylinderGeometry(0.62, 0.62, 0.08, 14), color: '#1d1f2b', matrix: at(0, 3.5, 0) },
      { geo: new THREE.CylinderGeometry(0.4, 0.4, 0.7, 14), color: '#1d1f2b', matrix: at(0, 3.85, 0) },
    ]);
    const r = rng(17);
    const mats = [];
    for (let i = 25; i < T.n; i += 47) {
      const s = T.sample(i);
      if (s.ski != null) continue;
      const k = r() < 0.5 ? -1 : 1;
      const p = this.at(s, k * (T.wallAt + 2.6), 0);
      if (!this.free(p.x, p.z, 1.6)) continue;
      mats.push(this.matrix(p.x, this.groundHeight(p.x, p.z) - 0.2, p.z, s.heading + k * -1.9 + Math.PI * (k > 0 ? 1 : 1) * 0 - (k > 0 ? 0.4 : -0.4), 0.9 + r() * 0.4));
    }
    this.instance(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }), mats);
  }

  // Funivia: due stazioni, un pilone, i cavi e le cabine che vanno su e giù (moveCabins).
  buildCableCar() {
    const THREE = this.THREE;
    const ground = (x, z, up) => new THREE.Vector3(x, this.groundHeight(x, z) + up, z);
    const a = ground(118, 92, 16);
    const b = ground(96, -236, 24);
    const steel = new THREE.MeshStandardMaterial({ color: '#565d70', metalness: 0.5, roughness: 0.5 });
    for (const p of [a, b]) {
      const h = p.y - this.groundHeight(p.x, p.z) + 2;
      const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 1.5, h, 8), steel);
      tower.position.set(p.x, p.y - h / 2, p.z);
      tower.castShadow = true;
      const arm = new THREE.Mesh(new THREE.BoxGeometry(9, 0.8, 1.2), steel);
      arm.position.set(p.x, p.y + 0.3, p.z);
      arm.rotation.y = Math.atan2(b.x - a.x, b.z - a.z);
      this.scene.add(tower, arm);
    }
    const dir = new THREE.Vector3().subVectors(b, a);
    const side = new THREE.Vector3(-dir.z, 0, dir.x).normalize().multiplyScalar(3.8);
    // il cavo pende un po' (parabola); non passa mai basso sopra la pista
    this.cable = (k, u) => a.clone().addScaledVector(dir, u).addScaledVector(side, k).setY(a.y + dir.y * u + 34 * u * (1 - u));
    const points = [];
    for (const k of [-1, 1]) for (let i = 0; i < 40; i++) points.push(this.cable(k, i / 40), this.cable(k, (i + 1) / 40));
    this.scene.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(points), new THREE.LineBasicMaterial({ color: '#2b2f3d' })));
    const at = (x, y, z) => new THREE.Matrix4().makeTranslation(x, y, z);
    const cabin = this.merge([
      { geo: new THREE.BoxGeometry(2.4, 1.0, 3.2), color: '#e8303c', matrix: at(0, -4.2, 0) },
      { geo: new THREE.BoxGeometry(2.3, 1.1, 3.1), color: '#bfe6ff', matrix: at(0, -3.2, 0) },
      { geo: new THREE.BoxGeometry(2.6, 0.3, 3.4), color: '#f6f8fb', matrix: at(0, -2.55, 0) },
      { geo: new THREE.BoxGeometry(0.16, 2.5, 0.16), color: '#3a3f50', matrix: at(0, -1.2, 0) },
    ]);
    this.cabins = Array.from({ length: 6 }, (_, i) => ({ side: i % 2 ? 1 : -1, u: (i + 0.5) / 6 }));
    this.cabinMesh = this.instance(cabin, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4 }), this.cabins.map(() => new THREE.Matrix4()));
    this.cabinMesh.frustumCulled = false;
    this.cabinAngle = Math.atan2(dir.x, dir.z);
    this.moveCabins(0);
  }

  moveCabins(dt) {
    this.cabins.forEach((c, i) => {
      c.u = (((c.u + c.side * dt * 0.016) % 1) + 1) % 1;
      const p = this.cable(c.side, c.u);
      this.cabinMesh.setMatrixAt(i, this.matrix(p.x, p.y, p.z, this.cabinAngle));
    });
    this.cabinMesh.instanceMatrix.needsUpdate = true;
  }

  // Cime tutto intorno: roccia grigia in basso e nei canaloni, neve sopra.
  buildMountains() {
    const THREE = this.THREE;
    const r = rng(99);
    const haze = new THREE.Color(this.colors.horizon);
    const parts = [];
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2 + (r() - 0.5) * 0.18;
      const d = 620 + r() * 420;
      const h = 230 + r() * 300;
      const rad = 170 + r() * 170;
      const geo = new THREE.ConeGeometry(rad, h, 26, 9);
      const p = geo.attributes.position;
      const colors = new Float32Array(p.count * 3);
      const far = smooth(560, 1100, d) * 0.4;
      const rock = new THREE.Color('#66738f').lerp(haze, 0.2 + far);
      const snow = new THREE.Color('#ffffff').lerp(haze, far);
      const c = new THREE.Color();
      for (let v = 0; v < p.count; v++) {
        const t = (p.getY(v) + h / 2) / h;
        const ang = Math.atan2(p.getZ(v), p.getX(v));
        const ridge = fbm(Math.cos(ang) * 2.4 + i * 3, Math.sin(ang) * 2.4 + t * 1.6, 3);
        const k = 1 + (ridge - 0.5) * 1.7 * (1 - t * 0.55);
        p.setX(v, p.getX(v) * k);
        p.setZ(v, p.getZ(v) * k);
        if (t > 0.02) p.setY(v, p.getY(v) + (fbm(Math.cos(ang) * 5 + i, Math.sin(ang) * 5 + t * 7, 2) - 0.5) * h * 0.16 * (1 - t));
        // neve sui versanti, roccia nei canaloni e sotto
        c.copy(rock).lerp(snow, smooth(0.5, 0.6, ridge + (t - 0.5) * 0.3 + (fbm(v * 0.37, i, 2) - 0.5) * 0.25));
        c.toArray(colors, v * 3);
      }
      geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      geo.computeVertexNormals();
      geo.translate(Math.sin(a) * d, h / 2 - 20, -80 - Math.cos(a) * d);
      parts.push(geo.toNonIndexed());
    }
    this.scene.add(new THREE.Mesh(mergeAll(THREE, parts), new THREE.MeshLambertMaterial({ vertexColors: true, fog: false, flatShading: true })));
  }

  // Neve che cade: fiocchi in un cubo attorno alla telecamera (chi esce da una parte rientra dall'altra).
  buildSnowfall() {
    const THREE = this.THREE;
    const pos = new Float32Array(FLAKES * 3);
    for (let i = 0; i < pos.length; i++) pos[i] = this.r() * 48;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.flakes = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { time: { value: 0 }, cam: { value: new THREE.Vector3() }, scale: { value: 600 } },
      vertexShader: `uniform float time; uniform vec3 cam; uniform float scale; varying float vA;
        void main() {
          vec3 p = position;
          p.y -= time * (2.2 + fract(position.x * 7.3) * 1.6);
          p.x += sin(time * 0.8 + position.z) * 1.2 + time * 0.9;
          p = mod(p - cam, 48.0) - 24.0;
          vec4 mv = modelViewMatrix * vec4(p + cam, 1.0);
          float d = max(0.5, -mv.z);
          vA = smoothstep(24.0, 12.0, length(p)) * smoothstep(1.0, 3.5, d);
          gl_PointSize = clamp((0.05 + fract(position.z * 3.1) * 0.05) * scale / d, 1.0, 14.0);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `varying float vA;
        void main() {
          float a = smoothstep(0.5, 0.15, length(gl_PointCoord - 0.5)) * vA * 0.85;
          if (a < 0.02) discard;
          gl_FragColor = vec4(1.0, 1.0, 1.0, a);
        }`,
    });
    const pts = new THREE.Points(g, this.flakes);
    pts.frustumCulled = false;
    pts.renderOrder = 3;
    this.scene.add(pts);
  }

  // ------------------------------------------------------------------ ogni fotogramma

  update(dt, focus) {
    super.update(dt, focus);
    const u = this.flakes.uniforms;
    u.time.value = this.time;
    u.cam.value.copy(this.camera.position);
    u.scale.value = (this.H * this.pixelRatio) / (2 * Math.tan((this.camera.fov * Math.PI) / 360));
    this.moveCabins(dt);
    // fumo dai camini vicini
    if (Math.random() < 0.25) {
      const c = this.chimneys[Math.floor(Math.random() * this.chimneys.length)];
      if (c && c.distanceTo(focus) < 110) this.particles.puff({ x: c.x, y: c.y, z: c.z, vx: 0.6, vy: 1.6, vz: 0.2, life: 3, size: 0.8, grow: 2.6, color: [0.86, 0.88, 0.92], alpha: 0.35 });
    }
  }
}

// ------------------------------------------------------------------ immagini

function image(THREE, w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'));
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

// Neve battuta dal gatto: tante righine lungo la pista e qualche traccia di cingolo.
function groomedTexture(THREE) {
  return image(THREE, 128, 256, (ctx) => {
    const r = rng(6);
    ctx.fillStyle = '#eef4fc';
    ctx.fillRect(0, 0, 128, 256);
    for (let x = 0; x < 128; x += 8) {
      ctx.fillStyle = 'rgba(120,160,210,0.28)';
      ctx.fillRect(x, 0, 3, 256);
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      ctx.fillRect(x + 4, 0, 3, 256);
    }
    ctx.fillStyle = 'rgba(110,150,205,0.22)';
    for (let y = 0; y < 256; y += 8) ctx.fillRect(38, y, 26, 4);
    for (let i = 0; i < 260; i++) {
      ctx.fillStyle = r() < 0.6 ? 'rgba(255,255,255,0.8)' : 'rgba(140,175,220,0.35)';
      ctx.fillRect(r() * 128, r() * 256, 2, 2);
    }
  });
}

// Rincorsa del trampolino: neve battuta con quattro coppie di binari di ghiaccio.
function inrunTexture(THREE) {
  return image(THREE, 256, 64, (ctx) => {
    ctx.fillStyle = '#eaf3ff';
    ctx.fillRect(0, 0, 256, 64);
    for (let x = 32; x < 256; x += 64) {
      ctx.fillStyle = '#cfe4fa';
      ctx.fillRect(x - 13, 0, 26, 64);
      for (const k of [-8, 4]) {
        ctx.fillStyle = '#4f9fe0';
        ctx.fillRect(x + k, 0, 4, 64);
        ctx.fillStyle = '#a8dcff';
        ctx.fillRect(x + k + 1, 0, 1, 64);
      }
      ctx.fillStyle = 'rgba(70,120,190,0.35)';
      ctx.fillRect(x - 13, 0, 26, 3);
    }
  });
}

// Sponde della rincorsa: blu con la scritta e una riga bianca e rossa in alto.
function boardTexture(THREE) {
  return image(THREE, 512, 128, (ctx) => {
    ctx.fillStyle = '#1f5fc4';
    ctx.fillRect(0, 0, 512, 128);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, 512, 12);
    ctx.fillStyle = '#e8303c';
    ctx.fillRect(0, 12, 512, 8);
    ctx.font = 'bold 48px "Arial Black", Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffffff';
    ctx.fillText('AYO', 128, 58);
    ctx.fillStyle = '#ffd23f';
    ctx.fillText('NEVI', 384, 58);
  });
}

// Cartelli dei metri del pendio: 20, 30... 80, uno accanto all'altro.
function metresTexture(THREE) {
  return image(THREE, 896, 80, (ctx) => {
    ctx.font = 'bold 56px "Arial Black", Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let i = 0; i < 7; i++) {
      ctx.fillStyle = i === 4 ? '#e8303c' : '#1b4fa8';
      ctx.fillRect(i * 128, 0, 128, 80);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(i * 128 + 5, 5, 118, 70);
      ctx.fillStyle = i === 4 ? '#e8303c' : '#1b4fa8';
      ctx.fillText(String((i + 2) * 10), i * 128 + 64, 43);
    }
  });
}

// Rete rossa di sicurezza (i buchi sono trasparenti).
function netTexture(THREE) {
  return image(THREE, 128, 64, (ctx) => {
    ctx.clearRect(0, 0, 128, 64);
    ctx.strokeStyle = '#ff3a2e';
    ctx.lineWidth = 3.4;
    ctx.beginPath();
    for (let x = -64; x < 192; x += 16) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x + 64, 64);
      ctx.moveTo(x + 64, 0);
      ctx.lineTo(x, 64);
    }
    ctx.stroke();
    ctx.fillStyle = '#ff5a1e';
    ctx.fillRect(0, 0, 128, 7);
    ctx.fillRect(0, 57, 128, 7);
  });
}

// Ghiaccio del lago: azzurro con le crepe bianche.
function iceTexture(THREE) {
  return image(THREE, 512, 512, (ctx) => {
    const r = rng(25);
    ctx.fillStyle = '#a9dcf5';
    ctx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 60; i++) {
      ctx.fillStyle = `rgba(${r() < 0.5 ? '255,255,255' : '90,170,215'},${0.08 + r() * 0.12})`;
      ctx.beginPath();
      ctx.ellipse(r() * 512, r() * 512, 20 + r() * 70, 14 + r() * 40, r() * 3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    for (let i = 0; i < 26; i++) {
      let x = r() * 512;
      let y = r() * 512;
      let a = r() * 6.28;
      ctx.lineWidth = 0.8 + r() * 1.8;
      ctx.beginPath();
      ctx.moveTo(x, y);
      for (let k = 0; k < 9; k++) {
        a += (r() - 0.5) * 0.9;
        x += Math.cos(a) * 26;
        y += Math.sin(a) * 26;
        ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
  });
}
