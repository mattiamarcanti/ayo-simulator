// Ayo Motorball: le statistiche di un personaggio coi valori veri della sua macchina (km/h e secondi) invece che da 0 a 100
// (richiesta dell'autore). Si misurano con la fisica della partita (physics.js), quindi ne seguono da sole ogni ritocco.
// Senza grafica: lo usa anche la guida.
import { BALL_R } from './field.js';
import { CAR, hitBall, stepCar } from './physics.js';
import { tuning } from './rules.js';

const KMH = 3.6;
const nothing = () => {};
const cache = new Map();

const makeCar = (k, speed) => ({
  k, x: 0, y: 0, z: 20, vx: 0, vy: 0, vz: -speed, f: [0, 0, -1], u: [0, 1, 0], boost: 0, grounded: true, steer: 0, flip: null,
  held: false, canFlip: false, jumped: false, sinceJump: 9, n: null, wall: null, wallTime: 0, crash: 0,
  input: { x: 0, z: 0, wish: null, up: null, jump: false, boost: false },
});

// Quanto parte forte (km/h) il pallone fermo, colpito in pieno alla velocità di base (72 km/h).
function shotSpeed(k) {
  const car = makeCar(k, CAR.max);
  const ball = { x: 0, y: BALL_R, z: car.z - 5, vx: 0, vy: 0, vz: 0 };
  for (let i = 0; i < 120 && hitBall(car, ball) < 1; i++) car.z += car.vz / 120;
  return Math.hypot(ball.vx, ball.vy, ball.vz) * KMH;
}

// Secondi per girarsi del tutto, sterzando forte a velocità media.
function turnTime(k) {
  const car = makeCar(k, 15);
  const far = { x: 0, y: BALL_R, z: 0, vx: 0, vy: 0, vz: 0 };
  const dt = 1 / 120;
  let t = 0;
  for (; car.f[2] < 0.95 && t < 3; t += dt) {
    const way = Math.atan2(car.f[0], car.f[2]) + 1;
    car.input.x = Math.sin(way);
    car.input.z = Math.cos(way);
    stepCar(car, dt, far, nothing);
  }
  return t;
}

const comma = (v, digits) => v.toFixed(digits).replace('.', ',');

// { speed: '112 km/h', boost: '3,3 s', shot: '94 km/h', control: '0,68 s' }: velocità massima col turbo, durata del turbo
// pieno, forza del tiro, tempo per girarsi (qui meno è meglio). values: le statistiche da 0 a 100.
export function motorTexts(values) {
  const key = ['speed', 'boost', 'shot', 'control'].map((name) => values[name]).join();
  let texts = cache.get(key);
  if (!texts) {
    const k = tuning(values);
    texts = {
      speed: `${Math.round(CAR.boostMax * k.speed * KMH)} km/h`,
      boost: `${comma(100 / (CAR.use * k.use), 1)} s`,
      shot: `${Math.round(shotSpeed(k))} km/h`,
      control: `${comma(turnTime(k), 2)} s`,
    };
    cache.set(key, texts);
  }
  return texts;
}
