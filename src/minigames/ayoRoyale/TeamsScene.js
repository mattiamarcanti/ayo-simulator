// Ayo Battle, Battaglia a Squadre: cinque contro cinque, vince chi distrugge il Palazzo degli altri. È la stessa partita della
// Sopravvivenza (AyoRoyaleScene) con altre regole (teams.js), un'altra mappa (teamMap.js), torri e castelli in 3D
// (teamView.js), altre scritte (teamHud.js) e i veicoli dei boss della Doppia Sopravvivenza (bossView.js).
import { playMusic } from '../../audio/music.js';
import { playSfx } from '../../audio/sfx.js';
import { AYO_ID, characterName, getCharacters, statValues } from '../../characters.js';
import { COLORS } from '../../config.js';
import { goTo } from '../../scenes/nav.js';
import { AyoRoyaleScene } from './AyoRoyaleScene.js';
import { BOSSES } from './bosses.js';
import { createMachines } from './bossView.js';
import { TEAMS, teamTotal } from './modes.js';
import { TeamHud } from './teamHud.js';
import { TEAM_SIZE, generateTeamMap } from './teamMap.js';
import { TEAM_COLORS, TeamWorld } from './teamView.js';
import { TeamWatch } from './teamWatch.js';
import { RECALL, TeamMatch, VEHICLE_CALL, levelOf } from './teams.js';
import { VehicleBuild } from './vehicleBuild.js';

const RED = '#ff6a75';
const COLUMNS = [['LIV.', 32], ['ELIM.', 40], ['MORTI', 44], ['ASSIST', 52]]; // tabella finale: titolo e larghezza
const EDGE = -0.12; // bravura in più per i compagni e in meno per gli avversari; sotto zero gli avversari sono più bravi (l'autore vinceva troppo spesso)
const SEE_DEATH = 1.3; // secondi in cui, eliminati, si guarda ancora dove è successo
const CANNON_KIT = { attack: { kind: 'cannonball' }, super: { kind: 'cannonball' } }; // da preparare prima della partita

// Ayo e quattro compagni a caso, poi i cinque avversari (tra tutti i personaggi, anche quelli da sbloccare).
export function pickTeams() {
  const others = getCharacters().map((c) => c.id);
  Phaser.Utils.Array.Shuffle(others);
  return [AYO_ID, ...others].slice(0, TEAM_SIZE * 2);
}

export class TeamsScene extends AyoRoyaleScene {
  constructor() {
    super('AyoTeams');
  }

  get modeId() {
    return TEAMS;
  }

  pickIds() {
    return pickTeams();
  }

  makeMap() {
    return generateTeamMap(this.seed);
  }

  // La bravura viene dall'Aura (DOTI), ma le due squadre sono tenute vicine: altrimenti deciderebbe il sorteggio.
  makeMatch(map) {
    const skill = (id) => Math.max(0.45, Math.min(0.75, (statValues(id, 'traits').aura - 60) / 160 + 0.42 + Math.random() * 0.12));
    const roster = this.ids.map((id, i) => ({
      id, name: characterName(id), isPlayer: i === 0, kit: this.kitOf(id), skill: skill(id) + (i < TEAM_SIZE ? EDGE : -EDGE),
    }));
    return new TeamMatch({ map, roster, seed: this.seed + 1, on: (type, data) => this.onEvent(type, data) });
  }

  makeHud() {
    return new TeamHud(this.stage);
  }

  // Maglie e anelli della squadra; Ayo resta in bianco, con l'anello azzurro chiaro.
  viewOptions(f) {
    if (f.isPlayer) return { color: '#5fe0ff', shirt: '#ffffff' };
    return { color: TEAM_COLORS[f.team], shirt: f.team ? '#ff4a55' : '#4a8dff' };
  }

  introText() {
    return 'Cinque contro cinque: abbattete le torri e distruggete il castello rosso, in alto';
  }

  get playZoom() {
    return 1.22;
  }

  // Eliminato: un attimo dov'era, poi la piazza del castello. A fine partita: il Palazzo caduto.
  get focus() {
    if (this.endFocus) return this.endFocus;
    if (this.me.waiting > 0 && this.match.time - this.me.deathTime < SEE_DEATH) return this.deathSpot ?? this.me;
    return this.me;
  }

