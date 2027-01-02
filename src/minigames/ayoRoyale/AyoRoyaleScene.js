// Ayo Battle: battle royale in 3D visto dall'alto, in orizzontale. Ayo (il giocatore) e nove personaggi guidati
// dal computer in una mappa a caso che si restringe: vince l'ultimo che resta.
//
// Comandi (stage.js): joystick sinistro = movimento; joystick destro = attacco (trascinando si mira, un tocco
// veloce spara da solo al nemico più vicino); pulsante giallo = Super, che si carica colpendo i nemici.
//
// Le regole stanno in match.js (senza grafica), i bot in bots.js, la mappa in map.js, gli attacchi in kits.js,
// gli scenari in themes.js, il mondo 3D in arena.js, i personaggi in fighterView.js, i colpi in effects.js,
// le scritte e i comandi in hud.js. Questa scena li mette insieme; Phaser qui fa solo da orologio.
// La Doppia Sopravvivenza (DoubleScene.js) e la Battaglia a Squadre (TeamsScene.js) sono sottoclassi: cambiano le parti in "cosa cambia da una modalità all'altra".
import { playMusic } from '../../audio/music.js';
import { playSfx } from '../../audio/sfx.js';
import { AYO_ID, ayoGroupBonus, ayoSpecial, characterName, faceTexture, getCharacters, statValues } from '../../characters.js';
import { COLORS } from '../../config.js';
import { getEquipped } from '../../save.js';
import { enterScene, goTo } from '../../scenes/nav.js';
import { createProgressBar } from '../../ui/progressBar.js';
import { loadKartModels } from '../ayoKart/AyoKartScene.js';
import { getRenderer } from '../ayoKart/world.js';
import { getThree, isThreeLoaded } from '../ayoVolley/three.js';
import { Arena } from './arena.js';
import { Effects } from './effects.js';
import { FighterView } from './fighterView.js';
import { Hud } from './hud.js';
import { boostKit, kitFor } from './kits.js';
import { PLAYERS, T, generateMap, makeRng } from './map.js';
import { Match, ZONE, blastR } from './match.js';
import { SURVIVAL } from './modes.js';
import { Stage } from './stage.js';
import { css, pickTheme } from './themes.js';

// Punteggio e Ayocoins per posizione (dal primo al decimo); poi 150 punti e 20 Ayocoins per eliminazione.
export const PLACE_POINTS = [3000, 2200, 1800, 1500, 1200, 1000, 800, 600, 400, 200];
export const PLACE_MONEY = [500, 350, 280, 240, 210, 180, 160, 140, 120, 100];
export const KILL_POINTS = 150;
export const KILL_MONEY = 20;

const COUNTDOWN = 3;
const HEAR = 13; // caselle: oltre, i suoni degli altri non si sentono
const RUSH_MS = 9; // millisecondi di calcolo per fotogramma quando la partita finisce di corsa
const PODIUM = ['#ffd23f', '#dfe6f0', '#e0904a']; // oro, argento e bronzo nella classifica

// Ayo e nove avversari a caso tra tutti i personaggi (anche quelli da sbloccare).
export function pickRoster() {
  const others = getCharacters().map((c) => c.id);
  Phaser.Utils.Array.Shuffle(others);
  return [AYO_ID, ...others.slice(0, PLAYERS - 1)];
}

export class AyoRoyaleScene extends Phaser.Scene {
  constructor(key = 'AyoRoyale') {
    super(key);
  }

  // ------------------------------------------------------------------ cosa cambia da una modalità all'altra

  get modeId() {
    return SURVIVAL;
  }

  pickIds() {
    return pickRoster();
  }

  makeMap() {
    return generateMap(this.seed);
  }

  // Bravura del computer: dall'Aura del personaggio (DOTI), un po' a caso.
  makeMatch(map) {
    const roster = this.ids.map((id) => ({
      id,
      name: characterName(id),
      isPlayer: id === AYO_ID,
      kit: this.kitOf(id),
      skill: Math.max(0.3, Math.min(0.85, (statValues(id, 'traits').aura - 60) / 80 + 0.3 + Math.random() * 0.15)),
    }));
    return new Match({ map, roster, seed: this.seed + 1, on: (type, data) => this.onEvent(type, data) });
  }

