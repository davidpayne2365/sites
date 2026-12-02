// The jet fighter (Sky Age): you craft it, put it down on flat ground, get in with RIDE / F / X and fly.
// Kid-simple flying: the jet flies where you look (mouse, right stick or dragging the screen),
// forward / back (W S, left stick, the touch stick) is the throttle. Too slow and it stalls and sinks.
// Land slow and level. Jet fuel (made at a furnace) is used up as you fly; it refuels from your Bag.
import * as THREE from 'three';

const SAVE = 'skyforge.wilds.jets.v1';
export const JET = {
  stall: 26,      // m/s: below this it can't hold itself up
  top: 95,        // m/s at full throttle, level
  fuelMax: 300,   // seconds at full throttle
  perCan: 75,     // seconds of fuel in one can
  ceiling: 720,
};

export function buildJet() {
  const g = new THREE.Group();
  const grey = new THREE.MeshLambertMaterial({ color: 0x8c96a3 }), dark = new THREE.MeshLambertMaterial({ color: 0x3b424c });
  const glass = new THREE.MeshLambertMaterial({ color: 0x6fc3ff, transparent: true, opacity: 0.75 });
  const glow = new THREE.MeshBasicMaterial({ color: 0xff9a3c });
  const box = (w, h, d, x, y, z, m) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y, z); g.add(b); return b; };
  // Forward is -Z (like a camera). Lengths in blocks: about 12 long, 9 wide.
  box(1.4, 1.3, 9, 0, 1.6, 0, grey);                        // body
  box(1.0, 0.9, 2.2, 0, 1.55, -5.4, grey);                  // nose
  box(0.5, 0.5, 1.2, 0, 1.5, -7, dark);                     // nose tip
  box(0.9, 0.6, 2.4, 0, 2.45, -2.2, glass);                 // canopy
  box(9, 0.18, 3.2, 0, 1.45, 0.8, grey);                    // wings
  box(3.8, 0.15, 1.6, 0, 1.7, 4.1, grey);                   // tail wings
  box(0.18, 2.2, 1.8, 0, 3.0, 4.0, grey);                   // fin
  for (const s of [-1, 1]) box(0.9, 0.9, 3.4, s * 1.05, 1.35, 2.6, dark);  // engines
  g.userData.flames = [-1, 1].map(s => box(0.6, 0.6, 0.6, s * 1.05, 1.35, 4.6, glow));
  g.userData.gear = [box(0.25, 1.0, 0.25, 0, 0.5, -4.2, dark), box(0.25, 1.0, 0.25, -1.6, 0.5, 1.2, dark), box(0.25, 1.0, 0.25, 1.6, 0.5, 1.2, dark)];
  g.rotation.order = 'YXZ';
  return g;
}

