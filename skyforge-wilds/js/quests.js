// Thrain Stonebeard's great questline: one quest for every place in the world, nearest the city first and farther and
// farther out until you've been everywhere. At each place a warlord holds a relic, a piece of the key to the old
// Skyforge; bring each one back to Thrain for a reward. When all are home, the sealed door in the mountainside opens
// for the last quest: the Mountain King in the Skyforge itself.
import * as THREE from 'three';
import { makeBody, pose } from './engine/creatures.js';
import { siteOf, trailsFor, mountSites, CITY_H } from './gen/terrain.js';
import { mountName, sealedGate } from './gen/mountain.js';
import { placeName, hash } from './gen/util.js';
import { SPECIES, speciesOf } from './engine/dinos.js';

const THRAIN = { name: 'Thrain Stonebeard', role: 'Last of the Mountain Dwarves', look: { skin: 0xd6a27a, cloth: 0x7a3b1e, hair: 0xb8642a, human: true, size: 0.86 }, angle: 1.65 };
const ADJ = ['Copper', 'Silver', 'Golden', 'Iron', 'Amber', 'Obsidian', 'Jade', 'Ivory', 'Crystal', 'Ember', 'Frost', 'Moonlit', 'Rune-carved', 'Ancient', 'Bronze', 'Starlit'];
const NOUN = ['Chalice', 'Horn', 'Key', 'Tablet', 'Banner', 'Lantern', 'Crown', 'Amulet', 'Compass', 'Seal', 'Bell', 'Map', 'Idol', 'Gauntlet', 'Shard', 'Torc'];
// Rewards: a dinosaur every third relic (a new, stronger kind every three), and gear every fifth.
const GEAR = [['steel_sword', 'a Steel Sword', 'cuts deeper'], ['chainmail', 'Chainmail', 'take a quarter less harm'], ['bow', "a Hunter's Bow", 'shoots when no foe is in sword reach'],
  ['boots', 'Spring Boots', 'jump over two blocks'], ['runeblade', 'the Runeblade', 'a finer blade'],
  ['cloak', 'a Glide Cloak', 'glide farther and faster'], ['plate', 'Plate Armour', 'take almost half less harm'],
  ['goldbow', 'the Golden Bow', 'arrows hit twice as hard'], ['dwarfaxe', 'a Dwarven War Axe', 'the hardest-hitting weapon there is'],
  ['dwarfplate', 'Dwarven Plate', 'take less than half the harm'], ['heart', 'the Heart of the Mountain', '+50 health']];
const SAVE = 'skyforge.wilds.quests.v2';

import { SURVIVAL } from './mode.js';

