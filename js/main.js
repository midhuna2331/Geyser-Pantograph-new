import { GameEngine } from './engine/GameEngine.js';
import { InputManager } from './engine/InputManager.js';
import { AudioManager } from './engine/AudioManager.js';
import { Game, GameState } from './game/Game.js';

const CANVAS_WIDTH = 960;
const CANVAS_HEIGHT = 540;

const canvas = document.getElementById('game-canvas');
const scoreEl = document.getElementById('score');
const highScoreEl = document.getElementById('high-score');
const levelEl = document.getElementById('level');
const timerEl = document.getElementById('timer');
const comboEl = document.getElementById('combo');
const progressEl = document.getElementById('progress');
const rigStatusEl = document.getElementById('rig-status');
const finalScoreEl = document.getElementById('final-score');
const finalBestEl = document.getElementById('final-best');
const victoryScoreEl = document.getElementById('victory-score');
const victoryBestEl = document.getElementById('victory-best');
const victoryBreakdownEl = document.getElementById('victory-breakdown');

const overlays = {
  menu: document.getElementById('menu-overlay'),
  levels: document.getElementById('levels-overlay'),
  settings: document.getElementById('settings-overlay'),
  exit: document.getElementById('exit-overlay'),
  paused: document.getElementById('pause-overlay'),
  gameover: document.getElementById('gameover-overlay'),
  victory: document.getElementById('victory-overlay'),
};

const playBtn = document.getElementById('play-btn');
const levelsBtn = document.getElementById('levels-btn');
const settingsBtn = document.getElementById('settings-btn');
const exitBtn = document.getElementById('exit-btn');

const levelsBackBtn = document.getElementById('levels-back-btn');
const settingsBackBtn = document.getElementById('settings-back-btn');
const exitBackBtn = document.getElementById('exit-back-btn');

const pauseBtn = document.getElementById('pause-btn');
const resumeBtn = document.getElementById('resume-btn');
const restartPauseBtn = document.getElementById('restart-pause-btn');
const menuPauseBtn = document.getElementById('menu-pause-btn');
const restartBtn = document.getElementById('restart-btn');
const menuGameOverBtn = document.getElementById('menu-gameover-btn');
const playAgainVictoryBtn = document.getElementById('play-again-victory-btn');
const nextLevelBtn = document.getElementById('next-level-btn');
const menuVictoryBtn = document.getElementById('menu-victory-btn');

const muteBtn = document.getElementById('mute-btn');
const muteIcon = document.getElementById('mute-icon');
const scaleSlider = document.getElementById('scale-slider');
const scaleReadout = document.getElementById('scale-readout');
const autoTraceBtn = document.getElementById('autotrace-btn');
const clearWallBtn = document.getElementById('clear-wall-btn');
const settingSfx = document.getElementById('setting-sfx');
const settingLightning = document.getElementById('setting-lightning');
const resetScoreBtn = document.getElementById('reset-score-btn');

function showOverlay(name) {
  Object.entries(overlays).forEach(([key, el]) => {
    el.classList.toggle('visible', key === name);
  });
}

const ui = {
  updateStats({
    score,
    highScore,
    level,
    timeLeft = 60,
    combo = 0,
    multiplier = 1,
    nodesDone = 0,
    nodesTotal = 4,
    rigStatus = 'AUTO',
    breakdown = null,
  }) {
    scoreEl.textContent = String(score);
    highScoreEl.textContent = String(highScore);
    levelEl.textContent = String(level);
    const secs = Math.max(0, Math.ceil(timeLeft));
    timerEl.textContent = `${secs}s`;
    timerEl.classList.toggle('timer-low', secs <= 10);
    comboEl.textContent = combo > 0 ? `${multiplier}× (${combo})` : '1×';
    if (progressEl) progressEl.textContent = `${nodesDone}/${nodesTotal}`;
    if (rigStatusEl) {
      rigStatusEl.textContent = rigStatus;
      rigStatusEl.style.color = rigStatus === 'OFF-PATH' ? 'var(--danger)' : 'var(--accent)';
    }
    finalScoreEl.textContent = String(score);
    finalBestEl.textContent = String(highScore);
    victoryScoreEl.textContent = String(score);
    victoryBestEl.textContent = String(highScore);
    if (victoryBreakdownEl && breakdown) {
      const starsStr = '★'.repeat(breakdown.stars) + '☆'.repeat(3 - breakdown.stars);
      victoryBreakdownEl.textContent = `${starsStr}  ·  Accuracy ${breakdown.accuracy}%  ·  Speed Bonus +${breakdown.speedBonus}  ·  Peak ${breakdown.multiplier}×`;
    }
  },
  setState(state) {
    if (state === GameState.MENU) showOverlay('menu');
    else if (state === GameState.PAUSED) showOverlay('paused');
    else if (state === GameState.GAME_OVER) showOverlay('gameover');
    else if (state === GameState.VICTORY) showOverlay('victory');
    else showOverlay(null);

    pauseBtn.textContent = state === GameState.PAUSED ? 'Resume' : 'Pause';
    pauseBtn.disabled =
      state === GameState.MENU ||
      state === GameState.GAME_OVER ||
      state === GameState.VICTORY;
  },
  setMuted(muted) {
    muteIcon.textContent = muted ? 'SFX: Off' : 'SFX: On';
    settingSfx.checked = !muted;
  },
};

