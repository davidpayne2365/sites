// Online play: two to four people in one world, over the internet. One hosts (their game runs the foes for everyone:
// where they go, who they hit, when they die); the others join with the host's room code and see the same foes,
// fight them and get hurt by them. Everyone sees everyone else move, ride and break blocks. Each player keeps their
// own quests, loot and chests. The messages go through a small relay on the same Cloudflare Worker as the game
// (server/relay.js): it just passes them on to the others in the room.
//
// Messages (JSON): hello {id, name, host, seed} · p {id, x, y, z, yaw, pitch, d (dinosaur species or -1), sn (sneaking),
// bz (busy), f (host only: the foes near the others)} · b {x, y, z, id} (a block) · hit {to, n, dmg, kx, kz, st, ir, dot}
// · fx {to, n, burn, slow} · stun {to, n} · hurt {to, dmg, n, kind, elite, x, y, z} · shot {a: shoot's arguments}
// · died {n, kind, elite, t, x, y, z, boss} · and from the relay: room {ids}, join {id}, leave {id}.
import * as THREE from 'three';
import { KINDS } from './creatures.js';
import { buildDino, SPECIES } from './dinos.js';

const WORDS = ['WOLF', 'RAPTOR', 'STONE', 'RIVER', 'EMBER', 'FROST', 'GULL', 'OAK', 'STORM', 'FANG', 'TIDE', 'PEAK'];
const NAME_KEY = 'skyforge.wilds.netname';

