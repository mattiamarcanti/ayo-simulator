// Le piste di Ayo Kart (CIRCUITS), scelte nella schermata iniziale:
// - "Circuito di Ayolandia" (kart): un giro di circa un chilometro tra la spiaggia, il paese bianco sulla
//   collina, un tornante, il trampolino col deltaplano sopra il lago e la discesa verso il mare;
// - "Circuito di Ayolandia Beach" (moto d'acqua): un percorso nell'acqua di una laguna tropicale,
//   segnato dalle boe, attorno all'isola del villaggio, sotto l'arco di roccia e il pontile;
// - "Circuito di Ayoplanet" (navicelle spaziali): una pista arcobaleno sospesa nello spazio, tra pianeti,
//   asteroidi e una stazione spaziale; in alcuni tratti non ci sono barriere e chi esce dal bordo cade nel
//   vuoto (e viene riportato in pista), poi c'è un salto sopra il vuoto e la pista passa sopra se stessa.
// - "Circuito di Ayolandia SkyFly" (deltaplani): si vola nel cielo sopra l'isola di Ayolandia, dentro una
//   corrente d'aria tra due banchi di nuvole: salita, spirale attorno a un'isola volante, picchiata in un
//   tunnel di nuvole. In discesa si va più forte, in salita più piano (`sky`, vedi kart.js).
// - "Circuito di Ayolandia Sotterranea" (carrelli da miniera): in una grande caverna con la lava, su quattro
//   rotaie che si intrecciano (`rails`, vedi buildRails qui sotto e railKart.js): scambi da prendere al volo,
//   salti da una rotaia all'altra, tratti di rotaia crollati sui ponti e un salto sopra il burrone.
// - "Circuito di Ayo delle Nevi" (motoslitte, `snow`): tra le montagne innevate, su fino in cima al trampolino
//   da salto con gli sci (rincorsa, stacco, volo e atterraggio in discesa: `ski`), poi lo slalom, la baita, il
//   lago ghiacciato e il tunnel di ghiaccio. All'inizio si chiamava Ayomountain: l'id è rimasto quello, perché
//   finisce nei record e nelle statistiche.
// - "Circuito di Ayo del Sahara" (buggy, `desert`): tra le dune, l'oasi, il canyon di roccia rossa col suo arco,
//   il tempio con le colonne, il salto sopra le sabbie mobili e il villaggio di fango.
// - "Circuito di Ayo delle Amazzoni" (quad, `jungle`): nella giungla, sopra il fiume coi ponti di legno
//   (`bridges`), tra le rovine, il salto davanti alla cascata e dentro un tronco cavo gigante.
// I nomi cominciano tutti con "Circuito di": sulle card della schermata iniziale non si scrive.
//
// Una pista è una curva chiusa (Catmull-Rom) che passa per i punti di `points`: [x, z, altezza], in metri.
// La curva viene campionata ogni metro circa (samples): per ogni campione si sa dove sta il centro della
// strada, la direzione (tangent) e la destra (right). Tutto il gioco ragiona su questi campioni:
// - query(pos) dice su che campione si trova un punto, quanto è spostato di lato (lateral) e l'altezza
//   della strada lì (per i kart, gli oggetti lanciati, l'IA);
// - la distanza percorsa (indice del campione × spacing) serve per i giri e la classifica.
//
// Il segmento tra il punto i e il punto i + 1 può avere un tipo (`segments`): 'ramp' (trampolino) e
// 'gap' (niente strada: si vola col deltaplano sopra il lago). `features` mette sulla pista cubi degli
// oggetti, pannelli turbo, monete e trampolini piccoli (`kickers`), indicando segmento e punto (0-1).
// `ski` è il trampolino da salto con gli sci (buildSki): attorno allo stacco (`takeoff`, segmento.punto) l'altezza
// della strada non è quella della curva ma quella di `profile`, [metri dallo stacco, altezza]; `under` è l'altezza
// del terreno sotto la rincorsa, che sta su una struttura di pali. Sull'acqua (`water`) la pista è tutta all'altezza 0 (il livello del mare): al posto dei
// cordoli ci sono le boe, al posto dell'erba l'acqua bassa (rallenta), al posto dei muretti le file di
// galleggianti.
import { getThree } from '../ayoVolley/three.js';

