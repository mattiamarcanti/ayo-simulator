// Ayo Battle: il mondo 3D (three.js): pavimento, muri, cespugli, acqua, casse, cubi, la nube che stringe la
// mappa, luci e telecamera dall'alto. Tutto è disegnato nel codice coi colori dell'ambiente (themes.js).
// Le cose ripetute (muri, cespugli) sono "instanced": una casella rotta è un'istanza rimpicciolita a zero.
// 1 unità = 1 casella; x a destra, z verso il basso dello schermo, y in alto.
import { getThree } from '../ayoVolley/three.js';
import { Particles } from '../ayoKart/particles.js';
import { getRenderer, mergeAll } from '../ayoKart/world.js';
import { T, makeRng } from './map.js';
import { css } from './themes.js';

const PITCH = 57; // inclinazione della telecamera (gradi)
const FOV = 30;
const CHUNK = 12; // lato (in caselle) dei riquadri in cui sono divisi muri e cespugli
const VIEW_TILES = 11.2; // caselle visibili in altezza
const MAX_PIXEL_RATIO = 2;
const OUT = 7; // bordo fuori dalla mappa
const MAX_GROUND = 2560; // pixel per lato del disegno del pavimento

export class Arena {
  constructor({ map, theme, width, height }) {
    const THREE = getThree();
    this.THREE = THREE;
    this.map = map;
    this.size = map.size; // caselle per lato
    this.theme = theme;
    this.time = 0;
    this.r = makeRng(map.seed + 99);
    this.disposables = [];
    this.renderer = getRenderer(THREE);
    this.renderer.toneMappingExposure = 1;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(css(theme.ground, -14));
    this.camera = new THREE.PerspectiveCamera(FOV, 1, 1, 120);
    this.look = new THREE.Vector3(this.size / 2, 0, this.size / 2);
    this.zoom = 1;
    this.shake = 0;
    this.uniforms = { time: { value: 0 }, reveal: { value: new THREE.Vector3(0, 0, 0) } };
    this.tileIndex = new Map(); // casella -> [istanza, numero]
    this.buildLights();
    this.buildGround();
    this.buildWater();
    this.buildWalls();
    this.buildBushes();
    this.buildOutside();
    this.buildCrates();
    this.buildCubes();
    this.buildCloud();
    this.particles = new Particles(this.scene, this);
    this.pixelRatio = Math.min(MAX_PIXEL_RATIO, window.devicePixelRatio || 1);
    this.frames = [];
    this.resize(width, height);
  }

  resize(w, h) {
    this.W = w;
    this.H = h;
    this.renderer.setPixelRatio(this.pixelRatio);
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  // Se il telefono fatica si abbassa la risoluzione, poi si tolgono le ombre (come in Ayo Kart).
  adapt(ms) {
    this.frames.push(Math.min(100, ms));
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
    } else if (avg > 27 && this.sun.castShadow) {
      this.sun.castShadow = false;
    }
  }

  // Il telefono fatica: risoluzione al minimo e ancora lento.
  get slow() {
    return !this.sun.castShadow;
  }

