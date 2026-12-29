// Schermata comune di fine minigioco: punteggio, record, monete guadagnate, "Rigioca" e "Home".
// Riceve { minigameId, score, stats } dalla scena del minigioco. Il punteggio si moltiplica qui per la
// felicità di Ayo (getScoreMultiplier); i soldi guadagnati invece non cambiano. I punti aura (livello di Ayo)
// si calcolano dal punteggio moltiplicato (auraFor nel registro).
import { AYO, COLORS, TEXT_SIZE, levelColors } from '../config.js';
import { playSfx } from '../audio/sfx.js';
import { AyoSprite } from '../components/AyoSprite.js';
import { trackGameRun } from '../cloud/cloud.js';
import { auraFor, getMinigame } from '../minigames/registry.js';
import {
  addAura, addPoints, formatMultiplier, getAura, getEquipped, getHappinessLevel, getPoints, getRecord, getScoreMultiplier, levelInfo,
  multiplyScore, submitRecord,
} from '../save.js';
import { PixelButton } from '../ui/Button.js';
import { LevelMeter } from '../ui/LevelMeter.js';
import { PointsPill } from '../ui/PointsPill.js';
import { announceUnlocks } from '../ui/unlockPopup.js';
import { iconKey } from '../ui/icons.js';
import { getSafeArea } from '../ui/safeArea.js';
import { pixelText, textWidth } from '../ui/text.js';
import { even, evenDown, hex } from '../utils.js';
import { enterScene, goTo, restartOnResize } from './nav.js';

const MARGIN = 16;
const HEADER_H = 56;
const BUTTON_H = 56;
const ROW_H = 32;
const PANEL_PAD = 14;
const TITLE_Y = 20; // nome del gioco, sotto l'intestazione
const RECORD_Y = 46; // scritta "NUOVO RECORD!"
const LEVEL_UP_GAP = 22; // "LIVELLO 4!" sotto "NUOVO RECORD!" (o al suo posto)
const STAGE_GAP = 64; // da qui in giù c'è Ayo

export class ResultsScene extends Phaser.Scene {
  constructor() {
    super('Results');
  }

  init(data) {
    this.result = data ?? {};
  }

  create() {
    const result = this.result;
    const game = getMinigame(result.minigameId);
    if (!game) {
      this.scene.start('Home');
      return;
    }
    // i punti si assegnano una volta sola (la scena si ricostruisce se cambia la dimensione)
    const firstTime = !result.applied;
    this.applyResult(result, game);

    // righe del resoconto del minigioco (da 0 a 4), sotto punteggio e record
    this.extraRows = (game.resultRows?.(result.stats ?? {}) ?? []).slice(0, 4);
    const L = this.computeLayout();
    this.cameras.main.setBackgroundColor(COLORS.ink);
    this.drawHeader(L, result, firstTime);
    this.drawStage(L, result, firstTime);
    this.drawPanel(L, result, game, firstTime);
    this.drawButtons(L, game);

    restartOnResize(this, () => result);
    enterScene(this);
  }

  applyResult(result, game) {
    if (result.applied) return;
    // punteggio del minigioco × felicità; i soldi si calcolano dal punteggio di base, come prima
    const base = Math.max(0, Math.floor(result.score ?? 0));
    result.baseScore = base;
    result.multiplier = getScoreMultiplier();
    result.mood = getHappinessLevel();
    result.score = multiplyScore(base, result.multiplier);
    result.earned = Math.max(0, Math.floor(game.scoreToPoints(base, result.stats ?? {}) || 0));
    result.newRecord = submitRecord(game.id, result.score);
    result.pointsBefore = getPoints();
    if (result.earned > 0) addPoints(result.earned);
    result.aura = auraFor(game, result.score, result.stats ?? {});
    result.auraBefore = getAura();
    // la partita nel database online (prima dell'aura: i livelli raggiunti si collegano a questa partita)
    const gameRunId = trackGameRun({
      minigameId: game.id,
      baseScore: base,
      multiplier: result.multiplier,
      finalScore: result.score,
      coins: result.earned,
      aura: result.aura,
      isRecord: result.newRecord,
      stats: result.stats,
    });
    if (result.aura > 0) addAura(result.aura, { gameRunId });
    result.levelUp = levelInfo(getAura()).level > levelInfo(result.auraBefore).level;
    result.applied = true;
  }

