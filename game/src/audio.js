// audio.js — every sound is synthesized with WebAudio: rain on zinc roofs, splashing
// steps, a parcel chime, Kopi's meow, the gate key, and the orange gate opening.
// No audio files, no network. Sound starts on the first key press or click.

export class RainAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.rainGain = null;
  }

  ensureStarted() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.55;
    this.master.connect(this.ctx.destination);
    this.startRainLoop();
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.55;
    return this.muted;
  }

  startRainLoop() {
    const ctx = this.ctx;
    const len = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.04 * white) / 1.04;      // brown-ish: rain heard through a roof
      data[i] = last * 3.2;
    }
    const src = ctx.createBufferSource();
    src.buffer = buffer; src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass'; filter.frequency.value = 1400;
    this.rainGain = ctx.createGain();
    this.rainGain.gain.value = 0.16;
    src.connect(filter).connect(this.rainGain).connect(this.master);
    src.start();
  }

  setRainLevel(flood01) {
    if (this.rainGain) this.rainGain.gain.value = 0.13 + flood01 * 0.22;
  }

  tone(freq, dur, type, vol, slideTo, delay) {
    if (!this.ctx) return;
    const t0 = this.ctx.currentTime + (delay || 0);
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t0 + dur);
    gain.gain.setValueAtTime(vol || 0.2, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(gain).connect(this.master);
    osc.start(t0); osc.stop(t0 + dur + 0.02);
  }

  splash(deep) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const len = Math.floor(ctx.sampleRate * 0.12);
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource(); src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass'; filter.frequency.value = deep ? 520 : 900; filter.Q.value = 0.8;
    const gain = ctx.createGain(); gain.gain.value = deep ? 0.20 : 0.08;
    src.connect(filter).connect(gain).connect(this.master);
    src.start();
  }

  parcelChime() { this.tone(880, 0.14, 'triangle', 0.22); this.tone(1318, 0.2, 'triangle', 0.2, null, 0.09); }
  keyJingle() { [1568, 2093, 1568, 2637].forEach((f, i) => this.tone(f, 0.16, 'square', 0.07, null, i * 0.08)); }
  lockedRattle() { this.tone(196, 0.1, 'square', 0.12, 147); this.tone(147, 0.14, 'square', 0.12, 110, 0.11); }
  meow() { this.tone(720, 0.34, 'sawtooth', 0.05, 980); this.tone(980, 0.22, 'sawtooth', 0.04, 620, 0.3); }
  thunder() { this.tone(58, 1.6, 'sine', 0.30, 34); this.splash(true); }
  gateOpen() {
    [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.34, 'triangle', 0.22, null, i * 0.13));
    this.tone(1318, 0.7, 'sine', 0.18, null, 0.55);
  }
  floodLose() { [392, 330, 262, 196].forEach((f, i) => this.tone(f, 0.4, 'triangle', 0.2, null, i * 0.22)); }
  uiClick() { this.tone(660, 0.07, 'triangle', 0.14); }
}
