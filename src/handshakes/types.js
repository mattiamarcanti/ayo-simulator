// I tipi di handshake: a ogni visita della pagina Handshake ne capita uno a caso.
// Per aggiungerne uno: una classe come HighFive (constructor(scene, arms, panel), start(), update(), destroy())
// che chiama scene.commitHandshake() quando il giocatore ha fatto la mossa e scene.completeHandshake()
// a fine animazione, più una voce qui.
import { Clasp } from './Clasp.js';
import { HighFive } from './HighFive.js';

export const HANDSHAKE_TYPES = [
  { id: 'high_five', name: 'BATTI IL 5', Game: HighFive },
  { id: 'clasp', name: 'STRETTA', Game: Clasp },
];

export const getHandshakeType = (id) => HANDSHAKE_TYPES.find((t) => t.id === id) ?? null;
