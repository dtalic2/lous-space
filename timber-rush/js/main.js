// Timber Rush: answer three times-table questions, then race Robo across the
// wooden board to collect wood and build your bridge over the river.
import * as THREE from 'three';
import { CFG, bridgeEndZ, damp, lerp, clamp } from './config.js';
import { World } from './world.js';
import { Field } from './field.js';
import { Bridge } from './bridge.js';
import { Runner } from './runner.js';
import { AIBrain } from './ai.js';
import { Effects } from './effects.js';
import { Sound } from './audio.js';
import { Input } from './input.js';
import { Quiz, makeQuestions } from './quiz.js';
import { Hud } from './hud.js';

const $ = (id) => document.getElementById(id);
const BLUE = '#2f7bff', ORANGE = '#ff7a1a';

// ------------------------------------------------------------------ saved settings
const SAVE_KEY = 'timber-rush';
const save = (() => {
  try { return { level: 'medium', muted: false, best: {}, ...JSON.parse(localStorage.getItem(SAVE_KEY) || '{}') }; }
  catch { return { level: 'medium', muted: false, best: {} }; }
})();
const persist = () => { try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch { /* private mode */ } };

// ------------------------------------------------------------------ renderer
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
} catch {
  $('error').classList.remove('hidden');
  $('start').classList.add('hidden');
  throw new Error('WebGL not available');
}
const touch = matchMedia('(pointer: coarse)').matches;
const quality = {
  shadow: touch ? 1024 : 2048,
  trees: touch ? 300 : 520,
  tufts: touch ? 900 : 2000,
  flowers: touch ? 280 : 600,
};
renderer.setPixelRatio(Math.min(window.devicePixelRatio, touch ? 1.75 : 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
$('game').prepend(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 1000);

const world = new World(scene, renderer, quality);
const field = new Field(scene);
const bridges = [
  new Bridge(scene, CFG.lanes[0], BLUE, world.tex.plank, world.tex.bark),
  new Bridge(scene, CFG.lanes[1], ORANGE, world.tex.plank, world.tex.bark),
];
const player = new Runner(scene, { id: 0, name: 'You', kind: 'kid', color: BLUE, lane: 0, startX: -2.2 });
const ai = new Runner(scene, { id: 1, name: 'Robo', kind: 'robot', color: ORANGE, lane: 1, startX: 2.2 });
const runners = [player, ai];
player.bridge = bridges[0]; ai.bridge = bridges[1];
const brain = new AIBrain(ai, save.level);
const fx = new Effects(scene, world.tex.dot, world.tex.plank);
const sound = new Sound();
sound.setMuted(save.muted);
const input = new Input($('game'), { base: $('joy'), thumb: $('joy-thumb') });
const hud = new Hud();
const quiz = new Quiz({
  root: $('quiz'), card: $('quiz-card'), q: $('quiz-q'), a: $('quiz-a'), pad: $('pad'),
  dots: $('quiz-dots'), aiDots: $('quiz-ai-dots'), time: $('quiz-time'), fill: $('quiz-fill'), reveal: $('quiz-reveal'),
}, sound);

// arrow on the ground that points where to go next
const guide = (() => {
  const s = new THREE.Shape();
  s.moveTo(0, 0.55); s.lineTo(0.42, 0); s.lineTo(0.18, 0); s.lineTo(0.18, -0.45);
  s.lineTo(-0.18, -0.45); s.lineTo(-0.18, 0); s.lineTo(-0.42, 0); s.closePath();
  const g = new THREE.ShapeGeometry(s);
  g.rotateX(-Math.PI / 2);
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.9, depthWrite: false }));
  m.renderOrder = 5;
  m.visible = false;
  scene.add(m);
  return m;
})();

// ------------------------------------------------------------------ game state
const G = {
  phase: 'menu',     // menu | intro | race | finish | results
  t: 0,
  raceT: 0,
  introT: 0,
  countIdx: -1,
  paused: false,
  winner: null,
  finishT: 0,
  dustT: [0, 0],
  aiSaid: 0,
  hintCooldown: 0,
};

const camState = { pos: new THREE.Vector3(30, 25, 40), look: new THREE.Vector3(0, 0, -10) };

