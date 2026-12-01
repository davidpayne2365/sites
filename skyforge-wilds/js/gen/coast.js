// The way to the coast: a great lantern-lit tunnel bored straight through the outer range, from the foot of the
// mountains on the valley side to the coastal shelf beyond, with a stone arch at each end. Near where it comes out,
// a lighthouse stands on the shore (a spiral stair up to the lamp and a balcony looking out to sea).
import { hash, GROUND } from './util.js';
import { B } from './decor.js';
import { groundAt, mountSites, R_VALLEY, R_RING, R_SHORE, WATER } from './terrain.js';

const G = GROUND, HALF = 3.5;
const plans = new Map();
// Where the tunnel and the lighthouse go (worked out once per seed).
export function coastPlan(seed) {
  if (plans.has(seed)) return plans.get(seed);
  const doors = mountSites(seed).map(m => Math.atan2(m.z, m.x));
  const away = a => doors.every(b => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b))) > 0.18);
  let plan = null;
  for (let k = 0; k < 24 && !plan; k++) {
    const a = (hash(seed, 0xc0a5) % 6283) / 1000 + k * 0.37, ux = Math.cos(a), uz = Math.sin(a);
    if (!away(a)) continue;
    const at = d => groundAt(ux * d, uz * d, seed);
    let dA = 0; for (let d = R_VALLEY - 100; d < R_RING; d += 4) if (at(d) > G + 80) { dA = d - 6; break; }
    let dB = 0, crest = 0; for (let d = dA + 40; d < R_SHORE; d += 4) { const h = at(d); crest = Math.max(crest, h); if (crest > G + 150 && h < G + 40) { dB = d + 6; break; } }
    if (!dA || !dB || at(dA) <= WATER + 2) continue;
    const ha = Math.round(at(dA)), hb = Math.round(at(dB));
    // The lighthouse: on the shore past the tunnel's mouth, a little to one side.
    let dS = 0; for (let d = dB; d < R_SHORE + 200; d += 3) if (at(d) < WATER + 1) { dS = d; break; }
    const sx = -uz, sz = ux, lx = Math.round(ux * (dS - 22) + sx * 36), lz = Math.round(uz * (dS - 22) + sz * 36), lh = Math.round(groundAt(lx, lz, seed));
    plan = { a, ux, uz, ax: ux * dA, az: uz * dA, bx: ux * dB, bz: uz * dB, ha, hb, len: dB - dA,
      light: dS && lh > WATER + 1 ? { x: lx, z: lz, h: lh, door: Math.atan2(uz * dB - lz, ux * dB - lx) } : null };
  }
  plans.set(seed, plan);
  return plan;
}

// No trees right by the lighthouse or in front of the tunnel's mouths.
export function coastClear(x, z, seed) {
  const P = coastPlan(seed); if (!P) return false;
  const near = (px, pz, r) => (x - px) ** 2 + (z - pz) ** 2 < r * r;
  return near(P.ax, P.az, 20) || near(P.bx, P.bz, 20) || (P.light && near(P.light.x, P.light.z, 26));
}

export function buildCoast(vol, seed) {
  const P = coastPlan(seed); if (!P) return;
  const { ax, az, bx, bz, ux, uz, ha, hb, len } = P;
  const pave = B('Stone Bricks'), wall = B('stacked_stone_wall') || B('Stone Bricks'), lamp = B('Amber Lamp'), trim = B('marble_01') || pave;
  if (vol.overlaps(Math.min(ax, bx) - 10, Math.min(az, bz) - 10, Math.max(ax, bx) + 10, Math.max(az, bz) + 10)) {
    vol.each(Math.floor(Math.min(ax, bx)) - 8, Math.floor(Math.min(az, bz)) - 8, Math.ceil(Math.max(ax, bx)) + 8, Math.ceil(Math.max(az, bz)) + 8, (x, z) => {
      const rx = x + 0.5 - ax, rz = z + 0.5 - az, u = rx * ux + rz * uz, s = -rx * uz + rz * ux, as = Math.abs(s);
      if (u < -3 || u > len + 3 || as > 5.5) return;
      const yF = Math.round(ha + (hb - ha) * Math.max(0, Math.min(1, u / len)));
      const arch = Math.abs(u - 4) < 1 || Math.abs(u - (len - 4)) < 1; // the stone arches at each mouth
      if (as <= HALF) {
        const top = yF + Math.round(6 - (as * as) / 4);
        vol.fill(x, yF, z, x, top, z, 0); vol.set(x, yF - 1, z, pave);
        if (vol.get(x, top + 1, z)) vol.set(x, top + 1, z, wall);
        if (arch) vol.fill(x, yF + 7, z, x, yF + 8, z, trim);
      } else {
        for (let y = yF - 1; y <= yF + 6; y++) if (vol.get(x, y, z)) vol.set(x, y, z, wall); // lined where it runs through rock
        if (arch) vol.fill(x, yF - 1, z, x, yF + 8, z, trim);
        if (as < 4.6 && Math.floor(u) % 14 === 0 && u > 8 && u < len - 8) vol.set(x, yF + 3, z, lamp); // lanterns all the way
      }
    });
  }
  // Each mouth shows on the map.
  vol.marks.push(['castle', ax, ha, az, 'The Great Tunnel (to the coast)', 'tunnel'], ['castle', bx, hb, bz, 'The Great Tunnel (to the valley)', 'tunnel']);
  if (P.light) lighthouse(vol, P.light);
}

