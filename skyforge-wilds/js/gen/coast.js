// The way to the coast: a great lantern-lit tunnel bored straight through the outer range, from the foot of the
// mountains on the valley side to the coastal shelf beyond, with a stone arch at each end. Near where it comes out,
// a lighthouse stands on the shore (a spiral stair up to the lamp and a balcony looking out to sea).
import { hash, hashf, fbm2, GROUND } from './util.js';
import { B, chestId } from './decor.js';
import { groundAt, mountSites, R_VALLEY, R_RING, R_EDGE, R_SHORE, WATER } from './terrain.js';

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
  return near(P.ax, P.az, 20) || near(P.bx, P.bz, 20) || (P.light && near(P.light.x, P.light.z, 26)) ||
    coastPlaces(seed).some(c => near(c.x, c.z, c.r + 8));
}

// --- Places along the shore: wrecks on the beach, sea caves in rocky headlands, and a pirate fort ---------------
const places = new Map();
const WRECKS = ['the Grey Gull', 'the Salt Maiden', 'the Black Petrel', "the Widow's Luck", "the Kraken's Bane", 'the Morning Star'];
const CAVES = ["Smugglers' Cave", 'The Grotto of Echoes', 'The Drowned Hollow'];
export function coastPlaces(seed) {
  if (places.has(seed)) return places.get(seed);
  const P = coastPlan(seed), out = [], N = 8, a0 = (hash(seed, 0xc0a6) % 6283) / 1000;
  const kinds = ['fort', 'wreck', 'cave', 'wreck', 'wreck', 'cave', 'wreck', 'wreck'];
  let w = 0, c = 0;
  for (let k = 0; k < N; k++) {
    let a = a0 + k * 2 * Math.PI / N;
    if (P) { const da = Math.atan2(Math.sin(a - P.a), Math.cos(a - P.a)); if (Math.abs(da) < 0.16) a = P.a + (da < 0 ? -0.16 : 0.16); } // not on top of the lighthouse
    const ux = Math.cos(a), uz = Math.sin(a), at = d => groundAt(ux * d, uz * d, seed);
    let dS = 0; for (let d = R_EDGE - 200; d < R_SHORE + 250; d += 2) if (at(d) < WATER) { dS = d; break; }
    if (!dS) continue;
    const kind = kinds[k], back = kind === 'fort' ? 36 : kind === 'cave' ? 5 : 1, x = Math.round(ux * (dS - back)), z = Math.round(uz * (dS - back));
    const name = kind === 'fort' ? "Saltbeard's Fort" : kind === 'cave' ? CAVES[c++ % 3] : 'The Wreck of ' + WRECKS[w++ % 6];
    out.push({ kind, x, z, ux, uz, a, r: kind === 'fort' ? 26 : kind === 'cave' ? 20 : 15, h: Math.round(groundAt(x, z, seed)), name });
  }
  places.set(seed, out);
  return out;
}
export const coastNear = (x, z, seed, pad = 10) => coastPlaces(seed).some(c => Math.hypot(c.x - x, c.z - z) < c.r + pad);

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
  for (const C of coastPlaces(seed)) {
    if (!vol.overlaps(C.x - C.r - 40, C.z - C.r - 40, C.x + C.r + 40, C.z + C.r + 40)) continue;
    if (C.kind === 'wreck') wreck(vol, C, seed); else if (C.kind === 'cave') seaCave(vol, C, seed); else fort(vol, C);
    vol.marks.push(['castle', C.x, C.h, C.z, C.name, C.kind]);
  }
}

