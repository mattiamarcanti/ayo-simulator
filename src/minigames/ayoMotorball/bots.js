// Ayo Motorball: le macchine guidate dal computer, senza grafica.
//
// TeamCoach (uno per squadra) dà a ognuno un ruolo ogni quarto di secondo, come in una vera squadra che ruota: 'attack' va
// sul pallone (chi ci arriva prima ed è dalla parte giusta), 'support' resta dietro, pronto per la ribattuta, 'defend' sta
// vicino alla porta. Conta anche la macchina del giocatore: se ci va lui, i compagni lo aiutano invece di rubargli il pallone.
// Brain guida una macchina: sceglie dove andare e mette i comandi (gli stessi del giocatore) in car.input.
import { BALL_R, GOAL, HX, HZ, side } from './field.js';
import { CAR } from './physics.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const ROLE_EVERY = 0.25;

export class TeamCoach {
  constructor(match, team) {
    this.match = match;
    this.team = team;
    this.cars = match.cars.filter((c) => c.team === team);
    this.brains = this.cars.filter((c) => !c.isPlayer).map((c) => new Brain(match, c, this));
    this.reset();
  }

  reset() {
    this.next = 0;
    this.attacker = null;
    for (const c of this.cars) c.role = 'support';
    for (const b of this.brains) b.reset();
  }

  update(dt) {
    this.next -= dt;
    if (this.next <= 0) {
      this.next = ROLE_EVERY;
      this.assign();
    }
    for (const b of this.brains) b.update(dt);
  }

  assign() {
    const { match, team } = this;
    const own = side(team);
    const { ball } = match;
    const alive = this.cars.filter((c) => !(c.out > 0));
    if (!alive.length) return;
    for (const c of alive) {
      c.eta = arrival(match, c);
      let cost = c.eta.t;
      // chi è oltre il pallone dovrebbe girarci attorno
      if ((c.z - ball.z) * own < -2) cost += 0.9;
      if (c === this.attacker) cost -= 0.35;
      // il giocatore conta se ci sta andando davvero
      if (c.isPlayer) {
        const dx = ball.x - c.x;
        const dz = ball.z - c.z;
        const closing = (c.vx * dx + c.vz * dz) / (Math.hypot(dx, dz) || 1);
        cost += closing > 4 ? -0.3 : 0.8;
      }
      c.cost = cost;
    }
    alive.sort((a, b) => a.cost - b.cost);
    [this.attacker] = alive;
    const rest = alive.slice(1).sort((a, b) => (b.z - a.z) * own); // il più vicino alla propria porta per primo
    this.attacker.role = 'attack';
    rest.forEach((c, i) => { c.role = i === 0 ? 'defend' : 'support'; });
    // pallone che entra in porta: ci vanno in due
    if (match.threat?.goal === team && rest[0]) rest[0].role = 'attack';
  }
}

// Quando e dove una macchina può raggiungere il pallone: { t, x, y, z }.
export function arrival(match, car) {
  const speed = Math.hypot(car.vx, car.vz);
  const pace = car.boost > 25 ? 25 : 18.5;
  let best = null;
  for (let t = 0; t < 3.9; t += 0.1) {
    const b = match.ballAt(t);
    if (b.y > 4.6) continue;
    const dx = b.x - car.x;
    const dz = b.z - car.z;
    const d = Math.max(0, Math.hypot(dx, dz) - BALL_R - 1.2);
    const turn = Math.abs(angle(car, dx, dz));
    const need = d / ((pace + Math.max(speed, 8)) / 2) + turn * 0.22 + (car.grounded ? 0 : 0.25);
    if (need <= t + 0.05) {
      best = { t, ...b };
      break;
    }
  }
  return best ?? { t: 4, ...match.ballAt(3.9) };
}

// Angolo tra il muso e la direzione (dx, dz), con segno.
function angle(car, dx, dz) {
  const a = Math.atan2(dx, dz) - Math.atan2(car.f[0], car.f[2]);
  return Math.atan2(Math.sin(a), Math.cos(a));
}

class Brain {
  constructor(match, car, coach) {
    this.match = match;
    this.car = car;
    this.coach = coach;
    this.reset();
  }

  reset() {
    this.think = this.match.random() * 0.1;
    this.target = null;
    this.trick = null; // salto o capriola in corso: { t, kind }
    this.noise = 0;
    this.noiseIn = 0;
    this.calm = 0;
    // al calcio d'inizio non partono tutti nello stesso istante
    this.late = this.match.random() * (1 - this.car.skill) * 0.5;
  }

  get skill() {
    return this.car.skill;
  }

