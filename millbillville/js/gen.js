// World generation: the shape of the land, where things are, and what colour the
// ground is. Pure JavaScript (no three.js) so it can also run in Node for previews.

import { mulberry32, createNoise2D, fbm, ridged, smoothstep, clamp, lerp, distToPolyline } from './noise.js';

export const SEED = 20261129;
export const HALF = 700;            // world spans -HALF..HALF on x and z
export const SIZE = HALF * 2;
export const STEP = 4;              // terrain grid spacing in metres
export const N = SIZE / STEP + 1;   // samples per side

const rnd = mulberry32(SEED);
const nA = createNoise2D(rnd);
const nB = createNoise2D(rnd);
const nC = createNoise2D(rnd);
const nD = createNoise2D(rnd);
const nE = createNoise2D(rnd);
const nF = createNoise2D(rnd);
export const noises = { nA, nB, nC, nD, nE, nF };

// ---------------------------------------------------------------------------
// Map layout (north is -z)
// ---------------------------------------------------------------------------
export const VILLAGES = [
  { id: 'hearthvale', name: 'Millbillville', x: -40, z: 60, h: 6, flat: 85, blend: 175, style: 'timber', biome: 'meadow', home: true,
    blurb: 'Your home. A sleepy meadow village of windmills and wheat.' },
  { id: 'gullhaven', name: 'Gullhaven', x: 490, z: 135, h: 2.8, flat: 42, blend: 95, style: 'coastal', biome: 'coast',
    blurb: 'A breezy fishing harbour where the river meets the sea.' },
  { id: 'stonecrest', name: 'Stonecrest', x: 20, z: -385, h: 40, flat: 48, blend: 135, style: 'stone', biome: 'mountain',
    blurb: 'Miners and masons, high up among the peaks.' },
  { id: 'frostholm', name: 'Frostholm', x: 375, z: -315, h: 12, flat: 44, blend: 100, style: 'log', biome: 'snow',
    blurb: 'Snug log cabins in the snowy pine woods.' },
  { id: 'sunreach', name: 'Sunreach', x: 135, z: 455, h: 5, flat: 46, blend: 110, style: 'adobe', biome: 'desert',
    blurb: 'Merchants and spice traders around a desert oasis.' },
  { id: 'amberhollow', name: 'Amberhollow', x: -390, z: 270, h: 8, flat: 44, blend: 100, style: 'thatch', biome: 'autumn',
    blurb: 'Round thatched cottages hidden in the golden forest.' },
];
export const HOME = VILLAGES[0];
export const BUILD_RADIUS = 125;   // how far from Millbillville's centre you may build

export const RIVERS = [
  { name: 'Silverrun', w0: 4.5, w1: 11, pts: [[-30, -300], [-18, -215], [22, -125], [48, -35], [62, 55], [56, 160], [128, 238], [255, 256], [380, 244], [505, 214], [700, 225]] },
];

export const LAKES = [
  { name: 'Mirror Lake', x: 205, z: -115, r: 55 },
  { name: 'Highmere', x: -30, z: -300, r: 30 },
  { name: 'Oasis', x: 178, z: 468, r: 24 },
  { name: 'Duck Pond', x: -165, z: -35, r: 20 },
];

// ocean inlets carved into the coast
const BAYS = [
  { x: 600, z: 172, r: 80 },
  { x: -620, z: 330, r: 90 },
];

export const ISLANDS = [
  { name: 'Lighthouse Isle', x: -655, z: -40, r: 42, h: 11 },
  { name: 'Gull Rock', x: 640, z: -150, r: 26, h: 8 },
];

// smooth bumps added to the land
const HILLS = [
  { x: -215, z: -150, r: 55, h: 22 },    // Whispering Stones hill
  { x: -140, z: -470, r: 70, h: 55 },    // Skyreach Summit
  { x: 260, z: 20, r: 60, h: 10 },
];

