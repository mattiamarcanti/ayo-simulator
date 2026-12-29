// Super Ayo World: Ayo corre da solo sulla sua tavola; un tocco = salto (fino a 3 di fila).
// Gli scenari (Pescarola - Via Agucchi, Tunisia - Mare, Montagna...) arrivano in ordine casuale,
// collegati da portali (vedi zones.js). Lungo la strada: giri della morte, tratti in volo, tratti col jetpack,
// discese a corsie, muri da sfondare e un bonus che capovolge il mondo.
// I poteri escono dai blocchi arcobaleno e finiscono nel riquadro in alto: si usano toccandolo.
import { COLORS, TEXT_SIZE } from '../../config.js';
import { playSfx } from '../../audio/sfx.js';
import { AyoSprite } from '../../components/AyoSprite.js';
import { formatMultiplier, getEquipped, getHappinessLevel, getRecord, getScoreMultiplier, multiplyScore } from '../../save.js';
import { enterScene, goTo } from '../../scenes/nav.js';
import { PixelButton } from '../../ui/Button.js';
import { getSafeArea } from '../../ui/safeArea.js';
import { pixelText, textWidth } from '../../ui/text.js';
import { evenDown, hex } from '../../utils.js';
import { POWERUPS, createCommonTextures, createZoneExtras, createZoneTextures } from './art.js';
import { LaneRun } from './LaneRun.js';
import { BLOCK_POWERS, DEPTH, GROUND, LevelGenerator } from './LevelGenerator.js';
import { LOOP_IDS, LOOP_SHAPES, buildLoopPath, loopSpan, makeLoopTexture } from './loops.js';
import { BODY_H, Rider } from './Rider.js';
import { createScenery } from './scenery.js';
import { createSpaceTextures, spacePassage } from './spaceTravel.js';
import { clearAyoverse, rollAyoverse } from './ayoverse.js';
import { ZONES, buildRoute, markSeen } from './zones.js';

export const MINIGAME_ID = 'super_ayo_world';

const START_LIVES = 3;
const MAX_LIVES = 5;
const HIT_INVULNERABLE = 1.6; // dopo aver perso una vita
const GHOST_GRACE = 0.9; // subito dopo il primo colpo, per non prenderne due insieme
const POWER_TIME = { giant: 8, tiny: 8, star: 7, magnet: 10, flip: 12, ghost: 7 };
const POWER_NAMES = {
  giant: 'AYO GIGANTE!',
  tiny: 'MINI AYO!',
  star: 'INVINCIBILE!',
  magnet: 'CALAMITA!',
  heart: '+1 VITA!',
  flip: 'SOTTOSOPRA!',
};
// Riquadro POTERI della schermata iniziale (`showPowersInfo`): nome e spiegazione dei poteri dei blocchi
// arcobaleno, nell'ordine di BLOCK_POWERS (un potere nuovo va aggiunto anche qui).
const POWER_HELP = {
  giant: ['Ayo gigante', `Per ${POWER_TIME.giant} secondi Ayo diventa enorme: sfonda i blocchi, non si fa male e prende tutti gli Ayocoins. In volo non si può usare.`],
  magnet: ['Calamita', `Per ${POWER_TIME.magnet} secondi gli Ayocoins vicini arrivano da soli.`],
  heart: ['Cuore', `+1 vita (al massimo ${MAX_LIVES}). Con le vite piene vale 800 punti.`],
  tiny: ['Mini Ayo', `Per ${POWER_TIME.tiny} secondi Ayo diventa piccolissimo.`],
  star: ['Stella', `Per ${POWER_TIME.star} secondi sei invincibile.`],
};
const POWERS_INTRO = 'Prendi i blocchi arcobaleno: il potere va nel riquadro in alto, toccalo quando vuoi usarlo. I blocchi gialli danno Ayocoins.';
// riquadro del potere (in alto, stile Mario Kart)
const SLOT_SPIN = 1.1; // secondi di "roulette" prima di scoprire il potere
const SLOT_TICK = 0.07;
const ROULETTE = BLOCK_POWERS; // icone che girano prima di scoprire il potere
const SLOT_FULL_BONUS = 300; // blocco arcobaleno preso con un potere già pronto
const NOT_IN_FLIGHT = ['giant', 'tiny']; // poteri che in volo non si possono usare
// jetpack: missili da destra, annunciati da un cartello che segue l'altezza di Ayo
const MISSILE_FIRST = 2; // secondi prima del primo missile
const MISSILE_TRACK = 1.1; // il cartello insegue Ayo...
const MISSILE_LOCK = 0.4; // ...poi si ferma e lampeggia, e parte il missile
const MISSILE_SPEED = 380; // verso sinistra, in più del movimento del mondo
const WORD_BONUS = 500; // scritta di monete presa tutta
const BASE_SPEED = 200;
const MAX_SPEED = 330;
const LAP_SPEED = 30; // in più a ogni giro completo
const RAMP = 24000; // pixel da percorrere per arrivare alla velocità massima
const SPRING_V = 1050;
// colore del fondo dei buchi in ogni zona
const PIT_COLORS = {
  pescarola: '#0b0914',
  space: '#04020c',
  desert: '#3a2414',
  medina: '#2a1c14',
  sea: '#0f3a66',
  dolomiti: '#1c2a44',
  sport: '#1a2418',
  roman: '#140e0a',
  metro: '#0e0e12',
  sewer: '#1a2614',
  production: '#1c2430',
  testing: '#1c2430',
  lasermelt: '#0c0a0a',
  bologna: '#2a1610',
  colli: '#2a1a0e',
};
// giro della morte
const LOOP_APPROACH = 190; // pixel prima dell'entrata in cui il tocco non fa saltare
const LOOP_GRACE = 0.14; // all'inizio del giro c'è ancora tempo per premere
const LOOP_SAFE_END = 0.9; // da qui in poi si può lasciare
// mondo sottosopra
const FLIP_TIME = 0.7;
// muro da sfondare
const SMASH_TIME = 3.2;
const SWIPE_MIN = 24;

// Esplosioni di particelle usate in tutto il gioco.
const BURSTS = {
  fire: { tint: [0xffd23f, 0xff9a3c, 0xef5a2a, 0xfff3b0], speed: [80, 300], lifespan: 500, gravityY: 300, texture: 'saw:dot3' },
  dust: { tint: [0x8a8f9e, 0xb8bcc8, 0x5a5f6e], speed: [40, 160], lifespan: 450, gravityY: 200 },
  spark: { tint: [0xffffff, 0xfff3b0, 0x4ef0ff], speed: [60, 220], lifespan: 350, gravityY: 0 },
  coin: { tint: [0xffd45c, 0xfff1a8, 0xffffff], speed: [40, 140], lifespan: 300, gravityY: 0 },
  brick: { tint: [0xb07a4a, 0x8a5a34, 0x5a6170, 0x9aa3ad], speed: [120, 320], lifespan: 650, gravityY: 900, texture: 'saw:dot3' },
  water: { tint: [0xffffff, 0xbfe8ff, 0x4fb8ee], speed: [120, 320], lifespan: 600, gravityY: 900, angle: [210, 330] },
  snow: { tint: [0xffffff, 0xdfeaff], speed: [30, 120], lifespan: 400, gravityY: 300 },
  earth: { tint: [0x6e4a2c, 0x5a3a22, 0x8a6440, 0x3e2614], speed: [80, 280], lifespan: 600, gravityY: 900, texture: 'saw:dot3', angle: [200, 340] },
  magic: { tint: [0xc34dff, 0xff6bd6, 0x4ee8ff, 0xffffff], speed: [60, 260], lifespan: 700, gravityY: 0, texture: 'saw:spark' },
};

// Tutto resta fermo rispetto allo schermo, anche dentro ai contenitori.
function fixToScreen(object) {
  object.setScrollFactor?.(0);
  object.list?.forEach(fixToScreen);
}

export class SuperAyoWorldScene extends Phaser.Scene {
  constructor() {
    super({ key: 'SuperAyoWorld', physics: { arcade: { gravity: { y: 0 }, fps: 120 } } });
  }

  init(data) {
    this.minigameId = data?.minigameId ?? MINIGAME_ID;
  }

  create() {
    // una partita interrotta dalla pausa potrebbe aver lasciato tutto fermo
    this.physics.world.resume();
    this.tweens.resumeAll();
    this.time.paused = false;
    this.cameras.main.setRotation(0).setZoom(1);

    createCommonTextures(this);
    createSpaceTextures(this);
    for (const zone of ZONES) {
      if (zone.random) continue; // si disegna quando ci si entra (randomZone)
      createZoneTextures(this, zone.id);
      createZoneExtras(this, zone);
    }

    this.state = 'ready';
    this.paused = false;
    this.finished = false;
    this.score = 0; // punteggio di base: la felicità lo moltiplica nell'HUD e nei Risultati
    this.scoreMultiplier = getScoreMultiplier();
    this.coins = 0;
    this.lives = START_LIVES;
    this.lap = 1;
    this.zonesCleared = 0;
    this.stomps = 0;
    this.combo = 0;
    this.bestCombo = 0;
    this.distance = 0;
    this.speed = BASE_SPEED;
    this.difficulty = 0;
    this.powers = {};
    this.stored = null; // potere nel riquadro: { kind, spin, tick, shown }
    this.slotUsable = false;
    this.slotActive = null; // potere attivato dal riquadro e ancora in corso: il riquadro ne mostra i secondi
    this.pressPointers = new Set();
    this.missileWarnings = [];
    this.wordsDone = 0;
    this.loop = null;
    this.flight = null;
    this.lanes = null;
    this.smash = null;
    this.flipped = false;
    this.flipAnim = null;
    this.freezers = new Set();
    this.camCatch = false;
    this.gesture = null;
    this.loopPaths = {};
    this.loopDefs = {};
    this.popLabels = new Set();
    this.bgObjects = [];
    this.powerHud = [];
    this.overlayObjects = [];
    this.powersInfo = null;
    this.layout = this.computeLayout();

    // ordine casuale delle location, prima quelle non ancora viste nelle partite di prima
    this.route = buildRoute();
    this.routeNewLap = false;
    this.lapStart = false;

    this.groundGroup = this.physics.add.staticGroup();
    this.solids = this.physics.add.staticGroup();
    this.obstacles = this.physics.add.staticGroup();
    this.hazards = this.physics.add.staticGroup();
    this.enemies = this.physics.add.group({ allowGravity: false, immovable: true });

    this.createBursts();
    this.generator = new LevelGenerator(this);
    const first = this.route.shift();
    this.rider = new Rider(this, 0, ZONES[first].vehicle ?? 'skate');
    this.rider.onLand = () => this.onLand();
    this.rider.onJump = (index) => this.onJump(index);
    this.rider.ayo.startIdle();
    this.createColliders();

    this.loadZone(first);
    this.createHud();
    this.showStartOverlay();
    this.setupInput();
    this.setupSystemEvents();
    enterScene(this);
  }

  // ------------------------------------------------------------------ misure

  computeLayout() {
    const W = this.scale.width;
    const H = this.scale.height;
    const safe = getSafeArea();
    const hudTop = safe.top + 8;
    return {
      W,
      H,
      safe,
      left: safe.left + 12,
      right: W - safe.right - 12,
      hudTop,
      hudBottom: hudTop + 80,
      groundY: Math.round(Math.min(H - safe.bottom - 96, H * 0.74)),
      playerX: Math.round(W * 0.25),
    };
  }