  update(dt) {
    const { car, match } = this;
    if (car.out > 0) return;
    if (this.late > 0) {
      this.late -= dt;
      return;
    }
    this.calm -= dt;
    this.noiseIn -= dt;
    if (this.noiseIn <= 0) {
      // mira sbagliata di un po', diversa ogni volta
      this.noiseIn = 0.7 + match.random();
      this.noise = (match.random() + match.random() - 1) * (1 - this.skill) * 0.6;
    }
    this.think -= dt;
    if (this.think <= 0) {
      this.think = 0.05 + (1 - this.skill) * 0.16;
      this.decide();
    }
    this.drive(dt);
  }

  // ------------------------------------------------------------------ dove andare

  decide() {
    const { car, match } = this;
    const own = side(car.team);
    const { ball } = match;
    this.fast = false;
    this.slow = false;
    if (car.role === 'attack') this.attack(own);
    else if (car.role === 'defend') {
      // tra il pallone e la porta, più avanti se il pallone è lontano
      const far = clamp((HZ - ball.z * own) / (2 * HZ), 0, 1);
      this.goTo(ball.x * 0.22, own * (HZ - 5 - far * 20), true);
    } else {
      // dietro al pallone, dalla parte opposta del campo
      this.goTo(clamp(ball.x * 0.35 + (car.index % 2 ? 7 : -7), -24, 24), clamp(ball.z + own * 14, -HZ + 12, HZ - 7), true);
    }
    // da dentro la porta si esce dritti
    if (Math.abs(car.z) > HZ - 0.5 && Math.abs(this.target.x) > GOAL.x - 2) {
      this.target = { x: clamp(car.x, -GOAL.x + 2, GOAL.x - 2), z: Math.sign(car.z) * (HZ - 4) };
      this.slow = false;
    }
  }

  // Va in un posto; `wait`: arrivato, aspetta guardando il pallone. Se ha poco turbo passa a prenderne.
  goTo(x, z, wait = false) {
    const { car, match } = this;
    this.target = { x, z };
    const d = Math.hypot(x - car.x, z - car.z);
    if (car.boost < 45) {
      let best = null;
      for (const p of match.pads) {
        if (p.wait > 0.8) continue;
        const a = Math.hypot(p.x - car.x, p.z - car.z);
        const b = Math.hypot(p.x - x, p.z - z);
        const detour = a + b - d - (p.big ? 16 : 3);
        if (a > 2.5 && detour < 5 && (!best || detour < best.detour)) best = { p, detour };
      }
      if (best) {
        this.target = { x: best.p.x, z: best.p.z };
        return;
      }
    }
    if (wait && d < 5) {
      this.slow = true;
      this.target = { x: match.ball.x, z: match.ball.z };
    } else this.fast = d > 26 && car.boost > 50;
  }

  attack(own) {
    const { car, match } = this;
    const meet = arrival(match, car);
    this.meet = meet;
    // dove mandare il pallone: la porta avversaria, non sempre al centro
    const gx = clamp(meet.x * 0.3, -6, 6);
    let ax = gx - meet.x;
    let az = -own * (HZ + 2) - meet.z;
    const al = Math.hypot(ax, az) || 1;
    ax /= al;
    az /= al;
    const n = this.noise;
    [ax, az] = [ax * Math.cos(n) - az * Math.sin(n), ax * Math.sin(n) + az * Math.cos(n)];
    // il pallone arriva già con la sua velocità: i più bravi lo colpiscono in modo che, sommate le due cose, vada in porta
    const later = match.ballAt(meet.t + 0.1);
    const vx = (later.x - meet.x) * 10;
    const vz = (later.z - meet.z) * 10;
    const see = clamp(this.skill * 1.4 - 0.25, 0, 1);
    ax = ax * 30 - vx * see;
    az = az * 30 - vz * see;
    const hl = Math.hypot(ax, az) || 1;
    ax /= hl;
    az /= hl;
    const dx = meet.x - car.x;
    const dz = meet.z - car.z;
    const d = Math.hypot(dx, dz) || 1;
    const line = (dx * ax + dz * az) / d; // 1 = la macchina è proprio dietro al pallone rispetto alla porta
    const danger = match.threat?.goal === car.team || meet.z * own > HZ * 0.55;
    const away = (dz * -own) / d; // colpendolo, il pallone si allontana dalla propria porta?
    this.aligned = line > 0.8;
    if (line > 0.5 || (danger && away > -0.1)) {
      // dritto, colpendolo un po' di lato per raddrizzarlo
      const back = (BALL_R + 1) * (danger ? 0.5 : 1);
      this.target = { x: meet.x - ax * back, z: meet.z - az * back };
      this.fast = d > 7;
      this.strike = true;
    } else {
      // gli gira attorno per mettersi dietro
      const s = (car.x - meet.x) * -az + (car.z - meet.z) * ax >= 0 ? 1 : -1;
      const out = clamp(d * 0.5, 4, 9);
      this.target = { x: clamp(meet.x - ax * 9 - az * s * out, -HX + 3, HX - 3), z: clamp(meet.z - az * 9 + ax * s * out, -HZ + 2, HZ - 2) };
      this.fast = d > 20;
      this.strike = false;
    }
  }

