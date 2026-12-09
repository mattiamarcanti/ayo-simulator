// Il mondo 3D del Circuito di Ayolandia Beach: una laguna tropicale dove si corre con le moto d'acqua.
// Parte da KartWorld (world.js: cielo, luci, cubi, monete, pannelli turbo, palme, tribuna, faro) e cambia:
// - terreno: fondale di sabbia (chiara dove l'acqua è bassa, più scura e con i coralli dove è profonda),
//   l'isola del villaggio in mezzo al percorso, altri isolotti, la costa con le colline della giungla;
// - acqua: turchese e trasparente (si vede il fondale), con le onde vere vicino alla telecamera
//   (waveAt: la stessa formula muove l'acqua nello shader e fa dondolare moto, boe e barche);
// - percorso: un canale d'acqua profonda segnato dalle boe rosse (a sinistra) e verdi (a destra); ai lati
//   l'acqua bassa sopra la sabbia (rallenta) e poi le file di galleggianti arancioni e bianchi (i "muretti");
// - paesaggio: arco di roccia e pontile di legno sopra il percorso, capanne col tetto di paglia,
//   palafitte, bagnini, rete da pallavolo, insegna di Ayolandia, barche a vela, yacht, fenicotteri
//   gonfiabili, delfini che saltano, gabbiani, il vulcano e le isole lontane.
import { KartWorld, fbm, mergeAll, mix, smooth } from './world.js';
import { bannerTexture, checkerTexture, grassTexture, rng, stripesTexture, waterNormalTexture } from './textures.js';

const SKY = { zenith: '#1677e0', horizon: '#a8e8ff', haze: '#e2fbff', ground: '#39c3c4' };
const TERRAIN = { size: 1000, segments: 200, cx: 0, cz: -45 };
const NEAR_WATER = { radius: 110, segments: 110 }; // acqua con le onde vere attorno alla telecamera
const LANE_DEPTH = -3.2; // fondale del canale
const SHALLOW = -0.9; // fondale dell'acqua bassa ai lati

// Isole: [x, z, raggio x, raggio z, altezza della collina]
const ISLANDS = [
  [5, -8, 128, 30, 9], // l'isola del villaggio, in mezzo al percorso
  [-262, -40, 34, 26, 14], // isolotto del faro, a ovest (col pontile)
  [262, -58, 40, 30, 12],
  [70, -222, 46, 22, 8], // a nord, con le palafitte
  [-125, -248, 30, 22, 6],
  [235, -230, 26, 18, 7],
];

// Onde: somma di tre seni (ampiezza totale circa 20 cm). Uguale nello shader dell'acqua (WAVE_GLSL).
export function wave(x, z, t) {
  return 0.09 * Math.sin(0.35 * x + 1.3 * t) + 0.07 * Math.sin(0.27 * z - 1.1 * t + 0.5) + 0.05 * Math.sin(0.5 * (x + z) + 1.9 * t);
}
const WAVE_GLSL = `
  uniform float uTime;
  uniform float uWaves;
  varying vec2 vWXZ;
  float waveH(vec2 p) {
    return 0.09 * sin(0.35 * p.x + 1.3 * uTime) + 0.07 * sin(0.27 * p.y - 1.1 * uTime + 0.5) + 0.05 * sin(0.5 * (p.x + p.y) + 1.9 * uTime);
  }
  vec2 waveG(vec2 p) {
    float c = 0.05 * 0.5 * cos(0.5 * (p.x + p.y) + 1.9 * uTime);
    return vec2(0.09 * 0.35 * cos(0.35 * p.x + 1.3 * uTime) + c, 0.07 * 0.27 * cos(0.27 * p.y - 1.1 * uTime + 0.5) + c);
  }
`;

// Altezza "naturale" (prima di scavare il percorso): fondale, costa a sud con le colline, isole.
function naturalHeight(x, z) {
  let h = -6 + fbm(x * 0.01 + 5, z * 0.01 - 2, 3) * 2.2;
  const coast = 112 + 10 * Math.sin(x * 0.013) + 6 * Math.sin(x * 0.037 + 1.1);
  const land = z - coast;
  const hills = fbm(x * 0.008, z * 0.008 + 3, 4);
  h = Math.max(h, -5 + smooth(-40, 0, land) * 5.6 + smooth(0, 14, land) * 0.6 + smooth(20, 160, land) * (8 + 26 * hills));
  for (const [ix, iz, rx, rz, height] of ISLANDS) {
    const dx = (x - ix) / rx;
    const dz = (z - iz) / rz;
    if (Math.abs(dx) > 1.8 || Math.abs(dz) > 1.8) continue;
    const e = Math.hypot(dx, dz) * (0.85 + fbm(x * 0.03 + ix, z * 0.03 + iz, 2) * 0.3);
    const hi = -5 + smooth(1.35, 0.95, e) * 5.8 + smooth(0.85, 0.15, e) * height * (0.6 + 0.8 * fbm(x * 0.02, z * 0.02 + 7, 3));
    h = Math.max(h, hi);
  }
  return h;
}

export class BeachWorld extends KartWorld {
  skyColors() {
    return SKY;
  }

  waveAt(x, z) {
    return wave(x, z, this.time);
  }

  buildLights() {
    super.buildLights();
    // la luce che sale dal basso è quella dell'acqua turchese
    this.hemi.groundColor.set('#6fc7bd');
    this.hemi.intensity = 0.95;
  }

  // ------------------------------------------------------------------ fondale, isole e costa

