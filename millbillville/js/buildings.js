// Models for the buildings you can build (one per type, styled by era), the
// town hall that changes with each age, and vehicles.
import * as THREE from 'three';
import { Builder, MAT, STYLES, PROPS, house, windowPane, doorway, gableRoof, windmillBody, windmillSails, SAIL_HUB } from './models.js';

const RENAISSANCE = { ...STYLES.timber, walls: [0xe8b86a, 0xd98a7a, 0x8fbfb0, 0xe6d3a0, 0xc9d6e8], roofs: [0x8a3a2a, 0x3a4a5a, 0x2f5f5f], flowerbox: true, timber: null };

function clockFace(b, x, y, z, ry) {
  b.push(x, y, z, ry);
  b.cyl(0.95, 0.95, 0.12, 16, 0xf6f0e0, [0, 0, 0], [Math.PI / 2, 0, 0], 'glow');
  b.torus(0.95, 0.08, 16, 0x3a3530, [0, 0, 0.05]);
  b.box(0.08, 0.6, 0.06, 0x2a2420, [0, 0.25, 0.1]);
  b.box(0.45, 0.08, 0.06, 0x2a2420, [0.2, 0, 0.1]);
  b.pop();
}

function lattice(b, h, base, topW, color) {
  // four leaning legs with cross braces
  const lean = (base - topW) / 2 / h;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    b.box(0.22, h, 0.22, color, [sx * (base + topW) / 4, h / 2, sz * (base + topW) / 4], [sz * lean, 0, -sx * lean]);
  }
  for (let y = 2; y < h; y += 2.5) {
    const w = base - (base - topW) * (y / h);
    for (const s of [-1, 1]) {
      b.box(w, 0.1, 0.1, color, [0, y, s * w / 2]);
      b.box(0.1, 0.1, w, color, [s * w / 2, y, 0]);
    }
  }
}

function brickBlock(b, w, d, floors, wall, opts = {}) {
  const fh = 3, base = 0.4;
  const S = { ...STYLES.brick, frame: opts.frame ?? 0xe8e0d0 };
  b.box(w + 0.3, base + 1.5, d + 0.3, 0x6f6a64, [0, base / 2 - 0.75, 0]);
  b.box(w, floors * fh, d, wall, [0, base + floors * fh / 2, 0]);
  for (let f = 0; f < floors; f++) {
    b.box(w + 0.1, 0.15, d + 0.1, 0xe8e0d0, [0, base + f * fh + 0.05, 0]);
    for (let x = -w / 2 + 1.1; x <= w / 2 - 1; x += 1.7) {
      windowPane(b, x, base + f * fh + 1.6, d / 2 + 0.06, 0, S, 0.8, 1.3);
      windowPane(b, x, base + f * fh + 1.6, -d / 2 - 0.06, Math.PI, S, 0.8, 1.3);
    }
    for (let z = -d / 2 + 1.2; z <= d / 2 - 1; z += 1.9) {
      windowPane(b, w / 2 + 0.06, base + f * fh + 1.6, z, Math.PI / 2, S, 0.8, 1.3);
      windowPane(b, -w / 2 - 0.06, base + f * fh + 1.6, z, -Math.PI / 2, S, 0.8, 1.3);
    }
  }
  const top = base + floors * fh;
  b.box(w + 0.4, 0.35, d + 0.4, 0xe8e0d0, [0, top + 0.17, 0]);
  return top + 0.35;
}

function glassBlock(b, w, d, floors, wall = 0xf4f4f0, accent = 0x3f8fb3) {
  const fh = 3.2, base = 0.3;
  b.box(w + 0.3, base + 1.5, d + 0.3, 0x9aa3a8, [0, base / 2 - 0.75, 0]);
  b.box(w, floors * fh, d, wall, [0, base + floors * fh / 2, 0]);
  for (let f = 0; f < floors; f++) {
    const y = base + f * fh + 1.7;
    b.box(w * 0.86, 1.9, 0.12, 0x34445f, [0, y, d / 2 + 0.03], [0, 0, 0], 'glow');
    b.box(w * 0.86, 1.9, 0.12, 0x34445f, [0, y, -d / 2 - 0.03], [0, 0, 0], 'glow');
    b.box(0.12, 1.9, d * 0.8, 0x34445f, [w / 2 + 0.03, y, 0], [0, 0, 0], 'glow');
    b.box(0.12, 1.9, d * 0.8, 0x34445f, [-w / 2 - 0.03, y, 0], [0, 0, 0], 'glow');
    for (let x = -w * 0.43; x <= w * 0.43 + 0.01; x += w * 0.86 / 4) b.box(0.1, 1.95, 0.18, 0xdfe5e8, [x, y, d / 2 + 0.05]);
  }
  b.box(w + 0.2, 0.25, d + 0.2, accent, [0, base + floors * fh + 0.1, 0]);
  return base + floors * fh + 0.25;
}

function flag(b, x, y, z, color) {
  b.cyl(0.06, 0.08, 4, 5, 0xd9d4c8, [x, y + 2, z]);
  b.box(1.4, 0.85, 0.05, color, [x + 0.72, y + 3.5, z]);
  b.ball(0.12, 0xe8c04a, [x, y + 4.05, z], [1, 1, 1], 0);
}

