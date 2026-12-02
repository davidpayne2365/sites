// Boats: a raft (by hand), a sail boat (Copper Age) and a motor boat (Spark Age, burns coal or charcoal).
// Put one on water in front of you, RIDE / F / X gets in and out. It turns toward where you look,
// forward / back (W S, the stick) moves it. It only floats on water: land stops it.
import * as THREE from 'three';

const SAVE = 'skyforge.wilds.boats.v1';
export const BOAT_KINDS = {
  raft: { name: 'Raft', speed: 4.5, turn: 1.1 },
  sail_boat: { name: 'Sail boat', speed: 8, turn: 1.3 },
  motor_boat: { name: 'Motor boat', speed: 14, turn: 1.7, fuel: true },
};
export const COAL_SECONDS = 60;

export function buildBoat(kind) {
  const g = new THREE.Group(), M = c => new THREE.MeshLambertMaterial({ color: c });
  const box = (w, h, d, x, y, z, m) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y, z); g.add(b); return b; };
  if (kind === 'raft') {
    const log = M(0x8a5a2b), rope = M(0xcdb27a);
    for (let i = -2; i <= 2; i++) box(0.5, 0.4, 3, i * 0.52, 0.1, 0, log);
    box(2.7, 0.1, 0.2, 0, 0.32, -1, rope); box(2.7, 0.1, 0.2, 0, 0.32, 1, rope);
  } else if (kind === 'sail_boat') {
    const hull = M(0x6b4423), sail = M(0xf2eee2);
    box(1.8, 0.6, 4, 0, 0.1, 0, hull); box(1.1, 0.5, 1, 0, 0.1, -2.3, hull);
    box(0.15, 4, 0.15, 0, 2.3, -0.3, hull); box(0.08, 3, 1.8, 0.1, 2.6, 0.4, sail);
  } else {
    const hull = M(0xe8e8ea), red = M(0xc0392b), dark = M(0x2d3138), glass = M(0x6fc3ff);
    box(2, 0.7, 4.6, 0, 0.15, 0, hull); box(1.3, 0.6, 1.2, 0, 0.15, -2.7, hull);
    box(2.05, 0.15, 4.65, 0, -0.1, 0, red); box(1.4, 0.8, 1.2, 0, 0.9, 0.2, glass); box(0.5, 0.7, 0.5, 0, 0.2, 2.5, dark);
  }
  return g;
}

export class Boats {
  constructor({ scene, solid, water }) {
    this.scene = scene; this.solid = solid; this.water = water; this.list = [];
    let saved = []; try { saved = JSON.parse(localStorage.getItem(SAVE)) || []; } catch (e) { /* none */ }
    for (const b of saved) if (BOAT_KINDS[b.kind]) this.add(b.kind, b.x, b.y, b.z, b.yaw, b.fuel);
  }
  save() { try { localStorage.setItem(SAVE, JSON.stringify(this.list.map(b => ({ kind: b.kind, x: b.pos.x, y: b.pos.y, z: b.pos.z, yaw: b.yaw, fuel: b.fuel })))); } catch (e) { /* ignore */ } }
  add(kind, x, y, z, yaw, fuel = 0) {
    const b = { kind, K: BOAT_KINDS[kind], pos: new THREE.Vector3(x, y, z), yaw, v: 0, fuel, bob: Math.random() * 6, mesh: buildBoat(kind), pilot: null };
    this.scene.add(b.mesh); this.list.push(b); this.pose(b); return b;
  }
  remove(b) { this.scene.remove(b.mesh); this.list = this.list.filter(x => x !== b); this.save(); }
  nearest(pos, r) { let best = null, bd = r; for (const b of this.list) { if (b.pilot) continue; const d = b.pos.distanceTo(pos); if (d < bd) { bd = d; best = b; } } return best; }
  // The top of the water at (x, z) near height y (null: no water there).
  surface(x, y, z) {
    const fx = Math.floor(x), fz = Math.floor(z);
    for (let yy = Math.floor(y) + 2; yy > y - 6; yy--) {
      if (this.water(fx, yy, fz)) return this.water(fx, yy + 1, fz) ? null : yy + 1;
      if (this.solid(fx, yy, fz)) return null;
    }
    return null;
  }
  pose(b) { b.mesh.position.set(b.pos.x, b.pos.y - 0.25 + Math.sin(b.bob) * 0.05, b.pos.z); b.mesh.rotation.set(Math.sin(b.bob * 0.7) * 0.03, b.yaw, Math.sin(b.bob) * 0.04); }
  idle(dt) { for (const b of this.list) if (!b.pilot) { b.bob += dt * 1.6; this.pose(b); } }
  // One step: aimYaw: where the rider looks; thr: -1..1. useFuel(): takes a coal from the Bag (motor boat).
  ride(b, dt, aimYaw, thr, useFuel) {
    let max = b.K.speed;
    if (b.K.fuel) {
      if (b.fuel <= 0 && Math.abs(thr) > 0.1 && useFuel()) b.fuel += COAL_SECONDS;
      if (b.fuel <= 0) max = 1.5; // (no fuel: paddling)
      else b.fuel = Math.max(0, b.fuel - Math.abs(thr) * dt);
    }
    const want = thr > 0 ? thr * max : thr * max * 0.4;
    b.v += (want - b.v) * Math.min(1, dt * 1.5);
    let dy = aimYaw - b.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    const rate = b.K.turn * (0.4 + 0.6 * Math.min(1, Math.abs(b.v) / 3));
    b.yaw += Math.max(-rate * dt, Math.min(rate * dt, dy));
    const nx = b.pos.x - Math.sin(b.yaw) * b.v * dt, nz = b.pos.z - Math.cos(b.yaw) * b.v * dt;
    // The bow, about 2 ahead, must be over water too.
    const s = Math.sign(b.v) || 1, bx = nx - Math.sin(b.yaw) * 2 * s, bz = nz - Math.cos(b.yaw) * 2 * s;
    const sy = this.surface(nx, b.pos.y, nz), by = this.surface(bx, b.pos.y, bz);
    if (sy !== null && by !== null && Math.abs(sy - b.pos.y) <= 1.01) { b.pos.set(nx, sy, nz); b.blocked = false; }
    else { b.v = 0; b.blocked = true; }
    b.bob += dt * (1.6 + Math.abs(b.v) * 0.2); this.pose(b);
  }
}
