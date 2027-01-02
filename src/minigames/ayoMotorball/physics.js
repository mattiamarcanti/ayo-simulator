// Ayo Motorball: fisica del pallone e delle macchine, senza grafica (usata dalla partita in match.js, in Node per le
// simulazioni). Ogni macchina ha la posizione del punto a terra sotto di lei (x, y, z), la velocità, e due direzioni:
// `f` dove guarda il muso e `u` dove guarda il tetto. Su pavimento e pareti segue la superficie (field.js).
import { BALL_R, GOAL, HY, HZ, surface } from './field.js';

export const GRAVITY = 18;
const BALL_GRAVITY = 19; // pesante: se sta troppo in alto, da terra non lo si prende mai
export const BALL_MAX = 52;
const BOUNCE = 0.5;
const LOW = { way: 0.2, lift: 0.55 }; // colpito da terra parte basso: quanto conta l'altezza nella spinta, e quanto resta di quella verso l'alto
const REACH = 0.45; // metri in più attorno alla macchina del giocatore: il pallone sfiorato conta

export const CAR = {
  max: 20, // velocità senza turbo
  boostMax: 31,
  accel: 26,
  boostAccel: 24,
  use: 30, // turbo consumato al secondo (su 100)
  jump: 7.6,
  hold: 24, // tenendo premuto il salto si sale di più...
  holdTime: 0.2, // ...per questo tempo
  second: 1.5, // secondi dopo il salto in cui si può ancora fare il secondo
  flip: 11.5, // spinta della capriola
  flipTime: 0.6,
  half: [0.85, 0.48, 1.4], // metà larghezza, altezza e lunghezza della carrozzeria
  mid: 0.62, // altezza del centro
  radius: 1.15, // per gli urti tra macchine
  ceiling: 0.5, // secondi sul soffitto senza turbo prima di staccarsi: se no ci si corre a testa in giù sopra al pallone senza più scendere
  supersonic: 27.5, // da questa velocità si lascia la scia e si demolisce chi si colpisce
};

