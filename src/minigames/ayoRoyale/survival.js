// Ayo Battle, Doppia Sopravvivenza: le regole (senza grafica, come match.js). Il giocatore ha due personaggi, Ayo e
// un compagno: ne controlla uno alla volta, l'altro lo guida il computer. Dalla nube, che qui sta ferma attorno
// all'arena, escono ondate di nemici da tutti i lati; ogni cinque ondate c'è un boss (bosses.js). Finita
// un'ondata si sceglie un potenziamento (upgrades.js). Chi cade si rianima restandogli vicino; se cadono tutti e due
// la partita finisce.
//
// Il compagno ha sempre intesa con Ayo, e i nemici sono gli altri: lo decide DoubleScene.js. I nemici sono sempre gli stessi
// "posti" (SLOTS), uno per personaggio: chi muore torna più tardi nella stessa ondata o in quelle dopo. Così in campo non c'è
// mai due volte lo stesso e bastano nove modelli 3D.
//
// CAMBIO (switchHero; richiesta dell'autore: immediato, nessuno dei due deve mai restare fermo): chi si lascia riparte subito
// col computer (AllyBrain.wake) e chi si prende continua quello che stava facendo finché non si muove il joystick, al
// massimo per PILOT secondi (`pilot`, takeControl).
//
// Dalla Battaglia a Squadre: il livello fino al 20 (levels.js; i cubi valgono per tutti e due) e i veicoli (vehicles.js), uno
// ogni PAIR_KILLS nemici eliminati dalla coppia: lo può chiamare uno qualunque dei due.
//
// Eventi in più rispetto a Match: wave, incoming, cleared, choose, switch, down, revived, bossDown, maxLevel, ticket e quelli
// di vehicles.js.
import { BOSSES } from './bosses.js';
import { kitFor } from './kits.js';
import { MAX_CUBES, cubesValue } from './levels.js';
import { SIZE, T } from './map.js';
import { CUBE_DMG, CUBE_HP, Match } from './match.js';
import { AllyBrain, EnemyBrain } from './survivalBots.js';
import { UPGRADES, upgradeKit } from './upgrades.js';
import { NO_VEHICLE, withVehicles } from './vehicles.js';

export const HEROES = 2;
export const SLOTS = 9; // nemici diversi in una partita
const MAX_FIELD = 8; // e quanti in campo insieme
export const BOSS_EVERY = 5;
export const REVIVE_TIME = 3; // secondi vicino al compagno a terra
export const REVIVE_R = 1.7;
const PILOT = 1.5;
export const PAIR_KILLS = 20; // nemici eliminati dalla coppia per avere un veicolo
const VEHICLE_POWER = 1.3; // danni del veicolo rispetto a quelli scritti in bosses.js
const VEHICLE_LEVEL = 0.5; // quanto contano anche i cubi
const VEHICLE_LIFE = 1.33; // vita del veicolo: almeno questa volta quella di chi ci sale, coi suoi potenziamenti

// L'arena: un rettangolo al centro della mappa, il resto è nube.
export const ARENA = { x0: 11, z0: 13, x1: SIZE - 11, z1: SIZE - 13 };

const READY_TIME = 3.2; // tra il titolo dell'ondata e i primi nemici
const CLEAR_TIME = 1.4;
const WARN_TIME = 1.1; // la freccia sul bordo prima che esca un nemico
const REST = 1.6; // prima che lo stesso personaggio possa tornare
const REVIVE_SHIELD = 2;
const LOST = 20; // secondi senza combattere: il nemico si è perso, rientra da un altro lato

// Quanti nemici in un'ondata, e quanto sono forti (moltiplicatori di vita e danni).
export const waveSize = (n) => Math.min(22, 2 + n + Math.floor(n / 4));
export const waveLife = (n) => 0.26 + 0.05 * n + 0.0035 * n * n;
export const waveDamage = (n) => 0.3 + 0.03 * n + 0.0015 * n * n;
const bossLife = (n) => 1.05 + 0.11 * n + 0.005 * n * n;
const bossDamage = (n) => 0.6 + 0.03 * n;
export const isBossWave = (n) => n % BOSS_EVERY === 0;

const between = (v, a, b) => Math.max(a, Math.min(b, v));

