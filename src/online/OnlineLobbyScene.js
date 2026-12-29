// Gioco online: la sala d'attesa, uguale per tutti i giochi (Ayo Volley: VolleyLobbyScene, Ayodoku:
// AyodokuLobbyScene). Si vede chi è in sala in quel momento (nome, livello, faccia del suo Ayo) e lo si sfida; chi
// riceve la sfida accetta o rifiuta. La logica (Realtime, inviti, tempi) è in lobby.js: qui solo quello che si vede.
// Con la sfida accettata compare "PARTITA TROVATA!": i due telefoni si collegano (matchLink.js), preparano quello
// che serve per giocare e insieme vanno in partita.
//
// La scena di un gioco estende questa e dice:
// - constructor: super(chiave, { game, name, setupKey, prepareLabel, waitLabel })
// - playerLine(p, maxW): la riga sotto al livello di chi è in sala
// - challengeData() = come si gioca, mandato con la sfida; dataLabel(data) = come si legge
// - extraHeight() e createExtra(): qualcosa tra me e l'elenco (es. la scelta della modalità)
// - openLink(match): apre il collegamento; prepare(link, onProgress): promessa, prepara la partita
// - startGame(link): va in partita
import { COLORS, TEXT_SIZE } from '../config.js';
import { playSfx } from '../audio/sfx.js';
import { AYO_ID, faceTexture } from '../characters.js';
import { enterScene, goTo, restartOnResize } from '../scenes/nav.js';
import { getEquipped } from '../save.js';
import { PixelButton } from '../ui/Button.js';
import { ScrollArea } from '../ui/ScrollArea.js';
import { iconKey } from '../ui/icons.js';
import { createProgressBar } from '../ui/progressBar.js';
import { getSafeArea } from '../ui/safeArea.js';
import { pixelText, textWidth } from '../ui/text.js';
import { showToast } from '../ui/toast.js';
import { evenDown, hex } from '../utils.js';
import { enterLobby, leaveLobby, releaseLobby } from './lobby.js';
import { closeMatch, currentMatch } from './matchLink.js';

const MARGIN = 16;
const HEADER_H = 56;
const ROW_H = 76;
const GAP = 8;
const PANEL_DEPTH = 1000;

// Perché una sfida non è andata: testo per chi l'aveva fatta.
const ANSWERS = {
  declined: (n) => `${n} ha rifiutato la sfida`,
  busy: (n) => `${n} è occupato`,
  timeout: (n) => `${n} non ha risposto`,
  left: (n) => `${n} è uscito dalla sala`,
};
const CANCELS = {
  cancelled: 'La sfida è stata ritirata',
  left: "L'altro giocatore è uscito dalla sala",
  timeout: 'La sfida è scaduta',
  expired: 'Non hai risposto in tempo',
  mine: null,
};

export class OnlineLobbyScene extends Phaser.Scene {
  constructor(key, config) {
    super(key);
    this.config = config;
    this.isLobby = true; // non è ancora una partita (sceneOpened in cloud.js)
  }

  init(data) {
    this.minigameId = data?.minigameId ?? this.config.game.id;
  }

  // ------------------------------------------------------------------ quello che cambia da un gioco all'altro

  playerLine() {
    return '';
  }

  challengeData() {
    return null;
  }

  dataLabel() {
    return null;
  }

  extraHeight() {
    return 0;
  }

  createExtra() {}

  // ------------------------------------------------------------------

  create() {
    this.L = this.computeLayout();
    this.panel = null;
    this.countdown = null;
    this.preparing = null;
    this.cameras.main.setBackgroundColor(COLORS.ink);
    this.createHeader();
    this.lobby = enterLobby(this.config.game, (event, data) => this.onLobby(event, data));
    if (!this.lobby) {
      this.scene.start(this.config.setupKey, { minigameId: this.minigameId });
      return;
    }
    this.createMe();
    this.createExtra();
    this.statusText = pixelText(this, this.L.left, this.L.listTop - 20, '', { size: TEXT_SIZE.small, color: COLORS.mist });
    this.scroll = new ScrollArea(this, this.L.left, this.L.listTop, this.L.right - this.L.left, this.L.listBottom - this.L.listTop);
    this.emptyText = pixelText(this, this.L.W / 2, this.L.listTop + 40, '', { size: TEXT_SIZE.small, color: COLORS.mist, align: 'center', wrapWidth: this.L.right - this.L.left }).setOrigin(0.5, 0);
    this.refreshStatus();
    this.refreshList();
    // dopo una rotazione del telefono: si riprende la sfida a metà
    if (this.lobby.match) this.showMatch(this.lobby.match);
    else if (this.lobby.incoming) this.showIncoming(this.lobby.incoming);
    else if (this.lobby.outgoing) this.showOutgoing(this.lobby.outgoing);
    // i secondi delle sfide che scorrono
    this.time.addEvent({ delay: 250, loop: true, callback: () => this.tick() });
    restartOnResize(this, () => ({ minigameId: this.minigameId }));
    this.events.once('shutdown', () => {
      this.offLink?.();
      this.offLink = null;
      releaseLobby();
    });
    enterScene(this);
  }

