// Ayo Motorball: calcio con le macchine, in orizzontale. Ayo e due compagni contro tre avversari nello Stadio di Ayolandia, per
// tre minuti; in parità si va al gol d'oro.
//
// Le regole stanno in match.js (senza grafica), la fisica in physics.js, la forma dello stadio in field.js, il computer in
// bots.js, i premi in rules.js; il mondo 3D in stadium.js, le macchine in carModel.js, i comandi in controls.js, le scritte in
// hud.js. Questa scena li mette insieme, muove la telecamera e fa vedere il replay dei gol; Phaser qui fa solo da orologio.
// La fisica va a passi fissi di 1/60 di secondo e il disegno sta in mezzo tra due passi, così è fluido a ogni velocità.
import { playMusic } from '../../audio/music.js';
import { playSfx } from '../../audio/sfx.js';
import { AYO_ID, characterName, faceTexture, statValues } from '../../characters.js';
import { COLORS } from '../../config.js';
import { getEquipped } from '../../save.js';
import { enterScene, goTo } from '../../scenes/nav.js';
import { createProgressBar } from '../../ui/progressBar.js';
import { loadKartModels } from '../ayoKart/AyoKartScene.js';
import { EngineSound } from '../ayoKart/engine.js';
import { getRenderer } from '../ayoKart/world.js';
import { getThree, isThreeLoaded } from '../ayoVolley/three.js';
import { CarView, TEAMS } from './carModel.js';
import { MotorStage } from './controls.js';
import { GOAL, HX, HY, HZ } from './field.js';
import { MotorHud } from './hud.js';
import { pickOpponents } from './MotorballSetupScene.js';
import { Match, STEP, isSupersonic } from './match.js';
import { MINIGAME_ID, TEAM_SIZE, rating, total } from './rules.js';
import { CAMERA_OUT, LOOKS, StadiumWorld } from './stadium.js';

export { MINIGAME_ID };

// Bravura del computer: dall'Aura del personaggio (DOTI), un po' a caso. Gli avversari un po' meno bravi dei compagni: il
// giocatore sul telefono sbaglia più di loro. Per regolare quanto si vince: FOES.
const SKILL = { base: 0.52, aura: 0.004, luck: 0.12 };
const FOES = -0.1;

const CAM = { back: 8.6, up: 3.5, fov: 64, fast: 72 };
const REPLAY = { frames: 60 * 4.6, after: 0.55, speed: 0.8 }; // fotogrammi tenuti, secondi dopo il gol, velocità
const PARTY = 2.3; // secondi di festa prima del replay
const WARNINGS = { 60: 'UN MINUTO!', 30: '30 SECONDI!' };

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const turn = (a, b, k) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k;
const clockText = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

export class AyoMotorballScene extends Phaser.Scene {
  constructor() {
    super('AyoMotorball');
  }

  init(data) {
    this.minigameId = MINIGAME_ID; // lo legge il database online (sceneOpened)
    this.ids = data?.ids ?? null;
    if (!this.ids) {
      const foes = pickOpponents([]);
      this.ids = [AYO_ID, ...pickOpponents(foes).slice(0, TEAM_SIZE - 1), ...foes];
    }
    this.models = data?.models ?? null;
    if (data) data.models = null; // i modelli valgono per una partita sola
  }

