// Schermata iniziale di Ayo Motorball (un minigioco a squadre in 3D): si scelgono i compagni di Ayo e gli avversari come in Ayo
// Volley, con le stesse card (faccia, nome e statistiche di quel minigioco, qui quadrate) e lo stesso elenco. Card, elenco e
// sigle delle statistiche sono in ayoVolley/teamPicker.js. La Battaglia a Squadre di Ayo Battle usa solo l'elenco per cambiare
// giocatore (openPicker, choose) e le squadre a caso (completeSquads).
//
// Ogni minigioco la estende e dice: title, teamSize, storeKey (sotto cui si ricordano le squadre), statGroup, gameKey e backKey
// (scene), intro e help (come si gioca), spots() (dove stanno le card) e labels() (i nomi delle colonne).
//
// Ayo sta sempre al primo posto della sua squadra: toccandolo si sceglie quale Ayo gioca. I compagni si scelgono tra i
// personaggi sbloccati, gli avversari tra tutti. Le squadre restano anche chiudendo il gioco, fuori dal salvataggio
// (localStorage, `ayo-simulator-squads`); "A CASO" le rimescola.
import { playSfx } from '../audio/sfx.js';
import { AYO_ID, characterName, faceTexture, getCharacters, modelPath, statValues } from '../characters.js';
import { COLORS, TEXT_SIZE } from '../config.js';
import { canPlayCharacter, getEquipped, getScoreMultiplier } from '../save.js';
import { enterScene, goTo, restartOnResize } from '../scenes/nav.js';
import { PixelButton } from '../ui/Button.js';
import { iconKey } from '../ui/icons.js';
import { createProgressBar } from '../ui/progressBar.js';
import { getSafeArea } from '../ui/safeArea.js';
import { pixelText, textWidth } from '../ui/text.js';
import { evenDown, hex } from '../utils.js';
import { loadKartModels } from './ayoKart/AyoKartScene.js';
import { TEAMS, TEAM_METHODS } from './ayoVolley/teamPicker.js';
import { loadThree, preloadModel } from './ayoVolley/three.js';

const MARGIN = 16;
const HEADER_H = 56;
const GAP = 8;
const STORE = 'ayo-simulator-squads';
const TITLE_H = 20; // riga col nome della squadra e la media
const LABEL_H = 13; // nomi delle colonne

// ------------------------------------------------------------------ squadre ricordate

function readStore() {
  try {
    return JSON.parse(localStorage.getItem(STORE)) ?? {};
  } catch {
    return {};
  }
}

const shuffled = (list) => Phaser.Utils.Array.Shuffle([...list]);

// Squadre complete e senza doppioni: i posti vuoti li riempiono a caso i personaggi sbloccati (i compagni) o tutti gli altri.
export function completeSquads(raw, size) {
  const all = getCharacters().map((c) => c.id);
  const used = new Set([AYO_ID]);
  const keep = (list, allowed) => (Array.isArray(list) ? list : []).filter((id) => {
    if (!all.includes(id) || used.has(id) || !allowed(id)) return false;
    used.add(id);
    return true;
  });
  const mates = keep(raw?.home, canPlayCharacter).slice(0, size - 1);
  const away = keep(raw?.away, () => true).slice(0, size);
  const fill = (list, n) => {
    const free = shuffled(all.filter((id) => !mates.includes(id) && !away.includes(id)));
    // tra i compagni prima chi è sbloccato
    if (list === mates) free.sort((a, b) => canPlayCharacter(b) - canPlayCharacter(a));
    while (list.length < n && free.length) list.push(free.shift());
  };
  fill(mates, size - 1);
  fill(away, size);
  return { home: [AYO_ID, ...mates], away };
}

export const readSquads = (key, size) => completeSquads(readStore()[key], size);

function writeSquads(key, squads) {
  try {
    localStorage.setItem(STORE, JSON.stringify({ ...readStore(), [key]: squads }));
  } catch {
    // spazio pieno o navigazione privata: valgono solo per questa volta
  }
}

