// The factory (PLAN.md, phase C, first part): conveyor belts, loader arms, drill rigs and smelters. Each is a real
// block in the world (so you place it, mine it and it saves like any block), with its state kept here: which way it
// points, and what's on it or in it. A fixed-rate simulation (10 steps a second) moves items along:
// - Conveyor Belt: carries items forward (the way you faced when you placed it), into whatever is in front.
// - Drill Rig: placed on an ore block, it digs that ore out (endlessly, every 3 s) and puts it out in front.
// - Smelter: takes raw ore and fuel (coal / charcoal) from belts and arms, makes bars, puts them out in front.
// - Loader Arm: once a second, takes one item from behind it (a belt, smelter, drill or barrel) and puts it in front.
// - Splitter: shares what comes in between front, left and right, in turn.
// - Assembler: makes the recipe you set on it (E / A / tap cycles them) from what belts and arms bring it.
// Power: a Steam Engine burns coal or charcoal (one lasts 20 s at full load) and powers machines joined to it by
// Power Poles (wires reach 8 blocks between poles, 4.5 from a pole to a machine) or touching it. Drills, smelters,
// arms and assemblers need power; short of it, they all slow down evenly. Belts and splitters don't.
// Items are item names ('coal') or block ids (numbers).
import * as THREE from 'three';
import { blockById } from '../blocks.js';
import { store } from './store.js';

const KEY = 'skyforge.wilds.factory.v1';
export const DIRS = [[0, -1], [1, 0], [0, 1], [-1, 0]]; // front: -z, +x, +z, -x
const TYPES = { 'Conveyor Belt': 'belt', 'Loader Arm': 'arm', 'Drill Rig': 'drill', Smelter: 'smelter', 'Steam Engine': 'engine', 'Power Pole': 'pole', Splitter: 'splitter', Assembler: 'assembler',
  'Underground Belt': 'under', Pump: 'pump', Pipe: 'pipe', Generator: 'gen', 'Electric Smelter': 'esmelter', 'Electric Drill': 'edrill' };
const DRAW = { drill: 1, smelter: 1, arm: 0.25, assembler: 2, esmelter: 3, edrill: 3 }, ENGINE = 6, GEN = 20, BURN = 20;
// Water (the Spark Age): a Pump beside water fills the pipes joined to it (touching, also up and down); each pump keeps
// two Generators going. A generator burns fuel like an engine, needs water, and gives over three times the power.
// Underground Belt: an item put into one comes out of the next one ahead pointing the same way (up to 6 blocks on).
export const SMELT = { raw_copper: 'copper_ingot', raw_iron: 'iron_ingot', raw_gold: 'gold_ingot' };
const FUEL = new Set(['coal', 'charcoal']);
const SPEED = 1.6, GAP = 0.3, STEP = 0.1;
const COLOURS = { coal: 0x26262a, charcoal: 0x3a3634, raw_copper: 0xd2773a, raw_iron: 0x8a6a58, raw_gold: 0xe2c040, copper_ingot: 0xf08a3c,
  iron_ingot: 0xd8dde2, gold_ingot: 0xffd23a, diamond: 0x7fe8ff, flint: 0x6a6a70, stick: 0x8a6a3a };

