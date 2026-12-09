// Il mondo 3D del Circuito di Ayoplanet: una pista arcobaleno sospesa nello spazio, dove si corre con le
// navicelle. Parte da KartWorld (world.js: luci, cubi degli oggetti, monete, pannelli turbo, particelle) e
// cambia tutto il resto:
// - cielo: nebulose colorate e stelle (un'immagine disegnata una volta su canvas, usata anche per i
//   riflessi), più stelle nitide (punti) e il sole lontano;
// - niente terreno né mare: sotto la pista c'è il vuoto (groundHeight molto in basso, waterLevel idem);
// - pista: sette strisce arcobaleno che si illuminano da sole, scintille che scorrono, bordi con le luci
//   che corrono e, dove la pista non è aperta (`open` in track.js), barriere di energia trasparenti;
//   sotto, il fondo viola della pista (si vede dove la pista passa sopra se stessa);
// - salto: il bordo luminoso del trampolino e dell'atterraggio, e un anello arcobaleno a metà volo;
// - paesaggio: Ayoplanet (il pianeta azzurro e verde sotto la pista, con l'atmosfera), un gigante gassoso
//   con gli anelli, una luna coi crateri, un pianetino viola, asteroidi che girano, una stazione spaziale
//   ad anello, dischi volanti che passano, stelle dorate che galleggiano accanto alla pista e la scritta
//   olografica AYOPLANET vicino al traguardo.
import { KartWorld, fbm, gridSlot, mix, smooth } from './world.js';
import { bannerTexture, checkerTexture, dotTexture } from './textures.js';

const SKY = { zenith: '#0b0626', horizon: '#1a0f40', haze: '#1a0f40', ground: '#2a1450' };
const RAINBOW = ['#ff3b5c', '#ff8a2a', '#ffd23f', '#3ddc6a', '#2fc8ff', '#4a6bff', '#b45cff'];
const ROAD_DEPTH = 0.7; // spessore della pista
const NEBULA = ['#ff3fa4', '#8a3dff', '#2f7bff', '#22d3ee', '#ff7a3d', '#c040ff'];

export class SpaceWorld extends KartWorld {
  skyColors() {
    return SKY;
  }

  // ------------------------------------------------------------------ cielo, luci e riflessi

