// Ayo Volley online: la squadra di là dalla rete la gioca l'altro telefono (vedi onlineMatch.js e src/online/).
// Questi metodi si aggiungono ad AyoVolleyScene (in fondo al file) e prendono il posto di quelli del
// computer (cpuServe, cpuReceive, cpuBuild) quando la partita è online.
//
// Ogni telefono vede la sua squadra vicina alla telecamera: i punti del campo dell'altro telefono vanno
// specchiati (mirror) rispetto al centro del campo. Le mosse arrivano in ordine; quando la propria
// partita arriva a un punto in cui serve la mossa dell'altro e non è ancora arrivata, il gioco si ferma
// un attimo (holdFor) finché arriva. Chi non risponde per AFK_MS minuti, o esce, perde a tavolino.
import { playSfx } from '../../audio/sfx.js';
import { COLORS, TEXT_SIZE } from '../../config.js';
import { pixelText } from '../../ui/text.js';
import { PREP_LEAD } from './AyoVolleyScene.js';
import { closeMatch } from '../../online/matchLink.js';

const AFK_MS = 90000; // senza mosse per tanto tempo, l'avversario ha abbandonato
const SLOW_MS = 20000; // da qui si dice che l'avversario non risponde
const HOLD_TEXT_MS = 400; // la scritta "aspetto" solo se l'attesa non è brevissima
const SPOT_MS = 150; // ogni quanto si manda la posizione del giocatore trascinato

