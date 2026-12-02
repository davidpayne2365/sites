// What you carry: a stack of torches, and the gear Thrain gives you (boots, cloak, armour...). Saved in the browser.
import { BID, blockById } from '../blocks.js';

const SAVE = 'skyforge.wilds.inventory.v1';
// How long one torch burns while you hold it (seconds).
export const TORCH_TIME = 180;

// The Bag is laid out like a farm game's: 36 slots in 4 rows of 9, the top row being your hotbar. Each kind of thing
// you carry has one slot (with its count); new kinds go into the first empty slot, top row first; slot 1 is always
// your torch.
export const SLOTS = 600; // (one slot per kind of block you have: the hotbar scrolls)
// No inventory to manage: what you collect is a running total (the list on the Craft screen), and the hotbar fills
// itself with what you can hold or put down (your torch, then blocks, vehicles and food, the newest first).
const PLACE_ITEMS = new Set(['jet', 'raft', 'sail_boat', 'motor_boat', 'mine_cart', 'locomotive']), FOOD_ITEMS = new Set(['berry_pie', 'berries']);
export class Inventory {
  constructor() {
    this.blocks = new Map(); this.items = new Set(); this.stuff = new Map(); this.wear = new Map(); this.age = 1; this.torchT = TORCH_TIME; // (stuff: flint, sticks, tools...)
    this.order = new Array(SLOTS).fill(0); this.recent = new Map();
    this.load();
    this.tidy();
  }
  load() {
    let s = null;
    try { s = JSON.parse(localStorage.getItem(SAVE) || 'null'); } catch (e) { /* ignore */ }
    if (!s) { this.blocks.set(BID.Torch, 1); return; }
    for (const [id, n] of s.blocks || []) if (blockById(id) && n > 0) this.blocks.set(id, Math.min(n, 9999)); // (every block you've mined)
    this.items = new Set(s.items || []);
    for (const [k, n] of s.stuff || []) if (typeof k === 'string' && n > 0) this.stuff.set(k, Math.min(n, 9999));
    for (const [k, n] of s.wear || []) if (typeof k === 'string' && n > 0) this.wear.set(k, n);
    this.age = Math.max(1, Math.min(9, s.age | 0 || 1));
    this.torchT = s.torchT > 0 ? s.torchT : TORCH_TIME;
    for (const [k, t] of s.recent || []) this.recent.set(k, t);
    this.blocks.set(BID.Torch, 1); // (your torch never burns out now: you always have just the one)
    let order = s.order; // (or, from before the Bag had a layout, your old hotbar)
    if (!Array.isArray(order)) try { order = JSON.parse(localStorage.getItem('skyforge.wilds.hotbar.v2.0')); } catch (e) { order = null; }
    if (Array.isArray(order)) for (let i = 1; i < SLOTS; i++) { const k = order[i]; if (k && (typeof k === 'string' || blockById(k))) this.order[i] = k; }
  }
  save() {
    this.tidy();
    try { localStorage.setItem(SAVE, JSON.stringify({ blocks: [...this.blocks], items: [...this.items], stuff: [...this.stuff], wear: [...this.wear], age: this.age, order: this.order, recent: [...this.recent], torchT: this.torchT })); } catch (e) { /* ignore */ }
  }
  count(id) { return this.blocks.get(id) || 0; }
  add(id, n = 1) { if (!id || n <= 0) return; if (!this.count(id)) this.touch(id); this.blocks.set(id, this.count(id) + n); this.save(); }
  take(id) { const n = this.count(id); if (n <= 0) return false; if (n === 1) this.blocks.delete(id); else this.blocks.set(id, n - 1); this.save(); return true; }
  has(item) { return this.items.has(item); }
  have(k) { return typeof k === 'string' ? this.num(k) : this.count(k); }
  // Keep the layout right: torch and Homestone first, empty slots for what's gone, a slot for anything new.
  tidy() {
    const o = this.order, r = k => this.recent.get(k) || 0;
    const hold = [...[...this.blocks].filter(([id, n]) => n > 0 && id !== BID.Torch).map(([id]) => id), ...[...this.stuff].filter(([k, n]) => n > 0 && PLACE_ITEMS.has(k)).map(([k]) => k)].sort((a, b) => r(a) - r(b)); // (the order you first got them: new ones join the end, nothing jumps about)
    const food = [...this.stuff].filter(([k, n]) => n > 0 && FOOD_ITEMS.has(k)).map(([k]) => k);
    const list = [BID.Torch, ...hold, ...food].slice(0, SLOTS);
    for (let i = 0; i < SLOTS; i++) o[i] = list[i] || 0;
  }
  touch(k) { this.recent.set(k, Date.now()); } // (when you first got it: its place along the hotbar)
  num(k) { return this.stuff.get(k) || 0; }
  give(k, n = 1) { if (n > 0) { if (!this.num(k) && PLACE_ITEMS.has(k)) this.touch(k); this.stuff.set(k, this.num(k) + n); this.save(); } }
  use(k, n = 1) { const h = this.num(k); if (h < n) return false; if (h === n) this.stuff.delete(k); else this.stuff.set(k, h - n); this.save(); return true; }
}
