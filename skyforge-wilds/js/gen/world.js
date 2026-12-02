// Builds the blocks for any box of the world: solid ground, the overgrown stone labyrinth, and every region's
// castles, gardens and underground systems. Pure function of (seed, box): any worker gets identical results.
import { Vol, GROUND, H, hash, hashf, fbm2, mix } from './util.js';
import { GEN_REMAP } from '../blocks.js';
import { regionPlan, RS } from './maze.js';
import { groundAt, siteOf, trailAt, WATER, SNOW, mountSites, ISLE, isleDist, nearIsle } from './terrain.js';
import { B, plantFor, tree, bush } from './decor.js';
import { buildFeature } from './features.js';
import { buildCity } from './city.js';
import { buildMountains } from './mountain.js';
import { buildCoast, coastClear } from './coast.js';

const G = GROUND;
let ids = null;
function init() {
  if (ids) return ids;
  ids = {
    stone: B('Stone'), dirt: B('Dirt'), grass: B('Grass'), leaves: B('Leaves'), lava: B('Lava'), obsidian: B('Obsidian'), sulphur: B('Sulphur'), titanium: B('Titanium Ore'), blackSand: B('Black Sand'), basalt: B('aerial_rocks_04'),
    floor: mix([[B('Grass'), 80], [B('Mossy Dirt'), 8], [B('grassy_cobblestone'), 6], [B('forest_leaves_04'), 6]], 0xf100, 7),
    rock: mix([[B('rock_face_03'), 6], [B('rocky_terrain_02'), 3], [B('rock_boulder_dry'), 2]], 0xf200, 5),
    snow: mix([[B('snow_02'), 8], [B('snow_01'), 2]], 0xf300, 6), sand: B('Sand'),
    bed: mix([[B('Gravel'), 5], [B('Sand'), 3], [B('gravel_stones'), 2]], 0xf400, 3), water: B('Water Source'),
    path: mix([[B('cobblestone_floor_08'), 6], [B('grassy_cobblestone'), 2], [B('Gravel'), 2]], 0xf500, 3),
    tunnel: B('stone_brick_wall_001'), lamp: B('Amber Lamp'), clay: B('Clay'),
  };
  // Labyrinth wall themes: stone with moss, mixed per block, mossier toward the ground.
  const T = (base, moss, top) => ({ base: mix(base, 11, 5), moss: mix(moss, 12, 4), top: Array.isArray(top) ? mix(top, 13, 3) : null });
  ids.themes = [
    T([[B('mossy_stone_wall'), 8], [B('old_stone_wall'), 2], [B('castle_wall_varriation'), 1]],
      [[B('mossy_stone_wall'), 6], [B('Mossy Cobblestone'), 2], [B('rock_pitted_mossy'), 1]]),
    T([[B('castle_wall_varriation'), 8], [B('stone_wall'), 2], [B('old_stone_wall_02'), 1]],
      [[B('mossy_rock'), 6], [B('mossy_stone_wall'), 3]]),
    T([[B('mossy_brick'), 8], [B('brick_moss_001'), 3]],
      [[B('brick_moss_001'), 7], [B('mossy_brick'), 3]]),
    T([[B('old_sandstone_02'), 8], [B('mossy_sandstone'), 2]],
      [[B('mossy_sandstone'), 8], [B('rock_pitted_mossy'), 1]]),
    T([[B('stacked_stone_wall'), 8], [B('rustic_stone_wall'), 2]],
      [[B('mossy_rock'), 7], [B('lichen_rock'), 2]]),
    T([[B('Mossy Cobblestone'), 6], [B('Cobblestone'), 2]],
      [[B('Mossy Cobblestone'), 8], [B('mossy_cobblestone'), 2]]),
    // Hedge maze: a mossy footing with walls of leaves.
    T([[B('Leaves'), 8], [B('Blueberry Bush'), 1]], [[B('mossy_stone_wall'), 5], [B('Mossy Cobblestone'), 5]], 1),
    T([[B('medieval_blocks_02'), 8], [B('defense_wall'), 2]],
      [[B('mossy_stone_wall'), 6], [B('mossy_rock'), 3]]),
    T([[B('japanese_stone_wall'), 8], [B('stacked_stone_wall'), 1]],
      [[B('mossy_rock'), 6], [B('Mossy Cobblestone'), 3]]),
  ];
  ids.overgrowth = mix([[B('Leaves'), 5], [B('Jungle Leaves'), 2], [B('Blueberry Bush'), 2], [B('Aspen Leaves'), 1]], 14, 2);
  return ids;
}

