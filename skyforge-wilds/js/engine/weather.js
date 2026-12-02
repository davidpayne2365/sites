// Weather: clear skies, soft spring rain, and thunderstorms (racing dark clouds, heavy slanting rain, lightning
// bolts and thunder that rolls in after the flash, later the farther away it struck). It changes every few minutes
// and blends in slowly. The sky (sky.js) reads storm / rain / flash / wind from here; the sounds are made on the fly
// (no recordings) and follow the "Weather & ambience" switch. High in the mountains the rain falls as snow, and a
// storm up there is a blizzard: thick sideways snow, a white-out and a howling wind.
import * as THREE from 'three';
import { Fn, attribute, float, vec2, vec3, vec4, mod, fract, sin, cos, clamp, cameraProjectionMatrix, cameraViewMatrix } from 'three/tsl';
import { nodeMaterial, uniforms as toUniforms, raw, dotGeometry, dotCorner, dotRound } from './tsl.js';
import { audio, soundOn } from './music.js';
import { SNOW } from '../gen/terrain.js';

const STATES = {
  clear: { cover: 0.5, storm: 0, rain: 0, wind: 1 },
  rain: { cover: 0.3, storm: 0.25, rain: 0.55, wind: 2.5 },
  storm: { cover: 0.06, storm: 1, rain: 1, wind: 6 },
};
const N = 7000; // rain streaks at full strength

function rainMesh() {
  const seed = new Float32Array(N * 2 * 3), tail = new Float32Array(N * 2), pos = new Float32Array(N * 2 * 3);
  for (let i = 0; i < N; i++) {
    const a = Math.random(), b = Math.random(), c = Math.random();
    for (let k = 0; k < 2; k++) { seed.set([a, b, c], (i * 2 + k) * 3); tail[i * 2 + k] = k; }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('seed', new THREE.BufferAttribute(seed, 3)); g.setAttribute('tail', new THREE.BufferAttribute(tail, 1));
  const U = toUniforms({ time: { value: 0 }, center: { value: new THREE.Vector3() }, wind: { value: new THREE.Vector2() }, alpha: { value: 0.35 } });
  const m = new THREE.LineBasicNodeMaterial({ transparent: true, depthWrite: false, fog: false, toneMapped: false });
  m.uniforms = U;
  {
    const S = 48.0, HT = 40.0, FALL = 28.0, seed = attribute('seed', 'vec3'), tail = attribute('tail', 'float');
    const y = float(HT * 0.5).sub(mod(seed.y.mul(HT).add(U.time.mul(FALL).mul(seed.z.mul(0.3).add(0.85))), HT));
    const xz = fract(seed.xz.mul(S).sub(U.center.xz).div(S)).sub(0.5).mul(S).add(U.center.xz);
    const p = vec3(xz.x, U.center.y.add(y), xz.y).sub(vec3(U.wind.x, -FALL, U.wind.y).mul(0.035).mul(tail));
    m.vertexNode = cameraProjectionMatrix.mul(cameraViewMatrix).mul(vec4(p, 1.0));
    m.colorNode = vec4(raw(vec3(0.72, 0.77, 0.86)), U.alpha);
  }
  const mesh = new THREE.LineSegments(g, m); mesh.frustumCulled = false; mesh.renderOrder = 4; g.setDrawRange(0, 0);
  return mesh;
}
// Snowflakes: soft round points drifting down (and sideways with the wind).
const NS = 6000;
function snowMesh() {
  const seed = new Float32Array(NS * 3); for (let i = 0; i < NS * 3; i++) seed[i] = Math.random();
  const g = dotGeometry(0, { seed: [seed, 3] });
  const U = toUniforms({ time: { value: 0 }, center: { value: new THREE.Vector3() }, wind: { value: new THREE.Vector2() }, fall: { value: 3 }, alpha: { value: 0.85 } });
  const m = nodeMaterial({ transparent: true, depthWrite: false, toneMapped: false });
  m.uniforms = U;
  {
    const S = 40.0, HT = 30.0, sd = attribute('seed', 'vec3');
    const t = U.time.mul(sd.z.mul(0.4).add(0.8));
    const y = float(HT * 0.5).sub(mod(sd.y.mul(HT).add(t.mul(U.fall)), HT));
    const drift = U.wind.mul(t).add(vec2(sin(t.mul(1.3).add(sd.x.mul(40.0))), cos(t.mul(1.1).add(sd.z.mul(40.0)))).mul(0.6));
    const xz = fract(sd.xz.mul(S).add(drift).sub(U.center.xz).div(S)).sub(0.5).mul(S).add(U.center.xz);
    const mv = cameraViewMatrix.mul(vec4(xz.x, U.center.y.add(y), xz.y, 1.0)).toVar();
    m.vertexNode = dotCorner(mv, clamp(float(90.0).div(mv.z.negate()), 1.5, 9.0));
    m.colorNode = Fn(() => { dotRound(); return vec4(raw(vec3(0.96, 0.97, 1.0)), U.alpha); })();
  }
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 4;
  return mesh;
}
// A jagged lightning bolt from the clouds to the ground (a few thin glowing boxes).
function bolt(x, z, y0, y1) {
  const g = new THREE.Group(), mat = new THREE.MeshBasicMaterial({ color: 0xeef2ff, transparent: true, opacity: 1, depthWrite: false, fog: false });
  let px = x, pz = z, py = y0;
  while (py > y1) {
    const ny = Math.max(y1, py - 8 - Math.random() * 14), nx = px + (Math.random() - 0.5) * 14, nz = pz + (Math.random() - 0.5) * 14;
    const a = new THREE.Vector3(px, py, pz), b = new THREE.Vector3(nx, ny, nz), len = a.distanceTo(b);
    const m = new THREE.Mesh(new THREE.BoxGeometry(1.2, len, 1.2), mat); m.position.copy(a).add(b).multiplyScalar(0.5);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize()); g.add(m);
    px = nx; pz = nz; py = ny;
  }
  return g;
}

