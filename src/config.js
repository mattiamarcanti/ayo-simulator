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
  purple: '#b45cff', // i punti in più delle statistiche di Ayo (handshake)
};

// Felicità di Ayo (0-10, giorni con l'handshake tra gli ultimi 10): colore e umore per livello,
// dal più alto. Si usa il primo con `min` minore o uguale alla felicità.
export const HAPPINESS_LEVELS = [
  { min: 10, color: '#38b764', mood: 'Felicissimo' }, // verde scuro
  { min: 9, color: '#38b764', mood: 'Molto felice' }, // verde scuro
  { min: 7, color: '#a7f070', mood: 'Felice' }, // verde chiaro
  { min: 6, color: '#ffcd75', mood: 'Sereno' }, // giallo
  { min: 5, color: '#ffcd75', mood: 'Tranquillo' }, // giallo
  { min: 3, color: '#ef7d57', mood: 'Nervoso' }, // arancione
  { min: 0, color: '#e04a5f', mood: 'Arrabbiato' }, // rosso
];

// Più Ayo è felice, più punteggio fai nei minigiochi (non più soldi): ogni punto di felicità
// aggiunge questa parte al punteggio. Con 0.1: felicità 0 = ×1, 5 = ×1.5, 10 = ×2.
export const HAPPINESS_SCORE_STEP = 0.1;

// Ayocoins in regalo a chi accende le notifiche, una volta sola per giocatore (claimPushReward in save.js).
// Scritti anche nella guida.
export const PUSH_REWARD = 10000;
export const PUSH_REWARD_TEXT = '10.000 Ayocoins';

// Livello di Ayo: si sale coi punti aura, che si fanno nei minigiochi.
// - scoreDivisor: punti aura di una partita = punteggio (già moltiplicato per la felicità) / scoreDivisor,
//   se il minigioco non ha il suo scoreToAura nel registro
// - first: punti aura per passare dal livello 1 al 2; ogni livello dopo ne chiede `factor` volte tanti
//   (con 1.5, sempre una volta e mezza il livello prima: 1→2: 100, 2→3: 150, 3→4: 225, 4→5: 338...)
export const AURA = {
  scoreDivisor: 100,
  first: 100,
  factor: 1.5,
};

// Colore del livello (riquadro, barra, scritte), dal più alto: si usa il primo con `min` minore o uguale
// al livello. `dark` è l'ombra del riquadro, `text` il colore del numero sopra il riquadro,
// `flame` = nel riquadro brucia una fiamma animata.
export const LEVEL_COLORS = [
  { min: 20, color: '#b5180f', dark: '#4a0804', text: '#f4f4f4', flame: true }, // rosso infuocato
  { min: 15, color: '#ffc83d', dark: '#b7791f', text: '#1a1c2c' }, // oro
  { min: 10, color: '#2e7bff', dark: '#1a46a8', text: '#f4f4f4' }, // blu elettrico
  { min: 1, color: '#b45cff', dark: '#4a1f4c', text: '#f4f4f4' }, // viola
];
export const levelColors = (level) => LEVEL_COLORS.find((c) => level >= c.min) ?? LEVEL_COLORS.at(-1);

// In locale (il computer dell'autore), mai sul sito pubblicato.
const LOCAL = ['localhost', '127.0.0.1'].includes(location.hostname);

// Modalità prova: tutti gli oggetti del catalogo risultano già posseduti, così si possono
// provare nel guardaroba senza comprarli. Questi possessi "di prova" non finiscono nel salvataggio:
// rimettendo false si torna a quello che il giocatore ha comprato davvero.
export const TEST_MODE = {
  // tutti gli oggetti nel guardaroba: solo in locale; sul sito pubblicato si comprano nel negozio
  ownAllItems: LOCAL,
  // lo stesso per i personaggi (sezione Personaggi): spento, così si vedono i lucchetti e gli sblocchi per livello
  ownAllCharacters: false,
  // handshake anche più volte al giorno, per provarlo: vale solo in locale, mai sul sito pubblicato
  repeatHandshake: LOCAL,
};

// Pagina con la guida e le informazioni sul gioco (Impostazioni → "Guida e info" → "Vai al sito"):
// guida/index.html, pubblicata insieme al gioco. null = il pulsante dice "Guida in arrivo!".
export const GUIDE_URL = './guida/';

// Area riservata (Impostazioni → "Area riservata" → "Entra"): il pannello dell'admin, sempre quello del
// sito vero, anche aprendolo dal sito di test o in locale. Si entra solo con l'account admin.
export const ADMIN_URL = 'https://mattiamarcanti.github.io/ayo-simulator/admin/';

