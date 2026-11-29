/* NexTools 门户 · 分组「图像处理」· AI 人像抠图（TOOLS.md ⑱ 的端侧落地）
 *
 * 原设想是 rembg 服务端；这里换成 MODNet 端侧推理：真实 alpha matting，图片不上传。
 * 运行时全部同源，不请求外网：
 *   运行时  /vendor/transformers3/transformers.min.js（@huggingface/transformers 3.7.0，Apache-2.0）
 *   wasm    /vendor/onnx3/ort-wasm-simd-threaded.jsep.wasm 与 .mjs（ONNX Runtime Web，MIT）
 *   模型    /vendor/models/modnet/{config.json,preprocessor_config.json,onnx/model.onnx}
 *           （Xenova/modnet，Apache-2.0；正文见同目录 MODEL-LICENSE.txt）
 *   env.allowRemoteModels=false + localModelPath 指向本站，模型缺失只会报错，不会回落到 huggingface.co。
 *   numThreads=1：普通静态站没有 COOP/COEP，不能用 SharedArrayBuffer 多线程。
 *
 * 实测（Node 原型 + 本机浏览器验收）：输入 1024×683 人像，输出同尺寸 RGBA；模型加载约 42 s（含下载），
 * 推理约 4.6 s（具体耗时以页面统计为准）。首次合计约 48 MB：模型 25.9 MB + wasm 21.6 MB + 运行时 0.9 MB。
 *
 * 诚实边界：MODNet 是人像 / 显著主体 matting，不是通用物体分割。单人半身、头像、证件照、商品主体效果好；
 * 多人、动物、透明物体、极细发丝、运动模糊与低对比背景会出错，结果仍需人工检查。 */
