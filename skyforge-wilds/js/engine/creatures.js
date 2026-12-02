// Creatures of the Wilds: goblins, orcs, goblin archers and orc warlords, built from blocks to match the world (no model
// files to download). Camps guard the gates of the valley's places, tougher the farther you go from the city; quest
// bosses wait at their quest's target. Only creatures near a player exist and think, so far-off camps cost nothing.
import * as THREE from 'three';
import { SURVIVAL, NO_DINOS } from '../mode.js';
import { siteOf, groundY, mountSites, WATER, ISLE } from '../gen/terrain.js';
import { RS } from '../gen/maze.js';
import { placeName, hash, hashf } from '../gen/util.js';
import { mountName } from '../gen/mountain.js';
import { buildDino, SPECIES } from './dinos.js';

// Base stats (a camp's level, 0..1, scales health and damage up: see spawn). wind: the wind-up before a blow lands,
// shown by a raised weapon and glowing eyes; step back or block in time and it misses.
export const KINDS = {
  goblin:  { name: 'Goblin', hp: 26, speed: 5.2, dmg: 6, reach: 1.9, wind: 0.45, cd: 1.5, size: 0.72, skin: 0x6f9a3c, cloth: 0x6b4a2b, gear: 'dagger', aggro: 16 },
  orc:     { name: 'Orc', hp: 70, speed: 3.8, dmg: 12, reach: 2.3, wind: 0.75, cd: 2.0, size: 1.15, skin: 0x55703c, cloth: 0x4a3326, gear: 'axe', aggro: 18 },
  archer:  { name: 'Goblin Archer', hp: 22, speed: 4.4, dmg: 7, range: 22, wind: 0.9, cd: 2.8, size: 0.78, skin: 0x7a9a4a, cloth: 0x2f4a2a, gear: 'bow', aggro: 24 },
  // Each of these needs its own way of fighting:
  skeleton: { name: 'Skeleton', hp: 40, speed: 4.6, dmg: 9, reach: 2.0, wind: 0.55, cd: 1.6, size: 0.95, skin: 0xe6dfc8, cloth: 0x3a3632, gear: 'sword', aggro: 18, revive: true, eyes: 0x6ae0ff },  // gets up again unless finished by a heavy blow or fire
  spider:  { name: 'Giant Spider', hp: 34, speed: 6.2, dmg: 6, range: 14, wind: 0.6, cd: 2.6, size: 1.0, skin: 0x2a2620, cloth: 0x7a2a2a, spider: true, shot: 'web', aggro: 22, barY: 1.0 },  // webs slow you
  troll:   { name: 'Troll', hp: 200, speed: 3.2, dmg: 22, reach: 2.9, wind: 1.0, cd: 2.4, size: 1.9, skin: 0x6a7a5a, cloth: 0x4a3a2a, gear: 'club', aggro: 20, regen: 0.04 },  // heals unless burning
  mage:    { name: 'Dark Mage', hp: 45, speed: 4.0, dmg: 14, range: 20, wind: 1.0, cd: 3.0, size: 0.95, skin: 0x8a7a9a, cloth: 0x3a1a4a, gear: 'staff', aggro: 26, shot: 'fire', blink: true, eyes: 0xff4ad8, hair: 0x2a1030 },  // fireballs, blinks away
  golem:   { name: 'Stone Golem', hp: 240, speed: 2.6, dmg: 26, reach: 2.7, wind: 1.2, cd: 2.8, size: 1.8, skin: 0x8a8a86, cloth: 0x5a5a56, gear: 'fists', aggro: 18, armoured: true, eyes: 0x6af0ff },  // shrugs off blows from the front
  raptor:  { name: 'Wild Raptor', hp: 40, speed: 7.6, dmg: 10, reach: 2.0, wind: 0.35, cd: 1.4, size: 1, dino: 0, leap: true, aggro: 26, barY: 1.4 },
  rex:     { name: 'Wild Tyrannosaurus', hp: 1400, speed: 4.2, dmg: 42, reach: 4.6, wind: 1.0, cd: 2.4, size: 2.2, dino: 8, aggro: 40, boss: true },
  warg:    { name: 'Warg', hp: 34, speed: 7.2, dmg: 9, reach: 1.9, wind: 0.55, cd: 2.2, size: 1, skin: 0x6a6a72, cloth: 0x3a3a42, beast: true, leap: true, aggro: 30, barY: 1.4 },
  // On the coast:
  pirate:  { name: 'Pirate Cutthroat', hp: 48, speed: 5.4, dmg: 10, reach: 2.1, wind: 0.4, cd: 1.3, size: 0.98, skin: 0xd8a47a, cloth: 0x7a1e1e, gear: 'cutlass', aggro: 20, human: true, hair: 0xb02020 },  // quick blades
  gunner:  { name: 'Pirate Gunner', hp: 30, speed: 4.2, dmg: 13, range: 24, wind: 1.1, cd: 3.2, size: 0.95, skin: 0xc8946a, cloth: 0x2a3a5a, gear: 'pistol', shot: 'ball', aggro: 26, human: true, hair: 0x1a1a1a },  // flintlocks from afar
  crab:    { name: 'Giant Crab', hp: 90, speed: 4.8, dmg: 12, reach: 2.2, wind: 0.6, cd: 1.8, size: 1.1, skin: 0xc0442a, cloth: 0xe8b090, crab: true, armoured: true, aggro: 16, barY: 1.2 },  // shell in front: get round it
  drowned: { name: 'Drowned Sailor', hp: 44, speed: 4.0, dmg: 10, reach: 2.0, wind: 0.6, cd: 1.7, size: 1.0, skin: 0x7a9a8a, cloth: 0x2a4a4a, gear: 'sword', aggro: 18, revive: true, eyes: 0x6affc8, hair: 0x2a5a2a },  // rises again
  captain: { name: 'Captain Saltbeard', hp: 650, speed: 4.4, dmg: 22, reach: 2.8, wind: 0.7, cd: 1.6, size: 1.35, skin: 0xd8a47a, cloth: 0x5a1020, gear: 'cutlass', aggro: 30, boss: true, human: true, hat: true },
  warlord: { name: 'Orc Warlord', hp: 170, speed: 3.6, dmg: 16, reach: 3.0, wind: 0.95, cd: 2.2, size: 1.7, skin: 0x40592f, cloth: 0x7a1e1e, gear: 'axe', aggro: 24, boss: true },
  king:    { name: 'The Mountain King', hp: 1100, speed: 3.4, dmg: 28, reach: 3.8, wind: 1.05, cd: 2.0, size: 2.4, skin: 0x3a4a2a, cloth: 0x2a2a44, gear: 'axe', aggro: 32, boss: true },
};

// The wild dinosaurs of the overhaul (PLAN.md, phase D): every species roams in herds, each with a temper:
// calm (ignores you), shy (runs from you, unless you sneak up), defends (fights if you come close or hit it), hunts you.
// Plant-eaters can be tamed by feeding them berries; hunters by wearing them down first (as before).
const WILD = [ // [species, temper, health, harm, speed, diet, herd size]
  ['compy', 'shy', 24, 3, 6.6, 'meat', 5], ['gallimimus', 'shy', 70, 6, 8.2, 'plant', 5], ['parasaur', 'shy', 160, 10, 5.6, 'plant', 4],
  ['iguanodon', 'defend', 230, 16, 4.6, 'plant', 3], ['pachy', 'defend', 130, 18, 5.2, 'plant', 3], ['stego', 'defend', 280, 24, 3.6, 'plant', 2],
  ['ankylo', 'defend', 360, 26, 3.1, 'plant', 2], ['trike', 'defend', 400, 30, 4.2, 'plant', 2], ['styraco', 'defend', 340, 28, 4.2, 'plant', 2],
  ['brachio', 'calm', 900, 40, 3.2, 'plant', 2], ['diplo', 'calm', 720, 36, 3.4, 'plant', 2],
  ['dilo', 'hunter', 120, 12, 6.0, 'meat', 2], ['raptor', 'hunter', 70, 10, 7.6, 'meat', 3], ['allo', 'hunter', 460, 30, 5.2, 'meat', 1],
  ['spino', 'hunter', 640, 40, 4.6, 'meat', 1], ['trex', 'hunter', 1100, 42, 4.3, 'meat', 1],
  ['mammoth', 'defend', 820, 36, 3.4, 'plant', 3], ['rhino', 'defend', 430, 30, 4.4, 'plant', 2], ['smilodon', 'hunter', 170, 18, 7.4, 'meat', 1], ['direwolf', 'hunter', 100, 11, 7.2, 'meat', 3],
  ['pteranodon', 'shy', 90, 8, 6.0, 'plant', 3], ['quetzal', 'shy', 180, 14, 5.2, 'plant', 2], ['elasmo', 'calm', 300, 20, 3.6, 'plant', 2], // (pterosaurs ate fish; here they take berries)
];
for (const [id, temper, hp, dmg, speed, diet, herd] of WILD) {
  const i = SPECIES.findIndex(s => s.id === id), sp = SPECIES[i]; if (i < 0) continue;
  KINDS['w_' + id] = { name: 'Wild ' + sp.name, hp, dmg, speed, reach: 1.4 + sp.s * 1.1, wind: 0.75, cd: 2.0, size: sp.s, dino: i, temper, diet, herd,
    aggro: temper === 'hunter' ? 26 : temper === 'shy' ? 16 : 18, barY: (sp.ht + sp.bh) * 1.1 + 0.3, leap: ['raptor', 'compy', 'smilodon', 'direwolf'].includes(id), boss: id === 'trex', swimmer: !!sp.swimmer };
}

