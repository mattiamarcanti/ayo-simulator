// Ayo Kart: gara in 3D (three.js), 3 giri, 12 piloti: Ayo (il giocatore) e 11 personaggi a caso,
// guidati dal computer. Il circuito si sceglie nella schermata iniziale (CIRCUITS in track.js): sul
// Circuito di Ayolandia si corre coi kart (coi trampolini e il deltaplano sopra il lago), su quello di
// Ayolandia Beach con le moto d'acqua, su quello di Ayoplanet (pista arcobaleno nello spazio) con le
// navicelle spaziali, su Ayolandia SkyFly si vola appesi ai deltaplani sopra l'isola, su Ayolandia
// Sotterranea si va sulle rotaie coi carrelli da miniera, su Ayo delle Nevi con le motoslitte, su Ayo
// del Sahara nel deserto coi buggy, su Ayo delle Amazzoni nella giungla coi quad.
//
// Come si gioca (tutto col dito):
// - STERZO: la striscia larga in basso, si appoggia il pollice e lo si sposta a destra o a sinistra
//   (poco sensibile al centro, STEER_PX e STEER_CURVE);
// - OGGETTO: il pulsante sopra lo sterzo, a destra (o un colpetto del pollice verso l'alto);
// - tocco sullo schermo: partenza razzo quando compare il 2 (troppo presto: il motore si ingolfa).
// Il mezzo accelera da solo. Le monete raccolte (al massimo 10 insieme) aumentano la velocità massima;
// colpiti se ne perdono. Non ci sono derapate. Sul Circuito di Ayolandia i trampolini fanno saltare e da
// quello grande si vola col deltaplano sopra il lago (chi ci cade viene ripescato). Sulle rotaie lo sterzo
// serve a prendere gli scambi e a saltare da una rotaia all'altra (railKart.js).
//
// Il mondo 3D è in world.js (Ayolandia), beachWorld.js (Ayolandia Beach), spaceWorld.js (Ayoplanet),
// skyWorld.js (Ayolandia SkyFly), mineWorld.js (Ayolandia Sotterranea), snowWorld.js (Ayo delle Nevi),
// desertWorld.js (Ayo del Sahara) e jungleWorld.js (Ayo delle Amazzoni), la pista
// in track.js, il mezzo in kart.js (sulle rotaie railKart.js), il modello in kartModel.js, gli oggetti in
// items.js. Phaser disegna sopra: comandi, posizione, giri, oggetto, minimappa e scritte.
import { COLORS, TEXT_SIZE } from '../../config.js';
import { playSfx } from '../../audio/sfx.js';
import { AYO_ID, characterName, faceTexture, getCharacters, modelPath, statValues } from '../../characters.js';
import { getEquipped, getKartTime, submitKartTime } from '../../save.js';
import { enterScene, goTo } from '../../scenes/nav.js';
import { PixelButton } from '../../ui/Button.js';
import { createProgressBar } from '../../ui/progressBar.js';
import { getSafeArea } from '../../ui/safeArea.js';
import { pixelText, textWidth } from '../../ui/text.js';
import { evenDown, hex } from '../../utils.js';
import { createVRM, getThree, isThreeLoaded, loadThree, modelProgress, preloadModel } from '../ayoVolley/three.js';
import { createKartTextures } from './art.js';
import { EngineSound } from './engine.js';
import { playMusic } from '../../audio/music.js';
import { ITEMS, ITEM_ORDER, ItemManager } from './items.js';
import { AiDriver, Kart } from './kart.js';
import { KartModel, paintFor } from './kartModel.js';
import { C } from './particles.js';
import { RailAi, RailKart } from './railKart.js';
import { VEHICLE_NAMES, getCircuit, Track } from './track.js';
import { BeachWorld } from './beachWorld.js';
import { DesertWorld } from './desertWorld.js';
import { JungleWorld } from './jungleWorld.js';
import { MineWorld } from './mineWorld.js';
import { SkyWorld } from './skyWorld.js';
import { SnowWorld } from './snowWorld.js';
import { SpaceWorld } from './spaceWorld.js';
import { KartWorld, gridSlot, mix } from './world.js';

export const MINIGAME_ID = 'ayo_kart';

const PLAYER_SLOT = 7; // Ayo parte ottavo
// punti della classifica per posizione (× 200 nel punteggio) e monete vinte (soldi del gioco) per posizione
export const POSITION_POINTS = [15, 12, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1];
export const POSITION_MONEY = [500, 400, 330, 280, 240, 210, 180, 160, 140, 120, 110, 100];
const DRIVER_DISTANCE = 70; // metri: oltre, il pilota 3D non si disegna
// Sterzo: pixel di spostamento del pollice per lo sterzo pieno, e curva (più alta = meno sensibile al centro)
const STEER_PX = 140;
const STEER_CURVE = 1.3;
const STEP = 1 / 60;
const INTRO = 4.6;

// Scritta quando usi un potere: [titolo, colore, secondi, sottotitolo]
const ITEM_SHOUTS = {
  lacca: () => ['TURBO!', '#8fe8ff', 1],
  lacca3: (k) => ['TRIPLO TURBO!', '#8fe8ff', 1, k.item ? `Ne restano ${k.itemUses}` : null],
  pallone: () => ['PALLONATA!', '#ffd23f', 1],
  tartare: () => ['TARTARE!', '#ff9a7a', 1, 'Lasciata dietro di te'],
  schiacciata: () => ['SCHIACCIATA INFUOCATA!', '#ff7a1a', 1.1, 'Insegue chi ti sta davanti'],
  aura: () => ['AURA SUPREMA!', '#d9a0ff', 1.2, 'Invincibile per qualche secondo'],
  monete: () => ['AYOCOINS!', '#ffd23f', 1, '+3 Ayocoins'],
};

// Colori della lacca in faccia (chiazze sullo schermo e spruzzata)
const LACCA_COLORS = [0xff5fa8, 0xb45cff, 0x3fc8ff, 0x4fdf6a, 0xffd23f, 0xff8a3a];

// Un colore più scuro (f < 1) o più chiaro verso il bianco (f > 1).
function shade(color, f) {
  const ch = [(color >> 16) & 255, (color >> 8) & 255, color & 255]
    .map((c) => Math.round(f <= 1 ? c * f : c + (255 - c) * (f - 1)));
  return (ch[0] << 16) | (ch[1] << 8) | ch[2];
}
const COUNTDOWN = 3;
const ROCKET = [1.0, 1.55]; // finestra del turbo alla partenza (secondi dall'inizio del conto alla rovescia)

// I piloti della gara: Ayo e gli altri a caso tra i personaggi del catalogo, nell'ordine del catalogo. Si
// estraggono aprendo la schermata iniziale (drawRacers) e restano gli stessi fino alla gara e se si ricomincia.
const RACERS = POSITION_POINTS.length;
let racers = null;
export function drawRacers() {
  const all = getCharacters().map((c) => c.id);
  const picked = new Set(Phaser.Utils.Array.Shuffle([...all]).slice(0, RACERS - 1));
  racers = [AYO_ID, ...all.filter((id) => picked.has(id))];
}
export function racerIds() {
  if (!racers) drawRacers();
  return racers;
}

// Prepara i piloti 3D (file .vrm): Map id -> vrm (o null). I file si scaricano tutti insieme, ma i
// personaggi si preparano uno alla volta (su iPhone la memoria è poca: 12 modelli insieme sono tanti).
export async function loadKartModels(ids, onProgress = null) {
  const paths = ids.map((id) => modelPath(id));
  const files = [...new Set(paths.filter(Boolean))];
  files.forEach(preloadModel);
  let libs = 0;
  let made = 0;
  const DOWNLOAD = 3;
  const report = () => {
    if (!onProgress) return;
    const downloaded = files.reduce((sum, path) => sum + modelProgress(path), 0);
    onProgress((libs + downloaded * DOWNLOAD + made) / (1 + files.length * DOWNLOAD + paths.length));
  };
  const timer = onProgress ? setInterval(report, 60) : null;
  try {
    await loadThree();
    libs = 1;
    const models = new Map();
    for (const id of ids) {
      models.set(id, await createVRM(modelPath(id)));
      made += 1;
      report();
    }
    return models;
  } finally {
    if (timer) clearInterval(timer);
  }
}

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerpAngle = (a, b, t) => {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return a + d * t;
};
// "2:31.40" da secondi (usato anche nei Risultati per il record del circuito)
export const timeText = (s) => {
  const m = Math.floor(s / 60);
  const sec = s - m * 60;
  return `${m}:${sec.toFixed(2).padStart(5, '0')}`;
};

export class AyoKartScene extends Phaser.Scene {
  constructor() {
    super('AyoKart');
  }

