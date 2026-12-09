// Un kart in gara: fisica "arcade" (velocità, sterzo, derapata col mini-turbo, salti, deltaplano, muretti,
// erba che rallenta), giri e posizione, colpi subiti. Lo guida il giocatore (input) o il computer (AiDriver).
//
// La direzione è `heading`: 0 = verso +Z, positiva = girata a sinistra. Lo sterzo (steer) va da -1
// (sinistra) a +1 (destra). La pista dice a che altezza sta la strada (track.query): sulla strada il kart
// la segue; se la strada scende più in fretta di quanto il kart cade, il kart vola (dossi, trampolini).
import { angleDiff } from './track.js';
import { C } from './particles.js';

export const PHYS = {
  topSpeed: 22.5, // m/s (circa 80 km/h)
  accel: 0.78, // quanto in fretta si arriva alla velocità massima
  turn: 1.8, // rad/s a sterzo pieno
  driftTurn: [0.4, 1.9], // rad/s in derapata: sterzo verso l'esterno .. verso l'interno
  driftAngle: 0.42, // quanto il kart è girato di traverso in derapata
  gravity: 24,
  glide: { gravity: 3.6, maxFall: 3.0, turn: 0.9 },
  hop: 3.6,
  offroad: 0.52, // velocità sull'erba
  coinBonus: 0.01, // +1% di velocità massima per moneta (al massimo 10)
  maxCoins: 10,
  // il kart del giocatore è più facile da guidare (nessun aiuto automatico: sterza solo il pollice):
  // curva più dolce a sterzo pieno (`turn`, rad/s), derapata più facile da tenere in curva (`driftTurn`,
  // rad/s: pollice al centro .. sterzo pieno verso la curva), erba che rallenta meno (`offroad`), volante
  // che segue il pollice in circa `1/response` s e muretti che frenano meno (`wallKeep`: velocità che resta
  // dopo l'urto più forte)
  player: { turn: 1.45, driftTurn: [0.35, 1.5], offroad: 0.72, response: 8, wallKeep: 0.8 },
  // mini-turbo: secondi di derapata per ogni livello (blu, arancione, viola), durata e forza del turbo
  miniTurbo: [
    { charge: 0.8, time: 0.65, power: 0.26, color: '#3fa8ff', spark: C.blue },
    { charge: 1.8, time: 1.1, power: 0.32, color: '#ff8a1a', spark: C.orange },
    { charge: 3.0, time: 1.55, power: 0.38, color: '#c86bff', spark: C.purple },
  ],
};