export class SurvivalMatch extends withVehicles(Match) {
  // roster: i due personaggi del giocatore (isPlayer) e poi i nemici.
  constructor(options) {
    super(options);
    this.botVsBot = this.botVsPlayer = 1;
    this.heroes = this.fighters.slice(0, HEROES);
    this.enemies = this.fighters.slice(HEROES);
    this.streak = 0; // nemici eliminati verso il prossimo veicolo
    this.pilot = 0;
    this.levels = {}; // potenziamenti presi
    this.wave = 0;
    this.cleared = 0;
    this.kills = 0;
    this.bossKills = 0;
    this.revives = 0;
    this.phase = 'idle'; // ready, wave, clear, choose
    this.timer = 0;
    this.queue = 0;
    this.bossWaiting = false;
    this.bossOrder = [];
    this.zone = { ...ARENA, moving: false };
    const cx = SIZE / 2;
    this.heroes.forEach((f, i) => {
      Object.assign(f, { ...NO_VEHICLE, hero: true, base: f.kit, down: false, revive: 0, dir: Math.PI / 2, ai: new AllyBrain(this, f) });
      [f.x, f.z] = this.freeSpot(cx + (i ? 1.4 : -1.4), cx);
    });
    for (const f of this.enemies) {
      Object.assign(f, { hero: false, alive: false, incoming: 0, deathTime: -9, boss: null, power: 1, brain: new EnemyBrain(this, f) });
      f.x = f.z = -20;
    }
    this.refreshKits();
    for (const f of this.heroes) f.hp = f.maxHp;
    [this.player] = this.heroes;
    this.setBrains();
  }

  // ------------------------------------------------------------------ cosa cambia rispetto alla Sopravvivenza

  brainFor() {
    return null; // si mettono nel costruttore
  }

  foe(a, b) {
    return a.hero !== b.hero;
  }

  cloudHurts(f) {
    return f.hero;
  }

  get pickers() {
    return this.heroes.filter((f) => this.wantsCube(f));
  }

  updateZone() {}

  power(f) {
    if (!f.hero) return f.power;
    return f.boss ? VEHICLE_POWER * (1 + cubesValue(f) * CUBE_DMG * VEHICLE_LEVEL) : 1 + cubesValue(f) * CUBE_DMG;
  }

  // Un cubo vale per tutti e due. Al livello massimo non si raccolgono più.
  gainCube() {
    for (const f of this.heroes) {
      const before = cubesValue(f);
      f.cubes += 1;
      const more = (cubesValue(f) - before) * CUBE_HP;
      const who = f.boss ? f.saved : f; // sul veicolo la vita in più è di chi guida
      who.maxHp += more;
      if (f.alive) who.hp += more;
    }
    if (this.player.cubes === MAX_CUBES) this.on('maxLevel', { f: this.player });
  }

  wantsCube(f) {
    return f.cubes < MAX_CUBES;
  }

  addCharge(f, dmg) {
    super.addCharge(f, f.hero || f.boss ? dmg : dmg * 0.6);
  }

  get mate() {
    return this.heroes[this.player === this.heroes[0] ? 1 : 0];
  }

  get boss() {
    return this.enemies.find((f) => f.boss && f.alive) ?? null;
  }

  // Nemici ancora da battere in questa ondata.
  get left() {
    return this.queue + this.enemies.reduce((n, f) => n + (f.alive || f.incoming > 0 ? 1 : 0), 0);
  }

  // ------------------------------------------------------------------ i due personaggi

  setBrains() {
    for (const f of this.heroes) f.brain = f === this.player && this.pilot <= 0 ? null : f.ai;
  }

  canSwitch() {
    return !this.over && this.mate.alive;
  }

  switchHero() {
    if (!this.canSwitch()) return false;
    const old = this.player;
    this.player = this.mate;
    this.pilot = PILOT;
    this.setBrains();
    if (old.alive) old.ai.wake();
    this.on('switch', { f: this.player, old });
    return true;
  }

  // Il giocatore ha mosso il joystick (o è passato abbastanza tempo): da qui guida solo lui.
  takeControl() {
    if (this.pilot <= 0) return;
    this.pilot = 0;
    this.setBrains();
    this.player.moveX = this.player.moveZ = 0;
  }

