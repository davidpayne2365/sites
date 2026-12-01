// Questgivers in the White City. Each has a three-step questline: go to a far-off place (a castle in the valley, or a
// mountain summit), defeat the orc warlord who holds something they want, and bring it back for a reward. The targets
// are real places in this world (picked from the seed), each farther out than the last.
import * as THREE from 'three';
import { makeBody, pose } from './engine/creatures.js';
import { siteOf, trailsFor, groundY, mountSites, CITY_H } from './gen/terrain.js';
import { mountName } from './gen/mountain.js';
import { RS } from './gen/maze.js';
import { placeName } from './gen/util.js';

const LINES = [
  { name: 'Captain Aldric', role: 'Captain of the Guard', look: { skin: 0xe0b48c, cloth: 0x2f4f8f, hair: 0x3a2a1a, human: true }, angle: 0.6,
    steps: [
      { item: 'the Gate Banner', reward: 'steel_sword', rewardName: 'a Steel Sword', what: 'cuts deeper',
        ask: 'Goblins raided the road and carried off our gate banner. Their warlord flies it at {place}, {far}. Bring it home.' },
      { item: 'the War Drum', reward: 'chainmail', rewardName: 'Chainmail', what: 'you take a quarter less harm',
        ask: 'The orcs beat a war drum at {place}, {far}, and every camp in the valley answers it. Silence it. Bring me the drum.' },
      { item: 'the Iron Crown', reward: 'runeblade', rewardName: 'the Runeblade', what: 'the finest blade in the valley',
        ask: 'One warlord rules the rest. He wears an iron crown at {place}, {far}. End his reign, and bring me the crown.' },
    ], done: 'The roads are safer for your sword. The Guard is in your debt.' },
  { name: 'Mira the Scholar', role: 'Keeper of the Tower Library', look: { skin: 0xd9a77c, cloth: 0x6a3a8a, hair: 0x8a3a1a, human: true }, angle: 2.7,
    steps: [
      { item: 'the Star Chart', reward: 'boots', rewardName: 'Spring Boots', what: 'jump over two blocks',
        ask: 'My star chart was stolen on the road. The thief sold it to a warlord at {place}, {far}. I need it back.' },
      { item: 'the Ember Lens', reward: 'hammer', rewardName: 'the Stonebreaker Hammer', what: 'breaks any wall',
        ask: 'An ember lens lies at {place}, {far}. The orcs use it to light their forges. In the right hands it does far more.' },
      { item: 'the Skyforge Codex', reward: 'plate', rewardName: 'Plate Armour', what: 'you take almost half less harm',
        ask: 'The old book of the Skyforge was carried up a mountain, to {place}, {far}. A warlord guards it at the very top. Climb, and bring it down.' },
    ], done: 'Thanks to you the library is whole again. Come and read whenever you like.' },
  { name: 'Old Bran', role: 'Hunter', look: { skin: 0xc8946a, cloth: 0x4a5a2a, hair: 0xd8d8d8, human: true }, angle: 4.6,
    steps: [
      { item: 'the Wolfhide Quiver', reward: 'bow', rewardName: "a Hunter's Bow", what: 'shoots when no foe is in sword reach',
        ask: 'Goblins took my quiver while I slept. Their warlord camps at {place}, {far}. Fetch it and I\'ll give you a bow to go with it.' },
      { item: 'the Stolen Saddle', reward: 'horse', rewardName: 'a Horse', what: 'ride with R / X or RIDE',
        ask: 'They stole my best saddle too, and took it to {place}, {far}. Bring it back and the horse that goes with it is yours.' },
      { item: "the Eagle's Feather", reward: 'goldbow', rewardName: 'the Golden Bow', what: 'your arrows hit twice as hard',
        ask: 'One last hunt. A warlord roosts on the peak at {place}, {far}, with a golden eagle feather. Climb up and take it.' },
    ], done: 'You hunt better than I ever did. The wilds are yours.' },
  // The mountain dwarf: every step is one of the dwarven doors, nearest first; the warlord waits inside.
  { name: 'Thrain Stonebeard', role: 'Last of the Mountain Dwarves', look: { skin: 0xd6a27a, cloth: 0x7a3b1e, hair: 0xb8642a, human: true, size: 0.86 }, angle: 1.65, mountain: true,
    steps: [
      { item: "the Ancestor's Horn", reward: 'cloak', rewardName: 'a Glide Cloak', what: 'glide farther and faster' },
      { item: 'the Rune Tablet', reward: 'tome:blade', rewardName: 'the Tome of the Blade', what: '+5 Blade' },
      { item: 'the Ember Anvil-stone', reward: 'dwarfaxe', rewardName: 'a Dwarven War Axe', what: 'the hardest-hitting weapon there is' },
      { item: 'the Silver Lantern', reward: 'tome:acrobatics', rewardName: 'the Tome of Acrobatics', what: '+5 Acrobatics' },
      { item: 'the Deep Crown', reward: 'dwarfplate', rewardName: 'Dwarven Plate', what: 'you take less than half the harm' },
      { item: 'the Heart of the Mountain', reward: 'heart', rewardName: 'the Heart of the Mountain', what: '+50 health' },
    ], done: 'Every hall is ours again. Wherever you walk in these mountains, you walk as a dwarf-friend.' },
];
// What Thrain asks, by the kind of place behind the door.
const MOUNT_ASK = {
  hall: 'Orcs broke into {place}, {far}, and their warlord sits on my grandfather\'s throne with {item} at his feet. Go through the great door and take it back.',
  forge: 'The fires of {place}, {far}, burn for orcs now. Their warlord guards {item} among the anvils. Bring it out to me.',
  deep: 'The deep gate at {place}, {far}, leads far down to the old castle under the mountain. A warlord waits in the cavern with {item}. Bring it up into the light.',
};
const SAVE = 'skyforge.wilds.quests.v1';

