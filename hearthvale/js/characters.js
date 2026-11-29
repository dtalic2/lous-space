// People and animals, built from simple shapes with jointed limbs for animation.
import * as THREE from 'three';
import { Builder, MAT } from './models.js';

export const SKINS = [0xf6d2b4, 0xeab994, 0xd39a6e, 0xae744c, 0x7e4e32, 0x5a3624];
export const HAIRS = [0x3a2a1a, 0x6a4a2a, 0xb07a3a, 0xe2c27a, 0x2a2420, 0xb0502a, 0xd8d2c8];
export const SHIRTS = [0x4f8a5a, 0x3d6fa8, 0xc8553d, 0xd8a43a, 0x8a5cc8, 0x2f8a8a, 0xe86aa0, 0xf2ece0, 0x5a6a7a];

// Player character types. Each has a look and a small bonus.
export const CLASSES = {
  farmer:   { name: 'Farmer',   perk: '+15% food from everything',      hat: 'straw',   shirt: 0x6aa84f, pants: 0x3f6fa8, apron: false, overalls: true, bonus: { food: 0.15 } },
  knight:   { name: 'Knight',   perk: 'Runs 15% faster',                hat: 'helmet',  shirt: 0x3d5a80, pants: 0x5a5f66, cape: 0xc8443a, bonus: { speed: 0.15 } },
  sailor:   { name: 'Sailor',   perk: 'Boats 30% faster, +10% gold',     hat: 'sailor',  shirt: 0xf4f4f0, pants: 0x2b4b6f, stripes: 0x2b4b6f, bonus: { boat: 0.3, gold: 0.1 } },
  scholar:  { name: 'Scholar',  perk: '+20% knowledge',                  hat: 'scholar', shirt: 0x6a4ab0, pants: 0x4a3a7a, robe: true, bonus: { knowledge: 0.2 } },
  explorer: { name: 'Explorer', perk: 'Sees further on the map, +20% from chests', hat: 'explorer', shirt: 0xc8a46a, pants: 0x7a6a4a, backpack: true, bonus: { reveal: 0.6, chest: 0.2 } },
  tinkerer: { name: 'Tinkerer', perk: 'Buildings cost 10% less',         hat: 'tophat',  shirt: 0x8a5a36, pants: 0x4a4038, goggles: true, bonus: { cost: 0.1 } },
};

