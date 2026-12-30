// Ayo Battle: quello che vola e quello che si disegna a terra: i colpi (un disegno per ogni `kind` di kits.js),
// le esplosioni, le pozze, i coni e l'indicatore della mira.
import { getThree } from '../ayoVolley/three.js';
import { C } from '../ayoKart/particles.js';
import { mergeAll } from '../ayoKart/world.js';
import { blastR, coneR } from './match.js';
import { css } from './themes.js';

const COLORS = {
  volley: '#ffd23f', soccer: '#ffffff', note: '#5fe0a0', trap_note: '#ffa800', gold_disc: '#ffcf3f', platinum_disc: '#dfe9f5',
  star: '#ffe066', teabag: '#e0b070', petard: '#ff4a3a', question: '#c07aff', heart: '#ff2f7e', fries: '#ffd23f', hotdog: '#ff9a4a',
  crypto: '#ffcf3f', fireball: '#ff7a1a', wave: '#5ab8ff', voice: '#ff7ac8', flash: '#fff6c0', pulse: '#5ab8ff', heal: '#6af08a',
  dash: '#5fe0a0', figure_hero: '#ff4a4a', figure_robot: '#7fd0ff', figure_manga: '#ffb03a', katana: '#bfeaff',
  hammer: '#ffd9a0', shock: '#4fe0ff', bomb: '#ff8a2a', rocket: '#ff5a2a', bullet: '#ffb03a', // i boss (bosses.js)
  orb: '#ffe25a', cannonball: '#ff8a2a', // torri e cannoni (teams.js)
};
// Colpi che girano su se stessi mentre volano.
const SPIN = new Set(['note', 'trap_note', 'star', 'fries', 'hotdog', 'figure_hero', 'figure_robot', 'figure_manga']);
// Le action figure: colori di gambe, busto, braccia, testa e capelli.
const FIGURES = {
  figure_hero: { legs: '#2456c8', body: '#e0302f', arms: '#e0302f', head: '#f0b98a', hair: '#2a1a14' },
  figure_robot: { legs: '#6a7488', body: '#c8d2e0', arms: '#8a94a8', head: '#e4ebf5', hair: '#ffd23f' },
  figure_manga: { legs: '#f4f4f8', body: '#6a35c8', arms: '#f0b98a', head: '#f0b98a', hair: '#28d0c0' },
};

export const linear = (hex) => {
  const c = new (getThree().Color)(hex);
  return [c.r * 1.4, c.g * 1.4, c.b * 1.4];
};

