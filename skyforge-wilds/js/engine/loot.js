// Loot: weapons, armour and charms in four rarities (Common, Rare, Epic, Legendary). Each rolls its own power for
// how far out it was found, and Rare and up carry special effects (fire, frost, life-steal, lightning, crits, thorns,
// mending, vigour, speed, luck). Drops glow with a beam in their rarity's colour and are picked up by walking over
// them. The equipment screen (I, View, or Gear on the pause screen) equips them. Saved in the browser.
import * as THREE from 'three';
import { makeBody } from './creatures.js';

export const RARITY = [
  { name: 'Common', col: '#e4e4e4', hex: 0xe4e4e4, mult: 1, fx: 0 },
  { name: 'Rare', col: '#4aa8ff', hex: 0x4aa8ff, mult: 1.2, fx: 1 },
  { name: 'Epic', col: '#c47aff', hex: 0xb060ff, mult: 1.45, fx: 2 },
  { name: 'Legendary', col: '#ffa23a', hex: 0xff9a2a, mult: 1.8, fx: 3 },
];
const BASES = {
  weapon: [
    { b: 'sword', name: 'Sword', dmg: 16, speed: 1.0 },
    { b: 'axe', name: 'Axe', dmg: 22, speed: 0.8 },
    { b: 'dagger', name: 'Dagger', dmg: 10, speed: 1.55 },
    { b: 'hammer', name: 'Warhammer', dmg: 30, speed: 0.62, stagger: true },
    { b: 'spear', name: 'Spear', dmg: 15, speed: 1.05, reach: 1.2 },
  ],
  armour: [
    { b: 'leather', name: 'Leather Armour', armor: 0.12, move: 0.05 },
    { b: 'chain', name: 'Chainmail', armor: 0.22 },
    { b: 'plate', name: 'Plate Armour', armor: 0.32, move: -0.06 },
  ],
  charm: [{ b: 'ring', name: 'Ring' }, { b: 'amulet', name: 'Amulet' }, { b: 'talisman', name: 'Talisman' }],
};
// [key, prefix, suffix, what it does]
const FX = {
  weapon: [['fire', 'Blazing', 'of Embers', 'sets foes alight'], ['frost', 'Frozen', 'of Frost', 'slows foes'], ['leech', 'Vampiric', 'of the Leech', 'heals you as it hits'],
    ['shock', 'Thundering', 'of Storms', 'lightning jumps to nearby foes'], ['crit', 'Keen', 'of Precision', 'chance of a critical hit']],
  armour: [['thorns', 'Spiked', 'of Thorns', 'hurts whoever hits you'], ['regen', 'Mending', 'of Mending', 'heal faster'], ['vigor', 'Stalwart', 'of the Bear', 'more health'],
    ['swift', 'Fleet', 'of the Wind', 'move faster'], ['luck', 'Lucky', 'of Fortune', 'better loot']],
};
FX.charm = [...FX.armour, ['crit', 'Keen', 'of Precision', 'chance of a critical hit']];
const FXV = { fire: t => 5 + 14 * t, frost: () => 0.45, leech: () => 0.08, shock: () => 0.45, crit: () => 0.15, thorns: () => 0.35, regen: () => 0.6, vigor: t => 20 + 50 * t, swift: () => 0.1, luck: () => 0.3 };
const LEGEND = ['Emberfang', 'Frostbite', 'Stormcaller', 'Kingslayer', 'Dawnbreaker', 'Mountainheart', 'Wyrmscale', 'Oathkeeper', 'Nightglass', 'Skyforge Ember', 'Thrain\'s Pride', 'Gravewarden'];
const SAVE = 'skyforge.wilds.loot.v1';
const pick = a => a[Math.floor(Math.random() * a.length)];