  buildTerrain() {
    const THREE = this.THREE;
    const T = this.track;
    const { size, segments, cx, cz } = TERRAIN;
    const n = segments + 1;
    const step = size / segments;
    const x0 = cx - size / 2;
    const z0 = cz - size / 2;
    // distanza dal centro del percorso per ogni vertice
    const dTrack = new Float32Array(n * n).fill(1e9);
    const reach = T.wallAt + 40;
    const r = Math.ceil(reach / step);
    for (const s of T.samples) {
      const gx = Math.round((s.pos.x - x0) / step);
      const gz = Math.round((s.pos.z - z0) / step);
      for (let j = Math.max(0, gz - r); j <= Math.min(segments, gz + r); j++) {
        for (let i = Math.max(0, gx - r); i <= Math.min(segments, gx + r); i++) {
          const k = j * n + i;
          const d = Math.hypot(x0 + i * step - s.pos.x, z0 + j * step - s.pos.z);
          if (d < dTrack[k]) dTrack[k] = d;
        }
      }
    }
    const edge = T.halfWidth + T.curb;
    const heights = new Float32Array(n * n);
    for (let j = 0; j < n; j++) {
      for (let i = 0; i < n; i++) {
        const k = j * n + i;
        const d = dTrack[k];
        let h = naturalHeight(x0 + i * step, z0 + j * step);
        if (d < T.wallAt + 12) {
          // il percorso: canale profondo, poi la sabbia dell'acqua bassa fino ai galleggianti; oltre,
          // il terreno può salire solo piano (spiagge in pendenza, niente isole addosso al percorso)
          const course = mix(LANE_DEPTH, SHALLOW, smooth(edge - 1, edge + 2.5, d));
          const allowed = Math.min(h, SHALLOW + Math.max(0, d - T.wallAt - 2) * 0.15);
          h = d < T.wallAt + 2 ? course : mix(course, allowed, smooth(T.wallAt + 2, T.wallAt + 12, d));
        } else {
          h = Math.min(h, SHALLOW + (d - T.wallAt - 2) * 0.15);
        }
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
        index.push(a, a + n, a + 1, a + 1, a + n, a + n + 1);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setIndex(index);
    g.computeVertexNormals();
    // colori: sabbia bianca sotto l'acqua bassa, poi più scura e verde acqua in profondità, coralli
    // colorati sparsi, sabbia asciutta sulle spiagge, giungla e roccia più in alto
    const normals = g.attributes.normal.array;
    const col = new Float32Array(n * n * 3);
    const c = new THREE.Color();
    const C = (hex) => new THREE.Color(hex);
    const [sandWhite, sandWet, sandDeep, seabed, sandDry, jungleA, jungleB, rock] = [
      C('#f1e2b4'), C('#e2cc95'), C('#8fb49c'), C('#3f8f8c'), C('#f6e7bb'), C('#3fae4a'), C('#2b8a3e'), C('#9b8a72'),
    ];
    const corals = [C('#ff7a9a'), C('#ffa04a'), C('#b77cff'), C('#ffd84a')];
    for (let k = 0; k < n * n; k++) {
      const h = heights[k];
      const x = pos[k * 3];
      const z = pos[k * 3 + 2];
      const ny = normals[k * 3 + 1];
      if (h < -0.15) {
        c.copy(sandWhite).lerp(sandDeep, smooth(-0.6, -3.4, h)).lerp(seabed, smooth(-3.6, -6, h));
        // chiazze di sabbia e alghe
        c.lerp(sandWet, (fbm(x * 0.05, z * 0.05, 2) - 0.5) * 0.6 + 0.1);
        // coralli nell'acqua media, lontano dal canale
        const coral = fbm(x * 0.045 + 11, z * 0.045 - 4, 3);
        if (h < -1.5 && dTrack[k] > T.wallAt + 1 && coral > 0.6) c.lerp(corals[Math.floor(fbm(x * 0.02, z * 0.02, 1) * 4) % 4], smooth(0.6, 0.72, coral) * 0.75);
      } else if (h < 2.4) {
        c.copy(sandWet).lerp(sandDry, smooth(-0.1, 0.6, h));
      } else {
        c.copy(jungleA).lerp(jungleB, fbm(x * 0.03, z * 0.03, 3));
        c.lerp(sandDry, smooth(3.2, 2.4, h));
        c.lerp(rock, smooth(0.82, 0.62, ny));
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
    // oltre il terreno: il fondo del mare aperto
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(4200, 4200), new THREE.MeshBasicMaterial({ color: '#0d5d74' }));
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -7.2;
    this.scene.add(floor);
  }

  // ------------------------------------------------------------------ acqua

  // Due superfici con lo stesso materiale: vicino alla telecamera un disco fitto con le onde vere
  // (spostate nel vertex shader), lontano un piano piatto col buco al posto del disco.
  buildWater() {
    const THREE = this.THREE;
    this.waterLevel = 0;
    this.waterNormal = waterNormalTexture();
    this.waterNormal.repeat.set(220, 220);
    this.waterUniforms = [];
    const material = (far, repeat) => {
      const normal = this.waterNormal.clone();
      normal.repeat.set(repeat, repeat);
      normal.needsUpdate = true;
      const m = new THREE.MeshStandardMaterial({
        color: '#00a6c0', roughness: 0.12, metalness: 0.02, transparent: true, opacity: 0.72,
        normalMap: normal, normalScale: new THREE.Vector2(0.32, 0.32), envMapIntensity: 0.55,
      });
      const uniforms = {
        uTime: { value: 0 }, uWaves: { value: far ? 0 : 1 }, uFar: { value: far ? 1 : 0 },
        uCenter: { value: new THREE.Vector2() }, uRadius: { value: NEAR_WATER.radius },
      };
      this.waterUniforms.push({ uniforms, normal });
      m.onBeforeCompile = (shader) => {
        Object.assign(shader.uniforms, uniforms);
        shader.vertexShader = shader.vertexShader
          .replace('#include <common>', `#include <common>\n${WAVE_GLSL}`)
          .replace('#include <beginnormal_vertex>', `vec4 wpos0 = modelMatrix * vec4(position, 1.0);
            vec2 wg = uWaves * waveG(wpos0.xz);
            vec3 objectNormal = normalize(vec3(-wg.x, 1.0, -wg.y));
            #ifdef USE_TANGENT
              vec3 objectTangent = vec3(tangent.xyz);
            #endif`)
          .replace('#include <begin_vertex>', `vec3 transformed = vec3(position);
            transformed.y += uWaves * waveH(wpos0.xz);
            vWXZ = wpos0.xz;`);
        shader.fragmentShader = shader.fragmentShader
          .replace('#include <common>', `#include <common>
            uniform vec2 uCenter; uniform float uRadius; uniform float uFar; varying vec2 vWXZ;`)
          .replace('void main() {', `void main() {
            float dc = distance(vWXZ, uCenter);
            if (uFar > 0.5 ? dc < uRadius : dc >= uRadius) discard;`);
      };
      m.customProgramCacheKey = () => 'ayo-water';
      return m;
    };
    const farGeo = new THREE.PlaneGeometry(4200, 4200, 1, 1);
    farGeo.rotateX(-Math.PI / 2);
    const far = new THREE.Mesh(farGeo, material(true, 220));
    far.position.set(0, 0, -45);
    far.receiveShadow = true;
    const size = NEAR_WATER.radius * 2 + 8;
    const nearGeo = new THREE.PlaneGeometry(size, size, NEAR_WATER.segments, NEAR_WATER.segments);
    nearGeo.rotateX(-Math.PI / 2);
    const near = new THREE.Mesh(nearGeo, material(false, size / (4200 / 220)));
    near.receiveShadow = true;
    near.frustumCulled = false;
    this.nearStep = size / NEAR_WATER.segments;
    // la mappa delle onde del disco deve combaciare con quella del piano lontano: si sposta con lui
    this.nearRepeat = size / (4200 / 220);
    this.water = far;
    this.nearWater = near;
    this.scene.add(far, near);
  }

  // ------------------------------------------------------------------ boe e galleggianti

  buildRoad() {
    const THREE = this.THREE;
    const T = this.track;
    // galleggianti arancioni e bianchi: un tubo lungo tutto il percorso, per lato
    const tex = floatTexture(THREE);
    for (const side of [-1, 1]) {
      const pts = [];
      for (let i = 0; i < T.n; i += 3) pts.push(this.at(T.sample(i), side * T.wallAt, 0.22));
      const curve = new THREE.CatmullRomCurve3(pts, true, 'centripetal');
      const len = curve.getLength();
      const geo = new THREE.TubeGeometry(curve, Math.round(len / 1.4), 0.42, 8, true);
      const map = tex.clone();
      map.needsUpdate = true;
      map.repeat.set(len / 2.4, 1);
      const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map, roughness: 0.45 }));
      m.castShadow = true;
      m.receiveShadow = true;
      this.scene.add(m);
    }
    // boe del canale: rosse a sinistra, verdi a destra, una ogni 9 m (dondolano sulle onde)
    const parts = [
      { geo: new THREE.SphereGeometry(0.42, 14, 10), color: '#ffffff', matrix: new THREE.Matrix4().makeTranslation(0, 0.18, 0) },
      { geo: new THREE.CylinderGeometry(0.06, 0.06, 0.6, 6), color: '#ffffff', matrix: new THREE.Matrix4().makeTranslation(0, 0.8, 0) },
      { geo: new THREE.ConeGeometry(0.18, 0.3, 10), color: '#ffffff', matrix: new THREE.Matrix4().makeTranslation(0, 1.15, 0) },
    ];
    const geo = this.merge(parts);
    this.buoys = [];
    const lat = T.halfWidth + T.curb * 0.5;
    for (let i = 0; i < T.n; i += 9 / T.spacing) {
      const s = T.sample(Math.round(i));
      for (const side of [-1, 1]) {
        const p = this.at(s, side * lat, 0);
        this.buoys.push({ x: p.x, z: p.z, side, phase: this.r() * 6 });
      }
    }
    const mats = this.buoys.map((b) => this.matrix(b.x, 0, b.z));
    const colors = this.buoys.map((b) => new THREE.Color(b.side < 0 ? '#ff3b3b' : '#22c55e'));
    this.buoyMesh = this.instance(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35, metalness: 0.05 }), mats, { colors });
  }

  // ------------------------------------------------------------------ traguardo

  // Pontone galleggiante a scacchi e arco gonfiabile con lo striscione e le luci del via.
  buildStart() {
    const THREE = this.THREE;
    const T = this.track;
    const s = T.sample(0);
    const hw = T.halfWidth + T.curb;
    const checker = checkerTexture(8);
    checker.repeat.set(hw, 0.5);
    const line = new THREE.Mesh(new THREE.BoxGeometry(hw * 2, 0.3, 1.6), new THREE.MeshStandardMaterial({ map: checker, roughness: 0.7 }));
    line.position.copy(this.at(s, 0, 0.1));
    line.rotation.y = s.heading;
    line.receiveShadow = true;
    this.scene.add(line);
    this.startLine = line;
    // arco gonfiabile a strisce, da galleggiante a galleggiante
    const gate = new THREE.Group();
    const R = T.wallAt + 0.4;
    const arch = new THREE.Mesh(new THREE.TorusGeometry(R, 1.0, 14, 48, Math.PI), new THREE.MeshStandardMaterial({ map: stripesTexture('#ffd23f', '#ff3b6b', 10), roughness: 0.45 }));
    arch.scale.set(1, 0.62, 1);
    arch.castShadow = true;
    gate.add(arch);
    const top = R * 0.62;
    const banner = new THREE.Mesh(new THREE.BoxGeometry(16, 3, 0.5), [
      ...Array(4).fill(new THREE.MeshStandardMaterial({ color: '#1d3b8f', roughness: 0.5 })),
      new THREE.MeshStandardMaterial({ map: bannerTexture('AYOLANDIA BEACH', '#2fb6ff', '#1d5fd0'), roughness: 0.5 }),
      new THREE.MeshStandardMaterial({ map: bannerTexture('AYOLANDIA BEACH', '#2fb6ff', '#1d5fd0'), roughness: 0.5 }),
    ]);
    banner.position.y = top - 2.6;
    banner.castShadow = true;
    gate.add(banner);
    // luci del via sotto lo striscione
    this.startLights = [];
    const box = new THREE.Mesh(new THREE.BoxGeometry(3.6, 1.1, 0.5), new THREE.MeshStandardMaterial({ color: '#22262f', roughness: 0.5 }));
    box.position.y = top - 4.7;
    gate.add(box);
    for (let i = 0; i < 3; i++) {
      const m = new THREE.Mesh(new THREE.SphereGeometry(0.32, 16, 12), new THREE.MeshStandardMaterial({ color: '#331114', emissive: '#000000', roughness: 0.3 }));
      m.position.set((i - 1) * 1.0, top - 4.7, -0.3);
      gate.add(m);
      this.startLights.push(m);
    }
    // due grosse boe che tengono l'arco
    for (const side of [-1, 1]) {
      const b = new THREE.Mesh(new THREE.SphereGeometry(1.6, 20, 14), new THREE.MeshStandardMaterial({ color: '#ff3b6b', roughness: 0.4 }));
      b.scale.set(1, 0.7, 1);
      b.position.set(side * R, 0.2, 0);
      gate.add(b);
    }
    gate.position.copy(this.at(s, 0, 0));
    gate.rotation.y = s.heading;
    // (il toro sta nel piano XY: con rotation.y = heading il suo asse X va di traverso al percorso)
    this.scene.add(gate);
  }

  // ------------------------------------------------------------------ paesaggio

  // Posto sulla terra asciutta, lontano dal percorso.
  land(x, z, clear = 3, min = 0.7, max = 30) {
    const h = this.groundHeight(x, z);
    return h > min && h < max && this.free(x, z, clear, min);
  }

  palmSpots() {
    const r = this.r;
    const spots = [];
    for (let k = 0; k < 6000 && spots.length < 240; k++) {
      const x = -380 + r() * 760;
      const z = -300 + r() * 560;
      const h = this.groundHeight(x, z);
      // soprattutto vicino alle spiagge
      if (h > 0.9 && h < (r() < 0.8 ? 4 : 14) && this.free(x, z, 3)) spots.push([x, z]);
    }
    return spots;
  }

  buildScenery() {
    this.balloons = [];
    this.floaters = [];
    this.buildPalms();
    this.buildJungle();
    this.buildRocks();
    this.buildArch();
    this.buildPier();
    this.buildHuts();
    this.buildVillas();
    const stand = this.buildGrandstand({ side: -1, up: 0.55 });
    this.buildPlatform(stand);
    this.buildBeach(this.umbrellaSpots());
    this.buildLifeguards();
    this.buildVolleyNet();
    this.buildSign();
    this.buildLighthouse(-262, -40);
    this.buildBoats();
    this.buildInflatables();
    this.buildMountains();
    this.buildDolphins();
    this.buildGulls();
  }

  // Alberi della giungla sulle colline e sulle isole più alte.
  buildJungle() {
    const THREE = this.THREE;
    const r = rng(77);
    const trunk = this.merge([{ geo: new THREE.CylinderGeometry(0.3, 0.45, 3.2, 7), color: '#6e4a2c', matrix: new THREE.Matrix4().makeTranslation(0, 1.6, 0) }]);
    const crown = this.merge([
      { geo: new THREE.IcosahedronGeometry(2.6, 1), color: '#ffffff', matrix: new THREE.Matrix4().makeTranslation(0, 4.6, 0) },
      { geo: new THREE.IcosahedronGeometry(1.9, 1), color: '#eeeeee', matrix: new THREE.Matrix4().makeTranslation(1.4, 3.8, 0.6) },
      { geo: new THREE.IcosahedronGeometry(1.8, 1), color: '#e6e6e6', matrix: new THREE.Matrix4().makeTranslation(-1.3, 3.9, -0.5) },
    ]);
    const spots = [];
    for (let k = 0; k < 5000 && spots.length < 320; k++) {
      const x = -480 + r() * 960;
      const z = -300 + r() * 700;
      if (this.land(x, z, 6, 3.2, 60)) spots.push([x, z]);
    }
    const mats = spots.map(([x, z]) => this.matrix(x, this.groundHeight(x, z) - 0.3, z, r() * 6.28, 0.9 + r() * 0.8));
    const greens = ['#2f9e44', '#37b24d', '#2b8a3e', '#51cf66', '#40a060'];
    this.instance(trunk, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }), mats);
    this.instance(crown, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, flatShading: true }), mats, {
      colors: spots.map(() => new THREE.Color(greens[Math.floor(r() * greens.length)])),
    });
  }

  // Rocce ruvide (icosaedri deformati), con i colori dei vertici.
  rockGeo(radius, seed, detail = 1) {
    const THREE = this.THREE;
    const g = new THREE.IcosahedronGeometry(radius, detail);
    const p = g.attributes.position;
    const col = new Float32Array(p.count * 3);
    const c = new THREE.Color();
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i);
      const y = p.getY(i);
      const z = p.getZ(i);
      const k = 0.8 + fbm(x * 0.4 + seed, y * 0.4 + z * 0.3, 3) * 0.45;
      p.setXYZ(i, x * k, y * k, z * k);
      c.set('#b8936a').lerp(new THREE.Color('#7d6a55'), fbm(x * 0.3, y * 0.3 + seed, 2));
      col[i * 3] = c.r;
      col[i * 3 + 1] = c.g;
      col[i * 3 + 2] = c.b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.computeVertexNormals();
    return g;
  }

  // Arco di roccia sopra il percorso: due piloni di massi e l'arco in cima, con un po' di verde.
  buildArch() {
    const THREE = this.THREE;
    const T = this.track;
    const at = T.def.scenery.arch;
    const s = T.sample(Math.round(T.indexAt(at.seg, at.at)));
    const R = T.wallAt + 4;
    const geos = [];
    const add = (g, x, y, z, sx = 1, sy = 1, sz = 1, ry = 0) => {
      g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, 0)), new THREE.Vector3(sx, sy, sz)));
      geos.push(g.index ? g.toNonIndexed() : g);
    };
    // l'arco: un mezzo toro schiacciato, con la superficie bitorzoluta
    const torus = new THREE.TorusGeometry(R, 3.4, 10, 36, Math.PI);
    const p = torus.attributes.position;
    const col = new Float32Array(p.count * 3);
    const c = new THREE.Color();
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i);
      const y = p.getY(i);
      const z = p.getZ(i);
      const k = 1 + (fbm(x * 0.15 + 3, y * 0.15 + z * 0.2, 3) - 0.5) * 0.35;
      p.setXYZ(i, x, y * k, z * k);
      c.set('#c49a6c').lerp(new THREE.Color('#8a7058'), fbm(x * 0.1, y * 0.1, 2));
      // erba in cima
      if (y > R + 2.6) c.lerp(new THREE.Color('#5cb85c'), smooth(R + 2.6, R + 3.3, y) * 0.8);
      col[i * 3] = c.r;
      col[i * 3 + 1] = c.g;
      col[i * 3 + 2] = c.b;
    }
    torus.setAttribute('color', new THREE.BufferAttribute(col, 3));
    torus.computeVertexNormals();
    add(torus, 0, -1, 0, 1, 0.62, 1.2);
    // piedi dell'arco: massi grossi nell'acqua
    for (const side of [-1, 1]) {
      add(this.rockGeo(4.5, side * 3), side * (R + 0.5), 0.5, 0, 1.2, 1.1, 1.5);
      add(this.rockGeo(3, side * 7), side * (R + 3.5), -0.5, 3, 1, 0.8, 1);
      add(this.rockGeo(2.4, side * 9), side * (R + 2), 0, -4, 1, 0.7, 1);
    }
    const parts = geos.map((g) => {
      for (const key of Object.keys(g.attributes)) if (!['position', 'normal', 'color'].includes(key)) g.deleteAttribute(key);
      if (!g.attributes.color) {
        const arr = new Float32Array(g.attributes.position.count * 3).fill(0.6);
        g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
      }
      return g;
    });
    const mesh = new THREE.Mesh(mergeAll(THREE, parts), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, flatShading: true }));
    mesh.position.copy(this.at(s, 0, 0));
    mesh.rotation.y = s.heading;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    this.scene.add(mesh);
  }

  // Pontile di legno che attraversa il percorso (dall'isola del villaggio all'isolotto del faro): passerella
  // alta sopra il canale, pali nell'acqua solo fuori dai galleggianti, ringhiere e lanterne.
  buildPier() {
    const THREE = this.THREE;
    const T = this.track;
    const at = T.def.scenery.pier;
    const s = T.sample(Math.round(T.indexAt(at.seg, at.at)));
    const from = -62;
    const to = 58;
    const len = to - from;
    const deckY = 4.4;
    const wood = [];
    const dark = [];
    // la passerella va di traverso al percorso: asse x del gruppo = destra della pista
    wood.push({ geo: new THREE.BoxGeometry(len, 0.35, 4), color: '#b98552', matrix: new THREE.Matrix4().makeTranslation((from + to) / 2, deckY, 0) });
    // assi del pavimento
    for (let x = from; x < to; x += 1.2) wood.push({ geo: new THREE.BoxGeometry(0.12, 0.05, 4.02), color: '#8f6238', matrix: new THREE.Matrix4().makeTranslation(x, deckY + 0.19, 0) });
    // travi sotto la campata sopra il canale
    for (const z of [-1.8, 1.8]) dark.push({ geo: new THREE.BoxGeometry(2 * (T.wallAt + 2), 0.9, 0.35), color: '#7a5230', matrix: new THREE.Matrix4().makeTranslation(0, deckY - 0.6, z) });
    // ringhiere e pali
    for (const z of [-1.9, 1.9]) {
      wood.push({ geo: new THREE.BoxGeometry(len, 0.12, 0.12), color: '#d9a76c', matrix: new THREE.Matrix4().makeTranslation((from + to) / 2, deckY + 1.1, z) });
      for (let x = from; x <= to; x += 3) wood.push({ geo: new THREE.BoxGeometry(0.14, 1.1, 0.14), color: '#c48f58', matrix: new THREE.Matrix4().makeTranslation(x, deckY + 0.55, z) });
    }
    for (let x = from; x <= to; x += 5) {
      if (Math.abs(x) < T.wallAt + 1.5) continue;
      for (const z of [-1.7, 1.7]) dark.push({ geo: new THREE.CylinderGeometry(0.22, 0.26, deckY + 7, 8), color: '#6b4a2b', matrix: new THREE.Matrix4().makeTranslation(x, (deckY - 7) / 2, z) });
    }
    // lanterne colorate
    const lamps = [];
    for (let x = from + 4; x < to; x += 9) lamps.push({ geo: new THREE.SphereGeometry(0.28, 10, 8), color: ['#ffd23f', '#ff6b9a', '#3fc8ff'][Math.abs(Math.round(x / 9)) % 3], matrix: new THREE.Matrix4().makeTranslation(x, deckY + 1.5, 1.9) });
    const group = new THREE.Group();
    const m1 = new THREE.Mesh(this.merge([...wood, ...dark]), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }));
    const m2 = new THREE.Mesh(this.merge(lamps), new THREE.MeshStandardMaterial({ vertexColors: true, emissive: '#ffbb66', emissiveIntensity: 0.35, roughness: 0.4 }));
    m1.castShadow = true;
    m1.receiveShadow = true;
    group.add(m1, m2);
    group.position.copy(this.at(s, 0, 0));
    // asse x del gruppo verso la destra della pista
    group.rotation.y = Math.atan2(-s.right.z, s.right.x);
    this.scene.add(group);
  }

  // Capanne col tetto di paglia sull'isola del villaggio e sulla costa.
  buildHuts() {
    const THREE = this.THREE;
    const r = rng(31);
    const parts = [];
    const placed = [];
    for (let k = 0; k < 4000 && placed.length < 22; k++) {
      const x = -330 + r() * 660;
      const z = -60 + r() * 260;
      if (!this.land(x, z, 8, 1.1, 6)) continue;
      if (placed.some(([px, pz]) => Math.hypot(px - x, pz - z) < 14)) continue;
      placed.push([x, z]);
      const y = this.groundHeight(x, z) - 0.3;
      const rot = r() * 6.28;
      const w = 4 + r() * 2;
      const base = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, rot, 0)), new THREE.Vector3(1, 1, 1));
      const put = (geo, color, mx) => parts.push({ geo, color, matrix: mx.premultiply(base) });
      put(new THREE.BoxGeometry(w, 0.4, w), '#a87a4c', new THREE.Matrix4().makeTranslation(0, 0.5, 0));
      put(new THREE.BoxGeometry(w - 0.6, 2.4, w - 0.6), ['#f1d9b0', '#e7c48f', '#f6e3c4'][k % 3], new THREE.Matrix4().makeTranslation(0, 1.9, 0));
      put(new THREE.BoxGeometry(0.9, 1.6, 0.1), '#5a3a22', new THREE.Matrix4().makeTranslation(0, 1.5, (w - 0.6) / 2 + 0.03));
      put(new THREE.ConeGeometry(w * 0.85, 2.4, 4), '#d6b06a', new THREE.Matrix4().makeRotationY(Math.PI / 4).premultiply(new THREE.Matrix4().makeTranslation(0, 4.25, 0)));
      put(new THREE.ConeGeometry(w * 0.88, 0.5, 4), '#b8914d', new THREE.Matrix4().makeRotationY(Math.PI / 4).premultiply(new THREE.Matrix4().makeTranslation(0, 3.2, 0)));
    }
    if (!parts.length) return;
    const mesh = new THREE.Mesh(this.merge(parts), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, flatShading: true }));
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    this.scene.add(mesh);
  }

  // Palafitte sull'acqua, in fila lungo una passerella, a nord del percorso.
  buildVillas() {
    const THREE = this.THREE;
    const parts = [];
    const deckY = 1.6;
    const z0 = -160;
    const walk = { from: 28, to: 165 };
    parts.push({ geo: new THREE.BoxGeometry(walk.to - walk.from, 0.25, 2.2), color: '#b98552', matrix: new THREE.Matrix4().makeTranslation((walk.from + walk.to) / 2, deckY, z0) });
    // passerella verso l'isolotto a nord
    parts.push({ geo: new THREE.BoxGeometry(2.2, 0.25, 44), color: '#b98552', matrix: new THREE.Matrix4().makeTranslation(70, deckY, z0 - 22) });
    for (let x = walk.from; x <= walk.to; x += 6) parts.push({ geo: new THREE.CylinderGeometry(0.15, 0.15, 7, 6), color: '#6b4a2b', matrix: new THREE.Matrix4().makeTranslation(x, deckY - 3.5, z0) });
    for (let x = walk.from + 8; x < walk.to; x += 22) {
      const cz = z0 - 9;
      parts.push({ geo: new THREE.BoxGeometry(9, 0.3, 9), color: '#a87a4c', matrix: new THREE.Matrix4().makeTranslation(x, deckY, cz) });
      parts.push({ geo: new THREE.BoxGeometry(2, 0.25, 4), color: '#b98552', matrix: new THREE.Matrix4().makeTranslation(x, deckY, z0 - 3) });
      for (const dx of [-4, 4]) {
        for (const dz of [-4, 4]) parts.push({ geo: new THREE.CylinderGeometry(0.2, 0.2, 8, 6), color: '#6b4a2b', matrix: new THREE.Matrix4().makeTranslation(x + dx, deckY - 4, cz + dz) });
      }
      parts.push({ geo: new THREE.BoxGeometry(6, 2.8, 6), color: '#f4e2c2', matrix: new THREE.Matrix4().makeTranslation(x, deckY + 1.55, cz - 0.5) });
      parts.push({ geo: new THREE.BoxGeometry(2.4, 1.2, 0.08), color: '#5fb8d8', matrix: new THREE.Matrix4().makeTranslation(x, deckY + 1.8, cz + 2.52) });
      parts.push({ geo: new THREE.ConeGeometry(5.6, 3, 4), color: '#d6b06a', matrix: new THREE.Matrix4().makeRotationY(Math.PI / 4).premultiply(new THREE.Matrix4().makeTranslation(x, deckY + 4.4, cz - 0.5)) });
      // scaletta e lettino
      parts.push({ geo: new THREE.BoxGeometry(0.8, 0.12, 2), color: '#ffffff', matrix: new THREE.Matrix4().makeTranslation(x + 3, deckY + 0.3, cz + 3) });
    }
    const mesh = new THREE.Mesh(this.merge(parts), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, flatShading: true }));
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    this.scene.add(mesh);
  }

  // Piattaforma di legno su pali sotto la tribuna (che sta sull'acqua bassa).
  buildPlatform(stand) {
    const THREE = this.THREE;
    if (!stand) return;
    const parts = [{ geo: new THREE.BoxGeometry(50, 0.6, 16), color: '#b98552', matrix: new THREE.Matrix4().makeTranslation(0, 0.25, -5) }];
    for (let x = -24; x <= 24; x += 6) {
      for (const z of [2.5, -12.5]) parts.push({ geo: new THREE.CylinderGeometry(0.25, 0.25, 4, 6), color: '#6b4a2b', matrix: new THREE.Matrix4().makeTranslation(x, -1.6, z) });
    }
    const mesh = new THREE.Mesh(this.merge(parts), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }));
    mesh.position.copy(stand.position);
    mesh.position.y = 0;
    mesh.rotation.y = stand.rotation.y;
    mesh.receiveShadow = true;
    this.scene.add(mesh);
  }

  umbrellaSpots() {
    const r = rng(12);
    const spots = [];
    for (let k = 0; k < 4000 && spots.length < 70; k++) {
      const x = -320 + r() * 640;
      const z = -60 + r() * 240;
      const h = this.groundHeight(x, z);
      if (h > 0.7 && h < 1.8 && this.free(x, z, 3, 0.6) && !spots.some(([a, b]) => Math.hypot(a - x, b - z) < 6)) spots.push([x, z]);
    }
    return spots;
  }

  // Torrette dei bagnini sulla spiaggia della costa.
  buildLifeguards() {
    const THREE = this.THREE;
    const r = rng(5);
    const parts = [];
    let count = 0;
    for (let k = 0; k < 3000 && count < 4; k++) {
      const x = -260 + r() * 520;
      const z = 100 + r() * 30;
      const h = this.groundHeight(x, z);
      if (h < 0.8 || h > 2 || !this.free(x, z, 6)) continue;
      count += 1;
      const y = h - 0.2;
      for (const dx of [-0.9, 0.9]) {
        for (const dz of [-0.9, 0.9]) parts.push({ geo: new THREE.CylinderGeometry(0.09, 0.09, 3, 6), color: '#f4f4f4', matrix: new THREE.Matrix4().makeTranslation(x + dx, y + 1.5, z + dz) });
      }
      parts.push({ geo: new THREE.BoxGeometry(2.4, 0.2, 2.4), color: '#e8e2d0', matrix: new THREE.Matrix4().makeTranslation(x, y + 3, z) });
      parts.push({ geo: new THREE.BoxGeometry(2, 1.6, 2), color: '#ff4f5a', matrix: new THREE.Matrix4().makeTranslation(x, y + 3.9, z) });
      parts.push({ geo: new THREE.BoxGeometry(2.6, 0.2, 2.6), color: '#ffffff', matrix: new THREE.Matrix4().makeTranslation(x, y + 4.8, z) });
      parts.push({ geo: new THREE.BoxGeometry(1.2, 0.8, 0.1), color: '#ffffff', matrix: new THREE.Matrix4().makeTranslation(x, y + 4, z - 1.02) });
    }
    if (!parts.length) return;
    const mesh = new THREE.Mesh(this.merge(parts), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 }));
    mesh.castShadow = true;
    this.scene.add(mesh);
  }

  // Rete da pallavolo sulla spiaggia dell'isola (un saluto ad Ayo Volley).
  buildVolleyNet() {
    const THREE = this.THREE;
    const r = rng(8);
    for (let k = 0; k < 3000; k++) {
      const x = -100 + r() * 200;
      const z = -40 + r() * 70;
      const h = this.groundHeight(x, z);
      if (h < 0.9 || h > 2 || !this.free(x, z, 10) || !this.free(x + 5, z, 10) || !this.free(x - 5, z, 10)) continue;
      const g = new THREE.Group();
      for (const dx of [-4.5, 4.5]) {
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 2.6, 8), new THREE.MeshStandardMaterial({ color: '#f4f4f4', roughness: 0.4 }));
        pole.position.set(dx, 1.3, 0);
        pole.castShadow = true;
        g.add(pole);
      }
      const net = new THREE.Mesh(new THREE.PlaneGeometry(9, 1, 1, 1), new THREE.MeshStandardMaterial({ map: netTexture(THREE), transparent: true, side: THREE.DoubleSide, alphaTest: 0.3 }));
      net.position.y = 2.0;
      g.add(net);
      const ball = new THREE.Mesh(new THREE.SphereGeometry(0.22, 14, 10), new THREE.MeshStandardMaterial({ map: stripesTexture('#ffd23f', '#2f6fd6', 3), roughness: 0.5 }));
      ball.position.set(2, 0.22, 2.5);
      g.add(ball);
      g.position.set(x, h - 0.05, z);
      g.rotation.y = r() * Math.PI;
      this.scene.add(g);
      return;
    }
  }

  // Insegna "AYOLANDIA" sulla collina dell'isola del villaggio.
  buildSign() {
    const THREE = this.THREE;
    const [cx, cz] = ISLANDS[0];
    let best = null;
    for (let x = cx - 60; x <= cx + 60; x += 4) {
      for (let z = cz - 15; z <= cz + 15; z += 3) {
        const h = this.groundHeight(x, z);
        if (!best || h > best.h) best = { x, z, h };
      }
    }
    const tex = signTexture(THREE);
    const g = new THREE.Group();
    const board = new THREE.Mesh(new THREE.PlaneGeometry(26, 6.5), new THREE.MeshStandardMaterial({ map: tex, transparent: true, alphaTest: 0.2, side: THREE.DoubleSide, roughness: 0.6 }));
    board.position.y = 6;
    board.castShadow = true;
    g.add(board);
    for (const dx of [-10, 0, 10]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.25, 6, 6), new THREE.MeshStandardMaterial({ color: '#6b4a2b' }));
      post.position.set(dx, 3, -0.3);
      g.add(post);
    }
    g.position.set(best.x, best.h - 0.5, best.z);
    // girata verso il rettilineo d'arrivo (a sud)
    g.rotation.y = 0;
    this.scene.add(g);
  }

  // Barche a vela e uno yacht, ancorati in acqua aperta (dondolano).
  buildBoats() {
    const THREE = this.THREE;
    const r = rng(41);
    const spots = [[-60, -270], [140, -300], [320, 40], [-330, 60], [250, 150], [-200, 170], [10, -330], [330, -150]];
    const sailColors = ['#ffffff', '#ff6b6b', '#ffd23f', '#3fc8ff'];
    spots.forEach(([x, z], i) => {
      if (this.groundHeight(x, z) > -1.5) return;
      const near = this.track.nearest(x, z, this.track.wallAt + 25);
      if (near) return;
      const g = new THREE.Group();
      if (i === 2) {
        // yacht bianco
        const hull = new THREE.Mesh(new THREE.CapsuleGeometry(2.2, 12, 6, 12), new THREE.MeshStandardMaterial({ color: '#f8f8fa', roughness: 0.3 }));
        hull.rotation.x = Math.PI / 2;
        hull.scale.set(1, 1, 0.5);
        hull.position.y = 0.4;
        const cabin = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.6, 7), new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.3 }));
        cabin.position.set(0, 2, -1);
        const glass = new THREE.Mesh(new THREE.BoxGeometry(3.3, 0.6, 6), new THREE.MeshStandardMaterial({ color: '#1d2a44', roughness: 0.1, metalness: 0.5 }));
        glass.position.set(0, 2.2, -1);
        const top = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1, 3.6), new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.3 }));
        top.position.set(0, 3.2, -1.5);
        g.add(hull, cabin, glass, top);
      } else {
        const hull = new THREE.Mesh(new THREE.CapsuleGeometry(1, 4.5, 6, 10), new THREE.MeshStandardMaterial({ color: i % 2 ? '#ffffff' : '#2f6fd6', roughness: 0.4 }));
        hull.rotation.x = Math.PI / 2;
        hull.scale.set(1, 1, 0.45);
        hull.position.y = 0.2;
        const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 9, 6), new THREE.MeshStandardMaterial({ color: '#dddddd' }));
        mast.position.y = 4.8;
        const shape = new THREE.Shape();
        shape.moveTo(0, 0);
        shape.lineTo(0, 7.5);
        shape.lineTo(3.2, 0.2);
        shape.closePath();
        const sail = new THREE.Mesh(new THREE.ShapeGeometry(shape), new THREE.MeshStandardMaterial({ color: sailColors[i % sailColors.length], side: THREE.DoubleSide, roughness: 0.7 }));
        sail.position.set(0, 1, 0.1);
        sail.rotation.y = -Math.PI / 2;
        g.add(hull, mast, sail);
      }
      g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
      g.position.set(x, 0, z);
      g.rotation.y = r() * 6.28;
      this.scene.add(g);
      this.floaters.push({ g, phase: r() * 6, roll: 0.05, base: 0 });
    });
  }

  // Fenicotteri e ciambelle gonfiabili che galleggiano vicino al percorso (fuori dai galleggianti).
  buildInflatables() {
    const THREE = this.THREE;
    const T = this.track;
    const r = rng(19);
    const pink = new THREE.MeshStandardMaterial({ color: '#ff8fc0', roughness: 0.35 });
    const beak = new THREE.MeshStandardMaterial({ color: '#2b2b33', roughness: 0.5 });
    const ringColors = ['#ffd23f', '#3fc8ff', '#ff6b6b', '#7dff8a'];
    const at = [0.12, 0.3, 0.47, 0.63, 0.8, 0.93];
    at.forEach((u, i) => {
      const s = T.sample(Math.round(u * T.n));
      const side = i % 2 ? 1 : -1;
      const p = this.at(s, side * (T.wallAt + 7 + r() * 6), 0);
      if (this.groundHeight(p.x, p.z) > -0.3) return;
      const g = new THREE.Group();
      if (i % 3 === 0) {
        // fenicottero: ciambella, collo curvo e testa
        const ring = new THREE.Mesh(new THREE.TorusGeometry(1.1, 0.5, 12, 24), pink);
        ring.rotation.x = Math.PI / 2;
        const path = new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0.3, 1.1), new THREE.Vector3(0, 1.6, 1.3), new THREE.Vector3(0, 2.6, 0.9), new THREE.Vector3(0, 2.9, 1.4)]);
        const neck = new THREE.Mesh(new THREE.TubeGeometry(path, 16, 0.22, 8), pink);
        const head = new THREE.Mesh(new THREE.SphereGeometry(0.35, 12, 10), pink);
        head.position.set(0, 2.95, 1.45);
        const bill = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.45, 8), beak);
        bill.position.set(0, 2.8, 1.85);
        bill.rotation.x = 2;
        g.add(ring, neck, head, bill);
      } else {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.9, 0.4, 12, 24), new THREE.MeshStandardMaterial({ map: stripesTexture(ringColors[i % 4], '#ffffff', 4), roughness: 0.35 }));
        ring.rotation.x = Math.PI / 2;
        g.add(ring);
      }
      g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
      g.position.copy(p);
      g.rotation.y = r() * 6.28;
      this.scene.add(g);
      this.floaters.push({ g, phase: r() * 6, roll: 0.12, base: 0.25, spin: (r() - 0.5) * 0.2 });
    });
  }

  // Il vulcano e le isole lontane a nord, le montagne verdi dietro la costa a sud.
  buildMountains() {
    const THREE = this.THREE;
    const r = rng(99);
    const haze = new THREE.Color(this.colors.horizon);
    const parts = [];
    // `top` = raggio della cima (0 = a punta; il vulcano ha la cima tagliata, col cratere)
    const cone = (x, z, rad, h, top = 0, seed = 0) => {
      const geo = new THREE.CylinderGeometry(rad * top, rad, h, 32, 8, true);
      const p = geo.attributes.position;
      const colors = new Float32Array(p.count * 3);
      const green = new THREE.Color('#3d8f4e').lerp(haze, 0.35);
      const rockC = new THREE.Color('#7b6a5c').lerp(haze, 0.3);
      const c = new THREE.Color();
      for (let v = 0; v < p.count; v++) {
        const t = (p.getY(v) + h / 2) / h;
        const k = 1 + (fbm(p.getX(v) * 0.01 + seed, p.getZ(v) * 0.01, 3) - 0.5) * 0.4 * (1 - t);
        p.setXYZ(v, p.getX(v) * k, p.getY(v), p.getZ(v) * k);
        c.copy(green).lerp(rockC, smooth(top ? 0.35 : 0.55, top ? 0.7 : 0.85, t + (fbm(p.getX(v) * 0.02, seed, 2) - 0.5) * 0.2));
        colors[v * 3] = c.r;
        colors[v * 3 + 1] = c.g;
        colors[v * 3 + 2] = c.b;
      }
      geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      geo.computeVertexNormals();
      geo.translate(x, h / 2 - 20, z);
      parts.push(geo.toNonIndexed());
    };
    // il vulcano
    cone(-160, -820, 330, 300, 0.14, 1);
    // isole lontane a nord, est e ovest
    for (let i = 0; i < 9; i++) {
      const a = -Math.PI * 0.85 + (i / 8) * Math.PI * 1.1 + (r() - 0.5) * 0.2;
      const d = 760 + r() * 380;
      if (Math.abs(a + 0.15) < 0.25) continue; // lì c'è il vulcano
      cone(Math.sin(a) * d, -45 - Math.cos(a) * d, 120 + r() * 140, 40 + r() * 90, 0, i);
    }
    // montagne verdi dietro la costa
    for (let i = 0; i < 9; i++) {
      const x = -900 + i * 225 + (r() - 0.5) * 80;
      cone(x, 560 + r() * 220, 220 + r() * 120, 120 + r() * 140, 0, 20 + i);
    }
    const mesh = new THREE.Mesh(mergeAll(THREE, parts), new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, side: THREE.DoubleSide }));
    this.scene.add(mesh);
    // fumo del vulcano: qualche nuvoletta grigia
    this.smoke = [];
    for (let i = 0; i < 5; i++) {
      const m = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8), new THREE.MeshLambertMaterial({ color: '#d8dde4', transparent: true, opacity: 0.75 }));
      this.scene.add(m);
      this.smoke.push({ m, phase: i / 5 });
    }
  }

  // Delfini che saltano ogni tanto fuori dai galleggianti, vicino al giocatore.
  buildDolphins() {
    const THREE = this.THREE;
    const parts = [
      { geo: new THREE.CapsuleGeometry(0.45, 1.6, 6, 12), color: '#7d93ad', matrix: new THREE.Matrix4().makeRotationX(Math.PI / 2) },
      { geo: new THREE.CapsuleGeometry(0.42, 1.2, 6, 10), color: '#e8eef4', matrix: new THREE.Matrix4().makeRotationX(Math.PI / 2).premultiply(new THREE.Matrix4().makeTranslation(0, -0.12, 0.1)) },
      { geo: new THREE.ConeGeometry(0.16, 0.6, 8), color: '#7d93ad', matrix: new THREE.Matrix4().makeRotationX(Math.PI / 2).premultiply(new THREE.Matrix4().makeTranslation(0, -0.05, 1.5)) },
      { geo: new THREE.ConeGeometry(0.28, 0.7, 4), color: '#6b819b', matrix: new THREE.Matrix4().makeRotationX(-0.4).premultiply(new THREE.Matrix4().makeTranslation(0, 0.6, -0.1)) },
      { geo: new THREE.BoxGeometry(1.2, 0.08, 0.4), color: '#6b819b', matrix: new THREE.Matrix4().makeTranslation(0, 0, -1.3) },
    ];
    const geo = this.merge(parts);
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.3, metalness: 0.1 });
    this.dolphins = [0, 1, 2].map((i) => {
      const m = new THREE.Mesh(geo, mat);
      m.castShadow = true;
      m.visible = false;
      this.scene.add(m);
      return { m, t: -1 - i * 2.5, dur: 1.4, from: new THREE.Vector3(), dir: new THREE.Vector3() };
    });
  }

  // Gabbiani che girano in tondo nel cielo, sbattendo le ali.
  buildGulls() {
    const THREE = this.THREE;
    const r = rng(3);
    const wing = new THREE.BoxGeometry(1.1, 0.05, 0.35);
    wing.translate(0.55, 0, 0);
    const mat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.7 });
    const body = new THREE.CapsuleGeometry(0.12, 0.5, 4, 6);
    body.rotateX(Math.PI / 2);
    this.gulls = Array.from({ length: 9 }, () => {
      const g = new THREE.Group();
      const b = new THREE.Mesh(body, mat);
      const l = new THREE.Mesh(wing, mat);
      const rw = new THREE.Mesh(wing, mat);
      rw.scale.x = -1;
      g.add(b, l, rw);
      this.scene.add(g);
      return {
        g, l, rw, cx: -150 + r() * 300, cz: -150 + r() * 220, rad: 30 + r() * 50, y: 22 + r() * 18, speed: (0.15 + r() * 0.15) * (r() < 0.5 ? -1 : 1), phase: r() * 6,
      };
    });
  }

  // ------------------------------------------------------------------ ogni fotogramma

  update(dt, focus) {
    super.update(dt, focus);
    const THREE = this.THREE;
    const t = this.time;
    const cam = this.camera.position;
    // acqua: il disco con le onde segue la telecamera (a passi di una cella, così le onde non "scivolano")
    const step = this.nearStep;
    const cx = Math.round(cam.x / step) * step;
    const cz = Math.round(cam.z / step) * step;
    this.nearWater.position.set(cx, 0, cz);
    for (const { uniforms, normal } of this.waterUniforms) {
      uniforms.uTime.value = t;
      uniforms.uCenter.value.set(cx, cz);
      normal.offset.set(t * 0.004, t * 0.006);
    }
    // la mappa delle onde del disco deve combaciare con quella del piano lontano (stessa densità,
    // spostamento calcolato dalle coordinate delle due superfici: uv * repeat + offset)
    const F = 4200;
    const R = 220;
    const r = this.nearRepeat;
    const nearNormal = this.waterUniforms[1].normal;
    nearNormal.offset.set(t * 0.004 + (R * cx) / F + R / 2 - r / 2, t * 0.006 + R / 2 - (R * (cz + 45)) / F - r / 2);
    // boe che dondolano (solo quelle vicine si aggiornano)
    const m = this._bm ?? (this._bm = new THREE.Matrix4());
    const q = this._bq ?? (this._bq = new THREE.Quaternion());
    const e = this._be ?? (this._be = new THREE.Euler());
    const v = this._bv ?? (this._bv = new THREE.Vector3());
    const one = this._b1 ?? (this._b1 = new THREE.Vector3(1, 1, 1));
    this.buoys.forEach((b, i) => {
      if ((b.x - cam.x) ** 2 + (b.z - cam.z) ** 2 > 90 * 90) return;
      e.set(Math.sin(t * 1.7 + b.phase) * 0.12, 0, Math.cos(t * 1.3 + b.phase) * 0.12);
      q.setFromEuler(e);
      v.set(b.x, wave(b.x, b.z, t), b.z);
      m.compose(v, q, one);
      this.buoyMesh.setMatrixAt(i, m);
    });
    this.buoyMesh.instanceMatrix.needsUpdate = true;
    // barche e gonfiabili
    for (const f of this.floaters) {
      const p = f.g.position;
      p.y = f.base + wave(p.x, p.z, t) * 1.2;
      f.g.rotation.x = Math.sin(t * 1.1 + f.phase) * f.roll;
      f.g.rotation.z = Math.cos(t * 0.9 + f.phase) * f.roll;
      if (f.spin) f.g.rotation.y += f.spin * dt;
    }
    this.updateDolphins(dt, focus);
    // gabbiani
    for (const g of this.gulls) {
      const a = t * g.speed + g.phase;
      g.g.position.set(g.cx + Math.cos(a) * g.rad, g.y + Math.sin(t * 0.7 + g.phase) * 2, g.cz + Math.sin(a) * g.rad);
      g.g.rotation.y = -a + (g.speed > 0 ? 0 : Math.PI);
      g.g.rotation.z = (g.speed > 0 ? -1 : 1) * 0.25;
      const flap = Math.sin(t * 9 + g.phase) * 0.5;
      g.l.rotation.z = flap;
      g.rw.rotation.z = -flap;
    }
    // fumo del vulcano
    for (const s of this.smoke) {
      const u = (t * 0.04 + s.phase) % 1;
      s.m.position.set(-160 + u * 60, 290 + u * 120, -820 + u * 20);
      s.m.scale.setScalar(18 + u * 40);
      s.m.material.opacity = 0.7 * (1 - u);
    }
  }

  // Un delfino salta (arco di 1,4 s) in un punto a caso dell'acqua aperta, davanti al giocatore.
  updateDolphins(dt, focus) {
    const T = this.track;
    for (const d of this.dolphins) {
      d.t += dt;
      if (d.t < 0) continue;
      if (d.t > d.dur) {
        // nuovo salto: tra 2 e 7 secondi, a 30-70 m dal giocatore, nell'acqua profonda fuori dal percorso
        d.m.visible = false;
        d.t = -(2 + Math.random() * 5);
        const a = Math.random() * Math.PI * 2;
        const dist = 30 + Math.random() * 40;
        const x = focus.x + Math.cos(a) * dist;
        const z = focus.z + Math.sin(a) * dist;
        const near = T.nearest(x, z, T.wallAt + 6);
        if (near || this.groundHeight(x, z) > -1.6) {
          d.t = -0.5;
          continue;
        }
        const h = Math.random() * Math.PI * 2;
        d.from.set(x, 0, z);
        d.dir.set(Math.sin(h), 0, Math.cos(h));
        continue;
      }
      if (!d.m.visible && d.t > 0) {
        d.m.visible = true;
        this.splash(d.from.x, d.from.z);
      }
      const u = d.t / d.dur;
      const len = 7;
      d.m.position.copy(d.from).addScaledVector(d.dir, u * len);
      d.m.position.y = Math.sin(u * Math.PI) * 2.6 - 0.6;
      d.m.rotation.set(-Math.cos(u * Math.PI) * 0.9, Math.atan2(d.dir.x, d.dir.z), 0, 'YXZ');
      if (u > 0.95 && !d.splashed) {
        d.splashed = true;
        const end = d.from.clone().addScaledVector(d.dir, len);
        this.splash(end.x, end.z);
      }
      if (u < 0.5) d.splashed = false;
    }
  }

  splash(x, z) {
    const P = this.particles;
    for (let i = 0; i < 14; i++) {
      P.puff({ x, y: 0.2, z, vx: (Math.random() - 0.5) * 3, vy: 2 + Math.random() * 3, vz: (Math.random() - 0.5) * 3, life: 0.8, size: 0.4, grow: 0.6, color: [0.92, 0.98, 1], gravity: 9, alpha: 0.7 });
    }
  }
}

