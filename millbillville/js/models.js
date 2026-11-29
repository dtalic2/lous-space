// Procedural models. Everything is built from boxes, cylinders, cones and balls,
// merged into single meshes with painted vertex colours (no model or texture files).
import * as THREE from 'three';
import { mulberry32 } from './noise.js';

// ---------------------------------------------------------------------------
// Shared materials
// ---------------------------------------------------------------------------
const windUniform = { value: 0 };
export const MAT = {
  body: new THREE.MeshLambertMaterial({ vertexColors: true }),
  glow: new THREE.MeshLambertMaterial({ vertexColors: true, emissive: new THREE.Color(0xffb35c), emissiveIntensity: 0 }),
  foliage: new THREE.MeshLambertMaterial({ vertexColors: true }),
  fire: new THREE.MeshBasicMaterial({ vertexColors: true }),
};
// leaves and grass sway in the wind
MAT.foliage.onBeforeCompile = (shader) => {
  shader.uniforms.uWind = windUniform;
  shader.vertexShader = 'uniform float uWind;\n' + shader.vertexShader.replace('#include <begin_vertex>', `
    #include <begin_vertex>
    #ifdef USE_INSTANCING
      float ph = instanceMatrix[3].x * 0.21 + instanceMatrix[3].z * 0.17;
    #else
      float ph = 0.0;
    #endif
    float sway = max(0.0, transformed.y - 0.4);
    transformed.x += sin(uWind * 1.6 + ph) * 0.035 * sway;
    transformed.z += cos(uWind * 1.3 + ph * 1.3) * 0.025 * sway;
  `);
};
export function setMaterialTime(t, night) {
  windUniform.value = t;
  MAT.glow.emissiveIntensity = night * 1.5;
}

// ---------------------------------------------------------------------------
// Builder: add parts in local space, then merge into one geometry
// ---------------------------------------------------------------------------
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler();
const _s = new THREE.Vector3(), _p = new THREE.Vector3(), _c = new THREE.Color();
const UP = new THREE.Vector3(0, 1, 0);

const geoCache = new Map();
function cached(key, make) {
  let g = geoCache.get(key);
  if (!g) { g = make(); geoCache.set(key, g.index ? g.toNonIndexed() : g); g = geoCache.get(key); }
  return g;
}
const boxGeo = () => cached('box', () => new THREE.BoxGeometry(1, 1, 1));
const cylGeo = (rt, rb, seg) => cached(`cyl${rt.toFixed(3)}_${rb.toFixed(3)}_${seg}`, () => new THREE.CylinderGeometry(rt, rb, 1, seg));
const coneGeo = (seg) => cached(`cone${seg}`, () => new THREE.ConeGeometry(1, 1, seg));
const ballGeo = (detail) => cached(`ball${detail}`, () => new THREE.IcosahedronGeometry(1, detail));
const torusGeo = (r, t, seg) => cached(`tor${r}_${t}_${seg}`, () => new THREE.TorusGeometry(r, t, 6, seg));
const prismGeo = () => cached('prism', () => {
  // triangle in the yz-plane (base on y=0 from z=-0.5..0.5, apex at y=1), extruded along x
  const v = [];
  const A = [-0.5, 0, -0.5], B = [-0.5, 0, 0.5], C = [-0.5, 1, 0];
  const D = [0.5, 0, -0.5], E = [0.5, 0, 0.5], F = [0.5, 1, 0];
  const tri = (a, b, c) => v.push(...a, ...b, ...c);
  tri(A, B, C); tri(D, F, E);            // ends
  tri(B, E, F); tri(B, F, C);            // front slope
  tri(A, C, F); tri(A, F, D);            // back slope
  tri(A, D, E); tri(A, E, B);            // bottom
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
  g.computeVertexNormals();
  return g;
});

// when true, balls/cones/cylinders use fewer faces (for far-away copies)
export const LOD = { low: false };

export class Builder {
  constructor(seed = 1, jitter = 0.06) {
    this.parts = { body: [], glow: [], fire: [] };
    this.rng = mulberry32(seed);
    this.jitter = jitter;
    this.stack = [new THREE.Matrix4()];
  }
  top() { return this.stack[this.stack.length - 1]; }
  push(x = 0, y = 0, z = 0, ry = 0, s = 1) {
    const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(UP, ry), new THREE.Vector3(s, s, s));
    this.stack.push(this.top().clone().multiply(m));
    return this;
  }
  pop() { this.stack.pop(); return this; }
  pick(arr) { return arr[Math.floor(this.rng() * arr.length)]; }

  add(geo, color, pos = [0, 0, 0], rot = [0, 0, 0], scale = [1, 1, 1], group = 'body', jit) {
    _e.set(rot[0], rot[1], rot[2]);
    _q.setFromEuler(_e);
    _m.compose(_p.set(pos[0], pos[1], pos[2]), _q, _s.set(scale[0], scale[1], scale[2]));
    _m.premultiply(this.top());
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', geo.attributes.position.clone());
    g.setAttribute('normal', geo.attributes.normal.clone());
    g.applyMatrix4(_m);
    const n = g.attributes.position.count;
    const col = new Float32Array(n * 3);
    _c.set(color);
    const J = jit ?? this.jitter;
    for (let i = 0; i < n; i += 3) {
      const k = 1 + (this.rng() - 0.5) * 2 * J;
      for (let v = 0; v < 3 && i + v < n; v++) {
        col[(i + v) * 3] = _c.r * k; col[(i + v) * 3 + 1] = _c.g * k; col[(i + v) * 3 + 2] = _c.b * k;
      }
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    this.parts[group].push(g);
    return this;
  }
  box(w, h, d, color, pos, rot, group) { return this.add(boxGeo(), color, pos, rot, [w, h, d], group); }
  cyl(rt, rb, h, seg, color, pos, rot, group) { return this.add(cylGeo(rt, rb, LOD.low ? Math.max(4, Math.ceil(seg / 2)) : seg), color, pos, rot, [1, h, 1], group); }
  cone(r, h, seg, color, pos, rot, group) { return this.add(coneGeo(LOD.low ? Math.max(4, Math.ceil(seg * 0.7)) : seg), color, pos, rot, [r, h, r], group); }
  ball(r, color, pos, scale = [1, 1, 1], detail = 1, group) { return this.add(ballGeo(LOD.low ? Math.max(0, detail - 1) : detail), color, pos, [0, 0, 0], [r * scale[0], r * scale[1], r * scale[2]], group); }
  prism(w, h, d, color, pos, rot, group) { return this.add(prismGeo(), color, pos, rot, [w, h, d], group); }
  torus(r, t, seg, color, pos, rot, group) { return this.add(torusGeo(r, t, seg), color, pos, rot, [1, 1, 1], group); }
  geo(g, color, pos, rot, scale, group) { return this.add(g.index ? g.toNonIndexed() : g, color, pos, rot, scale, group); }
  // add a ready-made geometry that already has its own colours
  raw(g, pos = [0, 0, 0], ry = 0, s = 1, group = 'body') {
    _q.setFromAxisAngle(UP, ry);
    _m.compose(_p.set(pos[0], pos[1], pos[2]), _q, _s.set(s, s, s)).premultiply(this.top());
    const c = new THREE.BufferGeometry();
    c.setAttribute('position', g.attributes.position.clone());
    c.setAttribute('normal', g.attributes.normal.clone());
    c.setAttribute('color', g.attributes.color.clone());
    c.applyMatrix4(_m);
    this.parts[group].push(c);
    return this;
  }

  build() {
    return { body: mergeGeos(this.parts.body), glow: mergeGeos(this.parts.glow), fire: mergeGeos(this.parts.fire) };
  }
  // a Group with one mesh per material that has content
  toObject({ cast = true, receive = true } = {}) {
    const g = this.build();
    const obj = new THREE.Group();
    if (g.body) { const m = new THREE.Mesh(g.body, MAT.body); m.castShadow = cast; m.receiveShadow = receive; obj.add(m); }
    if (g.glow) { const m = new THREE.Mesh(g.glow, MAT.glow); m.castShadow = cast; obj.add(m); }
    if (g.fire) { obj.add(new THREE.Mesh(g.fire, MAT.fire)); }
    return obj;
  }
}

