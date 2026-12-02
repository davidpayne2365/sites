// Skyforge Labyrinth — an endless overgrown stone labyrinth full of castles, dungeons, caves and tunnels, each
// hiding treasure chests full of coins. Streamed in chunks built by worker threads (js/gen, js/engine).
// Built so multiplayer (e.g. Firebase Realtime Database) can be plugged in later via `window.Game.net`.
import { coastPlan, coastNear } from './gen/coast.js';
import * as THREE from 'three';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { SKIES } from './skies.js';
import { BLOCKS, BID, blockById, REMAP, T_SOLID, T_SHAPE, SHAPE, texUrl } from './blocks.js';
import { World } from './engine/chunks.js';
import { BlockTextures } from './engine/textures.js';
import { Treasure } from './engine/treasure.js';
import { Dinos, SPECIES, buildDino, GROW } from './engine/dinos.js';
import { FarTrees } from './engine/fartrees.js';
import { Weather } from './engine/weather.js';
import { Townsfolk } from './engine/townsfolk.js';
import { Loot, makeItem } from './engine/loot.js';
import { ExploreMap } from './engine/map.js';
import { DaySky } from './engine/sky.js';
import { FarStructures } from './engine/lod.js';
import { Gates } from './engine/gates.js';
import { makeAutoView, stepAutoView } from './engine/autoview.js';
import { KEY_ACTIONS, PAD_ACTIONS, PAD_NAMES, keyOf as boundKey, padOf, setKey, setPad, resetBinds, mapCode, mapPad, padIndex, keyLabel } from './engine/binds.js';
import { Music, TRACKS, audio, sfx, soundOn, setSoundOn } from './engine/music.js';
import { Inventory } from './engine/inventory.js';
import { GROUND } from './gen/util.js';
import { spawnPoint, CITY_H, siteOf, mountSites, WATER, ISLE } from './gen/terrain.js';
import { RS } from './gen/maze.js';
import { FarLand } from './engine/farland.js';
import { Creatures } from './engine/creatures.js';
import { createOnline } from './engine/online.js';
import { ITEMS, ORE_DROPS, ORE_TIER, RECIPES, STATIONS, AGES } from './items.js';
import { Factory } from './engine/factory.js';
// Eggs: one item per species, hatched at a furnace (its warmth) into a dinosaur of your own.
for (const [i, sp] of SPECIES.entries()) if (!NO_DINOS) { ITEMS['egg_' + sp.id] = { name: `${sp.name} egg`, img: 'ours/items/egg' }; RECIPES.push({ at: 'furnace', hatch: i, needs: [{ item: 'egg_' + sp.id, n: 1 }] }); }
import { store, exportSave, importSave, applyPendingImport, backupLocal, restoreLocalIfLost, markNewGame, applyNewGame } from './engine/store.js';
import { Quests } from './quests.js';
import { Skills } from './skills.js';
import { Goals } from './goals.js';
import { Jets, JET, buildJet } from './engine/jet.js';
import { Boats, BOAT_KINDS, buildBoat } from './engine/boats.js';
import { Carts, CART_KINDS, buildCart } from './engine/carts.js';
import { Starship } from './engine/starship.js';
import { SURVIVAL, NO_DINOS, NO_FOLK, NO_SIGNS, NO_MAP, NO_MUSIC, JUST_BUILD } from './mode.js';
import { Signposts } from './signposts.js';
import { sealedGate } from './gen/mountain.js';

// ---------------------------------------------------------------------------
// Config
// ---------------------------------------------------------------------------
// A save file loaded from Settings goes in now, before anything below reads the old save.
if (await applyNewGame()) console.info('A new game');
if (await applyPendingImport()) console.info('Loaded the save file');
if (await restoreLocalIfLost()) console.info('Progress restored from the backup copy');
try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); } catch (e) { /* (asks the browser to keep this game's saves) */ }
setInterval(backupLocal, 60000); addEventListener('pagehide', backupLocal);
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
  low: { name: 'Low', view: 64, pr: 0.75, lod: 1800, fps: 30, workers: 2, trees: 700 },
  medium: { name: 'Medium', view: 128, pr: 1, lod: 2400, fps: 60, workers: 3, trees: 1100 },
  high: { name: 'High', view: 256, pr: 2, lod: 2800, fps: 60, workers: 4, trees: 1600 },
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
const FAR_LAYER = 12; // (layers 1-4 are the players' avatars)
skyDome.layers.set(FAR_LAYER);
const daySky = new DaySky(scene);
const music = new Music(); // the soundtrack (see the Music panel below)
if (NO_MUSIC) { music.mode = 'off'; music.start = () => {}; music.update = () => {}; music.choose = () => {}; } // (set aside: see mode.js)
daySky.mesh.layers.set(FAR_LAYER); daySky.mesh.visible = false;
const weather = new Weather(scene, daySky, FAR_LAYER); // rain, storms, lightning (see weather.js)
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
// Loot (see loot.js). The old fixed swords and armour become loot items, and quests still hand them out.
let gearRelock = false;
const loot = new Loot(scene, { toast: m => toast(m), sfx: k => sfx(k), summary: () => ({ hp: maxHp(), blade: skills.f('blade') }), closed: () => { if (gearRelock) { gearRelock = false; paletteUnlock = false; relocking = true; requestLock(); } } });
const LEGACY = { steel_sword: ['weapon', 1, 0.1, 'sword', 'Steel Sword'], runeblade: ['weapon', 2, 0.4, 'sword', 'the Runeblade'], dwarfaxe: ['weapon', 3, 0.8, 'axe', 'Dwarven War Axe'],
  chainmail: ['armour', 1, 0.2, 'chain', 'Chainmail'], plate: ['armour', 2, 0.5, 'plate', 'Plate Armour'], dwarfplate: ['armour', 3, 0.85, 'plate', 'Dwarven Plate'] };
function grantLegacy(k, quiet) { const L = LEGACY[k]; if (!L) return; inv.items.delete(k); inv.save(); loot.take(makeItem(...L), quiet); }
for (const k of Object.keys(LEGACY)) if (inv.items.has(k)) grantLegacy(k, true);
const randomSlot = () => (Math.random() < 0.45 ? 'weapon' : Math.random() < 0.6 ? 'armour' : 'charm');
// What each kind of place tends to hold: forges and halls weapons and armour, castles arms, groves and shrines charms...
const THEME_LOOT = { castle: [0.5, 0.4], ruins: [0.5, 0.4], forge: [0.75, 0.2], hall: [0.3, 0.6], deep: [0.4, 0.45], watchtower: [0.7, 0.2],
  grove: [0.15, 0.15], garden: [0.15, 0.15], shrine: [0.2, 0.2], statues: [0.2, 0.2], ruin: [0.3, 0.3], summit: [0.2, 0.2] };
function themedSlot(theme) { const w = THEME_LOOT[theme]; if (!w) return randomSlot(); const r = Math.random(); return r < w[0] ? 'weapon' : r < w[0] + w[1] ? 'armour' : 'charm'; }
const siteKind = (x, z) => { const s = siteOf(Math.floor(x / RS), Math.floor(z / RS), CFG.seed); return s && x > s.x0 - 30 && x < s.x1 + 30 && z > s.z0 - 30 && z < s.z1 + 30 ? s.c.kind : null; };
// Clearing a place of its guards: just a word that it's clear (the treasure is in the chests).
function campCleared(camp) {
  if (!camp.theme || camp.pack || camp.guard) return;
  toast(`${camp.name ? camp.name[0].toUpperCase() + camp.name.slice(1) : 'The place'} is clear`);
}
// Rarity: luck pushes it up (0 Common, 1 Rare, 2 Epic, 3 Legendary).
function rollRarity(luck = 0) { const r = Math.random() / (1 + luck); return r < 0.015 ? 3 : r < 0.07 ? 2 : r < 0.3 ? 1 : 0; }
const DROP = { goblin: 0.015, orc: 0.03, archer: 0.02, warg: 0.015 }; // (foes rarely carry anything: the treasure is in the castles' chests)
// The overhaul: everything you use is crafted from what you gather, so nothing drops equipment any more (the Gear screen is
// gone too). Set to false to bring loot back.
const NO_GEAR = true;
function lootDrop(c) {
  if (NO_GEAR) return;
  const luck = loot.stats().fx.luck || 0;
  if (c.K.boss) { const r = Math.random() / (1 + luck); loot.drop(makeItem(themedSlot(c.camp && c.camp.theme), c.kind === 'king' || r < 0.3 ? 3 : 2, c.t ?? 0), c.pos.x, c.pos.y, c.pos.z); return; }
  if (Math.random() > (DROP[c.kind] ?? 0.02) * (1 + luck) * (c.elite ? 6 : 1)) return;
  loot.drop(makeItem(themedSlot(c.camp && c.camp.theme), Math.max(c.elite ? 1 : 0, rollRarity(luck)), c.t ?? 0), c.pos.x, c.pos.y, c.pos.z);
}
const world = new World({
  scene, textures, materials: chunkMats, seed: CFG.seed,
  onColumn: c => { treasure.addColumn(c); exploreMap.onColumn(c); creatures.addGuards(c); },
  onUnload: c => { treasure.removeColumn(c); creatures.removeGuards(c); },
});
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
if (NO_MAP) exploreMap.canvas.style.display = 'none'; // (the map is set aside: see mode.js)
const coast = coastPlan(CFG.seed), coastMarks = coast ? [{ x: coast.ax, z: coast.az, icon: 'T', col: '#ffd27a' }, ...(coast.light ? [{ x: coast.light.x, z: coast.light.z, icon: 'L', col: '#ffd27a' }] : []), ...(coast.town ? [{ x: coast.town.x, z: coast.town.z, icon: 'H', col: '#ffd27a' }] : [])] : [];
exploreMap.extra = () => [...dinos.marks(), ...coastMarks]; // your parked dinosaurs, the way to the coast

// No distance fog on the surface, ever (underground still closes in and turns dark).
// One-time tidy-up: forget settings and saves from earlier versions that nothing reads any more (the old distance
// fog box, the photo sky picker, older view distance and hotbar saves, the old map store, the 2D prototype's world).
try {
  for (const k of ['skyforge.fog', 'skyforge.sky2', 'skyforge.view', 'skyforge.view2', 'skyforge.view3', 'skyforge.viewauto', 'skyforge.wilds.map.v1', 'skyforge2d.world.v1']) localStorage.removeItem(k);
  for (let i = localStorage.length - 1; i >= 0; i--) { const k = localStorage.key(i); if (k && k.startsWith('skyforge.wilds.hotbar.v1.')) localStorage.removeItem(k); }
} catch (e) { /* storage blocked */ }
// Shared uniforms for the far ground (the real landscape out to the horizon: see farland.js).
const FAR = { size: 2048, scale: 2, x0: 0, z0: 0, req: 0, cx: null, cz: null };
const farUniforms = { map: { value: null }, origin: { value: new THREE.Vector2() }, extent: { value: FAR.size * FAR.scale }, texel: { value: FAR.scale }, center: { value: new THREE.Vector2() },
  inner: { value: 300 }, G: { value: G }, uVP: { value: new THREE.Matrix4() }, pixAngle: { value: 0.002 },
  dayColor: chunkUniforms.dayColor, sunColor: chunkUniforms.sunColor, sunDir: chunkUniforms.sunDir, fogColor: chunkUniforms.fogColor, fogNear: chunkUniforms.fogNear, fogFar: chunkUniforms.fogFar, haze: chunkUniforms.haze, steps: { value: isTouch ? 56 : 96 } };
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
// Forests out to the horizon (blocky stand-ins beyond the real trees).
const farTrees = new FarTrees(scene, FAR_LAYER, farUniforms, CFG.seed);
// Every castle and floating castle out to the horizon, built for real and shrunk.
const gates = new Gates(scene, world, CFG.seed, k => sfx(k)); // wrought-iron gates into the clearings
const farStructs = new FarStructures({ scene, world, textures, materials: lodMats, seed: CFG.seed, layer: FAR_LAYER });

