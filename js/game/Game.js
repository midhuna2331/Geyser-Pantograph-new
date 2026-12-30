import { Player } from './Player.js';
import { Shard, Drone, Particle } from './Entities.js';
import { Environment } from './Environment.js';
import { PantographRig } from './Pantograph.js';
import { circleIntersects, distance, randomRange } from '../utils/math.js';

const STORAGE_KEY = 'aether_drift_high_score';
const PROGRESS_KEY = 'geyser_pantograph_progress_v1';

export const GameState = {
  MENU: 'menu',
  PLAYING: 'playing',
  PAUSED: 'paused',
  GAME_OVER: 'gameover',
  VICTORY: 'victory',
};

export class Game {
  constructor({ width, height, input, audio, ui }) {
    this.bounds = { width, height };
    this.input = input;
    this.audio = audio;
    this.ui = ui;

    this.state = GameState.MENU;
    this.score = 0;
    this.level = 1;
    this.highScore = this.loadHighScore();
    this.progress = this.loadProgress();
    this.elapsed = 0;
    this.timeLeft = 60;
    this.combo = 0;
    this.multiplier = 1;
    this.floatingTexts = [];
    this.guideStep = 0; // 0: move stylus, 1: trace nodes, 2: adjust scale, 3: done

    this.player = new Player(width / 2, height / 2);
    this.environment = new Environment(width, height);
    this.pantograph = new PantographRig({
      width,
      height,
      onNodeValidated: () => {
        if (this.state === GameState.PLAYING) {
          this.score += 5;
          if (this.level === 1 && this.guideStep === 0) {
            this.guideStep = 1;
          }
          this.audio.playCollect();
          this.syncUI();
        }
      },
      onBlueprintComplete: (_bp, accuracy) => {
        if (this.state !== GameState.PLAYING) return;
        const minAcc = this.level >= 4 ? 75 : this.level === 3 ? 68 : 60;
        const cleanPass = accuracy >= minAcc;
        if (cleanPass) {
          this.combo += 1;
          this.multiplier = Math.min(5, 1 + Math.floor(this.combo / 2));
          const speedBonus = Math.round(this.timeLeft * 2);
          const bonus = Math.round((40 + accuracy * 0.6) * this.multiplier) + speedBonus;
          const timeExt = Math.round(8 + (accuracy / 100) * 6);
          this.score += bonus;
          this.lastBreakdown = {
            accuracy,
            speedBonus,
            multiplier: this.multiplier,
            stars: accuracy >= 90 ? 3 : accuracy >= 78 ? 2 : 1,
          };
          this.timeLeft = Math.min(99, this.timeLeft + timeExt);
          this.addFloatingText(
            `+${bonus}  +${timeExt}s  ${this.multiplier}×`,
            '#34d399'
          );
          if (this.level === 1 && this.guideStep < 2) {
            this.guideStep = 2;
          }
          if (this.level >= 5) {
            this.emitBurst(this.bounds.width * 0.5, this.bounds.height * 0.45, '#fbbf24', 36);
            this.emitBurst(this.bounds.width * 0.5, this.bounds.height * 0.45, '#2dd4bf', 36);
            this.state = GameState.VICTORY;
          }
          const earnedStars = accuracy >= 90 ? 3 : accuracy >= 78 ? 2 : 1;
          this.recordLevelCompletion(this.level, earnedStars, this.score);
          this.audio.playLevelUp();
        } else {
          if (this.combo > 0) {
            this.addFloatingText('COMBO RESET', '#fb7185');
          }
          this.combo = 0;
          this.multiplier = 1;
          this.score += 15;
          this.audio.playCollect();
        }

        if (this.score > this.highScore) {
          this.highScore = this.score;
          this.saveHighScore();
        }
        this.syncUI();
      },
      onHazardHit: () => {
        if (this.state !== GameState.PLAYING) return;
        if (this.combo > 0) {
          this.addFloatingText('ERUPTION · COMBO RESET', '#fb7185');
        } else {
          this.addFloatingText('PRESSURE SURGE!', '#fb923c');
        }
        this.combo = 0;
        this.multiplier = 1;
        this.audio.playHit();
        this.syncUI();
      },
    });
    this.shards = [];
    this.drones = [];
    this.particles = [];

    this.syncUI();
  }

