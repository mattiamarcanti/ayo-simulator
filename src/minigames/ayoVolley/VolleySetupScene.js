// Schermata iniziale di Ayo Volley: si sceglie il campo (indoor o beach) e si formano le due squadre
// del 3 contro 3 tra i personaggi sbloccati, guardando le loro statistiche di pallavolo.
// Le squadre sono sempre complete (cleanVolley in save.js). Le scelte restano per la partita dopo.
import { COLORS, TEXT_SIZE } from '../../config.js';
import { playSfx } from '../../audio/sfx.js';
import { AYO_ID, STAT_GROUPS, characterName, faceTexture, getCharacters, modelPath, statValues } from '../../characters.js';
import { enterScene, goTo, restartOnResize } from '../../scenes/nav.js';
import { canPlayCharacter, equip, getAyoVersions, getEquipped, getVolleySetup, setVolleySetup } from '../../save.js';
import { PixelButton } from '../../ui/Button.js';
import { ScrollArea } from '../../ui/ScrollArea.js';
import { iconKey } from '../../ui/icons.js';
import { getSafeArea } from '../../ui/safeArea.js';
import { createProgressBar } from '../../ui/progressBar.js';
import { pixelText } from '../../ui/text.js';
import { showToast } from '../../ui/toast.js';
import { evenDown, hex } from '../../utils.js';
import { MINIGAME_ID, loadVolleyModels } from './AyoVolleyScene.js';
import { loadThree, preloadModel } from './three.js';
import { onlineAvailability } from './online.js';

const MARGIN = 16;
const HEADER_H = 56;
const CARD_H = 138;
const ROW_H = 72;
const GAP = 8;
const MODES = [
  { id: 'indoor', label: 'Indoor', color: '#2f6fd6', light: '#5a92ec' },
  { id: 'beach', label: 'Beach', color: '#d8a420', light: '#ffd23f' },
];
const TEAMS = [
  { id: 'home', label: 'LA TUA SQUADRA', color: '#2f5fae' },
  { id: 'away', label: 'AVVERSARI', color: '#b8392c' },
];
// sigle delle statistiche di pallavolo, nell'ordine di STAT_GROUPS.volley
const SHORT = { attack: 'SCH', set: 'PAL', receive: 'RIC', serve: 'BAT' };

export class VolleySetupScene extends Phaser.Scene {
  constructor() {
    super('VolleySetup');
  }

  init(data) {
    this.minigameId = data?.minigameId ?? MINIGAME_ID;
  }

  create() {
    // la partita è in 3D: intanto che si scelgono le squadre si caricano three.js e i personaggi in campo
    loadThree().catch(() => {});
    this.starting = false;
    this.setup = getVolleySetup();
    this.preloadTeams();
    this.equipped = getEquipped();
    this.cards = [];
    this.picker = null;
    const L = this.computeLayout();
    this.L = L;
    this.cameras.main.setBackgroundColor(COLORS.ink);
    this.createHeader();
    this.createModes();
    this.createTeams();
    this.playButton = new PixelButton(this, L.W / 2, L.playY, {
      width: evenDown(Math.min(300, L.right - L.left)),
      height: 56,
      label: 'Gioca!',
      fontSize: TEXT_SIZE.normal,
      face: COLORS.grass,
      faceLight: COLORS.grassLight,
      textColor: COLORS.ink,
      onClick: () => this.play(),
    });
    restartOnResize(this, () => ({ minigameId: this.minigameId }));
    enterScene(this);
  }

  computeLayout() {
    const W = this.scale.width;
    const H = this.scale.height;
    const safe = getSafeArea();
    const left = safe.left + MARGIN;
    const right = W - safe.right - MARGIN;
    const headerBottom = safe.top + HEADER_H;
    const modesY = headerBottom + 46;
    const teamTop = [modesY + 44, 0];
    teamTop[1] = teamTop[0] + 24 + CARD_H + 18;
    const playY = Math.min(H - safe.bottom - 40, teamTop[1] + 24 + CARD_H + 48);
    return { W, H, safe, left, right, headerBottom, modesY, teamTop, playY };
  }

