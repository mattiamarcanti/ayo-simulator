// Ayo Volley: pallavolo 3 contro 3 in 3D (three.js, vedi View3D.js e Player3D.js).
// Le squadre e il campo (indoor o beach) si scelgono prima, in VolleySetupScene: la tua squadra gioca
// nella metà campo vicina alla telecamera, gli avversari del computer di là dalla rete.
//
// Come si gioca:
// - battuta: tocchi un punto del campo avversario, poi fermi l'indicatore;
// - ricezione: tocchi lo schermo quando il cerchio a terra si chiude (e la barra è sul verde);
// - secondo tocco: solo palleggio. Tocchi il compagno a cui alzarla e fermi l'indicatore;
// - terzo tocco: sempre schiacciata. Tocchi un punto del campo avversario e fermi l'indicatore
//   (il computer ogni tanto fa anche la palla corta).
// Gli indicatori sono come quelli di NBA 2K: rosso (sbagliato), giallo (buono, il più comune) e una
// striscia verde (tempismo perfetto). Il risultato dipende dall'indicatore, dalla statistica del giocatore
// (characters.js) e, per l'attacco, dalla qualità del palleggio. Si sbaglia (rete, fuori, ricezione
// persa) solo sul rosso (ERRORS): sul giallo la palla va sempre di là, solo meno precisa e meno forte,
// quindi è più difficile fare punto; il muro del computer può fermare le schiacciate gialle e rosse
// (poi sta alla difesa avversaria prenderla).
// Il verde non è sempre nello stesso punto della barra (METER.target), quindi non si va "a memoria".
// Chi non tocca la palla si muove da solo: la difesa si abbassa, un giocatore di prima linea va a muro
// davanti a chi schiaccia e salta con lui (il muro del computer può fermare le tue schiacciate).
// Vince chi arriva a WIN_POINTS con almeno due punti di vantaggio (al massimo MAX_POINTS).
//
// Il gioco ragiona sul piano del campo: (x, y) è il punto a terra, z l'altezza (misure in L, courtLayout).
// View3D lo disegna in 3D e converte i punti del campo in punti dello schermo (toScreen) e viceversa
// (groundAt): sopra il 3D Phaser disegna punteggio, pannello, indicatori, frecce e scritte (misure in U).
// Lo scambio è scritto come una sequenza (funzioni async) che aspetta il tempo di gioco:
// quando il gioco si ferma per una scelta (speed = 0) tutto si ferma, giocatori e pallone compresi.
import { COLORS, TEXT_SIZE } from '../../config.js';
import { playSfx } from '../../audio/sfx.js';
import { AYO_ID, characterName, characterStats, faceTexture, getCharacter, modelPath } from '../../characters.js';
import { getEquipped, getRecord, getVolleySetup } from '../../save.js';
import { enterScene, goTo } from '../../scenes/nav.js';
import { PixelButton } from '../../ui/Button.js';
import { getSafeArea } from '../../ui/safeArea.js';
import { pixelText, textWidth } from '../../ui/text.js';
import { evenDown, hex } from '../../utils.js';
import { KITS, createVolleyTextures, kitFor } from './art.js';
import { Player3D } from './Player3D.js';
import { createVRM, isThreeLoaded, loadThree, modelProgress, preloadModel } from './three.js';
import { createProgressBar } from '../../ui/progressBar.js';
import { View3D } from './View3D.js';
import { currentMatch } from '../../online/matchLink.js';
import { ayoNameFor } from './onlineMatch.js';
import { ONLINE_METHODS } from './onlinePlay.js';

export const MINIGAME_ID = 'ayo_volley';

const WIN_POINTS = 11;
const MAX_POINTS = 15;
// altezza della riga con faccia e nome di chi ha fatto punto, sotto la scritta del punto (banner)
const BANNER_ROW = 70;
// altezze in pixel prima dell'ingrandimento
const NET_H = 56; // altezza della rete
const SPIKE_JUMP = 32; // salto della schiacciata (in media: ognuno salta a modo suo, vedi createPlayers)
const BLOCK_JUMP = 22; // salto del muro
const BLOCK_UP = 0.26; // tempo di salita del muro
const SET_JUMP = 12; // palleggio in salto
const BALL_R = 7;
// Gravità del pallone (pixel/s²): ogni volo è una parabola vera, con la stessa gravità per tutti i colpi.
// È un po' meno di quella vera (circa 510 con un giocatore alto 100 pixel): le palle alte si leggono meglio.
const GRAVITY = 420;
// Rimbalzi a terra: quanta velocità resta in verticale e in orizzontale a ogni rimbalzo.
const BOUNCE = { up: 0.5, along: 0.65, min: 45 };
// numeri di maglia, nell'ordine della schermata iniziale
const NUMBERS = { home: [10, 7, 4], away: [3, 8, 12] };
// misure del campo (pixel del disegno): larghezza e lunghezza di una metà
const COURT_W = 270;
const HALF = 220;
const FLOOR_MARGIN = 130; // pavimento attorno al campo
const HUD_H = 44;
// pannello in basso: solo la scritta su cosa fare (titolo e al massimo due righe di spiegazione)
const PANEL_PAD = 8;
const PANEL_H = PANEL_PAD + 16 + 6 + 2 * 12 + PANEL_PAD;
// posti in campo (squadra in basso): fx = da sinistra a destra, d = distanza dalla rete in mezzi campi.
// Un alzatore avanti e due attaccanti dietro, larghi: 0 dietro a destra (batte), 1 avanti (alzatore,
// un po' a destra del centro), 2 dietro a sinistra. Chi schiaccia viene avanti al momento dell'alzata.
const SPOTS = [
  { fx: 0.76, d: 0.64 },
  { fx: 0.56, d: 0.2 },
  { fx: 0.24, d: 0.6 },
];
const FRONT_ROW = [1];
// chi schiaccia sta almeno così lontano dall'alzatore (in larghezze del campo)
const SPREAD = 0.3;
// dove va in campo, all'inizio, ciascun giocatore della squadra scelta (nell'ordine della schermata iniziale)
const LINEUP_SLOTS = [2, 1, 0];
// tempi della schiacciata
const T_LOAD = 0.16;
const T_UP = 0.3;
// Indicatore stile NBA 2K: la barra si riempie in `fill` secondi e il verde è a `target`.
// Larghezza (mezza) delle zone verde e gialla, che cresce un po' con la statistica del giocatore.
// Il verde non è sempre nello stesso punto: a ogni barra cade a caso tra target[0] e target[1].
const METER = { fill: 0.82, target: [0.64, 0.86], green: 0.0105, greenStat: 0.0105, yellow: 0.09, yellowStat: 0.045 };
// Esito della barra, scritto in basso a destra quando la fermi (il rosso dice se eri in anticipo o in ritardo).
const GRADES = {
  green: { label: 'PERFETTO!', color: '#7dff6b' },
  yellow: { label: 'BUONO', color: '#ffd23f' },
  early: { label: 'TROPPO PRESTO', color: '#ff5a6a' },
  late: { label: 'TROPPO TARDI', color: '#ff5a6a' },
};
// Probabilità di sbagliare (rete o fuori) a seconda del colore preso. Si sbaglia solo sul rosso:
// sul giallo e sul verde la palla va sempre di là (o all'alzatore, per la ricezione). Il giallo è solo
// meno preciso e meno forte, quindi è più difficile fare punto. La ricezione rossa è sempre palla persa.
const ERRORS = {
  serve: { green: 0, yellow: 0, red: 0.5 },
  jumpServe: { green: 0, yellow: 0, red: 0.55 },
  spike: { green: 0, yellow: 0, red: 0.5 },
  tip: { green: 0, yellow: 0, red: 0.3 },
  set: { green: 0, yellow: 0, red: 2 / 3 }, // rosso: 2 volte su 3 in rete o fuori, altrimenti alzata scarsa
};
// Fortuna: la forza di ogni colpo varia un po' a caso, e chi difende ha sempre almeno DIG_MIN
// di possibilità di prendere la palla (e al massimo DIG_MAX).
const LUCK = { min: 0.85, max: 1.12 };
const DIG_MIN = 0.16;
// Il computer: sbaglia meno (errors), colpisce più forte (power), difende meglio (dig); la sua
// ricezione, quando la prende, schizza via solo sul rosso e solo a volte (shank).
const CPU = { errors: 0.7, power: 1.1, dig: 0.2, shank: 0.6 };
// Probabilità che il muro del computer fermi una tua schiacciata: mai sul verde, 1 volta su 5 sul giallo,
// 3 su 10 sul rosso (se non è già finita in rete o fuori).
const BLOCK = { green: 0, yellow: 0.2, red: 0.3 };
// Dove il pallone tocca il giocatore in ogni posa: sulle braccia unite (bagher), tra le mani
// (palleggio) o sulla mano destra (schiacciata, battuta); `up` = quanto sta sopra (il raggio del pallone).
const TOUCH = {
  BUMP_HIT: { at: 'platform', up: BALL_R }, DIG_HIT: { at: 'platform', up: BALL_R },
  SET_HIT: { at: 'hands', up: BALL_R - 2 }, JSET_HIT: { at: 'hands', up: BALL_R - 2 },
};
const HAND_TOUCH = { at: 'handF', up: 3 };
const DIG_MAX = 0.95;
const RING_LEAD = 0.95;
// chi riceve si mette con le braccia unite (bagher) solo poco prima che arrivi la palla
export const PREP_LEAD = 0.4;
// l'alzata va verso la rete, a questa distanza (in mezzi campi): chi è dietro viene avanti a schiacciare
const ATTACK_D = 0.3;
// chi aspetta (pronto o in difesa) segue la palla con dei passi laterali, al massimo di tanto
const FOLLOW = { x: 0.3, maxX: 24, y: 0.08, maxY: 10, speed: 70 };
// trascinare i propri giocatori col dito: quanto vicino al giocatore (pixel sullo schermo) va il dito
const DRAG_PICK = 34;
// online: dopo quanto si parte da soli (ms)
const ONLINE_START_MS = 2500;

const other = (team) => (team === 'home' ? 'away' : 'home');

