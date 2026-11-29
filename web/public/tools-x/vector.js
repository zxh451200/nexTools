/* NexTools 门户 · 本地语义检索（TOOLS.md ⑲「端侧文档切片问答 · Transformers.js 嵌入」）
 *
 * 1 个工具：把文档切成小片，用 BGE 中文小模型（bge-small-zh-v1.5，512 维）在本机算向量，
 * 查询也编码成向量后按余弦相似度排序。**只做检索排序，不生成答案**，文案里也这么说。
 *
 * 运行时零外网（门户硬约束）：
 *   向量库   /vendor/transformers/transformers.min.js（@xenova/transformers 2.17.2，Apache-2.0）
 *   wasm     /vendor/onnx/ort-wasm-simd.wasm 与 ort-wasm-simd-threaded.wasm（两个都放，兼容）
 *   模型     /vendor/models/bge-small-zh-v1.5/{config.json,tokenizer.json,tokenizer_config.json,onnx/model_quantized.onnx}
 *            （Xenova 转换自 BAAI/bge-small-zh-v1.5，MIT；正文见同目录 MODEL-LICENSE.txt）
 *   env.allowRemoteModels=false + localModelPath 指到本站，模型缺失时只会报错，不会回落到 huggingface.co。
 *   numThreads=1：避免 SharedArrayBuffer / COOP-COEP 要求（普通静态站没有这两个响应头）。
 *
 * 实测事实（Node 侧同版本库 + 同一份量化模型）：
 *   输出 512 维；normalize:true 后向量已单位化，余弦相似度 = 点积；
 *   中文语义区分良好：讲图片压缩的句对约 0.74，无关句约 0.3。
 *   量化模型 24,010,842 B（约 24.0 MB），wasm 约 9.6–10 MB，向量库约 0.9 MB，首次合计约 35 MB；
 *   同一浏览器二次打开走 Cache API（env.useBrowserCache 默认 true），只需重新初始化推理引擎。
 *
 * 切片口径：段落 ≤400 字整段保留；超过则 300 字窗口、重叠 50 字，切片前缀带段号再送去编码。
 * 上限 200 片 / 20 万字符，超出明确提示并截断。向量与文档只放内存（文档可选存 localStorage: nex_vec_docs），
 * 不存 Embedding。所有进度与结果都写在容器内，用户切走页面后迟到的回调不再写 DOM。 */
