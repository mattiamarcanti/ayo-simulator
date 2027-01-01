// Ayo Motorball: la telecamera dietro alla macchina del giocatore, e la direzione del pollice.
//
// La telecamera segue la superficie su cui si corre: tiene un suo "sopra" (`n`, che insegue il tetto della macchina) e un suo
// "avanti" (`d`, sempre ad angolo retto con `n`). Salendo su una parete girano insieme alla macchina, così la parete diventa
// il pavimento, si vede sempre la macchina da dietro e da sopra e mai da sotto. In aria `n` torna piano verso l'alto.
// Anche il pollice si legge con `n` e `d`: in su = avanti sullo schermo, a destra = a destra sullo schermo, su ogni superficie.
import { HX, HY, HZ } from './field.js';

const VIEW = {
  back: 8.8, up: 3.5, // metri dietro e sopra la macchina
  wallBack: 1.4, wallUp: 1.1, // in più sulle pareti e sul soffitto
  fov: 64, boost: 68, fast: 75, wallFov: 5,
  roll: 0.45, // sulle pareti: 0 = la parete diventa il pavimento, 1 = l'orizzonte resta dritto
  ground: 7, air: 2.6, // velocità con cui `n` insegue il tetto della macchina, e con cui in aria torna in piedi
  out: 3.5, // metri fuori dal vetro a cui può arrivare
};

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
      n: v().set(0, 1, 0), d: v().set(0, 0, -1), last: v(), up: v().set(0, 1, 0), goal: v(), to: v(), t: v(), right: v(), look: v(), a: v(), b: v(),
      q: new THREE.Quaternion(), tilt: 0, lag: 0, fov: VIEW.fov, shake: 0, fresh: true, airTime: 0,
    });
    this.sky = v().set(0, 1, 0);
  }

  // Gira `n` verso `goal` e porta con sé `d`.
  lean(goal, k) {
    const { n, d, a, q } = this;
    const angle = n.angleTo(goal);
    if (angle < 1e-4) return;
    a.crossVectors(n, goal);
    // dal soffitto si torna dritti rotolando di lato
    if (a.lengthSq() < 1e-5) a.copy(d);
    q.setFromAxisAngle(a.normalize(), angle * k);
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
    } else if (car.grounded || this.airTime > 0.12) this.lean(goal, 1 - Math.exp(-(car.grounded ? VIEW.ground : VIEW.air) * dt));
    const wall = 1 - ease(0.35, 0.9, n.y); // 0 sul prato, 1 su parete e soffitto

    // dove guardare, sul piano della superficie
    let quick = 7;
    let tilt = 0;
    if (ball) {
      to.set(ball[0] - pos.x, ball[1] - pos.y, ball[2] - pos.z);
      const far = to.length();
      const high = to.dot(n);
      t.copy(to).addScaledVector(n, -high);
      const flat = t.length();
      // col pallone addosso non gira di scatto; sulle pareti, se il pallone è "sopra la testa", conta il muso
      quick = clamp((flat - 1.5) * 1.1, 0.6, 8) * (1 - wall * 0.45);
      tilt = clamp(Math.atan2(high - 1.5, Math.max(4, flat)), -0.25, 1.05);
      if (wall > 0.01) {
        const see = ease(0.3, 0.75, flat / Math.max(1, far));
        t.multiplyScalar(1 / Math.max(0.01, flat)).multiplyScalar(1 - wall * (1 - see));
        t.addScaledVector(a.set(...car.f), wall * (1 - see));
      }
    } else {
      a.set(...car.f);
      t.copy(a).addScaledVector(n, -a.dot(n));
      if (!car.grounded || t.length() < 0.35) {
        a.set(car.vx, car.vy, car.vz);
        t.copy(a).addScaledVector(n, -a.dot(n));
        if (t.length() < 6) t.copy(d);
      }
      quick = 4.5;
    }
    t.addScaledVector(n, -t.dot(n));
    if (t.lengthSq() > 1e-4) {
      t.normalize();
      const angle = Math.atan2(a.crossVectors(d, t).dot(n), d.dot(t));
      this.q.setFromAxisAngle(n, angle * (fresh ? 1 : 1 - Math.exp(-quick * dt)));
      d.applyQuaternion(this.q).normalize();
    }
    this.tilt += (tilt - this.tilt) * (fresh ? 1 : 1 - Math.exp(-5 * dt));

    // i salti si vedono: la telecamera segue con un attimo di ritardo lungo `n`
    this.lag = clamp((this.lag - a.copy(pos).sub(this.last).dot(n)) * Math.exp(-11 * dt), -2.5, 2.5);
    this.last.copy(pos);

    const reach = VIEW.back + wall * VIEW.wallBack;
    const back = reach * Math.cos(this.tilt * 0.55);
    const lift = Math.max(0.9, VIEW.up + wall * VIEW.wallUp - Math.max(0, this.tilt) * 2 - Math.sin(this.tilt * 0.55) * reach * 0.8 + this.lag);
    const p = camera.position.copy(pos).addScaledVector(d, -back).addScaledVector(n, lift);
    // non sotto al prato, non lontano fuori dal vetro: lì sale un po', così vede sopra il bordo
    const ox = Math.max(0, Math.abs(p.x) - HX - 0.5);
    const oz = Math.max(0, Math.abs(p.z) - HZ - 0.5);
    p.y += Math.min(3, Math.max(ox, oz) * 0.45);
    b.copy(p);
    p.x = clamp(p.x, -HX - VIEW.out, HX + VIEW.out);
    p.z = clamp(p.z, -HZ - VIEW.out, HZ + VIEW.out);
    // con le spalle al muro non si può stare più indietro: si guarda più dall'alto
    p.y += Math.min(5, b.distanceTo(p) * 0.8) * (1 - wall);
    p.y = clamp(p.y, 0.9, HY + 3);

    // guarda avanti e un po' in giù; col pallone alto alza lo sguardo, ma la macchina resta sempre in vista
    b.copy(pos).sub(p);
    const down = Math.atan2(-b.dot(n) - 0.4, Math.max(0.6, b.dot(d)));
    const pitch = Math.min(0.46 - down, Math.max(-0.35, this.tilt * 0.72 - 0.15));
    this.jolt(dt);
    look.copy(d).multiplyScalar(Math.cos(pitch)).addScaledVector(n, Math.sin(pitch));
    // il "sopra" dello schermo: quello della superficie, un po' raddrizzato verso l'orizzonte vero
    a.copy(n).multiplyScalar(1 - VIEW.roll).addScaledVector(this.sky, VIEW.roll * Math.max(0, 1 + Math.min(0, n.y)));
    a.addScaledVector(look, -a.dot(look));
    if (a.lengthSq() < 0.01) a.copy(n);
    camera.up.copy(a.normalize());
    camera.lookAt(a.copy(p).add(look));
    camera.up.copy(this.sky);

    const fov = (supersonic ? VIEW.fast : car.boosting ? VIEW.boost : VIEW.fov) + wall * VIEW.wallFov;
    this.fov += (fov - this.fov) * (1 - Math.exp(-5 * dt));
    right.crossVectors(d, n);
    this.fresh = false;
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
    input.wish = [a.x, a.y, a.z];
    input.up = [n.x, n.y, n.z];
    if (n.y > -0.98) a.applyQuaternion(q.setFromUnitVectors(n, sky));
    input.x = a.x;
    input.z = a.z;
  }
}
