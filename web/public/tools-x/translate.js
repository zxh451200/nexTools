/* NexTools 门户 · AI 工具 · 本地翻译（TOOLS.md ⑲ 端侧小模型的翻译落地）
 *
 * 中英双向：中文→英文用 opus-mt-mul-en（多语言→英文，上游 Apache-2.0），
 * 英文→中文用 opus-mt-en-zh（Apache-2.0）；ONNX 量化，模型与运行时全部同源 /vendor。
 * 运行时 allowRemoteModels=false：文本绝不出本机，模型也不会回落到 huggingface.co。
 *
 * 为什么中文→英文不用 Helsinki-NLP/opus-mt-zh-en：那个模型卡的许可证是 CC-BY-4.0，
 * 不在本项目的 MIT/Apache-2.0/BSD/ISC/CC0 白名单内，因此不随包分发；
 * 改用上游 Apache-2.0 的 opus-mt-mul-en（支持中文在内的多语言→英文），质量略逊但合规。
 *
 * 调用形态（对 @xenova/transformers 2.17.2 核过）：
 *   pipeline('translation','opus-mt-mul-en',{quantized:true})
 *   取 onnx/encoder_model_quantized.onnx + onnx/decoder_model_merged_quantized.onnx；
 *   AutoTokenizer 读 tokenizer.json + tokenizer_config.json；AutoConfig 读 config.json。
 *   调用返回 [{ translation_text }]，max_new_tokens 控制输出长度。
 *
 * 长文本按行/句切段（每段 ≤ 400 字符）逐段翻译，段落之间保留原换行结构。
 * 诚实边界：opus-mt 是轻量模型，长难句、专业术语、诗歌/俚语会不够准确；
 * 首次加载每个方向约 113 MB，CPU 翻译需要数秒到数十秒；不做说话人/格式保留。 */