  create() {
    this.endFocus = null;
    this.deathSpot = null;
    this.vehicles = 0;
    this.recallBeat = -1;
    this.toldShield = -9;
    this.finaleIn = 0; // secondi prima di annunciare la fase finale
    this.world = this.teamWatch = null;
    super.create();
    if (!this.arena) return; // sta ancora caricando
    this.effects.friendly = (owner) => owner.team === this.me.team;
    this.world = new TeamWorld(this.arena, this.match);
    this.teamWatch = this.hud.watch = new TeamWatch(this.arena, this.match, this.me);
    this.machines = createMachines();
    this.build = new VehicleBuild(this.arena, this.machines);
    this.stage.homeReady = () => this.match.canRecall(this.me) || Boolean(this.me.recall);
    this.stage.swapReady = () => this.me.alive && this.me.ticket && !this.me.calling;
    this.events.once('shutdown', () => {
      this.build.dispose();
      this.machines.forEach((m) => m.dispose());
      this.machines = this.build = this.world = this.teamWatch = null;
    });
  }

  // Anche i veicoli e i colpi delle torri si disegnano una volta durante la schermata iniziale.
  warmEffects(x, z) {
    const cool = this.effects.warmUp([...this.match.fighters.map((f) => f.kit), ...BOSSES.map((b) => b.kit), CANNON_KIT], x, z);
    for (const { group } of this.machines.values()) {
      group.visible = true;
      group.position.set(x, -9, z);
      this.arena.scene.add(group);
    }
    for (const o of this.build.preview) {
      o.position.set(x, -9, z);
      this.arena.scene.add(o);
    }
    return () => {
      cool();
      for (const o of this.build.preview) {
        o.removeFromParent();
        o.position.set(0, 0, 0);
      }
      for (const { group } of this.machines.values()) {
        group.removeFromParent();
        group.visible = false;
        group.position.set(0, 0, 0);
      }
    };
  }

  // ------------------------------------------------------------------ veicolo

  // Su un veicolo la mira va da sola sul bersaglio più vicino a dove si sta mirando (assist in teams.js).
  resolve(aim, spec) {
    const at = super.resolve(aim, spec);
    return (this.me.boss && this.match.assist(this.me, spec, at)) || at;
  }

  // Pulsante verde: il veicolo si monta attorno ad Ayo, dovunque sia.
  swap() {
    const { me, match } = this;
    if (this.state !== 'play' || this.paused || !me.ticket || me.calling || !me.alive) return;
    if (match.callVehicle(me)) return;
    this.hud.message('VEICOLI OCCUPATI', COLORS.white, 1.2, 'Aspetta il prossimo');
    playSfx('bump');
  }

  // Pulsante BASE (sul computer il tasto B): si torna al castello, dove la vita risale. Ritoccandolo si annulla.
  goHome() {
    const { me, match } = this;
    if (this.state !== 'play' || this.paused) return;
    if (me.recall) match.stopRecall(me, 'cancel');
    else match.startRecall(me);
  }

  key(code) {
    if (code === 'KeyQ' || code === 'KeyE') this.swap();
    if (code === 'KeyB') this.goHome();
    super.key(code);
  }

  afterStep(dt) {
    // dopo la scritta della torre appena caduta
    if (this.finaleIn > 0 && (this.finaleIn -= dt) <= 0 && this.state === 'play') {
      this.hud.message('FASE FINALE!', COLORS.gold, 3, 'Nord-ovest attacca, sud-est difende');
      playSfx('alarm');
    }
    if (this.state === 'over' && this.stateTime > 3.2) this.showEnd();
    this.teamWatch.update(dt, this.state === 'play');
    const { me } = this;
    const { calling } = me;
    // un colpo di chiave al secondo, sempre più acuto
    if (calling && Math.floor(calling.time) !== this.buildBeat) {
      this.buildBeat = Math.floor(calling.time);
      if (this.buildBeat < VEHICLE_CALL) playSfx('wrench', this.buildBeat);
    }
    // chi sta tornando alla base si alza in una spirale di luci; nella piazza chi si cura ha le scintille verdi
    for (const f of this.match.fighters) {
      if (!f.alive || !this.arena.near(f, 16, 12)) continue;
      if (f.recall) this.effects.recall(f, f.recall.time / RECALL, dt, TEAM_COLORS[f.team]);
      else if (f.hp < f.maxHp && !f.boss && f.calm > 2 && this.match.inBase(f) && Math.random() < dt * 14) this.effects.mend(f);
    }
    if (me.recall && Math.floor(me.recall.time) !== this.recallBeat) {
      this.recallBeat = Math.floor(me.recall.time);
      playSfx('recall', this.recallBeat);
    }
    this.build.update(dt, (f) => (f.calling?.time ?? 0) / VEHICLE_CALL);
  }