const S = { d: 0, x: 0, y: 0, z: 0 };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const len = (a) => Math.hypot(a[0], a[1], a[2]);
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a) => {
  const l = len(a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};

// Gira il vettore v attorno all'asse k (lungo 1) di `angle` radianti.
function rotate(v, k, angle) {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const x = cross(k, v);
  const d = dot(k, v) * (1 - c);
  return [v[0] * c + x[0] * s + k[0] * d, v[1] * c + x[1] * s + k[1] * d, v[2] * c + x[2] * s + k[2] * d];
}

// Avvicina la direzione a alla direzione b, al massimo di `max` radianti.
function toward(a, b, max, spare) {
  const angle = Math.acos(clamp(dot(a, b), -1, 1));
  if (angle < 1e-4) return b;
  let k = cross(a, b);
  k = len(k) < 1e-4 ? spare : norm(k);
  return norm(rotate(a, k, Math.min(angle, max)));
}

// Porta il vettore v dal piano con normale a (quello della telecamera) al piano con normale b (quello sotto le ruote).
function carry(v, a, b) {
  const k = cross(a, b);
  const l = len(k);
  if (l < 1e-4) return v;
  return rotate(v, [k[0] / l, k[1] / l, k[2] / l], Math.atan2(l, dot(a, b)));
}

// Toglie dalla direzione voluta quello che spinge contro il muro appena toccato: invece di piantarsi ci si gira lungo il muro.
function alongWall(t, wall) {
  const d = wall ? dot(t, wall) : 0;
  if (d >= 0) return t;
  const s = [t[0] - wall[0] * d, t[1] - wall[1] * d, t[2] - wall[2] * d];
  return len(s) > 0.15 ? norm(s) : t;
}

// Rimette `f` ad angolo retto con `u`.
function square(car) {
  const d = dot(car.f, car.u);
  const f = [car.f[0] - car.u[0] * d, car.f[1] - car.u[1] * d, car.f[2] - car.u[2] * d];
  car.f = len(f) < 1e-3 ? norm(cross(car.u, [1, 0, 0])) : norm(f);
}

// La direzione voluta (orizzontale) portata sulla superficie con normale n: spingendo verso una parete si sale.
function onSurface(x, z, n) {
  const a = [n[2], 0, -n[0]]; // (0, 1, 0) × n
  const v = [x, 0, z];
  const c1 = cross(a, v);
  const c2 = cross(a, c1);
  const k = 1 / Math.max(0.15, 1 + n[1]);
  return [v[0] + c1[0] + c2[0] * k, v[1] + c1[1] + c2[1] * k, v[2] + c1[2] + c2[2] * k];
}

// ------------------------------------------------------------------ pallone

// Un passo del pallone { x, y, z, vx, vy, vz }; restituisce la velocità dell'urto più forte con lo stadio (0 = nessuno).
export function stepBall(b, dt) {
  b.vy -= BALL_GRAVITY * dt;
  const drag = 1 - 0.03 * dt;
  b.vx *= drag;
  b.vy *= drag;
  b.vz *= drag;
  const speed = Math.hypot(b.vx, b.vy, b.vz);
  if (speed > BALL_MAX) {
    const k = BALL_MAX / speed;
    b.vx *= k;
    b.vy *= k;
    b.vz *= k;
  }
  b.x += b.vx * dt;
  b.y += b.vy * dt;
  b.z += b.vz * dt;
  surface(b.x, b.y, b.z, S, 0.35);
  if (S.d >= BALL_R) return 0;
  const push = BALL_R - S.d;
  b.x += S.x * push;
  b.y += S.y * push;
  b.z += S.z * push;
  const vn = b.vx * S.x + b.vy * S.y + b.vz * S.z;
  if (vn >= 0) return 0;
  // rimbalzo; piano piano smette di saltellare e rotola
  const e = vn > -1.6 ? 0 : BOUNCE;
  b.vx -= (1 + e) * vn * S.x;
  b.vy -= (1 + e) * vn * S.y;
  b.vz -= (1 + e) * vn * S.z;
  // attrito con la superficie: poco rotolando, di più in un urto forte
  const tx = b.vx - S.x * (b.vx * S.x + b.vy * S.y + b.vz * S.z);
  const ty = b.vy - S.y * (b.vx * S.x + b.vy * S.y + b.vz * S.z);
  const tz = b.vz - S.z * (b.vx * S.x + b.vy * S.y + b.vz * S.z);
  const t = Math.hypot(tx, ty, tz);
  if (t > 0.01) {
    const loss = Math.min(1, (0.9 * dt) / t + (e ? 0.05 : 0));
    b.vx -= tx * loss;
    b.vy -= ty * loss;
    b.vz -= tz * loss;
  }
  return -vn;
}

// ------------------------------------------------------------------ macchine

// Un passo della macchina. car.input = { x, z (direzione voluta nel mondo, lunga al massimo 1), wish e up (la stessa
// direzione sul piano della telecamera, [x, y, z], e il "sopra" della telecamera; null per il computer), jump, boost };
// ball: dove puntare il muso volando col turbo; on(tipo): salti, capriole, atterraggi.
export function stepCar(car, dt, ball, on) {
  const { input } = car;
  let m = Math.hypot(input.x, input.z);
  const ix = m > 1 ? input.x / m : input.x;
  const iz = m > 1 ? input.z / m : input.z;
  m = Math.min(1, m);
  const pressed = input.jump && !car.held;
  car.held = input.jump;
  const boosting = input.boost && car.boost > 0;
  car.boosting = boosting;
  if (boosting) car.boost = Math.max(0, car.boost - CAR.use * car.k.use * dt);
  car.sinceJump += dt;
  if (car.grounded) ground(car, dt, ix, iz, m, boosting);
  else air(car, dt, ix, iz, m, boosting, ball);

  if (pressed) {
    if (car.grounded) {
      car.vx += car.u[0] * CAR.jump;
      car.vy += car.u[1] * CAR.jump;
      car.vz += car.u[2] * CAR.jump;
      car.grounded = false;
      car.sinceJump = 0;
      car.jumped = true;
      car.canFlip = true;
      on('jump');
    } else if (car.canFlip && (!car.jumped || car.sinceJump < CAR.second)) {
      car.canFlip = false;
      if (m > 0.35) {
        // capriola: uno scatto nella direzione del pollice
        const dx = ix / m;
        const dz = iz / m;
        car.vx += dx * CAR.flip;
        car.vz += dz * CAR.flip;
        const h = Math.hypot(car.vx, car.vz);
        const top = CAR.boostMax * car.k.speed + 1;
        if (h > top) {
          car.vx *= top / h;
          car.vz *= top / h;
        }
        car.vy *= car.vy < 0 ? 0.2 : 0.55;
        car.flip = { t: 0, x: dx, z: dz };
        on('flip');
      } else {
        car.vy = Math.max(0, car.vy) + CAR.jump;
        on('jump');
      }
    }
  }
  if (!car.grounded && car.jumped && input.jump && car.sinceJump < CAR.holdTime) car.vy += CAR.hold * dt;
  if (car.flip) {
    car.flip.t += dt;
    if (car.flip.t >= CAR.flipTime) car.flip = null;
  }

  car.x += car.vx * dt;
  car.y += car.vy * dt;
  car.z += car.vz * dt;
  surface(car.x, car.y, car.z, S);
  const vn = car.vx * S.x + car.vy * S.y + car.vz * S.z;
  // oltre uno spigolo (il bordo della porta) la superficie sotto le ruote finisce: si vola via, non ci si gira di scatto
  const edge = car.grounded && car.n && car.n[0] * S.x + car.n[1] * S.y + car.n[2] * S.z < 0.55;
  if (car.grounded && !edge && S.d < 0.6) {
    // segue la superficie: la velocità gira con lei senza perdersi
    const before = Math.hypot(car.vx, car.vy, car.vz);
    car.x -= S.x * S.d;
    car.y -= S.y * S.d;
    car.z -= S.z * S.d;
    car.vx -= vn * S.x;
    car.vy -= vn * S.y;
    car.vz -= vn * S.z;
    const after = Math.hypot(car.vx, car.vy, car.vz);
    if (after > 0.5) {
      const k = Math.min(1.25, before / after);
      car.vx *= k;
      car.vy *= k;
      car.vz *= k;
    }
    car.ceiling = S.y < -0.7 && !boosting ? (car.ceiling ?? 0) + dt : 0;
    if (car.ceiling > CAR.ceiling) {
      car.ceiling = 0;
      car.grounded = false;
      car.jumped = false;
      car.canFlip = true;
      car.vy -= 3;
    }
    // su una parete si resta attaccati finché si guida; lasciando il pollice si rallenta e si cade
    const pushed = Math.hypot(car.input.x, car.input.z) > 0.05;
    if (S.y < 0.3 && after < (pushed ? 1.5 : 6)) {
      car.grounded = false;
      car.jumped = false;
      car.canFlip = true;
      car.vx += S.x * 2.5;
      car.vz += S.z * 2.5;
    }
  } else if (car.grounded) {
    car.grounded = false;
    car.jumped = false;
    car.canFlip = true;
  } else if (S.d < 0.05) {
    car.x -= S.x * Math.min(0, S.d);
    car.y -= S.y * Math.min(0, S.d);
    car.z -= S.z * Math.min(0, S.d);
    if (vn < 0) {
      car.vx -= vn * S.x;
      car.vy -= vn * S.y;
      car.vz -= vn * S.z;
      // si attacca solo con le ruote verso la superficie; di muso o di fianco ci scivola contro
      if (S.y > -0.5 && car.u[0] * S.x + car.u[1] * S.y + car.u[2] * S.z > 0.35) {
        car.grounded = true;
        car.flip = null;
        if (vn < -5) on('land', -vn);
      }
    }
  }
  body(car, dt, on);
}

// La carrozzeria non entra nelle pareti dritte (dentro la porta) né, volando, in quelle tonde e nel soffitto: si guardano il
// centro, il muso e la coda. `car.wall` è il muro che ha davanti, per girarsi lungo di lui (vedi ground).
function body(car, dt, on) {
  car.wallTime = Math.max(0, (car.wallTime ?? 0) - dt);
  if (!car.wallTime) car.wall = null;
  let hit = 0;
  for (const along of [0, CAR.half[2] - 0.1, 0.1 - CAR.half[2]]) hit = Math.max(hit, probe(car, along));
  // un colpo secco, non mentre ci si striscia contro
  if (hit > 6 && !(car.crash > 0)) {
    on('crash', hit);
    car.crash = 0.4;
  }
  car.crash = Math.max(0, (car.crash ?? 0) - dt);
}

function probe(car, along) {
  const { f, u } = car;
  surface(car.x + u[0] * CAR.mid + f[0] * along, car.y + u[1] * CAR.mid + f[1] * along, car.z + u[2] * CAR.mid + f[2] * along, S);
  const room = along ? 0.3 : CAR.mid - 0.02;
  // quello su cui sta correndo non è un muro
  const floor = car.grounded && S.x * u[0] + S.y * u[1] + S.z * u[2] > 0.5;
  if (floor && along) return 0;
  if (along > 0 && car.grounded && S.d < room + 0.35) {
    car.wall = [S.x, S.y, S.z];
    car.wallTime = 0.15;
  }
  if (S.d >= room) return 0;
  const push = room - S.d;
  car.x += S.x * push;
  car.y += S.y * push;
  car.z += S.z * push;
  const vn = car.vx * S.x + car.vy * S.y + car.vz * S.z;
  if (vn >= 0) return 0;
  // urto: un piccolo rimbalzo se è forte
  const k = vn < -6 ? 1.25 : 1;
  car.vx -= k * vn * S.x;
  car.vy -= k * vn * S.y;
  car.vz -= k * vn * S.z;
  return floor ? 0 : -vn;
}

function ground(car, dt, ix, iz, m, boosting) {
  surface(car.x, car.y, car.z, S);
  const n = [S.x, S.y, S.z];
  car.n = n;
  car.u = toward(car.u, n, 14 * dt, car.f);
  square(car);
  let err = 0;
  const max = CAR.max * car.k.speed;
  const boostMax = CAR.boostMax * car.k.speed;
  const v = [car.vx, car.vy, car.vz];
  const speed = len(v);
  if (m > 0.05) {
    const { wish, up } = car.input;
    const t = alongWall(norm(wish ? carry(wish, up, n) : onSurface(ix, iz, n)), car.wall);
    err = Math.atan2(dot(cross(car.f, t), car.u), dot(car.f, t));
    // da fermi gira poco, veloce fa curve più larghe; con una svolta stretta derapa
    const rate = (3.9 - 1.8 * Math.min(1, speed / CAR.boostMax)) * clamp(speed / 5, 0.35, 1) * (Math.abs(err) > 0.9 ? 1.35 : 1);
    const step = clamp(err * 10, -rate, rate) * car.k.control;
    car.f = norm(rotate(car.f, car.u, step * dt));
    car.steer += (clamp(-step / 2.4, -1, 1) - car.steer) * Math.min(1, dt * 12);
  } else car.steer *= Math.max(0, 1 - dt * 10);
  const sharp = Math.abs(err) > 1.1;
  let vf = dot(v, car.f);
  const side = [v[0] - car.f[0] * vf, v[1] - car.f[1] * vf, v[2] - car.f[2] * vf];
  const grip = Math.exp(-(sharp ? 3.2 : 8) * car.k.control * dt);
  car.drift = len(side) > 5 && speed > 8;
  const top = max * m * (sharp ? 0.6 : 1);
  if (boosting && vf < boostMax) vf = Math.min(boostMax, vf + (CAR.boostAccel + (vf < max ? CAR.accel * 0.5 : 0)) * dt);
  else if (vf < top) vf = Math.min(top, vf + CAR.accel * (1.15 - Math.max(0, vf) / max) * dt + 0.5 * dt);
  else if (vf > top) vf = Math.max(top, vf - (sharp ? 24 : m > 0.05 ? 4 : 13) * dt);
  // la gravità tira giù lungo le pareti
  const g = [n[0] * n[1] * GRAVITY, (n[1] * n[1] - 1) * GRAVITY, n[2] * n[1] * GRAVITY];
  car.vx = car.f[0] * vf + side[0] * grip + g[0] * 0.55 * dt;
  car.vy = car.f[1] * vf + side[1] * grip + g[1] * 0.55 * dt;
  car.vz = car.f[2] * vf + side[2] * grip + g[2] * 0.55 * dt;
}

function air(car, dt, ix, iz, m, boosting, ball) {
  car.vy -= GRAVITY * (car.flip && car.flip.t < 0.18 ? 0.3 : 1) * dt;
  car.drift = false;
  car.steer *= Math.max(0, 1 - dt * 8);
  car.n = null;
  // il muso va verso il pollice; col turbo si alza da solo verso il pallone, così si vola a prenderlo
  const bx = ball.x + ball.vx * 0.25 - car.x;
  const by = ball.y + ball.vy * 0.2 - (car.y + CAR.mid);
  const bz = ball.z + ball.vz * 0.25 - car.z;
  const far = Math.hypot(bx, bz);
  let hx = ix;
  let hz = iz;
  if (m < 0.2) {
    hx = boosting ? bx : car.f[0];
    hz = boosting ? bz : car.f[2];
  }
  const h = Math.hypot(hx, hz);
  let pitch = 0;
  if (boosting) pitch = far < 45 && by > 0.5 ? clamp(Math.atan2(by, Math.max(1, far)) + 0.42, 0.3, 1.3) : 0.3;
  // vicino al soffitto il muso si abbassa: ci si scivola sotto invece di piantarcisi
  pitch = Math.min(pitch, Math.max(0, (HY - 1.6 - car.y) * 0.35));
  if (h > 0.05) {
    const c = Math.cos(pitch);
    const target = [(hx / h) * c, Math.sin(pitch), (hz / h) * c];
    car.f = toward(car.f, target, (boosting ? 6 : 4.5) * car.k.control * dt, car.u);
  }
  // il tetto torna in su, o verso la superficie su cui si sta per atterrare
  surface(car.x, car.y, car.z, S);
  const closing = -(car.vx * S.x + car.vy * S.y + car.vz * S.z);
  const near = S.y > -0.3 && (boosting ? S.d < 2.2 && closing > 5 : S.d < 3.5 && closing > 0);
  const want = near ? [S.x, S.y, S.z] : [0, 1, 0];
  const d = dot(want, car.f);
  const up = [want[0] - car.f[0] * d, want[1] - car.f[1] * d, want[2] - car.f[2] * d];
  if (len(up) > 0.05) car.u = toward(car.u, norm(up), 4 * dt, car.f);
  if (near) car.u = toward(car.u, want, 7 * dt, car.f);
  square(car);
  if (boosting) {
    const a = CAR.boostAccel * 1.25 * dt;
    car.vx += car.f[0] * a;
    car.vy += car.f[1] * a;
    car.vz += car.f[2] * a;
  }
  if (m > 0.2) {
    car.vx += ix * 7 * dt;
    car.vz += iz * 7 * dt;
  }
  const speed = Math.hypot(car.vx, car.vy, car.vz);
  const top = CAR.boostMax * car.k.speed + 1;
  if (speed > top) {
    car.vx *= top / speed;
    car.vy *= top / speed;
    car.vz *= top / speed;
  }
}

// La macchina colpisce il pallone? Restituisce la forza del colpo (0 = non si toccano). aim: { x, z, k } = di quanto
// raddrizzare il tiro verso un punto (un piccolo aiuto per chi gioca).
export function hitBall(car, b, aim = null) {
  const { f, u } = car;
  const r = cross(u, f);
  const c = [car.x + u[0] * CAR.mid, car.y + u[1] * CAR.mid, car.z + u[2] * CAR.mid];
  const d = [b.x - c[0], b.y - c[1], b.z - c[2]];
  if (dot(d, d) > 14) return 0;
  // punto della carrozzeria più vicino al pallone
  const [hw, hh, hl] = CAR.half;
  const reach = BALL_R + (car.isPlayer ? REACH : 0);
  const a = clamp(dot(d, r), -hw, hw);
  const e = clamp(dot(d, u), -hh, hh);
  const g = clamp(dot(d, f), -hl, hl);
  const q = [d[0] - r[0] * a - u[0] * e - f[0] * g, d[1] - r[1] * a - u[1] * e - f[1] * g, d[2] - r[2] * a - u[2] * e - f[2] * g];
  const dist = len(q);
  if (dist >= reach) return 0;
  const n = dist > 1e-3 ? [q[0] / dist, q[1] / dist, q[2] / dist] : norm(d);
  const push = Math.max(0, BALL_R - dist);
  b.x += n[0] * push;
  b.y += n[1] * push;
  b.z += n[2] * push;
  const rel = [b.vx - car.vx, b.vy - car.vy, b.vz - car.vz];
  const vn = dot(rel, n);
  if (vn >= 0) return 0.01;
  // urto (il pallone è molto più leggero) più una spinta dal centro della macchina al pallone: più si va forte, più parte
  const j = -vn * 1.12;
  const way = norm([d[0], d[1] * LOW.way, d[2]]);
  const extra = -vn * (car.flip ? 0.62 : 0.42) * car.k.shot;
  b.vx += n[0] * j + way[0] * extra;
  const rise = n[1] * j + way[1] * extra;
  b.vy += rise > 0 && car.grounded ? rise * LOW.lift : rise;
  b.vz += n[2] * j + way[2] * extra;
  if (aim) {
    const h = Math.hypot(b.vx, b.vz);
    const tx = aim.x - b.x;
    const tz = aim.z - b.z;
    const t = Math.hypot(tx, tz);
    if (h > 8 && (b.vx * tx + b.vz * tz) / (h * t) > 0.75) {
      const x = (b.vx / h) * (1 - aim.k) + (tx / t) * aim.k;
      const z = (b.vz / h) * (1 - aim.k) + (tz / t) * aim.k;
      const l = Math.hypot(x, z);
      b.vx = (x / l) * h;
      b.vz = (z / l) * h;
    }
  }
  // la macchina rallenta un poco
  car.vx -= n[0] * j * 0.12;
  car.vz -= n[2] * j * 0.12;
  if (!car.grounded) car.vy -= n[1] * j * 0.12;
  return -vn;
}

// Urto tra due macchine: si separano. Restituisce chi è demolito (o null): chi viene preso in pieno da un avversario a
// tutta velocità. { hit: forza } negli altri casi.
export function bumpCars(a, b) {
  const d = [b.x + b.u[0] * CAR.mid - a.x - a.u[0] * CAR.mid, b.y + b.u[1] * CAR.mid - a.y - a.u[1] * CAR.mid, b.z + b.u[2] * CAR.mid - a.z - a.u[2] * CAR.mid];
  const dist = len(d);
  if (dist > CAR.radius * 2 || dist < 1e-3) return null;
  const n = norm(d);
  const va = a.vx * n[0] + a.vy * n[1] + a.vz * n[2];
  const vb = -(b.vx * n[0] + b.vy * n[1] + b.vz * n[2]);
  if (a.team !== b.team) {
    const fast = (c) => Math.hypot(c.vx, c.vy, c.vz) > CAR.supersonic;
    if (fast(a) && va > 20 && va > vb) return { dead: b, by: a };
    if (fast(b) && vb > 20 && vb > va) return { dead: a, by: b };
  }
  const push = (CAR.radius * 2 - dist) / 2;
  for (const [c, s] of [[a, -1], [b, 1]]) {
    c.x += n[0] * push * s;
    c.z += n[2] * push * s;
    if (!c.grounded) c.y += n[1] * push * s;
  }
  const closing = va + vb;
  if (closing <= 0) return null;
  const j = closing * 0.72;
  for (const [c, s] of [[a, -1], [b, 1]]) {
    c.vx += n[0] * j * s;
    c.vz += n[2] * j * s;
    if (!c.grounded) c.vy += n[1] * j * s;
  }
  return { hit: closing };
}

// Un pallone che sta andando in porta: limiti dello specchio (per le previsioni).
export const onTarget = (x, y, z) => Math.abs(z) > HZ && Math.abs(x) < GOAL.x + 0.5 && y < GOAL.y + 0.5;