export function mergeGeos(list) {
  if (!list.length) return null;
  let n = 0;
  for (const g of list) n += g.attributes.position.count;
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3);
  let o = 0;
  for (const g of list) {
    pos.set(g.attributes.position.array, o * 3);
    nor.set(g.attributes.normal.array, o * 3);
    col.set(g.attributes.color.array, o * 3);
    o += g.attributes.position.count;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  out.setAttribute('color', new THREE.BufferAttribute(col, 3));
  out.computeBoundingSphere();
  out.computeBoundingBox();
  return out;
}

// ---------------------------------------------------------------------------
// Nature
// ---------------------------------------------------------------------------
const BARK = 0x6b4a32;
const GREENS = [0x5f9e3e, 0x6eae45, 0x4f8a37, 0x7ab84e, 0x66a343];
const AUTUMN = [0xe07b2e, 0xf0a038, 0xd2582a, 0xe8c04a, 0xc9672f, 0xd99a3a];

function leafyTree(seed, palette, big = 1) {
  const b = new Builder(seed, 0.1);
  const r = b.rng;
  const th = 2.4 + r() * 0.8;
  b.cyl(0.2, 0.34, th, 6, BARK, [0, th / 2, 0]);
  b.cyl(0.07, 0.12, 1.5, 5, BARK, [0.45, th - 0.1, 0.1], [0.2, 0, -0.8]);
  b.cyl(0.07, 0.12, 1.3, 5, BARK, [-0.4, th - 0.2, -0.15], [-0.2, 0, 0.8]);
  const y = th + 1.2;
  const blobs = [[0, y + 0.5, 0, 1.8], [1.0, y, 0.35, 1.35], [-0.95, y + 0.1, -0.3, 1.4], [0.25, y + 1.3, -0.4, 1.25], [-0.3, y - 0.2, 0.95, 1.15], [0.4, y - 0.3, -0.9, 1.1]];
  for (const [x, yy, z, s] of blobs) b.ball(s * (0.85 + r() * 0.3) * big, b.pick(palette), [x * big, yy, z * big], [1, 0.85, 1], 1);
  return b.build().body;
}

