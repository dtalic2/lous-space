// The on-screen panels: the speed board on the side, the race clock,
// hints, pop-up messages and the results screen.
import { CFG } from './config.js';

const $ = (id) => document.getElementById(id);
const GAUGE_MAX = 40; // km/h at the end of the dial
const ARC = 157;      // length of the gauge arc path (half circle, r = 50)

export const fmtTime = (s) => {
  const m = Math.floor(s / 60), r = s - m * 60;
  return `${m}:${r < 10 ? '0' : ''}${r.toFixed(1)}`;
};

export class Hud {
  constructor() {
    this.cards = ['you', 'ai'].map((k) => ({
      root: $(`sb-${k}`),
      speed: $(`sp-${k}`),
      arc: $(`arc-${k}`),
      needle: $(`needle-${k}`),
      wood: $(`wood-${k}`),
      boost: $(`boost-${k}`),
      bridge: $(`br-${k}`),
      bridgeTxt: $(`brt-${k}`),
      top: $(`top-${k}`),
      score: $(`sc-${k}`),
      state: $(`st-${k}`),
      shown: -1,
    }));
    this.clock = $('clock');
    this.hint = $('hint');
    this.popup = $('popup');
    this.lastHint = '';
    this.hintT = 0;
  }

  show(on) { $('hud').classList.toggle('hidden', !on); }

  update(runners, bridges, raceT, dt) {
    this.clock.textContent = fmtTime(raceT);
    runners.forEach((r, i) => {
      const c = this.cards[i];
      const kmh = r.kmh;
      const shown = Math.round(kmh);
      if (shown !== c.shown) { c.speed.textContent = shown; c.shown = shown; }
      const k = Math.min(1, kmh / GAUGE_MAX);
      c.arc.style.strokeDashoffset = (ARC * (1 - k)).toFixed(1);
      c.needle.style.transform = `rotate(${(180 * k).toFixed(1)}deg)`;
      c.wood.textContent = `${r.stack}/${CFG.carry}`;
      c.boost.textContent = `+${Math.round(r.correct * CFG.boostPerCorrect * 100)}%`;
      const b = bridges[i];
      const pct = Math.round((b.built / CFG.planks) * 100);
      c.bridge.style.transform = `scaleX(${b.built / CFG.planks})`;
      c.bridgeTxt.textContent = `${pct}%`;
      c.top.textContent = (r.topSpeed * 3.6).toFixed(1);
      // speed score = average speed since the maths started, in km/h x 10
      const t = r.finished ? r.finishTime : raceT;
      c.score.textContent = t > 0.5 ? Math.round((r.distance / t) * 36) : 0;
      let st;
      if (r.finished) st = '🏁 Finished!';
      else if (r.lost) st = '😢 Not this time';
      else if (!r.racing) st = '🧮 Doing maths…';
      else if (r.blocked) st = '🪵 Out of wood!';
      else if (r.onBridge && r.stack > 0) st = '🔨 Building';
      else if (r.onBridge) st = '↩️ Going back';
      else if (r.stack >= CFG.carry) st = '🎒 Full! To the bridge';
      else st = '🪵 Grabbing wood';
      if (c.state.textContent !== st) c.state.textContent = st;
      c.root.classList.toggle('lead', false);
    });
    // who's ahead on the bridge
    const a = bridges[0].built, b = bridges[1].built;
    if (a !== b) this.cards[a > b ? 0 : 1].root.classList.add('lead');
    if (this.hintT > 0) {
      this.hintT -= dt;
      if (this.hintT <= 0) this.setHint('');
    }
  }

  setHint(text, hold = 0) {
    if (text === this.lastHint) { if (hold) this.hintT = Math.max(this.hintT, hold); return; }
    this.lastHint = text;
    this.hint.textContent = text;
    this.hint.classList.toggle('on', !!text);
    this.hintT = hold;
  }

  pop(text, cls = '') {
    const p = this.popup;
    p.className = '';
    p.textContent = text;
    void p.offsetWidth;
    p.className = `show ${cls}`;
  }

  countdown(text) {
    const el = $('count');
    el.textContent = text;
    el.classList.remove('go');
    void el.offsetWidth;
    el.classList.add('go');
  }

  results({ winner, player, ai, raceT, level, best, newBest }) {
    const win = winner === player;
    $('res-title').textContent = win ? 'You win! 🏆' : 'Robo wins! 🤖';
    $('res-sub').textContent = win
      ? `You crossed the river first in ${fmtTime(player.finishTime)}.`
      : `Robo crossed first. You built ${player.laid} of ${CFG.planks} planks. So close!`;
    $('results').classList.toggle('lost', !win);
    const rows = [
      ['Speed score', (r) => `<b class="big">${r.score}</b>`],
      ['Average speed', (r) => `${r.avg.toFixed(1)} km/h`],
      ['Top speed', (r) => `${(r.topSpeed * 3.6).toFixed(1)} km/h`],
      ['Time', (r) => (r.finished ? fmtTime(r.finishTime) : '—')],
      ['Maths', (r) => `${'★'.repeat(r.correct)}${'☆'.repeat(CFG.questions - r.correct)}`],
      ['Wood collected', (r) => r.collected],
      ['Planks laid', (r) => `${r.laid}/${CFG.planks}`],
      ['Trips to the bridge', (r) => r.trips],
    ];
    $('res-table').innerHTML = `
      <tr><th></th><th class="you">🧑 You</th><th class="ai">🤖 Robo</th></tr>
      ${rows.map(([k, f]) => `<tr><td>${k}</td><td class="${win ? 'win' : ''}">${f(player)}</td><td class="${!win ? 'win' : ''}">${f(ai)}</td></tr>`).join('')}`;
    $('res-best').innerHTML = [
      best.time ? `Best time (${CFG.levels[level].label}): <b>${fmtTime(best.time)}</b>` : '',
      best.score ? `Best speed score: <b>${best.score}</b>` : '',
      newBest ? '<span class="nb">★ New record! ★</span>' : '',
    ].filter(Boolean).join(' · ');
    $('results').classList.remove('hidden');
  }
}
