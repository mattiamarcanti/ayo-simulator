// Ayo Battle: i personaggi guidati dal computer. Vedono solo quello che vedrebbe un giocatore (chi è nei
// cespugli no: Match.canSee) e ogni frazione di secondo scelgono cosa fare, in quest'ordine:
// uscire dalla nube, scappare da uno scontro perso, prendere i cubi, nascondersi a recuperare vita, combattere,
// inseguire chi è appena sparito, rompere una cassa, girare (volentieri tra i cespugli).
// `skill` (0-1) decide mira, riflessi e quante volte si accorgono di un colpo in arrivo.
//
// In più, in tutte le modalità:
// - schivano (danger): si spostano di lato dai colpi, escono dal cerchio di un lancio e dalle pozze. Non sempre
//   (notices) e mai subito: un colpo da vicino arriva prima di loro.
// - tengono la distanza giusta (spacing): chi tira più lontano dell'avversario resta fuori dal suo raggio, chi ha i
//   colpi scarichi si allontana, chi ha un attacco largo si avvicina.
// - fanno i conti (odds): chi dei due cadrebbe prima? E non sprecano la Super su chi sta già per cadere.
import { T } from './map.js';

const SIGHT = 10.5; // più lontano di così non si accorgono di nessuno
const PEACE = 50; // nei primi secondi pensano soprattutto alle casse e non inseguono nessuno
const MAX_ON_PLAYER = 2; // quanti insieme possono puntare Ayo da lontano

let from = new Int32Array(48 * 48); // si allarga con le mappe più grandi
let queue = new Int32Array(48 * 48);
// Direzioni provate quando quella giusta è chiusa, dalla più vicina.
const TURNS = [0, 0.6, -0.6, 1.2, -1.2, 1.8, -1.8, 2.5, -2.5];
const LOB_NOTICE = 0.5; // dei lanci si accorgono meno: se no chi lancia a parabola (Lello, Tota) non prenderebbe mai nessuno
const WIDE = ['spread', 'cone', 'wave', 'pulse']; // attacchi che da vicino rendono di più
const isOver = (type) => type === 'lob' || type === 'rain'; // passano sopra i muri

