// The starship and the ending (the Star Age). Place a Launch Pad, then bring it parts (E / A / tap next to it):
// six stages, and the rocket grows on the pad as each one is done. When it's all built and fuelled: launch!
// A countdown, lift-off with a chase camera as the sky turns to space, then the ending (your stats, the credits).
import * as THREE from 'three';

const SAVE = 'skyforge.wilds.starship.v1';
export const STAGES = [
  { item: 'hull_plate', n: 12, name: 'Hull' },
  { item: 'rocket_engine', n: 3, name: 'Engines' },
  { item: 'guidance', n: 1, name: 'Guidance computer' },
  { item: 'life_support', n: 2, name: 'Life support' },
  { item: 'heat_shield', n: 4, name: 'Heat shield' },
  { item: 'rocket_fuel', n: 40, name: 'Fuel' },
];
const H = 22; // the rocket's height

function buildRocket() {
  const g = new THREE.Group(), M = c => new THREE.MeshLambertMaterial({ color: c });
  const white = M(0xeeeeee), dark = M(0x2d3138), red = M(0xc0392b), glass = M(0x6fc3ff), tile = M(0x1d1f24), metal = M(0x8c96a3);
  const cyl = (r1, r2, h, y, m, seg = 16) => { const o = new THREE.Mesh(new THREE.CylinderGeometry(r1, r2, h, seg), m); o.position.y = y; g.add(o); return o; };
  const parts = [];
  // The base the rocket stands on (bigger than the one block of the pad) and the tower beside it.
  const base = new THREE.Mesh(new THREE.BoxGeometry(9, 0.4, 9), M(0x9a9a96)); base.position.y = 0.2; g.add(base);
  const tower = new THREE.Group(); g.add(tower);
  for (let y = 0; y < H + 2; y += 2) { const b = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.2, 1.4), red); b.position.set(4.2, y + 1, 0); tower.add(b); }
  for (const [x, z] of [[3.6, -0.6], [4.8, -0.6], [3.6, 0.6], [4.8, 0.6]]) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.2, H + 2, 0.2), red); b.position.set(x, (H + 2) / 2, z); tower.add(b); }
  // 0 hull, 1 engines, 2 guidance (the nose), 3 life support (windows), 4 heat shield, 5 fuel (frost bands).
  parts[0] = [cyl(1.8, 1.8, H - 6, 3 + (H - 6) / 2, white)];
  parts[1] = [-1, 1].flatMap(s => [-1, 1].map(t => { const e = cyl(0.3, 0.7, 1.6, 1.6, dark, 10); e.position.x = s * 0.8; e.position.z = t * 0.8; return e; }));
  parts[2] = [cyl(0.05, 1.8, 5, H - 3 + 2.5, white), cyl(0.3, 0.3, 0.6, H + 2.3, red, 8)];
  parts[3] = [0, 1, 2].map(k => { const w = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.7, 0.2), glass); w.position.set(0, H - 6 + k * 1.1, -1.8); g.add(w); return w; });
  parts[4] = [cyl(1.85, 1.85, 3, 4.5, tile)];
  parts[5] = [cyl(1.82, 1.82, 0.4, 9, red), cyl(1.82, 1.82, 0.4, 13, red)];
  const flame = cyl(1.4, 0.2, 5, -1.5, new THREE.MeshBasicMaterial({ color: 0xffa040 }), 12); flame.rotation.x = Math.PI; flame.visible = false;
  g.userData = { parts, flame, tower };
  return g;
}