  init(data) {
    this.minigameId = data?.minigameId ?? MINIGAME_ID;
    this.models = data?.models ?? null;
    this.def = getCircuit(data?.circuit);
    this.circuitId = this.def.id;
  }

  create() {
    if (!isThreeLoaded() || !this.models) {
      // i piloti 3D si preparano nella schermata iniziale; se mancano (es. dopo aver girato il telefono)
      // si preparano qui e si riparte
      this.cameras.main.setBackgroundColor(COLORS.ink);
      const { width, height } = this.scale;
      const bar = createProgressBar(this, width / 2, Math.round(height / 2), Math.min(240, width - 64));
      loadKartModels(racerIds(), (v) => bar.set(v))
        .then((models) => this.sys.isActive() && this.scene.restart({ minigameId: this.minigameId, circuit: this.circuitId, models }))
        .catch(() => bar.fail('Errore nel caricamento'));
      return;
    }
    this.cameras.main.setBackgroundColor('rgba(0,0,0,0)');
    this.THREE = getThree();
    createKartTextures(this);
    this.track = new Track(this.def);
    const World = this.def.space ? SpaceWorld : this.def.water ? BeachWorld : this.def.sky ? SkyWorld
      : this.def.rails ? MineWorld : this.def.snow ? SnowWorld : this.def.desert ? DesertWorld : this.def.jungle ? JungleWorld : KartWorld;
    this.world = new World(this, this.track);
    this.items = new ItemManager(this);
    // Phaser riusa lo stesso oggetto scena a ogni gara: niente deve restare da quella prima
    this.standings = null;
    this.finishing = false;
    this.pauseLayer = null;
    this.introTitle = null;
    this.skipButton = null;
    this.wrongShown = false;
    this.itemShown = null;
    this.rollFrame = null;
    this.groundQ = null;
    this.hud = null;
    this.state = 'intro';
    this.stateTime = 0;
    this.raceTime = 0;
    this.paused = false;
    this.finishedCount = 0;
    this.acc = 0;
    this.rocketPress = null;
    this.camYaw = 0;
    this.camPos = new this.THREE.Vector3();
    this.camLook = new this.THREE.Vector3();
    this.shake = 0;
    this.blind = 0;
    this.messages = [];
    this.lastBump = 0;
    this.createKarts();
    this.engine = new EngineSound(this.def.vehicle);
    this.createHud();
    this.setupInput();
    this.setupSystemEvents();
    this.placeIntroCamera(0);
    // musichetta del volo sul circuito: sfuma quando parte il semaforo (startCountdown)
    this.music = playMusic('kartIntro');
    enterScene(this);
  }

  // ------------------------------------------------------------------ piloti

  createKarts() {
    const equipped = getEquipped();
    const ids = racerIds();
    // griglia: Ayo ottavo, gli altri in ordine casuale
    const others = Phaser.Utils.Array.Shuffle(ids.filter((id) => id !== AYO_ID));
    const order = [...others];
    order.splice(Math.min(PLAYER_SLOT, order.length), 0, AYO_ID);
    this.karts = order.map((id, slot) => {
      const isPlayer = id === AYO_ID;
      const faceKey = faceTexture(this, id, isPlayer ? equipped : null);
      const face = this.textures.get(faceKey).getSourceImage();
      const paint = paintFor(ids.indexOf(id));
      const model = new KartModel({ paint, face, vrm: this.models.get(id) ?? null, vehicle: this.def.vehicle });
      this.world.scene.add(model.root, model.blob);
      // bravura del computer: dall'Aura del personaggio (DOTI), un po' a caso
      const aura = statValues(id, 'traits').aura;
      const talent = clamp((aura - 60) / 40, 0, 1);
      // sulle rotaie il carrello ha il suo movimento (railKart.js)
      const kart = new (this.def.rails ? RailKart : Kart)(this, {
        id, name: characterName(id), index: slot, isPlayer, model, paint, faceKey,
        skill: isPlayer ? 1 : 0.935 + talent * 0.045 + Math.random() * 0.012,
      });
      kart.ai = new (this.def.rails ? RailAi : AiDriver)(kart, isPlayer ? 0.8 : talent);
      const g = gridSlot(this.track, slot);
      kart.placeAt(g.idx, g.lateral);
      kart.syncModel(0.016, true);
      return kart;
    });
    this.player = this.karts.find((k) => k.isPlayer);
    this.updatePlaces();
  }

  // ------------------------------------------------------------------ eventi dai kart e dagli oggetti

  near(kart, d = 35) {
    return !kart || kart.isPlayer || kart.pos.distanceTo(this.player.pos) < d;
  }

  // (non "sound": Phaser usa già this.sound per il suo gestore dei suoni)
  sfx(name, kart = null) {
    if (this.near(kart)) playSfx(name);
  }

  // Altezza del terreno sotto il kart (per l'ombra): la strada, o il lago sotto il salto col deltaplano.
  groundUnder(kart) {
    const q = this.track.query(kart.pos.x, kart.pos.z, kart.idx, this.groundQ ?? (this.groundQ = {}));
    if (!q.sample.gap) return q.y + (kart.up ?? 0);
    return this.def.space ? q.y - 200 : this.world.waterLevel;
  }

  onHit(kart) {
    if (kart.isPlayer) {
      playSfx('hurt');
      this.shake = 0.4;
      this.message('AHIA!', '#ff8fa3', 0.9);
    } else this.sfx('hit', kart);
  }

  onItemHit(victim, owner) {
    if (owner?.isPlayer && victim !== owner) this.message('COLPITO!', COLORS.gold, 0.9, `${victim.name}`);
  }

  // Il nome del potere appena usato, in alto al centro (Bomba e Lacca in faccia hanno la loro scritta).
  onItemUsed(kart, id) {
    if (!kart.isPlayer) return;
    this.refreshItem();
    const shout = ITEM_SHOUTS[id]?.(kart);
    if (shout) this.message(...shout);
  }

  // Dalla fine del trampolino si apre il deltaplano.
  onGlide(kart) {
    if (kart.isPlayer) {
      playSfx('glide');
      this.message('VOLA!', '#7dd8ff', 1.1);
    }
  }

  // Atterraggio dal trampolino da sci: una nuvola di neve e, per il giocatore, i metri volati.
  onSkiLand(kart, metres) {
    this.onLand(kart, false);
    if (this.near(kart, 40)) this.world.particles.burst(kart.pos.x, kart.pos.y + 0.3, kart.pos.z, [C.white, C.white, C.blue], 24, 7, 0.7, 0.4);
    if (!kart.isPlayer) return;
    playSfx('bump');
    if (metres >= 10) this.message(`${Math.round(metres)} METRI!`, COLORS.gold, 1.4);
  }

  // Scambio preso al volo (solo sulle rotaie).
  onSwitch(kart, sw) {
    this.sfx('railSwitch', kart);
    if (this.near(kart, 40)) this.world.particles.burst(kart.pos.x, kart.pos.y + 0.2, kart.pos.z, [C.gold, C.white], 12, 5, 0.4, 0.2);
    if (kart.isPlayer) this.message(this.track.rails[sw.to].gold ? "ROTAIA D'ORO!" : 'SCAMBIO!', COLORS.gold, 0.9);
  }

  // La rotaia del giocatore più avanti è crollata.
  onBrokenRail() {
    playSfx('hurt');
    this.message('ROTAIA CROLLATA!', '#ff8a5a', 1.4, 'Salta su un\'altra');
  }

  // Riatterra dopo un salto, un volo col deltaplano (glider) o un ribaltamento: polvere sulla strada,
  // schizzi sull'acqua.
  onLand(kart, glider = false) {
    if (!this.near(kart, 40)) return;
    const P = this.world.particles;
    const water = this.def.water;
    for (let i = 0; i < (water ? 22 : 10); i++) {
      P.puff({
        x: kart.pos.x + (Math.random() - 0.5) * 2, y: kart.pos.y + 0.2, z: kart.pos.z + (Math.random() - 0.5) * 2,
        vx: (Math.random() - 0.5) * 4, vy: water ? 3 + Math.random() * 4 : 1 + Math.random(), vz: (Math.random() - 0.5) * 4,
        life: 0.6, size: 0.6, grow: 1.2, color: water ? C.water : this.def.sky || this.def.snow ? C.white : C.dust, gravity: water ? 10 : 0, alpha: 0.6,
      });
    }
    if (kart.isPlayer) {
      if (!glider) this.shake = Math.max(this.shake, 0.15);
      if (water) playSfx('splash');
    }
  }