// ------------------------------------------------------------------ schermata

class PickerScene extends Phaser.Scene {}
Object.assign(PickerScene.prototype, TEAM_METHODS);

export class SquadSetupScene extends PickerScene {
  // ---- da cambiare in ogni minigioco
  get backKey() {
    return 'Minigames';
  }

  // "Come si gioca" sta nella schermata (true, se c'è posto) o si apre col suo pulsante.
  get helpInside() {
    return true;
  }

  // Posto di ogni card di una squadra: { col, row } (anche mezzi: 0.5 = a metà tra due righe).
  spots() {
    return Array.from({ length: this.teamSize }, (_, i) => ({ col: i, row: 0 }));
  }

  // Nomi delle tre colonne per una squadra, o null.
  labels() {
    return null;
  }

  // ---- uguale per tutti
  create() {
    loadThree().catch(() => {});
    this.starting = false;
    this.picker = null;
    this.helpLayer = null;
    this.cards = [];
    this.setup = readSquads(this.storeKey, this.teamSize);
    writeSquads(this.storeKey, this.setup);
    this.equipped = getEquipped();
    this.preloadTeams();
    this.cameras.main.setBackgroundColor(COLORS.ink);
    this.L = this.computeLayout();
    const { L } = this;
    this.createHeader();
    TEAMS.forEach((team, t) => this.createSquadFrame(team, t));
    this.refreshCards();
    if (this.helpInside) this.createHelp(L.teamsBottom + 8, L.playY - 56);
    if (L.noteY > L.teamsBottom) pixelText(this, L.W / 2, L.noteY, 'Si gioca col telefono in orizzontale', { size: TEXT_SIZE.small, color: COLORS.gold }).setOrigin(0.5);
    this.createButtons();
    restartOnResize(this, () => ({}));
    enterScene(this);
  }

  computeLayout() {
    const W = this.scale.width;
    const H = this.scale.height;
    const safe = getSafeArea();
    const left = safe.left + MARGIN;
    const right = W - safe.right - MARGIN;
    const headerBottom = safe.top + HEADER_H;
    const playY = H - safe.bottom - 40;
    const rows = Math.max(...this.spots().map((s) => s.row)) + 1;
    const cardW = evenDown((right - left - GAP * 2) / 3);
    const head = TITLE_H + (this.labels(0) ? LABEL_H : 0);
    const room = playY - 32 - 20 - (headerBottom + 10); // fino alla scritta sopra al pulsante
    // card quadrate; sugli schermi corti un po' più basse
    const cardH = evenDown(Math.min(cardW, (room / 2 - head - 14 - GAP * (rows - 1)) / rows));
    const teamH = head + rows * cardH + (rows - 1) * GAP + 6;
    const spare = this.helpInside ? (H >= 760 ? 12 : 0) : Math.max(0, Math.min(18, (room - teamH * 2 - 14) / 3));
    const top = headerBottom + 10 + spare;
    const teamTop = [top, top + teamH + 14 + spare];
    return { W, H, safe, left, right, headerBottom, playY, noteY: playY - 42, cardW, cardH, head, teamH, teamTop, teamsBottom: teamTop[1] + teamH };
  }

  createHeader() {
    const { L } = this;
    this.add.graphics().fillStyle(hex(COLORS.slate)).fillRect(0, L.headerBottom, L.W, 2);
    const midY = L.safe.top + HEADER_H / 2;
    new PixelButton(this, L.left + 22, midY, { width: 44, height: 44, icon: iconKey('back'), onClick: () => goTo(this, this.backKey) });
    const fits = L.left + 56 + textWidth(this.title, TEXT_SIZE.normal) <= L.right;
    pixelText(this, L.left + 56, midY, this.title, { size: fits ? TEXT_SIZE.normal : TEXT_SIZE.small }).setOrigin(0, 0.5);
  }