  baseScrollY() {
    return GROUND - this.layout.groundY;
  }

  // Area inquadrata, calcolata dallo scroll attuale (worldView si aggiorna solo al disegno,
  // quindi subito dopo un cambio di zona sarebbe ancora quella vecchia).
  get viewRect() {
    const cam = this.cameras.main;
    return { left: cam.scrollX, right: cam.scrollX + cam.width, top: cam.scrollY, bottom: cam.scrollY + cam.height };
  }

  get frozen() {
    return this.freezers.size > 0;
  }

  // Il mondo si ferma (fisica compresa) finché tutti i motivi non sono finiti.
  freeze(reason) {
    this.freezers.add(reason);
    this.physics.world.pause();
  }

  unfreeze(reason) {
    this.freezers.delete(reason);
    if (!this.frozen && !this.paused) this.physics.world.resume();
  }

  // ------------------------------------------------------------------ zone e sfondo

  loadZone(index) {
    this.zoneIndex = index;
    markSeen(index);
    this.zone = ZONES[index].random ? this.randomZone(ZONES[index]) : ZONES[index];
    this.setFlipped(false, true);
    this.passing = {}; // cose che passano una volta sola nello scenario (updatePassers)
    this.buildBackground();
    this.generator.start(this.zone, this.scenery);
    clearAyoverse(this, this.zone.id); // quello che c'era prima non è più sullo schermo
    for (const id of LOOP_IDS) this.loopDef(id);

    const r = this.rider;
    r.gravity = this.zone.gravity;
    r.jumpScale = this.zone.jumpScale;
    this.flight = null;
    this.clearMissileWarnings();
    r.setFlight(false);
    r.noJump = false;
    r.setVehicle(this.zone.vehicle);
    r.body.enable = true;
    r.solid = true;
    r.loop = false;
    r.view.setVisible(true).setScale(r.scale).setRotation(0).setAlpha(1);
    r.body.setVelocity(0, 0);
    r.place(0, GROUND);
    this.lastX = r.centerX;
    this.camCatch = false;

    const cam = this.cameras.main;
    cam.scrollX = r.centerX - this.layout.playerX;
    cam.scrollY = this.baseScrollY();
    this.updateBackground();
  }

  // Scenario tutto a caso (Beyond the AyoVerse): nasce adesso, coi suoi disegni.
  randomZone(base) {
    const zone = rollAyoverse(base);
    createZoneTextures(this, zone.id);
    createZoneExtras(this, zone);
    return zone;
  }

  // La prossima zona del percorso (senza consumarla). Finito un giro se ne mescola un altro.
  nextZone() {
    if (!this.route.length) {
      this.route = buildRoute();
      this.routeNewLap = true;
    }
    const index = this.route[0];
    const zone = ZONES[index];
    const newLap = this.routeNewLap;
    // niente portale per lo Spazio (si parte col razzo e si torna con la capsula: spaceTravel.js)
    // e per sotto terra (si scende in un buco o si risale: undergroundPassage)
    let passage = null;
    if (!!zone.orbit !== !!this.zone.orbit) passage = zone.orbit ? 'launch' : 'land';
    else if (!!zone.underground !== !!this.zone.underground) passage = zone.underground ? 'down' : 'up';
    return { index, zone, newLap, passage, portal: !passage && (newLap || zone.location !== this.zone.location) };
  }

  // Giro della morte di una forma, adattato alla larghezza dello schermo.
  loopDef(id) {
    const shape = LOOP_SHAPES[id];
    const scale = Math.min(1, Math.floor(((this.layout.W - 44) / loopSpan(shape)) * 100) / 100);
    const key = `saw:loop:${this.zone.id}:${id}:${scale}`;
    if (this.loopDefs[key]) return this.loopDefs[key];
    const pathKey = `${id}:${scale}`;
    const path = this.loopPaths[pathKey] ?? (this.loopPaths[pathKey] = buildLoopPath(shape, scale));
    const { ox, oy } = makeLoopTexture(this, key, path, this.scenery.loopColors);
    this.loopDefs[key] = { id, key, path, ox, oy, bonus: shape.bonus };
    return this.loopDefs[key];
  }

  buildBackground() {
    this.bgObjects.forEach((o) => o.destroy());
    const L = this.layout;
    const sc = createScenery(this, this.zone.id, L.W, L.H, L.groundY);
    this.scenery = sc;

    const sky = this.add.image(0, 0, sc.skyKey).setOrigin(0);
    // sotto il cielo: il fondo scuro dei buchi (e lo spazio scoperto quando la telecamera sale)
    const filler = this.add.rectangle(0, L.groundY + 8, L.W, L.H, hex(this.zone.pit ?? PIT_COLORS[this.zone.id] ?? COLORS.ink)).setOrigin(0);
    this.layers = sc.layers.map((layer) => {
      const sprite = this.add.tileSprite(0, L.groundY - layer.height, L.W, layer.height, layer.key).setOrigin(0);
      sprite.factor = layer.factor;
      sprite.layerHeight = layer.height;
      return sprite;
    });
    for (const o of [sky, filler]) o.setScrollFactor(0).setDepth(DEPTH.sky);
    for (const o of this.layers) o.setScrollFactor(0).setDepth(DEPTH.layers);
    // cose che si vedono una volta sola, tra uno strato e l'altro (over = lo strato che hanno dietro)
    this.passers = sc.once.map((o) => {
      const image = this.add.image(-o.w, 0, o.key).setOrigin(0).setScrollFactor(0).setDepth(DEPTH.layers + 0.5);
      for (const front of this.layers.slice(o.over + 1)) front.setDepth(DEPTH.layers + 1);
      // se cambia lo schermo riparte da dov'era: non passa due volte
      this.passing[o.name] ??= { moving: false, x: -o.w };
      return Object.assign(image, { at: o.at, factor: o.factor, speed: o.speed, run: this.passing[o.name] });
    });
    this.weather = this.createWeather(this.zone.weather);
    this.bgObjects = [sky, filler, ...this.layers, ...this.passers, this.weather].filter(Boolean);
  }

  createWeather(kind) {
    const L = this.layout;
    const configs = {
      rain: {
        texture: 'saw:streak',
        x: { min: 0, max: L.W + 240 },
        y: -12,
        speedX: { min: -170, max: -130 },
        speedY: { min: 680, max: 820 },
        lifespan: Math.round((L.H / 700) * 1000),
        frequency: 14,
        tint: 0x9fb4e0,
        alpha: 0.5,
        rotate: 11,
      },
      snow: {
        texture: 'saw:dot',
        x: { min: 0, max: L.W + 320 },
        y: -10,
        speedX: { min: -150, max: -60 },
        speedY: { min: 50, max: 120 },
        lifespan: 9000,
        frequency: 70,
        alpha: 0.9,
      },
      dust: {
        texture: 'saw:dot',
        x: L.W + 10,
        y: { min: L.hudBottom, max: L.groundY },
        speedX: { min: -440, max: -280 },
        speedY: { min: -20, max: 20 },
        lifespan: 2200,
        frequency: 80,
        tint: 0xf8e2b0,
        alpha: 0.6,
      },
      // gocce che cadono dal soffitto delle fognature
      drips: {
        texture: 'saw:streak',
        x: { min: 0, max: L.W + 200 },
        y: L.hudBottom,
        speedX: { min: -30, max: -10 },
        speedY: { min: 420, max: 520 },
        lifespan: Math.round(((L.groundY - L.hudBottom) / 470) * 1000),
        frequency: 160,
        tint: 0x9adf4a,
        alpha: 0.7,
        scaleY: 0.6,
      },
      // scintille del laser che volano e ricadono
      sparks: {
        texture: 'saw:dot',
        x: { min: 0, max: L.W + 200 },
        y: { min: L.hudBottom + 40, max: L.groundY - 60 },
        speedX: { min: -220, max: -80 },
        speedY: { min: -120, max: 20 },
        gravityY: 300,
        lifespan: 900,
        frequency: 70,
        tint: [0xffd23f, 0xff7a1c, 0xfff3b0],
        alpha: { start: 1, end: 0 },
      },
      // coriandoli (Beyond the AyoVerse)
      confetti: {
        texture: 'saw:dot3',
        x: { min: 0, max: L.W + 260 },
        y: -10,
        speedX: { min: -130, max: -50 },
        speedY: { min: 70, max: 150 },
        rotate: { min: 0, max: 360 },
        lifespan: 8000,
        frequency: 110,
        tint: [0xff4f6a, 0xffd23f, 0x5ee87a, 0x4ec8ff, 0xc34dff, 0xffffff],
        alpha: 0.9,
      },
    };
    const config = configs[kind];
    if (!config) return null;
    const { texture, ...rest } = config;
    const emitter = this.add.particles(0, 0, texture, rest).setScrollFactor(0).setDepth(DEPTH.weather);
    emitter.fastForward(3000, 50);
    if (this.paused) emitter.pause();
    return emitter;
  }

  updateBackground(dt = 0) {
    const cam = this.cameras.main;
    const dy = cam.scrollY - this.baseScrollY();
    for (const layer of this.layers) {
      layer.tilePositionX = Math.round(cam.scrollX * layer.factor);
      layer.y = Math.round(this.layout.groundY - layer.layerHeight - dy);
    }
    this.updatePassers(dt);
  }

  // Cose che compaiono una volta sola: ferme nel paesaggio (factor: scorrono come uno strato, partendo da x = at),
  // oppure in movimento come il tram di Bologna, che parte arrivando al suo punto, con la telecamera a terra,
  // e attraversa lo schermo.
  updatePassers(dt) {
    const cam = this.cameras.main;
    const dy = cam.scrollY - this.baseScrollY();
    for (const o of this.passers) {
      const { run } = o;
      if (o.factor) run.x = o.at - cam.scrollX * o.factor;
      else if (!run.moving && cam.scrollX >= o.at && Math.abs(dy) < 60 && !this.loop) run.moving = true;
      if (run.moving && run.x < this.layout.W) run.x += o.speed * dt;
      o.x = Math.round(run.x);
      o.y = Math.round(this.layout.groundY - o.height - dy);
    }
  }

  createBursts() {
    this.bursts = {};
    for (const [name, b] of Object.entries(BURSTS)) {
      this.bursts[name] = this.add.particles(0, 0, b.texture ?? 'saw:dot', {
        tint: b.tint,
        speed: { min: b.speed[0], max: b.speed[1] },
        angle: b.angle ? { min: b.angle[0], max: b.angle[1] } : { min: 0, max: 360 },
        lifespan: b.lifespan,
        gravityY: b.gravityY,
        alpha: { start: 1, end: 0 },
        emitting: false,
      }).setDepth(DEPTH.fx);
    }
  }

  burst(name, x, y, count) {
    this.bursts[name]?.explode(count, x, y);
  }

  allEmitters() {
    return [...Object.values(this.bursts), this.rider.trail, this.weather].filter(Boolean);
  }

  // ------------------------------------------------------------------ collisioni