export const CIRCUITS = {
  ayolandia: {
    id: 'ayolandia',
    name: 'Circuito di Ayolandia',
    vehicle: 'kart',
    laps: 3,
    halfWidth: 9, // metà larghezza della strada
    curb: 1.3, // cordoli bianchi e rossi ai bordi
    offroad: 5.5, // erba (o sabbia) tra il cordolo e il muro: rallenta
    wall: 1.1, // altezza del muretto
    // [x, z, altezza]; il primo punto è la linea del traguardo
    points: [
      [-60, 40, 0.6], [20, 40, 0.6], [95, 40, 0.6], [148, 30, 0.9], [178, 0, 1.6], [190, -42, 3.2],
      [180, -85, 5.2], [158, -112, 7.2], [170, -148, 9.6], [160, -185, 11.5], [125, -205, 12],
      [88, -196, 12], [68, -170, 12], [36, -158, 12.4], [6, -158, 15.2], [-74, -158, 6.4],
      [-114, -150, 4.6], [-148, -122, 3.2], [-165, -78, 2.2], [-160, -28, 1.3], [-138, 14, 0.7],
      [-108, 36, 0.6],
    ],
    // tipo dei segmenti (dal punto i al punto i + 1)
    segments: { 13: 'ramp', 14: 'gap' },
    // il paese bianco: segmenti con le case ai lati
    town: [4, 12],
    features: {
      // file di cubi degli oggetti
      itemRows: [
        { seg: 1, at: 0.45 }, { seg: 6, at: 0.6 }, { seg: 12, at: 0.15 }, { seg: 16, at: 0.25 }, { seg: 19, at: 0.55 },
      ],
      // pannelli turbo: lateral = spostamento dal centro (metri, positivo = a destra)
      boostPads: [
        { seg: 3, at: 0.55, lateral: -3.5 }, { seg: 13, at: 0.2, lateral: -3 }, { seg: 13, at: 0.2, lateral: 3 },
        { seg: 13, at: 0.62, lateral: 0 }, { seg: 10, at: 0.35, lateral: 3.5 }, { seg: 18, at: 0.45, lateral: 3 },
      ],
      // trampolini piccoli: si salta un po' (lateral come sopra)
      kickers: [{ seg: 2, at: 0.55, lateral: 0 }, { seg: 17, at: 0.55, lateral: -2.5 }],
      // file di monete: count monete a 3 m l'una dall'altra
      coins: [
        { seg: 0, at: 0.35, lateral: 3, count: 5 }, { seg: 2, at: 0.15, lateral: -4, count: 5 },
        { seg: 4, at: 0.5, lateral: 3, count: 4 }, { seg: 7, at: 0.6, lateral: -2, count: 4 },
        { seg: 9, at: 0.6, lateral: 4, count: 4 }, { seg: 11, at: 0.3, lateral: -3.5, count: 5 },
        { seg: 15, at: 0.35, lateral: 0, count: 5 }, { seg: 18, at: 0.1, lateral: -3, count: 4 },
        { seg: 20, at: 0.4, lateral: 2.5, count: 5 },
      ],
    },
  },
  ayolandia_beach: {
    id: 'ayolandia_beach',
    name: 'Circuito di Ayolandia Beach',
    vehicle: 'jetski',
    water: true,
    laps: 3,
    halfWidth: 9, // metà larghezza del canale tra le boe
    curb: 1.6, // la fila di boe rosse e verdi
    offroad: 6, // acqua bassa (sabbia sotto): rallenta
    wall: 0.9, // galleggianti arancioni e bianchi
    // [x, z, altezza]: tutto a livello del mare
    points: [
      [-50, 62, 0], [30, 62, 0], [100, 52, 0], [152, 22, 0], [175, -25, 0], [165, -78, 0],
      [128, -112, 0], [78, -108, 0], [44, -74, 0], [0, -62, 0], [-32, -96, 0], [-62, -140, 0],
      [-118, -152, 0], [-168, -122, 0], [-188, -62, 0], [-168, -2, 0], [-118, 48, 0],
    ],
    segments: {},
    // dove stanno le cose più grandi del paesaggio (segmento + punto 0-1)
    scenery: {
      arch: { seg: 5, at: 0.45 }, // arco di roccia sopra il percorso
      pier: { seg: 14, at: 0.45 }, // pontile di legno che passa sopra il percorso
    },
    features: {
      itemRows: [
        { seg: 1, at: 0.55 }, { seg: 4, at: 0.7 }, { seg: 8, at: 0.5 }, { seg: 11, at: 0.6 }, { seg: 15, at: 0.3 },
      ],
      boostPads: [
        { seg: 2, at: 0.6, lateral: 3 }, { seg: 6, at: 0.4, lateral: -3 }, { seg: 9, at: 0.55, lateral: 0 },
        { seg: 12, at: 0.45, lateral: -3.5 }, { seg: 13, at: 0.6, lateral: 3.5 }, { seg: 16, at: 0.5, lateral: 0 },
      ],
      coins: [
        { seg: 0, at: 0.3, lateral: -3, count: 5 }, { seg: 2, at: 0.2, lateral: -4, count: 5 },
        { seg: 3, at: 0.5, lateral: 3.5, count: 4 }, { seg: 5, at: 0.2, lateral: 0, count: 5 },
        { seg: 7, at: 0.4, lateral: -2.5, count: 4 }, { seg: 10, at: 0.3, lateral: 3, count: 5 },
        { seg: 12, at: 0.15, lateral: 2.5, count: 4 }, { seg: 14, at: 0.2, lateral: -3, count: 5 },
        { seg: 16, at: 0.15, lateral: 3, count: 4 },
      ],
    },
  },
  ayoplanet: {
    id: 'ayoplanet',
    name: 'Circuito di Ayoplanet',
    vehicle: 'ship',
    space: true,
    laps: 3,
    halfWidth: 10, // metà larghezza della pista arcobaleno
    curb: 0.8, // bordo luminoso
    offroad: 0, // niente erba: oltre il bordo c'è il vuoto
    wall: 1.3, // barriera di energia (solo dove la pista non è aperta)
    // [x, z, altezza]: la pista galleggia nello spazio, sale, salta e passa sopra se stessa
    points: [
      [-70, 40, 20], [20, 40, 20], [95, 42, 22], [140, 20, 25], [160, -25, 29], [148, -72, 33],
      [105, -105, 36], [55, -112, 38], [15, -112, 41], [-30, -112, 36], [-64, -90, 34], [-52, -40, 37],
      [-16, 0, 43], [-12, 45, 46], [-20, 95, 44], [-52, 128, 40], [-102, 134, 35], [-146, 108, 30],
      [-160, 68, 25], [-134, 42, 21],
    ],
    // trampolino sul vuoto: dal segmento 8 al 9 non c'è pista (si vola)
    segments: { 7: 'ramp', 8: 'gap' },
    // segmenti senza barriere: uscendo dal bordo si cade nel vuoto (e si viene riportati in pista)
    open: [1, 2, 12, 13, 14],
    features: {
      itemRows: [
        { seg: 0, at: 0.7 }, { seg: 5, at: 0.3 }, { seg: 10, at: 0.35 }, { seg: 13, at: 0.6 }, { seg: 17, at: 0.3 },
      ],
      boostPads: [
        { seg: 1, at: 0.5, lateral: -4 }, { seg: 1, at: 0.5, lateral: 4 }, { seg: 4, at: 0.5, lateral: 3 },
        { seg: 7, at: 0.6, lateral: 0 }, { seg: 11, at: 0.5, lateral: 0 }, { seg: 16, at: 0.4, lateral: -3.5 },
      ],
      coins: [
        { seg: 1, at: 0.7, lateral: 7, count: 5 }, { seg: 3, at: 0.3, lateral: -3, count: 4 },
        { seg: 6, at: 0.3, lateral: 2, count: 5 }, { seg: 9, at: 0.45, lateral: 0, count: 4 },
        { seg: 12, at: 0.3, lateral: -6, count: 5 }, { seg: 14, at: 0.4, lateral: 5, count: 4 },
        { seg: 15, at: 0.5, lateral: 0, count: 5 }, { seg: 18, at: 0.3, lateral: -3, count: 4 },
        { seg: 19, at: 0.5, lateral: 3, count: 4 },
      ],
    },
  },
  ayolandia_skyfly: {
    id: 'ayolandia_skyfly',
    name: 'Circuito di Ayolandia SkyFly',
    vehicle: 'hangglider',
    sky: true,
    laps: 3,
    halfWidth: 9, // metà larghezza della corrente d'aria
    curb: 0.5, // bordo bianco della corrente
    offroad: 5.5, // banchi di nuvole ai lati: rallentano
    wall: 2.1, // altezza dei festoni di bandierine
    // [x, z, altezza]: si vola sopra l'isola di Ayolandia (il terreno sta a 0). Si sale fino a 144 m, si
    // scende in una spirale attorno all'isola volante col faro (i punti 7-11: il giro sotto passa 24 m
    // più in basso di quello sopra), poi la picchiata nel tunnel di nuvole e il ritorno verso il via.
    points: [
      [-60, 50, 110], [20, 50, 110], [92, 46, 112], [146, 22, 118], [166, -30, 127], [142, -80, 136],
      [88, -100, 142], [32, -97, 144], [-4, -62, 138], [32, -27, 132], [68, -62, 126], [30, -98, 120],
      [-28, -112, 114], [-88, -132, 102], [-145, -140, 95], [-190, -108, 95], [-198, -58, 99],
      [-168, -18, 104], [-176, 24, 108], [-140, 52, 110],
    ],
    segments: {},
    // dove stanno le cose più grandi del paesaggio (segmento + punto 0-1)
    scenery: {
      rainbow: { seg: 4, at: 0.35 }, // arcobaleno sopra il percorso
      tunnel: { seg: 12, from: 0.3, to: 0.98 }, // tunnel di nuvole nella picchiata
      island: { x: 32, z: -62, y: 131 }, // isola volante col faro, al centro della spirale
    },
    features: {
      itemRows: [
        { seg: 1, at: 0.5 }, { seg: 5, at: 0.2 }, { seg: 9, at: 0.5 }, { seg: 13, at: 0.6 }, { seg: 17, at: 0.4 },
      ],
      // nel cielo i pannelli turbo sono anelli di vento da attraversare
      boostPads: [
        { seg: 2, at: 0.6, lateral: -3 }, { seg: 3, at: 0.8, lateral: 3 }, { seg: 6, at: 0.5, lateral: 0 },
        { seg: 10, at: 0.5, lateral: -2.5 }, { seg: 12, at: 0.4, lateral: -3.5 }, { seg: 12, at: 0.4, lateral: 3.5 },
        { seg: 15, at: 0.5, lateral: 3 }, { seg: 18, at: 0.7, lateral: -3 },
      ],
      coins: [
        { seg: 0, at: 0.35, lateral: 3, count: 5 }, { seg: 2, at: 0.1, lateral: -4, count: 5 },
        { seg: 4, at: 0.5, lateral: 3, count: 5 }, { seg: 7, at: 0.3, lateral: -3, count: 4 },
        { seg: 8, at: 0.6, lateral: 0, count: 5 }, { seg: 11, at: 0.3, lateral: 3, count: 4 },
        { seg: 13, at: 0.05, lateral: 0, count: 5 }, { seg: 14, at: 0.5, lateral: -3, count: 4 },
        { seg: 16, at: 0.3, lateral: 2.5, count: 5 }, { seg: 19, at: 0.3, lateral: -3, count: 5 },
      ],
    },
  },
  ayolandia_sotterranea: {
    id: 'ayolandia_sotterranea',
    name: 'Circuito di Ayolandia Sotterranea',
    vehicle: 'minecart',
    laps: 3,
    halfWidth: 7.6, // metà larghezza della massicciata con le quattro rotaie
    curb: 0.4,
    offroad: 3.4, // bordo di ghiaia (ci passa anche la rotaia d'oro)
    wall: 0.8,
    // il volo iniziale resta basso, dentro la caverna: spostamento di lato e altezza da cui parte
    intro: { side: 3.5, up: 6.5 },
    // [x, z, altezza]: si sale fino al ponte alto, che passa sopra il rettilineo d'arrivo, poi il salto
    points: [
      [-70, 40, 4], [10, 40, 4], [80, 40, 4], [135, 28, 5], [166, -12, 8], [160, -62, 13],
      [122, -94, 17], [72, -94, 19], [34, -62, 20], [10, -14, 20], [-4, 40, 20], [-20, 90, 18],
      [-58, 122, 14], [-112, 120, 10], [-160, 100, 7], [-186, 54, 5], [-164, 10, 4], [-118, 20, 4],
    ],
    segments: { 11: 'ramp', 12: 'gap' },
    // ponti di legno sopra il burrone di lava (segmenti senza terreno sotto)
    bridges: [4, 8, 9, 10, 11],
    // gallerie scavate nella roccia: da un punto (segmento.punto) a un altro
    tunnels: [[2.25, 3.35], [6.25, 7.75], [14.15, 15.75]],
    // Rotaie: ogni rotaia è una lista di punti [dove (segmento.punto), spostamento di lato, altezza in più];
    // tra due punti ci si passa con una curva morbida. Posti normali: -5.4, -1.8, 1.8, 5.4 (0-3); la 4 è la
    // rotaia d'oro, che esiste solo in due tratti (`only`) e ci si arriva solo con gli scambi.
    // `broken`: tratti crollati (sui ponti): chi ci arriva cade.
    rails: {
      list: [
        { keys: [[6.1, -5.4], [6.7, -1.8], [13.35, -1.8], [13.95, -5.4]], broken: [[8.5, 8.95]] },
        { keys: [[2.3, -1.8], [2.8, 1.8], [6.1, 1.8], [6.7, 5.4], [13.35, 5.4], [13.95, 1.8], [16.2, 1.8], [16.9, -1.8]], broken: [[9.6, 9.98]] },
        { keys: [[2.3, 1.8], [2.8, -1.8], [6.1, -1.8], [6.7, -5.4], [13.35, -5.4, 0], [13.65, -3.6, 2.4], [13.95, -1.8, 0], [16.2, -1.8], [16.9, 1.8]], broken: [[10.45, 10.85]] },
        { keys: [[6.1, 5.4], [6.7, 1.8], [13.35, 1.8, 0], [13.65, 3.6, 2.4], [13.95, 5.4, 0]] },
        {
          gold: true,
          only: [[3.0, 5.3], [14.3, 15.9]],
          keys: [[3.0, -5.4, 0], [3.4, -9.2, 1.6], [4.9, -9.2, 1.6], [5.3, -5.4, 0], [14.3, 5.4, 0], [14.7, 9.2, 1.6], [15.5, 9.2, 1.6], [15.9, 5.4, 0]],
        },
      ],
      // scambi: dalla rotaia `from` alla `to` in `len` metri; `auto`: si prende da solo (fine di una rotaia)
      switches: [
        { at: 0.5, from: 1, to: 3, len: 24 }, { at: 1.4, from: 3, to: 1, len: 24 },
        { at: 3.0, from: 0, to: 4, len: 20 }, { at: 4.95, from: 4, to: 0, len: 18, auto: true },
        { at: 7.2, from: 3, to: 2, len: 24 }, { at: 8.05, from: 0, to: 1, len: 20 },
        { at: 9.15, from: 1, to: 0, len: 18 }, { at: 11.05, from: 2, to: 3, len: 20 },
        { at: 14.3, from: 3, to: 4, len: 18 }, { at: 15.55, from: 4, to: 3, len: 16, auto: true },
        { at: 17.0, from: 0, to: 2, len: 24 },
      ],
    },
    features: {
      itemRows: [{ seg: 1, at: 0.7 }, { seg: 5, at: 0.6 }, { seg: 9, at: 0.25 }, { seg: 13, at: 0.15 }, { seg: 17, at: 0.6 }],
      // sulle rotaie cubi, pannelli e monete stanno su una rotaia (`rail`)
      boostPads: [
        { seg: 1, at: 0.2, rail: 3 }, { seg: 3, at: 0.75, rail: 4 }, { seg: 4, at: 0.55, rail: 4 }, { seg: 5, at: 0.35, rail: 2 },
        { seg: 7, at: 0.8, rail: 2 }, { seg: 9, at: 0.5, rail: 3 }, { seg: 11, at: 0.65, rail: 0 }, { seg: 11, at: 0.65, rail: 3 },
        { seg: 14, at: 0.8, rail: 4 }, { seg: 15, at: 0.35, rail: 4 }, { seg: 16, at: 0.6, rail: 0 },
      ],
      coins: [
        { seg: 0, at: 0.3, rail: 0, count: 5 }, { seg: 2, at: 0.85, rail: 1, count: 4 }, { seg: 3, at: 0.45, rail: 4, count: 5 },
        { seg: 4, at: 0.2, rail: 4, count: 5 }, { seg: 5, at: 0.75, rail: 1, count: 4 }, { seg: 7, at: 0.3, rail: 0, count: 4 },
        { seg: 8, at: 0.45, rail: 3, count: 5 }, { seg: 10, at: 0.2, rail: 1, count: 5 }, { seg: 13, at: 0.6, rail: 2, count: 4 },
        { seg: 14, at: 0.6, rail: 4, count: 4 }, { seg: 15, at: 0.05, rail: 4, count: 5 }, { seg: 16, at: 0.9, rail: 3, count: 5 },
      ],
    },
  },
  ayomountain: {
    id: 'ayomountain',
    name: 'Circuito di Ayo delle Nevi',
    vehicle: 'snowmobile',
    snow: true,
    laps: 3,
    halfWidth: 9, // metà larghezza della pista battuta
    curb: 1.1, // bordo segnato dai paletti blu e arancioni
    offroad: 5.2, // neve fresca: rallenta
    wall: 1.2, // reti rosse di sicurezza
    // [x, z, altezza]: dalla valle si sale in cima al trampolino (72 m), rincorsa, salto e atterraggio (dritti,
    // punti 10-13), poi giù con lo slalom
    points: [
      [-60, 50, 12], [20, 50, 12], [90, 46, 13], [140, 20, 17], [158, -30, 23], [128, -70, 30],
      [82, -62, 37], [46, -84, 45], [58, -124, 55], [50, -156, 65], [20, -171, 72], [-40, -171, 60],
      [-96, -170, 27], [-152, -152, 27], [-180, -78, 26], [-142, -50, 24], [-126, -10, 20], [-164, 16, 17],
      [-142, 46, 13],
    ],
    segments: {},
    // trampolino da salto con gli sci: rincorsa ripida che si addolcisce sul dente (0), tre metri di scalino, poi
    // il pendio dell'atterraggio che scende come il volo e si spiana in fondo
    ski: {
      takeoff: 11,
      profile: [
        [-62, 72], [-54, 71.2], [-46, 68], [-36, 63], [-26, 58.4], [-16, 55], [-8, 53.6], [0, 53],
        [1, 50], [10, 49], [20, 46.4], [30, 42.6], [40, 38.4], [50, 34.4], [60, 31], [70, 28.6], [82, 27.2], [96, 27],
      ],
      under: [[-50, 69], [-40, 56], [-28, 51], [0, 49.6]],
    },
    // dove stanno le cose più grandi del paesaggio (segmento.punto)
    scenery: {
      iceTunnel: [4.15, 5.35], // tunnel di ghiaccio
      village: [0, 2], // chalet lungo questi segmenti
      slalom: [14.2, 17.6], // porte dello slalom ai bordi
    },
    features: {
      itemRows: [
        { seg: 1, at: 0.5 }, { seg: 5, at: 0.6 }, { seg: 9, at: 0.4 }, { seg: 13, at: 0.3 }, { seg: 17, at: 0.3 },
      ],
      boostPads: [
        { seg: 2, at: 0.7, lateral: 3 }, { seg: 4, at: 0.7, lateral: -3 }, { seg: 7, at: 0.6, lateral: 3 },
        { seg: 10, at: 0.35, lateral: 0 }, { seg: 14, at: 0.5, lateral: 3 }, { seg: 16, at: 0.5, lateral: -3 },
        { seg: 18, at: 0.6, lateral: 0 },
      ],
      // (nessuno sulla salita: prima del trampolino grande non si salta)
      kickers: [{ seg: 2, at: 0.15, lateral: -2.5 }, { seg: 15, at: 0.55, lateral: 2 }],
      coins: [
        { seg: 0, at: 0.35, lateral: -3, count: 5 }, { seg: 1, at: 0.8, lateral: 3, count: 5 },
        { seg: 3, at: 0.5, lateral: -3, count: 5 }, { seg: 5, at: 0.1, lateral: 0, count: 4 },
        { seg: 7, at: 0.2, lateral: -3, count: 4 }, { seg: 8, at: 0.5, lateral: 3, count: 5 },
        { seg: 12, at: 0.4, lateral: 0, count: 5 }, { seg: 14, at: 0.1, lateral: -3.5, count: 5 },
        { seg: 15, at: 0.15, lateral: 3.5, count: 4 }, { seg: 17, at: 0.6, lateral: -3, count: 5 },
      ],
    },
  },
  ayo_sahara: {
    id: 'ayo_sahara',
    name: 'Circuito di Ayo del Sahara',
    vehicle: 'buggy',
    desert: true,
    laps: 3,
    halfWidth: 9.5, // metà larghezza della pista di sabbia battuta
    curb: 1.1, // bordo di pietre chiare
    offroad: 5.4, // sabbia profonda: rallenta
    wall: 1.1, // muretto di mattoni di fango
    // [x, z, altezza]: dal villaggio alle dune, poi il canyon, il tempio, il salto e il ritorno
    points: [
      [-42, 35, 6], [25, 35, 6], [83, 31, 8], [128, 10, 13], [139, -32, 9], [110, -62, 15],
      [66, -53, 9], [27, -40, 12], [3, -73, 9], [28, -108, 8], [75, -116, 9], [121, -123, 12],
      [143, -158, 15], [113, -190, 18], [63, -193, 21], [13, -190, 25], [-43, -183, 16], [-93, -171, 12],
      [-126, -136, 10], [-113, -97, 14], [-95, -63, 9], [-114, -30, 12], [-124, 6, 8], [-93, 33, 6],
    ],
    segments: { 14: 'ramp', 15: 'gap' },
    // dove stanno le cose più grandi del paesaggio (segmento.punto)
    scenery: {
      canyon: [8.1, 10.7], // pareti di roccia rossa
      arch: 9.45, // arco di roccia sopra la pista
      temple: [12.75, 14.35], // colonne ai lati con le travi di pietra sopra
      village: [21.7, 2.2], // case di fango (passa dal traguardo)
      oasis: { x: -37, z: -15, r: 18 },
    },
    features: {
      itemRows: [
        { seg: 1, at: 0.5 }, { seg: 5, at: 0.6 }, { seg: 10, at: 0.2 }, { seg: 13, at: 0.35 }, { seg: 17, at: 0.5 }, { seg: 21, at: 0.3 },
      ],
      boostPads: [
        { seg: 2, at: 0.75, lateral: 3 }, { seg: 5, at: 0.9, lateral: -3 }, { seg: 8, at: 0.75, lateral: 0 },
        { seg: 11, at: 0.15, lateral: 3 }, { seg: 14, at: 0.4, lateral: 0 }, { seg: 19, at: 0.75, lateral: -3 },
        { seg: 22, at: 0.5, lateral: 2.5 },
      ],
      kickers: [
        { seg: 2, at: 0.2, lateral: -2.5 }, { seg: 6, at: 0.4, lateral: 1 }, { seg: 17, at: 0.15, lateral: 2.5 }, { seg: 19, at: 0.3, lateral: 0 },
      ],
      coins: [
        { seg: 0, at: 0.4, lateral: 3, count: 5 }, { seg: 1, at: 0.8, lateral: -3, count: 5 },
        { seg: 3, at: 0.4, lateral: 3, count: 5 }, { seg: 6, at: 0.75, lateral: -3, count: 4 },
        { seg: 8, at: 0.3, lateral: 3, count: 4 }, { seg: 9, at: 0.5, lateral: 0, count: 5 },
        { seg: 12, at: 0.4, lateral: -3.5, count: 5 }, { seg: 16, at: 0.6, lateral: 0, count: 5 },
        { seg: 18, at: 0.4, lateral: -3.5, count: 5 }, { seg: 20, at: 0.5, lateral: 3, count: 4 },
        { seg: 22, at: 0.75, lateral: -3, count: 5 },
      ],
    },
  },
  ayo_amazzoni: {
    id: 'ayo_amazzoni',
    name: 'Circuito di Ayo delle Amazzoni',
    vehicle: 'quad',
    jungle: true,
    laps: 3,
    halfWidth: 8.8, // metà larghezza del sentiero di terra
    curb: 1.0, // radici e terra smossa
    offroad: 5, // fango ed erba alta: rallenta
    wall: 1.0, // staccionata di tronchi
    // [x, z, altezza]: dal villaggio alla laguna, su tra le rovine, salto davanti alla cascata e giù nel tronco cavo
    points: [
      [40, 37, 5], [-24, 37, 5], [-83, 34, 5.5], [-123, 12, 7], [-134, -30, 9], [-110, -60, 11],
      [-77, -51, 9], [-45, -30, 6], [-8, -25, 6], [35, -30, 6], [64, -59, 8], [46, -92, 11],
      [6, -92, 13], [-35, -104, 15], [-78, -112, 17], [-104, -147, 18], [-74, -179, 19], [-26, -184, 19.5],
      [14, -182, 23], [69, -176, 14], [107, -153, 12], [122, -115, 10], [114, -73, 9], [128, -33, 8],
      [117, 12, 6], [85, 34, 5],
    ],
    segments: { 17: 'ramp', 18: 'gap' },
    intro: { side: 4, up: 9 }, // volo iniziale sotto le chiome degli alberi
    bridges: [[7.75, 8.75], [22.5, 23.05]], // ponti di legno sul fiume (tratti, segmento.punto)
    scenery: {
      ruins: [12.1, 14.6], // rovine ai lati e portale di pietra
      gate: 12.9,
      log: [20.6, 21.55], // tronco cavo sopra la pista
      village: [25, 1.6], // palafitte e capanne (passa dal traguardo)
      lagoon: { x: -18, z: -64, r: 15 },
      // letto del fiume: dalla cascata alla laguna, passando sotto i ponti
      river: [[42, -246], [42, -179], [74, -136], [90, -100], [93, -70], [118, -52], [157, -46], [224, -22]],
      stream: [[-18, -64], [-11, -43], [-8, -25], [2, -3], [32, 5], [67, -8], [88, -35], [98, -59]],
    },
    features: {
      itemRows: [
        { seg: 1, at: 0.5 }, { seg: 5, at: 0.3 }, { seg: 9, at: 0.4 }, { seg: 14, at: 0.3 }, { seg: 20, at: 0.35 }, { seg: 24, at: 0.4 },
      ],
      boostPads: [
        { seg: 2, at: 0.7, lateral: -3 }, { seg: 6, at: 0.8, lateral: 0 }, { seg: 10, at: 0.1, lateral: 3 },
        { seg: 13, at: 0.4, lateral: -3 }, { seg: 17, at: 0.4, lateral: 0 }, { seg: 21, at: 0.15, lateral: 0 },
        { seg: 24, at: 0.75, lateral: 3 },
      ],
      kickers: [{ seg: 2, at: 0.2, lateral: 2.5 }, { seg: 9, at: 0.65, lateral: 0 }, { seg: 15, at: 0.5, lateral: -2 }, { seg: 21, at: 0.8, lateral: 1.5 }],
      coins: [
        { seg: 0, at: 0.4, lateral: -3, count: 5 }, { seg: 1, at: 0.8, lateral: 3, count: 5 },
        { seg: 4, at: 0.3, lateral: 3, count: 5 }, { seg: 7, at: 0.3, lateral: -3, count: 4 },
        { seg: 8, at: 0.15, lateral: 0, count: 5 }, { seg: 11, at: 0.4, lateral: -3, count: 4 },
        { seg: 13, at: 0.6, lateral: 3, count: 5 }, { seg: 16, at: 0.4, lateral: -3, count: 5 },
        { seg: 19, at: 0.35, lateral: 0, count: 5 }, { seg: 21, at: 0.4, lateral: 3, count: 5 },
        { seg: 22, at: 0.6, lateral: 0, count: 5 }, { seg: 25, at: 0.3, lateral: -3, count: 5 },
      ],
    },
  },
};

