import { AYO, BODY_PARTS, LAYER_ORDER, SLOTS, bodyTextureKey } from '../config.js';
import {
  copyEquipped, getItem, isMultiSlot, itemTextureKey, outfitCovering, specialWorn, wornIds, wornImage, wornItems,
} from '../catalog.js';
import { getTextureBounds, hasArt } from '../textures.js';
import { hex } from '../utils.js';

const BREATH_MS = 700;

// Slot che hanno un livello nel disegno di Ayo (outfit e sfondo no).
const DRAWN_SLOTS = LAYER_ORDER.filter((layer) => layer.slot).map((layer) => layer.slot);

function applyTexture(image, imagePath, tint) {
  image.setVisible(true).setTexture(itemTextureKey(imagePath));
  if (tint) image.setTint(Phaser.Display.Color.HexStringToColor(tint).color);
  else image.clearTint();
  return image;
}

// Quanti pixel del disegno (da moltiplicare per la scala) servono a destra del centro di Ayo perché si veda
// tutto l'animale che gli sta accanto. 0 = nessun animale.
export function petRoom(scene, equipped) {
  const pet = getItem(equipped?.pet);
  if (!pet || !hasArt(scene, pet.image)) return 0;
  const box = getTextureBounds(scene, itemTextureKey(pet.image));
  return box.x + box.width + (pet.dx ?? 0) - AYO.width / 2;
}

// Nello stesso livello, prima gli oggetti che sostituiscono un pezzo del corpo (casco, balaklava),
// così gli altri (occhiali, collana) restano sopra di loro.
const drawOrder = (items) => [...items].sort((a, b) => Boolean(b.replaces) - Boolean(a.replaces));

// Ayo composto dai livelli PNG, nell'ordine di LAYER_ORDER.
// L'origine del Container è in basso al centro del riquadro 50×98 (sotto i piedi).
// `scale` deve essere un intero, così i pixel restano nitidi.
//
// Regole di disegno:
// - un oggetto si disegna sopra il corpo, nel livello del suo slot;
// - negli slot multipli (accessori) gli oggetti si impilano nell'ordine del catalogo;
// - un oggetto con `"replaces": "head"` (passamontagna, casco) toglie la testa e si disegna nel livello
//   del suo slot, quindi sopra la maglietta (il casco copre il colletto), ma sotto gli altri accessori
//   (gli occhiali stanno sopra il casco);
// - un outfit copre sempre accessori, maglia, pantaloni e scarpe (OUTFIT_COVERS): i capi scelti lì
//   non si vedono, restano memorizzati e tornano quando si toglie l'outfit; negli slot dei suoi `parts`
//   si vedono le sue immagini (es. il cappello di Babbo Natale), gli altri restano vuoti.
//   Resta solo l'oggetto in mano (a meno che sia in `covers`);
// - i pantaloni corti (gonnellina, costume) hanno `under`: un'immagine che si disegna subito sotto di loro,
//   le gambe con le mutande;
// - i piedi scalzi (`"beneath": "pants"`, tra le scarpe) stanno sotto ai pantaloni, così l'orlo cade sul piede;
//   coi pantaloni corti ci sono già nelle gambe di `under`;
// - l'animale (slot `pet`, il Gatto) sta a lato di Ayo, spostato di `dx` pixel, qualunque cosa indossi;
//   respira con lui ma non salta. Esce dal riquadro 50×98: quanto posto serve lo dice petRoom;
// - le immagini ancora vuote (oggetto non disegnato) vengono ignorate: la testa non sparisce.
export class AyoSprite extends Phaser.GameObjects.Container {
  // head, arms: (facoltativi) texture 50×98 da usare al posto della testa e delle braccia di Ayo
  // (i personaggi: headLayerTexture e armsLayerTexture in characters.js)
  // body: (facoltativo) { torso, legs }, texture 50×98 del corpo intero già vestito (bodyLayerTexture):
  // si vedono solo la testa e questo corpo, senza braccia né vestiti.
  // pet: false = senza l'animale (Super Ayo World, sezione Personaggi)
  // petShadow: (facoltativo) [colore, trasparenza] dell'ombra dell'animale, dove anche Ayo ha la sua
  constructor(scene, x, y, equipped = {}, { scale = 4, head = null, arms = null, body = null, pet = true, petShadow = null } = {}) {
    super(scene, x, y);
    this.bodyKeys = { head, arms };
    this.fullBody = body;
    this.layers = new Map();
    this.equipped = Object.fromEntries(SLOTS.map((slot) => [slot, isMultiSlot(slot) ? [] : null]));
    this.breath = 0;

    for (const layer of LAYER_ORDER) {
      // un livello multiplo è un gruppo di immagini, ricreate a ogni cambio
      const object = isMultiSlot(layer.slot)
        ? new Phaser.GameObjects.Container(scene, 0, 0)
        : new Phaser.GameObjects.Image(scene, 0, 0, layer.body ? bodyTextureKey(layer.body) : '__DEFAULT')
          .setOrigin(0.5, 1)
          .setVisible(!layer.slot);
      this.layers.set(layer.body ?? layer.slot, object);
      this.add(object);
    }

    // sotto ai pantaloni corti: le gambe con le mutande (`under`)
    this.underImage = new Phaser.GameObjects.Image(scene, 0, 0, '__DEFAULT').setOrigin(0.5, 1).setVisible(false);
    this.addAt(this.underImage, this.getIndex(this.layers.get('pants')));

    if (body) {
      // sopra la testa, così il collo entra nella scollatura; il busto sopra le gambe
      this.legsImage = new Phaser.GameObjects.Image(scene, 0, 0, body.legs).setOrigin(0.5, 1);
      this.torsoImage = new Phaser.GameObjects.Image(scene, 0, 0, body.torso).setOrigin(0.5, 1);
      this.addAt([this.legsImage, this.torsoImage], 1);
    }

    // versione speciale di Ayo (Ayo Robot, Baby Ayo): un'immagine sola al posto di tutti i livelli
    this.specialImage = new Phaser.GameObjects.Image(scene, 0, 0, '__DEFAULT').setOrigin(0.5, 1).setVisible(false);
    this.add(this.specialImage);

    // animale a lato di Ayo (Gatto), con la sua ombra
    this.showPet = pet;
    this.pet = new Phaser.GameObjects.Container(scene, 0, 0);
    this.petImage = new Phaser.GameObjects.Image(scene, 0, 0, '__DEFAULT').setOrigin(0.5, 1);
    if (petShadow) this.pet.add(new Phaser.GameObjects.Ellipse(scene, 2, -2, 26, 5, hex(petShadow[0]), petShadow[1]));
    this.pet.add(this.petImage);
    this.add(this.pet);

    this.setEquipped(equipped);
    this.setScale(scale);
    scene.add.existing(this);
  }

