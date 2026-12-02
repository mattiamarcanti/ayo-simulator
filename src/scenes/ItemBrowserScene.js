import { AYO, COLORS, TEXT_SIZE } from '../config.js';
import { AyoSprite } from '../components/AyoSprite.js';
import { getEquipped } from '../save.js';
import { PixelButton } from '../ui/Button.js';
import { ScrollArea } from '../ui/ScrollArea.js';
import { iconKey } from '../ui/icons.js';
import { getSafeArea } from '../ui/safeArea.js';
import { pixelText } from '../ui/text.js';
import { showToast } from '../ui/toast.js';
import { evenDown, hex } from '../utils.js';
import { enterScene, goTo, restartOnResize } from './nav.js';

const MARGIN = 16;
const HEADER_H = 56;
const DETAIL_H = 64;
const TAB_H = 48;
const CARD_H = 84;
const MIN_CARD_W = 72;
const GAP = 8;
const MAX_AYO_SCALE = 4;
// pulsante a destra nel riquadro dei dettagli; il testo deve lasciargli DETAIL_BUTTON_W di spazio
export const DETAIL_BUTTON_W = 88;

// Base comune di Negozio e Guardaroba: Ayo in anteprima in una stanza, un riquadro con i dettagli
// dell'oggetto scelto, le schede per slot e una griglia di oggetti che scorre.
//
// Le sottoclassi definiscono:
//   title, roomColors { wall, stripe }
//   getTabs()               -> [{ id, icon?, label? }]
//   getEntries(tabId)       -> [{ key, slot, item|null }]
//   initialSelection(tabId, entries) -> entry | null
//   buildCard(card, entry)  aggiunge miniatura e segni alla card
//   onSelect(entry|null, byUser) cosa succede quando si sceglie un oggetto (null = nessuno)
//   fillDetail(panel, entry) riempie il riquadro dei dettagli (vedi detailText / detailButton)
export class ItemBrowserScene extends Phaser.Scene {
  init(data) {
    this.restore = data ?? {};
  }

  create() {
    this.L = this.computeLayout();
    this.cards = [];
    this.selected = null;

    this.drawRoom();
    this.createAyo();
    this.createHeader();
    this.drawPanel();
    this.scroll = new ScrollArea(this, this.L.gridLeft, this.L.gridTop, this.L.gridW, this.L.gridH);
    this.tabs = this.getTabs();
    this.createTabs();
    this.detail = this.add.container(0, 0);

    const tab = this.tabs.find((t) => t.id === this.restore.tab) ?? this.tabs[0];
    this.selectTab(tab.id, this.restore.selectedKey);

    restartOnResize(this, () => ({ tab: this.tab, selectedKey: this.selected?.key }));
    enterScene(this);
  }

  computeLayout() {
    const W = this.scale.width;
    const H = this.scale.height;
    const safe = getSafeArea();
    const left = safe.left + MARGIN;
    const right = W - safe.right - MARGIN;
    const headerBottom = safe.top + HEADER_H;
    const bottom = H - safe.bottom - 12;

    // Ayo prende il fattore intero più grande lasciando almeno due file di oggetti.
    const fixed = GAP + DETAIL_H + GAP + TAB_H + GAP;
    const minGrid = CARD_H * 2 + GAP;
    const stageMax = bottom - headerBottom - fixed - minGrid;
    const ayoScale = Phaser.Math.Clamp(
      Math.min(Math.floor((stageMax - 24) / AYO.height), Math.floor((right - left) / AYO.width)),
      1,
      MAX_AYO_SCALE,
    );
    const stageBottom = headerBottom + AYO.height * ayoScale + 24;
    const ayoY = stageBottom - 6;
    const floorY = ayoY - 10 * ayoScale;

    const detailTop = stageBottom + GAP;
    const tabsTop = detailTop + DETAIL_H + GAP;
    const gridTop = tabsTop + TAB_H + GAP;

    // griglia: colonne da almeno MIN_CARD_W, centrata
    const width = right - left;
    const cols = Math.max(3, Math.floor((width + GAP) / (MIN_CARD_W + GAP)));
    const cardW = evenDown((width - GAP * (cols - 1)) / cols);
    const gridW = cols * cardW + GAP * (cols - 1);
    const gridLeft = left + Math.floor((width - gridW) / 2);

    return {
      W, H, safe, left, right, headerBottom, stageBottom, floorY, ayoScale,
      ayoX: Math.round(W / 2), ayoY,
      detailTop, tabsTop, gridTop, gridLeft, gridW, gridH: Math.max(CARD_H, bottom - gridTop),
      cols, cardW, cardH: CARD_H,
    };
  }

