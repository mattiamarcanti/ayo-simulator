import { imagePathsOf, itemTextureKey } from './catalog.js';

const boundsCache = new Map();

// Rettangolo dei pixel non trasparenti di una texture (gli oggetti sono PNG 50×98 quasi vuoti).
// null se la texture è del tutto trasparente, cioè l'oggetto non è ancora stato disegnato.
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
    bounds = maxX >= 0 ? { x: minX, y: minY, width: maxX - minX + 1, height: maxY - minY + 1 } : null;
  } catch (error) {
    console.warn(`Impossibile misurare ${key}`, error);
  }
  boundsCache.set(key, bounds);
  return bounds;
}

// true se l'immagine di un oggetto è caricata e ha almeno un pixel disegnato.
export function hasArt(scene, imagePath) {
  const key = itemTextureKey(imagePath);
  return scene.textures.exists(key) && getTextureBounds(scene, key) !== null;
}

// false per gli oggetti in catalogo il cui PNG è ancora vuoto (disegno in arrivo).
export function itemHasArt(scene, item) {
  if (typeof item.builtin === 'string') return true;
  return imagePathsOf(item).some((path) => hasArt(scene, path));
}
