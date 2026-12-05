// The bowl world: one giant valley ringed by tall mountains, with a great city at its heart and trails running
// out from the city to every outlying place. Pure function of (seed, box), like the rest of gen/.
import { Vol, GROUND, H, hash, hashf, fbm2, mix, RNG } from './util.js';
import { B, tree, plantFor, lampPost, chestId } from './decor.js';

const G = GROUND;

// --- The shape of the world -----------------------------------------------------------------------------------
// Everything is measured from the centre of the bowl. The valley floor is a wide, gently rolling plain; the rim
// rises steeply from RIM_IN to RIM_OUT into snow-capped peaks.
export const BOWL = {
  R: 1400,          // radius of the valley floor (blocks)
  RIM_IN: 1400,     // where the mountains start to rise
  RIM_OUT: 1900,    // where the peaks top out (and the world ends)
  PEAK: 260,        // how high the peaks rise above the floor
  CITY_R: 150,      // the city's footprint radius
};
// The city sits at the centre of the bowl.
export const CITY = { x: 0, z: 0, r: BOWL.CITY_R };

// The summit the player starts on: a high point on the rim, looking down into the valley toward the city.
// Placed on the -z side (north) so the view sweeps south across the whole bowl.
export const SUMMIT = (() => {
  // The world is a flat island now: spawn near the south edge, looking north across it.
  const x = 0, z = 60;
  const yaw = Math.atan2(-(0 - x), -(0 - z)); // face the island centre
  return { x, z, yaw, a: 0, d: 0 };
})();
// The base of the summit (where the trail down to the city begins).
export const SUMMIT_BASE = (() => {
  const d = BOWL.RIM_IN - 20;
  return { x: Math.round(Math.cos(SUMMIT.a) * d), z: Math.round(Math.sin(SUMMIT.a) * d) };
})();

// Outlying places, each with a trail from the city. Angles are in radians (0 = +x, PI/2 = +z).
export const SITES = [
  { id: 'north-keep',   name: 'Northwatch Keep',   a: -Math.PI / 2, d: 900,  kind: 'castle' },
  { id: 'east-falls',   name: 'Eastwater Falls',   a: 0,            d: 1050, kind: 'ruins' },
  { id: 'south-grove',  name: 'Southwood Grove',   a: Math.PI / 2,  d: 820,  kind: 'grove' },
  { id: 'west-mine',    name: 'Westdeep Mine',     a: Math.PI,      d: 980,  kind: 'mine' },
  { id: 'ne-tower',     name: 'Skyreach Tower',    a: -Math.PI / 4, d: 1150, kind: 'tower' },
  { id: 'se-lake',      name: 'Mirror Lake',       a: Math.PI / 4,  d: 760,  kind: 'lake' },
  { id: 'sw-farm',      name: 'Greenfield Farm',   a: 3 * Math.PI / 4, d: 700, kind: 'farm' },
  { id: 'nw-shrine',    name: 'Old Shrine',        a: -3 * Math.PI / 4, d: 880, kind: 'shrine' },
];

// The height of the terrain at (x, z): the valley floor, rising into the mountain rim.
export function terrainHeight(x, z, seed) {
  const d = Math.hypot(x, z);
  // Gentle rolling hills on the floor.
  const roll = (fbm2(x / 220, z / 220, seed, 3) - 0.5) * 10 + (fbm2(x / 60, z / 60, seed + 1, 2) - 0.5) * 3;
  let h = G + roll;
  // The rim: a smoothstep from the floor up to the peaks.
  if (d > BOWL.RIM_IN) {
    const t = Math.min(1, (d - BOWL.RIM_IN) / (BOWL.RIM_OUT - BOWL.RIM_IN));
    const s = t * t * (3 - 2 * t);
    // Jagged peaks: noise that grows with height.
    const jag = (fbm2(x / 90, z / 90, seed + 2, 4) - 0.5) * 60 * s;
    h += s * BOWL.PEAK + jag;
  }
  // Flatten the city's footprint.
  const cd = Math.hypot(x - CITY.x, z - CITY.z);
  if (cd < CITY.r + 40) {
    const k = Math.min(1, Math.max(0, (cd - CITY.r) / 40));
    h = h * k + (G + 1) * (1 - k);
  }
  return h;
}

// Is (x, z) inside the mountain rim (too steep to walk)?
export function inMountains(x, z) {
  return Math.hypot(x, z) > BOWL.RIM_IN + 30;
}

