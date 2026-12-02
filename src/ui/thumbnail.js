import { itemTextureKey } from '../catalog.js';

const boundsCache = new Map();

// Rettangolo dei pixel non trasparenti di una texture (gli oggetti sono PNG 50×98 quasi vuoti).
export function getTextureBounds(scene, key) {
  if (boundsCache.has(key)) return boundsCache.get(key);
  const source = scene.textures.get(key).getSourceImage();
  const { width, height } = source;
  let bounds = { x: 0, y: 0, width, height };
  try {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(source, 0, 0);
    const { data } = ctx.getImageData(0, 0, width, height);
    let minX = width, minY = height, maxX = -1, maxY = -1;
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        if (data[(y * width + x) * 4 + 3] === 0) continue;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
    if (maxX >= 0) bounds = { x: minX, y: minY, width: maxX - minX + 1, height: maxY - minY + 1 };
  } catch (error) {
    console.warn(`Impossibile misurare ${key}`, error);
  }
  boundsCache.set(key, bounds);
  return bounds;
}

// Miniatura di un oggetto: solo la parte disegnata, ingrandita del fattore intero più grande
// che sta in maxWidth × maxHeight, centrata in (cx, cy). Non viene aggiunta alla scena.
export function itemThumbnail(scene, item, cx, cy, maxWidth, maxHeight, maxScale = 3) {
  const key = itemTextureKey(item.image);
  if (!scene.textures.exists(key)) return null;
  const b = getTextureBounds(scene, key);
  const scale = Phaser.Math.Clamp(Math.floor(Math.min(maxWidth / b.width, maxHeight / b.height)), 1, maxScale);
  const image = new Phaser.GameObjects.Image(scene, 0, 0, key)
    .setOrigin(0, 0)
    .setScale(scale)
    .setCrop(b.x, b.y, b.width, b.height);
  image.setPosition(
    Math.round(cx - (b.x + b.width / 2) * scale),
    Math.round(cy - (b.y + b.height / 2) * scale),
  );
  if (item.tint) image.setTint(Phaser.Display.Color.HexStringToColor(item.tint).color);
  return image;
}
