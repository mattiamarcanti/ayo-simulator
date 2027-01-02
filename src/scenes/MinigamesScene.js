// Pagina Minigiochi: l'elenco di tutti i minigiochi (dal registro), aperta dal pulsante della Home.
// Una card per minigioco con icona, nome e record. Se le card non ci stanno, l'elenco scorre.
import { COLORS, TEXT_SIZE } from '../config.js';
import { backgroundCardColors } from '../backgrounds.js';
import { getItem } from '../catalog.js';
import { MINIGAMES } from '../minigames/registry.js';
import { getEquipped, getRecord } from '../save.js';
import { PixelButton } from '../ui/Button.js';
import { iconKey } from '../ui/icons.js';
import { addNewRibbon, watchBadges } from '../ui/newRibbon.js';
import { ScrollArea } from '../ui/ScrollArea.js';
import { getSafeArea } from '../ui/safeArea.js';
import { pixelText, textWidth } from '../ui/text.js';
import { evenDown, hex } from '../utils.js';
import { enterScene, goTo, restartOnResize } from './nav.js';

const MARGIN = 16;
const HEADER_H = 56;
const CARD_H = 92;
const CARD_GAP = 12;
const ICON = 72; // le icone sono 36×36, ingrandite 2×

export class MinigamesScene extends Phaser.Scene {
  constructor() {
    super('Minigames');
  }

  create() {
    const W = this.scale.width;
    const safe = getSafeArea();
    const left = safe.left + MARGIN;
    const right = W - safe.right - MARGIN;
    const headerBottom = safe.top + HEADER_H;
    this.cameras.main.setBackgroundColor(COLORS.ink);

    this.add.graphics().fillStyle(hex(COLORS.slate)).fillRect(0, headerBottom, W, 2);
    const midY = safe.top + HEADER_H / 2;
    new PixelButton(this, left + 22, midY, { width: 44, height: 44, icon: iconKey('back'), onClick: () => goTo(this, 'Home') });
    pixelText(this, Math.round(W / 2), midY, 'Minigiochi').setOrigin(0.5);

    // le card prendono il colore dello sfondo scelto, come il pulsante della Home
    this.colors = backgroundCardColors(this, getItem(getEquipped().background));
    const top = headerBottom + 2;
    this.scroll = new ScrollArea(this, 0, top, right + 2, this.scale.height - top - safe.bottom);
    const buildCards = () => this.buildCards(Math.round((left + right) / 2), evenDown(right - left));
    buildCards();
    watchBadges(this, buildCards);

    restartOnResize(this);
    enterScene(this);
  }

  buildCards(x, cardW) {
    const { scrollY } = this.scroll;
    this.scroll.clear();
    MINIGAMES.forEach((game, i) => {
      this.scroll.add(this.createCard(game, x, MARGIN + i * (CARD_H + CARD_GAP) + CARD_H / 2, cardW));
    });
    this.scroll.setContentHeight(MARGIN * 2 + MINIGAMES.length * (CARD_H + CARD_GAP) - CARD_GAP);
    this.scroll.setScroll(scrollY);
  }

  createCard(game, x, y, cardW) {
    game.createIcon?.(this);
    const card = new PixelButton(this, x, y, {
      width: cardW,
      height: CARD_H,
      face: this.colors.face,
      faceLight: this.colors.light,
      // una card nascosta sotto l'intestazione non deve rispondere
      onClick: (pointer) => {
        if (this.scroll.contains(pointer)) goTo(this, game.sceneKey, { minigameId: game.id });
      },
    });

    const iconX = -cardW / 2 + 10;
    const box = new Phaser.GameObjects.Graphics(this);
    box.fillStyle(hex(COLORS.ink)).fillRect(iconX - 2, -ICON / 2 - 2, ICON + 4, ICON + 4);
    const icon = new Phaser.GameObjects.Image(this, iconX + ICON / 2, 0, game.icon).setScale(2);
    const textX = iconX + ICON + 14;
    const room = cardW / 2 - textX - 8;
    const size = textWidth(game.name, TEXT_SIZE.normal) <= room ? TEXT_SIZE.normal : TEXT_SIZE.small;
    const title = pixelText(this, textX, -12, game.name, { size, add: false }).setOrigin(0, 0.5);
    // con più modalità, il record più alto
    const record = Math.max(...(game.modes ?? [game]).map(({ id }) => getRecord(id)));
    const subtitle = pixelText(this, textX, 14, record > 0 ? `Record: ${record}` : 'Gioca!', {
      size: TEXT_SIZE.small,
      color: COLORS.gold,
      add: false,
    }).setOrigin(0, 0.5);
    card.content.add([box, icon, title, subtitle]);
    // sotto la striscia "NUOVO" un nome lungo fino al bordo scende un po'
    if (addNewRibbon(this, card, 'game', game.id) && title.width > room - 24) for (const text of [title, subtitle]) text.y += 8;
    return card;
  }
}
