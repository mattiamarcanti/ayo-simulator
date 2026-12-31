// Impostazioni: account online (nome, recupero dei progressi con il codice chiesto all'admin, stato del
// salvataggio online), tempo di gioco e partite di tutti i giocatori, guida (sito esterno, GUIDE_URL), suono, notifiche (cloud/push.js) e area riservata (pannello dell'admin, ADMIN_URL). Le parti in cui si scrive si aprono in un pannello HTML (accountForms.js); quando
// cambia qualcosa la scena si ricostruisce.
import { ADMIN_URL, COLORS, GUIDE_URL, PUSH_REWARD_TEXT, TEXT_SIZE } from '../config.js';
import { playSfx } from '../audio/sfx.js';
import { cloudMessage, flush, getPlayer, isCloudEnabled, syncStatus, track, usageTimes } from '../cloud/cloud.js';
import { disablePush, enablePush, pushMessage, pushStatus } from '../cloud/push.js';
import { fetchGameInfo, formatInfoDate } from '../gameInfo.js';
import { LANGUAGES, getLanguage, setLanguage } from '../i18n.js';
import { canClaimPushReward, isSoundOn, setSound } from '../save.js';
import { nameStep, recoverStep, renameStep } from '../ui/accountForms.js';
import { PixelButton } from '../ui/Button.js';
import { button, openPanel, para, playerRows, title } from '../ui/htmlPanel.js';
import { iconKey } from '../ui/icons.js';
import { createGtaBanner } from '../ui/gtaBanner.js';
import { getSafeArea } from '../ui/safeArea.js';
import { pixelText, textWidth } from '../ui/text.js';
import { ScrollArea } from '../ui/ScrollArea.js';
import { showToast } from '../ui/toast.js';
import { even, hex } from '../utils.js';
import { enterScene, goTo, restartOnResize } from './nav.js';

const MARGIN = 16;
const HEADER_H = 56;
const PAD = 14;
const LABEL_GAP = 18; // titolo della sezione sopra il riquadro
const SECTION_GAP = 24;
const SIDE_BUTTON_W = 104;
const BUTTON_H = 48;
const INFO_ROW_H = 20; // righe di "Informazioni sul gioco"
const LOCAL = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);

export class SettingsScene extends Phaser.Scene {
  constructor() {
    super('Settings');
  }

  create(data = {}) {
    const W = this.scale.width;
    const safe = getSafeArea();
    this.left = safe.left + MARGIN;
    this.right = W - safe.right - MARGIN;
    this.cameras.main.setBackgroundColor(COLORS.ink);

    const headerBottom = safe.top + HEADER_H;
    const g = this.add.graphics();
    g.fillStyle(hex(COLORS.slate)).fillRect(0, headerBottom, W, 2);
    const midY = safe.top + HEADER_H / 2;
    new PixelButton(this, this.left + 22, midY, { width: 44, height: 44, icon: iconKey('back'), onClick: () => goTo(this, 'Home') });
    pixelText(this, Math.round(W / 2), midY, 'Impostazioni').setOrigin(0.5);

    // Il contenuto scorre sotto l'intestazione (con la pubblicità non sta in uno schermo piccolo).
    // Si disegna in coordinate della scena e poi si sposta nel riquadro che scorre.
    const top = headerBottom + 2;
    this.scrollTop = top;
    this.scroll = new ScrollArea(this, 0, top, this.right + 2, this.scale.height - top - safe.bottom);
    const before = new Set(this.children.list);
    let y = top + 18;
    y = this.drawAccount(y);
    y = this.drawAd(y + SECTION_GAP);
    y = this.drawGame(y + SECTION_GAP);
    y = this.drawInfo(y + SECTION_GAP);
    const content = this.children.list.filter((o) => !before.has(o));
    for (const o of content) o.y -= top;
    this.scroll.add(content);
    this.scroll.setContentHeight(y - top + 24);
    this.scroll.setScroll(data.scroll ?? 0); // ricostruita dopo un cambio: resta dove era
    // es. il premio delle notifiche appena accese (una volta sola: Phaser ripassa gli stessi dati a ogni riavvio)
    if (data.notice) this.toastBelow(data.notice, this.pushBottom);
    data.notice = null;

    this.panel = null;
    this.pushBusy = false;
    this.events.once('shutdown', () => this.panel?.close());
    if (getPlayer()) flush();
    restartOnResize(this);
    enterScene(this);
  }

