// Il mondo 3D di Ayo Kart (three.js) per il Circuito di Ayolandia: cielo, sole, mare, colline, la pista con
// cordoli e muretti, il trampolino sul lago, il paese bianco, palme, alberi, tribuna, faro, mongolfiere, cubi
// degli oggetti, monete e pannelli turbo. Il mondo di Ayolandia Beach (BeachWorld in beachWorld.js) parte
// da questo e cambia terreno, acqua, bordi della pista e paesaggio. Il mondo di Ayoplanet (SpaceWorld in
// spaceWorld.js) ne tiene cubi, monete, pannelli turbo e luci, e mette lo spazio al posto del resto. Quello di
// Ayolandia SkyFly (SkyWorld in skyWorld.js) costruisce tutto questo mondo come isola vista dall'alto e ci
// mette sopra la corrente d'aria in cui si vola. Da questo partono anche la miniera (MineWorld in mineWorld.js) e la
// montagna (SnowWorld in snowWorld.js), il deserto (DesertWorld in desertWorld.js) e la giungla (JungleWorld in
// jungleWorld.js), che cambiano il terreno coi metodi da terrainArea a naturalHeight.
//
// Diversamente da Ayo Volley, three.js disegna su una sua tela messa SOTTO quella di Phaser (che per questo
// ha lo sfondo trasparente, `transparent` in PHASER_CONFIG): così il 3D è alla risoluzione vera dello
// schermo, con l'antialiasing, e Phaser ci disegna sopra solo i comandi e le scritte.
// La risoluzione si abbassa da sola se il telefono non ce la fa (adaptResolution).
//
// Misure in metri; Y è l'altezza. La pista è in track.js.
import { getThree } from '../ayoVolley/three.js';
import {
  asphaltTexture, bannerTexture, boostTexture, checkerTexture, cloudTexture, crowdTexture, curbTexture, grassTexture,
  hazardTexture, houseTexture, itemBoxTexture, rng, stripesTexture, wallTexture, waterNormalTexture,
} from './textures.js';
import { Particles } from './particles.js';

const SUN_DIR = [0.42, 0.74, 0.52];
const SKY = { zenith: '#2f86e8', horizon: '#bfe6ff', haze: '#e9f6ff', ground: '#7aa860' };
const FOG = { near: 140, far: 1150 };
const TERRAIN = { size: 1000, segments: 200, cx: 0, cz: -80 };
const MAX_PIXEL_RATIO = 2;

export const smooth = (a, b, x) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
export const mix = (a, b, t) => a + (b - a) * t;

