// Scatters trees, rocks, bushes, flowers and grass over the land, draws them with
// instancing (split into map cells so far-away cells can be skipped) and keeps a
// list of the ones you can harvest.
import * as THREE from 'three';
import * as GEN from './gen.js';
import { NATURE, MAT, LOD } from './models.js';
import { mulberry32, smoothstep, distToPolyline } from './noise.js';
import { SpatialHash } from './spatial.js';

export const CELL = 175;
const CELLS = Math.ceil(GEN.SIZE / CELL);

const VARIANTS = { oak: 2, autumn: 2, cypress: 2, pine: 2, snowpine: 1, palm: 2, umbrella: 1, bush: 1, berry: 1, rock: 2, cactus: 2, flowers: 4, grass: 1, reeds: 1, mushroom: 1, stump: 1 };
const TREE_KINDS = new Set(['oak', 'autumn', 'cypress', 'pine', 'snowpine', 'palm', 'umbrella']);
// how far away each kind is still drawn (fraction of the view distance)
const RANGE = { grass: 0.32, flowers: 0.45, mushroom: 0.3, reeds: 0.45, bush: 0.7, berry: 0.7, rock: 0.85 };
const NO_SHADOW = new Set(['grass', 'flowers', 'mushroom', 'reeds']);
const LOD_KINDS = new Set(['oak', 'autumn', 'cypress', 'pine', 'snowpine', 'palm', 'umbrella', 'bush', 'berry']);
const LOD_NEAR = 70; // cells closer than this use the detailed trees

function waterDistance(x, z) {
  let best = Infinity;
  for (const rv of GEN.RIVERS) {
    const r = distToPolyline(x, z, rv.pts);
    best = Math.min(best, r.d - (rv.w0 + (rv.w1 - rv.w0) * ((r.i + r.t) / (rv.pts.length - 1))));
  }
  for (const lk of GEN.LAKES) best = Math.min(best, Math.hypot(x - lk.x, z - lk.z) - lk.r);
  return best;
}

export class Nature {
  constructor(scene, world, quality) {
    this.scene = scene;
    this.world = world;
    this.quality = quality;
    this.items = [];
    this.hash = new SpatialHash(12);       // harvestable things
    this.colliders = null;                 // set by the game (shared with buildings)
    this.cells = [];
    this.regrow = [];
    this.clearings = [];                   // circles where nothing should grow (village spots)
    this._m = new THREE.Matrix4();
    this._q = new THREE.Quaternion();
    this._v = new THREE.Vector3();
    this._s = new THREE.Vector3();
  }

  blocked(x, z, extra = 0) {
    for (const c of this.clearings) if ((x - c.x) ** 2 + (z - c.z) ** 2 < (c.r + extra) ** 2) return true;
    return false;
  }

