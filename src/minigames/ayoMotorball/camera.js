// Ayo Motorball: la telecamera dietro alla macchina del giocatore, e la direzione del pollice.
//
// La telecamera segue la superficie su cui si corre: tiene un suo "sopra" (`n`, che insegue il tetto della macchina) e un suo
// "avanti" (`d`, sempre ad angolo retto con `n`). Salendo su una parete girano insieme alla macchina, così la parete diventa
// il pavimento, si vede sempre la macchina da dietro e da sopra e mai da sotto. In aria `n` torna piano verso l'alto.
// Anche il pollice si legge con `n` e `d`: in su = avanti sullo schermo, a destra = a destra sullo schermo, su ogni superficie.
import { surface } from './field.js';

const VIEW = {
  back: 8.8, up: 3.5, // metri dietro e sopra la macchina
  wallBack: 1.4, wallUp: 1.1, // in più sulle pareti e sul soffitto
  fov: 64, boost: 68, fast: 75, wallFov: 5,
  roll: 0.45, // sulle pareti: 0 = la parete diventa il pavimento, 1 = l'orizzonte resta dritto
  ground: 7, air: 2.6, // velocità con cui `n` insegue il tetto della macchina, e con cui in aria torna in piedi
  turn: 3.1, lean: 3.9, spin: 4.6, // radianti al secondo, al massimo: girando verso il pallone o il muso, salendo su una parete, e in tutto
  home: { after: 0.35, rate: 2.2, thumb: 0.6 }, // pollice in su su una parete: dopo quanti secondi si torna verso il pallone, quanto in fretta (radianti al secondo), e quanto può essere storto il pollice
  room: 0.9, // metri dalle pareti, dal soffitto e dalla rete: la telecamera resta sempre dentro
};
const S = { d: 0, x: 0, y: 0, z: 0 };

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const ease = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

export class FollowCamera {
  constructor(THREE, camera) {
    this.camera = camera;
    const v = () => new THREE.Vector3();
    Object.assign(this, {
      n: v().set(0, 1, 0), d: v().set(0, 0, -1), last: v(), up: v().set(0, 1, 0), goal: v(), to: v(), t: v(), right: v(), look: v(), a: v(), b: v(), fix: v(),
      q: new THREE.Quaternion(), tilt: 0, lag: 0, yaw: 0, wall: 0, bias: 0, thumb: null, rot: new THREE.Quaternion(), fov: VIEW.fov, shake: 0, fresh: true, airTime: 0, wallTime: 0,
    });
    this.sky = v().set(0, 1, 0);
  }

  // Riporta un punto dentro lo stadio (o dentro la porta), a VIEW.room metri dalle superfici.
  inside(p) {
    for (let i = 0; i < 4; i++) {
      surface(p.x, p.y, p.z, S);
      const push = VIEW.room - S.d;
      if (push <= 0.01) return;
      p.x += S.x * push;
      p.y += S.y * push;
      p.z += S.z * push;
    }
  }

  // Gira `n` verso `goal` (k: quanta parte dell'angolo, al massimo `max` radianti) e porta con sé `d`.
  lean(goal, k, max) {
    const { n, d, a, q } = this;
    const angle = n.angleTo(goal);
    if (angle < 1e-4) return;
    a.crossVectors(n, goal);
    // dal soffitto si torna dritti rotolando di lato
    if (a.lengthSq() < 1e-5) a.copy(d);
    q.setFromAxisAngle(a.normalize(), Math.min(angle * k, max));
    n.applyQuaternion(q).normalize();
    d.applyQuaternion(q);
    d.addScaledVector(n, -d.dot(n)).normalize();
  }

