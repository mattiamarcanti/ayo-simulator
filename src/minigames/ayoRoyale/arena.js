// Ayo Battle: il mondo 3D (three.js): pavimento, muri, cespugli, acqua, casse, cubi, la nube che stringe la
// mappa, luci e telecamera dall'alto. Tutto è disegnato nel codice secondo lo scenario (themes.js): il disegno del
// pavimento è in floors.js, muri e cespugli in props.js, pioggia e neve in weather.js,
// i raggi delle macchine laser in lasers.js.
// Le cose ripetute (muri, cespugli) sono "instanced": una casella rotta è un'istanza rimpicciolita a zero.
// 1 unità = 1 casella; x a destra, z verso il basso dello schermo, y in alto.
import { getThree } from '../ayoVolley/three.js';
import { Particles } from '../ayoKart/particles.js';
import { getRenderer } from '../ayoKart/world.js';
import { paintFloor } from './floors.js';
import { Lasers } from './lasers.js';
import { T, makeRng } from './map.js';
import { PLACING, createProps } from './props.js';
import { css } from './themes.js';
import { Weather } from './weather.js';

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
    this.props = createProps(this.r);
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
    this.weather = theme.weather ? new Weather(this, theme.weather) : null;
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
    paintFloor(c, px, this.size, r, theme);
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
        stars: { value: this.theme.stars ? 1 : 0 },
        foam: { value: new THREE.Color(this.theme.stars ? '#7ef0ff' : this.theme.glow ? '#ffe08a' : '#ffffff').convertLinearToSRGB() },
      },
      vertexShader: 'varying vec2 vP; void main() { vP = position.xz; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform sampler2D mask; uniform float time; uniform float stars; uniform vec3 deep; uniform vec3 light; uniform vec3 foam; varying vec2 vP;
        void main() {
          vec2 w = vP + vec2(sin(vP.y * 2.3 + time * 1.3), cos(vP.x * 2.1 + time)) * 0.07;
          float m = texture2D(mask, w / ${this.size.toFixed(1)}).r;
          if (m < 0.38) discard;
          float ripple = sin(vP.x * 3.1 + time * 1.1 + sin(vP.y * 2.7 - time * 0.8) * 1.4) * sin(vP.y * 3.7 - time * 0.9 + sin(vP.x * 1.9) * 1.2);
          vec3 col = mix(deep, light, smoothstep(0.2, 0.95, ripple) * 0.75);
          // il vuoto dello spazio: nebulosa e stelle che brillano
          if (stars > 0.5) {
            vec2 q = vP * 1.7;
            vec2 cell = floor(q);
            float h = fract(sin(dot(cell, vec2(127.1, 311.7))) * 43758.5453);
            float d = distance(fract(q), vec2(0.2 + 0.6 * h, 0.2 + 0.6 * fract(h * 17.0)));
            col = mix(deep * 0.5, light, smoothstep(-0.6, 1.0, sin(vP.x * 0.5 + vP.y * 0.8 + time * 0.1) * sin(vP.y * 0.6 - vP.x * 0.3)) * 0.5);
            col += vec3(1.0) * smoothstep(0.11 + h * 0.06, 0.02, d) * step(0.35, h) * (0.65 + 0.35 * sin(time * 2.5 + h * 40.0));
          }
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

  // Istanze di una forma (`variants`: le sue varianti, mescolate) sulle caselle `cells` ([x, z, casella]); un po' diverse tra
  // loro. tint: colore dato sopra a quelli della forma. Per turn e spread vedi PLACING in props.js.
  instances(variants, material, cells, { tint = null, dark = 0, turn = true, spread = 0.05, cast = false, receive = false } = {}) {
    const THREE = this.THREE;
    // divisi in riquadri di CHUNK caselle: si disegnano solo quelli inquadrati, non tutta la mappa
    const chunks = new Map();
    for (const cell of cells) {
      const kind = this.r.int(0, variants.length - 1);
      const key = `${Math.floor(cell[0] / CHUNK)},${Math.floor(cell[1] / CHUNK)},${kind}`;
      if (!chunks.has(key)) chunks.set(key, { kind, list: [] });
      chunks.get(key).list.push(cell);
    }
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0);
    const c = new THREE.Color();
    for (const { kind, list } of chunks.values()) {
      const mesh = new THREE.InstancedMesh(variants[kind], material, list.length);
      list.forEach(([x, z, k], i) => {
        const s = 1 + this.r.range(-spread, spread);
        q.setFromAxisAngle(up, turn === 'quarter' ? this.r.int(0, 3) * (Math.PI / 2) : turn ? this.r.range(0, 6.28) : 0);
        m.compose(new THREE.Vector3(x + 0.5, 0, z + 0.5), q, new THREE.Vector3(1, s, 1));
        mesh.setMatrixAt(i, m);
        mesh.setColorAt(i, c.set(css(tint ?? [0, 0, 97], this.r.range(-3, 3) - dark)));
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
    this.wallShapes = this.theme.walls.map(([shape]) => this.props.wall(shape));
    this.theme.walls.forEach(([shape], i) => {
      const cells = this.cells(i ? T.WALL2 : T.WALL);
      if (shape === 'laser') this.laserCells = cells;
      this.instances(this.wallShapes[i], this.wallMaterial, cells, { ...PLACING[shape], tint: this.theme.tint?.walls[i], cast: true, receive: true });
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
    this.instances(this.wallShapes[0], this.wallMaterial, edge, { ...PLACING[theme.walls[0][0]], tint: theme.tint?.walls[0], dark: 12, cast: true, receive: true });
    if (this.laserCells) this.lasers = new Lasers(this, theme.walls[0][0] === 'laser' ? [...this.laserCells, ...edge] : this.laserCells);
    const far = [];
    for (let i = 0; i < 260; i++) {
      const x = r.int(-OUT - 8, this.size + OUT + 8);
      const z = r.int(-OUT - 4, this.size + OUT);
      if (x < -2 || z < -2 || x > this.size + 1 || z > this.size + 1) far.push([x, z]);
    }
    this.instances(this.wallShapes[1], this.wallMaterial, far.slice(0, 110), { ...PLACING[theme.walls[1][0]], tint: theme.tint?.walls[1], cast: true });
    this.instances(this.bushShape, this.bushMaterial, far.slice(110), { tint: theme.tint?.bush });
  }

  // ------------------------------------------------------------------ cespugli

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
    this.bushShape = this.props.bush(...this.theme.bush);
    this.instances(this.bushShape, mat, this.cells(T.BUSH), { spread: 0.12, ...PLACING[this.theme.bush[0]], tint: this.theme.tint?.bush, receive: true });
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
    this.lasers?.off(index);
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
  follow(x, z, dt, snap = false, speed = 7) {
    // ai bordi la telecamera si ferma prima, così non si vede troppo fuori dalla mappa
    const halfW = (VIEW_TILES * this.camera.aspect) / 2;
    const mx = Math.min(this.size / 2, Math.max(4, halfW - 3));
    const tx = Math.max(mx, Math.min(this.size - mx, x));
    const tz = Math.max(4, Math.min(this.size - 3.5, z));
    const k = snap ? 1 : 1 - Math.exp(-dt * speed);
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

  // Va disegnato? Sì se è vicino a dove guarda la telecamera, o una delle altre riprese (`also`, teamWatch.js).
  near(o, dx, dz) {
    const { look, also } = this;
    return (Math.abs(o.x - look.x) < dx && Math.abs(o.z - look.z) < dz) || Boolean(also?.some((a) => Math.abs(o.x - a.x) < 10 && Math.abs(o.z - a.z) < 9));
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
    this.weather?.update();
  }

  render() {
    this.renderer.render(this.scene, this.camera);
  }

  // Un'altra ripresa della scena, per gli schermetti (teamWatch.js): si disegna in un angolo della tela prima di quella principale, che
  // poi la copre, e si copia in un'immagine `shot` da mettere dove serve (drawInset). Così può restare la stessa per più fotogrammi.
  // `w` e `h` in pixel della vista, `max` la misura più grande che avrà. Le ombre sono quelle della telecamera principale: rifarle
  // costerebbe troppo.
  shootInset(camera, w, h, max, shot) {
    const { renderer, THREE, pixelRatio: pr } = this;
    if (shot?.pr !== pr) {
      shot?.dispose();
      const texture = new THREE.FramebufferTexture(Math.ceil(max.w * pr), Math.ceil(max.h * pr));
      texture.minFilter = texture.magFilter = THREE.LinearFilter;
      shot = { pr, texture, used: new THREE.Vector2(), dispose: () => texture.dispose() };
    }
    if (camera.aspect !== w / h) {
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    }
    renderer.shadowMap.autoUpdate = false;
    renderer.setScissorTest(true);
    renderer.setScissor(0, 0, w, h);
    renderer.setViewport(0, 0, w, h);
    renderer.render(this.scene, camera);
    renderer.copyFramebufferToTexture(new THREE.Vector2(), shot.texture);
    this.fullView();
    shot.used.set(Math.floor(w * pr) / shot.texture.image.width, Math.floor(h * pr) / shot.texture.image.height);
    return shot;
  }

  // L'immagine di uno schermetto in un rettangolo della vista (pixel, dall'angolo in alto a sinistra), sopra a quello già disegnato.
  drawInset(shot, x, y, w, h) {
    const { renderer } = this;
    this.inset ??= this.buildInset();
    const { uniforms } = this.inset.material;
    uniforms.map.value = shot.texture;
    uniforms.used.value.copy(shot.used);
    const bottom = this.H - y - h;
    renderer.autoClear = false;
    renderer.setScissorTest(true);
    renderer.setScissor(x, bottom, w, h);
    renderer.setViewport(x, bottom, w, h);
    renderer.render(this.inset, this.camera);
    renderer.autoClear = true;
    this.fullView();
  }

  // I colori sono già quelli dello schermo: si copiano come sono.
  buildInset() {
    const THREE = this.THREE;
    const geometry = new THREE.PlaneGeometry(2, 2);
    const material = new THREE.ShaderMaterial({
      uniforms: { map: { value: null }, used: { value: new THREE.Vector2(1, 1) } },
      vertexShader: 'varying vec2 at; uniform vec2 used; void main() { at = uv * used; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: 'varying vec2 at; uniform sampler2D map; void main() { gl_FragColor = vec4(texture2D(map, at).rgb, 1.0); }',
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
    });
    this.disposables.push(geometry, material);
    const mesh = new THREE.Mesh(geometry, material);
    mesh.frustumCulled = false;
    return mesh;
  }

  fullView() {
    const { renderer } = this;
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