export const CIRCUIT_IDS = Object.keys(CIRCUITS);
// nome dei mezzi (card della schermata iniziale e titolo della gara)
export const VEHICLE_NAMES = {
  kart: 'Kart', jetski: "Moto d'acqua", ship: 'Navicelle', hangglider: 'Deltaplani', minecart: 'Carrelli', snowmobile: 'Motoslitte',
  buggy: 'Buggy', quad: 'Quad',
};
export const getCircuit = (id) => CIRCUITS[id] ?? CIRCUITS.ayolandia;

const SPACING = 1; // metri tra un campione e l'altro (circa)

export class Track {
  constructor(def = CIRCUITS.ayolandia) {
    const THREE = getThree();
    this.def = def;
    this.halfWidth = def.halfWidth;
    this.curb = def.curb;
    this.offroad = def.offroad;
    // dove sta il muro (dal centro)
    this.wallAt = def.halfWidth + def.curb + def.offroad;
    const pts = def.points.map(([x, z, y]) => new THREE.Vector3(x, y, z));
    this.curve = new THREE.CatmullRomCurve3(pts, true, 'centripetal');
    this.length = this.curve.getLength();
    const n = Math.round(this.length / SPACING);
    this.n = n;
    this.spacing = this.length / n;
    const nPts = pts.length;
    this.samples = [];
    for (let i = 0; i < n; i++) {
      const u = i / n;
      const t = this.curve.getUtoTmapping(u);
      const pos = this.curve.getPointAt(u);
      const seg = Math.min(nPts - 1, Math.floor(t * nPts));
      this.samples.push({ i, pos, seg, segAt: t * nPts - seg, type: def.segments[seg] ?? 'road' });
    }
    for (let i = 0; i < n; i++) {
      const s = this.samples[i];
      const a = this.samples[(i - 1 + n) % n].pos;
      const b = this.samples[(i + 1) % n].pos;
      const t = new THREE.Vector3().subVectors(b, a);
      const flat = new THREE.Vector3(t.x, 0, t.z).normalize();
      s.tangent = flat;
      s.right = new THREE.Vector3(-flat.z, 0, flat.x);
      s.heading = Math.atan2(flat.x, flat.z);
      // pendenza (metri in su per metro in avanti)
      s.slope = (b.y - a.y) / Math.max(0.01, Math.hypot(t.x, t.z));
      s.gap = s.type === 'gap';
      // ponte di legno sul fiume (giungla): sotto non c'è terreno
      s.bridge = Boolean(def.jungle && (def.bridges ?? []).some(([a, b]) => s.seg + s.segAt >= a && s.seg + s.segAt <= b));
      // nello spazio: tratto senza barriere (oltre il bordo si cade)
      s.open = Boolean(def.space && (def.open ?? []).includes(s.seg));
    }
    // curvatura: quanto gira la strada nei prossimi metri (per l'IA e i cordoli)
    for (let i = 0; i < n; i++) {
      const s = this.samples[i];
      const ahead = this.samples[(i + 6) % n];
      s.turn = angleDiff(ahead.heading, s.heading) / (6 * this.spacing); // radianti al metro
    }
    this.jumpAt = -1; // stacco del trampolino da sci (campione)
    if (def.ski) this.buildSki();
    // trampolino: l'ultimo campione prima del vuoto, e l'ultimo del vuoto (-1 se non ci sono)
    this.rampEnd = this.samples.findIndex((s, i) => s.type === 'ramp' && this.samples[(i + 1) % n].gap);
    this.gapEnd = this.samples.findIndex((s, i) => s.gap && !this.samples[(i + 1) % n].gap);
    this.buildGrid();
    this.rails = null;
    if (def.rails) this.buildRails();
  }