  // Riquadro di una squadra: nome, "A CASO", media e, sotto, i nomi delle colonne.
  createSquadFrame(team, t) {
    const { L } = this;
    const top = L.teamTop[t];
    const g = this.add.graphics();
    g.fillStyle(hex(team.color), 0.35).fillRoundedRect(L.left - 6, top - 6, L.right - L.left + 12, L.teamH + 6, 8);
    pixelText(this, L.left, top + 3, team.label, { size: TEXT_SIZE.small, color: COLORS.white });
    this.teamAverage ??= {};
    this.teamAverage[team.id] = pixelText(this, L.right, top + 3, '', { size: TEXT_SIZE.small, color: COLORS.gold }).setOrigin(1, 0);
    const from = L.left + textWidth(team.label, TEXT_SIZE.small);
    const to = L.right - textWidth('MEDIA 100', TEXT_SIZE.small);
    const w = Math.min(64, to - from - 12);
    const x = Math.round((from + to) / 2);
    g.fillStyle(hex(COLORS.ink), 0.7).fillRoundedRect(x - w / 2, top - 2, w, 17, 5);
    pixelText(this, x, top + 7, 'A CASO', { size: TEXT_SIZE.small, color: COLORS.gold, maxWidth: w - 8 }).setOrigin(0.5);
    this.add.zone(x, top + 2, w + 16, 34).setInteractive({ useHandCursor: true }).on('pointerup', () => this.shuffle(team.id));
    this.labels(t)?.forEach((label, i) => {
      pixelText(this, L.left + L.cardW / 2 + i * (L.cardW + GAP), top + TITLE_H, label, { size: TEXT_SIZE.small, color: COLORS.mist, maxWidth: L.cardW }).setOrigin(0.5, 0);
    });
  }

  refreshCards() {
    for (const c of this.cards) c.destroy();
    const { L } = this;
    this.cards = TEAMS.flatMap((team, t) => {
      const ids = this.setup[team.id];
      const means = ids.map((id) => Object.values(statValues(id, this.statGroup)).reduce((a, b) => a + b, 0) / 4);
      this.teamAverage[team.id].setText(`MEDIA ${Math.round(means.reduce((a, b) => a + b, 0) / means.length)}`);
      const spots = this.spots();
      return ids.map((id, i) => {
        const { col, row } = spots[i];
        const x = L.left + L.cardW / 2 + col * (L.cardW + GAP);
        const y = L.teamTop[t] + L.head + L.cardH / 2 + row * (L.cardH + GAP);
        const card = new PixelButton(this, Math.round(x), Math.round(y), {
          width: L.cardW,
          height: L.cardH,
          onClick: () => (id === AYO_ID ? this.pickAyo() : this.openPicker(team.id, i)),
        });
        this.fillCard(card, id, L.cardW, L.cardH);
        return card;
      });
    });
  }

  // Come le card di Ayo Volley, ma quadrate: faccia, nome e due righe di statistiche. Se è troppo bassa la faccia è piccola.
  fillCard(card, id, w, h) {
    const big = h >= 104;
    const scale = big ? 2 : 1;
    const faceH = 30 * scale;
    const top = Math.round(-card.faceHeight / 2 + Math.max(2, (card.faceHeight - faceH - 38) / 2));
    const face = new Phaser.GameObjects.Image(this, 0, top + faceH / 2, faceTexture(this, id, id === AYO_ID ? this.equipped : null)).setScale(scale);
    const label = pixelText(this, 0, top + faceH + 3, this.shortText(characterName(id), w - 8), { size: TEXT_SIZE.small, color: id === AYO_ID ? COLORS.gold : COLORS.white, add: false }).setOrigin(0.5, 0);
    // due per riga, ognuna al centro della sua metà: sigla e valore, vicini quanto basta per stare anche nelle card strette
    const half = w / 2 - 2;
    const stats = this.statPairs(id).flatMap(([short, value], i) => {
      const y = top + faceH + 17 + Math.floor(i / 2) * 12;
      const a = textWidth(short, TEXT_SIZE.small);
      const b = textWidth(String(value), TEXT_SIZE.small);
      const gap = Math.max(1, Math.min(5, half - a - b));
      const x = Math.round((i % 2 ? 0.5 : -0.5) * half - (a + gap + b) / 2);
      return [
        pixelText(this, x, y, short, { size: TEXT_SIZE.small, color: COLORS.mist, add: false }),
        pixelText(this, x + a + gap, y, String(value), { size: TEXT_SIZE.small, color: COLORS.white, add: false }),
      ];
    });
    card.content.add([face, label, ...stats]);
  }

