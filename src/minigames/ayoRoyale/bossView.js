// Doppia Sopravvivenza: le macchine da guerra dei boss (bosses.js), tutte disegnate nel codice. In una partita ce n'è
// una per tipo, sempre la stessa: quando arriva un boss si attacca al personaggio che la guida (FighterView.ride).
// Davanti è +Z. Chi guida è sempre grande come gli altri personaggi e spunta dalla vita in su: di grande c'è solo la
// macchina (richiesta dell'autore). Ogni macchina ha:
// - size: quanto è ingrandita
// - seat: la postazione (sedile, cruscotto e comandi), dentro cui si siede chi guida: si muove con la macchina
// - hands: dove stanno le mani, sui comandi (nello spazio di seat, che è anche quello di chi guida)
// - update(dt, s): s = { f, phase, run, time, superTime, steer (-1..1: da che parte gira, 1 = sinistra) }
import { getThree } from '../ayoVolley/three.js';
import { mergeAll } from '../ayoKart/world.js';

const STEEL = '#8b98ae';
const DARK = '#3a4358';
const LIGHT = '#cfd9e8';
const YELLOW = '#ffc425';
const RED = '#e0302f';
const INK = '#20222f';

const LEATHER = '#a8322c';
const RIDER = 0.93; // chi guida sta in alto, più vicino alla telecamera: così sembra grande come gli altri

const ease = (t) => t * t * (3 - 2 * t);
const clamp01 = (t) => Math.max(0, Math.min(1, t));

// Pezzi di colori diversi in una geometria sola.
export class Builder {
  constructor() {
    this.THREE = getThree();
    this.parts = [];
  }

  add(geometry, color) {
    const g = geometry.index ? geometry.toNonIndexed() : geometry;
    if (g !== geometry) geometry.dispose();
    g.deleteAttribute('uv');
    const { r, g: green, b } = new this.THREE.Color(color);
    const n = g.attributes.position.count;
    const colors = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) colors.set([r, green, b], i * 3);
    g.setAttribute('color', new this.THREE.BufferAttribute(colors, 3));
    this.parts.push(g);
    return this;
  }

  box(w, h, d, x, y, z, color, turn = [0, 0, 0]) {
    return this.add(new this.THREE.BoxGeometry(w, h, d).rotateX(turn[0]).rotateY(turn[1]).rotateZ(turn[2]).translate(x, y, z), color);
  }

  // axis: 'x', 'y' o 'z'; r1 sopra (o davanti), r2 sotto (o dietro)
  tube(r1, r2, len, x, y, z, color, axis = 'y', { sides = 18, open = false } = {}) {
    const g = new this.THREE.CylinderGeometry(r1, r2, len, sides, 1, open);
    if (axis === 'x') g.rotateZ(Math.PI / 2);
    if (axis === 'z') g.rotateX(Math.PI / 2);
    return this.add(g.translate(x, y, z), color);
  }

  ring(r, thick, x, y, z, color, axis = 'y') {
    const g = new this.THREE.TorusGeometry(r, thick, 8, 24);
    if (axis === 'y') g.rotateX(Math.PI / 2);
    if (axis === 'x') g.rotateY(Math.PI / 2);
    return this.add(g.translate(x, y, z), color);
  }

  ball(r, x, y, z, color, squash = 1) {
    return this.add(new this.THREE.SphereGeometry(r, 14, 10).scale(1, squash, 1).translate(x, y, z), color);
  }

  mesh(material) {
    const m = new this.THREE.Mesh(mergeAll(this.THREE, this.parts), material);
    m.castShadow = true;
    m.receiveShadow = true;
    m.frustumCulled = false;
    this.parts = [];
    return m;
  }
}