  // Campione al punto "segmento.punto" (es. 8.5 = a metà del segmento 8).
  indexOf(p) {
    const seg = Math.floor(p + 1e-6);
    return this.indexAt(seg, p - seg);
  }

  // Trampolino da salto con gli sci (`ski`): altezze della strada dal profilo, metri dallo stacco (`ski`),
  // rincorsa (`inrun`), scalino subito dopo il dente (`step`: lì non si disegna la strada), terreno sotto (`ground`).
  buildSki() {
    const { takeoff, profile, under } = this.def.ski;
    const n = this.n;
    this.jumpAt = this.indexOf(takeoff);
    const walk = (dir, end) => {
      let d = 0;
      for (let i = this.jumpAt; ; i += dir) {
        const s = this.sample(i);
        if (i !== this.jumpAt) {
          const p = this.sample(i - dir).pos;
          d += Math.hypot(s.pos.x - p.x, s.pos.z - p.z) * dir;
        }
        if (d * dir > end) return;
        s.ski = d;
      }
    };
    walk(-1, -profile[0][0]);
    walk(1, profile[profile.length - 1][0]);
    const before = profile.filter(([d]) => d <= 0);
    const after = profile.filter(([d]) => d > 0);
    const zone = this.samples.filter((s) => s.ski != null);
    for (const s of zone) {
      // alle due estremità si passa piano dall'altezza della curva a quella del profilo
      const w = Math.min(1, (s.ski - profile[0][0]) / 12, (profile[profile.length - 1][0] - s.ski) / 12);
      s.pos.y += (curveAt(s.ski <= 0 ? before : after, s.ski) - s.pos.y) * w * w * (3 - 2 * w);
      s.inrun = s.ski <= 0 && s.ski >= under[0][0];
      if (s.inrun) s.ground = Math.min(s.pos.y, curveAt(under, s.ski));
    }
    const slope = (a, b) => (b.pos.y - a.pos.y) / Math.max(0.01, Math.hypot(b.pos.x - a.pos.x, b.pos.z - a.pos.z));
    for (const s of this.samples) s.slope = slope(this.sample(s.i - 1), this.sample(s.i + 1));
    // (la pendenza dello scalino non conta)
    const J = this.jumpAt;
    this.sample(J).slope = slope(this.sample(J - 1), this.sample(J));
    this.sample(J + 1).slope = slope(this.sample(J + 1), this.sample(J + 2));
    this.sample(J + 1).step = true;
    this.skiEnd = zone.reduce((best, s) => (s.ski > best.ski ? s : best)).i;
  }

