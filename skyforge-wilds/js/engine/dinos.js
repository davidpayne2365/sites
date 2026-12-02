// Dinosaurs: Thrain's reward for every third relic. Each one is yours for good: it stays exactly where you get off,
// runs faster and jumps higher than you, swims, fights with its own bite and has its own health. If it dies, it's
// gone (the next one comes three relics later). Built from blocks like everything else. Saved in the browser.
import * as THREE from 'three';

// s: model scale; ht: hip height; len / w / bh: body; neck, up: neck length and lift; head; tail. Stats: hp, speed
// (times your running speed), jump (jump speed), bite (damage), reach, swim (times your swimming speed).
export const SPECIES = [
  { id: 'raptor', name: 'Raptor', s: 1.0, ht: 0.75, len: 1.3, w: 0.55, bh: 0.55, neck: 0.45, up: 0.7, head: 0.55, tail: 1.5, teeth: true,
    skin: 0x8a6a3a, belly: 0xd8c8a0, mark: 0x4a3020, hp: 90, speed: 2.4, jump: 13, bite: 22, reach: 3.0, swim: 1.1 },
  { id: 'gallimimus', name: 'Gallimimus', s: 1.05, ht: 1.0, len: 1.1, w: 0.5, bh: 0.5, neck: 1.0, up: 1.0, head: 0.4, tail: 1.4,
    skin: 0xa08a64, belly: 0xeee0c8, mark: 0x6a5a40, hp: 80, speed: 3.1, jump: 14, bite: 16, reach: 3.0, swim: 1.2 },
  { id: 'pachy', name: 'Pachycephalosaurus', s: 1.1, ht: 0.8, len: 1.4, w: 0.7, bh: 0.7, neck: 0.4, up: 0.4, head: 0.6, tail: 1.4, dome: true,
    skin: 0x6a7a4a, belly: 0xc8c09a, mark: 0x8a5a3a, hp: 150, speed: 2.3, jump: 13, bite: 30, reach: 3.2, swim: 1.0 },
  { id: 'parasaur', name: 'Parasaurolophus', s: 1.4, ht: 0.9, len: 1.6, w: 0.8, bh: 0.8, neck: 0.8, up: 0.8, head: 0.55, tail: 1.7, crest: true,
    skin: 0x5a7a6a, belly: 0xd0d0b0, mark: 0xa05a3a, hp: 190, speed: 2.3, jump: 13, bite: 26, reach: 3.4, swim: 2.0 },
  { id: 'stego', name: 'Stegosaurus', quad: true, s: 1.5, ht: 0.7, len: 1.8, w: 0.9, bh: 0.9, neck: 0.4, up: -0.2, head: 0.45, tail: 1.6, plates: true,
    skin: 0x6a7a3a, belly: 0xc0b890, mark: 0xb05a2a, hp: 280, speed: 1.9, jump: 12, bite: 36, reach: 3.6, swim: 0.9 },
  { id: 'ankylo', name: 'Ankylosaurus', quad: true, s: 1.4, ht: 0.55, len: 1.8, w: 1.1, bh: 0.7, neck: 0.25, up: -0.1, head: 0.55, tail: 1.5, club: true,
    skin: 0x7a6a4a, belly: 0xb8a888, mark: 0x4a3a2a, hp: 360, speed: 1.8, jump: 11.5, bite: 40, reach: 3.8, swim: 0.8 },
  { id: 'trike', name: 'Triceratops', quad: true, s: 1.7, ht: 0.7, len: 1.9, w: 1.0, bh: 0.95, neck: 0.3, up: -0.1, head: 0.8, tail: 1.1, horns: true,
    skin: 0x6a5a3a, belly: 0xc8b890, mark: 0x9a3a2a, hp: 420, speed: 2.0, jump: 12, bite: 50, reach: 4.0, swim: 0.9 },
  { id: 'spino', name: 'Spinosaurus', s: 2.0, ht: 0.95, len: 1.8, w: 0.75, bh: 0.75, neck: 0.6, up: 0.5, head: 0.7, tail: 2.0, sail: true, teeth: true, snout: true,
    skin: 0x4a5a4a, belly: 0xc0b8a0, mark: 0xb04a2a, hp: 470, speed: 2.3, jump: 13, bite: 62, reach: 4.2, swim: 2.8 },
  { id: 'trex', name: 'Tyrannosaurus', s: 2.2, ht: 1.0, len: 1.6, w: 0.85, bh: 0.9, neck: 0.45, up: 0.35, head: 0.95, tail: 1.8, teeth: true,
    skin: 0x5a4a32, belly: 0xb8a888, mark: 0x3a2a1e, hp: 560, speed: 2.6, jump: 14, bite: 80, reach: 4.4, swim: 1.2 },
  // The wild ones of the overhaul (PLAN.md, phase D): added after, so saved dinosaurs keep their kind.
  { id: 'compy', name: 'Compsognathus', s: 0.38, ht: 0.75, len: 1.0, w: 0.4, bh: 0.45, neck: 0.55, up: 0.7, head: 0.5, tail: 1.6, teeth: true,
    skin: 0x6a8a4a, belly: 0xd8d8a8, mark: 0x3a4a2a, hp: 30, speed: 2.6, jump: 13, bite: 6, reach: 2.2, swim: 1.0 },
  { id: 'dilo', name: 'Dilophosaurus', s: 1.15, ht: 0.8, len: 1.3, w: 0.55, bh: 0.55, neck: 0.5, up: 0.6, head: 0.55, tail: 1.6, teeth: true, crest: true,
    skin: 0x7a7a3a, belly: 0xd8c890, mark: 0xb0402a, hp: 130, speed: 2.4, jump: 13, bite: 30, reach: 3.2, swim: 1.1 },
  { id: 'iguanodon', name: 'Iguanodon', s: 1.55, ht: 0.85, len: 1.7, w: 0.9, bh: 0.9, neck: 0.6, up: 0.6, head: 0.55, tail: 1.6,
    skin: 0x5a6a5a, belly: 0xc8c0a0, mark: 0x3a4a3a, hp: 260, speed: 2.1, jump: 12.5, bite: 34, reach: 3.6, swim: 1.2 },
  { id: 'brachio', name: 'Brachiosaurus', quad: true, s: 2.5, ht: 1.05, len: 1.8, w: 1.0, bh: 1.0, neck: 2.3, up: 1.15, head: 0.45, tail: 1.5,
    skin: 0x6a7280, belly: 0xc8c8c0, mark: 0x4a5260, hp: 900, speed: 1.7, jump: 11, bite: 50, reach: 5.0, swim: 1.0 },
  { id: 'diplo', name: 'Diplodocus', quad: true, s: 2.2, ht: 0.8, len: 2.0, w: 0.9, bh: 0.85, neck: 2.4, up: 0.35, head: 0.4, tail: 2.7,
    skin: 0x7a6a5a, belly: 0xd0c0a8, mark: 0x5a3a2a, hp: 720, speed: 1.8, jump: 11, bite: 46, reach: 4.8, swim: 1.0 },
  { id: 'allo', name: 'Allosaurus', s: 1.9, ht: 0.95, len: 1.6, w: 0.75, bh: 0.8, neck: 0.45, up: 0.4, head: 0.8, tail: 1.8, teeth: true,
    skin: 0x8a5a3a, belly: 0xd0b890, mark: 0x5a2a1a, hp: 460, speed: 2.5, jump: 13.5, bite: 64, reach: 4.2, swim: 1.1 },
  { id: 'styraco', name: 'Styracosaurus', quad: true, s: 1.55, ht: 0.7, len: 1.8, w: 1.0, bh: 0.9, neck: 0.3, up: -0.1, head: 0.75, tail: 1.1, horns: true,
    skin: 0x8a7a4a, belly: 0xd0c098, mark: 0x3a5a7a, hp: 380, speed: 2.0, jump: 12, bite: 46, reach: 3.9, swim: 0.9 },
  // Ice Age mammals (the same block bodies, with fur colours, tusks, trunks, sabre teeth, ears and humps).
  { id: 'mammoth', name: 'Woolly Mammoth', quad: true, s: 2.2, ht: 0.95, len: 1.6, w: 1.2, bh: 1.15, neck: 0.3, up: -0.35, head: 0.9, tail: 0.45, tusks: true, trunk: true, ears: true, hump: true,
    skin: 0x6a4a2a, belly: 0x5a3e22, mark: 0x4a3018, hp: 820, speed: 1.9, jump: 11, bite: 56, reach: 4.6, swim: 1.0 },
  { id: 'rhino', name: 'Woolly Rhinoceros', quad: true, s: 1.6, ht: 0.65, len: 1.7, w: 1.1, bh: 0.95, neck: 0.3, up: -0.25, head: 0.7, tail: 0.4, rhino: true, ears: true, hump: true,
    skin: 0x7a6a50, belly: 0x6a5a42, mark: 0x5a4a34, hp: 430, speed: 2.1, jump: 11.5, bite: 44, reach: 3.8, swim: 0.9 },
  { id: 'smilodon', name: 'Smilodon', quad: true, s: 1.0, ht: 0.6, len: 1.4, w: 0.55, bh: 0.55, neck: 0.35, up: 0.2, head: 0.5, tail: 0.6, sabre: true, ears: true,
    skin: 0xb08a50, belly: 0xe0c8a0, mark: 0x7a5a30, hp: 170, speed: 2.7, jump: 14, bite: 40, reach: 3.0, swim: 1.0 },
  { id: 'direwolf', name: 'Dire Wolf', quad: true, s: 0.9, ht: 0.6, len: 1.3, w: 0.45, bh: 0.5, neck: 0.4, up: 0.3, head: 0.5, tail: 0.8, snout: true, ears: true,
    skin: 0x6a6a6e, belly: 0xb0b0b4, mark: 0x3a3a3e, hp: 100, speed: 2.6, jump: 13.5, bite: 26, reach: 2.8, swim: 1.1 },
  // Pterosaurs (flying reptiles): ride one and press jump to take off; it flies where you look (fly: its speed in the air).
  { id: 'pteranodon', name: 'Pteranodon', quad: true, s: 1.0, ht: 0.45, len: 0.9, w: 0.45, bh: 0.45, neck: 0.5, up: 0.4, head: 0.75, tail: 0.15, crest: true, wings: 2.6,
    skin: 0x9a8a78, belly: 0xe0d8c8, mark: 0x7a3a2a, hp: 120, speed: 1.5, jump: 10, bite: 14, reach: 2.6, swim: 0.8, fly: 16 },
  { id: 'quetzal', name: 'Quetzalcoatlus', quad: true, s: 1.5, ht: 0.7, len: 0.9, w: 0.5, bh: 0.5, neck: 0.9, up: 0.6, head: 0.8, tail: 0.15, crest: true, wings: 3.2,
    skin: 0x7a8a96, belly: 0xd8dce0, mark: 0xb04a30, hp: 220, speed: 1.8, jump: 10, bite: 20, reach: 3.4, swim: 0.8, fly: 20 },
  // A swimming reptile (a plesiosaur): lives in deep water, fast there, slow on land (swimmer: floats at the surface).
  { id: 'elasmo', name: 'Elasmosaurus', quad: true, s: 1.6, ht: 0.25, len: 1.6, w: 0.8, bh: 0.6, neck: 1.9, up: 0.12, head: 0.35, tail: 0.7, swimmer: true,
    skin: 0x4a6a7a, belly: 0xc8d8d8, mark: 0x2a3a4a, hp: 300, speed: 0.5, jump: 6, bite: 24, reach: 3.6, swim: 2.4 },
];
// Reward k (0, 1, 2...) is the next species along, three of each, the Tyrannosaurus last.
export const speciesOf = k => Math.min(SPECIES.length - 1, Math.floor(k / 3));
const NAMES = ['Fang', 'Ember', 'Bramble', 'Thunder', 'Pebble', 'Moss', 'Rook', 'Scarlet', 'Ash', 'Talon', 'Juniper', 'Boulder', 'Sable', 'Flint',
  'Cinder', 'Willow', 'Storm', 'Rust', 'Briar', 'Echo', 'Onyx', 'Clover', 'Blaze', 'Fern', 'Slate', 'Hazel', 'Titan', 'Rex'];
