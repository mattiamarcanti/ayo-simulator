// Ayo Motorball: lo Stadio di Ayolandia in 3D (three.js). Campo d'erba con le righe, bordi curvi dei colori delle due
// squadre, pareti di vetro che si vedono solo da dentro (così la telecamera può stare anche fuori), porte luminose,
// tribune piene tutto attorno, tabelloni, maxi schermi col risultato, torri faro. Parte da KartWorld (Ayo Kart) per cielo, luci,
// riflessi, particelle e risoluzione che si adatta al telefono. La forma del campo è la stessa di field.js, con cui si gioca.
import { isRtl, tr } from '../../i18n.js';
import { fontFor } from '../../ui/text.js';
import { AYO_ID, faceTexture } from '../../characters.js';
import { image } from '../ayoKart/landKit.js';
import { rng } from '../ayoKart/textures.js';
import { KartWorld } from '../ayoKart/world.js';
import { TEAMS } from './carModel.js';
import { COIN_WORDS } from '../superAyoWorld/coinWords.js';
import { BALL_R, CORNER, FILLET, GOAL, HX, HY, HZ, PADS } from './field.js';

// Tre momenti della giornata, uno a caso a ogni partita.
export const LOOKS = [
  {
    name: 'Giorno', sky: { zenith: '#2f86e8', horizon: '#bfe6ff', haze: '#e9f6ff', ground: '#5f8f52' }, sun: '#fff1d8', power: 2.5, dir: [0.42, 0.78, 0.35],
    hemi: ['#d6ecff', '#5d7a48', 0.72], crowd: 0.95, lamps: 0.25, grass: '#ffffff',
  },
  {
    name: 'Tramonto', sky: { zenith: '#3c3a86', horizon: '#ff9a5c', haze: '#ffc27a', ground: '#7a6a4a' }, sun: '#ffc890', power: 2.3, dir: [0.62, 0.5, 0.35],
    hemi: ['#ffc9b0', '#55603f', 0.72], crowd: 0.72, lamps: 0.7, grass: '#fff0dc',
  },
  {
    name: 'Notte', sky: { zenith: '#060a20', horizon: '#1b2a5c', haze: '#2a3a78', ground: '#24344a' }, sun: '#dfe8ff', power: 2.1, dir: [0.3, 0.86, 0.3],
    hemi: ['#a9bcff', '#3c5a48', 0.75], crowd: 0.5, lamps: 1, grass: '#eef4ff', stars: true,
  },
];

const STAND = 12; // metri tra le pareti e i cartelloni: lì può stare la telecamera
const SCREEN = { w: 512, h: 224 };
const SPOTS = 7; // macchine e pallone: il vetro si accende dove sono vicini

const mixColor = (THREE, a, b, k) => new THREE.Color(a).lerp(new THREE.Color(b), k);

// Un'immagine con dei pezzi trasparenti (vetro, rete).
function alphaImage(THREE, w, h, draw) {
  const t = image(THREE, w, h, draw);
  t.premultiplyAlpha = false;
  return t;
}

export class StadiumWorld extends KartWorld {
  // look: una voce di LOOKS; phaser: la scena (per la faccia di Ayo a centrocampo)
  constructor({ look, phaser, width, height }) {
    super({ scale: { width, height }, real: phaser }, look);
    this.camera.near = 0.3;
    this.camera.far = 900;
    this.camera.updateProjectionMatrix();
    this.flash = 0;
    this.cheer = 0;
    this.ballTint = new this.THREE.Color('#ffffff');
  }

  get look() {
    return this.track;
  }

  attachCanvas() {} // la tela la mette controls.js

  skyColors() {
    return this.look.sky;
  }

  buildWater() {}

  buildStart() {}

