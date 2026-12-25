// Il carrello da miniera (Circuito di Ayolandia Sotterranea): stessa gara, stessi oggetti e stesse velocità degli
// altri mezzi (Kart in kart.js), ma si muove sulle rotaie (`rails` in track.js) e non sterza da solo:
// - scambio: nei metri prima di uno scambio (ARM) basta tenere lo sterzo dalla sua parte: al passaggio il carrello
//   lo prende al volo, senza perdere velocità e con una piccola spinta;
// - salto: altrove, spostando lo sterzo da una parte (HOP.on) il carrello salta sulla rotaia accanto. Un salto
//   per ogni spostamento; tenendo lo sterzo premuto salta di nuovo dopo HOP.again secondi;
// - rotaia crollata (`broken`): chi ci arriva cade nel burrone e viene rimesso sulle rotaie;
// - burrone (segmento 'gap'): tutte le rotaie finiscono e il carrello vola dall'altra parte (`flight`); durante il
//   volo si può scegliere su che rotaia atterrare.
// In curva la rotaia interna è più corta. La posizione è: rotaia (`rail`), campione della pista (`idx`) e altezza
// sopra la rotaia (`air`); posizione e direzione in 3D si ricavano da lì.
import { AiDriver, Kart } from './kart.js';
import { C } from './particles.js';
import { angleDiff } from './track.js';

const HOP = { time: 0.42, height: 0.95, on: 0.4, off: 0.2, again: 0.6, reach: 5 }; // reach: rotaia più lontana (metri)
const ARM = 20; // metri prima dello scambio in cui lo si può scegliere
const SWITCH_ON = 0.22; // sterzo minimo per scegliere lo scambio
const FLIGHT = { height: 5, minSpeed: 17 }; // salto sopra il burrone
const LENGTH = 2.3; // lunghezza di un carrello (urti)
const FALL = 11; // metri di caduta prima di essere ripescati
const CURVE = 0.5; // quanto conta in curva stare all'interno o all'esterno (1 = distanza vera)
const WARN = 48; // metri prima di una rotaia crollata in cui compare l'avviso

const rand = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const ease = (t) => t * t * (3 - 2 * t);
const SPARK = [1.8, 1.1, 0.35];

export class RailKart extends Kart {
  constructor(race, info) {
    super(race, info);
    this.rail = 0;
    this.up = 0; // altezza della rotaia sopra la pista
    this.air = 0; // altezza del carrello sopra la rotaia
    this.along = 0; // spinta avanti o indietro negli urti (campioni), aggiunta al passo dopo
    this.hop = null; // salto in corso: { from, to, t }
    this.sw = null; // scambio in corso
    this.armed = null; // scambio scelto, da prendere al passaggio
    this.flight = null; // volo sopra il burrone: { start, len }
    this.latch = false; // sterzo già usato per un salto
    this.latchTime = 0;
    this.railPitch = 0;
    this.warned = null;
    this.path = {};
  }

  placeAt(idx, lateral) {
    const T = this.race.track;
    super.placeAt(idx, lateral);
    let best = 0;
    let bestD = Infinity;
    T.rails.forEach((R, r) => {
      if (R.gold || !this.whole(r, idx)) return;
      const d = Math.abs(T.railLat(r, idx) - lateral);
      if (d < bestD) {
        bestD = d;
        best = r;
      }
    });
    this.rail = best;
    this.air = 0;
    this.along = 0;
    this.hop = null;
    this.sw = null;
    this.armed = null;
    this.flight = null;
    this.warned = null;
    this.follow();
  }

  // La rotaia è intera da qui a `metres` più avanti? (il burrone non conta: lì finiscono tutte)
  whole(r, idx, metres = 60) {
    const T = this.race.track;
    for (let d = 0; d <= metres; d += 3) {
      const i = idx + d / T.spacing;
      if (!T.railOn(r, i) && !T.sample(Math.round(i)).gap) return false;
    }
    return true;
  }

  // ------------------------------------------------------------------ ogni passo della fisica