  // Ayo ha i punti in più degli handshake.
  kitOf(id) {
    return id === AYO_ID ? boostKit(kitFor(id), ayoGroupBonus('battle')) : kitFor(id);
  }

  makeHud() {
    return new Hud(this.stage);
  }

  viewOptions() {
    return {};
  }

  introText() {
    return `${PLAYERS} giocatori, una mappa che si restringe: vince l'ultimo che resta`;
  }

  // Quanto è larga l'inquadratura mentre si gioca.
  get playZoom() {
    return 1;
  }

  // Dove guarda la telecamera: { x, z }.
  get focus() {
    return this.viewer;
  }

  // Quanto in fretta ci arriva.
  get cameraSpeed() {
    return 7;
  }

  // La partita è ferma (si sta scegliendo un potenziamento).
  get frozen() {
    return false;
  }

  // ------------------------------------------------------------------ preparazione

  init(data) {
    this.minigameId = data?.minigameId ?? this.modeId;
    this.ids = data?.ids ?? this.pickIds();
    this.models = data?.models ?? null;
    this.seed = data?.seed ?? Math.floor(Math.random() * 1e9);
    if (data) data.models = null; // i modelli valgono per una partita sola
  }

  create() {
    // Phaser riusa la stessa scena: niente resta dalla partita prima
    this.arena = null;
    this.stage = null;
    this.cameras.main.setBackgroundColor(COLORS.ink);
    if (!isThreeLoaded() || !this.models) {
      const { width, height } = this.scale;
      const bar = createProgressBar(this, width / 2, Math.round(height / 2), Math.min(240, width - 64));
      loadKartModels(this.ids, (v) => bar.set(v))
        .then((models) => this.sys.isActive() && this.scene.restart({ minigameId: this.minigameId, ids: this.ids, seed: this.seed, models }))
        .catch(() => bar.fail('Errore nel caricamento'));
      return;
    }
    // un seme diverso da quello della mappa: con lo stesso, disposizione e scenario uscivano sempre in coppia
    const r = makeRng(this.seed + 7919);
    const map = this.makeMap();
    this.theme = pickTheme(r);
    this.mapName = `${map.layout.name}, ${this.theme.name}`;
    const equipped = getEquipped();
    this.effects = null; // onEvent non fa niente finché non è pronto tutto
    this.match = this.makeMatch(map);
    this.me = this.match.player;
    this.viewer = this.me; // chi segue la telecamera (dopo l'eliminazione, chi ci ha eliminato)

    this.stage = new Stage({
      canvas: getRenderer(getThree()).domElement,
      on: {
        attack: (aim) => this.act(aim, false),
        super: (aim) => this.act(aim, true),
        resize: () => this.arena?.resize(this.stage.W, this.stage.H),
        key: (code) => this.key(code),
        ...(this.swap && { swap: () => this.swap() }),
        ...(this.goHome && { home: () => this.goHome() }),
      },
    });
    this.stage.superReady = () => this.me.charge >= 1;
    this.arena = new Arena({ map, theme: this.theme, width: this.stage.W, height: this.stage.H });
    this.effects = new Effects(this.arena);
    this.faces = new Map();
    this.views = this.match.fighters.map((f) => {
      const face = this.textures.get(faceTexture(this, f.id, f.id === AYO_ID ? equipped : null)).getSourceImage();
      this.faces.set(f, face);
      // le versioni speciali di Ayo col loro modello 3D (robot, baby) tengono i loro colori
      return new FighterView(this.arena, f, { vrm: this.models.get(f.id) ?? null, face, plain: f.id === AYO_ID && Boolean(ayoSpecial()?.model), ...this.viewOptions(f) });
    });
    this.hud = this.makeHud();
    this.state = 'intro';
    this.warm = -1; // vedi warmUp
    this.wantsStart = false;
    this.stateTime = 0;
    this.paused = false;
    this.panel = null;
    this.finishing = false;
    this.music = null;
    this.lastFrame = 0;
    this.cloudWarned = false;
    this.arena.zoom = 1.9;
    this.arena.follow(this.me.x, this.me.z, 0, true);
    this.pauseButton = this.stage.add({ tag: 'button', className: 'corner', text: 'II', onClick: () => this.pause() });
    this.placeCorner();
    this.showIntro();
    this.setupSystem();
    enterScene(this);
  }

