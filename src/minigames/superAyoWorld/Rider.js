// Ayo sulla sua tavola: corpo fisico invisibile + disegno (tavola e AyoSprite vestito come nel guardaroba).
// Il disegno ruota attorno al centro del corpo (capriole, giro della morte).
import { AyoSprite } from '../../components/AyoSprite.js';
import { playSfx } from '../../audio/sfx.js';
import { getEquipped } from '../../save.js';
import { BOARDS } from './art.js';
import { DEPTH, GROUND } from './LevelGenerator.js';

export const BODY_W = 22;
export const BODY_H = 88;
const FEET_GAP = 2; // righe vuote sotto le suole nel riquadro 50×98
const JUMP_V = [760, 660, 620]; // primo, secondo e terzo salto
const JUMP_CUT = 380; // lasciando il dito il salto si accorcia
const BOUNCE_V = 440; // rimbalzo sul nemico schiacciato (di più tenendo premuto)
const MAX_FALL = 1150;
const COYOTE = 0.1; // si può ancora saltare appena dopo il bordo
const BUFFER = 0.13; // un tocco poco prima di atterrare vale lo stesso
const FLIPS = [null, { turns: 1, duration: 0.42 }, { turns: 2, duration: 0.62 }];
const SCALES = { normal: 1, giant: 3, tiny: 0.5 }; // fattori interi (o metà) per pixel nitidi
// tratto in volo: tenendo premuto si sale, lasciando si scende
const FLIGHT_GRAVITY = 0.75; // rispetto alla gravità della zona
const FLIGHT_THRUST = 1650; // spinta in più della gravità
const FLIGHT_UP = 430;
const FLIGHT_DOWN = 520;
// jetpack: ugelli dello zaino rispetto al centro del corpo (lo zaino è grande come Ayo e gli sta dietro)
const JET_NOZZLE_X = 18;
const JET_NOZZLE_Y = 12;
// colpito: Ayo si vede solo a lampi (per GHOST_ON secondi ogni GHOST_PERIOD)
const GHOST_PERIOD = 0.46;
const GHOST_ON = 0.1;

// Scia sotto la tavola, diversa per ogni mezzo.
const TRAILS = {
  skate: { texture: 'saw:dot', tint: [0x8a8f9e, 0x6e7382], speedX: [-90, -30], speedY: [-50, -10], lifespan: 260, frequency: 70, gravityY: 300 },
  jet: { texture: 'saw:dot3', tint: [0xff9a3c, 0xffd23f, 0xff4f2a, 0x4ef0ff], speedX: [-300, -180], speedY: [-25, 25], lifespan: 240, frequency: 18, always: true, lift: 7 },
  sand: { texture: 'saw:dot', tint: [0xe8c27a, 0xf8e2b0, 0xd6aa62], speedX: [-180, -60], speedY: [-140, -40], lifespan: 380, frequency: 26, gravityY: 500 },
  surf: { texture: 'saw:dot', tint: [0xffffff, 0xbfe8ff, 0x7fd0ff], speedX: [-200, -60], speedY: [-190, -60], lifespan: 420, frequency: 14, gravityY: 700 },
  snow: { texture: 'saw:dot', tint: [0xffffff, 0xdfeaff], speedX: [-200, -60], speedY: [-160, -50], lifespan: 420, frequency: 16, gravityY: 500 },
  cloud: { texture: 'saw:dot3', tint: [0xffffff, 0xdceefc], speedX: [-120, -60], speedY: [-20, 20], lifespan: 360, frequency: 40, always: true, lift: 6 },
  jetpack: { texture: 'saw:dot3', tint: [0xff9a3c, 0xffd23f, 0xef5a2a, 0xfff3b0], speedX: [-90, -20], speedY: [140, 280], lifespan: 260, frequency: 10, gravityY: 0 },
};

const RAINBOW = [0xff6b6b, 0xffd23f, 0x7dff6b, 0x4ef0ff, 0xc34dff];

