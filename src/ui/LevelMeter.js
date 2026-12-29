// Livello di Ayo: numero del livello, barra dei punti aura fatti nel livello e "fatti/servono" (es. "120/250").
// Due forme:
// Il colore dipende dal livello (LEVEL_COLORS in config.js: viola, dal 10 blu elettrico, dal 15 oro,
// dal 20 rosso infuocato).
// - badge: true (Home) — riquadro colorato con "LV" e il numero, a sinistra; barra e numeri a destra, spostati
//   in verticale di `barDy` (così sopra la barra c'è posto per il titolo del gioco)
// - badge: false (Risultati) — "LV3" piccolo, barra e numeri tutti su una riga
// (x, y) = bordo sinistro, centro in verticale. `width` = larghezza totale.
import { tr } from '../i18n.js';
import { COLORS, TEXT_SIZE, levelColors } from '../config.js';
import { levelInfo } from '../save.js';
import { hex } from '../utils.js';
import { pixelText } from './text.js';

// Riquadro largo 36: "LV" disegnato è largo 14 px e il numero da 16 px 30 (o 14 se ha una cifra), larghezze
// pari, quindi in un riquadro pari stanno perfettamente al centro.
export const BADGE_W = 36;
export const BADGE_H = 32;
const FACE_H = BADGE_H - 2; // il riquadro colorato; sotto, 2 px di ombra
// Posizione delle scritte nel riquadro (dal suo centro; x = centro del testo, y = bordo alto del testo):
// "LV" sopra e il numero sotto, centrati in orizzontale e in verticale (misurati sui pixel disegnati).
// (x misurate sui pixel disegnati: così "LV" e il numero hanno lo stesso margine a destra e a sinistra)
const LV_X = 0;
const NUMBER_X = 1;
const LV_Y = -12;
const NUMBER_Y = -2;
const NUMBER_SMALL_Y = 2; // numero da 8 px (dal livello 100)
// Sopra la fiamma le scritte hanno un bordo scuro di 1 px: copie scure spostate di 1 px in ogni direzione
// (il bordo di Phaser, setStroke, mangerebbe i pixel delle lettere e le sposterebbe).
const OUTLINE = [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]];
const BAR_H = 8;
const GAP = 6;
const CHAR = TEXT_SIZE.small; // larghezza di un carattere piccolo
// spazio sempre lasciato ai numeri a destra della barra: "99999/99999" (fino al livello 18, che chiede
// 98526 aura; più avanti la barra si accorcia da sola)
const NUMBERS_CHARS = 11;

// Fiamma nel riquadro (livelli con `flame` in LEVEL_COLORS): pixel art a quadretti di FLAME_PX, che sale dal
// fondo del riquadro. FLAME_BASE = altezza delle lingue di fuoco per colonna (in quadretti, 18 colonne,
// tante quanti i quadretti nella larghezza del riquadro):
// fuori arancione, dentro giallo, al centro quasi bianco. Ogni FLAME_MS le lingue cambiano un po' altezza.
const FLAME_PX = 2;
const FLAME_BASE = [6, 9, 12, 10, 13, 14, 11, 9, 13, 14, 12, 10, 14, 12, 10, 13, 9, 6];
const FLAME_COLORS = ['#ff7f11', '#ffc21f', '#fff1a8']; // fuori, in mezzo, al centro
const FLAME_INNER = [0, 4, 8]; // di quanti quadretti è più bassa ogni fiamma rispetto a quella fuori
const FLAME_MS = 110;

