# Ayo Simulator

Gioco regalo per un amico, Ayo. È una **web app installabile (PWA)** pensata per essere giocata sul telefono, **iPhone (iOS) e Android**, installata sulla schermata Home (da Safari su iPhone, da Chrome su Android), e pubblicata gratuitamente su **GitHub Pages**.

Struttura del gioco: una schermata principale con Ayo in grande e, sotto, l'accesso ai minigiochi. Ogni minigioco rappresenta una situazione tipica della vita di Ayo e assegna monete. Con le monete si comprano vestiti, accessori e oggetti per personalizzare Ayo.

Testi del gioco in **italiano**. I soldi del gioco si chiamano **Ayocoins** (al singolare Ayocoin, maschile: "gli Ayocoins", "Ayocoins insufficienti"). Prima si chiamavano "monete": nei testi per il giocatore (gioco, guida, pannello admin) mai più "monete", e mai "punti" (i punti sono il punteggio delle partite, i punti aura e i punti della pallavolo). Nel codice restano i nomi interni di prima (`points`, `coins`, l'id `monete` dell'oggetto di Ayo Kart) e nelle spiegazioni di questo file "monete" vuol dire Ayocoins. Codice, nomi di file e chiavi JSON in **inglese**.

---

## Vincoli fondamentali

- **Solo file statici**: niente server nostro. Tutto gira nel browser. L'unico servizio esterno è il database online (Supabase), che il gioco chiama direttamente dal browser e che non è indispensabile: senza internet si gioca uguale (vedi "Database online").
- **Mobile first, solo verticale (portrait)**: il gioco si usa col touch su iPhone e Android. Il desktop è utile solo per sviluppare.
- **Funziona offline** dopo il primo caricamento (service worker).
- **Guida sempre aggiornata**: la pagina Guida e info (`guida/`, vedi "Guida e info") spiega tutto il gioco ai giocatori. Ogni modifica che cambia qualcosa che il giocatore vede o fa (regole, minigiochi, comandi, schermate, oggetti, prezzi, nomi, installazione) va riportata anche nella guida, nello stesso lavoro.
- **Nessuna dipendenza da CDN a runtime**: Phaser e i font vanno inclusi nel repository, così il gioco funziona offline.
- **Nessun passaggio di build obbligatorio**: JavaScript moderno con ES modules, servito così com'è. Il deploy deve consistere nel caricare i file su GitHub.
- **Percorsi sempre relativi** (`./assets/...`): su GitHub Pages il sito è servito sotto `https://<utente>.github.io/<nome-repo>/`, quindi i percorsi assoluti tipo `/assets/...` si rompono.

---

## Stack tecnico

