// I tipi di handshake: a ogni visita della pagina Handshake ne capita uno a caso.
// Per aggiungerne uno: una classe come HighFive (constructor(scene, arms, panel), start(), update(), destroy(),
// static FRAMES = i fotogrammi di arms.js che usa)
// che chiama scene.commitHandshake() quando il giocatore ha fatto la mossa e scene.completeHandshake()
// a fine animazione, più una voce qui.
import { FiveGuns } from './FiveGuns.js';
import { HighFive } from './HighFive.js';

export const HANDSHAKE_TYPES = [
  { id: 'high_five', name: 'BATTI IL 5', Game: HighFive },
  { id: 'five_guns', name: 'DOPPIO 5', Game: FiveGuns },
];

export const getHandshakeType = (id) => HANDSHAKE_TYPES.find((t) => t.id === id) ?? null;
