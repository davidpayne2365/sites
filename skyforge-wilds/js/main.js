// Skyforge Labyrinth — an endless overgrown stone labyrinth full of castles, dungeons, caves and tunnels, each
// hiding treasure chests full of coins. Streamed in chunks built by worker threads (js/gen, js/engine).
// Built so multiplayer (e.g. Firebase Realtime Database) can be plugged in later via `window.Game.net`.
import * as THREE from 'three';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { SKIES } from './skies.js';
import { BLOCKS, BID, blockById, REMAP, T_SOLID, T_SHAPE, SHAPE } from './blocks.js';
import { World } from './engine/chunks.js';
import { BlockTextures } from './engine/textures.js';
import { Treasure } from './engine/treasure.js';
import { ExploreMap } from './engine/map.js';
import { DaySky } from './engine/sky.js';
import { FarStructures } from './engine/lod.js';
import { Gates } from './engine/gates.js';
import { makeAutoView, stepAutoView } from './engine/autoview.js';
import { KEY_ACTIONS, PAD_ACTIONS, PAD_NAMES, keyOf as boundKey, padOf, setKey, setPad, resetBinds, mapCode, mapPad, padIndex, keyLabel } from './engine/binds.js';
import { Music, TRACKS, audio, sfx, soundOn, setSoundOn } from './engine/music.js';
import { Inventory, TORCH_TIME } from './engine/inventory.js';
import { regionPlan, RS } from './gen/maze.js';
import { GROUND, siteKey } from './gen/util.js';
import { spawnPoint, CITY_H } from './gen/terrain.js';
import { FarLand } from './engine/farland.js';
import { Creatures } from './engine/creatures.js';
import { Quests } from './quests.js';
import { Skills } from './skills.js';
import { Signposts } from './signposts.js';
import { sealedGate } from './gen/mountain.js';
import { deepInfo, biomeOf, DEEP_FLOOR, CAV_RX, CAV_RZ } from './gen/deep.js';
import { Motes } from './engine/motes.js';

// ---------------------------------------------------------------------------
// Config
// ---------------------------------------------------------------------------
const params = new URLSearchParams(location.search);
const CFG = {
  walkSpeed: 6,        // blocks / second
  jumpVelocity: 9.2,   // clears a 1-block step
  gravity: 28,
  eyeHeight: 1.62,
  height: 1.8,
  radius: 0.3,
  reach: 9,
  stepUp: 1.01,        // stairs, slabs and single blocks are walked up without jumping
  horizontalFov: 104,   // degrees, kept constant across split-screen shapes
  keyYawSpeed: 2.4,     // radians / second turning with the ← → keys
  padYawSpeed: 3.6,     // radians / second at full right-stick deflection
  padPitchSpeed: 2.6,
  maxRenderWidth: 3840,  // cap the drawing buffer at 4K width
  maxLocalPlayers: 4,
  seed: Number(params.get('seed')) || 1337,
  // View distance in blocks (10 to 1024). Past it the far view takes over: shrunk castles and the height-map labyrinth.
  viewBlocks: (v => (v > 32 ? v : v * 32))(Number(params.get('view')) || 4),
  get viewChunks() { return Math.max(2, Math.ceil(this.viewBlocks / 32) + 1); }, // chunk radius streamed in
  saveKey: 'skyforge.wilds.edits.v1',
  // Vehicles
  maxVehicleBlocks: 600,
  carMaxSpeed: 42,      // blocks / second
  carReverseSpeed: 12,
  carAccel: 16,
  carBrake: 45,
  carDrag: 5,
  carTurn: 1.9,         // radians / second at full lock
};
const VIEW_STEPS = [10, 16, 24, 32, 48, 64, 96, 128, 192, 256, 320, 384, 512, 640, 768, 1024];
CFG.viewBlocks = Math.max(10, Math.min(1024, CFG.viewBlocks));
try { const v = Number(localStorage.getItem('skyforge.view4')); if (v && !params.get('view')) CFG.viewBlocks = Math.max(10, Math.min(1024, v)); } catch (e) { /* ignore */ }
const viewStep = () => VIEW_STEPS.reduce((best, v, i) => (Math.abs(v - CFG.viewBlocks) < Math.abs(VIEW_STEPS[best] - CFG.viewBlocks) ? i : best), 0);
// The automatic view distance: from 32 blocks up to 384 (256 on phones); far enough for anyone, and the far view
// carries on beyond it.
// It always runs, behind the scenes: there is no slider to get wrong. (Only a ?view= in the address, used by the
// tests, pins the distance instead.)
const viewAuto = { on: !params.get('view'), ctl: null };
viewAuto.ctl = makeAutoView(VIEW_STEPS, VIEW_STEPS.indexOf(32), VIEW_STEPS.indexOf((matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window) ? 256 : 384));

// Graphics presets: Auto (the view distance adapts to hold 60 fps), or fixed Low / Medium / High. Low is for keeping a
// weak PC cool and quiet: a short view (the far landscape fills in the rest), lower resolution, 30 fps, 2 workers.
const GFX = {
  low: { name: 'Low', view: 64, pr: 0.75, lod: 1800, fps: 30, workers: 2 },
  medium: { name: 'Medium', view: 128, pr: 1, lod: 2400, fps: 60, workers: 3 },
  high: { name: 'High', view: 256, pr: 2, lod: 2800, fps: 60, workers: 4 },
};
let gfx = 'auto'; try { gfx = localStorage.getItem('skyforge.wilds.gfx') || 'auto'; } catch (e) { /* ignore */ }
if (!GFX[gfx]) gfx = 'auto';
globalThis.SKYFORGE_WORKERS = GFX[gfx] ? GFX[gfx].workers : 0; // (read when the world starts its workers)
let frameMs = 1000 / (GFX[gfx] ? GFX[gfx].fps : 60);
if (GFX[gfx] && !params.get('view')) { viewAuto.on = false; CFG.viewBlocks = GFX[gfx].view; }
let showFps = false; try { showFps = localStorage.getItem('skyforge.wilds.fps') === '1'; } catch (e) { /* ignore */ }

// HD sky sources (all CORS-enabled). Tried in order; the last resort is a drawn gradient.
// Poly Haven "Kloofendal 48d Partly Cloudy (Pure Sky)" — CC0 — https://polyhaven.com/a/kloofendal_48d_partly_cloudy_puresky
const SKY_CUBE = 'https://cdn.jsdelivr.net/gh/mrdoob/three.js@r160/examples/textures/cube/skyboxsun25deg/';

const isTouch = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
if (isTouch) document.body.classList.add('touch');

// ---------------------------------------------------------------------------
// Renderer / scene
// ---------------------------------------------------------------------------
const canvas = document.getElementById('game');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
renderer.setSize(innerWidth, innerHeight, false);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x9fbad6);
scene.fog = new THREE.Fog(0xd3dde8, 120, 950);

const hemi = new THREE.HemisphereLight(0xe4f0ff, 0x707070, 1.15);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xfff1dc, 1.7);
sun.position.set(0.45, 1, 0.3).normalize();
scene.add(sun);


