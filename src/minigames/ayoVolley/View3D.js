// Il campo di Ayo Volley in 3D (three.js): pavimento, rete, pallone, luci e telecamera.
// three.js disegna su una sua tela, fuori dallo schermo; ogni fotogramma la tela viene copiata in
// un'immagine di Phaser (tra il punteggio in alto e il pannello in basso), e sopra Phaser disegna
// il resto: scritte, indicatori, frecce, cerchio della ricezione.
//
// Il gioco ragiona sul "piano del campo" (come prima, visto dall'alto): (x, y) è il punto a terra
// e z l'altezza, in pixel del disegno (L in AyoVolleyScene). In 3D: X = x - cx, Y = z, Z = y - netY.
// La telecamera sta dietro alla tua metà campo (y grande) e guarda verso gli avversari.
import { createCourt } from './art.js';
import { getThree } from './three.js';

const PITCH = 52; // quanto la telecamera guarda verso il basso (gradi)
const FOV = 36;
const TEXTURE_KEY = 'volley:3d';

// Un solo renderer per tutto il gioco (i contesti WebGL sono pochi, su iPhone soprattutto).
let sharedRenderer = null;
function getRenderer(THREE) {
  if (!sharedRenderer) {
    sharedRenderer = new THREE.WebGLRenderer({ antialias: false, preserveDrawingBuffer: true, alpha: false });
    sharedRenderer.setPixelRatio(1);
  }
  return sharedRenderer;
}

export class View3D {
  // rect: dove sta sullo schermo { x, y, w, h }; L: misure del campo; mode: 'indoor' | 'beach'.
  constructor(scene, { L, mode, rect, netH }) {
    const THREE = getThree();
    this.THREE = THREE;
    this.scene = scene;
    this.L = L;
    this.mode = mode;
    this.rect = rect;
    this.netH = netH;
    this.geometries = new Map();
    this.materials = new Map();
    this.faces = new Map();
    this.tmp = new THREE.Vector3();
    this.raycaster = new THREE.Raycaster();

    this.renderer = getRenderer(THREE);
    this.renderer.setSize(rect.w, rect.h, false);
    this.world = new THREE.Scene();
    this.world.background = new THREE.Color(mode === 'beach' ? '#8fd3ff' : '#141026');
    this.camera = new THREE.PerspectiveCamera(FOV, rect.w / rect.h, 10, 20000);

    this.buildLights();
    this.buildFloor();
    this.buildNet();
    if (mode === 'beach') this.buildSea();
    else this.buildBoards();
    this.fitCamera();

    if (scene.textures.exists(TEXTURE_KEY)) scene.textures.remove(TEXTURE_KEY);
    this.texture = scene.textures.addImage(TEXTURE_KEY, this.renderer.domElement);
    this.image = scene.add.image(rect.x, rect.y, TEXTURE_KEY).setOrigin(0).setDepth(0);
    scene.events.once('shutdown', () => this.destroy());
  }

  // ------------------------------------------------------------------ coordinate

  toWorld(x, y, z = 0, out = this.tmp) {
    return out.set(x - this.L.cx, z, y - this.L.netY);
  }

  // Punto del campo (x, y a terra, z altezza) → punto dello schermo di Phaser.
  toScreen(x, y, z = 0) {
    const v = this.toWorld(x, y, z).project(this.camera);
    return {
      x: this.rect.x + ((v.x + 1) / 2) * this.rect.w,
      y: this.rect.y + ((1 - v.y) / 2) * this.rect.h,
    };
  }

  // Punto dello schermo → punto a terra del campo (null se si tocca il cielo).
  groundAt(sx, sy) {
    const { THREE, rect, L } = this;
    const ndc = new THREE.Vector2(((sx - rect.x) / rect.w) * 2 - 1, -(((sy - rect.y) / rect.h) * 2 - 1));
    this.raycaster.setFromCamera(ndc, this.camera);
    const { origin, direction } = this.raycaster.ray;
    if (direction.y > -1e-4) return null;
    const t = -origin.y / direction.y;
    return { x: origin.x + direction.x * t + L.cx, y: origin.z + direction.z * t + L.netY };
  }

  // ------------------------------------------------------------------ telecamera

