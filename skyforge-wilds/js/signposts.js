// Signposts: one beside the road wherever roads meet (the city's gates, each place's gate, the foot of every trail),
// naming where each road goes and how far by road. The arrows turn to point the right way from where you stand.
// Only signs near you are made, and they're cheap: a post and one picture.
import * as THREE from 'three';
import { roadsFor, siteOf, mountSites, trailsFor, groundY, CITY_ROAD_R } from './gen/terrain.js';
import { placeName } from './gen/util.js';
import { mountName } from './gen/mountain.js';

const ARROWS = ['↑', '↗', '→', '↘', '↓', '↙', '←', '↖'];
export class Signposts {
  constructor(scene, seed) {
    Object.assign(this, { scene, seed });
    this.signs = this.plan(); this.live = new Map(); this.t = 0;
    this.postGeo = new THREE.BoxGeometry(0.22, 3, 0.22); this.postMat = new THREE.MeshLambertMaterial({ color: 0x6b4a2b });
  }
  // Every road junction and where its roads lead.
  plan() {
    const seed = this.seed, nodes = [];
    for (let k = 0; k < 4; k++) nodes.push({ x: Math.cos(k * Math.PI / 2) * CITY_ROAD_R, z: Math.sin(k * Math.PI / 2) * CITY_ROAD_R, name: 'The White City' });
    for (let rz = -8; rz <= 8; rz++) for (let rx = -8; rx <= 8; rx++) {
      const s = siteOf(rx, rz, seed); if (!s) continue;
      const c = s.c, cx = (c.bx0 + c.bx1 + 1) / 2, cz = (c.bz0 + c.bz1 + 1) / 2, [nx, nz] = [[-1, 0], [1, 0], [0, -1], [0, 1]][c.gate ?? 3];
      const ex = nx ? (nx < 0 ? c.bx0 - 2 : c.bx1 + 3) : cx, ez = nz ? (nz < 0 ? c.bz0 - 2 : c.bz1 + 3) : cz;
      nodes.push({ x: ex + nx * 20, z: ez + nz * 20, name: placeName(c.seed) });
    }
    const ms = mountSites(seed);
    let peak = 0;
    for (const tr of trailsFor(seed)) {
      const g = tr.segs[0], ux = (g.ax - g.bx) / g.L, uz = (g.az - g.bz) / g.L;
      const name = tr.top ? `${placeName(seed + peak++ * 977)} Peak (trail)` : mountName(ms.find(m => m.k === tr.mount));
      nodes.push({ x: g.ax + ux * 30, z: g.az + uz * 30, name });
    }
    const at = (x, z) => nodes.find(n => Math.hypot(n.x - x, n.z - z) < 3);
    const signs = new Map();
    const dest = (n, other, L, dx, dz) => {
      if (!n || !other || other.name === n.name) return;
      if (!signs.has(n)) signs.set(n, { n, to: [] });
      const d = Math.hypot(dx, dz) || 1; signs.get(n).to.push({ name: other.name, L, dx: dx / d, dz: dz / d });
    };
    for (const r of roadsFor(seed)) {
      const g0 = r.segs[0], g1 = r.segs[r.segs.length - 1], L = r.segs.reduce((a, g) => a + g.L, 0);
      if (L < 30) continue; // (a place's own short approach)
      const A = at(g0.ax, g0.az), B = at(g1.bx, g1.bz);
      dest(A, B, L, g0.bx - g0.ax, g0.bz - g0.az); dest(B, A, L, g1.ax - g1.bx, g1.az - g1.bz);
    }
    // Stand each sign at the roadside, a few blocks off its first road.
    return [...signs.values()].map(s => { const t = s.to[0], x = s.n.x - t.dz * 5, z = s.n.z + t.dx * 5; return { ...s, x, z, y: groundY(Math.floor(x), Math.floor(z), seed) }; });
  }
  update(dt, p) {
    this.t -= dt; if (this.t > 0 || !p) return; this.t = 0.3;
    for (const s of this.signs) {
      const d = Math.hypot(s.x - p.pos.x, s.z - p.pos.z), have = this.live.get(s);
      if (d > 130) { if (have) { this.scene.remove(have.g); have.tex.dispose(); have.spr.material.dispose(); this.live.delete(s); } continue; }
      if (d > 90 && !have) continue;
      const o = have || this.make(s);
      // Arrows relative to where you're facing (and the board keeps them right as you turn).
      const key = s.to.map(t => ARROWS[((Math.round((Math.atan2(t.dx, -t.dz) + p.yaw) / (Math.PI / 4)) % 8) + 8) % 8]).join('');
      if (key !== o.key) { o.key = key; this.draw(o, s, key); }
    }
  }
  make(s) {
    const g = new THREE.Group(); g.position.set(s.x, s.y, s.z);
    const post = new THREE.Mesh(this.postGeo, this.postMat); post.position.y = 1.5; g.add(post);
    const cv = document.createElement('canvas'); cv.width = 512; cv.height = 64 * s.to.length + 24;
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
    const spr = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex })); spr.scale.set(4, 4 * cv.height / cv.width, 1); spr.position.y = 3.2 + spr.scale.y / 2; g.add(spr);
    this.scene.add(g);
    const o = { g, cv, tex, spr, key: '' }; this.live.set(s, o); return o;
  }
  draw(o, s, key) {
    const c = o.cv.getContext('2d'), W = o.cv.width, H = o.cv.height;
    c.clearRect(0, 0, W, H); c.fillStyle = '#5a3c22'; c.strokeStyle = '#2e1d0e'; c.lineWidth = 6;
    c.beginPath(); c.roundRect(4, 4, W - 8, H - 8, 14); c.fill(); c.stroke();
    c.font = 'bold 34px system-ui, sans-serif'; c.textBaseline = 'middle';
    s.to.forEach((t, i) => {
      const y = 12 + 32 + i * 64, dist = t.L > 950 ? (t.L / 1000).toFixed(1) + ' km' : Math.round(t.L / 10) * 10 + ' m';
      c.fillStyle = '#ffcf4a'; c.fillText(key[i], 20, y);
      c.fillStyle = '#f6eedd'; c.fillText(t.name.length > 22 ? t.name.slice(0, 21) + '…' : t.name, 70, y);
      c.textAlign = 'right'; c.fillStyle = '#e8d9b8'; c.fillText(dist, W - 20, y); c.textAlign = 'left';
    });
    o.tex.needsUpdate = true;
  }
}
