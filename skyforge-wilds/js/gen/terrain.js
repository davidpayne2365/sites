// The landscape: rolling hills, ridged mountain ranges with snowy peaks, winding river valleys and lakes.
// Pure functions of (x, z, seed), so the world workers, the map and the far-horizon mesh all agree.
// Heights are the y you stand on (the top solid block is at height - 1), like GROUND in the old flat world.
import { GROUND, H, fbm2, noise2 } from './util.js';
import { regionPlan, RS } from './maze.js';
import { PRE } from './paths_pre.js';

// Trails, roads and the starting spot are worked out ahead of time (tools/build-paths.mjs). They're used only if a
// spot-check of the terrain and the places still matches; otherwise everything is worked out live, as before.
let preState = null, preFresh = false;
export function freshPaths() { preFresh = true; }
export { siteBase };
function pre(seed) {
  if (preFresh || !PRE || PRE.seed !== seed) return null;
  if (preState === null) preState = PRE.check.every(([x, z, h]) => Math.abs(rawHeight(x, z, seed) - h) < 0.02)
    && PRE.sites.every(([rx, rz, h]) => { const s = siteBase(rx, rz, seed); return (s ? s.h : null) === h; });
  return preState ? PRE : null;
}

const G = GROUND;
export const WATER = G;            // water fills every column whose ground is below this, up to y = WATER - 1
export const SNOW = G + 225;       // snow line (with a ragged edge): the outer range's upper slopes
export const R_VALLEY = 900;       // the valley floor reaches about this far from the middle of the world
export const R_RING = 1700;        // ...the outer range has climbed to its full height by here
export const R_EDGE = 2200;        // ...the outer crest is behind you by here: steep seaward slopes come down to
export const R_SHORE = R_EDGE + 220; // ...a coastal shelf (beaches, coves, headlands) that ends at the shore,
export const R_WORLD = R_SHORE + 120; // ...and past it the sea (chunks are built this far from the middle)
// The volcano island (the first of the island chain, PLAN.md phase G): out at sea, due east. A beach all round, forest
// on the lower slopes, a steep cone of dark rock and a crater of lava at the top. Reach it by boat, jet or pterosaur.
export const ISLE = { x: R_WORLD + 950, z: 0, r: 560, cone: 380, crater: 48 };
export function isleDist(x, z, s) { const d = Math.hypot(x - ISLE.x, z - ISLE.z); return d + (fbm2(x / 180, z / 180, s + 131, 2) - 0.5) * 140 * sm(60, 320, d); } // (a wobbly coast, a round crater)
export const nearIsle = (x, z, m = 0) => Math.abs(x - ISLE.x) < ISLE.r + 80 + m && Math.abs(z - ISLE.z) < ISLE.r + 80 + m;
function isleHeight(x, z, s) {
  if (!nearIsle(x, z)) return -Infinity;
  const d = isleDist(x, z, s); if (d > ISLE.r) return -Infinity;
  const beach = WATER + 2 + fbm2(x / 60, z / 60, s + 133, 2) * 5;
  let h = WATER - 10 + (beach - (WATER - 10)) * sm(ISLE.r, ISLE.r - 90, d);
  const c = Math.max(0, 1 - d / ISLE.cone);
  h += Math.pow(c, 1.5) * 190 + c * (fbm2(x / 40, z / 40, s + 135, 3) - 0.5) * 24; // the cone, with gullies
  h += sm(ISLE.cone + 120, ISLE.cone - 40, d) * fbm2(x / 90, z / 90, s + 137, 3) * 14;  // rolling forest slopes
  h += (WATER + 118 - h) * (1 - sm(ISLE.crater - 6, ISLE.crater + 20, d));           // the crater: a flat floor (of lava) below the rim
  return h;
}
// The city in the middle of the valley: an island plateau in a ring-shaped lake (see city.js).
export const CITY_H = G + 14, CITY_WALL = 200, CITY_ISLE = 245, CITY_LAKE0 = 252, CITY_LAKE1 = 276, CITY_OUT = 340;
export const CITY_ROAD_R = 300, CITY_CLEAR = 430;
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
  // Rivers wind across the valley floor (and fade out as the land climbs into the range).
  const rv = Math.abs(fbm2(x / 700, z / 700, s + 53, 3) - 0.5), w = 0.02;
  const carve = (1 - sm(w * 0.35, w * 2.4, rv)) * (1 - sm(0.05, 0.3, ring)) * (1 - peaks);
  h += (WATER - 4 - h) * carve;
  // Lakes in the lowest hollows of the valley.
  h -= sm(0.3, 0.12, fbm2(x / 800, z / 800, s + 11, 3)) * 14 * (1 - ring);
  // Past the outer crest: steep seaward slopes down to a coastal shelf of rolling land and headlands, then the shore.
  const shelf = G + 5 + hills * 9 + sm(0.55, 0.8, fbm2(x / 300, z / 300, s + 97, 2)) * 22;
  h += (shelf - h) * sm(R_EDGE - 380, R_EDGE - 130, d);
  h += (WATER - 10 - h) * sm(R_SHORE - 30, R_SHORE + 50, d + (fbm2(x / 260, z / 260, s + 99, 2) - 0.5) * 160);
  const ih = isleHeight(x, z, s); if (ih > h) h = ih;
  return Math.max(4, Math.min(H - 8, h));
}