  createColliders() {
    const r = this.rider;
    const running = () => r.solid && this.state === 'run';
    this.physics.add.collider(r.zone, this.groundGroup, null, () => r.solid);
    this.physics.add.collider(r.zone, this.solids, (_, s) => this.onSolid(s), (_, s) => this.processSolid(s));
    this.physics.add.collider(r.zone, this.obstacles, null, (_, o) => this.processObstacle(o));
    this.physics.add.overlap(r.zone, this.enemies, (_, e) => this.onEnemy(e), running);
    this.physics.add.overlap(r.zone, this.hazards, (_, h) => this.onHazard(h), running);
  }

  // Gigante o stella: Ayo abbatte tutto e non si fa male.
  get powered() {
    return this.rider.mode === 'giant' || Boolean(this.powers.star);
  }

  // Monete attirate da Ayo: da gigante le prende tutte, con la calamita quelle vicine.
  magnet() {
    if (this.rider.mode === 'giant') return { radius: 1000, speed: 1100 };
    if (this.powers.magnet) return { radius: 190, speed: 520 };
    return null;
  }

  // Ayo stava scendendo e un attimo prima era sopra all'oggetto?
  landsOn(body, margin) {
    const pb = this.rider.body;
    return pb.velocity.y >= 0 && pb.prev.y + pb.height <= body.top + margin;
  }

  processSolid(s) {
    if (!this.rider.solid) return false;
    if (s.isBlock && this.rider.mode === 'giant') {
      this.score += 50;
      this.generator.smashBlock(s);
      return false;
    }
    return true;
  }

  onSolid(s) {
    if (!s.isBlock) return;
    const pb = this.rider.body;
    if ((pb.touching.up || pb.blocked.up) && pb.top >= s.body.bottom - 8) {
      this.score += 20;
      this.generator.bumpBlock(s);
    }
  }

  processObstacle(o) {
    const r = this.rider;
    if (!r.solid || this.state !== 'run') return false;
    const landing = this.landsOn(o.body, 6);
    const x = o.x;
    const y = o.y - o.displayHeight / 2;

    if (o.spring) {
      if (landing) this.launchSpring(o);
      return false;
    }
    if (landing && !o.explosive && !this.powered) return true;

    if (o.explosive) {
      // schiacciata da sopra esplode senza far male; presa di lato fa male
      o.destroy();
      this.generator.explode(x, y, { radius: 70 });
      if (landing) {
        r.bounce(520);
        this.score += 200;
        this.popText(x, y - 30, '200');
      } else if (!this.powered) {
        this.playerHit();
      }
      return false;
    }

    if (this.powered) {
      this.score += 100;
      this.popText(x, y - 20, '100');
    } else {
      this.playerHit();
    }
    this.generator.breakObstacle(o);
    return false;
  }

  launchSpring(o) {
    o.setFrame(1);
    this.time.delayedCall(160, () => o.active && o.setFrame(0));
    this.rider.launch(SPRING_V);
    playSfx('spring');
  }

  onEnemy(e) {
    if (e.dead || !e.active) return;
    const r = this.rider;
    if (this.powered) {
      this.score += 200;
      this.popText(e.x, e.y - e.displayHeight, '200');
      playSfx('stomp');
      this.generator.killEnemy(e, 'power');
      return;
    }
    const margin = e.kind === 'flyer' || e.kind === 'shooter' ? 16 : 10;
    if (e.stompable && r.body.velocity.y > 0 && this.landsOn(e.body, margin)) {
      this.stompEnemy(e);
      return;
    }
    if (r.invulnerable > 0) return;
    // il missile del jetpack toglie subito una vita intera
    const heavy = Boolean(e.rocket);
    if (!e.stompable) this.generator.killEnemy(e, 'pop');
    if (heavy) this.heavyHit();
    else this.playerHit();
  }

  // Colonne del tratto in volo e barre elettriche del jetpack.
  onHazard(h) {
    if (!h.active || h.zapper?.broken) return;
    if (this.powered) {
      this.score += 100;
      if (h.zapper) {
        this.generator.breakZapper(h.zapper);
        return;
      }
      this.burst('brick', h.x, this.rider.body.center.y, 12);
      playSfx('break');
      h.destroy();
      return;
    }
    this.playerHit();
  }

  stompEnemy(e) {
    this.combo += 1;
    this.stomps += 1;
    this.bestCombo = Math.max(this.bestCombo, this.combo);
    const points = Math.min(1600, 100 * 2 ** (this.combo - 1));
    this.score += points;
    this.popText(e.x, e.y - e.displayHeight - 6, this.combo > 1 ? `${points} x${this.combo}` : String(points));
    playSfx('stomp');
    this.generator.killEnemy(e, 'stomp');
    this.rider.bounce();
    if (this.combo === 6 && this.lives < MAX_LIVES) {
      this.lives += 1;
      this.popText(this.rider.centerX, this.rider.visualTop - 20, '+1 VITA!', COLORS.gold);
      playSfx('oneup');
    }
  }

  killEnemyByBlast(e) {
    if (e.dead) return;
    this.score += 100;
    this.popText(e.x, e.y - e.displayHeight, '100');
    this.generator.killEnemy(e, 'blast');
  }

  // ------------------------------------------------------------------ vite e poteri

  // Primo colpo: nessuna vita persa, ma Ayo lampeggia e si vede a fatica per un po'.
  // Colpito di nuovo mentre lampeggia: torna visibile e perde una vita.
  // Restituisce true se il colpo è arrivato.
  playerHit() {
    const r = this.rider;
    if (this.state !== 'run' || r.invulnerable > 0 || this.powered || !r.solid) return false;
    if (r.mode === 'tiny') this.endPower('tiny');
    if (this.flight) this.flight.hits += 1;
    this.combo = 0;
    if (this.powers.ghost) {
      this.endPower('ghost');
      if (!this.loseLife()) return true;
      r.invulnerable = HIT_INVULNERABLE;
      r.knock();
      return true;
    }
    this.startPower('ghost');
    r.invulnerable = GHOST_GRACE;
    r.knock();
    playSfx('hit');
    this.cameras.main.shake(120, 0.006);
    this.popText(r.centerX, r.visualTop - 10, 'COLPITO!', '#ff8fa3');
    return true;
  }

  // Colpo pesante (muro non sfondato in tempo, missile del jetpack): niente lampeggio, si perde subito
  // una vita intera. Ayo gigante o invincibile non si fa niente.
  heavyHit() {
    const r = this.rider;
    if (this.state !== 'run' || this.powered || !r.solid) return false;
    if (r.mode === 'tiny') this.endPower('tiny');
    if (this.flight) this.flight.hits += 1;
    this.endPower('ghost');
    this.popText(r.centerX, r.visualTop - 10, '-1 VITA', '#ff8fa3');
    if (!this.loseLife()) return true;
    r.invulnerable = HIT_INVULNERABLE;
    r.knock();
    return true;
  }

  // Restituisce false se era l'ultima vita.
  loseLife() {
    this.lives = Math.max(0, this.lives - 1);
    this.combo = 0;
    playSfx('hurt');
    this.cameras.main.shake(200, 0.01);
    this.cameras.main.flash(140, 255, 70, 70);
    if (this.lives > 0) return true;
    this.gameOver();
    return false;
  }

  fellInGap() {
    this.endPower('ghost');
    if (!this.loseLife()) return;
    this.endPower('tiny');
    const r = this.rider;
    r.startRescue(r.centerX + 30);
    r.invulnerable = 1.1 + HIT_INVULNERABLE;
    this.burst('magic', r.centerX, r.body.bottom, 16);
  }

  applyPowerup(kind) {
    if (this.state !== 'run') return;
    const r = this.rider;
    this.score += 200;
    this.popText(r.centerX, r.visualTop - 10, POWER_NAMES[kind], COLORS.gold);
    this.burst('magic', r.centerX, r.body.center.y, 18);
    if (kind === 'heart') {
      if (this.lives < MAX_LIVES) this.lives += 1;
      else this.score += 800;
      this.endPower('ghost');
      playSfx('oneup');
      return;
    }
    playSfx('powerup');
    this.startPower(kind);
  }

  // ------------------------------------------------------------------ riquadro del potere

  // Sfera arcobaleno presa: parte la roulette nel riquadro. Con un potere già pronto valgono solo punti.
  receivePower() {
    if (this.state !== 'run') return;
    const r = this.rider;
    if (this.stored) {
      this.score += SLOT_FULL_BONUS;
      this.popText(r.centerX, r.visualTop - 10, `+${SLOT_FULL_BONUS}`, COLORS.gold);
      playSfx('coin');
      return;
    }
    this.stored = { kind: this.generator.randomPower(), spin: SLOT_SPIN, tick: 0, shown: 0 };
    this.slotUsable = false;
    playSfx('bump');
    this.refreshSlot();
  }

  // Il potere si può usare adesso? (non durante le schermate speciali; in volo solo alcuni)
  canUsePower(kind) {
    if (this.state !== 'run' || this.paused || this.frozen) return false;
    if (this.lanes || this.lanesStarting || this.smash || this.loop) return false;
    if (this.flight && NOT_IN_FLIGHT.includes(kind)) return false;
    return true;
  }

  useStoredPower() {
    const S = this.stored;
    if (!S || S.spin > 0 || this.paused) return;
    if (!this.canUsePower(S.kind)) {
      playSfx('bump');
      return;
    }
    this.stored = null;
    this.slotUsable = false;
    this.applyPowerup(S.kind);
    // il cuore è immediato: per gli altri il riquadro mostra quanti secondi restano
    this.slotActive = this.powers[S.kind] ? S.kind : null;
    this.refreshSlot();
  }

  // Secondi che restano al potere attivato dal riquadro (null se è finito).
  slotSecondsLeft() {
    const p = this.slotActive && this.powers[this.slotActive];
    return p ? Math.max(1, Math.ceil(p.left)) : null;
  }

  updateSlot(dt) {
    const S = this.stored;
    if (S && S.spin > 0) {
      S.spin -= dt;
      S.tick -= dt;
      if (S.spin <= 0) {
        S.spin = 0;
        playSfx('start');
        this.refreshSlot();
      } else if (S.tick <= 0) {
        S.tick = SLOT_TICK;
        S.shown = (S.shown + 1) % ROULETTE.length;
        this.slotIcon?.setFrame(POWERUPS.indexOf(ROULETTE[S.shown]));
      }
    }
    const usable = Boolean(S && S.spin <= 0 && this.canUsePower(S.kind));
    if (usable !== this.slotUsable) {
      this.slotUsable = usable;
      this.refreshSlot();
    }
    // conto alla rovescia del potere attivato
    const seconds = this.slotSecondsLeft();
    if (seconds === null && this.slotActive) {
      this.slotActive = null;
      this.refreshSlot();
    } else if (seconds !== null && this.slotTime && this.slotTime.text !== String(seconds)) {
      this.slotTime.setText(String(seconds));
    }
  }

