// Doppia Sopravvivenza: chi guida il computer. AllyBrain = il compagno che in quel momento non si controlla: aiuta a
// finire chi sta attaccando il giocatore e, ferito, si tiene al riparo dietro di lui. Non resta mai fermo (richiesta
// dell'autore): senza nemici raccoglie cubi, rompe casse, cammina al fianco del giocatore o gli gira attorno, e se si
// blocca `watch` lo sposta. Appena lo si lascia (`wake`) decide subito, senza il solito attimo per pensare. EnemyBrain = i nemici delle ondate
// e i boss: arrivano da lati diversi per circondare, e chi tira da lontano resta lontano. Strada, mira, schivate e
// movimenti sono quelli di BotBrain.
import { BotBrain } from './bots.js';

const LEASH = 6; // caselle: oltre, il compagno torna vicino a chi si controlla
const SIDE = 2.1; // senza nemici cammina al fianco del giocatore, a questa distanza
const STILL = 0.7; // secondi fermo senza attaccare prima che `watch` intervenga
const RING = 5; // da quanto lontano i nemici cominciano ad allargarsi per circondare

export class AllyBrain extends BotBrain {
  constructor(match, f) {
    super(match, f);
    this.still = { x: f.x, z: f.z, time: 0 }; // dove e quando si è mosso l'ultima volta
    this.beat = null; // dove sta andando a fare due passi
  }

  // Il giocatore è appena passato all'altro: da qui lo guida il computer, e sa già cosa fare.
  wake() {
    const { f } = this;
    this.goal = this.way = this.beat = this.crate = null;
    this.stuck = this.roamIn = 0;
    [this.lastX, this.lastZ] = [f.x, f.z];
    this.still = { x: f.x, z: f.z, time: this.m.time };
    this.think();
    this.remember();
    this.react = 0; // stava già combattendo: niente riflessi da aspettare
    this.thinkIn = 0.15;
    this.steer();
  }

  update(dt) {
    super.update(dt);
    this.watch();
  }

  // Fermo e senza attaccare: due passi da un'altra parte.
  watch() {
    const { m, f, still } = this;
    if (Math.hypot(f.x - still.x, f.z - still.z) > 0.6 || f.attackTime < 0.1 || f.stun > 0) {
      this.still = { x: f.x, z: f.z, time: m.time };
      return;
    }
    if (m.time - still.time < STILL) return;
    this.still = { x: f.x, z: f.z, time: m.time };
    this.crate = this.beat = null;
    this.stroll(f, 3);
    this.thinkIn = 0.5;
  }

  // Due passi attorno a un punto.
  stroll(at, r) {
    const { m, f } = this;
    const b = this.beat;
    if (b && m.time < b.until && Math.hypot(b.x - f.x, b.z - f.z) > 0.7 && Math.hypot(b.x - at.x, b.z - at.z) < r + 1) {
      this.goTo(b.x, b.z);
      return;
    }
    for (let i = 0; i < 10; i++) {
      const a = m.rng() * Math.PI * 2;
      const d = r * (0.5 + m.rng() * 0.5);
      const [x, z] = m.freeSpot(at.x + Math.cos(a) * d, at.z + Math.sin(a) * d);
      if (Math.hypot(x - f.x, z - f.z) < 1.2 || !m.inZone(x, z, 1) || !this.goTo(x, z)) continue;
      this.beat = { x, z, until: m.time + 2.5 };
      return;
    }
    this.beat = null;
  }