  createHeader() {
    const { L } = this;
    const g = this.add.graphics();
    g.fillStyle(hex(COLORS.ink)).fillRect(0, 0, L.W, L.headerBottom);
    g.fillStyle(hex(COLORS.slate)).fillRect(0, L.headerBottom, L.W, 2);
    const midY = L.safe.top + HEADER_H / 2;
    new PixelButton(this, L.left + 22, midY, { width: 44, height: 44, icon: iconKey('back'), onClick: () => goTo(this, 'Minigames') });
    pixelText(this, L.left + 56, midY, 'Ayo Volley').setOrigin(0, 0.5);
    // sfide online con chi è nella sala d'attesa in quel momento (serve internet e il nome online)
    const online = onlineAvailability();
    // sugli schermi stretti, perché non tocchi il titolo, col font piccolo
    const roomy = L.right - 112 >= L.left + 56 + 'Ayo Volley'.length * TEXT_SIZE.normal + 8;
    const w = roomy ? 112 : 72;
    new PixelButton(this, L.right - w / 2, midY, {
      width: w,
      height: 44,
      label: 'Online',
      fontSize: roomy ? TEXT_SIZE.normal : TEXT_SIZE.small,
      face: COLORS.plum,
      faceLight: COLORS.purple,
      onClick: () => this.goOnline(),
      onDisabledClick: () => this.goOnline(), // spiega perché non si può
    }).setEnabled(online.ok);
  }

  goOnline() {
    const online = onlineAvailability();
    if (!online.ok) {
      playSfx('bump');
      showToast(this, online.reason, this.L.W / 2, this.L.headerBottom + 40, { maxWidth: this.L.right - this.L.left });
      return;
    }
    playSfx('tick');
    goTo(this, 'VolleyLobby', { minigameId: this.minigameId });
  }

  // Campo: indoor o beach.
  createModes() {
    const { L } = this;
    pixelText(this, L.left, L.modesY - 30, 'CAMPO', { size: TEXT_SIZE.small, color: COLORS.gold });
    const w = evenDown((L.right - L.left - GAP) / 2);
    this.modeButtons = MODES.map((m, i) => {
      const button = new PixelButton(this, L.left + w / 2 + i * (w + GAP), L.modesY, {
        width: w,
        height: 44,
        label: m.label,
        fontSize: TEXT_SIZE.normal,
        face: m.color,
        faceLight: m.light,
        onClick: () => {
          this.setup.mode = m.id;
          setVolleySetup(this.setup);
          playSfx('tick');
          this.refreshModes();
        },
      });
      button.mode = m.id;
      return button;
    });
    this.refreshModes();
  }

  refreshModes() {
    for (const b of this.modeButtons) {
      b.setHighlighted(b.mode === this.setup.mode);
      b.content.setAlpha(b.mode === this.setup.mode ? 1 : 0.55);
    }
  }

  // Le due squadre: tre card per ciascuna, con faccia, nome e statistiche.
  createTeams() {
    const { L } = this;
    TEAMS.forEach((team, t) => {
      const top = L.teamTop[t];
      const g = this.add.graphics();
      g.fillStyle(hex(team.color), 0.35).fillRoundedRect(L.left - 6, top - 4, L.right - L.left + 12, 24 + CARD_H + 10, 8);
      pixelText(this, L.left, top + 4, team.label, { size: TEXT_SIZE.small, color: COLORS.white });
      this.teamAverage ??= {};
      this.teamAverage[team.id] = pixelText(this, L.right, top + 4, '', { size: TEXT_SIZE.small, color: COLORS.gold }).setOrigin(1, 0);
    });
    this.refreshCards();
  }

  refreshCards() {
    const { L } = this;
    for (const c of this.cards) c.destroy();
    this.cards = [];
    const w = evenDown((L.right - L.left - GAP * 2) / 3);
    TEAMS.forEach((team, t) => {
      const y = L.teamTop[t] + 24 + CARD_H / 2;
      this.setup[team.id].forEach((id, i) => {
        const card = new PixelButton(this, Math.round(L.left + w / 2 + i * (w + GAP)), y, {
          width: w,
          height: CARD_H,
          // Ayo gioca sempre nella tua squadra: nel suo posto si sceglie solo quale Ayo, tra le varianti possedute (lo si sposta
          // scegliendolo in un altro posto)
          onClick: () => (id === AYO_ID ? this.pickAyo() : this.openPicker(team.id, i)),
        });
        this.fillCard(card, id, w);
        this.cards.push(card);
      });
      // media della squadra
      const stats = this.setup[team.id].map((id) => statValues(id, 'volley'));
      const avg = Math.round(stats.reduce((sum, s) => sum + Object.values(s).reduce((a, b) => a + b, 0) / 4, 0) / stats.length);
      this.teamAverage[team.id].setText(`MEDIA ${avg}`);
    });
  }