  // Aspetto del riquadro: vuoto, potere attivato coi secondi che restano, roulette,
  // (con i secondi del potere in corso nell'angolo),
  // potere pronto (bordo dorato) o pronto ma non usabile ora.
  refreshSlot() {
    const button = this.slotButton;
    const icon = this.slotIcon;
    if (!button || !icon) return;
    const S = this.stored;
    const ready = Boolean(S && S.spin <= 0);
    this.tweens.killTweensOf(icon);
    icon.setScale(2);
    button.setEnabled(Boolean(S) && (!ready || this.slotUsable));
    button.setHighlighted(ready && this.slotUsable);
    // I secondi restano visibili anche se nel frattempo arriva un altro potere:
    // grandi al centro col riquadro libero, piccoli nell'angolo se c'è un potere nuovo.
    const seconds = this.slotSecondsLeft();
    this.slotTime?.setVisible(seconds !== null).setText(String(seconds ?? ''))
      .setFontSize(S ? TEXT_SIZE.small : TEXT_SIZE.normal)
      .setPosition(S ? 17 : 1, S ? 17 : 1);
    if (seconds !== null && !S) {
      // il riquadro non si tocca, ma i secondi devono leggersi bene: si sbiadisce solo l'icona
      button.content.setAlpha(1);
      icon.setFrame(POWERUPS.indexOf(this.slotActive)).setAlpha(0.35);
      return;
    }
    if (!S) {
      icon.setFrame(POWERUPS.indexOf('mystery')).setAlpha(0.3);
      return;
    }
    icon.setAlpha(1);
    if (!ready) return;
    icon.setFrame(POWERUPS.indexOf(S.kind));
    if (this.slotUsable) this.tweens.add({ targets: icon, scale: 2.4, duration: 260, yoyo: true, repeat: -1 });
  }

  // Scritta di monete presa tutta.
  completeWord(text, x, y) {
    this.wordsDone += 1;
    this.score += WORD_BONUS;
    this.popText(x, y - 24, `${text}! +${WORD_BONUS}`, COLORS.gold);
    this.burst('magic', x, y, 14);
    playSfx('zone');
  }

  startPower(kind) {
    const r = this.rider;
    if (kind === 'giant' || kind === 'tiny') {
      delete this.powers[kind === 'giant' ? 'tiny' : 'giant'];
      r.setMode(kind);
    }
    if (kind === 'giant') {
      // il gigante non teme niente: anche il lampeggio finisce
      this.endPower('ghost');
      this.cameras.main.shake(180, 0.006);
    }
    if (kind === 'star') r.setStar(true);
    if (kind === 'flip' && !this.flipped) this.setFlipped(true);
    if (kind === 'ghost') r.ghost = true;
    this.powers[kind] = { left: POWER_TIME[kind], total: POWER_TIME[kind] };
    this.layoutPowerHud();
  }

  endPower(kind, { instant = false } = {}) {
    if (!this.powers[kind]) return;
    delete this.powers[kind];
    const r = this.rider;
    if (kind === 'giant' || kind === 'tiny') {
      r.setMode('normal');
      playSfx('shrink');
    }
    if (kind === 'star') r.setStar(false);
    if (kind === 'flip') this.setFlipped(false, instant);
    if (kind === 'ghost') r.ghost = false;
    this.layoutPowerHud();
  }

  clearPowers({ keep = [], instant = false } = {}) {
    for (const kind of Object.keys(this.powers)) if (!keep.includes(kind)) this.endPower(kind, { instant });
  }

  updatePowers(dt) {
    for (const [kind, p] of Object.entries(this.powers)) {
      p.left -= dt;
      // il gigante non finisce sopra un buco
      const overGap = !this.generator.groundAt(this.rider.centerX);
      if (kind === 'giant' && p.left <= 0 && overGap) p.left = 0.01;
      if (p.left <= 0) this.endPower(kind);
      else if (this.powerBars[kind]) this.powerBars[kind].scaleX = p.left / p.total;
    }
  }

  onLand() {
    this.combo = 0;
    const b = this.rider.body;
    if (this.rider.mode === 'giant') {
      this.cameras.main.shake(90, 0.004);
      this.burst('dust', b.center.x, b.bottom - 2, 14);
      return;
    }
    this.burst('dust', b.center.x, b.bottom - 2, 5);
  }

  onJump(index) {
    if (index !== 2) return;
    const r = this.rider;
    this.score += 50;
    this.popText(r.centerX, r.visualTop - 10, 'TRIPLO!', COLORS.gold);
    this.burst('spark', r.centerX, r.body.center.y, 12);
  }

  collectCoin(x, y, fx = true) {
    this.coins += 1;
    this.score += 10;
    playSfx('coin');
    if (fx) this.burst('coin', x, y, 4);
  }

  // ------------------------------------------------------------------ mondo sottosopra

  // Capovolge la telecamera: Ayo sta in alto a testa in giù e va da destra a sinistra.
  // L'HUD resta dritto (vedi syncHudRoot).
  setFlipped(on, instant = false) {
    const cam = this.cameras.main;
    this.flipped = on;
    this.orientLabels();
    if (instant) {
      this.flipAnim = null;
      cam.setRotation(on ? Math.PI : 0).setZoom(1);
      this.unfreeze('flip');
      this.syncHudRoot();
      return;
    }
    this.flipAnim = { t: 0, from: cam.rotation, to: on ? Math.PI : 0 };
    this.freeze('flip');
    playSfx('flip');
  }

  // Le scritte già messe nel percorso si girano per leggersi dritte.
  orientLabels() {
    const rotation = this.flipped ? Math.PI : 0;
    const objects = [...this.generator.decor, ...this.generator.loops.flatMap((l) => l.objects), ...this.popLabels];
    for (const o of objects) if (o.isLabel) o.setRotation(rotation);
  }

  updateFlipAnim(dt) {
    const A = this.flipAnim;
    A.t += dt;
    const u = Math.min(1, A.t / FLIP_TIME);
    const e = u < 0.5 ? 2 * u * u : 1 - (-2 * u + 2) ** 2 / 2;
    const rotation = A.from + (A.to - A.from) * e;
    // durante la rotazione si ingrandisce quanto basta per non scoprire gli angoli
    const { W, H } = this.layout;
    const c = Math.abs(Math.cos(rotation));
    const s = Math.abs(Math.sin(rotation));
    const zoom = Math.max(1, (W * c + H * s) / W, (W * s + H * c) / H);
    this.cameras.main.setRotation(rotation).setZoom(zoom);
    if (u < 1) return;
    this.cameras.main.setRotation(A.to).setZoom(1);
    this.flipAnim = null;
    this.unfreeze('flip');
  }

  // ------------------------------------------------------------------ giro della morte

  checkLoops() {
    const r = this.rider;
    let near = false;
    const canLoop = r.solid && r.mode !== 'giant' && !this.flight;
    for (const loop of this.generator.loops) {
      if (loop.used) continue;
      const ahead = loop.x0 - r.centerX;
      if (ahead < -40) {
        loop.used = true;
        continue;
      }
      if (ahead <= LOOP_APPROACH) near = true;
      if (ahead <= 0 && canLoop && r.grounded) {
        r.noJump = false;
        this.startLoop(loop);
        return;
      }
    }
    // davanti al giro il tocco non fa saltare: serve per tenere premuto
    r.noJump = near && canLoop;
  }

  startLoop(loop) {
    const r = this.rider;
    loop.used = true;
    this.loop = { loop, path: loop.def.path, s: 0, v0: 560 + this.speed * 0.6 };
    r.loop = true;
    r.solid = false;
    r.flip = null;
    r.body.enable = false;
    r.trail.emitting = false;
    r.shadow.setVisible(false);
    playSfx('loop');
  }

  updateLoop(dt) {
    const r = this.rider;
    const L = this.loop;
    const path = L.path;
    const x0 = L.loop.x0;
    r.tick(dt);
    const u = L.s / path.length;
    if (!r.holding && u > LOOP_GRACE && u < LOOP_SAFE_END) {
      this.fallFromLoop();
      return;
    }
    // più lento in cima
    const climb = Phaser.Math.Clamp(-path.at(L.s).y / path.height, 0, 1);
    L.s = Math.min(path.length, L.s + L.v0 * (1 - 0.32 * climb) * dt);
    const q = path.at(L.s);
    const off = (BODY_H / 2) * r.scale;
    r.view.setPosition(x0 + q.x + q.nx * off, GROUND + q.y + q.ny * off);
    r.view.setRotation(Math.atan2(q.nx, -q.ny));
    r.view.setAlpha(r.currentAlpha());
    if (Math.random() < 0.5) this.burst('spark', x0 + q.x, GROUND + q.y, 1);
    this.generator.collectCoinsNear(r.view.x, r.view.y, 36 * r.scale + 8);
    if (L.s < path.length) return;

    this.loop = null;
    r.loop = false;
    r.solid = true;
    r.body.enable = true;
    r.view.setRotation(0);
    r.body.setVelocity(this.speed, 0);
    r.place(x0 + path.shift + 2, GROUND);
    this.lastX = r.centerX;
    this.camCatch = true;
    L.loop.done = true;
    let bonus = L.loop.def.bonus;
    let text = `GIRO DELLA MORTE! +${bonus}`;
    if (L.loop.chained && L.loop.prev?.done) {
      bonus += 1000;
      text = `DOPPIO GIRO! +${bonus}`;
    }
    this.score += bonus;
    this.popText(r.centerX, r.visualTop - 10, text, COLORS.gold);
  }

  // Ayo ha lasciato il dito a metà giro: si stacca e cade giù.
  fallFromLoop() {
    const r = this.rider;
    const L = this.loop;
    const q = L.path.at(L.s);
    this.loop = null;
    r.loop = false;
    r.solid = true;
    r.body.enable = true;
    r.body.setVelocity(this.speed, 0);
    r.place(r.view.x, r.view.y + (BODY_H / 2) * r.scale);
    // la tangente del percorso: verso l'alto sul lato destro, verso il basso su quello sinistro
    r.body.setVelocityY(Phaser.Math.Clamp(q.nx * L.v0 * 0.45, -260, 260));
    r.jumps = 3;
    r.cutAllowed = false;
    r.invulnerable = Math.max(r.invulnerable, 0.4);
    this.lastX = r.centerX;
    this.camCatch = true;
    this.popText(r.view.x, r.view.y - 70, 'TIENI PREMUTO!', '#ff8fa3');
    playSfx('fall');
  }

  // Strada percorsa mentre il mondo è capovolto: fino ad allora non arrivano altri tratti speciali.
  flipDistance() {
    return Math.round((POWER_TIME.flip + FLIP_TIME * 2 + 1) * (this.speed + 40));
  }

  // ------------------------------------------------------------------ tratto in volo

  // Altezza massima del volo: appena sotto l'HUD.
  flightCeiling() {
    const L = this.layout;
    return Math.round(GROUND - (L.groundY - L.hudBottom - 26));
  }

  // style: 'rocket' (colonne) o 'jetpack' (barre elettriche e missili fino a endX).
  startFlight(ceil, style = 'rocket', endX = Infinity) {
    if (this.state !== 'run' || this.flight) return;
    const r = this.rider;
    for (const kind of NOT_IN_FLIGHT) this.endPower(kind);
    if (r.rescue) r.endRescue();
    this.flight = { hits: 0, style, endX, missileIn: MISSILE_FIRST };
    r.setFlight(true, ceil, style);
    r.body.setVelocityY(-380);
    r.jumps = 0;
    playSfx('powerup');
    this.burst('fire', r.centerX - 16, r.body.bottom, 18);
    this.showHint(style === 'jetpack' ? ['JETPACK!', 'TIENI PREMUTO PER VOLARE'] : ['TIENI PREMUTO', 'PER SALIRE!']);
  }

