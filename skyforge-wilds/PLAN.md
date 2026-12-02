# Skyforge Wilds: design document

A survival, building and automation game in a voxel world of real prehistoric animals and empty castles. You start
with your bare hands. You mine, build, tame and automate your way up through seven Ages, fly a jet fighter you built
yourself, and finally launch a starship and leave the planet.

This is a long project (years). The document says what we're building and in what order; each phase gets more
detail (exact numbers, screens) when we start it, and this file is updated as we go.

---

## 1. Vision

**Pillars** (every feature should serve at least one):
1. **Make it yourself.** Everything you use was mined, crafted or built by you: tools, bases, machines, saddles, the
   jet, the starship.
2. **A living, wild world.** Real dinosaurs and prehistoric beasts, each with its own home, habits and use.
3. **Grow from hand to factory.** First you carry ore by hand; later belts, arms and trains do it while you explore.
4. **Go further, then leave.** Each Age opens new places (deep caves, the coast, the peaks, other islands) and ends
   with the sky, then space.
5. **Play together.** Two to four players in one world over the internet (already working), controller, keyboard
   and touch.

**The feeling we want:** the first night by a campfire in a ruined castle, the first tame raptor, the first belt
that feeds a furnace by itself, the first take-off from your own runway, the launch.

**Not in scope** (for now): combat-first play, enemy armies, quests and story NPCs, PvP, paid content.

---

## 2. Our own game (legal and originality)

Game *ideas* can't be owned: survival, mining, crafting, taming, tech tiers, voxel building, conveyor automation,
flight and a rocket ending are all free to use. Names, art, characters, story, sounds, invented creatures and the
exact look of other games are protected. Our rules:

- **Creatures:** real animals only (dinosaurs, pterosaurs, marine reptiles, Ice Age animals…), shown our own blocky
  way. No invented creatures from other games (no rock drakes, reapers, wyverns-from-a-game, etc.), no copying
  another game's creature designs, behaviours or colours.
- **Names:** our own. Avoid: Tek, Element, Obelisk, Ascension, Survivor, "The Island" (ARK); Redstone, Nether, Ender,
  Creeper, Steve (Minecraft); Inserter, Assembling machine, Science pack, Biter, Factorio's item names (Factorio).
  We use plain English: conveyor, loader arm, assembler, research kit.
- **Look and screens:** no 3×3 crafting grid (crafting is a list), no copied UI layouts, icons or fonts. Our
  textures are photo textures and our own.
- **Assets:** keep a `CREDITS.md` listing every texture and sound and its licence. Today we have ambientCG (CC0),
  photo textures (licences in `textures/photo`), and Minetest Game textures (CC BY-SA 3.0: allowed, but they need
  credit and share-alike for those images). Before any release, replace or credit them properly. Phase 0 includes
  this audit.
- **Before selling it:** a short check with an IP lawyer, and a name search for the game's title.

---

## 3. The core loop

```
explore → gather (mine, chop, tame) → craft → build (base, machines, saddles, vehicles)
   ↑                                                                         │
   └──────────── unlock the next Age (research) → new places and materials ←─┘
```

Short loop (minutes): mine a vein, smelt it, craft a tool, place blocks.
Medium loop (an evening): reach the next Age: build its station, research it, set up its production line.
Long loop (the whole game): from Flint to Star; the starship.

---

## 4. The Ages (progression)

Each Age is unlocked by **research**: build that Age's research station and feed it **research kits** (crafted items
made from that Age's materials). Early kits are crafted by hand; later ones are made by the factory, so the factory
*is* the progression.

| # | Age | Key station(s) | Research kit (made from) | Unlocks (highlights) | New places you need |
|---|---|---|---|---|---|
| 1 | Flint Age | campfire, workbench | Stone Tablet (stone, flint, wood) | flint tools, wooden blocks, chests, torch crafting, simple saddle | the valley |
| 2 | Bronze Age | kiln, bloomery | Bronze Seal (bronze, clay brick) | copper + tin → bronze, bricks, glass, doors, carts, small saddles, bow | hills, river beds (tin) |
| 3 | Iron Age | forge, anvil | Iron Gear Kit (iron gears, plates) | iron and steel, armour, rails, mine cart, big saddles, wind mill | mountains, deep caves |
| 4 | Steam Age | boiler + steam engine | Steam Valve Kit (pipes, valves, steel) | **power, conveyors, loader arms, powered furnaces, crusher, pump, boat**, trains | the coast, the sea |
| 5 | Spark Age | generator, assembler | Circuit Kit (circuits, copper wire) | electricity everywhere, assemblers, electric arms, lights, radio, refinery, chemistry | oil seeps, salt flats |
| 6 | Sky Age | hangar, aero workshop | Flight Kit (aluminium, engine parts) | engines, **the jet fighter**, runway lights, flying couriers (drones) | the peaks, other islands |
| 7 | Star Age | launch pad, assembly tower | Star Kit (titanium, tungsten, advanced circuits) | the starship (and the ending) | the far islands, the volcano |