  loadProgress() {
    const fallback = { unlockedLevel: 1, stars: {}, bestScores: {} };
    try {
      const raw = JSON.parse(localStorage.getItem(PROGRESS_KEY));
      if (!raw || typeof raw !== 'object') return fallback;
      return {
        unlockedLevel: Math.min(5, Math.max(1, Number(raw.unlockedLevel) || 1)),
        stars: raw.stars && typeof raw.stars === 'object' ? raw.stars : {},
        bestScores: raw.bestScores && typeof raw.bestScores === 'object' ? raw.bestScores : {},
      };
    } catch {
      return fallback;
    }
  }

  saveProgress() {
    try {
      localStorage.setItem(PROGRESS_KEY, JSON.stringify(this.progress));
    } catch {
      // Ignore storage errors
    }
  }

  recordLevelCompletion(level, earnedStars, score) {
    const key = String(level);
    this.progress.stars[key] = Math.max(this.progress.stars[key] || 0, earnedStars);
    this.progress.bestScores[key] = Math.max(this.progress.bestScores[key] || 0, score);
    if (level < 5) {
      this.progress.unlockedLevel = Math.max(this.progress.unlockedLevel, level + 1);
    }
    this.saveProgress();
  }

  loadHighScore() {
    try {
      const saved = Number(localStorage.getItem(STORAGE_KEY));
      return Number.isFinite(saved) && saved > 0 ? saved : 0;
    } catch {
      return 0;
    }
  }

  saveHighScore() {
    try {
      localStorage.setItem(STORAGE_KEY, String(this.highScore));
    } catch {
      // Ignore storage errors (private browsing / restricted storage)
    }
  }

  createStarfield(count) {
    return Array.from({ length: count }, () => ({
      x: randomRange(0, this.bounds.width),
      y: randomRange(0, this.bounds.height),
      r: randomRange(0.8, 2.2),
      alpha: randomRange(0.18, 0.65),
    }));
  }

  startNewGame(startLevel = 1) {
    this.audio.unlock();
    this.state = GameState.PLAYING;
    this.score = 0;
    this.level = Math.max(1, Number(startLevel) || 1);
    this.elapsed = 0;
    this.timeLeft = this.level >= 4 ? 42 : this.level === 3 ? 48 : this.level === 2 ? 55 : 60;
    this.combo = 0;
    this.multiplier = 1;
    this.floatingTexts = [];
    this.guideStep = 0; // 0: move stylus, 1: trace nodes, 2: adjust scale, 3: done

    this.player.reset(this.bounds.width / 2, this.bounds.height / 2);
    this.pantograph.setBlueprint(this.level);
    this.pantograph.setHazardsEnabled(this.level >= 2, this.level);
    this.shards = [];
    this.drones = [];
    this.particles = [];

    this.spawnShard();
    this.spawnShard();
    // Level 1 is a peaceful guided beginner stage with no hazard drones
    const droneCount = this.level === 1 ? 0 : Math.min(5, this.level);
    for (let i = 0; i < droneCount; i++) {
      this.spawnDrone();
    }
    this.guideStep = this.level === 1 ? 0 : 3;

    this.syncUI();
  }

  onGuideScaleAdjusted() {
    if (this.level === 1 && this.guideStep === 2) {
      this.guideStep = 3;
      this.addFloatingText('GUIDE COMPLETE · +50', '#2dd4bf');
      this.score += 50;
      this.audio.playLevelUp();
      this.syncUI();
    }
  }

  returnToMenu() {
    this.state = GameState.MENU;
    this.syncUI();
  }

  setLightningEnabled(enabled) {
    this.environment.lightningEnabled = Boolean(enabled);
  }

  resetHighScore() {
    this.highScore = 0;
    this.saveHighScore();
    this.syncUI();
  }

