// Every block texture lives in one texture array (256 x 256 layers, loaded on first use), and a small lookup
// texture maps (block id, face) to a layer, so a whole chunk draws in one call whatever blocks it holds.
import * as THREE from 'three';
import { attribute, vec2, vec3, vec4, float, int, ivec2, select, textureLoad, texture, varying, Fn, If, Discard, uniform,
  modelWorldMatrix, positionView, sin, max, dot, pow, smoothstep, distance, fract, dFdx, dFdy } from 'three/tsl';
import { fogMix, nodeMaterial } from './tsl.js';
import { BLOCKS, blockById, texUrl, FRONT_FACE, NBLOCKS } from '../blocks.js';

const S = 256;
export class BlockTextures {
  constructor(renderer) {
    this.renderer = renderer;
    this.cap = 96; this.n = 1;
    this.data = new Uint8Array(S * S * 4 * this.cap);
    this.data.fill(128); // layer 0: grey until a texture arrives
    this.byPath = new Map();
    this.colors = new Float32Array(NBLOCKS * 3).fill(0.5); // average colour per block (for the map)
    this.layerColor = [[0.5, 0.5, 0.5]];
    this.colorVersion = 0;
    this.ready = new Uint8Array(NBLOCKS);
    this.makeTex();
    // Lookup: x = face (0-5 cube faces, 6 = flags), y = block id.
    this.lut = new Float32Array(8 * NBLOCKS);
    this.lutTex = new THREE.DataTexture(this.lut, 8, NBLOCKS, THREE.RedFormat, THREE.FloatType);
    this.lutTex.needsUpdate = true;
    this.dirty = false; this.lutDirty = false; this.lastUpload = 0;
    this.canvas = document.createElement('canvas'); this.canvas.width = this.canvas.height = S;
    this.ctx = this.canvas.getContext('2d', { willReadFrequently: true });
  }
  makeTex() {
    const t = new THREE.DataArrayTexture(this.data, S, S, this.cap);
    t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType;
    t.colorSpace = THREE.SRGBColorSpace;
    t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = true;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = Math.min(8, this.renderer.getMaxAnisotropy());
    t.needsUpdate = true;
    if (this.tex) this.tex.dispose();
    this.tex = t;
    if (this.atlasNode) this.atlasNode.value = t;
  }
  // A layer for a texture file. `solid`: the face belongs to a solid, opaque block, so any see-through pixels
  // (like the hanging edge of moss on Mossy Dirt) are filled from the `back` texture (or the average colour);
  // otherwise you'd look through the block into nothing.
  // `look`: { tint: '#rrggbb' dyes the photo, holes: 0..1 cuts leafy gaps (for photo foliage) }.
  layer(path, solid = false, back = null, look = null) {
    const key = (solid ? `${path}#${back || ''}` : path) + (look ? `|${look.tint || ''}|${look.holes || ''}` : '');
    let i = this.byPath.get(key);
    if (i !== undefined) return i;
    if (this.n >= this.cap) {
      const cap = this.cap * 2, d = new Uint8Array(S * S * 4 * cap);
      d.set(this.data); d.fill(128, this.data.length);
      this.data = d; this.cap = cap; this.makeTex();
    }
    i = this.n++;
    this.byPath.set(key, i);
    this.layerColor[i] = [0.5, 0.5, 0.5];
    const load = p => new Promise(ok => { const im = new Image(); im.onload = () => ok(im); im.onerror = () => ok(null); im.src = texUrl(p); });
    Promise.all([load(path), solid && back && back !== path ? load(back) : null]).then(([img, under]) => {
      if (!img) return;
      const g = this.ctx, photo = path.startsWith('photo/');
      g.clearRect(0, 0, S, S);
      g.imageSmoothingEnabled = photo;
      // Animated strips (water, lava, fire) use their first frame.
      const draw = im => g.drawImage(im, 0, 0, im.width, Math.min(im.width, im.height), 0, 0, S, S);
      draw(img);
      if (look && look.tint) {
        // Dye: multiply by the colour (a little brighter first so dark dyes keep their weave).
        g.globalCompositeOperation = 'multiply'; g.fillStyle = look.tint; g.fillRect(0, 0, S, S);
        g.globalCompositeOperation = 'screen'; g.fillStyle = 'rgba(40,40,40,1)'; g.fillRect(0, 0, S, S);
        g.globalCompositeOperation = 'destination-in'; draw(img); // (keep the picture's own see-through parts)
        g.globalCompositeOperation = 'source-over';
      }
      let px = g.getImageData(0, 0, S, S).data;
      if (look && look.holes) {
        // Leafy gaps: clusters of small leaf-shaped holes from two octaves of smooth noise (tiles seamlessly).
        const N = 16, rnd = (i, j, s) => { let h = (((i % N) + N) % N) * 374761393 + (((j % N) + N) % N) * 668265263 + s * 982451653; h = (h ^ (h >>> 13)) * 1274126177; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
        const noise = (x, y, cells, s) => { const fx = x / S * cells, fy = y / S * cells, ix = Math.floor(fx), iy = Math.floor(fy), tx = fx - ix, ty = fy - iy, sm = t => t * t * (3 - 2 * t);
          const w = c => ((c % cells) + cells) % cells, a = rnd(w(ix), w(iy), s), b = rnd(w(ix + 1), w(iy), s), c = rnd(w(ix), w(iy + 1), s), d = rnd(w(ix + 1), w(iy + 1), s);
          return (a + (b - a) * sm(tx)) * (1 - sm(ty)) + (c + (d - c) * sm(tx)) * sm(ty); };
        const cut = 1 - look.holes;
        for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
          const v = noise(x, y, 8, 1) * 0.55 + noise(x, y, 16, 2) * 0.45;
          if (v > cut) px[(y * S + x) * 4 + 3] = 0;
        }
      }
      if (solid) {
        let holes = false;
        for (let k = 3; k < px.length; k += 4) if (px[k] < 250) { holes = true; break; }
        if (holes) {
          let r = 0, gg = 0, b = 0, n = 0;
          for (let k = 0; k < px.length; k += 16) if (px[k + 3] > 100) { r += px[k]; gg += px[k + 1]; b += px[k + 2]; n++; }
          g.clearRect(0, 0, S, S);
          if (under) draw(under);
          g.globalCompositeOperation = 'destination-over'; // fill whatever is still clear with the average colour
          g.fillStyle = n ? `rgb(${r / n | 0},${gg / n | 0},${b / n | 0})` : '#777'; g.fillRect(0, 0, S, S);
          g.globalCompositeOperation = 'source-over';
          draw(img);
          px = g.getImageData(0, 0, S, S).data;
        }
      }
      this.data.set(px, i * S * S * 4);
      let r = 0, gg = 0, b = 0, n = 0;
      for (let k = 0; k < px.length; k += 64) if (px[k + 3] > 100) { r += px[k]; gg += px[k + 1]; b += px[k + 2]; n++; }
      if (n) this.layerColor[i] = [r / n / 255, gg / n / 255, b / n / 255];
      this.dirty = true;
      this.refreshColors();
    });
    return i;
  }
  // Make sure a block's textures are (being) loaded and its lookup row is filled.
  use(id) {
    if (this.ready[id] || !blockById(id) || !blockById(id).faces) return; // (retired blocks have no faces)
    this.ready[id] = 1;
    const b = blockById(id), f = (this.skin && this.skin(id)) || b.faces; // (a skin: another look, e.g. the resource view)
    const side = f.side || f.all, top = f.top || f.all, bottom = f.bottom || f.top || f.all;
    const solid = b.opaque, back = solid ? bottom : null, look = b.tint || b.holes ? { tint: b.tint, holes: b.holes } : null;
    const lay = p => this.layer(p, solid, back, look);
    const L = [lay(side), lay(side), lay(top), lay(bottom), lay(side), lay(side)];
    if (b.front) L[FRONT_FACE[b.facing || 0]] = lay(b.front);
    for (let k = 0; k < 6; k++) this.lut[id * 8 + k] = L[k];
    this.lut[id * 8 + 6] = (b.anim || 0) | (b.bright ? 4 : 0) | (b.render === 'cutout' ? 8 : 0);
    this.lutDirty = true;
    b._topLayer = L[2];
  }
  // Swap every block's look (fn(id) -> faces, or nothing for its own); null puts the real looks back. Instant: the
  // chunks keep their meshes, only the lookup of which picture goes on which block changes.
  setSkin(fn) {
    this.skin = fn;
    for (let id = 1; id < NBLOCKS; id++) if (this.ready[id]) { this.ready[id] = 0; this.use(id); }
    this.refreshColors();
  }
  refreshColors() {
    for (const b of BLOCKS) if (b._topLayer !== undefined) {
      const c = this.layerColor[b._topLayer];
      this.colors[b.id * 3] = c[0]; this.colors[b.id * 3 + 1] = c[1]; this.colors[b.id * 3 + 2] = c[2];
    }
    this.colorVersion++;
  }
  // Upload changes at most a few times a second.
  flush(now) {
    if (this.lutDirty) { this.lutTex.needsUpdate = true; this.lutDirty = false; }
    if (this.dirty && now - this.lastUpload > 250) { this.tex.needsUpdate = true; this.dirty = false; this.lastUpload = now; }
  }
  // Chunk materials: opaque/cutout (alpha tested) and blended (water, glass). `u`: shader uniforms (see tsl.js).
  makeMaterials(u) {
    if (!this.atlasNode) { this.atlasNode = texture(this.tex); this.lutNode = this.lutTex; }
    const make = (opacity, alphaCut, extra) => {
      const m = nodeMaterial(extra);
      const op = uniform(opacity), cut = uniform(alphaCut);
      Object.assign(m, chunkNodes(this.atlasNode, this.lutNode, u, op, cut));
      m.uniforms = { ...u, opacity: op, alphaCut: cut };
      return m;
    };
    const solid = make(1, 0.5, {});
    const trans = make(0.78, 0.02, { transparent: true, depthWrite: false });
    this.materials = [...(this.materials || []), solid, trans];
    return { solid, trans };
  }
}