  // ------------------------------------------------------------------ cosa succede nella partita

  onEvent(type, e) {
    const { effects, hud, me, world } = this;
    if (!effects || !world) return;
    switch (type) {
      case 'shielded':
        if (e.by !== me || this.match.time - this.toldShield < 2.5) return;
        // in mezzo a uno scontro sono colpi finiti lì per caso: la scritta coprirebbe chi si sta combattendo
        if (this.match.fighters.some((f) => f.team !== me.team && this.match.canSee(me, f) && Math.hypot(f.x - me.x, f.z - me.z) < 9)) return;
        this.toldShield = this.match.time;
        if (e.far) hud.message('TROPPO LONTANO', COLORS.white, 1.1, 'Entra nel cerchio per colpire');
        else hud.message('ANCORA PROTETTA', COLORS.white, 1.1, 'Prima le torri davanti');
        playSfx('bump');
        return;
      case 'structHit':
        world.hit(e.s);
        if (e.by !== me) return;
        hud.damage(e.s, e.dmg, COLORS.white);
        this.sfx('crack', e.s);
        return;
      case 'structDown':
        this.onStructDown(e);
        return;
      case 'open':
        if (e.barrier) world.openBarrier(e.barrier, effects);
        return;
      case 'ticket':
        if (e.f !== me) return;
        hud.message('VEICOLO PRONTO!', COLORS.grassLight, 3, 'Tocca il pulsante verde');
        hud.vehiclePop = 1;
        playSfx('superReady');
        return;
      case 'calling':
        this.build.start(this.views[e.f.index], e.boss.id, e.f === me ? '#4dff7c' : TEAM_COLORS[e.f.team]);
        if (e.f !== me) return;
        this.buildBeat = -1;
        hud.message('VEICOLO IN ARRIVO!', COLORS.grassLight, 2.4, 'Vita al massimo: nessuno può ferirti!');
        effects.heal(e.f);
        playSfx('powerup');
        return;
      case 'callOff':
        this.build.stop(e.boss.id);
        effects.debris(e.f.x, e.f.z, '#8b98ae', 10);
        return;
      case 'mount':
        this.build.stop(e.boss.id);
        this.views[e.f.index].ride(this.machines.get(e.boss.id));
        effects.emerge(e.f.x, e.f.z, e.f.big);
        if (e.f === me) {
          this.vehicles += 1;
          this.arena.shake = 0.5;
          hud.message(e.boss.name.toUpperCase(), COLORS.gold, 1.8, 'Più vita e più danni, finché dura');
          playSfx('powerup');
        } else if (e.f.team !== me.team) {
          hud.message(e.boss.name.toUpperCase(), RED, 2, `${e.f.name} arriva ${e.boss.title}`);
          playSfx('alarm');
        }
        return;
      case 'unmount':
        this.views[e.f.index].ride(null);
        effects.debris(e.f.x, e.f.z, '#8b98ae', 22);
        if (e.broken) effects.explode(e.f.x, e.f.z, 'petard', 2.4);
        this.sfx('explosion', e.f);
        if (e.f === me) hud.message(e.broken ? 'VEICOLO DISTRUTTO' : 'TEMPO FINITO', COLORS.white, 1.4, 'Continui a piedi');
        return;
      case 'respawn':
        effects.heal(e.f);
        if (e.f !== me) return;
        this.stage.enabled = this.state === 'play';
        hud.message('DI NUOVO IN CAMPO!', COLORS.grassLight, 1.1);
        playSfx('powerup');
        return;
      case 'recall':
        if (e.f === me) this.recallBeat = -1;
        return;
      case 'recallStop':
        if (e.f !== me || e.why === 'cancel' || e.why === 'vehicle') return;
        hud.message('RITORNO INTERROTTO', COLORS.white, 1.3, e.why === 'hit' ? 'Ti hanno colpito' : 'Resta fermo, senza attaccare');
        playSfx('bump');
        return;
      case 'home':
        effects.beam(e.from.x, e.from.z, TEAM_COLORS[e.f.team]);
        effects.beam(e.f.x, e.f.z, TEAM_COLORS[e.f.team]);
        if (e.f !== me) return;
        this.arena.follow(me.x, me.z, 0, true);
        hud.message('SEI ALLA BASE', COLORS.grassLight, 1.6, 'Qui recuperi vita');
        playSfx('powerup');
        return;
      case 'crateBack':
        effects.spark(e.crate.x, e.crate.z, 'star', 6);
        return;
      case 'raid':
        if (e.team !== me.team) return;
        hud.message('CASTELLO ATTACCATO!', RED, 2, 'Torna a difendere il Palazzo');
        playSfx('alarm');
        return;
      case 'approach':
        if (e.team !== me.team) return;
        hud.message('NEMICI IN ARRIVO!', RED, 2, 'Si avvicinano al castello scoperto');
        playSfx('alarm');
        return;
      case 'finale':
        this.finaleIn = 2.4;
        return;
      case 'maxLevel':
        if (e.f === me) hud.message('LIVELLO MASSIMO!', '#c58cff', 2);
        return;
      case 'assault':
        hud.message('ASSALTO FINALE!', '#ff9a3a', 3, 'Torri e castelli si rompono più in fretta');
        playSfx('alarm');
        return;
      case 'allOut':
        hud.message('TUTTI ALL\'ATTACCO!', '#ff9a3a', 3, 'Nessuno difende più: abbatti il Palazzo');
        playSfx('alarm');
        return;
      case 'end':
        this.onEnd(e);
        return;
      case 'super':
        if (e.f.boss) this.views[e.f.index].superTime = 0;
        super.onEvent(type, e);
        return;
      default:
        super.onEvent(type, e);
    }
  }

