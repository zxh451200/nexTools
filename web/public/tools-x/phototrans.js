/* NexTools 门户 · AI 工具 · 拍照翻译（TOOLS.md ⑤ 的「拍照翻译」端侧组合版）
 *
 * 图片 → tesseract.js OCR（中文/英文）→ opus-mt 端侧翻译 → 原文/译文并排。
 * 图片、识别文本、翻译全部在本机完成：OCR 引擎与语言包、翻译模型都从本站 /vendor 同源加载，
 * 运行时 allowRemoteModels=false，绝不请求 huggingface.co / jsdelivr。
 *
 * 复用两个已在站内验证过的调用形态（不重复造轮子）：
 *   OCR：vendor/ocr/tesseract.min.js + worker.min.js + tesseract-core-simd-lstm.*，
 *        oem=1，workerPath/corePath/langPath/cachePath 必须是绝对 URL（blob worker 不认相对路径）。
 *   翻译：vendor/transformers/transformers.min.js 的 pipeline('translation', ...)，
 *        中文→英文用 opus-mt-mul-en（上游 Apache-2.0），英文→中文用 opus-mt-en-zh（Apache-2.0）。
 *
 * 诚实边界：OCR 对清晰印刷体较好，手写/艺术字/低分辨率会错；轻量翻译模型对长难句、专业术语不够准确。
 * 首次使用要加载 OCR 语言包（eng 2.95 MB / chi_sim 1.72 MB）与翻译模型（113 MB），之后浏览器会缓存。 */
