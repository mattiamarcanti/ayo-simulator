// Personaggi: la tua squadra (Ayo capitano più due compagni) e tutti i personaggi da sbloccare.
// I compagni scelti qui giocano con Ayo nei minigiochi di squadra (Ayo Volley).
// Un posto libero in partita lo prende un "Ayo di prova".
import { COLORS, TEXT_SIZE } from '../config.js';
import { playSfx } from '../audio/sfx.js';
import { AYO_ID, COMPANIONS, faceTexture, getCharacter, getCharacters } from '../characters.js';
import { createVolleyTextures } from '../minigames/ayoVolley/art.js';
import { VolleyPlayer } from '../minigames/ayoVolley/VolleyPlayer.js';
import { buyCharacter, getEquipped, getPoints, getTeam, ownsCharacter, setTeam } from '../save.js';
import { PixelButton } from '../ui/Button.js';
import { PointsPill } from '../ui/PointsPill.js';
import { ScrollArea } from '../ui/ScrollArea.js';
import { confirmDialog } from '../ui/dialog.js';
import { iconKey } from '../ui/icons.js';
import { getSafeArea } from '../ui/safeArea.js';
import { pixelText } from '../ui/text.js';
import { showToast } from '../ui/toast.js';
import { evenDown, hex } from '../utils.js';
import { enterScene, goTo, restartOnResize } from './nav.js';

const MARGIN = 16;
const HEADER_H = 56;
const STAGE_H = 200;
const ROW_GAP = 80; // distanza tra prima e seconda fila nella squadra
const DETAIL_H = 64;
const CAPTION_H = 24;
const CARD_H = 96;
const MIN_CARD_W = 80;
const GAP = 8;
const BUTTON_W = 96;

export class CharactersScene extends Phaser.Scene {
  constructor() {
    super('Characters');
  }

  init(data) {
    this.restore = data ?? {};
  }

  create() {
    createVolleyTextures(this);
    this.L = this.computeLayout();
    // scelta attuale: { kind: 'slot', index } (0 = Ayo, 1-2 = compagni) oppure { kind: 'character', id }
    this.selected = this.restore.selected ?? { kind: 'slot', index: 1 };
    this.players = [];

    this.drawStage();
    this.createHeader();
    this.drawPanel();
    this.detail = this.add.container(0, 0);
    this.caption = pixelText(this, this.L.left, this.L.gridTop - CAPTION_H + 4, 'TUTTI I PERSONAGGI', {
      size: TEXT_SIZE.small,
      color: COLORS.gold,
    });
    this.scroll = new ScrollArea(this, this.L.gridLeft, this.L.gridTop, this.L.gridW, this.L.gridH);
    this.emptyText = pixelText(this, this.L.W / 2, this.L.gridTop + 24, '', {
      size: TEXT_SIZE.small,
      color: COLORS.mist,
      align: 'center',
      wrapWidth: this.L.right - this.L.left - 16,
    }).setOrigin(0.5, 0);

    this.refresh();
    restartOnResize(this, () => ({ selected: this.selected }));
    enterScene(this);
  }

  computeLayout() {
    const W = this.scale.width;
    const H = this.scale.height;
    const safe = getSafeArea();
    const left = safe.left + MARGIN;
    const right = W - safe.right - MARGIN;
    const headerBottom = safe.top + HEADER_H;
    const stageBottom = headerBottom + STAGE_H;
    const detailTop = stageBottom + GAP;
    const gridTop = detailTop + DETAIL_H + GAP + CAPTION_H;
    const bottom = H - safe.bottom - 12;
    const width = right - left;
    const cols = Math.max(3, Math.floor((width + GAP) / (MIN_CARD_W + GAP)));
    const cardW = evenDown((width - GAP * (cols - 1)) / cols);
    const gridW = cols * cardW + GAP * (cols - 1);
    const gridLeft = left + Math.floor((width - gridW) / 2);
    const S = 1; // come in partita: giocatori piccoli, si vede tutta la squadra
    return {
      W, H, safe, left, right, headerBottom, stageBottom, detailTop, gridTop, S,
      rowY: [headerBottom + 84, headerBottom + 84 + ROW_GAP],
      gridLeft, gridW, gridH: Math.max(CARD_H, bottom - gridTop), cols, cardW,
    };
  }

