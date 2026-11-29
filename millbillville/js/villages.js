// Lays out the six villages, the landmarks, bridges and treasure chests.
import * as THREE from 'three';
import * as GEN from './gen.js';
import { Builder, PROPS, house, windmillBody, windmillSails, SAIL_HUB, bridge, NATURE, MAT } from './models.js';
import { mulberry32, distToPolyline } from './noise.js';

const toWorld = (x0, z0, ry, lx, lz) => [x0 + lx * Math.cos(ry) + lz * Math.sin(ry), z0 - lx * Math.sin(ry) + lz * Math.cos(ry)];
const angDiff = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));

function roadExits(v) {
  const out = [];
  for (const r of GEN.ROADS) {
    if (r.a === v.id) out.push(Math.atan2(r.pts[1][1] - v.z, r.pts[1][0] - v.x));
    if (r.b === v.id) { const p = r.pts[r.pts.length - 2]; out.push(Math.atan2(p[1] - v.z, p[0] - v.x)); }
  }
  return out;
}

export function buildVillages(game) {
  const { scene, colliders } = game;
  const out = { sails: [], smoke: [], fires: [], chests: [], landmarks: [], platforms: [], signs: [], animals: [], beams: [], townHall: null, clearings: [] };
  const rng = mulberry32(GEN.SEED + 11);

  for (const v of GEN.VILLAGES) {
    const b = new Builder(GEN.SEED + v.x * 3 + v.z, 0.06);
    const exits = roadExits(v);
    const cy = GEN.groundAt(v.x, v.z);
    const used = []; // circles already taken
    const free = (x, z, r) => used.every((u) => Math.hypot(u.x - x, u.z - z) > u.r + r) && GEN.groundAt(x, z) > 1.0 && GEN.slopeAt(x, z) < 0.5;
    const take = (x, z, r) => used.push({ x, z, r });
    take(v.x, v.z, 9);
    out.clearings.push({ x: v.x, z: v.z, r: v.home ? 46 : v.flat * 0.85 });

    // centrepiece
    const centre = { hearthvale: 'fountain', gullhaven: 'fountain', stonecrest: 'statue', frostholm: 'campfire', sunreach: 'fountain', amberhollow: 'well' }[v.id];
    b.push(v.x, cy, v.z, 0); PROPS[centre](b); b.pop();
    colliders.insert({ x: v.x, z: v.z, r: centre === 'campfire' ? 1.2 : 2.3 });
    if (centre === 'campfire') out.fires.push([v.x, cy + 0.8, v.z]);

    // the town hall in Millbillville is yours and changes with each age
    if (v.home) {
      const ry = 0;
      out.townHall = { x: v.x, z: v.z - 22, ry };
      take(v.x, v.z - 22, 8);
    }

    // houses in rings, facing the square, leaving the roads clear
    const rings = v.home ? [22, 33, 44] : [19, 29];
    for (const R of rings) {
      const n = Math.floor((2 * Math.PI * R) / 10.5);
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + rng() * 0.1;
        if (exits.some((e) => angDiff(a, e) < 7 / R + 0.12)) continue;
        if (R === rings[rings.length - 1] && rng() < 0.4) continue;
        const hx = v.x + Math.cos(a) * R, hz = v.z + Math.sin(a) * R;
        if (!free(hx, hz, 4.5)) continue;
        // keep a gap from water for the coastal village
        if (GEN.groundAt(hx + 6, hz) < 0.8 && v.id === 'gullhaven') continue;
        const ry = Math.atan2(v.x - hx, v.z - hz);
        const hy = GEN.groundAt(hx, hz);
        b.push(hx, hy, hz, ry);
        const h = house(b, v.style, {});
        b.pop();
        take(hx, hz, Math.max(h.w, h.d) / 2 + 1.2);
        colliders.insert({ x: hx, z: hz, hw: h.w / 2 + 0.2, hd: h.d / 2 + 0.2, rot: ry, building: true, h: 9.5 });
        if (h.chimney) {
          const [wx, wz] = toWorld(hx, hz, ry, h.chimney[0], h.chimney[2]);
          out.smoke.push([wx, hy + h.chimney[1], wz]);
        }
        // a little clutter by the door
        const [px, pz] = toWorld(hx, hz, ry, h.w / 2 + 1.2, h.d / 2 - 0.5);
        const pr = rng();
        b.push(px, GEN.groundAt(px, pz), pz, ry);
        if (pr < 0.25) PROPS.barrel(b);
        else if (pr < 0.45) PROPS.crate(b);
        else if (pr < 0.6 && v.style !== 'log') PROPS.flowerbed(b, 1.4, 0.8);
        else if (pr < 0.7 && v.style === 'log') PROPS.woodpile(b);
        b.pop();
      }
    }

    // lamps and signposts at every road out of the village
    for (const e of exits) {
      for (const side of [-1, 1]) {
        const a = e + side * 0.22;
        const lx = v.x + Math.cos(a) * 14, lz = v.z + Math.sin(a) * 14;
        b.push(lx, GEN.groundAt(lx, lz), lz, -a); PROPS.lamp(b); b.pop();
        colliders.insert({ x: lx, z: lz, r: 0.25 });
      }
      const sx = v.x + Math.cos(e + 0.4) * 17, sz = v.z + Math.sin(e + 0.4) * 17;
      b.push(sx, GEN.groundAt(sx, sz), sz, -e); PROPS.signpost(b); b.pop();
      // where does this road go?
      const road = GEN.ROADS.find((r) => (r.a === v.id && Math.abs(Math.atan2(r.pts[1][1] - v.z, r.pts[1][0] - v.x) - e) < 1e-6) || (r.b === v.id && Math.abs(Math.atan2(r.pts[r.pts.length - 2][1] - v.z, r.pts[r.pts.length - 2][0] - v.x) - e) < 1e-6));
      if (road) {
        const dest = GEN.VILLAGES.find((w) => w.id === (road.a === v.id ? road.b : road.a));
        let len = 0;
        for (let i = 0; i < road.pts.length - 1; i++) len += Math.hypot(road.pts[i + 1][0] - road.pts[i][0], road.pts[i + 1][1] - road.pts[i][1]);
        out.signs.push({ x: sx, z: sz, text: `${dest.name}, ${Math.round(len)} m this way`, dest: dest.id });
      }
    }

    // benches around the square
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      if (exits.some((e) => angDiff(a, e) < 0.4)) continue;
      const bx = v.x + Math.cos(a) * 8, bz = v.z + Math.sin(a) * 8;
      b.push(bx, GEN.groundAt(bx, bz), bz, Math.atan2(v.x - bx, v.z - bz)); PROPS.bench(b); b.pop();
    }

    // things only this village has
    const extra = VILLAGE_EXTRAS[v.id];
    if (extra) extra({ v, b, rng, out, colliders, free, take, exits, scene });

    const obj = b.toObject();
    obj.userData.village = v.id;
    scene.add(obj);
  }

  buildBridges(game, out);
  buildLandmarks(game, out, rng);
  buildChests(game, out, rng);
  wildAnimals(out, rng);
  return out;
}

