// Ayo Battle, reparto Laser melting: i raggi che lavorano dentro alle macchine (forma `laser` di props.js), visti dal vetro del
// tetto. Un punto luminoso corre sul pezzo e lascia la scia; ogni macchina ha il suo percorso e il suo colore. Sono solo luci
// sopra al tetto delle macchine, un disegno solo per tutte: a terra non arriva niente, così non si scambiano per un attacco.
import { getThree } from '../ayoVolley/three.js';

const TOP = 1.075; // appena sopra al vetro
const SIDE = 0.8;

export class Lasers {
  // cells: le caselle delle macchine, [x, z, casella] (casella: solo quelle che si possono rompere)
  constructor(arena, cells) {
    const THREE = getThree();
    const g = new THREE.PlaneGeometry(SIDE, SIDE).rotateX(-Math.PI / 2);
    const material = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { time: arena.uniforms.time },
      vertexShader: `varying vec2 vAt; varying vec2 vTile;
        void main() {
          vAt = uv * 2.0 - 1.0;
          vTile = instanceMatrix[3].xz;
          gl_Position = projectionMatrix * viewMatrix * instanceMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: `uniform float time; varying vec2 vAt; varying vec2 vTile;
        vec2 path(float t, float k) { return vec2(sin(t * (1.7 + k)), sin(t * 2.6 + k * 9.0)) * 0.62; }
        void main() {
          float k = fract(sin(dot(vTile, vec2(12.99, 78.23))) * 43758.5);
          float t = time * 1.5 + k * 40.0;
          vec3 color = k < 0.6 ? vec3(1.0, 0.05, 0.12) : k < 0.8 ? vec3(0.05, 1.0, 0.35) : vec3(0.1, 0.55, 1.0);
          float trail = 0.0;
          vec2 a = path(t, k);
          for (int i = 1; i <= 9; i++) {
            vec2 b = path(t - float(i) * 0.09, k);
            vec2 ab = b - a;
            float d = distance(vAt, a + ab * clamp(dot(vAt - a, ab) / max(1e-5, dot(ab, ab)), 0.0, 1.0));
            trail = max(trail, smoothstep(0.075, 0.02, d) * (1.0 - float(i) * 0.1));
            a = b;
          }
          float spot = distance(vAt, path(t, k));
          float glow = 0.05 / (spot * spot * 6.0 + 0.05) * smoothstep(1.0, 0.7, max(abs(vAt.x), abs(vAt.y)));
          gl_FragColor = vec4(color * (trail * 0.9 + glow) + vec3(1.0) * smoothstep(0.13, 0.05, spot), 1.0);
        }`,
    });
    this.mesh = new THREE.InstancedMesh(g, material, cells.length);
    this.index = new Map(); // casella -> numero
    const m = new THREE.Matrix4();
    cells.forEach(([x, z, k], i) => {
      this.mesh.setMatrixAt(i, m.makeTranslation(x + 0.5, TOP, z + 0.5));
      if (k != null) this.index.set(k, i);
    });
    this.mesh.frustumCulled = false;
    arena.scene.add(this.mesh);
  }

  // Macchina rotta: il suo raggio si spegne.
  off(k) {
    if (!this.index.has(k)) return;
    this.mesh.setMatrixAt(this.index.get(k), this.mesh.matrix.clone().makeScale(0, 0, 0));
    this.mesh.instanceMatrix.needsUpdate = true;
    this.index.delete(k);
  }
}
