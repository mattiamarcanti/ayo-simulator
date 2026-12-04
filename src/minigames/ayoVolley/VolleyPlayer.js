// Un giocatore di Ayo Volley: il corpo animato (uguale per tutti, cambia la divisa) con la faccia sopra.
// Sta sul campo visto dall'alto: (x, y) è il punto a terra, z l'altezza del salto.
// Si disegna in piedi, un po' di lato (la faccia guarda a destra o a sinistra, verso la palla).
// Si muove e salta da solo (runTo, jump) e si aggiorna con update(dt), dove dt è il tempo di gioco:
// quando il gioco si ferma per una scelta, i giocatori si fermano con lui.
import { FACE_NECK, HEAD_CROP } from '../../characters.js';
import { ANIMS, FEET, FRAME_H, FRAME_POINTS, FRAME_W, POSE_POINTS, armKey, bodyKey } from './art.js';

export const RUN_SPEED = 130; // pixel al secondo prima dell'ingrandimento

export class VolleyPlayer {
  constructor(scene, { kit, face, facing = 1, scale = 1, x, y, name }) {
    this.scene = scene;
    this.facing = facing;
    this.S = scale;
    this.x = x;
    this.y = y;
    this.z = 0;
    this.name = name;
    this.move = null;
    this.jumpState = null;
    this.anim = null;
    this.frame = 0;
    this.lookAt = null; // x da guardare quando è fermo (la palla)

    this.shadow = scene.add.ellipse(x, y, 18 * scale, 6 * scale, 0x000000, 0.28).setDepth(2);
    const sprite = (key) => scene.add.image(x, y, key, 0).setOrigin(FEET.x / FRAME_W, FEET.y / FRAME_H).setScale(scale);
    this.body = sprite(bodyKey(kit));
    this.head = scene.add.image(x, y, face)
      .setOrigin(FACE_NECK.x / HEAD_CROP.w, (FACE_NECK.y + 2) / HEAD_CROP.h)
      .setScale(scale);
    // il braccio davanti va sopra la faccia
    this.arm = sprite(armKey(kit));
    this.parts = [this.body, this.head, this.arm, this.shadow];
    this.setFacing(facing);
    this.play('idle');
  }

  get moving() {
    return this.move !== null;
  }

  get airborne() {
    return this.jumpState !== null;
  }

  setFacing(dir) {
    if (!dir) return this;
    this.facing = dir;
    for (const o of [this.body, this.head, this.arm]) o.setFlipX(dir < 0);
    return this;
  }

  // Animazione da ANIMS. Quelle che non si ripetono restano sull'ultimo fotogramma.
  play(name, { onEnd = null } = {}) {
    const def = ANIMS[name];
    if (!def) return this;
    this.anim = { name, def, t: 0, onEnd };
    this.setFrame(def.frames[0]);
    return this;
  }

  setFrame(frame) {
    this.frame = frame;
    this.body.setFrame(frame);
    this.arm.setFrame(frame);
    return this;
  }

  // Corre fino a (x, y). onArrive quando arriva.
  runTo(x, y, { speed = RUN_SPEED, onArrive = null, rest = 'idle' } = {}) {
    const tx = Math.round(x);
    const ty = Math.round(y);
    if (Math.hypot(tx - this.x, ty - this.y) < 1) {
      this.move = null;
      onArrive?.();
      return this;
    }
    this.move = { x: tx, y: ty, speed: speed * this.S, onArrive, rest };
    if (!this.airborne) this.play('run');
    return this;
  }

  timeTo(x, y, speed = RUN_SPEED) {
    return Math.hypot(x - this.x, y - this.y) / (speed * this.S);
  }

  // Salto alto `height` pixel che dura `duration` secondi.
  jump(height, duration, { onLand = null } = {}) {
    this.jumpState = { t: 0, T: duration, H: height, onLand };
    return this;
  }

  // Punto del corpo (mano davanti 'handF', 'neck') nello spazio del campo: { x, y (a terra), z (altezza) }.
  // Senza `pose` vale il fotogramma attuale; con `pose` una posa chiave (vedi KEYS in art.js).
  point(which, pose = null, at = this) {
    const q = (pose ? POSE_POINTS[pose] : FRAME_POINTS[this.frame])[which];
    return { x: at.x + q.x * this.S * this.facing, y: at.y, z: (at.z ?? 0) - q.y * this.S };
  }

  update(dt) {
    if (this.move) {
      const m = this.move;
      const dx = m.x - this.x;
      const dy = m.y - this.y;
      const dist = Math.hypot(dx, dy);
      const step = m.speed * dt;
      if (Math.abs(dx) > 2) this.setFacing(Math.sign(dx));
      if (dist <= step) {
        this.x = m.x;
        this.y = m.y;
        this.move = null;
        if (!this.airborne && this.anim?.name === 'run') this.play(m.rest);
        m.onArrive?.();
      } else {
        this.x += (dx / dist) * step;
        this.y += (dy / dist) * step;
      }
    } else if (this.lookAt !== null && !this.airborne && Math.abs(this.lookAt - this.x) > 6 * this.S) {
      this.setFacing(Math.sign(this.lookAt - this.x));
    }
    if (this.jumpState) {
      const j = this.jumpState;
      j.t += dt;
      const u = Math.min(1, j.t / j.T);
      this.z = j.H * 4 * u * (1 - u);
      if (u >= 1) {
        this.z = 0;
        this.jumpState = null;
        j.onLand?.();
      }
    }
    if (this.anim) {
      const a = this.anim;
      const { frames, fps, loop } = a.def;
      a.t += dt;
      let i = Math.floor(a.t * fps);
      if (loop) i %= frames.length;
      else if (i >= frames.length) {
        i = frames.length - 1;
        if (a.onEnd) {
          const done = a.onEnd;
          a.onEnd = null;
          done();
        }
      }
      if (frames[i] !== this.frame) this.setFrame(frames[i]);
    }
    this.render();
  }

  render() {
    const x = Math.round(this.x);
    const y = Math.round(this.y - this.z);
    // più in basso sullo schermo = più vicino: si disegna sopra
    const depth = 10 + this.y;
    this.body.setPosition(x, y).setDepth(depth);
    this.arm.setPosition(x, y).setDepth(depth + 0.2);
    const neck = FRAME_POINTS[this.frame].neck;
    this.head.setPosition(Math.round(x + neck.x * this.S * this.facing), Math.round(y + neck.y * this.S)).setDepth(depth + 0.1);
    const k = Math.max(0.5, 1 - this.z / (80 * this.S));
    this.shadow.setPosition(Math.round(this.x), Math.round(this.y)).setScale(k, k);
  }

  setVisible(visible) {
    for (const o of this.parts) o.setVisible(visible);
    return this;
  }

  setAlpha(alpha) {
    for (const o of [this.body, this.head, this.arm]) o.setAlpha(alpha);
    return this;
  }

  destroy() {
    for (const o of this.parts) o.destroy();
  }
}