// rumore "a valori" e la sua somma a più scale (fbm), per le colline
function hash(x, y) {
  let h = Math.imul(x, 374761393) + Math.imul(y, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}
function vnoise(x, y) {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const a = hash(xi, yi);
  const b = hash(xi + 1, yi);
  const c = hash(xi, yi + 1);
  const d = hash(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
export function fbm(x, y, octaves = 4) {
  let v = 0;
  let amp = 0.5;
  let f = 1;
  for (let i = 0; i < octaves; i++) {
    v += vnoise(x * f, y * f) * amp;
    f *= 2.03;
    amp *= 0.5;
  }
  return v / (1 - 0.5 ** octaves);
}

// Altezza "naturale" del terreno, prima di spianarlo attorno alla pista: colline verso l'interno (z
// negativa), spiaggia e mare verso sud (z positiva).
function naturalHeight(x, z) {
  const hills = fbm(x * 0.0065 + 3.1, z * 0.0065 - 1.7, 4);
  const inland = smooth(40, -260, z);
  let h = 1.4 + hills * (5 + 30 * inland) + Math.max(0, -z - 320) * 0.3;
  h += Math.max(0, Math.abs(x) - 300) * 0.22 * (0.5 + hills);
  const coast = 76 + 9 * Math.sin(x * 0.012) + 6 * Math.sin(x * 0.029 + 1.3);
  h = mix(h, 0.7, smooth(coast - 52, coast - 24, z));
  h = mix(h, -7, smooth(coast - 12, coast + 30, z));
  return h;
}

// Un solo renderer per Ayo Kart e Ayo Battle (i contesti WebGL sono pochi, su iPhone soprattutto).
let sharedRenderer = null;
export function getRenderer(THREE) {
  if (!sharedRenderer) {
    const r = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 1.08;
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFSoftShadowMap;
    const c = r.domElement;
    Object.assign(c.style, {
      position: 'absolute', left: '0', top: '0', zIndex: '0', pointerEvents: 'none', imageRendering: 'auto', display: 'block',
    });
    sharedRenderer = r;
  }
  return sharedRenderer;
}

export class KartWorld {
  constructor(phaserScene, track) {
    const THREE = getThree();
    this.THREE = THREE;
    this.phaser = phaserScene;
    this.track = track;
    this.time = 0;
    this.disposables = [];
    this.renderer = getRenderer(THREE);
    this.attachCanvas();
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(70, 1, 0.1, 3000);
    this.sunDir = new THREE.Vector3(...SUN_DIR).normalize();
    this.colors = this.skyColors();
    this.scene.fog = new THREE.Fog(this.colors.horizon, FOG.near, FOG.far);
    this.r = rng(1234);
    this.buildSky();
    this.buildLights();
    this.buildEnvironment();
    this.buildTerrain();
    this.buildWater();
    this.buildRoad();
    this.buildStart();
    this.buildFeatures();
    this.buildScenery();
    this.particles = new Particles(this.scene, this);
    this.pixelRatio = Math.min(MAX_PIXEL_RATIO, window.devicePixelRatio || 1);
    this.frames = [];
    this.resize(phaserScene.scale.width, phaserScene.scale.height);
  }

  // Colori del cielo, della foschia e del "suolo" dei riflessi (BeachWorld ha i suoi).
  skyColors() {
    return SKY;
  }

  // Altezza delle onde in (x, z) adesso (solo sull'acqua di BeachWorld; qui il mare è piatto).
  waveAt() {
    return 0;
  }

  // ------------------------------------------------------------------ tela e dimensioni

  attachCanvas() {
    const parent = this.phaser.game.canvas.parentElement;
    const canvas = this.renderer.domElement;
    // Phaser sopra al 3D
    Object.assign(this.phaser.game.canvas.style, { position: 'relative', zIndex: '1' });
    if (canvas.parentElement !== parent) parent.insertBefore(canvas, parent.firstChild);
    canvas.style.visibility = 'visible';
  }

  resize(w, h) {
    this.W = w;
    this.H = h;
    this.renderer.setPixelRatio(this.pixelRatio);
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  // Se il telefono fa meno di ~45 fotogrammi al secondo si abbassa la risoluzione (fino a 1 pixel per
  // punto); se va molto bene la si rialza.
  adaptResolution() {
    // tempo vero tra un fotogramma e l'altro (il delta di Phaser è smussato)
    const now = performance.now();
    const dtMs = this.lastFrame ? Math.min(100, now - this.lastFrame) : 16;
    this.lastFrame = now;
    this.frames.push(dtMs);
    if (this.frames.length < 90) return;
    const avg = this.frames.reduce((a, b) => a + b, 0) / this.frames.length;
    this.frames.length = 0;
    const max = Math.min(MAX_PIXEL_RATIO, window.devicePixelRatio || 1);
    let pr = this.pixelRatio;
    if (avg > 22 && pr > 1) pr = Math.max(1, pr - 0.25);
    else if (avg < 15 && pr < max) pr = Math.min(max, pr + 0.25);
    if (pr !== this.pixelRatio) {
      this.pixelRatio = pr;
      this.resize(this.W, this.H);
    }
    // ancora lento alla risoluzione minima: niente ombre vere
    if (avg > 26 && pr <= 1 && this.renderer.shadowMap.enabled) {
      this.renderer.shadowMap.enabled = false;
      this.sun.castShadow = false;
      this.scene.traverse((o) => {
        if (o.material) for (const m of [].concat(o.material)) m.needsUpdate = true;
      });
    }
  }

  // ------------------------------------------------------------------ cielo, luci e riflessi

  skyMaterial() {
    const THREE = this.THREE;
    return new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        zenith: { value: new THREE.Color(this.colors.zenith) },
        horizon: { value: new THREE.Color(this.colors.horizon) },
        haze: { value: new THREE.Color(this.colors.haze) },
        sun: { value: this.sunDir.clone() },
      },
      vertexShader: `varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          gl_Position = p.xyww;
        }`,
      fragmentShader: `uniform vec3 zenith; uniform vec3 horizon; uniform vec3 haze; uniform vec3 sun;
        varying vec3 vDir;
        void main() {
          vec3 d = normalize(vDir);
          float h = d.y;
          vec3 col = mix(horizon, zenith, pow(clamp(h, 0.0, 1.0), 0.6));
          col = mix(col, haze, smoothstep(0.08, -0.04, h));
          float s = max(dot(d, normalize(sun)), 0.0);
          col += vec3(1.0, 0.92, 0.75) * (pow(s, 1200.0) * 6.0 + pow(s, 64.0) * 0.35 + pow(s, 8.0) * 0.12);
          gl_FragColor = vec4(col, 1.0);
        }`,
    });
  }

  buildSky() {
    const THREE = this.THREE;
    const sky = new THREE.Mesh(new THREE.SphereGeometry(2000, 32, 16), this.skyMaterial());
    sky.renderOrder = -10;
    sky.frustumCulled = false;
    this.sky = sky;
    this.scene.add(sky);
    // nuvole
    const textures = [1, 2, 3].map((s) => cloudTexture(s * 17));
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2 + this.r() * 0.3;
      const d = 700 + this.r() * 700;
      const m = new THREE.SpriteMaterial({ map: textures[i % 3], fog: false, depthWrite: false, transparent: true, opacity: 0.95 });
      const s = new THREE.Sprite(m);
      s.position.set(Math.cos(a) * d, 110 + this.r() * 170, -80 + Math.sin(a) * d);
      const w = 160 + this.r() * 220;
      s.scale.set(w, w * 0.45, 1);
      this.scene.add(s);
    }
  }

  buildLights() {
    const THREE = this.THREE;
    this.hemi = new THREE.HemisphereLight('#cfe8ff', '#8a7a55', 0.85);
    this.scene.add(this.hemi);
    const sun = new THREE.DirectionalLight('#fff1d8', 2.7);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    const s = sun.shadow.camera;
    s.left = -42;
    s.right = 42;
    s.top = 42;
    s.bottom = -42;
    s.near = 1;
    s.far = 320;
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.04;
    this.sun = sun;
    this.scene.add(sun, sun.target);
  }

  // Riflessi del cielo sui materiali lucidi (carrozzerie, monete, mare).
  buildEnvironment() {
    const THREE = this.THREE;
    const envScene = new THREE.Scene();
    const sky = new THREE.Mesh(new THREE.SphereGeometry(50, 32, 16), this.skyMaterial());
    envScene.add(sky);
    // un "suolo" verde e sabbia sotto, per i riflessi dal basso
    const ground = new THREE.Mesh(new THREE.CircleGeometry(48, 24), new THREE.MeshBasicMaterial({ color: this.colors.ground }));
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -4;
    envScene.add(ground);
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envTarget = pmrem.fromScene(envScene, 0.02);
    this.scene.environment = this.envTarget.texture;
    pmrem.dispose();
    sky.geometry.dispose();
    sky.material.dispose();
    ground.geometry.dispose();
    ground.material.dispose();
  }

  // ------------------------------------------------------------------ terreno e mare

  buildTerrain() {
    const THREE = this.THREE;
    const track = this.track;
    const { size, segments, cx, cz } = this.terrainArea();
    const n = segments + 1;
    const step = size / segments;
    const x0 = cx - size / 2;
    const z0 = cz - size / 2;
    // distanza dalla pista (e dal vuoto del trampolino, dove c'è il lago) per ogni vertice
    const dTrack = new Float32Array(n * n).fill(1e9);
    const yTrack = new Float32Array(n * n);
    const dLake = new Float32Array(n * n).fill(1e9);
    const reach = track.wallAt + 26;
    for (const s of track.samples) {
      const hole = this.isVoid(s);
      const R = hole ? this.voidReach()[1] : reach;
      const r = Math.ceil(R / step);
      const gx = Math.round((s.pos.x - x0) / step);
      const gz = Math.round((s.pos.z - z0) / step);
      for (let j = Math.max(0, gz - r); j <= Math.min(segments, gz + r); j++) {
        for (let i = Math.max(0, gx - r); i <= Math.min(segments, gx + r); i++) {
          const k = j * n + i;
          const d = Math.hypot(x0 + i * step - s.pos.x, z0 + j * step - s.pos.z);
          if (hole) {
            if (d < dLake[k]) dLake[k] = d;
          } else if (d < dTrack[k]) {
            dTrack[k] = d;
            yTrack[k] = s.ground ?? s.pos.y;
          }
        }
      }
    }
    const heights = new Float32Array(n * n);
    for (let j = 0; j < n; j++) {
      for (let i = 0; i < n; i++) {
        const k = j * n + i;
        const x = x0 + i * step;
        const z = z0 + j * step;
        let h = this.naturalHeight(x, z);
        // il lago sotto il volo col deltaplano (o il burrone sotto i ponti, o il crepaccio)
        h = mix(h, this.voidHeight(), 1 - smooth(...this.voidReach(), dLake[k]));
        // attorno alla pista il terreno è spianato all'altezza della strada (un po' sotto)
        if (dTrack[k] < 1e8) h = mix(yTrack[k] - 0.4, h, smooth(track.wallAt + 1.5, track.wallAt + 24, dTrack[k]));
        h = this.carve(x, z, h, dTrack[k]);
        heights[k] = h;
      }
    }
    this.heights = heights;
    this.terrainGrid = { n, step, x0, z0 };
    const pos = new Float32Array(n * n * 3);
    const uv = new Float32Array(n * n * 2);
    for (let j = 0; j < n; j++) {
      for (let i = 0; i < n; i++) {
        const k = j * n + i;
        pos[k * 3] = x0 + i * step;
        pos[k * 3 + 1] = heights[k];
        pos[k * 3 + 2] = z0 + j * step;
        uv[k * 2] = (x0 + i * step) / 9;
        uv[k * 2 + 1] = (z0 + j * step) / 9;
      }
    }
    const index = [];
    for (let j = 0; j < segments; j++) {
      for (let i = 0; i < segments; i++) {
        const a = j * n + i;
        const b = a + 1;
        const c = a + n;
        const d = c + 1;
        index.push(a, c, b, b, c, d);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setIndex(index);
    g.computeVertexNormals();
    // colori: sabbia vicino all'acqua, prato, roccia sui pendii ripidi, fondale sotto l'acqua
    const normals = g.attributes.normal.array;
    const col = new Float32Array(n * n * 3);
    const c = new THREE.Color();
    const sand = new THREE.Color('#ecd9a2');
    const wetSand = new THREE.Color('#c8b07a');
    const deep = new THREE.Color('#1d6f8c');
    const grassA = new THREE.Color('#62c24a');
    const grassB = new THREE.Color('#3e9c3a');
    const grassHigh = new THREE.Color('#8dbb5a');
    const rock = new THREE.Color('#8e877c');
    for (let k = 0; k < n * n; k++) {
      const h = heights[k];
      const x = pos[k * 3];
      const z = pos[k * 3 + 2];
      const ny = normals[k * 3 + 1];
      if (this.terrainColor(c, { x, z, h, ny, d: dTrack[k] })) {
        // colore deciso dal mondo (neve, roccia della miniera)
      } else if (h < 0) {
        c.copy(wetSand).lerp(deep, smooth(-0.3, -5, h));
      } else if (h < 1.7 && dTrack[k] > track.wallAt + 2) {
        c.copy(sand).lerp(wetSand, smooth(0.6, 0, h));
      } else {
        c.copy(grassA).lerp(grassB, fbm(x * 0.03, z * 0.03, 3));
        c.lerp(grassHigh, smooth(18, 45, h) * 0.7);
        c.lerp(sand, smooth(2.6, 1.7, h) * (dTrack[k] > track.wallAt + 2 ? 1 : 0));
        c.lerp(rock, smooth(0.86, 0.66, ny));
      }
      col[k * 3] = c.r;
      col[k * 3 + 1] = c.g;
      col[k * 3 + 2] = c.b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, map: grassTexture(), roughness: 0.95, metalness: 0 });
    const mesh = new THREE.Mesh(g, mat);
    mesh.receiveShadow = true;
    this.scene.add(mesh);
    this.terrain = mesh;
  }

  // Quello che cambia da un mondo all'altro senza rifare buildTerrain: zona coperta dal terreno, dove sotto
  // la pista non c'è terreno (salto, ponti), quanto è profondo e largo quel vuoto, colore di un vertice
  // (true se lo ha deciso; `d` = distanza dalla pista).
  terrainArea() {
    return TERRAIN;
  }

  isVoid(s) {
    return s.gap;
  }

  voidHeight() {
    return -6.5;
  }

  voidReach() {
    return [16, 52];
  }

  terrainColor() {
    return false;
  }

  // Ultimo ritocco all'altezza del terreno, dopo che è stato spianato attorno alla pista (il letto del fiume nella
  // giungla); `d` = distanza dalla pista.
  carve(x, z, h) {
    return h;
  }

  // Altezza naturale del terreno (SkyWorld la abbassa nel mare lontano dal centro: un'isola).
  naturalHeight(x, z) {
    return naturalHeight(x, z);
  }

  // Altezza del terreno in (x, z) (bilineare sulla griglia).
  groundHeight(x, z) {
    const { n, step, x0, z0 } = this.terrainGrid;
    const fx = Math.max(0, Math.min(n - 1.001, (x - x0) / step));
    const fz = Math.max(0, Math.min(n - 1.001, (z - z0) / step));
    const i = Math.floor(fx);
    const j = Math.floor(fz);
    const u = fx - i;
    const v = fz - j;
    const H = this.heights;
    const a = H[j * n + i];
    const b = H[j * n + i + 1];
    const c = H[(j + 1) * n + i];
    const d = H[(j + 1) * n + i + 1];
    return mix(mix(a, b, u), mix(c, d, u), v);
  }

  buildWater() {
    const THREE = this.THREE;
    this.waterNormal = waterNormalTexture();
    this.waterNormal.repeat.set(220, 220);
    const mat = new THREE.MeshStandardMaterial({
      color: '#1aa6cf',
      roughness: 0.05,
      metalness: 0.05,
      transparent: true,
      opacity: 0.84,
      normalMap: this.waterNormal,
      normalScale: new THREE.Vector2(0.45, 0.45),
      envMapIntensity: 1.2,
    });
    const water = new THREE.Mesh(new THREE.PlaneGeometry(4200, 4200), mat);
    water.rotation.x = -Math.PI / 2;
    water.position.set(0, 0, -80);
    water.receiveShadow = true;
    this.water = water;
    this.scene.add(water);
    // schiuma lungo la riva: un anello più chiaro appena sopra l'acqua dove il fondo è basso
    this.waterLevel = 0;
  }

  // ------------------------------------------------------------------ strada, cordoli, erba, muretti

  // Nastro lungo la pista: per ogni campione (saltando quelli di `skip`) due punti, a(s) e b(s), e la coordinata
  // v che scorre lungo la pista (vScale metri per ripetizione dell'immagine).
  ribbon(a, b, { vScale = 10, colors = null, skip = (s) => s.gap || s.step, uv: uvOf = (v) => [0, v, 1, v] } = {}) {
    const THREE = this.THREE;
    const track = this.track;
    const pos = [];
    const uv = [];
    const col = [];
    const index = [];
    let v = 0;
    let prev = -1;
    for (let k = 0; k <= track.n; k++) {
      const s = track.sample(k);
      if (skip(s)) {
        prev = -1;
        v += track.spacing / vScale;
        continue;
      }
      const pa = a(s);
      const pb = b(s);
      const vi = pos.length / 3;
      pos.push(pa.x, pa.y, pa.z, pb.x, pb.y, pb.z);
      uv.push(...uvOf(v));
      if (colors) {
        const c = colors(s);
        col.push(c.r, c.g, c.b, c.r, c.g, c.b);
      }
      // (con a a sinistra e b a destra la faccia guarda in su)
      if (prev >= 0) index.push(prev, prev + 1, vi, prev + 1, vi + 1, vi);
      prev = vi;
      v += track.spacing / vScale;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    if (colors) g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(index);
    g.computeVertexNormals();
    return g;
  }

  // punto della pista: campione s, spostato di lato e in alto
  at(s, lateral, up = 0) {
    return new this.THREE.Vector3(s.pos.x + s.right.x * lateral, s.pos.y + up, s.pos.z + s.right.z * lateral);
  }

  buildRoad() {
    const THREE = this.THREE;
    const T = this.track;
    const hw = T.halfWidth;
    const edge = hw + T.curb;
    const wall = T.wallAt;
    // asfalto
    const asphalt = asphaltTexture();
    asphalt.repeat.set(1, 1);
    const road = new THREE.Mesh(
      this.ribbon((s) => this.at(s, -hw, 0), (s) => this.at(s, hw, 0), { vScale: 14 }),
      new THREE.MeshStandardMaterial({ map: asphalt, roughness: 0.82, metalness: 0 }),
    );
    // cordoli (leggermente rialzati verso l'esterno)
    const curbMat = new THREE.MeshStandardMaterial({ map: curbTexture(), roughness: 0.6 });
    const curbL = new THREE.Mesh(this.ribbon((s) => this.at(s, -edge, 0.06), (s) => this.at(s, -hw, 0.01), { vScale: 3.2 }), curbMat);
    const curbR = new THREE.Mesh(this.ribbon((s) => this.at(s, hw, 0.01), (s) => this.at(s, edge, 0.06), { vScale: 3.2 }), curbMat);
    // erba o sabbia fino al muretto
    const shoulderColor = (s, lateral) => {
      const p = this.at(s, lateral);
      const beach = naturalHeight(p.x, p.z) < 2.2;
      return new THREE.Color(beach ? '#e6d29c' : '#5cb846');
    };
    const shoulderMat = new THREE.MeshStandardMaterial({ map: grassTexture(), vertexColors: true, roughness: 0.95 });
    const shL = new THREE.Mesh(this.ribbon((s) => this.at(s, -wall, -0.02), (s) => this.at(s, -edge, 0.05), { vScale: 9, colors: (s) => shoulderColor(s, -wall) }), shoulderMat);
    const shR = new THREE.Mesh(this.ribbon((s) => this.at(s, edge, 0.05), (s) => this.at(s, wall, -0.02), { vScale: 9, colors: (s) => shoulderColor(s, wall) }), shoulderMat);
    // muretto: faccia interna, sopra e faccia esterna
    const H = this.track.def.wall;
    const wallMat = new THREE.MeshStandardMaterial({ map: wallTexture(), roughness: 0.55 });
    const topMat = new THREE.MeshStandardMaterial({ color: '#e9e9ef', roughness: 0.6 });
    const outerMat = new THREE.MeshStandardMaterial({ color: '#b9bcc8', roughness: 0.8 });
    const T2 = 0.55; // spessore
    const walls = [];
    for (const side of [-1, 1]) {
      const inA = (s) => this.at(s, side * wall, -0.3);
      const inB = (s) => this.at(s, side * wall, H);
      const outA = (s) => this.at(s, side * (wall + T2), H);
      const outB = (s) => this.at(s, side * (wall + T2), -2.5);
      // le scritte si leggono dalla pista da tutte e due le parti
      const uv = side < 0 ? (v) => [v, 1, v, 0] : (v) => [-v, 0, -v, 1];
      walls.push(new THREE.Mesh(this.ribbon(side < 0 ? inB : inA, side < 0 ? inA : inB, { vScale: 16, uv }), wallMat));
      walls.push(new THREE.Mesh(this.ribbon(side < 0 ? outA : inB, side < 0 ? inB : outA, { vScale: 16 }), topMat));
      walls.push(new THREE.Mesh(this.ribbon(side < 0 ? outB : outA, side < 0 ? outA : outB, { vScale: 16 }), outerMat));
    }
    for (const m of [road, curbL, curbR, shL, shR, ...walls]) {
      m.receiveShadow = true;
      this.scene.add(m);
    }
    for (const m of walls) m.castShadow = true;
    this.buildRampEdge();
  }

  // Bordo del trampolino sopra il vuoto: un fronte di cemento sotto la fine della strada.
  buildRampEdge() {
    const THREE = this.THREE;
    const T = this.track;
    const s = T.sample(T.rampEnd);
    const w = T.wallAt * 2 + 1.1;
    const g = new THREE.BoxGeometry(w, 8, 1.2);
    const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: hazardTexture(), roughness: 0.7 }));
    m.material.map.repeat.set(w / 2, 4);
    m.position.copy(this.at(s, 0, -4.02)).addScaledVector(s.tangent, -0.6);
    m.rotation.y = s.heading;
    m.castShadow = true;
    m.receiveShadow = true;
    this.scene.add(m);
    // e l'inizio dell'atterraggio
    const e = T.sample(T.gapEnd + 1);
    const m2 = new THREE.Mesh(g, m.material);
    m2.position.copy(this.at(e, 0, -4.02)).addScaledVector(e.tangent, 0.6);
    m2.rotation.y = e.heading;
    m2.receiveShadow = true;
    this.scene.add(m2);
  }

  // ------------------------------------------------------------------ traguardo, griglia e portale

  buildStart() {
    const THREE = this.THREE;
    const T = this.track;
    const s = T.sample(0);
    const hw = T.halfWidth;
    // linea a scacchi
    const checker = checkerTexture(8);
    checker.repeat.set(hw, 1);
    const line = new THREE.Mesh(new THREE.PlaneGeometry(hw * 2, 2), new THREE.MeshStandardMaterial({ map: checker, roughness: 0.7 }));
    line.rotation.order = 'YXZ';
    line.rotation.set(-Math.PI / 2, s.heading, 0);
    line.position.copy(this.at(s, 0, 0.03));
    line.receiveShadow = true;
    this.scene.add(line);
    // caselle della griglia di partenza
    const slotMat = new THREE.MeshBasicMaterial({ color: '#f4f4f0' });
    const slotGeo = new THREE.PlaneGeometry(2.6, 0.25);
    for (let k = 0; k < 12; k++) {
      const p = gridSlot(T, k);
      const ss = T.sample(Math.round(p.idx));
      const m = new THREE.Mesh(slotGeo, slotMat);
      m.rotation.order = 'YXZ';
      m.rotation.set(-Math.PI / 2, ss.heading, 0);
      m.position.copy(T.pointAt(p.idx + 1.4, p.lateral, 0.025));
      this.scene.add(m);
    }
    // portale con lo striscione e le luci del via
    const pillarMat = new THREE.MeshStandardMaterial({ color: '#2b2f3d', roughness: 0.4, metalness: 0.6 });
    const gate = new THREE.Group();
    const span = T.wallAt + 0.3;
    for (const side of [-1, 1]) {
      const p = new THREE.Mesh(new THREE.BoxGeometry(0.7, 8.2, 0.7), pillarMat);
      p.position.set(side * span, 4.1, 0);
      p.castShadow = true;
      gate.add(p);
    }
    const beam = new THREE.Mesh(new THREE.BoxGeometry(span * 2 + 0.7, 2.0, 0.6), [
      pillarMat, pillarMat, pillarMat, pillarMat,
      new THREE.MeshStandardMaterial({ map: this.startBanner(), roughness: 0.5 }),
      new THREE.MeshStandardMaterial({ map: this.startBanner(), roughness: 0.5 }),
    ]);
    beam.position.y = 7.6;
    beam.castShadow = true;
    gate.add(beam);
    // tre luci: rosse durante il conto alla rovescia, verdi al via
    this.startLights = [];
    for (let i = 0; i < 3; i++) {
      const m = new THREE.Mesh(new THREE.SphereGeometry(0.32, 16, 12), new THREE.MeshStandardMaterial({ color: '#331114', emissive: '#000000', roughness: 0.3 }));
      m.position.set((i - 1) * 1.0, 6.35, -0.35);
      gate.add(m);
      this.startLights.push(m);
    }
    gate.position.copy(this.at(s, 0, 0));
    gate.rotation.y = s.heading;
    this.scene.add(gate);
  }

  // Striscione del via (ogni mondo può avere il suo).
  startBanner() {
    return bannerTexture();
  }

  // n luci accese, di colore 'red' o 'green' (0 = spente)
  setStartLights(n, color = 'red') {
    this.startLights.forEach((m, i) => {
      const on = i < n;
      m.material.color.set(on ? (color === 'green' ? '#2bff5a' : '#ff2a2a') : '#331114');
      m.material.emissive.set(on ? (color === 'green' ? '#18ff48' : '#ff1a1a') : '#000000');
      m.material.emissiveIntensity = on ? 2.2 : 0;
    });
  }

  // ------------------------------------------------------------------ cubi, monete, turbo, trampolini

  buildFeatures() {
    const THREE = this.THREE;
    const T = this.track;
    // cubi degli oggetti
    const boxGeo = new THREE.BoxGeometry(1.25, 1.25, 1.25);
    const boxTex = itemBoxTexture();
    this.boxMat = new THREE.MeshStandardMaterial({
      map: boxTex, emissiveMap: boxTex, emissive: '#ffffff', emissiveIntensity: 0.45, transparent: true, opacity: 0.88, roughness: 0.15, metalness: 0.1,
    });
    this.itemBoxes = [];
    const F = T.def.features;
    for (const row of F.itemRows) {
      const idx = T.indexAt(row.seg, row.at);
      // sulle rotaie un cubo per ogni rotaia (non quella d'oro)
      const spots = T.rails
        ? T.rails.filter((R) => !R.gold && T.railOn(R.id, idx)).map((R) => ({ rail: R.id, lateral: T.railLat(R.id, idx), up: T.railUp(R.id, idx) }))
        : [-4.8, -1.6, 1.6, 4.8].map((lateral) => ({ lateral, up: 0 }));
      for (const { lateral, up, rail } of spots) {
        const m = new THREE.Mesh(boxGeo, this.boxMat);
        const p = T.pointAt(idx, lateral, up + 1.15);
        m.position.copy(p);
        m.castShadow = true;
        this.scene.add(m);
        this.itemBoxes.push({ mesh: m, pos: p.clone(), idx, lateral, rail, respawn: 0, spin: this.r() * 6 });
      }
    }
    // monete (tutte in un InstancedMesh)
    const coinSpots = [];
    for (const c of F.coins) {
      const idx = T.indexAt(c.seg, c.at);
      for (let k = 0; k < c.count; k++) {
        const i = idx + (k * 3) / T.spacing;
        coinSpots.push(c.rail == null ? { idx: i, lateral: c.lateral, up: 0 } : { idx: i, lateral: T.railLat(c.rail, i), up: T.railUp(c.rail, i), rail: c.rail });
      }
    }
    const coinGeo = new THREE.CylinderGeometry(0.48, 0.48, 0.12, 24);
    coinGeo.rotateX(Math.PI / 2);
    const coinMat = new THREE.MeshStandardMaterial({ color: '#ffc928', metalness: 1, roughness: 0.22, emissive: '#7a4a00', emissiveIntensity: 0.35 });
    this.coinMesh = new THREE.InstancedMesh(coinGeo, coinMat, coinSpots.length);
    this.coinMesh.castShadow = true;
    this.coins = coinSpots.map((c, i) => ({ ...c, i, pos: T.pointAt(c.idx, c.lateral, c.up + 0.9), taken: 0 }));
    this.scene.add(this.coinMesh);
    // pannelli turbo
    const boostTex = boostTexture();
    boostTex.repeat.set(1, 2);
    this.boostTex = boostTex;
    const padMat = new THREE.MeshBasicMaterial({ map: boostTex, transparent: true, opacity: 0.95, toneMapped: false });
    this.boostPads = F.boostPads.map((b) => {
      const idx = T.indexAt(b.seg, b.at);
      const s = T.sample(Math.round(idx));
      const lateral = b.rail == null ? b.lateral : T.railLat(b.rail, idx);
      const up = b.rail == null ? 0 : T.railUp(b.rail, idx);
      const m = new THREE.Mesh(new THREE.PlaneGeometry(b.rail == null ? 3.4 : 2.3, 5.2), padMat);
      m.rotation.order = 'YXZ';
      m.rotation.set(-Math.PI / 2 + Math.atan(s.slope), s.heading + Math.PI, 0);
      // sull'acqua il pannello galleggia appena sopra le onde (e si disegna dopo l'acqua)
      m.position.copy(T.pointAt(idx, lateral, up + (T.def.water ? 0.12 : 0.05)));
      m.renderOrder = 1;
      this.scene.add(m);
      return { idx, lateral, rail: b.rail, half: 1.9, len: 2.8, mesh: m };
    });
    // trampolini piccoli (cunei a strisce gialle e nere)
    const shape = new THREE.Shape();
    shape.moveTo(0, 0);
    shape.lineTo(3.4, 0);
    shape.lineTo(3.4, 0.75);
    shape.lineTo(0, 0);
    const wedge = new THREE.ExtrudeGeometry(shape, { depth: 4.2, bevelEnabled: false });
    wedge.translate(-1.7, 0, -2.1);
    wedge.rotateY(-Math.PI / 2);
    const haz = hazardTexture();
    haz.repeat.set(0.5, 0.5);
    const wedgeMat = new THREE.MeshStandardMaterial({ map: haz, roughness: 0.6 });
    this.kickers = (F.kickers ?? []).map((k) => {
      const idx = T.indexAt(k.seg, k.at);
      const s = T.sample(Math.round(idx));
      const m = new THREE.Mesh(wedge, wedgeMat);
      m.position.copy(T.pointAt(idx, k.lateral, 0.0));
      m.rotation.y = s.heading;
      m.castShadow = true;
      m.receiveShadow = true;
      this.scene.add(m);
      return { idx, lateral: k.lateral, half: 2.1, len: 1.7 };
    });
  }

  // ------------------------------------------------------------------ paesaggio

  // Posto libero per un oggetto del paesaggio: lontano dalla pista e non nell'acqua.
  free(x, z, clear = 4, minH = 0.4) {
    const near = this.track.nearest(x, z, this.track.wallAt + clear + 2);
    if (near && near.dist < this.track.wallAt + clear) return false;
    return this.groundHeight(x, z) > minH;
  }

  buildScenery() {
    this.buildPalms();
    this.buildTrees();
    this.buildRocks();
    this.buildTown();
    this.buildGrandstand();
    this.buildBeach();
    this.buildLighthouse();
    this.buildMountains();
    this.buildBalloons();
  }

  // Unisce più forme in una sola (meno disegni per fotogramma), con i colori dei vertici.
  merge(parts) {
    const THREE = this.THREE;
    const geos = parts.map(({ geo, color, matrix }) => {
      let g = geo.index ? geo.toNonIndexed() : geo.clone();
      for (const key of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(key)) g.deleteAttribute(key);
      if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
      if (matrix) g.applyMatrix4(matrix);
      const c = new THREE.Color(color ?? '#ffffff');
      const count = g.attributes.position.count;
      const arr = new Float32Array(count * 3);
      for (let i = 0; i < count; i++) {
        arr[i * 3] = c.r;
        arr[i * 3 + 1] = c.g;
        arr[i * 3 + 2] = c.b;
      }
      g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
      return g;
    });
    return mergeAll(THREE, geos);
  }

  instance(geo, material, matrices, { colors = null, shadow = true } = {}) {
    const THREE = this.THREE;
    const m = new THREE.InstancedMesh(geo, material, matrices.length);
    matrices.forEach((mat, i) => m.setMatrixAt(i, mat));
    if (colors) colors.forEach((c, i) => m.setColorAt(i, c));
    m.castShadow = shadow;
    m.receiveShadow = true;
    this.scene.add(m);
    return m;
  }

  matrix(x, y, z, rotY = 0, scale = 1, sy = scale) {
    const THREE = this.THREE;
    return new THREE.Matrix4().compose(
      new THREE.Vector3(x, y, z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(0, rotY, 0)),
      new THREE.Vector3(scale, sy, scale),
    );
  }

  buildPalms() {
    const THREE = this.THREE;
    const r = this.r;
    // tronco ad anelli, un po' piegato
    const trunkParts = [];
    for (let i = 0; i < 7; i++) {
      const g = new THREE.CylinderGeometry(0.2 - i * 0.012, 0.26 - i * 0.012, 1.1, 8);
      const m = new THREE.Matrix4().makeTranslation(i * i * 0.025, 0.55 + i * 1.02, 0);
      trunkParts.push({ geo: g, color: i % 2 ? '#8a6038' : '#a07246', matrix: m });
    }
    const trunkGeo = this.merge(trunkParts);
    const top = new THREE.Vector3(36 * 0.025, 7.4, 0);
    // foglie: strisce piegate verso il basso, a raggiera
    const leafParts = [];
    for (let i = 0; i < 8; i++) {
      const g = new THREE.PlaneGeometry(1.1, 3.6, 1, 6);
      const p = g.attributes.position;
      for (let v = 0; v < p.count; v++) {
        const y = p.getY(v) + 1.8; // 0..3.6 lungo la foglia
        const x = p.getX(v);
        p.setXYZ(v, x * (1 - y / 4.2), -0.12 * y * y + 0.5 * y, y);
      }
      g.computeVertexNormals();
      const m = new THREE.Matrix4().makeRotationY((i / 8) * Math.PI * 2 + (i % 2) * 0.2).premultiply(new THREE.Matrix4().makeTranslation(top.x, top.y, top.z));
      leafParts.push({ geo: g, color: i % 2 ? '#3fae3a' : '#2f9434', matrix: m });
    }
    for (let i = 0; i < 3; i++) {
      leafParts.push({ geo: new THREE.SphereGeometry(0.2, 8, 6), color: '#6b4a22', matrix: new THREE.Matrix4().makeTranslation(top.x + Math.cos(i * 2.1) * 0.25, top.y - 0.25, Math.sin(i * 2.1) * 0.25) });
    }
    const leafGeo = this.merge(leafParts);
    const spots = this.palmSpots();
    const mats = spots.map(([x, z]) => this.matrix(x, this.groundHeight(x, z) - 0.2, z, r() * 6.28, 0.85 + r() * 0.45));
    this.instance(trunkGeo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }), mats);
    this.instance(leafGeo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, side: THREE.DoubleSide }), mats);
  }

  // Dove stanno le palme: una fila lungo la spiaggia e altre sparse in basso.
  palmSpots() {
    const r = this.r;
    const spots = [];
    for (let x = -190; x < 190; x += 7 + r() * 6) {
      const z = 60 + r() * 9;
      if (this.free(x, z, 1.2)) spots.push([x, z]);
    }
    for (let k = 0; k < 220 && spots.length < 110; k++) {
      const x = -260 + r() * 520;
      const z = -260 + r() * 330;
      const h = this.groundHeight(x, z);
      if (h < 9 && this.free(x, z, 3)) spots.push([x, z]);
    }
    return spots;
  }

  buildTrees() {
    const THREE = this.THREE;
    const r = this.r;
    const trunk = this.merge([{ geo: new THREE.CylinderGeometry(0.28, 0.4, 2.6, 7), color: '#7a5232', matrix: new THREE.Matrix4().makeTranslation(0, 1.3, 0) }]);
    const crown = this.merge([
      { geo: new THREE.IcosahedronGeometry(2.3, 1), color: '#ffffff', matrix: new THREE.Matrix4().makeTranslation(0, 4.2, 0) },
      { geo: new THREE.IcosahedronGeometry(1.7, 1), color: '#f2f2f2', matrix: new THREE.Matrix4().makeTranslation(1.2, 3.4, 0.6) },
      { geo: new THREE.IcosahedronGeometry(1.6, 1), color: '#e8e8e8', matrix: new THREE.Matrix4().makeTranslation(-1.1, 3.5, -0.5) },
      { geo: new THREE.IcosahedronGeometry(1.4, 1), color: '#ffffff', matrix: new THREE.Matrix4().makeTranslation(0.2, 5.6, -0.2) },
    ]);
    const spots = [];
    for (let k = 0; k < 900 && spots.length < 240; k++) {
      const x = -430 + r() * 860;
      const z = -560 + r() * 560;
      const h = this.groundHeight(x, z);
      if (h > 4 && this.free(x, z, 5, 3) && fbm(x * 0.01, z * 0.01, 2) > 0.42) spots.push([x, z]);
    }
    const mats = spots.map(([x, z]) => this.matrix(x, this.groundHeight(x, z) - 0.3, z, r() * 6.28, 0.8 + r() * 0.7));
    const greens = ['#4fae3e', '#3d9a3c', '#67c04a', '#2f8a3a', '#7cc552'];
    const colors = spots.map(() => new THREE.Color(greens[Math.floor(r() * greens.length)]));
    this.instance(trunk, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }), mats);
    this.instance(crown, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, flatShading: true }), mats, { colors });
  }

  buildRocks() {
    const THREE = this.THREE;
    const r = this.r;
    const geo = new THREE.DodecahedronGeometry(1, 0);
    const spots = [];
    for (let k = 0; k < 600 && spots.length < 70; k++) {
      const x = -260 + r() * 520;
      const z = -300 + r() * 400;
      const h = this.groundHeight(x, z);
      if (h > -1 && h < 20 && this.free(x, z, 2, -1.5) && (h < 2.5 || r() < 0.25)) spots.push([x, z, h]);
    }
    const mats = spots.map(([x, z, h]) => {
      const s = 0.8 + r() * 2.4;
      return new THREE.Matrix4().compose(
        new THREE.Vector3(x, h + s * 0.2, z),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(r() * 3, r() * 3, r() * 3)),
        new THREE.Vector3(s, s * (0.6 + r() * 0.4), s),
      );
    });
    const colors = spots.map(() => new THREE.Color().setHSL(0.08, 0.08, 0.45 + r() * 0.15));
    this.instance(geo, new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.9, flatShading: true }), mats, { colors });
  }

  // Il paese: case bianche coi tetti piatti, qualche cupola azzurra, lungo i segmenti del paese.
  buildTown() {
    const THREE = this.THREE;
    const T = this.track;
    const r = this.r;
    const [from, to] = T.def.town;
    const walls = [];
    const roofs = [];
    const placed = [];
    for (const s of T.samples) {
      if (s.seg < from || s.seg > to || s.i % 7) continue;
      for (const side of [-1, 1]) {
        if (r() < 0.25) continue;
        const w = 6 + r() * 6;
        const d = 6 + r() * 5;
        const h = 4 + Math.floor(r() * 3) * 3.2;
        const off = T.wallAt + 3 + w / 2 + r() * 6;
        const x = s.pos.x + s.right.x * off * side;
        const z = s.pos.z + s.right.z * off * side;
        const near = T.nearest(x, z, T.wallAt + 2 + Math.max(w, d) / 2 + 2);
        if (near && near.dist < T.wallAt + 1.5 + Math.max(w, d) * 0.6) continue;
        if (placed.some((p) => Math.hypot(p[0] - x, p[1] - z) < (p[2] + Math.max(w, d)) * 0.55)) continue;
        if (this.groundHeight(x, z) < 1) continue;
        placed.push([x, z, Math.max(w, d)]);
        const y = Math.min(this.groundHeight(x, z), s.pos.y) - 1;
        const box = new THREE.BoxGeometry(w, h + 1, d);
        scaleBoxUV(box, w, h + 1, d, 4);
        const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y + (h + 1) / 2, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, s.heading, 0)), new THREE.Vector3(1, 1, 1));
        box.applyMatrix4(m);
        walls.push(box);
        // parapetto del tetto
        roofs.push({ geo: new THREE.BoxGeometry(w + 0.3, 0.5, d + 0.3), color: '#e9e2d4', matrix: new THREE.Matrix4().makeTranslation(0, (h + 1) / 2 + 0.25, 0).premultiply(m) });
        if (r() < 0.3) {
          roofs.push({ geo: new THREE.SphereGeometry(Math.min(w, d) * 0.32, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), color: r() < 0.6 ? '#2f7fd0' : '#f4f1ea', matrix: new THREE.Matrix4().makeTranslation(0, (h + 1) / 2 + 0.4, 0).premultiply(m) });
        } else if (r() < 0.5) {
          roofs.push({ geo: new THREE.BoxGeometry(w * 0.35, 1.6, d * 0.35), color: '#f4efe6', matrix: new THREE.Matrix4().makeTranslation(w * 0.2, (h + 1) / 2 + 0.8, -d * 0.15).premultiply(m) });
        }
        // tende colorate sopra le porte
        if (r() < 0.5) {
          const awning = ['#e8343f', '#2f8fd6', '#ffcd3a', '#3cb44b'][Math.floor(r() * 4)];
          // la facciata verso la pista è quella sul lato +x (case a destra) o -x (case a sinistra)
          const awningAt = new THREE.Matrix4().makeTranslation(side * (w / 2 + 0.6), -(h + 1) / 2 + 3.6, 0);
          roofs.push({ geo: new THREE.BoxGeometry(1.4, 0.15, d * 0.5), color: awning, matrix: new THREE.Matrix4().makeRotationZ(-side * 0.25).premultiply(awningAt).premultiply(m) });
        }
      }
    }
    if (!walls.length) return;
    const wallGeo = mergeAll(THREE, walls.map((g) => g.toNonIndexed()));
    const houses = new THREE.Mesh(wallGeo, new THREE.MeshStandardMaterial({ map: houseTexture(), roughness: 0.85 }));
    houses.castShadow = true;
    houses.receiveShadow = true;
    this.scene.add(houses);
    const roofMesh = new THREE.Mesh(this.merge(roofs), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 }));
    roofMesh.castShadow = true;
    roofMesh.receiveShadow = true;
    this.scene.add(roofMesh);
  }

  // Tribuna lungo il rettilineo del traguardo, piena di gente, col tetto e le bandierine.
  buildGrandstand({ side = -1, up = -0.4, off = this.track.wallAt + 2.8, at = this.track.n - 18 } = {}) {
    const THREE = this.THREE;
    const T = this.track;
    const s = T.sample(Math.round(at));
    const len = 44;
    const group = new THREE.Group();
    const crowd = crowdTexture();
    crowd.repeat.set(len / 12, 1);
    const crowdMat = new THREE.MeshStandardMaterial({ map: crowd, roughness: 0.9 });
    const concrete = new THREE.MeshStandardMaterial({ color: '#c9ccd6', roughness: 0.9 });
    for (let i = 0; i < 6; i++) {
      const step = new THREE.Mesh(new THREE.BoxGeometry(len, 1.2 + i * 1.1, 1.6), [concrete, concrete, concrete, concrete, crowdMat, concrete]);
      step.position.set(0, (1.2 + i * 1.1) / 2, -i * 1.6);
      step.castShadow = true;
      step.receiveShadow = true;
      group.add(step);
    }
    const roof = new THREE.Mesh(new THREE.BoxGeometry(len + 2, 0.4, 11), new THREE.MeshStandardMaterial({ color: '#e8343f', roughness: 0.5 }));
    roof.position.set(0, 10.5, -3.8);
    roof.rotation.x = -0.08;
    roof.castShadow = true;
    group.add(roof);
    const poleMat = new THREE.MeshStandardMaterial({ color: '#30344a', metalness: 0.5, roughness: 0.4 });
    for (let x = -len / 2; x <= len / 2; x += len / 4) {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 10.5, 8), poleMat);
      p.position.set(x, 5.25, -8.6);
      group.add(p);
    }
    // bandierine
    const flagColors = ['#ffd23f', '#3fc8ff', '#5fe06a', '#ff4fa0', '#ffffff'];
    for (let x = -len / 2; x <= len / 2; x += 4) {
      const f = new THREE.Mesh(new THREE.ConeGeometry(0.5, 1.2, 3), new THREE.MeshStandardMaterial({ color: flagColors[Math.abs(Math.round(x)) % flagColors.length], roughness: 0.6 }));
      f.position.set(x, 10.1, 1.3);
      f.rotation.z = Math.PI;
      group.add(f);
    }
    group.position.copy(this.at(s, side * off, up));
    group.rotation.y = s.heading + side * Math.PI / 2;
    this.scene.add(group);
    return group;
  }

  // Ombrelloni sulla spiaggia (in `spots`, [x, z]; senza, lungo la spiaggia del primo circuito).
  buildBeach(spots = null) {
    const THREE = this.THREE;
    const r = this.r;
    const pole = this.merge([{ geo: new THREE.CylinderGeometry(0.05, 0.05, 2.4, 6), color: '#eeeeee', matrix: new THREE.Matrix4().makeTranslation(0, 1.2, 0) }]);
    const top = new THREE.ConeGeometry(1.5, 0.6, 12, 1, true);
    top.translate(0, 2.5, 0);
    if (!spots) {
      spots = [];
      for (let x = -170; x < 180; x += 9 + r() * 10) {
        const z = 66 + r() * 8;
        if (this.free(x, z, 3, 0.2)) spots.push([x, z]);
      }
    }
    if (!spots.length) return;
    const mats = spots.map(([x, z]) => this.matrix(x, this.groundHeight(x, z), z, r() * 6, 1, 1));
    const cols = ['#ff4f5a', '#ffd23f', '#3fc8ff', '#ff8ad8', '#5fe06a', '#ffffff'];
    this.instance(pole, new THREE.MeshStandardMaterial({ vertexColors: true }), mats);
    this.instance(top, new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.6, side: THREE.DoubleSide }), mats.map((m) => m.clone().multiply(new THREE.Matrix4().makeRotationZ(0.08))), {
      colors: spots.map(() => new THREE.Color(cols[Math.floor(r() * cols.length)])),
    });
  }

  buildLighthouse(x = -212, z = 60, y = this.groundHeight(x, z)) {
    const THREE = this.THREE;
    const g = new THREE.Group();
    const base = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 5.4, 2.4, 16), new THREE.MeshStandardMaterial({ color: '#8f8a80', roughness: 0.9, flatShading: true }));
    base.position.y = 1.2;
    const tower = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 2.3, 16, 20), new THREE.MeshStandardMaterial({ map: stripesTexture('#f4f4f0', '#d8303a', 4), roughness: 0.5 }));
    tower.position.y = 10.4;
    const room = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.5, 1.8, 16), new THREE.MeshStandardMaterial({ color: '#fff6c8', emissive: '#ffe680', emissiveIntensity: 0.8, roughness: 0.2 }));
    room.position.y = 19.3;
    const cap = new THREE.Mesh(new THREE.ConeGeometry(1.9, 1.8, 16), new THREE.MeshStandardMaterial({ color: '#c42a35', roughness: 0.5 }));
    cap.position.y = 21.1;
    for (const m of [base, tower, room, cap]) {
      m.castShadow = true;
      m.receiveShadow = true;
      g.add(m);
    }
    g.position.set(x, y - 0.5, z);
    this.scene.add(g);
  }

  // Montagne lontane, azzurrine per la foschia, con la neve in cima.
  buildMountains() {
    const THREE = this.THREE;
    const r = rng(99);
    const haze = new THREE.Color(this.colors.horizon);
    const parts = [];
    for (let i = 0; i < 16; i++) {
      const a = -Math.PI * 0.95 + (i / 15) * Math.PI * 0.9 + (r() - 0.5) * 0.15;
      const d = 900 + r() * 450;
      const h = 160 + r() * 220;
      const rad = 220 + r() * 200;
      const geo = new THREE.ConeGeometry(rad, h, 28, 6);
      const p = geo.attributes.position;
      const colors = new Float32Array(p.count * 3);
      const rockC = new THREE.Color('#6d84a6').lerp(haze, 0.45);
      const snow = new THREE.Color('#f4f8ff').lerp(haze, 0.2);
      const c = new THREE.Color();
      for (let v = 0; v < p.count; v++) {
        const y = p.getY(v);
        const t = (y + h / 2) / h;
        const k = 1 + (fbm(p.getX(v) * 0.01 + i, p.getZ(v) * 0.01, 3) - 0.5) * 0.5 * (1 - t);
        p.setX(v, p.getX(v) * k);
        p.setZ(v, p.getZ(v) * k);
        c.copy(rockC).lerp(snow, smooth(0.62, 0.75, t + (fbm(p.getX(v) * 0.02, i, 2) - 0.5) * 0.15));
        colors[v * 3] = c.r;
        colors[v * 3 + 1] = c.g;
        colors[v * 3 + 2] = c.b;
      }
      geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      geo.computeVertexNormals();
      geo.translate(Math.sin(a) * d, h / 2 - 25, -80 - Math.cos(a) * d);
      parts.push(geo.toNonIndexed());
    }
    const mesh = new THREE.Mesh(mergeAll(THREE, parts), new THREE.MeshLambertMaterial({ vertexColors: true, fog: false, flatShading: true }));
    this.scene.add(mesh);
  }

  // Mongolfiere colorate che galleggiano lente nel cielo.
  buildBalloons() {
    const THREE = this.THREE;
    this.balloons = [];
    const spots = [[-140, 70, -300], [230, 95, -120], [40, 120, -380], [-260, 85, -60]];
    const colors = ['#ff4f5a', '#ffd23f', '#3fc8ff', '#b45cff'];
    spots.forEach(([x, y, z], i) => {
      const g = new THREE.Group();
      const envelope = new THREE.Mesh(new THREE.SphereGeometry(7, 20, 16), new THREE.MeshStandardMaterial({ map: stripesTexture(colors[i], '#ffffff', 3), roughness: 0.6 }));
      envelope.scale.set(1, 1.15, 1);
      envelope.rotation.z = Math.PI / 2;
      envelope.material.map.rotation = Math.PI / 2;
      const basket = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.8, 2.4), new THREE.MeshStandardMaterial({ color: '#8a5a2b', roughness: 0.9 }));
      basket.position.y = -10.5;
      g.add(envelope, basket);
      g.position.set(x, y, z);
      this.scene.add(g);
      this.balloons.push({ g, y, phase: i * 1.7 });
    });
  }

  // ------------------------------------------------------------------ ogni fotogramma

  update(dt, focus) {
    this.time += dt;
    const t = this.time;
    // il sole (e l'area delle ombre) segue il kart del giocatore
    this.sun.target.position.copy(focus);
    this.sun.position.copy(focus).addScaledVector(this.sunDir, 160);
    this.sky.position.copy(this.camera.position);
    this.waterNormal?.offset.set(t * 0.004, t * 0.006);
    this.boostTex.offset.y = (-t * 1.6) % 1;
    // cubi che girano, galleggiano e ricrescono
    for (const b of this.itemBoxes) {
      if (b.respawn > 0) {
        b.respawn -= dt;
        b.mesh.visible = b.respawn <= 0;
        if (b.respawn <= 0) b.grow = 0;
      }
      if (!b.mesh.visible) continue;
      b.grow = Math.min(1, (b.grow ?? 1) + dt * 3);
      const s = b.grow;
      b.mesh.scale.setScalar(s);
      b.mesh.rotation.set(t * 0.9 + b.spin, t * 1.3 + b.spin, 0);
      b.mesh.position.y = b.pos.y + Math.sin(t * 2.2 + b.spin) * 0.18;
    }
    this.boxMat.emissive.setHSL((t * 0.15) % 1, 0.6, 0.55);
    // monete che girano
    const THREE = this.THREE;
    const m = this._m ?? (this._m = new THREE.Matrix4());
    const q = this._q ?? (this._q = new THREE.Quaternion());
    const e = this._e ?? (this._e = new THREE.Euler());
    const sc = this._s ?? (this._s = new THREE.Vector3());
    for (const c of this.coins) {
      if (c.taken > 0) c.taken -= dt;
      const visible = c.taken <= 0;
      e.set(0, t * 3 + c.i * 0.4, 0);
      q.setFromEuler(e);
      sc.setScalar(visible ? 1 : 0.0001);
      m.compose(c.pos, q, sc);
      this.coinMesh.setMatrixAt(c.i, m);
    }
    this.coinMesh.instanceMatrix.needsUpdate = true;
    for (const b of this.balloons ?? []) b.g.position.y = b.y + Math.sin(t * 0.3 + b.phase) * 4;
    this.particles.update(dt);
  }

  render() {
    this.renderer.render(this.scene, this.camera);
  }

  destroy() {
    const canvas = this.renderer.domElement;
    canvas.style.visibility = 'hidden';
    canvas.remove();
    const seen = new Set();
    this.scene.traverse((o) => {
      if (o.isSkinnedMesh) return; // i personaggi li libera chi li ha creati
      if (o.geometry && !seen.has(o.geometry)) {
        seen.add(o.geometry);
        o.geometry.dispose();
      }
      for (const mat of [].concat(o.material ?? [])) {
        if (seen.has(mat)) continue;
        seen.add(mat);
        for (const key of ['map', 'emissiveMap', 'normalMap']) {
          if (mat[key] && !seen.has(mat[key])) {
            seen.add(mat[key]);
            mat[key].dispose();
          }
        }
        mat.dispose();
      }
    });
    this.envTarget?.dispose();
    this.particles.dispose();
    this.renderer.renderLists.dispose();
  }
}