  // Jetpack: ogni tanto arriva un missile da destra (prima il cartello, poi il missile).
  updateJetpack(dt) {
    const f = this.flight;
    if (this.rider.centerX > f.endX - this.speed * 2.5) return;
    f.missileIn -= dt;
    if (f.missileIn > 0) return;
    this.warnMissile(0);
    if (this.difficulty > 0.35 && Math.random() < 0.35) this.warnMissile(0.6);
    f.missileIn = 2.6 + Math.random() * 1.2 - this.difficulty * 0.8;
  }

  warnMissile(delay) {
    const sprite = this.add.image(0, 0, 'saw:warn', 0).setDepth(DEPTH.text).setVisible(false);
    this.missileWarnings.push({ sprite, t: -delay, y: this.rider.body.center.y, beeped: false });
  }

  updateMissileWarnings(dt) {
    if (!this.missileWarnings.length) return;
    const r = this.rider;
    const view = this.viewRect;
    const top = this.flightCeiling() + 16;
    this.missileWarnings = this.missileWarnings.filter((w) => {
      w.t += dt;
      if (w.t < 0) return true;
      if (!w.beeped) {
        w.beeped = true;
        playSfx('shoot');
      }
      if (w.t < MISSILE_TRACK) w.y += (r.body.center.y - w.y) * Math.min(1, dt * 5);
      w.y = Phaser.Math.Clamp(w.y, top, GROUND - 16);
      const locked = w.t >= MISSILE_TRACK;
      w.sprite.setVisible(true).setPosition(Math.round(view.right - 22), Math.round(w.y));
      w.sprite.setFrame(Math.floor(w.t * (locked ? 16 : 6)) % 2);
      if (w.t < MISSILE_TRACK + MISSILE_LOCK) return true;
      w.sprite.destroy();
      this.launchMissile(w.y);
      return false;
    });
  }

  launchMissile(y) {
    const m = this.enemies.create(this.viewRect.right + 40, y, 'saw:rocket', 0).setDepth(DEPTH.bullets);
    m.kind = 'bullet';
    m.rocket = true;
    m.stompable = false;
    m.t = 0;
    m.vx = -(MISSILE_SPEED + this.difficulty * 140);
    m.vy = 0;
    m.life = 6;
    m.body.setSize(30, 10, true);
    playSfx('explosion');
  }

  clearMissileWarnings() {
    this.missileWarnings?.forEach((w) => w.sprite.destroy());
    this.missileWarnings = [];
  }

  passPillar() {
    if (!this.flight || this.state !== 'run') return;
    const r = this.rider;
    this.score += 50;
    this.popText(r.centerX, r.visualTop - 6, '50');
  }

  endFlight() {
    if (!this.flight) return;
    const f = this.flight;
    this.flight = null;
    this.clearMissileWarnings();
    const r = this.rider;
    r.setFlight(false);
    if (this.state !== 'run') return;
    const perfect = f.hits === 0;
    const jetpack = f.style === 'jetpack';
    const name = jetpack ? 'JETPACK' : 'VOLO';
    const bonus = jetpack ? (perfect ? 1500 : 400) : (perfect ? 1000 : 300);
    this.score += bonus;
    this.popText(r.centerX, r.visualTop - 10, `${name} ${perfect ? 'PERFETTO' : 'FINITO'}! +${bonus}`, COLORS.gold);
    playSfx('zone');
  }

  // ------------------------------------------------------------------ discesa a corsie

  startLanes() {
    if (this.state !== 'run' || this.lanes || this.lanesStarting) return;
    const r = this.rider;
    for (const kind of ['giant', 'tiny', 'flip']) this.endPower(kind, { instant: true });
    r.release();
    this.freeze('lanes');
    this.lanesStarting = true;
    const cam = this.cameras.main;
    cam.once('camerafadeoutcomplete', () => {
      this.lanesStarting = false;
      if (this.state !== 'run') return;
      this.lanes = new LaneRun(this, { zone: this.zone, difficulty: this.difficulty, onFinish: (result) => this.endLanes(result) });
      cam.fadeIn(260, 255, 255, 255);
      this.showHint(['SWIPA A DESTRA', 'E A SINISTRA!']);
      playSfx('zone');
    });
    cam.fadeOut(220, 255, 255, 255);
  }

  endLanes(result) {
    const cam = this.cameras.main;
    cam.once('camerafadeoutcomplete', () => {
      this.closeLanes();
      cam.fadeIn(260, 255, 255, 255);
      if (this.state !== 'run') return;
      const perfect = result.hits === 0;
      const bonus = perfect ? 1500 : 500;
      this.score += bonus;
      const r = this.rider;
      this.popText(r.centerX, r.visualTop - 10, perfect ? `DISCESA PERFETTA! +${bonus}` : `DISCESA FINITA! +${bonus}`, COLORS.gold);
      playSfx('zone');
    });
    cam.fadeOut(220, 255, 255, 255);
  }

  closeLanes() {
    this.lanes?.destroy();
    this.lanes = null;
    this.unfreeze('lanes');
  }

  // ------------------------------------------------------------------ muro da sfondare

  startSmash(wall) {
    if (this.state !== 'run' || this.smash || !wall.active) return;
    // il gigante (o la stella) lo abbatte senza fermarsi
    if (this.powered) {
      this.breakWall(wall, true, 1);
      return;
    }
    const r = this.rider;
    r.release();
    r.flip = null;
    r.body.setVelocity(0, 0);
    if (this.generator.groundAt(r.centerX)) r.place(r.centerX, GROUND);
    r.view.setPosition(r.body.center.x, r.body.center.y).setRotation(0);
    this.freeze('smash');
    this.smash = { wall, taps: 0, need: 12 + Math.round(this.difficulty * 8), left: SMASH_TIME };
    this.buildSmashUi();
    playSfx('start');
  }

  buildSmashUi() {
    this.smashUi?.objects.forEach((o) => o.destroy());
    this.clearBanner();
    const L = this.layout;
    const cx = Math.round(L.W / 2);
    const y = L.hudBottom + 60;
    const title = this.shadowText(cx, y, 'TOCCA VELOCE!', TEXT_SIZE.big, COLORS.gold);
    const w = evenDown(Math.min(260, L.W - 64));
    const x0 = Math.round(cx - w / 2);
    const back = this.add.rectangle(x0 - 3, y + 32, w + 6, 22, hex(COLORS.ink), 0.85).setOrigin(0);
    const fill = this.add.rectangle(x0, y + 35, w, 16, hex(COLORS.gold)).setOrigin(0);
    const timer = this.add.rectangle(x0, y + 58, w, 4, hex('#ff5a6a')).setOrigin(0);
    fill.scaleX = 0;
    const objects = [...title, back, fill, timer];
    objects.forEach((o) => this.ui(o));
    this.tweens.add({ targets: title, scale: 1.12, duration: 160, yoyo: true, repeat: -1 });
    this.smashUi = { objects, fill, timer };
    this.updateSmashUi();
  }

  updateSmashUi() {
    const S = this.smash;
    if (!S || !this.smashUi) return;
    this.smashUi.fill.scaleX = Math.min(1, S.taps / S.need);
    this.smashUi.timer.scaleX = Math.max(0, S.left / SMASH_TIME);
  }

  smashTap() {
    const S = this.smash;
    if (!S) return;
    S.taps += 1;
    const k = S.taps / S.need;
    S.wall.setFrame(k >= 0.66 ? 2 : k >= 0.33 ? 1 : 0);
    const x = S.wall.x;
    this.tweens.add({ targets: S.wall, x: x + 3, duration: 40, yoyo: true, onComplete: () => S.wall.active && S.wall.setX(x) });
    this.burst('brick', x - 30, S.wall.y - 30 - Math.random() * 70, 3);
    playSfx('crack');
    // Ayo dà una spallata
    const view = this.rider.view;
    this.tweens.add({ targets: view, x: this.rider.body.center.x + 12, duration: 50, yoyo: true });
    this.updateSmashUi();
    if (S.taps >= S.need) this.finishSmash(true);
  }

  updateSmash(dt) {
    const S = this.smash;
    S.left -= dt;
    this.updateSmashUi();
    if (S.left <= 0) this.finishSmash(false);
  }

  finishSmash(ok) {
    const S = this.smash;
    this.smash = null;
    this.smashUi?.objects.forEach((o) => o.destroy());
    this.smashUi = null;
    this.unfreeze('smash');
    this.breakWall(S.wall, ok, Math.max(0, S.left));
    if (!ok) {
      this.popText(this.rider.centerX, this.rider.visualTop - 30, 'TROPPO LENTO!', '#ff8fa3');
      this.heavyHit();
    }
  }

  breakWall(wall, ok, timeLeft) {
    const x = wall.x;
    const y = wall.y - wall.displayHeight / 2;
    wall.destroy();
    this.generator.explode(x, y, { radius: 50, big: true });
    this.burst('brick', x, y, 24);
    if (!ok) return;
    const n = 6 + Math.round(timeLeft * 3);
    for (let i = 0; i < n; i++) this.generator.popCoin(x - 24 + Math.random() * 48, y - 50 + Math.random() * 90);
    const bonus = 500 + Math.round(timeLeft * 10) * 10;
    this.score += bonus;
    this.popText(this.rider.centerX, this.rider.visualTop - 10, `MURO SFONDATO! +${bonus}`, COLORS.gold);
  }

  // ------------------------------------------------------------------ passaggio di zona

  reachEnd() {
    const next = this.nextZone();
    const r = this.rider;
    this.state = 'transition';
    this.zonesCleared += 1;
    this.score += 1000;
    this.popText(r.centerX, r.visualTop - 10, 'ZONA SUPERATA! +1000', COLORS.gold);
    if (this.flight) this.endFlight();
    // i poteri continuano nello scenario dopo (il tempo si ferma durante il passaggio);
    // solo il "sottosopra" finisce, perché il nuovo scenario parte dritto
    this.endPower('flip', { instant: true });
    r.release();
    r.invulnerable = 0;

    if (next.passage === 'launch' || next.passage === 'land') {
      spacePassage(this, next);
    } else if (next.passage) {
      this.undergroundPassage(next);
    } else if (next.portal) {
      const px = this.generator.endX;
      r.body.enable = false;
      r.solid = false;
      r.trail.emitting = false;
      r.shadow.setVisible(false);
      playSfx('portal');
      this.burst('magic', px, GROUND - 46, 30);
      this.tweens.add({
        targets: r.view,
        x: px,
        y: GROUND - 46,
        scale: 0,
        rotation: Math.PI * 4,
        duration: 650,
        ease: 'Quad.easeIn',
        onComplete: () => this.switchZone(next, 0xffffff),
      });
    } else {
      this.switchZone(next, hex(COLORS.ink));
    }
  }

  switchZone(next, color) {
    const cam = this.cameras.main;
    const { r, g, b } = Phaser.Display.Color.IntegerToRGB(color);
    cam.once('camerafadeoutcomplete', () => {
      this.enterZone(next);
      cam.fadeIn(380, r, g, b);
    });
    cam.fadeOut(next.portal ? 220 : 380, r, g, b);
  }

