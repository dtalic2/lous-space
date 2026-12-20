// Particles and little flying things: wood chips, dust, confetti, smoke,
// and planks that fly from the field onto your back and from your back onto the bridge.
import * as THREE from 'three';

const UP = new THREE.Vector3(0, 1, 0);

class Pool {
  // instanced boxes/quads with simple physics
  constructor(scene, geo, mat, max) {
    this.mesh = new THREE.InstancedMesh(geo, mat, max);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    this.max = max;
    this.items = [];
    this._m = new THREE.Matrix4();
    this._q = new THREE.Quaternion();
    this._e = new THREE.Euler();
    this._s = new THREE.Vector3();
    const c = new THREE.Color(1, 1, 1);
    for (let i = 0; i < max; i++) this.mesh.setColorAt(i, c);
    scene.add(this.mesh);
  }

  add(p) {
    if (this.items.length >= this.max) this.items.shift();
    this.items.push(p);
  }

  update(dt, gravity, drag, flutter = 0) {
    let n = 0;
    const keep = [];
    for (const p of this.items) {
      p.life -= dt;
      if (p.life <= 0) continue;
      p.vy -= gravity * dt;
      const d = Math.exp(-drag * dt);
      p.vx *= d; p.vz *= d;
      if (flutter) { p.vy = Math.max(p.vy, -1.6); p.x += Math.sin(p.life * 5 + p.seed) * flutter * dt; }
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      if (p.y < p.floor) { p.y = p.floor; p.vy *= -0.3; p.vx *= 0.6; p.vz *= 0.6; p.spin *= 0.5; }
      p.rx += p.spin * dt; p.ry += p.spin * 0.7 * dt;
      const s = p.size * Math.min(1, p.life / 0.4);
      this._e.set(p.rx, p.ry, p.rz);
      this._q.setFromEuler(this._e);
      this._s.set(s, s, s);
      this._m.compose(new THREE.Vector3(p.x, p.y, p.z), this._q, this._s);
      this.mesh.setMatrixAt(n, this._m);
      if (p.color) this.mesh.setColorAt(n, p.color);
      n++;
      keep.push(p);
    }
    this.items = keep;
    this.mesh.count = n;
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }
}

