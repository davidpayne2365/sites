// World worker: builds one 32 x 32 chunk column (with a 16-block margin so light and faces are right at the
// edges), lights it, meshes its 8 sections and sends everything back as transferable buffers.
import { generate } from '../gen/world.js';
import { computeLight, meshSection, splitBelow } from './mesher.js';
import { H, GROUND } from '../gen/util.js';
import { T_SHAPE, SHAPE, BID } from '../blocks.js';

const C = 32, M = 16, SX = C + 2 * M;
const DEEP_CUT = GROUND - 8; // (y 56: below it is the deep, drawn apart: skipped while everyone is up on the ground)


// A distant copy of one big structure (a castle or a floating castle): its real blocks, built and then shrunk
// k times (each k x k x k cube becomes one block of its top-most material), lit and meshed like a chunk.
function lod({ x0, z0, sx, sz, k, box, seed, id }) {
  const vol = generate(x0, z0, sx, sz, seed, null, { noLand: true }); // (the far landscape mesh draws the land)
  const n = Math.ceil(sx / k), m = Math.ceil(sz / k), ny = H / k;
  const NX = Math.ceil(n / C), NZ = Math.ceil(m / C), LX = NX * C + 2, LZ = NZ * C + 2;
  const ids = new Uint16Array(LX * LZ * ny);
  const need = k === 2 ? 2 : Math.round(k * k * 0.75), G = GROUND; // about a k x k slab: thin walls survive
  for (let l = Math.floor(G / k); l < ny; l++) for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) {
    let cnt = 0, top = 0;
    for (let y = l * k + k - 1; y >= l * k; y--) for (let dz = 0; dz < k; dz++) for (let dx = 0; dx < k; dx++) {
      const x = i * k + dx, z = j * k + dz;
      if (x >= sx || z >= sz || y < G) continue;
      // Inside the structure's own clearing everything counts; outside it only what stands high (towers,
      // floating rock), so the labyrinth walls and trees around it are left to the far ground.
      const wx = x0 + x, wz = z0 + z;
      if (y < G + 12 && (wx < box[0] || wx > box[2] || wz < box[1] || wz > box[3])) continue;
      const b = vol.ids[x + sx * (z + sz * y)];
      if (!b || T_SHAPE[b] === SHAPE.cross) continue;
      cnt++; if (!top) top = b;
    }
    if (cnt >= need) ids[(i + 1) + LX * ((j + 1) + LZ * l)] = top;
  }
  // Seen from afar only the outside matters: fill air that can't be reached from outside (rooms, halls), so
  // their inner faces aren't meshed.
  {
    const seen = new Uint8Array(LX * LZ * ny), q = new Int32Array(LX * LZ * ny);
    let qh = 0, qt = 0;
    const push = i => { if (!seen[i] && !ids[i]) { seen[i] = 1; q[qt++] = i; } };
    for (let l = 0; l < ny; l++) for (let j = 0; j < LZ; j++) for (let i = 0; i < LX; i++) if (i === 0 || j === 0 || i === LX - 1 || j === LZ - 1 || l === ny - 1) push(i + LX * (j + LZ * l));
    while (qh < qt) {
      const c = q[qh++], i = c % LX, j = Math.floor(c / LX) % LZ, l = Math.floor(c / (LX * LZ));
      if (i > 0) push(c - 1); if (i < LX - 1) push(c + 1);
      if (j > 0) push(c - LX); if (j < LZ - 1) push(c + LX);
      if (l > Math.floor(G / k)) push(c - LX * LZ); if (l < ny - 1) push(c + LX * LZ);
    }
    const fill = BID['Stone'];
    for (let l = Math.floor(G / k); l < ny; l++) for (let c = l * LX * LZ, e = c + LX * LZ; c < e; c++) if (!ids[c] && !seen[c]) ids[c] = fill;
  }
  const light = computeLight(ids, LX, LZ, ny);
  // All sections merged into one solid and one see-through mesh (one draw call each per structure).
  const lists = { solid: [], trans: [] }, used = new Set();
  for (let sz_ = 0; sz_ < NZ; sz_++) for (let sx_ = 0; sx_ < NX; sx_++) for (let sy = Math.floor(G / k / C); sy < ny / C; sy++) {
    const mm = meshSection(ids, light, LX, LZ, 0, ny, 1 + sx_ * C, 1 + sz_ * C, sy * C);
    if (!mm) continue;
    for (const u of mm.used) used.add(u);
    for (const kind of ['solid', 'trans']) if (mm[kind]) lists[kind].push([mm[kind], sx_ * C * 16, sz_ * C * 16]);
  }
  const merge = list => {
    if (!list.length) return null;
    let nv = 0, ni = 0;
    for (const [p] of list) { nv += p.pos.length / 4; ni += p.idx.length; }
    const pos = new Int16Array(nv * 4), dat = new Uint16Array(nv * 2), idx = new Uint32Array(ni);
    let v = 0, i = 0;
    for (const [p, ox, oz] of list) {
      const n = p.pos.length / 4;
      for (let q = 0; q < n; q++) { pos[(v + q) * 4] = p.pos[q * 4] + ox; pos[(v + q) * 4 + 1] = p.pos[q * 4 + 1]; pos[(v + q) * 4 + 2] = p.pos[q * 4 + 2] + oz; pos[(v + q) * 4 + 3] = p.pos[q * 4 + 3]; }
      dat.set(p.dat.subarray(0, n * 2), v * 2);
      for (let q = 0; q < p.idx.length; q++) idx[i + q] = p.idx[q] + v;
      v += n; i += p.idx.length;
    }
    return { pos, dat, idx };
  };
  const solid = merge(lists.solid), trans = merge(lists.trans), transfer = [];
  for (const part of [solid, trans]) if (part) transfer.push(part.pos.buffer, part.dat.buffer, part.idx.buffer);
  self.postMessage({ type: 'lod', id, x0, z0, k, solid, trans, used: [...used], dims: [n, ny, m] }, transfer);
}