// --- Creatures, combat and quests (engine/creatures.js, quests.js) ---
let questRelock = false;
const quests = new Quests({ scene, seed: CFG.seed, inv, hooks: {
  toast: m => toast(m), sfx: k => sfx(k),
  reward: r => { if (r.startsWith('dino:')) giftDino(Number(r.slice(5))); else grantLegacy(r); },
  unlock: () => { gateT = 0; },
  dialogOpened: () => { if (document.pointerLockElement) { questRelock = true; paletteUnlock = true; document.exitPointerLock(); } },
  dialogClosed: () => { if (questRelock) { questRelock = false; paletteUnlock = false; relocking = true; requestLock(); } },
} });
const goals = new Goals({ inv, onDone: (g, next) => { sfx('big'); toast(next ? `Goal done: ${g.text}. Next: ${next.text}` : 'Every goal done: you reached the stars! Build, tame and explore as you like.'); } });
const jets = new Jets({ scene, solid: (x, y, z) => { const id = world.get(x, y, z); return id > 0 && !!T_SOLID[id]; } });
const isRail = (x, y, z) => { const id = world.get(x, y, z); return id === BID.Rail || id === BID['Rail EW']; };
const carts = new Carts({ scene, isRail });
// The starship: the launch's big countdown, the sky turning to space, and the ending.
const bigText = mkHudTop('left:50%;top:30%;transform:translateX(-50%);z-index:40;font:900 min(96px, 16vw) system-ui;white-space:nowrap;color:#fff;text-shadow:0 4px 16px #000;pointer-events:none');
const spaceEl = mkHudTop('inset:0;z-index:30;pointer-events:none;opacity:0;background:radial-gradient(circle at 30% 20%, #fff 1px, transparent 2px) 0 0/120px 90px, radial-gradient(circle at 70% 60%, #cfe 1px, transparent 2px) 0 0/170px 130px, #02030a');
const endEl = mkHudTop('inset:0;z-index:50;align-items:center;justify-content:center;background:rgba(2,3,10,.92);color:#fff;font:16px system-ui;text-align:center;overflow:auto;pointer-events:auto');
function mkHudTop(css) { const el = document.createElement('div'); el.style.cssText = 'position:fixed;' + css; el.hidden = true; document.body.appendChild(el); return el; }
const starship = new Starship({ scene, hooks: {
  countdown: n => { bigText.hidden = false; bigText.textContent = n; sfx('click'); },
  liftoff: () => { bigText.textContent = 'LIFT-OFF!'; sfx('big'); setTimeout(() => { bigText.hidden = true; }, 2000); },
  sky: f => { // (rising: the sky turns to night, stars and all; at the very end a fade to space)
    if (f > 0 && !starship.sky0) starship.sky0 = { tod: daySky.tod, mode: daySky.mode };
    const s0 = starship.sky0; if (s0) { daySky.mode = 'cycle'; const goal = s0.tod < 0.5 ? 0 : 1; daySky.tod = ((s0.tod + (goal - s0.tod) * f) % 1 + 1) % 1; }
    const o = Math.max(0, (f - 0.75) / 0.25); spaceEl.hidden = o <= 0; spaceEl.style.opacity = o;
  },
  done: () => showEnding(),
} });
function showEnding() {
  goals.did('launch');
  const s = goals.st, sum = o => Object.values(o || {}).reduce((a, b) => a + b, 0), mins = Math.round((s.time || 0) / 60);
  const line = (k, v) => `<div style="display:flex;justify-content:space-between;gap:24px;max-width:320px;margin:4px auto"><span>${k}</span><b>${v}</b></div>`;
  endEl.innerHTML = `<div style="padding:24px;max-width:520px">
    <div style="font:900 40px system-ui;color:#ffcf4a;margin-bottom:8px">You reached the stars!</div>
    <p>From bare hands and flint to a starship of your own. Your island grows small below, then the whole planet: blue sea, green land, white peaks.</p>
    ${line('Time played', mins >= 60 ? `${Math.floor(mins / 60)} h ${mins % 60} min` : `${mins} min`)}${line('Resources gathered', sum(s.got))}${line('Things crafted', sum(s.made))}${line('Blocks placed', sum(s.placed))}${line('Animals tamed', s.tamed || 0)}${line('Launches', starship.st.launches)}
    <p style="margin-top:18px;opacity:.8">Skyforge Wilds. Made with three.js. Textures from Poly Haven, ambientCG and Kenney (CC0) and Minetest Game (CC BY-SA 3.0). Thank you for playing!</p>
    <p style="opacity:.8">Your world, your factory and your animals are all still here. Build another starship any time.</p>
    <button type="button" id="endKeep" style="font:700 18px system-ui;padding:12px 28px;border-radius:12px;border:0;background:#ffcf4a;color:#222;margin-top:8px">Keep playing</button></div>`;
  endEl.hidden = false; endEl.style.display = 'flex'; spaceEl.hidden = true; sfx('big');
  if (starship.sky0) { daySky.mode = starship.sky0.mode; daySky.tod = starship.sky0.tod; starship.sky0 = null; }
  endEl.querySelector('#endKeep').onclick = () => { endEl.hidden = true; endEl.style.display = 'none'; const p = locals[0], [x, y, z] = starship.st.pad; p.pos.set(x + 6, y + 1, z + 0.5); p.vel.set(0, 0, 0); startPlaying(!isTouch); };
}
// At the pad: load parts, or (all built) press twice to launch.
function useStarship(p) {
  if (starship.stage() < 0) {
    if (performance.now() - (starship.armT || 0) < 4000) { starship.armT = 0; if (starship.start()) toast('Countdown started: watch it go!'); return; }
    starship.armT = performance.now(); toast('Ready for launch! Press again to launch the starship.'); sfx('click'); return;
  }
  const msg = starship.load(inv); refreshHotbars(); if (msg) toast(msg); sfx('click');
  if (starship.stage() < 0) goals.did('ship');
}
const boats = new Boats({ scene, solid: jets.solid, water: (x, y, z) => isWater(world.get(x, y, z)) });
// The playtest chest: in the White City plaza, just ahead of where you come back to. Opening it gives a kit for
// trying out what's new (the jet and so on). It refills. What it gives doesn't count for goals and unlocks no Age.
const PLAYTEST = { x: Math.cos(1.65) * 24, y: CITY_H, z: Math.sin(1.65) * 24, t: 0 };
{
  const g = new THREE.Group(), wood = new THREE.MeshLambertMaterial({ color: 0x8a5a2b }), gold = new THREE.MeshLambertMaterial({ color: 0xe8b830 });
  const body = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.8, 0.8), wood); body.position.y = 0.4; g.add(body);
  const band = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.12, 0.84), gold); band.position.y = 0.62; g.add(band);
  const cv = document.createElement('canvas'); cv.width = 256; cv.height = 64; const c = cv.getContext('2d');
  c.fillStyle = 'rgba(0,0,0,.6)'; c.fillRect(0, 0, 256, 64); c.font = '900 34px system-ui'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#ffcf4a'; c.fillText('PLAYTEST', 128, 34);
  const tag = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(cv), depthTest: false })); tag.scale.set(2, 0.5, 1); tag.position.y = 1.6; g.add(tag);
  g.position.set(PLAYTEST.x, PLAYTEST.y, PLAYTEST.z); scene.add(g);
}
exploreMap.markers.push({ x: PLAYTEST.x, z: PLAYTEST.z, icon: 'P' });
const nearPlaytest = p => Math.hypot(p.pos.x - PLAYTEST.x, p.pos.z - PLAYTEST.z) < 4 && Math.abs(p.pos.y - PLAYTEST.y) < 3;
function openPlaytest(p) {
  if (performance.now() - PLAYTEST.t < 3000) return; PLAYTEST.t = performance.now();
  const items = { jet: 1, raft: 1, sail_boat: 1, motor_boat: 1, mine_cart: 1, locomotive: 1, ...(NO_DINOS ? {} : { egg_pteranodon: 1, egg_trike: 1 }), hull_plate: 12, rocket_engine: 3, guidance: 1, life_support: 2, heat_shield: 4, rocket_fuel: 20, jet_fuel: 10, iron_pick: 1, iron_axe: 1, iron_shovel: 1, berries: 30, stone: 99, wood: 99, coal: 50, iron_ingot: 60, copper_ingot: 40, circuit: 20, copper_wire: 30, iron_gear: 20 };
  for (const [k, n] of Object.entries(items)) { inv.give(k, n); goals.gift(k, n); }
  const blocks = [['Wood Table Large', 1], ['Furnace', 1], ['Bookshelf', 1], ['Glass', 20], ['Rail', 99], ['Launch Pad', 1]];
  giveBlocks(blocks.map(([b, n]) => [BID[b], n])); for (const [b, n] of blocks) goals.gift(b, n);
  for (const k of ['jet', 'iron_pick', 'iron_axe']) toHotbar(k);
  refreshHotbars(); sfx('chest'); toast('Playtest kit: a jet, jet fuel, iron tools, berries, boats, carts and rails, eggs, a launch pad and starship parts, bars (just for testing: it does not count for goals or Ages).');
}
const skills = new Skills({ seed: CFG.seed, toast: m => toast(m), sfx: k => sfx(k) });
const signposts = new Signposts(scene, CFG.seed);
const maxHp = () => skills.maxHp() + (inv.has('heart') ? 50 : 0) + loot.stats().hp; // (the Heart of the Mountain: +50)
// The Skyforge's sealed door: unbreakable until every quest is done, then opened (and kept open in your saves).
const sealed = sealedGate(CFG.seed), sealedSet = new Set(sealed ? sealed.cells.map(c => c.join(',')) : []);
let gateT = 0;
let shakeT = 0, shakeA = 0; // (a little screen shake when you land a blow)
const creatures = new Creatures({ scene, world, seed: CFG.seed, hooks: {
  arrowHit: () => skills.add('marksman', 3), notice: p => (p.sneaking ? 0.55 - 0.35 * skills.f('stealth') : 1), sneakXp: (p, dt) => (p.remote ? 0 : skills.add('stealth', dt * 0.5)),
  egg: (p, sp) => { if (p.remote) return; inv.give('egg_' + SPECIES[sp].id); toast(`+1 ${SPECIES[sp].name} egg: hatch it at a furnace (Bag, Craft)`); sfx('chest'); },
  hurtPlayer: (p, dmg, from) => (p.remote ? online.hurtRemote(p, dmg, from) : p.isDino ? hurtParked(p.d, dmg) : p.isFolk ? townsfolk.hurt(p.f, dmg) : hurtPlayer(p, dmg, from)), heal: (p, f) => (p.remote ? 0 : healPlayer(p, f)), notice2: m => toast(m), juice: k => { shakeT = k === 'heavy' ? 0.22 : 0.1; shakeA = k === 'heavy' ? 7 : 3; }, bossDown: key => quests.bossDown(key), died: c => { lootDrop(c); online.foeDied(c); }, campCleared: camp => campCleared(camp), bossTargets: () => { const a = quests.targets(); for (const b of online.bossTargets()) if (!a.some(q => q.key === b.key)) a.push(b); return a; },
  busy: p => (p.remote ? p.busy : quests.dlg.open),
} });
// The people of the White City (see townsfolk.js): strollers, and travellers with carts on the roads. They can die.
const townsfolk = new Townsfolk({ scene, world, seed: CFG.seed, hooks: {
  sfx: k => sfx(k),
  died: f => {
    const p0 = locals[0], near = p0 && Math.hypot(f.pos.x - p0.pos.x, f.pos.z - p0.pos.z) < 150;
    if (near) toast(`${f.name} the ${f.role} was killed!`);
    if (f.travel && Math.random() < 0.15) loot.drop(makeItem(randomSlot(), rollRarity(), Math.max(0, Math.min(1, (Math.hypot(f.pos.x, f.pos.z) - 400) / 1200))), f.pos.x, f.pos.y, f.pos.z); // (the goods spill from the cart)
  },
} });
if (NO_FOLK) { for (const f of townsfolk.list) scene.remove(f.root); townsfolk.list = []; } // (the city's people are set aside: see mode.js)
// Your dinosaurs (see dinos.js): a new one waits in the plaza, by Thrain, with every third relic.
// Dinosaur jobs (what a parked one gathers): big plant-eaters wood, small ones berries and fibre, pterosaurs ore,
// swimmers sand and clay; hunters stand guard instead.
const HUNTERS = new Set(['raptor', 'spino', 'trex', 'compy', 'dilo', 'allo', 'smilodon', 'direwolf']);
const jobOf = sp => HUNTERS.has(sp.id) ? null : sp.fly ? ['coal', 'raw_copper', 'raw_iron', 'flint', 'coal'] : sp.swimmer ? ['sand', 'clay', 'sand'] : sp.s >= 2 ? ['wood', 'wood', 'stick'] : ['berries', 'fiber', 'berries', 'stick'];
const jobName = sp => HUNTERS.has(sp.id) ? 'stands guard' : sp.fly ? 'scouts for ore' : sp.swimmer ? 'dredges sand and clay' : sp.s >= 2 ? 'gathers wood' : 'gathers berries and fibre';
const dinos = new Dinos(scene, {
  job: jobOf,
  ground: (x, y, z) => { const g = jets.groundY(x, y + 1.5, z, 4); return isFinite(g) ? g : null; },
  grown: d => { toast(`${d.name} has grown up! You can ride it now.`); sfx('big'); },
  // A parked dinosaur bites the nearest foe in reach (returns which way it turned, or null).
  defend: (d, sp) => {
    let best = null, bd = sp.reach * (0.8 + 0.2 * sp.s) + 0.5;
    for (const c of creatures.list) { if (c.hp <= 0) continue; const dd = Math.hypot(c.pos.x - d.x, c.pos.z - d.z); if (dd < bd && Math.abs(c.pos.y - d.y) < 3) { bd = dd; best = c; } }
    if (!best) return null;
    const dx = best.pos.x - d.x, dz = best.pos.z - d.z, l = Math.hypot(dx, dz) || 1;
    creatures.hit(best, sp.bite * 0.8, dx / l * 3, dz / l * 3, 0, false); // (no stagger: a parked dino doesn't win every fight)
    return Math.atan2(-dx, -dz);
  },
});
if (NO_DINOS) { // (set aside: none show, ride or count; your own stay in the save for when they come back)
  dinos.update = () => {}; dinos.nearest = () => null; dinos.targets = () => []; dinos.marks = () => [];
  Object.defineProperty(dinos, 'list', { get: () => [] });
}
// Foes have found a parked dinosaur.
function hurtParked(d, dmg) {
  const sp = SPECIES[d.sp];
  if (dinos.hurt(d, dmg)) { toast(`${d.name} the ${sp.name} was killed while you were away. It's gone.`); sfx('break'); }
  else if (!d.warned || performance.now() - d.warned > 20000) { d.warned = performance.now(); toast(`${d.name} is under attack!`); }
}
function giftDino(k, quiet) {
  const a = 1.65 + 0.5 + (k % 6) * 0.22, r = 23.5; // (out on the open plaza, clear of the tower)
  const d = dinos.gift(k, Math.cos(a) * r, CITY_H, Math.sin(a) * r, Math.PI / 2 - a);
  if (!quiet) { toast(`${d.name} the ${SPECIES[d.sp].name} is yours! Walk up to it and press F / X / RIDE`); sfx('big'); }
}
{ // (relics brought back before dinosaurs were rewards still earn theirs)
  const st = quests.state, done = st.phase.startsWith('final') || st.phase === 'done' ? quests.steps.length : st.step;
  const owed = Math.floor(done / 3); let got = 0;
  while (dinos.s.gifted < owed) { giftDino(dinos.s.gifted, true); got++; }
  if (got) setTimeout(() => toast(got > 1 ? `Thrain has ${got} dinosaurs waiting for you in the plaza` : 'Thrain has a dinosaur waiting for you in the plaza'), 5000);
}
const mkHud = css => { const d = document.createElement('div'); d.style.cssText = 'position:fixed;z-index:20;pointer-events:none;' + css; document.body.appendChild(d); return d; };
const hpBar = mkHud('left:50%;bottom:78px;transform:translateX(-50%);width:200px;height:10px;border-radius:6px;background:rgba(0,0,0,.45);overflow:hidden');
hpBar.id = 'hpBar';
hpBar.innerHTML = '<div style="height:100%;width:100%;background:linear-gradient(#e0574f,#a3241e)"></div>'; hpBar.hidden = true;
// Challenge settings (both off unless you turn them on): hunters at night, and hunger.
const DANGER = { raid: false, hunger: false, raidT: 60, food: 100, foodT: 0 };
try { Object.assign(DANGER, JSON.parse(localStorage.getItem('skyforge.wilds.danger')) || {}); } catch (e) { /* defaults */ }
const saveDanger = () => { try { localStorage.setItem('skyforge.wilds.danger', JSON.stringify({ raid: DANGER.raid, hunger: DANGER.hunger, food: Math.round(DANGER.food) })); } catch (e) { /* ignore */ } };
const foodBar = mkHud('left:50%;bottom:92px;transform:translateX(-50%);width:200px;height:6px;border-radius:4px;background:rgba(0,0,0,.45);overflow:hidden');
foodBar.innerHTML = '<div style="height:100%;width:100%;background:linear-gradient(#f2b441,#c47a12)"></div>'; foodBar.hidden = true;
const FOOD = { berries: 12, berry_pie: 60 };
function eat(p, k) {
  if (DANGER.food > 97) { notice('You are full'); return false; }
  if (!inv.use(k)) return false;
  DANGER.food = Math.min(100, DANGER.food + FOOD[k]); refreshHotbars(); sfx('coin'); saveDanger(); notice(`Yum! Food ${Math.round(DANGER.food)}%`); return true;
}
function updateDanger(dt, p) {
  if (!running || !p || p.hp <= 0) return;
  // Hunger: about 25 minutes from full to empty; empty, it hurts now and then.
  foodBar.hidden = !DANGER.hunger;
  if (DANGER.hunger) {
    DANGER.food = Math.max(0, DANGER.food - dt * 100 / 1500);
    if ((DANGER.foodT += dt) > 3) { DANGER.foodT = 0; saveDanger(); if (DANGER.food <= 0) { hurtPlayer(p, maxHp() * 0.03); notice('You are starving: eat berries or berry pie'); } else if (DANGER.food < 20) notice('You are hungry: eat something'); }
    foodBar.firstChild.style.width = DANGER.food + '%';
    const r = hpBar.getBoundingClientRect(); if (r.width) { foodBar.style.left = r.left + 'px'; foodBar.style.width = r.width + 'px'; foodBar.style.transform = 'none'; foodBar.style.bottom = (innerHeight - r.top + 3) + 'px'; }
  }
  // Hunters at night: now and then a pack of raptors comes looking for you.
  if (!NO_DINOS && DANGER.raid && daySky.night > 0.6 && !p.jet && !p.boat && !p.cart && Math.hypot(p.pos.x, p.pos.z) > 260) {
    if ((DANGER.raidT -= dt) <= 0) {
      DANGER.raidT = 150 + Math.random() * 90;
      const a = Math.random() * Math.PI * 2, x = p.pos.x + Math.cos(a) * 32, z = p.pos.z + Math.sin(a) * 32;
      const camp = { key: 'raid:' + Date.now(), members: [], herd: true, theme: 'wild', x, z };
      for (let i = 0; i < 3; i++) camp.members.push(creatures.spawn('w_raptor', x + i * 2, z, camp, null, undefined, 0, null));
      creatures.camps.set(camp.key, camp); toast('Raptors are hunting tonight! Fight, hide indoors or ride away'); sfx('big');
    }
  } else if (DANGER.raidT < 30) DANGER.raidT = 30;
}
const bossBar = mkHud('left:50%;top:74px;transform:translateX(-50%);width:min(420px,80vw);color:#fff;font:700 13px system-ui;text-align:center;text-shadow:0 1px 3px #000');
bossBar.innerHTML = '<div>Orc Warlord</div><div style="height:9px;border-radius:5px;background:rgba(0,0,0,.5);overflow:hidden;margin-top:3px"><div style="height:100%;width:100%;background:#c0392b"></div></div>'; bossBar.hidden = true;
const bossFill = bossBar.lastChild.firstChild; bossBar.id = 'bossBar';
const dinoBar = mkHud('left:50%;bottom:92px;transform:translateX(-50%);width:200px;color:#dff5d8;font:700 11px system-ui;text-align:center;text-shadow:0 1px 2px #000');
dinoBar.id = 'dinoBar';
dinoBar.innerHTML = '<div></div><div style="height:8px;border-radius:5px;background:rgba(0,0,0,.45);overflow:hidden;margin-top:2px"><div style="height:100%;width:100%;background:linear-gradient(#7be06a,#3f9a35)"></div></div>'; dinoBar.hidden = true;
const blockFx = mkHud('inset:0;box-shadow:inset 0 0 70px rgba(90,160,255,.55);opacity:0;transition:opacity .08s');
const hurtFx = mkHud('inset:0;background:radial-gradient(transparent 55%,rgba(200,0,0,.75));opacity:0');
const rideBtn = document.getElementById('bRide');
const jetHud = mkHud('left:50%;bottom:118px;transform:translateX(-50%);padding:4px 12px;border-radius:10px;background:rgba(0,0,0,.5);color:#fff;font:700 13px system-ui;white-space:nowrap'); jetHud.hidden = true;
function showJetHud(j) {
  const f = Math.ceil(j.fuel), alt = Math.round(j.pos.y - jets.groundY(j.pos.x, j.pos.y, j.pos.z, 500));
  const stall = !j.ground && j.v < JET.stall ? ' <b style="color:#ff6a4a">STALL: speed up</b>' : '';
  jetHud.innerHTML = `Speed ${Math.round(j.v * 3.6)} km/h · Height ${isFinite(alt) ? alt : '?'} · Throttle ${Math.round(j.throttle * 100)}% · Fuel ${Math.floor(f / 60)}:${String(f % 60).padStart(2, '0')}${stall}`;
}
const hintEl = mkHud('left:12px;bottom:84px;color:#d6e6ff;font:600 12px system-ui;text-shadow:0 1px 2px #000'); hintEl.hidden = true;
const talkPrompt = mkHud('left:50%;bottom:140px;transform:translateX(-50%);pointer-events:auto;cursor:pointer;padding:8px 16px;border-radius:12px;background:rgba(20,16,12,.85);color:#ffcf4a;font:700 15px system-ui');
talkPrompt.hidden = true;
for (const ev of ['mousedown', 'touchstart']) talkPrompt.addEventListener(ev, e => e.stopPropagation());
const swingGeo = new THREE.RingGeometry(0.9, 1.25, 18, 1, Math.PI * 0.15, Math.PI * 0.7);
// Being hit: armour takes some of it; at zero you're carried back to the summit (nothing is lost).
// Weapon effects, on each foe a blow lands on.
const zaps = [];
function onHitFx(p, c, dmg, g) {
  const f = g.fx;
  if (f.fire) c.burn = { t: 3, dps: f.fire };
  if (f.frost) c.slowT = 2.5;
  if (f.leech && p.hp > 0) p.hp = Math.min(maxHp(), p.hp + dmg * f.leech);
  if (f.shock) {
    let n = 0;
    for (const o of creatures.list) {
      if (n >= 2 || o === c || o.hp <= 0 || o.pos.distanceTo(c.pos) > 7) continue;
      creatures.hit(o, dmg * f.shock, 0, 0, 0, true); n++;
      const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([c.pos.clone().setY(c.pos.y + 1.2), o.pos.clone().setY(o.pos.y + 1.2)]), new THREE.LineBasicMaterial({ color: 0xbfe8ff }));
      scene.add(line); zaps.push({ line, t: 0.18 });
    }
  }
}
// Special abilities, unlocked as your skills grow, each on its own cooldown (Q / T / X / G, LB / RB / D-pad ↑ ↓, or tap
// the bar). On foot only. They hit everything around you (or in your path) with your weapon's damage and effects.
const ABILITIES = [
  { id: 'whirl', name: 'Whirlwind', icon: 'W', key: 'Q', pad: 'LB', cd: 8, ok: () => skills.lv('blade') >= 5, need: 'Blade 5', what: 'spin and hit everything around you' },
  { id: 'dash', name: 'Dash Strike', icon: 'D', key: 'T', pad: 'RB', cd: 6, ok: () => skills.lv('athletics') >= 8, need: 'Athletics 8', what: 'dash forward through foes' },
  { id: 'slam', name: 'Ground Slam', icon: 'S', key: 'X', pad: 'D↑', cd: 12, ok: () => skills.lv('blade') >= 15, need: 'Blade 15', what: 'stagger everything near, even bosses' },
  { id: 'nova', name: 'Fire Nova', icon: 'N', key: 'G', pad: 'D↓', cd: 15, ok: () => skills.level >= 6, need: 'Level 6', what: 'set everything around you alight' },
];
const abBar = mkHud('display:none !important;right:calc(10px + env(safe-area-inset-right, 0px));top:50%;transform:translateY(-50%);display:flex;flex-direction:column;gap:6px;pointer-events:auto;opacity:.8'); // (tucked on the right edge; only unlocked ones show)
abBar.innerHTML = ABILITIES.map((a, i) => `<div data-i="${i}" title="${a.name}: ${a.what}" style="position:relative;width:36px;height:36px;border-radius:10px;background:rgba(20,16,12,.6);border:1px solid rgba(255,207,74,.45);display:flex;align-items:center;justify-content:center;font-size:17px;cursor:pointer;overflow:hidden"><span>${a.icon}</span><i style="position:absolute;inset:0;background:conic-gradient(rgba(0,0,0,.7) 0deg, transparent 0deg)"></i><b style="position:absolute;bottom:1px;right:4px;font:800 10px system-ui;color:#ffcf4a;text-shadow:0 1px 2px #000"></b></div>`).join('');
for (const el of abBar.children) {
  const go = e => { e.preventDefault(); e.stopPropagation(); useAbility(locals[0], Number(el.dataset.i)); };
  el.addEventListener('touchstart', go, { passive: false }); el.addEventListener('mousedown', go);
}
const ringFx = [];
function ring(p, r, color) {
  const m = new THREE.Mesh(new THREE.RingGeometry(0.85, 1, 48), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false }));
  m.rotation.x = -Math.PI / 2; m.position.set(p.pos.x, p.pos.y + 0.15, p.pos.z); scene.add(m); ringFx.push({ m, r, t: 0 });
}
function useAbility(p, i) {
  const a = ABILITIES[i]; if (!p || !a || !(p.hp > 0) || p.dino || p.blocking) return;
  if (!a.ok()) { notice(`${a.name} unlocks at ${a.need}`); return; }
  p.abCd = p.abCd || [0, 0, 0, 0]; if (p.abCd[i] > 0) return;
  p.abCd[i] = a.cd;
  const g = loot.stats(), base = g.dmg * (1 + skills.f('blade')) * (inv.has('crown') ? 1.5 : 1);
  const around = (r, fn) => { for (const c of creatures.list) { if (c.hp <= 0) continue; const dx = c.pos.x - p.pos.x, dz = c.pos.z - p.pos.z, d = Math.hypot(dx, dz) || 1; if (d < r + c.K.size * 0.5 && Math.abs(c.pos.y - p.pos.y) < 3) fn(c, dx / d, dz / d); } };
  if (a.id === 'whirl') { around(4.2, (c, x, z) => { creatures.hit(c, base * 1.4, x * 6, z * 6, 0.5); onHitFx(p, c, base * 1.4, g); }); ring(p, 4.2, 0xffffff); sfx('break'); shakeT = 0.2; shakeA = 5; }
  if (a.id === 'dash') {
    const f = new THREE.Vector3(); p.camera.getWorldDirection(f); const l = Math.hypot(f.x, f.z) || 1;
    p.dodgeV = { x: f.x / l * 22, z: f.z / l * 22 }; p.dodgeT = 0.35; p.iframes = 0.45; p.dashT = 0.4; p.dashHit = new Set(); sfx('tap');
  }
  if (a.id === 'slam') { around(5.5, (c, x, z) => creatures.hit(c, base * 1.1, x * 9, z * 9, 1.6)); ring(p, 5.5, 0xc8a070); sfx('big'); shakeT = 0.35; shakeA = 10; }
  if (a.id === 'nova') { around(6.5, c => { creatures.hit(c, base * 0.7, 0, 0, 0); c.burn = { t: 4, dps: base * 0.25 }; }); ring(p, 6.5, 0xff7a2a); sfx('big'); shakeT = 0.2; shakeA = 5; }
  skills.add('blade', 3);
}
function updateAbilities(dt) {
  if (NO_GEAR) return; // (no abilities in the overhaul)
  for (const p of locals) {
    if (p.abCd) for (let i = 0; i < 4; i++) p.abCd[i] = Math.max(0, p.abCd[i] - dt);
    if (p.dashT > 0) { // the dash hits each foe it passes through once
      p.dashT -= dt;
      for (const c of creatures.list) if (c.hp > 0 && !p.dashHit.has(c) && Math.hypot(c.pos.x - p.pos.x, c.pos.z - p.pos.z) < 2.4 + c.K.size * 0.5) {
        p.dashHit.add(c); const g = loot.stats(), dmg = g.dmg * (1 + skills.f('blade')) * 1.8;
        creatures.hit(c, dmg, p.dodgeV.x * 0.3, p.dodgeV.z * 0.3, 0.6); onHitFx(p, c, dmg, g);
      }
    }
  }
  for (let i = ringFx.length - 1; i >= 0; i--) { const o = ringFx[i]; o.t += dt; const k = Math.min(1, o.t / 0.35); o.m.scale.setScalar(0.3 + o.r * k); o.m.material.opacity = 0.8 * (1 - k); if (k >= 1) { scene.remove(o.m); o.m.geometry.dispose(); ringFx.splice(i, 1); } }
  // The bar: icons, cooldowns, and which key or button; newly unlocked abilities are announced.
  const p0 = locals[0]; if (!p0) return;
  const pad = p0.gamepadIndex !== null;
  ABILITIES.forEach((a, i) => {
    const el = abBar.children[i], ok = a.ok(), cd = (p0.abCd && p0.abCd[i]) || 0;
    el.style.display = ok ? 'flex' : 'none'; el.style.opacity = p0.dino ? 0.4 : 1;
    el.children[1].style.background = `conic-gradient(rgba(0,0,0,.7) ${(360 * cd / a.cd).toFixed(0)}deg, transparent 0deg)`;
    el.children[2].textContent = isTouch ? '' : pad ? a.pad : a.key;
    if (ok && !(p0.abKnown || (p0.abKnown = new Set(ABILITIES.filter(x => x.ok()).map(x => x.id)))).has(a.id)) { p0.abKnown.add(a.id); toast(`New ability: ${a.name} ${a.icon} (${a.key} / ${a.pad}${isTouch ? ' / tap it' : ''}): ${a.what}`); sfx('big'); }
  });
}
function healPlayer(p, frac) { const max = maxHp(); if (p.hp > 0 && p.hp < max) { p.hp = Math.min(max, p.hp + max * frac); if (p.slot === 0) toast('Healing herb'); sfx('coin'); } }
// Blocking (hold right-click / LT / the shield button): a block facing the blow takes 70% off; one timed just as
// the blow lands (within 0.25s of raising the guard) is perfect: no harm, and the attacker is staggered.
function hurtPlayer(p, dmg, from) {
  if (!(p.hp > 0)) return;
  if (p.iframes > 0) { p.slipT = 1.5; toast('Slipped past!'); return; }
  if (p.tame) { p.tame = null; notice('Taming broken: you were hit'); }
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
  if (from && from.kind === 'web') { p.webT = 2.5; if (p.slot === 0) notice('Webbed! You slow down'); }
  if (from && (from.kind === 'fire' || from.elite === 'Fiery')) p.burnT = 3;
  if (p.dino) { // riding: your dinosaur takes the blow
    const d = p.dino, sp = SPECIES[d.sp];
    if (dinos.hurt(d, dmg * (1 - 0.3 * skills.f('riding')))) {
      p.dino = null; p.mount = null; p.vel.y = 6;
      toast(`${d.name} the ${sp.name} has fallen. It's gone.`); sfx('break'); shakeT = 0.3; shakeA = 8;
    }
    skills.add('riding', dmg * 0.1); if (p.slot === 0) hurtFx.style.opacity = '0.3';
    return;
  }
  const g = loot.stats();
  if (g.fx.thorns && from && from.K && from.hp > 0) creatures.hit(from, dmg * g.fx.thorns, 0, 0, 0, false);
  p.hp -= dmg * (1 - Math.min(0.7, g.armor)) * (1 - 0.35 * skills.f('armour')); p.hurtT = 6;
  skills.add('armour', dmg * 0.2);
  if (p.slot === 0) hurtFx.style.opacity = '0.6';
  sfx('tap');
  if (p.hp <= 0) { p.hp = 0; toast('You were defeated. Back to the city…'); setTimeout(() => { goCity(p); p.hp = maxHp(); }, 900); }
}
// The sword (and, once you have one, the bow): a sweeping blow at whatever is in front of you.
function attack(p) {
  if (!creatures.list.some(c => c.hp > 0 && c.pos.distanceTo(p.pos) < 40)) return false; // nothing to fight: clicks work as before
  if ((p.atkCd || 0) > 0 || p.blocking) return true; // (can't swing while the shield is up)
  const g = loot.stats();
  p.atkCd = 0.42 / g.speed * (1 - 0.35 * skills.f('blade'));
  p.combo = (p.comboT || 0) > 0 ? (p.combo || 0) + 1 : 1; p.comboT = 0.9;
  const heavy = p.combo >= 3; if (heavy) p.combo = 0; // the third blow in a row hits twice as hard and staggers
  const fwd = new THREE.Vector3(); p.camera.getWorldDirection(fwd);
  const flat = new THREE.Vector3(fwd.x, 0, fwd.z).normalize();
  if (!p.swingFx) { p.swingFx = new THREE.Mesh(swingGeo, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false })); scene.add(p.swingFx); }
  const m = p.swingFx; m.position.set(p.pos.x, p.pos.y + 1.4, p.pos.z).addScaledVector(fwd, 1.3); m.lookAt(p.pos.x, p.pos.y + 1.4, p.pos.z); m.rotation.z += Math.random() * 2; m.material.opacity = 0.7;
  const slip = p.slipT > 0 ? 1.5 : 1; p.slipT = 0;
  const crit = !p.dino && g.fx.crit && Math.random() < g.fx.crit ? 2 : 1;
  const dmg = slip * crit * g.dmg * (1 + skills.f('blade')) * (inv.has('crown') ? 1.5 : 1);
  const sp = p.dino && SPECIES[p.dino.sp];
  if (sp) dinos.bite(p.dino);
  const hitDmg = sp ? slip * sp.bite * (1 + 0.5 * skills.f('riding')) * (inv.has('crown') ? 1.5 : 1) : dmg;
  const hits = creatures.strike(p, flat, sp ? sp.reach * (0.8 + 0.2 * sp.s) : 3.4 + g.reach, heavy ? hitDmg * 2 : hitDmg, heavy ? (g.stagger ? 1.8 : 1.2) : g.stagger && !sp ? 0.5 : 0, sp ? null : c => onHitFx(p, c, hitDmg, g));
  if (hits) { sfx('break'); skills.add(sp ? 'riding' : 'blade', 2 * hits); if (crit > 1) toast('Critical!'); else if (heavy) toast('Heavy blow!'); return true; }
  p.combo = 0;
  if (sp) return true; // (no bow from the saddle)
  if (inv.has('bow') || inv.has('goldbow')) { creatures.shoot(p.pos.x, p.pos.y + 1.55, p.pos.z, 0, 0, 0, 45 * (1 + 0.3 * skills.f('marksman')), (inv.has('goldbow') ? 36 : 18) * (1 + skills.f('marksman')), true, fwd); sfx('click'); }
  return true;
}
function updateCombat(dt) {
  for (const p of locals) {
    const max = maxHp();
    if (p.hp === undefined) p.hp = max;
    p.atkCd = Math.max(0, (p.atkCd || 0) - dt); p.webT = Math.max(0, (p.webT || 0) - dt);
    if (p.burnT > 0) { p.burnT -= dt; if (p.hp > 0) hurtPlayer(p, 5 * dt, null); } // on fire p.comboT = Math.max(0, (p.comboT || 0) - dt);
    p.dodgeT = Math.max(0, (p.dodgeT || 0) - dt); p.iframes = Math.max(0, (p.iframes || 0) - dt); p.dodgeCd = Math.max(0, (p.dodgeCd || 0) - dt); p.slipT = Math.max(0, (p.slipT || 0) - dt);
    { const b = false; /* (no blocking in the overhaul) */ if (b && !p.blocking) p.blockT = 0; p.blocking = b; p.blockT = (p.blockT || 0) + dt; }
    p.hurtT = Math.max(0, (p.hurtT || 0) - dt);
    if (!p.hurtT && p.hp > 0 && p.hp < max) { const heal = Math.min(max - p.hp, 8 * (1 + 1.5 * skills.f('vitality')) * (1 + (loot.stats().fx.regen || 0)) * dt); p.hp += heal; skills.add('vitality', heal * 0.08); }
    if (p.swingFx) p.swingFx.material.opacity = Math.max(0, p.swingFx.material.opacity - dt * 5);
  }
  creatures.update(dt, [...locals.filter(p => p.ready), ...online.targets()], locals[0] ? [...dinos.targets(), ...townsfolk.targets(locals[0].pos.x, locals[0].pos.z)] : dinos.targets());
  if (!NO_FOLK) townsfolk.update(dt, locals[0]);
  loot.update(dt, locals.filter(p => p.ready));
  for (let i = zaps.length - 1; i >= 0; i--) if ((zaps[i].t -= dt) <= 0) { scene.remove(zaps[i].line); zaps[i].line.geometry.dispose(); zaps.splice(i, 1); }
  quests.update(dt, locals);
  if (SURVIVAL && !JUST_BUILD) goals.update(dt, !running || !bagEl.hidden);
  if (locals[0] && Math.hypot(locals[0].pos.x - ISLE.x, locals[0].pos.z - ISLE.z) < ISLE.r) goals.did('isle');
  const p0 = locals[0]; if (!p0) return;
  // Your health: a thin bar sitting right on top of your item slots, as wide as they are.
  hpBar.hidden = false;
  { const hb = p0.hud.bar.getBoundingClientRect(); if (hb.width) { hpBar.style.left = hb.left + 'px'; hpBar.style.width = hb.width + 'px'; hpBar.style.bottom = (innerHeight - hb.top + 3) + 'px'; hpBar.style.transform = 'none'; hpBar.style.height = '7px'; } }
  hpBar.firstChild.style.width = (100 * p0.hp / maxHp()) + '%';
  updateDanger(dt, p0);
  updatePreview(p0);
  skills.tick(dt);
  if (sealed && quests.unlocked && (gateT -= dt) <= 0) { gateT = 1; if (Math.hypot(p0.pos.x - sealed.m.x, p0.pos.z - sealed.m.z) < 90) for (const [x, y, z] of sealed.cells) if (world.isSolid(x, y, z)) world.set(x, y, z, 0); }
  if (!NO_SIGNS) signposts.update(dt, p0);
  skills.explore(p0, dt); // (finding places trains Exploration; no 'something nearby' line, it's distracting)
  hurtFx.style.opacity = String(Math.max(0, (parseFloat(hurtFx.style.opacity) || 0) - dt * 1.5));
  blockFx.style.opacity = p0.blocking ? '1' : '0';
  if (shakeT > 0) { shakeT -= dt; const a = shakeA * Math.min(1, shakeT / 0.15); canvas.style.transform = shakeT > 0 ? `translate(${((Math.random() - 0.5) * a).toFixed(1)}px,${((Math.random() - 0.5) * a).toFixed(1)}px)` : ''; }
  const b = creatures.boss(), near = b && b.pos.distanceTo(p0.pos) < 45;
  bossBar.hidden = !near; if (near) { bossFill.style.width = Math.max(0, 100 * b.hp / b.maxHp) + '%'; bossBar.firstChild.textContent = b.K.name; }
  if (rideBtn) rideBtn.style.display = dinos.list.length || jets.list.length || boats.list.length || carts.list.length ? '' : 'none';
  boats.idle(dt);
  jetHud.hidden = !p0.jet; if (p0.jet) showJetHud(p0.jet);
  dinoBar.hidden = !p0.dino; document.body.classList.toggle('riding', !!p0.dino);
  if (p0.dino) { const sp = SPECIES[p0.dino.sp]; dinoBar.firstChild.textContent = `${p0.dino.name} the ${sp.name}`; dinoBar.lastChild.firstChild.style.width = (100 * p0.dino.hp / sp.hp) + '%'; }
  for (const p of locals) { updateTame(p, dt); updateMining(p, dt); }
  factory.update(dt);
  updateAbilities(dt);
  const n = quests.nearNpc(p0), tc = !n && !p0.tame && tameable(p0), fc = !n && !tc && !p0.tame && feedable(p0);
  talkPrompt.hidden = (!n && !tc && !fc && !p0.tame) || quests.dlg.open;
  if (n) { talkPrompt.textContent = `Talk to ${n.L.name} (E / A / tap)`; talkPrompt.onclick = () => quests.talk(n, p0); }
  else if (!p0.dino && !p0.jet && !p0.boat && !p0.cart && !starship.launch && starship.near(p0.pos)) { talkPrompt.textContent = starship.label(); talkPrompt.onclick = () => useStarship(p0); talkPrompt.hidden = false; }
  else if (!p0.dino && !p0.jet && nearPlaytest(p0)) { talkPrompt.textContent = 'Open the playtest chest (E / A / tap)'; talkPrompt.onclick = () => openPlaytest(p0); talkPrompt.hidden = false; }
  else if (!p0.dino && !p0.jet && !p0.boat && !p0.cart && !dinos.nearest(p0.pos, 3) && carts.nearest(p0.pos, 3)) { talkPrompt.textContent = `Get in the ${carts.nearest(p0.pos, 3).K.name.toLowerCase()} (F / X / A / tap)`; talkPrompt.onclick = () => toggleMount(p0); talkPrompt.hidden = false; }
  else if (!p0.dino && !p0.jet && !p0.boat && !dinos.nearest(p0.pos, 4) && boats.nearest(p0.pos, 4.5)) { talkPrompt.textContent = `Get in the ${boats.nearest(p0.pos, 4.5).K.name.toLowerCase()} (F / X / A / tap)`; talkPrompt.onclick = () => toggleMount(p0); talkPrompt.hidden = false; }
  else if (!p0.dino && !p0.jet && !p0.boat && !dinos.nearest(p0.pos, 5) && jets.nearest(p0.pos, 8)) { talkPrompt.textContent = 'Get in the jet (F / X / A / tap)'; talkPrompt.onclick = () => toggleMount(p0); talkPrompt.hidden = false; }
  else if (!p0.dino && dinos.nearest(p0.pos, 5)) { const d = dinos.nearest(p0.pos, 5); talkPrompt.textContent = d.grow !== undefined ? `Feed ${d.name} berries (F / X / A / tap)` : `Ride ${d.name} the ${SPECIES[d.sp].name}${d.bag && Object.keys(d.bag).length ? ` and collect what it gathered (${Object.values(d.bag).reduce((a, b) => a + b, 0)})` : ''} (F / X / A / tap)`; talkPrompt.onclick = () => toggleMount(p0); talkPrompt.hidden = false; }
  else if (townsfolk.nearest(p0)) { const f = townsfolk.nearest(p0); talkPrompt.textContent = `Talk to ${f.name} the ${f.role} (E / A / tap)`; talkPrompt.onclick = () => townsfolk.talk(f, p0); talkPrompt.hidden = false; }
  else if (p0.tame) { talkPrompt.textContent = `Taming… ${Math.min(100, Math.round(50 * p0.tame.t))}%`; talkPrompt.onclick = null; }
  else if (tc) { talkPrompt.textContent = `Tame the ${tc.K.name} (E / A / tap)`; talkPrompt.onclick = () => startTame(p0); }
  else if (fc) { talkPrompt.textContent = `Feed the ${fc.K.name.replace('Wild ', '')} berries: ${fc.trust || 0}/${trustNeed(fc)} (E / A / tap)`; talkPrompt.onclick = () => feed(p0); }
}
let LOD_RADIUS = GFX[gfx] ? GFX[gfx].lod : isTouch ? 2400 : 2800; // (the city must show from the peaks)
let lodT = 0;