// ------------------------------------------------------------------ immagini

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

// Galleggianti: blocchi arancioni e bianchi lungo il tubo.
function floatTexture(THREE) {
  const [c, ctx] = canvas(64, 16);
  ctx.fillStyle = '#ff7a1a';
  ctx.fillRect(0, 0, 32, 16);
  ctx.fillStyle = '#f8f8f4';
  ctx.fillRect(32, 0, 32, 16);
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  ctx.fillRect(30, 0, 2, 16);
  ctx.fillRect(62, 0, 2, 16);
  return tex(THREE, c);
}

// Rete da pallavolo: maglie bianche, fascia in alto.
function netTexture(THREE) {
  const [c, ctx] = canvas(256, 32);
  ctx.strokeStyle = 'rgba(255,255,255,0.9)';
  ctx.lineWidth = 1;
  for (let x = 0; x <= 256; x += 8) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 32);
    ctx.stroke();
  }
  for (let y = 0; y <= 32; y += 8) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(256, y);
    ctx.stroke();
  }
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, 256, 4);
  return tex(THREE, c, false);
}

// Insegna AYOLANDIA: lettere colorate con il bordo scuro, sfondo trasparente.
function signTexture(THREE) {
  const [c, ctx] = canvas(1024, 256);
  const word = 'AYOLANDIA';
  const colors = ['#ff4f5a', '#ffd23f', '#3fc8ff', '#7dff8a', '#ff8fc0', '#ffd23f', '#3fc8ff', '#ff4f5a', '#b45cff'];
  ctx.font = 'bold 190px "Arial Black", Arial, sans-serif';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  const total = ctx.measureText(word).width;
  let x = (1024 - total) / 2;
  for (let i = 0; i < word.length; i++) {
    const ch = word[i];
    const y = 128 + Math.sin(i * 0.9) * 10;
    ctx.lineWidth = 18;
    ctx.strokeStyle = '#1a1c2c';
    ctx.strokeText(ch, x, y);
    ctx.fillStyle = colors[i];
    ctx.fillText(ch, x, y);
    x += ctx.measureText(ch).width;
  }
  return tex(THREE, c, false);
}