export const LANDMARKS = [
  { id: 'lighthouse', name: 'Old Lighthouse', x: -660, z: -40, reward: { knowledge: 40, gold: 30 } },
  { id: 'stones', name: 'Whispering Stones', x: -215, z: -150, reward: { knowledge: 30 } },
  { id: 'oak', name: 'The Giant Oak', x: -470, z: 165, reward: { knowledge: 30, wood: 40 } },
  { id: 'summit', name: 'Skyreach Summit', x: -140, z: -470, reward: { knowledge: 60 } },
  { id: 'ruins', name: 'Sunstone Ruins', x: 300, z: 470, reward: { gold: 80, knowledge: 40 } },
  { id: 'wreck', name: 'The Old Wreck', x: 250, z: 520, shore: [0, 1], reward: { gold: 60, wood: 30 } },
  { id: 'crystals', name: 'Crystal Hollow', x: 470, z: -430, reward: { knowledge: 60, stone: 40 } },
  { id: 'falls', name: 'Highmere Lake', x: -5, z: -275, reward: { knowledge: 25, food: 30 } },
];

const vById = Object.fromEntries(VILLAGES.map((v) => [v.id, v]));
const at = (id) => [vById[id].x, vById[id].z];

export const ROADS = [
  { a: 'hearthvale', b: 'gullhaven', pts: [at('hearthvale'), [30, 95], [120, 128], [250, 140], [380, 140], at('gullhaven')] },
  { a: 'hearthvale', b: 'stonecrest', pts: [at('hearthvale'), [-55, -30], [-78, -130], [-86, -225], [-45, -330], at('stonecrest')] },
  { a: 'hearthvale', b: 'amberhollow', pts: [at('hearthvale'), [-140, 128], [-262, 208], at('amberhollow')] },
  { a: 'hearthvale', b: 'sunreach', pts: [at('hearthvale'), [-22, 172], [48, 300], at('sunreach')] },
  { a: 'gullhaven', b: 'frostholm', pts: [at('gullhaven'), [432, 0], [402, -160], at('frostholm')] },
  { a: 'gullhaven', b: 'sunreach', pts: [at('gullhaven'), [440, 200], [380, 262], [262, 382], at('sunreach')] },
  { a: 'stonecrest', b: 'frostholm', pts: [at('stonecrest'), [150, -398], [262, -372], at('frostholm')] },
];

// ---------------------------------------------------------------------------
// Height
// ---------------------------------------------------------------------------
function roadDistance(x, z) {
  let best = Infinity;
  for (const r of ROADS) {
    const d = distToPolyline(x, z, r.pts).d;
    if (d < best) best = d;
  }
  return best;
}

function westRidge(x, z) {
  // a line of hills along the west coast
  const d = distToPolyline(x, z, [[-470, -260], [-500, -60], [-470, 60]]).d;
  return smoothstep(110, 20, d) * 0.55;
}

export function mountainMask(x, z) {
  const warp = nC(x * 0.004, z * 0.004);
  let m = smoothstep(-165, -295, z + warp * 60) * (1 - smoothstep(170, 300, x + warp * 50));
  m = Math.max(m, westRidge(x, z));
  return m;
}

