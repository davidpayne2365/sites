// Creatures of the Wilds: goblins, orcs, goblin archers and orc warlords, built from blocks to match the world (no model
// files to download). Camps guard the gates of the valley's places, tougher the farther you go from the city; quest
// bosses wait at their quest's target. Only creatures near a player exist and think, so far-off camps cost nothing.
import * as THREE from 'three';
import { siteOf, groundY, mountSites } from '../gen/terrain.js';
import { RS } from '../gen/maze.js';

export const KINDS = {
  goblin:  { name: 'Goblin', hp: 30, speed: 5.4, dmg: 6, reach: 1.8, cd: 0.9, size: 0.72, skin: 0x6f9a3c, cloth: 0x6b4a2b, gear: 'dagger', aggro: 18 },
  orc:     { name: 'Orc', hp: 85, speed: 3.9, dmg: 14, reach: 2.2, cd: 1.3, size: 1.15, skin: 0x55703c, cloth: 0x4a3326, gear: 'axe', aggro: 20 },
  archer:  { name: 'Goblin Archer', hp: 26, speed: 4.6, dmg: 9, range: 24, cd: 2.4, size: 0.78, skin: 0x7a9a4a, cloth: 0x2f4a2a, gear: 'bow', aggro: 26 },
  king:    { name: 'The Mountain King', hp: 1400, speed: 3.4, dmg: 32, reach: 3.8, cd: 1.7, size: 2.4, skin: 0x3a4a2a, cloth: 0x2a2a44, gear: 'axe', aggro: 34, boss: true },
  warlord: { name: 'Orc Warlord', hp: 320, speed: 3.7, dmg: 24, reach: 3.0, cd: 1.6, size: 1.7, skin: 0x40592f, cloth: 0x7a1e1e, gear: 'axe', aggro: 28, boss: true },
};

// --- Bodies -----------------------------------------------------------------------------------------------------
const geo = new Map(), mat = new Map();
const box = (w, h, d) => { const k = `${w},${h},${d}`; if (!geo.has(k)) geo.set(k, new THREE.BoxGeometry(w, h, d)); return geo.get(k); };
const lam = c => { if (!mat.has(c)) mat.set(c, new THREE.MeshLambertMaterial({ color: c })); return mat.get(c); };
function part(g, w, h, d, m, x, y, z) { const o = new THREE.Mesh(box(w, h, d), m); o.position.set(x, y, z); g.add(o); return o; }

