// Ayo Battle: i personaggi guidati dal computer. Vedono solo quello che vedrebbe un giocatore (chi è nei
// cespugli no: Match.canSee) e ogni frazione di secondo scelgono cosa fare, in quest'ordine:
// uscire dalla nube, scappare se hanno poca vita, combattere, prendere i cubi, rompere una cassa, girare
// (volentieri tra i cespugli). `skill` (0-1) decide mira, riflessi e prudenza.
import { SIZE, T } from './map.js';

const SIGHT = 10.5; // più lontano di così non si accorgono di nessuno
const PEACE = 50; // nei primi secondi pensano soprattutto alle casse e non inseguono nessuno
const MAX_ON_PLAYER = 2; // quanti insieme possono puntare Ayo da lontano

const from = new Int32Array(SIZE * SIZE);
const queue = new Int32Array(SIZE * SIZE);
const NEXT = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];

export class BotBrain {
  constructor(match, f) {
    this.m = match;
    this.f = f;
    this.skill = f.skill ?? 0.6;
    this.thinkIn = 0.2 + match.rng() * 0.4;
    this.goal = null; // dove andare
    this.way = null; // prossimo punto della strada
    this.target = null; // nemico puntato
    this.crate = null;
    this.mode = 'roam';
    this.strafe = match.rng() < 0.5 ? 1 : -1;
    this.strafeIn = 1;
    this.react = 0; // riflessi: quanto manca prima di poter sparare a chi si è appena visto
    this.roamIn = 0;
    this.angry = 0;
    this.stuck = 0;
    this.lastX = f.x;
    this.lastZ = f.z;
  }

  // Colpito da qualcuno: se non sta già combattendo si gira contro di lui.
  onHit(by) {
    this.angry = 3;
    if (!this.target || !this.m.canSee(this.f, this.target)) this.setTarget(by);
  }

  setTarget(e) {
    if (this.target === e) return;
    this.target = e;
    this.react = 0.55 - this.skill * 0.35 + this.m.rng() * 0.15;
  }

  update(dt) {
    this.react -= dt;
    this.roamIn -= dt;
    this.angry -= dt;
    this.strafeIn -= dt;
    this.thinkIn -= dt;
    if (this.strafeIn <= 0) {
      this.strafeIn = 0.5 + this.m.rng() * 1.1;
      this.strafe = this.m.rng() < 0.5 ? 1 : -1;
    }
    if (this.thinkIn <= 0) {
      this.thinkIn = 0.16 + this.m.rng() * 0.14;
      this.think();
      this.checkStuck();
    }
    this.steer();
    this.shoot();
  }

  // ------------------------------------------------------------------ decisioni

  think() {
    const { m, f } = this;
    const hp = f.hp / f.maxHp;
    this.setTarget(this.chooseTarget());
    const t = this.target;
    const d = t ? Math.hypot(t.x - f.x, t.z - f.z) : Infinity;
    const range = f.kit.attack.range;

    // fuori (o quasi) dalla zona sicura: prima di tutto si rientra
    if (!m.inZone(f.x, f.z, 1.6)) {
      this.mode = 'zone';
      this.goTo(...this.safePoint());
      return;
    }
    const scared = hp < 0.5 - (t ? Math.max(0, 0.25 - t.hp / t.maxHp) : 0) && f.charge < 1;
    if (t && scared && d < 9 && this.skill > 0.25 && m.aliveCount > 2) {
      this.mode = 'flee';
      if (this.roamIn <= 0 || !this.goal) {
        this.roamIn = 0.7;
        this.goTo(...this.fleePoint(t));
      }
      return;
    }
    const cube = this.nearest(m.cubes, 9);
    if (cube && (!t || Math.hypot(cube.x - f.x, cube.z - f.z) < d * 0.8)) {
      this.mode = 'cube';
      this.goTo(cube.x, cube.z);
      return;
    }
    // si combatte se conviene: a tiro, arrabbiati, più forti, o in pochi
    const strong = t && f.hp * m.power(f) > t.hp * m.power(t) * 0.8;
    const early = m.time < PEACE && m.aliveCount > 5;
    if (t && (d < Math.min(range, early ? 5.5 : 99) || this.angry > 0 || (strong && !early) || m.aliveCount <= 4)) {
      this.mode = 'fight';
      const lob = f.kit.attack.type === 'lob' || f.kit.attack.type === 'rain';
      if (d > range * 0.85 || (!lob && !m.clearShot(f.x, f.z, t.x, t.z))) this.goTo(t.x, t.z);
      else this.goal = null;
      return;
    }
    if (hp > 0.5 && m.time < 110) {
      const crate = this.crate?.alive && m.inZone(this.crate.x, this.crate.z, 2) ? this.crate
        : this.nearest(m.crates.filter((c) => c.alive && m.inZone(c.x, c.z, 2)), 13);
      if (crate) {
        this.mode = 'crate';
        this.crate = crate;
        const near = Math.hypot(crate.x - f.x, crate.z - f.z) < range * 0.7;
        if (near && m.clearShot(f.x, f.z, crate.x, crate.z, crate)) this.goal = null;
        else this.goTo(crate.x, crate.z, true);
        return;
      }
    }
    this.mode = 'roam';
    if (this.roamIn <= 0 || !this.goal || !m.inZone(this.goal.x, this.goal.z, 2)) {
      this.roamIn = 2.5 + m.rng() * 4;
      this.goTo(...this.roamPoint());
    }
  }

