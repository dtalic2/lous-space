// Everything on screen that isn't the 3D world.
import * as GEN from './gen.js';
import { RES, ERAS, TECHS, BUILDINGS, QUESTS, NPCS, TRADES, ADVANCE, ROCKET_PART_COST, ROCKET_PARTS, TRADE_ROUTES } from './content.js';
import { CLASSES, SKINS, HAIRS, SHIRTS } from './characters.js';
import { RES_KEYS } from './economy.js';
import { writeSettings } from './save.js';

const $ = (s) => document.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const hex = (n) => '#' + n.toString(16).padStart(6, '0');
const fmt = (n) => (n >= 10000 ? (n / 1000).toFixed(1) + 'k' : Math.floor(n).toString());
const rate = (n) => (Math.abs(n) < 0.05 ? '' : (n > 0 ? '+' : '') + (n * 60).toFixed(0) + '/m');

export const BUILD_ICONS = { cottage: '🏠', farm: '🌾', woodcutter: '🪓', quarry: '⛏️', windmill: '🌬️', market: '🏪', library: '📚', well: '🪣', stable: '🐴', townhouse: '🏘️', harbor: '⚓', workshop: '⚙️', mine: '⛰️', clocktower: '🕰️', apartments: '🏢', factory: '🏭', powerplant: '⚡', university: '🎓', modernhouse: '🏡', airfield: '🛩️', radiotower: '📡', lab: '🔬', observatory: '🔭', rocketfactory: '🛠️', launchpad: '🚀' };
const LANDMARK_ICONS = { lighthouse: '🗼', stones: '🗿', oak: '🌳', summit: '🏔️', ruins: '🏛️', wreck: '⚓', crystals: '💎', falls: '🎣' };
const NPC_BY_ID = Object.fromEntries(NPCS.map((n) => [n.id, n]));

function costHTML(cost, eco) {
  return `<div class="cost">${Object.entries(cost).map(([k, v]) => `<span class="${eco.res[k] >= v ? '' : 'no'}">${RES[k].icon} ${v}</span>`).join('')}</div>`;
}
function rewardHTML(r) { return Object.entries(r).map(([k, v]) => `${RES[k].icon} ${v}`).join('&nbsp; '); }

