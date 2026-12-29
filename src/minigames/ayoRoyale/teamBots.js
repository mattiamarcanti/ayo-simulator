// Battaglia a Squadre: i personaggi del computer, compagni e avversari. Strada, mira e movimenti sono quelli di BotBrain;
// qui si decide cosa fare: ritirare il veicolo, difendere una torre attaccata, combattere, raccogliere cubi, oppure
// attaccare la prossima torre. Sotto una torre si va solo in gruppo: chi arriva prima aspetta fuori dal suo raggio.
import { BotBrain } from './bots.js';

const SIGHT = 9;
const MAX_ON_PLAYER = 2;

const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

export class TeamBrain extends BotBrain {
  constructor(match, f) {
    super(match, f);
    this.reset();
  }

  reset() {
    this.target = this.goal = this.way = this.crate = null;
    this.pushing = false;
    this.side = (this.m.rng() - 0.5) * 3; // ognuno aspetta in un punto un po' diverso
  }

  // La struttura avversaria da attaccare: la più vicina tra quelle aperte, meglio se dalla parte che gli spetta.
  objective() {
    const { m, f } = this;
    let best = null;
    let low = Infinity;
    for (const s of m.structures) {
      if (s.team === f.team || !s.alive || !s.isOpen) continue;
      const score = dist(s, f) + (s.kind === 'tower' && s.side !== f.lane ? 9 : 0) + s.line * 2 + (s.hp / s.maxHp) * 4 - (s.kind === 'core' ? 5 : 0);
      if (score < low) [best, low] = [s, score];
    }
    return best;
  }

  // Una struttura della sua squadra sotto attacco, se è tra i più vicini.
  toDefend() {
    const { m, f } = this;
    for (const s of m.structures) {
      if (s.team !== f.team || !s.alive || m.time - s.lastHit > 4) continue;
      const enemies = m.fighters.filter((e) => e.alive && e.team !== f.team && dist(e, s) < 9).length;
      if (!enemies) continue;
      const closer = m.fighters.filter((o) => o !== f && o.alive && o.team === f.team && dist(o, s) < dist(f, s)).length;
      if (closer <= enemies && dist(f, s) < (s.kind === 'tower' ? 18 : 40)) return s;
    }
    return null;
  }

  chooseTarget() {
    const { m, f } = this;
    let best = null;
    let low = Infinity;
    for (const e of m.fighters) {
      if (!m.foe(f, e) || !m.canSee(f, e) || e.shield > 0) continue;
      const d = dist(e, f);
      if (d > SIGHT) continue;
      let score = d + (e.hp / e.maxHp) * 4 - (e === this.target ? 1.5 : 0);
      if (e.isPlayer && d > 3) {
        const others = m.fighters.filter((o) => o.alive && o !== f && o.brain?.target === e).length;
        if (others >= MAX_ON_PLAYER) score += 6;
      }
      if (score < low) [best, low] = [e, score];
    }
    return best;
  }

  // Torre avversaria che lo tiene sotto tiro qui.
  under(x, z, extra = 0) {
    return this.m.structures.find((s) => s.team !== this.f.team && s.alive && s.shot && Math.hypot(s.x - x, s.z - z) < s.shot.range + extra) ?? null;
  }

  reach(t) {
    const { m, f } = this;
    const { range, type } = f.kit.attack;
    const over = type === 'lob' || type === 'rain';
    return dist(t, f) - t.big <= range * 0.85 && (over || m.clearShot(f.x, f.z, t.x, t.z));
  }

  engage(t) {
    this.setTarget(t);
    this.mode = 'fight';
    if (this.reach(t)) this.goal = null;
    else this.goTo(t.x, t.z, Boolean(t.structure));
  }

