// Items that aren't blocks (flint, sticks, raw ore, tools...), and the crafting recipes (see PLAN.md, phases A and B).
// Tools aren't held: the best one you carry is used by itself (a pick for stone and ore, an axe for wood, a shovel
// for soil), so there's nothing to swap.
export const ITEMS = {
  flint: { name: 'Flint', icon: '🪨' },
  stick: { name: 'Stick', icon: '🥢' },
  coal: { name: 'Coal', icon: '⚫' },
  raw_copper: { name: 'Raw copper', icon: '🟠' },
  raw_iron: { name: 'Raw iron', icon: '🟤' },
  raw_gold: { name: 'Raw gold', icon: '🟡' },
  diamond: { name: 'Diamond', icon: '💎' },
  flint_pick: { name: 'Flint pickaxe', icon: '⛏', tool: 'pick', power: 2 },
  flint_axe: { name: 'Flint axe', icon: '🪓', tool: 'axe', power: 2 },
  flint_shovel: { name: 'Flint shovel', icon: '🥄', tool: 'shovel', power: 2 },
};
// What mining an ore gives you.
export const ORE_DROPS = { 'Coal Ore': 'coal', 'Copper Ore': 'raw_copper', 'Iron Ore': 'raw_iron', 'Gold Ore': 'raw_gold', 'Diamond Ore': 'diamond' };
// Recipes: makes { item | block, n }, needs [{ item | block | group, n }]. Groups: 'log' (any trunk or bark), 'planks'
// (any planks), 'cobble' (cobblestone). Crafted by hand for now; stations come in phase B.
export const RECIPES = [
  { makes: { block: 'Planks', n: 4 }, needs: [{ group: 'log', n: 1 }] },
  { makes: { item: 'stick', n: 4 }, needs: [{ group: 'planks', n: 2 }] },
  { makes: { item: 'flint_pick', n: 1 }, needs: [{ item: 'flint', n: 3 }, { item: 'stick', n: 2 }] },
  { makes: { item: 'flint_axe', n: 1 }, needs: [{ item: 'flint', n: 3 }, { item: 'stick', n: 2 }] },
  { makes: { item: 'flint_shovel', n: 1 }, needs: [{ item: 'flint', n: 1 }, { item: 'stick', n: 2 }] },
];
