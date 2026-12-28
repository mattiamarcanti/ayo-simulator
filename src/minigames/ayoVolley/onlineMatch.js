// Ayo Volley online: la sala d'attesa e il collegamento tra i due telefoni durante una partita, con quello che
// c'è in comune con gli altri giochi in src/online/ (lobby.js, matchLink.js).
//
// Ognuno gioca la partita sul suo telefono, con la sua squadra vicina alla telecamera ('home') e l'altro di là
// dalla rete ('away'). Ogni volta che un giocatore decide qualcosa (dove battere, la barra della ricezione, a chi
// alzare, dove schiacciare) il suo telefono calcola anche la fortuna del colpo e manda il risultato: l'altro
// telefono lo rigioca uguale, specchiato (vedi onlinePlay.js).
// Il `profile` con cui ci si presenta: nome, squadra, campo, vestiti di Ayo, statistiche.
import { AYO_ID, AYO_MODEL, characterStats, modelPath } from '../../characters.js';
import { specialWorn } from '../../catalog.js';
import { openMatch } from '../../online/matchLink.js';
import { getEquipped, getVolleySetup } from '../../save.js';

const VERSION = 1;

// La sala d'attesa (vedi lobby.js); gli altri vedono anche la mia squadra.
export const VOLLEY_LOBBY = {
  id: 'ayo_volley',
  channel: 'ayo-volley-lobby',
  version: 1,
  events: { invite: 'volley_online_invite', match: 'volley_online_match' },
  meta: () => ({ team: getVolleySetup().home }),
};

// Il modello 3D di un personaggio; quello di Ayo dipende dai vestiti (versione speciale) di chi lo gioca.
export function modelFor(id, equipped) {
  if (id !== AYO_ID) return modelPath(id);
  try {
    return specialWorn(equipped)?.model ?? AYO_MODEL;
  } catch {
    return AYO_MODEL;
  }
}

// Il nome di Ayo per chi lo gioca (Ayo Robot, Baby Ayo...).
export function ayoNameFor(equipped) {
  try {
    return specialWorn(equipped)?.name ?? 'Ayo';
  } catch {
    return 'Ayo';
  }
}

function myProfile(name) {
  const setup = getVolleySetup();
  return {
    v: VERSION,
    name,
    team: setup.home,
    mode: setup.mode,
    equipped: getEquipped(),
    // le statistiche le calcola ognuno sul suo telefono: quelle di Ayo hanno i +1 degli handshake
    stats: setup.home.map((id) => characterStats(id, 'volley')),
  };
}

export const openVolleyMatch = (match, myName) => openMatch(match, { channel: 'ayo-volley-match', profile: myProfile(myName) });