function followTarget(r, outPos, outLook) {
  const portrait = camera.aspect < 0.85;
  const back = portrait ? 13.5 : 11.5, up = portrait ? 13.5 : 10.5;
  // look further ahead on the bridge so you can see where it ends
  const ahead = r.pos.z < 2 ? 6 : 3.5;
  outPos.set(r.pos.x * 0.85, up, r.pos.z + back);
  outLook.set(r.pos.x * 0.92, 0.6, r.pos.z - ahead);
}

function resetRace() {
  field.reset();
  bridges.forEach((b) => b.reset());
  runners.forEach((r) => { r.reset(); r.inFlight = 0; });
  brain.setLevel(save.level);
  brain.reset();
  if (bot) { bot.reset(); player.legs = 1; }
  fx.clear();
  quiz.hide();
  G.raceT = 0;
  G.winner = null;
  G.aiSaid = 0;
  guide.visible = false;
  hud.setHint('');
  $('results').classList.add('hidden');
}

function startGame() {
  sound.unlock();
  resetRace();
  $('start').classList.add('hidden');
  $('pause-menu').classList.add('hidden');
  $('topbar').classList.remove('hidden');
  hud.show(true);
  G.phase = 'intro';
  G.introT = 0;
  G.countIdx = -1;
  G.paused = false;
  input.enabled = false;
  sound.play('whoosh');
}

function beginQuiz() {
  G.phase = 'race';
  G.raceT = 0;
  const qs = makeQuestions(CFG.levels[save.level].tables);
  quiz.start(qs);
  player.char.setMood('think');
  ai.char.setMood('think');
  ai.char.say('…', { border: ORANGE });
  player.char.say('?', { border: BLUE });
  sound.startMusic();
}

quiz.onAnswer = (right) => {
  player.answered++;
  if (right) player.correct++;
  player.char.say(right ? '✓' : '✗', { fg: right ? '#1f9d55' : '#d6334a', border: BLUE });
};
quiz.onDone = (correct) => {
  player.racing = true;
  player.quizDoneAt = G.raceT;
  player.char.setMood('idle');
  setTimeout(() => player.char.say(null), 500);
  input.enabled = true;
  sound.play('go');
  hud.pop(correct ? `GO! +${correct * 10}% speed` : 'GO!', 'go');
  hud.setHint(touch ? 'Press and drag to run over the wood! 👆🪵' : 'Run over the wood to grab it! 🪵', 4);
};

function finishRace(r) {
  G.winner = r;
  G.phase = 'finish';
  G.finishT = 0;
  r.finishTime = G.raceT;
  const other = r === player ? ai : player;
  other.racing = false;
  other.lost = true;
  r.cutscene = true;
  G.podium = new THREE.Vector3(Math.sign(r.laneX) * 1.9, 0, bridgeEndZ() - 3.4);
  input.enabled = false;
  input.release();
  quiz.hide();
  r.char.setMood('cheer');
  other.char.setMood('sad');
  r.char.say(null); other.char.say(null);
  guide.visible = false;
  sound.stopMusic();
  sound.play(r === player ? 'win' : 'lose');
  hud.setHint('');
  hud.pop(r === player ? 'YOU WIN!' : 'ROBO WINS!', r === player ? 'win' : 'lose');
  const fz = bridgeEndZ() - 0.5;
  fx.confettiBurst(r.laneX, 4.2, fz, 220);
}

function showResults() {
  G.phase = 'results';
  $('popup').className = '';
  $('topbar').classList.add('hidden');
  const T = Math.max(0.1, G.raceT);
  for (const r of runners) {
    const time = r.finished ? r.finishTime : T;
    r.avg = (r.distance / Math.max(0.1, time)) * 3.6;
    r.score = Math.round(r.avg * 10);
  }
  const lvl = save.level;
  const best = (save.best[lvl] ??= {});
  let newBest = false;
  if (G.winner === player && (!best.time || player.finishTime < best.time)) { best.time = player.finishTime; newBest = true; }
  if (!best.score || player.score > best.score) { best.score = player.score; newBest = true; }
  persist();
  hud.results({ winner: G.winner, player, ai, raceT: G.raceT, level: lvl, best, newBest });
}

