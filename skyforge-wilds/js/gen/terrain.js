// The landscape: rolling hills, ridged mountain ranges with snowy peaks, winding river valleys and lakes.
// Pure functions of (x, z, seed), so the world workers, the map and the far-horizon mesh all agree.
// Heights are the y you stand on (the top solid block is at height - 1), like GROUND in the old flat world.
import { GROUND, H, fbm2, noise2 } from './util.js';
import { regionPlan, RS } from './maze.js';

const G = GROUND;
export const WATER = G;            // water fills every column whose ground is below this, up to y = WATER - 1
export const SNOW = G + 96;        // snow line (with a ragged edge)
const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// Landscape without the castle plateaus.
export function rawHeight(x, z, seed) {
  const s = seed | 0;
  const cont = fbm2(x / 1100, z / 1100, s + 11, 3);          // lowlands (0) .. highlands (1)
  const hills = fbm2(x / 230, z / 230, s + 23, 4);
  // Ridged noise: sharp crests where the noise crosses its middle.
  let r = 0, a = 1, f = 1, n = 0;
  for (let i = 0; i < 5; i++) {
    const v = 1 - Math.abs(noise2(x / 380 * f, z / 380 * f, s + 37 + i * 131) * 2 - 1);
    r += a * v * v; n += a; a *= 0.5; f *= 2.03;
  }
  r /= n;
  const mtn = sm(0.36, 0.62, cont);                           // where the ranges rise
  let h = G + 3 + hills * 20 + mtn * Math.pow(r, 1.5) * 165;
  h -= sm(0.36, 0.18, cont) * 16;                             // the lowest lowlands dip under water: lakes
  // Rivers: a winding band where a slow noise crosses its middle. They cut gorges through the mountains.
  const rv = Math.abs(fbm2(x / 760, z / 760, s + 53, 3) - 0.5);
  const w = 0.016 + 0.008 * (1 - mtn);
  const carve = 1 - sm(w * 0.35, w * 2.4, rv);
  h += (WATER - 4 - h) * carve;
  return Math.max(4, Math.min(H - 30, h));
}

// The castle (or spawn courtyard) of a region, with the height of the plateau it stands on, or null.
const sites = new Map();
export function siteOf(rx, rz, seed) {
  const key = rx + ',' + rz + ',' + seed;
  if (sites.has(key)) return sites.get(key);
  const c = regionPlan(rx, rz, seed).main;
  let s = null;
  if (c && (c.kind === 'castle' || c.kind === 'spawn')) {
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
