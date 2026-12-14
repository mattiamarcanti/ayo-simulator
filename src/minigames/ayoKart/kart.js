// Un mezzo in gara (kart o moto d'acqua): fisica "arcade" (velocità, sterzo, muretti o boe, erba o acqua
// bassa che rallenta), giri e posizione, colpi subiti. Lo guida il giocatore (input) o il computer (AiDriver).
//
// La direzione è `heading`: 0 = verso +Z, positiva = girata a sinistra. Lo sterzo (steer) va da -1
// (sinistra) a +1 (destra). La pista dice a che altezza sta la strada (track.query): sulla strada il kart
// la segue; se la strada scende più in fretta di quanto il kart cade, il kart vola (dossi). Sul Circuito
// di Ayolandia ci sono i trampolini piccoli (`kickers`) e il trampolino grande: alla fine della strada
// (segmento 'gap') si apre il deltaplano e si plana sopra il lago; chi ci cade viene ripescato.
// Sull'acqua (pista con `water`) la moto galleggia: le onde la fanno dondolare (solo nel disegno,
// syncModel) e si piega molto nelle curve.
// Nello spazio (pista con `space`) la navicella fluttua sulla pista arcobaleno: nei tratti senza barriere
// (`open`) chi esce dal bordo cade nel vuoto, e anche chi non arriva dall'altra parte del salto;
// dopo un attimo viene riportato in pista (rescue).
import { angleDiff } from './track.js';
import { C } from './particles.js';

export const PHYS = {
  topSpeed: 22.5, // m/s (circa 80 km/h)
  accel: 0.78, // quanto in fretta si arriva alla velocità massima
  turn: 1.8, // rad/s a sterzo pieno
  gravity: 24,
  glide: { gravity: 3.6, maxFall: 3.0, turn: 0.9 }, // deltaplano: si scende piano e si sterza un po'
  offroad: 0.52, // velocità sull'erba (o nell'acqua bassa)
  coinBonus: 0.01, // +1% di velocità massima per moneta (al massimo 10)
  maxCoins: 10,
  // il kart del giocatore è più facile da guidare (nessun aiuto automatico: sterza solo il pollice):
  // curva più dolce a sterzo pieno (`turn`, rad/s), erba che rallenta meno (`offroad`), volante che segue
  // il pollice in circa `1/response` s e muretti che frenano meno (`wallKeep`: velocità che resta dopo
  // l'urto più forte)
  player: { turn: 1.45, offroad: 0.72, response: 8, wallKeep: 0.8 },
};

const rand = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const FOAM = [0.92, 0.98, 1.0];
const FALL = 16; // metri di caduta nel vuoto prima di essere riportati in pista
const ION = [0.35, 0.9, 1.8]; // scia dei motori della navicella
const SHALLOW = [0.82, 0.86, 0.72];

export class Kart {
  // race: la scena (pista, mondo, kart, oggetti, suoni); info: { id, name, index, isPlayer, model, skill, paint }
  constructor(race, info) {
    Object.assign(this, info);
    this.race = race;
    const THREE = race.THREE;
    this.water = Boolean(race.track.def.water);
    this.space = Boolean(race.track.def.space);
    this.pos = new THREE.Vector3();
    this.heading = 0;
    // per il disegno fluido tra un passo della fisica e l'altro (savePrev, beginRender, endRender)
    this.prevPos = new THREE.Vector3();
    this.prevHeading = 0;
    this.physPos = new THREE.Vector3();
    this.physHeading = 0;
    this.speed = 0;
    this.vy = 0;
    this.onGround = true;
    this.gliding = false;
    this.respawn = 0; // secondi al ripescaggio dopo la caduta nel lago (o nel vuoto)
    this.falling = false; // nello spazio: sta cadendo nel vuoto (non torna più sulla pista da solo)
    this.lastGround = 0;
    this.steer = 0;
    this.lean = 0;
    this.boostTime = 0;
    this.boostPower = 0;
    this.boostColor = '#ff7a1a';
    this.auraTime = 0;
    this.blindTime = 0;
    this.hitTime = 0;
    this.hitType = null;
    this.hitSpin = 0;
    this.invuln = 0;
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
    this.input = { steer: 0, item: false };
    this.ai = null;
  }

