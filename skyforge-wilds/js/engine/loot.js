// Loot: weapons, armour and charms in four rarities (Common, Rare, Epic, Legendary). Each rolls its own power for
// how far out it was found, and Rare and up carry special effects (fire, frost, life-steal, lightning, crits, thorns,
// mending, vigour, speed, luck). Drops glow with a beam in their rarity's colour and are picked up by walking over
// them. The gear screen (I, or Gear on the pause screen) equips them; salvaging what you don't want gives scrap, and at
// Brenna's forge in the White City scrap upgrades an item's rarity or rerolls it. Saved in the browser.
import * as THREE from 'three';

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
// Scrap from salvaging (by rarity), and what the forge charges: upgrading from each rarity, rerolling at each rarity.
const SALVAGE = [1, 4, 12, 30], UPGRADE = [8, 25, 70], REFORGE = [3, 8, 20, 45];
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
    this.bag = (s && s.bag) || []; this.scrap = (s && s.scrap) || 0; this.atForge = false; this.eq = (s && s.eq) || { weapon: null, armour: null, charm: null };
    this.drops = []; this.panel = null; this.sel = 0; this._stats = null;
    this.itemGeo = { weapon: new THREE.BoxGeometry(0.14, 0.9, 0.14), armour: new THREE.BoxGeometry(0.55, 0.6, 0.3), charm: new THREE.OctahedronGeometry(0.28) };
    this.beamGeo = new THREE.CylinderGeometry(0.12, 0.3, 7, 8, 1, true); this.beamGeo.translate(0, 3.5, 0);
  }
  save() { this._stats = null; try { localStorage.setItem(SAVE, JSON.stringify({ bag: this.bag, eq: this.eq, scrap: this.scrap })); } catch (e) { /* ignore */ } }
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

  // --- The gear screen ---
  get isOpen() { return !!this.panel && this.panel.style.display !== 'none'; }
  close() { if (this.panel && this.panel.style.display !== 'none') { this.panel.style.display = 'none'; if (this.hooks.closed) this.hooks.closed(); } }
  rows() { return [...['weapon', 'armour', 'charm'].map(s => ({ it: this.eq[s], slot: s, worn: true })), ...this.bag.map(it => ({ it, slot: it.slot, worn: false }))]; }
  move(d) { const n = this.rows().length; this.sel = (this.sel + d + n) % n; this.render(); }
  // Put on the selected bag item (what you wore goes into the bag), or take off a worn one.
  use(i = this.sel) {
    const r = this.rows()[i]; if (!r || !r.it) return;
    if (r.worn) { if (this.bag.length >= 24) return; this.bag.push(r.it); this.eq[r.slot] = null; }
    else { const old = this.eq[r.slot]; this.bag.splice(this.bag.indexOf(r.it), 1); if (old) this.bag.push(old); this.eq[r.slot] = r.it; }
    this.save(); this.hooks.sfx('click'); this.render();
  }
  // The forge: a better rarity (a fresh roll, one more effect) or a reroll of the same rarity, paid in scrap.
  forge(i, up) {
    const r = this.rows()[i], it = r && r.it; if (!it || !this.atForge) return;
    if (up && it.rarity >= 3) return;
    const cost = up ? UPGRADE[it.rarity] : REFORGE[it.rarity];
    if (this.scrap < cost) { this.hooks.toast(`Not enough scrap (${this.scrap} of ${cost}): salvage loot you don't need`); return; }
    this.scrap -= cost;
    const n = makeItem(it.slot, it.rarity + (up ? 1 : 0), Math.max(0, Math.min(1, (it.lvl - 1) / 29)), it.b);
    if (r.worn) this.eq[r.slot] = n; else this.bag[this.bag.indexOf(it)] = n;
    this.save(); this.hooks.sfx(up ? 'big' : 'break'); this.hooks.toast(`${up ? 'Upgraded' : 'Reforged'}: ${n.name} (${RARITY[n.rarity].name})`); this.render();
  }
  // Salvage (anywhere): the item breaks down into scrap for the forge.
  toss(i = this.sel) { const r = this.rows()[i]; if (!r || !r.it || r.worn) return; this.bag.splice(this.bag.indexOf(r.it), 1); this.scrap += SALVAGE[r.it.rarity]; this.save(); this.hooks.sfx('tap'); this.sel = Math.min(this.sel, this.rows().length - 1); this.render(); }
  open() {
    if (!this.panel) {
      const el = this.panel = document.createElement('div');
      el.style.cssText = 'position:fixed;inset:0;z-index:60;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,.55)';
      for (const ev of ['mousedown', 'touchstart', 'touchmove', 'touchend', 'wheel', 'click']) el.addEventListener(ev, e => { e.stopPropagation(); if (ev === 'click' && e.target === el) this.close(); }, { passive: true });
      el.addEventListener('click', e => {
        const b = e.target.closest('button'); if (!b) return;
        if (b.dataset.a === 'close') this.close(); else if (b.dataset.a === 'use') this.use(+b.dataset.i); else if (b.dataset.a === 'toss') this.toss(+b.dataset.i); else if (b.dataset.a === 'up') this.forge(+b.dataset.i, true); else if (b.dataset.a === 'ref') this.forge(+b.dataset.i, false);
      });
      document.body.appendChild(el);
    }
    this.sel = Math.min(this.sel, this.rows().length - 1); this.render(); this.panel.style.display = 'flex';
  }
  render() {
    if (!this.panel) return;
    const label = { weapon: 'Weapon', armour: 'Armour', charm: 'Charm' };
    const row = (r, i) => {
      const it = r.it, on = i === this.sel ? 'outline:2px solid #ffcf4a;' : '';
      if (!it) return `<div style="${on}padding:8px 10px;margin:5px 0;border-radius:10px;background:#2a231b;opacity:.6">${label[r.slot]}: <i>nothing</i></div>`;
      const R = RARITY[it.rarity], cmp = r.worn ? '' : (() => { const a = score(it), b = score(this.eq[it.slot]); return a > b ? '<b style="color:#7be06a"> ▲ better</b>' : a < b ? '<span style="color:#ff8a7a"> ▼ worse</span>' : ''; })();
      const fx = it.fx.map(f => `<div style="font-size:12px;color:${R.col}">✦ ${fxText(f)}</div>`).join('');
      const btn = (a, t) => `<button type="button" data-a="${a}" data-i="${i}" style="padding:7px 12px;border:0;border-radius:9px;background:${a === 'toss' ? '#4a3a30' : '#ffcf4a'};color:${a === 'toss' ? '#f6eedd' : '#2a1e0c'};font:700 13px system-ui">${t}</button>`;
      return `<div style="${on}display:flex;gap:10px;align-items:center;padding:8px 10px;margin:5px 0;border-radius:10px;background:#2a231b;border-left:4px solid ${R.col}">
        <div style="flex:1;min-width:0"><div style="font-weight:800;color:${R.col}">${it.name}${cmp}</div>
        <div style="font-size:12px;opacity:.8">${r.worn ? 'Wearing · ' : ''}${R.name} ${label[it.slot].toLowerCase()} · level ${it.lvl} · ${statText(it)}</div>${fx}</div>
        <div style="display:flex;flex-wrap:wrap;gap:6px;justify-content:flex-end;max-width:210px">${r.worn ? btn('use', 'Take off') : btn('use', 'Equip') + btn('toss', `Salvage +${SALVAGE[it.rarity]}`)}${this.atForge ? (it.rarity < 3 ? btn('up', `Upgrade ${UPGRADE[it.rarity]}⚒`) : '') + btn('ref', `Reforge ${REFORGE[it.rarity]}⚒`) : ''}</div></div>`;
    };
    const rows = this.rows();
    this.panel.innerHTML = `<div style="width:min(560px,94vw);max-height:86vh;overflow:auto;-webkit-overflow-scrolling:touch;overscroll-behavior:contain;padding:0 16px 14px;border-radius:14px;background:#1c1712;color:#f6eedd;font:14px/1.35 system-ui">
      <div style="position:sticky;top:0;z-index:1;background:#1c1712;padding:14px 0 6px;display:flex;align-items:center;gap:10px"><b style="font-size:18px;flex:1">${this.atForge ? '⚒ Brenna\'s Forge' : 'Gear'}</b><span style="font-size:12px;opacity:.85">⚒ ${this.scrap} scrap · Bag ${this.bag.length}/24</span><button type="button" data-a="close" aria-label="Close" style="width:40px;height:40px;border:0;border-radius:10px;background:#ffcf4a;color:#2a1e0c;font:800 20px system-ui">✕</button></div>
      ${rows.slice(0, 3).map(row).join('')}
      <div style="margin:12px 0 2px;font-size:12px;opacity:.7">Bag ${this.bag.length ? '' : '(empty: loot drops from foes, bosses and chests)'}</div>
      ${rows.slice(3).map((r, k) => row(r, k + 3)).join('')}
      <div style="font-size:11px;opacity:.55;margin-top:8px">${this.atForge ? 'Upgrade: one rarity better, rolled fresh. Reforge: the same rarity, rolled again. ' : 'Upgrade and reforge your gear at Brenna\'s forge in the White City. '}Controller: ↑ ↓ choose · A equip · X salvage${this.atForge ? ' · LB upgrade · RB reforge' : ''} · B close</div></div>`;
  }
}
