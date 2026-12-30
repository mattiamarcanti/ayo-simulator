// Ayo Battle: pioggia, neve, polvere, scintille... attorno alla telecamera (campo `weather` di themes.js). È un solo disegno:
// ogni goccia si muove da sola nello shader e, uscita da un lato del riquadro attorno a dove si guarda, rientra dall'altro.
import { getThree } from '../ayoVolley/three.js';

const BOX = [34, 9, 24]; // riquadro attorno alla telecamera, in caselle

// n: quante; vel: caselle al secondo; len: lunghezza della riga (0 = puntino); size: grandezza del puntino; sway: oscillazione
export const WEATHER = {
  rain: { n: 260, vel: [-1.5, -15, 1], len: 0.5, colors: ['#c4d6f6'], alpha: 0.5 },
  drips: { n: 60, vel: [0, -9, 0], len: 0.34, colors: ['#b8f080', '#8fd0a0'], alpha: 0.75 },
  snow: { n: 220, vel: [0.7, -1.5, 0.5], size: 0.13, sway: 0.5, colors: ['#ffffff'], alpha: 0.9 },
  dust: { n: 110, vel: [2.6, -0.15, 0.7], size: 0.09, sway: 0.4, colors: ['#fff0c8', '#f0d49a'], alpha: 0.6 },
  sparks: { n: 80, vel: [0.4, 1.7, 0.1], size: 0.11, sway: 0.5, colors: ['#ffb03a', '#ff7a2a', '#ffe48a'], alpha: 0.95, glow: true },
  confetti: { n: 150, vel: [0.4, -1.3, 0.3], size: 0.15, sway: 0.7, colors: ['#ff5c8a', '#ffd23f', '#5cc8ff', '#7ae582', '#c58cff'], alpha: 0.95, square: true },
};

export class Weather {
  constructor(arena, id) {
    const THREE = getThree();
    const w = WEATHER[id];
    this.arena = arena;
    const per = w.len ? 2 : 1;
    const base = [];
    const color = [];
    const tip = [];
    const c = new THREE.Color();
    for (let i = 0; i < w.n; i++) {
      const at = [Math.random() * BOX[0], Math.random() * BOX[1], Math.random() * BOX[2]];
      c.set(w.colors[i % w.colors.length]).convertLinearToSRGB();
      for (let k = 0; k < per; k++) {
        base.push(...at);
        color.push(c.r, c.g, c.b);
        tip.push(k);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(base, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
    g.setAttribute('tip', new THREE.Float32BufferAttribute(tip, 1));
    const speed = Math.hypot(...w.vel);
    this.material = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: w.glow ? THREE.AdditiveBlending : THREE.NormalBlending,
      uniforms: {
        time: arena.uniforms.time, center: { value: new THREE.Vector3() }, scale: { value: 1 },
        box: { value: new THREE.Vector3(...BOX) }, vel: { value: new THREE.Vector3(...w.vel) },
        tail: { value: new THREE.Vector3(...w.vel.map((v) => (v / speed) * (w.len ?? 0))) },
        size: { value: w.size ?? 0 }, sway: { value: w.sway ?? 0 }, alpha: { value: w.alpha },
      },
      vertexShader: `attribute float tip; attribute vec3 color; varying vec3 vColor;
        uniform float time, scale, size, sway; uniform vec3 center, box, vel, tail;
        void main() {
          vColor = color;
          vec3 p = position + vel * time;
          p.x += sin(time * 1.3 + position.z * 3.0) * sway;
          vec3 low = vec3(center.x - box.x * 0.5, 0.0, center.z - box.z * 0.5);
          p = low + mod(p - low, box) + tail * tip;
          vec4 mv = viewMatrix * vec4(p, 1.0);
          gl_PointSize = size * scale / max(0.1, -mv.z);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `varying vec3 vColor; uniform float alpha;
        void main() {
          ${w.len || w.square ? '' : 'if (distance(gl_PointCoord, vec2(0.5)) > 0.5) discard;'}
          gl_FragColor = vec4(vColor, alpha);
        }`,
    });
    this.mesh = new THREE[w.len ? 'LineSegments' : 'Points'](g, this.material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 5;
    arena.scene.add(this.mesh);
  }

  update() {
    const { arena, material: { uniforms: u } } = this;
    u.center.value.copy(arena.look);
    u.scale.value = (arena.H * arena.pixelRatio) / (2 * Math.tan((arena.camera.fov * Math.PI) / 360));
  }
}
