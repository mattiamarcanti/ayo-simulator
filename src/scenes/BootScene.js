import { BODY_PARTS, COLORS, GAME_TITLE, TEXT_SIZE, bodyTextureKey } from '../config.js';
import { imagePathsOf, initCatalog, itemTextureKey } from '../catalog.js';
import { armsSourceKey, bodySourceKey, faceSourceKey, initCharacters } from '../characters.js';
import { initCloud, needsName, syncAtStart } from '../cloud/cloud.js';
import { refreshPush } from '../cloud/push.js';
import { MINIGAMES } from '../minigames/registry.js';
import { loadSave, requestPersistentStorage } from '../save.js';
import { registerIcons } from '../ui/icons.js';
import { pixelText } from '../ui/text.js';
import { hex } from '../utils.js';

// Carica dati e immagini mostrando una barra di avanzamento, poi passa alla Home.
// L'audio su iOS viene sbloccato da Phaser al primo tocco.
export class BootScene extends Phaser.Scene {
  constructor() {
    super('Boot');
  }

  preload() {
    this.createProgressBar();

    this.load.on('loaderror', (file) => console.error(`Impossibile caricare ${file.src}`));

    this.load.json('items', 'data/items.json');
    this.load.json('quotes', 'data/quotes.json');
    this.load.json('characters', 'data/characters.json');
    for (const [part, path] of Object.entries(BODY_PARTS)) {
      this.load.image(bodyTextureKey(part), path);
    }

    // Le immagini degli oggetti si conoscono solo dopo aver letto il catalogo.
    this.load.on('filecomplete-json-items', (key, type, data) => {
      const images = new Set((Array.isArray(data) ? data : []).flatMap(imagePathsOf));
      for (const image of images) this.load.image(itemTextureKey(image), image);
    });
    // e le facce dei personaggi dopo aver letto il loro catalogo
    this.load.on('filecomplete-json-characters', (key, type, data) => {
      for (const c of Array.isArray(data) ? data : []) {
        if (typeof c?.id === 'string' && typeof c.face === 'string') this.load.image(faceSourceKey(c.id), c.face);
        // braccia e corpo (più personaggi possono avere gli stessi: si caricano una volta sola)
        if (typeof c?.arms === 'string' && !this.textures.exists(armsSourceKey(c.arms))) {
          this.load.image(armsSourceKey(c.arms), c.arms);
        }
        for (const path of [c?.torso, c?.legs]) {
          if (typeof path === 'string' && !this.textures.exists(bodySourceKey(path))) {
            this.load.image(bodySourceKey(path), path);
          }
        }
      }
    });
  }

  createProgressBar() {
    const { width, height } = this.scale;
    const barW = Math.min(240, width - 64);
    const barH = 16;
    const x = Math.round((width - barW) / 2);
    const y = Math.round(height / 2);

    pixelText(this, Math.round(width / 2), y - 24, GAME_TITLE, { size: TEXT_SIZE.normal })
      .setOrigin(0.5, 1);

    const bar = this.add.graphics();
    const draw = (progress) => {
      bar.clear();
      bar.fillStyle(hex(COLORS.slate));
      bar.fillRect(x, y, barW, barH);
      bar.fillStyle(hex(COLORS.gold));
      bar.fillRect(x + 2, y + 2, Math.round((barW - 4) * progress), barH - 4);
    };
    draw(0);
    this.load.on('progress', draw);
  }

  create() {
    initCatalog(this.cache.json.get('items'));
    initCharacters(this.cache.json.get('characters'));
    loadSave(); // dopo il catalogo: serve per validare gli oggetti salvati
    requestPersistentStorage();
    initCloud(MINIGAMES); // dopo il salvataggio: il database online ne riceve una copia

    const quotes = this.cache.json.get('quotes');
    this.registry.set('quotes', Array.isArray(quotes) && quotes.length ? quotes : ['Ciao!']);

    registerIcons(this);
    // se si è giocato su un altro dispositivo, prima si prendono quei progressi (al massimo qualche secondo);
    // al primo avvio col gioco online si sceglie il nome
    syncAtStart().then(() => {
      this.scene.start(needsName() ? 'Welcome' : 'Home');
      refreshPush(); // in sottofondo
    });
  }
}