export class Weather {
  constructor(scene, sky, layer) {
    Object.assign(this, { scene, sky, layer });
    this.state = 'clear'; this.next = 150 + Math.random() * 150;
    this.v = { ...STATES.clear }; this.flash = 0; this.strikeT = 6; this.flashes = []; this.bolts = []; this.thunders = [];
    this.rain = rainMesh(); scene.add(this.rain);
    this.snowFx = snowMesh(); scene.add(this.snowFx); this.snow = 0;
  }
  set(name) { if (STATES[name]) { this.state = name; this.next = 240 + Math.random() * 240; } }
  // indoor: 0 out under the sky .. 1 inside (no rain, muffled sound); cam: where to rain around; ground: height below.
  update(dt, time, cam, indoor, ground) {
    // Every few minutes, the weather turns: clear → rain or a storm → clear (rain sometimes builds to a storm).
    if ((this.next -= dt) <= 0) {
      const r = Math.random();
      this.set(this.state === 'clear' ? (r < 0.62 ? 'rain' : 'storm') : this.state === 'rain' && r < 0.25 ? 'storm' : 'clear');
      if (this.state === 'clear') this.next = 200 + Math.random() * 260;
    }
    const goal = STATES[this.state], k = 1 - Math.exp(-dt / 20);
    for (const key of ['cover', 'storm', 'rain', 'wind']) this.v[key] += (goal[key] - this.v[key]) * k;
    // Up high, it snows instead (a blizzard in a storm).
    this.snow += ((cam.y > SNOW - 70 ? Math.min(1, (cam.y - (SNOW - 70)) / 55) : 0) - this.snow) * (1 - Math.exp(-dt / 3));
    // Lightning, in a storm (not in snow): a bolt somewhere around you, a flicker or two, and thunder after it.
    if (this.v.storm > 0.7 && this.snow < 0.5 && (this.strikeT -= dt) <= 0) {
      this.strikeT = 4 + Math.random() * 11;
      const a = Math.random() * Math.PI * 2, d = 120 + Math.random() * 700, x = cam.x + Math.cos(a) * d, z = cam.z + Math.sin(a) * d;
      const b = bolt(x, z, ground + 260, ground); b.layers.set(this.layer); b.children.forEach(m => m.layers.set(this.layer)); this.scene.add(b); this.bolts.push({ b, t: 0.25 });
      const bright = 1.2 - Math.min(0.8, d / 900);
      this.flashes.push({ at: 0, v: bright }, { at: 0.12, v: 0 }, { at: 0.2, v: bright * 0.7 });
      this.thunders.push({ at: d / 340, near: 1 - Math.min(1, d / 820) });
    }
    this.flash = Math.max(0, this.flash - dt * 6);
    this.flashes = this.flashes.filter(f => { f.at -= dt; if (f.at <= 0) { this.flash = Math.max(this.flash, f.v); return false; } return true; });
    this.bolts = this.bolts.filter(o => { o.t -= dt; if (o.t <= 0) { this.scene.remove(o.b); o.b.children.forEach(m => m.geometry.dispose()); return false; } return true; });
    this.thunders = this.thunders.filter(t => { t.at -= dt; if (t.at <= 0) { this.thunder(t.near, indoor); return false; } return true; });
    // Tell the sky.
    const W = this.sky.w; W.storm = this.v.storm; W.rain = this.v.rain; W.wind = this.v.wind; W.flash = this.flash; W.snow = this.snow * Math.min(1, this.v.rain * 2);
    this.sky.uniforms.cover.value = this.v.cover;
    // The rain itself, around you (none inside a mountain or under deep cover).
    const out = 1 - indoor, amount = this.v.rain * out;
    const u = this.rain.material.uniforms; u.time.value = time; u.center.value.copy(cam);
    u.wind.value.set(this.v.wind * 1.1, this.v.wind * 0.5); u.alpha.value = 0.22 + 0.2 * this.v.storm;
    const nRain = Math.floor(N * Math.min(1, amount * (1 - this.snow))) * 2;
    this.rain.geometry.setDrawRange(0, nRain); this.rain.visible = nRain > 0;
    const su = this.snowFx.material.uniforms, bl = this.v.storm; su.time.value = time; su.center.value.copy(cam);
    su.fall.value = 2.5 + 5 * bl; su.wind.value.set(this.v.wind * (0.4 + 2.2 * bl), this.v.wind * (0.2 + 1.1 * bl)); // (a blizzard drives it sideways)
    const nSnow = Math.floor(NS * Math.min(1, amount * this.snow * (0.5 + 0.8 * bl)));
    this.snowFx.geometry.instanceCount = nSnow; this.snowFx.visible = nSnow > 0;
    this.sound(amount, indoor);
  }
  // Rain: filtered noise, a soft hiss in spring rain, a roar with a low rumble in a storm.
  sound(amount, indoor) {
    const ctx = audio.ctx; if (!ctx) return;
    const want = soundOn.ambience ? amount : 0;
    if (!this.rs) {
      if (want < 0.01) return;
      const len = ctx.sampleRate * 2, buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
      let last = 0; for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; last = (last + 0.02 * w) / 1.02; d[i] = w * 0.6 + last * 3; }
      const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
      const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 350;
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2200;
      const g = ctx.createGain(); g.gain.value = 0;
      src.connect(hp); hp.connect(lp); lp.connect(g); g.connect(audio.sfx); src.start();
      this.rs = { g, lp };
    }
    const t = ctx.currentTime;
    this.rs.g.gain.setTargetAtTime(want * (1 - this.snow) * (0.16 + 0.14 * this.v.storm) * (1 - 0.7 * indoor), t, 0.5);
    // A blizzard's wind: a low howl that rises and falls in gusts.
    if (!this.ws && want * this.snow > 0.01) {
      const len = ctx.sampleRate * 4, buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
      const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 500; bp.Q.value = 2.5;
      const g = ctx.createGain(); g.gain.value = 0;
      const lfo = ctx.createOscillator(); lfo.frequency.value = 0.17; const lg = ctx.createGain(); lg.gain.value = 260; lfo.connect(lg); lg.connect(bp.frequency); lfo.start();
      src.connect(bp); bp.connect(g); g.connect(audio.sfx); src.start(); this.ws = { g };
    }
    if (this.ws) this.ws.g.gain.setTargetAtTime(want * this.snow * (0.08 + 0.4 * this.v.storm) * (1 - 0.7 * indoor), t, 0.8);
    this.rs.lp.frequency.setTargetAtTime(indoor > 0.5 ? 700 : 1600 + 1400 * this.v.storm, t, 0.5);
  }
  // Thunder: a crack (when it's close) and a long low roll.
  thunder(near, indoor) {
    if (!soundOn.ambience) return;
    const ctx = audio.ctx; if (!ctx) return;
    const dur = 4 + 3 * Math.random(), len = Math.floor(ctx.sampleRate * dur), buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
    let b = 0;
    for (let i = 0; i < len; i++) {
      const t = i / ctx.sampleRate, w = Math.random() * 2 - 1; b = (b + 0.03 * w) / 1.03;
      const roll = Math.exp(-t / (dur * 0.35)) * (0.6 + 0.4 * Math.sin(t * 3.1) * Math.sin(t * 1.7));
      const crack = near > 0.5 ? Math.exp(-t * 9) * w * near : 0;
      d[i] = b * 9 * roll + crack * 0.8;
    }
    const src = ctx.createBufferSource(); src.buffer = buf;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = indoor > 0.5 ? 220 : 380 + 900 * near;
    const g = ctx.createGain(); g.gain.value = (0.35 + 0.6 * near) * (1 - 0.5 * indoor);
    src.connect(lp); lp.connect(g); g.connect(audio.sfx); src.start();
  }
}