(function () {
  var H = window.__nexH;
  if (!H) return;

  var OCR_DIR = '/vendor/ocr/';
  var LANG_DIR = '/vendor/ocr/lang/';
  var CACHE_DIR = '/vendor/ocr/cache/';
  var LIB_URL = '/vendor/transformers/transformers.min.js';
  var MODEL_ROOT = '/vendor/models/';
  var ONNX_DIR = '/vendor/onnx/';
  var MODELS = { en: 'opus-mt-en-zh', zh: 'opus-mt-mul-en' };
  var MAX_BYTES = 20 * 1048576;
  var MAX_PX = 24000000;

  function sec(ms) { return (ms / 1000).toFixed(1) + ' s' }
  function hasCJK(s) { return /[\u3400-\u9fff]/.test(s) }
  function isCJKText(s) {
    var c = (String(s).match(/[\u3400-\u9fff]/g) || []).length;
    var letters = (String(s).match(/[A-Za-z\u3400-\u9fff]/g) || []).length || 1;
    return c / letters > 0.2;
  }

  H.def('拍照翻译', 'AI 工具', '图片 OCR + 端侧翻译：中英互译，图片与文本都不出本机', '📷', {
    title: '拍照翻译（图片 OCR + 本地翻译）',
    mount: function (el) {
      el.innerHTML = '<p style="margin:0 0 10px;font-size:12px;line-height:1.7;color:inherit;opacity:.75">'
        + '🔒 图片在本机识别、文本在本机翻译，都不上传。首次使用需加载 OCR 语言包（约 3–5 MB）与翻译模型（约 113 MB），之后浏览器会缓存。'
        + 'OCR 对清晰印刷体较好，手写/艺术字/低分辨率会认错；翻译是轻量模型，专业术语请自行校对。</p>'
        + '<input type="file" accept="image/*" class="tool-file" aria-label="选择要翻译的图片">'
        + '<div class="tool-bar">'
        + '<label class="tool-lbl">图片语言 <select class="tool-sel pt-lang"><option value="auto" selected>自动判断</option><option value="zh">中文</option><option value="en">English</option></select></label>'
        + '<label class="tool-lbl">翻译方向 <select class="tool-sel pt-dir"><option value="auto" selected>自动（中→英 / 英→中）</option><option value="zh-en">中文 → English</option><option value="en-zh">English → 中文</option></select></label>'
        + '<button class="primary tool-run" type="button">识别并翻译</button>'
        + '<button class="tool-copy pt-copy" type="button">复制译文</button>'
        + '</div>'
        + '<div class="pt-status" role="status" aria-live="polite" style="margin-top:8px;font-size:12px;line-height:1.7;color:inherit;opacity:.72;min-height:1.4em"></div>'
        + '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:12px;margin-top:8px">'
        + '<div><div class="tool-lbl" style="margin-bottom:4px">识别原文</div><pre class="tool-out pt-src" aria-label="识别原文" style="white-space:pre-wrap;word-break:break-word;min-height:80px"></pre></div>'
        + '<div><div class="tool-lbl" style="margin-bottom:4px">译文</div><pre class="tool-out pt-out" aria-label="译文" style="white-space:pre-wrap;word-break:break-word;min-height:80px"></pre></div>'
        + '</div>';

      var fileBox = el.querySelector('.tool-file');
      var langSel = el.querySelector('.pt-lang');
      var dirSel = el.querySelector('.pt-dir');
      var runBtn = el.querySelector('.tool-run');
      var copyBtn = el.querySelector('.pt-copy');
      var status = el.querySelector('.pt-status');
      var srcEl = el.querySelector('.pt-src');
      var outEl = el.querySelector('.pt-out');
      var busy = false;
      var file = null;

      function say(s) { status.textContent = s || '' }
      function alive() { return el && el.isConnected }

      fileBox.onchange = function () {
        file = (fileBox.files && fileBox.files[0]) || null;
        srcEl.textContent = '';
        outEl.textContent = '';
        if (!file) { say(''); return }
        var url = URL.createObjectURL(file);
        var img = new Image();
        img.onload = function () {
          URL.revokeObjectURL(url);
          if (!alive()) return;
          say('已选择 ' + file.name + ' · ' + img.naturalWidth + '×' + img.naturalHeight + ' · ' + (file.size / 1048576).toFixed(2) + ' MB。点「识别并翻译」开始。');
        };
        img.onerror = function () {
          URL.revokeObjectURL(url);
          say('✗ 浏览器无法解码这张图片：请先转成 PNG/JPEG 再试。');
        };
        img.src = url;
      };

      var libPromise = null;
      function ensureLib() {
        if (libPromise) return libPromise;
        libPromise = import(LIB_URL).catch(function (e) {
          libPromise = null;
          throw new Error('翻译运行时加载失败：确认 /vendor/transformers/transformers.min.js 可访问。详情：' + H.errText(e));
        });
        return libPromise;
      }

      async function run() {
        if (busy) return;
        if (!file) { say('请先选择一张图片'); return }
        if (file.size > MAX_BYTES) { say('图片超过 20 MB 上限，请先压缩'); return }
        busy = true; runBtn.disabled = true;
        var t0 = Date.now();
        var srcText = '';
        try {
          // 1) OCR
          say('加载 OCR 引擎与语言包…');
          await H.need('vendor/ocr/tesseract.min.js', 'Tesseract');
          if (typeof Tesseract === 'undefined') throw new Error('OCR 引擎没有加载成功：确认 /vendor/ocr/tesseract.min.js 可访问');
          var want = langSel.value;
          var langs = want === 'auto' ? 'chi_sim+eng' : (want === 'zh' ? 'chi_sim' : 'eng');
          var worker = await Tesseract.createWorker(langs, 1, {
            workerPath: new URL(OCR_DIR + 'worker.min.js', location.href).href,
            corePath: new URL(OCR_DIR, location.href).href,
            langPath: new URL(LANG_DIR, location.href).href,
            cachePath: new URL(CACHE_DIR, location.href).href,
            gzip: true,
            logger: function (m) {
              if (!alive()) return;
              if (m.status === 'recognizing text') say('识别中 ' + Math.round((m.progress || 0) * 100) + '%…');
              else if (m.status === 'loading language traineddata') say('加载语言包…');
            }
          });
          say('识别文字中…');
          var rec = await worker.recognize(file);
          srcText = (rec && rec.data && rec.data.text || '').trim();
          try { await worker.terminate() } catch (e) { }
          if (!alive()) return;
          if (!srcText) throw new Error('没有识别到文字：换一张更清晰、文字更大的图片，或手动选择图片语言后重试。');
          srcEl.textContent = srcText;
          // 2) 方向
          var dir = dirSel.value;
          if (dir === 'auto') dir = isCJKText(srcText) ? 'zh-en' : 'en-zh';
          var modelId = dir === 'zh-en' ? MODELS.zh : MODELS.en;
          say('加载翻译模型（' + (dir === 'zh-en' ? '中→英' : '英→中') + '，约 113 MB）…');
          var T = await ensureLib();
          T.env.allowLocalModels = true;
          T.env.allowRemoteModels = false;
          T.env.localModelPath = MODEL_ROOT;
          if (T.env.backends && T.env.backends.onnx && T.env.backends.onnx.wasm) {
            T.env.backends.onnx.wasm.wasmPaths = ONNX_DIR;
            T.env.backends.onnx.wasm.numThreads = 1;
          }
          var pipe = await T.pipeline('translation', modelId, { quantized: true });
          if (!alive()) return;
          // 3) 按行翻译（保留换行；空行跳过）。tesseract 的 chi_sim 常在汉字间插空格，
          //    先去掉「汉字+空格+汉字」里的空格，否则翻译模型会把「天 气」当两个词。
          var lines = srcText.split(/\r?\n/);
          var outLines = [];
          var done = 0;
          var todo = lines.filter(function (x) { return x.trim() }).length;
          for (var i = 0; i < lines.length; i++) {
            var line = lines[i];
            if (!line.trim()) { outLines.push(''); continue }
            line = line.replace(/([\u3400-\u9fff])\s+(?=[\u3400-\u9fff])/g, '$1');
            if (line.length > 400) line = line.slice(0, 400);
            done++;
            say('翻译中 ' + done + ' / ' + todo + ' 行…');
            try {
              var r = await pipe(line, { max_new_tokens: 256 });
              outLines.push((Array.isArray(r) && r[0] && r[0].translation_text) || '');
            } catch (e) {
              outLines.push('[该行翻译失败：' + H.errText(e) + ']');
            }
            if (!alive()) return;
          }
          outEl.textContent = outLines.join('\n').trim();
          say('完成 · OCR + 翻译用时 ' + sec(Date.now() - t0));
        } catch (e) {
          if (alive()) say('✗ ' + H.errText(e));
        } finally {
          busy = false; runBtn.disabled = false;
        }
      }

      runBtn.onclick = run;
      copyBtn.onclick = function () {
        var s = outEl.textContent || '';
        if (!s) { toast('还没有译文'); return }
        if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(s).then(function () { toast('已复制译文') }, function () { toast('复制失败，请手动选中') });
        else toast('复制失败，请手动选中');
      };
    }
  });
})();
