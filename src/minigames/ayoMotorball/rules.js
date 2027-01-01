// Ayo Motorball: durata, premi e punti. Non importa niente: lo leggono anche il registro e la guida.
export const MINIGAME_ID = 'ayo_motorball';
export const TEAM_SIZE = 3;
export const MATCH_TIME = 180; // secondi; in parità si va al gol d'oro

// Ayocoins e punteggio: vittoria o sconfitta, più un tanto per ogni gol, assist e parata di Ayo (valori provvisori).
export const WIN = { money: 500, points: 1500 };
export const LOSS = { money: 150, points: 500 };
export const GOAL_BONUS = { money: 30, points: 400 };
export const ASSIST_BONUS = { money: 15, points: 200 };
export const SAVE_BONUS = { money: 15, points: 150 };

export const total = (key, { won, goals = 0, assists = 0, saves = 0 }) =>
  (won ? WIN : LOSS)[key] + goals * GOAL_BONUS[key] + assists * ASSIST_BONUS[key] + saves * SAVE_BONUS[key];

// Voto di ognuno nella classifica di fine partita: il più alto è il migliore in campo.
export const rating = (car) => car.goals * 100 + car.assists * 50 + car.saves * 50 + car.shots * 20 + car.demos * 15 + Math.min(60, car.touches * 2);