// The coin trail through a place with a final chest (a castle, sky or floating castle, a dungeon, caves or a mine):
// builds the place, finds every spot a player can stand in it, then orders its unopened chests as a tour from where
// you are (always the nearest next, the final chest last) and returns the way to each one as coin positions.
//   box: [x0, z0, x1, z1] to build; under: only chests below ground (an underground system), else at or above the
//   crypts; start: where you are; final: the final chest's key (or null: the highest tier); opened: chests to skip.

self.onmessage = e => {
  const msg = e.data;
  if (msg.type === 'lod') { lod(msg); return; }
  if (msg.type !== 'gen') return;
  const { cx, cz, seed, edits, id } = msg;
  const t0 = performance.now();
  const x0 = cx * C - M, z0 = cz * C - M;
  const vol = generate(x0, z0, SX, SX, seed, edits);
  const t1 = performance.now();
  const light = computeLight(vol.ids, SX, SX, H);
  // Which blocks are the player's own (they get auto-trim).
  let mark = null;
  if (edits && edits.length) {
    mark = new Uint8Array(vol.ids.length);
    for (const [x, y, z, eid] of edits) if (eid && x >= x0 && x < x0 + SX && z >= z0 && z < z0 + SX && y >= 0 && y < H) mark[(x - x0) + SX * ((z - z0) + SX * y)] = 1;
  }
  const t2 = performance.now();
  const meshes = [], transfer = [];
  for (let sy = 0; sy < H / C; sy++) {
    const m = meshSection(vol.ids, light, SX, SX, 0, H, M, M, sy * C, mark);
    // (the deep, below DEEP_CUT, kept apart: see splitBelow)
    if (m && sy * C < DEEP_CUT) { [m.solid, m.dsolid] = splitBelow(m.solid, DEEP_CUT); [m.trans, m.dtrans] = splitBelow(m.trans, DEEP_CUT); }
    meshes.push(m);
    if (m) for (const part of [m.solid, m.trans, m.dsolid, m.dtrans]) if (part) transfer.push(part.pos.buffer, part.dat.buffer, part.idx.buffer);
  }
  const t3 = performance.now();
  // The column's own blocks and light, section by section (uniform sections are sent as a single value).
  const sections = [];
  for (let sy = 0; sy < H / C; sy++) {
    const ids = new Uint16Array(C * C * C), lt = new Uint8Array(C * C * C);
    let uni = true;
    const first = vol.ids[M + SX * (M + SX * sy * C)], firstL = light[M + SX * (M + SX * sy * C)];
    for (let y = 0; y < C; y++) for (let z = 0; z < C; z++) {
      const src = M + SX * (z + M + SX * (y + sy * C)), dst = C * (z + C * y);
      for (let x = 0; x < C; x++) {
        const a = vol.ids[src + x], l = light[src + x];
        ids[dst + x] = a; lt[dst + x] = l;
        if (a !== first || l !== firstL) uni = false;
      }
    }
    if (uni) sections.push({ uni: first, uniL: firstL });
    else { sections.push({ ids, light: lt }); transfer.push(ids.buffer, lt.buffer); }
  }
  // Map: the highest visible block of every column.
  const topId = new Uint16Array(C * C), topY = new Uint8Array(C * C);
  for (let z = 0; z < C; z++) for (let x = 0; x < C; x++) {
    for (let y = H - 1; y >= 0; y--) {
      const b = vol.ids[x + M + SX * (z + M + SX * y)];
      if (b && T_SHAPE[b] !== SHAPE.cross) { topId[x + z * C] = b; topY[x + z * C] = y; break; }
    }
  }
  transfer.push(topId.buffer, topY.buffer);
  const inside = ([x, , z]) => x >= cx * C && x < cx * C + C && z >= cz * C && z < cz * C + C;
  const insideF = f => f[1] >= cx * C && f[1] < cx * C + C && f[3] >= cz * C && f[3] < cz * C + C;
  self.postMessage({
    type: 'col', id, cx, cz, sections, meshes, topId, topY,
    chests: vol.chests.filter(inside),
    fx: vol.fx.filter(insideF),
    marks: vol.marks.filter(m => m[1] >= cx * C && m[1] < cx * C + C && m[3] >= cz * C && m[3] < cz * C + C),
    ms: [t1 - t0, t2 - t1, t3 - t2],
  }, transfer);
};