export const NATURE = {
  oak: (s) => leafyTree(100 + s, GREENS),
  autumn: (s) => leafyTree(200 + s, AUTUMN),
  cypress(s) {
    const b = new Builder(300 + s, 0.1);
    b.cyl(0.13, 0.2, 1.4, 5, BARK, [0, 0.7, 0]);
    const g = [0x3d6b3a, 0x467a40, 0x355f33];
    b.ball(1.05, b.pick(g), [0, 4.0, 0], [1, 3.1, 1], 1);
    b.ball(0.85, b.pick(g), [0.25, 3.2, 0.2], [1, 2.3, 1], 1);
    b.ball(0.7, b.pick(g), [-0.2, 5.6, -0.1], [1, 2.0, 1], 1);
    return b.build().body;
  },
  pine(s) {
    const b = new Builder(400 + s, 0.08);
    b.cyl(0.18, 0.28, 2, 6, 0x5a3d2a, [0, 1, 0]);
    const c = [0x3f7a4c, 0x356c43, 0x4a8656];
    for (let i = 0; i < 4; i++) b.cone(2.3 - i * 0.5, 2.6, 7, b.pick(c), [0, 2.6 + i * 1.3, 0], [0, b.rng() * 3, 0]);
    return b.build().body;
  },
  snowpine(s) {
    const b = new Builder(500 + s, 0.06);
    b.cyl(0.18, 0.28, 2, 6, 0x5a3d2a, [0, 1, 0]);
    for (let i = 0; i < 4; i++) {
      const r = 2.3 - i * 0.5, y = 2.6 + i * 1.3;
      b.cone(r, 2.6, 7, 0x3b6e4a, [0, y, 0]);
      b.cone(r * 0.8, 1.2, 7, 0xf3f7fb, [0, y + 0.75, 0]);
    }
    return b.build().body;
  },
  palm(s) {
    const b = new Builder(600 + s, 0.08);
    let x = 0, y = 0;
    const lean = 0.08 + b.rng() * 0.12;
    for (let i = 0; i < 6; i++) {
      b.cyl(0.17, 0.22, 1.15, 6, i % 2 ? 0x8a6a48 : 0x7a5a3a, [x, y + 0.55, 0], [0, 0, -lean * i * 0.5]);
      x += lean * (i + 1) * 0.35; y += 1.1;
    }
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      b.push(x, y, 0, a);
      b.box(0.55, 0.06, 3.0, i % 2 ? 0x4f9a3f : 0x5aa848, [0, -0.35, 1.35], [0.45, 0, 0]);
      b.pop();
    }
    for (let i = 0; i < 3; i++) b.ball(0.2, 0x6a4a2a, [x + Math.cos(i * 2) * 0.3, y - 0.25, Math.sin(i * 2) * 0.3], [1, 1, 1], 0);
    return b.build().body;
  },
  umbrella(s) {
    const b = new Builder(700 + s, 0.09);
    b.cyl(0.18, 0.3, 5, 6, 0x7a5a3e, [0, 2.5, 0]);
    b.cyl(0.08, 0.14, 2.2, 5, 0x7a5a3e, [0.7, 4.6, 0], [0, 0, -0.9]);
    b.cyl(0.08, 0.14, 2.2, 5, 0x7a5a3e, [-0.7, 4.7, 0.2], [0.1, 0, 0.9]);
    const g = [0x6a9b44, 0x5d8f3c, 0x78a84c];
    b.ball(3.1, b.pick(g), [0, 5.7, 0], [1, 0.36, 1], 1);
    b.ball(2.0, b.pick(g), [1.4, 5.6, 0.6], [1, 0.4, 1], 1);
    b.ball(1.9, b.pick(g), [-1.3, 5.8, -0.5], [1, 0.4, 1], 1);
    return b.build().body;
  },
  bush(s) {
    const b = new Builder(800 + s, 0.1);
    for (let i = 0; i < 3; i++) b.ball(0.7 + b.rng() * 0.35, b.pick(GREENS), [(b.rng() - 0.5) * 1.2, 0.55, (b.rng() - 0.5) * 1.2], [1, 0.8, 1], 1);
    return b.build().body;
  },
  berry(s) {
    const b = new Builder(900 + s, 0.1);
    for (let i = 0; i < 3; i++) b.ball(0.65 + b.rng() * 0.3, b.pick([0x4f8a37, 0x5f9e3e]), [(b.rng() - 0.5) * 1.1, 0.55, (b.rng() - 0.5) * 1.1], [1, 0.8, 1], 1);
    for (let i = 0; i < 14; i++) {
      const a = b.rng() * Math.PI * 2, h = 0.3 + b.rng() * 0.7;
      b.ball(0.11, i % 3 ? 0xd2334a : 0x7d3a9a, [Math.cos(a) * 0.95, h, Math.sin(a) * 0.95], [1, 1, 1], 0);
    }
    return b.build().body;
  },
  rock(s) {
    const g = new THREE.IcosahedronGeometry(1, s % 2);
    const pos = g.attributes.position;
    const r = mulberry32(1000 + s);
    const bump = new Map();
    for (let i = 0; i < pos.count; i++) {
      const key = `${pos.getX(i).toFixed(3)},${pos.getY(i).toFixed(3)},${pos.getZ(i).toFixed(3)}`;
      if (!bump.has(key)) bump.set(key, 0.78 + r() * 0.4);
      const k = bump.get(key);
      pos.setXYZ(i, pos.getX(i) * k, pos.getY(i) * k * 0.72, pos.getZ(i) * k);
    }
    g.computeVertexNormals();
    const b = new Builder(1100 + s, 0.09);
    b.geo(g, [0x9a948b, 0x8a857e, 0xa8a196, 0x938a80][s % 4], [0, 0.35, 0]);
    return b.build().body;
  },
  cactus(s) {
    const b = new Builder(1200 + s, 0.06);
    const g = 0x5f9a48;
    b.cyl(0.35, 0.4, 3.2, 8, g, [0, 1.6, 0]);
    b.ball(0.35, g, [0, 3.2, 0], [1, 0.8, 1], 1);
    const arms = s % 2 ? [-1, 1] : [1];
    for (const side of arms) {
      const h = 1.3 + b.rng() * 0.8;
      b.cyl(0.2, 0.2, 0.8, 6, g, [side * 0.6, h, 0], [0, 0, Math.PI / 2]);
      b.cyl(0.2, 0.22, 1.2, 6, g, [side * 0.95, h + 0.55, 0]);
      b.ball(0.2, g, [side * 0.95, h + 1.15, 0], [1, 0.8, 1], 0);
    }
    if (s % 3 === 0) b.ball(0.12, 0xf06a8a, [0, 3.5, 0], [1, 1, 1], 0);
    return b.build().body;
  },
  flowers(s) {
    const b = new Builder(1300 + s, 0.12);
    const sets = [[0xd8343a, 0xe8483f], [0x8a5cc8, 0x9a6ad8], [0xf2c53a, 0xf7d65a], [0xf4f0e8, 0xffffff], [0xe86aa0, 0xf08cb8]];
    const cols = sets[s % sets.length];
    b.ball(0.35, 0x5d9a3c, [0, 0.15, 0], [1.3, 0.5, 1.3], 0);
    const lav = s % sets.length === 1;
    for (let i = 0; i < 7; i++) {
      const a = b.rng() * Math.PI * 2, d = b.rng() * 0.45;
      const h = 0.35 + b.rng() * 0.3;
      b.box(0.03, h, 0.03, 0x4f8a37, [Math.cos(a) * d, h / 2, Math.sin(a) * d]);
      b.ball(lav ? 0.07 : 0.11, b.pick(cols), [Math.cos(a) * d, h + 0.04, Math.sin(a) * d], lav ? [1, 2.6, 1] : [1, 0.7, 1], 0);
    }
    return b.build().body;
  },
  grass(s) {
    const b = new Builder(1400 + s, 0.15);
    for (let i = 0; i < 5; i++) {
      const a = b.rng() * Math.PI * 2, d = b.rng() * 0.25;
      b.cone(0.07, 0.6 + b.rng() * 0.4, 3, 0xffffff, [Math.cos(a) * d, 0.35, Math.sin(a) * d], [(b.rng() - 0.5) * 0.5, 0, (b.rng() - 0.5) * 0.5]);
    }
    return b.build().body;
  },
  reeds(s) {
    const b = new Builder(1500 + s, 0.1);
    for (let i = 0; i < 6; i++) {
      const x = (b.rng() - 0.5) * 0.8, z = (b.rng() - 0.5) * 0.8, h = 1.2 + b.rng() * 0.7;
      b.box(0.05, h, 0.05, 0x6f9a3a, [x, h / 2, z], [(b.rng() - 0.5) * 0.2, 0, (b.rng() - 0.5) * 0.2]);
      if (i % 2 === 0) b.ball(0.07, 0x6a4428, [x, h, z], [1, 2.4, 1], 0);
    }
    return b.build().body;
  },
  mushroom(s) {
    const b = new Builder(1600 + s, 0.06);
    const n = 1 + (s % 3);
    for (let i = 0; i < n; i++) {
      const x = (b.rng() - 0.5) * 0.6, z = (b.rng() - 0.5) * 0.6, sc = 0.7 + b.rng() * 0.6;
      b.cyl(0.07 * sc, 0.09 * sc, 0.3 * sc, 6, 0xf1e6cf, [x, 0.15 * sc, z]);
      b.ball(0.24 * sc, s % 2 ? 0xd2433a : 0xc98a4a, [x, 0.32 * sc, z], [1, 0.55, 1], 1);
      if (s % 2) for (let k = 0; k < 3; k++) b.ball(0.035 * sc, 0xffffff, [x + Math.cos(k * 2.1) * 0.13 * sc, 0.4 * sc, z + Math.sin(k * 2.1) * 0.13 * sc], [1, 0.6, 1], 0);
    }
    return b.build().body;
  },
  stump() {
    const b = new Builder(1700, 0.08);
    b.cyl(0.3, 0.38, 0.5, 7, BARK, [0, 0.25, 0]);
    b.cyl(0.29, 0.29, 0.02, 7, 0xd9b98a, [0, 0.51, 0]);
    return b.build().body;
  },
};