  // Prima chi sta puntando il giocatore, o chi il giocatore ha appena colpito.
  appeal(e) {
    const lead = this.m.player;
    return super.appeal(e) - (e.brain?.target === lead ? 1 : 0) - (e.lastHitBy === lead ? 1.5 : 0);
  }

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
    if (t && f.hp < f.maxHp * 0.4 && d < 6 && t.hp > this.bite(t)) {
      this.mode = 'flee';
      if (this.roamIn <= 0 || !this.goal) {
        this.roamIn = 0.6;
        // dietro al giocatore, dalla parte opposta al nemico, se è vicino; se no il punto più sicuro
        const a = Math.atan2(lead.z - t.z, lead.x - t.x);
        const back = [lead.x + Math.cos(a) * 2.4, lead.z + Math.sin(a) * 2.4];
        const ok = lead !== f && far < 5 && !m.blocked(...back) && m.inZone(...back, 1);
        this.goTo(...(ok ? back : this.fleePoint(t)));
      }
      return;
    }
    const cube = m.wantsCube(f) && this.nearest(m.cubes, t ? 5 : 9);
    if (cube) {
      this.mode = 'cube';
      this.goTo(cube.x, cube.z);
      return;
    }
    if (t) {
      this.mode = 'fight';
      this.approach(t, d);
      return;
    }
    if (!this.crate?.alive) this.crate = m.wantsCube(f) ? this.nearest(m.crates.filter((c) => c.alive), 6) : null;
    const { crate } = this;
    if (crate) {
      this.mode = 'crate';
      if (Math.hypot(crate.x - f.x, crate.z - f.z) < f.kit.attack.range * 0.7 && m.clearShot(f.x, f.z, crate.x, crate.z, crate)) this.stroll(crate, 2.6); // le gira attorno mentre la rompe
      else this.goTo(crate.x, crate.z, true);
      return;
    }
    this.mode = 'follow';
    const speed = Math.hypot(lead.vx, lead.vz);
    if (lead === f || speed < 0.5) {
      this.stroll(lead, 3);
      return;
    }
    // al suo fianco, un po' più avanti: dalla parte in cui si trova già
    const [ux, uz] = [lead.vx / speed, lead.vz / speed];
    const side = (f.x - lead.x) * -uz + (f.z - lead.z) * ux < 0 ? -SIDE : SIDE;
    this.beat = null;
    this.goTo(...this.freeNear(lead.x + ux * 2.2 - uz * side, lead.z + uz * 2.2 + ux * side));
  }

  // La Super del compagno la lancia solo il giocatore, passando a lui.
  wantsSuper() {
    return false;
  }
}

export class EnemyBrain extends BotBrain {
  constructor(match, f) {
    super(match, f);
    this.flank = (match.rng() - 0.5) * 2.2; // da che parte arriva, rispetto alla strada dritta
  }

  // Il più vicino dei due (con un po' di fedeltà a quello che stava già puntando); si dividono tra i due.
  chooseTarget() {
    const { m, f } = this;
    let best = null;
    let low = Infinity;
    for (const h of m.heroes) {
      if (!h.alive) continue;
      const others = m.enemies.filter((e) => e !== f && e.alive && e.brain.target === h).length;
      const score = Math.hypot(h.x - f.x, h.z - f.z) + others * 0.7 + (h.hp / h.maxHp) * 2 - (h === this.target ? 2 : 0);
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
    if (d > range * 0.88 || !m.inZone(f.x, f.z, 0.3) || !m.canSee(f, t) || (!over && !m.clearShot(f.x, f.z, t.x, t.z))) {
      // più è bravo, più si allarga per arrivare di lato
      const r = Math.min(range * 0.7, d * 0.6);
      const a = Math.atan2(f.z - t.z, f.x - t.x) + this.flank * this.skill;
      const [x, z] = [t.x + Math.cos(a) * r, t.z + Math.sin(a) * r];
      if (d > RING && !f.boss && !m.blocked(x, z) && m.inZone(x, z, 0.6)) this.goTo(x, z);
      else this.goTo(t.x, t.z);
    } else this.goal = null;
  }

  steer() {
    super.steer();
    // il boss sta fermo mentre dà la martellata: si può schivare
    if (this.f.boss && this.f.attackTime < this.f.boss.root) this.f.moveX = this.f.moveZ = 0;
  }
}