  enterZone(next) {
    this.route.shift();
    this.lapStart = next.newLap;
    if (next.newLap) {
      this.lap += 1;
      this.routeNewLap = false;
    }
    this.loadZone(next.index);
    this.state = 'run';
    this.showZoneBanner();
    playSfx('zone');
  }

  // Durante i passaggi speciali (sotto terra, Spazio) Ayo è mosso dalle animazioni: niente fisica.
  holdRider() {
    const r = this.rider;
    r.body.enable = false;
    r.solid = false;
    r.flip = null;
    r.trail.emitting = false;
    r.shadow.setVisible(false);
    r.view.setRotation(0).setAlpha(1);
  }

  // Fine del passaggio: Ayo tocca terra in x e riprende a correre.
  resumeRider(x) {
    const r = this.rider;
    r.view.setDepth(DEPTH.rider);
    r.place(x, GROUND);
    r.body.setVelocity(0, 0);
    r.body.enable = true;
    r.solid = true;
    this.lastX = r.centerX;
    if (this.state === 'transition') this.state = 'run';
    this.burst('dust', x, GROUND - 2, 10);
  }

  // ------------------------------------------------------------------ sotto terra

  // Al posto del portale. Giù: Ayo salta nel buco e sparisce nel terreno. Su: sale lungo la scala
  // ed esce dall'alto dello schermo. Poi la terra in sezione scorre (tunnelRide).
  undergroundPassage(next) {
    const r = this.rider;
    const px = this.generator.endX;
    const view = this.viewRect;
    this.holdRider();
    if (next.passage === 'down') {
      r.view.setDepth(DEPTH.ground + 1); // davanti al buco
      playSfx('fall');
      this.tweens.chain({
        targets: r.view,
        tweens: [
          { x: px, y: r.view.y - 46, duration: 220, ease: 'Quad.easeOut' },
          {
            y: view.bottom + BODY_H * r.scale,
            duration: 520,
            ease: 'Quad.easeIn',
            onStart: () => this.burst('earth', px, GROUND, 18),
          },
        ],
        onComplete: () => this.tunnelRide(next),
      });
    } else {
      playSfx('spring');
      this.tweens.add({
        targets: r.view,
        x: px,
        y: view.top - BODY_H * r.scale,
        duration: 620,
        ease: 'Quad.easeIn',
        onComplete: () => this.tunnelRide(next),
      });
    }
  }

  // La terra scorre davanti allo schermo con Ayo che ci cade dentro (o ci risale), poi lo scenario nuovo.
  tunnelRide(next) {
    const down = next.passage === 'down';
    const L = this.layout;
    const r = this.rider;
    const depth = DEPTH.hud - 5;
    const earth = this.add.tileSprite(0, 0, L.W, L.H, 'saw:earth').setOrigin(0).setScrollFactor(0)
      .setTileScale(2).setDepth(depth).setAlpha(0);
    const box = this.add.container(Math.round(L.W / 2), down ? -20 : L.H + BODY_H * 2).setDepth(depth + 1);
    const board = this.add.image(0, 0, r.board.texture.key).setOrigin(0.5, 1);
    const ayo = new AyoSprite(this, 0, r.ayo.y, getEquipped(), { scale: 1, pet: false });
    box.add([board, ayo]).setScale(2);
    fixToScreen(box);
    const dir = down ? 1 : -1;
    const middle = Math.round(L.H * 0.56);
    const offscreen = down ? L.H + BODY_H * 2 + 20 : -20;
    const RIDE = 1500;

    playSfx('whoosh');
    this.tweens.add({ targets: earth, alpha: 1, duration: 160 });
    this.tweens.addCounter({
      from: 0,
      to: 1500,
      duration: RIDE,
      ease: 'Sine.easeIn',
      onUpdate: (tw) => { earth.tilePositionY = Math.round(dir * tw.getValue()); },
    });
    this.tweens.add({ targets: box, angle: { from: -8, to: 8 }, duration: 180, yoyo: true, repeat: -1 });
    this.tweens.chain({
      targets: box,
      tweens: [
        { y: middle, duration: 420, ease: 'Quad.easeOut' },
        { y: middle + 8 * dir, duration: 600, ease: 'Sine.easeInOut' },
        { y: offscreen, duration: 360, ease: 'Quad.easeIn' },
      ],
    });
    this.time.delayedCall(RIDE, () => {
      this.tweens.killTweensOf(box);
      box.destroy();
      this.enterZone(next);
      this.rider.view.setDepth(DEPTH.rider);
      if (down) this.dropFromCeiling();
      else this.popOutOfManhole();
      this.tweens.add({ targets: earth, alpha: 0, duration: 260, onComplete: () => earth.destroy() });
    });
  }

  // Sotto terra si arriva dall'alto: Ayo cade dal soffitto tra i calcinacci e atterra.
  dropFromCeiling() {
    const r = this.rider;
    const top = this.viewRect.top + this.layout.hudBottom;
    r.place(r.centerX, top + BODY_H * r.scale);
    r.body.setVelocityY(0);
    r.syncView(0, (x) => this.generator.groundAt(x));
    this.burst('earth', r.centerX, top + 10, 20);
  }

  // In superficie si esce da un tombino: il coperchio salta via e Ayo spunta fuori dal buco.
  popOutOfManhole() {
    const r = this.rider;
    const x = r.centerX;
    const { cover } = this.generator.passageHole(x);
    this.state = 'transition';
    r.body.enable = false;
    r.solid = false;
    r.view.setDepth(DEPTH.ground + 1).setPosition(x, this.viewRect.bottom + BODY_H * r.scale);
    cover.setPosition(x, GROUND + 1);
    playSfx('spring');
    this.burst('earth', x, GROUND, 16);
    this.tweens.chain({
      targets: cover,
      tweens: [
        { y: GROUND - 150, angle: 360, duration: 380, ease: 'Quad.easeOut' },
        { x: x + 64, y: GROUND + 1, angle: 720, duration: 420, ease: 'Quad.easeIn', onComplete: () => playSfx('bump') },
      ],
    });
    this.tweens.chain({
      targets: r.view,
      tweens: [
        { y: GROUND - BODY_H / 2 - 140, duration: 420, ease: 'Quad.easeOut' },
        { y: GROUND - (BODY_H / 2) * r.scale, duration: 340, ease: 'Quad.easeIn' },
      ],
      onComplete: () => this.resumeRider(x),
    });
  }

  // ------------------------------------------------------------------ inizio e fine partita

  startRun() {
    this.state = 'run';
    this.clearOverlay();
    this.pauseButton.setVisible(true);
    playSfx('start');
    this.showZoneBanner();
  }

  gameOver() {
    this.state = 'dying';
    if (this.smash) {
      this.smash = null;
      this.smashUi?.objects.forEach((o) => o.destroy());
      this.smashUi = null;
      this.unfreeze('smash');
    }
    this.closeLanes();
    if (this.flight) this.endFlight();
    this.clearPowers({ instant: true });
    this.loop = null;
    this.pauseButton.setVisible(false);
    this.rider.playDeath(this.viewRect.bottom);
    this.time.delayedCall(650, () => {
      playSfx('gameover');
      const L = this.layout;
      const [shadow, text] = this.shadowText(L.W / 2, Math.round(L.H * 0.38), 'GAME OVER', TEXT_SIZE.big, '#ff5a6a');
      const objects = [shadow, text];
      objects.forEach((o) => this.addOverlayObject(o));
      this.tweens.add({ targets: objects, scale: { from: 2, to: 1 }, alpha: { from: 0, to: 1 }, duration: 300, ease: 'Back.easeOut' });
    });
    this.time.delayedCall(2700, () => this.finish());
  }

  quitRun() {
    this.paused = false;
    this.freezers.clear();
    this.physics.world.resume();
    this.tweens.resumeAll();
    this.time.paused = false;
    this.state = 'over';
    this.finish();
  }

  finish() {
    if (this.finished) return;
    this.finished = true;
    this.state = 'over';
    goTo(this, 'Results', {
      minigameId: this.minigameId,
      score: Math.floor(this.score),
      stats: {
        coins: this.coins,
        distance: Math.floor(this.distance),
        zonesCleared: this.zonesCleared,
        lap: this.lap,
        location: this.zone.location,
        area: this.zone.area,
        vehicle: this.zone.vehicle,
        stomps: this.stomps,
        bestCombo: this.bestCombo,
        words: this.wordsDone,
      },
    });
  }

  // ------------------------------------------------------------------ ciclo principale

  update(time, deltaMs) {
    if (this.paused) return;
    const dt = Math.min(deltaMs, 50) / 1000;
    const r = this.rider;
    const running = this.state === 'run';

    if (this.flipAnim) this.updateFlipAnim(dt);
    this.syncHudRoot();
    this.updateSlot(dt);

    if (this.lanes) {
      r.tick(dt);
      if (running) this.updatePowers(dt);
      this.lanes.update(dt);
      this.updateHud();
      return;
    }
    if (this.smash) {
      this.updateSmash(dt);
      this.updateHud();
      return;
    }
    if (this.frozen) {
      this.updateHud();
      return;
    }

    if (running || this.state === 'transition') {
      const ramp = Math.min(1, this.distance / RAMP);
      this.speed = BASE_SPEED + (MAX_SPEED - BASE_SPEED) * ramp + (this.lap - 1) * LAP_SPEED;
      this.difficulty = Math.min(1, ramp + (this.lap - 1) * 0.3);
    }

    if (this.loop) {
      this.updateLoop(dt);
    } else if (r.body.enable) {
      r.body.setVelocityX(this.state === 'ready' ? 0 : this.speed);
      r.update(dt, { groundAt: (x) => this.generator.groundAt(x), active: running });
    }

    if (running) {
      const dx = r.centerX - this.lastX;
      if (dx > 0 && !this.loop) {
        this.distance += dx;
        this.score += dx / 10;
      }
      this.lastX = r.centerX;
      this.updatePowers(dt);
      if (this.flight?.style === 'jetpack') this.updateJetpack(dt);
      this.updateMissileWarnings(dt);
      this.generator.collectCoins(dt, this.magnet());
      if (!this.loop) this.checkLoops();
      if (r.centerX >= this.generator.endX && !this.loop) this.reachEnd();
      else if (r.solid && r.body.top > GROUND + 24) this.fellInGap();
    }

    this.generator.update(dt, this.viewRect);
    this.updateCamera(dt);
    this.updateBackground(dt);
    this.updateHud();
  }

  updateCamera(dt) {
    const cam = this.cameras.main;
    const r = this.rider;
    const L = this.layout;
    let targetX = null;
    if (this.loop) {
      // durante il giro la telecamera inquadra tutto il giro
      const { path, loop } = this.loop;
      targetX = loop.x0 + (path.minX + path.maxX) / 2 - L.W / 2;
    } else if (r.body.enable && ['ready', 'run', 'transition'].includes(this.state)) {
      targetX = r.centerX - L.playerX;
    }
    if (targetX !== null) {
      if (this.loop || this.camCatch) {
        const diff = targetX - cam.scrollX;
        const step = (this.speed + 450) * dt;
        cam.scrollX += Phaser.Math.Clamp(diff, -step, step);
        if (!this.loop && Math.abs(diff) <= step) this.camCatch = false;
      } else {
        cam.scrollX = targetX;
      }
    }
    if (this.state === 'dying') return;
    const base = this.baseScrollY();
    let target = base;
    if (!this.flight) {
      const top = this.loop ? r.view.y - 70 : r.visualTop;
      target = Math.min(base, top - (L.hudBottom + 28));
    }
    cam.scrollY += (target - cam.scrollY) * Math.min(1, dt * 7);
    if (Math.abs(cam.scrollY - base) < 0.5) cam.scrollY = base;
  }