// pick a free spot on a ring that isn't on a road
function ringSpot(ctx, R, r, tries = 40) {
  const { v, rng, free, exits } = ctx;
  for (let t = 0; t < tries; t++) {
    const a = rng() * Math.PI * 2;
    if (exits.some((e) => angDiff(a, e) < (r + 4) / R)) continue;
    const x = v.x + Math.cos(a) * R, z = v.z + Math.sin(a) * R;
    if (free(x, z, r)) return { x, z, a };
  }
  return null;
}

const VILLAGE_EXTRAS = {
  hearthvale(ctx) {
    const { v, b, out, colliders, take, rng } = ctx;
    // three old windmills on the edge of the village, each with a wheat field
    for (let i = 0; i < 3; i++) {
      const s = ringSpot(ctx, 58 + i * 6, 12);
      if (!s) continue;
      const y = GEN.groundAt(s.x, s.z);
      const ry = Math.atan2(v.x - s.x, v.z - s.z);
      b.push(s.x, y, s.z, ry); windmillBody(b, [0x2f6f73, 0xc8553d, 0x3d5a80][i]); b.pop();
      take(s.x, s.z, 6);
      colliders.insert({ x: s.x, z: s.z, r: 3.0, building: true, h: 14 });
      out.sails.push(makeSails(s.x, y, s.z, ry, 0.6 + i * 0.12));
      const [fx, fz] = toWorld(s.x, s.z, ry, 9, -2);
      b.push(fx, GEN.groundAt(fx, fz), fz, ry);
      wheatField(b, 8, 10);
      b.pop();
      take(fx, fz, 6);
    }
    // sheep pen
    const pen = ringSpot(ctx, 50, 9);
    if (pen) {
      const y = GEN.groundAt(pen.x, pen.z);
      b.push(pen.x, y, pen.z, 0);
      for (const [x, z, ry, len] of [[0, 7, 0, 14], [0, -7, 0, 14], [7, 0, Math.PI / 2, 14], [-7, 2, Math.PI / 2, 10]]) { b.push(x, 0, z, ry); PROPS.fence(b, len); b.pop(); }
      PROPS.hay(b, 4, -4);
      b.pop();
      take(pen.x, pen.z, 9);
      for (let i = 0; i < 6; i++) out.animals.push({ kind: 'sheep', x: pen.x + (rng() - 0.5) * 8, z: pen.z + (rng() - 0.5) * 8, roam: 5, home: [pen.x, pen.z] });
    }
    for (let i = 0; i < 5; i++) out.animals.push({ kind: 'chicken', x: v.x + (rng() - 0.5) * 30, z: v.z + 12 + rng() * 10, roam: 8 });
    for (let i = 0; i < 2; i++) out.animals.push({ kind: 'cow', x: v.x + 30 + rng() * 10, z: v.z + 40, roam: 12 });
    // market stalls on the square
    for (const [dx, dz, c] of [[-9, 9, [0xd94b3d, 0xf4e3c4]], [9, 9, [0x2f7fa8, 0xf4e3c4]]]) {
      b.push(v.x + dx, GEN.groundAt(v.x + dx, v.z + dz), v.z + dz, Math.atan2(-dx, -dz)); PROPS.stall(b, c); b.pop();
      ctx.colliders.insert({ x: v.x + dx, z: v.z + dz, r: 1.5 });
    }
    b.push(v.x - 4, GEN.groundAt(v.x - 4, v.z + 14), v.z + 14, 0.5); PROPS.cart(b); b.pop();
  },
  gullhaven(ctx) {
    const { v, b, out, rng, colliders } = ctx;
    // docks out into the sea
    for (const dz of [-14, 0, 14]) {
      const s = GEN.findShore(v.x, v.z + dz, 1, 0, 90);
      if (!s) continue;
      const sx = s.x - 4, sz = s.z;
      b.push(sx, 0, sz, Math.PI / 2); PROPS.dock(b, 16, 3); b.pop();
      out.platforms.push({ x: sx + 8, z: sz, hw: 8.2, hd: 1.5, rot: 0, y: 1.12 });
      b.push(sx + 10, -0.15, sz + 3, Math.PI / 2 + rng() * 0.3); PROPS.boat(b, [0x2f6f8a, 0xc8553d, 0xe8c04a][(dz / 14 + 1) | 0]); b.pop();
      for (let i = 0; i < 2; i++) out.animals.push({ kind: 'duck', x: sx + 14 + rng() * 10, z: sz + (rng() - 0.5) * 14, roam: 6, water: true });
    }
    // drying racks for nets
    for (let i = 0; i < 2; i++) {
      const s = ringSpot(ctx, 14, 2.5);
      if (!s) continue;
      const y = GEN.groundAt(s.x, s.z);
      b.push(s.x, y, s.z, s.a);
      for (const k of [-1.2, 1.2]) b.box(0.15, 2, 0.15, 0x6a5038, [k, 1, 0]);
      b.box(2.6, 0.1, 0.1, 0x6a5038, [0, 1.95, 0]);
      b.box(2.3, 1.3, 0.04, 0x9ab0a0, [0, 1.25, 0]);
      b.pop();
      colliders.insert({ x: s.x, z: s.z, r: 1.4 });
    }
  },
  stonecrest(ctx) {
    const { v, b, out, rng, colliders } = ctx;
    for (let i = 0; i < 2; i++) {
      const s = ringSpot(ctx, 38, 4);
      if (!s) continue;
      b.push(s.x, GEN.groundAt(s.x, s.z), s.z, s.a);
      // stone watchtower
      b.box(4, 9, 4, 0x9c968c, [0, 4.5, 0]);
      for (let k = 0; k < 4; k++) for (const [x, z] of [[-1.5, 2], [1.5, 2], [-1.5, -2], [1.5, -2]]) b.box(0.8, 0.8, 0.5, 0x9c968c, [k % 2 ? z : x, 9.4, k % 2 ? x : z]);
      b.box(0.9, 1.4, 0.15, 0x2a2420, [0, 6.5, 2.02]);
      b.pop();
      colliders.insert({ x: s.x, z: s.z, hw: 2.1, hd: 2.1, rot: s.a });
    }
    const s = ringSpot(ctx, 30, 5);
    if (s) {
      b.push(s.x, GEN.groundAt(s.x, s.z), s.z, Math.atan2(v.x - s.x, v.z - s.z));
      b.ball(4, 0x8a857e, [0, -0.5, -2], [1, 0.8, 0.9], 1);
      b.box(2.4, 2.4, 0.5, 0x1e1a18, [0, 1.2, 1.3]);
      for (const k of [-1, 1]) b.box(0.3, 3, 0.3, 0x6a4a30, [k * 1.35, 1.5, 1.6]);
      b.box(3.4, 0.4, 0.4, 0x6a4a30, [0, 3, 1.6]);
      b.pop();
      ctx.colliders.insert({ x: s.x, z: s.z, r: 3.5 });
    }
    for (let i = 0; i < 5; i++) out.animals.push({ kind: 'goat', x: v.x + (rng() - 0.5) * 60, z: v.z + (rng() - 0.5) * 60, roam: 12 });
  },
  frostholm(ctx) {
    const { v, b, out, rng } = ctx;
    for (let i = 0; i < 3; i++) {
      const s = ringSpot(ctx, 12, 1.5);
      if (s) { b.push(s.x, GEN.groundAt(s.x, s.z), s.z, s.a); PROPS.woodpile(b); b.pop(); }
    }
    for (let i = 0; i < 4; i++) out.animals.push({ kind: 'deer', x: v.x + (rng() - 0.5) * 80, z: v.z + (rng() - 0.5) * 80, roam: 15 });
  },
  sunreach(ctx) {
    const { v, b, out, rng, colliders } = ctx;
    const colors = [0xd94b3d, 0x2f7fa8, 0xe0a030, 0x3f9a5a];
    for (let i = 0; i < 5; i++) {
      const s = ringSpot(ctx, 36 + rng() * 8, 3);
      if (!s) continue;
      b.push(s.x, GEN.groundAt(s.x, s.z), s.z, Math.atan2(v.x - s.x, v.z - s.z)); PROPS.tent(b, colors[i % 4]); b.pop();
      colliders.insert({ x: s.x, z: s.z, r: 2.1 });
    }
    for (const [dx, dz, c] of [[-9, 9, [0xe0a030, 0xf4e3c4]], [9, 9, [0x3f9a5a, 0xf4e3c4]], [9, -9, [0xd94b3d, 0xf4e3c4]]]) {
      b.push(v.x + dx, GEN.groundAt(v.x + dx, v.z + dz), v.z + dz, Math.atan2(-dx, -dz)); PROPS.stall(b, c); b.pop();
      colliders.insert({ x: v.x + dx, z: v.z + dz, r: 1.5 });
    }
    // palms around the square
    const palm = NATURE.palm(1);
    for (let i = 0; i < 8; i++) {
      const s = ringSpot(ctx, 13 + rng() * 26, 1.2);
      if (!s) continue;
      b.raw(palm, [s.x, GEN.groundAt(s.x, s.z), s.z], rng() * 6, 0.9 + rng() * 0.3);
      colliders.insert({ x: s.x, z: s.z, r: 0.4 });
    }
    for (let i = 0; i < 3; i++) out.animals.push({ kind: 'camel', x: v.x + 20 + rng() * 20, z: v.z + (rng() - 0.5) * 40, roam: 14 });
  },
  amberhollow(ctx) {
    const { v, b, out, rng, colliders } = ctx;
    for (let i = 0; i < 10; i++) {
      const s = ringSpot(ctx, 10 + rng() * 30, 1);
      if (s) { b.push(s.x, GEN.groundAt(s.x, s.z), s.z, rng() * 6); PROPS.pumpkin(b, 0, 0, 0.8 + rng() * 1.2); b.pop(); }
    }
    // giant toadstools
    for (let i = 0; i < 4; i++) {
      const s = ringSpot(ctx, 25 + rng() * 15, 2);
      if (!s) continue;
      b.push(s.x, GEN.groundAt(s.x, s.z), s.z, 0);
      b.cyl(0.5, 0.7, 2.4, 8, 0xf1e6cf, [0, 1.2, 0]);
      b.ball(1.8, 0xd2433a, [0, 2.5, 0], [1, 0.55, 1], 1);
      for (let k = 0; k < 6; k++) { const a = k * 1.05; b.ball(0.22, 0xffffff, [Math.cos(a) * 1.1, 3.05, Math.sin(a) * 1.1], [1, 0.5, 1], 0); }
      b.pop();
      colliders.insert({ x: s.x, z: s.z, r: 0.7 });
    }
    for (let i = 0; i < 2; i++) out.animals.push({ kind: 'fox', x: v.x + (rng() - 0.5) * 70, z: v.z + (rng() - 0.5) * 70, roam: 18 });
    for (let i = 0; i < 4; i++) out.animals.push({ kind: 'rabbit', x: v.x + (rng() - 0.5) * 50, z: v.z + (rng() - 0.5) * 50, roam: 10 });
  },
};

