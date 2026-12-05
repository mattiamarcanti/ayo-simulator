import { COLORS, LAYER_ORDER, TEXT_SIZE } from '../config.js';
import { itemTextureKey } from '../catalog.js';
import { backgroundThumbnail } from '../backgrounds.js';
import { getTextureBounds } from '../textures.js';
import { pixelText } from './text.js';

const layerIndex = (slot) => LAYER_ORDER.findIndex((layer) => layer.slot === slot);

// Immagini di un oggetto nell'ordine di disegno (un outfit ne ha una per ogni slot che copre).
function thumbnailImages(item) {
  if (item.image) return [item.image];
  return Object.entries(item.parts ?? {})
    .sort(([a], [b]) => layerIndex(a) - layerIndex(b))
    .map(([, path]) => path);
}

// Miniatura di un oggetto: solo la parte disegnata, ingrandita del fattore intero più grande
// che sta in maxWidth × maxHeight (rimpicciolita se non ci sta neanche a 1×), centrata in (cx, cy).
// Non viene aggiunta alla scena.
// Un oggetto non ancora disegnato (PNG vuoto) mostra un punto di domanda.
export function itemThumbnail(scene, item, cx, cy, maxWidth, maxHeight, maxScale = 3) {
  if (item.slot === 'background') return backgroundThumbnail(scene, item, cx, cy, maxWidth, maxHeight);

  const keys = thumbnailImages(item)
    .map(itemTextureKey)
    .filter((key) => scene.textures.exists(key) && getTextureBounds(scene, key));
  if (!keys.length) {
    return pixelText(scene, cx, cy, '?', { size: TEXT_SIZE.big, color: COLORS.slateLight, add: false }).setOrigin(0.5);
  }

  // rettangolo che contiene tutte le immagini (sono tutte 50×98 e allineate)
  const boxes = keys.map((key) => getTextureBounds(scene, key));
  const x0 = Math.min(...boxes.map((b) => b.x));
  const y0 = Math.min(...boxes.map((b) => b.y));
  const x1 = Math.max(...boxes.map((b) => b.x + b.width));
  const y1 = Math.max(...boxes.map((b) => b.y + b.height));
  const b = { x: x0, y: y0, width: x1 - x0, height: y1 - y0 };

  // per fattori interi; solo se non ci sta neanche a grandezza naturale (es. Babbo Natale col cappello,
  // alto quasi quanto tutto Ayo) si rimpicciolisce quanto basta per stare nella card
  const fit = Math.min(maxWidth / b.width, maxHeight / b.height);
  const scale = fit >= 1 ? Math.min(Math.floor(fit), maxScale) : fit;
  const left = Math.round(cx - (b.x + b.width / 2) * scale);
  const top = Math.round(cy - (b.y + b.height / 2) * scale);
  const images = keys.map((key) => {
    const image = new Phaser.GameObjects.Image(scene, left, top, key)
      .setOrigin(0, 0)
      .setScale(scale)
      .setCrop(b.x, b.y, b.width, b.height);
    if (item.tint) image.setTint(Phaser.Display.Color.HexStringToColor(item.tint).color);
    return image;
  });
  return images.length === 1 ? images[0] : new Phaser.GameObjects.Container(scene, 0, 0, images);
}
