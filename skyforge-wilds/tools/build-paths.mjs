// Works out the mountain trails, the road network and the starting spot once, and saves them in js/gen/paths_pre.js,
// so the game doesn't spend a second or two (more on a phone) on it at every start.
// Run after changing the terrain or the places:  node --experimental-default-type=module tools/build-paths.mjs
// (If you forget, nothing breaks: the game spot-checks the saved data against the terrain and works it out live.)
import fs from 'node:fs';
import { trailsFor, roadsFor, spawnPoint, rawHeight, siteBase, freshPaths } from '../js/gen/terrain.js';

const seed = 1337;
freshPaths(); // ignore any saved data: work everything out from the terrain
const r2 = v => Math.round(v * 100) / 100;
const segs = ss => ss.map(g => ({ ax: r2(g.ax), az: r2(g.az), bx: r2(g.bx), bz: r2(g.bz), L: r2(g.L), s0: r2(g.s0) }));
const PRE = {
  seed,
  check: [[0, 0], [700, -300], [-1200, 900], [1500, 1500], [-1800, -400], [300, 1650], [-640, -1500], [2000, 100]].map(([x, z]) => [x, z, r2(rawHeight(x, z, seed))]),
  sites: [[0, 0], [2, -1], [-3, 2], [4, 3], [-1, -4], [5, -2]].map(([rx, rz]) => { const s = siteBase(rx, rz, seed); return [rx, rz, s ? s.h : null]; }),
  trails: trailsFor(seed).map(t => ({ segs: segs(t.segs), T: Array.from(t.T, r2), n: t.n, box: t.box.map(r2), top: t.top ? t.top.map(r2) : null, ph: t.top ? r2(t.ph) : null, topR: t.top ? t.topR : null, mount: t.mount ?? null })),
  roads: roadsFor(seed).map(r => ({ segs: segs(r.segs), T: Array.from(r.T, r2), n: r.n })),
  spawn: spawnPoint(seed),
};
const out = new URL('../js/gen/paths_pre.js', import.meta.url);
fs.writeFileSync(out, '// Made by tools/build-paths.mjs: trails, roads and the starting spot, worked out ahead of time. Do not edit.\nexport const PRE = ' + JSON.stringify(PRE) + ';\n');
console.log('wrote', out.pathname, (fs.statSync(out).size / 1024).toFixed(0) + ' KB');
