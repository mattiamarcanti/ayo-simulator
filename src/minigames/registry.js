// Elenco dei minigiochi. Aggiungere un minigioco = creare la scena e aggiungere una voce qui:
// la pagina Minigiochi e i Risultati si aggiornano da soli.
//
// - icon: chiave della texture mostrata nella card della pagina Minigiochi (createIcon la disegna se serve)
// - scene / sceneKey: la scena Phaser del minigioco (o scenes, se sono più di una: sceneKey è quella
//   da cui si parte); a fine partita va a 'Results' con { minigameId, score, stats }
// - scoreToPoints(score, stats): quante monete (da spendere nel negozio) vale la partita
// - scoreToAura(score, stats) (facoltativo): quanti punti aura (livello di Ayo) vale la partita; score è
//   il punteggio già moltiplicato per la felicità. Se manca: score / AURA.scoreDivisor (vedi auraFor)
// - resultRows(stats) (facoltativo): fino a quattro righe del resoconto sotto punteggio e record, come
//   [etichetta, valore] o [etichetta, valore, colore]; senza, il pannello dei Risultati è più basso
// - modes (facoltativo): modalità con record e classifiche separate, [{ id, name, title }]; l'id di una modalità vale
//   come minigameId nei Risultati, nel salvataggio e nel database (vedi getMinigame)
// - replayKey (facoltativo): la scena aperta da "Rigioca", se non è sceneKey; anche una funzione delle stats
import { characterName } from '../characters.js';
import { AURA, COLORS } from '../config.js';
import { createVolleyTextures } from './ayoVolley/art.js';
import { AyoVolleyScene, MINIGAME_ID as AYO_VOLLEY } from './ayoVolley/AyoVolleyScene.js';
import { VolleySetupScene } from './ayoVolley/VolleySetupScene.js';
import { VolleyLobbyScene } from './ayoVolley/VolleyLobbyScene.js';
import { createKartTextures } from './ayoKart/art.js';
import { AyoKartScene, MINIGAME_ID as AYO_KART, POSITION_MONEY, timeText } from './ayoKart/AyoKartScene.js';
import { KartSetupScene } from './ayoKart/KartSetupScene.js';
import { createMotorballTextures } from './ayoMotorball/art.js';
import { AyoMotorballScene } from './ayoMotorball/AyoMotorballScene.js';
import { MotorballSetupScene } from './ayoMotorball/MotorballSetupScene.js';
import { MINIGAME_ID as AYO_MOTORBALL, total as motorballTotal } from './ayoMotorball/rules.js';
import { createRoyaleTextures } from './ayoRoyale/art.js';
import { AyoRoyaleScene, KILL_MONEY, PLACE_MONEY } from './ayoRoyale/AyoRoyaleScene.js';
import { DoubleScene } from './ayoRoyale/DoubleScene.js';
import { DoubleSetupScene } from './ayoRoyale/DoubleSetupScene.js';
import { BOSS_MONEY, MODES as ROYALE_MODES, SURVIVAL as AYO_ROYALE, WAVE_MONEY, teamTotal } from './ayoRoyale/modes.js';
import { RoyaleModesScene } from './ayoRoyale/RoyaleModesScene.js';
import { RoyaleSetupScene } from './ayoRoyale/RoyaleSetupScene.js';
import { TeamsScene } from './ayoRoyale/TeamsScene.js';
import { TeamsSetupScene } from './ayoRoyale/TeamsSetupScene.js';
import { createAyodokuTextures } from './ayodoku/art.js';
import { AyodokuScene, MINIGAME_ID as AYODOKU, clockText } from './ayodoku/AyodokuScene.js';
import { AyodokuLobbyScene } from './ayodoku/AyodokuLobbyScene.js';
import { AyodokuSetupScene } from './ayodoku/AyodokuSetupScene.js';
import { MODES as AYODOKU_MODES, getMode as ayodokuMode } from './ayodoku/modes.js';
import { createCommonTextures } from './superAyoWorld/art.js';
import { MINIGAME_ID as SUPER_AYO_WORLD, SuperAyoWorldScene } from './superAyoWorld/SuperAyoWorldScene.js';