  // Vita, danni e tutto il resto coi potenziamenti presi; la vita in più si aggiunge anche a quella che resta.
  refreshKits() {
    for (const f of this.heroes) {
      const who = f.boss ? f.saved : f; // su un veicolo valgono per quando scende
      const before = who.maxHp;
      who.kit = upgradeKit(f.base, this.levels);
      who.maxHp = who.kit.hp + cubesValue(f) * CUBE_HP;
      if (f.alive) who.hp += Math.max(0, who.maxHp - before);
    }
  }

  reviveHero(f) {
    const full = this.levels.revive > 0;
    f.down = false;
    f.alive = true;
    f.revive = 0;
    f.hp = Math.round(f.maxHp * (full ? 1 : 0.5));
    f.shield = REVIVE_SHIELD;
    f.stun = f.slow = f.cloud = 0;
    f.calm = 0;
    f.ammo = Math.max(1, f.ammo);
    if (f.brain) f.ai.wake();
    this.revives += 1;
    this.on('revived', { f });
  }

  updateHeroes(dt) {
    const regen = this.levels.regen ?? 0;
    for (const f of this.heroes) {
      f.shield = Math.max(0, f.shield - dt);
      if (f.alive) {
        // Recupero lampo: comincia prima (3 secondi in meno 0,8 a livello) e aggiunge un po' ogni secondo
        if (regen && f.calm > 3 - regen * 0.8 && f.hp < f.maxHp) f.hp = Math.min(f.maxHp, f.hp + f.maxHp * 0.05 * regen * dt);
        continue;
      }
      const near = this.heroes.some((h) => h !== f && h.alive && Math.hypot(h.x - f.x, h.z - f.z) < REVIVE_R);
      const time = this.levels.revive > 0 ? REVIVE_TIME / 2 : REVIVE_TIME;
      f.revive = between(f.revive + (near ? dt / time : -dt / 4), 0, 1);
      if (f.revive >= 1) this.reviveHero(f);
    }
  }

  // ------------------------------------------------------------------ veicoli

  // Uno alla volta: così ne resta sempre uno libero anche per il boss dell'ondata.
  freeVehicles() {
    if (this.heroes.some((f) => f.boss || f.calling)) return [];
    return BOSSES.filter((b) => !this.enemies.some((f) => f.boss === b && (f.alive || f.incoming > 0)));
  }

  mount(f) {
    super.mount(f);
    f.hp = f.maxHp = Math.max(f.maxHp, Math.round(f.saved.maxHp * VEHICLE_LIFE));
    for (const h of this.heroes) h.ticket = false;
  }

  // Ogni nemico eliminato conta per il prossimo veicolo, ma non mentre se ne ha già uno.
  countKill() {
    if (this.heroes.some((f) => f.ticket || f.boss || f.calling)) return;
    this.streak += 1;
    if (this.streak < PAIR_KILLS) return;
    this.streak = 0;
    for (const f of this.heroes) f.ticket = true;
    this.on('ticket', { f: this.player });
  }

  // ------------------------------------------------------------------ ondate

  begin() {
    this.nextWave();
  }

  nextWave() {
    this.wave += 1;
    const n = this.wave;
    const boss = isBossWave(n);
    this.phase = 'ready';
    this.timer = READY_TIME;
    this.bossWaiting = boss;
    this.queue = boss ? 1 + Math.min(12, Math.floor(n / 2)) : waveSize(n);
    this.spawnIn = 0;
    this.on('wave', { n, boss });
  }

  step(dt) {
    super.step(dt);
    if (this.over) return;
    this.updateHeroes(dt);
    if (this.pilot > 0 && this.pilot <= dt) this.takeControl();
    else this.pilot -= dt;
    for (const f of this.heroes) if (f.alive) this.updateVehicle(f, dt);
    for (const f of this.enemies) {
      if (f.incoming > 0) {
        f.incoming -= dt;
        if (f.incoming <= 0) this.enter(f);
      } else if (f.alive && f.calm > LOST) this.relocate(f);
      else if (f.alive && f.boss) this.updateBoss(f, dt);
    }
    this.timer -= dt;
    if (this.phase === 'ready' && this.timer <= 0) this.phase = 'wave';
    if (this.phase === 'wave') this.updateWave(dt);
    if (this.phase === 'clear' && this.timer <= 0) {
      this.phase = 'choose';
      this.options = this.drawUpgrades();
      this.on('choose', { options: this.options });
    }
  }

