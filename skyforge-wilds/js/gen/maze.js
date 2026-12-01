// Regions: the world is cut into regions of 32 x 32 cells (192 x 192 blocks). Each region reserves a clearing for its
// castle or smaller place (watchtower, fountain, shrine...) and says where its gates are. (The labyrinth's corridors
// are gone: only the clearings and their openings remain, for the iron gates and the castles' entrances.)
import { RNG, hash } from './util.js';

export const P = 6;          // cell pitch in blocks: walls 2 thick, corridors 4 wide
export const RC = 32;        // cells per region side
export const RS = P * RC;    // region size in blocks (192)

const SIDE = { W: 0, E: 1, N: 2, S: 3 };

// Fixed regions around spawn: each of the four courtyard exits leads toward a different adventure.
const FIXED = {}; // (the middle of the world is the city: see city.js) // a castle in sight of spawn

const cache = new Map();
export function regionPlan(rx, rz, seed) {
  const key = rx + ',' + rz + ',' + seed;
  let plan = cache.get(key);
  if (plan) return plan;
  plan = buildPlan(rx, rz, seed);
  cache.set(key, plan);
  if (cache.size > 400) cache.delete(cache.keys().next().value);
  return plan;
}

function buildPlan(rx, rz, seed) {
  const rng = new RNG(hash(rx, rz, seed, 0x2e610));
  const X0 = rx * RS, Z0 = rz * RS;
  const type = FIXED[rx + ',' + rz] || rng.weighted([['castle', 50], ['wild', 50]]); // Wilds: a castle, or a smaller place
  const plan = {
    rx, rz, X0, Z0, seed, type, rng,
    theme: rng.int(0, 1000),
    clear: new Int16Array(RC * RC).fill(-1),
    clearings: [],
    openE: new Uint8Array(RC * RC), openS: new Uint8Array(RC * RC),
  };

  // --- Clearings ---
  const free = (i0, j0, i1, j1, gap = 1) => {
    if (i0 < 2 || j0 < 2 || i1 > RC - 3 || j1 > RC - 3) return false;
    for (let j = j0 - gap; j <= j1 + gap; j++) for (let i = i0 - gap; i <= i1 + gap; i++)
      if (i >= 0 && j >= 0 && i < RC && j < RC && plan.clear[i + j * RC] >= 0) return false;
    return true;
  };
  const add = (i0, j0, w, h, kind, extra = {}) => {
    const i1 = i0 + w - 1, j1 = j0 + h - 1, id = plan.clearings.length;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) plan.clear[i + j * RC] = id;
    const c = { id, kind, i0, j0, i1, j1, w, h, seed: hash(rx, rz, id, seed ^ 0xc1ea),
      bx0: X0 + P * i0 + 2, bz0: Z0 + P * j0 + 2, bx1: X0 + P * i1 + P - 1, bz1: Z0 + P * j1 + P - 1, openings: [], ...extra };
    plan.clearings.push(c);
    return c;
  };
  const place = (w, h, kind, tries = 40, extra) => {
    for (let t = 0; t < tries; t++) {
      const i0 = rng.int(2, RC - 2 - w), j0 = rng.int(2, RC - 2 - h);
      if (free(i0, j0, i0 + w - 1, j0 + h - 1)) return add(i0, j0, w, h, kind, extra);
    }
    return null;
  };

  let main = null;
  if (type === 'spawn') {
    main = add(10, 10, 11, 11, 'spawn');
    main.fixedOpenings = [[SIDE.W, 5], [SIDE.E, 5], [SIDE.N, 5], [SIDE.S, 5]];
  } else if (type === 'castle') {
    const w = rng.int(19, 24), h = rng.int(19, 24);
    main = add(rng.int(2, RC - 2 - w), rng.int(2, RC - 2 - h), w, h, 'castle');
  } else if (type === 'ruins') {
    const w = rng.int(13, 17), h = rng.int(13, 17);
    main = add(rng.int(3, RC - 3 - w), rng.int(3, RC - 3 - h), w, h, 'ruins');
  } else {
    // 'wild': a smaller place (a watchtower, shrine, ruin, garden...) in open country.
    const kind = rng.weighted([['watchtower', 16], ['shrine', 12], ['ruin', 12], ['statues', 10], ['fountain', 8], ['well', 6], ['garden', 8], ['gazebo', 8], ['grove', 8]]);
    const w = { watchtower: 3, well: 2 }[kind] || rng.int(3, 5);
    main = place(w, w, kind, 60);
  }
  plan.main = main;
  // Each clearing gets one gate in the middle of a random side (sometimes a back door too): the iron gates stand there.
  const open = (i, j, dir) => { if (dir === 'E') plan.openE[i + j * RC] = 1; else plan.openS[i + j * RC] = 1; };
  const sideCell = (c, side, k) => {
    // returns [i, j, dir] of the wall between the clearing and the outside cell on `side`, k cells along
    if (side === SIDE.W) return [c.i0 - 1, c.j0 + k, 'E'];
    if (side === SIDE.E) return [c.i1, c.j0 + k, 'E'];
    if (side === SIDE.N) return [c.i0 + k, c.j0 - 1, 'S'];
    return [c.i0 + k, c.j1, 'S'];
  };
  for (const c of plan.clearings) {
    let want = c.fixedOpenings;
    if (!want) {
      const gate = rng.int(0, 3), len = gate < 2 ? c.h : c.w;
      want = [[gate, Math.floor(len / 2)]];
      c.gate = gate;
      if (c.w * c.h >= 12 && rng.chance(0.7)) { const s2 = gate ^ 1, l2 = s2 < 2 ? c.h : c.w; want.push([s2, rng.int(1, l2 - 2)]); }
    } else c.gate = SIDE.S;
    for (const [side, k] of want) {
      const [i, j, dir] = sideCell(c, side, k);
      open(i, j, dir);
      c.openings.push({ side, k });
    }
  }
  return plan;
}

export { SIDE };
