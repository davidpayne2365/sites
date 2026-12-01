// Verifies every named import resolves to a real export (run from the js dir)
const espree = require('espree'), fs = require('fs'), path = require('path');
const files = process.argv.slice(2); const cache = {};
const parse = f => cache[f] || (cache[f] = espree.parse(fs.readFileSync(f, 'utf8'), { ecmaVersion: 2022, sourceType: 'module' }));
const exportsOf = f => { const out = new Set(); for (const n of parse(f).body) {
  if (n.type === 'ExportNamedDeclaration') { if (n.declaration) { if (n.declaration.declarations) n.declaration.declarations.forEach(d => out.add(d.id.name)); else out.add(n.declaration.id.name); } for (const s of n.specifiers) out.add(s.exported.name); }
  if (n.type === 'ExportDefaultDeclaration') out.add('default'); if (n.type === 'ExportAllDeclaration') out.add('*'); } return out; };
let bad = 0;
for (const f of files) for (const n of parse(f).body) if (n.type === 'ImportDeclaration' && n.source.value.startsWith('.')) {
  let t = path.join(path.dirname(f), n.source.value); if (!fs.existsSync(t)) { console.log(f, 'MISSING FILE', n.source.value); bad++; continue; }
  const ex = exportsOf(t); if (ex.has('*')) continue;
  for (const s of n.specifiers) if (s.type === 'ImportSpecifier' && !ex.has(s.imported.name)) { console.log(f, 'imports missing', s.imported.name, 'from', n.source.value); bad++; }
}
console.log(bad ? bad + ' problems' : 'all imports resolve');