// The trail from the city to a site: a smooth curve, sampled into points. Trails are carved flat and paved.
export function trailPoints(site, seed) {
  const rng = new RNG(hash(site.id.length, site.d, seed, 0x7a11));
  const cx = CITY.x, cz = CITY.z;
  const pts = [];
  const N = 48;
  // A gentle S-curve so trails don't run dead straight.
  const bend = (rng.next() - 0.5) * 0.5;
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    const a = site.a + Math.sin(t * Math.PI) * bend;
    const r = CITY.r + (site.d - CITY.r) * t;
    pts.push([cx + Math.cos(a) * r, cz + Math.sin(a) * r]);
  }
  return pts;
}

// Distance from (x, z) to the nearest trail (for carving and for keeping the floor clear).
let TRAILS = null;
function trails(seed) {
  if (TRAILS && TRAILS.seed === seed) return TRAILS;
  const list = SITES.map(s => ({ site: s, pts: trailPoints(s, seed) }));
  // A trail from the summit's base down to the city, so the player can always walk down from the peak.
  list.push({ site: { id: 'summit', a: SUMMIT.a, d: SUMMIT.d }, pts: summitTrail(seed) });
  TRAILS = { seed, list };
  return TRAILS;
}
// The summit trail: from the summit's base, curving gently down to the city's edge.
function summitTrail(seed) {
  const rng = new RNG(hash(0x5a17, seed, 0x7a11));
  const pts = [];
  const N = 40;
  const bend = (rng.next() - 0.5) * 0.35;
  const bx = SUMMIT_BASE.x, bz = SUMMIT_BASE.z;
  const cx = CITY.x, cz = CITY.z;
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    // Interpolate from the base to the city edge, with a gentle sideways bend.
    const ex = cx + Math.cos(SUMMIT.a) * (CITY.r + 4), ez = cz + Math.sin(SUMMIT.a) * (CITY.r + 4);
    const px = bx + (ex - bx) * t, pz = bz + (ez - bz) * t;
    const perp = Math.sin(t * Math.PI) * bend * 40;
    pts.push([px + Math.cos(SUMMIT.a + Math.PI / 2) * perp, pz + Math.sin(SUMMIT.a + Math.PI / 2) * perp]);
  }
  return pts;
}
export function trailDistance(x, z, seed) {
  const T = trails(seed);
  let best = Infinity;
  for (const { pts } of T.list) {
    for (let i = 1; i < pts.length; i++) {
      const [ax, az] = pts[i - 1], [bx, bz] = pts[i];
      const dx = bx - ax, dz = bz - az, len2 = dx * dx + dz * dz;
      let t = len2 ? ((x - ax) * dx + (z - az) * dz) / len2 : 0;
      t = Math.max(0, Math.min(1, t));
      const px = ax + dx * t, pz = az + dz * t;
      const d = Math.hypot(x - px, z - pz);
      if (d < best) best = d;
    }
  }
  return best;
}

// --- Building the world ---------------------------------------------------------------------------------------
let ids = null;
function init() {
  if (ids) return ids;
  ids = {
    stone: B('Stone'), dirt: B('Dirt'), grass: B('Grass'), snow: B('Snow'), rock: B('rock_wall_08'),
    cliff: B('cliff_side'), path: B('cobblestone_floor_08'), trail: B('Gravel'),
    wall: mix([[B('castle_brick_01'), 8], [B('castle_wall_varriation'), 2]], 0xc17, 5),
    roof: B('grey_roof_tiles'), wood: B('dark_wood'), floor: B('stone_tiles'),
    leaves: mix([[B('Leaves'), 5], [B('Jungle Leaves'), 2], [B('Aspen Leaves'), 1]], 0x1ea, 2),
  };
  return ids;
}