// A ship run aground: half on the sand, half in the surf, its side stove in, the mast snapped. Something in the hold.
function wreck(vol, C, seed) {
  const { x: cx, z: cz } = C, yaw = C.a + Math.PI / 2 + ((hash(cx, cz, seed, 0xb0) % 100) / 100 - 0.5) * 1.2;
  const ex = Math.cos(yaw), ez = Math.sin(yaw), y0 = WATER - 1, L = 13, BM = 4.3;
  const hull = B('Dark Wooden Planks'), deck = B('Old Planks 02'), mast = B('Pine Log'), sail = B('White Wool');
  const at = (u, v) => [Math.floor(cx + 0.5 + u * ex - v * ez), Math.floor(cz + 0.5 + u * ez + v * ex)];
  vol.each(cx - 16, cz - 16, cx + 16, cz + 16, (x, z) => {
    const rx = x + 0.5 - cx, rz = z + 0.5 - cz, u = rx * ex + rz * ez, v = -rx * ez + rz * ex, av = Math.abs(v);
    if (Math.abs(u) > L) return;
    const w = BM * Math.sqrt(1 - (u > 0 ? (u / L) ** 2 : (u / L) ** 4)); // a pointed bow, a blunt stern
    if (av > w + 0.5) return;
    const holed = hashf(x, z, seed, 0xb1) < 0.2 || (v > 0 && u > -2 && u < 4);    // the side that hit the rocks
    vol.set(x, y0, z, hull);
    if (av > w - 1) { if (!holed) vol.fill(x, y0 + 1, z, x, y0 + 4 + (u > L - 4 ? 1 : 0), z, hull); else vol.fill(x, y0 + 1, z, x, y0 + 6, z, 0); }
    else {
      vol.fill(x, y0 + 1, z, x, y0 + 6, z, 0); vol.set(x, y0, z, deck);
      if (u > 5 && u < L - 1 && hashf(x, z, seed, 0xb2) > 0.25) vol.set(x, y0 + 4, z, deck);   // what's left of the foredeck
    }
  });
  const [mx, mz] = at(-1, 0); vol.fill(mx, y0 + 1, mz, mx, y0 + 9, mz, mast);
  for (let y = y0 + 5; y <= y0 + 8; y++) for (let v = -3; v <= 3; v++) if (v && hashf(v, y, seed, 0xb3) > 0.35) { const [sx, sz] = at(-1.6, v); vol.set(sx, y, sz, sail); }
  const [hx, hz] = at(-7, 0); vol.chest(hx, y0 + 1, hz, chestId(0), 160, 2);
  const [gx, gz] = at(3, -1); vol.marks.push(['guard', gx + 0.5, y0 + 1, gz + 0.5, 3, 'wreck']);
  const bx = Math.round(cx - C.ux * 12), bz = Math.round(cz - C.uz * 12);
  vol.marks.push(['guard', bx + 0.5, Math.round(groundAt(bx, bz, seed)), bz + 0.5, 2, 'wreck']);
}

