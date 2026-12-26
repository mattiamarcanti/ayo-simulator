// Il Cielo Azzurro in piccolo (90×160, piedi di Ayo sulla riga SKY_GROUND come negli sfondi PNG), per la
// miniatura di negozio e guardaroba e per la guida. È lo stesso disegno che `drawSky` di backgrounds.js fa
// nella Home, dove le nuvole si muovono: cambiando quello va cambiato anche questo.
// Non deve importare niente (config.js ha bisogno di Phaser): lo usa anche la guida.

// copiati da COLORS di config.js
const COLORS = {
  skyTop: '#3b7fd9', skyBottom: '#73eff7', grass: '#38b764', grassLight: '#a7f070', white: '#f4f4f4', cloudShade: '#c8ecf8',
};

export const SKY_W = 90;
export const SKY_H = 160;
export const SKY_GROUND = 108;

const BANDS = 8;
const CLOUD = [
  '......2222..........',
  '....22222222.2222...',
  '..2222222222222222..',
  '.222222222222222222.',
  '22222222222222222222',
  '.333333333333333333.',
];
const CLOUDS = [[10, 20, 1], [54, 34, 1], [20, 58, 0.7], [66, 72, 0.7]]; // x, y, grandezza

const rgb = (color) => [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16));

export function drawSkyArt(ctx) {
  const top = rgb(COLORS.skyTop);
  const bottom = rgb(COLORS.skyBottom);
  // cielo a fasce, con il bordo tra una e l'altra a scacchiera
  for (let y = 0; y < SKY_GROUND; y++) {
    const t = (y / SKY_GROUND) * BANDS;
    const band = Math.floor(t);
    for (let x = 0; x < SKY_W; x++) {
      const next = t - band > 0.8 && (x + y) % 2 === 0 ? 1 : 0;
      const k = Math.min(BANDS - 1, band + next) / (BANDS - 1);
      ctx.fillStyle = `rgb(${top.map((v, i) => Math.round(v + (bottom[i] - v) * k)).join(',')})`;
      ctx.fillRect(x, y, 1, 1);
    }
  }
  for (const [cx, cy, size] of CLOUDS) {
    const w = Math.round(CLOUD[0].length * size);
    const h = Math.round(CLOUD.length * size);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const pixel = CLOUD[Math.floor(((y + 0.5) * CLOUD.length) / h)][Math.floor(((x + 0.5) * CLOUD[0].length) / w)];
        if (pixel === '.') continue;
        ctx.fillStyle = pixel === '2' ? COLORS.white : COLORS.cloudShade;
        ctx.fillRect(cx + x, cy + y, 1, 1);
      }
    }
  }
  // prato col bordo chiaro a scacchiera
  ctx.fillStyle = COLORS.grass;
  ctx.fillRect(0, SKY_GROUND, SKY_W, SKY_H - SKY_GROUND);
  ctx.fillStyle = COLORS.grassLight;
  ctx.fillRect(0, SKY_GROUND, SKY_W, 1);
  for (let x = 0; x < SKY_W; x++) ctx.fillRect(x, SKY_GROUND + 1 + (x % 2), 1, 1);
}
