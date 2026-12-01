// The great city in the middle of the valley (after Oblivion's Imperial City): an island in a ring-shaped lake,
// four bridges to four gates in a towered outer wall, districts of houses on paved streets, a garden ring inside an
// inner wall, and in the middle a white tower that can be seen from every peak. All generated here: each chunk
// builds only the parts that reach into it.
import { hash, mix } from './util.js';
import { B, tree } from './decor.js';
import { CITY_H, CITY_WALL, CITY_ISLE, CITY_ROAD_R, CITY_OUT, WATER, groundAt } from './terrain.js';

const Y = CITY_H; // street level (the ground block is at Y - 1)
let M = null;
function mats() {
  if (M) return M;
  M = {
    wall: mix([[B('castle_brick_02_white'), 7], [B('white_sandstone_bricks'), 3]], 0xc17, 4),
    white: mix([[B('white_sandstone_bricks'), 6], [B('castle_brick_02_white'), 4]], 0xc18, 4),
    trim: B('marble_01'), plaza: B('marble_tiles'), grass: B('Grass'),
    pave: mix([[B('cobblestone_floor_08'), 7], [B('cobblestone_floor_04'), 3]], 0xc19, 4),
    roofs: [B('red_slate_roof_tiles_01'), B('clay_roof_tiles'), B('grey_roof_tiles'), B('roof_slates_02'), B('ceramic_roof_01')],
    walls: [B('plastered_wall'), B('beige_wall_001'), B('castle_brick_01'), B('red_brick'), B('white_sandstone_bricks')],
    beam: B('dark_wood'), glass: B('Glass'), lamp: B('Amber Lamp'), gold: B('Gilded Metal'),
  };
  return M;
}

// A round tower with a cone roof.
function tower(vol, cx, cz, r, y0, h, m, roof) {
  vol.cyl(cx, cz, r, y0, y0 + h - 1, m);
  vol.cyl(cx, cz, r + 0.6, y0 + h - 2, y0 + h - 1, mats().trim, 1);
  const n = Math.ceil(r * 1.6);
  for (let i = 0; i < n; i++) vol.cyl(cx, cz, r + 1 - i * (r + 1) / n, y0 + h + i, y0 + h + i, roof);
}

// A town house: timber corners and floor bands, windows, a hipped roof. Sometimes a slim tower instead.
function house(vol, x0, z0, w, d, seed) {
  const m = mats(), r = hash(x0, z0, seed, 0x405e);
  if (r % 17 === 0) { tower(vol, x0 + w / 2, z0 + d / 2, 3.5, Y, 18 + (r >> 5) % 14, m.walls[(r >> 3) % m.walls.length], m.roofs[(r >> 7) % m.roofs.length]); return; }
  const stories = 2 + (r >> 4) % 3, top = Y + stories * 4, x1 = x0 + w - 1, z1 = z0 + d - 1;
  const wall = m.walls[(r >> 3) % m.walls.length], roof = m.roofs[(r >> 7) % m.roofs.length];
  vol.fill(x0, Y, z0, x1, top - 1, z1, wall);
  for (const [cx, cz] of [[x0, z0], [x1, z0], [x0, z1], [x1, z1]]) vol.fill(cx, Y, cz, cx, top - 1, cz, m.beam);
  for (let s = 1; s < stories; s++) { vol.shell(x0, Y + s * 4 - 1, z0, x1, Y + s * 4 - 1, z1, m.beam); }
  // Windows: two blocks tall in the middle of each story, every third block along each wall.
  for (let s = 0; s < stories; s++) {
    const wy = Y + s * 4 + 1;
    for (let x = x0 + 2; x < x1 - 1; x += 3) for (const z of [z0, z1]) vol.fill(x, wy, z, x, wy + 1, z, m.glass);
    for (let z = z0 + 2; z < z1 - 1; z += 3) for (const x of [x0, x1]) vol.fill(x, wy, z, x, wy + 1, z, m.glass);
  }
  // Door on a random side.
  const side = (r >> 9) & 3, mx = (x0 + x1) >> 1, mz = (z0 + z1) >> 1;
  const [dx, dz] = [[mx, z0], [mx, z1], [x0, mz], [x1, mz]][side];
  vol.fill(dx, Y, dz, dx, Y + 2, dz, m.beam);
  // Hipped roof, one block of overhang, stepping in a block each layer.
  for (let k = 0; ; k++) {
    const ax = x0 - 1 + k, bx = x1 + 1 - k, az = z0 - 1 + k, bz = z1 + 1 - k;
    if (ax > bx || az > bz) break;
    vol.fill(ax, top + k, az, bx, top + k, bz, roof);
  }
  if ((r >> 12) % 3 === 0) vol.fill(x1 - 2, top, z1 - 2, x1 - 2, top + Math.min(w, d) / 2 + 2, z1 - 2, m.walls[2]); // chimney
}