export class Factory {
  // hooks: oreUnder(x, y, z) -> item or null; put(x, y, z, k) -> true if a barrel there took it; take(x, y, z) -> item or null
  // recipes: what assemblers can make ({ makes: { item | block, n }, needs: [{ item | block, n }] }, blocks as ids)
  constructor({ scene, hooks, recipes = [] }) {
    this.scene = scene; this.hooks = hooks; this.recipes = recipes; this.powerT = 0;
    this.wires = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0x2a2018 })); this.wires.frustumCulled = false; scene.add(this.wires); this.map = new Map(); this.acc = 0; this.saveT = 0; this.dirty = true;
    // Direction arrows over belts and arms (scrolling on belts), and the items riding them.
    const cv = document.createElement('canvas'); cv.width = cv.height = 64; const g = cv.getContext('2d');
    g.strokeStyle = 'rgba(255,214,90,0.9)'; g.lineWidth = 7; g.lineCap = 'round';
    for (const y of [10, 42]) { g.beginPath(); g.moveTo(14, y + 16); g.lineTo(32, y); g.lineTo(50, y + 16); g.stroke(); }
    this.arrowTex = new THREE.CanvasTexture(cv); this.arrowTex.wrapS = this.arrowTex.wrapT = THREE.RepeatWrapping;
    const plane = new THREE.PlaneGeometry(0.8, 0.8); plane.rotateX(-Math.PI / 2);
    this.arrows = new THREE.InstancedMesh(plane, new THREE.MeshBasicMaterial({ map: this.arrowTex, transparent: true, depthWrite: false }), 4000);
    this.armArrows = new THREE.InstancedMesh(plane, new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(cv), transparent: true, depthWrite: false, color: 0x333333 }), 1000);
    this.items = new THREE.InstancedMesh(new THREE.BoxGeometry(0.28, 0.2, 0.28), new THREE.MeshLambertMaterial(), 6000);
    for (const m of [this.arrows, this.armArrows, this.items]) { m.count = 0; m.frustumCulled = false; scene.add(m); }
    this.items.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(6000 * 3), 3);
    this.tmp = new THREE.Object3D(); this.col = new THREE.Color();
    this.puppet = false; // (online, joined: the host's game runs the machines; this one only shows them)
    this.reload();
  }
  reload() { this.map.clear(); this.dirty = true; this.ready = store.get(KEY).then(s => { for (const e of (s || [])) if (e && TYPES[blockById(e.id)?.name]) this.map.set(`${e.x},${e.y},${e.z}`, e); this.dirty = true; this.powerT = 0; }); }
  // Online, hosting: the machines near any of these spots, small enough to send twice a second.
  snap(pts) {
    const out = [], r = v => Math.round(v * 100) / 100;
    for (const e of this.map.values()) if (pts.some(p => Math.abs(p.x - e.x) < 64 && Math.abs(p.z - e.z) < 64))
      out.push([e.x, e.y, e.z, e.id, e.d, e.items.map(i => [i.k, r(i.p)]), e.hand, e.r, e.fuel, e.out.length, r(e.sat || 0), r(e.water || 0), e.burn > 0 ? 1 : 0, e.buf, Object.values(e.ore || {}).reduce((a, b) => a + b, 0)]);
    return out;
  }
  // Online, joined: the host's machines replace these, all round where you are.
  applySnap(list, cx, cz) {
    for (const [k, e] of this.map) if (Math.abs(e.x - cx) < 64 && Math.abs(e.z - cz) < 64) this.map.delete(k);
    for (const [x, y, z, id, d, items, hand, r, fuel, outN, sat, water, burn, buf, oreN] of list) {
      const t = this.typeOf(id); if (!t) continue;
      this.map.set(`${x},${y},${z}`, { id, t, d, x, y, z, items: (items || []).map(([k, p]) => ({ k, p })), hand, r, fuel, out: new Array(outN | 0).fill(null), sat, water, burn, buf, ore: oreN ? { shown: oreN } : {}, in: {}, timer: 0, rr: 0 });
    }
    this.dirty = true;
  }
  typeOf(id) { const b = blockById(id); return b ? TYPES[b.name] || null : null; }
  at(x, y, z) { return this.map.get(`${x},${y},${z}`); }
  place(x, y, z, id, d) {
    const t = this.typeOf(id); if (!t) return;
    this.map.set(`${x},${y},${z}`, { id, t, d, x, y, z, items: [], ore: {}, fuel: 0, out: [], buf: null, hand: null, timer: 0, burn: 0, r: -1, in: {}, sat: 0, rr: 0 });
    this.powerT = 0;
    this.dirty = true; this.saveT = 1;
  }
  // Taken away (mined): what was on it or in it comes back to you.
  remove(x, y, z) {
    const key = `${x},${y},${z}`, e = this.map.get(key); if (!e) return [];
    this.map.delete(key); this.dirty = true; this.saveT = 1;
    if (this.puppet) return []; // (the host's game has what was in it)
    const got = [];
    for (const it of e.items) got.push(it.k);
    for (const [k, n] of Object.entries(e.ore)) for (let i = 0; i < n; i++) got.push(k);
    for (let i = 0; i < e.fuel; i++) got.push('coal');
    for (const k of e.out) got.push(k);
    if (e.buf) got.push(e.buf); if (e.hand) got.push(e.hand);
    for (const [k, n] of Object.entries(e.in || {})) for (let i = 0; i < n; i++) got.push(isNaN(k) ? k : Number(k));
    this.powerT = 0;
    return got;
  }
  // Something arriving at a cell (from a belt, arm, drill or smelter): true if it was taken.
  accept(x, y, z, k) {
    const e = this.at(x, y, z);
    if (!e) return this.hooks.put(x, y, z, k);
    if (e.t === 'belt') { if (e.items.length && e.items[0].p < GAP) return false; e.items.unshift({ k, p: 0 }); return true; }
    if (e.t === 'smelter') {
      if (SMELT[k]) { const n = Object.values(e.ore).reduce((a, b) => a + b, 0); if (n >= 10) return false; e.ore[k] = (e.ore[k] || 0) + 1; return true; }
      if (FUEL.has(k) && e.fuel < 10) { e.fuel++; return true; }
    }
    if ((e.t === 'engine' || e.t === 'gen') && FUEL.has(k) && e.fuel < 10) { e.fuel++; return true; }
    if (e.t === 'esmelter' && SMELT[k]) { const n = Object.values(e.ore).reduce((a, b) => a + b, 0); if (n >= 10) return false; e.ore[k] = (e.ore[k] || 0) + 1; return true; }
    if (e.t === 'under' && e.items.length < 4) { e.items.push({ k, p: 0 }); return true; }
    if (e.t === 'splitter' && e.items.length < 2) { e.items.push({ k, p: 0 }); return true; }
    if (e.t === 'assembler' && e.r >= 0) { const nd = this.recipes[e.r].needs.find(q => (q.item ?? q.block) === k); if (nd && (e.in[k] || 0) < nd.n * 2) { e.in[k] = (e.in[k] || 0) + 1; return true; } }
    return false;
  }
  // Something taken from a cell (by an arm): an item, or null.
  give(x, y, z) {
    const e = this.at(x, y, z);
    if (!e) return this.hooks.take(x, y, z);
    if (e.t === 'belt' && e.items.length && e.items[e.items.length - 1].p > 0.5) return e.items.pop().k;
    if (e.t === 'smelter' && e.out.length) return e.out.shift();
    if (e.t === 'drill' && e.buf) { const k = e.buf; e.buf = null; return k; }
    if ((e.t === 'assembler' || e.t === 'esmelter') && e.out.length) return e.out.shift();
    if (e.t === 'edrill' && e.buf) { const k = e.buf; e.buf = null; return k; }
    return null;
  }
  // The power networks: which machines are joined (poles, wires, touching), how much the engines give and the
  // machines want, and so how fast each machine works (sat: 0 to 1). Also redraws the wires.
  power() {
    this.fluids();
    const nodes = [...this.map.values()].filter(e => e.t === 'engine' || e.t === 'gen' || e.t === 'pole' || DRAW[e.t]);
    const up = nodes.map((_, i) => i), find = i => (up[i] === i ? i : (up[i] = find(up[i]))), wire = [];
    for (let i = 0; i < nodes.length; i++) for (let j = i + 1; j < nodes.length; j++) {
      const a = nodes[i], b = nodes[j], d = Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
      const ok = a.t === 'pole' && b.t === 'pole' ? d <= 8 : a.t === 'pole' || b.t === 'pole' ? d <= 4.5 : d <= 1.01;
      if (!ok) continue;
      up[find(i)] = find(j);
      if (a.t === 'pole' || b.t === 'pole') wire.push(a.x + 0.5, a.y + (a.t === 'pole' ? 0.95 : 0.6), a.z + 0.5, b.x + 0.5, b.y + (b.t === 'pole' ? 0.95 : 0.6), b.z + 0.5);
    }
    const groups = new Map();
    nodes.forEach((e, i) => { const g = find(i); if (!groups.has(g)) groups.set(g, []); groups.get(g).push(e); });
    for (const list of groups.values()) {
      const engines = list.filter(e => (e.t === 'engine' || (e.t === 'gen' && e.water > 0)) && (e.burn > 0 || e.fuel > 0));
      const supply = engines.reduce((s, e) => s + (e.t === 'gen' ? GEN * e.water : ENGINE), 0);
      const demand = list.reduce((s, e) => s + (DRAW[e.t] || 0), 0), sat = demand ? Math.min(1, supply / demand) : 0;
      for (const e of list) e.sat = DRAW[e.t] ? sat : 0;
      for (const e of engines) e.load = supply ? Math.min(1, demand / supply) : 0;
    }
    this.wires.geometry.dispose(); this.wires.geometry = new THREE.BufferGeometry(); this.wires.geometry.setAttribute('position', new THREE.Float32BufferAttribute(wire, 3));
  }
  // The water networks: pumps, pipes and generators that touch; how well each generator is supplied (water: 0 to 1).
  fluids() {
    const nodes = [...this.map.values()].filter(e => e.t === 'pump' || e.t === 'pipe' || e.t === 'gen');
    const up = nodes.map((_, i) => i), find = i => (up[i] === i ? i : (up[i] = find(up[i])));
    for (let i = 0; i < nodes.length; i++) for (let j = i + 1; j < nodes.length; j++) { const a = nodes[i], b = nodes[j]; if (Math.abs(a.x - b.x) + Math.abs(a.y - b.y) + Math.abs(a.z - b.z) === 1) up[find(i)] = find(j); }
    const groups = new Map(); nodes.forEach((e, i) => { const g = find(i); if (!groups.has(g)) groups.set(g, []); groups.get(g).push(e); });
    for (const list of groups.values()) {
      for (const e of list) if (e.t === 'pump') e.wet = [[1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0, -1, 0]].some(([dx, dy, dz]) => this.hooks.isWater(e.x + dx, e.y + dy, e.z + dz));
      const supply = list.filter(e => e.t === 'pump' && e.wet).length * 2, gens = list.filter(e => e.t === 'gen');
      for (const g of gens) g.water = gens.length ? Math.min(1, supply / gens.length) : 0;
    }
  }
  under(e) { const [dx, dz] = DIRS[e.d]; for (let k = 1; k <= 6; k++) { const o = this.at(e.x + dx * k, e.y, e.z + dz * k); if (o && o.t === 'under' && o.d === e.d) return o; } return null; }
  step(dt) {
    if ((this.powerT -= dt) <= 0) { this.powerT = 1; this.power(); }
    for (const e of this.map.values()) {
      const [dx, dz] = DIRS[e.d], fx = e.x + dx, fz = e.z + dz, pdt = dt * (e.sat || 0);
      if (e.t === 'belt') {
        for (let i = e.items.length - 1; i >= 0; i--) {
          const it = e.items[i], lim = i === e.items.length - 1 ? 1 : e.items[i + 1].p - GAP;
          it.p = Math.min(lim, it.p + SPEED * dt);
          if (i === e.items.length - 1 && it.p >= 1 && this.accept(fx, e.y, fz, it.k)) e.items.pop();
        }
      } else if (e.t === 'drill') {
        if ((e.timer += pdt) >= 3 && !e.buf) { e.timer = 0; e.buf = this.hooks.oreUnder(e.x, e.y - 1, e.z); }
        if (e.buf && this.accept(fx, e.y, fz, e.buf)) e.buf = null;
      } else if (e.t === 'smelter') {
        const ore = Object.keys(e.ore).find(k => e.ore[k] > 0);
        if (ore && e.fuel > 0 && e.out.length < 10) { if ((e.timer += pdt) >= 3) { e.timer = 0; if (--e.ore[ore] <= 0) delete e.ore[ore]; e.fuel--; e.out.push(SMELT[ore]); } }
        else e.timer = 0;
        if (e.out.length && this.accept(fx, e.y, fz, e.out[0])) e.out.shift();
      } else if (e.t === 'arm') {
        if ((e.timer += pdt) < 1) continue;
        e.timer = 0;
        if (!e.hand) e.hand = this.give(e.x - dx, e.y, e.z - dz);
        if (e.hand && this.accept(fx, e.y, fz, e.hand)) e.hand = null;
      } else if (e.t === 'edrill') {
        if ((e.timer += pdt) >= 1.2 && !e.buf) { e.timer = 0; e.buf = this.hooks.oreUnder(e.x, e.y - 1, e.z); }
        if (e.buf && this.accept(fx, e.y, fz, e.buf)) e.buf = null;
      } else if (e.t === 'esmelter') {
        const ore = Object.keys(e.ore).find(k => e.ore[k] > 0);
        if (ore && e.out.length < 10) { if ((e.timer += pdt) >= 1.5) { e.timer = 0; if (--e.ore[ore] <= 0) delete e.ore[ore]; e.out.push(SMELT[ore]); } } else e.timer = 0;
        if (e.out.length && this.accept(fx, e.y, fz, e.out[0])) e.out.shift();
      } else if (e.t === 'under') {
        const to = this.under(e);
        if (to) { if (e.items.length && to.out.length < 4) to.out.push(e.items.shift().k); }
        else if (e.items.length && this.accept(fx, e.y, fz, e.items[0].k)) e.items.shift();
        if (e.out.length && this.accept(fx, e.y, fz, e.out[0])) e.out.shift();
      } else if (e.t === 'engine' || e.t === 'gen') {
        if (e.t === 'gen' && !(e.water > 0)) continue;
        if (e.burn <= 0 && e.fuel > 0 && e.load > 0) { e.fuel--; e.burn = BURN; }
        if (e.burn > 0) e.burn -= dt * (e.load || 0);
      } else if (e.t === 'splitter') {
        if (!e.items.length) continue;
        const outs = [e.d, (e.d + 3) % 4, (e.d + 1) % 4]; // front, left, right, in turn
        for (let k = 0; k < 3; k++) { const o = DIRS[outs[(e.rr + k) % 3]]; if (this.accept(e.x + o[0], e.y, e.z + o[1], e.items[0].k)) { e.items.shift(); e.rr = (e.rr + k + 1) % 3; break; } }
      } else if (e.t === 'assembler') {
        const r = this.recipes[e.r]; if (!r) continue;
        if (e.out.length < 4 && r.needs.every(nd => (e.in[nd.item ?? nd.block] || 0) >= nd.n)) {
          if ((e.timer += pdt) >= 4) { e.timer = 0; for (const nd of r.needs) e.in[nd.item ?? nd.block] -= nd.n; for (let i = 0; i < r.makes.n; i++) e.out.push(r.makes.item ?? r.makes.block); }
        } else e.timer = 0;
        if (e.out.length && this.accept(fx, e.y, fz, e.out[0])) e.out.shift();
      }
    }
  }
  update(dt) {
    this.acc += dt; let n = 0;
    while (!this.puppet && this.acc >= STEP && n++ < 5) { this.acc -= STEP; this.step(STEP); }
    if (this.saveT > 0 && (this.saveT -= dt) <= 0) this.save();
    this.arrowTex.offset.y = (this.arrowTex.offset.y + dt * SPEED / 0.8) % 1;
    this.draw();
  }
  draw() {
    const o = this.tmp;
    if (this.dirty) {
      this.dirty = false; let a = 0, b = 0;
      for (const e of this.map.values()) {
        if (e.t !== 'belt' && e.t !== 'arm' && e.t !== 'splitter' && e.t !== 'under') continue;
        o.position.set(e.x + 0.5, e.y + 0.51, e.z + 0.5); o.rotation.set(0, [0, -Math.PI / 2, Math.PI, Math.PI / 2][e.d], 0); o.updateMatrix();
        if (e.t === 'belt' && a < 4000) this.arrows.setMatrixAt(a++, o.matrix); else if (e.t !== 'belt' && b < 1000) this.armArrows.setMatrixAt(b++, o.matrix);
      }
      this.arrows.count = a; this.armArrows.count = b; this.arrows.instanceMatrix.needsUpdate = this.armArrows.instanceMatrix.needsUpdate = true;
    }
    let c = 0; o.rotation.set(0, 0, 0);
    const put = (x, y, z, k) => { if (c >= 6000) return; o.position.set(x, y, z); o.updateMatrix(); this.items.setMatrixAt(c, o.matrix); this.col.setHex(typeof k === 'string' ? COLOURS[k] ?? 0xffffff : 0xa0a0a0); this.items.setColorAt(c++, this.col); };
    for (const e of this.map.values()) {
      const [dx, dz] = DIRS[e.d];
      if (e.t === 'belt') for (const it of e.items) put(e.x + 0.5 + dx * (it.p - 0.5), e.y + 0.62, e.z + 0.5 + dz * (it.p - 0.5), it.k);
      else if (e.t === 'arm' && e.hand) put(e.x + 0.5, e.y + 0.75, e.z + 0.5, e.hand);
    }
    this.items.count = c; this.items.instanceMatrix.needsUpdate = true; if (this.items.instanceColor) this.items.instanceColor.needsUpdate = true;
  }
  save() { if (!this.puppet) store.set(KEY, [...this.map.values()]); } // (joined: the host's machines aren't saved as yours)
  // What a machine is doing, for the message when you look at it.
  describe(e) {
    const pw = DRAW[e.t] ? (e.sat >= 0.99 ? ' · powered' : e.sat > 0 ? ` · ${Math.round(e.sat * 100)}% power` : ' · no power') : '';
    if (e.t === 'engine') return `Steam Engine: ${e.fuel} fuel${e.burn > 0 ? ', running' : ''}`;
    if (e.t === 'gen') return `Generator: ${e.fuel} fuel${e.burn > 0 ? ', running' : ''} · ${e.water > 0 ? Math.round(e.water * 100) + '% water' : 'no water (pump and pipes)'}`;
    if (e.t === 'pump') return e.wet ? 'Pump: pumping water' : 'Pump: put it next to water';
    if (e.t === 'esmelter') return `Electric Smelter: ${Object.values(e.ore).reduce((a, b) => a + b, 0)} ore, ${e.out.length} bars${pw}`;
    if (e.t === 'edrill') return `Electric Drill${this.hooks.oreUnder(e.x, e.y - 1, e.z) ? '' : ': no ore under it'}${pw}`;
    if (e.t === 'under') return this.under(e) ? 'Underground Belt: goes under to the next one ahead' : 'Underground Belt: items come out here';
    if (e.t === 'smelter') return `Smelter: ${Object.values(e.ore).reduce((a, b) => a + b, 0)} ore, ${e.fuel} fuel, ${e.out.length} bars${pw}`;
    if (e.t === 'assembler') { const r = this.recipes[e.r]; return `Assembler: ${r ? 'making ' + r.label : 'no recipe set'}${pw}`; }
    if (e.t === 'drill') return `Drill Rig${this.hooks.oreUnder(e.x, e.y - 1, e.z) ? '' : ': no ore under it'}${pw}`;
    if (e.t === 'arm') return `Loader Arm${pw}`;
    return '';
  }
}