  update(dt) {
    const T = this.race.track;
    this.timers(dt);
    if (this.respawn > 0) {
      this.respawn -= dt;
      if (this.respawn <= 0) this.rescue();
      return;
    }
    const { steerIn } = this.drive(dt);
    if (!this.falling) this.choose(steerIn, dt);

    // avanti lungo la rotaia
    const s = T.sample(Math.round(this.idx));
    this.slope = s.slope;
    if (this.flight) this.speed = Math.max(this.speed, FLIGHT.minSpeed);
    const stretch = clamp(1 + s.turn * this.lateral * CURVE, 0.7, 1.3);
    const prev = this.idx;
    this.idx = prev + (this.speed * dt) / stretch / T.spacing + this.along;
    this.along = 0;
    this.idx = ((this.idx % T.n) + T.n) % T.n;

    this.switches(prev);
    this.advance(dt);
    this.follow();
    if (!this.falling && !this.flight && !s.gap) this.lastGround = this.idx;
    this.pads();
    this.laps(prev);
    this.lean += (clamp(-s.turn * this.speed * 0.9 + (this.hop ? this.hop.dir * 0.35 : 0), -0.8, 0.8) - this.lean) * Math.min(1, dt * 6);
    this.effects(dt);
    this.railSparks(s);
    if (this.isPlayer) this.warn();
  }

  // Dove si trova adesso di lato (e quanto è alta la rotaia), a un campione qualsiasi.
  pathAt(idx, out) {
    const T = this.race.track;
    if (this.sw) return T.switchAt(this.sw, clamp(T.delta(this.sw.start, idx) / this.sw.len, 0, 1), out);
    if (this.hop) {
      const e = ease(clamp(this.hop.t / HOP.time, 0, 1));
      out.lat = T.railLat(this.hop.from, idx) * (1 - e) + T.railLat(this.hop.to, idx) * e;
      out.up = T.railUp(this.hop.from, idx) * (1 - e) + T.railUp(this.hop.to, idx) * e;
      return out;
    }
    out.lat = T.railLat(this.rail, idx);
    out.up = T.railUp(this.rail, idx);
    return out;
  }

  // Posizione e direzione in 3D dalla rotaia.
  follow() {
    const T = this.race.track;
    const p = this.pathAt(this.idx, this.path);
    this.lateral = p.lat;
    this.up = p.up;
    const ahead = this.pathAt(this.idx + 1.5, this.ahead ?? (this.ahead = {}));
    const i = Math.floor(this.idx);
    const a = T.sample(i);
    const b = T.sample(i + 1);
    const base = a.heading + angleDiff(b.heading, a.heading) * (this.idx - i);
    const side = (ahead.lat - p.lat) / (1.5 * T.spacing);
    this.heading = base - Math.atan(side);
    this.railPitch = a.slope + (ahead.up - p.up) / (1.5 * T.spacing);
    T.pointAt(this.idx, p.lat, p.up + this.air, this.pos);
  }

  // Lo sterzo: sceglie lo scambio che sta arrivando oppure fa saltare sulla rotaia accanto.
  choose(steer, dt) {
    const dir = Math.sign(steer);
    const force = Math.abs(steer);
    if (this.latch) {
      this.latchTime += dt;
      if (force < HOP.off || this.latchTime > HOP.again) this.latch = false;
    }
    const next = this.nextSwitch();
    if (this.armed && this.armed !== next) this.armed = null;
    if (next && !next.auto && force > SWITCH_ON) {
      if (dir === next.dir) {
        this.armed = next;
        this.latch = true;
        this.latchTime = 0;
        return;
      }
      this.armed = null;
    }
    if (force < HOP.on || this.latch || this.hop || this.sw || !this.controllable) return;
    const to = this.neighbour(dir);
    this.latch = true;
    this.latchTime = 0;
    if (to < 0) return;
    this.hop = { from: this.rail, to, t: 0, dir };
    this.onGround = false;
    this.armed = null;
    if (this.isPlayer) this.race.sfx('jump');
  }

  // Lo scambio che sta per arrivare su questa rotaia (entro ARM metri), o null.
  nextSwitch() {
    if (this.hop || this.sw || this.flight) return null;
    const T = this.race.track;
    for (const w of T.switches) {
      if (w.from !== this.rail) continue;
      const d = T.delta(this.idx, w.start) * T.spacing;
      if (d >= 0 && d < ARM) return w;
    }
    return null;
  }

