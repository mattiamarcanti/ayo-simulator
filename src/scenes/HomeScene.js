import { AYO, COLORS, GAME_TITLE, PUSH_REWARD_TEXT, TEXT_SIZE } from '../config.js';
import { playSfx } from '../audio/sfx.js';
import { AyoSprite } from '../components/AyoSprite.js';
import { backgroundCardColors, createBackground } from '../backgrounds.js';
import { getItem } from '../catalog.js';
import { statLabel } from '../characters.js';
import { getPlayer, track } from '../cloud/cloud.js';
import { enablePush, pushInviteAnswered, pushMessage, shouldInvitePush } from '../cloud/push.js';
import { MINIGAMES } from '../minigames/registry.js';
import {
  HAPPINESS_DAYS, expireHandshakes, getAura, getEquipped, getHandshakeDays, getHappiness, getHappinessLevel, getPoints, getRecord, canClaimPushReward, canHandshake, todayKey,
} from '../save.js';
import { PixelButton } from '../ui/Button.js';
import { BADGE_W, LevelMeter } from '../ui/LevelMeter.js';
import { openCoinShop } from '../ui/coinShop.js';
import { confirmDialog } from '../ui/dialog.js';
import { PointsPill } from '../ui/PointsPill.js';
import { SpeechBubble } from '../ui/SpeechBubble.js';
import { announceUnlocks } from '../ui/unlockPopup.js';
import { iconKey } from '../ui/icons.js';
import { getSafeArea } from '../ui/safeArea.js';
import { pixelText } from '../ui/text.js';
import { showToast } from '../ui/toast.js';
import { even, evenDown, hex, pickRandom } from '../utils.js';
import { enterScene, goTo, restartOnResize } from './nav.js';

const MARGIN = 16;
const HEADER_H = 56;
const HEADER_COIN_DIGITS = 5; // monete a grandezza normale fino a 99999, oltre col font piccolo
const BAR_H = 72;
const BUTTON_H = 56;
const CARD_H = 56;
const CARD_GAP = 8;
const LIST_LABEL_H = 20;
// riga della felicità, tra Ayo e i minigiochi
const HAPPY_H = 48;
const HAPPY_GAP = 12;
const HANDSHAKE_W = 112;
const HANDSHAKE_W_NARROW = 88; // schermi stretti: "Felicità 10/10" e "Molto felice" devono starci accanto
const NARROW_ROW = 352; // larghezza utile sotto cui si usa il pulsante stretto
const SEGMENT_GAP = 2;
// Le card dei minigiochi vengono dal registro; se sono meno di due si completano con card "in arrivo".
const MIN_CARDS = 2;
const CARD_COUNT = Math.max(MIN_CARDS, MINIGAMES.length);

export class HomeScene extends Phaser.Scene {
  constructor() {
    super('Home');
  }

  // { shook: true } quando si torna dall'handshake appena fatto
  // (Phaser ripassa gli stessi dati a ogni riavvio senza dati nuovi: si spegne qui, così la festa è una volta sola)
  init(data) {
    this.justShook = Boolean(data?.shook);
    if (data) data.shook = false;
  }

  create() {
    this.lastQuote = null;
    // handshake usciti dagli ultimi 10 giorni: la felicità è scesa e quelle statistiche perdono il +1
    const expired = expireHandshakes();

    const L = this.computeLayout();
    this.L = L;

    this.drawBackground(L);
    this.createAyo(L);
    this.createHeader(L);
    this.createHappiness(L);
    this.createMinigameList(L);
    this.createBottomBar(L);
    this.bubble = new SpeechBubble(this);
    this.watchMidnight();
    if (this.justShook) this.celebrateHandshake();
    if (expired.length) this.time.delayedCall(400, () => this.announceExpired(expired));
    // personaggi sbloccati non ancora annunciati (es. se si è lasciata la schermata dei Risultati prima)
    // e poi, una volta sola, l'invito ad accendere le notifiche (non sopra la festa dell'handshake)
    const shook = this.justShook;
    this.time.delayedCall(300, () => announceUnlocks(this, () => {
      if (!shook && shouldInvitePush()) this.invitePush();
    }));

    restartOnResize(this);
    enterScene(this);
  }