// The chunk shader. Vertex: aPos = position * 16 and w (face 0-5, 6 = a flat sprite, plus corner bits);
// aData = block id and packed light (sky light, block light, ambient occlusion). It looks up the block's texture
// layer and flags, works out the texture position on the face, and the light. Fragment: the texture, a torch in
// your hand, fog; parts near or far are cut away (clip) where another layer of the world takes over.
function chunkNodes(atlas, lutTex, u, opacity, alphaCut) {
  const aPos = attribute('aPos', 'ivec4'), aData = attribute('aData', 'uvec2');
  const lp = vec3(aPos.xyz).div(16.0);
  const wp = modelWorldMatrix.mul(vec4(lp, 1.0)).xyz;
  const w = aPos.w, face = w.bitAnd(7), id = int(aData.x);
  const layer = textureLoad(lutTex, ivec2(select(face.equal(6), int(0), face), id)).r;
  const flags = int(textureLoad(lutTex, ivec2(6, id)).r.add(0.5));
  const corner = vec2(float(w.shiftRight(3).bitAnd(1)).mul(0.999), float(0.999).sub(float(w.shiftRight(4).bitAnd(1)).mul(0.998)));
  let uv = select(face.equal(0), vec2(wp.z.negate(), wp.y.negate()),
    select(face.equal(1), vec2(wp.z, wp.y.negate()),
      select(face.equal(2), vec2(wp.x, wp.z),
        select(face.equal(3), vec2(wp.x, wp.z.negate()),
          select(face.equal(4), vec2(wp.x, wp.y.negate()),
            select(face.equal(5), vec2(wp.x.negate(), wp.y.negate()), corner))))));
  const anim = flags.bitAnd(3), t = u.time;
  uv = uv.add(select(anim.equal(1), vec2(t.mul(0.04), t.mul(0.11)), select(anim.equal(2), vec2(sin(t.mul(0.3)).mul(0.2), t.mul(0.03)), vec2(0.0))));
  const li = int(aData.y);
  const sky = float(li.shiftRight(12).bitAnd(15)).div(15.0), blk = float(li.shiftRight(8).bitAnd(15)).div(15.0), ao = float(li.shiftRight(6).bitAnd(3)).div(3.0);
  const shade = select(face.equal(2), float(1.0), select(face.equal(3), float(0.55), select(face.lessThan(2), float(0.82), select(face.lessThan(6), float(0.7), float(0.9)))));
  // Sky light (ambient, cool) plus direct sun or moon light (warm) on the faces turned toward it, outdoors only.
  const n = select(face.equal(0), vec3(1, 0, 0), select(face.equal(1), vec3(-1, 0, 0), select(face.equal(2), vec3(0, 1, 0), select(face.equal(3), vec3(0, -1, 0), select(face.equal(4), vec3(0, 0, 1), vec3(0, 0, -1))))));
  const ndl = select(face.equal(6), float(0.25).add(max(u.sunDir.y, 0.0).mul(0.5)), max(dot(n, u.sunDir), 0.0));
  const soft = float(0.55).add(shade.mul(0.45));
  let c = u.dayColor.mul(shade).add(u.sunColor.mul(ndl).mul(smoothstep(0.6, 1.0, sky))).mul(pow(sky, 2.2)).add(u.glowColor.mul(pow(blk, 1.8)).mul(soft));
  c = c.add(u.caveFill.mul(float(1.0).sub(sky)).mul(soft)); // the deep: a soft glow over everything
  c = max(c, vec3(u.minLight)).mul(float(0.42).add(ao.mul(0.58)));
  c = select(flags.bitAnd(4).notEqual(0), vec3(1.15), c);

  const vUv = varying(vec3(uv, layer), 'vUv'), vLight = varying(c, 'vLight'), vW = varying(wp, 'vW');
  const depth = positionView.z.negate();
  const colorNode = Fn(() => {
    const dc = distance(vW.xz, u.clipCenter);
    If(u.clipInner.greaterThan(0.0).and(dc.lessThan(u.clipInner)), () => { Discard(); }); // distant copies give way to real chunks
    If(u.clipOuter.greaterThan(0.0).and(dc.greaterThan(u.clipOuter)), () => { Discard(); }); // real chunks stop at the view distance
    const st = vUv.xy;
    const tx = texture(atlas, fract(st)).depth(int(vUv.z.add(0.5))).grad(dFdx(st), dFdy(st)).toVar();
    If(tx.a.lessThan(alphaCut), () => { Discard(); });
    // A torch in the player's hand: warm light that fades over about 14 blocks.
    const hl = u.heldLight, d = distance(vW, hl.xyz);
    const light = vLight.add(u.torchColor.mul(hl.w).mul(0.95).mul(pow(max(float(0.0), float(1.0).sub(d.div(14.0))), 1.7)).mul(select(hl.w.greaterThan(0.0), float(1.0), float(0.0))));
    const col = fogMix(tx.rgb.mul(light), depth, u, 500.0, 6000.0);
    return vec4(col, select(opacity.lessThan(1.0), opacity.mul(max(tx.a, 0.6)), float(1.0)));
  })();
  return { positionNode: lp, colorNode };
}
