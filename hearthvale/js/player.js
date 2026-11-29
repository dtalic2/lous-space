// The player: walking, swimming, riding, sailing and flying, plus the camera.
import * as THREE from 'three';
import * as GEN from './gen.js';
import { makePerson, animatePerson, makeTool, makeAnimal, animateAnimal, CLASSES, SKINS, HAIRS } from './characters.js';
import { makeSailboat, makeBiplane } from './buildings.js';
import { pushOut } from './spatial.js';
import { clamp } from './noise.js';

const angLerp = (a, b, t) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * t;

export class Player {
  constructor(game, profile, start) {
    this.game = game;
    this.profile = profile;
    this.pos = new THREE.Vector3(start.x, GEN.groundAt(start.x, start.z), start.z);
    this.vy = 0;
    this.speed = 0;
    this.yaw = start.yaw ?? Math.PI;
    this.onGround = true;
    this.mode = 'walk';
    this.radius = 0.45;
    this.action = null;
    this.cam = { yaw: (start.yaw ?? Math.PI) + Math.PI, pitch: 0.38, dist: 13, look: new THREE.Vector3().copy(this.pos) };
    this.plane = null;
    this.boat = null;
    this.horse = null;
    this.buildModel();
  }

  get cls() { return CLASSES[this.profile.cls] ?? CLASSES.farmer; }

  buildModel() {
    if (this.model) this.game.scene.remove(this.model);
    const c = this.cls;
    const p = this.profile;
    this.model = makePerson({
      seed: 5, skin: SKINS[p.skin ?? 0], hair: HAIRS[p.hair ?? 0], hairStyle: p.hairStyle ?? 'short',
      shirt: p.shirt ?? c.shirt, pants: c.pants, hat: p.crown ? 'crown' : c.hat, cape: c.cape, overalls: c.overalls,
      stripes: c.stripes, robe: c.robe, backpack: c.backpack, goggles: c.goggles, beard: p.beard,
    });
    this.model.position.copy(this.pos);
    this.game.scene.add(this.model);
    this.tool = null;
  }

  setTool(kind) {
    const arm = this.model.userData.rig.armR;
    if (this.tool) { arm.remove(this.tool); this.tool = null; }
    if (kind) { this.tool = makeTool(kind); arm.add(this.tool); }
  }

  // highest walkable surface: the ground, a bridge, a dock or a launch pad
  groundHeight(x, z) {
    let h = GEN.groundAt(x, z);
    for (const p of this.game.platforms) {
      const dx = x - p.x, dz = z - p.z;
      const c = Math.cos(p.rot || 0), s = Math.sin(p.rot || 0);
      const lx = dx * c - dz * s, lz = dx * s + dz * c;
      if (Math.abs(lx) <= p.hw && Math.abs(lz) <= p.hd && p.y > h) h = p.y;
    }
    return h;
  }