function wheatField(b, w, d) {
  b.box(w, 0.2, d, 0x8a6a3a, [0, 0.05, 0]);
  for (let x = -w / 2 + 0.5; x < w / 2; x += 0.8) {
    for (let z = -d / 2 + 0.5; z < d / 2; z += 0.8) b.cone(0.25, 0.9 + b.rng() * 0.3, 4, b.rng() < 0.5 ? 0xe3c45a : 0xd8b84e, [x + (b.rng() - 0.5) * 0.2, 0.6, z + (b.rng() - 0.5) * 0.2]);
  }
}

export function makeSails(x, y, z, ry, speed = 0.7) {
  const mesh = windmillSails();
  const [hx, hz] = toWorld(x, z, ry, SAIL_HUB[0], SAIL_HUB[2]);
  mesh.position.set(hx, y + SAIL_HUB[1], hz);
  mesh.rotation.set(0, ry, Math.random() * 6);
  return { mesh, speed };
}

// ---------------------------------------------------------------------------
// Bridges wherever a road crosses a river
// ---------------------------------------------------------------------------
function segHit(a, b, c, d) {
  const r = [b[0] - a[0], b[1] - a[1]], s = [d[0] - c[0], d[1] - c[1]];
  const den = r[0] * s[1] - r[1] * s[0];
  if (Math.abs(den) < 1e-9) return null;
  const t = ((c[0] - a[0]) * s[1] - (c[1] - a[1]) * s[0]) / den;
  const u = ((c[0] - a[0]) * r[1] - (c[1] - a[1]) * r[0]) / den;
  if (t < 0 || t > 1 || u < 0 || u > 1) return null;
  return [a[0] + r[0] * t, a[1] + r[1] * t];
}

