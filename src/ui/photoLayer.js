// Foto dentro una schermata di Phaser. Phaser disegna a 1 pixel per punto dello schermo, quindi una foto piccola
// verrebbe sgranata: qui è un <img> alla risoluzione vera del telefono, messo SOTTO la tela di Phaser (che è
// trasparente, come per il 3D di Ayo Kart). La scena non deve disegnare niente sopra alla foto: lascia un buco
// nello sfondo (holePanel). Finestre, avvisi e dissolvenze della scena restano così sopra alle foto.
import { hex } from '../utils.js';

const ZOOM = 1.25; // le foto si vedono piccole: si taglia un po' di prato ai bordi

export class PhotoLayer {
  constructor(scene) {
    this.canvas = scene.game.canvas;
    this.images = new Map(); // percorso -> <img>, tenuti per non riscaricarli a ogni tocco
    this.root = document.createElement('div');
    Object.assign(this.root.style, { position: 'absolute', inset: '0', overflow: 'hidden', pointerEvents: 'none' });
    Object.assign(this.canvas.style, { position: 'relative', zIndex: '1' });
    this.canvas.parentElement.insertBefore(this.root, this.canvas);
    scene.events.once('shutdown', () => this.root.remove());
  }

  // photos: [{ src, x, y, w, h }] in punti dello schermo; prende il posto di quelle di prima.
  show(photos) {
    this.root.replaceChildren(...photos.map(({ src, x, y, w, h }) => {
      const frame = document.createElement('div');
      Object.assign(frame.style, { position: 'absolute', left: `${x}px`, top: `${y}px`, width: `${w}px`, height: `${h}px`, overflow: 'hidden' });
      const img = this.load(src);
      Object.assign(img.style, { width: '100%', height: '100%', objectFit: 'cover', transform: `scale(${ZOOM})` });
      frame.append(img);
      return frame;
    }));
  }

  load(src) {
    if (!this.images.has(src)) {
      const img = new Image();
      img.alt = '';
      img.src = `./${src}`;
      this.images.set(src, img);
    }
    return this.images.get(src);
  }
}

// Riquadro con gli angoli tondi e dei buchi rettangolari (holes: [{ x, y, w, h }], uno sotto l'altro).
export function holePanel(g, x, y, w, h, radius, color, holes = []) {
  g.fillStyle(hex(color));
  if (!holes.length) return g.fillRoundedRect(x, y, w, h, radius);
  let top = y;
  holes.forEach((hole, i) => {
    g.fillRoundedRect(x, top, w, hole.y - top, i ? 0 : { tl: radius, tr: radius, bl: 0, br: 0 });
    g.fillRect(x, hole.y, hole.x - x, hole.h);
    g.fillRect(hole.x + hole.w, hole.y, x + w - hole.x - hole.w, hole.h);
    top = hole.y + hole.h;
  });
  return g.fillRoundedRect(x, top, w, y + h - top, { tl: 0, tr: 0, bl: radius, br: radius });
}