  // Caduto nel lago dal deltaplano (o nel vuoto, nello spazio): schizzi o scintille, poi viene ripescato
  // (rescue in kart.js).
  onSplash(kart) {
    const P = this.world.particles;
    if (this.def.space) {
      if (this.near(kart, 60)) P.burst(kart.pos.x, kart.pos.y + 0.5, kart.pos.z, [C.purple, C.blue, C.white], 26, 7, 0.8, 0.4);
      if (kart.isPlayer) {
        playSfx('fall');
        this.message('NEL VUOTO!', '#c49bff', 1.2);
      }
      kart.model.root.visible = false;
      return;
    }
    // miniera: nel burrone di lava; deserto: nelle sabbie mobili
    const into = this.def.rails ? ['NEL BURRONE!', '#ff8a5a', [C.fire, C.orange, C.gold]]
      : this.def.desert ? ['SABBIE MOBILI!', '#ffd27a', [C.dust, C.gold]] : null;
    if (into) {
      const [text, color, sparks] = into;
      if (this.near(kart, 60)) P.burst(kart.pos.x, kart.pos.y + 0.5, kart.pos.z, sparks, 30, 8, 0.9, 0.45);
      if (kart.isPlayer) {
        playSfx('fall');
        this.message(text, color, 1.2);
      }
      kart.model.root.visible = false;
      return;
    }
    for (let i = 0; i < 30; i++) {
      P.puff({ x: kart.pos.x, y: 0.2, z: kart.pos.z, vx: (Math.random() - 0.5) * 6, vy: 4 + Math.random() * 5, vz: (Math.random() - 0.5) * 6, life: 0.9, size: 0.5, grow: 0.5, color: C.water, gravity: 12, alpha: 0.8 });
    }
    if (kart.isPlayer) {
      playSfx('splash');
      this.message(this.def.jungle ? 'NEL FIUME!' : 'SPLASH!', '#7dd8ff', 1.2);
    }
    kart.model.root.visible = false;
  }

  onRescue(kart) {
    kart.model.root.visible = true;
    if (kart.isPlayer) playSfx('spring');
    // nello spazio la navicella ricompare in pista in un lampo di stelline
    if (this.def.space && this.near(kart, 60)) this.world.particles.burst(kart.pos.x, kart.pos.y + 0.8, kart.pos.z, [C.gold, C.white, C.blue], 20, 4, 0.6, 0.35);
  }

  onWall(kart, impact) {
    if (kart.isPlayer) {
      if (this.raceTime - this.lastBump > 0.25) playSfx('bump');
      this.lastBump = this.raceTime;
      this.shake = Math.max(this.shake, Math.min(0.25, impact * 0.02));
    }
    // scintille contro il muretto, schizzi contro i galleggianti
    if (this.near(kart, 30)) this.world.particles.burst(kart.pos.x, kart.pos.y + 0.4, kart.pos.z, this.def.water ? [C.water, C.white] : this.def.space ? [C.blue, C.white] : [C.gold, C.white], 6, 4, 0.3, 0.18);
  }

  onLap(kart) {
    const laps = this.def.laps;
    if (kart.lap > 1) {
      const lapTime = this.raceTime - kart.lapStart;
      if (!kart.bestLap || lapTime < kart.bestLap) kart.bestLap = lapTime;
    }
    kart.lapStart = this.raceTime;
    if (kart.lap > laps && !kart.finished) {
      kart.finished = true;
      kart.finishTime = this.raceTime;
      this.finishedCount += 1;
      kart.finalPlace = this.finishedCount;
      kart.setMood(kart.finalPlace <= 3 ? 'happy' : 'sad', 99);
      if (kart.isPlayer) this.playerFinished();
      return;
    }
    if (!kart.isPlayer || kart.lap < 2) return;
    if (kart.lap === laps) {
      playSfx('finalLap');
      this.message('ULTIMO GIRO!', COLORS.gold, 2);
    } else {
      playSfx('lap');
      this.message(`GIRO ${kart.lap}/${laps}`, COLORS.white, 1.4);
    }
  }

  dropCoins(kart, n) {
    const lost = Math.min(n, kart.coins);
    kart.coins -= lost;
    if (lost > 0 && this.near(kart, 40)) this.world.particles.burst(kart.pos.x, kart.pos.y + 1, kart.pos.z, [C.gold], lost * 5, 6, 0.8, 0.4);
  }

  addCoins(kart, n) {
    kart.coins = Math.min(10, kart.coins + n);
    kart.coinsTotal += n;
    if (kart.isPlayer) playSfx('coin');
  }

  // Lacca per mullet in faccia: tutti quelli davanti non vedono più niente per un po'.
  flash(user) {
    if (user.isPlayer || this.player.progress > user.progress) playSfx('spray');
    for (const k of this.karts) {
      if (k !== user && k.progress > user.progress && !k.finished && k.auraTime <= 0) k.blindTime = 3.6;
    }
    if (this.player.blindTime > 0 && user !== this.player) this.blind = 3.6;
    if (user.isPlayer) this.message('LACCA IN FACCIA!', '#ff7ac0', 1.1, 'Chi è davanti non vede più niente');
    else if (this.blind > 0) this.message('LACCA IN FACCIA!', '#ff7ac0', 1.6, `${user.name} si sta facendo il mullet`);
  }

  // ------------------------------------------------------------------ gara

  playerFinished() {
    const p = this.player;
    this.state = 'finished';
    this.stateTime = 0;
    this.engine.silence();
    const place = p.finalPlace;
    playSfx(place <= 3 ? 'oneup' : 'gameover');
    this.message('TRAGUARDO!', COLORS.gold, 3, `${place}° posto`);
    if (place <= 3) {
      for (let i = 0; i < 4; i++) this.time.delayedCall(i * 250, () => this.world.particles.burst(p.pos.x, p.pos.y + 2, p.pos.z, [C.gold, C.blue, C.purple, C.white], 26, 9, 1.2, 0.45));
    }
    this.setControlsVisible(false);
  }

  updatePlaces() {
    const sorted = [...this.karts].sort((a, b) => {
      if (a.finished || b.finished) {
        if (a.finished && b.finished) return a.finalPlace - b.finalPlace;
        return a.finished ? -1 : 1;
      }
      return b.progress - a.progress;
    });
    sorted.forEach((k, i) => {
      k.place = i + 1;
    });
    this.sorted = sorted;
  }

  // Il computer va un po' più piano se è molto davanti a te e un po' più forte se è molto dietro.
  updateBands() {
    const p = this.player;
    for (const k of this.karts) {
      if (k.isPlayer || p.finished) {
        k.band = 1;
        continue;
      }
      const gap = (k.progress - p.progress) * this.track.spacing;
      k.band = 1 - clamp(gap / 160, -1, 1) * 0.07;
    }
  }

  step(dt) {
    this.stateTime += dt;
    if (this.state === 'intro' && this.stateTime >= INTRO) this.startCountdown();
    if (this.state === 'countdown') this.countdown();
    if (this.state === 'race' || this.state === 'finished') this.raceTime += dt;
    this.updatePlaces();
    this.updateBands();
    const cam = this.world.camera.position;
    for (const k of this.karts) {
      k.near = k.isPlayer || k.pos.distanceToSquared(cam) < 60 * 60;
      k.update(dt);
    }
    this.collide();
    this.pickups();
    this.items.update(dt);
    if (this.state === 'finished' && (this.stateTime > 6 || this.karts.every((k) => k.finished)) && !this.standings) this.showStandings();
    if (this.blind > 0) this.blind -= dt;
  }

  startCountdown() {
    this.state = 'countdown';
    this.stateTime = 0;
    this.countStep = -1;
    this.skipButton?.destroy();
    this.music?.stop(0.4);
  }

  countdown() {
    const t = this.stateTime;
    const n = Math.floor(t);
    if (n !== this.countStep && n < COUNTDOWN) {
      this.countStep = n;
      playSfx('kartBeep');
      this.world.setStartLights(n + 1, 'red');
      this.bigNumber(String(COUNTDOWN - n), n === 1 ? '#ffd23f' : COLORS.white);
    }
    if (t >= COUNTDOWN) {
      this.state = 'race';
      this.stateTime = 0;
      this.raceTime = 0;
      for (const k of this.karts) k.lapStart = 0;
      this.world.setStartLights(3, 'green');
      playSfx('kartGo');
      this.bigNumber('VIA!', '#7dff6b');
      // turbo alla partenza
      const p = this.player;
      if (this.rocketPress != null) {
        if (this.rocketPress >= ROCKET[0] && this.rocketPress <= ROCKET[1]) {
          p.boost(1.2, 0.4, '#ffd23f');
          this.message('PARTENZA RAZZO!', COLORS.gold, 1.2);
        } else if (this.rocketPress < ROCKET[0]) {
          p.hitTime = 0.9;
          p.hitType = 'stall';
          // (il deltaplano e il carrello non hanno il motore)
          this.message(this.def.sky || this.def.rails ? 'FALSA PARTENZA' : 'MOTORE INGOLFATO', '#ff8fa3', 1.2);
          playSfx(this.def.sky || this.def.rails ? 'hurt' : 'explosion');
        }
      }
      for (const k of this.karts) if (!k.isPlayer && Math.random() < 0.45) k.boost(1 + Math.random() * 0.4, 0.35, '#ffd23f');
      this.time.delayedCall(2500, () => this.world.setStartLights(0));
    }
  }