  // ------------------------------------------------------------------ inizio

  showIntro() {
    const turned = this.stage.rotated;
    this.panel = this.stage.add({
      className: 'veil clear',
      onClick: () => this.startCountdown(),
      children: [{
        className: 'box',
        children: [
          turned && { className: 'phone' },
          { tag: 'h2', className: 'gold map', text: this.match.map.layout.name },
          { tag: 'h2', className: 'gold map place', text: this.theme.name },
          { tag: 'p', className: 'light', text: this.introText() },
          { tag: 'p', className: 'light blink', text: turned ? 'Gira il telefono e tocca per iniziare' : 'Tocca per iniziare' },
        ],
      }],
    });
  }

  // Nei primi fotogrammi, durante la schermata iniziale, si disegna ogni personaggio (e ogni tipo di colpo) una
  // volta sotto il pavimento: immagini e shader arrivano alla scheda grafica adesso e non a metà partita.
  warmUp() {
    const { x, z } = this.arena.look;
    if (this.warm < 0) this.coolDown = this.warmEffects(x, z);
    else {
      this.coolDown?.();
      this.coolDown = null;
      const { root, ghost } = this.views[this.warm];
      ghost?.set(0.5); // anche Ayo trasparente (nei cespugli); al fotogramma dopo torna normale
      root.visible = true;
      root.position.set(x, -4, z);
    }
    this.warm++;
  }

  warmEffects(x, z) {
    return this.effects.warmUp(this.match.fighters.map((f) => f.kit), x, z);
  }

  closePanel() {
    this.panel?.remove();
    this.panel = null;
  }

  startCountdown() {
    if (this.state !== 'intro') return;
    if (this.warm < this.views.length) {
      this.wantsStart = true; // parte appena è tutto pronto
      return;
    }
    this.closePanel();
    this.setState('countdown');
    this.beeps = COUNTDOWN + 1;
  }

  setState(state) {
    this.state = state;
    this.stateTime = 0;
  }

  // ------------------------------------------------------------------ comandi

  key(code) {
    if (code === 'Escape' || code === 'KeyP') {
      if (this.paused) this.resume();
      else this.pause();
    }
    if (code === 'Space') {
      if (this.state === 'intro') this.startCountdown();
      else if (this.stage.enabled) this.act({ auto: true }, true);
    }
  }

  // Il joystick muove il personaggio.
  drive(m) {
    this.me.moveX = m.x;
    this.me.moveZ = m.z;
  }

  // Direzione e distanza di una mira { dir, power } o { point } (mouse).
  resolve(aim, spec) {
    if (aim.point) {
      const g = this.arena.ground(aim.point.x, aim.point.y);
      return { dir: Math.atan2(g.z - this.me.z, g.x - this.me.x), dist: Math.hypot(g.x - this.me.x, g.z - this.me.z) };
    }
    return { dir: aim.dir, dist: Math.max(1, aim.power * (spec.range ?? 1)) };
  }