  create() {
    // Phaser riusa la stessa scena: niente resta dalla partita prima
    this.world = null;
    this.stage = null;
    this.match = null;
    this.cameras.main.setBackgroundColor(COLORS.ink);
    if (!isThreeLoaded() || !this.models) {
      const { width, height } = this.scale;
      const bar = createProgressBar(this, width / 2, Math.round(height / 2), Math.min(240, width - 64));
      loadKartModels(this.ids, (v) => bar.set(v))
        .then((models) => this.sys.isActive() && this.scene.restart({ ids: this.ids, models }))
        .catch(() => bar.fail('Errore nel caricamento'));
      return;
    }
    const roster = this.ids.map((id, i) => {
      const team = i < TEAM_SIZE ? 0 : 1;
      const aura = statValues(id, 'traits').aura;
      return {
        id, team, name: characterName(id), isPlayer: id === AYO_ID,
        skill: clamp(SKILL.base + (aura - 75) * SKILL.aura + (Math.random() - 0.5) * SKILL.luck + (team ? FOES : 0), 0.2, 0.9),
      };
    });
    this.match = new Match({ roster, seed: Math.floor(Math.random() * 1e9), on: (type, data) => this.onEvent(type, data ?? {}) });
    this.me = this.match.player;
    this.stage = new MotorStage({
      canvas: getRenderer(getThree()).domElement,
      on: {
        resize: () => this.world?.resize(this.stage.W, this.stage.H),
        key: (code) => this.key(code),
        camera: () => this.toggleCamera(),
      },
    });
    this.look = Phaser.Utils.Array.GetRandom(LOOKS);
    this.world = new StadiumWorld({ look: this.look, phaser: this, width: this.stage.W, height: this.stage.H });
    const equipped = getEquipped();
    this.faces = new Map();
    this.views = this.match.cars.map((car, i) => {
      const face = this.textures.get(faceTexture(this, car.id, car.id === AYO_ID ? equipped : null)).getSourceImage();
      this.faces.set(car, face);
      return new CarView(this.world, car, { face, vrm: this.models.get(car.id) ?? null, slot: i % TEAM_SIZE });
    });
    this.mine = this.views[this.me.index];
    this.hud = new MotorHud(this.stage);
    this.engine = new EngineSound('kart');
    this.state = 'intro';
    this.stateTime = 0;
    this.warm = 0;
    this.wantsStart = false;
    this.acc = 0;
    this.ballWas = this.ballNow = this.ballState();
    this.frames = [];
    this.replay = null;
    this.paused = false;
    this.panel = null;
    this.finishing = false;
    this.music = null;
    this.lastFrame = 0;
    this.ballCam = true;
    this.cam = { yaw: 0, tilt: 0, y: 0, fov: CAM.fov, shake: 0, fresh: true };
    this.beeps = 0;
    this.boostSound = 0;
    this.ballHidden = false;
    this.pauseButton = this.stage.add({ tag: 'button', className: 'corner', text: 'II', onClick: () => this.pause() });
    this.placeCorner();
    this.showIntro();
    this.setupSystem();
    enterScene(this);
  }

  ballState() {
    const b = this.match.ball;
    return [b.x, b.y, b.z, b.vx, b.vy, b.vz];
  }

  setState(state) {
    this.state = state;
    this.stateTime = 0;
  }

  // ------------------------------------------------------------------ inizio

  showIntro() {
    const turned = this.stage.rotated;
    this.panel = this.stage.add({
      className: 'veil clear',
      onClick: () => this.start(),
      children: [{
        className: 'box',
        children: [
          turned && { className: 'phone' },
          { tag: 'h2', className: 'gold map', text: 'Ayo Motorball' },
          { tag: 'h2', className: 'gold map place', text: 'Stadio di Ayolandia' },
          { tag: 'p', className: 'light', text: 'Tre minuti: vince chi segna di più. In parità, gol d\'oro' },
          { tag: 'p', className: 'light blink', text: turned ? 'Gira il telefono e tocca per iniziare' : 'Tocca per iniziare' },
        ],
      }],
    });
  }

  closePanel() {
    this.panel?.remove();
    this.panel = null;
  }

  start() {
    if (this.state !== 'intro') return;
    if (this.warm < this.views.length) {
      this.wantsStart = true; // parte appena è tutto pronto
      return;
    }
    this.closePanel();
    this.setState('play');
    this.stage.enabled = true;
    this.cam.fresh = true;
    this.music = playMusic('motorball');
  }

  // ------------------------------------------------------------------ comandi

  key(code) {
    if (code === 'Escape' || code === 'KeyP') {
      if (this.paused) this.resume();
      else this.pause();
    }
    if (code === 'KeyC') this.toggleCamera();
    if (code === 'Space') {
      if (this.state === 'intro') this.start();
      else if (this.state === 'replay') this.endReplay();
    }
  }

  toggleCamera() {
    this.ballCam = !this.ballCam;
    playSfx('tick');
  }

  // Il pollice muove la macchina rispetto alla telecamera.
  readInput() {
    const m = this.stage.readMove();
    const held = this.stage.held;
    const fx = Math.sin(this.cam.yaw);
    const fz = Math.cos(this.cam.yaw);
    const { input } = this.me;
    input.x = -fx * m.z - fz * m.x;
    input.z = -fz * m.z + fx * m.x;
    input.jump = held.jump;
    input.boost = held.turbo;
  }

  // ------------------------------------------------------------------ cosa succede nella partita

