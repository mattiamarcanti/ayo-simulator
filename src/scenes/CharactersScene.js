// Personaggi: il catalogo, come un negozio. Per ogni personaggio si vedono il nome, il prezzo in monete per
// sbloccarlo e tre schede: INFO (descrizione, doti e intese), SPORT (le statistiche di Ayo Volley e lo stile di guida
// di Ayo Kart, solo una scritta: quello di Ayo si sceglie con le frecce) e BATTLE (statistiche, attacco e
// super attacco di Ayo Battle, con le foto delle mosse). I gruppi di statistiche sono in STAT_GROUPS (characters.js).
// Ayo c'è sempre ed è già sbloccato. Le squadre si formano poi nei minigiochi (es. Ayo Volley).
import { COLORS, TEXT_SIZE } from '../config.js';
import { playSfx } from '../audio/sfx.js';
import {
  AYO_ID, CHARACTER_OUTFIT, HEAD_CROP, STAT_GROUPS, armsLayerTexture, ayoSpecial, bodyLayerTexture, characterName, faceTexture,
  ayoGroupBonus, characterDriving, getCharacter, getCharacters, headLayerTexture, statValues, unlockLevel,
} from '../characters.js';
import { chemistryWith } from '../chemistry.js';
import { isNew } from '../cloud/badges.js';
import { AyoSprite } from '../components/AyoSprite.js';
import { getItems } from '../catalog.js';
import {
  buyCharacter, canPlayCharacter, cycleDrivingStyle, equip, getAyoVersions, getDrivingStyle, getEquipped, getPoints,
} from '../save.js';
import { motorTexts } from '../minigames/ayoMotorball/stats.js';
import { battleTexts, kitFor, movePhoto } from '../minigames/ayoRoyale/kits.js';
import { PixelButton } from '../ui/Button.js';
import { openCoinShop } from '../ui/coinShop.js';
import { PointsPill } from '../ui/PointsPill.js';
import { ScrollArea } from '../ui/ScrollArea.js';
import { confirmDialog } from '../ui/dialog.js';
import { iconKey } from '../ui/icons.js';
import { addNewRibbon, watchBadges } from '../ui/newRibbon.js';
import { PhotoLayer, holePanel } from '../ui/photoLayer.js';
import { getSafeArea } from '../ui/safeArea.js';
import { drawStatBar } from '../ui/statBar.js';
import { pixelText, textWidth } from '../ui/text.js';
import { showToast } from '../ui/toast.js';
import { evenDown, hex } from '../utils.js';
import { enterScene, goTo, restartOnResize } from './nav.js';