// The exact height at any point. Slow-ish; the game uses the cached grid instead.
export function computeHeight(x, z) {
  let h = 5 + fbm(nA, x * 0.0035, z * 0.0035, 4) * 9 + fbm(nB, x * 0.013, z * 0.013, 3) * 2.2;
  const rd = roadDistance(x, z);

  // mountains, kept low along roads so every village can be reached on foot
  let mm = mountainMask(x, z) * smoothstep(12, 70, rd);
  if (mm > 0.001) h += mm * (ridged(nD, x * 0.0055, z * 0.0055, 5) * 100 + 10);

  // flat-topped mesas in the southern desert
  const warp = nC(x * 0.004 + 9, z * 0.004);
  const desert = smoothstep(360, 440, z + warp * 50);
  if (desert > 0) {
    const m = nE(x * 0.0065, z * 0.0065);
    h += desert * smoothstep(0.5, 0.57, m) * 14 * smoothstep(16, 45, rd);
  }

  for (const hl of HILLS) {
    const d2 = (x - hl.x) ** 2 + (z - hl.z) ** 2;
    h += hl.h * Math.exp(-d2 / (hl.r * hl.r));
  }

  // flatten village sites
  for (const v of VILLAGES) {
    const d = Math.hypot(x - v.x, z - v.z);
    if (d < v.blend) h = lerp(v.h, h, smoothstep(v.flat, v.blend, d));
  }

  // rivers
  for (const rv of RIVERS) {
    const { d, i, t } = distToPolyline(x, z, rv.pts);
    const prog = (i + t) / (rv.pts.length - 1);
    const hw = lerp(rv.w0, rv.w1, prog);
    const bank = hw + 6 + Math.max(0, h - 3) * 1.4;
    if (d < bank) h = lerp(-2.4, h, smoothstep(hw * 0.45, bank, d));
  }

  // lakes
  for (const lk of LAKES) {
    const d = Math.hypot(x - lk.x, z - lk.z) + nF(x * 0.04, z * 0.04) * 6;
    const bank = lk.r + 8 + Math.max(0, h - 3) * 1.4;
    if (d < bank) h = lerp(-3.4, h, smoothstep(lk.r * 0.5, bank, d));
  }

  // coastline: a rounded square continent with a wobbly edge
  const ax = Math.abs(x), az = Math.abs(z);
  const sq = Math.pow(ax ** 4 + az ** 4, 0.25);
  const edge = 640 - sq + nB(x * 0.006, z * 0.006) * 45 + nA(x * 0.02, z * 0.02) * 10;
  h = lerp(-12, h, smoothstep(25, 110, edge));

  for (const b of BAYS) {
    const d = Math.hypot(x - b.x, z - b.z) + nE(x * 0.02, z * 0.02) * 14;
    if (d < b.r * 1.3) h = lerp(-10, h, smoothstep(b.r * 0.55, b.r * 1.3, d));
  }

  for (const is of ISLANDS) {
    const d = Math.hypot(x - is.x, z - is.z);
    if (d < is.r * 1.8) {
      const p = 1 - d / is.r;
      const ih = -10 + (is.h + 10) * smoothstep(-0.5, 0.6, p) + fbm(nC, x * 0.05, z * 0.05, 2) * 1.5;
      if (ih > h) h = ih;
    }
  }
  return h;
}

// ---------------------------------------------------------------------------
// Height grid (built once at load) and fast lookups
// ---------------------------------------------------------------------------
export const heights = new Float32Array(N * N);

export async function buildHeightGrid(onProgress) {
  for (let j = 0; j < N; j++) {
    const z = -HALF + j * STEP;
    for (let i = 0; i < N; i++) heights[j * N + i] = computeHeight(-HALF + i * STEP, z);
    if (onProgress && j % 20 === 0) await onProgress(j / N);
  }
}

// Matches the terrain mesh triangles exactly, so feet sit on the ground.
export function groundAt(x, z) {
  let fx = (x + HALF) / STEP, fz = (z + HALF) / STEP;
  if (fx < 0) fx = 0; else if (fx > N - 1.001) fx = N - 1.001;
  if (fz < 0) fz = 0; else if (fz > N - 1.001) fz = N - 1.001;
  const i = fx | 0, j = fz | 0;
  const u = fx - i, v = fz - j;
  const k = j * N + i;
  const h00 = heights[k], h10 = heights[k + 1], h01 = heights[k + N], h11 = heights[k + N + 1];
  if (u + v <= 1) return h00 + (h10 - h00) * u + (h01 - h00) * v;
  return h11 + (h01 - h11) * (1 - u) + (h10 - h11) * (1 - v);
}

export function slopeAt(x, z) {
  const e = 2;
  const dx = groundAt(x + e, z) - groundAt(x - e, z);
  const dz = groundAt(x, z + e) - groundAt(x, z - e);
  return Math.hypot(dx, dz) / (2 * e);
}

