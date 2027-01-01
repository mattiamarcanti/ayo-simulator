// Particelle di Ayo Kart: scintille della derapata, fiamme del turbo, polvere sull'erba, fumo quando si
// viene colpiti, schizzi d'acqua, brillantini delle monete e dei cubi. Due gruppi di punti (THREE.Points):
// uno che "somma la luce" (scintille, fiamme, brillantini) e uno normale (fumo, polvere, acqua).
import { getThree } from '../ayoVolley/three.js';
import { dotTexture } from './textures.js';

const MAX = 1200;

class Pool {
  constructor(scene, world, additive) {
    const THREE = getThree();
    this.world = world;
    this.pos = new Float32Array(MAX * 3);
    this.col = new Float32Array(MAX * 3);
    this.size = new Float32Array(MAX);
    this.alpha = new Float32Array(MAX);
    this.p = Array.from({ length: MAX }, () => ({ life: 0 }));
    this.next = 0;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('color', new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('size', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('alpha', new THREE.BufferAttribute(this.alpha, 1).setUsage(THREE.DynamicDrawUsage));
    this.geometry = g;
    this.material = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      uniforms: { map: { value: world.dot }, scale: { value: 400 }, near: { value: 0 } }, // near: più vicine di così (metri) alla telecamera svaniscono; 0 = mai
      vertexShader: `attribute float size; attribute float alpha; attribute vec3 color;
        varying vec3 vColor; varying float vAlpha; uniform float scale; uniform float near;
        void main() {
          vColor = color; vAlpha = alpha;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          if (near > 0.0) vAlpha *= smoothstep(near * 0.45, near, -mv.z);
          gl_PointSize = size * scale / max(0.1, -mv.z);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `uniform sampler2D map; varying vec3 vColor; varying float vAlpha;
        void main() {
          float a = texture2D(map, gl_PointCoord).a * vAlpha;
          if (a < 0.01) discard;
          gl_FragColor = vec4(vColor, a);
        }`,
    });
    this.points = new THREE.Points(g, this.material);
    this.points.frustumCulled = false;
    this.points.renderOrder = additive ? 5 : 4;
    scene.add(this.points);
  }

  // { x, y, z, vx, vy, vz, life, size, grow, color: [r, g, b], gravity, drag, alpha }
  emit(o) {
    const p = this.p[this.next];
    this.next = (this.next + 1) % MAX;
    p.x = o.x; p.y = o.y; p.z = o.z;
    p.vx = o.vx ?? 0; p.vy = o.vy ?? 0; p.vz = o.vz ?? 0;
    p.life = p.max = o.life ?? 0.5;
    p.size = o.size ?? 0.3;
    p.grow = o.grow ?? 0;
    p.r = o.color[0]; p.g = o.color[1]; p.b = o.color[2];
    p.gravity = o.gravity ?? 0;
    p.drag = o.drag ?? 0;
    p.a = o.alpha ?? 1;
  }

  update(dt) {
    const { pos, col, size, alpha } = this;
    for (let i = 0; i < MAX; i++) {
      const p = this.p[i];
      if (p.life <= 0) {
        alpha[i] = 0;
        size[i] = 0;
        continue;
      }
      p.life -= dt;
      const k = Math.max(0, 1 - p.drag * dt);
      p.vx *= k; p.vy = p.vy * k - p.gravity * dt; p.vz *= k;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      const t = Math.max(0, p.life / p.max);
      pos[i * 3] = p.x; pos[i * 3 + 1] = p.y; pos[i * 3 + 2] = p.z;
      col[i * 3] = p.r; col[i * 3 + 1] = p.g; col[i * 3 + 2] = p.b;
      size[i] = p.size + p.grow * (1 - t);
      alpha[i] = p.a * Math.min(1, t * 2.5);
    }
    for (const key of ['position', 'color', 'size', 'alpha']) this.geometry.attributes[key].needsUpdate = true;
  }

  dispose() {
    this.geometry.dispose();
    this.material.dispose();
  }
}

export class Particles {
  constructor(scene, world) {
    world.dot = dotTexture();
    this.world = world;
    this.glow = new Pool(scene, world, true);
    this.smoke = new Pool(scene, world, false);
  }

  // Distanza sotto cui svaniscono davanti alla telecamera (Ayo Motorball: le fiamme del turbo coprivano la macchina).
  setNear(near) {
    this.glow.material.uniforms.near.value = near;
    this.smoke.material.uniforms.near.value = near;
  }

  update(dt) {
    // grandezza dei punti in base allo schermo (pixel veri) e all'apertura della telecamera
    const cam = this.world.camera;
    const h = this.world.H * this.world.pixelRatio;
    const scale = h / (2 * Math.tan((cam.fov * Math.PI) / 360));
    this.glow.material.uniforms.scale.value = scale;
    this.smoke.material.uniforms.scale.value = scale;
    this.glow.update(dt);
    this.smoke.update(dt);
  }

  spark(o) {
    this.glow.emit(o);
  }

  puff(o) {
    this.smoke.emit(o);
  }

  // Esplosione di brillantini colorati (cubo preso, moneta, colpo).
  burst(x, y, z, colors, count = 14, speed = 6, life = 0.6, size = 0.35) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const u = Math.random() * 2 - 1;
      const s = speed * (0.5 + Math.random() * 0.6);
      const r = Math.sqrt(1 - u * u);
      this.glow.emit({
        x, y, z, vx: Math.cos(a) * r * s, vy: Math.abs(u) * s + 2, vz: Math.sin(a) * r * s,
        life: life * (0.6 + Math.random() * 0.6), size, color: colors[i % colors.length], gravity: 9, drag: 1.5,
      });
    }
  }

  dispose() {
    this.glow.dispose();
    this.smoke.dispose();
    this.world.dot?.dispose();
  }
}

// Colori (lineari) usati spesso.
export const C = {
  white: [1, 1, 1],
  blue: [0.25, 0.65, 1.6],
  orange: [1.6, 0.6, 0.12],
  purple: [1.2, 0.35, 1.8],
  gold: [1.6, 1.15, 0.2],
  smoke: [0.55, 0.55, 0.6],
  dust: [0.75, 0.62, 0.4],
  grass: [0.35, 0.6, 0.25],
  water: [0.75, 0.9, 1.0],
  fire: [1.8, 0.7, 0.15],
};
