import { COLORS, SLOTS, SLOT_INFO } from '../config.js';
import { blockedBy, canBeEmpty, getItems, isMultiSlot, isWorn, outfitCovering, outfitLocking, specialCovering, wornIds } from '../catalog.js';
import { equip, getEquipped, isOwned, unequip } from '../save.js';
import { itemHasArt } from '../textures.js';
import { iconKey } from '../ui/icons.js';
import { itemThumbnail } from '../ui/thumbnail.js';
import { ItemBrowserScene } from './ItemBrowserScene.js';

// Guardaroba: oggetti posseduti divisi per categoria. Toccandone uno Ayo lo indossa e il cambio si salva subito.
// Negli slot multipli (accessori) un tocco mette o toglie l'oggetto, e se ne possono indossare più insieme.
export class WardrobeScene extends ItemBrowserScene {
  constructor() {
    super('Wardrobe');
    this.title = 'Guardaroba';
    this.roomColors = { wall: COLORS.teal, stripe: COLORS.tealDark };
  }

  // Una scheda per ogni categoria, anche se per ora è vuota.
  getTabs() {
    return SLOTS.map((slot) => ({ id: slot, icon: SLOT_INFO[slot].icon, label: SLOT_INFO[slot].label }));
  }

  getEntries(slot) {
    const entries = [];
    // gli slot che possono restare vuoti (oggetti, accessori, outfit) hanno la card "niente"
    if (canBeEmpty(slot)) entries.push({ key: `none:${slot}`, slot, item: null });
    // poi gli oggetti posseduti, dal meno caro al più caro (come nel negozio)
    const price = (item) => (Number.isFinite(item.price) ? item.price : Infinity);
    const owned = getItems().filter((item) => item.slot === slot && isOwned(item.id));
    for (const item of owned.sort((a, b) => price(a) - price(b))) entries.push({ key: item.id, slot, item });
    return entries;
  }

  // Si apre sull'oggetto indossato in quello slot; niente se lo slot è coperto dall'outfit.
  initialSelection(slot, entries) {
    const equipped = getEquipped();
    if (outfitCovering(equipped, slot) || specialCovering(equipped, slot)) return null;
    const worn = wornIds(equipped, slot);
    return entries.find((entry) => (entry.item ? worn.includes(entry.item.id) : !worn.length)) ?? null;
  }

  // Bordo dorato su tutto ciò che Ayo indossa nello slot (più di una card per gli accessori).
  isHighlighted(entry) {
    if (!entry) return false;
    const equipped = getEquipped();
    if (outfitCovering(equipped, entry.slot) || specialCovering(equipped, entry.slot)) return false;
    if (!entry.item) return wornIds(equipped, entry.slot).length === 0;
    return isWorn(equipped, entry.slot, entry.item.id);
  }

  buildCard(card, entry) {
    const face = this.cardFace(card);
    const picture = entry.item
      ? itemThumbnail(this, entry.item, 0, 0, face.w - 16, face.h - 12)
      : new Phaser.GameObjects.Image(this, 0, 0, iconKey('none')).setScale(3);
    if (picture) card.content.add(picture);
  }

  // Solo un tocco del giocatore cambia i vestiti (aprire una scheda non deve togliere l'outfit).
  onSelect(entry, byUser) {
    if (!entry || !byUser) return;
    const { slot, item } = entry;
    const id = item?.id ?? null;
    // un accessorio indossato si toglie; un capo in uno slot coperto dall'outfit (maglia, pantaloni) lo toglie
    const covered = outfitCovering(getEquipped(), slot);
    // con un outfit niente accessori né scarpe
    const outfit = id !== null && outfitLocking(getEquipped(), slot);
    if (outfit) {
      this.toast(`Non è possibile indossare ${item.name} con l'outfit ${outfit.name}`);
      return;
    }
    // vietato da un accessorio indossato (col casco niente occhiali)
    const blocker = !covered && !isWorn(getEquipped(), slot, id) && blockedBy(getEquipped(), slot, id);
    if (blocker) {
      this.toast(`Non puoi mettere ${item.name} con ${blocker.name}`);
      return;
    }
    const changed = isMultiSlot(slot) && id !== null && !covered && !specialCovering(getEquipped(), slot) && isWorn(getEquipped(), slot, id)
      ? unequip(slot, id)
      : equip(slot, id);
    if (!changed) return;
    // tolto l'ultimo accessorio: i dettagli passano alla card "nessuno"
    if (isMultiSlot(slot) && !wornIds(getEquipped(), slot).length) {
      this.selected = this.cards.find((card) => !card.entry.item)?.entry ?? null;
    }
    // un capo può aver tolto l'outfit, e l'outfit cambia più livelli: si ridisegna tutto
    this.ayo.setEquipped(getEquipped());
    this.ayo.hop();
  }

  fillDetail(entry) {
    if (!entry) {
      const special = specialCovering(getEquipped(), this.tab);
      if (special) {
        this.detailText(special.name, ['Con lui non si vedono i vestiti', 'Tocca un capo per tornare Ayo']);
        return;
      }
      const outfit = outfitCovering(getEquipped(), this.tab);
      if (outfit && outfitLocking(getEquipped(), this.tab)) {
        this.detailText(`Outfit ${outfit.name}`, ["Prima togli l'outfit", 'nella scheda OUTFIT']);
      } else if (outfit) this.detailText(`Outfit ${outfit.name}`, ['Tocca un capo qui sotto', 'per toglierlo']);
      else this.detailText('Niente qui', ['Compra qualcosa nel negozio!']);
      return;
    }
    const { item, slot } = entry;
    const multi = isMultiSlot(slot);
    const worn = this.isHighlighted(entry);
    const description = item?.description ?? (item && !itemHasArt(this, item) ? 'Disegno in arrivo' : null);

    let status = { icon: 'check', text: { background: 'Nella Home', pet: 'Accanto ad Ayo' }[slot] ?? 'Indossato', color: COLORS.grassLight };
    const lockedBy = item && outfitLocking(getEquipped(), slot);
    if (lockedBy) status = { icon: 'lock', text: `Non va con l'outfit ${lockedBy.name}`, color: COLORS.slateLight };
    else if (multi && !item) status = 'Tolti tutti';
    else if (multi && !worn && blockedBy(getEquipped(), slot, item.id) && !outfitCovering(getEquipped(), slot)) {
      status = { icon: 'lock', text: `Non va con ${blockedBy(getEquipped(), slot, item.id).name}`, color: COLORS.slateLight };
    } else if (multi && !worn) status = 'Tolto: toccalo per rimetterlo';
    else if (multi) status.text = 'Indossato: tocca per toglierlo';

    this.detailText(item?.name ?? SLOT_INFO[slot].empty, [
      description ?? (multi ? 'Puoi metterne più di uno' : null),
      status,
    ]);
  }
}