// walk from a point in a direction until the ground drops below sea level
export function findShore(x, z, dx, dz, max = 200) {
  const len = Math.hypot(dx, dz) || 1;
  dx /= len; dz /= len;
  for (let s = 0; s < max; s += 1) {
    if (groundAt(x + dx * s, z + dz * s) < 0.2) return { x: x + dx * s, z: z + dz * s, dist: s };
  }
  return null;
}

// ---------------------------------------------------------------------------
// Biomes and ground colour
// ---------------------------------------------------------------------------
export const BIOME = { DEEP: 0, SHALLOW: 1, BEACH: 2, MEADOW: 3, FOREST: 4, AUTUMN: 5, DESERT: 6, SAVANNA: 7, SNOW: 8, ROCK: 9, ROAD: 10, PLAZA: 11, TAIGA: 12 };

export function regionWeights(x, z) {
  const w1 = nC(x * 0.004 + 31, z * 0.004 - 7);
  const w2 = nE(x * 0.003 - 3, z * 0.003 + 11);
  return {
    desert: smoothstep(340, 425, z + w1 * 50),
    savanna: smoothstep(250, 350, z + w1 * 50),
    snow: smoothstep(-175, -270, z + w2 * 45) * smoothstep(150, 245, x + w1 * 45),
    taiga: smoothstep(-120, -230, z + w2 * 40),
    autumn: smoothstep(-170, -275, x + w2 * 45) * smoothstep(110, 200, z + w1 * 45),
    forest: smoothstep(0.12, 0.42, fbm(nF, x * 0.006, z * 0.006, 3)),
  };
}

export function roadInfo(x, z) {
  let best = Infinity;
  for (const r of ROADS) {
    const d = distToPolyline(x, z, r.pts).d;
    if (d < best) best = d;
  }
  return best;
}

export function nearestVillage(x, z) {
  let best = null, bd = Infinity;
  for (const v of VILLAGES) {
    const d = Math.hypot(x - v.x, z - v.z);
    if (d < bd) { bd = d; best = v; }
  }
  return { v: best, d: bd };
}

function hex(h) {
  const c = [(h >> 16) & 255, (h >> 8) & 255, h & 255].map((v) => {
    v /= 255;
    return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  });
  return c;
}
export const PAL = {
  grass: hex(0x86bf4f), grassLight: hex(0xa6d25e), grassDark: hex(0x5f9a3c), meadowGold: hex(0xb3c95a), forestFloor: hex(0x5c8f37),
  dry: hex(0xc9c66a), savanna: hex(0xd4bd6a), sand: hex(0xead59c), desert: hex(0xe3b57a), desertDeep: hex(0xd6965d),
  rock: hex(0x948d84), rockDark: hex(0x6f6a66), snow: hex(0xf2f6fa), snowShade: hex(0xd8e4f0),
  autumn: hex(0xb5a24a), autumnRed: hex(0xbf7d3c), path: hex(0xc9a678), pathDark: hex(0xa98a62),
  plaza: hex(0xd9c7a1), bed: hex(0xb9a47a), taiga: hex(0x4f8045),
};
const mix3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

