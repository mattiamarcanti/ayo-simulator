// Personaggi: il catalogo, come un negozio. Per ogni personaggio si vedono il nome, la descrizione,
// le statistiche (divise per minigioco, vedi STAT_GROUPS in characters.js), lo stile di guida (KART, solo
// una scritta: quello di Ayo si sceglie con le frecce) e il prezzo in monete per sbloccarlo. Nella scheda
// BATTLE del riquadro ci sono statistiche, attacco e Super di Ayo Battle.
// Ayo c'è sempre ed è già sbloccato. Le squadre si formano poi nei minigiochi (es. Ayo Volley).
import { COLORS, TEXT_SIZE } from '../config.js';
import { playSfx } from '../audio/sfx.js';
import {
  AYO_ID, CHARACTER_OUTFIT, STAT_GROUPS, armsLayerTexture, ayoSpecial, bodyLayerTexture, characterName, faceTexture,
  ayoGroupBonus, characterDriving, getCharacter, getCharacters, headLayerTexture, statValues, unlockLevel,
} from '../characters.js';
import { AyoSprite } from '../components/AyoSprite.js';
import { getItems } from '../catalog.js';
import {
  buyCharacter, canPlayCharacter, cycleDrivingStyle, equip, getDrivingStyle, getEquipped, getPoints, isOwned,
} from '../save.js';
import { kitFor, kitStats } from '../minigames/ayoRoyale/kits.js';
import { PixelButton } from '../ui/Button.js';
import { openCoinShop } from '../ui/coinShop.js';
import { PointsPill } from '../ui/PointsPill.js';
import { ScrollArea } from '../ui/ScrollArea.js';
import { confirmDialog } from '../ui/dialog.js';
import { iconKey } from '../ui/icons.js';
import { getSafeArea } from '../ui/safeArea.js';
import { drawStatBar } from '../ui/statBar.js';
import { pixelText } from '../ui/text.js';
import { showToast } from '../ui/toast.js';
import { evenDown, hex } from '../utils.js';
import { enterScene, goTo, restartOnResize } from './nav.js';

const MARGIN = 16;
const HEADER_H = 56;
const SHOW_H = 300; // riquadro del personaggio scelto (statistiche, poi KART con lo stile di guida); almeno:
                    // con le descrizioni lunghe cresce (`showHeight`)
const AYO_DESCRIPTION = "Il protagonista del gioco. È bellissimo e tutte lo vogliono. Ha un'ottima intesa con Lello.";
const CARD_H = 96;
const MIN_CARD_W = 80;
const GAP = 8;
const BAR_W = 96;
const BONUS_W = 40; // " (+n)" accanto al valore
const LABEL_W = 96; // nome della statistica ("Schiacciata", "Effetto Wow")
const TABS = [['info', 'INFO'], ['battle', 'BATTLE']];
const TAB_H = 22;
const BODY_Y = 82; // dove comincia il contenuto della scheda, dall'alto del riquadro

export class CharactersScene extends Phaser.Scene {
  constructor() {
    super('Characters');
  }

  init(data) {
    this.selectedId = data?.selected ?? AYO_ID;
    this.tab = data?.tab ?? 'info';
  }

  create() {
    this.L = this.computeLayout();
    this.equipped = getEquipped();
    this.player = null;
    this.show = this.add.container(0, 0);
    this.createHeader();
    pixelText(this, this.L.left, this.L.gridTop - 20, 'TUTTI I PERSONAGGI', { size: TEXT_SIZE.small, color: COLORS.gold });
    this.scroll = new ScrollArea(this, this.L.gridLeft, this.L.gridTop, this.L.gridW, this.L.gridH);
    this.emptyText = pixelText(this, this.L.W / 2, this.L.gridTop + CARD_H + 24, '', {
      size: TEXT_SIZE.small,
      color: COLORS.mist,
      align: 'center',
      wrapWidth: this.L.right - this.L.left - 16,
    }).setOrigin(0.5, 0);
    this.refresh();
    restartOnResize(this, () => ({ selected: this.selectedId, tab: this.tab }));
    enterScene(this);
  }

