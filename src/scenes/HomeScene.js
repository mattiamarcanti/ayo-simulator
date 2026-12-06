import { AYO, COLORS, GAME_TITLE, TEXT_SIZE } from '../config.js';
import { AyoSprite } from '../components/AyoSprite.js';
import { backgroundCardColors, createBackground } from '../backgrounds.js';
import { getItem } from '../catalog.js';
import { MINIGAMES } from '../minigames/registry.js';
import { getEquipped, getPoints, getRecord } from '../save.js';
import { PixelButton } from '../ui/Button.js';
import { PointsPill } from '../ui/PointsPill.js';
import { SpeechBubble } from '../ui/SpeechBubble.js';
import { iconKey } from '../ui/icons.js';
import { getSafeArea } from '../ui/safeArea.js';
import { pixelText } from '../ui/text.js';
import { showToast } from '../ui/toast.js';
import { even, evenDown, hex, pickRandom } from '../utils.js';
import { enterScene, goTo, restartOnResize } from './nav.js';

const MARGIN = 16;
const HEADER_H = 56;
const BAR_H = 72;
const BUTTON_H = 56;
const CARD_H = 56;
const CARD_GAP = 8;
const LIST_LABEL_H = 20;
// Le card dei minigiochi vengono dal registro; se sono meno di due si completano con card "in arrivo".
const MIN_CARDS = 2;
const CARD_COUNT = Math.max(MIN_CARDS, MINIGAMES.length);

export class HomeScene extends Phaser.Scene {
  constructor() {
    super('Home');
  }

  create() {
    this.lastQuote = null;

    const L = this.computeLayout();
    this.L = L;

    this.drawBackground(L);
    this.createAyo(L);
    this.createHeader(L);
    this.createMinigameList(L);
    this.createBottomBar(L);
    this.bubble = new SpeechBubble(this);

    restartOnResize(this);
    enterScene(this);
  }

  // Tutte le misure dipendono da dimensioni dello schermo e safe area.
  computeLayout() {
    const W = this.scale.width;
    const H = this.scale.height;
    const safe = getSafeArea();

    const left = safe.left + MARGIN;
    const right = W - safe.right - MARGIN;
    const headerBottom = safe.top + HEADER_H;
    const barTop = H - safe.bottom - BAR_H;

    const listH = LIST_LABEL_H + CARD_COUNT * CARD_H + (CARD_COUNT - 1) * CARD_GAP;
    const listTop = barTop - 12 - listH;

    // Ayo occupa lo spazio rimasto tra intestazione ed elenco, con il fattore intero più grande che ci sta.
    const stageTop = headerBottom + 8;
    const stageH = listTop - 8 - stageTop;
    const byHeight = Math.floor(stageH / AYO.height);
    const byWidth = Math.floor((right - left) / AYO.width);
    const ayoScale = Phaser.Math.Clamp(Math.min(byHeight, byWidth), 1, AYO.maxScale);
    const ayoH = AYO.height * ayoScale;
    const ayoX = Math.round(W / 2);
    // lo spazio libero va soprattutto sopra la testa, dove compare il fumetto
    const ayoY = Math.round(stageTop + Math.max(0, stageH - ayoH) * 0.7 + ayoH);
    // il prato parte qualche pixel sopra le suole, così Ayo ci sta "dentro"
    const groundY = ayoY - 8 * ayoScale;

    return { W, H, safe, left, right, headerBottom, barTop, listTop, ayoScale, ayoX, ayoY, groundY };
  }

  // Lo sfondo scelto nel guardaroba, tra intestazione e barra in basso.
  drawBackground(L) {
    const item = getItem(getEquipped().background);
    const rect = { x: 0, y: L.headerBottom, w: L.W, h: L.barTop - L.headerBottom };
    this.background = this.add.existing(createBackground(this, item, rect, L.groundY));
    this.cardColors = backgroundCardColors(this, item);
  }

  createAyo(L) {
    const s = L.ayoScale;

    // ombra sotto i piedi (riga 95 dei 98 pixel)
    const shadow = this.add.ellipse(L.ayoX, L.ayoY - 3 * s, 36 * s, 6 * s, hex(COLORS.ink), 0.25);

    this.ayo = new AyoSprite(this, L.ayoX, L.ayoY, getEquipped(), { scale: s }).startIdle();

    // area toccabile sulla parte visibile di Ayo (pixel 10–40 in orizzontale, 2–95 in verticale)
    const hitArea = this.add.zone(L.ayoX, L.ayoY - 2 * s, 32 * s, 94 * s)
      .setOrigin(0.5, 1)
      .setInteractive({ useHandCursor: true });

    hitArea.on('pointerdown', () => {
      this.ayo.hop();
      this.tweens.add({ targets: shadow, scaleX: 0.75, duration: 130, yoyo: true, ease: 'Quad.easeOut' });
      this.sayQuote();
    });
  }

  sayQuote() {
    const L = this.L;
    const s = L.ayoScale;
    const quote = pickRandom(this.registry.get('quotes') ?? ['Ciao!'], this.lastQuote);
    this.lastQuote = quote;
    this.bubble.say(quote, {
      anchorX: L.ayoX + s,
      anchorY: L.ayoY - 96 * s - 4, // sopra la testa (riga 2)
      minX: L.left,
      maxX: L.right,
      minY: L.safe.top + 4,
      maxWidth: Math.min(L.right - L.left, 288),
    });
  }