// A rocky headland on the shore with a cave running into it from the sea: a flooded mouth, a winding passage lit
// by glowing crystals, and a chamber at the back where the smugglers left their hoard.
function seaCave(vol, C, seed) {
  const { x: cx, z: cz, ux, uz } = C, R = 17, vx = -uz, vz = ux;
  const rock = B('Gray Rocks'), moss = B('Lichen Rock'), water = B('Water'), sand = B('Damp Beach Sand'), glow = B('Mese Lamp'), coral = [B('Cyan Coral'), B('Pink Coral')];
  vol.each(cx - R - 6, cz - R - 6, cx + R + 6, cz + R + 6, (x, z) => {
    const dx = x + 0.5 - cx, dz = z + 0.5 - cz, q = Math.hypot(dx, dz) / (R * (0.8 + 0.4 * fbm2(x / 9, z / 9, seed + 5, 2)));
    if (q >= 1) return;
    const top = WATER + Math.round(Math.sqrt(1 - q * q) * 22), g = Math.round(groundAt(x, z, seed));
    for (let y = Math.min(g, WATER - 3) - 1; y <= top; y++) vol.set(x, y, z, hashf(x, y * 7 + z, seed, 0xca) < 0.3 ? moss : rock);
  });
  // The passage: from the mouth on the sea side, bending round, to the chamber at the back.
  const pts = [[cx + ux * (R + 4), cz + uz * (R + 4)], [cx + ux * 6 + vx * 6, cz + uz * 6 + vz * 6], [cx - ux * 5, cz - uz * 5]];
  const near = (x, z) => {
    let best = { d: 1e9, t: 0 };
    for (let i = 0; i < 2; i++) {
      const [ax, az] = pts[i], [bx, bz] = pts[i + 1], lx = bx - ax, lz = bz - az, L2 = lx * lx + lz * lz;
      const k = Math.max(0, Math.min(1, ((x - ax) * lx + (z - az) * lz) / L2)), d = Math.hypot(x - ax - lx * k, z - az - lz * k);
      if (d < best.d) best = { d, t: (i + k) / 2 };
    }
    return best;
  };
  vol.each(cx - R - 6, cz - R - 6, cx + R + 6, cz + R + 6, (x, z) => {
    const { d, t } = near(x + 0.5, z + 0.5), rad = t > 0.85 ? 6.5 : 3.2, h = t > 0.85 ? 6 : 4;
    if (d >= rad) return;
    const top = WATER + Math.round(h * Math.sqrt(1 - (d / rad) ** 2)) + 1;
    vol.fill(x, WATER, z, x, top, z, 0);
    vol.set(x, WATER - 1, z, t < 0.45 ? water : sand);                       // the sea comes in at the mouth
    if (d > rad - 1.3 && hashf(x, z, seed, 0xcb) < 0.12) vol.set(x, WATER + 1 + (hash(x, z, seed, 0xcc) % 3), z, glow); // crystals in the walls
    else if (t > 0.4 && d > rad - 1.6 && hashf(x, z, seed, 0xcd) < 0.15) vol.set(x, WATER, z, coral[hash(x, z, seed, 0xce) & 1]);
  });
  const [kx, kz] = pts[2], hx = Math.round(kx - ux * 3), hz = Math.round(kz - uz * 3);
  vol.chest(hx, WATER, hz, chestId(0), 260, 3);
  vol.marks.push(['guard', kx, WATER, kz, 3, 'cave'], ['guard', pts[1][0], WATER, pts[1][1], 2, 'cave']);
  C.h = WATER;
}