  // Finestra che invita ad accendere le notifiche. Il permesso vero lo chiede il telefono dopo "Attiva":
  // enablePush va chiamata subito, dentro il tocco (iOS). Con "Non ora" l'invito non torna più.
  invitePush() {
    const say = (text) => {
      if (this.sys.isActive()) showToast(this, text, this.L.W / 2, this.L.headerBottom + 28, { maxWidth: this.L.right - this.L.left });
    };
    confirmDialog(this, {
      message: 'Ayo vuole scriverti!',
      note: "Ti avvisa quando manca l'handshake e quando ci sono novità. Puoi cambiare idea nelle Impostazioni.",
      bonus: canClaimPushReward() ? `Attivale e ricevi in regalo ${PUSH_REWARD_TEXT}!` : null,
      confirmLabel: 'Attiva',
      cancelLabel: 'Non ora',
      onConfirm: () => {
        const work = enablePush();
        pushInviteAnswered();
        work.then((result) => {
          say(!result.ok ? pushMessage(result.error) : result.reward ? `Notifiche accese: +${PUSH_REWARD_TEXT}!` : 'Notifiche accese!');
          if (!result.reward || !this.sys.isActive()) return;
          this.pill.setPoints(getPoints());
          playSfx('coin');
        });
      },
      onCancel: pushInviteAnswered,
    });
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
    const happyTop = listTop - HAPPY_GAP - HAPPY_H;

    // Ayo occupa lo spazio rimasto tra intestazione e felicità, con il fattore intero più grande che ci sta.
    const stageTop = headerBottom + 8;
    const stageH = happyTop - 8 - stageTop;
    const byHeight = Math.floor(stageH / AYO.height);
    const byWidth = Math.floor((right - left) / AYO.width);
    const ayoScale = Phaser.Math.Clamp(Math.min(byHeight, byWidth), 1, AYO.maxScale);
    const ayoH = AYO.height * ayoScale;
    const ayoX = Math.round(W / 2);
    // lo spazio libero va soprattutto sopra la testa, dove compare il fumetto
    const ayoY = Math.round(stageTop + Math.max(0, stageH - ayoH) * 0.7 + ayoH);
    // il prato parte qualche pixel sopra le suole, così Ayo ci sta "dentro"
    const groundY = ayoY - 8 * ayoScale;

    return { W, H, safe, left, right, headerBottom, barTop, listTop, happyTop, ayoScale, ayoX, ayoY, groundY };
  }

  // Lo sfondo scelto nel guardaroba, tra intestazione e barra in basso.
  drawBackground(L) {
    const item = getItem(getEquipped().background);
    const rect = { x: 0, y: L.headerBottom, w: L.W, h: L.barTop - L.headerBottom };
    this.background = this.add.existing(createBackground(this, item, rect, L.groundY));
    this.cardColors = backgroundCardColors(this, item);
    // "lightText" nel catalogo: sfondo con la terra scura (Dark Ayo), la scritta MINIGIOCHI va chiara
    this.labelColor = item?.lightText ? COLORS.mist : COLORS.ink;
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
    const template = pickRandom(this.registry.get('quotes') ?? ['Ciao!'], this.lastQuote);
    this.lastQuote = template;
    const quote = fillQuote(template);
    track('ayo_tap', { quote });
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
    // le monete hanno uno spazio fisso (HEADER_COIN_DIGITS cifre): titolo e barra del livello restano
    // sempre uguali, e con più cifre è il numero delle monete a rimpicciolirsi. Toccandolo: "Compra monete".
    const pillW = PointsPill.widthFor(HEADER_COIN_DIGITS);
    this.pill = new PointsPill(this, L.right, midY, getPoints(), { maxWidth: pillW, onTap: openCoinShop });

    // a sinistra il livello di Ayo: badge col numero e, accanto, il titolo e sotto la barra dei punti aura
    const width = L.right - L.left - pillW - 12;
    const meter = new LevelMeter(this, L.left, midY, width, getAura(), { barDy: 10 });
    const titleX = L.left + BADGE_W + 8;
    const room = L.left + width - titleX;
    const size = room >= GAME_TITLE.length * TEXT_SIZE.normal ? TEXT_SIZE.normal : TEXT_SIZE.small;
    pixelText(this, titleX, midY - 9, GAME_TITLE, { size }).setOrigin(0, 0.5);

    // il livello è un pulsante (riquadro, titolo e barra): toccandolo il riquadro fa un saltello e dice
    // quanto manca al livello dopo
    this.add.zone(L.left, L.safe.top, width, HEADER_H).setOrigin(0).setInteractive({ useHandCursor: true })
      .on('pointerdown', () => {
        const { level, missing } = meter.info;
        meter.pop();
        showToast(this, `Ti mancano ${missing} punti AURA per raggiungere il livello ${level + 1}`, L.W / 2,
          L.headerBottom + 28, { maxWidth: L.right - L.left });
      });
  }