  updateWave(dt) {
    this.spawnIn -= dt;
    if (this.queue > 0 && this.spawnIn <= 0) {
      const free = this.enemies.filter((f) => !f.alive && !(f.incoming > 0) && this.time - f.deathTime > REST);
      if (free.length && this.enemies.length - free.length < MAX_FIELD) {
        this.spawn(free[Math.floor(this.rng() * free.length)]);
        this.spawnIn = Math.max(0.35, 1.15 - this.wave * 0.05);
      }
    }
    if (this.left > 0) return;
    this.cleared = this.wave;
    this.phase = 'clear';
    this.timer = CLEAR_TIME;
    this.on('cleared', { n: this.wave });
  }

  // Sceglie da dove esce e lo annuncia; entra davvero dopo WARN_TIME.
  spawn(f) {
    const n = this.wave;
    this.queue -= 1;
    const boss = this.bossWaiting ? this.nextBoss() : null;
    this.bossWaiting = false;
    const kit = boss ? boss.kit : kitFor(f.id);
    const [x, z] = this.edgeSpot();
    Object.assign(f, {
      boss, kit, x, z,
      big: boss?.big ?? 0,
      flying: Boolean(boss?.flying),
      power: boss ? bossDamage(n) : waveDamage(n),
      maxHp: Math.round(kit.hp * (boss ? bossLife(n) : waveLife(n))),
      incoming: WARN_TIME,
      skill: Math.min(0.85, 0.25 + n * 0.03 + (boss ? 0.15 : 0)),
    });
    this.on('incoming', { f });
  }

  // Così un'ondata non può restare in sospeso per un nemico incastrato.
  relocate(f) {
    [f.x, f.z] = this.edgeSpot();
    f.alive = false;
    f.left = f.hp; // rientra con la vita che aveva
    f.incoming = WARN_TIME;
    this.on('incoming', { f });
  }

  enter(f) {
    const hp = f.left ?? f.maxHp;
    f.left = null;
    Object.assign(f, {
      incoming: 0, alive: true, hp, ammo: 1.5, charge: 0, cooldown: 0.4 + this.rng() * 0.6, calm: 0, reveal: 0,
      slow: 0, stun: 0, haste: 0, cloud: 0, pushX: 0, pushZ: 0, vx: 0, vz: 0, dash: null, slash: null, attackTime: 9, lastHitBy: null,
      dir: Math.atan2(SIZE / 2 - f.z, SIZE / 2 - f.x),
    });
    f.brain = new EnemyBrain(this, f);
    this.on('enter', { f });
  }

  // I tre boss a turno, in ordine sempre diverso (mai quello che sta guidando uno dei due).
  nextBoss() {
    if (!this.bossOrder.length) {
      this.bossOrder = BOSSES.map((b) => [this.rng(), b]).sort((a, b) => a[0] - b[0]).map(([, b]) => b);
    }
    const busy = this.heroes.map((f) => f.boss ?? f.calling?.boss);
    const i = this.bossOrder.findIndex((b) => !busy.includes(b));
    return i < 0 ? BOSSES.find((b) => !busy.includes(b)) : this.bossOrder.splice(i, 1)[0];
  }

  updateBoss(f, dt) {
    // la Super si carica anche col tempo
    f.charge = Math.min(1, f.charge + dt / 11);
    if (!f.boss.crush || Math.hypot(f.vx, f.vz) < 0.3) return;
    this.breakAround(f.x, f.z, f.boss.crush);
    for (const c of this.crates) if (c.alive && Math.hypot(c.x - f.x, c.z - f.z) < f.boss.crush + 0.6) this.hurtCrate(c, 9999, f);
  }