class Machine {
  constructor() {
    const THREE = getThree();
    this.THREE = THREE;
    this.group = new THREE.Group();
    this.group.visible = false;
    this.material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.15, emissive: '#ffffff', emissiveIntensity: 0.03, side: THREE.DoubleSide });
    this.glow = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }); // schermi e spie
    this.free = [this.material, this.glow];
    this.b = new Builder();
    this.hands = { left: new THREE.Vector3(), right: new THREE.Vector3() };
    this.steer = 0;
  }

  part(parent = this.group, material = this.material) {
    const m = this.b.mesh(material);
    parent.add(m);
    return m;
  }

  pivot(x, y, z, parent = this.group) {
    const g = new this.THREE.Group();
    g.position.set(x, y, z);
    parent.add(g);
    return g;
  }

  // La postazione: misure di una persona seduta (bacino a 1, ginocchia davanti), qualunque sia la grandezza della
  // macchina. x, y, z: dove stanno i piedi, in `parent`. Sul cruscotto (this.dash) ogni macchina mette i suoi strumenti.
  station(x, y, z, parent, { wide = 0.98, far = 0.74 } = {}) {
    const { b } = this;
    const seat = this.pivot(x, y, z, parent);
    seat.scale.setScalar(RIDER / this.size);
    this.seat = seat;
    // sedile imbottito, con lo schienale
    b.box(0.56, 0.12, 0.54, 0, 0.8, 0.02, LEATHER).box(0.62, 0.08, 0.6, 0, 0.72, 0.02, DARK);
    b.box(0.56, 0.72, 0.13, 0, 1.2, -0.31, LEATHER, [-0.12, 0, 0]).box(0.64, 0.8, 0.07, 0, 1.2, -0.39, DARK, [-0.12, 0, 0]);
    for (const px of [-0.31, 0.31]) b.box(0.07, 0.72, 0.18, px, 1.2, -0.3, YELLOW, [-0.12, 0, 0]);
    b.box(wide * 0.7, 0.5, 0.16, 0, 0.8, far + 0.06, DARK);
    this.part(seat);
    this.dash = this.pivot(0, 1.1, far, seat);
    this.dash.rotation.x = -0.55; // girato verso chi guida
    b.box(wide, 0.12, 0.36, 0, 0, 0, '#4a5570').box(wide + 0.05, 0.16, 0.05, 0, 0.01, 0.2, YELLOW);
    this.part(this.dash);
    // spie che lampeggiano a turno
    this.lamps = [0, 1].map((n) => {
      for (let i = n; i < 6; i += 2) b.ball(0.032, (i - 2.5) * wide * 0.155, 0.07, -0.125, ['#ff3b30', '#ffd23f', '#3cff6a', '#35d6ff', '#ff8a1a', '#3cff6a'][i], 0.7);
      return this.part(this.dash, this.glow);
    });
  }

  // Leva di comando: ruota attorno alla base; la mano sta sul pomello.
  lever(x, y, z, length, draw) {
    const g = this.pivot(x, y, z, this.seat);
    draw(this.b);
    this.part(g);
    return { g, length };
  }

  hold(side, { g, length }) {
    this.hands[side].set(0, length, 0).applyEuler(g.rotation).add(g.position);
  }

  blink(time) {
    this.lamps.forEach((m, i) => { m.visible = Math.floor(time * 3) % 2 === i || Math.sin(time * 7 + i * 2) > 0.6; });
  }

  dispose() {
    this.group.removeFromParent();
    this.group.traverse((o) => o.geometry?.dispose());
    this.free.forEach((o) => o.dispose());
  }
}

// ---------------------------------------------------------------- Robottone: gambe, bidone con la cabina, martello

