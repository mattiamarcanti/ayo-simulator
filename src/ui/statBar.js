// Barra di una statistica (0-100), come nella sezione Personaggi. I punti in più di Ayo (handshake)
// sono l'ultimo pezzo della barra, in viola (COLORS.purple).
import { COLORS } from '../config.js';
import { hex } from '../utils.js';

export const STAT_BAR_H = 8;

// Colore della barra secondo il valore.
export const statColor = (value) => (value >= 80 ? '#7dff6b' : value >= 65 ? '#ffd23f' : '#ff8a5a');

// Disegna la barra in `g` (Graphics) con l'angolo in alto a sinistra in (x, y).
// `value` è il valore totale (bonus compreso), `bonus` la parte viola; possono essere decimali (animazioni).
// `colorValue` sceglie il colore della barra (di solito il valore stesso).
export function drawStatBar(g, x, y, width, value, bonus = 0, colorValue = value) {
  const inner = width - 2;
  const fill = Math.round((inner * Math.max(0, Math.min(100, value))) / 100);
  g.fillStyle(hex(COLORS.ink)).fillRect(x, y, width, STAT_BAR_H);
  g.fillStyle(hex(statColor(colorValue))).fillRect(x + 1, y + 1, fill, STAT_BAR_H - 2);
  if (bonus > 0) {
    const extra = Math.min(fill, Math.max(2, Math.round((inner * bonus) / 100)));
    g.fillStyle(hex(COLORS.purple)).fillRect(x + 1 + fill - extra, y + 1, extra, STAT_BAR_H - 2);
  }
}
