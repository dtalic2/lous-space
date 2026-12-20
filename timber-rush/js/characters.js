// The two racers: a lumberjack kid (you) and Robo (the AI). Both are built from
// simple shapes and animated in code. Each carries its planks stacked on its back.
import * as THREE from 'three';
import { CFG } from './config.js';
import { bubbleCanvas, drawBubble, nameTag } from './textures.js';

function plaid(c1, c2, c3) {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = c1; g.fillRect(0, 0, 64, 64);
  g.globalAlpha = 0.55;
  g.fillStyle = c2;
  g.fillRect(0, 8, 64, 16); g.fillRect(8, 0, 16, 64);
  g.globalAlpha = 0.5;
  g.fillStyle = c3;
  g.fillRect(0, 40, 64, 4); g.fillRect(40, 0, 4, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(2, 2);
  t.magFilter = THREE.NearestFilter;
  return t;
}

function roundedBox(w, h, d, r = 0.08) {
  const s = new THREE.Shape();
  const x = -w / 2 + r, y = -h / 2 + r, ww = w - 2 * r, hh = h - 2 * r;
  s.moveTo(x, y);
  s.lineTo(x + ww, y); s.quadraticCurveTo(x + ww + r, y, x + ww + r, y + r);
  s.lineTo(x + ww + r, y + hh); s.quadraticCurveTo(x + ww + r, y + hh + r, x + ww, y + hh + r);
  s.lineTo(x, y + hh + r); s.quadraticCurveTo(x - r, y + hh + r, x - r, y + hh);
  s.lineTo(x - r, y + r - r + r); s.quadraticCurveTo(x - r, y, x, y);
  const geo = new THREE.ExtrudeGeometry(s, { depth: d - 2 * r, bevelEnabled: true, bevelThickness: r, bevelSize: r * 0.999, bevelSegments: 3, curveSegments: 4 });
  geo.translate(0, 0, -(d - 2 * r) / 2);
  geo.computeVertexNormals();
  return geo;
}

const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.65, ...o });

