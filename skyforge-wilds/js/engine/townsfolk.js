// The people of the White City. Some stroll the plaza and the streets; others push carts of goods out of the gates
// and travel the whole road network, from place to place across the valley, coming home now and then to rest. Talk to one (E / A / tap) and they'll tell you
// whatever is on their mind. Foes out there will attack them, and they can die (a newcomer arrives to take their
// place a while later). Not saved: the city fills up again each time you play.
import * as THREE from 'three';
import { makeBody, pose } from './creatures.js';
import { roadsFor, trailAt, groundAt, CITY_H } from '../gen/terrain.js';
import { coastPlan } from '../gen/coast.js';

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
// Down in Gullhaven, the harbour town on the coast.
const PORT_LINES = [
  'Fresh fish! Well... fresh-ish.', "Saltbeard's lot were seen off the point again.", "The lighthouse keeper hasn't come down in a week.",
  'Mind the gulls. They steal everything.', 'You came through the Great Tunnel? Brave soul.', "There's wrecks all down the coast. Crabs the size of carts, mind.",
  'My nets came up empty again. The sea is sulking.', "If you're after Saltbeard, his fort's up the coast. Don't go alone.",
  'Smugglers used the sea caves. Folk say they left something behind.', 'Tide comes in, tide goes out. Never a word of thanks.',
  'Those drowned sailors walk the beaches at night. Or the day. Whenever, really.', 'A dinosaur on a boat? I have seen it. Once. Never again.',
];
const PORT_ROLES = ['fisher', 'sailor', 'net-mender', 'dockhand', 'fishmonger', 'harbourmaster', 'boat-builder'];
const R_IN = 30, R_GATE = 205; // plaza edge, just outside the gate, the road's first stop past the bridge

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
    // The road network as a graph: road ends that meet are one stop; each road is a way between two stops.
    this.nodes = [];
    const nodeAt = (x, z) => { for (const n of this.nodes) if (Math.hypot(n.x - x, n.z - z) < 8) return n; const n = { x, z, edges: [] }; this.nodes.push(n); return n; };
    for (const rd of roadsFor(seed)) {
      const pts = [[rd.segs[0].ax, rd.segs[0].az], ...rd.segs.map(g => [g.bx, g.bz])], a = nodeAt(...pts[0]), b = nodeAt(...pts[pts.length - 1]);
      if (a === b) continue;
      a.edges.push({ to: b, pts }); b.edges.push({ to: a, pts: [...pts].reverse() });
    }
    this.cityNodes = this.nodes.filter(n => { const r = Math.hypot(n.x, n.z); return r > 285 && r < 315 && n.edges.length; });
    this.routes = this.cityNodes; // (anything to travel at all?)
    for (let i = 0; i < 12; i++) this.add(false);
    this.port = coastPlan(seed)?.town; if (this.port) for (let i = 0; i < 10; i++) this.add(false, false, this.port);
    if (this.cityNodes.length) for (let i = 0; i < 16; i++) this.add(true, i < 12); // (most already out on the roads, all over the valley)
  }
  // A new townsperson: a stroller in the city, or a traveller with a cart (s0: how far along its route it starts).
  add(travel, outThere = false, home = null) {
    const look = { skin: pick([0xe0b090, 0xc89070, 0x8a5a3a, 0xf0c8a0, 0x6a4028]), cloth: pick([0x7a3b1e, 0x3a5a7a, 0x5a7a3a, 0x7a6a3a, 0x6a3a6a, 0x9a8a6a, 0x3a3a4a]),
      hair: pick([0x2a1a10, 0x6a3a1a, 0xc8a050, 0x9a9a9a, 0x1a1a1a, 0xa04a2a]), human: true, size: 0.85 + Math.random() * 0.15 };
    const root = makeBody(look); this.scene.add(root);
    const f = { root, pos: root.position, name: pick(NAMES), role: travel ? 'merchant' : home ? pick(PORT_ROLES) : pick(ROLES), home, hp: 40, maxHp: 40, phase: Math.random() * 6, yaw: 0,
      travel, pts: null, i: 0, u: 0, wait: 0, target: null, talkT: 0, hurtT: 0, dead: 0, talkObj: null };
    if (travel) { f.cart = cartMesh(); root.add(f.cart); this.startTrip(f, outThere); }
    else if (home) { const u = -4 + Math.random() * 4, v = 4 + Math.random(); root.position.set(home.x + u * home.ex - v * home.ez, home.Y, home.z + u * home.ez + v * home.ex); } // (by the well on the square)
    else { const a = Math.random() * 6.28, r = R_IN - 3 + Math.random() * 6; root.position.set(Math.cos(a) * r, CITY_H, Math.sin(a) * r); }
    f.tgt = { pos: f.pos, isFolk: true, f, hp: f.hp }; // (what foes aim at)
    this.list.push(f); return f;
  }
  // --- Travellers: out of the city, from stop to stop along the roads (never straight back the way they came), and
  // after a while home again by the shortest way, to rest in the plaza before the next trip.
  cityPath(n, inward) { // a city stop ↔ the gate ↔ the plaza
    const ux = Math.round(n.x / 300), uz = Math.round(n.z / 300), p = [[n.x, n.z], [ux * R_GATE, uz * R_GATE], [ux * R_IN, uz * R_IN]];
    return inward ? p : p.reverse();
  }
  go(f, pts, trip) { f.pts = pts; f.i = 0; f.u = 0; f.trip = trip; }
  startTrip(f, outThere) {
    if (outThere) { // already out on the roads somewhere (part way along a road)
      const n = pick(this.nodes.filter(m => m.edges.length)), e = pick(n.edges);
      f.at = n; f.legs = 4 + Math.floor(Math.random() * 10); this.go(f, e.pts, 'roam'); f.next = e.to;
      f.i = Math.floor(Math.random() * (e.pts.length - 1));
      return;
    }
    const n = pick(this.cityNodes); f.next = n; this.go(f, this.cityPath(n, false), 'leave'); f.wait = Math.random() * 20;
  }
  // Arrived at the end of the current stretch: what next?
  arrive(f) {
    if (f.trip === 'home') { f.wait = 30 + Math.random() * 60; const n = pick(this.cityNodes); f.next = n; this.go(f, this.cityPath(n, false), 'leave'); return; }
    if (f.trip === 'tocity') { this.go(f, this.cityPath(f.next, true), 'home'); return; }
    const n = f.next; f.legs = (f.legs ?? 6 + Math.floor(Math.random() * 8)) - 1;
    if (f.trip === 'leave') f.legs = 5 + Math.floor(Math.random() * 10);
    if (f.legs <= 0) { // home by the shortest way
      const path = this.route(n, m => this.cityNodes.includes(m));
      if (path) { this.go(f, path.pts, 'tocity'); f.next = path.end; return; }
    }
    const ways = n.edges.filter(e => e.to !== f.at && e.pts.length > 1), e = pick(ways.length ? ways : n.edges);
    if (!e) { f.legs = 0; return; }
    if (n.edges.length > 2 && Math.random() < 0.3) f.wait = 5 + Math.random() * 15; // (a rest at a crossroads)
    f.at = n; f.next = e.to; this.go(f, e.pts, 'roam');
  }
  // Breadth-first from stop `a` to the nearest stop that passes `goal`: the points of the way, joined up.
  route(a, goal) {
    const prev = new Map([[a, null]]), q = [a];
    while (q.length) {
      const n = q.shift();
      if (goal(n) && n !== a) { const legs = []; let m = n; while (prev.get(m)) { legs.unshift(prev.get(m).e); m = prev.get(m).n; } return { end: n, pts: legs.flatMap((e, k) => (k ? e.pts.slice(1) : e.pts)) }; }
      for (const e of n.edges) if (!prev.has(e.to)) { prev.set(e.to, { n, e }); q.push(e.to); }
    }
    return null;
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
    if (f.hp > 0) return;
    f.hp = 0; f.dead = 0.001;
    this.hooks.died(f);
    this.respawn.push({ t: 90 + Math.random() * 90, home: f.home });
  }
  nearest(p, r = 3.5) { let b = null, bd = r; for (const f of this.list) { if (f.hp <= 0) continue; const d = Math.hypot(f.pos.x - p.pos.x, f.pos.z - p.pos.z); if (d < bd && Math.abs(f.pos.y - p.pos.y) < 3) { bd = d; b = f; } } return b; }
  // Talk: they stop, turn to you, and say something.
  talk(f, p) {
    f.talkT = 5; f.yaw = Math.atan2(-(p.pos.x - f.pos.x), -(p.pos.z - f.pos.z));
    if (f.talkObj) this.scene.remove(f.talkObj);
    const line = f.home ? pick(PORT_LINES) : f.travel && Math.random() < 0.5 ? pick(TRAVEL) : pick(LINES);
    f.talkObj = bubble(`${f.name} the ${f.role}: "${line}"`); this.scene.add(f.talkObj);
    this.hooks.sfx('click');
  }
  update(dt, player) {
    // Newcomers take the place of the fallen.
    for (let i = this.respawn.length - 1; i >= 0; i--) if ((this.respawn[i].t -= dt) <= 0) { const { home } = this.respawn[i]; this.respawn.splice(i, 1); this.add(!home && Math.random() < 0.5 && this.cityNodes.length > 0, false, home); }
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
        // Along the current stretch of road; faster when fleeing.
        if (f.wait > 0) f.wait -= dt;
        else if (f.pts) {
          let left = (f.hurtT > 0 ? 4.5 : 2.2) * dt; moving = 1;
          while (left > 0 && f.pts) {
            const [ax, az] = f.pts[f.i], [bx, bz] = f.pts[f.i + 1], L = Math.hypot(bx - ax, bz - az);
            if (f.u + left < L) { f.u += left; left = 0; } else { left -= L - f.u; f.u = 0; f.i++; if (f.i >= f.pts.length - 1) { f.i = f.pts.length - 2; f.u = Math.hypot(f.pts[f.i + 1][0] - f.pts[f.i][0], f.pts[f.i + 1][1] - f.pts[f.i][1]); this.arrive(f); break; } }
          }
        }
        if (f.pts) {
          const [ax, az] = f.pts[f.i], [bx, bz] = f.pts[f.i + 1], L = Math.hypot(bx - ax, bz - az) || 1, k = Math.min(1, f.u / L);
          const x = ax + (bx - ax) * k, z = az + (bz - az) * k;
          f.pos.set(x, this.ground(x, z), z); if (L > 0.01) f.yaw = Math.atan2(-(bx - ax), -(bz - az));
        }
        for (const w of f.cart.userData.wheels) w.rotation.x -= moving * dt * 5;
      } else if (near || (!f.home && Math.hypot(f.pos.x, f.pos.z) < 220)) {
        // Strolling the plaza and streets: somewhere new now and then; around anything in the way.
        if (f.wait > 0) f.wait -= dt;
        else {
          const H = f.home, Y = H ? H.Y : CITY_H;
          if (!f.target && H) f.target = [H.x + (Math.random() - 0.5) * 42, H.z + (Math.random() - 0.5) * 42];
          if (!f.target) { const a = Math.random() * 6.28, r = R_IN - 4 + Math.random() * (Math.random() < 0.6 ? 14 : 150); f.target = [Math.cos(a) * r, Math.sin(a) * r]; }
          const dx = f.target[0] - f.pos.x, dz = f.target[1] - f.pos.z, d = Math.hypot(dx, dz), sp = (f.hurtT > 0 ? 4 : 1.5) * dt;
          if (d < 0.6) { f.target = null; f.wait = 3 + Math.random() * 10; }
          else {
            const nx = f.pos.x + dx / d * sp, nz = f.pos.z + dz / d * sp;
            if (this.free(nx, Y, nz)) { f.pos.x = nx; f.pos.z = nz; f.yaw = Math.atan2(-dx, -dz); moving = 1; } else { f.target = null; f.wait = 1; }
          }
        }
        f.pos.y = f.home ? f.home.Y : CITY_H;
      }
      f.root.rotation.y = f.yaw; f.phase += dt * 6 * moving;
      pose(f.root, f.phase, moving, 0, 0);
      return true;
    });
  }
}