export const ONLINE_METHODS = {
  setupOnline() {
    const U = this.U;
    // avvisi sulla connessione, sotto il punteggio
    this.netNotice = pixelText(this, U.cx, U.hudBottom + 8, '', { size: TEXT_SIZE.small, color: COLORS.orange, align: 'center' })
      .setOrigin(0.5, 0)
      .setDepth(5001)
      .setVisible(false);
    this.netNotice.setShadow(1, 1, COLORS.ink, 0, false, true);
    const off = this.online.on((event, data) => this.onOnline(event, data));
    this.events.once('shutdown', () => {
      off();
      clearTimeout(this.slowTimer);
      clearTimeout(this.afkTimer);
      // uscita senza finire la partita (non dovrebbe succedere): per l'altro è un abbandono
      if (!this.finished) closeMatch('quit');
    });
    if (this.online.gone) this.time.delayedCall(0, () => this.opponentLeft());
  },

  onOnline(event, data) {
    if (!this.sys.isActive() || this.finished) return;
    switch (event) {
      case 'gone':
        this.opponentLeft();
        break;
      case 'away':
        this.showNotice("L'avversario ha perso la connessione...");
        break;
      case 'back':
        this.showNotice(null);
        break;
      case 'status':
        if (data === 'offline') this.showNotice('Connessione persa, riprovo...');
        else if (data === 'joined') this.showNotice(this.online.left ? "L'avversario ha perso la connessione..." : null);
        break;
      case 'spot':
        this.applySpot(data);
        break;
      default:
        break;
    }
  },

  showNotice(text) {
    this.netNotice?.setText(text ?? '').setVisible(Boolean(text));
  },

  closeOnline(reason = null) {
    clearTimeout(this.slowTimer);
    clearTimeout(this.afkTimer);
    closeMatch(reason);
  },

  // L'avversario è uscito (o sparito, o non risponde più): vinci a tavolino.
  opponentLeft() {
    if (this.state === 'over' || this.finished) return;
    this.forfeit = 'home';
    this.showNotice(null);
    this.unfreeze();
    this.clearPanel();
    this.clearAim();
    this.ring = null;
    this.endMatch();
  },

  // Punto dell'altro telefono → punto di questo (specchiato rispetto al centro del campo).
  mirror(q) {
    if (!q) return q;
    return { ...q, x: 2 * this.L.cx - q.x, y: 2 * this.L.netY - q.y };
  },

  mirrorPlan(plan) {
    if (!plan) return plan;
    const out = { ...plan };
    if (plan.land) out.land = this.mirror(plan.land);
    if (plan.to) out.to = this.mirror(plan.to);
    if (typeof plan.backDx === 'number') out.backDx = -plan.backDx;
    return out;
  },

  // Una mossa dell'altro telefono, con i punti girati dalla parte di questo.
  mirrorMove(m) {
    const out = { ...m };
    if (m.target) out.target = this.mirror(m.target);
    if (m.to) out.to = this.mirror(m.to);
    if (m.plan) out.plan = this.mirrorPlan(m.plan);
    if (m.pre) out.pre = { ...m.pre, plan: this.mirrorPlan(m.pre.plan) };
    return out;
  },

  // Manda una mossa della mia squadra (fuori dalla partita online non fa niente).
  sendMove(move) {
    if (this.online && !this.online.closed && this.state === 'play') this.online.sendMove(move);
  },

  sendSpot(p, q) {
    if (!this.online || this.online.closed) return;
    if (this.realTime - (p.spotSentAt ?? -1) < SPOT_MS / 1000) return;
    p.spotSentAt = this.realTime;
    this.online.sendSpot(this.teams.home.indexOf(p), q.x, q.y);
  },

  // L'avversario ha spostato un suo giocatore col dito: lo si vede andare lì anche qui.
  applySpot(msg) {
    const p = this.teams.away[msg.i];
    if (!p || this.state !== 'play' || p.locked || p.airborne) return;
    const q = this.clampSide('away', this.mirror({ x: msg.x, y: msg.y }), 8);
    p.manualSpot = q;
    const rest = ['ready', 'defense'].includes(p.anim?.name) ? p.anim.name : this.calm ? 'idle' : 'ready';
    p.runTo(q.x, q.y, { rest });
  },

  // La prossima mossa dell'avversario, che deve essere di tipo `type`: { done, value, promise }.
  takeMove(type) {
    const box = { done: false, value: null };
    box.promise = this.online.nextMove().then((move) => {
      if (move?.t !== type) {
        // non dovrebbe mai succedere: i due telefoni non sono più d'accordo
        console.warn('Ayo Volley online: mossa inattesa', type, move);
        this.abortOnline();
        return new Promise(() => {});
      }
      box.done = true;
      box.value = this.mirrorMove(move);
      return box.value;
    });
    return box;
  },

  // Aspetta la mossa: freeze = intanto il gioco si ferma (pallone e giocatori), come quando scegli tu.
  async holdFor(box, { text = "Aspetto l'avversario...", freeze = true } = {}) {
    if (box.done) return box.value;
    if (freeze) this.speed = 0;
    const shown = this.time.delayedCall(HOLD_TEXT_MS, () => this.prompt(text, ''));
    clearTimeout(this.slowTimer);
    clearTimeout(this.afkTimer);
    this.slowTimer = setTimeout(() => this.prompt("L'avversario non risponde...", 'Se non torna, vinci a tavolino'), SLOW_MS);
    this.afkTimer = setTimeout(() => this.opponentLeft(), AFK_MS);
    const move = await box.promise;
    clearTimeout(this.slowTimer);
    clearTimeout(this.afkTimer);
    shown.remove();
    this.prompt('', '');
    if (freeze && this.state === 'play') this.speed = 1;
    return move;
  },

  // I due telefoni non sono più d'accordo: la partita finisce lì, senza vincitori a tavolino.
  abortOnline() {
    if (this.state === 'over' || this.finished) return;
    this.state = 'over';
    this.unfreeze();
    this.clearPanel();
    this.banner('PARTITA INTERROTTA', 'Problema di collegamento', '#ff8fa3', true);
    playSfx('gameover');
    this.time.delayedCall(2800, () => this.finish());
  },

  // ------------------------------------------------------------------ le mosse dell'avversario

  async remoteServe() {
    const p = this.server('away');
    const box = this.takeMove('serve');
    const m = await this.holdFor(box, { text: `Batte ${this.online.opponentName}`, freeze: false });
    // il punteggio di chi batte (nel caso i due telefoni non fossero d'accordo)
    if (m.score && (m.score.home !== this.score.away || m.score.away !== this.score.home)) {
      console.warn('Ayo Volley online: punteggio corretto', m.score);
      this.score = { home: m.score.away, away: m.score.home };
      this.updateHud();
    }
    return this.serveSequence(p, m.target, m.res, m.pre);
  },

  // Ricezione dell'avversario: si comincia a muovere chi è più vicino, poi si fa quello che ha fatto
  // davvero sull'altro telefono (chi, bagher o affondo, presa o persa, dove va la palla).
  async remoteReceive(attack) {
    const f = this.ball.flight;
    if (!f) return null;
    let { p, cross, dig } = this.chooseReceiver('away', f);
    const pose = () => (dig ? 'DIG_HIT' : 'BUMP_HIT');
    this.goTo(p, this.standFor(p, cross, pose()), null, 'ready');
    let tContact = this.gameTime + cross.t - f.t;
    const box = this.takeMove('receive');
    await Promise.race([box.promise, this.waitFor(() => this.gameTime >= tContact - 0.07)]);
    const m = await this.holdFor(box);
    const who = this.teams.away[m.i] ?? p;
    if (who !== p || Boolean(m.dig) !== dig) {
      if (who !== p) {
        p.locked = false;
        const home = this.homeSpot(p);
        p.runTo(home.x, home.y, { rest: 'defense' });
      }
      p = who;
      dig = Boolean(m.dig);
      cross = this.crossing(f, this.contactZ(pose()));
      tContact = this.gameTime + Math.max(0, cross.t - f.t);
      this.goTo(p, this.standFor(p, cross, pose()), null, 'ready');
      this.defend('away', [p]);
    }
    this.prepAt(p, tContact - PREP_LEAD, dig ? 'digPrep' : 'bumpPrep');
    await this.waitFor(() => this.gameTime >= tContact - 0.07);
    if (m.miss) {
      p.play('dive');
      await f.promise;
      p.locked = false;
      await this.bounce();
      return null;
    }
    p.play(dig ? 'dig' : 'bump');
    await this.waitFor(() => this.gameTime >= tContact || this.ball.flight !== f);
    this.ball.flight = null;
    playSfx('ball');
    this.release(p);
    return this.passToSetter(p, m.grade, m.to);
  },

  // Palleggio e schiacciata dell'avversario: a metà del volo della palla si aspetta la sua scelta
  // (come quando scegli tu, il gioco si ferma), poi si gioca con l'esito deciso sull'altro telefono.
  async remoteBuild(got) {
    const f = this.ball.flight;
    let setter = this.nearest('away', f.to, got.last);
    this.goTo(setter, this.standFor(setter, f.to, 'SET_HIT'), null, 'ready');
    const setBox = this.takeMove('set');
    await this.waitFor(() => this.ball.flight !== f || f.t >= f.T * 0.5);
    const m = await this.holdFor(setBox);
    const chosen = this.teams.away[m.s] ?? setter;
    if (chosen !== setter) {
      setter.locked = false;
      setter = chosen;
      this.goTo(setter, this.standFor(setter, f.to, 'SET_HIT'), null, 'ready');
    }
    const mate = this.teams.away[m.m] ?? this.teams.away.find((x) => x !== setter);
    const set = await this.setTo(setter, mate, null, { jump: m.jump, plan: m.plan });
    if (set.fault) return set.fault;
    this.prepareBlock('home', mate, set.to);

    const f2 = this.ball.flight;
    const spikeBox = this.takeMove('spike');
    await this.waitFor(() => this.ball.flight !== f2 || f2.t >= f2.T * 0.5);
    const k = await this.holdFor(spikeBox);
    const attacker = this.teams.away[k.i] ?? mate;
    return this.attack(attacker, k.target, k.kind, k.res, set.quality, 0.6, { perfect: k.perfect, pre: k.pre });
  },
};
