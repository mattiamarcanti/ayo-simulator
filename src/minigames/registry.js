// Elenco dei minigiochi. Aggiungere un minigioco = creare la scena e aggiungere una voce qui:
// Home e Risultati si aggiornano da soli.
//
// - icon: chiave della texture mostrata nella card della Home (createIcon la disegna se serve)
// - scene / sceneKey: la scena Phaser del minigioco (o scenes, se sono più di una: sceneKey è quella
//   da cui si parte); a fine partita va a 'Results' con { minigameId, score, stats }
// - scoreToPoints(score, stats): quanti punti (soldi per il negozio) vale la partita
// - scoreToAura(score, stats) (facoltativo): quanti punti aura (livello di Ayo) vale la partita; score è
//   il punteggio già moltiplicato per la felicità. Se manca: score / AURA.scoreDivisor (vedi auraFor)
// - resultRows(stats) (facoltativo): fino a due righe del resoconto sotto punteggio e record, come
//   [etichetta, valore]; senza, il pannello dei Risultati è più basso
import { AURA } from '../config.js';
import { createVolleyTextures } from './ayoVolley/art.js';
import { AyoVolleyScene, MINIGAME_ID as AYO_VOLLEY } from './ayoVolley/AyoVolleyScene.js';
import { VolleySetupScene } from './ayoVolley/VolleySetupScene.js';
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
    // ogni moneta raccolta è un punto da spendere nel negozio
    scoreToPoints: (score, stats) => Math.max(0, Math.floor(stats?.coins ?? score / 100)),
  },
  {
    id: AYO_VOLLEY,
    name: 'Ayo Volley',
    icon: 'volley:icon',
    createIcon: (scene) => createVolleyTextures(scene, []),
    // prima si scelgono squadre e campo, poi si gioca
    scenes: [VolleySetupScene, AyoVolleyScene],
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
];

export const getMinigame = (id) => MINIGAMES.find((game) => game.id === id) ?? null;

// Punti aura di una partita (score = punteggio già moltiplicato per la felicità).
export const auraFor = (game, score, stats = {}) =>
  Math.max(0, Math.floor((game.scoreToAura ? game.scoreToAura(score, stats) : score / AURA.scoreDivisor) || 0));