// soft round puffs drawn as points
class Puffs {
  constructor(scene, tex, max = 160) {
    this.max = max;
    this.items = [];
    const geo = new THREE.BufferGeometry();
    this.pos = new Float32Array(max * 3);
    this.size = new Float32Array(max);
    this.alpha = new Float32Array(max);
    this.col = new Float32Array(max * 3);
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('size', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('alpha', new THREE.BufferAttribute(this.alpha, 1).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('color', new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    this.geo = geo;
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { map: { value: tex }, scale: { value: 400 } },
      vertexShader: /* glsl */`
        attribute float size; attribute float alpha; attribute vec3 color;
        varying float vA; varying vec3 vC; uniform float scale;
        void main() {
          vA = alpha; vC = color;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = size * scale / -mv.z;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */`
        uniform sampler2D map; varying float vA; varying vec3 vC;
        void main() {
          vec4 t = texture2D(map, gl_PointCoord);
          gl_FragColor = vec4(vC, t.a * vA);
          if (gl_FragColor.a < 0.01) discard;
          #include <colorspace_fragment>
        }`,
    });
    this.mat = mat;
    this.points = new THREE.Points(geo, mat);
    this.points.frustumCulled = false;
    scene.add(this.points);
  }

  add(p) {
    if (this.items.length >= this.max) this.items.shift();
    this.items.push(p);
  }

  update(dt) {
    const keep = [];
    let n = 0;
    for (const p of this.items) {
      p.life -= dt;
      if (p.life <= 0) continue;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      p.vx *= Math.exp(-2 * dt); p.vz *= Math.exp(-2 * dt);
      const k = 1 - p.life / p.max;
      this.pos[n * 3] = p.x; this.pos[n * 3 + 1] = p.y; this.pos[n * 3 + 2] = p.z;
      this.size[n] = p.s0 + (p.s1 - p.s0) * k;
      this.alpha[n] = p.a * Math.sin(Math.min(1, k * 1.0) * Math.PI) ** 0.7;
      this.col[n * 3] = p.c.r; this.col[n * 3 + 1] = p.c.g; this.col[n * 3 + 2] = p.c.b;
      n++;
      keep.push(p);
    }
    this.items = keep;
    this.geo.setDrawRange(0, n);
    for (const k of ['position', 'size', 'alpha', 'color']) this.geo.attributes[k].needsUpdate = true;
  }
}

export class Effects {
  constructor(scene, dotTex, plankTex) {
    this.scene = scene;
    const chipMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.8 });
    this.chips = new Pool(scene, new THREE.BoxGeometry(0.09, 0.05, 0.14), chipMat, 260);
    const confMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.5, side: THREE.DoubleSide });
    this.confetti = new Pool(scene, new THREE.PlaneGeometry(0.14, 0.22), confMat, 500);
    this.puffs = new Puffs(scene, dotTex);
    this.flyers = [];
    this.flyGeo = new THREE.BoxGeometry(0.88, 0.1, 0.34);
    this.flyMat = new THREE.MeshStandardMaterial({ color: '#c98d52', roughness: 0.75 });
    this.bridgeFlyGeo = new THREE.BoxGeometry(2.5, 0.16, 0.7);
    this.bridgeFlyMat = [this.flyMat, this.flyMat, new THREE.MeshStandardMaterial({ map: plankTex, roughness: 0.75 }), this.flyMat, this.flyMat, this.flyMat];
    this.chipColors = ['#d39a5d', '#b97c44', '#e8c08a', '#8a5a32'].map((c) => new THREE.Color(c));
    this.confColors = ['#e94560', '#ffd93d', '#36c5f0', '#7bd389', '#b28dff', '#ff9f43', '#ffffff'].map((c) => new THREE.Color(c));
    this.dustColor = new THREE.Color('#efe2c9');
    this.smokeColor = new THREE.Color('#e9edf2');
    this.sparkColor = new THREE.Color('#fff3b0');
    this.smokeT = 0;
  }

  woodBurst(x, z, n = 6) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, s = 1.5 + Math.random() * 2.5;
      this.chips.add({
        x: x + (Math.random() - 0.5) * 0.6, y: 0.15, z: z + (Math.random() - 0.5) * 0.6,
        vx: Math.cos(a) * s, vy: 3 + Math.random() * 3, vz: Math.sin(a) * s,
        rx: Math.random() * 3, ry: Math.random() * 3, rz: 0, spin: (Math.random() - 0.5) * 20,
        size: 0.7 + Math.random() * 0.8, life: 0.7 + Math.random() * 0.5, floor: 0.02,
        color: this.chipColors[(Math.random() * 4) | 0],
      });
    }
  }

  dust(x, z, a = 0.5) {
    this.puffs.add({
      x: x + (Math.random() - 0.5) * 0.3, y: 0.15, z: z + (Math.random() - 0.5) * 0.3,
      vx: (Math.random() - 0.5) * 0.6, vy: 0.5 + Math.random() * 0.4, vz: (Math.random() - 0.5) * 0.6,
      s0: 0.35, s1: 1.1, a, life: 0.7, max: 0.7, c: this.dustColor,
    });
  }

  sparkle(x, y, z, n = 10, color = this.sparkColor) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      this.puffs.add({
        x, y, z, vx: Math.cos(a) * 2.5, vy: 1 + Math.random() * 2.5, vz: Math.sin(a) * 2.5,
        s0: 0.45, s1: 0.05, a: 1, life: 0.6, max: 0.6, c: color,
      });
    }
  }

  confettiBurst(x, y, z, n = 160) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, s = 2 + Math.random() * 6;
      this.confetti.add({
        x, y, z, vx: Math.cos(a) * s, vy: 6 + Math.random() * 9, vz: Math.sin(a) * s,
        rx: Math.random() * 6, ry: Math.random() * 6, rz: Math.random() * 6, spin: (Math.random() - 0.5) * 14,
        size: 1, life: 4 + Math.random() * 2, floor: 0.01, seed: Math.random() * 10,
        color: this.confColors[(Math.random() * this.confColors.length) | 0],
      });
    }
  }

  // a plank that arcs from one place to another, then calls done()
  fly(from, toFn, { bridge = false, dur = 0.35, done } = {}) {
    const m = new THREE.Mesh(bridge ? this.bridgeFlyGeo : this.flyGeo, bridge ? this.bridgeFlyMat : this.flyMat);
    m.castShadow = true;
    m.position.copy(from);
    m.rotation.y = Math.random() * 3;
    this.scene.add(m);
    this.flyers.push({ m, from: from.clone(), toFn, t: 0, dur, done, spin: (Math.random() - 0.5) * 8 });
  }

  update(dt, chimney) {
    this.chips.update(dt, 14, 1.2);
    this.confetti.update(dt, 7, 1.6, 1.2);
    this.puffs.update(dt);
    // chimney smoke
    if (chimney) {
      this.smokeT -= dt;
      if (this.smokeT <= 0) {
        this.smokeT = 0.35;
        this.puffs.add({ x: chimney.x, y: chimney.y, z: chimney.z, vx: 0.4, vy: 1.1, vz: 0.1, s0: 0.8, s1: 3, a: 0.55, life: 4, max: 4, c: this.smokeColor });
      }
    }
    const to = new THREE.Vector3();
    this.flyers = this.flyers.filter((f) => {
      f.t += dt / f.dur;
      const k = Math.min(1, f.t);
      f.toFn(to);
      f.m.position.lerpVectors(f.from, to, k);
      f.m.position.y += Math.sin(k * Math.PI) * 1.3;
      f.m.rotation.y += f.spin * dt;
      f.m.rotation.x = Math.sin(k * Math.PI) * 0.6;
      const s = 0.6 + 0.4 * Math.sin(k * Math.PI * 0.5 + 0.3);
      f.m.scale.setScalar(s);
      if (k >= 1) {
        this.scene.remove(f.m);
        f.done?.();
        return false;
      }
      return true;
    });
  }

  clear() {
    for (const f of this.flyers) this.scene.remove(f.m);
    this.flyers = [];
    this.chips.items = [];
    this.confetti.items = [];
  }
}

export { UP };
