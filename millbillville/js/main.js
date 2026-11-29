// Millbillville: start-up, the main loop, and how everything talks to everything else.
import * as THREE from 'three';
import * as GEN from './gen.js';
import { World } from './world.js';
import { Nature } from './nature.js';
import { buildVillages } from './villages.js';
import { Life } from './life.js';
import { Player } from './player.js';
import { Economy } from './economy.js';
import { Quests } from './quests.js';
import { BuildSystem } from './build.js';
import { UI } from './ui.js';
import { Audio } from './audio.js';
import { Input } from './input.js';
import { Particles } from './particles.js';
import { SpatialHash } from './spatial.js';
import { setMaterialTime } from './models.js';
import { setRocketParts } from './buildings.js';
import { animatePerson } from './characters.js';
import { readSave, writeSave, clearSave, readSettings, writeSettings, packBits, unpackBits } from './save.js';
import { TIPS, ERAS, TRADES, NPCS, RES, BUILDINGS } from './content.js';

const QUALITY = {
  low: { shadows: 0, pixel: 1.0, view: 300, fog: 0.0032, grass: 0 },
  medium: { shadows: 1024, pixel: 1.5, view: 390, fog: 0.0025, grass: 7 },
  high: { shadows: 2048, pixel: 2, view: 560, fog: 0.0019, grass: 5 },
};
const FOG_N = 140;
const DEBUG = new URLSearchParams(location.search).has('debug');

const $ = (s) => document.querySelector(s);
const tick = () => new Promise((r) => setTimeout(r, 0));
const rnd = (a, b) => a + Math.random() * (b - a);

// ---------------------------------------------------------------------------
// Renderer
// ---------------------------------------------------------------------------
const settings = readSettings();
const touch = matchMedia('(pointer: coarse)').matches;
const qParam = new URLSearchParams(location.search).get('q');
let qualityName = QUALITY[qParam] ? qParam : settings.quality ?? (touch ? 'medium' : 'high');
const quality = { ...QUALITY[qualityName] };

let renderer;
try {
  renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
} catch (err) {
  $('#loading').classList.add('hidden');
  $('#nogl').classList.remove('hidden');
  throw err;
}
renderer.setPixelRatio(Math.min(window.devicePixelRatio, quality.pixel));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = quality.shadows > 0;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.domElement.className = 'view';
$('#app').prepend(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(50, window.innerWidth / window.innerHeight, 0.3, 4000);

// ---------------------------------------------------------------------------
// The game object everything shares
// ---------------------------------------------------------------------------
const game = {
  scene, camera, renderer, settings, quality, qualityName,
  colliders: new SpatialHash(10),
  platforms: [], smoke: [], sails: [], buildingSpots: [], fires: [],
  time: 0, playTime: 0, paused: false, state: 'loading',
  fogN: FOG_N, explored: new Uint8Array(FOG_N * FOG_N),
  listeners: {},
  emit(evt, data) { for (const fn of this.listeners[evt] ?? []) fn(data); },
  on(evt, fn) { (this.listeners[evt] ??= []).push(fn); },
  blockedAt(x, z) {
    let hit = false;
    this.colliders.query(x, z, 1.5, (o) => {
      if (hit || o.off || o.nature) return;
      if (o.r !== undefined) { if (Math.hypot(x - o.x, z - o.z) < o.r + 0.5) hit = true; return; }
      const c = Math.cos(o.rot || 0), s = Math.sin(o.rot || 0);
      const dx = x - o.x, dz = z - o.z;
      if (Math.abs(dx * c - dz * s) < o.hw + 0.5 && Math.abs(dx * s + dz * c) < o.hd + 0.5) hit = true;
    });
    return hit;
  },
  exploredFrac() { let n = 0; for (const v of this.explored) n += v; return n / this.explored.length; },
};
game.input = new Input(renderer.domElement);
game.audio = new Audio(settings);
if (DEBUG) window.__hv = game;

$('#load-tip').textContent = '💡 ' + TIPS[Math.floor(Math.random() * TIPS.length)];

// ---------------------------------------------------------------------------
// Start-up
// ---------------------------------------------------------------------------
async function boot() {
  const ui0 = (p, t) => { $('#load-fill').style.width = `${Math.round(p * 100)}%`; if (t) $('#load-text').textContent = t; };
  const progress = async (p, t) => { ui0(p * 0.8, t); await tick(); };

  game.world = new World(scene, renderer, quality);
  await game.world.build(progress);
  ui0(0.82, 'Building the villages');
  await tick();
  game.villageData = buildVillages(game);
  for (const s of game.villageData.sails) scene.add(s.mesh);
  game.sails.push(...game.villageData.sails);
  game.smoke.push(...game.villageData.smoke.map((p) => ({ p })));
  game.fires = game.villageData.fires;
  game.platforms.push(...game.villageData.platforms);
  ui0(0.88, 'Planting the forests');
  await tick();
  game.nature = new Nature(scene, game.world, quality);
  game.nature.colliders = game.colliders;
  game.nature.clearings = game.villageData.clearings;
  game.nature.scatter();
  ui0(0.94, 'Growing the flowers');
  await tick();
  game.nature.buildMeshes();
  game.particles = new Particles(scene);
  game.particles.setScale(renderer.domElement.height);
  ui0(0.97, 'Waking the villagers');
  await tick();
  game.life = new Life(game, game.villageData);
  game.economy = new Economy(game);
  game.quests = new Quests(game);
  game.build = new BuildSystem(game);
  game.build.setTownHall(0);
  const home = GEN.HOME;
  game.player = new Player(game, { name: 'Lou', cls: 'farmer', skin: 0, hair: 2 }, { x: home.x + 2, z: home.z + 6, yaw: 0 });
  game.ui = new UI(game);
  game.ui.buildMapImage();
  ui0(1, 'Ready!');
  wireEvents();
  window.addEventListener('resize', onResize);
  game.state = 'title';
  const save = readSave();
  game.ui.showTitle(save, () => startGame(save), (profile) => newGame(profile));
  renderer.setAnimationLoop(frame);
}

function onResize() {
  renderer.setSize(window.innerWidth, window.innerHeight);
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  game.particles?.setScale(renderer.domElement.height);
}

game.setQuality = (name) => {
  qualityName = game.qualityName = name;
  Object.assign(quality, QUALITY[name]);
  settings.quality = name;
  writeSettings(settings);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, quality.pixel));
  onResize();
  const sun = game.world.sun;
  renderer.shadowMap.enabled = quality.shadows > 0;
  sun.castShadow = quality.shadows > 0;
  if (sun.castShadow) {
    sun.shadow.mapSize.set(quality.shadows, quality.shadows);
    sun.shadow.map?.dispose();
    sun.shadow.map = null;
    const s = 55;
    Object.assign(sun.shadow.camera, { left: -s, right: s, top: s, bottom: -s, near: 1, far: 600 });
    sun.shadow.camera.updateProjectionMatrix();
  }
  scene.traverse((o) => { if (o.material) o.material.needsUpdate = true; });
  scene.fog.density = quality.fog;
  game.ui.toast('Graphics updated. Grass detail changes next time you load.');
};