// A new item for this slot, rarity (0-3) and level of danger t (0 near the city .. 1 far out).
export function makeItem(slot, rarity, t, b = null, name = null) {
  const base = b ? BASES[slot].find(x => x.b === b) : pick(BASES[slot]), R = RARITY[rarity];
  const it = { uid: Date.now().toString(36) + Math.random().toString(36).slice(2, 7), slot, b: base.b, rarity, lvl: Math.round(1 + t * 29), fx: [] };
  if (slot === 'weapon') { it.dmg = Math.round(base.dmg * (1 + 1.6 * t) * R.mult); it.speed = base.speed; if (base.reach) it.reach = base.reach; if (base.stagger) it.stagger = true; }
  if (slot === 'armour') { it.armor = +Math.min(0.55, base.armor * (1 + 0.5 * t) * (0.85 + 0.15 * R.mult)).toFixed(3); if (base.move) it.move = base.move; }
  if (slot === 'charm') it.hp = Math.round((10 + 40 * t) * R.mult);
  const pool = [...FX[slot]];
  for (let k = 0; k < R.fx && pool.length; k++) { const f = pool.splice(Math.floor(Math.random() * pool.length), 1)[0]; it.fx.push({ k: f[0], v: +FXV[f[0]](t).toFixed(3) }); }
  const f0 = it.fx[0] && FX[slot].find(f => f[0] === it.fx[0].k), f1 = it.fx[1] && FX[slot].find(f => f[0] === it.fx[1].k);
  it.name = name || (rarity === 3 ? `${pick(LEGEND)}, ${base.name}` : `${f0 ? f0[1] + ' ' : ''}${base.name}${f1 ? ' ' + f1[2] : ''}`);
  return it;
}
// One line saying what an effect does, with its number.
function fxText(f) {
  const d = [...FX.weapon, ...FX.armour].find(x => x[0] === f.k);
  const n = { fire: `${Math.round(f.v)} burn/s`, frost: '−45% speed', leech: '8% of damage', shock: '45% damage', crit: '15% for ×2', thorns: '35% back', regen: '+60%', vigor: `+${Math.round(f.v)} health`, swift: '+10%', luck: '+30%' }[f.k];
  return `${d ? d[3] : f.k} (${n})`;
}
const score = it => !it ? 0 : it.slot === 'weapon' ? it.dmg * it.speed * (1 + 0.15 * it.fx.length) : it.slot === 'armour' ? it.armor * 100 + 6 * it.fx.length : it.hp + 12 * it.fx.length;
function statText(it) {
  if (it.slot === 'weapon') return `${it.dmg} damage · ${it.speed >= 1.3 ? 'fast' : it.speed <= 0.7 ? 'slow' : 'steady'}${it.reach ? ' · long reach' : ''}${it.stagger ? ' · staggers' : ''}`;
  if (it.slot === 'armour') return `${Math.round(it.armor * 100)}% less harm${it.move ? (it.move > 0 ? ' · lighter' : ' · heavier') : ''}`;
  return `+${it.hp} health`;
}

