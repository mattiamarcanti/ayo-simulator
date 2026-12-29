// Schermata iniziale di Ayo Volley: si sceglie il campo (indoor o beach) e si formano le due squadre
// del 3 contro 3 tra i personaggi sbloccati, guardando le loro statistiche di pallavolo.
// Campo, card e scelta dei giocatori sono in teamPicker.js, in comune con la sala online.
// Le squadre sono sempre complete (cleanVolley in save.js). Le scelte restano per la partita dopo.
import { COLORS, TEXT_SIZE } from '../../config.js';
import { playSfx } from '../../audio/sfx.js';
import { enterScene, goTo, restartOnResize } from '../../scenes/nav.js';
import { getEquipped, getVolleySetup, setVolleySetup } from '../../save.js';
import { PixelButton } from '../../ui/Button.js';
import { iconKey } from '../../ui/icons.js';
import { getSafeArea } from '../../ui/safeArea.js';
import { createProgressBar } from '../../ui/progressBar.js';
import { pixelText, textWidth } from '../../ui/text.js';
import { showToast } from '../../ui/toast.js';
import { evenDown, hex } from '../../utils.js';
import { MINIGAME_ID, loadVolleyModels } from './AyoVolleyScene.js';
import { CARD_H, TEAMS, TEAM_METHODS } from './teamPicker.js';
import { loadThree } from './three.js';
import { onlineAvailability } from '../../online/lobby.js';

const MARGIN = 16;
const HEADER_H = 56;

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
    const roomy = L.right - 112 >= L.left + 56 + textWidth('Ayo Volley', TEXT_SIZE.normal) + 8;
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

  // Le due squadre: tre card per ciascuna, con faccia, nome e statistiche.
  createTeams() {
    TEAMS.forEach((team, t) => this.createTeamFrame(team, this.L.teamTop[t]));
    this.refreshCards();
  }

  refreshCards() {
    for (const c of this.cards) c.destroy();
    this.cards = TEAMS.flatMap((team, t) => this.createTeamCards(team.id, this.L.teamTop[t]));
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

Object.assign(VolleySetupScene.prototype, TEAM_METHODS);