Rules:
- You can't skip an Age: each needs the previous station and kits.
- Research takes kits *and time* (a station works through them one by one), so automation pays off.
- Online: research is shared by everyone in the world (the host's save).

---

## 5. Phases (the order we build it in)

Each phase is playable and deployable. Sizes: S = days, M = a few weeks, L = a month or two, XL = several months.

| Phase | What | Size |
|---|---|---|
| 0 | Clear the stage | S |
| A | Mining, items, inventory, building | L |
| B | Crafting, stations, the Ages 1–3, survival basics | L |
| C | The factory: power, conveyors, arms, machines (Ages 4–5) | XL |
| D | The dinosaurs: 70+ real species, taming, saddles, roles | XL |
| E | Vehicles: carts, trains, boats, the jet fighter (Age 6) | XL |
| F | The starship and the ending (Age 7) | L |
| G | The island chain | XL |
| — | Ongoing: art, sound, balance, performance, online, saves | — |

D can run alongside B and C (the dinosaurs come back in stages). The detail for each phase follows.

---

## Progression pass ✔
The goals journal runs through all seven Ages to the launch (32 goals); research costs grow each Age (8, 15, 30, 40,
50 kits) so the factory pays off; parked dinosaurs have jobs (wood, berries, ore, sand) you collect when you ride them;
castle treasure is back (kits for your next Age, bars, diamonds, eggs); a dino book; optional Hunters at night and
Hunger (berries, berry pie) in Settings.

## Set aside for now
Just building (JUST_BUILD): the Craft page, goals, Ages and tools are set aside; a broken block drops itself, anything
breaks by hand, and the hotbar shows every kind of block you have, edge to edge in as many rows as it takes (LB / RB,
the wheel or a tap to pick), with a see-through preview of where a block will go (Settings, Look).
Every dinosaur (wild herds, your own, eggs, the dino book, the night raids), the city's people, the signposts and
the map (the compass stays) and the music (sound effects stay) are switched off in `js/mode.js` (NO_DINOS, NO_FOLK, NO_SIGNS, NO_MAP, NO_MUSIC): the code is all
still there; set a flag to false to bring that part back. Your own dinosaurs stay in the save, hidden.

## Resource view ✔
Settings, Look: every block wears the look of the resource it gives (one HD picture per resource: stone grey rocks,
wood cedar bark, dirt farm soil, sand, gravel river pebbles, clay red mud, snow, leaves, wool; ores drawn on the stone
look with their colour: coal, copper, iron, gold, diamond, titanium; metal blocks as tinted plate). Machines, stations,
plants, water and glass keep their own look. It switches instantly (no rebuild).

## Mining and dinosaur numbers (the balance) ✔
A swing (about 3 a second) does 20 x the power of the right tool (hands 1, flint 2, copper 3, iron 4.5), up to 60% more
with the Mining skill. Block health and the least tool:

| Block | Health | Least tool | Hands | Flint | Copper | Iron |
|---|---|---|---|---|---|---|
| plants, leaves | 10-20 | hands | at once | | | |
| dirt, sand, gravel, glass | 60 | hands | 0.9 s | 0.5 s | | |
| wood | 240 | hands | 3.6 s | 1.8 s | 1.2 s | 0.8 s |
| stone, bricks, walls | 300-500 | flint pickaxe | no | 3-3.8 s | 2-2.5 s | 1.3-1.7 s |
| coal, copper ore | 500 | flint pickaxe | no | 3.8 s | 2.5 s | 1.7 s |
| iron ore | 600 | copper pickaxe | no | no | 3 s | 2 s |
| gold, diamond, titanium ore | 800 | iron pickaxe | no | no | no | 2.7 s |
| metal blocks, obsidian | 1000-1500 | iron pickaxe | no | no | no | 3.3-5 s |

Wild herds by distance from the city: under 330 none; 330-700 a herd in 35% of the 96-block cells, no hunters, at most
3 in a herd; 700-1250 45%, hunters 1 herd in 3; beyond (the mountains, the volcano island) 55%, hunters 1 in 2.

## Phase 0: clear the stage (S): done, except the preview site (we chose to replace the live game)

- Thrain and the questlines: set aside (switched off with one setting, `js/mode.js`, still in the code).
- Every enemy: set aside (no camps, guards, packs, bosses). The townsfolk stay.
- Castles hollowed out: outer walls, floors, stairs and lights stay; inner walls, furniture, chests and guards go.
  Every castle becomes a big empty shell to claim.
- Equipment, abilities, skills: kept for now (they'll be re-sourced from crafting in Phase B).
- **Credits audit:** every texture and sound with its licence in `CREDITS.md` (done; a credit line is in How to play).
- **Save format v2:** world edits moved from browser localStorage (5 MB limit) to IndexedDB (`js/engine/store.js`), and
  Settings → Your save: export a backup file / load a save file (done). Inventory and the rest move over in Phase A.
- **Preview site:** a second Worker (`skyforge-wilds-next`) for the overhaul, so the current game stays as it is for
  players until the overhaul is better.

**Done when:** the world has no enemies or quests, castles are empty, saves use IndexedDB, credits are listed.

---

## Phase A: mining, items, inventory, building (L)

### A1. Materials and where they are
Breaking a block gives an item. Most terrain blocks give themselves; some give something else (stone → cobblestone,
grass → dirt, leaves → sticks / seeds sometimes, ore → raw ore).

| Material | Found | Block (texture we have) | Needs tool | Use |
|---|---|---|---|---|
| Dirt, grass, sand, gravel | everywhere | Dirt, Grass, Sand, Gravel | hand | building, glass (sand) |
| Clay | river banks, lake beds | Clay | hand | bricks, kiln, pottery |
| Wood (5 kinds) | trees | Log, Pine Log, Aspen, Acacia, Jungle | hand (slow), axe | planks, sticks, fuel, charcoal |
| Stone, cobblestone | under the soil, mountains | Stone, Cobblestone | flint pick | building, furnaces, tools |
| Flint | in gravel (10% when dug) | (item only) | hand | flint tools, fire |
| Coal | veins in hills and caves | Coal Ore | flint pick | fuel, steel, power |
| Copper | veins in hills | Copper Ore | flint pick | bronze, wire |
| Tin | river beds, hills (rare) | **new: tin ore** | flint pick | bronze |
| Iron | veins in mountains, caves | Iron Ore | bronze pick | iron, steel |
| Gold | deep veins, river gold | Gold Ore | iron pick | circuits, trade |
| Sulfur | near hot springs, volcano | **new: sulfur** | iron pick | chemistry, batteries |
| Quartz | sand flats, caves | **new: quartz** | iron pick | glass, silicon (chips) |
| Bauxite | red soil plateaus | **new: bauxite** | steel pick | aluminium (jet) |
| Crude oil | seeps on the coast and desert | **new: oil seep / tar** | pump | fuel, plastic |
| Salt / lithium | salt flats (desert island) | **new: salt crust** | steel pick | batteries |
| Titanium sand | black sand beaches | **new: black sand** | steel pick | starship hull |
| Tungsten | deep caves, volcano | **new: tungsten ore** | steel pick | engines, starship |
| Diamond | very deep, rare | Diamond Ore | steel pick | drills, cutting tools |
| Ice, snow | peaks | Ice, Snow | hand | water, cooling |

**Where:** ores sit in *veins* (blobs of 4–40 blocks) placed by depth and region, generated in the chunk worker like
the rest of the world (a few noise fields per ore). Rules of thumb: coal and copper common and shallow; iron in the
mountains and below the valley; gold and diamond deep; the special Age 6–7 materials only in special places
(coast, peaks, other islands). Caves and the dwarven halls become the way into the deep.

**New textures needed** (CC0 or our own): tin ore, sulfur, quartz, bauxite, oil seep / tar, salt crust, black
sand, tungsten ore. Later: machine faces, conveyor belts (animated), pipes, wires, metal panels, hull plating.

### A2. Mining
- **Hardness** per block (dirt 0.5, wood 2, stone 3, ores 4–8, obsidian 25) and **tool power** (hand 1, flint 2,
  bronze 3, iron 4, steel 6, diamond drill 10). Time to break = hardness ÷ tool power ÷ (1 + skill bonus) seconds.
- Some blocks need a minimum tool tier (iron ore needs bronze).
- Tools wear out (durability) and can be repaired at the workbench.
- **Feel:** cracks grow on the block, a little shake, a sound per material, the item pops out and flies to you.
- **Keep the world's shape:** the city, castles and roads are breakable (they're yours to change) but the dwarven
  halls' sealed door and other special blocks are not.
- New skill: **Mining** (faster mining).

### A3. Items and inventory
- An **item** is anything you carry: blocks, raw materials, tools, food, parts, saddles. Each has an id, a name, an
  icon, a stack size (blocks and materials 100, tools 1, food 20), and optional data (durability).
- **Inventory:** 40 slots + the hotbar (9 slots). Slot 1 stays your torch.
- **Containers:** chests (24 slots), later bigger ones. They keep what's in them in the save.
- **Inventory screen** (controller first): left, your character and gear (we keep the Elden Ring-style screen);
  right, the inventory grid, then a **Craft** tab (Phase B). A / tap to pick up and place, X / long-press to split.
- Dropping an item puts it on the ground (it stays 5 minutes).

### A4. Building
- Select a block in the hotbar, see a **ghost** of where it goes, place with the use button.
- Rotate (R / Y / two-finger tap) for stairs, slabs, logs, machines.
- Break your own blocks to get them back.
- Building aids (later in A): pick block (copy what you look at), fill a line, undo the last 10 placements.
- **Claiming:** none for now (co-op). Online, every placement goes through the host (blocks already sync).
- New skill: **Building** (faster placing, longer reach).

### A5. Tech notes
- New files: `js/items.js` (the item table), `js/engine/inventory.js` (grows into stacks and slots), `js/engine/
  mining.js`, `js/engine/build.js`.
- World edits already save per chunk; move them into IndexedDB (Phase 0).
- The chunk worker adds ore veins; `paths_pre` is unaffected (no terrain shape change).

**Progress:** ore veins (coal, copper, iron, gold, diamond) ✔ · mining by holding attack, hardness by material ✔ ·
drops (stone → cobblestone, grass → dirt) ✔ · hotbar slots 3–9 hold blocks ✔ · placing (right click / LT / 🛡 / E) ✔ ·
🧱 Blocks list on the pause menu ✔ · Mining and Building skills ✔. Items that aren't blocks (flint from gravel, sticks from
leaves, coal and raw ore from ore) ✔ · 🔨 Craft list (planks, sticks, flint pickaxe / axe / shovel) ✔ · tools used by
themselves (faster mining; ore needs a pickaxe) ✔ · 🧺 Inventory list ✔. Stations: workbench (Wood Table Large) and furnace ✔ · smelting
(raw ore + coal / charcoal → bars, sand → glass, cobble → stone) ✔ · copper and iron tools ✔ (bronze waits for a tin ore
texture) · gold and diamond need an iron pickaxe ✔. Ore on the surface too (outcrops with gravel round them; no need to dig) ✔. Barrels you can fill (E / A / tap) ✔ · clay along the water, smelted into bricks ✔. The Ages 1 → 4 with a research table (Bookshelf) and kits
(Stone Tablet, Copper Seal, Iron Gear Kit) ✔ · recipes locked by Age ✔ · tool wear ✔ · blocks face you when placed ✔ ·
slabs, stone bricks, lamps ✔. Still to do: stack limits, crafting time, food (later, maybe a setting).