// Run fn(x, z) for each cell of a strip along direction (ux, uz) from distance a0 to a1, lateral -l..l.
function strip(ux, uz, a0, a1, l, fn) {
  for (let a = a0; a <= a1; a++) for (let s = -l; s <= l; s++) fn(Math.round(ux * a - uz * s), Math.round(uz * a + ux * s), a, s);
}

export function buildCity(vol, seed) {
  if (!vol.overlaps(-CITY_OUT - 6, -CITY_OUT - 6, CITY_OUT + 6, CITY_OUT + 6)) return;
  const m = mats();
  // 1. The ground: a marble plaza, a garden ring, paved streets out to the wall.
  vol.each(-CITY_ISLE, -CITY_ISLE, CITY_ISLE, CITY_ISLE, (x, z) => {
    const d = Math.hypot(x + 0.5, z + 0.5);
    if (d < 34) vol.set(x, Y - 1, z, m.plaza);
    else if (d < 62) vol.set(x, Y - 1, z, m.grass);
    else if (d < CITY_WALL) vol.set(x, Y - 1, z, m.pave);
  });
  const DIRS = [[1, 0], [0, 1], [-1, 0], [0, -1]];
  // 2. The outer wall: white stone, a marble cap and battlements, with four gates.
  if (vol.overlaps(-CITY_WALL - 12, -CITY_WALL - 12, CITY_WALL + 12, CITY_WALL + 12)) {
    vol.cyl(0, 0, CITY_WALL + 4, Y, Y + 21, m.wall, 4);
    vol.cyl(0, 0, CITY_WALL + 4.6, Y + 21, Y + 21, m.trim, 5.2);
    vol.each(-CITY_WALL - 6, -CITY_WALL - 6, CITY_WALL + 6, CITY_WALL + 6, (x, z) => {
      const d = Math.hypot(x + 0.5, z + 0.5);
      if (d > CITY_WALL + 2.8 && d < CITY_WALL + 4.6 && ((x + z) & 1) === 0) vol.fill(x, Y + 22, z, x, Y + 23, z, m.wall);
    });
    for (const [ux, uz] of DIRS) {
      strip(ux, uz, CITY_WALL - 2, CITY_WALL + 6, 5, (x, z) => vol.fill(x, Y, z, x, Y + 13, z, 0));
      // Gatehouse: two big towers either side.
      for (const s of [-1, 1]) tower(vol, ux * (CITY_WALL + 2) - uz * 12 * s, uz * (CITY_WALL + 2) + ux * 12 * s, 6.5, Y, 34, m.white, m.roofs[0]);
    }
    for (let k = 0; k < 12; k++) { const a = (k + 0.5) * Math.PI / 6; tower(vol, Math.cos(a) * (CITY_WALL + 2), Math.sin(a) * (CITY_WALL + 2), 6, Y, 30, m.white, m.roofs[0]); }
  }
  // 3. Four bridges over the lake to the gates, on arches.
  for (const [ux, uz] of DIRS) {
    strip(ux, uz, CITY_WALL + 6, CITY_ROAD_R - 10, 5, (x, z, a, s) => {
      if (Math.abs(s) <= 4) vol.set(x, Y - 1, z, m.pave);
      if (Math.abs(s) === 5) { vol.fill(x, Y - 1, z, x, Y, z, m.wall); if (a % 6 === 0) vol.set(x, Y + 1, z, m.trim); }
      if (a % 14 < 3) vol.fill(x, WATER - 5, z, x, Y - 2, z, m.wall); // piers
      else if (Math.abs(s) <= 5) vol.set(x, Y - 2, z, m.wall);
    });
  }
  // 4. Districts: houses on a grid of lots between the inner wall and the ring road, clear of the four avenues.
  const LOT = 14;
  for (let j = -15; j < 15; j++) for (let i = -15; i < 15; i++) {
    const cx = i * LOT + LOT / 2, cz = j * LOT + LOT / 2, d = Math.hypot(cx, cz);
    if (d < 76 || d > CITY_WALL - 20 || Math.abs(cx) < 12 || Math.abs(cz) < 12) continue;
    const r = hash(i, j, seed, 0xc17e);
    if (r % 11 === 0) continue; // a little square
    const w = 8 + (r % 4), dd = 8 + ((r >> 2) % 4), x0 = Math.round(cx - w / 2 + ((r >> 4) % 3) - 1), z0 = Math.round(cz - dd / 2 + ((r >> 6) % 3) - 1);
    if (!vol.overlaps(x0 - 2, z0 - 2, x0 + w + 2, z0 + dd + 2)) continue;
    house(vol, x0, z0, w, dd, seed);
  }
  // 3b. Where each bridge comes off the lake: a causeway stepping down (one block every two) until it meets the road
  // or the land, so no bridge ends in the air.
  for (const [ux, uz] of DIRS) {
    const a0 = CITY_ROAD_R - 10;
    if (!vol.overlaps(Math.min(ux * a0, ux * CITY_OUT) - 6, Math.min(uz * a0, uz * CITY_OUT) - 6, Math.max(ux * a0, ux * CITY_OUT) + 6, Math.max(uz * a0, uz * CITY_OUT) + 6)) continue;
    // Standing height along the middle: never below the land, coming down from the bridge no steeper than one block in
    // two, and level wherever the road (or land) just ahead is up at bridge height (so there's no dip before it).
    const land = []; for (let a = a0; a <= CITY_OUT + 10; a++) land.push(Math.round(groundAt(ux * a, uz * a, seed)));
    for (let a = a0; a <= CITY_OUT; a++) {
      const k = a - a0, ahead = Math.max(...land.slice(k + 1, k + 9));
      const stand = Math.max(land[k], Math.min(Y, Math.max(Y - Math.floor(k / 2), ahead)));
      if (stand <= land[k] && k > 0) break; // (the land or the road carries on from here)
      const deck = stand - 1;
      for (let s = -5; s <= 5; s++) {
        const x = Math.round(ux * a - uz * s), z = Math.round(uz * a + ux * s), gg = Math.round(groundAt(x, z, seed));
        vol.fill(x, Math.max(WATER - 5, Math.min(gg - 1, deck - 1)), z, x, deck - 1, z, m.wall);
        vol.set(x, deck, z, Math.abs(s) === 5 ? m.wall : m.pave);
        vol.fill(x, deck + 1, z, x, deck + (Math.abs(s) === 5 ? 1 : 4), z, Math.abs(s) === 5 ? m.wall : 0);
      }
    }
  }
  // Street lamps along the avenues.
  for (const [ux, uz] of DIRS) for (let a = 72; a < CITY_WALL - 6; a += 16) for (const s of [-7, 7]) {
    const x = Math.round(ux * a - uz * s), z = Math.round(uz * a + ux * s);
    vol.fill(x, Y, z, x, Y + 2, z, m.beam); vol.set(x, Y + 3, z, m.lamp);
  }
  // 5. The inner wall and the garden ring.
  if (vol.overlaps(-80, -80, 80, 80)) {
    vol.cyl(0, 0, 64, Y, Y + 9, m.wall, 2);
    vol.cyl(0, 0, 64.6, Y + 10, Y + 10, m.trim, 3.2);
    for (const [ux, uz] of DIRS) strip(ux, uz, 60, 66, 4, (x, z) => vol.fill(x, Y, z, x, Y + 7, z, 0));
    for (let k = 0; k < 28; k++) { const a = k * Math.PI * 2 / 28 + 0.06; if (k % 7 === 0) continue; tree(vol, Math.round(Math.cos(a) * 48), Y, Math.round(Math.sin(a) * 48), k % 2 ? 'oak' : 'aspen', 1.1); }
    // 6. The great white tower: a stepped base, a tall shaft with window slits, a crown and a golden spire.
    vol.cyl(0, 0, 18, Y, Y + 15, m.white);
    vol.cyl(0, 0, 18.6, Y + 15, Y + 15, m.trim, 2);
    vol.cyl(0, 0, 13, Y + 16, Y + 39, m.white);
    vol.cyl(0, 0, 13.6, Y + 39, Y + 39, m.trim, 2);
    vol.cyl(0, 0, 9, Y + 40, Y + 179, m.white);
    for (let y = Y + 46; y < Y + 176; y += 9) for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4 + (y & 8 ? 0.39 : 0); vol.fill(Math.round(Math.cos(a) * 8.6), y, Math.round(Math.sin(a) * 8.6), Math.round(Math.cos(a) * 8.6), y + 2, Math.round(Math.sin(a) * 8.6), m.glass); }
    vol.cyl(0, 0, 11.5, Y + 180, Y + 183, m.trim);
    vol.each(-12, -12, 12, 12, (x, z) => { const d = Math.hypot(x + 0.5, z + 0.5); if (d > 10.5 && d < 11.6 && ((x + z) & 1) === 0) vol.set(x, Y + 184, z, m.white); });
    for (let i = 0; i < 34; i++) vol.cyl(0, 0, 7.5 - i * 0.21, Y + 184 + i, Y + 184 + i, i > 26 ? m.gold : m.white);
    vol.fill(0, Y + 218, 0, 0, Y + 222, 0, m.gold);
    // Doors into the base on all four sides.
    for (const [ux, uz] of DIRS) strip(ux, uz, 14, 19, 2, (x, z) => vol.fill(x, Y, z, x, Y + 4, z, 0));
  }
  vol.marks.push(['castle', 0, Y, 0, 'The White City', 'city']);
}