  // ------------------------------------------------------------------ rotaie (solo Ayolandia Sotterranea)

  // Per ogni rotaia, a ogni campione: spostamento di lato (lat), altezza in più (up) e se c'è (on: 0 sopra il
  // burrone del salto, nei tratti crollati e, per la rotaia d'oro, fuori dai suoi tratti).
  buildRails() {
    const { list, switches } = this.def.rails;
    const n = this.n;
    const inside = (i, a, b) => (a <= b ? i >= a && i <= b : i >= a || i <= b);
    this.rails = list.map((R, r) => {
      const keys = R.keys.map(([p, lat, up = 0]) => ({ i: this.indexOf(p), lat, up }));
      const only = R.only?.map(([a, b]) => [this.indexOf(a), this.indexOf(b)]);
      const broken = (R.broken ?? []).map(([a, b]) => [this.indexOf(a), this.indexOf(b)]);
      const lat = new Float32Array(n);
      const up = new Float32Array(n);
      const on = new Uint8Array(n);
      for (let i = 0; i < n; i++) {
        // punto prima e punto dopo (la pista è chiusa: dopo l'ultimo c'è il primo)
        let k = keys.length - 1;
        while (k >= 0 && keys[k].i > i) k -= 1;
        const a = keys[(k + keys.length) % keys.length];
        const b = keys[(k + 1) % keys.length];
        const span = (b.i - a.i + n) % n || n;
        const t = ((i - a.i + n) % n) / span;
        const e = t * t * (3 - 2 * t);
        lat[i] = a.lat + (b.lat - a.lat) * e;
        up[i] = a.up + (b.up - a.up) * e;
        on[i] = !this.samples[i].gap && (!only || only.some(([x, y]) => inside(i, x, y))) && !broken.some(([x, y]) => inside(i, x, y)) ? 1 : 0;
      }
      return { id: r, gold: Boolean(R.gold), lat, up, on, broken };
    });
    this.switches = switches.map((s, id) => {
      const start = this.indexOf(s.at);
      const len = s.len / this.spacing;
      // da che parte porta: -1 a sinistra, +1 a destra
      const dir = Math.sign(this.railLat(s.to, start + len) - this.railLat(s.from, start + len));
      return { id, from: s.from, to: s.to, start, len, dir, auto: Boolean(s.auto) };
    });
  }

