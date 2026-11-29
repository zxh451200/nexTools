/* 生成门户首屏索引：tools-index.js（工具元数据 + 所属实现文件）。
 * 首屏只加载 _core.js + tools-index.js，工具实现体在点开时按需加载。
 * 用法（仓库根）：node .github/scripts/gen-tool-index.mjs */
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const PUB = 'web/public';
const html = fs.readFileSync(path.join(PUB, 'tools.html'), 'utf8');

// 内联工具（tools.html 里的 const tools=[]）：实现体就在主文件里，file 记空
const i0 = html.indexOf('const tools=[');
if (i0 < 0) { console.error('✗ 找不到 const tools=[]'); process.exit(1) }
let depth = 0, end = -1;
for (let k = html.indexOf('[', i0); k < html.length; k++) {
  if (html[k] === '[') depth++;
  else if (html[k] === ']') { depth--; if (!depth) { end = k; break } }
}
const inline = vm.runInNewContext('(' + html.slice(html.indexOf('[', i0), end + 1) + ')')
  .map((x) => ({ name: x[0], cat: x[1], desc: x[2], icon: x[3], tone: x[4], file: '' }));

const sandbox = { window: {}, TextEncoder, TextDecoder, console };
sandbox.self = sandbox.window;
vm.createContext(sandbox);
vm.runInContext(
  'globalThis.loadVendor=()=>Promise.reject(new Error("gen"));globalThis.toast=()=>{};globalThis.crypto={subtle:null,getRandomValues:()=>{}};' +
  fs.readFileSync(path.join(PUB, 'tools-x', '_core.js'), 'utf8'),
  sandbox,
);

const files = fs.readdirSync(path.join(PUB, 'tools-x')).filter((f) => f.endsWith('.js') && f !== '_core.js').sort();
const emptyFiles = [];
const fromGroups = [];
for (const f of files) {
  const before = (sandbox.window.__nexRows || []).length;
  vm.runInContext(fs.readFileSync(path.join(PUB, 'tools-x', f), 'utf8'), sandbox);
  const rows = sandbox.window.__nexRows || [];
  const added = rows.slice(before);
  if (!added.length) emptyFiles.push(f);
  for (const r of added) fromGroups.push({ name: r[0], cat: r[1], desc: r[2], icon: r[3], tone: r[4], file: f });
}
if (emptyFiles.length) { console.error('✗ 有分组文件没有注册任何工具：' + emptyFiles.join(', ')); process.exit(1) }

const seen = new Set(inline.map((t) => t.name));
const rows = inline.slice();
const skipped = [];
for (const t of fromGroups) {
  if (seen.has(t.name)) { skipped.push(t.name); continue; }
  seen.add(t.name);
  rows.push(t);
}

const q = (s) => JSON.stringify(String(s));
const body = rows.map((t) => `[${[t.name, t.cat, t.desc, t.icon, t.tone, t.file].map(q).join(',')}]`).join(',\n');
const fileMap = {};
for (const t of rows) if (t.file) fileMap[t.name] = t.file;

fs.writeFileSync(path.join(PUB, 'tools-index.js'),
  '/* 自动生成：门户首屏索引（.github/scripts/gen-tool-index.mjs）。首屏只加载它，工具实现按需加载。 */\n' +
  'window.__nexIndex=[' + body + '];\n' +
  'window.__nexFile=' + JSON.stringify(fileMap) + ';\n', 'utf8');

const size = fs.statSync(path.join(PUB, 'tools-index.js')).size;
console.log('索引工具:', rows.length, '| 内联:', inline.length, '| 分组:', fromGroups.length, '| 文件:', files.length);
if (skipped.length) console.log('内联与分组重名（保留内联）:', skipped.join(', '));
console.log('tools-index.js:', (size / 1024).toFixed(1), 'KB');
