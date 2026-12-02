// The far landscape (Skyrim style): low-detail meshes of the real terrain out to the edge of the world, drawn in the
// far pass under everything near. Two rings: a fine one around you (8-block cells, ~760 blocks across) and a coarse
// one for the whole world (44-block cells). Both are textured with the same grass, rock, snow and sand photos as the
// blocks, blended by height and slope, so the step from real blocks to far land is hard to see. Each ring rebuilds a
// few rows per frame when you've moved far enough (no hitch, no fans).
import * as THREE from 'three';
import { groundAt, WATER, SNOW, R_EDGE, R_WORLD, ISLE, isleDist, nearIsle } from '../gen/terrain.js';
import { fbm2 } from '../gen/util.js';
import { texUrl } from '../blocks.js';

const TEX = ['photo/leafy_grass.webp', 'photo/rock_face_03.webp', 'photo/snow_02.webp', 'photo/coast_sand_01.webp'];
let texs = null;
function textures() {
  if (texs) return texs;
  const L = new THREE.TextureLoader();
  texs = TEX.map(p => { const t = L.load(texUrl(p)); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; });
  return texs;
}

function material(uniforms, extra) {
  const T = textures();
  return new THREE.ShaderMaterial({
    uniforms: { ...uniforms, ...extra, tG: { value: T[0] }, tR: { value: T[1] }, tS: { value: T[2] }, tD: { value: T[3] } },
    vertexShader: `attribute vec4 w; attribute vec2 aux; varying vec4 vW4; varying vec2 vAux; varying vec3 vN, vP; varying float vD;
      void main() { vW4 = w; vAux = aux; vN = normal; vec4 p = modelMatrix * vec4(position, 1.0); vP = p.xyz;
        vec4 mv = viewMatrix * p; vD = -mv.z; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform vec3 dayColor, sunColor, sunDir, fogColor; uniform float fogNear, fogFar, haze, inner, holeHalf; uniform vec2 center, holeCenter;
      uniform sampler2D tG, tR, tS, tD; varying vec4 vW4; varying vec2 vAux; varying vec3 vN, vP; varying float vD;
      void main() {
        if (length(vP.xz - center) < inner - 24.0) discard;                       // the real blocks are there
        if (length(vP.xz) > ${R_WORLD.toFixed(1)} && length(vP.xz - vec2(${ISLE.x.toFixed(1)}, ${ISLE.z.toFixed(1)})) > ${(ISLE.r + 40).toFixed(1)}) discard; // past the land: the sea (but the volcano island)
        vec2 hd = abs(vP.xz - holeCenter); if (max(hd.x, hd.y) < holeHalf) discard; // the finer ring is there
        vec2 uv = vP.xz;                                                          // one photo per block, like the blocks
        vec3 g = mix(vec3(0.085, 0.15, 0.045), texture2D(tG, uv).rgb, 0.3) * (1.0 - 0.45 * vAux.x); // green, with the photo's grain (darker under forest)
        vec3 col = g * vW4.x + texture2D(tR, uv).rgb * vW4.y + texture2D(tS, uv).rgb * vW4.z + texture2D(tD, uv).rgb * vW4.w;
        col = mix(col, vec3(0.09, 0.22, 0.34), vAux.y);                            // water
        col *= dayColor + sunColor * max(dot(normalize(vN), sunDir), 0.0);
        col = mix(col, fogColor, max(smoothstep(fogNear, fogFar, vD), haze * smoothstep(1500.0, 9000.0, vD)));
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

class Ring {
  constructor(scene, layer, mat, seed, n, cell, drop) {
    Object.assign(this, { seed, n, cell, drop, cx: null, cz: null, job: null });
    const V = (n + 1) * (n + 1), g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(V * 3), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(V * 3), 3));
    g.setAttribute('w', new THREE.BufferAttribute(new Float32Array(V * 4), 4));
    g.setAttribute('aux', new THREE.BufferAttribute(new Float32Array(V * 2), 2));
    const idx = new Uint32Array(n * n * 6); let k = 0;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = i + j * (n + 1), b = a + 1, c = a + n + 1, d = c + 1; idx[k++] = a; idx[k++] = c; idx[k++] = b; idx[k++] = b; idx[k++] = c; idx[k++] = d; }
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    this.mesh = new THREE.Mesh(g, mat);
    this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.layers.set(layer);
    scene.add(this.mesh);
  }
  // Returns true when a rebuild has just finished.
  update(px, pz, rowsPerFrame) {
    const ext = this.n * this.cell;
    if (!this.job && (this.cx === null || Math.hypot(px - this.cx, pz - this.cz) > ext * 0.12)) {
      const cx = Math.round(px / this.cell) * this.cell, cz = Math.round(pz / this.cell) * this.cell;
      this.job = { cx, cz, x0: cx - ext / 2, z0: cz - ext / 2, row: 0, h: new Float32Array((this.n + 1) * (this.n + 1)) };
    }
    if (!this.job) return false;
    const J = this.job, n = this.n, rows = this.cx === null ? n + 1 : rowsPerFrame;
    for (let r = 0; r < rows && J.row <= n; r++, J.row++)
      for (let i = 0; i <= n; i++) J.h[i + J.row * (n + 1)] = groundAt(J.x0 + i * this.cell, J.z0 + J.row * this.cell, this.seed);
    if (J.row <= n) return false;
    this.finish(J); this.job = null;
    return true;
  }
  finish(J) {
    const n = this.n, c = this.cell, H = J.h, g = this.mesh.geometry;
    const P = g.attributes.position.array, N = g.attributes.normal.array, W = g.attributes.w.array, A = g.attributes.aux.array;
    const at = (i, j) => H[Math.max(0, Math.min(n, i)) + Math.max(0, Math.min(n, j)) * (n + 1)];
    const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
    for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) {
      const v = i + j * (n + 1), wx = J.x0 + i * c, wz = J.z0 + j * c;
      let h = H[v];
      const dx = at(i + 1, j) - at(i - 1, j), dz = at(i, j + 1) - at(i, j - 1), slope = Math.hypot(dx, dz) / (2 * c);
      const water = h < WATER - 0.5 ? 1 : 0; if (water) h = WATER - 0.6;
      // Material weights, as the generator picks them: sand by the water, snow up high, rock on steep or high ground.
      const snowLine = SNOW + (fbm2(wx / 40, wz / 40, this.seed + 71, 2) - 0.5) * 26;
      const sand = water ? 0 : 1 - sm(WATER + 0.5, WATER + 2.5, h);
      const snow = (1 - sand) * sm(snowLine - 6, snowLine + 2, h) * (1 - sm(0.9, 1.3, slope) * (h > snowLine + 40 ? 0 : 1));
      const rock = (1 - sand - snow) * Math.max(sm(0.55, 0.85, slope), sm(snowLine - 20, snowLine - 8, h));
      let grass = Math.max(0, 1 - sand - snow - rock);
      if (!water && nearIsle(wx, wz) && isleDist(wx, wz, this.seed) < ISLE.cone - 60) { W[v * 4] = 0; W[v * 4 + 1] = 1; W[v * 4 + 2] = 0; W[v * 4 + 3] = 0; grass = -1; } // (the volcano: bare rock)
      P[v * 3] = wx - J.cx; P[v * 3 + 1] = h - this.drop; P[v * 3 + 2] = wz - J.cz;
      const nl = Math.hypot(dx, 2 * c, dz);
      N[v * 3] = -dx / nl; N[v * 3 + 1] = 2 * c / nl; N[v * 3 + 2] = -dz / nl;
      if (grass >= 0) { W[v * 4] = grass; W[v * 4 + 1] = rock; W[v * 4 + 2] = snow; W[v * 4 + 3] = sand; }
      A[v * 2] = fbm2(wx / 260, wz / 260, this.seed + 91, 3) > 0.55 ? 1 : 0; A[v * 2 + 1] = water;
    }
    for (const k of ['position', 'normal', 'w', 'aux']) g.attributes[k].needsUpdate = true;
    this.mesh.position.set(J.cx, 0, J.cz);
    this.cx = J.cx; this.cz = J.cz;
    this.mesh.visible = true;
  }
}

export class FarLand {
  constructor(scene, layer, uniforms, seed) {
    this.hole = { holeCenter: { value: new THREE.Vector2() }, holeHalf: { value: -1 } };
    const none = { holeCenter: { value: new THREE.Vector2() }, holeHalf: { value: -1 } };
    this.fine = new Ring(scene, layer, material(uniforms, none), seed, 96, 8, 0.6);        // ~770 blocks across
    this.coarse = new Ring(scene, layer, material(uniforms, this.hole), seed, 120, 44, 1.4); // the whole world
    // The sea round the world, out to the horizon: one big flat sheet that follows you (it costs next to nothing).
    this.sea = new THREE.Mesh(new THREE.PlaneGeometry(60000, 60000), new THREE.ShaderMaterial({
      uniforms,
      vertexShader: `varying vec3 vP; varying float vD; void main() { vec4 p = modelMatrix * vec4(position, 1.0); vP = p.xyz; vec4 mv = viewMatrix * p; vD = -mv.z; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform vec3 dayColor, sunColor, sunDir, fogColor; uniform float fogNear, fogFar, haze; varying vec3 vP; varying float vD;
        void main() {
          if (length(vP.xz) < ${(R_EDGE - 60).toFixed(1)}) discard;
          vec3 col = vec3(0.09, 0.22, 0.34) * (dayColor + sunColor * max(sunDir.y, 0.0));
          col = mix(col, fogColor, max(smoothstep(fogNear, fogFar, vD), haze * smoothstep(1500.0, 12000.0, vD)));
          gl_FragColor = vec4(col, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }));
    this.sea.rotation.x = -Math.PI / 2; this.sea.position.y = WATER - 0.15; this.sea.frustumCulled = false; this.sea.layers.set(layer);
    scene.add(this.sea);
  }
  update(px, pz) {
    this.sea.position.x = px; this.sea.position.z = pz;
    this.coarse.update(px, pz, 6);
    if (this.fine.update(px, pz, 8)) {
      // The coarse ring leaves out what the fine ring covers (less a margin, so there's never a gap).
      this.hole.holeCenter.value.set(this.fine.cx, this.fine.cz);
      this.hole.holeHalf.value = this.fine.n * this.fine.cell / 2 - 60;
    }
  }
}