// ------------------------------------------------------------------ menus + buttons
function setLevel(l) {
  save.level = l;
  persist();
  document.querySelectorAll('.lvl').forEach((b) => b.classList.toggle('on', b.dataset.level === l));
}
document.querySelectorAll('.lvl').forEach((b) => b.addEventListener('click', () => { setLevel(b.dataset.level); sound.unlock(); sound.play('key'); }));
setLevel(save.level);

$('btn-play').addEventListener('click', startGame);
$('btn-again').addEventListener('click', startGame);
$('btn-menu').addEventListener('click', toMenu);
$('btn-resume').addEventListener('click', () => setPaused(false));
$('btn-restart').addEventListener('click', startGame);
$('btn-quit').addEventListener('click', toMenu);
$('btn-pause').addEventListener('click', () => setPaused(!G.paused));
const muteBtn = $('btn-mute');
const syncMute = () => { muteBtn.textContent = save.muted ? '🔇' : '🔊'; muteBtn.setAttribute('aria-pressed', String(save.muted)); };
muteBtn.addEventListener('click', () => { save.muted = !save.muted; persist(); sound.unlock(); sound.setMuted(save.muted); syncMute(); });
syncMute();

function toMenu() {
  resetRace();
  G.phase = 'menu';
  G.paused = false;
  sound.stopMusic();
  hud.show(false);
  $('pause-menu').classList.add('hidden');
  $('results').classList.add('hidden');
  $('start').classList.remove('hidden');
  input.enabled = false;
}

function setPaused(p) {
  if (G.phase === 'menu' || G.phase === 'results') return;
  G.paused = p;
  $('pause-menu').classList.toggle('hidden', !p);
  if (p) { input.release(); sound.stopMusic(); } else if (G.phase === 'race') sound.startMusic();
}

input.onKey = (e) => {
  if (!G.paused && quiz.key(e)) { e.preventDefault(); return; }
  if (e.code === 'Escape' || e.code === 'KeyP') setPaused(!G.paused);
  if (e.code === 'Enter' && G.phase === 'menu' && !$('start').classList.contains('hidden')) startGame();
  if (e.code === 'Enter' && G.phase === 'results') startGame();
  if (e.code === 'KeyM') muteBtn.click();
};
document.addEventListener('visibilitychange', () => { if (document.hidden && (G.phase === 'race' || G.phase === 'intro')) setPaused(true); });

// ------------------------------------------------------------------ per-frame logic
function stepRunners(dt) {
  const mv = input.poll();
  if (bot) bot.update(dt, field, bridges[0], ai);
  else player.want.set(mv.x, mv.z);
  brain.update(dt, field, bridges[1], player);

  runners.forEach((r, i) => {
    const other = runners[1 - i];
    const ev = r.step(dt, field, bridges[i], other);
    if (ev.collected) {
      for (const idx of ev.collected) {
        r.inFlight = (r.inFlight || 0) + 1;
        const from = new THREE.Vector3(field.x[idx], 0.12, field.z[idx]);
        fx.woodBurst(from.x, from.z, 4);
        fx.fly(from, (out) => r.char.stackTop(out), {
          dur: 0.26,
          done: () => { r.inFlight = Math.max(0, r.inFlight - 1); r.refreshStack(); },
        });
        if (r === player) sound.play('pick', r.stack);
      }
      r.refreshStack();
    }
    if (ev.laid) {
      fx.woodBurst(ev.laid.x, ev.laid.z, 3);
      fx.dust(ev.laid.x, ev.laid.z, 0.6);
      if (r === player) sound.play('lay', r.laid);
      r.refreshStack();
    }
    if (ev.finished && !G.winner) finishRace(r);
    // dust behind running feet
    G.dustT[i] -= dt;
    if (r.speed > 3 && G.dustT[i] <= 0 && !r.onBridge) {
      G.dustT[i] = 0.09;
      fx.dust(r.pos.x - r.vel.x * 0.05, r.pos.z - r.vel.z * 0.05, 0.35);
    }
  });
}