  // Il danno di una torre arriva di continuo: niente scossoni, e un suono sempre più acuto finché si resta dentro.
  onHit(e) {
    const { hud, me } = this;
    if (e.by?.kind !== 'tower') super.onHit(e);
    else if (e.f === me) {
      const heat = e.by.heat.get(me) ?? 0;
      hud.damage(me, e.dmg, heat > 5 ? '#ff3b3b' : '#ff9a4a');
      hud.hurt = Math.max(hud.hurt, 0.35 + Math.min(0.45, heat * 0.06));
      playSfx('zap', Math.min(12, heat));
    }
  }

  onStructDown({ s }) {
    const { hud, me, match } = this;
    this.world.down(s, this.effects);
    this.sfx('explosion', s);
    if (this.near(s)) this.arena.shake = 0.8;
    if (s.kind === 'core') return; // ci pensa 'end'
    const mine = s.team === me.team;
    const left = match.towersLeft(s.team);
    if (s.kind === 'cannon') {
      if (!mine) hud.message('CANNONE DISTRUTTO!', COLORS.gold, 1.5);
      return;
    }
    if (mine) {
      hud.message(left ? 'TORRE PERSA' : 'CASTELLO SCOPERTO!', RED, 2.2, left ? `Ne restano ${left}` : 'Difendete il Palazzo');
      playSfx('shrink');
    } else {
      hud.message(left ? 'TORRE DISTRUTTA!' : 'CASTELLO APERTO!', COLORS.gold, 2.4, left ? 'Si apre un altro pezzo del campo' : 'Distruggete il Palazzo');
      playSfx('elimination');
    }
  }

  onDeath({ f, by, helpers }) {
    const { hud, me } = this;
    this.effects.poof(f.x, f.z);
    this.sfx('explosion', f);
    const struct = by?.structure;
    hud.kill(struct ? null : by, f, struct ? by.name.toUpperCase() : '?');
    if (by === me) {
      hud.message('ELIMINATO!', COLORS.gold, 1.4, f.name);
      playSfx('elimination');
    } else if (helpers?.includes(me)) {
      hud.message('ASSIST!', '#8fbcff', 1.2, f.name);
      playSfx('hitEnemy');
    }
    if (f !== me) return;
    this.deathSpot = { x: f.x, z: f.z };
    this.stage.enabled = false;
    this.stage.release();
    this.effects.hideAim();
    playSfx('shrink');
    hud.message('ELIMINATO', RED, 1.5, struct ? (by.kind === 'tower' ? 'da una torre' : 'da un cannone') : by ? `da ${by.name}` : null);
  }

