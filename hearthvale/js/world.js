// Renders the land, water, sky, clouds and light, and runs the day/night cycle.
import * as THREE from 'three';
import * as GEN from './gen.js';
import { clamp, lerp, smoothstep, mulberry32 } from './noise.js';

const CH = 50; // terrain chunk size in grid cells

export const DAY_LENGTH = 720; // seconds for a full day

// Key colours through the day: [time, sky top, horizon/fog, sun colour, sun power, hemi sky, hemi ground, hemi power]
const KEYS = [
  [0.00, 0x0a1433, 0x1c2a52, 0x8090c8, 0.35, 0x3a4a80, 0x1a2234, 0.55],
  [0.20, 0x0f1d44, 0x2c3866, 0x8090c8, 0.30, 0x3a4a80, 0x1a2234, 0.55],
  [0.26, 0x6a9fd0, 0xf5c7a0, 0xffbf8a, 1.4, 0xc7d4ee, 0x7a6658, 0.85],
  [0.34, 0x74bde2, 0xd6efe6, 0xfff1d8, 2.4, 0xd2e9ff, 0x86a062, 1.05],
  [0.50, 0x6cb6e4, 0xd2ede6, 0xfff6e6, 2.7, 0xd6ecff, 0x8aa565, 1.10],
  [0.66, 0x74bde2, 0xdcefe2, 0xfff0d6, 2.4, 0xd2e9ff, 0x86a062, 1.05],
  [0.74, 0x5d82c4, 0xf4a87c, 0xff9e62, 1.3, 0xe2b8a8, 0x5c4a52, 0.85],
  [0.80, 0x1a2552, 0x3b3f6e, 0x8090c8, 0.35, 0x3a4a80, 0x1a2234, 0.55],
  [1.00, 0x0a1433, 0x1c2a52, 0x8090c8, 0.35, 0x3a4a80, 0x1a2234, 0.55],
];
const KEYC = KEYS.map((k) => k.map((v, i) => ([1, 2, 3, 5, 6].includes(i) ? new THREE.Color(v) : v)));

function makeDetailTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, 256, 256);
  const r = mulberry32(7);
  // soft painterly dabs
  for (let i = 0; i < 900; i++) {
    const x = r() * 256, y = r() * 256, s = 3 + r() * 14;
    const v = Math.floor(205 + r() * 50);
    g.fillStyle = `rgba(${v},${v},${v},${0.18 + r() * 0.25})`;
    g.beginPath();
    g.ellipse(x, y, s, s * (0.4 + r() * 0.5), r() * Math.PI, 0, Math.PI * 2);
    g.fill();
    // wrap edges so the texture tiles
    for (const [ox, oy] of [[256, 0], [-256, 0], [0, 256], [0, -256]]) {
      g.beginPath();
      g.ellipse(x + ox, y + oy, s, s * 0.6, 0, 0, Math.PI * 2);
      g.fill();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export class World {
  constructor(scene, renderer, quality) {
    this.scene = scene;
    this.renderer = renderer;
    this.quality = quality;
    this.dayTime = 0.36;
    this.night = 0;          // 0 = full day, 1 = full night
    this.sunDir = new THREE.Vector3(0.4, 0.8, 0.3).normalize();
    this.chunks = [];
    this.colors = null;      // per-grid-vertex colour
    this.biomes = null;      // per-grid-vertex biome id
    this.time = 0;
  }

  async build(progress) {
    await GEN.buildHeightGrid((p) => progress(p * 0.45, 'Raising the hills'));
    await this.computeColors((p) => progress(0.45 + p * 0.25, 'Painting the meadows'));
    progress(0.72, 'Filling the rivers');
    await tick();
    this.buildTerrain();
    this.buildWater();
    this.buildSky();
    this.buildClouds();
    this.buildLights();
    this.setTime(this.dayTime);
  }

  async computeColors(progress) {
    const N = GEN.N;
    this.colors = new Float32Array(N * N * 3);
    this.biomes = new Uint8Array(N * N);
    this.normals = new Float32Array(N * N * 3);
    const H = GEN.heights;
    for (let j = 0; j < N; j++) {
      const z = -GEN.HALF + j * GEN.STEP;
      for (let i = 0; i < N; i++) {
        const x = -GEN.HALF + i * GEN.STEP;
        const k = j * N + i;
        const hl = H[j * N + Math.max(0, i - 1)], hr = H[j * N + Math.min(N - 1, i + 1)];
        const hd = H[Math.max(0, j - 1) * N + i], hu = H[Math.min(N - 1, j + 1) * N + i];
        const nx = hl - hr, nz = hd - hu, ny = 2 * GEN.STEP;
        const inv = 1 / Math.hypot(nx, ny, nz);
        this.normals[k * 3] = nx * inv; this.normals[k * 3 + 1] = ny * inv; this.normals[k * 3 + 2] = nz * inv;
        const slope = Math.hypot(hr - hl, hu - hd) / (2 * GEN.STEP);
        const { col, biome } = GEN.groundColor(x, z, H[k], slope);
        this.colors[k * 3] = col[0]; this.colors[k * 3 + 1] = col[1]; this.colors[k * 3 + 2] = col[2];
        this.biomes[k] = biome;
      }
      if (j % 25 === 0) await progress(j / N);
    }
  }

  biomeAt(x, z) {
    const N = GEN.N;
    const i = clamp(Math.round((x + GEN.HALF) / GEN.STEP), 0, N - 1);
    const j = clamp(Math.round((z + GEN.HALF) / GEN.STEP), 0, N - 1);
    return this.biomes[j * N + i];
  }

  buildTerrain() {
    const N = GEN.N;
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true, map: makeDetailTexture() });
    this.terrainMat = mat;
    const chunksPerSide = (N - 1) / CH;
    for (let cz = 0; cz < chunksPerSide; cz++) {
      for (let cx = 0; cx < chunksPerSide; cx++) {
        const V = CH + 1;
        const pos = new Float32Array(V * V * 3);
        const nor = new Float32Array(V * V * 3);
        const col = new Float32Array(V * V * 3);
        const uv = new Float32Array(V * V * 2);
        for (let j = 0; j < V; j++) {
          for (let i = 0; i < V; i++) {
            const gi = cx * CH + i, gj = cz * CH + j;
            const k = gj * N + gi, v = j * V + i;
            const x = -GEN.HALF + gi * GEN.STEP, z = -GEN.HALF + gj * GEN.STEP;
            pos[v * 3] = x; pos[v * 3 + 1] = GEN.heights[k]; pos[v * 3 + 2] = z;
            nor[v * 3] = this.normals[k * 3]; nor[v * 3 + 1] = this.normals[k * 3 + 1]; nor[v * 3 + 2] = this.normals[k * 3 + 2];
            col[v * 3] = this.colors[k * 3]; col[v * 3 + 1] = this.colors[k * 3 + 1]; col[v * 3 + 2] = this.colors[k * 3 + 2];
            uv[v * 2] = x / 9; uv[v * 2 + 1] = z / 9;
          }
        }
        const idx = new Uint32Array(CH * CH * 6);
        let p = 0;
        for (let j = 0; j < CH; j++) {
          for (let i = 0; i < CH; i++) {
            const v00 = j * V + i, v10 = v00 + 1, v01 = v00 + V, v11 = v01 + 1;
            idx[p++] = v00; idx[p++] = v01; idx[p++] = v10;
            idx[p++] = v01; idx[p++] = v11; idx[p++] = v10;
          }
        }
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
        geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
        geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
        geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
        geo.setIndex(new THREE.BufferAttribute(idx, 1));
        geo.computeBoundingSphere();
        geo.computeBoundingBox();
        const mesh = new THREE.Mesh(geo, mat);
        mesh.receiveShadow = true;
        mesh.matrixAutoUpdate = false;
        this.scene.add(mesh);
        this.chunks.push(mesh);
      }
    }
  }

  buildWater() {
    const N = GEN.N;
    // store ground height under the water in a texture so the shader can draw
    // shallow turquoise, deep blue and white foam along every shore
    const data = new Uint8Array(N * N);
    for (let k = 0; k < N * N; k++) data[k] = clamp(Math.round(((GEN.heights[k] + 10) / 14) * 255), 0, 255);
    const tex = new THREE.DataTexture(data, N, N, THREE.RedFormat, THREE.UnsignedByteType);
    tex.magFilter = THREE.LinearFilter;
    tex.minFilter = THREE.LinearFilter;
    tex.needsUpdate = true;

    const uniforms = THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
      uTime: { value: 0 },
      uHeight: { value: null },
      uHalf: { value: GEN.HALF },
      uSunDir: { value: new THREE.Vector3() },
      uSunColor: { value: new THREE.Color() },
      uSky: { value: new THREE.Color() },
      uLight: { value: 1 },
      uShallow: { value: new THREE.Color(0x6fd8cf) },
      uDeep: { value: new THREE.Color(0x2b86ad) },
    }]);
    uniforms.uHeight.value = tex;

    const mat = new THREE.ShaderMaterial({
      uniforms,
      transparent: true,
      fog: true,
      vertexShader: /* glsl */`
        varying vec3 vWorld;
        #include <fog_pars_vertex>
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorld = wp.xyz;
          vec4 mvPosition = viewMatrix * wp;
          gl_Position = projectionMatrix * mvPosition;
          #include <fog_vertex>
        }`,
      fragmentShader: /* glsl */`
        uniform float uTime, uHalf, uLight;
        uniform sampler2D uHeight;
        uniform vec3 uSunDir, uSunColor, uSky, uShallow, uDeep;
        varying vec3 vWorld;
        #include <fog_pars_fragment>
        float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float vnoise(vec2 p) {
          vec2 i = floor(p), f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
        }
        void main() {
          vec2 uv = (vWorld.xz + uHalf) / (2.0 * uHalf);
          float ground = -12.0;
          if (uv.x > 0.0 && uv.x < 1.0 && uv.y > 0.0 && uv.y < 1.0) ground = texture2D(uHeight, uv).r * 14.0 - 10.0;
          float depth = max(0.0, -ground);

          // gentle moving ripples
          vec2 p = vWorld.xz;
          float t = uTime;
          float n1 = vnoise(p * 0.18 + vec2(t * 0.35, t * 0.2));
          float n2 = vnoise(p * 0.42 - vec2(t * 0.25, -t * 0.3));
          vec3 nrm = normalize(vec3((n1 - 0.5) * 0.55 + (n2 - 0.5) * 0.3, 1.0, (n2 - 0.5) * 0.55 - (n1 - 0.5) * 0.25));

          vec3 col = mix(uShallow, uDeep, smoothstep(0.2, 7.0, depth));
          // painterly light bands
          col += (n1 - 0.5) * 0.06;

          vec3 viewDir = normalize(cameraPosition - vWorld);
          float fres = pow(1.0 - max(dot(viewDir, vec3(0.0, 1.0, 0.0)), 0.0), 3.0);
          col = mix(col, uSky, fres * 0.55);

          // sun sparkle
          vec3 refl = reflect(-uSunDir, nrm);
          float spec = pow(max(dot(refl, viewDir), 0.0), 90.0);
          col += uSunColor * spec * 0.9;

          col *= uLight;

          // foam: a soft line along the shore plus little waves rolling in
          float shore = 1.0 - smoothstep(0.0, 0.55, depth + (n2 - 0.5) * 0.35);
          float waves = smoothstep(0.82, 0.98, sin(depth * 5.0 - t * 1.6 + n1 * 3.0) * 0.5 + 0.5) * (1.0 - smoothstep(0.3, 1.6, depth));
          float foam = clamp(shore + waves * 0.7, 0.0, 1.0);
          col = mix(col, vec3(1.0) * mix(0.55, 1.0, uLight), foam * 0.85);

          float alpha = mix(0.55, 0.93, smoothstep(0.0, 2.5, depth));
          alpha = max(alpha, foam * 0.9);
          gl_FragColor = vec4(col, alpha);
          #include <fog_fragment>
        }`,
    });
    const geo = new THREE.PlaneGeometry(GEN.SIZE + 4000, GEN.SIZE + 4000, 1, 1);
    geo.rotateX(-Math.PI / 2);
    const water = new THREE.Mesh(geo, mat);
    water.renderOrder = 1;
    water.position.y = 0;
    this.scene.add(water);
    this.water = water;
    this.waterMat = mat;
  }

  buildSky() {
    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uTop: { value: new THREE.Color() },
        uHorizon: { value: new THREE.Color() },
        uSunDir: { value: new THREE.Vector3() },
        uSunColor: { value: new THREE.Color() },
        uNight: { value: 0 },
      },
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      vertexShader: /* glsl */`
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          gl_Position = p.xyww;
        }`,
      fragmentShader: /* glsl */`
        uniform vec3 uTop, uHorizon, uSunDir, uSunColor;
        uniform float uNight;
        varying vec3 vDir;
        void main() {
          vec3 d = normalize(vDir);
          float h = d.y;
          vec3 col = mix(uHorizon, uTop, smoothstep(-0.02, 0.55, h));
          col = mix(col, uHorizon * 0.85, smoothstep(0.0, -0.3, h));
          float s = max(dot(d, uSunDir), 0.0);
          col += uSunColor * pow(s, 12.0) * 0.25 * (1.0 - uNight);
          col += uSunColor * smoothstep(0.9990, 0.9995, s) * (1.0 - uNight * 0.6);
          // moon on the opposite side
          float m = max(dot(d, -uSunDir), 0.0);
          col += vec3(0.85, 0.9, 1.0) * smoothstep(0.99955, 0.9998, m) * uNight;
          gl_FragColor = vec4(col, 1.0);
        }`,
    });
    const sky = new THREE.Mesh(new THREE.SphereGeometry(2000, 32, 16), mat);
    sky.renderOrder = -10;
    sky.frustumCulled = false;
    this.scene.add(sky);
    this.sky = sky;
    this.skyMat = mat;

    // stars
    const r = mulberry32(99);
    const pos = new Float32Array(900 * 3);
    for (let i = 0; i < 900; i++) {
      const u = r() * 0.95 + 0.05, th = r() * Math.PI * 2;
      const y = u, s = Math.sqrt(1 - y * y);
      pos[i * 3] = Math.cos(th) * s * 1900; pos[i * 3 + 1] = y * 1900; pos[i * 3 + 2] = Math.sin(th) * s * 1900;
    }
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.starMat = new THREE.PointsMaterial({ color: 0xffffff, size: 2.2, sizeAttenuation: false, transparent: true, opacity: 0, fog: false, depthWrite: false });
    this.stars = new THREE.Points(sg, this.starMat);
    this.stars.frustumCulled = false;
    this.stars.renderOrder = -9;
    this.scene.add(this.stars);
  }

  buildClouds() {
    const r = mulberry32(42);
    const clouds = [];
    let total = 0;
    for (let c = 0; c < 72; c++) {
      const puffs = [];
      const n = 7 + Math.floor(r() * 6);
      const len = 30 + r() * 55;
      for (let p = 0; p < n; p++) {
        const t = n === 1 ? 0.5 : p / (n - 1);
        const mid = 1 - Math.abs(t - 0.5) * 1.4;
        const s = (9 + r() * 8) * (0.55 + mid * 0.7);
        puffs.push({ x: (t - 0.5) * len + (r() - 0.5) * 8, y: mid * 9 + r() * 4, z: (r() - 0.5) * 22, s, sy: s * (0.6 + r() * 0.25) });
      }
      // a flat base puff so clouds have soft flat bottoms
      puffs.push({ x: 0, y: 0, z: 0, s: len * 0.45, sy: 4 });
      clouds.push({ x: (r() - 0.5) * 2400, y: 105 + r() * 60, z: (r() - 0.5) * 2400, puffs, speed: 2 + r() * 2.5 });
      total += n + 1;
    }
    this.cloudMat = new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 0.35, fog: true });
    const mesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 2), this.cloudMat, total);
    mesh.frustumCulled = false;
    this.scene.add(mesh);
    this.cloudMesh = mesh;
    this.clouds = clouds;
    this._m = new THREE.Matrix4();
  }

  updateClouds(dt, cam) {
    const m = this._m;
    let i = 0;
    const span = 2400;
    for (const c of this.clouds) {
      c.x += c.speed * dt;
      // keep clouds wrapped around the camera
      let rx = c.x - cam.x, rz = c.z - cam.z;
      rx = ((rx + span / 2) % span + span) % span - span / 2;
      rz = ((rz + span / 2) % span + span) % span - span / 2;
      const bx = cam.x + rx, bz = cam.z + rz;
      for (const p of c.puffs) {
        m.makeScale(p.s, p.sy, p.s * 0.85);
        m.setPosition(bx + p.x, c.y + p.y, bz + p.z);
        this.cloudMesh.setMatrixAt(i++, m);
      }
    }
    this.cloudMesh.instanceMatrix.needsUpdate = true;
  }

  buildLights() {
    this.hemi = new THREE.HemisphereLight(0xd6ecff, 0x8aa565, 1.1);
    this.scene.add(this.hemi);
    const sun = new THREE.DirectionalLight(0xfff6e6, 2.6);
    sun.castShadow = this.quality.shadows > 0;
    if (sun.castShadow) {
      sun.shadow.mapSize.set(this.quality.shadows, this.quality.shadows);
      const s = 55;
      Object.assign(sun.shadow.camera, { left: -s, right: s, top: s, bottom: -s, near: 1, far: 600 });
      sun.shadow.bias = -0.0005;
      sun.shadow.normalBias = 0.35;
    }
    this.scene.add(sun);
    this.scene.add(sun.target);
    this.sun = sun;
    this.scene.fog = new THREE.FogExp2(0xd2ede6, this.quality.fog);
  }

  setTime(t) {
    this.dayTime = ((t % 1) + 1) % 1;
    const dt = this.dayTime;
    let a = KEYC[0], b = KEYC[1];
    for (let i = 0; i < KEYC.length - 1; i++) {
      if (dt >= KEYC[i][0] && dt <= KEYC[i + 1][0]) { a = KEYC[i]; b = KEYC[i + 1]; break; }
    }
    const f = (dt - a[0]) / Math.max(1e-6, b[0] - a[0]);
    const top = a[1].clone().lerp(b[1], f);
    const hor = a[2].clone().lerp(b[2], f);
    const sunC = a[3].clone().lerp(b[3], f);
    const sunI = lerp(a[4], b[4], f);
    const hs = a[5].clone().lerp(b[5], f);
    const hg = a[6].clone().lerp(b[6], f);
    const hi = lerp(a[7], b[7], f);

    // sun travels east to west, a little to the south
    const ang = (dt - 0.25) * Math.PI * 2;
    const sd = new THREE.Vector3(Math.cos(ang), Math.sin(ang), 0.45).normalize();
    this.night = 1 - smoothstep(-0.12, 0.12, sd.y);
    // at night the "sun" light is the moon, opposite the sun
    this.lightDir = sd.y > -0.05 ? sd.clone() : sd.clone().negate();
    if (this.lightDir.y < 0.15) this.lightDir.y = 0.15;
    this.lightDir.normalize();
    this.sunDir.copy(sd);

    this.sun.color.copy(sunC);
    this.sun.intensity = sunI;
    this.hemi.color.copy(hs);
    this.hemi.groundColor.copy(hg);
    this.hemi.intensity = hi;
    this.scene.fog.color.copy(hor);
    this.skyMat.uniforms.uTop.value.copy(top);
    this.skyMat.uniforms.uHorizon.value.copy(hor);
    this.skyMat.uniforms.uSunDir.value.copy(sd);
    this.skyMat.uniforms.uSunColor.value.copy(sunC);
    this.skyMat.uniforms.uNight.value = this.night;
    this.starMat.opacity = this.night;
    const wu = this.waterMat.uniforms;
    wu.uSunDir.value.copy(this.lightDir);
    wu.uSunColor.value.copy(sunC).multiplyScalar(this.night > 0.5 ? 0.4 : 1);
    wu.uSky.value.copy(hor);
    wu.uLight.value = lerp(1, 0.45, this.night);
    const cl = lerp(1, 0.32, this.night);
    this.cloudMat.color.setRGB(cl, cl, cl * 1.08);
    this.cloudMat.emissive.copy(hor).multiplyScalar(lerp(0.5, 0.25, this.night));
    this.horizon = hor;
  }

  update(dt, camera, focus) {
    this.time += dt;
    this.setTime(this.dayTime + dt / DAY_LENGTH);
    this.waterMat.uniforms.uTime.value = this.time;
    this.sky.position.copy(camera.position);
    this.stars.position.copy(camera.position);
    this.stars.rotation.y = this.dayTime * Math.PI * 2;
    this.updateClouds(dt, camera.position);

    // the shadow box follows the player; snap it so shadows don't shimmer
    const snap = 0.5;
    const fx = Math.round(focus.x / snap) * snap, fz = Math.round(focus.z / snap) * snap;
    this.sun.target.position.set(fx, focus.y, fz);
    this.sun.position.set(fx + this.lightDir.x * 250, focus.y + this.lightDir.y * 250, fz + this.lightDir.z * 250);

    // hide far terrain chunks
    const view = this.quality.view + 200;
    for (const c of this.chunks) {
      const s = c.geometry.boundingSphere;
      const dx = s.center.x - camera.position.x, dz = s.center.z - camera.position.z;
      c.visible = Math.hypot(dx, dz) - s.radius < view;
    }
  }
}

export const tick = () => new Promise((r) => setTimeout(r, 0));
