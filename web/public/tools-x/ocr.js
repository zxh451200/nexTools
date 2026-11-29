/* NexTools 门户 · 分组「本地 OCR」（TOOLS.md ⑤「OCR 轻量/离线」档：tesseract.js 5.1.1 + pdf.js 3.24.1）
 *
 * 2 个工具：
 *   1) 图片 OCR 文字识别 —— 本机 Canvas 预处理（灰度 / 2× 整数放大（最近邻+凸角修圆）/ OTSU 或固定阈值二值化）
 *                            + 本站 vendor 里的 tesseract.js；多文件按并发上限 1 串行跑。
 *   2)  PDF 扫描页 OCR   —— 本站已验证的 pdf.js 逐页渲染成位图：无文字层的页走 OCR，有文字层的页默认直接抽取。
 *
 * 引擎与路径（都在本机实测或对着打包源码核过，不是凭记忆写的）：
 *   引擎随包放在本站：vendor/ocr/{tesseract.min.js,worker.min.js,tesseract-core-simd-lstm.wasm.js,.wasm}；
 *   用 H.need('vendor/ocr/tesseract.min.js','Tesseract') 拿全局（UMD：t.Tesseract=r()，浏览器里 self=window）。
 *   createWorker(langs, oem, options, config)：oem 传 1（打包里 LSTM_ONLY:1）——oem=1 只会去取 *-simd-lstm.* 那套核，
 *   换 oem 就得连对应的核一起打包，否则报 Failed to load（vendor/ocr/README-FORMATS.txt 记了同一句）。
 *   workerPath/corePath/langPath/cachePath 一律给绝对 URL：worker 由 workerBlobURL 包成 blob worker，
 *   里面那句 importScripts 解析不了相对路径（实测报 The URL 'vendor/ocr/worker.min.js' is invalid）。
 *   corePath 是目录（结尾带 /）；gzip 不传也默认 true，所以 langPath 下要放 <lang>.traineddata.gz。
 *   langPath 为空时内核会回落 jsdelivr 的 @tesseract.js-data —— 本站永远显式传 langPath，杜绝走 CDN。
 *   logger/errorHandler 在主线程被摘出来、不进 postMessage（打包里 o=["logger","errorHandler"]），传函数不会 DataCloneError；
 *   status 只有五种：loading tesseract core / initializing tesseract / loading language traineddata /
 *   initializing api / recognizing text（已按中文映射）。
 *   setParameters 内部就是遍历 SetVariable(键, 值)，所以这里直接写原生参数名 tessedit_pageseg_mode，不猜驼峰映射。
 *   res.data 实测键：text/hocr/tsv/box/unlv/osd/pdf/imageColor/imageGrey/imageBinary/confidence/blocks/
 *   layoutBlocks/paragraphs/lines/words/symbols/psm/oem/version/rotateRadians/debug；
 *   打包里 defaultOutput 只默认开 text/blocks/hocr/tsv（layoutBlocks、box、osd、pdf 默认 false）。
 *   行对象字段（对着 tesseract-core-simd-lstm.wasm.js 里 getBoundingBox/getBaseline 的实现核对）：
 *   bbox={x0,y0,x1,y1}、baseline={x0,y0,x1,y1,has_baseline}；confidence 在 skipRecognition 时是 null —— 全按可缺失处理。
 *   冷启动实测 24.7 s（10 MB 语言包 + wasm 初始化），就绪后单张 canvas 导出的 PNG 识别 670 ms、confidence 93。
 *
 * 语言包默认不在仓库里（有意为之）：vendor/ocr/lang/ 只有部署时人工放进去的 *.traineddata.gz（单语言 11 MB）。
 * 所以本工具先逐个 HEAD 探测「装没装」再填下拉；HEAD 不被支持（405/501/400/抛错/200 却是 HTML 兜底页）就退化成
 * 「不探测、直接尝试加载、失败给中文指引」；一个都没装时只给部署步骤，绝不偷偷从 unpkg/jsdelivr 取（门户硬约束）。
 *
 * pdf.js 的真实调用形态照 tools-x/aiwork.js:157 与 tools-x/docs.js:26（不改那两个文件）：
 *   全局名是 pdfjsLib（不是 PDFJSlib）；先 pdfjsLib.GlobalWorkerOptions.workerSrc='vendor/pdf.worker.min.js'；
 *   getDocument({data:new Uint8Array(buf),isEvalSupported:false}).promise（返回的是对象，文本抽取要拿它的 .promise）
 *   → doc.numPages → doc.getPage(i)（i 从 1 开始）→ page.getTextContent({normalizeWhitespace,disableFontFace})
 *   → tc.items[]，每项有 str/transform（[5]=y、[4]=x）/height → 用完 p.cleanup()；
 *   渲染：page.getViewport({scale}) → page.render({canvasContext,viewport}) 返回 RenderTask，
 *   vendor/pdf.min.js 里核对过 class RenderTask{ get promise(){...capability.promise } cancel(){...} }。
 *
 * 输出全部走 H.set（textContent）与 createElement，不把用户内容拼进 HTML，没有注入面；
 * 不新增常驻定时器：只有一个 leaveGuard 的 500ms 轮询（照 media2.js:166 的写法），在 free() 里连同 worker、
 * objectURL、画布一起释放；每次写结果前检查容器是否已脱离文档（detached），迟到的响应不再往页面里写东西。 */
