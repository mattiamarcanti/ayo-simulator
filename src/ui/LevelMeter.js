// Livello di Ayo: numero del livello, barra dei punti aura fatti nel livello e "fatti/servono" (es. "120/250").
// Due forme:
// - badge: true (Home) — riquadro viola con "LV" e il numero, a sinistra; barra e numeri a destra, spostati
//   in verticale di `barDy` (così sopra la barra c'è posto per il titolo del gioco)
// - badge: false (Risultati) — "LV3" piccolo, barra e numeri tutti su una riga
// (x, y) = bordo sinistro, centro in verticale. `width` = larghezza totale.
import { COLORS, TEXT_SIZE } from '../config.js';
import { levelInfo } from '../save.js';
import { hex } from '../utils.js';
import { pixelText } from './text.js';

export const BADGE_W = 36;
export const BADGE_H = 32;
const BAR_H = 8;
const GAP = 6;
const CHAR = TEXT_SIZE.small; // larghezza di un carattere piccolo
// spazio sempre lasciato ai numeri a destra della barra: "99999/99999" (fino al livello 18, che chiede
// 98526 aura; più avanti la barra si accorcia da sola)
const NUMBERS_CHARS = 11;

export class LevelMeter extends Phaser.GameObjects.Container {
  constructor(scene, x, y, width, aura, { badge = true, barDy = 0 } = {}) {
    super(scene, Math.round(x), Math.round(y));
    this.totalW = width;
    this.withBadge = badge;
    this.barDy = barDy;

    this.g = new Phaser.GameObjects.Graphics(scene);
    this.add(this.g);
    if (badge) {
      this.lvText = pixelText(scene, BADGE_W / 2, -8, 'LV', { size: TEXT_SIZE.small, color: COLORS.white, add: false })
        .setOrigin(0.5);
      this.levelText = pixelText(scene, BADGE_W / 2, 5, '', { size: TEXT_SIZE.normal, color: COLORS.white, add: false })
        .setOrigin(0.5);
      this.add([this.lvText, this.levelText]);
    } else {
      this.levelText = pixelText(scene, 0, 1, '', { size: TEXT_SIZE.small, color: COLORS.purple, add: false })
        .setOrigin(0, 0.5);
      this.add(this.levelText);
    }
    this.numbers = pixelText(scene, 0, barDy + 1, '', { size: TEXT_SIZE.small, color: COLORS.mist, add: false })
      .setOrigin(0, 0.5);
    this.add(this.numbers);

    this.setAura(aura);
    scene.add.existing(this);
  }

  // Ridisegna per un totale di punti aura (anche decimale, durante le animazioni). Restituisce levelInfo.
  setAura(aura) {
    const info = levelInfo(aura);
    this.info = info;
    this.levelText.setText(this.withBadge ? String(info.level) : `LV${info.level}`);
    // col badge, dal livello 100 in su il numero non ci sta a 16 px
    if (this.withBadge) this.levelText.setFontSize(info.level >= 100 ? TEXT_SIZE.small : TEXT_SIZE.normal);
    this.numbers.setText(`${info.into}/${info.need}`);

    // la barra lascia ai numeri lo spazio di NUMBERS_CHARS caratteri (o di più, se servisse): i numeri stanno
    // subito dopo la barra e anche quando diventano grandi non toccano le monete
    const numbersW = Math.max(NUMBERS_CHARS, String(info.need).length * 2 + 1) * CHAR;
    const barX = this.withBadge ? BADGE_W + 8 : (String(info.level).length + 2) * CHAR + GAP;
    const barW = Math.max(24, this.totalW - barX - GAP - numbersW);
    this.numbers.x = barX + barW + GAP;
    const barY = this.barDy - BAR_H / 2;
    const inner = barW - 2;
    const fill = Math.round((inner * info.into) / info.need);

    const g = this.g.clear();
    if (this.withBadge) {
      g.fillStyle(hex(COLORS.plumDark)).fillRoundedRect(0, -BADGE_H / 2 + 2, BADGE_W, BADGE_H, 6); // ombra
      g.fillStyle(hex(COLORS.purple)).fillRoundedRect(0, -BADGE_H / 2, BADGE_W, BADGE_H - 2, 6);
      g.fillStyle(0xffffff, 0.25).fillRect(4, -BADGE_H / 2 + 2, BADGE_W - 8, 2); // riflesso
    }
    // fondo della barra: nella Home sta sull'intestazione scura, nei Risultati sul pannello grigio
    g.fillStyle(hex(this.withBadge ? COLORS.slate : COLORS.ink)).fillRect(barX, barY, barW, BAR_H);
    g.fillStyle(hex(COLORS.purple)).fillRect(barX + 1, barY + 1, fill, BAR_H - 2);
    if (fill > 2) g.fillStyle(0xffffff, 0.35).fillRect(barX + 1, barY + 1, fill, 2);
    return info;
  }

  // Il numero del livello fa un saltello (quando si sale di livello).
  pop() {
    this.scene.tweens.add({ targets: this.levelText, scale: 1.6, duration: 160, yoyo: true, ease: 'Quad.easeOut' });
  }
}