export class Loot {
  constructor(scene, hooks) {
    Object.assign(this, { scene, hooks });
    let s = null; try { s = JSON.parse(localStorage.getItem(SAVE)); } catch (e) { /* ignore */ }
    this.bag = (s && s.bag) || []; this.eq = (s && s.eq) || { weapon: null, armour: null, charm: null };
    this.drops = []; this.panel = null; this.sel = 0; this._stats = null;
    this.itemGeo = { weapon: new THREE.BoxGeometry(0.14, 0.9, 0.14), armour: new THREE.BoxGeometry(0.55, 0.6, 0.3), charm: new THREE.OctahedronGeometry(0.28) };
    this.beamGeo = new THREE.CylinderGeometry(0.12, 0.3, 7, 8, 1, true); this.beamGeo.translate(0, 3.5, 0);
  }
  save() { this._stats = null; try { localStorage.setItem(SAVE, JSON.stringify({ bag: this.bag, eq: this.eq })); } catch (e) { /* ignore */ } }
  // Everything your gear adds up to (cached until it changes).
  stats() {
    if (this._stats) return this._stats;
    const w = this.eq.weapon, a = this.eq.armour, c = this.eq.charm, fx = {};
    for (const it of [w, a, c]) if (it) for (const f of it.fx) fx[f.k] = (fx[f.k] || 0) + f.v;
    return (this._stats = { dmg: w ? w.dmg : 12, speed: w ? w.speed : 1, reach: (w && w.reach) || 0, stagger: !!(w && w.stagger),
      armor: a ? a.armor : 0, move: (a && a.move) || 0, hp: (c ? c.hp : 0) + (fx.vigor || 0), fx });
  }
  // Into the bag (or straight on, if that slot is empty). False if the bag is full.
  take(it, quiet) {
    if (!this.eq[it.slot]) { this.eq[it.slot] = it; this.save(); if (!quiet) this.hooks.toast(`Equipped ${it.name} (${RARITY[it.rarity].name})`); return true; }
    if (this.bag.length >= 24) { if (!quiet) this.hooks.toast('Your bag is full: drop something on the Gear screen (I)'); return false; }
    this.bag.push(it); this.save();
    if (!quiet) this.hooks.toast(`${RARITY[it.rarity].name}: ${it.name}${score(it) > score(this.eq[it.slot]) ? ' · better than yours! (I to equip)' : ''}`);
    return true;
  }
  // A drop in the world: the item spins over the ground in a beam of its rarity's colour.
  drop(it, x, y, z) {
    const R = RARITY[it.rarity], g = new THREE.Group();
    const m = new THREE.Mesh(this.itemGeo[it.slot], new THREE.MeshBasicMaterial({ color: R.hex })); m.position.y = 0.8; g.add(m);
    const beam = new THREE.Mesh(this.beamGeo, new THREE.MeshBasicMaterial({ color: R.hex, transparent: true, opacity: it.rarity ? 0.45 : 0.2, depthWrite: false, blending: THREE.AdditiveBlending }));
    g.add(beam); g.position.set(x, y, z); this.scene.add(g);
    this.drops.push({ it, g, m, t: 0, y });
    if (it.rarity >= 2) this.hooks.sfx('big');
  }
  update(dt, players) {
    this.drops = this.drops.filter(d => {
      d.t += dt; d.m.rotation.y += dt * 2; d.m.position.y = 0.8 + Math.sin(d.t * 3) * 0.1;
      const p = d.t > 0.6 && players.find(q => q.hp > 0 && Math.hypot(q.pos.x - d.g.position.x, q.pos.z - d.g.position.z) < 1.6 && Math.abs(q.pos.y - d.y) < 3);
      const gone = (p && this.take(d.it)) || d.t > 300;
      if (p && gone) this.hooks.sfx(d.it.rarity >= 2 ? 'big' : 'coin');
      if (gone) { this.scene.remove(d.g); d.g.children.forEach(o => o.material.dispose()); return false; }
      return true;
    });
  }