const rand = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export class Kart {
  // race: la scena (pista, mondo, kart, oggetti, suoni); info: { id, name, index, isPlayer, model, skill, paint }
  constructor(race, info) {
    Object.assign(this, info);
    this.race = race;
    const THREE = race.THREE;
    this.pos = new THREE.Vector3();
    this.heading = 0;
    this.speed = 0;
    this.vy = 0;
    this.onGround = true;
    this.steer = 0;
    this.lean = 0;
    this.drift = 0; // direzione della derapata: -1, 0, 1
    this.driftCharge = 0;
    this.driftLevel = -1;
    this.driftVisual = 0;
    this.boostTime = 0;
    this.boostPower = 0;
    this.boostColor = '#ff7a1a';
    this.auraTime = 0;
    this.blindTime = 0;
    this.hitTime = 0;
    this.hitType = null;
    this.hitSpin = 0;
    this.invuln = 0;
    this.respawn = 0;
    this.gliding = false;
    this.trickWindow = 0;
    this.trick = 0;
    this.trickDone = false;
    this.coins = 0;
    this.coinsTotal = 0;
    this.item = null;
    this.itemUses = 0;
    this.rolling = 0;
    this.idx = 0;
    this.lateral = 0;
    this.lap = 0;
    this.halfway = true;
    this.progress = 0;
    this.place = 0;
    this.finished = false;
    this.finishTime = 0;
    this.lapStart = 0;
    this.bestLap = 0;
    this.band = 1;
    this.mood = null;
    this.moodTime = 0;
    this.wrongWay = 0;
    this.offroad = false;
    this.push = new THREE.Vector3();
    this.q = {};
    this.input = { steer: 0, drift: false, driftPressed: false, item: false, trick: false };
    this.ai = null;
    this.lastGround = 0;
  }

  // Mette il kart fermo sulla pista al campione idx, spostato di lato.
  placeAt(idx, lateral) {
    const T = this.race.track;
    T.pointAt(idx, lateral, 0, this.pos);
    this.heading = T.sample(Math.round(idx)).heading;
    this.idx = idx;
    this.lateral = lateral;
    this.speed = 0;
    this.vy = 0;
    this.onGround = true;
    this.gliding = false;
    this.drift = 0;
    this.push.set(0, 0, 0);
    this.lastGround = idx;
  }

  get controllable() {
    return this.hitTime <= 0 && this.respawn <= 0;
  }

  boost(time, power, color = '#ff7a1a') {
    this.boostTime = Math.max(this.boostTime, time);
    this.boostPower = Math.max(power, this.boostTime > time ? this.boostPower : 0);
    this.boostColor = color;
    this.speed = Math.max(this.speed, PHYS.topSpeed * (1 + power * 0.7));
    if (this.isPlayer) this.race.sfx('boost');
    this.setMood('happy', 1.2);
  }

  setMood(mood, time) {
    this.mood = mood;
    this.moodTime = time;
  }

  // Colpito da un oggetto: 'spin' (testacoda) o 'tumble' (ribaltato in aria). false se protetto.
  hit(type = 'spin') {
    if (this.invuln > 0 || this.auraTime > 0 || this.respawn > 0 || this.finished) return false;
    this.hitType = type;
    this.hitTime = type === 'tumble' ? 1.5 : 1.15;
    this.invuln = this.hitTime + 0.7;
    this.hitSpin = 0;
    this.drift = 0;
    this.driftCharge = 0;
    this.boostTime = 0;
    if (type === 'tumble') {
      this.vy = 7;
      this.onGround = false;
    }
    this.race.dropCoins(this, type === 'tumble' ? 3 : 2);
    this.setMood('sad', 2.2);
    this.race.onHit(this, type);
    return true;
  }

  // ------------------------------------------------------------------ ogni fotogramma

  update(dt) {
    const race = this.race;
    const T = race.track;
    this.timers(dt);
    if (this.respawn > 0) {
      this.respawn -= dt;
      if (this.respawn <= 0) this.rescue();
      return;
    }
    // comandi: giocatore o computer (anche il giocatore, dopo il traguardo)
    const ctl = this.ai && (!this.isPlayer || this.finished) ? this.ai.controls(dt) : this.input;
    const canDrive = race.state === 'race' && this.controllable;
    const steerIn = canDrive ? ctl.steer : 0;
    // il giocatore gira il volante un po' più piano (niente scatti), il computer più in fretta
    const human = this.isPlayer && !this.finished;
    this.steer += (steerIn - this.steer) * Math.min(1, dt * (human ? PHYS.player.response : 10));
    if (canDrive && ctl.item && this.item && this.rolling <= 0) race.items.use(this);
    if (canDrive) this.updateDrift(dt, ctl);
    else if (this.drift) this.endDrift(false);
    // trucco in aria (acrobazia): un tocco appena dopo il salto
    if (canDrive && (ctl.driftPressed || ctl.trick) && !this.onGround && this.trickWindow > 0 && !this.trickDone) {
      this.trickDone = true;
      this.trick = 0.5;
      race.onTrick(this);
    }
    ctl.driftPressed = false;
    ctl.item = false;
    ctl.trick = false;

    // velocità
    let top = PHYS.topSpeed * this.skill * this.band * (1 + Math.min(this.coins, PHYS.maxCoins) * PHYS.coinBonus);
    if (this.offroad && this.onGround) top *= this.boostTime > 0 || this.auraTime > 0 ? 0.88 : human ? PHYS.player.offroad : PHYS.offroad;
    if (this.boostTime > 0) top *= 1 + this.boostPower;
    if (this.auraTime > 0) top *= 1.16;
    if (this.blindTime > 0 && !this.isPlayer) top *= 0.88;
    if (this.drift) top *= 0.985;
    if (race.state !== 'race' || this.hitTime > 0) top = 0;
    if (this.onGround || this.gliding) {
      const rate = this.hitTime > 0 ? 2.6 : this.speed < top ? (this.boostTime > 0 ? 3 : PHYS.accel) : 1.4;
      this.speed += (top - this.speed) * Math.min(1, rate * dt);
    }

    // sterzo
    let yaw;
    if (this.drift) {
      // computer: sterzo verso l'esterno = curva larga, verso l'interno = stretta. Giocatore: come lo sterzo
      // normale, più si sterza verso la curva più si stringe (pollice al centro = curva larga)
      const k = human ? clamp(this.steer * this.drift, 0, 1) : (this.steer * this.drift + 1) / 2;
      const turns = human ? PHYS.player.driftTurn : PHYS.driftTurn;
      yaw = this.drift * (turns[0] + (turns[1] - turns[0]) * k);
    } else {
      const grip = clamp(this.speed / 7, 0, 1) * (this.speed > 16 ? 1 - (this.speed - 16) * 0.01 : 1);
      yaw = this.steer * (human ? PHYS.player.turn : PHYS.turn) * grip;
    }
    if (!this.onGround) yaw *= this.gliding ? PHYS.glide.turn : 0.35;
    if (this.hitTime > 0) yaw = 0;
    this.heading -= yaw * dt;

    // movimento
    const sin = Math.sin(this.heading);
    const cos = Math.cos(this.heading);
    this.pos.x += (sin * this.speed + this.push.x) * dt;
    this.pos.z += (cos * this.speed + this.push.z) * dt;
    this.push.multiplyScalar(Math.exp(-5 * dt));

    // dove sono sulla pista
    const q = T.query(this.pos.x, this.pos.z, this.idx, this.q);
    const prevIdx = this.idx;
    this.idx = q.idx;
    this.lateral = q.lateral;
    const s = q.sample;
    const overGap = s.gap;
    if (!overGap) this.lastGround = q.idx;
    // muretti
    const limit = T.wallAt - 0.8;
    if (!overGap && Math.abs(q.lateral) > limit) this.hitWall(q, limit);
    if (overGap && Math.abs(q.lateral) > T.wallAt + 4) this.hitWall(q, T.wallAt + 4);
    this.offroad = !overGap && Math.abs(this.lateral) > T.halfWidth + T.curb * 0.5;

    // altezza
    this.vertical(dt, q, overGap);
    this.features(q);
    this.laps(prevIdx);
    // contromano
    const wrong = Math.abs(angleDiff(this.heading, s.heading)) > 2.1 && this.speed > 3;
    this.wrongWay = wrong ? this.wrongWay + dt : 0;
    // inclinazione nelle curve (per il pilota)
    const leanTarget = this.drift ? this.drift * 0.9 : this.steer * Math.min(1, this.speed / 15) * 0.6;
    this.lean += (leanTarget - this.lean) * Math.min(1, dt * 6);
    this.driftVisual += ((this.drift ? this.drift * PHYS.driftAngle : 0) - this.driftVisual) * Math.min(1, dt * 7);
    this.effects(dt);
  }

  timers(dt) {
    for (const key of ['boostTime', 'auraTime', 'blindTime', 'invuln', 'trickWindow', 'trick', 'rolling', 'moodTime']) {
      if (this[key] > 0) this[key] = Math.max(0, this[key] - dt);
    }
    if (this.moodTime <= 0) this.mood = null;
    if (this.rolling <= 0 && this.pendingItem) {
      this.item = this.pendingItem;
      this.itemUses = this.pendingUses;
      this.pendingItem = null;
      if (this.isPlayer) this.race.sfx('powerup');
    }
    if (this.hitTime > 0) {
      this.hitTime -= dt;
      this.hitSpin += dt;
      if (this.hitTime <= 0) {
        this.hitTime = 0;
        this.hitType = null;
      }
    }
  }

  // Derapata: saltello (per il giocatore la chiede da sola AyoKartScene sterzando forte), sterzando si parte di traverso; più dura (e più si
  // sterza verso l'interno) più cresce il mini-turbo: scintille blu, arancioni e viola. Lasciando si parte.
  updateDrift(dt, ctl) {
    if (ctl.driftPressed && this.onGround && !this.drift) {
      this.vy = PHYS.hop;
      this.onGround = false;
      this.hopping = true;
      if (this.isPlayer) this.race.sfx('hop');
    }
    if (!ctl.drift) {
      this.hopping = false;
      if (this.drift) this.endDrift(true);
      return;
    }
    if (!this.drift && this.onGround && this.speed > 9 && Math.abs(ctl.steer) > 0.3 && (this.hopping || !this.isPlayer)) {
      this.hopping = false;
      this.drift = Math.sign(ctl.steer);
      this.driftCharge = 0;
      this.driftLevel = -1;
    }
    if (!this.drift) return;
    if (this.speed < 7 || this.offroad) {
      this.endDrift(false);
      return;
    }
    if (this.onGround) this.driftCharge += dt * (0.75 + 0.45 * Math.max(0, ctl.steer * this.drift));
    const lvl = PHYS.miniTurbo.reduce((l, m, i) => (this.driftCharge >= m.charge ? i : l), -1);
    if (lvl > this.driftLevel) {
      this.driftLevel = lvl;
      if (this.isPlayer) this.race.sfx('charge');
    }
  }

  endDrift(release) {
    if (release && this.driftLevel >= 0) {
      const m = PHYS.miniTurbo[this.driftLevel];
      this.boost(m.time, m.power, m.color);
    }
    this.drift = 0;
    this.driftCharge = 0;
    this.driftLevel = -1;
  }

  // Contro il muretto: il kart viene rimesso dentro e scivola lungo il muro, perdendo velocità.
  hitWall(q, limit) {
    const T = this.race.track;
    const s = q.sample;
    const side = Math.sign(q.lateral);
    const over = Math.abs(q.lateral) - limit;
    this.pos.x -= s.right.x * side * over;
    this.pos.z -= s.right.z * side * over;
    this.lateral = side * limit;
    let vx = Math.sin(this.heading) * this.speed;
    let vz = Math.cos(this.heading) * this.speed;
    const vr = vx * s.right.x + vz * s.right.z;
    if (vr * side > 0) {
      const impact = Math.abs(vr);
      vx -= s.right.x * vr * 1.35;
      vz -= s.right.z * vr * 1.35;
      const keep = 1 - Math.min(this.isPlayer && !this.finished ? 1 - PHYS.player.wallKeep : 0.45, impact * 0.035);
      this.speed = Math.hypot(vx, vz) * keep;
      this.heading = Math.atan2(vx, vz);
      if (impact > 2.5) {
        if (this.drift && impact > 6) this.endDrift(false);
        this.race.onWall(this, impact);
      }
    }
    void T;
  }

  vertical(dt, q, overGap) {
    const T = this.race.track;
    const g = PHYS.gravity;
    // sotto il vuoto c'è il lago
    const groundY = overGap ? -8 : q.y;
    // decollo dalla fine del trampolino: si apre il deltaplano
    if (overGap && this.onGround) {
      this.onGround = false;
      this.vy = Math.max(this.vy, 5.5);
      this.gliding = true;
      this.trickWindow = 0.45;
      this.trickDone = false;
      this.race.onGlide(this);
    }
    if (this.onGround) {
      const follow = (groundY - this.pos.y) / Math.max(dt, 1e-3);
      if (follow < this.vy - g * dt - 2.2) {
        // la strada scende più in fretta di quanto si cade: si vola
        this.onGround = false;
        this.vy -= g * dt;
        this.trickWindow = 0.3;
        this.trickDone = false;
      } else {
        this.pos.y = groundY;
        this.vy = clamp(follow, -15, 15);
      }
    }
    if (!this.onGround) {
      if (this.gliding) {
        this.vy = Math.max(-PHYS.glide.maxFall, this.vy - PHYS.glide.gravity * dt);
      } else {
        this.vy -= g * dt;
      }
      this.pos.y += this.vy * dt;
      if (this.pos.y <= groundY && this.vy <= 0) {
        if (overGap) {
          // caduto nel lago
          this.race.onSplash(this);
          this.respawn = 1.4;
          this.speed = 0;
          return;
        }
        this.land(groundY);
      }
    }
    void T;
  }

  land(groundY) {
    const wasHigh = this.vy < -6;
    this.pos.y = groundY;
    this.onGround = true;
    // hopping resta: con la derapata ancora richiesta dopo il saltello, la derapata parte appena si sterza
    if (this.gliding) {
      this.gliding = false;
      this.race.onLand(this, true);
    } else if (wasHigh) {
      this.race.onLand(this, false);
    }
    this.vy = 0;
    // acrobazia riuscita: turbo all'atterraggio
    if (this.trickDone) this.boost(0.8, 0.3, '#ffd23f');
    this.trickDone = false;
    this.trickWindow = 0;
  }

  // Ripescato dopo la caduta nel lago: di nuovo sulla pista, prima del trampolino.
  rescue() {
    const T = this.race.track;
    const idx = T.sample(Math.round(this.lastGround)).gap ? T.rampEnd - 40 : this.lastGround - 25;
    this.placeAt(((idx % T.n) + T.n) % T.n, 0);
    this.invuln = 1.6;
    this.race.onRescue(this);
  }

  // Pannelli turbo e trampolini piccoli.
  features(q) {
    if (!this.onGround) return;
    const T = this.race.track;
    for (const p of this.race.world.boostPads) {
      if (Math.abs(T.delta(p.idx, q.idx)) * T.spacing < p.len && Math.abs(q.lateral - p.lateral) < p.half) {
        if (this.boostTime < 0.9) this.boost(1.15, 0.36, '#ffb13b');
      }
    }
    for (const k of this.race.world.kickers) {
      const d = T.delta(k.idx, q.idx) * T.spacing;
      if (d > -0.5 && d < k.len && Math.abs(q.lateral - k.lateral) < k.half && this.speed > 6) {
        this.onGround = false;
        this.vy = 7.5;
        this.pos.y += 0.3;
        this.trickWindow = 0.45;
        this.trickDone = false;
        if (this.isPlayer) this.race.sfx('jump');
      }
    }
  }

  // Giri: si passa il traguardo (indice che torna da n a 0) dopo essere passati da metà pista.
  laps(prevIdx) {
    const T = this.race.track;
    const n = T.n;
    if (this.idx > n * 0.4 && this.idx < n * 0.6) this.halfway = true;
    const d = this.idx - prevIdx;
    if (d < -n / 2) {
      if (this.halfway) {
        this.halfway = false;
        this.lap += 1;
        this.race.onLap(this);
      }
    } else if (d > n / 2) {
      this.lap -= 1;
      this.halfway = true;
    }
    this.progress = (this.lap - 1) * n + this.idx;
  }

  // Scintille, polvere e fumo.
  effects(dt) {
    const P = this.race.world.particles;
    const sin = Math.sin(this.heading + this.driftVisual * -1);
    const cos = Math.cos(this.heading + this.driftVisual * -1);
    const rx = -cos;
    const rz = sin;
    if (!this.near) return;
    const back = (side, up = 0.1) => ({
      x: this.pos.x - sin * 0.8 + rx * side * 0.75,
      y: this.pos.y + up,
      z: this.pos.z - cos * 0.8 + rz * side * 0.75,
    });
    if (this.drift && this.onGround) {
      const m = PHYS.miniTurbo[this.driftLevel];
      for (const side of [-1, 1]) {
        if (Math.random() < 0.7) {
          const b = back(side);
          P.spark({ ...b, vx: rand(-2, 2) - sin * 3, vy: rand(1, 3.5), vz: rand(-2, 2) - cos * 3, life: 0.28, size: m ? 0.22 : 0.12, color: m ? m.spark : [1.2, 1.1, 0.9], gravity: 12 });
        }
      }
      if (Math.random() < 0.4) {
        const b = back(-this.drift);
        P.puff({ ...b, vx: rand(-1, 1), vy: 0.8, vz: rand(-1, 1), life: 0.6, size: 0.5, grow: 1.2, color: C.smoke, alpha: 0.35 });
      }
    }
    if (this.offroad && this.onGround && this.speed > 5 && Math.random() < 0.8) {
      const b = back(Math.random() < 0.5 ? -1 : 1, 0.2);
      P.puff({ ...b, vx: rand(-1.5, 1.5) - sin * 2, vy: rand(1, 2.5), vz: rand(-1.5, 1.5) - cos * 2, life: 0.55, size: 0.4, grow: 0.9, color: this.race.world.groundHeight(this.pos.x, this.pos.z) < 2.2 ? C.dust : C.grass, gravity: 3, alpha: 0.7 });
    }
    if (this.boostTime > 0 && Math.random() < 0.9) {
      for (const side of [-1, 1]) {
        const b = back(side * 0.27, 0.55);
        P.spark({ ...b, x: b.x - sin * 0.6, z: b.z - cos * 0.6, vx: -sin * 4 + rand(-1, 1), vy: rand(0, 1.2), vz: -cos * 4 + rand(-1, 1), life: 0.22, size: 0.35, color: C.fire });
      }
    }
    if (this.hitTime > 0 && Math.random() < 0.6) {
      P.puff({ x: this.pos.x, y: this.pos.y + 0.8, z: this.pos.z, vx: rand(-1, 1), vy: rand(1, 2.5), vz: rand(-1, 1), life: 0.8, size: 0.6, grow: 1.4, color: C.smoke, alpha: 0.5 });
    }
    if (this.auraTime > 0 && Math.random() < 0.7) {
      P.spark({ x: this.pos.x + rand(-1, 1), y: this.pos.y + rand(0.2, 1.8), z: this.pos.z + rand(-1, 1), vx: 0, vy: rand(1, 3), vz: 0, life: 0.5, size: 0.3, color: C.purple });
    }
    void dt;
  }

  // Posizione del modello 3D (dopo update).
  syncModel(dt, near) {
    const m = this.model;
    const r = m.root;
    r.position.copy(this.pos);
    r.rotation.y = this.heading - this.driftVisual;
    m.blob.position.set(this.pos.x, Math.max(this.race.groundUnder(this), this.pos.y - 30) + 0.04, this.pos.z);
    m.blob.rotation.z = -(this.heading - this.driftVisual);
    // inclinazione: salita/discesa della strada, rollio in curva, testacoda, acrobazie
    const T = this.race.track;
    const s = T.sample(Math.round(this.idx));
    const along = Math.cos(angleDiff(this.heading, s.heading));
    const pitch = this.onGround ? -Math.atan(s.slope) * along : clamp(-this.vy * 0.03, -0.35, 0.35);
    let spinY = 0;
    let flipX = 0;
    if (this.hitTime > 0) {
      const total = this.hitType === 'tumble' ? 1.5 : 1.15;
      const u = 1 - this.hitTime / total;
      const ease = 1 - (1 - u) ** 3;
      if (this.hitType === 'tumble') flipX = ease * Math.PI * 2;
      else if (this.hitType === 'spin') spinY = ease * Math.PI * 4;
    }
    let trickRoll = 0;
    if (this.trick > 0) trickRoll = (1 - this.trick / 0.5) * Math.PI * 2 * (this.index % 2 ? 1 : -1);
    const t = m.tilt;
    t.rotation.order = 'YXZ';
    t.rotation.y = spinY;
    if (this.hitTime > 0) t.rotation.x = pitch + flipX;
    else t.rotation.x += (pitch - t.rotation.x) * Math.min(1, dt * 10);
    t.rotation.z = -this.lean * 0.06 + trickRoll;
    this.look = this.drift ? -this.drift * 0.2 : 0;
    m.update(this, dt, near);
  }
}

