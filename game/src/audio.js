// Gobble & Gone — sound. Everything is synthesized with the Web Audio API:
// no audio files ship with the game. Sound is half the feel, so every
// meaningful event gets a short tonal cue, and rapid repeats vary in pitch
// so they never sound robotic (see game-build-rules.md).
export class SoundBank {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.enabled = true;
    this._noiseBuf = null;
  }

  // Browsers suspend audio until a user gesture: call this from the first
  // key press or click so the context is ready before play starts.
  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.5;
      this.master.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
  }

  setEnabled(on) {
    this.enabled = on;
    if (this.master) this.master.gain.value = on ? 0.5 : 0;
  }

  _tone(freq, dur, type = 'sine', vol = 0.5, slideTo = null, delay = 0) {
    if (!this.ctx || !this.enabled) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(vol, t0 + 0.008);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(g);
    g.connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  _noise(dur, vol = 0.4, filterFreq = 1200, delay = 0) {
    if (!this.ctx || !this.enabled) return;
    if (!this._noiseBuf) {
      const len = this.ctx.sampleRate * 0.5;
      this._noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = this._noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    }
    const t0 = this.ctx.currentTime + delay;
    const src = this.ctx.createBufferSource();
    src.buffer = this._noiseBuf;
    src.loop = true;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = filterFreq;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.master);
    src.start(t0);
    src.stop(t0 + dur + 0.05);
  }

  // A short tonal hit — the cheapest high-value feedback there is.
  _blip(freq, dur = 0.09, vol = 0.4) {
    this._tone(freq, dur, 'triangle', vol);
  }

  click() {
    this._blip(660, 0.06, 0.3);
  }

  gobble() {
    // Two low clucks, the turkey saying hello.
    this._tone(180, 0.09, 'square', 0.22, 120);
    this._tone(150, 0.12, 'square', 0.22, 95, 0.1);
  }

  dash() {
    this._noise(0.18, 0.3, 2400);
    this._tone(300, 0.16, 'sine', 0.18, 620);
  }

  flutter() {
    this._noise(0.12, 0.18, 3200);
  }

  cornPickup() {
    this._blip(880, 0.07, 0.3);
    this._blip(1320, 0.09, 0.25);
  }

  goldenCorn() {
    [880, 1108, 1318, 1760].forEach((f, i) => this._tone(f, 0.12, 'triangle', 0.28, null, i * 0.06));
  }

  spotted() {
    // Dissonant sting: the farmer saw you.
    this._tone(220, 0.28, 'sawtooth', 0.3, 180);
    this._tone(233, 0.28, 'sawtooth', 0.3, 190);
  }

  closeCall() {
    this._tone(1046, 0.1, 'triangle', 0.32);
    this._tone(1568, 0.14, 'triangle', 0.28, null, 0.07);
  }

  caught() {
    this._tone(160, 0.35, 'sine', 0.5, 50);
    this._noise(0.25, 0.4, 300);
  }

  ovenHiss() {
    this._noise(0.5, 0.22, 5000);
  }

  ovenBlast() {
    this._noise(0.4, 0.5, 900);
    this._tone(90, 0.4, 'sine', 0.4, 40);
  }

  knifeSwing() {
    this._noise(0.14, 0.12, 4500);
  }

  stageClear() {
    [523, 659, 784, 1046].forEach((f, i) => this._tone(f, 0.16, 'triangle', 0.3, null, i * 0.09));
  }

  escaped() {
    [523, 659, 784, 1046, 1318, 1568].forEach((f, i) =>
      this._tone(f, 0.22, 'triangle', 0.32, null, i * 0.11),
    );
  }

  toss() {
    this._tone(500, 0.08, 'sine', 0.2, 900);
  }
}
