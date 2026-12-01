// Mountainside places: a great dwarven door carved into the rock face above a ledge, and behind it one of three things:
// a dwarven great hall (pillars, fires, a long table, a throne and a treasure vault), a dwarven forge (lava channels,
// anvils, furnaces) or the deep gate (a long stair down to a glowing cavern with an underground castle in it).
// Everything is laid out in the place's own frame: u across the door, w into the mountain, y up from the door sill.
import { B, chestId } from './decor.js';
import { GROUND as G } from './util.js';
import { buildDeepCastle } from './castle.js';
import { mountSites } from './terrain.js';
import { placeName } from './util.js';

let M = null;
const mats = () => M || (M = {
  air: 0, wall: B('stone_brick_wall_001'), dark: B('dark_brick_wall'), floor: B('stone_tiles_02'), pillar: B('castle_brick_01'),
  gold: B('Gilded Metal'), wood: B('dark_wood'), bench: B('Dark Wood Slab'), steel: B('Steel Block'), fire: B('Fire'), torch: B('Torch'),
  lamp: B('Amber Lamp'), lava: B('Lava Source'), furnace: B('Furnace'), bars: B('Iron Bars'), moss: B('Moss Block'),
  crystals: [B('Glow Crystal Blue'), B('Glow Crystal Purple'), B('Glow Crystal White')],
});
export const mountName = m => (m.type === 'sealed' ? 'The Skyforge Gate' : `${{ hall: 'Dwarven Hall', forge: 'Dwarven Forge', deep: 'Deep Gate' }[m.type]} of ${placeName(m.seed)}`);
// The sealed gate of the Skyforge: every block of it (opened by the game once every quest is done).
export function sealedGate(seed) {
  const m = mountSites(seed).find(q => q.type === 'sealed'); if (!m) return null;
  const Ux = -m.az, Uz = m.ax, Wx = -m.ax, Wz = -m.az, cells = [];
  const add = (u, y) => cells.push([m.x + u * Ux + Wx, m.h0 + y, m.z + u * Uz + Wz]);
  for (let y = 0; y <= 16; y++) for (let u = -6; u <= 6; u++) add(u, y);
  for (let u = -5; u <= 5; u++) add(u, 17);
  for (let u = -3; u <= 3; u++) add(u, 18);
  return { m, cells, inside: [m.x + Wx * 62, m.h0, m.z + Wz * 62] };
}

export function buildMountains(vol, seed) {
  for (const m of mountSites(seed)) {
    if (!vol.overlaps(m.x - 170, m.z - 170, m.x + 170, m.z + 170)) continue;
    buildMountain(vol, m);
  }
}

