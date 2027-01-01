// Ayo Motorball: lo schermo in orizzontale (Stage di Ayo Battle) coi comandi della macchina. Joystick a sinistra: la macchina
// va dove punta il pollice. A destra SALTO (il più grande), TURBO (si tiene premuto) e il pulsantino della telecamera.
// Facendo scivolare il pollice da TURBO a SALTO il turbo resta acceso: così si vola con un dito solo.
// Da tastiera (per provare): WASD o frecce, Spazio salto, Maiusc turbo, C telecamera.
import { STICK_R, Stage } from '../ayoRoyale/stage.js';

export const JUMP_R = 40;
export const TURBO_R = 36;
export const CAMERA_R = 20;

export class MotorStage extends Stage {
  layout() {
    super.layout();
    const small = this.H < 340 ? 0.9 : 1;
    const right = this.W - Math.max(this.safe.right, 14);
    const bottom = this.H - Math.max(this.safe.bottom, 12);
    this.jumpHome = { x: right - 52 * small, y: bottom - 92 * small };
    this.turboHome = { x: right - 138 * small, y: bottom - 46 * small };
    this.cameraHome = { x: right - 30, y: bottom - 176 * small };
  }

  // I pulsanti tenuti premuti adesso: { jump, turbo }.
  get held() {
    const on = { jump: this.keys.has('Space'), turbo: this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') };
    for (const t of this.thumbs?.values() ?? []) {
      on.jump ||= t.jump;
      on.turbo ||= t.turbo;
    }
    return on;
  }

  release() {
    super.release();
    this.thumbs?.clear();
  }

  // Su quale pulsante è il punto p? (con un po' di margine attorno)
  button(p, room = 14) {
    const d = (h, r) => Math.hypot(p.x - h.x, p.y - h.y) - r;
    const jump = d(this.jumpHome, JUMP_R);
    const turbo = d(this.turboHome, TURBO_R);
    if (Math.min(jump, turbo) > room) return null;
    return jump < turbo ? 'jump' : 'turbo';
  }

  down(e) {
    if (!this.enabled) return;
    e.preventDefault();
    const p = this.local(e);
    if (Math.hypot(p.x - this.cameraHome.x, p.y - this.cameraHome.y) < CAMERA_R + 7) {
      this.on.camera?.();
      return;
    }
    try {
      this.hudCanvas.setPointerCapture(e.pointerId);
    } catch {
      // puntatore già sparito
    }
    if (p.x < this.W * 0.5) {
      if (this.move) return;
      const x0 = Math.max(this.safe.left + STICK_R * 0.8, p.x);
      const y0 = Math.min(this.H - this.safe.bottom - STICK_R * 0.8, Math.max(STICK_R, p.y));
      this.move = { id: e.pointerId, x0, y0, x: p.x, y: p.y };
      return;
    }
    const b = this.button(p, 30);
    if (!b) return;
    this.thumbs ??= new Map();
    this.thumbs.set(e.pointerId, { at: b, jump: b === 'jump', turbo: b === 'turbo' });
  }

  moved(e) {
    if (this.move?.id === e.pointerId) {
      super.moved({ pointerType: 'touch', pointerId: e.pointerId, clientX: e.clientX, clientY: e.clientY });
      return;
    }
    const t = this.thumbs?.get(e.pointerId);
    if (!t) return;
    const b = this.button(this.local(e), 8);
    if (!b || b === t.at) return;
    // scivolando sull'altro pulsante: il turbo resta acceso, il salto si preme
    if (b === 'jump') t.jump = true;
    else {
      t.jump = false;
      t.turbo = true;
    }
    t.at = b;
  }

  up(e) {
    if (this.move?.id === e.pointerId) this.move = null;
    this.thumbs?.delete(e.pointerId);
  }

  cancel(e) {
    this.up(e);
  }
}