export class UI {
  constructor(game) {
    this.game = game;
    this.panel = null;
    this.toasts = [];
    this.logLines = [];
    this.hudT = 0;
    this.mapT = 0;
    this.buildTab = 0;
    const g = game;

    document.body.classList.toggle('touch', g.input.touch);
    $('#touch').classList.toggle('hidden', !g.input.touch);

    // buttons anywhere with data-act
    document.addEventListener('click', (e) => {
      const b = e.target.closest('[data-act]');
      if (!b) return;
      g.audio.unlock();
      g.audio.sfx('click');
      this.act(b.dataset.act, b.dataset.arg, b);
    });
    // on-screen touch buttons act on press
    for (const id of ['t-act', 't-jump']) {
      $('#' + id).addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        g.audio.unlock();
        g.input.press(id === 't-act' ? 'KeyE' : 'Space');
      });
    }
    $('#t-run').addEventListener('pointerdown', (e) => { e.stopPropagation(); g.input.run = !g.input.run; $('#t-run').classList.toggle('on', g.input.run); });
    g.input.onJoy = (on, x, y, jx = 0, jy = 0) => {
      const base = $('#joy-base');
      base.style.display = on ? 'block' : 'none';
      if (on) {
        base.style.left = x - 60 + 'px'; base.style.top = y - 60 + 'px';
        $('#joy-thumb').style.transform = `translate(${jx * 40}px, ${jy * 40}px)`;
      }
    };
    $('#resources').addEventListener('click', () => this.open('town'));
    $('#minimap-wrap').addEventListener('click', () => this.open('map'));
    $('#tracker').addEventListener('click', () => this.open('quests'));
    $('#panel').addEventListener('pointerdown', (e) => { if (e.target.id === 'panel') this.close(); });
  }

  act(a, arg, el) {
    const g = this.game;
    switch (a) {
      case 'build': case 'research': case 'quests': case 'map': case 'town': case 'menu': this.toggle(a); break;
      case 'close': this.close(); break;
      case 'rotate': g.build.rotate(); break;
      case 'place': g.build.place(); break;
      case 'cancel': g.build.cancel(); break;
      case 'interact': g.input.press('KeyE'); break;
      case 'pick-building': this.close(); g.build.begin(arg); break;
      case 'build-tab': this.buildTab = +arg; this.render(); break;
      case 'research-tech': if (g.economy.research(arg)) { g.audio.sfx('research'); this.toast(`📜 Researched ${TECHS[arg].name}!`, 'good'); } this.render(); break;
      case 'advance': g.advanceEra(); break;
      case 'resume': this.close(); break;
      case 'toggle-sound': g.settings.sound = !g.settings.sound; g.audio.apply(); writeSettings(g.settings); this.render(); break;
      case 'toggle-music': g.settings.music = !g.settings.music; g.audio.apply(); writeSettings(g.settings); this.render(); break;
      case 'quality': g.setQuality(arg); this.render(); break;
      case 'save': g.save(); this.toast('💾 Saved!', 'good'); break;
      case 'help': this.open('help'); break;
      case 'to-title': g.save(); location.reload(); break;
      case 'reset': if (el.dataset.sure) g.resetSave(); else { el.dataset.sure = '1'; el.textContent = 'Tap again to erase everything'; } break;
      case 'trade': g.trade(arg); this.render(); break;
      case 'demolish': if (el.dataset.sure) { g.build.demolish(this.panelArg); this.close(); this.toast('Building removed. You got half the cost back.'); } else { el.dataset.sure = '1'; el.textContent = 'Tap again to remove'; } break;
      case 'use-building': this.close(); g.useBuilding(this.panelArg, arg); break;
      case 'rocket-part': if (g.economy.buildRocketPart()) { g.audio.sfx('build'); this.toast(`🚀 ${ROCKET_PARTS[g.economy.rocketParts - 1]} finished!`, 'good'); } this.render(); break;
      case 'launch': this.close(); g.launchRocket(); break;
      case 'dlg': this.dialogAct(arg); break;
      case 'banner-ok': $('#banner').classList.add('hidden'); g.paused = false; break;
      default: break;
    }
  }

  // ---------------------------------------------------------------------
  // HUD
  // ---------------------------------------------------------------------
  showHUD(on) { $('#hud').classList.toggle('hidden', !on); }

  update(dt) {
    const g = this.game;
    this.hudT -= dt;
    if (this.hudT <= 0) {
      this.hudT = 0.25;
      this.drawResources();
      const hours = (g.world.dayTime * 24 + 24) % 24;
      const hh = Math.floor(hours), mm = Math.floor((hours - hh) * 60 / 10) * 10;
      const icon = g.world.night > 0.5 ? '🌙' : hours < 7 || hours > 18 ? '🌅' : '☀️';
      $('#clock').textContent = `${icon} ${hh}:${String(mm).padStart(2, '0')}`;
      const era = ERAS[g.economy.era];
      $('#era-badge').innerHTML = `${era.icon} <span class="name">${era.name}</span>`;
      this.drawTracker();
      if (this.panel === 'town' || this.panel === 'research' || this.panel === 'rocket' || (this.panel === 'build' && Math.random() < 0.25)) this.refreshLight();
    }
    this.mapT -= dt;
    if (this.mapT <= 0) { this.mapT = 0.1; this.drawMinimap(); }
    const now = performance.now();
    for (const t of this.toasts) if (!t.out && now > t.until) { t.out = true; t.el.classList.add('out'); setTimeout(() => t.el.remove(), 400); }
    this.toasts = this.toasts.filter((t) => !t.out || t.el.isConnected);
    // build bar
    const bb = $('#build-bar');
    if (g.build.active) {
      bb.classList.remove('hidden');
      const d = BUILDINGS[g.build.type];
      $('#build-info').innerHTML = `<b>${BUILD_ICONS[g.build.type]} ${d.name}</b> ${costHTML(g.economy.costOf(g.build.type), g.economy).replace('class="cost"', 'class="cost" style="justify-content:center;margin:4px 0"')}${g.build.valid ? `<span class="okay">${g.input.touch ? 'Walk to move it, then tap Build here' : 'Click to build'}</span>` : `<span class="why">${esc(g.build.reason)}</span>`}`;
    } else bb.classList.add('hidden');
  }

  drawResources() {
    const e = this.game.economy;
    const r = e.rates();
    const keys = RES_KEYS.filter((k) => k !== 'iron' || e.era >= 1 || e.res.iron > 0);
    let html = '';
    for (const k of keys) {
      const net = r.prod[k] - (k === 'food' ? r.use : 0);
      html += `<div class="res" title="${RES[k].name}"><i>${RES[k].icon}</i>${fmt(e.res[k])}<small class="${net < 0 ? 'neg' : ''}">${rate(net)}</small></div>`;
    }
    html += `<div class="res" title="Villagers / homes"><i>👥</i>${Math.floor(e.pop)}/${e.cap}${e.starving ? '<small class="neg">hungry!</small>' : ''}</div>`;
    const el = $('#resources');
    if (el.innerHTML !== html) el.innerHTML = html;
  }

  flashRes(k) {
    const keys = RES_KEYS.filter((x) => x !== 'iron' || this.game.economy.era >= 1 || this.game.economy.res.iron > 0);
    const i = keys.indexOf(k);
    const el = $('#resources').children[i];
    if (el) { el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash'); }
  }

  drawTracker() {
    const q = this.game.quests;
    const ids = [...q.active.keys()].sort((a, b) => (QUESTS[b].main ? 1 : 0) - (QUESTS[a].main ? 1 : 0)).slice(0, this.game.input.touch ? 2 : 3);
    let html = '';
    for (const id of ids) {
      const Q = QUESTS[id];
      const pr = q.progress(id);
      const ready = !Q.main && pr.every((p) => p.ok);
      html += `<div class="track"><h4><span>${esc(Q.title)}</span>${Q.main ? '<span class="main">Story</span>' : ''}</h4>`;
      if (ready) html += `<div class="ready">↩ Return to ${esc(NPC_BY_ID[Q.giver].name)}</div>`;
      else for (const p of pr) html += `<div class="goal ${p.ok ? 'ok' : ''}"><span>${esc(p.label)}</span>${p.n > 1 && !p.hide ? `<span>${p.cur}/${p.n}</span>` : ''}</div>`;
      html += '</div>';
    }
    const el = $('#tracker');
    if (el.innerHTML !== html) el.innerHTML = html;
  }

  toast(text, kind = '') {
    const el = document.createElement('div');
    el.className = `toast ${kind}`;
    el.textContent = text;
    $('#toasts').appendChild(el);
    this.toasts.push({ el, until: performance.now() + 3600 });
    while ($('#toasts').children.length > 4) $('#toasts').firstChild.remove();
  }

  log(html) {
    const box = $('#log');
    const el = document.createElement('div');
    el.className = 'logline';
    el.innerHTML = html;
    box.appendChild(el);
    while (box.children.length > 6) box.firstChild.remove();
    [...box.children].forEach((c, i, all) => c.classList.toggle('old', i < all.length - 3));
  }

  setPrompt(text, sub) {
    const p = $('#prompt');
    const btn = $('#t-act');
    if (!text) {
      p.classList.add('hidden');
      btn.textContent = 'E'; btn.classList.remove('label');
      return;
    }
    if (this._prompt !== text + sub) {
      this._prompt = text + sub;
      p.innerHTML = `<kbd>E</kbd><span>${esc(text)}</span>${sub ? `<span class="sub">${esc(sub)}</span>` : ''}`;
      btn.textContent = text.split(' ')[0];
      btn.classList.add('label');
    }
    p.classList.toggle('hidden', this.game.input.touch && !sub);
  }

  // ---------------------------------------------------------------------
  // Minimap and world map
  // ---------------------------------------------------------------------
  buildMapImage() {
    const N = GEN.N, w = this.game.world;
    const c = document.createElement('canvas');
    c.width = c.height = N;
    const ctx = c.getContext('2d');
    const img = ctx.createImageData(N, N);
    const H = GEN.heights;
    for (let j = 0; j < N; j++) {
      for (let i = 0; i < N; i++) {
        const k = j * N + i;
        const h = H[k];
        let col = GEN.MAP_COLORS[w.biomes[k]] ?? [140, 190, 88];
        const hx = H[j * N + Math.min(N - 1, i + 1)] - H[j * N + Math.max(0, i - 1)];
        const hz = H[Math.min(N - 1, j + 1) * N + i] - H[Math.max(0, j - 1) * N + i];
        let shade = h > 0 ? Math.max(0.6, Math.min(1.25, 1 - (hx + hz) * 0.05)) : 1;
        if (h < 0) { const d = Math.min(1, -h / 9); col = [96 - 40 * d, 190 - 60 * d, 196 - 20 * d]; }
        img.data[k * 4] = col[0] * shade; img.data[k * 4 + 1] = col[1] * shade; img.data[k * 4 + 2] = col[2] * shade; img.data[k * 4 + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    this.mapImg = c;
    // fog of war
    const F = this.game.fogN;
    const f = document.createElement('canvas');
    f.width = f.height = F;
    this.fogCanvas = f;
    this.fogCtx = f.getContext('2d');
    this.fogCtx.fillStyle = '#efe4c8';
    this.fogCtx.fillRect(0, 0, F, F);
    const ex = this.game.explored;
    for (let k = 0; k < ex.length; k++) if (ex[k]) this.fogCtx.clearRect(k % F, Math.floor(k / F), 1, 1);
  }

  reveal(i, j) { if (this.fogCtx) this.fogCtx.clearRect(i, j, 1, 1); }

  drawMinimap() {
    if (!this.mapImg) return;
    const g = this.game;
    const cv = $('#minimap');
    const ctx = cv.getContext('2d');
    const S = cv.width, half = S / 2;
    const span = 260; // metres across
    const p = g.player.pos;
    const k = S / span;
    ctx.fillStyle = '#5aa7b8';
    ctx.fillRect(0, 0, S, S);
    const px = (p.x + GEN.HALF) / GEN.STEP, pz = (p.z + GEN.HALF) / GEN.STEP;
    const sw = span / GEN.STEP;
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(this.mapImg, px - sw / 2, pz - sw / 2, sw, sw, 0, 0, S, S);
    const fc = g.fogN / GEN.SIZE;
    ctx.globalAlpha = 0.92;
    ctx.drawImage(this.fogCanvas, (p.x + GEN.HALF) * fc - span * fc / 2, (p.z + GEN.HALF) * fc - span * fc / 2, span * fc, span * fc, 0, 0, S, S);
    ctx.globalAlpha = 1;
    const toS = (x, z) => [half + (x - p.x) * k, half + (z - p.z) * k];
    // your buildings
    ctx.fillStyle = '#c8553d';
    for (const b of g.economy.buildings) { const [x, y] = toS(b.x, b.z); if (x > 0 && x < S && y > 0 && y < S) ctx.fillRect(x - 2.5, y - 2.5, 5, 5); }
    // people with quests
    for (const n of g.life.npcs) {
      if (!n.markerType) continue;
      const [x, y] = toS(n.x, n.z);
      if (x < 6 || x > S - 6 || y < 6 || y > S - 6) continue;
      ctx.font = '900 16px Georgia';
      ctx.fillStyle = n.markerType === 'turnin' ? '#4fbf4a' : '#f0b81a';
      ctx.textAlign = 'center';
      ctx.fillText(n.markerType === 'turnin' ? '?' : '!', x, y + 5);
    }
    // quest targets at the edge
    const tgt = this.questTarget();
    if (tgt) {
      let [x, y] = toS(tgt.x, tgt.z);
      const dx = x - half, dy = y - half, d = Math.hypot(dx, dy);
      if (d > half - 12) { x = half + dx / d * (half - 12); y = half + dy / d * (half - 12); }
      ctx.font = '16px serif'; ctx.textAlign = 'center';
      ctx.fillText('⭐', x, y + 6);
    }
    // player arrow
    ctx.save();
    ctx.translate(half, half);
    ctx.rotate(Math.atan2(Math.cos(g.player.yaw), Math.sin(g.player.yaw)));
    ctx.fillStyle = '#fff'; ctx.strokeStyle = '#3b2a1a'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(9, 0); ctx.lineTo(-6, -6); ctx.lineTo(-3, 0); ctx.lineTo(-6, 6); ctx.closePath();
    ctx.fill(); ctx.stroke();
    ctx.restore();
  }

  questTarget() { return this.game.quests.target ?? null; }

  drawWorldMap(cv) {
    const g = this.game;
    const ctx = cv.getContext('2d');
    const S = cv.width;
    const k = S / GEN.SIZE;
    const toS = (x, z) => [(x + GEN.HALF) * k, (z + GEN.HALF) * k];
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(this.mapImg, 0, 0, S, S);
    ctx.globalAlpha = 0.94;
    ctx.drawImage(this.fogCanvas, 0, 0, S, S);
    ctx.globalAlpha = 1;
    ctx.textAlign = 'center';
    // roads you've seen
    for (const v of GEN.VILLAGES) {
      const [x, y] = toS(v.x, v.z);
      const known = g.economy.discovered.has(v.id);
      ctx.fillStyle = known ? '#c8553d' : '#9a8a70';
      ctx.beginPath(); ctx.arc(x, y, 7, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.stroke();
      ctx.font = `700 ${Math.max(12, S / 50)}px Georgia`;
      ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(251,243,226,0.9)';
      const name = known ? v.name : '???';
      ctx.strokeText(name, x, y - 12); ctx.fillStyle = '#3b2a1a'; ctx.fillText(name, x, y - 12);
    }
    ctx.font = `${Math.max(14, S / 42)}px serif`;
    for (const l of g.villageData.landmarks) {
      if (!g.economy.discovered.has(l.id)) continue;
      const [x, y] = toS(l.x, l.z);
      ctx.fillText(LANDMARK_ICONS[l.id] ?? '★', x, y + 6);
    }
    for (const c of g.villageData.chests) {
      if (!c.opened) continue;
      const [x, y] = toS(c.x, c.z);
      ctx.fillStyle = '#d8b45a'; ctx.fillRect(x - 2, y - 2, 4, 4);
    }
    const t = this.questTarget();
    if (t) { const [x, y] = toS(t.x, t.z); ctx.font = `${Math.max(16, S / 36)}px serif`; ctx.fillText('⭐', x, y + 7); }
    const p = g.player.pos;
    const [x, y] = toS(p.x, p.z);
    ctx.save(); ctx.translate(x, y); ctx.rotate(Math.atan2(Math.cos(g.player.yaw), Math.sin(g.player.yaw)));
    ctx.fillStyle = '#fff'; ctx.strokeStyle = '#c8553d'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(12, 0); ctx.lineTo(-8, -8); ctx.lineTo(-4, 0); ctx.lineTo(-8, 8); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.restore();
  }

  // ---------------------------------------------------------------------
  // Panels
  // ---------------------------------------------------------------------
  toggle(name) { if (this.panel === name) this.close(); else this.open(name); }

  open(name, arg) {
    const g = this.game;
    if (g.build.active && name !== 'menu') g.build.cancel();
    this.closeDialog();
    this.panel = name;
    this.panelArg = arg;
    $('#panel').classList.remove('hidden');
    this.render();
    g.paused = name === 'menu' || name === 'help';
  }

  close() {
    this.panel = null;
    $('#panel').classList.add('hidden');
    this.game.paused = false;
  }

  refreshLight() {
    // re-render panels that show live numbers, but keep scroll position
    const body = $('#panel-body');
    const st = body.scrollTop;
    this.render();
    body.scrollTop = st;
  }

  render() {
    const g = this.game, e = g.economy;
    const body = $('#panel-body');
    let h = '';
    switch (this.panel) {
      case 'build': h = this.htmlBuild(); break;
      case 'research': h = this.htmlResearch(); break;
      case 'quests': h = this.htmlQuests(); break;
      case 'town': h = this.htmlTown(); break;
      case 'menu': h = this.htmlMenu(); break;
      case 'help': h = this.htmlHelp(); break;
      case 'map': h = `<h2>Map of the Land</h2><p class="lead">The map fills in as you explore. ⭐ marks where your quest leads.</p><div class="mapwrap"><canvas id="worldmap" width="900" height="900"></canvas></div>
        <div class="legend"><span>🔴 Villages</span><span>🗼 Landmarks you've found</span><span>🟨 Chests you've opened</span><span>➤ You</span><span>Explored: ${Math.round(g.exploredFrac() * 100)}%</span></div>`; break;
      case 'building': h = this.htmlBuilding(this.panelArg); break;
      case 'trade': h = this.htmlTrade(this.panelArg); break;
      case 'rocket': h = this.htmlRocket(); break;
      default: break;
    }
    body.innerHTML = h;
    if (this.panel === 'map') this.drawWorldMap($('#worldmap'));
    void e;
  }

  htmlBuild() {
    const e = this.game.economy;
    const maxTab = Math.min(4, e.era + 1);
    if (this.buildTab > maxTab) this.buildTab = e.era;
    let h = `<h2>Build</h2><p class="lead">Pick a building, then place it near Millbillville. Homes bring villagers; villagers work in your buildings.</p><div class="tabs">`;
    for (let i = 0; i <= maxTab; i++) h += `<button class="tab ${i === this.buildTab ? 'on' : ''} ${i > e.era ? 'locked' : ''}" data-act="build-tab" data-arg="${i}">${ERAS[i].icon} ${ERAS[i].short}${i > e.era ? ' 🔒' : ''}</button>`;
    h += '</div><div class="grid">';
    for (const [id, d] of Object.entries(BUILDINGS)) {
      if (d.era !== this.buildTab) continue;
      const why = e.buildable(id);
      const cost = e.costOf(id);
      const afford = e.canAfford(cost);
      const gives = [];
      if (d.pop) gives.push(`👥 Home for ${d.pop}`);
      if (d.prod) gives.push(Object.entries(d.prod).map(([k, v]) => `${RES[k].icon} +${(v * 60).toFixed(0)}/min`).join(' '));
      if (d.workers) gives.push(`needs ${d.workers} workers`);
      h += `<button class="card" data-act="pick-building" data-arg="${id}" ${why || !afford ? 'disabled' : ''}>
        <div class="ico">${BUILD_ICONS[id]}</div><h4>${d.name}</h4><p>${esc(d.desc)}</p>
        ${gives.length ? `<div class="gives">${gives.join(' · ')}</div>` : ''}
        ${costHTML(cost, e)}
        ${why ? `<div class="why">🔒 ${esc(why)}</div>` : !afford ? '<div class="why">Not enough resources yet</div>' : ''}
        ${e.count(id) ? `<p>You have ${e.count(id)}</p>` : ''}
      </button>`;
    }
    return h + '</div>';
  }

  htmlResearch() {
    const e = this.game.economy;
    const era = ERAS[e.era];
    let h = `<h2>Research</h2><div class="era-head"><div class="big">${era.icon}</div><div><h3>${era.name}</h3><p>${esc(era.blurb)}</p></div></div>`;
    const needs = e.advanceNeeds();
    if (needs) {
      const next = ERAS[e.era + 1];
      h += `<h3>Next: ${next.icon} ${next.name}</h3><ul class="req">${needs.map((n) => `<li class="${n.ok ? 'ok' : ''}">${esc(n.label)}</li>`).join('')}</ul>
        <button class="btn primary" data-act="advance" ${needs.every((n) => n.ok) ? '' : 'disabled'}>Advance to the ${next.name}</button>`;
    } else {
      h += `<h3>You have reached the final age!</h3><p class="lead">Build the Rocket Factory and Launch Pad, finish the rocket, and launch it to the stars.</p>`;
    }
    h += `<h3>Ideas to discover</h3><div class="grid">`;
    for (const [id, t] of Object.entries(TECHS)) {
      if (t.era !== e.era && !(t.era === e.era + 1)) continue;
      const done = e.techs.has(id);
      const why = e.canResearch(id);
      h += `<div class="card ${t.era > e.era ? 'off' : ''}"><div class="ico">${t.icon}</div><h4>${t.name}</h4><p>${esc(t.desc)}</p>
        ${done ? '<div class="done">✔ Discovered</div>' : `${costHTML(t.cost, e)}${t.era > e.era ? `<div class="why">🔒 ${ERAS[t.era].name}</div>` : `<button class="btn small teal" data-act="research-tech" data-arg="${id}" ${why ? 'disabled' : ''}>Research</button>`}`}</div>`;
    }
    h += '</div>';
    const past = Object.entries(TECHS).filter(([id, t]) => t.era < e.era);
    if (past.length) h += `<h3>Already known</h3><p class="lead">${past.map(([, t]) => `${t.icon} ${t.name}`).join(' · ')}</p>`;
    return h;
  }

  htmlQuests() {
    const q = this.game.quests;
    const ids = [...q.active.keys()].sort((a, b) => (QUESTS[b].main ? 1 : 0) - (QUESTS[a].main ? 1 : 0));
    let h = `<h2>Quests</h2><p class="lead">Story quests finish by themselves. For other quests, go back to whoever asked. Look for <b style="color:#e0a400">!</b> above people's heads to find new ones.</p>`;
    if (!ids.length) h += '<p>No quests right now. Explore and talk to people!</p>';
    for (const id of ids) {
      const Q = QUESTS[id];
      const giver = NPC_BY_ID[Q.giver];
      h += `<div class="quest"><h4>${Q.main ? '⭐ ' : ''}${esc(Q.title)}</h4><div class="who">From ${esc(giver.name)}</div><p>${esc(Q.text)}</p>`;
      for (const p of q.progress(id)) h += `<div class="goal ${p.ok ? 'ok' : ''}"><span>${esc(p.label)}</span><span>${p.hide ? '' : `${p.cur}/${p.n}`}</span></div><div class="bar"><i style="width:${Math.round((p.cur / p.n) * 100)}%"></i></div>`;
      h += `<p class="gives" style="margin-top:6px">Reward: ${rewardHTML(Q.reward)}${Q.route ? ` + a trade route from ${GEN.VILLAGES.find((v) => v.id === Q.route).name}` : ''}</p></div>`;
    }
    const offers = this.game.life.npcs.filter((n) => n.markerType === 'offer').map((n) => {
      const v = n.def.village ? GEN.VILLAGES.find((x) => x.id === n.def.village)?.name : n.def.road !== undefined ? 'on the road' : 'somewhere far away';
      return `${n.name} (${v})`;
    });
    if (offers.length) h += `<h3>People who need help</h3><p class="lead">${offers.map(esc).join(' · ')}</p>`;
    h += `<p class="lead">Quests completed: ${q.done.size} of ${Object.keys(QUESTS).length}</p>`;
    return h;
  }

  htmlTown() {
    const e = this.game.economy;
    const r = e.rates();
    let h = `<h2>Millbillville</h2><p class="lead">👥 ${Math.floor(e.pop)} villagers, homes for ${e.cap}. Buildings need ${r.need} workers, so they run at <b>${Math.round(r.eff * 100)}%</b>.${e.starving ? ' <span class="neg">Everyone is hungry! Build farms.</span>' : ''}</p>`;
    h += '<table class="rates"><tr><th>Resource</th><th>Have</th><th>Per minute</th></tr>';
    for (const k of RES_KEYS) {
      const net = r.prod[k] - (k === 'food' ? r.use : 0);
      h += `<tr><td>${RES[k].icon} ${RES[k].name}</td><td>${fmt(e.res[k])}</td><td class="${net < 0 ? 'neg' : 'pos'}">${(net * 60).toFixed(1)}${k === 'food' ? ` <small>(villagers eat ${(r.use * 60).toFixed(1)})</small>` : ''}</td></tr>`;
    }
    h += '</table>';
    const counts = {};
    for (const b of e.buildings) counts[b.type] = (counts[b.type] ?? 0) + 1;
    h += `<h3>Your buildings</h3><p class="lead">${Object.entries(counts).map(([t, n]) => `${BUILD_ICONS[t]} ${BUILDINGS[t].name} × ${n}`).join(' · ') || 'None yet. Press B to build!'}</p>`;
    h += `<h3>Trade routes</h3><p class="lead">${[...e.routes].map((v) => `${GEN.VILLAGES.find((x) => x.id === v).name}: ${Object.entries(TRADE_ROUTES[v]).map(([k, n]) => `${RES[k].icon} +${(n * 60).toFixed(0)}/min`).join(' ')}`).join('<br>') || 'Help other villages with their quests to open trade routes.'}</p>`;
    h += `<h3>Explorer's journal</h3><p class="lead">Villages visited: ${e.villagesFound} / ${GEN.VILLAGES.length} · Landmarks: ${e.landmarksFound} / ${GEN.LANDMARKS.length} · Chests: ${e.stats.chests} · Animals petted: ${e.stats.pets} · Fish caught: ${e.stats.fish}</p>`;
    return h;
  }

  htmlMenu() {
    const s = this.game.settings;
    const q = this.game.qualityName;
    return `<h2>Menu</h2><div class="opts" style="flex-direction:column;align-items:stretch;max-width:420px">
      <button class="btn primary" data-act="resume">▶ Keep playing</button>
      <button class="btn" data-act="toggle-music">${s.music ? '🎵 Music: on' : '🔇 Music: off'}</button>
      <button class="btn" data-act="toggle-sound">${s.sound ? '🔊 Sounds: on' : '🔇 Sounds: off'}</button>
      <div><b>Graphics</b><div class="chips" style="margin-top:6px">${['low', 'medium', 'high'].map((n) => `<button class="${q === n ? 'on' : ''}" data-act="quality" data-arg="${n}">${n[0].toUpperCase() + n.slice(1)}</button>`).join('')}</div></div>
      <button class="btn" data-act="help">❓ How to play</button>
      <button class="btn teal" data-act="save">💾 Save now</button>
      <button class="btn" data-act="to-title">🏠 Back to title</button>
      <button class="btn" data-act="reset" style="color:var(--bad)">Start over (erase save)</button>
    </div><p class="lead" style="margin-top:12px">Your game saves by itself every little while.</p>`;
  }

  htmlHelp() {
    return `<h2>How to play</h2><div class="help">
      <p>Grow <b>Millbillville</b> from a sleepy windmill village into a town that sends a rocket to the stars. Explore the land, help the other villages, and discover new ideas along the way.</p>
      <h3>Controls</h3><table>
      <tr><td><b>Move</b></td><td>W A S D or arrow keys · on a phone, drag on the left side</td></tr>
      <tr><td><b>Look around</b></td><td>Drag with the mouse (or the right side of a phone screen) · scroll or pinch to zoom</td></tr>
      <tr><td><b>Run</b></td><td>Hold Shift · 🏃 button on a phone</td></tr>
      <tr><td><b>Jump</b></td><td>Space</td></tr>
      <tr><td><b>Do things</b></td><td>E: chop trees, mine rocks, pick berries, fish, pet animals, talk, open chests</td></tr>
      <tr><td><b>Build</b></td><td>B, then click to place · R rotates</td></tr>
      <tr><td><b>Research</b></td><td>T · Quests: J · Map: M · Town: G · Menu: Esc</td></tr>
      <tr><td><b>Flying</b></td><td>A/D turn, W/S dive and climb, Shift for speed, E to land</td></tr>
      </table>
      <h3>Tips</h3><ul style="padding-left:18px">
      <li>Cottages bring villagers. Villagers work in farms, quarries and libraries.</li>
      <li>Villagers eat food. If food runs out, people leave!</li>
      <li>Help other villages and they'll send you goods every day.</li>
      <li>Each age needs new ideas (research), more villagers and some exploring.</li>
      <li>Treasure chests are hidden near landmarks and out in the wild.</li>
      </ul></div>`;
  }

  htmlBuilding(rec) {
    const e = this.game.economy;
    const d = BUILDINGS[rec.type];
    const r = e.rates();
    let h = `<h2>${BUILD_ICONS[rec.type]} ${d.name}</h2><p class="lead">${esc(d.desc)}</p>`;
    if (d.prod) h += `<p>Makes ${Object.entries(d.prod).map(([k, v]) => `${RES[k].icon} ${(v * r.eff * r.mult[k] * 60).toFixed(1)}/min`).join(', ')}${d.workers ? ` with ${d.workers} workers (town at ${Math.round(r.eff * 100)}%)` : ''}.</p>`;
    if (d.pop) h += `<p>Home for ${d.pop} villagers.</p>`;
    h += '<div class="opts">';
    if (rec.type === 'stable') h += `<button class="btn primary" data-act="use-building" data-arg="horse">🐴 Ride the horse</button>`;
    if (rec.type === 'harbor') h += `<button class="btn primary" data-act="use-building" data-arg="boat">⛵ Go sailing</button>`;
    if (rec.type === 'airfield') h += `<button class="btn primary" data-act="use-building" data-arg="plane">✈️ Fly the plane</button>`;
    if (rec.type === 'launchpad') h += `<button class="btn primary" data-act="use-building" data-arg="rocket">🚀 Rocket</button>`;
    h += `<button class="btn" data-act="demolish">Remove building</button></div>`;
    return h;
  }

  htmlTrade(npcId) {
    const e = this.game.economy;
    const offers = TRADES[npcId] ?? [];
    let h = `<h2>Trade with ${esc(NPC_BY_ID[npcId].name)}</h2><p class="lead">Swap what you have for what you need. You can trade as often as you like.</p><div class="grid">`;
    offers.forEach(([give, get], i) => {
      const can = e.canAfford(give);
      h += `<div class="card"><p>You give</p>${costHTML(give, e)}<p>You get</p><div class="cost">${Object.entries(get).map(([k, v]) => `<span>${RES[k].icon} ${v}</span>`).join('')}</div>
        <button class="btn small teal" data-act="trade" data-arg="${npcId}:${i}" ${can ? '' : 'disabled'}>Trade</button></div>`;
    });
    return h + '</div>';
  }

  htmlRocket() {
    const e = this.game.economy;
    let h = `<h2>🚀 The Rocket</h2><p class="lead">Build all three parts at the Launch Pad, then launch Millbillville's first rocket!</p><div class="grid">`;
    ROCKET_PARTS.forEach((name, i) => {
      const done = e.rocketParts > i;
      const next = e.rocketParts === i;
      h += `<div class="card ${!done && !next ? 'off' : ''}"><div class="ico">${['🔥', '🛰️', '👩‍🚀'][i]}</div><h4>${name}</h4>
        ${done ? '<div class="done">✔ Built</div>' : next ? `${costHTML(ROCKET_PART_COST, e)}<button class="btn small teal" data-act="rocket-part" ${e.canAfford(ROCKET_PART_COST) ? '' : 'disabled'}>Build</button>` : '<p>Build the part before this first.</p>'}</div>`;
    });
    h += '</div>';
    if (e.rocketParts >= 3 && !e.launched) h += `<div class="opts" style="justify-content:center;margin-top:18px"><button class="btn gold" style="font-size:1.3rem;padding:14px 30px" data-act="launch">🚀 LAUNCH!</button></div>`;
    if (e.launched) h += '<p class="lead" style="margin-top:12px">The rocket has already flown. Millbillville reached the stars!</p>';
    return h;
  }

  // ---------------------------------------------------------------------
  // Talking to people
  // ---------------------------------------------------------------------
  talk(npc) {
    this.close();
    this.npc = npc;
    npc.talking = true;
    const lines = npc.def.lines;
    this.dialogView('home', lines[Math.floor(Math.random() * lines.length)]);
  }

  dialogView(view, text, arg) {
    const g = this.game, q = g.quests, npc = this.npc;
    const el = $('#dialog');
    el.classList.remove('hidden');
    const role = npc.def.trader ? 'Trader' : npc.def.road !== undefined ? 'Traveller' : npc.def.village ? GEN.VILLAGES.find((v) => v.id === npc.def.village).name : 'Lighthouse Isle';
    let opts = '';
    if (view === 'home') {
      for (const id of q.turnIns(npc.id)) opts += `<button class="btn teal small" data-act="dlg" data-arg="turnin:${id}">✅ ${esc(QUESTS[id].title)}</button>`;
      for (const id of q.offers(npc.id)) opts += `<button class="btn gold small" data-act="dlg" data-arg="offer:${id}">❗ ${esc(QUESTS[id].title)}</button>`;
      for (const id of q.active.keys()) if (QUESTS[id].giver === npc.id && !QUESTS[id].main && !q.complete(id)) opts += `<button class="btn small" data-act="dlg" data-arg="remind:${id}">… ${esc(QUESTS[id].title)}</button>`;
      if (npc.def.trader) opts += `<button class="btn small" data-act="dlg" data-arg="trade">💰 Trade</button>`;
      opts += `<button class="btn small" data-act="dlg" data-arg="chat">💬 Chat</button><button class="btn small" data-act="dlg" data-arg="bye">👋 Goodbye</button>`;
    } else if (view === 'offer') {
      const Q = QUESTS[arg];
      const route = Q.route ? `<br><span class="reward">They'll also send you ${Object.entries(TRADE_ROUTES[Q.route]).map(([k, n]) => `${RES[k].icon} ${(n * 60).toFixed(0)}`).join(' ')} every minute, for good!</span>` : '';
      text = `${esc(Q.text)}<br><span class="reward">Reward: ${rewardHTML(Q.reward)}</span>${route}`;
      opts = `<button class="btn primary small" data-act="dlg" data-arg="accept:${arg}">I'll do it!</button><button class="btn small" data-act="dlg" data-arg="back">Maybe later</button>`;
    } else {
      opts = `<button class="btn small" data-act="dlg" data-arg="back">Back</button><button class="btn small" data-act="dlg" data-arg="bye">👋 Goodbye</button>`;
    }
    el.innerHTML = `<div class="who">${esc(npc.name)}<span class="role">${esc(role)}</span></div><div class="say">${view === 'offer' ? text : esc(text)}</div><div class="opts">${opts}</div>`;
  }

  dialogAct(arg) {
    const g = this.game, q = g.quests, npc = this.npc;
    if (!npc) return;
    const [cmd, id] = arg.split(':');
    if (cmd === 'bye') return this.closeDialog();
    if (cmd === 'back') return this.dialogView('home', npc.def.lines[0]);
    if (cmd === 'chat') return this.dialogView('home', npc.def.lines[Math.floor(Math.random() * npc.def.lines.length)]);
    if (cmd === 'trade') { this.closeDialog(); return this.open('trade', npc.id); }
    if (cmd === 'offer') return this.dialogView('offer', '', id);
    if (cmd === 'remind') return this.dialogView('remind', QUESTS[id].text);
    if (cmd === 'accept') { q.start(id); g.audio.sfx('quest'); this.toast(`❗ New quest: ${QUESTS[id].title}`, 'quest'); return this.dialogView('home', 'Thank you! Come back when it is done.'); }
    if (cmd === 'turnin') {
      const Q = QUESTS[id];
      q.finish(id);
      g.audio.sfx('quest');
      g.celebrate(npc.x, npc.z);
      this.toast(`✅ ${Q.title} complete! ${Object.entries(Q.reward).map(([k, v]) => `${RES[k].icon}${v}`).join(' ')}`, 'good');
      if (Q.route) {
        const v = GEN.VILLAGES.find((x) => x.id === Q.route);
        this.toast(`🤝 New trade route with ${v.name}!`, 'quest');
        this.log(`<b>${esc(v.name)}</b> will now send goods to Millbillville.`);
      }
      return this.dialogView('done', Q.done);
    }
  }

  closeDialog() {
    $('#dialog').classList.add('hidden');
    if (this.npc) this.npc.talking = false;
    this.npc = null;
  }
  get dialogOpen() { return !!this.npc; }

  // ---------------------------------------------------------------------
  // Banners
  // ---------------------------------------------------------------------
  banner(html) {
    const b = $('#banner');
    b.innerHTML = `<div class="card">${html}</div>`;
    b.classList.remove('hidden');
  }

  questDone(id) {
    const Q = QUESTS[id];
    const next = Q.next ? QUESTS[Q.next] : null;
    this.game.audio.sfx('quest');
    this.banner(`<div class="kicker">Quest complete</div><div class="ico">⭐</div><h2>${esc(Q.title)}</h2>
      <p style="font:1.05rem/1.5 var(--serif)">“${esc(Q.done)}”<br><small>– Elder Rowan</small></p>
      <p class="gives">${rewardHTML(Q.reward)}</p>
      ${next ? `<p><b>Next:</b> ${esc(next.title)}<br><small>${esc(next.text)}</small></p>` : ''}
      <button class="btn primary" data-act="banner-ok">Onwards!</button>`);
  }

  eraBanner(era) {
    const E = ERAS[era];
    const unlocked = Object.entries(BUILDINGS).filter(([, d]) => d.era === era).map(([id, d]) => `${BUILD_ICONS[id]} ${d.name}`);
    this.banner(`<div class="kicker">A new age begins</div><div class="ico">${E.icon}</div><h2>${E.name}</h2><p style="font:1.05rem/1.5 var(--serif)">${esc(E.blurb)}</p>
      <p><b>New buildings:</b><br>${unlocked.join(' · ')}</p><p><small>Your Town Hall has been rebuilt in the new style!</small></p>
      <button class="btn primary" data-act="banner-ok">Hooray!</button>`);
  }

  // ---------------------------------------------------------------------
  // Loading, title and character creation
  // ---------------------------------------------------------------------
  loading(p, text) {
    $('#load-fill').style.width = `${Math.round(p * 100)}%`;
    if (text) $('#load-text').textContent = text;
  }

  showTitle(save, onContinue, onNew) {
    $('#loading').classList.add('hidden');
    $('#title').classList.remove('hidden');
    const body = $('#title-body');
    body.innerHTML = `<div class="title-btns">
      ${save ? `<button class="btn primary" id="b-cont">▶ Continue as ${esc(save.profile.name)}</button>` : ''}
      <button class="btn ${save ? '' : 'primary'}" id="b-new">✨ New adventure</button>
      <button class="btn" id="b-help">❓ How to play</button></div>
      <p class="lead" style="margin-top:12px;font-size:0.9rem">Explore a big world, help six villages, and grow your town from windmills to rockets.</p>`;
    if (save) $('#b-cont').onclick = () => { this.game.audio.unlock(); onContinue(); };
    $('#b-new').onclick = () => {
      this.game.audio.unlock();
      if (save && !$('#b-new').dataset.sure) { $('#b-new').dataset.sure = 1; $('#b-new').textContent = 'Start over? Tap again'; return; }
      this.showCreator(onNew);
    };
    $('#b-help').onclick = () => { $('#title').classList.add('hidden'); this.open('help'); const off = () => { if (!this.panel) { $('#title').classList.remove('hidden'); } else requestAnimationFrame(off); }; requestAnimationFrame(off); };
  }

  showCreator(onStart) {
    const prof = { name: 'Lou', cls: 'farmer', skin: 0, hair: 2, hairStyle: 'short', shirt: null };
    const body = $('#title-body');
    const draw = () => {
      const c = CLASSES[prof.cls];
      body.innerHTML = `<div class="creator">
        <label class="lbl" for="pname">Your name</label><input type="text" id="pname" maxlength="16" value="${esc(prof.name)}">
        <label class="lbl">Who are you?</label><div class="classes">${Object.entries(CLASSES).map(([id, k]) => `<button data-c="${id}" class="${prof.cls === id ? 'on' : ''}"><b>${k.name}</b><small>${esc(k.perk)}</small></button>`).join('')}</div>
        <label class="lbl">Skin</label><div class="swatches" id="sw-skin">${SKINS.map((s, i) => `<button data-v="${i}" class="${prof.skin === i ? 'on' : ''}" style="background:${hex(s)}"></button>`).join('')}</div>
        <label class="lbl">Hair</label><div class="swatches" id="sw-hair">${HAIRS.map((s, i) => `<button data-v="${i}" class="${prof.hair === i ? 'on' : ''}" style="background:${hex(s)}"></button>`).join('')}</div>
        <div class="chips" id="ch-style" style="margin-top:8px">${['short', 'long', 'bun', 'pony', 'bald'].map((s) => `<button data-v="${s}" class="${prof.hairStyle === s ? 'on' : ''}">${s}</button>`).join('')}</div>
        <label class="lbl">Clothes</label><div class="swatches" id="sw-shirt"><button data-v="-1" class="${prof.shirt === null ? 'on' : ''}" style="background:${hex(c.shirt)}" title="${c.name} colours"></button>${SHIRTS.map((s, i) => `<button data-v="${i}" class="${prof.shirt === s ? 'on' : ''}" style="background:${hex(s)}"></button>`).join('')}</div>
        <div class="title-btns" style="margin-top:16px"><button class="btn primary" id="b-start">Start your adventure →</button></div></div>`;
      $('#pname').oninput = (e) => { prof.name = e.target.value.trim() || 'Lou'; };
      body.querySelectorAll('.classes button').forEach((b) => b.onclick = () => { prof.cls = b.dataset.c; prof.shirt = null; draw(); this.game.previewProfile(prof); });
      body.querySelectorAll('#sw-skin button').forEach((b) => b.onclick = () => { prof.skin = +b.dataset.v; draw(); this.game.previewProfile(prof); });
      body.querySelectorAll('#sw-hair button').forEach((b) => b.onclick = () => { prof.hair = +b.dataset.v; draw(); this.game.previewProfile(prof); });
      body.querySelectorAll('#ch-style button').forEach((b) => b.onclick = () => { prof.hairStyle = b.dataset.v; draw(); this.game.previewProfile(prof); });
      body.querySelectorAll('#sw-shirt button').forEach((b) => b.onclick = () => { prof.shirt = +b.dataset.v < 0 ? null : SHIRTS[+b.dataset.v]; draw(); this.game.previewProfile(prof); });
      $('#b-start').onclick = () => { this.game.audio.unlock(); onStart({ ...prof }); };
    };
    draw();
    this.game.previewProfile(prof);
  }

  hideTitle() { $('#title').classList.add('hidden'); }
}
