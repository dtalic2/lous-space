// Robo's brain. It does its own maths (with a thinking time and the odd
// mistake), then plays by the same rules as you: grab wood, build, go back.
import { CFG, rand } from './config.js';

export class AIBrain {
  constructor(runner, level) {
    this.r = runner;
    this.setLevel(level);
    this.reset();
  }

  setLevel(level) {
    this.lv = CFG.levels[level];
    this.r.legs = this.lv.legs;
  }

  reset() {
    this.state = 'quiz';
    this.target = -1;
    this.goal = 0;
    this.pauseT = 0;
    this.retarget = 0;
    this.quiz = [];
    // plan the maths round: when each answer lands and whether it is right
    let t = 0;
    for (let i = 0; i < CFG.questions; i++) {
      t += rand(...this.lv.think);
      this.quiz.push({ at: t, right: Math.random() < this.lv.acc });
    }
    this.quizIdx = 0;
  }

  // during the maths round; returns 'answer' events for the HUD
  updateQuiz(elapsed) {
    const out = [];
    while (this.quizIdx < this.quiz.length && (this.quiz[this.quizIdx].at <= elapsed || elapsed >= CFG.quizTime)) {
      const q = this.quiz[this.quizIdx++];
      const right = q.at <= CFG.quizTime && q.right;
      this.r.answered++;
      if (right) this.r.correct++;
      out.push({ right, idx: this.quizIdx });
    }
    return out;
  }

  get quizDone() { return this.quizIdx >= this.quiz.length; }

  pickGoal(bridge) {
    const need = CFG.planks - bridge.built;
    const g = rand(...this.lv.greed);
    // take what the bridge still needs, up to what fits on our back
    this.goal = Math.max(1, Math.min(CFG.carry, Math.round(CFG.carry * g), need));
    if (need <= CFG.carry && g > 0.9) this.goal = need;
  }

  chooseTile(field, other) {
    const r = this.r;
    let best = -1, bestScore = Infinity;
    const noise = this.lv.noise;
    for (let i = 0; i < field.n; i++) {
      const eta = field.eta(i);
      const dx = field.x[i] - r.pos.x, dz = field.z[i] - r.pos.z;
      const d = Math.hypot(dx, dz);
      // a tile that will regrow by the time we get there is fine too
      const travel = d / Math.max(1, r.maxSpeed);
      if (eta > travel + 0.3) continue;
      let score = d + (eta > 0 ? 1.5 : 0);
      // lean toward the river when nearly full, so the last tiles are on the way
      const left = this.goal - r.stack;
      if (left <= 4) score += (field.z[i] - CFG.fieldZ0) * 0.35;
      // don't fight over the tile right in front of the player
      if (other && other.racing) {
        const od = Math.hypot(field.x[i] - other.pos.x, field.z[i] - other.pos.z);
        if (od < d * 0.6 && od < 2.5) score += 4;
      }
      score += (Math.sin(i * 12.9898 + this.seed) * 0.5 + 0.5) * noise;
      if (score < bestScore) { bestScore = score; best = i; }
    }
    return best;
  }

  steerTo(x, z, slow = 0) {
    const dx = x - this.r.pos.x, dz = z - this.r.pos.z;
    const d = Math.hypot(dx, dz);
    if (d < 1e-3) { this.r.want.set(0, 0); return d; }
    const k = slow > 0 ? Math.min(1, d / slow) : 1;
    this.r.want.set((dx / d) * k, (dz / d) * k);
    return d;
  }

  update(dt, field, bridge, other) {
    const r = this.r;
    if (!r.racing || r.finished) { r.want.set(0, 0); return; }
    if (this.pauseT > 0) { this.pauseT -= dt; r.want.set(0, 0); return; }
    this.seed = Math.floor(performance.now() / 4000);
    const entryZ = CFG.shoreZ + 1.4;

    switch (this.state) {
      case 'quiz':
        this.pickGoal(bridge);
        this.state = 'collect';
        // fall through
      case 'collect': {
        if (r.stack >= this.goal || r.stack >= CFG.carry || r.stack >= CFG.planks - bridge.built) {
          this.state = 'toBridge';
          break;
        }
        this.retarget -= dt;
        if (this.target < 0 || this.retarget <= 0 || (!field.isReady(this.target) && field.eta(this.target) > 1)) {
          this.target = this.chooseTile(field, other);
          this.retarget = 0.35;
          if (this.lv.pause && Math.random() < this.lv.pause * 0.25) this.pauseT = rand(0.2, 0.6);
        }
        if (this.target >= 0) {
          this.steerTo(field.x[this.target], field.z[this.target]);
        } else {
          // field is bare: head for the middle and wait
          this.steerTo(0, CFG.fieldZ0 + 6, 2);
        }
        break;
      }
      case 'toBridge': {
        if (r.pos.z > entryZ + 0.2 || Math.abs(r.pos.x - r.laneX) > 0.4) {
          // line up with our lane before stepping out
          const d = this.steerTo(r.laneX, entryZ);
          if (d < 0.6) this.state = 'build';
          // pick up anything on the way if we still have room
        } else this.state = 'build';
        break;
      }
      case 'build': {
        const dx = (r.laneX - r.pos.x) * 2;
        r.want.set(Math.max(-1, Math.min(1, dx)), -1);
        const l = Math.hypot(r.want.x, r.want.y);
        r.want.x /= l; r.want.y /= l;
        if (r.stack === 0 && !bridge.done && r.pos.z <= bridge.edgeZ() + 0.6) {
          this.state = 'return';
          if (this.lv.pause) this.pauseT = rand(0.1, 0.5) * this.lv.pause * 4;
        }
        break;
      }
      case 'return': {
        // walk back off the bridge, then go collect again
        if (r.pos.z < entryZ) {
          r.want.set((r.laneX - r.pos.x) * 2, 1);
          const l = Math.hypot(r.want.x, r.want.y);
          r.want.x /= l; r.want.y /= l;
        } else {
          this.pickGoal(bridge);
          this.target = -1;
          this.state = 'collect';
        }
        break;
      }
    }
  }
}
