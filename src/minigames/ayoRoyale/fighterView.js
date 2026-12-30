// Ayo Battle: il personaggio 3D nell'arena. Usa gli stessi modelli .vrm di Ayo Volley e Ayo Kart (e lo stesso
// scheletro dei piloti, VrmDriver), con la testa più grande così si riconosce dall'alto. Le pose sono calcolate
// qui: fermo, corsa, lancio, colpo a due mani, esultanza, stordito.
import { getThree } from '../ayoVolley/three.js';
import { VrmDriver } from '../ayoKart/kartModel.js';
import { VrmBody } from '../ayoVolley/VrmBody.js';

const HEIGHT = 1.95; // altezza del corpo in caselle (senza contare la testa ingrandita)
const HEAD = 1.6; // quanto è ingrandita la testa
const THROW = 0.3; // durata del gesto dell'attacco (secondi)
const CUT = 0.13; // durata di un colpo di katana

// Maglie colorate (i modelli hanno quasi tutti vestiti neri, dall'alto non si distinguerebbero). Ayo è bianco.
const SHIRTS = ['#ffffff', '#ff4a55', '#ffd23f', '#3cc85a', '#ff8a1a', '#b45cff', '#ff5ab4', '#1fd1c8', '#4a7dff', '#b8e04a'];

// Braccia (gradi): stese lungo il corpo, vanno avanti e indietro al contrario delle gambe. swing: quanto
// oscillano dalla spalla correndo; elbow: piega del gomito da fermo e correndo; bend: quanto si piega in più
// quando il braccio va avanti; lag: il gomito segue la spalla con un po' di ritardo (radianti del passo);
// out, fore: quanto braccio e avambraccio stanno staccati dal corpo.
const ARM = { swing: 32, back: 4, elbow: [12, 20], bend: 13, lag: 0.55, out: 13, fore: 6 };

const GHOST = 0.55; // quanto resta visibile Ayo nascosto in un cespuglio (0 = invisibile, 1 = pieno)

const DEG = Math.PI / 180;
const mix = (a, b, t) => a + (b - a) * t;

class FighterBody extends VrmDriver {
  constructor(vrm, parent, shirt) {
    super(vrm, parent, { seat: { y: 0, z: 0 } });
    const { tintKit, paintShirt, multiply } = VrmBody.prototype;
    if (shirt) tintKit.call({ THREE: this.THREE, vrm, paintShirt, multiply }, { jersey: shirt, shorts: '#5a6a8a' });
    const hips = this.bone('hips').position.y;
    this.s = HEIGHT / Math.max(0.5, hips * 1.86);
    vrm.scene.scale.setScalar(this.s);
    vrm.scene.position.set(0, 0, 0);
    vrm.humanoid.getRawBoneNode('head')?.scale.setScalar(HEAD);
    vrm.scene.traverse((o) => {
      if (o.isMesh) o.castShadow = true;
    });
    this.curl(0.45);
  }

  // s: { phase, run (0-1), attack (secondi dall'ultimo attacco), both (due mani), cheer, stun, time,
  // slash (katana in mano: null, o { cuts, cut } = colpi già dati e secondi dall'ultimo),
  // ride: seduto ai comandi della macchina di un boss (bossView.js): dove stanno le mani, { left, right }; steer }
  pose(s) {
    const V = this.THREE.Vector3;
    const d = (this.dirs ??= Array.from({ length: 4 }, () => new V()));
    const { run } = s;
    const sway = Math.sin(s.time * 2.2) * 0.03;
    const lean = s.stun ? Math.sin(s.time * 5) * 0.2 : s.ride ? s.steer * 0.14 : 0;
    this.aim('spine', 'chest', this.dir(lean + sway, 1, 0.06 + run * 0.2, d[0]));
    this.aim('neck', 'head', this.dir(lean, 1, 0.05, d[0]));
    const head = this.bone('head');
    if (head) head.rotation.set(s.stun ? 0.3 : -0.12, s.ride ? s.steer * 0.35 : Math.sin(s.time * 0.9) * 0.12 * (1 - run), lean);
    for (const [side, sx, k] of [['left', 1, 1], ['right', -1, -1]]) {
      const swing = Math.sin(s.phase) * k;
      const lift = Math.max(0, Math.cos(s.phase) * k);
      const thigh = swing * 0.85 * run + 0.12 * run;
      const shin = thigh - (0.3 + lift * 1.25) * run;
      this.aim(`${side}UpperLeg`, `${side}LowerLeg`, this.dir(sx * 0.1, -Math.cos(thigh), Math.sin(thigh), d[1]));
      this.aim(`${side}LowerLeg`, `${side}Foot`, this.dir(sx * 0.02, -Math.cos(shin), Math.sin(shin), d[2]));
      if (this.bone(`${side}Toes`)) this.aim(`${side}Foot`, `${side}Toes`, this.dir(sx * 0.15, -0.25 - lift * run, 1, d[3]));
      if (s.ride) {
        this.aim(`${side}UpperLeg`, `${side}LowerLeg`, this.dir(sx * 0.22, -0.12, 1, d[1]));
        this.aim(`${side}LowerLeg`, `${side}Foot`, this.dir(0, -1, 0.2, d[2]));
        // mani sui comandi, gomiti larghi e in basso
        this.arm(side, this.point(s.ride[side], d[1]), this.dir(sx * 0.8, -0.7, -0.3, d[2]));
      } else this.arm3(side, sx, k, s, d);
    }
    if (Boolean(s.ride) !== this.driving) {
      this.driving = Boolean(s.ride);
      this.curl(this.driving ? 0.95 : 0.45);
    }
  }