// A blocky person: legs and arms on hip and shoulder pivots so they can swing. `look`: kind, or { skin, cloth, ... }.
export function makeBody(look) {
  const K = typeof look === 'string' ? KINDS[look] : look, root = new THREE.Group(), body = new THREE.Group();
  const skin = lam(K.skin).clone(), cloth = lam(K.cloth).clone(), dark = lam(0x2a2420);
  root.add(body); body.scale.setScalar(K.size || 1);
  const leg = s => { const p = new THREE.Group(); p.position.set(0.16 * s, 0.8, 0); part(p, 0.26, 0.8, 0.3, dark, 0, -0.4, 0); body.add(p); return p; };
  const arm = s => { const p = new THREE.Group(); p.position.set(0.44 * s, 1.45, 0); part(p, 0.22, 0.72, 0.24, skin, 0, -0.34, 0); body.add(p); return p; };
  const L = leg(-1), R = leg(1), AL = arm(-1), AR = arm(1);
  part(body, 0.66, 0.72, 0.38, cloth, 0, 1.16, 0);                   // torso
  const head = new THREE.Group(); head.position.set(0, 1.78, 0); body.add(head);
  part(head, 0.5, 0.5, 0.48, skin, 0, 0, 0);
  const eye = lam(K.eyes || (K.human ? 0x222222 : 0xd8302a));
  part(head, 0.08, 0.07, 0.02, eye, -0.11, 0.05, -0.25); part(head, 0.08, 0.07, 0.02, eye, 0.11, 0.05, -0.25);
  if (K.gear === 'dagger' || K.gear === 'bow') { part(head, 0.34, 0.08, 0.06, skin, -0.38, 0.06, 0).rotation.z = 0.35; part(head, 0.34, 0.08, 0.06, skin, 0.38, 0.06, 0).rotation.z = -0.35; } // goblin ears
  if (K.gear === 'axe') { const t = lam(0xece4cc); part(head, 0.06, 0.12, 0.06, t, -0.13, -0.24, -0.25); part(head, 0.06, 0.12, 0.06, t, 0.13, -0.24, -0.25); } // tusks
  if (K.boss) { const h = lam(0x5a5a5e), horn = lam(0xd8cfb4); part(head, 0.56, 0.16, 0.54, h, 0, 0.27, 0); part(head, 0.1, 0.34, 0.1, horn, -0.32, 0.42, 0).rotation.z = 0.5; part(head, 0.1, 0.34, 0.1, horn, 0.32, 0.42, 0).rotation.z = -0.5; part(body, 0.7, 1.1, 0.06, cloth, 0, 1.0, 0.24); }
  if (K.hair) part(head, 0.54, 0.14, 0.52, lam(K.hair), 0, 0.26, 0);
  // What they hold, in the right hand.
  const hand = new THREE.Group(); hand.position.set(0, -0.68, -0.06); AR.add(hand);
  if (K.gear === 'dagger') part(hand, 0.06, 0.06, 0.5, lam(0xb8bcc4), 0, 0, -0.22);
  if (K.gear === 'axe') { part(hand, 0.08, 0.08, 1.1, lam(0x6b4a2b), 0, 0, -0.42); part(hand, 0.08, 0.42, 0.32, lam(0x9a9ea6), 0, 0.12, -0.88); }
  if (K.gear === 'bow') { const w = lam(0x7a5230); part(hand, 0.06, 0.06, 0.5, w, 0, 0.32, -0.1).rotation.x = 0.5; part(hand, 0.06, 0.06, 0.5, w, 0, -0.32, -0.1).rotation.x = -0.5; part(hand, 0.02, 0.9, 0.02, lam(0xeeeeee), 0, 0, 0.06); }
  root.userData = { L, R, AL, AR, mats: [skin, cloth], K };
  return root;
}
// Walk and attack poses: phase advances while moving; attack 0..1 swings the right arm.
export function pose(root, phase, moving, attack) {
  const { L, R, AL, AR } = root.userData, s = Math.sin(phase) * 0.7 * moving;
  L.rotation.x = s; R.rotation.x = -s; AL.rotation.x = -s * 0.8;
  AR.rotation.x = attack > 0 ? -2.2 * Math.sin(attack * Math.PI) : s * 0.8;
}

