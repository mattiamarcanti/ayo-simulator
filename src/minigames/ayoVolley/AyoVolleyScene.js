// Ayo Volley: pallavolo 3 contro 3 visto dall'alto (stile Inazuma Eleven).
// La tua squadra (Ayo e i compagni scelti nella sezione Personaggi) gioca nella metà campo in basso,
// gli avversari del computer in quella in alto.
//
// Come si gioca:
// - battuta: tocchi il campo avversario per mirare, poi fermi la barra della potenza
//   (troppo piano = rete, troppo forte = fuori);
// - ricezione: quando la palla arriva, tocchi lo schermo mentre il cerchio a terra si chiude;
// - quando la palla scende su un tuo giocatore il gioco si ferma e scegli con i pulsanti in basso:
//   bagher, palleggio o schiaccia. Poi tocchi il campo per direzionare: nella tua metà per passarla
//   (la prende il compagno più vicino), in quella avversaria per mandarla di là o schiacciare.
// Vince chi arriva a WIN_POINTS con almeno due punti di vantaggio (al massimo MAX_POINTS).
//
// Il campo è un piano visto dall'alto: (x, y) è il punto a terra, z l'altezza.
// Sullo schermo un oggetto alto z si disegna z pixel più su della sua ombra.
// Lo scambio è scritto come una sequenza (funzioni async) che aspetta il tempo di gioco:
// quando il gioco si ferma per una scelta (speed = 0) tutto si ferma, giocatori e pallone compresi.
import { COLORS, TEXT_SIZE } from '../../config.js';
import { playSfx } from '../../audio/sfx.js';
import { AYO_ID, COMPANIONS, faceTexture, getCharacter } from '../../characters.js';
import { getEquipped, getRecord, getTeam } from '../../save.js';
import { enterScene, goTo } from '../../scenes/nav.js';
import { PixelButton } from '../../ui/Button.js';
import { getSafeArea } from '../../ui/safeArea.js';
import { pixelText } from '../../ui/text.js';
import { evenDown, hex } from '../../utils.js';
import { POSE_POINTS, createCourt, createVolleyTextures } from './art.js';
import { VolleyPlayer } from './VolleyPlayer.js';

export const MINIGAME_ID = 'ayo_volley';

const WIN_POINTS = 11;
const MAX_POINTS = 15;
// altezze in pixel prima dell'ingrandimento
const NET_H = 56; // altezza della rete
const SPIKE_JUMP = 32; // salto della schiacciata
const BALL_R = 6;
const HUD_H = 44;
const PANEL_H = 120;
// posti in campo (squadra in basso): fx = da sinistra a destra, d = distanza dalla rete in mezzi campi.
// 0 dietro al centro (batte), 1 avanti a sinistra, 2 avanti a destra.
const SPOTS = [
  { fx: 0.5, d: 0.7 },
  { fx: 0.27, d: 0.3 },
  { fx: 0.73, d: 0.3 },
];
const FRONT_ROW = [1, 2];
const AYO_SLOT = 2; // Ayo gioca avanti a destra
const COMPANION_SLOTS = [1, 0]; // dove vanno i compagni scelti, in ordine
// tempi della schiacciata
const T_LOAD = 0.16;
const T_UP = 0.3;
// barra della potenza: dove finisce ogni zona
const ZONES = [
  { to: 0.12, id: 'net', color: '#b13e53' },
  { to: 0.42, id: 'soft', color: '#ffcd75' },
  { to: 0.78, id: 'strong', color: '#38b764' },
  { to: 0.88, id: 'perfect', color: '#a7f070' },
  { to: 1, id: 'out', color: '#b13e53' },
];
// ricezione: quanto si può sbagliare il tempo (secondi)
const WINDOWS = { perfect: 0.075, good: 0.16, poor: 0.26 };
const RING_LEAD = 0.95;
const GRADE_TEXT = { perfect: ['PERFETTA!', '#a7f070'], good: ['BUONA', '#ffffff'], poor: ['SCARSA', '#ffcd75'] };
// pulsanti in basso
const ACTIONS = [
  { id: 'bump', label: 'Bagher' },
  { id: 'set', label: 'Palleggio' },
  { id: 'spike', label: 'Schiaccia' },
];

const other = (team) => (team === 'home' ? 'away' : 'home');
const rand = (a, b) => a + Math.random() * (b - a);
const zoneOf = (v) => ZONES.find((z) => v <= z.to) ?? ZONES[ZONES.length - 1];
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

export class AyoVolleyScene extends Phaser.Scene {
  constructor() {
    super('AyoVolley');
  }

  init(data) {
    this.minigameId = data?.minigameId ?? MINIGAME_ID;
    this.resume = data?.resume ?? null;
  }

  create() {
    this.tweens.resumeAll();
    this.time.paused = false;
    createVolleyTextures(this);
    this.L = this.computeLayout();
    this.state = 'ready';
    this.paused = false;
    this.finished = false;
    this.speed = 1;
    this.gameTime = 0;
    this.waiters = new Set();
    this.tapWaiter = null;
    this.ring = null;
    this.meter = null;
    this.markers = [];
    this.panelObjects = [];
    this.overlay = [];
    const r = this.resume;
    this.score = { home: r?.home ?? 0, away: r?.away ?? 0 };
    this.serving = r?.serving ?? 'home';
    this.stats = r?.stats ?? { points: 0, spikes: 0, aces: 0, perfect: 0, bonus: 0 };

    this.add.image(0, 0, createCourt(this, this.L)).setOrigin(0).setDepth(0);
    this.drawNet();
    this.createPlayers();
    this.createBall();
    this.createHud();
    this.createPanel();
    this.aim = this.add.graphics().setDepth(4);
    this.ringGfx = this.add.graphics().setDepth(3);
    this.fx = this.add.particles(0, 0, 'volley:dot', {
      speed: { min: 40, max: 160 }, lifespan: 450, alpha: { start: 1, end: 0 }, gravityY: 200, emitting: false,
    }).setDepth(3000);
    this.setupInput();
    this.setupSystemEvents();
    this.placeForServe(true);
    this.showStart();
    enterScene(this);
  }

  // ------------------------------------------------------------------ misure

