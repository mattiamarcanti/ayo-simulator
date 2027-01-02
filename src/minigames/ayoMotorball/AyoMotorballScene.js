// Ayo Motorball: calcio con le macchine, in orizzontale. Ayo e due compagni contro tre avversari nello Stadio di Ayolandia, per
// tre minuti; in parità si va al gol d'oro.
//
// Le regole stanno in match.js (senza grafica), la fisica in physics.js, la forma dello stadio in field.js, il computer in
// bots.js, i premi in rules.js; il mondo 3D in stadium.js, le macchine in carModel.js, i comandi in controls.js, le scritte in
// hud.js, la telecamera in camera.js. Questa scena li mette insieme e fa vedere il replay dei gol; Phaser qui fa solo da orologio.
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
import { FollowCamera } from './camera.js';
import { CarView, TEAMS } from './carModel.js';
import { MotorStage } from './controls.js';
import { GOAL, HX, HZ } from './field.js';
import { MotorHud } from './hud.js';
import { readSquads } from '../squadSetup.js';
import { SQUADS_KEY } from './MotorballSetupScene.js';
import { Match, STEP, isSupersonic } from './match.js';
import { MINIGAME_ID, TEAM_SIZE, rating, total } from './rules.js';
import { LOOKS, StadiumWorld } from './stadium.js';
import { Guides, RIBBONS_PER_CAR, Ribbons, carRibbons } from './trails.js';

export { MINIGAME_ID };

// Bravura del computer: dalla media delle statistiche di Ayo Motorball del personaggio, un po' a caso. Gli avversari un po' meno bravi dei compagni: il
// giocatore sul telefono sbaglia più di loro. Per regolare quanto si vince: FOES.
const SKILL = { base: 0.52, stats: 0.004, luck: 0.12 };
const FOES = -0.1;

const REPLAY = { frames: 60 * 4.6, after: 0.55, speed: 0.8 }; // fotogrammi tenuti, secondi dopo il gol, velocità
const PARTY = 2.3; // secondi di festa prima del replay
const WARNINGS = { 60: 'UN MINUTO!', 30: '30 SECONDI!' };

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const clockText = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

export class AyoMotorballScene extends Phaser.Scene {
  constructor() {
    super('AyoMotorball');
  }