// ---------------------------------------------------------------------------
// Sky
// ---------------------------------------------------------------------------
let skyStatus = 'loading HD sky…';
function gradientSky() {
  const c = document.createElement('canvas');
  c.width = 16; c.height = 256;
  const g = c.getContext('2d');
  const grd = g.createLinearGradient(0, 0, 0, 256);
  grd.addColorStop(0, '#2f6fb8'); grd.addColorStop(0.45, '#8fbbe6'); grd.addColorStop(0.5, '#dfe9f2'); grd.addColorStop(1, '#9aa3ad');
  g.fillStyle = grd; g.fillRect(0, 0, 16, 256);
  const t = new THREE.CanvasTexture(c);
  t.mapping = THREE.EquirectangularReflectionMapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
function loadCubeSky() {
  new THREE.CubeTextureLoader().setPath(SKY_CUBE).load(
    ['px.jpg', 'nx.jpg', 'py.jpg', 'ny.jpg', 'pz.jpg', 'nz.jpg'],
    tex => { tex.colorSpace = THREE.SRGBColorSpace; scene.background = tex; skyDome.visible = false; skyStatus = 'skybox (fallback)'; },
    undefined,
    () => { scene.background = gradientSky(); skyStatus = 'gradient (offline)'; });
}
// Choosable skies (all Poly Haven sky HDRIs, see js/skies.js). Lighting and haze follow the time of day.
const SKY_LIGHT = {
  day: { hemi: [0xe4f0ff, 0x707070, 1.15], sun: [0xfff1dc, 1.7], fog: [0xd3dde8, 120, 950] },
  sunset: { hemi: [0xffe6d8, 0x5a5058, 0.95], sun: [0xffc896, 0.95], fog: [0xbfb2bc, 110, 900] },
  night: { hemi: [0x8a9ad0, 0x22222e, 0.78], sun: [0xb0c0ff, 0.5], fog: [0x0b0f1c, 70, 650] },
};
const skyById = new Map(SKIES.map(([id, name, kind, pure]) => [id, { id, name, kind, pure }]));
let skyRequest = 0, skyKind = 'day';
// Poly Haven exposure-normalises its HDRIs (night skies come out as bright as day), so scale each sky so its
// average brightness suits its time of day.
const SKY_TARGET = { day: 0.31, sunset: 0.28, night: 0.03 };
function skyIntensity(tex, kind) {
  const img = tex.image, data = img && img.data;
  if (!data || !img.width) return 1;
  const half = data instanceof Uint16Array, step = Math.max(1, Math.floor(img.width * img.height / 4000));
  let sum = 0, n = 0;
  for (let i = 0; i < img.width * img.height; i += step) {
    const o = i * 4, f = v => half ? THREE.DataUtils.fromHalfFloat(v) : v;
    sum += 0.2126 * f(data[o]) + 0.7152 * f(data[o + 1]) + 0.0722 * f(data[o + 2]); n++;
  }
  const mean = sum / n;
  return Math.max(0.01, Math.min(4, SKY_TARGET[kind] / (mean || 1)));
}
function setSky(id, quiet) {
  if (id === 'dynamic' || !skyById.get(id)) {
    ++skyRequest; skyKind = 'dynamic'; skyStatus = 'day & night';
    daySky.mesh.visible = true; skyDome.visible = false; scene.background = null;
    if (!quiet) toast('Sky: day & night');
    return;
  }
  daySky.mesh.visible = false;
  const sky = skyById.get(id);
  const L = SKY_LIGHT[sky.kind];
  hemi.color.set(L.hemi[0]); hemi.groundColor.set(L.hemi[1]); hemi.intensity = L.hemi[2];
  sun.color.set(L.sun[0]); sun.intensity = L.sun[1];
  scene.fog.color.set(L.fog[0]); scene.fog.near = L.fog[1]; scene.fog.far = L.fog[2];
  skyKind = sky.kind;
  const req = ++skyRequest;
  skyStatus = 'loading ' + sky.name;
  if (!quiet) toast(`Loading sky: ${sky.name}…`);
  const url = window.SKYFIELD_SKY_URL && req === 1 ? window.SKYFIELD_SKY_URL : `https://dl.polyhaven.org/file/ph-assets/HDRIs/hdr/2k/${sky.id}_2k.hdr`;
  const loader = /\.(jpe?g|png|webp)$/i.test(url) ? new THREE.TextureLoader() : new RGBELoader();
  loader.load(url, tex => {
    if (req !== skyRequest) { tex.dispose(); return; } // a newer choice won
    tex.mapping = THREE.EquirectangularReflectionMapping;
    if (loader instanceof THREE.TextureLoader) tex.colorSpace = THREE.SRGBColorSpace;
    const old = skyUniforms.map.value;
    bgIntensity = skyIntensity(tex, sky.kind);
    const hz = horizonOf(tex);
    if (hz) {
      skyUniforms.map.value = tex; skyDome.visible = true; scene.background = null;
      // Haze a touch lighter and greyer than the sky right at the horizon.
      skyHorizon.copy(hz).multiplyScalar(bgIntensity).lerp(new THREE.Color(0.75, 0.78, 0.82).multiplyScalar(bgIntensity * 2.4), 0.25);
      if (old && old !== tex) old.dispose();
    } else { scene.background = tex; scene.backgroundIntensity = bgIntensity; skyDome.visible = false; }
    skyStatus = sky.name;
    if (!quiet) toast(`Sky: ${sky.name}`);
  }, undefined, () => { if (req === skyRequest && !skyDome.visible && !(scene.background && scene.background.isTexture)) loadCubeSky(); });
}
let bgIntensity = 1;
// The sky is drawn on a dome that follows the camera (the full sky picture, horizon included).
const skyUniforms = { map: { value: null }, intensity: { value: 1 }, horizon: { value: new THREE.Color(0xd3dde8) } };
const skyDome = new THREE.Mesh(new THREE.SphereGeometry(3000, 48, 24), new THREE.ShaderMaterial({
  uniforms: skyUniforms, side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false,
  vertexShader: `varying vec3 vDir; void main() { vDir = position; vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position = p.xyww; }`,
  fragmentShader: `uniform sampler2D map; uniform float intensity; uniform vec3 horizon; varying vec3 vDir;
    void main() {
      vec3 d = normalize(vDir);
      vec2 uv = vec2(atan(d.z, d.x) * 0.15915494 + 0.5, asin(clamp(d.y, -1.0, 1.0)) * 0.31830989 + 0.5);
      vec3 c = texture2D(map, uv).rgb * intensity;
      gl_FragColor = vec4(c, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
}));
skyDome.renderOrder = -10; skyDome.frustumCulled = false; skyDome.visible = false;
scene.add(skyDome);
// Everything far away (sky, distant labyrinth, distant castles) is drawn first in its own pass with a far-reaching
// camera, then the streamed world on top, so neither loses depth precision.
const FAR_LAYER = 12; // (layers 1-8 are the players' avatars and block highlights)
skyDome.layers.set(FAR_LAYER);
const daySky = new DaySky(scene);
const music = new Music(); // the soundtrack (see the Music panel below)
daySky.mesh.layers.set(FAR_LAYER); daySky.mesh.visible = false;
const farCam = new THREE.PerspectiveCamera(75, 1, 6, 16000);
farCam.layers.set(FAR_LAYER);
hemi.layers.enableAll(); sun.layers.enableAll(); // light both passes
const skyHorizon = new THREE.Color(0xd3dde8);
// Average colour of the sky picture in a band just above the horizon (linear, before intensity).
function horizonOf(tex) {
  const img = tex.image, data = img && img.data;
  if (!data || !img.width) return null;
  const half = data instanceof Uint16Array, f = v => (half ? THREE.DataUtils.fromHalfFloat(v) : v);
  let r = 0, g = 0, b = 0, n = 0;
  for (let row = Math.floor(img.height * 0.42); row < Math.floor(img.height * 0.48); row += 2)
    for (let x = 0; x < img.width; x += 8) { const o = (row * img.width + x) * 4; r += f(data[o]); g += f(data[o + 1]); b += f(data[o + 2]); n++; }
  return n ? new THREE.Color(r / n, g / n, b / n) : null;
}

// ---------------------------------------------------------------------------
// Block textures for the palette preview and driven vehicles (the world itself draws from a texture array).
// ---------------------------------------------------------------------------
// Materials (and their textures) are only created the first time a block is used.
const VIS = BLOCKS.filter(b => !b.hidden);           // everything selectable
// Palette: basics, photo-real blocks, Kenney pack, wool, Minetest blocks, plants, slabs.
// Flat lists for the carousel, each with category markers (groups: [{ label, start }]).
const BLOCK_LIST = [], SKY_LIST = [];
BLOCK_LIST.groups = []; SKY_LIST.groups = [];
const GROUP_LABEL = { kenney: 'Kenney pack', wool: 'Wool', minetest: 'Minetest blocks', plants: 'Plants & lights', slabs: 'Slabs' };
const cap = w => w.charAt(0).toUpperCase() + w.slice(1);
const PHOTO_CAT_ORDER = ['grass', 'terrain', 'sand', 'gravel', 'snow', 'rock', 'cobblestone', 'sandstone', 'brick', 'concrete', 'plaster',
  'asphalt', 'tiles', 'floor', 'roofing', 'wall', 'wood', 'bark', 'metal', 'fabric', 'leather', 'moon', 'other'];
for (const g of [undefined, 'plants', 'slabs', 'photo', 'kenney', 'wool', 'minetest']) {
  const group = VIS.filter(b => b.group === g);
  const parts = g === 'photo'
    ? PHOTO_CAT_ORDER.map(c => group.filter(b => (PHOTO_CAT_ORDER.includes(b.cat) ? b.cat : 'other') === c).sort((a, b) => a.name.localeCompare(b.name)))
    : [group];
  parts.forEach(part => {
    if (!part.length) return;
    BLOCK_LIST.groups.push({ start: BLOCK_LIST.length, label: g === undefined ? 'Basics' : g === 'photo' ? `Photo · ${cap(PHOTO_CAT_ORDER.includes(part[0].cat) ? part[0].cat : 'other')}` : GROUP_LABEL[g] });
    BLOCK_LIST.push(...part);
  });
}

// (The sky is always the living day-and-night sky; there is no sky picker.)
 // per facing: -z, +x, +z, -x
// The id to place for a selected block, turned to face the player.
// Rotate a placed block's facing by `turn` quarter turns (used when a vehicle parks).

// ---------------------------------------------------------------------------
// The world: streamed chunk columns drawn with the texture-array shader.
// ---------------------------------------------------------------------------
const G = 64; // labyrinth floor height (players walk at y = 64)
const textures = new BlockTextures(renderer);
const chunkUniforms = {
  time: { value: 0 }, dayColor: { value: new THREE.Color(1, 1, 1) }, torchColor: { value: new THREE.Color(1.0, 0.72, 0.42) },
  minLight: { value: 0.035 }, fogColor: { value: new THREE.Color(0xd3dde8) }, fogNear: { value: 120 }, fogFar: { value: 450 },
  sunColor: { value: new THREE.Color(0, 0, 0) }, sunDir: { value: new THREE.Vector3(0, 1, 0) }, clipInner: { value: 0 }, clipOuter: { value: 0 }, clipCenter: { value: new THREE.Vector2() }, haze: { value: 0.5 },
  heldLight: { value: new THREE.Vector4(0, -999, 0, 0) }, // a torch in your hand: position and strength
  glowColor: { value: new THREE.Color(1.0, 0.72, 0.42) }, caveFill: { value: new THREE.Color(0, 0, 0) }, // block light's colour; the deep's glow
};
const chunkMats = textures.makeMaterials(chunkUniforms);
// The distant castles share everything but the clip radius (they give way to the real chunks).
const lodUniforms = { ...chunkUniforms, clipInner: { value: 0 }, clipOuter: { value: 0 }, clipCenter: { value: new THREE.Vector2() } };
const lodMats = textures.makeMaterials(lodUniforms);
const treasure = new Treasure(scene);
const inv = new Inventory();
// The Treasure Compass left the shop: its owners get their 4,000 coins back.
const world = new World({
  scene, textures, materials: chunkMats, seed: CFG.seed,
  onColumn: c => { treasure.addColumn(c); exploreMap.onColumn(c); },
  onUnload: c => { treasure.removeColumn(c); },
});
// Conquered places: castles brought down (a flower meadow now) and dungeons, caves and mines sealed. The world is
// built that way from then on (util.js DONE, sent to the workers with every job); kept here.
const CONQ_KEY = `skyforge.conquered.${CFG.seed}`;
const conquered = (() => { try { const v = JSON.parse(localStorage.getItem(CONQ_KEY) || '[]'); return Array.isArray(v) ? v : []; } catch (e) { return []; } })();
world.done = conquered.map(c => c.key);

// Coin trails: every place with a final chest (a castle, sky or floating castle, a dungeon, caves or a mine) gets a
// trail of coins from where you come in to the nearest unopened chest; once that one's open, a new trail runs from it
// to the next, and so on to the final chest. A worker plans the tour (worker.js trailPlan) when you arrive.
const trails = { plans: new Map(), seq: 0, site: null, shown: '', t: 0 };
world.onTrail = m => {
  const p = trails.plans.get(m.site); if (!p || p.id !== m.id) return;
  if (m.error) { p.failed = performance.now(); return; } // (e.g. you were flying: try again in a few seconds)
  p.segs = m.segs; trails.shown = '';
};
// The place you're in, if it's one with a final chest.
function siteAt(x, y, z) {
  const rx = Math.floor(x / RS), rz = Math.floor(z / RS), plan = regionPlan(rx, rz, CFG.seed);
  // Down in a cavern region: the castle in the cavern (the tunnels round it count too).
  const d = deepInfo(plan);
  if (d && y < d.ceil + 2) { // (under a castle, its crypt is higher up)
    const box = [rx * RS, rz * RS, rx * RS + RS - 1, rz * RS + RS - 1], clr = [d.c.bx0, d.c.bz0, d.c.bx1, d.c.bz1];
    return { key: d.key, box, area: clr, under: true, clr, floor: DEEP_FLOOR, deep: true };
  }
  for (const c of plan.clearings) {
    if (!['castle', 'ruins'].includes(c.kind)) continue;
    let box = [c.bx0 - 8, c.bz0 - 8, c.bx1 + 8, c.bz1 + 8], area = [c.bx0, c.bz0, c.bx1, c.bz1];
    if (x >= box[0] && x <= box[2] && z >= box[1] && z <= box[3]) return { key: siteKey(c), box, area, under: false, clr: [c.bx0, c.bz0, c.bx1, c.bz1] };
  }
  const c = plan.under ? (plan.under === 'tunnels' && plan.type === 'spawn' ? plan.underEntrance : plan.main) : null;
  if (c && ((x >= c.bx0 - 4 && x <= c.bx1 + 4 && z >= c.bz0 - 4 && z <= c.bz1 + 4) || y < GROUND - 3)) {
    const box = [rx * RS, rz * RS, rx * RS + RS - 1, rz * RS + RS - 1];
    return { key: siteKey(c), box, area: box, under: true };
  }
  return null;
}
function updateTrails(dt) {
  trails.t -= dt; if (trails.t > 0) return; trails.t = 0.5;
  const p = locals[0]; if (!p || !p.ready) return;
  const s = siteAt(p.pos.x, p.pos.y, p.pos.z);
  if (s && !world.done.includes(s.key)) {
    trails.site = s.key;
    const had = trails.plans.get(s.key);
    if (!had || (had.failed && performance.now() - had.failed > 4000)) {
      const id = ++trails.seq;
      trails.plans.set(s.key, { id, segs: null });
      world.requestTrail({ id, site: s.key, box: s.box, area: s.area, under: s.under, start: { x: p.pos.x, y: p.pos.y, z: p.pos.z }, final: null, opened: [...treasure.opened] });
    }
  }
  // Show the stretch to the first chest of the tour that's still shut.
  const plan = trails.site && trails.plans.get(trails.site);
  let coins = [], sig = '';
  if (plan && plan.segs) { const k = plan.segs.findIndex(sg => !treasure.opened.has(sg.to)); if (k >= 0) { coins = plan.segs[k].coins; sig = `${trails.site}:${k}`; } }
  if (sig !== trails.shown) { trails.shown = sig; treasure.setTrail(coins); }
}

// Vehicles and the multiplayer hooks use world.set / get; local edits are saved and reported.
const worldSet = world.set.bind(world);
world.set = (x, y, z, id, source = 'local') => {
  id = REMAP.get(id) || id;
  const ok = worldSet(x, y, z, id);
  if (ok) exploreMap.onEdit(x, z);
  if (ok && source === 'local') { net.onLocalBlock(x, y, z, id); scheduleSave(); }
  return ok;
};
world.isSolid = (x, y, z) => world.solidAt(x, y, z);
const exploreMap = new ExploreMap(world, textures, treasure, CFG.seed);
exploreMap.isConquered = (x, z) => conquered.some(c => Math.hypot(c.x - x, c.z - z) < 45); // ticked on the map

// No distance fog on the surface, ever (underground still closes in and turns dark).
// One-time tidy-up: forget settings and saves from earlier versions that nothing reads any more (the old distance
// fog box, the photo sky picker, older view distance and hotbar saves, the old map store, the 2D prototype's world).
try {
  for (const k of ['skyforge.fog', 'skyforge.sky2', 'skyforge.view', 'skyforge.view2', 'skyforge.view3', 'skyforge.viewauto', 'skyforge.wilds.map.v1', 'skyforge2d.world.v1']) localStorage.removeItem(k);
  for (let i = localStorage.length - 1; i >= 0; i--) { const k = localStorage.key(i); if (k && k.startsWith('skyforge.wilds.hotbar.v1.')) localStorage.removeItem(k); }
} catch (e) { /* storage blocked */ }
// Beyond the streamed chunks: the real labyrinth as a height map (from a worker), 4 km across. The far ground
// shader ray-marches it, so its walls stand up in 3D to the horizon; past it, plain ground.
const FAR = { size: 2048, scale: 2, x0: 0, z0: 0, req: 0, cx: null, cz: null };
const farUniforms = { map: { value: null }, origin: { value: new THREE.Vector2() }, extent: { value: FAR.size * FAR.scale }, texel: { value: FAR.scale }, center: { value: new THREE.Vector2() },
  inner: { value: 300 }, G: { value: G }, uVP: { value: new THREE.Matrix4() }, pixAngle: { value: 0.002 },
  dayColor: chunkUniforms.dayColor, sunColor: chunkUniforms.sunColor, sunDir: chunkUniforms.sunDir, fogColor: chunkUniforms.fogColor, fogNear: chunkUniforms.fogNear, fogFar: chunkUniforms.fogFar, haze: chunkUniforms.haze, steps: { value: isTouch ? 56 : 96 } };
const farMat = new THREE.ShaderMaterial({
  uniforms: farUniforms, glslVersion: THREE.GLSL3, side: THREE.DoubleSide,
  vertexShader: `out vec3 vW; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
  fragmentShader: `precision highp float;
    layout(location = 0) out highp vec4 pc_fragColor;
    #define gl_FragColor pc_fragColor
    uniform sampler2D map; uniform vec2 origin, center; uniform float extent, texel, inner, fogNear, fogFar, G, pixAngle, haze; uniform int steps;
    uniform vec3 dayColor, sunColor, sunDir, fogColor; uniform mat4 uVP;
    in vec3 vW;
    void main() {
      vec3 ro = cameraPosition, rd = normalize(vW - ro);
      float TOP = G + 6.0;
      // The part of the ray inside the wall layer [G, G + 6], beyond the streamed chunks and inside the map.
      float tIn = 0.0, tOut = 1e9; bool toGround = false;
      if (abs(rd.y) > 1e-6) {
        float ta = (G - ro.y) / rd.y, tb = (TOP - ro.y) / rd.y;
        tIn = max(0.0, min(ta, tb)); tOut = max(ta, tb); toGround = rd.y < 0.0;
      } else if (ro.y < G || ro.y > TOP) discard;
      vec2 o = ro.xz - center, d2 = rd.xz;
      float a = max(dot(d2, d2), 1e-9), b = dot(o, d2), c = dot(o, o) - inner * inner, disc = b * b - a * c;
      float tR = disc > 0.0 ? (-b + sqrt(disc)) / a : 0.0;
      vec2 bmin = origin, bmax = origin + vec2(extent);
      float tx = rd.x > 0.0 ? (bmax.x - ro.x) / rd.x : rd.x < 0.0 ? (bmin.x - ro.x) / rd.x : 1e9;
      float tz = rd.z > 0.0 ? (bmax.y - ro.z) / rd.z : rd.z < 0.0 ? (bmin.y - ro.z) / rd.z : 1e9;
      float tBox = min(tx, tz);
      if (tBox < tOut) { tOut = tBox; toGround = false; }
      float t0 = max(tIn, tR), t1 = tOut;
      if (t0 >= t1) discard;
      // Walk the height map cell by cell (2 x 2 blocks each).
      vec3 p = ro + rd * (t0 + 0.001);
      vec2 g = (p.xz - origin) / texel;
      ivec2 cell = ivec2(floor(g));
      vec2 st = vec2(rd.x >= 0.0 ? 1.0 : -1.0, rd.z >= 0.0 ? 1.0 : -1.0);
      vec2 tDelta = vec2(texel / max(abs(rd.x), 1e-6), texel / max(abs(rd.z), 1e-6));
      vec2 nextB = (vec2(cell) + max(st, 0.0)) * texel + origin;
      vec2 tMax = vec2(abs(rd.x) > 1e-6 ? (nextB.x - ro.x) / rd.x : 1e9, abs(rd.z) > 1e-6 ? (nextB.y - ro.z) / rd.z : 1e9);
      float t = t0; int axis = -1; bool hit = false; vec3 nrm = vec3(0.0, 1.0, 0.0); vec4 v = vec4(0.0); float th = t1; float hTop = G;
      for (int i = 0; i < 96; i++) {
        if (i >= steps) break;
        v = texelFetch(map, cell, 0);
        float a255 = floor(v.a * 255.0 + 0.5);
        hTop = G + floor(a255 / 16.0);
        float tExit = min(min(tMax.x, tMax.y), t1);
        float yEnter = ro.y + rd.y * t, yExit = ro.y + rd.y * tExit;
        if (hTop > G && yEnter <= hTop) { hit = true; th = t; nrm = axis == 0 ? vec3(-st.x, 0.0, 0.0) : axis == 1 ? vec3(0.0, 0.0, -st.y) : vec3(0.0, 1.0, 0.0); break; }
        if (rd.y < 0.0 && yExit <= hTop + 0.001) { hit = true; th = (hTop - ro.y) / rd.y; nrm = vec3(0.0, 1.0, 0.0); break; }
        if (tExit >= t1) break;
        if (tMax.x < tMax.y) { cell.x += int(st.x); t = tMax.x; tMax.x += tDelta.x; axis = 0; }
        else { cell.y += int(st.y); t = tMax.y; tMax.y += tDelta.y; axis = 1; }
      }
      if (!hit) { if (!toGround) discard; th = t1; hTop = G; nrm = vec3(0.0, 1.0, 0.0); v = texelFetch(map, cell, 0); }
      vec3 hp = ro + rd * th;
      float a255 = floor(v.a * 255.0 + 0.5);
      bool wall = a255 >= 16.0, over = mod(a255, 16.0) >= 8.0;
      float lod = max(0.0, log2(max(th * pixAngle / texel, 1e-4)));
      vec3 base = textureLod(map, (vec2(cell) + 0.5) / vec2(textureSize(map, 0)), min(lod, 3.0) * 0.5).rgb;
      if (wall && nrm.y > 0.5) base = over ? vec3(0.07, 0.17, 0.045) + base * 0.12 : base * 0.95;
      else if (wall) base = mix(base, vec3(0.09, 0.15, 0.06), smoothstep(G + 2.6, G, hp.y) * 0.7);
      float shade = nrm.y > 0.5 ? 1.0 : abs(nrm.x) > 0.5 ? 0.82 : 0.7;
      // Toward the map's edge, blend into the plain ground beyond it.
      vec2 e = min(hp.xz - origin, origin + vec2(extent) - hp.xz);
      base = mix(vec3(0.075, 0.14, 0.035), base, smoothstep(0.0, extent * 0.12, min(e.x, e.y)));
      vec3 col = base * (dayColor * shade + sunColor * max(dot(nrm, sunDir), 0.0));
      col = mix(col, fogColor, max(smoothstep(fogNear, fogFar, th), haze * smoothstep(500.0, 6000.0, th)));
      vec4 cp = uVP * vec4(hp, 1.0);
      gl_FragDepth = clamp(cp.z / cp.w * 0.5 + 0.5, 0.0, 1.0);
      gl_FragColor = vec4(col, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
});
const farMap = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), farMat);
farMap.rotation.x = -Math.PI / 2; farMap.visible = false; farMap.renderOrder = -2; farMap.frustumCulled = false;
// A ring wall at the edge of the streamed chunks, so low views (inside the labyrinth) see the far walls too.
const farRing = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 160, 1, true), farMat);
farRing.visible = false; farRing.renderOrder = -2; farRing.frustumCulled = false;
farMap.layers.set(FAR_LAYER); farRing.layers.set(FAR_LAYER);
scene.add(farMap, farRing);
world.onFarMap = m => {
  if (m.id !== FAR.req) return;
  const t = new THREE.DataTexture(m.rgba, m.size, m.size, THREE.RGBAFormat);
  t.colorSpace = THREE.SRGBColorSpace; t.magFilter = THREE.NearestFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true;
  t.needsUpdate = true;
  if (farUniforms.map.value) farUniforms.map.value.dispose();
  farUniforms.map.value = t;
  const ext = m.size * m.scale;
  farUniforms.origin.value.set(m.x0, m.z0); farUniforms.extent.value = ext;
  farMap.scale.set(ext, ext, 1); farMap.position.set(m.x0 + ext / 2, G, m.z0 + ext / 2);
  farMap.visible = true; farRing.visible = true;
};
// Plain ground beyond the labyrinth map, out to the horizon.
const farGround = new THREE.Mesh(new THREE.RingGeometry(1, 12000, 64, 1), new THREE.ShaderMaterial({
  uniforms: farUniforms,
  vertexShader: `varying float vD; void main() { vec4 mv = viewMatrix * modelMatrix * vec4(position, 1.0); vD = -mv.z; gl_Position = projectionMatrix * mv; }`,
  fragmentShader: `uniform vec3 dayColor, sunColor, sunDir, fogColor; uniform float fogNear, fogFar, haze; varying float vD;
    void main() {
      vec3 col = vec3(0.075, 0.14, 0.035) * (dayColor + sunColor * max(sunDir.y, 0.0));
      col = mix(col, fogColor, max(smoothstep(fogNear, fogFar, vD), haze * smoothstep(500.0, 6000.0, vD)));
      gl_FragColor = vec4(col, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
}));
farGround.rotation.x = -Math.PI / 2;
farGround.position.y = G - 0.4;
farGround.layers.set(FAR_LAYER);
// The Wilds: the real landscape out to the horizon instead of a flat plane.
const farLand = new FarLand(scene, FAR_LAYER, farUniforms, CFG.seed);
// Every castle and floating castle out to the horizon, built for real and shrunk.
const gates = new Gates(scene, world, CFG.seed, k => sfx(k)); // wrought-iron gates into the clearings
const farStructs = new FarStructures({ scene, world, textures, materials: lodMats, seed: CFG.seed, layer: FAR_LAYER });

// --- Creatures, combat and quests (engine/creatures.js, quests.js) ---
let questRelock = false;
const quests = new Quests({ scene, seed: CFG.seed, inv, hooks: {
  toast: m => toast(m), sfx: k => sfx(k),
  reward: r => { if (r.startsWith('tome:')) { const [, id, n] = r.split(':'); skills.s.lv[id] = Math.min(100, skills.lv(id) + (Number(n) || 5)); skills.save(); } },
  unlock: () => { gateT = 0; },
  dialogOpened: () => { if (document.pointerLockElement) { questRelock = true; paletteUnlock = true; document.exitPointerLock(); } },
  dialogClosed: () => { if (questRelock) { questRelock = false; paletteUnlock = false; relocking = true; requestLock(); } },
} });
const skills = new Skills({ seed: CFG.seed, toast: m => toast(m), sfx: k => sfx(k) });
const signposts = new Signposts(scene, CFG.seed);
const maxHp = () => skills.maxHp() + (inv.has('heart') ? 50 : 0); // (the Heart of the Mountain: +50)
// The Skyforge's sealed door: unbreakable until every quest is done, then opened (and kept open in your saves).
const sealed = sealedGate(CFG.seed), sealedSet = new Set(sealed ? sealed.cells.map(c => c.join(',')) : []);
let gateT = 0;
let shakeT = 0, shakeA = 0; // (a little screen shake when you land a blow)
const creatures = new Creatures({ scene, world, seed: CFG.seed, hooks: {
  arrowHit: () => skills.add('marksman', 3), notice: p => (p.sneaking ? 0.55 - 0.35 * skills.f('stealth') : 1), sneakXp: (p, dt) => skills.add('stealth', dt * 0.5),
  hurtPlayer: (p, dmg, from) => hurtPlayer(p, dmg, from), heal: (p, f) => healPlayer(p, f), notice2: m => toast(m), juice: k => { shakeT = k === 'heavy' ? 0.22 : 0.1; shakeA = k === 'heavy' ? 7 : 3; }, bossDown: key => quests.bossDown(key), bossTargets: () => quests.targets(),
  busy: p => quests.dlg.open,
} });
const mkHud = css => { const d = document.createElement('div'); d.style.cssText = 'position:fixed;z-index:20;pointer-events:none;' + css; document.body.appendChild(d); return d; };
const hpBar = mkHud('left:50%;bottom:78px;transform:translateX(-50%);width:200px;height:10px;border-radius:6px;background:rgba(0,0,0,.45);overflow:hidden');
hpBar.innerHTML = '<div style="height:100%;width:100%;background:linear-gradient(#e0574f,#a3241e)"></div>'; hpBar.hidden = true;
const bossBar = mkHud('left:50%;top:74px;transform:translateX(-50%);width:min(420px,80vw);color:#fff;font:700 13px system-ui;text-align:center;text-shadow:0 1px 3px #000');
bossBar.innerHTML = '<div>Orc Warlord</div><div style="height:9px;border-radius:5px;background:rgba(0,0,0,.5);overflow:hidden;margin-top:3px"><div style="height:100%;width:100%;background:#c0392b"></div></div>'; bossBar.hidden = true;
const bossFill = bossBar.lastChild.firstChild;
const blockFx = mkHud('inset:0;box-shadow:inset 0 0 70px rgba(90,160,255,.55);opacity:0;transition:opacity .08s');
const hurtFx = mkHud('inset:0;background:radial-gradient(transparent 55%,rgba(200,0,0,.75));opacity:0');
const rideBtn = document.getElementById('bRide');
const hintEl = mkHud('left:12px;bottom:84px;color:#d6e6ff;font:600 12px system-ui;text-shadow:0 1px 2px #000'); hintEl.hidden = true;
const talkPrompt = mkHud('left:50%;bottom:140px;transform:translateX(-50%);pointer-events:auto;cursor:pointer;padding:8px 16px;border-radius:12px;background:rgba(20,16,12,.85);color:#ffcf4a;font:700 15px system-ui');
talkPrompt.hidden = true;
for (const ev of ['mousedown', 'touchstart']) talkPrompt.addEventListener(ev, e => e.stopPropagation());
const swingGeo = new THREE.RingGeometry(0.9, 1.25, 18, 1, Math.PI * 0.15, Math.PI * 0.7);
// Being hit: armour takes some of it; at zero you're carried back to the summit (nothing is lost).
// The dodge roll: a quick burst the way you're moving (backwards if you're standing still), with half a second where
// blows pass through you. A blow that misses you that way leaves a gap: your next hit is half as strong again.
function dodge(p) {
  if (!p || !(p.hp > 0) || p.mount || p.swimming || !p.onGround || (p.dodgeCd || 0) > 0 || p.blocking) return false;
  let x = p.wishX || 0, z = p.wishZ || 0; const l = Math.hypot(x, z);
  if (l > 0.1) { x /= l; z /= l; } else { const f = new THREE.Vector3(); p.camera.getWorldDirection(f); const m = Math.hypot(f.x, f.z) || 1; x = -f.x / m; z = -f.z / m; }
  p.dodgeV = { x: x * 13, z: z * 13 }; p.dodgeT = 0.3; p.iframes = 0.45; p.dodgeCd = 0.9; p.sneakToggle = false;
  sfx('tap'); return true;
}
const foesNear = p => creatures.list.some(c => c.hp > 0 && c.pos.distanceTo(p.pos) < 28);
function healPlayer(p, frac) { const max = maxHp(); if (p.hp > 0 && p.hp < max) { p.hp = Math.min(max, p.hp + max * frac); if (p.slot === 0) toast('Healing herb'); sfx('coin'); } }
// Blocking (hold right-click / LT / the shield button): a block facing the blow takes 70% off; one timed just as
// the blow lands (within 0.25s of raising the guard) is perfect: no harm, and the attacker is staggered.
function hurtPlayer(p, dmg, from) {
  if (!(p.hp > 0)) return;
  if (p.iframes > 0) { p.slipT = 1.5; toast('Slipped past!'); return; }
  if (p.blocking && from && from.pos && p.camera) {
    const f = new THREE.Vector3(); p.camera.getWorldDirection(f);
    const dx = from.pos.x - p.pos.x, dz = from.pos.z - p.pos.z, d = Math.hypot(dx, dz) || 1;
    if ((f.x * dx + f.z * dz) / (Math.hypot(f.x, f.z) || 1) / d > 0.2) {
      if (p.blockT < 0.25) { // perfect
        if (from.K) { from.stun = 1.2; from.wind = 0; }
        toast('Perfect block!'); sfx('big'); shakeT = 0.2; shakeA = 6; skills.add('armour', dmg * 0.5); return;
      }
      dmg *= 0.3; sfx('click'); skills.add('armour', dmg * 0.3);
    }
  }
  p.hp -= dmg * (inv.has('dwarfplate') ? 0.45 : inv.has('plate') ? 0.55 : inv.has('chainmail') ? 0.75 : 1) * (1 - 0.35 * skills.f('armour')); p.hurtT = 6;
  skills.add('armour', dmg * 0.2);
  if (p.slot === 0) hurtFx.style.opacity = '0.6';
  sfx('tap');
  if (p.hp <= 0) { p.hp = 0; toast('You were defeated. Back to the city…'); setTimeout(() => { goCity(p); p.hp = maxHp(); }, 900); }
}
// The sword (and, once you have one, the bow): a sweeping blow at whatever is in front of you.
function attack(p) {
  if (!creatures.list.some(c => c.hp > 0 && c.pos.distanceTo(p.pos) < 40)) return false; // nothing to fight: clicks work as before
  if ((p.atkCd || 0) > 0 || p.blocking) return true; // (can't swing while the shield is up)
  p.atkCd = 0.42 * (1 - 0.35 * skills.f('blade'));
  p.combo = (p.comboT || 0) > 0 ? (p.combo || 0) + 1 : 1; p.comboT = 0.9;
  const heavy = p.combo >= 3; if (heavy) p.combo = 0; // the third blow in a row hits twice as hard and staggers
  const fwd = new THREE.Vector3(); p.camera.getWorldDirection(fwd);
  const flat = new THREE.Vector3(fwd.x, 0, fwd.z).normalize();
  if (!p.swingFx) { p.swingFx = new THREE.Mesh(swingGeo, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false })); scene.add(p.swingFx); }
  const m = p.swingFx; m.position.set(p.pos.x, p.pos.y + 1.4, p.pos.z).addScaledVector(fwd, 1.3); m.lookAt(p.pos.x, p.pos.y + 1.4, p.pos.z); m.rotation.z += Math.random() * 2; m.material.opacity = 0.7;
  const slip = p.slipT > 0 ? 1.5 : 1; p.slipT = 0;
  const dmg = slip * (inv.has('dwarfaxe') ? 44 : inv.has('runeblade') ? 34 : inv.has('steel_sword') ? 20 : 12) * (1 + skills.f('blade')) * (inv.has('crown') ? 1.5 : 1);
  const hits = creatures.strike(p, flat, 3.4, heavy ? dmg * 2 : dmg, heavy ? 1.2 : 0);
  if (hits) { sfx('break'); skills.add('blade', 2 * hits); if (heavy) toast('Heavy blow!'); return true; }
  p.combo = 0;
  if (inv.has('bow') || inv.has('goldbow')) { creatures.shoot(p.pos.x, p.pos.y + 1.55, p.pos.z, 0, 0, 0, 45 * (1 + 0.3 * skills.f('marksman')), (inv.has('goldbow') ? 36 : 18) * (1 + skills.f('marksman')), true, fwd); sfx('click'); }
  return true;
}
function updateCombat(dt) {
  for (const p of locals) {
    const max = maxHp();
    if (p.hp === undefined) p.hp = max;
    p.atkCd = Math.max(0, (p.atkCd || 0) - dt); p.comboT = Math.max(0, (p.comboT || 0) - dt);
    p.dodgeT = Math.max(0, (p.dodgeT || 0) - dt); p.iframes = Math.max(0, (p.iframes || 0) - dt); p.dodgeCd = Math.max(0, (p.dodgeCd || 0) - dt); p.slipT = Math.max(0, (p.slipT || 0) - dt);
    { const b = !!(p.blockMouse || p.blockPad || (p.slot === 0 && touchBlock)) && p.hp > 0; if (b && !p.blocking) p.blockT = 0; p.blocking = b; p.blockT = (p.blockT || 0) + dt; }
    p.hurtT = Math.max(0, (p.hurtT || 0) - dt);
    if (!p.hurtT && p.hp > 0 && p.hp < max) { const heal = Math.min(max - p.hp, 8 * (1 + 1.5 * skills.f('vitality')) * dt); p.hp += heal; skills.add('vitality', heal * 0.08); }
    if (p.swingFx) p.swingFx.material.opacity = Math.max(0, p.swingFx.material.opacity - dt * 5);
  }
  creatures.update(dt, locals.filter(p => p.ready));
  quests.update(dt, locals);
  const p0 = locals[0]; if (!p0) return;
  hpBar.hidden = p0.hp >= maxHp() && !creatures.list.some(c => c.hp > 0 && c.pos.distanceTo(p0.pos) < 40);
  hpBar.firstChild.style.width = (100 * p0.hp / maxHp()) + '%';
  skills.tick(dt);
  if (sealed && quests.unlocked && (gateT -= dt) <= 0) { gateT = 1; if (Math.hypot(p0.pos.x - sealed.m.x, p0.pos.z - sealed.m.z) < 90) for (const [x, y, z] of sealed.cells) if (world.isSolid(x, y, z)) world.set(x, y, z, 0); }
  signposts.update(dt, p0);
  skills.explore(p0, dt); // (finding places trains Exploration; no 'something nearby' line, it's distracting)
  hurtFx.style.opacity = String(Math.max(0, (parseFloat(hurtFx.style.opacity) || 0) - dt * 1.5));
  blockFx.style.opacity = p0.blocking ? '1' : '0';
  if (shakeT > 0) { shakeT -= dt; const a = shakeA * Math.min(1, shakeT / 0.15); canvas.style.transform = shakeT > 0 ? `translate(${((Math.random() - 0.5) * a).toFixed(1)}px,${((Math.random() - 0.5) * a).toFixed(1)}px)` : ''; }
  const b = creatures.boss(), near = b && b.pos.distanceTo(p0.pos) < 45;
  bossBar.hidden = !near; if (near) { bossFill.style.width = Math.max(0, 100 * b.hp / b.K.hp) + '%'; bossBar.firstChild.textContent = b.K.name; }
  if (rideBtn) rideBtn.style.display = inv.has('horse') ? '' : 'none';
  const n = quests.nearNpc(p0);
  talkPrompt.hidden = !n || quests.dlg.open;
  if (n) { talkPrompt.textContent = `Talk to ${n.L.name} (E / A / tap)`; talkPrompt.onclick = () => quests.talk(n, p0); }
}
let LOD_RADIUS = GFX[gfx] ? GFX[gfx].lod : isTouch ? 2400 : 2800; // (the city must show from the peaks)
let lodT = 0;

// Edits are saved as "x,y,z,id" entries; the generated world itself never needs saving.
let saveTimer = 0;
function saveNow() {
  try {
    const arr = [];
    for (const [k, id] of world.edits) arr.push(k + ',' + id);
    localStorage.setItem(CFG.saveKey, arr.join(';'));
  } catch (e) { /* storage unavailable */ }
}
function scheduleSave() { clearTimeout(saveTimer); saveTimer = setTimeout(saveNow, 600); }
function loadSaved() {
  let s = null;
  try { s = localStorage.getItem(CFG.saveKey); } catch (e) { /* ignore */ }
  if (!s) return;
  for (const part of s.split(';')) {
    const [x, y, z, rawId] = part.split(',').map(Number);
    const id = REMAP.get(rawId) || rawId; // retired blocks load as their replacement
    if (!Number.isFinite(id) || (id && !blockById(id))) continue;
    const key = `${x},${y},${z}`, ck = ((x >> 5) + 32768) * 65536 + ((z >> 5) + 32768);
    world.edits.set(key, id);
    if (!world.colEdits.has(ck)) world.colEdits.set(ck, new Map());
    world.colEdits.get(ck).set(key, id);
  }
}
// Where you start: in the courtyard, in front of the fountain, looking north up the first path.
function homeSpot() {
  const sp = spawnPoint(CFG.seed); // on a summit, looking down at the city
  return { pos: new THREE.Vector3(sp.x, sp.y, sp.z), yaw: sp.yaw };
}


// ---------------------------------------------------------------------------
// Multiplayer hooks (no-op for now). Replace these to wire up Firebase later:
//   net.onLocalBlock(x, y, z, id)  -> called when this player places (id>0) / breaks (id=0) a block
//   net.onLocalPlayer(state, slot)  -> called ~10x per second per local player with { x, y, z, yaw, pitch }
// Incoming data goes through Game.world.set(x,y,z,id,'remote') and Game.players.upsert / remove.
// ---------------------------------------------------------------------------
const net = { onLocalBlock() {}, onLocalPlayer() {} };


// ---------------------------------------------------------------------------
// Avatars: blocky characters, used for remote players and split-screen partners.
// ---------------------------------------------------------------------------
const PLAYER_COLORS = [0x3d8bff, 0xff5a7a, 0x4cd964, 0xffb020];
const skinMat = new THREE.MeshLambertMaterial({ color: 0xf1c9a5 });
const legMat = new THREE.MeshLambertMaterial({ color: 0x2c3550 });
const eyeMat = new THREE.MeshBasicMaterial({ color: 0x222222 });
function makeAvatar(color) {
  const g = new THREE.Group();
  const legs = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.7, 0.3), legMat);
  legs.position.y = 0.35;
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.75, 0.36), new THREE.MeshLambertMaterial({ color }));
  body.position.y = 1.075;
  const head = new THREE.Group();
  head.position.y = 1.45;
  const skull = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.5, 0.5), skinMat);
  skull.position.y = 0.25;
  const eyes = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.08, 0.02), eyeMat);
  eyes.position.set(0, 0.3, -0.26);
  head.add(skull, eyes);
  g.add(legs, body, head);
  return { group: g, head };
}