// how many shape variants of each nature model to make
export const NATURE_VARIANTS = { oak: 3, autumn: 3, cypress: 2, pine: 2, snowpine: 2, palm: 2, umbrella: 2, bush: 2, berry: 1, rock: 4, cactus: 3, flowers: 5, grass: 2, reeds: 1, mushroom: 3 };

// ---------------------------------------------------------------------------
// Village architecture
// ---------------------------------------------------------------------------
export const STYLES = {
  timber: { walls: [0xf3e6c8, 0xefdcb8, 0xf6ead2, 0xf0d9b0], roofs: [0xc8553d, 0x2f6f73, 0x3d5a80, 0xb8643a, 0x2c5d63, 0xa84a3a], base: 0xa59f94, door: 0x6b4226, frame: 0x5a3b28, roof: 'gable', flowerbox: true, timber: 0x5a3b28 },
  coastal: { walls: [0xf7f4ee, 0xcfe4ec, 0xf4dea0, 0xf2c7b8, 0xd9ecd9], roofs: [0x2a7f8a, 0x2b4b6f, 0xb5473a, 0x3b8f7a], base: 0x9c9488, door: 0x2b5d73, frame: 0xffffff, roof: 'gable', shutters: [0x3f7fa6, 0x2f8a6f, 0xd06a4a, 0x2b4b6f] },
  stone: { walls: [0x9c968c, 0x8d877d, 0xa8a296], roofs: [0x4a5363, 0x3e4f5a, 0x5a4a44, 0x46525e], base: 0x6f6a64, door: 0x5a3a24, frame: 0x4a4038, roof: 'gable', steep: true, stones: 0x7d776f },
  log: { walls: [0x8a5a36, 0x7a4e2e, 0x94643c], roofs: [0xf4f7fa], base: 0x7d7872, door: 0x5a3420, frame: 0x4a2e1c, roof: 'snow', under: 0x5a3a24 },
  adobe: { walls: [0xe6bd8c, 0xdba574, 0xf0d3a8, 0xe8b48a], roofs: [0xe6bd8c], base: 0xc99a6a, door: 0x7a4a2a, frame: 0x8a5a3a, roof: 'flat', domes: [0xf2ece0, 0x3f8fb3, 0xd9774a], awnings: [[0xd94b3d, 0xf4e3c4], [0x2f7fa8, 0xf4e3c4], [0x3f9a5a, 0xf4e3c4], [0xe0a030, 0xf4e3c4]] },
  thatch: { walls: [0xe0c99c, 0xd8bf90, 0xead6ac], roofs: [0xb98b46, 0xa97c3c, 0xc49a52], base: 0x8c8170, door: 0x6b4a2a, frame: 0x6b4a2a, roof: 'cone', round: true },
  // the player's own buildings in later eras
  brick: { walls: [0xa9553f, 0xb5604a, 0x9a4a38], roofs: [0x3e4652, 0x4a3f3a], base: 0x6f6a64, door: 0x3a2a22, frame: 0xe8e0d0, roof: 'gable' },
  modern: { walls: [0xf4f4f0, 0xe8ecef, 0xdfe7ea], roofs: [0x5a6570], base: 0x9aa3a8, door: 0x3a4a5a, frame: 0x5a6570, roof: 'flat' },
};

export function windowPane(b, x, y, z, ry, S, w = 0.9, h = 1.1) {
  b.push(x, y, z, ry);
  b.box(w + 0.22, h + 0.22, 0.1, S.frame, [0, 0, 0]);
  b.box(w, h, 0.12, 0x34445f, [0, 0, 0.02], [0, 0, 0], 'glow');
  b.box(0.07, h, 0.15, S.frame, [0, 0, 0.03]);
  b.box(w, 0.07, 0.15, S.frame, [0, 0.05, 0.03]);
  if (S.shutters) {
    const c = b.pick(S.shutters);
    b.box(0.42, h + 0.1, 0.07, c, [-(w / 2 + 0.33), 0, 0.03]);
    b.box(0.42, h + 0.1, 0.07, c, [w / 2 + 0.33, 0, 0.03]);
  }
  if (S.flowerbox && b.rng() < 0.6) {
    b.box(w + 0.25, 0.22, 0.3, 0x7a4a2a, [0, -h / 2 - 0.2, 0.16]);
    for (let i = 0; i < 4; i++) b.ball(0.12, b.pick([0xd8343a, 0xe86aa0, 0xf2c53a, 0xf4f0e8]), [(i - 1.5) * 0.25, -h / 2 - 0.02, 0.2], [1, 0.8, 1], 0);
  }
  b.pop();
}

export function doorway(b, x, base, z, S, ry = 0) {
  b.push(x, base, z, ry);
  b.box(1.35, 2.3, 0.1, S.frame, [0, 1.15, 0.0]);
  b.box(1.05, 2.05, 0.14, S.door, [0, 1.03, 0.03]);
  b.box(0.9, 0.06, 0.16, S.frame, [0, 1.4, 0.05]);
  b.ball(0.06, 0xd8b45a, [0.33, 1.0, 0.13], [1, 1, 1], 0);
  b.box(1.7, 0.2, 0.8, 0xa49e94, [0, -0.08, 0.42]);
  b.pop();
}

// gable roof with the ridge along x; returns ridge height
export function gableRoof(b, w, d, top, roofC, wallC, { steep = false, snow = false, under = 0x5a3a24 } = {}) {
  const ov = 0.45, th = 0.24;
  const rh = (d / 2) * (steep ? 1.05 : 0.72);
  const len0 = Math.hypot(rh, d / 2);
  const phi = Math.atan2(rh, d / 2);
  const sin = Math.sin(phi), cos = Math.cos(phi);
  b.prism(w, rh, d, wallC, [0, top, 0]);
  for (const side of [1, -1]) {
    const L = len0 + ov;
    const cx = 0, cy = top + rh - sin * L / 2 + cos * th / 2, cz = side * (cos * L / 2 + sin * th / 2);
    if (snow) {
      b.box(w + 2 * ov, th, L, under, [cx, cy, cz], [side * phi, 0, 0]);
      b.box(w + 2 * ov - 0.1, th * 1.4, L - 0.15, roofC, [cx, cy + cos * th, cz + side * sin * th], [side * phi, 0, 0]);
    } else {
      b.box(w + 2 * ov, th, L, roofC, [cx, cy, cz], [side * phi, 0, 0]);
    }
  }
  _c.set(roofC).multiplyScalar(0.75);
  b.box(w + 2 * ov + 0.1, 0.24, 0.34, snow ? 0xe9eef5 : _c.getHex(), [0, top + rh + 0.1, 0]);
  return top + rh;
}