  // Dietro alla tua metà campo, inclinata di PITCH gradi, alla distanza minima perché si vedano
  // tutto il campo, chi batte dietro alle righe di fondo e la parte alta della rete.
  fitCamera() {
    const { THREE, L } = this;
    const hw = L.courtW / 2;
    const near = L.courtBottom - L.netY + 34;
    const far = L.courtTop - L.netY - 34;
    // le righe laterali appena dentro lo schermo: così il campo (e i giocatori) sono più grandi
    const points = [
      [-hw - 6, 0, near], [hw + 6, 0, near],
      [-hw - 8, 0, far], [hw + 8, 0, far],
      [0, 110, far], [-hw - 14, this.netH + 8, 0], [hw + 14, this.netH + 8, 0],
    ].map(([x, y, z]) => new THREE.Vector3(x, y, z));
    const pitch = THREE.MathUtils.degToRad(PITCH);
    const dir = new THREE.Vector3(0, Math.sin(pitch), Math.cos(pitch));
    let best = null;
    for (let tz = -160; tz <= 260; tz += 10) {
      let lo = 50;
      let hi = 20000;
      for (let i = 0; i < 26; i++) {
        const mid = (lo + hi) / 2;
        if (this.fits(points, tz, dir, mid)) hi = mid;
        else lo = mid;
      }
      if (!best || hi < best.d) best = { tz, d: hi };
    }
    this.place(best.tz, dir, best.d);
  }

  place(tz, dir, d) {
    const target = new this.THREE.Vector3(0, 0, tz);
    this.camera.position.copy(target).addScaledVector(dir, d);
    this.camera.lookAt(target);
    this.camera.updateProjectionMatrix();
    this.camera.updateMatrixWorld();
  }

  fits(points, tz, dir, d) {
    this.place(tz, dir, d);
    return points.every((p) => {
      const v = p.clone().project(this.camera);
      return v.z > -1 && v.z < 1 && Math.abs(v.x) <= 0.97 && v.y >= -0.96 && v.y <= 0.9;
    });
  }

  // ------------------------------------------------------------------ cache di forme e materiali

  geometry(key, make) {
    if (!this.geometries.has(key)) this.geometries.set(key, make());
    return this.geometries.get(key);
  }

  // Materiale "a cartone" di un colore: tre toni di luce netti (ombra, mezzaluce, luce), come nei
  // giochi sportivi in stile cartone animato. Con `map` (es. la maglia col numero) non si mette in cache.
  material(color, map = null) {
    const THREE = this.THREE;
    if (!this.gradient) {
      this.gradient = new THREE.DataTexture(new Uint8Array([120, 190, 255]), 3, 1, THREE.RedFormat);
      this.gradient.magFilter = THREE.NearestFilter;
      this.gradient.minFilter = THREE.NearestFilter;
      this.gradient.needsUpdate = true;
    }
    if (map) return new THREE.MeshToonMaterial({ color, map, gradientMap: this.gradient });
    if (!this.materials.has(color)) this.materials.set(color, new THREE.MeshToonMaterial({ color, gradientMap: this.gradient }));
    return this.materials.get(color);
  }

  // Contorno scuro attorno ai corpi (tecnica "inverted hull": la stessa forma un po' più grossa,
  // disegnata solo dalla parte di dietro), come il contorno dei disegni in pixel art.
  outlineMaterial() {
    this.outline ??= new this.THREE.MeshBasicMaterial({ color: '#1b1326', side: this.THREE.BackSide });
    return this.outline;
  }

  // Faccia di un personaggio (texture di Phaser) per three.js: normale e specchiata.
  faceTextures(key) {
    if (this.faces.has(key)) return this.faces.get(key);
    const THREE = this.THREE;
    const canvas = this.scene.textures.get(key).getSourceImage();
    const normal = new THREE.CanvasTexture(canvas);
    for (const t of [normal]) {
      t.magFilter = THREE.NearestFilter;
      t.minFilter = THREE.NearestFilter;
      t.generateMipmaps = false;
      t.colorSpace = THREE.SRGBColorSpace;
    }
    const flipped = normal.clone();
    flipped.repeat.x = -1;
    flipped.offset.x = 1;
    flipped.needsUpdate = true;
    const pair = { normal, flipped };
    this.faces.set(key, pair);
    return pair;
  }

  canvasTexture(canvas, { repeat = null, linear = false } = {}) {
    const THREE = this.THREE;
    const t = new THREE.CanvasTexture(canvas);
    t.magFilter = linear ? THREE.LinearFilter : THREE.NearestFilter;
    t.minFilter = linear ? THREE.LinearFilter : THREE.NearestFilter;
    t.generateMipmaps = false;
    t.colorSpace = THREE.SRGBColorSpace;
    if (repeat) {
      t.wrapS = THREE.RepeatWrapping;
      t.wrapT = THREE.RepeatWrapping;
      t.repeat.set(repeat[0], repeat[1]);
    }
    return t;
  }

