# Sito di prova su Cloudflare

Indirizzo: https://ayo-simulator-test.mattiamarcanti99.workers.dev/

Serve a provare il gioco sul telefono prima di pubblicarlo su `main`. A ogni push sul branch `test` Cloudflare prepara il sito da solo e lo mette online in HTTPS, quindi sul telefono funziona come quello vero: si installa sulla Home, si aggiorna da solo e tiene salvati i personaggi 3D. Il sito vero (GitHub Pages, branch `main`) non viene toccato.

## Collegarlo (una volta sola, circa 10 minuti, meglio dal computer)

Prima controlla che `tools/build-test.sh` e `wrangler.jsonc` siano già sul branch `test` di GitHub.

1. Crea un account gratuito su https://dash.cloudflare.com/sign-up e conferma l'email. Non serve un dominio.
2. Nel menu a sinistra apri **Compute** → **Workers & Pages**.
3. Premi **Create application** → **From Git repository** → **Connect GitHub** ed entra col tuo account. Quando chiede a quali repository dare accesso, scegli **Only select repositories** e solo `ayo-simulator`.
4. Scegli `ayo-simulator` dall'elenco e compila così:

   | Campo | Valore |
   | --- | --- |
   | Nome del progetto | `ayo-simulator-test` (deve essere proprio questo, è scritto anche in `wrangler.jsonc`) |
   | Git branch / Production branch | `test` (all'inizio c'è `main`: va cambiato) |
   | Build command | `bash tools/build-test.sh` |
   | Deploy command | `npx wrangler deploy` (di solito c'è già) |
   | Preview builds, se compare | spento |

   Il resto resta com'è. Se il branch non si può scegliere qui, si cambia dopo: vedi il punto 6.
5. Premi **Save and Deploy** e aspetta qualche minuto. Alla fine compare l'indirizzo, del tipo `https://ayo-simulator-test.<tuo-nome>.workers.dev`.
6. Nel progetto controlla **Settings** → **Build** → **Branch control**: il branch di produzione deve essere `test` e **Enable Preview Builds** spento, così Cloudflare pubblica solo quel branch.

"Production" qui vuol dire solo "il branch principale di questo sito di prova": non c'entra col sito vero.

## Sul telefono

1. Apri l'indirizzo in Safari (iOS) o Chrome (Android) e aggiungilo alla schermata Home. L'icona è uguale a quella del gioco vero: conviene chiamarla "Ayo Test".
2. La prima volta conviene il Wi-Fi: scarica tutto il gioco, circa 100 MB.
3. Dopo un push aspetta qualche minuto, chiudi il gioco del tutto e riaprilo. In Impostazioni → Informazioni sul gioco il commit deve essere quello nuovo (es. "v106-test").

I progressi sono separati da quelli del sito vero, ma il database online è lo stesso: un giocatore creato qui compare anche nella Classifica vera.

Un personaggio 3D cambiato si vede dalla seconda partita, come sul sito vero.

## Se qualcosa non va

- **La pubblicazione è fallita**: apri il progetto e guarda l'ultima build: in fondo al registro c'è l'errore.
- **"bash: tools/build-test.sh: No such file"**: Cloudflare sta usando un branch senza lo script. Controlla in Settings → Build → Branch control che sia `test`.