// Prepara i personaggi 3D fatti con VRoid Studio (file .vrm) delle due squadre: { home: [vrm|null x3], away: [...] }.
// null = il personaggio non ha il modello: si usa il corpo disegnato nel codice.
// onProgress(da 0 a 1) racconta quanto manca: three.js, poi i file da scaricare (la parte più lunga,
// misurata in byte) e infine i personaggi da preparare, uno per giocatore.
export async function loadVolleyModels(setup, onProgress = null) {
  // setup.paths (partita online): i modelli scelti per ciascun giocatore (l'Ayo dell'avversario è il suo)
  const pathOf = (team, i, id) => setup.paths?.[team]?.[i] ?? modelPath(id);
  const paths = [...setup.home.map((id, i) => pathOf('home', i, id)), ...setup.away.map((id, i) => pathOf('away', i, id))];
  const files = [...new Set(paths.filter(Boolean))];
  files.forEach(preloadModel);
  let libs = 0;
  let made = 0;
  const DOWNLOAD = 4; // un file da scaricare vale quanto 4 personaggi da preparare
  const report = () => {
    if (!onProgress) return;
    const downloaded = files.reduce((sum, path) => sum + modelProgress(path), 0);
    onProgress((libs + downloaded * DOWNLOAD + made) / (1 + files.length * DOWNLOAD + paths.length));
  };
  const timer = onProgress ? setInterval(report, 50) : null;
  try {
    await loadThree();
    libs = 1;
    const create = (path) =>
      createVRM(path).then((vrm) => {
        made += 1;
        report();
        return vrm;
      });
    const team = (teamId) => Promise.all(setup[teamId].map((id, i) => create(pathOf(teamId, i, id))));
    const [home, away] = await Promise.all([team('home'), team('away')]);
    return { home, away };
  } finally {
    if (timer) clearInterval(timer);
  }
}
const rand = (a, b) => a + Math.random() * (b - a);
// Distanza del punto q dal segmento a-b (sullo schermo).
function segmentDistance(q, a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const u = Math.max(0, Math.min(1, ((q.x - a.x) * dx + (q.y - a.y) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(q.x - (a.x + dx * u), q.y - (a.y + dy * u));
}
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

export class AyoVolleyScene extends Phaser.Scene {
  constructor() {
    super('AyoVolley');
  }

  init(data) {
    this.minigameId = data?.minigameId ?? MINIGAME_ID;
    this.resume = data?.resume ?? null;
    // squadre e campo: { home: [id x3], away: [id x3], mode: 'indoor' | 'beach' }
    this.setup = data?.setup ?? getVolleySetup();
    // personaggi 3D già pronti (da loadVolleyModels); se mancano si preparano in create
    this.models = data?.models ?? null;
    // partita online: il collegamento con l'altro telefono (onlineMatch.js), altrimenti null
    this.online = data?.online ? currentMatch() : null;
    // partita online senza più il collegamento: mai giocarla da soli contro il computer
    this.lostMatch = Boolean(data?.online) && !this.online;
  }

  create() {
    if (this.lostMatch) {
      goTo(this, 'VolleyLobby', { minigameId: this.minigameId });
      return;
    }
    // three.js si carica nella schermata iniziale; se manca (non dovrebbe), lo si carica e si riparte
    // three.js e i personaggi 3D si preparano nella schermata iniziale; se mancano (es. dopo aver
    // girato il telefono) si preparano qui e si riparte
    if (!isThreeLoaded() || !this.models) {
      const data = { minigameId: this.minigameId, setup: this.setup, resume: this.resume, online: Boolean(this.online) };
      this.cameras.main.setBackgroundColor(COLORS.ink);
      const { width, height } = this.scale;
      const bar = createProgressBar(this, width / 2, Math.round(height / 2), Math.min(240, width - 64));
      loadVolleyModels(this.setup, (v) => bar.set(v))
        .then((models) => this.sys.isActive() && this.scene.restart({ ...data, models }))
        .catch(() => bar.fail('Errore nel caricamento'));
      return;
    }
    this.tweens.resumeAll();
    this.time.paused = false;
    createVolleyTextures(this, []);
    this.U = this.computeLayout();
    this.L = this.courtLayout();
    this.state = 'ready';
    // calm: pausa (prima di cominciare e tra un punto e la battuta dopo): i giocatori gironzolano
    this.calm = true;
    this.paused = false;
    this.finished = false;
    this.ended = false;
    this.speed = 1;
    this.gameTime = 0;
    this.realTime = 0;
    this.waiters = new Set();
    this.tapWaiter = null;
    this.ring = null;
    this.meter = null;
    this.drag = null; // il giocatore che stai trascinando col dito
    this.markers = [];
    this.panelObjects = [];
    this.overlay = [];
    const r = this.resume;
    this.score = { home: r?.home ?? 0, away: r?.away ?? 0 };
    // online batte per primo chi ha lanciato la sfida
    this.serving = r?.serving ?? (this.online && !this.online.host ? 'away' : 'home');
    this.forfeit = null; // online: chi vince a tavolino (l'altro è uscito)
    this.stats = r?.stats ?? { points: 0, spikes: 0, aces: 0, perfect: 0, bonus: 0 };

    const U = this.U;
    this.view = new View3D(this, {
      L: this.L,
      mode: this.setup.mode,
      rect: { x: 0, y: U.hudBottom, w: U.W, h: U.panelTop - U.hudBottom },
      netH: NET_H,
    });
    this.createPlayers();
    this.createBall();
    for (const p of this.players) p.watch = this.ball;
    this.createHud();
    this.createPanel();
    this.aim = this.add.graphics().setDepth(4);
    this.ringGfx = this.add.graphics().setDepth(3);
    this.fx = this.add.particles(0, 0, 'volley:dot', {
      speed: { min: 40, max: 160 }, lifespan: 450, alpha: { start: 1, end: 0 }, gravityY: 200, emitting: false,
    }).setDepth(3000);
    this.setupInput();
    this.setupSystemEvents();
    if (this.online) this.setupOnline();
    this.placeForServe(true);
    this.showStart();
    enterScene(this);
  }

  // ------------------------------------------------------------------ misure

  // Misure dello schermo: punteggio in alto, pannello in basso, il 3D in mezzo.
  computeLayout() {
    const W = this.scale.width;
    const H = this.scale.height;
    const safe = getSafeArea();
    const hudTop = safe.top;
    const hudBottom = hudTop + HUD_H;
    const panelTop = H - safe.bottom - PANEL_H;
    return { W, H, safe, S: 1, hudTop, hudBottom, panelTop, cx: Math.round(W / 2) };
  }

  // Misure del campo, sul piano del campo (non dipendono dallo schermo): la tua metà ha y più grandi.
  // W × H è il pavimento disegnato attorno al campo.
  courtLayout() {
    const courtLeft = FLOOR_MARGIN;
    const courtTop = FLOOR_MARGIN;
    const netY = courtTop + HALF;
    const W = COURT_W + FLOOR_MARGIN * 2;
    return {
      S: 1, W, H: netY + HALF + FLOOR_MARGIN,
      courtTop, courtBottom: netY + HALF, courtLeft, courtRight: courtLeft + COURT_W, courtW: COURT_W, netY,
      half: HALF, cx: W / 2,
    };
  }

  // Verso la rete: -1 per la squadra in basso (va su), +1 per quella in alto.
  side(team) {
    return team === 'home' ? -1 : 1;
  }

  spot(team, slot) {
    const L = this.L;
    const s = SPOTS[slot];
    const fx = team === 'home' ? s.fx : 1 - s.fx;
    return { x: Math.round(L.courtLeft + fx * L.courtW), y: Math.round(L.netY - this.side(team) * s.d * L.half) };
  }

  serveSpot(team) {
    const L = this.L;
    const x = this.spot(team, 0).x;
    return { x, y: team === 'home' ? L.courtBottom + 26 * L.S : L.courtTop - 26 * L.S };
  }

  // Tiene un punto dentro la metà campo di `team` (margin dai bordi e dalla rete).
  clampSide(team, q, margin = 6) {
    const L = this.L;
    const m = margin * L.S;
    const yLo = team === 'home' ? L.netY + 10 * L.S : L.courtTop + m;
    const yHi = team === 'home' ? L.courtBottom - m : L.netY - 10 * L.S;
    return { x: Phaser.Math.Clamp(q.x, L.courtLeft + m, L.courtRight - m), y: Phaser.Math.Clamp(q.y, yLo, yHi) };
  }

  // ------------------------------------------------------------------ squadre

  createPlayers() {
    const myEquipped = getEquipped();
    // online: gli stili e i salti uguali sui due telefoni (la squadra di chi ha sfidato prima)
    const hostTeam = this.online && !this.online.host ? 'away' : 'home';
    const make = (id, teamId, i, clone) => {
      const slot = LINEUP_SLOTS[i];
      const q = this.spot(teamId, slot);
      // setup.looks (online): vestiti e statistiche dei giocatori dell'altro telefono
      const look = this.setup.looks?.[teamId];
      const equipped = look?.equipped ?? myEquipped;
      const ayoName = look ? ayoNameFor(equipped) : characterName(AYO_ID);
      const name = id === AYO_ID ? ayoName.toUpperCase() : getCharacter(id)?.name?.toUpperCase() ?? (teamId === 'home' ? `AYO ${clone}` : `RIVALE ${clone}`);
      const faceKey = faceTexture(this, id, id === AYO_ID ? equipped : null);
      const p = new Player3D(this, this.view, {
        kit: kitFor(teamId, this.setup.mode),
        face: faceKey,
        team: teamId,
        x: q.x,
        y: q.y,
        name,
        number: NUMBERS[teamId][i],
        vrm: this.models[teamId][i],
        // ognuno il suo stile (come sta in attesa, come esulta...), diverso dai compagni
        style: (i + (teamId === hostTeam ? 0 : 1)) % 3,
      });
      p.slot = slot;
      // faccia, nome e colore della squadra, anche per la scritta del punto (pointTo)
      p.faceKey = faceKey;
      p.displayName = name;
      p.ringColor = KITS[kitFor(teamId, this.setup.mode)].ring;
      // il nome del personaggio sotto i piedi, del colore della squadra
      p.nameTag = pixelText(this, 0, 0, name, { size: TEXT_SIZE.small, color: p.ringColor })
        .setOrigin(0.5, 0)
        .setDepth(2);
      p.nameTag.setShadow(1, 1, COLORS.ink, 0, false, true);
      p.stats = look?.stats?.[i] ?? characterStats(id, 'volley');
      // ognuno salta a modo suo: chi schiaccia più forte salta più in alto
      p.jumpH = SPIKE_JUMP * (0.8 + 0.4 * p.stats.attack) * (this.online ? 1 : rand(0.95, 1.05));
      // chi batte in salto e chi dal basso dei piedi (float)
      p.jumpServe = p.style !== 1;
      return p;
    };
    const team = (teamId) => {
      let clone = teamId === 'home' ? 2 : 1;
      return this.setup[teamId].map((id, i) => make(id, teamId, i, id ? 0 : clone++));
    };
    this.teams = { home: team('home'), away: team('away') };
  }

  get players() {
    return [...this.teams.home, ...this.teams.away];
  }

  // Chi batte: il giocatore che in questo momento sta dietro (posto 0).
  server(team) {
    return this.teams[team].find((p) => p.slot === 0);
  }

  // Rotazione: quando una squadra riconquista la battuta ognuno passa al posto successivo
  // (dietro → avanti a sinistra → avanti a destra → dietro), così batte un altro giocatore.
  rotate(team) {
    for (const p of this.teams[team]) p.slot = (p.slot + 1) % SPOTS.length;
  }

  // Il giocatore della squadra più vicino al punto (escluso `except`). grounded: non chi è in aria
  // (es. chi è appena saltato a muro), se c'è qualcun altro.
  nearest(team, q, except = null, grounded = false) {
    let best = null;
    const list = this.teams[team].filter((p) => p !== except);
    const ok = grounded && list.some((p) => !p.airborne) ? list.filter((p) => !p.airborne) : list;
    for (const p of ok) {
      if (!best || dist(p, q) < dist(best, q)) best = p;
    }
    return best;
  }

  // Dove deve stare p perché la mano della posa `pose` sia sul pallone in `ball` (punto a terra).
  // Chi sta per colpire (locked) guarda la rete e non si gira più verso la palla.
  standFor(p, ball, pose) {
    this.lock(p);
    const o = p.point((TOUCH[pose] ?? HAND_TOUCH).at, pose, { x: 0, y: 0, z: 0 });
    return this.clampSide(p.team, { x: ball.x - o.x, y: ball.y - o.y }, -10);
  }

  // Corre in `stand` e si mette nella posa `rest`.
  goTo(p, stand, onArrive, rest = 'idle') {
    p.runTo(stand.x, stand.y, { rest, onArrive });
  }

  // Punto in cui il pallone tocca le mani di p fermo in `at` con la posa `pose` (jump = altezza del salto).
  contactAt(p, at, pose, jump = 0) {
    const touch = TOUCH[pose] ?? HAND_TOUCH;
    const q = p.point(touch.at, pose, { x: at.x, y: at.y, z: jump });
    return { x: q.x, y: q.y, z: q.z + touch.up * this.L.S };
  }

  // Altezza del pallone quando tocca il giocatore fermo a terra nella posa `pose`.
  contactZ(pose) {
    return this.contactAt(this.players[0], { x: 0, y: 0 }, pose).z;
  }

  // ------------------------------------------------------------------ pallone

  createBall() {
    const L = this.L;
    this.ball = { x: L.cx, y: L.netY, z: 0, flight: null, holder: null, spin: 0, fast: false };
    const { ball, shadow } = this.view.createBall(BALL_R * L.S);
    this.spinAxis = new this.view.THREE.Vector3();
    this.ballMesh = ball;
    this.ballShadow = shadow;
    // scia dei colpi forti (sopra il 3D)
    this.trail = this.add.particles(0, 0, 'volley:dot', {
      lifespan: 200, alpha: { start: 0.7, end: 0 }, scale: { start: 1, end: 0.3 }, tint: [0xffd23f, 0xffffff], frequency: 16, emitting: false,
    }).setDepth(5);
  }

  // Il pallone vola da dov'è fino a `to` in T secondi: in linea retta a terra e, in altezza, con una
  // parabola vera (gravità GRAVITY, uguale per tutti i colpi). Con la gravità fissa la parabola dipende
  // solo dal tempo di volo (si alza di GRAVITY·T²/8 sopra la retta): se serve che arrivi almeno
  // all'altezza apexZ, il volo dura di più. flat: rotola a terra (niente parabola).
  // Restituisce una promessa che si risolve all'arrivo (se nel frattempo nessuno lo colpisce).
  flyBall(to, { T = 0, apexZ = null, fast = false, spin = 10, flat = false }) {
    const b = this.ball;
    b.holder = null;
    const from = { x: b.x, y: b.y, z: b.z };
    const mid = (from.z + to.z) / 2;
    const need = apexZ === null ? 0 : Math.max(0, apexZ - mid);
    const time = Math.max(0.05, T, Math.sqrt((8 * need) / GRAVITY));
    const peak = flat ? 0 : (GRAVITY * time * time) / 8;
    const f = { from, to, T: time, t: 0, peak, spin };
    f.promise = new Promise((resolve) => { f.resolve = resolve; });
    b.flight = f;
    b.fast = fast;
    return f.promise;
  }

  // Alza la parabola quanto basta per passare sopra la rete.
  clearNet(from, to, apexZ) {
    const L = this.L;
    const mid = (from.z + to.z) / 2;
    if ((from.y - L.netY) * (to.y - L.netY) >= 0) return apexZ;
    const u = (L.netY - from.y) / (to.y - from.y);
    const line = from.z + (to.z - from.z) * u;
    const need = (NET_H + 12) * L.S - line;
    const peak = need / (4 * u * (1 - u));
    return Math.max(apexZ ?? mid, mid + peak);
  }

  ballPos(f, t) {
    const u = Phaser.Math.Clamp(t / f.T, 0, 1);
    return {
      x: f.from.x + (f.to.x - f.from.x) * u,
      y: f.from.y + (f.to.y - f.from.y) * u,
      z: f.from.z + (f.to.z - f.from.z) * u + f.peak * 4 * u * (1 - u),
    };
  }

  // Quando (tempo di volo) e dove il pallone, scendendo, arriva all'altezza z.
  crossing(f, z) {
    const n = 200;
    for (let i = Math.floor(n * 0.3); i < n; i++) {
      const q = this.ballPos(f, (f.T * i) / n);
      const next = this.ballPos(f, (f.T * (i + 1)) / n);
      if (q.z >= z && next.z <= z && next.z < q.z) return { t: (f.T * i) / n, x: q.x, y: q.y };
    }
    const end = this.ballPos(f, f.T);
    return { t: f.T, x: end.x, y: end.y };
  }

  holdBall(p) {
    this.ball.flight = null;
    this.ball.holder = p;
  }

  updateBall(dt) {
    const b = this.ball;
    const L = this.L;
    if (b.holder) {
      // tenuto con tutte e due le mani, davanti alla pancia
      const q = b.holder.point('hands');
      const f = b.holder.forward();
      b.x = q.x + 2 * L.S * f.x;
      b.y = q.y + 2 * L.S * f.y;
      b.z = q.z + 1 * L.S;
    } else if (b.flight) {
      const f = b.flight;
      f.t += dt;
      const q = this.ballPos(f, f.t);
      b.x = q.x;
      b.y = q.y;
      b.z = q.z;
      b.spin += dt * f.spin;
      if (f.t >= f.T) {
        b.flight = null;
        this.lastFlight = f;
        f.resolve();
      }
    }
    this.view.toWorld(b.x, b.y, b.z, this.ballMesh.position);
    // gira in avanti, nel verso in cui va (come un pallone colpito con effetto)
    if (b.flight && dt > 0) {
      const f = b.flight;
      const dx = f.to.x - f.from.x;
      const dy = f.to.y - f.from.y;
      const d = Math.hypot(dx, dy);
      if (d > 1) this.ballMesh.rotateOnWorldAxis(this.spinAxis.set(dy / d, 0, -dx / d), f.spin * dt * 0.7);
    }
    const k = Phaser.Math.Clamp(1 - b.z / (140 * L.S), 0.4, 1);
    this.view.toWorld(b.x, b.y, 0, this.ballShadow.position).setY(0.35);
    this.ballShadow.scale.set(k, 1, k);
    const sp = this.view.toScreen(b.x, b.y, b.z);
    this.trail.setPosition(sp.x, sp.y);
    this.trail.emitting = b.fast && Boolean(b.flight) && this.speed > 0;
  }

  // ------------------------------------------------------------------ tempo di gioco

  waitFor(cond) {
    if (cond()) return Promise.resolve();
    return new Promise((resolve) => this.waiters.add({ cond, resolve }));
  }

  waitTime(seconds) {
    const until = this.gameTime + Math.max(0, seconds);
    return this.waitFor(() => this.gameTime >= until);
  }

  // Il gioco si ferma (per scegliere) e riparte.
  freeze() {
    this.speed = 0;
    const U = this.U;
    this.dim?.destroy();
    this.dim = this.add.rectangle(0, U.hudBottom, U.W, U.panelTop - U.hudBottom, hex(COLORS.ink), 0.22).setOrigin(0).setDepth(2500);
    this.ballGlow?.destroy();
    this.ballGlow = this.add.circle(0, 0, 12, 0xffd23f, 0.3).setDepth(2600);
    this.tweens.add({ targets: this.ballGlow, scale: 1.4, alpha: 0.1, duration: 400, yoyo: true, repeat: -1 });
  }

  unfreeze() {
    this.speed = 1;
    this.dim?.destroy();
    this.dim = null;
    this.ballGlow?.destroy();
    this.ballGlow = null;
  }

  // ------------------------------------------------------------------ partita

  async playMatch() {
    this.state = 'play';
    playSfx('whistle');
    for (;;) {
      const result = await this.rally(this.serving);
      if (this.state !== 'play') return;
      await this.pointTo(result.winner, result.reason, result.scorer);
      if (this.winner()) break;
      // come nella pallavolo vera: chi fa punto batte; se riconquista la battuta, ruota
      const sideOut = result.winner !== this.serving;
      this.serving = result.winner;
      if (sideOut) this.rotate(result.winner);
      this.announceMatchPoint();
      await this.resetForServe();
    }
    this.endMatch();
  }

  winner() {
    if (this.forfeit) return this.forfeit;
    const { home, away } = this.score;
    if (home >= MAX_POINTS || (home >= WIN_POINTS && home - away >= 2)) return 'home';
    if (away >= MAX_POINTS || (away >= WIN_POINTS && away - home >= 2)) return 'away';
    return null;
  }

  // Squadre a cui basta il prossimo punto per vincere (es. 10-8, 12-11, 14-14 tutte e due).
  matchPointTeams() {
    return ['home', 'away'].filter((team) => {
      const mine = this.score[team] + 1;
      const theirs = this.score[other(team)];
      return mine >= MAX_POINTS || (mine >= WIN_POINTS && mine - theirs >= 2);
    });
  }

  // "MATCH POINT" prima di ogni battuta in cui una squadra può vincere col prossimo punto.
  announceMatchPoint() {
    const teams = this.matchPointTeams();
    if (!teams.length) return;
    if (teams.length === 2) this.banner('MATCH POINT', 'Chi fa il prossimo punto vince!', COLORS.white);
    else if (teams[0] === 'home') this.banner('MATCH POINT', 'Ti basta un punto per vincere!', COLORS.gold);
    else this.banner('MATCH POINT', 'Agli avversari basta un punto!', '#ff8fa3');
    playSfx('crowd');
  }

  // Uno scambio: restituisce { winner, reason, scorer }. scorer = chi ha fatto punto (chi ha battuto o
  // attaccato, o chi ha fatto muro); null se il punto viene da un errore degli avversari.
  // "attack" è la palla mandata dall'altra parte (o un errore: fault, e la palla che cade: landed).
  async rally(server) {
    this.block = null;
    const remote = Boolean(this.online);
    let attack = server === 'home' ? await this.homeServe() : remote ? await this.remoteServe() : await this.cpuServe();
    for (;;) {
      if (attack.fault) {
        await attack.landed;
        return { winner: other(attack.team), reason: attack.fault, scorer: attack.scorer ?? null };
      }
      const defender = other(attack.team);
      const got = defender === 'home' ? await this.homeReceive(attack) : remote ? await this.remoteReceive(attack) : await this.cpuReceive(attack);
      if (!got) return { winner: attack.team, reason: attack.kind === 'serve' ? 'ACE!' : 'PUNTO!', scorer: attack.by };
      if (got.fault) {
        await got.landed;
        return { winner: attack.team, reason: got.fault, scorer: attack.by };
      }
      attack = defender === 'home' ? await this.homeBuild(got) : remote ? await this.remoteBuild(got) : await this.cpuBuild(got);
    }
  }

  // ------------------------------------------------------------------ esiti

  // Quanto conta il colore dell'indicatore: verde pieno, giallo più o meno buono, rosso poco.
  gradeFactor(res) {
    return res.grade === 'green' ? 1 : res.grade === 'yellow' ? 0.5 + 0.35 * res.q : 0.25;
  }

  // Il computer "preme" l'indicatore come una persona: quasi sempre giallo.
  cpuResult(stat) {
    const r = Math.random();
    const green = 0.09 + 0.12 * stat;
    const red = 0.18 - 0.1 * stat;
    if (r < green) return { grade: 'green', q: 1 };
    if (r < green + red) return { grade: 'red', q: 0 };
    return { grade: 'yellow', q: Math.random() };
  }

  // Esito di battuta, schiacciata o palla corta: errore (rete o fuori) oppure la forza del colpo (0-1).
  // Contano la statistica del giocatore, l'indicatore e, per gli attacchi, la qualità del palleggio.
  // Sul giallo e sul verde non va mai in rete o fuori: sbaglia solo il rosso.
  // jump: battuta in salto (più forte; sul rosso più rischiosa).
  // cpu: colpo del computer (sbaglia meno e colpisce più forte, vedi CPU).
  resolveShot(kind, res, { stat, setQuality = 1, far = 0, jump = false, cpu = false }) {
    let err = ERRORS[kind === 'serve' && jump ? 'jumpServe' : kind][res.grade];
    const sure = res.grade !== 'red';
    if (!sure) {
      if (kind !== 'serve') err += (1 - setQuality) * 0.12;
      if (kind === 'spike') err += Math.max(0, far - 0.4) * 0.25;
      if (cpu) err *= CPU.errors;
      if (Math.random() < err) return { fault: kind === 'tip' || Math.random() < 0.55 ? 'net' : 'out', power: 0 };
    }
    const set = kind === 'serve' ? 1 : 0.6 + 0.4 * setQuality;
    const luck = rand(LUCK.min, LUCK.max);
    const boost = (cpu ? CPU.power : 1) * (jump ? 1.12 : 1);
    return { fault: null, power: Phaser.Math.Clamp(stat * this.gradeFactor(res) * set * luck * boost, 0, 1) };
  }

  // ------------------------------------------------------------------ battuta

  async homeServe() {
    const p = this.server('home');
    this.prompt('Battuta!', 'Tocca un punto del campo avversario');
    const target = await this.chooseCourtPoint('away', p);
    this.prompt('Battuta!', 'Tocca quando la barra arriva al verde');
    const res = await this.timingMeter(p, { stat: p.stats.serve });
    const pre = this.planServe(p, target, res);
    this.sendMove({ t: 'serve', target, res, pre, score: { ...this.score } });
    return this.serveSequence(p, target, res, pre);
  }

  async cpuServe() {
    const p = this.server('away');
    this.prompt('Battuta avversaria', 'Preparati a ricevere!');
    await this.waitTime(0.8);
    this.prompt('', '');
    return this.serveSequence(p, this.randomPoint('home'), this.cpuResult(p.stats.serve));
  }

  // Esito della battuta deciso prima di colpire (forza o errore, e dove cade): online va mandato all'altro telefono.
  planServe(p, target, res) {
    const shot = this.resolveShot('serve', res, { stat: p.stats.serve, jump: p.jumpServe, cpu: !this.online && p.team === 'away' });
    return { shot, plan: this.attackPlan(p, { target, kind: 'serve', ...shot }) };
  }

  // pre: esito già deciso (planServe), anche dall'altro telefono.
  async serveSequence(p, target, res, pre = this.planServe(p, target, res)) {
    this.calm = false;
    this.getReady(other(p.team));
    if (p.jumpServe) return this.jumpServe(p, target, pre);
    const S = this.L.S;
    this.lock(p);
    p.play('serveToss');
    const hit = this.contactAt(p, p, 'SERVE_HIT');
    await this.flyBall({ x: hit.x, y: hit.y, z: hit.z + 34 * S }, { T: 0.4, spin: 4 });
    p.play('serveHit');
    await this.flyBall(hit, { T: 0.12, spin: 4 });
    playSfx('spike');
    this.burstAt(hit, 6);
    this.release(p, 450);
    return this.launchAttack(p, { target, kind: 'serve', ...pre.shot, plan: pre.plan });
  }

  // Battuta in salto: lancio alto, rincorsa da dietro la riga di fondo, salto e schiacciata.
  async jumpServe(p, target, pre) {
    const S = this.L.S;
    this.lock(p);
    p.play('jumpServeToss');
    await this.waitTime(0.18);
    const c = await this.jumpAndHit(p, 1.0, { apexZ: 150 * S, approachLen: 22 });
    playSfx('spike');
    this.burstAt(c, 10);
    if (pre.shot.power > 0.6) this.cameras.main.shake(100, 0.004);
    return this.launchAttack(p, { target, kind: 'serve', ...pre.shot, plan: pre.plan });
  }

  // La fortuna di un colpo che va di là: dove cade (dentro o fuori) o, se murato, dove torna.
  // Si decide a parte (non in launchAttack) per mandarla all'altro telefono nella partita online.
  attackPlan(p, { target, kind, fault = null, power = 0.3, perfect = false }) {
    const L = this.L;
    const S = L.S;
    const otherTeam = other(p.team);
    if (fault === 'block') return { backDx: rand(-24, 24) * S, backD: rand(16, 60) * S };
    if (fault === 'net') return {};
    if (fault === 'out') {
      // lunga oltre la riga di fondo o larga oltre quella laterale
      const long = Math.random() < 0.6;
      const endY = otherTeam === 'away' ? L.courtTop - rand(10, 24) * S : L.courtBottom + rand(10, 24) * S;
      const sideX = target.x < L.cx ? L.courtLeft - rand(10, 20) * S : L.courtRight + rand(10, 20) * S;
      const land = long
        ? { x: Phaser.Math.Clamp(target.x + rand(-10, 10) * S, 8, L.W - 8), y: endY }
        : { x: Phaser.Math.Clamp(sideX, 6, L.W - 6), y: target.y };
      return { land };
    }
    // più il colpo è debole, meno è preciso
    const spread = (perfect ? 2 : kind === 'tip' ? 6 : 4 + (1 - power) * 14) * S;
    return { land: this.clampSide(otherTeam, { x: target.x + rand(-spread, spread), y: target.y + rand(-spread, spread) }, 3) };
  }

  // Manda il pallone dall'altra parte: in rete, fuori o dentro con una certa forza.
  // plan: dove cade (attackPlan); se manca si decide qui.
  launchAttack(p, { target, kind, fault = null, power = 0.3, perfect = false, plan = null }) {
    plan ??= this.attackPlan(p, { target, kind, fault, power, perfect });
    const L = this.L;
    const S = L.S;
    const b = this.ball;
    const from = { x: b.x, y: b.y, z: b.z };
    const ground = BALL_R * S;
    const own = -this.side(p.team); // dalla rete verso la propria metà
    // chi fa il muro (il punto è suo)
    const blocker = fault === 'block' ? this.block?.p ?? null : null;
    this.block = null;
    const speed = {
      serve: 230 + 260 * power,
      spike: 200 + 360 * power,
      tip: 115,
      free: 140,
    }[kind] * S;
    if (kind === 'spike' && p.team === 'home') this.stats.spikes += 1;
    this.clearAim();
    // chi ha mandato la palla di là torna ai propri posti
    this.waitTime(0.7).then(() => this.regroup(p.team));

    if (fault === 'block') {
      // muro: il pallone sbatte sulle mani del muro sopra la rete e torna giù dalla parte di chi ha schiacciato
      const hit = { x: Phaser.Math.Clamp(from.x, L.courtLeft, L.courtRight), y: L.netY - own * 4 * S, z: (NET_H + 26) * S };
      const landed = this.flyBall(hit, { T: 0.12, fast: true }).then(() => {
        playSfx('bump');
        this.burstAt(hit, 12);
        this.popupAt('MURO!', { ...hit, z: hit.z + 16 * S }, '#ff8fa3');
        const back = {
          x: Phaser.Math.Clamp(hit.x + plan.backDx, L.courtLeft + 6 * S, L.courtRight - 6 * S),
          y: L.netY + own * plan.backD,
          z: ground,
        };
        return this.flyBall(back, { T: 0.42, spin: 14 });
      }).then(() => this.bounce());
      return { team: p.team, kind, fault: 'MURO!', landed, by: p, scorer: blocker };
    }
    if (fault === 'net') {
      // in rete: arriva sul nastro e cade dalla sua parte
      const x = from.x + (target.x - from.x) * 0.5;
      const netPoint = { x, y: L.netY + own * 3 * S, z: (NET_H - 14) * S };
      const T = Math.max(0.3, Math.hypot(netPoint.x - from.x, netPoint.y - from.y) / speed);
      const landed = this.flyBall(netPoint, { T, fast: kind === 'spike' }).then(() => {
        playSfx('bump');
        this.popupAt('RETE!', { x, y: L.netY, z: (NET_H + 10) * S }, '#ff8fa3');
        return this.flyBall({ x, y: L.netY + own * 16 * S, z: ground }, { T: 0.45 });
      }).then(() => this.bounce());
      return { team: p.team, kind, fault: 'RETE!', landed, by: p };
    }
    const land = plan.land;
    const to = { x: land.x, y: land.y, z: ground };
    let apexZ = null;
    if (kind === 'serve') apexZ = Math.max(from.z, to.z) + 30 * S;
    if (kind === 'free') apexZ = Math.max(from.z, to.z) + 70 * S;
    if (kind === 'tip') apexZ = (NET_H + 24) * S;
    apexZ = this.clearNet(from, to, apexZ);
    const T = Math.max(kind === 'tip' ? 0.7 : 0.42, dist(from, to) / speed + (kind === 'free' ? 0.45 : 0));
    const landed = this.flyBall(to, { T, apexZ, fast: (kind === 'spike' || kind === 'serve') && power > 0.45, spin: 16 });
    if (fault === 'out') {
      landed.then(() => {
        this.popupAt('FUORI!', { x: land.x, y: land.y, z: 30 * S }, '#ff8fa3');
        return this.bounce();
      });
      return { team: p.team, kind, fault: 'FUORI!', landed, by: p };
    }
    return { team: p.team, kind, power, land, landed, perfect, by: p };
  }

  // Il pallone tocca terra e rimbalza davvero: riparte con la velocità con cui è arrivato, ridotta a ogni
  // rimbalzo (BOUNCE), poi rotola e si ferma. La promessa si risolve dopo il primo rimbalzo; gli altri
  // continuano da soli (finché nessuno riprende il pallone).
  async bounce() {
    const L = this.L;
    const b = this.ball;
    const f = this.lastFlight;
    playSfx('floor');
    this.burstAt({ x: b.x, y: b.y, z: 0 }, 8, 0xd9b38a);
    // velocità all'arrivo: in orizzontale costante, in verticale quella della parabola alla fine del volo
    let vx = f ? (f.to.x - f.from.x) / f.T : 0;
    let vy = f ? (f.to.y - f.from.y) / f.T : 0;
    let vz = f ? Math.abs((f.to.z - f.from.z) / f.T - (GRAVITY * f.T) / 2) : 200;
    const ground = b.z;
    const clampX = (x) => Phaser.Math.Clamp(x, 12, L.W - 12);
    const clampY = (y) => Phaser.Math.Clamp(y, 12, L.H - 12);
    const hop = () => {
      vz *= BOUNCE.up;
      vx *= BOUNCE.along;
      vy *= BOUNCE.along;
      const T = (2 * vz) / GRAVITY;
      return this.flyBall({ x: clampX(b.x + vx * T), y: clampY(b.y + vy * T), z: ground }, { T, spin: 8 });
    };
    await hop();
    const flight = () => this.ball.flight;
    (async () => {
      while (vz * BOUNCE.up > BOUNCE.min && !b.holder) {
        const next = hop();
        const mine = flight();
        await next;
        if (this.lastFlight !== mine) return; // qualcuno ha ripreso il pallone
      }
      if (b.holder || b.flight) return;
      // rotola e si ferma
      const roll = 0.35;
      this.flyBall({ x: clampX(b.x + vx * roll), y: clampY(b.y + vy * roll), z: ground }, { T: roll * 1.6, spin: 4, flat: true });
    })();
  }

  // ------------------------------------------------------------------ ricezione

  // Ricezione: il cerchio a terra si chiude sul pallone e, accanto al giocatore, la barra arriva al verde
  // nello stesso momento. Più il colpo avversario è forte, più le zone si stringono.
  async homeReceive(attack) {
    const f = this.ball.flight;
    if (!f) return null;
    const { p, cross, dig } = this.chooseReceiver('home', f);
    this.goTo(p, this.standFor(p, cross, dig ? 'DIG_HIT' : 'BUMP_HIT'), null, 'ready');
    const tContact = this.gameTime + cross.t - f.t;
    this.prepAt(p, tContact - PREP_LEAD, dig ? 'digPrep' : 'bumpPrep');
    const lead = Math.min(RING_LEAD, tContact - this.gameTime);
    this.ring = { x: cross.x, y: cross.y, t: tContact, lead };
    this.prompt('Ricezione!', 'Tocca quando il cerchio si chiude e la barra è sul verde');
    const res = await this.timingMeter(p, {
      stat: p.stats.receive,
      widthScale: 1 - 0.62 * (attack.power ?? 0.3),
      syncTo: tContact,
      lead,
    });
    this.ring = null;
    this.clearPanel();
    // sul giallo la ricezione arriva sempre all'alzatore: solo meno precisa (più difficile dopo)
    const grade = res.grade === 'green' ? 'perfect' : res.q >= 0.5 ? 'good' : 'poor';
    const pass = res.grade === 'red' ? null : this.passPoint(p, grade);
    this.sendMove({ t: 'receive', i: this.teams.home.indexOf(p), dig, miss: res.grade === 'red', grade, to: pass });
    if (res.grade === 'red') {
      await this.waitFor(() => this.gameTime >= tContact - 0.1);
      p.play('dive');
      await f.promise;
      p.locked = false;
      await this.bounce();
      return null;
    }
    await this.waitFor(() => this.gameTime >= tContact - 0.07);
    p.play(dig ? 'dig' : 'bump');
    await this.waitFor(() => this.gameTime >= tContact);
    this.ball.flight = null;
    playSfx('ball');
    if (res.grade === 'green') {
      this.stats.perfect += 1;
      this.stats.bonus += 25;
    }
    this.release(p);
    return this.passToSetter(p, grade, pass);
  }

  // Chi riceve: il più vicino al punto in cui la palla scende (non chi è in aria a muro). Se la palla
  // è lontana (o a volte, per stile) va giù in affondo (dig) invece del bagher in piedi.
  // Gli altri si mettono in difesa, bassi.
  chooseReceiver(team, f) {
    let cross = this.crossing(f, this.contactZ('BUMP_HIT'));
    const p = this.nearest(team, cross, null, true);
    const dig = dist(p, cross) > 60 * this.L.S || Math.random() < 0.25;
    if (dig) cross = this.crossing(f, this.contactZ('DIG_HIT'));
    this.defend(team, [p]);
    return { p, cross, dig };
  }

  // Quando l'avversario batte, chi riceve si mette pronto (ginocchia piegate, braccia sciolte).
  // Il resto del tempo, fermi, stanno tranquilli con le braccia lungo il corpo (idle).
  getReady(team) {
    for (const p of this.teams[team]) this.wait(p, 'ready');
  }

  // Difesa bassa (braccia sciolte giù) per chi non sta facendo altro.
  defend(team, except = []) {
    for (const p of this.teams[team]) {
      if (!except.includes(p)) this.wait(p, 'defense');
    }
  }

  // p aspetta nella posa `anim` (ready, defense), se non sta facendo altro. Chi sta seguendo la palla
  // con i passi laterali ci si mette appena arriva.
  wait(p, anim) {
    if (p.move?.sideStep) p.move.rest = anim;
    else if (!p.moving && !p.airborne && !p.locked) p.play(anim);
  }

  // Si mette in posizione (braccia unite del bagher) solo poco prima che arrivi la palla:
  // fino ad allora corre e aspetta sciolto.
  prepAt(p, t, anim) {
    this.waitFor(() => this.gameTime >= t).then(() => {
      if (!p.locked || ['bump', 'dig', 'dive'].includes(p.anim?.name)) return;
      if (p.move) p.move.rest = anim;
      else if (!p.airborne) p.play(anim);
    });
  }

  // ------------------------------------------------------------------ trascinare i giocatori

  // Si può trascinare quando si gioca e il gioco non aspetta un tocco (barra, scelta del compagno o del
  // punto), così il dito non si confonde con i comandi.
  // force: durante la scelta del punto della battuta (lì toccare un tuo giocatore lo prende).
  canDrag(force = false) {
    return this.state === 'play' && !this.paused && this.speed > 0 && !this.tapWaiter && !this.meter && (force || !this.panelObjects.length);
  }

  // Il tuo giocatore più vicino al dito (sullo schermo, tra i piedi e la testa), se è abbastanza vicino
  // e non sta colpendo o saltando: da ora segue il dito.
  startDrag(pointer, force = false) {
    if (!this.canDrag(force)) return false;
    const S = this.L.S;
    let best = null;
    let bestD = DRAG_PICK;
    for (const p of this.teams.home) {
      if (p.locked || p.airborne) continue;
      const a = this.view.toScreen(p.x, p.y, 0);
      const b = this.view.toScreen(p.x, p.y, 70 * S);
      const d = segmentDistance(pointer, a, b);
      if (d < bestD) {
        bestD = d;
        best = p;
      }
    }
    if (!best) return false;
    const rest = ['ready', 'defense'].includes(best.anim?.name) ? best.anim.name : this.calm ? 'idle' : 'ready';
    this.drag = { p: best, id: pointer.id, rest, to: null, force };
    this.moveDrag(pointer);
    return true;
  }

  // Il giocatore corre verso il punto del campo sotto il dito (nella tua metà) e poi resta lì: quello
  // diventa il suo posto finché non si torna in formazione per la battuta.
  moveDrag(pointer) {
    const { p, rest, force } = this.drag;
    if (!this.canDrag(force) || p.locked || p.airborne) {
      this.endDrag();
      return;
    }
    const ground = this.view.groundAt(pointer.x, pointer.y);
    if (!ground) return;
    const q = this.clampSide('home', ground, 8);
    this.drag.to = q;
    p.manualSpot = q;
    p.runTo(q.x, q.y, { rest });
    if (this.online) this.sendSpot(p, q);
  }

  endDrag() {
    this.drag = null;
  }

  // Il posto di p: quello della formazione o quello dove l'hai trascinato.
  homeSpot(p) {
    return p.manualSpot ?? this.spot(p.team, p.slot);
  }

  // Chi aspetta (pronto o in difesa) segue la palla con dei passi laterali: si sposta un po' dalla
  // parte in cui è la palla, senza mai allontanarsi troppo dal suo posto.
  followBall(dt) {
    if (this.state !== 'play' || !dt) return;
    const S = this.L.S;
    const b = this.ball;
    for (const p of this.players) {
      if (p.locked || p.moving || p.airborne || this.drag?.p === p || !['ready', 'defense'].includes(p.anim?.name)) continue;
      p.followT = (p.followT ?? rand(0.2, 0.6)) - dt;
      if (p.followT > 0) continue;
      p.followT = rand(0.45, 0.9);
      const home = this.homeSpot(p);
      const want = this.clampSide(p.team, {
        x: home.x + Phaser.Math.Clamp((b.x - home.x) * FOLLOW.x, -FOLLOW.maxX * S, FOLLOW.maxX * S),
        y: home.y + Phaser.Math.Clamp((b.y - home.y) * FOLLOW.y, -FOLLOW.maxY * S, FOLLOW.maxY * S),
      }, 8);
      if (dist(p, want) < 6 * S) continue;
      p.runTo(want.x, want.y, { speed: FOLLOW.speed, rest: p.anim.name, sideStep: true });
    }
  }

  // Ricezione sbagliata: la palla schizza fuori dal campo.
  shank(p) {
    const L = this.L;
    const S = L.S;
    const x = p.x < L.cx ? L.courtLeft - rand(14, 26) * S : L.courtRight + rand(14, 26) * S;
    const to = { x: Phaser.Math.Clamp(x, 6, L.W - 6), y: p.y + rand(-30, 30) * S, z: BALL_R * S };
    const landed = this.flyBall(to, { T: 0.8, apexZ: 60 * S, spin: 12 }).then(() => this.bounce());
    this.popupAt('RICEZIONE SBAGLIATA', { x: p.x, y: p.y, z: 80 * S }, '#ff8fa3');
    return { fault: 'FUORI!', landed };
  }

  // p sta per colpire: guarda la rete e nessuno lo sposta (followBall, regroup...). Ogni blocco ha un
  // numero, così un release rimasto in sospeso da un tocco di prima non sblocca quello nuovo (altrimenti
  // l'alzatore, sbloccato a metà del palleggio, seguiva la palla e il pallone arrivava dove era prima).
  lock(p) {
    p.locked = true;
    p.lockSeq = (p.lockSeq ?? 0) + 1;
  }

  // Dopo il tocco il giocatore torna a guardare la palla.
  release(p, delay = 400) {
    const seq = p.lockSeq;
    this.time.delayedCall(delay, () => {
      if (p.lockSeq !== seq) return;
      p.locked = false;
      if (!p.moving && !p.airborne) p.play(this.state === 'play' && !this.calm ? 'ready' : 'idle');
    });
  }

  // Probabilità che il computer riprenda la palla: più il colpo è forte e lontano dal difensore,
  // meno ci riesce. La palla corta conta soprattutto sulla distanza (cade vicino alla rete).
  digChance(attack, p, q) {
    if (attack.perfect) return 0.03; // combo perfetta: quasi impossibile
    const d = Math.min(1, dist(p, q) / (70 * this.L.S));
    const [base, byPower, byDistance] = {
      spike: [0.92, 0.8, 0.35],
      tip: [0.95, 0.3, 0.75],
      serve: [1.05, 0.25, 0.1],
      free: [0.98, 0.1, 0.1],
    }[attack.kind] ?? [0.9, 0.5, 0.3];
    const skill = (p.stats.receive - 0.65) * 0.3;
    return Phaser.Math.Clamp(base - byPower * (attack.power ?? 0.3) - byDistance * d + skill + CPU.dig, DIG_MIN, DIG_MAX);
  }

  async cpuReceive(attack) {
    const f = this.ball.flight;
    if (!f) return null;
    const { p, cross, dig } = this.chooseReceiver('away', f);
    const ok = Math.random() < this.digChance(attack, p, cross);
    const stand = this.standFor(p, cross, dig ? 'DIG_HIT' : 'BUMP_HIT');
    // se non ci arriva, si butta ma resta un po' corto
    this.goTo(p, ok ? stand : { x: p.x + (stand.x - p.x) * 0.6, y: p.y + (stand.y - p.y) * 0.6 }, null, 'ready');
    const tContact = this.gameTime + cross.t - f.t;
    this.prepAt(p, tContact - PREP_LEAD, dig ? 'digPrep' : 'bumpPrep');
    await this.waitFor(() => this.gameTime >= tContact - 0.07);
    if (!ok) {
      p.play('dive');
      await f.promise;
      p.locked = false;
      await this.bounce();
      return null;
    }
    p.play(dig ? 'dig' : 'bump');
    await this.waitFor(() => this.gameTime >= tContact);
    this.ball.flight = null;
    playSfx('ball');
    this.release(p);
    const res = this.cpuResult(p.stats.receive);
    if (res.grade === 'red' && Math.random() < CPU.shank) return this.shank(p);
    return this.passToSetter(p, res.grade === 'green' ? 'perfect' : res.grade === 'red' || res.q < 0.4 ? 'poor' : 'good');
  }

  // Dopo la ricezione la palla va verso la rete, a chi alza (un giocatore di prima linea).
  // Dove arriva la ricezione (verso chi alza), con l'imprecisione del voto.
  passPoint(p, grade) {
    const L = this.L;
    const S = L.S;
    const team = p.team;
    let front = this.teams[team].filter((m) => FRONT_ROW.includes(m.slot) && m !== p);
    if (!front.length) front = this.teams[team].filter((m) => m !== p);
    const setter = front.reduce((best, m) => (Math.abs(m.x - L.cx) < Math.abs(best.x - L.cx) ? m : best), front[0]);
    const miss = { perfect: 0, good: 16, poor: 44 }[grade] * S;
    const point = this.clampSide(team, {
      x: L.cx + (setter.x - L.cx) * 0.3 + rand(-miss, miss),
      y: L.netY - this.side(team) * 0.24 * L.half + rand(-miss, miss) * 0.6,
    });
    return { ...point, z: this.contactZ('SET_HIT') };
  }

  // to: dove arriva (passPoint; online deciso da chi riceve).
  passToSetter(p, grade, to = null) {
    const S = this.L.S;
    const team = p.team;
    to ??= this.passPoint(p, grade);
    const apexZ = { perfect: 125, good: 110, poor: 85 }[grade] * S;
    const T = 1.05 + dist(to, this.ball) / (300 * S);
    this.flyBall(to, { T, apexZ, spin: 8 });
    return { team, touches: 1, last: p, grade };
  }

  // ------------------------------------------------------------------ costruzione del gioco: la tua squadra

  // Secondo tocco: solo palleggio, verso il compagno che scegli. Terzo tocco: sempre schiacciata,
  // su un punto del campo avversario. Per tutti e due l'indicatore decide la qualità.
  async homeBuild(got) {
    const f = this.ball.flight;
    const setter = this.nearest('home', f.to, got.last);
    this.goTo(setter, this.standFor(setter, f.to, 'SET_HIT'), null, 'ready');
    await this.waitFor(() => this.ball.flight !== f || f.t >= f.T * 0.5);
    this.freeze();
    this.prompt('Palleggio!', 'Tocca il compagno a cui alzarla');
    const mate = await this.chooseTeammate(setter);
    this.prompt('Palleggio!', 'Tocca quando la barra arriva al verde');
    const setRes = await this.timingMeter(setter, { stat: setter.stats.set });
    this.unfreeze();
    // ricezione e palleggio perfetti: l'alzata non sbaglia; se è perfetta anche la schiacciata, è punto
    const chain = got.grade === 'perfect' && setRes.grade === 'green';
    const jump = this.jumpSetChance(got);
    // online l'alzata si decide subito, per mandarla all'altro telefono
    const plan = this.online ? this.planSet(setter, mate, setRes, chain) : null;
    const idx = (m) => this.teams.home.indexOf(m);
    this.sendMove({ t: 'set', s: idx(setter), m: idx(mate), jump, plan });
    const set = await this.setTo(setter, mate, setRes, { safe: chain, jump, plan });
    if (set.fault) return set.fault;
    this.prepareBlock('away', mate, set.to);

    // terzo tocco: sempre schiacciata, si sceglie solo dove
    const f2 = this.ball.flight;
    await this.waitFor(() => this.ball.flight !== f2 || f2.t >= f2.T * 0.5);
    this.freeze();
    this.markPlayers([mate]);
    this.prompt(`Schiaccia, ${mate.name}!`, 'Tocca un punto del campo avversario');
    const target = await this.chooseCourtPoint('away', mate);
    this.prompt('Schiacciata!', 'Tocca quando la barra arriva al verde');
    const res = await this.timingMeter(mate, { stat: mate.stats.attack });
    this.unfreeze();
    const perfect = chain && res.grade === 'green';
    const pre = this.planAttack(mate, target, 'spike', res, set.quality, perfect);
    this.sendMove({ t: 'spike', i: idx(mate), kind: 'spike', target, res, pre, perfect });
    return this.attack(mate, target, 'spike', res, set.quality, 0.6, { perfect, pre });
  }

  // Palleggio verso `mate`. La qualità (0-1) dipende dall'indicatore e dalla statistica di chi alza:
  // un'alzata scarsa è imprecisa e rende meno la schiacciata; solo sul rosso a volte finisce in rete o fuori.
  // jump: palleggio in salto.
  // L'alzata decisa: { quality, fault: null | 'net' | 'out', to } (dove va il pallone).
  planSet(setter, mate, res, safe = false) {
    const L = this.L;
    const S = L.S;
    const base = res.grade === 'green' ? 1 : res.grade === 'yellow' ? 0.45 + 0.4 * res.q : 0.15;
    const quality = Phaser.Math.Clamp(base + (setter.stats.set - 0.7) * 0.3, 0.05, 1);
    // dove l'alzatore tocca il pallone (dove sta arrivando)
    const at = this.ball.flight?.to ?? this.ball;
    if (!safe && Math.random() < ERRORS.set[res.grade]) {
      const own = -this.side(setter.team);
      const into = Math.random() < 0.5;
      const to = into
        ? { x: at.x + rand(-20, 20) * S, y: L.netY + own * 3 * S, z: (NET_H - 16) * S }
        : { x: Phaser.Math.Clamp(at.x < L.cx ? L.courtLeft - 18 * S : L.courtRight + 18 * S, 6, L.W - 6), y: at.y, z: BALL_R * S };
      return { quality, fault: into ? 'net' : 'out', to };
    }
    const miss = (1 - quality) * 26 * S;
    const spot = this.attackSpot(mate, setter);
    const q = this.clampSide(mate.team, { x: spot.x + rand(-miss, miss), y: spot.y + rand(-miss, miss) * 0.5 });
    return { quality, fault: null, to: { ...q, z: this.contactZ('SET_HIT') } };
  }

  // plan: l'alzata già decisa (planSet), anche dall'altro telefono; se manca si decide dopo il tocco.
  async setTo(setter, mate, res, { safe = false, jump = false, plan = null } = {}) {
    const L = this.L;
    const S = L.S;
    await this.touch(setter, 'set', { jump });
    plan ??= this.planSet(setter, mate, res, safe);
    const { quality } = plan;
    if (plan.fault) {
      const own = -this.side(setter.team);
      const into = plan.fault === 'net';
      const to = plan.to;
      const landed = this.flyBall(to, { T: 0.8, apexZ: (NET_H + 30) * S, spin: 8 }).then(() => {
        if (!into) return this.bounce();
        playSfx('bump');
        return this.flyBall({ x: to.x, y: L.netY + own * 16 * S, z: BALL_R * S }, { T: 0.4 }).then(() => this.bounce());
      });
      this.popupAt('ALZATA SBAGLIATA', { x: setter.x, y: setter.y, z: 80 * S }, '#ff8fa3');
      return { fault: { team: setter.team, kind: 'set', fault: into ? 'RETE!' : 'FUORI!', landed } };
    }
    const to = plan.to;
    const apexZ = (90 + 40 * quality) * S;
    const T = 0.95 + dist(to, this.ball) / (300 * S);
    this.clearAim();
    this.flyBall(to, { T, apexZ, spin: 8 });
    // chi schiaccia corre sotto l'alzata (se era dietro, viene avanti verso la rete)
    this.goTo(mate, this.standFor(mate, to, 'SET_HIT'), null, 'ready');
    return { quality, to };
  }

  // Dove va l'alzata per chi schiaccia: verso la rete come nella pallavolo vera, all'altezza della
  // prima linea (ATTACK_D); un po' verso il centro del campo. Chi è già più avanti resta dov'è.
  // Mai addosso all'alzatore: almeno SPREAD di distanza, dalla parte in cui si trova chi schiaccia
  // (o, se lì non c'è spazio, dall'altra).
  attackSpot(p, setter = null) {
    const L = this.L;
    const S = L.S;
    const d = Math.min(ATTACK_D, Math.abs(p.y - L.netY) / L.half);
    let x = p.x + (L.cx - p.x) * 0.1;
    if (setter) {
      const gap = SPREAD * L.courtW;
      const lo = L.courtLeft + 14 * S;
      const hi = L.courtRight - 14 * S;
      if (Math.abs(x - setter.x) < gap) {
        let dir = Math.sign(p.x - setter.x) || (setter.x > L.cx ? -1 : 1);
        if (setter.x + dir * gap < lo || setter.x + dir * gap > hi) dir = -dir;
        x = setter.x + dir * gap;
      }
      x = Phaser.Math.Clamp(x, lo, hi);
    }
    return { x, y: L.netY - this.side(p.team) * d * L.half };
  }

  // Chi alza salta se la ricezione è arrivata bene (e un po' a caso).
  jumpSetChance(got) {
    return got.grade !== 'poor' && Math.random() < 0.55;
  }

  // Il pallone arriva alle mani di p (posa del bagher o del palleggio) e lui lo colpisce.
  // jump: palleggio in salto (sale piegando le gambe e la tocca in cima al salto).
  async touch(p, kind, { jump = false } = {}) {
    const b = this.ball;
    const S = this.L.S;
    this.lock(p);
    const at = p.move ? { x: p.move.x, y: p.move.y } : { x: p.x, y: p.y };
    const left = b.flight ? Math.max(0.25, b.flight.T - b.flight.t) : 0.3;
    const up = 0.24; // salita del palleggio in salto
    const load = 0.1;
    const jumping = kind === 'set' && jump && left >= up + load + 0.05;
    const pose = kind === 'set' ? (jumping ? 'JSET_HIT' : 'SET_HIT') : 'BUMP_HIT';
    const c = this.contactAt(p, at, pose, jumping ? SET_JUMP * S : 0);
    const arrived = this.flyBall(c, { T: left, spin: 6 });
    if (jumping) {
      await this.waitTime(left - up - load);
      p.play('jumpSetUp');
      await this.waitTime(load);
      p.jump(SET_JUMP * S, up * 2, { onLand: () => p.play('softLand') });
      await this.waitTime(up - 0.07);
      p.play('jumpSet');
    } else {
      // si mette in posizione (mani davanti alla fronte o braccia unite) e poi colpisce
      if (left > 0.3) await this.waitTime(left - 0.3);
      p.play(kind === 'set' ? 'setPrep' : 'bumpPrep');
      await this.waitTime(Math.min(left, 0.3) - 0.07);
      p.play(kind === 'set' ? 'set' : 'bump');
    }
    await arrived;
    playSfx('ball');
    this.burstAt(c, 5);
    this.release(p, 450);
  }

  async freeBall(p, kind, target) {
    await this.touch(p, kind);
    return this.launchAttack(p, { target, kind: 'free', power: 0.25 });
  }

  // Terzo tocco: rincorsa, salto e schiacciata o palla corta verso `target`.
  // perfect: ricezione, palleggio e schiacciata tutti perfetti (verde): niente errori, colpo fortissimo
  // e quasi impossibile da prendere (vedi digChance). Il punto è praticamente sicuro.
  // Esito dell'attacco deciso prima di colpire: { shot: { fault, power }, plan } (vedi attackPlan).
  planAttack(p, target, kind, res, setQuality, perfect = false) {
    const L = this.L;
    const far = Math.abs(p.y - L.netY) / L.half;
    const cpu = !this.online && p.team === 'away';
    let shot = perfect ? { fault: null, power: 1 } : this.resolveShot(kind, res, { stat: p.stats.attack, setQuality, far, cpu });
    // il muro avversario può fermare la tua schiacciata gialla o rossa (mai quella sul verde)
    if (!cpu && kind === 'spike' && !shot.fault && res.grade !== 'green' && this.block?.attacker === p
      && Math.random() < BLOCK[res.grade]) {
      shot = { fault: 'block', power: 0 };
    }
    return { shot, plan: this.attackPlan(p, { target, kind, perfect, ...shot }) };
  }

  // pre: esito già deciso (planAttack), anche dall'altro telefono.
  async attack(p, target, kind, res, setQuality, minTotal = 0.6, { perfect = false, pre = null } = {}) {
    const L = this.L;
    pre ??= this.planAttack(p, target, kind, res, setQuality, perfect);
    const { shot } = pre;
    const tip = kind === 'tip';
    const c = await this.jumpAndHit(p, minTotal, {
      pose: tip ? 'TIP_HIT' : 'HIT',
      hitAnim: tip ? 'tipHit' : Math.random() < 0.5 ? 'spikeHit' : 'spikeHit2',
    });
    if (kind === 'spike') {
      playSfx('spike');
      this.burstAt(c, 14);
      if (shot.power > 0.55) this.cameras.main.shake(140, 0.006);
      if (res.grade === 'green' && !shot.fault) this.cameras.main.flash(80, 255, 255, 255);
    } else {
      playSfx('ball');
    }
    if (perfect) {
      this.stats.bonus += 100;
      this.popupAt('COMBO PERFETTA!', { x: c.x, y: c.y, z: c.z + 20 * L.S }, '#7dff6b');
    }
    return this.launchAttack(p, { target, kind, perfect, ...shot, plan: pre.plan });
  }

  // Chi difende contro `attacker`: un giocatore di prima linea va a rete davanti a lui per il muro
  // (salterà insieme a lui, vedi blockJump), gli altri si abbassano in difesa.
  prepareBlock(team, attacker, at) {
    if (this.state !== 'play') return;
    let front = this.teams[team].filter((m) => FRONT_ROW.includes(m.slot) && !m.airborne);
    if (!front.length) front = this.teams[team].filter((m) => !m.airborne);
    if (!front.length) return;
    const p = front.reduce((best, m) => (Math.abs(m.x - at.x) < Math.abs(best.x - at.x) ? m : best), front[0]);
    const spot = this.clampSide(team, { x: at.x, y: this.L.netY - this.side(team) * 14 * this.L.S });
    this.lock(p);
    p.runTo(spot.x, spot.y, { rest: 'blockReady' });
    this.block = { p, attacker, team };
    this.defend(team, [p]);
  }

  // Il muro salta insieme a chi schiaccia: t = quanto manca al colpo.
  blockJump(attacker, t) {
    const b = this.block;
    if (!b || b.attacker !== attacker) return;
    const p = b.p;
    const S = this.L.S;
    const load = 0.1;
    this.waitTime(Math.max(0, t - BLOCK_UP - load)).then(async () => {
      if (this.state !== 'play' || p.airborne) return;
      this.lock(p);
      p.play('blockUp');
      await this.waitTime(load);
      p.jump(BLOCK_JUMP * S, BLOCK_UP * 2, {
        onLand: () => {
          p.play('blockLand');
          this.release(p, 450);
        },
      });
    });
  }

  // Rincorsa verso la rete e salto: il pallone parte da dov'è e arriva sulla mano di p in cima al salto,
  // in almeno minTotal secondi. Restituisce il punto in cui lo colpisce.
  // Ognuno salta alto a modo suo (p.jumpH): più è alto, più resta in aria. In aria va ancora un po'
  // avanti (salto in avanti, come nella rincorsa vera). apexZ: il pallone sale almeno fin lì (il lancio
  // alto della battuta in salto). pose / hitAnim: posa del colpo (HIT, TIP_HIT) e animazione.
  async jumpAndHit(p, minTotal, { apexZ = null, approachLen = 22, pose = 'HIT', hitAnim = 'spikeHit' } = {}) {
    const L = this.L;
    const S = L.S;
    const toward = this.side(p.team);
    const start = p.move ? { x: p.move.x, y: p.move.y } : { x: p.x, y: p.y };
    const approach = this.clampSide(p.team, { x: start.x, y: start.y + toward * approachLen * S }, -10);
    const air = this.clampSide(p.team, { x: approach.x, y: approach.y + toward * 8 * S }, -10);
    const hitAt = { x: (approach.x + air.x) / 2, y: (approach.y + air.y) / 2 };
    const height = p.jumpH ?? SPIKE_JUMP;
    const tUp = T_UP * Math.sqrt(height / SPIKE_JUMP); // salto più alto = più tempo in aria
    this.lock(p);
    const runT = p.timeTo(approach.x, approach.y);
    const need = runT + T_LOAD + tUp;
    const c = this.contactAt(p, hitAt, pose, height * S);
    const arrived = this.flyBall(c, { T: Math.max(minTotal, need), apexZ, spin: 6 });
    const total = this.ball.flight.T;
    await this.waitTime(total - need);
    await new Promise((resolve) => p.runTo(approach.x, approach.y, { onArrive: resolve, rest: 'spikeLoad', anim: 'approach' }));
    p.play('spikeLoad');
    playSfx('jump');
    await this.waitTime(T_LOAD);
    p.play('spikeAir');
    p.jump(height * S, tUp * 2, {
      onLand: () => {
        p.play('land');
        this.release(p, 300);
      },
    });
    p.runTo(air.x, air.y, { speed: dist(approach, air) / (tUp * 2) / S });
    this.blockJump(p, tUp);
    await this.waitTime(tUp - 0.06);
    p.play(hitAnim);
    await arrived;
    return c;
  }

  // ------------------------------------------------------------------ costruzione del gioco: il computer

  async cpuBuild(got) {
    const f = this.ball.flight;
    const setter = this.nearest('away', f.to, got.last);
    this.goTo(setter, this.standFor(setter, f.to, 'SET_HIT'), null, 'ready');
    // ricezione scarsa: a volte la rimanda di là senza attaccare
    if (got.grade === 'poor' && Math.random() < 0.35) {
      await this.waitFor(() => f.t >= f.T * 0.6);
      return this.freeBall(setter, 'bump', this.randomPoint('home'));
    }
    let mates = this.teams.away.filter((m) => FRONT_ROW.includes(m.slot) && m !== setter);
    if (!mates.length) mates = this.teams.away.filter((m) => m !== setter);
    const attacker = Phaser.Math.RND.pick(mates);
    await this.waitFor(() => f.t >= f.T * 0.6);
    const set = await this.setTo(setter, attacker, this.cpuResult(setter.stats.set), { jump: this.jumpSetChance(got) });
    if (set.fault) return set.fault;
    this.prepareBlock('home', attacker, set.to);
    // l'alzata va dritta sulla mano dell'attaccante in cima al salto
    const kind = Math.random() < 0.3 ? 'tip' : 'spike';
    const target = kind === 'tip' ? this.tipTarget() : this.cpuTarget();
    return this.attack(attacker, target, kind, this.cpuResult(attacker.stats.attack), set.quality, 1.05);
  }

  // Un punto a caso nella metà campo `team` (dmin-dmax = distanza dalla rete in mezzi campi).
  randomPoint(team, dmin = 0.15, dmax = 0.95) {
    const L = this.L;
    return this.clampSide(team, { x: rand(L.courtLeft, L.courtRight), y: L.netY - this.side(team) * rand(dmin, dmax) * L.half }, 8);
  }

  // Il computer mira ai buchi: tra alcuni punti a caso sceglie quello più lontano dai tuoi giocatori.
  cpuTarget(dmin, dmax) {
    let best = null;
    let bestScore = -Infinity;
    for (let i = 0; i < 10; i++) {
      const q = this.randomPoint('home', dmin, dmax);
      const far = Math.min(...this.teams.home.map((p) => dist(p, q)));
      const score = far + rand(0, 40) * this.L.S;
      if (score > bestScore) {
        bestScore = score;
        best = q;
      }
    }
    return best;
  }

  // Palla corta: vicino alla rete, dove non c'è nessuno.
  tipTarget() {
    return this.cpuTarget(0.08, 0.35);
  }

  // Tutti al proprio posto (chi è in aria ci va quando atterra).
  regroup(team) {
    if (this.state !== 'play') return;
    for (const p of this.teams[team]) {
      if (p.airborne) continue;
      if (this.drag?.p === p) continue;
      const q = this.homeSpot(p);
      p.runTo(q.x, q.y, { rest: 'ready' });
    }
  }

  // ------------------------------------------------------------------ punti

  // scorer: chi ha fatto punto (faccia e nome nella scritta), null se è un errore degli avversari.
  async pointTo(team, reason, scorer = null) {
    this.block = null;
    this.clearPanel();
    this.clearAim();
    this.ring = null;
    this.score[team] += 1;
    if (team === 'home') {
      this.stats.points += 1;
      if (reason === 'ACE!') this.stats.aces += 1;
      playSfx('crowd');
    }
    this.updateHud();
    playSfx('whistle');
    const mine = team === 'home';
    this.calm = true;
    this.celebrate(team);
    for (const p of this.teams[other(team)]) {
      p.locked = false;
      p.play('sad');
    }
    // "PUNTO TUO" o "PUNTO LORO" nel colore della squadra (come gli anelli e i nomi sotto i piedi)
    const ring = KITS[kitFor(team, this.setup.mode)].ring;
    this.banner(mine ? 'PUNTO TUO!' : 'PUNTO LORO!', null, ring, false, scorer?.team === team ? scorer : null);
    await this.waitTime(2.2);
    for (const p of this.players) {
      p.locked = false;
      p.play('idle');
    }
  }

  // Chi fa punto festeggia: corre verso i compagni (si radunano) e poi esulta, ognuno a modo suo.
  celebrate(team) {
    const list = this.teams[team];
    const c = { x: list.reduce((a, p) => a + p.x, 0) / list.length, y: list.reduce((a, p) => a + p.y, 0) / list.length };
    for (const p of list) {
      p.locked = false;
      if (p.airborne) {
        p.play('cheer');
        continue;
      }
      const q = this.clampSide(team, { x: p.x + (c.x - p.x) * 0.5, y: p.y + (c.y - p.y) * 0.5 }, 8);
      p.runTo(q.x, q.y, { rest: 'cheer', speed: 95 });
    }
  }

  // Tutti tornano al loro posto e chi batte va a battere col pallone.
  async resetForServe() {
    this.placeForServe(false);
    const server = this.server(this.serving);
    // chi batte guarda la rete e resta fermo (non si gira verso il pallone che ha in mano)
    this.lock(server);
    await this.waitFor(() => this.players.every((p) => !p.moving));
    const hand = server.point('hands');
    await this.flyBall({ ...hand, z: hand.z + 1 * this.L.S }, { T: 0.55, apexZ: 60 * this.L.S, spin: 6 });
    this.holdBall(server);
    server.play('hold');
    await this.waitTime(0.3);
  }

  placeForServe(instant) {
    this.endDrag();
    for (const team of ['home', 'away']) {
      for (const p of this.teams[team]) {
        p.manualSpot = null;
        const q = p.slot === 0 && team === this.serving ? this.serveSpot(team) : this.spot(team, p.slot);
        if (instant) {
          p.x = q.x;
          p.y = q.y;
          p.render();
        } else {
          p.runTo(q.x, q.y);
        }
      }
    }
    this.updateHud();
    if (instant) {
      const server = this.server(this.serving);
      this.lock(server);
      this.holdBall(server);
      server.play('hold');
    }
  }

  endMatch() {
    if (this.ended) return;
    this.ended = true;
    const U = this.U;
    const won = this.winner() === 'home';
    this.state = 'over';
    this.clearPanel();
    for (const p of this.teams.home) p.play(won ? 'cheer' : 'sad');
    for (const p of this.teams.away) p.play(won ? 'sad' : 'cheer');
    playSfx(won ? 'oneup' : 'gameover');
    if (won) {
      for (let i = 0; i < 8; i++) {
        this.time.delayedCall(i * 160, () => this.burst(rand(20, U.W - 20), rand(U.hudBottom + 40, U.panelTop - 40), 16, Phaser.Math.RND.pick([0xffd23f, 0x4ef0ff, 0xff4fa0, 0x7dff6b])));
      }
    }
    const result = this.forfeit === 'home' ? "L'avversario è uscito" : `${this.score.home} - ${this.score.away}`;
    this.banner(won ? 'HAI VINTO!' : 'HAI PERSO', result, won ? COLORS.gold : '#ff8fa3', true);
    this.time.delayedCall(2800, () => this.finish());
  }

  finalScore() {
    const won = this.winner() === 'home';
    return this.stats.points * 100 + this.stats.aces * 100 + this.stats.spikes * 20 + this.stats.bonus + (won ? 1000 : 0);
  }

  finish() {
    if (this.finished) return;
    this.finished = true;
    this.state = 'over';
    const online = this.online ? { online: true, opponent: this.online.opponentName, forfeit: this.forfeit } : {};
    if (this.online) this.closeOnline();
    goTo(this, 'Results', {
      minigameId: this.minigameId,
      score: this.finalScore(),
      stats: {
        pointsWon: this.score.home,
        pointsLost: this.score.away,
        won: this.winner() === 'home',
        aces: this.stats.aces,
        spikes: this.stats.spikes,
        // campo e squadre (per il database online)
        mode: this.setup.mode,
        home: this.setup.home,
        away: this.setup.away,
        ...online,
      },
    });
  }

  // ------------------------------------------------------------------ scelte del giocatore

  // Tocca un compagno (o vicino a lui) nella tua metà campo: frecce sopra le teste.
  chooseTeammate(p) {
    const U = this.U;
    const mates = this.teams.home.filter((m) => m !== p);
    this.markPlayers(mates);
    return new Promise((resolve) => {
      const zone = this.add.zone(0, U.hudBottom, U.W, U.panelTop - U.hudBottom).setOrigin(0).setInteractive().setDepth(2700);
      this.addPanel(zone);
      zone.on('pointerdown', (pointer) => {
        // il compagno più vicino al tocco, sullo schermo (a metà del corpo)
        let mate = mates[0];
        let best = Infinity;
        for (const m of mates) {
          const q = this.view.toScreen(m.x, m.y, m.z + 40 * this.L.S);
          const d = Math.hypot(q.x - pointer.x, q.y - pointer.y);
          if (d < best) {
            best = d;
            mate = m;
          }
        }
        this.clearPanel();
        this.drawAim(p, mate, 0x7dff6b);
        playSfx('tick');
        resolve(mate);
      });
    });
  }

  // Tocca un punto della metà campo `team` (un punto del campo, non un giocatore).
  chooseCourtPoint(team, from) {
    const U = this.U;
    this.highlightSide(team);
    return new Promise((resolve) => {
      const zone = this.add.zone(0, U.hudBottom, U.W, U.panelTop - U.hudBottom).setOrigin(0).setInteractive().setDepth(2700);
      this.addPanel(zone);
      zone.on('pointerdown', (pointer) => {
        // mentre scegli dove battere puoi ancora spostare i tuoi giocatori: tocca uno di loro
        if (team !== 'home' && this.startDrag(pointer, true)) return;
        const ground = this.view.groundAt(pointer.x, pointer.y);
        if (!ground) return;
        const q = this.clampSide(team, ground);
        this.clearPanel();
        this.drawAim(from, q, 0xffd23f);
        playSfx('tick');
        resolve(q);
      });
    });
  }

  // La metà campo da toccare si illumina.
  highlightSide(team) {
    const area = this.view.highlight(team);
    area.alpha = 0.35;
    this.tweens.add({ targets: area, alpha: 1, duration: 450, yoyo: true, repeat: -1 });
    this.addPanel(area);
  }

  // Freccia a puntini (come in Inazuma Eleven) da chi colpisce al punto scelto: una parabola in 3D.
  drawAim(from, to, color) {
    const g = this.aim;
    const S = this.L.S;
    g.clear();
    const startZ = 60 * S;
    const peak = 50 * S;
    const n = 22;
    for (let i = 1; i < n; i++) {
      const u = i / n;
      const q = this.view.toScreen(from.x + (to.x - from.x) * u, from.y + (to.y - from.y) * u, startZ * (1 - u) + peak * 4 * u * (1 - u));
      g.fillStyle(0x1b1326).fillRect(Math.round(q.x) - 2, Math.round(q.y) - 2, 4, 4);
      g.fillStyle(color).fillRect(Math.round(q.x) - 1, Math.round(q.y) - 1, 3, 3);
    }
    this.groundCircle(g, to, 9 * S, 2, color);
    this.groundCircle(g, to, 12 * S, 1, 0x1b1326);
  }

  // Cerchio a terra (raggio r sul campo), visto in prospettiva.
  groundCircle(g, c, r, width, color, alpha = 1) {
    const points = [];
    for (let i = 0; i < 28; i++) {
      const a = (i / 28) * Math.PI * 2;
      points.push(this.view.toScreen(c.x + Math.cos(a) * r, c.y + Math.sin(a) * r, 0));
    }
    g.lineStyle(width, color, alpha).strokePoints(points, true, true);
  }

  clearAim() {
    this.aim.clear();
  }

  // Indicatore stile NBA 2K: una barra accanto al giocatore che si riempie; si ferma toccando lo schermo.
  // Zone: rosso (troppo presto o troppo tardi), giallo (buono) e una striscia verde (tempismo perfetto).
  // Con syncTo la barra arriva al verde esattamente in quel momento (tempo di gioco: la ricezione);
  // altrimenti si riempie in tempo reale mentre il gioco è fermo.
  // Restituisce { grade: 'green' | 'yellow' | 'red', q } (q = quanto il giallo era vicino al verde).
  timingMeter(p, { stat = 0.7, widthScale = 1, syncTo = null, lead = 0 } = {}) {
    const gw = (METER.green + METER.greenStat * stat) * widthScale;
    const yw = (METER.yellow + METER.yellowStat * stat) * widthScale;
    const game = syncTo !== null;
    const target = rand(METER.target[0], METER.target[1]);
    const D = game ? Math.max(0.3, lead) / target : METER.fill;
    const start = game ? syncTo - lead : this.realTime;
    const g = this.add.graphics().setDepth(2950);
    return new Promise((resolve) => {
      const m = { p, gw, yw, D, start, game, g, target, value: 0, done: false };
      m.finish = () => {
        if (m.done) return;
        m.done = true;
        if (this.meter === m) this.meter = null;
        this.tapWaiter = null;
        const off = m.value - m.target;
        const a = Math.abs(off);
        const grade = a <= gw ? 'green' : a <= yw ? 'yellow' : 'red';
        const q = grade === 'green' ? 1 : grade === 'yellow' ? 1 - (a - gw) / (yw - gw) : 0;
        m.stopped = grade;
        this.drawMeter(m);
        this.meterResult(GRADES[grade === 'red' ? (off < 0 ? 'early' : 'late') : grade]);
        playSfx(grade === 'green' ? 'coin' : grade === 'yellow' ? 'tick' : 'bump');
        this.time.delayedCall(450, () => g.destroy());
        resolve({ grade, q, early: off < 0 });
      };
      this.meter = m;
      this.tapWaiter = m.finish;
    });
  }

  // La scritta dell'esito in basso a destra, sopra il pannello: compare con un piccolo rimbalzo e sparisce.
  meterResult(info) {
    const U = this.U;
    this.meterLabel?.destroy();
    const t = pixelText(this, U.W - U.safe.right - 12, U.panelTop - 12, info.label, { size: TEXT_SIZE.normal, color: info.color })
      .setOrigin(1, 1)
      .setDepth(3700);
    t.setShadow(2, 2, COLORS.ink, 0, false, true);
    this.meterLabel = t;
    this.tweens.add({ targets: t, scale: { from: 1.4, to: 1 }, duration: 220, ease: 'Back.easeOut' });
    this.tweens.add({
      targets: t,
      alpha: 0,
      delay: 1100,
      duration: 250,
      onComplete: () => {
        t.destroy();
        if (this.meterLabel === t) this.meterLabel = null;
      },
    });
  }

  updateMeter() {
    const m = this.meter;
    if (!m) return;
    const now = m.game ? this.gameTime : this.realTime;
    m.value = Math.max(0, (now - m.start) / m.D);
    if (m.value >= 1) {
      m.value = 1;
      m.finish();
      return;
    }
    this.drawMeter(m);
  }

  // La barra (come in NBA 2K): le zone sono scure e si accendono mentre la barra si riempie;
  // la tacca bianca indica dove si è arrivati. Fermata, la cornice prende il colore ottenuto.
  drawMeter(m) {
    const S = 1;
    const U = this.U;
    const g = m.g;
    const p = m.p;
    const h = 84;
    const w = 12;
    // accanto al giocatore, sullo schermo
    const at = this.view.toScreen(p.x, p.y, p.z);
    const right = at.x + 40 + w < U.W;
    const x = Math.round(right ? at.x + 24 : at.x - 24 - w);
    const bottom = Math.round(Phaser.Math.Clamp(at.y - 6, U.hudBottom + h + 8, U.panelTop - 8));
    const yAt = (v) => Math.round(bottom - Math.max(0, Math.min(1, v)) * h);
    const fill = Math.min(1, m.value);
    const T = m.target;
    const zones = [
      [0, T - m.yw, 0x5a1a24, 0xff4a5a],
      [T - m.yw, T - m.gw, 0x6a5410, 0xffd23f],
      [T - m.gw, T + m.gw, 0x1f5a26, 0x7dff6b],
      [T + m.gw, Math.min(1, T + m.yw), 0x6a5410, 0xffd23f],
      [Math.min(1, T + m.yw), 1, 0x5a1a24, 0xff4a5a],
    ];
    g.clear();
    g.fillStyle(hex(COLORS.ink)).fillRoundedRect(x - 3 * S, bottom - h - 3 * S, w + 6 * S, h + 6 * S, 3 * S);
    for (const [a, b, dark, bright] of zones) {
      const top = yAt(b);
      const bot = yAt(a);
      g.fillStyle(dark).fillRect(x, top, w, Math.max(1, bot - top));
      if (fill > a) {
        const litTop = yAt(Math.min(b, fill));
        g.fillStyle(bright).fillRect(x, litTop, w, Math.max(1, bot - litTop));
      }
    }
    // tacche ai bordi del verde e tacca bianca che sale
    g.fillStyle(0xffffff, 0.6).fillRect(x - 2 * S, yAt(T), 2 * S, S).fillRect(x + w, yAt(T), 2 * S, S);
    g.fillStyle(0xffffff).fillRect(x - 3 * S, yAt(fill) - S, w + 6 * S, 2 * S);
    if (m.stopped) {
      const color = { green: 0x7dff6b, yellow: 0xffd23f, red: 0xff4a5a }[m.stopped];
      g.lineStyle(2 * S, color).strokeRoundedRect(x - 4 * S, bottom - h - 4 * S, w + 8 * S, h + 8 * S, 3 * S);
    }
  }


  // ------------------------------------------------------------------ interfaccia

  // In alto: stemmi delle squadre, punteggio e pausa.
  createHud() {
    const L = this.U;
    const g = this.add.graphics().setDepth(5000);
    g.fillStyle(hex('#0c0a1c'), 0.92).fillRect(0, 0, L.W, L.hudBottom);
    g.fillStyle(hex('#3a4a9a')).fillRect(0, L.hudBottom - 2, L.W, 2);
    const cy = L.hudTop + HUD_H / 2;
    const badge = (x, color, letter) => {
      g.fillStyle(hex(COLORS.ink)).fillRoundedRect(x - 16, cy - 17, 32, 34, 6);
      g.fillStyle(hex(color)).fillRoundedRect(x - 14, cy - 15, 28, 30, 5);
      pixelText(this, x, cy + 1, letter, { size: TEXT_SIZE.normal }).setOrigin(0.5).setDepth(5001);
    };
    badge(L.safe.left + 26, '#2f5fae', 'A');
    badge(L.W - L.safe.right - 26, '#b8392c', 'R');
    this.scoreText = {
      home: pixelText(this, L.safe.left + 52, cy + 1, '0', { size: TEXT_SIZE.big }).setOrigin(0, 0.5).setDepth(5001),
      away: pixelText(this, L.W - L.safe.right - 52, cy + 1, '0', { size: TEXT_SIZE.big }).setOrigin(1, 0.5).setDepth(5001),
    };
    this.serveDot = this.add.image(0, cy, 'volley:ball', 0).setDepth(5001);
    this.pauseButton = new PixelButton(this, L.cx, cy, {
      width: 44,
      height: 40,
      label: 'II',
      onClick: () => this.pauseGame(),
    }).setDepth(5002);
    this.pauseButton.setVisible(false);
    this.updateHud();
  }

  updateHud() {
    const L = this.U;
    this.scoreText.home.setText(String(this.score.home).padStart(2, '0'));
    this.scoreText.away.setText(String(this.score.away).padStart(2, '0'));
    this.serveDot.setX(this.serving === 'home' ? L.safe.left + 52 + this.scoreText.home.width + 14 : L.W - L.safe.right - 52 - this.scoreText.away.width - 14);
  }

  // In basso: la scritta su cosa fare (titolo e spiegazione), niente di più.
  createPanel() {
    const L = this.U;
    const g = this.add.graphics().setDepth(5000);
    g.fillStyle(hex('#0c0a1c')).fillRect(0, L.panelTop, L.W, L.H - L.panelTop);
    g.fillStyle(hex('#3a4a9a')).fillRect(0, L.panelTop, L.W, 2);
    this.promptTitle = pixelText(this, L.cx, L.panelTop + PANEL_PAD, '', { size: TEXT_SIZE.normal, color: COLORS.white })
      .setOrigin(0.5, 0).setDepth(5001);
    this.promptTitle.setShadow(2, 2, COLORS.ink, 0, false, true);
    this.promptText = pixelText(this, L.cx, L.panelTop + PANEL_PAD + 22, '', {
      size: TEXT_SIZE.small, color: COLORS.mist, align: 'center', wrapWidth: L.W - 40,
    }).setOrigin(0.5, 0).setDepth(5001);
  }

  prompt(title, text = '') {
    // uno scambio rimasto a metà dopo la fine della partita (es. avversario uscito) non scrive più niente
    if (!this.promptTitle?.active) return;
    this.promptTitle.setText(title);
    this.promptText.setText(text);
  }

  addPanel(object) {
    this.panelObjects.push(object);
    return object;
  }

  // Toglie pulsanti, frecce e zone toccabili della scelta in corso.
  clearPanel() {
    for (const o of this.panelObjects) {
      this.tweens.killTweensOf(o);
      o.destroy();
    }
    this.panelObjects = [];
    this.markers = [];
    this.meter = null;
    this.prompt('', '');
  }

  // Frecce gialle che saltellano sopra le teste.
  markPlayers(list) {
    for (const p of list) {
      const arrow = this.add.image(0, -100, 'volley:arrow').setScale(2).setDepth(2800);
      this.addPanel(arrow);
      this.markers.push({ arrow, p });
    }
  }

  popup(text, x, y, color = COLORS.white) {
    const U = this.U;
    const label = pixelText(this, Phaser.Math.Clamp(x, 60, U.W - 60), y, text, { size: TEXT_SIZE.small, color }).setOrigin(0.5).setDepth(3500);
    label.setShadow(1, 1, COLORS.ink, 0, false, true);
    this.tweens.add({ targets: label, y: y - 24, duration: 900, ease: 'Quad.easeOut' });
    this.tweens.add({ targets: label, alpha: 0, delay: 600, duration: 350, onComplete: () => label.destroy() });
  }

  // Scritta sopra un punto del campo (x, y a terra, z altezza).
  popupAt(text, q, color) {
    const at = this.view.toScreen(q.x, q.y, q.z ?? 0);
    this.popup(text, at.x, Math.max(this.U.hudBottom + 20, at.y), color);
  }

  // Scritta grande in mezzo al campo, col sottotitolo sotto (null = niente sottotitolo).
  // who: un giocatore (chi ha fatto punto), con la faccia e il nome in una riga sotto, nel colore della sua squadra.
  banner(title, subtitle, color, stay = false, who = null) {
    const L = this.U;
    const row = who ? BANNER_ROW : 0;
    const text = subtitle ? 48 : 26; // dove finiscono le scritte, sotto la riga del titolo
    const netTop = this.view.toScreen(this.L.cx, this.L.netY, NET_H * this.L.S).y;
    const y = Math.round(Phaser.Math.Clamp(netTop - 40 - row / 2, L.hudBottom + 40, L.panelTop - 60 - row));
    const size = textWidth(title, TEXT_SIZE.big) <= L.W - 24 ? TEXT_SIZE.big : TEXT_SIZE.normal;
    const back = this.add.rectangle(0, y - 26, L.W, 26 + text + row, hex(COLORS.ink), 0.7).setOrigin(0).setDepth(3600);
    const main = pixelText(this, L.cx, y, title, { size, color }).setOrigin(0.5).setDepth(3601);
    main.setShadow(2, 2, COLORS.ink, 0, false, true);
    const objects = [back, main];
    const pop = [main];
    if (subtitle) {
      const sub = pixelText(this, L.cx, y + 28, subtitle, { size: TEXT_SIZE.small, color: COLORS.white }).setOrigin(0.5).setDepth(3601);
      objects.push(sub);
      pop.push(sub);
    }
    if (who) {
      // la faccia ingrandita per un fattore intero, il nome accanto: tutti e due centrati
      const cy = y + text + row / 2;
      const frame = this.textures.getFrame(who.faceKey);
      const zoom = Math.max(1, Math.floor((row - 8) / Math.max(frame?.height ?? 1, 1)));
      const face = this.add.image(0, cy, who.faceKey).setScale(zoom).setOrigin(0, 0.5).setDepth(3601);
      const gap = 10;
      // i nomi lunghi (es. ELISA TRUE CRIME) col font piccolo, se non ci stanno
      const fits = face.displayWidth + gap + textWidth(who.displayName, TEXT_SIZE.normal) <= L.W - 24;
      const name = pixelText(this, 0, cy, who.displayName, { size: fits ? TEXT_SIZE.normal : TEXT_SIZE.small, color: who.ringColor })
        .setOrigin(0, 0.5)
        .setDepth(3601);
      name.setShadow(2, 2, COLORS.ink, 0, false, true);
      const left = Math.round(L.cx - (face.displayWidth + gap + name.width) / 2);
      // entrano scivolando da destra
      face.x = left + 24;
      name.x = left + face.displayWidth + gap + 24;
      objects.push(face, name);
      this.tweens.add({ targets: [face, name], x: '-=24', duration: 260, ease: 'Back.easeOut' });
    }
    this.tweens.add({ targets: pop, scale: { from: 1.6, to: 1 }, duration: 260, ease: 'Back.easeOut' });
    this.tweens.add({ targets: objects, alpha: { from: 0, to: 1 }, duration: 200 });
    if (!stay) {
      this.tweens.add({ targets: objects, alpha: 0, delay: 1300, duration: 250, onComplete: () => objects.forEach((o) => o.destroy()) });
    }
  }

  burst(x, y, count, tint = 0xffffff) {
    this.fx.setParticleTint(tint);
    this.fx.explode(count, x, y);
  }

  // Scintille in un punto del campo.
  burstAt(q, count, tint) {
    const at = this.view.toScreen(q.x, q.y, q.z ?? 0);
    this.burst(at.x, at.y, count, tint);
  }

  // ------------------------------------------------------------------ inizio, pausa, sistema

  showStart() {
    const L = this.U;
    const add = (o) => {
      this.overlay.push(o.setDepth(6000));
      return o;
    };
    add(this.add.rectangle(0, 0, L.W, L.H, hex(COLORS.ink), 0.78).setOrigin(0));
    let y = L.hudBottom + 40;
    add(pixelText(this, L.cx, y, 'AYO VOLLEY', { size: TEXT_SIZE.big, color: COLORS.gold }).setOrigin(0.5));
    y += 44;
    // online si parte da soli (l'altro telefono aspetta)
    if (this.online) {
      add(pixelText(this, L.cx, y - 14, `Online contro ${this.online.opponentName}`, { size: TEXT_SIZE.small, color: COLORS.purple }).setOrigin(0.5));
      this.time.delayedCall(ONLINE_START_MS, () => this.state === 'ready' && this.startPlay());
    }
    const tap = add(pixelText(this, L.cx, y + (this.online ? 6 : 0), this.online ? 'Si parte!' : this.resume ? 'Tocca per continuare' : 'Tocca per iniziare').setOrigin(0.5));
    this.tweens.add({ targets: tap, alpha: 0.25, duration: 520, yoyo: true, repeat: -1 });
    y += 36;
    // spiegazione scritta dall'autore
    const hints = [
      `Vince la prima squadra che arriva a ${WIN_POINTS}. Il gioco si compone di più fasi:`,
      "Battuta e schiacciata: tocca dove vuoi indirizzare la palla e ferma l'indicatore.",
      "Palleggio: tocca il compagno a cui alzare per la schiacciata e ferma l'indicatore.",
      "Ricezione: subito dopo l'attacco avversario sii veloce e ferma l'indicatore in tempo.",
      "Ogni indicatore ha una linea bianca mobile e una fissa: l'obiettivo è fermarle il più vicino possibile.",
      'Gli attacchi perfetti sono più difficili da difendere.',
      'Se fai primo, secondo e terzo tocco perfetti farai la combo perfetta.',
    ];
    for (const hint of hints) {
      const t = add(pixelText(this, L.cx, y, hint, { size: TEXT_SIZE.small, align: 'center', wrapWidth: L.W - 48 }).setOrigin(0.5, 0));
      y += Math.ceil(t.height) + 10;
    }
    const record = getRecord(this.minigameId);
    if (record > 0 && !this.online) add(pixelText(this, L.cx, y + 4, `Record: ${record}`, { size: TEXT_SIZE.small, color: COLORS.gold }).setOrigin(0.5, 0));
  }

  clearOverlay() {
    for (const o of this.overlay) {
      this.tweens.killTweensOf(o);
      o.destroy();
    }
    this.overlay = [];
  }

  setupInput() {
    this.input.on('pointerdown', (pointer, over) => {
      if (this.paused) return;
      if (this.state === 'ready') {
        this.startPlay();
        return;
      }
      if (over.length) return;
      // un tuo giocatore preso col dito: lo si trascina (solo quando il gioco non aspetta un tocco)
      if (!this.tapWaiter && this.startDrag(pointer)) return;
      if (this.tapWaiter) {
        const waiter = this.tapWaiter;
        this.tapWaiter = null;
        waiter();
        this.ringFlash = 0.15;
      }
    });
    this.input.on('pointermove', (pointer) => {
      if (this.drag && pointer.id === this.drag.id) this.moveDrag(pointer);
    });
    const release = (pointer) => {
      if (this.drag && pointer.id === this.drag.id) this.endDrag();
    };
    this.input.on('pointerup', release);
    this.input.on('pointerupoutside', release);
    const keyboard = this.input.keyboard;
    keyboard?.on('keydown-SPACE', () => {
      if (this.tapWaiter && !this.paused) {
        const waiter = this.tapWaiter;
        this.tapWaiter = null;
        waiter();
      }
    });
    for (const key of ['P', 'ESC']) keyboard?.on(`keydown-${key}`, () => (this.paused ? this.resumeGame() : this.pauseGame()));
  }

  startPlay() {
    this.clearOverlay();
    this.pauseButton.setVisible(true);
    this.playMatch();
  }

  pauseGame() {
    if (this.paused || this.state !== 'play') return;
    this.paused = true;
    this.tweens.pauseAll();
    this.time.paused = true;
    const L = this.U;
    const add = (o) => {
      this.overlay.push(o.setDepth(7000));
      return o;
    };
    add(this.add.rectangle(0, 0, L.W, L.H, hex(COLORS.ink), 0.82).setOrigin(0).setInteractive());
    let y = Math.round(L.H * 0.3);
    add(pixelText(this, L.cx, y, 'PAUSA', { size: TEXT_SIZE.big }).setOrigin(0.5));
    const w = evenDown(Math.min(260, L.W - 64));
    y += 76;
    add(new PixelButton(this, L.cx, y, {
      width: w, height: 56, label: 'Riprendi', fontSize: TEXT_SIZE.normal,
      face: COLORS.grass, faceLight: COLORS.grassLight, textColor: COLORS.ink,
      onClick: () => this.resumeGame(),
    }));
    y += 72;
    add(new PixelButton(this, L.cx, y, {
      width: w, height: 56, label: this.online ? 'Abbandona' : 'Termina partita', face: COLORS.red, faceLight: COLORS.orange,
      onClick: () => this.quitMatch(),
    }));
    y += 56;
    // online la pausa ferma solo il tuo telefono: l'avversario aspetta
    const note = this.online ? "L'avversario ti aspetta.\nSe abbandoni perdi la partita." : 'I punti fatti finora\nvengono salvati.';
    add(pixelText(this, L.cx, y, note, { size: TEXT_SIZE.small, color: COLORS.mist, align: 'center' }).setOrigin(0.5, 0));
  }

  resumeGame() {
    if (!this.paused) return;
    this.paused = false;
    this.tweens.resumeAll();
    this.time.paused = false;
    this.clearOverlay();
  }

  quitMatch() {
    this.paused = false;
    this.tweens.resumeAll();
    this.time.paused = false;
    this.state = 'over';
    // online: chi abbandona perde, l'altro vince a tavolino
    if (this.online) {
      this.forfeit = 'away';
      this.closeOnline('quit');
    }
    this.finish();
  }

  setupSystemEvents() {
    const onHidden = () => this.pauseGame();
    // online la finestra che perde il fuoco (es. due finestre affiancate sul computer) non va in pausa:
    // si ferma solo quando si esce davvero dall'app o dalla scheda
    const onBlur = () => {
      if (!this.online) this.pauseGame();
    };
    const onResize = () => {
      clearTimeout(this.resizeTimer);
      this.resizeTimer = setTimeout(() => this.handleResize(), 150);
    };
    this.game.events.on(Phaser.Core.Events.HIDDEN, onHidden);
    this.game.events.on(Phaser.Core.Events.BLUR, onBlur);
    this.scale.on('resize', onResize);
    this.events.once('shutdown', () => {
      this.game.events.off(Phaser.Core.Events.HIDDEN, onHidden);
      this.game.events.off(Phaser.Core.Events.BLUR, onBlur);
      this.scale.off('resize', onResize);
      clearTimeout(this.resizeTimer);
      this.state = 'over';
    });
  }

  // Cambiando dimensioni si ricomincia lo scambio, tenendo il punteggio.
  handleResize() {
    // online non si può ricominciare lo scambio (l'altro telefono è a metà): si resta così
    if (!this.sys.isActive() || this.finished || this.online) return;
    this.scene.restart({
      minigameId: this.minigameId,
      setup: this.setup,
      resume: this.state === 'ready' && !this.resume ? null : { home: this.score.home, away: this.score.away, serving: this.serving, stats: this.stats },
    });
  }

  // ------------------------------------------------------------------ ciclo principale

  update(time, deltaMs) {
    if (!this.view || this.paused) return;
    const real = Math.min(deltaMs, 50) / 1000;
    const dt = real * this.speed;
    this.gameTime += dt;
    this.realTime += real;
    for (const p of this.players) {
      // chi non sta per colpire guarda la palla
      p.lookAt = p.locked || this.ball.holder === p ? null : this.ball;
      p.update(dt);
    }
    this.followBall(dt);
    // il gioco ora aspetta un tocco (o il giocatore deve colpire): il dito lascia il giocatore
    if (this.drag && (!this.canDrag(this.drag.force) || this.drag.p.locked)) this.endDrag();
    this.updateBall(dt);
    for (const w of [...this.waiters]) {
      if (w.cond()) {
        this.waiters.delete(w);
        w.resolve();
      }
    }
    this.drawRing(real);
    this.updateMeter();
    this.placeNameTags();
    const S = this.L.S;
    const bob = Math.round(Math.sin(time / 140) * 3);
    for (const m of this.markers) {
      const n = m.p.point('neck');
      const at = this.view.toScreen(n.x, n.y, n.z + 40 * S);
      m.arrow.setPosition(Math.round(at.x), Math.round(at.y + bob));
    }
    if (this.ballGlow) {
      const at = this.view.toScreen(this.ball.x, this.ball.y, this.ball.z);
      this.ballGlow.setPosition(at.x, at.y);
    }
    this.view.render();
  }

  // I nomi sotto i piedi dei giocatori (sotto il cerchio della squadra), sempre dentro lo schermo.
  placeNameTags() {
    const U = this.U;
    const S = this.L.S;
    for (const p of this.players) {
      const t = p.nameTag;
      if (!t) continue;
      t.setVisible(p.group.visible);
      const at = this.view.toScreen(p.x, p.y + 15 * S, 0);
      const half = t.width / 2 + 2;
      t.setPosition(Math.round(Phaser.Math.Clamp(at.x, half, U.W - half)), Math.round(Math.min(at.y + 2, U.panelTop - t.height - 2)));
    }
  }

  // Cerchio della ricezione a terra: si chiude nel momento giusto.
  drawRing(real) {
    const g = this.ringGfx;
    g.clear();
    if (this.ringFlash > 0) this.ringFlash -= real;
    const S = this.L.S;
    // il giocatore che stai trascinando: cerchio sotto i piedi e dove sta andando
    if (this.drag) {
      const { p, to } = this.drag;
      this.groundCircle(g, p, 13 * S, 3, 0x7dff6b, 0.95);
      if (to && dist(p, to) > 4 * S) this.groundCircle(g, to, 8 * S, 2, 0x7dff6b, 0.6);
    }
    const r = this.ring;
    if (!r) return;
    const left = r.t - this.gameTime;
    if (left > r.lead) return;
    const inner = 10 * S;
    const radius = inner + Math.max(0, left / r.lead) * 44 * S;
    this.groundCircle(g, r, inner, 2, 0xffffff, 0.6);
    this.groundCircle(g, r, radius, 3, this.ringFlash > 0 ? 0xffd23f : 0xffffff, 1);
  }

}

// la partita online (le mosse dell'avversario al posto di quelle del computer): onlinePlay.js
Object.assign(AyoVolleyScene.prototype, ONLINE_METHODS);
