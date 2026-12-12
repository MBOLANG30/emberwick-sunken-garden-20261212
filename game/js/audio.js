// Synthesised sound for Emberwick: no audio files, only WebAudio voices.
// A soft night pad under everything, footsteps like gravel under slippers,
// a chime for each Moon Seed, and a gate that sounds like morning arriving.

export class GardenAudio {
  constructor() {
    this.context = null;
    this.master = null;
    this.muted = false;
    this.padNodes = null;
  }

  // Browsers insist on a gesture first; main.js calls this on first input.
  ensureStarted() {
    if (this.context) {
      if (this.context.state === 'suspended') this.context.resume();
      return;
    }
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return;
    this.context = new AudioCtor();
    this.master = this.context.createGain();
    this.master.gain.value = this.muted ? 0 : 0.55;
    this.master.connect(this.context.destination);
    this.startNightPad();
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master && this.context) {
      this.master.gain.setTargetAtTime(this.muted ? 0 : 0.55, this.context.currentTime, 0.05);
    }
    return this.muted;
  }

  startNightPad() {
    const ctx = this.context;
    const gain = ctx.createGain();
    gain.gain.value = 0.035;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 520;
    gain.connect(filter).connect(this.master);
    // A slow A-minor wash: root, fifth and a high shimmering third.
    for (const [frequency, type] of [[110, 'sine'], [164.81, 'sine'], [261.63, 'triangle']]) {
      const osc = ctx.createOscillator();
      osc.type = type;
      osc.frequency.value = frequency;
      const lfo = ctx.createOscillator();
      lfo.frequency.value = 0.07 + frequency / 4000;
      const lfoGain = ctx.createGain();
      lfoGain.gain.value = frequency * 0.004;
      lfo.connect(lfoGain).connect(osc.frequency);
      osc.connect(gain);
      osc.start();
      lfo.start();
    }
    this.padNodes = gain;
  }

  tone(frequency, seconds, { type = 'sine', volume = 0.2, slideTo = null, delay = 0 } = {}) {
    if (!this.context) return;
    const ctx = this.context;
    const start = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(frequency, start);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, start + seconds);
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(volume, start + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + seconds);
    osc.connect(gain).connect(this.master);
    osc.start(start);
    osc.stop(start + seconds + 0.05);
  }

  noiseBurst(seconds, { volume = 0.12, lowpass = 900, delay = 0 } = {}) {
    if (!this.context) return;
    const ctx = this.context;
    const start = ctx.currentTime + delay;
    const frames = Math.max(1, Math.floor(ctx.sampleRate * seconds));
    const buffer = ctx.createBuffer(1, frames, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < frames; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / frames);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = lowpass;
    const gain = ctx.createGain();
    gain.gain.value = volume;
    source.connect(filter).connect(gain).connect(this.master);
    source.start(start);
  }

  playFootstep() {
    this.noiseBurst(0.07, { volume: 0.045, lowpass: 620 });
  }

  playSeedChime(seedsHeld) {
    const base = 659.25 * Math.pow(1.122, seedsHeld);
    this.tone(base, 0.5, { type: 'sine', volume: 0.22 });
    this.tone(base * 1.5, 0.65, { type: 'sine', volume: 0.14, delay: 0.07 });
    this.tone(base * 2, 0.8, { type: 'triangle', volume: 0.08, delay: 0.14 });
  }

  playGateUnlock() {
    for (const [i, f] of [392, 523.25, 659.25, 783.99].entries()) {
      this.tone(f, 0.9, { type: 'triangle', volume: 0.16, delay: i * 0.11 });
    }
    this.noiseBurst(0.5, { volume: 0.05, lowpass: 2400, delay: 0.1 });
  }

  playFlare() {
    this.noiseBurst(0.45, { volume: 0.16, lowpass: 3200 });
    this.tone(880, 0.45, { type: 'sine', volume: 0.1, slideTo: 1760 });
  }

  playDash() {
    this.noiseBurst(0.22, { volume: 0.1, lowpass: 1800 });
  }

  playWispHit() {
    this.tone(220, 0.5, { type: 'sawtooth', volume: 0.12, slideTo: 82 });
    this.noiseBurst(0.3, { volume: 0.14, lowpass: 500 });
  }

  playThornSnag() {
    this.noiseBurst(0.12, { volume: 0.07, lowpass: 2600 });
    this.tone(1180, 0.12, { type: 'square', volume: 0.03, slideTo: 740 });
  }

  playLevelFanfare() {
    for (const [i, f] of [523.25, 659.25, 783.99, 1046.5].entries()) {
      this.tone(f, 1.1, { type: 'triangle', volume: 0.17, delay: i * 0.13 });
    }
  }

  playGameOver() {
    for (const [i, f] of [392, 329.63, 261.63, 196].entries()) {
      this.tone(f, 1.2, { type: 'sine', volume: 0.16, delay: i * 0.22 });
    }
  }

  playUiClick() {
    this.tone(740, 0.09, { type: 'triangle', volume: 0.1 });
  }
}