(function () {
  var H = window.__nexH;
  if (!H) return;

  var LIB_URL = '/vendor/transformers/transformers.min.js';
  var MODEL_ROOT = '/vendor/models/';
  var ONNX_DIR = '/vendor/onnx/';
  var MODELS = {
    'zh-en': { id: 'opus-mt-mul-en', from: '中文', to: 'English', bytes: 113 * 1048576 },
    'en-zh': { id: 'opus-mt-en-zh', from: 'English', to: '中文', bytes: 113 * 1048576 }
  };
  var MAX_CHARS = 20000;
  var SEG = 400;
  var pipeCache = {};

  function fmtMB(n) { return (n / 1048576).toFixed(1) + ' MB' }
  function sec(ms) { return (ms / 1000).toFixed(1) + ' s' }

  /* 按行切段；单行过长再按句末标点切；仍过长则硬切。保留空行。 */
  function splitText(text) {
    var lines = String(text == null ? '' : text).split(/\r?\n/);
    var out = [];
    for (var i = 0; i < lines.length; i++) {
      var line = lines[i];
      if (!line.trim()) { out.push({ t: '', skip: true }); continue }
      if (line.length <= SEG) { out.push({ t: line }); continue }
      var parts = line.split(/(?<=[。！？!?.;；])\s*/);
      var cur = '';
      for (var j = 0; j < parts.length; j++) {
        var p = parts[j];
        if (cur && (cur.length + p.length) > SEG) { out.push({ t: cur }); cur = '' }
        if (p.length > SEG) {
          for (var k = 0; k < p.length; k += SEG) out.push({ t: p.slice(k, k + SEG) });
        } else cur += p;
      }
      if (cur) out.push({ t: cur });
    }
    return out;
  }

  function loadPipe(T, dir, onProgress) {
    var key = MODELS[dir].id;
    if (pipeCache[dir]) return Promise.resolve(pipeCache[dir]);
    T.env.allowLocalModels = true;
    T.env.allowRemoteModels = false;
    T.env.localModelPath = MODEL_ROOT;
    if (T.env.backends && T.env.backends.onnx && T.env.backends.onnx.wasm) {
      T.env.backends.onnx.wasm.wasmPaths = ONNX_DIR;
      T.env.backends.onnx.wasm.numThreads = 1;
    }
    var last = 0;
    return T.pipeline('translation', key, {
      quantized: true,
      progress_callback: function (p) {
        if (!p) return;
        var now = Date.now();
        if (now - last < 250) return;
        last = now;
        if (p.status === 'progress' && p.total) onProgress(p.loaded / p.total);
        else if (p.status === 'initiate') onProgress(0);
      }
    }).then(function (pipe) { pipeCache[dir] = pipe; return pipe });
  }

  H.def('本地翻译', 'AI 工具', '中英双向离线翻译：opus-mt 端侧模型，文本不出本机，长文按段翻译', '译', {
    title: '本地翻译（中英双向 · opus-mt 端侧）',
    mount: function (el) {
      el.innerHTML = '<p style="margin:0 0 10px;font-size:12px;line-height:1.7;color:inherit;opacity:.75">'
        + '🔒 模型与翻译都在本机浏览器；文本不会上传。首次切换方向需加载约 113 MB（本站 /vendor），之后复用。'
        + '轻量模型对长难句、专业术语、俚语不够准确，结果请自行校对。</p>'
        + '<div class="tool-bar">'
        + '<label class="tool-lbl">方向 <select class="tool-sel tr-dir">'
        + '<option value="zh-en" selected>中文 → English</option>'
        + '<option value="en-zh">English → 中文</option>'
        + '</select></label>'
        + '<button class="tool-copy tr-swap" type="button">⇄ 交换方向</button>'
        + '<button class="primary tool-run" type="button">开始翻译</button>'
        + '<button class="tool-copy tr-copy" type="button">复制译文</button>'
        + '<button class="tool-dl" type="button">下载译文 .txt</button>'
        + '</div>'
        + '<label class="tool-lbl" style="display:block;margin-top:6px">原文</label>'
        + '<textarea class="tool-in tr-src" rows="9" spellcheck="false" placeholder="粘贴要翻译的文本，最多 20,000 字符" aria-label="原文"></textarea>'
        + '<div class="tr-status" role="status" aria-live="polite" style="margin-top:8px;font-size:12px;line-height:1.7;color:inherit;opacity:.72;min-height:1.4em"></div>'
        + '<label class="tool-lbl" style="display:block;margin-top:8px">译文</label>'
        + '<pre class="tool-out tr-out" aria-label="译文" style="white-space:pre-wrap;word-break:break-word"></pre>';

      var dirSel = el.querySelector('.tr-dir');
      var src = el.querySelector('.tr-src');
      var out = el.querySelector('.tr-out');
      var status = el.querySelector('.tr-status');
      var runBtn = el.querySelector('.tool-run');
      var swapBtn = el.querySelector('.tr-swap');
      var copyBtn = el.querySelector('.tr-copy');
      var dlBtn = el.querySelector('.tool-dl');
      var busy = false;
      function say(s) { status.textContent = s || '' }

      var libPromise = null;
      function ensureLib() {
        if (libPromise) return libPromise;
        libPromise = import(LIB_URL).catch(function (e) {
          libPromise = null;
          throw new Error('翻译运行时加载失败：确认 /vendor/transformers/transformers.min.js 可访问；换新版 Chrome/Edge 后重试。详情：' + H.errText(e));
        });
        return libPromise;
      }

      function translate() {
        if (busy) return;
        var text = String(src.value || '');
        if (!text.trim()) { say('请先输入要翻译的文本'); return }
        if (text.length > MAX_CHARS) { say('文本超过 ' + MAX_CHARS + ' 字符上限，请分段翻译'); return }
        var dir = dirSel.value;
        var meta = MODELS[dir];
        busy = true; runBtn.disabled = true;
        var t0 = Date.now();
        var segs = splitText(text);
        var todo = segs.filter(function (s) { return !s.skip });
        if (!todo.length) { busy = false; runBtn.disabled = false; say('没有可翻译的文字'); return }
        say('加载模型中（' + meta.from + ' → ' + meta.to + '，首次约 113 MB）…');
        var pipe;
        ensureLib().then(function (T) {
          return loadPipe(T, dir, function (p) {
            say('加载模型 ' + fmtMB(p * meta.bytes) + ' / ' + fmtMB(meta.bytes) + ' …');
          });
        }).then(function (p) {
          pipe = p;
          var results = new Array(segs.length);
          var idx = 0;
          function next() {
            if (idx >= segs.length) {
              out.textContent = results.join('\n');
              say('翻译完成 · ' + todo.length + ' 段 · 用时 ' + sec(Date.now() - t0));
              busy = false; runBtn.disabled = false;
              return;
            }
            var i = idx++;
            if (segs[i].skip) { results[i] = ''; return next() }
            say('翻译中 ' + (i + 1) + ' / ' + segs.length + ' 段…');
            Promise.resolve(pipe(segs[i].t, { max_new_tokens: 512 })).then(function (r) {
              var t = Array.isArray(r) && r[0] ? (r[0].translation_text || '') : '';
              results[i] = t;
              next();
            }, function (e) {
              results[i] = '[该段翻译失败：' + H.errText(e) + ']';
              next();
            });
          }
          next();
        }).catch(function (e) {
          say('✗ ' + H.errText(e));
          busy = false; runBtn.disabled = false;
        });
      }

      runBtn.onclick = translate;
      swapBtn.onclick = function () {
        dirSel.value = dirSel.value === 'zh-en' ? 'en-zh' : 'zh-en';
        var a = src.value; src.value = out.textContent || '';
        out.textContent = a;
        say('已切换为 ' + MODELS[dirSel.value].from + ' → ' + MODELS[dirSel.value].to + '（原文/译文已互换）');
      };
      copyBtn.onclick = function () {
        var s = out.textContent || '';
        if (!s) { toast('还没有译文'); return }
        if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(s).then(function () { toast('已复制译文') }, function () { toast('复制失败，请手动选中') });
        else toast('复制失败，请手动选中');
      };
      dlBtn.onclick = function () {
        var s = out.textContent || '';
        if (!s) { toast('先翻译'); return }
        var blob = new Blob([s], { type: 'text/plain;charset=utf-8' });
        var a = document.createElement('a');
        a.href = URL.createObjectURL(blob); a.download = 'translation.txt'; a.click();
        setTimeout(function () { URL.revokeObjectURL(a.href) }, 3000);
      };
    }
  });
})();