  // Indicatore di felicità (barra a 10 tacche, una per giorno) e, di fianco, il pulsante dell'handshake di oggi.
  createHappiness(L) {
    const happiness = getHappiness();
    const level = getHappinessLevel(happiness);
    const doneToday = !canHandshake();

    // pannello scuro, così si legge su qualunque sfondo
    const buttonW = L.right - L.left >= NARROW_ROW ? HANDSHAKE_W : HANDSHAKE_W_NARROW;
    const panelW = even(L.right - L.left - buttonW - 8);
    const x0 = L.left;
    const y0 = L.happyTop;
    const panelH = HAPPY_H - 4; // come la faccia dei pulsanti
    const g = this.add.graphics();
    g.fillStyle(hex(COLORS.ink), 0.88);
    g.fillRoundedRect(x0, y0, panelW, panelH, 6);

    const pad = 10;
    const textY = y0 + 13;
    pixelText(this, x0 + pad, textY, `Felicità ${happiness}/${HAPPINESS_DAYS}`, { size: TEXT_SIZE.small })
      .setOrigin(0, 0.5);
    pixelText(this, x0 + panelW - pad, textY, level.mood, { size: TEXT_SIZE.small, color: level.color })
      .setOrigin(1, 0.5);

    // tacche: una per giorno, dal più vecchio (a sinistra) a oggi (a destra). Accesa col colore del livello
    // se quel giorno si è fatto l'handshake, spenta se è stato saltato
    const days = getHandshakeDays();
    const barW = panelW - pad * 2;
    const segW = Math.floor((barW - SEGMENT_GAP * (HAPPINESS_DAYS - 1)) / HAPPINESS_DAYS);
    const barX = x0 + pad + Math.floor((barW - (segW * HAPPINESS_DAYS + SEGMENT_GAP * (HAPPINESS_DAYS - 1))) / 2);
    const barY = y0 + 24;
    const segH = 10;
    this.segments = [];
    for (let i = 0; i < HAPPINESS_DAYS; i++) {
      const on = days[i];
      const seg = this.add.rectangle(barX + i * (segW + SEGMENT_GAP), barY, segW, segH, hex(on ? level.color : COLORS.slate))
        .setOrigin(0);
      if (on) this.add.rectangle(seg.x, seg.y, segW, 2, 0xffffff, 0.35).setOrigin(0); // riflesso
      this.segments.push(seg);
    }

    // handshake: uno al giorno; già fatto oggi = pulsante spento
    const button = new PixelButton(this, Math.round(L.right - buttonW / 2), Math.round(y0 + HAPPY_H / 2), {
      width: buttonW,
      height: HAPPY_H,
      label: 'Handshake',
      face: COLORS.gold,
      faceLight: COLORS.white,
      textColor: COLORS.ink,
      onClick: () => goTo(this, 'Handshake'),
      onDisabledClick: () => this.comingSoon('Handshake già fatto oggi! Torna domani'),
    });
    if (doneToday) {
      button.setEnabled(false);
      button.labelText.setColor(COLORS.white);
    } else {
      this.tweens.add({ targets: button, scale: 1.05, duration: 600, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    }
  }

  // Appena tornati dall'handshake: la tacca di oggi (l'ultima) si accende e Ayo fa un saltello.
  celebrateHandshake() {
    const seg = this.segments.at(-1);
    if (seg) {
      seg.setScale(1, 0);
      this.tweens.add({ targets: seg, scaleY: 1, delay: 250, duration: 300, ease: 'Back.easeOut' });
    }
    this.time.delayedCall(300, () => this.ayo.hop());
  }

  // Avviso dei +1 persi, es. "Ayo è meno felice: -1 Aura".
  announceExpired(expired) {
    const lost = expired.filter((h) => h.stat).map((h) => `-1 ${statLabel(h.stat)}`);
    const room = Math.floor((this.L.right - this.L.left - 24) / TEXT_SIZE.small);
    let message = lost.length ? `Ayo è meno felice: ${lost.join(', ')}` : 'Ayo è meno felice';
    if (message.length > room) message = `Ayo è meno felice: -${lost.length} statistiche`;
    showToast(this, message, this.L.W / 2, this.L.happyTop - 20);
  }

  // A mezzanotte cambia il giorno: la Home si ricostruisce (pulsante di nuovo attivo, felicità ricalcolata).
  watchMidnight() {
    const day = todayKey();
    this.time.addEvent({
      delay: 15000,
      loop: true,
      callback: () => {
        if (todayKey() !== day && !this.leaving) this.scene.restart();
      },
    });
  }

  createMinigameList(L) {
    pixelText(this, L.left, L.listTop, 'MINIGIOCHI', { size: TEXT_SIZE.small, color: this.labelColor ?? COLORS.ink });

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

    const buttons = [
      { label: 'Negozio', icon: 'shop', onClick: () => goTo(this, 'Shop') },
      { label: 'Guardaroba', icon: 'wardrobe', onClick: () => goTo(this, 'Wardrobe') },
      { label: 'Personaggi', icon: 'team', onClick: () => goTo(this, 'Characters') },
      { label: 'Impostazioni', icon: 'settings', onClick: () => goTo(this, 'Settings') },
    ];

    // Quattro pulsanti tutti larghi uguale. Se la scritta più lunga ("Impostazioni") non ci sta, tutte le
    // scritte si rimpiccioliscono dello stesso fattore, così restano uguali tra loro.
    const gap = 4;
    const n = buttons.length;
    const left = L.safe.left + 4;
    const right = L.W - L.safe.right - 4;
    const buttonW = evenDown(Math.floor((right - left - gap * (n - 1)) / n));
    const startX = Math.round((L.W - (buttonW * n + gap * (n - 1))) / 2);
    const y = Math.round(L.barTop + BAR_H / 2);

    const made = buttons.map(({ label, icon, onClick }, i) => new PixelButton(this, startX + buttonW / 2 + i * (buttonW + gap), y, {
      width: buttonW,
      height: BUTTON_H,
      label,
      icon: iconKey(icon),
      onClick,
    }));
    const longest = Math.max(...made.map((b) => b.labelText?.width ?? 0));
    const fit = Math.min(1, (buttonW - 6) / longest);
    if (fit < 1) made.forEach((b) => b.labelText?.setScale(fit));
  }

  comingSoon(message) {
    showToast(this, message, this.L.W / 2, this.L.barTop - 24);
  }

  update(time, delta) {
    this.background.animate(delta);
  }
}

// Le frasi di Ayo (data/quotes.json) possono contenere {nome}: il nome del giocatore nel gioco online.
// Senza nome (gioco online spento, in locale, o nome non ancora scelto) {nome} sparisce con lo spazio davanti.
function fillQuote(text) {
  const name = getPlayer()?.name;
  return name ? text.replaceAll('{nome}', name) : text.replace(/\s*\{nome\}/g, '');
}