  drawRoom() {
    const { L } = this;
    const { wall, stripe } = this.roomColors;
    const g = this.add.graphics();

    // carta da parati a righe
    g.fillStyle(hex(wall));
    g.fillRect(0, L.headerBottom, L.W, L.floorY - L.headerBottom);
    g.fillStyle(hex(stripe));
    for (let x = 8; x < L.W; x += 24) g.fillRect(x, L.headerBottom, 8, L.floorY - L.headerBottom);

    // battiscopa e pavimento a listelli
    g.fillStyle(hex(COLORS.ink));
    g.fillRect(0, L.floorY - 4, L.W, 4);
    g.fillStyle(hex(COLORS.slateLight));
    g.fillRect(0, L.floorY, L.W, L.stageBottom - L.floorY);
    g.fillStyle(hex(COLORS.mist));
    g.fillRect(0, L.floorY, L.W, 2);
    g.fillStyle(hex(COLORS.slate));
    for (let y = L.floorY + 10; y < L.stageBottom; y += 10) g.fillRect(0, y, L.W, 2);
  }

  createAyo() {
    const { L } = this;
    const s = L.ayoScale;
    this.add.ellipse(L.ayoX, L.ayoY - 3 * s, 36 * s, 6 * s, hex(COLORS.ink), 0.25);
    this.ayo = new AyoSprite(this, L.ayoX, L.ayoY, getEquipped(), { scale: s }).startIdle();
  }

  createHeader() {
    const { L } = this;
    const g = this.add.graphics();
    g.fillStyle(hex(COLORS.ink));
    g.fillRect(0, 0, L.W, L.headerBottom);
    g.fillStyle(hex(COLORS.slate));
    g.fillRect(0, L.headerBottom, L.W, 2);

    const midY = L.safe.top + HEADER_H / 2;
    new PixelButton(this, L.left + 22, midY, {
      width: 44,
      height: 44,
      icon: iconKey('back'),
      onClick: () => goTo(this, 'Home'),
    });
    pixelText(this, L.left + 44 + 12, midY, this.title, { size: TEXT_SIZE.normal }).setOrigin(0, 0.5);
    this.headerMidY = midY;
  }

  // Fondo scuro sotto la stanza, fino in fondo allo schermo (anche sotto la barra Home).
  drawPanel() {
    const { L } = this;
    const g = this.add.graphics();
    g.fillStyle(hex(COLORS.ink));
    g.fillRect(0, L.stageBottom, L.W, L.H - L.stageBottom);
    g.fillStyle(hex(COLORS.slate));
    g.fillRect(0, L.stageBottom, L.W, 2);
  }

  createTabs() {
    const { L } = this;
    const n = this.tabs.length;
    const tabW = evenDown(Math.min(88, (L.right - L.left - GAP * (n - 1)) / n));
    const total = n * tabW + GAP * (n - 1);
    const x0 = Math.round((L.W - total) / 2);
    const y = L.tabsTop + TAB_H / 2;

    this.tabButtons = new Map();
    this.tabs.forEach((tab, i) => {
      const button = new PixelButton(this, x0 + tabW / 2 + i * (tabW + GAP), y, {
        width: tabW,
        height: TAB_H,
        icon: tab.icon ? iconKey(tab.icon) : null,
        label: tab.icon ? null : tab.label,
        onClick: () => this.selectTab(tab.id),
      });
      this.tabButtons.set(tab.id, button);
    });
  }

  // Cambiando scheda si tiene l'oggetto scelto, se c'è anche nella nuova.
  selectTab(tabId, selectedKey = this.selected?.key) {
    this.tab = tabId;
    for (const [id, button] of this.tabButtons) button.setHighlighted(id === tabId);

    const entries = this.getEntries(tabId);
    this.buildGrid(entries);
    const entry = entries.find((e) => e.key === selectedKey) ?? this.initialSelection(tabId, entries);
    this.selectEntry(entry ?? null, false);
  }