function pyramidRoof(b, w, d, top, color, h) {
  b.cone(Math.hypot(w, d) / 2 + 0.6, h, 4, color, [0, top + h / 2, 0], [0, Math.PI / 4, 0]);
}

function chimney(b, x, z, y, color) {
  b.box(0.7, 1.8, 0.7, color, [x, y + 0.9, z]);
  b.box(0.85, 0.2, 0.85, 0x5f5a55, [x, y + 1.85, z]);
  return [x, y + 2.0, z];
}

// A house in one of the village styles. Front door faces +z.
// Returns { chimney, w, d } in local coordinates.
export function house(b, style, o = {}) {
  const S = STYLES[style];
  const r = b.rng;
  const wall = o.wall ?? b.pick(S.walls);
  const roofC = o.roof ?? b.pick(S.roofs);
  if (S.round) return roundHut(b, S, wall, roofC, o);
  const w = o.w ?? 5 + Math.floor(r() * 3);
  const d = o.d ?? 5 + Math.floor(r() * 2);
  const floors = o.floors ?? (r() < 0.4 ? 2 : 1);
  const fh = 2.7, base = 0.5;
  const H = floors * fh;
  let smoke = null, jetty = 0;
  const wOff = style === 'log' ? 0.16 : 0.06;

  b.box(w + 0.35, base + 1.5, d + 0.35, S.base, [0, base / 2 - 0.75, 0]);

  if (style === 'log') {
    b.box(w - 0.3, H, d - 0.3, wall, [0, base + H / 2, 0]);
    for (let y = base + 0.2, k = 0; y < base + H; y += 0.42, k++) {
      const c = k % 2 ? 0x8a5a36 : 0x7a4e2e;
      b.cyl(0.22, 0.22, w + 0.5, 6, c, [0, y, d / 2 - 0.15], [0, 0, Math.PI / 2]);
      b.cyl(0.22, 0.22, w + 0.5, 6, c, [0, y, -d / 2 + 0.15], [0, 0, Math.PI / 2]);
      b.cyl(0.22, 0.22, d + 0.5, 6, c, [w / 2 - 0.15, y + 0.21, 0], [Math.PI / 2, 0, 0]);
      b.cyl(0.22, 0.22, d + 0.5, 6, c, [-w / 2 + 0.15, y + 0.21, 0], [Math.PI / 2, 0, 0]);
    }
  } else if (style === 'timber' && floors === 2 && r() < 0.6) {
    // stone ground floor, timber upper floor that juts out a little
    b.box(w, fh, d, 0xb8b0a2, [0, base + fh / 2, 0]);
    b.box(w + 0.2, fh, d + 0.2, wall, [0, base + fh * 1.5, 0]);
    jetty = 0.1;
  } else {
    b.box(w, H, d, wall, [0, base + H / 2, 0]);
  }

  if (S.timber) {
    const t = S.timber;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box(0.22, H, 0.22, t, [sx * w / 2, base + H / 2, sz * d / 2]);
    for (let f = 0; f <= floors; f++) {
      b.box(w + 0.1, 0.2, 0.12, t, [0, base + f * fh, d / 2 + 0.04]);
      b.box(w + 0.1, 0.2, 0.12, t, [0, base + f * fh, -d / 2 - 0.04]);
      b.box(0.12, 0.2, d + 0.1, t, [w / 2 + 0.04, base + f * fh, 0]);
      b.box(0.12, 0.2, d + 0.1, t, [-w / 2 - 0.04, base + f * fh, 0]);
    }
    if (floors === 2) {
      for (const sx of [-1, 1]) b.box(0.14, Math.hypot(1.6, fh) * 0.9, 0.12, t, [sx * (w / 2 - 0.75), base + fh * 1.5, d / 2 + 0.16], [0, 0, sx * 0.5]);
    }
  }
  if (S.stones) {
    for (let i = 0; i < 18; i++) {
      const face = Math.floor(r() * 4);
      const u = (r() - 0.5) * 0.85, v = base + 0.3 + r() * (H - 0.6);
      const sw = 0.4 + r() * 0.5, sh = 0.25 + r() * 0.2;
      if (face === 0) b.box(sw, sh, 0.1, S.stones, [u * w, v, d / 2 + 0.04]);
      else if (face === 1) b.box(sw, sh, 0.1, S.stones, [u * w, v, -d / 2 - 0.04]);
      else if (face === 2) b.box(0.1, sh, sw, S.stones, [w / 2 + 0.04, v, u * d]);
      else b.box(0.1, sh, sw, S.stones, [-w / 2 - 0.04, v, u * d]);
    }
  }

  const top = base + H;
  if (S.roof === 'flat') {
    b.box(w + 0.15, 0.3, d + 0.15, S.base, [0, top + 0.15, 0]);
    for (const sz of [-1, 1]) b.box(w + 0.15, 0.55, 0.25, wall, [0, top + 0.5, sz * (d / 2)]);
    for (const sx of [-1, 1]) b.box(0.25, 0.55, d + 0.15, wall, [sx * (w / 2), top + 0.5, 0]);
    if (style === 'adobe') {
      for (let i = 0; i < Math.floor(w / 1.2); i++) b.cyl(0.1, 0.1, 0.7, 5, 0x6a4a30, [-w / 2 + 0.7 + i * 1.2, top - 0.25, d / 2 + 0.2], [Math.PI / 2, 0, 0]);
      if (r() < 0.35) b.ball(Math.min(w, d) * 0.3, b.pick(S.domes), [0, top + 0.3, 0], [1, 0.9, 1], 1);
      const aw = b.pick(S.awnings);
      for (let i = 0; i < 5; i++) b.box(0.42, 0.06, 1.3, aw[i % 2], [(i - 2) * 0.42, base + 2.65, d / 2 + 0.6], [0.35, 0, 0]);
    }
    if (style === 'modern') b.box(w * 0.4, 0.5, d * 0.4, 0x9aa3a8, [w * 0.15, top + 0.55, -d * 0.1]);
  } else {
    const ridgeAlongZ = o.gableFront ?? (floors === 2 && w <= 5 && r() < 0.7);
    if (ridgeAlongZ) b.push(0, 0, 0, Math.PI / 2);
    const rw = ridgeAlongZ ? d : w, rd = ridgeAlongZ ? w : d;
    const ridge = gableRoof(b, rw, rd, top, roofC, wall, { steep: S.steep, snow: S.roof === 'snow', under: S.under });
    if (ridgeAlongZ) b.pop();
    if (r() < 0.75 || style === 'log') {
      const cx = (r() < 0.5 ? -1 : 1) * (w / 2 - 1), cz = -d / 4;
      smoke = chimney(b, cx, cz, top + (ridge - top) * 0.35, style === 'log' || style === 'stone' ? 0x7d776f : 0xa86048);
    }
  }

  // door and windows
  const doorX = w > 5 ? (r() < 0.5 ? -1 : 1) * (w / 2 - 1.4) : 0;
  doorway(b, doorX, base, d / 2 + (style === 'log' ? 0.12 : 0.02), S);
  const wy = base + 1.55;
  for (let f = 0; f < floors; f++) {
    const y = wy + f * fh;
    const off = wOff + (f > 0 ? jetty : 0);
    const xs = [];
    for (let x = -w / 2 + 1.2; x <= w / 2 - 1.1; x += 1.9) xs.push(x);
    for (const x of xs) {
      if (f === 0 && Math.abs(x - doorX) < 1.3) continue;
      windowPane(b, x, y, d / 2 + off, 0, S);
      if (r() < 0.6) windowPane(b, x, y, -d / 2 - off, Math.PI, S);
    }
    windowPane(b, w / 2 + off, y, 0, Math.PI / 2, S);
    windowPane(b, -w / 2 - off, y, 0, -Math.PI / 2, S);
  }
  if (style === 'coastal' && floors === 2) {
    // a little balcony
    b.box(w * 0.6, 0.15, 1.0, 0xf2ece0, [0, base + fh + 0.1, d / 2 + 0.5]);
    for (let i = 0; i <= 6; i++) b.box(0.07, 0.8, 0.07, 0xf2ece0, [-w * 0.3 + (i / 6) * w * 0.6, base + fh + 0.55, d / 2 + 0.95]);
    b.box(w * 0.6, 0.08, 0.08, 0xf2ece0, [0, base + fh + 0.95, d / 2 + 0.95]);
  }
  return { chimney: smoke, w, d };
}