function buildBridges(game, out) {
  const b = new Builder(5151, 0.05);
  for (const road of GEN.ROADS) {
    for (let i = 0; i < road.pts.length - 1; i++) {
      for (const rv of GEN.RIVERS) {
        for (let j = 0; j < rv.pts.length - 1; j++) {
          const p = segHit(road.pts[i], road.pts[i + 1], rv.pts[j], rv.pts[j + 1]);
          if (!p) continue;
          const dir = Math.atan2(road.pts[i + 1][0] - road.pts[i][0], road.pts[i + 1][1] - road.pts[i][1]);
          // measure how wide the water is along the road
          let len = 6;
          for (let s = 0; s < 60; s++) {
            const ax = p[0] + Math.sin(dir) * s, az = p[1] + Math.cos(dir) * s;
            const bx = p[0] - Math.sin(dir) * s, bz = p[1] - Math.cos(dir) * s;
            if (GEN.groundAt(ax, az) > 1.2 && GEN.groundAt(bx, bz) > 1.2) { len = s * 2 + 4; break; }
          }
          b.push(p[0], 0, p[1], dir); bridge(b, len, 1.6); b.pop();
          out.platforms.push({ x: p[0], z: p[1], hw: 2.1, hd: len / 2 + 1, rot: dir, y: 1.8 });
          out.bridges = (out.bridges || 0) + 1;
        }
      }
    }
  }
  if (b.parts.body.length) game.scene.add(b.toObject());
}