export class Rider {
  constructor(scene, x, vehicle) {
    this.scene = scene;
    this.mode = 'normal';
    this.scale = 1;
    this.gravity = 2000;
    this.jumpScale = 1;
    this.jumps = 0;
    this.coyote = 0;
    this.buffer = 0;
    this.holding = false;
    this.cutAllowed = false;
    this.flight = false; // tratto in volo: tieni premuto per salire
    this.flightStyle = 'rocket'; // 'rocket' (tavola a razzo) o 'jetpack' (zaino)
    this.thrusting = false; // in volo con il dito premuto
    this.nozzle = 1;
    this.ceilY = -Infinity;
    this.noJump = false; // davanti a un giro della morte il tocco serve a tenere premuto
    this.ghost = false; // colpito: lampeggia finché non passa o non viene colpito di nuovo
    this.flip = null;
    this.invulnerable = 0;
    this.grounded = true;
    this.wasGrounded = true;
    this.solid = true; // false durante giro della morte, salvataggio e caduta finale
    this.rescue = null;
    this.star = false;
    this.time = 0;
    this.onLand = null;

    this.zone = scene.add.zone(x, GROUND - BODY_H / 2, BODY_W, BODY_H);
    scene.physics.add.existing(this.zone);
    this.body = this.zone.body;
    this.body.setMaxVelocity(5000, MAX_FALL);

    this.shadow = scene.add.ellipse(x, GROUND, 30, 6, 0x000000, 0.25).setDepth(DEPTH.shadow);
    this.view = scene.add.container(x, GROUND - BODY_H / 2).setDepth(DEPTH.rider);
    this.inner = new Phaser.GameObjects.Container(scene, 0, BODY_H / 2);
    this.board = new Phaser.GameObjects.Image(scene, 0, 0, BOARDS.skate.key).setOrigin(0.5, 1);
    this.pack = new Phaser.GameObjects.Image(scene, 0, 0, 'saw:jetpack', 0).setOrigin(0.5, 1).setVisible(false);
    this.ayo = new AyoSprite(scene, 0, 0, getEquipped(), { scale: 1, pet: false });
    this.inner.add([this.board, this.pack, this.ayo]);
    this.view.add(this.inner);

    this.setVehicle(vehicle);
  }

  get centerX() {
    return this.body.center.x;
  }

  // Punto più alto del disegno (per la telecamera).
  get visualTop() {
    return this.view.y - (BODY_H / 2 + 18) * this.scale;
  }

  setVehicle(vehicle) {
    this.vehicle = vehicle;
    this.showBoard(this.boardFor());
  }

  boardFor() {
    if (this.rescue) return 'cloud';
    if (this.flight) return this.flightStyle === 'jetpack' ? 'jetpack' : 'jet';
    return this.vehicle;
  }

  // Tavola sotto i piedi, oppure (jetpack) niente tavola e lo zaino dietro ad Ayo.
  showBoard(kind) {
    if (this.boardKind === kind) return;
    this.boardKind = kind;
    const jetpack = kind === 'jetpack';
    this.board.setVisible(!jetpack);
    this.pack.setVisible(jetpack);
    if (jetpack) {
      this.ayo.y = FEET_GAP;
    } else {
      const info = BOARDS[kind];
      this.board.setTexture(info.key);
      this.ayo.y = -(this.board.height - info.deckTop - FEET_GAP);
    }
    this.pack.y = this.ayo.y;
    this.makeTrail(kind);
  }

  makeTrail(kind) {
    this.trail?.destroy();
    const t = TRAILS[kind];
    this.trailInfo = t;
    this.trail = this.scene.add.particles(0, 0, t.texture, {
      tint: t.tint,
      speedX: { min: t.speedX[0], max: t.speedX[1] },
      speedY: { min: t.speedY[0], max: t.speedY[1] },
      lifespan: t.lifespan,
      frequency: t.frequency,
      gravityY: t.gravityY ?? 0,
      alpha: { start: 1, end: 0 },
      emitting: false,
    }).setDepth(DEPTH.trail);
  }

  // Sposta Ayo con i piedi in (x, bottom), conservando la velocità.
  place(x, bottom) {
    const b = this.body;
    const vx = b.velocity.x;
    const vy = b.velocity.y;
    b.reset(x, bottom - b.height / 2);
    b.setVelocity(vx, vy);
  }

  setMode(mode) {
    if (this.mode === mode) return;
    this.mode = mode;
    this.scale = SCALES[mode];
    const b = this.body;
    const bottom = b.bottom;
    const x = b.center.x;
    const w = BODY_W * this.scale;
    const h = BODY_H * this.scale;
    this.zone.setSize(w, h);
    b.setSize(w, h);
    this.place(x, bottom);
    this.view.setScale(this.scale);
  }

  setFlight(on, ceilY = -Infinity, style = 'rocket') {
    this.flight = on;
    this.flightStyle = style;
    this.thrusting = false;
    this.ceilY = ceilY;
    this.flip = null;
    if (!on) this.body.setAccelerationY(0);
    this.showBoard(this.boardFor());
  }

  setStar(on) {
    this.star = on;
    if (!on) {
      this.ayo.redraw();
      this.board.clearTint();
    }
  }

  press() {
    this.holding = true;
    this.buffer = BUFFER;
  }

