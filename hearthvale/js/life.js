// Villagers, travellers, animals, birds and other moving things.
import * as THREE from 'three';
import * as GEN from './gen.js';
import { makePerson, animatePerson, makeAnimal, animateAnimal, makeBird, SKINS } from './characters.js';
import { NPCS } from './content.js';
import { mulberry32 } from './noise.js';

const tagCache = new Map();
export function nameTag(text, sub) {
  const c = document.createElement('canvas');
  const g = c.getContext('2d');
  const font = '600 30px "Iowan Old Style", Palatino, Georgia, serif';
  g.font = font;
  const w = Math.ceil(g.measureText(text).width) + 36;
  c.width = Math.max(w, 64); c.height = sub ? 76 : 48;
  g.font = font;
  g.fillStyle = 'rgba(40,28,18,0.62)';
  const r = 18;
  g.beginPath();
  if (g.roundRect) g.roundRect(0, 0, c.width, 48, r); else g.rect(0, 0, c.width, 48);
  g.fill();
  g.fillStyle = '#fff6e4';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(text, c.width / 2, 25);
  if (sub) { g.font = 'italic 22px Georgia, serif'; g.fillStyle = '#ffe9b0'; g.fillText(sub, c.width / 2, 64); }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  // constant size on screen, however near or far
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthWrite: false, transparent: true, sizeAttenuation: false }));
  const k = 0.026 / 48;
  s.scale.set(c.width * k, c.height * k, 1);
  s.renderOrder = 10;
  return s;
}

function markerSprite(ch, color) {
  const key = ch + color;
  let mat = tagCache.get(key);
  if (!mat) {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d');
    g.fillStyle = color;
    g.strokeStyle = '#4a3010';
    g.lineWidth = 5;
    g.font = '900 54px Georgia, serif';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.strokeText(ch, 32, 34);
    g.fillText(ch, 32, 34);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    mat = new THREE.SpriteMaterial({ map: t, depthWrite: false, transparent: true, sizeAttenuation: false });
    tagCache.set(key, mat);
  }
  const s = new THREE.Sprite(mat);
  s.scale.set(0.045, 0.045, 1);
  s.renderOrder = 11;
  return s;
}

export class Life {
  constructor(game, villageData) {
    this.game = game;
    this.npcs = [];
    this.animals = [];
    this.birds = [];
    this.rng = mulberry32(GEN.SEED + 99);
    const vmap = Object.fromEntries(GEN.VILLAGES.map((v) => [v.id, v]));

    for (const def of NPCS) {
      const look = { ...def.look, skin: SKINS[def.look.skin ?? 0], seed: def.id.length * 13 };
      const model = makePerson(look);
      let home;
      if (def.road !== undefined) {
        const road = GEN.ROADS[def.road];
        home = road.pts[0];
      } else if (def.village) {
        const v = vmap[def.village];
        home = [v.x + def.at[0], v.z + def.at[1]];
      } else home = def.at;
      const npc = {
        def, id: def.id, name: def.name, model,
        x: home[0], z: home[1], home, yaw: this.rng() * 6, speed: 0,
        target: null, wait: this.rng() * 4, talking: false,
        road: def.road !== undefined ? { pts: GEN.ROADS[def.road].pts, i: 0, dir: 1, pause: 0 } : null,
        tag: nameTag(def.name, def.trader ? 'Trader' : def.road !== undefined ? 'Traveller' : null),
        marker: null, markerType: null,
      };
      npc.tag.position.y = (look.scale ?? 1) * 2.45 + 0.35;
      model.add(npc.tag);
      model.position.set(npc.x, GEN.groundAt(npc.x, npc.z), npc.z);
      game.scene.add(model);
      this.npcs.push(npc);
    }

    for (const a of villageData.animals) {
      const model = makeAnimal(a.kind, Math.floor(this.rng() * 1000));
      const an = { ...a, model, home: a.home ?? [a.x, a.z], yaw: this.rng() * 6, speed: 0, target: null, wait: this.rng() * 5, petted: 0 };
      model.position.set(a.x, a.water ? 0 : GEN.groundAt(a.x, a.z), a.z);
      game.scene.add(model);
      this.animals.push(an);
    }

    // flocks of birds over the land, and gulls on the coast
    for (let f = 0; f < 7; f++) {
      const gull = f >= 4;
      const cx = gull ? [480, -600, 300][f - 4] : (this.rng() - 0.5) * 900;
      const cz = gull ? [140, -40, 560][f - 4] : (this.rng() - 0.5) * 900;
      const flock = { cx, cz, r: 60 + this.rng() * 80, h: 45 + this.rng() * 30, a: this.rng() * 6, speed: 0.12 + this.rng() * 0.08, birds: [] };
      for (let i = 0; i < 5; i++) {
        const b = makeBird(gull ? 0xf4f4f0 : 0x3a3530);
        b.scale.setScalar(gull ? 2.2 : 1.6);
        game.scene.add(b);
        flock.birds.push({ m: b, off: [(i % 2 ? 1 : -1) * Math.ceil(i / 2) * 3, -Math.ceil(i / 2) * 2.5], ph: this.rng() * 6 });
      }
      this.birds.push(flock);
    }
  }