  computeLayout() {
    const W = this.scale.width;
    const H = this.scale.height;
    const safe = getSafeArea();
    const left = safe.left + MARGIN;
    const right = W - safe.right - MARGIN;
    const headerBottom = safe.top + HEADER_H;
    const buttonsY = H - safe.bottom - 16 - BUTTON_H / 2;
    // punteggio, record, righe del minigioco, guadagnati, aura
    const panelH = PANEL_PAD * 2 + ROW_H * (4 + this.extraRows.length) + 12;
    const panelBottom = buttonsY - BUTTON_H / 2 - 16;
    const panelTop = panelBottom - panelH;
    const stageTop = headerBottom + STAGE_GAP;
    const stageH = panelTop - 12 - stageTop;
    const ayoScale = Phaser.Math.Clamp(Math.floor(stageH / AYO.height), 1, 4);
    return { W, H, safe, left, right, headerBottom, buttonsY, panelTop, panelH, stageTop, stageH, ayoScale };
  }

  drawHeader(L, result, firstTime) {
    const g = this.add.graphics();
    g.fillStyle(hex(COLORS.ink));
    g.fillRect(0, 0, L.W, L.headerBottom);
    g.fillStyle(hex(COLORS.slate));
    g.fillRect(0, L.headerBottom, L.W, 2);

    const midY = L.safe.top + HEADER_H / 2;
    pixelText(this, L.left, midY, 'RISULTATI').setOrigin(0, 0.5);
    const total = getPoints();
    const pill = new PointsPill(this, L.right, midY, firstTime ? result.pointsBefore : total);
    if (firstTime && result.earned > 0) {
      this.tweens.addCounter({
        from: result.pointsBefore,
        to: total,
        delay: 500,
        duration: 900,
        onUpdate: (tween) => pill.setPoints(Math.round(tween.getValue())),
        onComplete: () => playSfx('coin'),
      });
    }
  }

  drawStage(L, result, firstTime) {
    const game = getMinigame(result.minigameId);
    const cx = Math.round(L.W / 2);
    const titleY = L.headerBottom + TITLE_Y;
    const room = L.right - L.left;
    const size = textWidth(game.name, TEXT_SIZE.normal) <= room ? TEXT_SIZE.normal : TEXT_SIZE.small;
    pixelText(this, cx, titleY, game.name.toUpperCase(), { size, color: COLORS.mist }).setOrigin(0.5);

    const s = L.ayoScale;
    const feetY = Math.round(L.stageTop + L.stageH - 4);
    this.add.ellipse(cx, feetY - 3 * s, 36 * s, 6 * s, hex(COLORS.slate), 1);
    const ayo = new AyoSprite(this, cx, feetY, getEquipped(), { scale: s, petShadow: [COLORS.slate, 1] }).startIdle();

    if (result.newRecord) {
      const label = pixelText(this, cx, L.headerBottom + RECORD_Y, 'NUOVO RECORD!', { color: COLORS.gold }).setOrigin(0.5);
      this.tweens.add({ targets: label, alpha: 0.35, duration: 380, yoyo: true, repeat: -1 });
      if (firstTime) {
        this.time.delayedCall(350, () => {
          ayo.hop(8);
          playSfx('powerup');
        });
      }
    }
    this.ayo = ayo;

    // salito di livello: "LIVELLO 4!" col colore del livello nuovo (la prima volta compare quando la barra dell'aura ci arriva)
    if (result.levelUp) {
      const y = L.headerBottom + RECORD_Y + (result.newRecord ? LEVEL_UP_GAP : 0);
      const level = levelInfo(result.auraBefore + result.aura).level;
      this.levelUpLabel = pixelText(this, cx, y, `LIVELLO ${level}!`, { color: levelColors(level).color }).setOrigin(0.5);
      this.tweens.add({ targets: this.levelUpLabel, alpha: 0.35, duration: 380, yoyo: true, repeat: -1 });
      if (firstTime) this.levelUpLabel.setVisible(false);
    }
  }

  drawPanel(L, result, game, firstTime) {
    const w = even(L.right - L.left);
    const x0 = Math.round(L.W / 2 - w / 2);
    const g = this.add.graphics();
    g.fillStyle(hex(COLORS.slate));
    g.fillRoundedRect(x0, L.panelTop, w, L.panelH, 8);

    const record = getRecord(game.id);
    const extra = this.extraRows.map(([label, value, color]) => [label, String(value), color ?? COLORS.white]);
    const rows = [
      ['PUNTEGGIO', String(result.score), COLORS.white],
      ['RECORD', String(record), result.newRecord ? COLORS.gold : COLORS.white],
      ...extra,
    ];

    const left = x0 + PANEL_PAD;
    const right = x0 + w - PANEL_PAD;
    let y = L.panelTop + PANEL_PAD + ROW_H / 2;
    rows.forEach(([label, value, color], i) => {
      const scoreRow = i === 0;
      // sotto "PUNTEGGIO", il moltiplicatore della felicità (es. "Felicità ×1.6") col colore dell'umore
      const labelY = scoreRow ? y - 5 : y;
      pixelText(this, left, labelY, label, { size: TEXT_SIZE.small, color: COLORS.mist }).setOrigin(0, 0.5);
      const valueSize = left + (scoreRow ? 112 : 96) + textWidth(value, TEXT_SIZE.normal) <= right ? TEXT_SIZE.normal : TEXT_SIZE.small;
      const text = pixelText(this, right, y + 1, value, { size: valueSize, color }).setOrigin(1, 0.5);
      if (scoreRow) this.drawMultiplier(left, y + 7, result, text, firstTime);
      y += ROW_H;
    });

    // separatore e punti guadagnati
    g.fillStyle(hex(COLORS.ink));
    g.fillRect(left, y - ROW_H / 2 + 4, right - left, 2);
    y += 12;
    pixelText(this, left, y, 'GUADAGNATI', { size: TEXT_SIZE.small, color: COLORS.gold }).setOrigin(0, 0.5);
    const coin = this.add.image(right, y, iconKey('coin')).setScale(2).setOrigin(1, 0.5);
    pixelText(this, right - coin.displayWidth - 8, y + 1, `+${result.earned}`, { color: COLORS.gold }).setOrigin(1, 0.5);

    y += ROW_H;
    this.drawAura(left, right, y, result, firstTime);
  }

