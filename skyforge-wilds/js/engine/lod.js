// Distant structures: every castle and floating castle out to the horizon is built for real by a worker and
// shrunk (2x just past the loaded chunks, 4x and 8x farther), so the skyline shows the actual towers, spires and islands you can go to.
// The copies fade into the real chunks: their shader skips everything inside the loaded radius.
import * as THREE from 'three';
import { regionPlan, RS } from '../gen/maze.js';
import { siteOf } from '../gen/terrain.js';

const BIG = { castle: 40, ruins: 40, skycastle: 40, floating: 72,
  watchtower: 16, shrine: 16, ruin: 16, statues: 16, fountain: 16, well: 16, garden: 16, gazebo: 16, grove: 16 };
// Far copies are built once and kept: in memory for the session, and (the 4x and 8x ones, which are what you see from
// the peaks) in the browser's IndexedDB, so the next visit loads them instead of rebuilding. Bump CACHE_VERSION
// whenever the world generator changes what places look like.
const CACHE_VERSION = 'wilds-1';
let dbp = null;
function db() {
  if (dbp) return dbp;
  dbp = new Promise(res => {
    try { const r = indexedDB.open('skyforge-wilds-far', 1); r.onupgradeneeded = () => r.result.createObjectStore('m'); r.onsuccess = () => res(r.result); r.onerror = () => res(null); }
    catch (e) { res(null); }
  });
  return dbp;
}
const idbGet = key => db().then(d => d && new Promise(res => { try { const q = d.transaction('m').objectStore('m').get(key); q.onsuccess = () => res(q.result || null); q.onerror = () => res(null); } catch (e) { res(null); } }));
const idbPut = (key, v) => db().then(d => { try { if (d) d.transaction('m', 'readwrite').objectStore('m').put(v, key); } catch (e) { /* full or blocked: fine */ } });
const idbDel = key => db().then(d => { try { if (d) d.transaction('m', 'readwrite').objectStore('m').delete(key); } catch (e) { /* ignore */ } });

