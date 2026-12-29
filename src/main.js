import { PHASER_CONFIG, FONT_FAMILY } from './config.js';
import { BootScene } from './scenes/BootScene.js';
import { HomeScene } from './scenes/HomeScene.js';
import { MinigamesScene } from './scenes/MinigamesScene.js';
import { LeaderboardScene } from './scenes/LeaderboardScene.js';
import { ShopScene } from './scenes/ShopScene.js';
import { WardrobeScene } from './scenes/WardrobeScene.js';
import { CharactersScene } from './scenes/CharactersScene.js';
import { ResultsScene } from './scenes/ResultsScene.js';
import { HandshakeScene } from './scenes/HandshakeScene.js';
import { SettingsScene } from './scenes/SettingsScene.js';
import { WelcomeScene } from './scenes/WelcomeScene.js';
import { MINIGAMES } from './minigames/registry.js';
import { unlockAudio } from './audio/sfx.js';
import { loadLanguage, rememberForNotifications, savedLanguage, tr } from './i18n.js';
import { setupServiceWorker } from './pwa.js';

// iOS ignora user-scalable=no: blocchiamo a mano pinch e zoom col doppio tap.
function blockBrowserGestures() {
  const prevent = (event) => event.preventDefault();
  document.addEventListener('gesturestart', prevent, { passive: false });
  document.addEventListener('dblclick', prevent, { passive: false });
  document.addEventListener('touchmove', (event) => {
    if (event.touches.length > 1) event.preventDefault();
  }, { passive: false });
}

// I testi di Phaser vengono disegnati subito: il font deve essere pronto prima.
async function loadFonts() {
  if (!document.fonts?.load) return;
  const timeout = new Promise((resolve) => setTimeout(resolve, 3000));
  try {
    await Promise.race([document.fonts.load(`16px "${FONT_FAMILY}"`), timeout]);
  } catch (error) {
    console.warn('Font non caricato, uso quello di riserva', error);
  }
}

// Lingua scelta nelle Impostazioni, prima di qualunque scritta. Traduce anche i messaggi di index.html.
async function setupLanguage() {
  await loadLanguage(savedLanguage());
  rememberForNotifications();
  document.addEventListener('ayo-language', translatePage);
  translatePage();
}

function translatePage() {
  const boot = document.getElementById('boot-msg');
  if (boot) boot.textContent = tr('Caricamento…');
  document.getElementById('rotate-msg').innerText = tr('Gira il telefono\nin verticale');
}

// iOS fa partire l'audio solo dentro un tocco dell'utente.
function setupAudioUnlock() {
  for (const type of ['pointerdown', 'touchend', 'keydown']) {
    document.addEventListener(type, unlockAudio, { passive: true });
  }
}

async function start() {
  blockBrowserGestures();
  setupAudioUnlock();
  setupServiceWorker();
  await Promise.all([loadFonts(), setupLanguage()]);

  const game = new Phaser.Game({
    ...PHASER_CONFIG,
    scene: [BootScene, WelcomeScene, HomeScene, LeaderboardScene, MinigamesScene, ShopScene, WardrobeScene, CharactersScene, SettingsScene, ResultsScene, HandshakeScene, ...MINIGAMES.flatMap((minigame) => minigame.scenes ?? [minigame.scene])],
  });

  document.getElementById('boot-msg')?.remove();

  if (['localhost', '127.0.0.1'].includes(location.hostname)) {
    window.game = game;
  }
}

start();
