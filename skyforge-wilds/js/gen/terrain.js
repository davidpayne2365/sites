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
  // Trails cut into the slope: flat across, easing back into the mountainside at their edges.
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
export function trailsFor(seed) {
  if (trailCache.has(seed)) return trailCache.get(seed);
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
  trailCache.set(seed, out);
  return out;
}
// The trail at (x, z): { h: path height, d: distance from its centre line } for the nearest trail, or null.
export function trailAt(x, z, seed) {
  let best = null;
  for (const tr of trailsFor(seed)) {
    const b = tr.box; if (x < b[0] || x > b[2] || z < b[1] || z > b[3]) continue;
    // The summit lookout: a round platform.
    const dt = Math.hypot(x - tr.top[0], z - tr.top[1]);
    if (dt < tr.topR + 3 && (!best || dt - tr.topR < best.d)) best = { h: tr.ph, d: Math.max(0, dt - tr.topR) }; // the levelled summit
    for (const g of tr.segs) {
      const vx = g.bx - g.ax, vz = g.bz - g.az, t = Math.min(1, Math.max(0, ((x - g.ax) * vx + (z - g.az) * vz) / (g.L * g.L)));
      const d = Math.hypot(x - g.ax - vx * t, z - g.az - vz * t);
      if (d < HALF + EDGE && (!best || d < best.d)) best = { h: tr.T[Math.min(tr.n - 1, Math.round(g.s0 + t * g.L))], d };
    }
  }
  return best;
}
export const TRAIL_HALF = HALF;

// Ground after every trail has cut into it: the lowest of each nearby leg's cut (smooth where legs meet at a bend).
function trailGround(x, z, seed, h) {
  const tr = trailAt(x, z, seed);
  return tr ? h + (tr.h - h) * (1 - sm(HALF, HALF + EDGE, tr.d)) : h;
}
