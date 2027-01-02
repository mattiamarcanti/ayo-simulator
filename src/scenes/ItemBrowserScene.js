import { AYO, COLORS, SLOT_INFO, TEXT_SIZE } from '../config.js';
import { AyoSprite } from '../components/AyoSprite.js';
import { createBackground } from '../backgrounds.js';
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
const CAPTION_H = 20; // nome della categoria sotto le schede
const CARD_H = 84;
const MIN_CARD_W = 72;
const GAP = 8;
const MAX_AYO_SCALE = 4;
// pulsante a destra nel riquadro dei dettagli; il testo deve lasciargli DETAIL_BUTTON_W di spazio
export const DETAIL_BUTTON_W = 88;

// Anteprima di uno sfondo: in verticale, come sul telefono, dentro una cornice. In cima c'è la barra della
// Home (livello e Ayocoins) alta PREVIEW_BAR righe, che copre lo sfondo come nella Home. In tutto si vedono
// PREVIEW_W colonne e almeno PREVIEW_ROWS righe, da PREVIEW_ABOVE righe sopra i piedi di Ayo in giù.
const PREVIEW_W = 80;
const PREVIEW_ROWS = 116;
const PREVIEW_MAX_ROWS = 140;
const PREVIEW_ABOVE = 105;
const PREVIEW_BAR = 12;
const PREVIEW_FRAME = 4;
const PREVIEW_PAD = PREVIEW_FRAME * 2 + 8; // cornice e un po' di stanza, sopra e sotto

// Base comune di Negozio e Guardaroba: Ayo in anteprima in una stanza, un riquadro con i dettagli
// dell'oggetto scelto, le schede per slot e una griglia di oggetti che scorre.
//
// Le sottoclassi definiscono:
//   title, roomColors { wall, stripe }
//   getTabs()               -> [{ id, icon?, label? }] (id = slot; il nome compare sotto le schede)
//   getEntries(tabId)       -> [{ key, slot, item|null }]
//   initialSelection(tabId, entries) -> entry | null
//   buildCard(card, entry)  aggiunge miniatura e segni alla card
//   onSelect(entry|null, byUser) cosa succede quando si sceglie un oggetto (null = nessuno)
//   isHighlighted(entry)    (facoltativo) quali card hanno il bordo dorato
//   fillDetail(panel, entry) riempie il riquadro dei dettagli (vedi detailText / detailButton)
export class ItemBrowserScene extends Phaser.Scene {
  init(data) {
    this.restore = data ?? {};
  }

  create() {
    this.L = this.computeLayout();
    this.cards = [];
    this.selected = null;

    this.stage = this.add.container(0, 0);
    this.ayo = null; // Phaser riusa la scena: niente resti della visita prima
    this.previewMask = null;
    this.stageItem = undefined;
    this.showStage(null);
    this.createAyo();
    this.createHeader();
    this.drawPanel();
    this.scroll = new ScrollArea(this, this.L.gridLeft, this.L.gridTop, this.L.gridW, this.L.gridH);
    this.tabs = this.getTabs();
    this.createTabs();
    this.caption = pixelText(this, this.L.left, this.L.tabsTop + TAB_H + 6, '', {
      size: TEXT_SIZE.small,
      color: COLORS.gold,
    });
    this.emptyText = pixelText(this, this.L.W / 2, this.L.gridTop + 32, '', {
      size: TEXT_SIZE.small,
      color: COLORS.mist,
      align: 'center',
    }).setOrigin(0.5, 0);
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
    const fixed = GAP + DETAIL_H + GAP + TAB_H + CAPTION_H;
    const minGrid = CARD_H * 2 + GAP;
    const stageMax = bottom - headerBottom - fixed - minGrid;
    const ayoScale = Phaser.Math.Clamp(
      Math.min(Math.floor((stageMax - 24) / AYO.height), Math.floor((right - left) / AYO.width)),
      1,
      MAX_AYO_SCALE,
    );
    // l'anteprima degli sfondi si ingrandisce per fattori interi: se avanza posto, la stanza si alza un po'
    const previewScale = Phaser.Math.Clamp(
      Math.floor(Math.min((stageMax - PREVIEW_PAD) / PREVIEW_ROWS, (right - left) / PREVIEW_W)), 1, MAX_AYO_SCALE);
    const stageH = Math.max(AYO.height * ayoScale + 24, PREVIEW_ROWS * previewScale + PREVIEW_PAD);
    const stageBottom = headerBottom + stageH;
    const ayoY = stageBottom - 6;
    const floorY = ayoY - 10 * ayoScale;

    const detailTop = stageBottom + GAP;
    const tabsTop = detailTop + DETAIL_H + GAP;
    const gridTop = tabsTop + TAB_H + CAPTION_H;

    // griglia: colonne da almeno MIN_CARD_W, centrata
    const width = right - left;
    const cols = Math.max(3, Math.floor((width + GAP) / (MIN_CARD_W + GAP)));
    const cardW = evenDown((width - GAP * (cols - 1)) / cols);
    const gridW = cols * cardW + GAP * (cols - 1);
    const gridLeft = left + Math.floor((width - gridW) / 2);

    return {
      W, H, safe, left, right, headerBottom, stageBottom, floorY, ayoScale, previewScale,
      ayoX: Math.round(W / 2), ayoY,
      detailTop, tabsTop, gridTop, gridLeft, gridW, gridH: Math.max(CARD_H, bottom - gridTop),
      cols, cardW, cardH: CARD_H,
    };
  }