class Robot extends Machine {
  constructor() {
    super();
    this.size = 1.3;
    const { b } = this;
    this.legs = [1, -1].map((side) => {
      const hip = this.pivot(side * 0.52, 1.28, 0);
      b.ball(0.27, 0, 0, 0, DARK).box(0.38, 0.55, 0.42, 0, -0.33, 0.02, YELLOW).box(0.4, 0.1, 0.44, 0, -0.34, 0.02, INK);
      this.part(hip);
      const knee = this.pivot(0, -0.62, 0.02, hip);
      b.ball(0.2, 0, 0, 0, DARK).box(0.32, 0.45, 0.34, 0, -0.25, 0, STEEL).box(0.52, 0.2, 0.86, 0, -0.55, 0.14, DARK).box(0.54, 0.1, 0.24, 0, -0.55, 0.5, YELLOW);
      this.part(knee);
      return { hip, knee, side };
    });
    this.body = this.pivot(0, 1.3, 0);
    b.tube(0.48, 0.42, 0.3, 0, 0.02, 0, DARK).tube(0.76, 0.6, 1.05, 0, 0.68, 0, '#2f6fd6', 'y', { sides: 22, open: true });
    b.tube(0.72, 0.72, 0.02, 0, 0.8, 0, INK, 'y', { sides: 22 });
    b.ring(0.76, 0.09, 0, 1.2, 0, LIGHT).ring(0.7, 0.07, 0, 0.72, 0, STEEL).ring(0.63, 0.07, 0, 0.26, 0, STEEL);
    // strisce gialle e nere sul davanti, fari e marmitte
    for (let i = -3; i <= 3; i++) {
      const a = i * 0.21;
      b.box(0.15, 0.3, 0.06, Math.sin(a) * 0.74, 0.97, Math.cos(a) * 0.74, i % 2 ? INK : YELLOW, [0, a, 0]);
    }
    for (const x of [-0.32, 0.32]) b.tube(0.15, 0.13, 0.2, x, 0.5, 0.62, '#fff3b0', 'z', { sides: 14 }).ring(0.15, 0.04, x, 0.5, 0.72, DARK, 'z');
    for (const x of [-0.34, 0.34]) b.tube(0.11, 0.11, 0.95, x, 1.05, -0.82, DARK).tube(0.13, 0.13, 0.12, x, 1.5, -0.82, LIGHT);
    // spalle
    b.tube(0.32, 0.32, 0.4, 0.92, 0.9, 0, STEEL, 'x').tube(0.32, 0.32, 0.4, -0.92, 0.9, 0, STEEL, 'x');
    b.tube(0.17, 0.17, 0.46, 0.94, 0.9, 0, YELLOW, 'x').tube(0.17, 0.17, 0.46, -0.94, 0.9, 0, YELLOW, 'x');
    this.part(this.body);
    // braccio destro (dalla parte -X) col martello, sinistro con la pinza
    this.arm = this.pivot(-1.18, 0.9, 0, this.body);
    b.box(0.32, 0.62, 0.34, 0, -0.32, 0, YELLOW).ball(0.2, 0, -0.68, 0, DARK).box(0.28, 0.5, 0.3, 0, -0.95, 0, STEEL).box(0.4, 0.26, 0.42, 0, -1.26, 0, DARK);
    b.tube(0.075, 0.075, 1.5, 0, -1.55, 0, '#9a6232');
    b.box(0.62, 0.56, 1.15, 0, -2.2, 0, '#5b687f').box(0.68, 0.62, 0.16, 0, -2.2, 0.5, LIGHT).box(0.68, 0.62, 0.16, 0, -2.2, -0.5, LIGHT).box(0.66, 0.6, 0.12, 0, -2.2, 0, '#35d6ff');
    this.part(this.arm);
    this.left = this.pivot(1.18, 0.9, 0, this.body);
    b.box(0.32, 0.62, 0.34, 0, -0.32, 0, YELLOW).ball(0.2, 0, -0.68, 0, DARK).box(0.28, 0.5, 0.3, 0, -0.95, 0, STEEL).ball(0.22, 0, -1.25, 0, DARK);
    for (const [x, z] of [[0.15, 0.1], [-0.15, 0.1], [0, -0.17]]) b.box(0.11, 0.4, 0.13, x, -1.48, z, LIGHT);
    this.part(this.left);
    // postazione: due leve lunghe, una per braccio del robot, pedali e due manometri
    this.station(0, 0.4, -0.16, this.body);
    for (const x of [-0.17, 0.17]) b.box(0.15, 0.05, 0.26, x, 0.5, 0.56, YELLOW, [-0.5, 0, 0]);
    this.part(this.seat);
    const [left, right] = [1, -1].map((side) => this.lever(side * 0.37, 0.78, 0.36, 0.46, (k) => k.box(0.16, 0.1, 0.26, 0, 0, 0, DARK).tube(0.03, 0.04, 0.44, 0, 0.22, 0, LIGHT).ball(0.085, 0, 0.47, 0, RED)));
    this.levers = { left, right };
    for (const x of [-0.24, 0.24]) b.tube(0.13, 0.13, 0.03, x, 0.07, 0.03, '#fff6d8').ring(0.13, 0.025, x, 0.08, 0.03, YELLOW);
    b.box(0.14, 0.03, 0.2, 0, 0.07, 0.03, '#35d6ff');
    this.part(this.dash, this.glow);
    this.needles = [-0.24, 0.24].map((x) => {
      const n = this.pivot(x, 0.1, 0.03, this.dash);
      b.box(0.025, 0.02, 0.11, 0, 0, 0.04, '#e0302f');
      this.part(n, this.glow);
      return n;
    });
  }