  scatter() {
    const rnd = mulberry32(GEN.SEED + 5);
    const items = this.items;
    const add = (kind, x, z, s, extra = {}) => {
      const v = Math.floor(rnd() * VARIANTS[kind]);
      items.push({ kind, v, x, z, y: GEN.groundAt(x, z), s, ry: rnd() * Math.PI * 2, ...extra });
    };
    const pass = (spacing, fn) => {
      for (let z = -GEN.HALF + 8; z < GEN.HALF - 8; z += spacing) {
        for (let x = -GEN.HALF + 8; x < GEN.HALF - 8; x += spacing) {
          const px = x + (rnd() - 0.5) * spacing * 0.9, pz = z + (rnd() - 0.5) * spacing * 0.9;
          fn(px, pz, rnd());
        }
      }
    };
    const home = GEN.HOME;
    const info = (x, z) => {
      const h = GEN.groundAt(x, z);
      const R = GEN.regionWeights(x, z);
      const road = GEN.roadInfo(x, z);
      const { v, d } = GEN.nearestVillage(x, z);
      const slope = GEN.slopeAt(x, z);
      let lm = Infinity;
      for (const l of GEN.LANDMARKS) lm = Math.min(lm, Math.hypot(x - l.x, z - l.z));
      return { h, R, road, v, vd: d, slope, lm };
    };

    // trees
    pass(7, (x, z, r) => {
      const I = info(x, z);
      if (I.h < 0.7 || I.slope > 0.95 || I.road < 5 || I.lm < 16 || this.blocked(x, z, 3)) return;
      let dens = 0.05 + I.R.forest * 0.55;
      let vfac = 1;
      if (I.v.home) vfac = I.vd < 48 ? 0 : I.vd < GEN.BUILD_RADIUS ? 0.35 : 1;
      else if (I.vd < I.v.flat * 0.8) vfac = 0;
      else if (I.vd < I.v.flat * 1.2) vfac = 0.4;
      let kind = 'oak';
      const k = rnd();
      if (I.R.snow > 0.5) { kind = 'snowpine'; dens = 0.18 + I.R.forest * 0.35; }
      else if (I.R.desert > 0.5) {
        dens = waterDistance(x, z) < 22 || I.h < 3 ? 0.35 : 0.004;
        kind = 'palm';
      } else if (I.R.savanna > 0.5) { dens = 0.05 + I.R.forest * 0.1; kind = k < 0.7 ? 'umbrella' : k < 0.85 ? 'palm' : 'cypress'; }
      else if (I.R.autumn > 0.5) { dens = 0.32 + I.R.forest * 0.35; kind = k < 0.72 ? 'autumn' : k < 0.86 ? 'oak' : 'cypress'; }
      else if (I.R.taiga > 0.5 || I.h > 38) { dens = 0.2 + I.R.forest * 0.4; kind = k < 0.8 ? 'pine' : 'oak'; }
      else { kind = k < 0.5 ? 'oak' : k < 0.68 ? 'autumn' : k < 0.88 ? 'cypress' : 'umbrella'; }
      if (I.h > 62) dens *= 0.1;
      else if (I.h > 45) dens *= 0.45;
      if (r < dens * vfac) add(kind, x, z, 0.8 + rnd() * 0.55, { tree: true });
    });

    // rocks
    pass(13, (x, z, r) => {
      const I = info(x, z);
      if (I.h < 0.3 || I.road < 4 || I.lm < 12 || this.blocked(x, z, 2)) return;
      if (I.v.home ? I.vd < 40 : I.vd < I.v.flat * 0.8) return;
      let dens = 0.06 + smoothstep(25, 60, I.h) * 0.35 + smoothstep(0.6, 1.2, I.slope) * 0.3 + I.R.desert * 0.1;
      if (r < dens) add('rock', x, z, 0.6 + rnd() * (I.h > 30 ? 1.6 : 0.9), { mountain: I.h > 30 });
    });

    // bushes and berry bushes
    pass(10, (x, z, r) => {
      const I = info(x, z);
      if (I.h < 0.8 || I.slope > 0.8 || I.road < 4 || I.lm < 10 || I.R.desert > 0.5 || I.R.snow > 0.6 || this.blocked(x, z, 2)) return;
      if (I.v.home ? I.vd < 40 : I.vd < I.v.flat * 0.75) return;
      const dens = 0.07 + I.R.forest * 0.15 + I.R.autumn * 0.05;
      if (r < dens) add(rnd() < 0.22 ? 'berry' : 'bush', x, z, 0.8 + rnd() * 0.5, { berries: true });
    });

    // flowers, mostly in wildflower patches
    const fn = GEN.noises.nE;
    pass(5, (x, z, r) => {
      const I = info(x, z);
      if (I.h < 1.2 || I.slope > 0.7 || I.road < 2.8 || I.R.desert > 0.4 || I.R.snow > 0.4 || I.h > 40 || this.blocked(x, z)) return;
      if (I.vd < 13) return;
      const patch = smoothstep(0.15, 0.55, fn(x * 0.018 + 50, z * 0.018));
      const dens = (0.05 + patch * 0.42) * (1 - I.R.forest * 0.6) + I.R.autumn * 0.03;
      if (r < dens) add('flowers', x, z, 1.15 + rnd() * 0.85);
    });

    // grass tufts, tinted to match the ground
    const gs = this.quality.grass;
    if (gs > 0) pass(gs, (x, z, r) => {
      const I = info(x, z);
      if (I.h < 1.3 || I.slope > 0.8 || I.road < 2.8 || I.R.desert > 0.6 || I.R.snow > 0.5 || I.h > 45 || this.blocked(x, z)) return;
      if (I.vd < 18) return;
      if (r < 0.5) add('grass', x, z, 1.0 + rnd() * 0.9, { tint: true });
    });

    // desert cacti
    pass(15, (x, z, r) => {
      const I = info(x, z);
      if (I.R.desert < 0.5 || I.h < 1 || I.road < 5 || I.vd < 50 || I.lm < 12) return;
      if (r < 0.22) add('cactus', x, z, 0.8 + rnd() * 0.5);
    });

    // reeds by rivers and lakes
    pass(4.5, (x, z, r) => {
      const h = GEN.groundAt(x, z);
      if (h < -0.6 || h > 0.9) return;
      if (waterDistance(x, z) > 14) return;
      if (GEN.roadInfo(x, z) < 6 || this.blocked(x, z)) return;
      if (r < 0.45) add('reeds', x, z, 0.8 + rnd() * 0.5);
    });

    // mushrooms on forest floors
    pass(9, (x, z, r) => {
      const I = info(x, z);
      if (I.h < 1 || I.road < 3 || (I.R.forest < 0.4 && I.R.autumn < 0.5) || this.blocked(x, z)) return;
      if (r < 0.14) add('mushroom', x, z, 0.8 + rnd() * 0.6);
    });
  }

