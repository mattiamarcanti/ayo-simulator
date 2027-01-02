// Ayo Volley: scelta del campo (indoor o beach) e dei giocatori, in comune tra la schermata iniziale
// (VolleySetupScene) e la sala online (VolleyLobbyScene). Elenco, card e statistiche li usano anche Ayo Motorball e la
// Battaglia a Squadre (../squadSetup.js), che dicono quali statistiche mostrare con `statGroup`. Questi metodi si aggiungono alla scena, che ha:
// - this.setup = getVolleySetup(), this.equipped = getEquipped(), this.L con left, right, W, H, safe e modesY
// - refreshCards(): ridisegna le card dopo ogni scelta
import { COLORS, TEXT_SIZE } from '../../config.js';
import { playSfx } from '../../audio/sfx.js';
import { AYO_ID, STAT_GROUPS, ayoGroupBonus, characterName, faceTexture, getCharacters, modelPath, statValues } from '../../characters.js';
import { tr } from '../../i18n.js';
import { canPlayCharacter, equip, getAyoVersions, getEquipped, getVolleySetup, setVolleySetup } from '../../save.js';
import { PixelButton } from '../../ui/Button.js';
import { ScrollArea } from '../../ui/ScrollArea.js';
import { pixelText, textWidth } from '../../ui/text.js';
import { showToast } from '../../ui/toast.js';
import { evenDown, hex } from '../../utils.js';
import { motorTexts } from '../ayoMotorball/stats.js';
import { battleTexts } from '../ayoRoyale/kits.js';
import { preloadModel } from './three.js';

export const CARD_H = 138; // card di un giocatore: faccia, nome e statistiche
export const ROW_CARD_H = 48; // faccia piccola e nome accanto
const ROW_H = 72;
const GAP = 8;

export const MODES = [
  { id: 'indoor', label: 'Indoor', color: '#2f6fd6', light: '#5a92ec' },
  { id: 'beach', label: 'Beach', color: '#d8a420', light: '#ffd23f' },
];
export const TEAMS = [
  { id: 'home', label: 'LA TUA SQUADRA', color: '#2f5fae' },
  { id: 'away', label: 'AVVERSARI', color: '#b8392c' },
];
// sigle delle statistiche, per gruppo (STAT_GROUPS)
const SHORT = {
  volley: { attack: 'SCH', set: 'PAL', receive: 'RIC', serve: 'BAT' },
  motorball: { speed: 'VEL', boost: 'TUR', shot: 'TIR', control: 'CON' },
  battle: { hp: 'VIT', damage: 'DAN', range: 'DIS', speed: 'VEL' },
};