function roundHut(b, S, wall, roofC, o) {
  const r = (o.w ?? 5 + Math.floor(b.rng() * 2)) / 2;
  const H = 2.6, base = 0.4;
  b.cyl(r + 0.25, r + 0.35, base + 1.2, 12, S.base, [0, base / 2 - 0.6, 0]);
  b.cyl(r, r, H, 12, wall, [0, base + H / 2, 0]);
  // timber bands
  b.cyl(r + 0.05, r + 0.05, 0.18, 12, S.frame, [0, base + 0.1, 0]);
  b.cyl(r + 0.05, r + 0.05, 0.18, 12, S.frame, [0, base + H - 0.05, 0]);
  const rh = r * 1.5;
  b.cone(r + 0.9, rh, 12, roofC, [0, base + H + rh / 2 - 0.2, 0]);
  b.cone(r + 0.95, 0.4, 12, 0x8a6a34, [0, base + H - 0.1, 0]);
  b.ball(0.35, 0x6a8a3a, [0.4, base + H + rh * 0.45, 0.5], [1.6, 0.5, 1.2], 0);
  b.cyl(0.18, 0.25, 0.6, 6, 0x8a6a34, [0, base + H + rh - 0.1, 0]);
  doorway(b, 0, base, r - 0.05, S);
  for (const a of [1.2, -1.2, 2.4, -2.4]) {
    const wx = Math.sin(a) * (r + 0.02), wz = Math.cos(a) * (r + 0.02);
    b.push(wx, base + 1.6, wz, a);
    b.cyl(0.45, 0.45, 0.12, 10, S.frame, [0, 0, 0], [Math.PI / 2, 0, 0]);
    b.cyl(0.36, 0.36, 0.16, 10, 0x34445f, [0, 0, 0.02], [Math.PI / 2, 0, 0], 'glow');
    b.pop();
  }
  return { chimney: null, w: r * 2, d: r * 2 };
}