  // k: 1 = sinistra, -1 = destra (la gamba di quel lato è a sin(phase) * k)
  arm3(side, sx, k, s, d) {
    const { run } = s;
    // da fermo le braccia dondolano appena, ognuna per conto suo
    const rest = Math.sin(s.time * 1.5 + k) * 2.5 * (1 - run);
    const swing = -Math.sin(s.phase) * k;
    const late = -Math.sin(s.phase - ARM.lag) * k;
    const shoulder = (swing * ARM.swing - ARM.back) * run + rest + 2;
    const elbow = mix(ARM.elbow[0], ARM.elbow[1] + late * ARM.bend, run) + rest * 0.6;
    const hang = (a, out) => [sx * Math.sin(out * DEG), -Math.cos(a * DEG) * Math.cos(out * DEG), Math.sin(a * DEG) * Math.cos(out * DEG)];
    let upper = hang(shoulder, ARM.out);
    let fore = hang(shoulder + elbow, ARM.fore);
    const u = s.attack / THROW;
    if (s.slash && side === 'right') {
      // katana: tirata indietro nello scatto, poi un taglio da una parte e uno dall'altra
      const { cuts, cut } = s.slash;
      const wide = [sx * 1, 0.45, 0.25];
      const across = [-sx * 0.75, -0.1, 0.9];
      const t = 1 - (1 - Math.min(1, cut / CUT)) ** 2;
      const [from, to] = cuts % 2 ? [wide, across] : [across, wide];
      upper = cuts ? from.map((v, i) => mix(v, to[i], t)) : [sx * 0.7, -0.35, -0.7];
      fore = cuts ? upper : [sx * 0.5, 0.1, -0.9];
    } else if (s.cheer) {
      const wave = Math.sin(s.time * 9) * 0.18;
      upper = [sx * (0.55 + wave), 1, 0.05];
      fore = [sx * (0.1 + wave), 1, 0.05];
    } else if (u < 1 && (s.both || side === 'right')) {
      // il braccio parte da dietro la testa e si distende in avanti
      const t = Math.min(1, u / 0.35);
      const back = u > 0.6 ? (u - 0.6) / 0.4 : 0;
      const aim = s.both ? [sx * 0.22, 0.05, 1] : [sx * 0.12, 0.08, 1];
      const from = s.both ? [sx * 0.5, -0.2, -0.3] : [sx * 0.6, 0.75, -0.5];
      const out = aim.map((v, i) => mix(from[i], v, t));
      upper = out.map((v, i) => mix(v, upper[i], back));
      fore = out.map((v, i) => mix(i === 1 ? v + (1 - t) * 0.6 : v, fore[i], back));
    }
    this.aim(`${side}UpperArm`, `${side}LowerArm`, this.dir(...upper, d[1]));
    this.aim(`${side}LowerArm`, `${side}Hand`, this.dir(...fore, d[2]));
  }
}

// Dove sta la mano destra (pos) e dove punta l'avambraccio (dir), nel mondo: per la katana.
FighterBody.prototype.hand = function hand(pos, dir) {
  const { humanoid } = this.vrm;
  humanoid.getRawBoneNode('rightLowerArm').getWorldPosition(dir);
  humanoid.getRawBoneNode('rightHand').getWorldPosition(pos);
  dir.subVectors(pos, dir).normalize();
};

// Corpo semplice, se il modello manca: una capsula con la faccia del personaggio.
class SimpleBody {
  constructor(parent, face, color) {
    const THREE = getThree();
    this.group = new THREE.Group();
    this.free = [];
    const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.8 });
    const geo = new THREE.CapsuleGeometry(0.28, 0.5, 4, 12);
    const body = new THREE.Mesh(geo, mat);
    body.position.y = 0.55;
    body.castShadow = true;
    const tex = new THREE.CanvasTexture(face);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.magFilter = tex.minFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex }));
    sprite.scale.set(1, 1.15, 1);
    sprite.position.y = 1.45;
    this.group.add(body, sprite);
    this.free.push(mat, geo, tex, sprite.material);
    parent.add(this.group);
  }

  update(s) {
    this.group.position.y = Math.abs(Math.sin(s.phase)) * 0.12 * s.run;
  }

  dispose() {
    this.group.removeFromParent();
    this.free.forEach((o) => o.dispose());
  }
}