  act(aim, isSuper) {
    const { match, me } = this;
    if (this.state !== 'play' || this.paused || !me.alive) return;
    const spec = isSuper ? me.kit.super : me.kit.attack;
    if (isSuper) {
      // tocco veloce: il nemico più vicino; senza nessuno a tiro la Super resta carica (anche la katana mirata a vuoto)
      const at = aim.auto ? match.superAim(me) : this.resolve(aim, spec);
      if (!(at && match.useSuper(me, at.dir, at.dist)) && match.canSuper(me)) {
        this.hud.message('NESSUNO A TIRO', COLORS.white, 0.8, 'La Super resta carica');
        playSfx('tick');
      }
      return;
    }
    // l'attacco: il più vicino, o dritto davanti se non c'è nessuno
    const at = aim.auto ? match.autoAim(me, spec) ?? { dir: me.dir, dist: spec.range } : this.resolve(aim, spec);
    if (!match.attack(me, at.dir, at.dist) && me.ammo < 1) playSfx('tick');
  }

  // ------------------------------------------------------------------ cosa succede nella partita

  near(o, d = HEAR) {
    return Math.hypot(o.x - this.viewer.x, o.z - this.viewer.z) < d;
  }

  sfx(name, o) {
    if (!o || this.near(o)) playSfx(name);
  }

  onEvent(type, e) {
    const { effects, hud } = this;
    if (!effects) return;
    switch (type) {
      case 'shot':
        effects.addShot(e.shot);
        if (!e.silent) this.sfx(e.shot.kind === 'fireball' ? 'spike' : 'throwBall', e.shot);
        break;
      case 'lob':
        effects.addLob(e.lob);
        this.sfx('throwBall', e.lob.owner);
        break;
      case 'shotEnd':
        effects.spark(e.x, e.z, e.kind);
        break;
      case 'bounce':
        effects.spark(e.shot.x, e.shot.z, e.shot.kind, 4);
        this.sfx('ball', e.shot);
        break;
      case 'explode':
        effects.explode(e.x, e.z, e.kind, blastR(e.spec.area));
        this.sfx('explosion', e);
        if (this.near(e, 8)) this.arena.shake = 0.5;
        break;
      case 'puddle':
        effects.addPuddle(e.puddle);
        break;
      case 'cone':
        effects.cone(e.f, e.spec, e.dir);
        this.sfx(e.spec.kind === 'flash' ? 'flash' : 'whoosh', e.f);
        break;
      case 'pulse':
        effects.pulse(e.f, e.spec);
        this.sfx('spike', e.f);
        if (this.near(e.f, 7)) this.arena.shake = 0.5;
        break;
      case 'heal':
        effects.heal(e.f);
        this.sfx('powerup', e.f);
        break;
      case 'dash':
        this.sfx('boost', e.f);
        break;
      case 'slash':
        effects.slash(e);
        this.sfx('slash', e.f);
        if (e.last && this.near(e.f, 7)) this.arena.shake = 0.4;
        break;
      case 'super':
        if (e.f.isPlayer) hud.message(e.spec.name.toUpperCase(), COLORS.gold, 1);
        break;
      case 'superReady':
        if (e.f.isPlayer) {
          hud.superPop = 1;
          playSfx('superReady');
        }
        break;
      case 'hit':
        this.onHit(e);
        break;
      case 'crateHit':
        effects.debris(e.crate.x, e.crate.z, '#c98a45', 4);
        this.sfx('crack', e.crate);
        if (e.by === this.me) hud.damage(e.crate, e.dmg, COLORS.white);
        break;
      case 'crateBroken':
        effects.debris(e.crate.x, e.crate.z, '#c98a45', 16);
        this.sfx('break', e.crate);
        break;
      case 'cube':
        this.arena.particles.burst(e.f.x, 1, e.f.z, [[1.2, 0.35, 1.8], [1, 1, 1]], 12, 4, 0.5, 0.3);
        if (e.f.isPlayer) playSfx('cube');
        break;
      case 'wallBroken':
        this.arena.breakTile(e.index);
        effects.debris(e.x, e.z, css(e.type === T.BUSH ? this.theme.bush[1] : this.theme.walls[e.type === T.WALL2 ? 1 : 0][1]), e.type === T.BUSH ? 5 : 9);
        break;
      case 'death':
        this.onDeath(e);
        break;
      default:
    }
  }

