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
  charcoal: { name: 'Charcoal', icon: '◾' },
  copper_ingot: { name: 'Copper bar', icon: '🟧' },
  iron_ingot: { name: 'Iron bar', icon: '⬜' },
  gold_ingot: { name: 'Gold bar', icon: '🟨' },
  flint_pick: { name: 'Flint pickaxe', icon: '⛏', tool: 'pick', power: 2 },
  flint_axe: { name: 'Flint axe', icon: '🪓', tool: 'axe', power: 2 },
  flint_shovel: { name: 'Flint shovel', icon: '🥄', tool: 'shovel', power: 2 },
  copper_pick: { name: 'Copper pickaxe', icon: '⛏', tool: 'pick', power: 3 },
  copper_axe: { name: 'Copper axe', icon: '🪓', tool: 'axe', power: 3 },
  copper_shovel: { name: 'Copper shovel', icon: '🥄', tool: 'shovel', power: 3 },
  iron_pick: { name: 'Iron pickaxe', icon: '⛏', tool: 'pick', power: 4.5 },
  iron_axe: { name: 'Iron axe', icon: '🪓', tool: 'axe', power: 4.5 },
  iron_shovel: { name: 'Iron shovel', icon: '🥄', tool: 'shovel', power: 4.5 },
};
// What mining an ore gives you, and the tool it needs (2: flint, 3: copper, 4.5: iron).
export const ORE_TIER = { 'Coal Ore': 2, 'Copper Ore': 2, 'Iron Ore': 2, 'Gold Ore': 4.5, 'Diamond Ore': 4.5 };
export const ORE_DROPS = { 'Coal Ore': 'coal', 'Copper Ore': 'raw_copper', 'Iron Ore': 'raw_iron', 'Gold Ore': 'raw_gold', 'Diamond Ore': 'diamond' };
// Recipes: makes { item | block, n }, needs [{ item | block | group, n }], at: where (none: by hand; 'workbench': near
// a Wood Table Large you placed; 'furnace': near a Furnace). Groups: 'log' (any trunk or bark), 'planks' (any planks),
// 'cobble' (cobblestone), 'sand', 'fuel' (coal or charcoal).
export const STATIONS = { workbench: 'Wood Table Large', furnace: 'Furnace' };
export const RECIPES = [
  { makes: { block: 'Planks', n: 4 }, needs: [{ group: 'log', n: 1 }] },
  { makes: { item: 'stick', n: 4 }, needs: [{ group: 'planks', n: 2 }] },
  { makes: { item: 'flint_pick', n: 1 }, needs: [{ item: 'flint', n: 3 }, { item: 'stick', n: 2 }] },
  { makes: { item: 'flint_axe', n: 1 }, needs: [{ item: 'flint', n: 3 }, { item: 'stick', n: 2 }] },
  { makes: { item: 'flint_shovel', n: 1 }, needs: [{ item: 'flint', n: 1 }, { item: 'stick', n: 2 }] },
  { makes: { block: 'Wood Table Large', n: 1 }, needs: [{ group: 'planks', n: 6 }] },
  // At the workbench
  { at: 'workbench', makes: { block: 'Furnace', n: 1 }, needs: [{ group: 'cobble', n: 8 }] },
  { at: 'workbench', makes: { item: 'copper_pick', n: 1 }, needs: [{ item: 'copper_ingot', n: 3 }, { item: 'stick', n: 2 }] },
  { at: 'workbench', makes: { item: 'copper_axe', n: 1 }, needs: [{ item: 'copper_ingot', n: 3 }, { item: 'stick', n: 2 }] },
  { at: 'workbench', makes: { item: 'copper_shovel', n: 1 }, needs: [{ item: 'copper_ingot', n: 1 }, { item: 'stick', n: 2 }] },
  { at: 'workbench', makes: { item: 'iron_pick', n: 1 }, needs: [{ item: 'iron_ingot', n: 3 }, { item: 'stick', n: 2 }] },
  { at: 'workbench', makes: { item: 'iron_axe', n: 1 }, needs: [{ item: 'iron_ingot', n: 3 }, { item: 'stick', n: 2 }] },
  { at: 'workbench', makes: { item: 'iron_shovel', n: 1 }, needs: [{ item: 'iron_ingot', n: 1 }, { item: 'stick', n: 2 }] },
  { at: 'workbench', makes: { block: 'Wooden Barrel', n: 1 }, needs: [{ group: 'planks', n: 8 }] },
  // At the furnace
  { at: 'furnace', makes: { item: 'charcoal', n: 1 }, needs: [{ group: 'log', n: 1 }] },
  { at: 'furnace', makes: { item: 'copper_ingot', n: 1 }, needs: [{ item: 'raw_copper', n: 1 }, { group: 'fuel', n: 1 }] },
  { at: 'furnace', makes: { item: 'iron_ingot', n: 1 }, needs: [{ item: 'raw_iron', n: 1 }, { group: 'fuel', n: 1 }] },
  { at: 'furnace', makes: { item: 'gold_ingot', n: 1 }, needs: [{ item: 'raw_gold', n: 1 }, { group: 'fuel', n: 1 }] },
  { at: 'furnace', makes: { block: 'Glass', n: 1 }, needs: [{ group: 'sand', n: 1 }, { group: 'fuel', n: 1 }] },
  { at: 'furnace', makes: { block: 'Stone', n: 1 }, needs: [{ group: 'cobble', n: 1 }, { group: 'fuel', n: 1 }] },
  { at: 'furnace', makes: { block: 'Brick', n: 2 }, needs: [{ block: 'Clay', n: 1 }, { group: 'fuel', n: 1 }] },
];