  computeLayout() {
    const W = this.scale.width;
    const H = this.scale.height;
    const safe = getSafeArea();
    const left = safe.left + MARGIN;
    const right = W - safe.right - MARGIN;
    const headerBottom = safe.top + HEADER_H;
    const showTop = headerBottom + 10;
    const showH = this.showHeight(right - (left + 124) - 10);
    const gridTop = showTop + showH + 34;
    const bottom = H - safe.bottom - 12;
    const width = right - left;
    const cols = Math.max(3, Math.floor((width + GAP) / (MIN_CARD_W + GAP)));
    const cardW = evenDown((width - GAP * (cols - 1)) / cols);
    const gridW = cols * cardW + GAP * (cols - 1);
    return {
      W, H, safe, left, right, headerBottom, showTop, showH, gridTop, cols, cardW,
      gridLeft: left + Math.floor((width - gridW) / 2), gridW, gridH: Math.max(CARD_H, bottom - gridTop),
    };
  }

  // Altezza del riquadro del personaggio scelto: quanto basta per la descrizione più lunga, con
  // sotto le statistiche e KART (lo stile di guida; quello di Ayo con le frecce, più alto) e, per
  // chi si compra, il pulsante col prezzo in basso a destra.
  // È la stessa per tutti, così la griglia sotto non si sposta cambiando personaggio.
  showHeight(maxW) {
    const statsH = Object.values(STAT_GROUPS).reduce((h, info) => h + 16 + info.stats.length * 15 + 6, 0);
    let height = SHOW_H;
    for (const id of this.ids()) {
      const c = getCharacter(id);
      // per Ayo la descrizione più lunga tra le sue versioni (Ayo Robot, Baby Ayo hanno la loro)
      const texts = id === AYO_ID ? [AYO_DESCRIPTION, ...specialItems().map((item) => item.bio ?? '')] : [characterDescription(id)];
      const descH = Math.max(...texts.map((text) => {
        const desc = pixelText(this, 0, 0, text, { size: TEXT_SIZE.small, wrapWidth: maxW, add: false });
        const h = Math.ceil(desc.height);
        desc.destroy();
        return h;
      }));
      // fine della riga KART: scritta alta 8, le frecce di Ayo arrivano 34 sotto l'etichetta
      const info = BODY_Y + Math.max(14, descH) + 14 + statsH + 16 + (id === AYO_ID ? 34 : 8);
      const end = Math.max(info, this.battleHeight(id, maxW));
      const buyable = !canPlayCharacter(id) && Number.isFinite(c?.price);
      height = Math.max(height, end + (buyable ? 56 : 12));
    }
    return height;
  }

  battleHeight(id, maxW) {
    this.show = new Phaser.GameObjects.Container(this, 0, 0);
    const height = this.battleInfo(id, 0, BODY_Y, maxW) - 9;
    this.show.destroy();
    return height;
  }

  // Ayo e poi tutti i personaggi del catalogo.
  ids() {
    return [AYO_ID, ...getCharacters().map((c) => c.id)];
  }

  refresh() {
    this.buildGrid();
    this.buildShowcase();
  }

  // ------------------------------------------------------------------ elenco

  buildGrid() {
    const { L } = this;
    // la griglia si ricostruisce a ogni tocco: si torna allo stesso punto, non in cima
    const scrollY = this.scroll.scrollY;
    this.scroll.clear();
    const ids = this.ids();
    ids.forEach((id, i) => {
      const col = i % L.cols;
      const row = Math.floor(i / L.cols);
      const owned = canPlayCharacter(id);
      const c = getCharacter(id);
      const card = new PixelButton(this, col * (L.cardW + GAP) + L.cardW / 2, row * (CARD_H + GAP) + CARD_H / 2, {
        width: L.cardW,
        height: CARD_H,
        onClick: (pointer) => {
          if (!this.scroll.contains(pointer)) return;
          this.selectedId = id;
          playSfx('tick');
          this.refresh();
        },
      });
      const face = new Phaser.GameObjects.Image(this, 0, -14, faceTexture(this, id, id === AYO_ID ? this.equipped : null)).setScale(2);
      if (!owned) face.setTint(0x333344);
      const name = pixelText(this, 0, 24, this.shortText(characterName(id), L.cardW - 8), { size: TEXT_SIZE.small, add: false }).setOrigin(0.5);
      const parts = [face, name];
      if (!owned) {
        // in alto a destra il lucchetto: con "LV. X" per chi si sblocca salendo di livello,
        // da solo per chi si compra (il prezzo è sotto al nome)
        const level = unlockLevel(c);
        parts.push(this.lockBadge(L.cardW / 2 - 4, -CARD_H / 2 + 4, level ? `LV. ${level}` : null));
        if (!level) {
          const price = Number.isFinite(c?.price) ? `${c.price}` : '--';
          parts.push(pixelText(this, 0, 36, price, { size: TEXT_SIZE.small, color: COLORS.gold, add: false }).setOrigin(0.5));
        }
      }
      card.content.add(parts);
      card.setHighlighted(id === this.selectedId);
      this.scroll.add(card);
    });
    const rows = Math.ceil(ids.length / L.cols);
    this.scroll.setContentHeight(rows * (CARD_H + GAP) - GAP);
    this.scroll.setScroll(scrollY);
    this.emptyText.setText(ids.length > 1 ? '' : 'Altri personaggi in arrivo!\nSi sbloccano con gli Ayocoins.');
  }