**Done when:** you can mine everything, carry stacks, build a house from what you mined, and it's saved.

---

## Phase B: crafting, stations, Ages 1–3, survival basics (L)

### B1. Crafting
- **Hand crafting:** a list of recipes you can make anywhere (sticks, planks, flint tools, torch, campfire,
  workbench). Each recipe shows what it needs and how many you have; greyed out if you can't.
- **Stations:** stand near one to see its recipes too. Crafting takes time (0.5–5 s), and you can queue up to 10.
- **Recipe data:** `{ id, makes: [item, n], needs: [[item, n]…], station, time, age }` in `js/recipes.js`.
- Recipe book: every recipe you've unlocked, searchable; new ones flash.

### B2. Stations (Ages 1–3)
| Station | Age | What it does |
|---|---|---|
| Campfire | 1 | cook food, light, warmth; makes charcoal from wood |
| Workbench | 1 | tools, building blocks, chests, simple saddle |
| Kiln | 2 | clay → bricks, sand → glass, pottery |
| Bloomery | 2 | smelt copper and tin (charcoal fuel) → bronze |
| Research table | 1–3 | consumes research kits to unlock the next Age |
| Forge + anvil | 3 | iron, steel, armour, rails, big saddles, gears and plates |
| Wind mill | 3 | first automation: grinds grain, pumps water (no power network yet) |

