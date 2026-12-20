// The scenery: sky, light, both river banks, the river, trees, fences and the finish.
import * as THREE from 'three';
import { CFG, bridgeEndZ } from './config.js';
import { merge, mat4, rng, heightShade } from './geo.js';
import * as TX from './textures.js';

const SKY_TOP = new THREE.Color('#3f86d8');
const SKY_HORIZON = new THREE.Color('#cfe6f5');
const FOG = new THREE.Color('#bcdcee');

export class World {
  constructor(scene, renderer, quality) {
    this.scene = scene;
    this.renderer = renderer;
    this.quality = quality;
    this.time = 0;
    this.flags = [];
    this.clouds = [];
    this.waterMat = null;
    this.rand = rng(20261220);

    this.tex = {
      grass: TX.grassTexture(),
      dirt: TX.dirtTexture(),
      rock: TX.rockTexture(),
      bark: TX.barkTexture(),
      plank: TX.plankTexture(),
      dot: TX.softDot(),
    };

    scene.fog = new THREE.Fog(FOG, 70, 260);
    this.buildSky();
    this.buildLights();
    this.buildBanks();
    this.buildCliffs();
    this.buildWater();
    this.buildTrees();
    this.buildDecor();
    this.buildFences();
    this.buildLaneGates();
    this.buildFinish();
    this.buildMountains();
    this.buildClouds();
    this.buildCritters();
  }