export class Quests {
  constructor({ scene, seed, inv, hooks }) {
    Object.assign(this, { scene, seed, inv, hooks });
    this.steps = this.plan();
    try { this.state = JSON.parse(localStorage.getItem(SAVE)); } catch (e) { this.state = null; }
    if (!this.state) this.state = { step: 0, phase: 'offer' }; // phase: offer / go / got, then final-offer / final-go / final-got / done
    const L = { name: THRAIN.name, role: THRAIN.role };
    const x = Math.cos(THRAIN.angle) * 27, z = Math.sin(THRAIN.angle) * 27, root = makeBody(THRAIN.look);
    root.position.set(x, CITY_H, z); if (!SURVIVAL) scene.add(root); // (set aside for the overhaul)
    this.npcs = SURVIVAL ? [] : [{ i: 0, L, root, x, z, phase: 0 }];
    // A big glowing ! (a quest to take) or ? (something to hand in) over his head, so he's easy to find.
    const cv = document.createElement('canvas'); cv.width = cv.height = 128;
    this.markCv = cv; this.markTex = new THREE.CanvasTexture(cv); this.markTex.colorSpace = THREE.SRGBColorSpace; this.markSym = '';
    this.mark = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.markTex, depthTest: false }));
    this.mark.scale.set(2.2, 2.2, 1); this.mark.position.set(x, CITY_H + 3.4, z); this.mark.renderOrder = 5; if (!SURVIVAL) scene.add(this.mark);
    this.dlg = this.makeDialog(); this.obj = this.makeObjective(); this.objT = 0;
  }
  save() { try { localStorage.setItem(SAVE, JSON.stringify(this.state)); } catch (e) { /* ignore */ } }
  get unlocked() { if (SURVIVAL) return true; return this.state.phase.startsWith('final') || this.state.phase === 'done'; }
  // Every place, nearest the city first: castles and smaller places (at their gate), dwarven halls, forges and deep
  // gates (inside, where the warlord waits), and the mountain summits.
  plan() {
    const out = [];
    for (let rz = -8; rz <= 8; rz++) for (let rx = -8; rx <= 8; rx++) {
      const s = siteOf(rx, rz, this.seed); if (!s) continue;
      const c = s.c, [nx, nz] = [[-1, 0], [1, 0], [0, -1], [0, 1]][c.gate ?? 3], cx = (c.bx0 + c.bx1 + 1) / 2, cz = (c.bz0 + c.bz1 + 1) / 2;
      const x = nx ? (nx < 0 ? c.bx0 - 14 : c.bx1 + 15) : cx, z = nz ? (nz < 0 ? c.bz0 - 14 : c.bz1 + 15) : cz;
      out.push({ kind: c.kind === 'castle' ? 'castle' : 'place', x, z, place: placeName(c.seed), d: Math.hypot(cx, cz) });
    }
    for (const m of mountSites(this.seed)) {
      if (m.type === 'sealed') continue;
      const w = m.type === 'hall' ? 48 : m.type === 'forge' ? 32 : 80;
      out.push({ kind: m.type, x: m.x - m.ax * w, z: m.z - m.az * w, y: m.type === 'deep' ? m.h0 - 56 : m.h0, place: mountName(m), d: Math.hypot(m.x, m.z) });
    }
    trailsFor(this.seed).filter(t => t.top).forEach((t, i) => out.push({ kind: 'summit', x: t.top[0], z: t.top[1], place: `the summit of ${placeName(this.seed + i * 977)} Peak`, d: Math.hypot(t.top[0], t.top[1]) }));
    out.sort((a, b) => a.d - b.d);
    return out.map((t, i) => {
      const h = hash(i, this.seed, 0x7e1c), n = i + 1, gi = n / 5 - 1, g = n % 5 === 0 && gi < GEAR.length ? GEAR[gi] : null;
      const k = n % 3 === 0 ? n / 3 - 1 : -1, dino = k >= 0 ? SPECIES[speciesOf(k)] : null;
      const rewards = [], names = [], whats = [];
      if (dino) { rewards.push(`dino:${k}`); names.push(`a ${dino.name}`); whats.push('your own dinosaur to ride and fight with'); }
      if (g) { rewards.push(g[0]); names.push(g[1]); whats.push(g[2]); }
      return { ...t, key: 'q' + i, item: `the ${ADJ[h % ADJ.length]} ${NOUN[(h >>> 5) % NOUN.length]}`, rewards, rewardName: names.join(' and '), what: whats.join('; ') };
    });
  }
  // Where the boss is waiting right now (for the creatures to place).
  targets() {
    if (SURVIVAL) return [];
    const s = this.state;
    if (s.phase === 'go') { const t = this.steps[s.step]; return [{ key: t.key, x: t.x, z: t.z, y: t.y, item: t.item, kind: t.kind, t: s.step / this.steps.length }]; }
    if (s.phase === 'final-go') { const g = sealedGate(this.seed); if (g) return [{ key: 'final', x: g.inside[0], z: g.inside[2], y: g.inside[1], item: 'the Skyforge Hammer', king: true }]; }
    return [];
  }
  // Where the compass should point: Thrain when there's a quest to take or hand in, else the quest's place.
  compassTarget() {
    if (SURVIVAL) return null;
    const s = this.state, n = this.npcs[0];
    if (s.phase === 'go') { const t = this.steps[s.step]; return { x: t.x, z: t.z, label: t.place }; }
    if (s.phase === 'final-go') { const g = sealedGate(this.seed); return g && { x: g.inside[0], z: g.inside[2], label: 'The Skyforge' }; }
    if (s.phase === 'done') return null;
    return { x: n.x, z: n.z, label: 'Thrain' };
  }
  bossDown(key) {
    const s = this.state;
    if (key === 'final' && s.phase === 'final-go') { s.phase = 'final-got'; this.save(); this.hooks.toast('The Mountain King has fallen! Take the Skyforge Hammer to Thrain.'); this.hooks.sfx('chest'); return; }
    if (s.phase !== 'go' || this.steps[s.step].key !== key) return;
    s.phase = 'got'; this.save();
    this.hooks.toast(`You have ${this.steps[s.step].item}. Take it back to Thrain.`); this.hooks.sfx('chest');
  }
  nearNpc(p) { for (const n of this.npcs) if (Math.hypot(p.pos.x - n.x, p.pos.z - n.z) < 3.6 && Math.abs(p.pos.y - CITY_H) < 3) return n; return null; }
  where(t, p) {
    const dx = t.x - p.pos.x, dz = t.z - p.pos.z, d = Math.hypot(dx, dz);
    const dir = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'][Math.round(((Math.atan2(dx, -dz) + 6.2832) % 6.2832) / 0.7854) % 8];
    return `${d > 950 ? (d / 1000).toFixed(1) + ' km' : Math.round(d / 10) * 10 + ' m'} to the ${dir}`;
  }
  ask(t, p) {
    const far = this.where(t, p), n = `${this.state.step + 1} of ${this.steps.length}`;
    const line = {
      castle: `A warlord holds ${t.item} at the gate of ${t.place}, ${far}.`,
      place: `${t.item[0].toUpperCase() + t.item.slice(1)} was carried off to ${t.place}, ${far}. A warlord guards it there.`,
      hall: `Orcs broke into ${t.place}, ${far}. Their warlord sits in the great hall with ${t.item}. Go through the great door.`,
      forge: `The fires of ${t.place}, ${far}, burn for orcs now. Their warlord guards ${t.item} among the anvils.`,
      deep: `The deep gate at ${t.place}, ${far}, leads down to the castle under the mountain. A warlord waits in the cavern with ${t.item}.`,
      summit: `A warlord has climbed to ${t.place}, ${far}, with ${t.item}. Climb the trail to the very top.`,
    }[t.kind];
    const left = 3 - ((this.state.step + 1) % 3);
    return `Relic ${n}. ${line} Bring it back to me.\n\n` + (t.rewards.length ? `Reward: ${t.rewardName} (${t.what}).` : `A dinosaur comes with every third relic: ${left} more to go.`);
  }
  talk(n, p) {
    const s = this.state, t = this.steps[s.step];
    if (s.phase === 'done') return this.show('The Skyforge burns again, and the mountains remember your name. There is nothing left I could ask of you, friend.', null);
    if (s.phase === 'offer') return this.show((s.step === 0 ? 'Every relic of the old Skyforge was stolen and scattered across the valley. Bring them home, one by one, and the great door will open again.\n\n' : '') + this.ask(t, p), 'Accept', () => { s.phase = 'go'; this.save(); this.hooks.toast(`Quest: bring back ${t.item}`); });
    if (s.phase === 'go') return this.show(`${t.item[0].toUpperCase() + t.item.slice(1)} is still at ${t.place}, ${this.where(t, p)}. A warlord guards it.`, null);
    if (s.phase === 'got') {
      for (const r of t.rewards) this.give(r); s.step++;
      const last = s.step >= this.steps.length; s.phase = last ? 'final-offer' : 'offer'; this.save(); this.hooks.sfx('buy');
      return this.show(`You brought ${t.item}!` + (t.rewards.length ? ` Take ${t.rewardName}: ${t.what}.` + (t.rewards.some(r => r.startsWith('dino:')) ? ' It waits for you right here in the plaza.' : '') : ' Thank you, friend.') + (last ? '\n\nThat was the last relic. Speak with me again, and I will open the great door.' : '\n\nWhen you\'re ready, there is another.'), null);
    }
    const g = sealedGate(this.seed);
    if (s.phase === 'final-offer') return this.show(`Every relic is home. Together they make the key of the Skyforge. Go to the great door in the northern mountains, ${g ? this.where({ x: g.m.x, z: g.m.z }, p) : ''}. It will open for you now. Inside waits the Mountain King, who stole the Skyforge Hammer. Bring it to me.`, 'Open the door', () => { s.phase = 'final-go'; this.save(); this.hooks.unlock(); this.hooks.toast('The great door of the Skyforge is open'); });
    if (s.phase === 'final-go') return this.show(`The Mountain King waits in the Skyforge, ${g ? this.where({ x: g.inside[0], z: g.inside[2] }, p) : ''}.`, null);
    if (s.phase === 'final-got') { this.give('crown'); s.phase = 'done'; this.save(); this.hooks.sfx('buy'); return this.show('The Skyforge Hammer! The forge will burn again. Take the Crown of the Skyforge: every foe you strike will know it.\n\nThank you, friend. You have walked every road of this valley.', null); }
  }
  give(r) { if (!r.startsWith('tome:') && !r.startsWith('dino:')) this.inv.items.add(r); this.inv.save(); if (this.hooks.reward) this.hooks.reward(r); }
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
  show(text, acceptLabel, onAccept) {
    const d = this.dlg, el = d.el;
    el.querySelector('.qn').textContent = THRAIN.name; el.querySelector('.qr').textContent = THRAIN.role; el.querySelector('.qt').textContent = text;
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
    if (SURVIVAL) return;
    for (const n of this.npcs) {
      let best = null, bd = 10; for (const p of players) { const d = Math.hypot(p.pos.x - n.x, p.pos.z - n.z); if (d < bd) { bd = d; best = p; } }
      if (best) n.root.rotation.y = Math.atan2(-(best.pos.x - n.x), -(best.pos.z - n.z));
      n.phase += dt; pose(n.root, n.phase, 0, 0); n.root.position.y = CITY_H + Math.sin(n.phase * 1.7) * 0.02;
    }
    // The marker over his head: ! to take a quest, ? to hand one in, nothing while you're out on one.
    const ph = this.state.phase, sym = ph === 'offer' || ph === 'final-offer' ? '!' : ph === 'got' || ph === 'final-got' ? '?' : '';
    if (sym !== this.markSym) {
      this.markSym = sym; this.mark.visible = !!sym;
      const g = this.markCv.getContext('2d'); g.clearRect(0, 0, 128, 128);
      g.font = '900 110px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.lineWidth = 10; g.strokeStyle = '#3a2408'; g.strokeText(sym, 64, 68); g.fillStyle = '#ffcf4a'; g.fillText(sym, 64, 68);
      this.markTex.needsUpdate = true;
    }
    if (this.mark.visible) this.mark.position.y = CITY_H + 3.4 + Math.sin(performance.now() / 300) * 0.15;
    this.objT -= dt; if (this.objT > 0 || !players[0]) return; this.objT = 0.3;
    const p = players[0], s = this.state, n0 = this.npcs[0], k = `${Math.min(s.step + 1, this.steps.length)}/${this.steps.length}`;
    let text = null;
    if (s.phase === 'go') { const t = this.steps[s.step]; text = `⚔ ${k} ${t.item}: ${t.place}, ${this.where(t, p)}`; }
    else if (s.phase === 'got') text = `↩ ${k} Take ${this.steps[s.step].item} to Thrain in the White City, ${this.where(n0, p)}`;
    else if (s.phase === 'final-go') { const g = sealedGate(this.seed); if (g) text = `⚔ The Mountain King: the Skyforge, ${this.where({ x: g.inside[0], z: g.inside[2] }, p)}`; }
    else if (s.phase === 'final-got') text = `↩ Take the Skyforge Hammer to Thrain, ${this.where(n0, p)}`;
    else if (s.phase === 'offer' || s.phase === 'final-offer') text = `! Thrain has a quest for you: the White City plaza, ${this.where(n0, p)}`;
    this.obj.hidden = true; void text; // (no objective line: the green compass marker shows where to go)
  }
}