// Monete con soldi veri (scheda "Compra monete", toccando il saldo): si paga col PayPal.me di Ayo,
// il prezzo del pacchetto è già scritto nel link. Le monete non arrivano da sole: l'admin vede il
// pagamento su PayPal (col nome del giocatore nella nota) e le aggiunge dal pannello.
// Pacchetti PROVVISORI: li decide l'autore.
export const COIN_SHOP = {
  paypal: 'https://www.paypal.com/paypalme/Ayook99',
  currency: 'EUR',
  packs: [
    { coins: 2000, price: 1 },
    { coins: 12000, price: 5 },
    { coins: 30000, price: 10 },
    { coins: 70000, price: 20 },
    { coins: 1000000, price: 250 },
  ],
};

// Ayo: livelli PNG 50×98, tutti allineati.
export const AYO = {
  width: 50,
  height: 98,
  maxScale: 6,
};

// Slot che si possono personalizzare, nell'ordine delle schede di negozio e guardaroba.
// - outfit: un completo che prende il posto di più slot insieme (vedi "parts" in data/items.json)
// - special: (scheda VARIANTI; pet è la scheda SPECIALI) un'altra versione di Ayo (Ayo Robot, Baby Ayo): un'immagine sola al posto di corpo e vestiti,
//   e ovunque (nome, faccia, statistiche, modello 3D dei minigiochi) c'è lei al posto di Ayo (vedi SPECIAL_COVERS)
// - pet: un animale (il Gatto) a lato di Ayo (`dx` nel catalogo: di quanti pixel si sposta il disegno verso
//   destra): non prende il posto di niente e sta con qualunque vestito, outfit o variante di Ayo
// - background: lo sfondo della Home, non fa parte del disegno di Ayo
export const SLOTS = ['held', 'accessory', 'shirt', 'pants', 'shoes', 'outfit', 'special', 'pet', 'background'];

// Slot che una versione speciale di Ayo nasconde (restano memorizzati): scegliendo qualcosa in uno di
// questi la versione speciale si toglie e torna Ayo vestito come prima. Lo sfondo invece resta.
export const SPECIAL_COVERS = ['held', 'accessory', 'shirt', 'pants', 'shoes', 'outfit'];

// Slot che accettano più oggetti insieme: nel salvataggio sono una lista di id (vuota = niente).
// Due oggetti che sostituiscono lo stesso livello del corpo (es. balaklava e casco) si escludono.
export const MULTI_SLOTS = ['accessory'];

// Slot che un outfit copre sempre: con un outfit non si indossano accessori, maglia, pantaloni
// né scarpe (restano memorizzati), solo un oggetto in mano. Dove l'outfit ha un'immagine in `parts`
// si vede quella, altrimenti lo slot resta vuoto.
export const OUTFIT_COVERS = ['accessory', 'shirt', 'pants', 'shoes'];

// Slot in cui, con un outfit addosso, non si può scegliere niente: compare "Non è possibile indossare
// Jordan 1 con l'outfit Pallavolo". Negli altri slot coperti (maglia, pantaloni) scegliere un capo toglie l'outfit.
// 'held' vale solo per gli outfit che coprono anche l'oggetto in mano (`covers`: Super Ayo).
export const OUTFIT_LOCKS = ['accessory', 'shoes', 'held'];

// Nome e icona di ogni slot nelle schede di negozio e guardaroba.
export const SLOT_INFO = {
  held: { label: 'OGGETTI', icon: 'phone', empty: 'Niente in mano' },
  accessory: { label: 'ACCESSORI', icon: 'glasses', empty: 'Nessun accessorio' },
  shirt: { label: 'SOPRA', icon: 'wardrobe', empty: 'Nessuna maglia' },
  pants: { label: 'SOTTO', icon: 'pants', empty: 'Nessun pantalone' },
  shoes: { label: 'SCARPE', icon: 'shoes', empty: 'Nessuna scarpa' },
  outfit: { label: 'OUTFIT', icon: 'hanger', empty: 'Nessun outfit' },
  special: { label: 'VARIANTI', icon: 'robot', empty: 'Ayo normale' },
  pet: { label: 'SPECIALI', icon: 'star', empty: 'Niente di speciale' },
  background: { label: 'SFONDO', icon: 'picture', empty: 'Nessuno sfondo' },
};

export const BODY_PARTS = {
  head: 'assets/ayo/body/testa_ayo_1.png',
  arms: 'assets/ayo/body/braccia_ayo_1.png',
};

// Ordine di disegno, dal basso verso l'alto.
export const LAYER_ORDER = [
  { body: 'head' },
  { slot: 'pants' },
  { slot: 'shoes' }, // sopra i pantaloni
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
  // trasparente: in Ayo Kart sotto Phaser c'è la tela del 3D (three.js); lo sfondo della pagina è lo stesso blu scuro
  transparent: true,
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