  buildSky() {
    const THREE = this.THREE;
    this.scene.fog.near = 260;
    this.scene.fog.far = 1600;
    this.nebula = nebulaTexture(THREE, this.r);
    const sky = new THREE.Mesh(
      new THREE.SphereGeometry(2000, 48, 24),
      new THREE.MeshBasicMaterial({ map: this.nebula, side: THREE.BackSide, fog: false, depthWrite: false }),
    );
    sky.renderOrder = -10;
    sky.frustumCulled = false;
    this.sky = sky;
    this.scene.add(sky);
    // stelle nitide (seguono la telecamera insieme al cielo)
    const dot = dotTexture();
    for (const [count, size, R] of [[1400, 2.2, 1850], [220, 4.5, 1800]]) {
      const pos = new Float32Array(count * 3);
      const col = new Float32Array(count * 3);
      const c = new THREE.Color();
      for (let i = 0; i < count; i++) {
        const u = this.r() * 2 - 1;
        const a = this.r() * Math.PI * 2;
        const q = Math.sqrt(1 - u * u);
        pos.set([Math.cos(a) * q * R, u * R, Math.sin(a) * q * R], i * 3);
        c.setHSL([0.6, 0.12, 0.0, 0.75][i % 4], 0.6, 0.75 + this.r() * 0.25);
        col.set([c.r, c.g, c.b], i * 3);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      g.setAttribute('color', new THREE.BufferAttribute(col, 3));
      const pts = new THREE.Points(g, new THREE.PointsMaterial({
        size, sizeAttenuation: false, map: dot, vertexColors: true, transparent: true, depthWrite: false, fog: false, toneMapped: false,
      }));
      pts.frustumCulled = false;
      sky.add(pts);
    }
    // il sole: una stella bianca e calda, lontana
    const glow = glowTexture(THREE, ['rgba(255,250,235,1)', 'rgba(255,214,150,0.55)', 'rgba(255,140,90,0.12)', 'rgba(255,120,80,0)']);
    const sun = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false }));
    sun.position.copy(this.sunDir).multiplyScalar(1700);
    sun.scale.setScalar(520);
    sky.add(sun);
  }

  buildLights() {
    super.buildLights();
    this.hemi.color.set('#a99cff');
    this.hemi.groundColor.set('#30186a');
    this.hemi.intensity = 1.0;
    this.sun.intensity = 2.3;
  }

  // Riflessi: la stessa nebulosa del cielo.
  buildEnvironment() {
    const THREE = this.THREE;
    const envScene = new THREE.Scene();
    const sky = new THREE.Mesh(new THREE.SphereGeometry(50, 32, 16), new THREE.MeshBasicMaterial({ map: this.nebula, side: THREE.BackSide }));
    envScene.add(sky);
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envTarget = pmrem.fromScene(envScene, 0.02);
    this.scene.environment = this.envTarget.texture;
    pmrem.dispose();
    sky.geometry.dispose();
    sky.material.dispose();
  }

  // Niente terreno e niente mare: sotto c'è il vuoto.
  buildTerrain() {}

  groundHeight() {
    return -10000;
  }

  buildWater() {
    this.waterLevel = -10000;
  }

  // ------------------------------------------------------------------ pista arcobaleno

  buildRoad() {
    const THREE = this.THREE;
    const T = this.track;
    const hw = T.halfWidth;
    const edge = hw + T.curb;
    const wall = T.wallAt;
    // strisce arcobaleno che si illuminano da sole
    const rainbow = rainbowTexture(THREE);
    const road = new THREE.Mesh(
      this.ribbon((s) => this.at(s, -hw, 0), (s) => this.at(s, hw, 0), { vScale: 8 }),
      new THREE.MeshStandardMaterial({ map: rainbow, emissiveMap: rainbow, emissive: '#ffffff', emissiveIntensity: 0.42, roughness: 0.6, metalness: 0, envMapIntensity: 0.35 }),
    );
    road.receiveShadow = true;
    // scintille che scorrono sopra le strisce
    this.sparkleTex = sparkleTexture(THREE, this.r);
    const sparkle = new THREE.Mesh(
      this.ribbon((s) => this.at(s, -hw, 0.03), (s) => this.at(s, hw, 0.03), { vScale: 16 }),
      new THREE.MeshBasicMaterial({ map: this.sparkleTex, transparent: true, opacity: 0.4, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }),
    );
    sparkle.renderOrder = 1;
    // bordi con le luci che corrono
    this.edgeTex = edgeTexture(THREE);
    const edgeMat = new THREE.MeshBasicMaterial({ map: this.edgeTex, toneMapped: false });
    const edgeL = new THREE.Mesh(this.ribbon((s) => this.at(s, -edge, 0.02), (s) => this.at(s, -hw, 0.02), { vScale: 4 }), edgeMat);
    const edgeR = new THREE.Mesh(this.ribbon((s) => this.at(s, hw, 0.02), (s) => this.at(s, edge, 0.02), { vScale: 4 }), edgeMat);
    // fianchi e fondo della pista
    const sideMat = new THREE.MeshBasicMaterial({ color: '#cbb8ff', side: THREE.DoubleSide, toneMapped: false });
    const sides = [-1, 1].map((k) => new THREE.Mesh(this.ribbon((s) => this.at(s, k * edge, -ROAD_DEPTH), (s) => this.at(s, k * edge, 0.02), { vScale: 4 }), sideMat));
    const bottom = new THREE.Mesh(
      this.ribbon((s) => this.at(s, edge, -ROAD_DEPTH), (s) => this.at(s, -edge, -ROAD_DEPTH), { vScale: 8 }),
      new THREE.MeshStandardMaterial({ color: '#2a1260', emissive: '#3c1c86', emissiveIntensity: 0.5, roughness: 0.5 }),
    );
    for (const m of [road, sparkle, edgeL, edgeR, ...sides, bottom]) this.scene.add(m);
    // barriere di energia dove la pista non è aperta (né sul vuoto)
    const H = T.def.wall;
    const railed = (s) => s.gap || s.open;
    const barrierTex = barrierTexture(THREE);
    const neon = new THREE.MeshBasicMaterial({ color: '#c9f6ff', side: THREE.DoubleSide, toneMapped: false });
    for (const [k, color] of [[-1, '#ff63d8'], [1, '#4fd8ff']]) {
      const wallMesh = new THREE.Mesh(
        this.ribbon((s) => this.at(s, k * wall, -0.05), (s) => this.at(s, k * wall, H), { vScale: 6, skip: railed }),
        new THREE.MeshBasicMaterial({ map: barrierTex, color, transparent: true, opacity: 0.85, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }),
      );
      wallMesh.renderOrder = 2;
      const top = new THREE.Mesh(this.ribbon((s) => this.at(s, k * wall, H - 0.07), (s) => this.at(s, k * wall, H + 0.07), { vScale: 6, skip: railed }), neon);
      this.scene.add(wallMesh, top);
    }
    // paletti luminosi delle barriere, uno ogni 6 m
    const posts = [];
    for (let i = 0; i < T.n; i += 6 / T.spacing) {
      const s = T.sample(Math.round(i));
      if (railed(s) || railed(T.sample(Math.round(i) + 3)) || railed(T.sample(Math.round(i) - 3))) continue;
      for (const k of [-1, 1]) {
        const p = this.at(s, k * wall, (H + 0.2) / 2 - 0.1);
        posts.push(this.matrix(p.x, p.y, p.z));
      }
    }
    this.instance(new THREE.CylinderGeometry(0.09, 0.09, H + 0.2, 8), neon, posts, { shadow: false });
    this.buildRampEdge();
  }

  // Bordo luminoso del trampolino e dell'atterraggio, e l'anello arcobaleno a metà del salto.
  buildRampEdge() {
    const THREE = this.THREE;
    const T = this.track;
    if (T.rampEnd < 0) return;
    const w = (T.halfWidth + T.curb) * 2;
    const lipMat = new THREE.MeshBasicMaterial({ color: '#ffe66b', toneMapped: false });
    for (const [idx, dir] of [[T.rampEnd, -1], [T.gapEnd + 1, 1]]) {
      const s = T.sample(idx);
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, ROAD_DEPTH + 0.1, 0.3), lipMat);
      m.position.copy(this.at(s, 0, -ROAD_DEPTH / 2)).addScaledVector(s.tangent, dir * -0.1);
      m.rotation.y = s.heading;
      this.scene.add(m);
    }
    const mid = T.sample(Math.round((T.rampEnd + T.gapEnd) / 2));
    this.flyRing = rainbowRing(THREE, 13, 0.32);
    this.flyRing.position.copy(this.at(mid, 0, 3));
    this.flyRing.rotation.y = mid.heading;
    this.scene.add(this.flyRing);
  }

  // ------------------------------------------------------------------ traguardo

  // Linea a scacchi, caselle della griglia e portale: un anello arcobaleno attorno alla pista con lo
  // striscione AYOPLANET e le luci del via.
  buildStart() {
    const THREE = this.THREE;
    const T = this.track;
    const s = T.sample(0);
    const hw = T.halfWidth;
    const checker = checkerTexture(8);
    checker.repeat.set(hw, 1);
    const line = new THREE.Mesh(new THREE.PlaneGeometry(hw * 2, 2), new THREE.MeshStandardMaterial({ map: checker, roughness: 0.6, emissive: '#ffffff', emissiveMap: checker, emissiveIntensity: 0.25 }));
    line.rotation.order = 'YXZ';
    line.rotation.set(-Math.PI / 2, s.heading, 0);
    line.position.copy(this.at(s, 0, 0.05));
    this.scene.add(line);
    const slotMat = new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false });
    const slotGeo = new THREE.PlaneGeometry(2.6, 0.25);
    for (let k = 0; k < 12; k++) {
      const p = gridSlot(T, k);
      const ss = T.sample(Math.round(p.idx));
      const m = new THREE.Mesh(slotGeo, slotMat);
      m.rotation.order = 'YXZ';
      m.rotation.set(-Math.PI / 2, ss.heading, 0);
      m.position.copy(T.pointAt(p.idx + 1.4, p.lateral, 0.06));
      this.scene.add(m);
    }
    const gate = new THREE.Group();
    const R = T.wallAt + 2.2;
    gate.add(rainbowRing(THREE, R, 0.42));
    const bannerTex = bannerTexture('AYOPLANET', '#8a3dff', '#3b1d9e');
    const frame = new THREE.MeshStandardMaterial({ color: '#1c1640', roughness: 0.4, metalness: 0.6 });
    const banner = new THREE.Mesh(new THREE.BoxGeometry(16, 2.6, 0.5), [
      frame, frame, frame, frame,
      new THREE.MeshStandardMaterial({ map: bannerTex, emissiveMap: bannerTex, emissive: '#ffffff', emissiveIntensity: 0.4, roughness: 0.5 }),
      new THREE.MeshStandardMaterial({ map: bannerTex, emissiveMap: bannerTex, emissive: '#ffffff', emissiveIntensity: 0.4, roughness: 0.5 }),
    ]);
    banner.position.y = 9.4;
    gate.add(banner);
    this.startLights = [];
    const box = new THREE.Mesh(new THREE.BoxGeometry(3.6, 1.1, 0.5), frame);
    box.position.y = 7.5;
    gate.add(box);
    for (let i = 0; i < 3; i++) {
      const m = new THREE.Mesh(new THREE.SphereGeometry(0.32, 16, 12), new THREE.MeshStandardMaterial({ color: '#331114', emissive: '#000000', roughness: 0.3 }));
      m.position.set((i - 1) * 1.0, 7.5, -0.3);
      gate.add(m);
      this.startLights.push(m);
    }
    // cavi che tengono lo striscione all'anello
    for (const side of [-1, 1]) {
      const c = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.6, 6), frame);
      c.position.set(side * 7.2, 11.4, 0);
      gate.add(c);
    }
    gate.position.copy(this.at(s, 0, 0));
    gate.rotation.y = s.heading;
    this.scene.add(gate);
  }

  // ------------------------------------------------------------------ paesaggio

  buildScenery() {
    this.buildPlanets();
    this.buildAsteroids();
    this.buildStation();
    this.buildUfos();
    this.buildStars();
    this.buildSign();
  }

  // Pianeti lontani (non si vedono nella foschia e non hanno ombre): Ayoplanet sotto la pista, il gigante
  // gassoso con gli anelli, la luna e il pianetino viola. Girano piano su se stessi.
  buildPlanets() {
    const THREE = this.THREE;
    this.planets = [];
    const add = (map, r, x, y, z, spin, tilt = 0.2) => {
      const m = new THREE.Mesh(
        new THREE.SphereGeometry(r, 64, 32),
        new THREE.MeshStandardMaterial({ map, roughness: 1, metalness: 0, emissive: '#140c30', emissiveIntensity: 1, fog: false }),
      );
      m.position.set(x, y, z);
      m.rotation.z = tilt;
      this.scene.add(m);
      this.planets.push({ m, spin });
      return m;
    };
    const home = add(earthTexture(THREE), 290, 40, -390, -40, 0.006, 0.35);
    const atmo = new THREE.Mesh(new THREE.SphereGeometry(290 * 1.05, 64, 32), atmosphereMaterial(THREE, '#5cc8ff'));
    atmo.position.copy(home.position);
    this.scene.add(atmo);
    const giant = add(gasTexture(THREE, this.r), 210, -720, 170, -920, 0.01, 0.12);
    const ring = new THREE.Mesh(ringGeometry(THREE, 270, 430), new THREE.MeshBasicMaterial({
      map: ringTexture(THREE, this.r), side: THREE.DoubleSide, transparent: true, depthWrite: false, fog: false,
    }));
    ring.position.copy(giant.position);
    ring.rotation.set(-Math.PI / 2 + 0.38, 0, 0.3);
    this.scene.add(ring);
    add(moonTexture(THREE, this.r), 70, 640, 230, 520, 0.02);
    add(purpleTexture(THREE), 44, 920, 430, -260, 0.03);
  }

  // Asteroidi: sassi bitorzoluti di tante misure attorno alla pista (mai sopra), che girano piano.
  buildAsteroids() {
    const THREE = this.THREE;
    const T = this.track;
    const geo = new THREE.IcosahedronGeometry(1, 2);
    const p = geo.attributes.position;
    const v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      const k = 1 + (fbm(v.x * 1.7 + 3, v.y * 1.7 + v.z * 1.3, 3) - 0.5) * 0.7;
      v.multiplyScalar(k);
      p.setXYZ(i, v.x, v.y * 0.8, v.z);
    }
    geo.computeVertexNormals();
    this.asteroids = [];
    let tries = 0;
    while (this.asteroids.length < 110 && tries++ < 4000) {
      const x = -320 + this.r() * 640;
      const z = -300 + this.r() * 600;
      const y = -70 + this.r() * 190;
      const size = 1.5 + this.r() ** 2.5 * 14;
      const near = T.nearest(x, z, T.wallAt + size + 30);
      if (near && Math.abs(near.sample.pos.y - y) < size + 16) continue;
      this.asteroids.push({
        pos: new THREE.Vector3(x, y, z), size,
        axis: new THREE.Vector3(this.r() - 0.5, this.r() - 0.5, this.r() - 0.5).normalize(),
        speed: (this.r() - 0.5) * 0.5, angle: this.r() * 6,
      });
    }
    const colors = this.asteroids.map(() => new THREE.Color().setHSL(0.07 + this.r() * 0.06, 0.18, 0.32 + this.r() * 0.18));
    this.asteroidMesh = this.instance(geo, new THREE.MeshStandardMaterial({ roughness: 0.92, metalness: 0.05, flatShading: true }), this.asteroids.map(() => new THREE.Matrix4()), { colors, shadow: false });
    this.updateAsteroids(0);
  }

  updateAsteroids(dt) {
    const THREE = this.THREE;
    const m = this._am ?? (this._am = new THREE.Matrix4());
    const q = this._aq ?? (this._aq = new THREE.Quaternion());
    const sc = this._as ?? (this._as = new THREE.Vector3());
    this.asteroids.forEach((a, i) => {
      a.angle += a.speed * dt;
      q.setFromAxisAngle(a.axis, a.angle);
      sc.setScalar(a.size);
      m.compose(a.pos, q, sc);
      this.asteroidMesh.setMatrixAt(i, m);
    });
    this.asteroidMesh.instanceMatrix.needsUpdate = true;
  }

  // Stazione spaziale ad anello che gira piano, coi pannelli solari e le luci.
  buildStation() {
    const THREE = this.THREE;
    const metal = new THREE.MeshStandardMaterial({ color: '#d7dbe6', roughness: 0.35, metalness: 0.75 });
    const dark = new THREE.MeshStandardMaterial({ color: '#3a3f52', roughness: 0.5, metalness: 0.6 });
    const panel = new THREE.MeshStandardMaterial({ map: panelTexture(THREE), roughness: 0.3, metalness: 0.5, emissive: '#10245a', emissiveIntensity: 0.6 });
    const station = new THREE.Group();
    const spin = new THREE.Group();
    station.add(spin);
    spin.add(new THREE.Mesh(new THREE.TorusGeometry(38, 3, 14, 80), metal));
    for (let i = 0; i < 4; i++) {
      const s = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.9, 38, 8), dark);
      s.rotation.z = (i / 4) * Math.PI;
      spin.add(s);
    }
    // finestre accese lungo l'anello
    const win = new THREE.MeshBasicMaterial({ color: '#ffe9a8', toneMapped: false });
    for (let i = 0; i < 40; i++) {
      const a = (i / 40) * Math.PI * 2;
      const w = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.8, 0.3), win);
      w.position.set(Math.cos(a) * 38, Math.sin(a) * 38, 3.0);
      w.rotation.z = a;
      spin.add(w);
    }
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(6, 6, 22, 20), metal);
    hub.rotation.x = Math.PI / 2;
    station.add(hub);
    for (const k of [-1, 1]) {
      const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 0.8, 30, 8), dark);
      arm.rotation.x = Math.PI / 2;
      arm.position.z = k * 24;
      station.add(arm);
      for (const side of [-1, 1]) {
        const p = new THREE.Mesh(new THREE.BoxGeometry(34, 0.4, 9), panel);
        p.position.set(side * 19, 0, k * 34);
        station.add(p);
      }
    }
    const beacon = new THREE.Mesh(new THREE.SphereGeometry(1.4, 12, 8), new THREE.MeshBasicMaterial({ color: '#ff4060', toneMapped: false }));
    beacon.position.z = 12;
    station.add(beacon);
    this.beacon = beacon;
    station.position.set(300, 95, -330);
    station.rotation.set(0.55, -0.7, 0.2);
    this.scene.add(station);
    this.stationSpin = spin;
  }

  // Dischi volanti che fanno il giro largo attorno alla pista.
  buildUfos() {
    const THREE = this.THREE;
    const metal = new THREE.MeshStandardMaterial({ color: '#c9d2e0', roughness: 0.25, metalness: 0.85 });
    const glass = new THREE.MeshPhysicalMaterial({ color: '#7ff6c8', transparent: true, opacity: 0.6, roughness: 0.05, emissive: '#1d7a5a', emissiveIntensity: 0.6 });
    this.ufos = [];
    for (let i = 0; i < 3; i++) {
      const g = new THREE.Group();
      const body = new THREE.Mesh(new THREE.SphereGeometry(4, 28, 14), metal);
      body.scale.set(1, 0.26, 1);
      const dome = new THREE.Mesh(new THREE.SphereGeometry(1.7, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), glass);
      dome.position.y = 0.6;
      const lights = new THREE.Mesh(new THREE.TorusGeometry(3.7, 0.22, 8, 40), new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false }));
      lights.rotation.x = Math.PI / 2;
      g.add(body, dome, lights);
      this.scene.add(g);
      this.ufos.push({ g, lights, r: 230 + i * 45, y: 60 + i * 22, speed: (i % 2 ? -1 : 1) * (0.05 + i * 0.012), phase: i * 2.1 });
    }
  }

  // Stelle dorate che galleggiano accanto alla pista e girano.
  buildStars() {
    const THREE = this.THREE;
    const T = this.track;
    const shape = new THREE.Shape();
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2 + Math.PI / 2;
      const r = i % 2 ? 0.5 : 1.25;
      if (i === 0) shape.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      else shape.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    shape.closePath();
    const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.3, bevelEnabled: true, bevelSize: 0.12, bevelThickness: 0.12, bevelSegments: 2 });
    geo.center();
    this.stars = [];
    let side = 1;
    for (let i = 20; i < T.n; i += 26 / T.spacing) {
      const s = T.sample(Math.round(i));
      if (s.gap) continue;
      side = -side;
      const p = this.at(s, side * (T.wallAt + 6 + this.r() * 7), 2.5 + this.r() * 4);
      this.stars.push({ pos: p, spin: this.r() * 6, speed: 0.8 + this.r() * 0.8 });
    }
    const mat = new THREE.MeshStandardMaterial({ color: '#ffd84a', emissive: '#ffae00', emissiveIntensity: 0.8, roughness: 0.25, metalness: 0.4 });
    this.starMesh = this.instance(geo, mat, this.stars.map(() => new THREE.Matrix4()), { shadow: false });
    this.updateStars(0);
  }

  updateStars(t) {
    const THREE = this.THREE;
    const m = this._sm ?? (this._sm = new THREE.Matrix4());
    const q = this._sq ?? (this._sq = new THREE.Quaternion());
    const e = this._se ?? (this._se = new THREE.Euler());
    const p = this._sp ?? (this._sp = new THREE.Vector3());
    const one = this._s1 ?? (this._s1 = new THREE.Vector3(1, 1, 1));
    this.stars.forEach((s, i) => {
      e.set(0, t * s.speed + s.spin, 0);
      q.setFromEuler(e);
      p.copy(s.pos);
      p.y += Math.sin(t * 1.3 + s.spin) * 0.4;
      m.compose(p, q, one);
      this.starMesh.setMatrixAt(i, m);
    });
    this.starMesh.instanceMatrix.needsUpdate = true;
  }

  // La scritta olografica AYOPLANET accanto al rettilineo d'arrivo.
  buildSign() {
    const THREE = this.THREE;
    const T = this.track;
    const s = T.sample(Math.round(55 / T.spacing));
    const tex = signTexture(THREE);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(48, 12), new THREE.MeshBasicMaterial({
      map: tex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
    }));
    m.position.copy(this.at(s, -(T.wallAt + 34), 14));
    m.rotation.y = Math.atan2(s.right.x, s.right.z);
    this.scene.add(m);
    this.sign = m;
  }

  // ------------------------------------------------------------------ ogni fotogramma

  update(dt, focus) {
    super.update(dt, focus);
    const t = this.time;
    this.sparkleTex.offset.y = (-t * 0.35) % 1;
    this.edgeTex.offset.y = (-t * 1.4) % 1;
    for (const p of this.planets) p.m.rotation.y += p.spin * dt;
    this.updateAsteroids(dt);
    this.updateStars(t);
    this.stationSpin.rotation.z += dt * 0.06;
    this.beacon.visible = t % 1.4 < 0.25;
    for (const u of this.ufos) {
      const a = t * u.speed + u.phase;
      u.g.position.set(Math.cos(a) * u.r, u.y + Math.sin(t * 0.8 + u.phase) * 4, -20 + Math.sin(a) * u.r);
      u.g.rotation.z = Math.sin(t * 0.6 + u.phase) * 0.12;
      u.g.rotation.y += dt * 0.8;
      u.lights.material.color.setHSL((t * 0.25 + u.phase) % 1, 1, 0.65);
    }
    if (this.flyRing) this.flyRing.rotation.z = t * 0.4;
    this.sign.material.opacity = 0.8 + Math.sin(t * 3) * 0.1 + (Math.random() < 0.03 ? -0.4 : 0);
  }
}

