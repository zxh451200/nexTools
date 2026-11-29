/* NexTools 门户 · 分组「文档处理」· TOOLS.md ㉓ 的最后一项：PDF 提取图片
 *
 * 取图路线（与 tools-x/ocr.js 的「PDF 扫描页 OCR」用同一套实测事实，那份文件在本项目里已经把 pdf.js 用通了）：
 *   1) 本站 vendored 的 vendor/pdf.min.js 里 pdfjsLib.version 实测是 2.16.105（那个 3.24.1 是打包进去的 core-js 的版本号，不是 pdf.js）；
 *      GlobalWorkerOptions.workerSrc 必须显式指到 vendor/pdf.worker.min.js，且要绝对 URL —— 相对路径在 worker 里解析不了。
 *   2) 一律用 pdfjsLib.OPS.<符号名> 取操作码，绝不写死数字（这份构建里 paintImageXObject 实测 =85、paintJpegXObject =82，
 *      写死数字一升级 pdf.js 就会静默取错指令）。
 *   3) page.getOperatorList() → {fnArray, argsArray}；paintImageXObject 的参数是 [objId]。
 *   4) page.objs.has(id) 判是否已解码；objs.get(id) 单参数形式在没就绪时会抛异常，
 *      objs.get(id, callback) 双参数形式不抛 —— 两种都要带超时兜底（本工具 8 秒）。
 *   5) 解码对象实测形状 {width, height, interpolate, kind, data}，data 是 Uint8Array 且实测每像素 3 字节（RGB）。
 *      本工具不假设步长：按 data.length / (w*h) 反推 1/2/3/4，反推不出整数就判「这张取不到」并给出原因。
 *   6) 绝不使用 page.render()：它的完成信号靠 requestAnimationFrame 推进，浏览器会暂停后台标签页的动画帧
 *      （ocr.js 里留了实测数据：位图 1.8 秒就画上、promise 到 11 秒仍不 settle）。取原图这条路根本不碰渲染，
 *      也就不受窗口可见性影响。
 *
 * 诚实口径：pdf.js 交出来的是解码后的位图，不是 PDF 里那份原始文件字节；重编成 PNG 通常比原图大得多（扫描件尤其）。
 * 本工具不宣称「无损取出原文件」，只宣称「无损取出解码后的像素」——文案里把这两件事分开写。
 *
 * 写法：ES5（var / function / 字符串拼接），只依赖 H 层与本站 vendor；不引 CDN、不外链、不改 tools.html。 */
