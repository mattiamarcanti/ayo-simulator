// Schermata iniziale della Doppia Sopravvivenza: quella della Sopravvivenza (RoyaleSetupScene) con Ayo e il compagno in
// grande, la scelta del compagno con le sue statistiche vere (i valori della partita, non da 0 a 100), i nemici e altri
// testi. Solo facce, senza card (richiesta dell'autore). Il compagno si sceglie tra chi ha intesa con Ayo (chemistry.js);
// tutti gli altri personaggi sono i nemici. Chi non ha ancora sbloccato nessun compagno ha in prestito il primo (mates in
// DoubleScene.js). Il compagno scelto resta in memoria finché il gioco è aperto.
import { playSfx } from '../../audio/sfx.js';
import { AYO_ID, characterName, getCharacter } from '../../characters.js';
import { COLORS, TEXT_SIZE } from '../../config.js';
import { getScoreMultiplier, ownsCharacter } from '../../save.js';
import { iconKey } from '../../ui/icons.js';
import { pixelText } from '../../ui/text.js';
import { showToast } from '../../ui/toast.js';
import { hex } from '../../utils.js';
import { friends, mates, pickFoes } from './DoubleScene.js';
import { BATTLE_STAT_NAMES, battleTexts } from './kits.js';
import { RoyaleSetupScene } from './RoyaleSetupScene.js';
import { BOSS_EVERY, PAIR_KILLS } from './survival.js';

const MATE = '#6af08a';
const STATS_H = 31; // riquadro delle statistiche del compagno

let chosen = null;

export class DoubleSetupScene extends RoyaleSetupScene {
  constructor() {
    super('DoubleSetup');
  }

  get title() {
    return 'Doppia Sopravvivenza';
  }

  get gameKey() {
    return 'AyoDouble';
  }

  get help() {
    return [
      ['CAMBIO', MATE, 'passi subito all\'altro: chi lasci continua a combattere da solo'],
      ['SUPER', '#ffcd75', 'la lancia solo chi stai controllando'],
      ['A TERRA', '#ff6a75', 'resta vicino a chi è caduto e si rialza. Se cadono tutti e due è finita'],
      ['BOSS', '#ff9a3a', `ogni ${BOSS_EVERY} ondate: robot, elicottero o armatura coi cannoni`],
      ['VEICOLI', '#a7f070', `ogni ${PAIR_KILLS} nemici eliminati ne chiami uno col pulsante verde`],
      ['PREMIO', '#d9a0ff', 'dopo ogni ondata scegli un potenziamento per tutti e due'],
    ];
  }

  init(data) {
    this.list = mates();
    if (!this.list.includes(chosen)) [chosen] = this.list;
    this.ids = [AYO_ID, chosen, ...(data?.ids?.slice(2) ?? pickFoes())];
  }

  // Ayo e il compagno scelto, in grande.
  createIntro(top) {
    const { L } = this;
    const size = L.H < 700 ? 60 : 80;
    const cy = top + size / 2;
    const cx = L.W / 2;
    this.face(cx - size / 2 - 22, cy, size, AYO_ID, { fill: 0x2f5fae, border: '#3fc8ff' });
    this.face(cx + size / 2 + 22, cy, size, chosen, { fill: 0x2a6a48, border: MATE });
    pixelText(this, cx, cy, '+', { color: COLORS.gold }).setOrigin(0.5);
    let y = top + size + 12;
    const line = (text, color) => {
      pixelText(this, cx, y, text, { size: TEXT_SIZE.small, color, maxWidth: L.right - L.left }).setOrigin(0.5);
      y += 15;
    };
    line(`Ayo e ${characterName(chosen)}`);
    if (!ownsCharacter(chosen)) line(`${characterName(chosen)} è in prestito finché non sblocchi un compagno`, COLORS.mist);
    const mult = getScoreMultiplier();
    if (mult > 1) line(`Felicità di Ayo: punti ×${mult.toFixed(1)}`, COLORS.grassLight);
    return y - 9;
  }

