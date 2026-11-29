// A simple grid for finding nearby things fast (trees to chop, walls to bump into).
export class SpatialHash {
  constructor(cell = 16) {
    this.cell = cell;
    this.map = new Map();
  }
  key(i, j) { return i * 73856093 ^ j * 19349663; }
  insert(o) {
    const r = o.r ?? Math.max(o.hw ?? 0, o.hd ?? 0) * 1.42;
    const c = this.cell;
    o._cells = [];
    for (let i = Math.floor((o.x - r) / c); i <= Math.floor((o.x + r) / c); i++) {
      for (let j = Math.floor((o.z - r) / c); j <= Math.floor((o.z + r) / c); j++) {
        const k = this.key(i, j);
        let list = this.map.get(k);
        if (!list) { list = []; this.map.set(k, list); }
        list.push(o);
        o._cells.push(k);
      }
    }
    return o;
  }
  remove(o) {
    if (!o._cells) return;
    for (const k of o._cells) {
      const list = this.map.get(k);
      if (!list) continue;
      const i = list.indexOf(o);
      if (i >= 0) list.splice(i, 1);
    }
    o._cells = null;
  }
  query(x, z, r, fn) {
    const c = this.cell;
    const seen = this._seen || (this._seen = new Set());
    seen.clear();
    for (let i = Math.floor((x - r) / c); i <= Math.floor((x + r) / c); i++) {
      for (let j = Math.floor((z - r) / c); j <= Math.floor((z + r) / c); j++) {
        const list = this.map.get(this.key(i, j));
        if (!list) continue;
        for (const o of list) {
          if (seen.has(o)) continue;
          seen.add(o);
          fn(o);
        }
      }
    }
  }
}

// Push a circle (the player) out of solid colliders. Colliders are circles
// { x, z, r } or rotated boxes { x, z, hw, hd, rot }.
export function pushOut(hash, p, radius) {
  let hit = false;
  hash.query(p.x, p.z, radius + 12, (o) => {
    if (o.off) return;
    if (o.r !== undefined) {
      const dx = p.x - o.x, dz = p.z - o.z;
      const d = Math.hypot(dx, dz), min = o.r + radius;
      if (d < min && d > 1e-6) { p.x = o.x + (dx / d) * min; p.z = o.z + (dz / d) * min; hit = true; }
    } else {
      const c = Math.cos(o.rot || 0), s = Math.sin(o.rot || 0);
      const dx = p.x - o.x, dz = p.z - o.z;
      const lx = dx * c - dz * s, lz = dx * s + dz * c;
      const cx = Math.max(-o.hw, Math.min(o.hw, lx)), cz = Math.max(-o.hd, Math.min(o.hd, lz));
      let ex = lx - cx, ez = lz - cz;
      let d = Math.hypot(ex, ez);
      let nx, nz;
      if (d < 1e-6) {
        // inside: leave by the nearest side
        const px = o.hw - Math.abs(lx), pz = o.hd - Math.abs(lz);
        if (px < pz) { nx = Math.sign(lx) || 1; nz = 0; d = -px; } else { nx = 0; nz = Math.sign(lz) || 1; d = -pz; }
      } else { nx = ex / d; nz = ez / d; }
      if (d < radius) {
        const push = radius - d;
        const wx = nx * c + nz * s, wz = -nx * s + nz * c;
        p.x += wx * push; p.z += wz * push;
        hit = true;
      }
    }
  });
  return hit;
}