  // Fondo dietro ad Ayo: la stanza del negozio/guardaroba; se `item` è uno sfondo, davanti alla stanza c'è
  // la sua anteprima in verticale, con Ayo dentro in proporzione.
  showStage(item) {
    if (this.stageItem === item) return;
    this.stageItem = item;
    this.stage.removeAll(true);
    this.stageBackground = null;
    this.drawRoom();
    if (item) this.showPreview(item);
    else this.placeAyo(this.L.ayoX, this.L.ayoY, this.L.ayoScale);
  }

  showPreview(item) {
    const { L } = this;
    const s = L.previewScale;
    const stageH = L.stageBottom - L.headerBottom;
    const rows = Math.min(PREVIEW_MAX_ROWS, Math.floor((stageH - PREVIEW_PAD) / s));
    const w = PREVIEW_W * s;
    const h = rows * s;
    const rect = { x: Math.round((L.W - w) / 2), y: L.headerBottom + Math.round((stageH - h) / 2), w, h };
    // le righe in più vanno prima sopra, poi sotto (i disegni hanno 108 righe sopra i piedi)
    const groundY = rect.y + Math.min(108, PREVIEW_ABOVE + rows - PREVIEW_ROWS) * s;

    const frame = new Phaser.GameObjects.Graphics(this);
    const f = PREVIEW_FRAME;
    frame.fillStyle(hex(COLORS.ink), 0.35);
    frame.fillRoundedRect(rect.x - f + 4, rect.y - f + 4, w + f * 2, h + f * 2, 6);
    frame.fillStyle(hex(COLORS.ink));
    frame.fillRoundedRect(rect.x - f, rect.y - f, w + f * 2, h + f * 2, 6);
    frame.lineStyle(2, hex(COLORS.mist));
    frame.strokeRoundedRect(rect.x - f, rect.y - f, w + f * 2, h + f * 2, 6);

    // lo sfondo comincia sotto la barra, come nella Home
    const bar = PREVIEW_BAR * s;
    this.stageBackground = createBackground(this, item, { ...rect, y: rect.y + bar, h: h - bar }, groundY);
    // le nuvole del cielo non devono uscire dalla cornice
    this.previewMask ??= new Phaser.GameObjects.Graphics(this);
    this.previewMask.clear().fillStyle(0xffffff).fillRect(rect.x, rect.y, w, h);
    this.stageBackground.setMask(this.previewMask.createGeometryMask());
    this.stage.add([frame, this.stageBackground, this.previewBar(rect, s)]);
    this.placeAyo(Math.round(L.W / 2), groundY + 8 * s, s);
  }

  // La barra in cima alla Home in piccolo: livello, titolo, barra dell'aura e Ayocoins.
  previewBar(rect, s) {
    const g = new Phaser.GameObjects.Graphics(this);
    const box = (color, x, y, w, h) => g.fillStyle(hex(color)).fillRect(rect.x + x * s, rect.y + y * s, w * s, h * s);
    box(COLORS.ink, 0, 0, PREVIEW_W, PREVIEW_BAR);
    box(COLORS.slate, 0, PREVIEW_BAR - 0.5, PREVIEW_W, 0.5);
    box(COLORS.purple, 3, 3, 7, 6);
    box(COLORS.white, 6, 4, 1, 4);
    box(COLORS.white, 12, 3, 20, 2);
    box(COLORS.slate, 12, 7, 28, 2);
    box(COLORS.purple, 12, 7, 11, 2);
    box(COLORS.slate, 61, 3, 16, 6);
    box(COLORS.gold, 63, 4, 4, 4);
    box(COLORS.white, 69, 5, 6, 2);
    return g;
  }

  // Ayo (con la sua ombra) nel punto e alla scala dati.
  placeAyo(x, y, scale) {
    if (!this.ayo) return;
    this.ayo.stopHop();
    this.ayo.setPosition(x, y).setScale(scale);
    this.ayoShadow.setPosition(x, y - 3 * scale).setScale(scale);
  }