game.previewProfile = (profile) => {
  game.player.profile = { ...profile };
  game.player.buildModel();
  game.previewing = true;
};

function newGame(profile) {
  clearSave();
  game.player.profile = profile;
  game.player.buildModel();
  const home = GEN.HOME;
  game.player.pos.set(home.x + 2, GEN.groundAt(home.x + 2, home.z + 6), home.z + 6);
  game.player.yaw = Math.PI;
  game.player.cam.yaw = 0;
  game.world.dayTime = 0.33;
  game.quests.start('m1');
  begin();
  setTimeout(() => {
    game.ui.banner(`<div class="kicker">Welcome</div><div class="ico">🌾</div><h2>Welcome to Millbillville, ${profile.name.replace(/[<>&"]/g, '')}!</h2>
      <p style="font:1.05rem/1.5 var(--serif)">This sleepy windmill village is yours to grow. Gather wood and stone, build homes and farms, and discover new ideas, all the way from windmills to the stars.</p>
      <p class="lead">${game.input.touch ? 'Drag on the left to walk, drag on the right to look around. Tap the yellow button to do things.' : 'WASD to walk, drag the mouse to look around, E to do things. Press B to build.'}</p>
      <p><b>Elder Rowan</b> has your first quest. Start by chopping some trees!</p>
      <button class="btn primary" data-act="banner-ok">Let's go!</button>`);
    game.paused = true;
  }, 300);
  game.save();
}

function startGame(save) {
  const g = game;
  g.player.profile = save.profile;
  g.player.buildModel();
  g.economy.load(save.eco);
  for (const rec of save.eco.buildings) {
    g.build.spawn(rec);
    g.economy.buildings.push(rec);
  }
  g.quests.load(save.quests);
  for (const id of save.chests ?? []) {
    const c = g.villageData.chests.find((x) => x.id === id);
    if (c) { c.opened = true; c.lid.rotation.x = -1.9; }
  }
  g.explored = unpackBits(save.fog ?? '', FOG_N * FOG_N);
  g.ui.buildMapImage();
  g.player.pos.set(save.player.x, g.player.groundHeight(save.player.x, save.player.z), save.player.z);
  g.player.yaw = save.player.yaw ?? 0;
  g.player.cam.yaw = g.player.yaw + Math.PI;
  g.world.dayTime = save.day ?? 0.35;
  g.playTime = save.playTime ?? 0;
  g.build.setTownHall(g.economy.era);
  if (g.rocket) setRocketParts(g.rocket, g.economy.rocketParts);
  if (g.economy.launched) { g.player.profile.crown = true; g.player.buildModel(); }
  begin();
  g.ui.toast(`Welcome back, ${save.profile.name}!`, 'good');
}

function begin() {
  game.state = 'play';
  game.previewing = false;
  game.ui.hideTitle();
  game.ui.showHUD(true);
  game.audio.unlock();
  game.player.model.position.copy(game.player.pos);
  game.ui.log('<b>Millbillville</b>: The windmills creak a cheerful hello.');
}