  buildSky() {
    const THREE = this.THREE;
    this.sunDir.set(...this.look.dir).normalize();
    super.buildSky();
    this.scene.fog.near = 120;
    this.scene.fog.far = 700;
    // le nuvole prendono il colore del cielo
    this.scene.traverse((o) => {
      if (!o.isSprite) return;
      o.position.y += 130;
      o.position.multiplyScalar(0.55);
      o.scale.multiplyScalar(0.55);
      o.material.color.copy(mixColor(THREE, '#ffffff', this.look.sky.horizon, this.look.stars ? 0.9 : 0.35));
      o.material.opacity = this.look.stars ? 0.25 : 0.85;
    });
    if (!this.look.stars) return;
    const p = [];
    for (let i = 0; i < 700; i++) {
      const a = this.r() * Math.PI * 2;
      const y = 0.15 + this.r() * 0.85;
      const k = Math.sqrt(1 - y * y);
      p.push(Math.cos(a) * k * 800, y * 800, Math.sin(a) * k * 800);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    this.scene.add(new THREE.Points(g, new THREE.PointsMaterial({ color: '#dfe8ff', size: 2, sizeAttenuation: false, fog: false })));
  }

  buildLights() {
    const THREE = this.THREE;
    super.buildLights();
    const { look, sun, hemi } = this;
    hemi.color.set(look.hemi[0]);
    hemi.groundColor.set(look.hemi[1]);
    hemi.intensity = look.hemi[2];
    sun.color.set(look.sun);
    sun.intensity = look.power;
    const s = sun.shadow.camera;
    s.left = s.bottom = -34;
    s.right = s.top = 34;
    s.updateProjectionMatrix();
    // lampo dei gol
    this.goalLight = new THREE.PointLight('#ffffff', 0, 60, 1.6);
    this.scene.add(this.goalLight);
  }

  // ------------------------------------------------------------------ forma del campo

  // Il contorno del campo visto dall'alto: punti { x, z (centro della curva), nx, nz (verso fuori), s (metri lungo il bordo) }.
  // Un punto del bordo, spostato di `off` metri in fuori: c + n * (CORNER + off).
  outline() {
    if (this.ringPoints) return this.ringPoints;
    const ax = HX - CORNER;
    const az = HZ - CORNER;
    const list = [];
    const end = (sz, dir) => {
      for (const x of [-ax, -GOAL.x, -GOAL.x / 3, GOAL.x / 3, GOAL.x, ax]) list.push({ x: x * dir, z: sz * az, nx: 0, nz: sz, end: true });
    };
    const corner = (sx, sz, from) => {
      for (let i = 1; i < 12; i++) {
        const a = from - (i / 12) * (Math.PI / 2);
        list.push({ x: sx * ax, z: sz * az, nx: Math.cos(a), nz: Math.sin(a) });
      }
    };
    const long = (sx, dir) => {
      for (let i = 0; i <= 8; i++) list.push({ x: sx * ax, z: dir * az * (1 - i / 4), nx: sx, nz: 0 });
    };
    end(1, 1);
    corner(1, 1, Math.PI / 2);
    long(1, 1);
    corner(1, -1, 0);
    end(-1, -1);
    corner(-1, -1, -Math.PI / 2);
    long(-1, -1);
    corner(-1, 1, Math.PI);
    let s = 0;
    list.forEach((p, i) => {
      const q = list[i - 1];
      if (q) s += Math.hypot(p.x + p.nx * CORNER - q.x - q.nx * CORNER, p.z + p.nz * CORNER - q.z - q.nz * CORNER);
      p.s = s;
    });
    const q = list[0];
    const p = list[list.length - 1];
    list.push({ ...q, s: s + Math.hypot(p.x + p.nx * CORNER - q.x - q.nx * CORNER, p.z + p.nz * CORNER - q.z - q.nz * CORNER) });
    this.ringPoints = list;
    return list;
  }

  // Superficie lungo il contorno: profile = [[off, y, v]], off in metri fuori dalla parete (negativo dentro). Guarda verso
  // l'interno (out = false) o verso fuori. color(p, off, y) colora i vertici; skip(p, q, a, b) lascia un buco;
  // normal(p, off, y): direzione della luce, per le superfici curve (senza, le facce sono piatte).
  around(profile, { out = false, tile = 6, color = null, skip = null, normal = null } = {}) {
    const THREE = this.THREE;
    const ring = this.outline();
    const pos = [];
    const uv = [];
    const col = [];
    const nor = [];
    const at = (p, [off, y]) => [p.x + p.nx * (CORNER + off), y, p.z + p.nz * (CORNER + off)];
    for (let i = 0; i < ring.length - 1; i++) {
      const [p, q] = [ring[i], ring[i + 1]];
      for (let j = 0; j < profile.length - 1; j++) {
        const [a, b] = [profile[j], profile[j + 1]];
        if (skip?.(p, q, a, b)) continue;
        const v = [[p, a], [q, a], [q, b], [p, b]];
        const idx = out ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2];
        for (const k of idx) {
          const [r, h] = v[k];
          pos.push(...at(r, h));
          uv.push((out ? r.s : -r.s) / tile, h[2] ?? h[1] / tile);
          if (normal) nor.push(...normal(r, h[0], h[1]));
          if (color) {
            const c = color(r, h[0], h[1]);
            col.push(c.r, c.g, c.b);
          }
        }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    if (color) g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    if (normal) g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    else g.computeVertexNormals();
    return g;
  }

  // Colore della metà campo: azzurro dalla parte di Ayo, rosso dall'altra, `mid` in mezzo.
  half(z, mid, blue, red) {
    const k = Math.min(1, Math.abs(z) / 16);
    return new this.THREE.Color(mid).lerp(z > 0 ? blue : red, k);
  }

  add(geo, mat, { shadow = false, order = 0 } = {}) {
    const m = new this.THREE.Mesh(geo, mat);
    m.receiveShadow = shadow;
    m.renderOrder = order;
    this.scene.add(m);
    return m;
  }

  buildTerrain() {
    const THREE = this.THREE;
    // attorno allo stadio
    const ground = new THREE.Mesh(new THREE.CircleGeometry(420, 40), new THREE.MeshStandardMaterial({ color: this.look.stars ? '#1c2436' : '#59606e', roughness: 1 }));
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.3;
    this.scene.add(ground);
  }

  // Erba vista da vicino: tanti fili di verdi diversi, che si ripetono ogni 5 metri senza giunture.
  lawnTexture() {
    const r = rng(23);
    return image(this.THREE, 512, 512, (c) => {
      c.fillStyle = '#2f8a33';
      c.fillRect(0, 0, 512, 512);
      for (let i = 0; i < 70; i++) {
        const [x, y, d] = [r() * 512, r() * 512, 40 + r() * 70];
        for (const ox of [-512, 0, 512]) {
          for (const oy of [-512, 0, 512]) {
            const g = c.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, d);
            const tone = i % 2 ? '120,200,80' : '10,70,30';
            g.addColorStop(0, `rgba(${tone},0.13)`);
            g.addColorStop(1, `rgba(${tone},0)`);
            c.fillStyle = g;
            c.fillRect(x + ox - d, y + oy - d, d * 2, d * 2);
          }
        }
      }
      c.lineWidth = 1.6;
      const greens = ['#256f2b', '#2c8030', '#3a9a3a', '#4bb045', '#66c552', '#1f6328'];
      for (let i = 0; i < 9000; i++) {
        const [x, y] = [r() * 512, r() * 512];
        c.strokeStyle = greens[Math.floor(r() * greens.length)];
        c.globalAlpha = 0.35 + r() * 0.5;
        const [dx, dy] = [(r() - 0.5) * 7, -4 - r() * 8];
        for (const ox of x > 500 ? [0, -512] : x < 12 ? [0, 512] : [0]) {
          for (const oy of y < 14 ? [0, 512] : [0]) {
            c.beginPath();
            c.moveTo(x + ox, y + oy);
            c.lineTo(x + ox + dx, y + oy + dy);
            c.stroke();
          }
        }
      }
      c.globalAlpha = 1;
    });
  }

  // Campo, bordi, vetro e porte.
  buildRoad() {
    const THREE = this.THREE;
    const ring = this.outline();
    // erba: il campo fino alla curva, più la striscia che entra in ogni porta
    const shape = new THREE.Shape(ring.slice(0, -1).map((p) => new THREE.Vector2(p.x + p.nx * (CORNER - FILLET), -(p.z + p.nz * (CORNER - FILLET)))));
    const grassGeo = new THREE.ShapeGeometry(shape);
    const grass = this.lawnTexture();
    grass.repeat.set(1 / 5, 1 / 5);
    const grassMat = new THREE.MeshStandardMaterial({ map: grass, color: this.look.grass, roughness: 0.9 });
    grassGeo.rotateX(-Math.PI / 2);
    this.add(grassGeo, grassMat, { shadow: true });
    for (const s of [-1, 1]) {
      const len = FILLET + GOAL.depth;
      const g = new THREE.PlaneGeometry(GOAL.x * 2, len);
      g.rotateX(-Math.PI / 2);
      const u = g.attributes.uv;
      for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * GOAL.x * 2, u.getY(i) * len);
      const m = this.add(g, grassMat, { shadow: true });
      m.position.set(0, 0, s * (HZ - FILLET + len / 2));
    }
    this.buildLines();

    // curva tra pavimento e pareti: pannelli col colore della squadra
    const curve = [];
    for (let i = 0; i <= 7; i++) {
      const a = (i / 7) * (Math.PI / 2);
      curve.push([-FILLET * (1 - Math.sin(a)), FILLET * (1 - Math.cos(a)), i / 7]);
    }
    // il buco delle porte
    const mouth = (p, q, a, b) => p.end && q.end && Math.sign(p.z) === Math.sign(q.z) && Math.max(Math.abs(p.x), Math.abs(q.x)) <= GOAL.x + 0.01 && Math.max(a[1], b[1]) <= GOAL.y + 0.01;
    // pannelli chiari e scuri con le giunture; a parte, le luci: frecce che salgono e fili luminosi
    const arrows = (c, colors) => {
      colors.forEach((fill, k) => {
        c.fillStyle = fill;
        for (const x of [64, 192]) {
          const y = 92 - k * 26;
          c.beginPath();
          c.moveTo(x - 30, y + 14);
          c.lineTo(x, y - 6);
          c.lineTo(x + 30, y + 14);
          c.lineTo(x + 30, y + 24);
          c.lineTo(x, y + 4);
          c.lineTo(x - 30, y + 24);
          c.fill();
        }
      });
    };
    const panels = image(THREE, 256, 128, (c) => {
      const g = c.createLinearGradient(0, 0, 0, 128);
      g.addColorStop(0, '#8f97ad');
      g.addColorStop(0.55, '#c3c9d8');
      g.addColorStop(1, '#7d869c');
      c.fillStyle = g;
      c.fillRect(0, 0, 256, 128);
      for (const x of [0, 128]) {
        c.fillStyle = 'rgba(20,24,44,0.75)';
        c.fillRect(x, 0, 4, 128);
        c.fillStyle = 'rgba(255,255,255,0.5)';
        c.fillRect(x + 4, 0, 2, 128);
        // incavo esagonale attorno alle frecce
        c.fillStyle = 'rgba(20,24,44,0.42)';
        c.beginPath();
        c.moveTo(x + 22, 14);
        c.lineTo(x + 106, 14);
        c.lineTo(x + 120, 64);
        c.lineTo(x + 106, 118);
        c.lineTo(x + 22, 118);
        c.lineTo(x + 8, 64);
        c.fill();
      }
      c.fillStyle = 'rgba(20,24,44,0.6)';
      c.fillRect(0, 0, 256, 7);
      c.fillRect(0, 121, 256, 7);
    });
    const lights = image(THREE, 256, 128, (c) => {
      c.fillStyle = '#000000';
      c.fillRect(0, 0, 256, 128);
      arrows(c, ['#ffffff', '#9a9a9a', '#4a4a4a']);
      c.fillStyle = '#ffffff';
      c.fillRect(0, 123, 256, 3);
    });
    const [blue, red] = TEAMS.map((t) => new THREE.Color(t.deep));
    const [lb, lr] = TEAMS.map((t) => new THREE.Color(t.css));
    const curveGeo = this.around(curve, { tile: 8, color: (p) => this.half(p.z + p.nz * CORNER, '#8b95b0', blue, red), skip: mouth, normal: (p, off, y) => [(-p.nx * (off + FILLET)) / FILLET, (FILLET - y) / FILLET, (-p.nz * (off + FILLET)) / FILLET] });
    this.add(curveGeo, new THREE.MeshStandardMaterial({ map: panels, vertexColors: true, roughness: 0.38, metalness: 0.25 }), { shadow: true });
    // le luci dei pannelli, che corrono piano verso l'alto
    this.curveLights = new THREE.MeshBasicMaterial({ map: lights, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
    this.add(this.around(curve, { tile: 8, color: (p) => this.half(p.z + p.nz * CORNER, '#ffffff', lb, lr).multiplyScalar(0.55), skip: mouth }), this.curveLights, { order: 1 });
    // dove finisce l'erba: un filo di luce, che si vede anche da fuori quando la telecamera è oltre il bordo
    this.add(
      this.around([[-FILLET - 0.02, 0.03], [-FILLET + 0.2, 0.04]], { color: (p) => this.half(p.z + p.nz * CORNER, '#ffffff', lb, lr), skip: mouth }),
      new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false, side: THREE.DoubleSide }),
    );
    // filo di luce dove comincia il vetro
    this.add(
      this.around([[-0.03, FILLET - 0.12], [-0.03, FILLET + 0.14]], { color: (p) => this.half(p.z + p.nz * CORNER, '#ffffff', lb, lr), skip: mouth }),
      new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }),
    );

    // vetro a esagoni, fino al soffitto
    const hex = alphaImage(THREE, 256, 256, (c) => {
      c.clearRect(0, 0, 256, 256);
      c.fillStyle = 'rgba(255,255,255,0.07)';
      c.fillRect(0, 0, 256, 256);
      c.strokeStyle = 'rgba(255,255,255,0.6)';
      c.lineWidth = 2;
      const [w, h] = [256 / 3, 64]; // tre esagoni in larghezza, quattro in altezza
      for (let y = -1; y < 5; y++) {
        for (let x = -1; x < 4; x++) {
          const cx = (x + (y % 2 ? 0.5 : 0)) * w;
          const cy = y * h;
          c.beginPath();
          for (const [k, [px, py]] of [[0, -0.667], [0.5, -0.333], [0.5, 0.333], [0, 0.667], [-0.5, 0.333], [-0.5, -0.333]].entries()) c[k ? 'lineTo' : 'moveTo'](cx + px * w, cy + py * h);
          c.closePath();
          c.stroke();
        }
      }
    });
    const wall = [[0, FILLET, 0], [0, GOAL.y, (GOAL.y - FILLET) / 8], [0, HY - FILLET, (HY - 2 * FILLET) / 8]];
    for (let i = 1; i <= 5; i++) {
      const a = (i / 5) * (Math.PI / 2);
      wall.push([-FILLET * (1 - Math.cos(a)), HY - FILLET * (1 - Math.sin(a)), (HY - 2 * FILLET + FILLET * a) / 8]);
    }
    this.add(
      this.around(wall, { tile: 8, color: (p) => this.half(p.z + p.nz * CORNER, '#e8f0ff', lb, lr), skip: mouth }),
      (this.glass = this.glassMaterial(hex)), { order: 1 },
    );
    this.add(this.ceilingGeometry(lb, lr), this.glass, { order: 1 });
    // tre fili orizzontali sul vetro: fanno capire quanto si è in alto
    const mark = (y, h, o) => this.add(
      this.around([[-0.02, y], [-0.02, y + h]], { color: (p) => this.half(p.z + p.nz * CORNER, '#ffffff', lb, lr), skip: y < GOAL.y ? mouth : null }),
      new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: o, depthWrite: false, toneMapped: false, fog: false }), { order: 1 },
    );
    mark(GOAL.y + 0.4, 0.1, 0.5);
    mark(HY - FILLET, 0.16, 0.7);
    for (const s of [-1, 1]) this.buildGoal(s);
  }

  // Soffitto: gli stessi esagoni del vetro, stesi in piano (si vede solo da sotto).
  ceilingGeometry(blue, red) {
    const THREE = this.THREE;
    const ring = this.outline();
    const off = CORNER - FILLET;
    const [pos, uv, col] = [[], [], []];
    const point = (x, z) => {
      pos.push(x, HY, z);
      uv.push(x / 8, z / 8);
      const c = this.half(z, '#e8f0ff', blue, red);
      col.push(c.r, c.g, c.b);
    };
    const edge = (p, k) => [(p.x + p.nx * off) * k, (p.z + p.nz * off) * k];
    // a fasce dal centro, così i colori delle due metà restano giusti
    const steps = 5;
    for (let i = 0; i + 1 < ring.length; i++) {
      for (let j = 0; j < steps; j++) {
        const [a, b] = [edge(ring[i], j / steps), edge(ring[i + 1], j / steps)];
        const [c, d] = [edge(ring[i], (j + 1) / steps), edge(ring[i + 1], (j + 1) / steps)];
        for (const q of j ? [a, c, d, a, d, b] : [a, c, d]) point(...q);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    // dalla parte che guarda in giù
    const [x1, z1, x2, z2] = [pos[3] - pos[0], pos[5] - pos[2], pos[6] - pos[0], pos[8] - pos[2]];
    if (z1 * x2 - x1 * z2 > 0) {
      for (const [name, n] of [['position', 3], ['uv', 2], ['color', 3]]) {
        const v = g.attributes[name].array;
        for (let i = 0; i < v.length; i += n * 3) for (let k = 0; k < n; k++) [v[i + k], v[i + n + k]] = [v[i + n + k], v[i + k]];
      }
    }
    return g;
  }

  // Vetro: esagoni appena visibili, che si accendono attorno a macchine e pallone (spots: x, y, z, quanto; tints: colori).
  glassMaterial(map) {
    const { THREE } = this;
    this.spots = Array.from({ length: SPOTS }, () => new THREE.Vector4(0, -99, 0, 0));
    this.tints = Array.from({ length: SPOTS }, () => new THREE.Color('#ffffff'));
    const m = new THREE.MeshBasicMaterial({ map, vertexColors: true, transparent: true, opacity: 0.6, depthWrite: false, fog: false, toneMapped: false });
    m.onBeforeCompile = (s) => {
      s.uniforms.spots = { value: this.spots };
      s.uniforms.tints = { value: this.tints };
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvAt = position;');
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', `#include <common>\nvarying vec3 vAt;\nuniform vec4 spots[${SPOTS}];\nuniform vec3 tints[${SPOTS}];`)
        .replace('#include <color_fragment>', `#include <color_fragment>
          for (int i = 0; i < ${SPOTS}; i++) {
            float k = 1.0 - min(1.0, distance(vAt, spots[i].xyz) / 9.0);
            k = k * k * spots[i].w;
            diffuseColor.rgb = mix(diffuseColor.rgb, tints[i], min(1.0, k * 2.0));
            diffuseColor.a += k * (0.16 + diffuseColor.a * 2.2);
          }
          diffuseColor.a = min(diffuseColor.a, 0.9);`);
    };
    return m;
  }

  // Chi è vicino al vetro in questo fotogramma: i colori e i posti di macchine e pallone.
  lightGlass(i, x, y, z, color, power = 1) {
    this.spots[i].set(x, y, z, power);
    this.tints[i].set(color);
  }

  // Righe del campo, strisce dell'erba tagliata e Ayo a centrocampo, su un velo trasparente sopra l'erba.
  buildLines() {
    const THREE = this.THREE;
    const W = (HX - FILLET) * 2;
    const L = HZ * 2;
    const S = 15; // pixel al metro
    const real = this.phaser.real;
    const face = real?.textures.get(faceTexture(real, AYO_ID)).getSourceImage();
    const tex = alphaImage(THREE, Math.round(W * S), Math.round(L * S), (c) => {
      const X = (x) => (x + W / 2) * S;
      const Y = (z) => (z + L / 2) * S;
      // erba tagliata: fasce dritte, incrociate con fasce oblique più leggere
      for (let i = 0; i < 16; i++) {
        c.fillStyle = i % 2 ? 'rgba(190,255,120,0.13)' : 'rgba(0,30,20,0.2)';
        c.fillRect(0, (i * L * S) / 16, W * S, (L * S) / 16);
      }
      c.save();
      c.translate((W * S) / 2, (L * S) / 2);
      c.rotate(Math.PI / 4);
      for (let i = -12; i < 12; i += 2) {
        c.fillStyle = 'rgba(210,255,150,0.05)';
        c.fillRect(i * 6.5 * S, -L * S, 6.5 * S, L * 2 * S);
      }
      c.restore();
      for (const [s, t] of [[1, TEAMS[0]], [-1, TEAMS[1]]]) {
        const g = c.createLinearGradient(0, Y(s * 30), 0, Y(s * HZ));
        g.addColorStop(0, `${t.deep}00`);
        g.addColorStop(1, `${t.deep}70`);
        c.fillStyle = g;
        c.fillRect(0, s > 0 ? Y(30) : 0, W * S, (HZ - 30) * S);
      }
      c.strokeStyle = c.fillStyle = 'rgba(255,255,255,0.95)';
      c.lineWidth = 0.36 * S;
      const rect = (x0, z0, x1, z1) => c.strokeRect(X(x0), Y(z0), (x1 - x0) * S, (z1 - z0) * S);
      c.beginPath();
      c.moveTo(0, Y(0));
      c.lineTo(W * S, Y(0));
      c.stroke();
      c.beginPath();
      c.arc(X(0), Y(0), 10 * S, 0, Math.PI * 2);
      c.stroke();
      for (const s of [-1, 1]) {
        rect(-20, s > 0 ? HZ - 20 : -HZ, 20, s > 0 ? HZ : -HZ + 20);
        rect(-GOAL.x - 2, s > 0 ? HZ - 8 : -HZ, GOAL.x + 2, s > 0 ? HZ : -HZ + 8);
        c.beginPath();
        c.arc(X(0), Y(s * (HZ - 20)), 7, 0, Math.PI * 2);
        c.fill();
        c.beginPath();
        c.arc(X(0), Y(s * (HZ - 20)), 7 * S, s > 0 ? Math.PI : 0, s > 0 ? Math.PI * 2 : Math.PI);
        c.stroke();
      }
      // la faccia di Ayo nel cerchio di centrocampo, girata verso la sua porta
      if (face) {
        c.fillStyle = 'rgba(255,210,63,0.5)';
        c.beginPath();
        c.arc(X(0), Y(0), 8.6 * S, 0, Math.PI * 2);
        c.fill();
        c.imageSmoothingEnabled = false;
        const k = Math.floor((12.5 * S) / Math.max(face.width, face.height));
        c.globalAlpha = 0.85;
        c.drawImage(face, Math.round(X(0) - (face.width * k) / 2), Math.round(Y(0) - (face.height * k) / 2), face.width * k, face.height * k);
        c.globalAlpha = 1;
      }
    });
    tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
    // stessa sagoma del campo, così le righe non escono sulla curva
    const ring = this.outline();
    const shape = new THREE.Shape(ring.slice(0, -1).map((p) => new THREE.Vector2(p.x + p.nx * (CORNER - FILLET), -(p.z + p.nz * (CORNER - FILLET)))));
    const mat = new THREE.MeshStandardMaterial({ map: tex, transparent: true, roughness: 0.95, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    const geos = [new THREE.ShapeGeometry(shape)];
    for (const s of [-1, 1]) {
      const g = new THREE.PlaneGeometry(GOAL.x * 2, FILLET);
      g.translate(0, -s * (HZ - FILLET / 2), 0);
      geos.push(g);
    }
    for (const g of geos) {
      const p = g.attributes.position;
      const u = g.attributes.uv;
      for (let i = 0; i < p.count; i++) u.setXY(i, p.getX(i) / W + 0.5, p.getY(i) / L + 0.5);
      g.rotateX(-Math.PI / 2);
      const m = this.add(g, mat, { shadow: true });
      m.position.y = 0.012;
    }
  }

  // Porta dalla parte s: cornice luminosa, rete trasparente, pavimento che brilla.
  buildGoal(s) {
    const THREE = this.THREE;
    const t = TEAMS[s > 0 ? 0 : 1];
    const { x: gx, y: gy, depth } = GOAL;
    const bright = new THREE.MeshBasicMaterial({ color: t.css, toneMapped: false });
    const white = new THREE.MeshStandardMaterial({ color: '#f4f6fb', roughness: 0.3, metalness: 0.2 });
    const tube = (a, b, r, mat) => {
      const [A, B] = [new THREE.Vector3(...a), new THREE.Vector3(...b)];
      const g = new THREE.CapsuleGeometry(r, A.distanceTo(B), 4, 10);
      const m = new THREE.Mesh(g, mat);
      m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize());
      m.position.copy(A.add(B).multiplyScalar(0.5));
      this.scene.add(m);
    };
    const z = s * HZ;
    const zb = s * (HZ + depth);
    for (const k of [-1, 1]) {
      tube([k * (gx + 0.25), 0, z], [k * (gx + 0.25), gy + 0.25, z], 0.28, white);
      tube([k * (gx - 0.02), 0, z - s * 0.2], [k * (gx - 0.02), gy, z - s * 0.2], 0.07, bright);
      tube([k * gx, 0, zb], [k * gx, gy, zb], 0.12, white);
      tube([k * gx, gy, z], [k * gx, gy, zb], 0.12, white);
      tube([k * gx, 0.06, z], [k * gx, 0.06, zb], 0.08, bright);
    }
    tube([-gx - 0.25, gy + 0.25, z], [gx + 0.25, gy + 0.25, z], 0.28, white);
    tube([-gx, gy, z - s * 0.2], [gx, gy, z - s * 0.2], 0.07, bright);
    tube([-gx, gy, zb], [gx, gy, zb], 0.12, white);
    tube([-gx, 0.06, zb], [gx, 0.06, zb], 0.08, bright);
    // i fianchi della curva, ai lati della porta
    for (const k of [-1, 1]) {
      const pos = [];
      for (let i = 0; i < 7; i++) {
        const at = (j) => [k * gx, FILLET * (1 - Math.cos((j / 7) * (Math.PI / 2))), z - s * FILLET * (1 - Math.sin((j / 7) * (Math.PI / 2)))];
        pos.push(k * gx, 0, z, ...at(i), ...at(i + 1));
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.computeVertexNormals();
      this.add(g, new THREE.MeshStandardMaterial({ color: t.deep, roughness: 0.5, side: THREE.DoubleSide }));
    }
    // rete
    const net = alphaImage(THREE, 64, 64, (c) => {
      c.clearRect(0, 0, 64, 64);
      c.fillStyle = `${t.css}30`;
      c.fillRect(0, 0, 64, 64);
      c.strokeStyle = 'rgba(255,255,255,0.85)';
      c.lineWidth = 3;
      c.strokeRect(0, 0, 64, 64);
    });
    const netMat = new THREE.MeshBasicMaterial({ map: net, transparent: true, opacity: 0.75, side: THREE.DoubleSide, depthWrite: false });
    const sheet = (w, h, pos, rot) => {
      const g = new THREE.PlaneGeometry(w, h);
      const u = g.attributes.uv;
      for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * w * 1.2, u.getY(i) * h * 1.2);
      const m = this.add(g, netMat, { order: 1 });
      m.position.set(...pos);
      m.rotation.set(...rot);
    };
    const mid = s * (HZ + depth / 2);
    sheet(gx * 2, gy, [0, gy / 2, zb], [0, 0, 0]);
    sheet(gx * 2, depth, [0, gy, mid], [Math.PI / 2, 0, 0]);
    for (const k of [-1, 1]) sheet(depth, gy, [k * gx, gy / 2, mid], [0, Math.PI / 2, 0]);
    // pavimento della porta
    const glow = new THREE.Mesh(new THREE.PlaneGeometry(gx * 2, depth), new THREE.MeshBasicMaterial({ color: t.css, transparent: true, opacity: 0.35, depthWrite: false, toneMapped: false }));
    glow.rotation.x = -Math.PI / 2;
    glow.position.set(0, 0.03, mid);
    this.scene.add(glow);
  }

  // ------------------------------------------------------------------ turbo e pallone

  buildFeatures() {
    const THREE = this.THREE;
    this.pads = PADS.map((p) => ({ ...p, on: 1 }));
    const halo = this.glowTexture();
    // piastre piccole: esagoni scuri col cuore acceso e un alone basso
    const small = this.pads.filter((p) => !p.big);
    small.forEach((p, i) => { p.i = i; });
    const at = (y) => small.map((p) => this.matrix(p.x, y, p.z));
    const metal = new THREE.MeshStandardMaterial({ color: '#39405a', roughness: 0.4, metalness: 0.6 });
    this.instance(new THREE.CylinderGeometry(1.0, 1.2, 0.1, 6), metal, at(0.05), { shadow: false });
    this.instance(new THREE.TorusGeometry(0.92, 0.05, 6, 6).rotateX(Math.PI / 2).rotateY(Math.PI / 6), new THREE.MeshBasicMaterial({ color: '#ff9a1f', toneMapped: false }), at(0.11), { shadow: false });
    const lit = (geo, opacity, color = '#ffc23f') => {
      const m = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({ map: halo, color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }), small.length);
      m.frustumCulled = false;
      m.renderOrder = 2;
      this.scene.add(m);
      return m;
    };
    this.padGlow = lit(new THREE.PlaneGeometry(5, 5).rotateX(-Math.PI / 2), 0.7);
    // la gemma che si raccoglie
    this.padGems = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.34), new THREE.MeshStandardMaterial({ color: '#ffb01f', emissive: '#ff9a10', emissiveIntensity: 0.9, roughness: 0.2, metalness: 0.3, flatShading: true }), small.length);
    this.padGems.frustumCulled = false;
    this.scene.add(this.padGems);
    // grandi: bombolette di lacca che girano
    const can = this.merge([
      { geo: new THREE.CylinderGeometry(0.55, 0.55, 1.7, 22), color: '#ff5ab4' },
      { geo: new THREE.CylinderGeometry(0.565, 0.565, 0.7, 22), color: '#ffe14a' },
      { geo: new THREE.CylinderGeometry(0.58, 0.58, 0.1, 22), color: '#eef0f6', matrix: new THREE.Matrix4().makeTranslation(0, -0.85, 0) },
      { geo: new THREE.SphereGeometry(0.55, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), color: '#eef0f6', matrix: new THREE.Matrix4().makeScale(1, 0.5, 1).setPosition(0, 0.85, 0) },
      { geo: new THREE.CylinderGeometry(0.2, 0.24, 0.34, 14), color: '#2f6fd6', matrix: new THREE.Matrix4().makeTranslation(0, 1.24, 0) },
      { geo: new THREE.BoxGeometry(0.12, 0.1, 0.16), color: '#ffffff', matrix: new THREE.Matrix4().makeTranslation(0, 1.3, 0.2) },
    ]);
    const canMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.25, metalness: 0.35, emissive: '#ffffff', emissiveIntensity: 0.06 });
    const base = this.merge([
      { geo: new THREE.CylinderGeometry(2.0, 2.3, 0.14, 8), color: '#39405a' },
      { geo: new THREE.CylinderGeometry(1.2, 1.2, 0.2, 24), color: '#22263a' },
    ]);
    const baseMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4, metalness: 0.6 });
    const neon = new THREE.MeshBasicMaterial({ color: '#ffb01f', toneMapped: false });
    const hoop = new THREE.TorusGeometry(1.75, 0.07, 8, 40);
    const orbit = new THREE.TorusGeometry(1.25, 0.045, 8, 36);
    const beam = new THREE.CylinderGeometry(1.15, 1.6, 3.2, 26, 1, true);
    const beamMat = new THREE.MeshBasicMaterial({ map: this.fadeTexture(), color: '#ffae2f', transparent: true, opacity: 0.34, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
    const haloMat = new THREE.MeshBasicMaterial({ map: halo, color: '#ffb52f', transparent: true, opacity: 0.75, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
    const haloGeo = new THREE.PlaneGeometry(9, 9).rotateX(-Math.PI / 2);
    // ogni pezzo è un disegno solo per tutte e sei le bombolette
    const big = this.pads.filter((p) => p.big);
    big.forEach((p, i) => { p.i = i; });
    const still = (y) => big.map((p) => this.matrix(p.x, y, p.z));
    this.instance(base, baseMat, still(0.06), { shadow: false });
    this.instance(hoop.rotateX(Math.PI / 2), neon, still(0.15), { shadow: false });
    // questi si muovono, e spariscono quando la bomboletta è presa (update)
    const live = (geo, mat, order = 0) => {
      const m = this.instance(geo, mat, still(0), { shadow: mat === canMat });
      m.frustumCulled = false;
      m.renderOrder = order;
      return m;
    };
    this.cans = { can: live(can, canMat), orbit: live(orbit, neon), beam: live(beam, beamMat), halo: live(haloGeo, haloMat, 2) };
    this.buildBall();
  }

  // Macchia di luce tonda, sfumata.
  glowTexture() {
    this.glowTex ??= alphaImage(this.THREE, 128, 128, (c) => {
      const g = c.createRadialGradient(64, 64, 0, 64, 64, 64);
      g.addColorStop(0, 'rgba(255,255,255,0.95)');
      g.addColorStop(0.3, 'rgba(255,255,255,0.42)');
      g.addColorStop(0.65, 'rgba(255,255,255,0.1)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      c.fillStyle = g;
      c.fillRect(0, 0, 128, 128);
    });
    return this.glowTex;
  }

  // Sfumatura dal basso (pieno) all'alto (niente), per i fasci di luce.
  fadeTexture() {
    return alphaImage(this.THREE, 4, 64, (c) => {
      const g = c.createLinearGradient(0, 64, 0, 0);
      g.addColorStop(0, 'rgba(255,255,255,0.75)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      c.fillStyle = g;
      c.fillRect(0, 0, 4, 64);
    });
  }

  // Pallone da calcio: 12 pentagoni scuri e 20 esagoni bianchi, con le cuciture che si illuminano del colore di chi l'ha
  // toccato per ultimo.
  buildBall() {
    const THREE = this.THREE;
    const W = 512;
    const H = 256;
    const ico = new THREE.IcosahedronGeometry(1, 0).attributes.position;
    const pent = new Map();
    const hexes = [];
    for (let i = 0; i < ico.count; i += 3) {
      const v = [0, 1, 2].map((k) => new THREE.Vector3().fromBufferAttribute(ico, i + k));
      for (const a of v) pent.set(a.toArray().map((n) => n.toFixed(2)).join(), a);
      hexes.push(v[0].clone().add(v[1]).add(v[2]).normalize());
    }
    const pents = [...pent.values()];
    const color = new ImageData(W, H);
    const seams = new ImageData(W, H);
    const d = new THREE.Vector3();
    for (let y = 0; y < H; y++) {
      const th = ((y + 0.5) / H) * Math.PI;
      for (let x = 0; x < W; x++) {
        const ph = ((x + 0.5) / W) * Math.PI * 2;
        d.set(-Math.cos(ph) * Math.sin(th), Math.cos(th), Math.sin(ph) * Math.sin(th));
        let p = -1;
        let h1 = -1;
        let h2 = -1;
        for (const q of pents) p = Math.max(p, d.dot(q));
        for (const q of hexes) {
          const k = d.dot(q);
          if (k > h1) [h1, h2] = [k, h1];
          else if (k > h2) h2 = k;
        }
        const inner = p - h1 - 0.007; // dentro al pentagono se positivo
        const seam = Math.min(Math.abs(inner), inner < 0 ? h1 - h2 : 9) < 0.011;
        const i = (y * W + x) * 4;
        const c = seam ? [120, 128, 146] : inner > 0 ? [38, 44, 66] : [246, 247, 250];
        color.data.set([...c, 255], i);
        const e = seam ? 255 : inner > 0 ? 46 : 0;
        seams.data.set([e, e, e, 255], i);
      }
    }
    const tex = (data) => image(THREE, W, H, (c) => c.putImageData(data, 0, 0));
    this.ballMat = new THREE.MeshPhysicalMaterial({ map: tex(color), emissiveMap: tex(seams), emissive: '#ffffff', emissiveIntensity: 1.3, roughness: 0.35, clearcoat: 0.6, clearcoatRoughness: 0.2 });
    this.ball = new THREE.Mesh(new THREE.SphereGeometry(BALL_R, 40, 26), this.ballMat);
    this.ball.castShadow = true;
    this.scene.add(this.ball);
    // cerchio a terra sotto al pallone e segno di dove cadrà
    const flat = (geo, opacity, color2) => {
      const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: color2, transparent: true, opacity, depthWrite: false, toneMapped: false, fog: false }));
      m.rotation.x = -Math.PI / 2;
      m.renderOrder = 2;
      this.scene.add(m);
      return m;
    };
    this.ballRing = flat(new THREE.RingGeometry(1.75, 2.1, 44), 0.8, '#ffffff');
    this.ballSpot = flat(new THREE.CircleGeometry(1.75, 36), 0.25, '#000000');
    this.landRing = flat(new THREE.RingGeometry(1.2, 1.5, 4, 1), 0.9, '#ffd23f');
    // onda del gol
    this.shock = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 20), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }));
    this.shock.visible = false;
    this.scene.add(this.shock);
  }

  // ------------------------------------------------------------------ tribune

  buildScenery() {
    const THREE = this.THREE;
    const r = rng(77);
    const shade = this.look.crowd;
    // il pubblico: quattro file per immagine, su gradinate scure, con una scala ogni tanto
    const crowd = image(THREE, 1024, 512, (c) => {
      const skins = ['#f1c9a5', '#d9a07a', '#a86b45', '#6b4228', '#ffdcbc'];
      const shirts = ['#ffffff', '#f2f4fa', '#ffffff', '#ffe08a', '#d5dcec', '#9aa6c4'];
      const hairs = ['#2a1c14', '#5a3a20', '#1a1a1e', '#c89a4a', '#3a2a22'];
      for (let row = 0; row < 4; row++) {
        const y0 = row * 128;
        c.fillStyle = '#232a44';
        c.fillRect(0, y0, 1024, 128);
        c.fillStyle = '#161b30';
        c.fillRect(0, y0 + 104, 1024, 24);
        c.fillStyle = '#4a557c';
        c.fillRect(0, y0 + 102, 1024, 4);
        for (let x = 74; x < 1000; x += 40) {
          // seggiolino, spalle e braccia, testa, capelli
          c.fillStyle = '#35406a';
          c.fillRect(x - 3, y0 + 62, 34, 40);
          if (r() < 0.08) continue;
          const px = x + Math.floor(r() * 5) - 2;
          const y = y0 + 12 + Math.floor(r() * 12);
          const skin = skins[Math.floor(r() * skins.length)];
          c.fillStyle = shirts[Math.floor(r() * shirts.length)];
          c.beginPath();
          c.roundRect?.(px - 2, y + 36, 32, 62, 9);
          c.fill();
          if (r() < 0.4) {
            for (const a of [-4, 24]) c.fillRect(px + a, y + 8, 8, 40);
            c.fillStyle = skin;
            for (const a of [-4, 24]) c.fillRect(px + a, y, 8, 10);
          }
          c.fillStyle = skin;
          c.beginPath();
          c.arc(px + 14, y + 22, 12, 0, Math.PI * 2);
          c.fill();
          c.fillStyle = hairs[Math.floor(r() * hairs.length)];
          c.beginPath();
          c.arc(px + 14, y + 19, 12.5, Math.PI, Math.PI * 2);
          c.fill();
        }
        // scala
        c.fillStyle = '#8d97b4';
        c.fillRect(8, y0, 50, 128);
        c.fillStyle = '#6a7596';
        for (let k = 0; k < 4; k++) c.fillRect(8, y0 + k * 32 + 22, 50, 10);
        c.fillStyle = '#ffd23f';
        c.fillRect(4, y0, 4, 128);
        c.fillRect(58, y0, 4, 128);
      }
    });
    this.crowdTex = crowd;
    const [blue, red] = TEAMS.map((t) => mixColor(THREE, t.css, '#ffffff', 0.32).multiplyScalar(shade * 0.78));
    const grey = new THREE.Color('#ffffff').multiplyScalar(shade * 0.78);
    const tint = (p) => this.half((p.z + p.nz * CORNER) * 0.5, grey, blue, red);
    const crowdMat = new THREE.MeshBasicMaterial({ map: crowd, vertexColors: true });
    this.add(this.around([[STAND + 1, 2.2, 0], [STAND + 25, 19, 3.5]], { tile: 16, color: tint }), crowdMat);
    this.add(this.around([[STAND + 27, 24, 0], [STAND + 49, 43, 3.5]], { tile: 16, color: tint }), crowdMat);
    // cemento: parapetti, corridoi e retro
    const concrete = new THREE.MeshStandardMaterial({ color: this.look.stars ? '#5a6480' : '#aab0bf', roughness: 0.9, side: THREE.DoubleSide });
    // corridoio scuro attorno al campo, anche sotto alla curva (da fuori la curva non si vede)
    const tiles = image(THREE, 128, 128, (c) => {
      c.fillStyle = '#2b3557';
      c.fillRect(0, 0, 128, 128);
      c.fillStyle = '#344069';
      c.beginPath();
      c.moveTo(0, 128);
      c.lineTo(64, 64);
      c.lineTo(128, 128);
      c.moveTo(0, 64);
      c.lineTo(64, 0);
      c.lineTo(128, 64);
      c.lineTo(128, 96);
      c.lineTo(64, 32);
      c.lineTo(0, 96);
      c.fill();
      c.strokeStyle = '#4a5a8c';
      c.lineWidth = 3;
      c.strokeRect(0, 0, 128, 128);
    });
    this.add(this.around([[-FILLET, -0.06, 0], [STAND, -0.06, (STAND + FILLET) / 4]], { tile: 4, color: (p) => this.half(p.z + p.nz * CORNER, '#ffffff', ...TEAMS.map((t) => mixColor(THREE, '#ffffff', t.css, 0.35))).multiplyScalar(this.look.stars ? 0.55 : 0.85) }), new THREE.MeshBasicMaterial({ map: tiles, vertexColors: true, side: THREE.DoubleSide }));
    this.add(this.around([[STAND + 25, 19], [STAND + 26.5, 19], [STAND + 26.5, 21]]), concrete);
    this.add(this.around([[STAND + 49, 43], [STAND + 52, 43], [STAND + 52, 52]]), concrete);
    this.buildRoof();
    // cartelloni luminosi a bordo campo e tra i due anelli, che scorrono: le stesse parole che in Super Ayo World si scrivono
    // con le monete (richiesta dell'autore)
    const colors = ['#ffd23f', '#4fa8ff', '#ff5ab4', '#5fe06a', '#ff8a3c', '#b58cff', '#ff5a5f', '#5fe0ff', '#ffffff'];
    const board = image(THREE, 4096, 64, (c) => {
      c.fillStyle = '#0d1126';
      c.fillRect(0, 0, 4096, 64);
      c.textBaseline = 'middle';
      // le lettere più grandi possibile, con lo stesso spazio tra una parola e l'altra
      let size = 42;
      const widths = () => {
        c.font = `${size}px "Press Start 2P", monospace`;
        return COIN_WORDS.map((w) => c.measureText(w).width);
      };
      while (size > 12 && widths().reduce((a, b) => a + b, 0) > 4096 - COIN_WORDS.length * 70) size -= 2;
      const each = widths();
      const gap = (4096 - each.reduce((a, b) => a + b, 0)) / COIN_WORDS.length;
      let x = gap / 2;
      COIN_WORDS.forEach((w, i) => {
        c.fillStyle = colors[i % colors.length];
        c.fillText(w, x, 35);
        x += each[i];
        c.fillRect(x + gap / 2 - 5, 27, 10, 10);
        x += gap;
      });
    });
    this.boardTex = board;
    const boardMat = new THREE.MeshBasicMaterial({ map: board, toneMapped: false });
    board.repeat.set(1, 1);
    this.add(this.around([[STAND, -0.1, 0], [STAND, 2.1, 1]], { tile: 168 }), boardMat);
    this.add(this.around([[STAND + 26.6, 21, 0], [STAND + 26.6, 24, 1]], { tile: 252 }), boardMat);
    this.buildScreens();
    this.buildFloodlights();
    this.buildFans();
  }

  // Tetto sopra alle tribune: travi, pannelli scuri, una fila di fari accesi sul bordo.
  buildRoof() {
    const THREE = this.THREE;
    const night = this.look.stars;
    const truss = image(THREE, 256, 256, (c) => {
      c.fillStyle = night ? '#151b30' : '#3a4460';
      c.fillRect(0, 0, 256, 256);
      c.strokeStyle = night ? '#3d4a74' : '#7c89ac';
      c.lineWidth = 9;
      c.strokeRect(0, 0, 256, 256);
      c.lineWidth = 5;
      c.beginPath();
      c.moveTo(0, 0);
      c.lineTo(128, 256);
      c.lineTo(256, 0);
      c.stroke();
      c.beginPath();
      c.moveTo(0, 128);
      c.lineTo(256, 128);
      c.stroke();
    });
    const under = new THREE.MeshBasicMaterial({ map: truss, side: THREE.DoubleSide });
    this.add(this.around([[STAND + 24, 52.5, 0], [STAND + 53, 50, 2]], { tile: 14 }), under);
    const edge = new THREE.MeshStandardMaterial({ color: '#e9edf6', roughness: 0.4, metalness: 0.3, side: THREE.DoubleSide });
    this.add(this.around([[STAND + 24, 51.6], [STAND + 23.6, 53], [STAND + 24, 54.4], [STAND + 54, 52], [STAND + 54, 0]]), edge);
    // fari: uno ogni pochi metri lungo il bordo, con l'alone
    const ring = this.outline();
    const total = ring[ring.length - 1].s;
    const spots = [];
    const count = 44;
    let i = 0;
    for (let k = 0; k < count; k++) {
      const s = (k / count) * total;
      while (ring[i + 1].s < s) i++;
      const [p, q] = [ring[i], ring[i + 1]];
      const u = (s - p.s) / Math.max(0.001, q.s - p.s);
      const at = (key) => p[key] + (q[key] - p[key]) * u;
      const off = CORNER + STAND + 24.5;
      spots.push([at('x') + at('nx') * off, 51.4, at('z') + at('nz') * off]);
    }
    const bulbs = new THREE.InstancedMesh(new THREE.SphereGeometry(0.75, 10, 6), new THREE.MeshBasicMaterial({ color: new THREE.Color('#fff6df').multiplyScalar(0.7 + this.look.lamps * 0.8), toneMapped: false }), count);
    spots.forEach((p, k) => bulbs.setMatrixAt(k, this.matrix(...p)));
    this.scene.add(bulbs);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(spots.flat(), 3));
    this.scene.add(new THREE.Points(g, new THREE.PointsMaterial({ map: this.glowTexture(), color: '#fff2d0', size: 9 + this.look.lamps * 7, transparent: true, opacity: 0.35 + this.look.lamps * 0.5, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })));
  }

  // Bandiere che sventolano tra il pubblico, flash dei telefoni e coriandoli per i gol.
  buildFans() {
    const THREE = this.THREE;
    const r = rng(5);
    const ring = this.outline();
    const spot = (k) => {
      const p = ring[Math.floor(r() * (ring.length - 1))];
      const off = CORNER + STAND + 2 + k * 23;
      return [p.x + p.nx * off + (r() - 0.5) * 3, 3.4 + k * 16.8, p.z + p.nz * off + (r() - 0.5) * 3];
    };
    const flag = new THREE.PlaneGeometry(4.4, 2.8, 8, 1).translate(2.2, 0, 0);
    this.flags = new THREE.InstancedMesh(flag, new THREE.MeshBasicMaterial({ color: '#ffffff', side: THREE.DoubleSide }), 34);
    this.flags.frustumCulled = false;
    this.wave = { value: 0 };
    this.flags.material.onBeforeCompile = (s) => {
      s.uniforms.wave = this.wave;
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float wave;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          float far = position.x / 4.4;
          float turn = wave * 5.0 + instanceMatrix[3][0] * 0.7 + instanceMatrix[3][2];
          transformed.z += sin(position.x * 1.9 - turn * 1.6) * 0.5 * far;
          transformed.y += sin(turn * 0.5) * far * 1.1;`);
    };
    for (let i = 0; i < 34; i++) {
      const p = spot(r() * 0.9);
      const team = p[2] > 6 ? 0 : p[2] < -6 ? 1 : i % 2;
      const m = this.matrix(p[0], p[1] + 2, p[2], Math.atan2(-p[0], -p[2]) + (r() - 0.5) * 0.8);
      this.flags.setMatrixAt(i, m);
      this.flags.setColorAt(i, new THREE.Color(r() < 0.25 ? '#ffffff' : r() < 0.3 ? '#ffd23f' : TEAMS[team].css).multiplyScalar(0.55 + this.look.crowd * 0.5));
    }
    this.scene.add(this.flags);
    // flash: pochi punti che si accendono a caso
    this.shots = Array.from({ length: 26 }, () => ({ wait: r() * 6 }));
    const g = new THREE.BufferGeometry();
    this.shotPos = new Float32Array(this.shots.length * 3).fill(-500);
    g.setAttribute('position', new THREE.BufferAttribute(this.shotPos, 3));
    this.shotPoints = new THREE.Points(g, new THREE.PointsMaterial({ map: this.glowTexture(), color: '#ffffff', size: 7, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false }));
    this.shotPoints.frustumCulled = false;
    this.scene.add(this.shotPoints);
    this.shotSpot = () => spot(Math.random());
    // coriandoli
    this.confetti = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.34, 0.2), new THREE.MeshBasicMaterial({ color: '#ffffff', side: THREE.DoubleSide, toneMapped: false }), 170);
    this.confetti.frustumCulled = false;
    this.confetti.visible = false;
    this.paper = [];
    this.scene.add(this.confetti);
  }

  throwConfetti(x, z, team) {
    const c = this._c ?? (this._c = new this.THREE.Color());
    const colors = [TEAMS[team].css, '#ffffff', '#ffd23f'];
    this.paper = Array.from({ length: this.confetti.count }, (_, i) => {
      this.confetti.setColorAt(i, c.set(colors[i % 3]));
      const a = Math.random() * Math.PI * 2;
      const v = 4 + Math.random() * 17;
      return { x, y: 2 + Math.random() * 4, z: z * 0.97, vx: Math.cos(a) * v, vy: 10 + Math.random() * 13, vz: -Math.sign(z) * Math.abs(Math.sin(a)) * v, a: Math.random() * 6, s: 3 + Math.random() * 7 };
    });
    this.confetti.instanceColor.needsUpdate = true;
    this.confetti.visible = true;
    this.paperTime = 5;
  }

  updateFans(dt) {
    this.wave.value = this.time * (this.cheer > 0 ? 1.7 : 1);
    this.shots.forEach((s, i) => {
      s.wait -= dt * (this.cheer > 0 ? 7 : 1);
      if (s.wait > 0) return;
      if (s.on) {
        this.shotPos[i * 3 + 1] = -500;
        s.wait = 1 + Math.random() * 7;
      } else {
        this.shotPos.set(this.shotSpot(), i * 3);
        s.wait = 0.09;
      }
      s.on = !s.on;
    });
    this.shotPoints.geometry.attributes.position.needsUpdate = true;
    if (!this.confetti.visible) return;
    this.paperTime -= dt;
    this.confetti.visible = this.paperTime > 0;
    const q = this._q ?? (this._q = new this.THREE.Quaternion());
    const e = this._e;
    const p = this._v ?? (this._v = new this.THREE.Vector3());
    const size = Math.min(1, this.paperTime);
    const drag = Math.exp(-1.7 * dt);
    this.paper.forEach((o, i) => {
      o.vx *= drag;
      o.vz *= drag;
      o.vy = Math.max(-2.6, o.vy * drag - 9 * dt);
      o.x += (o.vx + Math.sin(this.time * 3 + i) * 0.7) * dt;
      o.y = Math.max(0.05, o.y + o.vy * dt);
      o.z += o.vz * dt;
      o.a += o.s * dt * (o.y > 0.06 ? 1 : 0);
      q.setFromEuler(e.set(o.a, o.a * 0.7, i));
      this.confetti.setMatrixAt(i, this._m.compose(p.set(o.x, o.y, o.z), q, this._s.setScalar(size)));
    });
    this.confetti.instanceMatrix.needsUpdate = true;
  }

  // Due maxi schermi dietro alle porte, col risultato.
  buildScreens() {
    const THREE = this.THREE;
    this.screen = document.createElement('canvas');
    this.screen.width = SCREEN.w;
    this.screen.height = SCREEN.h;
    this.screenTex = new THREE.CanvasTexture(this.screen);
    this.screenTex.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.MeshBasicMaterial({ map: this.screenTex, toneMapped: false });
    const frame = new THREE.MeshStandardMaterial({ color: '#20263a', roughness: 0.6, metalness: 0.4 });
    for (const s of [-1, 1]) {
      const g = new THREE.Group();
      const back = new THREE.Mesh(new THREE.BoxGeometry(38, 17.5, 1.4), frame);
      back.position.z = -0.8;
      g.add(back, new THREE.Mesh(new THREE.PlaneGeometry(36, 15.75), mat));
      for (const x of [-13, 13]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.6, 26, 10), frame);
        leg.position.set(x, -20, -1.6);
        g.add(leg);
      }
      g.position.set(0, 33, s * (HZ + STAND + 22));
      g.rotation.y = s > 0 ? Math.PI : 0;
      this.scene.add(g);
    }
    this.setScreen([0, 0], '3:00');
  }

  setScreen(score, clock, shout = null, color = '#ffd23f') {
    const key = `${score}|${clock}|${shout}`;
    if (this.screenKey === key) return;
    this.screenKey = key;
    const c = this.screen.getContext('2d');
    const { w, h } = SCREEN;
    c.fillStyle = '#0d1126';
    c.fillRect(0, 0, w, h);
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    const text = (source, x, y, size, fill) => {
      const str = tr(source);
      const font = fontFor(str, size);
      c.direction = font.script && isRtl() ? 'rtl' : 'ltr';
      c.font = `${font.size}px ${font.family}`;
      const k = Math.min(1, (w - 30) / c.measureText(str).width);
      c.save();
      c.translate(x, y);
      c.scale(k, k);
      c.fillStyle = fill;
      c.fillText(str, 0, 0);
      c.restore();
    };
    if (shout) text(shout, w / 2, h / 2 + 6, 80, color);
    else {
      c.fillStyle = TEAMS[0].deep;
      c.fillRect(0, 0, 170, h);
      c.fillStyle = TEAMS[1].deep;
      c.fillRect(w - 170, 0, 170, h);
      text(String(score[0]), 88, h / 2 + 6, 104, '#ffffff');
      text(String(score[1]), w - 82, h / 2 + 6, 104, '#ffffff');
      text(clock, w / 2 + 2, h / 2 + 4, 36, '#ffd23f');
    }
    this.screenTex.needsUpdate = true;
  }

  // Quattro torri faro negli angoli.
  buildFloodlights() {
    const THREE = this.THREE;
    const steel = new THREE.MeshStandardMaterial({ color: '#4a5268', roughness: 0.6, metalness: 0.5 });
    const k = this.look.lamps;
    const bulb = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffffff').multiplyScalar(0.6 + k), toneMapped: false });
    const halo = image(THREE, 64, 64, (c) => {
      const g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
      g.addColorStop(0, 'rgba(255,255,255,0.9)');
      g.addColorStop(0.25, 'rgba(220,235,255,0.4)');
      g.addColorStop(1, 'rgba(200,220,255,0)');
      c.fillStyle = g;
      c.fillRect(0, 0, 64, 64);
    });
    const move = (x, y, z) => new THREE.Matrix4().makeTranslation(x, y, z);
    const pole = this.merge([
      { geo: new THREE.CylinderGeometry(0.9, 1.6, 74, 10), matrix: move(0, 37, 0) },
      { geo: new THREE.BoxGeometry(15, 10, 1.2), matrix: move(0, 77, 0) },
    ]);
    const towers = [];
    const bulbs = [];
    const o = new THREE.Object3D();
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        o.position.set(sx * (HX + STAND + 45), 0, sz * (HZ + STAND + 42));
        o.lookAt(0, 0, 0);
        o.updateMatrix();
        towers.push(o.matrix.clone());
        for (let i = 0; i < 12; i++) bulbs.push(o.matrix.clone().multiply(move((i % 4) * 3.4 - 5.1, 80 - Math.floor(i / 4) * 3, 0.7)).scale(new THREE.Vector3(1, 1, 0.4)));
        if (k > 0.3) {
          const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: halo, transparent: true, opacity: k * 0.75, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
          s.scale.setScalar(46);
          s.position.set(0, 77, 2).applyMatrix4(o.matrix);
          this.scene.add(s);
        }
      }
    }
    this.instance(pole, steel, towers, { shadow: false });
    this.instance(new THREE.SphereGeometry(0.95, 10, 8), bulb, bulbs, { shadow: false });
  }

  // ------------------------------------------------------------------ cosa succede

  // Gol: esplosione del colore di chi ha segnato, lampo, pubblico in festa.
  goal(x, y, z, team) {
    const { glow, css } = TEAMS[team];
    const white = [1.6, 1.6, 1.6];
    this.particles.burst(x, y, z, [glow, white, [1.6, 1.2, 0.3]], 260, 30, 1.5, 0.9);
    for (let i = 0; i < 60; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = 6 + Math.random() * 16;
      this.particles.puff({ x, y, z, vx: Math.cos(a) * s, vy: Math.random() * 12, vz: Math.sin(a) * s, life: 1.4, size: 1.6, grow: 5, color: glow.map((c) => 0.45 + c * 0.35), drag: 2.4, alpha: 0.5 });
    }
    this.flash = 1;
    this.goalLight.color.set(css);
    this.goalLight.position.set(x, Math.max(3, y), z - Math.sign(z) * 4);
    this.shock.position.set(x, y, z);
    this.shock.material.color.set(css);
    this.cheer = 4;
    this.cheerTeam = team;
    this.throwConfetti(x, z, team);
  }

  demo(x, y, z) {
    this.particles.burst(x, y + 0.8, z, [[1.8, 0.8, 0.2], [1.6, 1.3, 0.5], [1.2, 1.2, 1.2]], 60, 15, 0.9, 0.7);
    for (let i = 0; i < 18; i++) {
      this.particles.puff({ x, y: y + 0.6, z, vx: (Math.random() - 0.5) * 12, vy: Math.random() * 7, vz: (Math.random() - 0.5) * 12, life: 1, size: 1, grow: 2.8, color: [0.3, 0.3, 0.34], drag: 2.5, alpha: 0.6 });
    }
  }

  tintBall(team) {
    this.ballTint.set(team < 0 ? '#ffffff' : TEAMS[team].css);
  }

  // Posizione e rotolamento del pallone; land: dove cadrà ({ x, z, t }) o null.
  showBall(x, y, z, vx, vy, vz, dt, land, visible = true) {
    const { ball } = this;
    ball.visible = this.ballRing.visible = this.ballSpot.visible = visible;
    this.landRing.visible = visible && Boolean(land) && y > BALL_R + 1.2;
    if (!visible) return;
    ball.position.set(x, y, z);
    const v = Math.hypot(vx, vz);
    if (v > 0.05 && dt > 0) {
      const q = this.rollQ ?? (this.rollQ = new this.THREE.Quaternion());
      const axis = this.rollAxis ?? (this.rollAxis = new this.THREE.Vector3());
      q.setFromAxisAngle(axis.set(vz / v, 0, -vx / v), (v / BALL_R) * dt);
      ball.quaternion.premultiply(q).normalize();
    }
    const up = Math.max(0, y - BALL_R);
    const floor = Math.abs(z) < HZ + GOAL.depth;
    this.ballRing.visible = this.ballSpot.visible = floor;
    this.ballRing.position.set(x, 0.07, z);
    this.ballRing.scale.setScalar(1 + Math.min(1, up / 12) * 0.9);
    this.ballRing.material.opacity = 0.35 + Math.min(0.6, up / 5);
    this.ballRing.material.color.copy(this.ballTint);
    this.ballSpot.position.set(x, 0.065, z);
    this.ballSpot.material.opacity = 0.32 / (1 + up * 0.25);
    if (this.landRing.visible) {
      this.landRing.position.set(land.x, 0.08, land.z);
      this.landRing.scale.setScalar(1 + Math.min(2, land.t) * 0.9);
      this.landRing.rotation.z = this.time * 2;
    }
  }

  // ------------------------------------------------------------------ ogni fotogramma

  // pads: quelle della partita, con `wait` (secondi prima che tornino)
  update(dt, focus, pads = null) {
    this.time += dt;
    const t = this.time;
    this.sun.target.position.copy(focus);
    this.sun.position.copy(focus).addScaledVector(this.sunDir, 120);
    this.sky.position.copy(this.camera.position);
    this.boardTex.offset.x = (t * 0.01) % 1;
    this.curveLights.opacity = 0.75 + Math.sin(t * 2.4) * 0.25;
    // il pubblico saltella (di più dopo un gol)
    this.cheer = Math.max(0, this.cheer - dt);
    const hop = this.cheer > 0 ? 0.05 : 0.008;
    this.crowdTex.offset.y = -Math.abs(Math.sin(t * (this.cheer > 0 ? 9 : 4))) * hop;
    this.ballMat.emissive.lerp(this.ballTint, Math.min(1, dt * 10));
    const m = this._m ?? (this._m = new this.THREE.Matrix4());
    this._s ??= new this.THREE.Vector3();
    this._e ??= new this.THREE.Euler();
    this.pads.forEach((p, i) => {
      const on = pads ? (pads[i].wait > 0 ? 0 : 1) : 1;
      p.on += (on - p.on) * Math.min(1, dt * (on ? 5 : 14));
      const k = Math.max(0.001, p.on);
      if (p.big) {
        const { can, orbit, beam, halo } = this.cans;
        const e = this._e;
        m.makeRotationFromEuler(e.set(0.18, t * 1.6 + i, 0)).scale(this._s.setScalar(k * 0.95)).setPosition(p.x, 1.8 + Math.sin(t * 2 + i) * 0.16, p.z);
        can.setMatrixAt(p.i, m);
        m.makeRotationFromEuler(e.set(Math.PI / 2 + Math.sin(t * 1.3 + i) * 0.35, Math.cos(t * 1.7 + i) * 0.35, 0)).scale(this._s.setScalar(k)).setPosition(p.x, 1.75 * k, p.z);
        orbit.setMatrixAt(p.i, m);
        beam.setMatrixAt(p.i, m.makeScale(k, k, k).setPosition(p.x, 1.7 * k, p.z));
        halo.setMatrixAt(p.i, m.makeScale(k, 1, k).setPosition(p.x, 0.2, p.z));
      } else {
        m.makeScale(k, 1, k).setPosition(p.x, 0.13, p.z);
        this.padGlow.setMatrixAt(p.i, m);
        m.makeRotationY(t * 2.2 + i).scale(this._s.set(k, k * 1.25, k)).setPosition(p.x, 0.72 + Math.sin(t * 3 + i) * 0.08, p.z);
        // davanti alla telecamera coprirebbe mezzo schermo
        if (this.camera.position.distanceToSquared(this._s.set(p.x, 1, p.z)) < 30) m.makeScale(0, 0, 0);
        this.padGems.setMatrixAt(p.i, m);
      }
    });
    for (const o of [this.padGlow, this.padGems, ...Object.values(this.cans)]) o.instanceMatrix.needsUpdate = true;
    this.flash = Math.max(0, this.flash - dt * 0.9);
    this.goalLight.intensity = this.flash * 900;
    this.shock.visible = this.flash > 0;
    if (this.shock.visible) {
      this.shock.scale.setScalar(2 + (1 - this.flash) * 46);
      this.shock.material.opacity = this.flash ** 2 * 0.35;
    }
    this.updateFans(dt);
    this.particles.update(dt);
  }

  // Dal punto del campo al punto dello schermo; z < 0 = dietro la telecamera.
  project(x, y, z) {
    const v = this._p ?? (this._p = new this.THREE.Vector3());
    v.set(x, y, z).applyMatrix4(this.camera.matrixWorldInverse);
    const depth = -v.z;
    v.applyMatrix4(this.camera.projectionMatrix);
    return { x: (v.x * 0.5 + 0.5) * this.W, y: (-v.y * 0.5 + 0.5) * this.H, depth };
  }
}