  // car: la macchina (match.js), pos: dove è disegnata, ball: [x, y, z] o null (telecamera dietro alla macchina)
  update(dt, car, pos, ball, { supersonic = false } = {}) {
    const { n, d, goal, to, t, right, look, a, b, camera } = this;
    const fresh = this.fresh;
    this.airTime = car.grounded ? 0 : this.airTime + dt;
    if (car.grounded) goal.set(...car.u);
    else goal.copy(this.sky);
    if (fresh) {
      n.copy(goal);
      d.set(...car.f);
      this.last.copy(pos);
      this.lag = 0;
    } else if (car.grounded || this.airTime > 0.12) this.lean(goal, 1 - Math.exp(-(car.grounded ? VIEW.ground : VIEW.air) * dt), VIEW.lean * dt);
    const wall = 1 - ease(0.35, 0.9, n.y); // 0 sul prato, 1 su parete e soffitto
    this.wall = wall;

    // dove guardare, sul piano della superficie
    let quick = 7;
    let tilt = 0;
    if (ball) {
      to.set(ball[0] - pos.x, ball[1] - pos.y, ball[2] - pos.z);
      const high = to.dot(n);
      t.copy(to).addScaledVector(n, -high);
      const flat = t.length();
      // col pallone addosso non gira di scatto; su pareti e soffitto sta dietro al muso e il pallone non conta più: così
      // "avanti" resta avanti, e salendo non ci si ritrova girati verso il basso
      quick = clamp((flat - 1.5) * 1.1, 0.6, 8) * (1 - wall * 0.45);
      tilt = clamp(Math.atan2(high - 1.5, Math.max(4, flat)), -0.25, 1.05) * (1 - wall);
      if (wall > 0.01) {
        const nose = ease(0, 0.6, wall);
        t.multiplyScalar((1 - nose) / Math.max(0.01, flat)).addScaledVector(a.set(...car.f), nose);
      }
    } else {
      a.set(...car.f);
      t.copy(a).addScaledVector(n, -a.dot(n));
      if (!car.grounded || t.length() < 0.35) {
        a.set(car.vx, car.grounded ? car.vy : 0, car.vz); // cadendo conta solo dove sta andando in piano
        t.copy(a).addScaledVector(n, -a.dot(n));
        if (t.length() < 6) t.copy(d);
      }
      quick = 4.5;
    }
    t.addScaledVector(n, -t.dot(n));
    if (t.lengthSq() > 1e-4) {
      t.normalize();
      const angle = Math.atan2(a.crossVectors(d, t).dot(n), d.dot(t));
      // la velocità con cui gira è limitata e cambia piano: passando sotto al pallone non c'è più il colpo di frusta
      this.yaw += (clamp(angle * quick, -VIEW.turn, VIEW.turn) - this.yaw) * (1 - Math.exp(-14 * dt));
      if (fresh) this.yaw = 0;
      const step = Math.abs(this.yaw * dt) > Math.abs(angle) && this.yaw * angle > 0 ? angle : this.yaw * dt;
      this.q.setFromAxisAngle(n, fresh ? angle : step);
      // col pallone agganciato, sulle pareti è la telecamera a girarsi da sola: finché il pollice sta fermo la macchina tira dritto
      if (ball && wall > 0.05 && !fresh) this.bias = clamp(this.bias - step, -Math.PI, Math.PI);
      d.applyQuaternion(this.q).normalize();
    }
    this.homing(dt, car, ball);
    this.tilt += (tilt - this.tilt) * (fresh ? 1 : 1 - Math.exp(-5 * dt));

    // i salti si vedono: la telecamera segue con un attimo di ritardo lungo `n`
    this.lag = clamp((this.lag - a.copy(pos).sub(this.last).dot(n)) * Math.exp(-11 * dt), -2.5, 2.5);
    this.last.copy(pos);

    const reach = VIEW.back + wall * VIEW.wallBack;
    const back = reach * Math.cos(this.tilt * 0.55);
    const lift = Math.max(0.9, VIEW.up + wall * VIEW.wallUp - Math.max(0, this.tilt) * 2 - Math.sin(this.tilt * 0.55) * reach * 0.8 + this.lag);
    const p = camera.position.copy(pos).addScaledVector(d, -back).addScaledVector(n, lift);
    // non esce mai dallo stadio: con le spalle al muro, o dentro la porta, si avvicina e guarda più dall'alto
    b.copy(p);
    this.inside(p);
    const squeeze = b.distanceTo(p);
    if (squeeze > 0.01) {
      p.addScaledVector(n, Math.min(4.2, squeeze * 0.7));
      this.inside(p);
    }
    p.sub(b);
    if (fresh) this.fix.copy(p);
    else this.fix.lerp(p, 1 - Math.exp(-11 * dt));
    p.copy(b).add(this.fix);

    // guarda avanti e un po' in giù; col pallone alto alza lo sguardo, ma la macchina resta sempre in vista
    b.copy(pos).sub(p);
    right.crossVectors(d, n);
    // schiacciata di lato contro un muro, si gira quanto basta per tenere la macchina in vista
    const aside = Math.atan2(b.dot(right), b.dot(d));
    const away = Math.hypot(b.dot(right), b.dot(d));
    const look2 = (aside - clamp(aside, -0.3, 0.3)) * ease(0.5, 2, away);
    const down = Math.atan2(-b.dot(n) - 0.4, Math.max(0.6, away));
    const pitch = Math.min(0.46 - 0.12 * ease(1, 5, squeeze) - down, Math.max(-0.35, this.tilt * 0.72 - 0.15));
    this.jolt(dt);
    look.copy(d).multiplyScalar(Math.cos(look2)).addScaledVector(right, Math.sin(look2)).multiplyScalar(Math.cos(pitch)).addScaledVector(n, Math.sin(pitch));
    // il "sopra" dello schermo: quello della superficie, un po' raddrizzato verso l'orizzonte vero
    a.copy(n).multiplyScalar(1 - VIEW.roll).addScaledVector(this.sky, VIEW.roll * Math.max(0, 1 + Math.min(0, n.y)));
    a.addScaledVector(look, -a.dot(look));
    if (a.lengthSq() < 0.01) a.copy(n);
    camera.up.copy(a.normalize());
    camera.lookAt(a.copy(p).add(look));
    camera.up.copy(this.sky);
    // e qualunque cosa succeda non gira mai più in fretta di così
    if (!fresh) camera.quaternion.copy(this.rot.rotateTowards(camera.quaternion, VIEW.spin * dt));
    else this.rot.copy(camera.quaternion);

    const fov = (supersonic ? VIEW.fast : car.boosting ? VIEW.boost : VIEW.fov) + wall * VIEW.wallFov;
    this.fov += (fov - this.fov) * (1 - Math.exp(-5 * dt));
    this.fresh = false;
  }