game.save = () => {
  if (game.state !== 'play' && game.state !== 'launch') return;
  const p = game.player;
  writeSave({
    v: 1, t: Date.now(), profile: p.profile,
    player: { x: p.pos.x, z: p.pos.z, yaw: p.yaw },
    eco: game.economy.serialize(), quests: game.quests.serialize(),
    chests: game.villageData.chests.filter((c) => c.opened).map((c) => c.id),
    fog: packBits(game.explored), day: game.world.dayTime, playTime: game.playTime,
  });
};
game.resetSave = () => { clearSave(); location.reload(); };
window.addEventListener('pagehide', () => game.save());
document.addEventListener('visibilitychange', () => { if (document.hidden) game.save(); });

// ---------------------------------------------------------------------------
// Events between systems
// ---------------------------------------------------------------------------
function wireEvents() {
  const g = game;
  g.on('era', (era) => {
    g.build.setTownHall(era);
    g.audio.era = era;
    g.audio.sfx('era');
    g.ui.eraBanner(era);
    g.paused = true;
    fireworks(GEN.HOME.x, GEN.HOME.z - 10);
    g.ui.log(`<b>Millbillville</b> has entered the <b>${ERAS[era].name}</b>!`);
    g.save();
  });
  g.on('tech', () => g.save());
  g.on('built', (rec) => { g.ui.log(`You built a <b>${BUILDINGS[rec.type].name}</b>.`); });
  g.on('rocket', (n) => { if (g.rocket) setRocketParts(g.rocket, n); });
  g.on('quest', (d) => { if (d.finished) g.save(); });
}

game.advanceEra = () => {
  if (game.economy.advance()) game.ui.close();
};

game.trade = (arg) => {
  const [npc, i] = arg.split(':');
  const [give, get] = TRADES[npc][+i];
  if (!game.economy.pay(give)) return;
  game.economy.give(get);
  game.audio.sfx('coin');
  game.ui.toast(`Traded! ${Object.entries(get).map(([k, v]) => `+${v} ${RES[k].icon}`).join(' ')}`, 'good');
};

game.celebrate = (x, z) => {
  const y = GEN.groundAt(x, z) + 2.5;
  game.particles.burst('star', x, y, z, 24, { color: [0xffd23a, 0xfff2a0, 0xffffff], size: 0.6, speed: 4, up: 5, gravity: 6, life: 1.3 });
};

function fireworks(x, z) {
  for (let k = 0; k < 6; k++) {
    setTimeout(() => {
      const fx = x + rnd(-25, 25), fz = z + rnd(-25, 25), fy = GEN.groundAt(fx, fz) + rnd(30, 45);
      const col = [[0xff6a5a, 0xffd23a], [0x7fd8ff, 0xffffff], [0xc89af0, 0xffd23a], [0x7fe07a, 0xffffff]][k % 4];
      game.particles.burst('star', fx, fy, fz, 50, { color: col, size: 1.8, speed: 14, up: 4, gravity: 5, life: 1.8 });
      game.audio.sfx('boom');
    }, k * 450);
  }
}

game.useBuilding = (rec, what) => {
  const p = game.player;
  if (what === 'horse' && rec.horse) {
    p.pos.set(rec.horse.position.x, rec.horse.position.y, rec.horse.position.z);
    p.mountHorse(rec.horse);
    game.ui.toast('🐴 Giddy up! Hold Shift (or 🏃) to gallop. E to get off.', 'good');
  } else if (what === 'boat' && rec.dock) {
    // find open water past the end of the pier
    const f = [Math.sin(rec.rot), Math.cos(rec.rot)];
    let spot = null;
    for (let d = 2; d < 30; d++) {
      const x = rec.dock[0] + f[0] * d, z = rec.dock[2] + f[1] * d;
      if (GEN.groundAt(x, z) < -0.8) { spot = [x, z]; break; }
    }
    if (!spot) { game.ui.toast('The water is too shallow here for the boat.', 'warn'); return; }
    p.boardBoat(spot[0], spot[1]);
    p.yaw = rec.rot;
    game.ui.toast('⛵ Anchors aweigh! Steer like walking. E near the shore to get off.', 'good');
  } else if (what === 'plane' && rec.plane) {
    rec.plane.visible = false;
    game.parkedPlane = rec.plane;
    p.takeOff(rec.planeAt[0], rec.planeAt[2], rec.rot + Math.PI / 2);
    game.ui.toast('✈️ Up we go! A/D to turn, W/S to dive and climb, Shift for speed, E to land.', 'good');
  } else if (what === 'rocket') {
    game.ui.open('rocket');
  }
};

