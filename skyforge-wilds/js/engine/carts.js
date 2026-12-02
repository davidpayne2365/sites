// Mine carts and locomotives: they ride along rails (the Rail blocks, half a block high).
// Put one on a rail, RIDE / F / X gets in; forward / back drives it. At each rail it goes straight on if it can,
// else round the bend (left or right), up or down one block; at the end of the track it stops.
// The locomotive is faster and burns coal or charcoal from your Bag.
import * as THREE from 'three';

const SAVE = 'skyforge.wilds.carts.v1';
export const CART_KINDS = {
  mine_cart: { name: 'Mine cart', speed: 8 },
  locomotive: { name: 'Locomotive', speed: 16, fuel: true },
};
const DIRS = [[0, -1], [1, 0], [0, 1], [-1, 0]]; // north, east, south, west

export function buildCart(kind) {
  const g = new THREE.Group(), M = c => new THREE.MeshLambertMaterial({ color: c });
  const box = (w, h, d, x, y, z, m) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y, z); g.add(b); return b; };
  const dark = M(0x2d3138);
  for (const x of [-0.45, 0.45]) for (const z of [-0.5, 0.5]) box(0.12, 0.34, 0.34, x, 0.17, z, dark); // wheels
  if (kind === 'locomotive') {
    const body = M(0x2f6b3a), brass = M(0xc8a040);
    box(1.0, 0.5, 2.2, 0, 0.45, 0, dark); box(0.8, 0.8, 1.4, 0, 1.05, -0.3, body); box(1.0, 1.1, 0.7, 0, 1.2, 0.75, body);
    box(0.25, 0.6, 0.25, 0, 1.7, -0.75, dark); box(0.9, 0.1, 0.1, 0, 0.7, -1.15, brass);
  } else {
    const wood = M(0x7a5230), iron = M(0x8c96a3);
    box(1.0, 0.12, 1.3, 0, 0.36, 0, iron);
    for (const x of [-0.47, 0.47]) box(0.08, 0.55, 1.3, x, 0.68, 0, wood);
    for (const z of [-0.62, 0.62]) box(1.0, 0.55, 0.08, 0, 0.68, z, wood);
  }
  return g;
}

export class Carts {
  constructor({ scene, isRail }) {
    this.scene = scene; this.isRail = isRail; this.list = [];
    let saved = []; try { saved = JSON.parse(localStorage.getItem(SAVE)) || []; } catch (e) { /* none */ }
    for (const c of saved) if (CART_KINDS[c.kind]) this.add(c.kind, c.x, c.y, c.z, c.dir, c.fuel);
  }
  save() { try { localStorage.setItem(SAVE, JSON.stringify(this.list.map(c => ({ kind: c.kind, x: c.cur[0], y: c.cur[1], z: c.cur[2], dir: c.dir, fuel: c.fuel })))); } catch (e) { /* ignore */ } }
  // (x, y, z): the rail block; dir: 0..3, the way it faces.
  add(kind, x, y, z, dir, fuel = 0) {
    const c = { kind, K: CART_KINDS[kind], cur: [x, y, z], next: null, dir, s: 0, v: 0, fuel, pos: new THREE.Vector3(), yaw: -dir * Math.PI / 2, mesh: buildCart(kind), pilot: null };
    c.next = this.step(c.cur, dir); this.scene.add(c.mesh); this.list.push(c); this.place(c); return c;
  }
  remove(c) { this.scene.remove(c.mesh); this.list = this.list.filter(x => x !== c); this.save(); }
  nearest(pos, r) { let best = null, bd = r; for (const c of this.list) { if (c.pilot) continue; const d = c.pos.distanceTo(pos); if (d < bd) { bd = d; best = c; } } return best; }
  // The next rail from cell going way d: straight on, then left, then right; level, up or down one.
  step(cell, d) {
    for (const nd of [d, (d + 3) % 4, (d + 1) % 4]) for (const dy of [0, 1, -1]) {
      const x = cell[0] + DIRS[nd][0], y = cell[1] + dy, z = cell[2] + DIRS[nd][1];
      if (this.isRail(x, y, z)) return { cell: [x, y, z], dir: nd };
    }
    return null;
  }
  place(c) {
    const a = c.cur, b = c.next ? c.next.cell : a, s = c.next ? c.s : 0;
    c.pos.set(a[0] + 0.5 + (b[0] - a[0]) * s, a[1] + 0.5 + (b[1] - a[1]) * s, a[2] + 0.5 + (b[2] - a[2]) * s);
    const want = -(c.next ? c.next.dir : c.dir) * Math.PI / 2;
    let dy = want - c.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); c.yaw += dy * 0.25;
    c.mesh.position.copy(c.pos); c.mesh.rotation.y = c.yaw;
    c.mesh.rotation.x = c.next ? Math.atan2(b[1] - a[1], 1) * 0.8 : 0;
  }
  // One step of driving: thr -1..1 (forward / back). useFuel(): takes a coal (locomotive).
  drive(c, dt, thr, useFuel) {
    if (!c.next) c.next = this.step(c.cur, c.dir); // (more track laid since)
    let max = c.K.speed;
    if (c.K.fuel) {
      if (c.fuel <= 0 && Math.abs(thr) > 0.1 && useFuel()) c.fuel += 60;
      if (c.fuel <= 0) max = 2; else c.fuel = Math.max(0, c.fuel - Math.abs(thr) * dt);
    }
    c.v += (thr * max - c.v) * Math.min(1, dt * (Math.abs(thr) > 0.1 ? 1.2 : 2.5));
    c.s += c.v * dt;
    // Forward past the next rail: move on to it and look for the one after.
    while (c.s >= 1) {
      if (!c.next) { c.s = 0; c.v = 0; break; }
      c.cur = c.next.cell; c.dir = c.next.dir; c.s -= 1; c.next = this.step(c.cur, c.dir);
      if (!c.next) { c.s = 0; c.v = Math.min(c.v, 0); }
    }
    // Backward past this rail: back to the one before.
    while (c.s < 0) {
      const back = this.step(c.cur, (c.dir + 2) % 4);
      if (!back) { c.s = 0; c.v = Math.max(c.v, 0); break; }
      c.next = { cell: c.cur, dir: (back.dir + 2) % 4 }; c.cur = back.cell; c.dir = (back.dir + 2) % 4; c.s += 1;
    }
    if (!c.next && c.v > 0) c.v = 0;
    this.place(c);
  }
}
