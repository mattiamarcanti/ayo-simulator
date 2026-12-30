// Battaglia a Squadre: il veicolo che si monta attorno a chi l'ha chiamato, nei secondi di attesa (VEHICLE_CALL in
// teams.js). Si vede subito tutta la macchina trasparente, come un progetto, poi quella vera sale da terra fino in cima,
// con le scintille dove la si sta montando. Segue chi l'ha chiamata, che intanto può muoversi e combattere.
//
// La parte già montata è tagliata da un piano (clippingPlanes). Il piano resta sempre sui materiali delle macchine, a fine
// montaggio lontanissimo: toglierlo farebbe rifare gli shader, cioè uno scatto in mezzo alla partita.
import { getThree } from '../ayoVolley/three.js';
import { linear } from './effects.js';

const FAR = 999;
const IDLE = { f: { attackTime: 9, stun: 0, ammo: 0 }, phase: 0, run: 0, time: 0, superTime: 9, steer: 0 }; // la macchina non fa i gesti di chi sta ancora combattendo a piedi

export class VehicleBuild {
  constructor(arena, machines) {
    const THREE = getThree();
    this.arena = arena;
    this.machines = machines;
    this.time = 0;
    this.active = new Map(); // id della macchina -> { view, machine, ghost, plane, edge }
    arena.renderer.localClippingEnabled = true;
    this.parts = new Map();
    for (const [id, machine] of machines) {
      const plane = new THREE.Plane(new THREE.Vector3(0, -1, 0), FAR);
      for (const m of [machine.material, machine.glow]) m.clippingPlanes = [plane];
      const color = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.2, depthWrite: false, blending: THREE.AdditiveBlending });
      machine.update(0, IDLE); // in posa, così il progetto e la macchina vera combaciano
      const ghost = machine.group.clone();
      ghost.visible = true;
      ghost.traverse((o) => {
        if (!o.isMesh) return;
        o.material = color;
        o.castShadow = o.receiveShadow = false;
        o.renderOrder = 5;
      });
      ghost.scale.setScalar(machine.size);
      const height = new THREE.Box3().setFromObject(ghost).max.y;
      const edge = new THREE.Mesh(new THREE.RingGeometry(1.25, 1.5, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.9, depthWrite: false, side: THREE.DoubleSide }));
      const floor = new THREE.Mesh(new THREE.RingGeometry(1.55, 1.8, 8, 1).rotateX(-Math.PI / 2), edge.material);
      floor.position.y = 0.08;
      edge.renderOrder = floor.renderOrder = 6;
      this.parts.set(id, { machine, height, plane, ghost, edge, floor, color });
    }
  }

  // Tutto quello che si vedrà, per disegnarlo una volta durante la schermata iniziale.
  get preview() {
    return [...this.parts.values()].flatMap((p) => [p.ghost, p.edge]);
  }

  start(view, id, color) {
    const p = this.parts.get(id);
    this.stop(id);
    p.color.color.set(color);
    p.edge.material.color.set(color);
    p.view = view;
    p.machine.group.scale.setScalar(p.machine.size);
    p.machine.group.visible = true;
    view.turn.add(p.machine.group, p.ghost, p.edge, p.floor);
    this.active.set(id, p);
  }

  // Finito o annullato. La macchina finita resta attaccata: la prende FighterView.ride.
  stop(id) {
    const p = this.active.get(id);
    if (!p) return;
    this.active.delete(id);
    p.plane.constant = FAR;
    p.machine.group.position.y = 0;
    p.machine.group.visible = false;
    for (const o of [p.machine.group, p.ghost, p.edge, p.floor]) o.removeFromParent();
  }

  // done(f): a che punto è, da 0 a 1.
  update(dt, done) {
    this.time += dt;
    const { particles } = this.arena;
    for (const p of this.active.values()) {
      const { f } = p.view;
      const u = done(f);
      const y = u * p.height;
      const down = -p.view.turn.position.y; // chi corre saltella, la macchina no
      p.plane.constant = y;
      p.machine.update(dt, IDLE);
      p.machine.group.position.y = p.ghost.position.y = down;
      p.color.opacity = 0.16 + Math.sin(this.time * 9) * 0.05;
      p.edge.position.y = down + y;
      p.edge.scale.setScalar(0.85 + Math.sin(this.time * 14) * 0.06);
      p.floor.rotation.y = this.time * 2;
      if (!p.view.root.visible || Math.random() > dt * 40) continue;
      const a = Math.random() * Math.PI * 2;
      const r = 0.5 + Math.random() * 0.8;
      particles.spark({
        x: f.x + Math.cos(a) * r, y, z: f.z + Math.sin(a) * r, vx: Math.cos(a) * 2.5, vy: 1.5 + Math.random() * 2, vz: Math.sin(a) * 2.5,
        life: 0.45, size: 0.24, color: linear(Math.random() < 0.6 ? '#ffd23f' : '#ffffff'),
      });
    }
  }

  dispose() {
    for (const id of [...this.active.keys()]) this.stop(id);
    for (const p of this.parts.values()) {
      p.color.dispose();
      p.edge.material.dispose();
      p.edge.geometry.dispose();
      p.floor.geometry.dispose();
    }
  }
}
