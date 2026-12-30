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
const finalScoreEl = document.getElementById('final-score');
const finalBestEl = document.getElementById('final-best');

const overlays = {
  menu: document.getElementById('menu-overlay'),
  levels: document.getElementById('levels-overlay'),
  settings: document.getElementById('settings-overlay'),
  exit: document.getElementById('exit-overlay'),
  paused: document.getElementById('pause-overlay'),
  gameover: document.getElementById('gameover-overlay'),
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

const muteBtn = document.getElementById('mute-btn');
const muteIcon = document.getElementById('mute-icon');
const settingSfx = document.getElementById('setting-sfx');
const settingLightning = document.getElementById('setting-lightning');
const resetScoreBtn = document.getElementById('reset-score-btn');

function showOverlay(name) {
  Object.entries(overlays).forEach(([key, el]) => {
    el.classList.toggle('visible', key === name);
  });
}

const ui = {
  updateStats({ score, highScore, level }) {
    scoreEl.textContent = String(score);
    highScoreEl.textContent = String(highScore);
    levelEl.textContent = String(level);
    finalScoreEl.textContent = String(score);
    finalBestEl.textContent = String(highScore);
  },
  setState(state) {
    if (state === GameState.MENU) showOverlay('menu');
    else if (state === GameState.PAUSED) showOverlay('paused');
    else if (state === GameState.GAME_OVER) showOverlay('gameover');
    else showOverlay(null);

    pauseBtn.textContent = state === GameState.PAUSED ? 'Resume' : 'Pause';
    pauseBtn.disabled = state === GameState.MENU || state === GameState.GAME_OVER;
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

// Main Menu navigation
playBtn.addEventListener('click', () => game.startNewGame(1));
levelsBtn.addEventListener('click', () => showOverlay('levels'));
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
resumeBtn.addEventListener('click', () => game.togglePause());
pauseBtn.addEventListener('click', () => game.togglePause());
muteBtn.addEventListener('click', () => {
  audio.unlock();
  ui.setMuted(audio.toggleMute());
});