  // Cambia un solo slot senza ricreare lo sprite. null = slot vuoto;
  // negli slot multipli si passa la lista completa degli id.
  setSlot(slot, value) {
    this.storeSlot(slot, value);
    this.redraw();
    return this;
  }

  setEquipped(equipped) {
    for (const slot of SLOTS) this.storeSlot(slot, equipped?.[slot] ?? null);
    this.redraw();
    return this;
  }

  getEquipped() {
    return copyEquipped(this.equipped);
  }

  storeSlot(slot, value) {
    if (!SLOTS.includes(slot)) {
      console.warn(`Slot sconosciuto: ${slot}`);
      return;
    }
    const ids = wornIds({ [slot]: value }, slot).filter((id) => {
      const ok = getItem(id)?.slot === slot;
      if (!ok) console.warn(`Oggetto "${id}" non utilizzabile nello slot ${slot}`);
      return ok;
    });
    this.equipped[slot] = isMultiSlot(slot) ? ids : ids[0] ?? null;
  }

  // Aggiorna tutti i livelli in base a this.equipped.
  redraw() {
    const pet = this.showPet ? getItem(this.equipped.pet) : null;
    this.pet.setVisible(Boolean(pet && hasArt(this.scene, pet.image)));
    if (this.pet.visible) {
      applyTexture(this.petImage, pet.image, pet.tint);
      this.pet.x = pet.dx ?? 0;
    }

    // versione speciale (solo per Ayo, non per i personaggi con la loro testa): si vede solo lei
    const special = this.bodyKeys.head || this.fullBody ? null : specialWorn(this.equipped);
    const specialArt = special && hasArt(this.scene, special.image);
    this.specialImage.setVisible(Boolean(specialArt));
    this.underImage.setVisible(false);
    if (specialArt) {
      applyTexture(this.specialImage, special.image, special.tint);
      for (const object of this.layers.values()) {
        if (object instanceof Phaser.GameObjects.Container) object.removeAll(true);
        object.setVisible(false);
      }
      this.legsImage?.setVisible(false);
      this.torsoImage?.setVisible(false);
      return;
    }
    this.legsImage?.setVisible(true);
    this.torsoImage?.setVisible(true);
    for (const object of this.layers.values()) if (object instanceof Phaser.GameObjects.Container) object.setVisible(true);

    const outfit = getItem(this.equipped.outfit);
    const shown = new Map(); // nome del livello -> [{ image, tint }]
    const show = (name, art) => shown.set(name, [...(shown.get(name) ?? []), art]);
    const hidden = new Set(); // livelli del corpo tolti da un oggetto (`replaces`)
    // anche un outfit può togliere un livello del corpo (Super Ayo ha le sue braccia: `replaces: "arms"`)
    if (outfit && BODY_PARTS[outfit.replaces]) hidden.add(outfit.replaces);

    for (const slot of DRAWN_SLOTS) {
      if (outfitCovering(this.equipped, slot)) {
        const outfitPart = outfit.parts?.[slot];
        if (outfitPart && hasArt(this.scene, outfitPart)) show(slot, { image: outfitPart, tint: outfit.tint });
        continue;
      }
      for (const item of drawOrder(wornItems(this.equipped, slot))) {
        // l'immagine può dipendere da cos'altro indossa (`variants`: il casco con la North Face)
        const image = wornImage(item, this.equipped);
        if (!image || !hasArt(this.scene, image)) continue;
        if (item.beneath === 'pants') {
          if (!this.fullBody && !this.underImage.visible) applyTexture(this.underImage, image, item.tint);
          continue;
        }
        if (BODY_PARTS[item.replaces]) hidden.add(item.replaces);
        show(slot, { image, tint: item.tint });
        if (slot === 'pants' && !this.fullBody && item.under && hasArt(this.scene, item.under)) applyTexture(this.underImage, item.under);
      }
    }

    for (const layer of LAYER_ORDER) {
      const name = layer.body ?? layer.slot;
      const object = this.layers.get(name);
      const arts = shown.get(name) ?? [];
      if (this.fullBody && name !== 'head') {
        // corpo intero: niente braccia né vestiti
        if (object instanceof Phaser.GameObjects.Container) object.removeAll(true);
        object.setVisible(false);
      } else if (object instanceof Phaser.GameObjects.Container) {
        object.removeAll(true);
        for (const art of arts) {
          const image = new Phaser.GameObjects.Image(this.scene, 0, 0, '__DEFAULT').setOrigin(0.5, 1);
          object.add(applyTexture(image, art.image, art.tint));
        }
      } else if (arts.length) {
        applyTexture(object, arts[0].image, arts[0].tint);
      } else if (layer.body && !hidden.has(layer.body)) {
        const key = this.bodyKeys[layer.body] ?? bodyTextureKey(layer.body);
        object.setVisible(true).setTexture(key).clearTint();
      } else {
        object.setVisible(false);
      }
    }
  }