// ---------------------------------------------------------------------------
// Town hall: one look per age
// ---------------------------------------------------------------------------
export function townHall(b, era) {
  const S = STYLES.timber;
  if (era === 0) {
    b.box(10.4, 2, 8.4, 0x9d978c, [0, -0.5, 0]);
    b.box(9, 4.6, 7, 0xb8b0a2, [0, 2.8, 0]);
    b.box(9.2, 0.25, 7.2, S.timber, [0, 5.1, 0]);
    b.box(9.2, 2.6, 7.2, 0xf3e6c8, [0, 6.4, 0]);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box(0.25, 2.6, 0.25, S.timber, [sx * 4.6, 6.4, sz * 3.6]);
    const ridge = gableRoof(b, 9.2, 7.2, 7.7, 0xc8553d, 0xf3e6c8, { steep: true });
    // bell turret
    b.box(1.6, 2, 1.6, 0xf3e6c8, [0, ridge + 0.6, 0]);
    b.box(1.0, 1.0, 1.7, 0x3a3530, [0, ridge + 0.8, 0]);
    b.cone(1.4, 2.2, 4, 0x2f6f73, [0, ridge + 2.7, 0], [0, Math.PI / 4, 0]);
    b.ball(0.35, 0xd8b45a, [0, ridge + 0.6, 0], [1, 1.1, 1], 1);
    doorway(b, 0, 0.5, 3.52, S);
    b.box(1.8, 2.7, 0.1, S.frame, [0, 1.85, 3.5]);
    for (const x of [-3, -1.6, 1.6, 3]) windowPane(b, x, 2.5, 3.56, 0, S, 0.8, 1.4);
    for (const x of [-3, -1, 1, 3]) windowPane(b, x, 6.4, 3.66, 0, S, 0.8, 1.0);
    flag(b, 4.2, 0.5, 4.2, 0xc8553d);
  } else if (era === 1) {
    b.box(10.4, 2, 8.4, 0x8d877d, [0, -0.5, 0]);
    b.box(9, 6, 7, 0xd8cfbf, [0, 3.5, 0]);
    gableRoof(b, 9, 7, 6.5, 0x3d5a80, 0xd8cfbf, { steep: true });
    b.box(3.2, 13, 3.2, 0xc9bfae, [0, 6.5, 2.4]);
    for (const [x, z, ry] of [[0, 4.05, 0], [1.65, 2.4, Math.PI / 2], [-1.65, 2.4, -Math.PI / 2]]) clockFace(b, x, 10.5, z, ry);
    b.cone(2.4, 4.5, 4, 0x2f6f73, [0, 15.2, 2.4], [0, Math.PI / 4, 0]);
    b.ball(0.3, 0xd8b45a, [0, 17.6, 2.4], [1, 1, 1], 1);
    doorway(b, 0, 0.5, 4.02, RENAISSANCE);
    for (const x of [-3.4, -2.2, 2.2, 3.4]) { windowPane(b, x, 2.4, 3.56, 0, RENAISSANCE, 0.8, 1.6); windowPane(b, x, 5.0, 3.56, 0, RENAISSANCE, 0.8, 1.2); }
    flag(b, 4.4, 0.5, 4.4, 0x2f6f73);
  } else if (era === 2) {
    const top = brickBlock(b, 10, 8, 3, 0xa9553f);
    for (let i = 0; i < 6; i++) b.cyl(0.32, 0.36, 6, 10, 0xf2ece0, [-3.75 + i * 1.5, 3.4, 4.9]);
    b.box(10, 0.6, 2.4, 0xf2ece0, [0, 6.6, 4.6]);
    b.prism(10, 1.6, 2.4, 0xf2ece0, [0, 6.9, 4.6], [0, 0, 0]);
    b.box(10, 0.5, 2.6, 0xd9d4c8, [0, 0.2, 4.8]);
    b.cyl(2.6, 2.8, 1.4, 16, 0xf2ece0, [0, top + 0.7, 0]);
    b.ball(2.6, 0x5fa38a, [0, top + 1.4, 0], [1, 0.9, 1], 2);
    b.cyl(0.4, 0.5, 1.4, 8, 0xf2ece0, [0, top + 4.0, 0]);
    flag(b, 0, top + 4.6, 0, 0xc8553d);
    clockFace(b, 0, 8.2, 4.66, 0);
  } else if (era === 3) {
    const top = glassBlock(b, 11, 8, 4, 0xf4f4f0, 0x3f8fb3);
    b.box(4, 3, 2, 0xf4f4f0, [0, 1.8, 5]);
    b.box(3.4, 2.4, 0.1, 0x34445f, [0, 1.6, 6.02], [0, 0, 0], 'glow');
    flag(b, 3.5, top, 2.5, 0xc8553d);
    flag(b, -3.5, top, 2.5, 0x2f6f73);
    b.box(3, 2, 3, 0xdfe5e8, [-2.5, top + 1, -1.5]);
  } else {
    b.cyl(5.2, 5.6, 1.2, 24, 0xd9dee2, [0, 0, 0]);
    b.cyl(3.4, 4.4, 14, 20, 0xf4f6f8, [0, 7.5, 0]);
    for (let y = 3; y < 14; y += 3) b.cyl(4.45 - y * 0.075, 4.45 - y * 0.075, 0.9, 20, 0x34445f, [0, y, 0], [0, 0, 0], 'glow');
    b.torus(4.2, 0.25, 32, 0x7fe0ff, [0, 15.2, 0], [Math.PI / 2, 0, 0], 'glow');
    b.ball(3.4, 0xf4f6f8, [0, 14.4, 0], [1, 0.7, 1], 2);
    b.cyl(0.15, 0.2, 5, 6, 0xd9dee2, [0, 18.5, 0]);
    b.ball(0.4, 0xff4a4a, [0, 21, 0], [1, 1, 1], 1, 'glow');
    b.box(3.4, 3, 0.4, 0xf4f6f8, [0, 1.8, 4.6]);
    b.box(2.6, 2.4, 0.1, 0x34445f, [0, 1.6, 4.82], [0, 0, 0], 'glow');
  }
}