export class Character {
  constructor(kind, color) {
    this.kind = kind;
    this.color = color;
    this.root = new THREE.Group();
    this.body = new THREE.Group();
    this.root.add(this.body);
    this.phase = Math.random() * 6;
    this.mood = 'idle';
    this.moodT = 0;
    this.time = 0;
    this.sway = new THREE.Vector2();
    this.swayV = new THREE.Vector2();

    if (kind === 'kid') this.buildKid(); else this.buildRobot();
    this.buildStack();
    this.root.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });

    // floating name tag
    const tag = new THREE.Sprite(new THREE.SpriteMaterial({ map: nameTag(kind === 'kid' ? 'YOU' : 'ROBO', color), depthWrite: false, transparent: true }));
    tag.scale.set(1.3, 0.33, 1);
    tag.position.y = 2.55;
    tag.renderOrder = 10;
    this.tag = tag;
    this.root.add(tag);

    // thought bubble used during the maths round
    const { c, g } = bubbleCanvas();
    this.bubbleCanvas = c; this.bubbleCtx = g;
    this.bubbleTex = new THREE.CanvasTexture(c);
    this.bubbleTex.colorSpace = THREE.SRGBColorSpace;
    this.bubble = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.bubbleTex, depthWrite: false, transparent: true }));
    this.bubble.scale.set(1.5, 0.94, 1);
    this.bubble.position.y = 3.3;
    this.bubble.visible = false;
    this.bubble.renderOrder = 11;
    this.root.add(this.bubble);
  }

  say(text, opts) {
    if (!text) { this.bubble.visible = false; return; }
    drawBubble(this.bubbleCanvas, this.bubbleCtx, text, opts);
    this.bubbleTex.needsUpdate = true;
    this.bubble.visible = true;
  }

  limb(radius, length, mat) {
    // pivot at the top so it can swing from the shoulder or hip
    const pivot = new THREE.Group();
    const m = new THREE.Mesh(new THREE.CapsuleGeometry(radius, length, 4, 10), mat);
    m.position.y = -length / 2 - radius * 0.2;
    pivot.add(m);
    pivot.userData.mesh = m;
    return pivot;
  }

  buildKid() {
    const skin = std('#f2c29b', { roughness: 0.7 });
    const jeans = std('#2b4c8c', { roughness: 0.85 });
    const shirt = new THREE.MeshStandardMaterial({ map: plaid('#2f7bff', '#0f2f6e', '#ffffff'), roughness: 0.85 });
    const boots = std('#5a3a22', { roughness: 0.8 });
    const hat = std('#ffd23d', { roughness: 0.9 });
    const b = this.body;

    // legs
    this.legL = this.limb(0.13, 0.42, jeans); this.legL.position.set(-0.15, 0.72, 0);
    this.legR = this.limb(0.13, 0.42, jeans); this.legR.position.set(0.15, 0.72, 0);
    for (const l of [this.legL, this.legR]) {
      const boot = new THREE.Mesh(roundedBox(0.24, 0.16, 0.36, 0.06), boots);
      boot.position.set(0, -0.68, 0.06);
      l.add(boot);
      b.add(l);
    }
    // torso
    const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.3, 0.38, 6, 14), shirt);
    torso.position.y = 1.08;
    torso.scale.set(1, 1, 0.78);
    b.add(torso);
    const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.305, 0.305, 0.09, 16), std('#4a2e1c'));
    belt.position.y = 0.86; belt.scale.z = 0.8;
    const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.08, 0.04), std('#ffd23d', { metalness: 0.8, roughness: 0.3 }));
    buckle.position.set(0, 0.86, 0.25);
    b.add(belt, buckle);
    // arms
    this.armL = this.limb(0.095, 0.38, shirt); this.armL.position.set(-0.4, 1.32, 0);
    this.armR = this.limb(0.095, 0.38, shirt); this.armR.position.set(0.4, 1.32, 0);
    for (const a of [this.armL, this.armR]) {
      const hand = new THREE.Mesh(new THREE.SphereGeometry(0.1, 12, 8), skin);
      hand.position.y = -0.6;
      a.add(hand);
      b.add(a);
    }
    // head
    const head = new THREE.Group();
    head.position.y = 1.72;
    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.34, 24, 16), skin);
    skull.scale.set(1, 0.98, 0.94);
    head.add(skull);
    const eyeW = std('#ffffff', { roughness: 0.3 });
    const eyeB = std('#1d1d2c', { roughness: 0.2 });
    for (const s of [-1, 1]) {
      const e = new THREE.Mesh(new THREE.SphereGeometry(0.065, 12, 8), eyeW);
      e.position.set(s * 0.12, 0.04, 0.29);
      e.scale.z = 0.6;
      const p = new THREE.Mesh(new THREE.SphereGeometry(0.04, 10, 8), eyeB);
      p.position.set(0, 0, 0.04);
      e.add(p);
      head.add(e);
      const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 8), std('#ff9a9a', { transparent: true, opacity: 0.6 }));
      cheek.position.set(s * 0.2, -0.07, 0.26);
      cheek.scale.z = 0.3;
      head.add(cheek);
      const ear = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 8), skin);
      ear.position.set(s * 0.33, 0, 0);
      ear.scale.x = 0.6;
      head.add(ear);
    }
    const smile = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.018, 6, 12, Math.PI), std('#7a2e2e'));
    smile.position.set(0, -0.1, 0.31);
    smile.rotation.z = Math.PI;
    head.add(smile);
    this.mouth = smile;
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 8), std('#e9a982'));
    nose.position.set(0, -0.02, 0.33);
    head.add(nose);
    // beanie
    const beanie = new THREE.Mesh(new THREE.SphereGeometry(0.36, 22, 12, 0, Math.PI * 2, 0, Math.PI / 2), hat);
    beanie.position.y = 0.06;
    beanie.scale.set(1, 0.9, 1);
    const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.335, 0.06, 8, 24), hat);
    cuff.rotation.x = Math.PI / 2;
    cuff.position.y = 0.07;
    const pom = new THREE.Mesh(new THREE.IcosahedronGeometry(0.1, 1), std('#ffffff', { roughness: 1 }));
    pom.position.y = 0.4;
    head.add(beanie, cuff, pom);
    this.head = head;
    b.add(head);
  }

  buildRobot() {
    const shell = std('#ff7a1a', { metalness: 0.35, roughness: 0.35 });
    const metal = std('#c9ced6', { metalness: 0.85, roughness: 0.3 });
    const dark = std('#2a2f3a', { metalness: 0.4, roughness: 0.4 });
    const glow = new THREE.MeshStandardMaterial({ color: '#7ff6ff', emissive: '#35e0ff', emissiveIntensity: 2.2 });
    this.glowMat = glow;
    const b = this.body;

    this.legL = this.limb(0.11, 0.44, metal); this.legL.position.set(-0.17, 0.72, 0);
    this.legR = this.limb(0.11, 0.44, metal); this.legR.position.set(0.17, 0.72, 0);
    for (const l of [this.legL, this.legR]) {
      const foot = new THREE.Mesh(roundedBox(0.26, 0.15, 0.38, 0.06), shell);
      foot.position.set(0, -0.68, 0.06);
      const knee = new THREE.Mesh(new THREE.SphereGeometry(0.12, 12, 8), dark);
      knee.position.y = -0.34;
      l.add(foot, knee);
      b.add(l);
    }
    const torso = new THREE.Mesh(roundedBox(0.66, 0.66, 0.46, 0.14), shell);
    torso.position.y = 1.1;
    b.add(torso);
    const panel = new THREE.Mesh(roundedBox(0.36, 0.22, 0.05, 0.04), dark);
    panel.position.set(0, 1.16, 0.23);
    b.add(panel);
    for (let i = 0; i < 3; i++) {
      const led = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 6), i === 1 ? glow : std(['#7bd389', '#7ff6ff', '#ffd93d'][i], { emissive: ['#3fbf5a', '#35e0ff', '#ffb800'][i], emissiveIntensity: 1.6 }));
      led.position.set(-0.09 + i * 0.09, 1.16, 0.265);
      b.add(led);
    }
    const waist = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.27, 0.16, 16), dark);
    waist.position.y = 0.76;
    b.add(waist);

    this.armL = this.limb(0.085, 0.4, metal); this.armL.position.set(-0.44, 1.32, 0);
    this.armR = this.limb(0.085, 0.4, metal); this.armR.position.set(0.44, 1.32, 0);
    for (const a of [this.armL, this.armR]) {
      const sh = new THREE.Mesh(new THREE.SphereGeometry(0.14, 14, 10), shell);
      a.add(sh);
      const hand = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 8), dark);
      hand.position.y = -0.62;
      a.add(hand);
      b.add(a);
    }

    const head = new THREE.Group();
    head.position.y = 1.74;
    const skull = new THREE.Mesh(roundedBox(0.62, 0.5, 0.5, 0.14), std('#f2f4f7', { metalness: 0.2, roughness: 0.3 }));
    head.add(skull);
    const visor = new THREE.Mesh(roundedBox(0.5, 0.26, 0.06, 0.06), dark);
    visor.position.set(0, 0.02, 0.24);
    head.add(visor);
    this.eyes = [];
    for (const s of [-1, 1]) {
      const e = new THREE.Mesh(new THREE.CapsuleGeometry(0.035, 0.06, 4, 8), glow);
      e.position.set(s * 0.11, 0.03, 0.28);
      head.add(e);
      this.eyes.push(e);
      const ear = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.06, 14), shell);
      ear.rotation.z = Math.PI / 2;
      ear.position.set(s * 0.33, 0, 0);
      head.add(ear);
    }
    const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.3, 6), metal);
    ant.position.y = 0.38;
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.06, 12, 8), new THREE.MeshStandardMaterial({ color: '#ff4b4b', emissive: '#ff2020', emissiveIntensity: 2 }));
    bulb.position.y = 0.55;
    this.bulb = bulb;
    head.add(ant, bulb);
    this.head = head;
    b.add(head);
  }

  buildStack() {
    // planks strapped to the back
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.06, 0.34), std('#4a3a2c'));
    frame.position.set(0, 0.92, -0.42);
    this.body.add(frame);
    this.stackRoot = new THREE.Group();
    this.stackRoot.position.set(0, 0.96, -0.42);
    this.body.add(this.stackRoot);
    const geo = new THREE.BoxGeometry(0.88, 0.1, 0.34);
    geo.translate(0, 0.05, 0);
    const mat = new THREE.MeshStandardMaterial({ color: '#c98d52', roughness: 0.75 });
    this.stackMesh = new THREE.InstancedMesh(geo, mat, CFG.carry);
    this.stackMesh.count = 0;
    this.stackMesh.castShadow = true;
    this.stackMesh.frustumCulled = false;
    const c = new THREE.Color();
    this.stackJitter = [];
    for (let i = 0; i < CFG.carry; i++) {
      const v = 0.8 + Math.random() * 0.3;
      this.stackMesh.setColorAt(i, c.setRGB(v, v * 0.95, v * 0.9));
      this.stackJitter.push({ x: (Math.random() - 0.5) * 0.06, r: (Math.random() - 0.5) * 0.12 });
    }
    this.stackRoot.add(this.stackMesh);
    this.stackCount = 0;
    this.stackPop = 0;
    this._m = new THREE.Matrix4();
    this._q = new THREE.Quaternion();
    this._e = new THREE.Euler();
    this._v = new THREE.Vector3();
    this._s = new THREE.Vector3(1, 1, 1);
  }

  setStack(n) {
    if (n > this.stackCount) this.stackPop = 1;
    this.stackCount = n;
    this.stackMesh.count = n;
  }

  // world position of the top of the stack (where flying planks go)
  stackTop(out) {
    this._v.set(0, 0.1 + this.stackCount * 0.105, 0);
    return out.copy(this._v).applyMatrix4(this.stackRoot.matrixWorld);
  }

  setMood(m, t = 0) { this.mood = m; this.moodT = t; }

  // speed01: 0..1 how fast we're running; accel: local x/z acceleration for the stack sway
  update(dt, speed01, accelX, accelZ) {
    this.time += dt;
    const t = this.time;
    const run = Math.min(1, speed01);
    this.phase += dt * (4 + run * 9);
    const s = Math.sin(this.phase);
    const swing = 0.95 * run;
    let bodyY = Math.abs(Math.cos(this.phase)) * 0.12 * run;
    let lean = 0.22 * run;
    let armL = -s * swing, armR = s * swing, legL = s * swing * 0.9, legR = -s * swing * 0.9;
    let armLz = -0.08, armRz = 0.08, headTilt = 0, headNod = 0;

    if (run < 0.05) {
      // idle breathing
      bodyY = Math.sin(t * 2.2) * 0.015;
      armL = Math.sin(t * 2.2) * 0.04; armR = -armL;
      legL = legR = 0;
      lean = 0;
    }
    if (this.mood === 'think') {
      armR = -2.2; armRz = -0.55;          // hand to chin
      headTilt = Math.sin(t * 1.5) * 0.12 + 0.15;
      headNod = 0.1;
    } else if (this.mood === 'cheer') {
      const j = Math.abs(Math.sin(t * 7));
      bodyY = j * 0.35;
      // arms up in a V, waving
      armL = -0.25; armR = -0.25;
      armLz = -2.55 + Math.sin(t * 14) * 0.25; armRz = 2.55 - Math.sin(t * 14) * 0.25;
      legL = legR = -j * 0.3;
      lean = 0;
      headNod = -0.2;
    } else if (this.mood === 'sad') {
      bodyY = 0; lean = 0.05;
      armL = 0.1; armR = 0.1; armLz = -0.02; armRz = 0.02;
      headNod = 0.45;
      legL = legR = 0;
    } else if (this.mood === 'stuck') {
      // looking around, arms out
      headTilt = Math.sin(t * 6) * 0.35;
      armLz = -1.1; armRz = 1.1;
    }
    this.moodT -= dt;

    const k = 1 - Math.exp(-14 * dt);
    const L = (o, x, z = null) => { o.rotation.x += (x - o.rotation.x) * k; if (z !== null) o.rotation.z += (z - o.rotation.z) * k; };
    L(this.armL, armL, armLz); L(this.armR, armR, armRz); L(this.legL, legL); L(this.legR, legR);
    this.body.position.y += (bodyY - this.body.position.y) * k;
    this.body.rotation.x += (lean - this.body.rotation.x) * k;
    this.head.rotation.z += (headTilt - this.head.rotation.z) * k;
    this.head.rotation.x += (headNod - this.head.rotation.x) * k;

    // the stack wobbles like a spring when you speed up or turn
    const kS = 40, dS = 7;
    this.swayV.x += (-accelX * 0.004 - this.sway.x * kS - this.swayV.x * dS) * dt;
    this.swayV.y += (-accelZ * 0.004 - this.sway.y * kS - this.swayV.y * dS) * dt;
    this.sway.x += this.swayV.x * dt;
    this.sway.y += this.swayV.y * dt;
    this.stackPop = Math.max(0, this.stackPop - dt * 6);
    const n = this.stackCount;
    for (let i = 0; i < n; i++) {
      const h = (i + 1) / CFG.carry;
      const j = this.stackJitter[i];
      const runWob = Math.sin(this.phase * 2 + i * 0.3) * 0.012 * run * h * 4;
      this._e.set(this.sway.y * h * 2.2, j.r, -this.sway.x * h * 2.2);
      this._q.setFromEuler(this._e);
      const pop = i === n - 1 ? 1 + this.stackPop * 0.35 : 1;
      this._s.set(pop, pop, pop);
      this._v.set(j.x + this.sway.x * h * h * 3 + runWob, i * 0.105, this.sway.y * h * h * 3);
      this._m.compose(this._v, this._q, this._s);
      this.stackMesh.setMatrixAt(i, this._m);
    }
    this.stackMesh.instanceMatrix.needsUpdate = true;

    if (this.kind === 'robot') {
      const blink = (t % 3.2) < 0.12 ? 0.15 : 1;
      for (const e of this.eyes) e.scale.y = blink;
      this.bulb.material.emissiveIntensity = 1.2 + Math.sin(t * 6) * 0.9;
    } else if (this.mouth) {
      this.mouth.scale.y = this.mood === 'sad' ? -0.7 : 1;
    }
  }
}
