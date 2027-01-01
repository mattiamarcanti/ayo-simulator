// Ayo Battle, Doppia Sopravvivenza: Ayo e un compagno contro ondate di nemici. È la stessa partita della
// Sopravvivenza (AyoRoyaleScene) con altre regole (survival.js), altre scritte (survivalHud.js), i boss (bossView.js), i
// veicoli (vehicleScene.js) e la scelta dei potenziamenti tra un'ondata e l'altra.
import { playMusic } from '../../audio/music.js';
import { playSfx } from '../../audio/sfx.js';
import { AYO_ID, characterName, getCharacters } from '../../characters.js';
import { chemistryWith } from '../../chemistry.js';
import { COLORS } from '../../config.js';
import { ownsCharacter } from '../../save.js';
import { goTo } from '../../scenes/nav.js';
import { AyoRoyaleScene } from './AyoRoyaleScene.js';
import { UPGRADE_FRAME, createRoyaleTextures } from './art.js';
import { levelOf } from './levels.js';
import { generateMap } from './map.js';
import { BOSS_POINTS, DOUBLE, FOE_POINTS, WAVE_POINTS } from './modes.js';
import { ARENA, HEROES, SLOTS, SurvivalMatch } from './survival.js';
import { CALL_R, SurvivalHud } from './survivalHud.js';
import { callVehicle, createVehicles, stepVehicles, vehicleEvent, warmVehicles } from './vehicleScene.js';

const MAX_CRATES = 8;
const MATE = '#6af08a';
const CHOOSE_WAIT = 600; // ms: le carte compaiono sotto ai pollici, i tocchi di chi sta ancora giocando non contano

const GLIDE = 0.35; // secondi in cui, dopo il cambio, la telecamera corre verso l'altro

// I compagni possibili sono solo quelli che hanno intesa con Ayo (richiesta dell'autore), sbloccati o no.
export const friends = () => {
  const ids = chemistryWith(AYO_ID);
  return getCharacters().map((c) => c.id).filter((id) => ids.includes(id));
};

// Quelli con cui si può giocare adesso: gli sbloccati. Chi non ne ha ancora nessuno ha in prestito il primo: se no all'inizio
// del gioco la modalità sarebbe chiusa.
export const mates = () => {
  const list = friends();
  const owned = list.filter(ownsCharacter);
  return owned.length ? owned : list.slice(0, 1);
};

// Tutti gli altri sono i nemici.
export function pickFoes() {
  const ids = friends();
  return Phaser.Utils.Array.Shuffle(getCharacters().map((c) => c.id).filter((id) => !ids.includes(id))).slice(0, SLOTS);
}

export class DoubleScene extends AyoRoyaleScene {
  constructor() {
    super('AyoDouble');
  }

  get modeId() {
    return DOUBLE;
  }

  pickIds() {
    const [mate] = mates();
    return [AYO_ID, mate, ...pickFoes()];
  }

  makeMap() {
    const map = generateMap(this.seed);
    const inside = (c) => c.x > ARENA.x0 + 1 && c.x < ARENA.x1 - 1 && c.z > ARENA.z0 + 1 && c.z < ARENA.z1 - 1;
    map.crates = map.crates.filter(inside).slice(0, MAX_CRATES);
    return map;
  }

  makeMatch(map) {
    const roster = this.ids.map((id, i) => ({ id, name: characterName(id), isPlayer: i < HEROES, kit: this.kitOf(id), skill: 0.65 }));
    return new SurvivalMatch({ map, roster, seed: this.seed + 1, on: (type, data) => this.onEvent(type, data) });
  }

  makeHud() {
    return new SurvivalHud(this.stage);
  }

  viewOptions(f) {
    return f.index === 1 ? { color: MATE } : {};
  }

  introText() {
    return `Tu e ${characterName(this.ids[1])} contro le ondate. CAMBIO passa da uno all'altro.`;
  }

  get playZoom() {
    return 1.12;
  }

  get frozen() {
    return this.match.phase === 'choose';
  }

  // Al cambio la telecamera arriva sull'altro in un attimo.
  get cameraSpeed() {
    return this.match.time - this.switchedAt < GLIDE ? 16 : super.cameraSpeed;
  }

  create() {
    createRoyaleTextures(this);
    this.switchedAt = -9;
    super.create();
    if (!this.arena) return; // sta ancora caricando
    createVehicles(this);
    this.stage.homeR = CALL_R; // il pulsante del veicolo sta dove nella Battaglia a Squadre c'è BASE
    this.stage.homeReady = () => this.me.alive && this.me.ticket && !this.me.calling;
    this.updateArrows();
  }

  // Anche le macchine e i loro colpi si disegnano una volta durante la schermata iniziale.
  warmEffects(x, z) {
    return warmVehicles(this, x, z);
  }

  friendColor() {
    return MATE;
  }