// Remote (networked) players — not connected yet; see the multiplayer hooks above.
const remotePlayers = {
  map: new Map(),
  upsert(id, s) {
    let p = this.map.get(id);
    if (!p) {
      const av = makeAvatar(new THREE.Color().setHSL((hashStr(id) % 360) / 360, 0.6, 0.55));
      scene.add(av.group);
      p = { ...av, target: new THREE.Vector3(s.x, s.y, s.z), yaw: 0, pitch: 0 };
      av.group.position.copy(p.target);
      this.map.set(id, p);
    }
    p.target.set(s.x, s.y, s.z); p.yaw = s.yaw || 0; p.pitch = s.pitch || 0;
  },
  remove(id) { const p = this.map.get(id); if (p) { scene.remove(p.group); this.map.delete(id); } },
  update(dt) {
    const k = 1 - Math.exp(-dt * 12);
    for (const p of this.map.values()) { p.group.position.lerp(p.target, k); p.group.rotation.y = p.yaw; p.head.rotation.x = p.pitch; }
  },
};
function hashStr(s) { let h = 0; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 2654435761); return h >>> 0; }

// ---------------------------------------------------------------------------
// Local players (split screen). Player 1 uses keyboard/mouse/touch and the first controller;
// each extra controller adds another player with its own screen region.
// Render layers: 0 = world, 1-4 = each local player's avatar (hidden from its own camera),
// 5-8 = each player's block highlight (shown only to that player).
// ---------------------------------------------------------------------------
const AVATAR_LAYER = 1, HILITE_LAYER = 5;
const hiliteGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(1.004, 1.004, 1.004));
const hudsEl = document.getElementById('huds');
const locals = [];

class LocalPlayer {
  constructor(slot, pos, yaw) {
    this.slot = slot;
    this.pos = pos.clone(); this.vel = new THREE.Vector3();
    this.yaw = yaw; this.pitch = 0;
    this.onGround = false; this.selected = 1;
    this.bob = 0; this.fovBoost = 0;
    this.gamepadIndex = null; this.prev = []; this.placeCd = 0; this.breakCd = 0;
    this.target = null; this.netT = 0;
    this.vp = { x: 0, y: 0, w: innerWidth, h: innerHeight };

    this.camera = new THREE.PerspectiveCamera(75, 1, 0.05, 4000);
    this.camera.rotation.order = 'YXZ';
    this.camera.layers.enableAll();
    this.camera.layers.disable(FAR_LAYER); // the far pass draws those
    this.camera.layers.disable(AVATAR_LAYER + slot);
    for (let i = 0; i < CFG.maxLocalPlayers; i++) if (i !== slot) this.camera.layers.disable(HILITE_LAYER + i);

    this.highlight = new THREE.LineSegments(hiliteGeo, new THREE.LineBasicMaterial({ color: 0x111111, transparent: true, opacity: 0.8 }));
    this.highlight.layers.set(HILITE_LAYER + slot);
    this.highlight.visible = false;
    scene.add(this.highlight);

    this.avatar = makeAvatar(PLAYER_COLORS[slot]);
    this.avatar.group.traverse(o => o.layers.set(AVATAR_LAYER + slot));
    scene.add(this.avatar.group);

    this.hud = makeHud(this);
    this.favs = loadHotbar(slot); this.favIdx = 0;
    selectSlot(this, 0, true);
  }
  dispose() { scene.remove(this.highlight, this.avatar.group); this.hud.root.remove(); }
}

// Looking at a chest says how to open it;
// on touch screens the message itself is the button ("Tap here to drive" / "Tap here to get out").
function showUseHint(p) {
  if (p.zipAim) return; // aiming a zip anchor: that hint is showing
  const pad = p.gamepadIndex !== null, touch = isTouch && p.slot === 0 && !pad;
  const chest = targetIsChest(p);
  const opened = chest && treasure.isOpened(p.target.x, p.target.y, p.target.z);
  const state = chest ? (opened ? 'empty' : 'chest') : '';
  const key = state + (pad ? 'pad' : touch ? 'touch' : 'key');
  if (key === p.hud.hintKey) return;
  p.hud.hintKey = key;
  const text = !state ? '' : state === 'empty' ? 'Empty chest ✓'
    : (pad ? 'Press A to open the treasure chest' : touch ? 'Tap here to open' : 'Press E to open the treasure chest');
  if (text) p.hud.hint.textContent = text;
  p.hud.hint.style.opacity = state ? 1 : 0;
  p.hud.hint.classList.toggle('tappable', !!state && touch && state !== 'empty');
}
function makeHud(p) {
  const root = document.createElement('div');
  root.className = 'phud';
  const col = '#' + PLAYER_COLORS[p.slot].toString(16).padStart(6, '0');
  root.innerHTML = `<div class="tag" style="background:${col}">P${p.slot + 1}</div><div class="purse"><span class="coin"></span><b>0</b><em></em><u></u><span class="badge torch" hidden title="Torch: time left, and torches you have"><i>🔥</i><s></s></span></div><canvas class="cstrip"></canvas><div class="cross"></div><div class="bname"></div><div class="hint"></div>`
    + `<div class="hotbar"></div>`;
  const bar = root.querySelector('.hotbar');
  for (let i = 0; i < HOTBAR_SIZE; i++) {
    const d = document.createElement('div'); d.className = 'slot';
    d.innerHTML = `<img alt=""><span>${i + 1}</span><b></b>`;
    if (p.slot === 0) {
      d.addEventListener('click', () => selectSlot(p, i));
      d.addEventListener('touchstart', e => { e.preventDefault(); e.stopPropagation(); selectSlot(p, i); }, { passive: false });
    }
    bar.appendChild(d);
  }
  const tapBtn = (sel, fn) => { const el = root.querySelector(sel); el.addEventListener('click', e => { e.stopPropagation(); fn(); }); el.addEventListener('touchstart', e => { e.preventDefault(); e.stopPropagation(); fn(); }, { passive: false }); };
  if (p.slot === 0) tapBtn('.hint', () => { if (p.hud.hint.classList.contains('tappable')) useAction(p); });
  hudsEl.appendChild(root);
  return { cstrip: root.querySelector('.cstrip'), torch: root.querySelector('.purse .torch'), gear: root.querySelector('.purse u'), purse: root.querySelector('.purse b'), purseInfo: root.querySelector('.purse em'), root, bar, hintKey: '', name: root.querySelector('.bname'), hint: root.querySelector('.hint'), nameTimer: 0 };
}

// Favourites hotbar: 9 slots per player, saved in the browser. LB / RB (or 1-9, mouse wheel) switch slots;
// the palette puts a block into the current slot.
const HOTBAR_SIZE = 9;
// Slots hold blocks you own (with how many you have); they start mostly empty.
// The hotbar only ever holds torches (held to light the way).
const onBar = id => id === BID.Torch; // (the hotbar only ever holds torches)
function loadHotbar(slot) {
  let ids = null;
  try { ids = JSON.parse(localStorage.getItem('skyforge.wilds.hotbar.v2.' + slot)); } catch (e) { /* ignore */ }
  if (!Array.isArray(ids) || ids.length !== HOTBAR_SIZE) ids = [BID.Torch, 0, 0, 0, 0, 0, 0, 0, 0];
  ids = ids.map(id => (id && blockById(id) && !blockById(id).hidden && onBar(id) ? id : 0));
  if (inv.count(BID.Torch) && !ids.includes(BID.Torch)) { const k = ids.indexOf(0); if (k >= 0) ids[k] = BID.Torch; }
  return ids;
}
function saveHotbar(p) { try { localStorage.setItem('skyforge.wilds.hotbar.v2.' + p.slot, JSON.stringify(p.favs)); } catch (e) { /* ignore */ } }
function renderHotbar(p) {
  [...p.hud.bar.children].forEach((el, i) => {
    const id = p.favs[i], n = id ? inv.count(id) : 0, b = n ? blockById(id) : null;
    const img = el.querySelector('img'), cnt = el.querySelector('b');
    if (b) { if (img.getAttribute('src') !== b.icon) img.src = b.icon; img.style.visibility = 'visible'; img.alt = b.name; el.title = `${b.name} ×${n}`; cnt.textContent = n; }
    else { img.style.visibility = 'hidden'; el.title = 'Empty'; cnt.textContent = ''; }
    el.classList.toggle('sel', i === p.favIdx);
  });
}
function selectSlot(p, i, quiet) {
  p.favIdx = (i + HOTBAR_SIZE) % HOTBAR_SIZE;
  renderHotbar(p);
  selectBlock(p, p.favs[p.favIdx], quiet);
}
const cycleBlock = (p, d) => selectSlot(p, p.favIdx + d);