  chooseTarget() {
    const { m, f } = this;
    let best = null;
    let bestScore = Infinity;
    for (const e of m.fighters) {
      if (!m.foe(f, e) || !m.canSee(f, e)) continue;
      const d = Math.hypot(e.x - f.x, e.z - f.z);
      if (d > SIGHT) continue;
      let score = d + (e.hp / e.maxHp) * 3 - (e === this.target ? 1.5 : 0);
      // non tutti addosso ad Ayo
      if (e.isPlayer && d > 4) {
        const others = m.fighters.filter((o) => o.alive && o !== f && o.brain?.target === e).length;
        if (others >= MAX_ON_PLAYER) score += 8;
      }
      if (score < bestScore) {
        bestScore = score;
        best = e;
      }
    }
    return best;
  }

  nearest(list, max) {
    const { f, m } = this;
    let best = null;
    let bestD = max;
    for (const c of list) {
      const d = Math.hypot(c.x - f.x, c.z - f.z);
      if (d < bestD && m.inZone(c.x, c.z, 1)) {
        bestD = d;
        best = c;
      }
    }
    return best;
  }

  // Il punto sicuro più vicino, un po' dentro la zona.
  safePoint() {
    const { m, f } = this;
    const z = m.zone;
    const inX = Math.min(4, (z.x1 - z.x0) / 2);
    const inZ = Math.min(4, (z.z1 - z.z0) / 2);
    const x = Math.max(z.x0 + inX, Math.min(z.x1 - inX, f.x));
    const y = Math.max(z.z0 + inZ, Math.min(z.z1 - inZ, f.z));
    return this.freeNear(x, y);
  }

