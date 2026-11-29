// Resources, production, research, ages and the rocket.
import { BUILDINGS, TECHS, ERAS, ADVANCE, TRADE_ROUTES, ROCKET_PART_COST, RES } from './content.js';
import * as GEN from './gen.js';

export const RES_KEYS = Object.keys(RES);
const VILLAGE_IDS = new Set(GEN.VILLAGES.map((v) => v.id));

export class Economy {
  constructor(game) {
    this.game = game;
    this.res = { wood: 30, stone: 15, food: 70, gold: 20, iron: 0, knowledge: 0 };
    this.pop = 6;
    this.popT = 0;
    this.era = 0;
    this.techs = new Set();
    this.buildings = [];
    this.routes = new Set();
    this.rocketParts = 0;
    this.launched = false;
    this.stats = { wood_gathered: 0, stone_gathered: 0, food_gathered: 0, pets: 0, chests: 0, boat: 0, flights: 0, fish: 0, built: 0 };
    this.discovered = new Set(['hearthvale']);
    this._rates = null;
    this._rt = 0;
    this.starving = false;
  }

  get bonus() { return this.game.player?.cls.bonus ?? {}; }
  get cap() {
    let c = 10;
    for (const b of this.buildings) c += BUILDINGS[b.type].pop ?? 0;
    return c;
  }
  count(type) { return this.buildings.filter((b) => b.type === type).length; }
  get villagesFound() { return [...this.discovered].filter((d) => VILLAGE_IDS.has(d)).length; }
  get landmarksFound() { return [...this.discovered].filter((d) => !VILLAGE_IDS.has(d)).length; }

  bump(stat, n = 1) { this.stats[stat] = (this.stats[stat] ?? 0) + n; this.game.emit?.('stats'); }

  costOf(type) {
    const def = BUILDINGS[type];
    const n = this.count(type);
    const scale = (1 + 0.12 * n) * (1 - (this.bonus.cost ?? 0));
    const out = {};
    for (const [k, v] of Object.entries(def.cost)) out[k] = Math.ceil(v * scale);
    return out;
  }
  canAfford(cost) { return Object.entries(cost).every(([k, v]) => (this.res[k] ?? 0) >= v); }
  pay(cost) {
    if (!this.canAfford(cost)) return false;
    for (const [k, v] of Object.entries(cost)) this.res[k] -= v;
    this.game.emit?.('res');
    return true;
  }
  give(gain, mult = 1) {
    for (const [k, v] of Object.entries(gain)) this.res[k] = (this.res[k] ?? 0) + v * mult;
    this.game.emit?.('res');
  }

  // can this building be built right now? returns a reason if not
  buildable(type) {
    const d = BUILDINGS[type];
    if (d.era > this.era) return `Needs the ${ERAS[d.era].name}`;
    if (d.tech && !this.techs.has(d.tech)) return `Research ${TECHS[d.tech].name} first`;
    if (d.limit && this.count(type) >= d.limit) return d.limit === 1 ? 'You already have one' : `Limit of ${d.limit}`;
    if (d.needs && !this.count(d.needs)) return `Build a ${BUILDINGS[d.needs].name} first`;
    return null;
  }

  canResearch(id) {
    const t = TECHS[id];
    if (this.techs.has(id)) return 'Done';
    if (t.era > this.era) return `Needs the ${ERAS[t.era].name}`;
    if (!this.canAfford(t.cost)) return 'Not enough resources';
    return null;
  }
  research(id) {
    if (this.canResearch(id)) return false;
    this.pay(TECHS[id].cost);
    this.techs.add(id);
    this._rates = null;
    this.game.emit?.('tech', id);
    return true;
  }

  advanceNeeds() {
    const a = ADVANCE[this.era];
    if (!a) return null;
    const list = [];
    for (const t of a.techs) list.push({ label: `Research ${TECHS[t].name}`, ok: this.techs.has(t) });
    list.push({ label: `Population ${Math.floor(this.pop)} / ${a.pop}`, ok: this.pop >= a.pop });
    if (a.villages) list.push({ label: `Villages visited ${this.villagesFound} / ${a.villages}`, ok: this.villagesFound >= a.villages });
    if (a.landmarks) list.push({ label: `Landmarks found ${this.landmarksFound} / ${a.landmarks}`, ok: this.landmarksFound >= a.landmarks });
    list.push({ label: 'Pay ' + Object.entries(a.cost).map(([k, v]) => `${v} ${RES[k].name.toLowerCase()}`).join(', '), ok: this.canAfford(a.cost) });
    return list;
  }
  advance() {
    const needs = this.advanceNeeds();
    if (!needs || !needs.every((n) => n.ok)) return false;
    this.pay(ADVANCE[this.era].cost);
    this.era += 1;
    this._rates = null;
    this.game.emit?.('era', this.era);
    return true;
  }