// Returns { col: [r,g,b] linear, biome }
export function groundColor(x, z, h, slope) {
  const R = regionWeights(x, z);
  const n1 = nA(x * 0.05, z * 0.05);
  const n2 = nB(x * 0.11, z * 0.11);
  let biome = BIOME.MEADOW;

  // base grass with soft painterly variation, in big patches and small dabs
  const n3 = nC(x * 0.009 + 17, z * 0.009 - 4);
  let c = mix3(PAL.grass, n3 > 0 ? PAL.meadowGold : PAL.grassDark, Math.min(1, Math.abs(n3) * 0.75));
  c = mix3(c, n1 > 0 ? PAL.grassLight : PAL.grassDark, Math.abs(n1) * 0.4);
  if (R.forest > 0.5) { c = mix3(c, PAL.forestFloor, (R.forest - 0.5) * 1.2); biome = BIOME.FOREST; }
  if (R.taiga > 0.01) { c = mix3(c, PAL.taiga, R.taiga * 0.8); if (R.taiga > 0.5) biome = BIOME.TAIGA; }
  if (R.autumn > 0.01) { c = mix3(c, n2 > 0.1 ? PAL.autumnRed : PAL.autumn, R.autumn * 0.75); if (R.autumn > 0.5) biome = BIOME.AUTUMN; }
  if (R.savanna > 0.01) { c = mix3(c, n2 > 0 ? PAL.savanna : PAL.dry, R.savanna); if (R.savanna > 0.5) biome = BIOME.SAVANNA; }
  if (R.desert > 0.01) { c = mix3(c, n1 > 0.2 ? PAL.desertDeep : PAL.desert, R.desert); if (R.desert > 0.5) biome = BIOME.DESERT; }
  if (R.snow > 0.01) { c = mix3(c, n2 > 0.3 ? PAL.snowShade : PAL.snow, R.snow); if (R.snow > 0.5) biome = BIOME.SNOW; }

  // mountains: rock on steep or high ground, snow on the peaks
  const rockT = clamp(smoothstep(0.65, 1.05, slope) + smoothstep(32, 55, h) * 0.85, 0, 1);
  if (rockT > 0.01) { c = mix3(c, n2 > 0 ? PAL.rock : PAL.rockDark, rockT); if (rockT > 0.5) biome = BIOME.ROCK; }
  const capT = smoothstep(62, 80, h + n1 * 8) * (1 - smoothstep(1.1, 1.5, slope) * 0.6);
  if (capT > 0.01) { c = mix3(c, PAL.snow, capT); if (capT > 0.5) biome = BIOME.SNOW; }

  // beaches and river beds
  if (h < 1.6) {
    const t = smoothstep(1.6, 0.4, h);
    const sandCol = R.snow > 0.5 ? PAL.rockDark : PAL.sand;
    c = mix3(c, sandCol, t);
    if (t > 0.5) biome = BIOME.BEACH;
  }
  if (h < -0.2) { c = mix3(c, PAL.bed, smoothstep(-0.2, -1.5, h)); biome = h < -2.5 ? BIOME.DEEP : BIOME.SHALLOW; }

  // roads and village plazas
  const rd = roadInfo(x, z);
  if (rd < 3.8 && h > 0.3) {
    const t = smoothstep(3.8, 2.2, rd + n2 * 0.6);
    c = mix3(c, R.snow > 0.5 ? PAL.snowShade : (n1 > 0.3 ? PAL.pathDark : PAL.path), t);
    if (t > 0.5) biome = BIOME.ROAD;
  }
  for (const v of VILLAGES) {
    const d = Math.hypot(x - v.x, z - v.z);
    if (d < 20) {
      const t = smoothstep(20, 13, d + n2 * 3);
      c = mix3(c, v.biome === 'snow' ? PAL.snowShade : PAL.plaza, t);
      if (t > 0.5) biome = BIOME.PLAZA;
    }
  }
  return { col: c, biome };
}

// colours for the world map, in sRGB 0..255
export const MAP_COLORS = {
  [BIOME.DEEP]: [52, 132, 170], [BIOME.SHALLOW]: [96, 190, 196], [BIOME.BEACH]: [234, 214, 160],
  [BIOME.MEADOW]: [140, 190, 88], [BIOME.FOREST]: [96, 150, 70], [BIOME.AUTUMN]: [200, 150, 70],
  [BIOME.DESERT]: [228, 184, 124], [BIOME.SAVANNA]: [206, 190, 112], [BIOME.SNOW]: [240, 244, 248],
  [BIOME.ROCK]: [150, 142, 132], [BIOME.ROAD]: [196, 164, 118], [BIOME.PLAZA]: [214, 196, 160], [BIOME.TAIGA]: [86, 130, 76],
};