  drawRoom() {
    const { L } = this;
    const { wall, stripe } = this.roomColors;
    const g = new Phaser.GameObjects.Graphics(this);
    this.stage.add(g);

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
    this.ayoShadow = this.add.ellipse(L.ayoX, L.ayoY - 3 * s, 36, 6, hex(COLORS.ink), 0.25).setScale(s);
    this.ayo = new AyoSprite(this, L.ayoX, L.ayoY, getEquipped(), { scale: s, petShadow: [COLORS.ink, 0.25] }).startIdle();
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
    // con tante schede si stringono gli spazi e, se non bastasse, le schede usano anche i margini (fino a
    // 8 px dal bordo) e scendono un poco sotto i 44 px (con 9 schede: 38 su uno schermo largo 390, 36 su 360)
    const fits = (width) => 44 * n + 4 * (n - 1) <= width;
    const avail = fits(L.right - L.left) ? L.right - L.left : L.W - L.safe.left - L.safe.right - 16;
    const gap = (avail - 44 * n) / (n - 1) >= GAP ? GAP : Phaser.Math.Clamp(Math.floor((avail - 44 * n) / (n - 1)), 2, 4);
    const tabW = Phaser.Math.Clamp(evenDown((avail - gap * (n - 1)) / n), 32, 88);
    const total = n * tabW + gap * (n - 1);
    const x0 = Math.round((L.W - total) / 2);
    const y = L.tabsTop + TAB_H / 2;

    this.tabButtons = new Map();
    this.tabs.forEach((tab, i) => {
      const button = new PixelButton(this, x0 + tabW / 2 + i * (tabW + gap), y, {
        width: tabW,
        minWidth: 32,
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

    const tab = this.tabs.find((t) => t.id === tabId);
    this.caption.setText(tab?.label ?? SLOT_INFO[tabId]?.label ?? '');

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
    this.emptyText.setText(entries.length ? '' : 'Ancora niente qui.\nPresto nuovi arrivi!');
  }

  selectEntry(entry, byUser) {
    this.selected = entry;
    const card = this.cards.find((c) => c.entry === entry);
    if (card) this.scroll.scrollIntoView(card.row * (this.L.cardH + GAP), this.L.cardH);
    // nella scheda degli sfondi si vede l'anteprima dello sfondo scelto (prima di onSelect, che fa saltare Ayo)
    this.showStage(entry?.slot === 'background' ? entry.item : null);
    this.onSelect(entry, byUser);
    this.updateHighlights();
    this.refreshDetail();
  }

  update(time, delta) {
    this.stageBackground?.animate(delta);
  }

  // Ricostruisce le card (es. dopo un acquisto) mantenendo selezione e scorrimento.
  refreshCards() {
    const scroll = this.scroll.scrollY;
    const key = this.selected?.key;
    const entries = this.getEntries(this.tab);
    this.buildGrid(entries);
    this.scroll.setScroll(scroll);
    this.selected = entries.find((e) => e.key === key) ?? null;
    this.updateHighlights();
  }

  // Bordo dorato sulle card evidenziate (di base: solo quella scelta).
  isHighlighted(entry) {
    return entry === this.selected;
  }

  updateHighlights() {
    for (const card of this.cards) card.setHighlighted(this.isHighlighted(card.entry));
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
  // Una riga può andare a capo con `wrap: true`; `compact` stringe le righe per farne stare tre sotto il titolo.
  detailText(title, lines = [], { reserve = 0, titleColor = COLORS.white, compact = false } = {}) {
    const { L } = this;
    const x = L.left + 12;
    const maxW = L.right - L.left - 24 - reserve;
    const titleText = pixelText(this, x, L.detailTop + 12, title, { size: TEXT_SIZE.normal, color: titleColor, add: false });
    if (titleText.width > maxW) titleText.setFontSize(TEXT_SIZE.small);
    this.detail.add(titleText);

    let y = L.detailTop + (compact ? 28 : 36);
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
        wrapWidth: parts.wrap ? maxW - (lineX - x) : null,
        maxWidth: maxW - (lineX - x),
        lineSpacing: compact ? 4 : TEXT_SIZE.small / 2,
        add: false,
      });
      this.detail.add(text);
      y += compact ? text.height + 4 : Math.max(14, text.height + 4);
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
    // va a capo se non ci sta (es. "Non è possibile indossare Occhiali veloci con l'outfit Pallavolo")
    showToast(this, message, this.L.W / 2, this.L.detailTop - 24, { maxWidth: this.L.right - this.L.left });
  }

  // Spunta verde nell'angolo in alto a destra della card (a sinistra se a destra c'è la striscia "NUOVO").
  addCheck(card, left = false) {
    const face = this.cardFace(card);
    const x = (face.w / 2 - 6) * (left ? -1 : 1);
    card.content.add(
      new Phaser.GameObjects.Image(this, x, face.top + 6, iconKey('check')).setOrigin(left ? 0 : 1, 0).setScale(2),
    );
  }
}
