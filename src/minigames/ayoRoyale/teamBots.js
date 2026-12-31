// Battaglia a Squadre: i personaggi del computer, compagni e avversari. Strada, mira, schivate e movimenti sono quelli di
// BotBrain; qui si decide cosa fare. Ogni squadra ha dei ruoli (f.lane, idea dell'autore): due giocano a nord-ovest (-1, la
// corsia a sinistra), due a sud-est (1, a destra) e uno è il jolly (0), che va dove serve; nella squadra azzurra il jolly è
// Ayo, cioè chi gioca.
// - Coach guarda le due corsie di una squadra: qual è la prossima torre da attaccare, quale va difesa, quanti sono di qua e
//   di là, e dove serve il jolly. Lo usa anche la freccia di teamHud.js, per dire a chi gioca dove andare.
// - Ognuno resta nella sua corsia (leash) e combatte lì. Cambia solo se la sua corsia è finita o se attaccano il castello.
// - Sotto una torre si va quando in quella corsia si è in più degli altri; in meno, si torna alla propria torre.
// - Le torri fanno sempre più male a chi resta nel loro cerchio: chi ci sta da un po' e non ha più tanta vita esce finché la
//   torre si raffredda (`cooling`), poi rientra.
// - Fase finale (`finale` di teams.js, richiesta dell'autore): la coppia dalla parte del castello avversario attacca
//   (-1 per gli azzurri, 1 per i rossi: per tutti il loro nord-ovest, TeamsSetupScene.js), l'altra difende (`guard`), il
//   jolly aiuta chi ne ha bisogno.
// - I ruoli tengono conto di chi è eliminato (`recall`, richiesta dell'autore): se chi doveva difendere non c'è e gli avversari
//   si avvicinano, qualcun altro lascia il suo posto e torna a difendere (`cover`).
// - Nessuno resta mai fermo (richiesta dell'autore): chi non ha di meglio da fare aiuta l'altra corsia, raccoglie cubi e
//   casse o gira attorno al suo posto (`useful`, `patrol`). E se per qualunque motivo non si muove e non attacca, `watch`
//   se ne accorge, lascia perdere quello che stava facendo (`skip`) e lo fa spostare.
import { BotBrain } from './bots.js';