// --- Creatures, camps and arrows -----------------------------------------------------------------------------------
const tmp = new THREE.Vector3();
export class Creatures {
  // hooks: { hurtPlayer(p, dmg, from), bossDown(key), bossTargets() -> [{ key, x, z, item, name }], busy(p) }
  constructor({ scene, world, seed, hooks }) {
    Object.assign(this, { scene, world, seed, hooks });
    this.list = []; this.camps = new Map(); this.cleared = new Map(); this.arrows = []; this.t = 0;
    this.arrowGeo = new THREE.BoxGeometry(0.06, 0.06, 0.8); this.arrowMat = lam(0x8a6a40);
  }
  solid(x, y, z) { return this.world.isSolid(Math.floor(x), Math.floor(y), Math.floor(z)); }
  // Camps near the players: one in front of each place's gate, a boss camp at each active quest target.
  campsNear(px, pz) {
    const out = [], rx0 = Math.floor(px / RS), rz0 = Math.floor(pz / RS);
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
      const s = siteOf(rx0 + dx, rz0 + dz, this.seed); if (!s) continue;
      const c = s.c, [nx, nz] = [[-1, 0], [1, 0], [0, -1], [0, 1]][c.gate ?? 3], cx = (c.bx0 + c.bx1 + 1) / 2, cz = (c.bz0 + c.bz1 + 1) / 2;
      const x = nx ? (nx < 0 ? c.bx0 - 14 : c.bx1 + 15) : cx, z = nz ? (nz < 0 ? c.bz0 - 14 : c.bz1 + 15) : cz;
      const d = Math.hypot(x, z), tier = Math.max(0, Math.min(3, Math.floor((d - 400) / 230))), small = c.kind !== 'castle';
      const team = [['goblin', 'goblin'], ['goblin', 'goblin', 'archer'], ['goblin', 'orc', 'archer', 'goblin'], ['orc', 'orc', 'archer', 'archer', 'goblin']][tier];
      out.push({ key: `${c.bx0},${c.bz0}`, x, z, team: small ? team.slice(1) : team });
    }
    // Guards on the ledge in front of each dwarven door.
    for (const m of mountSites(this.seed)) if (Math.hypot(m.x - px, m.z - pz) < 220) out.push({ key: 'mount' + m.k, x: m.x + m.ax * 10, z: m.z + m.az * 10, team: ['orc', 'archer', 'orc', 'goblin'] });
    for (const b of this.hooks.bossTargets()) out.push({ key: 'boss:' + b.key, x: b.x, z: b.z, y: b.y, team: b.king ? ['king', 'orc', 'orc', 'archer', 'archer'] : ['warlord', 'orc', 'archer', 'goblin'], boss: b });
    return out;
  }
  spawn(kind, x, z, camp, boss, y0) {
    const K = KINDS[kind], y = (y0 ?? groundY(Math.floor(x), Math.floor(z), this.seed)) + 0.5; // (y0: inside a mountain hall)
    const root = makeBody(kind); root.position.set(x, y, z); this.scene.add(root);
    const c = { kind, K, root, pos: root.position, vel: new THREE.Vector3(), yaw: Math.random() * 6.28, hp: K.hp, cd: 1 + Math.random(),
      home: new THREE.Vector3(x, y, z), phase: 0, atk: 0, hitT: 0, dead: 0, camp, boss, wander: null, wanderT: 0, ground: false };
    this.list.push(c); return c;
  }
  update(dt, players) {
    this.t -= dt;
    if (this.t <= 0) { this.t = 0.5; this.manage(players); }
    for (const c of this.list) this.think(c, dt, players);
    this.list = this.list.filter(c => { if (c.dead > 1.6) { this.scene.remove(c.root); return false; } return true; });
    this.moveArrows(dt, players);
  }
  manage(players) {
    const want = new Map();
    for (const p of players) for (const k of this.campsNear(p.pos.x, p.pos.z)) if (Math.hypot(k.x - p.pos.x, k.z - p.pos.z) < 70) want.set(k.key, k);
    for (const [key, k] of want) {
      if (this.camps.has(key)) continue;
      const t = this.cleared.get(key); if (t && performance.now() - t < 6 * 60000) continue; // cleared: back in 6 minutes
      const camp = { key, members: [] };
      k.team.forEach((kind, i) => { const a = i * 2.4, r = i ? 4 + i : 0; camp.members.push(this.spawn(kind, k.x + Math.cos(a) * r, k.z + Math.sin(a) * r, camp, i === 0 ? k.boss : null, k.y)); });
      this.camps.set(key, camp);
    }
    for (const [key, camp] of this.camps) {
      const near = players.some(p => camp.members.some(c => Math.hypot(c.pos.x - p.pos.x, c.pos.z - p.pos.z) < 110));
      if (near) continue;
      for (const c of camp.members) { this.scene.remove(c.root); c.dead = 9; }
      this.camps.delete(key);
    }
  }
  think(c, dt, players) {
    const K = c.K;
    if (c.hp <= 0) { c.dead += dt; c.root.rotation.z = Math.min(1.5, c.dead * 3); return; }
    if (c.hitT > 0) { c.hitT -= dt; for (const m of c.root.userData.mats) m.emissive.setRGB(c.hitT > 0 ? 0.6 : 0, 0, 0); }
    c.cd -= dt; c.atk = Math.max(0, c.atk - dt * 3);
    // The nearest player in reach of its notice (not one who's talking or reading), unless it's strayed too far from home.
    // (sneaking players are noticed later; sneaking close by unseen trains Stealth)
    let tgt = null, td = Infinity;
    for (const p of players) {
      if (this.hooks.busy(p) || p.hp <= 0) continue;
      const d = c.pos.distanceTo(p.pos), n = this.hooks.notice ? this.hooks.notice(p) : 1;
      if (d < K.aggro * n && d < td) { td = d; tgt = p; } else if (p.sneaking && d < K.aggro * 1.3 && this.hooks.sneakXp) this.hooks.sneakXp(p, dt);
    }
    if (Math.hypot(c.pos.x - c.home.x, c.pos.z - c.home.z) > 45) tgt = null;
    let mx = 0, mz = 0, sp = K.speed;
    if (tgt) {
      const dx = tgt.pos.x - c.pos.x, dz = tgt.pos.z - c.pos.z, d = Math.hypot(dx, dz) || 1;
      c.yaw = Math.atan2(-dx, -dz);
      if (K.range) {
        if (d > K.range * 0.8) { mx = dx / d; mz = dz / d; } else if (d < 8) { mx = -dx / d; mz = -dz / d; sp *= 0.7; }
        if (d < K.range && c.cd <= 0) { c.cd = K.cd; c.atk = 1; this.shoot(c.pos.x, c.pos.y + 1.4 * K.size, c.pos.z, tgt.pos.x, tgt.pos.y + 1.1, tgt.pos.z, 30, K.dmg, false); }
      } else if (d > K.reach * 0.85) { mx = dx / d; mz = dz / d; }
      else if (c.cd <= 0 && Math.abs(tgt.pos.y - c.pos.y) < 2.5) { c.cd = K.cd; c.atk = 1; this.hooks.hurtPlayer(tgt, K.dmg, c); }
    } else {
      // Wander about the camp; home again if it strayed.
      c.wanderT -= dt;
      if (c.wanderT <= 0) { c.wanderT = 2 + Math.random() * 4; c.wander = Math.random() < 0.5 ? null : [c.home.x + (Math.random() - 0.5) * 10, c.home.z + (Math.random() - 0.5) * 10]; }
      if (c.hp < K.hp) c.hp = Math.min(K.hp, c.hp + K.hp * 0.1 * dt);
      const w = Math.hypot(c.pos.x - c.home.x, c.pos.z - c.home.z) > 14 ? [c.home.x, c.home.z] : c.wander;
      if (w) { const dx = w[0] - c.pos.x, dz = w[1] - c.pos.z, d = Math.hypot(dx, dz); if (d > 0.6) { mx = dx / d; mz = dz / d; sp *= 0.4; c.yaw = Math.atan2(-dx, -dz); } }
    }
    // Walk: blocked by walls, steps up single blocks, jumps when stuck, falls.
    const h = 1.6 * K.size, step = (ax, az) => {
      const nx = c.pos.x + ax, nz = c.pos.z + az, y = c.pos.y;
      if (!this.solid(nx, y + 0.1, nz) && !this.solid(nx, y + Math.min(h, 1.9), nz)) { c.pos.x = nx; c.pos.z = nz; return; }
      if (c.ground && !this.solid(nx, y + 1.1, nz) && !this.solid(nx, y + 2.1, nz) && !this.solid(c.pos.x, y + 2.1, c.pos.z)) { c.pos.y = Math.floor(y) + 1.01; c.pos.x = nx; c.pos.z = nz; return; }
      if (c.ground && (mx || mz)) c.vel.y = 7.5;
    };
    if (mx || mz) { step(mx * sp * dt, 0); step(0, mz * sp * dt); c.phase += dt * sp * 2.2; }
    c.vel.y = Math.max(-30, c.vel.y - 25 * dt);
    const ny = c.pos.y + c.vel.y * dt;
    if (c.vel.y <= 0 && this.solid(c.pos.x, ny, c.pos.z)) { c.pos.y = Math.floor(ny) + 1; c.vel.y = 0; c.ground = true; }
    else if (c.vel.y > 0 && this.solid(c.pos.x, ny + h, c.pos.z)) c.vel.y = 0;
    else { c.pos.y = ny; c.ground = false; }
    if (c.pos.y < -20) { c.pos.copy(c.home); c.vel.set(0, 0, 0); }
    c.root.rotation.y = c.yaw;
    pose(c.root, c.phase, mx || mz ? 1 : 0, c.atk);
  }
  // Player attacks: everything within `reach` in front of the player (a sweeping blow); returns how many it hit.
  strike(p, fwd, reach, dmg) {
    let n = 0;
    for (const c of this.list) {
      if (c.hp <= 0) continue;
      tmp.set(c.pos.x - p.pos.x, 0, c.pos.z - p.pos.z); const d = tmp.length(); if (d > reach + 0.5 * c.K.size || Math.abs(c.pos.y - p.pos.y) > 2.5) continue;
      if (d > 0.8 && tmp.normalize().dot(fwd) < 0.45) continue;
      this.hit(c, dmg, fwd.x * 6, fwd.z * 6); n++;
    }
    return n;
  }
  hit(c, dmg, kx, kz) {
    c.hp -= dmg; c.hitT = 0.15; c.vel.y = 3; c.pos.x += kx * 0.05; c.pos.z += kz * 0.05; c.home.y = c.pos.y; c.wanderT = 0;
    if (c.hp <= 0) {
      const camp = c.camp;
      if (c.boss) this.hooks.bossDown(c.boss.key);
      if (camp.members.every(m => m.hp <= 0)) this.cleared.set(camp.key, performance.now());
    }
  }
  boss() { for (const c of this.list) if (c.K.boss && c.hp > 0 && c.hitT > -999) return c; return null; }
  // Arrows: from archers at players, or from the player's bow at creatures.
  shoot(x, y, z, tx, ty, tz, speed, dmg, fromPlayer, dir) {
    const v = new THREE.Vector3();
    if (dir) v.copy(dir).multiplyScalar(speed);
    else { v.set(tx - x, ty - y, tz - z); const d = v.length(); v.multiplyScalar(speed / d); v.y += 7.5 * d / speed; } // aim a little high (they drop)
    const m = new THREE.Mesh(this.arrowGeo, this.arrowMat); m.position.set(x, y, z); this.scene.add(m);
    this.arrows.push({ m, v, dmg, fromPlayer, t: 0 });
  }
  moveArrows(dt, players) {
    this.arrows = this.arrows.filter(a => {
      a.t += dt; a.v.y -= 15 * dt; a.m.position.addScaledVector(a.v, dt); a.m.lookAt(tmp.copy(a.m.position).add(a.v));
      const P = a.m.position; let done = a.t > 4 || this.solid(P.x, P.y, P.z);
      if (!done && a.fromPlayer) for (const c of this.list) { if (c.hp > 0 && Math.hypot(P.x - c.pos.x, P.z - c.pos.z) < 0.6 * c.K.size + 0.3 && P.y > c.pos.y && P.y < c.pos.y + 2 * c.K.size) { this.hit(c, a.dmg, a.v.x * 0.2, a.v.z * 0.2); if (this.hooks.arrowHit) this.hooks.arrowHit(); done = true; break; } }
      if (!done && !a.fromPlayer) for (const p of players) { if (Math.hypot(P.x - p.pos.x, P.z - p.pos.z) < 0.6 && P.y > p.pos.y && P.y < p.pos.y + 1.9) { this.hooks.hurtPlayer(p, a.dmg, null); done = true; break; } }
      if (done) this.scene.remove(a.m);
      return !done;
    });
  }
}