  near(o, d = 45) {
    return Math.hypot(o.x - this.me.x, o.z - this.me.z) < d;
  }

  onEvent(type, e) {
    const { hud, me, world, match } = this;
    if (!world || !hud) return;
    switch (type) {
      case 'kickoff':
        this.beeps = 4;
        this.ballHidden = false;
        this.cam.fresh = true;
        this.frames = [];
        world.tintBall(-1);
        hud.banner = null;
        break;
      case 'go':
        hud.message('VIA!', COLORS.grassLight, 0.8);
        playSfx('kartGo');
        break;
      case 'hit':
        world.tintBall(e.car.team);
        if (e.force > 2 && this.near(match.ball)) playSfx('kick', clamp(e.force / 34, 0, 1));
        if (e.force > 9) {
          const { glow } = TEAMS[e.car.team];
          world.particles.burst((e.car.x + match.ball.x) / 2, match.ball.y, (e.car.z + match.ball.z) / 2, [glow, [1.5, 1.5, 1.5]], Math.min(30, Math.round(e.force)), 5 + e.force * 0.3, 0.4, 0.4);
          if (e.car === me) this.cam.shake = Math.max(this.cam.shake, Math.min(0.5, e.force / 60));
        }
        break;
      case 'bounce':
        if (this.near(match.ball, 35)) playSfx('floor');
        break;
      case 'pad':
        if (e.car === me) playSfx(e.pad.big ? 'padBig' : 'pad');
        break;
      case 'jump':
        if (e.car === me) playSfx('jump');
        break;
      case 'flip':
        if (e.car === me) playSfx('whoosh');
        break;
      case 'land':
        if (e.car === me) playSfx('pat');
        break;
      case 'bump':
        if (e.a === me || e.b === me) {
          playSfx('bump');
          this.cam.shake = Math.max(this.cam.shake, 0.25);
        }
        world.particles.burst((e.a.x + e.b.x) / 2, 0.8, (e.a.z + e.b.z) / 2, [[1.7, 1.3, 0.5]], 8, 6, 0.3, 0.25);
        break;
      case 'demo':
        world.demo(e.car.x, e.car.y, e.car.z);
        if (this.near(e.car)) playSfx('explosion');
        if (e.car === me) {
          hud.message('SEI ESPLOSO!', '#ff6a75', 1.8, `Colpito da ${e.by.name}`);
          this.cam.shake = 0.8;
        } else if (e.by === me) hud.message('DEMOLITO!', COLORS.gold, 1.3, e.car.name);
        break;
      case 'respawn':
        if (e.car === me) this.cam.fresh = true;
        break;
      case 'save':
        hud.message('PARATA!', TEAMS[e.car.team].css, 1.4, e.car.name);
        playSfx('crowd');
        this.views[e.car.index].feel('happy', 1.5);
        break;
      case 'shot':
        if (e.car === me) hud.message('TIRO IN PORTA!', COLORS.gold, 0.9);
        break;
      case 'goal':
        this.onGoal(e);
        break;
      case 'clock':
        if (WARNINGS[e.left]) {
          hud.message(WARNINGS[e.left], COLORS.gold, 1.6);
          playSfx('lap');
        } else if (e.left <= 10) playSfx('tick');
        break;
      case 'overtime':
        hud.message('GOL D\'ORO!', COLORS.gold, 3, 'Chi segna vince');
        playSfx('endWhistle');
        break;
      case 'over':
        this.onOver(e);
        break;
      default:
    }
  }

  onGoal(g) {
    const { hud, world } = this;
    const mine = g.team === 0;
    world.goal(g.x, g.y, g.z, g.team);
    this.ballHidden = true;
    this.cam.shake = 1;
    hud.pop[g.team] = 1;
    hud.messages = [];
    playSfx('goal');
    for (const v of this.views) v.feel(v.car.team === g.team ? 'happy' : 'sad', 4);
    const by = g.scorer ?? g.by;
    hud.scorer({
      title: g.own ? 'AUTOGOL!' : g.scorer === this.me ? 'GOOOL DI AYO!' : mine ? 'GOL!' : 'GOL LORO!',
      name: by?.name ?? '?', face: by && this.faces.get(by), color: TEAMS[g.team].css,
      sub: g.assist ? `Assist di ${g.assist.name}` : null,
    });
    this.setState('goal');
  }