  setMarker(npc, type) {
    if (npc.markerType === type) return;
    if (npc.marker) { npc.model.remove(npc.marker); npc.marker = null; }
    npc.markerType = type;
    if (type) {
      npc.marker = markerSprite(type === 'turnin' ? '?' : '!', type === 'turnin' ? '#7fe07a' : '#ffd23a');
      npc.marker.position.y = npc.tag.position.y + 0.7;
      npc.model.add(npc.marker);
    }
  }

  nearestNpc(x, z, reach) {
    let best = null, bd = reach;
    for (const n of this.npcs) {
      const d = Math.hypot(n.x - x, n.z - z);
      if (d < bd) { bd = d; best = n; }
    }
    return best;
  }

  nearestAnimal(x, z, reach) {
    let best = null, bd = reach;
    for (const a of this.animals) {
      if (!a.model.visible) continue;
      const d = Math.hypot(a.model.position.x - x, a.model.position.z - z);
      if (d < bd) { bd = d; best = a; }
    }
    return best;
  }

  update(dt, player) {
    const px = player.pos.x, pz = player.pos.z;
    const t = this.game.time;

    for (const n of this.npcs) {
      const dist = Math.hypot(n.x - px, n.z - pz);
      const near = dist < 170;
      n.model.visible = near;
      if (!near && !n.road) continue;
      n.tag.visible = dist < 24;
      if (n.marker) { n.marker.visible = dist < 90; n.marker.position.y = n.tag.position.y + 0.75 + Math.sin(t * 3) * 0.1; }

      let state = 'idle';
      if (n.talking) {
        n.speed = 0;
        const want = Math.atan2(px - n.x, pz - n.z);
        n.yaw += Math.atan2(Math.sin(want - n.yaw), Math.cos(want - n.yaw)) * Math.min(1, dt * 6);
        state = 'talk';
      } else if (n.road) {
        this.walkRoad(n, dt);
        state = n.speed > 0.1 ? 'walk' : 'idle';
      } else {
        this.wander(n, dt, n.def.roam ?? 5, n.def.kid ? 2.6 : 1.3);
        state = n.speed > 0.1 ? 'walk' : (dist < 7 && Math.sin(t * 0.7 + n.x) > 0.6 ? 'wave' : 'idle');
      }
      if (near) {
        n.model.position.set(n.x, GEN.groundAt(n.x, n.z), n.z);
        n.model.rotation.y = n.yaw;
        if (dist < 90) animatePerson(n.model, dt, n.speed, state);
      }
    }

    for (const a of this.animals) {
      const dx = a.model.position.x - px, dz = a.model.position.z - pz;
      const dist = Math.hypot(dx, dz);
      const near = dist < 140;
      a.model.visible = near;
      if (!near) continue;
      a.x = a.model.position.x; a.z = a.model.position.z;
      // shy animals run from you
      const shy = a.kind === 'deer' || a.kind === 'rabbit' || a.kind === 'fox';
      if (shy && dist < 7 && player.speed > 3.5) {
        a.target = [a.x + (dx / dist) * 14, a.z + (dz / dist) * 14];
        a.run = 1.6;
      }
      const sp = { sheep: 1, cow: 0.8, chicken: 1.4, duck: 0.8, deer: 2.4, goat: 1.2, camel: 1.1, fox: 2.6, rabbit: 2.2, horse: 1.4 }[a.kind] ?? 1;
      if (a.petted > 0) { a.petted -= dt; a.speed = 0; const want = Math.atan2(px - a.x, pz - a.z); a.yaw += Math.atan2(Math.sin(want - a.yaw), Math.cos(want - a.yaw)) * Math.min(1, dt * 5); }
      else this.wander(a, dt, a.roam, sp * (a.run ? 3 : 1), a.water);
      if (a.run) { a.run -= dt; if (a.run <= 0) a.run = 0; }
      const y = a.water ? 0 : GEN.groundAt(a.x, a.z);
      a.model.position.set(a.x, y, a.z);
      a.model.rotation.y = a.yaw;
      if (dist < 80) animateAnimal(a.model, dt, a.speed);
    }

    for (const f of this.birds) {
      f.a += f.speed * dt;
      const bx = f.cx + Math.cos(f.a) * f.r, bz = f.cz + Math.sin(f.a) * f.r;
      const heading = Math.atan2(-Math.sin(f.a), Math.cos(f.a));
      const groundY = Math.max(0, GEN.groundAt(bx, bz));
      for (const b of f.birds) {
        const ox = b.off[0], oz = b.off[1];
        const x = bx + ox * Math.cos(heading) + oz * Math.sin(heading);
        const z = bz - ox * Math.sin(heading) + oz * Math.cos(heading);
        b.m.position.set(x, groundY + f.h + Math.sin(t * 0.8 + b.ph) * 1.5, z);
        b.m.rotation.y = heading;
        const flap = Math.sin(t * 9 + b.ph) * 0.6;
        b.m.userData.wings[0].rotation.z = flap;
        b.m.userData.wings[1].rotation.z = -flap;
      }
    }
  }

