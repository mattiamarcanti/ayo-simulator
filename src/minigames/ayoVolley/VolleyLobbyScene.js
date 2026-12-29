// Ayo Volley online: la sala d'attesa (OnlineLobbyScene, uguale per tutti i giochi). Prima dell'elenco si scelgono il
// campo delle proprie sfide e la propria squadra (teamPicker.js, come nella schermata iniziale: sono le stesse scelte).
// Di ognuno si vedono anche i compagni di squadra; trovata la partita si caricano i personaggi 3D di tutte e due le
// squadre, poi si va in campo (AyoVolleyScene, online).
import { COLORS, TEXT_SIZE } from '../../config.js';
import { AYO_ID, characterName, getCharacter } from '../../characters.js';
import { OnlineLobbyScene } from '../../online/OnlineLobbyScene.js';
import { goTo } from '../../scenes/nav.js';
import { getEquipped, getVolleySetup } from '../../save.js';
import { pixelText, textWidth } from '../../ui/text.js';
import { hex } from '../../utils.js';
import { loadVolleyModels } from './AyoVolleyScene.js';
import { VOLLEY_LOBBY, modelFor, openVolleyMatch } from './onlineMatch.js';
import { MODES, ROW_CARD_H, TEAMS, TEAM_METHODS } from './teamPicker.js';

const HOME = TEAMS[0];

export class VolleyLobbyScene extends OnlineLobbyScene {
  constructor() {
    super('VolleyLobby', {
      game: VOLLEY_LOBBY,
      name: 'Ayo Volley',
      setupKey: 'VolleySetup',
      prepareLabel: 'Carico la partita',
      waitLabel: 'Carico i giocatori...',
    });
  }

  // Tutto quello che è mio sta in un riquadro basso, così la lista di chi è in sala comincia presto.
  computeLayout() {
    const L = super.computeLayout();
    L.boxTop = L.headerBottom + 10;
    L.modesY = L.boxTop + 42;
    L.teamY = L.modesY + 4; // le card cominciano 24 più sotto (createTeamCards)
    L.boxBottom = L.teamY + 24 + ROW_CARD_H + 10;
    L.listTop = L.boxBottom + 30;
    L.modesLeft = L.left + Math.round((L.right - L.left) * 0.46);
    return L;
  }

  // Nome e media della squadra, a sinistra della scelta del campo. La mia faccia è già nella squadra.
  createMe() {
    const { L } = this;
    const g = this.add.graphics();
    g.fillStyle(hex(HOME.color), 0.35).fillRoundedRect(L.left - 6, L.boxTop, L.right - L.left + 12, L.boxBottom - L.boxTop, 8);
    const { name } = this.lobby.me;
    const size = textWidth(name, TEXT_SIZE.normal) <= L.modesLeft - L.left - 8 ? TEXT_SIZE.normal : TEXT_SIZE.small;
    pixelText(this, L.left, L.modesY - 34, 'TU', { size: TEXT_SIZE.small, color: COLORS.gold });
    pixelText(this, L.left, L.modesY - 8, name, { size }).setOrigin(0, 0.5);
    this.teamAverage = { [HOME.id]: pixelText(this, L.left, L.modesY + 12, '', { size: TEXT_SIZE.small, color: COLORS.mist }).setOrigin(0, 0.5) };
  }

  createExtra() {
    this.setup = getVolleySetup();
    this.equipped = getEquipped();
    this.picker = null;
    this.cards = [];
    this.createModes({ labelGap: 34, left: this.L.modesLeft, fontSize: TEXT_SIZE.small });
    this.refreshCards();
  }

  // Dopo ogni scelta: le card e quello che gli altri vedono di me.
  refreshCards() {
    for (const c of this.cards) c.destroy();
    this.cards = this.createTeamCards(HOME.id, this.L.teamY, ROW_CARD_H);
    this.lobby.refresh();
  }

  // Arriva una sfida mentre si sceglie un giocatore: l'elenco lascia il posto alla sfida.
  onLobby(event, data) {
    if (this.sys.isActive() && (event === 'incoming' || event === 'match')) this.closePicker();
    super.onLobby(event, data);
  }

  // Il campo, per chi riceve la sfida.
  challengeData() {
    return { mode: this.setup.mode };
  }

  dataLabel(data) {
    const mode = MODES.find(({ id }) => id === data?.mode);
    return mode ? `Campo ${mode.label}` : null;
  }

  // "Con Morad, Olise" (i compagni di Ayo nella sua squadra).
  playerLine(p, maxW) {
    const mates = (Array.isArray(p.team) ? p.team : []).filter((id) => id && id !== AYO_ID).map((id) => {
      try {
        return characterName(id);
      } catch {
        return null;
      }
    }).filter(Boolean);
    const text = mates.length ? `Con ${mates.join(', ')}` : '';
    const chars = Math.max(4, Math.floor(maxW / TEXT_SIZE.small));
    return text.length > chars ? `${text.slice(0, chars - 1)}.` : text;
  }

  openLink(match, myName) {
    return openVolleyMatch(match, myName);
  }

  async prepare(link, onProgress) {
    link.setup = this.onlineSetup(link);
    link.models = await loadVolleyModels(link.setup, onProgress);
  }

  // Le squadre viste da questo telefono: la mia vicina alla telecamera, quella dell'altro di là.
  // Il campo lo sceglie chi ha sfidato. L'Ayo dell'altro ha i suoi vestiti e le sue statistiche.
  onlineSetup(link) {
    const known = (id) => (id === AYO_ID || getCharacter(id) ? id : null);
    const theirs = link.theirs;
    const away = (Array.isArray(theirs.team) ? theirs.team : []).slice(0, 3).map(known);
    while (away.length < 3) away.push(null);
    const mine = link.mine;
    const mode = (link.host ? mine.mode : theirs.mode) === 'beach' ? 'beach' : 'indoor';
    return {
      home: mine.team,
      away,
      mode,
      paths: {
        home: mine.team.map((id) => modelFor(id, mine.equipped)),
        away: away.map((id) => modelFor(id, theirs.equipped)),
      },
      looks: { away: { equipped: theirs.equipped, stats: theirs.stats } },
    };
  }

  startGame(link) {
    goTo(this, 'AyoVolley', { minigameId: this.minigameId, setup: link.setup, models: link.models, online: true });
  }
}

Object.assign(VolleyLobbyScene.prototype, TEAM_METHODS);