function updateGuidance(dt) {
  const r = player, b = bridges[0];
  const need = CFG.planks - b.built;
  let target = null, hint = null;
  if (!r.racing || r.finished) { guide.visible = false; return; }
  if (r.blocked || (r.onBridge && r.stack === 0 && !b.done)) {
    target = new THREE.Vector3(r.pos.x, 0, CFG.fieldZ0 + 2);
    hint = 'Out of wood! Go back for more ⬇️';
  } else if (!r.onBridge && r.stack > 0 && (r.stack >= CFG.carry || r.stack >= need)) {
    target = new THREE.Vector3(r.laneX, 0, CFG.shoreZ - 1);
    hint = r.stack >= need ? 'That\'s enough wood to finish! Go! ⬆️' : 'Your back is full! Build your bridge ⬆️';
  } else if (b.done && !r.finished) {
    target = new THREE.Vector3(r.laneX, 0, bridgeEndZ() - 2);
    hint = 'The bridge is done! Run to the finish! 🏁';
  } else if (r.onBridge && r.stack > 0) {
    hint = 'Keep running to lay planks 🔨';
  }
  if (hint) hud.setHint(hint, 0.5);
  if (r.blocked && G.hintCooldown <= 0) { sound.play('blocked'); G.hintCooldown = 1.2; r.char.setMood('stuck'); }
  if (!r.blocked && r.char.mood === 'stuck') r.char.setMood('idle');
  G.hintCooldown -= dt;
  if (target) {
    const dx = target.x - r.pos.x, dz = target.z - r.pos.z;
    const d = Math.hypot(dx, dz);
    if (d > 1.2) {
      guide.visible = true;
      const k = 1.5 + Math.sin(G.t * 6) * 0.15;
      guide.position.set(r.pos.x + (dx / d) * k, 0.09, r.pos.z + (dz / d) * k);
      guide.rotation.y = Math.atan2(-dx, -dz);
      guide.material.color.set(BLUE).lerp(new THREE.Color('#ffffff'), 0.35 + Math.sin(G.t * 6) * 0.2);
      return;
    }
  }
  guide.visible = false;
}

function updateAIQuiz() {
  if (ai.racing) return;
  const answers = brain.updateQuiz(G.raceT);
  for (const a of answers) {
    quiz.aiAnswer(a.idx, a.right);
    ai.char.say(a.right ? '✓' : '✗', { fg: a.right ? '#1f9d55' : '#d6334a', border: ORANGE });
    sound.play('robo');
  }
  if (brain.quizDone) {
    ai.racing = true;
    ai.quizDoneAt = G.raceT;
    ai.char.setMood('idle');
    setTimeout(() => ai.char.say(null), 600);
    if (!player.racing) hud.setHint('Robo is off! Quick! 🏃', 2.5);
  }
}

function updateCamera(dt) {
  const p = new THREE.Vector3(), l = new THREE.Vector3();
  if (G.phase === 'menu') {
    const a = G.t * 0.07;
    p.set(Math.sin(a) * 42, 24, -18 + Math.cos(a) * 42);
    l.set(0, 0, -16);
    camState.pos.lerp(p, 1 - Math.exp(-2 * dt));
    camState.look.lerp(l, 1 - Math.exp(-2 * dt));
  } else if (G.phase === 'intro') {
    followTarget(player, p, l);
    const k = Math.min(1, G.introT / 2.4);
    const e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
    const a = new THREE.Vector3(14, 20, bridgeEndZ() - 14), la = new THREE.Vector3(0, 0, -10);
    camState.pos.lerpVectors(a, p, e);
    camState.look.lerpVectors(la, l, e);
  } else if (G.phase === 'finish' || G.phase === 'results') {
    // look back at the winner from the far bank, with the bridges behind them
    const w = G.winner;
    // swing around on the outer side so the trophy never blocks the view
    const a = Math.sign(w.laneX) * (0.75 + Math.sin(G.t * 0.3) * 0.3);
    p.set(w.pos.x + Math.sin(a) * 7.5, 3.2, w.pos.z - Math.cos(a) * 7.5);
    l.set(w.pos.x * 0.6, 1.3, w.pos.z + 0.5);
    camState.pos.lerp(p, 1 - Math.exp(-2.5 * dt));
    camState.look.lerp(l, 1 - Math.exp(-3 * dt));
  } else {
    followTarget(player, p, l);
    camState.pos.lerp(p, 1 - Math.exp(-5 * dt));
    camState.look.lerp(l, 1 - Math.exp(-6 * dt));
  }
  camera.position.copy(camState.pos);
  camera.lookAt(camState.look);
  world.follow(G.phase === 'menu' ? new THREE.Vector3(0, 0, -12) : camState.look);
}

