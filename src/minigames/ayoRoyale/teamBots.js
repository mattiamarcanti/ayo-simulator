// Battaglia a Squadre: i personaggi del computer, compagni e avversari. Strada, mira, schivate e movimenti sono quelli di
// BotBrain; qui si decide cosa fare: ritirare il veicolo, difendere una torre attaccata, combattere, raccogliere cubi,
// oppure attaccare la prossima torre. Gioco di squadra:
// - tutti puntano la stessa torre (plan), quella messa peggio e meno difesa, e lo stesso avversario se è a portata;
// - sotto una torre si va solo in gruppo, o quando gli altri sono rimasti in pochi: chi arriva prima aspetta fuori;
// - chi è preso di mira dalla torre e ha poca vita fa un passo fuori, così la torre passa a un compagno.
// (Provata anche la ritirata quando si è in meno: si perdeva più spesso, perché lasciava campo libero.)
import { BotBrain } from './bots.js';

const SIGHT = 9;
const MAX_ON_PLAYER = 3;
const PLAN_TIME = 1.5; // ogni quanto la squadra riguarda quale torre attaccare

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

  // La struttura avversaria che la squadra sta attaccando: vicina a tutti, messa male e poco difesa.
  objective() {
    const { m, f } = this;
    const old = m.plans[f.team];
    if (old && old.s.alive && m.time - old.time < PLAN_TIME) return old.s;
    const mates = m.fighters.filter((e) => e.alive && e.team === f.team);
    let best = null;
    let low = Infinity;
    for (const s of m.structures) {
      if (s.team === f.team || !s.alive || !s.isOpen) continue;
      const far = mates.reduce((n, e) => n + dist(e, s), 0) / Math.max(1, mates.length);
      const guards = m.fighters.filter((e) => e.team !== f.team && m.canSee(f, e) && dist(e, s) < 8).length;
      const score = far * 0.6 + (s.hp / s.maxHp) * 9 + guards * 1.2 + s.line * 1.5 - (s.kind === 'core' ? 9 : 0) - (s === old?.s ? 4 : 0);
      if (score < low) [best, low] = [s, score];
    }
    m.plans[f.team] = best && { s: best, time: m.time };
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
      if (closer <= enemies && dist(f, s) < (s.kind === 'tower' ? 45 : 70)) return s;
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
      let score = d + this.appeal(e) + (this.under(e.x, e.z) ? 2.5 : 0);
      // tutti sullo stesso avversario, ma non tutti addosso ad Ayo
      const others = m.fighters.filter((o) => o.alive && o !== f && o.team === f.team && o.brain?.target === e).length;
      if (e.isPlayer && others >= MAX_ON_PLAYER) score += d > 3 ? 6 : 0;
      else score -= Math.min(3, others) * 0.9;
      if (score < low) [best, low] = [e, score];
    }
    return best;
  }

  // Torre avversaria che lo tiene sotto tiro qui.
  under(x, z, extra = 0) {
    return this.m.structures.find((s) => s.team !== this.f.team && s.alive && s.isOpen && s.shot && Math.hypot(s.x - x, s.z - z) < s.range + extra) ?? null;
  }

  // Alla larga dalle torri, se non si sta attaccando.
  avoid(x, z) {
    return !this.pushing && !this.under(this.f.x, this.f.z) && Boolean(this.under(x, z, 0.2));
  }

  reach(t) {
    const { m, f } = this;
    const { range, type } = f.kit.attack;
    const over = type === 'lob' || type === 'rain';
    const far = t.structure ? Math.min(range * 0.88, t.range - t.big - 0.6) : range * 0.88;
    return dist(t, f) - t.big <= far && (over || m.clearShot(f.x, f.z, t.x, t.z));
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
      if ((dist(f, pad) < 16 || f.hp < f.maxHp * 0.6 || !this.pushing) && m.freeVehicles().length && !(dFoe < 4)) {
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
    const count = (team) => m.fighters.filter((e) => e.alive && e.team === team).length;
    const edge = count(f.team) - count(1 - f.team); // quanti in più siamo in questo momento
    const weak = f.hp < f.maxHp * 0.25 && !f.boss && !(goal && goal.hp < goal.maxHp * 0.15);
    const bold = Boolean(f.boss) || m.assault || (goal && goal.hp < goal.maxHp * 0.25);
    if (!goal || weak) this.pushing = false;
    else if (this.pushing) this.pushing = bold || (friends >= 2 && friends + 1 >= foes);
    else this.pushing = bold || (friends >= 3 && friends >= foes) || (friends >= 2 && edge >= 1) || edge >= 3;

    const tower = this.under(f.x, f.z, 0.3);
    // la torre ce l'ha con lui e un altro colpo farebbe male: fuori un attimo, tocca a un compagno
    const swap = tower?.target === f && !f.boss && f.hp < f.maxHp * 0.4 && friends > 1 && tower.hp > tower.maxHp * 0.12;
    if (tower && (swap || (!this.pushing && (tower !== goal || weak || friends < 2)))) {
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
      const crate = this.crate?.alive ? this.crate : this.nearest(m.crates.filter((c) => c.alive && !this.under(c.x, c.z, 1) && (f.team ? c.z < m.size / 2 + 3 : c.z > m.size / 2 - 3)), 9);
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
