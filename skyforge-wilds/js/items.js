// Items that aren't blocks (flint, sticks, raw ore, tools...), and the crafting recipes (see PLAN.md, phases A and B).
// Tools aren't held: the best one you carry is used by itself (a pick for stone and ore, an axe for wood, a shovel
// for soil), so there's nothing to swap.
export const ITEMS = {
  // Resources: what every block you break gives you (see main.js dropOf); blocks to build with are crafted from them.
  stone: { name: 'Stone', block: 'Stone' },
  wood: { name: 'Wood', block: 'Log' },
  dirt: { name: 'Dirt', block: 'Dirt' },
  sand: { name: 'Sand', block: 'Sand' },
  gravel: { name: 'Gravel', block: 'Gravel' },
  clay: { name: 'Clay', block: 'Clay' },
  snow: { name: 'Snow', block: 'Snow' },
  wool: { name: 'Wool', block: 'White Wool' },
  fiber: { name: 'Plant fibre', img: 'ours/items/fiber' },
  flint: { name: 'Flint', img: 'ours/items/flint' },
  berry_pie: { name: 'Berry pie', img: 'ours/items/berry_pie' },          // food (with Hunger on): fills you up
  berries: { name: 'Berries', img: 'ours/items/berries' },
  stick: { name: 'Stick', img: 'ours/items/stick' },
  coal: { name: 'Coal', img: 'ours/items/coal' },
  raw_copper: { name: 'Raw copper', img: 'ours/items/raw_copper' },
  raw_iron: { name: 'Raw iron', img: 'ours/items/raw_iron' },
  raw_gold: { name: 'Raw gold', img: 'ours/items/raw_gold' },
  raw_titanium: { name: 'Raw titanium', img: 'ours/items/raw_titanium' },   // (the volcano island only)
  titanium_ingot: { name: 'Titanium bar', img: 'ours/items/titanium_ingot' },
  sulphur: { name: 'Sulphur', img: 'ours/items/sulphur' },
  black_sand: { name: 'Black sand', img: 'ours/items/black_sand' },
  diamond: { name: 'Diamond', img: 'ours/items/diamond' },
  charcoal: { name: 'Charcoal', img: 'ours/items/charcoal' },
  copper_ingot: { name: 'Copper bar', img: 'ours/items/copper_ingot' },
  iron_ingot: { name: 'Iron bar', img: 'ours/items/iron_ingot' },
  gold_ingot: { name: 'Gold bar', img: 'ours/items/gold_ingot' },
  stone_tablet: { name: 'Stone Tablet', img: 'ours/items/stone_tablet' },   // research kits (see AGES)
  copper_seal: { name: 'Copper Seal', img: 'ours/items/copper_seal' },
  gear_kit: { name: 'Iron Gear Kit', img: 'ours/items/gear_kit' },
  iron_gear: { name: 'Iron gear', img: 'ours/items/iron_gear' },
  copper_wire: { name: 'Copper wire', img: 'ours/items/copper_wire' },
  circuit: { name: 'Circuit', img: 'ours/items/circuit' },
  valve_kit: { name: 'Steam Valve Kit', img: 'ours/items/valve_kit' },
  flight_kit: { name: 'Flight Kit', img: 'ours/items/flight_kit' },        // the Sky Age research kit
  jet_engine: { name: 'Jet engine', img: 'ours/items/jet_engine' },
  airframe: { name: 'Airframe', img: 'ours/items/airframe' },
  jet_fuel: { name: 'Jet fuel', img: 'ours/items/jet_fuel' },
  jet: { name: 'Jet fighter', img: 'ours/items/jet' },
  raft: { name: 'Raft', img: 'ours/items/raft' },                         // boats: put them on water (right click / PLACE)
  sail_boat: { name: 'Sail boat', img: 'ours/items/sail_boat' },
  motor_boat: { name: 'Motor boat', img: 'ours/items/motor_boat' },
  mine_cart: { name: 'Mine cart', img: 'ours/items/mine_cart' },             // put it on a rail (right click / PLACE)
  locomotive: { name: 'Locomotive', img: 'ours/items/locomotive' },
  star_kit: { name: 'Star Kit', img: 'ours/items/star_kit' },              // the Star Age research kit
  hull_plate: { name: 'Hull plate', img: 'ours/items/hull_plate' },         // starship parts: load them at the Launch Pad
  rocket_engine: { name: 'Rocket engine', img: 'ours/items/rocket_engine' },
  guidance: { name: 'Guidance computer', img: 'ours/items/guidance' },
  life_support: { name: 'Life support', img: 'ours/items/life_support' },
  heat_shield: { name: 'Heat shield', img: 'ours/items/heat_shield' },
  rocket_fuel: { name: 'Rocket fuel', img: 'ours/items/rocket_fuel' },                    // put it down on flat ground (right click / PLACE)
  flint_pick: { name: 'Flint pickaxe', img: 'ours/items/flint_pick', tool: 'pick', power: 2, uses: 80 },
  flint_axe: { name: 'Flint axe', img: 'ours/items/flint_axe', tool: 'axe', power: 2, uses: 80 },
  flint_shovel: { name: 'Flint shovel', img: 'ours/items/flint_shovel', tool: 'shovel', power: 2, uses: 80 },
  copper_pick: { name: 'Copper pickaxe', img: 'ours/items/copper_pick', tool: 'pick', power: 3, uses: 220 },
  copper_axe: { name: 'Copper axe', img: 'ours/items/copper_axe', tool: 'axe', power: 3, uses: 220 },
  copper_shovel: { name: 'Copper shovel', img: 'ours/items/copper_shovel', tool: 'shovel', power: 3, uses: 220 },
  iron_pick: { name: 'Iron pickaxe', img: 'ours/items/iron_pick', tool: 'pick', power: 4.5, uses: 600 },
  iron_axe: { name: 'Iron axe', img: 'ours/items/iron_axe', tool: 'axe', power: 4.5, uses: 600 },
  iron_shovel: { name: 'Iron shovel', img: 'ours/items/iron_shovel', tool: 'shovel', power: 4.5, uses: 600 },
};
// What mining an ore gives you, and the tool it needs (2: flint, 3: copper, 4.5: iron).
export const ORE_TIER = { 'Coal Ore': 2, 'Copper Ore': 2, 'Iron Ore': 3, 'Gold Ore': 4.5, 'Diamond Ore': 4.5, 'Titanium Ore': 4.5 };
export const ORE_DROPS = { 'Coal Ore': 'coal', 'Copper Ore': 'raw_copper', 'Iron Ore': 'raw_iron', 'Gold Ore': 'raw_gold', 'Diamond Ore': 'diamond', 'Titanium Ore': 'raw_titanium', Sulphur: 'sulphur', 'Black Sand': 'black_sand' };
// Recipes: makes { item | block, n }, needs [{ item | block | group, n }], at: where (none: by hand; 'workbench': near
// a Wood Table Large you placed; 'furnace': near a Furnace). Groups: 'log' (any trunk or bark), 'planks' (any planks),
// 'cobble' (cobblestone), 'sand', 'fuel' (coal or charcoal).
export const STATIONS = { workbench: 'Wood Table Large', furnace: 'Furnace', research: 'Bookshelf' };
// The Ages (PLAN.md §4): research at a research table (a Bookshelf you craft and place) with that Age's kits unlocks the
// next. A recipe's age: the Age it needs (none: the first).
export const AGES = ['', 'Flint Age', 'Copper Age', 'Iron Age', 'Steam Age', 'Spark Age', 'Sky Age', 'Star Age'];
export const RECIPES = [
  { makes: { block: 'Planks', n: 4 }, needs: [{ item: 'wood', n: 1 }] },
  { makes: { item: 'stick', n: 4 }, needs: [{ item: 'wood', n: 1 }] },
  { makes: { item: 'flint_pick', n: 1 }, needs: [{ item: 'flint', n: 3 }, { item: 'stick', n: 2 }] },
  { makes: { item: 'flint_axe', n: 1 }, needs: [{ item: 'flint', n: 3 }, { item: 'stick', n: 2 }] },
  { makes: { item: 'flint_shovel', n: 1 }, needs: [{ item: 'flint', n: 1 }, { item: 'stick', n: 2 }] },
  { makes: { block: 'Wood Table Large', n: 1 }, needs: [{ item: 'wood', n: 6 }] },
  { makes: { item: 'raft', n: 1 }, needs: [{ item: 'wood', n: 6 }, { item: 'fiber', n: 4 }] },
  { at: 'workbench', age: 2, makes: { item: 'sail_boat', n: 1 }, needs: [{ item: 'wood', n: 10 }, { item: 'wool', n: 4 }, { item: 'copper_ingot', n: 2 }] },
  { at: 'workbench', age: 3, makes: { block: 'Rail', n: 8 }, needs: [{ item: 'iron_ingot', n: 1 }, { item: 'stick', n: 2 }] },
  { at: 'workbench', age: 3, makes: { item: 'mine_cart', n: 1 }, needs: [{ item: 'iron_ingot', n: 5 }] },
  { at: 'workbench', age: 4, makes: { item: 'locomotive', n: 1 }, needs: [{ item: 'iron_ingot', n: 12 }, { item: 'iron_gear', n: 6 }, { item: 'copper_ingot', n: 4 }] },
  { at: 'workbench', age: 5, makes: { item: 'motor_boat', n: 1 }, needs: [{ item: 'iron_ingot', n: 10 }, { item: 'iron_gear', n: 4 }, { item: 'circuit', n: 2 }] },
  { at: 'workbench', makes: { block: 'Bookshelf', n: 1 }, needs: [{ item: 'wood', n: 6 }, { item: 'stick', n: 3 }] },
  { at: 'workbench', makes: { item: 'stone_tablet', n: 1 }, needs: [{ item: 'stone', n: 4 }, { item: 'flint', n: 2 }, { item: 'stick', n: 2 }] },
  { at: 'research', research: 2, needs: [{ item: 'stone_tablet', n: 3 }] },
  { at: 'workbench', age: 2, makes: { item: 'copper_seal', n: 1 }, needs: [{ item: 'copper_ingot', n: 2 }, { block: 'Brick', n: 2 }] },
  { at: 'research', age: 2, research: 3, needs: [{ item: 'copper_seal', n: 8 }] },
  { at: 'workbench', age: 3, makes: { item: 'gear_kit', n: 1 }, needs: [{ item: 'iron_ingot', n: 3 }, { item: 'gold_ingot', n: 1 }] },
  { at: 'research', age: 3, research: 4, needs: [{ item: 'gear_kit', n: 15 }] },
  // The Steam Age: the factory (engine/factory.js)
  { at: 'workbench', age: 4, makes: { block: 'Conveyor Belt', n: 4 }, needs: [{ item: 'iron_ingot', n: 2 }, { item: 'wood', n: 2 }] },
  { at: 'workbench', age: 4, makes: { block: 'Loader Arm', n: 1 }, needs: [{ item: 'iron_ingot', n: 2 }, { item: 'copper_ingot', n: 2 }] },
  { at: 'workbench', age: 4, makes: { block: 'Drill Rig', n: 1 }, needs: [{ item: 'iron_ingot', n: 6 }, { item: 'copper_ingot', n: 2 }, { block: 'Stone Bricks', n: 2 }] },
  { at: 'workbench', age: 4, makes: { block: 'Smelter', n: 1 }, needs: [{ block: 'Furnace', n: 1 }, { item: 'iron_ingot', n: 4 }] },
  { at: 'workbench', age: 4, makes: { block: 'Steam Engine', n: 1 }, needs: [{ block: 'Furnace', n: 1 }, { item: 'iron_ingot', n: 6 }, { item: 'copper_ingot', n: 4 }] },
  { at: 'workbench', age: 4, makes: { block: 'Power Pole', n: 4 }, needs: [{ item: 'wood', n: 2 }, { item: 'copper_wire', n: 2 }] },
  { at: 'workbench', age: 4, makes: { block: 'Splitter', n: 1 }, needs: [{ item: 'iron_ingot', n: 2 }, { item: 'iron_gear', n: 2 }] },
  { at: 'workbench', age: 4, makes: { block: 'Assembler', n: 1 }, needs: [{ item: 'iron_gear', n: 4 }, { item: 'circuit', n: 2 }, { item: 'iron_ingot', n: 4 }] },
  { at: 'workbench', age: 4, makes: { block: 'Underground Belt', n: 2 }, needs: [{ item: 'iron_ingot', n: 4 }, { block: 'Conveyor Belt', n: 2 }] },
  { at: 'workbench', age: 4, makes: { block: 'Pump', n: 1 }, needs: [{ item: 'iron_ingot', n: 3 }, { item: 'iron_gear', n: 2 }, { item: 'copper_wire', n: 2 }] },
  { at: 'workbench', age: 4, makes: { block: 'Pipe', n: 4 }, needs: [{ item: 'iron_ingot', n: 2 }] },
  { at: 'workbench', age: 5, makes: { block: 'Generator', n: 1 }, needs: [{ block: 'Steam Engine', n: 1 }, { item: 'circuit', n: 4 }, { item: 'copper_wire', n: 10 }] },
  { at: 'workbench', age: 5, makes: { block: 'Electric Smelter', n: 1 }, needs: [{ block: 'Smelter', n: 1 }, { item: 'circuit', n: 2 }, { item: 'copper_wire', n: 6 }] },
  { at: 'workbench', age: 5, makes: { block: 'Electric Drill', n: 1 }, needs: [{ block: 'Drill Rig', n: 1 }, { item: 'circuit', n: 3 }, { item: 'iron_gear', n: 4 }] },
  { at: 'workbench', age: 4, makes: { item: 'valve_kit', n: 1 }, needs: [{ item: 'iron_gear', n: 2 }, { item: 'copper_wire', n: 2 }, { item: 'circuit', n: 1 }] },
  { at: 'research', age: 4, research: 5, needs: [{ item: 'valve_kit', n: 30 }] },
  { at: 'workbench', age: 5, makes: { item: 'flight_kit', n: 1 }, needs: [{ item: 'circuit', n: 2 }, { item: 'iron_ingot', n: 2 }, { block: 'Glass', n: 1 }] },
  { at: 'research', age: 5, research: 6, needs: [{ item: 'flight_kit', n: 40 }] },
  // The jet fighter (Sky Age)
  { at: 'workbench', age: 6, makes: { item: 'jet_engine', n: 1 }, needs: [{ item: 'iron_ingot', n: 8 }, { item: 'iron_gear', n: 4 }, { item: 'circuit', n: 2 }] },
  { at: 'workbench', age: 6, makes: { item: 'airframe', n: 1 }, needs: [{ item: 'iron_ingot', n: 12 }, { block: 'Glass', n: 4 }, { item: 'copper_wire', n: 6 }] },
  { at: 'workbench', age: 6, makes: { item: 'jet', n: 1 }, needs: [{ item: 'jet_engine', n: 2 }, { item: 'airframe', n: 1 }, { item: 'circuit', n: 4 }] },
  { at: 'furnace', age: 6, makes: { item: 'jet_fuel', n: 1 }, needs: [{ group: 'fuel', n: 3 }] },
  // The starship (Star Age): a Launch Pad, then six stages of parts loaded at it.
  { at: 'workbench', age: 6, makes: { item: 'star_kit', n: 1 }, needs: [{ item: 'circuit', n: 4 }, { item: 'gold_ingot', n: 2 }, { item: 'diamond', n: 1 }] },
  { at: 'research', age: 6, research: 7, needs: [{ item: 'star_kit', n: 50 }] },
  { at: 'workbench', age: 7, makes: { block: 'Launch Pad', n: 1 }, needs: [{ item: 'stone', n: 20 }, { item: 'iron_ingot', n: 10 }] },
  { at: 'workbench', age: 7, makes: { item: 'hull_plate', n: 1 }, needs: [{ item: 'titanium_ingot', n: 2 }, { item: 'iron_ingot', n: 3 }] },
  { at: 'workbench', age: 7, makes: { item: 'rocket_engine', n: 1 }, needs: [{ item: 'titanium_ingot', n: 4 }, { item: 'iron_gear', n: 6 }, { item: 'circuit', n: 2 }] },
  { at: 'workbench', age: 7, makes: { item: 'guidance', n: 1 }, needs: [{ item: 'circuit', n: 8 }, { item: 'gold_ingot', n: 2 }, { block: 'Obsidian Glass', n: 2 }] },
  { at: 'workbench', age: 7, makes: { item: 'life_support', n: 1 }, needs: [{ item: 'iron_ingot', n: 4 }, { item: 'copper_wire', n: 6 }, { item: 'berries', n: 10 }] },
  { at: 'workbench', age: 7, makes: { item: 'heat_shield', n: 1 }, needs: [{ block: 'Brick', n: 8 }, { item: 'clay', n: 4 }] },
  { at: 'furnace', age: 7, makes: { item: 'rocket_fuel', n: 1 }, needs: [{ group: 'fuel', n: 4 }] },
  { at: 'furnace', age: 7, makes: { item: 'rocket_fuel', n: 2 }, needs: [{ item: 'sulphur', n: 1 }, { group: 'fuel', n: 1 }] }, // (sulphur: far cheaper)
  { at: 'furnace', age: 3, makes: { item: 'titanium_ingot', n: 1 }, needs: [{ item: 'raw_titanium', n: 1 }, { group: 'fuel', n: 2 }] },
  { at: 'furnace', age: 2, makes: { block: 'Obsidian Glass', n: 1 }, needs: [{ item: 'black_sand', n: 1 }, { group: 'fuel', n: 1 }] },
  // Parts (by hand at the workbench, or by an assembler)
  { at: 'workbench', age: 4, makes: { item: 'iron_gear', n: 1 }, needs: [{ item: 'iron_ingot', n: 2 }] },
  { at: 'workbench', age: 4, makes: { item: 'copper_wire', n: 2 }, needs: [{ item: 'copper_ingot', n: 1 }] },
  { at: 'workbench', age: 4, makes: { item: 'circuit', n: 1 }, needs: [{ item: 'iron_ingot', n: 1 }, { item: 'copper_wire', n: 3 }] },
  // At the workbench
  { at: 'workbench', age: 2, makes: { block: 'Furnace', n: 1 }, needs: [{ item: 'stone', n: 8 }] },
  { at: 'workbench', age: 2, makes: { item: 'copper_pick', n: 1 }, needs: [{ item: 'copper_ingot', n: 3 }, { item: 'stick', n: 2 }] },
  { at: 'workbench', age: 2, makes: { item: 'copper_axe', n: 1 }, needs: [{ item: 'copper_ingot', n: 3 }, { item: 'stick', n: 2 }] },
  { at: 'workbench', age: 2, makes: { item: 'copper_shovel', n: 1 }, needs: [{ item: 'copper_ingot', n: 1 }, { item: 'stick', n: 2 }] },
  { at: 'workbench', age: 3, makes: { item: 'iron_pick', n: 1 }, needs: [{ item: 'iron_ingot', n: 3 }, { item: 'stick', n: 2 }] },
  { at: 'workbench', age: 3, makes: { item: 'iron_axe', n: 1 }, needs: [{ item: 'iron_ingot', n: 3 }, { item: 'stick', n: 2 }] },
  { at: 'workbench', age: 3, makes: { item: 'iron_shovel', n: 1 }, needs: [{ item: 'iron_ingot', n: 1 }, { item: 'stick', n: 2 }] },
  { at: 'workbench', makes: { block: 'Wooden Barrel', n: 1 }, needs: [{ item: 'wood', n: 8 }] },
  // Building blocks: made from resources (1 resource, 1 block), by hand
  { makes: { block: 'Cobblestone', n: 1 }, needs: [{ item: 'stone', n: 1 }] },
  { makes: { block: 'Stone', n: 1 }, needs: [{ item: 'stone', n: 1 }] },
  { makes: { block: 'Dirt', n: 1 }, needs: [{ item: 'dirt', n: 1 }] },
  { makes: { block: 'Grass', n: 1 }, needs: [{ item: 'dirt', n: 1 }, { item: 'fiber', n: 1 }] },
  { makes: { block: 'Sand', n: 1 }, needs: [{ item: 'sand', n: 1 }] },
  { makes: { block: 'Gravel', n: 1 }, needs: [{ item: 'gravel', n: 1 }] },
  { makes: { block: 'Log', n: 1 }, needs: [{ item: 'wood', n: 1 }] },
  { makes: { block: 'Snow', n: 1 }, needs: [{ item: 'snow', n: 1 }] },
  { makes: { block: 'White Wool', n: 1 }, needs: [{ item: 'wool', n: 1 }] },
  { makes: { block: 'Clay', n: 1 }, needs: [{ item: 'clay', n: 1 }] },
  { at: 'workbench', makes: { block: 'Planks Slab', n: 6 }, needs: [{ item: 'wood', n: 3 }] },
  { at: 'workbench', makes: { block: 'Cobblestone Slab', n: 6 }, needs: [{ item: 'stone', n: 3 }] },
  { at: 'workbench', age: 2, makes: { block: 'Stone Bricks', n: 4 }, needs: [{ item: 'stone', n: 4 }] },
  { at: 'workbench', age: 2, makes: { block: 'Stone Bricks Slab', n: 6 }, needs: [{ block: 'Stone Bricks', n: 3 }] },
  { at: 'workbench', age: 2, makes: { block: 'Amber Lamp', n: 2 }, needs: [{ block: 'Glass', n: 1 }, { group: 'fuel', n: 1 }, { item: 'stick', n: 1 }] },
  // At the furnace
  { at: 'furnace', age: 2, makes: { item: 'charcoal', n: 1 }, needs: [{ item: 'wood', n: 1 }] },
  { at: 'furnace', makes: { item: 'berry_pie', n: 1 }, needs: [{ item: 'berries', n: 4 }, { group: 'fuel', n: 1 }] },
  { at: 'furnace', age: 2, makes: { item: 'copper_ingot', n: 1 }, needs: [{ item: 'raw_copper', n: 1 }, { group: 'fuel', n: 1 }] },
  { at: 'furnace', age: 3, makes: { item: 'iron_ingot', n: 1 }, needs: [{ item: 'raw_iron', n: 1 }, { group: 'fuel', n: 1 }] },
  { at: 'furnace', age: 3, makes: { item: 'gold_ingot', n: 1 }, needs: [{ item: 'raw_gold', n: 1 }, { group: 'fuel', n: 1 }] },
  { at: 'furnace', age: 2, makes: { block: 'Glass', n: 1 }, needs: [{ item: 'sand', n: 1 }, { group: 'fuel', n: 1 }] },
  { at: 'furnace', age: 2, makes: { block: 'Brick', n: 2 }, needs: [{ item: 'clay', n: 1 }, { group: 'fuel', n: 1 }] },
];