function selectBlock(p, id, quiet) {
  p.selected = id && inv.count(id) ? id : 0;
  if (quiet) return;
  p.hud.name.textContent = p.selected ? `${blockById(id).name} ×${inv.count(id)}` : 'Empty slot';
  p.hud.name.style.opacity = 1;
  clearTimeout(p.hud.nameTimer); p.hud.nameTimer = setTimeout(() => { p.hud.name.style.opacity = 0; }, 1200);
}
function refreshHotbars() { for (const p of locals) { renderHotbar(p); p.selected = p.favs[p.favIdx] && inv.count(p.favs[p.favIdx]) ? p.favs[p.favIdx] : 0; } }
// New blocks go into an empty hotbar slot if they aren't on the bar already.
function giveBlocks(list) {
  for (const [id, n] of list) {
    if (!onBar(id)) continue;
    inv.add(id, n);
    for (const p of locals) {
      if (p.favs.includes(id)) continue;
      const k = p.favs.findIndex(f => !f || !inv.count(f));
      if (k >= 0) { p.favs[k] = id; saveHotbar(p); }
    }
  }
  refreshHotbars();
}

let paletteUnlock = false, relocking = false;

// Map: M / D-pad down cycles corner map -> full-screen map -> off. The full map frees the mouse for dragging.
function toggleMap() {
  const wasFull = exploreMap.isFull;
  exploreMap.cycle(locals[0]);
  syncMapLock(wasFull);
}
function closeMap(to = 1) { if (!exploreMap.isFull) return; exploreMap.close(to); syncMapLock(true); }
function syncMapLock(wasFull) {
  const p0 = locals[0];
  document.body.classList.toggle('mapopen', exploreMap.isFull);
  if (exploreMap.isFull && !wasFull) {
    if (p0) { p0.vel.x = p0.vel.z = 0; }
    if (document.pointerLockElement) { paletteUnlock = true; document.exitPointerLock(); }
  } else if (!exploreMap.isFull && wasFull && paletteUnlock ) { paletteUnlock = false; relocking = true; requestLock(); }
}
document.getElementById('mapclose').addEventListener('click', e => { e.stopPropagation(); closeMap(1); });
exploreMap.onOpenRequest = () => { if (!exploreMap.isFull && running) openFullMap(locals[0]); };
// B (controller) or a tap on the corner map: the full map, zoomed in on you.
function openFullMap(p) { const was = exploreMap.isFull; exploreMap.openFull(p); syncMapLock(was); }

// Your marker (one, placed on the full map): a tall beam of light in the world, and a pin on the compass at the top
// of the screen. It clears itself when you get there.
const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 320, 12, 1, true),
  new THREE.MeshBasicMaterial({ color: 0xffcf3a, transparent: true, opacity: 0.28, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false }));
beam.layers.enable(FAR_LAYER); beam.frustumCulled = false; beam.visible = false; beam.renderOrder = 2;
scene.add(beam);
function placeBeam(w) { beam.visible = !!w; if (w) beam.position.set(w.x, 160, w.z); }
exploreMap.onWaypoint = w => { placeBeam(w); sfx(w ? 'click' : 'tap'); toast(w ? `Marker placed${w.label ? ` on ${w.label.split(' · ')[0]}` : ''}: follow the compass at the top` : 'Marker removed'); };
placeBeam(exploreMap.waypoint);
function checkArrival() {
  const w = exploreMap.waypoint; if (!w) return;
  for (const p of locals) if (Math.hypot(p.pos.x - w.x, p.pos.z - w.z) < 4) { exploreMap.waypoint = null; try { localStorage.removeItem(exploreMap.wkey); } catch (e) { /* ignore */ } placeBeam(null); sfx('buy'); toast('You reached your marker ✓'); return; }
}
// The compass strip: the way you face in the middle, N / E / S / W, your marker (with how far) and your friends.
const COMPASS_SPAN = Math.PI * 1.1; // how much of the circle the strip shows (about 200 degrees)
function drawCompass(p) {
  const cv = p.hud.cstrip; if (!cv) return;
  // Not enough room between the coins (top left) and the edge? Drop below them (split screen, phones).
  const tnow = performance.now();
  if (!(tnow < p.cstripT)) {
    p.cstripT = tnow + 500;
    const root = p.hud.root, purse = root.querySelector('.purse'), rw = root.clientWidth, pr = purse.offsetLeft + purse.offsetWidth + 8;
    const want = Math.min(400 * (parseFloat(getComputedStyle(root).getPropertyValue('--s')) || 1), rw * 0.92);
    cv.classList.toggle('low', rw / 2 - want / 2 < pr);
  }
  const dpr = Math.min(2, devicePixelRatio || 1), W = cv.clientWidth, H = cv.clientHeight;
  if (!W || !H) return;
  if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
  const g = cv.getContext('2d'), w = cv.width, h = cv.height, mid = w / 2;
  g.clearRect(0, 0, w, h);
  const rel = (dx, dz) => { let a = Math.atan2(-dx, -dz) - p.yaw; a = ((a + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI; return a; }; // + is to the left
  const xOf = a => mid - (a / (COMPASS_SPAN / 2)) * (mid - 10 * dpr);
  // Ticks every 15 degrees, letters at the four points.
  g.textAlign = 'center'; g.textBaseline = 'middle';
  for (let k = 0; k < 24; k++) {
    const t = k * Math.PI / 12, a = rel(Math.sin(t), -Math.cos(t)); // k = 0 is north (-z), then clockwise
    if (Math.abs(a) > COMPASS_SPAN / 2) continue;
    const x = xOf(a), fade = 1 - Math.pow(Math.abs(a) / (COMPASS_SPAN / 2), 3);
    if (k % 6 === 0) {
      g.font = `700 ${Math.round(13 * dpr)}px Cinzel, Georgia, serif`;
      g.fillStyle = k === 0 ? `rgba(255,120,100,${fade})` : `rgba(240,228,200,${fade})`;
      g.fillText('NESW'[k / 6], x, h * 0.36);
    } else {
      g.fillStyle = `rgba(240,228,200,${0.55 * fade})`;
      g.fillRect(x - 0.5 * dpr, h * (k % 2 ? 0.3 : 0.24), dpr, h * (k % 2 ? 0.14 : 0.24));
    }
  }
  g.fillStyle = 'rgba(255,207,58,0.95)'; g.beginPath(); g.moveTo(mid, h - 2 * dpr); g.lineTo(mid - 5 * dpr, h - 9 * dpr); g.lineTo(mid + 5 * dpr, h - 9 * dpr); g.closePath(); g.fill(); // where you face
  // Things to head for: clamped to the ends of the strip (with an arrow) when they're behind you.
  const thing = (x, z, draw, label) => {
    const a = rel(x - p.pos.x, z - p.pos.z), off = Math.abs(a) > COMPASS_SPAN / 2;
    const px = off ? (a > 0 ? 14 * dpr : w - 14 * dpr) : xOf(a);
    draw(px, h * 0.36, off ? (a > 0 ? -1 : 1) : 0);
    if (label) { g.font = `700 ${Math.round(10 * dpr)}px system-ui, sans-serif`; g.fillStyle = 'rgba(255,240,200,0.95)'; g.strokeStyle = 'rgba(0,0,0,0.7)'; g.lineWidth = 3 * dpr; g.strokeText(label, px, h * 0.8); g.fillText(label, px, h * 0.8); }
  };
  const arrow = (px, y, side, col) => { if (!side) return; g.fillStyle = col; g.beginPath(); g.moveTo(px + side * 12 * dpr, y); g.lineTo(px + side * 7 * dpr, y - 4 * dpr); g.lineTo(px + side * 7 * dpr, y + 4 * dpr); g.closePath(); g.fill(); };
  const dist = (x, z) => { const d = Math.round(Math.hypot(x - p.pos.x, z - p.pos.z)); return d >= 1000 ? (d / 1000).toFixed(1) + 'k' : String(d); };
  // The quest: Thrain (a quest to take or hand in), or the place you're sent to.
  { const t = quests.compassTarget(); if (t) thing(t.x, t.z, (px, y, side) => {
    g.fillStyle = '#3ddc5a'; g.strokeStyle = 'rgba(6,40,14,0.95)'; g.lineWidth = 2 * dpr;
    g.beginPath(); g.moveTo(px, y - 8 * dpr); g.lineTo(px + 6 * dpr, y); g.lineTo(px, y + 8 * dpr); g.lineTo(px - 6 * dpr, y); g.closePath(); g.fill(); g.stroke();
    arrow(px, y, side, '#3ddc5a');
  }, null); } // (just the green marker: no text)
  for (const q of locals) {
    if (q === p) continue;
    const col = '#' + PLAYER_COLORS[q.slot].toString(16).padStart(6, '0');
    thing(q.pos.x, q.pos.z, (px, y, side) => {
      g.fillStyle = col; g.strokeStyle = 'rgba(0,0,0,0.85)'; g.lineWidth = 2 * dpr;
      g.beginPath(); g.arc(px, y, 6.5 * dpr, 0, Math.PI * 2); g.fill(); g.stroke();
      g.font = `800 ${Math.round(8 * dpr)}px system-ui, sans-serif`; g.fillStyle = '#fff'; g.fillText('P' + (q.slot + 1), px, y + 0.5 * dpr);
      arrow(px, y, side, col);
    }, dist(q.pos.x, q.pos.z));
  }
  for (const r of remotePlayers.map.values()) thing(r.group.position.x, r.group.position.z, (px, y) => { g.fillStyle = '#c9a0ff'; g.strokeStyle = 'rgba(0,0,0,0.85)'; g.lineWidth = 2 * dpr; g.beginPath(); g.arc(px, y, 5.5 * dpr, 0, Math.PI * 2); g.fill(); g.stroke(); }, dist(r.group.position.x, r.group.position.z));
  const wp = exploreMap.waypoint;
  if (wp) thing(wp.x, wp.z, (px, y, side) => {
    const k = dpr * 0.85;
    g.fillStyle = '#ffcf3a'; g.strokeStyle = 'rgba(0,0,0,0.9)'; g.lineWidth = 1.5 * dpr;
    g.beginPath(); g.moveTo(px, y + 8 * k); g.bezierCurveTo(px - 7 * k, y - 1 * k, px - 7 * k, y - 11 * k, px, y - 11 * k); g.bezierCurveTo(px + 7 * k, y - 11 * k, px + 7 * k, y - 1 * k, px, y + 8 * k); g.closePath(); g.fill(); g.stroke();
    g.fillStyle = '#7a2a00'; g.beginPath(); g.arc(px, y - 5 * k, 2.4 * k, 0, Math.PI * 2); g.fill();
    arrow(px, y, side, '#ffcf3a');
  }, wp.label ? `${wp.label.split(' · ')[0]} · ${dist(wp.x, wp.z)}` : dist(wp.x, wp.z));
}
// Keyboard panning of the full map (held keys), in blocks per second at the current zoom.
function panMap(dt) {
  let dx = 0, dz = 0;
  if (keys.has('KeyW') || keys.has('ArrowUp')) dz -= 1;
  if (keys.has('KeyS') || keys.has('ArrowDown')) dz += 1;
  if (keys.has('KeyA') || keys.has('ArrowLeft')) dx -= 1;
  if (keys.has('KeyD') || keys.has('ArrowRight')) dx += 1;
  if (dx || dz) { exploreMap.pan(dx * 500 * dt / exploreMap.view.scale, dz * 500 * dt / exploreMap.view.scale); exploreMap.lastPad = false; }
}

function freeSlot() { for (let s = 0; s < CFG.maxLocalPlayers; s++) if (!locals.some(p => p.slot === s)) return s; return -1; }
function addLocal() {
  const slot = freeSlot(); if (slot < 0) return null;
  const host = locals[0];
  let { pos, yaw } = savedSpot() || homeSpot();
  if (host) {
    yaw = host.yaw;
    pos = host.pos.clone().add(new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw)).multiplyScalar(1.5 * slot));
    for (let tries = 0; tries < 20 && collidesAt(pos.x, pos.y, pos.z); tries++) pos.y += 1;
  }
  const p = new LocalPlayer(slot, pos, yaw);
  locals.push(p); locals.sort((a, b) => a.slot - b.slot);
  layoutViewports();
  return p;
}
function removeLocal(p) {
  p.dispose();
  locals.splice(locals.indexOf(p), 1);
  layoutViewports();
}

// Screen regions. Two players: side by side (default) or top/bottom (View button / V key).
let splitMode = 'v';
function layoutViewports() {
  const W = innerWidth, H = innerHeight, n = locals.length;
  let rects;
  if (n <= 1) rects = [[0, 0, 1, 1]];
  else if (n === 2) rects = splitMode === 'h' ? [[0, 0, 1, 0.5], [0, 0.5, 1, 0.5]] : [[0, 0, 0.5, 1], [0.5, 0, 0.5, 1]];
  else rects = [[0, 0, 0.5, 0.5], [0.5, 0, 0.5, 0.5], [0, 0.5, 0.5, 0.5], [0.5, 0.5, 0.5, 0.5]];
  locals.forEach((p, i) => {
    const [fx, fy, fw, fh] = rects[i];
    const x = Math.round(fx * W), y = Math.round(fy * H);
    const w = Math.round((fx + fw) * W) - x, h = Math.round((fy + fh) * H) - y;
    p.vp = { x, y, w, h };
    const st = p.hud.root.style;
    st.left = x + 'px'; st.top = y + 'px'; st.width = w + 'px'; st.height = h + 'px';
    st.setProperty('--s', Math.max(0.75, Math.min(2.6, Math.min(w / 1500, h / 640))).toFixed(3));
  });
  document.body.classList.toggle('split', n > 1);
}
function toggleSplit() {
  splitMode = splitMode === 'h' ? 'v' : 'h';
  layoutViewports();
  toast(splitMode === 'h' ? 'Split screen: top / bottom' : 'Split screen: side by side');
}

// Resolution: always full (up to 4K width); the view distance is what adapts to keep the frame rate up.
let maxPR = 1, pr = 1;
function resetResolution() {
  maxPR = Math.max(0.5, Math.min(devicePixelRatio || 1, GFX[gfx] ? GFX[gfx].pr : 2, CFG.maxRenderWidth / innerWidth));
  pr = maxPR;
  renderer.setPixelRatio(pr);
  renderer.setSize(innerWidth, innerHeight, false);
}
resetResolution();
addEventListener('resize', () => { resetResolution(); layoutViewports(); });

const toastEl = document.getElementById('toast');
let toastTimer = 0;
// On phones the keyboard hints mean nothing: name the on-screen buttons instead.
const touchText = msg => msg.replace(/ \(shop: B\)/g, ' (tap SHOP)').replace(/the shop \(B\)/g, 'the SHOP').replace(/press E \/ A/g, 'tap the yellow message').replace(/Press E \/ A/g, 'Tap the yellow message');
function toast(msg) {
  if (isTouch) msg = touchText(msg);
  toastEl.textContent = msg; toastEl.style.opacity = 1;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => { toastEl.style.opacity = 0; }, 2200);
}

window.Game = { creatures, quests, skills, signposts, sealed, trails: () => trails, conquered: () => conquered, world, net, players: remotePlayers, locals, BLOCKS, BID, CFG, renderer, scene, treasure, textures, exploreMap, daySky, farStructs, music, gates, viewAuto, roar: () => playRoar(), setSky: id => setSky(id), get inv() { return inv; }, break: () => breakBlock(locals[0]), use: () => useAction(locals[0]), mount: (i = 0) => toggleMount(locals[i]), addPlayer: () => addLocal(), home: () => goHome(locals[0]), get player() { return locals[0]; } };
function savedSpot() {
  try { const s = JSON.parse(localStorage.getItem('skyforge.wilds.pos.v1') || 'null'); if (s && s.seed === CFG.seed) return { pos: new THREE.Vector3(s.x, s.y, s.z), yaw: s.yaw }; } catch (e) { /* ignore */ }
  return null;
}
function savePos() { const p = locals[0]; if (p && p.ready) try { localStorage.setItem('skyforge.wilds.pos.v1', JSON.stringify({ seed: CFG.seed, x: p.pos.x, y: p.pos.y, z: p.pos.z, yaw: p.yaw })); } catch (e) { /* ignore */ } }
setInterval(savePos, 3000);
function goHome(p) {
  if (!p) return;
  const h = homeSpot();
  p.pos.copy(h.pos).add(new THREE.Vector3(p.slot * 1.5, 0, 0)); p.yaw = h.yaw; p.pitch = -0.3; p.vel.set(0, 0, 0);
  toast('Back on the summit');
}
// After a defeat: back in the White City plaza, by Thrain.
function goCity(p) {
  if (!p) return;
  p.pos.set(Math.cos(1.65) * 20 + p.slot * 1.5, CITY_H + 0.5, Math.sin(1.65) * 20); p.yaw = Math.PI; p.pitch = -0.1; p.vel.set(0, 0, 0);
  toast('Back in the White City');
}
// The pause screen's Skills button (press again to close: handy on a controller).
{
  const sb = document.getElementById('skillsBtn');
  if (sb) {
    for (const ev of ['click', 'touchend', 'mousedown', 'touchstart']) sb.addEventListener(ev, e => e.stopPropagation());
    const go = () => (skills.isOpen ? skills.close() : skills.open());
    sb.addEventListener('click', go); sb.addEventListener('touchend', e => { e.preventDefault(); go(); });
  }
}
// The pause screen's "Back to start" button (for touch and controllers; H on a keyboard does the same).
{
  const hb = document.getElementById('homeBtn');
  if (hb) {
    for (const ev of ['click', 'touchend', 'mousedown', 'touchstart']) hb.addEventListener(ev, e => e.stopPropagation());
    const go = () => { for (const p of locals) goHome(p); startPlaying(false); };
    hb.addEventListener('click', go);
    hb.addEventListener('touchend', e => { e.preventDefault(); go(); });
  }
}
// Full screen, always: entered on every Play / Resume (browsers only allow it on a tap or click). iPhones can't do
// it in Safari at all, so they get a hint to add the game to the Home Screen, where it opens full screen.
let fsChanging = 0;
function goFullscreen() {
  const el = document.documentElement, req = el.requestFullscreen || el.webkitRequestFullscreen;
  if (!req || document.fullscreenElement || document.webkitFullscreenElement) return;
  fsChanging = performance.now();
  try { const r = req.call(el, { navigationUI: 'hide' }); if (r && r.catch) r.catch(() => {}); } catch (e) { /* not allowed here */ }
}
const isIPhone = /iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'iPhone');
const standalone = navigator.standalone || matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches;
if (isIPhone && !standalone) document.querySelector('.card .iosfs').hidden = false;
document.addEventListener('fullscreenchange', () => { if (document.fullscreenElement && running && !isTouch && !document.pointerLockElement) requestLock(); });
// Set by the automatic view distance only; remembered so the next visit starts where this one settled.
// The graphics setting (pause screen) and the in-game frame-rate counter.
const hudFps = document.createElement('div');
hudFps.style.cssText = 'position:fixed;left:12px;top:52px;z-index:20;padding:2px 8px;border-radius:8px;background:rgba(0,0,0,.45);color:#fff;font:600 12px system-ui;pointer-events:none';
hudFps.hidden = !showFps; document.body.appendChild(hudFps);
function setGfx(v) {
  gfx = GFX[v] ? v : 'auto';
  try { localStorage.setItem('skyforge.wilds.gfx', gfx); } catch (e) { /* ignore */ }
  const g = GFX[gfx];
  if (g) { viewAuto.on = false; setView(g.view); LOD_RADIUS = g.lod; frameMs = 1000 / g.fps; }
  else { viewAuto.on = !params.get('view'); LOD_RADIUS = isTouch ? 2400 : 2800; frameMs = 1000 / 60; }
  resetResolution();
  toast(`Graphics: ${g ? g.name : 'Auto'} (background workers change next time you start)`);
}
{
  const sel = document.getElementById('gfxSel'), chk = document.getElementById('fpsChk'), row = sel && sel.closest('.setting');
  if (row) for (const ev of ['click', 'touchend', 'mousedown', 'touchstart']) row.addEventListener(ev, e => e.stopPropagation());
  if (sel) { sel.value = gfx; sel.addEventListener('change', () => setGfx(sel.value)); }
  if (chk) { chk.checked = showFps; chk.addEventListener('change', () => { showFps = chk.checked; hudFps.hidden = !showFps; try { localStorage.setItem('skyforge.wilds.fps', showFps ? '1' : '0'); } catch (e) { /* ignore */ } }); }
}
function setView(blocks) {
  CFG.viewBlocks = Math.max(10, Math.min(1024, blocks));
  try { localStorage.setItem('skyforge.view4', String(CFG.viewBlocks)); } catch (e) { /* ignore */ }
}