(function () {
  var H = window.__nexH;
  if (!H) return;

  var KB = 1024, MB = KB * KB;
  var OCR_JS = 'vendor/ocr/tesseract.min.js', WORKER_JS = 'vendor/ocr/worker.min.js';
  var OCR_DIR = 'vendor/ocr/', LANG_DIR = 'vendor/ocr/lang/', CACHE_DIR = 'vendor/ocr/cache/';
  var PDF_JS = 'vendor/pdf.min.js', PDF_WORKER_JS = 'vendor/pdf.worker.min.js';
  var OEM = 1;                 // LSTM_ONLY：只配 *-simd-lstm 核（见文件头）
  var PSM_DEF = '3';           // PDF 工具固定 3（自动分页）；图片工具开放给用户
  var LOW_CONF = 50;           // 低于这个置信度的行逐行点名
  var MAX_LINE_SHOW = 400;     // 单文件/单页最多列出的行数
  var MAX_OCR_PX = 40000000;   // 允许交给引擎的最大像素数（40 Mpx）
  var MAX_OCR_SIDE = 12000;    // 单边像素上限
  var RENDER_TIMEOUT_MS = 25000; // 单页渲染硬超时：渲染循环靠 requestAnimationFrame 推进，标签页在后台时浏览器会暂停它
  var MAX_IMG_BYTES = 40 * MB; // 单张图片体积上限
  var MAX_PDF_PAGES = 25;      // 单趟最多处理的页数
  var MAX_PDF_BYTES = 80 * MB; // PDF 体积上限（再大浏览器解析会假死）
  var PREVIEW_MAX = 8;         // PDF 预览缩略图最多几张

  /* ---------- 候选语言（写死；本机装没装由探测决定） ---------- */
  var LANGS = [
    ['eng', '英文'], ['chi_sim', '简体中文'], ['chi_tra', '繁体中文'], ['jpn', '日文'], ['kor', '韩文'],
    ['deu', '德文'], ['fra', '法文'], ['spa', '西班牙文'], ['rus', '俄文'], ['por', '葡萄牙文'],
    ['ita', '意大利文'], ['nld', '荷兰文']
  ];
  function langName(code) {
    for (var i = 0; i < LANGS.length; i++) if (LANGS[i][0] === code) return LANGS[i][1];
    return code;
  }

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
  function fmtMs(ms) {
    if (ms == null || isNaN(Number(ms))) return '—';
    ms = Number(ms);
    return ms < 1000 ? Math.round(ms) + ' ms' : ms < 60000 ? (ms / 1000).toFixed(2) + ' s'
      : Math.floor(ms / 60000) + ' 分 ' + ((ms % 60000) / 1000).toFixed(1) + ' 秒';
  }
  function mpx(w, h) { return (w * h / 1e6).toFixed(2) + ' Mpx' }
  function f1(v) { return (typeof v === 'number' && isFinite(v)) ? v.toFixed(1) : '—' }
  function pct(v) { return (typeof v === 'number' && isFinite(v)) ? (v * 100).toFixed(1) + '%' : '—' }
  function note(m) { if (window.toast) { try { toast(m) } catch (e) { } } }
  function detached(el) { return !document.body || !document.body.contains(el) }
  // 照 media2.js / netflow.js：只在任务期间轮询「是否已离开本工具」，离开即释放；close 把 pagehide 监听一起摘掉
  function leaveGuard(el, stop) {
    var ctl = window.AbortController ? new AbortController() : null;
    function close() { clearInterval(t); if (ctl) { try { ctl.abort() } catch (e) { } } }
    var t = setInterval(function () { if (detached(el)) { close(); try { stop() } catch (e) { } } }, 500);
    window.addEventListener('pagehide', function () { close(); try { stop() } catch (e) { } }, ctl ? { signal: ctl.signal } : { once: true });
    return close;
  }

  /* ---------- 控件读取 ---------- */
  function sels(el) { return Array.prototype.slice.call(el.querySelectorAll('.tool-sel')) }
  function nums(el) { return Array.prototype.slice.call(el.querySelectorAll('.tool-num')) }
  function sel(el, i, name) {
    var f = sels(el)[i];
    if (!f) throw new Error('界面缺少「' + (name || '选项') + '」下拉框。下一步：刷新本页重来。');
    return f.value;
  }
  // 数字框：allowEmpty=true 时空着返回 null（「二值化阈值 留空=自动(OTSU)」要用）
  function num(el, i, name, allowEmpty, min, max) {
    var f = nums(el)[i];
    if (!f) throw new Error('界面缺少「' + (name || '数值') + '」输入框。下一步：刷新本页重来。');
    var raw = String(f.value).trim();
    if (!raw) {
      if (allowEmpty) return null;
      throw new Error('「' + (name || '数值') + '」是空的。下一步：填个数字再点运行。');
    }
    var v = Number(raw);
    if (!isFinite(v)) throw new Error('「' + (name || '数值') + '」要填数字，现在是「' + raw + '」。');
    if (min != null && v < min) throw new Error('「' + (name || '数值') + '」不能小于 ' + min + '（现在是 ' + v + '）。');
    if (max != null && v > max) throw new Error('「' + (name || '数值') + '」不能大于 ' + max + '（现在是 ' + v + '）。');
    return v;
  }
  function txtOf(el, cls, name) {
    var f = el.querySelector('.' + cls);
    if (!f) throw new Error('界面缺少「' + (name || '文本') + '」输入框。下一步：刷新本页重来。');
    return String(f.value == null ? '' : f.value);
  }
  function pickFiles(el, what) {
    var box = el.querySelector('.tool-file');
    var a = box ? Array.prototype.slice.call(box.files || []) : [];
    if (!a.length) throw new Error('还没有选择' + (what || '文件') + '。下一步：点文件框选好，再点运行。');
    return a;
  }
  function pickOne(el, what) { return pickFiles(el, what)[0] }
  function base(name) {
    var s = String(name || '').replace(/\.[^.]*$/, '').replace(/[^\w一-鿿-]+/g, '_').replace(/^_+|_+$/g, '');
    return s.slice(0, 40) || 'nextools';
  }
  function readBuf(f) {
    if (typeof f.arrayBuffer === 'function') return f.arrayBuffer();
    return new Promise(function (res, rej) {
      var r = new FileReader();
      r.onload = function () { res(r.result) };
      r.onerror = function () { rej(new Error('浏览器读不出这个文件：' + clip(f.name, 60) + '（可能已被移动、被占用或没下载全）')) };
      r.readAsArrayBuffer(f);
    });
  }
  // 异步清理必须接住 rejection：terminate()/destroy() 没人等，抛出来就是控制台里的静默炸弹
  function settle(p) { return (p && typeof p.catch === 'function') ? p.catch(function () { }) : null }
  function terminate(w) { if (w && typeof w.terminate === 'function') { try { settle(w.terminate()) } catch (e) { } } }

  /* ---------- 主按钮两用：空闲＝启动，运行中＝取消（做完当前这一步就停） ---------- */
  function bindRun(el, fn) {
    H.bind(el, fn);
    var b = el.querySelector('.tool-run');
    if (!b) return;
    var orig = b.onclick;
    b.onclick = function (ev) {
      if (b.getAttribute('data-busy') === '1') {
        if (el.__job) el.__job.cancel = true;
        b.textContent = '正在取消…（做完当前这一步就停）';
        return;
      }
      return orig && orig.call(b, ev);
    };
  }
  function beginJob(el, label) {
    el.__job = { cancel: false };
    var b = el.querySelector('.tool-run');
    if (b) { b.setAttribute('data-busy', '1'); b.textContent = label || '进行中…（点我取消）' }
    return el.__job;
  }
  function endJob(el, label) {
    var b = el.querySelector('.tool-run');
    if (b) { b.removeAttribute('data-busy'); b.textContent = label || '开始' }
    el.__job = null;
  }

  /* ---------- 画布 ---------- */
  function ctx2d(cv) {
    var c = cv.getContext && cv.getContext('2d');
    if (!c) throw new Error('当前环境不支持 Canvas 2D，取不到像素，OCR 无法进行。下一步：换 Chrome/Edge/Firefox 新版。');
    return c;
  }
  function blobFrom(cv, type) {
    if (!cv.toBlob) throw new Error('当前浏览器不支持 canvas.toBlob，导不出位图。');
    return new Promise(function (res, rej) {
      cv.toBlob(function (b) { b ? res(b) : rej(new Error('画布导出失败（多半是尺寸超了浏览器上限或内存不足）')) }, type);
    });
  }
  function putPx(cv, px) {
    var g = ctx2d(cv);
    cv.width = px.w; cv.height = px.h;
    var img = null;
    if (typeof ImageData === 'function') {
      try { img = new ImageData(new Uint8ClampedArray(px.d), px.w, px.h) } catch (e) { img = null }
    }
    if (!img) { img = g.createImageData(px.w, px.h); img.data.set(new Uint8ClampedArray(px.d)) }
    g.putImageData(img, 0, 0);
  }

  /* ================= 像素处理（纯函数，不碰 DOM，可在 Node 里直接跑） ================= */
  function pxBuf(w, h, d) { return { w: w, h: h, d: d } }
  function clonePx(p) { return pxBuf(p.w, p.h, new Uint8ClampedArray(p.d)) }
  // 亮度用 Rec.601，与 tesseract 内部灰度口径一致，也最贴近肉眼看到的暗度
  function luma(d, i) { return 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2] }
  function grayBytes(p) {
    var out = new Uint8Array(p.w * p.h), d = p.d;
    for (var i = 0, k = 0; k < out.length; i += 4, k++) out[k] = Math.round(luma(d, i));
    return out;
  }
  function toGray(p) {
    var o = clonePx(p), d = o.d;
    for (var i = 0, k = 0; k < d.length; i += 4, k++) {
      var g = Math.round(luma(d, i));
      d[i] = d[i + 1] = d[i + 2] = g;                      // alpha 原样保留
    }
    return o;
  }
  function histOf(lum) {
    var h = [], i;
    for (i = 0; i < 256; i++) h[i] = 0;
    for (i = 0; i < lum.length; i++) h[lum[i] & 255]++;
    return h;
  }
  // OTSU：类间方差最大的阈值。双峰图上应落在两峰之间的谷底。
  // 口径：第 i 次迭代代表「类0 = [0..i]」，所以 sumB 必须先把 i 这一档累加进来再算均值，
  // 否则类0 的均值少算一档，argmax 会整体往右偏（实测带噪双峰能偏到 226，把背景也判成墨）。
  function otsuHist(hist, total) {
    var sum = 0, i;
    for (i = 0; i < 256; i++) sum += i * hist[i];
    var sumB = 0, wB = 0, best = -1, thr = 0;
    for (i = 0; i < 256; i++) {
      sumB += i * hist[i];
      wB += hist[i]; if (!wB) continue;
      var wT = total - wB; if (!wT) break;
      var mB = sumB / wB, mT = (sum - sumB) / wT;
      var between = wB * wT * (mB - mT) * (mB - mT);
      if (between > best) { best = between; thr = i }
    }
    return { thr: thr, variance: best };
  }
  function statsOf(p) {
    var lum = grayBytes(p), sum = 0, min = 255, max = 0, hist = histOf(lum), levels = 0;
    for (var i = 0; i < lum.length; i++) {
      var v = lum[i]; sum += v;
      if (v < min) min = v;
      if (v > max) max = v;
    }
    for (var k = 0; k < 256; k++) if (hist[k]) levels++;
    return {
      mean: lum.length ? sum / lum.length : 0, min: lum.length ? min : 0, max: lum.length ? max : 0,
      hist: hist, levels: levels, total: lum.length, lum: lum
    };
  }
  // 墨色占比：luma <= thr 的比例（纸白字黑，「暗」就是字）。阈值口径与 binarize 保持一致。
  function inkRatio(st, thr) {
    if (!st.total) return 0;
    var n = 0, lum = st.lum;
    for (var i = 0; i < lum.length; i++) if (lum[i] <= thr) n++;
    return n / lum.length;
  }
  function binarize(p, thr) {
    var o = clonePx(p), d = o.d, used = thr, auto = false;
    if (used == null || !isFinite(used)) {
      used = otsuHist(statsOf(p).hist, o.w * o.h).thr;
      auto = true;
    }
    used = Math.max(0, Math.min(255, Math.round(used)));
    var black = 0;
    for (var i = 0; i < d.length; i += 4) {
      var g = Math.round(luma(d, i));
      var v = g <= used ? 0 : 255;              // otsuHist 的口径：类0＝[0..thr]，所以是 <= 而不是 <
      d[i] = d[i + 1] = d[i + 2] = v;
      if (!v) black++;
    }
    return { out: o, thr: used, auto: auto, ink: d.length ? black / (d.length / 4) : 0 };
  }
  // 整数倍放大 + 边缘保持（2×，全程不插值，因此不会沿笔画边生成一堆中间灰阶——那正是二值化最怕的）：
  //   第 1 步 最近邻：每个源像素铺成 2×2 同色块（均匀区与平直边缘的结果与「放大两倍」完全一致，不糊）。
  //   第 2 步 凸角修圆：源像素 A 的某个角方向上，若该角的两个轴向邻域同色且不等于 A、对角像素也与它们同色，
  //          并且 A 在另外两侧仍然连着同色像素（D==A 或 R==A 之类），就把 A 那一格的输出像素改成邻色。
  //   效果：笔画/字块的凸角被切掉一个输出像素（阶梯边变顺），平直边与孤立点一个像素都不动
  //   （孤立点之所以不动，正是因为「A 在另外两侧连着同色」这条不成立，不会被整体吃掉）。
  //   注意：本函数不调 MAME 的那套 Scale2x 规则——凭记忆抄那张表会做错（我在直边用例上实测过：
  //   记成「左==上?A:上 / 右==下?A:下」的版本会把黑白直边跑成交错条纹），这里用可验证的自建规则并把性质写进测试。
  function upscale2(p) {
    var w = p.w, h = p.h, d = p.d, W = w * 2, Hh = h * 2;
    var o = pxBuf(W, Hh, new Uint8ClampedArray(W * Hh * 4)), od = o.d;
    function idx(x, y) { return ((y * w) + x) * 4 }
    function inRange(x, y) { return x >= 0 && y >= 0 && x < w && y < h }
    // 比的是 RGBA 四个通道，不是下标（写成 i1===i2 会让整条修圆规则永不触发——测试抓到的）
    function same(i1, i2) {
      return d[i1] === d[i2] && d[i1 + 1] === d[i2 + 1] && d[i1 + 2] === d[i2 + 2] && d[i1 + 3] === d[i2 + 3];
    }
    // 第 1 步：最近邻铺块
    for (var y = 0; y < h; y++) {
      for (var x = 0; x < w; x++) {
        var s = idx(x, y);
        for (var dy = 0; dy < 2; dy++) {
          for (var dx = 0; dx < 2; dx++) {
            var t = ((y * 2 + dy) * W + (x * 2 + dx)) * 4;
            for (var c = 0; c < 4; c++) od[t + c] = d[s + c];
          }
        }
      }
    }
    // 第 2 步：凸角修圆（读源图，不读已改过的输出，避免相互污染）
    // 四角：左上(ox=0,oy=0) 看 上+左+左上，并要求 下或右 与 A 同色；其余三角同理旋转
    var CORNERS = [
      { dx: 0, dy: 0, n1: [-1, 0], n2: [0, -1], dg: [-1, -1], keep: [[1, 0], [0, 1]] },   // 左上角
      { dx: 1, dy: 0, n1: [1, 0], n2: [0, -1], dg: [1, -1], keep: [[-1, 0], [0, 1]] },   // 右上角
      { dx: 0, dy: 1, n1: [-1, 0], n2: [0, 1], dg: [-1, 1], keep: [[1, 0], [0, -1]] },   // 左下角
      { dx: 1, dy: 1, n1: [1, 0], n2: [0, 1], dg: [1, 1], keep: [[-1, 0], [0, -1]] }   // 右下角
    ];
    for (y = 0; y < h; y++) {
      for (x = 0; x < w; x++) {
        var a = idx(x, y);
        for (var k = 0; k < 4; k++) {
          var cf = CORNERS[k];
          var x1 = x + cf.n1[0], y1 = y + cf.n1[1], x2 = x + cf.n2[0], y2 = y + cf.n2[1], xd = x + cf.dg[0], yd = y + cf.dg[1];
          if (!inRange(x1, y1) || !inRange(x2, y2) || !inRange(xd, yd)) continue;   // 图边界不修圆，免得啃掉整行
          var p1 = idx(x1, y1), p2 = idx(x2, y2), pd = idx(xd, yd);
          if (!same(p1, p2) || same(p1, a) || !same(p1, pd)) continue;
          var attached = false;
          for (var q = 0; q < cf.keep.length; q++) {
            var xk = x + cf.keep[q][0], yk = y + cf.keep[q][1];
            if (inRange(xk, yk) && same(idx(xk, yk), a)) { attached = true; break }
          }
          if (!attached) continue;                       // 孤立点：四个角都不动，笔画端点不会被吃掉
          var t2 = ((y * 2 + cf.dy) * W + (x * 2 + cf.dx)) * 4;
          for (var c2 = 0; c2 < 4; c2++) od[t2 + c2] = d[p1 + c2];
        }
      }
    }
    return o;
  }
  var PRE = { none: '不处理', gray: '灰度', binary: '自适应二值化', up2: '放大 2×', up2bin: '放大 2× + 二值化' };
  // 预处理链：返回目标像素 + 链路说明 + 前后统计（识别率就卡在这一步，必须报清楚）
  function preprocess(px, mode, thrInput, job) {
    var steps = [], cur = px, bin = null;
    function sizeGuard(w, h) {
      if (w > MAX_OCR_SIDE || h > MAX_OCR_SIDE) {
        throw new Error('预处理后 ' + w + '×' + h + '，单边超过上限 ' + MAX_OCR_SIDE + ' px。下一步：改用「不处理」或「灰度」，或先裁掉无关区域。');
      }
      if (w * h > MAX_OCR_PX) {
        throw new Error('预处理后 ' + mpx(w, h) + '，超过本工具上限 ' + (MAX_OCR_PX / 1e6) + ' Mpx。下一步：关掉放大，或先裁图。');
      }
    }
    sizeGuard(cur.w, cur.h);
    if (mode === 'gray' || mode === 'binary' || mode === 'up2bin') { cur = toGray(cur); steps.push('灰度(Rec.601)') }
    if (mode === 'up2' || mode === 'up2bin') {
      sizeGuard(cur.w * 2, cur.h * 2);
      if (job && job.cancel) throw new Error('__CANCEL__');
      cur = upscale2(cur); steps.push('整数放大 2×（最近邻+凸角修圆，不插值）');
    }
    if (mode === 'binary' || mode === 'up2bin') {
      bin = binarize(cur, thrInput == null ? null : Math.round(thrInput));
      cur = bin.out;
      steps.push((bin.auto ? 'OTSU 自动二值化（阈值 ' : '固定阈值二值化（阈值 ') + bin.thr + '）');
    }
    if (!steps.length) steps.push('原样送入（只解码，不改像素）');
    return { px: cur, steps: steps, bin: bin, before: statsOf(px), after: statsOf(cur), mode: mode };
  }

  /* ================= 语言包探测与中文指引 ================= */
  function A(p) { return new URL(p, location.href).href }   // 绝对 URL：importScripts 与 fetch 都要它
  function langUrl(code) { return A(LANG_DIR) + code + '.traineddata.gz' }
  // 'yes'=200 且不像兜底页 / 'no'=明确不是 200 / 'unknown'=HEAD 不被支持或抛错 → 退化为不探测
  function probeLang(code) {
    if (typeof fetch !== 'function') return Promise.resolve('unknown');
    return fetch(langUrl(code), { method: 'HEAD' }).then(function (r) {
      if (r.status === 405 || r.status === 501 || r.status === 400) return 'unknown';
      var ct = '';
      try { ct = (r.headers && r.headers.get('content-type')) || '' } catch (e) { }
      if (r.ok && /text\/html/i.test(ct)) return 'unknown';  // 静态服务把未知路径吐成首页也是 200，不作数
      return r.ok ? 'yes' : 'no';
    }, function () { return 'unknown' });
  }
  var PROBE_CACHE = 'nex_ocr_lang_probe';
  function probeAll() {
    // 语言包是部署时人工投放的，短时间内不会变：探测结果缓存 24 小时，
    // 否则每开一次工具都要对 12 个语言各发一个 HEAD（全缺时就是 12 条 404 噪声）。
    try {
      var c = JSON.parse(localStorage.getItem(PROBE_CACHE) || 'null');
      var ttl = (c && Array.isArray(c.r) && c.r.every(function (x) { return x.state !== 'yes' })) ? 5 * 60e3 : 864e5;
      if (c && Array.isArray(c.r) && c.r.length === LANGS.length && Date.now() - Number(c.t || 0) < ttl) return Promise.resolve(c.r);
    } catch (e) { }
    var out = [], chain = Promise.resolve();
    LANGS.forEach(function (l) {
      chain = chain.then(function () {
        return probeLang(l[0]).then(function (s) { return { code: l[0], name: l[1], state: s } },
          function () { return { code: l[0], name: l[1], state: 'unknown' } });
      }).then(function (r) { out.push(r) });
    });
    return chain.then(function () {
      try { localStorage.setItem(PROBE_CACHE, JSON.stringify({ t: Date.now(), r: out })) } catch (e) { }
      return out;
    });
  }
  function probeLine(res) {
    var yes = [], no = [], unk = [];
    res.forEach(function (r) { (r.state === 'yes' ? yes : r.state === 'no' ? no : unk).push(r) });
    var line = '语言包探测（HEAD ' + A(LANG_DIR) + '<lang>.traineddata.gz）：';
    line += '\n  本机已装 : ' + (yes.length ? yes.map(function (c) { return c.code + ' ' + c.name }).join('，') : '无');
    line += '\n  未装     : ' + (no.length ? no.map(function (c) { return c.code }).join(', ') : '无');
    if (unk.length) line += '\n  未探测   : ' + unk.map(function (c) { return c.code }).join(', ') + '（HEAD 不被支持或被兜底 → 已全部放进下拉，以实际能否加载为准）';
    if (!yes.length && !unk.length) line += '\n  ⇒ 一个都没装：按下面的部署指引放文件，本工具不会去 CDN 兜底。';
    return line;
  }
  var INSTALL = [
    sec('本机没有可用的 OCR 语言包') + '（探测的是本站 ' + LANG_DIR + ' 下的 <lang>.traineddata.gz；门户硬约束不走 CDN，缺文件就没有字模）。',
    '下一步（做完刷新本页）：',
    '  1) 从上游 tessdata_fast 仓库（Apache-2.0）取 eng.traineddata.gz（约 11 MB）放进 web/public/vendor/ocr/lang/；',
    '     要认简体中文，同一目录再放 chi_sim.traineddata.gz（繁中 chi_tra、日文 jpn 依此类推）。',
    '  2) npm 上的 @tesseract.js-data/eng 发布的也是同一份 traineddata.gz，放进来同样能跑；但授权口径以 tessdata_fast 的',
    '     Apache-2.0 正文为准——那个 npm 包里不含 LICENSE、package.json 字段写 MIT 不作数（详见 vendor/LICENSES.md）。',
    '  3) 本站把 web/dist 内嵌进 Go 二进制，只放 public 不重建的话前端拿不到：cd web && npm run build，再重启服务。',
    '细节：语言包一个都没装时，本工具不会去 unpkg/jsdelivr 兜底。'
  ].join('\n');

  function tesseractErr(e, langs) {
    var msg = (e && (e.message || e)) ? String(e.message || e) : String(e);
    if (/traineddata|@tesseract\.js-data|Network error while fetching|Response code: 404/i.test(msg)) {
      return '语言包 ' + langs.join('+') + ' 加载失败：' + A(LANG_DIR) + ' 下没有对应的 <lang>.traineddata.gz（或这台的 gzip 解不开）。'
        + '\n库原文：' + clip(msg, 200) + '\n\n' + INSTALL;
    }
    if (/Failed to load/i.test(msg)) {
      return '引擎内核没取到：oem=1（LSTM）只加载 tesseract-core-simd-lstm.wasm(.js)，文件名对不上就是这句 Failed to load。'
        + '\n下一步：确认 ' + OCR_DIR + ' 下那四个文件都在；不要把 oem 改成 0/2（改就得连对应的核一起打包）。'
        + '\n库原文：' + clip(msg, 200);
    }
    if (/invalid|importScripts/i.test(msg)) {
      return 'worker 脚本路径没被接受（blob worker 里的 importScripts 只认绝对 URL，相对路径会报 invalid）。'
        + '\n下一步：刷新本页重来；仍失败说明 ' + WORKER_JS + ' 不在本站目录下。'
        + '\n库原文：' + clip(msg, 200);
    }
    if (/WebAssembly|simd|wasm/i.test(msg)) {
      return 'WASM 内核起不来（浏览器不提供 WebAssembly，或这份 SIMD 构建的指令集不被支持）。'
        + '\n下一步：换 Chrome/Edge/Firefox 新版。'
        + '\n库原文：' + clip(msg, 200);
    }
    return '本地 OCR 引擎起不来：' + H.errText(e) + '\n下一步：核对 ' + OCR_DIR + ' 是否完整、语言包是否已放好。\n\n' + INSTALL;
  }

  var STATUS_CN = {
    'loading tesseract core': '加载 wasm 内核',
    'initializing tesseract': '内核初始化',
    'loading language traineddata': '读取语言包（首次约 10 MB，之后走 IndexedDB 缓存）',
    'initializing api': 'API 初始化',
    'recognizing text': '识别文字'
  };
  function makeWorker(T, langs, onStatus) {
    if (!T || typeof T.createWorker !== 'function') {
      throw new Error('tesseract.js 没挂上来：' + OCR_JS + ' 里没有全局 Tesseract.createWorker。下一步：确认该文件在 web/public/vendor/ocr/ 下还在。');
    }
    return T.createWorker(langs, OEM, {
      workerPath: A(WORKER_JS),
      corePath: A(OCR_DIR),          // 目录，结尾带 /
      langPath: A(LANG_DIR),         // 显式指本站，绝不让它回落 jsdelivr
      cachePath: A(CACHE_DIR),
      gzip: true,
      logger: function (m) {
        if (!m || typeof m.status !== 'string') return;
        var p = (typeof m.progress === 'number') ? Math.round(m.progress * 100) : null;
        try { onStatus(STATUS_CN[m.status] || m.status, p) } catch (e) { }
      }
    }).catch(function (e) { throw new Error(tesseractErr(e, langs)) });
  }
  // 原生参数名直接写：setParameters 内部就是遍历 SetVariable(键, 值)
  function applyParams(w, psm) {
    return w.setParameters({ tessedit_pageseg_mode: String(psm), preserve_interword_spaces: '1' });
  }

  /* ---------- 结果行与置信度（字段一律按可缺失处理） ---------- */
  // 自己写好的中文错误带个标记，外层不再二次包装（否则会叠出一句互相矛盾的兜底说明）
  function cnError(msg) { var er = new Error(msg); er.__cn = 1; return er }
  function numOrNull(v) { return (typeof v === 'number' && isFinite(v)) ? v : null }
  function pushLine(arr, o) {
    var b = o && o.bbox;
    arr.push({
      text: (o && typeof o.text === 'string') ? o.text : '',
      conf: numOrNull(o && o.confidence),
      bbox: (b && typeof b.x0 === 'number' && typeof b.y0 === 'number') ? b : null   // 拿不到就当没有，不猜
    });
  }
  function linesOf(data) {
    var out = [], i;
    if (data && Array.isArray(data.lines) && data.lines.length) {
      for (i = 0; i < data.lines.length; i++) pushLine(out, data.lines[i]);
      return out;
    }
    var blocks = (data && Array.isArray(data.blocks)) ? data.blocks : [];
    for (i = 0; i < blocks.length; i++) {
      var paras = blocks[i].paragraphs || [];
      for (var p = 0; p < paras.length; p++) {
        var ls = paras[p].lines || [];
        for (var k = 0; k < ls.length; k++) pushLine(out, ls[k]);
      }
    }
    if (out.length) return out;
    var s = (data && typeof data.text === 'string') ? data.text : '';
    if (!s) return out;
    var g = numOrNull(data.confidence);
    s.split(/\r?\n/).forEach(function (x) { out.push({ text: x, conf: g, bbox: null }) });
    return out;
  }
  function charCount(s) { return String(s == null ? '' : s).replace(/\s/g, '').length }
  function confStats(lines) {
    var vals = [], low = [], sum = 0, min = null, minAt = -1;
    for (var i = 0; i < lines.length; i++) {
      var c = lines[i].conf;
      if (c == null) continue;
      vals.push(c); sum += c;
      if (min == null || c < min) { min = c; minAt = i }
      if (c < LOW_CONF) low.push(i + 1);
    }
    return {
      n: vals.length, avg: vals.length ? sum / vals.length : null, min: min, minLine: minAt < 0 ? null : minAt + 1,
      low: low, unknown: lines.length - vals.length
    };
  }
  function lineReport(lines) {
    var a = [], n = Math.min(lines.length, MAX_LINE_SHOW);
    for (var i = 0; i < n; i++) {
      var c = lines[i].conf == null ? '[无置信度]' : '[' + lines[i].conf.toFixed(0) + ']';
      var pos = lines[i].bbox ? ' (x' + lines[i].bbox.x0 + ',y' + lines[i].bbox.y0 + ')' : '';
      a.push('  ' + (i + 1) + '. ' + c + ' ' + lines[i].text + pos);
    }
    if (lines.length > n) a.push('  …逐行只列前 ' + n + ' 行（共 ' + lines.length + ' 行），完整文本用「复制结果」或「下载 txt」。');
    return a;
  }
  var LIMITS_IMG = [
    sec('能力边界（如实说）'),
    '· 本地 tesseract(LSTM) 对屏幕截图、印刷体、规整排版最有效；对手写、倾斜/透视、低分辨率小字、密集表格明显不如',
    '  服务端高精度方案（TOOLS.md 把那一档给了 PaddleOCR）。本工具不做手写识别，也不做倾斜矫正。',
    '· 这是字符识别，不是语义理解：不做排版还原、不猜语义；多栏与表格里的线可能串行，需要结构就按行号自己切。',
    '· PDF 请走「PDF 扫描页 OCR」（扫描页）或「PDF 转纯文本」（有文字层的页，抽取比 OCR 又准又快）。',
    '· 只有放对文件的语种才认得出；没装的语种会在探测里列成「未装」，不会静默出乱码。',
    '· 全程在本机浏览器里算，图与文字都不出本机；代价是首次要等引擎与语言包（实测冷启动约 25 秒）。',
    '· 置信度是引擎自报值，不等于准确率：90 分也可能认错字，关键内容请回原文核对。'
  ];

  /* ================= 工具一：图片 OCR 文字识别 ================= */
  var IMG_ACCEPT = /\.(png|jpe?g|webp|bmp|gif|apng)$/i;
  var IMG_MIME = /^image\/(png|jpe?g|webp|bmp|gif|x-ms-bmp)$/i;

  // 探测还没回来时先把 12 个候选全列出来（标「未探测」）：否则用户一进来就点运行，
  // 空列表会被误报成「本机没装语言包」，而真实情况只是还没探完。
  function unknownRes() {
    return LANGS.map(function (l) { return { code: l[0], name: l[1], state: 'unknown' } });
  }
  function buildLangSel(langSel) {
    return function (res) {
      while (langSel.firstChild) langSel.removeChild(langSel.firstChild);
      var yes = res.filter(function (r) { return r.state === 'yes' });
      var list = yes.length ? yes : res.filter(function (r) { return r.state !== 'no' });
      if (!list.length) {
        var o0 = document.createElement('option');
        o0.value = ''; o0.textContent = '（本机没有已探测到的语言包）';
        langSel.appendChild(o0);
        return;
      }
      var keep = langSel.value;
      list.forEach(function (r) {
        var o = document.createElement('option');
        o.value = r.code;
        o.textContent = r.code + ' ' + r.name + ((r.state === 'unknown' && !yes.length) ? '（未探测）' : '');
        langSel.appendChild(o);
      });
      // 默认选中：用户已选且仍在列表里就保留 > 简中 > 英文 > 第一个可用（中英混排截图最常见，eng 兜底字母与数字）
      if (list.some(function (r) { return r.code === keep })) langSel.value = keep;
      else langSel.value = list.some(function (r) { return r.code === 'chi_sim' }) ? 'chi_sim'
        : (list.some(function (r) { return r.code === 'eng' }) ? 'eng' : list[0].code);
    };
  }

  H.def('图片 OCR 文字识别', '图像处理', '本地识别截图与照片文字，带预处理与逐行置信度', '文', {
    title: '图片 OCR 文字识别（本站 tesseract.js · Canvas 预处理 · 多文件串行）',
    // 本工具唯一的文本类控件是「二值化阈值」，而它必须留空才等于 OTSU 自动，所以故意不给 samples 数组：
    // 只给 sample —— 门户 fillSample 找不到 .tool-in 时会把它 toast 出来，正好告诉用户该准备什么文件。
    sample: '准备 png/jpg/jpeg/webp/bmp/gif 的截图或照片（屏幕截图/印刷体效果最好；要认中文请先在本机放 chi_sim.traineddata.gz）',
    sampleSel: ['chi_sim', 'binary', PSM_DEF],   // 与 DOM 里三个 select 的顺序一一对应：语言 / 预处理 / PSM
    mount: function (el) {
      el.innerHTML = '<input type="file" class="tool-file" multiple accept="image/png,image/jpeg,image/webp,image/bmp,image/gif,.png,.jpg,.jpeg,.webp,.bmp,.gif" aria-label="图片文件（可多选）">'
        + '<div class="tool-bar">'
        + '<label class="tool-lbl">语言 <select class="tool-sel" aria-label="OCR 语言"></select></label>'
        + '<label class="tool-lbl">预处理 <select class="tool-sel" aria-label="预处理方式">'
        + '<option value="none">不处理</option><option value="gray">灰度</option><option value="binary" selected>自适应二值化</option>'
        + '<option value="up2">放大 2×</option><option value="up2bin">放大 2× + 二值化</option></select></label>'
        + '<label class="tool-lbl">二值化阈值 <input class="tool-num" type="number" min="0" max="255" step="1" placeholder="留空=自动(OTSU)" aria-label="二值化阈值 0-255"></label>'
        + '<label class="tool-lbl">PSM <select class="tool-sel" aria-label="页面分割模式">'
        + '<option value="1">1 自动定向+分页</option><option value="3" selected>3 自动分页（默认，最常用）</option>'
        + '<option value="4">4 单栏（保留分页）</option><option value="6">6 整块单一文本</option><option value="7">7 单行文本</option>'
        + '<option value="11">11 稀疏文字（海报/散落）</option><option value="12">12 稀疏文字+定向</option></select></label>'
        + '<button class="primary tool-run">开始识别</button><button class="tool-copy">复制结果</button><button class="tool-dl">下载 txt</button>'
        + '</div>'
        + '<pre class="tool-out" aria-label="识别结果"></pre>'
        + '<div class="tool-out" aria-label="预处理结果预览"><div class="ocr-pv-tip">预览区：下面是真正交给引擎的那张预处理图（大图请横向滚动）。</div>'
        + '<canvas class="ocr-pv" style="display:block;max-width:100%;height:auto" aria-label="预处理结果画布"></canvas></div>';

      var pv = el.querySelector('.ocr-pv'), tip = el.querySelector('.ocr-pv-tip'), langSel = sels(el)[0];
      var fillLang = buildLangSel(langSel);
      fillLang(unknownRes());   // 先按候选列满（标未探测），探测回来再收窄：避免「点得太快＝没装语言包」的误报
      var lastText = '', lvGuard = null, worker = null, objUrl = '';

      H.set(el, '准备中：正在探测本机装了哪些 OCR 语言包（' + A(LANG_DIR) + '）…\n'
        + '首次识别要等引擎就绪（实测冷启动约 25 秒：约 10 MB 语言包 + wasm 初始化），进度会写在这里，不是卡死。');
      probeAll().then(function (res) {
        if (detached(el)) return;
        fillLang(res);
        tip.textContent = probeLine(res);
      }).catch(function (e) {
        if (!detached(el)) H.set(el, '✗ 语言包探测失败：' + H.errText(e) + '\n下一步：直接点「开始识别」试一次，真加载失败会给出中文指引与部署步骤。');
      });

      function revokeUrl() { if (objUrl) { URL.revokeObjectURL(objUrl); objUrl = '' } }
      // 任务跑完就把 500ms 轮询关掉：worker 已 terminate、objectURL 已回收，留个常驻定时器没意义
      function stopGuard() { if (lvGuard) { try { lvGuard() } catch (e) { } lvGuard = null } }
      function free() {
        stopGuard();
        terminate(worker); worker = null;
        revokeUrl();
        try { pv.width = 1; pv.height = 1 } catch (e) { }
      }
      function loadImage(f) {
        revokeUrl();
        objUrl = URL.createObjectURL(f);
        return new Promise(function (res, rej) {
          var im = new Image();
          im.onload = function () { res(im) };
          im.onerror = function () { rej(new Error('浏览器解不开这张图：' + clip(f.name, 60) + '。下一步：确认它能被系统图片查看器打开；GIF 只取首帧。')) };
          im.src = objUrl;
        });
      }
      function readPx(f) {
        return loadImage(f).then(function (im) {
          var w = im.naturalWidth || im.width, h = im.naturalHeight || im.height;
          if (!w || !h) throw new Error('这张图解出来是 ' + w + '×' + h + '，没有可用像素：文件多半是 0 字节或被截断。');
          var cv = document.createElement('canvas');
          cv.width = w; cv.height = h;
          var g = ctx2d(cv);
          g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, h);   // 透明 PNG 先铺白底，否则字会被 alpha 合成压黑
          g.drawImage(im, 0, 0);
          var d = new Uint8ClampedArray(g.getImageData(0, 0, w, h).data);
          revokeUrl();                                       // 像素已到手，立刻回收 objectURL
          return { px: pxBuf(w, h, d), w: w, h: h };
        });
      }

      bindRun(el, function () {
        var files = pickFiles(el, '图片（png/jpg/jpeg/webp/bmp/gif）');
        for (var i = 0; i < files.length; i++) {
          var nm = String(files[i].name || '');
          if (!IMG_ACCEPT.test(nm) && !IMG_MIME.test(String(files[i].type || ''))) {
            throw new Error('第 ' + (i + 1) + ' 个「' + clip(nm, 60) + '」不是 png/jpg/jpeg/webp/bmp/gif。下一步：把它去掉或先转成这几种；PDF 请走「PDF 扫描页 OCR」。');
          }
          if (!files[i].size) throw new Error('第 ' + (i + 1) + ' 个「' + clip(nm, 60) + '」是 0 字节：多半没下载全。');
          if (files[i].size > MAX_IMG_BYTES) throw new Error('第 ' + (i + 1) + ' 个「' + clip(nm, 60) + '」' + fmtSize(files[i].size) + '，超过单张上限 ' + fmtSize(MAX_IMG_BYTES) + '。下一步：先压缩或裁掉无关区域。');
        }
        var lang = langSel.value;
        if (!lang) throw new Error('语言下拉里没有可选项：本机没探测到任何语言包。\n\n' + INSTALL);
        var mode = sel(el, 1, '预处理'), psm = sel(el, 2, 'PSM');
        var thr = num(el, 0, '二值化阈值', true, 0, 255);
        if (thr != null && mode !== 'binary' && mode !== 'up2bin') note('阈值这次不生效：所选预处理里没有二值化');
        var langs = (lang === 'eng') ? ['eng'] : ['eng', lang];
        var job = beginJob(el, '识别中…（点我取消）');
        if (!lvGuard) lvGuard = leaveGuard(el, free);
        var t0 = Date.now(), tReady = 0, readyMs = 0;

        H.set(el, '引擎启动中：语言 ' + langs.join('+') + ' · oem ' + OEM + '(LSTM) · 全部走本站 ' + OCR_DIR
          + '\n（首次冷启动实测约 25 秒，进度写在这里，别当卡死）');
        return H.need(OCR_JS, 'Tesseract').then(function (T) {
          tReady = Date.now();
          return makeWorker(T || window.Tesseract, langs, function (s, p) {
            if (detached(el)) return;
            H.set(el, sec('引擎进度') + ' ' + s + (p == null ? '' : ' ' + p + '%') + '\n已用 ' + fmtMs(Date.now() - t0)
              + '\n（首次要读约 10 MB 语言包 + 初始化 wasm；之后就进 IndexedDB 缓存，1~2 秒）');
          }).then(function (w) {
            worker = w; readyMs = Date.now() - tReady;
            return applyParams(w, psm).then(function () { return w });
          });
        }).then(function (w) {
          var segs = [], done = 0, allChars = 0, confSum = 0, confN = 0, allLow = [], stopped = false;
          var chain = Promise.resolve();
          function one(f, idx) {
            var tf = Date.now();
            return readPx(f).then(function (src) {
              if (detached(el)) throw new Error('__LEAVE__');
              var pre = preprocess(src.px, mode, thr, job);
              if (job.cancel) throw new Error('__CANCEL__');
              putPx(pv, pre.px);                                  // 预览＝真正喂给引擎的那张
              return blobFrom(pv, 'image/png').then(function (blob) {
                var tr = Date.now();
                return w.recognize(blob).then(function (res) {
                  var ms = Date.now() - tr;
                  var data = (res && res.data) || {};
                  var lines = linesOf(data);
                  var cs = confStats(lines);
                  var text = (typeof data.text === 'string') ? data.text : lines.map(function (x) { return x.text }).join('\n');
                  allChars += charCount(text);
                  if (cs.avg != null) { confSum += cs.avg; confN++ }
                  cs.low.forEach(function (n) { allLow.push((idx + 1) + ':' + n) });
                  var stB = pre.before, stA = pre.after, inkThr = pre.bin ? pre.bin.thr : 128;
                  var seg = [
                    sec('文件 ' + (idx + 1) + '/' + files.length + '）' + (f.name || '未命名')),
                    L('来源', fmtSize(f.size) + ' · ' + (f.type || '未声明 MIME') + ' · 解码后 ' + src.w + '×' + src.h + '（' + mpx(src.w, src.h) + '）'),
                    L('预处理', pre.steps.join(' → ') + '（选项「' + PRE[mode] + '」）'),
                    L('目标尺寸', pre.px.w + '×' + pre.px.h + '（' + mpx(pre.px.w, pre.px.h) + '；上限 ' + (MAX_OCR_PX / 1e6) + ' Mpx、单边 ' + MAX_OCR_SIDE + ' px）'),
                    L('处理前', '均值 ' + f1(stB.mean) + ' · 暗-亮 ' + stB.min + '~' + stB.max + ' · 灰度档位数 ' + stB.levels + ' · 墨色占比(阈值 ' + inkThr + ') ' + pct(inkRatio(stB, inkThr))),
                    L('处理后', '均值 ' + f1(stA.mean) + ' · 暗-亮 ' + stA.min + '~' + stA.max + ' · 灰度档位数 ' + stA.levels + ' · 墨色占比(阈值 ' + inkThr + ') '
                      + pct(pre.bin ? pre.bin.ink : inkRatio(stA, inkThr))),
                    L('阈值', pre.bin ? (pre.bin.auto ? 'OTSU 取 ' + pre.bin.thr + '（类间方差最大，自动）' : '固定 ' + pre.bin.thr + '（你填的，OTSU 没参与）') : '本次不二值化，阈值框不参与'),
                    L('引擎', '语言 ' + langs.join('+') + ' · PSM ' + psm + ' · oem ' + OEM + '(LSTM) · 内核自报版本 ' + (data.version || '未提供') + ' · 并发 1'),
                    L('耗时', '识别 ' + fmtMs(ms) + ' · 本文件含读图与预处理共 ' + fmtMs(Date.now() - tf) + ' · 引擎就绪 ' + fmtMs(readyMs)),
                    L('结果', grp(text.length) + ' 字符（去空白 ' + grp(charCount(text)) + '）· ' + lines.length + ' 行 · 置信度 平均 '
                      + f1(cs.avg) + ' · 最低 ' + f1(cs.min) + (cs.minLine ? '（第 ' + cs.minLine + ' 行）' : '')
                      + (cs.unknown ? ' · ' + cs.unknown + ' 行没有置信度字段（引擎没给，不是 0 分）' : '')),
                    L('取到手的字段', 'text=' + (typeof data.text === 'string' ? '有' : '无') + ' · lines=' + (data.lines && data.lines.length ? data.lines.length + ' 条' : '无')
                      + ' · blocks=' + (data.blocks && data.blocks.length ? data.blocks.length + ' 块' : '无') + ' · confidence=' + (numOrNull(data.confidence) == null ? '无' : f1(data.confidence))
                      + '（行来源：' + (data.lines && data.lines.length ? 'data.lines' : (data.blocks && data.blocks.length ? 'blocks 树展开' : '按 text 换行拆')) + '）')
                  ];
                  Array.prototype.push.apply(seg, lineReport(lines));
                  if (cs.low.length) {
                    seg.push('  ⚠ 低于 ' + LOW_CONF + ' 的行有 ' + cs.low.length + ' 处：第 ' + cs.low.join('、') + ' 行。'
                      + '下一步：换「放大 2× + 二值化」、把阈值往字色一侧调，或改 PSM 6/7 一次只喂一小块。');
                  }
                  segs.push(seg.join('\n'));
                  done++;
                  if (!detached(el)) H.set(el, segs.join('\n\n') + '\n\n' + sec('进度') + '已完成 ' + done + '/' + files.length + ' 个文件 · 已用 ' + fmtMs(Date.now() - t0));
                });
              });
            });
          }
          // 并发上限 1：同一个 tesseract worker 不是并发安全的，一次只喂一张
          for (var q = 0; q < files.length; q++) (function (f, idx) {
            chain = chain.then(function () {
              if (stopped) return null;
              if (job.cancel) { stopped = true; segs.push(sec('已取消') + '剩下 ' + (files.length - idx) + ' 个文件（从「' + clip(f.name, 50) + '」起）没有跑。'); return null }
              return one(f, idx).catch(function (e) {
                var m = String((e && e.message) || e);
                if (m === '__CANCEL__') { stopped = true; segs.push(sec('已取消') + '「' + clip(f.name, 50) + '」在识别前被中止，后面的文件没有跑。'); return null }
                if (m === '__LEAVE__') { stopped = true; segs.push(sec('已中止') + '检测到已离开本工具，任务停止，后面的文件没有跑。'); return null }
                var label = '文件 ' + (idx + 1) + '/' + files.length + '）' + (f.name || '未命名');
                segs.push(sec(label) + '\n  ✗ ' + (/[\u4e00-\u9fa5]/.test(m) ? m : H.errText(e)) + '\n');
                done++;
                if (!detached(el)) H.set(el, segs.join('\n\n') + '\n\n' + sec('进度') + '已处理 ' + done + '/' + files.length + '（含失败项）');
                return null;
              });
            });
          })(files[q], q);
          return chain.then(function () {
            var avgAll = confN ? confSum / confN : null;
            var okN = segs.filter(function (s) { return /^【文件/.test(s) && s.indexOf('\n  ✗ ') < 0 }).length;
            var head = [
              sec('运行环境'),
              L('引擎', 'tesseract.js（本站 ' + OCR_JS + '）· oem ' + OEM + '(LSTM) · 语言 ' + langs.join('+') + '（' + langs.map(function (c) { return langName(c) }).join('、') + '）'),
              L('路径', 'workerPath/corePath/langPath/cachePath 全是本站绝对 URL（blob worker 的 importScripts 不吃相对路径），不走 unpkg/jsdelivr'),
              L('并发', '1（tesseract 的 worker 不并发安全，多文件严格串行）'),
              L('参数', 'tessedit_pageseg_mode=' + psm + ' · preserve_interword_spaces=1（保留词间空格，代码与表格更整）'),
              L('引擎就绪', fmtMs(readyMs) + ' · 本次总计 ' + fmtMs(Date.now() - t0)),
              ''
            ].join('\n');
            var sum = [
              sec('汇总'),
              L('文件', files.length + ' 个 · 成功 ' + okN + ' 个 · 处理计数 ' + done + ' 个（含失败项）'),
              L('字符', grp(allChars) + '（去空白，成功项合计）'),
              L('置信度', '各文件平均值再平均 ' + f1(avgAll) + '（0~100，引擎自报，不等于准确率）'),
              L('低置信', allLow.length ? '低于 ' + LOW_CONF + ' 的行：' + allLow.join('、') + '（格式 文件序号:行号）——建议放大或换预处理' : '没有低于 ' + LOW_CONF + ' 的行'),
              L('耗时', '总计 ' + fmtMs(Date.now() - t0) + '，其中引擎就绪 ' + fmtMs(readyMs) + '（首次实测约 25 秒）'),
              L('生命周期', '跑完已 worker.terminate()，预览画布与 objectURL 已释放；下次点运行重新就绪一次，但语言包已在 IndexedDB 缓存里（1~2 秒）'),
              ''
            ].join('\n');
            lastText = head + sum + (segs.length ? segs.join('\n\n') + '\n\n' : sec('没有结果') + '（所有文件都没跑成）。') + LIMITS_IMG.join('\n');
            if (!detached(el)) H.set(el, lastText);
            H.download(el, base(files[0] && files[0].name) + '_ocr.txt', function () { if (!lastText) throw new Error('还没有结果'); return lastText });
            if (!done) throw new Error('一个文件都没跑成。下一步：看每条 ✗ 的原因（缺语言包就按部署指引放文件），或先选一张能在图片查看器里打开的小图、预处理改「不处理」再试。');
          });
        }).then(function () {
          terminate(worker); worker = null;
          stopGuard();
          endJob(el, '开始识别');
        }, function (e) {
          terminate(worker); worker = null;
          stopGuard();
          endJob(el, '开始识别');
          var m = String((e && e.message) || e);
          if (!detached(el) && m !== '__LEAVE__') H.set(el, '✗ ' + (/[\u4e00-\u9fa5]/.test(m) ? m : H.errText(e)));
          if (m !== '__LEAVE__') throw e;
        });
      });

      H.bindCopy(el, function () { return lastText || '' });
      H.download(el, 'ocr-result.txt', function () { if (!lastText) throw new Error('还没有识别结果。下一步：选图片再点「开始识别」。'); return lastText });
    }
  });

  /* ================= 工具二：PDF 扫描页 OCR ================= */
  // 页码范围解析：'1-3,7'、乱序、重复、越界、反区间、0、空、last、全角分隔都照顾到；非法写法逐条点名，不整批失败
  function parseRange(s, total) {
    var raw = String(s == null ? '' : s).trim();
    var res = { requested: raw, pages: [], bad: [], note: '' };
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

  function pdfErr(e) {
    var n = (e && e.name) || '', m = (e && e.message) ? String(e.message) : '';
    if (n === 'PasswordException') return '这份 PDF 设了打开密码，pdf.js 读不出内容。下一步：先在阅读器里去掉口令（或另存为无密码副本）再来。细节：' + clip(m, 120);
    if (n === 'InvalidPDFException') return '这不是有效 PDF，或已损坏：文件头/交叉引用表读不出。下一步：确认没被改名、没下载残缺；也可先用「文件类型识别」看它到底是什么。细节：' + clip(m, 120);
    if (n === 'MissingPDFException') return 'PDF 内容缺失：文件可能在选完之后被移动或清空。下一步：重新选一次文件。细节：' + clip(m, 120);
    if (/Unexpected|invalid PDF|not a valid/i.test(m)) return 'PDF 解析失败：' + clip(m, 160) + '（多半是文件截断或不是 PDF）。下一步：换一份能正常打开的 PDF。';
    if (/Invalid page request/i.test(m)) return 'PDF 页码请求越界（库原文：' + clip(m, 120) + '）。下一步：把范围缩小到实际存在的页。';
    return 'PDF 解析失败：' + H.errText(e);
  }
  // 形态与 docs.js / aiwork.js 完全一致：先设 workerSrc，再 getDocument(...).promise
  function openPdf(buf) {
    return H.need(PDF_JS, 'pdfjsLib').then(function (g) {
      var lib = g || window.pdfjsLib;
      if (!lib || typeof lib.getDocument !== 'function') {
        throw new Error('pdf.js 没挂上来：' + PDF_JS + ' 里没有全局 pdfjsLib。下一步：确认该文件在 web/public/vendor/ 下还在。');
      }
      lib.GlobalWorkerOptions.workerSrc = PDF_WORKER_JS;   // 指本站，绝不让它去 CDN
      return lib.getDocument({ data: new Uint8Array(buf), isEvalSupported: false }).promise.catch(pdfErr);
    });
  }
  // 行分组照 docs.js：transform[5]=y、[4]=x，str 已含词间空格，所以同行直接拼
  function pageText(tc) {
    var items = (tc && tc.items ? tc.items : []).filter(function (i) { return typeof i.str === 'string' && i.str.length });
    var chars = 0;
    for (var i = 0; i < items.length; i++) chars += items[i].str.length;
    if (!items.length) return { text: '', chars: 0, items: 0 };
    var rows = [];
    for (var j = 0; j < items.length; j++) {
      var t = items[j].transform || [1, 0, 0, 1, 0, 0];
      var y = Math.round(t[5] * 4) / 4, x = t[4], r = null;
      for (var k = 0; k < rows.length; k++) if (rows[k].y === y) { r = rows[k]; break }
      if (!r) { r = { y: y, parts: [] }; rows.push(r) }
      r.parts.push({ x: x, s: items[j].str });
    }
    rows.sort(function (a, b) { return b.y - a.y });
    var text = rows.map(function (r) {
      r.parts.sort(function (a, b) { return a.x - b.x });
      return r.parts.map(function (p) { return p.s }).join('');
    }).join('\n').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n');
    return { text: text, chars: chars, items: items.length };
  }
  function clipText(t) {
    var s = String(t == null ? '' : t), ls = s.split(/\r?\n/);
    if (ls.length <= MAX_LINE_SHOW) return s;
    return ls.slice(0, MAX_LINE_SHOW).join('\n') + '\n…共 ' + ls.length + ' 行，只列前 ' + MAX_LINE_SHOW + ' 行，完整文本用「下载 txt」。';
  }
  // 建议倍率：同时受总像素、单边上限和控件本身允许的 1~4 倍约束（否则会报出一个填不进去的数字）
  function suggestedScale(w0, h0) {
    var s = Math.min(Math.sqrt(MAX_OCR_PX / Math.max(1, w0 * h0)), MAX_OCR_SIDE / Math.max(w0, h0, 1));
    return Math.max(1, Math.min(4, Math.floor(s * 2) / 2));
  }

  // ── 取内嵌原图（扫描页的正解）──────────────────────────────────────────────
  // 为什么不走 pg.render()：真机实测（pdf.js 2.16.105，本页 vendor）——位图在第 1.8 秒就已画上画布，
  // 但 RenderTask.promise 到第 11 秒仍不 settle，同时 document.visibilityState='hidden'、rAF 只跑了 1 帧：
  // 渲染循环的最后一步由 requestAnimationFrame 驱动，浏览器会暂停后台标签页的动画帧。
  // 扫描版 PDF 一页通常就是一张解码好的内嵌位图，直接拿原图既不受可见性影响，也比按倍率重采样更清楚。
  function objReady(pg, id) {
    return new Promise(function (res, rej) {
      var over = false;
      var tm = setTimeout(function () {
        if (over) return; over = true;
                        rej(cnError('页面对象 ' + id + ' 在 8 秒内没解码出来：这页嵌的图像编码本机 pdf.js 解不开。下一步：用「PDF 提取图片」把这一页的原图导出来，再用「图片 OCR 文字识别」认字。'));
      }, 8000);
      function fin(v) { if (over) return; over = true; clearTimeout(tm); res(v) }
      try {
        if (pg.objs.has(id)) { fin(pg.objs.get(id)); return }
        pg.objs.get(id, function (v) { fin(v) });   // 带回调形式的 get 不会抛「还没就绪」
      } catch (e) { if (over) return; over = true; clearTimeout(tm); rej(e) }
    });
  }

  // stride 由字节数反推，不猜 pdf.js 版本差异（实测这份构建给的是 RGB，每像素 3 字节）
  function rgbaOf(img) {
    if (!img || !img.width || !img.height || !img.data) return null;
    var w = img.width, h = img.height, d = img.data;
    var per = d.length / (w * h);
    if (per === 4) return { w: w, h: h, rgba: (d instanceof Uint8ClampedArray) ? d : new Uint8ClampedArray(d) };
    if (per !== 3 && per !== 2 && per !== 1) return null;   // 位深不满字节的 RAW／ImageBitmap 一律退回渲染
    var rgba = new Uint8ClampedArray(w * h * 4);
    for (var i = 0, n = w * h; i < n; i++) {
      if (per === 3) { rgba[i * 4] = d[i * 3]; rgba[i * 4 + 1] = d[i * 3 + 1]; rgba[i * 4 + 2] = d[i * 3 + 2]; rgba[i * 4 + 3] = 255 }
      else if (per === 2) { var g2 = d[i * 2]; rgba[i * 4] = g2; rgba[i * 4 + 1] = g2; rgba[i * 4 + 2] = g2; rgba[i * 4 + 3] = d[i * 2 + 1] }
      else { var g1 = d[i]; rgba[i * 4] = g1; rgba[i * 4 + 1] = g1; rgba[i * 4 + 2] = g1; rgba[i * 4 + 3] = 255 }
    }
    return { w: w, h: h, rgba: rgba };
  }

  // 透明像素合成到白底：扫描件带 alpha 通道时，直接识别透明区会被当成黑字
  function canvasFromRgba(r) {
    var tmp = document.createElement('canvas'); tmp.width = r.w; tmp.height = r.h;
    ctx2d(tmp).putImageData(new ImageData(r.rgba, r.w, r.h), 0, 0);
    var cv = document.createElement('canvas'); cv.width = r.w; cv.height = r.h;
    var g = ctx2d(cv);
    g.fillStyle = '#ffffff'; g.fillRect(0, 0, r.w, r.h);
    g.drawImage(tmp, 0, 0);
    return cv;
  }

  function pageScanImage(pg) {
    var OPS = (window.pdfjsLib || {}).OPS || {};
    if (!pg.getOperatorList || !pg.objs || typeof pg.objs.get !== 'function' || typeof pg.objs.has !== 'function' || OPS.paintImageXObject == null) {
      return Promise.resolve(null);
    }
    return Promise.resolve(pg.getOperatorList()).then(function (op) {
      if (!op || !op.fnArray || !op.fnArray.length) return null;
      var ids = [], masks = 0, i;
      for (i = 0; i < op.fnArray.length; i++) {
        if (op.fnArray[i] === OPS.paintImageXObject) ids.push(op.argsArray[i][0]);
        else if (OPS.paintImageMaskXObject != null && op.fnArray[i] === OPS.paintImageMaskXObject) masks++;
      }
      var best = null, idx = 0;
      function next() {
        if (idx >= ids.length) return Promise.resolve(null);
        var id = ids[idx++];
        return objReady(pg, id).then(function (img) {
          var r = rgbaOf(img);
          if (r && (!best || r.w * r.h > best.r.w * best.r.h)) best = { r: r, id: id };
          return next();
        }, function () { return next() });   // 单张解不开就跳过它，别把整页判死
      }
      return next().then(function () {
        return { big: best, imgs: ids.length, masks: masks, ops: op.fnArray.length };
      });
    }, function () { return null });
  }

  H.def('PDF 扫描页 OCR', '文档处理', '扫描版 PDF 优先取内嵌原图本地识别，取不到才渲染；有文字层默认直接抽取', '▤', {
    title: 'PDF 扫描页 OCR（取内嵌原图，兜底 pdf.js 渲染 + 本站 tesseract.js · 文字层优先）',
    // samples 的顺序＝DOM 里 textarea.tool-in / input.tool-in / input.tool-num 的出现顺序：页码范围、渲染倍率
    samples: ['1-3', '2'],
    sampleSel: ['chi_sim'],          // 本工具只有一个 select：语言
    sample: '准备扫描版／图片型 PDF；一页一张大图的标准扫描件最快（直接取内嵌原图，不重采样）；已经有文字层的 PDF 用「PDF 转纯文本」更准更快',
    mount: function (el) {
      el.innerHTML = '<input type="file" class="tool-file" accept="application/pdf,.pdf" aria-label="PDF 文件">'
        + '<div class="tool-bar">'
        + '<label class="tool-lbl">页码范围 <input class="tool-in" type="text" placeholder="如 1-3,7；留空＝前 5 页" aria-label="页码范围"></label>'
        + '<label class="tool-lbl">渲染倍率 <input class="tool-num" type="number" min="1" max="4" step="0.5" value="2" aria-label="渲染倍率"></label>'
        + '<label class="tool-lbl">语言 <select class="tool-sel" aria-label="OCR 语言"></select></label>'
        + '<label class="tool-lbl"><input type="checkbox" class="ocr-tl-first" checked aria-label="有文字层的页直接抽取"> 有文字层的页直接抽取、不走 OCR</label>'
        + '<button class="primary tool-run">开始处理</button><button class="tool-copy">复制结果</button><button class="tool-dl">下载 txt</button>'
        + '</div>'
        + '<pre class="tool-out" aria-label="逐页结果"></pre>'
        + '<div class="tool-out pdf-pv" aria-label="每页渲染预览"><div class="ocr-pv-tip">预览区：每页渲染成位图后的缩略图（最多 ' + PREVIEW_MAX + ' 张）。</div></div>';

      var pvBox = el.querySelector('.pdf-pv'), tip = pvBox.querySelector('.ocr-pv-tip');
      var langSel = sels(el)[0], fillLang = buildLangSel(langSel);
      fillLang(unknownRes());   // 先按候选列满（标未探测），探测回来再收窄：避免「点得太快＝没装语言包」的误报
      var lastText = '', lvGuard = null, worker = null, renderCv = null, docRef = null;

      H.set(el, '准备中：正在探测本机 OCR 语言包（' + A(LANG_DIR) + '）…\n'
        + '页码范围留空＝前 5 页；倍率 2 时一张 A4 ≈ 1200×1700 px，OCR 一页约几秒。');
      probeAll().then(function (res) {
        if (detached(el)) return;
        fillLang(res);
        tip.textContent = probeLine(res);
      }).catch(function (e) {
        if (!detached(el)) H.set(el, '✗ 语言包探测失败：' + H.errText(e) + '\n下一步：直接点「开始处理」，真加载失败会给出中文指引与部署步骤。');
      });

      function clearPreview() {
        Array.prototype.slice.call(pvBox.querySelectorAll('canvas.pdf-th')).forEach(function (n) {
          var cap = n.previousElementSibling;
          n.width = 1; n.height = 1;
          if (n.parentNode) n.parentNode.removeChild(n);
          if (cap && cap !== tip && cap.nodeName === 'DIV') cap.parentNode.removeChild(cap);
        });
      }
      function addPreview(cv, label) {
        if (pvBox.querySelectorAll('canvas.pdf-th').length >= PREVIEW_MAX) return;
        var ratio = Math.min(1, 240 / Math.max(1, cv.width));
        var th = document.createElement('canvas');
        th.className = 'pdf-th';
        th.width = Math.max(1, Math.round(cv.width * ratio));
        th.height = Math.max(1, Math.round(cv.height * ratio));
        th.style.cssText = 'display:block;max-width:100%;height:auto;margin:4px 0 8px';
        ctx2d(th).drawImage(cv, 0, 0, th.width, th.height);
        var cap = document.createElement('div');
        cap.textContent = label;
        cap.style.cssText = 'font-size:11px;color:#3c6399;margin-top:8px';
        pvBox.appendChild(cap); pvBox.appendChild(th);
      }
      function destroyDoc() {
        var d = docRef; docRef = null;
        if (d && typeof d.destroy === 'function') { try { settle(d.destroy()) } catch (e) { } }
      }
      function stopGuard() { if (lvGuard) { try { lvGuard() } catch (e) { } lvGuard = null } }
      function free() {
        stopGuard();
        terminate(worker); worker = null;
        destroyDoc();
        if (renderCv) { try { renderCv.width = 1; renderCv.height = 1 } catch (e) { } }
      }

      bindRun(el, function () {
        var f = pickOne(el, 'PDF 文件（.pdf）');
        if (!/\.pdf$/i.test(String(f.name || '')) && String(f.type || '') !== 'application/pdf') {
          throw new Error('「' + clip(f.name, 60) + '」的扩展名与 MIME 都不像 PDF。下一步：确认没被改名；Word/Excel 请先在办公软件里导出成 PDF。');
        }
        if (!f.size) throw new Error('这个文件是 0 字节：多半没下载全或被占用。');
        if (f.size > MAX_PDF_BYTES) throw new Error('PDF ' + fmtSize(f.size) + ' 超过本机上限 ' + fmtSize(MAX_PDF_BYTES) + '：解析会假死。下一步：先用「PDF 页面整理」拆出要处理的页。');
        var scale = num(el, 0, '渲染倍率', false, 1, 4);
        var lang = langSel.value;
        if (!lang) throw new Error('语言下拉里没有可选项：本机没探测到任何语言包。\n\n' + INSTALL);
        var tlFirst = !!(el.querySelector('.ocr-tl-first') || {}).checked;
        var langs = (lang === 'eng') ? ['eng'] : ['eng', lang];
        var rangeInput = txtOf(el, 'tool-in', '页码范围');
        var job = beginJob(el, '处理中…（点我取消）');
        if (!lvGuard) lvGuard = leaveGuard(el, free);
        clearPreview();
        var t0 = Date.now(), tReady = 0, readyMs = 0;

        H.set(el, 'PDF 解析中…（pdf.js 在本机解析，文件不出本机）');
        return readBuf(f).then(function (buf) {
          return openPdf(buf).then(function (doc) {
            docRef = doc;
            var total = doc.numPages || 0;
            if (!total) throw new Error('这份 PDF 读出 0 页：空文档或已损坏。下一步：在阅读器里确认能打开，或换一份文件。');
            var rng = parseRange(rangeInput, total);
            if (rng.note === 'nomatch') {
              throw new Error('页码范围「' + clip(rangeInput, 60) + '」在这份 ' + total + ' 页的文件里没有有效页。'
                + (rng.bad.length ? '不合法的写法：' + rng.bad.join('；') + '。' : '') + '下一步：改成如 1-3,7 再点。');
            }
            var pages = rng.pages.slice(), rangeNote = '';
            if (rng.note === 'empty') {
              for (var z = 1; z <= Math.min(5, total); z++) pages.push(z);
              rangeNote = '页码范围留空 → 按默认取前 ' + pages.length + ' 页（全文共 ' + total + ' 页）';
            }
            var over = 0;
            if (pages.length > MAX_PDF_PAGES) { over = pages.length - MAX_PDF_PAGES; pages = pages.slice(0, MAX_PDF_PAGES) }

            var segs = [], doneN = 0, ocrChars = 0, tlChars = 0, confSum = 0, confN = 0, ocrPages = 0, tlPages = 0, lowList = [], stopped = false;
            function head() {
              var a = [
                sec('运行环境'),
                L('文件', (f.name || '未命名') + ' · ' + fmtSize(f.size) + ' · 全文 ' + total + ' 页 · 本次处理 ' + pages.length + ' 页' + (over ? '（另有 ' + over + ' 页被单趟上限截断，请分批）' : '')),
                L('页码写法', '「' + clip(rangeInput || '（留空）', 60) + '」→ ' + (pages.length <= 12 ? pages.join(',') : pages.slice(0, 12).join(',') + '…共 ' + pages.length + ' 页')),
                rangeNote ? L('范围说明', rangeNote) : null,
                rng.bad.length ? L('被忽略的写法', rng.bad.join('；')) : null,
                L('取图', '无文字层的页优先直接取 PDF 内嵌原图（不重采样、不渲染）；取不到才按 ' + scale + '× 渲染整页 · 上限 ' + (MAX_OCR_PX / 1e6) + ' Mpx／单边 ' + MAX_OCR_SIDE + ' px'),
                L('OCR', '语言 ' + langs.join('+') + '（' + langs.map(function (c) { return langName(c) }).join('、') + '）· PSM ' + PSM_DEF + ' · oem ' + OEM + '(LSTM) · 并发 1'),
                L('文字层策略', tlFirst ? '有文字层的页直接抽取、不走 OCR（推荐）' : '全部页都 OCR（含本来有文字层的页：通常只会更差，用来对比可以）'),
                L('引擎路径', 'pdf.worker=' + PDF_WORKER_JS + '；tesseract 的 worker/core/lang/cache 全指本站绝对 URL，不走 CDN')
              ];
              return a.filter(Boolean).join('\n');
            }
            function tail() {
              return '\n' + sec('提示') + '本次引擎就绪 ' + fmtMs(readyMs) + '（首次冷启动实测约 25 秒：约 10 MB 语言包 + wasm 初始化；'
                + '之后走 IndexedDB 缓存，1~2 秒）。别把等待当卡死——进度行一直在动。';
            }
            function progress(extra) {
              if (detached(el)) return;
              H.set(el, head() + '\n\n' + sec('进度') + '已完成 ' + doneN + '/' + pages.length + ' 页 · 已用 ' + fmtMs(Date.now() - t0)
                + (extra ? ' · ' + extra : '') + '\n\n' + segs.join('\n\n') + tail());
            }
            function pushSeg(s) { segs.push(s); doneN++; progress() }

            return H.need(OCR_JS, 'Tesseract').then(function (T) {
              tReady = Date.now();
              return makeWorker(T || window.Tesseract, langs, function (s, p) { progress(s + (p == null ? '' : ' ' + p + '%')) });
            }).then(function (w) {
              worker = w; readyMs = Date.now() - tReady;
              return applyParams(w, PSM_DEF).then(function () { return w });
            }).then(function (w) {
              var chain = Promise.resolve();
              function one(pn, idx) {
                var tp = Date.now();
                return doc.getPage(pn).then(function (pg) {
                  if (detached(el)) throw new Error('__LEAVE__');
                  var vp0 = pg.getViewport({ scale: 1 });
                  var w0 = Math.round(vp0.width), h0 = Math.round(vp0.height);
                  var rw = Math.round(w0 * scale), rh = Math.round(h0 * scale);
                  if (!w0 || !h0) throw new Error('第 ' + pn + ' 页读不出尺寸（' + w0 + '×' + h0 + '）：这页大概是空的或损坏的。下一步：在范围里跳过第 ' + pn + ' 页。');
                  if (rw > MAX_OCR_SIDE || rh > MAX_OCR_SIDE || rw * rh > MAX_OCR_PX) {
                    throw new Error('第 ' + pn + ' 页按 ' + scale + '× 渲染会是 ' + rw + '×' + rh + '，超过本机上限（' + (MAX_OCR_PX / 1e6)
                      + ' Mpx / 单边 ' + MAX_OCR_SIDE + ' px）。下一步：倍率调到 ' + suggestedScale(w0, h0) + ' 或更低。');
                  }
                  return pg.getTextContent({ normalizeWhitespace: true, disableFontFace: true }).then(function (tc) {
                    var tl = pageText(tc), hasTl = tl.chars >= 8;
                    if (hasTl && tlFirst) {
                      tlPages++; tlChars += charCount(tl.text);
                      try { pg.cleanup() } catch (e) { }
                      pushSeg([
                        sec('第 ' + (idx + 1) + '/' + pages.length + ' 页（PDF 第 ' + pn + ' 页）· 走文字层，未 OCR'),
                        L('页面', w0 + '×' + h0 + ' pt（未渲染位图）'),
                        L('文字层', '有 · ' + tl.items + ' 段 / ' + grp(tl.chars) + ' 字符'),
                        L('OCR', '未执行（有文字层再 OCR 只会引入错字，还每页多花几秒）'),
                        L('耗时', fmtMs(Date.now() - tp)),
                        '  ── 文本 ──',
                        clipText(tl.text)
                      ].join('\n'));
                      return;
                    }
                    var pendingNote = '';
                    function ocrPush(cv, srcNote, dw, dh) {
                      addPreview(cv, 'PDF 第 ' + pn + ' 页 · ' + dw + '×' + dh + ' · ' + (hasTl ? '本来有文字层' : '无文字层') + ' · ' + srcNote);
                      if (job.cancel) throw new Error('__CANCEL__');
                      return blobFrom(cv, 'image/png').then(function (blob) {
                        var tr = Date.now();
                        return w.recognize(blob).then(function (res) {
                          var ms = Date.now() - tr;
                          var data = (res && res.data) || {};
                          var lines = linesOf(data);
                          var cs = confStats(lines);
                          var text = (typeof data.text === 'string') ? data.text : lines.map(function (x) { return x.text }).join('\n');
                          ocrPages++; ocrChars += charCount(text);
                          if (cs.avg != null) { confSum += cs.avg; confN++ }
                          cs.low.forEach(function (n) { lowList.push(pn + ':' + n) });
                          try { pg.cleanup() } catch (e) { }
                          if (cv === renderCv) { renderCv.width = 1; renderCv.height = 1 }   // 全尺寸位图用完就放掉，别攒
                          var why = hasTl ? '这页本来有文字层（' + grp(tl.chars) + ' 字符），但没勾「直接抽取」，所以又 OCR 了一遍——一般只会更差，差异本身就是证据。'
                            : '这页没有文字层（典型扫描页／图片型页），只能靠 OCR。';
                          pushSeg([
                            sec('第 ' + (idx + 1) + '/' + pages.length + ' 页（PDF 第 ' + pn + ' 页）· 走 OCR'),
                            L('页面', w0 + '×' + h0 + ' pt（PDF 单位，不是像素）'),
                            L('取图', srcNote),
                            L('送识别', dw + '×' + dh + '（' + mpx(dw, dh) + '）· 上限 ' + (MAX_OCR_PX / 1e6) + ' Mpx／单边 ' + MAX_OCR_SIDE + ' px'),
                            L('文字层', (hasTl ? '有' : '无') + ' · 抽取字符 ' + grp(tl.chars) + ' / ' + tl.items + ' 段 · ' + why),
                            L('OCR', '语言 ' + langs.join('+') + ' · PSM ' + PSM_DEF + ' · oem ' + OEM + '(LSTM) · 内核版本 ' + (data.version || '未提供')),
                            L('耗时', '本页 ' + fmtMs(Date.now() - tp) + '（其中识别 ' + fmtMs(ms) + '）'),
                            L('结果', grp(charCount(text)) + ' 字符（去空白）· ' + lines.length + ' 行 · 置信度 平均 ' + f1(cs.avg)
                              + ' · 最低 ' + f1(cs.min) + (cs.minLine ? '（第 ' + cs.minLine + ' 行）' : '')
                              + (cs.unknown ? ' · ' + cs.unknown + ' 行无置信度字段' : '')),
                            '  ── 识别文本（行号 [置信度] 内容）──',
                            lineReport(lines).join('\n')
                          ].join('\n'));
                        });
                      });
                    }
                    // 兜底路径：矢量绘制、多张图拼版、以及「有文字层还硬要 OCR 对比」这三类只能靠整页渲染
                    function renderFallback() {
                    if (!renderCv) { renderCv = document.createElement('canvas'); renderCv.style.display = 'none' }
                    renderCv.width = rw; renderCv.height = rh;
                    var g = ctx2d(renderCv);
                    g.fillStyle = '#ffffff'; g.fillRect(0, 0, rw, rh);   // 无白底的页面先铺白，反色扫描才不会糊
                    var vp = pg.getViewport({ scale: scale });
                    // 这一版 pdf.js 的 RenderTask 完成信号靠 requestAnimationFrame 推进：标签页在后台时浏览器会暂停动画帧，
                    // 于是位图明明已经画上（实测 1.8 秒就有像素）、promise 却不 settle。渲染期间把 rAF 临时接到 setTimeout 上，
                    // 实测同一隐藏页里 settle 时间从「11 秒不 settle」变成 468 ms；渲染一结束就还原，不改全局行为。
                    var realRaf = window.requestAnimationFrame;
                    var rafShimmed = false;
                    if (typeof realRaf === 'function') {
                      window.requestAnimationFrame = function (cb) {
                        return setTimeout(function () { cb(Date.now()) }, 16);
                      };
                      rafShimmed = true;
                    }
                    function restoreRaf() { if (rafShimmed) { try { window.requestAnimationFrame = realRaf } catch (e) { } rafShimmed = false } }
                    var task = pg.render({ canvasContext: g, viewport: vp });
                    var renderDone = new Promise(function (res, rej) {
                      var settled = false;
                      var tm = setTimeout(function () {
                        if (settled) return;
                        settled = true;
                        restoreRaf();
                        try { if (task.cancel) task.cancel() } catch (e) { }
                        rej(cnError('第 ' + pn + ' 页在 ' + (RENDER_TIMEOUT_MS / 1000) + ' 秒内没渲染完（本工具已把渲染循环的动画帧接到定时器上，所以后台标签页通常也能画完）。'
                          + ' 下一步：这页多半嵌了本机画不出来的字体或图像编码——在范围里跳过第 ' + pn + ' 页，或用「PDF 提取图片」把这页的内嵌原图导出来再用「图片 OCR 文字识别」认字。'));
                      }, RENDER_TIMEOUT_MS);
                      function done(fn) {
                        return function (v) { if (settled) return; settled = true; clearTimeout(tm); restoreRaf(); fn(v) };
                      }
                      if (task.finished) Promise.resolve(task.finished).then(done(res), done(rej));
                      else if (task.promise) task.promise.then(done(res), done(rej));
                      else { if (settled) return; settled = true; clearTimeout(tm); restoreRaf(); rej(cnError('这份 pdf.js 的 RenderTask 既没有 finished 也没有 promise：判不出渲染是否完成。下一步：把这一页在阅读器里另存成图片，用「图片 OCR 文字识别」认字，或反馈给站长更新 pdf.js。')) }
                    });
                    return renderDone.then(function () {
                      return ocrPush(renderCv, '按 ' + scale + '× 渲染整页 ' + rw + '×' + rh + '（' + mpx(rw, rh) + '）'
                        + (pendingNote ? '；取原图这条路不适用：' + pendingNote : ''), rw, rh);
                    }, function (e) {
                      if (task && task.cancel) { try { task.cancel() } catch (x) { } }
                      if (e && e.__cn) throw e;   // 上面自己写好的中文消息原样透出
                      throw new Error('第 ' + pn + ' 页渲染失败：' + H.errText(e) + '（这页多半嵌了浏览器不支持的字体或图像编码）。下一步：在范围里跳过第 ' + pn + ' 页，或在阅读器里另存一份 PDF。');
                    });
                    }
                    return pageScanImage(pg).then(function (sc) {
                      var best = (sc && sc.big) ? sc.big.r : null;
                      if (!hasTl) {
                        if (!sc) pendingNote = '这份构建读不到 operatorList 或 objs';
                        else if (!sc.imgs) pendingNote = '这页没有内嵌整页位图（' + sc.ops + ' 条绘制指令、透明掩膜 ' + sc.masks + ' 张）';
                        else if (sc.imgs > 1) pendingNote = '这页有 ' + sc.imgs + ' 张内嵌图，只有渲染才能保留它们的合成效果';
                      } else pendingNote = '这页有文字层，按整页渲染才对得上版式';
                      if (!(best && !hasTl && sc && sc.imgs === 1)) return renderFallback();
                      var sw = best.w, sh = best.h, dw = sw, dh = sh;
                      if (sw > MAX_OCR_SIDE || sh > MAX_OCR_SIDE || sw * sh > MAX_OCR_PX) {
                        var k = Math.min(MAX_OCR_SIDE / sw, MAX_OCR_SIDE / sh, Math.sqrt(MAX_OCR_PX / (sw * sh)));
                        dw = Math.max(1, Math.floor(sw * k)); dh = Math.max(1, Math.floor(sh * k));
                      }
                      var srcCv = canvasFromRgba(best), cv = srcCv;
                      if (dw !== sw || dh !== sh) {
                        cv = document.createElement('canvas'); cv.width = dw; cv.height = dh;
                        var g2 = ctx2d(cv);
                        g2.fillStyle = '#ffffff'; g2.fillRect(0, 0, dw, dh);
                        g2.drawImage(srcCv, 0, 0, dw, dh);
                      }
                      var dpi = Math.round(sw / Math.max(1, w0) * 72);
                      return ocrPush(cv, '直接取 PDF 里解码好的内嵌原图 ' + sw + '×' + sh + '（' + mpx(sw, sh) + '，约 ' + dpi + ' dpi）'
                        + (dw !== sw ? '，缩到 ' + dw + '×' + dh + ' 才交给引擎（原图超过本机上限）' : '，未重采样、没有渲染这一步')
                        + (sc.masks ? ' · 另有 ' + sc.masks + ' 张透明掩膜已合成到白底' : ''), dw, dh);
                    });
                  });
                });
              }
              function failSeg(idx, pn, e, m) {
                segs.push(sec('第 ' + (idx + 1) + '/' + pages.length + ' 页（PDF 第 ' + pn + ' 页）\n  ✗ '
                  + (/[\u4e00-\u9fa5]/.test(m) ? m : H.errText(e)) + '\n'));
                doneN++;
                progress();
              }
              for (var ii = 0; ii < pages.length; ii++) (function (pn, idx) {
                chain = chain.then(function () {
                  if (stopped) return null;
                  if (job.cancel) { stopped = true; segs.push(sec('已取消') + '剩下 ' + (pages.length - idx) + ' 页（从 PDF 第 ' + pn + ' 页起）没有处理。'); return null }
                  return one(pn, idx).catch(function (e) {
                    var m = String((e && e.message) || e);
                    if (m === '__CANCEL__') { stopped = true; segs.push(sec('已取消') + 'PDF 第 ' + pn + ' 页在识别前被中止，后面的页没有处理。'); return null }
                    if (m === '__LEAVE__') { stopped = true; segs.push(sec('已中止') + '检测到已离开本工具，任务停止，后面的页没有处理。'); return null }
                    if (/traineddata/i.test(m)) { stopped = true; failSeg(idx, pn, e, m); segs.push(sec('已中止') + '语言包缺失是硬伤，后面的页不再重试（否则会每页重复同一段指引）。'); return null }
                    failSeg(idx, pn, e, m);
                    return null;
                  });
                });
              })(pages[ii], ii);
              return chain.then(function () {
                var avg = confN ? confSum / confN : null;
                var sum = [
                  sec('汇总'),
                  L('页', '计划 ' + pages.length + ' 页 · 走文字层 ' + tlPages + ' 页 · 走 OCR ' + ocrPages + ' 页 · 完成 ' + doneN + ' 页' + (over ? ' · 被上限截断 ' + over + ' 页' : '')),
                  L('字符', '文字层 ' + grp(tlChars) + ' + OCR ' + grp(ocrChars) + '（均为去空白计数）'),
                  L('置信度', 'OCR 页平均 ' + f1(avg) + '（文字层页没有置信度概念：那是原字，不是猜的）'),
                  L('低置信', lowList.length ? '低于 ' + LOW_CONF + ' 的行在 PDF页:行 = ' + lowList.join('、') + '。下一步：倍率调到 2~3、勾上「直接抽取」，或接受本地精度的上限。' : 'OCR 的页里没有低于 ' + LOW_CONF + ' 的行'),
                  L('耗时', '总计 ' + fmtMs(Date.now() - t0) + '（引擎就绪 ' + fmtMs(readyMs) + '）· 倍率 ' + scale + '×'),
                  L('生命周期', 'worker 已 terminate、pdf 文档已 destroy；预览缩略图留在下方'),
                  '',
                  sec('为什么有文字层的页默认不 OCR'),
                  '  文字层是排版时留下的真实字符，直接抽取就是 100% 原文；再 OCR 一遍等于把清楚的字重新猜一次，',
                  '  只会引入错字与串行，还每页多花几秒。取消勾选可以强制对比，两者的差异本身就是证据。',
                  '',
                  sec('能力边界（如实说）'),
                  '· 单趟最多 ' + MAX_PDF_PAGES + ' 页（本次 ' + pages.length + ' 页' + (over ? '，多余 ' + over + ' 页请另跑一趟' : '') + '）。',
                  '· 倍率只作用于渲染兜底：2× 一张 A4 约 1200×1700 px，4× 约 2400×3400 px（' + mpx(2400, 3400) + '），'
                  + '再高就撞浏览器画布上限——本工具在渲染前就拦住并报出建议倍率。',
                  '· 取内嵌原图那条路完全不依赖渲染；渲染那条路的完成信号靠 requestAnimationFrame 推进，而浏览器会暂停后台标签页的动画帧（实测：位图 1.8 秒就画上、promise 11 秒不 settle）。本工具在渲染期间把动画帧临时接到定时器上（实测同一隐藏页 468 ms 就 settle），切后台也能画完，但别把窗口最小化到系统停止绘制。',
                  '· 不自动矫正扫描歪斜：页歪了字就散，请先在图像工具里摆正，或导出时选「扫描页摆正」。',
                  '· 加密 PDF 会失败（PasswordException 已转成中文原因）：先去掉口令再来。',
                  '· 文字层里的 Type3／自定义编码字体可能抽出乱码或空字：那是这份 PDF 本身不可抽，不是 OCR 的问题。',
                  '· 表格线、印章、竖排与多栏会被当普通行输出：不做排版还原，也不是语义理解。',
                  '· 全程本机：pdf.js 与 tesseract 都在本站 vendor 下，文件与文字都不出本机。'
                ].join('\n');
                lastText = head() + '\n\n' + sum + (segs.length ? '\n\n' + segs.join('\n\n') : '\n' + sec('没有结果') + '（一页都没处理成）。') + tail();
                if (!detached(el)) H.set(el, lastText);
                H.download(el, base(f.name) + '_ocr.txt', function () { if (!lastText) throw new Error('还没有结果'); return lastText });
                if (!doneN) throw new Error('一页都没处理成。下一步：看每页的 ✗ 原因（缺语言包就按部署指引放文件），或把范围缩到 1 页、倍率设 2 先试通。');
              });
            });
          });
        }).then(function () {
          terminate(worker); worker = null;
          destroyDoc();
          stopGuard();
          endJob(el, '开始处理');
        }, function (e) {
          terminate(worker); worker = null;
          destroyDoc();
          stopGuard();
          endJob(el, '开始处理');
          var m = String((e && e.message) || e);
          if (!detached(el) && m !== '__LEAVE__') H.set(el, '✗ ' + (/[\u4e00-\u9fa5]/.test(m) ? m : H.errText(e)));
          if (m !== '__LEAVE__') throw e;
        });
      });

      H.bindCopy(el, function () { return lastText || '' });
      H.download(el, 'pdf-ocr.txt', function () { if (!lastText) throw new Error('还没有结果。下一步：选 PDF、填页码范围，点「开始处理」。'); return lastText });
    }
  });
})();
