// Items that aren't blocks (flint, sticks, raw ore, tools...), and the crafting recipes (see PLAN.md, phases A and B).
// Tools aren't held: the best one you carry is used by itself (a pick for stone and ore, an axe for wood, a shovel
// for soil), so there's nothing to swap.
export const ITEMS = {
  flint: { name: 'Flint', icon: '🪨' },
  berries: { name: 'Berries', icon: '🫐' },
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
  stone_tablet: { name: 'Stone Tablet', icon: '🗿' },   // research kits (see AGES)
  copper_seal: { name: 'Copper Seal', icon: '🏵' },
  gear_kit: { name: 'Iron Gear Kit', icon: '⚙' },
  iron_gear: { name: 'Iron gear', icon: '⚙' },
  copper_wire: { name: 'Copper wire', icon: '〰' },
  circuit: { name: 'Circuit', icon: '🟩' },
  valve_kit: { name: 'Steam Valve Kit', icon: '🧰' },
  flint_pick: { name: 'Flint pickaxe', icon: '⛏', tool: 'pick', power: 2, uses: 80 },
  flint_axe: { name: 'Flint axe', icon: '🪓', tool: 'axe', power: 2, uses: 80 },
  flint_shovel: { name: 'Flint shovel', icon: '🥄', tool: 'shovel', power: 2, uses: 80 },
  copper_pick: { name: 'Copper pickaxe', icon: '⛏', tool: 'pick', power: 3, uses: 220 },
  copper_axe: { name: 'Copper axe', icon: '🪓', tool: 'axe', power: 3, uses: 220 },
  copper_shovel: { name: 'Copper shovel', icon: '🥄', tool: 'shovel', power: 3, uses: 220 },
  iron_pick: { name: 'Iron pickaxe', icon: '⛏', tool: 'pick', power: 4.5, uses: 600 },
  iron_axe: { name: 'Iron axe', icon: '🪓', tool: 'axe', power: 4.5, uses: 600 },
  iron_shovel: { name: 'Iron shovel', icon: '🥄', tool: 'shovel', power: 4.5, uses: 600 },
};
// What mining an ore gives you, and the tool it needs (2: flint, 3: copper, 4.5: iron).
export const ORE_TIER = { 'Coal Ore': 2, 'Copper Ore': 2, 'Iron Ore': 2, 'Gold Ore': 4.5, 'Diamond Ore': 4.5 };
export const ORE_DROPS = { 'Coal Ore': 'coal', 'Copper Ore': 'raw_copper', 'Iron Ore': 'raw_iron', 'Gold Ore': 'raw_gold', 'Diamond Ore': 'diamond' };
// Recipes: makes { item | block, n }, needs [{ item | block | group, n }], at: where (none: by hand; 'workbench': near
// a Wood Table Large you placed; 'furnace': near a Furnace). Groups: 'log' (any trunk or bark), 'planks' (any planks),
// 'cobble' (cobblestone), 'sand', 'fuel' (coal or charcoal).
export const STATIONS = { workbench: 'Wood Table Large', furnace: 'Furnace', research: 'Bookshelf' };
// The Ages (PLAN.md §4): research at a research table (a Bookshelf you craft and place) with that Age's kits unlocks the
// next. A recipe's age: the Age it needs (none: the first).
export const AGES = ['', 'Flint Age', 'Copper Age', 'Iron Age', 'Steam Age', 'Spark Age'];
export const RECIPES = [
  { makes: { block: 'Planks', n: 4 }, needs: [{ group: 'log', n: 1 }] },
  { makes: { item: 'stick', n: 4 }, needs: [{ group: 'planks', n: 2 }] },
  { makes: { item: 'flint_pick', n: 1 }, needs: [{ item: 'flint', n: 3 }, { item: 'stick', n: 2 }] },
  { makes: { item: 'flint_axe', n: 1 }, needs: [{ item: 'flint', n: 3 }, { item: 'stick', n: 2 }] },
  { makes: { item: 'flint_shovel', n: 1 }, needs: [{ item: 'flint', n: 1 }, { item: 'stick', n: 2 }] },
  { makes: { block: 'Wood Table Large', n: 1 }, needs: [{ group: 'planks', n: 6 }] },
  { at: 'workbench', makes: { block: 'Bookshelf', n: 1 }, needs: [{ group: 'planks', n: 6 }, { item: 'stick', n: 3 }] },
  { at: 'workbench', makes: { item: 'stone_tablet', n: 1 }, needs: [{ group: 'cobble', n: 4 }, { item: 'flint', n: 2 }, { item: 'stick', n: 2 }] },
  { at: 'research', research: 2, needs: [{ item: 'stone_tablet', n: 3 }] },
  { at: 'workbench', age: 2, makes: { item: 'copper_seal', n: 1 }, needs: [{ item: 'copper_ingot', n: 2 }, { block: 'Brick', n: 2 }] },
  { at: 'research', age: 2, research: 3, needs: [{ item: 'copper_seal', n: 4 }] },
  { at: 'workbench', age: 3, makes: { item: 'gear_kit', n: 1 }, needs: [{ item: 'iron_ingot', n: 3 }, { item: 'gold_ingot', n: 1 }] },
  { at: 'research', age: 3, research: 4, needs: [{ item: 'gear_kit', n: 5 }] },
  // The Steam Age: the factory (engine/factory.js)
  { at: 'workbench', age: 4, makes: { block: 'Conveyor Belt', n: 4 }, needs: [{ item: 'iron_ingot', n: 2 }, { group: 'planks', n: 2 }] },
  { at: 'workbench', age: 4, makes: { block: 'Loader Arm', n: 1 }, needs: [{ item: 'iron_ingot', n: 2 }, { item: 'copper_ingot', n: 2 }] },
  { at: 'workbench', age: 4, makes: { block: 'Drill Rig', n: 1 }, needs: [{ item: 'iron_ingot', n: 6 }, { item: 'copper_ingot', n: 2 }, { block: 'Stone Bricks', n: 2 }] },
  { at: 'workbench', age: 4, makes: { block: 'Smelter', n: 1 }, needs: [{ block: 'Furnace', n: 1 }, { item: 'iron_ingot', n: 4 }] },
  { at: 'workbench', age: 4, makes: { block: 'Steam Engine', n: 1 }, needs: [{ block: 'Furnace', n: 1 }, { item: 'iron_ingot', n: 6 }, { item: 'copper_ingot', n: 4 }] },
  { at: 'workbench', age: 4, makes: { block: 'Power Pole', n: 4 }, needs: [{ group: 'planks', n: 2 }, { item: 'copper_wire', n: 2 }] },
  { at: 'workbench', age: 4, makes: { block: 'Splitter', n: 1 }, needs: [{ item: 'iron_ingot', n: 2 }, { item: 'iron_gear', n: 2 }] },
  { at: 'workbench', age: 4, makes: { block: 'Assembler', n: 1 }, needs: [{ item: 'iron_gear', n: 4 }, { item: 'circuit', n: 2 }, { item: 'iron_ingot', n: 4 }] },
  { at: 'workbench', age: 4, makes: { block: 'Underground Belt', n: 2 }, needs: [{ item: 'iron_ingot', n: 4 }, { block: 'Conveyor Belt', n: 2 }] },
  { at: 'workbench', age: 4, makes: { block: 'Pump', n: 1 }, needs: [{ item: 'iron_ingot', n: 3 }, { item: 'iron_gear', n: 2 }, { item: 'copper_wire', n: 2 }] },
  { at: 'workbench', age: 4, makes: { block: 'Pipe', n: 4 }, needs: [{ item: 'iron_ingot', n: 2 }] },
  { at: 'workbench', age: 5, makes: { block: 'Generator', n: 1 }, needs: [{ block: 'Steam Engine', n: 1 }, { item: 'circuit', n: 4 }, { item: 'copper_wire', n: 10 }] },
  { at: 'workbench', age: 5, makes: { block: 'Electric Smelter', n: 1 }, needs: [{ block: 'Smelter', n: 1 }, { item: 'circuit', n: 2 }, { item: 'copper_wire', n: 6 }] },
  { at: 'workbench', age: 5, makes: { block: 'Electric Drill', n: 1 }, needs: [{ block: 'Drill Rig', n: 1 }, { item: 'circuit', n: 3 }, { item: 'iron_gear', n: 4 }] },
  { at: 'workbench', age: 4, makes: { item: 'valve_kit', n: 1 }, needs: [{ item: 'iron_gear', n: 2 }, { item: 'copper_wire', n: 2 }, { item: 'circuit', n: 1 }] },
  { at: 'research', age: 4, research: 5, needs: [{ item: 'valve_kit', n: 10 }] },
  // Parts (by hand at the workbench, or by an assembler)
  { at: 'workbench', age: 4, makes: { item: 'iron_gear', n: 1 }, needs: [{ item: 'iron_ingot', n: 2 }] },
  { at: 'workbench', age: 4, makes: { item: 'copper_wire', n: 2 }, needs: [{ item: 'copper_ingot', n: 1 }] },
  { at: 'workbench', age: 4, makes: { item: 'circuit', n: 1 }, needs: [{ item: 'iron_ingot', n: 1 }, { item: 'copper_wire', n: 3 }] },
  // At the workbench
  { at: 'workbench', age: 2, makes: { block: 'Furnace', n: 1 }, needs: [{ group: 'cobble', n: 8 }] },
  { at: 'workbench', age: 2, makes: { item: 'copper_pick', n: 1 }, needs: [{ item: 'copper_ingot', n: 3 }, { item: 'stick', n: 2 }] },
  { at: 'workbench', age: 2, makes: { item: 'copper_axe', n: 1 }, needs: [{ item: 'copper_ingot', n: 3 }, { item: 'stick', n: 2 }] },
  { at: 'workbench', age: 2, makes: { item: 'copper_shovel', n: 1 }, needs: [{ item: 'copper_ingot', n: 1 }, { item: 'stick', n: 2 }] },
  { at: 'workbench', age: 3, makes: { item: 'iron_pick', n: 1 }, needs: [{ item: 'iron_ingot', n: 3 }, { item: 'stick', n: 2 }] },
  { at: 'workbench', age: 3, makes: { item: 'iron_axe', n: 1 }, needs: [{ item: 'iron_ingot', n: 3 }, { item: 'stick', n: 2 }] },
  { at: 'workbench', age: 3, makes: { item: 'iron_shovel', n: 1 }, needs: [{ item: 'iron_ingot', n: 1 }, { item: 'stick', n: 2 }] },
  { at: 'workbench', makes: { block: 'Wooden Barrel', n: 1 }, needs: [{ group: 'planks', n: 8 }] },
  // Building blocks
  { at: 'workbench', makes: { block: 'Planks Slab', n: 6 }, needs: [{ group: 'planks', n: 3 }] },
  { at: 'workbench', makes: { block: 'Cobblestone Slab', n: 6 }, needs: [{ group: 'cobble', n: 3 }] },
  { at: 'workbench', age: 2, makes: { block: 'Stone Bricks', n: 4 }, needs: [{ block: 'Stone', n: 4 }] },
  { at: 'workbench', age: 2, makes: { block: 'Stone Bricks Slab', n: 6 }, needs: [{ block: 'Stone Bricks', n: 3 }] },
  { at: 'workbench', age: 2, makes: { block: 'Amber Lamp', n: 2 }, needs: [{ block: 'Glass', n: 1 }, { group: 'fuel', n: 1 }, { item: 'stick', n: 1 }] },
  // At the furnace
  { at: 'furnace', age: 2, makes: { item: 'charcoal', n: 1 }, needs: [{ group: 'log', n: 1 }] },
  { at: 'furnace', age: 2, makes: { item: 'copper_ingot', n: 1 }, needs: [{ item: 'raw_copper', n: 1 }, { group: 'fuel', n: 1 }] },
  { at: 'furnace', age: 3, makes: { item: 'iron_ingot', n: 1 }, needs: [{ item: 'raw_iron', n: 1 }, { group: 'fuel', n: 1 }] },
  { at: 'furnace', age: 3, makes: { item: 'gold_ingot', n: 1 }, needs: [{ item: 'raw_gold', n: 1 }, { group: 'fuel', n: 1 }] },
  { at: 'furnace', age: 2, makes: { block: 'Glass', n: 1 }, needs: [{ group: 'sand', n: 1 }, { group: 'fuel', n: 1 }] },
  { at: 'furnace', age: 2, makes: { block: 'Stone', n: 1 }, needs: [{ group: 'cobble', n: 1 }, { group: 'fuel', n: 1 }] },
  { at: 'furnace', age: 2, makes: { block: 'Brick', n: 2 }, needs: [{ block: 'Clay', n: 1 }, { group: 'fuel', n: 1 }] },
];