// Rende trasparente un personaggio intero. Ogni pezzo ha un doppione che non si vede e segna solo la profondità,
// disegnato prima: così attraverso i vestiti si vede il cespuglio e non il corpo che c'è sotto.
class Ghost {
  constructor(object) {
    this.parts = [];
    this.shells = [];
    this.on = false;
    const meshes = [];
    object.traverse((o) => (o.isMesh || o.isSprite) && meshes.push(o));
    for (const mesh of meshes) {
      const list = [].concat(mesh.material);
      for (const m of list) this.parts.push({ mesh, m, transparent: m.transparent, opacity: m.opacity, order: mesh.renderOrder });
      if (!mesh.isMesh || list.some((m) => m.transparent)) continue; // i pezzi già trasparenti non coprono niente
      const mats = list.map((m) => {
        const c = m.clone();
        c.transparent = true; // va disegnato dopo il terreno, altrimenti ci farebbe un buco
        c.colorWrite = false;
        return c;
      });
      const shell = mesh.clone(false);
      shell.material = Array.isArray(mesh.material) ? mats : mats[0];
      shell.morphTargetInfluences = mesh.morphTargetInfluences; // stessa faccia (occhi chiusi, bocca)
      shell.castShadow = false;
      shell.renderOrder = 2.4;
      shell.visible = false;
      mesh.parent.add(shell);
      this.shells.push(shell);
    }
  }

  // alpha: 1 = pieno
  set(alpha) {
    const on = alpha < 0.99;
    if (on !== this.on) {
      this.on = on;
      for (const shell of this.shells) shell.visible = on;
      for (const { mesh, m, transparent, order } of this.parts) {
        m.transparent = on || transparent;
        m.needsUpdate = true;
        mesh.renderOrder = on ? 2.5 + order * 0.001 : order;
      }
    }
    for (const { m, opacity } of this.parts) {
      m.opacity = on ? opacity * alpha : opacity;
      if (m.uniforms?.opacity) m.uniforms.opacity.value = m.opacity;
    }
  }
}

