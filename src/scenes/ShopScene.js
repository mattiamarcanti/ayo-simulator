import { COLORS, SLOTS, SLOT_INFO, TEXT_SIZE } from '../config.js';
import { getItems, wearItem } from '../catalog.js';
import { buyItem, equip, getEquipped, getPoints, isOwned } from '../save.js';
import { openCoinShop } from '../ui/coinShop.js';
import { PointsPill } from '../ui/PointsPill.js';
import { confirmDialog } from '../ui/dialog.js';
import { iconKey } from '../ui/icons.js';
import { addNewRibbon, watchBadges } from '../ui/newRibbon.js';
import { pixelText, textWidth } from '../ui/text.js';
import { itemHasArt } from '../textures.js';
import { itemThumbnail } from '../ui/thumbnail.js';
import { DETAIL_BUTTON_W, ItemBrowserScene } from './ItemBrowserScene.js';

// Prezzo come testo: "--" finché nel catalogo non c'è un numero.
// Nei dettagli di ogni outfit (con un outfit si tiene solo l'oggetto in mano, vedi OUTFIT_COVERS).
const OUTFIT_NOTE = 'Con gli outfit non è possibile indossare accessori e vestiti';
// Nei dettagli delle altre versioni di Ayo (scheda VARIANTI).
const SPECIAL_NOTE = 'Prende il posto di Ayo ovunque, anche nei minigiochi';
// Se la variante non ha (ancora) un personaggio 3D suo (`model`).
const NO_MODEL_NOTE = 'Prende il posto di Ayo, ma in 3D resta Ayo normale';
// Nei dettagli del Gatto (scheda SPECIALI: non sostituisce niente).
const PET_NOTE = 'Sta accanto ad Ayo, con qualsiasi look';
// Al posto della descrizione, cosa comporta l'oggetto.
const SLOT_NOTES = { outfit: OUTFIT_NOTE, special: SPECIAL_NOTE, pet: PET_NOTE };

const priceLabel = (item) => (Number.isFinite(item.price) ? String(item.price) : '--');

// Negozio: tutti gli oggetti in vendita, nell'ordine di data/items.json.
// Toccandone uno lo si vede addosso ad Ayo; si compra con conferma, se bastano le monete.
export class ShopScene extends ItemBrowserScene {
  constructor() {
    super('Shop');
    this.title = 'Negozio';
    this.roomColors = { wall: COLORS.plum, stripe: COLORS.plumDark };
  }

  create() {
    super.create();
    watchBadges(this, () => this.refreshCards());
  }

  createHeader() {
    super.createHeader();
    // il saldo non deve coprire il titolo (accanto alla freccia, come in ItemBrowserScene)
    const maxWidth = this.L.right - (this.L.left + 56 + textWidth(this.title, TEXT_SIZE.normal) + 8);
    this.pill = new PointsPill(this, this.L.right, this.headerMidY, getPoints(), { maxWidth, onTap: openCoinShop });
  }

  // In vendita: tutto tranne i capi iniziali e gli oggetti nascosti.
  shopItems() {
    return getItems().filter((item) => !item.default && !item.hidden);
  }

  // Una scheda per ogni categoria, anche se per ora è vuota.
  getTabs() {
    return SLOTS.map((slot) => ({ id: slot, icon: SLOT_INFO[slot].icon, label: SLOT_INFO[slot].label }));
  }

  // In ogni scheda dal meno caro al più caro (a pari prezzo nell'ordine del catalogo); quelli senza prezzo in fondo.
  getEntries(slot) {
    const price = (item) => (Number.isFinite(item.price) ? item.price : Infinity);
    return this.shopItems()
      .filter((item) => item.slot === slot)
      .sort((a, b) => price(a) - price(b))
      .map((item) => ({ key: item.id, slot: item.slot, item }));
  }

  initialSelection() {
    return null;
  }