  // Mette il kart fermo sulla pista al campione idx, spostato di lato.
  // Disegno fluido. La fisica fa passi fissi di 1/60 s, ma lo schermo si ridisegna quando vuole lui
  // (120 volte al secondo sugli iPhone con ProMotion, e anche a 60 Hz i fotogrammi non cadono
  // esattamente ogni 1/60 s): disegnando il mezzo nella posizione dell'ultimo passo, in certi fotogrammi
  // resta fermo e in altri fa due passi insieme, cioè va a scatti. Così si ricorda la posizione di prima
  // dell'ultimo passo (savePrev) e, solo per il disegno, il mezzo si mette tra le due secondo il tempo
  // passato (beginRender); dopo il disegno torna la posizione vera della fisica (endRender).
  savePrev() {
    this.prevPos.copy(this.pos);
    this.prevHeading = this.heading;
  }

  beginRender(alpha) {
    this.physPos.copy(this.pos);
    this.physHeading = this.heading;
    // dopo un salto di posizione (ripescato, rimesso in pista) niente interpolazione
    if (this.prevPos.distanceToSquared(this.pos) > 25) return;
    this.pos.lerpVectors(this.prevPos, this.physPos, alpha);
    this.heading = this.prevHeading + angleDiff(this.physHeading, this.prevHeading) * alpha;
  }

  endRender() {
    this.pos.copy(this.physPos);
    this.heading = this.physHeading;
  }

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
    this.falling = false;
    this.lastGround = idx;
    this.push.set(0, 0, 0);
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
    ctl.item = false;

    // velocità
    let top = PHYS.topSpeed * this.skill * this.band * (1 + Math.min(this.coins, PHYS.maxCoins) * PHYS.coinBonus);
    if (this.offroad && this.onGround) top *= this.boostTime > 0 || this.auraTime > 0 ? 0.88 : human ? PHYS.player.offroad : PHYS.offroad;
    if (this.boostTime > 0) top *= 1 + this.boostPower;
    if (this.auraTime > 0) top *= 1.16;
    if (this.blindTime > 0 && !this.isPlayer) top *= 0.88;
    if (race.state !== 'race' || this.hitTime > 0) top = 0;
    if (this.onGround || this.gliding) {
      const rate = this.hitTime > 0 ? 2.6 : this.speed < top ? (this.boostTime > 0 ? 3 : PHYS.accel) : 1.4;
      this.speed += (top - this.speed) * Math.min(1, rate * dt);
    }

    // sterzo
    const grip = clamp(this.speed / 7, 0, 1) * (this.speed > 16 ? 1 - (this.speed - 16) * 0.01 : 1);
    let yaw = this.steer * (human ? PHYS.player.turn : PHYS.turn) * grip;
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
    // sopra il vuoto dopo il trampolino non c'è strada (né muretti: solo un limite largo)
    const overGap = s.gap;
    // nello spazio, nei tratti senza barriere: oltre il bordo c'è il vuoto
    const offEdge = this.space && s.open && !overGap && Math.abs(q.lateral) > T.halfWidth + T.curb + 0.3;
    if (!overGap && !offEdge && !this.falling) this.lastGround = q.idx;
    // muretti (o file di boe, o barriere di energia)
    const limit = T.wallAt - 0.8;
    if (!overGap && !s.open && !this.falling && Math.abs(q.lateral) > limit) this.hitWall(q, limit);
    if (overGap && !this.space && Math.abs(q.lateral) > T.wallAt + 4) this.hitWall(q, T.wallAt + 4);
    this.offroad = !overGap && !offEdge && Math.abs(this.lateral) > T.halfWidth + T.curb * 0.5;