// ---------------------------------------------------------------------------
// Interacting with the world (the E key)
// ---------------------------------------------------------------------------
const TREE_NAMES = { oak: 'tree', autumn: 'tree', cypress: 'cypress', pine: 'pine', snowpine: 'pine', palm: 'palm', umbrella: 'tree' };
const LEAF_COLORS = { oak: [0x5f9e3e, 0x7ab84e], autumn: [0xe07b2e, 0xf0a038, 0xd2582a], cypress: [0x3d6b3a], pine: [0x3f7a4c], snowpine: [0x3b6e4a, 0xffffff], palm: [0x5aa848], umbrella: [0x6a9b44] };

function findTarget() {
  const g = game, p = g.player;
  if (p.mode === 'boat' || p.mode === 'horse') return { kind: 'dismount', label: p.mode === 'boat' ? 'Get out of the boat' : 'Get off the horse' };
  if (p.mode === 'plane') return { kind: 'dismount', label: 'Land the plane' };
  if (p.mode === 'swim') return null;
  const x = p.pos.x, z = p.pos.z;
  const f = p.facing;
  let best = null, bs = Infinity;
  const consider = (t, d, tx, tz) => {
    const dx = tx - x, dz = tz - z, l = Math.hypot(dx, dz) || 1;
    const dot = (dx / l) * f.x + (dz / l) * f.z;
    const s = d - dot * 0.9 + (t.prio ?? 0);
    if (s < bs) { bs = s; best = t; }
  };
  const npc = g.life.nearestNpc(x, z, 3.4);
  if (npc) consider({ kind: 'npc', npc, label: `Talk to ${npc.name}`, prio: -1.2 }, Math.hypot(npc.x - x, npc.z - z), npc.x, npc.z);
  for (const c of g.villageData.chests) {
    if (c.opened) continue;
    const d = Math.hypot(c.x - x, c.z - z);
    if (d < 2.6) consider({ kind: 'chest', chest: c, label: 'Open the treasure chest', prio: -1 }, d, c.x, c.z);
  }
  for (const s of g.villageData.signs) {
    const d = Math.hypot(s.x - x, s.z - z);
    if (d < 2.4) consider({ kind: 'sign', sign: s, label: 'Read the signpost' }, d, s.x, s.z);
  }
  const an = g.life.nearestAnimal(x, z, 2.8);
  if (an && !an.water) consider({ kind: 'pet', animal: an, label: `Pet the ${an.kind}` }, Math.hypot(an.model.position.x - x, an.model.position.z - z), an.model.position.x, an.model.position.z);
  const it = g.nature.nearest(x, z, 1.9);
  if (it) {
    const label = it.type === 'tree' ? `Chop the ${TREE_NAMES[it.kind] ?? 'tree'}` : it.type === 'rock' ? 'Mine the rock' : 'Pick berries';
    consider({ kind: it.type, item: it, label }, Math.hypot(it.x - x, it.z - z) - (it.r ?? 0), it.x, it.z);
  }
  for (const b of g.buildingSpots) {
    const d = Math.hypot(b.x - x, b.z - z) - b.r;
    if (d < 1.2) {
      const rec = b.rec;
      if (rec.type === 'stable' && rec.horse?.visible) consider({ kind: 'horse', rec, label: 'Ride the horse', prio: -0.3 }, d, b.x, b.z);
      else consider({ kind: 'building', rec, label: `${BUILDINGS[rec.type].name}`, sub: 'see details', prio: 0.6 }, d + 1, b.x, b.z);
    }
  }
  // fishing: water right in front of you
  if (!best || bs > 1.5) {
    const wx = x + f.x * 2.6, wz = z + f.z * 2.6;
    if (GEN.groundAt(wx, wz) < -0.5 && p.groundHeight(x, z) > -0.4) consider({ kind: 'fish', label: 'Fish', prio: 0.5 }, 2.5, wx, wz);
  }
  return best;
}

