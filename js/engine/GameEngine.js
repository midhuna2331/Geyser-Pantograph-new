/**
 * Reusable HTML5 Canvas loop with DPI scaling and clamped delta-time.
 */
export class GameEngine {
  constructor(canvas, { width = 960, height = 540, maxDelta = 0.05 } = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.width = width;
    this.height = height;
    this.maxDelta = maxDelta;

    this.rafId = null;
    this.lastTime = 0;
    this.running = false;
    this.scene = null;

    this.handleResize = this.handleResize.bind(this);
    this.loop = this.loop.bind(this);

    this.handleResize();
    window.addEventListener('resize', this.handleResize);
  }

  setScene(scene) {
    this.scene = scene;
  }

  handleResize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.round(this.width * dpr);
    this.canvas.height = Math.round(this.height * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  start() {
    if (this.running) return;
    this.running = true;
    this.lastTime = performance.now();
    this.rafId = requestAnimationFrame(this.loop);
  }

  stop() {
    this.running = false;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  destroy() {
    this.stop();
    window.removeEventListener('resize', this.handleResize);
  }

  loop(now) {
    if (!this.running) return;

    const rawDelta = (now - this.lastTime) / 1000;
    const dt = Math.min(Math.max(rawDelta, 0), this.maxDelta);
    this.lastTime = now;

    if (this.scene) {
      this.scene.update(dt);
      this.scene.render(this.ctx, this.width, this.height);
    }

    this.rafId = requestAnimationFrame(this.loop);
  }
}