    // altezza
    this.vertical(dt, q, overGap, offEdge);
    this.features(q);
    this.laps(prevIdx);
    // contromano
    const wrong = Math.abs(angleDiff(this.heading, s.heading)) > 2.1 && this.speed > 3;
    this.wrongWay = wrong ? this.wrongWay + dt : 0;
    // inclinazione nelle curve (per il pilota e la moto d'acqua)
    const leanTarget = this.steer * Math.min(1, this.speed / 15) * 0.6;
    this.lean += (leanTarget - this.lean) * Math.min(1, dt * (this.water ? 4 : 6));
    this.effects(dt);
  }

  timers(dt) {
    for (const key of ['boostTime', 'auraTime', 'blindTime', 'invuln', 'rolling', 'moodTime']) {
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

  // Contro il muretto: il kart viene rimesso dentro e scivola lungo il muro, perdendo velocità.
  hitWall(q, limit) {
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
      if (impact > 2.5) this.race.onWall(this, impact);
    }
  }

  // Altezza: sulla strada la segue; in aria (dossi, trampolini, ribaltato da un oggetto) cade e riatterra;
  // dalla fine del trampolino grande plana col deltaplano e, se non arriva dall'altra parte, cade nel lago.
  // Nello spazio sotto il vuoto non c'è niente: chi scende troppo sotto la pista cade (falling) e, dopo
  // FALL metri, viene riportato in pista.
  vertical(dt, q, overGap, offEdge = false) {
    const g = PHYS.gravity;
    if (this.space && (overGap || offEdge) && !this.onGround && this.pos.y < q.y - 1.2) this.falling = true;
    // sotto il vuoto c'è il lago: si cade fino alla sua superficie (nello spazio: per sempre)
    const voidBelow = overGap || offEdge || this.falling;
    const groundY = !voidBelow ? q.y : this.space ? -Infinity : this.race.world.waterLevel;
    // uscito dal bordo della pista: comincia a cadere
    if (offEdge && this.onGround) {
      this.onGround = false;
      this.vy = Math.min(this.vy, 0);
    }
    // decollo dalla fine del trampolino: si apre il deltaplano
    if (overGap && this.onGround) {
      this.onGround = false;
      this.vy = Math.max(this.vy, 5.5);
      this.gliding = true;
      this.race.onGlide(this);
    }
    if (this.onGround) {
      const follow = (groundY - this.pos.y) / Math.max(dt, 1e-3);
      if (follow < this.vy - g * dt - 2.2) {
        // la strada scende più in fretta di quanto si cade: si vola
        this.onGround = false;
        this.vy -= g * dt;
      } else {
        this.pos.y = groundY;
        this.vy = clamp(follow, -15, 15);
        return;
      }
    }
    if (this.gliding && !this.falling) this.vy = Math.max(-PHYS.glide.maxFall, this.vy - PHYS.glide.gravity * dt);
    else this.vy -= g * dt;
    this.pos.y += this.vy * dt;
    if (this.space && this.falling && this.pos.y < q.y - FALL) {
      // caduto nel vuoto
      this.race.onSplash(this);
      this.respawn = 1.3;
      this.speed = 0;
      return;
    }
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

  land(groundY) {
    const wasHigh = this.vy < -6;
    this.pos.y = groundY;
    this.onGround = true;
    if (this.gliding) {
      this.gliding = false;
      this.race.onLand(this, true);
    } else if (wasHigh) {
      this.race.onLand(this, false);
    }
    this.vy = 0;
  }

  // Ripescato dopo la caduta nel lago (o nel vuoto): di nuovo sulla pista, prima del trampolino o poco
  // prima di dove è caduto.
  rescue() {
    const T = this.race.track;
    const idx = T.sample(Math.round(this.lastGround)).gap ? T.rampEnd - 40 : this.lastGround - (this.space ? 10 : 25);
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

  // Polvere sull'erba, fiamme del turbo, fumo, aura; sull'acqua schizzi, scia e "coda di gallo".
  effects(dt) {
    if (!this.near) return;
    const P = this.race.world.particles;
    const sin = Math.sin(this.heading);
    const cos = Math.cos(this.heading);
    const rx = -cos;
    const rz = sin;
    const back = (side, up = 0.1, dist = 0.8) => ({
      x: this.pos.x - sin * dist + rx * side * 0.75,
      y: this.pos.y + up,
      z: this.pos.z - cos * dist + rz * side * 0.75,
    });
    if (this.water) {
      this.waterEffects(P, sin, cos, rx, rz);
    } else if (this.space) {
      // scia di scintille dei motori della navicella
      if (this.speed > 6 && Math.random() < 0.55) {
        const b = back(Math.random() < 0.5 ? -0.83 : 0.83, 0.55, 1.55);
        P.spark({ ...b, vx: -sin * 2 + rand(-0.4, 0.4), vy: rand(-0.3, 0.3), vz: -cos * 2 + rand(-0.4, 0.4), life: 0.35, size: 0.22, color: ION });
      }
    } else if (this.offroad && this.onGround && this.speed > 5 && Math.random() < 0.8) {
      const b = back(Math.random() < 0.5 ? -1 : 1, 0.2);
      P.puff({ ...b, vx: rand(-1.5, 1.5) - sin * 2, vy: rand(1, 2.5), vz: rand(-1.5, 1.5) - cos * 2, life: 0.55, size: 0.4, grow: 0.9, color: this.race.world.groundHeight(this.pos.x, this.pos.z) < 2.2 ? C.dust : C.grass, gravity: 3, alpha: 0.7 });
    }
    if (this.boostTime > 0 && Math.random() < 0.9) {
      for (const side of [-1, 1]) {
        const b = this.water ? back(side * 0.2, 0.35, 1.5) : back(side * 0.27, 0.55);
        P.spark({ ...b, x: b.x - sin * 0.6, z: b.z - cos * 0.6, vx: -sin * 4 + rand(-1, 1), vy: rand(0, 1.2), vz: -cos * 4 + rand(-1, 1), life: 0.22, size: 0.35, color: C.fire });
      }
    }
    if (this.hitTime > 0 && Math.random() < 0.6) {
      P.puff({ x: this.pos.x, y: this.pos.y + 0.8, z: this.pos.z, vx: rand(-1, 1), vy: rand(1, 2.5), vz: rand(-1, 1), life: 0.8, size: 0.6, grow: 1.4, color: this.water ? FOAM : C.smoke, alpha: 0.5 });
    }
    if (this.auraTime > 0 && Math.random() < 0.7) {
      P.spark({ x: this.pos.x + rand(-1, 1), y: this.pos.y + rand(0.2, 1.8), z: this.pos.z + rand(-1, 1), vx: 0, vy: rand(1, 3), vz: 0, life: 0.5, size: 0.3, color: C.purple });
    }
    void dt;
  }

  // Moto d'acqua: getto d'acqua dietro (più alto con la velocità e col turbo), schizzi ai lati della
  // prua, scia di schiuma che resta sull'acqua; nell'acqua bassa schizzi color sabbia.
  waterEffects(P, sin, cos, rx, rz) {
    if (!this.onGround) return;
    const v = clamp(this.speed / PHYS.topSpeed, 0, 1.6);
    if (v < 0.08) return;
    const y = this.race.world.waveAt(this.pos.x, this.pos.z);
    const tx = this.pos.x - sin * 1.55;
    const tz = this.pos.z - cos * 1.55;
    // coda di gallo: il getto che sale dietro la moto
    const jets = this.boostTime > 0 ? 3 : 2;
    for (let i = 0; i < jets; i++) {
      if (Math.random() > v) continue;
      const up = (2.6 + Math.random() * 2.2) * Math.min(1.3, v + (this.boostTime > 0 ? 0.3 : 0));
      const backSpeed = this.speed * rand(0.15, 0.35);
      P.puff({
        x: tx + rand(-0.15, 0.15), y: y + 0.25, z: tz + rand(-0.15, 0.15),
        vx: -sin * backSpeed + rand(-0.6, 0.6) - rx * this.lean * 2, vy: up, vz: -cos * backSpeed + rand(-0.6, 0.6) - rz * this.lean * 2,
        life: 0.75, size: 0.32, grow: 0.9, color: this.offroad ? SHALLOW : FOAM, gravity: 10, drag: 0.6, alpha: 0.75,
      });
    }
    // schizzi ai lati della prua, più forti in curva dal lato esterno
    for (const side of [-1, 1]) {
      const k = 0.35 + Math.max(0, -side * this.lean) * 1.6;
      if (Math.random() > v * k) continue;
      const out = rand(2, 4) * (0.6 + k);
      P.puff({
        x: this.pos.x + sin * 0.6 + rx * side * 0.6, y: y + 0.15, z: this.pos.z + cos * 0.6 + rz * side * 0.6,
        vx: rx * side * out - sin * this.speed * 0.1, vy: rand(1.2, 2.6), vz: rz * side * out - cos * this.speed * 0.1,
        life: 0.5, size: 0.24, grow: 0.5, color: this.offroad ? SHALLOW : FOAM, gravity: 9, drag: 1, alpha: 0.7,
      });
    }
    // scia: schiuma ferma sull'acqua che si allarga e sparisce
    if (Math.random() < 0.45 + v * 0.4) {
      for (const side of [-1, 1]) {
        P.puff({
          x: tx + rx * side * 0.45, y: y + 0.04, z: tz + rz * side * 0.45,
          vx: rx * side * 0.9, vy: 0, vz: rz * side * 0.9,
          life: 1.6, size: 0.5, grow: 1.5, color: FOAM, drag: 1.2, alpha: 0.45,
        });
      }
    }
  }

  // Posizione del modello 3D (dopo update).
  syncModel(dt, near) {
    const m = this.model;
    const r = m.root;
    const world = this.race.world;
    r.position.copy(this.pos);
    r.rotation.y = this.heading;
    const T = this.race.track;
    const s = T.sample(Math.round(this.idx));
    const along = Math.cos(angleDiff(this.heading, s.heading));
    let pitch;
    let roll;
    if (this.water) {
      // galleggia sulle onde: su e giù, prua che si alza in velocità e segue le onde
      const sin = Math.sin(this.heading);
      const cos = Math.cos(this.heading);
      const front = world.waveAt(this.pos.x + sin * 1.2, this.pos.z + cos * 1.2);
      const rear = world.waveAt(this.pos.x - sin * 1.2, this.pos.z - cos * 1.2);
      const bob = (front + rear) / 2;
      if (this.onGround) r.position.y = this.pos.y + bob;
      const planing = clamp(this.speed / PHYS.topSpeed, 0, 1.3) * 0.075 + (this.boostTime > 0 ? 0.04 : 0);
      pitch = this.onGround ? -Math.atan((front - rear) / 2.4) - planing : clamp(-this.vy * 0.03, -0.35, 0.35);
      roll = this.lean * 0.55;
      m.blob.position.set(this.pos.x, Math.max(world.waterLevel, this.pos.y - 30) + 0.06 + bob, this.pos.z);
    } else if (this.space) {
      // fluttua: su e giù piano, si inclina nelle curve come un aereo
      r.position.y = this.pos.y + Math.sin(world.time * 2.6 + this.index * 1.7) * 0.07;
      pitch = this.onGround ? -Math.atan(s.slope) * along : clamp(-this.vy * 0.03, -0.35, 0.35);
      roll = this.lean * 0.5;
      m.blob.position.set(this.pos.x, (this.falling ? this.pos.y - 30 : this.race.groundUnder(this)) + 0.04, this.pos.z);
    } else {
      pitch = this.onGround ? -Math.atan(s.slope) * along : clamp(-this.vy * 0.03, -0.35, 0.35);
      roll = -this.lean * 0.06;
      m.blob.position.set(this.pos.x, Math.max(this.race.groundUnder(this), this.pos.y - 30) + 0.04, this.pos.z);
    }
    m.blob.rotation.z = -this.heading;
    // testacoda e ribaltamento
    let spinY = 0;
    let flipX = 0;
    if (this.hitTime > 0) {
      const total = this.hitType === 'tumble' ? 1.5 : 1.15;
      const u = 1 - this.hitTime / total;
      const ease = 1 - (1 - u) ** 3;
      if (this.hitType === 'tumble') flipX = ease * Math.PI * 2;
      else if (this.hitType === 'spin') spinY = ease * Math.PI * 4;
    }
    const t = m.tilt;
    t.rotation.order = 'YXZ';
    t.rotation.y = spinY;
    if (this.hitTime > 0) t.rotation.x = pitch + flipX;
    else t.rotation.x += (pitch - t.rotation.x) * Math.min(1, dt * 10);
    t.rotation.z += (roll - t.rotation.z) * Math.min(1, dt * 10);
    this.look = 0;
    m.update(this, dt, near);
  }
}

// ------------------------------------------------------------------ guida del computer

// Il computer segue la pista guardando avanti (più avanti quando va forte), tiene una sua corsia che
// cambia ogni tanto, taglia le curve all'interno, evita kart e trappole davanti, va a prendere i cubi
// quando non ha oggetti e usa gli oggetti al momento giusto (più o meno).
export class AiDriver {
  constructor(kart, skill = 0.5) {
    this.kart = kart;
    this.skill = skill; // 0-1
    this.lane = rand(-3.5, 3.5);
    this.laneTime = rand(1, 4);
    this.hold = rand(1.5, 4);
    this.out = { steer: 0, item: false };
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
    // lacca in faccia: non vede la pista e sterza un po' a caso
    if (k.blindTime > 0) {
      this.wobble += dt * 3;
      steer = clamp(steer + Math.sin(this.wobble * 2.3) * 0.6, -1, 1);
    }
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