const SAVE = 'skyforge.wilds.dinos.v1';
export const WORK = 40, BAG_MAX = 30; // a parked dinosaur's job: one find every 40 seconds, up to 30
export const GROW = 900; // seconds for a hatchling to grow up (berries speed it up)

const geo = new Map();
const box = (w, h, d) => { const k = `${w},${h},${d}`; if (!geo.has(k)) geo.set(k, new THREE.BoxGeometry(w, h, d)); return geo.get(k); };
function part(g, w, h, d, m, x, y, z) { const o = new THREE.Mesh(box(w, h, d), m); o.position.set(x, y, z); g.add(o); return o; }

// The model. Forward is -z; the feet stand at y = 0.
export function buildDino(sp) {
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body); body.scale.setScalar(sp.s);
  const lam = c => new THREE.MeshLambertMaterial({ color: c });
  const skin = lam(sp.skin), belly = lam(sp.belly), mark = lam(sp.mark), dark = lam(0x2a2420), eye = lam(0x141414), bone = lam(0xe8dcc0);
  const H = sp.ht, L = sp.len, W = sp.w, BH = sp.bh;
  part(body, W, BH, L, skin, 0, H + BH / 2, 0);
  part(body, W * 0.8, BH * 0.25, L * 0.85, belly, 0, H + BH * 0.1, 0);
  part(body, W * 0.5, 0.06, L * 0.7, mark, 0, H + BH + 0.03, 0); // a stripe down the back
  const legs = [];
  const leg = (x, z, thick) => {
    const g = new THREE.Group(); g.position.set(x, H, z);
    part(g, thick, H, thick * 1.2, skin, 0, -H / 2, 0); part(g, thick * 1.3, 0.12, thick * 1.7, dark, 0, -H + 0.06, -0.06);
    body.add(g); legs.push(g);
  };
  if (sp.quad) { leg(-W * 0.36, -L * 0.36, 0.28); leg(W * 0.36, -L * 0.36, 0.28); leg(-W * 0.36, L * 0.34, 0.32); leg(W * 0.36, L * 0.34, 0.32); }
  else {
    leg(-W * 0.34, L * 0.12, 0.3); leg(W * 0.34, L * 0.12, 0.3);
    for (const x of [-W * 0.42, W * 0.42]) part(body, 0.1, 0.32, 0.1, skin, x, H + BH * 0.2, -L * 0.4).rotation.x = 0.6; // little arms
  }
  // Neck and head (the head turns for a bite).
  const neck = new THREE.Group(); neck.position.set(0, H + BH * 0.7, -L / 2 + 0.05); neck.rotation.x = sp.up; body.add(neck);
  const nw = Math.max(0.3, W * 0.42);
  part(neck, nw, nw, sp.neck + 0.1, skin, 0, 0, -sp.neck / 2);
  const head = new THREE.Group(); head.position.set(0, 0, -sp.neck); head.rotation.x = -sp.up; neck.add(head);
  const hs = sp.head, hl = hs * (sp.snout ? 1.8 : 1.3);
  part(head, hs * 0.8, hs * 0.6, hl, skin, 0, hs * 0.1, -hl / 2);
  const jaw = part(head, hs * 0.7, hs * 0.2, hl * 0.9, mark, 0, -hs * 0.28, -hl * 0.46);
  for (const x of [-hs * 0.41, hs * 0.41]) part(head, 0.02, hs * 0.12, hs * 0.12, eye, x, hs * 0.22, -hl * 0.22);
  if (sp.teeth) for (const x of [-hs * 0.3, hs * 0.3]) part(head, 0.05, hs * 0.14, hl * 0.6, bone, x, -hs * 0.17, -hl * 0.6);
  if (sp.dome) part(head, hs * 0.85, hs * 0.45, hs * 0.85, mark, 0, hs * 0.5, -hl * 0.3);
  if (sp.crest) part(head, 0.12, 0.12, hs * 2.2, mark, 0, hs * 0.5, hs * 0.5).rotation.x = -0.35;
  if (sp.tusks) for (const x of [-hs * 0.35, hs * 0.35]) { const t = part(head, 0.12, 0.12, hs * 1.4, bone, x, -hs * 0.35, -hl * 0.85); t.rotation.x = -0.6; }
  if (sp.trunk) part(head, hs * 0.28, hs * 1.3, hs * 0.28, skin, 0, -hs * 0.75, -hl * 0.98);
  if (sp.crest) part(head, 0.06, hs * 0.45, hl * 0.9, mark, 0, hs * 0.45, hl * 0.45).rotation.x = 0.35; // (the crest, sweeping back)
  if (sp.sabre) for (const x of [-hs * 0.18, hs * 0.18]) part(head, 0.05, hs * 0.55, 0.06, bone, x, -hs * 0.5, -hl * 0.75);
  if (sp.ears) for (const x of [-hs * 0.38, hs * 0.38]) part(head, hs * (sp.trunk ? 0.5 : 0.2), hs * (sp.trunk ? 0.6 : 0.3), 0.06, mark, x * (sp.trunk ? 1.3 : 1), hs * 0.45, -hl * 0.1);
  if (sp.rhino) { part(head, 0.14, hs * 0.8, 0.14, bone, 0, hs * 0.45, -hl * 0.9).rotation.x = 0.35; part(head, 0.1, hs * 0.4, 0.1, bone, 0, hs * 0.35, -hl * 0.6); }
  if (sp.hump) part(body, W * 0.85, BH * 0.45, L * 0.45, mark, 0, H + BH + BH * 0.18, -L * 0.18);
  if (sp.horns) {
    part(head, hs * 1.9, hs * 1.3, 0.12, mark, 0, hs * 0.55, hs * 0.05);                    // the frill
    for (const x of [-hs * 0.25, hs * 0.25]) part(head, 0.09, 0.09, hs * 0.9, bone, x, hs * 0.45, -hl * 0.55).rotation.x = 0.45;
    part(head, 0.08, 0.08, hs * 0.4, bone, 0, hs * 0.25, -hl * 0.95).rotation.x = 0.6;     // the nose horn
  }
  // Tail, in two pieces (it sways).
  const tail = new THREE.Group(); tail.position.set(0, H + BH * 0.6, L / 2 - 0.05); tail.rotation.x = -0.12; body.add(tail);
  part(tail, W * 0.6, BH * 0.55, sp.tail * 0.55, skin, 0, 0, sp.tail * 0.27);
  const tip = new THREE.Group(); tip.position.set(0, 0, sp.tail * 0.52); tail.add(tip);
  part(tip, W * 0.35, BH * 0.32, sp.tail * 0.5, skin, 0, 0, sp.tail * 0.25);
  if (sp.club) part(tip, W * 0.7, BH * 0.45, 0.45, mark, 0, 0, sp.tail * 0.5);
  if (sp.plates) {
    for (let k = 0; k < 6; k++) part(body, 0.08, 0.3 + 0.2 * Math.sin((k + 0.5) / 6 * Math.PI), 0.32, mark, 0, H + BH + 0.2, -L * 0.42 + k * L * 0.17);
    for (const x of [-0.15, 0.15]) part(tip, 0.06, 0.06, 0.5, bone, x, 0.12, sp.tail * 0.42).rotation.x = -0.6;
  }
  if (sp.club) for (let k = 0; k < 5; k++) for (const x of [-W * 0.42, W * 0.42]) part(body, 0.12, 0.14, 0.14, bone, x, H + BH * 0.9, -L * 0.4 + k * L * 0.2);
  if (sp.sail) for (let k = 0; k < 7; k++) part(body, 0.06, 0.5 + 0.55 * Math.sin((k + 0.5) / 7 * Math.PI), 0.24, mark, 0, H + BH + 0.4, -L * 0.42 + k * L * 0.14);
  // Wings: long flat arms from the shoulders, folded back on the ground, flapping in the air.
  let wings = null;
  if (sp.wings) wings = [1, -1].map(side => {
    const g = new THREE.Group(); g.position.set(side * W / 2, H + BH * 0.85, -L * 0.15); body.add(g); g.userData.side = side;
    part(g, sp.wings, 0.1, L * 0.6, skin, side * sp.wings / 2, 0, 0.05);
    part(g, sp.wings * 0.5, 0.06, 0.12, mark, side * sp.wings * 0.75, 0.02, -L * 0.25);
    g.rotation.y = -side * 1.25; g.scale.x = 0.4; return g;
  });
  root.userData = { body, legs, neck, head, jaw, tail, tip, wings, mats: [skin, belly, mark], sp };
  return root;
}