// Danni di un attacco che va quasi tutto a segno.
const damageOf = (spec) => (spec.dmg ?? 0) * (WIDE.includes(spec.type) || spec.n > 4 ? Math.min(spec.n ?? 1, 3) : spec.n ?? 1) * (spec.returns ? 1.4 : 1);
const reachOf = (spec) => (spec.range ?? 0) + (isOver(spec.type) ? spec.area * 0.5 : 0);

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
    this.path = []; // tutta la strada (goTo)
    this.noticed = new Map(); // chi ha tirato -> se ne è accorto?
    this.seen = null; // dove ha visto l'ultima volta chi puntava: { e, x, z, time }
    this.resting = false;
  }

  // Colpito da qualcuno: se non sta già combattendo si gira contro di lui.
  onHit(by) {
    this.angry = 3;
    if (!this.target || !this.m.canSee(this.f, this.target)) this.setTarget(by);
  }

  setTarget(e) {
    if (this.target === e) return;
    this.target = e;
    this.react = 0.5 - this.skill * 0.36 + this.m.rng() * 0.12;
  }

  // ------------------------------------------------------------------ conti

  // Danni veri di un attacco a t.
  bite(t, spec = this.f.kit.attack, by = this.f) {
    return damageOf(spec) * this.m.power(by) * this.m.harm(by, t);
  }

  // Chi vince lo scontro con t? Sopra 1 lui, sotto 1 l'altro: rapporto tra quanto resisterebbero i due.
  odds(t) {
    const { f } = this;
    const time = (a, b) => {
      const burst = a.charge >= 1 && a.kit.super.dmg ? this.bite(b, a.kit.super, a) * 0.7 : 0;
      return Math.max(0.05, b.hp - burst - this.bite(b, a.kit.attack, a) * Math.max(0, a.ammo - 1) * 0.5) / (this.bite(b, a.kit.attack, a) / a.kit.reload);
    };
    return time(t, f) / time(f, t);
  }

  // Nemici che si vedono entro r da un punto.
  foesNear(x, z, r) {
    const { m, f } = this;
    let n = 0;
    for (const e of m.fighters) if (m.foe(f, e) && m.canSee(f, e) && Math.hypot(e.x - x, e.z - z) < r) n += 1;
    return n;
  }

  // Ricorda dov'era chi stava puntando, per inseguirlo se sparisce in un cespuglio.
  remember() {
    const { m, f, target: t } = this;
    if (t && !t.structure && m.canSee(f, t)) this.seen = { e: t, x: t.x + t.vx * 0.3, z: t.z + t.vz * 0.3, time: m.time };
    else if (this.seen && (!this.seen.e.alive || m.time - this.seen.time > 3)) this.seen = null;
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
      this.remember();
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
    // si scappa quando lo scontro è perso, o se arrivano in due: non quando all'altro basta un colpo
    const odds = t ? this.odds(t) : 1;
    const finish = t && t.hp <= this.bite(t) && f.ammo >= 1 && d < range;
    const crowd = t ? this.foesNear(f.x, f.z, 7) : 0;
    const scared = t && !finish && ((odds < 0.7 && hp < 0.75) || (hp < 0.3 && odds < 1.6) || (crowd > 1 && hp < 0.55));
    if (scared && d < 9 && m.aliveCount > 2) {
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
    // ferito e nessuno vicino: fermo in un cespuglio finché la vita torna
    this.resting = (hp < 0.55 || (this.resting && hp < 0.9)) && d > 7.5 && m.aliveCount > 2;
    if (this.resting) {
      this.mode = 'rest';
      const bush = this.hideout();
      if (bush && Math.hypot(bush[0] - f.x, bush[1] - f.z) > 0.6) this.goTo(...bush);
      else this.goal = null;
      return;
    }
    // si combatte se conviene: a tiro, arrabbiati, più forti, o in pochi
    const strong = t && odds > 1.1;
    const early = m.time < PEACE && m.aliveCount > 5;
    if (t && (d < Math.min(range, early ? 5.5 : 99) || this.angry > 0 || (strong && !early) || m.aliveCount <= 4)) {
      this.mode = 'fight';
      this.approach(t, d);
      return;
    }
    // sparito da poco: si va a vedere dov'era
    if (!t && this.seen && !early && hp > 0.5 && m.inZone(this.seen.x, this.seen.z, 1)) {
      this.mode = 'hunt';
      this.goTo(this.seen.x, this.seen.z);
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

  // Verso t finché non è a tiro; poi ci si muove attorno (steer).
  approach(t, d) {
    const { m, f } = this;
    const { attack } = f.kit;
    if (d - t.big > attack.range * 0.88 || (!isOver(attack.type) && !m.clearShot(f.x, f.z, t.x, t.z))) this.goTo(t.x, t.z, Boolean(t.structure));
    else this.goal = null;
  }

  // Il cespuglio più vicino entro 6 caselle, lontano dai nemici che si vedono. null = si resta qui.
  hideout() {
    const { m, f } = this;
    if (f.inBush) return null;
    let best = null;
    let low = Infinity;
    for (let z = Math.floor(f.z) - 6; z <= f.z + 6; z++) {
      for (let x = Math.floor(f.x) - 6; x <= f.x + 6; x++) {
        if (m.tile(x, z) !== T.BUSH || !m.inZone(x, z, 2)) continue;
        const d = Math.hypot(x + 0.5 - f.x, z + 0.5 - f.z);
        if (d < low && !this.foesNear(x, z, 6)) [best, low] = [[x + 0.5, z + 0.5], d];
      }
    }
    return best;
  }

  // Quanto conviene puntare e, oltre alla distanza: meno è meglio. Chi cade con i colpi che si hanno, chi è stordito.
  appeal(e) {
    const { f } = this;
    return (e.hp / e.maxHp) * 3 - (e === this.target ? 1.5 : 0) - (e.hp <= this.bite(e) * Math.floor(f.ammo) ? 2.5 : 0) - (e.stun > 0.2 ? 1.5 : 0);
  }

  chooseTarget() {
    const { m, f } = this;
    let best = null;
    let bestScore = Infinity;
    for (const e of m.fighters) {
      if (!m.foe(f, e) || !m.canSee(f, e)) continue;
      const d = Math.hypot(e.x - f.x, e.z - f.z);
      if (d > SIGHT) continue;
      let score = d + this.appeal(e);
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
  // raggiungibile in linea retta. near: basta arrivare accanto (casse). false: da qui non ci si arriva.
  goTo(x, z, near = false) {
    const { m, f } = this;
    const { size } = m;
    this.goal = { x, z };
    this.path = [];
    if (m.flies(f)) {
      this.way = { x, z }; // dritto, sopra a tutto
      return true;
    }
    const sx = Math.floor(f.x);
    const sz = Math.floor(f.z);
    const gx = Math.floor(x);
    const gz = Math.floor(z);
    const goal = gz * size + gx;
    const start = sz * size + sx;
    if (start === goal) {
      this.way = { x, z };
      return true;
    }
    if (from.length < size * size) [from, queue] = [new Int32Array(size * size), new Int32Array(size * size)];
    from.fill(-1);
    from[start] = start;
    let head = 0;
    let tail = 0;
    queue[tail++] = start;
    let found = -1;
    const avoidCloud = m.cloudHurts(f) && m.inZone(f.x, f.z, 0.5);
    const free = (i, j) => i >= 0 && j >= 0 && i < size && j < size && !m.blocked(i + 0.5, j + 0.5, f);
    while (head < tail && found < 0) {
      const k = queue[head++];
      const cx = k % size;
      const cz = (k - cx) / size;
      for (const [dx, dz] of NEXT) {
        const i = cx + dx;
        const j = cz + dz;
        const n = j * size + i;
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
      return false;
    }
    const path = [];
    for (let k = found; k !== start; k = from[k]) path.push(k);
    path.reverse();
    this.path = path.map((k) => ({ x: (k % size) + 0.5, z: Math.floor(k / size) + 0.5 }));
    let way = null;
    for (const k of path.slice(0, 14)) {
      const px = (k % size) + 0.5;
      const pz = Math.floor(k / size) + 0.5;
      if (way && !this.walkable(px, pz)) break;
      way = { x: px, z: pz };
    }
    this.way = way ?? { x, z };
    return true;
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
      const k = Math.max(-1, Math.min(1, (d - t.big - this.spacing(t)) / 1.2));
      x = (dx / d) * k + (-dz / d) * this.strafe * 0.8;
      z = (dz / d) * k + (dx / d) * this.strafe * 0.8;
      if (!this.free(x, z)) {
        this.strafe *= -1;
        [x, z] = this.turn(x, z);
      }
    }
    // un colpo in arrivo viene prima di tutto
    const away = this.danger();
    if (away) [x, z] = this.turn(away.x + x * 0.35, away.z + z * 0.35);
    f.moveX = x;
    f.moveZ = z;
  }

  // A che distanza stare da t.
  spacing(t) {
    const { f } = this;
    const { attack } = f.kit;
    const mine = attack.range;
    if (t.structure) return Math.min(mine * 0.82, t.range - t.big - 0.9); // dentro il suo cerchio: da fuori non la si colpisce
    let want = mine * (WIDE.includes(attack.type) ? 0.5 : 0.68);
    if (t.stun > 0 || t.ammo < 1) return want * 0.85; // non può rispondere: sotto
    const other = reachOf(t.kit.attack);
    if (mine > other + 0.7) want = Math.max(want, Math.min(mine * 0.92, other + 0.8));
    if (f.ammo < 1) want = Math.max(want, Math.min(mine, other) * 0.98);
    if (f.hp < f.maxHp * 0.35) want = Math.max(want, mine * 0.9);
    return want;
  }

  // Si può fare un passo da quella parte? `avoid`: posti da cui il computer sta alla larga (le torri, teamBots.js).
  free(x, z) {
    const { m, f } = this;
    const d = Math.hypot(x, z) || 1;
    const px = f.x + (x / d) * 0.75;
    const pz = f.z + (z / d) * 0.75;
    if (m.blocked(px, pz, f) || (m.cloudHurts(f) && !m.inZone(px, pz, 0.4))) return false;
    return !this.avoid(px, pz);
  }

  avoid() {
    return false;
  }

  // La direzione libera più vicina a quella voluta, lunga 1.
  turn(x, z) {
    const a = Math.atan2(z, x);
    for (const t of TURNS) {
      const b = a + t * this.strafe;
      if (this.free(Math.cos(b), Math.sin(b))) return [Math.cos(b), Math.sin(b)];
    }
    return [Math.cos(a), Math.sin(a)];
  }

  // ------------------------------------------------------------------ schivare

  // Si è accorto del colpo di `owner`? Si decide una volta per attacco, e ci vuole un attimo per reagire.
  notices(owner, chance = 1) {
    const { m } = this;
    let n = this.noticed.get(owner);
    if (!n || m.time - n.time > 0.9) {
      n = { time: m.time, ok: m.rng() < (0.12 + this.skill * 0.72) * chance, at: m.time + 0.3 - this.skill * 0.2 + m.rng() * 0.1 };
      this.noticed.set(owner, n);
    }
    return n.ok && m.time >= n.at;
  }

  // Da che parte spostarsi per non farsi colpire: { x, z }, o null se non c'è pericolo.
  danger() {
    const { m, f } = this;
    let x = 0;
    let z = 0;
    for (const s of m.shots) {
      if (s.dead || !m.foe(s.owner, f) || s.hit.has(f)) continue;
      const v = Math.hypot(s.vx, s.vz) || 1;
      const rx = f.x - s.x;
      const rz = f.z - s.z;
      const along = (rx * s.vx + rz * s.vz) / v;
      if (along < 0 || along > 8 || (!s.back && along > s.spec.range - s.far + 0.6)) continue;
      const side = (rz * s.vx - rx * s.vz) / v; // da che parte della traiettoria si trova, e quanto lontano
      if (Math.abs(side) > s.r + 0.75 + f.big) continue;
      if (!this.notices(s.owner) || (!s.spec.breaks && !s.back && !m.clearShot(s.x, s.z, f.x, f.z))) continue;
      const k = (Math.abs(side) < 0.12 ? this.strafe : Math.sign(side)) * (1.2 - along / 9);
      x -= (s.vz / v) * k;
      z += (s.vx / v) * k;
    }
    const leave = (cx, cz, r, k) => {
      const dx = f.x - cx;
      const dz = f.z - cz;
      const d = Math.hypot(dx, dz);
      if (d > r) return;
      if (d < 0.2) {
        const a = Math.atan2(f.vz, f.vx);
        x += Math.cos(a) * k;
        z += Math.sin(a) * k;
        return;
      }
      x += (dx / d) * k;
      z += (dz / d) * k;
    };
    for (const l of m.lobs) {
      if (!m.foe(l.owner, f) || l.time - l.t > 1.2) continue;
      const r = l.spec.area + 0.65 + f.big;
      if (Math.hypot(f.x - l.x1, f.z - l.z1) < r && this.notices(l.owner, LOB_NOTICE)) leave(l.x1, l.z1, r, 1);
    }
    for (const p of m.puddles) if (m.foe(p.owner, f)) leave(p.x, p.z, p.r + 0.3, 0.8);
    return Math.hypot(x, z) > 0.15 ? { x, z } : null;
  }

  // ------------------------------------------------------------------ mira e fuoco

  shoot() {
    const { m, f } = this;
    if (f.cooldown > 0) return;
    const t = this.target;
    if (t && this.react <= 0 && m.canSee(f, t) && !(t.shield > 0)) {
      const d = Math.hypot(t.x - f.x, t.z - f.z) - t.big;
      if (m.canSuper(f) && this.wantsSuper(d, t)) {
        const a = this.aim(t, f.kit.super);
        m.useSuper(f, a.dir, a.dist);
        return;
      }
      const spec = f.kit.attack;
      if (!m.canAttack(f) || d > spec.range * 0.98) return;
      if (!isOver(spec.type) && !m.clearShot(f.x, f.z, t.x, t.z)) return;
      // l'ultimo colpo non si spreca da lontano, a meno che basti
      const finish = t.hp <= this.bite(t) * 1.1;
      if (!finish && d > spec.range * 0.75 && f.ammo < 2 && this.skill > 0.4) return;
      const a = this.aim(t, spec);
      m.attack(f, a.dir, a.dist);
      // chi sta per cadere o è stordito si finisce in fretta
      f.cooldown = Math.max(f.cooldown, finish || t.stun > 0.3 ? 0.42 : 0.42 + (1 - this.skill) * 0.7 + m.rng() * 0.25);
      return;
    }
    // sparito in un cespuglio un attimo fa: un colpo lì dentro
    const { seen } = this;
    if (!t && seen && this.skill > 0.45 && m.time - seen.time < 1.3 && f.ammo >= 2 && m.canAttack(f) && m.tile(seen.x, seen.z) === T.BUSH) {
      const d = Math.hypot(seen.x - f.x, seen.z - f.z);
      if (d < f.kit.attack.range && (isOver(f.kit.attack.type) || m.clearShot(f.x, f.z, seen.x, seen.z))) {
        m.attack(f, Math.atan2(seen.z - f.z, seen.x - f.x), d);
        f.cooldown = Math.max(f.cooldown, 0.8);
        return;
      }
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
    const a = m.lead(f, t, spec, Math.min(1, 0.4 + this.skill * 0.6));
    const error = t.stun > 0 ? 0 : (m.rng() + m.rng() - 1) * (0.32 - this.skill * 0.25);
    return { dir: a.dir + error, dist: a.dist + error * 2 };
  }

  wantsSuper(d, t) {
    const { m, f } = this;
    const s = f.kit.super;
    if (s.type === 'heal') return f.hp < f.maxHp * 0.5;
    // non su chi cade già con un attacco, né su una torre se attorno ci sono avversari da prendere
    const crowd = this.foesNear(t.x, t.z, (s.area ?? 1) + 1);
    if (crowd < 2 && !t.structure && f.ammo >= 1 && t.hp <= this.bite(t) && d < f.kit.attack.range * 0.8) return false;
    if (t.structure && this.foesNear(f.x, f.z, 9)) return false;
    if (s.type === 'pulse') return d < s.area * 0.85;
    if (d > (s.reach ?? s.range) * 0.85) return false;
    if (s.type === 'slash') return !this.avoid(t.x, t.z) && (t.structure || t.hp <= this.bite(t, s) * 1.3 || this.odds(t) > 1) && m.clearShot(f.x, f.z, t.x, t.z);
    if (s.type === 'dash') return t.hp < f.hp && m.clearShot(f.x, f.z, t.x, t.z);
    return s.breaks || s.type === 'lob' || s.type === 'rain' || m.clearShot(f.x, f.z, t.x, t.z);
  }
}