  onOver({ winner }) {
    const won = winner === 0;
    this.setState('over');
    this.stage.enabled = false;
    this.stage.release();
    this.pauseButton.style.display = 'none';
    this.music?.stop(0.6);
    this.engine.stop();
    this.hud.banner = null;
    playSfx('endWhistle');
    this.time.delayedCall(900, () => playSfx(won ? 'oneup' : 'gameover'));
    for (const v of this.views) v.feel(v.car.team === winner ? 'happy' : 'sad', 9);
    this.hud.message(won ? 'VITTORIA AYOREALE!' : 'AVETE PERSO', won ? COLORS.gold : '#ff6a75', 2.8, this.match.score.join(' - '));
    this.world.setScreen(this.match.score, '', won ? 'AYO!' : 'FINE', won ? '#ffd23f' : '#ff5a5f');
    if (won) this.world.cheer = 6;
  }

  // ------------------------------------------------------------------ replay del gol

  record() {
    if (this.match.phase === 'kickoff') return;
    this.frames.push({ cars: this.views.map((v) => v.now), ball: this.ballNow, hidden: this.ballHidden });
    if (this.frames.length > REPLAY.frames) this.frames.shift();
  }

  startReplay() {
    const { goal } = this.match;
    const goalAt = this.frames.findIndex((f) => f.hidden);
    if (this.frames.length < 60 || goalAt < 30) {
      this.endReplay();
      return;
    }
    const s = Math.sign(goal.z) || 1;
    const first = this.frames[0].ball;
    this.replay = {
      at: 0, goalAt, boom: false, s, goal,
      end: Math.min(this.frames.length - 1, goalAt + REPLAY.after * 60),
      side: first[0] > 0 ? -1 : 1,
      look: null,
    };
    this.hud.banner = null;
    this.setState('replay');
    this.skipper = this.stage.add({ style: { position: 'absolute', inset: '0', pointerEvents: 'auto' }, onClick: () => this.endReplay() });
    this.pauseButton.style.display = 'none';
  }

  endReplay() {
    if (this.state !== 'goal' && this.state !== 'replay') return;
    this.skipper?.remove();
    this.skipper = null;
    this.replay = null;
    this.frames = [];
    this.pauseButton.style.display = '';
    this.setState('play');
    this.cam.fresh = true;
    this.match.resume();
    for (const v of this.views) v.was = v.now = v.snap();
    this.ballWas = this.ballNow = this.ballState();
  }

  drawReplay(dt) {
    const r = this.replay;
    const { world } = this;
    const before = r.at;
    // più lento nell'ultimo mezzo secondo prima del gol
    const slow = r.at > r.goalAt - 32 && r.at < r.goalAt + 4 ? 0.45 : 1;
    r.at += dt * 60 * REPLAY.speed * slow;
    if (r.at >= r.end) {
      this.endReplay();
      return;
    }
    const i = Math.floor(r.at);
    const k = r.at - i;
    const [a, b] = [this.frames[i], this.frames[Math.min(i + 1, this.frames.length - 1)]];
    const pace = (r.at - before) / 60;
    this.views.forEach((v, n) => v.show(a.cars[n], b.cars[n], k, pace));
    const p = a.ball.map((v, n) => v + (b.ball[n] - v) * k);
    if (!b.hidden) r.ball = p;
    else if (!r.boom) {
      r.boom = true;
      world.goal(r.goal.x, r.goal.y, r.goal.z, r.goal.team);
      this.cam.shake = 0.7;
      playSfx('explosion');
    }
    const ball = r.ball ?? p;
    world.showBall(ball[0], ball[1], ball[2], ball[3], ball[4], ball[5], pace, null, !b.hidden);
    // due inquadrature: da bordo campo, poi da dietro la rete
    const cam = world.camera;
    const cut = r.at > r.goalAt - 62;
    if (cut !== r.cut) {
      r.cut = cut;
      r.look = null;
    }
    if (cut) cam.position.set(r.side * 7, 5.2, r.s * (HZ + GOAL.depth + 6));
    else cam.position.set(r.side * (HX - 7), 6.5, clamp(ball[2] * 0.5 + r.s * 16, -HZ + 8, HZ - 8));
    r.look ??= new world.THREE.Vector3(ball[0], ball[1], ball[2]);
    r.look.lerp(new world.THREE.Vector3(ball[0], ball[1], ball[2]), Math.min(1, dt * 9));
    this.applyShake(dt);
    cam.lookAt(r.look);
    this.setFov(cut ? 58 : 44);
    this.focus = r.look;
  }