  // Riquadro scuro col lucchetto (e il testo, se c'è), con l'angolo in alto a destra in (right, top).
  lockBadge(right, top, label) {
    const PAD = 3;
    const lock = new Phaser.GameObjects.Image(this, 0, 0, iconKey('lock')).setOrigin(0, 0.5).setScale(2);
    const text = label ? pixelText(this, 0, 0, label, { size: TEXT_SIZE.small, color: COLORS.gold, add: false }).setOrigin(0, 0.5) : null;
    const w = PAD + lock.displayWidth + (text ? 4 + text.width : 0) + PAD;
    const h = lock.displayHeight + 4;
    const bg = new Phaser.GameObjects.Graphics(this);
    bg.fillStyle(hex(COLORS.ink), 0.85).fillRoundedRect(-w, 0, w, h, 4);
    lock.setPosition(-w + PAD, Math.round(h / 2));
    text?.setPosition(lock.x + lock.displayWidth + 4, Math.round(h / 2) + 1);
    return new Phaser.GameObjects.Container(this, right, top, text ? [bg, lock, text] : [bg, lock]);
  }

  // ------------------------------------------------------------------ personaggio scelto

  buildShowcase() {
    const { L } = this;
    this.show.removeAll(true);
    this.player?.destroy();
    const id = this.selectedId;
    const c = getCharacter(id);
    const owned = canPlayCharacter(id);
    const top = L.showTop;

    const g = new Phaser.GameObjects.Graphics(this);
    g.fillStyle(hex(COLORS.slate)).fillRoundedRect(L.left, top, L.right - L.left, L.showH, 8);
    // un pezzo di campo sotto al personaggio
    g.fillStyle(hex('#2f6fd6')).fillRoundedRect(L.left + 8, top + 8, 104, L.showH - 16, 6);
    g.fillStyle(hex('#2c68cc'));
    for (let y = top + 12; y < top + L.showH - 12; y += 16) g.fillRect(L.left + 8, y, 104, 8);
    g.fillStyle(hex('#f4f4f4')).fillRect(L.left + 8, top + L.showH - 48, 104, 2);
    this.show.add(g);

    // il personaggio in piedi (grande se c'è posto): Ayo vestito come nel guardaroba, gli altri con la
    // loro testa, maglietta bianca, cargo neri e scarpe nere (CHARACTER_OUTFIT), o il loro corpo intero
    // se ce l'hanno (le ragazze: "torso" e "legs" nel catalogo)
    const S = L.W >= 360 ? 2 : 1;
    this.player = id === AYO_ID
      ? new AyoSprite(this, L.left + 60, top + L.showH - 14, this.equipped, { scale: S })
      : new AyoSprite(this, L.left + 60, top + L.showH - 14, CHARACTER_OUTFIT, {
        scale: S,
        head: headLayerTexture(this, id),
        arms: armsLayerTexture(this, id),
        body: bodyLayerTexture(this, id),
      });
    // anche se è bloccato si vede normale (scura resta solo la faccia nella card)
    this.player.startIdle();

    // nome, stato, descrizione
    const x = L.left + 124;
    const maxW = L.right - x - 10;
    // con almeno una versione speciale (Ayo Robot, Baby Ayo) il nome di Ayo sta tra due frecce: si passa
    // da un Ayo all'altro, ed è quello che si vede ovunque (si indossa come nella scheda SPECIALI)
    const versions = id === AYO_ID ? ayoVersions() : [];
    const name = pixelText(this, x, top + 12, characterName(id), { size: TEXT_SIZE.normal, add: false });
    if (versions.length > 1) {
      this.versionPicker(name, x, top + 16, maxW, versions);
    } else if (name.width > maxW) name.setFontSize(TEXT_SIZE.small);
    // dalla scritta più lunga alla più corta: la prima che sta nel riquadro (con un prezzo alto,
    // es. 1000000, "Si sblocca con 1000000 Ayocoins" esce dalla card sugli schermi stretti)
    let status = ['Sbloccato'];
    let statusColor = COLORS.grassLight;
    if (!owned) {
      const level = unlockLevel(c);
      if (level) status = [`Si sblocca al livello ${level}`, `Sblocco al livello ${level}`, `Livello ${level}`];
      else if (Number.isFinite(c?.price)) status = [`Si sblocca con ${c.price} Ayocoins`, `Sblocca con ${c.price} Ayocoins`, `${c.price} Ayocoins`];
      else status = ['Presto disponibile'];
      statusColor = COLORS.gold;
    }
    const statusText = pixelText(this, x, top + 34, status[0], { size: TEXT_SIZE.small, color: statusColor, add: false });
    for (const text of status.slice(1)) {
      if (statusText.width <= maxW) break;
      statusText.setText(text);
    }
    this.show.add([name, statusText]);
    this.tabRow(x, top + 50, maxW);
    if (this.tab === 'battle') this.battleInfo(id, x, top + BODY_Y, maxW);
    else this.characterInfo(id, x, top + BODY_Y, maxW);
    this.buyButton(c, owned);
  }