  go() {
    super.go();
    this.match.begin();
  }

  // ------------------------------------------------------------------ CAMBIO

  swap() {
    if (this.state !== 'play' || this.paused || this.frozen) return;
    if (!this.match.switchHero()) playSfx('tick');
  }

  // Appena cambiato, chi si prende continua da solo quello che stava facendo finché non si tocca il joystick: così non si
  // ferma mai. Se il pollice era già giù, risponde subito.
  drive(m) {
    if (this.match.pilot > 0) {
      if (!m.x && !m.z) return;
      this.match.takeControl();
    }
    super.drive(m);
  }

  // Veicolo: il pulsante verde.
  goHome() {
    if (!this.frozen) callVehicle(this);
  }

  // Su un veicolo la mira va da sola sul bersaglio più vicino a dove si sta mirando (assist in vehicles.js).
  resolve(aim, spec) {
    const at = super.resolve(aim, spec);
    return (this.me.boss && this.match.assist(this.me, spec, at)) || at;
  }

  key(code) {
    if (code === 'KeyQ' || code === 'KeyE') this.swap();
    if (code === 'KeyB') this.goHome();
    const n = ['Digit1', 'Digit2', 'Digit3'].indexOf(code);
    if (n >= 0 && this.frozen && !this.paused && this.match.options[n]) this.choose(this.match.options[n]);
    super.key(code);
  }

  // La freccia a terra ce l'ha solo chi si controlla.
  updateArrows() {
    for (const f of this.match.heroes) {
      const { arrow } = this.views[f.index];
      if (arrow) arrow.visible = f === this.match.player;
    }
  }

  // ------------------------------------------------------------------ cosa succede nella partita

  onEvent(type, e) {
    const { effects, hud, match } = this;
    if (!effects || vehicleEvent(this, type, e)) return;
    switch (type) {
      case 'wave':
        if (e.boss) {
          hud.message(`ONDATA ${e.n}: BOSS!`, '#ff6a75', 2.6, 'Sta arrivando qualcosa di grosso');
          playSfx('alarm');
        } else {
          hud.message(`ONDATA ${e.n}`, COLORS.gold, 2.2, e.n === 1 ? 'Arrivano da tutti i lati' : null);
          playSfx('superReady');
        }
        return;
      case 'incoming':
        if (!e.f.boss) return;
        hud.message(e.f.boss.name.toUpperCase(), COLORS.gold, 2.4, `${e.f.name} arriva ${e.f.boss.title}`);
        playSfx('explosion');
        return;
      case 'enter':
        this.views[e.f.index].ride(e.f.boss ? this.machines.get(e.f.boss.id) : null);
        effects.emerge(e.f.x, e.f.z, e.f.big);
        this.sfx('spray', e.f);
        if (e.f.boss) this.arena.shake = 0.6;
        return;
      case 'cleared':
        hud.message(`ONDATA ${e.n} SUPERATA!`, COLORS.grassLight, 1.4);
        playSfx('oneup');
        return;
      case 'choose':
        this.showChoose();
        return;
      case 'switch':
        // il joystick resta com'è: chi si prende parte subito. Solo la mira si lascia, così la Super non parte per sbaglio
        this.me = this.viewer = e.f;
        this.switchedAt = match.time;
        this.buildBeat = Math.floor(e.f.calling?.time ?? -1);
        this.stage.dropAim();
        effects.spark(e.f.x, e.f.z, 'star', 9);
        hud.swapPop = 1;
        this.updateArrows();
        playSfx('swipe');
        return;
      case 'maxLevel':
        hud.message('LIVELLO MASSIMO!', '#c58cff', 2);
        return;
      case 'down':
        effects.poof(e.f.x, e.f.z);
        this.arena.shake = 0.5;
        playSfx('gameover');
        // se è caduto anche l'altro ci pensa 'end'
        if (match.heroes.some((h) => h.alive)) hud.message(`${e.f.name.toUpperCase()} È A TERRA!`, '#ff6a75', 2.2, 'Resta lì vicino per la rianimazione');
        return;
      case 'revived':
        effects.heal(e.f);
        hud.message('DI NUOVO IN PIEDI!', COLORS.grassLight, 1.3, e.f.name);
        playSfx('powerup');
        return;
      case 'bossDown':
        this.views[e.f.index].ride(null);
        effects.debris(e.f.x, e.f.z, '#8b98ae', 26);
        effects.explode(e.f.x, e.f.z, 'petard', 3);
        this.arena.shake = 0.8;
        hud.message('BOSS DISTRUTTO!', COLORS.gold, 2, 'Raccogli i Cubi Potenza');
        playSfx('elimination');
        return;
      case 'end':
        this.lose();
        return;
      case 'super':
        if (e.f.hero || e.f.boss) hud.message(e.spec.name.toUpperCase(), e.f.hero ? COLORS.gold : '#ff6a75', 1);
        if (e.f.boss) this.views[e.f.index].superTime = 0;
        return;
      case 'superReady':
        if (!e.f.hero) return;
        if (e.f === this.me) hud.superPop = 1;
        else hud.swapPop = 1;
        playSfx('superReady');
        return;
      default:
        super.onEvent(type, e);
    }
  }