### B3. Survival (light)
- **Health** (we have it) and **Food**: food slowly drops; low food stops healing and slows you. Eat berries,
  cooked meat (from hunting), fish, crops (later). No thirst. No temperature until the ice island.
- **Night:** darker, more predators about (Phase D), your torch and campfires matter.
- **Death:** you drop your inventory where you died (a marker on the map); you wake at your bed (craftable) or the
  city.

### B4. What stays and what changes
- **Equipment:** found loot goes; armour and weapons are crafted (bronze sword, iron armour…) and keep the same
  equip screen. Rarity becomes quality from your skill.
- **Abilities** (whirlwind etc.): kept, unlocked by skills as now.
- **Skills:** keep, add Mining, Building, Crafting, Taming, Engineering, Piloting.
- **The city:** a safe hub with traders (buy seeds, sell surplus) instead of quests.

**Done when:** you can go from bare hands to steel tools and a stone-and-brick base, researching Ages 1 → 3.

---

## Phase C: the factory (XL)

Factorio-style automation in a voxel world: machines are blocks, belts run along the ground (and up and down),
arms move items between them, and power and fluids flow through networks.

### C1. Moving items
| Thing | Age | Detail |
|---|---|---|
| **Conveyor** | 4 | 1 block, one direction, carries items (one lane). Basic 4 items/s, fast 8, express 16. Runs flat, up and down slopes (as stairs), and round corners automatically. |
| **Underground conveyor** | 4 | goes under up to 6 blocks (roads, walls). |
| **Splitter / merger** | 4 | splits a belt in two, or joins two; filter by item. |
| **Loader arm** | 4 | picks items from a belt, chest or machine and puts them into the next one. Speeds 1 / 2 / 4 items/s; a filtered arm takes only what you set. |
| **Chute** | 3 | gravity only: items slide down into the block below (cheap, no power). |
| **Mine cart + rails** | 3 | carries 100 items between two stations; later full **trains** (Age 4) with stations, signals, schedules. |
| **Flying couriers** | 6 | small drones fly items between request chests and supply chests in an area. |

### C2. Machines
| Machine | Age | Power | Input → output |
|---|---|---|---|
| Stone furnace | 3 | fuel | ore → ingot (3 s) |
| Powered furnace | 4 / 5 | steam / electric | ore → ingot (1.5 s) |
| Crusher | 4 | power | ore → crushed ore (×1.5 ingots) |
| Drill rig | 4 | power | mines the ore vein under it (0.5 items/s); upgrades 2× |
| Saw mill | 4 | power | logs → planks, sticks |
| Assembler | 5 | electric | any recipe set on it (gears, wire, circuits, kits, parts…) |
| Pump / offshore pump | 4 | power | water, crude oil |
| Boiler + steam engine | 4 | fuel | water → steam → power |
| Generator | 5 | fuel / steam | power |
| Solar panel, battery | 6 | — | power by day, store it |
| Refinery | 5 | electric | crude oil → fuel oil, kerosene (jet fuel), tar |
| Chemistry plant | 5 | electric | plastic, sulfur acid, batteries, rocket fuel, oxygen |
| Electrolyser | 6 | electric | water → hydrogen + oxygen (rocket) |
| Research station | 4–7 | power | research kits → research |

### C3. Networks
- **Power:** machines connect to **poles** (wires drawn between them, 8 blocks reach) or touch each other. Each
  network adds up what's made and what's used; if short, everything slows evenly. A power screen shows the graph.
- **Fluids:** pipes (and underground pipes) carry water, steam, oil and fuels; pumps push. Kept simple: each pipe
  network is one tank with a level, not full fluid physics.
- **Logic (later):** simple wires with conditions (turn on when the chest has under 100 iron), to keep it
  understandable.

### C4. Building factories (UI)
- **Build mode:** a ghost preview, rotate, drag to lay a line of conveyors or poles, copy / paste a group of machines
  (blueprints), undo.
- **Inspect:** look at any machine to see what it's doing, its input and output, and what it's missing.
- **Controller:** build mode on a button; the right stick moves the cursor across the grid in front of you.
- **Touch:** a build bar with rotate, drag-to-draw, done.
- Production stats screen: items per minute made and used.

### C5. How it runs (tech)
- A fixed-rate **simulation** (20 ticks a second) separate from drawing. Each machine is an *entity* with a small
  state (inputs, outputs, progress, power). Entities live with their chunk.
- **Belts** are simulated as lines (a run of belt is one object with item positions on it), not block by block, so
  thousands of items are cheap. Items on belts are drawn with instancing (one draw for all items of a kind).
- **Far away:** chunks you're not near keep running in a cheap mode (counting rates, not moving every item), so
  the factory keeps working while you explore.
- **Online:** the host runs the factory; others send "place / remove / configure" and receive the state of nearby
  machines (like the enemies today).
- **Saves:** entities saved per chunk in IndexedDB with the world edits.
- Budget: 5,000 machines and 20,000 belt blocks at 60 fps on a mid-range laptop; phones run the sim at lower rate.

**Progress (first part):** Conveyor Belt, Loader Arm, Drill Rig, Smelter as real blocks with our own textures ✔ ·
a 10-steps-a-second simulation (`js/engine/factory.js`) ✔ · items drawn riding the belts, scrolling arrows ✔ · barrels feed
and take from it ✔ · unlocked in the Steam Age ✔ · saved in IndexedDB ✔. Power: Steam Engine (coal / charcoal), Power Poles with wires,
machines slow down evenly when short ✔ · Splitter ✔ · Assembler (any workbench recipe; parts: iron gear, copper wire,
circuit) ✔ · machine info when you look at one, E / A / tap to fuel, load or set a recipe ✔. Research by machine (kits fed into a research
table) ✔ · Steam Valve Kit → the Spark Age ✔. Underground belts ✔ · water: Pump, Pipes ✔ · the Spark Age:
Generator (fuel + water, 20 power), Electric Smelter, Electric Drill ✔ · online: the host's game runs the machines, joined players see them
(twice a second) and what they place, take, load or set goes to the host ✔. Still to do: the Spark Age (generator, electric machines), online sync.