  computeLayout() {
    const W = this.scale.width;
    const H = this.scale.height;
    const safe = getSafeArea();
    const left = safe.left + MARGIN;
    const right = W - safe.right - MARGIN;
    const headerBottom = safe.top + HEADER_H;
    const meY = headerBottom + 44;
    const extraTop = meY + 42;
    const listTop = meY + 64 + this.extraHeight();
    const listBottom = H - safe.bottom - 16;
    return { W, H, safe, left, right, headerBottom, meY, extraTop, listTop, listBottom };
  }

  createHeader() {
    const { L } = this;
    const g = this.add.graphics();
    g.fillStyle(hex(COLORS.ink)).fillRect(0, 0, L.W, L.headerBottom);
    g.fillStyle(hex(COLORS.slate)).fillRect(0, L.headerBottom, L.W, 2);
    const midY = L.safe.top + HEADER_H / 2;
    new PixelButton(this, L.left + 22, midY, { width: 44, height: 44, icon: iconKey('back'), onClick: () => this.back() });
    // "Online" viola come il pulsante che apre la sala nella schermata iniziale del gioco
    const texts = (size) => {
      const title = pixelText(this, L.left + 56, midY, `${this.config.name} `, { size }).setOrigin(0, 0.5);
      return [title, pixelText(this, title.x + title.width, midY, 'Online', { size, color: COLORS.purple }).setOrigin(0, 0.5)];
    };
    const big = texts();
    // sugli schermi stretti non ci sta: font più piccolo
    if (big[1].x + big[1].width > L.right) {
      for (const t of big) t.destroy();
      texts(TEXT_SIZE.small);
    }
  }

  // Io: la mia faccia e il mio nome.
  createMe() {
    const { L } = this;
    const g = this.add.graphics();
    g.fillStyle(hex('#2f5fae'), 0.35).fillRoundedRect(L.left - 6, L.meY - 30, L.right - L.left + 12, 60, 8);
    this.add.image(L.left + 22, L.meY, faceTexture(this, AYO_ID, getEquipped())).setScale(2);
    const label = `Tu: ${this.lobby.me.name}`;
    const fits = L.left + 50 + textWidth(label, TEXT_SIZE.normal) <= L.right;
    pixelText(this, L.left + 50, L.meY - 12, label, { size: fits ? TEXT_SIZE.normal : TEXT_SIZE.small }).setOrigin(0, 0.5);
    pixelText(this, L.left + 50, L.meY + 10, 'Sfida chi è in sala!', { size: TEXT_SIZE.small, color: COLORS.mist }).setOrigin(0, 0.5);
  }

  back() {
    if (this.preparing) this.stopPreparing('quit');
    leaveLobby();
    goTo(this, this.config.setupKey, { minigameId: this.minigameId });
  }

  // ------------------------------------------------------------------ eventi della sala

  onLobby(event, data) {
    if (!this.sys.isActive()) return;
    switch (event) {
      case 'players':
        this.refreshList();
        this.refreshStatus();
        break;
      case 'status':
        this.refreshStatus();
        break;
      case 'incoming':
        playSfx('whistle');
        this.showIncoming(data);
        break;
      case 'outgoing':
        this.showOutgoing(data);
        break;
      case 'answer':
        if (!data.accepted) {
          const name = this.panel?.who ?? 'Il giocatore';
          this.closePanel();
          playSfx('bump');
          this.toast((ANSWERS[data.reason] ?? ANSWERS.declined)(name));
        }
        break;
      case 'cancelled': {
        // la partita trovata non si gioca più (l'altro è uscito dalla sala prima di partire)
        if (this.preparing) this.stopPreparing();
        this.closePanel();
        const text = CANCELS[data.reason] ?? CANCELS.cancelled;
        if (text) {
          playSfx('bump');
          this.toast(text);
        }
        break;
      }
      case 'match':
        playSfx('coin');
        this.showMatch(data);
        break;
      default:
        break;
    }
  }

