// Small shader helpers shared by the node materials (three.js TSL: the same shader code runs on WebGPU and on WebGL 2).
import * as THREE from 'three';
import { float, vec3, vec4, mix, max, dot, smoothstep, sRGBTransferEOTF, uniform, If, Discard, cameraProjectionMatrix, positionGeometry, viewportSize } from 'three/tsl';

// Fog, or just the air far away: mix toward the fog colour by distance, with a haze that starts at h0 and is full at h1.
export function fogMix(col, depth, u, h0, h1) {
  const f = smoothstep(u.fogNear, u.fogFar, depth);
  return mix(col, u.fogColor, max(f, u.haze.mul(smoothstep(float(h0), float(h1), depth))));
}

// For effects that wrote their colour straight to the screen (no tone mapping, no colour conversion): undo the
// renderer's final linear-to-sRGB step so the colour on screen stays exactly what the effect asks for.
export const raw = c => sRGBTransferEOTF(vec3(c));

// A material set up like the old hand-written ones: no scene lights, no scene fog (each does its own).
export function nodeMaterial(opts = {}) {
  const m = new THREE.MeshBasicNodeMaterial({ fog: false, ...opts });
  return m;
}

// Turn { name: { value } } uniform objects into shader uniforms (each keeps a `.value` you can set or .copy() into).
export function uniforms(o) {
  const out = {};
  for (const k in o) out[k] = o[k] && o[k].isNode ? o[k] : o[k].value === null ? o[k] : uniform(o[k].value); // (null: not used by a shader)
  return out;
}

// Round dots of any size. WebGPU draws points only one pixel wide, so each dot is a small square (two triangles,
// one copy per dot via instancing) turned to face the camera and cut round in the fragment shader.
// `attrs`: { name: [Float32Array, itemSize] } per dot. Set geometry.instanceCount to draw fewer.
export function dotGeometry(n, attrs) {
  const quad = new THREE.PlaneGeometry(1, 1), g = new THREE.InstancedBufferGeometry();
  g.index = quad.index; g.setAttribute('position', quad.attributes.position);
  for (const k in attrs) g.setAttribute(k, new THREE.InstancedBufferAttribute(attrs[k][0], attrs[k][1]));
  g.instanceCount = n;
  return g;
}
// Where a dot's corner goes: `mv` its centre in view space, `px` its size in pixels.
export function dotCorner(mv, px) {
  const clip = cameraProjectionMatrix.mul(mv).toVar();
  return vec4(clip.xy.add(positionGeometry.xy.mul(px).mul(2.0).div(viewportSize).mul(clip.w)), clip.zw);
}
// Inside the round dot? (Discards the square's corners.)
export function dotRound() {
  const d = positionGeometry.xy;
  If(dot(d, d).greaterThan(0.25), () => { Discard(); });
}