  get facing() { return new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw)); }
  get busy() { return !!this.action; }

  startAction(kind, dur, onDone, tool) {
    this.action = { kind, t: 0, dur, onDone };
    this.setTool(tool ?? null);
  }

  update(dt, input, frozen) {
    const g = this.game;
    // camera control
    const c = this.cam;
    c.yaw -= input.look.dx * 0.0055;
    c.pitch = clamp(c.pitch + input.look.dy * 0.0042, 0.06, 1.35);
    c.dist = clamp(c.dist * (1 + input.zoom), 4.5, this.mode === 'plane' ? 80 : 55);

    if (this.action) {
      this.action.t += dt;
      animatePerson(this.model, dt, 0, this.action.kind === 'fish' ? 'idle' : this.action.kind === 'pet' ? 'talk' : 'chop');
      if (this.action.kind === 'fish' && this.tool) this.tool.rotation.x = Math.PI / 2 - 0.9 + Math.sin(this.action.t * 3) * 0.05;
      if (this.action.t >= this.action.dur) {
        const a = this.action;
        this.action = null;
        this.setTool(null);
        a.onDone?.();
      }
      this.speed = 0;
      this.updateCamera(dt);
      return;
    }

    if (this.mode === 'plane') return this.updatePlane(dt, input, frozen);
    if (this.mode === 'rocket') { this.updateCamera(dt); return; }

    // movement relative to the camera
    let mx = frozen ? 0 : input.move.x, my = frozen ? 0 : input.move.y;
    const fx = -Math.sin(c.yaw), fz = -Math.cos(c.yaw);
    const rx = Math.cos(c.yaw), rz = -Math.sin(c.yaw);
    let dx = fx * my + rx * mx, dz = fz * my + rz * mx;
    const mag = Math.hypot(dx, dz);
    const bonus = 1 + (this.cls.bonus.speed ?? 0);
    let top;
    if (this.mode === 'boat') top = 12 * (1 + (this.cls.bonus.boat ?? 0));
    else if (this.mode === 'horse') top = input.running ? 19 : 13;
    else if (this.mode === 'swim') top = 3.4;
    else top = (input.running ? 9.5 : 5.5) * bonus;
    const want = mag > 0.05 ? top * Math.min(1, mag) : 0;
    this.speed += (want - this.speed) * Math.min(1, dt * (this.mode === 'boat' ? 2.2 : 9));
    if (mag > 0.05) this.yaw = angLerp(this.yaw, Math.atan2(dx, dz), Math.min(1, dt * (this.mode === 'boat' ? 3 : 12)));

    const step = this.speed * dt;
    const nx = this.pos.x + Math.sin(this.yaw) * step;
    const nz = this.pos.z + Math.cos(this.yaw) * step;
    this.tryMove(nx, nz, step);

    // keep inside the world
    const lim = GEN.HALF - 6;
    this.pos.x = clamp(this.pos.x, -lim, lim);
    this.pos.z = clamp(this.pos.z, -lim, lim);

    if (this.mode !== 'boat') {
      const p = { x: this.pos.x, z: this.pos.z };
      pushOut(g.colliders, p, this.mode === 'horse' ? 0.9 : this.radius);
      if (this.groundHeight(p.x, p.z) - this.pos.y < 1.2) { this.pos.x = p.x; this.pos.z = p.z; }
    }

    const ground = this.groundHeight(this.pos.x, this.pos.z);
    if (this.mode === 'boat') {
      this.pos.y = 0.05 + Math.sin(g.time * 2) * 0.06;
    } else {
      const deep = ground < -1.15;
      if (deep && this.mode !== 'horse') this.mode = 'swim';
      else if (!deep && this.mode === 'swim') this.mode = 'walk';
      if (this.mode === 'swim') {
        this.pos.y += (-1.1 + Math.sin(g.time * 2.4) * 0.05 - this.pos.y) * Math.min(1, dt * 6);
        this.vy = 0;
      } else {
        if (this.onGround && !frozen && (input.was('Space'))) { this.vy = this.mode === 'horse' ? 8 : 7.2; this.onGround = false; g.audio?.sfx('jump'); }
        this.vy -= 22 * dt;
        this.pos.y += this.vy * dt;
        if (this.pos.y <= ground) { this.pos.y = ground; this.vy = 0; this.onGround = true; }
        else if (this.pos.y - ground > 0.25) this.onGround = false;
      }
    }

    // pose the models
    this.model.rotation.y = this.yaw;
    if (this.mode === 'boat') {
      this.boat.position.set(this.pos.x, this.pos.y, this.pos.z);
      this.boat.rotation.set(Math.sin(g.time * 1.7) * 0.03, this.yaw, Math.sin(g.time * 1.3) * 0.04 - this.speed * 0.004);
      this.model.position.set(this.pos.x, this.pos.y + 0.3, this.pos.z);
      this.model.position.addScaledVector(this.facing, -1.0);
      animatePerson(this.model, dt, 0, 'sit');
      const sail = this.boat.userData.sail;
      if (sail) sail.rotation.y = Math.sin(g.time * 0.6) * 0.15;
      if (this.speed > 4 && Math.random() < dt * 20) {
        const b = this.facing.multiplyScalar(-2.4);
        g.particles.emit('puff', this.pos.x + b.x, 0.2, this.pos.z + b.z, { color: 0xffffff, size: 1.2, grow: 1.5, life: 1.2, alpha: 0.6 });
      }
    } else if (this.mode === 'horse') {
      this.horse.position.set(this.pos.x, this.pos.y, this.pos.z);
      this.horse.rotation.y = this.yaw;
      animateAnimal(this.horse, dt, this.speed * 0.35);
      this.model.position.set(this.pos.x, this.pos.y + 1.05, this.pos.z);
      this.model.position.addScaledVector(this.facing, 0.05);
      animatePerson(this.model, dt, 0, 'sit');
    } else {
      this.model.position.copy(this.pos);
      const st = this.mode === 'swim' ? 'swim' : !this.onGround ? 'jump' : 'walk';
      animatePerson(this.model, dt, this.speed, st);
      if (this.mode === 'swim' && this.speed > 1 && Math.random() < dt * 8) g.particles.emit('puff', this.pos.x, 0.1, this.pos.z, { color: 0xffffff, size: 0.8, grow: 1.2, life: 0.8, alpha: 0.7 });
      if (this.speed > 7 && this.onGround && Math.random() < dt * 6) g.particles.emit('puff', this.pos.x, this.pos.y + 0.1, this.pos.z, { color: 0xd8c8a8, size: 0.7, grow: 1, life: 0.6, alpha: 0.5, vy: 0.5 });
    }
    this.updateCamera(dt);
  }

  tryMove(nx, nz, step) {
    const curG = this.groundHeight(this.pos.x, this.pos.z);
    const ok = (x, z) => {
      if (this.mode === 'boat') return GEN.groundAt(x, z) < -0.45;
      const h = this.groundHeight(x, z);
      if (this.mode === 'horse' && h < -0.7) return false;
      // too steep to walk up?
      return !(h - curG > Math.max(0.65, step * 1.25) && h > this.pos.y + 0.55);
    };
    if (ok(nx, nz)) { this.pos.x = nx; this.pos.z = nz; return; }
    if (ok(nx, this.pos.z)) { this.pos.x = nx; return; }
    if (ok(this.pos.x, nz)) { this.pos.z = nz; return; }
    this.speed *= 0.5;
  }

  updateCamera(dt) {
    const c = this.cam;
    const target = new THREE.Vector3(this.pos.x, this.pos.y + (this.mode === 'horse' ? 2.6 : this.mode === 'boat' ? 1.6 : 1.5), this.pos.z);
    c.look.lerp(target, 1 - Math.exp(-dt * 12));
    const cam = this.game.camera;
    const cp = Math.cos(c.pitch);
    cam.position.set(c.look.x + Math.sin(c.yaw) * cp * c.dist, c.look.y + Math.sin(c.pitch) * c.dist, c.look.z + Math.cos(c.yaw) * cp * c.dist);
    // pull the camera in if a building is in the way
    const dx = cam.position.x - c.look.x, dy = cam.position.y - c.look.y, dz = cam.position.z - c.look.z;
    const full = Math.hypot(dx, dy, dz);
    let allowed = full;
    for (let s = 1.2; s < full; s += 0.6) {
      if (this.insideBuilding(c.look.x + dx / full * s, c.look.y + dy / full * s, c.look.z + dz / full * s)) { allowed = Math.max(1.6, s - 0.8); break; }
    }
    c.cur = c.cur === undefined || allowed < c.cur ? allowed : c.cur + (allowed - c.cur) * Math.min(1, dt * 2.5);
    const k = c.cur / full;
    cam.position.set(c.look.x + dx * k, c.look.y + dy * k, c.look.z + dz * k);
    const floor = Math.max(GEN.groundAt(cam.position.x, cam.position.z), 0) + 0.8;
    if (cam.position.y < floor) cam.position.y = floor;
    cam.lookAt(c.look);
  }

  insideBuilding(x, y, z) {
    let hit = false;
    this.game.colliders.query(x, z, 0.5, (o) => {
      if (hit || o.off || !o.building) return;
      if (y > GEN.groundAt(o.x, o.z) + (o.h ?? 10)) return;
      if (o.r !== undefined) { if (Math.hypot(x - o.x, z - o.z) < o.r) hit = true; return; }
      const c = Math.cos(o.rot || 0), s = Math.sin(o.rot || 0);
      const lx = (x - o.x) * c - (z - o.z) * s, lz = (x - o.x) * s + (z - o.z) * c;
      if (Math.abs(lx) < o.hw + 0.3 && Math.abs(lz) < o.hd + 0.3) hit = true;
    });
    return hit;
  }

  // ---------------------------------------------------------------------
  // Vehicles
  // ---------------------------------------------------------------------
  mountHorse(stableHorse) {
    this.mode = 'horse';
    this.horse = makeAnimal('horse', 7);
    this.game.scene.add(this.horse);
    this.stableHorse = stableHorse;
    if (stableHorse) stableHorse.visible = false;
    this.speed = 0;
  }

  boardBoat(x, z) {
    this.mode = 'boat';
    this.boat = makeSailboat();
    this.game.scene.add(this.boat);
    this.pos.set(x, 0, z);
    this.speed = 0;
    this.game.economy.bump('boat');
  }

  takeOff(x, z, yaw) {
    this.mode = 'plane';
    this.plane = makeBiplane();
    this.game.scene.add(this.plane);
    this.plane.add(this.model);
    this.model.position.set(0, 1.3, 0);
    this.model.rotation.set(0, 0, 0);
    this.model.scale.setScalar(0.85);
    animatePerson(this.model, 0.5, 0, 'sit');
    const ground = GEN.groundAt(x, z);
    this.pos.set(x, Math.max(ground, 0) + 3, z);
    this.yaw = yaw;
    this.flight = { speed: 14, pitch: 0.22, roll: 0, climb: 2.5 };
    this.cam.dist = 22; this.cam.pitch = 0.25;
    this.game.economy.bump('flights');
  }

  updatePlane(dt, input, frozen) {
    const f = this.flight;
    const mx = frozen ? 0 : input.move.x, my = frozen ? 0 : input.move.y;
    const boost = input.running ? 1.5 : 1;
    f.speed += (36 * boost - f.speed) * Math.min(1, dt * 0.6);
    if (f.climb > 0) { f.climb -= dt; }
    const wantPitch = f.climb > 0 ? 0.3 : my * 0.6;
    f.pitch += (wantPitch - f.pitch) * Math.min(1, dt * 2.5);
    f.roll += (mx * 0.75 - f.roll) * Math.min(1, dt * 3);
    this.yaw -= mx * 1.05 * dt;
    const cp = Math.cos(f.pitch);
    this.pos.x += Math.sin(this.yaw) * cp * f.speed * dt;
    this.pos.z += Math.cos(this.yaw) * cp * f.speed * dt;
    this.pos.y += Math.sin(f.pitch) * f.speed * dt;
    const floor = Math.max(GEN.groundAt(this.pos.x, this.pos.z), 0) + 4;
    if (this.pos.y < floor) { this.pos.y = floor; f.pitch = Math.max(f.pitch, 0.15); }
    this.pos.y = Math.min(this.pos.y, 320);
    const lim = GEN.HALF + 300;
    if (Math.abs(this.pos.x) > lim || Math.abs(this.pos.z) > lim) {
      // gently turn back towards the island
      const back = Math.atan2(-this.pos.x, -this.pos.z);
      this.yaw = angLerp(this.yaw, back, dt * 1.2);
    }
    this.plane.position.copy(this.pos);
    this.plane.rotation.set(0, 0, 0);
    this.plane.rotation.order = 'YXZ';
    this.plane.rotation.set(-f.pitch, this.yaw, f.roll);
    this.plane.userData.prop.rotation.z += dt * 40;
    this.speed = f.speed;
    // chase camera
    const c = this.cam;
    c.yaw = angLerp(c.yaw, this.yaw + Math.PI, Math.min(1, dt * 1.5));
    c.look.lerp(new THREE.Vector3(this.pos.x, this.pos.y + 2, this.pos.z), 1 - Math.exp(-dt * 10));
    const cam = this.game.camera;
    const cpp = Math.cos(c.pitch);
    cam.position.set(c.look.x + Math.sin(c.yaw) * cpp * c.dist, c.look.y + Math.sin(c.pitch) * c.dist, c.look.z + Math.cos(c.yaw) * cpp * c.dist);
    const fl = Math.max(GEN.groundAt(cam.position.x, cam.position.z), 0) + 1.5;
    if (cam.position.y < fl) cam.position.y = fl;
    cam.lookAt(c.look);
    if (Math.random() < dt * 12) {
      const b = this.facing.multiplyScalar(-3.5);
      this.game.particles.emit('puff', this.pos.x + b.x, this.pos.y + 1.6, this.pos.z + b.z, { color: 0xffffff, size: 1.0, grow: 2, life: 1.4, alpha: 0.5 });
    }
  }

  // leave whatever you are riding. Returns a message if you can't.
  dismount() {
    const g = this.game;
    if (this.mode === 'horse') {
      g.scene.remove(this.horse);
      this.horse = null;
      if (this.stableHorse) this.stableHorse.visible = true;
      this.mode = 'walk';
      this.model.position.copy(this.pos);
      return null;
    }
    if (this.mode === 'boat') {
      // find dry land close by
      let best = null;
      for (let r = 2; r <= 10 && !best; r += 1) {
        for (let a = 0; a < 16; a++) {
          const x = this.pos.x + Math.cos((a / 16) * Math.PI * 2) * r, z = this.pos.z + Math.sin((a / 16) * Math.PI * 2) * r;
          if (this.groundHeight(x, z) > 0.3 && GEN.slopeAt(x, z) < 0.8) { best = [x, z]; break; }
        }
      }
      if (!best) return 'Sail closer to the shore to get off.';
      g.scene.remove(this.boat);
      this.boat = null;
      this.mode = 'walk';
      this.pos.set(best[0], this.groundHeight(best[0], best[1]), best[1]);
      return null;
    }
    if (this.mode === 'plane') {
      const h = GEN.groundAt(this.pos.x, this.pos.z);
      if (h < 0.5) return 'Fly over land to land the plane.';
      if (GEN.slopeAt(this.pos.x, this.pos.z) > 0.7) return 'Too steep here. Find flatter ground to land.';
      this.plane.remove(this.model);
      g.scene.remove(this.plane);
      this.plane = null;
      this.model.scale.setScalar(1);
      g.scene.add(this.model);
      this.mode = 'walk';
      this.pos.y = this.groundHeight(this.pos.x, this.pos.z) + 2;
      this.vy = 0;
      this.cam.dist = 13; this.cam.pitch = 0.38;
      return null;
    }
    return null;
  }
}