export function generate(x0, z0, sx, sz, seed, edits) {
  // The world is a flat island now (see world.js); nothing else is generated.
  return new Vol(x0, z0, sx, sz);
}
function _unusedGenerate(x0, z0, sx, sz, seed, edits) {
  const I = init();
  const vol = new Vol(x0, z0, sx, sz);
  // Terrain: for each column, fill from the bottom up to the terrain height.
  vol.each(x0, z0, vol.x1, vol.z1, (x, z) => {
    const h = Math.round(terrainHeight(x, z, seed));
    const d = Math.hypot(x, z);
    // Bedrock and stone below, dirt, then the surface.
    vol.fill(x, 0, z, x, Math.max(0, h - 5), z, I.stone);
    vol.fill(x, Math.max(0, h - 4), z, x, Math.max(0, h - 1), z, I.dirt);
    // Surface: snow on the peaks, rock on the steep rim, grass on the floor.
    const snowLine = G + BOWL.PEAK * 0.55;
    const surf = h > snowLine ? I.snow : d > BOWL.RIM_IN + 60 ? I.rock : I.grass;
    vol.set(x, h, z, surf);
    // Clear anything above the surface (so the bowl is open sky).
    vol.fill(x, h + 1, z, x, Math.min(H - 1, h + 40), z, 0);
  });
  // Trails: flatten and pave a strip from the city to each site (and from the summit's base down to the city).
  const T = trails(seed);
  for (const { pts } of T.list) {
    for (let i = 1; i < pts.length; i++) {
      const [ax, az] = pts[i - 1], [bx, bz] = pts[i];
      const steps = Math.ceil(Math.hypot(bx - ax, bz - az));
      for (let s = 0; s <= steps; s++) {
        const t = s / steps, px = ax + (bx - ax) * t, pz = az + (bz - az) * t;
        for (let dz = -3; dz <= 3; dz++) for (let dx = -3; dx <= 3; dx++) {
          if (dx * dx + dz * dz > 9) continue;
          const x = Math.round(px + dx), z = Math.round(pz + dz);
          if (!vol.has(x, 0, z)) continue;
          const h = Math.round(terrainHeight(x, z, seed));
          vol.fill(x, h + 1, z, x, h + 6, z, 0);
          vol.set(x, h, z, I.trail);
        }
      }
    }
  }
  // A clear, walkable path from the summit's base up to the summit itself (so the player can walk back up).
  {
    const sx = SUMMIT.x, sz = SUMMIT.z, bx = SUMMIT_BASE.x, bz = SUMMIT_BASE.z;
    const steps = Math.ceil(Math.hypot(sx - bx, sz - bz));
    for (let s = 0; s <= steps; s++) {
      const t = s / steps, px = bx + (sx - bx) * t, pz = bz + (sz - bz) * t;
      for (let dz = -2; dz <= 2; dz++) for (let dx = -2; dx <= 2; dx++) {
        if (dx * dx + dz * dz > 4) continue;
        const x = Math.round(px + dx), z = Math.round(pz + dz);
        if (!vol.has(x, 0, z)) continue;
        const h = Math.round(terrainHeight(x, z, seed));
        vol.fill(x, h + 1, z, x, h + 6, z, 0);
        vol.set(x, h, z, I.trail);
      }
    }
  }
  // The city at the centre.
  buildCity(vol, seed, I);
  // Outlying places.
  for (const site of SITES) buildSite(vol, site, seed, I);
  // Trees and plants scattered over the valley floor (not on trails, not in the city).
  vol.each(x0, z0, vol.x1, vol.z1, (x, z) => {
    if (Math.hypot(x - CITY.x, z - CITY.z) < CITY.r + 20) return;
    if (trailDistance(x, z, seed) < 6) return;
    const h = Math.round(terrainHeight(x, z, seed));
    if (h > G + BOWL.PEAK * 0.5) return; // no trees on the peaks
    const r = hashf(x, z, seed, 0x7ee);
    if (r < 0.012) tree(vol, x, h + 1, z, ['oak', 'pine', 'aspen'][hash(x, z, seed) % 3], 0.9);
    else if (r < 0.05) { const p = plantFor(x, z, seed, 1); if (p) vol.set(x, h + 1, z, p); }
  });
  if (edits) for (const [x, y, z, id] of edits) vol.set(x, y, z, id);
  return vol;
}