  rocketReady() { return this.count('launchpad') > 0 && this.count('rocketfactory') > 0; }
  buildRocketPart() {
    if (!this.rocketReady() || this.rocketParts >= 3 || !this.canAfford(ROCKET_PART_COST)) return false;
    this.pay(ROCKET_PART_COST);
    this.rocketParts += 1;
    this.game.emit?.('rocket', this.rocketParts);
    return true;
  }

  rates() {
    if (this._rates && this._rt > 0) return this._rates;
    this._rt = 1;
    const prod = Object.fromEntries(RES_KEYS.map((k) => [k, 0]));
    let need = 0;
    for (const b of this.buildings) need += BUILDINGS[b.type].workers ?? 0;
    const eff = need > 0 ? Math.min(1, this.pop / need) : 1;
    for (const b of this.buildings) {
      const d = BUILDINGS[b.type];
      if (d.prod) for (const [k, v] of Object.entries(d.prod)) prod[k] += v * eff;
    }
    // the town hall collects a little on its own
    prod.gold += 0.08 * (1 + this.era);
    prod.knowledge += 0.1 * (1 + this.era);

    const all = Math.min(0.15, 0.03 * this.count('well')) + 0.2 * this.count('powerplant');
    const mult = Object.fromEntries(RES_KEYS.map((k) => [k, 1 + all]));
    mult.food += Math.min(0.6, 0.15 * this.count('windmill'));
    mult.knowledge += 0.2 * this.count('clocktower');
    if (this.techs.has('masonry')) mult.stone += 0.2;
    const bo = this.bonus;
    if (bo.food) mult.food += bo.food;
    if (bo.knowledge) mult.knowledge += bo.knowledge;
    if (bo.gold) mult.gold += bo.gold;
    for (const k of RES_KEYS) prod[k] *= mult[k];

    const trade = 1 + 0.5 * this.count('radiotower');
    for (const v of this.routes) for (const [k, n] of Object.entries(TRADE_ROUTES[v] ?? {})) prod[k] += n * trade;

    const use = this.pop * 0.016;
    this._rates = { prod, use, eff, need, mult };
    return this._rates;
  }

  tick(dt) {
    this._rt -= dt;
    const r = this.rates();
    for (const k of RES_KEYS) this.res[k] += r.prod[k] * dt;
    this.res.food -= r.use * dt;
    this.starving = this.res.food <= 0;
    if (this.res.food < 0) this.res.food = 0;
    this.popT += dt;
    if (!this.starving && this.res.food > 2 && this.pop < this.cap && this.popT > 3.5) {
      this.popT = 0;
      this.pop += 1;
      this._rates = null;
      this.game.emit?.('pop');
    } else if (this.starving && this.popT > 9 && this.pop > 4) {
      this.popT = 0;
      this.pop -= 1;
      this._rates = null;
      this.game.emit?.('pop');
    } else if (this.pop > this.cap && this.popT > 4) {
      this.popT = 0;
      this.pop -= 1;
      this._rates = null;
    }
  }

  serialize() {
    return {
      res: this.res, pop: this.pop, era: this.era, techs: [...this.techs], routes: [...this.routes],
      buildings: this.buildings.map((b) => ({ id: b.id, type: b.type, x: b.x, z: b.z, rot: b.rot, era: b.era, seed: b.seed })),
      rocketParts: this.rocketParts, launched: this.launched, stats: this.stats, discovered: [...this.discovered],
    };
  }
  load(d) {
    Object.assign(this.res, d.res);
    this.pop = d.pop; this.era = d.era;
    this.techs = new Set(d.techs); this.routes = new Set(d.routes);
    this.rocketParts = d.rocketParts ?? 0; this.launched = !!d.launched;
    Object.assign(this.stats, d.stats);
    this.discovered = new Set(d.discovered);
    this._rates = null;
  }
}