  // ------------------------------------------------------------------ squadra

  // Un pezzo di campo visto dall'alto, con la rete in cima.
  drawStage() {
    const { L } = this;
    const g = this.add.graphics();
    const top = L.headerBottom;
    const h = L.stageBottom - top;
    g.fillStyle(hex('#c47a3a')).fillRect(0, top, L.W, h);
    g.fillStyle(hex('#9a5a28'));
    for (let y = top + 5; y < L.stageBottom; y += 6) g.fillRect(0, y, L.W, 1);
    const left = L.left + 4;
    const w = L.right - L.left - 8;
    g.fillStyle(hex('#2f6fd6')).fillRect(left, top + 10, w, h - 10);
    g.fillStyle(hex('#2c68cc'));
    for (let y = top + 10; y < L.stageBottom; y += 16) g.fillRect(left, y, w, 8);
    g.fillStyle(hex('#f4f4f4')).fillRect(left, top + 10, w, 2).fillRect(left, top + 10, 2, h - 10).fillRect(left + w - 2, top + 10, 2, h - 10);
    // rete in alto
    g.fillStyle(0x1b1326, 0.35).fillRect(left - 6, top + 2, w + 12, 10);
    g.fillStyle(0xffffff).fillRect(left - 6, top + 1, w + 12, 2);
    g.fillStyle(0x3a3f52).fillRect(left - 10, top, 4, 14).fillRect(left + w + 6, top, 4, 14);
  }


  // In campo come in Ayo Volley: davanti il compagno 1 e Ayo, dietro il compagno 2.
  buildTeam() {
    for (const p of this.players) p.destroy();
    for (const o of this.teamUi ?? []) o.destroy();
    this.players = [];
    this.teamUi = [];
    const { L } = this;
    const team = getTeam();
    const spacing = Math.min(110, Math.floor((L.right - L.left) / 3));
    const places = [[2, 0], [0, 0], [1, 1]]; // [colonna, fila] di Ayo e dei compagni
    const slots = [
      { id: AYO_ID, face: faceTexture(this, AYO_ID, getEquipped()), name: 'AYO' },
      ...Array.from({ length: COMPANIONS }, (_, i) => {
        const c = getCharacter(team[i]);
        return c
          ? { id: c.id, face: faceTexture(this, c.id), name: c.name.toUpperCase() }
          : { id: null, face: faceTexture(this, null), name: 'LIBERO' };
      }),
    ];
    slots.forEach((slot, i) => {
      const [col, row] = places[i];
      const x = Math.round(L.W / 2 + (col - 1) * spacing);
      const y = L.rowY[row];
      const p = new VolleyPlayer(this, { kit: 'home', face: slot.face, facing: col === 2 ? -1 : 1, scale: L.S, x, y, name: slot.name });
      p.anim.t = i * 0.3;
      if (!slot.id) {
        p.setAlpha(0.3);
        p.head.setTint(0x000000);
      }
      p.render();
      this.players.push(p);
      const selected = this.selected.kind === 'slot' && this.selected.index === i;
      const label = pixelText(this, x, y + 6, slot.name, { size: TEXT_SIZE.small, color: selected ? COLORS.gold : COLORS.white })
        .setOrigin(0.5, 0).setDepth(200);
      label.setShadow(1, 1, COLORS.ink, 0, false, true);
      this.teamUi.push(label);
      if (!slot.id) this.teamUi.push(pixelText(this, x, y - 32, '?', { size: TEXT_SIZE.normal, color: COLORS.mist }).setOrigin(0.5).setDepth(200));
      if (selected) {
        const ring = this.add.ellipse(x, y, 30, 10).setStrokeStyle(2, hex(COLORS.gold)).setDepth(3);
        this.tweens.add({ targets: ring, alpha: 0.35, duration: 450, yoyo: true, repeat: -1 });
        this.teamUi.push(ring);
      }
      const zone = this.add.zone(x, y + 16, 44, 80).setOrigin(0.5, 1).setInteractive({ useHandCursor: true }).setDepth(300);
      zone.on('pointerdown', () => this.select({ kind: 'slot', index: i }));
      this.teamUi.push(zone);
    });
  }