  railValue(arr, idx) {
    const n = this.n;
    const i = Math.floor(idx);
    const a = arr[((i % n) + n) % n];
    const b = arr[(((i + 1) % n) + n) % n];
    return a + (b - a) * (idx - i);
  }

  railLat(r, idx) {
    return this.railValue(this.rails[r].lat, idx);
  }

  railUp(r, idx) {
    return this.railValue(this.rails[r].up, idx);
  }

  railOn(r, idx) {
    const n = this.n;
    return this.rails[r].on[((Math.round(idx) % n) + n) % n] === 1;
  }

  // Spostamento e altezza lungo uno scambio, `u` da 0 (inizio) a 1 (fine).
  switchAt(sw, u, out = {}) {
    const idx = sw.start + u * sw.len;
    const e = u * u * (3 - 2 * u);
    out.lat = this.railLat(sw.from, idx) * (1 - e) + this.railLat(sw.to, idx) * e;
    out.up = this.railUp(sw.from, idx) * (1 - e) + this.railUp(sw.to, idx) * e;
    return out;
  }

  sample(i) {
    const n = this.n;
    return this.samples[((i % n) + n) % n];
  }

  // Indice del campione al punto `at` (0-1) del segmento `seg`.
  indexAt(seg, at) {
    const target = seg + at;
    let best = 0;
    let bestD = Infinity;
    for (const s of this.samples) {
      const d = Math.abs(s.seg + s.segAt - target);
      if (d < bestD) {
        bestD = d;
        best = s.i;
      }
    }
    return best;
  }

