// Ayodoku online: la sala d'attesa (OnlineLobbyScene, uguale per tutti i giochi). In alto si sceglie la modalità
// delle proprie sfide; trovata la partita, i due telefoni si passano la mappa (duel.js) e si gioca (AyodokuScene).
import { COLORS, TEXT_SIZE } from '../../config.js';
import { OnlineLobbyScene } from '../../online/OnlineLobbyScene.js';
import { goTo } from '../../scenes/nav.js';
import { PixelButton } from '../../ui/Button.js';
import { pixelText } from '../../ui/text.js';
import { evenDown } from '../../utils.js';
import { AYODOKU_LOBBY, openAyodokuMatch, prepareDuel } from './duel.js';
import { MODES, getMode, preparePuzzle } from './modes.js';

const GAP = 8;
const SEARCH_MS = 6; // tempo per fotogramma per preparare le mappe

export class AyodokuLobbyScene extends OnlineLobbyScene {
  constructor() {
    super('AyodokuLobby', {
      game: AYODOKU_LOBBY,
      name: 'Ayodoku',
      setupKey: 'AyodokuSetup',
      prepareLabel: 'Preparo la mappa',
      waitLabel: 'Preparo la mappa...',
    });
  }

  // Intanto prepara la mappa della modalità scelta: chi sfida la crea.
  update() {
    if (!this.preparing) preparePuzzle(getMode(this.minigameId), SEARCH_MS);
  }

  extraHeight() {
    return 76;
  }

  createExtra() {
    const { L } = this;
    pixelText(this, L.left, L.extraTop, "SFIDA IN MODALITA'", { size: TEXT_SIZE.small, color: COLORS.gold });
    const w = evenDown((L.right - L.left - GAP * (MODES.length - 1)) / MODES.length);
    const buttons = MODES.map((mode, i) => new PixelButton(this, L.left + w / 2 + i * (w + GAP), L.extraTop + 38, {
      width: w,
      height: 44,
      label: mode.name,
      face: COLORS.teal,
      onClick: () => {
        this.minigameId = mode.id;
        refresh();
      },
    }));
    const refresh = () => MODES.forEach((mode, i) => buttons[i].setHighlighted(mode.id === this.minigameId));
    refresh();
  }

  playerLine(p) {
    return p.record > 0 ? `Record: ${p.record}` : '';
  }

  challengeData() {
    return { mode: getMode(this.minigameId).id };
  }

  dataLabel(data) {
    return `Modalità ${getMode(data?.mode).name}`;
  }

  openLink(match, myName) {
    return openAyodokuMatch(match, myName);
  }

  async prepare(link, onProgress) {
    onProgress(0.3);
    await prepareDuel(link);
    onProgress(1);
  }

  startGame(link) {
    goTo(this, 'Ayodoku', { minigameId: link.duel.mode.id, online: true });
  }
}