// ---------------------------------------------------------------------------
// Physics. Slabs are half-height, plants / torches / water can be walked through, unloaded chunks are solid.
// ---------------------------------------------------------------------------
function cellTop(id) { return T_SHAPE[id] === SHAPE.slab ? 0.5 : 1; }
function collidesAt(x, y, z) {
  const r = CFG.radius;
  const x0 = Math.floor(x - r), x1 = Math.floor(x + r - 1e-6);
  const y0 = Math.floor(y), y1 = Math.floor(y + CFG.height - 1e-6);
  const z0 = Math.floor(z - r), z1 = Math.floor(z + r - 1e-6);
  for (let ix = x0; ix <= x1; ix++) for (let iy = y0; iy <= y1; iy++) for (let iz = z0; iz <= z1; iz++) {
    const id = world.get(ix, iy, iz);
    if (id < 0) return true;
    if (!id || !T_SOLID[id]) continue;
    if (iy + cellTop(id) > y + 1e-6) return true;
  }
  return false;
}
// Highest solid top under the player's footprint that is at most `yhi` (and above ylo - 1): where to land.
function groundTop(x, z, ylo, yhi) {
  const r = CFG.radius;
  let best = -Infinity;
  for (let ix = Math.floor(x - r); ix <= Math.floor(x + r - 1e-6); ix++) for (let iz = Math.floor(z - r); iz <= Math.floor(z + r - 1e-6); iz++)
    for (let iy = Math.floor(ylo) - 1; iy <= Math.floor(yhi); iy++) {
      const id = world.get(ix, iy, iz);
      if (id < 0 || (id && T_SOLID[id])) { const t = iy + (id < 0 ? 1 : cellTop(id)); if (t <= yhi + 1e-4 && t > best) best = t; }
    }
  return best;
}
function moveAxis(p, axis, d) {
  const pos = p.pos, old = pos[axis];
  pos[axis] += d;
  if (!collidesAt(pos.x, pos.y, pos.z)) return false;
  const r = CFG.radius;
  if (axis === 'y') {
    if (d < 0) { const t = groundTop(pos.x, pos.z, pos.y, old); pos.y = Number.isFinite(t) ? t : old; }
    else pos.y = Math.floor(pos.y + CFG.height) - CFG.height - 1e-4;
  } else pos[axis] = d > 0 ? Math.floor(pos[axis] + r) - r - 1e-4 : Math.floor(pos[axis] - r) + 1 + r + 1e-4;
  if (collidesAt(pos.x, pos.y, pos.z)) pos[axis] = old;
  return true;
}
// Walk up stairs, slabs and single blocks without jumping (the camera glides up after you: see stepEase).
function tryStep(p, axis, d) {
  if (!p.onGround) return false;
  const pos = p.pos, ox = pos.x, oy = pos.y, oz = pos.z;
  pos.y = oy + CFG.stepUp; pos[axis] += d;
  if (!collidesAt(pos.x, pos.y, pos.z)) {
    const t = groundTop(pos.x, pos.z, oy, oy + CFG.stepUp);
    if (Number.isFinite(t) && t > oy + 1e-3) {
      pos.y = t;
      // Not onto a ledge with a drop just past it (a parapet on a tower roof, the rim of a sky castle): that takes
      // a real jump. Stairs, steps and raised floors carry on, so they're fine.
      const r = CFG.radius, ahead = { x: pos.x, z: pos.z };
      ahead[axis] = d > 0 ? Math.floor(pos[axis] + r) + 1.5 : Math.floor(pos[axis] - r) - 0.5; // the middle of the block past the step
      const ledge = !collidesAt(ahead.x, t, ahead.z) && !Number.isFinite(groundTop(ahead.x, ahead.z, t - 2, t + 0.01));
      if (!ledge && !collidesAt(pos.x, pos.y, pos.z)) return true;
    }
  }
  pos.x = ox; pos.y = oy; pos.z = oz;
  return false;
}
const isWater = id => id > 0 && T_SHAPE[id] === SHAPE.liquid;

// ---------------------------------------------------------------------------
// Block targeting (voxel DDA raycast; water is looked through)
// ---------------------------------------------------------------------------
const dirV = new THREE.Vector3();
function raycast(cam, reach = CFG.reach) {
  cam.getWorldDirection(dirV);
  const o = cam.position;
  let x = Math.floor(o.x), y = Math.floor(o.y), z = Math.floor(o.z);
  const dx = dirV.x, dy = dirV.y, dz = dirV.z;
  const sx = Math.sign(dx), sy = Math.sign(dy), sz = Math.sign(dz);
  const tdx = dx ? Math.abs(1 / dx) : Infinity, tdy = dy ? Math.abs(1 / dy) : Infinity, tdz = dz ? Math.abs(1 / dz) : Infinity;
  let tx = dx ? (sx > 0 ? x + 1 - o.x : o.x - x) * tdx : Infinity;
  let ty = dy ? (sy > 0 ? y + 1 - o.y : o.y - y) * tdy : Infinity;
  let tz = dz ? (sz > 0 ? z + 1 - o.z : o.z - z) * tdz : Infinity;
  let n = [0, 0, 0], t = 0;
  while (t <= reach) {
    const id = world.get(x, y, z);
    if (id < 0) return null;
    if (id && !isWater(id)) return { x, y, z, n, id, dist: t };
    if (tx < ty && tx < tz) { x += sx; t = tx; tx += tdx; n = [-sx, 0, 0]; }
    else if (ty < tz) { y += sy; t = ty; ty += tdy; n = [0, -sy, 0]; }
    else { z += sz; t = tz; tz += tdz; n = [0, 0, -sz]; }
  }
  return null;
}
let noticeT = 0;
function notice(msg) { const now = performance.now(); if (now - noticeT < 900) return; noticeT = now; toast(msg); }
// Click: a sword blow when a foe is near. (There's no building or digging; the only block a click meets is the sealed door.)
function breakBlock(p) {
  if (attack(p)) return;
  if (p.target && !quests.unlocked && sealedSet.has(`${p.target.x},${p.target.y},${p.target.z}`)) notice('The great door is sealed. Bring Thrain every relic first.');
}
// Torches: hold one (select it on the hotbar) and it lights up around you. Each burns for TORCH_TIME seconds,
// then the next one lights, until you run out. The badge by your coins shows the time left and how many you have.
let torchSaveT = 0;
function updateTorch(dt, time) {
  const p = locals[0], u = chunkUniforms.heldLight.value;
  const n = inv.count(BID.Torch);
  const lit = p && running && p.selected === BID.Torch && n > 0;
  if (lit) {
    inv.torchT -= dt;
    if (inv.torchT <= 0) {
      inv.take(BID.Torch); inv.torchT = TORCH_TIME; refreshHotbars();
      const left = inv.count(BID.Torch);
      toast(left ? `A torch burned out: ${left} left` : 'Your last torch burned out');
    }
    torchSaveT -= dt; if (torchSaveT <= 0) { torchSaveT = 5; inv.save(); }
    const flick = 0.9 + 0.06 * Math.sin(time * 11.3) + 0.04 * Math.sin(time * 23.7);
    u.set(p.pos.x, p.pos.y + 1.4, p.pos.z, flick);
  } else if (p && inv.has('lantern') && (p.skyU ?? 1) < 0.45) {
    // The Everlasting Lantern: underground it glows around you like a torch that never burns out.
    u.set(p.pos.x, p.pos.y + 1.5, p.pos.z, 0.82 + 0.02 * Math.sin(time * 2.1));
  } else u.w = 0;
  for (const q of locals) {
    const el = q.hud.torch, show = n > 0;
    el.hidden = !show; if (!show) continue;
    const k = Math.max(0, Math.min(1, inv.torchT / TORCH_TIME));
    el.style.setProperty('--k', (k * 360).toFixed(1) + 'deg');
    el.style.setProperty('--c', lit && q === p ? '#ffb347' : 'rgba(255,179,71,0.45)');
    const s = Math.ceil(inv.torchT);
    el.lastChild.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')} ×${n}`;
  }
}
// Treasure chests: look at one and press E / A / right click.
const CHEST_IDS = new Set(BLOCKS.filter(b => b.chest || (b.variantOf && blockById(b.variantOf).chest)).map(b => b.id));
const targetIsChest = p => p.target && CHEST_IDS.has(p.target.id) && p.target.dist < 6;
function openChest(p) {
  const { x, y, z } = p.target;
  const t = treasure.chestAt(x, y, z);
  if (treasure.isOpened(x, y, z)) {
    toast('This chest is empty: you already took its treasure'); return;
  }
  let got = treasure.open(x, y, z);
  if (got < 0 || !t) { toast('An empty chest'); return; }
  { const bonus = Math.round(got * skills.f('treasure')); if (bonus > 0) { treasure.purse += bonus; treasure.save(); got += bonus; } skills.add('treasure', 6); }
  rumble(p, 0.8, 0.8, 300);
  // Prizes: coins. Big hoards also hold a few torches.
  const blocks = t.tier >= 4 ? [[BID.Torch, t.tier === 5 ? 4 : t.tier === 6 ? 3 : 2]] : [];
  giveBlocks(blocks);
  const what = t.tier === 6 ? 'Supply crate' : t.tier >= 5 ? 'THE CASTLE HOARD' : t.tier >= 4 ? 'LEGENDARY TREASURE' : t.tier >= 3 ? 'A great treasure' : t.tier >= 2 ? 'Treasure' : 'A small treasure';
  const bl = blocks.slice(0, 3).map(([id, n]) => `${n} ${blockById(id).name}${n > 1 && id === BID.Torch ? 'es' : ''}`).join(', ') + (blocks.length > 3 ? ` +${blocks.length - 3} more` : '');
  toast(`${what}! ${got ? `+${got.toLocaleString()} coins` : ''}${got && bl ? ' · ' : ''}${bl}`);
  exploreMap.markers.push({ x: x + 0.5, z: z + 0.5, icon: '✦' });
}
// Mounts: the horse. F / X (RIDE on phones) gets on and off. It has a seat behind the rider: in split screen, the second player presses the
// same button next to a mounted friend to hop on the back (and again, or jump, to hop off).
const MOUNTS = ['horse'];
const MOUNT_NAME = { horse: 'Horse' };
const MOUNT_HELP = { horse: 'gallop and leap 2 blocks' };
function setMount(p, m) {
  if (p.passenger && !m) { leaveSeat(p.passenger); }
  p.mount = m;
  if (m) p.zip = null;
}
function toggleMount(p) {
  if (p.ride) { leaveSeat(p); return; }
  // A mounted friend nearby with a free seat: hop on the back.
  if (!p.mount) for (const q of locals) if (q !== p && q.mount && !q.passenger && !q.ride && q.pos.distanceTo(p.pos) < 4.5) { takeSeat(p, q); return; }
  const owned = ['horse'].filter(m => inv.has(m)); // (no flying mounts in the Wilds)
  if (!owned.length) { notice('No horse yet: Thrain will give you one along the way'); return; }
  const i = p.mount ? owned.indexOf(p.mount) : -1;
  const next = i + 1 < owned.length ? owned[i + 1] : null;
  setMount(p, next);
  toast(next ? `${MOUNT_NAME[next]}: ${MOUNT_HELP[next]} · F / X: ${i + 2 < owned.length ? MOUNT_NAME[owned[i + 2]] : 'get off'}` : 'You get off');
}
function takeSeat(p, q) { p.ride = q; q.passenger = p; p.camera.layers.disable(AVATAR_LAYER + q.slot); /* the rider in front doesn't block the view */ setMount(p, null); p.vel.set(0, 0, 0); toast(`P${p.slot + 1} hops on the back of the ${MOUNT_NAME[q.mount].toLowerCase()}`); }
function leaveSeat(p) {
  const q = p.ride; if (!q) return;
  q.passenger = null; p.ride = null; p.camera.layers.enable(AVATAR_LAYER + q.slot);
  // Step off to the side, somewhere free.
  for (const [dx, dz] of [[1.2, 0], [-1.2, 0], [0, 1.2], [0, -1.2], [0, 0]]) { const x = q.pos.x + dx, z = q.pos.z + dz; if (!collidesAt(x, q.pos.y, z)) { p.pos.set(x, q.pos.y, z); break; } }
  p.vel.set(0, 0, 0);
}
// How high the eyes sit on each mount.
const MOUNT_EYE = { horse: 0.85 };
const mountOf = p => (p.ride ? p.ride.mount : p.mount);
// Meshes.
function mountMesh(p, kind) {
  p.meshes = p.meshes || {};
  if (p.meshes[kind]) return p.meshes[kind];
  const g = new THREE.Group();
  const box = (w, h, d, color, x, y, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshLambertMaterial({ color })); m.position.set(x, y, z); g.add(m); return m; };
  if (kind === 'horse') {
    const coat = 0x6b4226, dark = 0x2b1a10;
    box(0.8, 0.75, 1.9, coat, 0, 1.0, 0.1);                 // body
    box(0.42, 0.75, 0.45, coat, 0, 1.45, -0.85).rotation.x = -0.5; // neck
    box(0.36, 0.38, 0.75, coat, 0, 1.78, -1.22);             // head
    box(0.3, 0.26, 0.2, 0x3a2416, 0, 1.68, -1.6);            // muzzle
    box(0.12, 0.7, 0.55, dark, 0, 1.6, -0.82).rotation.x = -0.5; // mane
    box(0.16, 0.7, 0.16, dark, 0, 0.95, 1.12).rotation.x = 0.35; // tail
    box(0.72, 0.12, 0.7, 0x7a1f1f, 0, 1.42, 0.25);           // saddle blanket
    g.userData.legs = [[-0.26, -0.62], [0.26, -0.62], [-0.26, 0.78], [0.26, 0.78]].map(([x, z]) => {
      const leg = new THREE.Group(); leg.position.set(x, 0.75, z);
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.75, 0.2), new THREE.MeshLambertMaterial({ color: coat })); m.position.y = -0.37; leg.add(m);
      const hoof = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.12, 0.22), new THREE.MeshLambertMaterial({ color: dark })); hoof.position.y = -0.72; leg.add(hoof);
      g.add(leg); return leg;
    });
  }
  scene.add(g); p.meshes[kind] = g; return g;
}
function updateMounts(dt) {
  for (const p of locals) {
    for (const kind of MOUNTS) {
      const on = p.mount === kind;
      if (!on && !(p.meshes && p.meshes[kind])) continue;
      const g = mountMesh(p, kind); g.visible = on;
      if (!on) continue;
      // The mount sits under the rider, a little forward so the friend's seat is on it too.
      const fx = -Math.sin(p.yaw) * 0.35, fz = -Math.cos(p.yaw) * 0.35;
      g.position.set(p.pos.x + fx, p.pos.y + -0.15, p.pos.z + fz);
      g.rotation.y = p.yaw;
      if (kind === 'horse') {
        const sp = Math.hypot(p.vel.x, p.vel.z); p.gait = (p.gait || 0) + dt * sp * 1.1;
        g.userData.legs.forEach((leg, i) => { leg.rotation.x = Math.sin(p.gait + (i === 0 || i === 3 ? 0 : Math.PI)) * Math.min(0.7, sp * 0.08); });
        g.position.y += Math.abs(Math.sin(p.gait)) * Math.min(0.12, sp * 0.01);
      }
    }
  }
}

// The creature's roar: once a night, somewhere out in the labyrinth, if you're down in the maze to hear it.
const roar = { buf: null, loading: false, done: false, at: 0 };
function playRoar() {
  if (!soundOn.roar) return;
  const ctx = audio.init(); if (!ctx) return;
  const go = () => {
    const src = ctx.createBufferSource(); src.buffer = roar.buf;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2600; // a little distance
    const g = ctx.createGain(); g.gain.value = 0.8;
    let out = g;
    if (ctx.createStereoPanner) { const pn = ctx.createStereoPanner(); pn.pan.value = Math.random() * 1.6 - 0.8; g.connect(pn); out = pn; }
    out.connect(audio.sfx);
    src.connect(lp); lp.connect(g); src.start();
  };
  if (roar.buf) { go(); return; }
  if (roar.loading) return;
  roar.loading = true;
  fetch('sounds/frankenroar.mp3').then(r => r.arrayBuffer()).then(b => ctx.decodeAudioData(b)).then(buf => { roar.buf = buf; roar.loading = false; go(); }).catch(() => { roar.loading = false; });
}
function updateRoar(dt) {
  const p = locals[0]; if (!p || !running) return;
  const night = daySky.night > 0.75;
  if (!night) { roar.done = false; roar.at = 0; return; }
  if (roar.done) return;
  if (!roar.at) roar.at = 20 + Math.random() * 70; // some time into the night
  roar.at -= dt;
  const inMaze = (p.skyU ?? 1) > 0.6 && p.pos.y < 90;
  if (roar.at <= 0 && inMaze) { roar.done = true; playRoar(); }
}