  // Scheda INFO: descrizione, statistiche per minigioco, stile di guida.
  characterInfo(id, x, y, maxW) {
    const desc = pixelText(this, x, y, characterDescription(id), { size: TEXT_SIZE.small, color: COLORS.mist, wrapWidth: maxW, add: false });
    this.show.add(desc);

    // statistiche per minigioco
    y += Math.max(14, Math.ceil(desc.height)) + 14;
    // con i punti in più di Ayo, accanto al valore c'è "(+n)": le barre si accorciano tutte uguali
    const bonuses = Object.fromEntries(Object.keys(STAT_GROUPS).map((group) => [group, id === AYO_ID ? ayoGroupBonus(group) : {}]));
    const extraW = Object.values(bonuses).some((b) => Object.keys(b).length) ? BONUS_W : 0;
    for (const [group, info] of Object.entries(STAT_GROUPS)) {
      this.show.add(pixelText(this, x, y, info.label, { size: TEXT_SIZE.small, color: COLORS.gold, add: false }));
      y += 16;
      const values = statValues(id, group);
      for (const [key, label] of info.stats) {
        y = this.statBar(x, y, label, values[key], maxW - extraW, bonuses[group][key] ?? 0);
      }
      y += 6;
    }

    // KART: lo stile di guida, solo una scritta che non cambia niente nel gioco. Quello di Ayo si
    // sceglie con le frecce (DRIVING_STYLES), quello degli altri è nel catalogo ("driving").
    this.show.add(pixelText(this, x, y, 'KART', { size: TEXT_SIZE.small, color: COLORS.gold, add: false }));
    y += 16;
    if (id === AYO_ID) {
      this.show.add(pixelText(this, x, y, 'Stile di guida', { size: TEXT_SIZE.small, add: false }));
      this.drivingPicker(x, y + 24, maxW);
    } else {
      const value = characterDriving(id);
      // sugli schermi stretti l'etichetta si accorcia
      const label = 'Stile di guida'.length * TEXT_SIZE.small + 8 + value.length * TEXT_SIZE.small <= maxW ? 'Stile di guida' : 'Guida';
      const labelText = pixelText(this, x, y, label, { size: TEXT_SIZE.small, add: false });
      this.show.add([
        labelText,
        pixelText(this, x + labelText.width + 8, y, value, { size: TEXT_SIZE.small, color: COLORS.mist, add: false }),
      ]);
    }
  }

