// Saves that can grow big (your building edits now; machines and animals later) live in IndexedDB, the browser's
// database storage, instead of localStorage (which tops out at about 5 MB). A tiny key -> value store.
// Everything also exports to one file (a backup, or to move to another device) and imports back.
const DB = 'skyforge-wilds', STORE = 'kv';
let dbp = null;
function db() {
  if (!dbp) dbp = new Promise((ok, fail) => {
    let r; try { r = indexedDB.open(DB, 1); } catch (e) { fail(e); return; }
    r.onupgradeneeded = () => r.result.createObjectStore(STORE);
    r.onsuccess = () => ok(r.result); r.onerror = () => fail(r.error);
  });
  return dbp;
}
const tx = (mode, fn) => db().then(d => new Promise((ok, fail) => { const t = d.transaction(STORE, mode), s = t.objectStore(STORE), r = fn(s); t.oncomplete = () => ok(r && r.result); t.onerror = () => fail(t.error); }));
export const store = {
  get: key => tx('readonly', s => s.get(key)).catch(() => undefined),
  set: (key, val) => tx('readwrite', s => s.put(val, key)).catch(() => false),
  del: key => tx('readwrite', s => s.delete(key)).catch(() => false),
  all: () => tx('readonly', s => s.getAllKeys()).then(async keys => { const out = {}; for (const k of keys || []) out[k] = await store.get(k); return out; }).catch(() => ({})),
};
// The whole save (this browser's settings and progress, plus the database) as one JSON file, and back.
export async function exportSave() {
  const ls = {};
  try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && k.startsWith('skyforge')) ls[k] = localStorage.getItem(k); } } catch (e) { /* ignore */ }
  const data = { game: 'skyforge-wilds', version: 2, saved: new Date().toISOString(), localStorage: ls, db: await store.all() };
  const blob = new Blob([JSON.stringify(data)], { type: 'application/json' }), a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = `skyforge-wilds-save-${data.saved.slice(0, 10)}.json`;
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
// Loading a save: it's kept aside and applied at the next start, before anything reads the old one (so the old
// game's last autosave on the way out can't overwrite it).
export async function importSave(file) {
  const data = JSON.parse(await file.text());
  if (!data || data.game !== 'skyforge-wilds' || typeof data.localStorage !== 'object') throw new Error('That isn\'t a Skyforge Wilds save');
  await store.set('__import', data);
}
export async function applyPendingImport() {
  const data = await store.get('__import'); if (!data) return false;
  try { for (let i = localStorage.length - 1; i >= 0; i--) { const k = localStorage.key(i); if (k && k.startsWith('skyforge')) localStorage.removeItem(k); } } catch (e) { /* ignore */ }
  for (const [k, v] of Object.entries(data.localStorage)) if (k.startsWith('skyforge') && typeof v === 'string') try { localStorage.setItem(k, v); } catch (e) { /* ignore */ }
  for (const k of Object.keys(await store.all())) if (k !== '__import') await store.del(k);
  for (const [k, v] of Object.entries(data.db || {})) if (k !== '__import') await store.set(k, v);
  await store.del('__import');
  return true;
}

// A new game: marked now, wiped at the next start (before anything reads the old save, like loading a save file).
// Progress goes (the world's changes, your Bag, dinosaurs, factory, goals...); settings stay (sound, graphics, controls).
const SETTINGS = /^skyforge\.(binds|fog|music|sky2|skymode|sound|view\d?|viewauto|wilds\.(crafttab|fps|gfx|netname|mapmode|danger))$/;
export const markNewGame = () => store.set('__newgame', 1);
export async function applyNewGame() {
  if (!(await store.get('__newgame'))) return false;
  try {
    for (let i = localStorage.length - 1; i >= 0; i--) { const k = localStorage.key(i); if (k && k.startsWith('skyforge') && !SETTINGS.test(k)) localStorage.removeItem(k); }
    const d = JSON.parse(localStorage.getItem('skyforge.wilds.danger') || 'null'); if (d) { d.food = 100; localStorage.setItem('skyforge.wilds.danger', JSON.stringify(d)); }
  } catch (e) { /* ignore */ }
  for (const k of Object.keys(await store.all())) await store.del(k);
  return true;
}

// A second copy of your progress (inventory, dinosaurs, skills, settings: everything kept in localStorage) in the
// database, made every minute and when you leave. If the browser ever clears localStorage, it's put back from here.
const LS_BACKUP = '__lsbackup';
export function backupLocal() {
  const out = {};
  try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && k.startsWith('skyforge')) out[k] = localStorage.getItem(k); } } catch (e) { return; }
  if (Object.keys(out).length) store.set(LS_BACKUP, out);
}
export async function restoreLocalIfLost() {
  let lost = true; try { lost = !localStorage.getItem('skyforge.wilds.inventory.v1'); } catch (e) { return false; }
  if (!lost) return false;
  const b = await store.get(LS_BACKUP); if (!b) return false;
  for (const [k, v] of Object.entries(b)) try { if (localStorage.getItem(k) === null) localStorage.setItem(k, v); } catch (e) { /* ignore */ }
  return true;
}