const MARGIN = 16;
const HEADER_H = 56;
const SHOW_H = 230; // riquadro del personaggio scelto; almeno: cresce per la scheda più lunga (`showHeight`)
const AYO_DESCRIPTION = "Il protagonista del gioco. È bellissimo e tutte lo vogliono.";
const CARD_H = 96;
const MIN_CARD_W = 80;
const GAP = 8;
const BAR_W = 96;
const LABEL_W = 96; // nome della statistica ("Schiacciata", "Effetto Wow")
const TABS = [['info', 'INFO'], ['sport', 'SPORT'], ['battle', 'BATTLE']];
const TAB_GAP = 4;
const COURT_W = 88; // il pezzo di campo col personaggio, a sinistra
const COURT_MID = 8 + COURT_W / 2;
const INFO_X = 8 + COURT_W + 10; // dove comincia la colonna di destra
const TAB_Y = 41;
const TAB_H = 20;
const BODY_Y = 68; // dove comincia il contenuto della scheda, dall'alto del riquadro
const STAT_ROW = 14;
const BATTLE_LABEL_W = 72; // i nomi della scheda BATTLE sono più corti ("Distanza")
const FRIEND_H = 30; // INTESE: riga con faccia e nome
const FRIEND_GAP = 12;
const DESC_TEXT = { size: TEXT_SIZE.small, color: COLORS.mist, lineSpacing: 3, add: false };
const MOVES = [['attack', 'ATTACCO'], ['super', 'SUPER ATTACCO']];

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
    this.photos = new PhotoLayer(this);
    this.refresh();
    watchBadges(this, () => this.buildGrid());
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
    const infoW = right - (left + INFO_X) - 10;
    const descH = this.descHeight(infoW);
    const showH = this.showHeight(infoW, descH);
    const gridTop = showTop + showH + 34;
    const bottom = H - safe.bottom - 12;
    const width = right - left;
    const cols = Math.max(3, Math.floor((width + GAP) / (MIN_CARD_W + GAP)));
    const cardW = evenDown((width - GAP * (cols - 1)) / cols);
    const gridW = cols * cardW + GAP * (cols - 1);
    return {
      W, H, safe, left, right, headerBottom, showTop, showH, descH, gridTop, cols, cardW,
      gridLeft: left + Math.floor((width - gridW) / 2), gridW, gridH: Math.max(CARD_H, bottom - gridTop),
    };
  }

  // Altezza della descrizione più lunga: DOTI comincia sotto a quella, alla stessa altezza per tutti.
  descHeight(maxW) {
    // Ayo Robot e Baby Ayo hanno la loro descrizione
    const texts = [AYO_DESCRIPTION, ...specialItems().map((item) => item.bio ?? ''), ...getCharacters().map((c) => c.description ?? '')];
    return Math.max(...texts.map((text) => {
      const desc = pixelText(this, 0, 0, text, { ...DESC_TEXT, wrapWidth: maxW });
      const h = Math.ceil(desc.height);
      desc.destroy();
      return h;
    }));
  }

  // Altezza del riquadro del personaggio scelto: quanto basta per la scheda più lunga di tutti i personaggi
  // e, per chi si compra, per il pulsante col prezzo in basso a destra (INFO e SPORT).
  // È la stessa per tutti e per tutte le schede, così niente si sposta cambiando personaggio o scheda.
  showHeight(maxW, descH) {
    const groupsH = (tab) => tabGroups(tab).reduce((h, [, info]) => h + 16 + info.stats.length * STAT_ROW + 6, 0);
    const sport = BODY_Y + groupsH('sport') + 16 + 34; // le frecce dello stile di guida arrivano 34 sotto l'etichetta
    const info = BODY_Y + descH + 10 + groupsH('info');
    let height = SHOW_H;
    for (const id of this.ids()) {
      const c = getCharacter(id);
      const buyable = !canPlayCharacter(id) && Number.isFinite(c?.price);
      height = Math.max(height, Math.max(info + this.chemistryHeight(id, maxW), sport) + (buyable ? 56 : 12), this.battleHeight(id, maxW) + 10);
    }
    return height;
  }

  battleHeight(id, maxW) {
    const show = this.show;
    this.show = new Phaser.GameObjects.Container(this, 0, 0);
    const { end } = this.battleInfo(id, 0, BODY_Y, maxW);
    this.show.destroy();
    this.show = show;
    return end;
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
        // (con la striscia "NUOVO" in quell'angolo, il lucchetto sta a sinistra e il livello sotto al nome)
        const level = unlockLevel(c);
        const levelText = level ? `LV. ${level}` : null;
        const fresh = isNew('character', id);
        const lock = this.lockBadge(L.cardW / 2 - 4, -CARD_H / 2 + 4, fresh ? null : levelText);
        if (fresh) lock.x = -L.cardW / 2 + 4 + lock.width;
        parts.push(lock);
        if (!level || fresh) {
          const below = levelText ?? (Number.isFinite(c?.price) ? `${c.price}` : '--');
          parts.push(pixelText(this, 0, 36, below, { size: TEXT_SIZE.small, color: COLORS.gold, add: false }).setOrigin(0.5));
        }
      }
      card.content.add(parts);
      addNewRibbon(this, card, 'character', id);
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
    return new Phaser.GameObjects.Container(this, right, top, text ? [bg, lock, text] : [bg, lock]).setSize(w, h);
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
    // un pezzo di campo sotto al personaggio
    g.fillStyle(hex('#2f6fd6')).fillRoundedRect(L.left + 8, top + 8, COURT_W, L.showH - 16, 6);
    g.fillStyle(hex('#2c68cc'));
    const stripesEnd = top + L.showH - 14; // prima degli angoli tondi
    for (let y = top + 14; y < stripesEnd; y += 16) g.fillRect(L.left + 8, y, COURT_W, Math.min(8, stripesEnd - y));
    g.fillStyle(hex('#f4f4f4')).fillRect(L.left + 8, top + L.showH - 48, COURT_W, 2);
    this.show.add(g);

    // il personaggio in piedi (grande se c'è posto): Ayo vestito come nel guardaroba, gli altri con la
    // loro testa, maglietta bianca, cargo neri e scarpe nere (CHARACTER_OUTFIT), o il loro corpo intero
    // se ce l'hanno (le ragazze: "torso" e "legs" nel catalogo)
    const S = L.W >= 360 ? 2 : 1;
    this.player = id === AYO_ID
      ? new AyoSprite(this, L.left + COURT_MID, top + L.showH - 14, this.equipped, { scale: S, pet: false }) // accanto non c'è posto per il Gatto
      : new AyoSprite(this, L.left + COURT_MID, top + L.showH - 14, CHARACTER_OUTFIT, {
        scale: S,
        head: headLayerTexture(this, id),
        arms: armsLayerTexture(this, id),
        body: bodyLayerTexture(this, id),
      });
    // anche se è bloccato si vede normale (scura resta solo la faccia nella card)
    this.player.startIdle();

    // nome, stato, descrizione
    const x = L.left + INFO_X;
    const maxW = L.right - x - 10;
    // con almeno una versione speciale (Ayo Robot, Baby Ayo) il nome di Ayo sta tra due frecce: si passa
    // da un Ayo all'altro, ed è quello che si vede ovunque (si indossa come nella scheda VARIANTI)
    const versions = id === AYO_ID ? getAyoVersions() : [];
    const name = pixelText(this, x, top + 8, characterName(id), { size: TEXT_SIZE.normal, add: false });
    if (versions.length > 1) {
      this.versionPicker(name, x, top + 14, maxW, versions);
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
    const statusText = pixelText(this, x, top + 28, status[0], { size: TEXT_SIZE.small, color: statusColor, add: false });
    for (const text of status.slice(1)) {
      if (statusText.width <= maxW) break;
      statusText.setText(text);
    }
    this.show.add([name, statusText]);
    this.tabRow(x, top + TAB_Y, maxW);
    const battle = this.tab === 'battle';
    let photos = [];
    if (battle) photos = this.battleInfo(id, x, top + BODY_Y, maxW).photos;
    else if (this.tab === 'sport') this.sportInfo(id, x, top + BODY_Y, maxW);
    else this.characterInfo(id, x, top + BODY_Y, maxW);
    this.photos.show(photos);
    const panel = new Phaser.GameObjects.Graphics(this);
    holePanel(panel, L.left, top, L.right - L.left, L.showH, 8, COLORS.slate, photos);
    panel.lineStyle(2, hex(COLORS.ink));
    for (const p of photos) panel.strokeRect(p.x, p.y, p.w, p.h);
    this.show.addAt(panel, 0);
    // il pulsante col prezzo: in INFO e SPORT in basso a destra; in BATTLE lì ci sono le mosse, quindi sopra al personaggio
    if (battle) this.buyButton(c, owned, L.left + COURT_MID, top + 36, COURT_W - 8);
    else this.buyButton(c, owned, L.right - 58, top + L.showH - 30, 100);
  }

  // Scheda INFO: descrizione, doti e intese.
  characterInfo(id, x, y, maxW) {
    const desc = pixelText(this, x, y, characterDescription(id), { ...DESC_TEXT, wrapWidth: maxW });
    this.show.add(desc);
    y = this.statGroups(id, 'info', x, y + this.L.descH + 10, maxW);

    // INTESE (src/chemistry.js): contano solo nella Doppia Sopravvivenza di Ayo Battle
    this.show.add(pixelText(this, x, y, 'INTESE', { size: TEXT_SIZE.small, color: COLORS.gold, add: false }));
    y += 16;
    const friends = this.friendSpots(id, maxW);
    if (!friends.length) this.show.add(pixelText(this, x, y, 'Nessuna', { size: TEXT_SIZE.small, color: COLORS.mist, add: false }));
    for (const friend of friends) {
      const face = new Phaser.GameObjects.Image(this, x + friend.x, y + friend.y - 2, faceTexture(this, friend.id, friend.id === AYO_ID ? this.equipped : null)).setOrigin(0);
      this.show.add([
        face,
        pixelText(this, x + friend.x + face.width + 4, y + friend.y + FRIEND_H / 2, friend.name, { size: TEXT_SIZE.small, add: false }).setOrigin(0, 0.5),
      ]);
    }
  }

  // Dove stanno i personaggi con cui `id` ha intesa: uno accanto all'altro, a capo se non ci stanno.
  friendSpots(id, maxW) {
    let x = 0;
    let y = 0;
    return chemistryWith(id).map((friend) => {
      const name = characterName(friend);
      const w = HEAD_CROP.w + 4 + textWidth(name, TEXT_SIZE.small);
      if (x > 0 && x + w > maxW) {
        x = 0;
        y += FRIEND_H;
      }
      const spot = { id: friend, name, x, y };
      x += w + FRIEND_GAP;
      return spot;
    });
  }

  chemistryHeight(id, maxW) {
    const friends = this.friendSpots(id, maxW);
    return 16 + (friends.length ? friends.at(-1).y + FRIEND_H : 8);
  }

  // I gruppi di statistiche di una scheda, uno sotto l'altro. Restituisce la y dopo l'ultimo.
  statGroups(id, tab, x, y, maxW) {
    // il valore più largo della scheda ("82 (+2)" coi punti in più di Ayo, "112 km/h") accorcia tutte le barre uguali
    const groups = tabGroups(tab).map(([group, info]) => {
      const values = statValues(id, group);
      const bonus = id === AYO_ID ? ayoGroupBonus(group) : {};
      // Ayo Motorball: i valori veri della macchina (richiesta dell'autore); la barra resta quella da 0 a 100
      const texts = group === 'motorball' ? motorTexts(values)
        : Object.fromEntries(Object.entries(values).map(([key, v]) => [key, bonus[key] ? `${v} (+${bonus[key]})` : String(v)]));
      return { info, values, bonus, texts };
    });
    const textW = Math.max(...groups.flatMap(({ texts }) => Object.values(texts).map((text) => textWidth(text, TEXT_SIZE.small))));
    const barW = Math.max(20, Math.min(BAR_W, maxW - LABEL_W - 6 - textW));
    for (const { info, values, bonus, texts } of groups) {
      this.show.add(pixelText(this, x, y, info.label, { size: TEXT_SIZE.small, color: COLORS.gold, add: false }));
      y += 16;
      for (const [key, label] of info.stats) {
        y = this.statBar(x, y, label, values[key], maxW, bonus[key] ?? 0, { text: texts[key], barW });
      }
      y += 6;
    }
    return y;
  }

  // Scheda SPORT: le statistiche dei minigiochi sportivi (VOLLEY) e KART.
  sportInfo(id, x, y, maxW) {
    y = this.statGroups(id, 'sport', x, y, maxW);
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
      const label = textWidth('Stile di guida', TEXT_SIZE.small) + 8 + textWidth(value, TEXT_SIZE.small) <= maxW ? 'Stile di guida' : 'Guida';
      const labelText = pixelText(this, x, y, label, { size: TEXT_SIZE.small, add: false });
      this.show.add([
        labelText,
        pixelText(this, x + labelText.width + 8, y, value, { size: TEXT_SIZE.small, color: COLORS.mist, add: false }),
      ]);
    }
  }

  // Chi si compra ha il pulsante col prezzo, col centro in (x, y).
  buyButton(c, owned, x, y, width) {
    if (!owned && Number.isFinite(c?.price)) {
      this.show.add(new PixelButton(this, x, y, {
        width,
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

  // Le tre schede del riquadro: INFO, SPORT e BATTLE, larghe secondo la scritta (sugli schermi stretti ci
  // stanno appena). La scheda scelta resta passando da un personaggio all'altro.
  tabRow(x, y, maxW) {
    const letters = TABS.reduce((n, [, label]) => n + textWidth(label, TEXT_SIZE.small), 0);
    const pad = Math.floor((maxW - TAB_GAP * (TABS.length - 1) - letters) / TABS.length);
    let next = x;
    TABS.forEach(([key, label]) => {
      const on = this.tab === key;
      const w = textWidth(label, TEXT_SIZE.small) + pad;
      const tx = next;
      next += w + TAB_GAP;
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

  // Scheda BATTLE: i numeri vengono da src/minigames/ayoRoyale/kits.js. Per ogni mossa ATTACCO o SUPER ATTACCO,
  // il nome e sotto la foto piccola del personaggio che la usa con accanto la spiegazione. Sugli schermi stretti
  // accanto alla foto c'è il nome, e la spiegazione sta sotto. Restituisce dove finisce (end) e le foto da mostrare.
  battleInfo(id, x, y, maxW) {
    const bonus = id === AYO_ID ? ayoGroupBonus('battle') : {};
    const texts = battleTexts(id, bonus);
    const values = statValues(id, 'battle');
    // coi punti degli handshake accanto al valore c'è quanto è cresciuto, es. "5269 (+69)": barre tutte uguali,
    // più corte; se lo schermo è troppo stretto resta solo il valore, in viola
    const boosted = Object.values(texts).some((t) => t.extra);
    const short = Object.fromEntries(Object.entries(texts).map(([key, t]) => [key, t.text]));
    const full = Object.fromEntries(Object.entries(texts).map(([key, t]) => [key, t.extra ? `${t.text} (${t.extra})` : t.text]));
    const room = (shown) => maxW - BATTLE_LABEL_W - 6 - Math.max(...Object.values(shown).map((t) => t.length)) * TEXT_SIZE.small;
    const shown = room(full) >= 28 ? full : short;
    const layout = boosted ? { labelW: BATTLE_LABEL_W, barW: Math.min(BAR_W, room(shown)) } : {};
    for (const [key, label] of STAT_GROUPS.battle.stats) {
      y = this.statBar(x, y, label, values[key], maxW - 8, bonus[key] ?? 0, { text: shown[key], ...layout });
    }
    y += 5;
    const narrow = maxW < 200;
    const w = narrow ? 56 : evenDown(Math.min(88, maxW * 0.36));
    const h = Math.round(w * 0.64);
    const photos = [];
    const write = (text, tx, ty, wrapWidth, color = COLORS.white) => {
      const t = pixelText(this, tx, ty, text, { ...DESC_TEXT, color, wrapWidth });
      this.show.add(t);
      return ty + Math.ceil(t.height);
    };
    for (const [key, label] of MOVES) {
      const move = kitFor(id)[key];
      const side = x + w + 8;
      const titleH = write(label, x, y, maxW, COLORS.gold) - y;
      y += Math.max(12, titleH);
      if (!narrow) y = write(move.name, x, y, maxW) + 4;
      photos.push({ src: movePhoto(id, key), x: x + 1, y: y + 1, w: w - 2, h: h - 2 });
      const beside = write(narrow ? move.name : move.text, side, y, x + maxW - side, narrow ? COLORS.white : COLORS.mist);
      y = Math.max(y + h, beside);
      if (narrow) y = write(move.text, x, y + 4, maxW, COLORS.mist);
      y += 7;
    }
    return { end: y - 7, photos };
  }

  // Una riga di statistica: nome, barra e valore (0-100). Restituisce la y della riga dopo.
  // `bonus` = punti in più di Ayo grazie agli handshake: in fondo alla barra in viola, e il valore
  // in viola con accanto "(+n)" (il posto per "(+n)" è già tolto da maxW).
  // `text`: cosa scrivere, se non è il valore della barra; `labelW` e `barW`: larghezze del nome e della barra.
  statBar(x, y, label, value, maxW, bonus = 0, { text, labelW = LABEL_W, barW = Math.min(BAR_W, maxW - labelW - 28) } = {}) {
    const g = new Phaser.GameObjects.Graphics(this);
    const bx = x + labelW;
    drawStatBar(g, bx, y + 1, barW, value, bonus);
    const color = bonus > 0 ? COLORS.purple : COLORS.white;
    this.show.add([
      pixelText(this, x, y, label, { size: TEXT_SIZE.small, add: false }),
      g,
      pixelText(this, bx + barW + 6, y, text ?? (bonus > 0 ? `${value} (+${bonus})` : String(value)), { size: TEXT_SIZE.small, color, add: false }),
    ]);
    return y + STAT_ROW;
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
  // o dopo tra quelle possedute (`versions`: null = Ayo normale, poi gli oggetti della scheda VARIANTI).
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

// I gruppi di statistiche di una scheda: le doti in INFO, quelli dei minigiochi in SPORT (Ayo Battle ha la sua:
// battleInfo).
const tabGroups = (tab) => Object.entries(STAT_GROUPS)
  .filter(([group]) => group !== 'battle' && (group === 'traits') === (tab === 'info'));

// Tutte le versioni speciali di Ayo del catalogo (scheda VARIANTI).
const specialItems = () => getItems().filter((item) => item.slot === 'special');
