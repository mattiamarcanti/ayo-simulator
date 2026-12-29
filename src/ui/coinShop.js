// Scheda "Compra Ayocoins" (si apre toccando il saldo degli Ayocoins): pacchetti di Ayocoins da pagare col
// PayPal.me di Ayo (COIN_SHOP in config.js). Il pagamento non torna al gioco: le monete le aggiunge
// l'admin dal pannello, quando vede il pagamento su PayPal col nome del giocatore nella nota.
// Ogni pacchetto scelto finisce nello storico online (evento coin_request), così l'admin sa chi aspettarsi.
import { COIN_SHOP } from '../config.js';
import { getPlayer, track } from '../cloud/cloud.js';
import { button, isPanelOpen, linkButton, openPanel, para, title } from './htmlPanel.js';

const CURRENCY_SIGN = { EUR: '€' };

// 12000 -> "12.000"
const thousands = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
const money = (price) => `${String(price).replace('.', ',')} ${CURRENCY_SIGN[COIN_SHOP.currency] ?? COIN_SHOP.currency}`;
// il prezzo nel link: paypal.me/<nome>/<importo><valuta>
const payLink = (pack) => `${COIN_SHOP.paypal}/${pack.price}${COIN_SHOP.currency}`;

// Paragrafo con una parte evidenziata (il nome del giocatore).
function paraWith(before, highlight, after = '') {
  const p = para(before);
  const span = document.createElement('span');
  span.className = 'highlight';
  span.textContent = highlight;
  p.append(span, after);
  return p;
}

function nameNote(name) {
  return name
    ? paraWith('Nella nota del pagamento scrivi il tuo nome nel gioco: ', name, '.')
    : para('Nella nota del pagamento scrivi il nome con cui giochi, così sappiamo a chi dare gli Ayocoins.');
}

export function openCoinShop() {
  if (isPanelOpen()) return;
  const panel = openPanel({ dim: true });
  const name = getPlayer()?.name ?? null;
  track('coin_shop_open');

  const choose = () => panel.set(
    title('Compra Ayocoins'),
    // testo scelto dall'autore
    para('Ayoub pensa solo ai soldi e accetta solo pagamenti con Paypal.'),
    para('Nella descrizione del pagamento inserisci il tuo nome utente con cui giochi ad Ayo Simulator.'),
    para('I soldi verranno caricati nel giro di 24 ore!'),
    // dir ltr: anche in arabo "2,000 Ayocoins - 1 €" si legge da sinistra
    ...COIN_SHOP.packs.map((pack) => Object.assign(linkButton(
      `${thousands(pack.coins)} Ayocoins - ${money(pack.price)}`,
      payLink(pack),
      // il link si apre da solo; la schermata cambia subito dopo, quando il tocco è già passato
      () => {
        track('coin_request', { coins: pack.coins, price: pack.price, currency: COIN_SHOP.currency });
        setTimeout(() => thanks(pack), 300);
      },
      'gold',
    ), { dir: 'ltr' })),
    button('Chiudi', () => panel.close(), 'secondary'),
  );

  const thanks = (pack) => panel.set(
    title('Grazie!'),
    para(`I ${thousands(pack.coins)} Ayocoins verranno caricati nel giro di 24 ore dal pagamento di ${money(pack.price)}.`),
    nameNote(name),
    button('Chiudi', () => panel.close()),
    button('Torna ai pacchetti', choose, 'link'),
  );

  choose();
}