// --- Bodies -----------------------------------------------------------------------------------------------------
const geo = new Map(), mat = new Map();
const box = (w, h, d) => { const k = `${w},${h},${d}`; if (!geo.has(k)) geo.set(k, new THREE.BoxGeometry(w, h, d)); return geo.get(k); };
const lam = c => { if (!mat.has(c)) mat.set(c, new THREE.MeshLambertMaterial({ color: c })); return mat.get(c); };
function part(g, w, h, d, m, x, y, z) { const o = new THREE.Mesh(box(w, h, d), m); o.position.set(x, y, z); g.add(o); return o; }

// A blocky person: legs and arms on hip and shoulder pivots so they can swing. `look`: kind, or { skin, cloth, ... }.
// A wolf-like beast: four legs, a snout, ears and a tail.
function makeBeast(K) {
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body); body.scale.setScalar(K.size || 1);
  const skin = lam(K.skin).clone(), cloth = lam(K.cloth).clone(), dark = lam(0x2a2a30), eye = lam(0xd8302a), fang = lam(0xece4cc);
  part(body, 0.62, 0.62, 1.3, skin, 0, 0.85, 0); part(body, 0.5, 0.26, 0.6, cloth, 0, 1.2, -0.3);
  const head = new THREE.Group(); head.position.set(0, 1.05, -0.82); body.add(head);
  part(head, 0.46, 0.42, 0.46, skin, 0, 0, 0); part(head, 0.26, 0.2, 0.36, cloth, 0, -0.08, -0.38);
  part(head, 0.1, 0.2, 0.08, skin, -0.15, 0.3, 0.05); part(head, 0.1, 0.2, 0.08, skin, 0.15, 0.3, 0.05);
  part(head, 0.07, 0.06, 0.02, eye, -0.1, 0.07, -0.24); part(head, 0.07, 0.06, 0.02, eye, 0.1, 0.07, -0.24);
  part(head, 0.05, 0.1, 0.05, fang, -0.08, -0.22, -0.5); part(head, 0.05, 0.1, 0.05, fang, 0.08, -0.22, -0.5);
  part(body, 0.14, 0.14, 0.6, cloth, 0, 1.0, 0.85).rotation.x = -0.5;
  const leg = (x, z) => { const g = new THREE.Group(); g.position.set(x, 0.65, z); part(g, 0.2, 0.65, 0.2, dark, 0, -0.32, 0); body.add(g); return g; };
  const AL = leg(-0.22, -0.45), AR = leg(0.22, -0.45), L = leg(-0.22, 0.45), R = leg(0.22, 0.45);
  root.userData = { L, R, AL, AR, mats: [skin, cloth], K, body };
  return root;
}
export function makeBody(look) {
  const K = typeof look === 'string' ? KINDS[look] : look;
  if (K.beast) return makeBeast(K);
  if (K.spider) return makeSpider(K);
  if (K.crab) return makeCrab(K);
  if (K.dino !== undefined) { const r = buildDino(SPECIES[K.dino]); r.userData.K = K; return r; }
  const root = new THREE.Group(), body = new THREE.Group();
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
  if (K.hat) { const h = lam(0x1a1414), g = lam(0xd8b040); part(head, 0.9, 0.08, 0.7, h, 0, 0.28, 0); part(head, 0.5, 0.26, 0.46, h, 0, 0.42, 0); part(head, 0.52, 0.05, 0.48, g, 0, 0.32, 0); part(head, 0.5, 0.3, 0.1, lam(0x2a1a10), 0, -0.26, -0.24); part(body, 0.7, 1.1, 0.06, cloth, 0, 1.0, 0.24); } // tricorn, beard, coat
  else if (K.boss) { const h = lam(0x5a5a5e), horn = lam(0xd8cfb4); part(head, 0.56, 0.16, 0.54, h, 0, 0.27, 0); part(head, 0.1, 0.34, 0.1, horn, -0.32, 0.42, 0).rotation.z = 0.5; part(head, 0.1, 0.34, 0.1, horn, 0.32, 0.42, 0).rotation.z = -0.5; part(body, 0.7, 1.1, 0.06, cloth, 0, 1.0, 0.24); }
  if (K.hair) part(head, 0.54, 0.14, 0.52, lam(K.hair), 0, 0.26, 0);
  // What they hold, in the right hand.
  const hand = new THREE.Group(); hand.position.set(0, -0.68, -0.06); AR.add(hand);
  if (K.gear === 'dagger') part(hand, 0.06, 0.06, 0.5, lam(0xb8bcc4), 0, 0, -0.22);
  if (K.gear === 'sword') part(hand, 0.07, 0.07, 1.0, lam(0xc8ccd4), 0, 0, -0.45);
  if (K.gear === 'cutlass') { part(hand, 0.18, 0.1, 0.1, lam(0xd8b040), 0, 0, -0.05); part(hand, 0.05, 0.14, 0.9, lam(0xd0d4dc), 0, 0.04, -0.5).rotation.x = -0.12; }
  if (K.gear === 'pistol') { part(hand, 0.1, 0.16, 0.18, lam(0x5a3a20), 0, -0.04, 0); part(hand, 0.08, 0.08, 0.55, lam(0x3a3a40), 0, 0.04, -0.3); }
  if (K.gear === 'club') part(hand, 0.22, 0.22, 1.3, lam(0x5a3e24), 0, 0, -0.5);
  if (K.gear === 'staff') { part(hand, 0.07, 0.07, 1.7, lam(0x3a2a1e), 0, 0, -0.2); part(hand, 0.2, 0.2, 0.2, new THREE.MeshBasicMaterial({ color: 0xff4ad8 }), 0, 0, -1.1); }
  if (K.gear === 'axe') { part(hand, 0.08, 0.08, 1.1, lam(0x6b4a2b), 0, 0, -0.42); part(hand, 0.08, 0.42, 0.32, lam(0x9a9ea6), 0, 0.12, -0.88); }
  if (K.gear === 'bow') { const w = lam(0x7a5230); part(hand, 0.06, 0.06, 0.5, w, 0, 0.32, -0.1).rotation.x = 0.5; part(hand, 0.06, 0.06, 0.5, w, 0, -0.32, -0.1).rotation.x = -0.5; part(hand, 0.02, 0.9, 0.02, lam(0xeeeeee), 0, 0, 0.06); }
  root.userData = { L, R, AL, AR, mats: [skin, cloth], K };
  return root;
}
// A giant spider: a fat abdomen, a head, eight legs.
function makeSpider(K) {
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body); body.scale.setScalar(K.size);
  const skin = lam(K.skin).clone(), cloth = lam(K.cloth).clone(), eye = lam(0xff2a2a);
  part(body, 1.0, 0.8, 1.2, skin, 0, 0.75, 0.55); part(body, 0.4, 0.2, 0.5, cloth, 0, 1.17, 0.6); part(body, 0.7, 0.55, 0.7, skin, 0, 0.6, -0.4);
  for (const x of [-0.15, 0.15]) part(body, 0.1, 0.1, 0.05, eye, x, 0.72, -0.77);
  const legs = [];
  for (let k = 0; k < 8; k++) {
    const side = k < 4 ? -1 : 1, z = -0.55 + (k % 4) * 0.33, g = new THREE.Group(); g.position.set(side * 0.3, 0.7, z); body.add(g);
    part(g, 0.9, 0.08, 0.08, skin, side * 0.45, 0.15, 0).rotation.z = side * -0.4; part(g, 0.08, 0.8, 0.08, skin, side * 0.85, -0.25, 0);
    legs.push(g);
  }
  root.userData = { legs, mats: [skin, cloth], K, body };
  return root;
}
// A giant crab: a wide shell, two big claws in front, six legs.
function makeCrab(K) {
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body); body.scale.setScalar(K.size);
  const skin = lam(K.skin).clone(), cloth = lam(K.cloth).clone(), eye = lam(0x111111);
  part(body, 1.4, 0.5, 1.0, skin, 0, 0.75, 0); part(body, 1.1, 0.2, 0.8, cloth, 0, 0.5, 0);
  for (const x of [-0.22, 0.22]) { part(body, 0.06, 0.3, 0.06, skin, x, 1.1, -0.42); part(body, 0.12, 0.12, 0.12, eye, x, 1.28, -0.42); }
  for (const x of [-1, 1]) { const c = new THREE.Group(); c.position.set(x * 0.6, 0.8, -0.5); body.add(c); part(c, 0.2, 0.2, 0.6, skin, 0, 0, -0.25); part(c, 0.36, 0.32, 0.42, skin, 0, 0.05, -0.7); part(c, 0.12, 0.1, 0.3, cloth, x * 0.1, -0.12, -0.9); }
  const legs = [];
  for (let k = 0; k < 6; k++) {
    const side = k < 3 ? -1 : 1, z = -0.3 + (k % 3) * 0.3, g = new THREE.Group(); g.position.set(side * 0.55, 0.7, z); body.add(g);
    part(g, 0.6, 0.08, 0.08, skin, side * 0.3, 0.05, 0).rotation.z = side * -0.3; part(g, 0.08, 0.7, 0.08, skin, side * 0.6, -0.3, 0);
    legs.push(g);
  }
  root.userData = { legs, mats: [skin, cloth], K, body };
  return root;
}
// Walk and attack poses: phase advances while moving; attack 0..1 swings the right arm.
export function pose(root, phase, moving, attack, windup = 0) {
  const { L, R, AL, AR, K, body } = root.userData, s = Math.sin(phase) * 0.7 * moving;
  if (K.spider || K.crab) { root.userData.legs.forEach((g, k) => { g.rotation.y = Math.sin(phase * 1.5 + k * 1.3) * 0.35 * moving; }); root.userData.body.position.y = -0.25 * windup; return; }
  if (K.dino !== undefined) {
    const u = root.userData; u.legs.forEach((g, i) => { g.rotation.x = Math.sin(phase + i * Math.PI) * 0.7 * moving; });
    u.head.rotation.x = -u.sp.up - 0.35 * (windup || Math.sin(attack * Math.PI)); u.jaw.rotation.x = 0.5 * (windup || Math.sin(attack * Math.PI)); u.body.position.y = -0.15 * windup; return;
  }
  if (K.beast) { // a trot; before a leap it crouches low and leans back
    AL.rotation.x = R.rotation.x = s; AR.rotation.x = L.rotation.x = -s;
    body.scale.y = K.size * (1 - 0.3 * windup); body.rotation.x = 0.3 * windup; return;
  }
  L.rotation.x = s; R.rotation.x = -s; AL.rotation.x = -s * 0.8;
  AR.rotation.x = windup > 0 ? -2.9 * windup : attack > 0 ? -2.2 * Math.sin(attack * Math.PI) : s * 0.8;
}