// Regions whose features may reach into a box (features never extend more than `reach` past their region).

export function generate(x0, z0, sx, sz, seed, edits, opts = null) {
  const I = init();
  const vol = new Vol(x0, z0, sx, sz);
  // 1. The land: heights (with a 1-block border for slopes), then rock, soil, grass, sand, snow and water.
  const W = sx + 2, D = sz + 2, hs = new Int16Array(W * D);
  for (let j = 0; j < D; j++) for (let i = 0; i < W; i++) hs[i + j * W] = Math.round(groundAt(x0 - 1 + i, z0 - 1 + j, seed));
  const hAt = (x, z) => hs[(x - x0 + 1) + (z - z0 + 1) * W];
  // Sites near this box: no trees on their plateaus.
  const near = [];
  for (let rz = Math.floor((z0 - 200) / RS); rz <= Math.floor((vol.z1 + 200) / RS); rz++)
    for (let rx = Math.floor((x0 - 200) / RS); rx <= Math.floor((vol.x1 + 200) / RS); rx++) { const s = siteOf(rx, rz, seed); if (s) near.push({ s, rx, rz }); }
  const onSite = (x, z, m) => near.some(({ s }) => x >= s.x0 - m && x <= s.x1 + m && z >= s.z0 - m && z <= s.z1 + m);
  const doors = mountSites(seed).filter(m => vol.overlaps(m.x - 40, m.z - 40, m.x + 40, m.z + 40));
  const nearDoor = (x, z) => doors.some(m => Math.abs(x - m.x) < 26 && Math.abs(z - m.z) < 26); // the ledges stay clear
  if (!(opts && opts.noLand)) vol.each(x0, z0, vol.x1, vol.z1, (x, z) => {
    const g = hAt(x, z);
    const slope = Math.max(Math.abs(hAt(x + 1, z) - hAt(x - 1, z)), Math.abs(hAt(x, z + 1) - hAt(x, z - 1)));
    const snowLine = SNOW + (fbm2(x / 40, z / 40, seed + 71, 2) - 0.5) * 26;
    const wet = g <= WATER - 1, shore = !wet && g <= WATER + 1;
    let top, sub, depth = 3;
    const tr = trailAt(x, z, seed), onTrail = tr && (tr.half ? tr.d <= tr.half + 0.5 : tr.pave) && Math.abs(tr.h - g) < 1.5;
    if (onTrail) { top = I.path; sub = I.rock; }
    else if (wet) { top = I.bed; sub = I.sand; }
    else if (g >= snowLine && (slope < 6 || g > snowLine + 40)) { top = I.snow; sub = I.rock; depth = 2; }
    else if (slope >= 4 || g > snowLine - 12) { top = I.rock; sub = I.rock; }
    else if (shore) { top = fbm2(x / 14, z / 14, seed + 77, 2) > 0.6 ? I.clay : I.sand; sub = I.sand; } // (clay in patches along the water)
    else { top = I.floor; sub = I.dirt; depth = slope < 2 ? 4 : 3; }
    // The volcano island: dark rock and obsidian up the cone, lava in the crater.
    const di = nearIsle(x, z) ? isleDist(x, z, seed) : 1e9;
    if (di < ISLE.crater) { top = I.lava; sub = I.obsidian; }
    else if (di < ISLE.crater + 40 && fbm2(x / 7, z / 7, seed + 141, 2) > 0.58) { top = I.sulphur; sub = I.basalt; }   // sulphur crusts round the crater
    else if (di < ISLE.cone - 60 && !shore) {
      top = fbm2(x / 9, z / 9, seed + 143, 2) > 0.74 ? I.titanium : hashf(x, z, seed, 0x15e) < 0.25 ? I.obsidian : I.basalt; sub = I.basalt; // (titanium in patches you can see)
      if (top === I.titanium) sub = I.titanium;
    } else if (di < ISLE.r && (shore || wet)) { top = I.blackSand; sub = I.blackSand; }                                // black sand beaches
    vol.fill(x, 0, z, x, g - 1 - depth, z, I.stone);
    vol.fill(x, g - depth, z, x, g - 2, z, sub);
    vol.set(x, g - 1, z, top);
    // A road tunnel through here: carve the passage, line its walls and roof, light it.
    if (tr && tr.tunnel && tr.d <= tr.half + 1.5) {
      const Y = Math.round(tr.h);
      if (tr.d <= tr.half) {
        vol.fill(x, Y, z, x, Y + 4, z, 0); vol.set(x, Y - 1, z, I.path);
        vol.set(x, Y + 5, z, tr.d < 0.8 && ((x * 7 + z * 13) & 15) === 0 ? I.lamp : I.tunnel);
      } else vol.fill(x, Y - 1, z, x, Y + 5, z, I.tunnel);
    }
    if (wet) { vol.fill(x, g, z, x, WATER - 1, z, I.water); return; }
    // 2. Life: forests in patches (pines up high), bushes, grass and flowers on the open slopes.
    if (top !== I.floor || onSite(x, z, 10) || (tr && tr.d < tr.half + 3) || x * x + z * z < 255 * 255 || ((Math.abs(x) < 10 || Math.abs(z) < 10) && x * x + z * z < 352 * 352) || nearDoor(x, z) || coastClear(x, z, seed)) return;
    const forest = fbm2(x / 260, z / 260, seed + 91, 3), lush = 0.5 + forest;
    const r = hashf(x, z, seed, 0x7ee);
    const dens = forest > 0.55 ? 0.03 : forest > 0.45 ? 0.008 : 0.0015;
    if (slope < 3 && r < dens) {
      const high = g > G + 55;
      const kind = high ? 'pine' : ['oak', 'oak', 'aspen', 'pine', 'oak', 'acacia'][hash(x, z, seed, 0x7ef) % 6];
      tree(vol, x, g, z, kind, 0.85 + hashf(x, z, seed, 0x7f0) * 0.5);
    } else if (r < dens + 0.004) bush(vol, x + 0.5, g, z + 0.5, 1.4 + hashf(x, z, seed, 3) * 0.8, forest > 0.5 ? 'Jungle Leaves' : 'Leaves');
    else { const p = plantFor(x, z, seed, lush, false); if (p) vol.set(x, g, z, p); }
  });
  // Ore veins in the stone (mining: see PLAN.md, phase A).
  if (!(opts && opts.noLand)) oreVeins(vol, seed, I);
  if (!(opts && opts.noLand)) outcrops(vol, seed, onSite, nearDoor);
  // The great city in the middle.
  buildCity(vol, seed);
  // Dwarven doors in the mountainsides, and the halls, forges and deep caverns behind them.
  buildMountains(vol, seed);
  // The great tunnel through the outer range to the coast, and the lighthouse on the shore.
  buildCoast(vol, seed);
  // 3. Castles, keeps, palaces, fortresses and tower clusters, each on its own plateau.
  for (const { s, rx, rz } of near) {
    if (!vol.overlaps(s.x0 - 72, s.z0 - 72, s.x1 + 72, s.z1 + 72)) continue;
    const L = [vol.chests.length, vol.fx.length, vol.marks.length];
    vol.dy = s.dy;
    buildFeature(vol, regionPlan(rx, rz, seed), s.c);
    vol.dy = 0;
    // Everything the feature recorded was in its own (ground-level) frame: lift it onto the plateau.
    for (let i = L[0]; i < vol.chests.length; i++) vol.chests[i][1] += s.dy;
    for (let i = L[1]; i < vol.fx.length; i++) vol.fx[i][2] += s.dy;
    for (let i = L[2]; i < vol.marks.length; i++) vol.marks[i][2] += s.dy;
  }
  // Players' own changes.
  if (edits) for (const [x, y, z, id] of edits) vol.set(x, y, z, id);
  return vol;
}

