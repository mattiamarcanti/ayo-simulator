// Ayodoku online: la sfida tra due giocatori sulla stessa mappa. Vince chi trova per primo tutti gli Ayo; chi mette
// un Ayo nella casella sbagliata perde subito, come giocando da soli.
//
// La sala d'attesa e il collegamento sono quelli comuni (src/online/). Chi ha sfidato sceglie la modalità, crea la
// mappa e la manda all'altro; poi ognuno gioca sul suo telefono e manda solo quello che gli succede. Mosse:
//   puzzle { mode, regions, ayos }  la mappa (da chi ha sfidato)
//   found  { n }                    ho trovato n Ayo (l'altro lo vede mentre gioca)
//   done   { timeMs }               li ho trovati tutti
//   ack                             ricevuto il tuo done: non avevo finito, hai vinto tu
//   wrong                           ho sbagliato casella: hai vinto tu
//   over                            sei rimasto troppo a lungo senza connessione: ho vinto io
// Chi finisce aspetta la risposta dell'altro (un attimo): se hanno finito tutti e due nello stesso momento, i due
// `done` si incrociano e vince il tempo più basso, calcolato uguale sui due telefoni.
//
// La sfida vive qui e non nella scena, che si può ricostruire (telefono girato).
import { closeMatch, currentMatch, openMatch } from '../../online/matchLink.js';
import { getEquipped, getRecord } from '../../save.js';
import { MODES, getMode, preparePuzzle, takePuzzle } from './modes.js';

const VERSION = 1;
const COUNTDOWN_MS = 3000; // dal "si parte" alla mappa scoperta
const RELEASE_MS = 600;
const SEARCH_MS = 12;

// La sala d'attesa (vedi src/online/lobby.js); gli altri vedono anche il mio record migliore.
export const AYODOKU_LOBBY = {
  id: 'ayodoku',
  channel: 'ayodoku-lobby',
  version: VERSION,
  events: { invite: 'ayodoku_online_invite', match: 'ayodoku_online_match' },
  meta: () => ({ record: Math.max(...MODES.map((mode) => getRecord(mode.id))) }),
};

export const openAyodokuMatch = (match, name) =>
  openMatch(match, { channel: 'ayodoku-match', profile: { v: VERSION, name, equipped: getEquipped() } });

// Cerca una mappa un po' alla volta, senza bloccare lo schermo.
async function findPuzzle(mode) {
  while (!preparePuzzle(mode, SEARCH_MS)) await new Promise((resolve) => setTimeout(resolve, 0));
  return takePuzzle(mode);
}

// La mappa arrivata dall'altro telefono, se è fatta bene per la modalità.
function readPuzzle(move, mode) {
  const { size, per } = mode;
  const cells = size * size;
  const isInt = (n, max) => Number.isInteger(n) && n >= 0 && n < max;
  const { regions, ayos } = move ?? {};
  const ok = move?.t === 'puzzle' && move.mode === mode.id
    && Array.isArray(regions) && regions.length === cells && regions.every((r) => isInt(r, size))
    && Array.isArray(ayos) && new Set(ayos).size === size * per && ayos.every((c) => isInt(c, cells));
  if (!ok) throw new Error('Ayodoku online: mappa non valida');
  return { size, per, regions, ayos };
}

// Prepara la sfida (la stessa mappa sui due telefoni) e la lascia in link.duel.
export async function prepareDuel(link) {
  const mode = getMode(link.data?.mode);
  let puzzle;
  if (link.host) {
    puzzle = await findPuzzle(mode);
    link.sendMove({ t: 'puzzle', mode: mode.id, regions: puzzle.regions, ayos: puzzle.ayos });
  } else {
    puzzle = readPuzzle(await link.nextMove(), mode);
  }
  link.duel = createDuel(link, mode, puzzle);
}