  // La rotaia più vicina da una parte (-1 sinistra, +1 destra) su cui si può atterrare, o -1.
  neighbour(dir) {
    const T = this.race.track;
    let land = this.idx + (this.speed * HOP.time) / T.spacing;
    // durante il volo (o se il salto finisce nel burrone) conta la rotaia dall'altra parte
    if (T.gapEnd >= 0 && (this.flight || T.sample(Math.round(land)).gap)) land = T.gapEnd + 4;
    const here = T.railLat(this.rail, land);
    const up = T.railUp(this.rail, land);
    let best = -1;
    let bestD = HOP.reach;
    T.rails.forEach((R, r) => {
      if (r === this.rail || R.gold || !T.railOn(r, land) || !T.railOn(r, land + 3)) return;
      const d = (T.railLat(r, land) - here) * dir;
      if (d > 0.8 && d < bestD && T.railUp(r, land) - up < 1.5) {
        bestD = d;
        best = r;
      }
    });
    return best;
  }

  // Passaggio sugli scambi: quelli automatici si prendono sempre, gli altri se scelti.
  switches(prev) {
    const T = this.race.track;
    if (this.sw) {
      if (T.delta(this.sw.start, this.idx) >= this.sw.len) {
        this.rail = this.sw.to;
        if (!this.sw.auto) {
          // chi tiene ancora lo sterzo non salta subito via dalla rotaia nuova
          this.latch = true;
          this.latchTime = -0.6;
        }
        this.sw = null;
      }
      return;
    }
    if (this.hop || this.flight || this.falling) return;
    for (const w of T.switches) {
      if (w.from !== this.rail || !(w.auto || this.armed === w)) continue;
      if (T.delta(prev, w.start) >= 0 && T.delta(this.idx, w.start) < 0) {
        this.sw = w;
        this.armed = null;
        if (!w.auto) {
          if (this.boostTime < 0.5) {
            this.boostTime = 0.55;
            this.boostPower = 0.22;
            this.boostColor = '#ffd23f';
          }
          this.race.onSwitch(this, w);
        }
        return;
      }
    }
  }

  // Salti, volo sopra il burrone, ribaltamenti (vy dato da hit) e cadute.
  advance(dt) {
    const T = this.race.track;
    const over = T.sample(Math.round(this.idx)).gap;
    if (this.hop) {
      this.hop.t += dt;
      if (this.hop.t >= HOP.time) {
        this.rail = this.hop.to;
        this.hop = null;
        if (!this.flight && this.vy === 0) this.touchDown();
      }
    }
    if (over && !this.flight && !this.falling) {
      this.flight = { start: this.idx, len: T.delta(this.idx, T.gapEnd + 2) };
      this.onGround = false;
      this.gliding = true;
      this.air = 0;
      this.vy = 0;
      this.race.onGlide(this);
    }
    if (this.falling) {
      this.vy -= 24 * dt;
      this.air += this.vy * dt;
      if (this.air < -FALL) {
        this.race.onSplash(this);
        this.respawn = 1.2;
        this.speed = 0;
      }
      return;
    }
    if (this.flight) {
      const u = T.delta(this.flight.start, this.idx) / this.flight.len;
      if (u >= 1) {
        this.flight = null;
        this.gliding = false;
        this.air = 0;
        this.onGround = true;
        this.race.onLand(this, true);
        this.race.sfx('bump', this);
      } else {
        this.air = 4 * FLIGHT.height * u * (1 - u);
      }
      return;
    }
    if (this.vy !== 0 || (this.air > 0 && !this.hop)) {
      // ribaltato da un oggetto: su e di nuovo giù sulla stessa rotaia
      this.vy -= 24 * dt;
      this.air = Math.max(0, this.air + this.vy * dt);
      if (this.air === 0) {
        this.vy = 0;
        if (!this.hop) this.touchDown();
      }
      return;
    }
    if (this.hop) {
      const t = this.hop.t / HOP.time;
      this.air = 4 * HOP.height * t * (1 - t);
      return;
    }
    // rotaia finita: si cade
    if (!this.sw && !T.railOn(this.rail, this.idx)) {
      this.falling = true;
      this.onGround = false;
      this.vy = 0;
    }
  }

