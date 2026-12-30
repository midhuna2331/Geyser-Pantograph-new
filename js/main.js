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

const menuOverlay = document.getElementById('menu-overlay');
const pauseOverlay = document.getElementById('pause-overlay');
const gameOverOverlay = document.getElementById('gameover-overlay');

const startBtn = document.getElementById('start-btn');
const pauseBtn = document.getElementById('pause-btn');
const resumeBtn = document.getElementById('resume-btn');
const restartPauseBtn = document.getElementById('restart-pause-btn');
const restartBtn = document.getElementById('restart-btn');
const muteBtn = document.getElementById('mute-btn');
const muteIcon = document.getElementById('mute-icon');

const ui = {
  updateStats({ score, highScore, level }) {
    scoreEl.textContent = String(score);
    highScoreEl.textContent = String(highScore);
    levelEl.textContent = String(level);
    finalScoreEl.textContent = String(score);
    finalBestEl.textContent = String(highScore);
  },
  setState(state) {
    menuOverlay.classList.toggle('visible', state === GameState.MENU);
    pauseOverlay.classList.toggle('visible', state === GameState.PAUSED);
    gameOverOverlay.classList.toggle('visible', state === GameState.GAME_OVER);
    pauseBtn.textContent = state === GameState.PAUSED ? 'Resume' : 'Pause';
    pauseBtn.disabled = state === GameState.MENU || state === GameState.GAME_OVER;
  },
  setMuted(muted) {
    muteIcon.textContent = muted ? 'SFX: Off' : 'SFX: On';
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

startBtn.addEventListener('click', () => game.startNewGame());
restartBtn.addEventListener('click', () => game.startNewGame());
restartPauseBtn.addEventListener('click', () => game.startNewGame());
resumeBtn.addEventListener('click', () => game.togglePause());
pauseBtn.addEventListener('click', () => game.togglePause());
muteBtn.addEventListener('click', () => {
  audio.unlock();
  ui.setMuted(audio.toggleMute());
});