// La sfida in corso (per AyodokuScene), o null.
export const currentDuel = () => {
  const link = currentMatch();
  return link && !link.closed ? link.duel ?? null : null;
};

function createDuel(link, mode, puzzle) {
  let myTime = null; // ho finito: il mio tempo
  let releaseTimer = null;
  const duel = {
    mode,
    puzzle,
    name: link.opponentName,
    equipped: link.theirs?.equipped ?? null,
    startAt: null, // quando si scopre la mappa (Date.now): il tempo corre anche con l'app in secondo piano
    theirFound: 0,
    result: null, // { won, reason }: first (finito prima), wrong, quit, lost (sparito), dropped (sparito io)
    listener: null, // (event): 'progress', 'notice', 'result'
  };

  const emit = (event) => {
    try {
      duel.listener?.(event);
    } catch (error) {
      console.error(error);
    }
  };

  const end = (won, reason) => {
    if (duel.result) return;
    duel.result = { won, reason };
    emit('result');
  };

  const onMove = (move) => {
    switch (move?.t) {
      case 'found':
        duel.theirFound = Math.max(duel.theirFound, Math.min(mode.size * mode.per, Number(move.n) || 0));
        emit('progress');
        break;
      case 'done':
        duel.theirFound = mode.size * mode.per;
        emit('progress');
        if (duel.result) break;
        if (myTime === null) {
          link.sendMove({ t: 'ack' });
          end(false, 'first');
        } else {
          end(myTime === move.timeMs ? link.host : myTime < move.timeMs, 'first');
        }
        break;
      case 'ack':
        if (myTime !== null) end(true, 'first');
        break;
      case 'wrong':
        end(true, 'wrong');
        break;
      case 'over':
        end(false, 'dropped');
        break;
      default:
        break;
    }
  };

  const read = () => link.nextMove().then((move) => {
    onMove(move);
    read();
  });
  read();

  link.on((event, data) => {
    if (event === 'gone') {
      const lost = data?.reason === 'lost';
      // se torna quando ormai è tardi, lo viene a sapere
      if (lost && !duel.result) link.sendMove({ t: 'over' });
      end(true, lost ? 'lost' : 'quit');
    } else if (event === 'dropped') {
      end(false, 'dropped');
    } else if (event === 'status' || event === 'away' || event === 'back') {
      emit('notice');
    }
  });

  return Object.assign(duel, {
    // Si parte: il conto alla rovescia comincia la prima volta che si apre la partita.
    start() {
      duel.startAt ??= Date.now() + COUNTDOWN_MS;
    },
    // Millisecondi dalla mappa scoperta (negativi durante il conto alla rovescia).
    elapsed: () => Date.now() - duel.startAt,
    // Avviso sulla connessione, o null.
    notice() {
      if (link.status !== 'joined') return 'Connessione persa, riprovo...';
      return link.left ? `${duel.name} ha perso la connessione...` : null;
    },
    found(n) {
      if (!duel.result) link.sendMove({ t: 'found', n });
    },
    done(timeMs) {
      if (duel.result) return;
      myTime = timeMs;
      link.sendMove({ t: 'done', timeMs });
    },
    wrong() {
      if (duel.result) return;
      link.sendMove({ t: 'wrong' });
      end(false, 'wrong');
    },
    // Esce: senza risultato è un abbandono, e vince l'altro.
    leave() {
      clearTimeout(releaseTimer);
      duel.listener = null;
      const quit = !duel.result;
      duel.result ??= { won: false, reason: 'quit' };
      if (currentMatch() === link) closeMatch(quit ? 'quit' : null);
    },
    // La scena si apre (attach) e si chiude (release): se non si riapre subito, si è usciti dalla partita.
    attach(listener) {
      clearTimeout(releaseTimer);
      duel.listener = listener;
    },
    release() {
      duel.listener = null;
      clearTimeout(releaseTimer);
      releaseTimer = setTimeout(() => duel.leave(), RELEASE_MS);
    },
  });
}
