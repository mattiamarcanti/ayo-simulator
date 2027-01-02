// Prima schermata di Ayo Battle: si sceglie la modalità (MODES in modes.js), poi c'è la schermata iniziale della sua
// partita. Niente `minigameId` sulla scena, come in Ayodoku: così il database online registra le partite lasciate.
import { COLORS, TEXT_SIZE } from '../../config.js';
import { getRecord } from '../../save.js';
import { enterScene, goTo, restartOnResize } from '../../scenes/nav.js';
import { PixelButton } from '../../ui/Button.js';
import { iconKey } from '../../ui/icons.js';
import { addNewRibbon, watchBadges } from '../../ui/newRibbon.js';
import { getSafeArea } from '../../ui/safeArea.js';
import { pixelText } from '../../ui/text.js';
import { evenDown, hex } from '../../utils.js';
import { createRoyaleTextures } from './art.js';
import { MODES } from './modes.js';

const MARGIN = 16;
const HEADER_H = 56;
const TITLE_H = 40;
const CARD_H = 156; // sugli schermi bassi le card si accorciano
const GAP = 14;
const ICON = 72; // icone 36×36, ingrandite 2×

export class RoyaleModesScene extends Phaser.Scene {
  constructor() {
    super('RoyaleModes');
  }

  create() {
    createRoyaleTextures(this);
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
    pixelText(this, left + 56, midY, 'Ayo Battle').setOrigin(0, 0.5);
    pixelText(this, cx, headerBottom + 2 + TITLE_H / 2, "SCEGLI LA MODALITA'", { size: TEXT_SIZE.small, color: COLORS.gold }).setOrigin(0.5);
    const cardW = evenDown(Math.min(420, right - left));
    const top = headerBottom + 2 + TITLE_H;
    const room = this.scale.height - safe.bottom - 8 - top - GAP * (MODES.length - 1);
    const cardH = evenDown(Math.min(CARD_H, room / MODES.length));
    MODES.forEach((mode, i) => this.createCard(mode, cx, top + i * (cardH + GAP) + cardH / 2, cardW, cardH));
    watchBadges(this, () => this.scene.restart());
    restartOnResize(this);
    enterScene(this);
  }

  createCard(mode, x, y, cardW, cardH) {
    const card = new PixelButton(this, x, y, { width: cardW, height: cardH, face: COLORS.teal, onClick: () => goTo(this, mode.setupKey) });
    const iconX = -cardW / 2 + 12;
    const box = new Phaser.GameObjects.Graphics(this);
    box.fillStyle(hex(COLORS.ink)).fillRect(iconX - 2, -ICON / 2 - 2, ICON + 4, ICON + 4);
    const icon = new Phaser.GameObjects.Image(this, iconX + ICON / 2, 0, mode.icon).setScale(2);
    const textX = iconX + ICON + 14;
    const room = cardW / 2 - textX - 8;
    const small = { size: TEXT_SIZE.small, add: false, wrapWidth: room, lineSpacing: 4 };
    const record = getRecord(mode.id);
    // le righe una sotto l'altra: quelle lunghe vanno a capo
    const lines = [
      pixelText(this, textX, 0, mode.name, { add: false, wrapWidth: room, lineSpacing: 4 }),
      pixelText(this, textX, 0, mode.players, small),
      pixelText(this, textX, 0, mode.help, small),
      pixelText(this, textX, 0, mode.prize, { ...small, color: COLORS.gold }),
      pixelText(this, textX, 0, record > 0 ? `Record: ${record}` : 'Gioca!', { ...small, color: COLORS.gold }),
    ];
    const gap = 7;
    let top = -(lines.reduce((h, t) => h + t.height, 0) + gap * (lines.length - 1)) / 2;
    for (const t of lines) {
      t.setY(Math.round(top));
      top += t.height + gap;
    }
    card.content.add([box, icon, ...lines]);
    addNewRibbon(this, card, 'mode', mode.id);
  }
}