  // Ombra tonda a terra (raggio r): si sposta con position e si rimpicciolisce con scale.
  blob(r, opacity = 0.32) {
    const THREE = this.THREE;
    const geo = this.geometry(`blob:${r}`, () => new THREE.CircleGeometry(r, 20).rotateX(-Math.PI / 2));
    const mat = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity, depthWrite: false });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.renderOrder = 1;
    this.world.add(mesh);
    return mesh;
  }

  // Cerchio della squadra a terra, sotto i piedi: anello del colore della squadra con un bordo scuro,
  // così le squadre si distinguono anche quando i personaggi hanno vestiti scuri.
  teamRing(r, color) {
    const THREE = this.THREE;
    const group = new THREE.Group();
    const ring = (inner, outer, c, opacity, order) => {
      const geo = this.geometry(`ring:${inner}:${outer}`, () => new THREE.RingGeometry(inner, outer, 36).rotateX(-Math.PI / 2));
      const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity, depthWrite: false }));
      mesh.renderOrder = order;
      group.add(mesh);
    };
    ring(r - 3.4, r + 1, 0x1a1c2c, 0.75, 2);
    ring(r - 2.4, r, color, 1, 3);
    this.world.add(group);
    return group;
  }

  // ------------------------------------------------------------------ campo

  buildLights() {
    const THREE = this.THREE;
    this.world.add(new THREE.HemisphereLight('#ffffff', '#6a5a70', 1.9));
    // luce dall'alto a sinistra, dalla parte della telecamera
    const sun = new THREE.DirectionalLight('#ffffff', 1.6);
    sun.position.set(-300, 700, 400);
    this.world.add(sun);
  }

  // Il pavimento è lo stesso disegno del campo visto dall'alto (art.js), steso a terra.
  buildFloor() {
    const { THREE, L } = this;
    const key = createCourt(this.scene, { ...L, panelTop: L.H, hudBottom: 0 }, this.mode);
    const map = this.canvasTexture(this.scene.textures.get(key).getSourceImage());
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(L.W, L.H), new THREE.MeshBasicMaterial({ map }));
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(L.W / 2 - L.cx, 0, L.H / 2 - L.netY);
    this.world.add(floor);
    // tutto attorno: parquet scuro o sabbia
    const base = new THREE.Mesh(
      new THREE.PlaneGeometry(12000, 12000),
      new THREE.MeshBasicMaterial({ color: this.mode === 'beach' ? '#ecd08e' : '#5a3418' }),
    );
    base.rotation.x = -Math.PI / 2;
    base.position.y = -0.5;
    this.world.add(base);
  }

  // Pali, rete (si vede attraverso), nastri bianchi e antenne a strisce.
  buildNet() {
    const { THREE, L } = this;
    const top = this.netH;
    const meshH = 22;
    const width = L.courtW + 8;
    const postX = L.courtW / 2 + 12;
    const postGeo = new THREE.CylinderGeometry(2.2, 2.6, top + 6, 10);
    for (const x of [-postX, postX]) {
      const post = new THREE.Mesh(postGeo, this.material('#c8ccd8'));
      post.position.set(x, (top + 6) / 2, 0);
      this.world.add(post);
      const cap = new THREE.Mesh(new THREE.SphereGeometry(2.6, 10, 6), this.material('#3a3f52'));
      cap.position.set(x, top + 6, 0);
      this.world.add(cap);
    }
    // maglia: un fondo scuro trasparente e la trama a quadretti
    const back = new THREE.Mesh(
      new THREE.PlaneGeometry(width, meshH),
      new THREE.MeshBasicMaterial({ color: '#1b1326', transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthWrite: false }),
    );
    back.position.set(0, top - meshH / 2, 0);
    back.renderOrder = 2;
    this.world.add(back);
    const grid = document.createElement('canvas');
    grid.width = 8;
    grid.height = 8;
    const ctx = grid.getContext('2d');
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.fillRect(0, 0, 8, 2);
    ctx.fillRect(0, 0, 2, 8);
    const net = new THREE.Mesh(
      new THREE.PlaneGeometry(width, meshH),
      new THREE.MeshBasicMaterial({
        map: this.canvasTexture(grid, { repeat: [width / 7, meshH / 7], linear: true }),
        transparent: true, alphaTest: 0.2, side: THREE.DoubleSide,
      }),
    );
    net.position.copy(back.position);
    this.world.add(net);
    const tape = (y, h, color) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(width, h, 1.2), this.material(color));
      m.position.set(0, y, 0);
      this.world.add(m);
    };
    tape(top - 1.5, 3, '#ffffff');
    tape(top - meshH, 2, '#dfe6f4');
    // cavi dalla rete ai pali
    for (const s of [-1, 1]) {
      const cable = new THREE.Mesh(new THREE.BoxGeometry(postX - width / 2, 0.8, 0.8), this.material('#8a93a6'));
      cable.position.set(s * (width / 2 + (postX - width / 2) / 2), top - 1, 0);
      this.world.add(cable);
    }
    // antenne a strisce bianche e rosse sopra le righe laterali
    const stripes = document.createElement('canvas');
    stripes.width = 2;
    stripes.height = 10;
    const sc = stripes.getContext('2d');
    for (let k = 0; k < 10; k++) {
      sc.fillStyle = Math.floor(k / 2) % 2 ? '#ffffff' : '#e04a3a';
      sc.fillRect(0, k, 2, 1);
    }
    const antennaMat = new THREE.MeshToonMaterial({ map: this.canvasTexture(stripes) });
    for (const x of [-L.courtW / 2, L.courtW / 2]) {
      const a = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.9, 24, 6), antennaMat);
      a.position.set(x, top + 10, 0);
      this.world.add(a);
    }
  }

  // Cartelloni pubblicitari in fondo al palazzetto.
  buildBoards() {
    const { THREE, L } = this;
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 8;
    const ctx = canvas.getContext('2d');
    const colors = ['#4ef0ff', '#ffd23f', '#ff4fa0', '#7dff6b', '#e04a3a'];
    for (let x = 0, i = 0; x < 128; x += 32, i++) {
      ctx.fillStyle = '#0c0a1c';
      ctx.fillRect(x, 0, 32, 8);
      ctx.fillStyle = colors[i % colors.length];
      ctx.fillRect(x + 3, 2, 10 + ((i * 7) % 14), 4);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(x + 27, 2, 2, 4);
    }
    const h = 16;
    const board = (w, x, z, rotY) => {
      const map = this.canvasTexture(canvas, { repeat: [w / 64, 1] });
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map }));
      m.position.set(x, h / 2, z);
      m.rotation.y = rotY;
      this.world.add(m);
    };
    // in fondo, dietro agli avversari (ai lati, visti di taglio, sarebbero solo righe confuse)
    board(L.W - 40, 0, -L.netY + 20, 0);
  }

  // Spiaggia: il mare continua oltre il fondo del disegno.
  buildSea() {
    const { THREE, L } = this;
    const sea = new THREE.Mesh(new THREE.PlaneGeometry(12000, 6000), new THREE.MeshBasicMaterial({ color: '#1f7ac8' }));
    sea.rotation.x = -Math.PI / 2;
    sea.position.set(0, -0.2, -L.netY - 3000);
    this.world.add(sea);
  }

  // ------------------------------------------------------------------ pallone ed evidenziatori

  // Pallone a spicchi gialli, blu e bianchi, con la sua ombra.
  createBall(radius) {
    const THREE = this.THREE;
    const canvas = document.createElement('canvas');
    canvas.width = 24;
    canvas.height = 12;
    const ctx = canvas.getContext('2d');
    const colors = ['#ffd23f', '#2f6fd6', '#f4f4f4'];
    for (let x = 0; x < 24; x++) {
      for (let y = 0; y < 12; y++) {
        ctx.fillStyle = colors[Math.floor((x + Math.round(Math.sin(y / 2) * 2) + 24) / 4) % 3];
        ctx.fillRect(x, y, 1, 1);
      }
    }
    const ball = new THREE.Mesh(new THREE.SphereGeometry(radius, 16, 12), new THREE.MeshToonMaterial({ map: this.canvasTexture(canvas) }));
    this.world.add(ball);
    const shadow = this.blob(radius, 0.35);
    return { ball, shadow };
  }

  // La metà campo `team` si illumina di giallo. Restituisce un oggetto con alpha (per i tween) e destroy().
  highlight(team) {
    const { THREE, L } = this;
    const mat = new THREE.MeshBasicMaterial({ color: '#ffd23f', transparent: true, opacity: 0.3, depthWrite: false });
    const area = new THREE.Mesh(new THREE.PlaneGeometry(L.courtW, L.half), mat);
    area.rotation.x = -Math.PI / 2;
    area.position.set(0, 0.6, (team === 'away' ? -1 : 1) * (L.half / 2));
    area.renderOrder = 1;
    this.world.add(area);
    const world = this.world;
    return {
      get alpha() {
        return mat.opacity / 0.35;
      },
      set alpha(v) {
        mat.opacity = 0.35 * v;
      },
      destroy() {
        world.remove(area);
        area.geometry.dispose();
        mat.dispose();
      },
    };
  }

  // ------------------------------------------------------------------ disegno

  render() {
    this.renderer.render(this.world, this.camera);
    this.texture.source[0].update();
  }

  destroy() {
    this.world.traverse((o) => {
      o.geometry?.dispose();
      const mats = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
      for (const m of mats) {
        m.map?.dispose();
        m.dispose();
      }
    });
    for (const g of this.geometries.values()) g.dispose();
    for (const m of this.materials.values()) m.dispose();
    this.gradient?.dispose();
    this.outline?.dispose();
    for (const pair of this.faces.values()) {
      pair.normal.dispose();
      pair.flipped.dispose();
    }
    this.world.clear();
    this.renderer.renderLists.dispose();
    if (this.scene.textures.exists(TEXTURE_KEY)) this.scene.textures.remove(TEXTURE_KEY);
  }
}
