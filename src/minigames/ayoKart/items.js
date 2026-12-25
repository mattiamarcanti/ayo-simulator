// Oggetti di Ayo Kart, presi dai cubi arcobaleno. Sono tutti del mondo di Ayo:
// - Turbo: una spruzzata di lacca e si parte a razzo. Triplo turbo: tre spruzzate.
// - Pallonata: un tiro di pallavolo dritto davanti, che rimbalza sui muretti. Chi lo prende fa un testacoda.
// - Tartare: un piatto di tartare di salmone lasciato dietro. Chi ci passa sopra scivola e gira.
// - Schiacciata infuocata: un pallone infuocato che insegue chi ti sta subito davanti e lo ribalta.
// - Aura suprema: per qualche secondo sei invincibile, più veloce, l'erba non ti rallenta e chi tocchi gira.
// - Lacca per mullet in faccia: una spruzzata a tutti quelli davanti a te, che per qualche secondo
//   vedono lo schermo coperto di chiazze di lacca colorata (il computer sbanda).
// - Monete: un sacchetto con 3 monete.
// - Bomba: esplode intorno a te; chi è vicino resta stordito come colpito dalla schiacciata (BOMB).
// Chi è indietro trova oggetti più forti (ROLL): così la gara resta aperta.
import { getThree } from '../ayoVolley/three.js';
import { angleDiff } from './track.js';
import { volleyballTexture } from './textures.js';
import { C } from './particles.js';

// Colori della spruzzata della lacca in faccia (come le chiazze sullo schermo, LACCA_COLORS)
const SPRAY_COLORS = [[1.6, 0.45, 0.9], [1.1, 0.45, 1.7], [0.35, 1.1, 1.7], [0.45, 1.5, 0.55], [1.6, 1.25, 0.3], [1.6, 0.7, 0.3]];

// `help`: la spiegazione nel riquadro POTERI della schermata iniziale (KartSetupScene), al massimo due righe.
export const ITEMS = {
  lacca: { name: 'Turbo', frame: 0, help: 'Una spinta improvvisa e parti a razzo.' },
  lacca3: { name: 'Triplo turbo', frame: 1, uses: 3, help: 'Tre turbo, da usare quando vuoi.' },
  pallone: { name: 'Pallonata', frame: 2, help: 'Tiro dritto che rimbalza sui muretti: chi lo prende gira.' },
  tartare: { name: 'Tartare', frame: 3, help: 'Lasciala dietro di te: chi ci passa sopra scivola e gira.' },
  schiacciata: { name: 'Schiacciata infuocata', frame: 4, help: 'Un pallone infuocato insegue chi ti sta davanti e lo ribalta.' },
  aura: { name: 'Aura suprema', frame: 5, help: 'Per un po\' sei invincibile e più veloce: chi tocchi gira.' },
  flash: { name: 'Lacca per mullet in faccia', frame: 6, help: 'Chi è davanti a te non vede più niente per un po\'.' },
  monete: { name: 'Ayocoins', frame: 7, help: '+3 Ayocoins.' },
  bomba: { name: 'Bomba', frame: 8, help: 'Esplode intorno a te: chi è vicino resta stordito.' },
};
// Ordine del riquadro POTERI: prima quelli per andare veloce, poi gli attacchi, poi il resto.
export const HELP_ORDER = ['lacca', 'lacca3', 'pallone', 'schiacciata', 'tartare', 'bomba', 'flash', 'aura', 'monete'];
export const ITEM_ORDER = Object.keys(ITEMS);

// Probabilità (pesi) secondo la posizione: davanti, a metà, dietro.
const ROLL = {
  front: { pallone: 30, tartare: 34, monete: 26, lacca: 10 },
  middle: { pallone: 20, tartare: 14, schiacciata: 22, lacca: 26, lacca3: 6, monete: 12, bomba: 10 },
  back: { schiacciata: 22, lacca: 18, lacca3: 22, aura: 16, flash: 14, pallone: 8, bomba: 14 },
};

