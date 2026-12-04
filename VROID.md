# Personaggi 3D con VRoid Studio

In Ayo Volley i giocatori possono essere personaggi 3D veri, con corpo, faccia e capelli, fatti con
**VRoid Studio**. È un programma gratuito di pixiv, simile all'editor dei personaggi di un videogioco:
si fa tutto con cursori e preset, senza saper modellare in 3D.

Il gioco li carica da solo e li muove con le sue animazioni: bagher, palleggio, schiacciata, battuta,
corsa, tuffo, festa e delusione. In più la testa e gli occhi seguono la palla, gli occhi sbattono,
la faccia sorride quando si fa festa, e capelli e vestiti si muovono.
Finché un personaggio non ha il suo file, il gioco usa il corpo disegnato nel codice.

---

## 1. Installare VRoid Studio

- Si scarica gratis dal sito ufficiale di VRoid (cercare "VRoid Studio download"), per Windows o Mac.
- L'interfaccia è in inglese o giapponese: si sceglie l'inglese.

## 2. Creare il personaggio

1. **New** (nuovo personaggio) e scegliere il modello di base maschile o femminile.
2. **Face**: forma del viso, occhi, sopracciglia, naso, bocca, orecchie. Conviene avere accanto una
   foto della persona vera.
   - Barba e pizzetto: si disegnano sulla pelle del viso con il pennello della scheda delle texture
     del viso (*Face → Skin*, pulsante per modificare la texture).
3. **Hairstyle**: partire da un preset simile e sistemarlo (lunghezza, ciuffi, colore).
4. **Body**: altezza e proporzioni.
   - Facoltativo: una **testa un po' più grande** del normale si vede meglio nel gioco, perché la
     telecamera inquadra tutto il campo e i giocatori sono piccoli.
5. **Outfit**: qui c'è una cosa importante.
   - **Tops** (maglia): una maglietta, **bianca**.
   - **Bottoms** (pantaloncini): pantaloncini corti, **bianchi**.
   - **Shoes**: scarpe da ginnastica, del colore che si vuole.
   - Niente vestiti interi (*one-piece*): maglia e pantaloncini devono essere separati.

   Perché bianchi: il gioco colora maglia e pantaloncini con i colori della squadra (blu per la tua,
   rossi per gli avversari, altri colori in spiaggia). Il colore si "moltiplica" con quello del vestito,
   quindi su un vestito bianco viene esatto, su uno scuro non si vede.

## 3. Esportare il file .vrm

1. In alto a destra: **Export → Export as VRM**. La versione VRM 1.0 è la consigliata, ma va bene
   anche la 0.0.
2. Nelle impostazioni di esportazione, per un file più leggero (si gioca sul telefono):
   - **riduzione dei poligoni**: attiva, soprattutto per i capelli, con l'opzione per togliere le parti
     trasparenti nascoste sotto i vestiti (*delete transparent meshes*);
   - **dimensione delle texture**: 1024 (al massimo 2048);
   - **non** ridurre il numero dei materiali (*reduce materials*): maglia e pantaloncini devono restare
     separati, altrimenti il gioco non può colorarli. Alcune guide online consigliano di ridurli a 2:
     per questo gioco no.
   - Prima di salvare VRoid chiede titolo, autore e permessi d'uso: basta il nome del personaggio e
     il proprio nome.
3. Obiettivo: **meno di 5 MB per personaggio**. Il telefono deve caricarne fino a 6 per partita.
4. Nome e posto del file:
   - **Ayo**: `assets/ayo/ayo.vrm`, esattamente con questo nome. Lo usano anche gli "Ayo di prova",
     cioè i posti liberi e gli avversari senza personaggio.
   - **Un altro personaggio**: `assets/characters/<id>.vrm` (es. `assets/characters/marco.vrm`).
     Poi in `data/characters.json` va aggiunta la riga `"model"` alla sua voce:

     ```json
     {
       "id": "marco",
       "name": "Marco",
       "face": "assets/characters/marco.png",
       "model": "assets/characters/marco.vrm",
       "price": 200,
       "description": "Alza come un professionista",
       "stats": { "volley": { "attack": 80, "set": 60, "receive": 70, "serve": 75 } }
     }
     ```

     La `face` (il PNG in pixel art) resta: serve per le card della sezione Personaggi e della
     schermata iniziale di Ayo Volley.

## 4. Provare

- Aprire il gioco in locale (`npx serve .` o `python -m http.server`) e giocare ad Ayo Volley: il
  personaggio compare in campo con la divisa della squadra.
- Conviene cominciare con **un solo personaggio** (Ayo), guardarlo in partita e poi fare gli altri.
- Se qualcosa non va (piedi che affondano, braccia strane, colori sbagliati), basta dirlo: le pose
  e le animazioni si sistemano nel codice, senza rifare il personaggio.