// ---------------------------------------------------------------------------
// Landmarks
// ---------------------------------------------------------------------------
const LANDMARK_MODELS = {
  lighthouse(b, out, p) {
    b.ball(4, 0x8a857e, [0, -1.5, 0], [1.2, 0.6, 1.2], 1);
    b.cyl(2.1, 2.7, 13, 12, 0xf6f2ea, [0, 6.5, 0]);
    for (const y of [3, 7, 11]) b.cyl(2.7 - y * 0.046, 2.7 - y * 0.046, 1.2, 12, 0xc8443a, [0, y, 0]);
    b.cyl(2.9, 2.9, 0.3, 12, 0x3a3530, [0, 13.1, 0]);
    for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2; b.box(0.08, 0.8, 0.08, 0x3a3530, [Math.cos(a) * 2.8, 13.6, Math.sin(a) * 2.8]); }
    b.cyl(1.5, 1.5, 2.2, 10, 0xfff2c0, [0, 14.3, 0], [0, 0, 0], 'glow');
    b.cone(1.9, 1.8, 10, 0xc8443a, [0, 16.3, 0]);
    b.push(6, 0, 3, -0.6); house(b, 'coastal', { w: 4, d: 4, floors: 1 }); b.pop();
    const beam = new THREE.Mesh(new THREE.ConeGeometry(6, 70, 16, 1, true), new THREE.MeshBasicMaterial({ color: 0xfff0b0, transparent: true, opacity: 0.0, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
    beam.geometry.translate(0, -35, 0);
    beam.geometry.rotateZ(Math.PI / 2);
    beam.position.set(p.x, p.y + 14.3, p.z);
    out.beams.push(beam);
    return [{ x: 0, z: 0, r: 2.8 }, { x: 6, z: 3, r: 2.6 }];
  },
  stones(b) {
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2;
      const h = 3.2 + b.rng() * 1.4;
      b.box(1.3, h, 0.8, 0x9a958c, [Math.cos(a) * 9, h / 2 - 0.3, Math.sin(a) * 9], [0, -a, (b.rng() - 0.5) * 0.12]);
      b.box(0.3, 0.3, 0.1, 0x7fd8ff, [Math.cos(a) * 8.55, h * 0.55, Math.sin(a) * 8.55], [0, -a + Math.PI / 2, 0], 'glow');
    }
    b.box(3, 0.9, 1.8, 0x8d877d, [0, 0.4, 0]);
    return Array.from({ length: 9 }, (_, i) => ({ x: Math.cos((i / 9) * Math.PI * 2) * 9, z: Math.sin((i / 9) * Math.PI * 2) * 9, r: 0.8 }));
  },
  oak(b) {
    b.cyl(1.6, 2.6, 12, 10, 0x6b4a32, [0, 6, 0]);
    for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; b.box(0.8, 0.7, 3.4, 0x6b4a32, [Math.cos(a) * 2.2, 0.3, Math.sin(a) * 2.2], [0, -a + Math.PI / 2, 0.3]); }
    for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; b.cyl(0.4, 0.7, 7, 6, 0x6b4a32, [Math.cos(a) * 3.2, 12.5, Math.sin(a) * 3.2], [Math.sin(a) * 0.7, 0, -Math.cos(a) * 0.7]); }
    const g = [0x5f9e3e, 0x6eae45, 0x4f8a37, 0x7ab84e];
    for (let i = 0; i < 16; i++) {
      const a = b.rng() * Math.PI * 2, r = 3 + b.rng() * 6;
      b.ball(4 + b.rng() * 2.5, b.pick(g), [Math.cos(a) * r, 15 + b.rng() * 6, Math.sin(a) * r], [1, 0.8, 1], 1);
    }
    // a rope swing
    for (const s of [-0.6, 0.6]) b.box(0.05, 6, 0.05, 0xc8a46a, [5 + s, 6.5, 1]);
    b.box(1.6, 0.12, 0.5, 0x8a5a36, [5, 3.5, 1]);
    return [{ x: 0, z: 0, r: 2.8 }];
  },
  summit(b) {
    for (let i = 0; i < 7; i++) b.ball(0.9 - i * 0.09, 0x8d877d, [(b.rng() - 0.5) * 0.4, 0.3 + i * 0.6, (b.rng() - 0.5) * 0.4], [1, 0.7, 1], 0);
    b.cyl(0.06, 0.08, 6, 5, 0xd9d4c8, [1.4, 3, 0]);
    b.box(1.8, 1.1, 0.05, 0xc8443a, [2.3, 5.3, 0]);
    PROPS.bench(b);
    return [{ x: 0, z: 0, r: 1.2 }];
  },
  ruins(b) {
    const sand = 0xe0c090;
    for (let i = 0; i < 8; i++) {
      const x = (i % 4) * 4 - 6, z = i < 4 ? -4 : 4;
      const h = b.rng() < 0.35 ? 2 + b.rng() * 2 : 6.5;
      b.cyl(0.6, 0.7, h, 10, sand, [x, h / 2, z]);
      b.box(1.6, 0.4, 1.6, 0xd4b080, [x, 0.2, z]);
      if (h > 6) b.box(1.5, 0.5, 1.5, 0xd4b080, [x, h + 0.25, z]);
    }
    b.box(13, 0.8, 1.6, 0xd4b080, [0, 7.1, -4]);
    b.box(2.4, 2.2, 2.4, 0xd4b080, [0, 1.1, 0]);
    b.cyl(1.8, 1.8, 0.35, 20, 0xe8c04a, [0, 4.0, 0], [Math.PI / 2, 0, 0], 'glow');
    for (let i = 0; i < 4; i++) b.box(1.4, 0.8, 2.2, sand, [(b.rng() - 0.5) * 16, 0.3, (b.rng() - 0.5) * 14], [0, b.rng() * 3, 0.3]);
    return [{ x: 0, z: 0, r: 1.6 }];
  },
  wreck(b) {
    b.push(0, 0, 0, 0);
    const wood = 0x7a5a3a;
    b.box(4, 2.2, 12, wood, [0, 0.9, 0], [0, 0, 0.35]);
    b.prism(4, 3, 3, wood, [0, -0.6, 7.2], [Math.PI / 2, 0, 0.35]);
    for (let i = 0; i < 5; i++) b.box(0.25, 2.5, 0.25, 0x5a3a24, [-1.6, 2.4, -4 + i * 2], [0, 0, 0.5]);
    b.cyl(0.25, 0.3, 7, 6, 0x5a3a24, [1, 3, -1], [0.6, 0, 0.9]);
    b.pop();
    PROPS.barrel(b, 4, 3); PROPS.barrel(b, 5, 1.5); PROPS.crate(b, -4, -3);
    return [{ x: 0, z: 0, hw: 2.4, hd: 6 }];
  },
  crystals(b) {
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      b.push(Math.cos(a) * 6, 0, Math.sin(a) * 6, 0);
      PROPS.crystal(b, 0.9 + b.rng() * 0.8, i % 2 ? 0x8fd8f0 : 0xc89af0);
      b.pop();
      b.ball(1.4, 0x8a857e, [Math.cos(a + 0.4) * 9, 0.2, Math.sin(a + 0.4) * 9], [1, 0.6, 1], 0);
    }
    PROPS.crystal(b, 2.2, 0xa0f0ff);
    return [{ x: 0, z: 0, r: 1.4 }];
  },
  falls(b) {
    PROPS.bench(b);
    b.push(-3, 0, -5, Math.PI); PROPS.dock(b, 8, 2.4); b.pop();
    b.push(4, 0, 2, -0.5); house(b, 'timber', { w: 4, d: 4, floors: 1 }); b.pop();
    return [{ x: 4, z: 2, r: 2.6 }];
  },
};