const BALL = { speed: 40, life: 6, radius: 0.45, up: 0.5 };
const HOMING = { speed: 44, life: 12, up: 0.9 };
const MAX_TRAPS = 14;
// Bomba: raggio dell'esplosione in metri e quanto dura l'onda che si allarga
const BOMB = { radius: 9, wave: 0.45 };

function pick(weights) {
  const total = Object.values(weights).reduce((a, b) => a + b, 0);
  let r = Math.random() * total;
  for (const [id, w] of Object.entries(weights)) {
    r -= w;
    if (r <= 0) return id;
  }
  return Object.keys(weights)[0];
}

export class ItemManager {
  constructor(race) {
    const THREE = getThree();
    this.THREE = THREE;
    this.race = race;
    this.balls = [];
    this.traps = [];
    this.blasts = [];
    this.flashCooldown = 0;
    this.ballGeo = new THREE.SphereGeometry(BALL.radius, 20, 14);
    this.ballMat = new THREE.MeshStandardMaterial({ map: volleyballTexture(false), roughness: 0.45 });
    this.fireMat = new THREE.MeshStandardMaterial({ map: volleyballTexture(true), emissive: '#ff5a10', emissiveIntensity: 0.8, roughness: 0.4 });
    // tartare: piatto bianco con sopra il salmone
    this.plateGeo = new THREE.CylinderGeometry(0.62, 0.5, 0.1, 20);
    this.plateMat = new THREE.MeshStandardMaterial({ color: '#f6f6f2', roughness: 0.3 });
    this.fishGeo = new THREE.DodecahedronGeometry(0.38, 1);
    this.fishGeo.scale(1, 0.55, 1);
    this.fishMat = new THREE.MeshStandardMaterial({ color: '#ff8a5a', roughness: 0.45, flatShading: true });
    this.leafMat = new THREE.MeshStandardMaterial({ color: '#4fbf45', roughness: 0.6 });
    this.leafGeo = new THREE.SphereGeometry(0.1, 8, 6);
    // paracadute della tartare (solo nel cielo, dropTrap)
    this.chuteGeo = new THREE.SphereGeometry(0.8, 16, 6, 0, Math.PI * 2, 0, Math.PI * 0.42);
    this.chuteMat = new THREE.MeshStandardMaterial({ color: '#ff4f5a', roughness: 0.6, side: THREE.DoubleSide });
    this.chuteLines = new THREE.BufferGeometry().setFromPoints([0, 1, 2, 3].flatMap((i) => {
      const a = (i / 4) * Math.PI * 2 + 0.4;
      return [new THREE.Vector3(Math.cos(a) * 0.55, 0.05, Math.sin(a) * 0.55), new THREE.Vector3(Math.cos(a) * 0.75, 1.36, Math.sin(a) * 0.75)];
    }));
    this.chuteLineMat = new THREE.LineBasicMaterial({ color: '#ffffff' });
  }

  // Un cubo preso: parte la "slot machine", che dopo un attimo dà l'oggetto.
  give(kart) {
    if (kart.item || kart.rolling > 0) return;
    const n = this.race.karts.length;
    const f = (kart.place - 1) / Math.max(1, n - 1);
    let weights = f < 0.25 ? ROLL.front : f < 0.6 ? ROLL.middle : ROLL.back;
    if (this.flashCooldown > 0 && weights.flash) weights = { ...weights, flash: 0 };
    const id = pick(weights);
    kart.pendingItem = id;
    kart.pendingUses = ITEMS[id].uses ?? 1;
    kart.rolling = kart.isPlayer ? 1.3 : 0.9;
    if (id === 'flash') this.flashCooldown = 18;
  }