  // I tre che possono giocare con Ayo (col lucchetto quelli ancora da sbloccare), poi i nemici.
  createRoster(top) {
    const { L } = this;
    const width = L.right - L.left;
    const small = { size: TEXT_SIZE.small };
    pixelText(this, L.left, top, 'SCEGLI IL COMPAGNO', { ...small, color: COLORS.gold });
    const size = L.H < 760 ? 46 : 72;
    const list = friends();
    const cell = Math.floor(width / list.length);
    let y = top + 18;
    const center = (i) => L.left + cell * i + Math.floor(cell / 2);
    const statsY = y + size + 20;
    const showStats = (id) => this.showStats(id, center(list.indexOf(id)), statsY);
    list.forEach((id, i) => {
      const cx = center(i);
      const cy = y + size / 2;
      const mine = id === chosen;
      const free = this.list.includes(id);
      const from = this.children.list.length;
      this.face(cx, cy, size, id, { fill: mine ? 0x2a6a48 : hex(COLORS.slate), border: mine ? MATE : null });
      pixelText(this, cx, y + size + 9, characterName(id), { ...small, color: mine ? MATE : COLORS.white }).setOrigin(0.5);
      if (!free) {
        for (const o of this.children.list.slice(from)) o.setAlpha(0.45);
        this.add.image(cx + size / 2 - 8, y + 10, iconKey('lock')).setScale(2);
      }
      this.add.zone(cx, cy + 8, cell, size + 20).setInteractive({ useHandCursor: true }).on('pointerup', () => {
        if (this.starting) return;
        if (free && id !== chosen) this.pick(id);
        else showStats(id);
        if (!free) this.tellLocked(id);
      });
    });
    this.stats = [];
    showStats(chosen);
    y = statsY + STATS_H + 10;
    pixelText(this, L.left, y, 'NEMICI', { ...small, color: '#ff8a90' });
    y += 14;
    const foes = this.ids.slice(2);
    const step = Math.floor(width / foes.length);
    const face = step - 4;
    foes.forEach((id, i) => this.face(L.left + step * i + step / 2, y + face / 2, face, id, { fill: 0x6a2a34 }));
    return y + face;
  }

  // Le statistiche vere di un compagno (quelle della scheda BATTLE dei Personaggi), in un riquadro con la punta sotto alla
  // sua faccia. Di chi è ancora bloccato si vedono toccandolo.
  showStats(id, cx, y) {
    for (const o of this.stats) o.destroy();
    const { L } = this;
    const width = L.right - L.left;
    const color = id === chosen ? 0x2a6a48 : hex(COLORS.slate);
    const g = this.add.graphics();
    g.fillStyle(color, 1).fillRoundedRect(L.left, y, width, STATS_H, 6).fillTriangle(cx - 6, y, cx + 6, y, cx, y - 5);
    const texts = battleTexts(id);
    const cell = width / BATTLE_STAT_NAMES.length;
    this.stats = [g, ...BATTLE_STAT_NAMES.flatMap(([key, label], i) => {
      const x = Math.round(L.left + cell * (i + 0.5));
      const put = (text, dy, tint) => pixelText(this, x, y + dy, text, { size: TEXT_SIZE.small, color: tint, maxWidth: cell - 6 }).setOrigin(0.5);
      return [put(label, 9, COLORS.mist), put(texts[key].text, 22, COLORS.white)];
    })];
  }

  pick(id) {
    chosen = id;
    playSfx('tick');
    this.scene.restart({ ids: this.ids });
  }

  tellLocked(id) {
    playSfx('bump');
    const { unlockLevel } = getCharacter(id);
    showToast(this, unlockLevel ? `Si sblocca al livello ${unlockLevel}` : 'Si compra nella sezione Personaggi', this.L.W / 2, this.L.playY - 44);
  }
}