  // Le ruote toccano di nuovo la rotaia.
  touchDown() {
    this.air = 0;
    this.onGround = true;
    const P = this.race.world.particles;
    if (this.near) P.burst(this.pos.x, this.pos.y + 0.1, this.pos.z, [SPARK, C.white], 8, 3.5, 0.35, 0.16);
    if (this.isPlayer) this.race.sfx('bump');
  }

  // Ripescato: di nuovo sulle rotaie, su una intera, poco prima di dove è caduto.
  rescue() {
    const T = this.race.track;
    let idx = this.lastGround - 6 / T.spacing;
    if (T.sample(Math.round(idx)).gap) idx = T.rampEnd - 30;
    const lateral = this.lateral;
    this.placeAt(((idx % T.n) + T.n) % T.n, lateral);
    this.speed = 9;
    this.invuln = 1.6;
    this.race.onRescue(this);
  }

  pads() {
    if (!this.onGround || this.sw) return;
    const T = this.race.track;
    for (const p of this.race.world.boostPads) {
      if (p.rail === this.rail && Math.abs(T.delta(p.idx, this.idx)) * T.spacing < p.len && this.boostTime < 0.9) this.boost(1.15, 0.36, '#ffb13b');
    }
  }

  // Avviso al giocatore: la sua rotaia più avanti è crollata.
  warn() {
    const T = this.race.track;
    for (const [a] of T.rails[this.rail].broken) {
      const d = T.delta(this.idx, a) * T.spacing;
      if (d > 0 && d < WARN && !this.sw && !this.hop && this.warned !== a) {
        this.warned = a;
        this.race.onBrokenRail(this);
      } else if (d < -20 && this.warned === a) this.warned = null;
    }
  }

  // Scintille delle ruote nelle curve strette e sugli scambi.
  railSparks(s) {
    if (!this.near || !this.onGround || this.speed < 10) return;
    const hard = Math.abs(s.turn) > 0.018 || this.sw;
    if (!hard || Math.random() > 0.5) return;
    const side = s.turn > 0 ? 1 : -1;
    const sin = Math.sin(this.heading);
    const cos = Math.cos(this.heading);
    this.race.world.particles.spark({
      x: this.pos.x - cos * side * 0.5 - sin * 0.6, y: this.pos.y + 0.08, z: this.pos.z + sin * side * 0.5 - cos * 0.6,
      vx: -sin * 3 + rand(-1.5, 1.5), vy: rand(0.6, 2.4), vz: -cos * 3 + rand(-1.5, 1.5), life: 0.32, size: 0.15, color: SPARK,
    });
  }

  // Urto tra due carrelli: solo se sono sullo stesso binario (o si incrociano). Chi sta dietro spinge avanti
  // l'altro e rallenta: per passare bisogna cambiare rotaia. Restituisce true se si sono toccati.
  static bump(T, a, b) {
    if (Math.abs(a.lateral - b.lateral) > 1.3) return false;
    const gap = T.delta(a.idx, b.idx);
    const over = LENGTH - Math.abs(gap) * T.spacing;
    if (over <= 0) return false;
    const [front, back] = gap >= 0 ? [b, a] : [a, b];
    front.along += (over * 0.3) / T.spacing;
    back.along -= (over * 0.3) / T.spacing;
    const dv = back.speed - front.speed;
    if (dv > 0) {
      front.speed += dv * 0.6;
      back.speed -= dv * 0.7;
    }
    return dv > 2;
  }