  // --- The equipment screen (Elden Ring style) -----------------------------------------------------------------
  // Left: your character in 3D, wearing what you've equipped, and what it all adds up to. Right: the three slots
  // (LB / RB, ← →, or tap), the items that fit the chosen slot (↑ ↓; A, Enter or a tap equips at once), and a card
  // comparing the highlighted item with what you wear: before → after, better in green, worse in red.
  get isOpen() { return !!this.panel && this.panel.style.display !== 'none'; }
  close() { if (this.panel && this.panel.style.display !== 'none') { this.panel.style.display = 'none'; this.spin = false; if (this.hooks.closed) this.hooks.closed(); } }
  items(slot = this.slot) { return [...(this.eq[slot] ? [this.eq[slot]] : []), ...this.bag.filter(it => it.slot === slot)]; }
  cur() { return this.items()[this.sel]; }
  move(d) { const n = this.items().length; if (n) this.sel = (this.sel + d + n) % n; this.render(); }
  tab(d) { const S = ['weapon', 'armour', 'charm']; this.slot = S[(S.indexOf(this.slot) + d + 3) % 3]; this.sel = 0; this.render(); }
  // Equip the item: what you wore in that slot goes back into the bag.
  use(it = this.cur()) {
    if (!it) return;
    if (this.eq[it.slot] === it) return; // (already on: pick another to swap it out)
    { const old = this.eq[it.slot]; this.bag.splice(this.bag.indexOf(it), 1); if (old) this.bag.push(old); this.eq[it.slot] = it; }
    this.save(); this.hooks.sfx('click'); this.sel = Math.max(0, this.items().indexOf(it)); this.render();
  }
  // Drop an item you don't want (it's gone).
  toss(it = this.cur()) {
    if (!it || this.eq[it.slot] === it) return;
    this.bag.splice(this.bag.indexOf(it), 1); this.save(); this.hooks.sfx('tap');
    this.sel = Math.min(this.sel, Math.max(0, this.items().length - 1)); this.render();
  }
  open() {
    if (!this.panel) {
      const el = this.panel = document.createElement('div');
      el.style.cssText = 'position:fixed;inset:0;z-index:60;display:flex;background:#1c1712';
      for (const ev of ['mousedown', 'touchstart', 'touchmove', 'touchend', 'wheel', 'click']) el.addEventListener(ev, e => { e.stopPropagation(); if (ev === 'click' && e.target === el) this.close(); }, { passive: true });
      el.addEventListener('click', e => {
        const b = e.target.closest('[data-a]'); if (!b) return;
        const a = b.dataset.a, it = this.items()[+b.dataset.i];
        if (a === 'close') this.close(); else if (a === 'slot') { this.slot = b.dataset.s; this.sel = 0; this.render(); }
        else if (a === 'pick') { this.sel = +b.dataset.i; if (this.eq[it.slot] !== it) this.use(it); else this.render(); }
        else if (a === 'use') this.use(it); else if (a === 'toss') this.toss(it);
      });
      document.body.appendChild(el);
    }
    this.slot = this.slot || 'weapon'; this.sel = 0; this.render(); this.panel.style.display = 'flex';
    this.spin = true; this.animate();
  }
  // The little 3D character, dressed in what you wear, turning slowly.
  figure() {
    if (!this.r3) {
      const r = this.r3 = new THREE.WebGPURenderer({ antialias: true, alpha: true, forceWebGL: !!globalThis.SKYFORGE_FORCE_WEBGL }); r.setPixelRatio(Math.min(2, devicePixelRatio || 1));
      this.r3ok = false; r.init().then(() => { this.r3ok = true; if (this.hero) r.render(this.sc3, this.cam3); });
      r.outputColorSpace = THREE.SRGBColorSpace;
      const sc = this.sc3 = new THREE.Scene(); sc.add(new THREE.HemisphereLight(0xfff4e0, 0x3a3024, 2.2)); const d = new THREE.DirectionalLight(0xffffff, 1.6); d.position.set(1, 2, 2); sc.add(d);
      this.cam3 = new THREE.PerspectiveCamera(30, 0.75, 0.1, 30); this.cam3.position.set(0, 1.1, 6.0); this.cam3.lookAt(0, 0.98, 0);
    }
    const key = ['weapon', 'armour', 'charm'].map(s => (this.eq[s] ? this.eq[s].uid : '-')).join('|');
    if (key === this.figKey) return; this.figKey = key;
    if (this.hero) this.sc3.remove(this.hero);
    const A = this.eq.armour, W = this.eq.weapon, C = this.eq.charm;
    const cloth = !A ? 0x6a5a48 : A.b === 'leather' ? 0x7a5232 : A.b === 'chain' ? 0x8a9098 : 0xc8ccd4;
    const h = this.hero = makeBody({ skin: 0xe0b090, cloth, hair: 0x5a3a20, human: true, size: 1 });
    const { AR, AL, mats } = h.userData, glow = c => new THREE.MeshBasicMaterial({ color: c }), lam = c => new THREE.MeshLambertMaterial({ color: c });
    const box = (g, w, ht, dd, m, x, y, z) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, ht, dd), m); o.position.set(x, y, z); g.add(o); return o; };
    if (A && A.rarity) mats[1].emissive.setHex(RARITY[A.rarity].hex).multiplyScalar(0.12);
    if (A && A.b === 'plate') for (const arm of [AL, AR]) box(arm, 0.34, 0.16, 0.34, lam(0xd8dce4), 0, 0.02, 0);
    if (A && A.b === 'chain') box(h.children[0], 0.7, 0.12, 0.42, lam(0x6a7078), 0, 0.82, 0);
    if (W) {
      const hand = new THREE.Group(); hand.position.set(0, -0.68, -0.06); AR.add(hand);
      const metal = W.rarity ? lam(RARITY[W.rarity].hex) : lam(0xb8bcc4), wood = lam(0x6b4a2b);
      if (W.b === 'sword') { box(hand, 0.07, 0.07, 1.0, metal, 0, 0, -0.5); box(hand, 0.3, 0.06, 0.06, wood, 0, 0, -0.02); }
      if (W.b === 'dagger') box(hand, 0.06, 0.06, 0.5, metal, 0, 0, -0.25);
      if (W.b === 'axe') { box(hand, 0.08, 0.08, 1.1, wood, 0, 0, -0.42); box(hand, 0.08, 0.42, 0.32, metal, 0, 0.12, -0.88); }
      if (W.b === 'hammer') { box(hand, 0.09, 0.09, 1.1, wood, 0, 0, -0.42); box(hand, 0.32, 0.32, 0.5, metal, 0, 0, -0.95); }
      if (W.b === 'spear') { box(hand, 0.06, 0.06, 1.9, wood, 0, 0, -0.6); box(hand, 0.1, 0.1, 0.35, metal, 0, 0, -1.6); }
      AR.rotation.x = -0.5;
    }
    if (C) { const o = new THREE.Mesh(new THREE.OctahedronGeometry(0.1), glow(RARITY[C.rarity].hex)); o.position.set(0, 1.45, -0.21); h.children[0].add(o); }
    this.sc3.add(h);
  }
  animate() {
    if (!this.spin || !this.hero) return;
    this.hero.rotation.y += 0.012; if (this.r3ok) this.r3.render(this.sc3, this.cam3);
    requestAnimationFrame(() => this.animate());
  }
  render() {
    if (!this.panel) return;
    const label = { weapon: 'Weapon', armour: 'Armour', charm: 'Charm' }, icon = { sword: 'S', axe: 'X', dagger: 'K', hammer: 'H', spear: 'T', leather: 'C', chain: 'A', plate: 'D', ring: 'R', amulet: 'A', talisman: 'O' };
    const list = this.items(); this.sel = Math.max(0, Math.min(this.sel, list.length - 1));
    const S = this.stats(), sum = this.hooks.summary ? this.hooks.summary() : {}, it = list[this.sel], worn = this.eq[this.slot];
    // Before → after for the highlighted item (against what you wear in that slot).
    const diff = (name, a, b, fmt = v => Math.round(v)) => { const d = b - a, col = d > 0.0001 ? '#7be06a' : d < -0.0001 ? '#ff8a7a' : '#d8cdb8';
      return `<div style="display:flex;justify-content:space-between"><span>${name}</span><span>${fmt(a)} → <b style="color:${col}">${fmt(b)}</b></span></div>`; };
    let card = '<div style="opacity:.6;font-size:13px">Nothing here yet: loot drops from foes, bosses and chests.</div>';
    if (it) {
      const R = RARITY[it.rarity], same = it === worn, fx = it.fx.map(f => `<div style="color:${R.col};font-size:12px">* ${fxText(f)}</div>`).join('');
      let rows = '';
      if (it.slot === 'weapon') rows = diff('Damage', worn ? worn.dmg : 12, it.dmg) + diff('Speed', worn ? worn.speed : 1, it.speed, v => v.toFixed(2));
      if (it.slot === 'armour') rows = diff('Harm taken off', worn ? worn.armor * 100 : 0, it.armor * 100, v => Math.round(v) + '%');
      if (it.slot === 'charm') rows = diff('Health', worn ? worn.hp : 0, it.hp);
      const btn = (a, t, dark) => `<button type="button" data-a="${a}" data-i="${this.sel}" style="padding:8px 12px;border:0;border-radius:9px;background:${dark ? '#4a3a30' : '#ffcf4a'};color:${dark ? '#f6eedd' : '#2a1e0c'};font:700 13px system-ui">${t}</button>`;
      card = `<div style="font-weight:800;color:${R.col};font-size:15px">${it.name}</div><div style="font-size:12px;opacity:.75;margin-bottom:6px">${R.name} ${label[it.slot].toLowerCase()} · level ${it.lvl}${same ? ' · equipped' : ''}</div>
        <div style="font-size:13px">${rows}</div>${fx}
        <div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:10px">${same ? '<span style="font-size:12px;opacity:.7">Equipped · choose another to swap it</span>' : btn('use', 'Equip') + btn('toss', 'Drop', true)}</div>`;
    }
    const tabs = ['weapon', 'armour', 'charm'].map(s => { const e = this.eq[s], on = s === this.slot;
      return `<button type="button" data-a="slot" data-s="${s}" style="flex:1;min-width:0;padding:8px 6px;border-radius:10px;border:2px solid ${on ? '#ffcf4a' : 'transparent'};background:${on ? '#3a2e22' : '#2a231b'};color:#f6eedd;font:700 13px system-ui;text-align:left">
        <div style="opacity:.7;font-size:11px">${label[s]}</div><div style="color:${e ? RARITY[e.rarity].col : '#8a8070'};white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${e ? icon[e.b] + ' ' + e.name : 'nothing'}</div></button>`; }).join('');
    const rowsHtml = list.map((x, i) => { const R = RARITY[x.rarity], on = i === this.sel, isW = x === worn;
      return `<div data-a="pick" data-i="${i}" style="display:flex;gap:10px;align-items:center;padding:7px 9px;margin:4px 0;border-radius:9px;cursor:pointer;background:${on ? '#3a2e22' : '#241d16'};border:2px solid ${on ? '#ffcf4a' : 'transparent'};border-left:4px solid ${R.col}">
        <span style="font-size:20px">${icon[x.b] || '•'}</span><div style="flex:1;min-width:0"><div style="font-weight:700;color:${R.col};white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${x.name}</div>
        <div style="font-size:11px;opacity:.7">${statText(x)}${x.fx.length ? ' · ' + x.fx.length + ' effect' + (x.fx.length > 1 ? 's' : '') : ''}</div></div>${isW ? '<span style="font-size:11px;color:#ffcf4a">EQUIPPED</span>' : ''}</div>`; }).join('');
    const fxAll = Object.entries(S.fx).map(([k, v]) => fxText({ k, v })).join(' · ');
    this.panel.innerHTML = `<div style="position:fixed;inset:0;overflow:auto;-webkit-overflow-scrolling:touch;overscroll-behavior:contain;padding:max(14px, env(safe-area-inset-top)) max(16px, env(safe-area-inset-right)) max(14px, env(safe-area-inset-bottom)) max(16px, env(safe-area-inset-left));background:#1c1712;color:#f6eedd;font:14px/1.35 system-ui"><div style="max-width:1100px;margin:0 auto">
      <div style="display:flex;align-items:center;gap:10px;margin-bottom:8px"><b style="font-size:18px;flex:1">Equipment</b><span style="font-size:12px;opacity:.85">Bag ${this.bag.length}/24</span><button type="button" data-a="close" aria-label="Close" style="width:40px;height:40px;border:0;border-radius:10px;background:#ffcf4a;color:#2a1e0c;font:800 20px system-ui">X</button></div>
      <div style="display:flex;flex-wrap:wrap;gap:14px">
        <div style="flex:1 1 230px;min-width:0;background:#241d16;border-radius:12px;padding:10px">
          <div style="font-size:12px;opacity:.7">CHARACTER</div>
          <div class="fig" style="display:flex;justify-content:center"></div>
          <div style="font-size:13px;display:grid;grid-template-columns:1fr auto;gap:2px 10px">
            <span>Damage</span><b>${Math.round(S.dmg * (1 + (sum.blade || 0)))}</b><span>Attack speed</span><b>${S.speed.toFixed(2)}</b>
            <span>Harm taken off</span><b>${Math.round(S.armor * 100)}%</b><span>Health</span><b>${Math.round(sum.hp || 0)}</b></div>
          ${fxAll ? `<div style="font-size:11px;opacity:.85;margin-top:6px;color:#ffcf4a">* ${fxAll}</div>` : ''}
        </div>
        <div style="flex:2 1 320px;min-width:0">
          <div style="display:flex;gap:6px">${tabs}</div>
          <div style="max-height:48vh;overflow:auto;margin-top:6px">${rowsHtml || `<div style="opacity:.6;padding:8px">No ${label[this.slot].toLowerCase()} yet.</div>`}</div>
          <div style="margin-top:8px;padding:10px;border-radius:12px;background:#241d16">${card}</div>
        </div>
      </div>
      <div style="font-size:11px;opacity:.55;margin-top:8px">Tap or click an item to equip it. Controller: LB / RB slot · ↑ ↓ choose · A equip · X drop · B close. Keyboard: ← → slot · ↑ ↓ · Enter · X drop · Esc</div></div></div>`;
    // the 3D character
    this.figure();
    const holder = this.panel.querySelector('.fig'), small = innerWidth < 640, w = small ? 150 : 260, hh = small ? 190 : 340;
    this.r3.setSize(w, hh); this.cam3.aspect = w / hh; this.cam3.updateProjectionMatrix(); holder.appendChild(this.r3.domElement);
    if (this.hero && this.r3ok) this.r3.render(this.sc3, this.cam3);
    const on = this.panel.querySelector(`[data-a="pick"][data-i="${this.sel}"]`); if (on && on.scrollIntoView) on.scrollIntoView({ block: 'nearest' });
  }
}