  buildMeshes() {
    const groups = new Map(); // cellIndex|kind|variant -> items
    for (const it of this.items) {
      const ci = Math.min(CELLS - 1, Math.floor((it.x + GEN.HALF) / CELL)) + Math.min(CELLS - 1, Math.floor((it.z + GEN.HALF) / CELL)) * CELLS;
      const key = `${ci}|${it.kind}|${it.v}`;
      let g = groups.get(key);
      if (!g) { g = []; groups.set(key, g); }
      g.push(it);
    }
    const geos = {}, lows = {};
    for (const [kind, n] of Object.entries(VARIANTS)) {
      geos[kind] = []; lows[kind] = [];
      for (let v = 0; v < n; v++) {
        geos[kind].push(NATURE[kind](v));
        if (LOD_KINDS.has(kind)) { LOD.low = true; lows[kind].push(NATURE[kind](v)); LOD.low = false; }
      }
    }
    for (let c = 0; c < CELLS * CELLS; c++) {
      this.cells.push({ cx: -GEN.HALF + (c % CELLS + 0.5) * CELL, cz: -GEN.HALF + (Math.floor(c / CELLS) + 0.5) * CELL, meshes: [] });
    }
    const col = new THREE.Color();
    for (const [key, list] of groups) {
      const [ci, kind, v] = key.split('|');
      const mat = TREE_KINDS.has(kind) || kind === 'grass' || kind === 'bush' || kind === 'berry' || kind === 'reeds' ? MAT.foliage : MAT.body;
      const mesh = new THREE.InstancedMesh(geos[kind][+v], mat, list.length);
      list.forEach((it, i) => {
        it.mesh = mesh; it.index = i;
        this.writeMatrix(it, it.s);
        if (it.tint) {
          const c = this.world.colors;
          const gi = Math.round((it.x + GEN.HALF) / GEN.STEP), gj = Math.round((it.z + GEN.HALF) / GEN.STEP);
          const k = (gj * GEN.N + gi) * 3;
          col.setRGB(c[k] * 1.18, c[k + 1] * 1.18, c[k + 2] * 1.12);
        } else {
          const t = 0.88 + ((i * 7919) % 100) / 100 * 0.24;
          col.setRGB(t, t, t);
        }
        mesh.setColorAt(i, col);
      });
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      mesh.computeBoundingSphere();
      mesh.castShadow = !NO_SHADOW.has(kind) && this.quality.shadows > 0;
      mesh.receiveShadow = true;
      mesh.userData.range = RANGE[kind] ?? 1;
      this.scene.add(mesh);
      this.cells[+ci].meshes.push(mesh);
      if (LOD_KINDS.has(kind)) {
        // a simpler copy for when the cell is far away; shares the same positions
        const lo = new THREE.InstancedMesh(lows[kind][+v], mat, list.length);
        lo.instanceMatrix = mesh.instanceMatrix;
        lo.instanceColor = mesh.instanceColor;
        lo.computeBoundingSphere();
        lo.castShadow = false;
        lo.receiveShadow = true;
        lo.userData.range = mesh.userData.range;
        lo.userData.lod = 'lo';
        mesh.userData.lod = 'hi';
        lo.visible = false;
        this.scene.add(lo);
        this.cells[+ci].meshes.push(lo);
      }
    }

    // stumps left behind after chopping
    this.stumps = new THREE.InstancedMesh(NATURE.stump(0), MAT.body, 400);
    this.stumps.count = 0;
    this.stumps.castShadow = true;
    this.stumps.frustumCulled = false;
    this.scene.add(this.stumps);
    this.stumpList = [];

    // register harvestable things
    for (const it of this.items) {
      if (it.tree) {
        it.type = 'tree';
        this.hash.insert(it);
        it.r = 0.9 * it.s;
        it.col = this.colliders.insert({ x: it.x, z: it.z, r: 0.45 * it.s, nature: true });
      } else if (it.kind === 'rock') {
        it.type = 'rock'; it.r = 1.1 * it.s;
        this.hash.insert(it);
        it.col = this.colliders.insert({ x: it.x, z: it.z, r: 0.85 * it.s, nature: true });
      } else if (it.kind === 'berry') {
        it.type = 'berry'; it.r = 1.2;
        this.hash.insert(it);
      } else if (it.kind === 'cactus') {
        it.col = this.colliders.insert({ x: it.x, z: it.z, r: 0.5 * it.s, nature: true });
      }
    }
  }

  writeMatrix(it, scale) {
    this._q.setFromAxisAngle(this._v.set(0, 1, 0), it.ry);
    this._m.compose(this._v.set(it.x, it.y - 0.05, it.z), this._q, this._s.set(scale, scale, scale));
    it.mesh.setMatrixAt(it.index, this._m);
    it.mesh.instanceMatrix.needsUpdate = true;
  }