// ------------------------------------------------------------------ forme

// Anello arcobaleno: sette tori uno dentro l'altro, dal rosso (fuori) al viola (dentro).
function rainbowRing(THREE, R, tube) {
  const g = new THREE.Group();
  RAINBOW.forEach((color, i) => {
    const m = new THREE.Mesh(new THREE.TorusGeometry(R - i * tube * 2, tube, 8, 72), new THREE.MeshBasicMaterial({ color, toneMapped: false }));
    g.add(m);
  });
  return g;
}

// Anello piatto con le coordinate dell'immagine lungo il raggio (u = 0 dentro, 1 fuori).
function ringGeometry(THREE, inner, outer) {
  const g = new THREE.RingGeometry(inner, outer, 128, 1);
  const p = g.attributes.position;
  const uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    const r = Math.hypot(p.getX(i), p.getY(i));
    uv.setXY(i, (r - inner) / (outer - inner), 0.5);
  }
  return g;
}

// Bordo luminoso dell'atmosfera: più chiaro dove la si guarda di taglio.
function atmosphereMaterial(THREE, color) {
  return new THREE.ShaderMaterial({
    uniforms: { color: { value: new THREE.Color(color) } },
    vertexShader: `varying vec3 vN; varying vec3 vV;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vN = normalize(normalMatrix * normal);
        vV = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `uniform vec3 color; varying vec3 vN; varying vec3 vV;
      void main() {
        float rim = pow(1.0 - max(dot(normalize(vN), normalize(vV)), 0.0), 2.6);
        gl_FragColor = vec4(color * rim * 1.6, rim);
      }`,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
}

// ------------------------------------------------------------------ immagini disegnate nel codice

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

// Cielo: blu notte con le nebulose rosa, viola, azzurre e arancioni, la Via Lattea e tante stelline.
function nebulaTexture(THREE, r) {
  const W = 2048;
  const H = 1024;
  const [c, ctx] = canvas(W, H);
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#07041a');
  g.addColorStop(0.5, '#120a34');
  g.addColorStop(1, '#090520');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  ctx.globalCompositeOperation = 'lighter';
  const blob = (x, y, rad, color, alpha) => {
    for (const dx of [-W, 0, W]) {
      const gr = ctx.createRadialGradient(x + dx, y, 0, x + dx, y, rad);
      gr.addColorStop(0, hexA(color, alpha));
      gr.addColorStop(0.5, hexA(color, alpha * 0.4));
      gr.addColorStop(1, hexA(color, 0));
      ctx.fillStyle = gr;
      ctx.fillRect(x + dx - rad, y - rad, rad * 2, rad * 2);
    }
  };
  // la Via Lattea: una fascia ondulata di nuvolette chiare
  for (let i = 0; i < 70; i++) {
    const x = r() * W;
    const y = H * 0.5 + Math.sin((x / W) * Math.PI * 2) * H * 0.18 + (r() - 0.5) * 90;
    blob(x, y, 40 + r() * 90, i % 3 ? '#b9a8ff' : '#ffd0f0', 0.045);
  }
  // nebulose
  for (let i = 0; i < 46; i++) {
    const x = r() * W;
    const y = H * (0.2 + r() * 0.6);
    blob(x, y, 70 + r() * 260, NEBULA[i % NEBULA.length], 0.05 + r() * 0.09);
  }
  // stelline
  for (let i = 0; i < 4200; i++) {
    const x = r() * W;
    const y = r() * H;
    const a = r() ** 3;
    ctx.fillStyle = `rgba(255,255,255,${0.25 + a * 0.75})`;
    const s = a > 0.8 ? 2 : 1;
    ctx.fillRect(x, y, s, s);
  }
  ctx.globalCompositeOperation = 'source-over';
  return tex(THREE, c, false);
}

function hexA(hex, a) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`;
}

// Alone tondo (sole).
function glowTexture(THREE, stops) {
  const [c, ctx] = canvas(256, 256);
  const g = ctx.createRadialGradient(128, 128, 0, 128, 128, 128);
  stops.forEach((s, i) => g.addColorStop([0, 0.08, 0.35, 1][i], s));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  return tex(THREE, c, false);
}

// Pista: sette strisce arcobaleno di traverso (u), più chiare al centro, con le linee bianche tra una e
// l'altra e le giunture scure dei pannelli lungo la pista (v).
function rainbowTexture(THREE) {
  const W = 512;
  const H = 128;
  const [c, ctx] = canvas(W, H);
  const w = W / RAINBOW.length;
  RAINBOW.forEach((color, i) => {
    const g = ctx.createLinearGradient(i * w, 0, (i + 1) * w, 0);
    g.addColorStop(0, shade(color, -0.25));
    g.addColorStop(0.5, shade(color, 0.25));
    g.addColorStop(1, shade(color, -0.25));
    ctx.fillStyle = g;
    ctx.fillRect(i * w, 0, w + 1, H);
  });
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  for (let i = 1; i < RAINBOW.length; i++) ctx.fillRect(i * w - 1.5, 0, 3, H);
  ctx.fillStyle = 'rgba(20,0,40,0.28)';
  ctx.fillRect(0, 0, W, 3);
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  ctx.fillRect(0, H / 2, W, 2);
  return tex(THREE, c);
}

function shade(hex, k) {
  const n = parseInt(hex.slice(1), 16);
  const f = (v) => Math.round(k > 0 ? v + (255 - v) * k : v * (1 + k));
  return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`;
}

// Scintille: stelline a quattro punte sparse (si sommano alla pista e scorrono).
function sparkleTexture(THREE, r) {
  const [c, ctx] = canvas(256, 512);
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, 256, 512);
  for (let i = 0; i < 46; i++) {
    const x = 8 + r() * 240;
    const y = r() * 512;
    const s = 2 + r() * 4;
    const g = ctx.createRadialGradient(x, y, 0, x, y, s * 1.6);
    g.addColorStop(0, 'rgba(255,255,255,0.9)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - s * 2, y - s * 2, s * 4, s * 4);
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.fillRect(x - s * 1.8, y - 0.7, s * 3.6, 1.4);
    ctx.fillRect(x - 0.7, y - s * 1.8, 1.4, s * 3.6);
  }
  return tex(THREE, c);
}

// Bordo della pista: luci bianche che corrono su un fondo lilla.
function edgeTexture(THREE) {
  const [c, ctx] = canvas(32, 64);
  ctx.fillStyle = '#9d7cff';
  ctx.fillRect(0, 0, 32, 64);
  for (const y of [4, 36]) {
    const g = ctx.createLinearGradient(0, y - 4, 0, y + 24);
    g.addColorStop(0, 'rgba(255,255,255,0)');
    g.addColorStop(0.4, 'rgba(255,255,255,1)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, y - 4, 32, 28);
  }
  return tex(THREE, c);
}

// Barriera di energia: forte in basso e sempre più trasparente in alto (u), con le righe di un reticolo.
function barrierTexture(THREE) {
  const [c, ctx] = canvas(64, 64);
  const g = ctx.createLinearGradient(0, 0, 64, 0);
  g.addColorStop(0, 'rgba(255,255,255,0.85)');
  g.addColorStop(0.35, 'rgba(255,255,255,0.3)');
  g.addColorStop(1, 'rgba(255,255,255,0.08)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  for (let x = 0; x < 64; x += 16) ctx.fillRect(x, 0, 1.5, 64);
  for (let y = 0; y < 64; y += 16) ctx.fillRect(0, y, 64, 1.5);
  const t = tex(THREE, c);
  t.colorSpace = THREE.NoColorSpace;
  return t;
}

// Pannelli solari: celle blu in un reticolo chiaro.
function panelTexture(THREE) {
  const [c, ctx] = canvas(128, 64);
  ctx.fillStyle = '#c8cfe0';
  ctx.fillRect(0, 0, 128, 64);
  for (let x = 0; x < 128; x += 16) {
    for (let y = 0; y < 64; y += 16) {
      const g = ctx.createLinearGradient(x, y, x + 14, y + 14);
      g.addColorStop(0, '#2a5fd8');
      g.addColorStop(1, '#13286e');
      ctx.fillStyle = g;
      ctx.fillRect(x + 1, y + 1, 14, 14);
    }
  }
  return tex(THREE, c, false);
}

// Scritta AYOPLANET luminosa, con le righe di un ologramma.
function signTexture(THREE) {
  const [c, ctx] = canvas(1024, 256);
  ctx.font = 'bold 170px "Arial Black", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const g = ctx.createLinearGradient(0, 0, 1024, 0);
  RAINBOW.forEach((col, i) => g.addColorStop(i / (RAINBOW.length - 1), col));
  ctx.shadowColor = '#c18bff';
  ctx.shadowBlur = 40;
  ctx.fillStyle = g;
  ctx.fillText('AYOPLANET', 512, 132);
  ctx.shadowBlur = 0;
  ctx.globalCompositeOperation = 'destination-out';
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  for (let y = 0; y < 256; y += 6) ctx.fillRect(0, y, 1024, 2);
  return tex(THREE, c, false);
}

// Disegna un pianeta pixel per pixel: color(x, y, lon, lat) → [r, g, b] (0-255), con la longitudine che
// gira tutta attorno (il rumore si richiude ai bordi dell'immagine).
function planetTexture(THREE, W, H, color) {
  const [c, ctx] = canvas(W, H);
  const img = ctx.createImageData(W, H);
  for (let y = 0; y < H; y++) {
    const lat = (y / H - 0.5) * Math.PI;
    for (let x = 0; x < W; x++) {
      const lon = (x / W) * Math.PI * 2;
      const [r, g, b] = color(Math.cos(lon), Math.sin(lon), lat);
      const k = (y * W + x) * 4;
      img.data[k] = r;
      img.data[k + 1] = g;
      img.data[k + 2] = b;
      img.data[k + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return tex(THREE, c, false);
}

const lerp3 = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];

// Ayoplanet: oceani azzurri, continenti verdi con le spiagge, ghiaccio ai poli e nuvole.
function earthTexture(THREE) {
  return planetTexture(THREE, 512, 256, (cx, sx, lat) => {
    const n = fbm(cx * 2.2 + 10, sx * 2.2 + lat * 2.4, 5);
    const cl = fbm(cx * 3.5 + 40, sx * 3.5 + lat * 5, 4);
    let col;
    if (n < 0.5) col = lerp3([18, 62, 160], [40, 140, 225], smooth(0.3, 0.5, n));
    else if (n < 0.53) col = [226, 206, 140];
    else col = lerp3([70, 170, 72], [40, 110, 50], smooth(0.53, 0.7, n));
    const ice = smooth(1.05, 1.3, Math.abs(lat) + (n - 0.5) * 0.4);
    col = lerp3(col, [240, 248, 255], ice);
    col = lerp3(col, [255, 255, 255], smooth(0.55, 0.75, cl) * 0.85);
    return col;
  });
}

// Gigante gassoso: fasce color crema, arancio e rosa, mosse dal rumore, con una grande macchia.
function gasTexture(THREE, r) {
  const bands = [[250, 222, 180], [236, 150, 92], [214, 108, 130], [252, 196, 150], [190, 110, 80]];
  const off = r() * 10;
  return planetTexture(THREE, 512, 256, (cx, sx, lat) => {
    const n = fbm(cx * 1.5 + off, sx * 1.5 + lat * 1.2, 4);
    const v = lat * 7 + n * 3.2;
    const f = (Math.sin(v) * 0.5 + 0.5) * (bands.length - 1);
    const i = Math.floor(f);
    let col = lerp3(bands[i], bands[Math.min(bands.length - 1, i + 1)], f - i);
    const spot = Math.hypot((Math.atan2(sx, cx) - 1.2) * 1.6, (lat + 0.35) * 5);
    col = lerp3(col, [200, 70, 60], (1 - smooth(0.25, 0.7, spot)) * 0.8);
    return col;
  });
}

// Anelli: fasce chiare e trasparenti di larghezza diversa.
function ringTexture(THREE, r) {
  const [c, ctx] = canvas(512, 4);
  for (let x = 0; x < 512; x++) {
    const a = (0.25 + r() * 0.5) * smooth(0, 30, x) * smooth(512, 470, x) * (Math.sin(x * 0.11) * 0.25 + 0.75);
    const v = 200 + Math.round(r() * 50);
    ctx.fillStyle = `rgba(${v},${v - 20},${v - 50},${x > 300 && x < 318 ? 0.04 : a})`;
    ctx.fillRect(x, 0, 1, 4);
  }
  return tex(THREE, c, false);
}

// Luna: grigia, coi crateri.
function moonTexture(THREE, r) {
  const t = planetTexture(THREE, 256, 128, (cx, sx, lat) => {
    const n = fbm(cx * 3 + 5, sx * 3 + lat * 3, 4);
    const v = 120 + n * 90;
    return [v, v, v + 6];
  });
  const ctx = t.image.getContext('2d');
  for (let i = 0; i < 45; i++) {
    const x = r() * 256;
    const y = 15 + r() * 98;
    const rad = 2 + r() ** 2 * 12;
    const g = ctx.createRadialGradient(x, y, rad * 0.3, x, y, rad);
    g.addColorStop(0, 'rgba(60,60,70,0.5)');
    g.addColorStop(0.8, 'rgba(90,90,100,0.35)');
    g.addColorStop(1, 'rgba(230,230,240,0.35)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, rad, 0, Math.PI * 2);
    ctx.fill();
  }
  t.needsUpdate = true;
  return t;
}

// Pianetino viola con le venature chiare.
function purpleTexture(THREE) {
  return planetTexture(THREE, 256, 128, (cx, sx, lat) => {
    const n = fbm(cx * 2.5 + 70, sx * 2.5 + lat * 3, 4);
    return lerp3([90, 40, 160], [220, 150, 255], smooth(0.45, 0.75, n));
  });
}