  use(kart) {
    const id = kart.item;
    if (!id) return;
    kart.itemUses -= 1;
    if (kart.itemUses <= 0) kart.item = null;
    const race = this.race;
    switch (id) {
      case 'lacca':
      case 'lacca3':
        kart.boost(1.3, 0.42, '#8fe8ff');
        this.spray(kart);
        break;
      case 'pallone':
        this.throwBall(kart, false);
        break;
      case 'schiacciata':
        this.throwBall(kart, true);
        break;
      case 'tartare':
        this.dropTrap(kart);
        break;
      case 'aura':
        kart.auraTime = 7.5;
        kart.boost(1, 0.25, '#c86bff');
        race.sfx('powerup', kart);
        break;
      case 'flash':
        this.spray(kart, true);
        race.flash(kart);
        break;
      case 'monete':
        race.addCoins(kart, 3);
        break;
      case 'bomba':
        this.explode(kart);
        break;
      default:
        break;
    }
    race.onItemUsed(kart, id);
  }

  // nuvola di lacca: dietro per il turbo, davanti per la lacca in faccia
  spray(kart, forward = false) {
    const P = this.race.world.particles;
    const dir = forward ? 1 : -1;
    const s = Math.sin(kart.heading) * dir;
    const c = Math.cos(kart.heading) * dir;
    for (let i = 0; i < 16; i++) {
      P.puff({
        x: kart.pos.x + s * 1.2, y: kart.pos.y + 1, z: kart.pos.z + c * 1.2,
        vx: s * (forward ? 9 : 4) + (Math.random() - 0.5) * 3, vy: Math.random() * 2, vz: c * (forward ? 9 : 4) + (Math.random() - 0.5) * 3,
        life: 0.7, size: 0.5, grow: 1.5, alpha: 0.6,
        color: forward ? SPRAY_COLORS[i % SPRAY_COLORS.length] : [0.85, 0.95, 1.0],
      });
    }
  }

  // Il pallone parte davanti al kart; la schiacciata insegue chi sta subito davanti.
  throwBall(kart, homing) {
    const THREE = this.THREE;
    const T = this.race.track;
    const mesh = new THREE.Mesh(this.ballGeo, homing ? this.fireMat : this.ballMat);
    mesh.castShadow = true;
    const s = Math.sin(kart.heading);
    const c = Math.cos(kart.heading);
    const pos = new THREE.Vector3(kart.pos.x + s * 2, kart.pos.y + BALL.up, kart.pos.z + c * 2);
    mesh.position.copy(pos);
    this.race.world.scene.add(mesh);
    const target = homing ? this.race.karts.find((k) => k.place === kart.place - 1 && !k.finished) ?? null : null;
    this.balls.push({
      mesh, pos, heading: kart.heading, owner: kart, homing, target, life: homing ? HOMING.life : BALL.life,
      speed: (homing ? HOMING.speed : BALL.speed) + kart.speed * 0.3, idx: kart.idx, lateral: kart.lateral, age: 0, vy: 0, bounces: 0, q: {},
      rail: kart.rails && !homing ? kart.rail : null, // nella miniera la pallonata corre sulla rotaia da cui parte
    });
    this.race.sfx('shoot', kart);
    void T;
  }

  dropTrap(kart) {
    const THREE = this.THREE;
    const T = this.race.track;
    const g = new THREE.Group();
    const plate = new THREE.Mesh(this.plateGeo, this.plateMat);
    const fish = new THREE.Mesh(this.fishGeo, this.fishMat);
    fish.position.y = 0.2;
    const leaf = new THREE.Mesh(this.leafGeo, this.leafMat);
    leaf.position.set(0.12, 0.42, 0.05);
    g.add(plate, fish, leaf);
    g.traverse((o) => { o.castShadow = true; });
    const s = Math.sin(kart.heading);
    const c = Math.cos(kart.heading);
    const x = kart.pos.x - s * 2.4;
    const z = kart.pos.z - c * 2.4;
    const q = T.query(x, z, kart.idx);
    if (q.sample.gap) return;
    // nel cielo il piatto resta sospeso, appeso a un piccolo paracadute
    if (T.def.sky) {
      const chute = new THREE.Mesh(this.chuteGeo, this.chuteMat);
      chute.position.y = 1.15;
      chute.castShadow = true;
      g.add(chute, new THREE.LineSegments(this.chuteLines, this.chuteLineMat));
    }
    g.position.set(x, q.y + (kart.up ?? 0) + (T.def.sky ? 0.5 : 0.06), z);
    g.rotation.y = Math.random() * 6;
    this.race.world.scene.add(g);
    this.traps.push({ mesh: g, pos: g.position, idx: q.idx, lateral: q.lateral, owner: kart, age: 0 });
    if (this.traps.length > MAX_TRAPS) this.removeTrap(this.traps[0]);
    this.race.sfx('bump', kart);
  }

