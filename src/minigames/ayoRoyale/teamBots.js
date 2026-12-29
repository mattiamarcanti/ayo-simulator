// Battaglia a Squadre: i personaggi del computer, compagni e avversari. Strada, mira, schivate e movimenti sono quelli di
// BotBrain; qui si decide cosa fare. Ogni squadra ha dei ruoli (f.lane, idea dell'autore): due giocano a sinistra (-1), due
// a destra (1) e uno è il jolly (0), che va dove serve; nella squadra azzurra il jolly è Ayo, cioè chi gioca.
// - Coach guarda le due corsie di una squadra: qual è la prossima torre da attaccare, quale va difesa, quanti sono di qua e
//   di là, e dove serve il jolly. Lo usa anche la freccia di teamHud.js, per dire a chi gioca dove andare.
// - Ognuno resta nella sua corsia (leash) e combatte lì. Cambia solo se la sua corsia è finita o se attaccano il castello.
// - Sotto una torre si va quando in quella corsia si è in più degli altri; in meno, si torna alla propria torre.
// - Chi è preso di mira dalla torre e ha poca vita fa un passo fuori, così la torre passa a un compagno.
import { BotBrain } from './bots.js';

const SIGHT = 9;
const MAX_ON_PLAYER = 2;
const PLAN_TIME = 0.4; // ogni quanto la squadra riguarda le corsie
const STAY = 5; // secondi prima che il jolly possa cambiare corsia (se non c'è da difendere)
const FRONT = 11; // raggio attorno a una torre in cui si contano i presenti
const LEASH = 5; // caselle oltre la metà del campo a cui chi è in corsia non insegue nessuno

const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

// La testa di una squadra: lo stato delle due corsie e dove serve il jolly.
export class Coach {
  constructor(match, team) {
    this.m = match;
    this.team = team;
    this.time = -9;
    this.lanes = [-1, 1].map((side) => ({ side, goal: null, home: null, friends: 0, foes: 0, threat: 0, done: false }));
    this.help = this.lanes[0]; // la corsia in cui serve il jolly
    this.since = -9;
  }

  lane(side) {
    return this.lanes[side < 0 ? 0 : 1];
  }

  update() {
    const { m, team } = this;
    if (m.time - this.time < PLAN_TIME) return this;
    this.time = m.time;
    const mid = m.size / 2;
    const near = (s, t) => (s ? m.fighters.filter((e) => e.alive && e.team === t && dist(e, s) < FRONT).length : 0);
    for (const l of this.lanes) {
      const towers = (t) => m.structures.filter((s) => s.kind === 'tower' && s.team === t && s.alive && Math.sign(s.x - mid) === l.side).sort((a, b) => a.line - b.line);
      l.goal = towers(1 - team).find((s) => s.isOpen) ?? null;
      l.home = towers(team)[0] ?? null;
      l.done = !towers(1 - team).length;
      l.friends = near(l.goal, team);
      l.foes = near(l.goal, 1 - team);
      const hit = l.home && m.time - l.home.lastHit < 3;
      l.threat = l.home?.isOpen ? Math.max(0, near(l.home, 1 - team) - near(l.home, team)) + (hit ? 1.5 : 0) : 0;
    }
    // Il jolly va prima dove una torre è in pericolo, poi dove la torre avversaria è più vicina a cadere.
    const need = (l) => l.threat * 3 + (l.goal ? 3 + (1 - l.goal.hp / l.goal.maxHp) * 4 + Math.min(2, l.friends) - l.foes * 0.5 - l.goal.line * 0.7 : 0) + (l === this.help ? 1.5 : 0);
    const [a, b] = this.lanes;
    const best = need(a) >= need(b) ? a : b;
    if (best !== this.help && (best.threat || m.time - this.since > STAY)) {
      this.help = best;
      this.since = m.time;
    }
    return this;
  }

  // Castello avversario aperto: non ci sono più corsie, si va tutti lì. Il cannone più vicino, o il Palazzo.
  castle(f) {
    const open = this.m.structures.filter((s) => s.team !== this.team && s.alive && s.isOpen && s.kind !== 'tower');
    if (!open.length) return null;
    const core = open.find((s) => s.kind === 'core');
    if (core.hp < core.maxHp * 0.6 || open.length === 1) return core;
    return open.filter((s) => s !== core).sort((x, y) => x.hp - y.hp || dist(x, f) - dist(y, f))[0];
  }