// Mountainside places: a dwarven door carved into the inner slope of the ring, with a flat ledge in front of it, all
// round the valley. Each faces the valley along one axis (ax, az), so its halls can be carved square to the blocks.
export const MOUNT_N = 12;
const mountCache = new Map();
export function mountSites(seed) {
  if (mountCache.has(seed)) return mountCache.get(seed);
  const out = [];
  for (let k = 0; k < MOUNT_N; k++) {
    let found = null;
    // Up the slope along this direction (or a little to either side) for the first spot with a real rock face behind.
    for (const off of [0, 0.07, -0.07, 0.14, -0.14, 0.21, -0.21]) {
      const th = (k + 0.5) * Math.PI * 2 / MOUNT_N + off, ux = Math.cos(th), uz = Math.sin(th);
      let ax = 0, az = 0; if (Math.abs(ux) > Math.abs(uz)) ax = -Math.sign(ux); else az = -Math.sign(uz);
      for (let d = 900; d <= 1750 && !found; d += 4) {
        const x = Math.round(ux * d), z = Math.round(uz * d), h0 = Math.round(rawHeight(x + ax * 10, z + az * 10, seed));
        if (h0 < G + 25 || h0 > G + 190) continue;
        if (rawHeight(x - ax * 10, z - az * 10, seed) >= h0 + 13 && rawHeight(x - ax * 40, z - az * 40, seed) >= h0 + 20) found = { x, z, h0, ax, az };
      }
      if (found) break;
    }
    if (found) out.push({ ...found, k, type: ['hall', 'forge', 'deep'][k % 3], seed: (seed * 7919 + k * 104729) >>> 0 });
  }
  // The Skyforge's sealed door: a great door in a tall rock face, well away from the other doors (it opens only when
  // every quest is done).
  { let found = null;
    for (let off = 0; off < 6.2832 && !found; off += 0.05) {
      const th = -Math.PI / 2 + off, ux = Math.cos(th), uz = Math.sin(th);
      let ax = 0, az = 0; if (Math.abs(ux) > Math.abs(uz)) ax = -Math.sign(ux); else az = -Math.sign(uz);
      for (let d = 950; d <= 1650 && !found; d += 4) {
        const x = Math.round(ux * d), z = Math.round(uz * d), h0 = Math.round(rawHeight(x + ax * 12, z + az * 12, seed));
        if (h0 < G + 40 || h0 > G + 200 || out.some(m => Math.hypot(m.x - x, m.z - z) < 260)) continue;
        if (rawHeight(x - ax * 12, z - az * 12, seed) >= h0 + 24 && rawHeight(x - ax * 60, z - az * 60, seed) >= h0 + 34) found = { x, z, h0, ax, az };
      }
    }
    if (found) out.push({ ...found, k: MOUNT_N, type: 'sealed', seed: (seed * 7919 + 9999 * 104729) >>> 0 });
  }
  mountCache.set(seed, out);
  return out;
}
// The ledge in front of each door: flat at the door's height, blending back into the mountainside round its edges.
function mountLedges(x, z, seed, h) {
  for (const m of mountSites(seed)) {
    const dx = x - m.x, dz = z - m.z; if (dx * dx + dz * dz > 50 * 50) continue;
    const along = dx * m.ax + dz * m.az, across = Math.abs(dx * -m.az + dz * m.ax);
    if (along < -0.5) continue; // the mountain behind the door stays as it is: the rock face
    const e = Math.max(along - 18, across - 11, 0);
    if (e < 14) h = m.h0 + (h - m.h0) * sm(0, 14, e);
  }
  return h;
}