  syncModel(dt, near) {
    const m = this.model;
    const r = m.root;
    const world = this.race.world;
    r.position.copy(this.pos);
    r.rotation.y = this.heading;
    // sobbalzi sulle giunture delle rotaie
    const rattle = this.onGround ? Math.min(1, this.speed / 14) : 0;
    r.position.y += Math.abs(Math.sin(this.idx * 1.05 + this.index)) * 0.022 * rattle;
    let pitch = this.onGround ? -Math.atan(this.railPitch) : 0;
    if (this.flight) {
      const T = this.race.track;
      pitch = -0.32 + 0.64 * clamp(T.delta(this.flight.start, this.idx) / this.flight.len, 0, 1);
    } else if (this.falling) pitch = clamp(-this.vy * 0.06, 0, 1.1);
    const roll = this.lean * 0.24 + Math.sin(world.time * 17 + this.index * 2) * 0.012 * rattle;
    m.blob.position.set(this.pos.x, this.pos.y - this.air - 0.08, this.pos.z);
    m.blob.visible = m.blob.visible && !this.flight && !this.falling;
    this.applyTilt(dt, pitch, roll);
    m.update(this, dt, near);
  }
}

// ------------------------------------------------------------------ guida del computer

// Il computer guarda le rotaie raggiungibili (la sua e quelle accanto), dà un voto a ognuna (cubi, pannelli,
// monete, chi c'è davanti, trappole, tratti crollati, interno della curva) e salta sulla migliore. Gli scambi li
// prende quasi sempre se è bravo.
export class RailAi extends AiDriver {
  constructor(kart, skill) {
    super(kart, skill);
    this.think = rand(0.2, 1.2);
    this.seen = null;
  }

  controls(dt) {
    const k = this.kart;
    const out = this.out;
    this.useItems(dt);
    out.steer = 0;
    // scambio in arrivo: si decide una volta sola
    const next = k.nextSwitch();
    if (next && !next.auto) {
      if (this.seen !== next) {
        this.seen = next;
        this.take = k.blindTime <= 0 && this.score(next.to, next.start + next.len) > -20 && Math.random() < 0.35 + this.skill * 0.35;
      }
      if (this.take) {
        out.steer = next.dir * 0.3;
        return out;
      }
    } else if (!next) this.seen = null;
    this.think -= dt;
    if (this.think > 0 || k.hop || k.sw || k.blindTime > 0 || k.race.state !== 'race') return out;
    this.think = rand(0.25, 0.7) * (1.4 - this.skill * 0.6);
    let best = this.score(k.rail, k.idx) + 1.4;
    for (const dir of [-1, 1]) {
      const r = k.neighbour(dir);
      if (r < 0) continue;
      const v = this.score(r, k.idx, true) + Math.random();
      if (v > best) {
        best = v;
        out.steer = dir;
      }
    }
    return out;
  }

  score(r, idx, hop = false) {
    const k = this.kart;
    const race = k.race;
    const T = race.track;
    let v = 0;
    const ahead = (i) => T.delta(idx, i) * T.spacing;
    for (const [a] of T.rails[r].broken) {
      const d = ahead(a);
      if (d > -8 && d < 45) v -= 40;
    }
    for (const o of race.karts) {
      if (o === k || o.rail !== r || o.respawn > 0) continue;
      const d = ahead(o.idx);
      if (hop && d > -4.5 && d < 4) v -= 12;
      else if (d > 0 && d < 14) v -= (14 - d) * 0.3;
    }
    for (const t of race.items.traps) {
      const d = ahead(t.idx);
      if (d > 0 && d < 26 && Math.abs(t.lateral - T.railLat(r, t.idx)) < 1.2) v -= 9;
    }
    if (!k.item && k.rolling <= 0) {
      for (const b of race.world.itemBoxes) {
        const d = ahead(b.idx);
        if (b.rail === r && b.mesh.visible && d > 6 && d < 42) v += 4;
      }
    }
    for (const p of race.world.boostPads) {
      const d = ahead(p.idx);
      if (p.rail === r && d > 6 && d < 40) v += 3.5;
    }
    for (const c of race.world.coins) {
      const d = ahead(c.idx);
      if (c.rail === r && c.taken <= 0 && d > 5 && d < 32) v += 0.5;
    }
    // metri risparmiati stando all'interno della curva
    let saved = 0;
    for (let i = 4; i < 40; i += 6) saved -= T.sample(Math.round(idx + i)).turn * T.railLat(r, idx + i) * 6;
    return v + saved * 0.7;
  }
}