  // remove an item (chopped, mined, picked, or cleared for a building)
  take(it, { permanent = false, regrowIn = 120 } = {}) {
    if (it.gone) return;
    it.gone = true;
    if (it.kind === 'berry') {
      // berry bushes stay but lose their berries: swap for a plain bush look by shrinking
      this.writeMatrix(it, it.s * 0.75);
    } else {
      this.writeMatrix(it, 0);
    }
    if (it.col) it.col.off = true;
    if (it.tree && !permanent && this.stumpList.length < 400) {
      const i = this.stumpList.length;
      this._m.compose(this._v.set(it.x, it.y, it.z), this._q.identity(), this._s.set(it.s, it.s, it.s));
      this.stumps.setMatrixAt(i, this._m);
      this.stumps.count = i + 1;
      this.stumps.instanceMatrix.needsUpdate = true;
      this.stumpList.push(it);
      it.stump = i;
    }
    if (!permanent) this.regrow.push({ it, t: regrowIn });
    else it.permanent = true;
  }

  restore(it) {
    if (!it.gone || it.permanent) return;
    it.gone = false;
    this.writeMatrix(it, it.s);
    if (it.col) it.col.off = false;
    if (it.stump !== undefined) {
      // move the last stump into this slot
      const last = this.stumpList.length - 1;
      const lastIt = this.stumpList[last];
      if (lastIt !== it) {
        const m = new THREE.Matrix4();
        this.stumps.getMatrixAt(last, m);
        this.stumps.setMatrixAt(it.stump, m);
        this.stumpList[it.stump] = lastIt;
        lastIt.stump = it.stump;
      }
      this.stumpList.pop();
      this.stumps.count = this.stumpList.length;
      this.stumps.instanceMatrix.needsUpdate = true;
      it.stump = undefined;
    }
  }

  // clear everything inside a rectangle (for a new building); returns wood/stone gained
  clearArea(x, z, hw, hd, rot = 0) {
    const gained = { wood: 0, stone: 0 };
    const c = Math.cos(rot), s = Math.sin(rot);
    const r = Math.hypot(hw, hd) + 2;
    const hits = [];
    this.hash.query(x, z, r, (it) => hits.push(it));
    for (const it of this.items) {
      // small decorations aren't in the hash; check those nearby too
      if (it.type || it.permanent) continue;
      if (Math.abs(it.x - x) > r || Math.abs(it.z - z) > r) continue;
      hits.push(it);
    }
    for (const it of hits) {
      const dx = it.x - x, dz = it.z - z;
      const lx = dx * c - dz * s, lz = dx * s + dz * c;
      if (Math.abs(lx) > hw + 0.8 || Math.abs(lz) > hd + 0.8) continue;
      if (!it.gone) {
        if (it.tree) gained.wood += 3;
        if (it.kind === 'rock') gained.stone += 2;
      }
      if (!it.mesh) continue;
      this.writeMatrix(it, 0);
      it.gone = true;
      it.permanent = true;
      if (it.col) it.col.off = true;
      this.regrow = this.regrow.filter((g) => g.it !== it);
      if (it.stump !== undefined) { it.permanent = false; this.restore(it); this.writeMatrix(it, 0); it.gone = true; it.permanent = true; }
    }
    return gained;
  }

  update(dt, camera) {
    for (let i = this.regrow.length - 1; i >= 0; i--) {
      const g = this.regrow[i];
      g.t -= dt;
      if (g.t <= 0) {
        // don't pop a tree back up right on top of the player
        if (this.playerPos && Math.hypot(this.playerPos.x - g.it.x, this.playerPos.z - g.it.z) < 3) { g.t = 5; continue; }
        this.restore(g.it);
        this.regrow.splice(i, 1);
      }
    }
    this._visT = (this._visT ?? 0) - dt;
    if (this._visT > 0) return;
    this._visT = 0.25;
    const view = this.quality.view;
    const cx = camera.position.x, cz = camera.position.z;
    for (const cell of this.cells) {
      const d = Math.hypot(cell.cx - cx, cell.cz - cz) - CELL * 0.71;
      for (const m of cell.meshes) {
        let vis = d < view * m.userData.range;
        if (m.userData.lod === 'hi') vis = vis && d < LOD_NEAR;
        else if (m.userData.lod === 'lo') vis = vis && d >= LOD_NEAR;
        m.visible = vis;
      }
    }
  }

  // nearest harvestable thing within reach
  nearest(x, z, reach, filter) {
    let best = null, bd = Infinity;
    this.hash.query(x, z, reach + 2, (it) => {
      if (it.gone || (filter && !filter(it))) return;
      const d = Math.hypot(it.x - x, it.z - z) - (it.r ?? 0);
      if (d < reach && d < bd) { bd = d; best = it; }
    });
    return best;
  }
}