  // ------------------------------------------------------------------ elenco dei personaggi

  buildGrid() {
    const { L } = this;
    this.scroll.clear();
    const list = getCharacters();
    const team = getTeam();
    list.forEach((c, i) => {
      const col = i % L.cols;
      const row = Math.floor(i / L.cols);
      const owned = ownsCharacter(c.id);
      const card = new PixelButton(this, col * (L.cardW + GAP) + L.cardW / 2, row * (CARD_H + GAP) + CARD_H / 2, {
        width: L.cardW,
        height: CARD_H,
        onClick: (pointer) => {
          if (this.scroll.contains(pointer)) this.select({ kind: 'character', id: c.id });
        },
      });
      const face = new Phaser.GameObjects.Image(this, 0, -12, faceTexture(this, c.id)).setScale(2);
      if (!owned) face.setTint(0x333344);
      const name = pixelText(this, 0, 28, c.name, { size: TEXT_SIZE.small, add: false }).setOrigin(0.5);
      if (name.width > L.cardW - 8) name.setText(`${c.name.slice(0, Math.floor((L.cardW - 8) / 8) - 1)}.`);
      card.content.add([face, name]);
      if (team.includes(c.id)) {
        card.content.add(new Phaser.GameObjects.Image(this, L.cardW / 2 - 6, -CARD_H / 2 + 8, iconKey('check')).setOrigin(1, 0).setScale(2));
      }
      if (this.selected.kind === 'character' && this.selected.id === c.id) card.setHighlighted(true);
      this.scroll.add(card);
    });
    const rows = Math.ceil(list.length / L.cols);
    this.scroll.setContentHeight(rows ? rows * (CARD_H + GAP) - GAP : 0);
    this.emptyText.setText(list.length ? '' : 'Ancora nessun personaggio.\nPresto arriveranno nuovi compagni da sbloccare!');
  }

  // ------------------------------------------------------------------ dettagli

  select(selection) {
    this.selected = selection;
    if (selection.kind === 'slot' && selection.index > 0) this.lastSlot = selection.index;
    playSfx('tick');
    this.refresh();
  }

  refresh() {
    this.buildTeam();
    this.buildGrid();
    this.refreshDetail();
  }

  refreshDetail() {
    this.detail.removeAll(true);
    const { L } = this;
    const g = new Phaser.GameObjects.Graphics(this);
    g.fillStyle(hex(COLORS.slate)).fillRoundedRect(L.left, L.detailTop, L.right - L.left, DETAIL_H, 8);
    this.detail.add(g);
    const team = getTeam();
    const sel = this.selected;

    if (sel.kind === 'slot') {
      if (sel.index === 0) {
        this.detailText('AYO', ['Il capitano: gioca sempre.', 'Vestilo nel Guardaroba!']);
        return;
      }
      const c = getCharacter(team[sel.index - 1]);
      if (!c) {
        this.detailText(`COMPAGNO ${sel.index}: LIBERO`, ['Scegli un personaggio qui sotto.', 'Intanto gioca un Ayo di prova.']);
        return;
      }
      this.detailText(c.name, [c.description ?? `Compagno ${sel.index}`, { text: 'In squadra', color: COLORS.grassLight }], BUTTON_W);
      this.detailButton('Togli', () => this.setSlot(sel.index, null));
      return;
    }

    const c = getCharacter(sel.id);
    if (!c) {
      this.selected = { kind: 'slot', index: 1 };
      this.refreshDetail();
      return;
    }
    if (!ownsCharacter(c.id)) {
      const price = Number.isFinite(c.price) ? c.price : null;
      this.detailText(c.name, [c.description, price === null ? 'Presto disponibile' : `Si sblocca con ${price} punti`], price === null ? 0 : BUTTON_W);
      if (price !== null) this.detailButton(`${price}`, () => this.buy(c), { icon: 'coin' });
      return;
    }
    const index = team.indexOf(c.id);
    if (index >= 0) {
      this.detailText(c.name, [c.description, { text: `In squadra (compagno ${index + 1})`, color: COLORS.grassLight }], BUTTON_W);
      this.detailButton('Togli', () => this.setSlot(index + 1, null));
    } else {
      this.detailText(c.name, [c.description, 'Sbloccato'], BUTTON_W);
      this.detailButton('In squadra', () => this.addToTeam(c.id));
    }
  }