(function () {
  var H = window.__nexH;
  if (!H) return;

  var LIB_URL = '/vendor/transformers3/transformers.min.js';
  var MODEL_ROOT = '/vendor/models/';
  var MODEL_ID = 'modnet';
  var MODEL_DIR = MODEL_ROOT + MODEL_ID + '/';
  var WASM_BASE = '/vendor/onnx3/';
  var ONNX_BYTES = 25888640;    // onnx/model.onnx 实测字节数（进度分母固定 26 MB）
  var WASM_BYTES = 21596019;    // ort-wasm-simd-threaded.jsep.wasm
  var LIB_BYTES = 869887;       // transformers.min.js
  var MAX_BYTES = 20 * 1024 * 1024;
  var MAX_EDGE = 12000;
  var LOAD_TIMEOUT_MS = 240000; // 模型加载硬超时：缺文件时库可能一直不 reject
  var RUN_TIMEOUT_MS = 180000;  // 单张推理硬超时

  var pipe = null, pipeP = null, Tmod = null;

  /* ---------- 小工具 ---------- */
  // 十进制 MB，与「25.9 MB / 26 MB」的口径一致
  function mb(n) { return (Number(n || 0) / 1000000).toFixed(1) }
  function fmtSize(n) {
    n = Number(n) || 0;
    if (n >= 1024 * 1024) return (n / 1024 / 1024).toFixed(1) + ' MB'
    if (n >= 1024) return (n / 1024).toFixed(0) + ' KB'
    return n + ' B'
  }
  function sec(ms) {
    ms = Number(ms) || 0;
    return ms >= 1000 ? (ms / 1000).toFixed(1) + ' s' : Math.round(ms) + ' ms'
  }
  // 自定义失败信息直接给「结论 + 下一步」，不把库的英文原文裸抛给用户
  function U(msg) { var e = new Error(msg); e.mtFriendly = true; return e }
  function explain(e) {
    if (e && e.mtFriendly) return e.message;
    var msg = e && e.message ? String(e.message) : String(e);
    var low = msg.toLowerCase();
    if (/offscreen ?canvas/.test(low)) {
      return '浏览器不支持 OffscreenCanvas，无法在本机解码/绘制这张图。下一步：换最新版 Chrome / Edge / Firefox；Safari 需 16.4 以上。'
    }
    if (/out of memory|oom|allocation failed|memory access out of bounds|array buffer|invalid typed array length|buffer size/.test(low)) {
      return '内存不足：这张图的像素对当前浏览器太大。下一步：先把图片缩小到 4000 px 以内再试，关闭其它标签页；不要直接用 20 MB 以上的原图。'
    }
    if (/simd is not supported|webassembly simd/.test(low)) {
      return '浏览器没启用 WebAssembly SIMD，跑不了这个模型。下一步：换最新版 Chrome / Edge / Firefox；关闭会拦截 WebAssembly 的扩展后刷新。'
    }
    if (/wasm|webassembly|sharedarraybuffer|no available backend|backend|crossoriginisolated|cross-origin/.test(low)) {
      return '推理引擎（WASM）初始化失败：浏览器没能启动本地计算。下一步：用最新版 Chrome / Edge，确认 /vendor/onnx3/ 下的 .wasm 与 .mjs 可访问（不是 404），暂时关闭拦截 WebAssembly 的扩展后刷新。'
    }
    if (/unable to read image|imagebitmap|decode|invalid image|unsupported input type/.test(low)) {
      return '图片解码失败：浏览器打不开这个文件（HEIC / AVIF 或损坏的 JPEG 常见）。下一步：先转成 PNG / JPEG 再试。'
    }
    if (/could not locate|404|not found|failed to fetch|networkerror|local file|model file|unexpected token|json|onnx|protobuf/.test(low)) {
      return '模型文件没取到或读不了：/vendor/models/modnet/ 下的 config.json、preprocessor_config.json 或 onnx/model.onnx 缺失/损坏。下一步：确认部署包含 vendor 目录后刷新重试；仍失败说明这版静态资源不完整。'
    }
    return '抠图失败：' + msg.slice(0, 160) + '。下一步：刷新页面重试；仍失败请换 Chrome / Edge，并确认 /vendor 下模型与运行时完整。'
  }
  function withTimeout(p, ms, msg) {
    var timer;
    var t = new Promise(function (_, reject) { timer = setTimeout(function () { reject(U(msg)) }, ms) });
    return Promise.race([
      p.then(function (v) { clearTimeout(timer); return v }, function (e) { clearTimeout(timer); throw e }),
      t
    ])
  }

  /* ---------- 资源探测（缺文件时先给 404，避免界面卡在「正在读取」） ---------- */
  function probe(url) {
    return fetch(url, { method: 'HEAD', cache: 'default' }).then(function (r) { return r.status }, function () { return 0 })
  }
  async function preflight(say, alive) {
    var items = [
      ['运行时', LIB_URL],
      ['wasm', WASM_BASE + 'ort-wasm-simd-threaded.jsep.wasm'],
      ['wasm 加载器', WASM_BASE + 'ort-wasm-simd-threaded.jsep.mjs'],
      ['模型配置', MODEL_DIR + 'config.json'],
      ['预处理配置', MODEL_DIR + 'preprocessor_config.json'],
      ['模型权重', MODEL_DIR + 'onnx/model.onnx']
    ];
    var bad = [];
    for (var i = 0; i < items.length; i++) {
      if (!alive()) throw U('页面已切换，本次加载已停止：重新打开工具后再试。');
      var st = await probe(items[i][1]);
      // 405：静态服务不支持 HEAD，不能据此判失败，交给后面的 GET
      if (st === 0) bad.push(items[i][0] + '（请求失败）');
      else if (st !== 200 && st !== 304 && st !== 405) bad.push(items[i][0] + '（HTTP ' + st + '）');
    }
    if (bad.length) {
      throw U('本站资源不可用：' + bad.join('、') + '。下一步：确认部署包含 /vendor/transformers3、/vendor/onnx3 与 /vendor/models/modnet，刷新后重试；文件都在仍报错就检查静态服务是否拦截 /vendor 请求。')
    }
  }

  /* ---------- 模型（只加载一次，重开工具复用同一会话的实例） ---------- */
  function getPipe(say, alive) {
    if (pipe) return Promise.resolve(pipe);
    if (pipeP) return pipeP;
    pipeP = (async function () {
      await preflight(say, alive);
      say('加载模型 → 抠图中：正在加载运行时（transformers.min.js，约 0.9 MB）…');
      var T;
      try { T = await import(LIB_URL) } catch (e) {
        throw U('运行时没加载成功：' + LIB_URL + ' 取不到（404 / 被拦截 / 静态资源缺失）。下一步：确认本站 vendor/transformers3/ 已部署，刷新页面后重试。')
      }
      if (!T || typeof T.pipeline !== 'function') {
        throw U('运行时版本不对：模块里没有 pipeline()。下一步：确认 /vendor/transformers3/transformers.min.js 是 @huggingface/transformers 3.7.0 的 ESM 构建。')
      }
      Tmod = T;
      T.env.allowLocalModels = true;
      T.env.allowRemoteModels = false;
      T.env.localModelPath = MODEL_ROOT;
      T.env.useBrowserCache = true;
      try {
        if (!T.env.backends) T.env.backends = {};
        if (!T.env.backends.onnx) T.env.backends.onnx = {};
        if (!T.env.backends.onnx.wasm) T.env.backends.onnx.wasm = {};
        T.env.backends.onnx.wasm.wasmPaths = WASM_BASE;
        T.env.backends.onnx.wasm.numThreads = 1;   // 单线程：普通静态站没有 COOP/COEP
      } catch (e) { /* 结构不同也不阻断，pipeline 会给出真实错误 */ }

      var got = 0;
      function onProgress(p) {
        if (!p || !alive()) return;
        var f = p.file ? String(p.file) : '';
        var isOnnx = f.indexOf('onnx/model.onnx') >= 0;
        if (p.status === 'progress') {
          if (isOnnx) {
            got = Math.max(got, Number(p.loaded) || 0);
            var pct = Math.min(100, got / ONNX_BYTES * 100);
            say('加载模型 → 抠图中：模型 ' + mb(got) + ' / 26 MB（' + Math.round(pct) + '%）· 首次合计约 48 MB（模型 25.9 + 运行时 22.1），同源加载，图片不出本机。');
          } else if (f.indexOf('config') >= 0) {
            say('加载模型 → 抠图中：正在读取模型配置与预处理参数…');
          }
        } else if (p.status === 'done' && isOnnx) {
          say('加载模型 → 抠图中：模型权重就绪（25.9 MB），正在初始化推理引擎（wasm 21.6 MB，首次会慢一些）…');
        } else if (p.status === 'ready') {
          say('加载模型 → 抠图中：模型已就绪，准备抠图…');
        }
      }

      pipe = await withTimeout(
        T.pipeline('background-removal', MODEL_ID, { dtype: 'fp32', progress_callback: onProgress }),
        LOAD_TIMEOUT_MS,
        '模型加载超时（240 s）：可能只下载了一半，或推理引擎初始化卡住。下一步：刷新页面重试；仍超时请换 Chrome / Edge，并确认 /vendor 下模型与 wasm 完整。'
      );
      return pipe;
    })();
    pipeP.catch(function () { pipeP = null; });  // 失败后允许用户再点一次重试
    return pipeP;
  }

  /* ---------- 结果绘制 ---------- */
  // 输出 RawImage：优先 toCanvas()；浏览器缺 OffscreenCanvas 时退回 RGBA 手绘
  function drawRawImage(ctx, img, w, h) {
    if (img && typeof img.toCanvas === 'function') {
      var src = null;
      try { src = img.toCanvas() } catch (e) {
        if (!/offscreen ?canvas/i.test(String(e && e.message))) throw e;
      }
      if (src && src.width && src.height) {
        // 库通常已按原尺寸还原；万一尺寸不同，这里 drawImage 缩放到原图尺寸
        ctx.drawImage(src, 0, 0, w, h);
        return;
      }
    }
    var sw = Number(img && img.width) || 0;
    var sh = Number(img && img.height) || 0;
    var data = img && img.data;
    if (!sw || !sh || !data) throw U('模型没有返回可绘制的图像（输出为空）。下一步：刷新后换一张图片重试。');
    var ch = Number(img.channels) || 4;
    var rgba = data;
    if (ch !== 4) {
      var n = sw * sh;
      rgba = new Uint8ClampedArray(n * 4);
      for (var i = 0; i < n; i++) {
        var o = i * 4;
        if (ch === 1) { rgba[o] = rgba[o + 1] = rgba[o + 2] = data[i]; rgba[o + 3] = 255; }
        else if (ch === 3) { rgba[o] = data[i * 3]; rgba[o + 1] = data[i * 3 + 1]; rgba[o + 2] = data[i * 3 + 2]; rgba[o + 3] = 255; }
        else { rgba[o] = 0; rgba[o + 1] = 0; rgba[o + 2] = 0; rgba[o + 3] = 255; }
      }
    }
    var tmp = document.createElement('canvas');
    tmp.width = sw; tmp.height = sh;
    var tc = tmp.getContext('2d');
    if (!tc) throw U('浏览器无法创建临时画布（图片可能过大）。下一步：先缩小图片再试。');
    tc.putImageData(new ImageData(new Uint8ClampedArray(rgba), sw, sh), 0, 0);
    ctx.drawImage(tmp, 0, 0, w, h);
  }

  function alphaStats(ctx, w, h) {
    var data;
    try { data = ctx.getImageData(0, 0, w, h).data } catch (e) {
      throw U('结果画布太大，浏览器无法读回像素。下一步：先把图片缩小再试。')
    }
    var fg = 0, solid = 0, bg = 0, total = w * h;
    for (var i = 3; i < data.length; i += 4) {
      var a = data[i];
      if (a > 16) fg++;
      if (a > 240) solid++;
      if (a < 16) bg++;
    }
    return {
      total: total, fg: fg, solid: solid, bg: bg,
      ratio: total ? fg / total * 100 : 0,
      solidRatio: total ? solid / total * 100 : 0,
      bgRatio: total ? bg / total * 100 : 0
    }
  }

  /* ---------- 界面 ---------- */
  function ensureStyle() {
    if (document.getElementById('mt-style')) return;
    var s = document.createElement('style');
    s.id = 'mt-style';
    s.textContent = [
      '.mt-intro{margin:0 0 10px;font-size:12px;line-height:1.8;opacity:.92}',
      '.mt-note{margin:0 0 10px;font-size:11px;line-height:1.7;opacity:.78}',
      '.mt-orig{display:flex;gap:12px;align-items:flex-start;flex-wrap:wrap;margin-top:12px}',
      '.mt-thumb{max-width:220px;max-height:170px;border:1px solid rgba(130,160,200,.45);border-radius:10px;background:transparent}',
      '.mt-meta{font-size:12px;line-height:1.7;opacity:.9;min-width:0;word-break:break-all}',
      '.mt-steps{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-top:12px;font-size:12px;opacity:.9}',
      '.mt-step{padding:2px 9px;border:1px solid currentColor;border-radius:999px;opacity:.4}',
      '.mt-step.on{opacity:1;font-weight:700}',
      '.mt-status{margin-top:8px;font-size:12px;line-height:1.7;opacity:.92;min-height:1.7em;word-break:break-word}',
      '.mt-stage{margin-top:12px;border:1px solid rgba(130,160,200,.45);border-radius:12px;overflow:hidden}',
      '.mt-board{display:flex;justify-content:center;padding:10px;background-color:#f1f4f9;background-image:linear-gradient(45deg,#d7dfea 25%,transparent 25%,transparent 75%,#d7dfea 75%),linear-gradient(45deg,#d7dfea 25%,transparent 25%,transparent 75%,#d7dfea 75%);background-size:20px 20px;background-position:0 0,10px 10px}',
      '.mt-board.mt-solid{background-image:none}',
      '.mt-canvas{display:block;max-width:100%;height:auto;box-shadow:0 2px 14px rgba(20,60,120,.18)}',
      '.mt-run[disabled],.mt-dl[disabled]{opacity:.5;cursor:not-allowed}',
      '.mt-stats{max-height:300px}'
    ].join('\n');
    (document.head || document.documentElement).appendChild(s);
  }

  H.def('AI 人像抠图', '图像处理', 'MODNet 端侧人像抠图：发丝级 alpha、透明 PNG/换底色，图片不出本机', '✂', {
    title: 'AI 人像抠图（MODNet · 端侧）',
    mount: function (el) {
      ensureStyle();
      el.innerHTML = [
        '<p class="mt-intro"><b>MODNet 端侧人像抠图</b>：真人照片在本机算 alpha，输出透明 PNG，图片不上传。它擅长<b>单人半身 / 头像、证件照、商品主体</b>；不是通用物体分割——多人、动物、透明物体、极细发丝或运动模糊会出错，结果仍需人工检查。</p>',
        '<p class="mt-note">首次点「开始抠图」才加载运行时与模型（约 48 MB，全部同源 /vendor；同一浏览器之后走缓存）。限制：文件 ≤ 20 MB，边长 ≤ 12000 px，超出请先压缩/缩小。</p>',
        '<input type="file" accept="image/*" class="tool-file mt-file" aria-label="选择人像照片（PNG / JPEG / WebP）">',
        '<div class="tool-bar">',
        '  <button type="button" class="primary tool-run mt-run" disabled>开始抠图</button>',
        '  <button type="button" class="tool-copy tool-dl mt-dl" disabled>下载 PNG</button>',
        '  <label class="tool-lbl">背景 <select class="tool-sel mt-bg">',
        '    <option value="transparent" selected>透明（棋盘格预览）</option>',
        '    <option value="#ffffff">白</option>',
        '    <option value="#438edb">蓝</option>',
        '    <option value="#d90000">红</option>',
        '    <option value="custom">自定义色…</option>',
        '  </select></label>',
        '  <label class="tool-lbl mt-custom" style="display:none">自定义色 <input type="color" class="mt-color" value="#1f9d55" aria-label="自定义背景色"></label>',
        '</div>',
        '<div class="mt-steps" aria-hidden="true"><span class="mt-step mt-s1">① 加载模型</span><span>→</span><span class="mt-step mt-s2">② 抠图中</span><span>→</span><span class="mt-step mt-s3">③ 完成</span></div>',
        '<div class="mt-status" role="status" aria-live="polite">选择一张人像照片（单人半身效果最好），再点「开始抠图」。</div>',
        '<div class="mt-orig" style="display:none"><img class="mt-thumb" alt="原图缩略图"><div class="mt-meta"></div></div>',
        '<div class="mt-stage" style="display:none"><div class="mt-board mt-checker"><canvas class="mt-canvas" aria-label="抠图结果预览"></canvas></div></div>',
        '<pre class="tool-out mt-stats" style="display:none"></pre>'
      ].join('\n');

      var $file = el.querySelector('.mt-file');
      var $run = el.querySelector('.mt-run');
      var $dl = el.querySelector('.mt-dl');
      var $bg = el.querySelector('.mt-bg');
      var $custom = el.querySelector('.mt-custom');
      var $color = el.querySelector('.mt-color');
      var $steps = [el.querySelector('.mt-s1'), el.querySelector('.mt-s2'), el.querySelector('.mt-s3')];
      var $status = el.querySelector('.mt-status');
      var $orig = el.querySelector('.mt-orig');
      var $thumb = el.querySelector('.mt-thumb');
      var $meta = el.querySelector('.mt-meta');
      var $stage = el.querySelector('.mt-stage');
      var $board = el.querySelector('.mt-board');
      var $cv = el.querySelector('.mt-canvas');
      var $stats = el.querySelector('.mt-stats');

      var currentFile = null, thumbUrl = null, thumbW = 0, thumbH = 0;
      var ready = false, busy = false, hasResult = false, seq = 0;

      function alive() { return !!el.isConnected }
      function say(s) { if (alive()) $status.textContent = s }
      function show(node, on) { node.style.display = on ? '' : 'none' }
      function setStep(n) {
        for (var i = 0; i < $steps.length; i++) $steps[i].classList.toggle('on', i === n - 1);
      }
      function clearResult() {
        hasResult = false;
        $dl.disabled = true;
        show($stage, false);
        show($stats, false);
        $stats.textContent = '';
        $cv.width = 0; $cv.height = 0;
      }
      function clearFile() {
        if (thumbUrl) { URL.revokeObjectURL(thumbUrl); thumbUrl = null }
        currentFile = null; thumbW = 0; thumbH = 0; ready = false;
        $run.disabled = true;
        $thumb.removeAttribute('src');
        show($orig, false);
        $meta.textContent = '';
        clearResult();
        setStep(0);
      }

      function setBg() {
        var v = $bg.value;
        $custom.style.display = v === 'custom' ? '' : 'none';
        if (v === 'transparent') {
          $board.classList.remove('mt-solid');
          $board.style.backgroundColor = '';
        } else {
          $board.classList.add('mt-solid');
          $board.style.backgroundColor = v === 'custom' ? ($color.value || '#1f9d55') : v;
        }
      }

      $file.onchange = function () {
        var f = $file.files && $file.files[0];
        if (!f) return;
        clearFile();
        var tok = ++seq;
        if (f.type && !/^image\//i.test(f.type) && !/\.(jpe?g|png|webp|gif|bmp|avif|heic|heif)$/i.test(f.name || '')) {
          say('✗ 这不是图片：' + (f.type || '未知类型') + '。下一步：选 PNG / JPEG / WebP 照片。');
          return;
        }
        if (f.size > MAX_BYTES) {
          say('✗ 文件 ' + fmtSize(f.size) + ' 超过 20 MB 上限。下一步：先用「图片压缩」把体积降下来再抠图（超大原图也更容易内存不足）。');
          return;
        }
        currentFile = f;
        thumbUrl = URL.createObjectURL(f);
        $thumb.onload = function () {
          if (!alive() || tok !== seq) return;
          thumbW = $thumb.naturalWidth;
          thumbH = $thumb.naturalHeight;
          var typeLabel = (f.type || '').indexOf('image/') === 0 ? f.type.slice(6).toUpperCase() : '图片';
          $meta.textContent = '原图：' + thumbW + ' × ' + thumbH + ' px · ' + fmtSize(f.size) + ' · ' + typeLabel + ' · 文件名 ' + f.name;
          show($orig, true);
          if (thumbW > MAX_EDGE || thumbH > MAX_EDGE) {
            ready = false; $run.disabled = true;
            say('✗ 边长 ' + thumbW + ' × ' + thumbH + ' px 超过 12000 px 上限。下一步：先把图片缩小到 12000 px 以内再试（否则浏览器画布与内存会很吃力）。');
            return;
          }
          ready = true;
          $run.disabled = busy;
          say('已载入 ' + thumbW + ' × ' + thumbH + ' px。点「开始抠图」：首次会加载约 48 MB 的模型与运行时，全部同源，图片不出本机。');
        };
        $thumb.onerror = function () {
          if (!alive() || tok !== seq) return;
          ready = false; $run.disabled = true;
          show($orig, false);
          say('✗ 图片解码失败：浏览器打不开这个文件（HEIC / AVIF 或损坏的 JPEG 常见）。下一步：先转成 PNG / JPEG 再试。');
        };
        $thumb.src = thumbUrl;
      };

      $bg.onchange = setBg;
      $color.oninput = setBg;
      setBg();

      function resultName() {
        var v = $bg.value;
        if (v === 'transparent') return 'transparent-bg.png';
        if (v === '#ffffff') return 'portrait-bg-white.png';
        if (v === '#438edb') return 'portrait-bg-blue.png';
        if (v === '#d90000') return 'portrait-bg-red.png';
        return 'portrait-bg-' + String($color.value || 'custom').replace('#', '') + '.png';
      }

      function downloadPng() {
        if (!hasResult) { say('✗ 还没有抠图结果：先点「开始抠图」。'); return }
        var bg = $bg.value === 'transparent' ? null : ($bg.value === 'custom' ? ($color.value || '#1f9d55') : $bg.value);
        var out = $cv;
        if (bg) {
          out = document.createElement('canvas');
          out.width = $cv.width; out.height = $cv.height;
          var c = out.getContext('2d');
          if (!c) { say('✗ 浏览器无法创建导出画布（图片可能过大）。下一步：先缩小图片再试。'); return }
          c.fillStyle = bg;
          c.fillRect(0, 0, out.width, out.height);
          c.drawImage($cv, 0, 0);
        }
        var name = resultName();
        out.toBlob(function (b) {
          if (!b) { say('✗ 浏览器没能编码出 PNG（图过大或内存不足）。下一步：先缩小图片再试。'); return }
          var u = URL.createObjectURL(b);
          var a = document.createElement('a');
          a.href = u; a.download = name;
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
          setTimeout(function () { URL.revokeObjectURL(u) }, 3000);
          say('已下载 ' + name + '（' + fmtSize(b.size) + '，' + out.width + '×' + out.height + ' px）。');
        }, 'image/png');
      }
      $dl.onclick = downloadPng;

      function paint(outImg, baseW, baseH, inferMs, totalMs, loadMs) {
        var outW = Number(outImg && outImg.width) || baseW;
        var outH = Number(outImg && outImg.height) || baseH;
        $cv.width = baseW;
        $cv.height = baseH;
        var ctx = $cv.getContext('2d');
        if (!ctx) throw U('浏览器无法创建 2D 画布（图片可能过大）。下一步：先把图片缩小再试。');
        ctx.clearRect(0, 0, baseW, baseH);
        drawRawImage(ctx, outImg, baseW, baseH);

        var st = alphaStats(ctx, baseW, baseH);
        var warn = '';
        if (st.ratio < 1) {
          warn = '⚠ 前景不足 1%：可能没检测到人像（主体太小/太靠边或不是人像）。仍可下载，但多半接近全透明。';
        } else if (st.ratio > 99) {
          warn = '⚠ 前景超过 99%：模型可能把整张图当成主体（背景太复杂或不是人像）。仍可下载，之后可用其它工具手工擦除。';
        }
        var lines = [
          '输出    : ' + baseW + ' × ' + baseH + ' px（RGBA，与输入同尺寸）',
          '前景占比: ' + st.ratio.toFixed(1) + '%（alpha > 16）；实心 ' + st.solidRatio.toFixed(1) + '%（alpha > 240），透明 ' + st.bgRatio.toFixed(1) + '%（alpha < 16）',
          '耗时    : ' + sec(totalMs) + '（加载模型 ' + (loadMs < 50 ? '复用已加载' : sec(loadMs)) + ' + 抠图 ' + sec(inferMs) + '）',
          '下载    : PNG；透明背景文件名 transparent-bg.png，选择底色时按底色合成。'
        ];
        if (outW !== baseW || outH !== baseH) {
          lines.push('尺寸    : 模型输出 ' + outW + ' × ' + outH + '，已缩放到原图 ' + baseW + ' × ' + baseH + '。');
        }
        if (warn) lines.push('', warn);
        $stats.textContent = lines.join('\n');
        show($stats, true);
        show($stage, true);
        hasResult = true;
        $dl.disabled = false;
        $run.textContent = '重新抠图';
        setStep(3);
        say('完成：' + baseW + ' × ' + baseH + ' px，前景 ' + st.ratio.toFixed(1) + '%。可切换背景，或点「下载 PNG」保存。');
      }

      $run.onclick = function () {
        if (busy) return;
        if (!currentFile || !ready) {
          say('✗ 先选择一张图片：≤ 20 MB，边长 ≤ 12000 px。');
          return;
        }
        var fileAtRun = currentFile;
        var tok = ++seq;
        var t0 = performance.now(), loadMs = 0, inferMs = 0;
        busy = true;
        $run.disabled = true;
        $run.textContent = '抠图中…';
        $file.disabled = true;
        clearResult();
        setStep(1);
        say('加载模型 → 抠图中：准备加载（首次约 48 MB，模型 25.9 MB + 运行时 22.1 MB）…');

        (async function () {
          try {
            var tLoad = performance.now();
            var p = await getPipe(say, function () { return alive() && tok === seq });
            loadMs = performance.now() - tLoad;
            if (!alive() || tok !== seq) return;

            setStep(2);
            say('加载模型 → 抠图中（当前：抠图中，本机推理，图片不出本机）…');

            var input = null, objUrl = null;
            try {
              if (Tmod && Tmod.RawImage && typeof Tmod.RawImage.fromBlob === 'function') {
                try { input = await Tmod.RawImage.fromBlob(fileAtRun) } catch (e) {
                  throw U('图片解码失败：' + explain(e))
                }
              }
              if (!input) { objUrl = URL.createObjectURL(fileAtRun); input = objUrl }
              var tInfer = performance.now();
              var out = await withTimeout(
                p(input),
                RUN_TIMEOUT_MS,
                '抠图超时（180 s）：图片太大或浏览器算力不足。下一步：先缩小图片再试；仍超时请换 Chrome / Edge。'
              );
              inferMs = performance.now() - tInfer;
              if (!alive() || tok !== seq) return;
              if (!out || !out[0]) throw U('模型没有返回抠图结果（输出为空）。下一步：刷新后换一张图片重试。');
              var outImg = out[0];
              var baseW = thumbW, baseH = thumbH;
              if (input && typeof input === 'object' && input.width && input.height) {
                baseW = input.width; baseH = input.height;
              }
              if (!baseW || !baseH) { baseW = outImg.width; baseH = outImg.height }
              paint(outImg, baseW, baseH, inferMs, performance.now() - t0, loadMs);
            } finally {
              if (objUrl) URL.revokeObjectURL(objUrl);
            }
          } catch (e) {
            if (alive() && tok === seq) {
              setStep(0);
              show($stats, false);
              say('✗ ' + explain(e));
            }
          } finally {
            busy = false;
            if (alive() && tok === seq) {
              $file.disabled = false;
              $run.disabled = !ready;
              if (!hasResult) $run.textContent = '开始抠图';
            }
          }
        })();
      };
    }
  });
})();
