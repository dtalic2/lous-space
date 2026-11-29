// Little sprites: chimney smoke, hearts, sparkles, leaves, splashes.
import * as THREE from 'three';

const FRAMES = { puff: 0, heart: 1, star: 2, leaf: 3 };

function atlas() {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 64;
  const g = c.getContext('2d');
  // soft puff
  let grd = g.createRadialGradient(32, 32, 0, 32, 32, 30);
  grd.addColorStop(0, 'rgba(255,255,255,1)'); grd.addColorStop(0.5, 'rgba(255,255,255,0.6)'); grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd; g.fillRect(0, 0, 64, 64);
  // heart
  g.fillStyle = '#fff';
  g.beginPath();
  g.moveTo(96, 52);
  g.bezierCurveTo(70, 34, 72, 12, 88, 14);
  g.bezierCurveTo(94, 15, 96, 20, 96, 22);
  g.bezierCurveTo(96, 20, 98, 15, 104, 14);
  g.bezierCurveTo(120, 12, 122, 34, 96, 52);
  g.fill();
  // star
  g.beginPath();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 ? 9 : 26, a = (i / 10) * Math.PI * 2 - Math.PI / 2;
    g.lineTo(160 + Math.cos(a) * r, 32 + Math.sin(a) * r);
  }
  g.fill();
  // leaf
  g.beginPath();
  g.ellipse(224, 32, 10, 22, 0.6, 0, Math.PI * 2);
  g.fill();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export class Particles {
  constructor(scene, max = 1600) {
    this.max = max;
    this.n = 0;
    this.pos = new Float32Array(max * 3);
    this.col = new Float32Array(max * 4);
    this.size = new Float32Array(max);
    this.frame = new Float32Array(max);
    this.vel = new Float32Array(max * 3);
    this.life = new Float32Array(max);
    this.span = new Float32Array(max);
    this.grow = new Float32Array(max);
    this.base = new Float32Array(max);
    this.grav = new Float32Array(max);
    this.alpha = new Float32Array(max);
    const g = new THREE.BufferGeometry();
    this.aPos = new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage);
    this.aCol = new THREE.BufferAttribute(this.col, 4).setUsage(THREE.DynamicDrawUsage);
    this.aSize = new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage);
    this.aFrame = new THREE.BufferAttribute(this.frame, 1).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', this.aPos);
    g.setAttribute('color4', this.aCol);
    g.setAttribute('psize', this.aSize);
    g.setAttribute('frame', this.aFrame);
    g.setDrawRange(0, 0);
    this.uniforms = THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uTex: { value: null }, uScale: { value: 400 } }]);
    this.uniforms.uTex.value = atlas();
    const mat = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      transparent: true,
      depthWrite: false,
      fog: true,
      vertexShader: /* glsl */`
        attribute vec4 color4; attribute float psize; attribute float frame;
        varying vec4 vCol; varying float vFrame;
        uniform float uScale;
        #include <fog_pars_vertex>
        void main() {
          vCol = color4; vFrame = frame;
          vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = psize * uScale / -mvPosition.z;
          gl_Position = projectionMatrix * mvPosition;
          #include <fog_vertex>
        }`,
      fragmentShader: /* glsl */`
        uniform sampler2D uTex;
        varying vec4 vCol; varying float vFrame;
        #include <fog_pars_fragment>
        void main() {
          vec2 uv = vec2((vFrame + gl_PointCoord.x) / 4.0, 1.0 - gl_PointCoord.y);
          vec4 t = texture2D(uTex, uv);
          gl_FragColor = vec4(vCol.rgb, vCol.a * t.a);
          if (gl_FragColor.a < 0.01) discard;
          #include <fog_fragment>
        }`,
    });
    this.points = new THREE.Points(g, mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = 5;
    scene.add(this.points);
    this._c = new THREE.Color();
  }

  setScale(h) { this.uniforms.uScale.value = h * 0.5; }

  emit(type, x, y, z, o = {}) {
    if (this.n >= this.max) return;
    const i = this.n++;
    this.pos[i * 3] = x; this.pos[i * 3 + 1] = y; this.pos[i * 3 + 2] = z;
    this.vel[i * 3] = o.vx ?? 0; this.vel[i * 3 + 1] = o.vy ?? 0; this.vel[i * 3 + 2] = o.vz ?? 0;
    this._c.set(o.color ?? 0xffffff);
    this.col[i * 4] = this._c.r; this.col[i * 4 + 1] = this._c.g; this.col[i * 4 + 2] = this._c.b;
    this.alpha[i] = o.alpha ?? 1;
    this.col[i * 4 + 3] = this.alpha[i];
    this.base[i] = o.size ?? 1;
    this.size[i] = this.base[i];
    this.grow[i] = o.grow ?? 0;
    this.grav[i] = o.gravity ?? 0;
    this.frame[i] = FRAMES[type] ?? 0;
    this.life[i] = this.span[i] = o.life ?? 1;
  }

  burst(type, x, y, z, n, o = {}) {
    for (let k = 0; k < n; k++) {
      const a = Math.random() * Math.PI * 2, s = (o.speed ?? 3) * (0.4 + Math.random() * 0.6);
      this.emit(type, x, y, z, { ...o, vx: Math.cos(a) * s, vz: Math.sin(a) * s, vy: (o.up ?? 3) * (0.5 + Math.random() * 0.8), color: Array.isArray(o.color) ? o.color[k % o.color.length] : o.color });
    }
  }

  update(dt) {
    let i = 0;
    while (i < this.n) {
      this.life[i] -= dt;
      if (this.life[i] <= 0) {
        // swap with the last one
        const l = --this.n;
        if (i !== l) {
          for (let k = 0; k < 3; k++) { this.pos[i * 3 + k] = this.pos[l * 3 + k]; this.vel[i * 3 + k] = this.vel[l * 3 + k]; }
          for (let k = 0; k < 4; k++) this.col[i * 4 + k] = this.col[l * 4 + k];
          this.size[i] = this.size[l]; this.frame[i] = this.frame[l]; this.life[i] = this.life[l]; this.span[i] = this.span[l];
          this.grow[i] = this.grow[l]; this.base[i] = this.base[l]; this.grav[i] = this.grav[l]; this.alpha[i] = this.alpha[l];
        }
        continue;
      }
      this.vel[i * 3 + 1] -= this.grav[i] * dt;
      this.pos[i * 3] += this.vel[i * 3] * dt;
      this.pos[i * 3 + 1] += this.vel[i * 3 + 1] * dt;
      this.pos[i * 3 + 2] += this.vel[i * 3 + 2] * dt;
      const t = 1 - this.life[i] / this.span[i];
      this.size[i] = this.base[i] * (1 + this.grow[i] * t);
      this.col[i * 4 + 3] = this.alpha[i] * Math.min(1, (1 - t) * 2.5) * Math.min(1, t * 8 + 0.2);
      i++;
    }
    this.points.geometry.setDrawRange(0, this.n);
    this.aPos.needsUpdate = this.aCol.needsUpdate = this.aSize.needsUpdate = this.aFrame.needsUpdate = true;
  }
}