export class Starship {
  constructor({ scene, hooks }) {
    this.scene = scene; this.hooks = hooks;
    let st = null; try { st = JSON.parse(localStorage.getItem(SAVE)); } catch (e) { /* none */ }
    this.st = Object.assign({ pad: null, have: {}, launches: 0 }, st || {});
    this.mesh = null; this.launch = null;
    if (this.st.pad) this.show();
  }
  save() { try { localStorage.setItem(SAVE, JSON.stringify(this.st)); } catch (e) { /* ignore */ } }
  show() {
    if (!this.mesh) { this.mesh = buildRocket(); this.scene.add(this.mesh); }
    const [x, y, z] = this.st.pad; this.mesh.position.set(x + 0.5, y + 1, z + 0.5); this.mesh.rotation.set(0, 0, 0);
    STAGES.forEach((s, i) => { for (const o of this.mesh.userData.parts[i]) o.visible = (this.st.have[s.item] || 0) >= s.n; });
  }
  setPad(x, y, z) {
    if (this.st.pad) return false;
    this.st.pad = [x, y, z]; this.st.have = {}; this.save(); this.show(); return true;
  }
  isPad(x, y, z) { const p = this.st.pad; return !!p && p[0] === x && p[1] === y && p[2] === z; }
  removePad() { this.st.pad = null; this.st.have = {}; this.save(); if (this.mesh) { this.scene.remove(this.mesh); this.mesh = null; } }
  near(pos) { const p = this.st.pad; return !!p && Math.hypot(pos.x - p[0] - 0.5, pos.z - p[2] - 0.5) < 6 && Math.abs(pos.y - p[1]) < 4; }
  stage() { return STAGES.findIndex(s => (this.st.have[s.item] || 0) < s.n); } // (-1: all done)
  label() {
    const i = this.stage();
    if (i < 0) return 'Launch the starship! (E / A / tap)';
    const s = STAGES[i];
    return `Starship: ${s.name} ${this.st.have[s.item] || 0}/${s.n} (stage ${i + 1} of ${STAGES.length}) · E / A / tap to load parts`;
  }
  // Load what you carry into the stage being built (and the later ones). Returns a message.
  load(inv) {
    let got = 0;
    for (const s of STAGES) {
      while ((this.st.have[s.item] || 0) < s.n && inv.use(s.item)) { this.st.have[s.item] = (this.st.have[s.item] || 0) + 1; got++; }
    }
    this.save(); this.show();
    const i = this.stage();
    if (got) return i < 0 ? 'The starship is built and fuelled! Load it again (E / A) to launch.' : `Loaded ${got} part${got > 1 ? 's' : ''}. Next: ${STAGES[i].n - (this.st.have[STAGES[i].item] || 0)} more ${STAGES[i].name.toLowerCase()} part${STAGES[i].n > 1 ? 's' : ''}`;
    return i < 0 ? null : `The ${STAGES[i].name.toLowerCase()} needs ${STAGES[i].n - (this.st.have[STAGES[i].item] || 0)} more (craft them at the workbench in the Star Age)`;
  }
  start() { if (this.stage() >= 0 || this.launch) return false; this.launch = { t: 0, y: 0, v: 0 }; return true; }
  // The launch: true while it runs. cam: the camera to steer; done(): called at the end.
  update(dt, cam) {
    const L = this.launch; if (!L) return false;
    L.t += dt; const u = this.mesh.userData, [px, py, pz] = this.st.pad;
    const count = 10 - Math.floor(L.t);
    if (count > 0 && count !== L.shown) { L.shown = count; this.hooks.countdown(count); }
    if (L.t > 7) u.flame.visible = true, u.flame.scale.set(1, 0.8 + Math.random() * 0.5, 1);
    if (L.t > 10) { if (!L.lift) { L.lift = true; this.hooks.liftoff(); } L.v += dt * (6 + L.t * 0.6); L.y += L.v * dt; }
    this.mesh.position.y = py + 1 + L.y; u.tower.position.y = -L.y; // (the tower stays on the ground)
    const cx = px + 0.5 + 34, cy = py + 8 + L.y * 0.85, cz = pz + 0.5 + 18;
    cam.position.set(cx, cy, cz); cam.lookAt(px + 0.5, py + 10 + L.y, pz + 0.5);
    this.hooks.sky(Math.min(1, Math.max(0, (L.y - 40) / 1800)));
    if (L.t > 34) { this.launch = null; u.flame.visible = false; u.tower.position.y = 0; this.st.launches++; this.st.have = {}; this.save(); this.show(); this.hooks.done(); return false; }
    return true;
  }
}