  release() {
    this.holding = false;
    const cut = JUMP_CUT * this.jumpScale;
    if (this.cutAllowed && this.body.velocity.y < -cut) this.body.velocity.y = -cut;
    this.cutAllowed = false;
  }

  // Rimbalzo dopo aver schiacciato un nemico o una tanica.
  bounce(speed = BOUNCE_V) {
    const v = (this.holding ? speed * 1.4 : speed) * this.jumpScale;
    this.body.setVelocityY(-v);
    this.jumps = Math.min(this.jumps, 1);
    this.cutAllowed = false;
  }

  launch(speed) {
    this.body.setVelocityY(-speed * this.jumpScale);
    this.jumps = 1;
    this.cutAllowed = false;
    this.startFlip(FLIPS[1]);
  }

  // Piccolo sobbalzo quando Ayo viene colpito.
  knock() {
    if (this.body.velocity.y > -300) this.body.setVelocityY(-300);
    this.cutAllowed = false;
  }

  jump(index) {
    const v = JUMP_V[index] * this.jumpScale * (this.mode === 'tiny' ? 1.06 : 1);
    this.body.setVelocityY(-v);
    this.jumps = index + 1;
    this.coyote = 0;
    this.buffer = 0;
    this.cutAllowed = this.holding;
    if (index > 0) this.startFlip(FLIPS[index]);
    playSfx(['jump', 'double', 'triple'][index]);
    this.onJump?.(index);
  }

  startFlip(flip) {
    this.flip = { ...flip, t: 0 };
  }

  // Ayo è caduto in un buco: lo riporta su una nuvola finché sotto non c'è di nuovo terra.
  startRescue(x) {
    this.rescue = { t: 0, baseY: GROUND - 230 * this.scale };
    this.solid = false;
    this.flip = null;
    this.view.rotation = 0;
    this.body.setAllowGravity(false);
    this.body.setVelocityY(0);
    this.place(x, this.rescue.baseY);
    this.showBoard('cloud');
  }

  endRescue() {
    this.rescue = null;
    this.solid = true;
    this.body.setAllowGravity(true);
    this.showBoard(this.boardFor());
    this.jumps = 1;
  }

  // Timer che scorrono anche quando Ayo non si muove nel mondo (es. nella discesa a corsie).
  tick(dt) {
    this.time += dt;
    if (this.invulnerable > 0) this.invulnerable -= dt;
  }

  // Trasparenza del disegno: lampi da colpito, lampeggio veloce subito dopo aver perso una vita.
  currentAlpha() {
    if (this.ghost) return this.time % GHOST_PERIOD < GHOST_ON ? 1 : 0;
    if (this.invulnerable > 0 && !this.star) return Math.floor(this.time * 14) % 2 === 0 ? 0.35 : 1;
    return 1;
  }

  update(dt, { groundAt, active }) {
    const b = this.body;
    this.tick(dt);

    if (this.rescue) {
      this.rescue.t += dt;
      const bottom = this.rescue.baseY + Math.round(Math.sin(this.rescue.t * 5) * 3);
      b.setVelocityY(0);
      this.place(b.center.x, bottom);
      if (this.rescue.t > 1.1 && groundAt(b.center.x - 20) && groundAt(b.center.x + 40)) this.endRescue();
    }

    // da giganti i buchi non fanno paura: si resta all'altezza del terreno
    let floored = false;
    if (this.mode === 'giant' && b.enable && b.bottom > GROUND) {
      b.setVelocityY(Math.min(0, b.velocity.y));
      this.place(b.center.x, GROUND);
      floored = true;
    }

    if (this.flight) {
      const g = this.gravity * FLIGHT_GRAVITY;
      b.setGravityY(g);
      this.thrusting = this.holding && active;
      b.setAccelerationY(this.thrusting ? -(g + FLIGHT_THRUST) : 0);
      b.velocity.y = Phaser.Math.Clamp(b.velocity.y, -FLIGHT_UP, FLIGHT_DOWN);
      if (b.top < this.ceilY) {
        this.place(b.center.x, this.ceilY + b.height);
        b.velocity.y = Math.max(0, b.velocity.y);
      }
    } else {
      b.setGravityY(this.gravity * (this.mode === 'tiny' ? 0.8 : 1));
    }

    this.wasGrounded = this.grounded;
    this.grounded = !this.rescue && (b.blocked.down || b.touching.down || floored);
    if (this.grounded) {
      this.coyote = COYOTE;
      if (b.velocity.y >= 0) this.jumps = 0;
      if (!this.wasGrounded) this.land();
    } else {
      this.coyote -= dt;
    }

    this.buffer -= dt;
    if (active && this.buffer > 0 && !this.rescue && !this.flight && !this.noJump) {
      if (this.jumps === 0 && this.coyote > 0) {
        this.jump(0);
      } else if (this.jumps < 3) {
        this.jump(Math.max(1, this.jumps));
      }
    }

    this.syncView(dt, groundAt);
  }