  removeTrap(t) {
    t.mesh.removeFromParent();
    this.traps.splice(this.traps.indexOf(t), 1);
  }

  removeBall(b) {
    b.mesh.removeFromParent();
    this.balls.splice(this.balls.indexOf(b), 1);
    const P = this.race.world.particles;
    P.burst(b.pos.x, b.pos.y, b.pos.z, b.homing ? [C.fire, C.orange] : [C.gold, C.white], 10, 5, 0.4, 0.3);
  }

  // Bomba: esplode intorno a chi la usa. Chi è entro BOMB.radius (non chi ha l'Aura suprema) resta
  // stordito e fermo come colpito dalla schiacciata infuocata ('tumble').
  explode(kart) {
    const THREE = this.THREE;
    const race = this.race;
    const P = race.world.particles;
    const { x, y, z } = kart.pos;
    P.burst(x, y + 1, z, [C.fire, C.orange, C.gold, C.white], 46, 16, 0.7, 0.7);
    P.burst(x, y + 0.6, z, [C.smoke], 26, 6, 1.2, 1);
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.75, 1, 48),
      new THREE.MeshBasicMaterial({ color: '#ffb040', transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(x, y + 0.3, z);
    race.world.scene.add(ring);
    this.blasts.push({ mesh: ring, age: 0 });
    let hit = 0;
    for (const k of race.karts) {
      if (k === kart || k.pos.distanceToSquared(kart.pos) > BOMB.radius * BOMB.radius) continue;
      if (k.hit('tumble')) hit += 1;
    }
    race.sfx('explosion', kart);
    if (race.near(kart, 25)) race.shake = Math.max(race.shake, kart.isPlayer ? 0.5 : 0.35);
    if (kart.isPlayer) race.message('BOMBA!', '#ff9a3a', 1.1, hit ? `Piloti storditi: ${hit}` : 'Nessuno vicino');
  }

  // Il computer usa l'oggetto adesso?
  aiWantsToUse(k) {
    const race = this.race;
    const T = race.track;
    switch (k.item) {
      case 'pallone': {
        // c'è qualcuno davanti, più o meno nella mia direzione?
        return race.karts.some((o) => {
          if (o === k) return false;
          const d = T.delta(k.idx, o.idx) * T.spacing;
          const a = Math.atan2(o.pos.x - k.pos.x, o.pos.z - k.pos.z);
          return d > 4 && d < 35 && Math.abs(angleDiff(a, k.heading)) < 0.25;
        }) || Math.random() < 0.02;
      }
      case 'tartare':
        // qualcuno subito dietro (o dopo un po' comunque)
        return race.karts.some((o) => {
          const d = T.delta(o.idx, k.idx) * T.spacing;
          return o !== k && d > 2 && d < 22;
        }) || Math.random() < 0.01;
      case 'schiacciata':
        return k.place > 1;
      case 'lacca':
      case 'lacca3': {
        const s = T.sample(Math.round(k.idx + 15));
        return Math.abs(s.turn) < 0.03 && k.onGround;
      }
      case 'flash':
        return k.place > 2;
      case 'bomba':
        // qualcuno abbastanza vicino da stordirlo
        return race.karts.some((o) => o !== k && !o.finished && o.pos.distanceToSquared(k.pos) < (BOMB.radius * 0.8) ** 2)
          || Math.random() < 0.004;
      default:
        return true;
    }
  }

  // Per il disegno: i palloni tra la posizione di prima dell'ultimo passo della fisica e quella di adesso
  // (alpha 0-1, vedi interpolate in AyoKartScene), così si muovono fluidi anche a 120 Hz.
  interpolate(alpha) {
    for (const b of this.balls) {
      if (b.prev) b.mesh.position.lerpVectors(b.prev, b.pos, alpha);
    }
  }

  update(dt) {
    const race = this.race;
    const T = race.track;
    this.flashCooldown = Math.max(0, this.flashCooldown - dt);
    // onde delle bombe: si allargano fino al raggio dell'esplosione e spariscono
    for (const b of [...this.blasts]) {
      b.age += dt;
      const t = Math.min(1, b.age / BOMB.wave);
      b.mesh.scale.setScalar(1 + t * (BOMB.radius - 1));
      b.mesh.material.opacity = 0.85 * (1 - t);
      if (t >= 1) {
        b.mesh.removeFromParent();
        b.mesh.geometry.dispose();
        b.mesh.material.dispose();
        this.blasts.splice(this.blasts.indexOf(b), 1);
      }
    }
    for (const b of [...this.balls]) {
      // dove era prima di questo passo: il disegno sta tra le due posizioni (interpolate)
      (b.prev ??= b.pos.clone()).copy(b.pos);
      b.life -= dt;
      b.age += dt;
      if (b.life <= 0) {
        this.removeBall(b);
        continue;
      }
      if (b.homing && b.target && !b.target.finished) {
        // segue la pista fino al bersaglio, poi gli va addosso
        const t = b.target;
        const d = T.delta(b.idx, t.idx) * T.spacing;
        if (d > 10) {
          b.idx += (b.speed * dt) / T.spacing;
          b.lateral += (t.lateral - b.lateral) * Math.min(1, dt * 1.5);
          const p = T.pointAt(b.idx, b.lateral, HOMING.up + (t.up ?? 0));
          b.heading = Math.atan2(p.x - b.pos.x, p.z - b.pos.z);
          b.pos.copy(p);
        } else {
          const dx = t.pos.x - b.pos.x;
          const dz = t.pos.z - b.pos.z;
          const dist = Math.hypot(dx, dz) || 1;
          const step = Math.min(dist, b.speed * dt);
          b.pos.x += (dx / dist) * step;
          b.pos.z += (dz / dist) * step;
          b.pos.y += (t.pos.y + HOMING.up - b.pos.y) * Math.min(1, dt * 8);
          b.heading = Math.atan2(dx, dz);
          const q = T.query(b.pos.x, b.pos.z, b.idx, b.q);
          b.idx = q.idx;
        }
      } else if (b.rail != null) {
        // sulla rotaia, fino a dove finisce
        b.idx += (b.speed * dt) / T.spacing;
        if (!T.railOn(b.rail, b.idx) && !T.sample(Math.round(b.idx)).gap) {
          this.removeBall(b);
          continue;
        }
        const p = T.pointAt(b.idx, T.railLat(b.rail, b.idx), T.railUp(b.rail, b.idx) + BALL.up);
        b.heading = Math.atan2(p.x - b.pos.x, p.z - b.pos.z);
        b.pos.copy(p);
      } else {
        // dritto, con i rimbalzi sui muretti
        b.pos.x += Math.sin(b.heading) * b.speed * dt;
        b.pos.z += Math.cos(b.heading) * b.speed * dt;
        const q = T.query(b.pos.x, b.pos.z, b.idx, b.q);
        b.idx = q.idx;
        b.lateral = q.lateral;
        if (!q.sample.gap) {
          const limit = T.wallAt - BALL.radius;
          if (Math.abs(q.lateral) > limit) {
            const s = q.sample;
            const side = Math.sign(q.lateral);
            b.pos.x -= s.right.x * side * (Math.abs(q.lateral) - limit);
            b.pos.z -= s.right.z * side * (Math.abs(q.lateral) - limit);
            let vx = Math.sin(b.heading);
            let vz = Math.cos(b.heading);
            const vr = vx * s.right.x + vz * s.right.z;
            vx -= 2 * vr * s.right.x;
            vz -= 2 * vr * s.right.z;
            b.heading = Math.atan2(vx, vz);
            b.bounces += 1;
            race.world.particles.burst(b.pos.x, b.pos.y, b.pos.z, [C.white], 5, 3, 0.25, 0.2);
          }
          b.pos.y += (q.y + BALL.up + Math.abs(Math.sin(b.age * 9)) * 0.35 - b.pos.y) * Math.min(1, dt * 12);
        } else {
          b.vy -= 6 * dt;
          b.pos.y += b.vy * dt;
          if (b.pos.y < -1) {
            this.removeBall(b);
            continue;
          }
        }
      }
      b.mesh.position.copy(b.pos);
      b.mesh.rotation.x += dt * 14;
      b.mesh.rotation.y = b.heading;
      if (b.homing && Math.random() < 0.9) {
        race.world.particles.spark({ x: b.pos.x, y: b.pos.y, z: b.pos.z, vx: (Math.random() - 0.5) * 2, vy: 1 + Math.random() * 2, vz: (Math.random() - 0.5) * 2, life: 0.35, size: 0.5, color: C.fire });
      }
      // colpi
      let gone = false;
      for (const k of race.karts) {
        if (k === b.owner && b.age < 0.6) continue;
        if (k.respawn > 0) continue;
        const dx = k.pos.x - b.pos.x;
        const dz = k.pos.z - b.pos.z;
        if (dx * dx + dz * dz < 1.6 * 1.6 && Math.abs(k.pos.y + 0.6 - b.pos.y) < 1.8) {
          k.hit(b.homing ? 'tumble' : 'spin');
          race.onItemHit(k, b.owner, b.homing ? 'schiacciata' : 'pallone');
          this.removeBall(b);
          gone = true;
          break;
        }
      }
      if (gone) continue;
      for (const t of this.traps) {
        if (b.pos.distanceToSquared(t.pos) < 1.4) {
          this.removeTrap(t);
          this.removeBall(b);
          gone = true;
          break;
        }
      }
      if (gone) continue;
      for (const o of this.balls) {
        if (o !== b && b.pos.distanceToSquared(o.pos) < 1) {
          this.removeBall(o);
          this.removeBall(b);
          break;
        }
      }
    }
    for (const t of [...this.traps]) {
      t.age += dt;
      t.mesh.children[1].rotation.y += dt * 0.5;
      for (const k of race.karts) {
        if (k === t.owner && t.age < 0.8) continue;
        const dx = k.pos.x - t.pos.x;
        const dz = k.pos.z - t.pos.z;
        if (dx * dx + dz * dz < 1.3 * 1.3 && Math.abs(k.pos.y - t.pos.y) < 1.2) {
          if (k.auraTime <= 0) {
            k.hit('spin');
            race.onItemHit(k, t.owner, 'tartare');
          }
          race.world.particles.burst(t.pos.x, t.pos.y + 0.3, t.pos.z, [[1.4, 0.55, 0.35], C.white], 12, 4, 0.5, 0.3);
          this.removeTrap(t);
          break;
        }
      }
    }
  }

  dispose() {
    for (const b of this.balls) b.mesh.removeFromParent();
    for (const t of this.traps) t.mesh.removeFromParent();
    for (const b of this.blasts) {
      b.mesh.removeFromParent();
      b.mesh.geometry.dispose();
      b.mesh.material.dispose();
    }
    for (const d of [this.ballGeo, this.ballMat, this.fireMat, this.plateGeo, this.plateMat, this.fishGeo, this.fishMat, this.leafMat, this.leafGeo,
      this.chuteGeo, this.chuteMat, this.chuteLines, this.chuteLineMat]) d.dispose();
    this.ballMat.map?.dispose();
    this.fireMat.map?.dispose();
  }
}