function interact(t) {
  const g = game, p = g.player, e = g.economy;
  const pf = 1;
  switch (t.kind) {
    case 'dismount': { const msg = p.dismount(); if (msg) g.ui.toast(msg, 'warn'); else if (g.parkedPlane && p.mode === 'walk') { g.parkedPlane.visible = true; g.parkedPlane = null; } break; }
    case 'npc': g.ui.talk(t.npc); g.audio.sfx('click'); break;
    case 'sign': g.ui.toast(`🪧 ${t.sign.text}`); break;
    case 'building': g.ui.open('building', t.rec); break;
    case 'horse': g.useBuilding(t.rec, 'horse'); break;
    case 'tree': {
      const it = t.item;
      p.yaw = Math.atan2(it.x - p.pos.x, it.z - p.pos.z);
      g.audio.sfx('chop');
      const ch = setInterval(() => g.audio.sfx('chop'), 330);
      p.startAction('chop', 1.0, () => {
        clearInterval(ch);
        if (it.gone) return;
        g.nature.take(it, { regrowIn: 140 });
        const n = 3 + Math.round(it.s * 1.5);
        e.give({ wood: n }, pf);
        e.bump('wood_gathered', n);
        g.ui.gain(`+${n} 🪵`);
        g.ui.flashRes('wood');
        g.particles.burst('leaf', it.x, it.y + 3, it.z, 18, { color: LEAF_COLORS[it.kind] ?? [0x5f9e3e], size: 0.5, speed: 3, up: 2, gravity: 3, life: 1.6 });
      }, 'axe');
      break;
    }
    case 'rock': {
      const it = t.item;
      p.yaw = Math.atan2(it.x - p.pos.x, it.z - p.pos.z);
      g.audio.sfx('mine');
      const ch = setInterval(() => g.audio.sfx('mine'), 400);
      p.startAction('mine', 1.2, () => {
        clearInterval(ch);
        if (it.gone) return;
        g.nature.take(it, { regrowIn: 200 });
        const n = 2 + Math.round(it.s * 1.5);
        const gain = { stone: n };
        if (e.techs.has('mining') && (it.mountain || Math.random() < 0.35)) gain.iron = 1 + Math.floor(Math.random() * 2);
        if (Math.random() < 0.12) gain.gold = 3;
        e.give(gain);
        e.bump('stone_gathered', n);
        g.ui.gain(Object.entries(gain).map(([k, v]) => `+${v} ${RES[k].icon}`).join(' '));
        g.ui.flashRes('stone');
        g.particles.burst('puff', it.x, it.y + 0.8, it.z, 10, { color: 0xb8b0a2, size: 0.8, speed: 2.5, up: 2, gravity: 4, life: 0.9 });
      }, 'pick');
      break;
    }
    case 'berry': {
      const it = t.item;
      p.startAction('pick', 0.6, () => {
        if (it.gone) return;
        g.nature.take(it, { regrowIn: 90 });
        const n = Math.round(4 * (1 + (p.cls.bonus.food ?? 0)));
        e.give({ food: n });
        e.bump('food_gathered', n);
        g.audio.sfx('pick');
        g.ui.gain(`+${n} 🌾`);
        g.particles.burst('puff', it.x, it.y + 0.8, it.z, 8, { color: 0xd2334a, size: 0.35, speed: 2, up: 2, gravity: 4, life: 0.7 });
      }, 'basket');
      break;
    }
    case 'fish': {
      p.startAction('fish', 2.4, () => {
        if (Math.random() < 0.75) {
          const n = 3 + Math.floor(Math.random() * 4);
          e.give({ food: n });
          e.bump('fish');
          g.audio.sfx('fish');
          g.ui.gain(`🐟 +${n} 🌾`);
          const f = p.facing;
          g.particles.burst('puff', p.pos.x + f.x * 3, 0.2, p.pos.z + f.z * 3, 10, { color: 0xffffff, size: 0.6, speed: 2, up: 3, gravity: 8, life: 0.8 });
        } else g.ui.gain('It got away!');
      }, 'rod');
      g.audio.sfx('splash');
      break;
    }
    case 'pet': {
      const a = t.animal;
      p.yaw = Math.atan2(a.model.position.x - p.pos.x, a.model.position.z - p.pos.z);
      a.petted = 2.5;
      p.startAction('pet', 0.9, () => {
        g.particles.burst('heart', a.model.position.x, a.model.position.y + 1.4, a.model.position.z, 6, { color: [0xff6a8a, 0xff9ab0], size: 0.7, speed: 1, up: 2.5, gravity: 0.5, life: 1.4 });
        g.audio.sfx('pet');
        if (!a.lastPet || g.time - a.lastPet > 30) { e.bump('pets'); a.lastPet = g.time; }
      });
      break;
    }
    case 'chest': {
      const c = t.chest;
      c.opened = true;
      const bonus = 1 + (p.cls.bonus.chest ?? 0);
      const extra = [{ wood: 25 }, { stone: 25 }, { food: 25 }, { knowledge: 15 }, ...(e.era >= 1 ? [{ iron: 12 }] : [])];
      const gain = { gold: Math.round(rnd(20, 40)), ...extra[Math.floor(Math.random() * extra.length)] };
      e.give(gain, bonus);
      e.bump('chests');
      g.audio.sfx('chest');
      g.ui.gain(Object.entries(gain).map(([k, v]) => `+${Math.round(v * bonus)} ${RES[k].icon}`).join(' '));
      g.particles.burst('star', c.x, c.y + 1, c.z, 20, { color: [0xffd23a, 0xfff2a0], size: 0.5, speed: 2.5, up: 4, gravity: 5, life: 1.2 });
      g.save();
      break;
    }
    default: break;
  }
}