// ---------------------------------------------------------------------------
// Music: pick an album (or Auto, which fits where you are), set the volumes.
// ---------------------------------------------------------------------------
// ---------------------------------------------------------------------------
// Controls: remap keyboard keys and controller buttons (pause screen → Controls).
// ---------------------------------------------------------------------------
const bindsUI = { el: document.getElementById('binds'), open: false, tab: 'keys', wait: null, padStart: null };
function renderBinds() {
  const el = bindsUI.el, keys = bindsUI.tab === 'keys';
  el.querySelectorAll('.mmodes button[data-tab]').forEach(b => b.classList.toggle('on', b.dataset.tab === bindsUI.tab));
  const list = keys ? KEY_ACTIONS : PAD_ACTIONS;
  el.querySelector('.blist').innerHTML = list.map(([a, label]) => {
    const waiting = bindsUI.wait === a;
    const cur = keys ? keyLabel(boundKey(a)) : PAD_NAMES[padOf(a)];
    return `<span>${label}</span><button type="button" data-a="${a}" class="${waiting ? 'wait' : ''}">${waiting ? (keys ? 'Press a key…' : 'Press a button…') : cur}</button>`;
  }).join('');
}
function openBinds() { bindsUI.open = true; bindsUI.wait = null; bindsUI.el.hidden = false; document.body.classList.add('bindsopen'); renderBinds(); }
function closeBinds() { bindsUI.open = false; bindsUI.wait = null; bindsUI.el.hidden = true; document.body.classList.remove('bindsopen'); }
// While waiting for a controller button: the first button newly pressed on any controller.
function pollPadBind() {
  if (!bindsUI.wait || bindsUI.tab !== 'pad') return;
  const pads = navigator.getGamepads ? Array.from(navigator.getGamepads()).filter(Boolean) : [];
  const raw = pads.map(gp => gp.buttons.map(b => b.pressed || b.value > 0.5));
  if (!bindsUI.padStart) { bindsUI.padStart = raw; return; }
  for (let g = 0; g < raw.length; g++) for (let i = 0; i < raw[g].length; i++) {
    if (raw[g][i] && !(bindsUI.padStart[g] && bindsUI.padStart[g][i])) {
      setPad(bindsUI.wait, i); bindsUI.wait = null; bindsUI.padStart = null; renderBinds(); sfx('click');
      for (const gp of pads) padPrev.set(gp.index, padButtons(gp)); // don't let that press act in the menu
      return;
    }
  }
  bindsUI.padStart = raw.map((r, g) => r.map((v, i) => v && bindsUI.padStart[g] && bindsUI.padStart[g][i]));
}
{
  const el = bindsUI.el;
  for (const ev of ['click', 'touchend', 'mousedown', 'touchstart']) el.addEventListener(ev, e => e.stopPropagation());
  el.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.classList.contains('mclose')) { closeBinds(); return; }
    if (b.dataset.tab) { bindsUI.tab = b.dataset.tab; bindsUI.wait = null; }
    else if (b.classList.contains('breset')) { resetBinds(); bindsUI.wait = null; toast('Controls reset to the defaults'); }
    else if (b.dataset.a) { bindsUI.wait = bindsUI.wait === b.dataset.a ? null : b.dataset.a; bindsUI.padStart = null; }
    renderBinds();
  });
  const btn = document.getElementById('bindsBtn');
  for (const ev of ['click', 'touchend', 'mousedown', 'touchstart']) btn.addEventListener(ev, e => e.stopPropagation());
  btn.addEventListener('click', () => openBinds());
  btn.addEventListener('touchend', e => { e.preventDefault(); openBinds(); });
}
// Keyboard remapping: a remapped key is turned into the default key it stands for before the game sees it; while
// waiting for a new key in the Controls panel, the next key press is taken for that.
for (const type of ['keydown', 'keyup']) addEventListener(type, e => {
  if (e.__remapped) return;
  if (bindsUI.open) {
    e.stopImmediatePropagation();
    if (type === 'keydown' && bindsUI.wait && bindsUI.tab === 'keys') {
      e.preventDefault();
      if (e.code !== 'Escape') { setKey(bindsUI.wait, e.code); sfx('click'); }
      bindsUI.wait = null; renderBinds();
    } else if (type === 'keydown' && e.code === 'Escape') closeBinds();
    return;
  }
  if (e.target && /INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) return;
  const m = mapCode(e.code);
  if (m === e.code) return;
  e.stopImmediatePropagation(); e.preventDefault();
  if (m) { const ev = new KeyboardEvent(type, { code: m, key: e.key, repeat: e.repeat, bubbles: true }); ev.__remapped = true; window.dispatchEvent(ev); }
}, true);
const musicUI = { el: document.getElementById('music'), open: false, unlock: false };
function renderMusic() {
  const el = musicUI.el, playing = music.mode === 'off' ? null : music.playing;
  const now = music.mode === 'off' ? 'Music is off' : playing ? `Now playing: ${TRACKS.find(t => t.id === playing).title} · ${TRACKS.find(t => t.id === playing).mood}` : music.mode === 'auto' ? 'Auto: the next piece begins soon' : 'Starting soon';
  el.querySelector('.mnow').textContent = now;
  el.querySelectorAll('.mmodes button[data-mode]').forEach(b => b.classList.toggle('on', b.dataset.mode === music.mode));
  el.querySelector('.mgrid').innerHTML = TRACKS.map(t => `<button type="button" class="malb${music.mode === 'track' && music.trackId === t.id ? ' on' : ''}${playing === t.id ? ' playing' : ''}" data-id="${t.id}">
    <img src="${music.coverOf(t.id)}" alt=""><span class="mt">${t.title}</span><span class="mm">${t.mood}</span><span class="eq">♪ playing</span></button>`).join('');
}
function openMusic() {
  if (musicUI.open) { closeMusic(); return; }
  music.start();
  musicUI.open = true; musicUI.el.hidden = false; document.body.classList.add('musicopen');
  if (document.pointerLockElement) { musicUI.unlock = true; paletteUnlock = true; document.exitPointerLock(); }
  renderMusic();
}
function closeMusic() {
  musicUI.open = false; musicUI.el.hidden = true; document.body.classList.remove('musicopen');
  if (musicUI.unlock) { musicUI.unlock = false; paletteUnlock = false; relocking = true; requestLock(); }
}
{
  const el = musicUI.el;
  for (const ev of ['click', 'touchend', 'mousedown', 'touchstart']) el.addEventListener(ev, e => e.stopPropagation());
  el.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    music.start();
    if (b.classList.contains('mclose')) { closeMusic(); return; }
    if (b.classList.contains('mnext')) music.next();
    else if (b.dataset.mode) music.choose(b.dataset.mode);
    else if (b.dataset.id) music.choose('track', b.dataset.id);
    sfx('click');
    renderMusic();
  });
  const vm = el.querySelector('#volMusic'), vs = el.querySelector('#volSfx');
  vm.value = Math.round(audio.vMusic * 100); vs.value = Math.round(audio.vSfx * 100);
  vm.addEventListener('input', () => { audio.setVolumes(vm.value / 100); music.save(); });
  vs.addEventListener('input', () => { audio.setVolumes(undefined, vs.value / 100); music.save(); sfx('coin'); });
  // The pause menu's sound switches (music on = Auto, off = silent; the Albums button picks a particular one).
  const sw = { swMusic: () => music.mode !== 'off', swSfx: () => soundOn.sfx, swAmb: () => soundOn.ambience, swRoar: () => soundOn.roar };
  const sync = () => { for (const [id, get] of Object.entries(sw)) { const el = document.getElementById(id); if (el) el.checked = get(); } };
  window.__syncSound = sync; sync();
  for (const id of Object.keys(sw)) {
    const el = document.getElementById(id); if (!el) continue;
    for (const ev of ['click', 'touchend', 'mousedown', 'touchstart']) el.parentNode.addEventListener(ev, e => e.stopPropagation());
    el.addEventListener('change', () => {
      if (id === 'swMusic') music.choose(el.checked ? 'auto' : 'off');
      else { setSoundOn({ swSfx: 'sfx', swAmb: 'ambience', swRoar: 'roar' }[id], el.checked); if (el.checked) sfx('click'); }
      sync();
    });
  }
  const btn = document.getElementById('musicBtn');
  for (const ev of ['click', 'touchend', 'mousedown', 'touchstart']) btn.addEventListener(ev, e => e.stopPropagation());
  btn.addEventListener('click', () => openMusic());
  btn.addEventListener('touchend', e => { e.preventDefault(); openMusic(); });
}
let musicT = 0;
function updateMusic(dt) {
  const p = locals[0]; if (!p) return;
  const u = Math.min(1, (p.skyU ?? 1) * 1.6), h = daySky.uniforms.sunDir.value.y;
  music.update({ under: u < 0.35, surface: u > 0.6 && p.pos.y < 110, high: p.pos.y > 110 && u > 0.6, night: daySky.night > 0.6, dusk: h > -0.08 && h < 0.16, day: daySky.day });
  musicT -= dt;
  if (musicUI.open && musicT <= 0) { musicT = 1; renderMusic(); }
}
const GEAR_ICON = { lantern: '🏮', boots: '👢', glider: '🪂', horse: '🐎' };
const gearIcons = () => [...inv.items].map(i => GEAR_ICON[i] || '').join(' ');

function useAction(p) {
  if (targetIsChest(p)) openChest(p);
}
addEventListener('pagehide', () => { clearTimeout(saveTimer); saveNow(); });

// ---------------------------------------------------------------------------
// Gamepads (Xbox layout / standard mapping)
//   Left stick move · Right stick look · A jump
//   RT break · LT use / place (hold to repeat) · LB/RB change favourite slot · Y block palette
//   Menu pause · View switch split layout (side by side / top-bottom)
// ---------------------------------------------------------------------------
const PAD = { A: 0, B: 1, X: 2, Y: 3, LB: 4, RB: 5, LT: 6, RT: 7, VIEW: 8, MENU: 9, LS: 10, RS: 11, UP: 12, DOWN: 13, LEFT: 14, RIGHT: 15 };
let padsNow = [];
const padPrev = new Map(); // per-gamepad previous button states (for press edges)
function padButtons(gp) { return mapPad(gp.buttons.map(b => b.pressed || b.value > 0.5)); } // in default button order (see binds.js)
function syncPads() {
  padsNow = navigator.getGamepads ? Array.from(navigator.getGamepads()) : [];
  const alive = i => padsNow[i] && padsNow[i].connected;
  for (let i = locals.length - 1; i >= 0; i--) {
    const p = locals[i];
    if (p.gamepadIndex !== null && !alive(p.gamepadIndex)) {
      if (p.slot > 0) { toast(`Player ${p.slot + 1} controller disconnected`); removeLocal(p); }
      else p.gamepadIndex = null;
    }
  }
  for (const gp of padsNow) {
    if (!gp || !gp.connected || locals.some(p => p.gamepadIndex === gp.index)) continue;
    const p = locals.find(q => q.gamepadIndex === null) || (locals.length < CFG.maxLocalPlayers ? addLocal() : null);
    if (!p) continue;
    p.gamepadIndex = gp.index;
    padPrev.set(gp.index, padButtons(gp)); // ignore the button press that woke the controller
    toast(`Controller connected: Player ${p.slot + 1}`);
    rumble(p, 0.3, 0.3, 120);
  }
}
function rumble(p, strong, weak, ms) {
  const gp = p.gamepadIndex !== null && padsNow[p.gamepadIndex];
  const va = gp && gp.vibrationActuator;
  if (va && va.playEffect) va.playEffect('dual-rumble', { startDelay: 0, duration: ms, weakMagnitude: weak, strongMagnitude: strong }).catch(() => {});
}
// Returns { now, pressed(i) } for a player's controller and advances its edge state.
function readPad(p) {
  const gp = p.gamepadIndex !== null ? padsNow[p.gamepadIndex] : null;
  if (!gp) return null;
  const now = padButtons(gp), prev = padPrev.get(gp.index) || [];
  padPrev.set(gp.index, now);
  return { gp, now, pressed: i => !!now[i] && !prev[i] };
}
function stick(x, y, dead) {
  const m = Math.hypot(x, y);
  if (m < dead) return [0, 0, 0];
  const s = Math.min(1, (m - dead) / (1 - dead));
  return [x / m * s, y / m * s, s];
}

// ---------------------------------------------------------------------------
// Keyboard / mouse / touch (player 1)
// ---------------------------------------------------------------------------
const keys = new Set();
let running = false;
const touchMove = { x: 0, y: 0 };
let touchJump = false;
let pointerLockFailed = false;

const overlay = document.getElementById('overlay');
// No pull-to-refresh or page dragging on phones (a swipe down used to reload the game): only menu lists scroll,
// and even they stop at their top and bottom, so the drag never carries on into the page.
let touchY = 0;
document.addEventListener('touchstart', e => { if (e.touches.length === 1) touchY = e.touches[0].clientY; }, { passive: true });
document.addEventListener('touchmove', e => {
  if (e.touches.length !== 1) { e.preventDefault(); return; } // no pinch-zooming the page either
  const dy = e.touches[0].clientY - touchY;
  let el = e.target instanceof Element ? e.target : null;
  while (el && el !== document.body) {
    const st = getComputedStyle(el);
    if (/(auto|scroll)/.test(st.overflowY) && el.scrollHeight > el.clientHeight + 1) {
      const atTop = el.scrollTop <= 0, atEnd = el.scrollTop + el.clientHeight >= el.scrollHeight - 1;
      if ((dy > 0 && atTop) || (dy < 0 && atEnd)) e.preventDefault();
      return;
    }
    el = el.parentElement;
  }
  e.preventDefault();
}, { passive: false });
const goText = document.getElementById('goText');
// Pointer lock: the mouse turns the view without holding a button. One request at a time (a second one while the
// first is under way fails, e.g. Play plus going full screen), and a failure only means drag-to-look for good after
// several in a row with no success ever (a sandboxed frame that never allows it).
let lockPending = 0, lockFails = 0, lockEver = false;
function requestLock() {
  if (isTouch || pointerLockFailed || !canvas.requestPointerLock || document.pointerLockElement === canvas) return;
  if (lockPending && performance.now() - lockPending < 1500) return;
  lockPending = performance.now();
  try { const r = canvas.requestPointerLock(); if (r && r.catch) r.catch(() => {}); } catch (e) { lockPending = 0; }
}
// In full screen, Esc comes to the game (it opens the menu) rather than leaving full screen (Chrome, Edge).
function keyboardLock(on) {
  const kb = navigator.keyboard; if (!kb || !kb.lock) return;
  try { if (on) { const r = kb.lock(['Escape']); if (r && r.catch) r.catch(() => {}); } else kb.unlock(); } catch (e) { /* not allowed */ }
}
function startPlaying(withMouse) {
  music.start(); // a tap or click: browsers let sound start now
  overlay.classList.add('hidden');
  running = true;
  for (const gp of padsNow) if (gp) padPrev.set(gp.index, padButtons(gp)); // the press that started play doesn't also act in it
  goFullscreen();
  keyboardLock(true);
  if (withMouse) requestLock();
}
function pause() {
  running = false;
  overlay.classList.remove('hidden');
  goText.textContent = isTouch ? '▶ Resume' : '▶ Resume · A';
  if (document.pointerLockElement) document.exitPointerLock();
  keyboardLock(false); // (on the pause screen Esc leaves full screen as usual)
}
goText.textContent = isTouch ? '▶ Play' : '▶ Play · A';
// Desktop: a click anywhere on the pause screen plays (except on its controls). Phones: only the Play button does,
// so you can scroll and change settings without being thrown into the game.
overlay.addEventListener('click', e => { if (e.target.closest('details, summary, select, input, label, button:not(#goText)')) return; if (isTouch && !e.target.closest('#goText')) return; startPlaying(true); });
overlay.addEventListener('touchend', e => { if (!e.target.closest('#goText')) return; e.preventDefault(); startPlaying(false); });
document.addEventListener('pointerlockchange', () => { lockPending = 0; if (document.pointerLockElement) { relocking = false; lockEver = true; lockFails = 0; } if (!document.pointerLockElement && running && !isTouch && !paletteUnlock && performance.now() - fsChanging > 1500) pause(); });
document.addEventListener('pointerlockerror', () => { lockPending = 0; if (relocking) { relocking = false; return; } if (++lockFails >= 3 && !lockEver) pointerLockFailed = true; }); // e.g. sandboxed iframe: use drag-to-look

function look(p, dx, dy, sens) {
  p.yaw -= dx * sens;
  p.pitch = Math.max(-1.55, Math.min(1.55, p.pitch - dy * sens));
}

addEventListener('keydown', e => {
  if (e.code === 'Tab' || e.code === 'Space') e.preventDefault();
  keys.add(e.code);
  if (!running || !locals[0]) return;
  if (skills.isOpen) { if (['Escape', 'KeyK', 'KeyE', 'Enter'].includes(e.code)) skills.close(); return; }
  if (e.code === 'KeyK' && !e.repeat) { skills.open(); return; }
  if (quests.dlg.open) { if (e.repeat) return; if (e.code === 'KeyE' || e.code === 'Enter') quests.primary(); else if (e.code === 'Escape') quests.close(); return; }
  if (musicUI.open) { if (e.code === 'Escape' || e.code === 'KeyN') closeMusic(); return; }
  if (e.code === 'KeyN') { openMusic(); return; }
  if (exploreMap.isFull) {
    exploreMap.lastPad = false;
    if (e.code === 'KeyM') closeMap(0);
    else if (e.code === 'Tab') closeMap(1);
    else if (e.code === 'Escape') closeMap(1);
    else if (e.code === 'KeyC' || e.code === 'Space') exploreMap.view.follow = true;
    else if (e.code === 'KeyU') exploreMap.view.under = !exploreMap.view.under;
    else if (e.code === 'Enter' || e.code === 'KeyE' || e.code === 'NumpadEnter') exploreMap.placeAtCrosshair();
    else if (e.code === 'Equal' || e.code === 'NumpadAdd') exploreMap.zoom(1.4);
    else if (e.code === 'Minus' || e.code === 'NumpadSubtract') exploreMap.zoom(1 / 1.4);
    return;
  }
  if (e.code === 'Escape') { pause(); return; } // (the menu)
  if (e.code === 'Tab') { exploreMap.mode = exploreMap.mode ? 0 : 1; exploreMap.close(exploreMap.mode); return; } // mini map on / off
  if (e.code === 'KeyV') toggleSplit();
  if (e.code === 'KeyF') toggleMount(locals[0]);
  if (e.code === 'KeyR' && !e.repeat) dodge(locals[0]);
  if (e.code === 'KeyM') toggleMap();
  if (e.code === 'KeyH') goHome(locals[0]);
  if (e.code === 'F3') { e.preventDefault(); document.body.classList.toggle('debug'); }
  if (e.code === 'KeyE') { const n = quests.nearNpc(locals[0]); if (n) quests.talk(n, locals[0]); else useAction(locals[0]); }
  if (/^Digit[1-9]$/.test(e.code)) selectSlot(locals[0], Number(e.code.slice(5)) - 1);
});
addEventListener('keyup', e => keys.delete(e.code));
addEventListener('blur', () => keys.clear());

let dragging = false, dragMoved = 0, lastX = 0, lastY = 0;
canvas.addEventListener('contextmenu', e => e.preventDefault());
canvas.addEventListener('mousedown', e => {
  if (!running || isTouch) return;
  const p = locals[0];
  if (document.pointerLockElement === canvas) { if (e.button === 0) breakBlock(p); if (e.button === 2) p.blockMouse = true; return; }
  if (!pointerLockFailed) { requestLock(); return; }
  // Fallback (no pointer lock): drag to look, click to act
  dragging = true; dragMoved = 0; lastX = e.clientX; lastY = e.clientY;
  if (e.button === 2) p.blockMouse = true;
});
addEventListener('mouseup', e => { if (e.button === 2 && locals[0]) locals[0].blockMouse = false; if (dragging && e.button === 0 && dragMoved < 6) breakBlock(locals[0]); dragging = false; });
addEventListener('mousemove', e => {
  if (!running) return;
  if (document.pointerLockElement === canvas) look(locals[0], e.movementX, e.movementY, 0.0022);
  else if (dragging) { const dx = e.clientX - lastX, dy = e.clientY - lastY; dragMoved += Math.abs(dx) + Math.abs(dy); lastX = e.clientX; lastY = e.clientY; look(locals[0], dx, dy, 0.005); }
});
addEventListener('wheel', e => { if (running) cycleBlock(locals[0], e.deltaY > 0 ? 1 : -1); }, { passive: true });