  update(dt, { f, phase, run, time, superTime, steer }) {
    this.steer += (steer - this.steer) * Math.min(1, dt * 7);
    for (const { hip, knee, side } of this.legs) {
      const s = Math.sin(phase * 0.62) * side;
      const lift = Math.max(0, Math.cos(phase * 0.62) * side);
      hip.rotation.x = -s * 0.5 * run - lift * 0.35 * run;
      knee.rotation.x = (0.12 + lift * 0.8) * run;
    }
    const stomp = Math.abs(Math.cos(phase * 0.62)) * 0.1 * run;
    this.body.position.y = 1.3 + stomp + Math.sin(time * 2) * 0.015;
    this.body.rotation.z = Math.sin(phase * 0.62) * 0.06 * run;
    // martello: alto a riposo, si carica dietro e batte a terra quando il colpo arriva (0,6 secondi)
    const REST = -2.15;
    let a = REST + Math.sin(time * 2) * 0.05;
    const t = f.attackTime;
    if (superTime < 1.3) a = superTime < 0.95 ? REST - 0.95 * ease(clamp01(superTime / 0.4)) : -3.1 + 2.4 * ease(clamp01((superTime - 0.95) / 0.18));
    else if (t < 1.3) {
      if (t < 0.4) a = REST - 0.95 * ease(t / 0.4);
      else if (t < 0.6) a = -3.1 + 2.4 * ((t - 0.4) / 0.2) ** 2;
      else a = -0.7 + (REST + 0.7) * ease(clamp01((t - 0.8) / 0.5));
    }
    this.arm.rotation.x = a;
    this.left.rotation.x = -0.35 + Math.sin(phase * 0.62) * 0.4 * run;
    // le leve fanno quello che fanno le braccia: tirata indietro il martello si alza, spinta avanti batte
    const { left, right } = this.levers;
    right.g.rotation.x = 0.4 - 0.75 * clamp01((-0.7 - a) / 2.4);
    left.g.rotation.x = 0.05 - Math.sin(phase * 0.62) * 0.3 * run + Math.sin(time * 1.3) * 0.05;
    this.hold('left', left);
    this.hold('right', right);
    this.needles[0].rotation.y = -1.2 + run * 1.6 + Math.sin(time * 13) * 0.08;
    this.needles[1].rotation.y = 1.2 - clamp01(1 - t / 1.3) * 2.2 + Math.sin(time * 11) * 0.06;
    this.blink(time);
  }
}

// ---------------------------------------------------------------- Laccacottero: una bomboletta di lacca con l'elica

