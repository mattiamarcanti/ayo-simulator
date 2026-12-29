// Ayo Battle: le regole della partita (movimento, colpi, danni, cespugli, casse, nube), senza disegnare niente:
// quello che succede lo racconta con gli eventi (`on(tipo, dati)`), che la scena trasforma in effetti e suoni.
// Unità: caselle e secondi. Le direzioni sono angoli: x = cos, z = sin.
// Qui c'è la Sopravvivenza (tutti contro tutti); la Doppia Sopravvivenza (survival.js) e la Battaglia a Squadre
// (teams.js) sono sottoclassi che cambiano chi è nemico di chi, la nube, i cubi, le eliminazioni...
//
// Eventi: shot, super, hit, crateHit, crateBroken, cube, wallBroken, explode, cone, pulse, heal, dash, slash, landing,
// death, end.
import { T, isSolid, makeRng } from './map.js';
import { MAX_AMMO, kitFor } from './kits.js';
import { BotBrain } from './bots.js';

export const BODY_R = 0.38;
const HIT_R = 0.5; // raggio con cui si viene colpiti
// Fin dove arriva davvero un'esplosione o un attacco a ventaglio. I cerchi a terra si disegnano con queste misure
// (effects.js): chi ha i piedi fuori dal cerchio non viene colpito, chi li ha dentro sì.
export const blastR = (area) => area + 0.3;
export const coneR = (range) => range + 0.4;
export const BUSH_SIGHT = 2.6; // da più vicino di così si vede anche chi è in un cespuglio
const REVEAL = 0.8; // chi attacca o viene colpito si vede per un attimo anche nel cespuglio
const REGEN_DELAY = 3; // secondi senza combattere prima di recuperare vita
const REGEN = 0.13; // parte della vita recuperata ogni secondo
const CUBE_HP = 400;
const CUBE_DMG = 0.1;
const CRATE_HP = 2600;
const SLASH_GAP = 1.1; // con la katana: a che distanza ci si ferma dal nemico
const FIRE_GAP = 0.38; // tempo minimo tra un attacco e l'altro
// Tra di loro i personaggi del computer si fanno meno male: così non si eliminano tutti nei primi secondi e
// chi gioca trova ancora qualcuno.
const BOT_VS_BOT = 0.45;
// Da quando ragionano meglio (bots.js) colpiscono più spesso: contro chi gioca fanno un po' meno male, così vincere
// resta possibile. A simulazione un giocatore medio vince una partita su cinque (senza, una su venti).
const BOT_VS_PLAYER = 0.75;