function buildLandmarks(game, out) {
  for (const l of GEN.LANDMARKS) {
    let x = l.x, z = l.z;
    if (l.shore) {
      const s = GEN.findShore(l.x, l.z, l.shore[0], l.shore[1], 200);
      if (s) { x = s.x - l.shore[0] * 3; z = s.z - l.shore[1] * 3; }
    }
    const y = GEN.groundAt(x, z);
    const b = new Builder(GEN.SEED + x, 0.06);
    const p = { x, y, z };
    b.push(x, y, z, 0);
    const cols = LANDMARK_MODELS[l.id](b, out, p) || [];
    b.pop();
    game.scene.add(b.toObject());
    for (const c of cols) game.colliders.insert({ ...c, x: x + c.x, z: z + c.z });
    out.landmarks.push({ ...l, x, y, z });
    out.clearings.push({ x, z, r: 16 });
  }
  for (const beam of out.beams) game.scene.add(beam);
}

// ---------------------------------------------------------------------------
// Treasure chests
// ---------------------------------------------------------------------------
let chestGeo = null;
function chestParts() {
  if (chestGeo) return chestGeo;
  const base = new Builder(31, 0.05);
  base.box(1.2, 0.6, 0.8, 0x8a5a36, [0, 0.3, 0]);
  base.box(1.25, 0.1, 0.85, 0xd8b45a, [0, 0.12, 0]);
  base.box(0.2, 0.25, 0.1, 0xd8b45a, [0, 0.55, 0.42]);
  const lid = new Builder(32, 0.05);
  lid.box(1.2, 0.32, 0.8, 0x9a6a3a, [0, 0.16, 0.4]);
  lid.box(1.25, 0.08, 0.85, 0xd8b45a, [0, 0.3, 0.4]);
  chestGeo = { base: base.build().body, lid: lid.build().body };
  return chestGeo;
}