export class FighterView {
  // color: anello a terra; shirt: colore della maglia (altrimenti uno a turno).
  constructor(arena, f, { vrm, face, plain = false, color = f.isPlayer ? '#3fc8ff' : '#ff4a55', shirt = SHIRTS[f.index % SHIRTS.length] }) {
    const THREE = getThree();
    this.f = f;
    this.arena = arena;
    this.root = new THREE.Group();
    this.turn = new THREE.Group();
    this.root.add(this.turn);
    // il corpo sta in un gruppo suo: si sposta sulla macchina di un boss, o si sdraia quando è a terra
    this.rider = new THREE.Group();
    this.turn.add(this.rider);
    this.machine = null;
    this.superTime = 9;
    this.lie = 0;
    this.body = vrm ? new FighterBody(vrm, this.rider, plain ? null : shirt) : new SimpleBody(this.rider, face, color);
    // anello a terra: azzurro Ayo, rosso gli altri; quello di Ayo ha la punta verso dove guarda
    const ring = new THREE.RingGeometry(0.5, 0.64, 32);
    ring.rotateX(-Math.PI / 2);
    const fill = new THREE.CircleGeometry(0.52, 28);
    fill.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.95, depthWrite: false });
    const soft = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.3, depthWrite: false });
    this.ring = new THREE.Mesh(ring, mat);
    this.fill = new THREE.Mesh(fill, soft);
    this.ring.position.y = 0.05;
    this.fill.position.y = 0.045;
    this.ring.renderOrder = this.fill.renderOrder = 2;
    this.root.add(this.ring, this.fill);
    this.free = [ring, fill, mat, soft];
    if (f.isPlayer) {
      const tip = new THREE.BufferGeometry();
      tip.setAttribute('position', new THREE.Float32BufferAttribute([-0.2, 0.05, 0.69, 0.2, 0.05, 0.69, 0, 0.05, 0.98], 3));
      const arrow = new THREE.Mesh(tip, mat);
      arrow.renderOrder = 2;
      this.turn.add(arrow);
      this.arrow = arrow; // nella Doppia Sopravvivenza ce l'ha solo chi si sta controllando
      this.free.push(tip);
    }
    this.yaw = Math.PI / 2 - f.dir;
    this.phase = Math.random() * 6;
    this.run = 0;
    this.time = Math.random() * 10;
    this.cheer = false;
    this.ghost = f.isPlayer ? new Ghost(vrm ? vrm.scene : this.body.group) : null; // senza l'anello, che resta ben visibile
    this.alpha = 1;
    arena.scene.add(this.root);
  }

  // Sale sulla macchina di un boss (null: torna a piedi).
  ride(machine) {
    if (this.machine === machine) return;
    if (this.machine) {
      this.machine.group.removeFromParent();
      this.machine.group.visible = false;
    }
    this.machine = machine;
    this.superTime = 9;
    this.rider.position.set(0, 0, 0);
    this.rider.rotation.set(0, 0, 0);
    (machine ? machine.seat : this.turn).add(this.rider); // seduto si muove con la macchina
    this.ring.scale.setScalar(machine ? 1 + this.f.big * 1.7 : 1);
    this.fill.scale.copy(this.ring.scale);
    if (!machine) return;
    this.turn.add(machine.group);
    machine.group.scale.setScalar(machine.size);
    machine.group.visible = true;
  }

  // shown: chi guarda può vederlo (non è nascosto in un cespuglio); hidden: gli altri non lo vedono (solo Ayo).
  update(dt, shown, hidden = false) {
    const { f, arena } = this;
    this.time += dt;
    const near = Math.abs(f.x - arena.look.x) < 17 && Math.abs(f.z - arena.look.z) < 13;
    this.root.visible = near && ((f.alive && shown) || Boolean(f.down) || f.waiting > 0);
    // down: a terra, da rianimare (Doppia Sopravvivenza); waiting: aspetta nella piazza (Battaglia a Squadre)
    this.superTime += dt;
    // la rotazione va avanti anche quando non si vede, così ricompare già girato
    let d = Math.PI / 2 - f.dir - this.yaw;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    this.yaw += d * Math.min(1, dt * 16);
    const speed = Math.hypot(f.vx, f.vz);
    this.run += (Math.min(1, speed / 2.4) - this.run) * Math.min(1, dt * 12);
    this.phase += dt * (6 + speed * 1.9);
    this.lie += ((f.down ? 1 : 0) - this.lie) * Math.min(1, dt * 9);
    if (!this.root.visible) return;
    if (this.ghost) {
      this.alpha += ((hidden ? GHOST : 1) - this.alpha) * Math.min(1, dt * 12);
      this.ghost.set(this.alpha);
    }
    const hop = this.cheer ? Math.abs(Math.sin(this.time * 6)) * 0.35 : Math.abs(Math.cos(this.phase)) * 0.06 * this.run;
    this.root.position.set(f.x, 0, f.z);
    this.turn.position.y = this.machine ? 0 : hop * (1 - this.lie);
    this.turn.rotation.y = this.yaw;
    if (f.isPlayer) {
      // a terra: sdraiato a pancia in su; appena rialzato lampeggia (non può essere colpito;
      // mentre gli si monta attorno il veicolo no: si vede già da quello)
      this.rider.rotation.x = -this.lie * Math.PI * 0.5;
      this.rider.position.set(0, this.lie * 0.22, this.lie * 0.9);
      this.rider.visible = !(f.shield > 0 && !f.calling && Math.sin(this.time * 26) > 0.35);
    }
    const steer = Math.max(-1, Math.min(1, d * 2.5));
    this.machine?.update(dt, { f, phase: this.phase, run: this.run, time: this.time, superTime: this.superTime, steer });
    const type = f.kit.attack.type;
    this.body.update({
      phase: this.phase, run: this.run, attack: f.attackTime, both: type === 'wave' || type === 'cone', cheer: this.cheer,
      slash: this.armed ? { cuts: f.slash?.cuts ?? f.kit.super.n, cut: f.slash?.cuts ? f.slash.sinceCut : 9 } : null,
      ride: this.machine?.hands, steer: this.machine?.steer ?? 0,
      stun: f.stun > 0, time: this.time, mood: this.cheer ? 'happy' : f.stun > 0 || f.hp < f.maxHp * 0.25 ? 'sad' : null,
    }, dt, true, null);
  }

  // Ha la katana in mano: durante la Super e un attimo dopo.
  get armed() {
    return Boolean(this.f.slash) || this.f.sheath > 0;
  }

  // Posizione della mano destra e direzione dell'avambraccio, nel mondo.
  hand(pos, dir) {
    this.root.updateWorldMatrix(true, true);
    if (this.body.hand) this.body.hand(pos, dir);
    else {
      const a = this.yaw - 0.6;
      dir.set(Math.sin(this.yaw), 0.2, Math.cos(this.yaw)).normalize();
      pos.set(this.f.x + Math.sin(a) * 0.4, 0.8, this.f.z + Math.cos(a) * 0.4);
    }
  }

  dispose() {
    this.root.removeFromParent();
    this.body.dispose();
    this.free.forEach((o) => o.dispose());
  }
}
