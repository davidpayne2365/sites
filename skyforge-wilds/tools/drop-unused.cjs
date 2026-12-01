// usage: node drop.cjs file name1 name2 ... : removes top-level function / single const|let declarations by name
const espree = require('espree'), fs = require('fs');
const [file, ...names] = process.argv.slice(2);
let src = fs.readFileSync(file, 'utf8');
const ast = espree.parse(src, { ecmaVersion: 2022, sourceType: 'module', range: true, comment: true });
const cuts = [];
for (const n of ast.body) {
  let nm = null, node = n;
  if (n.type === 'ExportNamedDeclaration' && n.declaration) node = n.declaration;
  if (node.type === 'FunctionDeclaration') nm = node.id.name;
  else if (node.type === 'VariableDeclaration' && node.declarations.length === 1 && node.declarations[0].id.type === 'Identifier') nm = node.declarations[0].id.name;
  else if (node.type === 'VariableDeclaration') { for (const d of node.declarations) if (d.id.type === 'Identifier' && names.includes(d.id.name)) console.log('MULTI-DECL, do by hand:', d.id.name); continue; }
  if (nm && names.includes(nm)) { let [a, b] = n.range; if (src[b] === '\n') b++; cuts.push([a, b, nm]); }
}
cuts.sort((x, y) => y[0] - x[0]);
for (const [a, b, nm] of cuts) { src = src.slice(0, a) + src.slice(b); console.log('dropped', nm); }
fs.writeFileSync(file, src);