  // Titolo della sezione e riquadro dietro al contenuto: `fill(y)` disegna il contenuto da y e
  // restituisce dove finisce.
  section(label, y, fill) {
    pixelText(this, this.left, y, label, { size: TEXT_SIZE.small, color: COLORS.gold });
    const top = y + LABEL_GAP;
    const bg = this.add.graphics().setDepth(-1);
    const bottom = fill(top + PAD) + PAD;
    bg.fillStyle(hex(COLORS.slate));
    bg.fillRoundedRect(this.left, top, this.right - this.left, bottom - top, 8);
    return bottom;
  }

  // Etichetta piccola (facoltativa), testo e un pulsante a destra; restituisce dove finisce la riga.
  row(y, label, value, buttonLabel, onClick, { valueSize = TEXT_SIZE.normal, valueColor = COLORS.white } = {}) {
    const x = this.left + PAD;
    const xr = this.right - PAD;
    if (label) pixelText(this, x, y, label, { size: TEXT_SIZE.small, color: COLORS.mist });
    const lineY = label ? y + 14 : y;
    const room = xr - SIDE_BUTTON_W - 8 - x;
    const size = valueSize === TEXT_SIZE.normal && textWidth(value, TEXT_SIZE.normal) > room ? TEXT_SIZE.small : valueSize;
    const text = pixelText(this, x, 0, value, { size, color: valueColor, wrapWidth: room });
    const h = Math.max(44, Math.ceil(text.height));
    text.setY(Math.round(lineY + (h - text.height) / 2) + (text.lift ?? 0));
    new PixelButton(this, xr - SIDE_BUTTON_W / 2, lineY + h / 2, { width: SIDE_BUTTON_W, height: 44, label: buttonLabel, onClick: this.visibleOnly(onClick) });
    return lineY + h;
  }

  wideButton(y, label, onClick, { face = COLORS.slateLight, light = COLORS.mist, textColor = COLORS.white } = {}) {
    const w = even(this.right - this.left - PAD * 2);
    new PixelButton(this, Math.round((this.left + this.right) / 2), y + BUTTON_H / 2, {
      width: w, height: BUTTON_H, label, face, faceLight: light, textColor, onClick: this.visibleOnly(onClick),
    });
    return y + BUTTON_H;
  }

  note(y, text, color = COLORS.mist) {
    const t = pixelText(this, this.left + PAD, y, text, { size: TEXT_SIZE.small, color, wrapWidth: this.right - this.left - PAD * 2 });
    return { text: t, bottom: y + Math.ceil(t.height) };
  }

  // I pulsanti stanno nel riquadro che scorre: uno nascosto sotto l'intestazione non deve rispondere.
  visibleOnly(onClick) {
    return (pointer) => {
      if (this.scroll.contains(pointer)) onClick?.(pointer);
    };
  }

  // Pubblicità del prossimo gioco di Ayo: titolo, "Presto disponibile" e il banner (gtaBanner.js).
  drawAd(y) {
    return this.section('PROSSIMAMENTE', y, (top) => {
      const x = this.left + PAD;
      const width = this.right - this.left - PAD * 2;
      const title = pixelText(this, x, top, 'Grand Theft Ayo:\nla storia', { wrapWidth: width });
      let cy = top + Math.ceil(title.height) + 8;
      cy = this.note(cy, 'Presto disponibile', COLORS.gold).bottom + 12;
      const banner = createGtaBanner(this, x, cy, width);
      // centrato nel riquadro (la larghezza è un multiplo dell'ingrandimento)
      const shift = Math.floor((width - banner.width) / 2);
      for (const o of banner.objects) {
        o.x += shift;
        this.add.existing(o);
      }
      return cy + banner.height;
    });
  }

  drawAccount(y) {
    return this.section('ACCOUNT', y, (top) => {
      if (!isCloudEnabled()) {
        return this.note(top, 'Il gioco online è spento in locale. Per provarlo apri la pagina con ?cloud=1').bottom;
      }
      const player = getPlayer();
      if (!player) {
        let cy = this.note(top, 'Non hai ancora un account. Scegli un nome per salvare i progressi online.').bottom + 12;
        cy = this.wideButton(cy, 'Scegli il nome', () => this.openForm((panel) => nameStep(panel, {
          heading: 'Il tuo nome',
          onCreated: () => this.closeForm(true),
          onCancel: () => this.closeForm(false),
        })), { face: COLORS.grass, light: COLORS.grassLight, textColor: COLORS.ink }) + 12;
        return this.wideButton(cy, 'Ho già giocato altrove', () => this.openRecover());
      }

      let cy = this.row(top, 'NOME', player.name, 'Cambia', () => this.openForm((panel) => renameStep(panel, {
        onDone: () => this.closeForm(true),
        onCancel: () => this.closeForm(false),
      })));
      cy = this.note(cy + 14, "Hai cambiato telefono? Chiedi il codice di recupero all'admin del gioco e tocca Recupera progressi.").bottom + 12;
      cy = this.wideButton(cy, 'Recupera progressi', () => this.openRecover()) + 12;
      const status = this.note(cy, this.statusText());
      // lo stato dell'invio si aggiorna da solo
      this.time.addEvent({ delay: 1000, loop: true, callback: () => status.text.setText(this.statusText()) });
      return status.bottom;
    });
  }