  onEnd({ winner }) {
    const { hud, me, match } = this;
    const won = winner === me.team;
    this.setState('over');
    this.stage.enabled = false;
    this.stage.release();
    this.effects.hideAim();
    this.music?.stop(0.6);
    const core = match.core(1 - winner);
    this.endFocus = { x: core.x, z: core.z + (core.team ? 2 : -2) };
    this.arena.shake = 1;
    for (const f of match.fighters) {
      f.moveX = f.moveZ = 0;
      if (f.team === winner) this.views[f.index].cheer = true;
    }
    hud.message(won ? 'VITTORIA!' : 'SCONFITTA', won ? COLORS.gold : RED, 3, won ? 'Il castello rosso è caduto' : 'Il vostro castello è caduto');
    playSfx(won ? 'oneup' : 'gameover');
  }

  // ------------------------------------------------------------------ fine partita

  // Le due squadre una accanto all'altra: livello, eliminazioni, morti e assist di ognuno.
  showEnd() {
    const { match, me } = this;
    if (this.panel || this.finishing) return;
    this.pauseButton.style.display = 'none';
    this.music?.stop(0.2);
    this.music = playMusic('kartStandings');
    const won = match.winner === me.team;
    const column = (team) => [
      {
        tag: 'li',
        style: { background: TEAM_COLORS[team], color: COLORS.white },
        children: [
          { tag: 'span', className: 'name', text: team === me.team ? 'LA TUA SQUADRA' : 'AVVERSARI' },
          { tag: 'span', text: `${match.teams[team].kills} elim. ${match.teams[team].towers} torri` },
        ],
      },
      {
        tag: 'li',
        className: 'head',
        children: [{ tag: 'span', className: 'name' }, ...COLUMNS.map(([text, w]) => ({ tag: 'span', className: 'num', style: { width: `${w}px` }, text }))],
      },
      ...match.fighters.filter((f) => f.team === team).sort((a, b) => b.kills - a.kills || b.assists - a.assists || a.deaths - b.deaths).map((f) => ({
        tag: 'li',
        className: f === me ? 'me' : '',
        children: [
          { tag: 'canvas', image: this.faces.get(f), style: { height: '26px' } },
          { tag: 'span', className: 'name', style: { lineHeight: '1.2' }, text: f.name },
          ...[levelOf(f), f.kills, f.deaths, f.assists].map((n, i) => ({ tag: 'span', className: 'num', style: { width: `${COLUMNS[i][1]}px` }, text: String(n) })),
        ],
      })),
    ];
    this.panel = this.stage.add({
      className: 'veil dark',
      children: [{
        className: 'standings teams',
        children: [
          { tag: 'h2', className: won ? 'gold' : '', text: won ? 'VITTORIA!' : 'SCONFITTA' },
          { tag: 'ol', style: { gridTemplate: `30px 16px repeat(${TEAM_SIZE}, 30px) / 1fr 1fr` }, children: [...column(me.team), ...column(1 - me.team)] },
          { tag: 'button', className: 'green', text: 'Continua', onClick: () => this.finish() },
        ],
      }],
    });
  }

  finish() {
    if (this.finishing) return;
    this.finishing = true;
    const { me, match } = this;
    const [mine, theirs] = [match.teams[me.team], match.teams[1 - me.team]];
    const stats = {
      mode: 'teams',
      won: match.winner === me.team,
      kills: me.kills,
      deaths: me.deaths,
      assists: me.assists,
      level: levelOf(me),
      towers: mine.towers,
      structures: mine.structures,
      lostTowers: theirs.towers,
      teamKills: mine.kills,
      vehicles: this.vehicles,
      damage: Math.round(me.damage),
      survivedMs: Math.round(match.time * 1000),
      map: this.mapName,
    };
    goTo(this, 'Results', { minigameId: this.minigameId, score: teamTotal('points', stats) + Math.floor(me.damage / 100), stats });
  }
}