  // ---- scelta (l'elenco è openList di teamPicker.js)

  openPicker(teamId, index) {
    if (this.starting) return;
    const home = teamId === 'home';
    const rows = getCharacters().map((c) => c.id).filter((id) => !home || canPlayCharacter(id)).map((id) => {
      const used = this.whereUsed(id);
      return {
        face: faceTexture(this, id),
        name: characterName(id),
        ...this.listStats(id),
        note: used ? (used.teamId === 'home' ? 'Nella tua squadra' : 'Negli avversari') : canPlayCharacter(id) ? null : 'Ancora da sbloccare',
        current: this.setup[teamId][index] === id,
        choose: () => this.choose(teamId, index, id),
      };
    });
    this.openList(home ? 'Chi gioca con te?' : 'Chi gioca contro?', rows);
  }

  // Se era già in un altro posto i due si scambiano; chi è ancora da sbloccare però non può finire nella squadra di Ayo: al
  // suo posto ne arriva uno sbloccato, libero o dagli avversari (ce n'è sempre uno: all'inizio sono già più dei compagni).
  choose(teamId, index, id) {
    const used = this.whereUsed(id);
    let back = this.setup[teamId][index];
    if (used?.teamId === 'home' && teamId === 'away' && !canPlayCharacter(back)) {
      const spare = getCharacters().map((c) => c.id).filter((other) => canPlayCharacter(other) && this.whereUsed(other)?.teamId !== 'home');
      const other = spare.find((one) => !this.whereUsed(one)) ?? spare[0];
      const seat = this.whereUsed(other);
      if (seat) this.setup.away[seat.index] = back;
      back = other;
    }
    if (used) this.setup[used.teamId][used.index] = back;
    this.setup[teamId][index] = id;
    this.changed('coin');
    this.closePicker();
  }

  shuffle(teamId) {
    if (this.starting || this.picker || this.helpLayer) return;
    this.setup = completeSquads({ ...this.setup, [teamId]: [] }, this.teamSize);
    this.changed('tick');
  }

  changed(sound) {
    writeSquads(this.storeKey, this.setup);
    this.preloadTeams();
    playSfx(sound);
    this.refreshCards();
  }

  preloadTeams() {
    for (const id of this.ids) preloadModel(modelPath(id));
  }

  get ids() {
    return [...this.setup.home, ...this.setup.away];
  }

  // ---- come si gioca

  // Le righe di `help` da `top`; quelle che non stanno sopra `bottom` non si vedono (c'è tutto nella guida). `add` le mette
  // in un riquadro. Restituisce dove finiscono.
  helpRows(left, right, top, bottom, add = () => {}) {
    const labelW = Math.max(...this.help.map(([label]) => textWidth(label, TEXT_SIZE.small))) + 10;
    let y = top;
    for (const [label, color, text] of this.help) {
      const t = pixelText(this, left + labelW, y, text, { size: TEXT_SIZE.small, color: COLORS.mist, wrapWidth: right - left - labelW, lineSpacing: 4 });
      if (y + t.height > bottom) {
        t.destroy();
        break;
      }
      add([pixelText(this, left, y, label, { size: TEXT_SIZE.small, color }), t]);
      y += Math.ceil(t.height) + 8;
    }
    return y;
  }

  createHelp(top, bottom) {
    const { L } = this;
    let y = top;
    const mult = getScoreMultiplier();
    if (mult > 1 && y + 20 < bottom) {
      pixelText(this, L.W / 2, y, `Felicità di Ayo: punti ×${mult.toFixed(1)}`, { size: TEXT_SIZE.small, color: COLORS.grassLight }).setOrigin(0.5, 0);
      y += 18;
    }
    if (y + 40 > bottom) return;
    pixelText(this, L.left, y, 'COME SI GIOCA', { size: TEXT_SIZE.small, color: COLORS.gold });
    this.helpRows(L.left, L.right, y + 17, bottom);
  }

