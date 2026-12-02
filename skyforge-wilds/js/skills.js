// Skills that grow by doing (Oblivion style): each goes from 1 to 100 as you do the thing it's about, and makes you
// better at it. Every 10 skill-ups raise your character level (a little more health). Saved in the browser.
import { siteOf, mountSites, trailsFor } from './gen/terrain.js';
import { mountName } from './gen/mountain.js';
import { placeName } from './gen/util.js';

export const SKILLS = [
  ['mining', 'Mining', 'breaking blocks', 'mine faster'],
  ['building', 'Building', 'placing blocks', '(more to come)'],
  ['acrobatics', 'Acrobatics', 'jumping, landing from heights', 'jump higher'],
  ['gliding', 'Gliding', 'gliding through the air (hold jump while falling)', 'glide faster, and farther before you sink'],
  ['athletics', 'Athletics', 'running', 'run faster'],
  ['mountaineering', 'Mountaineering', 'climbing on foot', 'climb faster uphill'],
  ['swimming', 'Swimming', 'swimming', 'swim faster'],
  ['riding', 'Riding', 'riding and fighting from your dinosaur', 'faster dinosaurs, harder bites, tougher hides'],
  ['blade', 'Blade', 'sword hits', 'harder, faster sword blows'],
  ['marksman', 'Marksman', 'arrow hits', 'arrows hit harder and fly faster'],
  ['armour', 'Armour', 'taking hits', 'take less harm'],
  ['vitality', 'Vitality', 'healing from wounds', 'more health, faster healing'],
  ['stealth', 'Stealth', 'sneaking near foes unseen (hold C / Ctrl / Shift, R3, or SNEAK)', 'foes notice you later'],
  ['exploration', 'Exploration', 'discovering places', 'counts toward your level'],
  ['treasure', 'Treasure Hunting', 'opening chests', 'chests heal you more'],
];
const NAME = Object.fromEntries(SKILLS.map(([id, n]) => [id, n]));
const SAVE = 'skyforge.wilds.skills.v1';

export class Skills {
  constructor({ seed, toast, sfx }) {
    Object.assign(this, { seed, toast, sfx });
    let s = null; try { s = JSON.parse(localStorage.getItem(SAVE)); } catch (e) { /* ignore */ }
    this.s = { lv: {}, xp: {}, seen: [], ...(s || {}) };
    this.seen = new Set(this.s.seen);
    this.saveT = 0; this.panel = null; this.places = null; this.exT = 0;
  }
  lv(id) { return this.s.lv[id] || 1; }
  f(id) { return (this.lv(id) - 1) / 99; } // 0 at level 1 .. 1 at level 100
  need(l) { return Math.round(8 + l * 2.2); }
  get ups() { let n = 0; for (const [id] of SKILLS) n += this.lv(id) - 1; return n; }
  get level() { return 1 + Math.floor(this.ups / 10); }
  maxHp() { return 100 + Math.round(this.f('vitality') * 80) + (this.level - 1) * 2; }
  add(id, amount) {
    if (!(amount > 0)) return;
    let l = this.lv(id); if (l >= 100) return;
    let xp = (this.s.xp[id] || 0) + amount;
    const before = this.level;
    while (l < 100 && xp >= this.need(l)) { xp -= this.need(l); l++; this.s.lv[id] = l; this.toast(`${NAME[id]} increased to ${l}`); this.sfx('coin'); }
    this.s.xp[id] = xp;
    if (this.level > before) this.toast(`You are now level ${this.level}!`);
    this.saveT = 2;
  }
  tick(dt) { if (this.saveT > 0 && (this.saveT -= dt) <= 0) this.save(); }
  save() { this.s.seen = [...this.seen]; try { localStorage.setItem(SAVE, JSON.stringify(this.s)); } catch (e) { /* ignore */ } }