  refreshStatus() {
    const n = Object.keys(this.lobby.players).length;
    const s = this.lobby.status;
    let text = 'Mi collego...';
    let color = COLORS.mist;
    if (s === 'joined') {
      text = n === 1 ? '1 GIOCATORE IN SALA' : `${n} GIOCATORI IN SALA`;
      color = COLORS.gold;
    } else if (s === 'offline') {
      text = 'Connessione persa, riprovo...';
      color = COLORS.orange;
    }
    this.statusText.setText(text).setColor(color);
  }

  // L'elenco di chi è in sala: i liberi prima, poi in ordine di nome.
  refreshList() {
    const { L } = this;
    this.scroll.clear();
    const entries = Object.entries(this.lobby.players)
      .sort(([, a], [, b]) => (b.status === 'free') - (a.status === 'free') || String(a.name).localeCompare(String(b.name)));
    const rowW = evenDown(L.right - L.left);
    entries.forEach(([key, p], i) => this.scroll.add(this.playerRow(key, p, rowW, i * (ROW_H + GAP) + ROW_H / 2)));
    this.scroll.setContentHeight(Math.max(0, entries.length * (ROW_H + GAP) - GAP));
    const joined = this.lobby.status === 'joined';
    this.emptyText.setText(joined && !entries.length ? `Nessuno in sala in questo momento.\n\nChiedi a un amico di aprire\n${this.config.name} e toccare "Online"!` : '');
  }

  playerRow(key, p, rowW, y) {
    const free = p.status === 'free';
    const row = this.add.container(rowW / 2, y);
    const g = this.add.graphics();
    g.fillStyle(hex(COLORS.slate)).fillRoundedRect(-rowW / 2, -ROW_H / 2, rowW, ROW_H, 6);
    row.add(g);
    row.add(this.add.image(-rowW / 2 + 32, 0, this.remoteFace(p)).setScale(2));
    const nameX = -rowW / 2 + 64;
    const btnW = 92;
    const maxChars = Math.max(4, Math.floor((rowW - 64 - btnW - 16) / TEXT_SIZE.normal));
    const name = String(p.name ?? '?');
    row.add(pixelText(this, nameX, -18, name.length > maxChars ? `${name.slice(0, maxChars - 1)}.` : name, { size: TEXT_SIZE.normal }).setOrigin(0, 0.5));
    row.add(pixelText(this, nameX, 2, `LV ${p.level ?? 1}`, { size: TEXT_SIZE.small, color: COLORS.gold }).setOrigin(0, 0.5));
    row.add(pixelText(this, nameX, 18, this.playerLine(p, rowW - 64 - btnW - 16), { size: TEXT_SIZE.small, color: COLORS.mist }).setOrigin(0, 0.5));
    if (free) {
      const button = new PixelButton(this, rowW / 2 - btnW / 2 - 8, 0, {
        width: btnW,
        height: 44,
        label: 'Sfida',
        fontSize: TEXT_SIZE.normal,
        face: COLORS.grass,
        faceLight: COLORS.grassLight,
        textColor: COLORS.ink,
        onClick: (pointer) => {
          if (this.scroll.contains(pointer)) this.challenge(key);
        },
      });
      row.add(button);
    } else {
      const label = p.status === 'playing' ? 'In partita' : 'Occupato';
      row.add(pixelText(this, rowW / 2 - 12, 0, label, { size: TEXT_SIZE.small, color: COLORS.orange }).setOrigin(1, 0.5));
    }
    return row;
  }

  // La faccia del suo Ayo, vestito come nel suo guardaroba.
  remoteFace(p) {
    try {
      return faceTexture(this, AYO_ID, p.equipped && typeof p.equipped === 'object' ? p.equipped : null);
    } catch {
      return faceTexture(this, null);
    }
  }

  challenge(key) {
    if (this.panel) return;
    playSfx('tick');
    if (!this.lobby.invite(key, this.challengeData())) this.toast('Ora non si può sfidare');
  }

  toast(text) {
    showToast(this, text, this.L.W / 2, this.L.H - this.L.safe.bottom - 60, { maxWidth: this.L.right - this.L.left });
  }

  // ------------------------------------------------------------------ riquadri sopra la sala