  land() {
    this.flip = null;
    this.view.rotation = 0;
    this.onLand?.();
  }

  syncView(dt, groundAt) {
    const b = this.body;
    if (!this.loop) {
      this.view.setPosition(b.center.x, b.center.y);
      if (this.flip) {
        this.flip.t += dt;
        const u = Math.min(1, this.flip.t / this.flip.duration);
        this.view.rotation = (1 - (1 - u) ** 2) * this.flip.turns * Math.PI * 2;
        if (u >= 1) {
          this.flip = null;
          this.view.rotation = 0;
        }
      } else if (!this.grounded) {
        const tilt = Phaser.Math.Clamp(b.velocity.y / (this.flight ? 2200 : 4000), -0.2, 0.2);
        this.view.rotation += (tilt - this.view.rotation) * Math.min(1, dt * 10);
      } else {
        this.view.rotation = 0;
      }
    }

    const alpha = this.currentAlpha();
    this.view.setAlpha(alpha);

    if (this.star) {
      const color = RAINBOW[Math.floor(this.time * 12) % RAINBOW.length];
      this.tintAyo(color);
      this.board.setTint(color);
    }

    // ombra sul terreno quando Ayo è in aria
    const height = GROUND - b.bottom;
    const showShadow = this.solid && !this.loop && alpha > 0 && height > 4 && groundAt(b.center.x);
    this.shadow.setVisible(showShadow);
    if (showShadow) {
      const k = Phaser.Math.Clamp(1 - height / 400, 0.3, 1);
      this.shadow.setPosition(b.center.x, GROUND - 1).setScale(k * this.scale, k);
    }

    const angle = this.view.rotation;
    if (this.boardKind === 'jetpack') {
      // fiamme solo mentre si spinge; le particelle escono a turno dai due ugelli
      this.pack.setFrame(this.thrusting ? 1 + (Math.floor(this.time * 18) % 2) : 0);
      this.trail.emitting = this.thrusting && alpha > 0;
      this.nozzle = -this.nozzle;
      const ox = this.nozzle * JET_NOZZLE_X * this.scale;
      const oy = JET_NOZZLE_Y * this.scale;
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      this.trail.setPosition(this.view.x + ox * cos - oy * sin, this.view.y + ox * sin + oy * cos);
      return;
    }
    const t = this.trailInfo;
    this.trail.emitting = this.view.visible && alpha > 0 && !this.loop && (this.grounded || t.always || this.rescue != null);
    const back = (this.board.width / 2 - 6) * this.scale;
    const bx = this.view.x - Math.cos(angle) * back;
    const by = this.view.y + (BODY_H / 2 - (t.lift ?? 2)) * this.scale;
    this.trail.setPosition(bx, by);
  }

  tintAyo(color) {
    const walk = (object) => {
      if (object.list) object.list.forEach(walk);
      else if (object.visible && object.setTint) object.setTint(color);
    };
    walk(this.ayo);
  }

  // Fine partita: la tavola vola via e Ayo cade giù dallo schermo.
  playDeath(bottomY) {
    this.solid = false;
    this.body.enable = false;
    this.trail.emitting = false;
    this.shadow.setVisible(false);
    this.flip = null;
    this.view.setAlpha(1);
    const scene = this.scene;
    if (this.board.visible) {
      const board = scene.add.image(this.view.x, this.view.y + (BODY_H / 2) * this.scale, this.board.texture.key)
        .setOrigin(0.5, 1).setScale(this.scale).setDepth(DEPTH.rider);
      this.board.setVisible(false);
      scene.tweens.add({ targets: board, x: board.x + 170, y: board.y - 70, angle: 540, alpha: 0, duration: 900, ease: 'Quad.easeOut', onComplete: () => board.destroy() });
    }
    this.pack.setFrame(0);
    scene.tweens.chain({
      targets: this.view,
      tweens: [
        { y: this.view.y - 110, rotation: 0.4, duration: 380, ease: 'Quad.easeOut' },
        { y: bottomY + 120 * this.scale, rotation: 2.2, duration: 800, ease: 'Quad.easeIn' },
      ],
    });
  }

  destroy() {
    this.trail?.destroy();
    this.shadow.destroy();
    this.view.destroy();
    this.zone.destroy();
  }
}
