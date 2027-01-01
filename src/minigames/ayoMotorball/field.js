// Ayo Motorball: la forma dello stadio, senza grafica. È una scatola con gli spigoli arrotondati: il pavimento sale
// dolcemente nelle pareti (così le macchine ci corrono sopra e il pallone non si ferma negli angoli), più le due porte.
// Misure in metri. x di traverso, y in alto, z lungo il campo: la squadra di Ayo (0) difende la porta a z positiva e attacca
// verso z negativa; gli avversari (1) il contrario.
export const HX = 36; // metà larghezza
export const HZ = 52; // metà lunghezza
export const HY = 18; // altezza del soffitto
export const FILLET = 4.5; // raggio della curva tra pavimento e pareti
export const CORNER = 13; // raggio degli angoli del campo visti dall'alto
export const GOAL = { x: 10, y: 7.4, depth: 6.5 }; // porta: metà larghezza, altezza, profondità
export const BALL_R = 1.9;

// Da che parte è la porta di una squadra (segno di z).
export const side = (team) => (team === 0 ? 1 : -1);

// Distanza dalla superficie più vicina (positiva dentro lo stadio) e direzione verso l'interno, scritte in `out`
// ({ d, x, y, z }). pad: porta allargata (per il pallone, così non si incastra sui pali).
export function surface(px, py, pz, out, pad = 0) {
  const sx = px < 0 ? -1 : 1;
  const sz = pz < 0 ? -1 : 1;
  // pareti viste dall'alto: rettangolo con gli angoli tondi
  const qx = Math.abs(px) - (HX - CORNER);
  const qz = Math.abs(pz) - (HZ - CORNER);
  let wall; // distanza dalla parete, negativa dentro
  let gx = 0;
  let gz = 0;
  if (qx > 0 && qz > 0) {
    const l = Math.hypot(qx, qz);
    wall = l - CORNER;
    gx = (qx / l) * sx;
    gz = (qz / l) * sz;
  } else if (qx > qz) {
    wall = qx - CORNER;
    gx = sx;
  } else {
    wall = qz - CORNER;
    gz = sz;
  }
  // pavimento e soffitto
  const sy = py < HY / 2 ? -1 : 1;
  const flat = Math.abs(py - HY / 2) - HY / 2;
  const a = wall + FILLET;
  const b = flat + FILLET;
  if (a > 0 && b > 0) {
    const l = Math.hypot(a, b);
    out.d = FILLET - l;
    out.x = (-gx * a) / l;
    out.y = (-sy * b) / l;
    out.z = (-gz * a) / l;
  } else if (a > b) {
    out.d = -wall;
    out.x = -gx;
    out.y = 0;
    out.z = -gz;
  } else {
    out.d = -flat;
    out.x = 0;
    out.y = -sy;
    out.z = 0;
  }
  // la porta: dove si è più "dentro" alla porta che allo stadio, conta lei
  const az = Math.abs(pz);
  if (az > HZ - FILLET - 1) {
    const dx = GOAL.x + pad - Math.abs(px);
    const top = GOAL.y + pad - py;
    const back = HZ + GOAL.depth - az;
    const d = Math.min(dx, py, top, back);
    if (d > out.d) {
      out.d = d;
      out.x = out.y = out.z = 0;
      if (d === py) out.y = 1;
      else if (d === dx) out.x = -sx;
      else if (d === top) out.y = -1;
      else out.z = -sz;
    }
  }
  return out;
}

// Il pallone è tutto oltre la linea di porta? Restituisce la squadra che ha subito il gol (0, 1) o -1.
export function inGoal(z) {
  if (Math.abs(z) < HZ + BALL_R * 0.9) return -1;
  return z > 0 ? 0 : 1;
}

// Ricariche di turbo: sei bombolette grandi (turbo pieno) e tante piastre piccole.
export const PADS = [
  ...[[30, 40], [-30, 40], [30, -40], [-30, -40], [31, 0], [-31, 0]].map(([x, z]) => ({ x, z, big: true })),
  ...[
    [0, 44], [14, 34], [-14, 34], [0, 27], [23, 22], [-23, 22], [9, 13], [-9, 13], [18, 7], [-18, 7],
  ].flatMap(([x, z]) => [{ x, z, big: false }, { x, z: -z, big: false }]),
];

// Posti del calcio d'inizio per la squadra 0 (per l'altra sono girati): ogni volta si mescolano.
export const KICKOFF = [[0, 40], [19, 29], [-19, 29]];
