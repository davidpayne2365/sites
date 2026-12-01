// Builds the blocks for any box of the world: solid ground, the overgrown stone labyrinth, and every region's
// castles, gardens and underground systems. Pure function of (seed, box): any worker gets identical results.
import { Vol, GROUND, H, hash, hashf, fbm2, mix, RNG } from './util.js';
import { regionPlan, isWall, clearingAt, RS, RC, P } from './maze.js';
import { groundAt, siteOf, trailAt, TRAIL_HALF, WATER, SNOW, mountSites } from './terrain.js';
import { B, plantFor, tree, bush, monument, chestId, lampPost, plantIds } from './decor.js';
import { buildFeature } from './features.js';
import { buildCity } from './city.js';
import { buildMountains } from './mountain.js';

const G = GROUND;
let ids = null;
function init() {
  if (ids) return ids;
  ids = {
    stone: B('Stone'), dirt: B('Dirt'), grass: B('Grass'), leaves: B('Leaves'),
    floor: mix([[B('Grass'), 80], [B('Mossy Dirt'), 8], [B('grassy_cobblestone'), 6], [B('forest_leaves_04'), 6]], 0xf100, 7),
    rock: mix([[B('rock_face_03'), 6], [B('rocky_terrain_02'), 3], [B('rock_boulder_dry'), 2]], 0xf200, 5),
    snow: mix([[B('snow_02'), 8], [B('snow_01'), 2]], 0xf300, 6), sand: B('Sand'),
    bed: mix([[B('Gravel'), 5], [B('Sand'), 3], [B('gravel_stones'), 2]], 0xf400, 3), water: B('Water Source'),
    path: mix([[B('cobblestone_floor_08'), 6], [B('grassy_cobblestone'), 2], [B('Gravel'), 2]], 0xf500, 3),
    tunnel: B('stone_brick_wall_001'), lamp: B('Amber Lamp'),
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
function regionsFor(x0, z0, x1, z1, reach = 72) {
  const out = [];
  for (let rz = Math.floor((z0 - reach) / RS); rz <= Math.floor((z1 + reach) / RS); rz++)
    for (let rx = Math.floor((x0 - reach) / RS); rx <= Math.floor((x1 + reach) / RS); rx++) out.push([rx, rz]);
  return out;
}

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
    else if (shore) { top = I.sand; sub = I.sand; }
    else { top = I.floor; sub = I.dirt; depth = slope < 2 ? 4 : 3; }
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
    if (top !== I.floor || onSite(x, z, 10) || (tr && tr.d < tr.half + 3) || x * x + z * z < 255 * 255 || nearDoor(x, z)) return;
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
  // The great city in the middle.
  buildCity(vol, seed);
  // Dwarven doors in the mountainsides, and the halls, forges and deep caverns behind them.
  buildMountains(vol, seed);
  // 3. Castles, keeps, palaces, fortresses and tower clusters, each on its own plateau.
  for (const { s, rx, rz } of near) {
    if (!vol.overlaps(s.x0 - 72, s.z0 - 72, s.x1 + 72, s.z1 + 72)) continue;
    const L = [vol.coins.length, vol.chests.length, vol.fx.length, vol.marks.length, vol.portals.length];
    vol.dy = s.dy;
    buildFeature(vol, regionPlan(rx, rz, seed), s.c);
    vol.dy = 0;
    // Everything the feature recorded was in its own (ground-level) frame: lift it onto the plateau.
    for (let i = L[0]; i < vol.coins.length; i++) vol.coins[i][1] += s.dy;
    for (let i = L[1]; i < vol.chests.length; i++) vol.chests[i][1] += s.dy;
    for (let i = L[2]; i < vol.fx.length; i++) vol.fx[i][2] += s.dy;
    for (let i = L[3]; i < vol.marks.length; i++) vol.marks[i][2] += s.dy;
    for (let i = L[4]; i < vol.portals.length; i++) { const p = vol.portals[i]; p[1] += s.dy; p[4] += s.dy; p[7] += s.dy; }
  }
  // Players' own changes.
  if (edits) for (const [x, y, z, id] of edits) vol.set(x, y, z, id);
  return vol;
}

function drawMaze(vol, plan, I) {
  const th = I.themes[plan.theme % I.themes.length], hedge = plan.theme % I.themes.length === 6;
  const seed = plan.seed ^ plan.theme;
  const X0 = plan.X0, Z0 = plan.Z0;
  vol.each(X0, Z0, X0 + RS - 1, Z0 + RS - 1, (x, z) => {
    const lx = x - X0, lz = z - Z0;
    if (isWall(plan, lx, lz)) {
      // Moss creeps up from the ground in patches.
      const mossH = 1 + Math.floor(fbm2(x / 9, z / 9, seed, 2) * 4.2);
      for (let y = G; y < G + 4; y++) vol.set(x, y, z, hedge ? (y === G ? th.moss : th.base) : y - G < mossH ? th.moss : th.base);
      // Overgrown tops: hedges and bushes spilling over the wall.
      const o = fbm2(x / 7, z / 7, seed + 7, 2);
      if (hedge || o > 0.55) { vol.set(x, G + 4, z, I.overgrowth); if (o > 0.7) vol.set(x, G + 5, z, I.overgrowth); }
      return;
    }
    if (clearingAt(plan, lx, lz) >= 0) return; // features dress their own ground
    // Corridor: plants, ferns along walls, leaves hanging over the edges.
    const ox = lx % P, oz = lz % P, nearWall = ox === 2 || ox === 5 || oz === 2 || oz === 5;
    const lush = 0.6 + fbm2(x / 20, z / 20, seed + 3, 2);
    const p = plantFor(x, z, seed, lush, nearWall);
    if (p) vol.set(x, G, z, p);
    if (nearWall && fbm2(x / 7, z / 7, seed + 7, 2) > 0.62 && hashf(x, z, seed, 3) < 0.5) vol.set(x, G + 3, z, I.overgrowth);
  });

  // Lamps on some wall posts so the labyrinth glows at night.
  for (let j = 1; j < RC; j++) for (let i = 1; i < RC; i++) {
    if (hash(i, j, plan.seed, 0x1a3) % 23) continue;
    const x = X0 + i * P, z = Z0 + j * P;
    if (!isWall(plan, i * P, j * P)) continue;
    vol.fill(x, G + 4, z, x + 1, G + 4, z + 1, B('Mossy Cobblestone'));
    vol.set(x, G + 5, z, B('Mese Post Light'));
  }

  // Dead ends: overgrown trees, forgotten statues, and small hidden chests.
  for (const [i, j, side] of plan.deadEnds) {
    const r = hash(i, j, plan.seed, 0xdead) % 100;
    const cx = X0 + i * P + 2, cz = Z0 + j * P + 2; // corner of the 4x4 cell interior
    if (!vol.overlaps(cx - 6, cz - 6, cx + 9, cz + 9)) continue;
    // The far wall of the dead end (opposite its opening).
    const back = [[3, 1.5], [0, 1.5], [1.5, 3], [1.5, 0]][side]; // W open -> back is E, etc.
    const bx = cx + Math.round(back[0]), bz = cz + Math.round(back[1]);
    if (r < 22) tree(vol, cx + 1 + (r & 1), G, cz + 1 + ((r >> 1) & 1), ['oak', 'oak', 'aspen', 'jungle', 'acacia'][r % 5], 0.9);
    else if (r < 30) monument(vol, cx + 1 + (side === 0 ? 1 : 0), G, cz + 1 + (side === 2 ? 1 : 0), plan.seed + i * 31 + j, [1, 3, 0, 2][side] ^ 2, { stone: 'mossy_rock', base: 'Mossy Cobblestone', pr: 0, ph: 1 });
    else if (r < 41) {
      // A small treasure tucked under a bush, facing the way in.
      const facing = [3, 1, 2, 0][side] ^ 2; // front toward the opening
      const fx = [cx + 3, cx, cx + 1, cx + 1][side], fz = [cz + 1, cz + 1, cz + 3, cz][side];
      vol.chest(fx, G, fz, chestId(facingToward(side)), 15 + (hash(i, j, plan.seed) % 40), 1);
      vol.fill(fx - 1, G + 1, fz - 1, fx + 1, G + 1, fz + 1, I.overgrowth);
      vol.set(fx, G + 1, fz, 0);
      vol.set(fx, G + 1, fz, B('Leaves'));
      for (let k = 0; k < 3; k++) vol.coin(cx + 1 + k % 2, G, cz + 1 + (k >> 1), 1);
    } else if (r < 47) {
      vol.set(bx, G, bz, B('Torch'));
      for (let k = 0; k < 4; k++) vol.coin(cx + (k & 1) * 3, G, cz + (k >> 1) * 3, 1);
    } else if (r < 60) bush(vol, cx + 1.5, G, cz + 1.5, 2.2, ['Leaves', 'Blueberry Bush', 'Jungle Leaves'][r % 3]);
  }
}
// Chest facing so its front looks out of a dead end whose opening is on `side` (W, E, N, S).
function facingToward(side) { return [1, 3, 2, 0][side]; }

export { G, H, regionPlan, RS };