export class FarStructures {
  constructor({ scene, world, textures, materials, seed, layer }) {
    Object.assign(this, { scene, world, textures, materials, seed, layer });
    this.items = new Map();   // key -> structure
    this.plans = new Map();   // 'rx,rz' -> [structures] (cached)
    this.seq = 0;
    this.cache = new Map(); // 'key|k' -> a built far copy
    this.checked = new Set(); // 'key|k' already looked up in IndexedDB
    this.byReq = new Map();
    world.onLod = m => this.receive(m);
  }
  structuresOf(rx, rz) {
    const key = rx + ',' + rz;
    if (this.plans.has(key)) return this.plans.get(key);
    const plan = regionPlan(rx, rz, this.seed), out = [];
    const site = siteOf(rx, rz, this.seed); void plan;
    for (const c of site ? [site.c] : []) { // only places that are really built
      const m = BIG[c.kind];
      if (!m || (this.world.done || []).includes(`${c.bx0},${c.bz0}`)) continue; // brought down: nothing on the skyline
      const x0 = Math.floor((c.bx0 - m) / 4) * 4, z0 = Math.floor((c.bz0 - m) / 4) * 4;
      const sx = Math.ceil((c.bx1 + m + 1 - x0) / 4) * 4, sz = Math.ceil((c.bz1 + m + 1 - z0) / 4) * 4;
      out.push({ key: `${c.bx0},${c.bz0}`, x0, z0, sx, sz, box: [c.bx0, c.bz0, c.bx1, c.bz1], cx: x0 + sx / 2, cz: z0 + sz / 2, r: Math.hypot(sx, sz) / 2, kind: c.kind });
    }
    // The great city (see gen/city.js), in tiles so each far copy stays a manageable size.
    if (rx === 0 && rz === 0) for (let tz = -3; tz < 3; tz++) for (let tx = -3; tx < 3; tx++) {
      const x0 = tx * 104, z0 = tz * 104;
      out.push({ key: `city:${tx},${tz}`, x0, z0, sx: 104, sz: 104, box: [x0, z0, x0 + 103, z0 + 103], cx: x0 + 52, cz: z0 + 52, r: 74, kind: 'city' });
    }
    this.plans.set(key, out);
    if (this.plans.size > 4000) this.plans.clear();
    return out;
  }
  // radius: how far to show structures; loadedR: how far the real chunks are all in.
  update(px, pz, radius, loadedR, budget) {
    const rr = Math.ceil(radius / RS) + 1, rx0 = Math.floor(px / RS), rz0 = Math.floor(pz / RS);
    const seen = new Set();
    for (let dz = -rr; dz <= rr; dz++) for (let dx = -rr; dx <= rr; dx++) {
      for (const s of this.structuresOf(rx0 + dx, rz0 + dz)) {
        const d = Math.hypot(s.cx - px, s.cz - pz) - s.r;
        if (d > radius) continue;
        seen.add(s.key);
        let it = this.items.get(s.key);
        if (!it) { it = { ...s, k: 0, meshes: [], want: 0, inflight: 0 }; this.items.set(s.key, it); }
        it.d = d;
      }
    }
    for (const [key, it] of this.items) {
      if (!seen.has(key) && it.d > radius + 200) { this.drop(it); this.items.delete(key); continue; }
      // Wholly inside the real chunks: nothing to draw. Otherwise 2x detail nearer than ~900 blocks, 4x beyond.
      const covered = Math.hypot(it.cx - px, it.cz - pz) + it.r < loadedR;
      for (const m of it.meshes) m.visible = !covered;
      // Shrunk 2x just beyond the loaded chunks, 4x farther out, 8x near the horizon (a little slack either way).
      const near = loadedR + (it.k === 2 ? 260 : 200), mid = it.k === 8 ? 1250 : 1350;
      it.want = covered ? it.k : it.d < near ? 2 : it.d < mid ? 4 : 8;
    }
    // Queue the jobs still needed, nearest first.
    // Already built (this session, or saved by an earlier visit): use it instead of building again.
    for (const it of this.items.values()) {
      if (!it.want || it.want === it.k || it.inflight === it.want) continue;
      const ck = it.key + '|' + it.want;
      if (this.cache.has(ck)) { this.apply(it, this.cache.get(ck)); continue; }
      if (it.want >= 4 && !this.checked.has(ck)) {
        this.checked.add(ck); const want = it.want; it.inflight = want;
        idbGet(`${CACHE_VERSION}|${this.seed}|${ck}`).then(v => {
          if (it.inflight === want) it.inflight = 0;
          if (v) { this.remember(ck, v); if (this.items.has(it.key) && it.want === want) this.apply(it, v); }
        });
      }
    }
    const need = [...this.items.values()].filter(it => it.want && it.want !== it.k && it.inflight !== it.want && (it.want < 4 || this.checked.has(it.key + '|' + it.want))).sort((a, b) => (a.kind === 'city' ? -1e5 : a.d) - (b.kind === 'city' ? -1e5 : b.d)); // the city first: it's the landmark
    const busy = [...this.items.values()].filter(it => it.inflight).length;
    this.world.jobs = need.slice(0, Math.max(0, budget - busy)).map(it => {
      const id = ++this.seq; it.inflight = it.want; it.req = id; this.byReq.set(id, it);
      return { type: 'lod', id, x0: it.x0, z0: it.z0, sx: it.sx, sz: it.sz, k: it.want, box: it.box };
    }).concat(this.world.jobs.filter(j => this.byReq.has(j.id) && this.byReq.get(j.id).req === j.id && this.items.has(this.byReq.get(j.id).key)));
  }
  receive(m) {
    const it = this.byReq.get(m.id);
    this.byReq.delete(m.id);
    if (!it || it.req !== m.id || !this.items.has(it.key)) return;
    it.inflight = 0;
    const ck = it.key + '|' + m.k, v = { k: m.k, dims: m.dims, used: m.used, solid: m.solid, trans: m.trans, x0: m.x0, z0: m.z0 };
    this.remember(ck, v);
    if (m.k >= 4) idbPut(`${CACHE_VERSION}|${this.seed}|${ck}`, v);
    this.apply(it, v);
  }
  remember(ck, v) { this.cache.set(ck, v); if (this.cache.size > 400) this.cache.delete(this.cache.keys().next().value); }
  apply(it, m) {
    it.inflight = 0;
    this.drop(it);
    it.k = m.k;
    const k = m.k, [n, ny, mz] = m.dims;
    for (const id of m.used) this.textures.use(id);
    for (const [part, mat] of [[m.solid, this.materials.solid], [m.trans, this.materials.trans]]) {
      if (!part) continue;
      const g = new THREE.BufferGeometry();
      g.setAttribute('aPos', new THREE.Int16BufferAttribute(part.pos, 4));
      g.setAttribute('aData', new THREE.Uint16BufferAttribute(part.dat, 2));
      g.setIndex(new THREE.Uint32BufferAttribute(part.idx, 1));
      g.boundingSphere = new THREE.Sphere(new THREE.Vector3(n / 2, ny / 2, mz / 2), Math.hypot(n, ny, mz) / 2);
      const mesh = new THREE.Mesh(g, mat);
      mesh.position.set(m.x0, 0, m.z0);
      mesh.scale.setScalar(k);
      mesh.matrixAutoUpdate = false; mesh.updateMatrix();
      mesh.layers.set(this.layer);
      if (mat === this.materials.trans) mesh.renderOrder = 1;
      this.scene.add(mesh);
      it.meshes.push(mesh);
    }
  }
  // A castle brought down: off the skyline now (and not planned again).
  forget(key) {
    for (const [k, plan] of this.plans) { const i = plan.findIndex(s => s.key === key); if (i >= 0) plan.splice(i, 1); void k; }
    const it = this.items.get(key); if (it) { this.drop(it); this.items.delete(key); }
    for (const k of [2, 4, 8]) { this.cache.delete(key + '|' + k); idbDel(`${CACHE_VERSION}|${this.seed}|${key}|${k}`); }
  }
  drop(it) { for (const m of it.meshes) { this.scene.remove(m); m.geometry.dispose(); } it.meshes = []; it.k = 0; }
  get pending() { let n = 0; for (const it of this.items.values()) if (it.want && it.want !== it.k) n++; return n; }
  get count() { let n = 0; for (const it of this.items.values()) if (it.meshes.length) n++; return n; }
}