  onHit({ f, by, dmg, cloud }) {
    const { hud, me, effects } = this;
    if (f === me) {
      hud.damage(f, dmg, cloud ? '#ff9ae0' : '#ff6a75');
      hud.hurt = 1;
      this.arena.shake = Math.max(this.arena.shake, 0.22);
      playSfx(cloud ? 'pat' : 'hit');
    } else if (by === me) {
      hud.damage(f, dmg, COLORS.gold);
      playSfx('hitEnemy');
    }
    if (!cloud && this.match.canSee(this.viewer, f)) effects.spark(f.x, f.z, 'star', 5);
  }

  onDeath({ f, by }) {
    const { hud, me } = this;
    this.effects.poof(f.x, f.z);
    this.sfx('explosion', f);
    hud.kill(by, f);
    if (by === me) {
      hud.message('ELIMINATO!', COLORS.gold, 1.4, f.name);
      playSfx('elimination');
    }
    if (f === me) {
      // da qui si guarda chi ci ha eliminato
      this.viewer = by ?? this.match.fighters.find((o) => o.alive) ?? me;
      this.lose(by);
    } else if (f === this.viewer) this.viewer = by ?? this.match.fighters.find((o) => o.alive) ?? me;
  }

  lose(by) {
    this.setState('dead');
    this.stage.enabled = false;
    this.stage.release();
    this.effects.hideAim();
    this.music?.stop(0.6);
    playSfx('gameover');
    this.hud.message('ELIMINATO', '#ff6a75', 1.6, by ? `da ${by.name}` : 'dalla nube di lacca');
  }

  win() {
    this.setState('won');
    this.me.moveX = this.me.moveZ = 0; // si ferma a esultare
    this.stage.enabled = false;
    this.stage.release();
    this.effects.hideAim();
    this.views[this.me.index].cheer = true;
    this.music?.stop(0.6);
    playSfx('oneup');
    this.hud.message('VITTORIA AYOREALE!', COLORS.gold, 2.4);
  }

  // Pannello di fine: posizione e numeri. Chi è stato eliminato può restare a guardare.
  showEnd() {
    const { me, match } = this;
    if (this.panel || this.finishing) return;
    this.pauseButton.style.display = 'none';
    this.watchButton?.remove();
    this.watchButton = null;
    const won = me.place === 1;
    const stat = (value, label) => ({ text: String(value), children: [{ tag: 'span', text: label }] });
    this.panel = this.stage.add({
      className: 'veil',
      children: [{
        className: 'box',
        children: [
          { tag: 'h2', className: won ? 'gold' : '', text: won ? 'SEI L\'ULTIMO RIMASTO!' : `${me.place}° POSTO` },
          { className: 'stats', children: [stat(me.kills, 'ELIMINATI'), stat(Math.round(me.damage), 'DANNI'), stat(me.cubes, 'CUBI')] },
          {
            className: 'row',
            children: [
              !match.over && { tag: 'button', text: 'Guarda', onClick: () => this.watch() },
              { tag: 'button', className: 'green', text: 'Continua', onClick: () => this.endMatch() },
            ],
          },
        ],
      }],
    });
  }

  watch() {
    this.closePanel();
    this.watching = true;
    this.watchButton = this.stage.add({ tag: 'button', className: 'corner green', text: 'Continua', onClick: () => this.endMatch() });
    this.placeCorner();
  }

  // "Continua": prima dei Risultati c'è la classifica dei dieci. Se gli altri stanno ancora giocando, il resto
  // della partita si gioca di corsa senza disegnarlo (stato 'ending', vedi rush), così si sa chi ha vinto.
  endMatch() {
    if (this.state === 'ending' || this.state === 'standings') return;
    this.closePanel();
    this.watchButton?.remove();
    this.watchButton = null;
    if (this.match.over) {
      this.showStandings();
      return;
    }
    this.setState('ending');
    this.match.on = () => {}; // niente effetti né suoni
    this.panel = this.stage.add({ className: 'veil dark', children: [{ tag: 'p', className: 'light', text: 'Gli altri finiscono la partita...' }] });
  }

