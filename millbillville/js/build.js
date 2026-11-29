// Placing, spawning and removing the player's buildings.
import * as THREE from 'three';
import * as GEN from './gen.js';
import { BUILDINGS } from './content.js';
import { BUILD_MODELS, townHall, makeRocket, setRocketParts, makeBiplane } from './buildings.js';
import { Builder, MAT } from './models.js';
import { makeSails } from './villages.js';
import { makeAnimal } from './characters.js';

const WALKABLE = new Set(['farm', 'market', 'airfield', 'launchpad', 'quarry', 'harbor']);
const toWorld = (x0, z0, ry, lx, lz) => [x0 + lx * Math.cos(ry) + lz * Math.sin(ry), z0 - lx * Math.sin(ry) + lz * Math.cos(ry)];

export class BuildSystem {
  constructor(game) {
    this.game = game;
    this.type = null;
    this.rot = 0;
    this.ghost = null;
    this.valid = false;
    this.reason = '';
    this.nextId = 1;
    this.ghostMat = new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, opacity: 0.6, emissive: 0x30ff60, emissiveIntensity: 0.3, depthWrite: false });
    this.footMat = new THREE.MeshBasicMaterial({ color: 0x4cff7a, transparent: true, opacity: 0.3, depthWrite: false });
    this.ray = new THREE.Raycaster();
    this.townHallObj = null;
  }

  get active() { return !!this.type; }

  begin(type) {
    this.cancel();
    this.type = type;
    const b = new Builder(1234, 0.04);
    BUILD_MODELS[type](b, { era: this.game.economy.era, baseY: 1 });
    const g = b.build();
    const grp = new THREE.Group();
    for (const geo of [g.body, g.glow]) if (geo) grp.add(new THREE.Mesh(geo, this.ghostMat));
    const [w, d] = BUILDINGS[type].size;
    const foot = new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), this.footMat);
    foot.position.y = 0.15;
    foot.renderOrder = 3;
    grp.add(foot);
    this.ghost = grp;
    this.game.scene.add(grp);
    this.game.emit?.('buildmode', true);
  }

  cancel() {
    if (this.ghost) this.game.scene.remove(this.ghost);
    this.ghost = null;
    this.type = null;
    this.game.emit?.('buildmode', false);
  }

  rotate() { this.rot = (this.rot + Math.PI / 2) % (Math.PI * 2); }

  pointOnGround(sx, sy) {
    const cam = this.game.camera;
    const ndc = new THREE.Vector2((sx / window.innerWidth) * 2 - 1, -(sy / window.innerHeight) * 2 + 1);
    this.ray.setFromCamera(ndc, cam);
    const o = this.ray.ray.origin, d = this.ray.ray.direction;
    let prev = 0;
    for (let t = 1; t < 400; t += 1.5) {
      const x = o.x + d.x * t, y = o.y + d.y * t, z = o.z + d.z * t;
      if (y < Math.max(GEN.groundAt(x, z), 0)) {
        // refine between prev and t
        let a = prev, b = t;
        for (let k = 0; k < 8; k++) {
          const m = (a + b) / 2;
          const mx = o.x + d.x * m, my = o.y + d.y * m, mz = o.z + d.z * m;
          if (my < Math.max(GEN.groundAt(mx, mz), 0)) b = m; else a = m;
        }
        return { x: o.x + d.x * b, z: o.z + d.z * b };
      }
      prev = t;
    }
    return null;
  }

  footprint(type, x, z, rot) {
    const [w, d] = BUILDINGS[type].size;
    const pts = [];
    for (let i = 0; i <= 2; i++) for (let j = 0; j <= 2; j++) pts.push(toWorld(x, z, rot, (i / 2 - 0.5) * w, (j / 2 - 0.5) * d));
    return { w, d, pts };
  }

  check(type, x, z, rot) {
    const g = this.game, e = g.economy;
    const why = e.buildable(type);
    if (why) return { ok: false, reason: why };
    if (!e.canAfford(e.costOf(type))) return { ok: false, reason: 'Not enough resources' };
    const home = GEN.HOME;
    if (Math.hypot(x - home.x, z - home.z) > GEN.BUILD_RADIUS) return { ok: false, reason: 'Build close to Millbillville' };
    const { w, d, pts } = this.footprint(type, x, z, rot);
    const def = BUILDINGS[type];
    let lo = Infinity, hi = -Infinity;
    if (def.water) {
      // harbour: back on land, front in the water
      const back = toWorld(x, z, rot, 0, -d / 2), front = toWorld(x, z, rot, 0, d / 2 + 6);
      const hb = GEN.groundAt(back[0], back[1]), hf = GEN.groundAt(front[0], front[1]);
      if (hb < 0.4) return { ok: false, reason: 'The back must be on land' };
      if (hf > -0.8) return { ok: false, reason: 'Face it towards deeper water' };
      lo = hi = hb;
    } else {
      for (const [px, pz] of pts) {
        const h = GEN.groundAt(px, pz);
        lo = Math.min(lo, h); hi = Math.max(hi, h);
      }
      if (lo < 0.35) return { ok: false, reason: 'Too close to the water' };
      if (hi - lo > (type === 'airfield' ? 2.4 : 1.8)) return { ok: false, reason: 'The ground is too bumpy here' };
    }
    // overlapping houses, walls or other buildings?
    const c = Math.cos(rot), s = Math.sin(rot);
    let clash = false;
    g.colliders.query(x, z, Math.hypot(w, d) / 2 + 8, (o) => {
      if (clash || o.off || o.nature) return;
      const dx = o.x - x, dz = o.z - z;
      const lx = dx * c - dz * s, lz = dx * s + dz * c;
      const rr = o.r ?? Math.max(o.hw, o.hd);
      if (Math.abs(lx) < w / 2 + rr - 0.2 && Math.abs(lz) < d / 2 + rr - 0.2) clash = true;
    });
    if (!clash) {
      for (const b of e.buildings) {
        const [bw, bd] = BUILDINGS[b.type].size;
        const r1 = Math.hypot(w, d) / 2, r2 = Math.hypot(bw, bd) / 2;
        if (Math.hypot(b.x - x, b.z - z) < (r1 + r2) * 0.72) { clash = true; break; }
      }
    }
    if (clash) return { ok: false, reason: 'Something is in the way' };
    const p = g.player.pos;
    const local = [(p.x - x) * c - (p.z - z) * s, (p.x - x) * s + (p.z - z) * c];
    if (Math.abs(local[0]) < w / 2 + 0.3 && Math.abs(local[1]) < d / 2 + 0.3 && !WALKABLE.has(type)) return { ok: false, reason: 'Step out of the way first' };
    return { ok: true, baseY: hi };
  }

  update(dt, input) {
    if (!this.type) return;
    const g = this.game;
    if (input.was('KeyR')) this.rotate();
    let p = null;
    if (!input.touch && input.mouse.inside) p = this.pointOnGround(input.mouse.x, input.mouse.y);
    const [w, d] = BUILDINGS[this.type].size;
    if (!p || Math.hypot(p.x - g.player.pos.x, p.z - g.player.pos.z) > 80) {
      const f = g.player.facing;
      const dist = Math.max(w, d) / 2 + 3;
      p = { x: g.player.pos.x + f.x * dist, z: g.player.pos.z + f.z * dist };
    }
    const x = Math.round(p.x), z = Math.round(p.z);
    const res = this.check(this.type, x, z, this.rot);
    this.valid = res.ok;
    this.reason = res.ok ? '' : res.reason;
    this.pos = { x, z, y: res.baseY ?? GEN.groundAt(x, z) };
    this.ghost.position.set(x, Math.max(this.pos.y, 0), z);
    this.ghost.rotation.y = this.rot;
    this.ghostMat.emissive.set(res.ok ? 0x30ff60 : 0xff4030);
    this.footMat.color.set(res.ok ? 0x4cff7a : 0xff5a4a);
    if (input.click && input.click.type === 'mouse') this.place();
  }

  place() {
    if (!this.type || !this.valid) {
      if (this.type) this.game.ui?.toast(`🚫 ${this.reason}`, 'warn');
      return false;
    }
    const g = this.game, e = g.economy;
    const type = this.type;
    if (!e.pay(e.costOf(type))) return false;
    const rec = { id: this.nextId++, type, x: this.pos.x, z: this.pos.z, rot: this.rot, era: e.era, seed: Math.floor(Math.random() * 1e6) };
    const gained = this.spawn(rec);
    e.buildings.push(rec);
    e._rates = null;
    e.bump('built');
    g.emit?.('built', rec);
    if (gained.wood || gained.stone) e.give(gained);
    g.audio?.sfx('build');
    for (let i = 0; i < 24; i++) g.particles.emit('puff', rec.x + (Math.random() - 0.5) * 6, rec.y + 0.5, rec.z + (Math.random() - 0.5) * 6, { color: 0xe8dcc0, size: 2.2, grow: 1.5, life: 1.2, vy: 1.5, alpha: 0.8 });
    // keep building the same thing if you can still afford it
    if (!e.canAfford(e.costOf(type)) || e.buildable(type)) this.cancel();
    return true;
  }

  // Create the model and everything that goes with it. Returns resources from cleared trees.
  spawn(rec) {
    const g = this.game;
    const def = BUILDINGS[rec.type];
    const [w, d] = def.size;
    let y;
    if (def.water) {
      const back = toWorld(rec.x, rec.z, rec.rot, 0, -d / 2);
      y = Math.max(GEN.groundAt(back[0], back[1]), 0.4);
    } else {
      y = -Infinity;
      for (const [px, pz] of this.footprint(rec.type, rec.x, rec.z, rec.rot).pts) y = Math.max(y, GEN.groundAt(px, pz));
    }
    rec.y = y;
    rec.id = rec.id ?? this.nextId++;
    this.nextId = Math.max(this.nextId, rec.id + 1);
    const b = new Builder(rec.seed ?? rec.id * 31, 0.06);
    const extras = BUILD_MODELS[rec.type](b, { era: rec.era, baseY: y }) || {};
    const obj = b.toObject();
    obj.position.set(rec.x, y, rec.z);
    obj.rotation.y = rec.rot;
    g.scene.add(obj);
    rec.obj = obj;
    rec.parts = [];

    if (!WALKABLE.has(rec.type)) {
      rec.col = g.colliders.insert({ x: rec.x, z: rec.z, hw: w / 2 - 0.3, hd: d / 2 - 0.3, rot: rec.rot, building: true, h: 11 });
    } else if (rec.type === 'harbor') {
      const [hx, hz] = toWorld(rec.x, rec.z, rec.rot, 0, -2.5);
      rec.col = g.colliders.insert({ x: hx, z: hz, hw: 2.8, hd: 1.8, rot: rec.rot, building: true });
    } else {
      rec.col = g.colliders.insert({ x: rec.x, z: rec.z, hw: w / 2 - 0.3, hd: d / 2 - 0.3, rot: rec.rot, building: true, off: true });
    }
    const world = (p) => { const [wx, wz] = toWorld(rec.x, rec.z, rec.rot, p[0], p[2]); return [wx, y + p[1], wz]; };
    for (const s of extras.smoke ?? []) { const p = world(s); g.smoke.push({ p, heavy: extras.heavySmoke, steam: extras.steam, rec }); }
    if (extras.sails) {
      const s = makeSails(rec.x, y, rec.z, rec.rot, 0.8);
      g.scene.add(s.mesh); g.sails.push(s); rec.parts.push(s.mesh); s.rec = rec;
    }
    if (extras.horse) {
      const h = makeAnimal('horse', rec.id);
      const p = world(extras.horse);
      h.position.set(p[0], p[1], p[2]);
      h.rotation.y = rec.rot;
      g.scene.add(h); rec.parts.push(h);
      rec.horse = h;
    }
    if (extras.plane) {
      const pl = makeBiplane();
      const p = world(extras.plane);
      pl.position.set(p[0], p[1], p[2]);
      pl.rotation.y = rec.rot + Math.PI / 2;
      g.scene.add(pl); rec.parts.push(pl);
      rec.plane = pl;
      rec.planeAt = p;
    }
    if (extras.dockEnd) {
      const p = world(extras.dockEnd);
      rec.dock = p;
      // walk out along the pier
      const [px, pz] = toWorld(rec.x, rec.z, rec.rot, 0, 5.5);
      rec.platform = { x: px, z: pz, hw: 1.6, hd: 6.4, rot: rec.rot, y: Math.max(y + Math.max(1 - y, 0.3) - 1 + 1.12, 1.12) };
      g.platforms.push(rec.platform);
    }
    if (extras.rocket) {
      const r = makeRocket();
      const p = world(extras.rocket);
      r.position.set(p[0], p[1], p[2]);
      setRocketParts(r, g.economy.rocketParts);
      g.scene.add(r); rec.parts.push(r);
      rec.rocket = r;
      g.rocket = r;
      rec.platform = { x: rec.x, z: rec.z, hw: 7, hd: 7, rot: rec.rot, y: y + 0.6 };
      g.platforms.push(rec.platform);
    }
    g.buildingSpots.push({ type: 'building', rec, x: rec.x, z: rec.z, r: Math.max(w, d) / 2 + 1.5 });
    return g.nature.clearArea(rec.x, rec.z, w / 2 + 0.5, d / 2 + 0.5, rec.rot);
  }

  demolish(rec) {
    const g = this.game, e = g.economy;
    g.scene.remove(rec.obj);
    for (const p of rec.parts) g.scene.remove(p);
    if (rec.col) g.colliders.remove(rec.col);
    if (rec.platform) g.platforms.splice(g.platforms.indexOf(rec.platform), 1);
    g.smoke = g.smoke.filter((s) => s.rec !== rec);
    g.sails = g.sails.filter((s) => s.rec !== rec);
    g.buildingSpots = g.buildingSpots.filter((s) => s.rec !== rec);
    if (rec.rocket) g.rocket = null;
    e.buildings.splice(e.buildings.indexOf(rec), 1);
    e._rates = null;
    const refund = {};
    for (const [k, v] of Object.entries(BUILDINGS[rec.type].cost)) refund[k] = Math.floor(v * 0.5);
    e.give(refund);
    g.emit?.('built', rec);
  }

  // the town hall, rebuilt in the style of the current age
  setTownHall(era) {
    const g = this.game;
    const spot = g.villageData.townHall;
    if (this.townHallObj) g.scene.remove(this.townHallObj);
    const b = new Builder(4242 + era, 0.05);
    townHall(b, era);
    const obj = b.toObject();
    const y = GEN.groundAt(spot.x, spot.z);
    obj.position.set(spot.x, y, spot.z);
    obj.rotation.y = spot.ry;
    g.scene.add(obj);
    this.townHallObj = obj;
    if (!this.townHallCol) this.townHallCol = g.colliders.insert({ x: spot.x, z: spot.z, hw: 5.2, hd: 4.3, rot: spot.ry, building: true, h: 16 });
  }
}
