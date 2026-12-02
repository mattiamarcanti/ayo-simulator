import { COLORS, SLOTS, SLOT_INFO } from '../config.js';
import { defaultEquipped, getItems } from '../catalog.js';
import { equip, getEquipped, isOwned } from '../save.js';
import { iconKey } from '../ui/icons.js';
import { itemThumbnail } from '../ui/thumbnail.js';
import { ItemBrowserScene } from './ItemBrowserScene.js';

// Guardaroba: oggetti posseduti divisi per slot. Toccandone uno Ayo lo indossa e il cambio si salva subito.
export class WardrobeScene extends ItemBrowserScene {
  constructor() {
    super('Wardrobe');
    this.title = 'Guardaroba';
    this.roomColors = { wall: COLORS.teal, stripe: COLORS.tealDark };
  }

  // Una scheda per ogni slot che ha almeno un oggetto nel catalogo.
  getTabs() {
    const items = getItems();
    return SLOTS
      .filter((slot) => items.some((item) => item.slot === slot))
      .map((slot) => ({ id: slot, icon: SLOT_INFO[slot].icon }));
  }

  getEntries(slot) {
    const entries = [];
    // gli slot senza oggetto di default (accessori, in mano) si possono lasciare vuoti
    if (defaultEquipped()[slot] === null) entries.push({ key: `none:${slot}`, slot, item: null });
    for (const item of getItems()) {
      if (item.slot === slot && isOwned(item.id)) entries.push({ key: item.id, slot, item });
    }
    return entries;
  }

  // Si apre sull'oggetto indossato in quello slot.
  initialSelection(slot, entries) {
    const worn = getEquipped()[slot];
    return entries.find((entry) => (entry.item?.id ?? null) === worn) ?? null;
  }

  buildCard(card, entry) {
    const face = this.cardFace(card);
    const picture = entry.item
      ? itemThumbnail(this, entry.item, 0, 0, face.w - 16, face.h - 12)
      : new Phaser.GameObjects.Image(this, 0, 0, iconKey('none')).setScale(3);
    if (picture) card.content.add(picture);
  }

  onSelect(entry, byUser) {
    if (!entry) return;
    const id = entry.item?.id ?? null;
    if (!equip(entry.slot, id)) return;
    this.ayo.setSlot(entry.slot, id);
    if (byUser) this.ayo.hop();
  }

  fillDetail(entry) {
    if (!entry) {
      this.detailText('Niente qui', ['Compra qualcosa nel negozio!']);
      return;
    }
    const { item, slot } = entry;
    this.detailText(item?.name ?? SLOT_INFO[slot].empty, [
      item?.description,
      { icon: 'check', text: 'Indossato', color: COLORS.grassLight },
    ]);
  }
}
