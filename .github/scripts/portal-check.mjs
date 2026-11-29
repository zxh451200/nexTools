/* 门户静态检查（CI 与本地通用，只依赖 Node）
 * tools.html 的内联 <script> 与各分组文件都不经 tsc/vite 解析：一处语法错会让整站脚本静默失效，
 * 构建却照样通过。这个脚本把「浏览器才会暴露」的两类错提前到 CI：语法错与工具重名。 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import vm from 'node:vm';

const PUB = 'web/public';
const files = fs.readdirSync(path.join(PUB, 'tools-x')).filter((f) => f.endsWith('.js')).sort();
const tmp = fs.mkdtempSync('portal-check-');
let bad = 0;

const fail = (msg) => { console.error('✗ ' + msg); bad++ };

// 1) 内联脚本语法
const html = fs.readFileSync(path.join(PUB, 'tools.html'), 'utf8');
const blocks = [...html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
const inline = blocks.sort((a, b) => b.length - a.length)[0];
if (!inline) fail('没找到内联脚本');
else {
  const f = path.join(tmp, 'inline.cjs');
  fs.writeFileSync(f, inline);
  try { execFileSync(process.execPath, ['--check', f]) } catch (e) { fail('内联脚本语法错误：' + String(e.stderr || e.message).split('\n').slice(0, 4).join(' ')) }
}

// 2) 各分组文件语法
for (const f of files) {
  try { execFileSync(process.execPath, ['--check', path.join(PUB, 'tools-x', f)]) }
  catch (e) { fail('tools-x/' + f + ' 语法错误：' + String(e.stderr || e.message).split('\n').slice(0, 4).join(' ')) }
}

// 2.6) 只有一类会静默炸：把返回 Promise 的 pdf-lib API 直接绑给变量却漏 await，
// 拿到的就是 Promise 对象，真点工具时才报 "`options.font` must be of type `PDFFont`"（Excel/PPT 转 PDF 翻过车）。
const ASYNC_API = /\.(embedFont|embedPng|embedJpg|copyPages)\(|\b(?:doc|d|out|source)\.save\(|PDFDocument\.(load|create)\(/g;
const inlineAt = html.indexOf(inline);
const sources = [['tools.html', inline, inlineAt]].concat(files.map((f) => ['tools-x/' + f, fs.readFileSync(path.join(PUB, 'tools-x', f), 'utf8'), 0]));
for (const [label, text, base] of sources) {
  ASYNC_API.lastIndex = 0;
  let m;
  while ((m = ASYNC_API.exec(text))) {
    const cut = Math.max(text.lastIndexOf(';', m.index), text.lastIndexOf('{', m.index), text.lastIndexOf('}', m.index));
    const start = cut < 0 ? 0 : cut + 1;
    let end = text.length;
    for (const stop of [';', '}', '\n']) { const k = text.indexOf(stop, m.index); if (k >= 0 && k < end) end = k }
    const before = text.slice(start, m.index);
    const rest = text.slice(m.index, end);
    const okPromise = /\bawait\b/.test(before) || /^\s*return\b/.test(before) || /\.\s*(then|catch|finally)\s*\(/.test(rest);
    if (!okPromise) {
      const line = (label === 'tools.html' ? html : text).slice(0, base + m.index).split('\n').length;
      fail(`${label}:${line} ${m[0].replace(/\($/, '')} 的结果没 await／没接 .then —— 拿到的是 Promise 对象`);
    }
  }
}

// 2.7) pdf-lib 的颜色必须是 rgb()/cmyk()/gray()，传裸数组会在真点工具时炸 `Invalid color: [0.05,0.2,0.4]`（PPT 转 PDF 翻过车）。
for (const [label, text, base] of sources) {
  for (const m of text.matchAll(/\bcolor:\s*\[/g)) {
    const line = (label === 'tools.html' ? html : text).slice(0, base + m.index).split('\n').length;
    fail(`${label}:${line} color:[...] 是裸数组，pdf-lib 只认 rgb()/gray() —— 会抛 Invalid color`);
  }
}

// 2.8) 错误文案不许再退回裸 `e.message`：浏览器抛的 DOMException 只有英文名，用户读不出下一步动作。
for (const [label, text, base] of sources) {
  for (const m of text.matchAll(/['"]✗\s*['"]\s*\+\s*\w+\.message/g)) {
    const line = (label === 'tools.html' ? html : text).slice(0, base + m.index).split('\n').length;
    fail(`${label}:${line} 直接拼 e.message：请走 errText(e)（_core.js 的 BERR 表负责中英转译）`);
  }
}

// 2.9) bwip-js 这个浏览器构建没有 margin 选项（实测全文 0 命中，传了静默无效），
// 静区只有 padding 生效。bc3.js 曾因此「白边」旋钮空转，PDF417/DataMatrix 实际静区是 0。
for (const [label, text, base] of sources) {
  for (const m of text.matchAll(/\bmargin:\s/g)) {
    if (!/toCanvas|bwipjs|bcid:/.test(text.slice(Math.max(0, m.index - 400), m.index + 400))) continue;
    const line = (label === 'tools.html' ? html : text).slice(0, base + m.index).split('\n').length;
    fail(`${label}:${line} bwip 的 margin 在这个构建里未实现：静区请改用 padding（实际 px = padding × 对应缩放）`);
  }
}

// 2.10) 懒加载路径必须真实存在：写错一个文件名，工具点开才 404，构建与 tsc 都不会知道。
const lazy = new Set();
for (const [, text] of sources) {
  for (const m of text.matchAll(/['"](vendor\/[\w.\-/]+\.(?:js|mjs|wasm|onnx|json|gz|css))['"]/g)) lazy.add(m[1]);
}
for (const p of [...lazy].sort()) {
  if (!fs.existsSync(path.join(PUB, p))) fail(`懒加载依赖不存在：${p}（H.need/loadVendor 会在点开工具时才炸）`);
}
// 2.12) 端侧模型与 ESM 运行时走绝对 /vendor 路径（dynamic import、wasmPaths、localModelPath）：
// 构建链同样不解析，文件缺了只在真点工具时 404。
const absLazy = new Set();
for (const [, text] of sources) {
  for (const m of text.matchAll(/['"](\/vendor\/[\w.\-/]+\.(?:js|mjs|wasm|onnx|json|gz|css))['"]/g)) absLazy.add(m[1]);
}
for (const p of [...absLazy].sort()) {
  if (!fs.existsSync(path.join(PUB, p.slice(1)))) fail(`按需 vendor 资源不存在：${p}（点开工具才 404）`);
}

// 2.11) 主脚本交给分组文件的「暗号」两头都要在：tools.html 里 `window.__nexXxx = …` 赋出去的值，
// 必须至少被一个分组文件读到。`#s=<短码>` 可分享结果页就是靠这个把手把短码交给分享工具的；
// 任何一边改了名字都不会有语法错、不会有 404，只会让深链静默什么都不做。
{
  const given = new Set();
  for (const m of inline.matchAll(/window\.(__nex[A-Za-z0-9_]+)\s*=(?!=)/g)) given.add(m[1]);
  const groupText = files.map((f) => fs.readFileSync(path.join(PUB, 'tools-x', f), 'utf8')).join('\n');
  for (const name of [...given].sort()) {
    if (!groupText.includes(name)) fail('主脚本赋值了 window.' + name + '，但没有任何分组文件读它：把手断了，深链会静默失效');
  }
}

// 2.5) 分组文件的两条引用通道都要完整：
// 门户自 2026-10-20 起首屏只加载 _core.js + tools-index.js，实现体按需加载（index 的 __nexFile 映射）；
// 只写文件不加引用＝门户永远打不开该工具，只引用不写文件＝点开 404。两条通道一起校验。
const tagged = [...html.matchAll(/<script\s+src="\/?(tools-x\/[^"]+)"><\/script>/g)].map((m) => m[1].split('/')[1]);
const onDisk = files.filter((f) => f !== '_core.js');
const idxSrc = fs.readFileSync(path.join(PUB, 'tools-index.js'), 'utf8');
const fm = idxSrc.match(/window\.__nexFile=(\{[\s\S]*?\});/);
if (!fm) fail('tools-index.js 里没有 __nexFile 映射：懒加载找不到实现文件');
let lazyFiles = [];
try { lazyFiles = Object.values(JSON.parse(fm ? fm[1] : '{}')); } catch (e) { fail('tools-index.js 的 __nexFile 不是合法 JSON：' + e.message); }
const missing = tagged.filter((f) => !files.includes(f));
const lazyMissing = lazyFiles.filter((f) => !files.includes(f));
const refd = new Set(tagged.concat(lazyFiles));
const untagged = onDisk.filter((f) => !refd.has(f));
if (missing.length) fail('tools.html 引用了不存在的分组文件：' + missing.join(', '));
if (lazyMissing.length) fail('tools-index.js 引用了不存在的分组文件：' + lazyMissing.join(', '));
if (untagged.length) fail('分组文件既没被 tools.html 加载，也不在 tools-index.js 索引里：' + untagged.join(', '));
if (tagged[0] !== '_core.js') fail('_core.js 必须在所有分组文件之前加载');

// 3) 注册表：重名会被主脚本静默覆盖，等于白做一个工具
if (!bad) {
  const sandbox = { window: {}, TextEncoder, TextDecoder, console, Math, JSON, Date };
  sandbox.self = sandbox.window;
  vm.createContext(sandbox);
  const stub = 'globalThis.loadVendor=()=>Promise.reject(new Error("ci"));globalThis.toast=()=>{};';
  try {
    vm.runInContext(stub + fs.readFileSync(path.join(PUB, 'tools-x', '_core.js'), 'utf8'), sandbox);
    for (const f of files.filter((x) => x !== '_core.js')) vm.runInContext(fs.readFileSync(path.join(PUB, 'tools-x', f), 'utf8'), sandbox);
  } catch (e) { fail('分组文件注册阶段抛错：' + e.message) }

  const rows = sandbox.window.__nexRows || [];
  const defs = sandbox.window.__nexPre || {};
  const names = rows.map((r) => r[0]);
  const dup = [...new Set(names.filter((n, i) => names.indexOf(n) !== i))];
  if (dup.length) fail('重复注册的工具名：' + dup.join(', '));

  // 内联 tools[] 的名字也要一起比，重名会让分组版本被内联版本吃掉
  const i0 = html.indexOf('const tools=[');
  const arrStart = html.indexOf('[', i0);
  let depth = 0, end = arrStart;
  for (let k = arrStart; k < html.length; k++) { if (html[k] === '[') depth++; else if (html[k] === ']') { depth--; if (!depth) { end = k; break } } }
  const inlineNames = eval(html.slice(arrStart, end + 1)).map((x) => x[0]);
  const clash = names.filter((n) => inlineNames.includes(n));
  if (clash.length) fail('分组与内联重名：' + clash.join(', '));

  const orphan = Object.keys(defs).filter((n) => !names.includes(n));
  if (orphan.length) fail('有 mount 没登记目录行：' + orphan.join(', '));

  const CATS = ['AI 工具', '图像处理', '文档处理', '音视频处理', '开发工具', '计算转换', '设计工具', '办公工具', '生活工具'];
  const badCat = rows.filter((r) => !CATS.includes(r[1]));
  if (badCat.length) fail('非法分类（目录里筛不到）：' + badCat.map((r) => r[0] + '→' + r[1]).join(', '));

  if (!bad) console.log(`✓ 门户静态检查通过：内联 ${inlineNames.length} 个 + 分组 ${names.length} 个 = ${inlineNames.length + names.length} 个工具，语法与命名均无冲突`);
}
fs.rmSync(tmp, { recursive: true, force: true });
process.exit(bad ? 1 : 0);