  // Urti tra kart: si spingono via. Chi ha l'Aura fa girare gli altri.
  collide() {
    const ks = this.karts;
    for (let i = 0; i < ks.length; i++) {
      const a = ks[i];
      if (a.respawn > 0) continue;
      for (let j = i + 1; j < ks.length; j++) {
        const b = ks[j];
        if (b.respawn > 0) continue;
        if (this.track.rails) {
          this.railCollide(a, b);
          continue;
        }
        const dx = b.pos.x - a.pos.x;
        const dz = b.pos.z - a.pos.z;
        const d2 = dx * dx + dz * dz;
        if (d2 > 1.7 * 1.7 || Math.abs(a.pos.y - b.pos.y) > 1.4) continue;
        const d = Math.sqrt(d2) || 0.01;
        const nx = dx / d;
        const nz = dz / d;
        const over = 1.7 - d;
        a.pos.x -= nx * over * 0.5;
        a.pos.z -= nz * over * 0.5;
        b.pos.x += nx * over * 0.5;
        b.pos.z += nz * over * 0.5;
        a.push.x -= nx * 3.5;
        a.push.z -= nz * 3.5;
        b.push.x += nx * 3.5;
        b.push.z += nz * 3.5;
        if (a.auraTime > 0 && b.auraTime <= 0) b.hit('spin');
        else if (b.auraTime > 0 && a.auraTime <= 0) a.hit('spin');
        if ((a.isPlayer || b.isPlayer) && this.raceTime - this.lastBump > 0.3) {
          playSfx('bump');
          this.lastBump = this.raceTime;
        }
      }
    }
  }

  // Urti sulle rotaie: chi sta dietro spinge avanti l'altro (RailKart.bump).
  railCollide(a, b) {
    if (a.falling || b.falling || Math.abs(a.pos.y - b.pos.y) > 1.1 || !RailKart.bump(this.track, a, b)) return;
    if (a.auraTime > 0 && b.auraTime <= 0) b.hit('spin');
    else if (b.auraTime > 0 && a.auraTime <= 0) a.hit('spin');
    if ((a.isPlayer || b.isPlayer) && this.raceTime - this.lastBump > 0.3) {
      playSfx('bump');
      this.lastBump = this.raceTime;
    }
  }

  // Monete e cubi degli oggetti.
  pickups() {
    const w = this.world;
    for (const k of this.karts) {
      if (k.respawn > 0) continue;
      for (const c of w.coins) {
        if (c.taken > 0) continue;
        if ((k.pos.x - c.pos.x) ** 2 + (k.pos.z - c.pos.z) ** 2 < 1.5 && Math.abs(k.pos.y + 0.6 - c.pos.y) < 1.6) {
          c.taken = 12;
          this.addCoins(k, 1);
          if (this.near(k, 40)) w.particles.burst(c.pos.x, c.pos.y, c.pos.z, [C.gold, C.white], 8, 3, 0.4, 0.25);
        }
      }
      for (const b of w.itemBoxes) {
        if (!b.mesh.visible) continue;
        if ((k.pos.x - b.mesh.position.x) ** 2 + (k.pos.z - b.mesh.position.z) ** 2 < 1.9 * 1.9 && Math.abs(k.pos.y + 0.7 - b.mesh.position.y) < 1.8) {
          b.mesh.visible = false;
          b.respawn = 2.2;
          if (this.near(k, 45)) w.particles.burst(b.mesh.position.x, b.mesh.position.y, b.mesh.position.z, [[1.6, 0.4, 0.5], [1.6, 1.3, 0.3], [0.4, 1.4, 0.5], [0.4, 0.9, 1.7], [1.2, 0.4, 1.6]], 22, 7, 0.6, 0.35);
          if (k.isPlayer) playSfx('break');
          this.items.give(k);
        }
      }
    }
  }

  // ------------------------------------------------------------------ telecamera

  placeIntroCamera(t) {
    // volo sopra il rettilineo d'arrivo fino alla griglia di partenza
    const T = this.track;
    const u = Math.min(1, t / INTRO);
    const e = u * u * (3 - 2 * u);
    const idx = T.n - 150 + e * 125;
    const cam = this.world.camera;
    // (nella miniera si vola più bassi, per restare dentro la caverna)
    const from = this.def.intro ?? { side: 22, up: 16 };
    const pos = T.pointAt(idx, mix(from.side, 6, e), mix(from.up, 6, e));
    const look = T.pointAt(idx + 30 + e * 10, -2, 1.5);
    pos.y = Math.max(pos.y, this.world.groundHeight(pos.x, pos.z) + 3); // mai sotto il terreno
    cam.position.copy(pos);
    cam.lookAt(look);
    this.camPos.copy(pos);
    this.camLook.copy(look);
    this.camYaw = this.player.heading;
    cam.fov = 60;
    cam.updateProjectionMatrix();
  }

  updateCamera(dt) {
    const cam = this.world.camera;
    const p = this.player;
    if (this.state === 'intro') {
      this.placeIntroCamera(this.stateTime);
      return;
    }
    const THREE = this.THREE;
    // dietro al kart, con un po' di ritardo nelle curve e in derapata (così si vede il kart di traverso)
    const follow = this.state === 'finished' ? 0.8 : 5.5;
    this.camYaw = lerpAngle(this.camYaw, p.heading, 1 - Math.exp(-dt * follow));
    const speedK = clamp(p.speed / 24, 0, 1.4);
    let yaw = this.camYaw;
    if (this.state === 'finished') yaw = this.camYaw + Math.PI * 0.85 * Math.min(1, this.stateTime / 2.5);
    const dist = 5.4 + speedK * 0.9;
    // (col deltaplano la telecamera sta più in alto, per guardare sopra la vela; anche col carrello, per vedere
    // bene le rotaie davanti)
    const sky = this.def.sky;
    const height = (this.def.water ? 2.7 : this.def.space ? 2.6 : sky ? 3.9 : this.def.rails ? 3.3 : this.def.desert ? 3 : 2.5) + (p.gliding ? 1.2 : 0);
    const fx = Math.sin(yaw);
    const fz = Math.cos(yaw);
    const target = new THREE.Vector3(p.pos.x - fx * dist, p.pos.y + height, p.pos.z - fz * dist);
    // la telecamera non va sotto la strada (sulla rincorsa del trampolino da sci il terreno è molto più in basso,
    // e la strada dietro al mezzo è più alta di lui: lì conta la strada)
    const ski = this.track.jumpAt >= 0;
    const floor = (v) => {
      const ground = this.world.groundHeight(v.x, v.z);
      return ski ? Math.max(ground, this.track.query(v.x, v.z, p.idx, this.camQ ?? (this.camQ = {})).y) : ground;
    };
    target.y = Math.max(target.y, floor(target) + (ski ? 1.9 : 1.2));
    const k = 1 - Math.exp(-dt * (this.state === 'countdown' ? 3 : 9));
    // caduto nel vuoto: la telecamera resta sul bordo e guarda la navicella che cade
    const falling = p.falling || (this.def.space && p.respawn > 0);
    if (!falling) this.camPos.lerp(target, k);
    if (ski) this.camPos.y = Math.max(this.camPos.y, floor(this.camPos) + 1.2);
    const look = falling
      ? new THREE.Vector3(p.pos.x, p.pos.y, p.pos.z)
      : new THREE.Vector3(p.pos.x + fx * 5.5, p.pos.y + 1.1 + (p.slopeK ? p.slope * (sky ? 8 : 4) : 0), p.pos.z + fz * 5.5);
    this.camLook.lerp(look, 1 - Math.exp(-dt * 12));
    cam.position.copy(this.camPos);
    if (this.shake > 0) {
      this.shake = Math.max(0, this.shake - dt);
      const s = this.shake * 0.5;
      cam.position.x += (Math.random() - 0.5) * s;
      cam.position.y += (Math.random() - 0.5) * s;
    }
    cam.lookAt(this.camLook);
    const fov = 66 + (p.boostTime > 0 ? 9 : 0) + speedK * 4;
    cam.fov += (fov - cam.fov) * Math.min(1, dt * 4);
    cam.updateProjectionMatrix();
  }

  // ------------------------------------------------------------------ ciclo principale

