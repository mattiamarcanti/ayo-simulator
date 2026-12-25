// Pezzi in comune tra il deserto (desertWorld.js) e la giungla (jungleWorld.js): immagini su canvas, piante a riquadri, strisce
// e muretti lungo la pista, pareti di roccia, granelli che volano attorno alla telecamera e il testone di Ayo a
// cubetti di pietra. `world` è sempre il mondo (KartWorld).
import { AYO_ID, faceTexture } from '../../characters.js';
import { fbm, smooth } from './world.js';

// Come world.instance, ma divise in riquadri di `cell` metri: si disegnano (anche nelle ombre) solo quelli inquadrati.
export function scatter(world, geo, material, matrices, { colors = null, shadow = true, cell = 110 } = {}) {
  const cells = new Map();
  matrices.forEach((m, i) => {
    const key = `${Math.floor(m.elements[12] / cell)},${Math.floor(m.elements[14] / cell)}`;
    if (!cells.has(key)) cells.set(key, []);
    cells.get(key).push(i);
  });
  for (const list of cells.values()) {
    world.instance(geo, material, list.map((i) => matrices[i]), { colors: colors && list.map((i) => colors[i]), shadow });
  }
}

export function image(THREE, w, h, draw) {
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

// Il campione s è nel tratto [a, b] (segmento.punto)? Se a > b il tratto passa dal traguardo.
export function inRange(s, [a, b]) {
  const p = s.seg + s.segAt;
  return a <= b ? p >= a && p <= b : p >= a || p <= b;
}

export const move = (THREE, x, y, z) => new THREE.Matrix4().makeTranslation(x, y, z);

// Striscia di terra lungo la pista, dallo spostamento a (sinistra) a b (destra), alle altezze ya e yb.
export function strip(world, a, b, ya, yb, mat, opts) {
  const m = new world.THREE.Mesh(world.ribbon((s) => world.at(s, a, ya), (s) => world.at(s, b, yb), opts), mat);
  m.receiveShadow = true;
  world.scene.add(m);
  return m;
}

// La stessa striscia a destra e, specchiata, a sinistra.
export function strips(world, a, b, ya, yb, mat, opts) {
  strip(world, a, b, ya, yb, mat, opts);
  strip(world, -b, -a, yb, ya, mat, opts);
}

// Muretto ai due lati: faccia interna con l'immagine, sopra e faccia esterna di un colore. thick = spessore.
export function border(world, { map, height, thick = 0.55, top, outer, vScale = 6, skip }) {
  const THREE = world.THREE;
  const wall = world.track.wallAt;
  const inner = new THREE.MeshStandardMaterial({ map, roughness: 0.9, side: THREE.DoubleSide });
  const topMat = new THREE.MeshStandardMaterial({ color: top, roughness: 0.9, side: THREE.DoubleSide });
  const outMat = new THREE.MeshStandardMaterial({ color: outer, roughness: 0.95, side: THREE.DoubleSide });
  for (const k of [-1, 1]) {
    const add = (a, ya, b, yb, mat, uv) => {
      const m = new THREE.Mesh(world.ribbon((s) => world.at(s, k * a, ya), (s) => world.at(s, k * b, yb), { vScale, skip, uv }), mat);
      m.castShadow = true;
      m.receiveShadow = true;
      world.scene.add(m);
    };
    add(wall, -0.3, wall, height, inner, (v) => [v * -k, 0, v * -k, 1]);
    add(wall, height, wall + thick, height, topMat);
    add(wall + thick, height, wall + thick, -2.5, outMat);
  }
}

// Parete di roccia lungo la pista, dal campione `from` a `to`, sul lato k: sale quasi dritta dal muretto e poi scende
// verso il terreno. color(c, y, disturbo) colora ogni punto.
export function cliff(world, from, to, k, { height, color, material }) {
  const THREE = world.THREE;
  const T = world.track;
  const profile = [[0.7, -0.08], [1.3, 0.3], [2.1, 0.6], [2.8, 0.84], [5, 1], [10, 0.98], [15, 0.7], [21, 0]];
  const rows = Math.round((to - from) / 3.5);
  const cols = profile.length;
  const pos = [];
  const col = [];
  const index = [];
  const c = new THREE.Color();
  for (let j = 0; j <= rows; j++) {
    const s = T.sample(Math.round(from + ((to - from) * j) / rows));
    const ends = smooth(0, 4, j) * smooth(rows, rows - 4, j);
    const H = height * (0.25 + 0.75 * ends) * (0.7 + fbm(j * 0.21 + k * 9, 3.3, 2) * 0.75);
    profile.forEach(([out, up], i) => {
      const n = fbm(j * 0.55 + k * 31, i * 0.9, 3);
      const p = world.at(s, k * (T.wallAt + out + (i > 0 ? n * 2.6 : 0)), up * H + (i > 1 ? (n - 0.5) * 2 : 0));
      const near = T.nearest(p.x, p.z, 40, { gaps: false });
      if (i === cols - 1) p.y = world.groundHeight(p.x, p.z) - 1.5;
      // nelle curve strette la roccia non deve finire sulla pista
      if (i > 0 && near && near.dist < T.wallAt + 0.6) p.y = Math.min(p.y, near.sample.pos.y - 4);
      pos.push(p.x, p.y, p.z);
      color(c, p.y, n);
      col.push(c.r, c.g, c.b);
      if (i < cols - 1 && j < rows) {
        const v = j * cols + i;
        index.push(v, v + 1, v + cols, v + 1, v + cols + 1, v + cols);
      }
    });
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, material);
  m.castShadow = true;
  m.receiveShadow = true;
  world.scene.add(m);
}

// Tunnel ad arco sopra la pista tra due campioni; W = metà larghezza, H = altezza; color(c, i, j) colora i punti.
export function vault(world, from, to, W, H, { color, material, arc = 16, rough = 0.16 }) {
  const THREE = world.THREE;
  const T = world.track;
  const rows = Math.round((to - from) / 3);
  const pos = [];
  const col = [];
  const index = [];
  const c = new THREE.Color();
  for (let j = 0; j <= rows; j++) {
    const s = T.sample(Math.round(from + ((to - from) * j) / rows));
    for (let i = 0; i <= arc; i++) {
      const a = (i / arc) * Math.PI;
      const k = 1 + fbm(i * 0.9 + 3, j * 0.25, 3) * rough;
      const p = world.at(s, -Math.cos(a) * W * k, Math.sin(a) * H * k - 0.7);
      pos.push(p.x, p.y, p.z);
      color(c, i, j);
      col.push(c.r, c.g, c.b);
      if (i < arc && j < rows) {
        const v = j * (arc + 1) + i;
        index.push(v, v + 1, v + arc + 1, v + 1, v + arc + 2, v + arc + 1);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, material);
  m.castShadow = true;
  world.scene.add(m);
  return m;
}

// Granelli che volano attorno alla telecamera (chi esce da una parte rientra dall'altra): sabbia nel vento, polline e
// lucciole. wind = metri al secondo; size = [minima, in più]. Restituisce la funzione da chiamare a ogni fotogramma.
export function drift(world, { count, wind, size, color, alpha = 0.8, sway = 1, box = 44 }) {
  const THREE = world.THREE;
  const pos = new Float32Array(count * 3);
  for (let i = 0; i < pos.length; i++) pos[i] = world.r() * box;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      time: { value: 0 }, cam: { value: new THREE.Vector3() }, scale: { value: 600 }, wind: { value: new THREE.Vector3(...wind) },
      color: { value: new THREE.Color(color) }, alpha: { value: alpha }, sway: { value: sway }, size: { value: new THREE.Vector2(...size) }, box: { value: box },
    },
    vertexShader: `uniform float time; uniform vec3 cam; uniform float scale; uniform vec3 wind; uniform float sway; uniform vec2 size; uniform float box; varying float vA;
      void main() {
        vec3 p = position + wind * time * (0.7 + fract(position.x * 7.3) * 0.6);
        p += vec3(sin(time * 0.9 + position.z), sin(time * 1.3 + position.x) * 0.6, cos(time * 0.7 + position.y)) * sway;
        p = mod(p - cam, box) - box * 0.5;
        vec4 mv = modelViewMatrix * vec4(p + cam, 1.0);
        float d = max(0.5, -mv.z);
        vA = smoothstep(box * 0.5, box * 0.25, length(p)) * smoothstep(1.0, 3.5, d);
        gl_PointSize = clamp((size.x + fract(position.z * 3.1) * size.y) * scale / d, 1.0, 12.0);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `uniform vec3 color; uniform float alpha; varying float vA;
      void main() {
        float a = smoothstep(0.5, 0.15, length(gl_PointCoord - 0.5)) * vA * alpha;
        if (a < 0.02) discard;
        gl_FragColor = vec4(color, a);
      }`,
  });
  const pts = new THREE.Points(g, mat);
  pts.frustumCulled = false;
  pts.renderOrder = 3;
  world.scene.add(pts);
  return () => {
    const u = mat.uniforms;
    u.time.value = world.time;
    u.cam.value.copy(world.camera.position);
    u.scale.value = (world.H * world.pixelRatio) / (2 * Math.tan((world.camera.fov * Math.PI) / 360));
  };
}

// La faccia di Ayo scolpita nella pietra: un blocchetto per ogni pixel del suo disegno, più profondo al centro. Guarda
// verso +Z, i piedi del collo a y = 0, larga `width` metri. stone(c, luce, x, y) sceglie il colore di ogni blocchetto.
export function ayoHead(world, width, stone) {
  const THREE = world.THREE;
  const src = world.phaser.textures.get(faceTexture(world.phaser, AYO_ID)).getSourceImage();
  const { width: w, height: h } = src;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(src, 0, 0);
  const data = ctx.getImageData(0, 0, w, h).data;
  const solid = (x, y) => x >= 0 && y >= 0 && x < w && y < h && data[(y * w + x) * 4 + 3] > 100;
  let [minX, maxX, maxY] = [w, 0, 0];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (!solid(x, y)) continue;
      minX = Math.min(minX, x);
      maxX = Math.max(maxX, x);
      maxY = Math.max(maxY, y);
    }
  }
  const u = width / (maxX - minX + 1);
  const mid = (minX + maxX) / 2;
  const half = (maxX - minX + 1) / 2;
  const parts = [];
  const c = new THREE.Color();
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (!solid(x, y)) continue;
      const o = (y * w + x) * 4;
      const light = (data[o] * 0.3 + data[o + 1] * 0.59 + data[o + 2] * 0.11) / 255;
      // i pixel scuri (occhi, contorni, capelli) sono scavati
      const depth = half * (0.35 + 0.5 * Math.sqrt(Math.max(0, 1 - ((x - mid) / (half + 0.5)) ** 2))) - (light < 0.3 ? 1 : 0);
      stone(c, light, x, y);
      parts.push({ geo: new THREE.BoxGeometry(u, u, depth * 2 * u), color: `#${c.getHexString()}`, matrix: move(THREE, (x - mid) * u, (maxY - y + 0.5) * u, 0) });
    }
  }
  return world.merge(parts);
}
