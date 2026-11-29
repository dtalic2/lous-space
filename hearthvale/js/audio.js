// Generated music and sound effects (WebAudio, no sound files).
const SCALE = [0, 2, 4, 7, 9]; // major pentatonic
const CHORDS = [[0, 4, 7], [9, 12, 16], [5, 9, 12], [7, 11, 14], [0, 4, 7], [5, 9, 12], [7, 11, 14], [0, 4, 7]];
const midi = (n) => 440 * Math.pow(2, (n - 69) / 12);

export class Audio {
  constructor(settings) {
    this.settings = settings;
    this.ctx = null;
    this.era = 0;
    this.night = 0;
    this.started = false;
  }

  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      const ctx = this.ctx = new AC();
      this.master = ctx.createGain(); this.master.gain.value = 0.8; this.master.connect(ctx.destination);
      this.musicGain = ctx.createGain(); this.musicGain.connect(this.master);
      this.sfxGain = ctx.createGain(); this.sfxGain.connect(this.master);
      this.ambGain = ctx.createGain(); this.ambGain.connect(this.master);
      // a soft room reverb from generated noise
      const len = ctx.sampleRate * 2.2;
      const ir = ctx.createBuffer(2, len, ctx.sampleRate);
      for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6); }
      this.verb = ctx.createConvolver(); this.verb.buffer = ir;
      this.verbGain = ctx.createGain(); this.verbGain.gain.value = 0.35;
      this.verb.connect(this.verbGain).connect(this.master);
      this.noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const nd = this.noise.getChannelData(0);
      for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
      this.apply();
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
    if (!this.started) { this.started = true; this.startMusic(); }
  }

  apply() {
    if (!this.ctx) return;
    this.musicGain.gain.value = this.settings.music ? 0.32 : 0;
    this.sfxGain.gain.value = this.settings.sound ? 0.9 : 0;
    this.ambGain.gain.value = this.settings.sound ? 0.5 : 0;
  }

  tone(freq, t, dur, { type = 'triangle', vol = 0.2, to = 0, out, attack = 0.005, verb = 0.3 } = {}) {
    const ctx = this.ctx;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g);
    g.connect(out ?? this.sfxGain);
    if (verb) { const s = ctx.createGain(); s.gain.value = verb; g.connect(s); s.connect(this.verb); }
    o.start(t); o.stop(t + dur + 0.05);
  }

  hiss(t, dur, { vol = 0.3, f = 1200, to = 200, q = 0.8, type = 'lowpass', out } = {}) {
    const ctx = this.ctx;
    const s = ctx.createBufferSource(); s.buffer = this.noise; s.loop = true;
    const fl = ctx.createBiquadFilter(); fl.type = type; fl.Q.value = q;
    fl.frequency.setValueAtTime(f, t); fl.frequency.exponentialRampToValueAtTime(Math.max(30, to), t + dur);
    const g = ctx.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(fl).connect(g).connect(out ?? this.sfxGain);
    s.start(t); s.stop(t + dur + 0.05);
  }

  sfx(name) {
    if (!this.ctx || !this.settings.sound) return;
    const t = this.ctx.currentTime;
    switch (name) {
      case 'chop': this.hiss(t, 0.12, { vol: 0.5, f: 1800, to: 600, type: 'bandpass', q: 2 }); this.tone(140, t, 0.15, { type: 'sine', to: 70, vol: 0.4, verb: 0 }); break;
      case 'mine': this.tone(1400, t, 0.25, { type: 'square', vol: 0.06 }); this.tone(2100, t, 0.18, { type: 'sine', vol: 0.12 }); this.hiss(t, 0.08, { vol: 0.3, f: 4000, to: 2000, type: 'highpass' }); break;
      case 'pick': this.tone(600, t, 0.12, { type: 'sine', to: 950, vol: 0.2 }); break;
      case 'coin': this.tone(988, t, 0.1, { type: 'square', vol: 0.05 }); this.tone(1319, t + 0.08, 0.3, { type: 'square', vol: 0.05 }); break;
      case 'build': for (let i = 0; i < 3; i++) { this.hiss(t + i * 0.13, 0.1, { vol: 0.5, f: 600, to: 120 }); this.tone(110, t + i * 0.13, 0.1, { type: 'sine', vol: 0.3, verb: 0 }); } break;
      case 'era': [0, 4, 7, 12, 16, 19, 24].forEach((n, i) => this.tone(midi(60 + n), t + i * 0.09, 0.9, { vol: 0.12 })); this.tone(midi(84), t + 0.7, 1.5, { type: 'sine', vol: 0.08 }); break;
      case 'quest': [7, 12, 16, 19].forEach((n, i) => this.tone(midi(60 + n), t + i * 0.11, 0.6, { vol: 0.14 })); break;
      case 'discover': [12, 16, 19, 24].forEach((n, i) => this.tone(midi(60 + n), t + i * 0.18, 1.4, { type: 'sine', vol: 0.12, verb: 0.6 })); break;
      case 'splash': this.hiss(t, 0.5, { vol: 0.4, f: 2500, to: 300 }); break;
      case 'jump': this.tone(300, t, 0.15, { type: 'sine', to: 520, vol: 0.1 }); break;
      case 'pet': this.tone(700, t, 0.2, { type: 'sine', to: 480, vol: 0.18 }); this.tone(1200, t + 0.12, 0.3, { type: 'sine', vol: 0.06 }); break;
      case 'click': this.tone(1200, t, 0.04, { type: 'sine', vol: 0.06, verb: 0 }); break;
      case 'chest': [0, 4, 7, 11, 14].forEach((n, i) => this.tone(midi(72 + n), t + i * 0.06, 0.5, { type: 'sine', vol: 0.1 })); break;
      case 'error': this.tone(160, t, 0.2, { type: 'square', vol: 0.05, verb: 0 }); break;
      case 'fish': this.tone(500, t, 0.1, { type: 'sine', vol: 0.15 }); this.hiss(t, 0.3, { vol: 0.25, f: 3000, to: 500 }); break;
      case 'research': [0, 7, 12].forEach((n, i) => this.tone(midi(67 + n), t + i * 0.07, 0.5, { type: 'sine', vol: 0.12 })); break;
      case 'rocket': this.hiss(t, 6, { vol: 0.9, f: 400, to: 60, q: 0.3 }); this.tone(55, t, 5, { type: 'sawtooth', vol: 0.08, to: 30, verb: 0 }); break;
      case 'boom': this.hiss(t, 0.6, { vol: 0.5, f: 900, to: 100 }); [0, 4, 7].forEach((n) => this.tone(midi(84 + n), t + 0.05, 0.8, { type: 'sine', vol: 0.05 })); break;
      default: break;
    }
  }

  // ---------------------------------------------------------------------
  // Music: a gentle generated tune that changes a little with each age
  // ---------------------------------------------------------------------
  startMusic() {
    this.beat = 0;
    this.nextT = this.ctx.currentTime + 0.3;
    this.melody = 2;
    this.timer = setInterval(() => this.schedule(), 100);
    this.ambT = 0;
  }

  schedule() {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    const night = this.night > 0.5;
    const bpm = night ? 64 : 84;
    const spb = 60 / bpm / 2; // eighth notes
    while (this.nextT < ctx.currentTime + 0.4) {
      const t = this.nextT;
      const bar = Math.floor(this.beat / 8) % CHORDS.length;
      const step = this.beat % 8;
      const chord = CHORDS[bar];
      const root = 55; // G3
      if (this.settings.music) {
        if (step === 0) {
          // soft pad chord and a bass note
          for (const n of chord) this.tone(midi(root + n), t, spb * 8, { type: 'sine', vol: night ? 0.035 : 0.045, attack: 0.4, out: this.musicGain, verb: 0.5 });
          this.tone(midi(root - 12 + chord[0]), t, spb * 4, { type: 'triangle', vol: 0.09, attack: 0.02, out: this.musicGain, verb: 0.1 });
        }
        if (step === 4 && !night) this.tone(midi(root - 12 + chord[2] - 12), t, spb * 3, { type: 'triangle', vol: 0.06, out: this.musicGain, verb: 0.1 });
        const chance = night ? 0.28 : 0.55;
        if (Math.random() < chance && step % (night ? 2 : 1) === 0) {
          this.melody = Math.max(0, Math.min(9, this.melody + Math.floor(Math.random() * 5) - 2));
          const oct = Math.floor(this.melody / 5), deg = this.melody % 5;
          const note = root + 12 + SCALE[deg] + oct * 12;
          const type = ['triangle', 'square', 'triangle', 'sine', 'sine'][this.era] ?? 'triangle';
          const vol = type === 'square' ? 0.035 : 0.09;
          this.tone(midi(note), t, spb * (night ? 3 : 1.8), { type, vol, out: this.musicGain, verb: 0.45 });
          if (this.era >= 3 && Math.random() < 0.3) this.tone(midi(note + 12), t + spb * 0.5, spb * 2, { type: 'sine', vol: 0.03, out: this.musicGain, verb: 0.7 });
        }
        if (this.era === 2 && step % 2 === 0) this.hiss(t, 0.05, { vol: 0.04, f: 7000, to: 5000, type: 'highpass', out: this.musicGain });
      }
      this.nextT += spb;
      this.beat++;
    }
    // ambience: birds by day, crickets at night
    this.ambT -= 0.1;
    if (this.ambT <= 0 && this.settings.sound) {
      const t = ctx.currentTime + 0.05;
      if (night) {
        for (let i = 0; i < 6; i++) this.tone(4200 + Math.random() * 300, t + i * 0.06, 0.04, { type: 'square', vol: 0.006, out: this.ambGain, verb: 0.2 });
        this.ambT = 0.8 + Math.random() * 1.6;
      } else {
        const n = 2 + Math.floor(Math.random() * 4), f = 2200 + Math.random() * 1600;
        for (let i = 0; i < n; i++) this.tone(f, t + i * 0.11, 0.09, { type: 'sine', to: f * (1.2 + Math.random() * 0.3), vol: 0.02, out: this.ambGain, verb: 0.4 });
        this.ambT = 2 + Math.random() * 5;
      }
    }
  }
}
