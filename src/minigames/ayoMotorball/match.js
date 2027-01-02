// Ayo Motorball: le regole della partita, senza grafica. Manda eventi con on(tipo, dati) alla scena, quindi si può simulare
// da sola in Node. La fisica è in physics.js, lo stadio in field.js, il computer in bots.js.
//
// Fasi (`phase`): 'kickoff' (conto alla rovescia, macchine ferme) → 'play' → 'goal' (si festeggia) → di nuovo 'kickoff';
// 'over' a partita finita. Dopo un gol è la scena a far ripartire (resume), perché in mezzo c'è il replay.
import { BALL_R, HZ, KICKOFF, PADS, inGoal, side } from './field.js';
import { CAR, bumpCars, hitBall, onTarget, stepBall, stepCar } from './physics.js';
import { MATCH_TIME, tuning } from './rules.js';
import { TeamCoach } from './bots.js';

export const STEP = 1 / 60;
export const COUNTDOWN = 3;
const RESPAWN = 2.5; // secondi fuori dopo una demolizione
const START_BOOST = 34;
const PAD = { big: { amount: 100, back: 8, r: 2.7 }, small: { amount: 14, back: 4, r: 1.9 } };
const LAST_BALL = 5; // a tempo scaduto si gioca finché il pallone non tocca terra, al massimo per questi secondi
const ASSIST_TIME = 7;
const CLASH = 0.25; // secondi: due avversari che toccano il pallone quasi insieme (un contrasto)
const PREDICT = { dt: 1 / 30, steps: 120 }; // il volo del pallone nei prossimi 4 secondi
const AIM_HELP = 0.3; // quanto si raddrizzano verso la porta i tiri del giocatore