function buildChests(game, out, rng) {
  const spots = [];
  for (const l of out.landmarks) {
    for (let t = 0; t < 30; t++) {
      const a = rng() * Math.PI * 2, r = 12 + rng() * 10;
      const x = l.x + Math.cos(a) * r, z = l.z + Math.sin(a) * r;
      if (GEN.groundAt(x, z) > 0.8 && GEN.slopeAt(x, z) < 0.6) { spots.push([x, z]); break; }
    }
  }
  spots.push([-640, -60], [628, -160]);
  let guard = 0;
  while (spots.length < 34 && guard++ < 4000) {
    const x = (rng() - 0.5) * 1240, z = (rng() - 0.5) * 1240;
    const h = GEN.groundAt(x, z);
    if (h < 1 || GEN.slopeAt(x, z) > 0.6) continue;
    if (GEN.nearestVillage(x, z).d < 70 || GEN.roadInfo(x, z) < 10) continue;
    if (spots.some(([sx, sz]) => Math.hypot(sx - x, sz - z) < 80)) continue;
    spots.push([x, z]);
  }
  const parts = chestParts();
  spots.forEach(([x, z], i) => {
    if (GEN.groundAt(x, z) < 0.3) return;
    const y = GEN.groundAt(x, z);
    const ry = rng() * Math.PI * 2;
    const g = new THREE.Group();
    const base = new THREE.Mesh(parts.base, MAT.body);
    const lidPivot = new THREE.Group();
    lidPivot.position.set(0, 0.6, -0.4);
    const lid = new THREE.Mesh(parts.lid, MAT.body);
    lidPivot.add(lid);
    base.castShadow = lid.castShadow = true;
    g.add(base, lidPivot);
    g.position.set(x, y, z);
    g.rotation.y = ry;
    game.scene.add(g);
    out.chests.push({ id: i, x, y, z, obj: g, lid: lidPivot, opened: false });
    out.clearings.push({ x, z, r: 2.5 });
    game.colliders.insert({ x, z, r: 0.7 });
  });
}

