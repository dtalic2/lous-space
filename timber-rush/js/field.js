// The wooden board: a grid of wood tiles. Run over one and it is yours;
// a few seconds later it grows back.
import * as THREE from 'three';
import { CFG } from './config.js';
import { woodTileTexture } from './textures.js';

export class Field {
  constructor(scene) {
    const { cols, rows, tile } = CFG;
    this.n = cols * rows;
    this.x = new Float32Array(this.n);
    this.z = new Float32Array(this.n);
    this.grow = new Float32Array(this.n).fill(1);   // 0..1, 1 = ready to pick up
    this.wait = new Float32Array(this.n);           // seconds before regrowing starts
    this.rot = new Float32Array(this.n);
    this.x0 = -((cols - 1) * tile) / 2;
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const i = r * cols + c;
      this.x[i] = this.x0 + c * tile;
      this.z[i] = CFG.fieldZ0 + r * tile;
      this.rot[i] = ((c + r) % 2) * Math.PI / 2;   // alternate grain direction like a parquet
    }

    const geo = new THREE.BoxGeometry(CFG.tileSize, CFG.tileHeight, CFG.tileSize);
    geo.translate(0, CFG.tileHeight / 2, 0);
    const tex = woodTileTexture();
    const top = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.75 });
    const side = new THREE.MeshStandardMaterial({ color: '#8a5a32', roughness: 0.85 });
    this.mesh = new THREE.InstancedMesh(geo, [side, side, top, side, side, side], this.n);
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
    const col = new THREE.Color();
    for (let i = 0; i < this.n; i++) {
      const v = 0.86 + Math.random() * 0.22;
      col.setRGB(v, v * (0.96 + Math.random() * 0.06), v * (0.92 + Math.random() * 0.08));
      this.mesh.setColorAt(i, col);
    }
    scene.add(this.mesh);
    this._m = new THREE.Matrix4();
    this._q = new THREE.Quaternion();
    this._s = new THREE.Vector3();
    this._p = new THREE.Vector3();
    this.dirty = true;
    this.reset();
  }

  reset() {
    this.grow.fill(1);
    this.wait.fill(0);
    this.ready = this.n;
    for (let i = 0; i < this.n; i++) this.writeMatrix(i);
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  writeMatrix(i) {
    const g = this.grow[i];
    // grow with a little overshoot so it pops back up
    const c1 = 1.70158, c3 = c1 + 1, t = g - 1;
    const s = g >= 1 ? 1 : g <= 0 ? 0 : 1 + c3 * t * t * t + c1 * t * t;
    const sy = Math.max(0.001, s);
    this._q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, this.rot[i] + (1 - Math.min(1, g)) * 1.2);
    this._p.set(this.x[i], g >= 1 ? 0 : -0.02, this.z[i]);
    this._s.set(Math.max(0.001, s), sy, Math.max(0.001, s));
    this._m.compose(this._p, this._q, this._s);
    this.mesh.setMatrixAt(i, this._m);
  }

  // index of the tile under (x, z) or -1
  cellAt(x, z) {
    const c = Math.round((x - this.x0) / CFG.tile);
    const r = Math.round((z - CFG.fieldZ0) / CFG.tile);
    if (c < 0 || r < 0 || c >= CFG.cols || r >= CFG.rows) return -1;
    return r * CFG.cols + c;
  }

  // pick up every ready tile within reach of (x, z); returns their indices
  collect(x, z, max) {
    const out = [];
    if (max <= 0) return out;
    const c0 = Math.round((x - this.x0) / CFG.tile), r0 = Math.round((z - CFG.fieldZ0) / CFG.tile);
    const R2 = CFG.pickRadius * CFG.pickRadius;
    for (let r = r0 - 1; r <= r0 + 1; r++) for (let c = c0 - 1; c <= c0 + 1; c++) {
      if (c < 0 || r < 0 || c >= CFG.cols || r >= CFG.rows) continue;
      const i = r * CFG.cols + c;
      if (this.grow[i] < 1) continue;
      const dx = this.x[i] - x, dz = this.z[i] - z;
      if (dx * dx + dz * dz > R2) continue;
      this.grow[i] = 0;
      this.wait[i] = CFG.regrowDelay;
      this.ready--;
      this.writeMatrix(i);
      this.dirty = true;
      out.push(i);
      if (out.length >= max) return out;
    }
    return out;
  }

  isReady(i) { return this.grow[i] >= 1; }

  // seconds until tile i can be picked up again
  eta(i) {
    if (this.grow[i] >= 1) return 0;
    return this.wait[i] + (1 - this.grow[i]) * CFG.regrowTime;
  }

  update(dt, onRegrown) {
    for (let i = 0; i < this.n; i++) {
      if (this.grow[i] >= 1) continue;
      if (this.wait[i] > 0) { this.wait[i] -= dt; continue; }
      this.grow[i] = Math.min(1, this.grow[i] + dt / CFG.regrowTime);
      if (this.grow[i] >= 1) { this.ready++; onRegrown?.(i); }
      this.writeMatrix(i);
      this.dirty = true;
    }
    if (this.dirty) {
      this.mesh.instanceMatrix.needsUpdate = true;
      this.dirty = false;
    }
  }
}