export class LevelMeter extends Phaser.GameObjects.Container {
  constructor(scene, x, y, width, aura, { badge = true, barDy = 0 } = {}) {
    super(scene, Math.round(x), Math.round(y));
    this.totalW = width;
    this.withBadge = badge;
    this.barDy = barDy;

    this.g = new Phaser.GameObjects.Graphics(scene);
    this.add(this.g);
    if (badge) {
      // il riquadro è un Container a sé, col centro nel suo punto (0, 0): così si ingrandisce tutto insieme
      // (pop) restando al suo posto. Dentro: riquadro, fiamma, scritte.
      this.badge = new Phaser.GameObjects.Container(scene, Math.floor(BADGE_W / 2), -1);
      this.badgeG = new Phaser.GameObjects.Graphics(scene);
      this.flameG = new Phaser.GameObjects.Graphics(scene);
      this.lvText = pixelText(scene, LV_X, LV_Y, 'LV', { size: TEXT_SIZE.small, color: COLORS.white, add: false })
        .setOrigin(0.5, 0);
      this.levelText = pixelText(scene, NUMBER_X, NUMBER_Y, '', { size: TEXT_SIZE.normal, color: COLORS.white, add: false })
        .setOrigin(0.5, 0);
      this.outlines = [this.lvText, this.levelText].map((t) => OUTLINE.map(([dx, dy]) =>
        pixelText(scene, t.x + dx, t.y + dy, t.text, { size: TEXT_SIZE.small, add: false }).setOrigin(0.5, 0)));
      this.badge.add([this.badgeG, this.flameG, ...this.outlines.flat(), this.lvText, this.levelText]);
      this.add(this.badge);
      this.flameTimer = scene.time.addEvent({ delay: FLAME_MS, loop: true, callback: () => this.drawFlame() });
      this.once('destroy', () => this.flameTimer.remove());
    } else {
      this.levelText = pixelText(scene, 0, 1, '', { size: TEXT_SIZE.small, add: false })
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
    this.levelText.setText(this.withBadge ? String(info.level) : `${tr('LV')}${info.level}`);
    // col badge, dal livello 100 in su il numero non ci sta a 16 px
    if (this.withBadge) {
      const small = info.level >= 100;
      this.levelText.setFontSize(small ? TEXT_SIZE.small : TEXT_SIZE.normal).setY(small ? NUMBER_SMALL_Y : NUMBER_Y);
    }
    this.numbers.setText(`${info.into}/${info.need}`);
    const colors = levelColors(info.level);
    if (this.withBadge) {
      this.flaming = Boolean(colors.flame);
      [this.lvText, this.levelText].forEach((t, i) => {
        t.setColor(colors.text);
        // sopra la fiamma le scritte hanno il bordo scuro, così si leggono
        this.outlines[i].forEach((o, k) => {
          o.setText(t.text).setFontSize(t.style.fontSize).setColor(colors.dark).setVisible(this.flaming)
            .setPosition(t.x + OUTLINE[k][0], t.y + OUTLINE[k][1]);
        });
      });
      this.drawFlame();
    } else {
      this.levelText.setColor(colors.color);
    }

    // la barra lascia ai numeri lo spazio di NUMBERS_CHARS caratteri (o di più, se servisse): i numeri stanno
    // subito dopo la barra e anche quando diventano grandi non toccano le monete
    const numbersW = Math.max(NUMBERS_CHARS, String(info.need).length * 2 + 1) * CHAR;
    const barX = this.withBadge ? BADGE_W + 8 : (String(info.level).length + 2) * CHAR + GAP;
    const barW = Math.max(24, this.totalW - barX - GAP - numbersW);
    this.numbers.x = barX + barW + GAP;
    const barY = this.barDy - BAR_H / 2;
    const inner = barW - 2;
    const fill = Math.round((inner * info.into) / info.need);

    if (this.withBadge) {
      // riquadro dai pixel -18 a 17 del suo centro, in verticale da -15 a 14
      const left = -Math.floor(BADGE_W / 2);
      const top = -FACE_H / 2;
      const b = this.badgeG.clear();
      b.fillStyle(hex(colors.dark)).fillRoundedRect(left, top + 2, BADGE_W, FACE_H, 6); // ombra
      b.fillStyle(hex(colors.color)).fillRoundedRect(left, top, BADGE_W, FACE_H, 6);
      b.fillStyle(0xffffff, 0.25).fillRect(left + 4, top + 2, BADGE_W - 8, 2); // riflesso
    }
    const g = this.g.clear();
    // fondo della barra: nella Home sta sull'intestazione scura, nei Risultati sul pannello grigio
    g.fillStyle(hex(this.withBadge ? COLORS.slate : COLORS.ink)).fillRect(barX, barY, barW, BAR_H);
    g.fillStyle(hex(colors.color)).fillRect(barX + 1, barY + 1, fill, BAR_H - 2);
    if (fill > 2) g.fillStyle(0xffffff, 0.35).fillRect(barX + 1, barY + 1, fill, 2);
    return info;
  }

  // Disegna la fiamma con le lingue che cambiano un po' altezza a ogni chiamata (o la toglie, se il livello
  // non brucia). Le colonne ai bordi partono più in alto, per restare dentro gli angoli arrotondati.
  drawFlame() {
    const g = this.flameG.clear();
    if (!this.flaming) return;
    const t = this.scene.time.now / 1000;
    const cols = FLAME_BASE.length;
    const left = -Math.floor(BADGE_W / 2);
    const bottom = FACE_H / 2; // fondo del riquadro (l'ombra è sotto)
    const rows = Math.floor(FACE_H / FLAME_PX);
    FLAME_COLORS.forEach((color, layer) => {
      g.fillStyle(hex(color));
      for (let i = 0; i < cols; i++) {
        const flicker = Math.round(Math.sin(t * 9 + i * 1.7) * 1.2 + Math.random() * 1.4 - 0.7);
        const h = Math.min(rows - 1, FLAME_BASE[i] + flicker - FLAME_INNER[layer]);
        const corner = i === 0 || i === cols - 1 ? 2 : i === 1 || i === cols - 2 ? 1 : 0;
        if (h <= corner) continue;
        const x = left + i * FLAME_PX;
        g.fillRect(x, bottom - h * FLAME_PX, FLAME_PX, (h - corner) * FLAME_PX);
        // una scintilla che si stacca, ogni tanto, solo dalla fiamma esterna
        if (layer === 0 && Math.random() < 0.06 && h + 3 < rows) {
          g.fillRect(x, bottom - (h + 2 + Math.floor(Math.random() * 2)) * FLAME_PX, FLAME_PX, FLAME_PX);
        }
      }
    });
  }

  // Saltello quando lo si tocca o si sale di livello: col badge si ingrandisce tutto il riquadro, senza
  // badge il numero del livello.
  pop() {
    const target = this.badge ?? this.levelText;
    this.scene.tweens.killTweensOf(target);
    target.setScale(1);
    this.scene.tweens.add({ targets: target, scale: this.badge ? 1.2 : 1.6, duration: 120, yoyo: true, ease: 'Quad.easeOut' });
  }
}