function hat(b, type, o) {
  const y = 2.05;
  switch (type) {
    case 'straw':
      b.cyl(0.6, 0.6, 0.05, 14, 0xe3c46a, [0, y + 0.08, 0]);
      b.cyl(0.27, 0.31, 0.26, 12, 0xe3c46a, [0, y + 0.22, 0]);
      b.cyl(0.315, 0.315, 0.07, 12, 0xc8443a, [0, y + 0.14, 0]);
      break;
    case 'helmet':
      b.cyl(0.33, 0.34, 0.42, 12, 0xc0c6cc, [0, y - 0.02, 0]);
      b.ball(0.33, 0xc0c6cc, [0, y + 0.18, 0], [1, 0.6, 1], 1);
      b.box(0.42, 0.06, 0.1, 0x2a2a2a, [0, y - 0.05, 0.3]);
      b.ball(0.16, o.plume ?? 0xc8443a, [0, y + 0.42, -0.05], [0.7, 1.4, 1.6], 1);
      break;
    case 'sailor':
      b.cyl(0.34, 0.3, 0.16, 12, 0xf4f4f0, [0, y + 0.08, 0]);
      b.cyl(0.36, 0.36, 0.05, 12, 0x2b4b6f, [0, y + 0.01, 0]);
      b.cyl(0.25, 0.25, 0.04, 12, 0xf4f4f0, [0, y + 0.17, 0]);
      break;
    case 'scholar':
      b.cyl(0.5, 0.5, 0.04, 14, o.hatColor ?? 0x4a3a7a, [0, y + 0.06, 0]);
      b.cone(0.3, 0.75, 10, o.hatColor ?? 0x4a3a7a, [0, y + 0.44, -0.02], [-0.15, 0, 0]);
      b.ball(0.06, 0xe8c04a, [0, y + 0.82, -0.1], [1, 1, 1], 0);
      break;
    case 'explorer':
      b.cyl(0.5, 0.5, 0.05, 14, 0xc8b080, [0, y + 0.08, 0]);
      b.ball(0.3, 0xc8b080, [0, y + 0.14, 0], [1, 0.7, 1], 1);
      b.cyl(0.31, 0.31, 0.06, 12, 0x6a4a30, [0, y + 0.12, 0]);
      break;
    case 'tophat':
      b.cyl(0.42, 0.42, 0.04, 14, 0x2a2420, [0, y + 0.06, 0]);
      b.cyl(0.24, 0.26, 0.48, 12, 0x2a2420, [0, y + 0.3, 0]);
      b.cyl(0.265, 0.265, 0.07, 12, 0x8a5a36, [0, y + 0.13, 0]);
      break;
    case 'cap':
      b.ball(0.31, o.hatColor ?? 0x3d6fa8, [0, y + 0.02, 0], [1, 0.62, 1], 1);
      b.box(0.36, 0.04, 0.26, o.hatColor ?? 0x3d6fa8, [0, y - 0.04, 0.3]);
      break;
    case 'hood':
      b.ball(0.36, o.hatColor ?? 0x5a7a4a, [0, y - 0.08, -0.04], [1, 1.05, 1], 1);
      break;
    case 'beanie':
      b.ball(0.32, o.hatColor ?? 0xc8443a, [0, y + 0.02, 0], [1, 0.72, 1], 1);
      b.ball(0.09, 0xf4f4f0, [0, y + 0.26, 0], [1, 1, 1], 0);
      break;
    case 'fur':
      b.cyl(0.34, 0.36, 0.32, 12, 0x8a6a4a, [0, y + 0.08, 0]);
      b.ball(0.33, 0x9a7a5a, [0, y + 0.22, 0], [1, 0.5, 1], 1);
      break;
    case 'turban':
      b.ball(0.34, o.hatColor ?? 0xe8c04a, [0, y + 0.05, 0], [1.1, 0.72, 1.1], 1);
      b.ball(0.08, 0xc8443a, [0, y + 0.06, 0.34], [1, 1, 1], 0);
      break;
    case 'chef':
      b.cyl(0.26, 0.28, 0.28, 12, 0xf8f8f4, [0, y + 0.12, 0]);
      b.ball(0.3, 0xf8f8f4, [0, y + 0.32, 0], [1, 0.7, 1], 1);
      break;
    case 'flowers':
      for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; b.ball(0.07, [0xd8343a, 0xf2c53a, 0xf4f0e8, 0xe86aa0][i % 4], [Math.cos(a) * 0.29, y + 0.02, Math.sin(a) * 0.29], [1, 1, 1], 0); }
      break;
    case 'crown':
      b.cyl(0.3, 0.3, 0.16, 10, 0xe8c04a, [0, y + 0.12, 0]);
      for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; b.cone(0.06, 0.16, 4, 0xe8c04a, [Math.cos(a) * 0.27, y + 0.27, Math.sin(a) * 0.27]); }
      break;
    default: break;
  }
}