  // ------------------------------------------------------------------ telecamera

  setFov(fov) {
    const cam = this.world.camera;
    if (Math.abs(cam.fov - fov) < 0.05) return;
    cam.fov = fov;
    cam.updateProjectionMatrix();
  }

  applyShake(dt) {
    const c = this.cam;
    c.shake = Math.max(0, c.shake - dt * 1.8);
    const s = c.shake ** 2 * 0.7;
    const p = this.world.camera.position;
    p.x += (Math.random() - 0.5) * s;
    p.y += (Math.random() - 0.5) * s;
    p.z += (Math.random() - 0.5) * s;
  }

  // Dietro alla macchina di Ayo. Col pallone "agganciato" gira per averlo sempre davanti, e si abbassa se è in alto.
  followCamera(dt, ball) {
    const { me, cam, world } = this;
    const { pos } = this.mine;
    const c = world.camera;
    const speed = Math.hypot(me.vx, me.vy, me.vz);
    const dx = ball[0] - pos.x;
    const dz = ball[2] - pos.z;
    const d = Math.hypot(dx, dz);
    let yaw = cam.yaw;
    let tilt = 0;
    let quick = 7;
    if (this.ballCam && !this.ballHidden) {
      // col pallone addosso non gira di scatto
      yaw = Math.atan2(dx, dz);
      quick = clamp((d - 1.5) * 1.1, 0.6, 8);
      tilt = clamp(Math.atan2(ball[1] - pos.y - 1.5, Math.max(4, d)), -0.25, 1.05);
    } else {
      const h = Math.hypot(me.f[0], me.f[2]);
      if (me.grounded && h > 0.35) yaw = Math.atan2(me.f[0], me.f[2]);
      else if (Math.hypot(me.vx, me.vz) > 6) yaw = Math.atan2(me.vx, me.vz);
      quick = 4.5;
    }
    const k = cam.fresh ? 1 : 1 - Math.exp(-quick * dt);
    cam.yaw = turn(cam.yaw, yaw, k);
    cam.tilt += (tilt - cam.tilt) * (cam.fresh ? 1 : 1 - Math.exp(-5 * dt));
    cam.y += (pos.y - cam.y) * (cam.fresh ? 1 : 1 - Math.exp(-11 * dt));
    const back = CAM.back * Math.cos(cam.tilt * 0.55);
    const fx = Math.sin(cam.yaw);
    const fz = Math.cos(cam.yaw);
    const x = clamp(pos.x - fx * back, -HX - CAMERA_OUT, HX + CAMERA_OUT);
    const z = clamp(pos.z - fz * back, -HZ - CAMERA_OUT, HZ + CAMERA_OUT);
    const y = clamp(cam.y + CAM.up - Math.max(0, cam.tilt) * 2 - Math.sin(cam.tilt * 0.55) * CAM.back * 0.8, 0.9, HY + 4);
    c.position.set(x, y, z);
    // guarda avanti, un po' in giù; col pallone alto il muso della telecamera si alza, ma la macchina resta in vista
    const down = Math.atan2(y - pos.y - 0.4, Math.max(3, Math.hypot(pos.x - x, pos.z - z)));
    const pitch = clamp(cam.tilt * 0.72 - 0.15, -0.35, 0.4 - down);
    this.applyShake(dt);
    c.lookAt(c.position.x + fx * Math.cos(pitch), c.position.y + Math.sin(pitch), c.position.z + fz * Math.cos(pitch));
    const fov = isSupersonic(me) ? CAM.fast : me.boosting ? CAM.fov + 4 : CAM.fov;
    cam.fov += (fov - cam.fov) * (1 - Math.exp(-5 * dt));
    this.setFov(cam.fov);
    cam.fresh = false;
    this.focus = pos;
  }

  // Giro lento attorno al campo (schermata iniziale e fine partita).
  orbit(radius, height, speed, x = 0, z = 0) {
    const a = this.stateTime * speed + 0.6;
    const c = this.world.camera;
    c.position.set(x + Math.sin(a) * radius, height, z + Math.cos(a) * radius);
    c.lookAt(x, 2, z);
    this.setFov(58);
    this.focus = new this.world.THREE.Vector3(x, 0, z);
  }

  // ------------------------------------------------------------------ ciclo