(function () {
  var H = window.__nexH;
  if (!H) return;

  var LIB_URL = '/vendor/transformers/transformers.min.js';
  var MODEL_ID = 'bge-small-zh-v1.5';
  var MODEL_ROOT = '/vendor/models/';
  var MODEL_FILES = ['config.json', 'tokenizer.json', 'tokenizer_config.json', 'onnx/model_quantized.onnx'];
  var WASM_FILE = 'ort-wasm-simd.wasm';
  var LOAD_TIMEOUT_MS = 180000;     // 模型加载硬超时：缺文件时库可能一直不 reject，不能无限等
  var ONNX_BYTES = 24010842;        // onnx/model_quantized.onnx 实测字节数（进度条分母固定 24.0 MB）
  var MAX_CHARS = 200000;           // 文档字符上限
  var MAX_SLICES = 200;             // 切片上限
  var PARA_KEEP = 400;              // 整段保留阈值
  var WIN = 300;                    // 长段窗口
  var OVERLAP = 50;                 // 窗口重叠
  var BATCH = 8;                    // 每批编码片数
  var SNIPPET = 200;                // 结果片段显示上限
  var LOW_SCORE = 0.45;             // 低于这个最高分就提醒「可能没有相关内容」

  // 进度回调里的 total 依赖响应头 Content-Length；本站静态服务可能没给，这里按已知体积兜底
  var EXPECT_BYTES = {
    'config.json': 716,
    'tokenizer.json': 439125,
    'tokenizer_config.json': 367,
    'onnx/model_quantized.onnx': ONNX_BYTES
  };

  var SAMPLE = [
    '手机拍的照片动辄四五 MB，发邮件或上传表单时经常超限。图片压缩工具会在本机重新编码，把照片体积降到几百 KB，同时尽量保留清晰度；可以指定目标大小，也可以按比例缩小分辨率。压缩前后都会显示尺寸和体积，方便对比。',
    '需要把两个 PDF 合起来时，用 PDF 合并工具按顺序选中文件即可；它会保留每一页的原始内容，并在结果里标出总页数。多个 PDF 也能一次合并，调整顺序后再下载。',
    '二维码生成可以把网址、纯文本或名片信息编码成图片，支持调整尺寸和容错级别。生成的二维码不含追踪参数，可以放心打印。',
    'JSON 格式化会把压缩成一行的接口响应展开成带缩进的层级，方便排查字段；如果内容有语法错误，会指出出错的行列位置。',
    '音频格式转换支持把录音的 WAV 转成体积更小的 MP3，也可以反过来转成 WAV 以便进一步剪辑；转换只在本机进行，长录音需要等进度条走完。',
    '所有计算都在浏览器里完成，文档不会上传到服务器；关闭页面后内存中的原文和向量都会被释放。首次使用需要从本站加载模型文件。',
    'CSV 转 JSON 会按首行生成字段名，空单元格保留为空字符串；如果列数不一致，会提示具体是哪一行。',
    'Unix 时间戳转换可以把秒或毫秒级时间戳换成可读的日期时间，并支持按本地时区或 UTC 显示。'
  ].join('\n\n');

  /* ---------- 小工具 ---------- */
  // 模型体积用十进制 MB：24,010,842 B 正好显示为 24.0 MB，与「模型 x.x / 24.0 MB」的分母一致
  function mb(n) { return (Number(n || 0) / 1000000).toFixed(1) }
  function sec(ms) {
    ms = Number(ms) || 0;
    return ms >= 1000 ? (ms / 1000).toFixed(1) + ' s' : Math.round(ms) + ' ms'
  }
  function clip(s, n) {
    s = String(s == null ? '' : s);
    return s.length > n ? s.slice(0, n) + '…' : s
  }
  function dot(a, b) {
    var s = 0, i = Math.min(a.length, b.length);
    for (var k = 0; k < i; k++) s += a[k] * b[k];
    return s
  }
  // 自定义失败信息直接给「结论 + 下一步」，不把库的英文原文裸抛给用户
  function U(msg) { var e = new Error(msg); e.vxFriendly = true; return e }
  function explain(e) {
    if (e && e.vxFriendly) return e.message;
    var msg = (e && e.message) ? String(e.message) : String(e);
    var low = msg.toLowerCase();
    if (/out of memory|array buffer allocation|allocation failed|oom|memory access out of bounds/.test(low)) {
      return '内存不足：这次文档或批量超出了浏览器可用内存。下一步：把文档删到几万字、返回条数调到 3 条，关闭其它标签页后重试。'
    }
    if (/wasm|webassembly|sharedarraybuffer|cross-origin|no available backend|backend/.test(low)) {
      return '推理引擎（wasm）初始化失败：浏览器没能启动本地计算。下一步：用最新版 Chrome / Edge；确认本站 /vendor/onnx/ort-wasm-simd.wasm 可访问（不是 404）；暂时关闭会拦截 WebAssembly 的扩展后刷新重试。'
    }
    if (/could not locate|404|not found|failed to fetch|networkerror|local file|model file/.test(low)) {
      return '模型文件没取到：本站 /vendor/models/bge-small-zh-v1.5/ 下的 config.json、tokenizer.json 或 onnx/model_quantized.onnx 缺失或不可读。下一步：确认部署包包含 vendor 目录，刷新后重试；仍失败说明这版静态资源不完整。'
    }
    return '模型加载或推理出错：' + msg.slice(0, 160) + '。下一步：刷新页面重试；仍失败请换 Chrome / Edge，并确认 /vendor 下的模型与 wasm 文件完整。'
  }

  /* ---------- 切片 ---------- */
  function parseParagraphs(raw) {
    var t = String(raw).replace(/\r\n?/g, '\n').replace(/\u00a0/g, ' ');
    var blocks = t.split(/\n[ \t]*\n+/).map(function (s) { return s.trim() }).filter(function (s) { return s })
    if (blocks.length <= 1) {
      // 没有空行：按「每行一段」解释（单行文档就是一段）
      var lines = t.split('\n').map(function (s) { return s.trim() }).filter(function (s) { return s })
      if (lines.length > 1) return lines
    } else {
      // 有空行分段：段内的单换行是排版折行，合并成空格，避免一句话被切成两段
      blocks = blocks.map(function (s) { return s.replace(/\n+/g, ' ').replace(/[ \t]{2,}/g, ' ').trim() })
    }
    return blocks
  }

  function windows(p) {
    if (p.length <= PARA_KEEP) return [p];
    var starts = [], s;
    for (s = 0; s < p.length; s += WIN - OVERLAP) starts.push(s)
    // 尾片过短（<80 字）就并入上一片，免得产生一条几乎没信息的搜索结果
    if (starts.length > 1 && p.length - starts[starts.length - 1] < 80) starts.pop()
    return starts.map(function (start, i) {
      var end = i === starts.length - 1 ? p.length : Math.min(p.length, start + WIN)
      return p.slice(start, end)
    })
  }

  function buildSlices(raw) {
    var text = String(raw), truncatedChars = false;
    if (text.length > MAX_CHARS) { text = text.slice(0, MAX_CHARS); truncatedChars = true }
    var paras = parseParagraphs(text);
    var slices = [], used = 0, truncatedSlices = false, stop = false;
    for (var i = 0; i < paras.length && !stop; i++) {
      var p = paras[i];
      if (used >= MAX_CHARS) { truncatedChars = true; break }
      if (used + p.length > MAX_CHARS) { p = p.slice(0, MAX_CHARS - used); truncatedChars = true }
      used += p.length;
      var parts = windows(p);
      for (var j = 0; j < parts.length; j++) {
        if (slices.length >= MAX_SLICES) { truncatedSlices = true; stop = true; break }
        slices.push({
          para: i + 1, part: j + 1, parts: parts.length,
          text: parts[j],
          embedText: '[段 ' + (i + 1) + '] ' + parts[j]
        })
      }
    }
    return { slices: slices, truncatedChars: truncatedChars, truncatedSlices: truncatedSlices, paragraphs: paras.length }
  }

  /* ---------- 模型（只加载一次，重开工具复用同一会话的实例） ---------- */
  var pipe = null, pipeP = null;

  // 缺模型时库会一直等（实测 config.json 404 后 pipeline 不 reject），所以先 HEAD 探一遍，
  // 404 / 403 / 请求失败都立刻给可执行建议，不让界面卡在「正在读取…」。
  function probe(url) {
    return fetch(url, { method: 'HEAD', cache: 'default' }).then(function (r) { return r.status }, function () { return 0 })
  }
  async function preflight(say, alive) {
    say('正在检查本站模型资源（/vendor；首次约 35 MB）…');
    var bad = [];
    for (var i = 0; i < MODEL_FILES.length; i++) {
      if (!alive()) throw U('页面已切换，本次加载已停止：重新打开工具后再试。')
      var st = await probe(MODEL_ROOT + MODEL_ID + '/' + MODEL_FILES[i]);
      // 405：静态服务不支持 HEAD，不能据此判失败，交给后面的 GET
      if (st === 0) bad.push(MODEL_FILES[i] + '（请求失败）');
      else if (st !== 200 && st !== 304 && st !== 405) bad.push(MODEL_FILES[i] + '（HTTP ' + st + '）');
    }
    var ws = await probe('/vendor/onnx/' + WASM_FILE);
    if (ws === 0) bad.push(WASM_FILE + '（请求失败）');
    else if (ws !== 200 && ws !== 304 && ws !== 405) bad.push(WASM_FILE + '（HTTP ' + ws + '）');
    if (bad.length) {
      throw U('模型资源不可用：' + bad.join('、') + '。下一步：确认部署包含 /vendor/transformers、/vendor/onnx 与 /vendor/models/' + MODEL_ID + '，刷新后重试；文件都在仍报错就检查静态服务是否拦截 /vendor 请求。')
    }
  }

  function withTimeout(p, ms, msg) {
    var timer;
    var t = new Promise(function (_, reject) {
      timer = setTimeout(function () { reject(U(msg)) }, ms);
    });
    return Promise.race([
      p.then(function (v) { clearTimeout(timer); return v }, function (e) { clearTimeout(timer); throw e }),
      t
    ])
  }

  function getPipe(say, alive) {
    if (pipe) return Promise.resolve(pipe);
    if (pipeP) return pipeP;
    pipeP = (async function () {
      await preflight(say, alive);
      say('正在加载向量库（transformers.min.js，约 0.9 MB）…');
      var T;
      try {
        T = await import(LIB_URL);
      } catch (e) {
        throw U('向量库没加载成功：' + LIB_URL + ' 取不到（404 / 被拦截 / 静态资源缺失）。下一步：确认本站 vendor/transformers/ 已部署，刷新页面后重试。')
      }
      if (!T || typeof T.pipeline !== 'function') {
        throw U('向量库版本不对：模块里没有 pipeline()。下一步：确认 /vendor/transformers/transformers.min.js 是 @xenova/transformers 2.x 的 ESM 构建。')
      }
      T.env.allowLocalModels = true;
      T.env.allowRemoteModels = false;
      T.env.localModelPath = MODEL_ROOT;
      T.env.useBrowserCache = true;
      try {
        if (!T.env.backends) T.env.backends = {};
        if (!T.env.backends.onnx) T.env.backends.onnx = {};
        if (!T.env.backends.onnx.wasm) T.env.backends.onnx.wasm = {};
        T.env.backends.onnx.wasm.wasmPaths = '/vendor/onnx/';
        T.env.backends.onnx.wasm.numThreads = 1;   // 单线程：普通静态站没有 COOP/COEP，不能用 SharedArrayBuffer
      } catch (e) { /* 老版本结构不同也不阻断，后面 pipeline 会给出真实错误 */ }

      var got = {}, sawOnnx = false;
      function onProgress(p) {
        if (!p || !alive()) return;
        var f = p.file ? String(p.file) : '';
        var base = f;
        for (var k in EXPECT_BYTES) {
          if (f === k || f.slice(-(k.length + 1)) === '/' + k) { base = k; break }
        }
        if (p.status === 'progress') {
          if (base === 'onnx/model_quantized.onnx') {
            sawOnnx = true;
            got[base] = Math.max(got[base] || 0, Number(p.loaded) || 0);
            // 服务器没给 Content-Length 时，库会把「已读长度」当成 total（进度恒 100%）；
            // 所以已知文件一律用打包时核对过的字节数做分母，未知文件才退回回调里的 total。
            var tot = EXPECT_BYTES[base] || Number(p.total) || 0;
            var pct = tot ? Math.min(100, got[base] / tot * 100) : 0;
            say('正在加载向量模型 ' + mb(got[base]) + ' / 24.0 MB（' + Math.round(pct) + '%）… 首次约 35 MB：模型 24 MB + wasm 10 MB + 库 1 MB；同一浏览器之后走本地缓存会快很多。');
          } else if (EXPECT_BYTES[base]) {
            say('正在读取模型配置与分词器（' + base + '）…');
          }
        } else if (p.status === 'done' && base === 'onnx/model_quantized.onnx') {
          say('模型文件就绪（24.0 MB），正在初始化推理引擎（wasm 约 10 MB，首次会慢一些）…');
        } else if (p.status === 'ready' && sawOnnx) {
          say('模型已就绪，开始切片与编码…');
        }
      }

      pipe = await withTimeout(
        T.pipeline('feature-extraction', MODEL_ID, { quantized: true, progress_callback: onProgress }),
        LOAD_TIMEOUT_MS,
        '模型加载超时（180 s）：可能只下载了一半，或推理引擎初始化卡住。下一步：刷新页面重试；仍超时请换 Chrome / Edge，并确认 /vendor 下模型与 wasm 文件完整。'
      );
      return pipe;
    })();
    pipeP.catch(function () { pipeP = null; });  // 失败后允许用户再点一次重试
    return pipeP;
  }

  async function embedAll(p, texts, onProgress, live) {
    var vecs = new Array(texts.length), dim = 0, t0 = performance.now();
    for (var i = 0; i < texts.length; i += BATCH) {
      if (!live()) throw U('页面已切换，本次编码已停止：重新打开工具后再试。')
      var batch = texts.slice(i, i + BATCH);
      var out = await p(batch, { pooling: 'cls', normalize: true });
      var list = out && typeof out.tolist === 'function' ? out.tolist() : null;
      if (!list || list.length !== batch.length) {
        throw U('模型返回的向量数量不对（期望 ' + batch.length + ' 条，实际 ' + (list ? list.length : '无') + '）。下一步：刷新页面重试；仍失败请换 Chrome / Edge。')
      }
      for (var j = 0; j < batch.length; j++) {
        if (!list[j] || !list[j].length) throw U('模型返回了空向量：请刷新页面重试。')
        vecs[i + j] = list[j];
        dim = list[j].length;
      }
      onProgress(Math.min(i + BATCH, texts.length), texts.length, performance.now() - t0);
      await new Promise(function (r) { setTimeout(r, 0) });
    }
    return { vecs: vecs, dim: dim }
  }

  /* ---------- 渲染 ---------- */
  function itemHtml(hit, slice) {
    var pct = Math.max(0, Math.min(100, hit.score * 100));
    var src = '第 ' + slice.para + ' 段' + (slice.parts > 1 ? '（片 ' + slice.part + '/' + slice.parts + '）' : '');
    return '<li class="vx-item" data-score="' + hit.score.toFixed(4) + '" data-para="' + slice.para + '" style="margin:0 0 12px;padding:10px 12px;border:1px solid rgba(120,160,220,.34);border-radius:10px;background:rgba(120,160,220,.10)">' +
      '<div style="display:flex;flex-wrap:wrap;gap:8px;align-items:baseline;justify-content:space-between">' +
        '<b style="font-size:15px">' + pct.toFixed(1) + '%</b>' +
        '<span style="font-size:11px;opacity:.78">分数 ' + hit.score.toFixed(3) + ' · ' + src + '</span>' +
      '</div>' +
      '<div style="height:6px;border-radius:3px;background:rgba(120,160,220,.28);margin:6px 0 8px;overflow:hidden">' +
        '<i style="display:block;height:100%;width:' + pct.toFixed(1) + '%;background:linear-gradient(90deg,#218cff,#2f7bff);border-radius:3px"></i>' +
      '</div>' +
      '<p class="vx-snippet" style="margin:0;font-size:12px;line-height:1.75;word-break:break-word">' + H.escHtml(clip(slice.text, SNIPPET)) + '</p>' +
    '</li>'
  }

  function renderResults(el, data) {
    var top = data.top, best = top.length ? top[0].score : 0;
    var warn = '';
    if (data.truncatedChars) warn += '<p style="margin:0 0 6px;font-size:12px">⚠ 文档超过 20 万字符，已截断到 20 万字符再切片。</p>'
    if (data.truncatedSlices) warn += '<p style="margin:0 0 6px;font-size:12px">⚠ 切片超过 200 片，只索引了前 200 片（后面的内容这次不参与排序）。</p>'
    var meta = '<div style="font-size:12px;line-height:1.8;margin-bottom:8px">' +
      '共 ' + data.total + ' 片 · ' + data.dim + ' 维 · Top ' + top.length +
      ' · 模型准备 ' + sec(data.modelMs) + ' · 编码 ' + sec(data.embedMs) +
      ' · 查询 ' + Math.round(data.queryMs) + ' ms' +
      (data.reused ? ' · 复用本次会话已算好的向量' : '') +
      '</div>';
    var list = '<ol style="margin:0;padding-inline-start:20px">' + top.map(function (h) {
      return itemHtml(h, data.slices[h.i])
    }).join('') + '</ol>';
    var low = best < LOW_SCORE
      ? '<p style="margin:10px 0 0;font-size:12px;line-height:1.7">最高分只有 ' + best.toFixed(3) + '：文档里可能没有真正相关的内容。可以换一种说法，或把相关段落补进文档再试。</p>'
      : '';
    var foot = '<p style="margin:10px 0 0;font-size:11px;line-height:1.7;opacity:.72">分数是查询与片段的余弦相似度（-1–1），不是概率或正确率；本工具只做检索排序，不生成答案。文档与向量只在本页内存中，关闭页面即释放。</p>';
    el.innerHTML = meta + warn + list + low + foot;
  }

  /* ---------- 挂载（只渲染 UI，不加载模型） ---------- */
  function mount(el) {
    var stored = '';
    try { stored = localStorage.getItem('nex_vec_docs') || '' } catch (e) { }
    el.innerHTML =
      '<p style="margin:0 0 10px;font-size:12px;line-height:1.7">🔒 模型与计算都在本机浏览器；文档不会上传。首次加载模型约 35 MB，来自本站 /vendor。只做检索排序，不生成答案。</p>' +
      '<label class="tool-lbl" style="display:block;margin-bottom:6px">文档（空行分段；没有空行时按每行一段）</label>' +
      '<textarea class="tool-in vx-docs" rows="9" aria-label="待检索文档" placeholder="粘贴要检索的文档，例如产品说明、会议记录、知识库片段…"></textarea>' +
      '<div class="tool-bar">' +
        '<label class="tool-lbl">查询 <input class="vx-q" type="text" placeholder="例如：照片太大怎么变小" autocomplete="off" style="flex:1 1 260px;min-width:0;width:auto"></label>' +
        '<label class="tool-lbl">返回 <select class="tool-sel vx-k"><option value="3">3 条</option><option value="5" selected>5 条</option><option value="10">10 条</option></select></label>' +
        '<button type="button" class="primary tool-run">构建索引并检索</button>' +
      '</div>' +
      '<div class="vx-status tool-out" style="white-space:normal;min-height:52px" aria-live="polite">就绪：模型只在点击按钮后加载；文档和查询不会离开本机。</div>' +
      '<div class="vx-results" style="margin-top:12px"></div>';

    var docs = el.querySelector('.vx-docs');
    var q = el.querySelector('.vx-q');
    var kSel = el.querySelector('.vx-k');
    var runBtn = el.querySelector('.tool-run');
    var statusEl = el.querySelector('.vx-status');
    var resEl = el.querySelector('.vx-results');

    function alive() { return !!(el && el.isConnected) }
    function say(s) { if (alive()) statusEl.textContent = s }

    // 门户侧栏「使用说明」按分类写死了「结果由后端转发给模型」，与本工具相反；
    // 这里只在本工具打开时换成本地口径，避免用户误以为文档会上传（不改 tools.html）。
    try {
      var ul = document.querySelector('#detailView .info-panel ul');
      if (ul) ul.innerHTML = '<li>粘贴文档（空行分段；没有空行按每行一段），再输入一句查询。</li><li>模型与计算都在本机浏览器，文档不会上传；首次加载约 35 MB，来自本站 /vendor。</li><li>只返回最相关的片段与余弦分数，不生成答案。</li>';
    } catch (e) { }

    // 文档可选持久化（nex_vec_docs）：不自动回填，避免和门户自己的输入记忆互相覆盖
    if (stored) {
      var rb = document.createElement('button');
      rb.type = 'button';
      rb.textContent = '恢复上次文档（' + stored.length + ' 字）';
      rb.onclick = function () { docs.value = stored; docs.focus(); rb.remove() };
      el.querySelector('.tool-bar').appendChild(rb);
    }

    var index = null;      // { text, slices, vecs, dim }：只在本页内存
    var seq = 0;           // 连点两次时，只让最后一次写结果

    async function run() {
      var my = ++seq;
      var text = docs.value;
      var query = q.value.trim();
      if (!text.trim()) { say('✗ 文档是空的：先粘贴至少一段要检索的内容，段落之间空一行。'); docs.focus(); return }
      if (!query) { say('✗ 查询是空的：输入一句想找的内容，例如「照片太大怎么变小」。'); q.focus(); return }
      var topK = parseInt(kSel.value, 10) || 5;
      var live = function () { return my === seq && alive() };

      runBtn.disabled = true;
      resEl.innerHTML = '';
      var tLoad = performance.now();
      try {
        var reused = !!(index && index.text === text);
        var p = await getPipe(say, live);
        var modelMs = performance.now() - tLoad;
        if (!live()) return;

        var plan = buildSlices(text);
        if (!plan.slices.length) throw U('文档里没有可切的文字：请粘贴至少一段非空内容。')
        var slices = plan.slices, vecs, dim, embedMs = 0;

        if (reused) {
          slices = index.slices; vecs = index.vecs; dim = index.dim;
          say('文档未变，复用本次会话已算好的 ' + slices.length + ' 片向量，正在编码查询…');
        } else {
          say('已切 ' + plan.slices.length + ' 片（' + plan.paragraphs + ' 段），开始编码…');
          var emb = await embedAll(p, plan.slices.map(function (s) { return s.embedText }), function (done, total, ms) {
            say('已编码 ' + done + '/' + total + ' 片（' + sec(ms) + '）…')
          }, live);
          if (!live()) return;
          vecs = emb.vecs; dim = emb.dim; embedMs = performance.now() - tLoad - modelMs;
          index = { text: text, slices: plan.slices, vecs: vecs, dim: dim };
          try { localStorage.setItem('nex_vec_docs', text) } catch (e) { }
        }

        say('正在编码查询并排序…');
        var tQ = performance.now();
        var qOut = await p([query], { pooling: 'cls', normalize: true });
        var qList = qOut && typeof qOut.tolist === 'function' ? qOut.tolist() : null;
        if (!qList || !qList[0] || !qList[0].length) throw U('查询没有算出向量：请换一句更具体的中文查询，刷新后重试。')
        var qv = qList[0];
        var scored = new Array(vecs.length);
        for (var i = 0; i < vecs.length; i++) scored[i] = { i: i, score: dot(qv, vecs[i]) };
        scored.sort(function (a, b) { return b.score - a.score });
        var top = scored.slice(0, Math.max(1, Math.min(topK, scored.length)));
        var queryMs = performance.now() - tQ;
        if (my !== seq || !alive()) return;

        renderResults(resEl, {
          top: top, slices: slices, total: slices.length, dim: dim,
          modelMs: modelMs, embedMs: embedMs, queryMs: queryMs, reused: reused,
          truncatedChars: plan.truncatedChars, truncatedSlices: plan.truncatedSlices
        });
        say('完成：' + slices.length + ' 片里返回前 ' + top.length + ' 条。分数是余弦相似度，不是正确率。');
        try {
          console.info('[本地语义检索] model=' + Math.round(modelMs) + 'ms embed=' + Math.round(embedMs) +
            'ms query=' + Math.round(queryMs) + 'ms slices=' + slices.length + ' dim=' + dim +
            ' top=' + top.map(function (h) { return h.score.toFixed(3) }).join(','));
        } catch (e) { }
        runBtn.disabled = false;
      } catch (e) {
        if (my === seq && alive()) say('✗ ' + explain(e));
        runBtn.disabled = false;
      }
    }

    runBtn.onclick = run;
    q.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); run() }
    });
  }

  H.def('本地语义检索', 'AI 工具', '端侧中文向量检索：文档切片 + BGE 小模型，数据不出本机', '🧠', {
    title: '本地语义检索（端侧 BGE · 零上传）',
    sampleFill: function (box) {
      var d = box.querySelector('.vx-docs');
      if (d) { d.value = SAMPLE; d.dispatchEvent(new Event('input', { bubbles: true })) }
      var q = box.querySelector('.vx-q');
      if (q) { q.value = '照片太大怎么变小'; q.dispatchEvent(new Event('input', { bubbles: true })) }
    },
    mount: mount
  });
})();