  update(time, deltaMs) {
    if (!this.world || this.paused) return;
    const real = Math.min(deltaMs, 60) / 1000;
    if (this.state === 'race') this.world.adaptResolution();
    else this.world.lastFrame = 0;
    this.readInput(); // prima della fisica: il tocco vale già in questo fotogramma
    this.acc += real;
    let steps = 0;
    while (this.acc >= STEP && steps < 4) {
      for (const k of this.karts) k.savePrev();
      this.step(STEP);
      this.acc -= STEP;
      steps += 1;
    }
    if (steps === 4) this.acc = 0;
    // disegno fluido: mezzi e palloni tra il passo di prima e l'ultimo, secondo il tempo avanzato
    // (savePrev e beginRender in kart.js); dopo il disegno si torna alle posizioni vere (endRender)
    const alpha = Math.min(1, this.acc / STEP);
    for (const k of this.karts) k.beginRender(alpha);
    this.items.interpolate(alpha);
    this.updateCamera(real);
    // modelli: solo quelli vicini e davanti alla telecamera si animano bene
    const cam = this.world.camera;
    const fwd = new this.THREE.Vector3();
    cam.getWorldDirection(fwd);
    for (const k of this.karts) {
      const dx = k.pos.x - cam.position.x;
      const dz = k.pos.z - cam.position.z;
      const d2 = dx * dx + dz * dz;
      const ahead = dx * fwd.x + dz * fwd.z > -6;
      const visible = k.respawn <= 0 && d2 < 260 * 260 && ahead;
      k.model.root.visible = visible;
      k.model.blob.visible = visible;
      if (visible) {
        // il pilota 3D solo da vicino (oltre si vede la faccia sul kart)
        const show = k.isPlayer || d2 < DRIVER_DISTANCE * DRIVER_DISTANCE;
        if (show !== k.model.driverShown) k.model.showDriver(show);
        k.syncModel(real, k.isPlayer || d2 < 45 * 45);
      }
    }
    this.world.update(real, this.player.pos);
    this.world.render();
    this.updateHud(real);
    for (const k of this.karts) k.endRender();
    const p = this.player;
    this.engine.update(this.state === 'intro' ? 0 : p.speed, {
      boosting: p.boostTime > 0, offroad: p.offroad, grounded: p.onGround, running: this.state === 'race' || this.state === 'countdown',
    });
  }

  // ------------------------------------------------------------------ comandi

  setupInput() {
    this.steerPointer = null;
    this.steerX = 0;
    this.steerRaw = 0;
    this.keys = this.input.keyboard?.addKeys('LEFT,RIGHT,A,D,SPACE,X,UP,W,P,ESC') ?? null;
    this.input.on('pointerdown', (p) => this.pointerDown(p));
    this.input.on('pointermove', (p) => this.pointerMove(p));
    this.input.on('pointerup', (p) => this.pointerUp(p));
    this.input.on('pointerupoutside', (p) => this.pointerUp(p));
    const kb = this.input.keyboard;
    kb?.on('keydown-SPACE', () => this.tapScreen());
    for (const key of ['X', 'UP', 'W']) kb?.on(`keydown-${key}`, () => this.pressItem());
    for (const key of ['P', 'ESC']) kb?.on(`keydown-${key}`, () => (this.paused ? this.resumeGame() : this.pauseGame()));
  }

  // Tocco sullo schermo (fuori dallo sterzo e dall'oggetto): salta il volo iniziale, partenza razzo
  // durante il conto alla rovescia.
  tapScreen() {
    if (this.paused) return;
    if (this.state === 'intro') {
      this.startCountdown();
      return;
    }
    if (this.state === 'countdown' && this.rocketPress == null) this.rocketPress = this.stateTime;
  }

  pressItem() {
    if (this.paused || this.state !== 'race') return;
    if (this.player.item) this.player.input.item = true;
  }

  inCircle(p, c) {
    return c && (p.x - c.x) ** 2 + (p.y - c.y) ** 2 <= (c.r + 10) ** 2;
  }

  pointerDown(p) {
    if (this.paused || this.standings) return;
    if (this.state === 'intro') {
      this.startCountdown();
      return;
    }
    const L = this.L;
    if (this.inCircle(p, L.item)) {
      this.pressItem();
      return;
    }
    if (p.y > L.padTop && !this.steerPointer) {
      this.steerPointer = { id: p.id, x0: p.x, y0: p.y, flicked: false };
      this.steerX = 0;
      this.steerRaw = 0;
      // anche il pollice appoggiato sullo sterzo vale per la partenza razzo
      if (this.state === 'countdown' && this.rocketPress == null) this.rocketPress = this.stateTime;
      return;
    }
    this.tapScreen();
  }

  pointerMove(p) {
    const s = this.steerPointer;
    if (!s || p.id !== s.id) return;
    // il centro dello sterzo segue il pollice se va oltre il fondo corsa (così si torna dritti in fretta)
    const max = STEER_PX * 1.1;
    if (Math.abs(p.x - s.x0) > max) s.x0 = p.x - Math.sign(p.x - s.x0) * max;
    const u = clamp((p.x - s.x0) / STEER_PX, -1, 1);
    this.steerRaw = u;
    // poco sensibile vicino al centro, pieno solo in fondo
    this.steerX = Math.sign(u) * Math.abs(u) ** STEER_CURVE;
    if (!s.flicked && s.y0 - p.y > 60) {
      s.flicked = true;
      this.pressItem();
    }
  }

  pointerUp(p) {
    if (this.steerPointer && p.id === this.steerPointer.id) {
      this.steerPointer = null;
      this.steerX = 0;
      this.steerRaw = 0;
    }
  }

  // Sterzo: dal pollice sulla striscia (o dalle frecce della tastiera, per provare).
  readInput() {
    const k = this.keys;
    let steer = this.steerPointer ? this.steerX : 0;
    if (k) {
      if (k.LEFT.isDown || k.A.isDown) steer = -1;
      if (k.RIGHT.isDown || k.D.isDown) steer = 1;
    }
    this.player.input.steer = steer;
  }

  // ------------------------------------------------------------------ interfaccia