  togglePause() {
    if (this.state === GameState.PLAYING) {
      this.state = GameState.PAUSED;
      this.syncUI();
    } else if (this.state === GameState.PAUSED) {
      this.state = GameState.PLAYING;
      this.syncUI();
    }
  }

  spawnShard() {
    const pad = 42;
    let x = this.bounds.width / 2;
    let y = this.bounds.height / 2;

    for (let i = 0; i < 20; i++) {
      x = randomRange(pad, this.bounds.width - pad);
      y = randomRange(pad, this.bounds.height - pad);
      if (distance(x, y, this.player.x, this.player.y) > 90) break;
    }

    this.shards.push(new Shard(x, y));
  }

  spawnDrone() {
    const pad = 40;
    let x = pad;
    let y = pad;

    for (let i = 0; i < 24; i++) {
      x = randomRange(pad, this.bounds.width - pad);
      y = randomRange(pad, this.bounds.height - pad);
      if (distance(x, y, this.player.x, this.player.y) > 170) break;
    }

    const baseSpeed = 105 + this.level * 18;
    const angle = randomRange(0, Math.PI * 2);
    this.drones.push(
      new Drone(
        x,
        y,
        Math.cos(angle) * baseSpeed,
        Math.sin(angle) * baseSpeed,
        randomRange(12, 16)
      )
    );
  }

  emitBurst(x, y, color, count = 14) {
    for (let i = 0; i < count; i++) {
      this.particles.push(new Particle(x, y, color));
    }
  }

  addFloatingText(text, color = '#34d399') {
    this.floatingTexts.push({
      text,
      color,
      x: this.bounds.width * 0.64,
      y: this.bounds.height * 0.34,
      vy: -36,
      life: 1.5,
      maxLife: 1.5,
    });
  }

  update(dt) {
    this.environment.update(dt);
    this.pantograph.update(dt);

    if (this.input.consumePress('KeyM')) {
      const muted = this.audio.toggleMute();
      this.ui.setMuted(muted);
    }

    if (this.input.consumePress('KeyP')) {
      this.togglePause();
    }

    if (this.state !== GameState.PLAYING) {
      this.input.clearFrame();
      return;
    }

    this.elapsed += dt;
    this.timeLeft = Math.max(0, this.timeLeft - dt);
    if (this.timeLeft <= 0) {
      this.audio.playHit();
      this.state = GameState.GAME_OVER;
      this.syncUI();
      this.input.clearFrame();
      return;
    }

    for (const ft of this.floatingTexts) {
      ft.y += ft.vy * dt;
      ft.life -= dt;
    }
    this.floatingTexts = this.floatingTexts.filter((ft) => ft.life > 0);

    const move = this.input.getMovementVector();
    const precision = this.input.isDown('ShiftLeft') || this.input.isDown('ShiftRight');

    if (this.input.consumePress('KeyR')) {
      this.pantograph.resetStylus();
    }
    if (this.input.consumePress('KeyC')) {
      this.pantograph.clearDrawings();
    }

    // Keyboard-assisted pantograph stylus movement when dragging isn't active
    if (!this.pantograph.isDrawing && (move.x !== 0 || move.y !== 0)) {
      this.pantograph.moveByKeyboard(dt, move, precision);
    }

    if (this.input.consumePress('Space')) {
      if (this.player.tryDash(move.x, move.y)) {
        this.audio.playDash();
        this.emitBurst(this.player.x, this.player.y, '#34d399', 8);
      }
    }

    this.player.update(dt, move, this.bounds);

    for (const shard of this.shards) {
      shard.update(dt);
    }

    for (const drone of this.drones) {
      drone.update(dt, this.bounds);
    }

    for (const particle of this.particles) {
      particle.update(dt);
    }
    this.particles = this.particles.filter((p) => p.life > 0);

    // Collect shards
    for (let i = this.shards.length - 1; i >= 0; i--) {
      const shard = this.shards[i];
      if (circleIntersects(this.player, shard)) {
        this.shards.splice(i, 1);
        this.score += 10;
        this.audio.playCollect();
        this.emitBurst(shard.x, shard.y, '#34d399', 14);

        if (this.score > this.highScore) {
          this.highScore = this.score;
          this.saveHighScore();
        }

        const nextLevel = 1 + Math.floor(this.score / 50);
        if (nextLevel > this.level) {
          this.level = nextLevel;
          if (this.level >= 5) {
            this.emitBurst(this.bounds.width * 0.5, this.bounds.height * 0.45, '#fbbf24', 36);
            this.emitBurst(this.bounds.width * 0.5, this.bounds.height * 0.45, '#2dd4bf', 36);
            this.state = GameState.VICTORY;
          }
          const earnedStars = accuracy >= 90 ? 3 : accuracy >= 78 ? 2 : 1;
          this.recordLevelCompletion(this.level, earnedStars, this.score);
          this.audio.playLevelUp();
          this.spawnDrone();
        }

        this.spawnShard();
        this.syncUI();
      }
    }

    // Check drone collisions
    for (const drone of this.drones) {
      if (circleIntersects(this.player, drone)) {
        this.audio.playHit();
        this.emitBurst(this.player.x, this.player.y, '#fb7185', 26);
        this.state = GameState.GAME_OVER;
        this.syncUI();
        break;
      }
    }

    this.input.clearFrame();
  }