  // Col pallone agganciato, pollice in su vuol dire "verso il pallone" anche su una parete: la direzione tenuta (`bias`) gira
  // piano verso di lui, così si torna giù invece di correre sul muro all'infinito. Col turbo, o sterzando, si va dove si vuole.
  homing(dt, car, ball) {
    const { n, d, to, t, a } = this;
    this.wallTime = car.grounded && this.wall > 0.3 ? this.wallTime + dt : 0;
    if (!ball || this.wallTime < VIEW.home.after || car.boosting || this.thumb === null || Math.abs(this.thumb) > VIEW.home.thumb) return;
    t.copy(to).addScaledVector(n, -to.dot(n));
    if (t.lengthSq() < 4) return;
    const want = Math.atan2(a.crossVectors(d, t).dot(n), d.dot(t));
    const off = want - (this.bias - this.thumb);
    this.bias += clamp(Math.atan2(Math.sin(off), Math.cos(off)), -VIEW.home.rate * dt, VIEW.home.rate * dt);
  }

  jolt(dt) {
    this.shake = Math.max(0, this.shake - dt * 1.8);
    const s = this.shake ** 2 * 0.7;
    const p = this.camera.position;
    p.x += (Math.random() - 0.5) * s;
    p.y += (Math.random() - 0.5) * s;
    p.z += (Math.random() - 0.5) * s;
  }

  // Il pollice (x a destra, z in giù) diventa una direzione nel mondo: `wish` sul piano della telecamera (`up`), x e z la
  // stessa direzione "stesa" in piano, per quando si è in aria.
  steer(x, z, input) {
    const { d, n, right, a, q, sky } = this;
    right.crossVectors(d, n);
    a.copy(d).multiplyScalar(-z).addScaledVector(right, x);
    // `bias`: di quanto si è girata da sola la telecamera mentre il pollice stava fermo (vedi update); appena il pollice si
    // sposta, o si torna sul prato, si rilegge tutto dallo schermo
    const angle = Math.hypot(x, z) > 0.2 ? Math.atan2(x, -z) : null;
    const moved = angle === null || this.thumb === null ? Infinity : Math.abs(Math.atan2(Math.sin(angle - this.thumb), Math.cos(angle - this.thumb)));
    if (moved > 0.4) {
      this.thumb = angle;
      this.bias = 0;
    }
    if (this.wall < 0.05) {
      this.bias *= 0.93;
      this.thumb = angle;
    }
    if (Math.abs(this.bias) > 0.01) a.applyAxisAngle(n, this.bias);
    input.wish = [a.x, a.y, a.z];
    input.up = [n.x, n.y, n.z];
    // a testa in giù si torna dritti rotolando di lato, come fa `lean`
    a.applyQuaternion(n.y > -0.98 ? q.setFromUnitVectors(n, sky) : q.setFromAxisAngle(d, Math.PI));
    input.x = a.x;
    input.z = a.z;
  }
}