  createHud() {
    this.hud?.destroy(true);
    this.hud = this.add.container(0, 0).setDepth(100);
    const W = this.scale.width;
    const H = this.scale.height;
    const safe = getSafeArea();
    const left = safe.left + 10;
    const right = W - safe.right - 10;
    const top = safe.top + 8;
    const bottom = H - safe.bottom - 8;
    const L = { W, H, left, right, top, bottom, cx: W / 2 };
    this.L = L;
    const add = (o) => {
      this.hud.add(o);
      return o;
    };
    // pausa
    this.pauseButton = add(new PixelButton(this, left + 22, top + 22, { width: 44, height: 44, label: 'II', fontSize: TEXT_SIZE.small, onClick: () => this.pauseGame() }));
    // oggetto
    L.itemBox = { x: left + 56 + 34, y: top + 34 };
    const box = add(this.add.graphics());
    box.fillStyle(hex(COLORS.ink), 0.7).fillRoundedRect(L.itemBox.x - 32, L.itemBox.y - 32, 64, 64, 10);
    box.lineStyle(3, 0xffffff, 0.9).strokeRoundedRect(L.itemBox.x - 32, L.itemBox.y - 32, 64, 64, 10);
    this.itemImage = add(this.add.image(L.itemBox.x, L.itemBox.y, 'kart:items', 0).setScale(2).setVisible(false));
    this.itemCount = add(pixelText(this, L.itemBox.x + 28, L.itemBox.y + 28, '', { size: TEXT_SIZE.small }).setOrigin(1, 1).setStroke(COLORS.ink, 4));
    // monete
    add(this.add.image(left + 8, top + 82, 'kart:coin').setScale(2).setOrigin(0, 0.5));
    this.coinText = add(pixelText(this, left + 36, top + 83, '0', { size: TEXT_SIZE.normal }).setOrigin(0, 0.5).setStroke(COLORS.ink, 6));
    // posizione, giro, tempo
    this.placeText = add(pixelText(this, right, top + 2, '8', { size: 48 }).setOrigin(1, 0).setStroke(COLORS.ink, 10));
    this.placeSuffix = add(pixelText(this, right, top + 4, '°', { size: TEXT_SIZE.normal }).setOrigin(0, 0).setStroke(COLORS.ink, 6));
    this.lapText = add(pixelText(this, right, top + 62, '', { size: TEXT_SIZE.small }).setOrigin(1, 0).setStroke(COLORS.ink, 4));
    this.timeText = add(pixelText(this, right, top + 76, '', { size: TEXT_SIZE.small, color: COLORS.mist }).setOrigin(1, 0).setStroke(COLORS.ink, 4));
    // minimappa
    this.createMinimap(right - 92, top + 94, 92);
    // comandi
    // sterzo largo quanto lo schermo, in basso; il pulsante dell'oggetto sopra, a destra
    L.pad = { x: left, y: bottom - 96, w: right - left, h: 96 };
    L.padTop = L.pad.y - 36;
    L.item = { x: right - 36, y: L.pad.y - 52, r: 34 };
    this.controls = this.add.container(0, 0);
    this.hud.add(this.controls);
    const pad = this.add.graphics();
    pad.fillStyle(0x000000, 0.22).fillRoundedRect(L.pad.x, L.pad.y, L.pad.w, L.pad.h, 22);
    pad.lineStyle(2, 0xffffff, 0.35).strokeRoundedRect(L.pad.x, L.pad.y, L.pad.w, L.pad.h, 22);
    const cy = L.pad.y + L.pad.h / 2;
    pad.fillStyle(0xffffff, 0.55);
    pad.fillTriangle(L.pad.x + 16, cy, L.pad.x + 34, cy - 14, L.pad.x + 34, cy + 14);
    pad.fillTriangle(L.pad.x + L.pad.w - 16, cy, L.pad.x + L.pad.w - 34, cy - 14, L.pad.x + L.pad.w - 34, cy + 14);
    this.controls.add(pad);
    this.knob = this.add.graphics();
    this.controls.add(this.knob);
    this.controls.add(pixelText(this, L.pad.x + L.pad.w / 2, L.pad.y - 6, this.def.rails ? 'CAMBIA ROTAIA' : 'STERZO', { size: TEXT_SIZE.small, color: COLORS.white }).setOrigin(0.5, 1).setStroke(COLORS.ink, 4).setAlpha(0.8));
    this.itemGfx = this.add.graphics();
    this.controls.add(this.itemGfx);
    this.itemButtonIcon = this.add.image(L.item.x, L.item.y, 'kart:items', 0).setScale(1.5).setAlpha(0.9);
    this.controls.add(this.itemButtonIcon);
    // freccia dello scambio in arrivo (solo sulle rotaie, updateSwitchHint)
    this.switchHint = this.def.rails ? add(this.add.graphics()) : null;
    // scritte al centro, linee della velocità, flash
    this.speedLines = add(this.add.graphics());
    this.flashLayer = add(this.add.container(0, 0));
    this.messageLayer = add(this.add.container(0, 0));
    this.tags = [];
    // nome della pista durante il volo iniziale
    if (this.state === 'intro') {
      this.introTitle = add(this.add.container(0, 0));
      const y = Math.round(H * 0.3);
      const g = this.add.graphics();
      g.fillStyle(hex(COLORS.ink), 0.65).fillRect(0, y - 40, W, 92);
      this.introTitle.add([
        g,
        pixelText(this, W / 2, y - 18, 'AYO KART', { size: TEXT_SIZE.big, color: COLORS.gold }).setOrigin(0.5).setStroke(COLORS.ink, 8),
        // (un nome lungo, es. Ayolandia Beach, col font piccolo se non ci sta)
        pixelText(this, W / 2, y + 16, this.def.name, { size: textWidth(this.def.name, TEXT_SIZE.normal) > W - 24 ? TEXT_SIZE.small : TEXT_SIZE.normal }).setOrigin(0.5).setStroke(COLORS.ink, 6),
        pixelText(this, W / 2, y + 38, `${this.def.laps} giri · ${this.karts.length} piloti · ${VEHICLE_NAMES[this.def.vehicle].toLowerCase()}`, { size: TEXT_SIZE.small, color: COLORS.mist }).setOrigin(0.5),
      ]);
      this.skipButton = add(pixelText(this, W / 2, bottom - 170, 'Tocca per iniziare', { size: TEXT_SIZE.small, color: COLORS.white }).setOrigin(0.5).setStroke(COLORS.ink, 4));
      this.tweens.add({ targets: this.skipButton, alpha: 0.3, yoyo: true, repeat: -1, duration: 600 });
    }
    this.refreshItem();
  }

  createMinimap(x, y, size) {
    const T = this.track;
    let minX = Infinity;
    let maxX = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;
    for (const s of T.samples) {
      minX = Math.min(minX, s.pos.x);
      maxX = Math.max(maxX, s.pos.x);
      minZ = Math.min(minZ, s.pos.z);
      maxZ = Math.max(maxZ, s.pos.z);
    }
    const k = (size - 12) / Math.max(maxX - minX, maxZ - minZ);
    const ox = x + (size - (maxX - minX) * k) / 2;
    const oy = y + (size - (maxZ - minZ) * k) / 2;
    // vista dall'alto: x verso destra, z verso il basso
    this.mapAt = (px, pz) => ({ x: ox + (px - minX) * k, y: oy + (pz - minZ) * k });
    const g = this.add.graphics();
    g.fillStyle(hex(COLORS.ink), 0.45).fillRoundedRect(x - 4, y - 4, size + 8, size + 8, 8);
    for (const [w, c, a] of [[6, 0x1a1c2c, 0.8], [3, 0xffffff, 0.85]]) {
      g.lineStyle(w, c, a);
      g.beginPath();
      T.samples.forEach((s, i) => {
        if (i % 4) return;
        const p = this.mapAt(s.pos.x, s.pos.z);
        if (i === 0 || s.gap) g.moveTo(p.x, p.y);
        else g.lineTo(p.x, p.y);
      });
      const first = this.mapAt(T.samples[0].pos.x, T.samples[0].pos.z);
      g.lineTo(first.x, first.y);
      g.strokePath();
    }
    const start = this.mapAt(T.samples[0].pos.x, T.samples[0].pos.z);
    g.fillStyle(0xffd23f, 1).fillRect(start.x - 3, start.y - 3, 6, 6);
    this.hud.add(g);
    this.mapDots = this.add.graphics();
    this.hud.add(this.mapDots);
  }

  setControlsVisible(v) {
    this.controls?.setVisible(v);
  }

  refreshItem() {
    const p = this.player;
    const id = p?.item;
    if (!this.itemImage) return;
    if (p.rolling > 0) return;
    this.itemImage.setVisible(Boolean(id));
    if (id) this.itemImage.setFrame(ITEMS[id].frame);
    this.itemCount.setText(id && p.itemUses > 1 ? `x${p.itemUses}` : '');
  }

  updateHud(dt) {
    const p = this.player;
    const L = this.L;
    // oggetto: slot machine mentre gira
    if (p.rolling > 0) {
      this.itemImage.setVisible(true);
      const f = Math.floor(performance.now() / 70) % ITEM_ORDER.length;
      if (f !== this.rollFrame) {
        this.rollFrame = f;
        this.itemImage.setFrame(f);
        playSfx('tick');
      }
      this.itemCount.setText('');
    } else if (this.itemShown !== `${p.item}:${p.itemUses}`) {
      this.itemShown = `${p.item}:${p.itemUses}`;
      this.refreshItem();
    }
    this.coinText.setText(String(p.coins)).setColor(p.coins >= 10 ? COLORS.gold : COLORS.white);
    const place = p.finished ? p.finalPlace : p.place;
    const colors = ['#ffd23f', '#dfe6f0', '#e0904a'];
    this.placeText.setText(String(place)).setColor(colors[place - 1] ?? COLORS.white);
    this.placeSuffix.setPosition(this.placeText.x + 2, this.placeText.y + 2);
    this.placeText.setX(L.right - 18);
    this.placeSuffix.setX(L.right - 16);
    this.lapText.setText(`GIRO ${clamp(p.lap, 1, this.def.laps)}/${this.def.laps}`);
    this.timeText.setText(timeText(p.finished ? p.finishTime : this.raceTime));
    // minimappa
    const g = this.mapDots;
    g.clear();
    for (const k of [...this.karts].reverse()) {
      const m = this.mapAt(k.pos.x, k.pos.z);
      if (k.isPlayer) continue;
      g.fillStyle(hex(k.paint[0]), 1).fillCircle(m.x, m.y, 3);
      g.lineStyle(1, 0x1a1c2c, 1).strokeCircle(m.x, m.y, 3);
    }
    const me = this.mapAt(p.pos.x, p.pos.z);
    g.fillStyle(0xffffff, 1).fillCircle(me.x, me.y, 5);
    g.fillStyle(hex(p.paint[0]), 1).fillCircle(me.x, me.y, 3.5);
    // comandi
    const kg = this.knob;
    kg.clear();
    // il pomello segue il pollice
    const raw = this.steerPointer ? this.steerRaw : this.player.input.steer;
    const cx = L.pad.x + L.pad.w / 2 + raw * (L.pad.w / 2 - 40);
    const cy = L.pad.y + L.pad.h / 2;
    kg.fillStyle(0xffffff, this.steerPointer ? 0.85 : 0.5).fillCircle(cx, cy, 26);
    kg.lineStyle(3, 0x1a1c2c, 0.6).strokeCircle(cx, cy, 26);
    const ig = this.itemGfx;
    ig.clear();
    const ready = p.item && p.rolling <= 0;
    ig.fillStyle(ready ? 0xffd23f : 0x1a1c2c, ready ? 0.85 : 0.4).fillCircle(L.item.x, L.item.y, L.item.r);
    ig.lineStyle(3, 0xffffff, ready ? 0.95 : 0.35).strokeCircle(L.item.x, L.item.y, L.item.r);
    this.itemButtonIcon.setVisible(Boolean(ready));
    if (ready) this.itemButtonIcon.setFrame(ITEMS[p.item].frame);
    // linee della velocità durante il turbo
    const sl = this.speedLines;
    sl.clear();
    if (p.boostTime > 0 && this.state === 'race') {
      sl.lineStyle(2, 0xffffff, 0.35);
      for (let i = 0; i < 14; i++) {
        const a = Math.random() * Math.PI * 2;
        const r0 = Math.max(L.W, L.H) * (0.38 + Math.random() * 0.1);
        const r1 = r0 + 40 + Math.random() * 70;
        const cxs = L.W / 2;
        const cys = L.H * 0.45;
        sl.lineBetween(cxs + Math.cos(a) * r0, cys + Math.sin(a) * r0, cxs + Math.cos(a) * r1, cys + Math.sin(a) * r1);
      }
    }
    this.updateSwitchHint();
    this.updateFlash();
    this.updateTags();
    this.updateMessages(dt);
    // contromano
    if (p.wrongWay > 1.2 && this.state === 'race' && !this.wrongShown) {
      this.wrongShown = true;
      this.message('CONTROMANO!', '#ff5a6a', 1.5, 'Girati!');
    }
    if (p.wrongWay === 0) this.wrongShown = false;
    if (this.introTitle && this.state !== 'intro') {
      this.tweens.add({ targets: [this.introTitle, this.skipButton], alpha: 0, duration: 300 });
      this.introTitle = null;
    }
  }