  wander(e, dt, roam, speed, water = false) {
    if (!e.target) {
      e.wait -= dt;
      e.speed = Math.max(0, e.speed - dt * 4);
      if (e.wait <= 0) {
        for (let k = 0; k < 6; k++) {
          const a = this.rng() * Math.PI * 2, r = this.rng() * roam;
          const tx = e.home[0] + Math.cos(a) * r, tz = e.home[1] + Math.sin(a) * r;
          const h = GEN.groundAt(tx, tz);
          if (water ? (h < -0.5) : (h > 0.4 && !this.game.blockedAt(tx, tz))) { e.target = [tx, tz]; break; }
        }
        e.wait = 2 + this.rng() * 6;
      }
      return;
    }
    const dx = e.target[0] - e.x, dz = e.target[1] - e.z;
    const d = Math.hypot(dx, dz);
    if (d < 0.4) { e.target = null; return; }
    e.speed = Math.min(speed, e.speed + dt * 3);
    const want = Math.atan2(dx, dz);
    e.yaw += Math.atan2(Math.sin(want - e.yaw), Math.cos(want - e.yaw)) * Math.min(1, dt * 5);
    const nx = e.x + Math.sin(e.yaw) * e.speed * dt, nz = e.z + Math.cos(e.yaw) * e.speed * dt;
    const h = GEN.groundAt(nx, nz);
    if (water ? h > -0.3 : (h < 0.2 || this.game.blockedAt(nx, nz))) { e.target = null; return; }
    e.x = nx; e.z = nz;
  }

  walkRoad(n, dt) {
    const r = n.road;
    if (r.pause > 0) { r.pause -= dt; n.speed = Math.max(0, n.speed - dt * 4); return; }
    const next = r.pts[r.i + r.dir];
    if (!next) { r.dir *= -1; r.pause = 25; return; }
    const dx = next[0] - n.x, dz = next[1] - n.z;
    const d = Math.hypot(dx, dz);
    if (d < 1.5) {
      r.i += r.dir;
      if (r.i === 0 || r.i === r.pts.length - 1) { r.dir *= -1; r.pause = 30; }
      return;
    }
    n.speed = Math.min(2.2, n.speed + dt * 2);
    const want = Math.atan2(dx, dz);
    n.yaw += Math.atan2(Math.sin(want - n.yaw), Math.cos(want - n.yaw)) * Math.min(1, dt * 4);
    n.x += Math.sin(n.yaw) * n.speed * dt;
    n.z += Math.cos(n.yaw) * n.speed * dt;
  }
}
