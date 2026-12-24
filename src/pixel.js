// Piccolo kit per disegnare pixel art nel codice, pixel per pixel, su un canvas 2D.
// Tutto è a coordinate intere: niente antialiasing, così le texture restano nitide.

// Generatore casuale con seme: lo stesso seme disegna sempre lo stesso sfondo.
export function makeRng(seed = 1) {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  next.int = (min, max) => Math.floor(min + next() * (max - min + 1));
  next.pick = (list) => list[Math.floor(next() * list.length)];
  next.chance = (p) => next() < p;
  return next;
}

export class PixelCanvas {
  constructor(w, h) {
    this.w = w;
    this.h = h;
    this.canvas = document.createElement('canvas');
    this.canvas.width = w;
    this.canvas.height = h;
    this.ctx = this.canvas.getContext('2d', { willReadFrequently: true });
    this.ctx.imageSmoothingEnabled = false;
    this.ox = 0;
    this.oy = 0;
  }

  // Sposta l'origine (per disegnare i fotogrammi uno accanto all'altro).
  at(ox, oy = 0) {
    this.ox = ox;
    this.oy = oy;
    return this;
  }

  rect(x, y, w, h, color) {
    w = Math.round(w);
    h = Math.round(h);
    if (w <= 0 || h <= 0 || !color) return this;
    this.ctx.fillStyle = color;
    this.ctx.fillRect(Math.round(this.ox + x), Math.round(this.oy + y), w, h);
    return this;
  }

  px(x, y, color) {
    return this.rect(x, y, 1, 1, color);
  }

  circle(cx, cy, r, color) {
    for (let dy = -r; dy <= r; dy++) {
      const dx = Math.floor(Math.sqrt(r * r - dy * dy) + 0.35);
      this.rect(cx - dx, cy + dy, dx * 2 + 1, 1, color);
    }
    return this;
  }

  // Come circle, ma senza il pixel che sporge in cima, in fondo e ai lati: più tondo da grande.
  disc(cx, cy, r, color) {
    for (let y = -r; y <= r; y++) {
      const w = Math.min(r, Math.round(Math.sqrt((r + 0.4) ** 2 - y * y)));
      this.rect(cx - w, cy + y, w * 2 + 1, 1, color);
    }
    return this;
  }

  ellipse(cx, cy, rx, ry, color) {
    for (let dy = -ry; dy <= ry; dy++) {
      const dx = Math.round(rx * Math.sqrt(Math.max(0, 1 - (dy * dy) / (ry * ry))));
      this.rect(cx - dx, cy + dy, dx * 2 + 1, 1, color);
    }
    return this;
  }

  // Anello pieno tra i raggi r0 e r1.
  ring(cx, cy, r0, r1, color) {
    for (let dy = -r1; dy <= r1; dy++) {
      for (let dx = -r1; dx <= r1; dx++) {
        const d = Math.sqrt(dx * dx + dy * dy);
        if (d >= r0 && d <= r1) this.px(cx + dx, cy + dy, color);
      }
    }
    return this;
  }