class Copter extends Machine {
  constructor() {
    super();
    this.size = 1.3;
    const { b, THREE } = this;
    this.body = this.pivot(0, 0, 0);
    const Y = 2;
    // bomboletta sdraiata: fondo, collo, tappo ed erogatore davanti
    b.tube(0.62, 0.7, 0.16, 0, Y, -1.12, LIGHT, 'z').tube(0.4, 0.68, 0.34, 0, Y, 1.2, LIGHT, 'z').tube(0.3, 0.3, 0.3, 0, Y, 1.48, RED, 'z').tube(0.12, 0.15, 0.2, 0, Y, 1.7, INK, 'z');
    b.ring(0.7, 0.06, 0, Y, 1.04, STEEL, 'z').ring(0.7, 0.06, 0, Y, -1.04, STEEL, 'z');
    // cabina
    b.tube(0.56, 0.6, 0.4, 0, Y + 0.64, 0.3, STEEL, 'y', { sides: 24, open: true }).ring(0.56, 0.06, 0, Y + 0.84, 0.3, YELLOW).tube(0.55, 0.55, 0.02, 0, Y + 0.72, 0.3, INK, 'y', { sides: 24 });
    // coda ed elica di coda
    b.tube(0.24, 0.1, 1.3, 0, Y + 0.12, -1.75, STEEL, 'z').box(0.08, 0.62, 0.42, 0, Y + 0.42, -2.3, RED);
    // pattini e bombe appese
    for (const x of [-0.52, 0.52]) {
      b.tube(0.06, 0.06, 1.9, x, Y - 0.98, 0.05, DARK, 'z').box(0.06, 0.4, 0.06, x * 0.92, Y - 0.78, 0.55, DARK).box(0.06, 0.4, 0.06, x * 0.92, Y - 0.78, -0.5, DARK);
      b.ball(0.27, x * 1.75, Y - 0.12, 0.05, INK).tube(0.09, 0.09, 0.1, x * 1.75, Y + 0.16, 0.05, STEEL).box(0.3, 0.08, 0.14, x * 1.4, Y + 0.05, 0.05, DARK);
    }
    // albero dell'elica, dietro a chi guida
    b.tube(0.1, 0.16, 1.5, 0, Y + 1.25, -0.72, DARK).tube(0.2, 0.2, 0.16, 0, Y + 2, -0.72, YELLOW);
    this.part(this.body);
    // etichetta: strisce e scritta, sulla parte di sopra
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 256;
    const c = canvas.getContext('2d');
    c.fillStyle = '#ff5ab4';
    c.fillRect(0, 0, 512, 256);
    c.fillStyle = '#ffffff';
    c.fillRect(0, 0, 512, 22);
    c.fillRect(0, 234, 512, 22);
    c.fillStyle = '#8a2fd0';
    c.fillRect(0, 22, 512, 14);
    c.fillRect(0, 220, 512, 14);
    c.fillStyle = '#ffffff';
    c.font = 'bold 82px sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    for (const x of [128, 384]) c.fillText('LACCA', x, 132, 230);
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    const label = new THREE.MeshStandardMaterial({ map, roughness: 0.4 });
    const can = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.68, 2.1, 28, 1, true).rotateY(Math.PI / 4).rotateX(Math.PI / 2).translate(0, Y, 0), label);
    can.castShadow = true;
    can.frustumCulled = false;
    this.body.add(can);
    this.free.push(map, label);
    this.rotor = this.pivot(0, Y + 2.08, -0.72, this.body);
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2;
      b.box(1.75, 0.05, 0.22, Math.cos(a) * 0.95, 0, Math.sin(a) * 0.95, i % 2 ? '#f4f4f8' : YELLOW, [0, -a, 0]);
    }
    this.part(this.rotor);
    const blur = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.13, depthWrite: false, side: THREE.DoubleSide });
    this.free.push(blur);
    const disc = new THREE.Mesh(new THREE.CircleGeometry(1.85, 32).rotateX(-Math.PI / 2), blur);
    disc.renderOrder = 5;
    this.rotor.add(disc);
    this.tail = this.pivot(0.1, Y + 0.45, -2.3, this.body);
    b.box(0.04, 0.8, 0.09, 0, 0, 0, LIGHT).box(0.04, 0.09, 0.8, 0, 0, 0, LIGHT);
    this.part(this.tail);
    // postazione: cloche da aereo a due mani, radar, parabrezza e il pulsantone rosso delle bombe
    this.station(0, Y + 0.16, 0.16, this.body, { wide: 0.86, far: 0.76 });
    b.box(0.2, 0.36, 0.24, -0.43, 0.98, 0.36, DARK).tube(0.1, 0.1, 0.04, -0.43, 1.18, 0.36, YELLOW);
    b.tube(0.035, 0.045, 0.36, 0, 1.12, 0.56, DARK, 'z');
    this.part(this.seat);
    this.button = this.pivot(-0.43, 1.22, 0.36, this.seat);
    b.tube(0.075, 0.08, 0.07, 0, 0, 0, '#ff2a20');
    this.part(this.button, this.glow);
    this.yoke = this.pivot(0, 1.2, 0.4, this.seat);
    b.box(0.36, 0.07, 0.07, 0, -0.04, 0, LIGHT).ball(0.07, 0, -0.04, 0, YELLOW);
    for (const x of [-0.19, 0.19]) b.box(0.07, 0.24, 0.08, x, 0.04, 0, LIGHT).box(0.08, 0.07, 0.09, x, 0.18, 0, RED);
    this.part(this.yoke);
    b.tube(0.13, 0.13, 0.03, 0, 0.07, 0.03, '#0c5a2c').ring(0.13, 0.02, 0, 0.08, 0.03, '#3cff6a').ring(0.065, 0.008, 0, 0.09, 0.03, '#3cff6a');
    for (const x of [-0.28, 0.28]) b.box(0.18, 0.03, 0.15, x, 0.07, 0.03, '#35d6ff');
    this.part(this.dash, this.glow);
    this.radar = this.pivot(0, 0.095, 0.03, this.dash);
    b.box(0.02, 0.01, 0.12, 0, 0, 0.06, '#c8ffd4');
    this.part(this.radar, this.glow);
    const glass = new THREE.MeshStandardMaterial({ color: '#bfeaff', transparent: true, opacity: 0.32, roughness: 0.1, depthWrite: false, side: THREE.DoubleSide });
    this.free.push(glass);
    const shield = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.74, 0.42, 20, 1, true, -1.05, 2.1).translate(0, 1.26, 0.26), glass);
    shield.renderOrder = 4;
    this.seat.add(shield);
    this.press = 0;
  }

  update(dt, { f, run, time, superTime, steer }) {
    this.rotor.rotation.y += dt * 24;
    this.tail.rotation.x += dt * 30;
    this.steer += (steer - this.steer) * Math.min(1, dt * 7);
    this.body.position.y = Math.sin(time * 2.6) * 0.12;
    this.body.rotation.x = run * 0.16;
    this.body.rotation.z = Math.sin(time * 1.7) * 0.05 - this.steer * 0.12 + (f.stun > 0 ? Math.sin(time * 18) * 0.12 : 0);
    // la cloche va avanti con la velocità e gira con la macchina
    this.yoke.rotation.z = -this.steer * 0.7 + Math.sin(time * 1.7) * 0.1;
    this.yoke.position.z = 0.36 + run * 0.08;
    const { left, right } = this.hands;
    left.set(0.19, 0.04, 0).applyEuler(this.yoke.rotation).add(this.yoke.position);
    right.set(-0.19, 0.04, 0).applyEuler(this.yoke.rotation).add(this.yoke.position);
    // per sganciare le bombe la mano destra batte sul pulsante
    const drop = f.attackTime < 0.45 || superTime < 0.45;
    this.press += ((drop ? 1 : 0) - this.press) * Math.min(1, dt * (drop ? 22 : 8));
    right.lerp(this.button.position, this.press);
    right.y += 0.05 * this.press + Math.sin(this.press * Math.PI) * 0.12;
    this.button.position.y = 1.22 - 0.04 * this.press;
    this.radar.rotation.y -= dt * 4;
    this.blink(time);
  }
}