  // ------------------------------------------------------------------ comandi

  drive(dt) {
    const { car, match, target } = this;
    const { input } = car;
    if (!target) return;
    const { ball } = match;
    let dx = target.x - car.x;
    let dz = target.z - car.z;
    let d = Math.hypot(dx, dz) || 1;
    input.jump = false;
    input.boost = false;
    if (this.trick) {
      this.doTrick(dt);
      return;
    }
    const off = Math.abs(angle(car, dx, dz));
    let gas = 1;
    if (this.slow) gas = 0.1;
    else if (car.role === 'attack' && this.strike && this.meet) {
      // se arriverebbe troppo presto (pallone in aria) rallenta
      const speed = Math.hypot(car.vx, car.vz);
      const early = this.meet.t - d / Math.max(6, speed);
      if (early > 0.35 && this.meet.t > 0.5) {
        gas = clamp(d / (this.meet.t * CAR.max * car.k.speed), 0.25, 1);
        this.fast = false;
      }
    }
    gas *= Math.min(1, 0.68 + this.skill * 0.5); // i meno bravi vanno più piano
    input.x = (dx / d) * gas;
    input.z = (dz / d) * gas;
    const speed = Math.hypot(car.vx, car.vy, car.vz);
    if (this.fast && off < 0.3 && car.grounded && car.boost > 0 && speed < CAR.boostMax * car.k.speed - 1.5 && car.boost > (1 - this.skill) * 40) input.boost = true;
    if (car.role !== 'attack' || !car.grounded || this.calm > 0) return;
    // vicino al pallone: salto se è alto, capriola per colpire più forte
    dx = ball.x - car.x;
    dz = ball.z - car.z;
    d = Math.hypot(dx, dz);
    const facing = Math.abs(angle(car, dx, dz));
    const soon = match.ballAt(0.3);
    const closing = Math.hypot(soon.x - car.x - car.vx * 0.3, soon.z - car.z - car.vz * 0.3);
    if (closing < 3.6 && soon.y > 3.3 && soon.y < 6.4 && facing < 0.9) this.start('jump', 0.5);
    else if (d < 6.5 && ball.y < 3.2 && facing < 0.3 && this.aligned && speed > 8 && match.random() < this.skill) this.start('flip', 0.3);
    else if (this.skill > 0.55 && car.boost > 45 && facing < 0.35 && speed > 12) {
      // volo: il pallone resterà alto ancora per un po'
      const later = match.ballAt(0.9);
      const reach = Math.hypot(later.x - car.x - car.vx * 0.9, later.z - car.z - car.vz * 0.9);
      if (later.y > 5.5 && later.y < 11 && reach < 7 && match.random() < this.skill * 0.25) this.start('fly', 1.3);
      else this.calm = 0.12;
    } else this.calm = 0.1;
  }

  start(kind, time) {
    this.trick = { kind, t: 0, time };
    this.calm = 0.9;
  }

  doTrick(dt) {
    const { car, match, trick } = this;
    const { input } = car;
    const { ball } = match;
    trick.t += dt;
    const dx = ball.x + ball.vx * 0.1 - car.x;
    const dz = ball.z + ball.vz * 0.1 - car.z;
    const d = Math.hypot(dx, dz) || 1;
    input.x = dx / d;
    input.z = dz / d;
    if (trick.kind === 'jump') input.jump = trick.t < 0.22;
    else if (trick.kind === 'flip') input.jump = trick.t < 0.05 || (trick.t > 0.12 && trick.t < 0.18);
    else {
      input.jump = trick.t < 0.2;
      input.boost = trick.t > 0.12 && ball.y > car.y - 1;
    }
    if (trick.t > trick.time || (trick.t > 0.3 && car.grounded)) this.trick = null;
  }
}

// Un'intelligenza uguale a quella degli altri anche per la macchina del giocatore (per le simulazioni).
export function autopilot(match, car) {
  const coach = match.coaches[car.team];
  const brain = new Brain(match, car, coach);
  coach.brains.push(brain);
  return brain;
}
