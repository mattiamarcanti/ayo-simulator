// Modalità di Ayodoku, scelte nella schermata iniziale (AyodokuSetupScene). Ognuna ha record e classifiche
// sue: il suo id fa da id del minigioco nel salvataggio e nel database, quindi non va cambiato.
// - size: caselle per lato (quindi anche i colori, al massimo quelli di REGION_COLORS)
// - per: quanti Ayo ci sono in ogni riga, colonna e colore
// - tryPuzzle: un tentativo di mappa (null se non è venuta bene)
// - score: punteggio di base per ogni Ayo trovato, più il premio di chi finisce e quello della velocità
//   (parte da `max` e scende di `perSecond` al secondo)
// - money: Ayocoins vincendo, oppure per ogni Ayo trovato prima di sbagliare
// - auraDivisor: i punti aura sono il punteggio (moltiplicato per la felicità) diviso questo numero, scelto perché
//   l'aura di una vittoria sia in proporzione agli Ayocoins vinti (vittoria perfetta: circa 0,6 per Ayocoin)
import { tryDouble } from './double.js';
import { tryPuzzle } from './generator.js';

export const MODES = [
  {
    id: 'ayodoku',
    name: 'Normale',
    title: 'Ayodoku',
    icon: 'ayodoku:icon',
    help: 'Un Ayo per riga, colonna e colore',
    size: 12,
    per: 1,
    tryPuzzle: () => tryPuzzle(12),
    score: { ayo: 100, win: 1000, fast: { max: 1000, perSecond: 2 } },
    money: { win: 400, ayo: 20 },
    auraDivisor: 13,
  },
  {
    id: 'ayodoku_big',
    name: 'Grande',
    title: 'Ayodoku Grande',
    icon: 'ayodoku:icon-big',
    help: 'Stesse regole, ma con più caselle',
    size: 15,
    per: 1,
    tryPuzzle: () => tryPuzzle(15, { maxShare: 0.35, polish: true }), // niente colori enormi: su una griglia così grande annoiano
    score: { ayo: 100, win: 1600, fast: { max: 1500, perSecond: 2 } },
    money: { win: 500, ayo: 20 },
    auraDivisor: 15,
  },
  {
    id: 'ayodoku_double',
    name: 'Ayo doppio',
    title: 'Ayodoku Doppio',
    icon: 'ayodoku:icon-double',
    help: 'Due Ayo per riga, colonna e colore',
    size: 10,
    per: 2,
    tryPuzzle: () => tryDouble(10),
    score: { ayo: 75, win: 2000, fast: { max: 1500, perSecond: 2 } },
    money: { win: 800, ayo: 15 },
    auraDivisor: 10,
  },
];

export const getMode = (id) => MODES.find((mode) => mode.id === id) ?? MODES[0];

// Mappe già pronte, una per modalità: la schermata iniziale le cerca mentre si sceglie, così si gioca subito.
const ready = new Map();

// Cerca una mappa per al massimo `ms` millisecondi (da richiamare a ogni fotogramma): true quando è pronta.
export function preparePuzzle(mode, ms) {
  const end = performance.now() + ms;
  while (!ready.has(mode.id) && performance.now() < end) {
    const puzzle = mode.tryPuzzle();
    if (puzzle) ready.set(mode.id, puzzle);
  }
  return ready.has(mode.id);
}

// La mappa pronta, che si usa una volta sola.
export function takePuzzle(mode) {
  const puzzle = ready.get(mode.id);
  ready.delete(mode.id);
  return puzzle;
}
