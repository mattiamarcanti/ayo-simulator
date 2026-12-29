// Le modalità di Ayo Battle. L'id fa da minigameId: record, classifiche e partite nel database sono separati.
// Non importa niente: lo leggono il registro e la Classifica.
export const SURVIVAL = 'ayo_royale'; // la prima modalità tiene l'id di quando era l'unica
export const DOUBLE = 'ayo_royale_double';
export const TEAMS = 'ayo_royale_teams';

export const MODES = [
  {
    id: SURVIVAL,
    name: 'Sopravvivenza',
    title: 'Ayo Battle',
    icon: 'royale:icon',
    setupKey: 'RoyaleSetup',
    players: 'Tu contro 9',
    help: 'La mappa si restringe: vince l\'ultimo che resta',
    prize: 'Fino a 500 Ayocoins, più 20 per eliminato',
  },
  {
    id: DOUBLE,
    name: 'Doppia Sopravvivenza',
    title: 'Ayo Battle Doppia',
    icon: 'royale:double',
    setupKey: 'DoubleSetup',
    players: 'Ayo e un compagno',
    help: 'Resistete insieme a ondate di nemici e ai boss',
    prize: '40 Ayocoins a ondata, 100 a boss',
  },
  {
    id: TEAMS,
    name: 'Battaglia a Squadre',
    title: 'Ayo Battle Squadre',
    icon: 'royale:teams',
    setupKey: 'TeamsSetup',
    players: '5 contro 5',
    help: 'Abbatti le torri e distruggi il castello nemico',
    prize: '500 Ayocoins se vinci, 150 se perdi, più i bonus',
  },
];

// Doppia Sopravvivenza: Ayocoins e punteggio per ondata superata, boss battuto e nemico eliminato.
export const WAVE_MONEY = 40;
export const BOSS_MONEY = 100;
export const WAVE_POINTS = 200;
export const BOSS_POINTS = 400;
export const FOE_POINTS = 20;

// Battaglia a Squadre: vittoria o sconfitta, più un tanto per avversario eliminato da Ayo e per torre, cannone o
// Palazzo distrutto dalla squadra.
export const TEAM_WIN = { money: 500, points: 3000 };
export const TEAM_LOSS = { money: 150, points: 1000 };
export const TEAM_KILL = { money: 10, points: 100 };
export const TEAM_STRUCT = { money: 10, points: 100 };
export const teamTotal = (key, { won, kills = 0, structures = 0 }) => (won ? TEAM_WIN : TEAM_LOSS)[key] + kills * TEAM_KILL[key] + structures * TEAM_STRUCT[key];