function lighthouse(vol, L) {
  const { x: cx, z: cz, h } = L, H = 30, r = 4;
  if (!vol.overlaps(cx - 8, cz - 8, cx + 8, cz + 8)) { vol.marks.push(['castle', cx, h, cz, 'The Lighthouse', 'lighthouse']); return; }
  const white = B('white_sandstone_bricks'), red = B('red_brick'), stone = B('Stone Bricks'), glass = B('Glass'), lamp = B('Amber Lamp'), roof = B('red_slate_roof_tiles_01') || red;
  vol.cyl(cx + 0.5, cz + 0.5, r + 1.5, h - 6, h - 1, stone);                       // foundation
  for (let y = h; y <= h + H; y++) vol.cyl(cx + 0.5, cz + 0.5, r + 0.5, y, y, Math.floor((y - h) / 4) % 2 ? red : white, 1); // striped tower wall
  vol.cyl(cx + 0.5, cz + 0.5, r - 0.5, h, h + H, 0);                                // hollow inside
  vol.fill(cx, h, cz, cx, h + H, cz, stone);                                        // the newel the stair turns round
  for (let k = 0; k < H; k++) {                                                     // the spiral stair: a step up each time
    const a = k * 0.42;
    for (const rr of [1.4, 2.2, 3.0]) vol.set(Math.floor(cx + 0.5 + Math.cos(a) * rr), h + k, Math.floor(cz + 0.5 + Math.sin(a) * rr), stone);
  }
  // The door, facing the tunnel.
  const dx = Math.round(Math.cos(L.door) * r), dz = Math.round(Math.sin(L.door) * r);
  vol.fill(cx + dx - (dz ? 1 : 0), h, cz + dz - (dx ? 1 : 0), cx + dx + (dz ? 1 : 0), h + 2, cz + dz + (dx ? 1 : 0), 0);
  // The top: a balcony all round (open above the stair's last step), the lamp in glass, a red roof.
  const T = h + H + 1, ka = (H - 1) * 0.42, hx = Math.floor(cx + 0.5 + Math.cos(ka) * 2.2), hz = Math.floor(cz + 0.5 + Math.sin(ka) * 2.2);
  vol.cyl(cx + 0.5, cz + 0.5, r + 1.5, T, T, stone);
  for (const [ox, oz] of [[0, 0], [1, 0], [0, 1], [1, 1], [-1, 0], [0, -1]]) vol.set(hx + ox, T, hz + oz, 0); // (the way up onto it)
  vol.cyl(cx + 0.5, cz + 0.5, r + 1.5, T + 1, T + 1, stone, 1);                    // parapet
  vol.fill(cx, T + 1, cz, cx, T + 2, cz, lamp);
  vol.cyl(cx + 0.5, cz + 0.5, 1.9, T + 1, T + 3, glass, 1);
  for (let k = 0; k < 4; k++) vol.cyl(cx + 0.5, cz + 0.5, 2.6 - k * 0.7, T + 4 + k, T + 4 + k, roof);
  vol.marks.push(['castle', cx, h, cz, 'The Lighthouse', 'lighthouse']);
}