  // --- Exploration: every place in the world, found by walking up to it.
  allPlaces() {
    if (this.places) return this.places;
    const out = [{ key: 'city', x: 0, z: 0, r: 220, name: 'The White City', xp: 20 }];
    for (let rz = -8; rz <= 8; rz++) for (let rx = -8; rx <= 8; rx++) {
      const s = siteOf(rx, rz, this.seed); if (!s) continue;
      const c = s.c; out.push({ key: `${c.bx0},${c.bz0}`, x: (c.bx0 + c.bx1) / 2, z: (c.bz0 + c.bz1) / 2, r: Math.max(c.bx1 - c.bx0, c.bz1 - c.bz0) / 2 + 12, name: placeName(c.seed), xp: c.kind === 'castle' ? 12 : 8 });
    }
    for (const m of mountSites(this.seed)) out.push({ key: 'mount' + m.k, x: m.x, z: m.z, r: 22, name: mountName(m), xp: 20 });
    trailsFor(this.seed).filter(t => t.top).forEach((t, i) => out.push({ key: 'peak' + i, x: t.top[0], z: t.top[1], r: 14, name: `the summit of ${placeName(this.seed + i * 977)} Peak`, xp: 25 }));
    return (this.places = out);
  }
  // Discover what you're standing in; return the nearest undiscovered place within sensing range (or null).
  explore(p, dt) {
    this.exT -= dt; if (this.exT > 0) return this.hint; this.exT = 0.5;
    let near = null, nd = 250 + 1000 * this.f('exploration');
    for (const q of this.allPlaces()) {
      if (this.seen.has(q.key)) continue;
      const d = Math.hypot(q.x - p.pos.x, q.z - p.pos.z);
      if (d < q.r) { this.seen.add(q.key); this.toast(`Discovered ${q.name}`); this.add('exploration', q.xp); this.saveT = 0.5; continue; }
      if (d < nd) { nd = d; near = { ...q, d }; }
    }
    return (this.hint = near);
  }

  // --- The skills page (opened from the pause screen).
  open() {
    if (!this.panel) {
      const el = this.panel = document.createElement('div');
      el.style.cssText = 'position:fixed;inset:0;z-index:60;display:flex;background:#1c1712';
      // (its own touches, scrolls and clicks stay here: the game underneath stops touch-scrolling)
      for (const ev of ['mousedown', 'touchstart', 'touchmove', 'touchend', 'wheel', 'click']) el.addEventListener(ev, e => { e.stopPropagation(); if (ev === 'click' && e.target === el) this.close(); }, { passive: true });
      document.body.appendChild(el);
    }
    const rows = SKILLS.map(([id, n, by, gives]) => {
      const l = this.lv(id), pct = l >= 100 ? 100 : Math.round(100 * (this.s.xp[id] || 0) / this.need(l));
      return `<div style="margin:7px 0"><div style="display:flex;justify-content:space-between"><b>${n}</b><span>${l}</span></div>
        <div style="height:6px;border-radius:4px;background:#3a3128;overflow:hidden"><div style="height:100%;width:${pct}%;background:#ffcf4a"></div></div>
        <div style="font-size:12px;opacity:.75">Grows by ${by} · ${gives}</div></div>`;
    }).join('');
    this.panel.innerHTML = `<div style="position:fixed;inset:0;overflow:auto;-webkit-overflow-scrolling:touch;touch-action:pan-y;overscroll-behavior:contain;padding:0 max(18px, env(safe-area-inset-right)) max(16px, env(safe-area-inset-bottom)) max(18px, env(safe-area-inset-left));background:#1c1712;color:#f6eedd;font:14px/1.35 system-ui"><div style="max-width:760px;margin:0 auto">
      <div style="position:sticky;top:0;background:#1c1712;padding:max(14px, env(safe-area-inset-top)) 0 6px;display:flex;justify-content:space-between;align-items:center;gap:10px"><b style="font-size:18px">Skills</b><span style="flex:1;text-align:right">Level ${this.level} · ${this.maxHp()} health</span><button type="button" class="skx" aria-label="Close" style="width:40px;height:40px;border:0;border-radius:10px;background:#ffcf4a;color:#2a1e0c;font:800 20px system-ui">Close</button></div>
      <div style="font-size:12px;opacity:.7;margin:2px 0 6px">Skills grow by doing. Every 10 skill-ups raise your level. Places found: ${this.seen.size} of ${this.allPlaces().length}.</div>
      ${rows}<button type="button" class="skclose" style="margin-top:8px;padding:8px 16px;border:0;border-radius:10px;background:#ffcf4a;color:#2a1e0c;font:700 14px system-ui">Close</button></div></div>`;
    for (const b of this.panel.querySelectorAll('.skclose, .skx')) { b.addEventListener('click', () => this.close()); b.addEventListener('touchend', e => { e.preventDefault(); this.close(); }); }
    this.panel.style.display = 'flex';
  }
  // (display, not the hidden attribute: the panel's own display:flex would override hidden and it would never go)
  close() { if (this.panel) this.panel.style.display = 'none'; }
  get isOpen() { return !!this.panel && this.panel.style.display !== 'none'; }
}
