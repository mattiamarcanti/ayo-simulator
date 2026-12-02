import { BODY_PARTS, LAYER_ORDER, SLOTS, UPPER_BODY_LAYERS, bodyTextureKey } from '../config.js';
import { getItem, itemTextureKey } from '../catalog.js';

const BREATH_MS = 700;

function applyItemTexture(image, item) {
  image.setTexture(itemTextureKey(item.image));
  if (item.tint) image.setTint(Phaser.Display.Color.HexStringToColor(item.tint).color);
  else image.clearTint();
  return image;
}

// Ayo composto dai livelli PNG, nell'ordine di LAYER_ORDER.
// L'origine del Container è in basso al centro del riquadro 50×98 (sotto i piedi).
// `scale` deve essere un intero, così i pixel restano nitidi.
//
// Di solito un oggetto si disegna sopra il corpo, nel livello del suo slot. Un oggetto con
// `"replaces": "head"` (es. il passamontagna) prende invece il posto di quel livello del corpo:
// la testa sparisce e l'oggetto viene disegnato nella sua posizione, sotto i vestiti.
export class AyoSprite extends Phaser.GameObjects.Container {
  constructor(scene, x, y, equipped = {}, { scale = 4 } = {}) {
    super(scene, x, y);
    this.layers = new Map();
    this.equipped = Object.fromEntries(SLOTS.map((slot) => [slot, null]));
    this.breath = 0;

    for (const layer of LAYER_ORDER) {
      const key = layer.body ? bodyTextureKey(layer.body) : '__DEFAULT';
      const image = new Phaser.GameObjects.Image(scene, 0, 0, key).setOrigin(0.5, 1);
      if (layer.slot) image.setVisible(false);
      this.layers.set(layer.body ?? layer.slot, image);
      this.add(image);
    }

    this.setEquipped(equipped);
    this.setScale(scale);
    scene.add.existing(this);
  }

  // Cambia un solo slot senza ricreare lo sprite. itemId null = slot vuoto.
  setSlot(slot, itemId) {
    const image = this.layers.get(slot);
    if (!image || !SLOTS.includes(slot)) {
      console.warn(`Slot sconosciuto: ${slot}`);
      return this;
    }

    const item = getItem(itemId);
    const key = item && itemTextureKey(item.image);
    if (!item || item.slot !== slot || !this.scene.textures.exists(key)) {
      if (itemId != null) console.warn(`Oggetto "${itemId}" non utilizzabile nello slot ${slot}`);
      this.equipped[slot] = null;
      image.setVisible(false);
      this.applyBody();
      return this;
    }

    this.equipped[slot] = item.id;
    if (BODY_PARTS[item.replaces]) {
      image.setVisible(false); // disegnato al posto del livello del corpo, vedi applyBody()
    } else {
      applyItemTexture(image.setVisible(true), item);
    }
    this.applyBody();
    return this;
  }

  // Ogni livello del corpo mostra la sua immagine, oppure quella dell'oggetto indossato che lo sostituisce.
  applyBody() {
    for (const part of Object.keys(BODY_PARTS)) {
      const image = this.layers.get(part);
      const replacement = Object.values(this.equipped)
        .map(getItem)
        .find((item) => item?.replaces === part);
      if (replacement) {
        applyItemTexture(image, replacement);
      } else {
        image.setTexture(bodyTextureKey(part)).clearTint();
      }
    }
  }

  setEquipped(equipped) {
    for (const slot of SLOTS) this.setSlot(slot, equipped?.[slot] ?? null);
    return this;
  }

  getEquipped() {
    return { ...this.equipped };
  }

  // Respiro: la parte alta del corpo scende di 1 pixel a intervalli regolari.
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
    for (const name of UPPER_BODY_LAYERS) this.layers.get(name).y = offset;
  }

  // Saltello di `height` pixel di Ayo (quindi moltiplicati per la scala).
  hop(height = 4) {
    if (this.hopTween?.isPlaying()) return this;
    const baseY = this.y;
    this.hopTween = this.scene.tweens.add({
      targets: this,
      y: baseY - height * this.scaleY,
      duration: 130,
      ease: 'Quad.easeOut',
      yoyo: true,
      onComplete: () => this.setY(baseY),
    });
    return this;
  }

  destroy(fromScene) {
    this.idleTimer?.remove();
    this.hopTween?.remove();
    super.destroy(fromScene);
  }
}