  // ------------------------------------------------------------------ HUD

  // L'HUD sta in un contenitore al centro dello schermo che ruota al contrario della telecamera:
  // così resta dritto anche quando il mondo è sottosopra.
  createHud() {
    this.hudRoot?.destroy();
    this.powerHud = [];
    this.overlayObjects = [];
    this.banner = null;
    this.hint = null;
    const L = this.layout;
    const cx = Math.round(L.W / 2);
    const cy = Math.round(L.H / 2);
    this.hudRoot = this.add.container(cx, cy).setDepth(DEPTH.hud);
    this.hudLayer = this.add.container(-cx, -cy);
    this.overlayLayer = this.add.container(-cx, -cy);
    this.hudRoot.add([this.hudLayer, this.overlayLayer]);
    fixToScreen(this.hudRoot);
    this.syncHudRoot();

    this.ui(this.add.rectangle(0, 0, L.W, L.hudBottom + 4, hex(COLORS.ink), 0.35).setOrigin(0));
    const row1 = L.hudTop + 22;
    this.hearts = [];
    for (let i = 0; i < MAX_LIVES; i++) {
      this.hearts.push(this.ui(this.add.image(L.left + i * 30, row1, 'saw:heart', 0).setOrigin(0, 0.5).setScale(2)));
    }
    this.pauseButton = this.ui(new PixelButton(this, L.right - 22, row1, {
      width: 44,
      height: 44,
      icon: 'saw:pause',
      onClick: () => this.pauseGame(),
    }));
    this.pauseButton.setVisible(this.state === 'run');

    // riquadro del potere: in alto al centro, a destra dei cuori
    const slotX = Math.max(Math.round(L.W / 2), L.left + MAX_LIVES * 30 + 34);
    const useStored = () => this.useStoredPower();
    this.slotButton = this.ui(new PixelButton(this, slotX, L.hudTop + 40, {
      width: 56,
      height: 56,
      face: COLORS.plum,
      faceLight: '#8a3f8a',
      onClick: useStored,
      onDisabledClick: useStored,
    }));
    this.slotIcon = new Phaser.GameObjects.Image(this, 0, 0, 'saw:powerups', POWERUPS.indexOf('mystery')).setScale(2);
    this.slotButton.content.add(this.slotIcon);
    fixToScreen(this.slotIcon);
    // secondi che restano al potere attivato, sopra la sua icona sbiadita
    this.slotTime = pixelText(this, 1, 1, '', { add: false })
      .setOrigin(0.5)
      .setShadow(2, 2, COLORS.ink, 0, false, true)
      .setVisible(false);
    this.slotButton.content.add(this.slotTime);
    fixToScreen(this.slotTime);
    this.refreshSlot();

    const row2 = L.hudTop + 62;
    this.ui(this.add.image(L.left, row2, 'saw:coin', 0).setOrigin(0, 0.5).setScale(2));
    this.coinText = this.ui(pixelText(this, L.left + 36, row2 + 1, '0', { color: COLORS.gold }).setOrigin(0, 0.5));
    this.scoreText = this.ui(pixelText(this, L.right, row2 + 1, '0').setOrigin(1, 0.5));
    // moltiplicatore della felicità, sotto il punteggio (solo se moltiplica davvero)
    this.multiplierText = this.ui(pixelText(this, L.right, row2 + 18, formatMultiplier(this.scoreMultiplier), {
      size: TEXT_SIZE.small,
      color: getHappinessLevel().color,
    }).setOrigin(1, 0.5).setShadow(1, 1, COLORS.ink, 0, false, true).setVisible(this.scoreMultiplier > 1));
    this.hudCache = {};
    this.layoutPowerHud();
    this.updateHud();
  }

  // Mette un oggetto nell'HUD (o nello strato delle schermate sopra al gioco).
  ui(object, layer = this.hudLayer) {
    fixToScreen(object);
    layer.add(object);
    return object;
  }

  syncHudRoot() {
    const cam = this.cameras.main;
    this.hudRoot?.setRotation(-cam.rotation).setScale(1 / cam.zoom);
  }

  updateHud() {
    const c = this.hudCache;
    if (c.lives !== this.lives) {
      c.lives = this.lives;
      const shown = Math.max(START_LIVES, this.lives);
      this.hearts.forEach((h, i) => h.setVisible(i < shown).setFrame(i < this.lives ? 0 : 1));
    }
    if (c.coins !== this.coins) {
      c.coins = this.coins;
      this.coinText.setText(String(this.coins));
    }
    const score = multiplyScore(Math.floor(this.score), this.scoreMultiplier);
    if (c.score !== score) {
      c.score = score;
      this.scoreText.setText(String(score));
    }
  }

  layoutPowerHud() {
    this.powerHud.forEach((o) => o.destroy());
    this.powerHud = [];
    this.powerBars = {};
    if (!this.hudLayer) return;
    const L = this.layout;
    const y = L.hudBottom + 18;
    let x = L.left;
    for (const [kind, p] of Object.entries(this.powers)) {
      const icon = this.add.image(x + 10, y, 'saw:powerups', POWERUPS.indexOf(kind));
      const back = this.add.rectangle(x + 24, y, 34, 8, hex(COLORS.ink), 0.8).setOrigin(0, 0.5);
      const bar = this.add.rectangle(x + 26, y, 30, 4, hex(kind === 'ghost' ? '#ff8fa3' : COLORS.gold)).setOrigin(0, 0.5);
      bar.scaleX = p.left / p.total;
      for (const o of [icon, back, bar]) this.powerHud.push(this.ui(o));
      this.powerBars[kind] = bar;
      x += 66;
    }
  }

  // Testo grande o normale, a seconda di quanto è lungo.
  fitSize(text, size = TEXT_SIZE.big) {
    const room = this.layout.W - 32;
    if (textWidth(text, size) <= room) return size;
    if (textWidth(text, TEXT_SIZE.normal) <= room) return TEXT_SIZE.normal;
    return TEXT_SIZE.small;
  }

  showZoneBanner() {
    this.banner?.forEach((o) => o.destroy());
    const L = this.layout;
    const cx = Math.round(L.W / 2);
    let y = L.hudBottom + 64;
    const objects = [];
    if (this.lapStart) {
      objects.push(...this.shadowText(cx, y - 34, `GIRO ${this.lap}`, TEXT_SIZE.normal, COLORS.white));
    }
    objects.push(...this.shadowText(cx, y, this.zone.location, this.fitSize(this.zone.location), COLORS.gold));
    // sottotitolo: lo scenario secondario (gli scenari principali senza secondari hanno solo il titolo)
    if (this.zone.area) {
      y += 30;
      objects.push(...this.shadowText(cx, y, this.zone.area, this.fitSize(this.zone.area, TEXT_SIZE.normal), COLORS.white));
    }
    objects.forEach((o) => this.ui(o));
    this.banner = objects;
    this.tweens.add({
      targets: objects,
      alpha: { from: 0, to: 1 },
      duration: 250,
      hold: 1500,
      yoyo: true,
      onComplete: () => objects.forEach((o) => o.destroy()),
    });
  }

  // Istruzioni che compaiono un attimo al centro (volo, discesa...).
  // Toglie subito il nome della zona e l'ultima istruzione (per far posto ad altre scritte).
  clearBanner() {
    for (const old of [this.hint, this.banner]) {
      if (!old) continue;
      this.tweens.killTweensOf(old);
      old.forEach((o) => o.destroy());
    }
    this.banner = null;
    this.hint = null;
  }

  showHint(lines) {
    this.clearBanner();
    const L = this.layout;
    const cx = Math.round(L.W / 2);
    let y = L.hudBottom + 90;
    const objects = [];
    for (const line of lines) {
      objects.push(...this.shadowText(cx, y, line, this.fitSize(line, TEXT_SIZE.normal), COLORS.white));
      y += 28;
    }
    objects.forEach((o) => this.ui(o));
    this.hint = objects;
    this.tweens.add({
      targets: objects,
      alpha: { from: 0, to: 1 },
      duration: 200,
      hold: 1900,
      yoyo: true,
      onComplete: () => objects.forEach((o) => o.destroy()),
    });
  }

  shadowText(x, y, text, size, color, raw = false) {
    const options = { size, align: 'center', raw };
    const shadow = pixelText(this, Math.round(x) + 2, Math.round(y) + 2, text, { ...options, color: COLORS.ink }).setOrigin(0.5);
    const main = pixelText(this, Math.round(x), Math.round(y), text, { ...options, color }).setOrigin(0.5);
    return [shadow, main];
  }

  // Scritta che sale e sparisce (punti, poteri...). Nel mondo sottosopra è girata per leggersi dritta.
  popText(x, y, text, color = COLORS.white) {
    const label = this.makeLabel(x, y, text, color).setDepth(DEPTH.text);
    const rise = this.flipped ? 36 : -36;
    this.popLabels.add(label);
    label.once('destroy', () => this.popLabels.delete(label));
    this.tweens.add({ targets: label, y: label.y + rise, duration: 900, ease: 'Quad.easeOut' });
    this.tweens.add({ targets: label, alpha: 0, delay: 500, duration: 400, onComplete: () => label.destroy() });
  }

  makeLabel(x, y, text, color = COLORS.white) {
    const label = pixelText(this, Math.round(x), Math.round(y), text, { size: TEXT_SIZE.small, color })
      .setOrigin(0.5)
      .setRotation(this.flipped ? Math.PI : 0)
      .setShadow(1, 1, COLORS.ink, 0, false, true);
    label.isLabel = true;
    return label;
  }

  // ------------------------------------------------------------------ schermate sopra al gioco

  addOverlayObject(o) {
    this.ui(o, this.overlayLayer);
    this.overlayObjects.push(o);
    return o;
  }

  clearOverlay() {
    this.overlayObjects.forEach((o) => o.destroy());
    this.overlayObjects = [];
    this.powersInfo = null;
  }