  update() {
    if (!this.world) return;
    const now = performance.now();
    const ms = this.lastFrame ? now - this.lastFrame : 16;
    this.lastFrame = now;
    if (this.paused) return;
    const dt = Math.min(ms, 60) / 1000;
    this.stateTime += dt;
    const { match, world, views, me } = this;
    if (this.state !== 'intro' && this.state !== 'standings') world.adaptResolution();

    if (this.state === 'replay') this.drawReplay(dt);
    else {
      if (this.state !== 'intro') this.advance(dt);
      const k = this.acc / STEP;
      views.forEach((v) => v.show(v.was, v.now, k, dt));
      const b = this.ballNow.map((v, i) => this.ballWas[i] + (v - this.ballWas[i]) * k);
      world.showBall(b[0], b[1], b[2], b[3], b[4], b[5], match.phase === 'play' ? dt : 0, match.landing, !this.ballHidden);
      if (this.state === 'intro') this.orbit(40, 15, 0.14);
      else if (this.state === 'over' || this.state === 'standings') this.orbit(26, 9, 0.22, 0, 0);
      else this.followCamera(dt, b);
      if (this.state === 'intro') this.warmUp();
      if (this.state === 'goal' && this.stateTime > PARTY) this.startReplay();
      if (this.state === 'over' && this.stateTime > 3.2) this.showStandings();
    }

    const live = this.state === 'play' || this.state === 'goal';
    if (live) {
      const speed = Math.hypot(me.vx, me.vy, me.vz);
      this.engine.update(speed, { boosting: me.boosting, running: !(me.out > 0) });
      this.boostSound -= dt;
      if (me.boosting && !this.wasBoosting && this.boostSound <= 0) {
        playSfx('boost');
        this.boostSound = 0.5;
      }
      this.wasBoosting = me.boosting;
    } else if (this.state === 'replay') this.engine.silence();
    const clock = match.overtime ? `+${clockText(match.overtimeClock)}` : clockText(Math.ceil(match.clock));
    if (this.state !== 'over' && this.state !== 'standings') {
      const party = this.state === 'goal' || this.state === 'replay';
      world.setScreen(match.score, clock, party ? 'GOL!' : null, party ? TEAMS[match.goal?.team ?? 0].css : undefined);
    }
    world.update(dt, this.focus, match.pads);
    world.render();
    world.camera.updateMatrixWorld();
    this.hud.draw(dt, {
      match, me, world, views, faces: this.faces, clock, ballCam: this.ballCam, goal: match.goal,
      playing: this.state === 'play', replay: this.state === 'replay', hideTop: this.state === 'intro' || this.state === 'standings',
      countdown: this.state === 'play' && match.phase === 'kickoff' ? Math.max(0.01, match.wait) : 0,
    });
  }

  // Fa avanzare la partita a passi fissi.
  advance(dt) {
    const { match } = this;
    if (this.state === 'play') {
      this.readInput();
      if (match.phase === 'kickoff') {
        const left = Math.ceil(match.wait);
        if (left < this.beeps && left > 0) {
          this.beeps = left;
          playSfx('kartBeep');
        }
      }
    }
    this.acc += dt;
    let n = 0;
    while (this.acc >= STEP && n < 5) {
      this.acc -= STEP;
      n++;
      match.step();
      for (const v of this.views) {
        v.was = v.now;
        v.now = v.snap();
      }
      this.ballWas = this.ballNow;
      this.ballNow = this.ballState();
      // il pallone torna al centro: niente scia tra un posto e l'altro
      if (Math.hypot(this.ballNow[0] - this.ballWas[0], this.ballNow[2] - this.ballWas[2]) > 4) this.ballWas = this.ballNow;
      if (this.state === 'goal' ? this.stateTime < REPLAY.after + 0.2 : this.state === 'play') this.record();
    }
    if (n === 5) this.acc = 0;
  }

  // Nei primi fotogrammi si disegna ogni macchina, col suo pilota, una volta sotto il campo: immagini e shader arrivano alla
  // scheda grafica adesso e non a metà partita.
  warmUp() {
    if (this.warm >= this.views.length) {
      if (this.wantsStart) this.start();
      return;
    }
    const v = this.views[this.warm];
    v.model.showDriver(true);
    v.shown = true;
    v.root.position.set(0, -6, 0);
    this.warm++;
  }

  // ------------------------------------------------------------------ fine

