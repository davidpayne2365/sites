// The living sky: a day and night cycle with a sun, a big detailed moon, drifting clouds (racing and dark in a storm),
// dense twinkling stars, the Milky Way with coloured nebulae, and lightning flashes (see weather.js).
// It also works out the light for the world: cool sky light from above plus warm direct sun (or pale moon)
// light on the faces turned toward it, and the haze colour at the horizon.
import * as THREE from 'three';
import { Fn, If, vec2, vec3, vec4, float, select, texture, varying, positionLocal, modelViewMatrix, cameraProjectionMatrix,
  normalize, max, dot, cross, pow, exp, sqrt, sin, fract, floor, length, mix, clamp, smoothstep } from 'three/tsl';
import { nodeMaterial, uniforms as toUniforms } from './tsl.js';

// A tileable cloud noise texture (several octaves of smooth value noise).
function noiseTexture() {
  const N = 256, data = new Uint8Array(N * N * 4);
  const hash = (x, y, s) => { let h = (x * 374761393 + y * 668265263 + s * 2147483647) | 0; h = (h ^ (h >>> 13)) * 1274126177; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  const sm = t => t * t * (3 - 2 * t);
  const octaves = [[4, 0.42], [8, 0.27], [16, 0.16], [32, 0.09], [64, 0.06]];
  const out = new Float32Array(N * N);
  for (const [cells, amp] of octaves) {
    const s = cells * 7 + 3;
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const fx = x / N * cells, fy = y / N * cells, ix = Math.floor(fx), iy = Math.floor(fy), tx = sm(fx - ix), ty = sm(fy - iy);
      const a = hash(ix % cells, iy % cells, s), b = hash((ix + 1) % cells, iy % cells, s), c = hash(ix % cells, (iy + 1) % cells, s), d = hash((ix + 1) % cells, (iy + 1) % cells, s);
      out[x + y * N] += amp * ((a + (b - a) * tx) * (1 - ty) + (c + (d - c) * tx) * ty);
    }
  }
  for (let i = 0; i < N * N; i++) { const v = Math.max(0, Math.min(255, Math.round(out[i] * 255))); data[i * 4] = v; data[i * 4 + 1] = data[(((i % N) + 97) % N + Math.floor(i / N) * N) * 4] || v; data[i * 4 + 2] = v; data[i * 4 + 3] = 255; }
  const t = new THREE.DataTexture(data, N, N, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
  return t;
}

// smoothstep that also takes its edges the other way round (as the old shader did).
const ss = (a, b, x) => (a > b ? float(1.0).sub(smoothstep(b, a, x)) : smoothstep(a, b, x));
const one = float(1.0);

function skyMaterial(U) {
  const m = nodeMaterial({ side: THREE.BackSide, depthWrite: false, depthTest: false });
  m.vertexNode = cameraProjectionMatrix.mul(modelViewMatrix.mul(vec4(positionLocal, 1.0))).xyww; // (always at the far plane)
  const vDir = varying(positionLocal, 'vDir');
  const h13 = p0 => { const p = fract(p0.mul(0.1031)); const q = p.add(dot(p, p.zyx.add(31.32))); return fract(q.x.add(q.y).mul(q.z)); };
  // Noise: `nz` with mipmaps (clouds); `nzL` the sharpest level, for the parts drawn only here and there
  // (the stars and the moon: WebGPU can't pick a mipmap level inside an if).
  const nz = uv => U.noise.sample(uv).r, nzL = uv => U.noise.sample(uv).level(0).r;
  const fbmOf = n => uv => n(uv).mul(0.55).add(n(uv.mul(2.13).add(0.17)).mul(0.27)).add(n(uv.mul(4.37).add(0.41)).mul(0.13)).add(n(uv.mul(9.1).add(0.73)).mul(0.05));
  const fbm = fbmOf(nz), fbmL = fbmOf(nzL);
  const { sunDir, moonDir, time, cover, brightness, storm, flash, snow, cloudOff } = U;
  m.colorNode = Fn(() => {
    const d = normalize(vDir).toVar();
    const sh = sunDir.y, up = max(d.y, 0.0);
    const day = smoothstep(-0.14, 0.22, sh);
    const dq = sh.sub(0.02).div(0.17), dusk = exp(dq.mul(dq).negate());
    const night = one.sub(smoothstep(-0.2, 0.02, sh));
    const sd = max(dot(d, sunDir), 0.0), md = max(dot(d, moonDir), 0.0);
    // Sky gradient: deep blue overhead, pale at the horizon; navy at night.
    const hz = pow(one.sub(up), 3.5);
    const zen = mix(vec3(0.0035, 0.0065, 0.02), vec3(0.09, 0.25, 0.68), day);
    const hor = mix(vec3(0.016, 0.026, 0.055), vec3(0.52, 0.69, 0.9), day);
    const col = mix(zen, hor, hz).toVar();
    // Sunrise and sunset: an orange glow around the sun and a pink band along the horizon.
    col.addAssign(vec3(1.0, 0.4, 0.13).mul(dusk).mul(pow(one.sub(up), 5.0)).mul(float(0.25).add(pow(sd, 4.0).mul(1.3))));
    col.addAssign(vec3(0.75, 0.3, 0.42).mul(dusk).mul(0.14).mul(pow(one.sub(up), 2.0)));
    // Below the horizon (seen from high places): a darker haze.
    col.assign(mix(col, col.mul(0.55), ss(0.0, -0.25, d.y)));
    const above = smoothstep(-0.03, 0.03, d.y);
    // Stars (a bright layer and a dense faint one), twinkling; the Milky Way with dust lanes and coloured nebulae.
    const starVis = night.mul(smoothstep(0.0, 0.2, d.y)).mul(one.sub(storm.mul(0.95))).toVar();
    If(starVis.greaterThan(0.005), () => {
      const p = d.mul(170.0), cell = floor(p).toVar(), f = fract(p).sub(0.5);
      const r = h13(cell).toVar();
      If(r.greaterThan(0.975), () => {
        const off = vec3(h13(cell.add(1.7)), h13(cell.add(3.1)), h13(cell.add(5.3))).sub(0.5);
        const b = ss(0.3, 0.0, length(f.sub(off.mul(0.4)))).mul(float(0.45).add(pow(r.sub(0.975).div(0.025), 4.0).mul(5.0)))
          .mul(float(0.7).add(sin(time.mul(r.mul(6.0).add(1.5)).add(r.mul(300.0))).mul(0.3)));
        col.addAssign(mix(vec3(0.66, 0.78, 1.0), vec3(1.0, 0.84, 0.66), h13(cell.add(9.9))).mul(b).mul(starVis));
      });
      const p2 = d.mul(520.0), r2 = h13(floor(p2).add(0.37));
      If(r2.greaterThan(0.955), () => { col.addAssign(vec3(0.8, 0.85, 1.0).mul(ss(0.42, 0.0, length(fract(p2).sub(0.5)))).mul(0.55).mul(starVis)); });
      const mq = dot(d, normalize(vec3(0.35, 0.42, 0.84))).mul(3.0), mw = exp(mq.mul(mq).negate()).toVar();
      const guv = d.xz.mul(1.7).add(d.y.mul(0.7)).toVar();
      const g1 = fbmL(guv).toVar(), g2 = fbmL(guv.mul(2.3).add(4.1)), lane = smoothstep(0.42, 0.62, fbmL(guv.mul(1.4).add(9.0)));
      const band = vec3(0.09, 0.09, 0.12).mul(smoothstep(0.3, 0.8, g1)).mul(one.sub(lane.mul(0.7)));
      const neb = mix(vec3(0.32, 0.09, 0.4), vec3(0.06, 0.2, 0.42), smoothstep(0.35, 0.65, g2)).mul(smoothstep(0.5, 0.85, g2)).mul(0.55)
        .add(vec3(0.42, 0.12, 0.2).mul(smoothstep(0.62, 0.9, fbmL(guv.mul(3.1).add(1.3)))).mul(0.3));
      col.addAssign(band.mul(2.2).add(neb).mul(mw).mul(starVis));
      // (and a scatter of tiny stars inside the band)
      If(h13(floor(d.mul(900.0))).greaterThan(0.93), () => { col.addAssign(vec3(0.6, 0.65, 0.8).mul(mw).mul(0.5).mul(starVis).mul(smoothstep(0.3, 0.7, g1))); });
    });
    // The sun and the moon.
    const sunC = mix(vec3(1.0, 0.42, 0.16), vec3(1.0, 0.95, 0.86), smoothstep(0.0, 0.35, sh)).toVar();
    col.addAssign(sunC.mul(above).mul(smoothstep(0.99955, 0.9998, dot(d, sunDir)).mul(30.0).add(pow(sd, 400.0).mul(1.5)).add(pow(sd, 14.0).mul(0.22).mul(day))));
    // The moon: big, with dark seas, craters and the sunlit side (the phase follows where the sun is).
    If(dot(d, moonDir).greaterThan(0.994), () => {
      const mu = normalize(cross(moonDir, vec3(0.0, 1.0, 0.0))).toVar(), mv = cross(mu, moonDir).toVar();
      const q = vec2(dot(d, mu), dot(d, mv)).div(0.1).toVar(), r2 = dot(q, q).toVar();
      If(r2.lessThan(1.0), () => {
        const z = sqrt(one.sub(r2)), n = vec3(q, z);
        const seas = smoothstep(0.45, 0.62, nzL(q.mul(0.35).add(vec2(0.31, 0.77))).mul(0.6).add(nzL(q.mul(0.8).add(0.2)).mul(0.4)));
        const pn = nzL(q.mul(1.6).add(5.3)).toVar();
        const pits = smoothstep(0.58, 0.72, pn).add(smoothstep(0.62, 0.74, nzL(q.mul(3.7).add(2.1))).mul(0.6));
        const rims = smoothstep(0.52, 0.58, pn).sub(smoothstep(0.58, 0.64, pn));
        const tex = float(0.95).sub(seas.mul(0.5)).sub(pits.mul(0.2)).add(rims.mul(0.22)).add(fbmL(q.mul(2.5)).sub(0.5).mul(0.18));
        const L = normalize(vec3(dot(sunDir, mu), dot(sunDir, mv), dot(sunDir, moonDir).negate().add(0.25)));
        const shade = clamp(dot(n, L).mul(1.2), 0.0, 1.0).add(0.035);
        const mc = vec3(0.93, 0.94, 0.98).mul(tex).mul(shade).mul(z.mul(0.22).add(0.78)).mul(night.mul(0.4).add(0.32)).mul(one.sub(storm.mul(0.85)));
        col.assign(mix(col, mc, ss(1.0, 0.94, r2).mul(above)));
      });
    });
    col.addAssign(vec3(0.25, 0.3, 0.45).mul(pow(md, 40.0).mul(0.35).add(pow(md, 8.0).mul(0.07))).mul(night).mul(above).mul(one.sub(storm)));
    // Fluffy clouds: a drifting layer, brighter on the edges facing the sun, darker and thicker in the middle.
    // (Worked out everywhere, shown only above the horizon.)
    const uv = d.xz.div(max(d.y, 0.0).add(0.1)).mul(0.16).add(cloudOff).toVar();
    const n = fbm(uv).toVar();
    const cov = cover.add(float(0.5).sub(nz(uv.mul(0.23).add(0.5))).mul(0.22)).toVar();
    const dens = smoothstep(cov, cov.add(0.16), n);
    const L = select(sh.greaterThan(-0.1), sunDir, moonDir);
    const n2 = fbm(uv.add(normalize(L.xz.add(1e-4)).mul(0.012)));
    const lit = clamp(n.sub(n2).mul(9.0).add(0.62), 0.0, 1.0).toVar();
    const core = smoothstep(cov.add(0.06), cov.add(0.32), n).toVar();
    const white = mix(vec3(1.02, 0.99, 0.95), vec3(1.05, 0.6, 0.38), dusk), shadow = mix(vec3(0.5, 0.55, 0.66), vec3(0.45, 0.32, 0.4), dusk);
    const cDay = mix(shadow, white, lit).mul(one.sub(core.mul(0.22))).add(sunC.mul(pow(sd, 7.0)).mul(one.sub(core)).mul(0.7).mul(day));
    const cNight = vec3(0.025, 0.03, 0.045).add(vec3(0.07, 0.08, 0.1).mul(lit).mul(smoothstep(0.0, 0.3, moonDir.y)));
    let cc = mix(cNight, cDay, smoothstep(-0.12, 0.12, sh));
    cc = mix(cc, mix(vec3(0.02, 0.024, 0.03), vec3(0.17, 0.18, 0.21), day).mul(lit.mul(0.5).add(0.6)).mul(one.sub(core.mul(0.35))), storm); // storm clouds: dark and heavy
    cc = cc.add(vec3(0.7, 0.75, 0.9).mul(flash).mul(lit.mul(0.6).add(0.6)));
    col.assign(mix(col, cc, dens.mul(smoothstep(0.0, 0.16, d.y)).mul(0.96)));
    // A storm greys the whole sky over; lightning lights it up.
    col.assign(mix(col, mix(mix(vec3(0.008, 0.01, 0.014), vec3(0.11, 0.12, 0.145), day), mix(vec3(0.03, 0.035, 0.045), vec3(0.5, 0.52, 0.56), day), snow), max(storm.mul(0.88), snow.mul(0.7)))); // (a blizzard is a white-out)
    col.addAssign(vec3(0.55, 0.6, 0.75).mul(flash).mul(up.mul(0.75).add(0.25)));
    return vec4(col.mul(brightness), 1.0);
  })();
  return m;
}

const lerp3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export class DaySky {
  constructor(scene) {
    this.uniforms = toUniforms({
      sunDir: { value: new THREE.Vector3(0, 1, 0) }, moonDir: { value: new THREE.Vector3(0, -1, 0) },
      time: { value: 0 }, cover: { value: 0.5 }, brightness: { value: 1 }, noise: texture(noiseTexture()),
      storm: { value: 0 }, flash: { value: 0 }, snow: { value: 0 }, cloudOff: { value: new THREE.Vector2() },
    });
    this.mesh = new THREE.Mesh(new THREE.SphereGeometry(5000, 48, 24), skyMaterial(this.uniforms));
    this.mesh.renderOrder = -10; this.mesh.frustumCulled = false;
    scene.add(this.mesh);
    this.tod = 0.3; // time of day: 0.25 sunrise, 0.5 noon-ish, 0.75 sunset ... (see sunAt)
    this.mode = 'cycle'; // always day & night (no longer a choice)
    try { const v = localStorage.getItem('skyforge.tod'), t = Number(v); if (v !== null && v !== '' && t >= 0 && t < 1) this.tod = t; } catch (e) { /* ignore */ }
    this.saveT = 0;
    this.w = { storm: 0, rain: 0, flash: 0, wind: 1, snow: 0 }; // set by the weather (weather.js)
    // Results for the world's lighting (linear colours).
    this.ambient = new THREE.Color(); this.direct = new THREE.Color(); this.lightDir = new THREE.Vector3(); this.horizon = new THREE.Color();
    this.update(0, 0);
  }
  // The sun's direction for a time of day: it rises in the east, passes high in the south, sets in the west.
  sunAt(tod) {
    const a = (tod - 0.25) * Math.PI * 2;
    return new THREE.Vector3(Math.cos(a), Math.sin(a) * 0.93 + 0.08, -0.36).normalize();
  }
  setMode(m) { this.mode = m; try { localStorage.setItem('skyforge.skymode', m); } catch (e) { /* ignore */ } }
  update(dt, time) {
    // A full day is about 17 minutes: 13 of daylight, nights pass three times faster.
    const s = this.sunAt(this.tod);
    if (this.mode === 'cycle') this.tod = (this.tod + dt / 1500 * (s.y < -0.08 ? 3 : 1)) % 1;
    else { const goal = this.mode === 'day' ? 0.42 : 0.92; this.tod += (goal - this.tod) * Math.min(1, dt * 0.8); }
    this.saveT -= dt;
    if (this.saveT <= 0) { this.saveT = 5; try { localStorage.setItem('skyforge.tod', this.tod.toFixed(4)); } catch (e) { /* ignore */ } }
    const sun = this.sunAt(this.tod), moon = sun.clone().negate(); moon.y = Math.abs(moon.y) * 0.9 + 0.05 * (moon.y < 0 ? -1 : 1); moon.normalize();
    this.uniforms.sunDir.value.copy(sun); this.uniforms.moonDir.value.copy(moon); this.uniforms.time.value = time;
    const W = this.w; this.uniforms.storm.value = W.storm; this.uniforms.flash.value = W.flash; this.uniforms.snow.value = W.snow;
    this.uniforms.cloudOff.value.x += dt * 0.0016 * W.wind; this.uniforms.cloudOff.value.y += dt * 0.0007 * W.wind;
    const h = sun.y, day = smooth(-0.12, 0.25, h), dusk = Math.exp(-(((h - 0.03) / 0.16) ** 2)), night = 1 - smooth(-0.2, 0.02, h);
    // Sky light (ambient): soft blue by day, warm at dusk, a low moonlit blue at night.
    let amb = lerp3([0.24, 0.29, 0.48], [0.6, 0.65, 0.75], day); // (moonlit nights stay readable)
    amb = lerp3(amb, [0.62, 0.5, 0.5], dusk * 0.55);
    this.ambient.setRGB(...amb);
    // Direct light: the sun (warm, orange when low) or the moon.
    if (h > -0.06) {
      const k = smooth(-0.06, 0.2, h);
      const c = lerp3([1.0, 0.55, 0.3], [0.68, 0.62, 0.52], smooth(0.05, 0.4, h));
      this.direct.setRGB(c[0] * k, c[1] * k, c[2] * k); this.lightDir.copy(sun);
    } else {
      const k = smooth(-0.06, -0.25, h) * smooth(0.0, 0.25, moon.y);
      this.direct.setRGB(0.27 * k, 0.32 * k, 0.48 * k); this.lightDir.copy(moon);
    }
    const hz = lerp3([0.02, 0.03, 0.06], [0.62, 0.74, 0.88], day);
    this.horizon.setRGB(...lerp3(hz, [0.85, 0.55, 0.42], dusk * 0.5));
    // Weather: rain and storms dim the sun, grey the light and the horizon; lightning flashes everything.
    const gloom = Math.min(1, W.storm + 0.45 * W.rain);
    this.direct.multiplyScalar(1 - 0.85 * gloom);
    this.ambient.lerp(new THREE.Color(0.3, 0.32, 0.38).multiplyScalar(0.35 + 0.65 * day), gloom * 0.6).multiplyScalar(1 - 0.45 * W.storm);
    this.horizon.lerp(new THREE.Color(0.12, 0.13, 0.155).multiplyScalar(0.15 + 0.85 * day), gloom * 0.85);
    if (W.snow > 0) this.horizon.lerp(new THREE.Color(0.55, 0.57, 0.62).multiplyScalar(0.2 + 0.8 * day), W.snow * 0.8);
    if (W.flash > 0) this.ambient.add(new THREE.Color(0.8, 0.85, 1.0).multiplyScalar(W.flash * 1.2));
    this.night = night; this.day = day;
  }
}