  // Punto della pista al campione i (anche frazionario), spostato di lato di `lateral` metri e in alto di `up`.
  pointAt(i, lateral = 0, up = 0, out = null) {
    const THREE = getThree();
    const a = this.sample(Math.floor(i));
    const b = this.sample(Math.floor(i) + 1);
    const f = i - Math.floor(i);
    out ??= new THREE.Vector3();
    out.lerpVectors(a.pos, b.pos, f);
    const rx = a.right.x + (b.right.x - a.right.x) * f;
    const rz = a.right.z + (b.right.z - a.right.z) * f;
    out.x += rx * lateral;
    out.z += rz * lateral;
    out.y += up;
    return out;
  }

  // Griglia per trovare in fretta il campione più vicino a un punto (celle da 12 m).
  buildGrid() {
    this.cell = 12;
    this.grid = new Map();
    for (const s of this.samples) {
      const key = this.key(Math.floor(s.pos.x / this.cell), Math.floor(s.pos.z / this.cell));
      if (!this.grid.has(key)) this.grid.set(key, []);
      this.grid.get(key).push(s);
    }
  }

  key(cx, cz) {
    return cx * 100003 + cz;
  }

  // Campione più vicino (in pianta) a (x, z) entro `radius` metri, anche tra quelli del vuoto se `gaps`.
  nearest(x, z, radius = 40, { gaps = true } = {}) {
    const r = Math.ceil(radius / this.cell);
    const cx = Math.floor(x / this.cell);
    const cz = Math.floor(z / this.cell);
    let best = null;
    let bestD = radius * radius;
    for (let i = -r; i <= r; i++) {
      for (let j = -r; j <= r; j++) {
        const list = this.grid.get(this.key(cx + i, cz + j));
        if (!list) continue;
        for (const s of list) {
          if (!gaps && s.gap) continue;
          const d = (s.pos.x - x) ** 2 + (s.pos.z - z) ** 2;
          if (d < bestD) {
            bestD = d;
            best = s;
          }
        }
      }
    }
    return best ? { sample: best, dist: Math.sqrt(bestD) } : null;
  }