// animals that live out in the wild
function wildAnimals(out, rng) {
  const want = [['deer', 14, (R, h) => R.forest > 0.4 && R.desert < 0.3 && h < 40], ['rabbit', 16, (R, h) => R.forest < 0.4 && R.desert < 0.3 && R.snow < 0.3 && h < 30],
    ['fox', 8, (R) => R.autumn > 0.4 || R.forest > 0.6], ['goat', 10, (R, h) => h > 25 && h < 60], ['sheep', 8, (R, h) => R.forest < 0.3 && R.desert < 0.2 && R.snow < 0.2 && h < 20],
    ['camel', 5, (R) => R.desert > 0.6], ['duck', 10, (R, h) => h < -0.4 && h > -3.5]];
  for (const [kind, n, ok] of want) {
    let placed = 0, guard = 0;
    while (placed < n && guard++ < 6000) {
      const x = (rng() - 0.5) * 1250, z = (rng() - 0.5) * 1250;
      const h = GEN.groundAt(x, z);
      if (kind !== 'duck' && (h < 1 || GEN.slopeAt(x, z) > 0.7)) continue;
      if (!ok(GEN.regionWeights(x, z), h)) continue;
      if (kind === 'duck' && GEN.roadInfo(x, z) < 8) continue;
      const herd = kind === 'sheep' || kind === 'goat' || kind === 'duck' ? 2 : 1;
      for (let k = 0; k < herd; k++) out.animals.push({ kind, x: x + k * 2, z: z + k, roam: kind === 'duck' ? 8 : 20, water: kind === 'duck' });
      placed += herd;
    }
  }
}