  createHeader(L) {
    const g = this.add.graphics();
    g.fillStyle(hex(COLORS.ink));
    g.fillRect(0, 0, L.W, L.headerBottom);
    g.fillStyle(hex(COLORS.slate));
    g.fillRect(0, L.headerBottom, L.W, 2);

    const midY = L.safe.top + HEADER_H / 2;
    const pill = new PointsPill(this, L.right, midY, getPoints());

    const room = L.right - L.left - pill.width - 12;
    const size = room >= GAME_TITLE.length * TEXT_SIZE.normal ? TEXT_SIZE.normal : TEXT_SIZE.small;
    pixelText(this, L.left, midY, GAME_TITLE, { size }).setOrigin(0, 0.5);
  }

  createMinigameList(L) {
    pixelText(this, L.left, L.listTop, 'MINIGIOCHI', { size: TEXT_SIZE.small, color: COLORS.ink });

    const cardW = even(L.right - L.left);
    const x = Math.round(L.left + cardW / 2);
    for (let i = 0; i < CARD_COUNT; i++) {
      const y = L.listTop + LIST_LABEL_H + i * (CARD_H + CARD_GAP) + CARD_H / 2;
      const game = MINIGAMES[i];
      if (game) this.createMinigameCard(game, x, y, cardW);
      else this.createPlaceholderCard(x, y, cardW);
    }
  }

  createMinigameCard(game, x, y, cardW) {
    game.createIcon?.(this);
    const card = new PixelButton(this, x, y, {
      width: cardW,
      height: CARD_H,
      // intonate allo sfondo scelto (backgroundCardColors)
      face: this.cardColors.face,
      faceLight: this.cardColors.light,
      onClick: () => goTo(this, game.sceneKey, { minigameId: game.id }),
    });

    const iconX = -cardW / 2 + 10;
    const box = new Phaser.GameObjects.Graphics(this);
    box.fillStyle(hex(COLORS.ink));
    box.fillRect(iconX - 2, -20, 40, 40);
    const icon = new Phaser.GameObjects.Image(this, iconX + 18, 0, game.icon);
    const textX = iconX + 50;
    const room = cardW / 2 - textX - 10;
    const size = game.name.length * TEXT_SIZE.normal <= room ? TEXT_SIZE.normal : TEXT_SIZE.small;
    const title = pixelText(this, textX, -8, game.name, { size, add: false }).setOrigin(0, 0.5);
    const record = getRecord(game.id);
    const subtitle = pixelText(this, textX, 12, record > 0 ? `Record: ${record}` : 'Gioca!', {
      size: TEXT_SIZE.small,
      color: COLORS.gold,
      add: false,
    }).setOrigin(0, 0.5);
    card.content.add([box, icon, title, subtitle]);
  }

  createPlaceholderCard(x, y, cardW) {
    const card = new PixelButton(this, x, y, {
      width: cardW,
      height: CARD_H,
      onClick: () => this.comingSoon('Altri minigiochi in arrivo!'),
    });
    card.setAlpha(0.85);

    const iconX = -cardW / 2 + 10;
    const box = new Phaser.GameObjects.Graphics(this);
    box.fillStyle(hex(COLORS.ink));
    box.fillRect(iconX, -18, 36, 36);
    const mark = pixelText(this, iconX + 18, 0, '?', { color: COLORS.mist, add: false }).setOrigin(0.5);
    const title = pixelText(this, iconX + 50, -8, 'In arrivo', { add: false }).setOrigin(0, 0.5);
    const subtitle = pixelText(this, iconX + 50, 12, 'Nuovo minigioco', {
      size: TEXT_SIZE.small,
      color: COLORS.mist,
      add: false,
    }).setOrigin(0, 0.5);
    card.content.add([box, mark, title, subtitle]);
  }

  createBottomBar(L) {
    const g = this.add.graphics();
    g.fillStyle(hex(COLORS.ink));
    g.fillRect(0, L.barTop, L.W, L.H - L.barTop);
    g.fillStyle(hex(COLORS.slate));
    g.fillRect(0, L.barTop, L.W, 2);

    // quattro pulsanti: la barra usa margini più stretti perché "Guardaroba" e "Personaggi" ci stiano
    const gap = 6;
    const n = 4;
    const left = L.safe.left + 8;
    const right = L.W - L.safe.right - 8;
    const buttonW = evenDown(Math.floor((right - left - gap * (n - 1)) / n));
    const startX = Math.round((L.W - (buttonW * n + gap * (n - 1))) / 2);
    const y = Math.round(L.barTop + BAR_H / 2);

    const settingsLabel = buttonW >= 104 ? 'Impostazioni' : 'Opzioni';
    const buttons = [
      { label: 'Negozio', icon: 'shop', onClick: () => goTo(this, 'Shop') },
      { label: 'Guardaroba', icon: 'wardrobe', onClick: () => goTo(this, 'Wardrobe') },
      { label: 'Personaggi', icon: 'team', onClick: () => goTo(this, 'Characters') },
      { label: settingsLabel, icon: 'settings', onClick: () => this.comingSoon(`${settingsLabel}: in arrivo!`) },
    ];
    buttons.forEach(({ label, icon, onClick }, i) => {
      new PixelButton(this, startX + buttonW / 2 + i * (buttonW + gap), y, {
        width: buttonW,
        height: BUTTON_H,
        label,
        icon: iconKey(icon),
        onClick,
      });
    });
  }

  comingSoon(message) {
    showToast(this, message, this.L.W / 2, this.L.barTop - 24);
  }

  update(time, delta) {
    this.background.animate(delta);
  }
}