  // Dove sta il punto (x, z) rispetto alla pista. `hint` = indice del campione di prima (si cerca vicino).
  // Restituisce { idx (frazionario), lateral, y (altezza del centro strada), sample }.
  query(x, z, hint = null, out = {}) {
    const n = this.n;
    let best = -1;
    let bestD = Infinity;
    if (hint != null) {
      const h = Math.round(hint);
      for (let k = -24; k <= 24; k++) {
        const s = this.samples[(((h + k) % n) + n) % n];
        const d = (s.pos.x - x) ** 2 + (s.pos.z - z) ** 2;
        if (d < bestD) {
          bestD = d;
          best = s.i;
        }
      }
    }
    if (best < 0 || bestD > 30 * 30) {
      const near = this.nearest(x, z, 80);
      if (near) best = near.sample.i;
      else if (best < 0) best = 0;
    }
    // tratto tra il campione e quello dopo (o prima), e a che punto: quanto si è avanti rispetto alla linea di
    // traverso del primo e indietro rispetto a quella del secondo. Così anche in curva, lontano dal centro della
    // strada, passando da un tratto all'altro la posizione (e l'altezza) non fa scalini.
    const ahead = (s) => (x - s.pos.x) * s.tangent.x + (z - s.pos.z) * s.tangent.z;
    const i0 = ahead(this.samples[best]) < 0 ? (best - 1 + n) % n : best;
    const a = this.samples[i0];
    const b = this.samples[(i0 + 1) % n];
    const da = Math.max(0, ahead(a));
    const db = Math.max(0, -ahead(b));
    const f = da + db > 1e-6 ? da / (da + db) : 0;
    const px = a.pos.x + (b.pos.x - a.pos.x) * f;
    const pz = a.pos.z + (b.pos.z - a.pos.z) * f;
    const rx = a.right.x + (b.right.x - a.right.x) * f;
    const rz = a.right.z + (b.right.z - a.right.z) * f;
    out.idx = i0 + f;
    out.lateral = (x - px) * rx + (z - pz) * rz;
    out.y = a.pos.y + (b.pos.y - a.pos.y) * f;
    out.sample = f < 0.5 ? a : b;
    return out;
  }

  // Distanza in avanti (in campioni) da `from` a `to`, tra -n/2 e n/2.
  delta(from, to) {
    const n = this.n;
    let d = (to - from) % n;
    if (d > n / 2) d -= n;
    if (d < -n / 2) d += n;
    return d;
  }
}

// Altezza al punto d di una linea morbida che passa per i punti [d, y] senza andare mai oltre (Hermite monotona).
function curveAt(keys, d) {
  const last = keys.length - 1;
  if (d <= keys[0][0]) return keys[0][1];
  if (d >= keys[last][0]) return keys[last][1];
  let k = 0;
  while (d > keys[k + 1][0]) k += 1;
  const m = (i) => (keys[i + 1][1] - keys[i][1]) / (keys[i + 1][0] - keys[i][0]);
  const tan = (i) => {
    if (i === 0) return m(0);
    if (i === last) return m(last - 1);
    const [a, b] = [m(i - 1), m(i)];
    return a * b <= 0 ? 0 : (2 * a * b) / (a + b);
  };
  const [x0, y0] = keys[k];
  const [x1, y1] = keys[k + 1];
  const h = x1 - x0;
  const t = (d - x0) / h;
  const t2 = t * t;
  const t3 = t2 * t;
  return y0 * (2 * t3 - 3 * t2 + 1) + tan(k) * h * (t3 - 2 * t2 + t) + y1 * (3 * t2 - 2 * t3) + tan(k + 1) * h * (t3 - t2);
}

export function angleDiff(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}
