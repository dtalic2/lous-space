// The maths sprint: three times-table questions in 20 seconds.
// Every right answer makes your runner 10% faster for the whole race.
import { CFG, randInt } from './config.js';

export function makeQuestions(tables, n = CFG.questions) {
  const [lo, hi] = tables;
  const seen = new Set();
  const out = [];
  while (out.length < n) {
    const a = randInt(lo, hi), b = randInt(2, Math.max(hi, 9));
    const key = Math.min(a, b) + 'x' + Math.max(a, b);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(Math.random() < 0.5 ? { a, b, ans: a * b } : { a: b, b: a, ans: a * b });
  }
  return out;
}

export class Quiz {
  constructor(ui, sound) {
    this.ui = ui;            // DOM refs
    this.sound = sound;
    this.active = false;
    this.onDone = null;
    this.onAnswer = null;

    ui.pad.addEventListener('pointerdown', (e) => {
      const b = e.target.closest('button');
      if (!b || !this.active) return;
      e.preventDefault();
      this.press(b.dataset.k);
      b.classList.add('hit');
      setTimeout(() => b.classList.remove('hit'), 120);
    });
  }

  start(questions) {
    this.qs = questions;
    this.idx = 0;
    this.input = '';
    this.results = [];
    this.active = true;
    this.lock = 0;
    this.ui.root.classList.remove('hidden', 'leaving');
    this.ui.dots.innerHTML = questions.map(() => '<i></i>').join('');
    this.ui.aiDots.innerHTML = questions.map(() => '<i></i>').join('');
    this.show();
  }

  show() {
    const q = this.qs[this.idx];
    this.ui.q.innerHTML = `${q.a} <span>×</span> ${q.b} <span>=</span>`;
    this.ui.a.textContent = this.input || '?';
    this.ui.a.classList.toggle('empty', !this.input);
    this.ui.card.classList.remove('right', 'wrong');
    this.ui.reveal.textContent = '';
    [...this.ui.dots.children].forEach((d, i) => d.classList.toggle('now', i === this.idx));
  }

  key(e) {
    if (!this.active) return false;
    if (/^Digit\d$|^Numpad\d$/.test(e.code)) { this.press(e.code.slice(-1)); return true; }
    if (e.code === 'Backspace') { this.press('del'); return true; }
    if (e.code === 'Enter' || e.code === 'NumpadEnter' || e.code === 'Space') { this.press('ok'); return true; }
    return false;
  }

  press(k) {
    if (this.lock > 0) return;
    if (k === 'del') { this.input = this.input.slice(0, -1); this.sound.play('key'); }
    else if (k === 'ok') { if (this.input) this.submit(); return; }
    else if (this.input.length < 3) { this.input += k; this.sound.play('key'); }
    this.ui.a.textContent = this.input || '?';
    this.ui.a.classList.toggle('empty', !this.input);
  }

  submit() {
    const q = this.qs[this.idx];
    const right = Number(this.input) === q.ans;
    this.results.push(right);
    const dot = this.ui.dots.children[this.idx];
    dot.classList.remove('now');
    dot.classList.add(right ? 'ok' : 'no');
    this.ui.card.classList.add(right ? 'right' : 'wrong');
    this.sound.play(right ? 'correct' : 'wrong');
    if (!right) this.ui.reveal.textContent = `${q.a} × ${q.b} = ${q.ans}`;
    else this.ui.reveal.textContent = '+10% speed!';
    this.onAnswer?.(right);
    this.lock = right ? 0.45 : 1.1;
    this.next = () => {
      this.idx++;
      this.input = '';
      if (this.idx >= this.qs.length) this.finish();
      else this.show();
    };
  }

  // the clock ran out: anything unanswered counts as missed
  timeUp() {
    if (!this.active) return;
    while (this.results.length < this.qs.length) {
      const d = this.ui.dots.children[this.results.length];
      d.classList.remove('now');
      d.classList.add('no');
      this.results.push(false);
    }
    this.next = null;
    this.finish();
  }

  finish() {
    this.active = false;
    this.ui.root.classList.add('leaving');
    setTimeout(() => this.ui.root.classList.add('hidden'), 350);
    this.onDone?.(this.results.filter(Boolean).length);
  }

  hide() {
    this.active = false;
    this.ui.root.classList.add('hidden');
  }

  update(dt, timeLeft) {
    if (!this.active) return;
    this.ui.time.textContent = Math.ceil(Math.max(0, timeLeft));
    this.ui.fill.style.transform = `scaleX(${Math.max(0, timeLeft / CFG.quizTime)})`;
    this.ui.fill.classList.toggle('low', timeLeft < 6);
    if (this.lock > 0) {
      this.lock -= dt;
      if (this.lock <= 0 && this.next) { const n = this.next; this.next = null; n(); }
    }
  }

  aiAnswer(idx, right) {
    const d = this.ui.aiDots.children[idx - 1];
    if (d) d.classList.add(right ? 'ok' : 'no');
  }
}