// ---------------------------------------------------------------------------
// Exploring
// ---------------------------------------------------------------------------
function explore() {
  const g = game, p = g.player.pos;
  const r = (g.player.mode === 'plane' ? 150 : 65) * (1 + (g.player.cls.bonus.reveal ?? 0));
  const cell = GEN.SIZE / FOG_N;
  const ci = Math.floor((p.x + GEN.HALF) / cell), cj = Math.floor((p.z + GEN.HALF) / cell);
  const rc = Math.ceil(r / cell);
  for (let j = cj - rc; j <= cj + rc; j++) {
    for (let i = ci - rc; i <= ci + rc; i++) {
      if (i < 0 || j < 0 || i >= FOG_N || j >= FOG_N) continue;
      const k = j * FOG_N + i;
      if (g.explored[k]) continue;
      if ((i - ci) ** 2 + (j - cj) ** 2 <= rc * rc) { g.explored[k] = 1; g.ui.reveal(i, j); }
    }
  }
  const e = g.economy;
  for (const v of GEN.VILLAGES) {
    if (e.discovered.has(v.id) || Math.hypot(v.x - p.x, v.z - p.z) > 48) continue;
    e.discovered.add(v.id);
    e.give({ gold: 15, knowledge: 15 });
    g.audio.sfx('discover');
    g.ui.banner(`<div class="kicker">Village discovered</div><div class="ico">🏘️</div><h2>${v.name}</h2><p style="font:1.05rem/1.5 var(--serif)">${v.blurb}</p><p class="gives">🪙 15 &nbsp;📜 15</p><p class="lead">Talk to the people here. Some of them need your help!</p><button class="btn primary" data-act="banner-ok">Hello, ${v.name}!</button>`);
    g.paused = true;
    g.ui.log(`You arrived in <b>${v.name}</b>.`);
    g.save();
  }
  for (const l of g.villageData.landmarks) {
    if (e.discovered.has(l.id) || Math.hypot(l.x - p.x, l.z - p.z) > 24) continue;
    e.discovered.add(l.id);
    e.give(l.reward);
    g.audio.sfx('discover');
    g.ui.toast(`🗺️ Discovered: ${l.name}!  ${Object.entries(l.reward).map(([k, v]) => `${RES[k].icon}${v}`).join(' ')}`, 'quest');
    g.ui.log(`You found <b>${l.name}</b>.`);
    g.celebrate(l.x, l.z);
    g.save();
  }
}

// little bits of village life in the log, like other people out in the world
const CHATTER = [
  (n) => `${n}: Lovely weather for it!`, (n) => `${n}: Has anyone seen my hat?`, (n) => `${n}: The bread smells wonderful today.`,
  (n) => `${n}: I heard Millbillville is growing fast!`, (n) => `${n}: Mind the sheep on the road.`, (n) => `${n}: Who left a bucket in the well again?`,
];
function chatter() {
  const g = game;
  const e = g.economy;
  const pool = g.life.npcs.filter((n) => n.def.village && e.discovered.has(n.def.village));
  if (Math.random() < 0.4 && e.routes.size) {
    const v = [...e.routes][Math.floor(Math.random() * e.routes.size)];
    g.ui.log(`🛒 A cart from <b>${GEN.VILLAGES.find((x) => x.id === v).name}</b> rolled into Millbillville.`);
    return;
  }
  if (!pool.length) return;
  const n = pool[Math.floor(Math.random() * pool.length)];
  const vname = GEN.VILLAGES.find((x) => x.id === n.def.village).name;
  const line = Math.random() < 0.5 ? n.def.lines[Math.floor(Math.random() * n.def.lines.length)] : CHATTER[Math.floor(Math.random() * CHATTER.length)]('').replace(/^: /, '');
  g.ui.log(`[${vname}] <b>${n.name}</b>: ${line.replace(/[<>&]/g, '')}`);
}

// ---------------------------------------------------------------------------
// Rocket launch finale
// ---------------------------------------------------------------------------
game.launchRocket = () => {
  const g = game, e = g.economy;
  if (e.rocketParts < 3 || !g.rocket || e.launched) return;
  g.state = 'launch';
  g.ui.showHUD(false);
  g.ui.closeDialog();
  const r = g.rocket;
  const base = r.position.clone();
  const t0 = g.time;
  const flame = r.userData.flame;
  let phase = 0;
  const count = $('#banner');
  g.launch = { r, base, t0, flame, v: 0 };
  const steps = ['3', '2', '1', 'Liftoff!'];
  steps.forEach((s, i) => setTimeout(() => {
    count.classList.remove('hidden');
    count.style.background = 'transparent';
    count.innerHTML = `<div style="font:700 clamp(4rem,18vw,9rem) var(--serif);color:#fff;text-shadow:0 4px 24px rgba(0,0,0,.5)">${s}</div>`;
    g.audio.sfx(i === 3 ? 'rocket' : 'click');
    if (i === 3) { flame.visible = true; phase = 1; g.launch.go = true; setTimeout(() => count.classList.add('hidden'), 900); }
  }, i * 1000));
  g.launch.end = () => {
    e.launched = true;
    count.style.background = '';
    g.quests.update();
    g.player.profile.crown = true;
    g.player.buildModel();
    g.ui.banner(`<div class="kicker">The end… for now</div><div class="ico">🌟</div><h2>Millbillville reached the stars!</h2>
      <p style="font:1.05rem/1.5 var(--serif)">From a sleepy village of windmills to a rocket among the stars. You did it, ${g.player.profile.name.replace(/[<>&"]/g, '')}!</p>
      <p class="lead">You built ${e.buildings.length} buildings, visited ${e.villagesFound} villages, found ${e.landmarksFound} landmarks, opened ${e.stats.chests} chests and petted ${e.stats.pets} animals.</p>
      <p><b>You earned a golden crown! 👑</b></p><button class="btn primary" data-act="banner-ok">Keep exploring</button>`);
    g.paused = true;
    r.position.copy(base);
    flame.visible = false;
    e.rocketParts = 0;
    setRocketParts(r, 0);
    g.state = 'play';
    g.ui.showHUD(true);
    g.player.mode = 'walk';
    fireworks(GEN.HOME.x, GEN.HOME.z);
    g.save();
  };
  void phase;
};

