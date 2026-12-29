// Schermata iniziale della Battaglia a Squadre: le due squadre estratte a caso, come si gioca e "Gioca!". È quella della
// Sopravvivenza (RoyaleSetupScene) con altri testi e le facce divise in due.
import { COLORS, TEXT_SIZE } from '../../config.js';
import { hex } from '../../utils.js';
import { pixelText } from '../../ui/text.js';
import { RoyaleSetupScene } from './RoyaleSetupScene.js';
import { TEAM_SIZE } from './teamMap.js';
import { TEAM_COLORS } from './teamView.js';
import { VEHICLE_KILLS } from './teams.js';
import { pickTeams } from './TeamsScene.js';

export class TeamsSetupScene extends RoyaleSetupScene {
  constructor() {
    super('TeamsSetup');
  }

  get title() {
    return 'Battaglia a Squadre';
  }

  get gameKey() {
    return 'AyoTeams';
  }

  get intro() {
    return 'Il tuo castello è in basso, quello rosso in alto. Vince chi distrugge il Palazzo degli altri!';
  }

  get help() {
    return [
      ['TORRI', '#ffcd75', 'ne cade una e si apre un altro pezzo del campo. Quando cadono tutte e 6 si apre il castello'],
      ['ATTENTO', '#ff6a75', 'torri e cannoni sparano a chi entra nel loro cerchio: meglio andarci in più di uno'],
      ['VITA', '#a7f070', 'non torna da sola. Se finisce, aspetti nella piazza e poi rientri'],
      ['VEICOLI', '#ff9a3a', `ogni ${VEHICLE_KILLS} eliminazioni ne ritiri uno sulla piattaforma del castello`],
      ['CASSE', '#d9a0ff', 'i Cubi Potenza ti restano anche se vieni eliminato'],
    ];
  }

  pickIds() {
    return pickTeams();
  }

  createRoster(top) {
    const { L } = this;
    const cell = Math.floor((L.right - L.left) / TEAM_SIZE);
    const face = Math.min(48, cell - 6);
    let y = top;
    for (const team of [0, 1]) {
      pixelText(this, L.left, y, team ? 'CONTRO' : 'LA TUA SQUADRA', { size: TEXT_SIZE.small, color: team ? '#ff8a90' : '#7fb0ff' });
      y += 14;
      this.add.graphics().fillStyle(hex(TEAM_COLORS[team]), 0.35).fillRoundedRect(L.left - 4, y, L.right - L.left + 8, face + 8, 6);
      this.ids.slice(team * TEAM_SIZE, (team + 1) * TEAM_SIZE).forEach((id, i) => {
        this.face(L.left + cell * i + cell / 2, y + 4 + face / 2, face, id, { fill: hex(COLORS.slate), border: team || i ? null : COLORS.gold });
      });
      y += face + 18;
    }
    return y - 8;
  }
}