// Edits are saved as "x,y,z,id" entries; the generated world itself never needs saving.
let saveTimer = 0;
function saveNow() {
  const arr = [];
  for (const [k, id] of world.edits) arr.push(k + ',' + id);
  store.set(CFG.saveKey, arr.join(';')); // (IndexedDB: room for big builds)
}
function scheduleSave() { clearTimeout(saveTimer); saveTimer = setTimeout(saveNow, 600); }
async function loadSaved() {
  let s = await store.get(CFG.saveKey);
  if (typeof s !== 'string') { // (older saves were in localStorage: move them over once)
    try { s = localStorage.getItem(CFG.saveKey); } catch (e) { s = null; }
    if (s) { await store.set(CFG.saveKey, s); try { localStorage.removeItem(CFG.saveKey); } catch (e) { /* ignore */ } }
  }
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
// Online play (see engine/online.js): these send your blocks and where you are to the others.
const net = { onLocalBlock: (x, y, z, id) => online.block(x, y, z, id), onLocalPlayer: (s, slot) => { if (slot === 0 && locals[0]) online.tick(locals[0], s); } };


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
    if (s.name && s.name !== p.name) { p.name = s.name; if (p.tag) { scene.remove(p.tag); p.tag.material.map.dispose(); } p.tag = nameTag(s.name); scene.add(p.tag); }
    // In a jet or a boat: show it (and hide them inside the jet).
    const v = typeof s.v === 'string' && (s.v === 'jet' || BOAT_KINDS[s.v] || CART_KINDS[s.v]) ? s.v : '';
    if (v !== (p.v || '')) { if (p.vMesh) scene.remove(p.vMesh); p.vMesh = null; p.v = v; if (v) { p.vMesh = v === 'jet' ? buildJet() : CART_KINDS[v] ? buildCart(v) : buildBoat(v); p.vMesh.rotation.order = 'YXZ'; scene.add(p.vMesh); } p.group.visible = v !== 'jet'; }
    p.va = Array.isArray(s.va) ? s.va : null;
    const d = s.d ?? -1; // (riding: show their dinosaur under them)
    if (d !== p.d) { p.d = d; if (p.dinoMesh) { scene.remove(p.dinoMesh); p.dinoMesh = null; } if (d >= 0 && SPECIES[d]) { p.dinoMesh = buildDino(SPECIES[d]); scene.add(p.dinoMesh); p.lift = (SPECIES[d].ht + SPECIES[d].bh * 0.6) * SPECIES[d].s - 0.6; } else p.lift = 0; }
  },
  remove(id) { const p = this.map.get(id); if (p) { scene.remove(p.group); if (p.tag) scene.remove(p.tag); if (p.dinoMesh) scene.remove(p.dinoMesh); if (p.vMesh) scene.remove(p.vMesh); this.map.delete(id); } },
  update(dt) {
    const k = 1 - Math.exp(-dt * 12);
    for (const p of this.map.values()) {
      p.pos = p.pos || p.group.position.clone(); p.pos.lerp(p.target, k);
      p.group.position.set(p.pos.x, p.pos.y + (p.lift || 0), p.pos.z); p.group.rotation.y = p.yaw; p.head.rotation.x = p.pitch;
      if (p.dinoMesh) { p.dinoMesh.position.copy(p.pos); p.dinoMesh.rotation.y = p.yaw; }
      if (p.vMesh) { p.vMesh.position.set(p.pos.x, p.pos.y + (p.v === 'jet' ? 0 : CART_KINDS[p.v] ? -0.2 : -0.05), p.pos.z); const a = p.va || [p.yaw, 0, 0]; p.vMesh.rotation.set(a[1], a[0], a[2]); }
      if (p.tag) p.tag.position.set(p.pos.x, p.pos.y + (p.lift || 0) + 2.4, p.pos.z);
    }
  },
};
function nameTag(text) {
  const cv = document.createElement('canvas'); cv.width = 256; cv.height = 40; const g = cv.getContext('2d');
  g.font = '800 24px system-ui,sans-serif'; g.textAlign = 'center'; g.lineWidth = 5; g.strokeStyle = 'rgba(0,0,0,.85)'; g.fillStyle = '#bfe4ff';
  g.strokeText(text, 128, 28); g.fillText(text, 128, 28);
  const t = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(cv), depthWrite: false, transparent: true })); t.scale.set(3.2, 0.5, 1); return t;
}
function hashStr(s) { let h = 0; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 2654435761); return h >>> 0; }

// ---------------------------------------------------------------------------
// Local players (split screen). Player 1 uses keyboard/mouse/touch and the first controller;
// each extra controller adds another player with its own screen region.
// Render layers: 0 = world, 1-4 = each local player's avatar (hidden from its own camera),
// ---------------------------------------------------------------------------
const AVATAR_LAYER = 1;
const hudsEl = document.getElementById('huds');
const locals = [];
// Online play with friends far away (host or join with a room code: the pause menu's Online).
const online = createOnline({ creatures, remotePlayers, world, locals, toast: m => toast(m), cfg: CFG,
  hurtPlayer: (p, dmg, from) => hurtPlayer(p, dmg, from), busy: p => quests.dlg.open || !!p.dead,
  died: (c, bossKey) => { lootDrop(c); if (bossKey) quests.bossDown(bossKey); }, scene, get factory() { return factory; },
  parked: () => dinos.list.filter(d => !d.rider && d.hp > 0),
  questTargets: () => quests.targets(),
  scale: n => { if (n !== (creatures.scale || 1) && n > 1) toast(`Foes are ${n === 2 ? 'twice' : n + ' times'} as tough with ${n} of you`); creatures.setScale(n); },
  // Joined: the host's time of day and weather (yours stop changing on their own until you leave).
  sky: { get: () => ({ tod: +daySky.tod.toFixed(4), w: weather.state }),
    set: s => { if (daySky.mode === 'cycle' && typeof s.tod === 'number' && Math.abs(s.tod - daySky.tod) > 0.003) daySky.tod = s.tod; if (s.w && s.w !== weather.state) weather.set(s.w); weather.next = 1e9; },
    follow: on => { if (!on) weather.next = 60 + Math.random() * 120; } } });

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


    this.avatar = makeAvatar(PLAYER_COLORS[slot]);
    this.avatar.group.traverse(o => o.layers.set(AVATAR_LAYER + slot));
    scene.add(this.avatar.group);

    this.hud = makeHud(this);
    this.favs = loadHotbar(slot); this.favIdx = 0;
    selectSlot(this, 0, true);
  }
  dispose() { scene.remove(this.avatar.group); this.hud.root.remove(); }
}

// Looking at a chest says how to open it;
// on touch screens the message itself is the button ("Tap here to drive" / "Tap here to get out").
function showUseHint(p) {
  const pad = p.gamepadIndex !== null, touch = isTouch && p.slot === 0 && !pad;
  const chest = targetIsChest(p);
  const opened = chest && treasure.isOpened(p.target.x, p.target.y, p.target.z);
  const mach = !chest && p.target && p.target.dist < 6 && factory.at(p.target.x, p.target.y, p.target.z);
  const state = chest ? (opened ? 'empty' : 'chest') : isBarrel(p) ? 'barrel' : mach && factory.describe(mach) ? 'm:' + factory.describe(mach) : '';
  const key = state + (pad ? 'pad' : touch ? 'touch' : 'key');
  if (key === p.hud.hintKey) return;
  p.hud.hintKey = key;
  const text = !state ? '' : state.startsWith('m:') ? state.slice(2) + (machineAt(p) ? (pad ? ' · A: ' : touch ? ' · tap: ' : ' · E: ') + ({ engine: 'add fuel', gen: 'add fuel', smelter: 'load from your bag', esmelter: 'load from your bag', assembler: 'change recipe' })[machineAt(p).t] : '') : state === 'empty' ? 'Empty chest' : state === 'barrel' ? (pad ? 'Press A to open the barrel' : touch ? 'Tap here to open the barrel' : 'Press E to open the barrel')
    : (pad ? 'Press A to open the treasure chest' : touch ? 'Tap here to open' : 'Press E to open the treasure chest');
  if (text) p.hud.hint.textContent = text;
  p.hud.hint.style.opacity = state ? 1 : 0;
  p.hud.hint.classList.toggle('tappable', !!state && touch && state !== 'empty');
}
function makeHud(p) {
  const root = document.createElement('div');
  root.className = 'phud';
  const col = '#' + PLAYER_COLORS[p.slot].toString(16).padStart(6, '0');
  root.innerHTML = `<div class="tag" style="background:${col}">P${p.slot + 1}</div><canvas class="cstrip"></canvas><div class="cross"></div><div class="bname"></div><div class="hint"></div>`
    + `<div class="hotbar"></div>`;
  const bar = root.querySelector('.hotbar');
  if (JUST_BUILD) bar.classList.add('allbar'); // (every block you have, edge to edge, in as many rows as it takes)
  for (let i = 0; i < HOTBAR_SIZE; i++) bar.appendChild(makeSlot(p, i));
  if (p.slot === 0) { // (BAG at the end of the hotbar opens your Bag: inventory and crafting)
    const d = document.createElement('div'); d.className = 'slot bagslot'; if (JUST_BUILD) d.style.display = 'none'; d.textContent = 'CRAFT'; d.title = 'Craft (I, Y on a controller)';
    d.addEventListener('click', e => { e.stopPropagation(); openBag(); });
    d.addEventListener('touchstart', e => { e.preventDefault(); e.stopPropagation(); openBag(); }, { passive: false });
    bar.appendChild(d);
  }
  const tapBtn = (sel, fn) => { const el = root.querySelector(sel); el.addEventListener('click', e => { e.stopPropagation(); fn(); }); el.addEventListener('touchstart', e => { e.preventDefault(); e.stopPropagation(); fn(); }, { passive: false }); };
  if (p.slot === 0) tapBtn('.hint', () => { if (p.hud.hint.classList.contains('tappable')) useAction(p); });
  hudsEl.appendChild(root);
  return { cstrip: root.querySelector('.cstrip'), root, bar, hintKey: '', name: root.querySelector('.bname'), hint: root.querySelector('.hint'), nameTimer: 0 };
}