  // Dove serve il jolly: { s, defend } (la freccia di chi gioca).
  call(f) {
    this.update();
    const l = this.help;
    if (l.threat > 0) return { s: l.home, defend: true };
    return { s: this.castle(f) ?? l.goal ?? this.lanes.find((o) => o.goal)?.goal ?? null, defend: false };
  }
}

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

  get coach() {
    return this.m.coaches[this.f.team].update();
  }

  // La corsia di cui si occupa adesso: la sua, o l'altra se la sua è finita; il jolly quella dove serve.
  get post() {
    const { coach, f } = this;
    if (!f.lane) return coach.help;
    const mine = coach.lane(f.lane);
    if (!mine.done || mine.threat) return mine;
    return coach.lane(-f.lane);
  }

  // Il castello è attaccato: tornano i più vicini, uno in più degli avversari (tutti, se il Palazzo sta per cadere).
  toDefend() {
    const { m, f } = this;
    if (!m.teams[f.team].raid) return null;
    const core = m.core(f.team);
    const enemies = m.fighters.filter((e) => e.alive && e.team !== f.team && dist(e, core) < 13).length;
    const closer = m.fighters.filter((o) => o !== f && o.alive && o.team === f.team && dist(o, core) < dist(f, core)).length;
    return closer <= enemies || core.hp < core.maxHp * 0.5 ? core : null;
  }

  chooseTarget() {
    const { m, f } = this;
    let best = null;
    let low = Infinity;
    for (const e of m.fighters) {
      if (!m.foe(f, e) || !m.canSee(f, e) || e.shield > 0) continue;
      const d = dist(e, f);
      if (d > SIGHT || (d > 4 && f.lane && this.strays(e))) continue;
      let score = d + this.appeal(e) + (this.under(e.x, e.z) ? 2.5 : 0);
      // tutti sullo stesso avversario, ma non tutti addosso ad Ayo
      const others = m.fighters.filter((o) => o.alive && o !== f && o.team === f.team && o.brain?.target === e).length;
      if (e.isPlayer && others >= MAX_ON_PLAYER) score += d > 3 ? 6 : 0;
      else score -= Math.min(3, others) * 0.9;
      if (score < low) [best, low] = [e, score];
    }
    return best;
  }

  // Inseguirlo porterebbe fuori dalla sua corsia?
  strays(e) {
    const { m, f, post } = this;
    if (m.teams[f.team].raid || post.goal === null) return false;
    return (e.x - m.size / 2) * post.side < -LEASH;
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
    const { post } = this;
    const goal = this.coach.castle(f) ?? post.goal;
    const near = (list, r) => list.filter((e) => e.alive && dist(e, goal) < r).length;
    const friends = goal ? near(m.fighters.filter((e) => e.team === f.team), 10) : 0;
    const foes = goal ? near(m.fighters.filter((e) => e.team !== f.team), 9) : 0;
    // sotto la torre quando si è in più, o su un veicolo, o se è quasi caduta; ci si ferma se si resta in meno
    const weak = f.hp < f.maxHp * 0.25 && !f.boss && !(goal && goal.hp < goal.maxHp * 0.15);
    const bold = Boolean(f.boss) || m.assault || (goal && goal.hp < goal.maxHp * 0.2);
    if (!goal || weak) this.pushing = false;
    else if (this.pushing) this.pushing = bold || (friends >= 2 && friends + 1 >= foes) || !foes;
    else this.pushing = bold || (friends >= 2 && friends > foes);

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
    // in meno degli altri, o con la torre della corsia attaccata: si gioca vicino alla propria torre
    const here = (team) => m.fighters.filter((e) => e.alive && e.team === team && dist(e, f) < 9 && m.canSee(f, e)).length;
    const { home } = post;
    if (home && !f.boss && !this.pushing && !m.assault && dist(f, home) > 5 && (post.threat > 0 || here(1 - f.team) > here(f.team))) {
      this.setTarget(foe);
      this.mode = 'hold';
      this.goTo(home.x, home.z, true);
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
      const crate = this.crate?.alive ? this.crate : this.nearest(m.crates.filter((c) => c.alive && (c.x - m.size / 2) * post.side > -3 && !this.under(c.x, c.z, 1) && (f.team ? c.z < m.size / 2 + 3 : c.z > m.size / 2 - 3)), 9);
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