// Posto in griglia di partenza k (0 = primo): due file sfalsate dietro al traguardo.
// Sulle rotaie quattro per fila, uno per rotaia.
export function gridSlot(track, k) {
  if (track.rails) {
    const idx = track.n - 5 - Math.floor(k / 4) * 5.4 - (k % 4) * 0.7;
    const lats = track.rails.filter((R) => !R.gold).map((R) => track.railLat(R.id, idx)).sort((a, b) => a - b);
    return { idx, lateral: lats[[1, 2, 0, 3][k % 4]] };
  }
  const row = Math.floor(k / 2);
  const side = k % 2 ? 1 : -1;
  return { idx: track.n - 5 - row * 4.2 - (k % 2) * 2.1, lateral: side * 3.1 };
}

// UV di un BoxGeometry in metri (un'immagine ogni `tile` metri), con i tetti su un angolo bianco.
function scaleBoxUV(box, w, h, d, tile) {
  const uv = box.attributes.uv;
  // facce: +x, -x, +y, -y, +z, -z (4 vertici ciascuna)
  const sizes = [[d, h], [d, h], null, null, [w, h], [w, h]];
  for (let f = 0; f < 6; f++) {
    for (let v = 0; v < 4; v++) {
      const k = f * 4 + v;
      if (!sizes[f]) uv.setXY(k, 0.02, 0.02);
      else uv.setXY(k, (uv.getX(k) * sizes[f][0]) / tile, (uv.getY(k) * sizes[f][1]) / tile);
    }
  }
}

// Unisce più BufferGeometry non indicizzate con gli stessi attributi.
export function mergeAll(THREE, geos) {
  const names = Object.keys(geos[0].attributes);
  const out = new THREE.BufferGeometry();
  for (const name of names) {
    const size = geos[0].attributes[name].itemSize;
    const total = geos.reduce((sum, g) => sum + g.attributes[name].count, 0);
    const arr = new Float32Array(total * size);
    let at = 0;
    for (const g of geos) {
      arr.set(g.attributes[name].array, at);
      at += g.attributes[name].count * size;
    }
    out.setAttribute(name, new THREE.BufferAttribute(arr, size));
  }
  for (const g of geos) g.dispose();
  return out;
}
