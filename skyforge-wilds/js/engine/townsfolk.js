// The people of the White City. Some stroll the plaza and the streets; others push carts of goods down an avenue,
// out of a gate and along the roads to the valley's places, and back. Talk to one (E / A / tap) and they'll tell you
// whatever is on their mind. Foes out there will attack them, and they can die (a newcomer arrives to take their
// place a while later). Not saved: the city fills up again each time you play.
import * as THREE from 'three';
import { makeBody, pose } from './creatures.js';
import { roadsFor, trailAt, groundAt, CITY_H } from '../gen/terrain.js';

const NAMES = ['Oswin', 'Mira', 'Tobias', 'Elsie', 'Brann', 'Wynn', 'Hilda', 'Pip', 'Corwin', 'Maude', 'Edric', 'Lark', 'Rosalind', 'Gareth', 'Nell',
  'Alaric', 'Ivy', 'Bertram', 'Senna', 'Fen', 'Odette', 'Jory', 'Tamsin', 'Hugh', 'Wren', 'Basil', 'Clementine', 'Rook'];
const ROLES = ['baker', 'merchant', 'farmer', 'scholar', 'minstrel', 'fisher', 'herbalist', 'weaver', 'cooper', 'candlemaker', 'brewer', 'stonemason'];
const LINES = [
  'Lovely weather for it. Whatever "it" is.', 'Have you seen my goat? Brown, opinionated, answers to Duchess.', 'They say the tower is taller on Tuesdays.',
  'I sneezed in the library once. They still talk about it.', 'Mind the dinosaurs. They mind you.', 'My cousin tamed a raptor. Now it tames him.',
  'Three relics, Thrain says, and he gives you a dinosaur. I got a pat on the head.', 'I once saw a skeleton get back up. Rude, frankly.',
  'Bread\'s fresh! Well, fresh-ish. Fresh-adjacent.', 'If you see a troll, set it on fire. That\'s my advice for most things.',
  'The roads are long and my cart is squeaky. Pray for me.', 'I counted the stars last night. Lost count at seven.', 'Brenna can fix anything. Except my singing.',
  'Do you ever feel the wind is looking at you?', 'I\'m not lost. I\'m exploring in a circle.', 'Spiders. Why did it have to be spiders.',
  'A mage blinked right past me. Didn\'t even say excuse me.', 'Storm\'s coming. My knee says so, and my knee is never wrong.',
  'I traded a turnip for a turnip. Bad deal, in hindsight.', 'Ever tried golem stew? Me neither. Too crunchy.', 'The lake is wet today. Again.',
  'Wargs! In the hills! Big ones! With teeth!', 'I wrote a song about you. It\'s mostly about me.', 'Hello! Goodbye! Sorry, I\'m very busy standing here.',
  'You look like someone who opens chests.', 'The Mountain King? Never met him. Sounds stuffy.', 'I\'m saving up for a dinosaur. I have four coins and a button.',
  'Nice sword. Mine is a spoon.', 'If I had a horse I\'d name it Dinosaur, just to confuse people.', 'Mind your step. The ground is right there.',
  'Lightning hit my roof twice. I\'ve stopped taking it personally.', 'The moon looked at me funny last night.', 'Busy day! I\'ve been busy all day not doing much.',
];
const TRAVEL = ['Off to market with these. Wish me luck on the road!', 'Goods for the valley! If the goblins let me pass.', 'Long road ahead. Short legs. Big cart.'];
const pick = a => a[Math.floor(Math.random() * a.length)];
const R_IN = 30, R_GATE = 205, R_NODE = 300; // plaza edge, just outside the gate, the road's first stop past the bridge