// Favourites hotbar: 9 slots per player, saved in the browser. LB / RB (or 1-9, mouse wheel) switch slots;
// the palette puts a block into the current slot.
const HOTBAR_SIZE = 9;
// Slots hold blocks you own (with how many you have); they start mostly empty.
// The hotbar only ever holds torches (held to light the way).
const onBar = id => (typeof id === 'string' ? !!ITEMS[id] : id > 0 && !!blockById(id)); // (any block, tool or item you carry)
const itemIcon = k => { const it = ITEMS[k]; return it.block ? blockById(BID[it.block]).icon : texUrl(it.img); }; // (an item's picture)
// Put a tool or item on the hotbar (if it isn't there yet), in the first free slot from 3 on.
function toHotbar(k) { inv.touch(k); inv.tidy(); refreshHotbars(); } // (to the front of the hotbar: it fills itself)
// The Bag: your things and crafting on one screen (I, View on a controller, or BAG on the hotbar).
const fillBag = [], bagEl = document.getElementById('bag');
function openBag() {
  if (JUST_BUILD) return; // (the Craft page is set aside: see mode.js)
  bagEl.openT = performance.now();
  if (running) { running = false; if (document.pointerLockElement) document.exitPointerLock(); keyboardLock(false); }
  bagEl.hidden = false; for (const f of fillBag) f(); sfx('click');
}
function closeBag() { if (!bagEl.hidden) { bagEl.hidden = true; startPlaying(!isTouch); } }
document.getElementById('bagClose').addEventListener('click', e => { e.stopPropagation(); closeBag(); });
document.getElementById('bagClose').addEventListener('touchend', e => { e.preventDefault(); e.stopPropagation(); closeBag(); });
for (const ev of ['click', 'mousedown', 'touchstart', 'touchend']) bagEl.addEventListener(ev, e => e.stopPropagation());
function loadHotbar() {
  // Your hotbar is the top row of your Bag (see engine/inventory.js): everyone at this screen shares it.
  return inv.order;
}
function saveHotbar() { inv.save(); }
function makeSlot(p, i) {
  const d = document.createElement('div'); d.className = 'slot';
  d.innerHTML = `<img alt="">${i < 9 ? `<span>${i + 1}</span>` : ''}<b></b>`;
  if (p.slot === 0) {
    d.addEventListener('click', () => selectSlot(p, (p.hbStart || 0) + i));
    d.addEventListener('touchstart', e => { e.preventDefault(); e.stopPropagation(); selectSlot(p, (p.hbStart || 0) + i); }, { passive: false });
  }
  return d;
}
// Just building: as many slots as kinds of block you have (at least 9).
function syncSlots(p) {
  const bar = p.hud.bar, n = Math.max(HOTBAR_SIZE, p.favs.findIndex((f, j) => j > 0 && !f));
  const slots = [...bar.children].filter(el => !el.classList.contains('bagslot'));
  for (let i = slots.length; i < n; i++) bar.insertBefore(makeSlot(p, i), bar.querySelector('.bagslot'));
  for (let i = slots.length - 1; i >= n; i--) slots[i].remove();
  const r = bar.getBoundingClientRect(); if (r.height) p.hud.name.style.bottom = (innerHeight - r.top + 8) + 'px';
  if (isTouch && p.slot === 0 && r.height) { // (lift the touch controls clear of the hotbar: they were placed for one short row)
    const land = matchMedia('(orientation: landscape) and (max-height: 520px)').matches, base = land ? 0 : 70;
    document.documentElement.style.setProperty('--hbx', Math.max(0, Math.round(innerHeight - r.top + 6 - base)) + 'px');
    const tc = document.getElementById('touch'); if (tc) tc.classList.add('lift');
  }
}
addEventListener('resize', () => { if (JUST_BUILD) setTimeout(refreshHotbars, 50); });
function renderHotbar(p) {
  if (JUST_BUILD) { p.hbStart = 0; syncSlots(p); }
  [...p.hud.bar.children].filter(el => !el.classList.contains('bagslot')).forEach((el, i) => {
    i += p.hbStart || 0; // (the hotbar is a window of 9 on all your blocks)
    const id = p.favs[i], n = id > 0 ? inv.count(id) : 0, b = n ? blockById(id) : null;
    const img = el.querySelector('img'), cnt = el.querySelector('b');
    if (typeof id === 'string') { // a tool or an item
      const k = inv.num(id), it = ITEMS[id];
      if (k && it) { const src = itemIcon(id); if (img.getAttribute('src') !== src) img.src = src; img.style.visibility = 'visible'; img.alt = el.title = it.name; cnt.textContent = it.tool ? Math.round(100 * (1 - (inv.wear.get(id) || 0) / (it.uses || 1))) + '%' : k; }
      else { img.style.visibility = 'hidden'; el.title = 'Empty'; cnt.textContent = ''; }
      el.classList.toggle('sel', i === p.favIdx); return;
    }
    if (id < 0) { img.style.visibility = 'hidden'; el.title = 'Empty'; cnt.textContent = ''; el.classList.toggle('sel', i === p.favIdx); return; } // (an old Homestone slot)
    if (b) { if (img.getAttribute('src') !== b.icon) img.src = b.icon; img.style.visibility = 'visible'; img.alt = b.name; el.title = id === BID.Torch ? 'Torch (never burns out)' : `${b.name} ×${n}`; cnt.textContent = id === BID.Torch ? '' : n; }
    else { img.style.visibility = 'hidden'; el.title = 'Empty'; cnt.textContent = ''; }
    el.classList.toggle('sel', i === p.favIdx);
  });
}
function selectSlot(p, i, quiet) {
  const n = Math.max(1, p.favs.findIndex((f, j) => j > 0 && !f) > 0 ? p.favs.findIndex((f, j) => j > 0 && !f) : HOTBAR_SIZE); // (how many you have)
  p.favIdx = ((i % n) + n) % n;
  const s = p.hbStart || 0; p.hbStart = JUST_BUILD ? 0 : p.favIdx < s ? p.favIdx : p.favIdx >= s + HOTBAR_SIZE ? p.favIdx - HOTBAR_SIZE + 1 : s;
  renderHotbar(p);
  selectBlock(p, p.favs[p.favIdx], quiet);
}
const cycleBlock = (p, d) => selectSlot(p, p.favIdx + d);
// Torch on / off (controller): hold the torch, or put it away.
function toggleTorch(p) { const k = p.favs.indexOf(BID.Torch); if (k < 0 || !inv.count(BID.Torch)) { notice('No torches'); return; } selectSlot(p, p.favIdx === k ? 2 : k); } // (off: an empty hand)

function selectBlock(p, id, quiet) {
  p.selected = typeof id === 'string' ? (inv.num(id) ? id : 0) : id && inv.count(id) ? id : 0;
  if (quiet) return;
  p.hud.name.textContent = !p.selected ? 'Empty slot' : typeof id === 'string' ? ITEMS[id].name : `${blockById(id).name} ×${inv.count(id)}`;
  p.hud.name.style.opacity = 1;
  clearTimeout(p.hud.nameTimer); p.hud.nameTimer = setTimeout(() => { p.hud.name.style.opacity = 0; }, 1200);
}
function refreshHotbars() { for (const p of locals) { { const i = p.selected ? p.favs.indexOf(p.selected) : -1; if (i >= 0) { p.favIdx = i; const s = p.hbStart || 0; p.hbStart = i < s ? i : i >= s + HOTBAR_SIZE ? i - HOTBAR_SIZE + 1 : s; } } renderHotbar(p); const f = p.favs[p.favIdx]; p.selected = f && (typeof f === 'string' ? inv.num(f) : inv.count(f)) ? f : 0; } }
// New blocks go into an empty hotbar slot if they aren't on the bar already.
function giveBlocks(list) {
  for (const [id, n] of list) {
    if (!onBar(id)) continue;
    inv.add(id, n);
    for (const p of locals) {
      if (p.favs.includes(id)) continue;
      const k = p.favs.findIndex((f, i) => i >= 1 && (!f || !inv.count(f)));
      if (k >= 0) { p.favs[k] = id; saveHotbar(p); }
    }
  }
  refreshHotbars();
}

let paletteUnlock = false, relocking = false;