  statusText() {
    const { pending, lastSync, problem } = syncStatus();
    if (problem === 'offline') return pending ? `Offline: ${pending} attività da inviare` : 'Offline';
    if (pending) return `Invio in corso: ${pending} attività`;
    if (lastSync) {
      const t = lastSync;
      return `Salvato online alle ${String(t.getHours()).padStart(2, '0')}:${String(t.getMinutes()).padStart(2, '0')}`;
    }
    return problem === 'error' ? 'Salvataggio online non riuscito: riprovo tra poco' : 'Collegamento…';
  }

  openRecover() {
    this.openForm((panel) => recoverStep(panel, {
      onRecovered: () => this.closeForm(true),
      onCancel: () => this.closeForm(false),
    }));
  }

  openForm(fill) {
    if (this.panel) return;
    this.panel = openPanel({ dim: true });
    fill(this.panel);
  }

  // `changed` = qualcosa è cambiato: la scena si ricostruisce coi valori nuovi.
  closeForm(changed, notice = null) {
    this.panel?.close();
    this.panel = null;
    if (changed) this.scene.restart({ scroll: this.scroll.scrollY, notice });
  }

  drawGame(y) {
    return this.section('GIOCO', y, (top) => {
      const guideBottom = this.row(top, null, 'Guida e info', 'Vai al sito', () => this.openGuide());
      this.guideBottom = guideBottom;
      const usageBottom = this.row(guideBottom + 14, 'TEMPO DI GIOCO', 'Tutti i giocatori', 'Vedi', () => this.openUsage());
      const languageBottom = this.row(usageBottom + 14, 'LINGUA', LANGUAGES.find((l) => l.id === getLanguage()).name, 'Cambia', () => this.openLanguages());
      const on = isSoundOn();
      const soundBottom = this.row(languageBottom + 14, 'SUONO', on ? 'Acceso' : 'Spento', on ? 'Spegni' : 'Accendi', () => {
        setSound(!isSoundOn());
        this.scene.restart({ scroll: this.scroll.scrollY });
      }, { valueColor: on ? COLORS.grassLight : COLORS.mist });
      const push = pushStatus();
      const pushOn = push === 'on';
      this.pushBottom = this.row(soundBottom + 14, 'NOTIFICHE', pushOn ? 'Accese' : 'Spente', pushOn ? 'Spegni' : 'Accendi',
        () => this.togglePush(pushOn), { valueColor: pushOn ? COLORS.grassLight : COLORS.mist });
      // il premio per chi le accende, finché non l'ha ricevuto
      if (!pushOn && push !== 'unsupported' && canClaimPushReward()) {
        // bloccate dal browser o dal telefono: il gioco non può richiedere il permesso
        const text = push === 'denied'
          ? `Sono bloccate: sbloccale nelle impostazioni del browser o del telefono e ricevi ${PUSH_REWARD_TEXT}!`
          : `Accendile e ricevi in regalo ${PUSH_REWARD_TEXT}!`;
        this.pushBottom = this.note(this.pushBottom + 8, text, COLORS.gold).bottom;
      }
      return this.row(this.pushBottom + 14, "PER L'ADMIN", 'Area riservata', 'Entra', () => window.open(ADMIN_URL, '_blank', 'noopener'));
    });
  }

  // Quanto ha giocato ogni giocatore e quante partite ha finito, da chi ha giocato di più.
  openUsage() {
    this.openForm((panel) => {
      const close = () => button('Chiudi', () => this.closeForm(false), 'link');
      const load = async () => {
        panel.set(title('Tempo di gioco'), para('Caricamento…'), close());
        const result = await usageTimes();
        if (this.panel !== panel) return; // chiuso nel frattempo
        if (!result.ok) {
          const retry = ['offline', 'error'].includes(result.error) ? button('Riprova', load) : null;
          panel.set(title('Tempo di gioco'), para(cloudMessage(result.error)), retry, close());
          return;
        }
        const rows = result.rows.map((row, i) => ({
          name: `${i + 1}. ${row.player_name}`,
          values: [playTime(row.active_s), row.games === 1 ? '1 partita' : `${thousands(row.games)} partite`],
          me: row.is_me,
        }));
        panel.set(title('Tempo di gioco'), para('Tempo col gioco aperto e partite effettuate'), playerRows(rows), close());
      };
      load();
    });
  }

