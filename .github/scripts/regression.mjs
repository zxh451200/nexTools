/* NexTools 回归脚本：核心交互 + 懒加载 + 暗色主题 + 移动端分类。
 * 前置：后端已启动（默认 http://127.0.0.1:8096，可用 BASE_URL 覆盖）。
 * 用法：node .github/scripts/regression.mjs
 * 退出码：全部通过 0，任一失败 1。 */
import { createRequire } from 'node:module';
import fs from 'node:fs';

const require = createRequire(import.meta.url);
const { chromium } = require('D:/cache/npm/_npx/e41f203b7505f1fb/node_modules/playwright');

const BASE = process.env.BASE_URL || 'http://127.0.0.1:8096';
const results = [];
const ok = (name, pass, detail = '') => { results.push({ name, pass, detail }); console.log((pass ? '  PASS ' : '  FAIL ') + name + (detail ? '  (' + detail + ')' : '')); };

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
const bootReqs = [];
page.on('request', (r) => { const u = r.url(); if (/tools-x\//.test(u)) bootReqs.push(u.split('/').pop()); });
const extReqs = [];
page.on('request', (r) => { try { const u = new URL(r.url()); if (!/^https?:/.test(u.protocol)) return; if (u.hostname !== '127.0.0.1' && u.hostname !== 'localhost') extReqs.push(u.href) } catch (e) { } });

await page.goto(BASE + '/tools.html?cb=fw8' + Date.now(), { waitUntil: 'load' });
await page.waitForTimeout(2400);

// 1. 目录完整 + 首屏只加载 _core
ok('目录 299 行', (await page.evaluate(() => document.querySelectorAll('#directoryItems .tool-row').length)) === 299);
ok('首屏仅加载 _core.js（实现按需）', bootReqs.length === 1 && bootReqs[0] === '_core.js', bootReqs.join(','));

// 2. 搜索：词序 / 拼音首字母
const searchFirst = async (q) => {
  await page.evaluate(() => document.querySelector('[data-view="directory"]').click());
  await page.fill('#directorySearch', q);
  await page.waitForTimeout(1500);
  return page.evaluate(() => [...document.querySelectorAll('#directoryItems .tool-row b')].map((x) => x.textContent).slice(0, 3));
};
const s1 = await searchFirst('压缩图片');
ok('搜索「压缩图片」命中图片压缩', s1.includes('图片压缩'), s1.join(','));
const s2 = await searchFirst('tpys');
ok('拼音首字母 tpys 命中图片压缩', s2.includes('图片压缩'), s2.join(','));
const s3 = await searchFirst('图片变小');
ok('意图搜索「图片变小」→ 图片压缩', s3[0] === '图片压缩', s3.join(','));
const s4 = await searchFirst('把 PDF 拆开');
ok('意图搜索「把 PDF 拆开」→ PDF 拆分', s4[0] === 'PDF 拆分', s4.join(','));

// 3. 收藏持久化
await page.evaluate(() => localStorage.removeItem('nex_fav'));
await page.evaluate(() => window.openTool('JSON 格式化'));
await page.waitForTimeout(400);
await page.evaluate(() => document.querySelector('#btnFavDetail').click());
await page.waitForTimeout(250);
const favSaved = await page.evaluate(() => localStorage.getItem('nex_fav'));
await page.reload({ waitUntil: 'load' });
await page.waitForTimeout(1400);
await page.evaluate(() => window.openTool('JSON 格式化'));
await page.waitForTimeout(400);
const favAfter = await page.evaluate(() => document.querySelector('#btnFavDetail').textContent);
ok('收藏写入 localStorage 且刷新后保持', favSaved && favSaved.includes('JSON 格式化') && favAfter.includes('已收藏'), favAfter);

// 4. 键盘 Enter 打开条目
const kb = await page.evaluate(async () => {
  document.querySelector('[data-view="home"]').click();
  await new Promise((r) => setTimeout(r, 400));
  const el = document.querySelector('#updateList .update-row');
  el.focus();
  el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
  await new Promise((r) => setTimeout(r, 400));
  return document.querySelector('#detailView').classList.contains('active');
});
ok('键盘 Enter 打开最近更新条目', kb);

// 5. 分组工具按需加载（ULID → ids3.js）
await page.evaluate(() => window.openTool('ULID 生成器'));
await page.waitForTimeout(1500);
const ulid = await page.evaluate(async () => {
  const box = document.querySelector('#realBody');
  if (!box || !box.querySelector('.tool-run')) return { ok: false, s: 'no-run' };
  box.querySelector('.tool-run').click();
  await new Promise((r) => setTimeout(r, 900));
  const out = box.querySelector('.tool-out').textContent;
  return { ok: /01[0-9A-HJKMNP-TV-Z]{24}/.test(out) && out.includes('严格递增'), s: out.slice(0, 24) };
});
ok('分组工具懒加载后可运行（ULID）', ulid.ok, ulid.s);

// 6. 库依赖按需加载（PDF 合并 → pdf-lib）
const pdfReq = [];
page.on('request', (r) => { if (/pdf-lib/.test(r.url())) pdfReq.push(1); });
await page.evaluate(() => window.openTool('PDF 合并'));
await page.waitForTimeout(2200);
const pdf = await page.evaluate(() => ({ file: !!document.querySelector('#realBody input[type=file]'), lib: typeof PDFLib !== 'undefined' }));
ok('PDF 合并按需加载 pdf-lib', pdf.file && pdf.lib && pdfReq.length > 0, 'req=' + pdfReq.length);

// 7. 批量压缩（3 张 → 报告 + ZIP）
await page.evaluate(async () => {
  window.openTool('图片压缩');
  await new Promise((r) => setTimeout(r, 300));
  const box = document.querySelector('#realBody');
  const mk = async (w, h) => {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const g = c.getContext('2d'); const im = g.createImageData(w, h);
    for (let i = 0; i < im.data.length; i += 4) { im.data[i] = Math.random() * 255; im.data[i + 1] = Math.random() * 255; im.data[i + 2] = Math.random() * 255; im.data[i + 3] = 255 }
    g.putImageData(im, 0, 0);
    return await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.95));
  };
  const dt = new DataTransfer();
  for (const [w, h] of [[400, 300], [500, 400], [300, 200]]) dt.items.add(new File([await mk(w, h)], 'b-' + w + '.jpg', { type: 'image/jpeg' }));
  const inp = box.querySelector('.tool-file'); inp.files = dt.files; inp.dispatchEvent(new Event('change', { bubbles: true }));
  await new Promise((r) => setTimeout(r, 400));
  box.querySelector('.tool-target').value = '50';
  box.querySelector('.tool-run').click();
  for (let i = 0; i < 240 && !/完成\s\d+\//.test(box.querySelector('#cmpInfo').textContent); i++) await new Promise((r) => setTimeout(r, 250));
});
const batch = await page.evaluate(() => document.querySelector('#cmpInfo').textContent);
const zipDownload = page.waitForEvent('download', { timeout: 15000 }).catch(() => null);
await page.evaluate(() => document.querySelector('#realBody .tool-copy').click());
const zip = await zipDownload;
ok('批量压缩 3 张并打包 ZIP', /完成 3\/3/.test(batch) && !!zip && /\.zip$/.test(zip.suggestedFilename()), zip ? zip.suggestedFilename() : batch.slice(0, 30));

// 批量格式转换（2 张 PNG → WebP → ZIP）
await page.evaluate(async () => {
  window.openTool('图片格式转换');
  await new Promise((r) => setTimeout(r, 300));
  const box = document.querySelector('#realBody');
  const mk = async (w, h) => {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const g = c.getContext('2d'); g.fillStyle = '#36c'; g.fillRect(0, 0, w, h);
    return await new Promise((r) => c.toBlob(r, 'image/png'));
  };
  const dt = new DataTransfer();
  for (const [w, h] of [[320, 240], [480, 360]]) dt.items.add(new File([await mk(w, h)], 'c-' + w + '.png', { type: 'image/png' }));
  const inp = box.querySelector('.tool-file'); inp.files = dt.files; inp.dispatchEvent(new Event('change', { bubbles: true }));
  await new Promise((r) => setTimeout(r, 400));
  box.querySelector('.tool-fmt').value = 'image/webp';
  box.querySelector('.tool-run').click();
  for (let i = 0; i < 240 && !/完成\s\d+\//.test(box.querySelector('#cvInfo').textContent); i++) await new Promise((r) => setTimeout(r, 250));
});
const conv = await page.evaluate(() => document.querySelector('#cvInfo').textContent);
const convZip = page.waitForEvent('download', { timeout: 15000 }).catch(() => null);
await page.evaluate(() => document.querySelector('#realBody .tool-copy').click());
const cz = await convZip;
ok('批量格式转换 2 张并打包 ZIP', /完成 2\/2/.test(conv) && !!cz && /converted-2\.zip/.test(cz.suggestedFilename()), cz ? cz.suggestedFilename() : conv.slice(0, 30));


// 新工具：节假日 / 地理 / 音标 / PDF 批量
await page.evaluate(() => window.openTool('节假日与调休'));
await page.waitForTimeout(1600);
const hol = await page.evaluate(async () => {
  const box = document.querySelector('#realBody');
  [...box.querySelectorAll('button')].find((b) => b.textContent.trim() === '填入示例')?.click();
  await new Promise((r) => setTimeout(r, 900));
  return (box.querySelector('.tool-out') || {}).textContent || '';
});
ok('节假日示例（2026-10-01）含国庆', /国庆/.test(hol), hol.slice(0, 24));

await page.evaluate(() => window.openTool('地理面积与质心'));
await page.waitForTimeout(1800);
const geo = await page.evaluate(async () => {
  const box = document.querySelector('#realBody');
  [...box.querySelectorAll('button')].find((b) => b.textContent.trim() === '填入示例')?.click();
  await new Promise((r) => setTimeout(r, 1000));
  box.querySelector('.tool-run')?.click();
  await new Promise((r) => setTimeout(r, 1500));
  return (box.querySelector('.tool-out') || {}).textContent || '';
});
ok('地理面积示例 ≈12364 km²', /12,?363|12,?364/.test(geo), geo.slice(0, 40));

await page.evaluate(() => window.openTool('英语音标速查'));
await page.waitForTimeout(1400);
const ph = await page.evaluate(() => document.querySelectorAll('#realBody .ph-card').length);
ok('音标 44 张卡片', ph === 44, String(ph));

await page.evaluate(() => window.openTool('PDF 批量处理'));
await page.waitForTimeout(2200);
const pdfBatch = await page.evaluate(async () => {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  await loadVendor('/vendor/pdf-lib.min.js', 'PDFLib');
  const mk = async (label) => {
    const d = await PDFLib.PDFDocument.create();
    const fnt = await d.embedFont(PDFLib.StandardFonts.Helvetica);
    for (let i = 1; i <= 2; i++) { const pg = d.addPage([300, 200]); pg.drawText(label + ' ' + i, { x: 30, y: 100, size: 18, font: fnt }); }
    return await d.save();
  };
  const dt = new DataTransfer();
  dt.items.add(new File([await mk('alpha')], 'alpha.pdf', { type: 'application/pdf' }));
  dt.items.add(new File([await mk('beta')], 'beta.pdf', { type: 'application/pdf' }));
  const box = document.querySelector('#realBody');
  const inp = box.querySelector('input[type=file]'); inp.files = dt.files; inp.dispatchEvent(new Event('change', { bubbles: true }));
  await sleep(1400);
  box.querySelector('.tool-run').click();
  await sleep(3000);
  return (box.querySelector('.tool-out') || {}).textContent || '';
});
ok('PDF 批量合并 2 份 → 5 页（含索引）', /5\s*页/.test(pdfBatch) && /merged\.pdf/.test(pdfBatch), pdfBatch.slice(-50));

// 9. Wave 6：五笔 / 语言代码 / 汇率 / 目录导出 / 随机语录 / 视频转码 / 端侧语义检索
await page.evaluate(() => window.openTool('五笔编码查询'));
await page.waitForTimeout(1200);
const wubi = await page.evaluate(async () => {
  const box = document.querySelector('#realBody');
  box.querySelector('.tool-q').value = '我';
  box.querySelector('.tool-run').click();
  for (let i = 0; i < 60; i++) { await new Promise((r) => setTimeout(r, 250)); const t = box.querySelector('.tool-out').textContent; if (/trnt/.test(t)) return t }
  return box.querySelector('.tool-out').textContent;
});
ok('五笔编码查询「我」→ q / trn / trnt', /trnt/.test(wubi) && /q（一级简码）/.test(wubi), wubi.slice(0, 40));

await page.evaluate(() => window.openTool('语言代码查询'));
await page.waitForTimeout(900);
const lang = await page.evaluate(() => {
  const box = document.querySelector('#realBody');
  box.querySelector('.tool-in').value = 'zh';
  box.querySelector('.tool-run').click();
  return box.querySelector('.tool-out').textContent;
});
ok('语言代码 zh → Chinese / 中文', /Chinese/.test(lang) && /中文/.test(lang) && /639-2/.test(lang), lang.slice(0, 40));

await page.evaluate(() => { localStorage.removeItem('nex_fx_rates'); window.openTool('汇率换算') });
await page.waitForTimeout(900);
const fx = await page.evaluate(() => {
  const box = document.querySelector('#realBody');
  const a = box.querySelector('#fxAmount'); a.value = '100'; a.dispatchEvent(new Event('input', { bubbles: true }));
  box.querySelector('#fxRates').value = box.querySelector('#fxRates').value.replace(/USD [\d.]+/, 'USD 7.2');
  box.querySelector('#fxApply').click();
  return box.querySelector('#fxOut').textContent;
});
ok('汇率换算 100 USD @7.2 → 720 CNY', /720\.00 CNY/.test(fx), fx.split('\n')[0]);

await page.evaluate(() => window.openTool('工具目录导出'));
await page.waitForTimeout(1200);
const catInfo = await page.evaluate(() => document.querySelector('#realBody [data-k="info"]').textContent);
const catDl = page.waitForEvent('download', { timeout: 20000 }).catch(() => null);
await page.evaluate(() => document.querySelector('#realBody [data-fmt="json"]').click());
const catFile = await catDl;
let catCount = 0;
if (catFile) { try { catCount = JSON.parse(fs.readFileSync(await catFile.path(), 'utf8')).count } catch (e) { } }
ok('工具目录导出 JSON 299 条', /共 299 个工具/.test(catInfo) && catCount === 299, 'count=' + catCount);

await page.evaluate(() => window.openTool('随机语录'));
await page.waitForTimeout(800);
const quote = await page.evaluate(() => {
  const box = document.querySelector('#realBody');
  box.querySelector('.tool-run').click();
  return box.querySelector('.q-text').textContent + ' ' + box.querySelector('.q-src').textContent;
});
ok('随机语录带出处且不重复堆行', /「.+」/.test(quote) && /—— /.test(quote), quote.slice(0, 30));
ok('打开目录导出不会污染 __nexRows', await page.evaluate(() => { const a = window.__nexRows.map((x) => x[0]); return new Set(a).size === a.length }));

// 视频：页面内合成 2 秒 WebM，再剪 0.3–1.3 秒、缩到 640 宽
await page.evaluate(() => window.openTool('视频压缩与剪切'));
await page.waitForTimeout(1000);
const veReady = await page.evaluate(async () => {
  const c = document.createElement('canvas'); c.width = 320; c.height = 240;
  const g = c.getContext('2d');
  const rec = new MediaRecorder(c.captureStream(30), { mimeType: 'video/webm;codecs=vp8' });
  const chunks = []; rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data) };
  const stopped = new Promise((r) => { rec.onstop = r });
  rec.start();
  const t0 = performance.now();
  await new Promise((resolve) => {
    const timer = setInterval(() => {
      const t = (performance.now() - t0) / 1000;
      g.fillStyle = t % 2 > 1 ? '#1b6ef3' : '#e8452c'; g.fillRect(0, 0, 320, 240);
      g.fillStyle = '#fff'; g.font = '28px sans-serif'; g.fillText(t.toFixed(1), 20, 120);
      if (t > 2) { clearInterval(timer); rec.stop(); resolve() }
    }, 33);
  });
  await stopped;
  const box = document.querySelector('#realBody');
  const inp = box.querySelector('.tool-file'); const dt = new DataTransfer();
  dt.items.add(new File([new Blob(chunks, { type: 'video/webm' })], 'fx.webm', { type: 'video/webm' }));
  inp.files = dt.files; inp.dispatchEvent(new Event('change', { bubbles: true }));
  for (let i = 0; i < 40; i++) { await new Promise((r) => setTimeout(r, 200)); if (/时长/.test(box.querySelector('.tool-out').textContent)) break }
  box.querySelector('#veStart').value = '0.3'; box.querySelector('#veEnd').value = '1.3';
  box.querySelector('#veW').value = '640'; box.querySelector('#veBr').value = '600000';
  box.querySelector('#veAudio').checked = false;
  box.querySelector('#veRun').click();
  for (let i = 0; i < 120; i++) { await new Promise((r) => setTimeout(r, 250)); const t = box.querySelector('.tool-out').textContent; if (/【完成】|✗/.test(t)) return t }
  return box.querySelector('.tool-out').textContent;
});
ok('视频压缩/剪切产出 WebM', /【完成】/.test(veReady) && /输出大小: [\d.]+ KB/.test(veReady) && /640 × 480/.test(veReady), veReady.split('\n').slice(0, 2).join(' '));

// 端侧语义检索：模型同源加载，纯本地排序（首次约 10–40 秒）
await page.evaluate(() => window.openTool('本地语义检索'));
await page.waitForTimeout(1200);
await page.evaluate(() => {
  const box = document.querySelector('#realBody');
  box.querySelector('.vx-docs').value = [
    '手机拍的照片动辄四五 MB，发邮件或上传表单时经常超限。图片压缩工具会在本机重新编码，把照片体积降到几百 KB。',
    '需要把两个 PDF 合起来时，用 PDF 合并工具按顺序选中文件即可；它会保留每一页的原始内容。',
    '二维码生成可以把网址、纯文本或名片信息编码成图片，支持调整尺寸和容错级别。',
    'JSON 格式化会把压缩成一行的接口响应展开成带缩进的层级，方便排查字段。'
  ].join('\n\n');
  box.querySelector('.vx-q').value = '照片太大怎么变小';
  box.querySelector('.tool-run').click();
});
let vx = '';
for (let i = 0; i < 240; i++) {
  await page.waitForTimeout(1000);
  vx = await page.evaluate(() => (document.querySelector('#realBody .vx-status') || {}).textContent || '');
  if (/完成|失败|错误|✗/.test(vx)) break;
}
const vxRes = await page.evaluate(() => (document.querySelector('#realBody .vx-results') || {}).textContent || '');
ok('端侧语义检索 Top1 命中图片压缩', /完成/.test(vx) && vxRes.indexOf('图片压缩') > -1 && (vxRes.indexOf('PDF 合并') < 0 || vxRes.indexOf('图片压缩') < vxRes.indexOf('PDF 合并')), vx.slice(0, 40));
ok('运行期零外网请求', extReqs.length === 0, extReqs.slice(0, 2).join(' | '));

// 10. Wave 7：Excel / 图片尺寸 / JSON 结构对比 / ASCII 艺术字 / CSS 边框
await page.evaluate(() => window.openTool('Excel 工作台'));
await page.waitForTimeout(1200);
const xl = await page.evaluate(async () => {
  const box = document.querySelector('#realBody');
  await loadVendor('vendor/exceljs.min.js', 'ExcelJS');
  const wb = new ExcelJS.Workbook();
  const a = wb.addWorksheet('Alpha'); a.addRow(['name', 'score']); a.addRow(['A', 90]);
  const b = wb.addWorksheet('Beta'); b.addRow(['x']); b.addRow([1]);
  const buf = await wb.xlsx.writeBuffer();
  const dt = new DataTransfer();
  dt.items.add(new File([buf], 'reg.xlsx', { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
  const inp = box.querySelector('.xl-file'); inp.files = dt.files; inp.dispatchEvent(new Event('change', { bubbles: true }));
  for (let i = 0; i < 80; i++) { await new Promise((r) => setTimeout(r, 200)); if (box.querySelectorAll('.xl-sheet option').length >= 2) break }
  return { sheets: [...box.querySelectorAll('.xl-sheet option')].map((o) => o.textContent), status: box.querySelector('.xl-status').textContent };
});
const xlJson = page.waitForEvent('download', { timeout: 15000 }).catch(() => null);
await page.evaluate(() => document.querySelector('#realBody .xl-exp[data-format="json"]').click());
const xlFile = await xlJson;
let xlRows = 0;
if (xlFile) { try { xlRows = JSON.parse(fs.readFileSync(await xlFile.path(), 'utf8')).length } catch (e) { } }
ok('Excel 工作台读取 2 表并导出 JSON', xl.sheets.join(',') === 'Alpha,Beta' && /总行数 2/.test(xl.status) && xlRows === 1, xlRows + ' rows');

const xlGen = page.waitForEvent('download', { timeout: 20000 }).catch(() => null);
await page.evaluate(() => {
  const box = document.querySelector('#realBody');
  box.querySelector('.xl-input').value = '[{"a":1,"b":"x"},{"a":2,"b":"y"}]';
  box.querySelector('.tool-run').click();
});
const xlGenFile = await xlGen;
let xlGenSize = 0, xlGenOk = false;
if (xlGenFile) { xlGenSize = fs.statSync(await xlGenFile.path()).size; xlGenOk = /\.xlsx$/.test(xlGenFile.suggestedFilename()) }
ok('Excel JSON → XLSX 生成', xlGenOk && xlGenSize > 3000, xlGenSize + ' B');

await page.evaluate(() => window.openTool('图片尺寸批量查看'));
await page.waitForTimeout(900);
const ims = await page.evaluate(async () => {
  const box = document.querySelector('#realBody');
  const mk = async (w, h, type) => {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const g = c.getContext('2d'); g.fillStyle = '#36c'; g.fillRect(0, 0, w, h);
    return await new Promise((r) => c.toBlob(r, type, 0.9));
  };
  const dt = new DataTransfer();
  dt.items.add(new File([await mk(320, 240, 'image/png')], 'a.png', { type: 'image/png' }));
  dt.items.add(new File([await mk(640, 480, 'image/jpeg')], 'b.jpg', { type: 'image/jpeg' }));
  const inp = box.querySelector('.tool-file'); inp.files = dt.files; inp.dispatchEvent(new Event('change', { bubbles: true }));
  await new Promise((r) => setTimeout(r, 400));
  box.querySelector('.tool-run').click();
  for (let i = 0; i < 60; i++) { await new Promise((r) => setTimeout(r, 200)); if (box.querySelectorAll('.imgsize-table tbody tr').length >= 2) break }
  return { rows: box.querySelectorAll('.imgsize-table tbody tr').length, text: box.querySelector('.imgsize-table tbody').textContent };
});
const imsCsv = page.waitForEvent('download', { timeout: 15000 }).catch(() => null);
await page.evaluate(() => document.querySelector('#realBody .tool-dl').click());
const imsFile = await imsCsv;
let imsHasBom = false, imsLines = 0;
if (imsFile) { const buf = fs.readFileSync(await imsFile.path()); imsHasBom = buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf; imsLines = buf.toString('utf8').trim().split(/\r?\n/).length }
ok('图片尺寸批量 2 张 + CSV', ims.rows === 2 && /320 × 240/.test(ims.text) && /640 × 480/.test(ims.text) && imsHasBom && imsLines === 3, imsLines + ' lines');

await page.evaluate(() => window.openTool('JSON 结构对比'));
await page.waitForTimeout(900);
const jd = await page.evaluate(() => {
  const box = document.querySelector('#realBody');
  box.querySelector('.jd-old').value = '{"a":1,"b":{"c":2},"arr":[1,2]}';
  box.querySelector('.jd-new').value = '{"a":1,"b":{"c":3,"d":4},"arr":[1,2,3],"e":"x"}';
  box.querySelector('.tool-run').click();
  return box.querySelector('.tool-out').textContent;
});
ok('JSON 结构对比出路径级差异', /\.b\.c/.test(jd) && /\.b\.d/.test(jd) && /\.arr\[2\]/.test(jd) && /新增 3/.test(jd), jd.split('\n')[1]);

await page.evaluate(() => window.openTool('ASCII 艺术字'));
await page.waitForTimeout(900);
const aa = await page.evaluate(async () => {
  const box = document.querySelector('#realBody');
  box.querySelector('.aa-text').value = 'NexTools';
  box.querySelector('.tool-run').click();
  for (let i = 0; i < 50; i++) { await new Promise((r) => setTimeout(r, 200)); if (box.querySelector('.tool-out').textContent.length > 20) break }
  const std = box.querySelector('.tool-out').textContent;
  box.querySelector('.aa-font').value = 'Big';
  box.querySelector('.tool-run').click();
  for (let i = 0; i < 50; i++) { await new Promise((r) => setTimeout(r, 200)); if (box.querySelector('.tool-out').textContent !== std) break }
  return { std, big: box.querySelector('.tool-out').textContent };
});
ok('ASCII 艺术字 Standard / Big 输出不同', /_/.test(aa.std) && aa.std.split('\n').length >= 4 && aa.std !== aa.big, aa.std.split('\n').length + ' lines');

await page.evaluate(() => window.openTool('CSS 边框与圆角'));
await page.waitForTimeout(800);
const bd = await page.evaluate(() => {
  const box = document.querySelector('#realBody');
  const w = box.querySelector('.bd-w'); w.value = '6'; w.dispatchEvent(new Event('input', { bubbles: true }));
  const r = box.querySelector('.bd-r'); r.value = '18'; r.dispatchEvent(new Event('input', { bubbles: true }));
  return box.querySelector('.bd-out').textContent;
});
ok('CSS 边框/圆角实时输出', /border: 6px solid/.test(bd) && /border-radius: 18px/.test(bd), bd.split('\n')[0]);

// 11. Wave 9：本地翻译 UI 挂载（模型 114 MB，回归只验挂载与方向默认值，不跑推理）
await page.evaluate(() => window.openTool('本地翻译'));
await page.waitForTimeout(1600);
const tr = await page.evaluate(() => {
  const box = document.querySelector('#realBody');
  if (!box) return { mount: false };
  const src = box.querySelector('.tr-src'), dir = box.querySelector('.tr-dir');
  return { mount: !!src, dir: dir ? dir.value : '', out: !!box.querySelector('.tr-out'), status: (box.querySelector('.tr-status') || {}).textContent || '' };
});
ok('本地翻译 UI 挂载（中→英默认，113 MB 模型未预载）', tr.mount && tr.dir === 'zh-en' && tr.out && !/加载模型/.test(tr.status), JSON.stringify(tr));

// 12. Wave 10：拍照翻译 UI 挂载（OCR+翻译都懒加载，不跑重模型）
await page.evaluate(() => window.openTool('拍照翻译'));
await page.waitForTimeout(1600);
const pt = await page.evaluate(() => {
  const box = document.querySelector('#realBody');
  if (!box) return { mount: false };
  return { mount: !!box.querySelector('.tool-file'), lang: (box.querySelector('.pt-lang') || {}).value || '', dir: (box.querySelector('.pt-dir') || {}).value || '', out: !!box.querySelector('.pt-out') };
});
ok('拍照翻译 UI 挂载（自动语言/方向，模型未预载）', pt.mount && pt.lang === 'auto' && pt.dir === 'auto' && pt.out, JSON.stringify(pt));

// 13. Wave 11：PaddleOCR 高精度 OCR UI 挂载（模型 32 MB，回归不跑推理）
await page.evaluate(() => window.openTool('PaddleOCR 高精度 OCR'));
await page.waitForTimeout(1600);
const po = await page.evaluate(() => {
  const box = document.querySelector('#realBody');
  if (!box) return { mount: false };
  return { mount: !!box.querySelector('.tool-file'), min: (box.querySelector('.oc-min') || {}).value || '', text: !!box.querySelector('.oc-text') };
});
ok('PaddleOCR UI 挂载（置信度 0.5，模型未预载）', po.mount && po.min === '0.5' && po.text, JSON.stringify(po));

// 14. Wave 12：AI 通用抠图 UI 挂载（U2Netp+ORT 懒加载，不跑推理）
await page.evaluate(() => window.openTool('AI 通用抠图'));
await page.waitForTimeout(1600);
const cu = await page.evaluate(() => {
  const box = document.querySelector('#realBody');
  if (!box) return { mount: false };
  return { mount: !!box.querySelector('.tool-file'), bg: (box.querySelector('.cu-bg') || {}).value || '', cv: !!box.querySelector('.cu-canvas') };
});
ok('AI 通用抠图 UI 挂载（透明背景默认，模型未预载）', cu.mount && cu.bg === 'transparent' && cu.cv, JSON.stringify(cu));

// 15. Wave 13：音频转写摘要 / 图片高清放大 UI 挂载（模型/计算均懒加载）
await page.evaluate(() => window.openTool('音频转写摘要'));
await page.waitForTimeout(1600);
const as = await page.evaluate(() => {
  const box = document.querySelector('#realBody');
  if (!box) return { mount: false };
  return { mount: !!box.querySelector('.tool-file'), lang: (box.querySelector('.as-lang') || {}).value || '', n: (box.querySelector('.as-n') || {}).value || '' };
});
ok('音频转写摘要 UI 挂载（中文/3 句，模型未预载）', as.mount && as.lang === 'chinese' && as.n === '3', JSON.stringify(as));

await page.evaluate(() => window.openTool('图片高清放大'));
await page.waitForTimeout(1400);
const up = await page.evaluate(() => {
  const box = document.querySelector('#realBody');
  if (!box) return { mount: false };
  return { mount: !!box.querySelector('.tool-file'), scale: (box.querySelector('.up-scale') || {}).value || '', sharp: (box.querySelector('.up-sharp') || {}).value || '' };
});
ok('图片高清放大 UI 挂载（2×/锐化 35）', up.mount && up.scale === '2' && up.sharp === '35', JSON.stringify(up));

// 8. 暗色主题持久化
await page.evaluate(() => { if (!document.documentElement.classList.contains('dark')) document.querySelector('#themeBtn').click(); });
await page.waitForTimeout(300);
await page.reload({ waitUntil: 'load' });
await page.waitForTimeout(1300);
ok('暗色主题刷新后保持', await page.evaluate(() => document.documentElement.classList.contains('dark')));

// 暗色下自定义表格不能白底浅字（图片尺寸工具曾整表 1.25:1）
await page.evaluate(() => window.openTool('图片尺寸批量查看'));
await page.waitForTimeout(900);
const darkTable = await page.evaluate(async () => {
  const box = document.querySelector('#realBody');
  const c = document.createElement('canvas'); c.width = 100; c.height = 80;
  const g = c.getContext('2d'); g.fillStyle = '#36c'; g.fillRect(0, 0, 100, 80);
  const blob = await new Promise((r) => c.toBlob(r, 'image/png'));
  const dt = new DataTransfer(); dt.items.add(new File([blob], 'dark.png', { type: 'image/png' }));
  const inp = box.querySelector('.tool-file'); inp.files = dt.files; inp.dispatchEvent(new Event('change', { bubbles: true }));
  await new Promise((r) => setTimeout(r, 300));
  box.querySelector('.tool-run').click();
  for (let i = 0; i < 30; i++) { await new Promise((r) => setTimeout(r, 150)); if (box.querySelector('.imgsize-table td')) break }
  const td = box.querySelector('.imgsize-table td');
  let n = td, bg = '';
  while (n) { const b = getComputedStyle(n).backgroundColor; if (b && b !== 'rgba(0, 0, 0, 0)') { bg = b; break } n = n.parentElement }
  return { bg, color: getComputedStyle(td).color };
});
ok('暗色下图片尺寸表格不白底浅字', darkTable.bg !== 'rgb(255, 255, 255)' && darkTable.color === 'rgb(219, 231, 247)', darkTable.bg + ' / ' + darkTable.color);

// 8. 移动端分类条
await page.setViewportSize({ width: 390, height: 844 });
await page.evaluate(() => document.querySelector('[data-view="directory"]').click());
await page.waitForTimeout(600);
const mc = await page.evaluate(() => ({ shown: getComputedStyle(document.querySelector('#mobileCats')).display !== 'none', n: document.querySelectorAll('#mobileCats button').length }));
await page.evaluate(() => document.querySelector('#mobileCats [data-cat="图像处理"]').click());
await page.waitForTimeout(500);
const mcCount = await page.evaluate(() => (document.querySelector('#resultCount') || {}).textContent);
ok('移动端分类条可用', mc.shown && mc.n === 10 && /图像处理 · \d+/.test(mcCount), mcCount);

ok('无未捕获 JS 错误', errors.length === 0, errors.slice(0, 2).join(' | '));

await browser.close();
const failed = results.filter((r) => !r.pass);
console.log('\n' + (failed.length ? '✗ 回归失败 ' + failed.length + '/' + results.length : '✓ 回归全部通过 ' + results.length + ' 项'));
process.exit(failed.length ? 1 : 0);