export function createOnline(ctx) {
  const { creatures, remotePlayers, world, locals, toast, cfg } = ctx;
  const me = Math.random().toString(36).slice(2, 10);
  const O = { me, ws: null, room: null, role: null, hostId: null, peers: new Map(), proxies: new Map(), status: 'Not connected' };
  let name = 'Player'; try { name = localStorage.getItem(NAME_KEY) || 'Player'; } catch (e) { /* ignore */ }
  O.name = () => name;
  O.setName = n => { name = (n || 'Player').slice(0, 16); try { localStorage.setItem(NAME_KEY, name); } catch (e) { /* ignore */ } };
  const send = m => { if (O.ws && O.ws.readyState === 1) O.ws.send(JSON.stringify(m)); };
  O.send = send;
  O.active = () => !!(O.ws && O.ws.readyState === 1);
  O.isHost = () => O.role === 'host' && O.active();
  O.isGuest = () => O.role === 'guest' && O.active() && !!O.hostId;
  O.onChange = () => {};
  const setStatus = s => { O.status = s; O.onChange(); };

  O.newCode = () => WORDS[Math.floor(Math.random() * WORDS.length)] + '-' + String(1000 + Math.floor(Math.random() * 9000));
  O.host = () => O.connect(O.newCode(), 'host');
  O.join = code => O.connect(String(code || '').trim().toUpperCase(), 'guest');
  O.connect = (code, role) => {
    if (!/^[A-Z0-9-]{3,16}$/.test(code)) { setStatus('That code doesn\'t look right (like WOLF-4821)'); return; }
    O.leave(true);
    O.room = code; O.role = role; O.hostId = role === 'host' ? me : null; O.everJoined = false; O.tries = 0; O.reconnecting = false;
    setStatus(role === 'host' ? `Starting room ${code}…` : `Joining ${code}…`);
    open();
  };
  function open() {
    const code = O.room, role = O.role;
    const url = location.origin.replace(/^http/, 'ws') + '/ws?room=' + encodeURIComponent(code) + '&id=' + me;
    let ws; try { ws = new WebSocket(url); } catch (e) { lost(); return; }
    O.ws = ws; O.lastMsg = performance.now();
    ws.onopen = () => {
      O.tries = 0; clearTimeout(O.giveUp);
      send({ t: 'hello', id: me, name, host: role === 'host', seed: cfg.seed });
      if (O.reconnecting) toast('Online: reconnected');
      O.reconnecting = false;
      setStatus(role === 'host' ? `Hosting ${code}: ${O.peers.size ? O.peers.size + 1 + ' playing' : 'waiting for players'}` : `Connected to ${code}: looking for the host…`);
    };
    ws.onmessage = e => { O.lastMsg = performance.now(); let m; try { m = JSON.parse(e.data); } catch (err) { return; } handle(m); };
    ws.onclose = () => { if (O.ws !== ws) return; O.ws = null; if (O.room) lost(); else cleanup(); };
    ws.onerror = () => {};
  }
  // A dropped connection (flickering internet): keep trying, quietly. For 20 seconds everything waits just as it was
  // (the others, the foes); after that you play on your own until it's back, and then you're straight back in.
  function lost() {
    if (!O.reconnecting) {
      O.reconnecting = true; toast('Online: connection lost, reconnecting…');
      clearTimeout(O.giveUp); O.giveUp = setTimeout(() => { if (!O.active() && O.room) { cleanup(); setStatus(`Reconnecting to ${O.room}… (on your own meanwhile)`); } }, 20000);
    }
    setStatus(`Reconnecting to ${O.room}…`);
    const wait = Math.min(8000, 1000 * 2 ** Math.min(O.tries++, 3));
    clearTimeout(O.retryT); O.retryT = setTimeout(() => { if (O.room && !O.ws) open(); }, wait);
  }
  // Every two seconds: a small "still here" (so a quiet game isn't mistaken for a dead line), and a check that the
  // line hasn't gone silently dead (no word from anyone for 8 seconds while others are in the room).
  setInterval(() => {
    if (!O.active()) return;
    send({ t: 'k', id: me });
    if (O.peers.size && performance.now() - O.lastMsg > 8000) { const ws = O.ws; O.ws = null; try { ws.close(); } catch (e) { /* ignore */ } lost(); }
  }, 2000);
  O.leave = quiet => {
    const ws = O.ws; O.ws = null; O.room = null; O.role = null; O.hostId = null; O.reconnecting = false;
    clearTimeout(O.retryT); clearTimeout(O.giveUp);
    if (ws) try { ws.close(); } catch (e) { /* ignore */ }
    cleanup(); if (!quiet) setStatus('Not connected');
  };
  // Foes get tougher with company (hosting): twice the health and the hurt for two players, three times for three...
  function rescale() { if (ctx.scale) ctx.scale(O.isHost() ? 1 + O.peers.size : 1); }
  // Back to a game of your own: no copies of someone else's foes, no one else's avatar.
  function cleanup() {
    if (ctx.factory && ctx.factory.puppet) { ctx.factory.puppet = false; ctx.factory.reload(); } // (your own machines back)
    for (const id of [...O.peers.keys()]) dropPeer(id, true);
    if (ctx.sky) ctx.sky.follow(false);
    if (ctx.scale) ctx.scale(1);
    if (creatures.puppet) { creatures.puppet = false; creatures.netHit = null; creatures.netFx = null; creatures.clearPuppets(); }
    creatures.onShot = null;
  }
  function dropPeer(id, quiet) {
    const p = O.peers.get(id); if (!p) return;
    clearTimeout(p.awayT);
    O.peers.delete(id); O.proxies.delete(id); remotePlayers.remove(id); showDinos(id, []);
    if (id === O.hostId && O.role === 'guest') { O.hostId = null; if (ctx.factory) { ctx.factory.puppet = false; ctx.factory.reload(); } if (ctx.sky) ctx.sky.follow(false); creatures.puppet = false; creatures.netHit = null; creatures.netFx = null; creatures.clearPuppets(); toast('The host left: your world runs its own foes again'); setStatus(`In ${O.room}: the host left`); }
    else if (!quiet) toast(`${p.name} left`);
    rescale(); O.onChange();
  }
  function becomeGuestOf(id) {
    O.hostId = id;
    if (ctx.factory) ctx.factory.puppet = true;
    creatures.clearPuppets(); creatures.puppet = true;
    creatures.netHit = (c, dmg, kx, kz, st, ir, dot) => send({ t: 'hit', to: O.hostId, n: c.nid, dmg, kx, kz, st, ir, dot });
    creatures.netFx = (c, fx) => send({ t: 'fx', to: O.hostId, n: c.nid, ...fx });
  }
  function handle(m) {
    if (m.t === 'room') { if (O.role === 'guest' && !m.ids.length) setStatus(`No one is in ${O.room} yet: check the code`); return; }
    if (m.t === 'join') { send({ t: 'hello', id: me, name, host: O.role === 'host', seed: cfg.seed, to: m.id }); return; }
    if (m.t === 'leave') { // (gone: maybe just a flicker, so they get 20 seconds to come back before they're dropped)
      const p = O.peers.get(m.id); if (!p) return;
      p.away = true; O.proxies.delete(m.id); toast(`${p.name} lost connection…`);
      clearTimeout(p.awayT); p.awayT = setTimeout(() => dropPeer(m.id), 20000); return;
    }
    if (m.t === 'k') return;
    if (m.to && m.to !== me) return;
    if (m.t === 'hello') {
      const old = O.peers.get(m.id), fresh = !old;
      if (old && old.away) { clearTimeout(old.awayT); old.away = false; toast(`${old.name} is back`); }
      if (fresh) {
        O.peers.set(m.id, { id: m.id, name: String(m.name || 'Player').slice(0, 16), host: !!m.host });
        toast(`${O.peers.get(m.id).name} joined`);
        send({ t: 'hello', id: me, name, host: O.role === 'host', seed: cfg.seed, to: m.id });
      }
      if (m.host && O.role === 'guest' && O.hostId !== m.id) {
        if (m.seed !== cfg.seed) toast('Different worlds! Both of you need the same world seed');
        becomeGuestOf(m.id); if (!O.everJoined) O.teleport = true; // (only the first time: back after a drop, you stay where you are)
        O.everJoined = true;
      }
      rescale();
      if (O.role === 'host') creatures.onShot = a => send({ t: 'shot', a });
      setStatus(O.role === 'host' ? `Hosting ${O.room}: ${O.peers.size + 1} playing` : `In ${O.room}: ${O.peers.size + 1} playing`);
      return;
    }
    const peer = O.peers.get(m.id);
    if (m.t === 'p' && peer) {
      remotePlayers.upsert(m.id, { x: m.x, y: m.y, z: m.z, yaw: m.yaw, pitch: m.pitch, d: m.d, v: m.v, va: m.va, name: peer.name });
      // The host's game treats you as one more player its foes can see and chase.
      let px = O.proxies.get(m.id);
      if (!px) { px = { remote: m.id, pos: new THREE.Vector3(), vel: new THREE.Vector3(), hp: 1, ready: true }; O.proxies.set(m.id, px); }
      px.pos.set(m.x, m.y, m.z); px.hp = m.hp ?? 1; px.sneaking = !!m.sn; px.busy = !!m.bz;
      if (m.f && O.isGuest() && m.id === O.hostId) creatures.applySnap(m.f);
      if (m.sky && O.isGuest() && m.id === O.hostId && ctx.sky) ctx.sky.set(m.sky); // (the host's time of day and weather)
      if (m.fs && O.isGuest() && m.id === O.hostId && ctx.factory && locals[0]) ctx.factory.applySnap(m.fs, locals[0].pos.x, locals[0].pos.z); // (the host's machines)
      if (m.pd) showDinos(m.id, m.pd);
      if (Array.isArray(m.qt)) peer.qt = m.qt.slice(0, 3).filter(b => b && typeof b.key === 'string').map(b => ({ key: b.key.slice(0, 40), x: +b.x || 0, z: +b.z || 0, y: b.y == null ? undefined : +b.y, item: String(b.item || '').slice(0, 60), kind: b.kind, t: +b.t || 0, king: !!b.king }));
      if (O.teleport && m.id === O.hostId && locals[0]) { O.teleport = false; locals[0].pos.set(m.x + 1.5, m.y + 0.5, m.z + 1.5); locals[0].vel.set(0, 0, 0); toast(`You join ${peer.name}`); }
      return;
    }
    if (m.t === 'b') { world.set(m.x, m.y, m.z, m.id, 'remote'); return; }
    const foe = n => creatures.list.find(c => c.nid === n && c.hp > 0);
    if (m.t === 'hit' && O.isHost()) { const c = foe(m.n); if (c) { c.lastHitBy = m.id; creatures.hit(c, +m.dmg || 0, +m.kx || 0, +m.kz || 0, +m.st || 0, m.ir !== false, !!m.dot); } return; }
    if (m.t === 'fx' && O.isHost()) { const c = foe(m.n); if (c) { if (m.burn) c.burn = { t: +m.burn.t || 3, dps: +m.burn.dps || 1 }; if (m.slow) c.slowT = Math.max(c.slowT || 0, +m.slow); } return; }
    // Joined players' work on the host's machines: placing, taking away, loading, setting a recipe.
    if (ctx.factory && O.isHost()) {
      const F = ctx.factory;
      if (m.t === 'fp') { F.place(m.x | 0, m.y | 0, m.z | 0, m.id | 0, (m.d | 0) & 3); return; }
      if (m.t === 'fr') { F.remove(m.x | 0, m.y | 0, m.z | 0); return; }
      if (m.t === 'fa') { F.accept(m.x | 0, m.y | 0, m.z | 0, typeof m.k === 'number' ? m.k : String(m.k)); return; }
      if (m.t === 'fc') { const e = F.at(m.x | 0, m.y | 0, m.z | 0); if (e) { e.r = m.r | 0; e.in = {}; e.timer = 0; F.saveT = 1; } return; }
    }
    if (m.t === 'stun' && O.isHost()) { const c = foe(m.n); if (c) { c.stun = 1.2; c.wind = 0; } return; }
    if (m.t === 'hurt' && locals[0]) {
      const c = foe(m.n), from = c || { pos: new THREE.Vector3(m.x, m.y, m.z), kind: m.kind, elite: m.elite };
      const before = c ? c.stun : 0;
      ctx.hurtPlayer(locals[0], +m.dmg || 0, from);
      if (c && c.stun > before) { c.stun = 1; send({ t: 'stun', to: O.hostId, n: c.nid }); } // (a perfect block staggers it in the host's game too)
      return;
    }
    if (m.t === 'shot' && O.isGuest() && Array.isArray(m.a)) { const [x, y, z, tx, ty, tz, speed, dmg, kind] = m.a; creatures.shoot(x, y, z, tx, ty, tz, speed, dmg, false, null, kind); return; }
    if (m.t === 'died' && O.isGuest()) {
      // Everyone near gets their own share: loot, and a quest's boss counts for you too.
      const c = creatures.list.find(q => q.nid === m.n);
      if (c && c.hp > 0) { c.hp = 0; c.dead = 0.001; }
      const p = locals[0];
      if (p && Math.hypot(p.pos.x - m.x, p.pos.z - m.z) < 60) ctx.died(c || { kind: m.kind, K: KINDS[m.kind], elite: m.elite || null, t: m.t2 || 0, pos: new THREE.Vector3(m.x, m.y, m.z), camp: null }, m.boss);
    }
  }
  // The others' parked dinosaurs, standing where they left them (just to see: yours are the ones you can ride).
  const theirDinos = new Map();
  function showDinos(id, list) {
    const key = JSON.stringify(list), had = theirDinos.get(id);
    if (had && had.key === key) return;
    if (had) for (const m of had.meshes) ctx.scene.remove(m);
    const meshes = [];
    for (const [sp, x, y, z, yaw] of list) if (SPECIES[sp]) { const m = buildDino(SPECIES[sp]); m.position.set(x, y, z); m.rotation.y = yaw; ctx.scene.add(m); meshes.push(m); }
    if (list.length || had) theirDinos.set(id, { key, meshes });
  }
  // Hosting: when one of your foes falls, everyone hears.
  O.foeDied = c => { if (O.isHost()) send({ t: 'died', n: c.nid, kind: c.kind, elite: c.elite || 0, t2: c.t, x: c.pos.x, y: c.pos.y, z: c.pos.z, boss: c.boss ? c.boss.key : null }); };
  // Hosting: one of your foes hit someone in another game (their own game works out blocks and dodges).
  O.hurtRemote = (px, dmg, from) => {
    if (from && from.arrow) return; // (arrows fly in their game too, and hit them there)
    send({ t: 'hurt', to: px.remote, dmg, n: from && from.nid, kind: from && from.kind, elite: from && from.elite, x: from && from.pos ? from.pos.x : 0, y: from && from.pos ? from.pos.y : 0, z: from && from.pos ? from.pos.z : 0 });
  };
  // Ten times a second: where you are (and, hosting, the foes near each of the others).
  O.tick = (p, s) => {
    if (!O.active()) return;
    const m = { t: 'p', id: me, x: +s.x.toFixed(2), y: +s.y.toFixed(2), z: +s.z.toFixed(2), yaw: +s.yaw.toFixed(2), pitch: +s.pitch.toFixed(2), d: p.dino ? p.dino.sp : -1, v: p.jet ? 'jet' : p.boat ? p.boat.kind : p.cart ? p.cart.kind : '', va: p.jet ? [+p.jet.yaw.toFixed(2), +p.jet.pitch.toFixed(2), +p.jet.roll.toFixed(2)] : p.boat ? [+p.boat.yaw.toFixed(2), 0, 0] : p.cart ? [+p.cart.yaw.toFixed(2), 0, 0] : 0, hp: Math.ceil(p.hp || 0), sn: p.sneaking ? 1 : 0, bz: ctx.busy(p) ? 1 : 0 };
    if (O.isHost() && O.proxies.size) m.f = creatures.snap([...O.proxies.values()].map(q => q.pos));
    if (O.isHost() && O.proxies.size && ctx.factory && (O.fsT = (O.fsT || 0) + 1) % 5 === 0) m.fs = ctx.factory.snap([...O.proxies.values()].map(q => q.pos)); // (machines: twice a second)
    if ((O.slow = (O.slow || 0) + 1) % 20 === 0) { // every two seconds: the sky (hosting) and your parked dinosaurs
      if (O.isHost() && ctx.sky) m.sky = ctx.sky.get();
      if (O.isGuest() && ctx.questTargets) m.qt = ctx.questTargets(); // (your quest's warlord: the host's game raises it for you)
      m.pd = ctx.parked().map(d => [d.sp, +d.x.toFixed(1), +d.y.toFixed(1), +d.z.toFixed(1), +d.yaw.toFixed(2)]);
    }
    send(m);
  };
  O.block = (x, y, z, id) => send({ t: 'b', x, y, z, id });
  // Joined: what you do to machines goes to the host's game.
  O.factoryAct = m => { if (O.isGuest()) send({ ...m, to: O.hostId }); };
  // Hosting: the others' quest bosses too, so each of them finds their warlord where their quest says.
  O.bossTargets = () => (O.isHost() ? [...O.peers.values()].flatMap(p => p.qt || []) : []);
  // The others, for your foes to chase (hosting only).
  O.targets = () => (O.isHost() ? [...O.proxies.values()].filter(q => O.peers.has(q.remote)) : []);
  return O;
}
