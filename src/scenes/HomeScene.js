import { AYO, COLORS, GAME_TITLE, TEXT_SIZE } from '../config.js';
import { defaultEquipped } from '../catalog.js';
import { AyoSprite } from '../components/AyoSprite.js';
import { PixelButton } from '../ui/Button.js';
import { SpeechBubble } from '../ui/SpeechBubble.js';
import { iconKey } from '../ui/icons.js';
import { getSafeArea } from '../ui/safeArea.js';
import { pixelText } from '../ui/text.js';
import { showToast } from '../ui/toast.js';
import { even, hex, pickRandom } from '../utils.js';

const MARGIN = 16;
const HEADER_H = 56;
const BAR_H = 72;
const BUTTON_H = 56;
const CARD_H = 56;
const CARD_GAP = 8;
const LIST_LABEL_H = 20;
// Finché non esiste il registro dei minigiochi mostriamo due card "in arrivo".
const PLACEHOLDER_CARDS = 2;

export class HomeScene extends Phaser.Scene {
  constructor() {
    super('Home');
  }

  create() {
    this.lastQuote = null;
    this.clouds = [];

    const L = this.computeLayout();
    this.L = L;

    this.drawBackground(L);
    this.createClouds(L);
    this.createAyo(L);
    this.createHeader(L);
    this.createMinigameList(L);
    this.createBottomBar(L);
    this.bubble = new SpeechBubble(this);

    this.watchResize();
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

    const listH = LIST_LABEL_H + PLACEHOLDER_CARDS * CARD_H + (PLACEHOLDER_CARDS - 1) * CARD_GAP;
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

  drawBackground(L) {
    const g = this.add.graphics();

    // cielo a fasce
    const bands = 8;
    const top = Phaser.Display.Color.ValueToColor(hex(COLORS.skyTop));
    const bottom = Phaser.Display.Color.ValueToColor(hex(COLORS.skyBottom));
    for (let i = 0; i < bands; i++) {
      const c = Phaser.Display.Color.Interpolate.ColorWithColor(top, bottom, bands - 1, i);
      const y0 = Math.round(L.headerBottom + ((L.groundY - L.headerBottom) * i) / bands);
      const y1 = Math.round(L.headerBottom + ((L.groundY - L.headerBottom) * (i + 1)) / bands);
      g.fillStyle(Phaser.Display.Color.GetColor(c.r, c.g, c.b));
      g.fillRect(0, y0, L.W, y1 - y0);
    }

    // prato con bordo chiaro e una fila di pixel a scacchiera
    g.fillStyle(hex(COLORS.grass));
    g.fillRect(0, L.groundY, L.W, L.barTop - L.groundY);
    g.fillStyle(hex(COLORS.grassLight));
    g.fillRect(0, L.groundY, L.W, 4);
    for (let x = 0; x < L.W; x += 8) {
      g.fillRect(x, L.groundY + 4, 4, 4);
      g.fillRect(x + 4, L.groundY + 8, 4, 4);
    }
  }

  createClouds(L) {
    const skyTop = L.headerBottom + 12;
    const skyBottom = L.groundY - 48;
    if (skyBottom <= skyTop) return;

    for (let i = 0; i < 2; i++) {
      const cloud = this.add.image(0, 0, iconKey('cloud')).setScale(3 - i);
      cloud.x = Phaser.Math.Between(0, L.W);
      cloud.y = Math.round(Phaser.Math.Linear(skyTop, skyBottom, i === 0 ? 0.15 : 0.6));
      cloud.speed = i === 0 ? 7 : 4; // pixel al secondo
      this.clouds.push(cloud);
    }
  }

  createAyo(L) {
    const s = L.ayoScale;

    // ombra sotto i piedi (riga 95 dei 98 pixel)
    const shadow = this.add.ellipse(L.ayoX, L.ayoY - 3 * s, 36 * s, 6 * s, hex(COLORS.ink), 0.25);

    this.ayo = new AyoSprite(this, L.ayoX, L.ayoY, defaultEquipped(), { scale: s }).startIdle();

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
    const pill = this.createPointsPill(L.right, midY, this.registry.get('points') ?? 0);

    const room = L.right - L.left - pill.width - 12;
    const size = room >= GAME_TITLE.length * TEXT_SIZE.normal ? TEXT_SIZE.normal : TEXT_SIZE.small;
    pixelText(this, L.left, midY, GAME_TITLE, { size }).setOrigin(0, 0.5);
  }

  // Saldo punti allineato a destra in `right`. Restituisce il container con la sua larghezza.
  createPointsPill(right, midY, points) {
    const h = 32;
    const coin = this.add.image(0, 0, iconKey('coin')).setScale(2).setOrigin(0, 0.5);
    const text = pixelText(this, 0, 0, String(points), { size: TEXT_SIZE.normal, color: COLORS.gold })
      .setOrigin(0, 0.5);
    const w = even(10 + coin.displayWidth + 8 + text.width + 10);

    const bg = this.add.graphics();
    bg.fillStyle(hex(COLORS.slate));
    bg.fillRoundedRect(-w, -h / 2, w, h, 8);
    coin.setPosition(-w + 10, 0);
    text.setPosition(-w + 10 + coin.displayWidth + 8, 1);

    const pill = this.add.container(right, Math.round(midY), [bg, coin, text]);
    pill.width = w;
    return pill;
  }

  createMinigameList(L) {
    pixelText(this, L.left, L.listTop, 'MINIGIOCHI', { size: TEXT_SIZE.small, color: COLORS.ink });

    const cardW = even(L.right - L.left);
    const x = Math.round(L.left + cardW / 2);
    for (let i = 0; i < PLACEHOLDER_CARDS; i++) {
      const y = L.listTop + LIST_LABEL_H + i * (CARD_H + CARD_GAP) + CARD_H / 2;
      const card = new PixelButton(this, x, y, {
        width: cardW,
        height: CARD_H,
        onClick: () => this.comingSoon('I minigiochi arriveranno presto!'),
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
  }

  createBottomBar(L) {
    const g = this.add.graphics();
    g.fillStyle(hex(COLORS.ink));
    g.fillRect(0, L.barTop, L.W, L.H - L.barTop);
    g.fillStyle(hex(COLORS.slate));
    g.fillRect(0, L.barTop, L.W, 2);

    const gap = 8;
    const buttonW = even(Math.floor((L.right - L.left - gap * 2) / 3) - 1);
    const startX = Math.round((L.W - (buttonW * 3 + gap * 2)) / 2);
    const y = Math.round(L.barTop + BAR_H / 2);

    const buttons = [
      { label: 'Negozio', icon: 'shop' },
      { label: 'Guardaroba', icon: 'wardrobe' },
      { label: buttonW >= 104 ? 'Impostazioni' : 'Opzioni', icon: 'settings' },
    ];
    buttons.forEach(({ label, icon }, i) => {
      new PixelButton(this, startX + buttonW / 2 + i * (buttonW + gap), y, {
        width: buttonW,
        height: BUTTON_H,
        label,
        icon: iconKey(icon),
        onClick: () => this.comingSoon(`${label}: in arrivo!`),
      });
    });
  }

  comingSoon(message) {
    showToast(this, message, this.L.W / 2, this.L.barTop - 24);
  }

  // Al cambio di dimensioni (rotazione, finestra del desktop) si ricostruisce la scena.
  watchResize() {
    let timer = null;
    const onResize = () => {
      timer?.remove();
      timer = this.time.delayedCall(150, () => this.scene.restart());
    };
    this.scale.on('resize', onResize);
    this.events.once('shutdown', () => this.scale.off('resize', onResize));
  }

  update(time, delta) {
    for (const cloud of this.clouds) {
      cloud.x += (cloud.speed * delta) / 1000;
      if (cloud.x - cloud.displayWidth / 2 > this.L.W) cloud.x = -cloud.displayWidth / 2;
    }
  }
}