// Nube di lacca: la zona sicura passa da tutta la mappa al punto finale tra start e end (secondi).
export const ZONE = { start: 15, end: 150, damage: 0.07, grow: 0.035 };

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export class Match {
  // roster: [{ id, name, isPlayer, skill, kit }], il primo è Ayo (kit: facoltativo, coi punti degli handshake). on(tipo, dati): cosa succede.
  constructor({ map, roster, on = () => {}, seed = 1 }) {
    this.map = map;
    this.size = map.size; // caselle per lato
    this.tiles = map.tiles.slice(); // i muri si possono rompere
    this.botVsBot = BOT_VS_BOT;
    this.botVsPlayer = BOT_VS_PLAYER;
    this.on = on;
    this.rng = makeRng(seed);
    this.time = 0;
    this.over = false;
    this.shots = [];
    this.lobs = [];
    this.puddles = [];
    this.cubes = [];
    this.pending = []; // colpi di una raffica ancora da sparare
    this.crates = map.crates.map((c, i) => ({ ...c, index: i, hp: CRATE_HP, maxHp: CRATE_HP, alive: true }));
    this.crateGrid = new Map(this.crates.map((c) => [Math.floor(c.z) * this.size + Math.floor(c.x), c]));
    this.zone = { x0: 0, z0: 0, x1: this.size, z1: this.size, moving: false };
    const places = [...map.spawns];
    this.fighters = roster.map((who, index) => {
      const spot = places.splice(Math.floor(this.rng() * places.length), 1)[0];
      const kit = who.kit ?? kitFor(who.id);
      const f = {
        ...who, index, kit,
        x: spot.x, z: spot.z, vx: 0, vz: 0,
        dir: Math.atan2(this.size / 2 - spot.z, this.size / 2 - spot.x),
        moveX: 0, moveZ: 0,
        hp: kit.hp, maxHp: kit.hp, cubes: 0,
        ammo: MAX_AMMO, charge: 0, cooldown: 0,
        calm: REGEN_DELAY, reveal: 0, slow: 0, stun: 0, haste: 0, cloud: 0, cloudTick: 0,
        pushX: 0, pushZ: 0, dash: null, slash: null, sheath: 0, attackTime: 9, aimDir: 0,
        // big: quanto è più grosso del normale (i boss); flying: passa sopra muri e acqua
        big: 0, flying: false,
        alive: true, inBush: false, kills: 0, damage: 0, place: 0, lastHitBy: null,
      };
      f.brain = this.brainFor(f);
      return f;
    });
    this.player = this.fighters.find((f) => f.isPlayer) ?? this.fighters[0];
  }

  // ------------------------------------------------------------------ cosa cambia da una modalità all'altra

  // Chi guida il personaggio: null = il giocatore.
  brainFor(f) {
    return f.isPlayer && !f.auto ? null : new BotBrain(this, f);
  }

  // a può colpire b? Qui sono tutti contro tutti.
  foe(a, b) {
    return a !== b;
  }

  // La nube gli fa danno?
  cloudHurts() {
    return true;
  }

  // Tutto quello che si può colpire, oltre alle casse (nella Battaglia a Squadre anche le torri).
  get targets() {
    return this.fighters;
  }

  // Parte della vita che torna ogni secondo stando tranquilli.
  get regen() {
    return REGEN;
  }

  // Passa sopra a tutto?
  flies(f) {
    return f.flying;
  }

  // Quanto fa male un colpo di `by` a `f`, rispetto ai numeri di kits.js (serve al computer per fare i conti).
  harm(by, f) {
    if (!by?.brain) return 1;
    return f.brain ? this.botVsBot : this.botVsPlayer;
  }

  // Strada da f fino a `to`, attorno ai muri: punti { x, z } (per le frecce a terra).
  route(f, to) {
    const guide = new BotBrain(this, f);
    guide.goTo(to.x, to.z);
    return [...guide.path.filter((p, i) => i % 3 === 2), to];
  }

  // Chi può raccogliere i cubi.
  get pickers() {
    return this.fighters;
  }

  // ------------------------------------------------------------------ mappa

  tile(x, z) {
    const i = Math.floor(x);
    const j = Math.floor(z);
    if (i < 0 || j < 0 || i >= this.size || j >= this.size) return T.WALL;
    return this.tiles[j * this.size + i];
  }

  crateAt(x, z) {
    const c = this.crateGrid.get(Math.floor(z) * this.size + Math.floor(x));
    return c?.alive ? c : null;
  }

  // Qui non si passa a piedi (muri, acqua, casse). Le sottoclassi guardano anche chi è (il secondo dato in più).
  blocked(x, z) {
    return isSolid(this.tile(x, z)) || this.crateAt(x, z) !== null;
  }

  // Qui si fermano i colpi (muri e casse; sull'acqua passano).
  isWall(x, z) {
    const t = this.tile(x, z);
    return t === T.WALL || t === T.WALL2 || t === T.KEEP;
  }

  // Strada libera per un colpo da a a b? `ignore`: la cassa a cui si sta mirando.
  clearShot(ax, az, bx, bz, ignore = null) {
    const d = Math.hypot(bx - ax, bz - az);
    const n = Math.ceil(d / 0.25);
    for (let i = 1; i < n; i++) {
      const x = ax + ((bx - ax) * i) / n;
      const z = az + ((bz - az) * i) / n;
      if (this.isWall(x, z)) return false;
      const c = this.crateAt(x, z);
      if (c && c !== ignore) return false;
    }
    return true;
  }

  // Quanto va lontano un colpo in una direzione prima di un muro (per la striscia della mira).
  rayLength(x, z, dir, max) {
    const dx = Math.cos(dir);
    const dz = Math.sin(dir);
    for (let d = 0.2; d < max; d += 0.15) {
      if (this.isWall(x + dx * d, z + dz * d) || this.crateAt(x + dx * d, z + dz * d)) return d;
    }
    return max;
  }

  inZone(x, z, margin = 0) {
    const s = this.zone;
    return x > s.x0 + margin && x < s.x1 - margin && z > s.z0 + margin && z < s.z1 - margin;
  }

  // a vede b? Chi è in un cespuglio si vede solo da vicino, o per un attimo se attacca o viene colpito.
  canSee(a, b) {
    if (!b.alive) return false;
    if (!this.foe(a, b) || !b.inBush || b.reveal > 0) return true;
    return Math.hypot(a.x - b.x, a.z - b.z) < BUSH_SIGHT;
  }

  // È in un cespuglio e nessun nemico lo vede?
  isHidden(f) {
    return f.alive && f.inBush && !this.fighters.some((e) => this.foe(e, f) && e.alive && this.canSee(e, f));
  }

  get aliveCount() {
    return this.fighters.reduce((n, f) => n + (f.alive ? 1 : 0), 0);
  }

  // ------------------------------------------------------------------ ciclo

  update(dt) {
    // passi corti: i colpi veloci non saltano i muri anche se il telefono rallenta
    let left = Math.min(dt, 0.1);
    while (left > 1e-6) {
      const step = Math.min(left, 1 / 60);
      this.step(step);
      left -= step;
    }
  }

  step(dt) {
    this.time += dt;
    this.updateZone();
    for (const f of this.fighters) if (f.alive) this.updateFighter(f, dt);
    this.separate();
    for (let i = this.pending.length - 1; i >= 0; i--) {
      const p = this.pending[i];
      p.wait -= dt;
      if (p.wait > 0) continue;
      this.pending.splice(i, 1);
      if (p.owner.alive && p.owner.stun <= 0) this.launch(p.owner, p.spec, p.dir, p.isSuper, false, p.kind);
    }
    this.updateShots(dt);
    this.updateLobs(dt);
    this.updatePuddles(dt);
    this.pickCubes();
  }

  updateZone() {
    const { start, end } = ZONE;
    const u = clamp((this.time - start) / (end - start), 0, 1);
    const c = this.map.center;
    this.zone.moving = u > 0 && u < 1;
    this.zone.x0 = c.x * u;
    this.zone.z0 = c.z * u;
    this.zone.x1 = this.size + (c.x - this.size) * u;
    this.zone.z1 = this.size + (c.z - this.size) * u;
  }

  updateFighter(f, dt) {
    for (const key of ['cooldown', 'reveal', 'slow', 'stun', 'haste', 'sheath']) f[key] = Math.max(0, f[key] - dt);
    f.calm += dt;
    f.attackTime += dt;
    f.ammo = Math.min(MAX_AMMO, f.ammo + dt / f.kit.reload);
    if (f.brain && !this.over) f.brain.update(dt);
    // vita che torna da sola stando tranquilli
    if (f.calm > REGEN_DELAY && f.hp < f.maxHp) f.hp = Math.min(f.maxHp, f.hp + f.maxHp * this.regen * dt);
    this.move(f, dt);
    f.inBush = this.tile(f.x, f.z) === T.BUSH;
    // nella nube di lacca: un colpo ogni mezzo secondo, sempre più forte
    if (!this.inZone(f.x, f.z) && this.cloudHurts(f)) {
      f.cloud += dt;
      f.cloudTick += dt;
      if (f.cloudTick >= 0.5) {
        f.cloudTick -= 0.5;
        this.hurt(f, f.maxHp * (ZONE.damage + f.cloud * ZONE.grow) * 0.5, null, { cloud: true });
      }
    } else {
      f.cloud = Math.max(0, f.cloud - dt * 2);
      f.cloudTick = 0;
    }
  }

  move(f, dt) {
    if (f.slash) {
      this.updateSlash(f, dt);
      return;
    }
    let vx = 0;
    let vz = 0;
    if (f.dash) {
      const d = f.dash;
      d.left -= d.speed * dt;
      vx = Math.cos(d.dir) * d.speed;
      vz = Math.sin(d.dir) * d.speed;
      const nx = f.x + Math.cos(d.dir) * (BODY_R + 0.1);
      const nz = f.z + Math.sin(d.dir) * (BODY_R + 0.1);
      const crate = this.crateAt(nx, nz);
      if (crate) this.hurtCrate(crate, d.dmg * this.power(f), f);
      if (d.left <= 0 || this.blocked(nx, nz, f)) f.dash = null;
      for (const e of this.targets) {
        if (!this.foe(f, e) || !e.alive || d.hit.has(e) || Math.hypot(e.x - f.x, e.z - f.z) > 0.95 + e.big) continue;
        d.hit.add(e);
        this.hurt(e, d.dmg * this.power(f), f, { isSuper: true });
        this.push(e, d.dir, d.push);
      }
    } else if (f.stun <= 0) {
      const len = Math.hypot(f.moveX, f.moveZ);
      if (len > 0.05) {
        const k = Math.min(1, len) / len;
        const speed = f.kit.speed * (f.slow > 0 ? 0.6 : 1) * (f.haste > 0 ? 1.35 : 1);
        vx = f.moveX * k * speed;
        vz = f.moveZ * k * speed;
        if (f.attackTime > 0.35) f.dir = Math.atan2(vz, vx);
      }
    }
    f.vx = vx;
    f.vz = vz;
    f.x += (vx + f.pushX) * dt;
    f.z += (vz + f.pushZ) * dt;
    const drag = Math.exp(-dt * 7);
    f.pushX *= drag;
    f.pushZ *= drag;
    this.collide(f);
  }

  // La Super con la katana: lo scatto fino al nemico (lo segue, e passa sopra acqua e casse), poi i colpi. Se chi
  // la usa viene stordito mentre colpisce, si interrompe.
  updateSlash(f, dt) {
    const s = f.slash;
    const { target: t, spec } = s;
    s.time += dt;
    s.sinceCut += dt;
    f.calm = 0;
    f.reveal = REVEAL;
    f.vx = f.vz = 0;
    if (t.alive) [s.x, s.z] = [t.x, t.z];
    const d = Math.hypot(s.x - f.x, s.z - f.z);
    if (d > 0.01) f.dir = Math.atan2(s.z - f.z, s.x - f.x);
    // strada da fare: tutta nello scatto, poi solo quanto serve per restare vicino
    const gap = SLASH_GAP + t.big;
    const go = Math.max(0, Math.min((s.cutting ? 5 : spec.speed) * dt, d - gap));
    f.x += Math.cos(f.dir) * go;
    f.z += Math.sin(f.dir) * go;
    if (!s.cutting) {
      f.vx = Math.cos(f.dir) * spec.speed;
      f.vz = Math.sin(f.dir) * spec.speed;
      if (d - go > gap + 0.05 && s.time < (spec.range / spec.speed) * 2) return;
      s.cutting = true;
      s.time = 0;
    }
    this.collide(f);
    if (!t.alive || f.stun > 0 || d > 2.6 + t.big) {
      this.endSlash(f);
      return;
    }
    if (s.time < s.cuts * spec.gap) return;
    s.cuts += 1;
    s.sinceCut = 0;
    const last = s.cuts >= spec.n;
    t.stun = Math.max(t.stun, spec.hold);
    this.on('slash', { f, target: t, dir: f.dir, n: s.cuts, last });
    if (last) {
      this.push(t, f.dir, spec.push);
      this.endSlash(f);
    }
    this.hurt(t, spec.dmg * this.power(f), f, { spec, isSuper: true });
  }

  endSlash(f) {
    f.slash = null;
    f.sheath = 0.3; // la katana si vede ancora un attimo
    f.cooldown = FIRE_GAP;
  }

  // Il nemico scelto per la katana mirando verso `dir`, a distanza `dist`: tra quelli a tiro che si vedono, senza
  // muri né casse in mezzo, il più vicino a dove si mira. null se non c'è nessuno.
  slashTarget(f, spec, dir, dist = Infinity) {
    let best = null;
    let low = Infinity;
    for (const e of this.targets) {
      if (!this.foe(f, e) || !this.canSee(f, e)) continue;
      const d = Math.hypot(e.x - f.x, e.z - f.z);
      if (d > spec.range || !this.clearShot(f.x, f.z, e.x, e.z)) continue;
      const a = Math.atan2(e.z - f.z, e.x - f.x) - dir;
      const off = Math.abs(Math.atan2(Math.sin(a), Math.cos(a)));
      if (off > 0.9) continue;
      const score = off * 4 + Math.abs(Math.min(dist, spec.range) - d) * 0.4;
      if (score < low) [best, low] = [e, score];
    }
    return best;
  }

  push(f, dir, force = 0) {
    f.pushX += Math.cos(dir) * force;
    f.pushZ += Math.sin(dir) * force;
  }

  // Fuori dai muri: il cerchio del corpo viene spinto via dalle caselle piene, così scivola lungo i bordi.
  collide(f) {
    const R = BODY_R;
    for (let pass = 0; pass < 2 && !this.flies(f); pass++) {
      const cx = Math.floor(f.x);
      const cz = Math.floor(f.z);
      for (let j = cz - 1; j <= cz + 1; j++) {
        for (let i = cx - 1; i <= cx + 1; i++) {
          if (!this.blocked(i + 0.5, j + 0.5, f)) continue;
          const px = clamp(f.x, i, i + 1);
          const pz = clamp(f.z, j, j + 1);
          let dx = f.x - px;
          let dz = f.z - pz;
          const d = Math.hypot(dx, dz);
          if (d >= R) continue;
          if (d < 1e-5) {
            // finito dentro la casella: esce dal lato più vicino libero
            const sides = [[i - R - f.x, 0, i - 0.5, j + 0.5], [i + 1 + R - f.x, 0, i + 1.5, j + 0.5], [0, j - R - f.z, i + 0.5, j - 0.5], [0, j + 1 + R - f.z, i + 0.5, j + 1.5]]
              .sort((a, b) => Math.abs(a[0] + a[1]) - Math.abs(b[0] + b[1]));
            const out = sides.find((s) => !this.blocked(s[2], s[3], f)) ?? sides[0];
            f.x += out[0];
            f.z += out[1];
            continue;
          }
          dx /= d;
          dz /= d;
          f.x = px + dx * R;
          f.z = pz + dz * R;
        }
      }
    }
    f.x = clamp(f.x, R, this.size - R);
    f.z = clamp(f.z, R, this.size - R);
  }

  // I personaggi non si attraversano.
  separate() {
    const list = this.fighters;
    for (let i = 0; i < list.length; i++) {
      const a = list[i];
      if (!a.alive || a.dash || a.slash) continue;
      for (let j = i + 1; j < list.length; j++) {
        const b = list[j];
        if (!b.alive || b.dash || b.slash) continue;
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const d = Math.hypot(dx, dz);
        const min = BODY_R * 2 + a.big + b.big;
        if (d >= min || d < 1e-5) continue;
        // chi è più grosso si sposta di meno
        const k = (min - d) / d;
        const ka = (k * (1 + b.big * 4)) / (2 + (a.big + b.big) * 4);
        a.x -= dx * ka;
        a.z -= dz * ka;
        b.x += dx * (k - ka);
        b.z += dz * (k - ka);
        this.collide(a);
        this.collide(b);
      }
    }
  }

  // ------------------------------------------------------------------ attacchi

  power(f) {
    return 1 + f.cubes * CUBE_DMG;
  }

  canAttack(f) {
    return f.alive && !this.over && f.ammo >= 1 && f.cooldown <= 0 && f.stun <= 0 && !f.dash && !f.slash;
  }

  canSuper(f) {
    return f.alive && !this.over && f.charge >= 1 && f.stun <= 0 && !f.dash && !f.slash;
  }

  // Attacco verso `dir`; dist: a che distanza cadono i lanci a parabola.
  attack(f, dir, dist = Infinity) {
    if (!this.canAttack(f)) return false;
    f.ammo -= 1;
    f.cooldown = FIRE_GAP;
    this.use(f, f.kit.attack, dir, dist, false);
    return true;
  }

  useSuper(f, dir, dist = Infinity) {
    if (!this.canSuper(f)) return false;
    const target = f.kit.super.type === 'slash' ? this.slashTarget(f, f.kit.super, dir, dist) : null;
    if (f.kit.super.type === 'slash' && !target) return false;
    f.charge = 0;
    f.cooldown = FIRE_GAP;
    this.on('super', { f, spec: f.kit.super });
    this.use(f, f.kit.super, dir, dist, true, target);
    return true;
  }

  use(f, spec, dir, dist, isSuper, target = null) {
    f.dir = dir;
    f.aimDir = dir;
    f.attackTime = 0;
    f.calm = 0;
    f.reveal = REVEAL;
    const range = Math.min(dist, spec.range ?? 0);
    switch (spec.type) {
      case 'burst':
        for (let i = 0; i < spec.n; i++) {
          const jitter = spec.jitter ? (this.rng() - 0.5) * 2 * spec.jitter : 0;
          const kind = spec.kinds?.[i % spec.kinds.length];
          if (i === 0) this.launch(f, spec, dir + jitter, isSuper, false, kind);
          else this.pending.push({ owner: f, spec, dir: dir + jitter, isSuper, kind, wait: i * spec.gap });
        }
        break;
      case 'spread':
        for (let i = 0; i < spec.n; i++) this.launch(f, spec, dir + (i / (spec.n - 1) - 0.5) * spec.spread, isSuper, i > 0);
        break;
      case 'wave':
        this.launch(f, spec, dir, isSuper);
        break;
      case 'cone':
        this.on('cone', { f, spec, dir });
        for (const e of this.targets) {
          if (!this.foe(f, e) || !e.alive || !this.inCone(f, e, dir, spec) || !this.clearShot(f.x, f.z, e.x, e.z)) continue;
          this.hurt(e, spec.dmg * this.power(f), f, { spec, isSuper });
        }
        for (const c of this.crates) {
          if (c.alive && this.inCone(f, c, dir, spec) && this.clearShot(f.x, f.z, c.x, c.z, c)) this.hurtCrate(c, spec.dmg * this.power(f), f);
        }
        break;
      case 'lob':
        this.lob(f, spec, f.x + Math.cos(dir) * range, f.z + Math.sin(dir) * range, isSuper);
        break;
      case 'rain':
        for (let i = 0; i < spec.n; i++) {
          const a = this.rng() * Math.PI * 2;
          const r = Math.sqrt(this.rng()) * spec.scatter;
          this.lob(f, spec, f.x + Math.cos(dir) * range + Math.cos(a) * r, f.z + Math.sin(dir) * range + Math.sin(a) * r, isSuper, i * 0.07);
        }
        break;
      case 'dash':
        f.dash = { dir, speed: spec.speed, left: spec.range, dmg: spec.dmg, push: spec.push, hit: new Set() };
        this.on('dash', { f });
        break;
      case 'slash':
        f.slash = { target, spec, x: target.x, z: target.z, time: 0, cutting: false, cuts: 0, sinceCut: 0 };
        this.on('dash', { f });
        break;
      case 'pulse':
        this.on('pulse', { f, spec });
        this.blast(f.x, f.z, spec, f, isSuper);
        break;
      case 'heal':
        f.hp = Math.min(f.maxHp, f.hp + spec.heal);
        f.haste = spec.haste;
        this.on('heal', { f, spec });
        break;
      default:
    }
  }

  inCone(f, e, dir, spec) {
    const dx = e.x - f.x;
    const dz = e.z - f.z;
    const d = Math.hypot(dx, dz);
    const wide = 0.4 + (e.big ?? 0);
    if (d > coneR(spec.range) + (e.big ?? 0)) return false;
    let a = Math.atan2(dz, dx) - dir;
    a = Math.atan2(Math.sin(a), Math.cos(a));
    return Math.abs(a) < spec.angle / 2 + wide / Math.max(0.6, d);
  }

  launch(f, spec, dir, isSuper, silent = false, kind = spec.kind) {
    const shot = {
      owner: f, spec, isSuper, kind, dir,
      x: f.x + Math.cos(dir) * 0.35, z: f.z + Math.sin(dir) * 0.35,
      vx: Math.cos(dir) * spec.speed, vz: Math.sin(dir) * spec.speed,
      r: spec.r, far: 0, bounces: spec.bounces ?? 0, back: false, hit: new Set(), dead: false, age: 0,
      dmg: spec.dmg * this.power(f),
    };
    f.attackTime = Math.min(f.attackTime, 0.05);
    this.shots.push(shot);
    this.on('shot', { shot, silent });
  }

  updateShots(dt) {
    for (const s of this.shots) {
      s.age += dt;
      if (s.back) {
        // boomerang: torna da chi l'ha lanciato
        const dx = s.owner.x - s.x;
        const dz = s.owner.z - s.z;
        const d = Math.hypot(dx, dz);
        if (d < 0.5 || !s.owner.alive || s.age > 4) {
          s.dead = true;
          continue;
        }
        s.vx = (dx / d) * s.spec.speed;
        s.vz = (dz / d) * s.spec.speed;
      }
      const ox = s.x;
      const oz = s.z;
      s.x += s.vx * dt;
      s.z += s.vz * dt;
      s.far += s.spec.speed * dt;
      if (!s.back) this.shotWalls(s, ox, oz);
      if (s.dead) continue;
      for (const e of this.targets) {
        if (!this.foe(s.owner, e) || !e.alive || s.hit.has(e)) continue;
        // le onde sono larghe di lato ma sottili in avanti
        const dx = e.x - s.x;
        const dz = e.z - s.z;
        const reach = s.r + HIT_R + e.big;
        if (dx * dx + dz * dz > reach * reach) continue;
        s.hit.add(e);
        this.hurt(e, s.dmg, s.owner, { spec: s.spec, isSuper: s.isSuper });
        if (s.spec.push) this.push(e, Math.atan2(s.vz, s.vx), s.spec.push);
        if (!s.spec.pierce) {
          this.endShot(s);
          break;
        }
      }
      if (s.dead) continue;
      if (s.far >= s.spec.range && !s.back) {
        if (s.spec.returns) {
          s.back = true;
          s.hit.clear();
        } else this.endShot(s);
      }
    }
    this.shots = this.shots.filter((s) => !s.dead);
  }

  shotWalls(s, ox, oz) {
    const crate = this.crateAt(s.x, s.z);
    if (crate && !s.hit.has(crate)) {
      s.hit.add(crate);
      this.hurtCrate(crate, s.dmg, s.owner);
      if (!s.spec.pierce) {
        this.endShot(s);
        return;
      }
    }
    if (s.spec.breaks) {
      // sfonda muri e cespugli lungo la strada, ma non esce dalla mappa
      if (s.x < 0 || s.z < 0 || s.x > this.size || s.z > this.size) this.endShot(s);
      else this.breakAround(s.x, s.z, s.r);
      return;
    }
    if (!this.isWall(s.x, s.z)) return;
    if (s.bounces > 0) {
      s.bounces -= 1;
      // da che lato ha preso il muro
      if (this.isWall(s.x, oz)) s.vx *= -1;
      if (this.isWall(ox, s.z)) s.vz *= -1;
      if (!this.isWall(s.x, oz) && !this.isWall(ox, s.z)) {
        s.vx *= -1;
        s.vz *= -1;
      }
      s.x = ox;
      s.z = oz;
      s.far = Math.max(0, s.far - 1.5);
      this.on('bounce', { shot: s });
    } else if (s.spec.returns) {
      s.back = true;
      s.hit.clear();
    } else this.endShot(s);
  }

  endShot(s) {
    if (s.dead) return;
    s.dead = true;
    if (s.spec.area) this.blast(s.x, s.z, { ...s.spec, dmg: s.spec.dmg * 0.6 }, s.owner, s.isSuper, s.hit);
    this.on(s.spec.area ? 'explode' : 'shotEnd', { x: s.x, z: s.z, spec: s.spec, kind: s.kind });
  }

  lob(f, spec, x, z, isSuper, wait = 0) {
    x = clamp(x, 0.5, this.size - 0.5);
    z = clamp(z, 0.5, this.size - 0.5);
    const lob = { owner: f, spec, isSuper, kind: spec.kind, x0: f.x, z0: f.z, x1: x, z1: z, t: -wait, time: spec.time, dead: false };
    this.lobs.push(lob);
    this.on('lob', { lob });
  }

  updateLobs(dt) {
    for (const l of this.lobs) {
      l.t += dt;
      if (l.t < l.time) continue;
      l.dead = true;
      this.on('explode', { x: l.x1, z: l.z1, spec: l.spec, kind: l.kind });
      this.blast(l.x1, l.z1, l.spec, l.owner, l.isSuper);
      if (l.spec.puddle) {
        const p = { x: l.x1, z: l.z1, r: l.spec.area, life: l.spec.puddle.life, max: l.spec.puddle.life, dps: l.spec.puddle.dps, owner: l.owner, tick: 0.5 };
        this.puddles.push(p);
        this.on('puddle', { puddle: p });
      }
    }
    this.lobs = this.lobs.filter((l) => !l.dead);
  }

  updatePuddles(dt) {
    for (const p of this.puddles) {
      p.life -= dt;
      p.tick -= dt;
      if (p.tick > 0) continue;
      p.tick += 0.5;
      for (const e of this.targets) {
        if (!this.foe(p.owner, e) || !e.alive || Math.hypot(e.x - p.x, e.z - p.z) > p.r + e.big) continue;
        this.hurt(e, p.dps * 0.5 * this.power(p.owner), p.owner, {});
      }
    }
    this.puddles = this.puddles.filter((p) => p.life > 0);
  }

  // Esplosione: danno a tutti nel raggio (skip: chi è già stato colpito).
  blast(x, z, spec, owner, isSuper, skip = null) {
    for (const e of this.targets) {
      if (!this.foe(owner, e) || !e.alive || skip?.has(e)) continue;
      if (Math.hypot(e.x - x, e.z - z) > blastR(spec.area) + e.big) continue;
      this.hurt(e, spec.dmg * this.power(owner), owner, { spec, isSuper });
      if (spec.push) this.push(e, Math.atan2(e.z - z, e.x - x), spec.push);
    }
    for (const c of this.crates) {
      if (c.alive && !skip?.has(c) && Math.hypot(c.x - x, c.z - z) < blastR(spec.area)) this.hurtCrate(c, spec.dmg * this.power(owner), owner);
    }
    if (spec.breaks) this.breakAround(x, z, spec.area - 0.4);
  }

  breakAround(x, z, r) {
    for (let j = Math.floor(z - r); j <= Math.floor(z + r); j++) {
      for (let i = Math.floor(x - r); i <= Math.floor(x + r); i++) {
        if (i < 0 || j < 0 || i >= this.size || j >= this.size) continue;
        const k = j * this.size + i;
        const t = this.tiles[k];
        if (t !== T.WALL && t !== T.WALL2 && t !== T.BUSH) continue;
        if (Math.hypot(clamp(x, i, i + 1) - x, clamp(z, j, j + 1) - z) > r) continue;
        this.tiles[k] = T.FLOOR;
        this.on('wallBroken', { x: i + 0.5, z: j + 0.5, index: k, type: t });
      }
    }
  }

  // ------------------------------------------------------------------ danni

  hurt(f, amount, by, { spec = null, isSuper = false, cloud = false } = {}) {
    if (!f.alive || this.over) return;
    const dmg = Math.round(amount * Match.prototype.harm.call(this, by, f));
    f.hp -= dmg;
    f.calm = 0;
    if (!cloud) f.reveal = REVEAL;
    if (by) {
      f.lastHitBy = by;
      f.lastHitTime = this.time;
      by.damage += Math.min(dmg, dmg + f.hp);
      // la Super si carica colpendo i nemici (non con i colpi della Super stessa)
      if (!isSuper) this.addCharge(by, dmg);
      f.brain?.onHit(by);
    }
    if (spec?.slow) f.slow = Math.max(f.slow, spec.slow);
    if (spec?.stun) f.stun = Math.max(f.stun, spec.stun);
    this.on('hit', { f, by, dmg, cloud, stun: Boolean(spec?.stun) });
    if (f.hp <= 0) this.kill(f, by);
  }

  addCharge(f, dmg) {
    const before = f.charge;
    f.charge = Math.min(1, f.charge + dmg / this.power(f) / f.kit.superNeed);
    if (before < 1 && f.charge >= 1) this.on('superReady', { f });
  }

  kill(f, by) {
    // morto nella nube subito dopo essere stato colpito: l'eliminazione è di chi l'ha colpito
    const killer = by ?? (f.lastHitBy?.alive && this.time - f.lastHitTime < 5 ? f.lastHitBy : null);
    f.place = this.aliveCount;
    f.alive = false;
    f.hp = 0;
    f.dash = f.slash = null;
    f.deathTime = this.time;
    if (killer) killer.kills += 1;
    // lascia per terra i suoi cubi (più uno)
    const n = Math.min(8, f.cubes + 1);
    for (let i = 0; i < n; i++) this.dropCube(f.x, f.z, i, n);
    this.on('death', { f, by: killer });
    const alive = this.fighters.filter((e) => e.alive);
    if (alive.length <= 1) {
      this.over = true;
      if (alive[0]) alive[0].place = 1;
      this.on('end', { winner: alive[0] ?? null });
    }
  }

  hurtCrate(c, amount, by) {
    if (!c.alive) return;
    const dmg = Math.round(amount);
    c.hp -= dmg;
    c.shake = 0.25;
    this.on('crateHit', { crate: c, dmg, by });
    if (c.hp > 0) return;
    c.alive = false;
    this.dropCube(c.x, c.z);
    this.on('crateBroken', { crate: c });
  }

  dropCube(x, z, i = 0, n = 1) {
    const a = this.rng() * Math.PI * 2 + (i / n) * Math.PI * 2;
    const r = n > 1 ? 0.8 : 0;
    let tx = x + Math.cos(a) * r;
    let tz = z + Math.sin(a) * r;
    if (this.blocked(tx, tz)) [tx, tz] = [x, z];
    this.cubes.push({ x: tx, z: tz, x0: x, z0: z, born: this.time, taken: false });
  }

  pickCubes() {
    let any = false;
    for (const c of this.cubes) {
      if (this.time - c.born < 0.35) continue;
      for (const f of this.pickers) {
        if (!f.alive || Math.hypot(f.x - c.x, f.z - c.z) > 0.85) continue;
        c.taken = true;
        any = true;
        this.gainCube(f);
        this.on('cube', { f, cube: c });
        break;
      }
    }
    if (any) this.cubes = this.cubes.filter((c) => !c.taken);
  }

  gainCube(f) {
    f.cubes += 1;
    f.maxHp += CUBE_HP;
    if (f.alive) f.hp += CUBE_HP;
  }

  // ------------------------------------------------------------------ mira automatica (tocco veloce)

  // Il bersaglio più vicino che si vede: prima i nemici, poi le casse. { dir, dist } o null.
  autoAim(f, spec) {
    const range = (spec.range ?? 4) + 1;
    let best = null;
    for (const e of this.targets) {
      if (!this.foe(f, e) || !this.canSee(f, e)) continue;
      const d = Math.hypot(e.x - f.x, e.z - f.z) - e.big;
      // chi è dietro un muro viene dopo gli altri
      const score = d + (spec.type === 'lob' || spec.type === 'rain' || this.clearShot(f.x, f.z, e.x, e.z) ? 0 : 6);
      if (d <= range && (!best || score < best.score)) best = { e, d, score };
    }
    if (best) return this.lead(f, best.e, spec);
    for (const c of this.crates) {
      const d = Math.hypot(c.x - f.x, c.z - f.z);
      if (c.alive && d <= range && (!best || d < best.d)) best = { e: c, d };
    }
    return best ? { dir: Math.atan2(best.e.z - f.z, best.e.x - f.x), dist: best.d, target: best.e } : null;
  }

  // La Super col tocco veloce: il nemico più vicino tra quelli a tiro, mai le casse. Prima i personaggi, poi torri e
  // castello. Chi è dietro un muro conta solo se la Super ci arriva lo stesso. null = nessuno: la Super resta carica.
  superAim(f) {
    const spec = f.kit.super;
    if (spec.type === 'heal') return { dir: f.dir, dist: 0 };
    const over = spec.breaks || spec.bounces || ['lob', 'rain', 'pulse'].includes(spec.type);
    const reach = Math.max(spec.range ?? 0, spec.reach ?? 0, spec.type === 'pulse' ? spec.area : 0) + (spec.area && spec.range ? spec.area * 0.6 : 0.2);
    let best = null;
    let low = Infinity;
    for (const e of this.targets) {
      if (!this.foe(f, e) || !this.canSee(f, e) || e.shield > 0) continue;
      const d = Math.hypot(e.x - f.x, e.z - f.z) - e.big;
      if (d > reach || (!over && !this.clearShot(f.x, f.z, e.x, e.z))) continue;
      const score = d + (e.structure ? 100 : 0);
      if (score < low) [best, low] = [e, score];
    }
    return best && this.lead(f, best, spec);
  }

  // Mira dove il bersaglio sarà quando arriva il colpo.
  lead(f, e, spec, amount = 0.85) {
    const d = Math.hypot(e.x - f.x, e.z - f.z);
    const t = (spec.time ?? d / (spec.speed ?? 60)) * amount;
    const x = e.x + (e.vx ?? 0) * t;
    const z = e.z + (e.vz ?? 0) * t;
    return { dir: Math.atan2(z - f.z, x - f.x), dist: Math.hypot(x - f.x, z - f.z), target: e };
  }
}