// --- Creatures, camps and arrows -----------------------------------------------------------------------------------
const tmp = new THREE.Vector3();
// Who guards what: each kind of place has its own foes, stronger tiers farther from the city.
const THEMES = {
  castle: [['skeleton', 'goblin'], ['skeleton', 'skeleton', 'archer'], ['orc', 'skeleton', 'mage', 'skeleton'], ['orc', 'troll', 'mage', 'skeleton', 'archer']],
  ruin: [['skeleton', 'skeleton'], ['skeleton', 'skeleton', 'mage'], ['skeleton', 'mage', 'skeleton', 'skeleton'], ['troll', 'mage', 'skeleton', 'skeleton']],
  grove: [['spider', 'spider'], ['spider', 'spider', 'goblin'], ['spider', 'spider', 'spider', 'troll'], ['troll', 'spider', 'spider', 'spider']],
  watchtower: [['goblin', 'archer'], ['goblin', 'archer', 'archer'], ['orc', 'archer', 'archer', 'goblin'], ['orc', 'orc', 'archer', 'archer', 'mage']],
  fountain: [['goblin', 'goblin'], ['goblin', 'orc', 'archer'], ['troll', 'goblin', 'archer'], ['troll', 'orc', 'archer', 'mage']],
};
// Who keeps the places on the coast (by how far out: the coast is all far out, so mostly the top two).
const COAST = {
  wreck: [['drowned', 'crab'], ['drowned', 'crab', 'drowned'], ['drowned', 'crab', 'drowned', 'crab']],
  cave: [['crab', 'crab'], ['crab', 'drowned', 'crab'], ['crab', 'drowned', 'crab', 'drowned']],
  pirate: [['pirate', 'gunner'], ['pirate', 'gunner', 'pirate'], ['pirate', 'gunner', 'pirate', 'gunner']],
  captain: [['captain', 'pirate', 'gunner']],
};
THEMES.ruins = THEMES.castle; THEMES.shrine = THEMES.statues = THEMES.ruin; THEMES.garden = THEMES.grove; THEMES.well = THEMES.gazebo = THEMES.fountain;
// A quest boss's escort, by where it waits and how far into the quests you are.
function escort(b) {
  const t = b.t ?? 0, more = t < 0.12 ? 0 : t < 0.35 ? 1 : t < 0.7 ? 2 : 3;
  const side = b.kind === 'summit' ? ['troll', 'goblin', 'troll', 'archer'] : ['hall', 'forge', 'deep'].includes(b.kind) ? ['golem', 'orc', 'archer', 'golem']
    : b.kind === 'castle' ? ['skeleton', 'mage', 'skeleton', 'orc'] : ['goblin', 'archer', 'orc', 'spider'];
  return ['warlord', ...side.slice(0, 1 + more)];
}
export class Creatures {
  // hooks: { hurtPlayer(p, dmg, from), bossDown(key), bossTargets() -> [{ key, x, z, item, name }], busy(p) }
  constructor({ scene, world, seed, hooks }) {
    Object.assign(this, { scene, world, seed, hooks });
    this.guards = new Map(); // guard spots inside castles and halls, from the chunks loaded around you
    this.list = []; this.camps = new Map(); this.cleared = new Map(); this.arrows = []; this.t = 0;
    this.arrowGeo = new THREE.BoxGeometry(0.06, 0.06, 0.8); this.arrowMat = lam(0x8a6a40);
    this.nums = []; this.numTex = new Map(); this.barTex = [];
    this.drops = []; this.herbGeo = new THREE.OctahedronGeometry(0.32); this.herbMat = new THREE.MeshBasicMaterial({ color: 0x6dff7a });
  }
  solid(x, y, z) { return this.world.isSolid(Math.floor(x), Math.floor(y), Math.floor(z)); }
  // Knocked back: pushed in small steps, and stopped by the first wall (never through it).
  shove(c, dx, dz) {
    const h = Math.min(1.6 * c.K.size, 1.9), n = Math.ceil(Math.hypot(dx, dz) / 0.2);
    for (let i = 0; i < n; i++) for (const [ax, az] of [[dx / n, 0], [0, dz / n]]) {
      const nx = c.pos.x + ax, nz = c.pos.z + az;
      if (!this.solid(nx, c.pos.y + 0.1, nz) && !this.solid(nx, c.pos.y + h, nz)) { c.pos.x = nx; c.pos.z = nz; }
    }
  }
  // Camps near the players: one in front of each place's gate, a boss camp at each active quest target.
  campsNear(px, pz) {
    const out = [], rx0 = Math.floor(px / RS), rz0 = Math.floor(pz / RS);
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
      const s = siteOf(rx0 + dx, rz0 + dz, this.seed); if (!s) continue;
      const c = s.c, [nx, nz] = [[-1, 0], [1, 0], [0, -1], [0, 1]][c.gate ?? 3], cx = (c.bx0 + c.bx1 + 1) / 2, cz = (c.bz0 + c.bz1 + 1) / 2;
      const x = nx ? (nx < 0 ? c.bx0 - 14 : c.bx1 + 15) : cx, z = nz ? (nz < 0 ? c.bz0 - 14 : c.bz1 + 15) : cz;
      const d = Math.hypot(x, z), tier = Math.max(0, Math.min(3, Math.floor((d - 400) / 230))), small = c.kind !== 'castle';
      const team = (THEMES[c.kind] || THEMES.fountain)[tier];
      out.push({ key: `${c.bx0},${c.bz0}`, x, z, team: small && team.length > 2 ? team.slice(1) : team, theme: c.kind, name: placeName(c.seed), t: Math.max(0, Math.min(1, (d - 400) / 1200)) });
    }
    // Guards on the ledge in front of each dwarven door.
    for (const m of mountSites(this.seed)) if (Math.hypot(m.x - px, m.z - pz) < 220) out.push({ key: 'mount' + m.k, x: m.x + m.ax * 10, z: m.z + m.az * 10, team: Math.hypot(m.x, m.z) < 900 ? ['golem', 'orc', 'archer'] : ['golem', 'golem', 'orc', 'archer'], theme: 'hall', name: mountName(m), t: Math.max(0, Math.min(1, (Math.hypot(m.x, m.z) - 400) / 1200)) });
    for (const b of this.hooks.bossTargets()) out.push({ key: 'boss:' + b.key, x: b.x, z: b.z, y: b.y, team: b.king ? ['king', 'orc', 'orc', 'archer', 'archer'] : escort(b), boss: b, t: b.king ? 1 : b.t ?? 0 });
    return out;
  }
  spawn(kind, x, z, camp, boss, y0, t = 0, elite) { // (elite: undefined rolls the dice; a name or null decides)
    const K = KINDS[kind], y = (y0 ?? groundY(Math.floor(x), Math.floor(z), this.seed)) + 0.5; // (y0: inside a mountain hall)
    const root = makeBody(kind); root.position.set(x, y, z); this.scene.add(root);
    const maxHp = Math.round(K.hp * (1 + 1.8 * t)), dmg = K.dmg * (1 + 0.9 * t);
    const c = { kind, K, root, pos: root.position, vel: new THREE.Vector3(), yaw: Math.random() * 6.28, hp: maxHp, maxHp, dmg, t, wind: 0, stun: 0, cd: 1 + Math.random(),
      home: new THREE.Vector3(x, y, z), phase: 0, atk: 0, hitT: 0, dead: 0, camp, boss, wander: null, wanderT: 0, ground: false };
    c.nid = this.nidN = (this.nidN || 0) + 1; // (its number, for online play)
    // Elites (farther out, more often): stronger, glowing, with better loot.
    if (elite === undefined) elite = !K.boss && !boss && t > 0.12 && Math.random() < 0.06 + 0.14 * t ? ['Fiery', 'Armoured', 'Swift', 'Vampiric'][Math.floor(Math.random() * 4)] : null;
    if (elite) {
      c.elite = elite;
      c.maxHp = c.hp = Math.round(c.maxHp * 2.2); c.dmg *= 1.3; root.scale.setScalar(1.15);
      const cv = document.createElement('canvas'); cv.width = 256; cv.height = 40; const g = cv.getContext('2d');
      g.font = '800 24px system-ui,sans-serif'; g.textAlign = 'center'; g.lineWidth = 5; g.strokeStyle = 'rgba(0,0,0,.85)'; g.fillStyle = '#ffcf3a';
      g.strokeText(`${c.elite} ${K.name}`, 128, 28); g.fillText(`${c.elite} ${K.name}`, 128, 28);
      c.tag = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(cv), depthWrite: false, transparent: true })); c.tag.scale.set(3.2, 0.5, 1); this.scene.add(c.tag);
    }
    c.baseMax = c.maxHp; c.baseDmg = c.dmg; if ((this.scale || 1) !== 1) { c.maxHp = c.hp = Math.round(c.baseMax * this.scale); c.dmg = c.baseDmg * this.scale; } // (online: tougher with company)
    if (!K.boss) { c.bar = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.barMap(20), depthWrite: false, transparent: true })); c.bar.scale.set(1.5, 0.19, 1); c.bar.renderOrder = 6; c.bar.visible = false; c.barN = 20; this.scene.add(c.bar); }
    this.list.push(c); return c;
  }
  // Small health bars (21 pre-drawn steps) and floating damage numbers.
  barMap(n) {
    if (!this.barTex[n]) {
      const cv = document.createElement('canvas'); cv.width = 64; cv.height = 8; const g = cv.getContext('2d');
      g.fillStyle = 'rgba(0,0,0,.7)'; g.fillRect(0, 0, 64, 8); g.fillStyle = n > 7 ? '#d83a32' : '#ff8a2a'; g.fillRect(1, 1, 62 * n / 20, 6);
      const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.magFilter = THREE.NearestFilter; this.barTex[n] = t;
    }
    return this.barTex[n];
  }
  floatNum(pos, text, color, big) {
    const key = text + color; let t = this.numTex.get(key);
    if (!t) {
      const cv = document.createElement('canvas'); cv.width = 128; cv.height = 64; const g = cv.getContext('2d');
      g.font = '800 44px system-ui,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 7; g.strokeStyle = 'rgba(0,0,0,.85)'; g.strokeText(text, 64, 34); g.fillStyle = color; g.fillText(text, 64, 34);
      t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; this.numTex.set(key, t); if (this.numTex.size > 120) this.numTex.clear();
    }
    const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, transparent: true })); m.scale.set(big ? 1.7 : 1.2, big ? 0.85 : 0.6, 1); m.renderOrder = 7;
    m.position.set(pos.x + (Math.random() - 0.5) * 0.6, pos.y + 2.4, pos.z + (Math.random() - 0.5) * 0.6); this.scene.add(m); this.nums.push({ m, t: 0 });
  }
  moveNums(dt) {
    this.nums = this.nums.filter(n => { n.t += dt; n.m.position.y += dt * 1.6; n.m.material.opacity = Math.max(0, 1 - n.t / 0.9); if (n.t > 0.9) { this.scene.remove(n.m); n.m.material.dispose(); return false; } return true; });
  }
  removeBody(c) { this.scene.remove(c.root); if (c.tag) this.scene.remove(c.tag); if (c.bar) { this.scene.remove(c.bar); c.bar.material.dispose(); c.bar = null; } }
  // players: who camps wake up for; extra: other things foes go for (parked dinosaurs), which wake no camps themselves.
  update(dt, players, extra = []) {
    if (this.puppet) return this.puppetUpdate(dt, players); // (online, joined: the host runs the foes)
    this.t -= dt;
    if (this.t <= 0) { this.t = 0.5; this.manage(players); }
    const all = extra.length ? [...players, ...extra] : players;
    // Attack turns: at most two foes wind up on the same player at once; the rest circle and wait.
    this.turns = new Map(); for (const c of this.list) if (c.hp > 0 && c.wind > 0 && c.tgt) this.turns.set(c.tgt, (this.turns.get(c.tgt) || 0) + 1);
    for (const c of this.list) this.think(c, dt, all);
    this.moveDrops(dt, players); this.moveNums(dt);
    this.list = this.list.filter(c => { if (c.dead > 1.6) { this.removeBody(c); return false; } return true; });
    this.moveArrows(dt, all);
  }
  // Packs of wargs that stalk travellers out in the open valley (never near the city or a camp), every minute or two.
  stalk(players) {
    this.packT = (this.packT ?? 40) - 0.5; if (this.packT > 0) return;
    this.packT = 6;
    if (this.list.some(c => c.camp?.pack && c.hp > 0)) { return; }
    const p = players.find(q => !this.hooks.busy(q) && q.hp > 0); if (!p) return;
    const dc = Math.hypot(p.pos.x, p.pos.z); if (dc < 260 || dc > 1900) return;
    if (Math.abs(p.pos.y - groundY(Math.floor(p.pos.x), Math.floor(p.pos.z), this.seed)) > 6) return; // (not inside a mountain)
    for (const c of this.list) if (c.hp > 0 && Math.hypot(c.pos.x - p.pos.x, c.pos.z - p.pos.z) < 70) return; // (a camp is already close)
    const t = Math.max(0, Math.min(1, (dc - 400) / 1200)), n = t > 0.4 ? 3 : 2, a0 = Math.random() * 6.28;
    const gx = p.pos.x + Math.cos(a0) * 42, gz = p.pos.z + Math.sin(a0) * 42, gy = groundY(Math.floor(gx), Math.floor(gz), this.seed);
    if (Math.abs(gy - p.pos.y) > 10) return;
    const camp = { key: 'pack:' + (this.packN = (this.packN || 0) + 1), members: [], pack: true };
    const rex = dc > 900 && !this.list.some(c => c.kind === 'rex' && c.hp > 0) && Math.random() < 0.15;
    const kind = rex ? 'rex' : t > 0.3 && Math.random() < 0.5 ? 'raptor' : 'warg', count = rex ? 1 : kind === 'raptor' ? n + 1 : n;
    for (let i = 0; i < count; i++) camp.members.push(this.spawn(kind, gx + i * 2.2, gz + (i % 2) * 2, camp, null, undefined, t));
    this.camps.set(camp.key, camp); this.packT = 100 + Math.random() * 80;
    if (this.hooks.notice2) this.hooks.notice2(rex ? 'The ground shakes... a wild Tyrannosaurus is hunting you!' : kind === 'raptor' ? 'Wild raptors are hunting you!' : 'Wargs are hunting you!');
  }
  // Guards come with the castle's chunks (so they're standing in their rooms long before you walk in).
  addGuards(c) {
    for (const mk of c.marks) if (mk[0] === 'guard') {
      const [, x, y, z, n, theme] = mk, key = `g:${Math.round(x)},${Math.round(y)},${Math.round(z)}`;
      const d = Math.hypot(x, z), tier = Math.max(0, Math.min(3, Math.floor((d - 400) / 230))), t = Math.max(0, Math.min(1, (d - 400) / 1200));
      const hall = mountSites(this.seed).some(m => Math.hypot(m.x - x, m.z - z) < 110);
      const base = COAST[theme] ? COAST[theme][Math.min(tier, COAST[theme].length - 1)] : hall ? ['golem', 'orc', 'archer', 'golem'] : THEMES.castle[tier], h = Math.abs(Math.round(x * 7 + z * 13 + y));
      this.guards.set(key, { key, x, y, z, t, col: c.cx + ',' + c.cz, team: theme === 'captain' ? base.slice() : Array.from({ length: n }, (_, i) => base[(h + i) % base.length]), guard: true, theme: COAST[theme] ? theme : hall ? 'hall' : 'castle' });
    }
  }
  removeGuards(c) { const col = c.cx + ',' + c.cz; for (const [k, g] of this.guards) if (g.col === col) this.guards.delete(k); }
  // Herds of wild dinosaurs: the land is split into 96-block cells; about half hold a herd, which kind by where it is.
  // They appear as you come near and go when you're far (a herd you wiped out comes back after 8 minutes).
  herds(players) {
    const C = 96, now = performance.now();
    for (const p of players) {
      const cx0 = Math.floor(p.pos.x / C), cz0 = Math.floor(p.pos.z / C);
      for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
        const cx = cx0 + dx, cz = cz0 + dz, key = `herd:${cx},${cz}`;
        if (this.camps.has(key)) continue;
        const t = this.cleared.get(key); if (t && now - t < 8 * 60000) continue;
        const x = cx * C + 20 + hash(cx, cz, this.seed, 0x4e8) % (C - 40), z = cz * C + 20 + hash(cx, cz, this.seed, 0x4e9) % (C - 40);
        const dc = Math.hypot(x, z); if (dc < 330 || players.some(q => Math.hypot(x - q.pos.x, z - q.pos.z) < 40)) continue;
        // How many, by distance from the city (PLAN.md "Dinosaur numbers"): near, few and gentle; far, more and fiercer.
        const ring = dc < 700 ? 0 : dc < 1250 ? 1 : 2;
        if (hashf(cx, cz, this.seed, 0x4e7) > [0.35, 0.45, 0.55][ring]) continue;
        const g = groundY(Math.floor(x), Math.floor(z), this.seed);
        if (g <= WATER + 1) { // water: now and then a pair of swimmers, if it's deep enough
          if (g > WATER - 4 || hashf(cx, cz, this.seed, 0x4ed) > 0.5) continue;
          const camp = { key, members: [], herd: true, theme: 'wild', x, z };
          for (let i = 0; i < KINDS.w_elasmo.herd; i++) camp.members.push(this.spawn('w_elasmo', x + i * 6, z, camp, null, WATER - 0.9, 0, null));
          this.camps.set(key, camp); continue;
        }
        const isle = Math.hypot(x - ISLE.x, z - ISLE.z) < ISLE.r;
        const kinds = isle ? ['pteranodon', 'quetzal', 'compy', 'dilo', 'ankylo', 'pteranodon'] : g > 190 ? ['mammoth', 'rhino', 'ankylo', 'styraco', 'pachy', 'mammoth', 'direwolf', 'allo', 'quetzal'] : dc > 1250 ? ['trike', 'stego', 'brachio', 'diplo', 'mammoth', 'allo', 'raptor', 'trex', 'spino', 'smilodon', 'styraco']
          : ['gallimimus', 'parasaur', 'iguanodon', 'trike', 'stego', 'compy', 'pachy', 'brachio', 'diplo', 'dilo', 'raptor', 'gallimimus', 'parasaur', 'pteranodon', 'pteranodon'];
        let id = kinds[hash(cx, cz, this.seed, 0x4ea) % kinds.length];
        if (KINDS['w_' + id].temper === 'hunter' && (ring === 0 || hash(cx, cz, this.seed, 0x4eb) % (ring === 1 ? 3 : 2))) id = kinds[0]; // (no hunters near the city; rarer in between)
        const K = KINDS['w_' + id], camp = { key, members: [], herd: true, theme: 'wild', x, z };
        for (let i = 0; i < (ring === 0 ? Math.min(3, K.herd) : K.herd); i++) camp.members.push(this.spawn('w_' + id, x + (i % 3) * 3.5 * K.size, z + Math.floor(i / 3) * 3.5 * K.size, camp, null, undefined, 0, null));
        this.camps.set(key, camp);
        // A nest with an egg beside about a third of the plant-eater herds (take it home and hatch it at a furnace).
        if (K.diet === 'plant' && hashf(cx, cz, this.seed, 0x4ec) < 0.35) this.dropEgg({ x: x + 3, y: groundY(Math.floor(x + 3), Math.floor(z), this.seed), z }, K.dino);
      }
    }
  }
  dropEgg(pos, sp) {
    if (!this.eggGeo) { this.eggGeo = new THREE.SphereGeometry(0.22, 10, 8); this.eggGeo.scale(1, 1.3, 1); this.eggMat = new THREE.MeshLambertMaterial({ color: 0xe8dcc0 }); this.nestGeo = new THREE.CylinderGeometry(0.45, 0.35, 0.15, 10); this.nestMat = new THREE.MeshLambertMaterial({ color: 0x8a6a3a }); }
    const m = new THREE.Mesh(this.eggGeo, this.eggMat), n = new THREE.Mesh(this.nestGeo, this.nestMat);
    m.position.set(pos.x, pos.y + 0.35, pos.z); n.position.set(pos.x, pos.y + 0.08, pos.z); this.scene.add(m, n);
    this.drops.push({ m, nest: n, t: 0, y: pos.y + 0.35, egg: sp });
  }
  manage(players) {
    if (SURVIVAL) { // (the old enemies are set aside for the overhaul: only the wild herds now)
      if (!NO_DINOS) this.herds(players);
      for (const [key, camp] of this.camps) {
        if (players.some(p => camp.members.some(c => Math.hypot(c.pos.x - p.pos.x, c.pos.z - p.pos.z) < 200))) continue;
        for (const c of camp.members) { this.removeBody(c); c.dead = 9; }
        this.camps.delete(key);
      }
      return;
    }
    const want = new Map();
    for (const p of players) for (const k of this.campsNear(p.pos.x, p.pos.z)) if (Math.hypot(k.x - p.pos.x, k.z - p.pos.z) < 70) want.set(k.key, k);
    for (const g of this.guards.values()) if (players.some(p => Math.hypot(g.x - p.pos.x, g.z - p.pos.z) < 150)) want.set(g.key, g);
    for (const [key, k] of want) {
      if (this.camps.has(key)) continue;
      const t = this.cleared.get(key); if (t && performance.now() - t < (k.guard ? 20 : 6) * 60000) continue; // cleared: back in 6 minutes (castle guards: 20)
      const camp = { key, members: [], theme: k.boss ? k.boss.kind : k.theme, name: k.name, x: k.x, z: k.z, y: k.y, guard: !!k.guard };
      k.team.forEach((kind, i) => { const a = i * 2.4, r = i ? (k.guard ? 1.4 : 4 + i) : 0; camp.members.push(this.spawn(kind, k.x + Math.cos(a) * r, k.z + Math.sin(a) * r, camp, i === 0 ? k.boss : null, k.y, k.t || 0)); });
      this.camps.set(key, camp);
    }
    this.stalk(players);
    for (const [key, camp] of this.camps) {
      const near = players.some(p => camp.members.some(c => Math.hypot(c.pos.x - p.pos.x, c.pos.z - p.pos.z) < (camp.guard ? 170 : 110)));
      if (near) continue;
      for (const c of camp.members) { this.removeBody(c); c.dead = 9; }
      this.camps.delete(key);
    }
  }
  think(c, dt, players) {
    const K = c.K;
    if (c.hp <= 0) { if (c.bar) c.bar.visible = false; c.dead += dt; c.root.rotation.z = Math.min(1.5, c.dead * 3); return; }
    // Glow: red when hit, orange while winding up a blow.
    if (c.hitT > 0) c.hitT -= dt;
    if (c.tag) c.tag.position.set(c.pos.x, c.pos.y + (K.barY ?? 2.0) * K.size * 1.15 + 0.8, c.pos.z);
    if (c.down > 0) { // a fallen skeleton, rattling back together
      c.down -= dt; c.root.rotation.z = 1.4; if (c.bar) c.bar.visible = false;
      if (c.down <= 0) { c.hp = Math.round(c.maxHp * 0.6); c.root.rotation.z = 0; this.floatNum(c.pos, 'rises!', '#9ad8ff'); }
      return;
    }
    if (c.burn) c.burnedT = 4; else c.burnedT = Math.max(0, (c.burnedT || 0) - dt);
    if (K.regen && !c.burnedT && c.hp < c.maxHp) c.hp = Math.min(c.maxHp, c.hp + c.maxHp * K.regen * dt); // (a troll heals, unless it's been burned)
    if (c.bar) {
      const n = Math.max(1, Math.round(20 * c.hp / c.maxHp)); c.bar.visible = c.hp < c.maxHp;
      if (n !== c.barN) { c.barN = n; c.bar.material.map = this.barMap(n); }
      c.bar.position.set(c.pos.x, c.pos.y + (K.barY ?? 2.0) * K.size + 0.35, c.pos.z);
    }
    const wf = c.wind > 0 ? 1 - c.wind / K.wind : 0;
    // Burning (from a fire weapon) and frozen (frost: slower in everything).
    if (c.burn) { c.burn.t -= dt; if ((c.burnTick = (c.burnTick || 0) - dt) <= 0) { c.burnTick = 0.5; this.hit(c, c.burn.dps * 0.5, 0, 0, 0, false, true); } if (c.burn.t <= 0 || c.hp <= 0) c.burn = null; }
    const slow = c.slowT > 0 ? ((c.slowT -= dt), 0.55) : 1; dt *= slow;
    for (const m of c.root.userData.mats) m.emissive.setRGB(c.hitT > 0 ? 0.6 : c.burn ? 0.55 : wf * 0.7, c.hitT > 0 ? 0 : c.burn ? 0.2 : wf * 0.3, slow < 1 ? 0.45 : 0);
    if (c.hp <= 0) return;
    c.cd -= dt; c.atk = Math.max(0, c.atk - dt * 3);
    const enraged = K.boss && c.hp < c.maxHp * 0.5; // bosses fight harder at half health
    // The nearest player in reach of its notice (not one who's talking or reading), unless it's strayed too far from home.
    // (sneaking players are noticed later; sneaking close by unseen trains Stealth)
    let tgt = null, td = Infinity;
    for (const p of players) {
      if (this.hooks.busy(p) || p.hp <= 0) continue;
      const d = c.pos.distanceTo(p.pos), n = this.hooks.notice ? this.hooks.notice(p) : 1;
      const sees = !c.camp?.guard || (Math.abs(p.pos.y - c.pos.y) < 3 && d < 11 * n) || c.woke; // (a guard wakes when you're in its room, or close on its floor)
      if (sees && d < K.aggro * n && d < td) { td = d; tgt = p; } else if (p.sneaking && d < K.aggro * 1.3 && this.hooks.sneakXp) this.hooks.sneakXp(p, dt);
    }
    if (!c.camp?.pack && Math.hypot(c.pos.x - c.home.x, c.pos.z - c.home.z) > 45) tgt = null;
    // Tempers: the calm ignore you, the shy run, defenders only fight close up or once you've hit them.
    if (K.temper && K.temper !== 'hunter') {
      if (c.angry > 0) c.angry -= dt;
      if (K.temper === 'shy') { c.flee = c.trust > 0 ? null : tgt || (c.angry > 0 ? players.find(p => p.pos.distanceTo(c.pos) < 40) : null); tgt = null; } // (once you've fed it, it stays)
      else if (!(c.angry > 0) && (K.temper === 'calm' || td > K.aggro * 0.4)) tgt = null;
    }
    c.tgt = tgt; if (tgt && c.camp && c.camp.guard) c.woke = true; // (once awake, it keeps after you)
    let mx = 0, mz = 0, sp = K.speed * (enraged ? 1.2 : 1) * (c.elite === 'Swift' ? 1.5 : 1);
    if (c.tough > 0) c.tough -= dt; if (c.stagN > 0) c.stagN = Math.max(0, c.stagN - dt * 0.6); // (poise comes back over time)
    if (c.stun > 0) { c.stun -= dt; c.wind = 0; tgt = null; c.root.rotation.x = -0.3; } else c.root.rotation.x = 0; // staggered: reeling back
    if (c.stun > 0) { /* (no thinking while staggered) */ } else if (c.leap) {
      // Mid-leap: it flies straight along the line it chose, so a sidestep or roll lets it sail past.
      const L = c.leap; L.t -= dt; mx = L.dx; mz = L.dz; sp = 17; c.yaw = Math.atan2(-L.dx, -L.dz);
      if (!L.hit) for (const p of players) if (p.hp > 0 && Math.hypot(p.pos.x - c.pos.x, p.pos.z - c.pos.z) < 1.5 && Math.abs(p.pos.y - c.pos.y) < 2) { L.hit = true; this.hooks.hurtPlayer(p, c.dmg, c); }
      if (L.t <= 0 || (L.t < 0.35 && c.ground)) { c.leap = null; c.stun = L.hit ? 0.5 : 1.0; } // (a miss leaves it sprawled)
    } else if (tgt) {
      const dx = tgt.pos.x - c.pos.x, dz = tgt.pos.z - c.pos.z, d = Math.hypot(dx, dz) || 1;
      c.yaw = Math.atan2(-dx, -dz);
      const myTurn = c.wind > 0 || (this.turns.get(tgt) || 0) < 2;
      if (c.wind > 0) {
        // Winding up: the blow (or arrow) comes when the wind-up ends.
        c.wind -= dt;
        if (c.wind <= 0) {
          c.atk = 1; c.cd = K.cd * (enraged ? 0.65 : 1);
          if (K.leap && d > 2.2) { c.leap = { dx: dx / d, dz: dz / d, t: 0.6, hit: false }; c.vel.y = 6; }
          else if (K.range) this.shoot(c.pos.x, c.pos.y + 1.4 * K.size, c.pos.z, tgt.pos.x, tgt.pos.y + 1.1, tgt.pos.z, K.shot === 'fire' ? 16 : K.shot === 'web' ? 22 : K.shot === 'ball' ? 40 : 30, c.dmg, false, null, K.shot);
          else if (d <= K.reach * 1.15 && Math.abs(tgt.pos.y - c.pos.y) < 2.5) { this.hooks.hurtPlayer(tgt, c.dmg, c); if (c.elite === 'Vampiric') c.hp = Math.min(c.maxHp, c.hp + c.dmg * 0.6); } // (stepped back? it misses)
        }
      } else if (K.range) {
        if (K.blink && d < 6 && (c.blinkT = (c.blinkT || 0) - dt) <= 0) { // too close: the mage blinks away
          c.blinkT = 7; const a = Math.atan2(dz, dx) + Math.PI + (Math.random() - 0.5) * 1.6, nx = c.pos.x + Math.cos(a) * 10, nz = c.pos.z + Math.sin(a) * 10;
          let clear = true; for (let t = 0.05; t <= 1 && clear; t += 0.05) { const qx = c.pos.x + (nx - c.pos.x) * t, qz = c.pos.z + (nz - c.pos.z) * t; clear = !this.solid(qx, c.pos.y + 0.5, qz) && !this.solid(qx, c.pos.y + 1.5, qz) && this.solid(qx, c.pos.y - 0.5, qz); } // (only where it could walk: never through a wall)
          if (clear) { this.floatNum(c.pos, '+', '#ff4ad8', true); c.pos.x = nx; c.pos.z = nz; }
        }
        if (d > K.range * 0.8) { mx = dx / d; mz = dz / d; } else if (d < 8) { mx = -dx / d; mz = -dz / d; sp *= 0.7; }
        if (d < K.range && c.cd <= 0 && myTurn) c.wind = K.wind;
      } else if (K.leap && d > 2.2 && d < 9 && c.cd <= 0 && myTurn) { c.wind = K.wind; // crouch, then spring
      } else if (d > K.reach * 0.85) {
        // Close in; if two others already have their turn, circle round at a little distance instead.
        if (!myTurn && d < K.reach + 3.5) { mx = -dz / d; mz = dx / d; sp *= 0.5; } else { mx = dx / d; mz = dz / d; }
      } else if (c.cd <= 0 && myTurn && Math.abs(tgt.pos.y - c.pos.y) < 2.5) c.wind = K.wind * (enraged ? 0.8 : 1);
    } else if (c.flee && c.flee.pos.distanceTo(c.pos) < K.aggro * 1.6) {
      // Running away (shy ones).
      const dx = c.pos.x - c.flee.pos.x, dz = c.pos.z - c.flee.pos.z, d = Math.hypot(dx, dz) || 1;
      mx = dx / d; mz = dz / d; sp *= 1.15; c.yaw = Math.atan2(-mx, -mz);
    } else {
      c.flee = null;
      // Wander about the camp; home again if it strayed.
      c.wanderT -= dt;
      if (c.wanderT <= 0) { c.wanderT = 2 + Math.random() * 4; c.wander = Math.random() < 0.5 ? null : [c.home.x + (Math.random() - 0.5) * 10, c.home.z + (Math.random() - 0.5) * 10]; }
      c.wind = 0; if (c.hp < c.maxHp) c.hp = Math.min(c.maxHp, c.hp + c.maxHp * 0.1 * dt);
      const guard = c.camp && c.camp.guard;
      const w = Math.hypot(c.pos.x - c.home.x, c.pos.z - c.home.z) > (guard ? 1.5 : 14) ? [c.home.x, c.home.z] : guard ? null : c.wander; // (guards stand at their post)
      if (w) { const dx = w[0] - c.pos.x, dz = w[1] - c.pos.z, d = Math.hypot(dx, dz); if (d > 0.6) { mx = dx / d; mz = dz / d; sp *= 0.4; c.yaw = Math.atan2(-dx, -dz); } }
    }
    // Walk: blocked by walls, steps up single blocks, jumps when stuck, falls.
    const h = 1.6 * K.size, step = (ax, az) => {
      const nx = c.pos.x + ax, nz = c.pos.z + az, y = c.pos.y;
      if (K.swimmer) { if (groundY(Math.floor(nx), Math.floor(nz), this.seed) <= WATER - 2 && !this.solid(nx, y + 0.5, nz)) { c.pos.x = nx; c.pos.z = nz; } return; } // (swimmers: deep water only)
      if (!this.solid(nx, y + 0.1, nz) && !this.solid(nx, y + Math.min(h, 1.9), nz)) { c.pos.x = nx; c.pos.z = nz; return; }
      if (c.ground && !this.solid(nx, y + 1.1, nz) && !this.solid(nx, y + 2.1, nz) && !this.solid(c.pos.x, y + 2.1, c.pos.z)) { c.pos.y = Math.floor(y) + 1.01; c.pos.x = nx; c.pos.z = nz; return; }
      if (c.ground && (mx || mz)) c.vel.y = 7.5;
    };
    if (mx || mz) { const n = Math.ceil(sp * dt / 0.3); for (let i = 0; i < n; i++) { step(mx * sp * dt / n, 0); step(0, mz * sp * dt / n); } c.phase += dt * sp * 2.2; } // (small steps: fast ones never skip a wall)
    c.vel.y = Math.max(-30, c.vel.y - 25 * dt);
    const ny = c.pos.y + c.vel.y * dt;
    if (c.vel.y <= 0 && this.solid(c.pos.x, ny, c.pos.z)) { c.pos.y = Math.floor(ny) + 1; c.vel.y = 0; c.ground = true; }
    else if (c.vel.y > 0 && this.solid(c.pos.x, ny + h, c.pos.z)) c.vel.y = 0;
    else { c.pos.y = ny; c.ground = false; }
    if (K.swimmer && groundY(Math.floor(c.pos.x), Math.floor(c.pos.z), this.seed) <= WATER - 2) { c.pos.y = WATER - 0.9 + Math.sin(c.phase * 0.5) * 0.05; c.vel.y = 0; c.ground = true; }
    if (c.pos.y < -20) { c.pos.copy(c.home); c.vel.set(0, 0, 0); }
    c.root.rotation.y = c.yaw;
    pose(c.root, c.phase, mx || mz ? 1 : 0, c.atk, c.wind > 0 ? 1 - c.wind / K.wind : 0);
  }
  // Player attacks: everything within `reach` in front of the player (a sweeping blow); returns how many it hit.
  strike(p, fwd, reach, dmg, stagger = 0, onHit = null) {
    let n = 0;
    for (const c of this.list) {
      if (c.hp <= 0) continue;
      tmp.set(c.pos.x - p.pos.x, 0, c.pos.z - p.pos.z); const d = tmp.length(); if (d > reach + 0.5 * c.K.size || Math.abs(c.pos.y - p.pos.y) > 2.5) continue;
      if (d > 0.8 && tmp.normalize().dot(fwd) < 0.45) continue;
      this.hit(c, dmg, fwd.x * 6, fwd.z * 6, stagger); n++; if (onHit) onHit(c);
    }
    return n;
  }
  // dot: damage over time (a burn): no hop, no shake, a small orange number.
  hit(c, dmg, kx, kz, stagger = 0, interrupt = true, dot = false) {
    if (c.hp <= 0) return;
    if (this.netHit) { // online, joined: the blow goes to the host's game (it works out what happens); it shows here at once
      this.netHit(c, dmg, kx, kz, stagger, interrupt, dot);
      if (!dot) c.hitT = 0.15;
      this.floatNum(c.pos, String(Math.max(1, Math.round(dmg * (c.elite === 'Armoured' ? 0.5 : 1)))), dot ? '#ff9a3a' : stagger > 0 ? '#ffd24a' : '#ffffff', stagger > 0);
      if (this.hooks.juice && !dot) this.hooks.juice(stagger > 0 ? 'heavy' : 'hit');
      return;
    }
    if (c.down > 0 && !(stagger > 0 || dot)) { this.floatNum(c.pos, 'heavy blow!', '#9ad8ff'); return; } // (only a heavy blow or fire keeps it down)
    if (c.K.armoured && (kx || kz)) { // a golem's front is stone: hit it from behind
      const l = Math.hypot(kx, kz), dot2 = (kx * -Math.sin(c.yaw) + kz * -Math.cos(c.yaw)) / l;
      if (dot2 < -0.2) { dmg *= 0.25; if (Math.random() < 0.3) this.floatNum(c.pos, 'from behind!', '#c8c8c8'); } else if (dot2 > 0.3) dmg *= 1.5;
    }
    if (c.elite === 'Armoured') dmg *= 0.5;
    c.hp -= dmg; c.wanderT = 0; c.angry = 20; // (hit: defenders fight back, the shy run, for a while)
    if (c.K.revive && c.hp <= 0 && !(stagger > 0 || dot)) { c.hp = 1; c.down = 3.5; c.wind = 0; this.floatNum(c.pos, String(Math.max(1, Math.round(dmg))), '#ffffff'); if (this.hooks.notice2 && !this.toldBones) { this.toldBones = true; this.hooks.notice2('Skeletons get back up: finish them with a heavy blow (third hit) or fire'); } return; }
    if (!dot) { c.hitT = 0.15; c.vel.y = 3; c.leap = null; }
    this.floatNum(c.pos, String(Math.max(1, Math.round(dmg))), dot ? '#ff9a3a' : stagger > 0 ? '#ffd24a' : '#ffffff', stagger > 0);
    if (this.hooks.juice && !dot) this.hooks.juice(stagger > 0 || c.hp <= 0 ? 'heavy' : 'hit');
    if (c.K.dino !== undefined && c.hp > 0 && c.hp <= c.maxHp * (c.K.boss ? 0.16 : 0.25) && !c.toldTame) { c.toldTame = true; this.floatNum(c.pos, 'TAME IT!', '#7dff8a', true); if (this.hooks.notice2) this.hooks.notice2(`The ${c.K.name} is weak: get close and press E / A / tap to tame it`); }
    const k = c.K.boss ? 0.04 : 0.15; this.shove(c, kx * k, kz * k);
    // Poise: a few quick staggers in a row and it stops flinching for a moment and hits back (no stun-locking).
    if (interrupt && (!c.K.boss || stagger > 0) && !(c.tough > 0)) {
      c.stagN = (c.stagN || 0) + (stagger > 1 ? 2 : 1);
      if (c.stagN >= (c.K.size >= 1.5 ? 2 : c.K.size >= 1.1 ? 3 : 4) && c.hp > 0) { c.stagN = 0; c.tough = 2.4; c.stun = 0; c.cd = 0; this.floatNum(c.pos, '!', '#ffb030', true); }
      else { c.wind = 0; c.stun = Math.max(c.stun, c.K.boss ? stagger : Math.max(stagger, 0.35)); }
    }
    if (c.hp <= 0) {
      const camp = c.camp;
      if (c.K.boss || Math.random() < 0.35) this.dropHerb(c.pos);
      if (this.hooks.died) this.hooks.died(c);
      if (c.boss) this.hooks.bossDown(c.boss.key);
      if (camp.members.every(m => m.hp <= 0)) { this.cleared.set(camp.key, performance.now()); if (this.hooks.campCleared) this.hooks.campCleared(camp, c.pos); }
    }
  }
  // Online, hosting: foes scale with how many are playing (health and hurt), keeping how hurt they already are.
  setScale(n) {
    if (n === (this.scale || 1)) return;
    this.scale = n;
    for (const c of this.list) if (c.hp > 0 && c.baseMax) { const f = c.hp / c.maxHp; c.maxHp = Math.round(c.baseMax * n); c.hp = Math.max(1, c.maxHp * f); c.dmg = c.baseDmg * n; }
  }
  // --- Online play --------------------------------------------------------------------------------------------
  // Hosting: the foes near any of the given spots, small enough to send ten times a second.
  snap(pts) {
    const out = [], r = v => Math.round(v * 100) / 100;
    for (const c of this.list) {
      if (c.dead > 0.8 || !pts.some(p => Math.hypot(p.x - c.pos.x, p.z - c.pos.z) < 140)) continue;
      out.push([c.nid, c.kind, r(c.pos.x), r(c.pos.y), r(c.pos.z), r(c.yaw), Math.ceil(Math.max(0, c.hp)), c.maxHp, c.elite || 0, r(c.wind > 0 ? 1 - c.wind / c.K.wind : 0), c.stun > 0 ? 1 : 0, r(c.atk), c.down > 0 ? 1 : 0, c.burn ? 1 : 0, r(c.t)]);
    }
    return out;
  }
  // Joined: make the foes here match the host's.
  applySnap(arr) {
    const map = this.puppets || (this.puppets = new Map()), seen = new Set();
    for (const [nid, kind, x, y, z, yaw, hp, maxHp, elite, wf, stun, atk, down, burn, t] of arr) {
      if (!KINDS[kind]) continue;
      seen.add(nid);
      let c = map.get(nid);
      if (!c) { c = this.spawn(kind, x, z, null, null, y - 0.5, t, elite || null); c.nid = nid; c.yaw = yaw; c.goal = new THREE.Vector3(x, y, z); map.set(nid, c); }
      c.goal.set(x, y, z); c.goalYaw = yaw; c.maxHp = maxHp; c.wf = wf; c.stun = stun; c.down = down; c.burnSeen = burn; c.atk = Math.max(c.atk, atk);
      if (hp <= 0 && c.hp > 0) c.dead = 0.001;
      c.hp = hp;
    }
    for (const [nid, c] of map) if (!seen.has(nid) && c.hp > 0) { this.removeBody(c); c.dead = 9; map.delete(nid); }
  }
  puppetUpdate(dt, players) {
    for (const c of this.list) {
      const K = c.K;
      if (c.tag) c.tag.position.set(c.pos.x, c.pos.y + (K.barY ?? 2.0) * K.size * 1.15 + 0.8, c.pos.z);
      if (c.hp <= 0) { if (c.bar) c.bar.visible = false; c.dead += dt; c.root.rotation.z = Math.min(1.5, c.dead * 3); continue; }
      const k = 1 - Math.exp(-dt * 12), ox = c.pos.x, oz = c.pos.z;
      if (c.goal) c.pos.lerp(c.goal, k);
      const dy = Math.atan2(Math.sin((c.goalYaw ?? c.yaw) - c.yaw), Math.cos((c.goalYaw ?? c.yaw) - c.yaw)); c.yaw += dy * k;
      const moving = Math.hypot(c.pos.x - ox, c.pos.z - oz) > dt * 0.4 ? 1 : 0; c.phase += dt * K.speed * 2.2 * moving;
      if (c.hitT > 0) c.hitT -= dt; c.atk = Math.max(0, c.atk - dt * 3);
      if (c.bar) {
        const n = Math.max(1, Math.round(20 * c.hp / c.maxHp)); c.bar.visible = c.hp < c.maxHp;
        if (n !== c.barN) { c.barN = n; c.bar.material.map = this.barMap(n); }
        c.bar.position.set(c.pos.x, c.pos.y + (K.barY ?? 2.0) * K.size + 0.35, c.pos.z);
      }
      // What a blow of yours did to it (burning, frozen) goes to the host's game.
      if (c.burn) { if (this.netFx) this.netFx(c, { burn: c.burn }); c.burn = null; }
      if (c.slowT > 0) { if (this.netFx) this.netFx(c, { slow: c.slowT }); c.slowT = 0; }
      const wf = c.wf || 0;
      for (const m of c.root.userData.mats) m.emissive.setRGB(c.hitT > 0 ? 0.6 : c.burnSeen ? 0.55 : wf * 0.7, c.hitT > 0 ? 0 : c.burnSeen ? 0.2 : wf * 0.3, 0);
      c.root.rotation.x = c.stun ? -0.3 : 0; c.root.rotation.z = c.down ? 1.4 : 0;
      c.root.rotation.y = c.yaw;
      pose(c.root, c.phase, moving, c.atk, wf);
    }
    this.list = this.list.filter(c => { if (c.dead > 1.6) { this.removeBody(c); if (this.puppets) this.puppets.delete(c.nid); return false; } return true; });
    this.moveNums(dt); this.moveArrows(dt, players);
  }
  // Back to running the foes here (left the game, or the host left): the copies go.
  clearPuppets() { for (const c of this.list) this.removeBody(c); this.list = []; if (this.puppets) this.puppets.clear(); }
  boss() { for (const c of this.list) if (c.K.boss && c.hp > 0) return c; return null; }
  // Healing herbs, dropped by fallen foes (always by a boss): walk over one to heal.
  dropHerb(pos) {
    const m = new THREE.Mesh(this.herbGeo, this.herbMat); m.position.set(pos.x, pos.y + 0.6, pos.z); this.scene.add(m);
    this.drops.push({ m, t: 0, y: pos.y + 0.6 });
  }
  moveDrops(dt, players) {
    this.drops = this.drops.filter(d => {
      d.t += dt; if (d.egg === undefined) { d.m.rotation.y += dt * 2; d.m.position.y = d.y + Math.sin(d.t * 3) * 0.12; }
      const p = d.t > 0.6 && players.find(p => p.hp > 0 && d.m.position.distanceTo(tmp.set(p.pos.x, p.pos.y + 0.6, p.pos.z)) < 1.7);
      if (p) { if (d.egg !== undefined) this.hooks.egg(p, d.egg); else this.hooks.heal(p, 0.35); }
      if (p || d.t > (d.egg !== undefined ? 900 : 120)) { this.scene.remove(d.m); if (d.nest) this.scene.remove(d.nest); return false; }
      return true;
    });
  }
  // Arrows: from archers at players, or from the player's bow at creatures.
  // kind: null (an arrow), 'web' (slows you) or 'fire' (a fireball: flies straight, burns).
  shoot(x, y, z, tx, ty, tz, speed, dmg, fromPlayer, dir, kind = null) {
    if (this.onShot && !fromPlayer) this.onShot([x, y, z, tx, ty, tz, speed, dmg, kind]); // (online, hosting: the shot flies in the other games too)
    const v = new THREE.Vector3();
    if (dir) v.copy(dir).multiplyScalar(speed);
    else { v.set(tx - x, ty - y, tz - z); const d = v.length(); v.multiplyScalar(speed / d); if (kind !== 'fire') v.y += 7.5 * d / speed; } // aim a little high (they drop)
    if (!this.orbGeo) { this.orbGeo = new THREE.SphereGeometry(1, 8, 6); this.webMat = new THREE.MeshBasicMaterial({ color: 0xf2f2f2 }); this.fireMat = new THREE.MeshBasicMaterial({ color: 0xff7a2a }); this.ballMat = new THREE.MeshBasicMaterial({ color: 0x222226 }); }
    const m = kind ? new THREE.Mesh(this.orbGeo, kind === 'web' ? this.webMat : kind === 'ball' ? this.ballMat : this.fireMat) : new THREE.Mesh(this.arrowGeo, this.arrowMat);
    if (kind) m.scale.setScalar(kind === 'fire' ? 0.38 : kind === 'ball' ? 0.14 : 0.25);
    m.position.set(x, y, z); this.scene.add(m);
    this.arrows.push({ m, v, dmg, fromPlayer, t: 0, kind });
  }
  moveArrows(dt, players) {
    this.arrows = this.arrows.filter(a => {
      a.t += dt; if (a.kind !== 'fire') a.v.y -= 15 * dt; a.m.position.addScaledVector(a.v, dt); a.m.lookAt(tmp.copy(a.m.position).add(a.v));
      const P = a.m.position; let done = a.t > 4 || this.solid(P.x, P.y, P.z);
      if (!done && a.fromPlayer) for (const c of this.list) { if (c.hp > 0 && Math.hypot(P.x - c.pos.x, P.z - c.pos.z) < 0.6 * c.K.size + 0.3 && P.y > c.pos.y && P.y < c.pos.y + 2 * c.K.size) { this.hit(c, a.dmg, a.v.x * 0.2, a.v.z * 0.2); if (this.hooks.arrowHit) this.hooks.arrowHit(); done = true; break; } }
      if (!done && !a.fromPlayer) for (const p of players) { if (Math.hypot(P.x - p.pos.x, P.z - p.pos.z) < 0.6 && P.y > p.pos.y && P.y < p.pos.y + 1.9) { this.hooks.hurtPlayer(p, a.dmg, { pos: P.clone().addScaledVector(tmp.copy(a.v).normalize(), -4), arrow: true, kind: a.kind }); done = true; break; } }
      if (done) this.scene.remove(a.m);
      return !done;
    });
  }
}
