// Le modalità di Ayo Battle. L'id fa da minigameId: record, classifiche e partite nel database sono separati.
// Non importa niente: lo leggono il registro e la Classifica.
export const SURVIVAL = 'ayo_royale'; // la prima modalità tiene l'id di quando era l'unica
export const DOUBLE = 'ayo_royale_double';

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
];

// Doppia Sopravvivenza: Ayocoins e punteggio per ondata superata, boss battuto e nemico eliminato.
export const WAVE_MONEY = 40;
export const BOSS_MONEY = 100;
export const WAVE_POINTS = 200;
export const BOSS_POINTS = 400;
export const FOE_POINTS = 20;
