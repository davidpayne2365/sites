// Far trees, worked out off the main thread: for each 64 x 64 tile, the trees the world would grow there (the same
// rules as gen/world.js: forest patches, no trees on paths, plateaus, shores, steep rock or snow). Each tree is
// sent back as x, ground y, z, kind (0 pine, 1 oak, 2 aspen, 3 acacia) and size.
import { hash, hashf, fbm2, GROUND } from '../gen/util.js';
import { groundAt, siteOf, trailAt, WATER, SNOW, mountSites } from '../gen/terrain.js';
import { RS } from '../gen/maze.js';
import { coastClear } from '../gen/coast.js';

const T = 64, G = GROUND, KINDS = [1, 1, 2, 0, 1, 3];
const sites = new Map();
function sitesNear(tx, tz, seed) {
  const out = [];
  for (let rz = Math.floor((tz * T - 200) / RS); rz <= Math.floor((tz * T + T + 200) / RS); rz++)
    for (let rx = Math.floor((tx * T - 200) / RS); rx <= Math.floor((tx * T + T + 200) / RS); rx++) {
      const k = rx + ',' + rz; if (!sites.has(k)) sites.set(k, siteOf(rx, rz, seed));
      const s = sites.get(k); if (s) out.push(s);
    }
  return out;
}
function tile(tx, tz, seed) {
  const out = [], x0 = tx * T, z0 = tz * T;
  const near = sitesNear(tx, tz, seed);
  const doors = mountSites(seed).filter(m => m.x > x0 - 40 && m.x < x0 + T + 40 && m.z > z0 - 40 && m.z < z0 + T + 40);
  const h = (x, z) => Math.round(groundAt(x, z, seed));
  for (let z = z0; z < z0 + T; z++) for (let x = x0; x < x0 + T; x++) {
    const r = hashf(x, z, seed, 0x7ee);
    if (r >= 0.03 || x * x + z * z < 255 * 255 || ((Math.abs(x) < 10 || Math.abs(z) < 10) && x * x + z * z < 352 * 352)) continue; // (not on the bridge approaches)
    const forest = fbm2(x / 260, z / 260, seed + 91, 3);
    if (r >= (forest > 0.55 ? 0.03 : forest > 0.45 ? 0.008 : 0.0015)) continue;
    const g = h(x, z), slope = Math.max(Math.abs(h(x + 1, z) - h(x - 1, z)), Math.abs(h(x, z + 1) - h(x, z - 1)));
    if (slope >= 3 || g <= WATER + 1) continue;
    if (g > SNOW + (fbm2(x / 40, z / 40, seed + 71, 2) - 0.5) * 26 - 12) continue;
    const tr = trailAt(x, z, seed); if (tr && (tr.d < tr.half + 3 || (tr.pave && Math.abs(tr.h - g) < 1.5))) continue;
    if (near.some(s => x >= s.x0 - 10 && x <= s.x1 + 10 && z >= s.z0 - 10 && z <= s.z1 + 10)) continue;
    if (doors.some(m => Math.abs(x - m.x) < 26 && Math.abs(z - m.z) < 26) || coastClear(x, z, seed)) continue;
    const kind = g > G + 55 ? 0 : KINDS[hash(x, z, seed, 0x7ef) % 6];
    out.push(x, g, z, kind, 0.85 + hashf(x, z, seed, 0x7f0) * 0.5);
  }
  return new Float32Array(out);
}
self.onmessage = e => {
  const { seed, tiles } = e.data;
  for (const [tx, tz] of tiles) { const data = tile(tx, tz, seed); self.postMessage({ tx, tz, data }, [data.buffer]); }
};
