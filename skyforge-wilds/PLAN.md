# Skyforge Wilds: the overhaul plan

Survive on a world of dinosaurs and empty castles. Mine, build and tame your way up through the Ages, from flint
tools to a jet fighter, then build a starship and leave the planet.

Each phase below is playable and deployable on its own. The world we have (valley, ring of mountains, coast, city,
castles) stays; this changes what you do in it.

## Ground rules
- **Our own game, not a copy.** Game ideas (survival, mining, crafting, taming, tech tiers, voxel building, a rocket
  ending) are free to use. Names, art, characters and invented creatures are not. So:
  - Real prehistoric animals only (T. rex, Spinosaurus, Triceratops, mammoths…). No invented creatures from other games.
  - Our own names: no "Tek", "Element", "Obelisk", "The Island", "Survivor", "Ascension"; no "Redstone", "Nether",
    "Ender"; no 3×3 crafting grid; crafting is a list menu.
  - Our own textures (the photo textures we have, plus new ones we make or that are free to use).
  - A quick check with an IP lawyer before ever selling it.
- **Controller, keyboard and touch** for everything, as now. Online play keeps working (the host runs the world).
- **Use all our textures**, and add more where a material needs one (ores, metals, machines, glass, hull plating).

## Phase 0: clear the stage (now)
- Thrain and the questlines set aside (switched off, kept in the code in case we want them back).
- All enemies set aside: no camps, guards, packs or bosses. The townsfolk stay.
- Castles hollowed out: walls, floors and stairs only, no chests or guards. Empty shells to claim and build in.

## Phase A: mining and building (the foundation)
- Breaking a block gives you that resource: stone, wood, clay, sand, and ores in mountains and caves.
- Tools: hand → flint → bronze → iron → steel; better tools mine faster and can break harder blocks.
- The hotbar holds blocks again (slots 3–9), with stacks; you place what you've mined.
- Inventory with stacks; crafting from a simple list (pick a recipe, see what it needs, craft).
- Your builds are saved (block edits already save per chunk) and shared online.

## Phase B: the Ages and crafting stations
| Age | Station | Unlocks |
|---|---|---|
| Flint Age | (by hand) | flint tools, campfire, wooden building blocks |
| Bronze Age | Workbench, kiln | bronze tools, bricks, doors, chests, saddles for small dinosaurs |
| Iron Age | Forge | iron and steel, armour, rails, bigger saddles |
| Steam Age | Steam engine | machines, pumps, boats |
| Spark Age | Generator | electric light, motors, radio |
| Sky Age | Hangar | the jet fighter |
| Star Age | Launch pad | the starship |

Each Age needs materials from somewhere harder: deep caves, the coast, mountain peaks, the far islands.

## Phase C: the dinosaurs
- Dinosaurs are built from blocks in code, so adding species is mostly data. A few body plans: biped hunter, sauropod,
  horned, plated / armoured, flyer (pterosaurs), swimmer (marine reptiles), Ice Age mammals, terror birds.
- A list of 60–80 real species: where they live, how they behave (calm / skittish / hunter), how they're tamed, what
  they're good for (carry, harvest, fly, swim, fight), and which Age their saddle needs.
- Wild dinosaurs come back here (not the old enemies). Rideable flyers come before the jet.

## Phase D: the jet fighter
- Built at the Hangar. Flight that feels like a light simulator: thrust, lift from speed, stalls, pitch / roll / yaw.
- Cockpit view with instruments, or a third-person chase view. Controller, keyboard and touch controls.
- The hard part: the world loads in chunks and a jet outruns them. Use the far landscape view and load ahead along
  the flight path.

## Phase E: the starship (the ending)
- Build the launch pad, gather rare parts from across the world, build the ship.
- Launch: climb through the sky into space (the night sky already has the stars and the moon), then the ending.

## Phase F: the island chain (later)
- This island first; then a desert island, a jungle island, an ice island…, each with its own dinosaurs and ores.
- Travel by boat, flyer or jet.

## Open questions
- A preview site for the overhaul, so the current game can stay live meanwhile?
- Does it grow past ~100 MB (models, sounds)? Then it moves to its own repo.