// ---------------------------------------------------------------------------
// Props
// ---------------------------------------------------------------------------
export const PROPS = {
  lamp(b) {
    b.cyl(0.08, 0.12, 3.2, 6, 0x3a3530, [0, 1.6, 0]);
    b.box(0.8, 0.08, 0.08, 0x3a3530, [0.3, 3.1, 0]);
    b.box(0.35, 0.45, 0.35, 0x3a3530, [0.6, 2.85, 0]);
    b.box(0.26, 0.34, 0.26, 0xfff0c0, [0.6, 2.85, 0], [0, 0, 0], 'glow');
    b.cone(0.3, 0.25, 4, 0x3a3530, [0.6, 3.2, 0], [0, Math.PI / 4, 0]);
  },
  well(b) {
    b.cyl(1.1, 1.2, 0.9, 10, 0x9d978c, [0, 0.45, 0]);
    b.cyl(0.9, 0.9, 0.05, 10, 0x2a6f8a, [0, 0.85, 0]);
    for (const s of [-1, 1]) b.box(0.15, 2.2, 0.15, 0x5a3b28, [s * 0.95, 1.6, 0]);
    b.box(2.2, 0.12, 0.12, 0x5a3b28, [0, 2.4, 0]);
    b.prism(2.6, 0.9, 1.8, 0xc8553d, [0, 2.55, 0]);
    b.box(0.3, 0.3, 0.3, 0x7a5a3a, [0.2, 1.6, 0]);
  },
  fountain(b) {
    b.cyl(2.2, 2.4, 0.7, 14, 0xb8b0a2, [0, 0.35, 0]);
    b.cyl(1.95, 1.95, 0.05, 14, 0x5fc4d8, [0, 0.66, 0]);
    b.cyl(0.35, 0.45, 1.8, 8, 0xb8b0a2, [0, 1.2, 0]);
    b.cyl(0.9, 0.6, 0.3, 10, 0xb8b0a2, [0, 2.1, 0]);
    b.ball(0.25, 0x5fc4d8, [0, 2.4, 0], [1, 1.5, 1], 1);
  },
  barrel(b, x = 0, z = 0) {
    b.cyl(0.38, 0.33, 0.9, 8, 0x8a5a36, [x, 0.45, z]);
    b.cyl(0.4, 0.4, 0.07, 8, 0x4a4038, [x, 0.25, z]);
    b.cyl(0.4, 0.4, 0.07, 8, 0x4a4038, [x, 0.68, z]);
  },
  crate(b, x = 0, z = 0, y = 0) {
    b.box(0.8, 0.8, 0.8, 0xa07a4a, [x, y + 0.4, z]);
    b.box(0.84, 0.1, 0.84, 0x7a5a36, [x, y + 0.4, z]);
  },
  hay(b, x = 0, z = 0) {
    b.cyl(0.9, 1.0, 1.0, 10, 0xe3c45a, [x, 0.5, z]);
    b.cone(0.95, 0.8, 10, 0xd8b84e, [x, 1.4, z]);
  },
  cart(b) {
    b.box(1.6, 0.5, 2.4, 0x8a5a36, [0, 0.85, 0]);
    b.box(1.7, 0.4, 0.1, 0x7a4e2e, [0, 1.25, 1.15]);
    b.box(1.7, 0.4, 0.1, 0x7a4e2e, [0, 1.25, -1.15]);
    for (const s of [-1, 1]) {
      b.cyl(0.55, 0.55, 0.12, 10, 0x5a3b28, [s * 0.9, 0.55, 0.3], [0, 0, Math.PI / 2]);
      b.cyl(0.15, 0.15, 0.16, 6, 0x3a3530, [s * 0.92, 0.55, 0.3], [0, 0, Math.PI / 2]);
    }
    b.box(0.08, 0.08, 1.8, 0x5a3b28, [0.4, 0.7, 2.0]);
    b.box(0.08, 0.08, 1.8, 0x5a3b28, [-0.4, 0.7, 2.0]);
    for (let i = 0; i < 6; i++) b.ball(0.2, b.pick([0xe07b2e, 0xd2433a, 0xf2c53a, 0x6aae45]), [(b.rng() - 0.5) * 1.1, 1.2, (b.rng() - 0.5) * 1.8], [1, 1, 1], 0);
  },
  bench(b) {
    b.box(1.8, 0.1, 0.5, 0x8a5a36, [0, 0.5, 0]);
    b.box(1.8, 0.4, 0.08, 0x8a5a36, [0, 0.8, -0.22]);
    for (const s of [-1, 1]) b.box(0.1, 0.5, 0.45, 0x3a3530, [s * 0.75, 0.25, 0]);
  },
  fence(b, len, color = 0x8a6a48) {
    const n = Math.max(1, Math.round(len / 2));
    for (let i = 0; i <= n; i++) b.box(0.15, 1.1, 0.15, color, [-len / 2 + (i / n) * len, 0.55, 0]);
    b.box(len, 0.1, 0.07, color, [0, 0.8, 0]);
    b.box(len, 0.1, 0.07, color, [0, 0.45, 0]);
  },
  stall(b, colors) {
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box(0.12, 2.4, 0.12, 0x6a4a30, [sx * 1.3, 1.2, sz * 0.9]);
    b.box(2.6, 0.12, 1.4, 0x8a5a36, [0, 0.9, 0.2]);
    b.box(2.6, 0.8, 0.1, 0x7a4e2e, [0, 0.5, 0.85]);
    for (let i = 0; i < 6; i++) b.box(0.48, 0.06, 2.2, colors[i % 2], [(i - 2.5) * 0.46, 2.45, 0.1], [0.22, 0, 0]);
    for (let i = 0; i < 8; i++) b.ball(0.15, b.pick([0xe07b2e, 0xd2433a, 0xf2c53a, 0x6aae45, 0x8a5cc8]), [(b.rng() - 0.5) * 2.2, 1.05, (b.rng() - 0.3) * 0.8], [1, 1, 1], 0);
  },
  flowerbed(b, w = 2.4, d = 1) {
    b.box(w, 0.3, d, 0x7a5a3a, [0, 0.15, 0]);
    for (let i = 0; i < 9; i++) b.ball(0.16, b.pick([0xd8343a, 0xe86aa0, 0xf2c53a, 0xf4f0e8, 0x8a5cc8]), [(b.rng() - 0.5) * (w - 0.3), 0.42, (b.rng() - 0.5) * (d - 0.2)], [1, 0.8, 1], 0);
  },
  campfire(b) {
    for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; b.ball(0.22, 0x7d776f, [Math.cos(a) * 0.75, 0.12, Math.sin(a) * 0.75], [1, 0.7, 1], 0); }
    for (let i = 0; i < 3; i++) b.cyl(0.09, 0.09, 1.1, 5, 0x5a3b28, [0, 0.2, 0], [Math.PI / 2, i, 0.3]);
    b.cone(0.38, 0.9, 6, 0xff9a2a, [0, 0.6, 0], [0, 0, 0], 'fire');
    b.cone(0.22, 0.6, 6, 0xffe07a, [0, 0.55, 0], [0, 1, 0], 'fire');
  },
  woodpile(b) {
    for (let y = 0; y < 3; y++) for (let i = 0; i < 4 - y; i++) b.cyl(0.2, 0.2, 1.6, 6, i % 2 ? 0x8a5a36 : 0x7a4e2e, [(i - (3 - y) / 2) * 0.42, 0.2 + y * 0.36, 0], [Math.PI / 2, 0, 0]);
  },
  boat(b, color = 0x2f6f8a) {
    b.box(1.3, 0.5, 3.4, color, [0, 0.35, 0]);
    b.prism(1.3, 0.9, 0.5, color, [0, 0.1, 1.95], [Math.PI / 2, 0, 0]);
    b.box(1.1, 0.1, 3.2, 0x8a6a48, [0, 0.55, 0]);
    b.box(1.2, 0.08, 0.3, 0x7a5a3a, [0, 0.62, 0.3]);
    b.box(1.4, 0.12, 3.5, 0xf2ece0, [0, 0.62, 0]);
  },
  dock(b, len, wide = 3) {
    b.box(wide, 0.22, len, 0x9a7a52, [0, 1.0, len / 2]);
    for (let i = 0; i < len / 0.5; i++) b.box(wide + 0.05, 0.05, 0.06, 0x6a5038, [0, 1.12, i * 0.5]);
    for (let z = 0; z <= len; z += 3) for (const s of [-1, 1]) b.cyl(0.14, 0.16, 4.0, 6, 0x6a5038, [s * (wide / 2 - 0.1), -0.9, z]);
  },
  tent(b, color) {
    b.cone(2.2, 2.6, 6, color, [0, 1.3, 0]);
    b.cyl(0.05, 0.05, 3.2, 4, 0x5a3b28, [0, 1.6, 0]);
    b.box(0.9, 1.2, 0.1, 0x3a2a22, [0, 0.6, 1.5], [0.35, 0, 0]);
  },
  pumpkin(b, x = 0, z = 0, s = 1) {
    for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; b.ball(0.32 * s, 0xe07b2e, [x + Math.cos(a) * 0.18 * s, 0.32 * s, z + Math.sin(a) * 0.18 * s], [0.7, 1, 0.7], 1); }
    b.cyl(0.05 * s, 0.06 * s, 0.25 * s, 5, 0x5a7a3a, [x, 0.7 * s, z]);
  },
  signpost(b) {
    b.cyl(0.09, 0.1, 2.6, 6, 0x6a4a30, [0, 1.3, 0]);
    b.box(1.4, 0.32, 0.08, 0xc9a46a, [0.45, 2.2, 0], [0, 0, 0.05]);
    b.box(1.2, 0.3, 0.08, 0xc9a46a, [-0.35, 1.75, 0.05], [0, 0.6, -0.05]);
  },
  statue(b) {
    b.box(1.6, 1.2, 1.6, 0xa8a296, [0, 0.6, 0]);
    b.box(1.2, 0.2, 1.2, 0xb8b0a2, [0, 1.3, 0]);
    b.box(0.6, 1.0, 0.4, 0x8d9a8a, [0, 1.9, 0]);
    b.ball(0.3, 0x8d9a8a, [0, 2.65, 0], [1, 1, 1], 1);
    b.box(0.18, 0.9, 0.18, 0x8d9a8a, [0.42, 2.4, 0], [0, 0, -0.4]);
  },
  watchtower(b, color = 0x8a6a48) {
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box(0.25, 6, 0.25, color, [sx * 1.2, 3, sz * 1.2], [sz * 0.05, 0, -sx * 0.05]);
    b.box(3.2, 0.25, 3.2, color, [0, 5.8, 0]);
    for (const s of [-1, 1]) { b.box(3.2, 0.9, 0.1, color, [0, 6.35, s * 1.55]); b.box(0.1, 0.9, 3.2, color, [s * 1.55, 6.35, 0]); }
    pyramidRoof(b, 3.2, 3.2, 7.4, 0xb8643a, 1.6);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box(0.15, 1.6, 0.15, color, [sx * 1.4, 6.6, sz * 1.4]);
  },
  crystal(b, s = 1, color = 0x8fd8f0) {
    for (let i = 0; i < 5; i++) {
      const a = b.rng() * Math.PI * 2, h = (1.2 + b.rng() * 1.6) * s;
      b.cone(0.3 * s, h, 5, color, [Math.cos(a) * 0.35 * s, h / 2, Math.sin(a) * 0.35 * s], [Math.cos(a) * 0.35, 0, Math.sin(a) * 0.35], 'glow');
    }
  },
};