  // Un pezzo della partita accelerata: pochi millisecondi per fotogramma, così il telefono non si blocca.
  rush() {
    const { match } = this;
    const until = performance.now() + RUSH_MS;
    while (!match.over && performance.now() < until) match.step(1 / 60);
    if (match.over) this.showStandings();
  }

  // Classifica dei dieci: posizione, faccia, nome ed eliminazioni. Dietro si vede chi ha vinto che esulta.
  showStandings() {
    if (this.state === 'standings') return;
    this.setState('standings');
    this.closePanel();
    this.watchButton?.remove();
    this.watchButton = null;
    this.pauseButton.style.display = 'none';
    const list = [...this.match.fighters].sort((a, b) => a.place - b.place);
    const [winner] = list;
    if (winner.alive) {
      winner.moveX = winner.moveZ = 0;
      this.viewer = winner;
      this.views[winner.index].cheer = true;
    }
    this.music?.stop(0.2);
    this.music = playMusic('kartStandings');
    this.panel = this.stage.add({
      className: 'veil dark',
      children: [{
        className: 'standings',
        children: [
          { tag: 'h2', className: 'gold', text: 'CLASSIFICA' },
          {
            tag: 'ol',
            children: list.map((f, i) => ({
              tag: 'li',
              className: f === this.me ? 'me' : '',
              children: [
                { tag: 'b', text: String(i + 1), style: { color: PODIUM[i] ?? COLORS.white } },
                { tag: 'canvas', image: this.faces.get(f) },
                { tag: 'span', className: 'name', text: f.name },
                { tag: 'span', className: 'kills', text: `${f.kills} elim.` },
              ],
            })),
          },
          { tag: 'button', className: 'green', text: 'Continua', onClick: () => this.finish() },
        ],
      }],
    });
  }

  finish() {
    if (this.finishing) return;
    this.finishing = true;
    const { me, match } = this;
    const place = me.place || 1;
    goTo(this, 'Results', {
      minigameId: this.minigameId,
      score: PLACE_POINTS[place - 1] + me.kills * KILL_POINTS + Math.floor(me.damage / 100),
      stats: {
        position: place,
        players: PLAYERS,
        kills: me.kills,
        damage: Math.round(me.damage),
        cubes: me.cubes,
        won: place === 1,
        survivedMs: Math.round((me.alive ? match.time : me.deathTime) * 1000),
        map: this.mapName,
      },
    });
  }

  // ------------------------------------------------------------------ ciclo

  update() {
    if (!this.arena) return;
    const now = performance.now();
    const ms = this.lastFrame ? now - this.lastFrame : 16;
    this.lastFrame = now;
    if (this.paused) return;
    const dt = Math.min(ms, 60) / 1000;
    if (this.state === 'ending') {
      this.rush();
      return;
    }
    if (this.state === 'play') this.arena.adapt(ms);
    this.stateTime += dt;
    const { match, me, stage, arena, effects } = this;

    if (this.state === 'countdown') {
      const left = Math.ceil(COUNTDOWN - this.stateTime);
      if (left < this.beeps && left > 0) {
        this.beeps = left;
        playSfx('kartBeep');
      }
      if (this.stateTime >= COUNTDOWN) this.go();
    }
    if (this.state === 'play') {
      this.drive(stage.readMove());
      this.showAim();
    }
    if (this.state !== 'intro' && this.state !== 'countdown' && !this.frozen) {
      match.update(dt);
      this.afterStep(dt);
    }

    // telecamera: larga all'inizio, poi vicina ad Ayo
    const zoom = this.state === 'intro' ? 1.9 : this.playZoom;
    arena.zoom += (zoom - arena.zoom) * Math.min(1, dt * 2.2);
    const v = this.viewer;
    arena.follow(this.focus.x, this.focus.z, dt, false, this.cameraSpeed);
    const inBush = v.alive && v.inBush;
    this.reveal = (this.reveal ?? 0) + ((inBush ? 2.4 : 0) - (this.reveal ?? 0)) * Math.min(1, dt * 12);
    arena.setReveal(v.x, v.z, this.reveal);
    for (const view of this.views) view.update(dt, match.canSee(v, view.f), view.f.isPlayer && match.isHidden(view.f));
    effects.blades(this.views);
    if (this.warm < this.views.length) this.warmUp();
    else if (this.wantsStart) this.startCountdown();
    effects.update(dt, match);
    this.world?.update(dt, me); // torri e castelli della Battaglia a Squadre
    arena.update(dt, match);
    this.teamWatch?.shoot(); // gli schermetti della Battaglia a Squadre
    arena.render();
    this.teamWatch?.render();
    this.hud.draw(dt, {
      match, me: this.me, viewer: v, arena, faces: this.faces, world: this.world,
      playing: this.state === 'play' || this.state === 'countdown',
      hideTop: this.state === 'intro',
      countdown: this.state === 'countdown' ? Math.max(0.01, COUNTDOWN - this.stateTime) : 0,
    });
  }