// A name and health bar over a parked dinosaur.
function label(d, sp) {
  const cv = d.cv || (d.cv = document.createElement('canvas')); cv.width = 384; cv.height = 64;
  const g = cv.getContext('2d'); g.clearRect(0, 0, 384, 64);
  g.font = '700 24px system-ui,sans-serif'; g.textAlign = 'center'; g.lineWidth = 5; g.strokeStyle = 'rgba(0,0,0,.85)'; g.fillStyle = '#fff';
  const t = d.grow < 1 ? `${d.name} the baby ${sp.name} (${Math.floor(d.grow * 100)}%)` : `${d.name} the ${sp.name}`; g.strokeText(t, 192, 26); g.fillText(t, 192, 26);
  g.fillStyle = 'rgba(0,0,0,.7)'; g.fillRect(112, 38, 160, 12); g.fillStyle = d.hp / sp.hp > 0.35 ? '#5fd35a' : '#ff8a2a'; g.fillRect(114, 40, 156 * d.hp / sp.hp, 8);
}

export class Dinos {
  constructor(scene, hooks) {
    Object.assign(this, { scene, hooks });
    let s = null; try { s = JSON.parse(localStorage.getItem(SAVE)); } catch (e) { /* ignore */ }
    this.s = { gifted: 0, list: [], ...(s || {}) };
    this.meshes = new Map(); this.dying = []; this.saveT = 0;
    // (dinosaurs given before the plaza spot moved stood against the tower: out onto the open plaza with them)
    let moved = false;
    for (const d of this.s.list) { const r = Math.hypot(d.x, d.z); if (r < 22.5 && d.y > 60 && d.y < 95) { const k = 23.5 / (r || 1); d.x = r ? d.x * k : 23.5; d.z *= k; moved = true; } }
    if (moved) this.save();
  }
  save() { try { localStorage.setItem(SAVE, JSON.stringify({ gifted: this.s.gifted, wild: this.s.wild || 0, list: this.s.list.map(({ id, sp, name, hp, x, y, z, yaw, grow, bag }) => ({ id, sp, name, hp, x, y, z, yaw, grow, bag })) })); } catch (e) { /* ignore */ } }
  get list() { return this.s.list; }
  sp(d) { return SPECIES[d.sp]; }
  // Reward k (counting from 0), standing at (x, y, z).
  gift(k, x, y, z, yaw = 0) {
    const sp = speciesOf(k), d = { id: k, sp, name: NAMES[k % NAMES.length], hp: SPECIES[sp].hp, x, y, z, yaw };
    this.s.list.push(d); this.s.gifted = Math.max(this.s.gifted, k + 1); this.save();
    return d;
  }
  // A wild one you've tamed (it starts at half health).
  // baby: hatched from an egg (it grows up over GROW seconds, follows you around, and can be ridden once grown).
  adopt(sp, x, y, z, yaw, baby = false) {
    const n = this.s.wild = (this.s.wild || 0) + 1;
    const d = { id: 1000 + n, sp, name: NAMES[(n * 7 + 3) % NAMES.length], hp: SPECIES[sp].hp * (baby ? 1 : 0.5), x, y, z, yaw };
    if (baby) d.grow = 0;
    this.s.list.push(d); this.save(); return d;
  }
  nearest(pos, r) {
    let best = null, bd = Infinity;
    for (const d of this.s.list) { if (d.rider) continue; const dd = Math.hypot(d.x - pos.x, d.z - pos.z); if (dd < r + SPECIES[d.sp].s * 1.5 && Math.abs(d.y - pos.y) < 4 && dd < bd) { bd = dd; best = d; } }
    return best;
  }
  park(d, pos, yaw) { d.rider = null; d.x = pos.x; d.y = pos.y; d.z = pos.z; d.yaw = yaw; this.save(); }
  // How much higher the rider's eyes are than standing on the ground.
  eye(d) { const sp = SPECIES[d.sp]; return (sp.ht + sp.bh) * sp.s + 0.9 - 1.6; }
  bite(d) { d.biteT = 1; }
  // Harm to a dinosaur; true if it died (it's gone for good).
  hurt(d, dmg) {
    d.hp -= dmg; d.hurtT = 6; d.flashT = 0.15; this.saveT = 1;
    if (d.hp > 0) return false;
    d.hp = 0; d.rider = null;
    this.s.list = this.s.list.filter(x => x !== d); this.save();
    const m = this.meshes.get(d.id); this.meshes.delete(d.id);
    if (m) { if (m.userData.tag) this.scene.remove(m.userData.tag); this.dying.push({ m, t: 0 }); }
    return true;
  }
  // Parked dinosaurs as targets for foes (each keeps one target object, so foes can take turns on it).
  targets() {
    const out = [];
    for (const d of this.s.list) {
      if (d.rider) continue;
      const t = d.tgt || (d.tgt = { pos: new THREE.Vector3(), isDino: true, d, hp: 1 });
      t.pos.set(d.x, d.y, d.z); t.hp = d.hp; out.push(t);
    }
    return out;
  }
  // Where your parked dinosaurs are (for the map).
  marks() { return this.s.list.filter(d => !d.rider).map(d => ({ x: d.x, z: d.z, icon: 'D' })); }
  update(dt, players) {
    if (this.saveT > 0 && (this.saveT -= dt) <= 0) this.save();
    const me = players[0];
    for (const d of this.s.list) {
      const sp = SPECIES[d.sp];
      let m = this.meshes.get(d.id);
      if (!m) {
        m = buildDino(sp); this.scene.add(m); this.meshes.set(d.id, m);
        const tag = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture((label(d, sp), d.cv)), depthWrite: false }));
        tag.scale.set(6, 1, 1); this.scene.add(tag); m.userData.tag = tag; d.shownHp = d.hp;
      }
      const u = m.userData, r = d.rider;
      d.t = (d.t || 0) + dt;
      // Jobs: a grown one waiting where you left it gathers things for you, one every WORK seconds (up to BAG_MAX).
      if (!r && d.grow === undefined && this.hooks.job) {
        const job = this.hooks.job(sp);
        if (job && (d.work = (d.work || 0) + dt) >= WORK) {
          d.work = 0; d.bag = d.bag || {};
          if (Object.values(d.bag).reduce((a, b) => a + b, 0) < BAG_MAX) { const k = job[Math.floor(Math.random() * job.length)]; d.bag[k] = (d.bag[k] || 0) + 1; this.saveT = this.saveT || 5; }
        }
      }
      // Babies: grow, and toddle after you.
      let walk = 0;
      if (d.grow !== undefined) {
        d.grow = Math.min(1, d.grow + dt / GROW); this.saveT = this.saveT || 5;
        m.scale.setScalar(0.35 + 0.65 * d.grow);
        if (d.grow >= 1) { delete d.grow; m.scale.setScalar(1); d.shownGrow = -1; this.save(); if (this.hooks.grown) this.hooks.grown(d, sp); }
        else if (me && !r) {
          const dx = me.pos.x - d.x, dz = me.pos.z - d.z, dd = Math.hypot(dx, dz);
          if (dd > 3.5 && dd < 40) {
            const st = Math.min(dd - 3.5, (dd > 12 ? 6.5 : 3.5) * dt); walk = st / dt;
            const nx = d.x + dx / dd * st, nz = d.z + dz / dd * st, gy = this.hooks.ground ? this.hooks.ground(nx, d.y, nz) : me.pos.y;
            if (gy !== null && Math.abs(gy - d.y) < 1.6) { d.x = nx; d.z = nz; d.y = gy; } else if (dd > 30) { d.x = me.pos.x - dx / dd * 3; d.z = me.pos.z - dz / dd * 3; d.y = me.pos.y; }
            d.yaw = Math.atan2(-dx, -dz);
          }
        }
      }
      // Heal slowly once out of the fight.
      if ((d.hurtT = Math.max(0, (d.hurtT || 0) - dt)) === 0 && d.hp < sp.hp) { d.hp = Math.min(sp.hp, d.hp + sp.hp * 0.02 * dt); this.saveT = this.saveT || 3; }
      let speed = walk;
      if (r) { d.x = r.pos.x; d.y = r.pos.y; d.z = r.pos.z; d.yaw = r.yaw; speed = Math.hypot(r.vel.x, r.vel.z); }
      else if (this.hooks.defend && (d.defT = (d.defT || 0) - dt) <= 0) { // parked: bite back at a foe in reach
        d.defT = 1.8; const yaw = this.hooks.defend(d, sp); if (yaw !== null && yaw !== undefined) { d.yaw = yaw; d.biteT = 1; }
      }
      m.position.set(d.x, r ? d.y - (r.stepEase || 0) + (r.camBob || 0) : d.y, d.z); m.rotation.y = d.yaw; // (ridden: glides up steps with your view, so its head stays put in front of you)
      // Walk (legs swing with speed), sway the tail, breathe, bite.
      d.gait = (d.gait || 0) + dt * speed * 1.4 / sp.s;
      const sw = Math.min(0.8, speed * 0.09);
      u.legs.forEach((leg, i) => { leg.rotation.x = Math.sin(d.gait + (sp.quad ? (i === 0 || i === 3 ? 0 : Math.PI) : i * Math.PI)) * sw; });
      if (u.wings) for (const w of u.wings) { const s = w.userData.side, fl = r && r.flying; w.rotation.y += ((fl ? 0 : -s * 1.25) - w.rotation.y) * Math.min(1, dt * 6); w.rotation.z = fl ? s * Math.sin(d.t * 5) * 0.5 : 0; w.scale.x += ((fl ? 1 : 0.4) - w.scale.x) * Math.min(1, dt * 6); }
      u.tail.rotation.y = Math.sin(d.t * 1.3) * 0.12; u.tip.rotation.y = Math.sin(d.t * 1.3 - 0.8) * 0.2;
      u.body.position.y = r ? 0 : speed > 0.5 ? Math.abs(Math.sin(d.gait)) * 0.08 * sp.s : Math.sin(d.t * 1.6) * 0.015;
      d.biteT = Math.max(0, (d.biteT || 0) - dt * 4);
      u.head.rotation.x = -sp.up - Math.sin(d.biteT * Math.PI) * 0.35; u.jaw.rotation.x = Math.sin(d.biteT * Math.PI) * 0.5;
      d.flashT = Math.max(0, (d.flashT || 0) - dt);
      for (const mat of u.mats) mat.emissive.setRGB(d.flashT > 0 ? 0.6 : 0, 0, 0);
      // The name and health over it, when parked and you're near.
      const tag = u.tag, near = me && Math.hypot(me.pos.x - d.x, me.pos.z - d.z) < 40;
      tag.visible = !r && !!near;
      if (tag.visible) {
        tag.position.set(d.x, d.y + (sp.ht + sp.bh) * sp.s * m.scale.y + 1.4, d.z);
        if (Math.abs(d.shownHp - d.hp) > 0.5 || (d.grow !== undefined && Math.floor(d.grow * 100) !== d.shownGrow)) { d.shownHp = d.hp; d.shownGrow = d.grow === undefined ? undefined : Math.floor(d.grow * 100); label(d, sp); tag.material.map.needsUpdate = true; }
      }
    }
    // The fallen topple over and sink away.
    this.dying = this.dying.filter(o => {
      o.t += dt; o.m.rotation.z = Math.min(1.5, o.t * 2); if (o.t > 1.5) o.m.position.y -= dt * 1.5;
      if (o.t > 3.5) { this.scene.remove(o.m); return false; }
      return true;
    });
  }
}