// ------------------------------------------------------------------ guida del computer

// Il computer segue la pista guardando avanti (più avanti quando va forte), tiene una sua corsia che
// cambia ogni tanto, taglia le curve all'interno, evita kart e trappole davanti, va a prendere i cubi
// quando non ha oggetti, derapa nelle curve strette (e prende il mini-turbo, più spesso se è bravo)
// e usa gli oggetti al momento giusto (more o meno).
export class AiDriver {
  constructor(kart, skill = 0.5) {
    this.kart = kart;
    this.skill = skill; // 0-1
    this.lane = rand(-3.5, 3.5);
    this.laneTime = rand(1, 4);
    this.hold = rand(1.5, 4);
    this.drifting = false;
    this.driftWant = 0;
    this.out = { steer: 0, drift: false, driftPressed: false, item: false };
    this.wobble = Math.random() * 10;
  }

  controls(dt) {
    const k = this.kart;
    const race = k.race;
    const T = race.track;
    const out = this.out;
    this.laneTime -= dt;
    if (this.laneTime <= 0) {
      this.lane = clamp(this.lane + rand(-3, 3), -4.5, 4.5);
      this.laneTime = rand(2, 5);
    }
    // curva nei prossimi metri (positiva = verso sinistra)
    const step = Math.max(1, Math.round(4 / T.spacing));
    let turn = 0;
    for (let i = 4; i <= 34; i += step) turn += T.sample(Math.round(k.idx + i / T.spacing)).turn * step;
    const look = 6 + k.speed * 0.5;
    let target = this.lane - clamp(turn * 6, -4, 4);
    // cubi degli oggetti: se non ho niente, vado a prenderne uno
    if (!k.item && k.rolling <= 0) {
      let best = null;
      for (const b of race.world.itemBoxes) {
        const d = T.delta(k.idx, b.idx) * T.spacing;
        if (d > 4 && d < 40 && b.mesh.visible && (!best || Math.abs(b.lateral - k.lateral) < Math.abs(best.lateral - k.lateral))) best = b;
      }
      if (best) target = best.lateral;
    }
    // evitare kart e trappole davanti
    for (const o of race.karts) {
      if (o === k) continue;
      const d = T.delta(k.idx, o.idx) * T.spacing;
      if (d > 0 && d < 9 && Math.abs(o.lateral - target) < 1.8) target += (o.lateral > k.lateral ? -2.2 : 2.2);
    }
    for (const trap of race.items.traps) {
      const d = T.delta(k.idx, trap.idx) * T.spacing;
      if (d > 0 && d < 20 && Math.abs(trap.lateral - target) < 2.1) target += trap.lateral > target ? -2.6 : 2.6;
    }
    target = clamp(target, -T.halfWidth + 1.2, T.halfWidth - 1.2);
    const p = T.pointAt(k.idx + look / T.spacing, target);
    const desired = Math.atan2(p.x - k.pos.x, p.z - k.pos.z);
    const diff = angleDiff(desired, k.heading); // positivo = il punto è a sinistra
    let steer = clamp(-diff * 2.6, -1, 1);
    // abbagliato dal flash: sterza un po' a caso
    if (k.blindTime > 0) {
      this.wobble += dt * 3;
      steer = clamp(steer + Math.sin(this.wobble * 2.3) * 0.6, -1, 1);
    }
    // derapata nelle curve strette
    out.driftPressed = false;
    const sharp = Math.abs(turn);
    if (!this.drifting && sharp > 0.55 && k.speed > 13 && k.onGround && !k.offroad) {
      this.drifting = true;
      this.driftWant = Math.sign(-turn);
      out.driftPressed = true;
      // quanto tenere: i più bravi aspettano l'arancione
      this.driftUntil = Math.random() < 0.25 + this.skill * 0.5 ? PHYS.miniTurbo[1].charge + 0.1 : PHYS.miniTurbo[0].charge + 0.1;
    }
    if (this.drifting) {
      this.driftTime = out.driftPressed ? 0 : (this.driftTime ?? 0) + dt;
      if (k.drift) {
        // si lascia a fine curva, col mini-turbo che voleva (o se la curva è finita del tutto)
        const done = (sharp < 0.2 && k.driftCharge >= this.driftUntil) || sharp < 0.07 || this.driftTime > 4.5;
        if (done) this.drifting = false;
        steer = clamp(steer * 1.15, -1, 1);
      } else {
        // saltello in corso: si sterza verso la curva; se la derapata non parte, si lascia perdere
        steer = this.driftWant;
        if (this.driftTime > 0.7) this.drifting = false;
      }
    }
    out.drift = this.drifting;
    out.steer = steer;
    // oggetti
    out.item = false;
    if (k.item && k.rolling <= 0) {
      this.hold -= dt;
      if (this.hold <= 0 && race.items.aiWantsToUse(k)) {
        out.item = true;
        this.hold = rand(1, 3.5);
      }
    }
    return out;
  }
}