// ---------------------------------------------------------------- Armatura coi cannoni: un guscio enorme, guidato da dentro

class Armor extends Machine {
  constructor() {
    super();
    this.size = 1.2;
    const { b } = this;
    // gambe corazzate
    this.legs = [1, -1].map((side) => {
      const hip = this.pivot(side * 0.44, 1.12, 0);
      b.ball(0.27, 0, 0, 0, DARK).tube(0.29, 0.24, 0.5, 0, -0.27, 0.01, RED, 'y', { sides: 10 }).ring(0.27, 0.045, 0, -0.12, 0.01, YELLOW);
      this.part(hip);
      const knee = this.pivot(0, -0.54, 0.02, hip);
      b.ball(0.23, 0, 0, 0.05, LIGHT).tube(0.24, 0.33, 0.44, 0, -0.26, 0, STEEL, 'y', { sides: 10 }).ring(0.32, 0.05, 0, -0.42, 0, YELLOW).box(0.54, 0.18, 0.8, 0, -0.49, 0.12, DARK).box(0.5, 0.14, 0.2, 0, -0.45, 0.5, RED);
      this.part(knee);
      return { hip, knee, side };
    });
    // busto: chi guida sta nel collo, con una piastra dietro
    this.body = this.pivot(0, 1.15, 0);
    b.tube(0.42, 0.36, 0.3, 0, 0, 0, DARK, 'y', { sides: 10 }).tube(0.72, 0.5, 0.98, 0, 0.62, 0, STEEL, 'y', { sides: 12, open: true }).tube(0.68, 0.68, 0.02, 0, 0.92, 0, INK, 'y', { sides: 12 });
    b.ring(0.7, 0.1, 0, 1.12, 0, YELLOW).ring(0.58, 0.06, 0, 0.36, 0, DARK);
    b.box(0.46, 0.5, 0.14, 0.32, 0.74, 0.57, RED, [-0.22, 0.46, 0]).box(0.46, 0.5, 0.14, -0.32, 0.74, 0.57, RED, [-0.22, -0.46, 0]);
    b.tube(0.22, 0.22, 0.2, 0, 0.66, 0.66, '#35d6ff', 'z').ring(0.22, 0.06, 0, 0.66, 0.76, YELLOW, 'z');
    b.box(1.05, 0.75, 0.16, 0, 1.42, -0.68, RED, [-0.12, 0, 0]).box(0.7, 0.12, 0.2, 0, 1.8, -0.72, YELLOW, [-0.12, 0, 0]);
    b.box(1, 0.85, 0.42, 0, 0.62, -0.8, DARK);
    for (const x of [-0.3, 0.3]) b.tube(0.17, 0.22, 0.36, x, 0.08, -0.83, LIGHT).ring(0.21, 0.04, x, -0.08, -0.83, YELLOW);
    for (const x of [-1, 1]) b.ball(0.46, x, 0.86, 0, STEEL, 0.85).ring(0.44, 0.06, x, 0.82, 0, YELLOW);
    this.part(this.body);
    this.arms = [1, -1].map((side) => {
      const arm = this.pivot(side * 1.14, 0.74, 0, this.body);
      b.tube(0.22, 0.2, 0.5, 0, -0.25, 0, DARK, 'y', { sides: 10 }).ball(0.22, 0, -0.52, 0, LIGHT);
      b.tube(0.22, 0.31, 0.56, 0, -0.7, 0.22, STEEL, 'y', { sides: 10 }).ring(0.31, 0.05, 0, -0.96, 0.22, YELLOW).ball(0.29, 0, -1.12, 0.22, RED);
      this.part(arm);
      return { arm, side };
    });
    // cannoni sopra alle spalle
    this.cannons = [1, -1].map((side) => {
      const gun = this.pivot(side * 1.06, 1.46, -0.1, this.body);
      b.box(0.2, 0.3, 0.3, 0, -0.26, 0, DARK).box(0.46, 0.4, 0.66, 0, 0, -0.2, RED).tube(0.2, 0.24, 1.15, 0, 0.02, 0.6, DARK, 'z').ring(0.21, 0.07, 0, 0.02, 1.18, LIGHT, 'z').ring(0.24, 0.05, 0, 0.02, 0.4, YELLOW, 'z').tube(0.14, 0.14, 0.04, 0, 0.02, 1.18, '#000000', 'z');
      this.part(gun);
      return gun;
    });
    // postazione: due impugnature col grilletto in fondo ai braccioli, una per cannone, e lo schermo col mirino
    this.station(0, 0.36, -0.16, this.body, { wide: 0.9, far: 0.72 });
    for (const x of [-0.42, 0.42]) b.box(0.17, 0.09, 0.62, x, 1.02, 0.06, STEEL).box(0.13, 0.05, 0.4, x, 1.08, -0.04, LEATHER).box(0.12, 0.3, 0.12, x, 0.86, -0.1, DARK);
    this.part(this.seat);
    const [left, right] = [1, -1].map((side) => this.lever(side * 0.42, 1.06, 0.31, 0.17, (k) => k.ball(0.075, 0, 0, 0, DARK, 0.6).box(0.075, 0.24, 0.085, 0, 0.13, 0, INK).box(0.085, 0.06, 0.095, 0, 0.27, 0, RED).box(0.035, 0.07, 0.04, 0, 0.17, 0.06, YELLOW)));
    this.grips = [left, right];
    b.box(0.46, 0.03, 0.26, 0, 0.07, 0.03, '#062a3a');
    for (const x of [-0.34, 0.34]) b.box(0.13, 0.03, 0.2, x, 0.07, 0.03, '#ff8a1a');
    this.part(this.dash, this.glow);
    this.cross = this.pivot(0, 0.095, 0.03, this.dash);
    b.ring(0.075, 0.01, 0, 0, 0, '#ff4a3a').box(0.22, 0.012, 0.014, 0, 0, 0, '#35ffd0').box(0.014, 0.012, 0.22, 0, 0, 0, '#35ffd0');
    this.part(this.cross, this.glow);
  }