  showStartOverlay() {
    this.clearOverlay();
    const L = this.layout;
    const cx = L.W / 2;
    const add = (o) => this.addOverlayObject(o);
    add(this.add.rectangle(0, 0, L.W, L.H, hex(COLORS.ink), 0.4).setOrigin(0));
    let y = L.hudBottom + 44;
    this.shadowText(cx, y, 'SUPER', TEXT_SIZE.big, COLORS.gold, true).forEach(add);
    y += 34;
    this.shadowText(cx, y, 'AYO WORLD', TEXT_SIZE.big, COLORS.gold).forEach(add);
    y += 64;
    const tap = this.shadowText(cx, y, 'Tocca per partire', TEXT_SIZE.normal, COLORS.white);
    tap.forEach(add);
    this.tweens.add({ targets: tap, alpha: 0.2, duration: 520, yoyo: true, repeat: -1 });
    y += 40;
    // spiegazione scritta dall'autore
    const hints = [
      'Evita gli ostacoli in tutti gli scenari del gioco.',
      'Tocca una volta per saltare, due e tre volte per il salto doppio o triplo.',
      'Se cambia momentaneamente il gioco, tieni premuto per volare oppure, nella discesa, scorri il dito a destra e a sinistra.',
      'Il blocco arcobaleno ti dà un potere: tocca in alto per usarlo.',
      'Se ti colpiscono una volta lampeggi: un altro colpo e perdi una vita.',
    ];
    for (const hint of hints) {
      const text = pixelText(this, cx, y, hint, {
        size: TEXT_SIZE.small,
        align: 'center',
        wrapWidth: L.W - 48,
      }).setOrigin(0.5, 0);
      add(text);
      y += Math.ceil(text.height) + 8;
    }
    const record = getRecord(this.minigameId);
    if (record > 0) {
      add(pixelText(this, cx, y + 6, `Record: ${record}`, { size: TEXT_SIZE.small, color: COLORS.gold }).setOrigin(0.5, 0));
      y += 18;
    }
    if (this.scoreMultiplier > 1) {
      add(pixelText(this, cx, y + 6, `Felicità di Ayo: punti ${formatMultiplier(this.scoreMultiplier)}`, {
        size: TEXT_SIZE.small,
        color: getHappinessLevel().color,
      }).setOrigin(0.5, 0));
    }
    // pulsante POTERI in basso: un tocco su un pulsante non fa partire la partita (setupInput)
    add(new PixelButton(this, cx, L.H - L.safe.bottom - 40, {
      width: 140,
      height: 52,
      label: 'Poteri',
      onClick: () => this.showPowersInfo(),
    }));
  }

  // Riquadro con icona, nome e spiegazione dei poteri dei blocchi arcobaleno (POWER_HELP), sopra la
  // schermata iniziale. Si chiude toccando ovunque: il velo prende il tocco, quindi la partita non parte.
  showPowersInfo() {
    if (this.state !== 'ready' || this.powersInfo) return;
    const L = this.layout;
    const box = new Phaser.GameObjects.Container(this, 0, 0);
    const close = () => {
      this.overlayObjects = this.overlayObjects.filter((o) => o !== box);
      box.destroy();
      this.powersInfo = null;
    };
    const veil = new Phaser.GameObjects.Rectangle(this, 0, 0, L.W, L.H, hex(COLORS.ink), 0.85).setOrigin(0).setInteractive();
    veil.on('pointerup', close);
    const panel = new Phaser.GameObjects.Graphics(this);
    box.add([veil, panel]);
    const left = L.left;
    const width = L.right - L.left;
    const ICON = 40; // icone 20×20 ingrandite 2 volte
    const textX = left + 14 + ICON + 12;
    const wrap = left + width - 12 - textX;
    const top = L.safe.top + 24;
    let y = top + 14;
    box.add(pixelText(this, L.W / 2, y, 'POTERI', { size: TEXT_SIZE.normal, color: COLORS.gold, add: false }).setOrigin(0.5, 0));
    y += 26;
    const intro = pixelText(this, left + 14, y, POWERS_INTRO, { size: TEXT_SIZE.small, color: COLORS.mist, wrapWidth: width - 28, lineSpacing: 4, add: false });
    box.add(intro);
    y += Math.ceil(intro.height) + 16;
    for (const kind of BLOCK_POWERS) {
      const [name, help] = POWER_HELP[kind] ?? [POWER_NAMES[kind], ''];
      const text = pixelText(this, textX, y + 13, help, { size: TEXT_SIZE.small, color: COLORS.mist, wrapWidth: wrap, lineSpacing: 4, add: false });
      box.add([
        new Phaser.GameObjects.Image(this, left + 14 + ICON / 2, y + ICON / 2 - 4, 'saw:powerups', POWERUPS.indexOf(kind)).setScale(2),
        pixelText(this, textX, y, name, { size: TEXT_SIZE.small, add: false }),
        text,
      ]);
      y += Math.max(ICON, 13 + Math.ceil(text.height)) + 12;
    }
    const note = pixelText(this, left + 14, y, `Se hai già un potere pronto, un altro blocco arcobaleno vale ${SLOT_FULL_BONUS} punti.`, {
      size: TEXT_SIZE.small, color: COLORS.mist, wrapWidth: width - 28, lineSpacing: 4, add: false,
    });
    box.add(note);
    y += Math.ceil(note.height) + 14;
    const hint = pixelText(this, L.W / 2, y, 'Tocca per chiudere', { size: TEXT_SIZE.small, color: COLORS.gold, add: false }).setOrigin(0.5, 0);
    box.add(hint);
    this.tweens.add({ targets: hint, alpha: 0.3, duration: 520, yoyo: true, repeat: -1 });
    y += 24;
    panel.fillStyle(hex(COLORS.slate)).fillRoundedRect(left, top, width, y - top, 8);
    panel.lineStyle(2, hex(COLORS.slateLight)).strokeRoundedRect(left, top, width, y - top, 8);
    this.powersInfo = box;
    this.addOverlayObject(box);
  }

  pauseGame() {
    if (this.state !== 'run' || this.paused) return;
    this.paused = true;
    this.physics.world.pause();
    this.tweens.pauseAll();
    this.time.paused = true;
    this.allEmitters().forEach((e) => e.pause());
    this.rider.release();
    this.gesture = null;
    this.pressPointers.clear();
    this.showPauseOverlay();
  }

  resumeGame() {
    if (!this.paused || this.scale.width > this.scale.height) return;
    this.paused = false;
    this.clearOverlay();
    if (!this.frozen) this.physics.world.resume();
    this.tweens.resumeAll();
    this.time.paused = false;
    this.allEmitters().forEach((e) => e.resume());
  }

  showPauseOverlay() {
    this.clearOverlay();
    const L = this.layout;
    const cx = Math.round(L.W / 2);
    const add = (o) => this.addOverlayObject(o);
    // il velo è toccabile: i tocchi non arrivano al gioco
    add(this.add.rectangle(0, 0, L.W, L.H, hex(COLORS.ink), 0.8).setOrigin(0).setInteractive());

    if (L.W > L.H) {
      add(pixelText(this, cx, L.H / 2, 'Gira il telefono\nin verticale', { align: 'center' }).setOrigin(0.5));
      return;
    }
    let y = Math.round(L.H * 0.3);
    this.shadowText(cx, y, 'PAUSA', TEXT_SIZE.big, COLORS.white).forEach(add);
    const w = evenDown(Math.min(260, L.W - 64));
    y += 76;
    add(new PixelButton(this, cx, y, {
      width: w,
      height: 56,
      label: 'Riprendi',
      fontSize: TEXT_SIZE.normal,
      face: COLORS.grass,
      faceLight: COLORS.grassLight,
      textColor: COLORS.ink,
      onClick: () => this.resumeGame(),
    }));
    y += 72;
    add(new PixelButton(this, cx, y, {
      width: w,
      height: 56,
      label: 'Termina partita',
      fontSize: TEXT_SIZE.small,
      face: COLORS.red,
      faceLight: COLORS.orange,
      onClick: () => this.quitRun(),
    }));
    y += 56;
    add(pixelText(this, cx, y, 'Punti e Ayocoins raccolti finora\nvengono salvati.', {
      size: TEXT_SIZE.small,
      color: COLORS.mist,
      align: 'center',
    }).setOrigin(0.5, 0));
  }

  // ------------------------------------------------------------------ input e sistema

  // Tocco: salto (o colpo al muro). Swipe a destra/sinistra: cambio di corsia nella discesa.
  setupInput() {
    const press = () => {
      if (this.paused) return;
      if (this.state === 'ready') {
        this.startRun();
        return;
      }
      if (this.state !== 'run') return;
      if (this.smash) this.smashTap();
      else if (!this.lanes) this.rider.press();
    };
    const swipe = (dir) => {
      if (!this.paused && this.lanes && this.state === 'run') this.lanes.swipe(dir);
    };
    const checkSwipe = (pointer) => {
      const g = this.gesture;
      if (!g || g.done) return;
      const dx = pointer.x - g.x;
      const dy = pointer.y - g.y;
      if (Math.abs(dx) >= SWIPE_MIN && Math.abs(dx) > Math.abs(dy)) {
        g.done = true;
        swipe(Math.sign(dx));
      }
    };
    this.input.on('pointerdown', (pointer, over) => {
      if (over.length) return;
      this.pressPointers.add(pointer.id);
      this.gesture = { x: pointer.x, y: pointer.y, done: false };
      press();
    });
    this.input.on('pointermove', (pointer) => {
      if (pointer.isDown) checkSwipe(pointer);
    });
    // si lascia solo quando si alza il dito che teneva premuto (non quello che ha toccato il riquadro del potere)
    const up = (pointer) => {
      checkSwipe(pointer);
      this.gesture = null;
      this.pressPointers.delete(pointer.id);
      if (!this.pressPointers.size) this.rider.release();
    };
    this.input.on('pointerup', up);
    this.input.on('pointerupoutside', up);

    const keyboard = this.input.keyboard;
    if (!keyboard) return;
    for (const key of ['SPACE', 'UP', 'W']) {
      keyboard.on(`keydown-${key}`, (event) => {
        if (!event.repeat) press();
      });
      keyboard.on(`keyup-${key}`, () => this.rider.release());
    }
    for (const [key, dir] of [['LEFT', -1], ['A', -1], ['RIGHT', 1], ['D', 1]]) {
      keyboard.on(`keydown-${key}`, (event) => {
        if (!event.repeat) swipe(dir);
      });
    }
    for (const key of ['E', 'SHIFT', 'ENTER']) {
      keyboard.on(`keydown-${key}`, (event) => {
        if (!event.repeat) this.useStoredPower();
      });
    }
    for (const key of ['P', 'ESC']) {
      keyboard.on(`keydown-${key}`, () => (this.paused ? this.resumeGame() : this.pauseGame()));
    }
  }

  setupSystemEvents() {
    const onHidden = () => this.pauseGame();
    const onResize = () => {
      clearTimeout(this.resizeTimer);
      this.resizeTimer = setTimeout(() => this.handleResize(), 120);
    };
    this.game.events.on(Phaser.Core.Events.HIDDEN, onHidden);
    this.game.events.on(Phaser.Core.Events.BLUR, onHidden);
    this.scale.on('resize', onResize);
    this.events.once('shutdown', () => {
      this.game.events.off(Phaser.Core.Events.HIDDEN, onHidden);
      this.game.events.off(Phaser.Core.Events.BLUR, onHidden);
      this.scale.off('resize', onResize);
      clearTimeout(this.resizeTimer);
    });
  }

  // La partita non si ricostruisce: si mette in pausa e si ridisegnano sfondo e HUD.
  handleResize() {
    if (!this.sys.isActive() || this.finished) return;
    if (this.state === 'run') this.pauseGame();
    this.layout = this.computeLayout();
    this.buildBackground();
    this.createHud();
    this.lanes?.layout();
    if (this.smash) this.buildSmashUi();
    this.cameras.main.scrollY = this.baseScrollY();
    this.updateBackground();
    if (this.paused) this.showPauseOverlay();
    else if (this.state === 'ready') this.showStartOverlay();
  }
}