  // Via dal nemico: tra vari punti intorno, quello più lontano da tutti (meglio se in un cespuglio).
  fleePoint(enemy) {
    const { m, f } = this;
    let best = [f.x, f.z];
    let bestScore = -Infinity;
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const r = 4 + m.rng() * 3;
      const x = f.x + Math.cos(a) * r;
      const z = f.z + Math.sin(a) * r;
      if (m.blocked(x, z) || !m.inZone(x, z, 1.5)) continue;
      let score = Math.hypot(x - enemy.x, z - enemy.z) * 1.5;
      for (const e of m.fighters) {
        if (m.foe(f, e) && e !== enemy && m.canSee(f, e)) score += Math.min(8, Math.hypot(x - e.x, z - e.z)) * 0.5;
      }
      if (m.tile(x, z) === T.BUSH) score += 3;
      if (!m.clearShot(enemy.x, enemy.z, x, z)) score += 2.5;
      if (score > bestScore) {
        bestScore = score;
        best = [x, z];
      }
    }
    return best;
  }

  roamPoint() {
    const { m, f } = this;
    const z = m.zone;
    let best = null;
    for (let i = 0; i < 14; i++) {
      const x = z.x0 + 2 + m.rng() * Math.max(0, z.x1 - z.x0 - 4);
      const y = z.z0 + 2 + m.rng() * Math.max(0, z.z1 - z.z0 - 4);
      if (m.blocked(x, y)) continue;
      const d = Math.hypot(x - f.x, y - f.z);
      const score = -Math.abs(d - 9) + (m.tile(x, y) === T.BUSH ? 5 : 0) + m.rng() * 4;
      if (!best || score > best.score) best = { x, y, score };
    }
    return best ? [best.x, best.y] : this.safePoint();
  }

  freeNear(x, z) {
    const { m } = this;
    for (let r = 0; r < 5; r++) {
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const px = x + Math.cos(a) * r;
        const pz = z + Math.sin(a) * r;
        if (!m.blocked(px, pz)) return [px, pz];
        if (!r) break;
      }
    }
    return [x, z];
  }

  // ------------------------------------------------------------------ strada

  // Verso (x, z) passando intorno ai muri: strada più corta sulla griglia, e si punta al punto più lontano
  // raggiungibile in linea retta. near: basta arrivare accanto (casse).
  goTo(x, z, near = false) {
    const { m, f } = this;
    this.goal = { x, z };
    if (m.flies(f)) {
      this.way = { x, z }; // dritto, sopra a tutto
      return;
    }
    const sx = Math.floor(f.x);
    const sz = Math.floor(f.z);
    const gx = Math.floor(x);
    const gz = Math.floor(z);
    const goal = gz * SIZE + gx;
    const start = sz * SIZE + sx;
    if (start === goal) {
      this.way = { x, z };
      return;
    }
    from.fill(-1);
    from[start] = start;
    let head = 0;
    let tail = 0;
    queue[tail++] = start;
    let found = -1;
    const avoidCloud = m.cloudHurts(f) && m.inZone(f.x, f.z, 0.5);
    const free = (i, j) => i >= 0 && j >= 0 && i < SIZE && j < SIZE && !m.blocked(i + 0.5, j + 0.5, f);
    while (head < tail && found < 0) {
      const k = queue[head++];
      const cx = k % SIZE;
      const cz = (k - cx) / SIZE;
      for (const [dx, dz] of NEXT) {
        const i = cx + dx;
        const j = cz + dz;
        const n = j * SIZE + i;
        if (n === goal && (near || free(i, j))) {
          found = near ? k : n;
          if (!near) from[n] = k;
          break;
        }
        if (!free(i, j) || from[n] >= 0) continue;
        if (dx && dz && (!free(cx + dx, cz) || !free(cx, cz + dz))) continue;
        if (avoidCloud && !m.inZone(i + 0.5, j + 0.5)) continue;
        from[n] = k;
        queue[tail++] = n;
      }
    }
    if (found < 0) {
      this.way = { x, z };
      return;
    }
    const path = [];
    for (let k = found; k !== start; k = from[k]) path.push(k);
    path.reverse();
    let way = null;
    for (const k of path.slice(0, 14)) {
      const px = (k % SIZE) + 0.5;
      const pz = Math.floor(k / SIZE) + 0.5;
      if (way && !this.walkable(px, pz)) break;
      way = { x: px, z: pz };
    }
    this.way = way ?? { x, z };
  }

  // Si può andare dritti fino a (x, z) senza toccare muri coi fianchi?
  walkable(x, z) {
    const { m, f } = this;
    const dx = x - f.x;
    const dz = z - f.z;
    const d = Math.hypot(dx, dz) || 1;
    const nx = (-dz / d) * 0.4;
    const nz = (dx / d) * 0.4;
    for (let s = 0.3; s < d; s += 0.3) {
      const px = f.x + (dx * s) / d;
      const pz = f.z + (dz * s) / d;
      if (m.blocked(px + nx, pz + nz, f) || m.blocked(px - nx, pz - nz, f)) return false;
    }
    return true;
  }

  checkStuck() {
    const { f } = this;
    const moved = Math.hypot(f.x - this.lastX, f.z - this.lastZ);
    this.lastX = f.x;
    this.lastZ = f.z;
    this.stuck = moved < 0.12 && Math.hypot(f.moveX, f.moveZ) > 0.3 ? this.stuck + 1 : 0;
    if (this.stuck > 4) {
      this.stuck = 0;
      this.roamIn = 0;
      this.strafe *= -1;
      this.goal = null;
      this.way = { x: Math.floor(f.x) + 0.5, z: Math.floor(f.z) + 0.5 };
    }
  }

  steer() {
    const { f, m, target: t } = this;
    let x = 0;
    let z = 0;
    if (this.goal && this.way) {
      x = this.way.x - f.x;
      z = this.way.z - f.z;
      const d = Math.hypot(x, z);
      if (d < 0.25) {
        this.thinkIn = Math.min(this.thinkIn, 0.03);
        if (Math.hypot(this.goal.x - f.x, this.goal.z - f.z) < 0.6) this.goal = null;
      }
      if (d > 0.05) {
        x /= d;
        z /= d;
      }
    } else if (this.mode === 'fight' && t) {
      // a tiro: gira intorno al nemico tenendo la distanza giusta per il suo attacco
      const dx = t.x - f.x;
      const dz = t.z - f.z;
      const d = Math.hypot(dx, dz) || 1;
      const want = f.kit.attack.range * (f.ammo < 1 ? 0.95 : 0.68);
      const k = Math.max(-1, Math.min(1, (d - want) / 1.5));
      x = (dx / d) * k + (-dz / d) * this.strafe * 0.8;
      z = (dz / d) * k + (dx / d) * this.strafe * 0.8;
      if (m.blocked(f.x + x * 0.8, f.z + z * 0.8, f) || !m.inZone(f.x + x, f.z + z, 0.5)) this.strafe *= -1;
    }
    f.moveX = x;
    f.moveZ = z;
  }

  // ------------------------------------------------------------------ mira e fuoco

  shoot() {
    const { m, f } = this;
    if (f.cooldown > 0) return;
    const t = this.target;
    if (t && this.react <= 0 && m.canSee(f, t)) {
      const d = Math.hypot(t.x - f.x, t.z - f.z) - t.big;
      if (m.canSuper(f) && this.wantsSuper(d, t)) {
        const a = this.aim(t, f.kit.super);
        m.useSuper(f, a.dir, a.dist);
        return;
      }
      const spec = f.kit.attack;
      if (!m.canAttack(f) || d > spec.range * 0.98) return;
      const over = spec.type === 'lob' || spec.type === 'rain';
      if (!over && !m.clearShot(f.x, f.z, t.x, t.z)) return;
      // da lontano non spreca l'ultimo colpo
      if (d > spec.range * 0.75 && f.ammo < 2 && this.skill > 0.4) return;
      const a = this.aim(t, spec);
      m.attack(f, a.dir, a.dist);
      f.cooldown = Math.max(f.cooldown, 0.5 + (1 - this.skill) * 0.7 + m.rng() * 0.3);
      return;
    }
    const c = this.crate;
    if (this.mode === 'crate' && c?.alive && !this.goal && f.ammo > 1.2) {
      const spec = f.kit.attack;
      if (!m.canAttack(f)) return;
      m.attack(f, Math.atan2(c.z - f.z, c.x - f.x), Math.hypot(c.x - f.x, c.z - f.z));
      f.cooldown = Math.max(f.cooldown, 0.6);
    }
  }

  aim(t, spec) {
    const { m, f } = this;
    const a = m.lead(f, t, spec, 0.3 + this.skill * 0.6);
    const error = (m.rng() + m.rng() - 1) * (0.34 - this.skill * 0.24);
    return { dir: a.dir + error, dist: a.dist + error * 2 };
  }

  wantsSuper(d, t) {
    const { m, f } = this;
    const s = f.kit.super;
    if (s.type === 'heal') return f.hp < f.maxHp * 0.5;
    if (s.type === 'pulse') return d < s.area * 0.85;
    if (d > (s.reach ?? s.range) * 0.85) return false;
    if (s.type === 'dash') return t.hp < f.hp && m.clearShot(f.x, f.z, t.x, t.z);
    return s.breaks || s.type === 'lob' || s.type === 'rain' || m.clearShot(f.x, f.z, t.x, t.z);
  }
}
