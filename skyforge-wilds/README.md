# Skyforge Wilds

A voxel world in the browser (three.js, drawn with WebGPU where the browser has it): a bowl of snowy mountains around the White City, ~70 valley places, dwarven
mountain halls, a coast beyond the mountains, and online play. It is being overhauled into a survival, building and
automation game (mine, build, tame real dinosaurs, automate, fly a jet, launch a starship): see **PLAN.md**.
Phase 0 is live: Thrain and his quests and every enemy are set aside (`js/mode.js`), and the castles are empty halls.

- **Live:** https://skyforge-wilds.davidpayne2365.workers.dev (a Cloudflare Worker, uploaded by hand)
- **Deploys from:** this folder, uploaded manually (no GitHub Actions). Only `main` is the source of truth.

## Graphics: WebGPU, with WebGL 2 as the fallback
- three.js **0.183.2**, its WebGPU build (`three.webgpu.js` + `three.tsl.js`, see the import map in `index.html`).
- `WebGPURenderer` uses WebGPU when the browser has it, and quietly switches to WebGL 2 when it doesn't (older phones,
  some browsers). Add **`?webgl=1`** to the address to force WebGL 2, to compare.
- The pause screen's info line and `globalThis.SKYFORGE_BACKEND` say which one is running.
- Every custom shader is written in TSL (three.js's shader language in JavaScript), so the same code runs on both.
  Don't add `ShaderMaterial` / GLSL: the WebGPU renderer can't run it. Shared helpers: `engine/tsl.js`.
- WebGPU points are always 1 pixel, so snowflakes and fountain spray are tiny camera-facing squares cut round
  (`dotGeometry` in `engine/tsl.js`).

## View distance and speed (Auto graphics)
- Real blocks out to **1024** blocks on computers, **512** on phones (less where the browser reports little memory).
  Auto starts at 32 and steps up every ~2 smooth seconds; it steps back down when the frame rate drops.
- **Far columns keep only their shape** (`engine/chunks.js`): beyond ~6 chunks from every player their blocks and
  light are dropped, and fetched again from a worker as you come near. Edits that land there (online players) rebuild
  the column. Shapes on the graphics card don't keep a copy in memory (`freeUploaded`).
- No frame-rate cap on Auto (runs at the screen's refresh rate). Low holds 30, Medium and High 60.
- Chunk workers: one per spare core, up to 8. Far forests to 2400 blocks (1600 on phones), far castles to 4200 (3200).

## Where things are (`js/`)
| File | What it does |
|---|---|
| `main.js` | The game loop: input (keyboard, touch, controller), player, combat glue, HUD, pause menu hooks |
| `quests.js` | Thrain's 86 quests in order, rewards, compass target |
| `skills.js` | 13 learn-by-doing skills and the skills screen |
| `signposts.js` | Road signposts |
| `engine/dinos.js` | Your dinosaurs (a reward every third relic): 9 species, riding, bites, health, parking where you leave them, permanent death |
| `engine/fartrees.js`, `engine/treeworker.js` | Forests out to the horizon: blocky stand-ins worked out in a worker, replaced by real trees up close |
| `engine/loot.js` | Loot: weapons, armour and charms in 4 rarities with effects, drops with light beams, the equipment screen (I / View): your character in 3D, slots, compare before → after |
| `engine/weather.js`, `engine/sky.js` | Weather (clear, spring rain, thunderstorms with lightning; rain and thunder sounds made on the fly) and the sky (stars, Milky Way and nebulae, a big moon, clouds) |
| `engine/townsfolk.js` | The White City's people: strollers who chat (E / A / tap), and travellers pushing carts along the roads; foes attack them and they can die |
| `engine/creatures.js` | Goblins, orcs, archers, skeletons, spiders, trolls, mages, golems, wild raptors, a wild T-rex, warlords, the king, wargs, elites; each kind of place has its own guards; wind-ups, blocking, leaps, herbs, health bars |
| `engine/tsl.js` | Shader helpers (fog, uniforms, round dots) for the TSL materials |
| `engine/` (rest) | Chunks, mesher and worker (voxel engine), far land and far castles, map, music and sound, inventory (torches + gear), treasure chests, gates |
| `engine/online.js` | Online play: host or join with a room code (pause menu, 🌐 Online). The host's game runs the foes for everyone; each player keeps their own quests and loot |
| `server/relay.js` | The online relay (a Cloudflare Durable Object in the same Worker): passes messages between the players in a room. Not served as a file |
| `gen/` | World generation: `terrain.js` (heights, trails, roads), `world.js`, `castle.js`, `city.js`, `mountain.js` (dwarven halls, sealed gate), `coast.js` (the great tunnel to the coast, the lighthouse, shipwrecks, sea caves, the pirate fort, Gullhaven the harbour town and its road), `features.js` (small places), `maze.js` (region clearings and gate openings), `paths_pre.js` (built by `tools/build-paths.mjs`) |

## Controls
Keyboard: WASD, mouse, Space jump/glide, left click attack, right click block, R dodge roll, C sneak, E talk/open, K skills, M map, F get on / off your dinosaur.
Controller: sticks, A jump, RT attack, LT block, B dodge (foes near) or map, Y skills, X dinosaur, L3 sneak.
Touch: D-pad, JUMP, ⚔, 🛡, 🌀, SNEAK, RIDE.

## Working on it
- After changing terrain, sites or trails: `node --experimental-default-type=module tools/build-paths.mjs`.
- `tools/check.sh` finds undefined or unused code (see the header of that file); run it before and after big edits.
- Removed on purpose (don't bring back by accident): shop, letters/story, flying, vehicles, building, zip lines, portals, underground, coins, skill tomes, the horse, the block outline.