// ---------------------------------------------------------------------------
// Player buildings. Each draws into a Builder centred on its footprint, front = +z.
// Returns extras: smoke points, spinning parts, etc.
// ---------------------------------------------------------------------------
export const BUILD_MODELS = {
  cottage(b) {
    const h = house(b, 'timber', { w: 5, d: 5, floors: b.rng() < 0.5 ? 1 : 2 });
    return { smoke: h.chimney ? [h.chimney] : [] };
  },
  farm(b, o) {
    b.box(9.6, 0.25, 7.6, 0x7a5a3a, [0, 0.05, 0]);
    const crop = b.pick([[0xe3c45a, 0xd8b84e], [0x7ab84e, 0x6aae45], [0xe07b2e, 0x6aae45]]);
    for (let r = 0; r < 6; r++) {
      b.box(9, 0.22, 0.5, 0x6a4a30, [0, 0.2, -3 + r * 1.2]);
      for (let i = 0; i < 10; i++) {
        const x = -4.2 + i * 0.93;
        if (crop[0] === 0xe07b2e) { b.ball(0.32, crop[0], [x, 0.45, -3 + r * 1.2], [1, 0.8, 1], 1); b.ball(0.15, crop[1], [x, 0.75, -3 + r * 1.2], [1, 1, 1], 0); }
        else b.cone(0.28, 1.0 + b.rng() * 0.2, 5, b.pick(crop), [x, 0.75, -3 + r * 1.2]);
      }
    }
    for (const [x, z, ry, len] of [[0, 3.9, 0, 9.6], [0, -3.9, 0, 9.6], [4.9, 0, Math.PI / 2, 7.8], [-4.9, 0, Math.PI / 2, 7.8]]) {
      b.push(x, 0, z, ry); PROPS.fence(b, len); b.pop();
    }
    if ((o?.era ?? 0) >= 2) {
      // a little tractor in the industrial age and later
      b.push(3, 0, 2.6, 0.4);
      b.box(1.4, 0.9, 2.0, 0xc8443a, [0, 1.0, 0]);
      b.box(1.0, 0.9, 0.9, 0x34445f, [0, 1.85, -0.3], [0, 0, 0], 'glow');
      for (const s of [-1, 1]) { b.cyl(0.6, 0.6, 0.35, 10, 0x2a2420, [s * 0.85, 0.6, -0.6], [0, 0, Math.PI / 2]); b.cyl(0.35, 0.35, 0.3, 8, 0x2a2420, [s * 0.75, 0.35, 0.75], [0, 0, Math.PI / 2]); }
      b.cyl(0.08, 0.08, 1.0, 5, 0x3a3530, [0.4, 2.0, 0.6]);
      b.pop();
    } else {
      // scarecrow
      b.push(-3.2, 0, 2.2, 0.3);
      b.box(0.12, 2.4, 0.12, 0x6a4a30, [0, 1.2, 0]);
      b.box(1.6, 0.12, 0.12, 0x6a4a30, [0, 1.8, 0]);
      b.box(0.6, 0.8, 0.35, 0x5a7aa6, [0, 1.65, 0]);
      b.ball(0.28, 0xe8d39c, [0, 2.35, 0], [1, 1, 1], 1);
      b.cyl(0.55, 0.55, 0.06, 10, 0xd8b84e, [0, 2.55, 0]);
      b.cone(0.28, 0.4, 8, 0xd8b84e, [0, 2.75, 0]);
      b.pop();
    }
    return {};
  },
  woodcutter(b) {
    const S = STYLES.timber;
    b.box(4.4, 1.5, 3.8, S.base, [-0.6, -0.5, -0.8]);
    b.box(4, 2.6, 3.4, 0x8a5a36, [-0.6, 1.55, -0.8]);
    gableRoof(b, 4, 3.4, 2.85, 0x6a7a4a, 0x8a5a36);
    doorway(b, -0.6, 0.25, 0.92, S);
    windowPane(b, 1.42, 1.6, -0.8, Math.PI / 2, S, 0.7, 0.8);
    b.push(1.6, 0, 1.8, 0.2); PROPS.woodpile(b); b.pop();
    b.cyl(0.4, 0.45, 0.6, 8, 0x7a4e2e, [-2.2, 0.3, 1.8]);
    b.box(0.08, 0.9, 0.08, 0x8a6a48, [-2.2, 0.9, 1.8], [0, 0, 0.5]);
    b.box(0.35, 0.25, 0.06, 0xb8bcc0, [-2.0, 1.25, 1.8], [0, 0, 0.5]);
    for (let i = 0; i < 3; i++) b.cyl(0.22, 0.22, 1.8, 6, 0x7a4e2e, [2.2, 0.22, -1.5 + i * 0.5], [0, 0, Math.PI / 2]);
    return { smoke: [] };
  },
  quarry(b) {
    b.box(7.6, 0.3, 7.6, 0x8a857e, [0, 0.0, 0]);
    b.box(5.5, 0.4, 5.5, 0x6f6a66, [0, 0.05, 0]);
    for (let i = 0; i < 9; i++) b.box(0.8 + b.rng() * 0.6, 0.6 + b.rng() * 0.5, 0.8 + b.rng() * 0.5, b.pick([0xa8a296, 0x9c968c, 0xb8b0a2]), [-3 + (i % 3) * 0.9, 0.5 + Math.floor(i / 3) * 0.6, -3 + (i % 2) * 0.4]);
    // wooden crane
    b.box(0.25, 5, 0.25, 0x6a4a30, [2.6, 2.5, 2.4], [0, 0, 0.12]);
    b.box(0.25, 5, 0.25, 0x6a4a30, [3.6, 2.5, 2.4], [0, 0, -0.12]);
    b.box(5, 0.22, 0.22, 0x6a4a30, [1.4, 5.0, 2.4], [0, 0, -0.1]);
    b.box(0.05, 2.5, 0.05, 0x3a3530, [-0.8, 3.6, 2.4]);
    b.box(0.9, 0.7, 0.9, 0xa8a296, [-0.8, 2.1, 2.4]);
    b.push(-2.5, 0, 2.6, 1.2); PROPS.cart(b); b.pop();
    return {};
  },
  windmill(b) {
    windmillBody(b, b.pick([0x2f6f73, 0xc8553d, 0x3d5a80]));
    return { sails: SAIL_HUB };
  },
  market(b) {
    b.box(7.6, 0.15, 5.6, 0xd9c7a1, [0, 0.05, 0]);
    b.push(-2, 0, 0.6, 0); PROPS.stall(b, [0xd94b3d, 0xf4e3c4]); b.pop();
    b.push(2, 0, 0.6, 0); PROPS.stall(b, [0x2f7fa8, 0xf4e3c4]); b.pop();
    PROPS.barrel(b, -3.3, -1.8); PROPS.barrel(b, -2.6, -2.2); PROPS.crate(b, 3.2, -1.8); PROPS.crate(b, 2.4, -2.1); PROPS.crate(b, 3.0, -1.9, 0.8);
    return {};
  },
  library(b) {
    const S = { ...STYLES.stone, frame: 0x3a3530 };
    b.box(7.4, 2, 6.4, 0x8d877d, [0, -0.5, 0]);
    b.box(7, 5.2, 6, 0xb3ab9c, [0, 3.1, 0]);
    gableRoof(b, 7, 6, 5.7, 0x3d5a80, 0xb3ab9c, { steep: true });
    for (const x of [-2.4, 2.4]) windowPane(b, x, 3.2, 3.06, 0, S, 0.9, 2.6);
    doorway(b, 0, 0.5, 3.02, S);
    b.cyl(1.6, 1.7, 9, 10, 0xa8a296, [3.3, 4.5, -2.4]);
    b.cone(2.1, 3.4, 10, 0x3d5a80, [3.3, 10.7, -2.4]);
    windowPane(b, 3.3, 6.8, -0.75, 0, S, 0.6, 1.0);
    for (let i = 0; i < 6; i++) b.box(0.18, 0.5, 0.35, b.pick([0xc8553d, 0x2f6f73, 0xe8c04a, 0x5a3b28]), [-1.2 + i * 0.2, 4.9, 3.1]);
    return {};
  },
  stable(b) {
    b.box(7.6, 0.2, 5.6, 0xc9b087, [0, 0.05, 0]);
    b.box(7, 3.2, 0.3, 0x8a5a36, [0, 1.6, -2.6]);
    for (const s of [-1, 1]) b.box(0.3, 3.2, 5, 0x8a5a36, [s * 3.4, 1.6, -0.2]);
    gableRoof(b, 7.4, 5.6, 3.2, 0xb8643a, 0x8a5a36);
    for (const x of [-1.2, 1.2]) b.box(0.2, 3.2, 0.2, 0x6a4a30, [x, 1.6, 2.4]);
    PROPS.hay(b, -2.4, -1.6); PROPS.hay(b, 2.3, -1.6);
    b.box(1.6, 0.5, 0.6, 0x6a4a30, [0, 0.5, -2.1]);
    return { horse: [0, 0, 0.6] };
  },
  well(b) { PROPS.well(b); return {}; },
  townhouse(b) {
    const h = house(b, 'timber', { w: 5, d: 6, floors: 3, gableFront: true, wall: b.pick(RENAISSANCE.walls), roof: b.pick(RENAISSANCE.roofs) });
    return { smoke: h.chimney ? [h.chimney] : [] };
  },
  harbor(b, o) {
    const base = o?.baseY ?? 1;
    const deck = Math.max(1.0 - base, 0.3);
    // warehouse on land
    b.box(6, 1.5, 4, 0x9c9488, [0, -0.5, -2.5]);
    b.box(5.6, 3.2, 3.6, 0xcfe4ec, [0, 1.85, -2.5]);
    gableRoof(b, 5.6, 3.6, 3.45, 0x2a7f8a, 0xcfe4ec);
    doorway(b, 0, 0.25, -0.68, STYLES.coastal);
    // pier out over the water
    b.push(0, deck - 1.0, -0.6, 0); PROPS.dock(b, 12, 3.2); b.pop();
    b.box(0.3, 5, 0.3, 0x6a4a30, [1.3, deck + 2.5, 7]);
    b.box(3.5, 0.2, 0.2, 0x6a4a30, [0, deck + 4.9, 7]);
    b.box(0.05, 2, 0.05, 0x3a3530, [-1.5, deck + 3.9, 7]);
    PROPS.crate(b, -1, 3, deck + 0.1); PROPS.barrel(b, 1, 1.5);
    b.push(2.8, deck - 1.4, 8, 0.1); PROPS.boat(b, 0xc8553d); b.pop();
    return { dockEnd: [0, deck + 0.2, 11] };
  },
  workshop(b) {
    const S = STYLES.brick;
    b.box(7.4, 1.5, 6.4, 0x6f6a64, [0, -0.5, 0]);
    b.box(7, 4, 6, 0xb5604a, [0, 2.25, 0]);
    gableRoof(b, 7, 6, 4.25, 0x3e4652, 0xb5604a);
    b.box(2.6, 2.8, 0.15, 0x5a3a24, [-1.6, 1.65, 3.02]);
    windowPane(b, 2.0, 2.2, 3.06, 0, S, 1.4, 1.4);
    // big gear sign
    b.torus(1.0, 0.18, 14, 0xd8b45a, [1.6, 5.6, 3.15]);
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; b.box(0.3, 0.3, 0.2, 0xd8b45a, [1.6 + Math.cos(a) * 1.2, 5.6 + Math.sin(a) * 1.2, 3.15], [0, 0, a]); }
    b.box(1.8, 0.9, 0.8, 0x8a5a36, [-1, 0.45, 4]);
    const c = [2.3, 6.6, -1.5];
    b.box(0.8, 3, 0.8, 0x8a4a38, [2.3, 5.4, -1.5]);
    return { smoke: [c] };
  },
  mine(b) {
    b.ball(4.2, 0x8a857e, [0, -0.5, -1], [1, 0.75, 0.9], 1);
    b.ball(2.6, 0x9c968c, [-2.5, 0.2, -2], [1, 0.8, 1], 1);
    b.box(2.6, 2.6, 0.5, 0x1e1a18, [0, 1.3, 2.4]);
    for (const s of [-1, 1]) b.box(0.35, 3.2, 0.35, 0x6a4a30, [s * 1.45, 1.6, 2.7]);
    b.box(3.6, 0.4, 0.45, 0x6a4a30, [0, 3.2, 2.7]);
    for (const s of [-1, 1]) b.box(0.12, 0.1, 5, 0x5a5550, [s * 0.5, 0.1, 4.6]);
    for (let z = 2.6; z < 7; z += 0.6) b.box(1.4, 0.08, 0.2, 0x6a4a30, [0, 0.05, z]);
    b.push(0, 0, 5.5, 0);
    b.box(1.2, 0.7, 1.4, 0x6a6560, [0, 0.65, 0]);
    for (let i = 0; i < 5; i++) b.ball(0.25, i % 2 ? 0x4a4a52 : 0xd8b45a, [(b.rng() - 0.5) * 0.7, 1.05, (b.rng() - 0.5) * 0.8], [1, 1, 1], 0);
    b.pop();
    PROPS.lamp(b);
    return {};
  },
  clocktower(b) {
    b.box(4.6, 2, 4.6, 0x8d877d, [0, -0.5, 0]);
    b.box(4, 12, 4, 0xc9bfae, [0, 6.5, 0]);
    for (let y = 2; y < 12; y += 3) b.box(4.15, 0.2, 4.15, 0xa8a296, [0, y, 0]);
    for (const [x, z, ry] of [[0, 2.05, 0], [0, -2.05, Math.PI], [2.05, 0, Math.PI / 2], [-2.05, 0, -Math.PI / 2]]) clockFace(b, x, 10.2, z, ry);
    b.box(4.4, 2.2, 4.4, 0xb3ab9c, [0, 13.6, 0]);
    b.box(4.5, 1.4, 1.8, 0x3a3530, [0, 13.6, 0]);
    b.box(1.8, 1.4, 4.5, 0x3a3530, [0, 13.6, 0]);
    b.cone(3.4, 6, 4, 0x2f6f73, [0, 17.7, 0], [0, Math.PI / 4, 0]);
    b.ball(0.35, 0xd8b45a, [0, 20.8, 0], [1, 1, 1], 1);
    doorway(b, 0, 0.5, 2.02, STYLES.stone);
    return {};
  },
  apartments(b) {
    const top = brickBlock(b, 7.4, 7.4, 4, b.pick([0xa9553f, 0xb5604a, 0x9a6a50]));
    b.box(2.4, 0.2, 1.4, 0x3e4652, [0, 3.2, 4.3]);
    doorway(b, 0, 0.4, 3.74, STYLES.brick);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box(0.15, 2, 0.15, 0x5a4a40, [sx * 0.9 + 1.5, top + 1, sz * 0.9 - 1.5]);
    b.cyl(1.2, 1.2, 1.8, 10, 0x8a5a36, [1.5, top + 2.9, -1.5]);
    b.cone(1.3, 0.8, 10, 0x5a4a40, [1.5, top + 4.2, -1.5]);
    return {};
  },
  factory(b) {
    b.box(12.4, 1.5, 9.4, 0x6f6a64, [0, -0.5, 0]);
    b.box(12, 5, 9, 0xa9553f, [0, 2.75, 0]);
    for (let i = 0; i < 4; i++) {
      b.push(-4.5 + i * 3, 5.25, 0, 0);
      b.prism(3, 2.2, 9, 0x5a5550, [0, 0, 0], [0, Math.PI / 2, 0]);
      b.box(0.15, 1.6, 8.8, 0x34445f, [1.2, 1.0, 0], [0, 0, 0.6], 'glow');
      b.pop();
    }
    b.box(4, 3.6, 0.2, 0x4a5058, [-2.5, 2.3, 4.55]);
    for (let x = 1; x < 6; x += 1.6) windowPane(b, x, 2.8, 4.56, 0, STYLES.brick, 1.0, 1.8);
    const chims = [];
    for (const [x, z] of [[4.2, -2.5], [2.2, -2.5]]) {
      b.cyl(0.6, 0.85, 13, 10, 0x8a4a38, [x, 6.5, z]);
      b.cyl(0.7, 0.7, 0.4, 10, 0x3a3530, [x, 13, z]);
      chims.push([x, 13.3, z]);
    }
    b.cyl(0.25, 0.25, 6, 6, 0x8a8f94, [-6.3, 2.5, -2], [Math.PI / 2, 0, 0]);
    b.cyl(1.2, 1.2, 3, 12, 0x8a8f94, [-5.2, 1.5, -3]);
    return { smoke: chims, heavySmoke: true };
  },
  powerplant(b) {
    b.box(10.4, 1.5, 10.4, 0x9aa3a8, [0, -0.5, 0]);
    b.box(5, 4.5, 6, 0xd9d4c8, [-2.4, 2.5, 1.5]);
    b.box(5.2, 0.3, 6.2, 0x7a8288, [-2.4, 4.9, 1.5]);
    for (let z = -0.5; z < 4; z += 1.6) windowPane(b, -4.95, 2.6, z, -Math.PI / 2, STYLES.modern, 0.8, 1.2);
    b.cyl(2.4, 3.2, 5, 16, 0xd9dee2, [2.6, 2.5, -2.4]);
    b.cyl(2.8, 2.4, 4, 16, 0xd9dee2, [2.6, 7.0, -2.4]);
    b.cyl(2.5, 2.5, 0.2, 16, 0x8a8f94, [2.6, 9.0, -2.4]);
    for (let i = 0; i < 3; i++) b.box(1, 1.4, 1, 0x7a8288, [2 + i * 1.3, 0.7, 3]);
    b.push(4, 0, 3.2, 0); lattice(b, 8, 2, 0.6, 0x8a8f94); b.box(3, 0.15, 0.15, 0x8a8f94, [0, 7.4, 0]); b.pop();
    return { smoke: [[2.6, 9.3, -2.4]], steam: true };
  },
  university(b) {
    b.box(10.6, 1.5, 9.6, 0xb8b0a2, [0, -0.5, 0]);
    for (let i = 0; i < 3; i++) b.box(7 - i * 0.2, 0.3, 1.2 - i * 0.3, 0xd9d4c8, [0, 0.4 + i * 0.3, 4.6 - i * 0.2]);
    b.box(9.6, 6, 7, 0xefe6d2, [0, 3.7, -0.6]);
    for (let i = 0; i < 6; i++) b.cyl(0.32, 0.38, 5.4, 10, 0xf8f4ea, [-3.75 + i * 1.5, 3.9, 3.3]);
    b.box(9, 0.5, 2.2, 0xf8f4ea, [0, 6.8, 3.1]);
    b.prism(9, 1.8, 2.2, 0xf8f4ea, [0, 7.05, 3.1], [0, 0, 0]);
    for (let f = 0; f < 2; f++) for (const x of [-3.6, -1.8, 1.8, 3.6]) windowPane(b, x, 2.4 + f * 2.6, 2.95, 0, STYLES.brick, 0.8, 1.5);
    b.box(9.8, 0.4, 7.2, 0xd9d4c8, [0, 6.9, -0.6]);
    b.cyl(2.4, 2.6, 1.8, 16, 0xefe6d2, [0, 8, -0.6]);
    b.ball(2.4, 0x5fa38a, [0, 8.9, -0.6], [1, 0.95, 1], 2);
    b.cyl(0.4, 0.5, 1.2, 8, 0xf8f4ea, [0, 11.6, -0.6]);
    b.ball(0.3, 0xd8b45a, [0, 12.4, -0.6], [1, 1, 1], 1);
    doorway(b, 0, 1.3, 2.92, STYLES.stone);
    return {};
  },
  modernhouse(b) {
    const top = glassBlock(b, 5.4, 5.4, 2, b.pick([0xf4f4f0, 0xe8ecef, 0xf3ead8]), b.pick([0x3f8fb3, 0xc8553d, 0x5a6570]));
    b.box(1.6, 5.8, 0.3, 0xa07a4a, [-2.0, 3.1, 2.82]);
    for (let i = 0; i < 3; i++) b.box(1.4, 0.08, 1.0, 0x23324a, [-1.2 + i * 1.5, top + 0.35, 0], [-0.4, 0, 0]);
    return {};
  },
  airfield(b) {
    b.box(28, 0.12, 6.4, 0x4a4f55, [0, 0.06, 2.4]);
    for (let x = -12; x <= 12; x += 3) b.box(1.6, 0.14, 0.25, 0xf4f4f0, [x, 0.08, 2.4]);
    for (const s of [-1, 1]) for (let i = 0; i < 6; i++) b.box(0.18, 0.14, 0.7, 0xf4f4f0, [s * 13.4, 0.08, 0.2 + i * 0.9]);
    // hangar: a half-buried cylinder makes the curved roof
    b.cyl(3.6, 3.6, 8, 14, 0xb9c2c8, [-7, -0.6, -3], [0, 0, Math.PI / 2]);
    b.box(0.2, 3, 6.2, 0x5a6570, [-3.1, 1.2, -3]);
    b.box(7.6, 0.3, 0.3, 0x8a8f94, [-7, 3.1, -3]);
    // control tower
    b.box(2.2, 6, 2.2, 0xe8e0d0, [6, 3, -3.2]);
    b.box(3, 1.6, 3, 0x34445f, [6, 6.8, -3.2], [0, 0, 0], 'glow');
    b.box(3.4, 0.3, 3.4, 0xc8553d, [6, 7.75, -3.2]);
    b.cyl(0.05, 0.05, 1.6, 4, 0x3a3530, [6, 8.7, -3.2]);
    // windsock
    b.cyl(0.06, 0.06, 4, 5, 0xd9d4c8, [11, 2, -2]);
    b.cone(0.35, 1.8, 8, 0xff7a3a, [11.8, 3.7, -2], [0, 0, Math.PI / 2]);
    return { plane: [0, 0, 2.6] };
  },
  radiotower(b) {
    b.box(5.6, 0.3, 5.6, 0x9aa3a8, [0, 0.05, 0]);
    lattice(b, 24, 4, 0.8, 0xc8553d);
    b.box(2.6, 2.4, 2, 0xe8e0d0, [-1.4, 1.2, 1.6]);
    b.ball(0.35, 0xff3030, [0, 24.3, 0], [1, 1, 1], 1, 'glow');
    b.ball(0.25, 0xff3030, [0, 16, 0], [1, 1, 1], 0, 'glow');
    return { blink: [0, 24.3, 0] };
  },
  lab(b) {
    const top = glassBlock(b, 9, 7, 2, 0xf4f6f8, 0x5a8fd0);
    b.push(2.2, top, -1, 0);
    b.cyl(0.25, 0.35, 1.4, 8, 0xd9dee2, [0, 0.7, 0]);
    b.ball(1.5, 0xf4f6f8, [0, 1.9, 0], [1, 0.35, 1], 2);
    b.cyl(0.05, 0.05, 1.2, 4, 0x8a8f94, [0, 2.4, 0]);
    b.pop();
    b.box(9.05, 0.6, 7.05, 0x5a8fd0, [0, 3.5, 0]);
    return {};
  },
  observatory(b) {
    b.box(7.6, 1.5, 7.6, 0xb8b0a2, [0, -0.5, 0]);
    b.cyl(3.4, 3.6, 4, 16, 0xefe9de, [0, 2.25, 0]);
    b.ball(3.5, 0xdfe5ea, [0, 4.25, 0], [1, 0.95, 1], 2);
    b.box(1.2, 3.6, 3.6, 0x2a3040, [0, 6.0, 1.2], [0.6, 0, 0]);
    b.cyl(0.45, 0.6, 4, 10, 0x8a8f94, [0, 7.2, 1.8], [0.9, 0, 0]);
    doorway(b, 0, 0.25, 3.55, STYLES.stone);
    return {};
  },
  rocketfactory(b) {
    b.box(12, 1.5, 12, 0x9aa3a8, [0, -0.5, 0]);
    b.box(11, 10, 10, 0xe8ecef, [0, 5.25, -0.5]);
    b.box(5, 9, 0.3, 0x5a6a7a, [0, 4.8, 4.6]);
    b.box(11.1, 1, 10.1, 0x2f5f9a, [0, 9.5, -0.5]);
    b.box(11.2, 0.4, 10.2, 0xc8553d, [0, 2.2, -0.5]);
    for (let i = 0; i < 2; i++) {
      b.cyl(0.9, 0.9, 5, 14, 0xf4f6f8, [-4.2 + i * 2, 0.9, 6], [0, 0, Math.PI / 2]);
      b.cyl(0.92, 0.92, 0.6, 14, 0x2a2a2a, [-4.2 + i * 2, 0.9, 6], [0, 0, Math.PI / 2]);
    }
    b.cone(0.9, 2, 14, 0xf4f6f8, [4, 1, 5.5]);
    return {};
  },
  launchpad(b) {
    b.box(14, 1.2, 14, 0xb3b8bc, [0, 0, 0]);
    b.box(5, 1.3, 5, 0x3a3d40, [0, 0.05, 0]);
    b.push(4.8, 0.6, 0, 0); lattice(b, 24, 2.6, 2.2, 0xd9763a); b.pop();
    for (const y of [10, 17, 22]) b.box(3.6, 0.35, 0.6, 0xd9763a, [2.7, y, 0]);
    for (const [x, z] of [[-5.5, -5.5], [-5.5, 5.5], [5.5, 5.5]]) { b.cyl(0.15, 0.15, 7, 5, 0x8a8f94, [x, 4, z]); b.ball(0.3, 0xff3030, [x, 7.6, z], [1, 1, 1], 0, 'glow'); }
    return { rocket: [0, 0.65, 0] };
  },
};