  showHelp() {
    if (this.starting || this.helpLayer) return;
    playSfx('tick');
    const { L } = this;
    const layer = this.add.container(0, 0).setDepth(1000);
    this.helpLayer = layer;
    const veil = this.add.rectangle(0, 0, L.W, L.H, hex(COLORS.ink), 0.85).setOrigin(0).setInteractive();
    veil.on('pointerup', () => {
      layer.destroy();
      this.helpLayer = null;
    });
    const panel = this.add.graphics();
    layer.add([veil, panel]);
    const top = L.safe.top + 24;
    let y = top + 16;
    layer.add(pixelText(this, L.W / 2, y, 'COME SI GIOCA', { size: TEXT_SIZE.normal, color: COLORS.gold }).setOrigin(0.5, 0));
    y += 30;
    const intro = pixelText(this, L.left + 12, y, this.intro, { size: TEXT_SIZE.small, wrapWidth: L.right - L.left - 24, lineSpacing: 5 });
    layer.add(intro);
    y += Math.ceil(intro.height) + 14;
    y = this.helpRows(L.left + 12, L.right - 12, y, L.H - L.safe.bottom - 50, (parts) => layer.add(parts)) + 4;
    const mult = getScoreMultiplier();
    if (mult > 1) {
      layer.add(pixelText(this, L.W / 2, y, `Felicità di Ayo: punti ×${mult.toFixed(1)}`, { size: TEXT_SIZE.small, color: COLORS.grassLight }).setOrigin(0.5, 0));
      y += 18;
    }
    layer.add(pixelText(this, L.W / 2, y, 'Tocca per chiudere', { size: TEXT_SIZE.small, color: COLORS.gold }).setOrigin(0.5, 0));
    y += 22;
    panel.fillStyle(hex(COLORS.slate)).fillRoundedRect(L.left, top, L.right - L.left, y - top, 8);
    panel.lineStyle(2, hex(COLORS.slateLight)).strokeRoundedRect(L.left, top, L.right - L.left, y - top, 8);
  }

  // ---- si parte

  createButtons() {
    const { L } = this;
    const full = L.right - L.left;
    const play = { height: 56, label: 'Gioca!', fontSize: TEXT_SIZE.normal, face: COLORS.grass, faceLight: COLORS.grassLight, textColor: COLORS.ink, onClick: () => this.play() };
    if (this.helpInside) {
      this.buttons = [new PixelButton(this, L.W / 2, L.playY, { ...play, width: evenDown(Math.min(300, full)) })];
      return;
    }
    const helpW = evenDown(Math.min(132, full * 0.38));
    const playW = evenDown(Math.min(260, full - helpW - GAP));
    const left = (L.W - helpW - playW - GAP) / 2;
    this.buttons = [
      new PixelButton(this, left + helpW / 2, L.playY, { width: helpW, height: 56, label: 'Come si gioca', face: COLORS.plum, faceLight: COLORS.purple, onClick: () => this.showHelp() }),
      new PixelButton(this, left + helpW + GAP + playW / 2, L.playY, { ...play, width: playW }),
    ];
  }

  play() {
    if (this.starting) return;
    this.starting = true;
    const { L } = this;
    for (const b of this.buttons) b.setVisible(false);
    const bar = createProgressBar(this, L.W / 2, L.playY, Math.min(300, L.right - L.left));
    const { ids } = this;
    loadKartModels(ids, (v) => bar.set(v))
      .then((models) => {
        bar.set(1);
        this.time.delayedCall(180, () => goTo(this, this.gameKey, { ids, models }));
      })
      .catch(() => {
        bar.destroy();
        this.starting = false;
        for (const b of this.buttons) b.setVisible(true);
      });
  }
}