// Touch: a fixed D-pad in the bottom-left moves (slide for diagonals); dragging anywhere else looks.
const dpad = document.getElementById('dpad');
let dpadId = null;
function dpadSet(t) {
  const r = dpad.getBoundingClientRect();
  const dx = t.clientX - (r.left + r.width / 2), dy = t.clientY - (r.top + r.height / 2);
  let x = 0, y = 0;
  if (Math.hypot(dx, dy) > r.width * 0.12) {
    const a = Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) * (Math.PI / 4); // 8 directions
    x = Math.round(Math.cos(a) * 100) / 100; y = Math.round(Math.sin(a) * 100) / 100;
  }
  touchMove.x = x; touchMove.y = y;
  dpad.classList.toggle('u', y < 0); dpad.classList.toggle('d', y > 0);
  dpad.classList.toggle('l', x < 0); dpad.classList.toggle('r', x > 0);
}
function dpadClear() { dpadId = null; touchMove.x = touchMove.y = 0; dpad.classList.remove('u', 'd', 'l', 'r'); }
dpad.addEventListener('touchstart', e => {
  e.preventDefault(); e.stopPropagation();
  const t = e.changedTouches[0]; dpadId = t.identifier; dpadSet(t);
}, { passive: false });
dpad.addEventListener('touchmove', e => {
  e.preventDefault();
  for (const t of e.changedTouches) if (t.identifier === dpadId) dpadSet(t);
}, { passive: false });
const dpadEnd = e => { for (const t of e.changedTouches) if (t.identifier === dpadId) dpadClear(); };
dpad.addEventListener('touchend', dpadEnd);
dpad.addEventListener('touchcancel', dpadEnd);

const touches = new Map();
canvas.addEventListener('touchstart', e => {
  e.preventDefault();
  for (const t of e.changedTouches) touches.set(t.identifier, { x: t.clientX, y: t.clientY });
}, { passive: false });
canvas.addEventListener('touchmove', e => {
  e.preventDefault();
  for (const t of e.changedTouches) {
    const s = touches.get(t.identifier); if (!s) continue;
    look(locals[0], t.clientX - s.x, t.clientY - s.y, 0.0055); s.x = t.clientX; s.y = t.clientY;
  }
}, { passive: false });
function endTouch(e) { for (const t of e.changedTouches) touches.delete(t.identifier); }
canvas.addEventListener('touchend', endTouch);
canvas.addEventListener('touchcancel', endTouch);
function bindBtn(id, down, up) {
  const el = document.getElementById(id);
  el.addEventListener('touchstart', e => { e.preventDefault(); e.stopPropagation(); down(); }, { passive: false });
  el.addEventListener('touchend', e => { e.preventDefault(); up && up(); }, { passive: false });
}
bindBtn('bJump', () => { touchJump = true; }, () => { touchJump = false; });
let touchSneak = false, touchBlock = false;
bindBtn('bDodge', () => dodge(locals[0]));
bindBtn('bBlock', () => { touchBlock = true; }, () => { touchBlock = false; });
bindBtn('bSneak', () => { touchSneak = !touchSneak; toast(touchSneak ? 'Sneaking' : 'Not sneaking'); });
bindBtn('bBreak', () => breakBlock(locals[0]));
bindBtn('bMenu', () => pause());
bindBtn('bRide', () => toggleMount(locals[0]));
setInterval(() => document.body.classList.toggle('hasride', MOUNTS.some(m => inv.has(m))), 1000);

// ---------------------------------------------------------------------------
// Per-player update
// ---------------------------------------------------------------------------
const fwd = new THREE.Vector3(), right = new THREE.Vector3(), wish = new THREE.Vector3();

function updatePlayer(p, dt) {
  let mx = 0, mz = 0, jump = false, down = false;
  if (p.slot === 0) {
    if (keys.has('KeyW') || keys.has('ArrowUp')) mz += 1;
    if (keys.has('KeyS') || keys.has('ArrowDown')) mz -= 1;
    if (keys.has('KeyD')) mx += 1;
    if (keys.has('KeyA')) mx -= 1;
    mx += touchMove.x; mz -= touchMove.y;
    jump = keys.has('Space') || touchJump;
    down = keys.has('KeyC') || keys.has('ControlLeft') || keys.has('ShiftLeft');
    p.sneakHeld = down; // (on the ground, the same keys sneak)
  }

  p.placeCd -= dt; p.breakCd -= dt;
  const pad = readPad(p);
  if (p.slot === 0 && skills.isOpen) {
    mx = 0; mz = 0; jump = false;
    if (pad) { const { pressed } = pad; if (pressed(PAD.B) || pressed(PAD.A) || pressed(PAD.Y)) skills.close(); }
  } else if (quests.dlg.open) {
    mx = 0; mz = 0; jump = false;
    if (pad) { const { pressed } = pad; if (pressed(PAD.A)) quests.primary(); else if (pressed(PAD.B)) quests.close(); }
  } else if (p.slot === 0 && exploreMap.isFull) {
    // Full-screen map open: the player stands still; the controller moves and zooms the map.
    mx = 0; mz = 0; jump = false;
    if (pad) {
      const { gp, now, pressed } = pad, ax = gp.axes;
      const [lx, ly, lm] = stick(ax[0] || 0, ax[1] || 0, 0.15);
      const [rx, ry] = stick(ax[2] || 0, ax[3] || 0, 0.2);
      const sc = exploreMap.view.scale;
      if (lm || rx || ry) { exploreMap.pan((lx + rx) * 420 * dt / sc, (ly + ry) * 420 * dt / sc); exploreMap.lastPad = true; }
      const trig = i => { const b = gp.buttons[padIndex(i)]; return b ? b.value || (now[i] ? 1 : 0) : 0; };
      const z = trig(PAD.RT) - trig(PAD.LT);
      if (Math.abs(z) > 0.05) { exploreMap.zoom(Math.pow(3, z * dt)); exploreMap.lastPad = true; }
      if (pressed(PAD.LB)) exploreMap.zoom(1 / 1.5);
      if (pressed(PAD.RB)) exploreMap.zoom(1.5);
      if (pressed(PAD.Y)) exploreMap.view.follow = true;
      if (pressed(PAD.A)) { exploreMap.lastPad = true; exploreMap.placeAtCrosshair(); }
      if (pressed(PAD.X)) exploreMap.view.under = !exploreMap.view.under;
      if (pressed(PAD.B)) { exploreMap.lastPad = true; closeMap(1); }
      if (pressed(PAD.MENU)) pause();
    }
  } else if (pad) {
    const { gp, now, pressed } = pad, ax = gp.axes;
    const [lx, ly] = stick(ax[0] || 0, ax[1] || 0, 0.15);
    mx += lx; mz -= ly;
    const [rx, ry, rm] = stick(ax[2] || 0, ax[3] || 0, 0.12);
    if (rm > 0) {
      const curve = Math.pow(rm, 1.8) / rm; // fine aim near the centre, fast turns at the edge
      p.yaw -= rx * curve * CFG.padYawSpeed * dt;
      p.pitch = Math.max(-1.55, Math.min(1.55, p.pitch - ry * curve * CFG.padPitchSpeed * dt));
    }
    { const n = quests.nearNpc(p); if (pressed(PAD.A) && n) { quests.talk(n, p); return; } }
    if (pressed(PAD.A) && targetIsChest(p)) { openChest(p); return; }
    if (pressed(PAD.Y) && p.slot === 0) { if (skills.isOpen) skills.close(); else skills.open(); return; } // Y: skills
    if (pressed(PAD.X)) toggleMount(p);
    jump = jump || now[PAD.A];
    if (pressed(PAD.LS)) { p.sneakToggle = !p.sneakToggle; toast(p.sneakToggle ? 'Sneaking' : 'Not sneaking'); }
    // B: the full map, zoomed in on you (swimming: hold B to sink instead).
    if (p.swimming) down = down || now[PAD.B];
    else if (pressed(PAD.B) && p.slot === 0) { if (foesNear(p)) dodge(p); else { openFullMap(p); return; } }
    if (pressed(PAD.LB)) cycleBlock(p, -1);
    if (pressed(PAD.RB)) cycleBlock(p, 1);
    // RT attacks, LT blocks. Hold RT to keep swinging.
    p.blockPad = !!now[PAD.LT]; // LT: hold to block
    if (now[PAD.RT]) { const first = pressed(PAD.RT); if (first || p.breakCd <= 0) { breakBlock(p); p.breakCd = first ? 0.32 : 0.16; } }
    if (pressed(PAD.VIEW)) toggleSplit();
    if (pressed(PAD.MENU)) pause();
  }
  // ← → turn (when no menu or map is open).
  if (p.slot === 0 && !exploreMap.isFull) {
    const turn = (keys.has('ArrowLeft') ? 1 : 0) - (keys.has('ArrowRight') ? 1 : 0);
    if (turn) p.yaw += turn * CFG.keyYawSpeed * dt;
  }
  const ml = Math.hypot(mx, mz); if (ml > 1) { mx /= ml; mz /= ml; }

  fwd.set(-Math.sin(p.yaw), 0, -Math.cos(p.yaw));
  right.set(Math.cos(p.yaw), 0, -Math.sin(p.yaw));
  const speed = CFG.walkSpeed;
  wish.copy(fwd).multiplyScalar(mz).addScaledVector(right, mx).multiplyScalar(speed);

  const v = p.vel;
  const fx = Math.floor(p.pos.x), fz = Math.floor(p.pos.z);
  const swim = isWater(world.get(fx, Math.floor(p.pos.y + 0.3), fz)) || isWater(world.get(fx, Math.floor(p.pos.y + 1.1), fz));
  const headWet = isWater(world.get(fx, Math.floor(p.pos.y + 1.5), fz));
  p.swimming = swim;
  // Until the ground under a player has streamed in, they wait in place.
  const waiting = world.get(fx, Math.floor(p.pos.y), fz) < 0 || world.get(fx, Math.floor(p.pos.y) - 1, fz) < 0;
  if (waiting) v.set(0, 0, 0);
  else if (p.ride) {
    // A passenger: sit behind the rider, look around freely; jump hops off.
    const q = p.ride;
    if (!locals.includes(q) || !q.mount) { leaveSeat(p); }
    else {
      p.pos.set(q.pos.x + Math.sin(q.yaw) * 0.85, q.pos.y + 0.02, q.pos.z + Math.cos(q.yaw) * 0.85);
      v.set(0, 0, 0); p.onGround = true; p.ready = true;
      if (jump && !p.prevJump) leaveSeat(p);
    }
    p.prevJump = jump;
  } else if (p.zip) {
    // Riding a zip line: hang under the rope and slide to the far anchor.
    const z = p.zip, len = z.a.distanceTo(z.b);
    z.t = Math.min(1, z.t + dt * 14 / Math.max(1, len));
    p.pos.lerpVectors(z.a, z.b, z.t); p.pos.y -= 2.1; v.set(0, 0, 0);
    if (z.t >= 1) { p.pos.copy(z.b); p.pos.y -= 0.2; p.zip = null; }
  } else {
    p.ready = true;
    const horse = p.mount === 'horse' && inv.has('horse');
    p.gliding = !swim && jump && !p.onGround && v.y < -1; // anyone can glide
    if (p.gliding) { wish.copy(fwd).multiplyScalar(9 * (1 + 0.3 * skills.f('acrobatics')) * (inv.has('cloak') ? 1.4 : 1)).addScaledVector(right, mx * 4); }
    const k = 1 - Math.exp(-dt * (p.onGround ? 16 : swim ? 7 : p.gliding ? 1.5 : 5));
    let sp = swim ? (horse ? 1 : 0.65) : horse ? 2.3 : 1;
    // Skills: sneaking (slow, hard to notice), and faster swimming, riding, running and climbing as they grow.
    p.sneaking = !swim && !horse && p.onGround && !!(p.sneakHeld || p.padSneak || p.sneakToggle || (p.slot === 0 && touchSneak));
    if (swim) sp *= 1 + 0.8 * skills.f('swimming');
    else if (horse) sp *= 1 + 0.3 * skills.f('riding');
    else sp *= (1 + 0.3 * skills.f('athletics')) * ((p.stepEase || 0) > 0.05 ? 1 + 0.35 * skills.f('mountaineering') : 1) * (p.sneaking ? 0.45 : 1) * (p.blocking ? 0.55 : 1);
    p.wishX = wish.x; p.wishZ = wish.z;
    if (p.dodgeT > 0) { v.x = p.dodgeV.x; v.z = p.dodgeV.z; } else { v.x += (wish.x * sp - v.x) * k; v.z += (wish.z * sp - v.z) * k; }
    if (swim) {
      // Water: sink slowly, hold jump to swim up; at the edge, jump climbs out.
      v.y = Math.max(-3, v.y - CFG.gravity * 0.22 * dt);
      if (jump) v.y = Math.min(4.2, v.y + 28 * dt);
      if (jump && !headWet && p.hitWall) v.y = CFG.jumpVelocity;
    } else {
      v.y = Math.max(-60, v.y - CFG.gravity * dt);
      if (jump && p.onGround) { v.y = (inv.has('boots') || horse ? 11.6 : CFG.jumpVelocity) * (horse ? 1 + 0.12 * skills.f('riding') : 1 + 0.22 * skills.f('acrobatics')); p.onGround = false; if (!horse) skills.add('acrobatics', 1); }
      if (p.gliding) v.y = Math.max(v.y, -2.4 * (1 - 0.45 * skills.f('acrobatics')) * (inv.has('cloak') ? 0.6 : 1));
    }
    // Collide in small substeps so fast movement never tunnels through blocks.
    const steps = Math.max(1, Math.ceil(Math.max(Math.abs(v.x), Math.abs(v.y), Math.abs(v.z)) * dt / 0.2));
    const sdt = dt / steps;
    let grounded = p.onGround;
    p.onGround = false; p.hitWall = false;
    for (let i = 0; i < steps; i++) {
      for (const ax of ['x', 'z']) {
        const d = v[ax] * sdt;
        if (!d) continue;
        const ox = p.pos.x, oy = p.pos.y, oz = p.pos.z;
        if (moveAxis(p, ax, d)) {
          p.pos.set(ox, oy, oz);
          if (tryStep({ onGround: grounded, pos: p.pos }, ax, d)) { p.stepEase = Math.min(1.2, (p.stepEase || 0) + p.pos.y - oy); continue; }
          moveAxis(p, ax, d); v[ax] = 0; p.hitWall = true;
        }
      }
      const dy = v.y * sdt;
      if (moveAxis(p, 'y', dy)) { if (dy < 0) { p.onGround = true; grounded = true; } v.y = 0; }
    }
    if (!p.onGround && v.y <= 0 && collidesAt(p.pos.x, p.pos.y - 0.02, p.pos.z)) p.onGround = true;
    // Skills that grow by moving: riding, swimming, running, climbing, gliding and landing from heights.
    { const lp = p.lastPos || (p.lastPos = p.pos.clone()), dh = Math.hypot(p.pos.x - lp.x, p.pos.z - lp.z), dyy = p.pos.y - lp.y;
      if (dh < 20 && Math.abs(dyy) < 20) { // (not a teleport)
        if (horse) skills.add('riding', dh * 0.06);
        else if (swim) { if (dh > 0.01) skills.add('swimming', dt * 0.8); }
        else if (p.onGround) { skills.add('athletics', dh * 0.08); if (dyy > 0) skills.add('mountaineering', dyy * 0.6); }
        if (p.gliding) skills.add('acrobatics', dt * 0.6);
        if (!p.onGround && !swim) p.fallTop = Math.max(p.fallTop ?? p.pos.y, p.pos.y);
        else { if (p.fallTop !== undefined && p.fallTop - p.pos.y > 3) skills.add('acrobatics', (p.fallTop - p.pos.y) * 0.3); p.fallTop = undefined; }
      } else p.fallTop = undefined;
      lp.copy(p.pos); }
  }

  // Camera: head bob on the ground.
  const hs = Math.hypot(v.x, v.z);
  if (p.onGround && hs > 0.5) p.bob += dt * Math.min(hs, 16) * 0.9; else p.bob *= 0.9;
  const bobY = p.onGround ? Math.sin(p.bob * 2) * 0.04 * Math.min(1, hs / 10) : 0;
  const cam = p.camera;
  p.stepEase = (p.stepEase || 0) * Math.exp(-dt * 14); // a step up lifts the view smoothly, not in one jerk
  cam.position.set(p.pos.x, p.pos.y + CFG.eyeHeight + bobY - p.stepEase + (MOUNT_EYE[mountOf(p)] || 0), p.pos.z);
  cam.rotation.set(p.pitch, p.yaw, 0);
  p.fovBoost *= Math.exp(-dt * 6);

  // Avatar (what the other players see)
  p.avatar.group.position.copy(p.pos);
  p.avatar.group.rotation.y = p.yaw;
  p.avatar.head.rotation.x = p.pitch * 0.8;

  // Target block highlight
  p.target = raycast(cam);
  showUseHint(p);
  const t = p.target, hl = p.highlight;
  if (t) {
    hl.visible = true;
    if (t.y < 0) { hl.scale.set(1, 0.02, 1); hl.position.set(t.x + 0.5, 0.01, t.z + 0.5); }
    else { hl.scale.set(1, 1, 1); hl.position.set(t.x + 0.5, t.y + 0.5, t.z + 0.5); }
  } else hl.visible = false;

  p.netT += dt;
  if (p.netT > 0.1) { p.netT = 0; net.onLocalPlayer({ x: p.pos.x, y: p.pos.y, z: p.pos.z, yaw: p.yaw, pitch: p.pitch }, p.slot); }
}

// Keep the camera's horizontal field of view about the same whatever shape its screen region is.
function fitCamera(p) {
  const aspect = p.vp.w / p.vp.h;
  const hHalf = Math.tan(THREE.MathUtils.degToRad(CFG.horizontalFov / 2));
  const vfov = Math.min(75, THREE.MathUtils.radToDeg(2 * Math.atan(hHalf / aspect)));
  p.camera.fov = vfov * (1 + 0.12 * p.fovBoost);
  p.camera.aspect = aspect;
  p.camera.updateProjectionMatrix();
}