  // Chi si compra ha il pulsante col prezzo in basso a destra.
  buyButton(c, owned) {
    const { L } = this;
    if (!owned && Number.isFinite(c?.price)) {
      this.show.add(new PixelButton(this, L.right - 58, L.showTop + L.showH - 30, {
        width: 100,
        height: 44,
        label: `${c.price}`,
        icon: iconKey('coin'),
        iconScale: 1,
        face: COLORS.grass,
        faceLight: COLORS.grassLight,
        textColor: COLORS.ink,
        onClick: () => this.buy(c),
      }));
    }
  }

  // Le due schede del riquadro: INFO (descrizione, doti, volley, kart) e BATTLE (Ayo Battle: statistiche
  // dell'arena, attacco e Super). La scheda scelta resta passando da un personaggio all'altro.
  tabRow(x, y, maxW) {
    const w = Math.floor((maxW - 6) / TABS.length);
    TABS.forEach(([key, label], i) => {
      const on = this.tab === key;
      const tx = x + i * (w + 6);
      const g = new Phaser.GameObjects.Graphics(this);
      g.fillStyle(hex(on ? COLORS.gold : COLORS.ink), on ? 1 : 0.6).fillRoundedRect(tx, y, w, TAB_H, 4);
      const text = pixelText(this, tx + w / 2, y + TAB_H / 2 + 1, label, { size: TEXT_SIZE.small, color: on ? COLORS.ink : COLORS.white, add: false }).setOrigin(0.5);
      const zone = new Phaser.GameObjects.Zone(this, tx + w / 2, y + TAB_H / 2, w, 40).setInteractive({ useHandCursor: true });
      zone.on('pointerdown', () => {
        if (this.tab === key) return;
        this.tab = key;
        playSfx('tick');
        this.buildShowcase();
      });
      this.show.add([g, text, zone]);
    });
  }

  // Scheda BATTLE: i numeri vengono da src/minigames/ayoRoyale/kits.js.
  battleInfo(id, x, y, maxW) {
    for (const [label, text, value] of kitStats(id)) y = this.statBar(x, y, label, value, maxW - 8, 0, text);
    y += 6;
    const kit = kitFor(id);
    for (const [label, move] of [['ATTACCO', kit.attack], ['SUPER', kit.super]]) {
      const name = pixelText(this, x, y + 14, move.name, { size: TEXT_SIZE.small, wrapWidth: maxW, add: false });
      const desc = pixelText(this, x, y + 14 + Math.ceil(name.height) + 5, move.text, { size: TEXT_SIZE.small, color: COLORS.mist, wrapWidth: maxW, add: false });
      this.show.add([pixelText(this, x, y, label, { size: TEXT_SIZE.small, color: COLORS.gold, add: false }), name, desc]);
      y = desc.y + Math.ceil(desc.height) + 9;
    }
    return y;
  }

  // Una riga di statistica: nome, barra e valore (0-100). Restituisce la y della riga dopo.
  // `bonus` = punti in più di Ayo grazie agli handshake: in fondo alla barra in viola, e il valore
  // in viola con accanto "(+n)" (il posto per "(+n)" è già tolto da maxW).
  // `text`: il numero da scrivere, se non è il valore della barra.
  statBar(x, y, label, value, maxW, bonus = 0, text = String(value)) {
    const barW = Math.min(BAR_W, maxW - LABEL_W - 28);
    const g = new Phaser.GameObjects.Graphics(this);
    const bx = x + LABEL_W;
    drawStatBar(g, bx, y + 1, barW, value, bonus);
    const color = bonus > 0 ? COLORS.purple : COLORS.white;
    this.show.add([
      pixelText(this, x, y, label, { size: TEXT_SIZE.small, add: false }),
      g,
      pixelText(this, bx + barW + 6, y, bonus > 0 ? `${value} (+${bonus})` : text, { size: TEXT_SIZE.small, color, add: false }),
    ]);
    return y + 15;
  }

