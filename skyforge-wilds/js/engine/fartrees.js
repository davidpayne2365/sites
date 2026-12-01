// Far trees: beyond the real blocks, every tree the world would grow is drawn as a simple blocky stand-in (one
// instanced mesh per kind), lit and hazed like the far land, so forests reach the horizon. The real trees take over
// as the chunks around you load. Which trees stand where is worked out in a worker (treeworker.js), 64 x 64 at a time.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const T = 64;
// [w, h, d, y (centre), colour] boxes per kind: pine, oak, aspen, acacia (sizes in blocks, like the real ones).
const SHAPES = [
  [[0.7, 4, 0.7, 2, 0x5a3e24], [5, 2, 5, 4, 0x26432a], [3.8, 2, 3.8, 6, 0x2a4a2c], [2.4, 2, 2.4, 8, 0x2e502e], [1.2, 2, 1.2, 10, 0x2e502e]],
  [[0.9, 4, 0.9, 2, 0x5a3e24], [6, 4, 6, 6, 0x3f6426], [4, 1.6, 4, 8.6, 0x47702c]],
  [[0.7, 5, 0.7, 2.5, 0xd8d4c4], [3.4, 6, 3.4, 7.5, 0x8aa238]],
  [[0.7, 4.5, 0.7, 2.25, 0x6a4a2e], [7, 1.4, 7, 5, 0x6a7a2e]],
];
function shape(boxes) {
  return mergeGeometries(boxes.map(([w, h, d, y, c], i) => {
    if (i === 0) { h += 4; y += 2; } else y += 4; // (four blocks taller, like the real ones)
    const g = new THREE.BoxGeometry(w, h, d).toNonIndexed(); g.translate(0, y, 0); g.deleteAttribute('uv');
    const col = new THREE.Color(c), n = g.attributes.position.count, a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) a.set([col.r, col.g, col.b], i * 3);
    g.setAttribute('tint', new THREE.BufferAttribute(a, 3)); return g;
  }));
}

export class FarTrees {
  constructor(scene, layer, uniforms, seed) {
    this.seed = seed; this.tiles = new Map(); this.pending = 0; this.t = 0; this.built = null; this.dirty = false;
    this.worker = new Worker(new URL('./treeworker.js', import.meta.url), { type: 'module' });
    this.worker.onmessage = e => { const { tx, tz, data } = e.data; this.pending--; if (this.tiles.has(tx + ',' + tz)) { this.tiles.set(tx + ',' + tz, data); this.dirty = true; } };
    const mat = new THREE.ShaderMaterial({
      uniforms,
      vertexShader: `attribute vec3 tint; varying vec3 vT, vN, vW; varying float vD;
        void main() { vT = tint; vN = normalize(mat3(instanceMatrix) * normal); vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0); vW = w.xyz;
          vec4 mv = viewMatrix * w; vD = -mv.z; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform vec3 dayColor, sunColor, sunDir, fogColor; uniform float fogNear, fogFar, haze, inner; uniform vec2 center;
        varying vec3 vT, vN, vW; varying float vD;
        void main() {
          if (length(vW.xz - center) < inner - 6.0) discard; // the real trees are there
          vec3 col = vT * (dayColor * 0.85 + sunColor * (0.25 + 0.75 * max(dot(vN, sunDir), 0.0)));
          col = mix(col, fogColor, max(smoothstep(fogNear, fogFar, vD), haze * smoothstep(500.0, 6000.0, vD)));
          gl_FragColor = vec4(col, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    this.cap = 70000;
    this.meshes = SHAPES.map(s => {
      const m = new THREE.InstancedMesh(shape(s), mat, this.cap); m.count = 0; m.frustumCulled = false; m.layers.set(layer); scene.add(m); return m;
    });
  }
  // x, z: the player; inner: how far the real blocks reach; R: how far the far trees go.
  update(dt, x, z, inner, R) {
    if ((this.t -= dt) > 0) return; this.t = 0.4;
    // Ask for the tiles in range (nearest first), forget the ones far out of it.
    const cx = Math.floor(x / T), cz = Math.floor(z / T), n = Math.ceil(R / T) + 1, want = [];
    for (let tz = cz - n; tz <= cz + n; tz++) for (let tx = cx - n; tx <= cx + n; tx++) {
      const d = Math.hypot((tx + 0.5) * T - x, (tz + 0.5) * T - z);
      if (d < R + T && d > inner - T * 1.5 && !this.tiles.has(tx + ',' + tz)) want.push([tx, tz, d]);
    }
    for (const [k] of this.tiles) { const [tx, tz] = k.split(',').map(Number); if (Math.hypot((tx + 0.5) * T - x, (tz + 0.5) * T - z) > R + T * 3) { this.tiles.delete(k); this.dirty = true; } }
    if (this.pending < 8 && want.length) {
      want.sort((a, b) => a[2] - b[2]);
      const batch = want.slice(0, 16 - this.pending).map(([tx, tz]) => [tx, tz]);
      for (const [tx, tz] of batch) this.tiles.set(tx + ',' + tz, null);
      this.pending += batch.length; this.worker.postMessage({ seed: this.seed, tiles: batch });
    }
    // Place the trees again when there's something new or you've moved on a bit.
    if (!this.dirty && this.built && Math.hypot(x - this.built[0], z - this.built[1]) < 24 && Math.abs(inner - this.built[2]) < 16) return;
    this.dirty = false; this.built = [x, z, inner];
    const M = new THREE.Matrix4(), counts = [0, 0, 0, 0], far2 = (R * 0.6) ** 2;
    for (const data of this.tiles.values()) {
      if (!data) continue;
      for (let i = 0; i < data.length; i += 5) {
        const dx = data[i] + 0.5 - x, dz = data[i + 2] + 0.5 - z, d2 = dx * dx + dz * dz;
        if (d2 < (inner - 4) ** 2 || d2 > R * R) continue;
        if (d2 > far2 && (i / 5) % 2) continue; // (thinner out at the horizon)
        const k = data[i + 3], s = data[i + 4] * (d2 > far2 ? 1.25 : 1), m = this.meshes[k];
        if (counts[k] >= this.cap) continue;
        M.makeScale(s, s, s).setPosition(data[i] + 0.5, data[i + 1], data[i + 2] + 0.5);
        m.setMatrixAt(counts[k]++, M);
      }
    }
    this.meshes.forEach((m, k) => { m.count = counts[k]; m.instanceMatrix.needsUpdate = true; });
  }
  get count() { return this.meshes.reduce((n, m) => n + m.count, 0); }
}