// Build a person. Returns a Group with userData.rig for animation.
export function makePerson(o = {}) {
  const seed = o.seed ?? 1;
  const skin = o.skin ?? SKINS[0];
  const hairC = o.hair ?? HAIRS[0];
  const shirt = o.shirt ?? SHIRTS[0];
  const pants = o.pants ?? 0x5a4a3a;
  const shoes = o.shoes ?? 0x3a2a22;
  const b = new Builder(seed, 0.04);

  // torso
  if (o.robe) {
    b.cyl(0.3, 0.42, 1.05, 10, shirt, [0, 1.1, 0]);
  } else {
    b.box(0.6, 0.66, 0.36, shirt, [0, 1.27, 0]);
    b.box(0.58, 0.2, 0.35, pants, [0, 0.86, 0]);
  }
  if (o.stripes) for (let i = 0; i < 3; i++) b.box(0.62, 0.07, 0.38, o.stripes, [0, 1.08 + i * 0.18, 0]);
  if (o.overalls) { b.box(0.44, 0.4, 0.38, pants, [0, 1.12, 0.005]); for (const s of [-1, 1]) b.box(0.08, 0.34, 0.39, pants, [s * 0.15, 1.42, 0]); }
  if (o.apron) b.box(0.5, 0.62, 0.05, o.apron, [0, 1.02, 0.2]);
  b.box(0.62, 0.08, 0.38, 0x4a3a2a, [0, 0.96, 0]);
  if (o.scarf) b.torus(0.2, 0.07, 10, o.scarf, [0, 1.62, 0], [Math.PI / 2, 0, 0]);
  if (o.cape) b.box(0.62, 0.95, 0.06, o.cape, [0, 1.13, -0.22], [0.08, 0, 0]);
  if (o.backpack) { b.box(0.46, 0.55, 0.26, 0x7a5a36, [0, 1.25, -0.3]); b.box(0.5, 0.14, 0.3, 0x5a7a4a, [0, 1.56, -0.3]); }

  // head
  b.cyl(0.11, 0.12, 0.14, 6, skin, [0, 1.64, 0]);
  b.ball(0.3, skin, [0, 1.92, 0], [1, 1.06, 1], 2);
  for (const s of [-1, 1]) {
    b.ball(0.045, 0x2a2018, [s * 0.11, 1.96, 0.265], [1, 1.2, 0.6], 0);
    b.ball(0.06, 0xf09a8a, [s * 0.17, 1.86, 0.24], [1, 0.7, 0.5], 0);
  }
  b.ball(0.06, skin, [0, 1.9, 0.3], [1, 0.9, 0.9], 0);
  if (o.goggles) for (const s of [-1, 1]) b.cyl(0.08, 0.08, 0.06, 8, 0x8ad0e8, [s * 0.12, 2.1, 0.27], [Math.PI / 2 - 0.3, 0, 0], 'glow');

  // hair
  const hs = o.hairStyle ?? 'short';
  if (hs !== 'bald') b.ball(0.315, hairC, [0, 1.99, -0.04], [1, 0.82, 1], 1);
  if (hs === 'long') b.box(0.56, 0.55, 0.16, hairC, [0, 1.72, -0.18]);
  if (hs === 'bun') b.ball(0.13, hairC, [0, 2.2, -0.16], [1, 1, 1], 1);
  if (hs === 'pony') b.ball(0.11, hairC, [0, 1.85, -0.34], [0.9, 1.6, 0.9], 1);
  if (o.beard) b.ball(0.2, o.beardColor ?? hairC, [0, 1.76, 0.17], [1.15, 0.8, 0.7], 1);
  hat(b, o.hat, o);

  const rig = {};
  const root = new THREE.Group();
  const bodyMesh = new THREE.Group();
  bodyMesh.add(b.toObject());
  root.add(bodyMesh);
  rig.body = bodyMesh;

  const limb = (fn, x, y) => {
    const lb = new Builder(seed + 7, 0.04);
    fn(lb);
    const pivot = new THREE.Group();
    pivot.position.set(x, y, 0);
    pivot.add(lb.toObject());
    bodyMesh.add(pivot);
    return pivot;
  };
  const legLen = o.robe ? 0.6 : 0.78;
  const leg = (lb) => {
    if (!o.robe) lb.box(0.22, legLen, 0.24, pants, [0, -legLen / 2, 0]);
    else lb.box(0.2, legLen, 0.22, pants, [0, -legLen / 2 - 0.2, 0]);
    lb.box(0.24, 0.14, 0.34, shoes, [0, -0.78, 0.05]);
  };
  rig.legL = limb(leg, -0.15, 0.85);
  rig.legR = limb(leg, 0.15, 0.85);
  const arm = (lb) => {
    lb.box(0.18, 0.42, 0.2, shirt, [0, -0.2, 0]);
    lb.box(0.16, 0.34, 0.18, o.sleeves === false ? skin : shirt, [0, -0.54, 0]);
    lb.ball(0.1, skin, [0, -0.76, 0], [1, 1, 1], 1);
  };
  rig.armL = limb(arm, -0.4, 1.56);
  rig.armR = limb(arm, 0.4, 1.56);
  rig.phase = Math.random() * 6;
  rig.t = 0;
  root.userData.rig = rig;
  root.traverse((c) => { if (c.isMesh) c.castShadow = true; });
  if (o.scale) root.scale.setScalar(o.scale);
  return root;
}