// Map: M / D-pad down cycles corner map -> full-screen map -> off. The full map frees the mouse for dragging.
function toggleMap() {
  if (NO_MAP) return;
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
function openFullMap(p) { if (NO_MAP) return; const was = exploreMap.isFull; exploreMap.openFull(p); syncMapLock(was); }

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
  for (const p of locals) if (Math.hypot(p.pos.x - w.x, p.pos.z - w.z) < 4) { exploreMap.waypoint = null; try { localStorage.removeItem(exploreMap.wkey); } catch (e) { /* ignore */ } placeBeam(null); sfx('buy'); toast('You reached your marker'); return; }
}
// The compass strip: the way you face in the middle, N / E / S / W, your marker (with how far) and your friends.
const COMPASS_SPAN = Math.PI * 1.1; // how much of the circle the strip shows (about 200 degrees)
function drawCompass(p) {
  const cv = p.hud.cstrip; if (!cv) return;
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

window.Game = { online, creatures, townsfolk, dinos, farTrees, loot, weather, quests, skills, signposts, sealed, world, net, players: remotePlayers, locals, BLOCKS, BID, CFG, renderer, scene, treasure, textures, exploreMap, daySky, farStructs, music, gates, viewAuto, roar: () => playRoar(), setSky: id => setSky(id), get inv() { return inv; }, break: () => breakBlock(locals[0]), use: () => useAction(locals[0]), mount: (i = 0) => toggleMount(locals[i]), addPlayer: () => addLocal(), home: () => goHome(locals[0]), get player() { return locals[0]; } };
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
  const gb = document.getElementById('gearBtn');
  if (gb) {
    for (const ev of ['click', 'touchend', 'mousedown', 'touchstart']) gb.addEventListener(ev, e => e.stopPropagation());
    gb.addEventListener('click', () => loot.open()); gb.addEventListener('touchend', e => { e.preventDefault(); loot.open(); });
  }
  // Online: host a game (you get a room code to send) or join one with a code.
  const ob = document.getElementById('onlineBtn');
  if (ob) {
    const box = document.createElement('div');
    box.style.cssText = 'position:fixed;inset:0;z-index:60;display:none;align-items:center;justify-content:center;background:rgba(4,6,10,.72);font:600 15px system-ui;color:#eee6d2';
    box.innerHTML = `<div style="width:min(420px,92vw);padding:18px 20px;border-radius:14px;background:#141a24;border:1px solid rgba(255,207,74,.5);text-align:center">
      <div style="font:800 20px system-ui;color:#ffcf4a;margin-bottom:6px">Play online</div>
      <div style="font-size:13px;color:#aab4c4;margin-bottom:12px">One of you hosts and sends the code; the other joins with it. The host's game runs the foes for everyone.</div>
      <label style="display:block;margin-bottom:10px">Your name <input id="onName" maxlength="16" style="font:inherit;padding:6px 8px;border-radius:8px;border:1px solid #556;background:#0c1018;color:#fff;width:150px"></label>
      <button type="button" id="onHost" style="font:800 15px system-ui;padding:9px 18px;border-radius:999px;border:1px solid #ffcf4a;background:rgba(255,207,74,.22);color:#ffcf4a;margin:4px">Host a game</button>
      <div style="margin:10px 0 4px"><input id="onCode" placeholder="WOLF-4821" maxlength="16" style="font:800 16px system-ui;text-transform:uppercase;padding:7px 10px;border-radius:8px;border:1px solid #556;background:#0c1018;color:#fff;width:120px;text-align:center">
      <button type="button" id="onJoin" style="font:800 15px system-ui;padding:8px 16px;border-radius:999px;border:1px solid #7fd0ff;background:rgba(127,208,255,.18);color:#7fd0ff;margin:4px">Join</button></div>
      <div id="onStatus" style="margin:10px 0;min-height:20px;color:#cfe6ff"></div>
      <div id="onBig" style="font:900 30px system-ui;letter-spacing:2px;color:#fff;min-height:6px"></div>
      <button type="button" id="onLeave" style="font:700 14px system-ui;padding:7px 14px;border-radius:999px;border:1px solid #888;background:transparent;color:#ccc;margin:8px 4px 0">Leave</button>
      <button type="button" id="onClose" style="font:700 14px system-ui;padding:7px 14px;border-radius:999px;border:1px solid #888;background:transparent;color:#ccc;margin:8px 4px 0">Close</button></div>`;
    document.body.appendChild(box);
    for (const ev of ['click', 'touchend', 'mousedown', 'touchstart', 'keydown']) { box.addEventListener(ev, e => e.stopPropagation()); ob.addEventListener(ev, e => e.stopPropagation()); }
    const $ = id => box.querySelector('#' + id), name = $('onName');
    const show = () => { $('onStatus').textContent = online.status; $('onBig').textContent = online.role === 'host' && online.active() ? online.room : ''; };
    online.onChange = show;
    const tap = (id, fn) => { $(id).addEventListener('click', fn); $(id).addEventListener('touchend', e => { e.preventDefault(); fn(); }); };
    const open = () => { name.value = online.name(); show(); box.style.display = 'flex'; };
    ob.addEventListener('click', open); ob.addEventListener('touchend', e => { e.preventDefault(); open(); });
    name.addEventListener('change', () => online.setName(name.value));
    tap('onHost', () => { online.setName(name.value); online.host(); });
    tap('onJoin', () => { online.setName(name.value); online.join($('onCode').value); });
    tap('onLeave', () => online.leave());
    tap('onClose', () => { box.style.display = 'none'; });
  }
  // The rest of the menu list: Settings (sound and graphics fold out), How to play.
  const tapBtn = (id, fn) => { const el = document.getElementById(id); if (!el) return; for (const ev of ['click', 'touchend', 'mousedown', 'touchstart']) el.addEventListener(ev, e => e.stopPropagation()); el.addEventListener('click', fn); el.addEventListener('touchend', e => { e.preventDefault(); fn(); }); };
  tapBtn('setBtn', () => { const p = document.getElementById('setPanel'); p.hidden = !p.hidden; document.getElementById('setBtn').textContent = p.hidden ? 'Settings' : 'Settings ▴'; });
  // Settings: back up your save to a file, or load one (from a backup or another device).
  tapBtn('exportBtn', () => { exportSave().then(() => toast('Save exported')).catch(() => toast('Could not export the save')); });
  { const fi = document.getElementById('importFile');
    tapBtn('importBtn', () => fi.click());
    fi.addEventListener('change', () => { const f = fi.files[0]; fi.value = ''; if (!f) return;
      if (!confirm('Load this save? It replaces your current progress and builds in this browser (export first if you want to keep them).')) return;
      importSave(f).then(() => location.reload()).catch(e => toast(e.message || 'Could not load that save')); }); }
  // Your things: the Bag's 36 slots (4 rows of 9, the top row your hotbar), laid out like a farm game's. Tap a thing,
  // then tap where it goes (it swaps with whatever is there). Slot 1 is always your torch.
  // Collected: a running total of everything you've gathered and made (nothing to sort or carry: crafting takes from it).
  { const panel = document.getElementById('blocksPanel');
    const fill = () => {
      const rows = [...[...inv.stuff].filter(([k, n]) => n > 0 && ITEMS[k]).map(([k, n]) => ({ name: ITEMS[k].name, icon: itemIcon(k), n, tool: ITEMS[k].tool, k })),
        ...[...inv.blocks].filter(([id, n]) => n > 0 && id !== BID.Torch && blockById(id)).map(([id, n]) => ({ name: blockById(id).name, icon: blockById(id).icon, n }))]
        .sort((a, b) => (a.tool ? 1 : 0) - (b.tool ? 1 : 0) || a.name.localeCompare(b.name));
      panel.innerHTML = rows.length ? `<div class="have">${rows.map(r => `<div class="hv"><img src="${r.icon}" alt=""><span>${r.name}</span><b>${r.tool ? Math.round(100 * (1 - (inv.wear.get(r.k) || 0) / (ITEMS[r.k].uses || 1))) + '%' : r.n}</b></div>`).join('')}</div>`
        : '<div class="slotinfo">Nothing yet: break blocks to collect resources.</div>';
    };
    fillBag.push(fill);
  }
  // Craft: every recipe, what it needs and how many you have; tap to make it.
  { const panel = document.getElementById('craftPanel');
    const GROUPS = { log: b => /Log$/.test(b.name) || b.cat === 'bark', planks: b => /Plank/.test(b.name) || b.cat === 'wood', cobble: b => /Cobblestone/.test(b.name), sand: b => b.cat === 'sand' || /Sand$/.test(b.name) };
    const FUEL = ['coal', 'charcoal'];
    const groupIds = g => [...inv.blocks.keys()].filter(id => id !== BID.Torch && blockById(id) && GROUPS[g](blockById(id)));
    const have = nd => nd.item ? inv.num(nd.item) : nd.block ? inv.count(BID[nd.block]) : nd.group === 'fuel' ? FUEL.reduce((s, k) => s + inv.num(k), 0) : groupIds(nd.group).reduce((s, id) => s + inv.count(id), 0);
    // A station near you (within 4 blocks): the workbench or a furnace you placed.
    const baseName = id => { const b = blockById(id); return b ? (b.variantOf ? blockById(b.variantOf).name : b.name) : ''; };
    const near = at => { const p = locals[0]; if (!p) return false; const want = STATIONS[at], x0 = Math.floor(p.pos.x), y0 = Math.floor(p.pos.y), z0 = Math.floor(p.pos.z);
      for (let y = y0 - 2; y <= y0 + 3; y++) for (let z = z0 - 4; z <= z0 + 4; z++) for (let x = x0 - 4; x <= x0 + 4; x++) { const id = world.get(x, y, z); if (id > 0 && baseName(id) === want) return true; }
      return false; };
    const label = nd => nd.item ? ITEMS[nd.item].name.toLowerCase() : nd.block ? nd.block.toLowerCase() : { log: 'logs (any wood)', planks: 'planks (any)', cobble: 'cobblestone', sand: 'sand', fuel: 'coal or charcoal' }[nd.group];
    const owned = r => !!(r.makes && r.makes.item && ITEMS[r.makes.item].tool && inv.num(r.makes.item) > 0);
    const locked = r => (r.age || 1) > inv.age;
    const shown = r => !(r.research && r.research <= inv.age) && !(r.hatch !== undefined && !inv.num(r.needs[0].item));
    const can = (r, here = r.at ? near(r.at) : true) => here && !locked(r) && !owned(r) && r.needs.every(nd => have(nd) >= nd.n);
    const craft = (r, times = 1) => {
      let made = 0;
      for (; made < times && can(r); made++) {
        for (const nd of r.needs) {
          if (nd.item) inv.use(nd.item, nd.n);
          else if (nd.group === 'fuel') { let left = nd.n; for (const k of FUEL) while (left > 0 && inv.use(k)) left--; }
          else { let left = nd.n; for (const id of nd.block ? [BID[nd.block]] : groupIds(nd.group)) while (left > 0 && inv.take(id)) left--; }
        }
        if (r.hatch !== undefined) { const p = locals[0], d = dinos.adopt(r.hatch, p.pos.x + 2, p.pos.y, p.pos.z, p.yaw, true); inBook(SPECIES[d.sp]); sfx('big'); toast(`It hatched! ${d.name} the baby ${SPECIES[d.sp].name} follows you around. It grows up in about ${Math.round(GROW / 60)} minutes (berries make it grow faster), then you can ride it.`); break; }
        if (r.research) { inv.age = r.research; inv.save(); sfx('big'); toast(`You've reached the ${AGES[r.research]}!${r.research >= 7 ? ' Build a Launch Pad at the workbench, place it, then load it with starship parts.' : r.research >= 6 ? ' Jet engines, airframes and the jet fighter are unlocked at the workbench, jet fuel at the furnace.' : r.research >= 5 ? ' Generators, electric smelters and electric drills are unlocked at the workbench.' : r.research >= 4 ? ' Conveyor belts, loader arms, drill rigs, smelters, steam engines and assemblers are unlocked at the workbench.' : ' New recipes are unlocked.'}`); break; }
        if (r.makes.item) inv.give(r.makes.item, r.makes.n); else giveBlocks([[BID[r.makes.block], r.makes.n]]);
        goals.made(r.makes.item || r.makes.block, r.makes.n);
        skills.add('building', 1);
      }
      if (made && r.makes && r.makes.item && ITEMS[r.makes.item].tool) toHotbar(r.makes.item);
      if (made && r.makes) { sfx('click'); refreshHotbars(); toast(`Made ${made * r.makes.n > 1 ? made * r.makes.n + ' ' : ''}${r.makes.item ? ITEMS[r.makes.item].name : r.makes.block}`); }
      for (const f of fillBag) f();
    };
    // Tabs: what you can make right here, then by place; recipes more than one Age ahead stay hidden.
    // One page, no tabs: a section per place to craft (by hand, workbench, furnace, research), what you can make first.
    const SECTIONS = [['hand', 'By hand', null], ['workbench', 'Workbench', 'Wood Table Large'], ['furnace', 'Furnace', 'Furnace'], ['research', 'Research', 'Bookshelf']];
    const GROUP_ICON = { log: () => blockById(BID.Log).icon, planks: () => blockById(BID.Planks).icon, cobble: () => blockById(BID.Cobblestone).icon, sand: () => itemIcon('sand'), fuel: () => itemIcon('coal') };
    const needIcon = nd => nd.item ? itemIcon(nd.item) : nd.block ? blockById(BID[nd.block]).icon : GROUP_ICON[nd.group]();
    const sectionOf = r => r.research ? 'research' : r.at || 'hand';
    const fill = () => {
      const here = { workbench: near('workbench'), furnace: near('furnace'), research: near('research'), hand: true };
      const list = RECIPES.map((r, i) => [r, i]).filter(([r]) => shown(r) && (r.age || 1) <= inv.age + 1);
      // The Age and the way to the next one.
      const next = RECIPES.find(r => r.research === inv.age + 1);
      let agebar = '';
      if (next) { const nd = next.needs[0], h = Math.min(have(nd), nd.n); agebar = `<div class="nextage"><span>Next: <b>${AGES[next.research]}</b> · ${h} / ${nd.n} ${label(nd)}</span><div class="bar"><i style="width:${100 * h / nd.n}%"></i></div></div>`; }
      const card = ([r, i]) => {
        const at = sectionOf(r), ok = can(r, here[at]), lock = locked(r), mine = owned(r);
        const x5 = ok && r.makes && !(r.makes.item && ITEMS[r.makes.item].tool) ? `<i data-x5="${i}">×5</i>` : '';
        let icon, name;
        if (r.hatch !== undefined) { icon = texUrl('ours/items/egg'); name = `Hatch a ${SPECIES[r.hatch].name} egg`; }
        else if (r.research) { icon = itemIcon(r.needs[0].item); name = `Research the ${AGES[r.research]}`; }
        else { icon = r.makes.item ? itemIcon(r.makes.item) : blockById(BID[r.makes.block]).icon; name = (r.makes.n > 1 ? r.makes.n + ' ' : '') + (r.makes.item ? ITEMS[r.makes.item].name : r.makes.block); }
        const chips = lock ? `<span class="lock">Needs the ${AGES[r.age]}</span>` : mine ? '<span class="lock">You have one</span>'
          : r.needs.map(nd => { const h = have(nd); return `<span class="nd ${h >= nd.n ? 'y' : 'n'}" title="${label(nd)}"><img src="${needIcon(nd)}" alt="">${Math.min(h, 999)}/${nd.n}</span>`; }).join('');
        return `<button type="button" data-i="${i}" class="card ${ok ? 'ok' : ''} ${lock ? 'locked' : ''}"><img class="big" src="${icon}" alt=""><span class="cn">${name}<span class="chips">${chips}</span></span>${x5}</button>`;
      };
      panel.innerHTML = `<div class="agehead"><div class="agename">${AGES[inv.age]}</div>${agebar}</div>` + SECTIONS.map(([k, title, station]) => {
        const rs = list.filter(([r]) => sectionOf(r) === k);
        if (!rs.length) return '';
        rs.sort((a, b) => (locked(a[0]) - locked(b[0])) || (can(b[0], here[k]) - can(a[0], here[k])));
        const where = !station ? 'anywhere' : here[k] ? `<b class="at">You're at a ${k === 'research' ? 'research table' : k}</b>` : `stand by a ${station === 'Bookshelf' ? 'research table (Bookshelf)' : station === 'Wood Table Large' ? 'workbench (Wood Table Large)' : 'furnace'}`;
        return `<section class="cg ${station && !here[k] ? 'away' : ''}" data-sec="${k}"><h3>${title} <small>${where}</small></h3><div class="cards">${rs.map(card).join('')}</div></section>`;
      }).join('');
      for (const el of panel.querySelectorAll('button[data-i]')) {
        const go = e => { e.preventDefault(); e.stopPropagation(); const five = e.target.closest('[data-x5]'); craft(RECIPES[Number(el.dataset.i)], five ? 5 : 1); };
        el.addEventListener('click', go); // (click only: a drag to scroll isn't a tap)
      }
    };
    fillBag.push(fill);
  }
  tapBtn('helpBtn', () => { const d = overlay.querySelector('details.controls'); d.open = !d.open; if (d.open) d.scrollIntoView({ block: 'start', behavior: 'smooth' }); });
  { // The dino book: every species, the ones you've tamed (or hatched), and where to look for the rest.
    const bb = document.getElementById('bookBtn');
    if (bb) { for (const ev of ['click', 'touchend', 'mousedown', 'touchstart']) bb.addEventListener(ev, e => e.stopPropagation()); bb.addEventListener('click', openBook); }
    const nb = document.getElementById('newGameBtn');
    if (nb) { for (const ev of ['click', 'touchend', 'mousedown', 'touchstart']) nb.addEventListener(ev, e => e.stopPropagation()); nb.addEventListener('click', askNewGame); }
  }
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
let fsAsked = false;
function goFullscreen() {
  const el = document.documentElement, req = el.requestFullscreen || el.webkitRequestFullscreen;
  if (!req || document.fullscreenElement || document.webkitFullscreenElement || fsAsked) return;
  fsAsked = true; // (just once: the browser's "to exit full screen" banner comes with every request)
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
// --- Mining (the overhaul, phase A): hold attack on a block and it cracks, then breaks, and you get it. ---------
// How long a block takes by hand (seconds); tools (phase B) divide it, the Mining skill shortens it.
const HARD = { grass: 0.6, terrain: 0.8, sand: 0.5, gravel: 0.6, snow: 0.3, wood: 1.5, bark: 1.5, fabric: 0.4, roofing: 1.2, plaster: 1.5,
  floor: 1.5, tiles: 1.8, rock: 2.5, cobblestone: 2.2, sandstone: 2, brick: 2.5, wall: 2.5, concrete: 3, asphalt: 2.5, metal: 5, moon: 2, other: 1.5 };
const hardness = id => Math.min(3, hardRaw(id) * 0.6); // (by hand: about 2 s or less for most things; tools make it quicker)
function hardRaw(id) {
  const b = blockById(id); if (!b) return 1;
  const n = b.name;
  if (/Ore$/.test(n)) return 4;
  if (/Obsidian/.test(n)) return 15;
  if (b.shape === 'cross') return 0.15; // (plants)
  if (/Leaves|Foliage|Hedge/.test(n)) return 0.35;
  if (b.cat && HARD[b.cat] != null) return HARD[b.cat];
  if (/Dirt|Grass|Sand|Gravel|Clay|Snow|Soil|Mud/.test(n)) return 0.6;
  if (/Log|Wood|Plank|Tree|Bookshelf|Crate/.test(n)) return 1.5;
  if (/Glass|Ice|Wool|Lamp|Light|Torch/.test(n)) return 0.5;
  if (/Block$|Steel|Iron|Copper|Bronze|Gold|Tin|Diamond/.test(n)) return 5;
  return 2.5;
}
// Which tool a block wants (a pick for stone, ore and metal, an axe for wood, a shovel for soil), and the best one you
// carry for it (bare hands: 1).
function toolKind(id) {
  const b = blockById(id); if (!b) return null;
  if (b.shape === 'cross' || /Leaves|Foliage|Hedge/.test(b.name)) return null;
  if (/Log$|Plank|Wood|Tree|Bookshelf|Crate/.test(b.name) || b.cat === 'wood' || b.cat === 'bark') return 'axe';
  if (/Dirt|Grass|Sand|Gravel|Clay|Snow|Soil|Mud/.test(b.name) || ['grass', 'terrain', 'sand', 'gravel', 'snow'].includes(b.cat)) return 'shovel';
  return 'pick';
}
function bestTool(id) {
  const kind = toolKind(id); let best = null;
  if (kind) for (const [k, n] of inv.stuff) if (n > 0 && ITEMS[k] && ITEMS[k].tool === kind && (!best || ITEMS[k].power > ITEMS[best].power)) best = k;
  return best;
}
const toolPower = (p, id) => { const k = bestTool(id); return k ? ITEMS[k].power : 1; };
// Tools wear out: each block they break uses them up a little; when one is spent it breaks (craft another).
function wearTool(id) {
  const k = bestTool(id); if (!k || !ITEMS[k].uses) return;
  const used = (inv.wear.get(k) || 0) + 1;
  if (used >= ITEMS[k].uses) { inv.wear.delete(k); inv.use(k, 1); toast(`Your ${ITEMS[k].name.toLowerCase()} broke!`); sfx('break'); }
  else { inv.wear.set(k, used); if (used === Math.floor(ITEMS[k].uses * 0.9)) toast(`Your ${ITEMS[k].name.toLowerCase()} is nearly worn out`); inv.save(); }
}
const unminable = (x, y, z, id) => y <= 1 || !!(blockById(id) && blockById(id).chest) || (!quests.unlocked && sealedSet.has(`${x},${y},${z}`));
// What a broken block gives you: a resource (stone, wood, dirt, sand, gravel, clay, snow, wool, plant fibre, sticks from
// leaves, raw ore, metal bars). Blocks to build with are crafted from resources; things that do something (a workbench,
// a furnace, a barrel, a machine) come back as themselves.
const WOODY = /Plank|Wood|Parquet|Oak|Pine|Walnut|Veneer|Cherry|Cedar|Hinoki|Bamboo|Bookshelf|Crate|Barrel|Table|Cabinet/;
// The resource view (Settings, Look): every block wears the look of the resource it gives, one HD picture each, so
// you can see at a glance what breaking it gets you. Things that give themselves (machines, stations), plants, water
// and see-through blocks keep their own look.
const P_ = n => 'photo/' + n + '.webp', HD = n => 'ours/hd/' + n;
const RES_LOOK = {
  stone: { all: P_('gray_rocks') }, gravel: { all: P_('ganges_river_pebbles') }, clay: { all: P_('red_dirt_mud_01') },
  wood: { side: P_('chinese_cedar_bark'), top: P_('rough_wood') }, sand: { all: P_('sand_01') }, dirt: { all: P_('farm_soil') },
  snow: { all: P_('snow_02') }, wool: { all: 'blocks/wool_white' }, stick: { all: 'blocks/leaves' },
  coal: { all: HD('ore_coal') }, raw_copper: { all: HD('ore_copper') }, raw_iron: { all: HD('ore_iron') }, raw_gold: { all: HD('ore_gold') },
  diamond: { all: HD('ore_diamond') }, raw_titanium: { all: HD('ore_titanium') },
  iron_ingot: { all: HD('metal_iron') }, copper_ingot: { all: HD('metal_copper') }, gold_ingot: { all: HD('metal_gold') },
};
let resView = false; try { resView = localStorage.getItem('skyforge.wilds.resview') === '1'; } catch (e) { /* off */ }
function setResView(on) {
  resView = on; try { localStorage.setItem('skyforge.wilds.resview', on ? '1' : '0'); } catch (e) { /* ignore */ }
  textures.setSkin(on ? id => {
    const b = blockById(id); if (!b || b.shape === 'cross' || b.shape === 'liquid' || b.render === 'trans') return null;
    const d = dropOf(id); return d && d.item ? RES_LOOK[d.item] || null : null;
  } : null);
}
// The placement preview: a see-through block, in the colour of the one you hold, where it would go (Settings, Look).
let preview = true; try { preview = localStorage.getItem('skyforge.wilds.preview') !== '0'; } catch (e) { /* on */ }
const ghost = new THREE.Mesh(new THREE.BoxGeometry(1.01, 1.01, 1.01), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.38, depthWrite: false }));
ghost.add(new THREE.LineSegments(new THREE.EdgesGeometry(ghost.geometry), new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.8 })));
ghost.visible = false; scene.add(ghost);
function updatePreview(p) {
  const t = p.target, id = p.selected;
  const show = preview && running && t && t.n && typeof id === 'number' && id > 0 && id !== BID.Torch && inv.count(id) && !p.jet && !p.boat && !p.cart && !p.dino;
  if (!show) { ghost.visible = false; return; }
  const x = t.x + t.n[0], y = t.y + t.n[1], z = t.z + t.n[2], cur = world.get(x, y, z);
  if (cur < 0 || (cur && !isWater(cur))) { ghost.visible = false; return; }
  const c = textures.colors; ghost.material.color.setRGB(c[id * 3], c[id * 3 + 1], c[id * 3 + 2]);
  const slab = blockById(id) && blockById(id).shape === 'slab';
  ghost.scale.set(1, slab ? 0.5 : 1, 1); ghost.position.set(x + 0.5, y + (slab ? 0.25 : 0.5), z + 0.5); ghost.visible = true;
}
const KEEP = new Set(['Wood Table Large', 'Furnace', 'Bookshelf', 'Wooden Barrel', 'Torch', 'Amber Lamp', 'Rail', 'Launch Pad'].map(n => BID[n]));
function dropOf(id) {
  const b = blockById(id); if (!b) return 0;
  if (b.variantOf) return dropOf(b.variantOf);
  if (JUST_BUILD) return b.shape === 'liquid' ? 0 : id; // (just building: you get the block itself)
  if (KEEP.has(id) || factory.typeOf(id)) return id; // (things that do something: a workbench, a furnace, a machine)
  const n = b.name, c = b.cat, r = k => ({ item: k });
  if (ORE_DROPS[n]) return r(ORE_DROPS[n]);
  if (b.shape === 'liquid') return 0;
  if (/Leaves|Foliage|Hedge|Needles/.test(n)) return r('stick');
  if (b.shape === 'cross') return r('fiber');
  if (/Snow|Ice/.test(n) && !/Snowy Grass/.test(n)) return r('snow');
  if (/Wool|Fabric|Carpet/.test(n)) return r('wool');
  if (/Glass/.test(n)) return r('sand');
  if (c === 'metal' || /Steel|Iron|Metal|Copper|Bronze|Gold|Tin Block|Rust/.test(n)) return r(/Gold/.test(n) ? 'gold_ingot' : /Copper|Bronze/.test(n) ? 'copper_ingot' : 'iron_ingot');
  if (n === 'Clay' || /Clay Block/.test(n)) return r('clay');
  if (c === 'bark' || /Log$|Bark|Tree/.test(n)) return r('wood');
  if (c === 'wood' || ((c === 'floor' || c === 'tiles' || !c) && WOODY.test(n))) return r('wood');
  if (c === 'sand' || /Sand$|^Sand|Beach/.test(n)) return r('sand');
  if (c === 'gravel' || /Gravel/.test(n)) return r('gravel');
  if (/Stone|Wall|Brick|Rock|Cobble|Marble|Granite|Slate|Concrete|Tile|Plaster|Boulder|Obsidian|Lamp|Light|Crystal|Glow/.test(n)) return r('stone');
  if (c === 'grass' || c === 'terrain' || c === 'snow' || /Dirt|Grass|Mud|Soil|Moss|Ground|Forest Floor/.test(n)) return r('dirt');
  return r('stone'); // (stone of every kind: rock, bricks, walls, concrete, tiles, plaster, roofs)
}
const crackMat = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0, depthWrite: false });
const crack = new THREE.Mesh(new THREE.BoxGeometry(1.012, 1.012, 1.012), crackMat); crack.visible = false; crack.renderOrder = 3; scene.add(crack);
let touchMine = false;
// Mining, block by block (PLAN.md "Mining"): each block has health and needs a tool of at least some power.
// A swing (about 3 a second) does 20 x the power of the right tool (bare hands: 1), up to 60% more with the Mining skill.
//   plants 10, leaves 20, snow 30, dirt / sand / gravel 60, wood 240 ............ bare hands are fine
//   stone, bricks, walls 400 (300-500) .......................................... a flint pickaxe (power 2)
//   coal and copper ore 500 ............................................................ a flint pickaxe
//   iron ore 600 .............................................................. a copper pickaxe (power 3)
//   gold, diamond, titanium ore 800; metal blocks 1000; obsidian 1500 ........ an iron pickaxe (power 4.5)
function blockStats(id) {
  const b = blockById(id); if (!b) return { hp: 60, tier: 0 };
  const n = b.name, h = hardRaw(id), ore = ORE_TIER[n];
  if (b.shape === 'cross') return { hp: 10, tier: 0 };
  if (/Leaves|Foliage|Hedge|Needles/.test(n)) return { hp: 20, tier: 0 };
  if (ore) return { hp: ore >= 4.5 ? 800 : ore >= 3 ? 600 : 500, tier: ore };
  if (/Obsidian/.test(n)) return { hp: 1500, tier: 4.5 };
  if (h >= 5) return { hp: 1000, tier: 4.5 };
  if (/Snow/.test(n) && !/Snowy Grass/.test(n)) return { hp: 30, tier: 0 };
  if (h <= 0.8) return { hp: 60, tier: 0 };
  if (toolKind(id) === 'axe') return { hp: 240, tier: 0 };
  return { hp: Math.round(Math.min(500, Math.max(300, 400 + (h - 2) * 100))), tier: 2 };
}
const blockHp = id => blockStats(id).hp;
const TOOL_NEED = { 2: 'a flint pickaxe', 3: 'a copper pickaxe', 4.5: 'an iron pickaxe' };
const blockDmg = new Map(); // "x,y,z" -> { id, hp, max, at }: damaged blocks (kept 10 minutes)
setInterval(() => { const old = performance.now() - 600000; for (const [k, d] of blockDmg) if (d.at < old) blockDmg.delete(k); }, 60000);
const blockHud = mkHud('left:50%;top:calc(50% + 26px);transform:translateX(-50%);width:170px;text-align:center;color:#fff;font:700 12px system-ui;text-shadow:0 1px 2px #000');
blockHud.innerHTML = '<div></div><div style="height:6px;border-radius:4px;background:rgba(0,0,0,.5);overflow:hidden;margin-top:2px"><div style="height:100%;background:linear-gradient(#ffd06a,#d08a2a)"></div></div>'; blockHud.hidden = true;
let blockHudT = 0;
function showBlockHp(name, hp, max) { blockHud.firstChild.textContent = `${name} ${hp} / ${max}`; blockHud.lastChild.firstChild.style.width = (100 * hp / max) + '%'; blockHud.hidden = false; clearTimeout(blockHudT); blockHudT = setTimeout(() => { blockHud.hidden = true; }, 700); }
function updateMining(p, dt) {
  const held = !!(p.mineMouse || p.padMine || (p.slot === 0 && touchMine)), t = p.target;
  if (held && running && !p.dino && !p.jet && !p.boat && !p.cart) {
    const vv = vehicleInView(p);
    if (vv) {
      p.packT = (p.packT || 0) + dt; notice(`Packing up the ${ITEMS[vv.kind].name.toLowerCase()}…`);
      if (p.packT > 1.2) {
        p.packT = 0; (vv.kind === 'jet' ? jets : CART_KINDS[vv.kind] ? carts : boats).remove(vv.v); inv.give(vv.kind); toHotbar(vv.kind); refreshHotbars(); sfx('chest');
        toast(`${ITEMS[vv.kind].name} packed into your Bag${vv.v.fuel > 0 && vv.kind === 'jet' ? ' (its fuel was lost)' : ''}`);
      }
      p.mine = null; if (p.slot === 0) crack.visible = false; return;
    }
  }
  if (!held) p.packT = 0;
  const stop = () => { p.mine = null; if (p.slot === 0) crack.visible = false; };
  if (!held || !t || p.dino || p.jet || !running || creatures.list.some(c => c.hp > 0 && (!c.K.temper || c.K.temper === 'hunter' || c.angry > 0) && c.pos.distanceTo(p.pos) < 8)) return stop(); // (fighting, not mining)
  if (unminable(t.x, t.y, t.z, t.id)) { stop(); notice('That won\'t break'); return; }
  if (starship.isPad(t.x, t.y, t.z) && Object.keys(starship.st.have).length) { stop(); notice('The launch pad holds your starship'); return; }
  { const need = JUST_BUILD ? 0 : blockStats(t.id).tier; if (need && toolPower(p, t.id) < need) { stop(); notice(`Too hard: you need ${TOOL_NEED[need]}${need === 2 ? ' (craft one in your Bag: 3 flint, 2 sticks)' : ''}`); return; } }
  // Block health (as in the survival games): each swing (about 3 a second) does damage, more with a better tool; the
  // damage stays on the block if you stop.
  const key = `${t.x},${t.y},${t.z}`;
  let d = blockDmg.get(key); if (!d || d.id !== t.id) { d = { id: t.id, max: blockHp(t.id) }; d.hp = d.max; }
  p.mine = { key };
  if ((p.swingT = (p.swingT || 0) - dt) <= 0) {
    p.swingT = 0.3; d.hp -= Math.round(20 * (JUST_BUILD ? 3 : toolPower(p, t.id)) * (1 + 0.6 * skills.f('mining'))); d.at = performance.now(); blockDmg.set(key, d); sfx('tap');
  }
  const f = Math.min(1, 1 - d.hp / d.max);
  if (p.slot === 0) { crack.visible = true; crack.position.set(t.x + 0.5, t.y + 0.5, t.z + 0.5); crack.scale.setScalar(1 - 0.05 * f); crackMat.opacity = 0.12 + 0.5 * f; showBlockHp(blockById(t.id).name, Math.max(0, d.hp), d.max); }
  if (d.hp > 0) return;
  blockDmg.delete(key);
  const drop = dropOf(t.id), name = blockById(t.id).name;
  if (world.set(t.x, t.y, t.z, 0, 'local')) {
    if (t.id === BARREL) emptyBarrel(t.x, t.y, t.z);
    if (starship.isPad(t.x, t.y, t.z)) starship.removePad();
    if (factory.at(t.x, t.y, t.z)) online.factoryAct({ t: 'fr', x: t.x, y: t.y, z: t.z });
    for (const k of factory.remove(t.x, t.y, t.z)) { if (typeof k === 'string') inv.give(k); else if (k) giveBlocks([[k, 1]]); }
    // What you got, on screen: "+1 Stone (24)".
    const got = [];
    const gain = k => { inv.give(k); goals.got(k); got.push(`+1 ${ITEMS[k].name} (${inv.num(k)})`); };
    if (drop && drop.item) gain(drop.item);
    else if (drop) { giveBlocks([[drop, 1]]); got.push(`+1 ${blockById(drop).name}`); }
    if (!JUST_BUILD && (/Gravel/.test(name) && Math.random() < 0.5) || (drop && drop.item === 'stone' && Math.random() < 0.08)) gain('flint'); // (flint: from gravel, now and then from stone)
    if (/Leaves|Foliage|Hedge|Bush/.test(name) && Math.random() < 0.3) gain('berries');
    if (got.length) toast(got.join(' · '));
    skills.add('mining', hardness(t.id)); sfx('break'); wearTool(t.id);
  }
  stop();
}
// Placing: holding a block (slot 3 to 9), right-click / LT / a quick tap on MINE (or E) puts one against the face you look at.
const holdingBlock = p => !!(p.selected && p.selected !== BID.Torch && inv.count(p.selected));
function placeBlock(p) {
  if (p.jet) return false;
  if (p.selected === 'jet' && inv.num('jet')) return placeJet(p);
  if (FOOD[p.selected] && DANGER.hunger && inv.num(p.selected)) return eat(p, p.selected);
  if (BOAT_KINDS[p.selected] && inv.num(p.selected)) return placeBoat(p, p.selected);
  if (CART_KINDS[p.selected] && inv.num(p.selected)) return placeCart(p, p.selected);
  if (p.boat) return false;
  if (!holdingBlock(p) || !p.target) return false;
  const t = p.target, x = t.x + t.n[0], y = t.y + t.n[1], z = t.z + t.n[2], cur = world.get(x, y, z);
  if (cur < 0 || (cur && !isWater(cur))) return false;
  for (const q of locals) if (x + 1 > q.pos.x - 0.3 && x < q.pos.x + 0.3 && z + 1 > q.pos.z - 0.3 && z < q.pos.z + 0.3 && y + 1 > q.pos.y && y < q.pos.y + 1.8) return false; // (not inside anyone)
  let id = p.selected; const b = blockById(id);
  if (b && b.variants) { // (it faces you: front toward -z, +x, +z, -x)
    const dx = p.pos.x - (x + 0.5), dz = p.pos.z - (z + 0.5);
    id = b.variants[Math.abs(dz) > Math.abs(dx) ? (dz < 0 ? 0 : 2) : (dx > 0 ? 1 : 3)] || id;
  }
  if (id === BID.Rail && Math.abs(Math.sin(p.yaw)) > Math.abs(Math.cos(p.yaw))) id = BID['Rail EW']; // (rails run the way you face)
  if (id === BID['Launch Pad'] && starship.st.pad) { notice('You already have a launch pad (break the old one first)'); return false; }
  if (!world.set(x, y, z, id, 'local')) return false;
  if (id === BID['Launch Pad']) { starship.setPad(x, y, z); toast('Launch Pad placed: load it with starship parts (E / A / tap next to it)'); }
  if (factory.typeOf(id)) { const fx = -Math.sin(p.yaw), fz = -Math.cos(p.yaw); const d = Math.abs(fz) > Math.abs(fx) ? (fz < 0 ? 0 : 2) : (fx > 0 ? 1 : 3); factory.place(x, y, z, id, d); online.factoryAct({ t: 'fp', x, y, z, id, d }); } // (it points the way you face)
  inv.take(p.selected); refreshHotbars(); sfx('click'); skills.add('building', 0.5); goals.placed(blockById(p.selected).name);
  return true;
}
// Click: a sword blow when a foe is near (mining is holding it down: see updateMining).
function breakBlock(p) {
  if (attack(p)) return;
  if (p.target && !quests.unlocked && sealedSet.has(`${p.target.x},${p.target.y},${p.target.z}`)) notice('The great door is sealed. Bring Thrain every relic first.');
}
// Your tool in your hand (bottom right of your view): the one you've picked on the hotbar, or, while you mine, the
// best one you have for that block. It swings as you dig.
const TOOL_COLOUR = { flint: 0x74747c, copper: 0xd2773a, iron: 0xd8dde2 };
function toolMesh(k) {
  const g = new THREE.Group(), [mat, kind] = k.split('_'), wood = new THREE.MeshLambertMaterial({ color: 0x7a5230 }), head = new THREE.MeshLambertMaterial({ color: TOOL_COLOUR[mat] || 0xaaaaaa });
  const box = (w, h, d, m, x, y, z) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); g.add(o); return o; };
  box(0.045, 0.5, 0.045, wood, 0, 0, 0);
  if (kind === 'pick') { box(0.34, 0.055, 0.055, head, 0, 0.24, 0); box(0.055, 0.07, 0.055, head, -0.17, 0.2, 0); box(0.055, 0.07, 0.055, head, 0.17, 0.2, 0); }
  else if (kind === 'axe') { box(0.035, 0.17, 0.15, head, 0, 0.19, -0.08); }
  else box(0.13, 0.17, 0.025, head, 0, 0.32, 0); // (shovel)
  g.traverse(o => { if (o.material) { o.material.depthTest = false; o.renderOrder = 10; } }); // (drawn over the world: it never pokes into a wall)
  return g;
}
const held = { k: null, g: null };
function updateHeld(p) {
  if (p.slot !== 0) return;
  let k = typeof p.selected === 'string' && ITEMS[p.selected] && ITEMS[p.selected].tool ? p.selected : null;
  if (p.mine && p.target) k = bestTool(p.target.id) || k;
  if (p.dino) k = null;
  if (k !== held.k) {
    if (held.g) p.camera.remove(held.g);
    held.k = k; held.g = k ? toolMesh(k) : null;
    if (held.g) { if (!p.camera.parent) scene.add(p.camera); p.camera.add(held.g); }
  }
  if (!held.g) return;
  const sw = p.mine ? Math.sin(performance.now() / 1000 * 14) * 0.55 : 0;
  held.g.position.set(0.32, -0.32, -0.6); held.g.rotation.set(-0.45 + sw, 0.35, 0.3); held.g.scale.setScalar(0.8);
}
// Your torch: hold it (slot 1 on the hotbar) and it lights up around you. It never burns out.
function updateTorch(dt, time) {
  const p = locals[0], u = chunkUniforms.heldLight.value;
  const n = inv.count(BID.Torch);
  const lit = p && running && p.selected === BID.Torch && n > 0;
  if (lit) {
    const flick = 0.9 + 0.06 * Math.sin(time * 11.3) + 0.04 * Math.sin(time * 23.7);
    u.set(p.pos.x, p.pos.y + 1.4, p.pos.z, flick);
  } else if (p && inv.has('lantern') && (p.skyU ?? 1) < 0.45) {
    // The Everlasting Lantern: underground it glows around you like a torch that never burns out.
    u.set(p.pos.x, p.pos.y + 1.5, p.pos.z, 0.82 + 0.02 * Math.sin(time * 2.1));
  } else u.w = 0;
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
  if (treasure.open(x, y, z) < 0 || !t) { toast('An empty chest'); return; }
  skills.add('treasure', 6);
  rumble(p, 0.8, 0.8, 300);
  if (SURVIVAL) { // Survival loot: kits for your next Age (a head start on research), rare things, sometimes an egg.
    const KIT = ['', 'stone_tablet', 'copper_seal', 'gear_kit', 'valve_kit', 'flight_kit', 'star_kit'], tier = t.tier || 2, got = {};
    const add = (k, n) => { if (n > 0 && ITEMS[k]) { inv.give(k, n); got[k] = (got[k] || 0) + n; } };
    add(KIT[Math.min(6, Math.max(1, inv.age || 1))], tier >= 3 ? 2 + tier : 2);
    add('coal', 6 + Math.floor(Math.random() * 6));
    add(['iron_ingot', 'copper_ingot', 'gold_ingot', 'berries'][Math.floor(Math.random() * 4)], 3 + Math.floor(Math.random() * 4));
    if (tier >= 3) { add('diamond', 1 + Math.floor(Math.random() * 2)); add('gold_ingot', 3); }
    if (!NO_DINOS && (tier >= 3 || Math.random() < 0.25)) { const sp = SPECIES[Math.floor(Math.random() * SPECIES.length)]; add('egg_' + sp.id, 1); }
    refreshHotbars(); sfx('chest');
    toast(`${tier >= 3 ? 'A great treasure' : 'Treasure'}! ${Object.entries(got).map(([k, n]) => `${n} ${ITEMS[k].name.toLowerCase()}`).join(', ')}`);
    return;
  }
  // Prizes: health (more from richer chests, and more with Treasure Hunting), and torches from the big hoards.
  const heal = Math.min(0.8, (0.2 + 0.1 * Math.min(t.tier || 1, 5)) * (1 + 0.5 * skills.f('treasure')));
  healPlayer(p, heal);
  { // and loot: a good chance in any chest, always in a place's final one (better in bigger hoards)
    const luck = loot.stats().fx.luck || 0, lt = Math.max(0, Math.min(1, (Math.hypot(x, z) - 400) / 1200));
    const kind = siteKind(x, z), castleish = ['castle', 'ruins'].includes(kind) || mountSites(CFG.seed).some(m => Math.hypot(m.x - x, m.z - z) < 110) || coastNear(x, z, CFG.seed);
    if (!NO_GEAR && (t.tier >= 3 || Math.random() < (castleish ? 0.85 : 0.3) * (1 + luck))) {
      const r = t.tier >= 5 ? 3 : t.tier >= 4 ? Math.max(2, rollRarity(luck)) : t.tier >= 3 ? Math.max(castleish ? 2 : 1, rollRarity(luck)) : rollRarity(luck);
      loot.drop(makeItem(themedSlot(siteKind(x, z)), r, lt), x + 0.5, y + 1, z + 0.5);
    }
  }
  const blocks = []; // (no torches: yours lasts for ever)
  giveBlocks(blocks);
  const what = t.tier === 6 ? 'Supply crate' : t.tier >= 5 ? 'THE CASTLE HOARD' : t.tier >= 4 ? 'LEGENDARY TREASURE' : t.tier >= 3 ? 'A great treasure' : t.tier >= 2 ? 'Treasure' : 'A small treasure';
  const bl = blocks.slice(0, 3).map(([id, n]) => `${n} ${blockById(id).name}${n > 1 && id === BID.Torch ? 'es' : ''}`).join(', ') + (blocks.length > 3 ? ` +${blocks.length - 3} more` : '');
  toast(`${what}! +${Math.round(heal * 100)}% health${bl ? ' · ' + bl : ''}`);
  exploreMap.markers.push({ x: x + 0.5, z: z + 0.5, icon: '+' });
}
// The jet: put down on flat ground in front of you (it's about 12 long and 9 wide).
function placeJet(p) {
  const fx = -Math.sin(p.yaw), fz = -Math.cos(p.yaw), x = p.pos.x + fx * 9, z = p.pos.z + fz * 9;
  const g = jets.groundY(x, p.pos.y + 4, z, 12);
  const pts = [[0, 0], [fx * 6, fz * 6], [-fx * 5, -fz * 5], [fz * 4, -fx * 4], [-fz * 4, fx * 4]];
  const flat = isFinite(g) && pts.every(([dx, dz]) => Math.abs(jets.groundY(x + dx, g + 2, z + dz, 6) - g) <= 1)
    && pts.every(([dx, dz]) => [1, 2, 3].every(h => !jets.solid(Math.floor(x + dx), g + h, Math.floor(z + dz))));
  if (!flat) { notice('The jet needs flat, open ground in front of you (about 12 by 10 blocks)'); return false; }
  inv.use('jet'); jets.add(x, g, z, p.yaw, 0); jets.save(); refreshHotbars(); sfx('big');
  toast('Your jet is ready: walk up to it and press RIDE / F / X to get in'); return true;
}
// Carts: put one on the rail you're looking at, facing the way you face.
function placeCart(p, kind) {
  const t = p.target;
  if (!t || !isRail(t.x, t.y, t.z)) { notice('Carts go on rails: look at a rail (craft rails at the workbench in the Iron Age)'); return false; }
  const dir = ((Math.round(-p.yaw / (Math.PI / 2)) % 4) + 4) % 4;
  inv.use(kind); carts.add(kind, t.x, t.y, t.z, dir, 0); carts.save(); refreshHotbars(); sfx('click');
  toast(`${CART_KINDS[kind].name} on the rails: press RIDE / F / X to get in`); return true;
}
function enterCart(p, c) {
  c.pilot = p; p.cart = c; p.vel.set(0, 0, 0);
  toast(`In the ${c.K.name.toLowerCase()}${c.K.fuel ? ' (burns coal or charcoal from your Bag)' : ''}.` + (p.gamepadIndex !== null ? ' Stick forward / back: go · X: get out' : isTouch ? ' Stick forward / back: go · RIDE: get out' : ' W / S: go · F: get out'));
}
function exitCart(p) {
  const c = p.cart; if (!c) return;
  c.pilot = null; p.cart = null; c.v = 0; carts.save();
  const side = c.yaw + Math.PI / 2;
  for (const s of [1, -1]) {
    const x = c.pos.x + Math.cos(side) * 1.3 * s, z = c.pos.z - Math.sin(side) * 1.3 * s, g = jets.groundY(x, c.pos.y + 1.5, z, 4);
    if (isFinite(g)) { p.pos.set(x, g + 0.05, z); break; }
    if (s === -1) p.pos.set(c.pos.x, c.pos.y + 0.6, c.pos.z);
  }
  p.vel.set(0, 0, 0); toast(`Out of the ${c.K.name.toLowerCase()}: it waits here`);
}
function rideCart(p, dt, mz) {
  const c = p.cart;
  carts.drive(c, dt, mz, () => { for (const k of ['coal', 'charcoal']) if (inv.use(k)) { refreshHotbars(); return true; } notice('Out of fuel: put coal or charcoal in your Bag'); return false; });
  p.pos.set(c.pos.x, c.pos.y + 0.2, c.pos.z); p.vel.set(0, 0, 0); p.onGround = true; p.fallTop = undefined;
  const cam = p.camera; cam.position.set(c.pos.x, c.pos.y + 1.5, c.pos.z); cam.rotation.set(p.pitch, p.yaw, 0);
  updateHeld(p); p.target = raycast(cam);
  p.netT += dt; if (p.netT > 0.1) { p.netT = 0; net.onLocalPlayer({ x: p.pos.x, y: p.pos.y, z: p.pos.z, yaw: p.yaw, pitch: p.pitch }, p.slot); }
}
// Boats: put down on water in front of you (looking 2 to 7 blocks ahead).
function placeBoat(p, kind) {
  const fx = -Math.sin(p.yaw), fz = -Math.cos(p.yaw);
  for (let d = 2; d <= 7; d++) {
    const x = p.pos.x + fx * d, z = p.pos.z + fz * d, y = boats.surface(x, p.pos.y + 1, z);
    if (y === null || boats.surface(x + fx * 2, y, z + fz * 2) === null) continue;
    inv.use(kind); boats.add(kind, x, y, z, p.yaw, 0); boats.save(); refreshHotbars(); sfx('click');
    toast(`${BOAT_KINDS[kind].name} on the water: walk up and press RIDE / F / X to get in`); return true;
  }
  notice('Boats go on water: stand at the edge of a lake, river or the sea and face the water'); return false;
}
function enterBoat(p, b) {
  b.pilot = p; p.boat = b; p.vel.set(0, 0, 0); p.yaw = b.yaw;
  toast(`In the ${b.K.name.toLowerCase()}${b.K.fuel ? ' (burns coal or charcoal from your Bag)' : ''}.` + (p.gamepadIndex !== null ? ' Stick: go · right stick: steer · X: get out' : isTouch ? ' Stick: go · drag to steer · RIDE: get out' : ' W / S: go · mouse: steer · F: get out'));
}
function exitBoat(p) {
  const b = p.boat; if (!b) return;
  b.pilot = null; p.boat = null; b.v = 0; boats.save();
  // Step onto the nearest dry ground around, or into the water beside the boat.
  let best = null;
  for (let r = 1.5; r <= 5 && !best; r += 0.5) for (let a = 0; a < 16 && !best; a++) {
    const x = b.pos.x + Math.cos(a * Math.PI / 8) * r, z = b.pos.z + Math.sin(a * Math.PI / 8) * r, g = jets.groundY(x, b.pos.y + 2, z, 4);
    if (isFinite(g) && !isWater(world.get(Math.floor(x), g, Math.floor(z))) && !boats.water(Math.floor(x), g - 1, Math.floor(z))) best = [x, g, z];
  }
  if (best) p.pos.set(best[0], best[1] + 0.05, best[2]); else p.pos.set(b.pos.x + Math.cos(b.yaw) * 1.6, b.pos.y, b.pos.z - Math.sin(b.yaw) * 1.6);
  p.vel.set(0, 0, 0); toast(`Out of the ${b.K.name.toLowerCase()}: it waits here`);
}
function rideBoat(p, dt, mz) {
  const b = p.boat;
  boats.ride(b, dt, p.yaw, mz, () => { for (const k of ['coal', 'charcoal']) if (inv.use(k)) { refreshHotbars(); return true; } notice('Out of fuel: put coal or charcoal in your Bag'); return false; });
  p.pos.set(b.pos.x, b.pos.y - 0.2, b.pos.z); p.vel.set(0, 0, 0); p.onGround = true; p.fallTop = undefined;
  const cam = p.camera; cam.position.set(b.pos.x + Math.sin(b.yaw) * 1.7, b.pos.y + 1.6, b.pos.z + Math.cos(b.yaw) * 1.7); // (sitting at the back: you see the front of your boat) cam.rotation.set(p.pitch, p.yaw, 0);
  updateHeld(p); p.target = raycast(cam);
  p.netT += dt; if (p.netT > 0.1) { p.netT = 0; net.onLocalPlayer({ x: p.pos.x, y: p.pos.y, z: p.pos.z, yaw: p.yaw, pitch: p.pitch }, p.slot); }
}
// Packing up: hold MINE while looking at your jet or boat (close by) to put it back in your Bag.
function vehicleInView(p) {
  const fx = -Math.sin(p.yaw), fz = -Math.cos(p.yaw);
  let best = null, bd = 9;
  for (const [v, kind, r] of [...jets.list.map(j => [j, 'jet', 9]), ...boats.list.map(b => [b, b.kind, 5]), ...carts.list.map(c => [c, c.kind, 4])]) {
    if (v.pilot) continue;
    const dx = v.pos.x - p.pos.x, dz = v.pos.z - p.pos.z, d = Math.hypot(dx, dz);
    if (d < r && d < bd && (d < 2 || (dx * fx + dz * fz) / d > 0.8) && Math.abs(v.pos.y - p.pos.y) < 4) { bd = d; best = { v, kind }; }
  }
  return best;
}
function enterJet(p, j) {
  j.pilot = p; p.jet = j; p.vel.set(0, 0, 0); p.yaw = j.yaw; p.pitch = 0;
  let cans = 0; while (j.fuel + JET.perCan <= JET.fuelMax && inv.use('jet_fuel')) { j.fuel += JET.perCan; cans++; }
  if (cans) refreshHotbars();
  toast((j.fuel > 0 ? `In the jet${cans ? ` (filled up with ${cans} jet fuel)` : ''}.` : 'No fuel! Make jet fuel at a furnace.')
    + (p.gamepadIndex !== null ? ' Stick forward: faster · right stick: steer · X: get out' : isTouch ? ' Stick forward: faster · drag to steer · RIDE: get out' : ' W: faster · S: slower · mouse: steer · F: get out'));
}
function exitJet(p) {
  const j = p.jet; if (!j) return;
  if (!j.ground || j.v > 4) { notice('Land and stop first (slow down with S / stick back)'); return; }
  j.pilot = null; p.jet = null; j.throttle = 0; jets.save();
  p.pos.set(j.pos.x + Math.cos(j.yaw) * 5.5, j.pos.y + 0.1, j.pos.z - Math.sin(j.yaw) * 5.5); p.vel.set(0, 0, 0);
  p.avatar.group.visible = true; if (held.g) held.g.visible = true; toast('Out of the jet: it stays here');
}
function flyJet(p, dt, mz) {
  const j = p.jet;
  if (j.fuel <= 0 && inv.use('jet_fuel')) { j.fuel += JET.perCan; refreshHotbars(); toast('Jet fuel topped up from your Bag'); }
  else if (j.fuel <= 0 && j.throttle > 0) toast('Out of fuel: glide down and land!');
  const r = jets.fly(j, dt, p.yaw, p.pitch, mz);
  if (r === 'crash') {
    sfx('big'); hurtPlayer(p, maxHp() * 0.25); toast('Crash! Land slowly with the nose up a little.');
    if (!(p.hp > 0)) { j.pilot = null; p.jet = null; p.avatar.group.visible = true; if (held.g) held.g.visible = true; jets.save(); return; }
  }
  p.pos.copy(j.pos); p.vel.set(0, 0, 0); p.onGround = true; p.fallTop = undefined;
  const cp = Math.cos(p.pitch), cam = p.camera;
  cam.position.set(j.pos.x + Math.sin(p.yaw) * cp * 16, j.pos.y + 4.5 - Math.sin(p.pitch) * 16, j.pos.z + Math.cos(p.yaw) * cp * 16);
  if (j.ground) cam.position.y = Math.max(cam.position.y, j.pos.y + 1.5);
  cam.rotation.set(p.pitch, p.yaw, 0);
  p.avatar.group.visible = false; if (held.g) held.g.visible = false;
  p.target = null;
  p.netT += dt; if (p.netT > 0.1) { p.netT = 0; net.onLocalPlayer({ x: p.pos.x, y: p.pos.y, z: p.pos.z, yaw: p.yaw, pitch: p.pitch }, p.slot); }
}
// A baby dinosaur can't be ridden yet: berries help it grow (each one: a tenth of the way).
function feedBaby(d) {
  const pct = () => Math.floor(d.grow * 100);
  if (!inv.use('berries')) { notice(`${d.name} is still a baby (${pct()}% grown): it grows by itself, or feed it berries`); return; }
  d.grow = Math.min(0.999, d.grow + 0.1); refreshHotbars(); sfx('coin'); toast(`${d.name} loved the berries! ${pct()}% grown`);
}
// Riding: F / X / RIDE next to one of your dinosaurs gets on; again gets off, and it stays right there.
function toggleMount(p) {
  if (p.jet) { exitJet(p); return; }
  if (p.boat) { exitBoat(p); return; }
  if (p.cart) { exitCart(p); return; }
  if (!p.dino) { const c = carts.nearest(p.pos, 3); if (c && !dinos.nearest(p.pos, 3)) { enterCart(p, c); return; } }
  if (!p.dino) { const b = boats.nearest(p.pos, 4.5); if (b && !dinos.nearest(p.pos, 4)) { enterBoat(p, b); return; } }
  if (!p.dino) { const j = jets.nearest(p.pos, 8); if (j && !dinos.nearest(p.pos, 5)) { enterJet(p, j); return; } }
  if (p.dino) {
    const d = p.dino; p.dino = null; p.mount = null; dinos.park(d, p.pos, p.yaw);
    toast(`${d.name} waits here for you and ${jobName(SPECIES[d.sp])}`); return;
  }
  const d = dinos.nearest(p.pos, 5);
  if (!d) {
    notice(dinos.list.length ? 'Your dinosaur is somewhere else: find D on your map (M / D-pad ←)' : NO_DINOS ? 'Nothing to ride here: walk up to your jet, boat or cart' : 'Nothing to ride here: tame a wild dinosaur with berries (hold A next to one), or walk up to your jet, boat or cart');
    return;
  }
  if (d.grow !== undefined) { feedBaby(d); return; }
  const sp = SPECIES[d.sp];
  if (d.bag && Object.keys(d.bag).length) { // (collect what it gathered while it waited)
    const got = Object.entries(d.bag); for (const [k, n] of got) inv.give(k, n); d.bag = {}; refreshHotbars(); sfx('chest');
    toast(`${d.name} gathered: ${got.map(([k, n]) => `${n} ${ITEMS[k].name.toLowerCase()}`).join(', ')}`);
  }
  d.rider = p; p.dino = d; p.mount = 'dino'; p.sneakToggle = false; p.flying = false;
  p.pos.set(d.x, d.y + 0.05, d.z); p.yaw = d.yaw; p.vel.set(0, 0, 0);
  if (sp.fly) { toast(`${d.name} the ${sp.name}: JUMP to take off, it flies where you look · forward to go, hold JUMP to climb, let go to glide down`); return; }
  toast(`${d.name} the ${sp.name}${p.gamepadIndex !== null ? ' · RT bite · X get off' : isTouch ? ' · MINE to bite · RIDE to get off' : ' · click to bite · F get off'}`);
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
    <img src="${music.coverOf(t.id)}" alt=""><span class="mt">${t.title}</span><span class="mm">${t.mood}</span><span class="eq">playing</span></button>`).join('');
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
  const sw = { swPreview: () => preview, swResView: () => resView, swRaid: () => DANGER.raid, swHunger: () => DANGER.hunger, swMusic: () => music.mode !== 'off', swSfx: () => soundOn.sfx, swAmb: () => soundOn.ambience, swRoar: () => soundOn.roar };
  const sync = () => { for (const [id, get] of Object.entries(sw)) { const el = document.getElementById(id); if (el) el.checked = get(); } };
  window.__syncSound = sync; sync();
  for (const id of Object.keys(sw)) {
    const el = document.getElementById(id); if (!el) continue;
    for (const ev of ['click', 'touchend', 'mousedown', 'touchstart']) el.parentNode.addEventListener(ev, e => e.stopPropagation());
    el.addEventListener('change', () => {
      if (id === 'swMusic') music.choose(el.checked ? 'auto' : 'off');
      else if (id === 'swResView') { setResView(el.checked); sfx('click'); }
      else if (id === 'swPreview') { preview = el.checked; try { localStorage.setItem('skyforge.wilds.preview', preview ? '1' : '0'); } catch (err) { /* ignore */ } sfx('click'); }
      else if (id === 'swRaid' || id === 'swHunger') { DANGER[id === 'swRaid' ? 'raid' : 'hunger'] = el.checked; if (el.checked && id === 'swHunger') DANGER.food = Math.max(DANGER.food, 60); saveDanger(); sfx('click'); }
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

// --- Barrels: storage you craft and place. Look at one and press E / A / tap: the menu opens with its contents at the
// top; tap anything to move all of it between the barrel and your bag. Breaking a barrel gives you what was in it. ---
const BARREL = BID['Wooden Barrel'], BARRELS_KEY = 'skyforge.wilds.barrels.v1';
const barrels = new Map(Object.entries((await store.get(BARRELS_KEY)) || {})); // "x,y,z" -> { b: [[block id, n]], s: [[item, n]] }
const saveBarrels = () => store.set(BARRELS_KEY, Object.fromEntries(barrels));
const isBarrel = p => !!(p.target && p.target.id === BARREL && p.target.dist < 6);
let barrelAt = null;
function openBarrel(p) {
  barrelAt = `${p.target.x},${p.target.y},${p.target.z}`;
  if (running) pause();
  drawBarrel();
}
function drawBarrel() {
  const el = document.getElementById('barrelPanel');
  if (!barrelAt) { el.hidden = true; return; }
  const box = barrels.get(barrelAt) || { b: [], s: [] };
  const cell = (side, kind, k, n) => {
    const icon = kind === 'b' ? `<img src="${blockById(k).icon}" alt="">` : `<img src="${itemIcon(k)}" alt="">`, name = kind === 'b' ? blockById(k).name : ITEMS[k].name;
    return `<button type="button" data-side="${side}" data-kind="${kind}" data-k="${k}">${icon}<span>${name}</span><b>×${n}</b></button>`;
  };
  const mine = [...[...inv.blocks].filter(([id, n]) => id !== BID.Torch && n > 0 && blockById(id)).map(([id, n]) => cell('bag', 'b', id, n)),
    ...[...inv.stuff].filter(([k, n]) => n > 0 && ITEMS[k] && !ITEMS[k].tool).map(([k, n]) => cell('bag', 's', k, n))];
  const its = [...box.b.filter(([id]) => blockById(id)).map(([id, n]) => cell('barrel', 'b', id, n)), ...box.s.filter(([k]) => ITEMS[k]).map(([k, n]) => cell('barrel', 's', k, n))];
  el.innerHTML = `<h2>In the barrel</h2><div class="grid">${its.join('') || '<div class="none">Empty: tap something in your bag to put it in.</div>'}</div>
    <h2>In your bag</h2><div class="grid">${mine.join('') || '<div class="none">Nothing to store.</div>'}</div>`;
  el.hidden = false;
  for (const b of el.querySelectorAll('button')) {
    const go = e => { e.preventDefault(); e.stopPropagation(); moveBarrel(b.dataset.side, b.dataset.kind, b.dataset.kind === 'b' ? Number(b.dataset.k) : b.dataset.k); };
    b.addEventListener('click', go); // (click only: a drag to scroll isn't a tap)
  }
}
function moveBarrel(side, kind, k) {
  const box = barrels.get(barrelAt) || { b: [], s: [] }; barrels.set(barrelAt, box);
  const list = box[kind], i = list.findIndex(e => e[0] === k);
  if (side === 'bag') { // into the barrel: all of it
    const n = kind === 'b' ? inv.count(k) : inv.num(k); if (!n) return;
    if (kind === 'b') { inv.blocks.delete(k); inv.save(); } else inv.use(k, n);
    if (i >= 0) list[i][1] += n; else list.push([k, n]);
  } else { // out of the barrel
    if (i < 0) return; const n = list[i][1]; list.splice(i, 1);
    if (kind === 'b') giveBlocks([[k, n]]); else inv.give(k, n);
  }
  saveBarrels(); refreshHotbars(); sfx('click'); drawBarrel();
}
// A barrel broken: what was in it comes back to you.
function emptyBarrel(x, y, z) {
  const key = `${x},${y},${z}`, box = barrels.get(key); if (!box) return;
  for (const [id, n] of box.b) giveBlocks([[id, n]]);
  for (const [k, n] of box.s) inv.give(k, n);
  barrels.delete(key); saveBarrels();
}
// The factory: belts, arms, drills and smelters (see engine/factory.js). Barrels feed it and take from it.
// What assemblers can make: the workbench recipes made only of items and blocks (no "any planks" groups).
const ASSEMBLY = RECIPES.filter(r => r.makes && !r.research && r.at !== 'furnace' && r.needs.every(nd => nd.item || nd.block))
  .map(r => ({ age: r.age || 1, label: r.makes.item ? ITEMS[r.makes.item].name : r.makes.block,
    makes: r.makes.item ? { item: r.makes.item, n: r.makes.n } : { block: BID[r.makes.block], n: r.makes.n },
    needs: r.needs.map(nd => (nd.item ? { item: nd.item, n: nd.n } : { block: BID[nd.block], n: nd.n })) }));
const factory = new Factory({ scene, recipes: ASSEMBLY, hooks: {
  oreUnder: (x, y, z) => { const b = blockById(world.get(x, y, z)); return (b && ORE_DROPS[b.name]) || null; },
  isWater: (x, y, z) => { const id = world.get(x, y, z); return id > 0 && isWater(id); },
  put: (x, y, z, k) => {
    if (world.get(x, y, z) === BID.Bookshelf) return feedResearch(k); // (a research table: kits go into the next Age)
    if (world.get(x, y, z) !== BARREL) return false;
    const key = `${x},${y},${z}`, box = barrels.get(key) || { b: [], s: [] }, list = box[typeof k === 'string' ? 's' : 'b'], e = list.find(q => q[0] === k);
    if (e) e[1]++; else list.push([k, 1]);
    barrels.set(key, box); saveBarrels(); if (barrelAt === key) drawBarrel(); return true;
  },
  take: (x, y, z) => {
    if (world.get(x, y, z) !== BARREL) return null;
    const key = `${x},${y},${z}`, box = barrels.get(key); if (!box) return null;
    for (const kind of ['s', 'b']) { const e = box[kind].find(q => q[1] > 0); if (e) { const k = e[0]; if (--e[1] <= 0) box[kind].splice(box[kind].indexOf(e), 1); saveBarrels(); if (barrelAt === key) drawBarrel(); return k; } }
    return null;
  },
} });
window.Game.factory = factory; window.Game.goals = goals; window.Game.jets = jets; window.Game.toggleMount = toggleMount; window.Game.placeJet = placeJet; window.Game.boats = boats; if (NO_MUSIC) { const mb = document.getElementById('musicBtn'); if (mb) mb.hidden = true; const ms = document.getElementById('swMusic'); if (ms) ms.closest('label').hidden = true; } if (NO_DINOS) { const bb = document.getElementById('bookBtn'); if (bb) bb.hidden = true; const r = document.getElementById('swRaid'); if (r) r.closest('label').hidden = true; } window.Game.toHotbar = toHotbar; window.Game.refreshHotbars = refreshHotbars; window.Game.setResView = setResView; if (resView) setResView(true); window.Game.blockStats = blockStats; window.Game.daySky = daySky; window.Game.DANGER = DANGER; window.Game.eat = eat; window.Game.openBook = openBook; window.Game.openChest = openChest; window.Game.starship = starship; window.Game.useStarship = useStarship; window.Game.carts = carts; window.Game.placeCart = placeCart; window.Game.SPECIES = SPECIES; window.Game.feedBaby = feedBaby; window.Game.placeBoat = placeBoat; window.Game.openPlaytest = openPlaytest; window.Game.PLAYTEST = PLAYTEST; window.Game.dropOf = dropOf;
// Blocks carried from before resources came in: turned into what they're made of (the useful things stay as they are).
{ let moved = 0; for (const [id, n] of [...inv.blocks]) { if (id === BID.Torch) continue; const d = dropOf(id); if (d && d.item) { inv.blocks.delete(id); inv.stuff.set(d.item, inv.num(d.item) + n); moved += n; } } if (moved) inv.save(); }
// Research by machine: kits a belt or arm brings to a research table count toward the next Age, which comes by itself
// once there are enough.
function feedResearch(k) {
  const r = RECIPES.find(q => q.research === inv.age + 1); if (!r) return false;
  const nd = r.needs.find(q => q.item === k); if (!nd) return false;
  inv.give(k); // (they go into your research: the same as bringing them yourself)
  if (r.needs.every(q => inv.num(q.item) >= q.n)) {
    for (const q of r.needs) inv.use(q.item, q.n);
    inv.age = r.research; inv.save(); sfx('big'); toast(`Your factory has researched the ${AGES[r.research]}!`);
  }
  return true;
}
// Looking at a machine: E / A / tap fuels a steam engine or loads a smelter from your bag, or sets an assembler's recipe.
const machineAt = p => { const t = p.target; if (!t || t.dist > 6) return null; const e = factory.at(t.x, t.y, t.z); return e && ['engine', 'gen', 'smelter', 'esmelter', 'assembler'].includes(e.t) ? e : null; };
function useMachine(p) {
  const e = machineAt(p); if (!e) return false;
  const load = (k, max, room) => { let n = 0; while (n < max && room() && inv.use(k)) { factory.accept(e.x, e.y, e.z, k); online.factoryAct({ t: 'fa', x: e.x, y: e.y, z: e.z, k }); n++; } return n; };
  if (e.t !== 'assembler') {
    let n = 0;
    if (e.t !== 'esmelter') for (const k of ['coal', 'charcoal']) n += load(k, 10, () => e.fuel < 10);
    if (e.t === 'smelter' || e.t === 'esmelter') for (const k of ['raw_copper', 'raw_iron', 'raw_gold']) n += load(k, 10, () => Object.values(e.ore).reduce((a, b) => a + b, 0) < 10);
    toast(n ? `Loaded ${n} into the ${({ engine: 'steam engine', gen: 'generator', smelter: 'smelter', esmelter: 'electric smelter' })[e.t]}` : e.t === 'engine' || e.t === 'gen' ? 'No coal or charcoal in your bag' : 'Nothing in your bag for it (raw ore' + (e.t === 'smelter' ? ', coal or charcoal)' : ')'));
  } else {
    const list = factory.recipes.map((r, i) => [r, i]).filter(([r]) => r.age <= inv.age);
    const at = list.findIndex(([, i]) => i === e.r), next = list[(at + 1) % list.length];
    e.r = next ? next[1] : -1; e.in = {}; e.timer = 0; factory.saveT = 1; online.factoryAct({ t: 'fc', x: e.x, y: e.y, z: e.z, r: e.r });
    toast(next ? `Assembler: making ${next[0].label} (${next[0].needs.map(nd => nd.n + ' ' + (nd.item ? ITEMS[nd.item].name.toLowerCase() : blockById(nd.block).name.toLowerCase())).join(', ')})` : 'No recipes yet');
  }
  sfx('click'); return true;
}
function useAction(p) {
  if (starship.launch) return;
  if (!p.jet && !p.dino && !p.boat && !p.cart && starship.near(p.pos)) { useStarship(p); return; }
  if (!p.jet && !p.dino && nearPlaytest(p)) { openPlaytest(p); return; }
  if (p.jet || p.boat || p.cart || (!p.dino && (dinos.nearest(p.pos, 5) || jets.nearest(p.pos, 8) || boats.nearest(p.pos, 4.5) || carts.nearest(p.pos, 3)))) { toggleMount(p); return; }
  { const f = townsfolk.nearest(p); if (f) { townsfolk.talk(f, p); return; } }
  if (startTame(p)) return;
  if (feed(p)) return;
  if (targetIsChest(p)) { openChest(p); return; }
  if (isBarrel(p)) { openBarrel(p); return; }
  if (useMachine(p)) return;
  placeBlock(p);
}
// Taming: wear a wild dinosaur down (a raptor below a quarter of its health, the tyrannosaurus below a sixth), then
// stay beside it for two seconds (E / A / tap). It joins your dinosaurs. Being hit or walking off breaks it.
function tameable(p) {
  if (p.dino || online.isGuest()) return null; // (online, only the host can tame: the wild ones live in the host's game)
  let best = null, bd = 4.5;
  for (const c of creatures.list) {
    if (c.hp <= 0 || c.K.dino === undefined || c.hp > c.maxHp * (c.K.boss ? 0.16 : 0.25)) continue;
    const d = Math.hypot(c.pos.x - p.pos.x, c.pos.z - p.pos.z) - c.K.size; if (d < bd) { bd = d; best = c; }
  }
  return best;
}
// Taming plant-eaters: feed one berries (walk up slowly: sneak near the shy ones). Each one fed earns its trust; the
// bigger it is, the more it takes. Once it trusts you, it's yours.
function feedable(p) {
  if (p.dino || online.isGuest()) return null;
  let best = null, bd = 4.5;
  for (const c of creatures.list) { if (c.hp <= 0 || c.K.diet !== 'plant') continue; const d = Math.hypot(c.pos.x - p.pos.x, c.pos.z - p.pos.z) - c.K.size; if (d < bd) { bd = d; best = c; } }
  return best;
}
const trustNeed = c => Math.max(1, Math.round(c.maxHp / 80));
function feed(p) {
  const c = feedable(p); if (!c) return false;
  if (!inv.use('berries')) { notice(`It eats berries: pick some from leaves and bushes`); return true; }
  c.trust = (c.trust || 0) + 1; c.angry = 0; c.flee = null; creatures.floatNum(c.pos, '+trust', '#ff7aa8', true); sfx('click');
  if (c.trust >= trustNeed(c)) adoptWild(c);
  return true;
}
// The dino book (see openBook): a species counts once you've tamed or hatched one.
const bookEl = mkHudTop('inset:0;z-index:45;overflow:auto;background:#0a0c12;color:#fff;font:15px system-ui;padding:20px 16px;pointer-events:auto');
const ISLE_KINDS = ['pteranodon', 'quetzal', 'compy', 'dilo', 'ankylo'], HIGH_KINDS = ['mammoth', 'rhino', 'ankylo', 'styraco', 'pachy', 'direwolf', 'allo', 'quetzal'];
function inBook(sp) {
  const st = goals.st; st.species = st.species || {};
  if (st.species[sp.id]) return;
  st.species[sp.id] = 1; goals.save();
  const n = Object.keys(st.species).length; toast(`New in your dino book: the ${sp.name}! (${n} of ${SPECIES.length})`);
}
// New game: asks first (it can't be undone), offers a backup file, then wipes the progress and starts again.
function askNewGame() {
  const B = (id, text, bg) => `<button type="button" id="${id}" style="display:block;width:100%;font:700 17px system-ui;padding:12px;margin-top:10px;border-radius:12px;border:0;background:${bg};color:#222">${text}</button>`;
  bookEl.innerHTML = `<div style="max-width:420px;margin:12vh auto 0;text-align:center"><div style="font:900 28px system-ui;color:#ffcf4a">Start a new game?</div>
    <p>This erases your world: everything you built and broke, your Bag, your dinosaurs, your factory, your goals and Ages. It can't be undone. Your settings stay.</p>
    ${B('ngBackup', 'Save a backup file first', '#9fd0ff')}${B('ngYes', 'Yes, start a new game', '#ff8a6a')}${B('ngNo', 'Cancel', '#ffcf4a')}</div>`;
  bookEl.hidden = false;
  bookEl.querySelector('#ngBackup').onclick = () => { exportSave(); toast('Backup saved to your downloads'); };
  bookEl.querySelector('#ngNo').onclick = () => { bookEl.hidden = true; };
  bookEl.querySelector('#ngYes').onclick = async () => { await markNewGame(); location.reload(); };
}
function openBook() {
  const st = goals.st; st.species = st.species || {};
  for (const d of dinos.list) st.species[SPECIES[d.sp].id] = 1; // (ones you had before the book)
  const where = sp => sp.swimmer ? 'in deep water' : [ISLE_KINDS.includes(sp.id) && 'on the volcano island', HIGH_KINDS.includes(sp.id) && 'high in the mountains', !HIGH_KINDS.includes(sp.id) && !ISLE_KINDS.includes(sp.id) && 'in the valley'].filter(Boolean).join(' or ');
  const n = SPECIES.filter(sp => st.species[sp.id]).length;
  bookEl.innerHTML = `<div style="max-width:640px;margin:0 auto"><div style="font:900 28px system-ui;color:#ffcf4a">Dino book: ${n} of ${SPECIES.length}</div>
    <p style="opacity:.8">Tame them with berries, or hatch their eggs (from nests by the herds, and castle treasure).</p>
    <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(180px,1fr));gap:8px;margin:12px 0">${SPECIES.map(sp => st.species[sp.id]
      ? `<div style="padding:8px 10px;border-radius:10px;background:#1f3a24"><b>${sp.name}</b><br><small>${HUNTERS.has(sp.id) ? 'hunter' : sp.fly ? 'flyer' : sp.swimmer ? 'swimmer' : 'plant-eater'} · ${jobName(sp)}</small></div>`
      : `<div style="padding:8px 10px;border-radius:10px;background:#22252c;opacity:.75"><b>?</b><br><small>Look ${where(sp)}</small></div>`).join('')}</div>
    <button type="button" id="bookClose" style="font:700 17px system-ui;padding:10px 26px;border-radius:12px;border:0;background:#ffcf4a;color:#222">Close</button></div>`;
  bookEl.hidden = false; bookEl.openT = performance.now();
  bookEl.querySelector('#bookClose').onclick = () => { bookEl.hidden = true; };
}
function adoptWild(c) {
  const d = dinos.adopt(c.K.dino, c.pos.x, c.pos.y, c.pos.z, c.yaw); inBook(SPECIES[d.sp]);
  creatures.removeBody(c); c.hp = 0; c.dead = 9; creatures.list = creatures.list.filter(x => x !== c); if (c.camp) c.camp.members = c.camp.members.filter(x => x !== c);
  toast(`You tamed a ${SPECIES[d.sp].name}! ${d.name} is yours now (F / X / RIDE to ride)`); sfx('big'); goals.tamed();
}
function startTame(p) { if (p.tame) return true; const c = tameable(p); if (!c) return false; p.tame = { c, t: 0 }; sfx('click'); return true; }
function updateTame(p, dt) {
  const T = p.tame; if (!T) return;
  const c = T.c;
  if (c.hp <= 0 || Math.hypot(c.pos.x - p.pos.x, c.pos.z - p.pos.z) > 6 + c.K.size) { p.tame = null; notice('Taming broken'); return; }
  c.stun = Math.max(c.stun, 0.3); c.wind = 0; // (it holds still while you calm it)
  if ((T.t += dt) < 2) return;
  p.tame = null;
  const d = dinos.adopt(c.K.dino, c.pos.x, c.pos.y, c.pos.z, c.yaw); inBook(SPECIES[d.sp]);
  creatures.removeBody(c); c.hp = 0; c.dead = 9; creatures.list = creatures.list.filter(x => x !== c);
  toast(`You tamed a ${SPECIES[d.sp].name}! ${d.name} is yours now (F / X / RIDE to ride)`); sfx('big'); goals.tamed();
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
  if ((now.some(Boolean) || gp.axes.some(a => Math.abs(a) > 0.35)) && !usingPad) { usingPad = true; document.body.style.cursor = 'none'; }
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
// Playing with a controller: the mouse isn't grabbed (so the browser's "press Esc to show your cursor" never shows).
let usingPad = false;
function requestLock() {
  if (usingPad || isTouch || pointerLockFailed || !canvas.requestPointerLock || document.pointerLockElement === canvas) return;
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
  if (bagEl) bagEl.hidden = true;
  barrelAt = null; document.getElementById('barrelPanel').hidden = true;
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
  overlay.classList.remove('hidden'); overlay.classList.add('paused');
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
  usingPad = false;
  if (bagEl && !bagEl.hidden && (e.code === 'KeyI' || e.code === 'Escape') && !e.repeat) { closeBag(); return; }
  if (e.code === 'Tab' || e.code === 'Space') e.preventDefault();
  keys.add(e.code);
  if (!running || !locals[0]) return;
  if (skills.isOpen) { if (['Escape', 'KeyK', 'KeyE', 'Enter'].includes(e.code)) skills.close(); return; }
  if (loot.isOpen) {
    if (['Escape', 'KeyI', 'KeyE'].includes(e.code)) loot.close();
    else if (e.code === 'ArrowUp' || e.code === 'KeyW') loot.move(-1);
    else if (e.code === 'ArrowDown' || e.code === 'KeyS') loot.move(1);
    else if (e.code === 'ArrowLeft' || e.code === 'KeyA') loot.tab(-1);
    else if (e.code === 'ArrowRight' || e.code === 'KeyD') loot.tab(1);
    else if (e.code === 'Enter' || e.code === 'Space') loot.use();
    else if (e.code === 'KeyX' || e.code === 'Delete') loot.toss();
    return;
  }
  if (e.code === 'KeyI' && !e.repeat) { openBag(); return; }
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
  if (e.code === 'KeyM') toggleMap();
  if (e.code === 'KeyH') goHome(locals[0]);
  if (e.code === 'F3') { e.preventDefault(); document.body.classList.toggle('debug'); }
  if (e.code === 'KeyE') { const n = quests.nearNpc(locals[0]); if (n) quests.talk(n, locals[0]); else useAction(locals[0]); }
  if (/^Digit[1-9]$/.test(e.code)) selectSlot(locals[0], (locals[0].hbStart || 0) + Number(e.code.slice(5)) - 1);
});
addEventListener('keyup', e => keys.delete(e.code));
addEventListener('blur', () => keys.clear());

let dragging = false, dragMoved = 0, lastX = 0, lastY = 0;
canvas.addEventListener('contextmenu', e => e.preventDefault());
canvas.addEventListener('mousedown', e => {
  if (!running || isTouch) return;
  const p = locals[0];
  if (document.pointerLockElement === canvas) { if (e.button === 0) { breakBlock(p); p.mineMouse = true; } if (e.button === 2) placeBlock(p); return; }
  if (!pointerLockFailed) { requestLock(); return; }
  // Fallback (no pointer lock): drag to look, click to act
  dragging = true; dragMoved = 0; lastX = e.clientX; lastY = e.clientY;
  if (e.button === 0) p.mineMouse = true;
  if (e.button === 2) placeBlock(p);
});
addEventListener('mouseup', e => { if (e.button === 2 && locals[0]) locals[0].blockMouse = false; if (e.button === 0 && locals[0]) locals[0].mineMouse = false; if (dragging && e.button === 0 && dragMoved < 6) breakBlock(locals[0]); dragging = false; });
addEventListener('mousemove', e => {
  if (Math.abs(e.movementX) + Math.abs(e.movementY) > 4 && usingPad) { usingPad = false; document.body.style.cursor = ''; }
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
let touchSneak = false, touchRun = false;
bindBtn('bSneak', () => { touchSneak = !touchSneak; if (touchSneak) { touchRun = false; document.getElementById('bRun').classList.remove('on'); } toast(touchSneak ? 'Sneaking' : 'Not sneaking'); });
let mineDownT = 0;
bindBtn('bBreak', () => { breakBlock(locals[0]); touchMine = true; mineDownT = performance.now(); }, () => { touchMine = false; if (performance.now() - mineDownT < 250) placeBlock(locals[0]); }); // (hold to mine; a quick tap with a block in hand places it)
bindBtn('bMenu', () => pause());
bindBtn('bRide', () => toggleMount(locals[0]));
// RUN: tap once to run (on foot or riding), tap again to stop. Nothing to hold down.
bindBtn('bRun', () => { touchRun = !touchRun; if (touchRun) touchSneak = false; document.getElementById('bRun').classList.toggle('on', touchRun); toast(touchRun ? 'Running' : 'Walking'); });
setInterval(() => document.body.classList.toggle('hasride', dinos.list.length > 0), 1000);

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
  if (p.slot === 0 && loot.isOpen) {
    mx = 0; mz = 0; jump = false;
    if (pad) { const { pressed } = pad; if (pressed(PAD.UP)) loot.move(-1); if (pressed(PAD.DOWN)) loot.move(1); if (pressed(PAD.LB) || pressed(PAD.LEFT)) loot.tab(-1); if (pressed(PAD.RB) || pressed(PAD.RIGHT)) loot.tab(1); if (pressed(PAD.A)) loot.use(); if (pressed(PAD.X)) loot.toss(); if (pressed(PAD.B) || pressed(PAD.VIEW) || pressed(PAD.MENU)) loot.close(); }
  } else if (p.slot === 0 && skills.isOpen) {
    mx = 0; mz = 0; jump = false;
    if (pad) { const { pressed } = pad; if (pressed(PAD.B) || pressed(PAD.A) || pressed(PAD.Y)) skills.close(); else if (pressed(PAD.RB)) { skills.close(); openBag(); } } // (RB: back to the Bag)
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
      if (pressed(PAD.B) || pressed(PAD.LEFT)) { exploreMap.lastPad = true; closeMap(1); }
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
    if (pressed(PAD.A) && !p.jet && !p.dino && nearPlaytest(p)) { openPlaytest(p); return; }
    if (pressed(PAD.A) && !p.jet && !p.dino && !p.boat && !p.cart && starship.near(p.pos)) { useStarship(p); return; }
    if (pressed(PAD.A) && (p.jet || p.boat || p.cart || (!p.dino && (dinos.nearest(p.pos, 5) || jets.nearest(p.pos, 8) || boats.nearest(p.pos, 4.5) || carts.nearest(p.pos, 3))))) { toggleMount(p); return; }
    if (pressed(PAD.A)) { const f = townsfolk.nearest(p); if (f) { townsfolk.talk(f, p); return; } }
    if (pressed(PAD.A) && !p.tame && tameable(p)) { startTame(p); return; }
    if (pressed(PAD.A) && feedable(p)) { feed(p); return; }
    if (pressed(PAD.A) && targetIsChest(p)) { openChest(p); return; }
    if (pressed(PAD.A) && isBarrel(p)) { openBarrel(p); return; }
    if (pressed(PAD.A) && machineAt(p)) { useMachine(p); return; }
    if (pressed(PAD.Y) && p.slot === 0) { openBag(); return; } // Y: the Bag (in it, LB: Skills, RB: the dino book)
    if (pressed(PAD.X)) toggleMount(p);
    jump = jump || now[PAD.A];
    // L3: sprint (until you let go of the stick); R3: sneak on / off.
    if (pressed(PAD.LS)) { p.sprint = !p.sprint; if (p.sprint) p.sneakToggle = false; }
    if (Math.hypot(lx, ly) < 0.2) p.sprint = false;
    if (p.swimming) down = down || now[PAD.B]; // B (swimming): hold to sink
    // LB / RB: along your hotbar (as in the best farm games). D-pad ↑ / ↓: tap Whirlwind / Dash Strike, hold for
    // Ground Slam / Fire Nova.
    if (pressed(PAD.LB)) cycleBlock(p, -1);
    if (pressed(PAD.RB)) cycleBlock(p, 1);
    if (pressed(PAD.LEFT) && p.slot === 0) { openFullMap(p); return; } // D-pad ←: the map
    if (pressed(PAD.RIGHT)) toggleTorch(p); // D-pad →: the torch on / off
    // RT attacks, LT blocks. Hold RT to keep swinging.
    // LT: hold to block, or, holding a block, place it (hold to keep placing). RT held: mine.
    p.padMine = !!now[PAD.RT];
    if (holdingBlock(p) || p.selected === 'jet' || BOAT_KINDS[p.selected] || CART_KINDS[p.selected] || (FOOD[p.selected] && DANGER.hunger)) { p.blockPad = false; if (now[PAD.LT] && (pressed(PAD.LT) || p.placeCd <= 0)) { placeBlock(p); p.placeCd = pressed(PAD.LT) ? 0.35 : 0.2; } }
    if (now[PAD.RT]) { const first = pressed(PAD.RT); if (first || p.breakCd <= 0) { breakBlock(p); p.breakCd = first ? 0.32 : 0.16; } }
    // View: tap for gear, hold for the split screen layout (two players).
    if (now[PAD.VIEW]) { p.viewT = (p.viewT || 0) + dt; if (p.viewT > 0.7 && !p.viewDone) { p.viewDone = true; toggleSplit(); } }
    else if (p.viewT) { if (!p.viewDone && p.slot === 0) { openBag(); } p.viewT = 0; p.viewDone = false; }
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

  if (starship.launch) { if (p.slot === 0) starship.update(dt, p.camera); p.vel.set(0, 0, 0); return; }
  if (p.jet) { flyJet(p, dt, mz); return; }
  if (p.boat) { rideBoat(p, dt, mz); return; }
  if (p.cart) { rideCart(p, dt, mz); return; }
  const v = p.vel;
  const fx = Math.floor(p.pos.x), fz = Math.floor(p.pos.z);
  const swim = isWater(world.get(fx, Math.floor(p.pos.y + 0.3), fz)) || isWater(world.get(fx, Math.floor(p.pos.y + 1.1), fz));
  const headWet = isWater(world.get(fx, Math.floor(p.pos.y + 1.5), fz));
  p.swimming = swim;
  // Until the ground under a player has streamed in, they wait in place.
  const waiting = world.get(fx, Math.floor(p.pos.y), fz) < 0 || world.get(fx, Math.floor(p.pos.y) - 1, fz) < 0;
  if (waiting) v.set(0, 0, 0);
  else {
    p.ready = true;
    const mount = p.dino ? SPECIES[p.dino.sp] : null;
    p.gliding = !swim && jump && !p.onGround && v.y < -1; // anyone can glide
    if (p.gliding) { wish.copy(fwd).multiplyScalar(9 * (1 + 0.9 * skills.f('gliding')) * (inv.has('cloak') ? 1.4 : 1)).addScaledVector(right, mx * 4); }
    const k = 1 - Math.exp(-dt * (p.onGround ? 16 : swim ? 7 : p.gliding ? 1.5 : 5));
    let sp = swim ? 0.65 * (mount ? mount.swim * 1.6 : 1) : mount ? mount.speed : 1;
    // Skills: sneaking (slow, hard to notice), and faster swimming, riding, running and climbing as they grow.
    p.sneaking = false; // (no sneaking in the overhaul)
    if (swim) sp *= 1 + 0.8 * skills.f('swimming');
    else if (mount) sp *= (1 + 0.3 * skills.f('riding')) * (p.sprint || (p.slot === 0 && touchRun) ? 1.35 : 1);
    else sp *= ((p.sprint || (p.slot === 0 && touchRun)) && !p.sneaking && !p.blocking ? 1.55 : 1) * (p.webT > 0 ? 0.45 : 1) * (1 + loot.stats().move + (loot.stats().fx.swift || 0)) * (1 + 0.3 * skills.f('athletics')) * ((p.stepEase || 0) > 0.05 ? 1 + 0.35 * skills.f('mountaineering') : 1) * (p.sneaking ? 0.45 : 1) * (p.blocking ? 0.55 : 1);
    p.wishX = wish.x; p.wishZ = wish.z;
    if (p.dodgeT > 0) { v.x = p.dodgeV.x; v.z = p.dodgeV.z; } else { v.x += (wish.x * sp - v.x) * k; v.z += (wish.z * sp - v.z) * k; }
    if (swim) {
      // Water: sink slowly, hold jump to swim up; at the edge, jump climbs out.
      v.y = Math.max(-3, v.y - CFG.gravity * 0.22 * dt);
      if (jump) v.y = Math.min(4.2, v.y + 28 * dt);
      if (jump && !headWet && p.hitWall) v.y = CFG.jumpVelocity;
      if (mount && mount.swimmer) v.y = (WATER - 1.1 - p.pos.y) * 4 + (jump ? 4 : 0); // (a swimmer carries you along the surface)
    } else {
      v.y = Math.max(-60, v.y - CFG.gravity * dt);
      if (jump && p.onGround) { v.y = (mount ? mount.jump : inv.has('boots') ? 11.6 : CFG.jumpVelocity) * (mount ? 1 + 0.12 * skills.f('riding') : 1 + 0.22 * skills.f('acrobatics')); p.onGround = false; if (!mount) skills.add('acrobatics', 1); }
      if (p.gliding) v.y = Math.max(v.y, -2.4 * (1 - 0.55 * skills.f('gliding')) * (inv.has('cloak') ? 0.6 : 1));
    }
    // Flying (a pterosaur): jump takes off; then it flies where you look, forward to go, jump to climb, let go to glide down.
    if (mount && mount.fly && !swim) {
      if (jump && !p.flying) { p.flying = true; p.onGround = false; v.y = Math.max(v.y, 9); }
      if (p.flying) {
        const cp = Math.cos(p.pitch), go = Math.max(0, mz), fsp = mount.fly * (p.sprint || (p.slot === 0 && touchRun) ? 1.5 : 1) * (1 + 0.3 * skills.f('riding'));
        const ty = jump ? 7 : go > 0 ? Math.sin(p.pitch) * fsp * go : -2.5, kf = 1 - Math.exp(-dt * 2.5);
        v.x += (-Math.sin(p.yaw) * cp * fsp * go + right.x * mx * 4 - v.x) * kf; v.z += (-Math.cos(p.yaw) * cp * fsp * go + right.z * mx * 4 - v.z) * kf;
        v.y += (ty - v.y) * kf; p.gliding = false;
        if (go > 0) skills.add('riding', dt * 0.05);
      }
    } else p.flying = false;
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
    if (p.flying && p.onGround && !jump) p.flying = false; // (touched down: landed)
    // Skills that grow by moving: riding, swimming, running, climbing, gliding, and landing from heights (acrobatics).
    { const lp = p.lastPos || (p.lastPos = p.pos.clone()), dh = Math.hypot(p.pos.x - lp.x, p.pos.z - lp.z), dyy = p.pos.y - lp.y;
      if (dh < 20 && Math.abs(dyy) < 20) { // (not a teleport)
        if (mount) skills.add('riding', dh * 0.06);
        else if (swim) { if (dh > 0.01) skills.add('swimming', dt * 0.8); }
        else if (p.onGround) { skills.add('athletics', dh * 0.08); if (dyy > 0) skills.add('mountaineering', dyy * 0.6); }
        if (p.gliding) skills.add('gliding', dt * 1.2);
        if (!p.onGround && !swim) p.fallTop = Math.max(p.fallTop ?? p.pos.y, p.pos.y);
        else { if (p.fallTop !== undefined && p.fallTop - p.pos.y > 3) skills.add('acrobatics', (p.fallTop - p.pos.y) * 0.3); p.fallTop = undefined; }
      } else p.fallTop = undefined;
      lp.copy(p.pos); }
  }

  // Camera: head bob on the ground.
  const hs = Math.hypot(v.x, v.z);
  if (p.onGround && hs > 0.5) p.bob += dt * Math.min(hs, 16) * 0.9; else p.bob *= 0.9;
  const bobY = p.onGround ? Math.sin(p.bob * 2) * 0.04 * Math.min(1, hs / 10) : 0; p.camBob = bobY;
  const cam = p.camera;
  p.stepEase = (p.stepEase || 0) * Math.exp(-dt * 14); // a step up lifts the view smoothly, not in one jerk
  cam.position.set(p.pos.x, p.pos.y + CFG.eyeHeight + bobY - p.stepEase + (p.dino ? dinos.eye(p.dino) : 0), p.pos.z);
  cam.rotation.set(p.pitch, p.yaw, 0);
  updateHeld(p);
  p.fovBoost *= Math.exp(-dt * 6);

  // Avatar (what the other players see)
  p.avatar.group.position.copy(p.pos);
  p.avatar.group.rotation.y = p.yaw;
  p.avatar.head.rotation.x = p.pitch * 0.8;

  // What you're looking at (no outline drawn: it's only for chests and the sealed door).
  p.target = raycast(cam);
  showUseHint(p);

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
function navRoot() { if (!bookEl.hidden) return bookEl; if (!bagEl.hidden) return bagEl; return running ? null : bindsUI.open ? bindsUI.el : musicUI.open ? musicUI.el : overlay.querySelector('.card'); }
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
  let dir = '', a = false, b = false, y = false, menu = false, scroll = 0, lb = false, rb = false, lt = false, rt = false;
  for (const gp of pads) {
    const now = gp.buttons.map(x => x.pressed || x.value > 0.5), prev = padNav.prev.get(gp.index) || now;
    padNav.prev.set(gp.index, now);
    const hit = i => now[i] && !prev[i];
    a = a || hit(0); b = b || hit(1); y = y || hit(3); menu = menu || hit(9); lb = lb || hit(4); rb = rb || hit(5); lt = lt || hit(6); rt = rt || hit(7);
    const ax = gp.axes[0] || 0, ay = gp.axes[1] || 0;
    if (now[12] || ay < -0.55) dir = 'u'; else if (now[13] || ay > 0.55) dir = 'd';
    else if (now[14] || ax < -0.55) dir = 'l'; else if (now[15] || ax > 0.55) dir = 'r';
    const ry = gp.axes[3] || 0; if (Math.abs(ry) > 0.25) scroll += ry;
  }
  if (waitingPad) { padNav.dir = dir; return; } // the next button press is being taken for the binding
  // Keep the outline on the same control when a panel redraws itself.
  const items = navItems(root);
  // The Bag: Y or B closes it, LB goes to Skills, RB to the dino book (the D-pad moves between your things and crafting),
  // LT / RT change the crafting tab. In the dino book: LB back to the Bag, B or Y closes.
  const fresh = performance.now() - Math.max(bagEl.openT || 0, bookEl.openT || 0) < 250; // (the press that opened it isn't also a press in it)
  if (fresh) { y = lb = rb = false; }
  if (root === bookEl && (b || y || lb)) { bookEl.hidden = true; if (lb) openBag(); sfx('click'); return; }
  if (root === bagEl && (y || lb || (rb && !NO_DINOS))) { closeBag(); if (lb) skills.open(); else if (rb) openBook(); sfx('click'); return; }
  if (root === bagEl && (lt || rt)) { // LT / RT: the previous / next section
    const secs = [...bagEl.querySelectorAll('section.cg')], cur = padNav.el && padNav.el.closest('section.cg'), at = Math.max(0, secs.indexOf(cur));
    const sec = secs[(at + (rt ? 1 : -1) + secs.length) % secs.length], el = sec && sec.querySelector('button[data-i]');
    if (el) { padNav.el = el; padNav.shown = true; navShow(el); }
    return;
  }
  if (padNav.el && !root.contains(padNav.el)) padNav.el = items.find(e => navSig(e) === padNav.sig) || null;
  // The pause screen itself: Start or B plays on at once, and so does A until you've moved to a button.
  if (!bindsUI.open && !musicUI.open && (menu || b || (a && !padNav.shown && bagEl.hidden))) { navHide(); startPlaying(false); return; }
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
  } else {
    // Menu: controllers move around it (see updatePadNav); keep the game's edge state fresh for when it resumes.
    if (bindsUI.open) pollPadBind();
    for (const gp of padsNow) if (gp) padPrev.set(gp.index, padButtons(gp));
    for (const p of locals) {
      p.yaw += dt * 0.05;
      p.camera.position.set(p.pos.x, p.pos.y + CFG.eyeHeight, p.pos.z);
      p.camera.rotation.set(p.pitch, p.yaw, 0);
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
  treasure.update(dt, time);
  for (const p of locals) if (p.ready) exploreMap.reveal(p.pos.x, p.pos.y, p.pos.z);
  if (locals[0]) exploreMap.scout(locals[0].pos.x, locals[0].pos.z);
  hudT -= dt;
  if (hudT <= 0) {
    hudT = 0.2;
    for (const p of locals) {
      p.hud.root.classList.toggle('gliding', !!p.gliding);
    }
  }

  // Light and haze: from the living sky (sun, moon, time of day), or from the chosen photo sky.
  const L = SKY_LIGHT[skyKind] || SKY_LIGHT.day;
  const fogBase = tmpFog2;
  let minL = 0.04;
  if (skyKind === 'dynamic') {
    { const q = locals[0]; if (q) weather.update(dt, time, q.camera.position, 1 - Math.max(0, Math.min(1, ((q.skyU ?? 1) - 0.3) / 0.4)), q.pos.y); }
    chunkUniforms.haze.value = 0.5 + 0.45 * weather.v.storm + 0.2 * weather.v.rain;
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
  if (locals[0]) farTrees.update(dt, locals[0].pos.x, locals[0].pos.z, loadedR, (GFX[gfx] || GFX.medium).trees);

  // Render each player's region: the far pass (sky, distant labyrinth and castles), then the world.
  renderer.setScissorTest(false);
  renderer.clear();
  renderer.setScissorTest(true);
  const H = innerHeight;
  for (const p of locals) {
    const { x, y, w, h } = p.vp;
    fitCamera(p);
    const cp = p.camera.position;
    const sky = world.get(Math.floor(cp.x), Math.floor(cp.y), Math.floor(cp.z)) < 0 ? 1 : (world.light(Math.floor(cp.x), Math.floor(cp.y), Math.floor(cp.z)) >> 4) / 15; // (no blocks there, out over the open sea: open sky)
    p.skyU = p.skyU === undefined ? sky : p.skyU + (sky - p.skyU) * (1 - Math.exp(-dt * 2.5));
    const u = Math.min(1, p.skyU * 1.6);
    tmpFog.copy(fogBase);
    tmpFog.lerp(UNDER_FOG, 1 - u); // (inside a mountain hall the fog goes dark)
    chunkUniforms.fogColor.value.copy(tmpFog);
    chunkUniforms.glowColor.value.copy(chunkUniforms.torchColor.value);
    chunkUniforms.caveFill.value.set(0);
    chunkUniforms.minLight.value = inv.has('lantern') && u < 0.6 ? 0.2 : minL;
    const surfaceFar = 60000 * (1 - 0.98 * Math.min(1, weather.v.storm + 0.25 * weather.v.rain)) * (1 - 0.8 * daySky.w.snow * weather.v.storm); // (a storm closes the distance in; a blizzard more)
    chunkUniforms.fogFar.value = 60 + (surfaceFar - 60) * u * u;
    chunkUniforms.fogNear.value = chunkUniforms.fogFar.value * (0.25 + 0.5 * u); // clear view almost to the edge
    farUniforms.center.value.set(p.pos.x, p.pos.z); farUniforms.inner.value = loadedR;
    lodUniforms.clipCenter.value.set(p.pos.x, p.pos.z); lodUniforms.clipInner.value = loadedR;
    chunkUniforms.clipCenter.value.set(p.pos.x, p.pos.z); chunkUniforms.clipOuter.value = loadedR; // real blocks stop at the view distance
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
  dinos.update(dt, locals);
  updateRoar(dt);
  if (running) gates.update(dt, locals, CFG.viewBlocks + 6);
  updateTorch(dt, now / 1000);
  if (!NO_MAP) exploreMap.draw(locals, { x: homeSpot().pos.x, z: homeSpot().pos.z - 13 });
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
      perfLoad.textContent = world.missR < CFG.viewBlocks || building ? `loading the world… (${building} chunks building)` : far ? `loading distant castles… (${far} to go)` : 'everything in view is loaded';
    }
    // Automatic view distance (the resolution is never lowered): as far as keeps a steady 60 fps.
    if (viewAuto.on && !document.hidden) {
      const loading = world.pending.size > 0 || world.missR < CFG.viewBlocks;
      const i = viewStep(), ni = stepAutoView(viewAuto.ctl, i, fps, loading, now);
      if (ni !== i) setView(VIEW_STEPS[ni]);
    }
    const lines = [`${fps} fps   ${Math.round(innerWidth * pr)}×${Math.round(innerHeight * pr)}`];
    for (const p of locals) lines.push(`P${p.slot + 1} WALK ${p.gamepadIndex !== null ? 'pad' : 'keys'}  x ${p.pos.x.toFixed(0)} y ${p.pos.y.toFixed(0)} z ${p.pos.z.toFixed(0)}`);
    const st = world.stats, n = Math.max(1, st.n);
    lines.push(`chunks ${world.cols.size} (+${world.pending.size})  gen ${(st.gen / n).toFixed(0)} light ${(st.light / n).toFixed(0)} mesh ${(st.mesh / n).toFixed(0)} ms   sky ${skyStatus}`);
    lines.push(`chests opened ${treasure.opened.size}  view ${CFG.viewBlocks}  far castles ${farStructs.count}  time ${(daySky.tod * 24).toFixed(1)}h`);
    info.textContent = lines.join('\n');
  }
  requestAnimationFrame(frame);
}

await loadSaved(); // (your edits are in before the first chunk is built)
setSky('dynamic', true); // photo skies are no longer offered
addLocal();
addEventListener('gamepadconnected', () => { if (!running) goText.textContent = '▶ Play · A'; });
requestAnimationFrame(frame);