export class Quests {
  constructor({ scene, seed, inv, hooks }) {
    Object.assign(this, { scene, seed, inv, hooks });
    try { this.state = JSON.parse(localStorage.getItem(SAVE)) || null; } catch (e) { this.state = null; }
    if (!this.state) this.state = [];
    while (this.state.length < LINES.length) this.state.push({ step: 0, phase: 'offer' }); // (new questgivers join old saves)
    this.targets_ = this.pickTargets();
    // The questgivers stand round the plaza at the foot of the white tower.
    this.npcs = LINES.map((L, i) => {
      const x = Math.cos(L.angle) * 27, z = Math.sin(L.angle) * 27, root = makeBody(L.look);
      root.position.set(x, CITY_H, z); scene.add(root);
      return { i, L, root, x, z, phase: Math.random() * 6 };
    });
    this.dlg = this.makeDialog(); this.obj = this.makeObjective(); this.objT = 0;
  }
  save() { try { localStorage.setItem(SAVE, JSON.stringify(this.state)); } catch (e) { /* ignore */ } }
  // Targets: the castles of the valley by distance from the city, in three bands (near, middle, far); the last step
  // of two lines is a mountain summit instead.
  pickTargets() {
    const sites = [];
    for (let rz = -8; rz <= 8; rz++) for (let rx = -8; rx <= 8; rx++) {
      const s = siteOf(rx, rz, this.seed); if (!s || s.c.kind !== 'castle') continue;
      const c = s.c, [nx, nz] = [[-1, 0], [1, 0], [0, -1], [0, 1]][c.gate ?? 3], cx = (c.bx0 + c.bx1 + 1) / 2, cz = (c.bz0 + c.bz1 + 1) / 2;
      const x = nx ? (nx < 0 ? c.bx0 - 14 : c.bx1 + 15) : cx, z = nz ? (nz < 0 ? c.bz0 - 14 : c.bz1 + 15) : cz;
      sites.push({ key: `${c.bx0},${c.bz0}`, x, z, d: Math.hypot(x, z), place: placeName(c.seed) });
    }
    sites.sort((a, b) => a.d - b.d);
    const band = k => sites.slice(Math.floor(sites.length * k / 3), Math.floor(sites.length * (k + 1) / 3));
    const trails = trailsFor(this.seed).filter(t => t.top);
    // Thrain's line: the dwarven doors, one of each kind in turn, nearest the city first. The warlord waits inside:
    // in the great hall, among the forge's anvils, or down in the cavern before the deep castle.
    const inside = m => { const w = m.type === 'hall' ? 48 : m.type === 'forge' ? 32 : 80, y = m.type === 'deep' ? m.h0 - 56 : m.h0;
      return { key: 'mount' + m.k, x: m.x - m.ax * w, z: m.z - m.az * w, y, place: mountName(m) }; };
    const byType = t => mountSites(this.seed).filter(m => m.type === t).sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z));
    const H = byType('hall'), F = byType('forge'), D = byType('deep'), mount = [H[0], F[0], D[0], H[1], F[1], D[1]].filter(Boolean).map(inside);
    return LINES.map((L, i) => L.mountain ? mount : [0, 1, 2].map(k => {
      if (k === 2 && i > 0) { const tr = trails[i % trails.length]; return { key: 'summit' + i, x: tr.top[0], z: tr.top[1], place: `the summit of ${placeName(this.seed + i * 977)} Peak` }; }
      const b = band(k); return b.length ? b[(i * 3 + k) % b.length] : sites[sites.length - 1];
    }));
  }
  // Bosses the creatures should place: one for each quest that's under way.
  targets() {
    const out = [];
    this.state.forEach((s, i) => { if (s.phase === 'go') { const t = this.targets_[i][s.step]; out.push({ key: `${i}:${s.step}`, x: t.x, z: t.z, y: t.y, item: LINES[i].steps[s.step].item }); } });
    return out;
  }
  bossDown(key) {
    const [i, step] = key.split(':').map(Number), s = this.state[i];
    if (!s || s.step !== step || s.phase !== 'go') return;
    s.phase = 'got'; this.save();
    this.hooks.toast(`You have ${LINES[i].steps[step].item}. Take it back to ${LINES[i].name}.`); this.hooks.sfx('chest');
  }
  nearNpc(p) { for (const n of this.npcs) if (Math.hypot(p.pos.x - n.x, p.pos.z - n.z) < 3.6 && Math.abs(p.pos.y - CITY_H) < 3) return n; return null; }
  where(t, p) {
    const dx = t.x - p.pos.x, dz = t.z - p.pos.z, d = Math.hypot(dx, dz);
    const dir = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'][Math.round(((Math.atan2(dx, -dz) + 6.2832) % 6.2832) / 0.7854) % 8];
    return `${d > 950 ? (d / 1000).toFixed(1) + ' km' : Math.round(d / 10) * 10 + ' m'} to the ${dir}`;
  }
  // Talking: what the questgiver says depends on where their questline is.
  talk(n, p) {
    const s = this.state[n.i], L = n.L;
    if (s.phase === 'done') return this.show(L, L.done, null);
    const st = L.steps[s.step], t = this.targets_[n.i][s.step];
    const kind = t.place.includes('Hall') ? 'hall' : t.place.includes('Forge') ? 'forge' : 'deep';
    const ask = (st.ask || MOUNT_ASK[kind]).replace('{place}', t.place).replace('{far}', this.where(t, p)).replace('{item}', st.item);
    if (s.phase === 'offer') return this.show(L, ask + `\n\nReward: ${st.rewardName} (${st.what}).`, 'Accept', () => { s.phase = 'go'; this.save(); this.hooks.toast(`Quest: bring back ${st.item}`); });
    if (s.phase === 'go') return this.show(L, `${st.item[0].toUpperCase() + st.item.slice(1)} is still at ${t.place}, ${this.where(t, p)}. A warlord guards it.`, null);
    // 'got': hand it over, get the reward, and hear what's next.
    if (!st.reward.startsWith('tome:')) this.inv.items.add(st.reward); if (st.reward === 'hammer') this.inv.hammer = this.hooks.hammerLife; this.inv.save();
    if (this.hooks.reward) this.hooks.reward(st.reward);
    s.step++; s.phase = s.step >= L.steps.length ? 'done' : 'offer'; this.save();
    this.hooks.sfx('buy');
    this.show(L, `You brought ${st.item}! Take ${st.rewardName}: ${st.what}.` + (s.phase === 'offer' ? '\n\nWhen you\'re ready, I have more to ask.' : '\n\n' + L.done), null);
  }
  // --- The dialogue box ---
  makeDialog() {
    const el = document.createElement('div');
    el.style.cssText = 'position:fixed;left:50%;bottom:110px;transform:translateX(-50%);width:min(560px,92vw);z-index:40;padding:16px 18px;border-radius:14px;background:rgba(20,16,12,.9);color:#f6eedd;font:15px/1.45 system-ui;box-shadow:0 8px 30px rgba(0,0,0,.4)';
    el.hidden = true;
    el.innerHTML = '<div class="qn" style="font-weight:800;font-size:17px"></div><div class="qr" style="opacity:.7;font-size:13px;margin-bottom:8px"></div><div class="qt" style="white-space:pre-wrap"></div><div class="qb" style="display:flex;gap:10px;justify-content:flex-end;margin-top:12px"></div>';
    for (const ev of ['mousedown', 'touchstart', 'click']) el.addEventListener(ev, e => e.stopPropagation());
    document.body.appendChild(el);
    return { el, open: false, accept: null };
  }
  show(L, text, acceptLabel, onAccept) {
    const d = this.dlg, el = d.el;
    el.querySelector('.qn').textContent = L.name; el.querySelector('.qr').textContent = L.role; el.querySelector('.qt').textContent = text;
    const b = el.querySelector('.qb'); b.innerHTML = '';
    const btn = (label, fn, main) => { const x = document.createElement('button'); x.type = 'button'; x.textContent = label; x.style.cssText = `padding:8px 16px;border-radius:10px;border:0;font:600 14px system-ui;cursor:pointer;${main ? 'background:#ffcf4a;color:#2a1e0c' : 'background:#4a3f33;color:#f6eedd'}`; x.addEventListener('click', fn); b.appendChild(x); };
    d.accept = onAccept ? () => { onAccept(); this.close(); } : null;
    if (onAccept) btn(acceptLabel + ' (E / A)', d.accept, true);
    btn(onAccept ? 'Not now (Esc / B)' : 'Close (E / A)', () => this.close(), !onAccept);
    el.hidden = false; d.open = true;
    this.hooks.dialogOpened();
  }
  primary() { if (this.dlg.accept) this.dlg.accept(); else this.close(); }
  close() { if (!this.dlg.open) return; this.dlg.el.hidden = true; this.dlg.open = false; this.hooks.dialogClosed(); }
  // --- The objective line at the top of the screen ---
  makeObjective() {
    const el = document.createElement('div');
    el.style.cssText = 'position:fixed;left:50%;top:46px;transform:translateX(-50%);z-index:20;padding:4px 12px;border-radius:10px;background:rgba(0,0,0,.45);color:#fff;font:600 13px system-ui;pointer-events:none;white-space:nowrap;max-width:94vw;overflow:hidden;text-overflow:ellipsis';
    el.hidden = true; document.body.appendChild(el); return el;
  }
  update(dt, players) {
    for (const n of this.npcs) {
      let best = null, bd = 10; for (const p of players) { const d = Math.hypot(p.pos.x - n.x, p.pos.z - n.z); if (d < bd) { bd = d; best = p; } }
      if (best) n.root.rotation.y = Math.atan2(-(best.pos.x - n.x), -(best.pos.z - n.z));
      n.phase += dt; pose(n.root, n.phase, 0, 0); n.root.position.y = CITY_H + Math.sin(n.phase * 1.7) * 0.02;
    }
    this.objT -= dt; if (this.objT > 0 || !players[0]) return; this.objT = 0.3;
    // The nearest thing to do: an item to fetch, or one to hand in.
    const p = players[0]; let best = null;
    this.state.forEach((s, i) => {
      if (s.phase !== 'go' && s.phase !== 'got') return;
      const L = LINES[i], st = L.steps[s.step], t = s.phase === 'go' ? this.targets_[i][s.step] : { x: this.npcs[i].x, z: this.npcs[i].z };
      const d = Math.hypot(t.x - p.pos.x, t.z - p.pos.z);
      const text = s.phase === 'go' ? `⚔ ${st.item}: ${t.place}, ${this.where(t, p)}` : `↩ Take ${st.item} to ${L.name} in the White City, ${this.where(t, p)}`;
      if (!best || d < best.d) best = { d, text };
    });
    this.obj.hidden = !best; if (best) this.obj.textContent = best.text;
  }
}