// Chest facing so its front looks out of a dead end whose opening is on `side` (W, E, N, S).

export { G, H, regionPlan, RS };

// Ore veins: the stone is split into 16-block cells; some cells hold a blob of ore, which kind by depth.
// Coal and copper are common and near the surface, iron deeper and through the mountains, gold and diamond deep down.
const ORES = [ // [name, chance per cell, lowest y, highest y, size]
  ['Coal Ore', 0.30, 6, 420, 2.4], ['Copper Ore', 0.20, 6, 300, 2.0], ['Iron Ore', 0.16, 4, 360, 1.9],
  ['Gold Ore', 0.06, 2, 56, 1.5], ['Diamond Ore', 0.025, 2, 28, 1.2],
];
let oreIds = null;
function oreVeins(vol, seed, I) {
  if (!oreIds) oreIds = ORES.map(o => B(o[0]));
  const stone = GEN_REMAP[I.stone], C = 16;
  for (let cz = Math.floor((vol.z0 - 4) / C); cz <= Math.floor((vol.z1 + 4) / C); cz++)
    for (let cx = Math.floor((vol.x0 - 4) / C); cx <= Math.floor((vol.x1 + 4) / C); cx++)
      for (let cy = 0; cy < 30; cy++) {
        for (let k = 0; k < ORES.length; k++) {
          const [, chance, lo, hi, size] = ORES[k];
          if (cy * C > hi || cy * C + C < lo || hashf(cx * 31 + k, cy, cz, seed + 0x0e5) >= chance) continue;
          const ox = cx * C + 2 + hash(cx, cy, cz, seed + k * 7 + 1) % (C - 4), oy = cy * C + 2 + hash(cx, cy, cz, seed + k * 7 + 2) % (C - 4), oz = cz * C + 2 + hash(cx, cy, cz, seed + k * 7 + 3) % (C - 4);
          if (oy < lo || oy > hi) continue;
          const r = size * (0.7 + hashf(cx, cy, cz, seed + k * 7 + 4) * 0.8), R = Math.ceil(r) + 1;
          if (ox + R < vol.x0 || ox - R > vol.x1 || oz + R < vol.z0 || oz - R > vol.z1) continue;
          for (let y = oy - R; y <= oy + R; y++) for (let z = oz - R; z <= oz + R; z++) for (let x = ox - R; x <= ox + R; x++) {
            const d = Math.hypot(x - ox, (y - oy) * 1.3, z - oz) + hashf(x, y, z, seed + 0x0e6) * 0.9;
            if (d < r && vol.get(x, y, z) === stone) vol.set(x, y, z, oreIds[k]);
          }
          break; // (one kind of ore per cell)
        }
      }
}