  buildGrid(entries) {
    const { L } = this;
    this.scroll.clear();
    this.cards = entries.map((entry, i) => {
      const col = i % L.cols;
      const row = Math.floor(i / L.cols);
      const card = new PixelButton(this, col * (L.cardW + GAP) + L.cardW / 2, row * (L.cardH + GAP) + L.cardH / 2, {
        width: L.cardW,
        height: L.cardH,
        onClick: (pointer) => {
          if (this.scroll.contains(pointer)) this.selectEntry(entry, true);
        },
      });
      card.entry = entry;
      card.row = row;
      this.buildCard(card, entry);
      this.scroll.add(card);
      return card;
    });
    const rows = Math.ceil(entries.length / L.cols);
    this.scroll.setContentHeight(rows ? rows * (L.cardH + GAP) - GAP : 0);
  }

  selectEntry(entry, byUser) {
    this.selected = entry;
    for (const card of this.cards) {
      const active = card.entry === entry;
      card.setHighlighted(active);
      if (active) this.scroll.scrollIntoView(card.row * (this.L.cardH + GAP), this.L.cardH);
    }
    this.onSelect(entry, byUser);
    this.refreshDetail();
  }

  // Ricostruisce le card (es. dopo un acquisto) mantenendo selezione e scorrimento.
  refreshCards() {
    const scroll = this.scroll.scrollY;
    const key = this.selected?.key;
    const entries = this.getEntries(this.tab);
    this.buildGrid(entries);
    this.scroll.setScroll(scroll);
    this.selected = entries.find((e) => e.key === key) ?? null;
    for (const card of this.cards) card.setHighlighted(card.entry === this.selected);
  }

  refreshDetail() {
    this.detail.removeAll(true);
    const { L } = this;
    const g = new Phaser.GameObjects.Graphics(this);
    g.fillStyle(hex(COLORS.slate));
    g.fillRoundedRect(L.left, L.detailTop, L.right - L.left, DETAIL_H, 8);
    this.detail.add(g);
    this.fillDetail(this.selected);
  }

  // Testo nel riquadro dei dettagli: una riga principale (16 px, ridotta a 8 se non ci sta)
  // e fino a due righe piccole. `reserve` lascia spazio a destra per un pulsante.
  detailText(title, lines = [], { reserve = 0, titleColor = COLORS.white } = {}) {
    const { L } = this;
    const x = L.left + 12;
    const maxW = L.right - L.left - 24 - reserve;
    const titleText = pixelText(this, x, L.detailTop + 12, title, { size: TEXT_SIZE.normal, color: titleColor, add: false });
    if (titleText.width > maxW) titleText.setFontSize(TEXT_SIZE.small);
    this.detail.add(titleText);

    let y = L.detailTop + 36;
    for (const line of lines.filter(Boolean)) {
      const parts = typeof line === 'string' ? { text: line } : line;
      let lineX = x;
      if (parts.icon) {
        const icon = new Phaser.GameObjects.Image(this, x, y + 4, iconKey(parts.icon)).setOrigin(0, 0.5);
        this.detail.add(icon);
        lineX += icon.width + 6;
      }
      const text = pixelText(this, lineX, y, parts.text, {
        size: TEXT_SIZE.small,
        color: parts.color ?? COLORS.mist,
        add: false,
      });
      this.detail.add(text);
      y += 14;
    }
  }

  detailButton(options) {
    const { L } = this;
    const w = DETAIL_BUTTON_W;
    const button = new PixelButton(this, L.right - 8 - w / 2, L.detailTop + DETAIL_H / 2, {
      width: w,
      height: 44,
      ...options,
    });
    this.detail.add(button);
    return button;
  }

  // Area utile dentro una card, in coordinate del suo `content` (la faccia va da -h/2 a +h/2).
  cardFace(card) {
    return { w: card.w, h: card.faceHeight, top: -card.faceHeight / 2, bottom: card.faceHeight / 2 };
  }

  toast(message) {
    showToast(this, message, this.L.W / 2, this.L.detailTop - 24);
  }

  // Spunta verde nell'angolo in alto a destra della card.
  addCheck(card) {
    const face = this.cardFace(card);
    card.content.add(
      new Phaser.GameObjects.Image(this, face.w / 2 - 6, face.top + 6, iconKey('check')).setOrigin(1, 0).setScale(2),
    );
  }
}