// Saltbeard's Fort: coral-stone walls with corner towers and cannons, a keep by the sea gate (the captain and his
// hoard are on its roof), and a jetty out over the water.
function fort(vol, C) {
  const ex = Math.abs(C.ux) > Math.abs(C.uz) ? Math.sign(C.ux) : 0, ez = ex ? 0 : Math.sign(C.uz); // faces the sea, square to the world
  const { x: cx, z: cz } = C, Y = C.h + 1, S = 17;
  const W = (u, v) => [cx + u * ex - v * ez, cz + u * ez + v * ex];
  const put = (u, y, v, m) => { const [x, z] = W(u, v); vol.set(x, y, z, m); };
  const box = (u0, y0, v0, u1, y1, v1, m) => { for (let u = u0; u <= u1; u++) for (let v = v0; v <= v1; v++) { const [x, z] = W(u, v); vol.fill(x, y0, z, x, y1, z, m); } };
  const wall = B('Coral Fort Wall 01'), stone = B('Coral Stone Wall'), floor = B('Cobblestone Pavement'), base = B('Cobblestone'), planks = B('Old Planks 02');
  const dark = B('Dark Wooden Planks'), log = B('Pine Log'), iron = B('Coal Block'), lamp = B('Amber Lamp'), flag = B('Black Wool'), white = B('White Wool');
  // Ground: a level yard on a stone base, the hillside cut away above it.
  box(-S, Y - 12, -S, S, Y - 2, S, base); box(-S, Y - 1, -S, S, Y - 1, S, floor); box(-S, Y, -S, S, Y + 26, S, 0);
  // Curtain walls (two thick, a walk along the top behind crenels) and solid corner towers with cannons.
  for (let u = -S; u <= S; u++) for (let v = -S; v <= S; v++) {
    const ring = Math.max(Math.abs(u), Math.abs(v)), tower = Math.abs(u) >= S - 3 && Math.abs(v) >= S - 3;
    if (tower) { box(u, Y, v, u, Y + 9, v, stone); if (ring === S && (u + v) % 2 === 0) put(u, Y + 10, v, stone); }
    else if (ring >= S - 1) { box(u, Y, v, u, Y + 5, v, wall); if (ring === S && (u + v) % 2 === 0) put(u, Y + 6, v, wall); }
  }
  for (const v of [-(S - 2), S - 2]) box(S - 3, Y + 10, v, S, Y + 10, v, iron);               // cannons on the sea towers
  for (const u of [-1, 0, 1]) { box(-S, Y, u, -S + 1, Y + 3, u, 0); box(S - 1, Y, u, S, Y + 3, u, 0); } // land gate, sea gate
  for (let k = 0; k <= 5; k++) box(-S + 2, Y, -10 + k, -S + 2, Y + k, -10 + k, base);         // steps up onto the wall walk
  for (const [u, v] of [[-S + 2, -S + 4], [-S + 2, S - 4], [S - 4, -S + 2], [S - 4, S - 2]]) put(u, Y + 3, v, lamp);
  // The keep: two floors and a roof, stairs inside.
  const u0 = 2, u1 = 12, v0 = -6, v1 = 6;
  box(u0, Y, v0, u1, Y + 10, v1, stone); box(u0 + 1, Y, v0 + 1, u1 - 1, Y + 9, v1 - 1, 0);
  box(u0 + 1, Y + 5, v0 + 1, u1 - 1, Y + 5, v1 - 1, dark);
  box(u0, Y, -1, u0, Y + 2, 1, 0);                                                            // its door
  box(3, Y + 5, v1 - 1, 9, Y + 5, v1 - 1, 0);
  for (let k = 1; k <= 6; k++) box(4 + k, Y, v1 - 1, 4 + k, Y + k - 1, v1 - 1, dark);       // up to the first floor...
  box(6, Y + 10, v0 + 1, 9, Y + 10, v0 + 1, 0);
  for (let k = 0; k <= 4; k++) box(9 - k, Y + 6, v0 + 1, 9 - k, Y + 6 + k, v0 + 1, dark);    // ...and on up to the roof
  for (let u = u0; u <= u1; u++) for (let v = v0; v <= v1; v++) if ((u === u0 || u === u1 || v === v0 || v === v1) && (u + v) % 2 === 0) put(u, Y + 11, v, stone);
  for (const [u, v] of [[u0 + 1, 0], [u1 - 1, v0 + 2], [7, v1 - 2]]) put(u, Y + 2, v, lamp);
  // The flag.
  box(u0 + 1, Y + 11, v1 - 1, u0 + 1, Y + 18, v1 - 1, log);
  for (let y = Y + 15; y <= Y + 18; y++) for (let v = v1 - 5; v <= v1 - 2; v++) put(u0 + 1, y, v, (y === Y + 16 || y === Y + 17) && (v === v1 - 3 || v === v1 - 4) ? white : flag);
  // The jetty: on posts out over the sea.
  for (let u = S + 1; u <= S + 34; u++) { box(u, Y - 1, -1, u, Y - 1, 1, planks); box(u, Y, -1, u, Y + 3, 1, 0); if (u % 6 === 0) for (const v of [-2, 2]) box(u, Y - 16, v, u, Y, v, log); }
  // Treasure, and the crew.
  const chest = (u, y, v, coins, tier) => { const [x, z] = W(u, v); vol.chest(x, y, z, chestId(0), coins, tier); };
  chest(u1 - 1, Y, v0 + 1, 220, 2); chest(u1 - 1, Y + 11, 0, 600, 4);
  const guard = (u, y, v, n, t) => { const [x, z] = W(u, v); vol.marks.push(['guard', x + 0.5, y, z + 0.5, n, t]); };
  guard(-8, Y, 6, 3, 'pirate'); guard(-8, Y, -6, 2, 'pirate'); guard(7, Y, 0, 3, 'pirate'); guard(7, Y + 6, 0, 2, 'pirate');
  guard(0, Y + 6, S - 1, 2, 'pirate'); guard(0, Y + 6, -(S - 1), 2, 'pirate'); guard(7, Y + 11, 0, 3, 'captain');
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