  // Respiro: tutto Ayo (vestiti, scarpe e varianti compresi) e l'animale scendono di 1 pixel a intervalli regolari.
  startIdle() {
    this.stopIdle();
    this.idleTimer = this.scene.time.addEvent({
      delay: BREATH_MS,
      loop: true,
      callback: () => this.setBreath(this.breath ? 0 : 1),
    });
    return this;
  }

  stopIdle() {
    this.idleTimer?.remove();
    this.idleTimer = null;
    this.setBreath(0);
    return this;
  }

  setBreath(offset) {
    this.breath = offset;
    for (const part of this.list) if (part !== this.pet) part.y = offset;
    this.petImage.y = offset; // solo il disegno: la sua ombra resta a terra
  }

  // Saltello di `height` pixel di Ayo (quindi moltiplicati per la scala). L'animale resta a terra.
  hop(height = 4) {
    if (this.hopTween?.isPlaying()) return this;
    const baseY = this.y;
    this.hopTween = this.scene.tweens.add({
      targets: this,
      y: baseY - height * this.scaleY,
      duration: 130,
      ease: 'Quad.easeOut',
      yoyo: true,
      onUpdate: () => { this.pet.y = (baseY - this.y) / this.scaleY; },
      onComplete: () => {
        this.setY(baseY);
        this.pet.y = 0;
      },
    });
    return this;
  }

  // Ferma il saltello (chi lo chiama rimette Ayo al suo posto).
  stopHop() {
    this.hopTween?.remove();
    this.hopTween = null;
    this.pet.y = 0;
    return this;
  }

  destroy(fromScene) {
    this.idleTimer?.remove();
    this.hopTween?.remove();
    super.destroy(fromScene);
  }
}
