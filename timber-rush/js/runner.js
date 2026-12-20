// A racer: movement rules, the planks it carries, and its speed stats.
// The player and the AI use exactly the same rules; only who steers differs.
import * as THREE from 'three';
import { CFG, clamp } from './config.js';
import { Character } from './characters.js';

export class Runner {
  constructor(scene, { id, name, kind, color, lane, startX, legs = 1 }) {
    this.id = id;
    this.name = name;
    this.color = color;
    this.lane = lane;                 // index into CFG.lanes
    this.laneX = CFG.lanes[lane];
    this.startX = startX;
    this.legs = legs;                 // AI difficulty can slow its legs a little
    this.char = new Character(kind, color);
    scene.add(this.char.root);
    this.pos = new THREE.Vector3();
    this.vel = new THREE.Vector3();
    this.want = new THREE.Vector2();  // steering input, length 0..1
    this.facing = Math.PI;
    this.bridge = null;
    this.reset();
  }

  reset() {
    this.pos.set(this.startX, 0, CFG.startZ);
    this.vel.set(0, 0, 0);
    this.want.set(0, 0);
    this.facing = Math.PI;
    this.stack = 0;
    this.correct = 0;
    this.answered = 0;
    this.racing = false;          // false until its maths is done
    this.finished = false;
    this.lost = false;
    this.cutscene = false;        // walking on its own after the race
    this.finishTime = 0;
    this.collected = 0;
    this.laid = 0;
    this.trips = 0;
    this.distance = 0;
    this.topSpeed = 0;
    this.speed = 0;               // measured, smoothed, m/s
    this.blocked = false;         // standing at the end of the bridge with no wood
    this.onBridge = false;
    this.layCooldown = 0;
    this.quizDoneAt = 0;
    this.inFlight = 0;            // planks still flying onto our back
    this.char.setStack(0);
    this.char.setMood('idle');
    this.char.say(null);
    this.syncMesh(0);
  }

  get maxSpeed() {
    const boost = 1 + this.correct * CFG.boostPerCorrect;
    const load = 1 - this.stack * CFG.loadPenalty;
    return CFG.baseSpeed * boost * load * this.legs;
  }

  // the stack on our back shows what we carry, minus planks still in the air
  refreshStack() { this.char.setStack(Math.max(0, this.stack - this.inFlight)); }

  get kmh() { return this.speed * 3.6; }