// ---------------------------------------------------------------------------
// Vehicles
// ---------------------------------------------------------------------------
export function makeSailboat() {
  const b = new Builder(501, 0.05);
  b.box(1.8, 0.7, 4.4, 0x8a5a36, [0, 0.35, 0]);
  b.prism(1.8, 1.4, 0.7, 0x8a5a36, [0, 0.0, 2.55], [Math.PI / 2, 0, 0]);
  b.box(1.9, 0.15, 4.6, 0xf2ece0, [0, 0.72, 0]);
  b.box(1.5, 0.08, 3.8, 0xb88a5a, [0, 0.55, 0]);
  b.cyl(0.08, 0.1, 5.4, 6, 0x6a4a30, [0, 3.2, 0.5]);
  b.box(0.06, 0.06, 2.6, 0x6a4a30, [0, 1.4, -0.6]);
  const sail = new Builder(502, 0.03);
  for (let i = 0; i < 5; i++) sail.box(0.05, 0.85, 2.4, i % 2 ? 0xf4ead6 : 0xd94b3d, [0, 1.9 + i * 0.85, -0.7]);
  const g = new THREE.Group();
  const obj = b.toObject();
  g.add(obj);
  const sm = sail.toObject();
  g.add(sm);
  g.userData.sail = sm;
  return g;
}