export class Jets {
  constructor({ scene, solid }) {
    this.scene = scene; this.solid = solid; this.list = [];
    let saved = []; try { saved = JSON.parse(localStorage.getItem(SAVE)) || []; } catch (e) { /* none */ }
    for (const j of saved) this.add(j.x, j.y, j.z, j.yaw, j.fuel);
  }
  save() { try { localStorage.setItem(SAVE, JSON.stringify(this.list.map(j => ({ x: j.pos.x, y: j.pos.y, z: j.pos.z, yaw: j.yaw, fuel: j.fuel })))); } catch (e) { /* ignore */ } }
  add(x, y, z, yaw, fuel = 0) {
    const j = { pos: new THREE.Vector3(x, y, z), yaw, pitch: 0, roll: 0, v: 0, sink: 0, throttle: 0, fuel, ground: true, mesh: buildJet(), pilot: null };
    this.scene.add(j.mesh); this.list.push(j); this.pose(j); return j;
  }
  remove(j) { this.scene.remove(j.mesh); this.list = this.list.filter(x => x !== j); this.save(); }
  nearest(pos, r) { let best = null, bd = r; for (const j of this.list) { if (j.pilot) continue; const d = j.pos.distanceTo(pos); if (d < bd) { bd = d; best = j; } } return best; }
  pose(j) {
    j.mesh.position.copy(j.pos); j.mesh.rotation.set(j.pitch, j.yaw, j.roll);
    for (const f of j.mesh.userData.flames) { f.visible = j.throttle > 0.05 && j.fuel > 0; f.scale.setScalar(0.4 + j.throttle * 0.8); }
    for (const w of j.mesh.userData.gear) w.visible = j.ground || j.pos.y - this.groundY(j.pos.x, j.pos.y, j.pos.z) < 12;
  }
  // The top of the ground under (x, z), looking down from y + 2 (a few blocks only: -Infinity when there's none near).
  groundY(x, y, z, deep = 40) {
    const fx = Math.floor(x), fz = Math.floor(z);
    for (let yy = Math.floor(y) + 2; yy > y - deep; yy--) if (this.solid(fx, yy, fz)) return yy + 1;
    return -Infinity;
  }
  // One step of flying. aimYaw / aimPitch: where the pilot looks; thr: -1..1 (back / forward).
  // Returns 'crash' when it hit something too hard.
  fly(j, dt, aimYaw, aimPitch, thr) {
    j.throttle = Math.max(0, Math.min(1, j.throttle + thr * 0.7 * dt));
    if (j.fuel <= 0) j.throttle = 0;
    j.fuel = Math.max(0, j.fuel - j.throttle * dt);
    // Turning: faster at speed, slow on the ground.
    const rate = (j.ground ? 0.9 : 1.5) * Math.max(0.35, Math.min(1, j.v / 45));
    let dy = aimYaw - j.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    const turnY = Math.max(-rate * dt, Math.min(rate * dt, dy));
    if (!j.ground || j.v > 2) j.yaw += turnY;
    const lift = Math.max(0, Math.min(1, (j.v - 14) / (JET.stall - 14)));
    const low = j.pos.y - this.groundY(j.pos.x, j.pos.y, j.pos.z) < 3; // (just above the ground: no stall, no crash for a bump)
    let want = Math.max(-1.1, Math.min(1.1, aimPitch));
    if (j.ground) want = j.v >= JET.stall ? Math.max(0, want) : 0;  // on the wheels: level until it's fast enough
    else if (lift < 1 && !low) want = Math.min(want, -0.5 * (1 - lift));     // stalling: the nose drops
    j.pitch += Math.max(-rate * dt, Math.min(rate * dt, want - j.pitch));
    j.roll += ((j.ground ? 0 : Math.max(-1, Math.min(1, dy * 2.2))) - j.roll) * Math.min(1, dt * 3);
    // Speed: thrust, drag (more on the ground: brakes when the throttle is off), and gravity along the nose.
    const thrust = j.throttle * 32;
    const drag = 32 * (j.v / JET.top) ** 2 + (j.ground ? (j.throttle < 0.05 ? 9 : 1.5) : 0);
    j.v = Math.max(0, j.v + (thrust - drag - 9.8 * Math.sin(j.pitch)) * dt);
    j.v = Math.min(j.v, JET.top * 1.6);
    // Sinking when slow.
    j.sink += ((j.ground ? 0 : (low ? 6 : 14) * (1 - lift)) - j.sink) * Math.min(1, dt * 1.5);
    const cp = Math.cos(j.pitch), step = new THREE.Vector3(-Math.sin(j.yaw) * cp, Math.sin(j.pitch), -Math.cos(j.yaw) * cp).multiplyScalar(j.v * dt);
    step.y -= j.sink * dt;
    const vy = step.y / dt;
    // Hitting something: check the nose and the wing tips along the way.
    const n = Math.max(1, Math.ceil(step.length() / 0.8));
    for (let i = 1; i <= n; i++) {
      const p = j.pos.clone().addScaledVector(step, 1 / n);
      const g = this.groundY(p.x, p.y, p.z);
      const fx = -Math.sin(j.yaw), fz = -Math.cos(j.yaw);
      const nose = this.solid(Math.floor(p.x + fx * 6), Math.floor(p.y + 1.6 + j.pitch * 6), Math.floor(p.z + fz * 6));
      if (nose && j.v > 6) { if (j.ground && j.v < 15) { j.v = 0; this.pose(j); return null; } return this.crash(j); }
      if (p.y <= g) {
        // A wall or a cliff, not the ground: stop (a crash if fast or in the air).
        if (g - p.y > 1.2) { if (!j.ground || j.v > 8) return this.crash(j); j.v = 0; this.pose(j); return null; }
        // Touching down: fine if slow-ish, nose not down and not dropping fast.
        if (!j.ground && (vy < -9 || (j.pitch < -0.3 && j.v > 20))) { j.pos.set(p.x, g, p.z); return this.crash(j); }
        p.y = g; j.ground = true; j.sink = 0; if (j.pitch < 0) j.pitch = 0;
        j.pos.copy(p); step.y = Math.max(0, step.y); continue;
      }
      j.pos.copy(p);
    }
    if (j.pos.y - this.groundY(j.pos.x, j.pos.y, j.pos.z) > 0.6) j.ground = false;
    if (j.pos.y > JET.ceiling) { j.pos.y = JET.ceiling; j.pitch = Math.min(j.pitch, 0); }
    this.pose(j); return null;
  }
  crash(j) { j.v = 0; j.throttle = 0; j.sink = 0; j.pitch = 0; j.roll = 0; const g = this.groundY(j.pos.x, j.pos.y + 3, j.pos.z, 500); if (g > -Infinity) j.pos.y = g; j.ground = true; this.pose(j); this.save(); return 'crash'; }
}