export const TEAM_METHODS = {
  // Campo: indoor o beach (largo quanto lo schermo, o da `left` a `right`).
  createModes({ label = 'CAMPO', labelGap = 30, left = this.L.left, right = this.L.right, fontSize = TEXT_SIZE.normal } = {}) {
    const { L } = this;
    pixelText(this, left, L.modesY - labelGap, label, { size: TEXT_SIZE.small, color: COLORS.gold });
    const w = evenDown((right - left - GAP) / 2);
    this.modeButtons = MODES.map((m, i) => {
      const button = new PixelButton(this, left + w / 2 + i * (w + GAP), L.modesY, {
        width: w,
        height: 44,
        label: m.label,
        fontSize,
        face: m.color,
        faceLight: m.light,
        onClick: () => {
          this.setup.mode = m.id;
          setVolleySetup(this.setup);
          playSfx('tick');
          this.refreshModes();
        },
      });
      button.mode = m.id;
      return button;
    });
    this.refreshModes();
  },

  refreshModes() {
    for (const b of this.modeButtons) {
      b.setHighlighted(b.mode === this.setup.mode);
      b.content.setAlpha(b.mode === this.setup.mode ? 1 : 0.55);
    }
  },

  // Riquadro di una squadra, col titolo e la media: le card vanno subito sotto (createTeamCards).
  createTeamFrame(team, top) {
    const { L } = this;
    const g = this.add.graphics();
    g.fillStyle(hex(team.color), 0.35).fillRoundedRect(L.left - 6, top - 4, L.right - L.left + 12, 24 + CARD_H + 10, 8);
    pixelText(this, L.left, top + 4, team.label, { size: TEXT_SIZE.small, color: COLORS.white });
    this.teamAverage ??= {};
    this.teamAverage[team.id] = pixelText(this, L.right, top + 4, '', { size: TEXT_SIZE.small, color: COLORS.gold }).setOrigin(1, 0);
  },

  // Le tre card di una squadra (ROW_CARD_H = basse, solo faccia piccola e nome) e la sua media.
  createTeamCards(teamId, top, cardH = CARD_H) {
    const { L } = this;
    const w = evenDown((L.right - L.left - GAP * 2) / 3);
    const team = this.setup[teamId];
    const stats = team.map((id) => statValues(id, 'volley'));
    const avg = Math.round(stats.reduce((sum, s) => sum + Object.values(s).reduce((a, b) => a + b, 0) / 4, 0) / stats.length);
    this.teamAverage[teamId].setText(`MEDIA ${avg}`);
    return team.map((id, i) => {
      const card = new PixelButton(this, Math.round(L.left + w / 2 + i * (w + GAP)), top + 24 + cardH / 2, {
        width: w,
        height: cardH,
        // Ayo gioca sempre nella tua squadra: nel suo posto si sceglie solo quale Ayo, tra le varianti possedute (lo si sposta
        // scegliendolo in un altro posto)
        onClick: () => (id === AYO_ID ? this.pickAyo() : this.openPicker(teamId, i)),
      });
      this.fillCard(card, id, w, cardH);
      return card;
    });
  },

  // Faccia, nome e statistiche di pallavolo dentro una card (o una riga dell'elenco).
  fillCard(card, id, w, cardH) {
    if (cardH === ROW_CARD_H) {
      const small = new Phaser.GameObjects.Image(this, -w / 2 + 18, -1, faceTexture(this, id, id === AYO_ID ? this.equipped : null));
      // il nome a capo tra una parola e l'altra (al massimo due righe)
      const words = characterName(id).split(' ').slice(0, 2).map((word) => this.shortText(word, w - 38)).join('\n');
      card.content.add([small, pixelText(this, -w / 2 + 34, 0, words, { size: TEXT_SIZE.small, add: false }).setOrigin(0, 0.5)]);
      return;
    }
    const face = new Phaser.GameObjects.Image(this, 0, -cardH / 2 + 36, faceTexture(this, id, id === AYO_ID ? this.equipped : null)).setScale(2);
    const name = this.shortText(characterName(id), w - 8);
    const label = pixelText(this, 0, -cardH / 2 + 76, name, { size: TEXT_SIZE.small, add: false }).setOrigin(0.5, 0);
    const lines = this.statLines(id);
    const stats = lines.map((line, k) => pixelText(this, 0, -cardH / 2 + 94 + k * 14, line, { size: TEXT_SIZE.small, color: COLORS.mist, add: false }).setOrigin(0.5, 0));
    card.content.add([face, label, ...stats]);
  },

  // [['BAT', 81], ['RIC', 75], ...]: sigle in italiano, le traduce chi le scrive (una volta sola)
  statPairs(id, special) {
    const group = this.statGroup ?? 'volley';
    const v = statValues(id, group, special);
    return STAT_GROUPS[group].stats.map(([key]) => [SHORT[group][key], v[key]]);
  },

  // "BAT 81 RIC 75" e "PAL 76 SCH 82"
  statLines(id, special) {
    const parts = this.statPairs(id, special).map(([short, value]) => `${tr(short)} ${value}`);
    return [parts.slice(0, 2).join(' '), parts.slice(2).join(' ')];
  },

  // Le statistiche nell'elenco. Per Ayo Battle e Ayo Motorball sono i valori veri, col nome per intero, come nella sezione
  // Personaggi (richiesta dell'autore): `grid`, righe di [nome, valore, cresciuto con gli handshake], su due colonne o, con
  // `tall`, una sotto l'altra (i valori con le unità sono larghi).
  listStats(id, special) {
    if (this.statGroup === 'motorball') {
      const texts = motorTexts(statValues(id, 'motorball', special));
      return { tall: true, grid: STAT_GROUPS.motorball.stats.map(([key, label]) => [label, texts[key], false]) };
    }
    if (this.statGroup !== 'battle') return { stats: this.statLines(id, special) };
    const texts = battleTexts(id, id === AYO_ID ? ayoGroupBonus('battle') : {});
    return { grid: STAT_GROUPS.battle.stats.map(([key, label]) => [label, texts[key].text, Boolean(texts[key].extra)]) };
  },

  shortText(text, maxW) {
    const chars = Math.max(3, Math.floor(maxW / TEXT_SIZE.small));
    return text.length > chars ? `${text.slice(0, chars - 1)}.` : text;
  },

  // ------------------------------------------------------------------ scelta del giocatore

  // Chi può giocare in un posto: Ayo e i personaggi sbloccati.
  openPicker(teamId, index) {
    // Ayo solo nella tua squadra (scegliendolo in un altro posto, si sposta lì)
    const ids = [...(teamId === 'home' ? [AYO_ID] : []), ...getCharacters().map((c) => c.id).filter((id) => canPlayCharacter(id))];
    const rows = ids.map((id) => {
      const used = this.whereUsed(id);
      return {
        face: faceTexture(this, id, id === AYO_ID ? this.equipped : null),
        name: characterName(id),
        stats: this.statLines(id),
        // online gli avversari di questo telefono (quelli del computer) non contano
        note: used && (used.teamId === 'home' ? 'Nella tua squadra' : this.isLobby ? null : 'Negli avversari'),
        current: this.setup[teamId][index] === id,
        choose: () => this.choose(teamId, index, id),
      };
    });
    this.openList(teamId === 'home' ? 'Chi gioca con te?' : 'Chi gioca contro?', rows);
  },

  // Nel posto di Ayo: quale Ayo gioca, tra Ayo normale e le varianti possedute. È come sceglierlo nella
  // scheda VARIANTI del guardaroba: da lì in poi c'è lui ovunque. Senza varianti, il posto non si cambia.
  pickAyo() {
    const versions = getAyoVersions();
    if (versions.length < 2) {
      this.ayoStays();
      return;
    }
    const rows = versions.map((item) => {
      const special = item?.id ?? null;
      return {
        face: faceTexture(this, AYO_ID, { ...this.equipped, special }),
        name: item?.name ?? 'Ayo',
        ...this.listStats(AYO_ID, item),
        note: null,
        current: (this.equipped.special ?? null) === special,
        choose: () => this.chooseAyo(special),
      };
    });
    this.openList('Quale Ayo gioca?', rows, 'Ayo gioca sempre nella tua squadra');
  },

  // Elenco a tutto schermo: una riga con faccia, nome e statistiche per ogni scelta.
  openList(title, rows, subtitle = null) {
    const { L } = this;
    playSfx('tick');
    const layer = this.add.container(0, 0).setDepth(1000);
    this.picker = layer;
    layer.add(this.add.rectangle(0, 0, L.W, L.H, hex(COLORS.ink), 0.92).setOrigin(0).setInteractive());
    layer.add(pixelText(this, L.W / 2, L.safe.top + 24, title).setOrigin(0.5, 0));
    if (subtitle) layer.add(pixelText(this, L.W / 2, L.safe.top + 50, subtitle, { size: TEXT_SIZE.small, color: COLORS.mist }).setOrigin(0.5, 0));
    const top = L.safe.top + (subtitle ? 76 : 60);
    const bottom = L.H - L.safe.bottom - 80;
    const scroll = new ScrollArea(this, L.left, top, L.right - L.left, bottom - top);
    scroll.content.setDepth(1001);
    scroll.bar.setDepth(1001);
    const rowW = evenDown(L.right - L.left);
    const rowH = rows.some((entry) => entry.tall) ? 104 : rows.some((entry) => entry.grid) ? 82 : ROW_H;
    rows.forEach((entry, i) => {
      const row = new PixelButton(this, rowW / 2, i * (rowH + GAP) + rowH / 2, {
        width: rowW,
        height: rowH,
        onClick: (pointer) => {
          if (scroll.contains(pointer)) entry.choose();
        },
      });
      const face = new Phaser.GameObjects.Image(this, -rowW / 2 + 36, -2, entry.face).setScale(2);
      const x = -rowW / 2 + 72;
      const small = (dx, y, text, color) => pixelText(this, x + dx, y, text, { size: TEXT_SIZE.small, color, add: false }).setOrigin(0, 0.5);
      const [nameY, statsY, noteY] = entry.tall
        ? (entry.note ? [-36, -18, 37] : [-29, -10, 0])
        : !entry.grid ? [-18, 4, 20] : entry.note ? [-24, -5, 24] : [-17, 3, 0];
      // una sotto l'altra: i valori in colonna, dopo il nome più lungo
      const valueX = entry.tall ? Math.max(...entry.grid.map(([label]) => textWidth(label, TEXT_SIZE.small))) + 10 : 0;
      const name = pixelText(this, x, nameY, entry.name, { size: TEXT_SIZE.normal, add: false }).setOrigin(0, 0.5);
      const column = Math.min(150, Math.floor((rowW - 80) / 2));
      const stats = entry.grid
        ? entry.grid.flatMap(([label, value, boosted], n) => {
          const dx = entry.tall ? 0 : (n % 2) * column;
          const y = statsY + (entry.tall ? n : Math.floor(n / 2)) * 13;
          const title = small(dx, y, label, COLORS.mist);
          return [title, small(entry.tall ? valueX : dx + Math.ceil(title.width) + 6, y, value, boosted ? COLORS.purple : COLORS.white)];
        })
        : [small(0, statsY, entry.stats.join('  '), COLORS.mist)];
      row.content.add([face, name, ...stats, ...(entry.note ? [small(0, noteY, entry.note, COLORS.gold)] : [])]);
      if (entry.current) row.setHighlighted(true);
      scroll.add(row);
    });
    scroll.setContentHeight(rows.length * (rowH + GAP) - GAP);
    const more = getCharacters().length === 0
      ? pixelText(this, L.W / 2, top + rows.length * (rowH + GAP) + 8, 'Sblocca altri personaggi\nnella sezione Personaggi!', { size: TEXT_SIZE.small, color: COLORS.mist, align: 'center' }).setOrigin(0.5, 0)
      : null;
    if (more) layer.add(more);
    const cancel = new PixelButton(this, L.W / 2, L.H - L.safe.bottom - 40, {
      width: evenDown(Math.min(240, L.right - L.left)),
      height: 48,
      label: 'Annulla',
      onClick: () => this.closePicker(),
    });
    // sopra le righe dell'elenco: quelle fuori dal riquadro non si vedono ma prenderebbero il tocco
    this.pickerCancel = cancel.setDepth(1002);
    this.pickerScroll = scroll;
  },

  ayoStays() {
    playSfx('bump');
    showToast(this, 'Ayo gioca sempre nella tua squadra!', this.L.W / 2, (this.L.playY ?? this.L.H - this.L.safe.bottom - 16) - 44);
  },

  // Dove è già in campo un personaggio (null se da nessuna parte).
  whereUsed(id) {
    for (const team of TEAMS) {
      const index = this.setup[team.id].indexOf(id);
      if (index >= 0) return { teamId: team.id, index };
    }
    return null;
  },

  // Mette `id` nel posto scelto; se era già in un altro posto, i due si scambiano.
  choose(teamId, index, id) {
    const current = this.setup[teamId][index];
    const used = this.whereUsed(id);
    if (used) this.setup[used.teamId][used.index] = current;
    this.setup[teamId][index] = id;
    setVolleySetup(this.setup);
    this.setup = getVolleySetup();
    this.preloadTeams();
    playSfx('coin');
    this.closePicker();
    this.refreshCards();
  },

  // Fa giocare un'altra versione di Ayo (id della variante, null = Ayo normale).
  chooseAyo(special) {
    equip('special', special);
    this.equipped = getEquipped();
    this.preloadTeams();
    playSfx('coin');
    this.closePicker();
    this.refreshCards();
  },

  // Comincia a scaricare i personaggi 3D delle squadre, così a "Gioca!" sono già pronti.
  preloadTeams() {
    for (const id of [...this.setup.home, ...this.setup.away]) preloadModel(modelPath(id));
  },

  closePicker() {
    this.pickerScroll?.destroy?.();
    this.pickerScroll?.content.destroy();
    this.pickerScroll?.bar?.destroy();
    this.pickerScroll = null;
    this.pickerCancel?.destroy();
    this.pickerCancel = null;
    this.picker?.destroy();
    this.picker = null;
  },
};
