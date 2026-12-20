// Sound effects and a little banjo-ish tune, all generated with WebAudio.
const midi = (n) => 440 * Math.pow(2, (n - 69) / 12);

export class Sound {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.musicOn = false;
    this.nextNote = 0;
    this.step = 0;
  }

  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      const ctx = this.ctx = new AC();
      this.master = ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.7;
      this.master.connect(ctx.destination);
      this.sfxBus = ctx.createGain(); this.sfxBus.gain.value = 1; this.sfxBus.connect(this.master);
      this.musicBus = ctx.createGain(); this.musicBus.gain.value = 0.22; this.musicBus.connect(this.master);
      const n = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const d = n.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      this.noise = n;
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
  }

  setMuted(m) {
    this.muted = m;
    if (this.master) this.master.gain.setTargetAtTime(m ? 0 : 0.7, this.ctx.currentTime, 0.05);
  }

  tone(f, t, dur, { type = 'triangle', vol = 0.2, to = 0, bus } = {}) {
    const c = this.ctx;
    const o = c.createOscillator(), g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f, t);
    if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(bus ?? this.sfxBus);
    o.start(t); o.stop(t + dur + 0.05);
  }

  hiss(t, dur, { vol = 0.3, f = 1200, to = 300, q = 1, type = 'bandpass', bus } = {}) {
    const c = this.ctx;
    const s = c.createBufferSource(); s.buffer = this.noise;
    const fl = c.createBiquadFilter(); fl.type = type; fl.Q.value = q;
    fl.frequency.setValueAtTime(f, t); fl.frequency.exponentialRampToValueAtTime(Math.max(40, to), t + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(fl).connect(g).connect(bus ?? this.sfxBus);
    s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.05);
  }

  play(name, arg = 0) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    switch (name) {
      case 'pick': {
        // hollow wooden "tok", rising as the stack grows
        const f = 520 + Math.min(arg, 24) * 22;
        this.tone(f, t, 0.09, { type: 'sine', vol: 0.28, to: f * 0.7 });
        this.tone(f * 2.4, t, 0.04, { type: 'triangle', vol: 0.06 });
        this.hiss(t, 0.04, { vol: 0.12, f: 2500, to: 1800, q: 3 });
        break;
      }
      case 'lay':
        this.tone(160 + (arg % 4) * 12, t, 0.14, { type: 'sine', vol: 0.35, to: 90 });
        this.hiss(t, 0.08, { vol: 0.25, f: 900, to: 300, q: 1.5 });
        break;
      case 'correct':
        this.tone(784, t, 0.12, { type: 'square', vol: 0.07 });
        this.tone(1175, t + 0.09, 0.25, { type: 'square', vol: 0.07 });
        this.tone(1568, t + 0.09, 0.25, { type: 'sine', vol: 0.12 });
        break;
      case 'wrong':
        this.tone(220, t, 0.18, { type: 'sawtooth', vol: 0.08, to: 180 });
        this.tone(165, t + 0.15, 0.3, { type: 'sawtooth', vol: 0.08, to: 120 });
        break;
      case 'key':
        this.tone(1000, t, 0.04, { type: 'sine', vol: 0.1 });
        break;
      case 'beep':
        this.tone(660, t, 0.18, { type: 'square', vol: 0.08 });
        break;
      case 'go':
        this.tone(988, t, 0.5, { type: 'square', vol: 0.08 });
        this.tone(1319, t, 0.5, { type: 'sine', vol: 0.12 });
        this.hiss(t, 0.35, { vol: 0.15, f: 3000, to: 6000, q: 0.7 });
        break;
      case 'blocked':
        this.tone(300, t, 0.12, { type: 'triangle', vol: 0.15, to: 200 });
        break;
      case 'robo':
        this.tone(880, t, 0.06, { type: 'square', vol: 0.04 });
        this.tone(1320, t + 0.07, 0.06, { type: 'square', vol: 0.04 });
        break;
      case 'win': {
        const seq = [67, 71, 74, 79, 76, 79, 83];
        seq.forEach((n, i) => {
          this.tone(midi(n), t + i * 0.11, 0.35, { type: 'square', vol: 0.06 });
          this.tone(midi(n - 12), t + i * 0.11, 0.35, { type: 'triangle', vol: 0.12 });
        });
        this.tone(midi(91), t + 0.8, 0.9, { type: 'sine', vol: 0.12 });
        break;
      }
      case 'lose': {
        [64, 63, 62, 61].forEach((n, i) => this.tone(midi(n - 12), t + i * 0.28, i === 3 ? 0.9 : 0.3, { type: 'sawtooth', vol: 0.06 }));
        break;
      }
      case 'whoosh':
        this.hiss(t, 0.5, { vol: 0.2, f: 400, to: 2400, q: 0.8 });
        break;
      default:
    }
  }

  // ---- music: a bouncy loop scheduled a little ahead of time ----
  startMusic() { this.musicOn = true; if (this.ctx) this.nextNote = this.ctx.currentTime + 0.1; }
  stopMusic() { this.musicOn = false; }

  tick() {
    if (!this.ctx || !this.musicOn || this.muted) return;
    const bpm = 132, spb = 60 / bpm / 2; // eighth notes
    const chords = [[60, 64, 67], [65, 69, 72], [67, 71, 74], [60, 64, 67], [57, 60, 64], [65, 69, 72], [67, 71, 74], [67, 71, 74]];
    const melody = [72, 74, 76, 79, 76, 74, 72, 74, 77, 76, 74, 72, 74, 76, 74, 71];
    if (this.nextNote < this.ctx.currentTime - 0.1) this.nextNote = this.ctx.currentTime + 0.05;
    while (this.nextNote < this.ctx.currentTime + 0.25) {
      const t = this.nextNote, s = this.step;
      const bar = Math.floor(s / 8) % chords.length;
      const ch = chords[bar];
      if (s % 8 === 0 || s % 8 === 4) this.tone(midi(ch[0] - 24), t, 0.3, { type: 'triangle', vol: 0.3, bus: this.musicBus });
      if (s % 8 === 2 || s % 8 === 6) this.tone(midi(ch[2] - 24), t, 0.2, { type: 'triangle', vol: 0.22, bus: this.musicBus });
      // plucky banjo arpeggio
      const n = ch[s % 3] + (s % 4 === 3 ? 12 : 0);
      this.tone(midi(n), t, 0.16, { type: 'square', vol: 0.035, bus: this.musicBus });
      if (s % 2 === 0 && (s >> 1) % 16 < 12) {
        const m = melody[(s >> 1) % melody.length];
        if (bar % 2 === 0) this.tone(midi(m), t, 0.22, { type: 'sine', vol: 0.12, bus: this.musicBus });
      }
      if (s % 4 === 2) this.hiss(t, 0.05, { vol: 0.06, f: 7000, to: 5000, q: 0.5, type: 'highpass', bus: this.musicBus });
      this.nextNote += spb;
      this.step++;
    }
  }
}