  init(data) {
    this.minigameId = MINIGAME_ID; // lo legge il database online (sceneOpened)
    this.ids = data?.ids ?? null;
    if (!this.ids) {
      const { home, away } = readSquads(SQUADS_KEY, TEAM_SIZE);
      this.ids = [...home, ...away];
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
      const stats = statValues(id, 'motorball');
      const mean = Object.values(stats).reduce((a, b) => a + b, 0) / 4;
      return {
        id, team, name: characterName(id), isPlayer: id === AYO_ID, stats,
        skill: clamp(SKILL.base + (mean - 76) * SKILL.stats + (Math.random() - 0.5) * SKILL.luck + (team ? FOES : 0), 0.2, 0.9),
      };
    });
    this.match = new Match({ roster, seed: Math.floor(Math.random() * 1e9), on: (type, data) => this.onEvent(type, data ?? {}) });
    this.me = this.match.player;
    this.stage = new MotorStage({
      canvas: getRenderer(getThree()).domElement,
      on: {
        resize: () => this.world?.resize(this.stage.W, this.stage.H),
        key: (code) => this.key(code),
      },
    });
    this.look = Phaser.Utils.Array.GetRandom(LOOKS);
    this.world = new StadiumWorld({ look: this.look, phaser: this, width: this.stage.W, height: this.stage.H });
    this.world.particles.setNear(6);
    const equipped = getEquipped();
    this.faces = new Map();
    this.views = this.match.cars.map((car, i) => {
      const face = this.textures.get(faceTexture(this, car.id, car.id === AYO_ID ? equipped : null)).getSourceImage();
      this.faces.set(car, face);
      return new CarView(this.world, car, { face, vrm: this.models.get(car.id) ?? null, slot: i % TEAM_SIZE });
    });
    this.mine = this.views[this.me.index];
    this.ribbons = new Ribbons(this.world, this.views.length * RIBBONS_PER_CAR + 1);
    this.guides = new Guides(this.world, this.views, this.match.cars.map((car) => (car === this.me ? '#ffd23f' : TEAMS[car.team].css)), this.me.index);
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
    this.cam = new FollowCamera(getThree(), this.world.camera);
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
    if (code === 'Space') {
      if (this.state === 'intro') this.start();
      else if (this.state === 'replay') this.endReplay();
    }
  }

  // Il pollice muove la macchina rispetto alla telecamera.
  readInput() {
    const m = this.stage.readMove();
    const { held } = this.stage;
    const { input } = this.me;
    this.cam.steer(m.x, m.z, input);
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
      case 'crash': {
        // contro la rete, i pali o il soffitto: scintille dal muso
        const { car } = e;
        world.particles.burst(car.x + car.f[0] * 1.5, car.y + 0.6 + car.f[1] * 1.5, car.z + car.f[2] * 1.5, [[1.8, 1.5, 0.7], TEAMS[car.team].glow], Math.min(14, Math.round(e.force)), 5, 0.25, 0.3);
        if (car === me) {
          playSfx('bump');
          this.cam.shake = Math.max(this.cam.shake, Math.min(0.35, e.force / 70));
        }
        break;
      }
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
    world.goal(g.x, g.y, g.z, g.team);
    this.ballHidden = true;
    this.cam.shake = 1;
    hud.pop[g.team] = 1;
    hud.messages = [];
    playSfx('goal');
    for (const v of this.views) v.feel(v.car.team === g.team ? 'happy' : 'sad', 4);
    const by = g.scorer ?? g.by;
    // il titolo ha il colore di chi ci guadagna, il nome quello della squadra di chi ha segnato
    hud.scorer({
      title: g.scorer === this.me ? 'GOOOL DI AYO!' : 'GOL!',
      name: g.own && by ? `Autogol di ${by.name}` : by?.name ?? '?', face: by && this.faces.get(by), color: TEAMS[g.team].css, nameColor: by && TEAMS[by.team].css,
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
    this.hud.message(won ? 'VITTORIA!' : 'SCONFITTA', won ? COLORS.gold : TEAMS[1].css, 2.8, this.match.score.join(' - '));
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
    this.ribbons.clear();
    this.world.confetti.visible = false;
    this.skipper = this.stage.add({ style: { position: 'absolute', inset: '0', pointerEvents: 'auto' }, onClick: () => this.endReplay() });
    this.pauseButton.style.display = 'none';
  }

  endReplay() {
    if (this.state !== 'goal' && this.state !== 'replay') return;
    this.skipper?.remove();
    this.skipper = null;
    this.replay = null;
    this.ribbons.clear();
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
    this.views.forEach((v, n) => {
      v.show(a.cars[n], b.cars[n], k, pace);
      this.streak(v, b.cars[n]);
    });
    this.guides.update(dt);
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
    this.ballStreak(ball, !b.hidden);
    this.ribbons.update(pace);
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
    this.cam.jolt(dt);
    cam.lookAt(r.look);
    // da bordo campo lo zoom segue l'azione, così le macchine non diventano mai minuscole
    this.setFov(cut ? 58 : clamp((Math.atan(10 / cam.position.distanceTo(r.look)) * 360) / Math.PI, 24, 48));
    this.focus = r.look;
  }

  // Nastri di luce: dietro alle macchine (s: lo stato disegnato, vedi snap) e dietro al pallone veloce.
  streak(view, s) {
    if (view.root.visible) carRibbons(this.ribbons, view, s[10], s[14] > 0, TEAMS[view.car.team].glow);
  }

  ballStreak(b, visible) {
    const speed = Math.hypot(b[3], b[4], b[5]);
    const { r, g, b: blue } = this.world.ballTint;
    this.ribbons.add(this.views.length * RIBBONS_PER_CAR, b[0], b[1], b[2], { width: 1.3, power: visible ? clamp((speed - 16) / 26, 0, 0.5) : 0, color: [r, g, blue], life: 0.42 });
  }

  // ------------------------------------------------------------------ telecamera

  setFov(fov) {
    const cam = this.world.camera;
    if (Math.abs(cam.fov - fov) < 0.05) return;
    cam.fov = fov;
    cam.updateProjectionMatrix();
  }

  // Dietro alla macchina di Ayo, anche su pareti e soffitto (camera.js). Gira sempre per avere davanti il pallone.
  followCamera(dt, ball) {
    const { me, cam } = this;
    const { pos } = this.mine;
    cam.update(dt, me, pos, !this.ballHidden ? ball : null, { supersonic: isSupersonic(me) });
    this.setFov(cam.fov);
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
      views.forEach((v) => {
        v.show(v.was, v.now, k, dt);
        this.streak(v, v.now);
      });
      const b = this.ballNow.map((v, i) => this.ballWas[i] + (v - this.ballWas[i]) * k);
      world.showBall(b[0], b[1], b[2], b[3], b[4], b[5], match.phase === 'play' ? dt : 0, match.landing, !this.ballHidden);
      this.ballStreak(b, !this.ballHidden);
      if (this.state === 'intro') this.orbit(40, 15, 0.14);
      else if (this.state === 'over' || this.state === 'standings') this.orbit(26, 9, 0.22, 0, 0);
      else this.followCamera(dt, b);
      this.guides.update(dt, this.state === 'play' ? me : null);
      this.ribbons.update(dt);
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
    views.forEach((v, i) => world.lightGlass(i, v.pos.x, v.pos.y, v.pos.z, v.car === me ? '#ffd23f' : TEAMS[v.car.team].css, v.root.visible ? 1 : 0));
    const at = world.ball.position;
    world.lightGlass(views.length, at.x, at.y, at.z, world.ballTint, world.ball.visible ? 0.8 : 0);
    world.update(dt, this.focus, match.pads);
    world.render();
    world.camera.updateMatrixWorld();
    this.hud.draw(dt, {
      match, me, world, views, faces: this.faces, clock, goal: match.goal,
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
    const won = match.winner === 0;
    const score = (team) => ({ tag: 'span', text: String(match.score[team]), style: { color: TEAMS[team].css } });
    this.panel = this.stage.add({
      className: 'veil dark',
      children: [{
        className: 'standings teams',
        children: [
          {
            tag: 'h2', style: { display: 'flex', justifyContent: 'center', gap: '14px', margin: '0 0 6px' },
            children: [{ tag: 'span', text: won ? 'VITTORIA!' : 'SCONFITTA', style: { color: won ? COLORS.gold : COLORS.white } }, score(0), { tag: 'span', text: '-' }, score(1)],
          },
          { style: { display: 'flex', gap: '12px', margin: '0 0 8px' }, children: [this.scorers(0), this.scorers(1)] },
          { tag: 'ol', style: { gridTemplate: '20px repeat(3, 30px) / 1fr 1fr', margin: '0 0 8px' }, children: [...table(0), ...table(1)] },
          { tag: 'p', className: 'light', text: `Migliore in campo: ${best.name}`, style: { margin: '0 0 6px' } },
          { tag: 'button', className: 'green', text: 'Continua', onClick: () => this.finish() },
        ],
      }],
    });
  }

  // I marcatori di una squadra, come nei tabellini: chi ha segnato e quando (minuti e secondi dall'inizio). I compagni a
  // sinistra, gli avversari a destra, tutti e due verso il centro. Un autogol sta dalla parte di chi ci ha guadagnato.
  scorers(team) {
    const lines = new Map();
    for (const { car, own, at } of this.match.goals.filter((g) => g.team === team)) {
      const name = own ? `${car?.name ?? '?'} (autogol)` : car.name;
      lines.set(name, [...(lines.get(name) ?? []), clockText(at)]);
    }
    return {
      style: { flex: '1 1 0', minWidth: '0', fontSize: '8px', lineHeight: '1.9' },
      children: [...lines].map(([name, times]) => ({
        style: { display: 'flex', gap: '8px', flexDirection: team ? 'row' : 'row-reverse', textAlign: team ? 'left' : 'right' },
        children: [
          { tag: 'span', text: name, style: { flex: 'none', color: TEAMS[team].css } },
          { tag: 'span', text: times.join(', ') },
        ],
      })),
    };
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
