/**
 * Lightweight Web Audio synthesizer for zero-asset sound effects.
 */
export class AudioManager {
  constructor() {
    this.ctx = null;
    this.muted = false;
  }

  unlock() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  toggleMute() {
    this.muted = !this.muted;
    return this.muted;
  }

  playTone({ freq = 440, endFreq = freq, duration = 0.12, type = 'sine', gain = 0.08 }) {
    if (this.muted || !this.ctx) return;

    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const vol = this.ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== freq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + duration);
    }

    vol.gain.setValueAtTime(gain, now);
    vol.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(vol);
    vol.connect(this.ctx.destination);

    osc.start(now);
    osc.stop(now + duration);
  }

  playCollect() {
    this.playTone({ freq: 520, endFreq: 880, duration: 0.14, type: 'triangle', gain: 0.09 });
  }

  playDash() {
    this.playTone({ freq: 240, endFreq: 520, duration: 0.11, type: 'sine', gain: 0.07 });
  }

  playHit() {
    this.playTone({ freq: 180, endFreq: 65, duration: 0.28, type: 'sawtooth', gain: 0.09 });
  }

  playLevelUp() {
    this.playTone({ freq: 440, endFreq: 660, duration: 0.14, type: 'triangle', gain: 0.07 });
    setTimeout(() => {
      this.playTone({ freq: 660, endFreq: 990, duration: 0.18, type: 'triangle', gain: 0.07 });
    }, 80);
  }
}