  // Un punto libero nella nube, appena fuori da un lato a caso dell'arena.
  edgeSpot() {
    const { x0, z0, x1, z1 } = this.zone;
    for (let tries = 0; tries < 40; tries++) {
      const along = this.rng();
      const out = 1.4 + this.rng() * 1.2;
      // i lati lunghi hanno più posto
      const wide = this.rng() < (x1 - x0) / (x1 - x0 + z1 - z0);
      const first = this.rng() < 0.5;
      const x = wide ? x0 + 1 + along * (x1 - x0 - 2) : first ? x0 - out : x1 + out;
      const z = wide ? (first ? z0 - out : z1 + out) : z0 + 1 + along * (z1 - z0 - 2);
      if (!this.blocked(x, z)) return [x, z];
    }
    return this.freeSpot(x0 - 1.5, SIZE / 2);
  }

  freeSpot(x, z) {
    for (let r = 0; r < 9; r += 0.5) {
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        const px = Math.floor(x + Math.cos(a) * r) + 0.5;
        const pz = Math.floor(z + Math.sin(a) * r) + 0.5;
        if (this.tile(px, pz) === T.FLOOR && !this.crateAt(px, pz)) return [px, pz];
      }
    }
    return [x, z];
  }

  // ------------------------------------------------------------------ potenziamenti

  // Tre a caso tra quelli che si possono ancora prendere; la Tartare solo se serve.
  drawUpgrades() {
    const hurt = this.heroes.some((f) => f.down || f.hp < f.maxHp * 0.6);
    const pool = UPGRADES.filter((u) => (this.levels[u.id] ?? 0) < (u.max ?? Infinity) && (u.id !== 'heal' || hurt));
    const out = [];
    while (out.length < 3 && pool.length) out.push(pool.splice(Math.floor(this.rng() * pool.length), 1)[0]);
    return out;
  }

  choose(id) {
    if (this.phase !== 'choose') return;
    if (id === 'heal') {
      for (const f of this.heroes) {
        if (f.down) this.reviveHero(f);
        f.hp = f.maxHp;
        if (f.saved) f.saved.hp = f.saved.maxHp;
      }
    } else {
      this.levels[id] = (this.levels[id] ?? 0) + 1;
      this.refreshKits();
    }
    this.nextWave();
  }

  // ------------------------------------------------------------------ danni

  hurt(f, amount, by, options = {}) {
    if (f.shield > 0) return;
    const before = by?.damage ?? 0;
    const was = { stun: f.stun, slow: f.slow };
    super.hurt(f, amount, by, options);
    // i boss sentono poco stordimenti e rallentamenti
    if (f.boss) {
      f.stun = Math.max(was.stun, Math.min(f.stun, (options.spec?.stun ?? 0) * 0.3));
      f.slow = Math.max(was.slow, Math.min(f.slow, (options.spec?.slow ?? 0) * 0.5));
    }
    const steal = by?.hero && by.alive ? this.levels.vampire ?? 0 : 0;
    if (steal) by.hp = Math.min(by.maxHp, by.hp + (by.damage - before) * 0.06 * steal);
  }

  push(f, dir, force = 0) {
    super.push(f, dir, f.boss ? force * 0.12 : force);
  }

  kill(f, by) {
    if (f.hero && f.boss) {
      this.unmount(f, true); // si rompe il veicolo: chi guida resta in piedi
      return;
    }
    f.alive = false;
    f.hp = 0;
    f.dash = f.slash = null;
    f.vx = f.vz = f.moveX = f.moveZ = 0;
    f.deathTime = this.time;
    if (f.hero) {
      this.fall(f, by);
      return;
    }
    if (by) by.kills += 1;
    this.kills += 1;
    this.countKill();
    if (f.boss) {
      this.bossKills += 1;
      for (let i = 0; i < 3; i++) this.dropCube(...this.insideSpot(f), i, 3);
      this.on('bossDown', { f, by });
    }
    this.on('death', { f, by });
  }

  // Dove cadono i cubi del boss: mai nella nube.
  insideSpot(f) {
    const z = this.zone;
    return this.freeSpot(between(f.x, z.x0 + 1.5, z.x1 - 1.5), between(f.z, z.z0 + 1.5, z.z1 - 1.5));
  }

  fall(f, by) {
    f.down = true;
    f.revive = 0;
    this.on('down', { f, by });
    if (!this.mate.alive && !this.player.alive) {
      this.over = true;
      this.on('end', {});
      return;
    }
    if (f === this.player) this.switchHero();
  }
}
