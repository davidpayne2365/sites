// Goals: one short line under the compass that walks a new player through the game, one step at a time.
// Each goal counts something you did (got / made / placed / tamed) and ticks itself off with a chime.
import { NO_DINOS } from './mode.js';
const SAVE = 'skyforge.wilds.goals.v1';

// n: how many you need. c(s): how many you have so far (s = the counters plus the inventory, see Goals.state).
export const GOALS = [
  { text: 'Break trees to get wood', n: 3, c: s => s.got('wood') },
  { text: 'Open Craft (Y, I or the CRAFT button) and make sticks', n: 1, c: s => s.made('stick') },
  { text: 'Dig gravel to find flint', n: 3, c: s => s.got('flint') },
  { text: 'Craft a flint pickaxe', n: 1, c: s => s.made('flint_pick') },
  { text: 'Craft a workbench and place it', n: 1, c: s => s.placed('Wood Table Large') },
  { text: 'Mine stone with your pickaxe', n: 10, c: s => s.got('stone') },
  { text: 'At the workbench, craft a research table (Bookshelf) and place it', n: 1, c: s => s.placed('Bookshelf') },
  { text: 'At the workbench, craft stone tablets', n: 3, c: s => s.made('stone_tablet') },
  { text: 'At the research table, research the Copper Age', n: 1, c: s => s.age >= 2 ? 1 : 0 },
  { text: 'Find copper ore (green rocks) and coal', n: 2, c: s => (s.got('raw_copper') >= 3 ? 1 : 0) + (s.got('coal') >= 2 ? 1 : 0) },
  { text: 'At the workbench, craft a furnace and place it', n: 1, c: s => s.placed('Furnace') },
  { text: 'At the furnace, smelt copper bars', n: 3, c: s => s.made('copper_ingot') },
  { text: 'At the workbench, craft a copper pickaxe', n: 1, c: s => s.made('copper_pick') },
  ...(NO_DINOS ? [] : [{ text: 'Feed berries to a wild dinosaur to tame it', n: 1, c: s => s.tamed }]),
  // The Iron Age
  { text: 'At the workbench, make copper seals (copper bars and bricks)', n: 8, c: s => s.made('copper_seal') },
  { text: 'At the research table, research the Iron Age', n: 1, c: s => s.age >= 3 ? 1 : 0 },
  { text: 'Mine iron ore and smelt iron bars', n: 6, c: s => s.made('iron_ingot') },
  { text: 'At the workbench, craft an iron pickaxe', n: 1, c: s => s.made('iron_pick') },
  { text: 'Lay rails and build a mine cart', n: 1, c: s => s.made('mine_cart') },
  // The Steam Age: the factory
  { text: 'Make gear kits and research the Steam Age', n: 1, c: s => s.age >= 4 ? 1 : 0 },
  { text: 'Place a steam engine and a conveyor belt', n: 2, c: s => (s.placed('Steam Engine') ? 1 : 0) + (s.placed('Conveyor Belt') ? 1 : 0) },
  { text: 'Place a drill rig on ore, and a smelter', n: 2, c: s => (s.placed('Drill Rig') ? 1 : 0) + (s.placed('Smelter') ? 1 : 0) },
  { text: 'Belt your factory\'s kits into the research table: research the Spark Age', n: 1, c: s => s.age >= 5 ? 1 : 0 },
  // The Spark Age, the Sky Age
  { text: 'Place a generator and an assembler', n: 2, c: s => (s.placed('Generator') ? 1 : 0) + (s.placed('Assembler') ? 1 : 0) },
  { text: 'Research the Sky Age (Flight Kits)', n: 1, c: s => s.age >= 6 ? 1 : 0 },
  { text: 'Build a jet fighter', n: 1, c: s => s.made('jet') },
  { text: 'Travel to the volcano island, far out to the east', n: 1, c: s => s.done('isle') },
  { text: 'Mine titanium on the volcano', n: 10, c: s => s.got('raw_titanium') },
  // The Star Age: the end
  { text: 'Research the Star Age (Star Kits)', n: 1, c: s => s.age >= 7 ? 1 : 0 },
  { text: 'Build a Launch Pad and place it', n: 1, c: s => s.placed('Launch Pad') },
  { text: 'Load every starship part at the pad', n: 1, c: s => s.done('ship') },
  { text: 'Launch the starship!', n: 1, c: s => s.done('launch') },
];

export class Goals {
  constructor({ inv, onDone }) {
    this.inv = inv; this.onDone = onDone; this.t = 0; this.shown = '';
    let st = null; try { st = JSON.parse(localStorage.getItem(SAVE)); } catch (e) { /* none */ }
    this.st = Object.assign({ i: 0, got: {}, made: {}, placed: {}, gift: {}, done: {}, tamed: 0 }, st || {});
    const el = this.el = document.createElement('div');
    el.style.cssText = 'position:fixed;left:50%;top:46px;transform:translateX(-50%);z-index:20;padding:4px 12px;border-radius:10px;background:rgba(0,0,0,.45);color:#fff;font:600 13px system-ui;pointer-events:none;white-space:nowrap;max-width:94vw;overflow:hidden;text-overflow:ellipsis';
    el.hidden = true; document.body.appendChild(el);
    // What the checks read: counters, but never less than what's in your Bag (so an old save skips what it's done).
    const s = this.st;
    this.view = {
      got: k => Math.max(s.got[k] || 0, inv.num(k) - (s.gift[k] || 0)),
      made: k => Math.max(s.made[k] || 0, inv.num(k) - (s.gift[k] || 0)),
      placed: k => s.placed[k] || 0,
      done: k => (s.done[k] ? 1 : 0),
      get age() { return inv.age || 0; },
      get tamed() { return s.tamed; },
    };
  }
  save() { try { localStorage.setItem(SAVE, JSON.stringify(this.st)); } catch (e) { /* ignore */ } }
  bump(kind, k, n = 1) { const m = this.st[kind]; m[k] = (m[k] || 0) + n; this.t = 0; this.save(); }
  got(k, n) { this.bump('got', k, n); }
  made(k, n) { this.bump('made', k, n); }
  // From the playtest chest: never counts (what's in your Bag from it, or a block of it you place).
  gift(k, n) { this.st.gift[k] = (this.st.gift[k] || 0) + n; this.save(); }
  placed(name) { if (this.st.gift[name] > 0) { this.st.gift[name]--; this.save(); return; } this.bump('placed', name); }
  tamed() { this.st.tamed++; this.t = 0; this.save(); }
  did(k) { if (!this.st.done[k]) { this.st.done[k] = 1; this.t = 0; this.save(); } } // (a milestone: 'isle', 'ship', 'launch')
  update(dt, hidden) {
    if (!hidden) { this.st.time = (this.st.time || 0) + dt; if ((this.saveT = (this.saveT || 0) + dt) > 30) { this.saveT = 0; this.save(); } } // (time played, for the ending)
    this.t -= dt; if (this.t > 0) return; this.t = 0.5;
    let g = GOALS[this.st.i];
    // Tick off every goal that's done (one chime, even if a few finish at once).
    let done = null;
    while (g && Math.min(g.n, g.c(this.view)) >= g.n) { done = g; this.st.i++; g = GOALS[this.st.i]; }
    if (done) { this.save(); this.onDone(done, g); }
    const text = g ? `Goal ${this.st.i + 1}/${GOALS.length}: ${g.text}${g.n > 1 ? ` (${Math.min(g.n, g.c(this.view))}/${g.n})` : ''}` : '';
    if (text !== this.shown) { this.shown = text; this.el.textContent = text; }
    this.el.hidden = hidden || !text;
  }
}