  // Faccia, nome e statistiche di pallavolo dentro una card (o una riga dell'elenco).
  fillCard(card, id, w) {
    const face = new Phaser.GameObjects.Image(this, 0, -CARD_H / 2 + 36, faceTexture(this, id, id === AYO_ID ? this.equipped : null)).setScale(2);
    const name = this.shortText(characterName(id), w - 8);
    const label = pixelText(this, 0, -CARD_H / 2 + 76, name, { size: TEXT_SIZE.small, add: false }).setOrigin(0.5, 0);
    const lines = this.statLines(id);
    const stats = lines.map((line, k) => pixelText(this, 0, -CARD_H / 2 + 94 + k * 14, line, { size: TEXT_SIZE.small, color: COLORS.mist, add: false }).setOrigin(0.5, 0));
    card.content.add([face, label, ...stats]);
  }

  // "BAT 81 RIC 75" e "PAL 76 SCH 82"
  statLines(id, special) {
    const v = statValues(id, 'volley', special);
    const parts = STAT_GROUPS.volley.stats.map(([key]) => `${SHORT[key]} ${v[key]}`);
    return [parts.slice(0, 2).join(' '), parts.slice(2).join(' ')];
  }

  shortText(text, maxW) {
    const chars = Math.max(3, Math.floor(maxW / TEXT_SIZE.small));
    return text.length > chars ? `${text.slice(0, chars - 1)}.` : text;
  }

  // ------------------------------------------------------------------ scelta del giocatore

  // Chi può giocare in un posto: Ayo e i personaggi sbloccati.
  openPicker(teamId, index) {
    // Ayo solo nella tua squadra (scegliendolo in un altro posto, si sposta lì)
    const ids = [...(teamId === 'home' ? [AYO_ID] : []), ...getCharacters().map((c) => c.id).filter((id) => canPlayCharacter(id))];
    const rows = ids.map((id) => {
      const used = this.whereUsed(id);
      return {
        face: faceTexture(this, id, id === AYO_ID ? this.equipped : null),
        name: characterName(id),
        stats: this.statLines(id),
        note: used && (used.teamId === 'home' ? 'Nella tua squadra' : 'Negli avversari'),
        current: this.setup[teamId][index] === id,
        choose: () => this.choose(teamId, index, id),
      };
    });
    this.openList(teamId === 'home' ? 'Chi gioca con te?' : 'Chi gioca contro?', rows);
  }

  // Nel posto di Ayo: quale Ayo gioca, tra Ayo normale e le varianti possedute. È come sceglierlo nella
  // scheda VARIANTI del guardaroba: da lì in poi c'è lui ovunque. Senza varianti, il posto non si cambia.
  pickAyo() {
    const versions = getAyoVersions();
    if (versions.length < 2) {
      this.ayoStays();
      return;
    }
    const rows = versions.map((item) => {
      const special = item?.id ?? null;
      return {
        face: faceTexture(this, AYO_ID, { ...this.equipped, special }),
        name: item?.name ?? 'Ayo',
        stats: this.statLines(AYO_ID, item),
        note: null,
        current: (this.equipped.special ?? null) === special,
        choose: () => this.chooseAyo(special),
      };
    });
    this.openList('Quale Ayo gioca?', rows, 'Ayo gioca sempre nella tua squadra');
  }