  // Lo stile di guida di Ayo tra due frecce, centrato sulla riga cy: ogni freccia passa allo stile
  // prima o dopo (cycleDrivingStyle in save.js, che lo salva). Le frecce si toccano in un riquadro 44×32.
  drivingPicker(x, cy, maxW) {
    const g = new Phaser.GameObjects.Graphics(this);
    g.fillStyle(hex(COLORS.ink), 0.6).fillRoundedRect(x, cy - 10, maxW, 20, 4);
    const word = pixelText(this, x + maxW / 2, cy + 1, getDrivingStyle(), { size: TEXT_SIZE.small, color: COLORS.white, add: false })
      .setOrigin(0.5);
    this.show.add([g, word]);
    for (const step of [-1, 1]) {
      const ax = step < 0 ? x + 10 : x + maxW - 10;
      const arrow = new Phaser.GameObjects.Graphics(this);
      arrow.fillStyle(hex(COLORS.gold)).fillTriangle(-4 * step, -6, -4 * step, 6, 4 * step, 0);
      arrow.setPosition(ax, cy);
      const zone = new Phaser.GameObjects.Zone(this, ax, cy, 44, 32).setInteractive({ useHandCursor: true });
      zone.on('pointerdown', () => {
        word.setText(cycleDrivingStyle(step));
        playSfx('tick');
        this.tweens.add({ targets: arrow, x: ax + 3 * step, duration: 70, yoyo: true });
        this.tweens.add({ targets: word, scale: 1.15, duration: 70, yoyo: true });
      });
      this.show.add([arrow, zone]);
    }
  }

  // Il nome di Ayo tra due frecce, centrato sulla riga cy: ogni freccia passa alla versione di Ayo prima
  // o dopo tra quelle possedute (`versions`: null = Ayo normale, poi gli oggetti della scheda SPECIALI).
  versionPicker(name, x, cy, maxW, versions) {
    name.setOrigin(0.5).setPosition(x + maxW / 2, cy + 1);
    if (name.width > maxW - 44) name.setFontSize(TEXT_SIZE.small);
    for (const step of [-1, 1]) {
      const ax = step < 0 ? x + 6 : x + maxW - 6;
      const arrow = new Phaser.GameObjects.Graphics(this);
      arrow.fillStyle(hex(COLORS.gold)).fillTriangle(-5 * step, -7, -5 * step, 7, 5 * step, 0);
      arrow.setPosition(ax, cy);
      const zone = new Phaser.GameObjects.Zone(this, ax, cy, 44, 36).setInteractive({ useHandCursor: true });
      zone.on('pointerdown', () => {
        const current = versions.findIndex((item) => (item?.id ?? null) === (ayoSpecial()?.id ?? null));
        const next = versions[(Math.max(0, current) + step + versions.length) % versions.length];
        equip('special', next?.id ?? null);
        this.equipped = getEquipped();
        playSfx('tick');
        this.refresh();
        this.player?.hop();
      });
      this.show.add([arrow, zone]);
    }
  }

  shortText(text, maxW) {
    const chars = Math.max(3, Math.floor(maxW / TEXT_SIZE.small));
    return text.length > chars ? `${text.slice(0, chars - 1)}.` : text;
  }

  buy(c) {
    confirmDialog(this, {
      message: `Sbloccare ${c.name} per ${c.price} Ayocoins?`,
      confirmLabel: 'Sblocca',
      onConfirm: () => {
        const result = buyCharacter(c.id);
        if (result.ok) {
          playSfx('coin');
          this.pill.setPoints(getPoints());
          this.refresh();
        } else if (result.reason === 'points') {
          showToast(this, 'Non hai abbastanza Ayocoins', this.L.W / 2, this.L.gridTop - 30);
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
    const heading = pixelText(this, L.left + 56, midY, 'Personaggi').setOrigin(0, 0.5).setDepth(11);
    // con tante monete su uno schermo stretto il numero passa al font piccolo, per non coprire il titolo
    const maxWidth = L.right - (heading.x + heading.width + 8);
    this.pill = new PointsPill(this, L.right, midY, getPoints(), { maxWidth, onTap: openCoinShop }).setDepth(11);
  }
}

// Descrizione nella sezione Personaggi: quella di Ayo è qui (le sue versioni speciali hanno `bio` in
// data/items.json), le altre nel catalogo dei personaggi.
function characterDescription(id) {
  if (id === AYO_ID) return ayoSpecial()?.bio ?? AYO_DESCRIPTION;
  return getCharacter(id)?.description ?? '';
}

// Tutte le versioni speciali di Ayo del catalogo (scheda SPECIALI).
const specialItems = () => getItems().filter((item) => item.slot === 'special');

// Le versioni di Ayo tra cui scegliere: Ayo normale (null) e quelle speciali possedute.
const ayoVersions = () => [null, ...specialItems().filter((item) => isOwned(item.id))];