  renderBackground(ctx, width, height) {
    ctx.fillStyle = '#050811';
    ctx.fillRect(0, 0, width, height);

    // Subtle grid
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.05)';
    ctx.lineWidth = 1;
    const step = 48;

    ctx.beginPath();
    for (let x = step; x < width; x += step) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, height);
    }
    for (let y = step; y < height; y += step) {
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
    }
    ctx.stroke();

    // Starfield
    for (const star of this.stars) {
      ctx.fillStyle = `rgba(226, 232, 240, ${star.alpha})`;
      ctx.beginPath();
      ctx.arc(star.x, star.y, star.r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  render(ctx, width, height) {
    this.environment.render(ctx, width, height);
    this.pantograph.render(ctx);

    for (const shard of this.shards) {
      shard.render(ctx);
    }

    for (const drone of this.drones) {
      drone.render(ctx);
    }

    if (this.state !== GameState.GAME_OVER) {
      this.player.render(ctx);
    }

    for (const particle of this.particles) {
      particle.render(ctx);
    }

    for (const ft of this.floatingTexts) {
      const alpha = Math.max(0, Math.min(1, ft.life / ft.maxLife));
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = '800 18px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = ft.color;
      ctx.shadowColor = ft.color;
      ctx.shadowBlur = 12;
      ctx.fillText(ft.text, ft.x, ft.y);
      ctx.restore();
    }

    // Gentle guided banner on peaceful Level 1
    if (this.state === GameState.PLAYING && this.level === 1 && this.guideStep < 3) {
      const messages = [
        'STEP 1/3 · Drag or use WASD on the Miniature Blueprint to hit a glowing node',
        'STEP 2/3 · Trace all nodes cleanly to earn bonus score & +time extensions',
        'STEP 3/3 · Try adjusting the Scale slider (top-right) to enlarge the wall path!',
      ];
      ctx.save();
      ctx.fillStyle = 'rgba(10, 22, 38, 0.88)';
      ctx.strokeStyle = '#2dd4bf';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.roundRect(width * 0.5 - 265, 16, 530, 32, 8);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#e0f2fe';
      ctx.font = '600 12px Inter, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(messages[this.guideStep], width * 0.5, 36);
      ctx.restore();
    }
  }

  syncUI() {
    this.ui.updateStats({
      score: this.score,
      highScore: this.highScore,
      level: this.level,
      timeLeft: this.timeLeft,
      combo: this.combo,
      multiplier: this.multiplier,
      nodesDone: this.pantograph.validatedNodes.size,
      nodesTotal: this.pantograph.blueprintData.nodes.length,
      rigStatus: this.pantograph.offPathWarning
        ? 'OFF-PATH'
        : this.pantograph.autoTrace
          ? 'AUTO'
          : this.pantograph.isDrawing
            ? 'TRACING'
            : 'READY',
      breakdown: this.lastBreakdown || null,
    });
    this.ui.setState(this.state);
  }
}