  // move one step; events: { collected:[tileIdx], laid:[pos], blocked }
  step(dt, field, bridge, other) {
    const ev = { collected: null, laid: null, finished: false };
    this.layCooldown -= dt;
    const target = new THREE.Vector2(this.want.x, this.want.y);
    if ((!this.racing || this.finished) && !this.cutscene) target.set(0, 0);
    const vmax = this.maxSpeed;
    const ax0 = this.vel.x, az0 = this.vel.z;
    // accelerate toward the wanted velocity
    const dvx = target.x * vmax - this.vel.x, dvz = target.y * vmax - this.vel.z;
    const dl = Math.hypot(dvx, dvz);
    const maxDv = CFG.accel * dt;
    if (dl > maxDv) { this.vel.x += (dvx / dl) * maxDv; this.vel.z += (dvz / dl) * maxDv; }
    else { this.vel.x += dvx; this.vel.z += dvz; }

    const ox = this.pos.x, oz = this.pos.z;
    let nx = ox + this.vel.x * dt, nz = oz + this.vel.z * dt;

    // ---- where may we stand? ----
    const lx = this.laneX, half = CFG.laneHalf;
    const inLaneX = Math.abs(nx - lx) <= half + 0.001;
    const bankEdge = CFG.shoreZ + 0.35;
    this.blocked = false;
    const farZ = CFG.shoreZ - CFG.planks * CFG.plankDepth;
    const farEdge = farZ - 0.35;
    if (bridge.done && oz < farEdge) {
      // on the far bank: free to walk about, but not back into the river beside the bridge
      nx = clamp(nx, -15, 15);
      nz = Math.max(nz, farZ - 22);
      if (nz > farEdge && !inLaneX) nz = farEdge;
    } else if (nz < bankEdge || oz < bankEdge) {
      // over the river: only along our own bridge
      if (oz >= bankEdge && !inLaneX) {
        nz = bankEdge;
        this.vel.z = Math.max(0, this.vel.z);
      } else {
        nx = clamp(nx, lx - half, lx + half);
        const edge = bridge.done ? -Infinity : bridge.edgeZ() + 0.3;
        if (nz < edge) {
          // try to lay a plank
          if (this.stack > 0 && !bridge.done && this.layCooldown <= 0) {
            const p = bridge.lay();
            this.stack--;
            this.laid++;
            this.layCooldown = 0.045;
            this.refreshStack();
            ev.laid = p;
          }
          const edge2 = bridge.done ? -Infinity : bridge.edgeZ() + 0.3;
          if (nz < edge2) {
            nz = edge2;
            this.vel.z = Math.max(0, this.vel.z);
            if (this.stack === 0 && target.y < -0.3) this.blocked = true;
          }
        }
      }
    } else {
      nx = clamp(nx, CFG.bankMinX, CFG.bankMaxX);
      nz = Math.min(nz, CFG.bankMaxZ);
    }
    // reaching the far bank wins
    if (nz < farEdge && bridge.done && !this.finished) { this.finished = true; ev.finished = true; }

    // bump into the other runner
    if (other) {
      const dx = nx - other.pos.x, dz = nz - other.pos.z;
      const d = Math.hypot(dx, dz), min = CFG.radius * 2;
      if (d < min && d > 1e-4) {
        const push = (min - d) * 0.5;
        nx += (dx / d) * push; nz += (dz / d) * push;
        if (nz < bankEdge && nz > farEdge) {
          if (oz >= bankEdge && Math.abs(nx - lx) > half) nz = bankEdge;   // don't get pushed into the river
          else nx = clamp(nx, lx - half, lx + half);
        }
      }
    }

    this.pos.x = nx; this.pos.z = nz;
    this.onBridge = nz < CFG.shoreZ;
    const moved = Math.hypot(nx - ox, nz - oz);
    if (this.racing && !this.finished) this.distance += moved;   // the walk to the trophy doesn't count
    const inst = dt > 0 ? moved / dt : 0;
    this.speed += (inst - this.speed) * (1 - Math.exp(-8 * dt));
    if (this.racing && this.speed > this.topSpeed) this.topSpeed = this.speed;
    // actual velocity after collisions
    if (dt > 0) { this.vel.x = (nx - ox) / dt; this.vel.z = (nz - oz) / dt; }

    // ---- pick up wood ----
    if (this.racing && !this.finished && nz > CFG.fieldZ0 - 1.5) {
      const got = field.collect(nx, nz, CFG.carry - this.stack);
      if (got.length) {
        this.stack += got.length;
        this.collected += got.length;
        ev.collected = got;
      }
    }

    // count a trip each time we step onto the bridge carrying wood
    if (this.onBridge && !this._wasOnBridge && this.stack > 0) this.trips++;
    this._wasOnBridge = this.onBridge;

    this.syncMesh(dt, (this.vel.x - ax0) / Math.max(dt, 1e-3), (this.vel.z - az0) / Math.max(dt, 1e-3));
    return ev;
  }

  syncMesh(dt, accX = 0, accZ = 0) {
    const r = this.char.root;
    r.position.copy(this.pos);
    if (Math.hypot(this.vel.x, this.vel.z) > 0.4) {
      const want = Math.atan2(this.vel.x, this.vel.z);
      let d = want - this.facing;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      this.facing += d * (1 - Math.exp(-14 * dt));
    }
    r.rotation.y = this.facing;
    // acceleration in the runner's own frame, for the stack wobble
    const c = Math.cos(this.facing), s = Math.sin(this.facing);
    const lx = accX * c - accZ * s, lz = accX * s + accZ * c;
    this.char.update(dt, this.speed / (CFG.baseSpeed * 1.2), lx, lz);
  }
}