  // Riquadro al centro con lo sfondo scuro: restituisce { layer, x, top, w } per riempirlo.
  openPanel(height, who) {
    this.closePanel();
    const { L } = this;
    const layer = this.add.container(0, 0).setDepth(PANEL_DEPTH);
    layer.add(this.add.rectangle(0, 0, L.W, L.H, hex(COLORS.ink), 0.85).setOrigin(0).setInteractive());
    const w = evenDown(Math.min(340, L.right - L.left));
    const top = Math.round(L.H / 2 - height / 2);
    const g = this.add.graphics();
    g.fillStyle(hex(COLORS.slate)).fillRoundedRect(L.W / 2 - w / 2, top, w, height, 10);
    g.lineStyle(2, hex(COLORS.gold)).strokeRoundedRect(L.W / 2 - w / 2, top, w, height, 10);
    layer.add(g);
    this.panel = { layer, who };
    return { layer, x: L.W / 2, top, w };
  }

  // Ho sfidato qualcuno: aspetto la risposta, posso ritirare la sfida.
  showOutgoing(out) {
    const name = String(out.player?.name ?? '?');
    const { layer, x, top, w } = this.openPanel(220, name);
    layer.add(this.add.image(x, top + 46, this.remoteFace(out.player ?? {})).setScale(2));
    layer.add(pixelText(this, x, top + 88, `Hai sfidato ${name}`, { size: TEXT_SIZE.small, align: 'center', wrapWidth: w - 24 }).setOrigin(0.5, 0));
    const how = this.dataLabel(out.data);
    if (how) layer.add(pixelText(this, x, top + 106, how, { size: TEXT_SIZE.small, color: COLORS.gold }).setOrigin(0.5, 0));
    const wait = pixelText(this, x, top + (how ? 124 : 112), '', { size: TEXT_SIZE.small, color: COLORS.mist }).setOrigin(0.5, 0);
    layer.add(wait);
    this.countdown = { text: wait, until: out.until, label: (s) => `Aspetto la risposta... ${s}` };
    layer.add(new PixelButton(this, x, top + 172, {
      width: evenDown(Math.min(200, w - 32)),
      height: 48,
      label: 'Annulla',
      onClick: () => this.lobby.cancelInvite(),
    }));
    this.tick();
  }

  // Qualcuno mi sfida: accetto o rifiuto.
  showIncoming(inc) {
    const name = String(inc.player?.name ?? '?');
    const { layer, x, top, w } = this.openPanel(250, name);
    const face = this.add.image(x, top + 46, this.remoteFace(inc.player ?? {})).setScale(2);
    layer.add(face);
    this.tweens.add({ targets: face, scale: 2.4, duration: 300, yoyo: true, repeat: 2 });
    layer.add(pixelText(this, x, top + 86, `${name} ti sfida!`, { size: TEXT_SIZE.normal, color: COLORS.gold, align: 'center', wrapWidth: w - 24 }).setOrigin(0.5, 0));
    const how = this.dataLabel(inc.data);
    layer.add(pixelText(this, x, top + 112, `LV ${inc.player?.level ?? 1}${how ? ` · ${how}` : ''}`, { size: TEXT_SIZE.small, color: COLORS.mist }).setOrigin(0.5, 0));
    const wait = pixelText(this, x, top + 130, '', { size: TEXT_SIZE.small, color: COLORS.mist }).setOrigin(0.5, 0);
    layer.add(wait);
    this.countdown = { text: wait, until: inc.until, label: (s) => `Rispondi entro ${s} secondi` };
    const bw = evenDown((w - 48) / 2);
    layer.add(new PixelButton(this, x - bw / 2 - 8, top + 196, {
      width: bw,
      height: 52,
      label: 'Rifiuta',
      fontSize: TEXT_SIZE.normal,
      onClick: () => this.lobby.decline(),
    }));
    layer.add(new PixelButton(this, x + bw / 2 + 8, top + 196, {
      width: bw,
      height: 52,
      label: 'Accetta',
      fontSize: TEXT_SIZE.normal,
      face: COLORS.grass,
      faceLight: COLORS.grassLight,
      textColor: COLORS.ink,
      onClick: () => this.lobby.accept(),
    }));
    this.tick();
  }

