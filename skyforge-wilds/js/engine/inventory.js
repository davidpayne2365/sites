// What you carry: a stack of torches, and the gear Thrain gives you (boots, cloak, armour...). Saved in the browser.
import { BID, blockById } from '../blocks.js';

const SAVE = 'skyforge.wilds.inventory.v1';
// How long one torch burns while you hold it (seconds).
export const TORCH_TIME = 180;

export class Inventory {
  constructor() {
    this.blocks = new Map(); this.items = new Set(); this.torchT = TORCH_TIME;
    this.load();
  }
  load() {
    let s = null;
    try { s = JSON.parse(localStorage.getItem(SAVE) || 'null'); } catch (e) { /* ignore */ }
    if (!s) { this.blocks.set(BID.Torch, 1); return; }
    for (const [id, n] of s.blocks || []) if (id === BID.Torch && blockById(id) && n > 0) this.blocks.set(id, n); // (torches are the only blocks you carry)
    this.items = new Set(s.items || []);
    this.torchT = s.torchT > 0 ? s.torchT : TORCH_TIME;
    this.blocks.set(BID.Torch, 1); // (your torch never burns out now: you always have just the one)
  }
  save() {
    try { localStorage.setItem(SAVE, JSON.stringify({ blocks: [...this.blocks], items: [...this.items], torchT: this.torchT })); } catch (e) { /* ignore */ }
  }
  count(id) { return this.blocks.get(id) || 0; }
  add(id, n = 1) { if (!id || n <= 0) return; this.blocks.set(id, this.count(id) + n); this.save(); }
  take(id) { const n = this.count(id); if (n <= 0) return false; if (n === 1) this.blocks.delete(id); else this.blocks.set(id, n - 1); this.save(); return true; }
  has(item) { return this.items.has(item); }
}