export class Match {
  // roster: [{ id, name, team, isPlayer, skill (0-1), stats (facoltative, 0-100: vedi tuning) }], squadra 0 = quella di Ayo
  constructor({ roster, seed = 1, time = MATCH_TIME, on = () => {} }) {
    this.on = on;
    let s = seed >>> 0;
    this.random = () => {
      s = (s + 0x6d2b79f5) >>> 0;
      let t = s;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    this.cars = roster.map((r, index) => ({
      ...r, k: tuning(r.stats), index, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, f: [0, 0, 1], u: [0, 1, 0], boost: START_BOOST, grounded: true,
      steer: 0, flip: null, drift: false, boosting: false, held: false, canFlip: false, jumped: false, sinceJump: 9, out: 0, n: null, wall: null, wallTime: 0, crash: 0,
      input: { x: 0, z: 0, wish: null, up: null, jump: false, boost: false },
      goals: 0, assists: 0, saves: 0, shots: 0, touches: 0, demos: 0,
    }));
    this.player = this.cars.find((c) => c.isPlayer) ?? null;
    this.ball = { x: 0, y: BALL_R, z: 0, vx: 0, vy: 0, vz: 0 };
    this.pads = PADS.map((p) => ({ ...p, ...(p.big ? PAD.big : PAD.small), wait: 0 }));
    this.score = [0, 0];
    this.goals = []; // tutti i gol, in ordine: { team, car, own, at (secondi dall'inizio) }
    this.length = time;
    this.clock = time;
    this.overtime = false;
    this.overtimeClock = 0;
    this.time = 0;
    this.path = new Float32Array(PREDICT.steps * 3);
    this.coaches = [0, 1].map((team) => new TeamCoach(this, team));
    this.kickoff();
  }

  team(t) {
    return this.cars.filter((c) => c.team === t);
  }

  // ------------------------------------------------------------------ fasi

  kickoff() {
    this.phase = 'kickoff';
    this.wait = COUNTDOWN;
    Object.assign(this.ball, { x: 0, y: BALL_R, z: 0, vx: 0, vy: 0, vz: 0 });
    this.touches = []; // ultimi tocchi: { car, time, saving (il pallone stava già entrando nella sua porta, o era un contrasto) }
    this.threat = null;
    this.goal = null;
    this.lastBall = 0;
    // stessi posti per le due squadre, girati
    const spots = [...KICKOFF];
    for (let i = spots.length - 1; i > 0; i--) {
      const j = Math.floor(this.random() * (i + 1));
      [spots[i], spots[j]] = [spots[j], spots[i]];
    }
    for (const t of [0, 1]) {
      this.team(t).forEach((car, i) => {
        const [x, z] = spots[i % spots.length];
        this.place(car, x * side(t), z * side(t), 0, 0);
        car.boost = Math.max(START_BOOST, Math.min(car.boost, 60));
      });
    }
    for (const p of this.pads) p.wait = 0;
    this.predict();
    for (const c of this.coaches) c.reset();
    this.on('kickoff', {});
  }

  // Mette una macchina a terra in (x, z), col muso verso (tx, tz).
  place(car, x, z, tx, tz) {
    const d = Math.hypot(tx - x, tz - z) || 1;
    Object.assign(car, {
      x, y: 0, z, vx: 0, vy: 0, vz: 0, f: [(tx - x) / d, 0, (tz - z) / d], u: [0, 1, 0], grounded: true, steer: 0, flip: null,
      drift: false, boosting: false, canFlip: false, jumped: false, out: 0, n: null, wall: null, wallTime: 0,
    });
    Object.assign(car.input, { x: 0, z: 0, wish: null, jump: false, boost: false });
  }

  // Dopo il gol (e il replay): si riparte, o la partita è finita.
  resume() {
    if (this.phase !== 'goal') return;
    if (this.overtime || this.clock <= 0) this.finish();
    else this.kickoff();
  }

  // Tempo scaduto: se è pari si va al gol d'oro.
  timeUp() {
    if (this.score[0] !== this.score[1]) {
      this.finish();
      return;
    }
    this.overtime = true;
    this.on('overtime', {});
    this.kickoff();
  }

  finish() {
    this.phase = 'over';
    this.winner = this.score[0] > this.score[1] ? 0 : 1;
    this.on('over', { winner: this.winner });
  }

  // ------------------------------------------------------------------ un passo (1/60 di secondo)

  step() {
    const dt = STEP;
    this.time += dt;
    if (this.phase === 'kickoff') {
      this.wait -= dt;
      if (this.wait <= 0) {
        this.phase = 'play';
        this.on('go', {});
      }
      return;
    }
    const playing = this.phase === 'play';
    if (playing) {
      for (const c of this.coaches) c.update(dt);
      this.tick(dt);
      if (this.phase !== 'play') return;
    }
    const { ball } = this;
    for (const car of this.cars) {
      if (car.out > 0) {
        car.out -= dt;
        if (car.out <= 0) this.respawn(car);
        continue;
      }
      if (!playing) Object.assign(car.input, { x: 0, z: 0, wish: null, jump: false, boost: false });
      stepCar(car, dt, ball, (type, force) => this.on(type, { car, force }));
      if (playing) this.collect(car);
    }
    this.bumps();
    if (playing) this.moveBall(dt);
    for (const p of this.pads) p.wait = Math.max(0, p.wait - dt);
    if (playing && --this.nextPredict <= 0) this.predict();
  }

  tick(dt) {
    if (this.overtime) {
      this.overtimeClock += dt;
      return;
    }
    if (this.clock > 0) {
      const before = Math.ceil(this.clock);
      this.clock = Math.max(0, this.clock - dt);
      const now = Math.ceil(this.clock);
      if (now !== before && (now <= 10 || now === 60 || now === 30)) this.on('clock', { left: now });
      return;
    }
    this.lastBall += dt;
    if (this.ball.y < BALL_R + 0.15 || this.lastBall > LAST_BALL) this.timeUp();
  }

  respawn(car) {
    const own = side(car.team);
    const x = (this.random() < 0.5 ? -1 : 1) * 12;
    this.place(car, x, own * (HZ - 5), 0, 0);
    car.out = 0;
    car.boost = START_BOOST;
    this.on('respawn', { car });
  }

  collect(car) {
    if (car.boost >= 100 || car.y > 1.6) return;
    for (const p of this.pads) {
      if (p.wait > 0 || Math.hypot(car.x - p.x, car.z - p.z) > p.r) continue;
      p.wait = p.back;
      car.boost = Math.min(100, car.boost + p.amount);
      this.on('pad', { car, pad: p });
    }
  }

  bumps() {
    const { cars } = this;
    for (let i = 0; i < cars.length; i++) {
      for (let j = i + 1; j < cars.length; j++) {
        if (cars[i].out > 0 || cars[j].out > 0) continue;
        const r = bumpCars(cars[i], cars[j]);
        if (r?.dead) {
          r.dead.out = RESPAWN;
          r.by.demos++;
          this.on('demo', { car: r.dead, by: r.by });
        } else if (r?.hit > 6) this.on('bump', { a: cars[i], b: cars[j], force: r.hit });
      }
    }
  }

  moveBall(dt) {
    const { ball } = this;
    // due mezzi passi: un pallone veloce non attraversa niente
    for (let k = 0; k < 2; k++) {
      const wall = stepBall(ball, dt / 2);
      if (wall > 4) this.on('bounce', { force: wall });
      for (const car of this.cars) {
        if (car.out > 0) continue;
        const aim = car.isPlayer ? { x: Math.max(-5, Math.min(5, ball.x)), z: -side(car.team) * HZ, k: Math.min(0.5, AIM_HELP * car.k.shot) } : null;
        const force = hitBall(car, ball, aim);
        if (force > 0) this.touch(car, force);
      }
    }
    const conceded = inGoal(ball.z);
    if (conceded >= 0) this.scored(1 - conceded);
  }

  touch(car, force) {
    const last = this.touches[this.touches.length - 1];
    const fresh = last?.car !== car || this.time - last.time > 0.4;
    const clash = last && last.car.team !== car.team && this.time - last.time < CLASH;
    const saving = this.threat?.goal === car.team || clash;
    if (last?.car === car) {
      last.time = this.time;
      if (fresh) last.saving = saving;
    } else {
      this.touches.push({ car, time: this.time, saving });
      if (this.touches.length > 6) this.touches.shift();
    }
    if (force > 1.5) this.on('hit', { car, force, fresh });
    if (!fresh && force < 6) return;
    if (fresh) car.touches++;
    const before = this.threat;
    this.predict();
    // parata: il pallone stava entrando nella sua porta e adesso non più
    if (before && before.goal === car.team && this.threat?.goal !== car.team) {
      car.saves++;
      this.on('save', { car });
    }
    if (this.threat && this.threat.goal !== car.team && before?.by !== car) {
      car.shots++;
      this.threat.by = car;
      this.on('shot', { car });
    } else if (this.threat) this.threat.by = car;
  }

  // Di chi è il gol, guardando gli ultimi tocchi all'indietro. L'ultimo è di chi difendeva: se il pallone stava già entrando
  // (una parata non riuscita) o i due l'hanno toccato insieme il gol resta di chi attaccava, altrimenti è un autogol.
  lastTouch(team) {
    for (let i = this.touches.length - 1; i >= 0; i--) {
      const t = this.touches[i];
      if (t.car.team === team) return { scorer: t, by: t.car };
      if (!t.saving) return { scorer: null, by: t.car };
    }
    return { scorer: null, by: this.touches[this.touches.length - 1]?.car ?? null };
  }

  scored(team) {
    this.score[team]++;
    this.phase = 'goal';
    const own = this.touches.filter((t) => t.car.team === team);
    const { scorer, by } = this.lastTouch(team);
    let assist = null;
    if (scorer) {
      scorer.car.goals++;
      // assist: il compagno che l'ha toccata prima, se gli avversari non ci hanno messo del loro in mezzo
      const prev = own[own.length - 2];
      if (prev && prev.car !== scorer.car && scorer.time - prev.time < ASSIST_TIME) {
        prev.car.assists++;
        assist = prev.car;
      }
    }
    const { ball } = this;
    this.goal = {
      team, scorer: scorer?.car ?? null, assist, own: !scorer, by,
      speed: Math.hypot(ball.vx, ball.vy, ball.vz), x: ball.x, y: ball.y, z: ball.z,
    };
    this.goals.push({ team, car: this.goal.scorer ?? this.goal.by, own: this.goal.own, at: this.length - this.clock + this.overtimeClock });
    // l'esplosione butta via le macchine vicine
    for (const car of this.cars) {
      const dx = car.x - ball.x;
      const dz = car.z - ball.z;
      const d = Math.hypot(dx, dz);
      if (d > 20 || car.out > 0) continue;
      const k = (1 - d / 24) * 20;
      car.vx += (dx / (d || 1)) * k;
      car.vz += (dz / (d || 1)) * k;
      car.vy += k * 0.55;
      car.grounded = false;
      car.canFlip = false;
      car.jumped = false;
    }
    this.on('goal', this.goal);
  }

  // ------------------------------------------------------------------ previsione del pallone

  // Dove sarà il pallone nei prossimi secondi se nessuno lo tocca (path: x, y, z ogni 1/30 di secondo) e se sta entrando
  // in una porta (threat: { goal: la squadra che la difende, t, by }).
  predict() {
    this.nextPredict = 6;
    const b = { ...this.ball };
    const { path } = this;
    const by = this.threat?.by ?? null;
    this.threat = null;
    this.landing = null;
    for (let i = 0; i < PREDICT.steps; i++) {
      path[i * 3] = b.x;
      path[i * 3 + 1] = b.y;
      path[i * 3 + 2] = b.z;
      if (this.threat) continue;
      const hit = stepBall(b, PREDICT.dt);
      if (!this.landing && hit > 2 && b.y < BALL_R + 0.4) this.landing = { x: b.x, z: b.z, t: i * PREDICT.dt };
      if (onTarget(b.x, b.y, b.z)) this.threat = { goal: b.z > 0 ? 0 : 1, t: (i + 1) * PREDICT.dt, by };
    }
  }

  // Posizione prevista del pallone tra t secondi.
  ballAt(t) {
    const i = Math.max(0, Math.min(PREDICT.steps - 1, Math.round(t / PREDICT.dt))) * 3;
    return { x: this.path[i], y: this.path[i + 1], z: this.path[i + 2] };
  }
}

export const PREDICT_TIME = PREDICT.steps * PREDICT.dt;
export const isSupersonic = (car) => Math.hypot(car.vx, car.vy, car.vz) > CAR.supersonic;