// ---------------------------------------------------------------------------
// Windmill (Millbillville's landmark): body plus a separately spinning set of sails
// ---------------------------------------------------------------------------
export function windmillBody(b, roofC = 0x2f6f73) {
  b.cyl(2.9, 3.1, 1.4, 10, 0x9d978c, [0, 0.4, 0]);
  b.cyl(2.0, 2.7, 8.6, 8, 0xf1e6cf, [0, 1.1 + 4.3, 0]);
  b.cyl(2.48, 2.48, 0.22, 8, 0x5a3b28, [0, 3.5, 0]);
  b.cyl(2.2, 2.2, 0.22, 8, 0x5a3b28, [0, 7.0, 0]);
  // balcony
  b.cyl(3.0, 3.0, 0.18, 10, 0x6a4a30, [0, 5.4, 0]);
  for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2; b.box(0.07, 0.7, 0.07, 0x6a4a30, [Math.cos(a) * 2.95, 5.8, Math.sin(a) * 2.95]); }
  b.torus(2.95, 0.05, 20, 0x6a4a30, [0, 6.15, 0], [Math.PI / 2, 0, 0]);
  b.cone(2.6, 3.2, 8, roofC, [0, 9.7 + 1.6, 0]);
  b.box(1.2, 1.2, 1.6, 0x5a3b28, [0, 9.6, 2.0]);
  doorway(b, 0, 0.9, 2.62, STYLES.timber, 0);
  windowPane(b, 0, 4.6, 2.48, 0, STYLES.timber, 0.6, 0.8);
  windowPane(b, 0, 8.0, 2.22, 0, STYLES.timber, 0.55, 0.7);
  windowPane(b, 2.3, 5.0, 0, Math.PI / 2, STYLES.timber, 0.6, 0.8);
}
export const SAIL_HUB = [0, 9.6, 2.85];
export function windmillSails() {
  const b = new Builder(77, 0.05);
  b.ball(0.45, 0x5a3b28, [0, 0, 0], [1, 1, 1], 1);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    b.push(0, 0, 0, 0);
    // rotate around z by building the arm along +y then spinning with a matrix
    const arm = new Builder(80 + i, 0.05);
    arm.box(0.22, 6.2, 0.2, 0x6a4a30, [0, 3.2, 0]);
    arm.box(1.5, 4.6, 0.06, 0xf4ead6, [0.85, 3.9, 0.05]);
    for (let k = 0; k < 6; k++) arm.box(1.55, 0.06, 0.1, 0x6a4a30, [0.85, 1.8 + k * 0.85, 0.08]);
    arm.box(0.06, 4.6, 0.1, 0x6a4a30, [1.6, 3.9, 0.08]);
    const g = arm.build().body;
    g.applyMatrix4(new THREE.Matrix4().makeRotationZ(a));
    b.parts.body.push(g);
    b.pop();
  }
  const mesh = new THREE.Mesh(b.build().body, MAT.body);
  mesh.castShadow = true;
  return mesh;
}

// ---------------------------------------------------------------------------
// Bridges
// ---------------------------------------------------------------------------
export function bridge(b, len, deck = 1.6) {
  const w = 4.2;
  b.box(w, 0.4, len, 0xb8b0a2, [0, deck, 0]);
  for (const s of [-1, 1]) {
    b.box(0.4, 0.7, len, 0xa8a296, [s * (w / 2 - 0.2), deck + 0.55, 0]);
    for (let z = -len / 2 + 1; z < len / 2; z += 2.5) b.box(0.5, 0.25, 0.5, 0x9d978c, [s * (w / 2 - 0.2), deck + 1.0, z]);
  }
  for (let z = -len / 2 + 3; z <= len / 2 - 3; z += Math.max(4, (len - 6) / 2)) {
    b.box(w - 0.4, deck + 3, 1.4, 0x9d978c, [0, deck / 2 - 1.5, z]);
  }
  // ramps at both ends
  for (const s of [-1, 1]) b.box(w, 0.4, 4, 0xb8b0a2, [0, deck - 0.6, s * (len / 2 + 1.6)], [s * 0.3, 0, 0]);
}