  // Dopo ogni passo della partita: vittoria, nube e pannello di fine.
  afterStep(dt) {
    const { match } = this;
    if (this.state === 'play' && match.over) this.win();
    if (!this.cloudWarned && !match.over && match.time > ZONE.start) {
      this.cloudWarned = true;
      this.hud.message('LA NUBE SI STRINGE!', '#ff9ae0', 2, 'Resta fuori dalla lacca');
      playSfx('spray');
    }
    if (this.state === 'won' && this.stateTime > 2.4) this.showEnd();
    if (this.state === 'dead') {
      if (this.stateTime > 1.8 && !this.watching) this.showEnd();
      // finita anche per gli altri: classifica
      if (this.watching && match.over) {
        this.overTime = (this.overTime ?? 0) + dt;
        if (this.overTime > 1.5) this.showStandings();
      }
    }
  }

  go() {
    this.setState('play');
    this.stage.enabled = true;
    this.hud.message('VIA!', COLORS.grassLight, 0.9);
    playSfx('kartGo');
    this.music = playMusic('royale');
  }

  showAim() {
    const { me, match, stage, effects } = this;
    const aim = stage.readAim();
    if (!aim) {
      effects.hideAim();
      return;
    }
    const spec = aim.isSuper ? me.kit.super : me.kit.attack;
    // tenendo premuta la Super si vede già verso chi partirà
    const at = aim.auto ? match.superAim(me) : this.resolve(aim, spec);
    if (!at) {
      effects.hideAim();
      return;
    }
    const { dir, dist } = at;
    effects.showAim(match, me, spec, dir, dist, aim.isSuper, aim.isSuper ? me.charge >= 1 : me.ammo >= 1);
  }

  // ------------------------------------------------------------------ pausa e sistema

  placeCorner() {
    const { safe } = this.stage;
    for (const b of [this.pauseButton, this.watchButton]) {
      if (b) Object.assign(b.style, { left: `${Math.max(safe.left, 12)}px`, top: `${Math.max(safe.top, 8)}px` });
    }
  }

  pause() {
    if (this.paused || !['play', 'countdown'].includes(this.state)) return;
    this.paused = true;
    this.stage.release();
    this.music?.stop(0.2);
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
    if (this.state === 'play') this.music = playMusic('royale');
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
    this.watching = false;
    this.watchButton = null;
    this.overTime = 0;
    this.reveal = 0;
    this.game.events.on(Phaser.Core.Events.HIDDEN, onHidden);
    this.game.events.on(Phaser.Core.Events.BLUR, onHidden);
    this.events.once('shutdown', () => {
      this.game.events.off(Phaser.Core.Events.HIDDEN, onHidden);
      this.game.events.off(Phaser.Core.Events.BLUR, onHidden);
      this.music?.stop(0.2);
      this.effects.dispose();
      this.views.forEach((v) => v.dispose());
      this.arena.destroy();
      this.stage.destroy();
      this.arena = this.effects = this.stage = null;
    });
  }
}