// The castle (or spawn courtyard) of a region, with the height of the plateau it stands on, or null.
const sites = new Map();
function siteBase(rx, rz, seed) {
  const key = rx + ',' + rz + ',' + seed;
  if (sites.has(key)) return sites.get(key);
  const c = regionPlan(rx, rz, seed).main;
  let s = null;
  const dc0 = c ? Math.hypot((c.bx0 + c.bx1) / 2, (c.bz0 + c.bz1) / 2) : 0;
  if (c && dc0 > CITY_CLEAR && dc0 < R_VALLEY + (c.kind === 'castle' ? 100 : 250)) {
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
// A place, unless a mountain trail runs through its grounds (then it isn't built: the trail stays walkable).
const siteClear = new Map();
export function siteOf(rx, rz, seed) {
  const s = siteBase(rx, rz, seed);
  if (!s) return null;
  const key = rx + ',' + rz + ',' + seed;
  if (!siteClear.has(key)) {
    const m = HALF + EDGE + 14;
    let hit = false;
    for (const tr of trailsFor(seed)) for (const g of tr.segs) {
      if (hit) break;
      const cx = Math.max(s.x0 - m, Math.min(s.x1 + m, (g.ax + g.bx) / 2)); void cx;
      const L = g.L; for (let t = 0; t <= L && !hit; t += 3) { const x = g.ax + (g.bx - g.ax) * t / L, z = g.az + (g.bz - g.az) * t / L; if (x > s.x0 - m && x < s.x1 + m && z > s.z0 - m && z < s.z1 + m) hit = true; }
    }
    siteClear.set(key, !hit);
  }
  return siteClear.get(key) ? s : null;
}

const BLEND = 44; // how far a plateau eases back into the hills around it
export function groundAt(x, z, seed) {
  let h = rawHeight(x, z, seed);
  h = mountLedges(x, z, seed, h);
  // Trails cut into the slope: flat across, easing back into the mountainside at their edges.
  // The city's island and its lake.
  const dc = Math.hypot(x, z);
  if (dc < CITY_OUT) {
    if (dc <= CITY_ISLE) h = CITY_H;
    else if (dc < CITY_LAKE0) h = CITY_H + (WATER - 4 - CITY_H) * sm(CITY_ISLE, CITY_LAKE0, dc);
    else if (dc <= CITY_LAKE1) h = WATER - 4;
    else h = WATER + 1 + (h - WATER - 1) * sm(CITY_LAKE1, CITY_OUT, dc);
  }
  // Roads and trails.
  h = trailGround(x, z, seed, h);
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

// --- Switchback trails: a few winding paths from the valley floor to a high peak of the outer range. The path
// zigzags up the mountainside and never rises more than half a block per block, so you can walk all the way up.
// It is cut into the slope (or built up over dips), 5 blocks wide, and ends on the levelled summit.
const TRAILS = 4, GRADE = 0.4, LEG_W = 42, LEG_D = 46, HALF = 2.5, EDGE = 6;
const trailCache = new Map();
// The cheapest walk from (sx, sz) to (px, pz): the route, its segments, and the ground height every block along it.
function routeTrail(seed, sx, sz, px, pz) {
  // The route: the cheapest walk over a coarse map of the mountains from the foot to the peak, where climbing
  // faster than GRADE costs a lot extra. It finds ridges and winds back and forth by itself, like a real trail.
  const st = 8, pad = 240;
  const gx0 = Math.min(sx, px) - pad, gz0 = Math.min(sz, pz) - pad;
  const GW = Math.ceil((Math.max(sx, px) + pad - gx0) / st) + 1, GD = Math.ceil((Math.max(sz, pz) + pad - gz0) / st) + 1, N = GW * GD;
  const hg = new Float32Array(N);
  for (let j = 0; j < GD; j++) for (let i = 0; i < GW; i++) hg[i + j * GW] = rawHeight(gx0 + i * st, gz0 + j * st, seed);
  const cost = new Float64Array(N).fill(Infinity), from = new Int32Array(N).fill(-1);
  const s0i = Math.round((sx - gx0) / st) + Math.round((sz - gz0) / st) * GW, gi = Math.round((px - gx0) / st) + Math.round((pz - gz0) / st) * GW;
  const heap = [[0, s0i]]; cost[s0i] = 0;
  const push = e => { heap.push(e); let i = heap.length - 1; while (i > 0) { const q = (i - 1) >> 1; if (heap[q][0] <= heap[i][0]) break; [heap[q], heap[i]] = [heap[i], heap[q]]; i = q; } };
  const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return top; };
  const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1], [2, 1], [2, -1], [-2, 1], [-2, -1], [1, 2], [1, -2], [-1, 2], [-1, -2]];
  while (heap.length) {
    const [c, u] = pop(); if (c > cost[u]) continue; if (u === gi) break;
    const ui = u % GW, uj = (u / GW) | 0;
    for (const [di, dj] of DIRS) {
      const vi = ui + di, vj = uj + dj; if (vi < 0 || vj < 0 || vi >= GW || vj >= GD) continue;
      const v = vi + vj * GW, wx = gx0 + vi * st, wz = gz0 + vj * st;
      if (Math.hypot(wx, wz) > R_EDGE - 150) continue;
      const d = st * Math.hypot(di, dj), dh = Math.abs(hg[v] - hg[u]);
      const nc = c + d + 40 * Math.max(0, dh - GRADE * 0.8 * d) + (hg[v] < WATER ? 30 : 0);
      if (nc < cost[v]) { cost[v] = nc; from[v] = u; push([nc, v]); }
    }
  }
  let raw = []; for (let u = gi; u >= 0; u = from[u]) raw.push([gx0 + (u % GW) * st, gz0 + ((u / GW) | 0) * st]);
  raw.reverse(); raw[0] = [sx, sz]; raw[raw.length - 1] = [px, pz];
  // Smooth the corners a little, then drop points that lie on a straight line.
  for (let it = 0; it < 2; it++) raw = raw.map((p, i) => i === 0 || i === raw.length - 1 ? p : [(raw[i - 1][0] + 2 * p[0] + raw[i + 1][0]) / 4, (raw[i - 1][1] + 2 * p[1] + raw[i + 1][1]) / 4]);
  const pts = [raw[0]];
  for (let i = 1; i < raw.length - 1; i++) { const a = pts[pts.length - 1], b = raw[i], c = raw[i + 1]; const cr = Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) / (Math.hypot(c[0] - a[0], c[1] - a[1]) || 1); if (cr > 1.5) pts.push(b); }
  pts.push(raw[raw.length - 1]);
  const segs = []; let len = 0;
  for (let i = 0; i < pts.length - 1; i++) { const [ax, az] = pts[i], [bx, bz] = pts[i + 1], L = Math.hypot(bx - ax, bz - az); segs.push({ ax, az, bx, bz, L, s0: len }); len += L; }
  const n = Math.ceil(len) + 1, T = new Float32Array(n);
  let si = 0;
  for (let i = 0; i < n; i++) {
    while (si < segs.length - 1 && i > segs[si].s0 + segs[si].L) si++;
    const g = segs[si], t = Math.min(1, Math.max(0, (i - g.s0) / g.L));
    T[i] = rawHeight(g.ax + (g.bx - g.ax) * t, g.az + (g.bz - g.az) * t, seed);
  }
  return { pts, segs, n, T };
}
export function trailsFor(seed) {
  if (trailCache.has(seed)) return trailCache.get(seed);
  const P = pre(seed);
  if (P) { const out = P.trails.map(t => ({ ...t, T: Float32Array.from(t.T) })); trailCache.set(seed, out); return out; }
  const out = [];
  for (let k = 0; k < TRAILS; k++) {
    const th = k * Math.PI * 2 / TRAILS + 0.4; let ux = Math.cos(th), uz = Math.sin(th);
    // The foot: where the land first climbs out of the valley floor along this direction.
    let S = 700; while (S < 1300 && rawHeight(ux * S, uz * S, seed) < G + 26) S += 10;
    const sx = ux * S, sz = uz * S;
    // The summit: the true highest peak in a wedge of the range ahead (searched coarse, then fine).
    let best = -1, px = sx, pz = sz;
    for (let d = S + 250; d <= R_EDGE - 200; d += 24) for (let a = -0.3; a <= 0.3; a += 0.03) {
      const x = Math.cos(th + a) * d, z = Math.sin(th + a) * d, h = rawHeight(x, z, seed);
      if (h > best) { best = h; px = x; pz = z; }
    }
    for (let k = 0; k < 2; k++) { const c = [px, pz]; for (let dz = -24; dz <= 24; dz += 3) for (let dx = -24; dx <= 24; dx += 3) { const h = rawHeight(c[0] + dx, c[1] + dz, seed); if (h > best) { best = h; px = c[0] + dx; pz = c[1] + dz; } } }
    const { pts, segs, n, T } = routeTrail(seed, sx, sz, px, pz);
    // The path hugs the ground, but never sinks below what it needs to still reach the peak at GRADE, and no
    // step is steeper than GRADE: cut into the rock where the ground is too steep, built up over dips.
    const hp = best - 1;
    for (let i = 0; i < n; i++) T[i] = Math.max(T[i], hp - GRADE * (n - 1 - i));
    for (let i = 1; i < n; i++) T[i] = Math.min(Math.max(T[i], T[i - 1] - GRADE), T[i - 1] + GRADE);
    // The summit: the peak is levelled at the height the path arrives at, wide enough that nothing nearby stands
    // higher, so the lookout really is the top.
    const top = pts[pts.length - 1];
    const posAt = i => { let g = segs[0]; for (const q of segs) { if (i < q.s0) break; g = q; } const t = Math.min(1, Math.max(0, (i - g.s0) / g.L)); return [g.ax + (g.bx - g.ax) * t, g.az + (g.bz - g.az) * t]; };
    // Where the path first comes within r of the top (searching back from the end).
    const enter = r => { let j = n - 1; while (j > 0) { const q = posAt(j); if (Math.hypot(q[0] - top[0], q[1] - top[1]) > r) break; j--; } return j; };
    let topR = 6, ph = T[enter(6)];
    for (let pass = 0; pass < 2; pass++) {
      topR = 6;
      for (let r = 6; r <= 40; r += 2) {
        let higher = false;
        for (let k = 0; k < 16 && !higher; k++) higher = rawHeight(top[0] + Math.cos(k * 0.3927) * r, top[1] + Math.sin(k * 0.3927) * r, seed) > ph + 1;
        if (!higher) break; topR = r + 2;
      }
      ph = T[enter(topR + 1)];
    }
    // The last stretch inside the summit is level with it.
    for (let i = enter(topR + 1); i < n; i++) T[i] = ph;
    const xs = pts.map(p => p[0]), zs = pts.map(p => p[1]);
    out.push({ segs, T, n, box: [Math.min(...xs) - EDGE - 52, Math.min(...zs) - EDGE - 52, Math.max(...xs) + EDGE + 52, Math.max(...zs) + EDGE + 52], top, ph, topR });
  }
  // A path up to each mountainside place's door: from the foot of the slope below it to the front of its ledge.
  for (const m of mountSites(seed)) {
    const L = Math.hypot(m.x, m.z), ux = m.x / L, uz = m.z / L;
    let S = L - 40; while (S > 650 && rawHeight(ux * S, uz * S, seed) > G + 24) S -= 10;
    const sx = ux * S, sz = uz * S, px = m.x + m.ax * 17, pz = m.z + m.az * 17;
    const { pts, segs, n, T } = routeTrail(seed, sx, sz, px, pz);
    for (let i = 0; i < n; i++) T[i] = Math.max(T[i], m.h0 - GRADE * (n - 1 - i));
    // Where it crosses a trail already made, it meets it level with that trail (the nearest piece of it).
    { let si = 0; for (let i = 0; i < n; i++) {
      while (si < segs.length - 1 && i > segs[si].s0 + segs[si].L) si++; const g = segs[si], t = Math.min(1, Math.max(0, (i - g.s0) / g.L));
      const x = g.ax + (g.bx - g.ax) * t, z = g.az + (g.bz - g.az) * t; let bd = 2 * HALF + EDGE, bh = null;
      for (const tr of out) for (const q of tr.segs) {
        const vx = q.bx - q.ax, vz = q.bz - q.az, u = Math.min(1, Math.max(0, ((x - q.ax) * vx + (z - q.az) * vz) / (q.L * q.L)));
        const d = Math.hypot(x - q.ax - vx * u, z - q.az - vz * u); if (d < bd) { bd = d; bh = tr.T[Math.min(tr.n - 1, Math.round(q.s0 + u * q.L))]; }
      }
      if (bh !== null) T[i] = bh;
    } }
    for (let i = 1; i < n; i++) T[i] = Math.min(Math.max(T[i], T[i - 1] - GRADE), T[i - 1] + GRADE);
    T[n - 1] = m.h0; for (let i = n - 2; i >= 0; i--) T[i] = Math.min(Math.max(T[i], T[i + 1] - GRADE), T[i + 1] + GRADE);
    const xs = pts.map(p => p[0]), zs = pts.map(p => p[1]);
    out.push({ segs, T, n, box: [Math.min(...xs) - EDGE - 12, Math.min(...zs) - EDGE - 12, Math.max(...xs) + EDGE + 12, Math.max(...zs) + EDGE + 12], top: null, mount: m.k });
  }
  trailCache.set(seed, out);
  return out;
}
// --- Roads: every place (the city's four gates, each castle and smaller place, and the foot of every trail) is
// joined to the rest by the shortest set of straight roads that links them all. A road follows the lie of the land
// (smoothed) and is never steeper than ROAD_GRADE: cut into rises, built up over dips.
const ROAD_HALF = 3.5, ROAD_GRADE = 0.45;
const roadCache = new Map();
export function roadsFor(seed) {
  if (roadCache.has(seed)) return roadCache.get(seed);
  const P = pre(seed);
  if (P) { const out = P.roads.map(r => ({ ...r, T: Float32Array.from(r.T) })); roadCache.set(seed, out); return out; }
  const nodes = [];
  for (let k = 0; k < 4; k++) nodes.push({ x: Math.cos(k * Math.PI / 2) * CITY_ROAD_R, z: Math.sin(k * Math.PI / 2) * CITY_ROAD_R, h: CITY_H });
  // A place's road arrives at its gate: E just outside the gate, F a little way out in front of it.
  const R = Math.ceil((R_VALLEY + 300) / RS);
  for (let rz = -R; rz <= R; rz++) for (let rx = -R; rx <= R; rx++) {
    const s = siteOf(rx, rz, seed); if (!s) continue;
    const c = s.c, cx = (c.bx0 + c.bx1 + 1) / 2, cz = (c.bz0 + c.bz1 + 1) / 2;
    const [nx, nz] = [[-1, 0], [1, 0], [0, -1], [0, 1]][c.gate ?? 3]; // SIDE: W, E, N, S
    const ex = nx ? (nx < 0 ? c.bx0 - 2 : c.bx1 + 3) : cx, ez = nz ? (nz < 0 ? c.bz0 - 2 : c.bz1 + 3) : cz;
    nodes.push({ x: ex + nx * 20, z: ez + nz * 20, h: s.h, site: s, ex, ez, nx, nz });
  }
  // A trail's foot is joined from the valley side: roads meet 30 blocks out, then a short approach leads to the trail
  // (so no road has to cross the trail's bends on its way in).
  for (const tr of trailsFor(seed)) { const g = tr.segs[0], ux = (g.ax - g.bx) / g.L, uz = (g.az - g.bz) / g.L; nodes.push({ x: g.ax + ux * 30, z: g.az + uz * 30, h: tr.T[0], foot: [g.ax, g.az] }); }
  // Prim's tree, grown from the four gates at once (the city links them).
  const N = nodes.length, inT = new Uint8Array(N), dist = new Float64Array(N).fill(Infinity), par = new Int32Array(N).fill(-1), edges = [];
  const relax = u => { for (let v = 0; v < N; v++) if (!inT[v]) { const d = Math.hypot(nodes[u].x - nodes[v].x, nodes[u].z - nodes[v].z); if (d < dist[v]) { dist[v] = d; par[v] = u; } } };
  for (let k = 0; k < 4; k++) inT[k] = 1;
  for (let k = 0; k < 4; k++) relax(k);
  for (let it = 4; it < N; it++) {
    let v = -1; for (let u = 0; u < N; u++) if (!inT[u] && (v < 0 || dist[u] < dist[v])) v = u;
    inT[v] = 1; edges.push([par[v], v]); relax(v);
  }
  // Does the straight line a-b cross a place's grounds?
  const crosses = (a, b, s) => { const L = Math.hypot(b[0] - a[0], b[1] - a[1]); for (let t = 0; t <= L; t += 4) { const x = a[0] + (b[0] - a[0]) * t / L, z = a[1] + (b[1] - a[1]) * t / L; if (x > s.x0 - 3 && x < s.x1 + 3 && z > s.z0 - 3 && z < s.z1 + 3) return true; } return false; };
  // From a place's gate-front out towards a target: round the corners of its grounds if the way runs across them.
  const around = (n, target) => {
    if (!n.site) return [];
    const s = n.site, m = 14, X0 = s.x0 - m, X1 = s.x1 + m, Z0 = s.z0 - m, Z1 = s.z1 + m;
    if (!crosses([n.x, n.z], target, s)) return [];
    const cs = n.nx ? [[n.nx < 0 ? X0 : X1, Z0], [n.nx < 0 ? X0 : X1, Z1]] : [[X0, n.nz < 0 ? Z0 : Z1], [X1, n.nz < 0 ? Z0 : Z1]];
    const c1 = cs.reduce((a, b) => (Math.hypot(b[0] - target[0], b[1] - target[1]) < Math.hypot(a[0] - target[0], a[1] - target[1]) ? b : a));
    if (!crosses(c1, target, s)) return [c1];
    const c2 = n.nx ? [n.nx < 0 ? X1 : X0, c1[1]] : [c1[0], n.nz < 0 ? Z1 : Z0]; // on round to the far corner
    return [c1, c2];
  };
  const out = [], trails = trailsFor(seed);
  const road = (pts, ha, hb, flat) => {
    const segs = []; let len = 0;
    for (let i = 0; i + 1 < pts.length; i++) { const [ax, az] = pts[i], [bx, bz] = pts[i + 1], L = Math.hypot(bx - ax, bz - az); if (L < 0.5) continue; segs.push({ ax, az, bx, bz, L, s0: len }); len += L; }
    if (!segs.length) return;
    const n = Math.ceil(len) + 1, raw = new Float32Array(n), T = new Float32Array(n);
    let si = 0;
    for (let i = 0; i < n; i++) { while (si < segs.length - 1 && i > segs[si].s0 + segs[si].L) si++; const g = segs[si], t = Math.min(1, Math.max(0, (i - g.s0) / g.L)); raw[i] = flat ? ha : rawHeight(g.ax + (g.bx - g.ax) * t, g.az + (g.bz - g.az) * t, seed); }
    for (let i = 0; i < n; i++) { let sum = 0, c = 0; for (let k = Math.max(0, i - 12); k <= Math.min(n - 1, i + 12); k++) { sum += raw[k]; c++; } T[i] = Math.max(WATER + 1, sum / c); }
    T[0] = ha; T[n - 1] = hb;
    // Where the road crosses a mountain trail, it meets it level with the trail.
    if (!flat) { si = 0; for (let i = 0; i < n; i++) {
      while (si < segs.length - 1 && i > segs[si].s0 + segs[si].L) si++; const g = segs[si], t = Math.min(1, Math.max(0, (i - g.s0) / g.L));
      const x = g.ax + (g.bx - g.ax) * t, z = g.az + (g.bz - g.az) * t;
      let bd = HALF + ROAD_HALF + 2, bh = null; // (the nearest piece of trail, not just any bend passing close by)
      for (const tr of trails) for (const q of tr.segs) {
        const vx = q.bx - q.ax, vz = q.bz - q.az, u = Math.min(1, Math.max(0, ((x - q.ax) * vx + (z - q.az) * vz) / (q.L * q.L)));
        const d = Math.hypot(x - q.ax - vx * u, z - q.az - vz * u);
        if (d < bd) { bd = d; bh = tr.T[Math.min(tr.n - 1, Math.round(q.s0 + u * q.L))]; }
      }
      if (bh !== null) T[i] = bh;
    }
    T[0] = ha; T[n - 1] = hb; } // (the ends always meet their places exactly)
    for (let i = 1; i < n; i++) T[i] = Math.min(T[i - 1] + ROAD_GRADE, Math.max(T[i - 1] - ROAD_GRADE, T[i]));
    for (let i = n - 2; i >= 0; i--) T[i] = Math.min(T[i + 1] + ROAD_GRADE, Math.max(T[i + 1] - ROAD_GRADE, T[i]));
    out.push({ segs, T, n });
  };
  // The short level approach from each place's gate-front up to its gate.
  for (const n of nodes) if (n.site) road([[n.x, n.z], [n.ex, n.ez]], n.h, n.h, true);
  for (const n of nodes) if (n.foot) road([[n.x, n.z], n.foot], n.h, n.h, true);
  for (const [ia, ib] of edges) {
    const a = nodes[ia], b = nodes[ib];
    const ra = around(a, [b.x, b.z]), rb = around(b, [a.x, a.z]);
    let pts = [[a.x, a.z], ...ra, ...rb.reverse(), [b.x, b.z]];
    // Any other place in the way: go round it, past the two corners on its nearer side.
    for (const o of nodes) {
      if (!o.site || o === a || o === b) continue;
      const S = o.site, m = 14, out2 = [pts[0]];
      for (let i = 1; i < pts.length; i++) {
        const P = out2[out2.length - 1], Q = pts[i];
        if (crosses(P, Q, S)) {
          const L = Math.hypot(Q[0] - P[0], Q[1] - P[1]), ux = (Q[0] - P[0]) / L, uz = (Q[1] - P[1]) / L;
          const cs = [[S.x0 - m, S.z0 - m], [S.x1 + m, S.z0 - m], [S.x1 + m, S.z1 + m], [S.x0 - m, S.z1 + m]].map(c => ({ c, d: (c[0] - P[0]) * -uz + (c[1] - P[1]) * ux, t: (c[0] - P[0]) * ux + (c[1] - P[1]) * uz }));
          const pos = cs.filter(k => k.d > 0), neg = cs.filter(k => k.d <= 0);
          const side = Math.max(0, ...pos.map(k => k.d)) < Math.max(0, ...neg.map(k => -k.d)) ? pos : neg;
          for (const k of side.sort((x, y) => x.t - y.t)) out2.push(k.c);
        }
        out2.push(Q);
      }
      pts = out2;
    }
    road(pts, a.h, b.h, false);
  }
  roadCache.set(seed, out);
  return out;
}
// Every road and trail segment, bucketed on a 32-block grid so a column only checks the few that pass near it.
const pathCache = new Map();
function pathsFor(seed) {
  if (pathCache.has(seed)) return pathCache.get(seed);
  const segs = [], tops = trailsFor(seed).filter(t => t.top), buckets = new Map();
  for (const tr of trailsFor(seed)) if (!tr.top) for (const g of tr.segs) segs.push({ ...g, T: tr.T, n: tr.n, half: HALF });
  for (const tr of tops) for (const g of tr.segs) segs.push({ ...g, T: tr.T, n: tr.n, half: HALF });
  // Roads go through the mountain instead of cutting deep into it: wherever a road would sit more than 10 blocks
  // below the ground for 10 blocks or more, it's a tunnel (the ground above stays).
  for (const rd of roadsFor(seed)) {
    const tun = new Uint8Array(rd.n); let si = 0, run = 0;
    for (let i = 0; i < rd.n; i++) {
      while (si < rd.segs.length - 1 && i > rd.segs[si].s0 + rd.segs[si].L) si++;
      const g = rd.segs[si], t = Math.min(1, Math.max(0, (i - g.s0) / g.L));
      const deep = rawHeight(g.ax + (g.bx - g.ax) * t, g.az + (g.bz - g.az) * t, seed) - rd.T[i] > 10;
      run = deep ? run + 1 : 0;
      if (run === 10) tun.fill(1, i - 9, i + 1); else if (run > 10) tun[i] = 1;
    }
    for (const g of rd.segs) segs.push({ ...g, T: rd.T, n: rd.n, half: ROAD_HALF, tun });
  }
  for (const g of segs) {
    const r = g.half + EDGE + 1;
    for (let bz = Math.floor((Math.min(g.az, g.bz) - r) / 32); bz <= Math.floor((Math.max(g.az, g.bz) + r) / 32); bz++)
      for (let bx = Math.floor((Math.min(g.ax, g.bx) - r) / 32); bx <= Math.floor((Math.max(g.ax, g.bx) + r) / 32); bx++) {
        const k = bx + ',' + bz; if (!buckets.has(k)) buckets.set(k, []); buckets.get(k).push(g);
      }
  }
  const P = { tops, buckets };
  pathCache.set(seed, P);
  return P;
}
// The road or trail at (x, z): { h: its height, d: distance from its centre line, half: its half width }, or null.
export function trailAt(x, z, seed) {
  const P = pathsFor(seed);
  let best = null;
  for (const tr of P.tops) {
    const dt = Math.hypot(x - tr.top[0], z - tr.top[1]);
    if (dt < tr.topR + 3 && (!best || dt - tr.topR < best.score)) best = { h: tr.ph, d: Math.max(0, dt - tr.topR), half: 0, pave: dt < 5, score: dt - tr.topR }; // the levelled summit (paved only at its lookout)
  }
  const list = P.buckets.get(Math.floor(x / 32) + ',' + Math.floor(z / 32));
  if (list) for (const g of list) {
    const vx = g.bx - g.ax, vz = g.bz - g.az, t = Math.min(1, Math.max(0, ((x - g.ax) * vx + (z - g.az) * vz) / (g.L * g.L)));
    const d = Math.hypot(x - g.ax - vx * t, z - g.az - vz * t);
    // (on its own width a trail wins over a road crossing it, so walking a trail is always smooth)
    const score = d - g.half - (g.half === HALF && d <= HALF + 0.5 ? 100 : 0);
    if (d < g.half + EDGE && (!best || score < best.score)) { const i = Math.min(g.n - 1, Math.round(g.s0 + t * g.L)); best = { h: g.T[i], d, half: g.half, score, tunnel: g.tun ? g.tun[i] === 1 : false }; }
  }
  return best;
}
// Where you start: on the first trail's summit, looking down across the valley at the city.
const spawnCache = new Map();
export function spawnPoint(seed) {
  // Of spots around the rim of every trail's summit, the one with the clearest view down to the city: the line
  // from your eyes to the city's streets passes highest above the ground in between.
  if (spawnCache.has(seed)) return spawnCache.get(seed);
  const P = pre(seed);
  if (P) { spawnCache.set(seed, P.spawn); return P.spawn; }
  let best = null;
  for (const tr of trailsFor(seed).filter(t => t.top)) {
    const [tx, tz] = tr.top, a0 = Math.atan2(-tz, -tx), r = Math.max(2, tr.topR - 1), eye = tr.ph + 1.6;
    for (let k = -6; k <= 6; k++) {
      const a = a0 + k * 0.15, x = tx + Math.cos(a) * r, z = tz + Math.sin(a) * r, L = Math.hypot(x, z);
      let clear = Infinity;
      for (let t = 12; t < L - CITY_ISLE; t += 8) {
        const f = t / L, sight = eye + (CITY_H + 4 - eye) * f;
        clear = Math.min(clear, sight - groundAt(x * (1 - f), z * (1 - f), seed));
      }
      if (!best || clear > best.clear) best = { clear, x, z, y: Math.round(tr.ph) };
    }
  }
  const out = { x: Math.floor(best.x) + 0.5, y: best.y, z: Math.floor(best.z) + 0.5, yaw: Math.atan2(best.x, best.z), clear: best.clear };
  spawnCache.set(seed, out);
  return out;
}
export const TRAIL_HALF = HALF;

// Ground after every trail has cut into it: the lowest of each nearby leg's cut (smooth where legs meet at a bend).
function trailGround(x, z, seed, h) {
  const tr = trailAt(x, z, seed);
  if (tr && tr.tunnel) return h; // a tunnel: the mountain above stays
  return tr ? h + (tr.h - h) * (1 - sm(tr.half || 0.01, (tr.half || 0.01) + EDGE, tr.d)) : h;
}