  update(dt, { f, phase, run, time, superTime, steer }) {
    const step = phase * 0.66;
    for (const { hip, knee, side } of this.legs) {
      const lift = Math.max(0, Math.cos(step) * side);
      hip.rotation.x = -Math.sin(step) * side * 0.55 * run - lift * 0.3 * run;
      knee.rotation.x = (0.12 + lift * 0.8) * run;
    }
    const stomp = Math.abs(Math.cos(step)) * 0.08 * run;
    this.body.position.y = 1.15 + stomp + Math.sin(time * 2) * 0.012;
    this.body.rotation.z = Math.sin(step) * 0.05 * run;
    for (const { arm, side } of this.arms) {
      arm.rotation.x = Math.sin(step) * side * 0.45 * run - 0.1;
      arm.rotation.z = side * 0.14;
    }
    this.steer += (steer - this.steer) * Math.min(1, dt * 7);
    // i cannoni sparano uno per volta (rinculo); coi razzi puntano verso l'alto
    const aim = superTime < 1 ? -0.9 * ease(clamp01(Math.min(superTime, 1 - superTime) / 0.2)) : 0;
    this.cannons.forEach((gun, i) => {
      const shot = f.attackTime < 0.12 && Math.floor(f.ammo * 40 + superTime * 11) % 2 === i;
      gun.position.z += ((shot ? -0.36 : -0.1) - gun.position.z) * Math.min(1, dt * 26);
      gun.rotation.x += (aim - gun.rotation.x) * Math.min(1, dt * 14);
      // l'impugnatura di quella parte segue il suo cannone: rinculo, mira e curve
      const { g } = this.grips[i];
      g.rotation.set(0.12 + aim * 0.55 + (gun.position.z + 0.1) * 1.5 + run * 0.1, 0, -this.steer * 0.35 + Math.sin(time * 1.6 + i) * 0.05);
      this.hold(i ? 'right' : 'left', this.grips[i]);
    });
    this.cross.position.x = Math.sin(time * 1.9) * 0.06 + this.steer * 0.06;
    this.cross.position.z = 0.03 + Math.sin(time * 1.3) * 0.02;
    this.blink(time);
  }
}

export const createMachines = () => new Map([['robot', new Robot()], ['copter', new Copter()], ['armor', new Armor()]]);
