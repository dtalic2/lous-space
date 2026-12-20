// One bridge per runner. Each plank laid moves the end of the bridge one step
// across the river. Old pilings in the water show where the bridge will go.
import * as THREE from 'three';
import { CFG } from './config.js';

const POST_EVERY = 4;

export class Bridge {
  constructor(scene, laneX, color, plankTex, barkTex) {
    this.laneX = laneX;
    this.built = 0;
    this.anims = [];   // planks still dropping into place
    const W = CFG.bridgeWidth, D = CFG.plankDepth, N = CFG.planks;

    const geo = new THREE.BoxGeometry(W, 0.16, D * 0.94);
    geo.translate(0, -0.08, 0);
    const top = new THREE.MeshStandardMaterial({ map: plankTex, roughness: 0.75 });
    const side = new THREE.MeshStandardMaterial({ color: '#7d4f2b', roughness: 0.85 });
    this.planks = new THREE.InstancedMesh(geo, [side, side, top, side, side, side], N);
    this.planks.count = 0;
    // its bounds would be worked out once while it is still empty, so never cull it
    this.planks.frustumCulled = false;
    this.planks.castShadow = true;
    this.planks.receiveShadow = true;
    const c = new THREE.Color();
    for (let i = 0; i < N; i++) {
      const v = 0.85 + Math.random() * 0.25;
      this.planks.setColorAt(i, c.setRGB(v, v * 0.97, v * 0.94));
    }
    scene.add(this.planks);

    // a faint "blueprint" of the planks still to lay
    const ghostMat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.16, depthWrite: false });
    this.ghost = new THREE.InstancedMesh(new THREE.BoxGeometry(W * 0.96, 0.04, D * 0.8), ghostMat, N);
    const m = new THREE.Matrix4();
    for (let i = 0; i < N; i++) this.ghost.setMatrixAt(i, m.makeTranslation(laneX, -0.05, this.plankZ(i)));
    this.ghost.frustumCulled = false;
    scene.add(this.ghost);

    // edge glow line along the ghost so the lane is easy to see
    const edgeMat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.45, depthWrite: false });
    const len = N * D;
    for (const s of [-1, 1]) {
      const e = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.03, len), edgeMat);
      e.position.set(laneX + s * (W / 2), -0.03, CFG.shoreZ - len / 2);
      scene.add(e);
      (this.edges ??= []).push(e);
    }

    // posts and ropes, shown as the bridge reaches them
    const postGeo = new THREE.CylinderGeometry(0.09, 0.11, 1.25, 8);
    postGeo.translate(0, 0.45, 0);
    const postMat = new THREE.MeshStandardMaterial({ map: barkTex, roughness: 0.9 });
    const ropeMat = new THREE.MeshStandardMaterial({ color: '#d9c49a', roughness: 0.9 });
    this.posts = [];
    this.ropes = [];
    const nPosts = Math.floor(N / POST_EVERY) + 1;
    for (let k = 0; k < nPosts; k++) {
      const z = CFG.shoreZ - k * POST_EVERY * D - (k === 0 ? 0.1 : 0);
      for (const s of [-1, 1]) {
        const p = new THREE.Mesh(postGeo, postMat);
        p.position.set(laneX + s * (W / 2 - 0.05), 0, z);
        p.castShadow = true;
        p.visible = false;
        scene.add(p);
        this.posts.push({ mesh: p, at: k * POST_EVERY });
        if (k > 0) {
          const z0 = z + POST_EVERY * D;
          const curve = new THREE.QuadraticBezierCurve3(
            new THREE.Vector3(laneX + s * (W / 2 - 0.05), 0.95, z0),
            new THREE.Vector3(laneX + s * (W / 2 - 0.05), 0.72, (z + z0) / 2),
            new THREE.Vector3(laneX + s * (W / 2 - 0.05), 0.95, z));
          const r = new THREE.Mesh(new THREE.TubeGeometry(curve, 8, 0.035, 5), ropeMat);
          r.visible = false;
          r.castShadow = true;
          scene.add(r);
          this.ropes.push({ mesh: r, at: k * POST_EVERY });
        }
      }
    }

    // old pilings standing in the river every 8 planks
    const pileGeo = new THREE.CylinderGeometry(0.2, 0.24, 4.2, 9);
    const pileMat = new THREE.MeshStandardMaterial({ map: barkTex, roughness: 0.95, color: '#9b8a76' });
    const capMat = new THREE.MeshStandardMaterial({ color: '#c9a477', roughness: 0.9 });
    for (let k = 1; k * 8 < N; k++) {
      for (const s of [-1, 1]) {
        const p = new THREE.Mesh(pileGeo, [pileMat, capMat, capMat]);
        p.position.set(laneX + s * (W / 2 - 0.3), -2.4, CFG.shoreZ - k * 8 * D);
        p.castShadow = p.receiveShadow = true;
        scene.add(p);
      }
    }

    // stone footing at each end
    const stone = new THREE.MeshStandardMaterial({ color: '#b5aea2', roughness: 0.9, flatShading: true });
    for (const z of [CFG.shoreZ - 0.15, CFG.shoreZ - N * D + 0.15]) {
      const f = new THREE.Mesh(new THREE.BoxGeometry(W + 0.5, 1.4, 0.5), stone);
      f.position.set(laneX, -0.72, z);
      f.receiveShadow = true;
      scene.add(f);
    }

    // marker that bobs over the end of the bridge so you can see where to go
    this.tip = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.55, 4), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.85 }));
    this.tip.rotation.x = Math.PI;
    scene.add(this.tip);

    this._m = new THREE.Matrix4();
    this._q = new THREE.Quaternion();
    this._v = new THREE.Vector3();
    this._s = new THREE.Vector3(1, 1, 1);
    this.time = 0;
    this.reset();
  }

  plankZ(i) { return CFG.shoreZ - (i + 0.5) * CFG.plankDepth; }

  // z of the edge you can walk up to
  edgeZ() { return CFG.shoreZ - this.built * CFG.plankDepth; }

  get done() { return this.built >= CFG.planks; }

  reset() {
    this.built = 0;
    this.planks.count = 0;
    this.anims.length = 0;
    const m = this._m;
    for (let i = 0; i < CFG.planks; i++) this.ghost.setMatrixAt(i, m.makeTranslation(this.laneX, -0.05, this.plankZ(i)));
    this.ghost.instanceMatrix.needsUpdate = true;
    for (const p of this.posts) p.mesh.visible = p.at === 0;
    for (const r of this.ropes) r.mesh.visible = false;
  }

  // lay one plank; returns its world position
  lay() {
    const i = this.built++;
    this.planks.count = this.built;
    this.anims.push({ i, t: 0 });
    this.writePlank(i, 0);
    this.ghost.setMatrixAt(i, this._m.makeScale(0, 0, 0));
    this.ghost.instanceMatrix.needsUpdate = true;
    for (const p of this.posts) if (!p.mesh.visible && this.built >= p.at) { p.mesh.visible = true; p.mesh.scale.set(1, 0.01, 1); p.grow = 0; }
    for (const r of this.ropes) if (!r.mesh.visible && this.built >= r.at) r.mesh.visible = true;
    return this._v.set(this.laneX, 0, this.plankZ(i)).clone();
  }

  writePlank(i, t) {
    // drops in from above with a small bounce and wobble
    const k = Math.min(1, t);
    const y = k < 1 ? (1 - k) * (1 - k) * 1.4 - Math.sin(k * Math.PI) * 0.05 : 0;
    const wob = (1 - k) * 0.35 * Math.sin(k * 12);
    this._q.setFromAxisAngle(new THREE.Vector3(1, 0, 0), wob * 0.3);
    this._v.set(this.laneX, y, this.plankZ(i));
    this._m.compose(this._v, this._q, this._s);
    this.planks.setMatrixAt(i, this._m);
  }

  update(dt) {
    this.time += dt;
    if (this.anims.length) {
      for (const a of this.anims) { a.t += dt * 4.5; this.writePlank(a.i, a.t); }
      this.anims = this.anims.filter((a) => a.t < 1);
      this.planks.instanceMatrix.needsUpdate = true;
    }
    for (const p of this.posts) {
      if (p.grow !== undefined && p.grow < 1) {
        p.grow = Math.min(1, p.grow + dt * 4);
        p.mesh.scale.y = Math.max(0.01, p.grow);
      }
    }
    const tz = this.done ? CFG.shoreZ - CFG.planks * CFG.plankDepth - 1.5 : this.edgeZ() - CFG.plankDepth / 2;
    this.tip.position.set(this.laneX, 1.2 + Math.sin(this.time * 3) * 0.18, tz);
    this.tip.rotation.y += dt * 2;
    this.tip.visible = !this.done;
  }
}
