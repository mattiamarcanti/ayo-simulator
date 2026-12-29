// Doppia Sopravvivenza: chi guida il computer. AllyBrain = il compagno che in quel momento non si controlla;
// EnemyBrain = i nemici delle ondate e i boss. Strada, mira e movimenti sono quelli di BotBrain.
import { BotBrain } from './bots.js';

const LEASH = 6; // caselle: oltre, il compagno torna vicino a chi si controlla
const CLOSE = 2.6; // senza nemici sta a questa distanza

export class AllyBrain extends BotBrain {
  think() {
    const { m, f } = this;
    const lead = m.player;
    const far = lead === f ? 0 : Math.hypot(lead.x - f.x, lead.z - f.z);
    this.setTarget(this.chooseTarget());
    const t = this.target;
    const d = t ? Math.hypot(t.x - f.x, t.z - f.z) : Infinity;
    if (!m.inZone(f.x, f.z, 1)) {
      this.mode = 'zone';
      this.goTo(...this.safePoint());
      return;
    }
    if (far > LEASH) {
      this.mode = 'follow';
      this.goTo(lead.x, lead.z);
      return;
    }
    if (t && f.hp < f.maxHp * 0.35 && d < 5) {
      this.mode = 'flee';
      if (this.roamIn <= 0 || !this.goal) {
        this.roamIn = 0.6;
        this.goTo(...this.fleePoint(t));
      }
      return;
    }
    const cube = this.nearest(m.cubes, 5);
    if (cube) {
      this.mode = 'cube';
      this.goTo(cube.x, cube.z);
      return;
    }
    if (t) {
      this.mode = 'fight';
      const { range, type } = f.kit.attack;
      const over = type === 'lob' || type === 'rain';
      if (d > range * 0.9 || (!over && !m.clearShot(f.x, f.z, t.x, t.z))) this.goTo(t.x, t.z);
      else this.goal = null;
      return;
    }
    this.mode = 'follow';
    if (far > CLOSE) this.goTo(lead.x, lead.z);
    else this.goal = null;
  }

  // La Super del compagno la lancia solo il giocatore, passando a lui.
  wantsSuper() {
    return false;
  }
}

export class EnemyBrain extends BotBrain {
  // Il più vicino dei due (con un po' di fedeltà a quello che stava già puntando); si dividono tra i due.
  chooseTarget() {
    const { m, f } = this;
    let best = null;
    let low = Infinity;
    for (const h of m.heroes) {
      if (!h.alive) continue;
      const others = m.enemies.filter((e) => e !== f && e.alive && e.brain.target === h).length;
      const score = Math.hypot(h.x - f.x, h.z - f.z) + others * 0.7 - (h === this.target ? 2 : 0);
      if (score < low) [best, low] = [h, score];
    }
    return best;
  }

  think() {
    const { m, f } = this;
    this.setTarget(this.chooseTarget());
    const t = this.target;
    if (!t) {
      this.goal = null;
      return;
    }
    this.mode = 'fight';
    const { range, type } = f.kit.attack;
    const over = type === 'lob' || type === 'rain';
    const d = Math.hypot(t.x - f.x, t.z - f.z);
    // dalla nube prima si entra nell'arena, poi si combatte
    if (d > range * 0.85 || !m.inZone(f.x, f.z, 0.3) || !m.canSee(f, t) || (!over && !m.clearShot(f.x, f.z, t.x, t.z))) this.goTo(t.x, t.z);
    else this.goal = null;
  }

  steer() {
    super.steer();
    // il boss sta fermo mentre dà la martellata: si può schivare
    if (this.f.boss && this.f.attackTime < this.f.boss.root) this.f.moveX = this.f.moveZ = 0;
  }
}