  // Sulle rotaie: quando arriva uno scambio, una freccia grande dalla sua parte (dorata quando è già scelto).
  updateSwitchHint() {
    const g = this.switchHint;
    if (!g) return;
    g.clear();
    const p = this.player;
    const sw = this.state === 'race' ? p.nextSwitch() : null;
    if (!sw || sw.auto) return;
    const L = this.L;
    const chosen = p.armed === sw;
    const x = L.cx + sw.dir * Math.min(120, L.W * 0.3);
    const y = L.H * 0.5;
    const s = chosen ? 1.25 : 1 + Math.sin(performance.now() / 70) * 0.1;
    const arrow = (dx, color, alpha, k) => {
      g.fillStyle(color, alpha).fillTriangle(x + (dx + 17 * k) * sw.dir * s, y, x + (dx - 11 * k) * sw.dir * s, y - 20 * k * s, x + (dx - 11 * k) * sw.dir * s, y + 20 * k * s);
    };
    for (const dx of [-12, 12]) {
      arrow(dx, 0x1a1c2c, 0.85, 1.3);
      arrow(dx, chosen ? 0xffd23f : 0xffffff, 1, 0.95);
    }
  }

  // Lacca in faccia: lo schermo si copre di chiazze colorate che colano piano e spariscono.
  updateFlash() {
    const layer = this.flashLayer;
    if (this.blind <= 0) {
      if (layer.length) layer.removeAll(true);
      return;
    }
    if (!layer.length) layer.add(this.drawSplats());
    const a = Math.min(1, this.blind / 3.6);
    const g = layer.list[0];
    g.setAlpha(Math.min(1, a * 1.6)); // piena per il primo terzo, poi sfuma
    g.y = (1 - a) * this.L.H * 0.08; // la lacca cola verso il basso
  }

  // Chiazze di lacca sparse sullo schermo (un po' a caso, ognuna con gli schizzi intorno e una colata).
  drawSplats() {
    const L = this.L;
    const g = this.add.graphics();
    const cells = [];
    for (let row = 0; row < 3; row++) for (let col = 0; col < 3; col++) cells.push([col, row]);
    // 7 chiazze su 9 caselle: restano un paio di buchi da cui si intravede la pista
    const used = cells.sort(() => Math.random() - 0.5).slice(0, 7);
    // ogni chiazza di un colore, mescolati (due vicine nella lista non sono mai uguali)
    const colors = [...LACCA_COLORS].sort(() => Math.random() - 0.5);
    used.forEach(([col, row], n) => {
      const color = colors[n % colors.length];
      const x = L.W * (0.17 + col * 0.33 + (Math.random() - 0.5) * 0.16);
      const y = L.H * (0.18 + row * 0.27 + (Math.random() - 0.5) * 0.12);
      const r = Math.min(L.W, L.H) * (0.12 + Math.random() * 0.08);
      const drops = [];
      for (let i = 0, n = 5 + Math.floor(Math.random() * 4); i < n; i++) {
        const ang = Math.random() * Math.PI * 2;
        const d = r * (0.75 + Math.random() * 0.45);
        drops.push([x + Math.cos(ang) * d, y + Math.sin(ang) * d, r * (0.22 + Math.random() * 0.28)]);
      }
      const drip = r * (0.9 + Math.random() * 0.9);
      const dripX = x + (Math.random() - 0.5) * r * 0.8;
      const blob = (color, alpha, dx, dy, grow) => {
        g.fillStyle(color, alpha);
        g.fillCircle(x + dx, y + dy, r + grow);
        for (const [px, py, pr] of drops) g.fillCircle(px + dx, py + dy, pr + grow);
        g.fillRect(dripX - r * 0.13 + dx - grow, y + dy, r * 0.26 + grow * 2, drip);
        g.fillCircle(dripX + dx, y + drip + dy, r * 0.17 + grow);
      };
      blob(shade(color, 0.55), 0.9, 3, 4, 2); // ombra
      blob(color, 0.96, 0, 0, 0);
      g.fillStyle(shade(color, 1.55), 1).fillEllipse(x - r * 0.35, y - r * 0.35, r * 0.6, r * 0.35); // riflesso
    });
    return g;
  }

  // Nomi sopra i kart vicini davanti.
  updateTags() {
    const cam = this.world.camera;
    const THREE = this.THREE;
    const v = this.tagV ?? (this.tagV = new THREE.Vector3());
    let used = 0;
    if (this.state === 'race' || this.state === 'countdown') {
      // dal più vicino: un nome che si sovrapporrebbe a uno già scritto non si scrive
      const near = this.karts
        .filter((k) => !k.isPlayer && k.model.root.visible)
        .map((k) => ({ k, d: k.pos.distanceTo(cam.position) }))
        .filter((o) => o.d < 40)
        .sort((a, b) => a.d - b.d);
      const boxes = [];
      for (const { k, d } of near) {
        v.set(k.pos.x, k.pos.y + 2.3, k.pos.z).project(cam);
        if (v.z > 1 || Math.abs(v.x) > 1 || Math.abs(v.y) > 1) continue;
        const text = `${k.place}° ${k.name}`;
        const w = textWidth(text, TEXT_SIZE.small) + 8;
        const x = Math.round(((v.x + 1) / 2) * this.L.W);
        const y = Math.round(((1 - v.y) / 2) * this.L.H);
        const box = { x0: x - w / 2, x1: x + w / 2, y0: y - 14, y1: y };
        if (boxes.some((b) => b.x0 < box.x1 && box.x0 < b.x1 && b.y0 < box.y1 && box.y0 < b.y1)) continue;
        boxes.push(box);
        let t = this.tags[used];
        if (!t) {
          t = pixelText(this, 0, 0, '', { size: TEXT_SIZE.small }).setOrigin(0.5, 1).setStroke(COLORS.ink, 4);
          this.hud.add(t);
          this.tags.push(t);
        }
        t.setText(text);
        t.setPosition(x, y);
        t.setAlpha(clamp((40 - d) / 12, 0, 1));
        t.setVisible(true);
        used += 1;
      }
    }
    for (let i = used; i < this.tags.length; i++) this.tags[i].setVisible(false);
  }

  // Scritta grande al centro (conto alla rovescia).
  bigNumber(text, color) {
    const L = this.L;
    const t = pixelText(this, L.W / 2, L.H * 0.36, text, { size: 64 }).setOrigin(0.5).setStroke(COLORS.ink, 12).setColor(color);
    this.messageLayer.add(t);
    t.setScale(1.6);
    this.tweens.add({ targets: t, scale: 1, duration: 220, ease: 'Back.easeOut' });
    this.tweens.add({ targets: t, alpha: 0, delay: 650, duration: 300, onComplete: () => t.destroy() });
  }