// --- The city -------------------------------------------------------------------------------------------------
function buildCity(vol, seed, I) {
  const rng = new RNG(hash(seed, 0xc17));
  const cx = CITY.x, cz = CITY.z, R = CITY.r;
  // A great circular wall with gates where the trails leave.
  const wallH = 14;
  for (let a = 0; a < Math.PI * 2; a += 0.002) {
    const x = Math.round(cx + Math.cos(a) * R), z = Math.round(cz + Math.sin(a) * R);
    if (!vol.has(x, 0, z)) continue;
    // Leave gaps for the trails.
    if (trailDistance(x, z, seed) < 5) continue;
    vol.fill(x, G, z, x, G + wallH, z, I.wall);
    vol.set(x, G + wallH + 1, z, I.wall);
  }
  // Streets: a ring road and radial roads.
  for (let a = 0; a < Math.PI * 2; a += 0.0015) {
    const x = Math.round(cx + Math.cos(a) * (R - 18)), z = Math.round(cz + Math.sin(a) * (R - 18));
    if (vol.has(x, 0, z)) vol.set(x, G, z, I.path);
  }
  for (const site of SITES) {
    for (let r = 20; r < R - 10; r += 1) {
      const x = Math.round(cx + Math.cos(site.a) * r), z = Math.round(cz + Math.sin(site.a) * r);
      if (vol.has(x, 0, z)) { vol.set(x, G, z, I.path); vol.fill(x, G + 1, z, x, G + 4, z, 0); }
    }
  }
  // Buildings: a grid of blocks inside the wall, each a small house or a bigger hall.
  for (let gx = -R + 30; gx < R - 30; gx += 22) for (let gz = -R + 30; gz < R - 30; gz += 22) {
    const x = cx + gx, z = cz + gz;
    if (Math.hypot(gx, gz) > R - 30) continue;
    if (trailDistance(x, z, seed) < 12) continue;
    if (rng.chance(0.25)) continue; // some open squares
    const w = rng.int(8, 14), d = rng.int(8, 14), h = rng.int(6, 12);
    house(vol, x, z, w, d, h, I, rng);
  }
  // A great keep at the very centre.
  keep(vol, cx, cz, I, rng);
  // Lamps along the ring road.
  for (let a = 0; a < Math.PI * 2; a += 0.08) {
    const x = Math.round(cx + Math.cos(a) * (R - 22)), z = Math.round(cz + Math.sin(a) * (R - 22));
    if (vol.has(x, 0, z) && vol.get(x, G, z) === I.path) lampPost(vol, x, G + 1, z, 'Stone Bricks', 3);
  }
}

function house(vol, x, z, w, d, h, I, rng) {
  const x0 = x - (w >> 1), z0 = z - (d >> 1), x1 = x0 + w - 1, z1 = z0 + d - 1;
  // Walls.
  vol.fill(x0, G, z0, x1, G + h, z0, I.wall);
  vol.fill(x0, G, z1, x1, G + h, z1, I.wall);
  vol.fill(x0, G, z0, x0, G + h, z1, I.wall);
  vol.fill(x1, G, z0, x1, G + h, z1, I.wall);
  // Floor and hollow interior.
  vol.fill(x0 + 1, G, z0 + 1, x1 - 1, G + h - 1, z1 - 1, 0);
  vol.fill(x0 + 1, G - 1, z0 + 1, x1 - 1, G - 1, z1 - 1, I.floor);
  // Door.
  const dx = x0 + (w >> 1);
  vol.fill(dx, G, z1, dx + 1, G + 2, z1, 0);
  // Roof.
  for (let k = 0; k <= (w >> 1); k++) {
    vol.fill(x0 + k, G + h + k, z0 - 1, x1 - k, G + h + k, z1 + 1, I.roof);
  }
  // A lamp inside.
  vol.set(x, G + h - 1, z, B('Mese Lamp'));
}

function keep(vol, cx, cz, I, rng) {
  const R = 26, h = 40;
  vol.fill(cx - R, G, cz - R, cx + R, G + h, cz + R, I.wall);
  vol.fill(cx - R + 2, G, cz - R + 2, cx + R - 2, G + h - 2, cz + R - 2, 0);
  vol.fill(cx - R + 2, G - 1, cz - R + 2, cx + R - 2, G - 1, cz + R - 2, I.floor);
  // Door.
  vol.fill(cx - 2, G, cz + R, cx + 2, G + 4, cz + R, 0);
  // Corner towers.
  for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
    const tx = cx + sx * R, tz = cz + sz * R;
    vol.fill(tx - 4, G, tz - 4, tx + 4, G + h + 12, tz + 4, I.wall);
    vol.fill(tx - 3, G, tz - 3, tx + 3, G + h + 11, tz + 3, 0);
    vol.set(tx, G + h + 13, tz, B('Mese Lamp'));
  }
  // Roof.
  for (let k = 0; k <= R; k++) vol.fill(cx - R + k, G + h + k, cz - R + k, cx + R - k, G + h + k, cz + R - k, I.roof);
  // A treasure chest in the keep.
  vol.chest(cx, G, cz, chestId(0), 500, 4);
}

