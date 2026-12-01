// Treasure: chests (open one for health and torches), the sparkle that bursts out of it, and fountain spray.
import * as THREE from 'three';
import { sfx } from './music.js';

const SAVE = 'skyforge.wilds.treasure.v1';

export class Treasure {
  constructor(scene) {
    this.scene = scene;
    this.chests = new Map(); // "x,y,z" -> { tier, home? }
    this.opened = new Set();
    try {
      const s = JSON.parse(localStorage.getItem(SAVE) || 'null');
      if (s) this.opened = new Set(s.opened || []);
    } catch (e) { /* ignore */ }
    // Golden sparkles flying out of opened chests.
    const m = new THREE.MeshLambertMaterial({ color: 0xffd34a, emissive: 0x7a5200 });
    this.bursts = [];
    const bg = new THREE.CylinderGeometry(0.16, 0.16, 0.04, 12); bg.rotateX(Math.PI / 2);
    this.burstMesh = new THREE.InstancedMesh(bg, m, 600);
    this.burstMesh.count = 0; this.burstMesh.frustumCulled = false;
    scene.add(this.burstMesh);
    // Fountain spray (particles animated entirely in the shader).
    this.sprays = new Map();
    this.sprayMat = new THREE.ShaderMaterial({
      uniforms: { time: { value: 0 }, scale: { value: 600 } }, transparent: true, depthWrite: false,
      vertexShader: `attribute vec4 seed; uniform float time; uniform float scale; varying float vA;
        void main(){ float t = fract(time * (0.35 + seed.w * 0.25) + seed.z); float a = seed.x * 6.2832;
          float r = seed.y; vec3 p = position + vec3(cos(a) * r * t, (2.2 + seed.w * 1.6) * t - 3.6 * t * t, sin(a) * r * t);
          vA = 1.0 - t; vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_PointSize = scale * 0.07 / -mv.z; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `varying float vA; void main(){ vec2 d = gl_PointCoord - 0.5; if (dot(d, d) > 0.25) discard; gl_FragColor = vec4(0.75, 0.88, 1.0, 0.55 * vA); }`,
    });
    this.ctx = null;
  }
  save() { try { localStorage.setItem(SAVE, JSON.stringify({ opened: [...this.opened] })); } catch (e) { /* full */ } }
  addColumn(c) {
    for (const [x, y, z, , tier] of c.chests) this.chests.set(`${x},${y},${z}`, { tier });
    if (c.fx.length) {
      const pos = [], seed = [];
      for (const f of c.fx) {
        if (f[0] !== 'spray') continue;
        const [, x, y, z, r, s] = f, n = Math.round(60 + 140 * s);
        for (let k = 0; k < n; k++) { pos.push(x, y, z); seed.push(Math.random(), r * (0.5 + Math.random() * 0.5), Math.random(), s * Math.random()); }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('seed', new THREE.Float32BufferAttribute(seed, 4));
      const pts = new THREE.Points(g, this.sprayMat);
      pts.frustumCulled = false;
      this.scene.add(pts);
      this.sprays.set(c.cx + ',' + c.cz, pts);
    }
  }
  removeColumn(c) {
    const k = c.cx + ',' + c.cz;
    for (const [x, y, z] of c.chests) this.chests.delete(`${x},${y},${z}`);
    const s = this.sprays.get(k); if (s) { this.scene.remove(s); s.geometry.dispose(); this.sprays.delete(k); }
  }
  chestAt(x, y, z) { return this.chests.get(`${x},${y},${z}`); }
  isOpened(x, y, z) { return this.opened.has(`${x},${y},${z}`); }
  open(x, y, z) {
    const key = `${x},${y},${z}`, c = this.chests.get(key);
    if (!c || this.opened.has(key)) return -1;
    this.opened.add(key);
    this.save();
    const n = Math.min(80, 20 + (c.tier || 1) * 6 + (c.tier >= 5 ? 40 : 0));
    for (let k = 0; k < n; k++) {
      const a = Math.random() * Math.PI * 2, sp = 1.5 + Math.random() * 3;
      this.bursts.push({ x: x + 0.5, y: y + 1, z: z + 0.5, vx: Math.cos(a) * sp, vy: 4 + Math.random() * 5, vz: Math.sin(a) * sp, t: 0, life: 1.2 + Math.random() * 0.8 });
    }
    this.sound(c.tier >= 4 ? 'big' : 'chest');
    return 1;
  }
  // Animate the sparkles and the fountain spray.
  update(dt, time) {
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), Sc = new THREE.Vector3(1, 1, 1), Y = new THREE.Vector3(0, 1, 0);
    // Bursts.
    let b = 0;
    this.bursts = this.bursts.filter(p => (p.t += dt) < p.life);
    for (const p of this.bursts) {
      p.vy -= 14 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      Q.setFromAxisAngle(Y, p.t * 9); V.set(p.x, p.y, p.z); M.compose(V, Q, Sc);
      if (b < 600) this.burstMesh.setMatrixAt(b++, M);
    }
    this.burstMesh.count = b; this.burstMesh.instanceMatrix.needsUpdate = true;
    this.sprayMat.uniforms.time.value = time;
  }
  // Little synthesized sounds (soft bells; see music.js).
  sound(kind) { try { sfx(kind); } catch (e) { /* no audio */ } }
}