  onHit(e) {
    super.onHit(e);
    // quello che fa e subisce il compagno, più discreto
    if (e.f === this.match.mate) this.hud.damage(e.f, e.dmg, '#ff9aa4');
    else if (e.by === this.match.mate) this.hud.damage(e.f, e.dmg, COLORS.white);
  }

  onDeath({ f, by }) {
    this.effects.poof(f.x, f.z);
    this.sfx('explosion', f);
    if (by === this.me && !f.boss) playSfx('cube');
  }

  lose() {
    this.setState('dead');
    this.stage.enabled = false;
    this.stage.release();
    this.effects.hideAim();
    this.music?.stop(0.6);
    playSfx('gameover');
    this.hud.message('SIETE A TERRA!', '#ff6a75', 1.8);
  }

  afterStep(dt) {
    stepVehicles(this, dt);
    if (this.state === 'dead' && this.stateTime > 1.8) this.showEnd();
  }

  // ------------------------------------------------------------------ pannelli

  showChoose() {
    this.stage.dropAim(); // chi tiene il joystick riparte appena scelto
    this.stage.enabled = false;
    this.effects.hideAim();
    const sheet = this.textures.get('royale:upgrades').getSourceImage();
    const icon = (i) => {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = UPGRADE_FRAME;
      canvas.getContext('2d').drawImage(sheet, -i * UPGRADE_FRAME, 0);
      return canvas;
    };
    const { levels } = this.match;
    this.chooseAt = performance.now() + CHOOSE_WAIT;
    this.closePanel();
    this.panel = this.stage.add({
      className: 'veil',
      children: [{
        className: 'choose',
        children: [
          { tag: 'h2', className: 'gold', text: 'SCEGLI UN POTENZIAMENTO' },
          {
            className: 'cards',
            children: this.match.options.map((u) => ({
              tag: 'button',
              onClick: () => this.choose(u),
              children: [
                { tag: 'canvas', image: icon(u.icon) },
                { tag: 'b', text: u.name },
                { tag: 'span', text: u.text },
                levels[u.id] > 0 && { tag: 'i', text: `Già preso: ${levels[u.id]}` },
              ],
            })),
          },
        ],
      }],
    });
  }

  choose(upgrade) {
    if (!this.frozen || this.paused || performance.now() < this.chooseAt) return;
    this.closePanel();
    this.stage.enabled = true;
    this.lastFrame = 0;
    playSfx('powerup');
    this.match.choose(upgrade.id);
  }

  // In pausa mentre si sceglie: al ritorno si ritrovano le stesse carte.
  pause() {
    if (this.frozen && !this.paused && this.state === 'play') this.closePanel();
    super.pause();
  }

  resume() {
    super.resume();
    if (!this.paused && this.frozen) this.showChoose();
  }

  showEnd() {
    const { match } = this;
    if (this.panel || this.finishing) return;
    this.pauseButton.style.display = 'none';
    this.music?.stop(0.2);
    this.music = playMusic('kartStandings');
    const stat = (value, label) => ({ text: String(value), children: [{ tag: 'span', text: label }] });
    this.panel = this.stage.add({
      className: 'veil',
      children: [{
        className: 'box',
        children: [
          { tag: 'h2', className: match.cleared ? 'gold' : '', text: match.cleared === 1 ? '1 ONDATA SUPERATA' : `${match.cleared} ONDATE SUPERATE` },
          { className: 'stats', children: [stat(match.kills, 'ELIMINATI'), stat(match.bossKills, 'BOSS'), stat(match.revives, 'RIANIMATI'), stat(levelOf(match.player), 'LIVELLO')] },
          { className: 'row', children: [{ tag: 'button', className: 'green', text: 'Continua', onClick: () => this.finish() }] },
        ],
      }],
    });
  }

  finish() {
    if (this.finishing) return;
    this.finishing = true;
    const { match } = this;
    goTo(this, 'Results', {
      minigameId: this.minigameId,
      score: match.cleared * WAVE_POINTS + match.bossKills * BOSS_POINTS + match.kills * FOE_POINTS,
      stats: {
        mode: 'double',
        mate: this.ids[1],
        waves: match.cleared,
        bosses: match.bossKills,
        kills: match.kills,
        revives: match.revives,
        level: levelOf(match.player),
        vehicles: this.vehicles,
        damage: Math.round(match.heroes.reduce((n, f) => n + f.damage, 0)),
        survivedMs: Math.round(match.time * 1000),
        map: this.mapName,
      },
    });
  }
}