export function makeBiplane() {
  const b = new Builder(601, 0.04);
  const red = 0xc8443a, cream = 0xf2e6c8;
  b.box(1.1, 1.1, 4.6, red, [0, 1.6, 0]);
  b.cyl(0.55, 0.65, 0.8, 10, 0x3a3530, [0, 1.6, 2.6], [Math.PI / 2, 0, 0]);
  b.box(0.9, 0.9, 1.8, red, [0, 1.65, -3.0], [0.08, 0, 0]);
  b.box(8.6, 0.14, 1.5, cream, [0, 2.95, 0.7]);
  b.box(7.6, 0.14, 1.4, cream, [0, 1.15, 0.7]);
  for (const s of [-1, 1]) for (const z of [0.2, 1.2]) b.box(0.08, 1.8, 0.08, 0x6a4a30, [s * 2.8, 2.05, z]);
  b.box(3, 0.1, 1, cream, [0, 1.8, -3.7]);
  b.box(0.1, 1.2, 1.0, red, [0, 2.4, -3.7]);
  b.box(0.7, 0.3, 1.0, 0x2a2420, [0, 2.2, 0.0]);
  for (const s of [-1, 1]) {
    b.box(0.08, 1.0, 0.08, 0x3a3530, [s * 0.6, 0.65, 1.2], [0, 0, s * 0.3]);
    b.cyl(0.35, 0.35, 0.2, 10, 0x2a2420, [s * 0.8, 0.35, 1.2], [0, 0, Math.PI / 2]);
  }
  b.box(0.1, 0.4, 0.1, 0x3a3530, [0, 1.1, -3.8]);
  const g = new THREE.Group();
  g.add(b.toObject());
  const p = new Builder(602, 0.02);
  p.box(0.2, 2.6, 0.08, 0x6a4a30, [0, 0, 0]);
  p.ball(0.18, 0xd8b45a, [0, 0, 0.05], [1, 1, 1], 0);
  const prop = p.toObject();
  prop.position.set(0, 1.6, 3.05);
  g.add(prop);
  g.userData.prop = prop;
  return g;
}