function updateLaunch(dt) {
  const L = game.launch;
  if (!L) return;
  const r = L.r;
  if (L.go) {
    L.v = Math.min(90, L.v + dt * (6 + L.v * 0.35));
    r.position.y += L.v * dt;
    for (let i = 0; i < 6; i++) game.particles.emit('puff', r.position.x + rnd(-1.5, 1.5), r.position.y - 1, r.position.z + rnd(-1.5, 1.5), { color: 0xf0ece4, size: rnd(3, 6), grow: 3, life: 3.5, vx: rnd(-3, 3), vz: rnd(-3, 3), vy: -2, alpha: 0.8 });
    L.flame.scale.setScalar(1 + Math.sin(game.time * 40) * 0.1);
  }
  const cam = game.camera;
  const look = new THREE.Vector3(r.position.x, r.position.y + 10, r.position.z);
  cam.position.set(L.base.x + 55, L.base.y + 18 + Math.max(0, r.position.y - L.base.y) * 0.55, L.base.z + 55);
  cam.lookAt(look);
  if (r.position.y - L.base.y > 900) { game.launch = null; L.end(); }
}

// ---------------------------------------------------------------------------
// Main loop
// ---------------------------------------------------------------------------
let last = performance.now();
let interT = 0, exploreT = 0, questT = 0, saveT = 0, chatT = 20, target = null;
const titleCam = { a: 0 };

// drop the resolution a little if the frame rate is struggling
let frameAvg = 16, adaptT = 0;
function adapt(dt) {
  frameAvg = frameAvg * 0.95 + dt * 1000 * 0.05;
  adaptT += dt;
  if (adaptT < 3) return;
  adaptT = 0;
  const pr = renderer.getPixelRatio();
  if (frameAvg > 30 && pr > 0.75) {
    renderer.setPixelRatio(Math.max(0.75, pr - 0.25));
    onResize();
  }
}

function frame(now) {
  const dt = Math.min(0.1, Math.max(0.001, (now - last) / 1000));
  last = now;
  adapt(dt);
  const g = game, input = g.input;
  input.poll();

  if (g.state === 'title') {
    titleCam.a += dt * 0.05;
    const h = GEN.HOME;
    if (g.previewing) {
      const p = g.player;
      p.pos.set(h.x + 2, GEN.groundAt(h.x + 2, h.z + 6), h.z + 6);
      p.model.position.copy(p.pos);
      p.model.rotation.y = 0.3;
      animatePerson(p.model, dt, 0, Math.sin(now / 900) > 0.6 ? 'wave' : 'idle');
      camera.position.set(p.pos.x + 3.2, p.pos.y + 2.6, p.pos.z + 7.5);
      camera.lookAt(p.pos.x + (window.innerWidth > 700 ? 0 : 0), p.pos.y + 1.7 - (window.innerWidth > 700 ? 0 : 0.9), p.pos.z);
    } else {
      camera.position.set(h.x + Math.cos(titleCam.a) * 75, GEN.groundAt(h.x, h.z) + 34, h.z + Math.sin(titleCam.a) * 75);
      camera.lookAt(h.x, GEN.groundAt(h.x, h.z) + 4, h.z);
    }
    g.time += dt;
    g.world.update(dt, camera, g.player.pos);
    g.nature.update(dt, camera);
    g.life.update(dt, g.player);
    spin(dt);
    g.particles.update(dt);
    setMaterialTime(g.time, g.world.night);
    renderer.render(scene, camera);
    input.endFrame();
    return;
  }

  const bannerUp = !$('#banner').classList.contains('hidden');
  if (bannerUp && (input.was('Enter') || input.was('Escape') || input.was('Space'))) { $('#banner').classList.add('hidden'); g.paused = false; }

  if (g.state === 'launch') {
    g.time += dt;
    updateLaunch(dt);
  } else if (!g.paused) {
    g.time += dt;
    g.playTime += dt;
    handleKeys();
    const frozen = !!g.ui.panel || g.ui.dialogOpen || bannerUp;
    g.player.update(dt, frozen ? { ...input, move: { x: 0, y: 0 }, look: input.look, zoom: input.zoom, was: () => false, running: false } : input, frozen);
    g.build.update(dt, input);
    g.economy.tick(dt);
    g.nature.playerPos = g.player.pos;

    interT -= dt;
    if (interT <= 0) { interT = 0.1; target = g.player.busy || g.build.active || frozen ? null : findTarget(); g.ui.setPrompt(target?.label, target?.sub); }
    if (target && input.was('KeyE') && !g.player.busy) { interact(target); target = null; interT = 0.3; g.ui.setPrompt(null); }
    if (g.ui.dialogOpen && g.ui.npc && Math.hypot(g.ui.npc.x - g.player.pos.x, g.ui.npc.z - g.player.pos.z) > 6) g.ui.closeDialog();

    exploreT -= dt;
    if (exploreT <= 0) { exploreT = 0.3; explore(); }
    questT -= dt;
    if (questT <= 0) { questT = 0.5; g.quests.update(); updateBeacon(); }
    saveT += dt;
    if (saveT > 30) { saveT = 0; g.save(); }
    chatT -= dt;
    if (chatT <= 0) { chatT = rnd(30, 55); chatter(); }
  } else {
    // paused: still allow the camera to settle
    g.player.updateCamera(dt);
  }

  if (g.state !== 'launch' || !g.launch) g.world.update(g.paused ? 0 : dt, camera, g.player.pos);
  else g.world.update(dt, camera, g.launch.r.position);
  g.nature.update(dt, camera);
  g.life.update(g.paused ? 0 : dt, g.player);
  spin(dt);
  g.particles.update(dt);
  setMaterialTime(g.time, g.world.night);
  g.ui.update(dt);
  g.audio.night = g.world.night;
  g.audio.era = g.economy.era;
  renderer.render(scene, camera);
  input.endFrame();
}