const input = new InputManager();
const audio = new AudioManager();
const engine = new GameEngine(canvas, { width: CANVAS_WIDTH, height: CANVAS_HEIGHT });
const game = new Game({
  width: CANVAS_WIDTH,
  height: CANVAS_HEIGHT,
  input,
  audio,
  ui,
});

engine.setScene(game);
engine.start();

function refreshLevelCards() {
  const { unlockedLevel = 1, stars = {} } = game.progress || {};
  document.querySelectorAll('.level-card').forEach((card) => {
    const lvl = Number(card.dataset.level) || 1;
    const unlocked = lvl <= unlockedLevel;
    card.disabled = !unlocked;
    const starEl = card.querySelector('.level-stars');
    if (starEl) {
      const earned = Math.min(3, Math.max(0, Number(stars[String(lvl)]) || 0));
      starEl.textContent = unlocked
        ? '★'.repeat(earned) + '☆'.repeat(3 - earned)
        : 'LOCKED';
    }
  });
}

// Main Menu navigation
playBtn.addEventListener('click', () => game.startNewGame(1));
levelsBtn.addEventListener('click', () => {
  refreshLevelCards();
  showOverlay('levels');
});
settingsBtn.addEventListener('click', () => showOverlay('settings'));
exitBtn.addEventListener('click', () => showOverlay('exit'));

levelsBackBtn.addEventListener('click', () => showOverlay('menu'));
settingsBackBtn.addEventListener('click', () => showOverlay('menu'));
exitBackBtn.addEventListener('click', () => showOverlay('menu'));

// Level selection cards
document.querySelectorAll('.level-card').forEach((card) => {
  card.addEventListener('click', () => {
    const selectedLevel = Number(card.dataset.level) || 1;
    game.startNewGame(selectedLevel);
  });
});

// Settings controls
settingSfx.addEventListener('change', () => {
  audio.unlock();
  const muted = !settingSfx.checked;
  audio.muted = muted;
  ui.setMuted(muted);
});

settingLightning.addEventListener('change', () => {
  game.setLightningEnabled(settingLightning.checked);
});

resetScoreBtn.addEventListener('click', () => {
  game.resetHighScore();
});

// In-game controls
restartBtn.addEventListener('click', () => game.startNewGame(1));
restartPauseBtn.addEventListener('click', () => game.startNewGame(game.level));
menuPauseBtn.addEventListener('click', () => game.returnToMenu());
menuGameOverBtn.addEventListener('click', () => game.returnToMenu());
nextLevelBtn.addEventListener('click', () => {
  const nextLvl = game.level < 5 ? game.level + 1 : 1;
  game.startNewGame(nextLvl);
});
playAgainVictoryBtn.addEventListener('click', () => game.startNewGame(game.level));
menuVictoryBtn.addEventListener('click', () => game.returnToMenu());
resumeBtn.addEventListener('click', () => game.togglePause());
pauseBtn.addEventListener('click', () => game.togglePause());
muteBtn.addEventListener('click', () => {
  audio.unlock();
  ui.setMuted(audio.toggleMute());
});

// Pantograph rig controls
scaleSlider.addEventListener('input', () => {
  const val = Number(scaleSlider.value);
  game.pantograph.setScale(val);
  scaleReadout.textContent = `${val.toFixed(1)}×`;
  game.onGuideScaleAdjusted();
});

autoTraceBtn.addEventListener('click', () => {
  const next = !game.pantograph.autoTrace;
  game.pantograph.setAutoTrace(next);
  autoTraceBtn.textContent = next ? 'Auto: On' : 'Auto: Off';
});

clearWallBtn.addEventListener('click', () => {
  game.pantograph.clearDrawings();
});

// Pointer/touch tracing on the miniature blueprint tablet
function toCanvasCoords(event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: ((event.clientX - rect.left) / rect.width) * CANVAS_WIDTH,
    y: ((event.clientY - rect.top) / rect.height) * CANVAS_HEIGHT,
  };
}

canvas.addEventListener('pointerdown', (event) => {
  const pt = toCanvasCoords(event);
  if (game.pantograph.isInsideBlueprint(pt.x, pt.y)) {
    game.pantograph.startStroke(pt.x, pt.y);
    autoTraceBtn.textContent = 'Auto: Off';
    canvas.setPointerCapture(event.pointerId);
  }
});

canvas.addEventListener('pointermove', (event) => {
  const pt = toCanvasCoords(event);
  const inside = game.pantograph.isInsideBlueprint(pt.x, pt.y);
  game.pantograph.isHovered = inside;
  canvas.style.cursor = game.pantograph.isDrawing
    ? 'grabbing'
    : inside
      ? 'crosshair'
      : 'default';

  if (!game.pantograph.isDrawing) return;
  game.pantograph.moveStylus(pt.x, pt.y);
});

canvas.addEventListener('pointerleave', () => {
  game.pantograph.isHovered = false;
  if (!game.pantograph.isDrawing) canvas.style.cursor = 'default';
});

canvas.addEventListener('pointerup', () => {
  game.pantograph.endStroke();
  canvas.style.cursor = game.pantograph.isHovered ? 'crosshair' : 'default';
});
canvas.addEventListener('pointercancel', () => {
  game.pantograph.endStroke();
  canvas.style.cursor = 'default';
});