// Menus with a controller (the pause screen, Music and Controls): the left stick or D-pad moves a gold outline
// between buttons, sliders, boxes and lists; A presses, left / right moves a slider or changes a choice, the right
// stick scrolls, B goes back, Menu plays. Physical buttons are used here, whatever the game's remapping.
const padNav = { el: null, sig: '', back: null, shown: false, dir: '', hold: 0, prev: new Map() };
function navRoot() { return running ? null : bindsUI.open ? bindsUI.el : musicUI.open ? musicUI.el : overlay.querySelector('.card'); }
function navItems(root) {
  return [...root.querySelectorAll('button, input, select, summary')].filter(e => !e.disabled && e.getClientRects().length && e.offsetParent !== null);
}
const navSig = e => e.id || e.dataset.a || e.dataset.id || e.dataset.mode || e.dataset.tab || e.className || e.textContent;
function navShow(el) {
  for (const o of document.querySelectorAll('.padfocus')) if (o !== el) o.classList.remove('padfocus');
  padNav.el = el; padNav.sig = el ? navSig(el) : '';
  if (el) { el.classList.add('padfocus'); el.scrollIntoView({ block: 'nearest' }); }
}
function navHide() { for (const o of document.querySelectorAll('.padfocus')) o.classList.remove('padfocus'); padNav.shown = false; }
// Where the outline starts: back on the button that opened a panel, else Play, else what's selected, else the top.
function navDefault(root, items) {
  const back = padNav.back && root === overlay.querySelector('.card') ? document.getElementById(padNav.back) : null;
  if (back) padNav.back = null;
  return back || (root.contains(goText) ? goText : null) || items.find(e => e.classList.contains('on') && e.dataset.id) || items.find(e => e.classList.contains('on')) || items[0];
}
// Up / down goes to the nearest row in that direction, then the closest control in it; left / right stays in the row.
function navMove(items, dir) {
  const c = padNav.el.getBoundingClientRect(), cx = c.left + c.width / 2, cy = c.top + c.height / 2;
  const cand = [];
  for (const e of items) {
    if (e === padNav.el) continue;
    const r = e.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
    const along = dir === 'r' ? r.left - c.right + c.width / 2 - 1 : dir === 'l' ? c.left - r.right + c.width / 2 - 1 : dir === 'd' ? y - cy : cy - y;
    if (along < 6) continue;
    if ((dir === 'l' || dir === 'r') && !(r.top < c.bottom - 2 && r.bottom > c.top + 2)) continue; // same row only
    cand.push({ e, along, across: dir === 'l' || dir === 'r' ? Math.abs(y - cy) : Math.abs(x - cx) });
  }
  if (!cand.length) return;
  const near = Math.min(...cand.map(k => k.along));
  const row = cand.filter(k => k.along <= near + 14);
  row.sort((p, q) => p.across - q.across || p.along - q.along);
  navShow(row[0].e); sfx('tap');
}
// Left / right on a slider or a dropdown changes it instead of moving.
function navAdjust(el, dir) {
  if (el.tagName === 'INPUT' && el.type === 'range') {
    const min = +el.min || 0, max = +el.max || 100, st = Math.max(+el.step || 1, (max - min) / 20);
    el.value = Math.min(max, Math.max(min, +el.value + (dir === 'r' ? st : -st)));
  } else if (el.tagName === 'SELECT') {
    el.selectedIndex = (el.selectedIndex + (dir === 'r' ? 1 : -1) + el.options.length) % el.options.length;
  } else return false;
  el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true }));
  sfx('tap'); return true;
}
function navPress(el) {
  if (el === goText) { startPlaying(false); return; }
  if (el.id === 'musicBtn' || el.id === 'bindsBtn') padNav.back = el.id;
  if (el.tagName === 'SELECT') { navAdjust(el, 'r'); return; }
  if (el.tagName === 'INPUT' && el.type === 'range') return;
  el.click();
}
function navBack() {
  if (bindsUI.open) { if (bindsUI.wait) { bindsUI.wait = null; renderBinds(); } else closeBinds(); }
  else if (musicUI.open) closeMusic();
  else return;
  sfx('click');
}
function updatePadNav(dt) {
  const root = navRoot();
  const pads = padsNow.filter(Boolean);
  if (!root) { for (const gp of pads) padNav.prev.set(gp.index, gp.buttons.map(b => b.pressed)); navHide(); return; }
  const waitingPad = bindsUI.open && bindsUI.wait && bindsUI.tab === 'pad';
  let dir = '', a = false, b = false, menu = false, scroll = 0;
  for (const gp of pads) {
    const now = gp.buttons.map(x => x.pressed || x.value > 0.5), prev = padNav.prev.get(gp.index) || now;
    padNav.prev.set(gp.index, now);
    const hit = i => now[i] && !prev[i];
    a = a || hit(0); b = b || hit(1); menu = menu || hit(9);
    const ax = gp.axes[0] || 0, ay = gp.axes[1] || 0;
    if (now[12] || ay < -0.55) dir = 'u'; else if (now[13] || ay > 0.55) dir = 'd';
    else if (now[14] || ax < -0.55) dir = 'l'; else if (now[15] || ax > 0.55) dir = 'r';
    const ry = gp.axes[3] || 0; if (Math.abs(ry) > 0.25) scroll += ry;
  }
  if (waitingPad) { padNav.dir = dir; return; } // the next button press is being taken for the binding
  // Keep the outline on the same control when a panel redraws itself.
  const items = navItems(root);
  if (padNav.el && !root.contains(padNav.el)) padNav.el = items.find(e => navSig(e) === padNav.sig) || null;
  // The pause screen itself: Start or B plays on at once, and so does A until you've moved to a button.
  if (!bindsUI.open && !musicUI.open && (menu || b || (a && !padNav.shown))) { navHide(); startPlaying(false); return; }
  const used = a || b || menu || dir || scroll;
  if (used && !padNav.shown) {
    padNav.shown = true;
    navShow(padNav.el && items.includes(padNav.el) ? padNav.el : navDefault(root, items));
    padNav.dir = dir; return; // the first touch just shows where you are
  }
  if (!padNav.shown) return;
  if (!padNav.el || !items.includes(padNav.el)) navShow(navDefault(root, items));
  else padNav.el.classList.add('padfocus');
  if (scroll) root.scrollTop += scroll * 900 * dt;
  // Held directions repeat: once, then after a short wait, then steadily.
  if (!dir) { padNav.dir = ''; padNav.hold = 0; }
  else if (dir !== padNav.dir) { padNav.dir = dir; padNav.hold = 0.38; }
  else { padNav.hold -= dt; if (padNav.hold > 0) dir = ''; else padNav.hold = 0.11; }
  if (dir && padNav.el) { if (!((dir === 'l' || dir === 'r') && navAdjust(padNav.el, dir))) navMove(items, dir); }
  if (a && padNav.el) navPress(padNav.el);
  else if (b) navBack();
  else if (menu) { if (bindsUI.open) closeBinds(); else if (musicUI.open) closeMusic(); else startPlaying(false); }
}
// The outline goes away when the mouse or a finger takes over (browsers send still 'moves' after scrolling: ignored).
addEventListener('mousemove', e => { if (padNav.shown && Math.abs(e.movementX) + Math.abs(e.movementY) > 3) navHide(); }, { passive: true });
addEventListener('touchstart', () => { if (padNav.shown) navHide(); }, { passive: true });

// ---------------------------------------------------------------------------
// Main loop
// ---------------------------------------------------------------------------
const info = document.getElementById('info');
const perfFps = document.getElementById('perfFps'), perfLoad = document.getElementById('perfLoad');
let last = performance.now(), fpsT = 0, fpsN = 0, fps = 0, hudT = 0, ringFor = 0;
const clearKeep = new THREE.Color();
const UNDER_FOG = new THREE.Color(0x07060a), tmpFog = new THREE.Color(), tmpFog2 = new THREE.Color();
// The deep: in the tunnels and caverns far below, light glows in the colours of the place (crystal blue and white,
// amethyst purple, mushroom teal and green, or all of them), the air shimmers with motes, and in a cavern the
// view opens right across it.
const DEEP_COL = [new THREE.Color(0.55, 0.8, 1.0), new THREE.Color(0.78, 0.56, 1.0), new THREE.Color(0.42, 1.0, 0.72), new THREE.Color(0.55, 0.88, 1.0), new THREE.Color(1.0, 0.5, 0.85), new THREE.Color(0.45, 1.0, 0.55)];
const motes = new Motes(scene), deepCol = new THREE.Color(), deepFog = new THREE.Color();
const deepState = { cave: 0, cavern: 0, col: new THREE.Color(0.55, 0.88, 1.0), t: 0, plan: null };
function updateDeep(p, dt) {
  const rx = Math.floor(p.pos.x / RS), rz = Math.floor(p.pos.z / RS);
  deepState.t -= dt;
  if (deepState.t <= 0 || !deepState.plan || deepState.plan.rx !== rx || deepState.plan.rz !== rz) { deepState.t = 0.5; deepState.plan = regionPlan(rx, rz, CFG.seed); }
  const plan = deepState.plan, d = deepInfo(plan), y = p.pos.y;
  const inCavern = !!d && y < d.ceil + 2 && Math.hypot((p.pos.x - d.cx) / CAV_RX, (p.pos.z - d.cz) / CAV_RZ) < 1.05;
  const want = inCavern ? 1 : y < 36 ? 0.7 : 0, k = 1 - Math.exp(-dt * 1.5);
  deepState.cave += (want - deepState.cave) * k;
  deepState.cavern += ((inCavern ? 1 : 0) - deepState.cavern) * k;
  if (want) deepState.col.lerp(DEEP_COL[biomeOf(plan)], k);
  motes.set(d && y < d.ceil + 2 && Math.hypot(p.pos.x - d.cx, p.pos.z - d.cz) < 160 ? { key: d.key, cx: d.cx, cz: d.cz, rx: CAV_RX - 6, rz: CAV_RZ - 6, floor: DEEP_FLOOR, top: d.ceil, biome: biomeOf(plan) } : null);
}

// Never more than 60 frames a second, even on faster screens: smooth enough, and kind to the fans.
let nextFrame = 0;
function frame(now) {
  if (now < nextFrame - 2) { requestAnimationFrame(frame); return; }
  nextFrame = Math.max(nextFrame + frameMs, now - frameMs);
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  syncPads();

  updatePadNav(dt); // menus (does nothing while playing, but keeps its button states fresh)
  if (running) {
    for (const p of locals) updatePlayer(p, dt);
    if (running) updateCombat(dt);
    checkArrival();
    updateTrails(dt);
    if (locals[0]) updateDeep(locals[0], dt);
  } else {
    // Menu: controllers move around it (see updatePadNav); keep the game's edge state fresh for when it resumes.
    if (bindsUI.open) pollPadBind();
    for (const gp of padsNow) if (gp) padPrev.set(gp.index, padButtons(gp));
    for (const p of locals) {
      p.yaw += dt * 0.05;
      p.camera.position.set(p.pos.x, p.pos.y + CFG.eyeHeight, p.pos.z);
      p.camera.rotation.set(p.pitch, p.yaw, 0);
      p.highlight.visible = false;
    }
  }
  remotePlayers.update(dt);

  // Stream the world around every player, finish edits, upload textures.
  world.update(locals.map(p => [p.pos.x, p.pos.z]), CFG.viewChunks);
  world.flushDirty();
  // The deep (caverns, their castles, the tunnel network) isn't drawn while everyone is up on the ground, apart
  // from right round you; it all comes back the moment you go below ground level.
  world.setDeepNear(locals.length && locals.every(p => p.pos.y > GROUND - 0.5) ? locals.map(p => [Math.floor(p.pos.x / 32), Math.floor(p.pos.z / 32)]) : null);
  textures.flush(now);
  const time = now / 1000;
  chunkUniforms.time.value = time;
  const got = treasure.update(dt, time, running ? locals.map(p => p.pos) : []);
  if (got) toast(`+${got} coin${got > 1 ? 's' : ''}`);
  for (const p of locals) if (p.ready) exploreMap.reveal(p.pos.x, p.pos.y, p.pos.z);
  if (locals[0]) exploreMap.scout(locals[0].pos.x, locals[0].pos.z);
  hudT -= dt;
  if (hudT <= 0) {
    hudT = 0.2;
    for (const p of locals) {
      p.hud.purse.textContent = treasure.purse.toLocaleString(); p.hud.purseInfo.textContent = `${treasure.opened.size} chest${treasure.opened.size === 1 ? '' : 's'}`;
      const gi = gearIcons(); if (p.hud.gear.textContent !== gi) p.hud.gear.textContent = gi;
      p.hud.root.classList.toggle('gliding', !!p.gliding);
    }
  }

  // Light and haze: from the living sky (sun, moon, time of day), or from the chosen photo sky.
  const L = SKY_LIGHT[skyKind] || SKY_LIGHT.day;
  const fogBase = tmpFog2;
  let minL = 0.04;
  if (skyKind === 'dynamic') {
    daySky.update(running ? dt : dt * 0.3, time);
    chunkUniforms.dayColor.value.copy(daySky.ambient);
    chunkUniforms.sunColor.value.copy(daySky.direct);
    chunkUniforms.sunDir.value.copy(daySky.lightDir);
    fogBase.copy(daySky.horizon);
    hemi.color.copy(daySky.ambient).multiplyScalar(1.6); hemi.groundColor.copy(daySky.ambient).multiplyScalar(0.5); hemi.intensity = 1;
    sun.color.copy(daySky.direct); sun.intensity = 2.2; sun.position.copy(daySky.lightDir);
    minL = 0.03 + 0.01 * daySky.day;
  } else {
    const DAY = { day: [1.05, 1.03, 1.0], sunset: [0.95, 0.74, 0.6], night: [0.3, 0.36, 0.6] }[skyKind] || [1, 1, 1];
    chunkUniforms.dayColor.value.setRGB(DAY[0], DAY[1], DAY[2]);
    chunkUniforms.sunColor.value.setRGB(0, 0, 0);
    fogBase.set(L.fog[0]);
    minL = skyKind === 'night' ? 0.025 : 0.04;
  }
  if (ringFor !== CFG.viewBlocks) {
    ringFor = CFG.viewBlocks;
    farGround.geometry.dispose();
    farGround.geometry = new THREE.RingGeometry(Math.max(6, CFG.viewBlocks - 6), 12000, 96, 1);
  }
  // How far the real chunks reach right now (while they stream in, the far copies fill the gap).
  const loadedR = Math.max(8, Math.min(CFG.viewBlocks, world.missR));
  lodT -= dt;
  if (lodT <= 0 && locals[0]) { lodT = 0.5; farStructs.update(locals[0].pos.x, locals[0].pos.z, LOD_RADIUS, loadedR, 6); }

  // Render each player's region: the far pass (sky, distant labyrinth and castles), then the world.
  renderer.setScissorTest(false);
  renderer.clear();
  renderer.setScissorTest(true);
  const H = innerHeight;
  for (const p of locals) {
    const { x, y, w, h } = p.vp;
    fitCamera(p);
    const cp = p.camera.position;
    const sky = (world.light(Math.floor(cp.x), Math.floor(cp.y), Math.floor(cp.z)) >> 4) / 15;
    p.skyU = p.skyU === undefined ? sky : p.skyU + (sky - p.skyU) * (1 - Math.exp(-dt * 2.5));
    const u = Math.min(1, p.skyU * 1.6);
    tmpFog.copy(fogBase);
    const cave = deepState.cave * (1 - u), cav = deepState.cavern * (1 - u);
    deepFog.copy(UNDER_FOG).lerp(deepCol.copy(deepState.col).multiplyScalar(0.09), cave);
    tmpFog.lerp(deepFog, 1 - u);
    chunkUniforms.fogColor.value.copy(tmpFog);
    chunkUniforms.glowColor.value.copy(chunkUniforms.torchColor.value).lerp(deepState.col, cave);
    chunkUniforms.caveFill.value.copy(deepState.col).multiplyScalar(0.08 + 0.2 * cav).multiplyScalar(cave);
    motes.update(time, cave);
    chunkUniforms.minLight.value = inv.has('lantern') && u < 0.6 ? 0.2 : minL;
    const surfaceFar = 60000;
    chunkUniforms.fogFar.value = (60 + 200 * cav) + (surfaceFar - 60 - 200 * cav) * u * u; // (a cavern: see right across it)
    chunkUniforms.fogNear.value = chunkUniforms.fogFar.value * (0.25 + 0.5 * u); // clear view almost to the edge
    farUniforms.center.value.set(p.pos.x, p.pos.z); farUniforms.inner.value = loadedR;
    lodUniforms.clipCenter.value.set(p.pos.x, p.pos.z); lodUniforms.clipInner.value = loadedR;
    chunkUniforms.clipCenter.value.set(p.pos.x, p.pos.z); chunkUniforms.clipOuter.value = loadedR; // real blocks stop at the view distance
    farRing.position.set(p.pos.x, G + 3, p.pos.z); farRing.scale.set(loadedR, 6, loadedR);
    if (p === locals[0]) farLand.update(p.pos.x, p.pos.z);
    scene.fog.color.copy(tmpFog); scene.fog.near = chunkUniforms.fogNear.value; scene.fog.far = chunkUniforms.fogFar.value;
    scene.backgroundIntensity = (bgIntensity ?? 1) * (0.15 + 0.85 * u);
    skyUniforms.intensity.value = bgIntensity * (0.15 + 0.85 * u); skyUniforms.horizon.value.copy(tmpFog);
    daySky.uniforms.brightness.value = 0.15 + 0.85 * u;
    skyDome.position.copy(p.camera.position); daySky.mesh.position.copy(p.camera.position);
    farGround.position.set(p.pos.x, G - 0.3, p.pos.z);
    renderer.setViewport(x, H - y - h, w, h);
    renderer.setScissor(x, H - y - h, w, h);
    p.camera.updateMatrixWorld();
    farCam.fov = p.camera.fov; farCam.aspect = p.camera.aspect; farCam.updateProjectionMatrix();
    farCam.position.copy(p.camera.position); farCam.quaternion.copy(p.camera.quaternion); farCam.updateMatrixWorld();
    farUniforms.uVP.value.multiplyMatrices(farCam.projectionMatrix, farCam.matrixWorldInverse);
    farUniforms.pixAngle.value = 2 * Math.tan(THREE.MathUtils.degToRad(farCam.fov / 2)) / Math.max(1, h * pr);
    if (u < 0.02 && cp.y < GROUND - 4) { // underground: no sky and no far labyrinth, just the dark
      renderer.getClearColor(clearKeep); const ca = renderer.getClearAlpha();
      renderer.setClearColor(tmpFog, 1); renderer.clear(); renderer.setClearColor(clearKeep, ca);
    } else renderer.render(scene, farCam);
    renderer.clearDepth();
    const bg = scene.background; scene.background = null; renderer.autoClear = false;
    renderer.render(scene, p.camera);
    renderer.autoClear = true; scene.background = bg;
  }
    if (exploreMap.isFull) panMap(dt);
  updateMusic(dt);
  updateMounts(dt);
  updateRoar(dt);
  if (running) gates.update(dt, locals, CFG.viewBlocks + 6);
  updateTorch(dt, now / 1000);
  exploreMap.draw(locals, { x: homeSpot().pos.x, z: homeSpot().pos.z - 13 });
  for (const p of locals) drawCompass(p);

  // Frame rate over real time (dt is capped, so it can't be used to count slow frames).
  fpsN++; if (!fpsT) fpsT = now;
  if (now - fpsT > 500) {
    fps = Math.round(fpsN * 1000 / (now - fpsT)); fpsN = 0; fpsT = now;
    // High quality graphics too much for this device? Off again after a few slow seconds of play.
    // Pause screen: a live frame rate, and whether everything in view has finished loading, so view settings can
    // be tried out and judged.
    if (showFps) hudFps.textContent = `${fps} fps`;
    if (!running) {
      perfFps.textContent = `${fps} fps`;
      perfFps.className = fps >= 50 ? 'good' : fps >= 30 ? 'ok' : 'bad';
      const building = world.pending.size, far = farStructs.pending;
      perfLoad.textContent = world.missR < CFG.viewBlocks || building ? `loading the world… (${building} chunks building)` : far ? `loading distant castles… (${far} to go)` : '✓ everything in view is loaded';
    }
    // Automatic view distance (the resolution is never lowered): as far as keeps a steady 60 fps.
    if (viewAuto.on && !document.hidden) {
      const loading = world.pending.size > 0 || world.missR < CFG.viewBlocks;
      const i = viewStep(), ni = stepAutoView(viewAuto.ctl, i, fps, loading, now);
      if (ni !== i) setView(VIEW_STEPS[ni]);
    }
    const lines = [`${fps} fps   ${Math.round(innerWidth * pr)}×${Math.round(innerHeight * pr)}`];
    for (const p of locals) lines.push(`P${p.slot + 1} WALK ${p.gamepadIndex !== null ? '🎮' : '⌨'}  x ${p.pos.x.toFixed(0)} y ${p.pos.y.toFixed(0)} z ${p.pos.z.toFixed(0)}`);
    const st = world.stats, n = Math.max(1, st.n);
    lines.push(`chunks ${world.cols.size} (+${world.pending.size})  gen ${(st.gen / n).toFixed(0)} light ${(st.light / n).toFixed(0)} mesh ${(st.mesh / n).toFixed(0)} ms   sky ${skyStatus}`);
    lines.push(`coins ${treasure.purse}  chests opened ${treasure.opened.size}  view ${CFG.viewBlocks}  far castles ${farStructs.count}  time ${(daySky.tod * 24).toFixed(1)}h`);
    info.textContent = lines.join('\n');
  }
  requestAnimationFrame(frame);
}

loadSaved();
setSky('dynamic', true); // photo skies are no longer offered
addLocal();
addEventListener('gamepadconnected', () => { if (!running) goText.textContent = '▶ Play · A'; });
requestAnimationFrame(frame);