// Tools the player swings while gathering
export function makeTool(kind) {
  const b = new Builder(900, 0.03);
  b.box(0.06, 0.9, 0.06, 0x8a6a48, [0, -0.3, 0]);
  if (kind === 'axe') b.box(0.05, 0.28, 0.32, 0xb8bcc0, [0, 0.08, 0.14]);
  else if (kind === 'pick') b.box(0.05, 0.1, 0.8, 0x8a8f94, [0, 0.12, 0], [0.15, 0, 0]);
  else if (kind === 'rod') { b.box(0.03, 1.6, 0.03, 0x8a6a48, [0, 0.5, 0]); }
  else if (kind === 'basket') { b.cyl(0.2, 0.16, 0.22, 8, 0xc8a46a, [0, -0.7, 0.1]); }
  const o = b.toObject();
  o.position.set(0, -0.76, 0.05);
  o.rotation.x = Math.PI / 2;
  return o;
}

// state: 'idle' | 'walk' | 'swim' | 'sit' | 'chop' | 'wave' | 'jump' | 'talk' | 'cheer'
export function animatePerson(root, dt, speed, state = 'walk') {
  const r = root.userData.rig;
  if (!r) return;
  r.t += dt;
  const moving = speed > 0.2;
  r.phase += dt * (moving ? 2.2 + speed * 1.15 : 0);
  const s = Math.min(1, speed / 5);
  let sw = Math.sin(r.phase) * 0.75 * s;
  let lL = sw, lR = -sw, aL = -sw * 0.8, aR = sw * 0.8, aLz = 0.05, aRz = -0.05, bob = Math.abs(Math.sin(r.phase)) * 0.07 * s;
  const breathe = Math.sin(r.t * 2.2) * 0.015;

  if (state === 'swim') {
    const p = r.t * 5;
    aL = Math.sin(p) * 1.4 - 1.2; aR = Math.sin(p + Math.PI) * 1.4 - 1.2;
    lL = Math.sin(p * 1.5) * 0.4; lR = -lL; bob = 0;
  } else if (state === 'sit') {
    lL = lR = -1.4; aL = aR = -0.9; bob = 0;
  } else if (state === 'chop') {
    const p = (r.t * 3.2) % 1;
    aR = p < 0.55 ? -2.6 * (p / 0.55) : -2.6 + 3.4 * ((p - 0.55) / 0.45);
    aL = -0.4; bob = 0;
  } else if (state === 'wave') {
    aRz = -2.7 + Math.sin(r.t * 9) * 0.3; aR = 0;
  } else if (state === 'cheer') {
    aLz = 2.6 + Math.sin(r.t * 10) * 0.2; aRz = -2.6 - Math.sin(r.t * 10) * 0.2; aL = aR = 0;
    bob = Math.abs(Math.sin(r.t * 7)) * 0.25;
  } else if (state === 'jump') {
    lL = -0.5; lR = 0.3; aL = -2.2; aR = -2.2; aLz = 0.4; aRz = -0.4; bob = 0;
  } else if (state === 'talk') {
    aR = -0.5 + Math.sin(r.t * 4) * 0.25; aRz = -0.2;
  }
  const k = Math.min(1, dt * 14);
  r.legL.rotation.x += (lL - r.legL.rotation.x) * k;
  r.legR.rotation.x += (lR - r.legR.rotation.x) * k;
  r.armL.rotation.x += (aL - r.armL.rotation.x) * k;
  r.armR.rotation.x += (aR - r.armR.rotation.x) * k;
  r.armL.rotation.z += (aLz - r.armL.rotation.z) * k;
  r.armR.rotation.z += (aRz - r.armR.rotation.z) * k;
  r.body.position.y = bob;
  r.body.scale.y = 1 + breathe;
}