// Immagine dei palloni: spicchi colorati o pentagoni.
function ballTexture(kind) {
  const THREE = getThree();
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 32;
  const c = canvas.getContext('2d');
  if (kind === 'volley') {
    ['#ffd23f', '#2f6fd6', '#ffffff', '#ffd23f', '#2f6fd6', '#ffffff', '#ffd23f', '#2f6fd6'].forEach((color, i) => {
      c.fillStyle = color;
      c.fillRect(i * 8, 0, 8, 32);
    });
  } else {
    c.fillStyle = '#ffffff';
    c.fillRect(0, 0, 64, 32);
    c.fillStyle = '#20222e';
    for (const [x, y] of [[6, 8], [22, 20], [38, 8], [54, 20], [14, 30], [46, 30], [30, 0], [62, 2]]) {
      c.beginPath();
      c.arc(x, y, 4.5, 0, 7);
      c.fill();
    }
  }
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// Disegno rotondo per le facce di dischi e monete (il cilindro usa l'immagine intera su sopra e sotto).
function roundTexture(kind) {
  const THREE = getThree();
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const c = canvas.getContext('2d');
  const dot = (r, color) => {
    c.fillStyle = color;
    c.beginPath();
    c.arc(64, 64, r, 0, 7);
    c.fill();
  };
  const crypto = kind === 'crypto';
  const [base, dark, light] = kind === 'platinum_disc' ? ['#cfdbe8', '#93a5ba', '#ffffff'] : ['#ffc21f', '#c98200', '#ffe98a'];
  c.fillStyle = base;
  c.fillRect(0, 0, 128, 128);
  if (crypto) {
    dot(64, dark);
    dot(56, base);
    c.fillStyle = '#7a4a00';
    c.font = 'bold 84px sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText('N', 64, 69);
    // le due stanghette sopra e sotto, come nei simboli delle monete
    for (const x of [48, 72]) for (const y of [14, 100]) c.fillRect(x, y, 8, 14);
  } else {
    // solchi, due riflessi a spicchio, etichetta e buco
    c.strokeStyle = dark;
    c.lineWidth = 2;
    for (let r = 30; r < 62; r += 6) {
      c.beginPath();
      c.arc(64, 64, r, 0, 7);
      c.stroke();
    }
    c.fillStyle = light;
    c.globalAlpha = 0.75;
    for (const a of [0.5, 0.5 + Math.PI]) {
      c.beginPath();
      c.moveTo(64, 64);
      c.arc(64, 64, 62, a, a + 0.55);
      c.fill();
    }
    c.globalAlpha = 1;
    dot(24, kind === 'platinum_disc' ? '#3f6fd6' : '#d6303f');
    dot(6, '#1a1c2c');
  }
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// Ampiezza vera di un attacco a ventaglio, al bordo: chi viene colpito ha il corpo largo coneR(0).
const coneAngle = (spec) => spec.angle + (coneR(0) * 2) / coneR(spec.range);

export class Effects {
  constructor(arena) {
    const THREE = getThree();
    this.THREE = THREE;
    this.arena = arena;
    this.scene = arena.scene;
    this.kinds = new Map();
    this.flying = new Map(); // colpo -> disegno
    this.marks = []; // disegni a terra che svaniscono
    this.puddles = new Map();
    this.textures = [];
    this.friendly = (owner) => owner.isPlayer; // i cerchi dei suoi lanci sono bianchi, quelli degli altri rossi
    this.circle = new THREE.CircleGeometry(1, 40);
    this.circle.rotateX(-Math.PI / 2);
    this.ringGeo = new THREE.RingGeometry(0.88, 1, 48);
    this.ringGeo.rotateX(-Math.PI / 2);
    this.buildAim();
  }

  // ------------------------------------------------------------------ colpi

  // Geometria e materiale di un tipo di colpo (fatti la prima volta che serve). size: raggio disegnato.
  kind(name) {
    if (this.kinds.has(name)) return this.kinds.get(name);
    const THREE = this.THREE;
    const color = COLORS[name] ?? '#ffffff';
    const plain = (g) => {
      const out = g.index ? g.toNonIndexed() : g;
      out.deleteAttribute('uv');
      return out;
    };
    const mat = (o = {}) => new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.35, roughness: 0.5, ...o });
    // pezzi di colori diversi in una geometria sola
    const paint = (g, hex) => {
      const out = plain(g);
      const { r, g: green, b } = new THREE.Color(hex);
      const { count } = out.attributes.position;
      out.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: count }, () => [r, green, b]).flat(), 3));
      return out;
    };
    const colored = () => new THREE.MeshStandardMaterial({ vertexColors: true, emissive: '#ffffff', emissiveIntensity: 0.06, roughness: 0.55 });
    let geometry;
    let material = mat();
    switch (name) {
      case 'volley':
      case 'soccer': {
        geometry = new THREE.SphereGeometry(1, 14, 10);
        const map = ballTexture(name);
        this.textures.push(map);
        material = new THREE.MeshStandardMaterial({ map, emissive: '#ffffff', emissiveMap: map, emissiveIntensity: 0.35, roughness: 0.6 });
        break;
      }
      case 'question': {
        // un punto interrogativo in piedi: il gancio, il puntino e dietro un bordo bianco, che lo stacca dal terreno
        const hook = new THREE.CatmullRomCurve3([[-0.6, 0.5], [-0.42, 0.92], [0, 1.1], [0.45, 0.93], [0.6, 0.5], [0.4, 0.12], [0.08, -0.14], [0, -0.52]].map(([x, y]) => new THREE.Vector3(x, y, 0)));
        const mark = (r, c, back) => [
          new THREE.TubeGeometry(hook, 26, r, 9), new THREE.SphereGeometry(r, 10, 8).translate(-0.6, 0.5, 0),
          new THREE.SphereGeometry(r, 10, 8).translate(0, -0.52, 0), new THREE.SphereGeometry(r * 1.2, 12, 9).translate(0, -1.12, 0),
        ].map((g) => paint(back ? g.scale(1, 1, 0.4).translate(0, 0, -0.2) : g, c));
        geometry = mergeAll(THREE, [...mark(0.23, '#9a3df0', false), ...mark(0.34, '#ffffff', true)]);
        material = new THREE.MeshStandardMaterial({ vertexColors: true, emissive: '#7a35c8', emissiveIntensity: 0.3, roughness: 0.5 });
        break;
      }
      case 'note':
      case 'trap_note': {
        const head = plain(new THREE.SphereGeometry(0.62, 10, 8));
        const stem = plain(new THREE.BoxGeometry(0.2, 2, 0.2));
        stem.translate(0.5, 1, 0);
        const flag = plain(new THREE.BoxGeometry(0.7, 0.28, 0.2));
        flag.translate(0.85, 1.8, 0);
        geometry = mergeAll(THREE, [head, stem, flag]);
        if (name === 'trap_note') material = mat({ emissiveIntensity: 0.35 });
        break;
      }
      case 'gold_disc':
      case 'platinum_disc':
      case 'crypto': {
        geometry = new THREE.CylinderGeometry(1, 1, 0.24, 32);
        const map = roundTexture(name);
        this.textures.push(map);
        material = new THREE.MeshStandardMaterial({ map, emissive: '#ffffff', emissiveMap: map, emissiveIntensity: 0.4, roughness: 0.35 });
        break;
      }
      case 'heart': {
        const s = new THREE.Shape();
        s.moveTo(0, -1);
        s.bezierCurveTo(-0.5, -0.55, -1.15, -0.1, -1.1, 0.42);
        s.bezierCurveTo(-1.05, 0.98, -0.25, 1.08, 0, 0.5);
        s.bezierCurveTo(0.25, 1.08, 1.05, 0.98, 1.1, 0.42);
        s.bezierCurveTo(1.15, -0.1, 0.5, -0.55, 0, -1);
        geometry = new THREE.ExtrudeGeometry(s, { depth: 0.3, bevelEnabled: true, bevelSize: 0.1, bevelThickness: 0.12, bevelSegments: 2, curveSegments: 10 });
        geometry.rotateX(-0.95); // quasi sdraiato: dall'alto si legge bene
        material = mat({ emissiveIntensity: 0.25 });
        break;
      }
      case 'star': {
        const s = new THREE.Shape();
        for (let i = 0; i < 10; i++) {
          const a = (i * Math.PI) / 5 + Math.PI / 2;
          const d = i % 2 ? 0.5 : 1.15;
          if (i) s.lineTo(Math.cos(a) * d, Math.sin(a) * d);
          else s.moveTo(Math.cos(a) * d, Math.sin(a) * d);
        }
        geometry = new THREE.ExtrudeGeometry(s, { depth: 0.35, bevelEnabled: false });
        geometry.rotateX(-Math.PI / 2);
        break;
      }
      case 'teabag': {
        const bag = plain(new THREE.BoxGeometry(1.5, 1.7, 0.6));
        const tag = plain(new THREE.BoxGeometry(0.7, 0.7, 0.12));
        tag.translate(0.2, 1.7, 0);
        geometry = mergeAll(THREE, [bag, tag]);
        break;
      }
      case 'petard': {
        // petardo gigante: cilindro rosso con le fasce chiare e la miccia
        const part = (r, h, y, c) => paint(new THREE.CylinderGeometry(r, r, h, 18).translate(0, y, 0), c);
        geometry = mergeAll(THREE, [
          part(0.6, 2, 0, '#e02a2a'), part(0.63, 0.24, 0.72, '#ffd23f'), part(0.63, 0.24, -0.72, '#ffd23f'),
          part(0.63, 0.5, 0, '#fff4e0'), part(0.4, 0.1, 1.04, '#5a3a22'), part(0.08, 0.6, 1.3, '#f0e0c0'),
        ]);
        material = colored();
        break;
      }
      case 'fries': {
        // la scatolina rossa con le patatine che spuntano
        const parts = [paint(new THREE.CylinderGeometry(0.95, 0.62, 1.2, 4, 1).rotateY(Math.PI / 4).scale(1.1, 1, 0.7).translate(0, -0.3, 0), '#e0302f')];
        for (let i = 0; i < 9; i++) {
          const x = -0.55 + (i % 5) * 0.27 + (i > 4 ? 0.13 : 0);
          parts.push(paint(new THREE.BoxGeometry(0.19, 1.3, 0.19).rotateZ(-x * 0.35).translate(x, 0.55 + ((i * 7) % 4) * 0.12, i > 4 ? 0.17 : -0.15), i % 2 ? '#ffd84a' : '#ffc425'));
        }
        geometry = mergeAll(THREE, parts);
        material = colored();
        break;
      }
      case 'hotdog': {
        const roll = (r, len, y, z, c) => paint(new THREE.CapsuleGeometry(r, len, 5, 12).rotateZ(Math.PI / 2).translate(0, y, z), c);
        const parts = [roll(0.42, 1.3, 0, 0.3, '#e8a850'), roll(0.42, 1.3, 0, -0.3, '#e8a850'), roll(0.3, 1.9, 0.34, 0, '#c8402a')];
        // la senape a zig zag
        for (let i = 0; i < 6; i++) parts.push(paint(new THREE.BoxGeometry(0.4, 0.1, 0.11).rotateY(i % 2 ? 0.7 : -0.7).translate(-0.75 + i * 0.3, 0.64, 0), '#ffe03a'));
        geometry = mergeAll(THREE, parts);
        material = colored();
        break;
      }
      case 'figure_hero':
      case 'figure_robot':
      case 'figure_manga': {
        // giocattolo in piedi, in posa: gambe larghe, un braccio alzato; ognuno coi suoi dettagli
        const k = FIGURES[name];
        const box = (w, h, d, x, y, z, c, turn = 0) => paint(new THREE.BoxGeometry(w, h, d).rotateZ(turn).translate(x, y, z), c);
        const parts = [
          box(0.34, 0.95, 0.4, -0.3, -0.85, 0, k.legs, -0.2), box(0.34, 0.95, 0.4, 0.3, -0.85, 0, k.legs, 0.2),
          box(0.98, 0.85, 0.5, 0, 0, 0, k.body), box(0.28, 0.85, 0.3, -0.72, -0.05, 0, k.arms, -0.35), box(0.28, 0.85, 0.3, 0.74, 0.5, 0, k.arms, -0.5),
        ];
        if (name === 'figure_robot') {
          parts.push(box(0.8, 0.62, 0.6, 0, 0.78, 0, k.head), box(0.62, 0.18, 0.1, 0, 0.8, 0.32, '#ff3b4a'), box(0.08, 0.4, 0.08, 0, 1.25, 0, k.legs), box(0.2, 0.2, 0.2, 0, 1.5, 0, k.hair), box(0.4, 0.3, 0.1, 0, 0.05, 0.28, '#3fc8ff'));
        } else {
          parts.push(paint(new THREE.SphereGeometry(0.44, 12, 9).translate(0, 0.82, 0), k.head));
          if (name === 'figure_hero') {
            // mantello, mascherina e simbolo sul petto
            parts.push(box(1.1, 1.5, 0.1, 0, -0.35, -0.38, '#ffd23f'), box(0.72, 0.16, 0.2, 0, 0.88, 0.34, '#1a1c2c'), box(0.36, 0.36, 0.1, 0, 0.08, 0.26, '#ffd23f', Math.PI / 4));
            parts.push(paint(new THREE.SphereGeometry(0.47, 12, 6, 0, Math.PI * 2, 0, 1.2).translate(0, 0.86, -0.03), k.hair));
          } else {
            // capelli a punte e cintura
            for (const [x, z, tilt] of [[-0.36, 0, 0.8], [-0.18, -0.1, 0.35], [0.04, 0, 0], [0.24, -0.1, -0.4], [0.38, 0, -0.85]]) {
              parts.push(paint(new THREE.ConeGeometry(0.22, 0.85, 6).rotateZ(tilt).translate(x * 1.25, 1.36 - Math.abs(x) * 0.5, z), k.hair));
            }
            parts.push(box(1.02, 0.16, 0.54, 0, -0.38, 0, '#1a1c2c'));
          }
        }
        geometry = mergeAll(THREE, parts);
        material = colored();
        break;
      }
      case 'katana': {
        // lama un po' curva lungo +Y con la punta in alto; la mano tiene il manico, nell'origine
        const parts = [
          paint(new THREE.CylinderGeometry(0.045, 0.045, 0.4, 8), '#2a1a2e'), paint(new THREE.CylinderGeometry(0.05, 0.05, 0.05, 8).translate(0, -0.2, 0), '#ffcf3f'),
          paint(new THREE.CylinderGeometry(0.12, 0.12, 0.04, 14).translate(0, 0.21, 0), '#ffcf3f'),
        ];
        const N = 7;
        for (let i = 0; i < N; i++) {
          const u = (i + 0.5) / N;
          const g = new THREE.BoxGeometry(i === N - 1 ? 0.05 : 0.085, 1.35 / N + 0.02, 0.03);
          parts.push(paint(g.rotateZ(u * 0.16).translate(-u * u * 0.12, 0.23 + u * 1.35, 0), '#eaf6ff'));
        }
        geometry = mergeAll(THREE, parts);
        material = new THREE.MeshStandardMaterial({ vertexColors: true, emissive: '#9fdcff', emissiveIntensity: 0.3, roughness: 0.3, metalness: 0.2 });
        break;
      }
      case 'bomb': {
        // bomba nera con la fascia e la miccia
        geometry = mergeAll(THREE, [
          paint(new THREE.SphereGeometry(1, 16, 12), '#2b2f42'), paint(new THREE.CylinderGeometry(0.36, 0.4, 0.3, 12).translate(0, 1.02, 0), '#8b98ae'),
          paint(new THREE.TorusGeometry(1.01, 0.09, 6, 24), '#ff5ab4'), paint(new THREE.CylinderGeometry(0.07, 0.07, 0.6, 6).rotateZ(-0.5).translate(0.13, 1.35, 0), '#f0e0c0'),
        ]);
        material = colored();
        break;
      }
      case 'rocket': {
        // razzo in piedi con la punta in basso: cade dal cielo
        const parts = [
          paint(new THREE.CylinderGeometry(0.42, 0.42, 1.5, 14), '#f4f4f8'), paint(new THREE.ConeGeometry(0.42, 0.75, 14).rotateX(Math.PI).translate(0, -1.12, 0), '#e0302f'),
          paint(new THREE.CylinderGeometry(0.45, 0.45, 0.2, 14).translate(0, 0.35, 0), '#ffc425'),
        ];
        for (let i = 0; i < 4; i++) parts.push(paint(new THREE.BoxGeometry(0.5, 0.55, 0.09).translate(0.55, 0.62, 0).rotateY((i * Math.PI) / 2), '#e0302f'));
        geometry = mergeAll(THREE, parts);
        material = colored();
        break;
      }
      case 'bullet':
        geometry = plain(new THREE.CapsuleGeometry(0.42, 1.1, 4, 10).rotateZ(Math.PI / 2));
        material = mat({ color: '#ffd98a', emissive: '#ff8a1a', emissiveIntensity: 1.2 });
        break;
      case 'wave':
      case 'voice': {
        // archi uno dietro l'altro, come un'onda sonora
        const arcs = [1, 0.72, 0.44].map((k, i) => {
          const g = new THREE.TorusGeometry(k * 1.1, 0.11 - i * 0.015, 6, 20, 2.1);
          g.rotateZ(-1.05);
          g.rotateX(Math.PI / 2);
          g.translate(-0.55, 0, 0);
          return plain(g);
        });
        geometry = mergeAll(THREE, arcs);
        material = mat({ emissiveIntensity: 0.9 });
        break;
      }
      case 'orb':
        geometry = new THREE.IcosahedronGeometry(1, 1);
        material = mat({ emissiveIntensity: 1.3 });
        break;
      case 'cannonball':
        geometry = new THREE.SphereGeometry(1, 14, 10);
        material = mat({ color: '#2a2e3f', emissive: '#ff6a10', emissiveIntensity: 0.25, roughness: 0.4 });
        break;
      default:
        geometry = new THREE.IcosahedronGeometry(1, 2);
        material = mat({ color: '#ffd23f', emissive: '#ff5a10', emissiveIntensity: 1.6 });
    }
    const k = { geometry, material, color };
    this.kinds.set(name, k);
    return k;
  }

  mesh(name, size) {
    const k = this.kind(name);
    const m = new this.THREE.Mesh(k.geometry, k.material);
    m.scale.setScalar(size);
    m.castShadow = true;
    this.scene.add(m);
    return m;
  }

  // Prima della partita: un colpo di ogni tipo sotto il pavimento per un fotogramma, così la scheda grafica
  // prepara tutto subito e non a metà partita (sarebbe uno scatto). Restituisce la funzione che li toglie.
  warmUp(kits, x, z) {
    const names = new Set(kits.flatMap((k) => [k.attack.kind, ...(k.attack.kinds ?? []), k.super.kind]));
    const meshes = [...names].filter((n) => !['flash', 'dash', 'heal', 'pulse', 'hammer', 'shock'].includes(n)).map((n) => this.mesh(n, 0.4));
    meshes.push(this.flat(this.circle, '#ffffff', 0.5), this.flat(this.ringGeo, '#ffffff', 0.5));
    for (const m of meshes) m.position.set(x, -4, z);
    return () => meshes.forEach((m) => this.scene.remove(m));
  }

  addShot(shot) {
    // quanto è grande il disegno rispetto al colpo vero (`r`)
    const k = { wave: 1, voice: 1, fries: 1.6, hotdog: 1.6, figure_hero: 2.2, figure_robot: 2.2, figure_manga: 2.2 }[shot.kind] ?? 1.15;
    this.flying.set(shot, this.mesh(shot.kind, shot.r * k));
  }

  addLob(lob) {
    const size = { teabag: 0.24, petard: 0.72, crypto: 1.05, question: 0.5, bomb: 0.36, rocket: 0.42, orb: 0.34, cannonball: 0.42, hammer: 0.001, shock: 0.001 }[lob.kind] ?? 0.3; // martello e scossa: solo il cerchio a terra
    const mesh = this.mesh(lob.kind, size);
    // dove cadrà: il cerchio rosso che avvisa
    const ring = this.flat(this.ringGeo, this.friendly(lob.owner) ? '#ffffff' : '#ff4a55', 0.8);
    const disc = this.flat(this.circle, this.friendly(lob.owner) ? '#ffffff' : '#ff4a55', 0.2);
    for (const m of [ring, disc]) {
      m.position.set(lob.x1, 0.07, lob.z1);
      m.scale.setScalar(blastR(lob.spec.area));
    }
    mesh.userData.extra = [ring, disc];
    mesh.userData.side = (this.lobSide = -(this.lobSide ?? -1)); // una volta da una parte, una dall'altra
    this.flying.set(lob, mesh);
  }

  flat(geometry, color, opacity) {
    const mat = new this.THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, side: this.THREE.DoubleSide });
    const m = new this.THREE.Mesh(geometry, mat);
    m.renderOrder = 3;
    this.scene.add(m);
    return m;
  }

  remove(key) {
    const m = this.flying.get(key);
    if (!m) return;
    this.scene.remove(m);
    for (const e of m.userData.extra ?? []) {
      this.scene.remove(e);
      e.material.dispose();
    }
    this.flying.delete(key);
  }

  // La Scossa del Robottone: fulmini dal centro in tutte le direzioni.
  bolts(x, z, area) {
    const n = 9;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 6.28 + Math.random() * 0.4;
      const pos = [];
      let [px, pz, w] = [0, 0, 0.16];
      const steps = 6;
      for (let k = 1; k <= steps; k++) {
        const d = (k / steps) * area;
        const off = k === steps ? 0 : (Math.random() - 0.5) * 0.9;
        const qx = Math.cos(a) * d - Math.sin(a) * off;
        const qz = Math.sin(a) * d + Math.cos(a) * off;
        const v = w * 0.8;
        const [sx, sz] = [-Math.sin(a), Math.cos(a)];
        pos.push(px + sx * w, 0, pz + sz * w, px - sx * w, 0, pz - sz * w, qx + sx * v, 0, qz + sz * v, px - sx * w, 0, pz - sz * w, qx - sx * v, 0, qz - sz * v, qx + sx * v, 0, qz + sz * v);
        [px, pz, w] = [qx, qz, v];
      }
      const g = new this.THREE.BufferGeometry();
      g.setAttribute('position', new this.THREE.Float32BufferAttribute(pos, 3));
      this.mark(g, i % 2 ? '#ffffff' : COLORS.shock, x, z, 1, 1, 0.3 + Math.random() * 0.25, 1, true).position.y = 0.5;
    }
  }

  // Un nemico che esce dalla nube.
  emerge(x, z, big = 0) {
    const P = this.arena.particles;
    for (let i = 0; i < 10 + big * 20; i++) {
      const a = Math.random() * 6.28;
      P.puff({ x, y: 0.4 + Math.random(), z, vx: Math.cos(a) * 2.6, vy: 1, vz: Math.sin(a) * 2.6, life: 0.7, size: 0.6 + big, grow: 0.9, color: linear(css(this.arena.theme.cloud, 8)), drag: 2.5, alpha: 0.7 });
    }
  }

  addPuddle(p) {
    const m = this.flat(this.circle, '#c87830', 0.55);
    m.position.set(p.x, 0.06, p.z);
    this.puddles.set(p, m);
  }

  // ------------------------------------------------------------------ effetti

  mark(geometry, color, x, z, from, to, life, opacity = 0.8, own = false) {
    const m = this.flat(geometry, color, opacity);
    m.position.set(x, 0.12, z);
    m.scale.setScalar(from);
    this.marks.push({ m, from, to, life, max: life, opacity, own });
    return m;
  }

  // area: fin dove arriva davvero (blastR).
  explode(x, z, kind, area) {
    const color = COLORS[kind] ?? '#ffffff';
    const P = this.arena.particles;
    this.mark(this.ringGeo, color, x, z, 0.2, area, 0.35);
    this.mark(this.circle, color, x, z, area * 0.5, area, 0.25, 0.35);
    P.burst(x, 0.5, z, [linear(color), C.white, C.orange], Math.round(14 + area * 8), 5 + area, 0.55, 0.4);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * 6.28;
      P.puff({ x: x + Math.cos(a) * area * 0.4, y: 0.4, z: z + Math.sin(a) * area * 0.4, vx: Math.cos(a) * 2, vy: 1.4, vz: Math.sin(a) * 2, life: 0.6, size: 0.7, grow: 1.1, color: C.smoke, drag: 2, alpha: 0.5 });
    }
    if (kind === 'shock') this.bolts(x, z, area);
    if (kind === 'hammer') this.debris(x, z, '#8a7a6a', 12);
    if (kind === 'petard' || kind === 'crypto') {
      // le esplosioni più grosse: lampo, un secondo anello e una pioggia di scintille
      this.mark(this.circle, '#ffffff', x, z, area * 0.3, area * 0.9, 0.16, 0.9);
      this.mark(this.ringGeo, '#ffffff', x, z, 0.4, area, 0.5);
      P.burst(x, 0.8, z, kind === 'petard' ? [C.fire, C.gold, C.white] : [C.gold, C.purple, C.white], 46, 11, 0.8, 0.45);
    }
  }

  spark(x, z, kind, n = 6) {
    this.arena.particles.burst(x, 0.7, z, [linear(COLORS[kind] ?? '#ffffff'), C.white], n, 3.5, 0.35, 0.26);
  }

  cone(f, spec, dir) {
    const g = this.sector(dir, coneAngle(spec), coneR(spec.range));
    const m = this.mark(g, COLORS[spec.kind], f.x, f.z, 1, 1, 0.3, 0.75, true);
    m.position.y = 0.4;
    const P = this.arena.particles;
    for (let i = 0; i < 22; i++) {
      const a = dir + (Math.random() - 0.5) * spec.angle;
      const v = 6 + Math.random() * 10;
      P.spark({ x: f.x, y: 0.9, z: f.z, vx: Math.cos(a) * v, vy: 0.5, vz: Math.sin(a) * v, life: 0.35, size: 0.3, color: linear(COLORS[spec.kind]), drag: 2 });
    }
  }

  // Un colpo di katana: la mezzaluna della lama, inclinata una volta da una parte e una dall'altra, e le scintille.
  slash({ f, target, dir, n, last }) {
    const THREE = this.THREE;
    const tilt = (n % 2 ? 1 : -1) * 0.55;
    for (const [inner, outer, color, opacity] of [[0.95, 1.95, '#2f8cff', 0.9], [1.35, 1.75, '#ffffff', 1]]) {
      // spicchio di anello davanti a chi colpisce, più sottile alle estremità
      const N = 20;
      const pos = [];
      const at = (i, edge) => {
        const u = i / N;
        const mid = (inner + outer) / 2;
        const r = mid + (edge ? outer - mid : inner - mid) * Math.sin(u * Math.PI);
        const a = (u - 0.5) * 2.5;
        return [Math.cos(a) * r, Math.sin(a) * r * Math.sin(tilt), Math.sin(a) * r * Math.cos(tilt)];
      };
      for (let i = 0; i < N; i++) pos.push(...at(i, 0), ...at(i, 1), ...at(i + 1, 1), ...at(i, 0), ...at(i + 1, 1), ...at(i + 1, 0));
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      const m = this.mark(g, color, f.x, f.z, last ? 1.05 : 0.8, last ? 1.45 : 1.1, last ? 0.4 : 0.26, opacity, true);
      m.position.y = 0.95;
      m.rotation.y = -dir;
    }
    this.arena.particles.burst(target.x, 0.9, target.z, [linear(COLORS.katana), C.white, C.red ?? C.orange], last ? 26 : 10, last ? 8 : 5, 0.4, 0.3);
    if (last) this.mark(this.ringGeo, COLORS.katana, target.x, target.z, 0.3, 1.9, 0.35);
  }

  // La katana in mano a chi la sta usando (views: i personaggi), e la scia dello scatto. Si chiama dopo che i
  // personaggi si sono messi in posa.
  blades(views) {
    const THREE = this.THREE;
    this.held ??= new Map();
    for (const view of views) {
      let blade = this.held.get(view);
      const show = view.armed && view.root.visible;
      if (!show) {
        if (blade) blade.visible = false;
        continue;
      }
      if (!blade) {
        blade = this.mesh('katana', 1);
        this.held.set(view, blade);
        this.up ??= new THREE.Vector3(0, 1, 0);
        this.along ??= new THREE.Vector3();
      }
      blade.visible = true;
      view.hand(blade.position, this.along);
      blade.quaternion.setFromUnitVectors(this.up, this.along);
      const { f } = view;
      if (f.slash && !f.slash.cutting) {
        for (let i = 0; i < 2; i++) {
          this.arena.particles.spark({ x: f.x + (Math.random() - 0.5) * 0.5, y: 0.3 + Math.random() * 1.3, z: f.z + (Math.random() - 0.5) * 0.5, vx: -f.vx * 0.08, vy: 0.2, vz: -f.vz * 0.08, life: 0.35, size: 0.4, color: linear('#2f8cff') });
        }
      }
    }
  }

  pulse(f, spec) {
    for (let i = 0; i < 3; i++) this.mark(this.ringGeo, COLORS.pulse, f.x, f.z, 0.3, blastR(spec.area) * (1 - i * 0.18), 0.4 + i * 0.1, 0.9);
    this.arena.particles.burst(f.x, 0.4, f.z, [linear(COLORS.pulse), C.white], 30, 9, 0.5, 0.35);
  }

  heal(f) {
    for (let i = 0; i < 20; i++) {
      const a = Math.random() * 6.28;
      this.arena.particles.spark({ x: f.x + Math.cos(a) * 0.5, y: Math.random(), z: f.z + Math.sin(a) * 0.5, vy: 2 + Math.random() * 1.5, life: 0.8, size: 0.25, color: linear(COLORS.heal) });
    }
  }

  // Una scintilla verde che sale: la vita che torna nella piazza.
  mend(f) {
    const a = Math.random() * 6.28;
    this.arena.particles.spark({ x: f.x + Math.cos(a) * 0.45, y: 0.2 + Math.random() * 0.5, z: f.z + Math.sin(a) * 0.45, vy: 1.8, life: 0.8, size: 0.24, color: linear(COLORS.heal) });
  }

  // Sta tornando alla base: un cerchio di luci a terra che si stringe e una spirale che sale. u: a che punto è (0-1).
  recall(f, u, dt, color) {
    const P = this.arena.particles;
    const paint = linear(color);
    for (let n = dt * (50 + u * 60); n > 0; n--) {
      if (n < 1 && Math.random() > n) break;
      const a = Math.random() * 6.28;
      const r = 1.15 - u * 0.35;
      P.spark({ x: f.x + Math.cos(a) * r, y: 0.08, z: f.z + Math.sin(a) * r, vy: 0.3 + u * 2.6, life: 0.55, size: 0.24, color: paint });
      const s = this.arena.time * 7 + (Math.random() < 0.5 ? 0 : Math.PI);
      P.spark({ x: f.x + Math.cos(s) * 0.7, y: Math.random() * 2 * u + 0.1, z: f.z + Math.sin(s) * 0.7, vy: 1.6, life: 0.45, size: 0.3, color: linear('#ffffff') });
    }
  }

  // Colonna di luce dove si sparisce e dove si ricompare.
  beam(x, z, color) {
    for (let i = 0; i < 46; i++) {
      const a = Math.random() * 6.28;
      const r = Math.random() * 0.7;
      this.arena.particles.spark({ x: x + Math.cos(a) * r, y: Math.random() * 1.5, z: z + Math.sin(a) * r, vy: 4 + Math.random() * 6, life: 0.7, size: 0.34, color: linear(i % 3 ? color : '#ffffff') });
    }
  }

  // Eliminato: sparisce in una nuvoletta di stelline.
  poof(x, z) {
    const P = this.arena.particles;
    P.burst(x, 0.9, z, [C.gold, C.white, C.purple], 34, 6, 0.8, 0.4);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * 6.28;
      P.puff({ x, y: 0.6 + Math.random() * 0.6, z, vx: Math.cos(a) * 2.4, vy: 0.8, vz: Math.sin(a) * 2.4, life: 0.7, size: 0.6, grow: 0.9, color: [0.9, 0.9, 0.95], drag: 2.5, alpha: 0.8 });
    }
  }

  debris(x, z, color, n = 10) {
    const P = this.arena.particles;
    const c = linear(color);
    for (let i = 0; i < n; i++) {
      P.puff({ x, y: 0.5, z, vx: (Math.random() - 0.5) * 7, vy: 2 + Math.random() * 4, vz: (Math.random() - 0.5) * 7, life: 0.6, size: 0.22, color: c, gravity: 14 });
    }
  }

  // Spicchio di cerchio a terra, con la punta nell'origine.
  sector(dir, angle, range, n = 18) {
    const pos = [];
    for (let i = 0; i < n; i++) {
      const a = dir - angle / 2 + (angle * i) / n;
      const b = a + angle / n;
      pos.push(0, 0, 0, Math.cos(b) * range, 0, Math.sin(b) * range, Math.cos(a) * range, 0, Math.sin(a) * range);
    }
    const g = new this.THREE.BufferGeometry();
    g.setAttribute('position', new this.THREE.Float32BufferAttribute(pos, 3));
    return g;
  }

  // ------------------------------------------------------------------ mira

  buildAim() {
    const THREE = this.THREE;
    this.aimGeo = new THREE.BufferGeometry();
    this.aimPos = new Float32Array(120 * 9);
    this.aimGeo.setAttribute('position', new THREE.BufferAttribute(this.aimPos, 3).setUsage(THREE.DynamicDrawUsage));
    this.aimMat = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.6, depthWrite: false, side: THREE.DoubleSide });
    this.aimMesh = new THREE.Mesh(this.aimGeo, this.aimMat);
    this.aimMesh.renderOrder = 3;
    this.aimMesh.frustumCulled = false;
    this.aimMesh.visible = false;
    this.aimRing = new THREE.Mesh(this.ringGeo, this.aimMat);
    this.aimRing.renderOrder = 3;
    this.aimRing.visible = false;
    this.scene.add(this.aimMesh, this.aimRing);
  }

  hideAim() {
    this.aimMesh.visible = this.aimRing.visible = false;
  }

  // La zona che verrà colpita: striscia, ventaglio, cerchio... Si accorcia contro i muri.
  showAim(match, f, spec, dir, dist, isSuper, ready) {
    const pos = this.aimPos;
    let n = 0;
    const tri = (...v) => {
      if (n + 9 > pos.length) return;
      for (let i = 0; i < 9; i += 3) {
        pos[n++] = v[i / 3][0];
        pos[n++] = 0.09;
        pos[n++] = v[i / 3][1];
      }
    };
    const strip = (a, width, len) => {
      const c = Math.cos(a);
      const s = Math.sin(a);
      const p = (d, w) => [f.x + c * d - s * w, f.z + s * d + c * w];
      tri(p(0.4, -width), p(len, -width), p(len, width));
      tri(p(0.4, -width), p(len, width), p(0.4, width));
    };
    const free = (a) => (spec.breaks ? spec.range : match.rayLength(f.x, f.z, a, spec.range));
    this.aimRing.visible = false;
    switch (spec.type) {
      case 'burst':
      case 'wave':
      case 'dash':
        strip(dir, Math.max(spec.r ?? 0.45, 0.3), spec.bounces ? Math.min(spec.range, free(dir)) : free(dir));
        break;
      case 'spread':
      case 'cone': {
        const cone = spec.type === 'cone';
        const angle = cone ? coneAngle(spec) : spec.spread + 0.12;
        const N = 24;
        for (let i = 0; i < N; i++) {
          const a = dir - angle / 2 + (angle * i) / N;
          const b = a + angle / N;
          const da = free(a) + (cone ? coneR(0) : 0);
          const db = free(b) + (cone ? coneR(0) : 0);
          tri([f.x, f.z], [f.x + Math.cos(a) * da, f.z + Math.sin(a) * da], [f.x + Math.cos(b) * db, f.z + Math.sin(b) * db]);
        }
        break;
      }
      case 'slash': {
        // il nemico scelto col cerchio intorno; rossa se non c'è nessuno a tiro
        const t = match.slashTarget(f, spec, dir, dist);
        if (t) {
          strip(Math.atan2(t.z - f.z, t.x - f.x), 0.3, Math.max(0.5, Math.hypot(t.x - f.x, t.z - f.z) - 0.9));
          this.aimRing.visible = true;
          this.aimRing.position.set(t.x, 0.1, t.z);
          this.aimRing.scale.setScalar(0.95);
        } else {
          ready = false;
          strip(dir, 0.3, free(dir));
        }
        break;
      }
      case 'lob':
      case 'rain': {
        const d = Math.min(dist, spec.range);
        const x = f.x + Math.cos(dir) * d;
        const z = f.z + Math.sin(dir) * d;
        const R = blastR(spec.area) + (spec.scatter ?? 0);
        for (let i = 0; i < 28; i++) {
          const a = (i / 28) * Math.PI * 2;
          const b = ((i + 1) / 28) * Math.PI * 2;
          tri([x, z], [x + Math.cos(a) * R, z + Math.sin(a) * R], [x + Math.cos(b) * R, z + Math.sin(b) * R]);
        }
        break;
      }
      default: {
        this.aimRing.visible = true;
        this.aimRing.position.set(f.x, 0.1, f.z);
        this.aimRing.scale.setScalar(spec.area ? blastR(spec.area) : 1.2);
      }
    }
    pos.fill(0, n);
    this.aimGeo.attributes.position.needsUpdate = true;
    this.aimGeo.setDrawRange(0, n / 3);
    this.aimMat.color.set(!ready ? '#ff5a5a' : isSuper ? '#ffa820' : '#ffffff');
    this.aimMesh.visible = n > 0;
  }

  // ------------------------------------------------------------------ ciclo

  // visible(owner): si vedono i colpi di chi è nascosto? (sì, sempre: escono dal cespuglio)
  update(dt, match) {
    const P = this.arena.particles;
    const live = new Set([...match.shots, ...match.lobs]);
    for (const [key, m] of this.flying) {
      if (!live.has(key)) {
        this.remove(key);
        continue;
      }
      if (key.x1 === undefined) {
        const a = Math.atan2(key.vz, key.vx);
        m.position.set(key.x, 0.75, key.z);
        if (key.kind === 'wave' || key.kind === 'voice') {
          m.rotation.y = -a;
          const k = Math.min(1, 0.4 + key.far * 0.25) * key.r;
          m.scale.set(k, k, k);
        } else if (key.kind.endsWith('_disc')) m.rotation.set(0.25, key.age * 22, 0);
        else if (SPIN.has(key.kind)) m.rotation.y = key.age * 12;
        else if (key.kind === 'heart') {
          m.rotation.y = Math.sin(key.age * 9) * 0.25;
          m.scale.setScalar(key.r * (1.25 + Math.sin(key.age * 22) * 0.12)); // batte
          P.spark({ x: key.x, y: 0.75, z: key.z, vx: (Math.random() - 0.5) * 2, vy: 0.6, vz: (Math.random() - 0.5) * 2, life: 0.4, size: 0.32, color: linear(COLORS.heart) });
        }
        else m.rotation.set(0, -a, -key.far * 1.6);
        if (key.kind === 'fireball') {
          for (let i = 0; i < 3; i++) {
            P.spark({ x: key.x + (Math.random() - 0.5) * key.r, y: 0.75 + (Math.random() - 0.5) * key.r, z: key.z + (Math.random() - 0.5) * key.r, vx: -key.vx * 0.12, vy: 1, vz: -key.vz * 0.12, life: 0.35, size: 0.7, color: C.fire });
          }
        }
      } else {
        // lancio a parabola (la criptovaluta invece arriva dallo spazio)
        const u = Math.max(0, key.t / key.time);
        const d = Math.hypot(key.x1 - key.x0, key.z1 - key.z0);
        const top = 1.6 + d * 0.25;
        m.visible = key.t >= 0;
        if (key.kind === 'crypto') {
          // precipita sempre più veloce, da in alto a sinistra, con la scia infuocata
          const far = 1 - u ** 1.4;
          m.position.set(key.x1 - 6 * far, 0.5 + 9 * far, key.z1 - 5 * far);
          m.rotation.set(0.35, key.t * 9, 0.2);
          for (let i = 0; i < 3; i++) {
            const k = () => (Math.random() - 0.5) * 0.9;
            P.spark({ x: m.position.x - 0.4 + k(), y: m.position.y + 0.5 + k(), z: m.position.z - 0.4 + k(), life: 0.45, size: 0.7, color: i ? C.fire : C.purple });
          }
        } else {
          const from = key.owner.muzzle ?? (key.owner.flying ? 2.7 : key.owner.boss ? 2.4 : 0.8);
          const arc = key.kind === 'orb' ? 0 : top; // la torre spara dritto verso il basso
          m.position.set(key.x0 + (key.x1 - key.x0) * u, from * (1 - u) + 4 * arc * u * (1 - u), key.z0 + (key.z1 - key.z0) * u);
          if (key.kind === 'rocket') {
            // prima sale dai cannoni, poi cade dritto sul bersaglio
            const up = u < 0.35;
            const v = up ? u / 0.35 : (u - 0.35) / 0.65;
            m.position.set(up ? key.x0 : key.x1, up ? 2.6 + v * 11 : 0.5 + 13 * (1 - v), up ? key.z0 : key.z1);
            m.rotation.set(up ? Math.PI : 0, key.t * 5, 0);
            P.spark({ x: m.position.x, y: m.position.y + (up ? -0.6 : 0.6), z: m.position.z, vy: up ? -3 : 3, life: 0.3, size: 0.6, color: C.fire });
          } else if (key.kind === 'petard') {
            // gira piano, con la miccia che sfrigola
            m.rotation.set(0.3, 0, -key.t * 5);
            const a = m.rotation.z;
            for (let i = 0; i < 2; i++) {
              P.spark({ x: m.position.x - Math.sin(a) * 1.15, y: m.position.y + Math.cos(a) * 1.15, z: m.position.z, vx: (Math.random() - 0.5) * 4, vy: 1 + Math.random() * 2, vz: (Math.random() - 0.5) * 4, life: 0.35, size: 0.35, color: i ? C.gold : C.white });
            }
          } else if (key.kind === 'question') {
            // sempre girato verso la telecamera, così si legge; dondola, e i due si allargano per non coprirsi
            const { side } = m.userData;
            const wide = d > 0.1 ? (Math.sin(Math.PI * u) * 0.75 * side) / d : 0;
            m.position.x -= (key.z1 - key.z0) * wide;
            m.position.z += (key.x1 - key.x0) * wide;
            m.rotation.set(-0.95, 0, Math.sin(key.t * 11) * 0.3 * side);
          } else m.rotation.set(key.t * 7, key.t * 5, 0);
        }
      }
    }
    for (const [p, m] of this.puddles) {
      if (p.life <= 0) {
        this.scene.remove(m);
        m.material.dispose();
        this.puddles.delete(p);
        continue;
      }
      m.scale.setScalar(p.r * Math.min(1, (p.max - p.life) * 5 + 0.2));
      m.material.opacity = 0.55 * Math.min(1, p.life);
      if (Math.random() < dt * 20) P.puff({ x: p.x + (Math.random() - 0.5) * p.r * 1.4, y: 0.1, z: p.z + (Math.random() - 0.5) * p.r * 1.4, vy: 1.3, life: 0.8, size: 0.35, grow: 0.5, color: [0.95, 0.95, 1], alpha: 0.4 });
    }
    for (const k of this.marks) {
      k.life -= dt;
      const u = 1 - Math.max(0, k.life / k.max);
      k.m.scale.setScalar(k.from + (k.to - k.from) * (1 - (1 - u) ** 3));
      k.m.material.opacity = k.opacity * (1 - u);
      if (k.life > 0) continue;
      this.scene.remove(k.m);
      k.m.material.dispose();
      if (k.own) k.m.geometry.dispose();
    }
    this.marks = this.marks.filter((k) => k.life > 0);
  }

  dispose() {
    for (const key of [...this.flying.keys()]) this.remove(key);
    for (const k of this.kinds.values()) {
      k.geometry.dispose();
      k.material.dispose();
    }
    this.textures.forEach((t) => t.dispose());
    this.circle.dispose();
    this.ringGeo.dispose();
  }
}