  // ducks paddling down the river and birds circling overhead
  buildCritters() {
    const r = rng(77);
    const duckGeo = merge([
      { geo: new THREE.SphereGeometry(0.42, 14, 10), matrix: mat4(0, 0.15, 0, 0, 0, 0, 1, 0.7, 1.35), color: '#fff6d8' },
      { geo: new THREE.SphereGeometry(0.26, 12, 10), matrix: mat4(0, 0.55, 0.38), color: '#fff6d8' },
      { geo: new THREE.ConeGeometry(0.1, 0.24, 8), matrix: mat4(0, 0.5, 0.68, Math.PI / 2, 0, 0), color: '#ff9a2e' },
      { geo: new THREE.SphereGeometry(0.045, 8, 6), matrix: mat4(0.14, 0.62, 0.56), color: '#1d1d2c' },
      { geo: new THREE.SphereGeometry(0.045, 8, 6), matrix: mat4(-0.14, 0.62, 0.56), color: '#1d1d2c' },
      { geo: new THREE.ConeGeometry(0.16, 0.3, 6), matrix: mat4(0, 0.3, -0.55, -Math.PI / 2 - 0.5, 0, 0), color: '#fff6d8' },
    ]);
    const duckMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 });
    this.ducks = [];
    for (let i = 0; i < 6; i++) {
      const d = new THREE.Mesh(duckGeo, duckMat);
      d.castShadow = true;
      const s = i === 0 ? 1.2 : 0.65 + r() * 0.2;   // a mum and her ducklings
      d.scale.setScalar(s);
      d.userData = { x: -60 + i * 1.6 + (i ? 1 : 0), z: bridgeEndZ() * (0.3 + r() * 0.4), phase: r() * 6, speed: 1.4 };
      if (i > 0) d.userData.z = this.ducks[0]?.userData.z + Math.sin(i * 2) * 0.8;
      this.scene.add(d);
      this.ducks.push(d);
    }

    const wing = new THREE.BufferGeometry();
    wing.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0.25, 0, 0, -0.25, 1.1, 0.1, 0], 3));
    wing.computeVertexNormals();
    const birdMat = new THREE.MeshBasicMaterial({ color: '#3b4660', side: THREE.DoubleSide });
    this.birds = [];
    for (let i = 0; i < 7; i++) {
      const b = new THREE.Group();
      const l = new THREE.Mesh(wing, birdMat), rr = new THREE.Mesh(wing, birdMat);
      rr.scale.x = -1;
      b.add(l, rr);
      b.userData = { l, r: rr, a: r() * 6, rad: 18 + r() * 26, h: 22 + r() * 12, cx: (r() - 0.5) * 50, cz: -20 - r() * 30, sp: 0.18 + r() * 0.12, flap: r() * 6 };
      this.scene.add(b);
      this.birds.push(b);
    }
  }

  // ---------------------------------------------------------------- sky + env
  buildSky() {
    const sunDir = new THREE.Vector3(0.35, 0.55, -0.75).normalize();
    this.sunDir = sunDir;
    const mat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        top: { value: SKY_TOP },
        horizon: { value: SKY_HORIZON },
        sunDir: { value: sunDir },
      },
      vertexShader: /* glsl */`
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          gl_Position = p.xyww;
        }`,
      fragmentShader: /* glsl */`
        uniform vec3 top; uniform vec3 horizon; uniform vec3 sunDir;
        varying vec3 vDir;
        void main() {
          float h = clamp(vDir.y, -0.2, 1.0);
          vec3 col = mix(horizon, top, pow(max(h, 0.0), 0.55));
          col = mix(col, horizon * 0.95, smoothstep(0.0, -0.2, h));
          float s = max(dot(normalize(vDir), sunDir), 0.0);
          col += vec3(1.0, 0.85, 0.6) * pow(s, 18.0) * 0.45;
          col += vec3(1.0, 0.95, 0.85) * smoothstep(0.9975, 0.999, s) * 1.6;
          gl_FragColor = vec4(col, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    const sky = new THREE.Mesh(new THREE.SphereGeometry(450, 32, 16), mat);
    sky.frustumCulled = false;
    sky.renderOrder = -1;
    this.sky = sky;
    this.scene.add(sky);

    // image-based lighting from the same sky so metal and water reflect it
    const envScene = new THREE.Scene();
    const envSky = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), mat.clone());
    envScene.add(envSky);
    const ground = new THREE.Mesh(new THREE.CircleGeometry(9, 24), new THREE.MeshBasicMaterial({ color: '#5d8a46' }));
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -1.5;
    envScene.add(ground);
    const pm = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pm.fromScene(envScene, 0.02).texture;
    this.scene.environmentIntensity = 0.55;
    pm.dispose();
  }

  buildLights() {
    const hemi = new THREE.HemisphereLight('#cfe8ff', '#5f7d3a', 1.1);
    this.scene.add(hemi);
    const sun = new THREE.DirectionalLight('#fff1d6', 2.6);
    sun.castShadow = true;
    const sz = this.quality.shadow;
    sun.shadow.mapSize.set(sz, sz);
    const cam = sun.shadow.camera;
    cam.left = -34; cam.right = 34; cam.top = 34; cam.bottom = -34;
    cam.near = 1; cam.far = 160;
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.03;
    sun.shadow.radius = 3;
    this.sun = sun;
    this.scene.add(sun, sun.target);
  }

  // keep the shadow box centred on the action
  follow(focus) {
    const off = new THREE.Vector3(-22, 55, 30);
    this.sun.position.copy(focus).add(off);
    this.sun.target.position.copy(focus);
  }

  // ---------------------------------------------------------------- land
  bankGeometry(z0, z1, flat) {
    // z0 = river edge, z1 = far end; flat(x, z) returns 0..1 how flat it must stay
    const w = 420, d = Math.abs(z1 - z0);
    const segX = 140, segZ = 60;
    const geo = new THREE.PlaneGeometry(w, d, segX, segZ);
    geo.rotateX(-Math.PI / 2);
    const dir = Math.sign(z1 - z0);
    const p = geo.attributes.position;
    const col = [];
    const n2 = (x, z) => Math.sin(x * 0.045) * Math.cos(z * 0.06) + Math.sin(x * 0.11 + z * 0.07) * 0.5;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i);
      const z = z0 + dir * (d / 2) + p.getZ(i);
      const keep = flat(x, z);
      const fromEdge = Math.abs(z - z0);
      let y = (1 - keep) * (Math.max(0, n2(x, z)) * 7 + Math.max(0, fromEdge - 20) * 0.12 + Math.abs(x) * 0.02);
      if (fromEdge < 1.5) y = 0;
      p.setXYZ(i, x, y, z);
      const tint = 0.9 + Math.sin(x * 0.3) * 0.04 + Math.cos(z * 0.23) * 0.04 + y * 0.012;
      col.push(tint, tint, tint * 0.97);
    }
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    // planar UVs in metres
    const uv = geo.attributes.uv;
    for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / 7, p.getZ(i) / 7);
    geo.computeVertexNormals();
    return geo;
  }

  buildBanks() {
    const mat = new THREE.MeshStandardMaterial({ map: this.tex.grass, vertexColors: true, roughness: 0.95 });
    const smooth = (e0, e1, v) => { const t = Math.min(1, Math.max(0, (v - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };
    const near = new THREE.Mesh(this.bankGeometry(CFG.shoreZ, 230, (x, z) =>
      1 - smooth(26, 44, Math.abs(x)) * 0.999 - smooth(36, 60, z) * (1 - smooth(26, 44, Math.abs(x)))), mat);
    near.receiveShadow = true;
    this.scene.add(near);

    const farZ = bridgeEndZ();
    const far = new THREE.Mesh(this.bankGeometry(farZ, farZ - 200, (x, z) =>
      1 - Math.max(smooth(18, 34, Math.abs(x)), smooth(farZ - 18, farZ - 36, z))), mat);
    far.receiveShadow = true;
    this.scene.add(far);

    // dirt bed under the wood field
    const fw = CFG.cols * CFG.tile + 1.4, fd = CFG.rows * CFG.tile + 1.4;
    const bed = new THREE.Mesh(new THREE.PlaneGeometry(fw, fd),
      new THREE.MeshStandardMaterial({ map: this.tex.dirt, roughness: 1 }));
    this.tex.dirt.repeat.set(fw / 4, fd / 4);
    bed.rotation.x = -Math.PI / 2;
    bed.position.set(0, 0.012, CFG.fieldZ0 + (CFG.rows * CFG.tile) / 2 - CFG.tile / 2 + 0.05);
    bed.receiveShadow = true;
    this.scene.add(bed);

    // log border around the field
    const logGeo = new THREE.CylinderGeometry(0.22, 0.22, 1, 10);
    logGeo.rotateZ(Math.PI / 2);
    const logMat = new THREE.MeshStandardMaterial({ map: this.tex.bark, roughness: 0.9 });
    const cx = 0, cz = bed.position.z;
    const logs = [
      [cx, cz - fd / 2 - 0.2, fw + 0.8, 0], [cx, cz + fd / 2 + 0.2, fw + 0.8, 0],
      [cx - fw / 2 - 0.2, cz, fd, Math.PI / 2], [cx + fw / 2 + 0.2, cz, fd, Math.PI / 2],
    ];
    for (const [x, z, len, ry] of logs) {
      const m = new THREE.Mesh(logGeo, logMat);
      m.scale.set(len, 1, 1);
      m.rotation.y = ry;
      m.position.set(x, 0.14, z);
      m.castShadow = m.receiveShadow = true;
      this.scene.add(m);
    }

    // start line
    const start = new THREE.Mesh(new THREE.PlaneGeometry(10, 0.8), new THREE.MeshStandardMaterial({ map: TX.checkerTexture(), roughness: 0.8 }));
    start.material.map.repeat.set(12.5, 1);
    start.rotation.x = -Math.PI / 2;
    start.position.set(0, 0.02, CFG.startZ - 1.2);
    start.receiveShadow = true;
    this.scene.add(start);
  }

  cliffWall(z, facing, x0, x1) {
    // a rough rock wall along the river edge, from y=0 down under the water
    const w = x1 - x0, h = 7;
    const geo = new THREE.PlaneGeometry(w, h, Math.round(w * 1.2), 10);
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i) + (x0 + x1) / 2, y = p.getY(i) - h / 2 + 0.02;
      const k = 1 - Math.min(1, Math.max(0, y) * 0);
      const top = Math.min(1, -y / 0.8);
      const bump = (Math.sin(x * 0.9) * 0.5 + Math.sin(x * 2.3 + y * 1.7) * 0.35 + Math.sin(y * 3.1 + x * 0.4) * 0.25 + 0.6) * top * k;
      p.setXYZ(i, x, y, z + facing * bump * 0.9);
    }
    geo.computeVertexNormals();
    if (facing < 0) {
      // flip winding so the face points toward -z
      const idx = geo.index.array;
      for (let i = 0; i < idx.length; i += 3) { const t = idx[i]; idx[i] = idx[i + 1]; idx[i + 1] = t; }
      geo.computeVertexNormals();
    }
    heightShade(geo, 0.55, 1.05);
    const tex = this.tex.rock.clone();
    tex.repeat.set(w / 6, h / 6);
    tex.needsUpdate = true;
    const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: tex, vertexColors: true, roughness: 0.92, flatShading: true }));
    mesh.receiveShadow = true;
    mesh.castShadow = false;
    this.scene.add(mesh);
    // grassy lip
    const lip = new THREE.Mesh(new THREE.BoxGeometry(w, 0.25, 0.6),
      new THREE.MeshStandardMaterial({ color: '#79b04f', roughness: 1 }));
    lip.position.set((x0 + x1) / 2, -0.11, z + facing * 0.2);
    lip.receiveShadow = true;
    this.scene.add(lip);
  }

  buildCliffs() {
    this.cliffWall(CFG.shoreZ, -1, -210, 210);
    this.cliffWall(bridgeEndZ(), 1, -210, 210);
  }

  // ---------------------------------------------------------------- water
  buildWater() {
    const z0 = CFG.shoreZ + 2, z1 = bridgeEndZ() - 2;
    const geo = new THREE.PlaneGeometry(440, z0 - z1, 220, 30);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshStandardMaterial({ color: '#1f8fb0', roughness: 0.12, metalness: 0.05, envMapIntensity: 1.2 });
    const uniforms = { uTime: { value: 0 }, uShoreA: { value: CFG.shoreZ }, uShoreB: { value: bridgeEndZ() } };
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, uniforms);
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', `#include <common>
          uniform float uTime; varying vec3 vWPos;
          float wave(vec2 p) {
            return sin(p.x * 0.35 + uTime * 1.1) * 0.12 + sin(p.y * 0.5 + p.x * 0.2 + uTime * 1.6) * 0.08 + sin((p.x + p.y) * 0.9 - uTime * 2.2) * 0.035;
          }`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          vec4 wp0 = modelMatrix * vec4(transformed, 1.0);
          transformed.y += wave(wp0.xz);
          vWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;`);
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', `#include <common>
          uniform float uTime; uniform float uShoreA; uniform float uShoreB; varying vec3 vWPos;
          float h2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
          float vnoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
            return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }`)
        .replace('#include <color_fragment>', `#include <color_fragment>
          float dShore = min(abs(vWPos.z - uShoreA), abs(vWPos.z - uShoreB));
          float n = vnoise(vWPos.xz * 0.9 + vec2(uTime * 0.4, uTime * 0.2));
          float foam = smoothstep(1.6, 0.4, dShore + n * 0.9 - 0.3 + sin(uTime * 2.0 + vWPos.x * 0.6) * 0.15);
          float streaks = smoothstep(0.78, 0.95, vnoise(vec2(vWPos.x * 0.15 - uTime * 0.9, vWPos.z * 1.4)));
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.08, 0.36, 0.52), smoothstep(0.0, 18.0, min(abs(vWPos.z - uShoreA), abs(vWPos.z - uShoreB))) * 0.6);
          diffuseColor.rgb += streaks * 0.08;
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.95, 0.98, 1.0), foam * 0.85);`)
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
          {
            vec2 p = vWPos.xz;
            float t = uTime;
            float dx = cos(p.x * 0.35 + t * 1.1) * 0.042 + cos(p.y * 0.5 + p.x * 0.2 + t * 1.6) * 0.016 + cos((p.x + p.y) * 0.9 - t * 2.2) * 0.0315;
            float dz = cos(p.y * 0.5 + p.x * 0.2 + t * 1.6) * 0.04 + cos((p.x + p.y) * 0.9 - t * 2.2) * 0.0315;
            dx += (vnoise(p * 2.0 + t * 0.6) - 0.5) * 0.18;
            dz += (vnoise(p * 2.0 - t * 0.5 + 17.0) - 0.5) * 0.18;
            vec3 wn = normalize(vec3(-dx, 1.0, -dz));
            normal = normalize((viewMatrix * vec4(wn, 0.0)).xyz);
          }`);
    };
    this.waterUniforms = uniforms;
    const water = new THREE.Mesh(geo, mat);
    water.position.set(0, -3.6, (z0 + z1) / 2);
    water.receiveShadow = true;
    this.scene.add(water);
    this.water = water;
  }

  // ---------------------------------------------------------------- trees + plants
  buildTrees() {
    const r = this.rand;
    const pineGeo = merge([
      { geo: new THREE.ConeGeometry(1.5, 2.2, 8), matrix: mat4(0, 1.6, 0), color: '#2f7a3b' },
      { geo: new THREE.ConeGeometry(1.2, 1.9, 8), matrix: mat4(0, 2.6, 0, 0, 0.4), color: '#3a8c44' },
      { geo: new THREE.ConeGeometry(0.85, 1.6, 8), matrix: mat4(0, 3.5, 0, 0, 0.8), color: '#47a14f' },
      { geo: new THREE.CylinderGeometry(0.18, 0.26, 1.2, 6), matrix: mat4(0, 0.6, 0), color: '#6b4428' },
    ]);
    const roundGeo = merge([
      { geo: new THREE.IcosahedronGeometry(1.4, 1), matrix: mat4(0, 2.5, 0), color: '#4f9b3c' },
      { geo: new THREE.IcosahedronGeometry(0.95, 1), matrix: mat4(0.75, 2.1, 0.3), color: '#5aad45' },
      { geo: new THREE.IcosahedronGeometry(0.9, 1), matrix: mat4(-0.7, 2.2, -0.2), color: '#468f35' },
      { geo: new THREE.CylinderGeometry(0.2, 0.3, 1.8, 6), matrix: mat4(0, 0.9, 0), color: '#6b4428' },
    ]);
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, flatShading: true });
    const spots = [];
    const ok = (x, z) => {
      // keep the play area and the camera's view clear
      if (z > -2 && z < 40 && Math.abs(x) < 25) return false;
      if (z < 2 && z > bridgeEndZ() - 2) return false;            // river
      if (z <= bridgeEndZ() - 2 && z > bridgeEndZ() - 20 && Math.abs(x) < 17) return false; // finish lawn
      for (const s of spots) if ((s.x - x) ** 2 + (s.z - z) ** 2 < 6) return false;
      return true;
    };
    const tries = this.quality.trees;
    for (let i = 0; i < tries; i++) {
      const far = r() < 0.5;
      const x = (r() * 2 - 1) * 140;
      const z = far ? bridgeEndZ() - 3 - r() * 110 : 3 + r() * 110;
      if (!ok(x, z)) continue;
      spots.push({ x, z, s: 0.8 + r() * 0.7, ry: r() * 6.28, kind: r() < 0.55 ? 0 : 1 });
    }
    // a few hand-placed trees that frame the field
    for (const [x, z, k] of [[-27, 6, 0], [-28, 14, 1], [-26.5, 24, 0], [27, 8, 1], [28, 18, 0], [26, 30, 0], [-16, 42, 1], [14, 44, 0], [-6, 46, 0], [6, 47, 1],
      [-19, bridgeEndZ() - 21, 0], [-10, bridgeEndZ() - 23, 1], [11, bridgeEndZ() - 22, 0], [20, bridgeEndZ() - 19, 1]]) {
      spots.push({ x, z, s: 1.1, ry: x, kind: k });
    }
    for (const kind of [0, 1]) {
      const list = spots.filter((s) => s.kind === kind);
      const im = new THREE.InstancedMesh(kind ? roundGeo : pineGeo, mat, list.length);
      const m = new THREE.Matrix4();
      list.forEach((s, i) => {
        const y = this.groundY(s.x, s.z);
        im.setMatrixAt(i, m.compose(new THREE.Vector3(s.x, y - 0.1, s.z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, s.ry, 0)), new THREE.Vector3(s.s, s.s * (0.9 + (i % 5) * 0.06), s.s)));
      });
      im.castShadow = true;
      im.receiveShadow = true;
      this.scene.add(im);
    }

    // rocks
    const rockGeo = new THREE.DodecahedronGeometry(1, 0);
    const rockMat = new THREE.MeshStandardMaterial({ color: '#9a958c', roughness: 0.95, flatShading: true });
    const rocks = new THREE.InstancedMesh(rockGeo, rockMat, 46);
    const m = new THREE.Matrix4();
    for (let i = 0; i < rocks.count; i++) {
      let x, z;
      do {
        x = (r() * 2 - 1) * 60;
        z = r() < 0.5 ? 1 + r() * 50 : bridgeEndZ() - 1 - r() * 40;
      } while ((Math.abs(x) < 23 && z > -1 && z < 36) || (Math.abs(x) < 15 && z < bridgeEndZ() && z > bridgeEndZ() - 18));
      const s = 0.3 + r() * 0.9;
      m.compose(new THREE.Vector3(x, this.groundY(x, z) + s * 0.2, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(r() * 3, r() * 3, r() * 3)), new THREE.Vector3(s * 1.3, s * 0.8, s));
      rocks.setMatrixAt(i, m);
    }
    rocks.castShadow = rocks.receiveShadow = true;
    this.scene.add(rocks);

    // grass tufts and flowers scattered over the lawns
    const tuftGeo = merge([
      { geo: new THREE.ConeGeometry(0.05, 0.45, 3), matrix: mat4(0, 0.22, 0, 0, 0, 0.2), color: '#5f9e3c' },
      { geo: new THREE.ConeGeometry(0.05, 0.38, 3), matrix: mat4(0.08, 0.19, 0.03, 0, 0, -0.35), color: '#6fb048' },
      { geo: new THREE.ConeGeometry(0.05, 0.32, 3), matrix: mat4(-0.07, 0.16, -0.04, 0.3, 0, 0.1), color: '#7cbf52' },
    ]);
    const tufts = new THREE.InstancedMesh(tuftGeo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }), this.quality.tufts);
    const flowerGeo = merge([
      { geo: new THREE.CylinderGeometry(0.015, 0.015, 0.3, 4), matrix: mat4(0, 0.15, 0), color: '#4f8f33' },
      { geo: new THREE.IcosahedronGeometry(0.08, 0), matrix: mat4(0, 0.32, 0), color: '#ffffff' },
    ]);
    const flowers = new THREE.InstancedMesh(flowerGeo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 }), this.quality.flowers);
    const petals = ['#ffd93d', '#ff6b9d', '#ffffff', '#b28dff', '#ff9f43'].map((c) => new THREE.Color(c));
    const placeOnLawn = () => {
      for (;;) {
        const near = r() < 0.72;
        const x = (r() * 2 - 1) * (near ? 34 : 24);
        const z = near ? 0.8 + r() * 44 : bridgeEndZ() - 0.8 - r() * 26;
        const inField = Math.abs(x) < CFG.cols * CFG.tile / 2 + 1.2 && z > CFG.fieldZ0 - 1.4 && z < CFG.fieldZ0 + CFG.rows * CFG.tile + 0.4;
        const inLane = z < 3 && CFG.lanes.some((lx) => Math.abs(x - lx) < 1.8);
        if (!inField && !inLane) return [x, z];
      }
    };
    for (let i = 0; i < tufts.count; i++) {
      const [x, z] = placeOnLawn();
      const s = 0.7 + r() * 0.8;
      tufts.setMatrixAt(i, m.compose(new THREE.Vector3(x, this.groundY(x, z), z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, r() * 6, 0)), new THREE.Vector3(s, s, s)));
    }
    for (let i = 0; i < flowers.count; i++) {
      const [x, z] = placeOnLawn();
      const s = 0.8 + r() * 0.6;
      flowers.setMatrixAt(i, m.compose(new THREE.Vector3(x, this.groundY(x, z), z), new THREE.Quaternion(), new THREE.Vector3(s, s, s)));
      flowers.setColorAt(i, petals[Math.floor(r() * petals.length)]);
    }
    tufts.receiveShadow = flowers.receiveShadow = true;
    this.scene.add(tufts, flowers);
  }

  // matches the hills in bankGeometry closely enough to plant things on them
  groundY(x, z) {
    const smooth = (e0, e1, v) => { const t = Math.min(1, Math.max(0, (v - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };
    const n2 = Math.sin(x * 0.045) * Math.cos(z * 0.06) + Math.sin(x * 0.11 + z * 0.07) * 0.5;
    let keep, fromEdge;
    if (z >= 0) {
      keep = 1 - smooth(26, 44, Math.abs(x)) * 0.999 - smooth(36, 60, z) * (1 - smooth(26, 44, Math.abs(x)));
      fromEdge = z - CFG.shoreZ;
    } else {
      const fz = bridgeEndZ();
      keep = 1 - Math.max(smooth(18, 34, Math.abs(x)), smooth(fz - 18, fz - 36, z));
      fromEdge = fz - z;
    }
    if (fromEdge < 1.5) return 0;
    return (1 - keep) * (Math.max(0, n2) * 7 + Math.max(0, fromEdge - 20) * 0.12 + Math.abs(x) * 0.02);
  }

  // ---------------------------------------------------------------- props
  buildDecor() {
    // a little sawmill cabin beside the start
    const cabin = new THREE.Group();
    const logMat = new THREE.MeshStandardMaterial({ map: this.tex.bark, roughness: 0.9 });
    const logGeo = new THREE.CylinderGeometry(0.22, 0.22, 1, 8);
    logGeo.rotateZ(Math.PI / 2);
    for (let i = 0; i < 7; i++) {
      for (const [x, z, len, ry] of [[0, -2, 5.4, 0], [0, 2, 5.4, 0], [-2.5, 0, 4.4, Math.PI / 2], [2.5, 0, 4.4, Math.PI / 2]]) {
        const l = new THREE.Mesh(logGeo, logMat);
        l.scale.set(len, 1, 1);
        l.rotation.y = ry;
        l.position.set(x, 0.22 + i * 0.4 + (ry ? 0.2 : 0), z);
        l.castShadow = l.receiveShadow = true;
        cabin.add(l);
      }
    }
    const roofMat = new THREE.MeshStandardMaterial({ color: '#c0503a', roughness: 0.7 });
    const roofGeo = new THREE.BoxGeometry(6.4, 0.25, 3.1);
    for (const s of [-1, 1]) {
      const rf = new THREE.Mesh(roofGeo, roofMat);
      rf.position.set(0, 3.55, s * 1.15);
      rf.rotation.x = s * 0.62;
      rf.castShadow = rf.receiveShadow = true;
      cabin.add(rf);
    }
    const gable = new THREE.Shape([new THREE.Vector2(-2.2, 0), new THREE.Vector2(2.2, 0), new THREE.Vector2(0, 1.5)]);
    const gGeo = new THREE.ExtrudeGeometry(gable, { depth: 4.6, bevelEnabled: false });
    gGeo.rotateY(Math.PI / 2);
    gGeo.translate(-2.3, 2.75, 0);
    const gm = new THREE.Mesh(gGeo, new THREE.MeshStandardMaterial({ color: '#8a5a35', roughness: 0.9 }));
    gm.castShadow = true;
    cabin.add(gm);
    const door = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.9, 0.1), new THREE.MeshStandardMaterial({ color: '#5a3820' }));
    door.position.set(0.8, 0.95, 2.22);
    cabin.add(door);
    const win = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.8, 0.1), new THREE.MeshStandardMaterial({ color: '#ffe8a3', emissive: '#ffcf6b', emissiveIntensity: 0.5 }));
    win.position.set(-1.1, 1.5, 2.22);
    cabin.add(win);
    const chim = new THREE.Mesh(new THREE.BoxGeometry(0.6, 1.6, 0.6), new THREE.MeshStandardMaterial({ color: '#8e8a84', roughness: 1 }));
    chim.position.set(1.6, 4, -0.6);
    chim.castShadow = true;
    cabin.add(chim);
    cabin.position.set(-26, 0, 34);
    cabin.rotation.y = 0.5;
    this.scene.add(cabin);
    this.chimney = new THREE.Vector3(1.6, 4.9, -0.6).applyMatrix4(cabin.matrixWorld.compose(cabin.position, cabin.quaternion, cabin.scale));

    // log piles
    const pile = (x, z, ry) => {
      const g = new THREE.Group();
      const cutMat = new THREE.MeshStandardMaterial({ color: '#e0b27a', roughness: 0.8 });
      const geo = new THREE.CylinderGeometry(0.28, 0.28, 3, 10);
      geo.rotateX(Math.PI / 2);
      const rows = [[-0.9, -0.3, 0.3, 0.9], [-0.6, 0, 0.6], [-0.3, 0.3]];
      rows.forEach((row, ri) => row.forEach((px) => {
        const l = new THREE.Mesh(geo, [logMat, cutMat, cutMat]);
        l.position.set(px * 1.05, 0.28 + ri * 0.5, 0);
        l.castShadow = l.receiveShadow = true;
        g.add(l);
      }));
      g.position.set(x, 0, z);
      g.rotation.y = ry;
      this.scene.add(g);
    };
    pile(23.5, 33, 0.3);
    pile(-29, 26, 1.2);
    pile(16, 37, -0.2);

    // stumps around the field, with axes
    const stumpGeo = new THREE.CylinderGeometry(0.45, 0.55, 0.6, 12);
    const stumpMat = [new THREE.MeshStandardMaterial({ map: this.tex.bark }), new THREE.MeshStandardMaterial({ color: '#e3b77f' }), new THREE.MeshStandardMaterial({ color: '#e3b77f' })];
    for (const [x, z] of [[-24.5, 3], [24.5, 3.5], [-24, 19], [24.5, 24], [11, 31], [-13, 31.5]]) {
      const s = new THREE.Mesh(stumpGeo, stumpMat);
      s.position.set(x, 0.3, z);
      s.castShadow = s.receiveShadow = true;
      this.scene.add(s);
    }

    // lamps along the bank
    const lampMat = new THREE.MeshStandardMaterial({ color: '#4a3a2c', roughness: 0.7 });
    const glowMat = new THREE.MeshStandardMaterial({ color: '#fff3c4', emissive: '#ffd36b', emissiveIntensity: 1.2 });
    for (const x of [-9.5, -1, 1, 9.5]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 2.2, 6), lampMat);
      post.position.set(x, 1.1, 1.2);
      post.castShadow = true;
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 8), glowMat);
      bulb.position.set(x, 2.3, 1.2);
      this.scene.add(post, bulb);
    }
  }

  buildFences() {
    // fence along the cliff edge (with gaps for the two bridges) and around the play area
    const postGeo = new THREE.BoxGeometry(0.16, 1, 0.16);
    const railGeo = new THREE.BoxGeometry(1, 0.09, 0.07);
    const mat = new THREE.MeshStandardMaterial({ color: '#a8743f', roughness: 0.85, map: this.tex.plank });
    const posts = [], rails = [];
    const run = (ax, az, bx, bz, skip) => {
      const len = Math.hypot(bx - ax, bz - az);
      const n = Math.max(1, Math.round(len / 2));
      for (let i = 0; i <= n; i++) {
        const t = i / n, x = ax + (bx - ax) * t, z = az + (bz - az) * t;
        if (skip?.(x, z)) continue;
        posts.push(mat4(x, 0.5, z));
        if (i < n) {
          const t2 = (i + 1) / n, x2 = ax + (bx - ax) * t2, z2 = az + (bz - az) * t2;
          if (skip?.(x2, z2) || skip?.((x + x2) / 2, (z + z2) / 2)) continue;
          const ang = Math.atan2(-(z2 - z), x2 - x);
          for (const y of [0.45, 0.82]) rails.push(mat4((x + x2) / 2, y, (z + z2) / 2, 0, ang, 0, Math.hypot(x2 - x, z2 - z), 1, 1));
        }
      }
    };
    const gap = (x) => CFG.lanes.some((lx) => Math.abs(x - lx) < 1.9);
    const X = CFG.bankMaxX + 0.6;
    run(-X, 0.55, X, 0.55, (x) => gap(x));
    run(-X, 0.55, -X, CFG.bankMaxZ + 0.6);
    run(X, 0.55, X, CFG.bankMaxZ + 0.6);
    run(-X, CFG.bankMaxZ + 0.6, X, CFG.bankMaxZ + 0.6);
    // far bank, either side of the finish gates
    const fz = bridgeEndZ() - 0.55;
    run(-16, fz, 16, fz, (x) => gap(x));
    const pi = new THREE.InstancedMesh(postGeo, mat, posts.length);
    posts.forEach((m, i) => pi.setMatrixAt(i, m));
    const ri = new THREE.InstancedMesh(railGeo, mat, rails.length);
    rails.forEach((m, i) => ri.setMatrixAt(i, m));
    pi.castShadow = ri.castShadow = true;
    pi.receiveShadow = ri.receiveShadow = true;
    this.scene.add(pi, ri);
  }

  buildLaneGates() {
    // a little arch at the start of each bridge in the runner's colour
    const colors = ['#2f7bff', '#ff7a1a'];
    const labels = ['YOU', 'ROBO'];
    CFG.lanes.forEach((lx, i) => {
      const g = new THREE.Group();
      const wood = new THREE.MeshStandardMaterial({ map: this.tex.bark, roughness: 0.9 });
      for (const s of [-1, 1]) {
        const p = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.2, 3.4, 10), wood);
        p.position.set(s * 1.55, 1.7, 0);
        p.castShadow = true;
        g.add(p);
      }
      const beam = new THREE.Mesh(new THREE.BoxGeometry(3.7, 0.3, 0.3), wood);
      beam.position.y = 3.3;
      beam.castShadow = true;
      g.add(beam);
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 0.55), new THREE.MeshBasicMaterial({ map: TX.nameTag(labels[i], colors[i]), transparent: true, side: THREE.DoubleSide }));
      // the camera looks north, so the sign faces south (+z)
      sign.position.set(0, 2.85, 0.17);
      g.add(sign);
      // coloured pad
      const pad = new THREE.Mesh(new THREE.CircleGeometry(1.3, 32), new THREE.MeshStandardMaterial({ color: colors[i], roughness: 0.6, transparent: true, opacity: 0.55 }));
      pad.rotation.x = -Math.PI / 2;
      pad.position.set(0, 0.03, 1.6);
      g.add(pad);
      g.position.set(lx, 0, 0.6);
      this.scene.add(g);
    });
  }

  buildFinish() {
    const fz = bridgeEndZ();
    const colors = ['#2f7bff', '#ff7a1a'];
    const wood = new THREE.MeshStandardMaterial({ map: this.tex.bark, roughness: 0.9 });
    const banner = TX.finishBanner('FINISH', '#e94560');
    CFG.lanes.forEach((lx, i) => {
      const g = new THREE.Group();
      for (const s of [-1, 1]) {
        const p = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.24, 4.4, 10), wood);
        p.position.set(s * 1.7, 2.2, 0);
        p.castShadow = true;
        g.add(p);
        // little flag on top
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.2, 6), new THREE.MeshStandardMaterial({ color: '#ddd' }));
        pole.position.set(s * 1.7, 5, 0);
        g.add(pole);
        this.addFlag(g, s * 1.7, 5.35, 0, colors[i]);
      }
      const b = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 0.9), new THREE.MeshStandardMaterial({ map: banner, roughness: 0.6, side: THREE.DoubleSide }));
      b.position.y = 3.95;
      b.castShadow = true;
      g.add(b);
      // checkered finish strip
      const strip = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 0.9), new THREE.MeshStandardMaterial({ map: TX.checkerTexture(), roughness: 0.8 }));
      strip.material.map.repeat.set(4, 1);
      strip.rotation.x = -Math.PI / 2;
      strip.position.set(0, 0.025, 0);
      strip.receiveShadow = true;
      g.add(strip);
      g.position.set(lx, 0, fz - 0.5);
      this.scene.add(g);
    });

    // trophy on a podium between the lanes
    const podium = new THREE.Group();
    const stone = new THREE.MeshStandardMaterial({ color: '#e8e2d6', roughness: 0.6 });
    const base = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.6, 1.0, 24), stone);
    base.position.y = 0.5;
    const gold = new THREE.MeshStandardMaterial({ color: '#ffcc33', metalness: 1, roughness: 0.22, envMapIntensity: 1.5 });
    const cup = new THREE.Mesh(new THREE.LatheGeometry([
      new THREE.Vector2(0, 0), new THREE.Vector2(0.55, 0), new THREE.Vector2(0.55, 0.12), new THREE.Vector2(0.18, 0.2),
      new THREE.Vector2(0.14, 0.7), new THREE.Vector2(0.3, 0.85), new THREE.Vector2(0.75, 1.1), new THREE.Vector2(0.85, 1.9),
      new THREE.Vector2(0.8, 1.92), new THREE.Vector2(0.65, 1.25), new THREE.Vector2(0, 1.2),
    ], 32), gold);
    cup.position.y = 1.0;
    for (const s of [-1, 1]) {
      const h = new THREE.Mesh(new THREE.TorusGeometry(0.33, 0.07, 8, 20, Math.PI * 1.3), gold);
      h.position.set(s * 0.85, 2.55, 0);
      h.rotation.z = s > 0 ? -0.9 : Math.PI + 0.9 - Math.PI * 0.3 + 0.95;
      cup.add(h);
      h.position.y -= 1.0;
    }
    podium.add(base, cup);
    podium.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    podium.position.set(0, 0, fz - 6);
    this.trophy = cup;
    this.scene.add(podium);

    // bunting between the arches
    const pts = [];
    for (let i = 0; i <= 20; i++) {
      const t = i / 20;
      pts.push(new THREE.Vector3(-6 + t * 12, 4.3 - Math.sin(t * Math.PI) * 0.9, fz - 0.5));
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    const rope = new THREE.Mesh(new THREE.TubeGeometry(curve, 30, 0.025, 4), new THREE.MeshStandardMaterial({ color: '#eee' }));
    this.scene.add(rope);
    const tri = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(-0.22, 0, 0), new THREE.Vector3(0.22, 0, 0), new THREE.Vector3(0, -0.45, 0)]);
    tri.computeVertexNormals();
    const bc = ['#e94560', '#ffd93d', '#36c5f0', '#7bd389', '#b28dff'];
    for (let i = 1; i < 12; i++) {
      const p = curve.getPoint(i / 12);
      const f = new THREE.Mesh(tri, new THREE.MeshStandardMaterial({ color: bc[i % bc.length], side: THREE.DoubleSide, roughness: 0.7 }));
      f.position.copy(p);
      this.scene.add(f);
    }
  }

  addFlag(parent, x, y, z, color) {
    const geo = new THREE.PlaneGeometry(0.9, 0.55, 10, 4);
    geo.translate(0.45, 0, 0);
    const f = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color, side: THREE.DoubleSide, roughness: 0.7 }));
    f.position.set(x, y, z);
    f.castShadow = true;
    f.userData.base = geo.attributes.position.array.slice();
    f.userData.phase = Math.random() * 6;
    parent.add(f);
    this.flags.push(f);
  }

  buildMountains() {
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, flatShading: true });
    const r = rng(5);
    const peaks = [];
    for (let i = 0; i < 16; i++) {
      const x = -260 + i * 34 + r() * 20;
      const z = bridgeEndZ() - 170 - r() * 50;
      const h = 45 + r() * 55;
      peaks.push({ x, z, h, w: h * (0.9 + r() * 0.5) });
    }
    for (let i = 0; i < 8; i++) {
      peaks.push({ x: (r() < 0.5 ? -1 : 1) * (190 + r() * 40), z: -60 + i * 30, h: 40 + r() * 40, w: 60 });
    }
    for (const p of peaks) {
      const g = new THREE.ConeGeometry(p.w, p.h, 7, 4);
      const pos = g.attributes.position;
      const col = [];
      for (let i = 0; i < pos.count; i++) {
        const y = pos.getY(i) + p.h / 2;
        const k = y / p.h;
        if (k > 0.05 && k < 0.95) pos.setX(i, pos.getX(i) * (0.9 + r() * 0.2));
        if (k > 0.72) col.push(0.97, 0.98, 1);
        else if (k > 0.35) col.push(0.48, 0.55, 0.62);
        else col.push(0.36, 0.5, 0.4);
      }
      g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      g.computeVertexNormals();
      const m = new THREE.Mesh(g.toNonIndexed(), mat);
      m.geometry.computeVertexNormals();
      m.position.set(p.x, p.h / 2 - 4, p.z);
      m.rotation.y = r() * 3;
      this.scene.add(m);
    }
  }

  buildClouds() {
    const mat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 1, emissive: '#dfe9f5', emissiveIntensity: 0.35, flatShading: true });
    const r = rng(9);
    for (let i = 0; i < 14; i++) {
      const parts = [];
      const n = 4 + Math.floor(r() * 4);
      for (let j = 0; j < n; j++) {
        const s = 3 + r() * 4;
        parts.push({ geo: new THREE.IcosahedronGeometry(s, 1), matrix: mat4((j - n / 2) * 4 + r() * 2, r() * 2, r() * 3, 0, 0, 0, 1, 0.7, 1) });
      }
      const c = new THREE.Mesh(merge(parts), mat);
      c.position.set(-200 + r() * 400, 45 + r() * 25, -60 - r() * 160);
      c.userData.speed = 0.6 + r() * 1.2;
      this.scene.add(c);
      this.clouds.push(c);
    }
  }

  // ---------------------------------------------------------------- per frame
  update(dt, camera) {
    this.time += dt;
    this.waterUniforms.uTime.value = this.time;
    this.sky.position.copy(camera.position);
    for (const c of this.clouds) {
      c.position.x += c.userData.speed * dt;
      if (c.position.x > 230) c.position.x = -230;
    }
    for (const f of this.flags) {
      const p = f.geometry.attributes.position;
      const b = f.userData.base;
      for (let i = 0; i < p.count; i++) {
        const x = b[i * 3];
        p.setZ(i, Math.sin(x * 4 - this.time * 6 + f.userData.phase) * 0.12 * x);
      }
      p.needsUpdate = true;
      f.geometry.computeVertexNormals();
    }
    if (this.trophy) this.trophy.rotation.y += dt * 0.6;
    const t = this.time;
    for (const d of this.ducks) {
      const u = d.userData;
      u.x += u.speed * dt;
      if (u.x > 70) u.x -= 140;
      d.position.set(u.x, -3.55 + Math.sin(t * 2 + u.phase) * 0.06, u.z + Math.sin(t * 0.4 + u.phase) * 0.3);
      d.rotation.set(Math.sin(t * 2.2 + u.phase) * 0.06, Math.PI / 2 + Math.sin(t * 0.7 + u.phase) * 0.15, 0);
    }
    for (const b of this.birds) {
      const u = b.userData;
      u.a += u.sp * dt;
      b.position.set(u.cx + Math.cos(u.a) * u.rad, u.h + Math.sin(u.a * 2) * 1.5, u.cz + Math.sin(u.a) * u.rad * 0.6);
      b.rotation.y = Math.atan2(-Math.sin(u.a), 0.6 * Math.cos(u.a));
      const f = Math.sin(t * 7 + u.flap) * 0.6;
      u.l.rotation.z = f; u.r.rotation.z = -f;
    }
  }
}
