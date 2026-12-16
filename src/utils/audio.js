class SoundEngine {
  constructor() {
    this.ctx = null;
    this.enabled = false;
    this.waterGain = null;
    this.waterFilter = null;
    this.noiseBuf = null;
  }

  init() {
    if (this.ctx) return;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();

    const bufSize = ctx.sampleRate * 3;
    const buf = ctx.createBuffer(1, bufSize, ctx.sampleRate);
    const data = buf.getChannelData(0);
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < bufSize; i++) {
      const w = Math.random() * 2 - 1;
      b0 = 0.99765 * b0 + w * 0.099046;
      b1 = 0.963 * b1 + w * 0.2965164;
      b2 = 0.57 * b2 + w * 1.0526913;
      data[i] = (b0 + b1 + b2 + w * 0.1848) * 0.14;
    }
    this.noiseBuf = buf;

    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 340;

    const gain = ctx.createGain();
    gain.gain.value = 0.0;

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start();

    this.ctx = ctx;
    this.waterFilter = filter;
    this.waterGain = gain;

    // Subtle dirt-bike engine oscillator (muted until riding)
    const engOsc = ctx.createOscillator();
    engOsc.type = 'sawtooth';
    engOsc.frequency.value = 55;
    const engFilter = ctx.createBiquadFilter();
    engFilter.type = 'lowpass';
    engFilter.frequency.value = 260;
    const engGain = ctx.createGain();
    engGain.gain.value = 0.0;
    engOsc.connect(engFilter);
    engFilter.connect(engGain);
    engGain.connect(ctx.destination);
    engOsc.start();

    this.engineOsc = engOsc;
    this.engineFilter = engFilter;
    this.engineGain = engGain;
  }

  toggle(forceOn) {
    this.init();
    if (!this.ctx) return false;
    if (this.ctx.state === 'suspended') this.ctx.resume();
    this.enabled = forceOn !== undefined ? forceOn : !this.enabled;
    if (!this.enabled) {
      if (this.waterGain) {
        this.waterGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.15);
      }
      if (this.engineGain) {
        this.engineGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.1);
      }
    }
    return this.enabled;
  }

  updateBikeEngine(active, speedNorm, boosting) {
    if (!this.ctx || !this.engineGain || !this.engineOsc || !this.engineFilter) return;
    if (!this.enabled || !active) {
      this.engineGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.08);
      return;
    }
    const freq = 52 + speedNorm * 88 + (boosting ? 26 : 0);
    const cutoff = 220 + speedNorm * 480 + (boosting ? 240 : 0);
    const vol = 0.035 + speedNorm * 0.055 + (boosting ? 0.025 : 0);
    this.engineOsc.frequency.setTargetAtTime(freq, this.ctx.currentTime, 0.08);
    this.engineFilter.frequency.setTargetAtTime(cutoff, this.ctx.currentTime, 0.08);
    this.engineGain.gain.setTargetAtTime(vol, this.ctx.currentTime, 0.08);
  }

  updateWater(speedNorm) {
    if (!this.enabled || !this.ctx || !this.waterGain || !this.waterFilter) return;
    this.waterGain.gain.setTargetAtTime(
      0.14 + speedNorm * 0.22,
      this.ctx.currentTime,
      0.1
    );
    this.waterFilter.frequency.setTargetAtTime(
      280 + speedNorm * 720,
      this.ctx.currentTime,
      0.1
    );
  }

  playChime(freqBase = 587.33) {
    if (!this.enabled || !this.ctx) return;
    const { ctx } = this;
    const now = ctx.currentTime;
    [1, 1.5, 2].forEach((m, idx) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freqBase * m, now + idx * 0.04);
      g.gain.setValueAtTime(0.0001, now + idx * 0.04);
      g.gain.exponentialRampToValueAtTime(0.09 / (idx + 1), now + idx * 0.04 + 0.03);
      g.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.04 + 0.9);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(now + idx * 0.04);
      osc.stop(now + idx * 0.04 + 0.95);
    });
  }

  playMissileLaunch() {
    if (!this.enabled || !this.ctx || !this.noiseBuf) return;
    const { ctx } = this;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1600, now);
    bp.frequency.exponentialRampToValueAtTime(420, now + 0.35);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.28, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
    src.connect(bp);
    bp.connect(g);
    g.connect(ctx.destination);
    src.start(now);
    src.stop(now + 0.4);
  }

  playExplosion(big = false) {
    if (!this.enabled || !this.ctx || !this.noiseBuf) return;
    const { ctx } = this;
    const now = ctx.currentTime;
    const dur = big ? 0.85 : 0.45;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(big ? 750 : 480, now);
    lp.frequency.exponentialRampToValueAtTime(75, now + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(big ? 0.52 : 0.36, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);
    src.connect(lp);
    lp.connect(g);
    g.connect(ctx.destination);
    src.start(now);
    src.stop(now + dur + 0.05);

    const sub = ctx.createOscillator();
    const sg = ctx.createGain();
    sub.type = 'triangle';
    sub.frequency.setValueAtTime(big ? 110 : 85, now);
    sub.frequency.exponentialRampToValueAtTime(28, now + dur * 0.7);
    sg.gain.setValueAtTime(big ? 0.32 : 0.22, now);
    sg.gain.exponentialRampToValueAtTime(0.001, now + dur * 0.75);
    sub.connect(sg);
    sg.connect(ctx.destination);
    sub.start(now);
    sub.stop(now + dur * 0.8);
  }

  playDragonRoar() {
    if (!this.enabled || !this.ctx) return;
    const { ctx } = this;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const lp = ctx.createBiquadFilter();
    const g = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(165, now);
    osc.frequency.exponentialRampToValueAtTime(68, now + 0.42);
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(620, now);
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.11, now + 0.05);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
    osc.connect(lp);
    lp.connect(g);
    g.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.48);
  }

  playBowShoot() {
    if (!this.enabled || !this.ctx) return;
    const { ctx } = this;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(340, now);
    osc.frequency.exponentialRampToValueAtTime(110, now + 0.14);
    g.gain.setValueAtTime(0.16, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.17);
  }

  playArrowHit() {
    if (!this.enabled || !this.ctx) return;
    const { ctx } = this;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(210, now);
    osc.frequency.exponentialRampToValueAtTime(70, now + 0.12);
    g.gain.setValueAtTime(0.24, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.14);
  }

  playFootstep(volume = 0.08, isSnow = false) {
    if (!this.enabled || !this.ctx || !this.noiseBuf) return;
    const { ctx } = this;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const filter = ctx.createBiquadFilter();
    filter.type = isSnow ? 'bandpass' : 'lowpass';
    filter.frequency.setValueAtTime(isSnow ? 1400 : 280 + Math.random() * 90, now);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(Math.min(0.14, volume), now + 0.015);
    g.gain.exponentialRampToValueAtTime(0.001, now + (isSnow ? 0.11 : 0.085));
    src.connect(filter);
    filter.connect(g);
    g.connect(ctx.destination);
    src.start(now, Math.random() * 1.5, 0.14);
  }

  playNPCTalk(pitchBias = 1.0, volume = 0.05) {
    if (!this.enabled || !this.ctx) return;
    const { ctx } = this;
    const now = ctx.currentTime;
    const syllables = 2 + Math.floor(Math.random() * 2);
    for (let i = 0; i < syllables; i++) {
      const t0 = now + i * 0.085;
      const osc = ctx.createOscillator();
      const lp = ctx.createBiquadFilter();
      const g = ctx.createGain();
      osc.type = 'triangle';
      const base = (190 + Math.random() * 110) * pitchBias;
      osc.frequency.setValueAtTime(base, t0);
      osc.frequency.linearRampToValueAtTime(base * (0.9 + Math.random() * 0.28), t0 + 0.06);
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(750, t0);
      g.gain.setValueAtTime(0.0005, t0);
      g.gain.linearRampToValueAtTime(volume, t0 + 0.018);
      g.gain.exponentialRampToValueAtTime(0.0005, t0 + 0.075);
      osc.connect(lp);
      lp.connect(g);
      g.connect(ctx.destination);
      osc.start(t0);
      osc.stop(t0 + 0.085);
    }
  }

  playWeaponDraw() {
    if (!this.enabled || !this.ctx) return;
    const { ctx } = this;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(620, now);
    osc.frequency.exponentialRampToValueAtTime(1480, now + 0.14);
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.08, now + 0.03);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.2);
  }

  playSwordSlash() {
    if (!this.enabled || !this.ctx || !this.noiseBuf) return;
    const { ctx } = this;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(950, now);
    bp.frequency.exponentialRampToValueAtTime(320, now + 0.15);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.16, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    src.connect(bp);
    bp.connect(g);
    g.connect(ctx.destination);
    src.start(now, 0, 0.18);
  }

  playCoin() {
    if (!this.enabled || !this.ctx) return;
    const { ctx } = this;
    const now = ctx.currentTime;
    [987.77, 1318.51].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.065);
      g.gain.setValueAtTime(0.001, now + idx * 0.065);
      g.gain.linearRampToValueAtTime(0.11, now + idx * 0.065 + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0005, now + idx * 0.065 + 0.28);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(now + idx * 0.065);
      osc.stop(now + idx * 0.065 + 0.3);
    });
  }
}

export const soundEngine = new SoundEngine();