- **Phaser 3**, versione fissata (es. 3.90.0), file `phaser.min.js` copiato in `lib/`.
- **three.js 0.160.0** (`lib/three.module.min.js`, licenza MIT in `lib/three.LICENSE`): serve ai minigiochi in 3D, Ayo Volley e Ayo Kart (coi kart, con le moto d'acqua e con le navicelle spaziali). Si carica quando serve (`loadThree()` in `src/minigames/ayoVolley/three.js`, chiamato dalle loro schermate iniziali), non all'avvio del gioco.
- Per i personaggi 3D fatti con VRoid Studio (file `.vrm`): `lib/GLTFLoader.js` e `lib/BufferGeometryUtils.js` (da three.js r160, MIT) e **three-vrm 3.5.5** di pixiv (`lib/three-vrm.module.min.js`, MIT in `lib/three-vrm.LICENSE`). Negli import di questi file `'three'` è stato riscritto in `'./three.module.min.js'` (niente import map). Si caricano con `createVRM()` in `three.js`.
- JavaScript vanilla con ES modules, nessun framework UI.
- Font pixel art incluso localmente (es. "Press Start 2P", licenza OFL) in `assets/fonts/`.
- Configurazione Phaser per pixel art: `pixelArt: true`, `roundPixels: true`, e scaling degli sprite **sempre per fattori interi** (es. 4×), così i pixel restano nitidi.

---

## Requisiti PWA per iPhone

Nel `<head>` di `index.html`:

```html
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover, user-scalable=no">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
<meta name="apple-mobile-web-app-title" content="Ayo Simulator">
<link rel="apple-touch-icon" href="./icons/apple-touch-icon.png">
<link rel="manifest" href="./manifest.json">
```

`manifest.json`: `name` "Ayo Simulator", `short_name` "Ayo Simulator" (è il nome sotto l'icona sulla Home: iOS lo prende dal manifest), `start_url` "./", `scope` "./", `display` "standalone", `orientation` "portrait", colori di sfondo e tema coerenti, icone 192 e 512 px.

Icone: disegnate dall'autore (la testa di Ayo di profilo su sfondo azzurro), da sostituire così come sono. Servono `apple-touch-icon.png` 180×180, `icon-192.png`, `icon-512.png`. iOS non supporta la trasparenza nelle icone: usare uno sfondo colorato.

Service worker (`sw.js`, registrato da `src/pwa.js`):
- Precache di tutti i file del gioco (HTML, JS, Phaser, asset, JSON, font). In `CORE` ci sono solo i file di base: gli altri si trovano da soli seguendo gli `import` dei moduli in `src/` e i percorsi scritti come stringhe nel codice e nei JSON (es. `image` e `parts` di `data/items.json`). Aggiungere un modulo o un oggetto non richiede di toccare `sw.js`; un percorso costruito a pezzi (es. `` `assets/${nome}.png` ``) invece non viene trovato, e va aggiunto a `CORE`.
- Strategia **"prima la rete"** (network-first) per tutto, anche per la pagina (tranne i personaggi 3D, vedi sotto): con internet ogni file arriva dalla rete (con `cache: 'no-cache'`, per non restare indietro di 10 minuti per la cache di GitHub Pages) e la copia salvata si aggiorna da sola. Se la rete non risponde entro `NETWORK_TIMEOUT` (3 s) o manca, si usa la copia salvata. Così il gioco è sempre aggiornato all'ultimo push **senza numeri di versione da cambiare** e senza avvisi di aggiornamento.
- **Eccezione: i file `.vrm`** (4-8 MB l'uno) arrivano subito dalla copia salvata (`cacheFirst`, `BIG_RE`), e intanto si chiede al server se sono cambiati con ETag/Last-Modified (risposta "304" senza riscaricarli; `refresh`). Un modello aggiornato si vede quindi dalla partita successiva. Prima, riscaricarli ogni volta rendeva lentissimo l'avvio di Ayo Volley sul telefono.
- Nome della cache: costante `CACHE` in `sw.js` (`ayo-v1`). Non va cambiato a ogni rilascio: cambiandolo, le copie salvate sui telefoni vengono buttate e riscaricate da capo.
- Su `localhost` il service worker è spento (e viene tolto se c'era), così le modifiche ai file si vedono subito. Per provarlo in locale aprire `http://localhost:8000/?sw=1`.

Accorgimenti specifici di iOS:
- Rispettare le **safe area** (notch e barra Home) con `env(safe-area-inset-*)`: nessun pulsante deve finire sotto il notch o la barra.
- Bloccare zoom, doppio tap e rimbalzo dello scroll: `touch-action: none` e `overscroll-behavior: none` sul body, nessuno scroll della pagina.
- Usare `100dvh` (o le dimensioni della finestra) invece di `100vh`.
- L'audio su iOS parte solo dopo un tocco dell'utente: sbloccarlo al primo tap.
- **Attenzione**: su iPhone l'app aggiunta alla Home ha uno spazio di archiviazione separato da Safari. I progressi fatti nel browser non passano all'app installata. Va bene così, ma va tenuto presente nei test.
- Chiamare `navigator.storage.persist()` dove disponibile, per ridurre il rischio che il sistema cancelli i dati.

---

## Asset del personaggio

Ayo è in pixel art, **50×98 px**, diviso in livelli PNG trasparenti tutti della stessa dimensione e già allineati: per comporre il personaggio basta sovrapporli nello stesso punto.

I PNG si tengono **con il nome che hanno nell'esportazione da Piskel** (es. `maglia_ maglietta bianca_ayo_1.png`, spazi compresi): non vanno rinominati. Sono i riferimenti nel codice a seguire i file:

- livelli del corpo (`assets/ayo/body/testa_ayo_1.png`, `assets/ayo/body/braccia_ayo_1.png`) in `BODY_PARTS` di `src/config.js`;
- tutti gli oggetti (`assets/ayo/items/...`) nei campi `image` e `parts` di `data/items.json`.

Gli id degli oggetti in `data/items.json` restano in inglese (`shirt_white`, `pants_cargo_black`...): sono quelli salvati nel salvataggio, quindi non vanno cambiati anche se cambia il nome del file.

**Ordine di disegno, dal basso verso l'alto:**

1. `head` (base del corpo)
2. slot `pants`
3. slot `shoes` (sopra i pantaloni)
4. `arms`
5. slot `shirt`
6. slot `accessory`
7. slot `held` (oggetto in mano)

Limitazione nota: il livello `head` contiene solo testa e collo, e `arms` solo gli avambracci. Busto, gambe e parte alta delle braccia non esistono sotto i vestiti, quindi canottiere o pantaloncini lascerebbero buchi. Per ora va bene, perché tutti i capi coprono le stesse zone. Più avanti si aggiungerà un livello corpo completo.

---

## Personalizzazione

Slot modificabili, che sono anche le categorie (schede) di Negozio e Guardaroba, in quest'ordine:

| Slot | Categoria | Contenuto |
| --- | --- | --- |
| `held` | OGGETTI | oggetto in mano: Lacca per Mullet, Tartare Salmone, Iphone Duo, Bastone Nukk (solo l'oggetto, disegnato sopra le braccia e la maglia) |
| `accessory` | ACCESSORI | Collana Trap, Occhiali veloci, Balaklava e Casco moto (questi due sostituiscono la testa) |
| `shirt` | SOPRA | Maglietta bianca, Felpa da Maranza, Maglietta Yamal, Addominali Gattouz, Giacca North Face |
| `pants` | SOTTO | Cargo neri, Jeans baggy, Gonnellina rosa |
| `shoes` | SCARPE | Scarpe nere, Jordan 1, Scarpe clean |
| `outfit` | OUTFIT | Pallavolo (maglia, pantaloncini e scarpe nere), Babbo Natale (giacca, pantaloni con gli stivali, cappello), Super Ayo (costume intero col mantello: resta solo la testa). Con un outfit si tiene solo l'oggetto in mano (con Super Ayo nemmeno quello) |
| `special` | SPECIALI | altre versioni di Ayo: Ayo Robot e Baby Ayo (un'immagine sola al posto di corpo e vestiti, e ovunque al posto di Ayo: vedi "Versioni speciali") |
| `background` | SFONDO | sfondo della Home: Cielo azzurro, GTA 6, Natale, Post Instagram, Dark Ayo, Cyberpunk |

Uno solo per slot, tranne `accessory`: gli accessori si possono indossare **più di uno insieme** (nel salvataggio sono una lista di id, `MULTI_SLOTS` in `src/config.js`). Due accessori che sostituiscono lo stesso livello del corpo (Balaklava e Casco moto) si escludono a vicenda: scegliendone uno si toglie l'altro. Col campo `excludes` (lista di id) un oggetto vieta degli accessori, anche da un'altra scheda: il Casco moto ha `"excludes": ["glasses_fast"]` e la Giacca North Face `"excludes": ["necklace_trap"]`. Mettendo il casco si tolgono gli occhiali (con la giacca la collana), e col casco addosso gli occhiali non si possono mettere (con la giacca la collana) (nel guardaroba compare "Non puoi mettere Occhiali veloci con Casco moto" e nei dettagli "Non va con Casco moto"; `blockedBy` in `src/catalog.js`). Nell'anteprima del negozio l'oggetto si vede comunque, senza quello che lo vieta. Nel guardaroba un tocco mette o toglie l'accessorio, e la card "nessuno" li toglie tutti. `held`, `accessory` e `outfit` possono essere vuoti. Le schede compaiono sempre, anche se la categoria è vuota.

**Outfit**: con un outfit non si indossano accessori, maglia, pantaloni né scarpe: si tiene solo l'oggetto in mano (`OUTFIT_COVERS` in `src/config.js`, copiato in `admin.js`). I capi scelti in quegli slot non si vedono e restano memorizzati. L'outfit disegna le immagini del campo `parts` (`{ "shirt": "...png", "pants": "...png", "shoes": "...png" }`) nei loro slot; uno slot coperto senza immagine resta vuoto, quindi un outfit deve avere anche le sue scarpe (la Pallavolo usa le scarpe nere; Babbo Natale ha gli stivali disegnati nei pantaloni). Scegliendo una maglia o dei pantaloni l'outfit si toglie e tornano i capi di prima. Accessori e scarpe invece con un outfit non si possono scegliere (`OUTFIT_LOCKS` in `src/config.js`, `outfitLocking` in `src/catalog.js`): nel guardaroba compare "Non è possibile indossare Jordan 1 con l'outfit Pallavolo", nei dettagli "Non va con l'outfit Pallavolo", e nella scheda senza niente scelto "Prima togli l'outfit nella scheda OUTFIT". Il cappello di Babbo Natale (`parts.accessory`) compare anche nella faccia di Ayo. Il campo facoltativo `covers` (es. `["held"]`) elenca altri slot che l'outfit lascia vuoti e vieta (`OUTFIT_LOCKS` comprende `held`, che conta solo per questi outfit): Super Ayo (`outfit_ super ayo_ayo_1.png`, tutto il corpo in `parts.shirt`) ha `"covers": ["held"]` e `"replaces": "arms"` (anche un outfit può togliere un livello del corpo: il costume ha le sue braccia), quindi di Ayo resta solo la testa. I pezzi di un outfit non si vendono né si indossano separatamente.

**Versioni speciali** (slot `special`, scheda SPECIALI tra OUTFIT e SFONDO): Ayo Robot (`special_robot`) e Baby Ayo (`special_baby`), PNG 50×98 in `assets/ayo/specials/` col corpo intero (`image`) e la testa (`face`, come il livello della testa di Ayo; quella di Baby Ayo è più grande e la faccia ritagliata si allarga da sola, `specialFace` in `src/characters.js`), il personaggio 3D (`model`), le statistiche (`stats`, come nel catalogo dei personaggi: Robot 92 in tutte, Baby 95) e la descrizione della sezione Personaggi (`bio`, scritta da Claude: da sostituire se l'autore vuole). Con una versione speciale `AyoSprite` disegna solo la sua immagine (non respira), e ovunque al posto di Ayo c'è lei: nome (`characterName(AYO_ID)`), faccia (`faceTexture`), statistiche con i +1 degli handshake (`statValues`, `ayoBaseStat`), modello 3D di Ayo Volley e Ayo Kart (`modelPath`); lo dice `ayoSpecial()` in `src/characters.js` (lo fornisce `save.js` con `setAyoSpecial`). Nasconde gli slot di `SPECIAL_COVERS` (`src/config.js`: tutto tranne lo sfondo), che restano memorizzati: scegliendo qualcosa in uno di quelli la versione speciale si toglie (`wearItem` in `src/catalog.js`). Nel guardaroba, nelle schede nascoste, compare "Con lui non si vedono i vestiti". Nella sezione Personaggi, con almeno una versione speciale posseduta, il nome di Ayo sta tra due frecce (`versionPicker` in `CharactersScene.js`) che passano da un Ayo all'altro tra quelli posseduti: equivale a sceglierlo nella scheda SPECIALI. Nel negozio i dettagli dicono "Prende il posto di Ayo ovunque, anche nei minigiochi" (`SPECIAL_NOTE`). Con 8 schede, in Negozio e Guardaroba le schede usano anche i margini (sugli schermi più stretti scendono a 40 px, `createTabs` in `ItemBrowserScene.js`).

**Sfondi**: oggetti con slot `background`. `"builtin": "sky"` è il cielo disegnato nel codice (`src/backgrounds.js`); per i nuovi sfondi basta un PNG in pixel art in `"image"`, ingrandito per un fattore intero fino a coprire l'area e allineato in basso al centro. Con il campo facoltativo `"ground"` (riga del PNG su cui poggiano i piedi di Ayo) l'immagine si allinea invece a quella riga, così Ayo sta nello stesso punto del disegno nella Home e nel guardaroba (es. sulla sabbia). "GTA 6" (`assets/backgrounds/tramonto_miami.png`, 90×160, `"ground": 108`) è un tramonto rosa e viola con palme, grattacieli, sole, mare e spiaggia. "Natale" (`assets/backgrounds/natale.png`, 90×160, `"ground": 108`, `"cardColor": "#b8323d"`) è una notte di neve con luna, paesino, pupazzo di neve e albero coi regali. "Post Instagram" (`assets/backgrounds/post_instagram.png`, 90×160, `"ground": 108`, `"cardColor": "#a8306f"`) è Ayo dentro la foto di un post: sopra avatar, "ayo" con la spunta blu e i tre puntini, la foto con un tramonto viola, rosa e arancio, il sole dietro Ayo, la notifica "1k" e i cuoricini, sotto le icone (cuore, commento, invio, salva). "Dark Ayo" (`assets/backgrounds/dark_ayo.png`, 90×160, `"ground": 108`, `"cardColor": "#000000"`, `"lightText": true`) è una notte cupa tutta in grigio e nero, senza colori: luna piena grigia coi crateri e i corvi davanti, nuvole, cattedrale gotica col rosone e le guglie, albero morto, cancellata del cimitero con lapidi e croci, un lampione acceso accanto ad Ayo, nebbia bassa e un selciato di pietre scure; le card dei minigiochi sono nere col bordo grigio. "Cyberpunk" (`assets/backgrounds/cyberpunk.png`, 90×160, `"ground": 108`, `"cardColor": "#5a1e8c"`, `"lightText": true`) è una città del futuro di notte: cielo blu-viola con la foschia magenta, grattacieli con le finestre accese, l'insegna al neon verticale "AYO" rosa a sinistra, un maxi schermo azzurro con l'equalizzatore a destra, cavi, auto volanti con le scie, droni, pioggia sottile, e sotto una strada bagnata con la striscia al neon, la griglia luminosa e i riflessi delle insegne. Col campo `"lightText": true` la scritta MINIGIOCHI della Home è chiara (`labelColor` in `HomeScene.js`): serve per gli sfondi con la terra scura. Post Instagram, Dark Ayo e Cyberpunk li ha disegnati Claude: per ridisegnarli basta sovrascrivere il PNG (stessa misura, piedi sulla riga 108). Sul telefono si vede solo la parte centrale intorno ad Ayo (nella Home circa le colonne 17-73 e le righe 52-155): l'intestazione del post si vede nel guardaroba e nelle miniature. Le card dei minigiochi nella Home prendono il colore dello sfondo (`backgroundCardColors` in `src/backgrounds.js`): per uno sfondo PNG si calcola dal colore medio dell'immagine (più scuro per la card, più chiaro per il bordo luminoso), oppure lo si fissa con `"cardColor": "#rrggbb"` nel catalogo; col cielo azzurro restano verde acqua. Nel guardaroba, la scheda SFONDO mostra l'anteprima dietro ad Ayo.

**Oggetti non ancora disegnati**: un PNG 50×98 completamente trasparente vale come "disegno in arrivo": nella card compare "?", nei dettagli "Disegno in arrivo", e su Ayo non viene disegnato (un casco vuoto non nasconde la testa). Per completarli basta sovrascrivere il file.

Catalogo in `data/items.json`. Aggiungere un oggetto non deve richiedere modifiche al codice:

```json
[
  {
    "id": "shirt_white",
    "name": "Maglietta bianca",
    "slot": "shirt",
    "image": "assets/ayo/items/shirt_white.png",
    "price": 0,
    "default": true
  },
  {
    "id": "shirt_red",
    "name": "Maglietta rossa",
    "slot": "shirt",
    "image": "assets/ayo/items/shirt_white.png",
    "tint": "#d94040",
    "price": 100
  }
]
```

Campi opzionali previsti: `tint` (colorazione via `setTint()`, funziona bene sui capi chiari come la maglietta bianca, non sui capi neri), `unlock` (condizione speciale, es. `{ "minigame": "...", "minScore": 500 }`), `hidden` (non visibile nel negozio finché non si sblocca), `replaces` (nome di un livello del corpo, es. `"head"`: quel livello del corpo non si disegna e l'oggetto resta nel livello del suo slot, come la balaklava e il casco che tolgono la testa e stanno sopra la maglietta, nel livello degli accessori; gli altri accessori, come occhiali e collana, si disegnano sopra di loro). `variants` (`{ "<id di un altro oggetto>": "<immagine>" }`: un'altra immagine quando Ayo indossa anche quell'oggetto e si vede; `wornImage` in `src/catalog.js`, copiato in `admin.js`): il Casco moto con la Giacca North Face usa `testa_ casco moto north face_ayo_1.png`, senza il fondo, così si vede il collo alto della giacca (nella faccia di Ayo resta il casco normale). `"price": null` = prezzo non ancora deciso: nel negozio compare "--" e non si può comprare.

**Modalità prova**: in locale (`localhost`, `127.0.0.1`) tutti gli oggetti risultano posseduti (`TEST_MODE.ownAllItems` in `src/config.js`, senza finire nel salvataggio), così si provano nel guardaroba; per lo stesso motivo in locale il negozio è vuoto. Sul sito pubblicato vale da sola `false`: gli oggetti si comprano.

Nel negozio e nel guardaroba gli oggetti di ogni scheda sono ordinati per prezzo, dal meno caro al più caro (`getEntries` in `ShopScene.js` e `WardrobeScene.js`; nel guardaroba la card "nessuno" resta prima). Oggetti e sfondi non hanno descrizione: nei dettagli ci sono solo nome, prezzo o stato (resta "Disegno in arrivo" per quelli non ancora disegnati). Nei dettagli di un outfit nel negozio c'è "Con gli outfit non è possibile indossare accessori e vestiti" (`OUTFIT_NOTE` in `ShopScene.js`, su due righe: `wrap` e `compact` di `detailText`).

**Prezzi** (in `data/items.json`): Felpa da Maranza 10.000, Maglietta Yamal 12.500, Addominali Gattouz 15.000, Giacca North Face 14.000, Jeans baggy 7.500, Gonnellina rosa 10.000, Jordan 1 8.000, Scarpe clean 7.500, outfit (Pallavolo, Babbo Natale) 20.000, Super Ayo 30.000, Ayo Robot e Baby Ayo 30.000, Casco moto 5.000, Balaklava 2.000, Occhiali veloci 1.500, Collana Trap 700, Lacca per Mullet 1.000, Tartare Salmone 1.000, Iphone Duo 1.500, Bastone Nukk 10.000. Sfondi: GTA 6 8.000, Natale 1.000, Post Instagram 5.000, Dark Ayo 6.000, Cyberpunk 7.000. Maglietta bianca, cargo neri, scarpe nere e cielo azzurro sono gratis e già posseduti.

Le varianti colore via `tint` restano possibili, ma il catalogo ora contiene solo i capi disegnati dall'autore.

**Componente `AyoSprite`**: un unico Container Phaser che riceve lo stato "indossati" e impila i livelli nell'ordine indicato. Va usato ovunque compaia Ayo (home, guardaroba, negozio, minigiochi), così è sempre vestito come scelto dal giocatore. Deve avere un metodo per aggiornare un singolo slot senza ricrearlo.

---

## Compra Ayocoins (soldi veri)

Scheda HTML sopra il gioco (`src/ui/coinShop.js`, pannello di `htmlPanel.js`), aperta toccando il saldo delle monete. Pacchetti in `COIN_SHOP` di `src/config.js` (2.000 monete 1 €, 12.000 5 €, 30.000 10 €, 70.000 20 €, 1.000.000 250 €). Ogni pacchetto è un link vero al PayPal.me di Ayo con l'importo già scritto (`https://www.paypal.com/paypalme/Ayook99/5EUR`), così dall'app sulla Home si apre in Safari/PayPal. La descrizione della scheda è il testo scelto dall'autore ("Ayoub pensa solo ai soldi...", caricamento "nel giro di 24 ore"): chiede di scrivere nella descrizione del pagamento il proprio nome nel gioco.

Il pagamento **non torna al gioco** (PayPal.me non avvisa nessuno): le monete le aggiunge l'admin dal pannello (Modifica → monete, che imposta il saldo nuovo) dopo aver visto il pagamento su PayPal. Ogni pacchetto toccato finisce nello storico online come evento `coin_request` (pacchetto, prezzo; nel pannello sotto "Acquisti"), anche se poi il pagamento non viene fatto: va sempre controllato su PayPal. L'apertura della scheda è l'evento `coin_shop_open`.

---

## Salvataggio

Stato salvato in `localStorage` alla chiave `ayo-simulator-save`:

```json
{
  "version": 6,
  "points": 0,
  "aura": 0,
  "owned": ["shirt_white", "pants_cargo_black", "shoes_black"],
  "equipped": {
    "shirt": "shirt_white",
    "pants": "pants_cargo_black",
    "shoes": "shoes_black",
    "accessory": [],
    "held": null,
    "outfit": null,
    "background": "background_sky"
  },
  "records": {},
  "kartTimes": { "ayoplanet": 151430 },
  "drivingStyle": "Sportivo",
  "settings": { "sound": true },
  "characters": [],
  "volley": { "home": ["ayo", null, null], "away": [null, null, null], "mode": "indoor" },
  "handshakes": [{ "day": "2026-12-05", "stat": "traits.aura" }, { "day": "2026-12-06", "stat": "volley.attack" }],
  "updatedAt": 1796674412456
}
```

`aura` è il totale dei punti aura fatti (il livello si ricava da lì, vedi "Livello e punti aura"). `kartTimes` sono i record di tempo di Ayo Kart, in ms, per circuito (`getKartTime`, `submitKartTime`). `drivingStyle` è lo stile di guida scelto per Ayo nella sezione Personaggi (`DRIVING_STYLES`). `characters` sono i personaggi sbloccati. `volley` sono le squadre e il campo dell'ultima partita di Ayo Volley, riproposti la volta dopo: id dei personaggi (`null` solo nei posti ancora da riempire: li prendono i personaggi sbloccati, vedi `cleanVolley`), `mode` = `indoor` o `beach`. `handshakes` sono gli handshake con Ayo degli ultimi 10 giorni: il giorno (data locale `AAAA-MM-GG`) e la statistica che ha preso il +1 (`gruppo.chiave`, `null` se erano tutte a 100). Vedi Felicità. `updatedAt` è l'ora (ms) dell'ultima modifica fatta dal giocatore: la aggiorna `writeSave()`, tranne le modifiche automatiche (`writeSave({ touch: false })`: handshake scaduti, salvataggio preso da un altro dispositivo). Decide quale salvataggio vince tra due dispositivi (vedi "Database online"): una funzione nuova che cambia lo stato da sola, senza un'azione del giocatore, deve usare `touch: false`.

- Lettura e scrittura sempre dentro `try/catch`. Se il salvataggio manca o è illeggibile, si riparte dallo stato iniziale.
- Campo `version` e funzione di migrazione, per poter aggiungere campi in futuro senza rompere i salvataggi esistenti.
- **Esporta / importa salvataggio** nelle impostazioni (ancora da fare): un codice di testo (JSON in base64) da copiare e reincollare, utile come copia di sicurezza offline. Per cambiare telefono c'è già il recupero online (vedi "Database online").
- `save.js` avvisa chi ascolta (`onSaveEvent`) di ogni cambiamento: `save`, `purchase`, `level_up`, `handshake`, `equip`, `unequip`, `setting`, `save_replaced`. Il database online si aggancia lì: una funzione nuova che cambia lo stato dovrebbe chiamare `notify` allo stesso modo.

---

## Database online (Supabase)

Progetto Supabase `ayo-simulator` (regione Europa, piano gratuito). Schema in `supabase/schema.sql`, da eseguire una volta sola nel SQL Editor di un progetto nuovo (le modifiche successive vanno fatte con script a parte in `supabase/migrations/`, non rilanciando tutto; `schema.sql` resta aggiornato con tutte). URL e chiave pubblica (`sb_publishable_...`) in `src/cloud/config.js`: la chiave pubblica può stare nel repository, la chiave segreta (`sb_secret_...` / `service_role`) **mai**.

- **Account senza registrazione:** ogni telefono entra con un utente anonimo di Supabase Auth (va lasciato attivo "Allow anonymous sign-ins"). Il giocatore (`players`) è separato dall'utente: un giocatore può avere più dispositivi (`private.player_devices`), es. Safari e l'app sulla Home.
- **Primo avvio** (`WelcomeScene.js`): se il gioco online è acceso e il telefono non ha un giocatore (`needsName`), prima della Home si sceglie solo il nome (unico, 2-16 caratteri). Il database gli associa un **codice di recupero** (es. `K7QM-2XPA-H9RD`) che il giocatore **non vede mai**: lo legge l'admin del gioco (l'autore) e lo dà a chi cambia telefono. Senza internet si può giocare senza nome: lo richiede la volta dopo. "Ho già giocato su un altro telefono" = recupero.
- **Codici per l'admin:** nel SQL Editor `select name, recovery_code from player_overview;`. Per cambiare il codice di un giocatore: `select private.reset_recovery_code('Nome');` (da lì vale solo il codice nuovo). Il codice è nel database in chiaro (`private.player_secrets`, non raggiungibile dal gioco).
- **Recupero** (nome + codice chiesto all'admin, `recover_player`): collega il telefono al giocatore e riporta il suo salvataggio; se sul telefono ci sono già progressi (`hasProgress`) chiede se sostituirli. Dopo 5 codici sbagliati quel nome si blocca 15 minuti. Il codice è salvato anche nel telefono (mai mostrato): se la sessione anonima si perde, il telefono si ricollega da solo (`ensureLinked`).
- **Più dispositivi** (es. telefono e computer, collegati allo stesso giocatore col recupero): all'apertura del gioco il Boot aspetta al massimo 3 secondi il salvataggio online (`syncAtStart`), e lo stesso si fa tornando al gioco dopo almeno 30 secondi (`PULL_MS`); prima di mandare il proprio salvataggio si guarda sempre quello online (`pullState` in `cloud.js`). Vince il più recente (`updatedAt`): se è quello online, sostituisce quello del dispositivo e la schermata aperta si ricostruisce (in un minigioco si torna alla Home). Va bene giocando su un dispositivo alla volta; giocando su due nello stesso momento vince l'ultimo che salva e i progressi dell'altro si perdono.
- **Impostazioni** (`SettingsScene.js`): nome (si cambia), recupera progressi (con la nota "chiedi il codice all'admin"), stato dell'invio ("Salvato online alle 14:32"), suono.
- **Cosa si registra** (`src/cloud/cloud.js`): `player_state` (il salvataggio intero più monete, aura, livello e felicità, mandato qualche secondo dopo ogni modifica), `sessions` (ogni apertura del gioco), `game_runs` (ogni partita finita, dai Risultati: punteggio di base, moltiplicatore, punteggio, monete, aura, record, durata e le `stats` del minigioco), `purchases`, `level_ups` (coi personaggi sbloccati), `handshakes` (tipo e tentativi), `events` (scene aperte, vestiti, impostazioni, tocchi su Ayo, partite lasciate a metà `minigame_quit`, errori JavaScript, nome cambiato...). Un minigioco nuovo non deve fare niente: le partite le registra `ResultsScene`, la durata `sceneOpened` (da `enterScene` in `nav.js`).
- **Offline:** ogni attività finisce in una coda nel telefono (`ayo-simulator-outbox`, al massimo 1500 righe) e parte a gruppi quando c'è rete. Ogni riga ha un id creato nel telefono, così un invio ripetuto non crea doppioni. Il service worker non tocca le richieste a Supabase (altro sito).
- **Sicurezza:** Row Level Security su tutte le tabelle; ognuno legge e aggiunge solo righe sue, lo storico non si modifica. Il gioco gira nel telefono, quindi chi smanetta può mandare punteggi finti: per un gioco tra amici va bene. Classifica: funzione `leaderboard(minigioco)` (nome e miglior punteggio). Per l'autore: viste `player_overview` e `daily_activity` nel SQL Editor.
- **In locale** il gioco online è spento (niente nome, niente invii), per non sporcare i dati con la modalità prova. Per provarlo: `http://localhost:8000/?cloud=1` (resta acceso finché non si apre con `?cloud=0`). Attenzione: scrive nel database vero.
- **Pannello dell'admin** (`admin/index.html`, `admin/admin.js`, `admin/admin.css`): pagina semplice per il telefono dell'autore, con stile suo (non quello del gioco) e **nessun link dal gioco**. Riepilogo (giocatori, online, partite, ultimi 14 giorni, classifiche), storico di tutte le attività con filtri (partite, acquisti, livelli, handshake, accessi, vestiti, tocchi su Ayo, errori, schermate) e per giocatore, elenco dei giocatori con Ayo vestito com'è adesso, e la pagina di ogni giocatore (aspetto con lo sfondo, monete, aura, felicità, codice di recupero, telefoni, minigiochi, personaggi, oggetti, handshake, salvataggio completo). Gestione: rinomina, codice nuovo, sblocca il recupero, scollega i telefoni (codice nuovo compreso), cancella. Riquadro **Modifica**: monete, livello e felicità del giocatore (vedi sotto). Si entra con email e password di Supabase Auth; i dati arrivano solo dalle funzioni `admin_*` (`supabase/migrations/003_admin_panel.sql`), che rispondono solo agli utenti in `private.admins`: la pagina può trovarla chiunque, la protezione è nel database. Ayo è disegnato con le stesse regole di `AyoSprite` (copiate in `admin.js`: `BODY`, `LAYERS`, che vanno tenuti allineati a `BODY_PARTS` e `LAYER_ORDER`). I nomi di minigiochi, schermate, handshake e statistiche sono in cima ad `admin.js`: un minigioco o una schermata nuova va aggiunta lì.
- **Modifiche dell'admin** (monete, livello, felicità; `supabase/migrations/004_admin_changes.sql`): il salvataggio vero è nel telefono, quindi l'admin non scrive in `player_state` (il telefono lo sovrascriverebbe). La modifica resta in attesa in `private.admin_changes` (`admin_set_player`; si annulla con `admin_cancel_change` finché non è applicata). Il telefono chiede le modifiche in attesa a ogni invio, al massimo ogni minuto (`CHANGES_MS`) e sempre all'apertura e al ritorno al gioco (`applyChanges` in `cloud.js`, RPC `pending_changes`), le applica sopra i suoi progressi con `applyAdminChange` in `save.js` e le segna fatte (`ack_changes`; quelle già applicate sono anche in `ayo-simulator-admin-changes`, per non rifarle). Le schermate sicure (Home, Negozio...) si ricostruiscono; una partita in corso continua. Valori: monete = il saldo nuovo; livello = punti aura al minimo di quel livello (`auraAtLevel`) e i personaggi dei livelli raggiunti sbloccati e annunciati come giocando (abbassandolo restano); felicità = toglie gli handshake più vecchi o ne aggiunge nei giorni passati senza (oggi per ultimo), ognuno col suo +1 a una statistica a caso (`setHappiness`). Nello storico è l'evento `admin_change` (prima e dopo, personaggi sbloccati).
- Se l'admin scollega i telefoni o cancella un giocatore, il telefono se ne accorge al primo invio (il recupero col codice salvato fallisce, `ensureLinked` in `cloud.js`), dimentica il giocatore e alla prossima apertura richiede il nome. I progressi nel telefono restano.
- Il piano gratuito mette in pausa il progetto dopo 7 giorni senza richieste: si riattiva dalla dashboard di Supabase.

---

## Schermate (scene Phaser)

1. **Boot / Preload**: carica asset e dati, mostra una barra di caricamento, sblocca l'audio al primo tocco.
2. **Home** (schermata iniziale):
   - In alto: il **livello di Ayo** (riquadro colorato con "LV" e il numero), accanto il titolo "Ayo Simulator" e sotto la barra dei punti aura del livello (es. "70/200"); a destra il saldo delle monete. La barra lascia sempre posto per numeri fino a "99999/99999" (`NUMBERS_CHARS` in `LevelMeter.js`). Titolo e barra non cambiano mai con le monete: il saldo ha uno spazio fisso di 5 cifre (`HEADER_COIN_DIGITS` in `HomeScene.js`, `maxWidth` di `PointsPill`) e oltre 99999 è il numero delle monete a passare al font piccolo. Il titolo è grande o piccolo solo secondo la larghezza dello schermo (piccolo su un iPhone largo 390). Il livello è un pulsante: toccandolo tutto il riquadro fa un saltello e compare "Ti mancano 130 punti AURA per raggiungere il livello 4" (su due righe se non ci sta). "LV" e il numero sono al centro esatto del riquadro (36×30, posizioni misurate sui pixel in `LevelMeter.js`). Vedi "Livello e punti aura".
   - Il saldo delle monete (anche nel Negozio e in Personaggi) è un pulsante (`onTap` di `PointsPill`, nessun segno in più): apre la scheda **Compra Ayocoins** (vedi sotto).
   - Al centro: **Ayo in grande**, la parte dominante dello schermo, con scaling intero (circa 4× su iPhone).
   - Ayo è "vivo": leggero movimento di respiro o rimbalzo via tween. Toccandolo fa un saltello e mostra un fumetto con una frase presa a caso da `data/quotes.json` (scritte dall'autore, che ne aggiungerà altre). `{nome}` in una frase diventa il nome del giocatore nel gioco online ("Ti voglio tanto bene {nome}"); senza nome (in locale, offline, nome non ancora scelto) sparisce con lo spazio davanti (`fillQuote` in `HomeScene.js`).
   - Subito sotto Ayo: l'**indicatore di felicità** e il pulsante **Handshake** (vedi sotto).
   - **Sotto ancora: l'elenco dei minigiochi**, come pulsanti o card grandi con nome, icona e record personale.
   - Barra in basso con **Negozio**, **Guardaroba**, **Personaggi** e **Impostazioni**.
3. **Negozio**: oggetti non posseduti, filtrabili per slot, con prezzo. Toccando un oggetto si vede l'anteprima su Ayo; si compra solo con monete sufficienti, con conferma.
4. **Guardaroba**: oggetti posseduti divisi per slot, anteprima immediata su Ayo, il cambio si salva subito.
5. **Personaggi**: il catalogo dei personaggi, come un negozio, con le statistiche e il prezzo per sbloccarli (vedi sotto).
6. **Impostazioni** (`SettingsScene.js`): account online (nome, recupero dei progressi col codice dato dall'admin, stato del salvataggio online); sotto, la sezione **PROSSIMAMENTE**, la pubblicità del prossimo gioco di Ayo: "Grand Theft Ayo:" / "la storia", "Presto disponibile" e il manifesto in pixel art (`createGtaBanner` in `src/ui/gtaBanner.js`, disegnato nel codice nello stile dei giochi di crimine in città, con logo e disegno originali: città sul mare al tramonto, palme, elicottero col faro, cinque stelle da ricercato e Ayo coi suoi PNG vestito da strada, `AYO_LOOK`, in piedi su un marciapiede del lungomare (ringhiera e città dietro, niente strada) sotto un lampione molto più alto di lui, il cui palo esce dal bordo in alto; il disegno è largo al massimo `MAX_W` pixel, così sugli schermi piccoli Ayo non diventa minuscolo; perché non sembri incollato sopra lo sfondo prende la luce della scena (`lightFigure`: colori del tramonto, luce calda a sinistra, rosa a destra, gialla in alto), con ombra e alone rosa dietro; ingrandito per un fattore intero, il logo è scritto col font del gioco); nella sezione GIOCO la riga "Guida e info" col pulsante "Vai al sito" (apre la guida del gioco all'indirizzo `GUIDE_URL` di `src/config.js`, `./guida/`: vedi "Guida e info"; con `null` dice "Guida in arrivo!"), suono on/off e in fondo **Informazioni sul gioco**: in quest'ordine versione (l'ultima release pubblicata su GitHub, es. "v1.0"), commit (la minor, "v" + il numero di commit, che cambia a ogni pubblicazione, poi il trattino e i primi 7 caratteri dello SHA, es. "v53-a1b2c3d"; `commitLabel` in `SettingsScene.js`, la stessa riga nella guida) e data dell'ultimo aggiornamento, scritti dalla GitHub Action che pubblica il gioco in `data/version.json` (`{ version, minor, date, sha }`, letto da `src/gameInfo.js`; vedi "Sviluppo e pubblicazione"). Il file arriva e si salva col resto del gioco, quindi si vede anche offline e corrisponde sempre alla versione che il telefono sta usando. In locale il file non c'è: "sviluppo" e "—". Il contenuto sotto l'intestazione scorre (`ScrollArea`: su uno schermo piccolo non ci sta); i pulsanti rispondono solo se sono nella parte visibile (`visibleOnly`) e dopo un cambio (suono, nome) la scena si ricostruisce allo stesso punto dello scorrimento. Ancora da fare: esporta/importa salvataggio, azzera progressi (con doppia conferma), crediti. Le parti in cui si scrive sono pannelli HTML sopra il gioco (`src/ui/htmlPanel.js`, passaggi in `src/ui/accountForms.js`), perché Phaser non ha caselle di testo. Phaser ascolta i tocchi su tutta la finestra, quindi il pannello li ferma (`BLOCKED_EVENTS`): un tocco sul pannello non arriva al gioco sotto.
7. **Handshake** (`HandshakeScene.js`): si apre dal pulsante Handshake della Home. Si vedono solo due braccia disegnate dall'autore (illustrazioni, non pixel art), sullo sfondo blu scuro del gioco: quella di Ayo dall'angolo in basso a sinistra e la mia da quello in basso a destra. A ogni visita capita a caso uno dei tipi di handshake (vedi "Felicità e handshake"). Fatto l'handshake compare in basso il riquadro "+1 <statistica>" con la barra che passa dal valore di prima al nuovo (l'aumento in viola, il pezzo nuovo lampeggia, il valore diventa es. "78 (+3)") e "Felicità +1", poi si torna alla Home con `{ shook: true }`, che accende la tacca nuova e fa saltare Ayo.
8. **Risultati**: schermata comune a fine minigioco, con punteggio, punti guadagnati, punti aura guadagnati (riga "AURA" con la barra del livello che si riempie), eventuale nuovo record, eventuale "LIVELLO N!" e pulsanti "Rigioca" e "Home".

Navigazione tutta touch, pulsanti di almeno 44×44 pt, nessuna interazione che richieda tastiera o mouse.

---

## Felicità e handshake

- Una volta al giorno (giorno solare del telefono, da mezzanotte a mezzanotte) si può fare l'handshake con Ayo. Il pulsante **Handshake** nella Home è attivo (dorato, pulsa) se oggi non è ancora stato fatto, altrimenti è spento e toccandolo dice "Handshake già fatto oggi! Torna domani".
- **Felicità** = quanti giorni, tra gli ultimi 10 (oggi compreso), hai fatto l'handshake: da 0 a 10 (`getHappiness`, `HAPPINESS_DAYS` in `src/save.js`). Più sei costante, più Ayo è felice; saltando dei giorni scende da sola.
- Nella Home è una barra a 10 tacche con "Felicità N/10" e l'umore. Ogni tacca è un giorno, dal più vecchio (a sinistra) a oggi (a destra): accesa se quel giorno si è fatto l'handshake, spenta se è stato saltato (`getHandshakeDays` in `src/save.js`), quindi i buchi si vedono al loro posto. Colori e umori in `HAPPINESS_LEVELS` di `src/config.js`: 10 Felicissimo e 9 Molto felice (verde scuro), 7-8 Felice (verde chiaro), 6 Sereno e 5 Tranquillo (giallo), 3-4 Nervoso (arancione), 0-2 Arrabbiato (rosso).
- A mezzanotte la Home si aggiorna da sola (`watchMidnight`).
- **Statistiche:** ogni handshake dà +1 a una statistica di Ayo scelta a caso (tra tutte quelle di `STAT_GROUPS`, DOTI comprese, ma non quelle già a 100), mostrato a video nella pagina Handshake. Il +1 resta finché quel giorno è tra gli ultimi 10: quando esce, la felicità scende di 1 e quella statistica perde il suo +1. Quindi alle statistiche di Ayo si sommano tanti punti quanti handshake hai fatto negli ultimi 10 giorni (`getStatBonus` in `src/save.js`, sommati da `statValues` in `src/characters.js` tramite `setAyoStatBonus`: valgono ovunque, sezione Personaggi e Ayo Volley compresi).
- I +1 persi si annunciano nella Home con un avviso, es. "Ayo è meno felice: -1 Aura" (`expireHandshakes`, `announceExpired`). Nella sezione Personaggi i punti in più di Ayo sono la parte viola in fondo alla barra, col valore in viola e accanto "(+n)", es. "82 (+2)". Viola = `COLORS.purple`; la barra è disegnata da `drawStatBar` in `src/ui/statBar.js` (sezione Personaggi e pagina Handshake).
- **Per provarlo**: in locale (`localhost`, `127.0.0.1`) l'handshake si può fare più volte al giorno (`TEST_MODE.repeatHandshake` in `src/config.js`, che sul sito pubblicato vale da solo `false`). Restano comunque al massimo 10 handshake: oltre, il più vecchio esce col suo +1.
- **Punteggio dei minigiochi:** più Ayo è felice, più punteggio fai (non più soldi). Il punteggio si moltiplica per `1 + felicità × HAPPINESS_SCORE_STEP` (0.1 in `src/config.js`: felicità 0 = ×1, 6 = ×1.6, 10 = ×2; `getScoreMultiplier`, `multiplyScore` in `src/save.js`). I minigiochi mandano ai Risultati il punteggio di base: lo moltiplica `ResultsScene` (anche il record è quello moltiplicato), mentre i soldi guadagnati (`scoreToPoints`) si calcolano dal punteggio di base e non cambiano. Nei Risultati, sotto "PUNTEGGIO", c'è "Felicità ×1.6" col colore dell'umore e il punteggio sale da quello di base a quello moltiplicato. In Super Ayo World l'HUD mostra già il punteggio moltiplicato, con "×1.6" sotto, e la schermata iniziale lo dice ("Felicità di Ayo: punti ×1.6"). Un minigioco nuovo non deve fare niente: basta che mandi il punteggio di base.
- **La pagina dell'handshake** (`src/handshakes/`):
  - **Fotogrammi** (`FRAMES` in `arms.js`): illustrazioni dell'autore (1024×1024 su sfondo azzurro), scontornate in PNG trasparenti in `assets/handshake/`. Il Ciocco: `open` mani aperte lontane (riposo, anche del Barça Sign), `reach` mani più vicine, `touch` le mani si toccano una sull'altra, `clasp` la stretta a braccio di ferro. Barça Sign: `five` il 5 a mano aperta (braccia basse), `guns1`, `guns2`, `guns3` le pistole con le dita a mani incrociate che salgono, `guns4` la posa finale. I raggi di luce sono a parte (`rays.png` della stretta, `guns-rays.png` della posa finale; `rays: true` in `FRAMES`). I PNG sono salvati a 0,75 (`FILE_SCALE`) e hanno un margine (`PAD`) a sinistra, a destra e sotto dove le maniche continuano da sole, così spostando le braccia non si vede mai dove finiscono. Per cambiarli: rifare i PNG allo stesso modo (stesso disegno 1024×1024 con il margine) e, se serve, aggiornare in `arms.js` le colonne dove si dividono le braccia (`split`) e i punti (`POINTS`: dove si toccano le mani, centro della stretta e dei raggi). Il disegno sta in basso al centro, con l'ultima riga sul bordo del pannello, grande quanto basta perché mani e polsi (`MIN_WIDTH` pixel del disegno) stiano nello schermo; le scritte dell'esito vanno nello spazio libero sopra (`labelY`). Le immagini si rimpiccioliscono una volta sola alla misura dello schermo (`makeTexture` in `HandshakeArms.js`, smussate bene e non a pixel come il resto del gioco). Sfondo blu scuro come il resto del gioco (`COLORS.ink`).
  - **Braccia** (`arms.js`, `HandshakeArms.js`): Ayo con la felpa nera, io con la felpa verde. Nei fotogrammi `open` e `reach` le braccia si dividono alla colonna `split` e ognuna è uno sprite che si muove da solo; con le mani unite (`setJoined`, un fotogramma senza `split`: `touch`, `clasp`, `five`, `guns1`...) si vede un'immagine unica con le due braccia, che segue lo spostamento di Ayo. I raggi di luce compaiono col ciocco (`showRays`, chiamato da `impactBurst` della scena, che dice quali). `HandshakeArms` mette le braccia sullo schermo (`at` e `point` per i punti del disegno, in unità di 1/80 del disegno), cambia posa (`setPose`: `open`, `reach`) e le sposta di qualche unità rispetto al disegno (`move`, `moveBoth`, `goHome`; respiro quando sono ferme). Si caricano nel `preload` della scena solo i disegni che servono al tipo di handshake capitato (`static FRAMES` della sua classe, `loadArmImages`), e le texture alla misura dello schermo si fanno la prima volta che servono (`texture`).
  - **Tipi** in `HANDSHAKE_TYPES` di `types.js`; a ogni visita uno a caso (stesso tipo se la scena si ricostruisce). Un tipo è una classe con `static FRAMES` (i fotogrammi che usa), `start()`, `update()`, `destroy()` che chiama `scene.commitHandshake()` quando il giocatore fa la mossa (l'handshake si salva subito) e `scene.completeHandshake()` a fine animazione. Nel Il Ciocco vale solo il perfetto (verde): solo allora si chiama `commitHandshake` e l'handshake si salva (felicità +1 e statistica +1). Col giallo o col rosso si vede l'animazione sbagliata, poi l'indicatore riparte col verde in un altro punto e si riprova ("Quasi! Vale solo il verde, riprova", `retry` in `HighFive.js`) finché non esce il verde; uscendo prima è come non aver fatto l'handshake.
  - **Il Ciocco** (`HighFive.js`): una tacca corre avanti e indietro su una barra (rosso, giallo, una striscia verde stretta in un punto a caso); toccando lo schermo si ferma. Verde: 5 perfetto, le mani si incontrano in pieno con il "ciocco" e si stringono: le braccia vanno avanti (`reach`), le mani si toccano (`touch`) e si vede la stretta (`clasp`; `grab`/`release` in `HighFive.js`) con suono `clap`, raggi di luce, schegge, schermo che trema e "CIOCC!", poi le mani si lasciano. Giallo: 5 moscio, le mani si sfiorano (fotogramma `touch`) e scivolano via, senza ciocco e senza stringersi (suono sordo `pat`, "No, non va bene!"). Rosso: la mia mano passa sotto quella di Ayo, a vuoto ("MANCATO!", `whoosh`; dove va in `MISS`). Difficoltà in `HIGH_FIVE`: `sweepMs` (tempo di una corsa della tacca), `green` e `yellow` (metà larghezza delle zone), `target` (dove può capitare il verde).
  - **Barça Sign** (`FiveGuns.js`): si parte dalla stessa posizione del Il Ciocco (mani aperte lontane), senza indicatore. Due tocchi sullo schermo = due 5 a mano aperta (fotogramma `five`, suono `clap`, "UNO!" e "DUE!"; anche toccando veloce i due 5 si vedono uno dopo l'altro); dopo il secondo le mani restano lì e compare "Ora scorri il dito verso l'alto!" con una freccia. Scorrendo il dito verso l'alto (almeno `SWIPE` pixel) l'handshake si salva e le braccia salgono facendo le pistole con le dita a mani incrociate (`guns1`, `guns2`, `guns3`, `RISE_MS` l'uno) fino alla posa finale `guns4` coi raggi di luce, "BANG!"; poi il riquadro della statistica e la Home. Qui non si sbaglia.

---

## Livello e punti aura

- Ayo ha un **livello**, che sale coi **punti aura** fatti nei minigiochi. Nel salvataggio c'è solo il totale (`aura`); livello e avanzamento li calcola `levelInfo(aura)` in `src/save.js` (`{ level, into, need, missing }`). Si parte dal livello 1 e non c'è un livello massimo.
- Punti aura per salire: ogni livello chiede una volta e mezza il precedente. Dal livello n al n + 1 servono `AURA.first × AURA.factor^(n - 1)`, arrotondati (in `src/config.js`: 100, 150, 225, 338, 506...). Con circa 400 aura al giorno: livello 5 in ~2 giorni, 10 in ~19 giorni, 12 in ~1 mese e mezzo, 15 in ~5 mesi.
- Punti aura di una partita: il punteggio **già moltiplicato per la felicità** diviso `AURA.scoreDivisor` (100), quindi più Ayo è felice più aura fa. Un minigioco può avere il suo calcolo con `scoreToAura(score, stats)` nel registro (`auraFor` in `registry.js`). Li assegna `ResultsScene`. Super Ayo World usa questo calcolo (diviso 100, arrotondato per difetto); Ayo Volley ha il suo: punteggio diviso 10, arrotondato per eccesso (una vittoria 11-6 da circa 2700 punti con felicità 0 vale circa 270 aura).
- Colore del livello (riquadro, barra, "LIVELLO N!" e riga AURA dei Risultati): viola fino al 9, **blu elettrico** dal 10, **oro** dal 15, **rosso infuocato** dal 20, con una fiamma animata in pixel art dentro il riquadro e le scritte bordate di scuro (`flame` in `LEVEL_COLORS`, `drawFlame` in `LevelMeter.js`) (`LEVEL_COLORS` e `levelColors` in `src/config.js`).
- Indicatore: `LevelMeter` in `src/ui/LevelMeter.js`, col badge nell'intestazione della Home, in una riga senza badge nei Risultati.
- **Cosa si sblocca salendo di livello:** per ora alcuni personaggi (`unlockLevel` nel catalogo, vedi Personaggi). Oggetti e altro: ancora da decidere.

---

## Minigiochi

I minigiochi non sono ancora definiti: l'autore li progetterà dopo. Per ora servono **due minigiochi segnaposto** semplici e funzionanti (es. "tocca i bersagli in 20 secondi"), solo per verificare tutto il flusso monete → negozio.

Ogni minigioco è una scena separata, registrata in `src/minigames/registry.js`:

```js
export const MINIGAMES = [
  {
    id: "placeholder_1",
    name: "Minigioco 1",
    icon: "assets/ui/minigame_1.png",
    sceneKey: "Placeholder1Scene",
    scoreToPoints: (score) => Math.floor(score / 10),
    // facoltativo: scoreToAura: (score) => Math.floor(score / 100),
    resultRows: (stats) => [["MONETE", "12"], ["ARRIVATO A", "-"]]
  }
];
```

`resultRows` (facoltativo) sono fino a quattro righe del resoconto nei Risultati, sotto punteggio e record (`[etichetta, valore]`, o con un terzo elemento, il colore del valore); senza, il pannello è più basso (Super Ayo World non le ha).

Contratto comune:
- La scena riceve in ingresso lo stato di Ayo, per poterlo mostrare vestito.
- A fine partita passa a **Risultati** con `{ minigameId, score }`.
- Risultati moltiplica il punteggio per la felicità di Ayo, converte il punteggio di base in punti (soldi) e quello moltiplicato in punti aura, aggiorna salvataggio e record.
- Aggiungere un minigioco = creare la scena + aggiungere una voce al registro, senza toccare Home o Risultati.

**Super Ayo World** (`src/minigames/superAyoWorld/`):
- I tratti speciali (giro della morte, volo, jetpack, discesa, muro, sottosopra) sono in `SPECIALS` di `LevelGenerator.js`.
- I poteri escono solo dai blocchi arcobaleno, finiscono nel riquadro in alto e si usano toccandolo. I blocchi gialli danno monete.
- Le scritte di monete del jetpack sono in `COIN_WORDS` di `coinWords.js` (AYO, AURA, ZABBORA, NUCCHIO, BABUSHKA, GANG, I GIVE UP BRO, MY FRIENDJI; escono a turno, mescolate).
- I poteri attivi continuano anche quando si cambia scenario. Solo il "sottosopra" finisce, perché il nuovo scenario parte dritto.
- I poteri dei blocchi arcobaleno (`BLOCK_POWERS` in `LevelGenerator.js`) escono tutti con la stessa probabilità, da un sacchetto mescolato: ogni 3 blocchi arcobaleno escono tutti e 3 (gigante, calamita, cuore), ciascuno una volta. Mini Ayo e la stella sono stati tolti dal gioco (il loro codice c'è ancora: basta rimettere `tiny` e `star` in `BLOCK_POWERS`).
- Nella schermata iniziale ("Tocca per partire") il pulsante "Poteri" in basso apre un riquadro con icona, nome e spiegazione di ogni potere dei blocchi arcobaleno (`showPowersInfo`, testi in `POWER_HELP` di `SuperAyoWorldScene.js`: un potere nuovo va aggiunto anche lì). Si chiude toccando ovunque, senza far partire la partita.
- Colpi:
  - **Colpo normale:** Ayo lampeggia; un secondo colpo mentre lampeggia toglie una vita.
  - **Colpo pesante:** il muro "tocca veloce" non sfondato in tempo e il missile del jetpack tolgono subito una vita intera.

**Scenari di Super Ayo World.** Ci sono scenari principali, che possono avere scenari secondari:

| Scenario principale | Scenari secondari | id |
| --- | --- | --- |
| Pescarola | Via Agucchi, Centro Sportivo | `pescarola`, `sport` |
| Tunisia | Città, Mare, Deserto | `medina`, `sea`, `desert` |
| Sottoterra | Resti romani, Metropolitana, Fognature | `roman`, `metro`, `sewer` |
| New Ancorvis | Produzione, Collaudo, Laser melting | `production`, `testing`, `lasermelt` |
| Montagna | nessuno | `dolomiti` |
| Spazio | nessuno | `space` |

- **Entrare e uscire da Sottoterra** (`underground: true` sullo scenario principale in `zones.js`; vale per i suoi secondari): al posto del portale c'è un passaggio (`passage` di `nextZone`, `undergroundPassage` in `SuperAyoWorldScene.js`). Scendendo: alla fine dello scenario c'è un buco nel terreno con la freccia (`passageHole`, `passageArrow` in `LevelGenerator.js`; texture `shaftTexture` in `art.js`), Ayo ci salta dentro e sparisce; poi davanti allo schermo scorre la terra in sezione (`saw:earth`: sassi, ossa, tubi, lombrichi) con Ayo che cade (`tunnelRide`), e nello scenario nuovo Ayo cade dal soffitto tra i calcinacci (`dropFromCeiling`). Risalendo: alla fine c'è una scala che sale verso la luce, Ayo vola su fuori dallo schermo, la terra scorre al contrario e in superficie il coperchio del tombino salta via e Ayo esce dal buco (`popOutOfManhole`). Tra due scenari sotto terra resta il cartello.
- **Montagna** si chiamava Dolomiti: l'id è rimasto `dolomiti`, perché finisce nelle statistiche delle partite.
- **Sottoterra**: Resti romani (grotta con l'acquedotto, colonne, torce, pavimento a mosaico; legionari, pipistrelli, catapulta), Metropolitana (banchina con le piastrelle bianche e la M rossa; valigie, giornali, obliteratrice che spara biglietti), Fognature (col surf sull'acqua verde che scorre, gocce dal soffitto; melma, mosche, tubo che sputa, e l'alligatore delle fogne che salta fuori come lo squalo del Mare).
- **New Ancorvis** è il posto di lavoro di Ayo, un laboratorio di protesi dentali: Produzione (logo sul muro, banconi, fresatrici, forni; denti che camminano, manipoli volanti, fresatrice che spara corone), Collaudo (cartello, tabellone, nastro con le dentiere, scanner; dentiere a molla, lenti con l'occhio, drone ispettore), Laser melting (stampanti 3D per il metallo col laser, scintille; carrelli robot, scintille vive, testa laser, gocce di metallo fuso che cadono come le meteore).
- Nuovi tipi di muro (`wall.style` in `drawWall` di `art.js`): `bricks` (mattoni) e `hazard` (portone a strisce). Nuovo meteo: `drips` (gocce) e `sparks` (scintille), in `createWeather`. `waves: true` in uno scenario fa scorrere il terreno come acqua (Mare, Fognature).

- Durante la partita capitano tutti gli scenari secondari, più gli scenari principali che non ne hanno.
- Uno scenario secondario mostra il titolo del suo principale e, come sottotitolo, il proprio nome (es. "PESCAROLA" / "Centro Sportivo"). Uno scenario principale senza secondari mostra solo il titolo (es. "MONTAGNA").
- L'ordine è casuale: ogni "giro" li attraversa tutti una volta, mescolati, e il giro nuovo non comincia con lo scenario appena finito.
- Si può passare da uno scenario a qualunque altro, anche di un principale diverso: tra principali diversi c'è un portale, tra secondari dello stesso principale un cartello.
- Tutti gli scenari durano uguale: `ZONE_LENGTH` in `zones.js`.

Per aggiungere uno scenario:
1. Una voce in `SCENARIOS` di `src/minigames/superAyoWorld/zones.js`: un secondario dentro `areas` del suo principale, oppure un principale nuovo con o senza `areas`.
2. I disegni dei nemici in `ZONE_ART` di `art.js`, con lo stesso `id`.
3. Lo sfondo, il terreno e le piattaforme in `PAINTERS` di `scenery.js`, con lo stesso `id`.

Facoltativi: i colori della discesa a corsie in `THEMES` di `LaneRun.js` e il fondo dei buchi in `PIT_COLORS` di `SuperAyoWorldScene.js`. Per togliere uno scenario basta togliere la sua voce da `SCENARIOS`.

**Ayo Volley** (`src/minigames/ayoVolley/`): pallavolo 3 contro 3 **in 3D** (three.js), ispirato a Inazuma Eleven.
- **Schermata iniziale** (`VolleySetupScene.js`): si sceglie il campo, **Indoor** (palazzetto) o **Beach** (sabbia, mare, divise da spiaggia e piedi scalzi), e si formano le due squadre, la tua e gli avversari, tra i personaggi sbloccati. Ogni card mostra le statistiche di pallavolo, e per ogni squadra c'è la media. Toccando un posto si sceglie chi ci gioca (Ayo o un personaggio sbloccato); non ci sono posti vuoti: `cleanVolley` riempie i posti liberi coi personaggi sbloccati non ancora in campo e, se non bastassero, con quelli ancora bloccati (all'inizio, con Ayo, ce ne sono 6: bastano per due squadre); se il personaggio era già in un altro posto, i due si scambiano. **Ayo gioca sempre nella tua squadra**: il suo posto non si cambia (toccandolo compare "Ayo gioca sempre nella tua squadra!"), non compare nell'elenco degli avversari, e lo si sposta in un altro posto della tua squadra scegliendolo lì. Anche il salvataggio lo garantisce (`cleanVolley` in `src/save.js`: se manca, prende il primo posto libero). Le scelte si salvano e si ripropongono la volta dopo.
- Si vede tutto il campo: la telecamera sta dietro alla tua metà campo e guarda verso gli avversari del computer, di là dalla rete.
- **Come è fatto il 3D:**
  - `View3D.js`: pavimento (lo stesso disegno del campo di `createCourt`, steso a terra), rete, pallone, luci, cartelloni o mare, telecamera. three.js disegna su una tela fuori dallo schermo, copiata ogni fotogramma in un'immagine di Phaser tra il punteggio e il pannello. Sopra Phaser disegna scritte, indicatori, frecce e cerchio della ricezione. In basso il pannello (`createPanel`) è alto solo quanto la scritta su cosa fare: titolo e al massimo due righe (`PANEL_H`).
  - La telecamera si sistema da sola (`fitCamera`): inclinata di `PITCH` gradi, il più vicino possibile ma con tutto il campo, chi batte e la rete dentro lo schermo.
  - Il gioco ragiona sul **piano del campo**: ogni cosa ha un punto a terra (x, y) e un'altezza z (misure in `courtLayout`: `COURT_W`, `HALF`). In 3D: X = x - cx, Y = z, Z = y - netY. `toScreen` porta un punto del campo sullo schermo, `groundAt` porta un tocco sullo schermo a un punto del campo.
  - `Player3D.js`: il giocatore, in stile cartone animato come i giochi sportivi stilizzati: forme "tornite" e morbide (`PROFILES`: cosce, polpacci, bicipiti, busto con vita e petto, scarpe con la suola, mani), colori a tre toni netti (`material` in `View3D.js`) e un contorno scuro come nella pixel art (tecnica "inverted hull": la stessa forma un po' più grossa, disegnata dalla parte di dietro). Maglia col numero dietro e davanti (`NUMBERS` in `AyoVolleyScene.js`).
  - Lo scheletro in 3D si calcola dalle pose di `art.js` (`FRAME_POSES`, `POSES`) con `to3D` in `Player3D.js`: busto e braccia hanno le misure del modello di Ayo (`LEN`), le gambe sono un po' più lunghe del disegno 2D (`LEG_STRETCH`). La faccia del personaggio (solo per il corpo disegnato nel codice) è un'immagine sempre rivolta verso la telecamera, girata dalla parte in cui va il giocatore (o verso la palla).
  - Chi sta per colpire e chi batte (`locked`) guarda la rete e non si gira; se si sposta di lato fa i passi laterali (`shuffle`), all'indietro corre all'indietro (`backpedal`); chi corre guarda dove va; gli altri guardano la palla, ma solo se è lontana e la differenza è grande (niente tremolii). **Chi batte resta fermo rivolto verso la rete** mentre tiene il pallone (con tutte e due le mani).
  - Tra un'animazione e l'altra il corpo passa morbido dalla posa di prima (`fade` in `ANIM_DEFS`, di solito 0,2 s; per i colpi pochissimo, così la mano è al suo posto quando arriva la palla).
  - Dentro un'animazione i fotogrammi seguono una curva morbida che passa esattamente per le pose chiave (`sampleAnim` in `art.js`, Hermite con le velocità di Fritsch-Carlson): il corpo non si ferma a ogni posa chiave se il movimento continua, e non va mai oltre le pose.
  - **Braccia vive** (`liveArms` in `Player3D.js`): sopra all'animazione le braccia non stanno mai rigide. Oscillano piano ognuna a modo suo (`SWAY`), restano indietro quando il corpo accelera o si gira (inerzia con una molla: `INERTIA`, `SPRING`), il polso si piega un po' e segue il movimento (`WRIST`), le dita si chiudono a pugno nelle esultanze coi pugni (`GRIP`). Quanto, per animazione: `LIVE` (0 nei colpi, dove la mano deve stare dove arriva il pallone; si spegne in fretta prima di un colpo). `VrmBody` applica polso (`wristF`/`wristB`) e dita (`grip`, `curlFingers`).
- **Pallone con la fisica vera:** ogni volo è una parabola con la stessa gravità (`GRAVITY`); un colpo più lento è anche più alto. Il pallone gira nel verso in cui va. A terra rimbalza con la velocità con cui è arrivato, ridotta a ogni rimbalzo (`BOUNCE`), poi rotola e si ferma.
- **Personaggi 3D veri (VRoid Studio):** guida per l'autore in `VROID.md`. Ayo è `assets/ayo/ayo.vrm` (`AYO_MODEL` in `src/characters.js`); gli altri hanno `"model"` in `data/characters.json`. Se il file manca si usa il corpo disegnato nel codice.
  - **Caricamento veloce:** la schermata iniziale comincia a scaricare i modelli delle squadre appena si apre e a ogni cambio (`preloadTeams`, `preloadModel`); `VrmBody.lighten` toglie dai modelli le immagini di rilievo, lucido e metallo (normal, roughness, metalness, ao) e rimpicciolisce quelle dei colori a 512 px (`MAX_TEXTURE`): in campo i giocatori sono piccoli, e la scheda grafica deve caricare molto meno (il primo disegno della partita è passato da circa 3,7 s a 0,3 s sul computer).
  - `loadVolleyModels` (in `AyoVolleyScene.js`) prepara una copia del modello per ogni giocatore; la schermata iniziale la chiama prima di partire, la partita la rifà da sola se manca (es. dopo aver girato il telefono). Intanto si vede una barra di caricamento (`createProgressBar` in `src/ui/progressBar.js`; il pulsante "Gioca!" sparisce): `loadVolleyModels(setup, onProgress)` conta three.js, i byte scaricati dei file `.vrm` (`modelProgress` in `three.js`) e i personaggi preparati.
  - `VrmBody.js` muove il modello con le stesse animazioni: ogni osso (coscia, stinco, piede, schiena) viene girato per puntare come il pezzo corrispondente dello scheletro del gioco, quindi funziona con personaggi di qualunque altezza. Il petto gira con le spalle (`twist`). Le braccia usano la cinematica inversa (`solveArm`): il polso del modello va esattamente dove il gioco fa toccare il pallone, il gomito si piega come quello del gioco. Il bacino si abbassa in modo che il piede più basso tocchi terra (in aria e nel tuffo sta dove dice lo scheletro).
  - Inoltre: testa e occhi seguono la palla (`HEAD_YAW`, `HEAD_PITCH`), dita un po' chiuse, occhi che sbattono, faccia `happy` durante la festa e `sad` dopo il punto perso; capelli e vestiti si muovono da soli (spring bones del modello).
  - **Squadra e nome sotto i piedi:** ogni giocatore ha a terra un anello del colore della squadra con il bordo scuro (`teamRing` in `View3D.js`, colore `ring` in `KITS` di `art.js`: azzurro la tua squadra, rosso gli avversari) e, subito sotto, il nome del personaggio dello stesso colore (`nameTag`, posizionato da `placeNameTags` in `AyoVolleyScene.js`). Servono perché molti modelli hanno vestiti neri, che il colore della divisa non cambia.
  - Divisa: i materiali con `Tops` nel nome prendono il colore della maglia della squadra, quelli con `Bottoms` quello dei pantaloncini. Il colore si moltiplica, quindi in VRoid maglia e pantaloncini vanno fatti bianchi. I modelli di VIVERSE Avatar Creator hanno un solo materiale per tutti i vestiti (`clothing`), con un'unica immagine per maglia, pantaloni e scarpe: lì `paintShirt` (in `VrmBody.js`) ridipinge solo la maglia col colore della squadra, qualunque colore avesse (anche nera), tenendo pieghe e ombre. Quali pezzi sono la maglia lo capisce dalle ossa a cui sono attaccati: ogni pezzo di stoffa è "sopra" se pesa più su busto e braccia (`SHIRT_BONES`) che sulle gambe (`LEG_BONES`). Pantaloni e scarpe restano come nel modello. L'immagine nuova sostituisce anche la `emissiveMap`, che in VIVERSE è la stessa immagine.
  - `assets/ayo/ayo.vrm` e i modelli in `assets/characters/`: fatti con **VIVERSE Avatar Creator** (VRM 0.0). Nei metadati dei file la licenza è `Redistribution_Prohibited`, uso commerciale non consentito, uso solo dell'autore: l'autore del gioco ha scelto di metterli comunque nel gioco pubblico. Il service worker li salva tutti per l'offline (circa 60 MB in tutto).
  - VRM 1.0 guarda verso +Z, VRM 0.0 verso -Z: `VrmBody` gestisce tutti e due.
- `VolleyPlayer.js` (il giocatore 2D coi fotogrammi di `art.js`) non si usa più nella sezione Personaggi.
- **Formazione:** un alzatore avanti e due attaccanti dietro, larghi (`SPOTS`, `FRONT_ROW` in `AyoVolleyScene.js`): posto 0 dietro a destra (batte), posto 1 avanti un po' a destra del centro (alzatore), posto 2 dietro a sinistra. All'inizio il primo giocatore scelto va dietro a sinistra, il secondo avanti, il terzo dietro a destra (`LINEUP_SLOTS`). Chi schiaccia viene avanti al momento dell'alzata, ma sempre ad almeno `SPREAD` (0,3 larghezze del campo) dall'alzatore, così non stanno mai appiccicati.
- **Battuta e rotazione come nella pallavolo vera:** chi fa punto ha la battuta. Se la squadra che batteva fa punto, batte di nuovo lo stesso giocatore. Se invece il punto lo fa l'altra squadra, questa riconquista la battuta e ruota: ognuno passa al posto successivo (dietro a destra → avanti → dietro a sinistra → dietro a destra). Batte chi in quel momento sta dietro a destra, quindi a turno battono tutti, Ayo compreso.
- **Indicatori stile NBA 2K** (`timingMeter`): una barra accanto al giocatore si riempie e si ferma toccando lo schermo. Zone: rosso (sbagliato), giallo (buono, il risultato più comune) e una striscia verde stretta (tempismo perfetto). Verde e giallo si allargano un po' con la statistica del giocatore (`METER`). Fermata la barra, in basso a destra compare l'esito (`meterResult`, testi in `GRADES`): "PERFETTO!" verde, "BUONO" giallo, "TROPPO PRESTO" o "TROPPO TARDI" rosso.
- **Battuta:** si tocca un punto del campo avversario, poi si ferma l'indicatore.
- **Ricezione:** come prima, si tocca quando il cerchio a terra si chiude; accanto al giocatore la barra arriva al verde nello stesso momento. Più il colpo avversario è forte, più le zone si stringono. Rosso = palla persa; sul giallo e sul verde la palla arriva sempre all'alzatore (sul giallo meno precisa). La ricezione del computer, quando la prende, schizza fuori solo sul rosso e solo a volte (`CPU.shank`).
- **Secondo tocco: solo palleggio.** Il gioco si ferma, si tocca il compagno a cui alzarla e si ferma l'indicatore: la qualità del palleggio decide quanto è precisa l'alzata e quanto renderà l'attacco. **L'alzata va sempre verso la rete** (`attackSpot`, alla distanza `ATTACK_D` come la prima linea): se il compagno scelto è dietro, corre avanti sotto la palla e da lì fa la rincorsa e schiaccia.
- **Terzo tocco: sempre schiacciata.** Si tocca un punto del campo avversario (non un giocatore) e si ferma l'indicatore. Il computer ogni tanto fa anche la palla corta. **Schiacciata gialla o verde = arriva sempre in campo**: mai in rete o fuori. La verde non viene mai murata; la gialla 1 volta su 5. Poi la difesa avversaria può comunque prenderla (più facilmente sul giallo, che è meno forte).
- **Muro:** quando una squadra alza, un giocatore di prima linea dell'altra va a rete davanti a chi schiaccia (`prepareBlock`) e salta insieme a lui (`blockJump`); gli altri si abbassano in difesa (`defend`). Il muro del computer ferma le tue schiacciate gialle il 20% delle volte, le rosse il 30%, mai le verdi (`BLOCK`): la palla torna giù dalla tua parte, "MURO!". Il muro della tua squadra salta ma non ferma la palla.
- **Salti diversi:** ognuno salta a modo suo nella schiacciata (`jumpH`: più alto chi ha più attacco, e più tempo in aria) e in aria va un po' avanti; battuta in salto (`jumpServe`, per gli stili 0 e 2: lancio alto, rincorsa, schiacciata; più forte ma più rischiosa) o dal basso dei piedi (stile 1); palleggio in salto (`SET_JUMP`) quando la ricezione è buona; salto del muro (`BLOCK_JUMP`); saltelli della festa.
- **Ricezione:** chi riceve fa il bagher in piedi oppure, se la palla è lontana (o a volte), in affondo basso (`DIG_*`); se la palla è persa si tuffa e finisce disteso.
- **Esiti** (`resolveShot`, `digChance`): la forza di un colpo dipende dalla statistica del giocatore, dal colore dell'indicatore e, per gli attacchi, dalla qualità del palleggio. Più il colpo è forte e lontano dal difensore, meno il computer lo riprende; la palla corta conta soprattutto sulla distanza.
- **Errori e fortuna:** si sbaglia **solo sul rosso** (`ERRORS`, per tutti i colpi e anche per il computer): con giallo e verde battuta, schiacciata e palla corta vanno sempre di là in campo, la ricezione arriva sempre all'alzatore e l'alzata al compagno. Il giallo è solo meno preciso e meno forte, quindi è più difficile fare punto. Sul rosso: ricezione persa; alzata in rete o fuori 2 volte su 3 (la volta che arriva è scarsa); battuta, schiacciata e palla corta a volte in rete o fuori, e la schiacciata a volte presa dal muro (che può fermare anche la schiacciata gialla, mai la verde). La forza di ogni colpo varia un po' a caso (`LUCK`) e chi difende ha sempre almeno una piccola possibilità di prenderla (`DIG_MIN`).
- **Difficoltà:** il verde è stretto e non sta sempre nello stesso punto della barra (`METER.target`, a caso a ogni barra), la barra è veloce (`METER.fill`); il computer sbaglia meno, colpisce più forte, difende meglio e riceve meglio la battuta (`CPU`), fa più palle corte e mura. Per regolare la difficoltà: larghezza di verde e giallo in `METER` (`green`, `yellow`), difesa del computer in `CPU.dig` (si somma alla probabilità di prendere la palla, `digChance`). Con verde ~28% e rosso ~5% dei tocchi una partita simulata finisce circa 11-6.
- **Combo perfetta:** se ricezione, palleggio e schiacciata della tua squadra sono tutti verdi, l'alzata non può sbagliare, la schiacciata non va mai in rete o fuori ed è fortissima, e il computer la prende solo nel 3% dei casi: il punto è praticamente sicuro. Compare "COMBO PERFETTA!".
- **Mai braccia tese in avanti quando aspettano.** Le braccia avanti (unite, per il bagher) si mettono solo poco prima che arrivi la palla (`prepAt`, `PREP_LEAD`); il palleggio solo nell'ultimo istante (`touch`). Pronti a ricevere (`ready`) e difesa (`defense`) hanno le gambe piegate ma le braccia sciolte giù.
- **Attesa (`idle`):** in piedi, rilassati, braccia lungo il corpo, respirano e spostano il peso. Ogni tanto fanno un gesto (`FIDGETS` in `Player3D.js`, animazioni `f*` in `art.js`): spostano il peso, saltellano, battono le mani, mani sui fianchi, si stirano in alto o di lato, scuotono le braccia, slanciano le braccia, si guardano intorno, scuotono le gambe, piegamenti, mani sulle ginocchia, sulle punte, si asciugano le mani. Ognuno ha i suoi gesti preferiti (secondo lo stile) e non ripete lo stesso due volte di fila.
- **Si muovono nel campo:** nella pausa tra un punto e la battuta dopo (`calm` della scena) gironzolano con due passi intorno al loro posto (`walk`, `STROLL`). Durante lo scambio chi aspetta (pronto o in difesa) segue la palla con dei passi laterali (`followBall`, `FOLLOW`). Si mettono pronti a ricevere solo quando l'avversario batte (`getReady`), e in difesa bassa quando l'avversario attacca.
- **Trascinare i giocatori:** durante la partita si può prendere col dito un giocatore della tua squadra e trascinarlo dove si vuole nella tua metà campo (`startDrag`, `moveDrag`; cerchio verde sotto i piedi): corre verso il dito e poi resta lì, che diventa il suo posto (`manualSpot`, `homeSpot`) finché non si torna in formazione per la battuta. Si può solo quando il gioco non aspetta un tocco (barra, scelta del compagno o della schiacciata), così il dito non si confonde con i comandi; mentre scegli dove battere, toccare un tuo giocatore lo prende invece di scegliere il punto. Non si trascina chi sta colpendo o è in aria.
- **Esultanze e disperazioni:** chi fa punto corre verso i compagni (`celebrate`) e esulta; chi lo subisce si dispera. Le varianti sono tante e si scelgono a caso (`VARIANTS` in `Player3D.js`), e ogni secondo circa ognuno cambia gesto. Esultanze: saltelli coi pugni in alto, pugno "sì!", bicipiti, aeroplano, braccia a V, dito al cielo, urlo coi pugni, salto a ginocchia alte, balletto, applausi sopra la testa. Disperazioni: mani sulla testa, sui fianchi, sulle ginocchia, testa bassa che dondola, mano sulla faccia, accovacciato con le mani in faccia, braccia aperte ("ma come?"), in ginocchio, pestone a terra.
- Il computer "preme" gli indicatori come una persona: quasi sempre giallo, a volte verde o rosso (`cpuResult`).
- **Stili:** ogni giocatore ha uno stile (`style`, 0-2, diverso dai compagni) che sceglie la sua variante delle animazioni (`VARIANTS` in `Player3D.js`): i gesti dell'attesa preferiti e la posizione da pronti a ricevere (dondola, saltella sulle punte, più alto); in più ognuno ha il suo ritmo (`tempo`) e le animazioni che si ripetono partono da punti diversi.
- **Monete:** 500 se vinci la partita, 100 se perdi (`scoreToPoints` nel registro).
- **Punti aura:** punteggio finale (moltiplicato per la felicità) diviso 10, arrotondato per eccesso (`scoreToAura` nel registro).
- **Chi ha fatto punto:** la scritta del punto (`banner` chiamato da `pointTo`) è "PUNTO TUO!" o "PUNTO LORO!", senza sottotitolo, nel colore della squadra (`ring` di `KITS`: azzurro e rosso); sotto c'è una riga con la faccia (ingrandita 2×) e il nome di chi l'ha fatto, nel colore della sua squadra (`BANNER_ROW`; i nomi lunghi col font piccolo). Chi è lo dice lo scambio (`scorer` di `rally`): chi ha battuto (ace) o attaccato, preso da `by` del colpo (`launchAttack`), o chi ha fatto muro (`scorer` del colpo murato). Se il punto viene da un errore degli avversari (rete, fuori, alzata sbagliata) non c'è nessuna faccia. Faccia, nome e colore sono salvati sul giocatore (`faceKey`, `displayName`, `ringColor` in `createPlayers`).
- **Match point:** prima di ogni battuta in cui a una squadra basta il prossimo punto per vincere (es. 10-8, 11-10, 14-13) compare la scritta "MATCH POINT" (`announceMatchPoint`, `matchPointTeams` in `AyoVolleyScene.js`): dorata con "Ti basta un punto per vincere!" per la tua squadra, rossa con "Agli avversari basta un punto!" per il computer, bianca con "Chi fa il prossimo punto vince!" sul 14-14.
- Si vince a 11 punti con 2 di vantaggio, al massimo 15 (`WIN_POINTS`, `MAX_POINTS` in `AyoVolleyScene.js`).
- **Corpo e animazioni sono uguali per tutti e sono disegnati nel codice** (`art.js`; in 3D le stesse pose diventano cilindri e sfere in `Player3D.js`):
  - il corpo ha proporzioni umane: il giocatore è alto circa 3 teste, le gambe sono circa una volta e mezza il busto, le braccia un po' più lunghe del busto. Gli arti si assottigliano (coscia più grossa del polpaccio) e sono ombreggiati con la luce dall'alto a sinistra;
  - le pose sono quelle della pallavolo vera: in attesa in piedi con le braccia lungo il corpo, pronti a ricevere con le ginocchia piegate e i piedi larghi, bagher con le braccia tese unite e le gambe che spingono, palleggio con le mani "a finestra" sopra la fronte e i gomiti larghi, schiacciata con rincorsa (braccia indietro), stacco, arco in aria (gomito alto dietro la testa, l'altro braccio verso la palla, spalle girate), colpo col braccio teso e chiusura davanti al corpo;
  - oltre agli angoli del disegno 2D, ogni posa ha dei valori solo per il 3D (spiegati sopra `KEYS`): apertura di lato di braccia, avambracci e gambe (`wide`), busto piegato di lato (`tilt`) e spalle girate (`twist`);
  - indossa maglia con maniche, pantaloncini, calzini bassi e scarpe;
  - il punto dei piedi (`FEET`) deve restare al centro del fotogramma: specchiando lo sprite il corpo resta sotto la testa; cambiano solo la faccia (grande, sopra il corpo) e la divisa (`KITS`);
  - le animazioni sono pose chiave (`KEYS`) con i tempi (`ANIM_DEFS`); i fotogrammi in mezzo si calcolano da soli, così i movimenti sono fluidi;
  - le animazioni sono: attesa (con 14 gesti), camminata, pronti a ricevere (3 varianti), difesa bassa, corsa, passi laterali, corsa all'indietro, bagher, bagher basso in affondo, tuffo, palleggio, palleggio in salto, rincorsa e schiacciata (due chiusure diverse), palla corta, battuta dal basso dei piedi, battuta in salto, muro, festa (10 varianti), delusione (9 varianti);
  - il disegno 2D (sezione Personaggi) disegna solo i fotogrammi delle animazioni in `SHEET_ANIMS`;
  - il braccio davanti è su un livello sopra la faccia quando le mani sono alzate (`armOver`), così si vedono.

---

**Ayo Kart** (`src/minigames/ayoKart/`): gara **in 3D** (three.js) nel genere dei kart arcade (oggetti dai cubi, monete che danno velocità, pannelli turbo, partenza col turbo), con circuiti, oggetti e grafica originali. **Niente derapate** (tolte su richiesta dell'autore). Tre circuiti: il **Circuito di Ayolandia** coi kart (coi trampolini e il deltaplano), il **Circuito di Ayolandia Beach** con le **moto d'acqua** e il **Circuito di Ayoplanet**, una pista arcobaleno nello spazio con le **navicelle spaziali** (l'idea della pista arcobaleno, ma tracciato, paesaggio e mezzi sono originali). Corrono in 12: Ayo (il giocatore, vestito come nel guardaroba) e **tutti** i personaggi del catalogo (anche quelli non sbloccati), guidati dal computer.
- **Schermata iniziale** (`KartSetupScene.js`): la scelta del circuito (tre card una accanto all'altra con il circuito visto dall'alto, calcolato a mano dai `points` perché three.js lì non è ancora caricato, il nome senza "Circuito di" e il mezzo (`VEHICLE_NAMES` in `track.js`); quello scelto ha il bordo dorato; Ayoplanet ha il percorso arcobaleno sul nero con le stelline), "3 giri · 12 piloti", le facce dei piloti, i comandi e in fondo i pulsanti "Poteri" e "Gioca!". "Poteri" apre un riquadro sopra la schermata (`showPowers`) con l'icona, il nome e la spiegazione di ogni potere dei cubi arcobaleno (campo `help` di `ITEMS` in `items.js`, al massimo due righe; ordine in `HELP_ORDER`); si chiude toccando ovunque. Il circuito scelto resta in memoria finché il gioco è aperto (`chosen`), così "Rigioca" riparte dallo stesso; arriva alla gara come `{ circuit }`. Appena si apre scarica three.js e i 12 modelli `.vrm`; con "Gioca!" compare la barra di caricamento (`loadKartModels` in `AyoKartScene.js`: i file si scaricano insieme, i personaggi si preparano uno alla volta per la memoria dell'iPhone). Se la gara riparte senza modelli (Ricomincia, telefono girato) li riprepara da sola, sullo stesso circuito.
- **Circuiti** (`CIRCUITS` in `track.js`, `getCircuit(id)`): ognuno ha `id`, `name`, `vehicle` (`kart`, `jetski` o `ship`), `water` (si corre sull'acqua), `space` (nello spazio), `open` (segmenti senza barriere, solo nello spazio), `laps`, le misure (`halfWidth`, `curb`, `offroad`, `wall`), i punti, `segments`, `features` e (Ayolandia Beach) `scenery`. È una curva chiusa (Catmull-Rom) dai punti (`[x, z, altezza]`), campionata ogni metro circa: `query()` dice su che campione è un punto, lo spostamento di lato e l'altezza. Cubi degli oggetti, pannelli turbo, trampolini piccoli (`kickers`) e file di monete sono in `features` (segmento + punto 0-1). Giri: si passa il traguardo dopo essere passati da metà pista. Gli `id` (`ayolandia`, `ayolandia_beach`, `ayoplanet`) finiscono nelle statistiche delle partite. Per aggiungere un circuito: una voce in `CIRCUITS` (e i colori della card in `CARD_COLORS` di `KartSetupScene.js`).
  - **Circuito di Ayolandia** (`ayolandia`): circa un chilometro, strada larga 18 m: rettilineo d'arrivo sulla spiaggia, due trampolini piccoli (si salta un po'), paese bianco sulla collina, tornante, **trampolino col deltaplano sopra il lago** (segmenti `ramp` e `gap`: alla fine della strada si apre il deltaplano e si plana dall'altra parte; chi non ci arriva cade nel lago, "SPLASH!", e dopo un attimo viene ripescato prima del trampolino), discesa verso il mare.
  - **Circuito di Ayolandia Beach** (`ayolandia_beach`): circa un chilometro in una laguna tropicale, tutto sull'acqua (altezza 0). Il percorso è un canale segnato dalle boe rosse (a sinistra) e verdi (a destra); ai lati l'acqua bassa sopra la sabbia rallenta come l'erba, poi le file di galleggianti arancioni e bianchi fanno da muretti. Si passa sotto un **arco di roccia** e sotto un **pontile di legno** (`scenery`).
  - **Circuito di Ayoplanet** (`ayoplanet`): circa un chilometro su una pista arcobaleno larga 20 m che galleggia nello spazio, tra i 20 e i 46 m di altezza: sale, scende, passa **sopra se stessa** (il tratto alto attraversa il rettilineo d'arrivo) e ha un **salto sopra il vuoto** (segmenti `ramp` e `gap`, come il deltaplano ma senza ali: la navicella vola coi motori dentro un anello arcobaleno). Dove ci sono le curve la pista ha le barriere di energia; nei tratti `open` (il rettilineo d'arrivo e il tratto alto) non ci sono, e chi esce dal bordo **cade nel vuoto** ("NEL VUOTO!"): la telecamera resta sul bordo e lo guarda cadere, poi dopo un attimo ricompare in pista una decina di metri prima, in mezzo, in un lampo di stelline. Anche chi non arriva dall'altra parte del salto cade.
- **Mondo 3D**: `world.js` (`KartWorld`, il Circuito di Ayolandia): cielo, nuvole, sole con le ombre, riflessi (PMREM), terreno con colline e spiaggia, mare e lago trasparenti, strada con cordoli e muretti con le scritte, trampolini a strisce gialle e nere, griglia di partenza col semaforo, tribuna, palme, alberi, rocce, case del paese, ombrelloni, faro, montagne, mongolfiere. `beachWorld.js` (`BeachWorld extends KartWorld`, Ayolandia Beach): fondale di sabbia chiara (più scura e coi coralli dove è profondo), isola del villaggio in mezzo al percorso e altri isolotti (`ISLANDS`), costa con la giungla; acqua turchese trasparente con le **onde vere** vicino alla telecamera (un disco fitto che segue la telecamera e si muove nello shader; la stessa formula, `wave`/`waveAt`, fa dondolare moto, boe e barche); arco gonfiabile del via con lo striscione "AYOLANDIA BEACH", capanne col tetto di paglia, palafitte, tribuna su una piattaforma di legno, bagnini, ombrelloni, rete da pallavolo, insegna "AYOLANDIA", faro, barche a vela e yacht, fenicotteri e ciambelle gonfiabili, delfini che saltano, gabbiani, il vulcano col fumo e le isole lontane. `spaceWorld.js` (`SpaceWorld extends KartWorld`, Ayoplanet): niente terreno né mare (`groundHeight` e `waterLevel` molto in basso); cielo con le nebulose e la Via Lattea disegnate su canvas (usate anche per i riflessi), stelle nitide e il sole; pista con sette strisce arcobaleno che si illuminano da sole, scintille che scorrono, bordi con le luci che corrono, fianchi e fondo viola, barriere di energia trasparenti coi paletti luminosi (solo fuori dai tratti `open`); traguardo con un anello arcobaleno attorno alla pista e lo striscione "AYOPLANET"; Ayoplanet (il pianeta azzurro e verde sotto la pista, con l'atmosfera che brilla sul bordo), un gigante gassoso con gli anelli, una luna coi crateri e un pianetino viola (disegnati pixel per pixel su canvas), asteroidi che girano, una stazione spaziale ad anello coi pannelli solari, dischi volanti, stelle dorate che galleggiano accanto alla pista e la scritta olografica AYOPLANET. Le cose ripetute sono "instanced" o unite in un'unica geometria. Le scritte e i disegni sono fatti nel codice su canvas (`textures.js`, e in fondo a `beachWorld.js`); scintille, fumo, polvere e schizzi in `particles.js`.
- **Il 3D è una tela a parte, sotto Phaser**: per averlo alla risoluzione vera dello schermo (non ingrandito a pixel), three.js disegna in un `<canvas>` messo dentro `#game` sotto quello di Phaser (`attachCanvas` in `world.js`), e per questo **`PHASER_CONFIG` ha `transparent: true`** (sotto c'è lo sfondo blu scuro della pagina, uguale a prima). La tela si toglie a fine gara (`destroy`). La risoluzione si adatta da sola alla velocità del telefono (`adaptResolution`: da 2 a 1 pixel per punto, poi niente ombre).
- **Mezzi e piloti** (`kartModel.js`, `vehicle` del circuito): il **kart** (ruote che girano e sterzano, volante) o la **moto d'acqua** (scafo bianco a V, coperta del colore del pilota, sella, pedane, manubrio che gira con lo sterzo, getto d'acqua dietro) o la **navicella** (fusoliera a punta, due motori con gli ugelli azzurri che si accendono di più con la velocità, ali a freccia con le luci rossa e verde, deriva, parabrezza, cloche, luce azzurra sotto perché fluttua; dondola piano e si piega nelle curve come un aereo), col colore del pilota (`paintFor`), fiamme del turbo, deltaplano (solo kart), alone dell'Aura, la faccia del pilota (PNG del personaggio) dietro e sul muso. Seduto c'è il personaggio 3D (`VrmDriver`: stesso `.vrm` di Ayo Volley, alleggerito con `VrmBody.lighten`), con le mani sul volante o sul manubrio (cinematica inversa), che si piega in curva, guarda dove va, sbatte gli occhi, felice o triste. Come sta seduto (bacino, busto, gambe, gomiti) è in `RIGS` (`kart`: gambe in avanti; `jetski`: a cavalcioni, busto in avanti; `ship`: seduto come nel kart, più in alto, mani sulla cloche). Senza modello: un pilota semplice con la faccia. Oltre `DRIVER_DISTANCE` (70 m) il pilota non si disegna (resta la faccia sul mezzo).
- **Fisica** (`kart.js`, `PHYS`, uguale per tutti i mezzi): passi fissi di 1/60 s (`STEP` in `AyoKartScene.js`); il disegno invece è **interpolato**: prima di ogni passo ogni mezzo si ricorda dove era (`savePrev`), e per disegnare si mette tra la posizione di prima e quella nuova secondo il tempo avanzato (`beginRender(alpha)`, poi `endRender` rimette quella vera della fisica; i palloni con `interpolate` in `items.js`). Senza, a 120 Hz (iPhone con ProMotion) o con fotogrammi irregolari i mezzi in certi fotogrammi restavano fermi e in altri facevano due passi insieme, cioè andavano a scatti. Costa circa 4 microsecondi a fotogramma. Dopo un salto di posizione (più di 5 m: ripescato, rimesso in pista) non si interpola. il mezzo accelera da solo; fuori pista (erba o acqua bassa) rallenta (non col turbo o l'Aura); contro i muretti (o i galleggianti) scivola e perde velocità; i mezzi si urtano. Sull'acqua la moto dondola sulle onde, si alza col muso in velocità, si piega in curva e lascia la scia e gli schizzi (`waterEffects`). **Monete**: ognuna (al massimo 10) dà +1% di velocità massima, colpiti se ne perdono. Pannelli turbo (sull'acqua galleggiano appena sopra le onde). **Salti e deltaplano** (solo Circuito di Ayolandia): se la strada scende più in fretta di quanto si cade si vola un attimo; i trampolini piccoli fanno saltare; dalla fine del trampolino grande si plana col deltaplano (`PHYS.glide`: si scende piano e si sterza un po'), ali a strisce del colore del pilota (`glider` in `kartModel.js`). Chi cade nel lago (`onSplash`) viene ripescato (`rescue`, `onRescue`). **Nello spazio** (Ayoplanet) la navicella dietro lascia una scia di scintille azzurre; oltre il bordo di un tratto `open`, o sotto il salto, comincia a cadere: sceso 1,2 m sotto la pista non può più tornarci (`falling`), e dopo `FALL` (16) metri di caduta chiama `onSplash` e viene riportato in pista (`rescue`). Il computer resta sempre dentro la pista.
- **Oggetti** (`ITEMS` in `items.js`, presi dai cubi arcobaleno, con la "slot machine" nel riquadro in alto; icone 24×24 disegnate nel codice in `drawItems` di `art.js`, una per `frame`): Turbo e Triplo turbo (una o tre spruzzate di lacca che fanno partire a razzo; icona: fiamma), Pallonata (tiro dritto che rimbalza sui muretti, testacoda), Tartare (lasciata dietro, chi ci passa gira), Schiacciata infuocata (pallone infuocato che insegue chi è subito davanti e lo ribalta), Aura suprema (invincibile e più veloce, chi tocchi gira), Lacca per mullet in faccia (spruzzata colorata a tutti quelli davanti: il computer sbanda, tu vedi lo schermo coperto di chiazze di lacca di colori diversi, mai bianche, che colano e spariscono in circa 3,6 s, `drawSplats` e `LACCA_COLORS` in `AyoKartScene.js`, con la scritta "LACCA IN FACCIA!" e "Yamal si sta facendo il mullet" (chi l'ha lanciata); icona: bomboletta con la nuvola colorata), Ayocoins (+3), Bomba (esplode intorno a chi la usa con un'onda arancione: chi è entro `BOMB.radius`, 9 m, resta stordito e fermo come colpito dalla Schiacciata infuocata, tranne chi ha l'Aura suprema). Gli id interni (`lacca`, `lacca3`, `pallone`, `schiacciata`, `aura`, `flash`, `monete`, `bomba`) non sono cambiati coi nomi. Chi è indietro trova oggetti più forti (`ROLL`: la Bomba esce a metà e in fondo alla classifica). Quando usi un potere compare in alto al centro il suo nome (`ITEM_SHOUTS` in `AyoKartScene.js`, es. "TURBO!", "TRIPLO TURBO!" con "Ne restano 2"); Bomba e Lacca in faccia hanno la loro scritta. Le scritte della gara troppo larghe per lo schermo si rimpiccioliscono da sole (`message`).
- **Computer** (`AiDriver` in `kart.js`): segue la pista guardando avanti, taglia le curve, cambia corsia, va a prendere i cubi, evita i mezzi e le tartare, usa gli oggetti. Bravura dall'Aura del personaggio (DOTI). Va un po' più piano se è molto davanti a te e un po' più forte se è molto dietro (`updateBands`). Dopo il traguardo guida anche il mezzo di Ayo.
- **Comandi** (`AyoKartScene.js`): STERZO largo quanto lo schermo in basso (si appoggia il pollice e lo si sposta: `STEER_PX` pixel = sterzo pieno, poco sensibile al centro per la curva `STEER_CURVE`, nessun aiuto automatico: sterza solo il pollice. Il mezzo del giocatore è più facile da guidare di quelli del computer (`PHYS.player` in `kart.js`): curva più dolce a sterzo pieno, volante che segue il pollice senza scatti, fuori pista rallenta meno, muretti che frenano meno; un colpetto verso l'alto usa l'oggetto), OGGETTO sopra lo sterzo a destra; un tocco altrove sullo schermo serve per la partenza razzo. Da tastiera (solo per provare): frecce/A-D, Spazio (tocco), X/Su, P/Esc.
- **Gara**: volo sul circuito col nome (si salta toccando), semaforo col conto alla rovescia, **partenza razzo** toccando lo schermo (o appoggiando il pollice sullo sterzo) quando compare il 2 (`ROCKET`; troppo presto il motore si ingolfa), 3 giri, "ULTIMO GIRO!", "CONTROMANO!", nomi sopra i mezzi vicini, minimappa, posizione grande in alto a destra. Al traguardo la telecamera gira intorno al mezzo, poi la **CLASSIFICA** dei 12 (chi non è arrivato ha il tempo stimato, "~") e "Continua" porta ai Risultati. **Pausa** (pulsante "II", e da sola quando si esce dall'app): Riprendi, Ricomincia, Esci (la gara non conta). Suono del motore in `engine.js` (`EngineSound(vehicle)`: la moto d'acqua ha un motore più acuto e il fruscio dell'acqua, la navicella un ronzio elettronico; volume abbassato di circa un terzo su richiesta dell'autore), effetti in `src/audio/sfx.js`. **Musichette** in `src/audio/music.js` (sintetizzate come gli effetti, nessun file; `playMusic(nome)` restituisce `{ stop(fade) }`, brani in `SONGS` scritti a note): `kartIntro`, una fanfara di circa 4,4 s durante il volo sul circuito, che sfuma quando parte il semaforo (`startCountdown`, anche saltando il volo); `kartStandings`, un motivetto allegro in loop (8 s) mentre si vede la CLASSIFICA, che si ferma uscendo dalla gara (`shutdown`). Col suono spento nelle impostazioni non suonano. Nelle `stats` della partita c'è anche il circuito (`track`, `circuit`), mostrato nel pannello dell'admin.
- **Punteggio**: punti della posizione (`POSITION_POINTS`: 15 al primo ... 1 al dodicesimo) × 200 più 15 per moneta presa. **Monete**: 500 al primo ... 100 all'ultimo (`POSITION_MONEY`) più 5 per moneta presa in pista. **Punti aura**: punteggio (moltiplicato per la felicità) diviso 10, arrotondato per eccesso. Esempio: terzo con 14 monete prese, felicità 6 → punteggio di base 10 × 200 + 14 × 15 = 2210, moltiplicato ×1,6 = 3536 (è questo che conta per il RECORD); monete 330 + 14 × 5 = 400 (la felicità non le cambia); aura 3536 / 10 = 354. Nei Risultati: "POSIZIONE 3° su 12", "AYOCOINS PRESI", "TEMPO" (il tempo di questa gara) e "RECORD TEMPO", il miglior tempo di Ayo su quel circuito (`kartTimes` nel salvataggio, aggiornato da `finish()` in `AyoKartScene.js` quando Ayo arriva al traguardo; dorato se battuto in quella gara).
- Phaser riusa lo stesso oggetto scena a ogni gara: tutto quello che `AyoKartScene` tiene tra una gara e l'altra va azzerato in `create()`. E la scena non può avere un metodo `sound` (è già il gestore dei suoni di Phaser): i suoni della gara passano da `sfx(nome, kart)`.

## Personaggi

La sezione Personaggi è un catalogo, come un negozio: per ogni personaggio si vedono nome, descrizione (scritta dall'autore, nel campo `description` del catalogo; quella di Ayo è `AYO_DESCRIPTION` in `CharactersScene.js`), statistiche (divise per minigioco) e prezzo, e lo si sblocca con le monete. Il riquadro del personaggio scelto si allunga da solo per la descrizione più lunga (`showHeight` in `CharactersScene.js`), così il pulsante col prezzo non copre le statistiche. Ayo c'è sempre ed è già sbloccato. Le squadre non si scelgono qui ma nei minigiochi (in Ayo Volley, nella schermata iniziale).

Catalogo in `data/characters.json`. Ci sono, in quest'ordine (l'ordine del file è quello della sezione Personaggi e della scelta delle squadre, sempre dopo Ayo): Morad (`morad`), Yamal (`yamal`), Alessia Lanza (`alessia_lanza`), Lello (`lello`), Capo Plaza (`capo_plaza`), Sydney Sweeney (`sydney_sweeney`), Tota (`tota`), Olise (`olise`), Baby Gang (`baby_gang`), Elisa True Crime (`elisa`) e Nucchio (`nucchio`), ognuno col suo modello 3D in `assets/characters/` (file `.vrm` di VIVERSE Avatar Creator, col nome dell'esportazione). Le statistiche sono quelle decise dall'autore; **i prezzi sono provvisori**, inventati: li deciderà l'autore (deciso finora: Nucchio 1.000.000). Tutti hanno la faccia PNG in `assets/characters/<Nome>.png` (50×98; se arrivano come screenshot ingranditi vanno riportati a 50×98).

Aggiungere un personaggio non richiede modifiche al codice:

```json
[
  {
    "id": "marco",
    "name": "Marco",
    "face": "assets/characters/marco.png",
    "arms": "assets/characters/braccia scure.png",
    "price": 200,
    "description": "Alza come un professionista",
    "stats": {
      "volley": { "attack": 80, "set": 60, "receive": 70, "serve": 75 }
    }
  }
]
```

- `id` resta in inglese/minuscolo e non va cambiato: finisce nel salvataggio.
- `price` sono le monete per sbloccarlo; `null` = non ancora in vendita. `"default": true` = sbloccato fin dall'inizio. `"unlockLevel": 3` = si sblocca da solo quando Ayo arriva a quel livello (non si compra: `price` resta `null`).
- `stats` (facoltativo, da 0 a 100) è diviso in gruppi. `traits` (DOTI, mostrato per primo, non è un minigioco): `wow` (Effetto Wow) e `aura` (Aura). Per Ayo Volley (`volley`, VOLLEY), in quest'ordine: `serve` (battuta), `receive` (ricezione), `set` (qualità del palleggio), `attack` (forza della schiacciata). Quelle che mancano valgono 70 (`DEFAULT_STAT`).
- I gruppi di statistiche e i loro nomi sono in `STAT_GROUPS` di `src/characters.js`, dove ci sono anche le statistiche di Ayo (`AYO_STATS`). Per un minigioco nuovo basta aggiungere un gruppo lì e i valori nel catalogo: la sezione Personaggi lo mostra da sola.
- `driving` (facoltativo) è lo **stile di guida** per Ayo Kart, una parola (es. "Spericolato", al massimo 11 lettere): nella sezione Personaggi compare sotto VOLLEY, nella sezione KART, come "Stile di guida". È solo una scritta di arricchimento e non cambia niente nel gioco (non è in `STAT_GROUPS`, quindi niente +1 degli handshake). Quello di Ayo lo sceglie il giocatore con le frecce tra `DRIVING_STYLES` di `src/characters.js` (si salva subito: `cycleDrivingStyle` in `src/save.js`, `drivingPicker` in `CharactersScene.js`); gli altri: Morad Aggressivo, Yamal Fulmineo, Alessia Lanza Elegante, Lello Norvegese, Capo Plaza Tamarro, Sydney Sweeney Provocante, Tota Pazzo, Olise Bizzarro, Baby Gang Sbruffone, Elisa True Crime Criminale, Nucchio Leggendario.
- `face` (facoltativo finché non è pronta: intanto si vede una sagoma grigia col "?", `MISSING_FACE` in `src/characters.js`) è un PNG trasparente disegnato **come il livello della testa di Ayo**: 50×98 con la testa nello stesso punto (il modo più comodo è un livello in più nel file Piskel di Ayo). Il gioco ne ritaglia il riquadro della testa (`HEAD_CROP` in `src/characters.js`). Un PNG più piccolo si usa intero, con il collo in basso al centro.
- La faccia di Ayo è quella del guardaroba, con la testa scelta (balaklava, casco) e gli accessori della testa (occhiali, cappello di Babbo Natale).
- Nella sezione Personaggi il personaggio scelto si vede in grande con `AyoSprite`: Ayo vestito come nel guardaroba, gli altri con la loro testa al posto di quella di Ayo (`headLayerTexture`, opzione `head` di `AyoSprite`) e sempre maglietta bianca, cargo neri e scarpe nere (`CHARACTER_OUTFIT` in `src/characters.js`). I personaggi di colore hanno anche le braccia scure: `"arms": "assets/characters/braccia scure.png"` (Yamal) o `"braccia molto scure.png"` (Olise) nel catalogo (un PNG 50×98 come le braccia di Ayo, da riusare per gli altri personaggi; `armsLayerTexture`, opzione `arms` di `AyoSprite`). Le ragazze (Alessia Lanza, Sydney Sweeney, Elisa True Crime) hanno invece il corpo intero già vestito, diviso in due PNG 50×98 senza testa: `"torso": "assets/characters/corpo donna sopra.png"` (busto e braccia, disegnato sopra la testa, si muove col respiro come la parte alta di Ayo) e `"legs": "assets/characters/corpo donna sotto.png"` (gambe e scarpe, ferme) nel catalogo (`bodyLayerTexture`, opzione `body` di `AyoSprite`): si vedono solo la loro testa e quel corpo, senza braccia né vestiti. Senza faccia si vede la sagoma grigia col "?".
- **Sbloccati all'inizio**: Morad, Capo Plaza, Olise, Baby Gang ed Elisa True Crime. **Sbloccati col livello**: Lello al 3, Sydney Sweeney al 5, Yamal al 7, Tota all'8, Alessia Lanza al 9. **Da comprare**: Nucchio.
- **Sblocco col livello:** `addAura` in `src/save.js` aggiunge i personaggi del livello raggiunto e li mette in coda (`takeUnlocks`); la finestra "NUOVO PERSONAGGIO" con faccia, nome, "Personaggio sbloccato!" e "Hai raggiunto il livello N" (`src/ui/unlockPopup.js`, `announceUnlocks`) compare nei Risultati a fine animazione dell'aura, oppure nella Home se si è usciti prima. Più personaggi insieme compaiono uno dopo l'altro. La coda non è nel salvataggio: chiudendo l'app prima, il personaggio è sbloccato ma senza annuncio. Anche un salvataggio importato con abbastanza aura sblocca i personaggi (senza annuncio).
- Nella sezione Personaggi le card dei personaggi bloccati hanno in alto a destra un lucchetto (`lock` in `src/ui/icons.js`, `lockBadge` in `CharactersScene.js`): con "LV. N" accanto per quelli che si sbloccano col livello, da solo per quelli che si comprano (col prezzo sotto il nome). Nei dettagli: "Si sblocca al livello N". La faccia nella card dei bloccati è scura, il personaggio grande nei dettagli invece si vede normale.
- **Modalità prova**: con `TEST_MODE.ownAllCharacters = true` in `src/config.js` tutti i personaggi risultano sbloccati. Ora è `false` (anche in locale).

---

## Guida e info

Pagina `guida/` (`index.html`, `guida.css`, `guida.js`), pubblicata insieme al gioco e aperta da Impostazioni → "Guida e info" → "Vai al sito" (`GUIDE_URL` = `./guida/`). Spiega tutto il gioco ai giocatori, con l'aspetto di una voce di enciclopedia online: "Ayopedia", titolo con le grazie, riquadro informativo a destra (Ayo coi vestiti di partenza, versione e minor da `data/version.json`), indice, tabelle grigie, galleria degli sfondi, categorie in fondo. Non è il gioco: stile suo (testo nero su bianco, font di sistema, niente font del gioco), si scorre e si può zoomare. Su telefono (fino a 720 px) le sezioni si aprono e si chiudono toccando il titolo; l'indice e i collegamenti interni aprono la sezione giusta; la casella "Cerca" porta al primo testo che contiene la parola.

- **Va tenuta sempre aggiornata** (richiesta dell'autore): ogni modifica al gioco che il giocatore vede o usa va riportata nella guida nello stesso lavoro, testi e costanti copiate compresi.
- I testi sono in `index.html`: un minigioco, una regola o una schermata nuova va spiegata lì. Nella guida le piattaforme si chiamano sempre **iOS e Android**, mai "iPhone" (richiesta dell'autore). La sezione Installazione spiega come installare il gioco su iOS (Safari; Chrome, Edge o Firefox da iOS 16.4) e su Android (Chrome, Samsung Internet, Firefox, Edge), con una tabella che mette a confronto i due.
- Le tabelle che dipendono dai cataloghi si riempiono da sole (`guida.js`): oggetti (indossati da Ayo, con le stesse regole di `AyoSprite`), sfondi, personaggi (faccia, sblocco, statistiche, stile di guida, descrizione), citazioni (`data/quotes.json`) e livelli (fino al 20, coi personaggi che si sbloccano). Alcune costanti sono copiate in cima a `guida.js` (aura, colori dei livelli, felicità, pacchetti di monete, punti e monete di Ayo Kart, statistiche e descrizione di Ayo): vanno tenute allineate al gioco, come in `admin.js`.

## Struttura delle cartelle

```
/
├── index.html
├── manifest.json
├── sw.js
├── .github/workflows/pages.yml (pubblicazione su GitHub Pages, branch main)
├── .github/workflows/ftp-test.yml (sito di test via FTP, branch test)
├── .nojekyll
├── CLAUDE.md
├── VROID.md               (come fare i personaggi 3D con VRoid Studio)
├── lib/phaser.min.js, lib/three.module.min.js, lib/GLTFLoader.js, lib/three-vrm.module.min.js
├── icons/
├── assets/
│   ├── ayo/body/
│   ├── ayo/items/
│   ├── characters/        (modelli 3D .vrm e facce dei personaggi)
│   ├── ui/
│   ├── fonts/
│   └── audio/
├── data/
│   ├── items.json
│   ├── characters.json
│   └── quotes.json
├── supabase/schema.sql    (tabelle, permessi e funzioni del database online)
├── supabase/migrations/   (modifiche al database già creato, da eseguire in ordine)
├── admin/                (pannello dell'admin: nessun link dal gioco)
├── guida/                (Guida e info: pagina in stile enciclopedia, aperta dalle Impostazioni)
└── src/
    ├── main.js
    ├── config.js
    ├── save.js
    ├── cloud/              (database online: config.js, supabase.js, cloud.js)
    ├── characters.js
    ├── pixel.js            (kit per disegnare pixel art nel codice)
    ├── handshakes/         (pagina Handshake: braccia e tipi di handshake)
    ├── components/AyoSprite.js
    ├── scenes/
    └── minigames/
        ├── registry.js
        ├── superAyoWorld/
        ├── ayoVolley/
        └── ayoKart/
```

---

## Sviluppo e pubblicazione

- In locale: servire la cartella con un server statico (`npx serve .` o `python -m http.server`). Il service worker funziona su `localhost` ma non su un indirizzo IP di rete in HTTP, quindi l'installazione vera su iPhone si prova dopo il deploy.
- Deploy: GitHub Action `.github/workflows/pages.yml` (repository → Settings → Pages → Source: **GitHub Actions**). A ogni push su `main` scrive `data/version.json` (`version` = l'ultima release pubblicata su GitHub, letta con `gh release view`, es. "v1.0"; se non ce n'è nessuna l'ultimo tag, altrimenti "—". `minor` = "v" + il numero di commit, es. "v53". Data della pubblicazione; SHA del commit) e pubblica tutta la cartella con le azioni ufficiali di Pages. Per cambiare la versione mostrata nel gioco basta pubblicare una release su GitHub (Releases → "Draft a new release", tag es. "v1.1"): compare dalla pubblicazione successiva (un push o "Run workflow"). Si può ripubblicare a mano dalla scheda Actions ("Run workflow"). `data/version.json` non va messo nel repository: lo crea l'Action. Il file `.nojekyll` non serve più (con l'Action GitHub non elabora i file) e non viene pubblicato: `upload-pages-artifact` dalla v4 lascia fuori i file che iniziano col punto. Caricamento (`build`) e pubblicazione (`deploy`) sono due lavori separati, come nei modelli ufficiali di GitHub: nello stesso lavoro `deploy-pages` a volte non trovava ancora il sito appena caricato ("No artifacts named github-pages"). Se una pubblicazione fallisce comunque, si rilancia dalla scheda Actions ("Re-run failed jobs").
- **Sito di test**: a ogni push sul branch `test` la GitHub Action `.github/workflows/ftp-test.yml` carica il gioco via FTP (FTPS, porta 21, `SamKirkland/FTP-Deploy-Action`) sull'hosting Aruba di mattiamarcanti.it, nella cartella `server-dir` (`/ayo-simulator/`). Segreti del repository: `FTP_SERVER`, `FTP_USER`, `FTP_PASSWORD`. Scrive anche lei `data/version.json`, con la minor seguita dal branch (es. "v53-test"). Carica solo i file cambiati (stato in `.ftp-deploy-sync-state.json` sul server) e lascia fuori i file dello sviluppo (`.github`, `.claude`, `piskels`, `supabase`, `.md`): un file tolto dal repository resta sul server. Il sito di test usa il database online vero (non è `localhost`) e la modalità prova è spenta. Il sito vero resta solo quello di GitHub Pages (`main`).
- Installazione su iPhone: aprire il link in **Safari** → Condividi → "Aggiungi alla schermata Home".
- Gli aggiornamenti arrivano da soli: basta il push. Su iPhone l'app aggiunta alla Home resta in memoria quando si passa ad altro, quindi la versione nuova si vede dopo averla chiusa dal multitasking e riaperta.

---

## Ordine di lavoro consigliato

1. Struttura del progetto, `index.html`, configurazione Phaser in portrait con safe area, scena Home con Ayo composto dai livelli.
2. Manifest, icone e service worker; verifica dell'installazione su iPhone.
3. Sistema di salvataggio e catalogo oggetti.
4. Guardaroba e negozio.
5. Framework dei minigiochi, due segnaposto, scena Risultati.
6. Impostazioni, esporta/importa, suoni e rifiniture grafiche.

Dopo ogni passo il gioco deve restare funzionante e pubblicabile.