  line(x0, y0, x1, y1, color) {
    x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1);
    const dx = Math.abs(x1 - x0);
    const dy = -Math.abs(y1 - y0);
    const sx = x0 < x1 ? 1 : -1;
    const sy = y0 < y1 ? 1 : -1;
    let err = dx + dy;
    for (;;) {
      this.px(x0, y0, color);
      if (x0 === x1 && y0 === y1) break;
      const e2 = 2 * err;
      if (e2 >= dy) { err += dy; x0 += sx; }
      if (e2 <= dx) { err += dx; y0 += sy; }
    }
    return this;
  }

  // Poligono pieno (scanline), punti come [[x, y], ...].
  poly(points, color) {
    const ys = points.map((p) => p[1]);
    const minY = Math.floor(Math.min(...ys));
    const maxY = Math.ceil(Math.max(...ys));
    for (let y = minY; y <= maxY; y++) {
      const xs = [];
      for (let i = 0; i < points.length; i++) {
        const [ax, ay] = points[i];
        const [bx, by] = points[(i + 1) % points.length];
        if ((ay <= y + 0.5 && by > y + 0.5) || (by <= y + 0.5 && ay > y + 0.5)) {
          xs.push(ax + ((y + 0.5 - ay) * (bx - ax)) / (by - ay));
        }
      }
      xs.sort((a, b) => a - b);
      for (let i = 0; i + 1 < xs.length; i += 2) {
        const x0 = Math.round(xs[i]);
        this.rect(x0, y, Math.round(xs[i + 1]) - x0, 1, color);
      }
    }
    return this;
  }

  // Poligono pieno con un contorno di un pixel tutto intorno.
  polyOutlined(points, color, outline) {
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) this.poly(points.map(([x, y]) => [x + dx, y + dy]), outline);
    return this.poly(points, color);
  }

  // Scacchiera di due colori (retinatura per le sfumature).
  dither(x, y, w, h, color, phase = 0) {
    for (let j = 0; j < h; j++) {
      for (let i = (j + phase) % 2; i < w; i += 2) this.px(x + i, y + j, color);
    }
    return this;
  }

  // Bordo di 1 pixel attorno a tutto ciò che è disegnato (contorno classico della pixel art).
  // Con frameW il bordo non sconfina nel fotogramma accanto.
  outline(color, frameW = this.w) {
    const { w, h, ctx } = this;
    const img = ctx.getImageData(0, 0, w, h);
    const d = img.data;
    const solid = (x, y) => d[(y * w + x) * 4 + 3] > 0;
    const marks = [];
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (solid(x, y)) continue;
        const f0 = Math.floor(x / frameW) * frameW;
        const f1 = f0 + frameW - 1;
        if ((x > f0 && solid(x - 1, y)) || (x < f1 && solid(x + 1, y))
          || (y > 0 && solid(x, y - 1)) || (y < h - 1 && solid(x, y + 1))) marks.push([x, y]);
      }
    }
    ctx.fillStyle = color;
    for (const [x, y] of marks) ctx.fillRect(x, y, 1, 1);
    return this;
  }
}

// Crea (una volta sola) una texture con `frames` fotogrammi fw × fh affiancati.
// draw(p, i) disegna il fotogramma i con l'origine già spostata. I fotogrammi si chiamano 0, 1, 2...
export function makeSheet(scene, key, fw, fh, frames, draw, { outline = null } = {}) {
  if (scene.textures.exists(key)) return key;
  const p = new PixelCanvas(fw * frames, fh);
  for (let i = 0; i < frames; i++) {
    p.at(i * fw, 0);
    draw(p, i);
  }
  p.at(0, 0);
  if (outline) p.outline(outline, fw);
  const texture = scene.textures.addCanvas(key, p.canvas);
  for (let i = 0; i < frames; i++) texture.add(i, 0, i * fw, 0, fw, fh);
  return key;
}

// Texture da una "stringa disegno": ogni carattere è un pixel, '.' trasparente.
export function makeFromRows(scene, key, rows, palette, { outline = null } = {}) {
  return makeSheet(scene, key, rows[0].length, rows.length, 1, (p) => {
    rows.forEach((row, y) => {
      for (let x = 0; x < row.length; x++) {
        const color = palette[row[x]];
        if (color) p.px(x, y, color);
      }
    });
  }, { outline });
}

// Schiarisce o scurisce un colore '#rrggbb' (amount tra -1 e 1).
export function shade(color, amount) {
  const n = parseInt(color.slice(1), 16);
  const ch = (v) => {
    const out = amount >= 0 ? v + (255 - v) * amount : v * (1 + amount);
    return Math.max(0, Math.min(255, Math.round(out)));
  };
  const r = ch((n >> 16) & 255);
  const g = ch((n >> 8) & 255);
  const b = ch(n & 255);
  return `#${((r << 16) | (g << 8) | b).toString(16).padStart(6, '0')}`;
}

// Colore intermedio tra a e b (t tra 0 e 1).
export function mix(a, b, t) {
  const na = parseInt(a.slice(1), 16);
  const nb = parseInt(b.slice(1), 16);
  const c = (s) => Math.round(((na >> s) & 255) * (1 - t) + ((nb >> s) & 255) * t);
  return `#${((c(16) << 16) | (c(8) << 8) | c(0)).toString(16).padStart(6, '0')}`;
}