// --- Outlying places ------------------------------------------------------------------------------------------
function buildSite(vol, site, seed, I) {
  const x = Math.round(Math.cos(site.a) * site.d), z = Math.round(Math.sin(site.a) * site.d);
  const h = Math.round(terrainHeight(x, z, seed));
  const rng = new RNG(hash(site.id.length, site.d, seed, 0x51e));
  // Clear a plaza.
  for (let dz = -14; dz <= 14; dz++) for (let dx = -14; dx <= 14; dx++) {
    if (dx * dx + dz * dz > 196) continue;
    const px = x + dx, pz = z + dz;
    if (!vol.has(px, 0, pz)) continue;
    const ph = Math.round(terrainHeight(px, pz, seed));
    vol.fill(px, ph + 1, pz, px, ph + 20, pz, 0);
    vol.set(px, ph, pz, I.path);
  }
  switch (site.kind) {
    case 'castle': {
      // A small castle: walls, towers, a keep with a chest.
      const R = 12;
      for (let a = 0; a < Math.PI * 2; a += 0.01) {
        const px = Math.round(x + Math.cos(a) * R), pz = Math.round(z + Math.sin(a) * R);
        if (trailDistance(px, pz, seed) < 4) continue;
        vol.fill(px, h, pz, px, h + 10, pz, I.wall);
      }
      vol.fill(x - 4, h, z - 4, x + 4, h + 16, z + 4, I.wall);
      vol.fill(x - 3, h, z - 3, x + 3, h + 15, z + 3, 0);
      vol.chest(x, h, z, chestId(0), 300, 3);
      break;
    }
    case 'ruins': {
      for (let k = 0; k < 8; k++) {
        const px = x + rng.int(-10, 10), pz = z + rng.int(-10, 10);
        vol.fill(px, h, pz, px, h + rng.int(2, 8), pz, I.wall);
      }
      vol.chest(x, h, z, chestId(0), 200, 2);
      break;
    }
    case 'grove': {
      for (let k = 0; k < 20; k++) tree(vol, x + rng.int(-12, 12), h + 1, z + rng.int(-12, 12), 'oak', 1);
      vol.chest(x, h, z, chestId(0), 150, 2);
      break;
    }
    case 'mine': {
      // A mine entrance: a tunnel into the ground with a chest.
      vol.fill(x - 3, h, z - 3, x + 3, h + 4, z + 3, I.wall);
      vol.fill(x - 2, h, z - 2, x + 2, h + 3, z + 2, 0);
      vol.fill(x - 1, h, z + 3, x + 1, h + 2, z + 3, 0);
      vol.chest(x, h, z, chestId(0), 250, 3);
      break;
    }
    case 'tower': {
      vol.fill(x - 5, h, z - 5, x + 5, h + 40, z + 5, I.wall);
      vol.fill(x - 4, h, z - 4, x + 4, h + 39, z + 4, 0);
      vol.fill(x - 1, h, z + 5, x + 1, h + 3, z + 5, 0);
      vol.chest(x, h, z, chestId(0), 400, 4);
      break;
    }
    case 'lake': {
      // A small lake with a dock.
      for (let dz = -12; dz <= 12; dz++) for (let dx = -12; dx <= 12; dx++) {
        if (dx * dx + dz * dz > 144) continue;
        const px = x + dx, pz = z + dz;
        if (!vol.has(px, 0, pz)) continue;
        vol.fill(px, h - 3, pz, px, h, pz, B('Water Source'));
      }
      vol.fill(x - 1, h, z + 12, x + 1, h, z + 18, I.wood);
      vol.chest(x, h + 1, z + 16, chestId(0), 200, 2);
      break;
    }
    case 'farm': {
      for (let dz = -10; dz <= 10; dz += 4) for (let dx = -10; dx <= 10; dx += 4) {
        vol.fill(x + dx, h, z + dz, x + dx + 2, h, z + dz + 2, B('Wet Farmland'));
        vol.set(x + dx + 1, h + 1, z + dz + 1, B('Wheat 7'));
      }
      vol.fill(x - 6, h, z - 6, x - 2, h + 4, z - 2, I.wood);
      vol.chest(x - 4, h, z - 4, chestId(0), 150, 2);
      break;
    }
    case 'shrine': {
      vol.fill(x - 4, h, z - 4, x + 4, h + 1, z + 4, I.floor);
      vol.fill(x - 1, h + 1, z - 1, x + 1, h + 6, z + 1, I.wall);
      vol.set(x, h + 7, z, B('Mese Lamp'));
      vol.chest(x, h + 1, z, chestId(0), 300, 3);
      break;
    }
  }
  // A signpost at the plaza edge.
  lampPost(vol, x + 10, h + 1, z + 10, 'Stone Bricks', 3);
}