const SIGHT = 9;
const MAX_ON_PLAYER = 2;
const PLAN_TIME = 0.4; // ogni quanto la squadra riguarda le corsie
const STAY = 5; // secondi prima che il jolly possa cambiare corsia (se non c'è da difendere)
const FRONT = 11; // raggio attorno a una torre in cui si contano i presenti
const COMING = 15; // da quanto lontano da una struttura gli avversari contano come in arrivo
const BACK = 3; // chi rientra entro questi secondi conta come presente
const STILL = 1; // secondi fermo senza attaccare prima che `watch` intervenga
const LOW = 0.35; // con meno vita di così torna alla base a recuperarla
const SKIP = 6; // per quanto lascia perdere una cosa che non riesce a raggiungere
const HOT = 3; // da quanti secondi è sotto la torre prima di pensare a uscire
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
    this.front = null; // fase finale: la corsia in cui si attacca
    this.guard = null; // e la struttura da difendere
    this.cover = new Map(); // chi ha lasciato il suo ruolo per difendere -> la struttura
    this.danger = null; // struttura con più avversari in arrivo che difensori: lì serve il jolly
  }

  // Fase finale: chi attacca e chi difende. Se la partita va per le lunghe (`allOut`) attaccano tutti.
  attacks(f) {
    return this.m.allOut || f.lane === (this.team ? 1 : -1);
  }

  lane(side) {
    return this.lanes[side < 0 ? 0 : 1];
  }

  update() {
    const { m, team } = this;
    if (m.time - this.time < PLAN_TIME && (this.guard || !m.finale)) return this;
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
    if (m.finale) this.plan(near);
    this.recall();
    return this;
  }

  // Chi doveva difendere è eliminato, o non basta: chi torna a difendere al posto suo?
  recall() {
    const { m, team } = this;
    const was = this.cover;
    this.cover = new Map();
    this.danger = null;
    if (m.allOut) return;
    const alive = (t) => m.fighters.filter((f) => f.team === t && f.alive);
    const foesOf = (s) => alive(1 - team).filter((e) => dist(e, s) < COMING);
    // le strutture da tenere d'occhio, chi le difende di solito e chi può venire ad aiutare
    const posts = m.finale
      ? [{ s: this.guard, keeper: (f) => f.lane && !this.attacks(f) }]
      : this.lanes.filter((l) => l.home?.isOpen).map((l) => ({ s: l.home, keeper: (f) => f.lane === l.side, other: this.lane(-l.side).home }));
    for (const { s, keeper, other } of posts) {
      const foes = foesOf(s).length;
      if (!foes) continue;
      // chi gioca conta solo se è già lì: non si sa cosa farà
      const here = m.fighters.filter((f) => f.team === team && (keeper(f) ? f.alive || f.waiting < BACK : f.alive && !f.brain && dist(f, s) < COMING)).length;
      if (foes > here) this.danger ??= s;
      const mates = alive(team).filter((f) => f.brain && !keeper(f) && !this.cover.has(f));
      // chi era già tornato resta finché i difensori non bastano
      for (const f of mates) if (was.get(f) && (m.finale || was.get(f) === s) && foes > here) this.cover.set(f, s);
      const already = [...this.cover.values()].filter((o) => o === s).length;
      const need = (here ? foes - here - 1 : Math.min(2, foes)) - already;
      if (need <= 0 || (other && foesOf(other).length)) continue;
      const goal = (f) => this.castle(f) ?? this.front?.goal ?? this.lane(f.lane || 1).goal;
      const free = mates.filter((f) => {
        if (this.cover.has(f)) return false;
        const g = goal(f);
        if (!g) return true;
        if (dist(f, g) < 9 && g.hp < g.maxHp * 0.15) return false; // sta per buttarla giù: la finisce
        return !here || dist(f, s) < dist(f, g); // se un difensore c'è, viene solo chi è più vicino a casa
      });
      free.sort((a, b) => Math.abs(a.lane) - Math.abs(b.lane) || dist(a, s) - dist(b, s)); // prima il jolly, poi il più vicino
      for (const f of free.slice(0, m.finale ? need : 1)) this.cover.set(f, s);
    }
  }

  // Fase finale: si attacca tutti la stessa torre, finché cade; si difende la struttura con più avversari attorno.
  plan(near) {
    const { m, team } = this;
    if (!this.front?.goal) this.front = this.lanes.filter((l) => l.goal).sort((a, b) => a.goal.hp - b.goal.hp)[0] ?? null;
    const own = m.structures.filter((s) => s.team === team && s.alive && s.isOpen);
    const score = (s) => near(s, 1 - team) * 3 + (m.time - s.lastHit < 3 ? 4 : 0) + (1 - s.hp / s.maxHp) + (s === this.guard ? 1 : 0) + (s.kind === 'core' ? 0.5 : 0);
    this.guard = own.sort((a, b) => score(b) - score(a))[0] ?? m.core(team);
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
    if (this.danger) return { s: this.danger, defend: true };
    const l = this.help;
    if (l.threat > 0) return { s: l.home, defend: true };
    return { s: this.castle(f) ?? this.front?.goal ?? l.goal ?? this.lanes.find((o) => o.goal)?.goal ?? null, defend: false };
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
    this.cooling = null; // torre da cui sta alla larga finché si raffredda
    this.side = (this.m.rng() - 0.5) * 3; // ognuno aspetta in un punto un po' diverso
    this.beat = null; // dove sta andando mentre gira attorno al suo posto: { x, z, until }
    this.skip = new Map(); // cose da lasciar perdere -> fino a quando
    this.loose = 0; // si sta spostando dopo essere rimasto fermo, fino a quel momento
    this.still = { x: 0, z: 0, time: this.m.time }; // l'ultima volta che si è mosso o ha attaccato
  }

  get coach() {
    return this.m.coaches[this.f.team].update();
  }

  // La corsia di cui si occupa adesso: la sua, o l'altra se la sua è finita; il jolly quella dove serve.
  get post() {
    const { coach, f } = this;
    if (coach.front && (f.lane || !coach.help.threat)) return coach.front;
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
    if (m.finale && this.coach.attacks(f)) return core.hp < core.maxHp * 0.25 ? core : null; // ci pensano gli altri
    const enemies = m.fighters.filter((e) => e.alive && e.team !== f.team && dist(e, core) < 13).length;
    const closer = m.fighters.filter((o) => o !== f && o.alive && o.team === f.team && dist(o, core) < dist(f, core)).length;
    return closer <= enemies || core.hp < core.maxHp * 0.5 ? core : null;
  }

  chooseTarget() {
    const { m, f } = this;
    let best = null;
    let low = Infinity;
    for (const e of m.fighters) {
      if (!m.foe(f, e) || !m.canSee(f, e) || e.shield > 0 || this.skipped(e)) continue;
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
    if (m.finale || m.teams[f.team].raid || post.goal === null || this.coach.cover.has(f)) return false;
    return (e.x - m.size / 2) * post.side < -LEASH;
  }

  // Torre avversaria che lo tiene sotto tiro qui.
  under(x, z, extra = 0) {
    return this.m.structures.find((s) => s.team !== this.f.team && s.alive && s.isOpen && s.armed && Math.hypot(s.x - x, s.z - z) < s.range + extra) ?? null;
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

  // false: non ci si arriva.
  engage(t) {
    if (this.reach(t)) this.goal = null;
    else if (!this.go(t, Boolean(t.structure))) return false;
    this.setTarget(t);
    this.mode = 'fight';
    return true;
  }

  // Verso una cosa (cubo, cassa, avversario, struttura). Se è irraggiungibile, es. dietro una barriera, la si lascia perdere.
  go(o, near = false) {
    if (this.goTo(o.x, o.z, near)) return true;
    this.skip.set(o, this.m.time + SKIP);
    this.goal = null;
    return false;
  }

  skipped(o) {
    return (this.skip.get(o) ?? 0) > this.m.time;
  }

  // La cosa più vicina di una lista, tra quelle che si possono raggiungere, e ci va. false: nessuna.
  fetch(list, max, near = false) {
    const o = this.nearest(list.filter((e) => !this.skipped(e)), max);
    return o && this.go(o, near) ? o : null;
  }

  // Gira attorno a un punto, senza fermarsi. Se lì è tutto sotto tiro o irraggiungibile, va un po' verso casa.
  patrol(at, r = 3.5) {
    const { m, f } = this;
    const b = this.beat;
    if (b && m.time < b.until && dist(b, f) > 0.9 && dist(b, at) < r + 2 && this.goTo(b.x, b.z)) return;
    this.beat = null;
    for (let i = 0; i < 14; i++) {
      const home = i >= 6;
      const c = home ? { x: f.x, z: f.z + (f.team ? -4 : 4) } : at;
      const a = m.rng() * Math.PI * 2;
      const d = r * (0.35 + m.rng() * 0.65);
      const [x, z] = m.freeSpot(c.x + Math.cos(a) * d, c.z + Math.sin(a) * d, f);
      if (Math.hypot(x - f.x, z - f.z) < 1.2 || (!home && this.under(x, z, 0.4)) || !this.goTo(x, z)) continue;
      this.beat = { x, z, until: m.time + 4 };
      return;
    }
    this.goal = null;
  }

  // È fermo e non sta attaccando? Quello che stava facendo non funziona: lo lascia perdere e si sposta.
  watch() {
    const { m, f, still } = this;
    if (f.recall || this.mode === 'heal' || dist(f, still) > 0.8 || f.attackTime < 0.1 || f.stun > 0 || !f.alive) {
      this.still = { x: f.x, z: f.z, time: m.time };
      return;
    }
    // chi combatte può essere solo a corto di colpi
    if (m.time - still.time < (this.mode === 'fight' && !this.goal ? STILL * 2 : STILL)) return;
    for (const o of [this.crate, this.target, this.cube]) if (o) this.skip.set(o, m.time + SKIP);
    this.crate = this.cube = this.beat = null;
    this.setTarget(null);
    this.loose = m.time + 1;
    this.still = { x: f.x, z: f.z, time: m.time };
    this.thinkIn = 0;
  }

  update(dt) {
    super.update(dt);
    this.watch();
  }

  think() {
    const { m, f } = this;
    const foe = this.chooseTarget();
    const dFoe = foe ? dist(foe, f) : Infinity;

    // il veicolo si chiama quando serve: c'è qualcuno da combattere o una torre da attaccare
    if (f.ticket && (foe || this.pushing)) m.callVehicle(f);

    if (m.time < this.loose) {
      this.setTarget(foe);
      this.mode = 'loose';
      this.patrol(f, 4);
      return;
    }

    if (this.rest(foe, dFoe)) return;

    const own = this.toDefend();
    const cover = this.coach.cover.get(f); // torna a difendere al posto di chi è eliminato
    const { post } = this;
    const goal = this.coach.castle(f) ?? post.goal;
    const near = (list, r) => list.filter((e) => e.alive && dist(e, goal) < r).length;
    const friends = goal ? near(m.fighters.filter((e) => e.team === f.team), 10) : 0;
    const foes = goal ? near(m.fighters.filter((e) => e.team !== f.team), 9) : 0;
    // sotto la torre quando si è in più, o su un veicolo, o se è quasi caduta; ci si ferma se si resta in meno
    const weak = f.hp < f.maxHp * 0.25 && !f.boss && !(goal && goal.hp < goal.maxHp * 0.15);
    const bold = Boolean(f.boss) || m.assault || (goal && goal.hp < goal.maxHp * 0.2);
    const tower = this.under(f.x, f.z, 0.3);
    if (tower && !f.boss && (tower.heat.get(f) ?? 0) > HOT && f.hp < f.maxHp * 0.5 && tower.hp > tower.maxHp * 0.12) this.cooling = tower;
    else if (this.cooling && !(this.cooling.alive && this.cooling.heat.get(f))) this.cooling = null;
    if (!goal || weak || cover || this.cooling) this.pushing = false;
    else if (this.pushing) this.pushing = bold || (friends >= 2 && friends + 1 >= foes) || !foes;
    else this.pushing = bold || (friends >= 2 && (friends > foes || (m.finale && friends === foes))) || (!foes && f.cubes >= 6 && f.hp > f.maxHp * 0.6); // da solo solo se è forte e non c'è nessuno

    if (tower && (this.cooling || cover || (!this.pushing && (tower !== goal || weak || friends < 2)))) {
      // sotto tiro senza un motivo: via da lì, sparando a chi c'è
      this.setTarget(foe);
      this.mode = 'back';
      const a = Math.atan2(f.z - tower.z, f.x - tower.x);
      const [x, z] = m.freeSpot(tower.x + Math.cos(a) * (tower.range + 1.5), tower.z + Math.sin(a) * (tower.range + 1.5), f);
      this.goTo(x, z);
      return;
    }

    if (cover) {
      this.protect(cover, foe);
      return;
    }
    if (own && (!foe || dist(own, f) > 9)) {
      this.protect(own, foe);
      return;
    }
    if (m.finale && f.lane && !this.coach.attacks(f)) {
      this.protect(this.coach.guard, foe);
      return;
    }
    // in meno degli altri, o con la torre della corsia attaccata: si gioca vicino alla propria torre
    const here = (team) => m.fighters.filter((e) => e.alive && e.team === team && dist(e, f) < 9 && m.canSee(f, e)).length;
    const { home } = post;
    if (home && !m.finale && !f.boss && !this.pushing && !m.assault && dist(f, home) > 5 && (post.threat > 0 || here(1 - f.team) > here(f.team))) {
      this.setTarget(foe);
      this.mode = 'hold';
      this.goTo(home.x, home.z, true);
      return;
    }
    // un nemico vicino viene prima della torre
    if (foe && (dFoe < 4.5 || !this.pushing || foe.hp < foe.maxHp * 0.3)) {
      const danger = this.under(foe.x, foe.z);
      if ((!danger || this.pushing || this.reach(foe)) && this.engage(foe)) return;
    }
    if (this.collect(foe, 6)) return;
    if (this.pushing && this.engage(goal)) return;
    this.setTarget(foe);
    if (this.useful(foe)) return;
    // aspetta gli altri appena fuori dal raggio, senza stare fermo
    this.mode = 'gather';
    if (!goal) {
      this.patrol(home ?? m.core(f.team), 5);
      return;
    }
    const back = f.team ? -1 : 1;
    this.patrol({ x: goal.x + this.side, z: goal.z + back * (goal.range + 2.5) });
  }

  // Con poca vita torna alla base a recuperarla, se nessuno lo vede. Nella piazza aspetta di averla quasi tutta, a meno che
  // non ci sia da difendere il castello.
  rest(foe, dFoe) {
    const { m, f } = this;
    if (f.boss || f.calling) return false;
    const seen = m.fighters.some((e) => m.foe(f, e) && e.alive && dist(e, f) < 10 && m.canSee(e, f));
    if (f.recall) {
      if (foe && dFoe < f.kit.attack.range) {
        m.stopRecall(f, 'cancel'); // meglio difendersi
        return false;
      }
      this.goal = null;
      this.setTarget(null);
      this.mode = 'recall';
      return true;
    }
    if (m.inBase(f)) {
      if (foe || f.hp > f.maxHp * 0.92 || m.teams[f.team].raid) return false;
      this.goal = null;
      this.setTarget(null);
      this.mode = 'heal';
      return true;
    }
    if (f.hp > f.maxHp * LOW || seen || f.calm < 1 || this.under(f.x, f.z, 1)) return false;
    // vicino al castello, o se la squadra sta per buttare giù la struttura, non conviene
    if (dist(f, m.core(f.team)) < 14 || (this.pushing && this.coach.front?.goal?.hp < this.coach.front?.goal?.maxHp * 0.15)) return false;
    return m.startRecall(f);
  }

  // Un cubo lì vicino, se serve.
  collect(foe, max) {
    const { m, f } = this;
    if (!m.wantsCube(f)) return false;
    const cube = this.fetch(m.cubes.filter((c) => !this.under(c.x, c.z)), max);
    if (!cube) return false;
    this.cube = cube;
    this.setTarget(foe);
    this.mode = 'cube';
    return true;
  }

  // Non è il momento di attaccare: cosa c'è di utile da fare? L'altra corsia in pericolo, un cubo più lontano, una cassa.
  useful(foe) {
    const { m, f, post } = this;
    const other = this.coach.lane(-post.side);
    if (!m.finale && f.lane && other.threat > 0 && !post.threat && !post.foes && dist(other.home, f) < 30 && this.go(other.home, true)) {
      this.mode = 'help';
      return true;
    }
    if (this.collect(foe, 11)) return true;
    const mine = (z) => (f.team ? z < m.size / 2 + 3 : z > m.size / 2 - 3);
    return this.openCrate(m.crates.filter((c) => (m.finale || (c.x - m.size / 2) * post.side > -5) && mine(c.z)), 13);
  }

  openCrate(list, max) {
    const { m, f } = this;
    if (!m.wantsCube(f)) return false;
    if (!this.crate?.alive || this.skipped(this.crate)) this.crate = this.nearest(list.filter((c) => c.alive && !this.skipped(c) && !this.under(c.x, c.z, 1)), max);
    const { crate } = this;
    if (!crate) return false;
    if (dist(crate, f) < f.kit.attack.range * 0.7 && m.clearShot(f.x, f.z, crate.x, crate.z, crate)) this.goal = null;
    else if (!this.go(crate, true)) return false;
    this.mode = 'crate';
    return true;
  }

  // Difende una struttura della sua squadra: contro chi è lì, poi chi si avvicina; se non c'è nessuno raccoglie cubi e
  // casse nella sua metà e le gira attorno.
  protect(s, foe) {
    const { m, f } = this;
    const mine = (o) => (f.team ? o.z < m.size / 2 : o.z > m.size / 2);
    const close = (o) => dist(o, s) < 14 || mine(o);
    if (foe && (close(foe) || dist(foe, f) < 5) && !this.under(foe.x, foe.z) && this.engage(foe)) return;
    this.setTarget(foe);
    this.mode = 'defend';
    const coming = m.fighters.filter((e) => m.foe(f, e) && m.canSee(f, e) && !(e.shield > 0) && close(e)).sort((a, b) => dist(a, s) - dist(b, s))[0];
    if (coming && !this.skipped(coming) && this.go(coming)) return;
    if (dist(s, f) > 16 && this.go(s, true)) return;
    if (this.collect(foe, 11) || this.openCrate(m.crates.filter((c) => mine(c) && dist(c, s) < 18), 14)) return;
    this.mode = 'defend';
    const front = (f.team ? 1 : -1) * (s.kind === 'core' ? 5 : 2.5); // dalla parte da cui arrivano
    this.patrol({ x: s.x, z: s.z + front }, 5);
  }

  steer() {
    super.steer();
    if (this.f.recall || this.mode === 'heal') this.f.moveX = this.f.moveZ = 0;
    if (this.f.boss && this.f.attackTime < this.f.boss.root) this.f.moveX = this.f.moveZ = 0;
  }
}