// ---------------------------------------------------------------------------
// Animals
// ---------------------------------------------------------------------------
function legs(root, b, pts, len, color, w = 0.12) {
  const out = [];
  for (const [x, y, z] of pts) {
    const lb = new Builder(5, 0.03);
    lb.box(w, len, w, color, [0, -len / 2, 0]);
    const p = new THREE.Group();
    p.position.set(x, y, z);
    p.add(lb.toObject());
    root.add(p);
    out.push(p);
  }
  return out;
}

const ANIMALS = {
  sheep(b) {
    b.ball(0.55, 0xf4f1ea, [0, 0.85, 0], [0.85, 0.75, 1.1], 1);
    for (let i = 0; i < 6; i++) b.ball(0.25, 0xfbf8f2, [(b.rng() - 0.5) * 0.6, 1.1, (b.rng() - 0.5) * 0.8], [1, 0.8, 1], 0);
    b.ball(0.22, 0x3a3530, [0, 1.0, 0.62], [0.85, 1, 1.2], 1);
    for (const s of [-1, 1]) b.box(0.18, 0.06, 0.1, 0x3a3530, [s * 0.2, 1.08, 0.58], [0, 0, s * 0.4]);
    for (const s of [-1, 1]) b.ball(0.03, 0xffffff, [s * 0.08, 1.06, 0.82], [1, 1, 1], 0);
    return { legs: [[-0.2, 0.5, 0.3], [0.2, 0.5, 0.3], [-0.2, 0.5, -0.3], [0.2, 0.5, -0.3]], len: 0.5, legColor: 0x3a3530 };
  },
  cow(b) {
    b.box(0.85, 0.75, 1.6, 0xf4f1ea, [0, 1.15, 0]);
    b.box(0.86, 0.4, 0.5, 0x2a2420, [0.01, 1.3, 0.2]);
    b.box(0.5, 0.3, 0.86, 0x2a2420, [0, 1.25, -0.4], [0, Math.PI / 2, 0]);
    b.box(0.5, 0.5, 0.6, 0xf4f1ea, [0, 1.35, 0.95]);
    b.box(0.42, 0.25, 0.2, 0xf0a8a0, [0, 1.2, 1.28]);
    for (const s of [-1, 1]) { b.cone(0.05, 0.25, 5, 0xe8e0d0, [s * 0.2, 1.68, 0.9], [0, 0, -s * 0.5]); b.ball(0.035, 0x1a1a1a, [s * 0.16, 1.45, 1.25], [1, 1, 1], 0); }
    b.box(0.05, 0.6, 0.05, 0x2a2420, [0, 1.15, -0.82], [0.3, 0, 0]);
    return { legs: [[-0.28, 0.78, 0.55], [0.28, 0.78, 0.55], [-0.28, 0.78, -0.55], [0.28, 0.78, -0.55]], len: 0.78, legColor: 0xe8e0d0, w: 0.16 };
  },
  chicken(b) {
    b.ball(0.22, 0xf8f6f0, [0, 0.38, 0], [0.9, 0.9, 1.1], 1);
    b.ball(0.13, 0xf8f6f0, [0, 0.6, 0.15], [1, 1, 1], 1);
    b.box(0.04, 0.1, 0.12, 0xd83a3a, [0, 0.74, 0.15]);
    b.cone(0.05, 0.1, 4, 0xf0b030, [0, 0.58, 0.3], [Math.PI / 2, 0, 0]);
    b.box(0.1, 0.18, 0.1, 0xf8f6f0, [0, 0.48, -0.24], [0.5, 0, 0]);
    return { legs: [[-0.07, 0.22, 0], [0.07, 0.22, 0]], len: 0.22, legColor: 0xf0b030, w: 0.04 };
  },
  duck(b) {
    b.ball(0.26, 0xf4f1ea, [0, 0.18, 0], [0.9, 0.7, 1.2], 1);
    b.ball(0.14, 0x2f7a4a, [0, 0.42, 0.22], [1, 1, 1], 1);
    b.box(0.12, 0.05, 0.16, 0xf0a030, [0, 0.4, 0.38]);
    b.box(0.16, 0.12, 0.12, 0xf4f1ea, [0, 0.26, -0.3], [0.5, 0, 0]);
    return { legs: [], len: 0, float: true };
  },
  deer(b) {
    b.ball(0.45, 0xa86a3a, [0, 1.25, 0], [0.75, 0.7, 1.35], 1);
    b.box(0.22, 0.6, 0.25, 0xa86a3a, [0, 1.6, 0.55], [-0.5, 0, 0]);
    b.ball(0.2, 0xa86a3a, [0, 1.92, 0.75], [0.8, 0.85, 1.3], 1);
    b.ball(0.05, 0x1a1a1a, [0, 1.88, 1.0], [1, 1, 1], 0);
    b.ball(0.1, 0xf4f1ea, [0, 1.35, -0.6], [1, 1, 1], 0);
    for (const s of [-1, 1]) {
      b.box(0.04, 0.45, 0.04, 0xd8c8a0, [s * 0.12, 2.2, 0.7], [0, 0, s * 0.35]);
      b.box(0.04, 0.22, 0.04, 0xd8c8a0, [s * 0.22, 2.32, 0.78], [0.5, 0, s * 0.9]);
    }
    return { legs: [[-0.18, 0.95, 0.4], [0.18, 0.95, 0.4], [-0.18, 0.95, -0.4], [0.18, 0.95, -0.4]], len: 0.95, legColor: 0x8a5a32, w: 0.09 };
  },
  goat(b) {
    b.ball(0.42, 0xe8e2d6, [0, 0.95, 0], [0.75, 0.75, 1.2], 1);
    b.ball(0.2, 0xe8e2d6, [0, 1.3, 0.55], [0.85, 1, 1.25], 1);
    for (const s of [-1, 1]) b.torus(0.12, 0.035, 8, 0x8a7a6a, [s * 0.1, 1.48, 0.45], [0, Math.PI / 2, 0]);
    b.ball(0.07, 0xd8d0c0, [0, 1.12, 0.72], [1, 1.6, 1], 0);
    return { legs: [[-0.16, 0.65, 0.3], [0.16, 0.65, 0.3], [-0.16, 0.65, -0.3], [0.16, 0.65, -0.3]], len: 0.65, legColor: 0x8a7a6a, w: 0.09 };
  },
  camel(b) {
    b.ball(0.6, 0xd8b07a, [0, 1.85, 0], [0.75, 0.6, 1.3], 1);
    b.ball(0.38, 0xd8b07a, [0, 2.3, -0.1], [1, 0.9, 1], 1);
    b.box(0.22, 0.9, 0.25, 0xd8b07a, [0, 2.2, 0.85], [-0.7, 0, 0]);
    b.ball(0.2, 0xd8b07a, [0, 2.6, 1.2], [0.8, 0.8, 1.4], 1);
    b.ball(0.04, 0x1a1a1a, [0.1, 2.68, 1.35], [1, 1, 1], 0);
    return { legs: [[-0.22, 1.45, 0.55], [0.22, 1.45, 0.55], [-0.22, 1.45, -0.55], [0.22, 1.45, -0.55]], len: 1.45, legColor: 0xc8a06a, w: 0.12 };
  },
  horse(b) {
    b.box(0.7, 0.8, 1.9, 0x8a5a32, [0, 1.55, 0]);
    b.box(0.35, 1.0, 0.45, 0x8a5a32, [0, 2.15, 0.95], [-0.5, 0, 0]);
    b.box(0.32, 0.36, 0.8, 0x8a5a32, [0, 2.55, 1.35], [0.2, 0, 0]);
    b.box(0.12, 0.8, 0.5, 0x3a2a1a, [0, 2.35, 0.8], [-0.5, 0, 0]);
    b.box(0.12, 0.9, 0.18, 0x3a2a1a, [0, 1.4, -1.05], [0.35, 0, 0]);
    for (const s of [-1, 1]) { b.ball(0.035, 0x1a1a1a, [s * 0.17, 2.65, 1.45], [1, 1, 1], 0); b.cone(0.06, 0.18, 4, 0x8a5a32, [s * 0.1, 2.85, 1.15]); }
    b.box(0.72, 0.12, 0.7, 0x6a3a2a, [0, 1.98, 0.1]);
    return { legs: [[-0.24, 1.15, 0.7], [0.24, 1.15, 0.7], [-0.24, 1.15, -0.7], [0.24, 1.15, -0.7]], len: 1.15, legColor: 0x7a4a2a, w: 0.15 };
  },
  fox(b) {
    b.ball(0.3, 0xe0782f, [0, 0.55, 0], [0.75, 0.7, 1.3], 1);
    b.ball(0.2, 0xe0782f, [0, 0.75, 0.42], [1, 0.9, 1.1], 1);
    b.cone(0.09, 0.22, 4, 0xe0782f, [0, 0.72, 0.65], [Math.PI / 2, 0, 0]);
    b.ball(0.08, 0xf4f1ea, [0, 0.66, 0.5], [1, 0.6, 1], 0);
    for (const s of [-1, 1]) b.cone(0.07, 0.18, 4, 0xe0782f, [s * 0.1, 0.95, 0.4]);
    b.ball(0.18, 0xe0782f, [0, 0.62, -0.55], [0.7, 0.7, 1.5], 1);
    b.ball(0.08, 0xf4f1ea, [0, 0.6, -0.8], [1, 1, 1], 0);
    return { legs: [[-0.1, 0.35, 0.2], [0.1, 0.35, 0.2], [-0.1, 0.35, -0.2], [0.1, 0.35, -0.2]], len: 0.35, legColor: 0x2a2420, w: 0.07 };
  },
  rabbit(b) {
    b.ball(0.2, 0xd8cfc4, [0, 0.25, 0], [0.9, 0.85, 1.15], 1);
    b.ball(0.13, 0xd8cfc4, [0, 0.42, 0.17], [1, 1, 1], 1);
    for (const s of [-1, 1]) b.ball(0.05, 0xd8cfc4, [s * 0.05, 0.62, 0.12], [0.8, 3, 0.6], 0);
    b.ball(0.07, 0xffffff, [0, 0.27, -0.22], [1, 1, 1], 0);
    return { legs: [], len: 0, hop: true };
  },
};

