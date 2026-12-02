# ayo-simulator

Web app (PWA) in pixel art con Phaser 3, pensata per iPhone. Dettagli e piano di lavoro in [CLAUDE.md](CLAUDE.md).

## Provarlo in locale

```sh
python -m http.server 8000
```

Poi apri <http://localhost:8000>. Nel desktop conviene la vista mobile degli strumenti per sviluppatori del browser.

Per simulare notch e barra Home: <http://localhost:8000/?safe=iphone> oppure `?safe=alto,destra,basso,sinistra` (es. `?safe=47,0,34,0`).

## Oggetti e modalità prova

Gli oggetti stanno in `data/items.json`, nell'ordine in cui compaiono nel negozio. Con `"price": null` il prezzo è "--" e l'oggetto non si compra; con `"replaces": "head"` l'oggetto prende il posto della testa invece di andarci sopra.

In `src/config.js`, `TEST_MODE.ownAllItems = true` rende tutti gli oggetti già posseduti per provarli nel guardaroba. Da mettere a `false` prima di regalare il gioco.