function cartMesh() {
  const g = new THREE.Group(), wood = new THREE.MeshLambertMaterial({ color: 0x7a5232 }), dark = new THREE.MeshLambertMaterial({ color: 0x3a2a1e });
  const box = (w, h, d, m, x, y, z) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); g.add(o); return o; };
  box(1.0, 0.35, 1.3, wood, 0, 0.75, -1.4);
  for (const x of [-0.25, 0.25]) box(0.07, 0.07, 0.9, dark, x, 0.85, -0.5);
  const cols = [0xc8a050, 0x8a4a3a, 0x6a8a4a, 0xd8c8a8, 0x4a6a9a];
  for (let k = 0; k < 3; k++) box(0.42, 0.34, 0.42, new THREE.MeshLambertMaterial({ color: pick(cols) }), (k % 2 ? 0.22 : -0.22), 1.1, -1.2 - (k > 1 ? 0.45 : 0) + (k === 1 ? 0.05 : 0));
  const wheels = [-0.58, 0.58].map(x => { const w = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.1, 10), dark); w.rotation.z = Math.PI / 2; w.position.set(x, 0.38, -1.4); g.add(w); return w; });
  g.userData.wheels = wheels;
  return g;
}
function bubble(text) {
  const cv = document.createElement('canvas'); cv.width = 512; cv.height = 96; const g = cv.getContext('2d');
  g.font = '600 26px system-ui,sans-serif';
  const words = text.split(' '), lines = [''];
  for (const w of words) { const t = lines[lines.length - 1] ? lines[lines.length - 1] + ' ' + w : w; if (g.measureText(t).width > 470 && lines[lines.length - 1]) lines.push(w); else lines[lines.length - 1] = t; }
  g.fillStyle = 'rgba(20,16,12,.85)'; g.beginPath(); g.roundRect(4, 4, 504, 30 + 32 * lines.length, 14); g.fill();
  g.fillStyle = '#f6eedd'; g.textAlign = 'center'; lines.slice(0, 2).forEach((l, i) => g.fillText(l, 256, 36 + i * 32));
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(cv), depthWrite: false, depthTest: false, transparent: true }));
  s.scale.set(4.6, 0.86, 1); s.renderOrder = 8; return s;
}