export function makeAnimal(kind, seed = 1) {
  const b = new Builder(seed, 0.05);
  const spec = ANIMALS[kind](b);
  const root = new THREE.Group();
  const body = new THREE.Group();
  body.add(b.toObject());
  root.add(body);
  const lg = legs(body, b, spec.legs, spec.len, spec.legColor, spec.w);
  root.userData.rig = { legs: lg, body, phase: Math.random() * 6, t: 0, float: !!spec.float, hop: !!spec.hop };
  root.traverse((c) => { if (c.isMesh) c.castShadow = true; });
  return root;
}

export function animateAnimal(root, dt, speed) {
  const r = root.userData.rig;
  r.t += dt;
  r.phase += dt * (speed > 0.05 ? 4 + speed * 2.4 : 0);
  const s = Math.min(1, speed / 2);
  r.legs.forEach((l, i) => { l.rotation.x = Math.sin(r.phase + (i % 2 === (i < 2 ? 0 : 1) ? 0 : Math.PI)) * 0.6 * s; });
  if (r.float) r.body.position.y = Math.sin(r.t * 2) * 0.03;
  else if (r.hop) r.body.position.y = speed > 0.05 ? Math.abs(Math.sin(r.phase * 0.8)) * 0.25 : 0;
  else r.body.position.y = Math.abs(Math.sin(r.phase)) * 0.03 * s;
}

// a small bird for flocks: body plus two flapping wings
export function makeBird(color = 0x3a3530) {
  const b = new Builder(3, 0.02);
  b.ball(0.14, color, [0, 0, 0], [0.8, 0.7, 1.6], 0);
  const root = new THREE.Group();
  root.add(b.toObject({ cast: false }));
  const wings = [];
  for (const s of [-1, 1]) {
    const wb = new Builder(4, 0.02);
    wb.box(0.55, 0.03, 0.22, color, [s * 0.28, 0, 0]);
    const p = new THREE.Group();
    p.add(wb.toObject({ cast: false }));
    root.add(p);
    wings.push(p);
  }
  root.userData.wings = wings;
  return root;
}

export { MAT };