**Done when:** an automated line takes ore from drills to furnaces to assemblers and makes research kits on its
own, powered by steam, and keeps going while you're away.

---

## Phase D: the dinosaurs (XL)

### D1. Body plans (built from blocks in code, like today)
| Plan | Shape | Examples |
|---|---|---|
| Small biped | long legs, long tail, small arms | Compsognathus, Velociraptor, Gallimimus |
| Large biped | big head, short arms | Tyrannosaurus, Allosaurus, Giganotosaurus |
| Sail-back | biped with sail / crocodile snout | Spinosaurus, Baryonyx |
| Sauropod | quadruped, long neck and tail | Brachiosaurus, Diplodocus, Argentinosaurus |
| Ornithopod | walks on 2 or 4, crests, beaks | Parasaurolophus, Iguanodon, Edmontosaurus |
| Ceratopsian | quadruped, frill and horns | Triceratops, Styracosaurus |
| Thyreophoran | plates, spikes, club tail | Stegosaurus, Ankylosaurus |
| Dome-head | biped, thick skull | Pachycephalosaurus |
| Pterosaur | wings, crest, flies | Pteranodon, Quetzalcoatlus |
| Marine | flippers or fish tail | Plesiosaurus, Mosasaurus, Ichthyosaurus |
| Crocodilian / lizard | low, sprawling | Sarcosuchus, Deinosuchus, Megalania |
| Big mammal | quadruped, fur, tusks / horns | Woolly mammoth, Woolly rhinoceros, Megatherium |
| Predator mammal | quadruped hunter | Smilodon, Dire wolf, Arctodus |
| Big bird | biped bird | Terror bird, Moa, Gastornis, Dodo |
| Giant bug / snake | segments | Arthropleura, Meganeura, Titanoboa |

Each plan has parameters (size, neck length, tail, leg length, head shape, colours, patterns) so one plan makes many
species. Species get their own colours and markings (not copied from any game).