  think() {
    const { m, f } = this;
    const foe = this.chooseTarget();
    const dFoe = foe ? dist(foe, f) : Infinity;

    if (f.ticket) {
      const pad = m.map.garages[f.team];
      if ((dist(f, pad) < 12 || f.hp < f.maxHp * 0.5) && m.freeVehicles().length && !(dFoe < 4)) {
        this.setTarget(foe);
        this.mode = 'garage';
        this.goTo(pad.x, pad.z);
        return;
      }
    }

    const own = this.toDefend();
    const goal = this.objective();
    const near = (list, r) => list.filter((e) => e.alive && dist(e, goal) < r).length;
    const friends = goal ? near(m.fighters.filter((e) => e.team === f.team), 9) : 0;
    const foes = goal ? near(m.fighters.filter((e) => e.team !== f.team), 8) : 0;
    // si va all'attacco in gruppo, o su un veicolo, o se la torre è quasi caduta; ci si ferma se si resta in pochi
    const weak = f.hp < f.maxHp * 0.22 && !(goal && goal.hp < goal.maxHp * 0.15);
    const bold = Boolean(f.boss) || m.assault || (goal && goal.hp < goal.maxHp * 0.25);
    if (!goal || weak) this.pushing = false;
    else if (this.pushing) this.pushing = bold || (friends >= 2 && friends + 1 >= foes);
    else this.pushing = bold || (friends >= 3 && friends >= foes);

    const tower = this.under(f.x, f.z, 0.3);
    if (tower && !this.pushing && (tower !== goal || weak || friends < 2)) {
      // sotto tiro senza un motivo: via da lì, sparando a chi c'è
      this.setTarget(foe);
      this.mode = 'back';
      const a = Math.atan2(f.z - tower.z, f.x - tower.x);
      const [x, z] = m.freeSpot(tower.x + Math.cos(a) * (tower.shot.range + 1.5), tower.z + Math.sin(a) * (tower.shot.range + 1.5), f);
      this.goTo(x, z);
      return;
    }

    if (own && (!foe || dist(own, f) > 9)) {
      this.setTarget(foe);
      this.mode = 'defend';
      this.goTo(own.x, own.z, true);
      return;
    }
    // un nemico vicino viene prima della torre
    if (foe && (dFoe < 4.5 || !this.pushing || foe.hp < foe.maxHp * 0.3)) {
      const danger = this.under(foe.x, foe.z);
      if (!danger || this.pushing || this.reach(foe)) {
        this.engage(foe);
        return;
      }
    }
    const cube = this.nearest(m.cubes, 6);
    if (cube && f.cubes < 8 && !this.under(cube.x, cube.z)) {
      this.setTarget(foe);
      this.mode = 'cube';
      this.goTo(cube.x, cube.z);
      return;
    }
    if (this.pushing) {
      this.engage(goal);
      return;
    }
    if (f.cubes < 5) {
      const crate = this.crate?.alive ? this.crate : this.nearest(m.crates.filter((c) => c.alive && !this.under(c.x, c.z, 1) && (f.team ? c.z < 27 : c.z > 21)), 9);
      if (crate) {
        this.setTarget(foe);
        this.mode = 'crate';
        this.crate = crate;
        if (dist(crate, f) < f.kit.attack.range * 0.7 && m.clearShot(f.x, f.z, crate.x, crate.z, crate)) this.goal = null;
        else this.goTo(crate.x, crate.z, true);
        return;
      }
    }
    // aspetta gli altri appena fuori dal raggio
    this.setTarget(foe);
    this.mode = 'gather';
    if (!goal) {
      this.goal = null;
      return;
    }
    const back = f.team ? -1 : 1;
    const r = (goal.shot?.range ?? 5) + 1.6;
    const [x, z] = m.freeSpot(goal.x + this.side, goal.z + back * r, f);
    if (Math.hypot(x - f.x, z - f.z) > 1) this.goTo(x, z);
    else this.goal = null;
  }

  steer() {
    super.steer();
    if (this.f.boss && this.f.attackTime < this.f.boss.root) this.f.moveX = this.f.moveZ = 0;
  }
}