export class Townsfolk {
  constructor({ scene, world, seed, hooks }) {
    Object.assign(this, { scene, world, seed, hooks });
    this.list = []; this.t = 0; this.respawn = [];
    // Routes out of the city: avenue → gate → bridge → along a road from the city to a place at its far end.
    this.routes = [];
    for (const rd of roadsFor(seed)) {
      const a = rd.segs[0], b = rd.segs[rd.segs.length - 1];
      const pts = [[a.ax, a.az], ...rd.segs.map(g => [g.bx, g.bz])];
      for (const [cx, cz] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) {
        const nx = cx * R_NODE, nz = cz * R_NODE;
        if (Math.hypot(a.ax - nx, a.az - nz) < 20) this.routes.push([[cx * R_IN, cz * R_IN], [cx * R_GATE, cz * R_GATE], [nx, nz], ...pts]);
        else if (Math.hypot(b.bx - nx, b.bz - nz) < 20) this.routes.push([[cx * R_IN, cz * R_IN], [cx * R_GATE, cz * R_GATE], [nx, nz], ...pts.reverse()]);
      }
    }
    for (let i = 0; i < 12; i++) this.add(false);
    if (this.routes.length) for (let i = 0; i < 7; i++) this.add(true, Math.random()); // (spread out along the roads)
  }
  // A new townsperson: a stroller in the city, or a traveller with a cart (s0: how far along its route it starts).
  add(travel, s0 = 0) {
    const look = { skin: pick([0xe0b090, 0xc89070, 0x8a5a3a, 0xf0c8a0, 0x6a4028]), cloth: pick([0x7a3b1e, 0x3a5a7a, 0x5a7a3a, 0x7a6a3a, 0x6a3a6a, 0x9a8a6a, 0x3a3a4a]),
      hair: pick([0x2a1a10, 0x6a3a1a, 0xc8a050, 0x9a9a9a, 0x1a1a1a, 0xa04a2a]), human: true, size: 0.85 + Math.random() * 0.15 };
    const root = makeBody(look); this.scene.add(root);
    const f = { root, pos: root.position, name: pick(NAMES), role: travel ? 'merchant' : pick(ROLES), hp: 40, maxHp: 40, phase: Math.random() * 6, yaw: 0,
      travel, route: travel ? pick(this.routes) : null, s: 0, dir: 1, wait: 0, target: null, talkT: 0, hurtT: 0, dead: 0, talkObj: null };
    if (travel) { f.cart = cartMesh(); root.add(f.cart); f.len = 0; for (let i = 1; i < f.route.length; i++) f.len += Math.hypot(f.route[i][0] - f.route[i - 1][0], f.route[i][1] - f.route[i - 1][1]); f.s = s0 * f.len; }
    else { const a = Math.random() * 6.28, r = R_IN - 3 + Math.random() * 6; root.position.set(Math.cos(a) * r, CITY_H, Math.sin(a) * r); }
    f.tgt = { pos: f.pos, isFolk: true, f, hp: f.hp }; // (what foes aim at)
    this.list.push(f); return f;
  }
  // Where a traveller is along its route (x, z, and the way it's facing).
  at(f) {
    let s = f.s; const R = f.route;
    for (let i = 1; i < R.length; i++) {
      const [ax, az] = R[i - 1], [bx, bz] = R[i], L = Math.hypot(bx - ax, bz - az);
      if (s <= L || i === R.length - 1) { const k = Math.min(1, s / (L || 1)); return [ax + (bx - ax) * k, az + (bz - az) * k, Math.atan2(-(bx - ax) * f.dir, -(bz - az) * f.dir)]; }
      s -= L;
    }
    return [R[0][0], R[0][1], 0];
  }
  ground(x, z) {
    const r = Math.hypot(x, z); if (r < 290) return CITY_H; // the city, its avenues and bridges are all at street level
    const tr = trailAt(x, z, this.seed), g = tr && tr.d < 4 ? Math.round(tr.h) : Math.round(groundAt(x, z, this.seed));
    return r < 345 ? Math.max(g, CITY_H - Math.floor((r - 290) / 2)) : g; // (the causeway off the bridge)
  }
  free(x, y, z) { return !this.world.isSolid(Math.floor(x), y, Math.floor(z)) && !this.world.isSolid(Math.floor(x), y + 1, Math.floor(z)); }
  // Foes can go after the ones near you.
  targets(px, pz) { return this.list.filter(f => f.hp > 0 && Math.hypot(f.pos.x - px, f.pos.z - pz) < 140).map(f => { f.tgt.hp = f.hp; return f.tgt; }); }
  hurt(f, dmg) {
    if (f.hp <= 0) return;
    f.hp -= dmg; f.hurtT = 8;
    for (const m of f.root.userData.mats) m.emissive.setRGB(0.6, 0, 0); f.flash = 0.15;
    if (f.travel && f.dir > 0) f.dir = -1; // turn back for the city
    if (f.hp > 0) return;
    f.hp = 0; f.dead = 0.001;
    this.hooks.died(f);
    this.respawn.push(90 + Math.random() * 90);
  }
  nearest(p, r = 3.5) { let b = null, bd = r; for (const f of this.list) { if (f.hp <= 0) continue; const d = Math.hypot(f.pos.x - p.pos.x, f.pos.z - p.pos.z); if (d < bd && Math.abs(f.pos.y - p.pos.y) < 3) { bd = d; b = f; } } return b; }
  // Talk: they stop, turn to you, and say something.
  talk(f, p) {
    f.talkT = 5; f.yaw = Math.atan2(-(p.pos.x - f.pos.x), -(p.pos.z - f.pos.z));
    if (f.talkObj) this.scene.remove(f.talkObj);
    const line = f.travel && Math.random() < 0.5 ? pick(TRAVEL) : pick(LINES);
    f.talkObj = bubble(`${f.name} the ${f.role}: "${line}"`); this.scene.add(f.talkObj);
    this.hooks.sfx('click');
  }
  update(dt, player) {
    // Newcomers take the place of the fallen.
    for (let i = this.respawn.length - 1; i >= 0; i--) if ((this.respawn[i] -= dt) <= 0) { this.respawn.splice(i, 1); this.add(Math.random() < 0.4 && this.routes.length > 0); }
    const px = player ? player.pos.x : 0, pz = player ? player.pos.z : 0;
    this.list = this.list.filter(f => {
      if (f.dead) { // fallen: topple and fade away
        f.dead += dt; f.root.rotation.z = Math.min(1.5, f.dead * 3); if (f.talkObj) { this.scene.remove(f.talkObj); f.talkObj = null; }
        if (f.dead > 4) { this.scene.remove(f.root); return false; }
        return true;
      }
      const near = Math.hypot(f.pos.x - px, f.pos.z - pz) < 260;
      f.root.visible = near;
      if (f.flash > 0 && (f.flash -= dt) <= 0) for (const m of f.root.userData.mats) m.emissive.setRGB(0, 0, 0);
      f.hurtT = Math.max(0, f.hurtT - dt); if (!f.hurtT && f.hp < f.maxHp) f.hp = Math.min(f.maxHp, f.hp + 2 * dt);
      let moving = 0;
      if (f.talkT > 0) { f.talkT -= dt; if (f.talkObj) { f.talkObj.position.set(f.pos.x, f.pos.y + 2.6, f.pos.z); if (f.talkT <= 0) { this.scene.remove(f.talkObj); f.talkObj = null; } } }
      else if (f.travel) {
        // Down the road (and, after a rest at the far end, back again); twice as fast when fleeing.
        if (f.wait > 0) f.wait -= dt;
        else {
          const sp = (f.hurtT > 0 ? 4.5 : 2.2) * dt; f.s += sp * f.dir; moving = 1;
          if (f.s >= f.len) { f.s = f.len; f.dir = -1; f.wait = 20 + Math.random() * 30; }
          if (f.s <= 0) { f.s = 0; f.dir = 1; f.wait = 30 + Math.random() * 60; f.route = pick(this.routes); f.len = 0; for (let i = 1; i < f.route.length; i++) f.len += Math.hypot(f.route[i][0] - f.route[i - 1][0], f.route[i][1] - f.route[i - 1][1]); }
        }
        const [x, z, yaw] = this.at(f); f.pos.set(x, this.ground(x, z), z); f.yaw = yaw;
        for (const w of f.cart.userData.wheels) w.rotation.x -= moving * dt * 5;
      } else if (near || Math.hypot(f.pos.x, f.pos.z) < 220) {
        // Strolling the plaza and streets: somewhere new now and then; around anything in the way.
        if (f.wait > 0) f.wait -= dt;
        else {
          if (!f.target) { const a = Math.random() * 6.28, r = R_IN - 4 + Math.random() * (Math.random() < 0.6 ? 14 : 150); f.target = [Math.cos(a) * r, Math.sin(a) * r]; }
          const dx = f.target[0] - f.pos.x, dz = f.target[1] - f.pos.z, d = Math.hypot(dx, dz), sp = (f.hurtT > 0 ? 4 : 1.5) * dt;
          if (d < 0.6) { f.target = null; f.wait = 3 + Math.random() * 10; }
          else {
            const nx = f.pos.x + dx / d * sp, nz = f.pos.z + dz / d * sp;
            if (this.free(nx, CITY_H, nz)) { f.pos.x = nx; f.pos.z = nz; f.yaw = Math.atan2(-dx, -dz); moving = 1; } else { f.target = null; f.wait = 1; }
          }
        }
        f.pos.y = CITY_H;
      }
      f.root.rotation.y = f.yaw; f.phase += dt * 6 * moving;
      pose(f.root, f.phase, moving, 0, 0);
      return true;
    });
  }
}