  detailText(title, lines, reserve = 0) {
    const { L } = this;
    const x = L.left + 12;
    const maxW = L.right - L.left - 24 - reserve;
    const titleText = pixelText(this, x, L.detailTop + 12, title, { size: TEXT_SIZE.normal, add: false });
    if (titleText.width > maxW) titleText.setFontSize(TEXT_SIZE.small);
    this.detail.add(titleText);
    let y = L.detailTop + 34;
    for (const line of lines.filter(Boolean)) {
      const parts = typeof line === 'string' ? { text: line } : line;
      const text = pixelText(this, x, y, parts.text, { size: TEXT_SIZE.small, color: parts.color ?? COLORS.mist, add: false });
      if (text.width > maxW) text.setText(`${parts.text.slice(0, Math.floor(maxW / 8) - 1)}.`);
      this.detail.add(text);
      y += 14;
    }
  }

  detailButton(label, onClick, { icon = null } = {}) {
    const { L } = this;
    const button = new PixelButton(this, L.right - 8 - BUTTON_W / 2, L.detailTop + DETAIL_H / 2, {
      width: BUTTON_W,
      height: 44,
      label,
      icon: icon ? iconKey(icon) : null,
      iconScale: 1,
      face: COLORS.grass,
      faceLight: COLORS.grassLight,
      textColor: COLORS.ink,
      onClick,
    });
    this.detail.add(button);
  }

  // ------------------------------------------------------------------ azioni

  setSlot(index, id) {
    const team = getTeam();
    const next = Array.from({ length: COMPANIONS }, (_, i) => team[i] ?? null);
    for (let i = 0; i < next.length; i++) if (id && next[i] === id) next[i] = null;
    next[index - 1] = id;
    setTeam(next.filter(Boolean));
    this.refresh();
  }

  // Va nel posto scelto se è un compagno, altrimenti nel primo libero (o al posto del primo).
  addToTeam(id) {
    const team = getTeam();
    let index = this.lastSlot ?? null;
    if (!index || team[index - 1]) index = team.length < COMPANIONS ? team.length + 1 : 1;
    this.setSlot(index, id);
    this.selected = { kind: 'slot', index: getTeam().indexOf(id) + 1 };
    playSfx('powerup');
    this.refresh();
  }

  buy(c) {
    confirmDialog(this, {
      message: `Sbloccare ${c.name} per ${c.price} punti?`,
      confirmLabel: 'Sblocca',
      onConfirm: () => {
        const result = buyCharacter(c.id);
        if (result.ok) {
          playSfx('coin');
          this.pill.setPoints(getPoints());
          this.refresh();
        } else if (result.reason === 'points') {
          showToast(this, 'Non hai abbastanza punti', this.L.W / 2, this.L.detailTop - 20);
        }
      },
    });
  }

  // ------------------------------------------------------------------ cornice

  createHeader() {
    const { L } = this;
    const g = this.add.graphics().setDepth(10);
    g.fillStyle(hex(COLORS.ink)).fillRect(0, 0, L.W, L.headerBottom);
    g.fillStyle(hex(COLORS.slate)).fillRect(0, L.headerBottom, L.W, 2);
    const midY = L.safe.top + HEADER_H / 2;
    new PixelButton(this, L.left + 22, midY, { width: 44, height: 44, icon: iconKey('back'), onClick: () => goTo(this, 'Home') }).setDepth(11);
    pixelText(this, L.left + 56, midY, 'Personaggi').setOrigin(0, 0.5).setDepth(11);
    this.pill = new PointsPill(this, L.right, midY, getPoints()).setDepth(11);
  }

  drawPanel() {
    const { L } = this;
    const g = this.add.graphics();
    g.fillStyle(hex(COLORS.ink)).fillRect(0, L.stageBottom, L.W, L.H - L.stageBottom);
    g.fillStyle(hex(COLORS.slate)).fillRect(0, L.stageBottom, L.W, 2);
  }

  update(time, delta) {
    const dt = Math.min(delta, 50) / 1000;
    for (const p of this.players) p.update(dt);
  }
}