  // Scelta della lingua: un pulsante per lingua, ognuna scritta nella sua. Vale subito, in tutto il gioco.
  openLanguages() {
    this.openForm((panel) => {
      const choices = LANGUAGES.map(({ id, name }) => {
        const node = button(name, async () => {
          if (id === getLanguage()) {
            this.closeForm(false);
            return;
          }
          node.disabled = true;
          const ok = await setLanguage(id);
          if (ok) track('setting', { language: id });
          this.closeForm(true, ok ? null : 'Serve internet. Riprova quando sei online.');
        }, id === getLanguage() ? 'gold' : 'secondary');
        node.lang = id;
        node.classList.add('language');
        return node;
      });
      panel.set(title('Lingua'), ...choices, button('Annulla', () => this.closeForm(false), 'link'));
    });
  }

  // Accende o spegne le notifiche. enablePush va chiamata subito, dentro il tocco: iOS chiede il permesso solo lì.
  async togglePush(on) {
    if (this.pushBusy) return;
    this.pushBusy = true;
    const work = on ? disablePush() : enablePush();
    if (on || pushStatus() === 'off') this.toastBelow(on ? 'Spengo le notifiche…' : 'Accendo le notifiche…', this.pushBottom);
    const result = await work;
    this.pushBusy = false;
    if (!this.sys.isActive()) return; // nel frattempo è uscito dalle impostazioni
    if (result.ok) {
      if (result.reward) playSfx('coin');
      this.scene.restart({ scroll: this.scroll.scrollY, notice: result.reward ? `+${PUSH_REWARD_TEXT}!` : null });
    }
    else this.toastBelow(pushMessage(result.error), this.pushBottom);
  }

  // Messaggio sotto una riga, sul riquadro chiaro (il fondo del messaggio è scuro come lo sfondo della scena):
  // comincia dove finisce la riga, così non la copre mai, e quelli lunghi restano di più.
  toastBelow(message, bottom) {
    showToast(this, message, (this.left + this.right) / 2, bottom - this.scroll.scrollY + 4, {
      maxWidth: this.right - this.left, below: true, opaque: true, hold: message.length > 40 ? 3000 : 1600,
    });
  }

  // Apre la guida in una pagina esterna (dall'app sulla Home di iPhone si apre in Safari).
  openGuide() {
    if (!GUIDE_URL) {
      this.toastBelow('Guida in arrivo!', this.guideBottom);
      return;
    }
    window.open(`${GUIDE_URL}?lang=${getLanguage()}`, '_blank', 'noopener');
  }

  // Versione (l'ultima release su GitHub), commit (la minor, v + numero di commit, col codice del commit:
  // "v53-abc1234") e data dell'ultimo aggiornamento: li scrive la GitHub Action che pubblica il gioco (data/version.json, letto da
  // gameInfo.js). In locale il file non c'è: "sviluppo".
  drawInfo(y) {
    const values = {};
    const bottom = this.section('INFORMAZIONI SUL GIOCO', y, (top) => {
      let cy = top;
      for (const [key, label] of [['version', 'VERSIONE'], ['commit', 'COMMIT'], ['date', 'AGGIORNAMENTO']]) {
        pixelText(this, this.left + PAD, cy, label, { size: TEXT_SIZE.small, color: COLORS.mist });
        values[key] = pixelText(this, this.right - PAD, cy, '…', { size: TEXT_SIZE.small }).setOrigin(1, 0);
        cy += INFO_ROW_H;
      }
      return cy - (INFO_ROW_H - TEXT_SIZE.small);
    });

    const show = (info) => {
      if (!this.sys.isActive() || !values.date.active) return;
      values.version.setText(info?.version ?? (LOCAL ? 'sviluppo' : '—'));
      values.commit.setText(commitLabel(info));
      values.date.setText(info ? formatInfoDate(info.date) : '—');
    };
    fetchGameInfo().then(show);
    return bottom;
  }
}

// 12500 -> "12.500"
const thousands = (n) => String(Math.round(Number(n) || 0)).replace(/\B(?=(\d{3})+$)/g, '.');

// Secondi -> "12 h 5 min", "40 min"
function playTime(seconds) {
  const minutes = Math.floor((Number(seconds) || 0) / 60);
  if (minutes < 1) return 'Meno di 1 min';
  if (minutes < 60) return `${minutes} min`;
  return `${thousands(Math.floor(minutes / 60))} h ${minutes % 60} min`;
}

// Valore della riga COMMIT: la minor e il codice del commit, es. "v53-abc1234"
function commitLabel(info) {
  const sha = info?.sha ? info.sha.slice(0, 7) : null;
  return [info?.minor, sha].filter(Boolean).join('-') || '—';
}