(function () {
  var H = (window.__nexH || {});
  if (!H.def) return;

  var KB = 1024, MB = KB * KB;
  var PDF_JS = 'vendor/pdf.min.js', PDF_WORKER_JS = 'vendor/pdf.worker.min.js', ZIP_JS = 'vendor/jszip.min.js';
  var MAX_PDF_BYTES = 60 * MB;    // 上限理由：解码后一张满页位图就要 w*h*4 字节常驻，再乘页数；60 MB 的扫描件先拆再取
  var MAX_PAGES = 12;             // 单趟最多处理的页数（超出如实报，让用户分批）
  var MAX_TOTAL = 40;             // 单趟最多导出的张数（内存兜底：PNG 与解码位图都留在闭包里）
  var OBJ_TIMEOUT_MS = 8000;      // objs 解码等待上限（超过就判「这张取不到」，见文件头第 4 条）
  var MAX_SIDE = 12000;           // 合成 PNG 需要的画布单边上限（浏览器画布上限，超了 toBlob 直接给 null）
  var MAX_PX = 40000000;          // 画布总像素上限（40 Mpx）
  var OPS_NOTE = '操作码全部取自 pdfjsLib.OPS 符号（不写死数字）';

  /* ---------- 显示层（与本仓其他分组同一口径） ---------- */
  function sec(t) { return '【' + t + '】' }
  function L(k, v) { return '  ' + k + ': ' + v }
  function grp(n) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',') }
  function clip(s, n) {
    s = s == null ? '' : String(s);
    if (s.length <= (n || 200)) return s;
    return s.slice(0, n || 200) + '…（截断显示，原长 ' + s.length + ' 字符）';
  }
  function fmtSize(b) {
    if (b == null || isNaN(Number(b))) return '—';
    b = Number(b);
    return b >= MB ? (b / MB).toFixed(2) + ' MB' : b >= KB ? (b / KB).toFixed(1) + ' KB' : Math.round(b) + ' B';
  }
  function mpx(w, h) { return (w * h / 1e6).toFixed(2) + ' Mpx' }
  function f1(v) { return (typeof v === 'number' && isFinite(v)) ? v.toFixed(1) : '—' }
  function f2(v) { return (typeof v === 'number' && isFinite(v)) ? v.toFixed(2) : '—' }
  function detached(el) { return !document.body || !document.body.contains(el) }
  function A(p) { return new URL(p, location.href).href }   // 绝对 URL：workerSrc 只认这个
  function cnError(msg) { var er = new Error(msg); er.__cn = 1; return er }

  // 中英混排下 padEnd 不管宽度，按「中日韩算 2 格」补齐，正文的表才对得齐
  function dwidth(s) {
    var t = String(s), w = 0;
    for (var i = 0; i < t.length; i++) w += /[\u1100-\u115F\u2E80-\uA4CF\uAC00-\uD7A3\uF900-\uFAFF\uFE30-\uFE6F\uFF00-\uFF60\uFFE0-\uFFE6]/.test(t.charAt(i)) ? 2 : 1;
    return w;
  }
  function pad(s, n) {
    var r = String(s), k = n - dwidth(r);
    return k > 0 ? r + new Array(k + 1).join(' ') : r + ' ';
  }

  /* ---------- 控件读取 ---------- */
  function sels(el) { return Array.prototype.slice.call(el.querySelectorAll('.tool-sel')) }
  function nums(el) { return Array.prototype.slice.call(el.querySelectorAll('.tool-num')) }
  function num(el, i, name, min, max) {
    var f = nums(el)[i];
    if (!f) throw new Error('界面缺少「' + name + '」输入框。下一步：刷新本页重来。');
    var raw = String(f.value).trim();
    if (!raw) throw new Error('「' + name + '」是空的。下一步：填 1~' + max + ' 的整数（默认 8）。');
    var v = Number(raw);
    if (!isFinite(v) || Math.floor(v) !== v) throw new Error('「' + name + '」要填整数，现在是「' + raw + '」。');
    if (min != null && v < min) throw new Error('「' + name + '」不能小于 ' + min + '（现在是 ' + v + '）。');
    if (max != null && v > max) throw new Error('「' + name + '」不能大于 ' + max + '（现在是 ' + v + '，再多会撞本机内存上限）。');
    return v;
  }
  function txtOf(el, cls, name) {
    var f = el.querySelector('.' + cls);
    if (!f) throw new Error('界面缺少「' + name + '」输入框。下一步：刷新本页重来。');
    return String(f.value == null ? '' : f.value);
  }
  function pickOne(el, what) {
    var box = el.querySelector('.tool-file');
    var a = box ? Array.prototype.slice.call(box.files || []) : [];
    if (!a.length) throw new Error('还没有选择' + (what || '文件') + '。下一步：点文件框选一份 PDF，再点「提取图片」。');
    return a[0];
  }
  function base(name) {
    var s = String(name || '').replace(/\.[^.]*$/, '').replace(/[^\w一-鿿-]+/g, '_').replace(/^_+|_+$/g, '');
    return s.slice(0, 40) || 'nextools';
  }
  function readBuf(f) {
    if (typeof f.arrayBuffer === 'function') return f.arrayBuffer();
    return new Promise(function (res, rej) {
      var r = new FileReader();
      r.onload = function () { res(r.result) };
      r.onerror = function () { rej(cnError('浏览器读不出这个文件：' + clip(f.name, 60) + '（可能已被移动、被占用或没下载全）。下一步：重新选一次文件。')) };
      r.readAsArrayBuffer(f);
    });
  }
  function settle(p) { return (p && typeof p.catch === 'function') ? p.catch(function () { }) : null }
  function ctx2d(cv) {
    var c = cv.getContext && cv.getContext('2d');
    if (!c) throw cnError('当前环境不支持 Canvas 2D，合成不出位图。下一步：换 Chrome/Edge/Firefox 新版再试。');
    return c;
  }
  function blobFrom(cv, type) {
    if (!cv.toBlob) throw cnError('当前浏览器不支持 canvas.toBlob，导不出 PNG。下一步：换现代浏览器。');
    return new Promise(function (res, rej) {
      cv.toBlob(function (b) { b ? res(b) : rej(cnError('画布导出 PNG 失败（多半是尺寸超了浏览器画布上限或内存不足）。下一步：跳过这张超大图，把范围缩小重来。')) }, type);
    });
  }

  /* ---------- 页码范围（写法与同组 PDF 工具一致：a-b、a-,last、逗号分号混用都收） ---------- */
  function parseRange(s, total) {
    var raw = String(s == null ? '' : s).trim();
    var res = { pages: [], bad: [], note: '' };
    if (!raw) { res.note = 'empty'; return res }
    var src = (/last/i.test(raw) && total) ? raw.replace(/last/gi, String(total)) : raw;
    var parts = src.split(/[,，;；]/), acc = [];
    for (var i = 0; i < parts.length; i++) {
      var p = parts[i].trim();
      if (!p) continue;
      var pair = /^(\d+)\s*[-–~]\s*(\d+)$/.exec(p), openEnd = /^(\d+)\s*[-–~]\s*$/.exec(p), openStart = /^[-–~]\s*(\d+)$/.exec(p);
      if (pair || openEnd || openStart) {
        var a = pair ? Number(pair[1]) : (openEnd ? Number(openEnd[1]) : 1);
        var b = pair ? Number(pair[2]) : (openEnd ? total : Number(openStart[1]));
        if (!(a >= 1)) { res.bad.push(p + '（起始页不能小于 1）'); continue }
        if (!(b >= 1)) { res.bad.push(p + '（结束页读不出来）'); continue }
        if (b < a) { res.bad.push(p + '（区间反了：' + a + ' > ' + b + '）'); continue }
        if (a > total) { res.bad.push(p + '（起始页 ' + a + ' 超出总页数 ' + total + '）'); continue }
        if (b > total) res.bad.push(p + '（结束页 ' + b + ' 超出总页数 ' + total + '，已按 ' + total + ' 截断）');
        for (var k = a; k <= Math.min(b, total); k++) acc.push(k);
        continue;
      }
      if (!/^\d+$/.test(p)) { res.bad.push(p + '（既不是页码，也不是 a-b 区间）'); continue }
      var n = Number(p);
      if (n < 1) { res.bad.push(p + '（页码从 1 开始，0 不是合法页）'); continue }
      if (n > total) { res.bad.push(p + '（超出总页数 ' + total + '）'); continue }
      acc.push(n);
    }
    acc.sort(function (x, y) { return x - y });
    for (var j = 0; j < acc.length; j++) if (acc[j] !== acc[j - 1]) res.pages.push(acc[j]);
    res.note = res.pages.length ? 'ok' : 'nomatch';
    return res;
  }

  /* ---------- 依赖与 pdf.js 入口（错误一律「结论 → 下一步 → 细节」三层） ---------- */
  function depErr(e, path) {
    var m = String((e && (e.message || e)) || '');
    return '依赖没加载成功：' + clip(m, 120) + '。下一步：确认 web/public/' + path + ' 还在（本站不从 CDN 兜底，缺文件就只能停）。';
  }
  function pdfErr(e) {
    var n = (e && e.name) || '', m = (e && e.message) ? String(e.message) : '';
    if (n === 'PasswordException') return '这份 PDF 设了打开密码，pdf.js 读不出内容。下一步：先在阅读器里去掉口令（或另存为无密码副本）再来。细节：' + clip(m, 120);
    if (n === 'InvalidPDFException') return '这不是有效 PDF，或已损坏：文件头／交叉引用表读不出。下一步：确认没被改名、没下载残缺；也可先用「文件类型识别」看它到底是什么。细节：' + clip(m, 120);
    if (n === 'MissingPDFException') return 'PDF 内容缺失：文件可能在选完之后被移动或清空。下一步：重新选一次文件。细节：' + clip(m, 120);
    if (/Unexpected|invalid PDF|not a valid/i.test(m)) return 'PDF 解析失败：' + clip(m, 160) + '（多半是文件截断或不是 PDF）。下一步：换一份能正常打开的 PDF。';
    if (/Invalid page request/i.test(m)) return 'PDF 页码请求越界（库原文：' + clip(m, 120) + '）。下一步：把范围缩小到实际存在的页。';
    return 'PDF 解析失败：' + H.errText(e) + ' 下一步：在阅读器里确认这份能打开，再重来。';
  }
  // 形态与 tools-x/ocr.js:840 完全一致：先设 workerSrc（绝对 URL），再 getDocument(...).promise
  function openPdf(buf) {
    return H.need(PDF_JS, 'pdfjsLib').catch(function (e) { throw cnError(depErr(e, PDF_JS)) }).then(function (g) {
      var lib = g || window.pdfjsLib;
      if (!lib || typeof lib.getDocument !== 'function') {
        throw cnError('pdf.js 没挂上来：' + PDF_JS + ' 里没有全局 pdfjsLib。下一步：确认该文件在 web/public/vendor/ 下还在。');
      }
      lib.GlobalWorkerOptions.workerSrc = A(PDF_WORKER_JS);   // 绝对 URL 指本站：worker 里相对路径不可靠，且绝不让它去 CDN
      // 注意别写成 .catch(pdfErr)：那会把 reject 变成「resolve 出一个字符串」，后面当成文档用就成了假成功
      return lib.getDocument({ data: new Uint8Array(buf), isEvalSupported: false }).promise.then(null, function (e) { throw cnError(pdfErr(e)) });
    });
  }

  /* ---------- 取图三件套（与 ocr.js 同一套实测结论，注释里的数字都来自本机跑通的结果） ---------- */
  // objs.get(id) 单参数形式在未就绪时抛异常；带回调的形式不抛，所以两条都走，外面套 8 秒超时
  function objReady(pg, id) {
    return new Promise(function (res, rej) {
      var over = false;
      var tm = setTimeout(function () {
        if (over) return; over = true;
        rej(cnError('对象 ' + id + ' 在 ' + (OBJ_TIMEOUT_MS / 1000) + ' 秒内没解码出来：这张图嵌的编码本机 pdf.js 解不开（CCITT/JBIG2/JPX 之外的私有编码就是这种表现）。'));
      }, OBJ_TIMEOUT_MS);
      function fin(v) { if (over) return; over = true; clearTimeout(tm); res(v) }
      try {
        if (pg.objs.has(id)) { fin(pg.objs.get(id)); return }
        pg.objs.get(id, function (v) { fin(v) });
      } catch (e) { if (over) return; over = true; clearTimeout(tm); rej(e) }
    });
  }

  function perName(per) {
    return per === 4 ? 'RGBA' : per === 3 ? 'RGB（无 alpha）' : per === 2 ? '灰度 + alpha' : per === 1 ? '灰度' : '每像素 ' + per + ' 字节（认不出）';
  }
  // 步长由字节数反推，不猜版本差异（实测这份构建给的是 RGB，每像素 3 字节）
  function rgbaOf(img) {
    if (!img || !img.width || !img.height || !img.data) return null;
    var w = img.width, h = img.height, d = img.data;
    var per = d.length / (w * h);
    if (per === 4) return { w: w, h: h, per: 4, rgba: (d instanceof Uint8ClampedArray) ? d : new Uint8ClampedArray(d) };
    if (per !== 3 && per !== 2 && per !== 1) return null;   // 1/2/4 位深的 RAW、ImageBitmap 都反推不出整数步长
    var rgba = new Uint8ClampedArray(w * h * 4);
    for (var i = 0, n = w * h; i < n; i++) {
      if (per === 3) { rgba[i * 4] = d[i * 3]; rgba[i * 4 + 1] = d[i * 3 + 1]; rgba[i * 4 + 2] = d[i * 3 + 2]; rgba[i * 4 + 3] = 255 }
      else if (per === 2) { var g2 = d[i * 2]; rgba[i * 4] = g2; rgba[i * 4 + 1] = g2; rgba[i * 4 + 2] = g2; rgba[i * 4 + 3] = d[i * 2 + 1] }
      else { var g1 = d[i]; rgba[i * 4] = g1; rgba[i * 4 + 1] = g1; rgba[i * 4 + 2] = g1; rgba[i * 4 + 3] = 255 }
    }
    return { w: w, h: h, per: per, rgba: rgba };
  }
  // 透明像素合成到白底：带 alpha 的扫描图不铺白，在查看器里透明区会显示成黑色整块
  function canvasFromRgba(r) {
    var tmp = document.createElement('canvas'); tmp.width = r.w; tmp.height = r.h;
    ctx2d(tmp).putImageData(new ImageData(r.rgba, r.w, r.h), 0, 0);
    var cv = document.createElement('canvas'); cv.width = r.w; cv.height = r.h;
    var g = ctx2d(cv);
    g.fillStyle = '#ffffff'; g.fillRect(0, 0, r.w, r.h);
    g.drawImage(tmp, 0, 0);
    return cv;
  }
  // 重复识别：按「解码后像素字节」做 FNV-1a 哈希（不是按 objId——同一张图被多页引用时 objId 会变、字节不变）
  function hashRgba(rgba) {
    var h1 = 0x811c9dc5, h2 = 0x01000193, P1 = 0x01000193;
    for (var i = 0; i < rgba.length; i += 4) {   // 整像素取样：alpha 之外的三个通道 + 步长已足够区分
      h1 = (h1 ^ rgba[i]) >>> 0; h1 = Math.imul(h1, P1) >>> 0;
      h2 = (h2 ^ rgba[i + 1]) >>> 0; h2 = Math.imul(h2, 0x27220a95) >>> 0;
    }
    return (h1 >>> 0).toString(16).padStart(8, '0') + (h2 >>> 0).toString(16).padStart(8, '0') + '-' + rgba.length;
  }

  /* ---------- 逐页收集绘制指令里的 objId ---------- */
  function collectOps(pg) {
    var OPS = (window.pdfjsLib || {}).OPS || {};
    if (!pg || !pg.getOperatorList || !pg.objs || typeof pg.objs.get !== 'function' || typeof pg.objs.has !== 'function' || OPS.paintImageXObject == null) {
      return Promise.resolve({ fail: '这份 pdf.js 构建读不出绘制指令（缺 getOperatorList、缺 objs.get(id, 回调)，或缺 OPS.paintImageXObject 符号）。下一步：确认 ' + PDF_JS + ' 没被换过；本工具不做版本猜测。' });
    }
    var p = null;
    try { p = pg.getOperatorList() } catch (e) { return Promise.resolve({ fail: 'getOperatorList() 直接抛错：' + H.errText(e) }) }
    if (!p || typeof p.then !== 'function') return Promise.resolve({ fail: 'getOperatorList() 没返回 Promise：这版 pdf.js 的接口与工具预期不符。' });
    return p.then(function (op) {
      if (!op || !op.fnArray) return { fail: 'getOperatorList() 返回里没有 fnArray：拿不到绘制指令序列。' };
      var ids = [], masks = 0, jpeg = 0, ops = op.fnArray.length, i;
      for (i = 0; i < ops; i++) {
        var fn = op.fnArray[i];
        if (fn === OPS.paintImageXObject) {
          var a = (op.argsArray && op.argsArray[i]) || [];
          if (a[0] != null) ids.push(a[0]);
        } else if (OPS.paintImageMaskXObject != null && fn === OPS.paintImageMaskXObject) masks++;
        else if (OPS.paintJpegXObject != null && fn === OPS.paintJpegXObject) jpeg++;
      }
      return { ids: ids, masks: masks, jpeg: jpeg, ops: ops, sym: OPS.paintImageXObject };
    }, function (e) {
      return { fail: 'getOperatorList() 失败：' + H.errText(e) + '（这一页大概引用了本机读不出来的资源字典）。' };
    });
  }

  /* ================= 工具注册 ================= */
  H.def('PDF 提取图片', '文档处理', '取出 PDF 内嵌位图原图并逐张导出 PNG（pdf.js · 本机）', '▣', {
    title: 'PDF 提取图片（取解码后的内嵌原图 · 不渲染整页 · PNG 本机导出）',
    // samples 顺序＝DOM 里 input.tool-in / input.tool-num 的出现顺序：页码范围、单页最多取几张
    samples: ['1-3,7', '8'],
    sampleSel: ['png'],           // 第一个 select＝输出形态；第二个（下载哪一张）由运行结果填充，不预填
    sample: '准备含内嵌位图的 PDF（扫描件一页一张大图最直接）；纯文字排版的 PDF 里没有位图，那一页会如实报「矢量绘制」',
    mount: function (el) {
      el.innerHTML = '<input type="file" class="tool-file" accept="application/pdf,.pdf" aria-label="PDF 文件">'
        + '<div class="tool-bar">'
        + '<label class="tool-lbl">页码范围 <input class="tool-in" type="text" placeholder="如 1-3,7；留空＝全部页（最多 ' + MAX_PAGES + ' 页）" aria-label="页码范围"></label>'
        + '<label class="tool-lbl">输出形态 <select class="tool-sel" aria-label="输出形态">'
        + '<option value="png">PNG（解码后无损）</option>'
        + '<option value="pngman">PNG + 尺寸清单</option></select></label>'
        + '<label class="tool-lbl">单页最多取几张 <input class="tool-num" type="number" min="1" max="50" value="8" aria-label="单页最多取几张"></label>'
        + '<label class="tool-lbl">下载哪一张 <select class="pi-pick" aria-label="下载哪一张"><option value="-1">（还没有结果）</option></select></label>'
        + '<label class="tool-lbl"><input type="checkbox" class="pi-zip" checked aria-label="多于一张时打包成 images.zip"> 多于一张时打包 images.zip</label>'
        + '<button class="primary tool-run">提取图片</button><button class="tool-copy">复制结果</button><button class="tool-dl">下载 PNG</button>'
        + '<button type="button" class="pi-zipbtn">打包下载 ZIP</button>'
        + '</div>'
        + '<pre class="tool-out" aria-label="提取结果"></pre>';

      var pick = el.querySelector('.pi-pick');
      var dlBtn = el.querySelector('.tool-dl');
      var zipBtn = el.querySelector('.pi-zipbtn');
      var lastText = '', partial = '', items = [], zipBlob = null, docRef = null;

      function setPick() {
        if (!pick) return;
        if (!items.length) { pick.innerHTML = '<option value="-1">（还没有结果）</option>'; return }
        var h = '';
        for (var i = 0; i < items.length; i++) {
          h += '<option value="' + i + '">第 ' + (i + 1) + ' 张 · 页 ' + items[i].pn + ' · ' + items[i].w + '×' + items[i].h + '</option>';
        }
        pick.innerHTML = h;
        pick.value = '0';
      }
      function pickSelIdx() {
        var v = Number(pick ? pick.value : 0);
        if (!isFinite(v) || v < 0 || v >= items.length) return 0;
        return v;
      }
      function pad2(n) { return (n < 10 ? '0' : '') + n }
      function secs_pages(a) { return a.length ? sec('逐页明细') + '\n' + a.join('\n\n') : sec('逐页明细') + '\n（没有页的明细）' }
      // 每次重新绑：H.download 的第三个参数必须是同步 make，而文件名要跟着「下载哪一张」变，重绑一次就同步一次
      function bindDl() {
        var nm = items.length ? items[pickSelIdx()].name : 'pdf-image.png';
        H.download(el, nm, function () {
          if (!items.length) throw cnError('还没有结果。下一步：选一份 PDF，点「提取图片」。');
          return items[pickSelIdx()].blob;
        });
        if (dlBtn) dlBtn.textContent = items.length ? '下载 PNG（第 ' + (pickSelIdx() + 1) + ' 张）' : '下载 PNG';
      }
      // 异步清理必须接住 rejection：destroy() 没人等，抛出来就是控制台里的静默炸弹
      function destroyDoc() {
        var d = docRef; docRef = null;
        if (d && typeof d.destroy === 'function') { try { settle(d.destroy()) } catch (e) { } }
      }
      function showErr(e) {
        var m = String((e && e.message) || e);
        var msg = /[\u4e00-\u9fa5]/.test(m) ? m : H.errText(e);
        // 已经跑出来的逐页明细比一行报错有用：失败时接在正文后面，而不是整段覆盖掉
        if (!detached(el)) H.set(el, (partial ? partial + '\n\n' : '') + sec('中断') + ' ✗ ' + msg);
      }
      function reset() {
        items = []; zipBlob = null; lastText = ''; partial = '';
        setPick();
        bindDl();
        if (zipBtn) zipBtn.textContent = '打包下载 ZIP';
      }
      reset();
      // 换了「下载哪一张」就立刻同步按钮文案与保存的文件名，别让界面停在上一条的选择上
      if (pick) pick.onchange = function () { if (items.length) bindDl() };

      H.set(el, '选好 PDF 再点「提取图片」。\n'
        + '这条路只取 PDF 里已解码的内嵌位图（不渲染整页，所以切到后台标签页也不会停）；扫描件一页一张大图最快。\n'
        + '注意：取出来的是解码位图重编的 PNG，不等于「从 PDF 里抠出的原始文件字节」，体积通常比 PDF 里那份原图大。');

      H.bind(el, function () {
        var f = pickOne(el, 'PDF 文件（.pdf）');
        if (!/\.pdf$/i.test(String(f.name || '')) && String(f.type || '') !== 'application/pdf') {
          throw cnError('「' + clip(f.name, 60) + '」的扩展名与 MIME 都不像 PDF。下一步：确认没被改名；Word/Excel 请先在办公软件里导出成 PDF。');
        }
        if (!f.size) throw cnError('这个文件是 0 字节：多半没下载全或被占用。下一步：重新保存或重新选一次。');
        if (f.size > MAX_PDF_BYTES) {
          throw cnError('PDF ' + fmtSize(f.size) + ' 超过本机上限 ' + fmtSize(MAX_PDF_BYTES) + '：一张满页位图解码后要占 宽×高×4 字节，几十页同时驻留会让浏览器假死。下一步：先用「PDF 拆分」拆出要取图的那几页。');
        }
        var rangeInput = txtOf(el, 'tool-in', '页码范围');
        var mode = (sels(el)[0] || {}).value || 'png';
        var maxPer = num(el, 0, '单页最多取几张', 1, 50);
        var wantZip = !!(el.querySelector('.pi-zip') || {}).checked;
        reset();

        H.set(el, 'PDF 解析中…（pdf.js 在本站 vendor 下解析，文件不出本机）');
        var t0 = Date.now();

        return readBuf(f).then(function (buf) {
          return openPdf(buf).then(function (doc) {
            docRef = doc;
            var total = doc.numPages || 0;
            if (!total) throw cnError('这份 PDF 读出 0 页：空文档或已损坏。下一步：在阅读器里确认能打开，或换一份文件。');
            var rng = parseRange(rangeInput, total);
            if (rng.note === 'nomatch') {
              throw cnError('页码范围「' + clip(rangeInput, 60) + '」在这份 ' + total + ' 页的文件里没有有效页。'
                + (rng.bad.length ? '不合法的写法：' + rng.bad.join('；') + '。' : '') + '下一步：改成如 1-3,7，或整栏留空取全部页。');
            }
            var pages = rng.pages.slice(), rangeNote = '';
            // 「留空＝全部页」是界面承诺，就得在这里真的把页码铺满：只写注释不填 pages 会静默产出 0 张（真机点检抓到过）
            if (rng.note === 'empty') {
              for (var z = 1; z <= total; z++) pages.push(z);
              rangeNote = '页码范围留空 → 取全部 ' + total + ' 页（单趟仍受 ' + MAX_PAGES + ' 页上限约束，超出会写明）';
            }
            var over = 0;
            if (pages.length > MAX_PAGES) { over = pages.length - MAX_PAGES; pages = pages.slice(0, MAX_PAGES) }

            var OPS = (window.pdfjsLib || {}).OPS || {};
            var segs = [], skips = [], doneN = 0, truncated = 0, dupPairs = [], hashSeen = {};
            var maxSym = OPS.paintImageXObject, maxJpegSym = OPS.paintJpegXObject, maxMaskSym = OPS.paintImageMaskXObject;

            function head() {
              var a = [
                sec('运行环境'),
                L('文件', (f.name || '未命名') + ' · ' + fmtSize(f.size) + ' · 全文 ' + total + ' 页 · 本次处理 ' + pages.length + ' 页' + (over ? '（另有 ' + over + ' 页被单趟上限 ' + MAX_PAGES + ' 页截断，请分批）' : '')),
                L('页码写法', '「' + clip(rangeInput || '（留空）', 60) + '」→ ' + (pages.length <= 12 ? pages.join(',') : pages.slice(0, 12).join(',') + '…共 ' + pages.length + ' 页') + (rangeNote ? ' · ' + rangeNote : '')),
                rng.bad.length ? L('被忽略的写法', rng.bad.join('；')) : null,
                L('pdf.js', 'pdfjsLib.version=' + (window.pdfjsLib && window.pdfjsLib.version ? window.pdfjsLib.version : '未提供') + ' · ' + OPS_NOTE + '：paintImageXObject=' + maxSym + '、paintImageMaskXObject=' + maxMaskSym + '、paintJpegXObject=' + maxJpegSym),
                L('pdf.worker', A(PDF_WORKER_JS)),
                L('取图方式', '逐页 getOperatorList() 收 paintImageXObject 的 objId → page.objs 带回调 + ' + (OBJ_TIMEOUT_MS / 1000) + ' 秒超时取解码位图 → 按字节数反推步长（1/2/3/4）→ 铺白底合成 → canvas.toBlob("image/png")'),
                L('不做的事', '不调用 page.render()：它的完成信号靠 requestAnimationFrame 推进，浏览器会暂停后台标签页的动画帧（实测位图 1.8 秒画上、promise 11 秒不 settle），见 tools-x/ocr.js 同段注释'),
                L('本次额度', '单页最多取 ' + maxPer + ' 张 · 单趟最多导出 ' + MAX_TOTAL + ' 张 · 画布上限 单边 ' + grp(MAX_SIDE) + ' px / ' + (MAX_PX / 1e6) + ' Mpx'),
                L('输出形态', mode === 'pngman' ? 'PNG + 尺寸清单（清单同时写进 zip 里的 清单.tsv）' : 'PNG（解码后无损）'),
                L('全程本机', 'pdf.js 在本站 vendor 下，文件不出本机；PNG 与 ZIP 都在浏览器内存里生成，不发任何外部请求')
              ];
              return a.filter(Boolean).join('\n');
            }
            function boundary() {
              return [
                sec('能力边界（如实说）'),
                '· 只处理 PDF 内嵌位图（paintImageXObject 指向的对象）。矢量路径、文字轮廓、渐变这些「画」出来的内容没有位图可取，',
                '  对应页会如实报「这一页没有内嵌位图」，不会静默少一张。',
                '· 不做页面渲染：本工具压根不调 page.render()。要整页合成效果（多图叠放、图文同层）请用「PDF 页面整理」或阅读器另存。',
                '· 取到的是解码后的位图，不是 PDF 里那份原始文件字节：重编 PNG 通常比 PDF 里的原图大得多（扫描件尤其明显），',
                '  想保留原始编码（DCTDecode 直接抠流）得走另一条取法，本站目前不做，也不宣称做到了。',
                '· 不自动去重，只标注：同一张图被多页引用时会重复导出。重复的判定方式是「按解码后像素字节做 FNV-1a 哈希」，',
                '  不是按 objId —— 跨页引用时 objId 会变、字节不变，只有字节哈希认得出这种重复。',
                '· 1 位透明掩膜（paintImageMaskXObject）不是整幅图，是形状的 alpha，本工具只计数、不导出。',
                '· 旧式 paintJpegXObject 直绘通道交出来的是 ImageBitmap，没有 data 字节可还原，本工具只计数并报原因。',
                '· CCITT／JBIG2／JPX 这些 pdf.js 自己解得动的编码会走 objs 拿解码结果；解不动或反推不出整像素步长的（1/2/4 位深 RAW）',
                '  就报「这张取不到」并附原因，不会静默少一张。',
                '· 单趟最多 ' + MAX_PAGES + ' 页、' + MAX_TOTAL + ' 张、PDF ' + fmtSize(MAX_PDF_BYTES) + '：都是本机内存兜底，不是格式限制。',
                '· 与同组「PDF 扫描页 OCR」的关系：那个工具用同一套取图逻辑，但直接把内嵌原图喂给引擎、不落盘；本工具负责导出成 PNG。',
                '  取出来的 PNG 可以直接交给「图片 OCR 文字识别」，不需要先转格式。'
              ].join('\n');
            }
            function manifest() {
              var ls = [pad('序号', 6) + pad('页', 5) + pad('对象', 14) + pad('宽', 7) + pad('高', 7) + pad('Mpx', 7) + pad('色彩形态', 16) + pad('每点像素', 11) + pad('约dpi', 8) + pad('PNG体积', 12) + '重复'];
              for (var i = 0; i < items.length; i++) {
                var it = items[i];
                ls.push(pad(i + 1, 6) + pad(it.pn, 5) + pad(clip(it.objId, 12), 14) + pad(it.w, 7) + pad(it.h, 7) + pad((it.w * it.h / 1e6).toFixed(2), 7)
                  + pad(it.form, 16) + pad(f2(it.pppt), 11) + pad(it.dpi, 8) + pad(fmtSize(it.bytes), 12) + (it.dupOf ? '与第 ' + it.dupOf + ' 张同哈希' : '否'));
              }
              return ls.join('\n');
            }
            function tsv() {
              var ls = ['序号\t页\t对象\t宽\t高\tMpx\t色彩形态\t字节步长\t每点像素\tdpi\tPNG字节\t重复于'];
              for (var i = 0; i < items.length; i++) {
                var it = items[i];
                ls.push([i + 1, it.pn, it.objId, it.w, it.h, (it.w * it.h / 1e6).toFixed(2), it.form, it.per, it.pppt.toFixed(2), it.dpi, it.bytes, it.dupOf || ''].join('\t'));
              }
              return ls.join('\n');
            }
            function symStr(v) { return v == null ? '这份构建没有该符号' : String(v) }
            function summary() {
              var a = [
                sec('汇总'),
                L('取到', items.length + ' 张 PNG（合计 ' + fmtSize(totalBytes()) + '）· 计划处理 ' + pages.length + ' 页 · 实际走完 ' + doneN + ' 页'),
                L('跳过', skips.length + ' 项' + (skips.length ? '（逐条原因见下方「跳过明细」，没有一项被静默丢掉）' : '（无）')),
                L('重复', dupPairs.length ? dupPairs.join('；') : '没有两张图的像素字节哈希相同')
              ];
              if (truncated) a.push(L('被额度截断', truncated + ' 张图没有去取（单页上限 ' + maxPer + ' 张 / 单趟上限 ' + MAX_TOTAL + ' 张）。下一步：把范围缩小，或调高「单页最多取几张」再来一趟。'));
              a.push(L('耗时', ((Date.now() - t0) / 1000).toFixed(2) + ' s · 全程本机内存，没有落盘、没有外部请求'));
              a.push(L('生命周期', 'pdf 文档已 destroy、每页已 cleanup；PNG 只留在本工具的内存里，离开本页即释放'));
              return a.join('\n');
            }
            function totalBytes() {
              var n = 0;
              for (var i = 0; i < items.length; i++) n += items[i].bytes;
              return n;
            }
            function skipDetail() {
              if (!skips.length) return '';
              var a = [sec('跳过明细（每张都给原因）')];
              for (var i = 0; i < skips.length; i++) a.push('  页 ' + skips[i].pn + ' · 对象 ' + skips[i].id + ' → ' + skips[i].why);
              return a.join('\n');
            }
            function progress(extra) {
              partial = head() + '\n\n' + sec('进度') + '已完成 ' + doneN + '/' + pages.length + ' 页 · 已取到 ' + items.length + ' 张'
                + (extra ? ' · ' + extra : '') + '\n\n' + segs.join('\n\n');
              if (detached(el)) return;
              H.set(el, partial);
            }

            function pushPageSeg(pn, w0, h0, info, lines) {
              var one = [sec('第 ' + pn + ' 页 · 页面尺寸 ' + w0 + '×' + h0 + ' pt')];
              one.push(L('绘制指令', info.ops + ' 条 · paintImageXObject（符号 ' + symStr(maxSym) + '）' + info.ids.length + ' 次 · 透明掩膜（' + symStr(maxMaskSym) + '）' + info.masks + ' 次 · 旧式 JPEG 直绘（' + symStr(maxJpegSym) + '）' + info.jpeg + ' 次'));
              if (info.jpeg) one.push('  注：旧式 paintJpegXObject 交出的是 ImageBitmap，没有可还原的像素字节，本工具只计数（见能力边界）。');
              if (info.masks) one.push('  注：透明掩膜是形状的 alpha 通道、不是整幅图，本工具不导出。');
              for (var i = 0; i < lines.length; i++) one.push(lines[i]);
              segs.push(one.join('\n'));
              doneN++;
              progress('第 ' + pn + ' 页已扫完');
            }

            function takePage(pg, pn, w0, h0, info) {
              var lines = [], idx = 0, stop = false;
              function next() {
                if (stop) return Promise.resolve();
                if (idx >= info.ids.length) return Promise.resolve();
                if (items.length >= MAX_TOTAL) {
                  truncated += info.ids.length - idx;
                  stop = true;
                  lines.push('  ✗ 已到单趟上限 ' + MAX_TOTAL + ' 张，这一页剩下的 ' + (info.ids.length - idx) + ' 张没有去取。下一步：缩小页码范围再跑一趟。');
                  return Promise.resolve();
                }
                if (idx >= maxPer) {
                  truncated += info.ids.length - idx;
                  stop = true;
                  lines.push('  ✗ 已超过「单页最多取 ' + maxPer + ' 张」，这一页剩下的 ' + (info.ids.length - idx) + ' 张没有去取。下一步：调高这个额度，或按面积挑图。');
                  return Promise.resolve();
                }
                var id = info.ids[idx];
                idx++;
                return objReady(pg, id).then(function (img) {
                  var r = rgbaOf(img);
                  if (!r) {
                    var perGuess = (img && img.data && img.width && img.height) ? (img.data.length / (img.width * img.height)) : null;
                    var why = perGuess == null
                      ? 'objs 给回的对象没有 width/height/data 字段（形状不是 {width,height,interpolate,kind,data}）：这版 pdf.js 交出的可能是 ImageBitmap，像素读不到。'
                      : 'data 字节数 ÷ 像素数 = ' + f2(perGuess) + '，反推不出整像素步长（只认 1/2/3/4 字节）：可能是 1/2/4 位深的 RAW，本工具不猜。';
                    skips.push({ pn: pn, id: id, why: why });
                    lines.push('  ✗ 对象 ' + id + ' 跳过：' + why);
                    return next();
                  }
                  if (r.w > MAX_SIDE || r.h > MAX_SIDE || r.w * r.h > MAX_PX) {
                    var w1 = '解码后 ' + r.w + '×' + r.h + '（' + mpx(r.w, r.h) + '）超过浏览器画布上限（单边 ' + grp(MAX_SIDE) + ' px / ' + (MAX_PX / 1e6) + ' Mpx），合成不出 PNG。';
                    skips.push({ pn: pn, id: id, why: w1 });
                    lines.push('  ✗ 对象 ' + id + ' 跳过：' + w1);
                    return next();
                  }
                  var cv = canvasFromRgba(r);
                  return blobFrom(cv, 'image/png').then(function (blob) {
                    cv.width = 1; cv.height = 1;
                    var h = hashRgba(r.rgba);
                    var dupOf = hashSeen[h] != null ? hashSeen[h] : null;
                    if (dupOf == null) hashSeen[h] = items.length + 1;
                    else dupPairs.push('第 ' + (items.length + 1) + ' 张与第 ' + dupOf + ' 张像素字节同哈希（都保留、未删）');
                    var pppt = r.w / Math.max(1, w0);
                    var dpi = Math.round(pppt * 72);
                    var it = {
                      pn: pn, objId: id, w: r.w, h: r.h, per: r.per, form: perName(r.per), pppt: pppt, dpi: dpi,
                      bytes: blob.size, blob: blob, dupOf: dupOf, hash: h,
                      name: base(f.name) + '_p' + pn + '_' + (items.length + 1) + '_' + r.w + 'x' + r.h + '.png'
                    };
                    items.push(it);
                    lines.push([
                      '  ✓ 第 ' + items.length + ' 张 · 对象 ' + id + ' · ' + r.w + '×' + r.h + '（' + mpx(r.w, r.h) + '）',
                      '      色彩形态: ' + it.form + '（data 字节数 ÷ 像素数 = ' + r.per + ' 反推得出，不是写死的）',
                      '      换算: 页面宽 ' + w0 + ' pt → 每点 ' + f2(pppt) + ' 像素 → 约 ' + dpi + ' dpi（dpi = 宽像素 ÷ 页宽pt × 72）',
                      '      PNG: ' + fmtSize(blob.size) + '；解码位图本身 ' + fmtSize(r.w * r.h * r.per) + '（不写盘，只在内存里）',
                      '      说明: 这是 pdf.js 解码后的位图重新编码的 PNG，不是 PDF 里那份原始字节；原图若是 DCTDecode（JPEG），',
                      '            重编 PNG 通常会大不少，这是容器与再编码的代价，本工具不宣称取到了原始文件。',
                      dupOf != null ? '      重复: 与第 ' + dupOf + ' 张像素字节同哈希（已按「不自动去重」保留两张）' : '      重复: 否'
                    ].join('\n'));
                    progress('刚取到第 ' + items.length + ' 张');
                    return next();
                  });
                }, function (e) {
                  var m = String((e && e.message) || e);
                  var why = /[\u4e00-\u9fa5]/.test(m) ? m : H.errText(e);
                  skips.push({ pn: pn, id: id, why: why });
                  lines.push('  ✗ 对象 ' + id + ' 跳过：' + why + ' 下一步：在阅读器里把这一页另存成图片，再用「图片 OCR 文字识别」或图像工具处理。');
                  return next();
                });
              }
              return next().then(function () {
                if (!info.ids.length) {
                  lines.push('  ✗ 这一页没有内嵌位图：' + info.ops + ' 条绘制指令里 paintImageXObject 出现 0 次（透明掩膜 ' + info.masks + ' 次）。'
                    + '这页是矢量绘制／文字层，没有位图可取，不是本工具漏了。');
                  skips.push({ pn: pn, id: '—', why: '这一页没有内嵌位图（' + info.ops + ' 条指令、0 次 paintImageXObject）：矢量绘制页' });
                }
                pushPageSeg(pn, w0, h0, info, lines);
              });
            }

            function onePage(pn) {
              if (items.length >= MAX_TOTAL) {
                segs.push(sec('第 ' + pn + ' 页 · 未处理') + '\n  前面的页已经把单趟 ' + MAX_TOTAL + ' 张额度用完了。下一步：把这一页单独写进页码范围再跑一趟。');
                doneN++;
                return Promise.resolve();
              }
              return doc.getPage(pn).then(function (pg) {
                var w0 = 0, h0 = 0;
                try {
                  var vp = pg.getViewport({ scale: 1 });
                  w0 = Math.round(vp.width); h0 = Math.round(vp.height);
                } catch (e) { w0 = 0; h0 = 0 }
                return collectOps(pg).then(function (info) {
                  if (info.fail) {
                    skips.push({ pn: pn, id: '整页', why: info.fail });
                    segs.push(sec('第 ' + pn + ' 页 · 取不到') + '\n  ✗ ' + info.fail + '\n  下一步：在阅读器里把这一页另存成图片，或反馈给站长更新 pdf.js。');
                    doneN++;
                    try { pg.cleanup() } catch (e) { }
                    return null;
                  }
                  return takePage(pg, pn, w0, h0, info).then(function () {
                    try { pg.cleanup() } catch (e) { }
                    return null;
                  });
                });
              }, function (e) {
                var m = String((e && e.message) || e);
                var why = /[\u4e00-\u9fa5]/.test(m) ? m : pdfErr(e);
                skips.push({ pn: pn, id: '整页', why: '这一页取不出来：' + why });
                segs.push(sec('第 ' + pn + ' 页 · 取不到') + '\n  ✗ ' + why + '\n  下一步：把这个页码从范围里去掉，或换一份 PDF。');
                doneN++;
                progress('这一页失败，继续下一页');
                return null;
              });
            }

            progress('');
            var chain = Promise.resolve();
            for (var ii = 0; ii < pages.length; ii++) (function (pn) {
              chain = chain.then(function () { return onePage(pn) });
            })(pages[ii]);

            return chain.then(function () {
              if (!items.length) return null;
              if (!(wantZip && items.length > 1)) return null;
              return H.need(ZIP_JS, 'JSZip').catch(function (e) { throw cnError(depErr(e, ZIP_JS)) }).then(function (g) {
                var Z = g || window.JSZip;
                if (!Z) throw cnError('打包库没加载成功：' + ZIP_JS + ' 里没有全局 JSZip。下一步：确认该文件在 web/public/vendor/ 下还在，或改用「下载 PNG」逐张保存。');
                var zip = new Z();
                for (var i = 0; i < items.length; i++) {
                  zip.file(pad2(i + 1) + '_' + items[i].name, items[i].blob);   // 前缀序号：实测 JSZip 同名会静默覆盖，丢一张不可接受
                }
                if (mode === 'pngman') zip.file('清单.tsv', new Blob([tsv()], { type: 'text/plain;charset=utf-8' }));
                return zip.generateAsync({ type: 'blob' }).then(function (b) { zipBlob = b });
              });
            }).then(function () {
              // 正文必须在文档解析成功的同一层作用域里拼：head/manifest/summary/segs 只在这层可见
              var parts = [head()];
              parts.push(sec('关于「原始字节」的一句话') + '\n  pdf.js 交出的是解码后的位图，本工具把它重新编成 PNG：像素无损、容器换了。'
                + '\n  PDF 里那份原图通常是 DCTDecode（JPEG）／CCITT／JBIG2／Flate，体积往往比导出的 PNG 小。'
                + '\n  本工具不宣称「取到了 PDF 里的原始文件」，想保留原始编码需要另一条取法（本站目前不做）。');
              if (mode === 'pngman' && items.length) parts.push(sec('尺寸清单') + '\n' + manifest());
              parts.push(summary());
              var sd = skipDetail();
              if (sd) parts.push(sd);
              parts.push(secs_pages(segs));
              parts.push(boundary());
              parts.push(sec('下一步') + '\n  · 逐张：用「下载哪一张」选一条，再点「下载 PNG」。'
                + '\n  · 整包：' + (items.length > 1 ? (wantZip && zipBlob ? '点「打包下载 ZIP」（' + fmtSize(zipBlob.size) + '，含 ' + items.length + ' 张 PNG' + (mode === 'pngman' ? ' + 清单.tsv' : '') + '）。' : '勾上「多于一张时打包 images.zip」再跑一次，就能整包下载。') : '本次只有 ' + items.length + ' 张，直接用「下载 PNG」。')
                + '\n  · 要认字：导出的 PNG 可直接交给「图片 OCR 文字识别」；如果只是想在 PDF 上认字，用同组的「PDF 扫描页 OCR」更省事（它取同一套内嵌原图，不需要先导出）。');
              if (!items.length) {
                parts.push(sec('结论') + ' ✗ 一张都没取到。常见原因有两个：这份 PDF 本来就没有内嵌位图（文字排版／纯矢量，那该用「PDF 转纯文本」），'
                  + '或图都在「单页最多取几张」的额度之外。逐条原因见上面的「跳过明细」。下一步：把范围缩到 1 页、额度调到 20 再试一次。');
              }
              lastText = parts.join('\n\n');
              partial = lastText;
              setPick();
              bindDl();
              if (zipBtn) zipBtn.textContent = zipBlob ? '打包下载 ZIP（' + fmtSize(zipBlob.size) + '）' : '打包下载 ZIP';
              if (!detached(el)) H.set(el, lastText);
              destroyDoc();
              return null;
            });
          });
        }).catch(function (e) { destroyDoc(); showErr(e) });
      });

      H.bindCopy(el, function () { return lastText || '' });
      // .tool-dl 由 bindDl() 绑（文件名跟着「下载哪一张」变），这里不再重复绑一次
      if (zipBtn) {
        zipBtn.onclick = function () {
          try {
            if (!items.length) throw cnError('还没有结果。下一步：选一份 PDF，点「提取图片」。');
            if (!zipBlob) {
              throw cnError('本次没有生成 ZIP（只有 ' + items.length + ' 张图，或没勾「多于一张时打包 images.zip」）。下一步：勾上再跑一次，或用「下载 PNG」逐张保存。');
            }
            var u = URL.createObjectURL(zipBlob);
            var a = document.createElement('a'); a.href = u; a.download = 'images.zip'; a.click();
            setTimeout(function () { URL.revokeObjectURL(u) }, 3000);
          } catch (e) { H.set(el, '✗ ' + H.errText(e)) }
        };
      }
    }
  });
})();