  // Elenco a tutto schermo: una riga con faccia, nome e statistiche per ogni scelta.
  openList(title, rows, subtitle = null) {
    const { L } = this;
    playSfx('tick');
    const layer = this.add.container(0, 0).setDepth(1000);
    this.picker = layer;
    layer.add(this.add.rectangle(0, 0, L.W, L.H, hex(COLORS.ink), 0.92).setOrigin(0).setInteractive());
    layer.add(pixelText(this, L.W / 2, L.safe.top + 24, title).setOrigin(0.5, 0));
    if (subtitle) layer.add(pixelText(this, L.W / 2, L.safe.top + 50, subtitle, { size: TEXT_SIZE.small, color: COLORS.mist }).setOrigin(0.5, 0));
    const top = L.safe.top + (subtitle ? 76 : 60);
    const bottom = L.H - L.safe.bottom - 80;
    const scroll = new ScrollArea(this, L.left, top, L.right - L.left, bottom - top);
    scroll.content.setDepth(1001);
    scroll.bar.setDepth(1001);
    const rowW = evenDown(L.right - L.left);
    rows.forEach((entry, i) => {
      const row = new PixelButton(this, rowW / 2, i * (ROW_H + GAP) + ROW_H / 2, {
        width: rowW,
        height: ROW_H,
        onClick: (pointer) => {
          if (scroll.contains(pointer)) entry.choose();
        },
      });
      const face = new Phaser.GameObjects.Image(this, -rowW / 2 + 36, -2, entry.face).setScale(2);
      const name = pixelText(this, -rowW / 2 + 72, -18, entry.name, { size: TEXT_SIZE.normal, add: false }).setOrigin(0, 0.5);
      const stats = pixelText(this, -rowW / 2 + 72, 4, entry.stats.join('  '), { size: TEXT_SIZE.small, color: COLORS.mist, add: false }).setOrigin(0, 0.5);
      const note = entry.note
        ? pixelText(this, -rowW / 2 + 72, 20, entry.note, { size: TEXT_SIZE.small, color: COLORS.gold, add: false }).setOrigin(0, 0.5)
        : null;
      row.content.add([face, name, stats, ...(note ? [note] : [])]);
      if (entry.current) row.setHighlighted(true);
      scroll.add(row);
    });
    scroll.setContentHeight(rows.length * (ROW_H + GAP) - GAP);
    const more = getCharacters().length === 0
      ? pixelText(this, L.W / 2, top + rows.length * (ROW_H + GAP) + 8, 'Sblocca altri personaggi\nnella sezione Personaggi!', { size: TEXT_SIZE.small, color: COLORS.mist, align: 'center' }).setOrigin(0.5, 0)
      : null;
    if (more) layer.add(more);
    const cancel = new PixelButton(this, L.W / 2, L.H - L.safe.bottom - 40, {
      width: evenDown(Math.min(240, L.right - L.left)),
      height: 48,
      label: 'Annulla',
      onClick: () => this.closePicker(),
    });
    // sopra le righe dell'elenco: quelle fuori dal riquadro non si vedono ma prenderebbero il tocco
    this.pickerCancel = cancel.setDepth(1002);
    this.pickerScroll = scroll;
  }

  ayoStays() {
    playSfx('bump');
    showToast(this, 'Ayo gioca sempre nella tua squadra!', this.L.W / 2, this.L.playY - 44);
  }

  // Dove è già in campo un personaggio (null se da nessuna parte).
  whereUsed(id) {
    for (const team of TEAMS) {
      const index = this.setup[team.id].indexOf(id);
      if (index >= 0) return { teamId: team.id, index };
    }
    return null;
  }

  // Mette `id` nel posto scelto; se era già in un altro posto, i due si scambiano.
  choose(teamId, index, id) {
    const current = this.setup[teamId][index];
    const used = this.whereUsed(id);
    if (used) this.setup[used.teamId][used.index] = current;
    this.setup[teamId][index] = id;
    setVolleySetup(this.setup);
    this.setup = getVolleySetup();
    this.preloadTeams();
    playSfx('coin');
    this.closePicker();
    this.refreshCards();
  }

  // Fa giocare un'altra versione di Ayo (id della variante, null = Ayo normale).
  chooseAyo(special) {
    equip('special', special);
    this.equipped = getEquipped();
    this.preloadTeams();
    playSfx('coin');
    this.closePicker();
    this.refreshCards();
  }

  // Comincia a scaricare i personaggi 3D delle squadre, così a "Gioca!" sono già pronti.
  preloadTeams() {
    for (const id of [...this.setup.home, ...this.setup.away]) preloadModel(modelPath(id));
  }

  closePicker() {
    this.pickerScroll?.destroy?.();
    this.pickerScroll?.content.destroy();
    this.pickerScroll?.bar?.destroy();
    this.pickerScroll = null;
    this.pickerCancel?.destroy();
    this.pickerCancel = null;
    this.picker?.destroy();
    this.picker = null;
  }

  play() {
    if (this.starting) return;
    this.starting = true;
    setVolleySetup(this.setup);
    const L = this.L;
    // al posto del pulsante, la barra di caricamento dei personaggi 3D
    this.playButton.setVisible(false);
    const bar = createProgressBar(this, L.W / 2, L.playY, Math.min(300, L.right - L.left));
    const setup = getVolleySetup();
    loadVolleyModels(setup, (v) => bar.set(v))
      .then((models) => {
        bar.set(1);
        // un attimo per vedere la barra piena
        this.time.delayedCall(180, () => goTo(this, 'AyoVolley', { minigameId: this.minigameId, setup, models }));
      })
      .catch(() => {
        bar.destroy();
        this.starting = false;
        this.playButton.setVisible(true);
        pixelText(this, L.W / 2, L.playY - 40, 'Errore nel caricamento, riprova', { size: TEXT_SIZE.small, color: COLORS.orange }).setOrigin(0.5);
      });
  }
}