  // Riga dei punti aura: "AURA", livello con la barra (la prima volta si riempie e, se serve, passa al
  // livello dopo) e "+25".
  drawAura(left, right, y, result, firstTime) {
    // col colore del livello a cui si arriva
    const after = result.auraBefore + result.aura;
    const color = levelColors(levelInfo(after).level).color;
    const label = pixelText(this, left, y, 'AURA', { size: TEXT_SIZE.small, color }).setOrigin(0, 0.5);
    const gained = pixelText(this, right, y + 1, `+${result.aura}`, { color }).setOrigin(1, 0.5);
    const x = left + label.width + 10;
    const width = right - gained.width - 10 - x;
    const meter = new LevelMeter(this, x, y, width, firstTime ? result.auraBefore : after, { badge: false });
    if (!firstTime || result.aura <= 0) return;

    let level = meter.info.level;
    this.tweens.addCounter({
      from: result.auraBefore,
      to: after,
      delay: 900,
      duration: Phaser.Math.Clamp(result.aura * 12, 500, 1500),
      ease: 'Sine.easeOut',
      onUpdate: (tween) => {
        const info = meter.setAura(Math.round(tween.getValue()));
        if (info.level === level) return;
        level = info.level;
        meter.pop();
        this.levelUpLabel?.setVisible(true);
        this.ayo.hop(8);
        playSfx('powerup');
      },
      onComplete: () => {
        meter.setAura(after);
        // personaggi sbloccati salendo di livello
        this.time.delayedCall(500, () => announceUnlocks(this));
      },
    });
  }

  // "Felicità ×1.6" sotto PUNTEGGIO. La prima volta il punteggio parte da quello di base e sale a quello
  // moltiplicato, con un saltello del moltiplicatore.
  drawMultiplier(x, y, result, scoreText, firstTime) {
    const mult = result.multiplier ?? 1;
    const color = result.mood?.color ?? COLORS.white;
    const tag = pixelText(this, x, y, `Felicità ${formatMultiplier(mult)}`, { size: TEXT_SIZE.small, color }).setOrigin(0, 0.5);
    if (!firstTime || result.score === result.baseScore) return;
    scoreText.setText(String(result.baseScore));
    this.tweens.add({ targets: tag, scale: 1.3, delay: 500, duration: 140, yoyo: true, ease: 'Quad.easeOut' });
    this.tweens.addCounter({
      from: result.baseScore,
      to: result.score,
      delay: 600,
      duration: 700,
      ease: 'Sine.easeOut',
      onUpdate: (tween) => scoreText.setText(String(Math.round(tween.getValue()))),
      onComplete: () => scoreText.setText(String(result.score)),
    });
  }

  drawButtons(L, game) {
    const gap = 12;
    const w = evenDown((L.right - L.left - gap) / 2);
    const y = Math.round(L.buttonsY);
    const cx = L.W / 2;
    const { replayKey } = game;
    const replay = (typeof replayKey === 'function' ? replayKey(this.result.stats ?? {}) : replayKey) ?? game.sceneKey;
    new PixelButton(this, Math.round(cx - gap / 2 - w / 2), y, {
      width: w,
      height: BUTTON_H,
      label: 'Rigioca',
      fontSize: TEXT_SIZE.normal,
      face: COLORS.grass,
      faceLight: COLORS.grassLight,
      textColor: COLORS.ink,
      onClick: () => goTo(this, replay, { minigameId: game.id }),
    });
    new PixelButton(this, Math.round(cx + gap / 2 + w / 2), y, {
      width: w,
      height: BUTTON_H,
      label: 'Home',
      fontSize: TEXT_SIZE.normal,
      onClick: () => goTo(this, 'Home'),
    });
  }
}
