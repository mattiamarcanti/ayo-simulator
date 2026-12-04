// Costanti condivise e configurazione di Phaser.
// Phaser è caricato come script classico in index.html, quindi è globale.

export const GAME_TITLE = 'Ayo Simulator';

export const FONT_FAMILY = 'Press Start 2P';
export const FONT = `"${FONT_FAMILY}", monospace`;

// Press Start 2P è disegnato su una griglia di 8 px: usare solo multipli di 8.
export const TEXT_SIZE = { small: 8, normal: 16, big: 24 };

// Palette (Sweetie 16) più qualche tono di supporto.
export const COLORS = {
  ink: '#1a1c2c',
  slate: '#333c57',
  slateLight: '#566c86',
  mist: '#94b0c2',
  white: '#f4f4f4',
  gold: '#ffcd75',
  orange: '#ef7d57',
  red: '#b13e53',
  skyTop: '#3b7fd9',
  skyBottom: '#73eff7',
  cloudShade: '#c8ecf8',
  grass: '#38b764',
  grassLight: '#a7f070',
  plum: '#5d275d',
  plumDark: '#4a1f4c',
  teal: '#257179',
  tealDark: '#1e5c63',
};

// Modalità prova: tutti gli oggetti del catalogo risultano già posseduti, così si possono
// provare nel guardaroba senza comprarli. Questi possessi "di prova" non finiscono nel salvataggio:
// rimettendo false si torna a quello che il giocatore ha comprato davvero.
// Da mettere a false prima di regalare il gioco.
export const TEST_MODE = {
  ownAllItems: true,
  ownAllCharacters: true, // lo stesso per i personaggi (sezione Personaggi)
};

// Ayo: livelli PNG 50×98, tutti allineati.
export const AYO = {
  width: 50,
  height: 98,
  maxScale: 6,
};

// Slot che si possono personalizzare, nell'ordine delle schede di negozio e guardaroba.
// - outfit: un completo che prende il posto di più slot insieme (vedi "parts" in data/items.json)
// - background: lo sfondo della Home, non fa parte del disegno di Ayo
export const SLOTS = ['held', 'accessory', 'shirt', 'pants', 'shoes', 'outfit', 'background'];

// Slot che accettano più oggetti insieme: nel salvataggio sono una lista di id (vuota = niente).
// Due oggetti che sostituiscono lo stesso livello del corpo (es. balaklava e casco) si escludono.
export const MULTI_SLOTS = ['accessory'];

// Nome e icona di ogni slot nelle schede di negozio e guardaroba.
export const SLOT_INFO = {
  held: { label: 'OGGETTI', icon: 'phone', empty: 'Niente in mano' },
  accessory: { label: 'ACCESSORI', icon: 'glasses', empty: 'Nessun accessorio' },
  shirt: { label: 'SOPRA', icon: 'wardrobe', empty: 'Nessuna maglia' },
  pants: { label: 'SOTTO', icon: 'pants', empty: 'Nessun pantalone' },
  shoes: { label: 'SCARPE', icon: 'shoes', empty: 'Nessuna scarpa' },
  outfit: { label: 'OUTFIT', icon: 'hanger', empty: 'Nessun outfit' },
  background: { label: 'SFONDO', icon: 'picture', empty: 'Nessuno sfondo' },
};

export const BODY_PARTS = {
  head: 'assets/ayo/body/testa_ayo_1.png',
  arms: 'assets/ayo/body/braccia_ayo_1.png',
};

// Ordine di disegno, dal basso verso l'alto.
export const LAYER_ORDER = [
  { body: 'head' },
  { slot: 'shoes' },
  { slot: 'pants' },
  { body: 'arms' },
  { slot: 'shirt' },
  { slot: 'accessory' },
  { slot: 'held' },
];

// Livelli che si spostano di 1 pixel nell'animazione del respiro.
export const UPPER_BODY_LAYERS = ['head', 'arms', 'shirt', 'accessory', 'held'];

export const bodyTextureKey = (part) => `body:${part}`;

export const PHASER_CONFIG = {
  type: Phaser.AUTO,
  parent: 'game',
  backgroundColor: COLORS.ink,
  pixelArt: true,
  render: {
    pixelArt: true,
    antialias: false,
    roundPixels: true,
  },
  // 1 pixel del gioco = 1 punto CSS. Gli sprite si ingrandiscono solo per fattori interi.
  scale: {
    mode: Phaser.Scale.RESIZE,
    autoCenter: Phaser.Scale.NO_CENTER,
  },
  input: {
    activePointers: 2,
  },
  disableContextMenu: true,
  banner: false,
};