  buildCard(card, entry) {
    const { item } = entry;
    const face = this.cardFace(card);
    const priceY = face.bottom - 12;

    const thumbTop = face.top + 6;
    const thumbBottom = priceY - 10;
    const thumb = itemThumbnail(this, item, 0, (thumbTop + thumbBottom) / 2, face.w - 16, thumbBottom - thumbTop);
    if (thumb) card.content.add(thumb);

    const coin = new Phaser.GameObjects.Image(this, 0, priceY, iconKey('coin')).setOrigin(0, 0.5);
    const text = pixelText(this, 0, priceY + 1, priceLabel(item), {
      size: TEXT_SIZE.small,
      color: COLORS.gold,
      add: false,
    }).setOrigin(0, 0.5);
    const startX = -Math.round((coin.width + 4 + text.width) / 2);
    coin.x = startX;
    text.x = startX + coin.width + 4;
    card.content.add([coin, text]);

    const fresh = addNewRibbon(this, card, 'item', item.id);
    if (isOwned(item.id)) this.addCheck(card, fresh);
  }

  // Anteprima: Ayo come è vestito, più l'oggetto scelto (gli sfondi si vedono dietro di lui).
  onSelect(entry, byUser) {
    const look = entry ? wearItem(getEquipped(), entry.slot, entry.item.id) : getEquipped();
    this.ayo.setEquipped(look);
    if (entry && byUser) this.ayo.hop();
  }

  fillDetail(entry) {
    if (!entry) {
      if (this.cards.length) this.detailText('Tocca un oggetto', ['per vederlo addosso ad Ayo']);
      else this.detailText(SLOT_INFO[this.tab]?.label ?? 'Negozio', ['Niente in vendita, per ora']);
      return;
    }

    const { item } = entry;
    const price = { icon: 'coin', text: priceLabel(item), color: COLORS.gold };
    const note = item.slot === 'special' && !item.model ? NO_MODEL_NOTE : SLOT_NOTES[item.slot];
    if (note) {
      this.detailText(item.name, [price, { text: note, wrap: true }], { reserve: DETAIL_BUTTON_W, compact: true });
    } else {
      const description = item.description ?? (itemHasArt(this, item) ? null : 'Disegno in arrivo');
      this.detailText(item.name, [price, description], { reserve: DETAIL_BUTTON_W });
    }

    const owned = isOwned(item.id);
    const hasPrice = Number.isFinite(item.price);
    const missing = hasPrice ? item.price - getPoints() : 0;
    const button = this.detailButton({
      label: owned ? 'Già tuo' : 'Compra',
      face: COLORS.grass,
      faceLight: COLORS.grassLight,
      textColor: COLORS.ink,
      onClick: () => this.askToBuy(item),
      onDisabledClick: () => {
        if (owned) this.toast('Lo trovi nel guardaroba');
        else if (!hasPrice) this.toast('Prezzo non ancora deciso');
        else this.toast(`Ti mancano ${missing} Ayocoins`);
      },
    });
    button.setEnabled(!owned && hasPrice && missing <= 0);
  }

  askToBuy(item) {
    confirmDialog(this, {
      message: `Comprare ${item.name} per ${item.price} Ayocoins?`,
      confirmLabel: 'Compra',
      onConfirm: () => this.buy(item),
    });
  }

  buy(item) {
    const result = buyItem(item.id);
    if (!result.ok) {
      const reasons = {
        owned: 'Lo hai già',
        'no-price': 'Prezzo non ancora deciso',
        points: 'Ayocoins insufficienti',
      };
      this.toast(reasons[result.reason] ?? 'Acquisto non riuscito');
      return;
    }
    // appena comprato, Ayo lo indossa
    equip(item.slot, item.id);
    this.pill.setPoints(getPoints());
    this.ayo.hop();
    this.refreshCards();
    this.refreshDetail();
    this.toast(`${item.name} è tuo!`);
  }
}
