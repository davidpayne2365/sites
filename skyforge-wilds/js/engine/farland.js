// The far landscape (Skyrim style): one light, low-detail mesh of the real terrain out to the horizon, so mountain
// ranges stand on the skyline far beyond the streamed blocks. Drawn in the far pass, under everything near, and
// rebuilt a few rows per frame when you've travelled far enough (no hitch on phones).
import * as THREE from 'three';
import { groundAt, WATER, SNOW } from '../gen/terrain.js';
import { fbm2 } from '../gen/util.js';

const COL = {
  grass: [0.085, 0.15, 0.045], forest: [0.045, 0.095, 0.03], rock: [0.15, 0.14, 0.125], snow: [0.6, 0.63, 0.68],
  sand: [0.33, 0.3, 0.2], water: [0.05, 0.1, 0.14],
};

export class FarLand {
  constructor(scene, layer, uniforms, seed, n = 120, cell = 44) {
    this.seed = seed; this.n = n; this.cell = cell; this.cx = null; this.cz = null; this.job = null;
    const V = (n + 1) * (n + 1);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(V * 3), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(V * 3), 3));
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(V * 3), 3));
    const idx = new Uint32Array(n * n * 6);
    let k = 0;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const a = i + j * (n + 1), b = a + 1, c = a + n + 1, d = c + 1;
      idx[k++] = a; idx[k++] = c; idx[k++] = b; idx[k++] = b; idx[k++] = c; idx[k++] = d;
    }
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    this.h = new Float32Array(V);
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms,
      vertexColors: true,
      vertexShader: `varying vec3 vC, vN, vW; varying float vD;
        void main() { vC = color; vN = normal; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz;
          vec4 mv = viewMatrix * w; vD = -mv.z; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform vec3 dayColor, sunColor, sunDir, fogColor; uniform float fogNear, fogFar, haze, inner; uniform vec2 center;
        varying vec3 vC, vN, vW; varying float vD;
        void main() {
          if (length(vW.xz - center) < inner - 24.0) discard; // the real blocks are there
          vec3 col = vC * (dayColor + sunColor * max(dot(normalize(vN), sunDir), 0.0));
          col = mix(col, fogColor, max(smoothstep(fogNear, fogFar, vD), haze * smoothstep(1500.0, 9000.0, vD)));
          gl_FragColor = vec4(col, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }));
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    this.mesh.layers.set(layer);
    scene.add(this.mesh);
  }
  update(px, pz) {
    const ext = this.n * this.cell;
    if (!this.job && (this.cx === null || Math.hypot(px - this.cx, pz - this.cz) > ext * 0.12)) {
      const cx = Math.round(px / this.cell) * this.cell, cz = Math.round(pz / this.cell) * this.cell;
      this.job = { cx, cz, x0: cx - ext / 2, z0: cz - ext / 2, row: 0, h: new Float32Array(this.h.length) };
    }
    if (!this.job) return;
    // Heights, a few rows a frame.
    const J = this.job, n = this.n, rows = this.cx === null ? n + 1 : 6;
    for (let r = 0; r < rows && J.row <= n; r++, J.row++)
      for (let i = 0; i <= n; i++) J.h[i + J.row * (n + 1)] = groundAt(J.x0 + i * this.cell, J.z0 + J.row * this.cell, this.seed);
    if (J.row <= n) return;
    this.finish(J);
    this.job = null;
  }
  finish(J) {
    const n = this.n, c = this.cell, H = J.h, g = this.mesh.geometry;
    const P = g.attributes.position.array, N = g.attributes.normal.array, C = g.attributes.color.array;
    const at = (i, j) => H[Math.max(0, Math.min(n, i)) + Math.max(0, Math.min(n, j)) * (n + 1)];
    for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) {
      const v = i + j * (n + 1), x = i * c - n * c / 2, z = j * c - n * c / 2, wx = J.x0 + i * c, wz = J.z0 + j * c;
      let h = H[v];
      const dx = at(i + 1, j) - at(i - 1, j), dz = at(i, j + 1) - at(i, j - 1);
      const slope = Math.hypot(dx, dz) / (2 * c);
      let col;
      if (h < WATER - 0.5) { col = COL.water; h = WATER - 0.6; }
      else if (h < WATER + 1.5) col = COL.sand;
      else if (h > SNOW - 4 && slope < 0.9) col = COL.snow;
      else if (slope > 0.45 || h > SNOW - 16) col = COL.rock;
      else col = fbm2(wx / 260, wz / 260, this.seed + 91, 3) > 0.55 ? COL.forest : COL.grass;
      P[v * 3] = x; P[v * 3 + 1] = h - 1.2; P[v * 3 + 2] = z;
      const nl = Math.hypot(dx, 2 * c, dz);
      N[v * 3] = -dx / nl; N[v * 3 + 1] = 2 * c / nl; N[v * 3 + 2] = -dz / nl;
      C[v * 3] = col[0]; C[v * 3 + 1] = col[1]; C[v * 3 + 2] = col[2];
    }
    g.attributes.position.needsUpdate = true; g.attributes.normal.needsUpdate = true; g.attributes.color.needsUpdate = true;
    this.mesh.position.set(J.cx, 0, J.cz);
    this.h = H; this.cx = J.cx; this.cz = J.cz;
    this.mesh.visible = true;
  }
}
