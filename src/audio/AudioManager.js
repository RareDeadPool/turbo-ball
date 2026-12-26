/**
 * Lightweight zero-dependency procedural Web Audio event synthesizer for TurboBall.
 * Unlocks safely on first user gesture and fails gracefully if Web Audio is unavailable.
 */
export class AudioManager {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.muted = false;
    this.volume = 0.75;
    this._engineOsc = null;
    this._engineGain = null;
    this._boostGain = null;
    this._driftGain = null;
    this._unlocked = false;

    this._onGesture = this._onGesture.bind(this);
    if (typeof window !== 'undefined') {
      window.addEventListener('pointerdown', this._onGesture, { once: true });
      window.addEventListener('keydown', this._onGesture, { once: true });
    }
  }

  unlock() {
    this._onGesture();
  }

  setVolume(val) {
    this.volume = Math.max(0, Math.min(1, Number(val) || 0));
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : this.volume * 0.48, this.ctx.currentTime, 0.04);
    }
    return this.volume;
  }

  setMuted(muted) {
    this.muted = Boolean(muted);
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : this.volume * 0.48, this.ctx.currentTime, 0.04);
    }
    return this.muted;
  }

  toggleMute() {
    return this.setMuted(!this.muted);
  }

  updateVehicle({ speed = 0, isBoosting = false, lateralSlip = 0, grounded = false }) {
    if (!this.ctx || !this._engineOsc || !this._engineGain) return;
    const t = this.ctx.currentTime;
    const speedNorm = Math.min(1.3, speed / 34);
    this._engineOsc.frequency.setTargetAtTime(52 + speedNorm * 110 + (isBoosting ? 28 : 0), t, 0.06);
    this._engineGain.gain.setTargetAtTime(0.05 + speedNorm * 0.09, t, 0.08);
    this._boostGain?.gain.setTargetAtTime(isBoosting ? 0.14 : 0.0, t, 0.05);
    const screech = grounded && lateralSlip > 5.5 ? Math.min(0.09, (lateralSlip - 5.5) * 0.008) : 0;
    this._driftGain?.gain.setTargetAtTime(screech, t, 0.04);
  }

  playImpact(strength = 0.5) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(140 + strength * 90, t);
    osc.frequency.exponentialRampToValueAtTime(42, t + 0.16);
    gain.gain.setValueAtTime(Math.min(0.4, 0.08 + strength * 0.25), t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
    osc.connect(gain).connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.19);
  }

  playJump() {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(120, t);
    osc.frequency.exponentialRampToValueAtTime(320, t + 0.12);
    gain.gain.setValueAtTime(0.18, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
    osc.connect(gain).connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.15);
  }

  playGoalHorn() {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    for (const freq of [110, 165, 220]) {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.11, t + 0.06);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 1.45);
      osc.connect(gain).connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 1.5);
    }
  }

  playCountdownBeep(isGo = false) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(isGo ? 880 : 440, t);
    gain.gain.setValueAtTime(isGo ? 0.22 : 0.14, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + (isGo ? 0.34 : 0.16));
    osc.connect(gain).connect(this.masterGain);
    osc.start(t);
    osc.stop(t + (isGo ? 0.36 : 0.18));
  }

  playBoostPickup(isLarge = false) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(isLarge ? 360 : 480, t);
    osc.frequency.exponentialRampToValueAtTime(isLarge ? 880 : 720, t + 0.16);
    gain.gain.setValueAtTime(0.16, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
    osc.connect(gain).connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.19);
  }

  dispose() {
    if (typeof window !== 'undefined') {
      window.removeEventListener('pointerdown', this._onGesture);
      window.removeEventListener('keydown', this._onGesture);
    }
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
    this._unlocked = false;
  }

  _onGesture() {
    if (this._unlocked || typeof window === 'undefined') return;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    this._unlocked = true;
    this.ctx = new AudioCtx();
    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = this.muted ? 0 : this.volume * 0.48;
    this.masterGain.connect(this.ctx.destination);

    // Continuous engine oscillator
    this._engineOsc = this.ctx.createOscillator();
    this._engineOsc.type = 'sawtooth';
    this._engineOsc.frequency.value = 55;
    const engFilter = this.ctx.createBiquadFilter();
    engFilter.type = 'lowpass';
    engFilter.frequency.value = 260;
    this._engineGain = this.ctx.createGain();
    this._engineGain.gain.value = 0.0;
    this._engineOsc.connect(engFilter).connect(this._engineGain).connect(this.masterGain);
    this._engineOsc.start();

    // Shared noise buffer for boost jet & drift screech
    const len = this.ctx.sampleRate * 1.0;
    const noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;

    const boostSrc = this.ctx.createBufferSource();
    boostSrc.buffer = noiseBuf;
    boostSrc.loop = true;
    const boostFilter = this.ctx.createBiquadFilter();
    boostFilter.type = 'bandpass';
    boostFilter.frequency.value = 520;
    this._boostGain = this.ctx.createGain();
    this._boostGain.gain.value = 0;
    boostSrc.connect(boostFilter).connect(this._boostGain).connect(this.masterGain);
    boostSrc.start();

    const driftSrc = this.ctx.createBufferSource();
    driftSrc.buffer = noiseBuf;
    driftSrc.loop = true;
    const driftFilter = this.ctx.createBiquadFilter();
    driftFilter.type = 'bandpass';
    driftFilter.frequency.value = 1400;
    driftFilter.Q.value = 3.5;
    this._driftGain = this.ctx.createGain();
    this._driftGain.gain.value = 0;
    driftSrc.connect(driftFilter).connect(this._driftGain).connect(this.masterGain);
    driftSrc.start();
  }
}