const COUNT = ['3', '2', '1', 'MATHS!'];

// test hooks: ?fast=N runs N simulation steps per frame, ?bot=level lets an AI drive you
const params = new URLSearchParams(location.search);
const SPEEDUP = Math.max(1, Math.min(40, Number(params.get('fast')) || 1));
const botLevel = CFG.levels[params.get('bot')] ? params.get('bot') : null;
const bot = botLevel ? new AIBrain(player, botLevel) : null;
if (bot) player.legs = 1;

function simulate(dt) {
  G.t += dt;
  if (G.phase === 'intro') {
    G.introT += dt;
    const ci = Math.floor((G.introT - 2.4) / 0.75);
    if (ci >= 0 && ci !== G.countIdx && ci < COUNT.length) {
      G.countIdx = ci;
      hud.countdown(COUNT[ci]);
      sound.play(ci < 3 ? 'beep' : 'go');
      if (ci === 3) beginQuiz();
    }
  } else if (G.phase === 'race') {
    G.raceT += dt;
    quiz.update(dt, CFG.quizTime - G.raceT);
    if (!player.racing && G.raceT >= CFG.quizTime) quiz.timeUp();
    if (bot && quiz.active && quiz.lock <= 0) {
      const q = quiz.qs[quiz.idx];
      if (G.raceT > (quiz.idx + 1) * 2.5) { quiz.input = String(q.ans); quiz.submit(); }
    }
    updateAIQuiz();
    stepRunners(dt);
    updateGuidance(dt);
  } else if (G.phase === 'finish') {
    G.finishT += dt;
    // the winner jogs up to the trophy, then turns to celebrate
    const w = G.winner;
    if (w.cutscene) {
      const dx = G.podium.x - w.pos.x, dz = G.podium.z - w.pos.z, d = Math.hypot(dx, dz);
      if (d < 0.3 || G.finishT > 2.5) { w.cutscene = false; w.want.set(0, 0); w.char.setMood('cheer'); }
      else w.want.set((dx / d) * Math.min(1, d), (dz / d) * Math.min(1, d));
      if (w.char.mood === 'cheer' && w.cutscene) w.char.setMood('idle');
    } else {
      // face the camera (north side) while cheering
      w.facing += (Math.atan2(Math.sin(Math.PI - w.facing), Math.cos(Math.PI - w.facing))) * (1 - Math.exp(-6 * dt));
    }
    runners.forEach((r, i) => r.step(dt, field, bridges[i], runners[1 - i]));
    if (Math.random() < dt * 3) fx.confettiBurst(G.winner.pos.x + (Math.random() - 0.5) * 6, 5, G.winner.pos.z - 2, 30);
    if (G.finishT > 3.2) showResults();
  } else if (G.phase === 'results' || G.phase === 'menu') {
    runners.forEach((r, i) => r.step(dt, field, bridges[i], runners[1 - i]));
  }
  field.update(dt, (i) => { if (G.phase === 'race' && Math.random() < 0.25) fx.sparkle(field.x[i], 0.3, field.z[i], 3); });
  bridges.forEach((b) => b.update(dt));
  fx.update(dt, world.chimney);
  world.update(dt, camera);
}

let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  sound.tick();
  if (!G.paused) {
    for (let i = 0; i < SPEEDUP; i++) simulate(SPEEDUP > 1 ? 1 / 30 : dt);
    if (G.phase !== 'menu') hud.update(runners, bridges, G.raceT, dt);
  }
  updateCamera(G.paused ? 0 : (SPEEDUP > 1 ? 0.1 : dt));
  renderer.render(scene, camera);
}

function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h);
  camera.aspect = w / h;
  camera.fov = camera.aspect < 0.85 ? 62 : 50;
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);
resize();
requestAnimationFrame(frame);

// for automated checks
window.__timber = { G, player, ai, bridges, field, brain, startGame, CFG, showResults, setLevel, camState };