  showStandings() {
    if (this.state === 'standings') return;
    this.setState('standings');
    const { match } = this;
    this.music = playMusic('kartStandings');
    const best = [...match.cars].sort((a, b) => rating(b) - rating(a) || (a.team === match.winner ? -1 : 1))[0];
    this.best = best;
    const num = (value, head) => ({ tag: 'span', className: 'num', text: String(value), style: { width: '60px', color: head ? '' : COLORS.white } });
    const table = (team) => [
      {
        tag: 'li', className: 'head',
        children: [{ tag: 'span', className: 'name', text: TEAMS[team].name, style: { color: TEAMS[team].css } }, num('GOL', true), num('ASSIST', true), num('PARATE', true)],
      },
      ...[...match.team(team)].sort((a, b) => rating(b) - rating(a)).map((car) => ({
        tag: 'li', className: car === this.me ? 'me' : '',
        children: [
          { tag: 'canvas', image: this.faces.get(car) },
          { tag: 'span', className: 'name', text: car.name, style: { color: car === best ? COLORS.gold : COLORS.white } },
          num(car.goals), num(car.assists), num(car.saves),
        ],
      })),
    ];
    this.panel = this.stage.add({
      className: 'veil dark',
      children: [{
        className: 'standings teams',
        children: [
          { tag: 'h2', className: 'gold', text: `${match.score[0]} - ${match.score[1]}` },
          { tag: 'ol', style: { gridTemplate: 'repeat(4, 34px) / 1fr 1fr' }, children: [...table(0), ...table(1)] },
          { tag: 'p', className: 'light', text: `Migliore in campo: ${best.name}` },
          { tag: 'button', className: 'green', text: 'Continua', onClick: () => this.finish() },
        ],
      }],
    });
  }

  finish() {
    if (this.finishing) return;
    this.finishing = true;
    const { me, match } = this;
    const stats = {
      won: match.winner === 0, goalsFor: match.score[0], goalsAgainst: match.score[1], goals: me.goals, assists: me.assists, saves: me.saves,
      shots: me.shots, demos: me.demos, overtime: match.overtime, best: this.best === me, mates: this.ids.slice(1, TEAM_SIZE).join('+'),
    };
    goTo(this, 'Results', { minigameId: this.minigameId, score: total('points', stats), stats });
  }

  // ------------------------------------------------------------------ pausa e sistema

  placeCorner() {
    const { safe } = this.stage;
    Object.assign(this.pauseButton.style, { left: `${Math.max(safe.left, 12)}px`, top: `${Math.max(safe.top, 8)}px` });
  }

  pause() {
    if (this.paused || !['play', 'goal'].includes(this.state)) return;
    this.paused = true;
    this.stage.release();
    this.music?.stop(0.2);
    this.engine.silence();
    this.panel = this.stage.add({
      className: 'veil',
      children: [{
        className: 'box',
        children: [
          { tag: 'h2', text: 'PAUSA' },
          { tag: 'p', text: 'Uscendo la partita non conta e non vinci Ayocoins.' },
          {
            className: 'row',
            children: [
              { tag: 'button', className: 'red', text: 'Esci', onClick: () => goTo(this, 'Minigames') },
              { tag: 'button', className: 'green', text: 'Riprendi', onClick: () => this.resume() },
            ],
          },
        ],
      }],
    });
  }

  resume() {
    if (!this.paused || this.leaving) return;
    this.closePanel();
    this.paused = false;
    this.lastFrame = 0;
    this.music = playMusic('motorball');
  }

  setupSystem() {
    const onHidden = () => this.pause();
    const layout = this.stage.on.resize;
    this.stage.on.resize = () => {
      layout();
      this.placeCorner();
      if (this.state === 'intro') {
        this.closePanel();
        this.showIntro();
      }
    };
    this.game.events.on(Phaser.Core.Events.HIDDEN, onHidden);
    this.game.events.on(Phaser.Core.Events.BLUR, onHidden);
    this.events.once('shutdown', () => {
      this.game.events.off(Phaser.Core.Events.HIDDEN, onHidden);
      this.game.events.off(Phaser.Core.Events.BLUR, onHidden);
      this.music?.stop(0.2);
      this.engine.stop();
      this.views.forEach((v) => v.dispose());
      this.world.destroy();
      this.stage.destroy();
      this.world = this.stage = this.hud = null;
    });
  }
}