function buildMountain(vol, m) {
  const K = mats(), Y = m.h0, Ux = -m.az, Uz = m.ax, Wx = -m.ax, Wz = -m.az;
  const at = (u, w) => [m.x + u * Ux + w * Wx, m.z + u * Uz + w * Wz];
  // A box in the place's frame (inclusive), filled with m (0 = carve it out).
  const box = (u0, u1, y0, y1, w0, w1, mat) => {
    const [ax, az] = at(u0, w0), [bx, bz] = at(u1, w1);
    vol.fill(Math.min(ax, bx), Y + y0, Math.min(az, bz), Math.max(ax, bx), Y + y1, Math.max(az, bz), mat);
  };
  const set = (u, y, w, mat) => { const [x, z] = at(u, w); vol.set(x, Y + y, z, mat); };
  // Chests face back toward the door: facing index of the direction (m.ax, m.az).
  const facing = m.az > 0 ? 0 : m.ax < 0 ? 1 : m.az < 0 ? 2 : 3;
  const chest = (u, y, w, coins, tier) => { const [x, z] = at(u, w); vol.chest(x, Y + y, z, chestId(facing), coins, tier); };
  // A room: carved out, floored, walled and roofed.
  const room = (u0, u1, h, w0, w1, wall = K.wall) => {
    box(u0 - 1, u1 + 1, -1, h + 1, w0, w1 + 1, wall);
    box(u0, u1, 0, h, w0, w1, 0);
    box(u0, u1, -1, -1, w0, w1, K.floor);
  };

  if (m.type === 'sealed') {
    // The great door of the Skyforge: a towering arch between giant pillars, sealed by a dark gate banded in gold.
    box(-14, 14, -1, 26, 0, 0, K.wall);
    box(-14, -12, -1, 26, -2, 0, K.pillar); box(12, 14, -1, 26, -2, 0, K.pillar); box(-14, -12, 26, 26, -2, 0, K.gold); box(12, 14, 26, 26, -2, 0, K.gold);
    box(-6, 6, 0, 16, 0, 1, 0); box(-5, 5, 17, 17, 0, 1, 0); box(-3, 3, 18, 18, 0, 1, 0);
    box(-7, -7, 0, 18, 0, 0, K.gold); box(7, 7, 0, 18, 0, 0, K.gold); box(-6, 6, 19, 19, 0, 0, K.gold); box(-4, 4, 20, 20, 0, 0, K.gold);
    for (let u = -6; u <= 6; u += 3) set(u, 22, 0, K.lamp);
    box(-6, 6, 0, 16, 1, 1, K.dark); box(-5, 5, 17, 17, 1, 1, K.dark); box(-3, 3, 18, 18, 1, 1, K.dark);
    box(-6, 6, 5, 5, 1, 1, K.gold); box(-6, 6, 11, 11, 1, 1, K.gold); box(0, 0, 0, 16, 1, 1, K.gold);
    for (const u of [-3, 3]) set(u, 8, 1, K.lamp);
    for (const u of [-10, 10]) { set(u, 0, -8, K.steel); set(u, 1, -8, K.fire); }
    // The Skyforge: a grand way in, then the great forge hall.
    room(-6, 6, 16, 2, 20);
    for (const w of [5, 10, 15]) { set(-6, 0, w, K.torch); set(6, 0, w, K.torch); }
    room(-20, 20, 28, 21, 90, K.dark);
    for (let w = 26; w <= 86; w += 8) for (const u of [-13, 12]) { box(u, u + 1, 0, 28, w, w + 1, K.pillar); box(u, u + 1, 26, 26, w, w + 1, K.gold); }
    box(-7, 7, -1, -1, 65, 79, K.steel); box(-6, 6, -1, -1, 66, 78, K.lava);
    box(-2, 2, 0, 2, 56, 60, K.steel); box(-3, 3, 3, 3, 56, 60, K.gold);
    for (const [u, w] of [[-9, 64], [9, 64], [-9, 80], [9, 80]]) { set(u, 0, w, K.steel); set(u, 1, w, K.fire); }
    for (let w = 26; w <= 86; w += 10) set(0, 28, w, K.lamp);
    chest(-4, 0, 88, 3000, 6); chest(0, 0, 89, 5000, 6); chest(4, 0, 88, 3000, 6);
    const [sx, sz] = at(0, 2); vol.marks.push(['castle', sx, Y, sz, mountName(m), 'dwarf']);
    return;
  }
  // --- The door: a dressed rock face, a tall arched doorway framed in gold, runes, pillars and fires on the ledge.
  box(-7, 7, -1, 14, 0, 0, K.wall);
  box(-3, 3, 0, 8, 0, 0, 0); box(-2, 2, 9, 9, 0, 0, 0); box(-1, 1, 10, 10, 0, 0, 0);
  box(-4, -4, 0, 10, 0, 0, K.gold); box(4, 4, 0, 10, 0, 0, K.gold); box(-3, 3, 11, 11, 0, 0, K.gold);
  for (const u of [-2, 0, 2]) set(u, 12, 0, K.lamp);
  box(-7, -6, -1, 14, -1, 0, K.pillar); box(6, 7, -1, 14, -1, 0, K.pillar);
  box(-7, -6, 14, 14, -1, 0, K.gold); box(6, 7, 14, 14, -1, 0, K.gold);
  for (const u of [-6, 6]) { set(u, 0, -6, K.steel); set(u, 1, -6, K.fire); }
  // --- The way in.
  room(-3, 3, 7, 1, 14);
  for (const w of [3, 7, 11]) { set(-3, 0, w, K.torch); set(3, 0, w, K.torch); }

  if (m.type === 'hall') {
    room(-13, 13, 15, 15, 56);
    for (let w = 20; w <= 50; w += 6) for (const u of [-8, 7]) { box(u, u + 1, 0, 15, w, w + 1, K.pillar); box(u, u + 1, 13, 13, w, w + 1, K.gold); }
    for (let w = 23; w <= 47; w += 12) for (const u of [-11, 11]) { set(u, 0, w, K.steel); set(u, 1, w, K.fire); }
    box(-1, 1, 0, 0, 24, 44, K.wood); box(-3, -3, 0, 0, 25, 43, K.bench); box(3, 3, 0, 0, 25, 43, K.bench);
    box(-1, 1, 0, 0, 51, 52, K.gold); box(-1, 1, 1, 3, 53, 53, K.gold);
    for (let w = 20; w <= 52; w += 8) set(0, 15, w, K.lamp);
    // The vault behind the throne.
    room(-5, 5, 7, 58, 66); box(-2, 2, 0, 4, 57, 57, 0);
    set(-4, 0, 60, K.torch); set(4, 0, 60, K.torch);
    chest(-3, 0, 65, 600, 4); chest(0, 0, 66, 900, 5); chest(3, 0, 65, 600, 4);
  } else if (m.type === 'forge') {
    room(-15, 15, 12, 15, 46, K.dark);
    for (const u of [-9, 9]) { box(u - 1, u + 1, -2, -2, 17, 44, K.dark); box(u - 1, u + 1, -1, -1, 17, 44, K.lava); box(u - 2, u - 2, 0, 0, 17, 44, K.bars); box(u + 2, u + 2, 0, 0, 17, 44, K.bars); }
    for (const w of [20, 30, 40]) { set(0, 0, w, K.steel); set(-4, 0, w + 4, K.steel); set(4, 0, w + 4, K.steel); }
    for (let w = 19; w <= 43; w += 6) { set(-14, 0, w, K.furnace); set(14, 0, w, K.furnace); set(-14, 1, w, K.fire); set(14, 1, w, K.fire); }
    for (let w = 20; w <= 44; w += 8) set(0, 12, w, K.lamp);
    room(-3, 3, 5, 48, 53, K.dark); box(-2, 2, 0, 4, 47, 47, 0);
    chest(0, 0, 53, 700, 4); set(-3, 0, 50, K.torch); set(3, 0, 50, K.torch);
  } else {
    // The deep gate: a long stair down to a cavern.
    const STEPS = 55;
    for (let i = 0; i <= STEPS; i++) {
      const w = 15 + i, f = -i;
      box(-3, 3, f - 1, f + 7, w, w, K.wall); box(-2, 2, f, f + 6, w, w, 0); box(-2, 2, f - 1, f - 1, w, w, K.floor);
      if (i % 8 === 4) { set(-2, f, w, K.torch); set(2, f, w, K.torch); }
    }
    const wc = 15 + STEPS + 46, yF = -STEPS - 1, R = 46;
    for (let w = wc - R; w <= wc + R; w++) for (let u = -R; u <= R; u++) {
      const dd = (u * u + (w - wc) * (w - wc)) / (R * R); if (dd >= 1) continue;
      const hgt = Math.round(4 + 18 * Math.sqrt(1 - dd));
      box(u, u, yF, yF + hgt, w, w, 0); box(u, u, yF - 1, yF - 1, w, w, K.moss);
    }
    for (let i = 0; i < 46; i++) {
      const a = i * 2.39996, r = 36 + (i * 37 % 9);
      const u = Math.round(Math.cos(a) * r), w = Math.round(wc + Math.sin(a) * r), cr = K.crystals[i % 3];
      set(u, yF, w, cr); if (i % 3 === 0) set(u, yF + 1, w, cr);
    }
    // The underground castle, its gate toward the stair.
    const [ax, az] = at(-32, wc - 32), [bx, bz] = at(31, wc + 31);
    const c = { kind: 'castle', seed: m.seed, tall: false, bx0: Math.min(ax, bx), bz0: Math.min(az, bz), bx1: Math.max(ax, bx), bz1: Math.max(az, bz),
      gate: m.ax < 0 ? 0 : m.ax > 0 ? 1 : m.az < 0 ? 2 : 3 };
    const dy = (Y + yF) - G, L = [vol.coins.length, vol.chests.length, vol.fx.length, vol.marks.length, vol.portals.length];
    vol.dy = dy; buildDeepCastle(vol, c, 'keep'); vol.dy = 0;
    for (let i = L[0]; i < vol.coins.length; i++) vol.coins[i][1] += dy;
    for (let i = L[1]; i < vol.chests.length; i++) vol.chests[i][1] += dy;
    for (let i = L[2]; i < vol.fx.length; i++) vol.fx[i][2] += dy;
    for (let i = L[3]; i < vol.marks.length; i++) vol.marks[i][2] += dy;
    for (let i = L[4]; i < vol.portals.length; i++) { const p = vol.portals[i]; p[1] += dy; p[4] += dy; p[7] += dy; }
  }
  const [dx, dz] = at(0, 2);
  vol.marks.push(['castle', dx, Y, dz, mountName(m), 'dwarf']);
}