  // Scritta a metà schermo per qualche secondo (una alla volta).
  message(text, color = COLORS.white, time = 1.4, sub = null) {
    const L = this.L;
    for (const m of this.messages) m.objects.forEach((o) => o.destroy());
    this.messages = [];
    const y = Math.round(L.H * 0.28);
    const a = pixelText(this, L.W / 2, y, text, { size: TEXT_SIZE.big }).setOrigin(0.5).setStroke(COLORS.ink, 8).setColor(color);
    const objects = [a];
    if (sub) objects.push(pixelText(this, L.W / 2, y + 28, sub, { size: TEXT_SIZE.small }).setOrigin(0.5).setStroke(COLORS.ink, 4));
    this.messageLayer.add(objects);
    // una scritta lunga (es. "SCHIACCIATA INFUOCATA!") si rimpicciolisce per stare nello schermo
    const fit = Math.min(1, (L.W - 24) / a.width);
    a.setScale(1.3 * fit);
    this.tweens.add({ targets: a, scale: fit, duration: 200, ease: 'Back.easeOut' });
    this.messages.push({ objects, time });
  }

  updateMessages(dt) {
    for (const m of [...this.messages]) {
      m.time -= dt;
      if (m.time < 0.3) m.objects.forEach((o) => o.setAlpha(Math.max(0, m.time / 0.3)));
      if (m.time <= 0) {
        m.objects.forEach((o) => o.destroy());
        this.messages.splice(this.messages.indexOf(m), 1);
      }
    }
  }

  // ------------------------------------------------------------------ classifica finale

  showStandings() {
    this.updatePlaces();
    // chi non è ancora arrivato: tempo stimato da quanto gli manca
    const avg = this.player.finishTime / (this.track.n * this.def.laps);
    for (const k of this.sorted) {
      if (k.finished) continue;
      const left = this.def.laps * this.track.n - Math.max(0, k.progress);
      k.estimate = this.raceTime + left * avg * 1.05;
    }
    const L = this.L;
    const layer = this.add.container(0, 0).setDepth(500);
    this.standings = layer;
    // musichetta della classifica, in loop finché non si tocca "Continua"
    this.music?.stop(0.1);
    this.music = playMusic('kartStandings');
    this.setControlsVisible(false);
    layer.add(this.add.rectangle(0, 0, L.W, L.H, hex(COLORS.ink), 0.86).setOrigin(0).setInteractive());
    const top = L.top + 8;
    layer.add(pixelText(this, L.W / 2, top + 8, 'CLASSIFICA', { size: TEXT_SIZE.big, color: COLORS.gold }).setOrigin(0.5, 0));
    const rows = this.sorted;
    const rowH = Math.min(34, Math.floor((L.H - top - 160) / rows.length));
    const w = Math.min(360, L.right - L.left);
    const x0 = Math.round(L.W / 2 - w / 2);
    rows.forEach((k, i) => {
      const y = top + 52 + i * rowH;
      const g = this.add.graphics();
      g.fillStyle(k.isPlayer ? 0x2f5fae : 0x333c57, k.isPlayer ? 0.95 : 0.6).fillRoundedRect(x0, y, w, rowH - 4, 6);
      const face = this.add.image(x0 + 50, y + (rowH - 4) / 2, k.faceKey).setScale(Math.max(1, Math.floor((rowH - 4) / 16) / 2));
      const color = ['#ffd23f', '#dfe6f0', '#e0904a'][i] ?? COLORS.white;
      const t = k.finished ? timeText(k.finishTime) : `~${timeText(k.estimate)}`;
      layer.add([
        g,
        pixelText(this, x0 + 8, y + (rowH - 4) / 2, `${i + 1}`, { size: TEXT_SIZE.normal, color }).setOrigin(0, 0.5),
        face,
        pixelText(this, x0 + 70, y + (rowH - 4) / 2, k.name, { size: TEXT_SIZE.small }).setOrigin(0, 0.5),
        pixelText(this, x0 + w - 8, y + (rowH - 4) / 2, t, { size: TEXT_SIZE.small, color: COLORS.mist }).setOrigin(1, 0.5),
      ]);
    });
    const p = this.player;
    const btnY = Math.min(L.bottom - 32, top + 52 + rows.length * rowH + 44);
    layer.add(new PixelButton(this, L.W / 2, btnY, {
      width: evenDown(Math.min(260, w)), height: 56, label: 'Continua', fontSize: TEXT_SIZE.normal,
      face: COLORS.grass, faceLight: COLORS.grassLight, textColor: COLORS.ink,
      onClick: () => this.finish(),
    }));
  }

  finish() {
    if (this.finishing) return;
    this.finishing = true;
    const p = this.player;
    const place = p.finalPlace ?? p.place;
    const timeMs = Math.round((p.finishTime || this.raceTime) * 1000);
    const newBestTime = p.finishTime > 0 && submitKartTime(this.def.id, timeMs);
    goTo(this, 'Results', {
      minigameId: this.minigameId,
      score: POSITION_POINTS[place - 1] * 200 + p.coinsTotal * 15,
      stats: {
        position: place,
        racers: this.karts.length,
        coins: p.coinsTotal,
        timeMs,
        // record di Ayo su questo circuito (miglior tempo, salvato in kartTimes), mostrato nei Risultati
        bestTimeMs: getKartTime(this.def.id),
        newBestTime,
        bestLapMs: Math.round((p.bestLap || 0) * 1000),
        track: this.def.name,
        circuit: this.def.id,
        podium: this.sorted.slice(0, 3).map((k) => k.id),
      },
    });
  }

  // ------------------------------------------------------------------ pausa e sistema

  pauseGame() {
    if (this.paused || this.standings || this.state === 'intro') return;
    this.paused = true;
    this.engine.silence();
    this.tweens.pauseAll();
    this.time.paused = true;
    const L = this.L;
    const layer = this.add.container(0, 0).setDepth(7000);
    this.pauseLayer = layer;
    layer.add(this.add.rectangle(0, 0, L.W, L.H, hex(COLORS.ink), 0.82).setOrigin(0).setInteractive());
    let y = Math.round(L.H * 0.3);
    layer.add(pixelText(this, L.W / 2, y, 'PAUSA', { size: TEXT_SIZE.big }).setOrigin(0.5));
    const w = evenDown(Math.min(260, L.W - 64));
    y += 76;
    layer.add(new PixelButton(this, L.W / 2, y, {
      width: w, height: 56, label: 'Riprendi', fontSize: TEXT_SIZE.normal, face: COLORS.grass, faceLight: COLORS.grassLight, textColor: COLORS.ink,
      onClick: () => this.resumeGame(),
    }));
    y += 72;
    layer.add(new PixelButton(this, L.W / 2, y, {
      width: w, height: 56, label: 'Ricomincia', fontSize: TEXT_SIZE.normal, onClick: () => goTo(this, 'AyoKart', { minigameId: this.minigameId, circuit: this.circuitId, models: null }),
    }));
    y += 72;
    layer.add(new PixelButton(this, L.W / 2, y, {
      width: w, height: 56, label: 'Esci', fontSize: TEXT_SIZE.normal, face: COLORS.red, faceLight: COLORS.orange, onClick: () => goTo(this, 'Minigames'),
    }));
    y += 52;
    layer.add(pixelText(this, L.W / 2, y, 'Uscendo la gara non conta\ne non vinci Ayocoins.', { size: TEXT_SIZE.small, color: COLORS.mist, align: 'center' }).setOrigin(0.5, 0));
  }

  resumeGame() {
    if (!this.paused) return;
    this.paused = false;
    this.tweens.resumeAll();
    this.time.paused = false;
    this.pauseLayer?.destroy(true);
    this.pauseLayer = null;
    this.steerPointer = null;
    this.steerX = 0;
    this.steerRaw = 0;
  }

  setupSystemEvents() {
    const onHidden = () => this.pauseGame();
    const onResize = () => {
      clearTimeout(this.resizeTimer);
      this.resizeTimer = setTimeout(() => {
        if (!this.sys.isActive()) return;
        this.world.resize(this.scale.width, this.scale.height);
        this.createHud();
        if (this.state === 'finished' || this.standings) this.setControlsVisible(false);
      }, 150);
    };
    this.game.events.on(Phaser.Core.Events.HIDDEN, onHidden);
    this.game.events.on(Phaser.Core.Events.BLUR, onHidden);
    this.scale.on('resize', onResize);
    this.events.once('shutdown', () => {
      this.game.events.off(Phaser.Core.Events.HIDDEN, onHidden);
      this.game.events.off(Phaser.Core.Events.BLUR, onHidden);
      this.scale.off('resize', onResize);
      clearTimeout(this.resizeTimer);
      this.music?.stop(0.2);
      this.music = null;
      this.engine.stop();
      this.items.dispose();
      for (const k of this.karts) k.model.dispose();
      this.world.destroy();
      this.world = null;
      this.tweens.resumeAll();
      this.time.paused = false;
    });
  }
}

