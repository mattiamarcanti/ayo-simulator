import { COLORS } from '../config.js';
import { hex } from '../utils.js';

const DRAG_THRESHOLD = 6; // oltre questi pixel il tocco diventa uno scorrimento
const BAR_WIDTH = 4;

// Riquadro che scorre in verticale trascinando col dito. Il contenuto va aggiunto con add(),
// in coordinate relative all'angolo in alto a sinistra del riquadro.
//
// Attenzione: Phaser non esclude dal tocco gli oggetti nascosti dalla maschera.
// Chi riceve un tocco deve controllare contains(pointer) prima di agire.
export class ScrollArea {
  constructor(scene, x, y, width, height) {
    this.scene = scene;
    this.rect = new Phaser.Geom.Rectangle(x, y, width, height);
    this.scrollY = 0;
    this.contentHeight = 0;
    this.drag = null;

    this.content = scene.add.container(x, y);
    this.maskShape = scene.make.graphics({ add: false });
    this.maskShape.fillStyle(0xffffff);
    this.maskShape.fillRect(x, y, width, height);
    this.content.setMask(this.maskShape.createGeometryMask());

    this.bar = scene.add.graphics();

    scene.input.on('pointerdown', this.onDown, this);
    scene.input.on('pointermove', this.onMove, this);
    scene.input.on('pointerup', this.onUp, this);
    scene.input.on('pointerupoutside', this.onUp, this);
    scene.events.once('shutdown', this.destroy, this);
  }

  add(children) {
    this.content.add(children);
    return this;
  }

  clear() {
    this.content.removeAll(true);
    this.contentHeight = 0;
    this.setScroll(0);
  }

  setContentHeight(height) {
    this.contentHeight = height;
    this.setScroll(this.scrollY);
  }

  contains(pointer) {
    return this.rect.contains(pointer.x, pointer.y);
  }

  maxScroll() {
    return Math.max(0, this.contentHeight - this.rect.height);
  }

  setScroll(value) {
    this.scrollY = Phaser.Math.Clamp(Math.round(value), 0, this.maxScroll());
    this.content.y = this.rect.y - this.scrollY;
    this.drawBar();
  }

  // Scorre il minimo indispensabile perché la fascia [top, top + height] sia visibile.
  scrollIntoView(top, height) {
    if (top < this.scrollY) this.setScroll(top);
    else if (top + height > this.scrollY + this.rect.height) this.setScroll(top + height - this.rect.height);
  }

  drawBar() {
    this.bar.clear();
    const max = this.maxScroll();
    if (max <= 0) return;
    const { x, y, width, height } = this.rect;
    const thumbH = Math.max(16, Math.round((height * height) / this.contentHeight));
    const thumbY = y + Math.round(((height - thumbH) * this.scrollY) / max);
    const barX = x + width + 6;
    this.bar.fillStyle(hex(COLORS.slate));
    this.bar.fillRect(barX, y, BAR_WIDTH, height);
    this.bar.fillStyle(hex(COLORS.mist));
    this.bar.fillRect(barX, thumbY, BAR_WIDTH, thumbH);
  }

  onDown(pointer) {
    if (!this.contains(pointer)) return;
    this.drag = { startY: pointer.y, startScroll: this.scrollY, moved: false };
  }

  onMove(pointer) {
    if (!this.drag || !pointer.isDown) return;
    const dy = pointer.y - this.drag.startY;
    if (!this.drag.moved) {
      if (Math.abs(dy) < DRAG_THRESHOLD) return;
      this.drag.moved = true;
      // è uno scorrimento, non un tocco: annulla i pulsanti premuti
      for (const child of this.content.list) child.setPressed?.(false);
    }
    this.setScroll(this.drag.startScroll - dy);
  }

  onUp() {
    this.drag = null;
  }

  destroy() {
    const input = this.scene.input;
    input.off('pointerdown', this.onDown, this);
    input.off('pointermove', this.onMove, this);
    input.off('pointerup', this.onUp, this);
    input.off('pointerupoutside', this.onUp, this);
    this.maskShape.destroy();
  }
}
