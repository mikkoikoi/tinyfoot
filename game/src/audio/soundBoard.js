// Every sound is synthesised with Web Audio, so nothing is loaded: the referee's whistle,
// the thump of a kick (deeper for shots), the net swish, the post's clang, and a crowd bed
// that swells as the ball nears goal and roars, groans or chants on cue.

export class SoundBoard {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.crowdGain = null;
  }

  /** Audio can only start after a user gesture: call from the first click or key. */
  start() {
    if (this.ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.7;
    this.master.connect(this.ctx.destination);
    this.noise = this.makeNoise(2);
    // Crowd bed: looping filtered noise with a slow murmur.
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    const band = this.ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = 650;
    band.Q.value = 0.6;
    this.crowdGain = this.ctx.createGain();
    this.crowdGain.gain.value = 0.08;
    src.connect(band).connect(this.crowdGain).connect(this.master);
    src.start();
    this.crowdBand = band;
  }

  makeNoise(seconds) {
    const len = this.ctx.sampleRate * seconds;
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    let b = 0;
    for (let i = 0; i < len; i++) {
      b = 0.97 * b + 0.03 * (Math.random() * 2 - 1);
      d[i] = (Math.random() * 2 - 1) * 0.5 + b * 3;
    }
    return buf;
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.7;
    return this.muted;
  }

  env(node, peak, attack, decay, at) {
    const g = node.gain;
    g.setValueAtTime(0.0001, at);
    g.exponentialRampToValueAtTime(peak, at + attack);
    g.exponentialRampToValueAtTime(0.0001, at + attack + decay);
  }

  whistle(kind = 'short') {
    if (!this.ctx) return;
    const blasts = kind === 'full' ? [0, 0.45, 0.9] : kind === 'half' ? [0, 0.5] : [0];
    const len = kind === 'start' ? 0.55 : kind === 'short' ? 0.25 : 0.4;
    for (const off of blasts) {
      const t = this.ctx.currentTime + off;
      const o = this.ctx.createOscillator();
      const lfo = this.ctx.createOscillator();
      const lg = this.ctx.createGain();
      const g = this.ctx.createGain();
      o.type = 'square';
      o.frequency.value = 2650;
      lfo.frequency.value = 32;
      lg.gain.value = 120;
      lfo.connect(lg).connect(o.frequency);
      const f = this.ctx.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.value = 2800;
      o.connect(f).connect(g).connect(this.master);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.25, t + 0.02);
      g.gain.setValueAtTime(0.25, t + len);
      g.gain.exponentialRampToValueAtTime(0.0001, t + len + 0.08);
      o.start(t);
      lfo.start(t);
      o.stop(t + len + 0.1);
      lfo.stop(t + len + 0.1);
    }
  }

  kick(power = 0.5, shot = false) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(shot ? 150 : 210, t);
    o.frequency.exponentialRampToValueAtTime(50, t + 0.12);
    o.connect(g).connect(this.master);
    this.env(g, 0.35 + power * 0.45, 0.004, shot ? 0.2 : 0.12, t);
    o.start(t);
    o.stop(t + 0.3);
    const n = this.ctx.createBufferSource();
    n.buffer = this.noise;
    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 1500;
    const ng = this.ctx.createGain();
    n.connect(hp).connect(ng).connect(this.master);
    this.env(ng, 0.15 + power * 0.2, 0.002, 0.05, t);
    n.start(t, Math.random());
    n.stop(t + 0.1);
  }

  thud(strength) {
    if (!this.ctx || strength < 0.15) return;
    const t = this.ctx.currentTime;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.frequency.setValueAtTime(120, t);
    o.frequency.exponentialRampToValueAtTime(60, t + 0.08);
    o.connect(g).connect(this.master);
    this.env(g, 0.12 * strength, 0.003, 0.08, t);
    o.start(t);
    o.stop(t + 0.15);
  }

  clang() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    for (const f of [880, 1320, 2110]) {
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = 'triangle';
      o.frequency.value = f;
      o.connect(g).connect(this.master);
      this.env(g, 0.14, 0.002, 0.7, t);
      o.start(t);
      o.stop(t + 0.8);
    }
  }

  swish(strength) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const n = this.ctx.createBufferSource();
    n.buffer = this.noise;
    const f = this.ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.setValueAtTime(3000, t);
    f.frequency.exponentialRampToValueAtTime(900, t + 0.3);
    const g = this.ctx.createGain();
    n.connect(f).connect(g).connect(this.master);
    this.env(g, 0.25 + strength * 0.3, 0.01, 0.35, t);
    n.start(t);
    n.stop(t + 0.45);
  }

  /** A crowd swell: roar for a goal, groan for a near miss. */
  swell(kind) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const n = this.ctx.createBufferSource();
    n.buffer = this.noise;
    n.loop = true;
    const f = this.ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.Q.value = 0.5;
    const g = this.ctx.createGain();
    n.connect(f).connect(g).connect(this.master);
    if (kind === 'roar') {
      f.frequency.setValueAtTime(500, t);
      f.frequency.linearRampToValueAtTime(1100, t + 0.6);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.75, t + 0.25);
      g.gain.setValueAtTime(0.75, t + 1.8);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 4.5);
      n.start(t);
      n.stop(t + 4.6);
      this.chant(t + 1.2);
    } else {
      f.frequency.setValueAtTime(700, t);
      f.frequency.linearRampToValueAtTime(260, t + 1.2);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.35, t + 0.15);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 1.5);
      n.start(t);
      n.stop(t + 1.6);
    }
  }

  /** Three-note terrace chant hummed by many voices. */
  chant(at) {
    const notes = [392, 392, 523, 392, 330];
    notes.forEach((f, i) => {
      for (const det of [-6, 0, 7]) {
        const o = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        const lp = this.ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = 1400;
        o.type = 'sawtooth';
        o.frequency.value = f;
        o.detune.value = det * 4;
        o.connect(lp).connect(g).connect(this.master);
        const t = at + i * 0.32;
        this.env(g, 0.025, 0.04, 0.3, t);
        o.start(t);
        o.stop(t + 0.4);
      }
    });
  }

  /** Crowd bed level follows excitement (0..1). */
  setExcitement(x) {
    if (!this.crowdGain) return;
    const t = this.ctx.currentTime;
    this.crowdGain.gain.setTargetAtTime(0.06 + x * 0.22, t, 0.4);
    this.crowdBand.frequency.setTargetAtTime(550 + x * 450, t, 0.5);
  }

  handleEvents(events) {
    for (const e of events) {
      switch (e.type) {
        case 'kick':
          this.kick(Math.min(1, e.power), e.kind === 'shot');
          break;
        case 'bounce':
          this.thud(e.strength);
          break;
        case 'whistle':
          this.whistle(e.kind);
          break;
        case 'woodwork':
          this.clang();
          this.swell('groan');
          break;
        case 'net':
          this.swish(e.strength);
          break;
        case 'goal':
          this.swell('roar');
          break;
        case 'save':
        case 'nearMiss':
          this.swell('groan');
          break;
        case 'tackleWin':
          this.thud(0.8);
          break;
      }
    }
  }
}
