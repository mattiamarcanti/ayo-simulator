// Elenco dei minigiochi. Aggiungere un minigioco = creare la scena e aggiungere una voce qui:
// Home e Risultati si aggiornano da soli.
//
// - icon: chiave della texture mostrata nella card della Home (createIcon la disegna se serve)
// - scene / sceneKey: la scena Phaser del minigioco; a fine partita va a 'Results' con
//   { minigameId, score, stats }
// - scoreToPoints(score, stats): quanti punti (soldi per il negozio) vale la partita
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
];

export const getMinigame = (id) => MINIGAMES.find((game) => game.id === id) ?? null;