  computeLayout() {
    const W = this.scale.width;
    const H = this.scale.height;
    const safe = getSafeArea();
    const S = Phaser.Math.Clamp(Math.floor(W / 420), 1, 2);
    const hudTop = safe.top;
    const hudBottom = hudTop + HUD_H;
    const panelTop = H - safe.bottom - PANEL_H;
    // sopra e sotto il campo resta spazio per chi batte (e per le teste di chi sta in fondo)
    const courtTop = hudBottom + 66 * S;
    const courtBottom = panelTop - 44 * S;
    const netY = Math.round((courtTop + courtBottom) / 2);
    const courtW = Math.min(W - 52, 380 * S);
    const courtLeft = Math.round((W - courtW) / 2);
    return {
      W, H, safe, S, hudTop, hudBottom, panelTop,
      courtTop, courtBottom, courtLeft, courtRight: courtLeft + courtW, courtW, netY,
      half: netY - courtTop, cx: Math.round(W / 2),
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

  // ------------------------------------------------------------------ rete

  drawNet() {
    const L = this.L;
    const { S, netY } = L;
    const top = netY - NET_H * S;
    const meshBottom = top + 22 * S;
    const left = L.courtLeft - 12 * S;
    const right = L.courtRight + 12 * S;
    const g = this.add.graphics().setDepth(10 + netY);
    // pali
    for (const x of [left, right]) {
      g.fillStyle(0x3a3f52).fillRect(x - 3 * S, top - 4 * S, 6 * S, netY - top + 4 * S);
      g.fillStyle(0xc8ccd8).fillRect(x - 2 * S, top - 4 * S, 3 * S, netY - top + 4 * S);
    }
    // maglia della rete (si vede attraverso)
    g.fillStyle(0x1b1326, 0.35).fillRect(L.courtLeft - 4 * S, top, L.courtW + 8 * S, meshBottom - top);
    g.fillStyle(0xffffff, 0.35);
    for (let x = L.courtLeft - 4 * S; x < L.courtRight + 4 * S; x += 4 * S) g.fillRect(x, top, 1, meshBottom - top);
    for (let y = top; y < meshBottom; y += 4 * S) g.fillRect(L.courtLeft - 4 * S, y, L.courtW + 8 * S, 1);
    // nastro bianco in alto e in basso, cavi fino ai pali
    g.fillStyle(0xffffff).fillRect(L.courtLeft - 4 * S, top - 2 * S, L.courtW + 8 * S, 3 * S);
    g.fillStyle(0xdfe6f4).fillRect(L.courtLeft - 4 * S, meshBottom, L.courtW + 8 * S, 2 * S);
    g.fillStyle(0x8a93a6).fillRect(left, top - S, L.courtLeft - 4 * S - left, S).fillRect(L.courtRight + 4 * S, top - S, right - L.courtRight - 4 * S, S);
    // antenne a strisce
    for (const x of [L.courtLeft - 4 * S, L.courtRight + 3 * S]) {
      for (let k = 0; k < 5; k++) g.fillStyle(k % 2 ? 0xffffff : 0xe04a3a).fillRect(x, top - 2 * S - (k + 1) * 4 * S, S * 2, 4 * S);
    }
  }

  // ------------------------------------------------------------------ squadre

  createPlayers() {
    const L = this.L;
    const team = getTeam();
    const homeDefs = Array.from({ length: SPOTS.length }, () => null);
    homeDefs[AYO_SLOT] = { face: faceTexture(this, AYO_ID, getEquipped()), name: 'AYO' };
    let clone = 2;
    COMPANION_SLOTS.slice(0, COMPANIONS).forEach((slot, i) => {
      const c = getCharacter(team[i]);
      homeDefs[slot] = c
        ? { face: faceTexture(this, c.id), name: c.name.toUpperCase() }
        : { face: faceTexture(this, null), name: `AYO ${clone++}` };
    });
    const make = (def, teamId, slot) => {
      const q = this.spot(teamId, slot);
      const p = new VolleyPlayer(this, {
        kit: teamId,
        face: def.face,
        facing: q.x < L.cx ? 1 : -1,
        scale: L.S,
        x: q.x,
        y: q.y,
        name: def.name,
      });
      p.team = teamId;
      p.slot = slot;
      return p;
    };
    this.teams = {
      home: homeDefs.map((def, slot) => make(def, 'home', slot)),
      away: SPOTS.map((_, slot) => make({ face: faceTexture(this, null), name: `RIVALE ${slot + 1}` }, 'away', slot)),
    };
  }

  get players() {
    return [...this.teams.home, ...this.teams.away];
  }

  // Chi batte: il giocatore che in questo momento sta dietro (posto 0).
  server(team) {
    return this.teams[team].find((p) => p.slot === 0);
  }

  // Rotazione: tra un punto e l'altro ognuno passa al posto successivo
  // (dietro → avanti a sinistra → avanti a destra → dietro), così si cambia posizione e batte sempre un altro.
  rotate(team) {
    for (const p of this.teams[team]) p.slot = (p.slot + 1) % SPOTS.length;
  }

  // Il giocatore della squadra più vicino al punto (escluso `except`).
  nearest(team, q, except = null) {
    let best = null;
    for (const p of this.teams[team]) {
      if (p === except) continue;
      if (!best || dist(p, q) < dist(best, q)) best = p;
    }
    return best;
  }

  // Dove deve stare p perché la mano della posa `pose` sia sul pallone in `ball` (punto a terra).
  // Il giocatore guarda verso il centro del campo; chi sta per colpire non si gira più verso la palla.
  standFor(p, ball, pose) {
    const L = this.L;
    const facing = ball.x < L.cx ? 1 : -1;
    p.planFacing = facing;
    p.locked = true;
    const q = POSE_POINTS[pose].handF;
    return this.clampSide(p.team, { x: ball.x - q.x * L.S * facing, y: ball.y + 2 * L.S }, -10);
  }

  // Corre in `stand`, si gira come deciso da standFor e si mette nella posa `rest`.
  goTo(p, stand, onArrive, rest = 'idle') {
    p.runTo(stand.x, stand.y, {
      rest,
      onArrive: () => {
        p.setFacing(p.planFacing);
        onArrive?.();
      },
    });
  }

  // Punto in cui il pallone tocca le mani di p fermo in `at` con la posa `pose` (jump = altezza del salto).
  contactAt(p, at, pose, jump = 0) {
    const q = POSE_POINTS[pose].handF;
    const S = this.L.S;
    const facing = p.planFacing ?? p.facing;
    return { x: at.x + q.x * S * facing, y: at.y - 2 * S, z: jump - q.y * S + 3 * S };
  }

  contactZ(pose) {
    return -POSE_POINTS[pose].handF.y * this.L.S + 3 * this.L.S;
  }

  // ------------------------------------------------------------------ pallone

  createBall() {
    const L = this.L;
    this.ball = { x: L.cx, y: L.netY, z: 0, flight: null, holder: null, spin: 0, fast: false };
    this.ballShadow = this.add.ellipse(0, 0, 10 * L.S, 4 * L.S, 0x000000, 0.35).setDepth(2);
    this.ballSprite = this.add.image(0, 0, 'volley:ball', 0).setScale(L.S);
    this.trail = this.add.particles(0, 0, 'volley:dot', {
      lifespan: 200, alpha: { start: 0.7, end: 0 }, scale: { start: L.S, end: 0.3 }, tint: [0xffd23f, 0xffffff], frequency: 16, emitting: false,
    });
  }

  // Il pallone vola in linea retta a terra e con una parabola in altezza (apexZ = circa l'altezza massima).
  // Restituisce una promessa che si risolve all'arrivo (se nel frattempo nessuno lo colpisce).
  flyBall(to, { T, apexZ = null, fast = false, spin = 10 }) {
    const b = this.ball;
    b.holder = null;
    const from = { x: b.x, y: b.y, z: b.z };
    const mid = (from.z + to.z) / 2;
    const peak = apexZ === null ? 0 : Math.max(0, apexZ - mid);
    const f = { from, to, T: Math.max(0.05, T), t: 0, peak, spin };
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
      const q = b.holder.point('handF');
      b.x = q.x + 2 * L.S * b.holder.facing;
      b.y = q.y + 1;
      b.z = q.z + 3 * L.S;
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
        f.resolve();
      }
    }
    const sy = Math.round(b.y - b.z);
    this.ballSprite.setPosition(Math.round(b.x), sy).setFrame(Math.floor(b.spin) % 4).setDepth(10 + b.y + 0.5);
    const k = Phaser.Math.Clamp(1 - b.z / (140 * L.S), 0.4, 1);
    this.ballShadow.setPosition(Math.round(b.x), Math.round(b.y)).setScale(k, k);
    this.trail.setPosition(b.x, sy).setDepth(10 + b.y);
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
    const L = this.L;
    this.dim?.destroy();
    this.dim = this.add.rectangle(0, L.hudBottom, L.W, L.panelTop - L.hudBottom, hex(COLORS.ink), 0.22).setOrigin(0).setDepth(2500);
    this.ballGlow?.destroy();
    this.ballGlow = this.add.circle(0, 0, 10 * L.S, 0xffd23f, 0.3).setDepth(2600);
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
      await this.pointTo(result.winner, result.reason);
      if (this.winner()) break;
      this.serving = result.winner;
      this.rotate('home');
      this.rotate('away');
      await this.resetForServe();
    }
    this.endMatch();
  }

  winner() {
    const { home, away } = this.score;
    if (home >= MAX_POINTS || (home >= WIN_POINTS && home - away >= 2)) return 'home';
    if (away >= MAX_POINTS || (away >= WIN_POINTS && away - home >= 2)) return 'away';
    return null;
  }

  // Uno scambio: restituisce { winner, reason }.
  async rally(server) {
    let attack = server === 'home' ? await this.homeServe() : await this.cpuServe();
    for (;;) {
      if (attack.fault) {
        await attack.landed;
        return { winner: other(attack.team), reason: attack.fault };
      }
      const defender = other(attack.team);
      const got = defender === 'home' ? await this.homeReceive(attack) : await this.cpuReceive(attack);
      if (!got) return { winner: attack.team, reason: attack.kind === 'serve' ? 'ACE!' : 'PUNTO!' };
      attack = defender === 'home' ? await this.homeBuild(got) : await this.cpuBuild(got);
    }
  }

  // ------------------------------------------------------------------ battuta

  async homeServe() {
    const p = this.server('home');
    this.prompt('Battuta!', 'Tocca il campo avversario per mirare');
    const target = await this.chooseCourtPoint('away', p, false);
    const power = await this.powerMeter('BATTUTA');
    return this.serveSequence(p, target, power);
  }

  async cpuServe() {
    const p = this.server('away');
    this.prompt('Battuta avversaria', 'Preparati a ricevere!');
    await this.waitTime(0.8);
    this.prompt('', '');
    const target = this.randomPoint('home');
    const roll = Math.random();
    const power = roll < 0.05 ? 0.06 : roll < 0.1 ? 0.95 : rand(0.3, 0.85);
    return this.serveSequence(p, target, power);
  }

  async serveSequence(p, target, power) {
    const S = this.L.S;
    p.locked = true;
    p.planFacing = p.x < this.L.cx ? 1 : -1;
    p.setFacing(p.planFacing);
    p.play('serveToss');
    const hit = this.contactAt(p, p, 'SERVE_HIT');
    await this.flyBall({ x: hit.x, y: hit.y, z: hit.z + 34 * S }, { T: 0.4, spin: 4 });
    p.play('serveHit');
    await this.flyBall(hit, { T: 0.12, spin: 4 });
    playSfx('spike');
    this.burst(hit.x, hit.y - hit.z, 6);
    this.time.delayedCall(450, () => {
      p.play('idle');
      p.locked = false;
    });
    return this.launchAttack(p, { target, power, kind: 'serve' });
  }

  // Manda il pallone dall'altra parte. power decide la zona: rete, piano, forte, perfetta, fuori.
  launchAttack(p, { target, power, kind }) {
    const L = this.L;
    const S = L.S;
    const zone = zoneOf(power);
    const b = this.ball;
    const from = { x: b.x, y: b.y, z: b.z };
    const ground = BALL_R * S;
    const own = -this.side(p.team); // dalla rete verso la propria metà
    const speed = { net: 230, soft: 170, strong: 250, perfect: 350, out: 270 }[zone.id] * S * (kind === 'free' ? 0.75 : 1);
    if (kind === 'spike' && p.team === 'home') this.stats.spikes += 1;
    this.clearAim();
    // chi ha mandato la palla di là torna ai propri posti
    this.waitTime(0.7).then(() => this.regroup(p.team));

    if (zone.id === 'net') {
      // in rete: arriva sul nastro e cade dalla sua parte
      const x = from.x + (target.x - from.x) * 0.5;
      const netPoint = { x, y: L.netY + own * 3 * S, z: (NET_H - 14) * S };
      const T = Math.max(0.3, Math.hypot(netPoint.x - from.x, netPoint.y - from.y) / speed);
      const landed = this.flyBall(netPoint, { T, fast: kind === 'spike' }).then(() => {
        playSfx('bump');
        this.popup('RETE!', x, L.netY - NET_H * S - 10, '#ff8fa3');
        return this.flyBall({ x, y: L.netY + own * 16 * S, z: ground }, { T: 0.45 });
      }).then(() => this.bounce());
      return { team: p.team, kind, fault: 'RETE!', landed };
    }
    const otherTeam = other(p.team);
    let land;
    if (zone.id === 'out') {
      // lungo oltre la riga di fondo
      const endY = otherTeam === 'away' ? L.courtTop - rand(10, 24) * S : L.courtBottom + rand(10, 24) * S;
      land = { x: Phaser.Math.Clamp(target.x + rand(-10, 10) * S, 8, L.W - 8), y: endY };
    } else {
      const spread = { soft: 12, strong: 7, perfect: 3 }[zone.id] * S;
      land = this.clampSide(otherTeam, { x: target.x + rand(-spread, spread), y: target.y + rand(-spread, spread) }, 3);
    }
    const to = { x: land.x, y: land.y, z: ground };
    let apexZ = kind === 'spike' ? null : Math.max(from.z, to.z) + (kind === 'free' ? 70 : 30) * S;
    apexZ = this.clearNet(from, to, apexZ);
    const T = Math.max(0.42, dist(from, to) / speed + (kind === 'free' ? 0.45 : 0));
    const landed = this.flyBall(to, { T, apexZ, fast: kind !== 'free' && zone.id !== 'soft', spin: 16 });
    if (zone.id === 'out') {
      landed.then(() => {
        this.popup('FUORI!', land.x, land.y - 30 * S, '#ff8fa3');
        return this.bounce();
      });
      return { team: p.team, kind, fault: 'FUORI!', landed };
    }
    return { team: p.team, kind, zone: zone.id, land, landed };
  }

  // Il pallone tocca terra e rimbalza.
  async bounce() {
    const L = this.L;
    const b = this.ball;
    playSfx('floor');
    this.burst(b.x, b.y, 8, 0xd9b38a);
    const dir = b.y < L.netY ? -1 : 1;
    await this.flyBall({ x: b.x + rand(-10, 10) * L.S, y: b.y + dir * 18 * L.S, z: b.z }, { T: 0.5, apexZ: 24 * L.S, spin: 6 });
  }

  // ------------------------------------------------------------------ ricezione

  async homeReceive(attack) {
    const L = this.L;
    const f = this.ball.flight;
    if (!f) return null;
    const cross = this.crossing(f, this.contactZ('BUMP_HIT'));
    const p = this.nearest('home', cross);
    this.goTo(p, this.standFor(p, cross, 'BUMP_HIT'), null, 'bumpPrep');
    const tContact = this.gameTime + cross.t - f.t;
    const strict = attack.zone === 'perfect' ? 0.75 : attack.zone === 'strong' ? 0.9 : 1;
    this.ring = { x: cross.x, y: cross.y, t: tContact, lead: Math.min(RING_LEAD, tContact - this.gameTime) };
    this.prompt('Ricezione!', 'Tocca lo schermo quando il cerchio si chiude');

    const tap = await this.waitTap(tContact + WINDOWS.poor * strict);
    this.ring = null;
    const dt = tap === null ? Infinity : Math.abs(tap - tContact);
    const grade = dt <= WINDOWS.perfect * strict ? 'perfect' : dt <= WINDOWS.good * strict ? 'good' : dt <= WINDOWS.poor * strict ? 'poor' : null;
    this.clearPanel();
    if (!grade) {
      await this.waitFor(() => this.gameTime >= tContact - 0.1);
      p.play('dive');
      this.popup(tap === null ? 'MANCATA!' : tap < tContact ? 'TROPPO PRESTO!' : 'TROPPO TARDI!', p.x, p.y - 70 * L.S, '#ff8fa3');
      await f.promise;
      p.locked = false;
      await this.bounce();
      return null;
    }
    await this.waitFor(() => this.gameTime >= tContact - 0.07);
    p.play('bump');
    await this.waitFor(() => this.gameTime >= tContact);
    this.ball.flight = null;
    playSfx('ball');
    const [text, color] = GRADE_TEXT[grade];
    this.popup(text, p.x, p.y - 70 * L.S, color);
    if (grade === 'perfect') {
      this.stats.perfect += 1;
      this.stats.bonus += 25;
    }
    this.release(p);
    return this.passToSetter(p, grade);
  }

  // Dopo il tocco il giocatore torna a guardare la palla.
  release(p, delay = 400) {
    this.time.delayedCall(delay, () => {
      p.locked = false;
      if (!p.moving && !p.airborne) p.play('idle');
    });
  }

  // Probabilità che il computer riprenda la palla: dipende dal colpo e da quanto è lontano il difensore.
  // Più o meno: battuta forte nei buchi presa 2 volte su 3, schiacciata forte nei buchi 4 su 10,
  // schiacciata perfetta nei buchi quasi mai; addosso a un difensore si prende molto più spesso.
  digChance(attack, p, q) {
    const d = Math.min(1, dist(p, q) / (60 * this.L.S));
    const rules = {
      serve: { base: 0.92, far: 0.3, power: { soft: 0.05, strong: -0.05, perfect: -0.3 } },
      spike: { base: 0.88, far: 0.45, power: { soft: 0.08, strong: -0.12, perfect: -0.45 } },
      free: { base: 0.98, far: 0.2, power: {} },
    };
    const r = rules[attack.kind] ?? rules.spike;
    return Phaser.Math.Clamp(r.base + (r.power[attack.zone] ?? 0) - d * r.far, 0.03, 0.97);
  }

  async cpuReceive(attack) {
    const f = this.ball.flight;
    if (!f) return null;
    const cross = this.crossing(f, this.contactZ('BUMP_HIT'));
    const p = this.nearest('away', cross);
    const ok = Math.random() < this.digChance(attack, p, cross);
    const stand = this.standFor(p, cross, 'BUMP_HIT');
    // se non ci arriva, si butta ma resta un po' corto
    this.goTo(p, ok ? stand : { x: p.x + (stand.x - p.x) * 0.6, y: p.y + (stand.y - p.y) * 0.6 }, null, 'bumpPrep');
    const tContact = this.gameTime + cross.t - f.t;
    await this.waitFor(() => this.gameTime >= tContact - 0.3);
    p.play('bumpPrep');
    await this.waitFor(() => this.gameTime >= tContact - 0.07);
    if (!ok) {
      p.play('dive');
      await f.promise;
      p.locked = false;
      await this.bounce();
      return null;
    }
    p.play('bump');
    await this.waitFor(() => this.gameTime >= tContact);
    this.ball.flight = null;
    playSfx('ball');
    this.release(p);
    const roll = Math.random();
    return this.passToSetter(p, roll < 0.45 ? 'perfect' : roll < 0.85 ? 'good' : 'poor');
  }

  // Dopo la ricezione la palla va verso la rete, a chi alza (un giocatore di prima linea).
  passToSetter(p, grade) {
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
    const to = { ...point, z: this.contactZ('SET_HIT') };
    const apexZ = { perfect: 125, good: 110, poor: 85 }[grade] * S;
    const T = 1.05 + dist(to, this.ball) / (300 * S);
    this.flyBall(to, { T, apexZ, spin: 8 });
    return { team, touches: 1, last: p, grade };
  }

  // ------------------------------------------------------------------ costruzione del gioco: la tua squadra

  async homeBuild(got) {
    let { touches, last } = got;
    for (;;) {
      const f = this.ball.flight;
      const p = this.nearest('home', f.to, last);
      this.goTo(p, this.standFor(p, f.to, 'SET_HIT'));
      await this.waitFor(() => this.ball.flight !== f || f.t >= f.T * 0.55);
      this.freeze();
      const third = touches >= 2;
      const choice = await this.chooseAction(p, third);
      if (choice === 'spike') {
        this.prompt('Schiaccia!', 'Tocca un avversario o un punto del loro campo');
        const target = await this.chooseCourtPoint('away', p, true);
        const power = await this.powerMeter('SCHIACCIATA');
        this.unfreeze();
        return this.spike(p, target, power);
      }
      if (!third) {
        this.prompt(choice === 'set' ? 'Palleggio' : 'Bagher', 'Tocca dove passarla: la prende il compagno più vicino');
        const point = await this.choosePassPoint(p);
        this.unfreeze();
        await this.pass(p, choice, point);
        touches += 1;
        last = p;
        continue;
      }
      this.prompt('Di là!', 'Tocca dove mandarla nel campo avversario');
      const target = await this.chooseCourtPoint('away', p, false);
      this.unfreeze();
      return this.freeBall(p, choice, target);
    }
  }

  // Tocco con bagher o palleggio: il pallone arriva alle mani di p e va verso `point` (nella sua metà).
  async pass(p, kind, point) {
    const L = this.L;
    const S = L.S;
    await this.touch(p, kind);
    const spread = (kind === 'set' ? 4 : 16) * S;
    const q = this.clampSide(p.team, { x: point.x + rand(-spread, spread), y: point.y + rand(-spread, spread) });
    const to = { ...q, z: this.contactZ('SET_HIT') };
    const apexZ = (kind === 'set' ? 120 : 95) * S;
    const T = 0.95 + dist(to, this.ball) / (300 * S);
    this.clearAim();
    this.flyBall(to, { T, apexZ, spin: 8 });
  }

  // Il pallone arriva alle mani di p (posa del bagher o del palleggio) e lui lo colpisce.
  async touch(p, kind) {
    const b = this.ball;
    const L = this.L;
    const pose = kind === 'set' ? 'SET_HIT' : 'BUMP_HIT';
    const at = p.move ? { x: p.move.x, y: p.move.y } : { x: p.x, y: p.y };
    const c = this.contactAt(p, at, pose);
    const left = b.flight ? Math.max(0.25, b.flight.T - b.flight.t) : 0.3;
    const arrived = this.flyBall(c, { T: left, apexZ: Math.max(b.z, c.z) + 6 * L.S, spin: 6 });
    // si mette in posizione (mani davanti alla fronte o braccia unite) e poi colpisce
    if (left > 0.3) await this.waitTime(left - 0.3);
    p.play(kind === 'set' ? 'setPrep' : 'bumpPrep');
    await this.waitTime(Math.min(left, 0.3) - 0.07);
    p.play(kind === 'set' ? 'set' : 'bump');
    await arrived;
    playSfx('ball');
    this.release(p, 450);
  }

  async freeBall(p, kind, target) {
    await this.touch(p, kind);
    return this.launchAttack(p, { target, power: 0.3, kind: 'free' });
  }

  // Rincorsa verso la rete, salto e schiacciata (vale per tutte e due le squadre).
  // Il pallone parte da dov'è e arriva sulla mano di p in cima al salto, in almeno minTotal secondi.
  async spike(p, target, power, minTotal = 0.6) {
    const L = this.L;
    const S = L.S;
    const toward = this.side(p.team);
    const start = p.move ? { x: p.move.x, y: p.move.y } : { x: p.x, y: p.y };
    const approach = this.clampSide(p.team, { x: start.x, y: start.y + toward * 16 * S }, -10);
    p.planFacing = approach.x < L.cx ? 1 : -1;
    p.locked = true;
    const runT = p.timeTo(approach.x, approach.y);
    const total = Math.max(minTotal, runT + T_LOAD + T_UP);
    const c = this.contactAt(p, approach, 'HIT', SPIKE_JUMP * S);
    const arrived = this.flyBall(c, { T: total, apexZ: Math.max(this.ball.z, c.z) + 22 * S, spin: 6 });
    await this.waitTime(total - (runT + T_LOAD + T_UP));
    await new Promise((resolve) => p.runTo(approach.x, approach.y, { onArrive: resolve, rest: 'spikeLoad' }));
    p.setFacing(p.planFacing);
    p.play('spikeLoad');
    playSfx('jump');
    await this.waitTime(T_LOAD);
    p.play('spikeAir');
    p.jump(SPIKE_JUMP * S, T_UP * 2, {
      onLand: () => {
        p.play('land');
        this.release(p, 300);
      },
    });
    await this.waitTime(T_UP - 0.06);
    p.play('spikeHit');
    await arrived;
    // da lontano dalla rete è più facile sbagliare: la potenza conta meno
    const far = Math.abs(p.y - L.netY) / L.half;
    const effective = Phaser.Math.Clamp(power - Math.max(0, far - 0.4) * 0.35, 0, 1);
    const zone = zoneOf(effective);
    playSfx('spike');
    this.burst(c.x, c.y - c.z, 14);
    if (zone.id === 'strong' || zone.id === 'perfect') this.cameras.main.shake(140, 0.006);
    if (zone.id === 'perfect') this.cameras.main.flash(80, 255, 255, 255);
    return this.launchAttack(p, { target, power: effective, kind: 'spike' });
  }

  // ------------------------------------------------------------------ costruzione del gioco: il computer

  async cpuBuild(got) {
    const f = this.ball.flight;
    const setter = this.nearest('away', f.to, got.last);
    this.goTo(setter, this.standFor(setter, f.to, 'SET_HIT'), null, 'setPrep');
    // ricezione scarsa: a volte la rimanda di là senza attaccare
    if (got.grade === 'poor' && Math.random() < 0.35) {
      await this.waitFor(() => f.t >= f.T * 0.6);
      return this.freeBall(setter, 'bump', this.randomPoint('home'));
    }
    let front = this.teams.away.filter((m) => FRONT_ROW.includes(m.slot) && m !== setter);
    if (!front.length) front = this.teams.away.filter((m) => m !== setter);
    const attacker = Phaser.Math.RND.pick(front);
    await this.waitFor(() => f.t >= f.T * 0.6);
    await this.touch(setter, 'set');
    // l'alzata va dritta sulla mano dell'attaccante in cima al salto
    const roll = Math.random();
    const power = roll < 0.06 ? 0.05 : roll < 0.12 ? 0.95 : rand(0.35, 0.86);
    return this.spike(attacker, this.cpuTarget(), power, 1.05);
  }

  // Un punto a caso nella metà campo `team`.
  randomPoint(team) {
    const L = this.L;
    return this.clampSide(team, { x: rand(L.courtLeft, L.courtRight), y: L.netY - this.side(team) * rand(0.15, 0.95) * L.half }, 8);
  }

  // Il computer mira ai buchi: tra alcuni punti a caso sceglie quello più lontano dai tuoi giocatori.
  cpuTarget() {
    let best = null;
    let bestScore = -Infinity;
    for (let i = 0; i < 10; i++) {
      const q = this.randomPoint('home');
      const far = Math.min(...this.teams.home.map((p) => dist(p, q)));
      const score = far + rand(0, 40) * this.L.S;
      if (score > bestScore) {
        bestScore = score;
        best = q;
      }
    }
    return best;
  }

  // Tutti al proprio posto (chi è in aria ci va quando atterra).
  regroup(team) {
    if (this.state !== 'play') return;
    for (const p of this.teams[team]) {
      if (p.airborne) continue;
      const q = this.spot(team, p.slot);
      p.runTo(q.x, q.y);
    }
  }

  // ------------------------------------------------------------------ punti

  async pointTo(team, reason) {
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
    for (const p of this.teams[team]) p.play('cheer');
    for (const p of this.teams[other(team)]) p.play('sad');
    this.banner(mine ? reason : 'PUNTO LORO', mine ? 'Punto per te!' : reason === 'ACE!' ? 'Ace!' : reason, mine ? COLORS.gold : '#ff8fa3');
    await this.waitTime(1.6);
    for (const p of this.players) {
      p.locked = false;
      p.play('idle');
    }
  }

  // Tutti tornano al loro posto e chi batte va a battere col pallone.
  async resetForServe() {
    this.placeForServe(false);
    const server = this.server(this.serving);
    await this.waitFor(() => this.players.every((p) => !p.moving));
    const hand = server.point('handF');
    await this.flyBall({ ...hand, z: hand.z + 3 * this.L.S }, { T: 0.55, apexZ: 60 * this.L.S, spin: 6 });
    this.holdBall(server);
    server.play('hold');
    await this.waitTime(0.3);
  }

  placeForServe(instant) {
    for (const team of ['home', 'away']) {
      for (const p of this.teams[team]) {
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
      this.holdBall(server);
      server.play('hold');
    }
  }

  endMatch() {
    const L = this.L;
    const won = this.winner() === 'home';
    this.state = 'over';
    this.clearPanel();
    for (const p of this.teams.home) p.play(won ? 'cheer' : 'sad');
    for (const p of this.teams.away) p.play(won ? 'sad' : 'cheer');
    playSfx(won ? 'oneup' : 'gameover');
    if (won) {
      for (let i = 0; i < 8; i++) {
        this.time.delayedCall(i * 160, () => this.burst(rand(20, L.W - 20), rand(L.courtTop, L.courtBottom), 16, Phaser.Math.RND.pick([0xffd23f, 0x4ef0ff, 0xff4fa0, 0x7dff6b])));
      }
    }
    this.banner(won ? 'HAI VINTO!' : 'HAI PERSO', `${this.score.home} - ${this.score.away}`, won ? COLORS.gold : '#ff8fa3', true);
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
    goTo(this, 'Results', {
      minigameId: this.minigameId,
      score: this.finalScore(),
      stats: {
        pointsWon: this.score.home,
        pointsLost: this.score.away,
        won: this.winner() === 'home',
        aces: this.stats.aces,
        spikes: this.stats.spikes,
      },
    });
  }

  // ------------------------------------------------------------------ scelte del giocatore

  // Pulsanti in basso: bagher, palleggio, schiaccia.
  chooseAction(p, third) {
    this.prompt(third ? 'Terzo tocco: mandala di là!' : `Tocca a ${p.name}!`, '');
    this.markPlayers([p]);
    return new Promise((resolve) => {
      this.showButtons(ACTIONS.map((a) => ({
        ...a,
        onClick: () => {
          this.clearPanel();
          playSfx('tick');
          resolve(a.id);
        },
      })));
    });
  }

  // Tocca la tua metà campo: la palla va lì e la prende il compagno più vicino (toccando un compagno, va a lui).
  choosePassPoint(p) {
    const L = this.L;
    const mates = this.teams.home.filter((m) => m !== p);
    this.markPlayers(mates);
    this.highlightSide('home');
    return new Promise((resolve) => {
      const zone = this.add.zone(0, L.netY + 4, L.W, L.panelTop - L.netY - 4).setOrigin(0).setInteractive().setDepth(2700);
      this.addPanel(zone);
      zone.on('pointerdown', (pointer) => {
        let q = { x: pointer.x, y: pointer.y + 30 * L.S };
        const mate = this.nearest('home', q, p);
        if (dist(mate, q) < 26 * L.S) q = { x: mate.x, y: mate.y };
        q = this.clampSide('home', q);
        this.clearPanel();
        this.drawAim(p, q, 0x7dff6b);
        playSfx('tick');
        resolve(q);
      });
    });
  }

  // Tocca un punto della metà campo `team`. Con snap, toccando vicino a un giocatore si mira a lui.
  chooseCourtPoint(team, from, snap) {
    const L = this.L;
    if (snap) this.markPlayers(this.teams[team]);
    this.highlightSide(team);
    return new Promise((resolve) => {
      const top = team === 'away' ? L.hudBottom : L.netY + 4;
      const bottom = team === 'away' ? L.netY - 4 : L.panelTop;
      const zone = this.add.zone(0, top, L.W, bottom - top).setOrigin(0).setInteractive().setDepth(2700);
      this.addPanel(zone);
      zone.on('pointerdown', (pointer) => {
        // si tocca di solito il corpo: il punto a terra è un po' più giù
        let q = { x: pointer.x, y: pointer.y + 24 * L.S };
        if (snap) {
          const near = this.nearest(team, q);
          if (near && dist(near, q) < 26 * L.S) q = { x: near.x, y: near.y };
        }
        q = this.clampSide(team, q);
        this.clearPanel();
        this.drawAim(from, q, snap ? 0x4ef0ff : 0xffd23f);
        playSfx('tick');
        resolve(q);
      });
    });
  }

  // La metà campo da toccare si illumina.
  highlightSide(team) {
    const L = this.L;
    const top = team === 'away' ? L.courtTop : L.netY;
    const h = team === 'away' ? L.netY - L.courtTop : L.courtBottom - L.netY;
    const area = this.add.rectangle(L.courtLeft, top, L.courtW, h, 0xffd23f, 0.3).setOrigin(0).setDepth(3).setAlpha(0.35);
    this.tweens.add({ targets: area, alpha: 1, duration: 450, yoyo: true, repeat: -1 });
    this.addPanel(area);
  }

  // Freccia a puntini (come in Inazuma Eleven) da chi colpisce al punto scelto.
  drawAim(from, to, color) {
    const g = this.aim;
    const S = this.L.S;
    g.clear();
    const a = { x: from.x, y: from.y - 30 * S };
    const b = { x: to.x, y: to.y };
    const c = { x: (a.x + b.x) / 2 + (b.y - a.y) * 0.15, y: Math.min(a.y, b.y) - 40 * S };
    const n = 22;
    for (let i = 1; i < n; i++) {
      const u = i / n;
      const x = (1 - u) * (1 - u) * a.x + 2 * u * (1 - u) * c.x + u * u * b.x;
      const y = (1 - u) * (1 - u) * a.y + 2 * u * (1 - u) * c.y + u * u * b.y;
      g.fillStyle(0x1b1326).fillRect(Math.round(x) - 2 * S, Math.round(y) - 2 * S, 4 * S, 4 * S);
      g.fillStyle(color).fillRect(Math.round(x) - S, Math.round(y) - S, 3 * S, 3 * S);
    }
    g.lineStyle(2, color).strokeEllipse(b.x, b.y, 18 * S, 8 * S);
    g.lineStyle(1, 0x1b1326).strokeEllipse(b.x, b.y, 22 * S, 11 * S);
  }

  clearAim() {
    this.aim.clear();
  }

  // Barra della potenza nel riquadro in basso: si ferma toccando lo schermo.
  powerMeter(title) {
    const L = this.L;
    this.prompt(title === 'BATTUTA' ? 'Potenza della battuta!' : 'Potenza!', 'Tocca per fermare la barra: punta al verde');
    const w = evenDown(Math.min(L.W - 48, 320));
    const x0 = Math.round((L.W - w) / 2);
    const y = L.panelTop + 62;
    const g = this.add.graphics().setDepth(5001);
    g.fillStyle(hex(COLORS.ink)).fillRoundedRect(x0 - 4, y - 4, w + 8, 30, 6);
    let from = 0;
    for (const z of ZONES) {
      g.fillStyle(hex(z.color)).fillRect(x0 + Math.round(from * w), y, Math.round((z.to - from) * w), 22);
      from = z.to;
    }
    const labels = [
      pixelText(this, x0, y + 30, 'RETE', { size: TEXT_SIZE.small, color: '#ff8fa3' }),
      pixelText(this, x0 + w * 0.6, y + 30, 'FORTE', { size: TEXT_SIZE.small, color: COLORS.grassLight }).setOrigin(0.5, 0),
      pixelText(this, x0 + w, y + 30, 'FUORI', { size: TEXT_SIZE.small, color: '#ff8fa3' }).setOrigin(1, 0),
    ];
    const cursor = this.add.rectangle(x0, y - 6, 4, 34, 0xffffff).setOrigin(0.5, 0).setStrokeStyle(1, hex(COLORS.ink));
    [g, ...labels, cursor].forEach((o) => this.addPanel(o.setDepth(5002)));
    this.meter = { t: 0, value: 0, cursor, x0, w, period: title === 'BATTUTA' ? 1.25 : 1.05 };
    return new Promise((resolve) => {
      this.tapWaiter = () => {
        const value = this.meter.value;
        this.meter = null;
        const zone = zoneOf(value);
        playSfx(zone.id === 'net' || zone.id === 'out' ? 'bump' : 'tick');
        cursor.setFillStyle(0xffd23f);
        this.time.delayedCall(350, () => {
          this.clearPanel();
          resolve(value);
        });
      };
    });
  }

  // Aspetta un tocco sullo schermo fino a `deadline` (tempo di gioco). Restituisce quando, o null.
  waitTap(deadline) {
    return new Promise((resolve) => {
      let done = false;
      const finish = (value) => {
        if (done) return;
        done = true;
        this.tapWaiter = null;
        resolve(value);
      };
      this.tapWaiter = () => finish(this.gameTime);
      this.waitFor(() => this.gameTime >= deadline).then(() => finish(null));
    });
  }

  // ------------------------------------------------------------------ interfaccia

  // In alto: stemmi delle squadre, punteggio e pausa.
  createHud() {
    const L = this.L;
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
    const L = this.L;
    this.scoreText.home.setText(String(this.score.home).padStart(2, '0'));
    this.scoreText.away.setText(String(this.score.away).padStart(2, '0'));
    this.serveDot.setX(this.serving === 'home' ? L.safe.left + 52 + this.scoreText.home.width + 14 : L.W - L.safe.right - 52 - this.scoreText.away.width - 14);
  }

  // In basso: scritta su cosa fare e i pulsanti (o la barra della potenza).
  createPanel() {
    const L = this.L;
    const g = this.add.graphics().setDepth(5000);
    g.fillStyle(hex('#0c0a1c')).fillRect(0, L.panelTop, L.W, L.H - L.panelTop);
    g.fillStyle(hex('#3a4a9a')).fillRect(0, L.panelTop, L.W, 2);
    this.promptTitle = pixelText(this, L.cx, L.panelTop + 14, '', { size: TEXT_SIZE.normal, color: COLORS.white })
      .setOrigin(0.5, 0).setDepth(5001);
    this.promptTitle.setShadow(2, 2, COLORS.ink, 0, false, true);
    this.promptText = pixelText(this, L.cx, L.panelTop + 36, '', {
      size: TEXT_SIZE.small, color: COLORS.mist, align: 'center', wrapWidth: L.W - 40,
    }).setOrigin(0.5, 0).setDepth(5001);
  }

  // Pulsanti scuri con il bordo chiaro, come nei giochi della DS.
  showButtons(list) {
    const L = this.L;
    const gap = 8;
    const n = list.length;
    const w = evenDown(Math.min(150, (L.W - 24 - gap * (n - 1)) / n));
    const y = L.panelTop + 82;
    // tutti con la stessa grandezza di testo: quella che fa stare anche la scritta più lunga
    const longest = Math.max(...list.map((o) => o.label.length));
    const fontSize = longest * TEXT_SIZE.normal + 20 <= w ? TEXT_SIZE.normal : TEXT_SIZE.small;
    list.forEach((o, i) => {
      const x = Math.round(L.cx + (i - (n - 1) / 2) * (w + gap));
      const button = new PixelButton(this, x, y, {
        width: w,
        height: 52,
        label: o.label,
        fontSize,
        face: '#24306a',
        faceLight: '#4a5ab0',
        onClick: o.onClick,
      }).setDepth(5002);
      button.setHighlighted(true);
      this.addPanel(button);
    });
  }

  prompt(title, text = '') {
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
      const arrow = this.add.image(p.x, p.y, 'volley:arrow').setScale(this.L.S).setDepth(2800);
      this.addPanel(arrow);
      this.markers.push({ arrow, p });
    }
  }

  popup(text, x, y, color = COLORS.white) {
    const L = this.L;
    const label = pixelText(this, Phaser.Math.Clamp(x, 60, L.W - 60), y, text, { size: TEXT_SIZE.small, color }).setOrigin(0.5).setDepth(3500);
    label.setShadow(1, 1, COLORS.ink, 0, false, true);
    this.tweens.add({ targets: label, y: y - 24, duration: 900, ease: 'Quad.easeOut' });
    this.tweens.add({ targets: label, alpha: 0, delay: 600, duration: 350, onComplete: () => label.destroy() });
  }

  banner(title, subtitle, color, stay = false) {
    const L = this.L;
    const y = Math.round(L.netY - NET_H * L.S - 40);
    const size = title.length * TEXT_SIZE.big <= L.W - 24 ? TEXT_SIZE.big : TEXT_SIZE.normal;
    const back = this.add.rectangle(0, y - 26, L.W, 74, hex(COLORS.ink), 0.7).setOrigin(0).setDepth(3600);
    const main = pixelText(this, L.cx, y, title, { size, color }).setOrigin(0.5).setDepth(3601);
    main.setShadow(2, 2, COLORS.ink, 0, false, true);
    const sub = pixelText(this, L.cx, y + 28, subtitle, { size: TEXT_SIZE.small, color: COLORS.white }).setOrigin(0.5).setDepth(3601);
    const objects = [back, main, sub];
    this.tweens.add({ targets: [main, sub], scale: { from: 1.6, to: 1 }, duration: 260, ease: 'Back.easeOut' });
    this.tweens.add({ targets: objects, alpha: { from: 0, to: 1 }, duration: 200 });
    if (!stay) {
      this.tweens.add({ targets: objects, alpha: 0, delay: 1300, duration: 250, onComplete: () => objects.forEach((o) => o.destroy()) });
    }
  }

  burst(x, y, count, tint = 0xffffff) {
    this.fx.setParticleTint(tint);
    this.fx.explode(count, x, y);
  }

  // ------------------------------------------------------------------ inizio, pausa, sistema

  showStart() {
    const L = this.L;
    const add = (o) => {
      this.overlay.push(o.setDepth(6000));
      return o;
    };
    add(this.add.rectangle(0, 0, L.W, L.H, hex(COLORS.ink), 0.78).setOrigin(0));
    let y = L.hudBottom + 40;
    add(pixelText(this, L.cx, y, 'AYO VOLLEY', { size: TEXT_SIZE.big, color: COLORS.gold }).setOrigin(0.5));
    y += 44;
    const tap = add(pixelText(this, L.cx, y, this.resume ? 'Tocca per continuare' : 'Tocca per iniziare').setOrigin(0.5));
    this.tweens.add({ targets: tap, alpha: 0.25, duration: 520, yoyo: true, repeat: -1 });
    y += 36;
    const hints = [
      'La tua squadra è in basso, gli avversari in alto.',
      'Ricezione: tocca lo schermo quando il cerchio a terra si chiude.',
      'Quando la palla arriva a un tuo giocatore scegli coi pulsanti: bagher, palleggio o schiaccia.',
      'Poi tocca il campo per direzionare: nella tua metà per passarla, in quella avversaria per attaccare.',
      'Ferma la barra nel verde: troppo piano va in rete, troppo forte va fuori!',
      `Vince chi arriva a ${WIN_POINTS} punti con 2 di vantaggio.`,
    ];
    for (const hint of hints) {
      const t = add(pixelText(this, L.cx, y, hint, { size: TEXT_SIZE.small, align: 'center', wrapWidth: L.W - 48 }).setOrigin(0.5, 0));
      y += Math.ceil(t.height) + 10;
    }
    const record = getRecord(this.minigameId);
    if (record > 0) add(pixelText(this, L.cx, y + 4, `Record: ${record}`, { size: TEXT_SIZE.small, color: COLORS.gold }).setOrigin(0.5, 0));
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
        this.clearOverlay();
        this.pauseButton.setVisible(true);
        this.playMatch();
        return;
      }
      if (over.length) return;
      if (this.tapWaiter) {
        const waiter = this.tapWaiter;
        this.tapWaiter = null;
        waiter();
        this.ringFlash = 0.15;
      }
    });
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

  pauseGame() {
    if (this.paused || this.state !== 'play') return;
    this.paused = true;
    this.tweens.pauseAll();
    this.time.paused = true;
    const L = this.L;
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
      width: w, height: 56, label: 'Termina partita', face: COLORS.red, faceLight: COLORS.orange,
      onClick: () => this.quitMatch(),
    }));
    y += 56;
    add(pixelText(this, L.cx, y, 'I punti fatti finora\nvengono salvati.', { size: TEXT_SIZE.small, color: COLORS.mist, align: 'center' }).setOrigin(0.5, 0));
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
    this.finish();
  }

  setupSystemEvents() {
    const onHidden = () => this.pauseGame();
    const onResize = () => {
      clearTimeout(this.resizeTimer);
      this.resizeTimer = setTimeout(() => this.handleResize(), 150);
    };
    this.game.events.on(Phaser.Core.Events.HIDDEN, onHidden);
    this.game.events.on(Phaser.Core.Events.BLUR, onHidden);
    this.scale.on('resize', onResize);
    this.events.once('shutdown', () => {
      this.game.events.off(Phaser.Core.Events.HIDDEN, onHidden);
      this.game.events.off(Phaser.Core.Events.BLUR, onHidden);
      this.scale.off('resize', onResize);
      clearTimeout(this.resizeTimer);
      this.state = 'over';
    });
  }

  // Cambiando dimensioni si ricomincia lo scambio, tenendo il punteggio.
  handleResize() {
    if (!this.sys.isActive() || this.finished) return;
    this.scene.restart({
      minigameId: this.minigameId,
      resume: this.state === 'ready' && !this.resume ? null : { home: this.score.home, away: this.score.away, serving: this.serving, stats: this.stats },
    });
  }

  // ------------------------------------------------------------------ ciclo principale

  update(time, deltaMs) {
    if (this.paused) return;
    const real = Math.min(deltaMs, 50) / 1000;
    const dt = real * this.speed;
    this.gameTime += dt;
    for (const p of this.players) {
      // chi non sta per colpire guarda la palla
      p.lookAt = p.locked ? null : this.ball.x;
      p.update(dt);
    }
    this.updateBall(dt);
    for (const w of [...this.waiters]) {
      if (w.cond()) {
        this.waiters.delete(w);
        w.resolve();
      }
    }
    this.drawRing(real);
    this.updateMeter(real);
    const S = this.L.S;
    const bob = Math.round(Math.sin(time / 140) * 2 * S);
    for (const m of this.markers) {
      const n = m.p.point('neck');
      m.arrow.setPosition(Math.round(m.p.x), Math.round(n.y - n.z - 34 * S + bob));
    }
    if (this.ballGlow) this.ballGlow.setPosition(this.ball.x, this.ball.y - this.ball.z);
  }

  // Cerchio della ricezione a terra: si chiude nel momento giusto.
  drawRing(real) {
    const g = this.ringGfx;
    g.clear();
    if (this.ringFlash > 0) this.ringFlash -= real;
    const r = this.ring;
    if (!r) return;
    const S = this.L.S;
    const left = r.t - this.gameTime;
    if (left > r.lead) return;
    const inner = 10 * S;
    const radius = inner + Math.max(0, left / r.lead) * 44 * S;
    g.lineStyle(2, 0xffffff, 0.6).strokeEllipse(r.x, r.y, inner * 2, inner);
    g.lineStyle(3, this.ringFlash > 0 ? 0xffd23f : 0xffffff, 1).strokeEllipse(r.x, r.y, radius * 2, radius);
  }

  updateMeter(real) {
    const m = this.meter;
    if (!m) return;
    m.t += real;
    const u = (m.t / m.period) % 2;
    m.value = u < 1 ? u : 2 - u;
    m.cursor.setX(Math.round(m.x0 + m.value * m.w));
  }
}