// Rocket with three stages; parts shows how many are built (0..3)
export function makeRocket() {
  const g = new THREE.Group();
  const stage = (fn) => { const b = new Builder(700, 0.03); fn(b); const o = b.toObject(); g.add(o); return o; };
  const s1 = stage((b) => {
    b.cyl(1.3, 1.4, 9, 16, 0xf4f6f8, [0, 4.5 + 1.2, 0]);
    b.cyl(1.32, 1.32, 1.2, 16, 0x2a2a2a, [0, 6.0, 0]);
    for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2; b.box(0.15, 2.6, 1.6, 0xc8443a, [Math.cos(a) * 1.7, 2.2, Math.sin(a) * 1.7], [0, -a, 0]); }
    for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2 + 0.78; b.cone(0.45, 1.2, 10, 0x5a5a5a, [Math.cos(a) * 0.65, 0.7, Math.sin(a) * 0.65], [Math.PI, 0, 0]); }
  });
  const s2 = stage((b) => {
    b.cyl(1.1, 1.3, 1, 16, 0xd9dee2, [0, 10.7, 0]);
    b.cyl(1.1, 1.1, 5.5, 16, 0xf4f6f8, [0, 13.9, 0]);
    b.cyl(1.12, 1.12, 0.6, 16, 0xc8443a, [0, 12.4, 0]);
  });
  const s3 = stage((b) => {
    b.cyl(0.9, 1.1, 1.6, 16, 0xf4f6f8, [0, 17.5, 0]);
    b.cone(0.95, 3.2, 16, 0xf4f6f8, [0, 19.9, 0]);
    b.ball(0.3, 0x34445f, [0, 17.8, 0.85], [1, 1, 0.4], 1, 'glow');
    b.cyl(0.06, 0.06, 1.2, 5, 0xd9dee2, [0, 22.0, 0]);
  });
  const fb = new Builder(703, 0.05);
  fb.cone(1.1, 6, 12, 0xff9a2a, [0, -2.6, 0], [Math.PI, 0, 0], 'fire');
  fb.cone(0.6, 4, 12, 0xfff0a0, [0, -1.8, 0], [Math.PI, 0, 0], 'fire');
  const flame = fb.toObject({ cast: false });
  flame.visible = false;
  g.add(flame);
  g.userData = { stages: [s1, s2, s3], flame };
  return g;
}

export function setRocketParts(rocket, n) {
  rocket.userData.stages.forEach((s, i) => { s.visible = i < n; });
}

export { windmillSails };
export const BUILD_MAT = MAT;
