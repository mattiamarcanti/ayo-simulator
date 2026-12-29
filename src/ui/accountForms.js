// Passaggi dell'account (nome, recupero del salvataggio, cambio nome) dentro un pannello HTML
// (htmlPanel.js). Li usano la schermata di benvenuto (primo avvio) e le Impostazioni.
// Ogni passaggio riempie il pannello `panel` e chiama una delle sue funzioni quando ha finito.
import {
  applyRecoveredSave, cloudMessage, createPlayer, getPlayer, recoverPlayer, renamePlayer,
} from '../cloud/cloud.js';
import { hasProgress } from '../save.js';
import { busy, button, errorLine, field, para, submitOnEnter, title } from './htmlPanel.js';
import { tr } from '../i18n.js';

const NAME_MAX = 16;

// Scelta del nome (il codice di recupero lo crea il database e non si mostra). onCreated(name); onRecover() = "ho già giocato"; onSkip() compare solo se manca
// internet ("gioca senza nome": il nome si chiede la volta dopo); onCancel() = pulsante "Annulla".
export function nameStep(panel, { heading = 'Ciao!', onCreated, onRecover, onSkip, onCancel }) {
  const name = field({ label: 'IL TUO NOME', placeholder: 'Nome', maxLength: NAME_MAX, caps: 'words' });
  const error = errorLine();
  const skip = onSkip ? button('Gioca senza nome', onSkip, 'secondary') : null;
  if (skip) skip.hidden = true;
  const go = button('Inizia', async () => {
    error.textContent = '';
    const result = await busy(panel, go, () => createPlayer(name.input.value));
    if (result.ok) {
      onCreated(result.name);
      return;
    }
    error.textContent = tr(cloudMessage(result.error));
    if (skip && result.error === 'offline') {
      error.textContent += tr(' Puoi giocare lo stesso: il nome te lo chiedo la prossima volta.');
      skip.hidden = false;
    }
  });
  submitOnEnter([name.input], go);
  panel.set(
    title(heading),
    para('Come ti chiami? Il nome serve per salvare i tuoi progressi online.'),
    name.node,
    error,
    go,
    skip,
    onRecover ? button('Ho già giocato su un altro telefono', onRecover, 'link') : null,
    onCancel ? button('Annulla', onCancel, 'secondary') : null,
  );
}

// Recupero dei progressi da un altro telefono: nome + codice, che il giocatore chiede all'amministratore
// del gioco (non lo vede mai). onRecovered(name, replaced); onCancel().
export function recoverStep(panel, { onRecovered, onCancel }) {
  const name = field({ label: 'NOME', placeholder: 'Nome', maxLength: NAME_MAX, caps: 'words' });
  const code = field({ label: 'CODICE DI RECUPERO', placeholder: 'XXXX-XXXX-XXXX', maxLength: 20, caps: 'characters' });
  const error = errorLine();
  const go = button('Recupera', async () => {
    error.textContent = '';
    const result = await busy(panel, go, () => recoverPlayer(name.input.value, code.input.value));
    if (!result.ok) {
      error.textContent = tr(cloudMessage(result.error));
      return;
    }
    // su questo telefono ci sono già dei progressi: si sostituiscono solo dopo una conferma
    if (result.save && hasProgress()) confirmReplace(panel, result, { onRecovered });
    else finishRecover(panel, result, onRecovered);
  });
  submitOnEnter([name.input, code.input], go);
  panel.set(
    title('Recupera i progressi'),
    para("Scrivi il nome che usavi e il codice di recupero. Il codice non lo vedi nel gioco: chiedilo all'admin del gioco."),
    name.node,
    code.node,
    error,
    go,
    button('Annulla', onCancel, 'secondary'),
  );
}

function confirmReplace(panel, result, { onRecovered }) {
  panel.set(
    title('Sostituisco i progressi?'),
    para(`I progressi di questo telefono verranno sostituiti da quelli di ${result.name}.`),
    button(`Sì, usa quelli di ${result.name}`, () => finishRecover(panel, result, onRecovered), 'danger'),
    button('No, tieni quelli di qui', () => finishRecover(panel, { ...result, save: null }, onRecovered), 'secondary'),
  );
}

function finishRecover(panel, result, onRecovered) {
  applyRecoveredSave(result.save);
  panel.set(
    title(`Eccoti, ${result.name}!`),
    para(result.save ? 'Progressi recuperati.' : 'Questo telefono ora è collegato al tuo account.'),
    button('Continua', () => onRecovered(result.name, Boolean(result.save))),
  );
}

// Cambio del nome. onDone(name); onCancel().
export function renameStep(panel, { onDone, onCancel }) {
  const name = field({ label: 'NUOVO NOME', value: getPlayer()?.name ?? '', maxLength: NAME_MAX, caps: 'words' });
  const error = errorLine();
  const go = button('Salva', async () => {
    error.textContent = '';
    const result = await busy(panel, go, () => renamePlayer(name.input.value));
    if (result.ok) onDone(result.name);
    else error.textContent = tr(cloudMessage(result.error));
  });
  submitOnEnter([name.input], go);
  panel.set(title('Cambia nome'), name.node, error, go, button('Annulla', onCancel, 'secondary'));
}
