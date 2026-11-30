// The landscape: rolling hills, ridged mountain ranges with snowy peaks, winding river valleys and lakes.
// Pure functions of (x, z, seed), so the world workers, the map and the far-horizon mesh all agree.
// Heights are the y you stand on (the top solid block is at height - 1), like GROUND in the old flat world.
import { GROUND, H, fbm2, noise2 } from './util.js';
import { regionPlan, RS } from './maze.js';

const G = GROUND;
export const WATER = G;            // water fills every column whose ground is below this, up to y = WATER - 1
export const SNOW = G + 225;       // snow line (with a ragged edge): the outer range's upper slopes
export const R_VALLEY = 900;       // the valley floor reaches about this far from the middle of the world
export const R_RING = 1700;        // ...the outer range has climbed to its full height by here
export const R_EDGE = 2200;        // ...and here the world ends in a sheer wall
const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
function ridged(x, z, s, scale, oct = 5) {
  let r = 0, a = 1, f = 1, n = 0;
  for (let i = 0; i < oct; i++) { const v = 1 - Math.abs(noise2(x / scale * f, z / scale * f, s + i * 131) * 2 - 1); r += a * v * v; n += a; a *= 0.5; f *= 2.03; }
  return r / n;
}
// Distance from the middle of the world, warped so the valley isn't a perfect circle.
export function ringDist(x, z, seed) {
  const s = seed | 0;
  return Math.hypot(x + (fbm2(x / 900, z / 900, s + 5, 2) - 0.5) * 900, z + (fbm2(x / 900, z / 900, s + 6, 2) - 0.5) * 900);
}

// Landscape without the castle plateaus.
export function rawHeight(x, z, seed) {
  const s = seed | 0, d = ringDist(x, z, s);
  const ring = sm(R_VALLEY, R_RING, d);                       // 0 in the valley .. 1 in the outer range
  const hills = fbm2(x / 230, z / 230, s + 23, 4);
  const r = ridged(x, z, s + 37, 420);
  // The valley floor: low rolling hills, with clusters of smaller peaks here and there.
  const peaks = sm(0.56, 0.74, fbm2(x / 560, z / 560, s + 61, 2)) * (1 - ring);
  let h = G + 2 + hills * 16 + peaks * Math.pow(ridged(x, z, s + 77, 160, 4), 1.6) * 120;
  // The outer range: a towering wall of sharp, snowy peaks all the way round.
  h += ring * (220 + Math.pow(r, 1.25) * 200);
  // The edge of the world: a sheer wall nobody climbs over.
  h += sm(R_EDGE - 10, R_EDGE, d) * 60;
  // Rivers wind across the valley floor (and fade out as the land climbs into the range).
  const rv = Math.abs(fbm2(x / 700, z / 700, s + 53, 3) - 0.5), w = 0.02;
  const carve = (1 - sm(w * 0.35, w * 2.4, rv)) * (1 - sm(0.05, 0.3, ring)) * (1 - peaks);
  h += (WATER - 4 - h) * carve;
  // Lakes in the lowest hollows of the valley.
  h -= sm(0.3, 0.12, fbm2(x / 800, z / 800, s + 11, 3)) * 14 * (1 - ring);
  return Math.max(4, Math.min(H - 8, h));
}

// The castle (or spawn courtyard) of a region, with the height of the plateau it stands on, or null.
const sites = new Map();
export function siteOf(rx, rz, seed) {
  const key = rx + ',' + rz + ',' + seed;
  if (sites.has(key)) return sites.get(key);
  const c = regionPlan(rx, rz, seed).main;
  let s = null;
  if (c && (c.kind === 'spawn' || (c.kind === 'castle' && Math.hypot((c.bx0 + c.bx1) / 2, (c.bz0 + c.bz1) / 2) < R_VALLEY - 300))) {
    const cx = (c.bx0 + c.bx1) / 2, cz = (c.bz0 + c.bz1) / 2, qx = (c.bx1 - c.bx0) / 3, qz = (c.bz1 - c.bz0) / 3;
    let sum = 0;
    for (const [u, v] of [[0, 0], [-qx, -qz], [qx, -qz], [-qx, qz], [qx, qz]]) sum += rawHeight(cx + u, cz + v, seed);
    const h = Math.round(Math.max(WATER + 3, Math.min(G + 72, sum / 5)));
    s = { x0: c.bx0 - 6, z0: c.bz0 - 6, x1: c.bx1 + 6, z1: c.bz1 + 6, h, dy: h - G, c };
  }
  sites.set(key, s);
  if (sites.size > 2000) sites.delete(sites.keys().next().value);
  return s;
}

const BLEND = 44; // how far a plateau eases back into the hills around it
export function groundAt(x, z, seed) {
  let h = rawHeight(x, z, seed);
  const rx = Math.floor(x / RS), rz = Math.floor(z / RS);
  for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
    const s = siteOf(rx + dx, rz + dz, seed);
    if (!s) continue;
    const ox = Math.max(s.x0 - x, 0, x - s.x1), oz = Math.max(s.z0 - z, 0, z - s.z1), d = Math.hypot(ox, oz);
    if (d >= BLEND) continue;
    h += (s.h - h) * (1 - sm(0, BLEND, d));
  }
  return h;
}
export const groundY = (x, z, seed) => Math.round(groundAt(x, z, seed));