### D2. The species list (first 70, all real animals)
Temper: **calm** (ignores you), **shy** (runs), **defends** (fights if you get close or hit it), **hunter** (hunts
you). Tame: **feed** (approach calmly, feed what it likes, its trust fills), **weaken** (wear it down, then feed it
while it's down: what we have today), **raise** (only from an egg). Saddle: the Age you need for its saddle.

| Species | Plan | Size | Home | Temper | Tame | Good for | Saddle |
|---|---|---|---|---|---|---|---|
| Compsognathus | small biped | tiny | valley | shy | feed | picks up items, a pet | — |
| Dodo | big bird | tiny | valley | calm | feed | eggs (food) | — |
| Microraptor | small biped | tiny | forests | shy | feed | glides with you (shoulder pet) | — |
| Gallimimus | small biped | M | valley plains | shy | feed | fastest early mount | 1 |
| Ornithomimus | small biped | M | valley plains | shy | feed | fast mount | 1 |
| Hypsilophodon | ornithopod | S | forests | shy | feed | — (food) | — |
| Psittacosaurus | ceratopsian | S | valley | calm | feed | gathers berries | — |
| Protoceratops | ceratopsian | S | desert | defends | feed | digs sand / clay | — |
| Coelophysis | small biped | S | river banks | hunter | weaken | pack hunter | — |
| Dilophosaurus | small biped | M | forests | hunter | weaken | guard | — |
| Velociraptor | small biped | S | hills | hunter | weaken | pack mount (small) | 2 |
| Deinonychus | small biped | M | hills, cliffs | hunter | raise | climbing mount | 3 |
| Utahraptor | small biped | M | badlands | hunter | weaken | fast fighter mount | 2 |
| Troodon | small biped | S | night forests | hunter (night) | weaken | night vision pet | — |
| Oviraptor | small biped | S | nests | shy | feed | carries eggs safely | — |
| Therizinosaurus | large biped | L | forests | defends | feed | harvests wood and fibre fast | 3 |
| Iguanodon | ornithopod | L | valley | defends | feed | carries, runs on 2 or 4 | 2 |
| Parasaurolophus | ornithopod | L | lakes | shy | feed | early mount, warning call | 1 |
| Edmontosaurus | ornithopod | L | plains | calm | feed | carries | 2 |
| Corythosaurus | ornithopod | L | plains | calm | feed | carries | 2 |
| Maiasaura | ornithopod | L | nesting grounds | defends | feed | better eggs, carer | 2 |
| Pachycephalosaurus | dome-head | M | hills | defends | feed | breaks rock (mining mount) | 2 |
| Stygimoloch | dome-head | S | hills | defends | feed | breaks stone | — |
| Triceratops | ceratopsian | L | plains | defends | feed | strong mount, pushes trees | 2 |
| Styracosaurus | ceratopsian | L | badlands | defends | feed | breaks ore (mining) | 3 |
| Pachyrhinosaurus | ceratopsian | L | cold plains | defends | feed | calms the herd near it | 3 |
| Chasmosaurus | ceratopsian | L | plains | calm | feed | carries | 2 |
| Stegosaurus | thyreophoran | L | forests | defends | feed | harvests plants, tail defence | 2 |
| Kentrosaurus | thyreophoran | M | scrub | defends | feed | guard (spikes) | — |
| Ankylosaurus | thyreophoran | L | rocky hills | defends | feed | **mines ore** (club tail) | 3 |
| Euoplocephalus | thyreophoran | L | rocky hills | defends | feed | mines stone | 3 |
| Sauropelta | thyreophoran | M | forests | defends | feed | tank | — |
| Allosaurus | large biped | L | hills | hunter | weaken | fighter mount | 3 |
| Ceratosaurus | large biped | L | swamps | hunter | weaken | fighter | 3 |
| Carnotaurus | large biped | L | plains | hunter | weaken | very fast charger | 3 |
| Baryonyx | sail-back | L | rivers | hunter | weaken | catches fish, swims | 3 |
| Suchomimus | sail-back | L | rivers | defends | weaken | fishing | 3 |
| Spinosaurus | sail-back | XL | rivers, coast | hunter | weaken | swims, fights in water | 4 |
| Yutyrannus | large biped | L | snow | hunter | weaken | roar boosts allies | 4 |
| Albertosaurus | large biped | L | plains | hunter | weaken | fast hunter | 3 |
| Tarbosaurus | large biped | XL | desert | hunter | weaken | fighter | 4 |
| Tyrannosaurus | large biped | XL | far valley | hunter | weaken | the strongest land fighter | 4 |
| Giganotosaurus | large biped | XL | volcano island | hunter | raise | boss-class | 5 |
| Megaraptor | large biped | L | jungle | hunter | weaken | claw fighter | 4 |
| Brachiosaurus | sauropod | XL | open forest | calm | feed | carries a platform (a moving base) | 4 |
| Diplodocus | sauropod | XL | plains | calm | feed | carries many, tail whip | 3 |
| Apatosaurus | sauropod | XL | plains | calm | feed | carries | 3 |
| Mamenchisaurus | sauropod | XL | jungle | calm | feed | reaches treetops (harvests) | 4 |
| Argentinosaurus | sauropod | XXL | far plains | calm | feed | the biggest walking base | 5 |
| Pteranodon | pterosaur | M | sea cliffs | shy | feed | first flying mount | 3 |
| Dimorphodon | pterosaur | S | coast | defends | feed | shoulder pet, fishes | — |
| Rhamphorhynchus | pterosaur | S | coast | shy | feed | fishes for you | — |
| Tapejara | pterosaur | M | jungle | shy | feed | flies with a passenger | 4 |
| Quetzalcoatlus | pterosaur | XL | peaks | shy | raise | carries cargo by air | 5 |
| Ichthyosaurus | marine | M | sea | shy | feed | fast swimming mount | 4 |
| Plesiosaurus | marine | L | sea | defends | feed | swimming mount | 4 |
| Elasmosaurus | marine | XL | open sea | calm | feed | carries a raft | 5 |
| Liopleurodon | marine | XL | deep sea | hunter | weaken | sea fighter | 5 |
| Mosasaurus | marine | XXL | deep sea | hunter | raise | the sea's strongest | 6 |
| Archelon (giant turtle) | marine | L | beaches | calm | feed | slow, very tough | 4 |
| Dunkleosteus (armoured fish) | marine | L | reefs | hunter | — | — (danger) | — |
| Sarcosuchus | crocodilian | XL | rivers | hunter | weaken | swamp mount | 4 |
| Deinosuchus | crocodilian | XL | swamps | hunter | weaken | water ambusher | 4 |
| Megalania | crocodilian | L | desert island | hunter | weaken | climbs rocks | 4 |
| Dimetrodon | crocodilian (sail) | M | swamps | defends | feed | keeps a base warm | 3 |
| Woolly mammoth | big mammal | XL | ice island | defends | feed | carries, pushes snow, warmth | 4 |
| Woolly rhinoceros | big mammal | L | ice island | defends | feed | charger | 4 |
| Megatherium (giant sloth) | big mammal | L | jungle | calm | feed | harvests trees | 4 |
| Paraceratherium | big mammal | XL | grasslands | calm | feed | carries a platform | 5 |
| Doedicurus | big mammal | M | ice island | defends | feed | mines stone (club tail) | 4 |
| Megaloceros (giant elk) | big mammal | L | forests | shy | feed | fast mount | 3 |
| Smilodon | predator mammal | L | grasslands | hunter | weaken | fast fighter | 4 |
| Dire wolf | predator mammal | M | forests | hunter (packs) | weaken | pack hunter | 3 |
| Arctodus (short-faced bear) | predator mammal | L | ice island | hunter | weaken | strong fighter | 4 |
| Terror bird (Phorusrhacos) | big bird | M | plains | hunter | weaken | fast runner | 3 |
| Moa | big bird | L | valley | shy | feed | tall runner | 2 |
| Gastornis | big bird | L | forests | defends | feed | — | 2 |
| Meganeura (giant dragonfly) | bug | S | swamps | shy | — | — (ambience) | — |
| Arthropleura | bug | L | jungle | defends | — | — (danger) | — |
| Titanoboa | snake | XL | jungle rivers | hunter | — | — (danger) | — |

(The list grows: there are hundreds of real species to draw from.)

### D3. Behaviour
- Simple AI per temper: graze / wander / flock, flee, defend a space, hunt (with packs for some), sleep at night
  (most) or hunt at night (some). Herds move between feeding spots.
- **Food web:** hunters hunt the shy and calm ones (and you); this makes the world feel alive.
- Spawning by region and time of day, capped per area, and despawning far away (like today's camps).
- Bosses (the "alpha" of a species): rare, bigger, glowing markings, better drops; no story bosses.

### D4. Taming, saddles, roles
- **Feed:** approach slowly (sneaking helps), offer its food, trust fills; scaring it resets. Herbivores.
- **Weaken:** today's method, for hunters.
- **Raise:** steal an egg, hatch it near warmth (campfire, Dimetrodon, a heater), feed the baby.
- Saddles are crafted at the station of their Age; small ones in the Flint / Bronze Age, flying saddles from Iron.
- **Roles** use the inventory: harvesters fill their own bags (wood, stone, ore, berries) when you ride them or set
  them to "gather here"; carriers carry chests; a few can turn a **treadmill** for early power (Age 3).
- Commands: follow, stay, guard, gather here, attack my target.
- **Breeding** (later): pairs make eggs; babies inherit stats.

### D5. Tech
- `js/engine/dinos.js` grows into `species.js` (data), `bodies.js` (the plans), `ai.js` (behaviours). Today's 9
  species become the first entries.
- Animals are entities like machines (host-simulated online), with level of detail: far ones are simple boxes.

**Progress (first part):** 16 species as wild herds (7 new: Compsognathus, Dilophosaurus, Iguanodon, Brachiosaurus,
Diplodocus, Allosaurus, Styracosaurus) spread by where they live ✔ · tempers: calm, shy (run; sneak up), defend, hunt ✔ ·
taming plant-eaters by feeding berries (trust grows with size) ✔ · hunters by wearing them down ✔ · herds run by the
host online ✔ · Ice Age mammals (Woolly Mammoth, Woolly Rhinoceros, Smilodon, Dire Wolf: tusks, trunk, sabre
teeth, ears, humps) ✔ · nests with eggs by plant-eater herds, hatched at a furnace ✔. Pterosaurs ✔ (Pteranodon and Quetzalcoatlus:
tame with berries, ride, JUMP takes off, fly where you look, touch down to land). Babies ✔ (eggs hatch into a baby that follows you and
grows up in about 15 minutes, berries speed it up, rideable once grown). Swimmers ✔ (Elasmosaurus: pairs float in deep water,
tame with berries, ride it along the surface, fast in water, slow on land). Still to do: more swimmers (Mosasaurus), roles (harvesting,
carrying), saddles by Age, a food web (hunters chasing herds).

**Done when:** the valley, hills and coast are full of animals going about their lives; you can tame and ride at
least one of each plan, and use harvesters to gather.

---

## Phase E: vehicles and the jet fighter (XL)

### E1. On the ground and the water
- **Mine carts** (Age 3), **trains** (Age 4: locomotive, wagons, stations, signals, schedules).
  **Progress:** rails (Iron Age, laid the way you face, bends and one-block slopes), mine cart (Iron Age), locomotive
  (Steam Age, burns coal) ✔: drive forward / back along the track, packing up, online ✔. Still to do: wagons, stations, signals.
- **Boats:** raft (Age 1), sail boat (Age 2), steam boat (Age 4), motor boat (Age 5).
  **Progress:** raft (by hand), sail boat (Copper Age), motor boat (Spark Age, burns coal or charcoal) ✔: put on water,
  RIDE gets in, steer where you look; hold MINE on a parked jet or boat to pack it up ✔ · online: others see your jet or boat ✔. Still to do: steam boat.
- **Ground vehicles** (Age 5): a buggy and a truck (enter / exit, drive, carry items).

### E2. The jet fighter (Age 6)
- **Built** at the Hangar from parts made in the factory: airframe (aluminium), two jet engines (tungsten, steel),
  avionics (circuits), canopy (glass), landing gear, fuel tank. Painted in your colours.
- **Fuel:** kerosene from the refinery. Refuel at a fuel station by the runway.
- **Runway:** you build it (flat, long enough); take-off and landing on any flat, long ground also works, badly.
- **Flight model** (light simulator, not a full one):
  - Thrust from throttle (0–100%, afterburner above 90%).
  - Lift grows with speed squared and angle of attack; **stall** past a critical angle or below stall speed.
  - Drag (more with gear down, flaps, afterburner); gravity.
  - Pitch / roll / yaw rates limited by speed; a little auto-trim so it's flyable with a gamepad.
  - Ground effect near the runway, brakes, nose-wheel steering.
  - Assists (on by default, can be turned off): stall warning, auto-level, landing guide.
- **Views:** cockpit (first person, with real instruments: speed, altitude, heading, attitude, throttle, fuel,
  gear and flaps) and third person chase camera. Switch any time.
- **Controls:**
  - Controller: left stick pitch / roll, triggers throttle down / up, bumpers yaw, A gear, X flaps, B brakes,
    Y switch view, D-pad trim.
  - Keyboard / mouse: mouse or W / S pitch, A / D roll, Q / E yaw, Shift / Ctrl throttle, G gear, F flaps,
    V view.
  - Touch: a tilt or on-screen stick, a throttle slider, buttons for gear and view.
- **Weapons:** none at first (it's a way to explore and travel). Maybe tranquilliser darts for taming from the air.
- **The world at jet speed:** the far landscape (`farland.js`) and far structures already draw the whole island;
  chunks are loaded ahead along the flight path, the view distance grows with height, and when you're high only far
  detail is drawn. Top speed is set to what streaming can keep up with (about 250 m/s at height).
- **Online:** other players see your jet; a two-seater variant later.

### E3. Earlier flyers
- Pterosaur riding (Phase D) teaches flying with the same controls, slower and simpler.
- A glider (Age 3) and a propeller plane (Age 5) bridge the gap to the jet.

**Progress:** first version ✔: the Sky Age (6 Flight Kits at the research table), jet engines, airframe and the jet
at the workbench, jet fuel at the furnace. Put the jet down on flat ground, RIDE / F / X gets in and out. It flies where
you look; forward / back is the throttle. Stall below 26 m/s, crash if you hit something or land too steep or fast,
fuel refills from your Bag. Still to do: aluminium and kerosene (the full parts chain), cockpit view and instruments,
(online: others see your jet ✔ · packing it up: hold MINE on it ✔).

**Done when:** you build a runway and a jet from your factory's parts, take off, fly anywhere on the island in
cockpit or chase view, and land again.

---

## Phase F: the starship and the ending (L)

- **The launch site:** a launch pad (concrete, steel, a flame trench), an assembly tower, fuel lines (rocket fuel
  and liquid oxygen from the chemistry plant and the electrolyser).
- **The starship** is assembled in stages at the tower, each a big factory goal:
  1. Hull sections (titanium plates, from black-sand beaches and the volcano island)
  2. Engines (tungsten, advanced alloys)
  3. Guidance computer (advanced circuits, quartz silicon)
  4. Life support (batteries, oxygen, food stores)
  5. Heat shield (ceramics from the desert island)
  6. Fuel (a full load: tens of thousands of units, the final automation test)
- **Launch:** a countdown, the engines light, the tower falls away; you watch from the cockpit or a chase view as the
  sky darkens (`sky.js` already has the stars, the Milky Way and the moon), the island shrinks, then the planet.
- **The ending:** a short sequence in orbit, then the credits, with your stats (time played, blocks mined, items
  made, animals tamed, distance flown).
- **After:** keep playing in the same world (the factory, the animals), and a hook for "what's next" (another planet
  is a future project, not promised).

**Progress:** first version ✔: the Star Age (8 Star Kits), a Launch Pad, six stages loaded at the pad (hull plates,
rocket engines, guidance computer, life support, heat shields, rocket fuel; the rocket and its tower grow on the pad),
press twice to launch: a countdown, lift-off with a chase camera, the sky turning to night, then the ending with your
stats and credits, and you keep playing (build another any time). Still to do: titanium, tungsten and the far-island
materials, an orbit scene, online (friends watch the launch).

**Done when:** a player can go from the Star Age research to a launch and the ending.

---

## Phase G: the island chain (XL)

**Progress:** the first new island ✔: a volcano island about a kilometre off the east coast (a beach, forest on the
lower slopes, a cone of dark rock and obsidian, a crater of lava), with its own herds (pterosaurs, small hunters,
ankylosaurs). Reach it by boat, jet or pterosaur. Its own materials ✔: titanium ore in the cone (iron pickaxe; titanium bars go into
hull plates and rocket engines, so the starship needs the island), sulphur round the crater (cheap rocket fuel), black
sand beaches (smelts into obsidian glass for the guidance computer). Still to do: more islands, docks.

- **This island** stays the start: the valley, the city, the ring of mountains, the coast.
- **New islands** beyond the sea, each its own place with its own seed: terrain shape, colours, plants, animals and
  ores.

| Island | Look | Animals | Materials |
|---|---|---|---|
| Home island (now) | valley, ring mountains, coast | the starter species | coal, copper, iron, gold |
| Desert island | dunes, mesas, salt flats, oases | Protoceratops, Tarbosaurus, Megalania | salt / lithium, ceramics clay, oil |
| Jungle island | tall forest, rivers, waterfalls | sauropods, Megatherium, Titanoboa | rubber, quartz, rare woods |
| Ice island | glaciers, tundra, hot springs | mammoths, woolly rhinos, Arctodus | sulfur (springs), cold storage |
| Volcano island | black sand, lava, ash | Giganotosaurus | titanium sand, tungsten, obsidian |
| Reef islands | atolls, lagoons | marine reptiles, Archelon | coral, pearls, fish |

- **Travel:** boats, flying mounts, the jet. Each island has a dock and a place to land.
- **Tech:** the world becomes a set of island "centres", each with its own terrain recipe (today's `terrain.js` is
  the first). The sea between them is the far sea plane. Chunks load near you as now; the map shows every island
  you've seen.

---

## 6. Online play (all phases)

- Today: host and join with a room code; the host runs the world; reconnects by itself; enemies scale with players.
- The host runs: the world edits, machines, belts, animals, vehicles, research. Others send actions (mine, place,
  configure, ride) and get the state near them.
- Each player has their own inventory and skills (saved with the host's world, so they're there next time).
- Up to 4 players. Later: a "world server" option (a Durable Object holding a world, so you can play without the host
  being online). That's a big step; later.

## 7. Saving

- IndexedDB per world: world edits (per chunk), entities (machines, animals, vehicles), research, players.
- Autosave every minute and on pause; three save slots; export / import a save file (backup, move devices).
- Version numbers on saves, with upgrade code for old saves.

## 8. Controls (summary of new actions)

| Action | Keyboard / mouse | Controller | Touch |
|---|---|---|---|
| Mine / attack | left click (hold) | RT (hold) | ⚔ (hold) |
| Place / use | right click | LT (in build mode) | tap the ghost |
| Rotate | R | Y (in build mode) | ⟳ button |
| Inventory / craft | Tab / I | View | 🎒 on the pause menu |
| Build mode | B | D-pad ↓ (hold) | 🔨 button (build mode only) |
| Pick block | middle click | R3 (in build mode) | long-press |
| Vehicle in / out | F | X | RIDE |

Button room on phones is precious: new on-screen buttons appear only in the mode that needs them (build mode,
vehicles), never on the main play screen.

## 9. Art and sound

- Textures: our photo textures for nature and buildings; new ones for ores, metals, machines, belts, pipes, hull
  plating (CC0 sources or made by us, listed in `CREDITS.md`).
- Machines: built from textured blocks with a few moving parts (arms, wheels, belts with moving texture).
- Animals: block bodies with per-species colours and patterns; walk, run, swim, fly animations.
- Sound: synthesized where we can (as the weather is now), plus CC0 recordings: mining per material, machines,
  belts, animals (made-up voices, not recordings from any game), the jet, the launch.

## 10. Performance targets

- 60 fps on a mid-range laptop and a recent phone with view distance on Auto.
- Factory: 5,000 machines and 20,000 belt blocks; far-away factory runs in a cheap mode.
- Animals: up to 150 near you, simple far versions beyond.
- Jet: the world keeps up at top speed (streaming ahead, lower detail when high).
- Memory: under 1.5 GB on desktop, 800 MB on phones.

## 11. How we work

- **Branches:** the overhaul is built on its own branch (`overhaul`), merged to `main` when a phase is ready.
- **Preview site:** `skyforge-wilds-next` (a second Worker) shows the overhaul while the current game stays live.
- **Repo:** stays a folder in `sites` until it passes ~100 MB of assets, then moves to its own repo.
- **Each phase:** detail it here first, then build it in small working steps, each tested and deployed to the
  preview.
- **Tests:** headless checks for generation (ores, castles), the simulation (a factory runs the same every time),
  saves (old saves load), online (two browsers).

## 12. Open questions

1. The game's name: keep "Skyforge Wilds" or a new one for the overhaul?
2. The city: a safe hub with traders, or empty too?
3. Hunger: on (light), or off for a relaxed mode? (Could be a world setting.)
4. Death: drop your inventory (harder) or keep it (relaxed)? (A world setting.)
5. Phones: full factory building on touch, or a simpler version?
6. When the current game and the overhaul differ, which one is "live" for players?