  // Sfida accettata: le due facce una contro l'altra, poi ci si collega e si prepara la partita.
  showMatch(match) {
    const { layer, x, top, w } = this.openPanel(280, null);
    layer.add(pixelText(this, x, top + 20, 'PARTITA TROVATA!', { size: TEXT_SIZE.normal, color: COLORS.gold }).setOrigin(0.5, 0));
    const how = this.dataLabel(match.data);
    if (how) layer.add(pixelText(this, x, top + 42, how, { size: TEXT_SIZE.small, color: COLORS.mist }).setOrigin(0.5, 0));
    const dx = Math.round(w / 4);
    const sides = [
      { face: faceTexture(this, AYO_ID, getEquipped()), name: this.lobby.me.name, color: '#4ec8ff', at: x - dx },
      { face: this.remoteFace(match.opponent ?? {}), name: String(match.opponent?.name ?? '?'), color: '#ff5a4a', at: x + dx },
    ];
    for (const s of sides) {
      layer.add(this.add.image(s.at, top + 88, s.face).setScale(2));
      const chars = Math.floor((w / 2 - 12) / TEXT_SIZE.small);
      const name = s.name.length > chars ? `${s.name.slice(0, chars - 1)}.` : s.name;
      layer.add(pixelText(this, s.at, top + 126, name, { size: TEXT_SIZE.small, color: s.color }).setOrigin(0.5, 0));
    }
    layer.add(pixelText(this, x, top + 80, 'VS', { size: TEXT_SIZE.big, color: COLORS.white }).setOrigin(0.5));
    this.matchStatus = pixelText(this, x, top + 152, '', { size: TEXT_SIZE.small, color: COLORS.mist, align: 'center' }).setOrigin(0.5, 0);
    layer.add(this.matchStatus);
    // la barra è fuori dal riquadro (contenitore): sopra di lui
    this.matchBar = createProgressBar(this, x, top + 196, Math.min(220, w - 48), this.config.prepareLabel, PANEL_DEPTH + 1);
    this.matchBar.set(0);
    layer.add(new PixelButton(this, x, top + 244, {
      width: evenDown(Math.min(200, w - 32)),
      height: 44,
      label: 'Annulla',
      onClick: () => {
        this.stopPreparing('quit');
        this.lobby.endMatch();
        this.closePanel();
      },
    }));
    this.startOnline(match);
  }

  closePanel() {
    this.matchBar?.destroy();
    this.matchBar = null;
    this.matchStatus = null;
    this.panel?.layer.destroy();
    this.panel = null;
    this.countdown = null;
  }

  // Si collega all'avversario per la partita (matchLink.js). Il collegamento e la preparazione
  // vivono fuori dalla scena: girando il telefono si riprende da dove si era.
  startOnline(match) {
    let link = currentMatch();
    if (!link || link.id !== match.id) link = this.openLink(match, this.lobby.me.name);
    this.preparing = link;
    this.offLink?.();
    this.offLink = link.on((event) => this.onLink(event));
    this.matchStatus?.setText(link.theirs ? this.config.waitLabel : `Mi collego con ${link.opponentName}...`);
    if (link.gone) this.onLink('gone');
    else if (link.theirs) this.onLink('hello');
    if (link.prepared) this.go(link);
  }

  onLink(event) {
    const link = this.preparing;
    if (!link || !this.sys.isActive()) return;
    if (event === 'gone' || event === 'dropped') {
      const name = link.opponentName;
      this.stopPreparing();
      this.lobby.endMatch();
      this.closePanel();
      playSfx('bump');
      this.toast(event === 'gone' ? `${name} è uscito dalla partita` : 'Hai perso la connessione');
      return;
    }
    if (event === 'hello' && !link.loading) {
      this.matchStatus?.setText(this.config.waitLabel);
      link.progress = 0;
      link.loading = this.prepare(link, (v) => {
        link.progress = v;
      }).then(() => {
        link.prepared = true;
        link.setReady();
        this.go(link);
      }).catch((error) => {
        console.error(error);
        link.failed = true;
        this.matchBar?.fail('Errore nel caricamento');
      });
    }
    if (event === 'ready') this.go(link);
  }

  // Tutti e due pronti: si gioca.
  go(link) {
    if (link !== this.preparing || !link.prepared || !link.readyThem || !this.sys.isActive()) {
      if (link.prepared && !link.readyThem) this.matchStatus?.setText(`Aspetto ${link.opponentName}...`);
      return;
    }
    this.preparing = null;
    this.offLink?.();
    this.offLink = null;
    this.lobby.handOff();
    this.startGame(link);
  }

  stopPreparing(reason = null) {
    this.offLink?.();
    this.offLink = null;
    this.preparing = null;
    closeMatch(reason);
  }

  tick() {
    const link = this.preparing;
    if (link && this.matchBar && !link.failed) this.matchBar.set(link.progress ?? 0);
    const c = this.countdown;
    if (!c || !c.text.active) return;
    const s = Math.max(0, Math.ceil((c.until - Date.now()) / 1000));
    c.text.setText(c.label(s));
  }
}