function handleKeys() {
  const g = game, input = g.input, ui = g.ui;
  if (input.was('Escape')) {
    if (g.build.active) g.build.cancel();
    else if (ui.dialogOpen) ui.closeDialog();
    else if (ui.panel) ui.close();
    else ui.open('menu');
  }
  if (ui.dialogOpen && input.was('KeyE')) { ui.closeDialog(); input.pressed.delete('KeyE'); }
  const vehicle = g.player.mode === 'plane' || g.player.mode === 'boat' || g.player.mode === 'horse';
  for (const [key, name] of [['KeyB', 'build'], ['KeyT', 'research'], ['KeyJ', 'quests'], ['KeyM', 'map'], ['KeyG', 'town']]) {
    if (input.was(key)) {
      if (name === 'build' && vehicle) { ui.toast('Get off first to build.', 'warn'); continue; }
      ui.toggle(name);
    }
  }
  if (g.build.active && g.input.touch && input.was('KeyE')) { g.build.place(); input.pressed.delete('KeyE'); }
}

// a tall golden beam over far-away quest places, so they're easy to find
let beacon = null;
function updateBeacon() {
  const g = game;
  if (!beacon) {
    beacon = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.2, 160, 16, 1, true), new THREE.MeshBasicMaterial({ color: 0xffd23a, transparent: true, opacity: 0.28, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false }));
    beacon.renderOrder = 4;
    scene.add(beacon);
  }
  const t = g.quests.target;
  const p = g.player.pos;
  const show = t && !t.near && Math.hypot(t.x - p.x, t.z - p.z) > 35;
  beacon.visible = !!show;
  if (show) beacon.position.set(t.x, Math.max(GEN.groundAt(t.x, t.z), 0) + 80, t.z);
}

// windmill sails, chimney smoke, campfires and the lighthouse
function spin(dt) {
  const g = game;
  for (const s of g.sails) s.mesh.rotation.z += s.speed * dt;
  const cam = camera.position;
  for (const s of g.smoke) {
    const [x, y, z] = s.p;
    if (Math.abs(x - cam.x) > 140 || Math.abs(z - cam.z) > 140) continue;
    const rate = s.heavy ? 5 : s.steam ? 4 : 1.6;
    if (Math.random() < rate * dt) {
      g.particles.emit('puff', x + rnd(-0.2, 0.2), y, z + rnd(-0.2, 0.2), { color: s.heavy ? 0x8a8580 : s.steam ? 0xf4f4f4 : 0xd8d2ca, size: s.heavy || s.steam ? 2.4 : 1.1, grow: 2.5, life: 4.5, vy: 1.4, vx: 0.5, vz: 0.2, alpha: 0.55 });
    }
  }
  for (const [x, y, z] of g.fires) {
    if (Math.abs(x - cam.x) > 90 || Math.abs(z - cam.z) > 90) continue;
    if (Math.random() < 6 * dt) g.particles.emit('star', x + rnd(-0.3, 0.3), y, z + rnd(-0.3, 0.3), { color: [0xffb040, 0xffe080][Math.random() < 0.5 ? 0 : 1], size: 0.25, life: 1.2, vy: 2, vx: rnd(-0.4, 0.4), alpha: 1 });
  }
  for (const b of g.villageData.beams) {
    b.material.opacity = g.world.night * 0.22;
    b.visible = g.world.night > 0.05;
    b.rotation.y += dt * 0.6;
  }
}

game.ui = null;
// floating "+4 wood" text in the middle of the screen
UI.prototype.gain = function (text) {
  const el = document.createElement('div');
  el.className = 'gain';
  el.textContent = text;
  document.getElementById('hud').appendChild(el);
  setTimeout(() => el.remove(), 1300);
};

boot();