export const MINIGAMES = [
  {
    id: SUPER_AYO_WORLD,
    name: 'Super Ayo World',
    icon: 'saw:icon',
    createIcon: (scene) => createCommonTextures(scene),
    scene: SuperAyoWorldScene,
    sceneKey: 'SuperAyoWorld',
    // ogni moneta raccolta si spende nel negozio
    scoreToPoints: (score, stats) => Math.max(0, Math.floor(stats?.coins ?? score / 100)),
  },
  {
    id: AYO_VOLLEY,
    name: 'Ayo Volley',
    icon: 'volley:icon',
    createIcon: (scene) => createVolleyTextures(scene, []),
    // prima si scelgono squadre e campo, poi si gioca (online: prima la sala d'attesa)
    scenes: [VolleySetupScene, VolleyLobbyScene, AyoVolleyScene],
    sceneKey: 'VolleySetup',
    // 500 monete se vinci la partita, 100 se perdi
    scoreToPoints: (score, stats) => (stats?.won ? 500 : 100),
    // punti aura: il punteggio finale (già moltiplicato per la felicità) diviso 10, arrotondato per eccesso
    scoreToAura: (score) => Math.ceil(score / 10),
    resultRows: (stats) => [
      ['RISULTATO', `${stats.pointsWon ?? 0} - ${stats.pointsLost ?? 0}`],
      ['PARTITA', stats.won ? 'VINTA!' : 'PERSA'],
    ],
  },
  {
    id: AYO_KART,
    name: 'Ayo Kart',
    icon: 'kart:icon',
    createIcon: (scene) => createKartTextures(scene),
    // prima la schermata con pista e piloti, poi la gara
    scenes: [KartSetupScene, AyoKartScene],
    sceneKey: 'KartSetup',
    // monete secondo la posizione (500 al primo, 100 all'ultimo) più 5 per ogni moneta presa in pista
    scoreToPoints: (score, stats) => (POSITION_MONEY[(stats?.position ?? 12) - 1] ?? 100) + (stats?.coins ?? 0) * 5,
    // punti aura: il punteggio finale (già moltiplicato per la felicità) diviso 10, arrotondato per eccesso
    scoreToAura: (score) => Math.ceil(score / 10),
    resultRows: (stats) => [
      ['POSIZIONE', `${stats.position ?? '-'}° su ${stats.racers ?? 12}`],
      ['AYOCOINS PRESI', String(stats.coins ?? 0)],
      // tempo di questa gara e, sotto, il miglior tempo di Ayo su questo circuito (dorato se battuto ora)
      ['TEMPO', stats.timeMs ? timeText(stats.timeMs / 1000) : '-'],
      ['RECORD TEMPO', stats.bestTimeMs ? timeText(stats.bestTimeMs / 1000) : '-', stats.newBestTime ? COLORS.gold : COLORS.white],
    ],
  },
  {
    id: AYO_ROYALE,
    name: 'Ayo Battle',
    icon: 'royale:icon',
    createIcon: (scene) => createRoyaleTextures(scene),
    // prima la modalità, poi la sua schermata iniziale e la partita (in orizzontale)
    scenes: [RoyaleModesScene, RoyaleSetupScene, AyoRoyaleScene, DoubleSetupScene, DoubleScene, TeamsSetupScene, TeamsScene],
    sceneKey: 'RoyaleModes',
    replayKey: (stats) => ({ double: 'DoubleSetup', teams: 'TeamsSetup' }[stats.mode] ?? 'RoyaleSetup'),
    modes: ROYALE_MODES,
    // Sopravvivenza: monete secondo la posizione (500 al primo, 100 al decimo) più 20 per ogni eliminazione;
    // Doppia Sopravvivenza: per ondata superata e per boss; Battaglia a Squadre: vittoria o sconfitta più i bonus
    scoreToPoints: (score, stats) => {
      if (stats?.mode === 'double') return (stats.waves ?? 0) * WAVE_MONEY + (stats.bosses ?? 0) * BOSS_MONEY;
      if (stats?.mode === 'teams') return teamTotal('money', stats);
      return (PLACE_MONEY[(stats?.position ?? 10) - 1] ?? 100) + (stats?.kills ?? 0) * KILL_MONEY;
    },
    // punti aura: il punteggio finale (già moltiplicato per la felicità) diviso 10, arrotondato per eccesso
    scoreToAura: (score) => Math.ceil(score / 10),
    resultRows: (stats) => (stats.mode === 'double' ? [
      ['ONDATE', String(stats.waves ?? 0), COLORS.gold],
      ['BOSS', String(stats.bosses ?? 0)],
      ['ELIMINATI', String(stats.kills ?? 0)],
      ['COMPAGNO', characterName(stats.mate)],
    ] : stats.mode === 'teams' ? [
      ['PARTITA', stats.won ? 'VINTA!' : 'PERSA', stats.won ? COLORS.gold : COLORS.white],
      ['ELIMINATI', String(stats.kills ?? 0)],
      ['MORTI / ASSIST', `${stats.deaths ?? 0} / ${stats.assists ?? 0}`],
      ['TORRI DISTRUTTE', `${stats.towers ?? 0} su 6`],
    ] : [
      ['POSIZIONE', `${stats.position ?? '-'}° su ${stats.players ?? 10}`, stats.won ? COLORS.gold : COLORS.white],
      ['ELIMINATI', String(stats.kills ?? 0)],
      ['DANNI FATTI', String(stats.damage ?? 0)],
      ['CUBI POTENZA', String(stats.cubes ?? 0)],
    ]),
  },
  {
    id: AYO_MOTORBALL,
    name: 'Ayo Motorball',
    icon: 'motorball:icon',
    createIcon: (scene) => createMotorballTextures(scene),
    // prima i compagni e gli avversari, poi la partita (in orizzontale)
    scenes: [MotorballSetupScene, AyoMotorballScene],
    sceneKey: 'MotorballSetup',
    // un premio se si vince o si perde, più qualcosa per ogni gol, assist e parata di Ayo (rules.js)
    scoreToPoints: (score, stats) => motorballTotal('money', stats ?? {}),
    // punti aura: il punteggio finale (già moltiplicato per la felicità) diviso 10, arrotondato per eccesso
    scoreToAura: (score) => Math.ceil(score / 10),
    resultRows: (stats) => [
      ['RISULTATO', `${stats.goalsFor ?? 0} - ${stats.goalsAgainst ?? 0}`, stats.won ? COLORS.gold : COLORS.white],
      ['GOL DI AYO', String(stats.goals ?? 0)],
      ['ASSIST', String(stats.assists ?? 0)],
      ['PARATE', String(stats.saves ?? 0)],
    ],
  },
  {
    id: AYODOKU,
    name: 'Ayodoku',
    icon: 'ayodoku:icon',
    createIcon: (scene) => createAyodokuTextures(scene),
    // prima si sceglie la modalità, poi si gioca (online: prima la sala d'attesa); "Rigioca" riparte con la stessa, o
    // dopo una sfida online torna nella sala
    scenes: [AyodokuSetupScene, AyodokuLobbyScene, AyodokuScene],
    sceneKey: 'AyodokuSetup',
    replayKey: (stats) => (stats.online ? 'AyodokuLobby' : 'Ayodoku'),
    modes: AYODOKU_MODES,
    // monete secondo la modalità: un premio se vinci, altrimenti qualcosa per ogni Ayo trovato prima di sbagliare
    scoreToPoints: (score, stats) => {
      const { money } = ayodokuMode(stats?.mode);
      return stats?.won ? money.win : (stats?.found ?? 0) * money.ayo;
    },
    // punti aura: il punteggio finale (già moltiplicato per la felicità) diviso il numero della modalità, arrotondato per eccesso
    scoreToAura: (score, stats) => Math.ceil(score / ayodokuMode(stats?.mode).auraDivisor),
    resultRows: (stats) => [
      ['PARTITA', stats.won ? 'VINTA!' : 'PERSA', stats.won ? COLORS.gold : COLORS.white],
      ...(stats.online ? [['AVVERSARIO', stats.opponent ?? '?']] : []),
      ['AYO TROVATI', `${stats.found ?? 0} su ${stats.total ?? '-'}`],
      ['TEMPO', clockText(stats.timeMs ?? stats.playedMs ?? 0)],
    ],
  },
];

// Il minigioco con questo id; con l'id di una modalità, il suo minigioco con id e nome della modalità.
export function getMinigame(id) {
  for (const game of MINIGAMES) {
    const mode = game.modes?.find((m) => m.id === id);
    if (mode) return { ...game, id: mode.id, name: mode.title };
    if (game.id === id) return game;
  }
  return null;
}

// Punti aura di una partita (score = punteggio già moltiplicato per la felicità).
export const auraFor = (game, score, stats = {}) =>
  Math.max(0, Math.floor((game.scoreToAura ? game.scoreToAura(score, stats) : score / AURA.scoreDivisor) || 0));