// Ore on the surface too (you never have to dig): small rocky outcrops with ore showing, gravel round them (flint).
// The valley has mostly coal and copper; the hills and mountains more iron and some gold; the high peaks a little diamond.
const OUT = { valley: [['Coal Ore', 45], ['Copper Ore', 35], ['Iron Ore', 17], ['Gold Ore', 3]],
  hills: [['Iron Ore', 38], ['Coal Ore', 25], ['Copper Ore', 22], ['Gold Ore', 15]],
  peaks: [['Iron Ore', 35], ['Gold Ore', 30], ['Coal Ore', 20], ['Diamond Ore', 15]] };
function outcrops(vol, seed, onSite, nearDoor) {
  const C = 22, stone = B('Stone'), gravel = B('Gravel');
  for (let cz = Math.floor((vol.z0 - 6) / C); cz <= Math.floor((vol.z1 + 6) / C); cz++)
    for (let cx = Math.floor((vol.x0 - 6) / C); cx <= Math.floor((vol.x1 + 6) / C); cx++) {
      if (hashf(cx, cz, seed, 0x0c1) >= 0.3) continue;
      const ox = cx * C + 3 + hash(cx, cz, seed, 0x0c2) % (C - 6), oz = cz * C + 3 + hash(cx, cz, seed, 0x0c3) % (C - 6);
      if (ox * ox + oz * oz < 300 * 300 || onSite(ox, oz, 8) || nearDoor(ox, oz) || coastClear(ox, oz, seed)) continue;
      const tr = trailAt(ox, oz, seed); if (tr && tr.d < tr.half + 4) continue;
      const g = Math.round(groundAt(ox, oz, seed)); if (g <= WATER + 1) continue;
      const zone = g > G + 150 ? OUT.peaks : g > G + 40 ? OUT.hills : OUT.valley;
      let pick = hash(cx, cz, seed, 0x0c4) % 100, kind = zone[0][0];
      for (const [name, w] of zone) { if (pick < w) { kind = name; break; } pick -= w; }
      const ore = B(kind), r = 1.4 + hashf(cx, cz, seed, 0x0c5) * 1.2, H2 = 1 + hash(cx, cz, seed, 0x0c6) % 3;
      for (let z = oz - 4; z <= oz + 4; z++) for (let x = ox - 4; x <= ox + 4; x++) {
        if (x < vol.x0 || x > vol.x1 || z < vol.z0 || z > vol.z1) continue;
        const d = Math.hypot(x - ox, z - oz), gy = Math.round(groundAt(x, z, seed));
        if (d < r) { // the mound: stone and ore, highest in the middle
          const top = gy + Math.round(H2 * (1 - d / r));
          for (let y = gy - 1; y <= top; y++) vol.set(x, y, z, hashf(x, y, z, seed + 0x0c7) < 0.55 ? ore : stone);
          for (let y = top + 1; y <= top + 3; y++) vol.set(x, y, z, 0); // (no grass or flowers poking through)
        } else if (d < r + 2.5 && hashf(x, z, seed, 0x0c8) < 0.45 && !vol.get(x, gy, z)) vol.set(x, gy - 1, z, gravel); // gravel round it
      }
    }
}
