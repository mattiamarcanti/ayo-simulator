// Sfondi della Home (slot "background" del catalogo).
//
// Uno sfondo può essere:
// - "builtin": disegnato nel codice (per ora solo "sky", il cielo azzurro col prato);
// - "image": un PNG in pixel art, ingrandito per un fattore intero fino a coprire tutta l'area,
//   allineato in basso al centro (i bordi in eccesso vengono tagliati).
import { COLORS } from './config.js';
import { itemTextureKey } from './catalog.js';
import { iconKey } from './ui/icons.js';
import { hex } from './utils.js';

const BUILTIN = {
  sky: drawSky,
};

// Disegna lo sfondo `item` nel rettangolo { x, y, w, h }.
// `groundY` è la riga su cui poggiano i piedi di Ayo (usata dagli sfondi disegnati nel codice).
// Restituisce un Container (non aggiunto alla scena) con un metodo animate(delta) per le animazioni.
export function createBackground(scene, item, rect, groundY) {
  const container = new Phaser.GameObjects.Container(scene, 0, 0);
  container.animate = () => {};

  const key = item?.image && itemTextureKey(item.image);
  if (key && scene.textures.exists(key)) {
    container.add(coverImage(scene, key, rect));
  } else {
    const draw = BUILTIN[item?.builtin] ?? drawSky;
    draw(scene, container, rect, groundY);
  }
  return container;
}

function coverImage(scene, key, { x, y, w, h }) {
  const { width: iw, height: ih } = scene.textures.get(key).getSourceImage();
  const scale = Math.max(1, Math.ceil(Math.max(w / iw, h / ih)));
  const cropW = Math.min(iw, Math.ceil(w / scale));
  const cropH = Math.min(ih, Math.ceil(h / scale));
  return new Phaser.GameObjects.Image(scene, Math.round(x + w / 2), y + h, key)
    .setOrigin(0.5, 1)
    .setScale(scale)
    .setCrop(Math.floor((iw - cropW) / 2), ih - cropH, cropW, cropH);
}

// Cielo a fasce, prato con bordo a scacchiera e due nuvole che scorrono.
function drawSky(scene, container, { x, y, w, h }, groundY) {
  const g = new Phaser.GameObjects.Graphics(scene);
  container.add(g);

  const bands = 8;
  const top = Phaser.Display.Color.ValueToColor(hex(COLORS.skyTop));
  const bottom = Phaser.Display.Color.ValueToColor(hex(COLORS.skyBottom));
  for (let i = 0; i < bands; i++) {
    const c = Phaser.Display.Color.Interpolate.ColorWithColor(top, bottom, bands - 1, i);
    const y0 = Math.round(y + ((groundY - y) * i) / bands);
    const y1 = Math.round(y + ((groundY - y) * (i + 1)) / bands);
    g.fillStyle(Phaser.Display.Color.GetColor(c.r, c.g, c.b));
    g.fillRect(x, y0, w, y1 - y0);
  }

  g.fillStyle(hex(COLORS.grass));
  g.fillRect(x, groundY, w, y + h - groundY);
  g.fillStyle(hex(COLORS.grassLight));
  g.fillRect(x, groundY, w, 4);
  for (let px = x; px < x + w; px += 8) {
    g.fillRect(px, groundY + 4, 4, 4);
    g.fillRect(px + 4, groundY + 8, 4, 4);
  }

  const skyTop = y + 12;
  const skyBottom = groundY - 48;
  if (skyBottom <= skyTop) return;

  const clouds = [];
  for (let i = 0; i < 2; i++) {
    const cloud = new Phaser.GameObjects.Image(scene, 0, 0, iconKey('cloud')).setScale(3 - i);
    cloud.x = Phaser.Math.Between(x, x + w);
    cloud.y = Math.round(Phaser.Math.Linear(skyTop, skyBottom, i === 0 ? 0.15 : 0.6));
    cloud.speed = i === 0 ? 7 : 4; // pixel al secondo
    clouds.push(cloud);
  }
  container.add(clouds);
  container.animate = (delta) => {
    for (const cloud of clouds) {
      cloud.x += (cloud.speed * delta) / 1000;
      if (cloud.x - cloud.displayWidth / 2 > x + w) cloud.x = x - cloud.displayWidth / 2;
    }
  };
}

// Miniatura di uno sfondo per le card di negozio e guardaroba, centrata in (cx, cy).
export function backgroundThumbnail(scene, item, cx, cy, maxWidth, maxHeight) {
  const w = Math.min(maxWidth, 48);
  const h = Math.min(maxHeight, 48);
  const rect = { x: Math.round(cx - w / 2), y: Math.round(cy - h / 2), w, h };

  const thumb = new Phaser.GameObjects.Container(scene, 0, 0);
  const frame = new Phaser.GameObjects.Graphics(scene);
  frame.fillStyle(hex(COLORS.ink));
  frame.fillRect(rect.x - 2, rect.y - 2, w + 4, h + 4);
  thumb.add(frame);

  const key = item?.image && itemTextureKey(item.image);
  if (key && scene.textures.exists(key)) {
    const { width: iw, height: ih } = scene.textures.get(key).getSourceImage();
    // un quadrato preso dal basso al centro dell'immagine, rimpicciolito fino a w × h
    const side = Math.min(iw, ih);
    const cropX = Math.floor((iw - side) / 2);
    const cropY = ih - side;
    const sx = w / side;
    const sy = h / side;
    // con setCrop l'immagine resta posizionata come se fosse intera
    const image = new Phaser.GameObjects.Image(scene, rect.x - cropX * sx, rect.y - cropY * sy, key)
      .setOrigin(0, 0)
      .setScale(sx, sy)
      .setCrop(cropX, cropY, side, side);
    thumb.add(image);
  } else {
    drawMiniSky(scene, thumb, rect);
  }
  return thumb;
}

function drawMiniSky(scene, container, { x, y, w, h }) {
  const g = new Phaser.GameObjects.Graphics(scene);
  const groundY = y + Math.round(h * 0.7);
  g.fillStyle(hex(COLORS.skyTop));
  g.fillRect(x, y, w, Math.round((groundY - y) / 2));
  g.fillStyle(hex(COLORS.skyBottom));
  g.fillRect(x, y + Math.round((groundY - y) / 2), w, groundY - y - Math.round((groundY - y) / 2));
  g.fillStyle(hex(COLORS.grass));
  g.fillRect(x, groundY, w, y + h - groundY);
  g.fillStyle(hex(COLORS.grassLight));
  g.fillRect(x, groundY, w, 2);
  const cloud = new Phaser.GameObjects.Image(scene, x + Math.round(w * 0.4), y + 10, iconKey('cloud'));
  container.add([g, cloud]);
}