  buildLights() {
    const THREE = this.THREE;
    const l = this.theme.light;
    this.scene.add(new THREE.HemisphereLight(l.sky, l.floor, 1.5));
    const sun = new THREE.DirectionalLight(l.sun, l.power);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1536, 1536);
    Object.assign(sun.shadow.camera, { left: -17, right: 17, top: 15, bottom: -15, near: 1, far: 60 });
    sun.shadow.bias = -0.0006;
    sun.shadow.normalBias = 0.03;
    this.sun = sun;
    this.scene.add(sun, sun.target);
  }

  // ------------------------------------------------------------------ pavimento e acqua

  canvasTexture(canvas) {
    const THREE = this.THREE;
    const t = new THREE.CanvasTexture(canvas);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    this.disposables.push(t);
    return t;
  }

  buildGround() {
    const THREE = this.THREE;
    const { theme, r } = this;
    const px = 42;
    const canvas = document.createElement('canvas');
    // una mappa grande (Battaglia a Squadre) si disegna un po' più in piccolo: oltre, la texture pesa troppo sul telefono
    const side = Math.min(MAX_GROUND, this.size * px);
    canvas.width = canvas.height = side;
    const c = canvas.getContext('2d');
    c.scale(side / (this.size * px), side / (this.size * px));
    for (let z = 0; z < this.size; z++) {
      for (let x = 0; x < this.size; x++) {
        // scacchi grandi due caselle, con piccole differenze di luce
        const even = (Math.floor(x / 2) + Math.floor(z / 2)) % 2;
        c.fillStyle = css(even ? theme.ground : theme.ground2, r.range(-1, 1));
        c.fillRect(x * px, z * px, px, px);
      }
    }
    if (theme.court) this.paintCourts(c, px);
    const [kind, color] = theme.specks;
    for (let i = 0; i < (kind === 'none' ? 0 : Math.round(0.226 * this.size ** 2)); i++) {
      const x = r.range(0, this.size) * px;
      const y = r.range(0, this.size) * px;
      if (kind === 'flower') {
        c.fillStyle = css(theme.ground, -9);
        for (let k = 0; k < 3; k++) c.fillRect(x + k * 4 - 4, y - (k % 2) * 3, 2, 7);
        if (i % 3 === 0) {
          c.fillStyle = css(color, r.range(-8, 8));
          for (let k = 0; k < 5; k++) c.fillRect(x + Math.cos(k * 1.26) * 4 - 1.5, y - 4 + Math.sin(k * 1.26) * 4 - 1.5, 4, 4);
          c.fillStyle = '#fff8d8';
          c.fillRect(x - 1, y - 5, 3, 3);
        }
      } else if (kind === 'stone') {
        c.fillStyle = css(theme.ground, -10);
        c.beginPath();
        c.ellipse(x, y + 2, r.range(3, 8), r.range(2, 5), 0, 0, 7);
        c.fill();
        c.fillStyle = css(color, r.range(-6, 6));
        c.beginPath();
        c.ellipse(x, y, r.range(2, 7), r.range(2, 4), 0, 0, 7);
        c.fill();
      } else {
        // crepe o righe luminose
        c.strokeStyle = css(color, 0);
        c.globalAlpha = 0.55;
        c.lineWidth = 2;
        c.beginPath();
        c.moveTo(x, y);
        c.lineTo(x + r.range(-22, 22), y + r.range(-10, 10));
        c.lineTo(x + r.range(-34, 34), y + r.range(-20, 20));
        c.stroke();
        c.globalAlpha = 1;
      }
    }
    // ombra morbida attorno ai muri e fondo scuro sotto i cespugli
    const each = (test, draw) => {
      for (let k = 0; k < this.map.tiles.length; k++) if (test(this.map.tiles[k])) draw((k % this.size) * px, Math.floor(k / this.size) * px);
    };
    c.fillStyle = 'rgba(10, 8, 30, 0.13)';
    each((t) => t === T.WALL || t === T.WALL2, (x, y) => {
      c.beginPath();
      c.roundRect?.(x - 7, y - 5, px + 14, px + 16, 12);
      c.fill();
    });
    c.fillStyle = css(theme.bush[1], -14);
    c.globalAlpha = 0.4;
    each((t) => t === T.BUSH, (x, y) => c.fillRect(x, y, px, px));
    c.globalAlpha = 1;
    const mat = new THREE.MeshStandardMaterial({ map: this.canvasTexture(canvas), roughness: 1 });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(this.size, this.size), mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(this.size / 2, 0, this.size / 2);
    mesh.receiveShadow = true;
    this.scene.add(mesh);
  }

  // Campetto di pallavolo: sei campi dipinti a terra con le misure vere (18 × 9, una casella = un metro), con le
  // linee bianche, le linee dei tre metri e la rete vista dall'alto. Sono solo disegni: ci si cammina sopra.
  paintCourts(c, px) {
    const { theme, r } = this;
    const [W, H] = [18, 9];
    const [cols, rows] = [Math.round(this.size / 24), Math.round(this.size / 16)];
    const line = 0.1 * px;
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < cols; i++) {
        const x0 = Math.round((this.size / cols) * (i + 0.5) - W / 2);
        const z0 = Math.round((this.size / rows) * (j + 0.5) - H / 2);
        for (let z = 0; z < H; z++) {
          for (let x = 0; x < W; x++) {
            // la zona d'attacco (tre metri dalla rete) è più scura
            const attack = Math.abs(x + 0.5 - W / 2) < 3;
            c.fillStyle = css(theme.court, (attack ? -6 : 0) + ((x + z) % 2 ? 1.2 : -1.2) + r.range(-0.6, 0.6));
            c.fillRect((x0 + x) * px, (z0 + z) * px, px, px);
          }
        }
        c.fillStyle = '#ffffff';
        for (const x of [0, W / 2 - 3, W / 2 + 3, W]) c.fillRect((x0 + x) * px - line / 2, z0 * px - line / 2, line, H * px + line);
        for (const z of [0, H]) c.fillRect(x0 * px - line / 2, (z0 + z) * px - line / 2, W * px + line, line);
        // la rete, con l'ombra e i due pali
        const nx = (x0 + W / 2) * px;
        const top = (z0 - 0.5) * px;
        const len = (H + 1) * px;
        c.fillStyle = 'rgba(20, 16, 40, 0.28)';
        c.fillRect(nx + 5, top + 5, 13, len);
        c.fillStyle = '#23253a';
        c.fillRect(nx - 8, top, 16, len);
        c.fillStyle = '#f4f4f4';
        for (let y = top; y < top + len; y += 8) c.fillRect(nx - 8, y, 16, 2);
        for (const x of [-9, -1, 7]) c.fillRect(nx + x, top, 2, len);
        for (const y of [top, top + len]) {
          c.fillStyle = '#d6303f';
          c.beginPath();
          c.arc(nx, y, 11, 0, 7);
          c.fill();
        }
      }
    }
  }

  // Una sola superficie per tutti i laghetti: dove c'è acqua lo dice un'immagine SIZE × SIZE sfumata, così le
  // rive vengono tonde.
  buildWater() {
    const THREE = this.THREE;
    if (!this.map.tiles.includes(T.WATER)) return;
    const data = new Uint8Array(this.size * this.size * 4);
    this.map.tiles.forEach((t, k) => {
      data[k * 4] = t === T.WATER ? 255 : 0;
      data[k * 4 + 3] = 255;
    });
    const mask = new THREE.DataTexture(data, this.size, this.size);
    mask.minFilter = mask.magFilter = THREE.LinearFilter;
    mask.needsUpdate = true;
    this.disposables.push(mask);
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      uniforms: {
        mask: { value: mask },
        time: this.uniforms.time,
        deep: { value: new THREE.Color(css(this.theme.water, -8)).convertLinearToSRGB() },
        light: { value: new THREE.Color(css(this.theme.water, 16)).convertLinearToSRGB() },
        foam: { value: new THREE.Color(this.theme.glow ? '#ffe08a' : '#ffffff').convertLinearToSRGB() },
      },
      vertexShader: 'varying vec2 vP; void main() { vP = position.xz; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform sampler2D mask; uniform float time; uniform vec3 deep; uniform vec3 light; uniform vec3 foam; varying vec2 vP;
        void main() {
          vec2 w = vP + vec2(sin(vP.y * 2.3 + time * 1.3), cos(vP.x * 2.1 + time)) * 0.07;
          float m = texture2D(mask, w / ${this.size.toFixed(1)}).r;
          if (m < 0.38) discard;
          float ripple = sin(vP.x * 3.1 + time * 1.1 + sin(vP.y * 2.7 - time * 0.8) * 1.4) * sin(vP.y * 3.7 - time * 0.9 + sin(vP.x * 1.9) * 1.2);
          vec3 col = mix(deep, light, smoothstep(0.2, 0.95, ripple) * 0.75);
          col = mix(col, deep * 0.72, smoothstep(0.62, 0.45, m) * 0.6);
          col = mix(col, foam, step(m, 0.45 + sin(time * 1.6 + vP.x * 2.0 + vP.y) * 0.02) * 0.85);
          gl_FragColor = vec4(col, 1.0);
        }`,
    });
    const g = new THREE.PlaneGeometry(this.size, this.size);
    g.rotateX(-Math.PI / 2);
    g.translate(this.size / 2, 0.02, this.size / 2);
    this.scene.add(new THREE.Mesh(g, mat));
  }

  // ------------------------------------------------------------------ muri

  // Colora i vertici: le facce verso l'alto chiare, i lati più scuri. tint(x, y, z) -> moltiplicatore.
  paint(geometry, tint = null) {
    const THREE = this.THREE;
    const g = geometry.index ? geometry.toNonIndexed() : geometry;
    if (g !== geometry) geometry.dispose();
    g.computeVertexNormals();
    for (const key of Object.keys(g.attributes)) if (!['position', 'normal'].includes(key)) g.deleteAttribute(key);
    const { position: p, normal: n } = g.attributes;
    const colors = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) {
      const up = Math.max(0, n.getY(i));
      const c = tint?.(p.getX(i), p.getY(i), p.getZ(i), up) ?? [1, 1, 1];
      const k = 0.74 + 0.34 * up;
      for (let j = 0; j < 3; j++) colors[i * 3 + j] = c[j] * k;
    }
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    return g;
  }

  wallGeometry(shape) {
    const THREE = this.THREE;
    const r = this.r;
    const block = (w, h, bevel, corner) => {
      const s = new THREE.Shape();
      const a = w / 2 - bevel;
      s.moveTo(-a + corner, -a);
      s.lineTo(a - corner, -a);
      s.quadraticCurveTo(a, -a, a, -a + corner);
      s.lineTo(a, a - corner);
      s.quadraticCurveTo(a, a, a - corner, a);
      s.lineTo(-a + corner, a);
      s.quadraticCurveTo(-a, a, -a, a - corner);
      s.lineTo(-a, -a + corner);
      s.quadraticCurveTo(-a, -a, -a + corner, -a);
      const g = new THREE.ExtrudeGeometry(s, { depth: h - bevel, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2, curveSegments: 3 });
      g.rotateX(-Math.PI / 2);
      return g;
    };
    switch (shape) {
      case 'rock': {
        const parts = [[0, 0.42, 0, 0.6], [0.24, 0.24, 0.24, 0.34]].map(([x, y, z, s]) => {
          const g = new THREE.IcosahedronGeometry(s, 1);
          const p = g.attributes.position;
          const seen = new Map();
          for (let i = 0; i < p.count; i++) {
            const key = [p.getX(i), p.getY(i), p.getZ(i)].map((v) => v.toFixed(2)).join();
            if (!seen.has(key)) seen.set(key, r.range(0.84, 1.1));
            const k = seen.get(key);
            p.setXYZ(i, p.getX(i) * k + x, p.getY(i) * k * 0.95 + y, p.getZ(i) * k + z);
          }
          return this.paint(g);
        });
        return mergeAll(THREE, parts);
      }
      case 'crystal': {
        const parts = [[0, 0, 0.3, 1.5, 0], [0.25, 0.16, 0.2, 0.95, -0.35], [-0.26, 0.1, 0.2, 1.05, 0.35], [0.02, 0.3, 0.17, 0.7, 0.1]].map(([x, z, w, h, tilt]) => {
          const g = new THREE.CylinderGeometry(w * 0.75, w, h * 0.72, 6, 1);
          g.translate(0, h * 0.36, 0);
          const tip = new THREE.ConeGeometry(w * 0.75, h * 0.28, 6, 1);
          tip.translate(0, h * 0.86, 0);
          const both = mergeAll(THREE, [this.paint(g, (a, y) => (y > h * 0.5 ? [1.15, 1.15, 1.15] : [0.85, 0.85, 0.9])), this.paint(tip, () => [1.3, 1.3, 1.3])]);
          both.rotateZ(tilt);
          both.translate(x, 0, z);
          return both;
        });
        return mergeAll(THREE, parts);
      }
      case 'barrel': {
        const profile = [[0, 0], [0.36, 0], [0.45, 0.3], [0.47, 0.55], [0.45, 0.8], [0.37, 1.1], [0.3, 1.1], [0.29, 1.03], [0, 1.03]].map(([x, y]) => new THREE.Vector2(x, y));
        const g = new THREE.LatheGeometry(profile, 14);
        const wood = this.paint(g);
        const rings = [0.28, 0.82].map((y) => {
          const t = new THREE.CylinderGeometry(0.475, 0.475, 0.09, 14, 1, true);
          t.translate(0, y, 0);
          return this.paint(t, () => [0.5, 0.5, 0.58]);
        });
        return mergeAll(THREE, [wood, ...rings]);
      }
      case 'cactus': {
        const arm = (w, h, x, y, z = 0) => {
          const g = new THREE.CapsuleGeometry(w, h, 4, 9);
          g.translate(x, y, z);
          return this.paint(g);
        };
        const flower = new THREE.IcosahedronGeometry(0.13, 0);
        flower.translate(0, 1.42, 0);
        return mergeAll(THREE, [arm(0.24, 0.9, 0, 0.68), arm(0.12, 0.28, 0.4, 0.78), arm(0.12, 0.34, -0.4, 0.62), arm(0.11, 0.1, 0.27, 0.62), arm(0.11, 0.1, -0.27, 0.44), this.paint(flower, () => [2.6, 0.7, 1.5])]);
      }
      case 'ball': {
        // pallone da pallavolo gigante: un cubo gonfiato a sfera, ogni faccia con tre strisce come quello vero
        const N = 6;
        const box = new THREE.BoxGeometry(2, 2, 2, N, N, N);
        const flat = box.toNonIndexed();
        box.dispose();
        const p = flat.attributes.position;
        const tints = [];
        for (let i = 0; i < p.count; i += 3) {
          const mid = ['getX', 'getY', 'getZ'].map((get) => (p[get](i) + p[get](i + 1) + p[get](i + 2)) / 3);
          const face = mid.findIndex((v) => Math.abs(v) > 0.999);
          const across = mid[(face + 1) % 3];
          tints.push(Math.abs(across) < 1 / 3 ? [1, 1, 1] : across > 0 ? [1, 0.72, 0.08] : [0.1, 0.32, 0.85]);
        }
        const v = new THREE.Vector3();
        for (let i = 0; i < p.count; i++) {
          v.fromBufferAttribute(p, i).normalize().multiplyScalar(0.54);
          p.setXYZ(i, v.x, v.y, v.z);
        }
        flat.rotateZ(0.5);
        flat.rotateX(0.35);
        const body = this.paint(flat);
        const { color, normal } = body.attributes;
        for (let i = 0; i < p.count; i++) {
          v.fromBufferAttribute(p, i).normalize();
          normal.setXYZ(i, v.x, v.y, v.z); // liscio, senza spigoli
          const k = 0.8 + 0.25 * Math.max(0, v.y);
          const t = tints[Math.floor(i / 3)];
          color.setXYZ(i, t[0] * k, t[1] * k, t[2] * k);
        }
        body.translate(0, 0.5, 0);
        return body;
      }
      case 'candy': {
        // cilindro a spicchi bianchi e colorati
        const g = new THREE.CylinderGeometry(0.46, 0.48, 1, 16, 1);
        g.translate(0, 0.5, 0);
        const flat = g.toNonIndexed();
        g.dispose();
        const body = this.paint(flat);
        const { position: p, color } = body.attributes;
        for (let i = 0; i < p.count; i += 3) {
          const cx = (p.getX(i) + p.getX(i + 1) + p.getX(i + 2)) / 3;
          const cz = (p.getZ(i) + p.getZ(i + 1) + p.getZ(i + 2)) / 3;
          const slice = Math.floor(((Math.atan2(cz, cx) + Math.PI) / (Math.PI * 2)) * 8);
          if (slice % 2) continue;
          for (let k = i; k < i + 3; k++) color.setXYZ(k, color.getX(k) * 1.5, color.getY(k) * 3, color.getZ(k) * 3);
        }
        return body;
      }
      default: {
        const base = this.paint(block(1, 1, 0.09, 0.12));
        const top = this.paint(block(0.66, 0.06, 0.04, 0.08), () => [1.14, 1.14, 1.14]);
        top.translate(0, 1.06, 0);
        return mergeAll(THREE, [base, top]);
      }
    }
  }

  // Istanze di una geometria sulle caselle `cells` ([x, z, casella]); un po' diverse tra loro.
  instances(geometry, material, cells, color, { turn = true, spread = 0.05, lift = 0, cast = false, receive = false } = {}) {
    const THREE = this.THREE;
    // divisi in riquadri di CHUNK caselle: si disegnano solo quelli inquadrati, non tutta la mappa
    const chunks = new Map();
    for (const cell of cells) {
      const key = `${Math.floor(cell[0] / CHUNK)},${Math.floor(cell[1] / CHUNK)}`;
      if (!chunks.has(key)) chunks.set(key, []);
      chunks.get(key).push(cell);
    }
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0);
    const c = new THREE.Color();
    for (const list of chunks.values()) {
      const mesh = new THREE.InstancedMesh(geometry, material, list.length);
      list.forEach(([x, z, k], i) => {
        const s = 1 + this.r.range(-spread, spread);
        q.setFromAxisAngle(up, turn === true ? this.r.range(0, 6.28) : this.r.int(0, 3) * (Math.PI / 2));
        m.compose(new THREE.Vector3(x + 0.5, lift, z + 0.5), q, new THREE.Vector3(1, s, 1));
        mesh.setMatrixAt(i, m);
        mesh.setColorAt(i, c.set(css(color, this.r.range(-3, 3))));
        if (k != null) this.tileIndex.set(k, [mesh, i]);
      });
      mesh.computeBoundingSphere();
      mesh.castShadow = cast;
      mesh.receiveShadow = receive;
      this.scene.add(mesh);
    }
  }

  cells(type) {
    const out = [];
    this.map.tiles.forEach((t, k) => {
      if (t === type) out.push([k % this.size, Math.floor(k / this.size), k]);
    });
    return out;
  }

  buildWalls() {
    const THREE = this.THREE;
    this.wallMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78 });
    this.theme.walls.forEach(([shape, color], i) => {
      const flat = shape === 'block' || shape === 'candy';
      this.instances(this.wallGeometry(shape), this.wallMaterial, this.cells(i ? T.WALL2 : T.WALL), color, { turn: !flat, spread: flat || shape === 'ball' ? 0.02 : 0.12, cast: true, receive: true });
    });
  }

  // Bordo di muri attorno alla mappa e, fuori, il terreno più scuro con altri ostacoli.
  buildOutside() {
    const THREE = this.THREE;
    const { r, theme } = this;
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(this.size * 3, this.size * 3), new THREE.MeshStandardMaterial({ color: css(theme.ground2, -7), roughness: 1 }));
    ground.rotation.x = -Math.PI / 2;
    ground.position.set(this.size / 2, -0.03, this.size / 2);
    ground.receiveShadow = true;
    this.scene.add(ground);
    const edge = [];
    for (let i = -1; i <= this.size; i++) edge.push([i, -1], [i, this.size]);
    for (let i = 0; i < this.size; i++) edge.push([-1, i], [this.size, i]);
    const [shape, color] = theme.walls[0];
    this.instances(this.wallGeometry(shape === 'rock' ? 'rock' : 'block'), this.wallMaterial, edge, [color[0], color[1], color[2] - 10], { turn: false, spread: 0.03, cast: true, receive: true });
    const far = [];
    for (let i = 0; i < 260; i++) {
      const x = r.int(-OUT - 8, this.size + OUT + 8);
      const z = r.int(-OUT - 4, this.size + OUT);
      if (x < -2 || z < -2 || x > this.size + 1 || z > this.size + 1) far.push([x, z]);
    }
    this.instances(this.wallGeometry(theme.walls[1][0]), this.wallMaterial, far.slice(0, 110), theme.walls[1][1], { spread: theme.walls[1][0] === 'ball' ? 0.02 : 0.3, cast: true });
    this.instances(this.bushGeometry(theme.bush[0]), this.bushMaterial, far.slice(110), theme.bush[1], {});
  }

  // ------------------------------------------------------------------ cespugli

  bushGeometry(shape) {
    const THREE = this.THREE;
    const r = this.r;
    if (shape === 'round') {
      const parts = [];
      for (let i = 0; i < 7; i++) {
        const s = r.range(0.27, 0.4);
        const a = (i / 6) * Math.PI * 2;
        const d = i === 6 ? 0 : 0.3;
        const g = new THREE.IcosahedronGeometry(s, 1);
        g.translate(Math.cos(a) * d, i === 6 ? 0.68 : r.range(0.3, 0.5), Math.sin(a) * d);
        parts.push(this.paint(g, (x, y) => [0.55 + y * 0.6, 0.55 + y * 0.6, 0.55 + y * 0.6]));
      }
      return mergeAll(THREE, parts);
    }
    // ciuffi d'erba alta: ogni filo è una piramide a tre lati, piegata
    const pos = [];
    const col = [];
    for (let i = 0; i < 30; i++) {
      const x = r.range(-0.47, 0.47);
      const z = r.range(-0.47, 0.47);
      const h = r.range(0.62, 1.05);
      const w = r.range(0.09, 0.15);
      const bx = x + r.range(-0.2, 0.2);
      const bz = z + r.range(-0.2, 0.2);
      const a = r.range(0, 6.28);
      const base = [0, 1, 2].map((k) => [x + Math.cos(a + k * 2.094) * w, 0, z + Math.sin(a + k * 2.094) * w]);
      const light = r.range(0.92, 1.18);
      for (let k = 0; k < 3; k++) {
        pos.push(...base[(k + 1) % 3], ...base[k], bx, h, bz);
        col.push(0.42, 0.42, 0.46, 0.42, 0.42, 0.46, light, light, light);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    // luce uguale per tutti i fili (come se guardassero in alto): il prato resta uniforme, senza macchie nere
    g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    return g;
  }

  buildBushes() {
    const THREE = this.THREE;
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 });
    // il vento, e la trasparenza a puntini attorno ad Ayo quando è dentro a un cespuglio
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = this.uniforms.time;
      shader.uniforms.uReveal = this.uniforms.reveal;
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nuniform float uTime; varying vec2 vTile;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          vTile = instanceMatrix[3].xz;
          float sway = sin(uTime * 1.8 + vTile.x * 0.9 + vTile.y * 0.6) * 0.07 * position.y;
          transformed.x += sway; transformed.z += sway * 0.5;`);
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform vec3 uReveal; varying vec2 vTile;')
        .replace('void main() {', `void main() {
          if (distance(vTile, uReveal.xy) < uReveal.z && mod(floor(gl_FragCoord.x) + floor(gl_FragCoord.y), 2.0) < 0.5) discard;`);
    };
    this.bushMaterial = mat;
    this.instances(this.bushGeometry(this.theme.bush[0]), mat, this.cells(T.BUSH), this.theme.bush[1], { spread: 0.12, receive: true });
  }

  // Attorno a chi si segue (se è in un cespuglio) si vede attraverso le foglie.
  setReveal(x, z, radius) {
    this.uniforms.reveal.value.set(x, z, radius);
  }

  breakTile(index) {
    const found = this.tileIndex.get(index);
    if (!found) return;
    const [mesh, i] = found;
    mesh.setMatrixAt(i, new this.THREE.Matrix4().makeScale(0, 0, 0));
    mesh.instanceMatrix.needsUpdate = true;
    this.tileIndex.delete(index);
  }

  // ------------------------------------------------------------------ casse e cubi

  buildCrates() {
    const THREE = this.THREE;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 64;
    const c = canvas.getContext('2d');
    c.fillStyle = '#c98a45';
    c.fillRect(0, 0, 64, 64);
    for (let i = 0; i < 4; i++) {
      c.fillStyle = i % 2 ? '#b87a38' : '#d3954f';
      c.fillRect(0, i * 16, 64, 15);
    }
    c.fillStyle = '#7a4a1e';
    c.fillRect(0, 0, 64, 8);
    c.fillRect(0, 56, 64, 8);
    c.fillRect(0, 0, 8, 64);
    c.fillRect(56, 0, 8, 64);
    c.fillStyle = '#ffd23f';
    c.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      const d = i % 2 ? 7 : 16;
      c.lineTo(32 + Math.cos(a) * d, 33 + Math.sin(a) * d);
    }
    c.fill();
    const tex = this.canvasTexture(canvas);
    tex.magFilter = THREE.NearestFilter;
    const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.8 });
    const geo = new THREE.BoxGeometry(0.92, 0.92, 0.92);
    this.crates = this.map.crates.map((k) => {
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(k.x, 0.46, k.z);
      this.scene.add(mesh);
      return mesh;
    });
  }

  buildCubes() {
    const THREE = this.THREE;
    this.cubeGeometry = new THREE.OctahedronGeometry(0.34, 0);
    this.cubeMaterial = new THREE.MeshStandardMaterial({ color: '#b45cff', emissive: '#7a20e0', emissiveIntensity: 0.9, roughness: 0.25, flatShading: true });
    this.cubeMeshes = new Map();
    this.disposables.push(this.cubeGeometry, this.cubeMaterial);
  }

  syncCubes(match) {
    for (const [cube, mesh] of this.cubeMeshes) {
      if (cube.taken) {
        this.scene.remove(mesh);
        this.cubeMeshes.delete(cube);
      }
    }
    for (const cube of match.cubes) {
      let mesh = this.cubeMeshes.get(cube);
      if (!mesh) {
        mesh = new this.THREE.Mesh(this.cubeGeometry, this.cubeMaterial);
        mesh.castShadow = true;
        this.scene.add(mesh);
        this.cubeMeshes.set(cube, mesh);
      }
      const u = Math.min(1, (match.time - cube.born) / 0.35);
      mesh.position.set(cube.x0 + (cube.x - cube.x0) * u, 0.55 + Math.sin(u * Math.PI) * 0.9 + Math.sin(this.time * 3 + cube.x) * 0.08, cube.z0 + (cube.z - cube.z0) * u);
      mesh.rotation.y = this.time * 2;
    }
  }

  // ------------------------------------------------------------------ nube di lacca

  buildCloud() {
    const THREE = this.THREE;
    const g = new THREE.PlaneGeometry(this.size * 2.4, this.size * 2.4);
    g.rotateX(-Math.PI / 2);
    this.zone = { value: new THREE.Vector4(0, 0, this.size, this.size) };
    this.cloud = [0.12, 0.55, 1, 1.5].map((y, i) => {
      const mat = new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms: {
          time: this.uniforms.time,
          zone: this.zone,
          layer: { value: i },
          a: { value: new THREE.Color(css(this.theme.cloud, -10)).convertLinearToSRGB() },
          b: { value: new THREE.Color(css(this.theme.cloud, 16)).convertLinearToSRGB() },
        },
        vertexShader: 'varying vec2 vP; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vP = w.xz; gl_Position = projectionMatrix * viewMatrix * w; }',
        fragmentShader: `uniform float time; uniform vec4 zone; uniform float layer; uniform vec3 a; uniform vec3 b; varying vec2 vP;
          float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
          float noise(vec2 p) {
            vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
            return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
          }
          void main() {
            float d = max(max(zone.x - vP.x, vP.x - zone.z), max(zone.y - vP.y, vP.y - zone.w));
            if (d < -0.6) discard;
            vec2 q = vP * 0.55 + vec2(time * 0.16, time * 0.11) * (1.0 + layer * 0.35) + layer * 7.3;
            float n = noise(q) * 0.65 + noise(q * 2.3 - time * 0.2) * 0.35;
            float edge = smoothstep(-0.1, 0.9 + layer * 0.35, d + (n - 0.5) * 1.3);
            float alpha = edge * (0.2 + n * 0.42) * (layer > 2.5 ? 0.7 : 1.0);
            vec3 col = mix(a, b, smoothstep(0.35, 0.75, n + layer * 0.06));
            // bordo luminoso a terra
            if (layer < 0.5) { float line = smoothstep(0.12, 0.0, abs(d)); col = mix(col, vec3(1.0), line * 0.6); alpha = max(alpha, line * 0.85); }
            gl_FragColor = vec4(col, alpha);
          }`,
      });
      const mesh = new THREE.Mesh(g, mat);
      mesh.position.set(this.size / 2, y, this.size / 2);
      mesh.renderOrder = 6 + i;
      mesh.visible = false;
      this.scene.add(mesh);
      return mesh;
    });
  }

  // ------------------------------------------------------------------ telecamera e ciclo

  // Segue (x, z); snap: ci va subito.
  follow(x, z, dt, snap = false) {
    // ai bordi la telecamera si ferma prima, così non si vede troppo fuori dalla mappa
    const halfW = (VIEW_TILES * this.camera.aspect) / 2;
    const mx = Math.min(this.size / 2, Math.max(4, halfW - 3));
    const tx = Math.max(mx, Math.min(this.size - mx, x));
    const tz = Math.max(4, Math.min(this.size - 3.5, z));
    const k = snap ? 1 : 1 - Math.exp(-dt * 7);
    this.look.x += (tx - this.look.x) * k;
    this.look.z += (tz - this.look.z) * k;
    let sx = 0;
    let sz = 0;
    if (this.shake > 0) {
      this.shake = Math.max(0, this.shake - dt);
      sx = (Math.random() - 0.5) * this.shake;
      sz = (Math.random() - 0.5) * this.shake;
    }
    this.place(this.camera, this.look.x + sx, this.look.z + sz, VIEW_TILES * this.zoom);
    // le ombre seguono la telecamera a scatti di una casella, così non tremano
    const lx = Math.round(this.look.x);
    const lz = Math.round(this.look.z);
    this.sun.target.position.set(lx, 0, lz);
    this.sun.position.set(lx - 11, 26, lz + 7);
  }

  // Mette una telecamera sopra (x, z), con `tiles` caselle visibili in altezza.
  place(camera, x, z, tiles) {
    const pitch = (PITCH * Math.PI) / 180;
    const dist = (tiles * Math.sin(pitch)) / (2 * Math.tan((FOV * Math.PI) / 360));
    camera.position.set(x, Math.sin(pitch) * dist, z + Math.cos(pitch) * dist);
    camera.lookAt(x, 0, z);
  }

  // Va disegnato? Sì se è vicino a dove guarda la telecamera, o la seconda ripresa (`also`, teamWatch.js).
  near(o, dx, dz) {
    const { look, also } = this;
    return (Math.abs(o.x - look.x) < dx && Math.abs(o.z - look.z) < dz) || Boolean(also && Math.abs(o.x - also.x) < 10 && Math.abs(o.z - also.z) < 9);
  }

  update(dt, match) {
    this.time += dt;
    this.uniforms.time.value = this.time;
    const z = match.zone;
    this.zone.value.set(z.x0, z.z0, z.x1, z.z1);
    for (const c of this.cloud) c.visible = match.zone.x0 > 0 || match.zone.x1 < this.size;
    match.crates.forEach((c, i) => {
      const mesh = this.crates[i];
      mesh.visible = c.alive;
      if (c.shake > 0) {
        c.shake = Math.max(0, c.shake - dt);
        mesh.rotation.z = Math.sin(this.time * 60) * c.shake * 0.5;
      } else mesh.rotation.z = 0;
    });
    this.syncCubes(match);
    this.particles.update(dt);
  }

  render() {
    this.renderer.render(this.scene, this.camera);
  }

  // Una seconda ripresa in un rettangolo della vista (pixel, dall'angolo in alto a sinistra), sopra a quella già disegnata.
  // Le ombre restano quelle della telecamera principale: rifarle costerebbe troppo.
  renderInset(camera, x, y, w, h) {
    const { renderer } = this;
    const bottom = this.H - y - h;
    renderer.shadowMap.autoUpdate = false;
    renderer.setScissorTest(true);
    renderer.setScissor(x, bottom, w, h);
    renderer.setViewport(x, bottom, w, h);
    renderer.render(this.scene, camera);
    renderer.setScissorTest(false);
    renderer.setViewport(0, 0, this.W, this.H);
    renderer.shadowMap.autoUpdate = true;
  }

  // Punto del mondo -> pixel della vista { x, y }.
  project(x, y, z) {
    this.v ??= new this.THREE.Vector3();
    this.v.set(x, y, z).project(this.camera);
    return { x: (this.v.x * 0.5 + 0.5) * this.W, y: (-this.v.y * 0.5 + 0.5) * this.H };
  }

  // Pixel della vista -> punto a terra { x, z } (per il mouse).
  ground(px, py) {
    const v = new this.THREE.Vector3((px / this.W) * 2 - 1, 1 - (py / this.H) * 2, 0.5).unproject(this.camera);
    const c = this.camera.position;
    const t = -c.y / (v.y - c.y);
    return { x: c.x + (v.x - c.x) * t, z: c.z + (v.z - c.z) * t };
  }

  destroy() {
    const seen = new Set();
    const free = (o) => {
      if (!o || seen.has(o)) return;
      seen.add(o);
      o.dispose?.();
    };
    this.scene.traverse((o) => {
      free(o.geometry);
      for (const m of [].concat(o.material ?? [])) free(m);
      if (o.isInstancedMesh) o.dispose();
    });
    this.sun.shadow.map?.dispose();
    this.disposables.forEach(free);
    this.particles.dispose();
    this.renderer.toneMappingExposure = 1.08; // come la lascia Ayo Kart
    this.renderer.renderLists.dispose();
  }
}
