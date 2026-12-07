// Fotogrammi delle braccia dell'handshake: quattro disegni dell'autore (illustrazioni 1024×1024 su sfondo
// azzurro), scontornati in PNG trasparenti in assets/handshake/ (salvati a 0,75, quindi 1152×960).
// Ogni PNG è il disegno con un margine in più (PAD) a sinistra, a destra e sotto, dove le maniche continuano
// da sole: così, spostando le braccia, non si vede mai dove finiscono.
// I raggi di luce della stretta sono a parte (rays.png, stessa misura e stesso punto della stretta).
//
// Le misure qui sono in pixel del disegno originale 1024×1024 (0, 0 = angolo in alto a sinistra, senza
// il margine). Gli spostamenti delle braccia (HandshakeArms.move) e i POINTS sono in "unità" di UNIT pixel
// del disegno (il disegno è largo 80 unità).

export const SIZE = 1024; // lato del disegno originale
export const PAD = 256; // margine con le maniche allungate (a sinistra, a destra e sotto)
export const FILE_SCALE = 0.75; // i PNG sono salvati a 0,75 della misura originale
export const UNIT = 12.8; // un'unità = 1/80 del disegno

// Fotogrammi: `split` = colonna dove dividere le due braccia (solo dove le mani non si toccano); senza
// split è un'immagine unica con le due braccia. `rays` = raggi di luce (compaiono a parte, ingrandendosi
// dal punto `center` di POINTS con lo stesso nome).
// I percorsi sono scritti per intero perché il service worker li trovi e li salvi per l'offline.
export const FRAMES = {
  open: { file: 'assets/handshake/open.png', split: 505 }, // mani aperte lontane (riposo)
  reach: { file: 'assets/handshake/reach.png', split: 506 }, // mani più vicine, stanno per toccarsi
  touch: { file: 'assets/handshake/touch.png' }, // le mani si toccano, una sull'altra
  clasp: { file: 'assets/handshake/clasp.png' }, // la stretta a braccio di ferro
  rays: { file: 'assets/handshake/rays.png', rays: true }, // raggi di luce della stretta
  // Barça Sign (FiveGuns.js)
  five: { file: 'assets/handshake/five.png' }, // il 5 a mano aperta, braccia basse
  guns1: { file: 'assets/handshake/guns1.png' }, // pistole con le dita, mani incrociate, in basso
  guns2: { file: 'assets/handshake/guns2.png' }, // ... che salgono
  guns3: { file: 'assets/handshake/guns3.png' },
  guns4: { file: 'assets/handshake/guns4.png' }, // in alto: posizione finale
  gunsRays: { file: 'assets/handshake/guns-rays.png', rays: true }, // raggi della posizione finale
};

// Pose delle braccia divise (setPose).
export const ARM_POSES = ['open', 'reach'];

// Punti del disegno, in unità: dove si toccano le mani nei vari fotogrammi e centro dei raggi (da lì si
// ingrandiscono quando compaiono).
export const POINTS = {
  touch: { x: 40.5, y: 28 },
  clasp: { x: 40, y: 31 },
  rays: { x: 40, y: 26 },
  five: { x: 40.2, y: 50 },
  guns1: { x: 40, y: 54 },
  guns2: { x: 40, y: 41 },
  guns4: { x: 39.5, y: 33.6 },
  gunsRays: { x: 40, y: 26.5 },
};
export const TOP_ROW = 56; // pixel del disegno: sopra (fino alla punta del raggio più alto) non c'è niente
export const MIN_WIDTH = 680; // pixel del disegno che devono stare nello schermo in larghezza (mani e polsi)

export const srcKey = (name) => `hs:src:${name}`;

// Da chiamare nel preload() della scena, coi fotogrammi che servono all'handshake (FRAMES della sua classe).
export function loadArmImages(scene, names) {
  for (const name of names) {
    if (!scene.textures.exists(srcKey(name))) scene.load.image(srcKey(name), FRAMES[name].file);
  }
}
