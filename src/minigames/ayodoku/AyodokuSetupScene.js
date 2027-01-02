// Schermata iniziale di Ayodoku: si sceglie la modalità (MODES in modes.js). Toccando una card si gioca subito.
// Il pulsante "Online" apre la sala d'attesa delle sfide (AyodokuLobbyScene).
// Niente `minigameId` sulla scena: così uscendo a metà partita e tornando qui il database online registra la
// partita lasciata (sceneOpened in cloud.js).
import { COLORS, TEXT_SIZE } from '../../config.js';
import { playSfx } from '../../audio/sfx.js';
import { onlineAvailability } from '../../online/lobby.js';
import { getRecord } from '../../save.js';
import { enterScene, goTo, restartOnResize } from '../../scenes/nav.js';
import { PixelButton } from '../../ui/Button.js';
import { iconKey } from '../../ui/icons.js';
import { addNewRibbon, watchBadges } from '../../ui/newRibbon.js';
import { getSafeArea } from '../../ui/safeArea.js';
import { pixelText, textWidth } from '../../ui/text.js';
import { showToast } from '../../ui/toast.js';
import { evenDown, hex } from '../../utils.js';
import { createAyodokuTextures } from './art.js';
import { MODES, preparePuzzle } from './modes.js';

const MARGIN = 16;
const HEADER_H = 56;
const TITLE_H = 40;
const CARD_H = 128;
const GAP = 14;
const ICON = 72; // icone 36×36, ingrandite 2×
const SEARCH_MS = 6; // tempo per fotogramma per preparare le mappe

export class AyodokuSetupScene extends Phaser.Scene {
  constructor() {
    super('AyodokuSetup');
  }

  create() {
    createAyodokuTextures(this);
    const W = this.scale.width;
    const safe = getSafeArea();
    const left = safe.left + MARGIN;
    const right = W - safe.right - MARGIN;
    const headerBottom = safe.top + HEADER_H;
    const cx = Math.round((left + right) / 2);
    this.cameras.main.setBackgroundColor(COLORS.ink);

    this.add.graphics().fillStyle(hex(COLORS.slate)).fillRect(0, headerBottom, W, 2);
    const midY = safe.top + HEADER_H / 2;
    new PixelButton(this, left + 22, midY, { width: 44, height: 44, icon: iconKey('back'), onClick: () => goTo(this, 'Minigames') });
    this.createOnline(left, right, midY, headerBottom);

    pixelText(this, cx, headerBottom + 2 + TITLE_H / 2, "SCEGLI LA MODALITA'", { size: TEXT_SIZE.small, color: COLORS.gold }).setOrigin(0.5);
    const cardW = evenDown(Math.min(420, right - left));
    MODES.forEach((mode, i) => this.createCard(mode, cx, headerBottom + 2 + TITLE_H + i * (CARD_H + GAP) + CARD_H / 2, cardW));

    watchBadges(this, () => this.scene.restart());
    restartOnResize(this);
    enterScene(this);
  }

  // Titolo e pulsante delle sfide online con chi è in sala in quel momento (servono internet e il nome online).
  createOnline(left, right, midY, headerBottom) {
    const roomy = right - 112 >= left + 56 + textWidth('Ayodoku', TEXT_SIZE.normal) + 8;
    const w = roomy ? 112 : 72;
    pixelText(this, left + 56, midY, 'Ayodoku').setOrigin(0, 0.5);
    const goOnline = () => {
      const online = onlineAvailability();
      if (online.ok) {
        playSfx('tick');
        goTo(this, 'AyodokuLobby');
        return;
      }
      playSfx('bump');
      showToast(this, online.reason, this.scale.width / 2, headerBottom + 40, { maxWidth: right - left });
    };
    new PixelButton(this, right - w / 2, midY, {
      width: w,
      height: 44,
      label: 'Online',
      fontSize: roomy ? TEXT_SIZE.normal : TEXT_SIZE.small,
      face: COLORS.plum,
      faceLight: COLORS.purple,
      onClick: goOnline,
      onDisabledClick: goOnline, // spiega perché non si può
    }).setEnabled(onlineAvailability().ok);
  }

  // Intanto prepara le mappe, una modalità dopo l'altra.
  update() {
    MODES.every((mode) => preparePuzzle(mode, SEARCH_MS));
  }

  createCard(mode, x, y, cardW) {
    const card = new PixelButton(this, x, y, {
      width: cardW,
      height: CARD_H,
      face: COLORS.teal,
      onClick: () => goTo(this, 'Ayodoku', { minigameId: mode.id }),
    });
    const iconX = -cardW / 2 + 12;
    const box = new Phaser.GameObjects.Graphics(this);
    box.fillStyle(hex(COLORS.ink)).fillRect(iconX - 2, -ICON / 2 - 2, ICON + 4, ICON + 4);
    const icon = new Phaser.GameObjects.Image(this, iconX + ICON / 2, 0, mode.icon).setScale(2);
    const textX = iconX + ICON + 14;
    const small = { size: TEXT_SIZE.small, add: false };
    const record = getRecord(mode.id);
    card.content.add([
      box,
      icon,
      pixelText(this, textX, -44, mode.name, { add: false }).setOrigin(0, 0.5),
      pixelText(this, textX, -23, `${mode.size} × ${mode.size} · ${mode.size * mode.per} Ayo`, small).setOrigin(0, 0.5),
      pixelText(this, textX, 0, mode.help, { ...small, wrapWidth: cardW / 2 - textX - 8, lineSpacing: 4 }).setOrigin(0, 0.5),
      pixelText(this, textX, 25, `Vinci ${mode.money.win} Ayocoins`, { ...small, color: COLORS.gold }).setOrigin(0, 0.5),
      pixelText(this, textX, 43, record > 0 ? `Record: ${record}` : 'Gioca!', { ...small, color: COLORS.gold }).setOrigin(0, 0.5),
    ]);
    addNewRibbon(this, card, 'mode', mode.id);
  }
}
