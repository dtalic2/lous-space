// Quest tracking: progress, hand-ins and rewards.
import { QUESTS, NPCS, RES } from './content.js';
import * as GEN from './gen.js';

const NPC_NAME = Object.fromEntries(NPCS.map((n) => [n.id, n.name]));

export class Quests {
  constructor(game) {
    this.game = game;
    this.active = new Map();   // id -> { start: { stat: value } }
    this.done = new Set();
    this.notified = new Set();
  }

  get eco() { return this.game.economy; }

  start(id) {
    if (this.active.has(id) || this.done.has(id)) return;
    const q = QUESTS[id];
    const start = {};
    for (const g of q.goals) if (g.type === 'stat') start[g.stat] = this.eco.stats[g.stat] ?? 0;
    this.active.set(id, { start });
    this.game.emit?.('quest', { id, started: true });
  }

  goalState(id, g) {
    const e = this.eco;
    const st = this.active.get(id)?.start ?? {};
    switch (g.type) {
      case 'stat': { const cur = (e.stats[g.stat] ?? 0) - (st[g.stat] ?? 0); return { cur: Math.min(cur, g.n), n: g.n, ok: cur >= g.n }; }
      case 'build': { const c = e.count(g.what); return { cur: Math.min(c, g.n), n: g.n, ok: c >= g.n }; }
      case 'tech': return { cur: e.techs.has(g.what) ? 1 : 0, n: 1, ok: e.techs.has(g.what) };
      case 'era': return { cur: Math.min(e.era, g.n), n: g.n, ok: e.era >= g.n, hide: true };
      case 'discover': return { cur: e.discovered.has(g.what) ? 1 : 0, n: 1, ok: e.discovered.has(g.what) };
      // Millbillville doesn't count: show how many *other* villages you've visited
      case 'villages': { const c = e.villagesFound; return { cur: Math.min(c, g.n) - 1, n: g.n - 1, ok: c >= g.n }; }
      case 'deliver': {
        const ok = e.canAfford(g.res);
        const [k, v] = Object.entries(g.res)[0];
        return { cur: Math.min(Math.floor(e.res[k]), v), n: v, ok };
      }
      case 'launch': return { cur: e.launched ? 1 : 0, n: 1, ok: e.launched };
      default: return { cur: 0, n: 1, ok: false };
    }
  }

  progress(id) {
    return QUESTS[id].goals.map((g) => ({ label: g.label, ...this.goalState(id, g) }));
  }
  complete(id) { return this.progress(id).every((p) => p.ok); }

  // quests this person can offer now
  offers(npcId) {
    const out = [];
    for (const [id, q] of Object.entries(QUESTS)) {
      if (q.giver !== npcId || q.main || this.active.has(id) || this.done.has(id)) continue;
      out.push(id);
    }
    return out;
  }
  turnIns(npcId) {
    return [...this.active.keys()].filter((id) => QUESTS[id].giver === npcId && !QUESTS[id].main && this.complete(id));
  }

  finish(id) {
    const q = QUESTS[id];
    const e = this.eco;
    for (const g of q.goals) if (g.type === 'deliver') e.pay(g.res);
    e.give(q.reward);
    if (q.route) {
      e.routes.add(q.route);
      e._rates = null;
    }
    this.active.delete(id);
    this.done.add(id);
    this.game.emit?.('quest', { id, finished: true });
    if (q.next) this.start(q.next);
  }

  update() {
    this.target = null;
    for (const id of this.active.keys()) { const t = this.targetOf(id); if (t) { this.target = t; break; } }
    for (const id of [...this.active.keys()]) {
      const q = QUESTS[id];
      if (!this.complete(id)) { this.notified.delete(id); continue; }
      if (q.main) {
        this.finish(id);
        this.game.ui?.questDone(id);
      } else if (!this.notified.has(id)) {
        this.notified.add(id);
        this.game.ui?.toast(`✅ "${q.title}" is ready. Go back to ${NPC_NAME[q.giver]}!`, 'quest');
      }
    }
    // markers over people's heads
    const life = this.game.life;
    if (!life) return;
    for (const n of life.npcs) {
      let m = null;
      if (this.turnIns(n.id).length) m = 'turnin';
      else if (this.offers(n.id).length) m = 'offer';
      life.setMarker(n, m);
    }
  }

  // where to go next for the quest tracker / map
  targetOf(id) {
    const q = QUESTS[id];
    const G = this.game, p = G.player?.pos;
    for (const g of q.goals) {
      const s = this.goalState(id, g);
      if (s.ok) continue;
      if (g.type === 'stat' && p) {
        if (g.stat === 'wood_gathered') {
          const t = G.nature.nearest(p.x, p.z, 120, (it) => it.type === 'tree');
          if (t) return { x: t.x, z: t.z, label: 'Trees to chop', near: true };
        }
        if (g.stat === 'pets') {
          let best = null, bd = 1e9;
          for (const a of G.life.animals) { if (a.water) continue; const d = Math.hypot(a.x - p.x, a.z - p.z); if (d < bd) { bd = d; best = a; } }
          if (best) return { x: best.x, z: best.z, label: 'Animals', near: true };
        }
        if (g.stat === 'chests') {
          let best = null, bd = 1e9;
          for (const c of G.villageData.chests) { if (c.opened) continue; const d = Math.hypot(c.x - p.x, c.z - p.z); if (d < bd) { bd = d; best = c; } }
          if (best && bd < 400) return { x: best.x, z: best.z, label: 'Treasure', near: true };
        }
      }
      if (g.type === 'discover') {
        const l = GEN.LANDMARKS.find((x) => x.id === g.what) ?? GEN.VILLAGES.find((x) => x.id === g.what);
        if (l) return { x: l.x, z: l.z, label: l.name };
      }
      if (g.type === 'villages') {
        const v = GEN.VILLAGES.find((x) => !this.eco.discovered.has(x.id));
        if (v) return { x: v.x, z: v.z, label: v.name };
      }
    }
    if (!q.main && this.complete(id)) {
      const n = this.game.life?.npcs.find((x) => x.id === q.giver);
      if (n) return { x: n.x, z: n.z, label: n.name };
    }
    return null;
  }

  rewardText(r) {
    return Object.entries(r).map(([k, v]) => `${RES[k].icon} ${v}`).join('  ');
  }

  serialize() {
    return { active: [...this.active.entries()], done: [...this.done] };
  }
  load(d) {
    this.active = new Map(d.active);
    this.done = new Set(d.done);
  }
}
