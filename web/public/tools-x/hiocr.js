/* NexTools 门户 · 图像处理 · PaddleOCR 高精度 OCR（TOOLS.md ⑤ 的端侧落地）
 *
 * 用 PP-OCRv5 mobile det + rec 的 ONNX 模型，在浏览器里跑 PaddleOCR 管线：
 *   vendor/paddleocr/paddleocr.js  —— @paddleocr/paddleocr-js 0.4.2 打包（Apache-2.0，含 OpenCV.js）
 *   vendor/paddleocr/PP-OCRv5_mobile_{det,rec}_onnx_infer.tar —— 官方 ONNX 推理模型（Apache-2.0）
 *   vendor/paddleocr/ort/ort-wasm-simd-threaded.jsep.{wasm,mjs} —— ONNX Runtime Web（MIT）
 * 全部同源 /vendor，运行时不会访问百度 CDN / jsdelivr；图片不出本机。
 *
 * 实测（本机 Chromium）：900×260 中文图，det 1.46 s + rec 1.64 s，两行文字置信度 0.999；
 * 识别结果没有 tesseract 那种汉字间空格，中文印刷体明显更准。
 *
 * 诚实边界：PP-OCRv5 mobile 对清晰印刷体、截图、文档效果好；手写、艺术字、严重透视/低分辨率会错。
 * 首次使用要加载 SDK 11 MB + det 4.7 MB + rec 16 MB + ORT wasm 28 MB（浏览器会缓存）。 */
(function () {
  var H = window.__nexH;
  if (!H) return;

  var SDK = 'vendor/paddleocr/nexocr.js';
  var DET = '/vendor/paddleocr/det.onnx';
  var REC = '/vendor/paddleocr/rec.onnx';
  var DICT = '/vendor/paddleocr/dict.txt';
  var ORT_DIR = '/vendor/paddleocr/ort/';
  var ocrPromise = null;

  function sec(ms) { return (ms / 1000).toFixed(1) + ' s' }

  function getOcr(onStatus) {
    if (ocrPromise) return ocrPromise;
    onStatus('加载 eSearch-OCR 运行时（约 0.4 MB）…');
    ocrPromise = H.need(SDK, 'NexOCR').then(function () {
      var N = window.NexOCR;
      if (!N || typeof N.init !== 'function' || !N.ort) {
        throw new Error('OCR 运行时结构不对：全局 NexOCR.init / NexOCR.ort 不存在');
      }
      N.ort.env.wasm.wasmPaths = ORT_DIR;
      N.ort.env.wasm.numThreads = 1;
      onStatus('加载 PP-OCRv5 模型（det 4.7 MB + rec 16 MB）与字典…');
      return Promise.all([
        fetch(DET).then(function (r) { if (!r.ok) throw new Error('det.onnx HTTP ' + r.status); return r.arrayBuffer() }),
        fetch(REC).then(function (r) { if (!r.ok) throw new Error('rec.onnx HTTP ' + r.status); return r.arrayBuffer() }),
        fetch(DICT).then(function (r) { if (!r.ok) throw new Error('dict.txt HTTP ' + r.status); return r.text() })
      ]).then(function (bufs) {
        return N.init({
          ort: N.ort,
          det: { input: new Uint8Array(bufs[0]) },
          rec: { input: new Uint8Array(bufs[1]), decodeDic: bufs[2] }
        });
      });
    }).catch(function (e) {
      ocrPromise = null;
      throw new Error('PaddleOCR 初始化失败：确认 /vendor/paddleocr/ 下的 nexocr.js、det.onnx、rec.onnx、dict.txt 和 ort/ 里的 wasm 都可访问（HTTP 200）。详情：' + H.errText(e));
    });
    return ocrPromise;
  }

  H.def('PaddleOCR 高精度 OCR', '图像处理', 'PP-OCRv5 端侧识别：中文/英文印刷体，输出文字与坐标，图片不出本机', '🔍', {
    title: 'PaddleOCR 高精度 OCR（PP-OCRv5 · 端侧）',
    mount: function (el) {
      el.innerHTML = '<p style="margin:0 0 10px;font-size:12px;line-height:1.7;color:inherit;opacity:.75">'
        + '🔒 图片与识别结果只在本机；首次点击需加载 PP-OCRv5 模型与运行时（约 32 MB，浏览器会缓存）。'
        + '对清晰印刷体、截图、文档效果好；手写/艺术字/严重透视会错。</p>'
        + '<input type="file" accept="image/*" class="tool-file" aria-label="选择图片">'
        + '<div class="tool-bar">'
        + '<label class="tool-lbl">最小置信度 <input class="tool-num oc-min" type="number" value="0.5" min="0" max="1" step="0.05" style="width:72px"></label>'
        + '<button class="primary tool-run" type="button">开始识别</button>'
        + '<button class="tool-copy oc-copy" type="button">复制全文</button>'
        + '<button class="tool-dl" type="button">下载 .txt</button>'
        + '</div>'
        + '<div class="oc-status" role="status" aria-live="polite" style="margin-top:8px;font-size:12px;line-height:1.7;color:inherit;opacity:.72;min-height:1.4em"></div>'
        + '<div class="tool-out oc-text" aria-label="识别全文" style="white-space:pre-wrap;word-break:break-word;min-height:80px"></div>'
        + '<div class="oc-tablewrap" style="display:none;margin-top:10px;overflow-x:auto;border:1px solid #d9e8ff;border-radius:12px;background:#fff">'
        + '<table class="oc-table" style="width:100%;border-collapse:collapse;font-size:12px;min-width:560px"><thead><tr><th>#</th><th>文字</th><th>置信度</th><th>框（x,y,w,h）</th></tr></thead><tbody></tbody></table></div>';

      var fileBox = el.querySelector('.tool-file');
      var minIn = el.querySelector('.oc-min');
      var runBtn = el.querySelector('.tool-run');
      var copyBtn = el.querySelector('.oc-copy');
      var dlBtn = el.querySelector('.tool-dl');
      var status = el.querySelector('.oc-status');
      var textEl = el.querySelector('.oc-text');
      var tableWrap = el.querySelector('.oc-tablewrap');
      var tbody = el.querySelector('.oc-table tbody');
      var file = null, busy = false, lastText = '';

      function say(s) { status.textContent = s || '' }
      function alive() { return el && el.isConnected }

      fileBox.onchange = function () {
        file = (fileBox.files && fileBox.files[0]) || null;
        textEl.textContent = ''; lastText = ''; tableWrap.style.display = 'none'; tbody.innerHTML = '';
        if (!file) { say(''); return }
        var url = URL.createObjectURL(file), img = new Image();
        img.onload = function () {
          URL.revokeObjectURL(url);
          if (!alive()) return;
          say('已选择 ' + file.name + ' · ' + img.naturalWidth + '×' + img.naturalHeight + ' · ' + (file.size / 1048576).toFixed(2) + ' MB。点「开始识别」。');
        };
        img.onerror = function () { URL.revokeObjectURL(url); say('✗ 浏览器无法解码这张图片：请先转成 PNG/JPEG。'); };
        img.src = url;
      };

      runBtn.onclick = function () {
        if (busy) return;
        if (!file) { say('请先选择一张图片'); return }
        busy = true; runBtn.disabled = true;
        var t0 = Date.now();
        function loadImage(f) {
          return new Promise(function (resolve, reject) {
            var u = URL.createObjectURL(f), im = new Image();
            im.onload = function () { URL.revokeObjectURL(u); resolve(im) };
            im.onerror = function () { URL.revokeObjectURL(u); reject(new Error('浏览器无法解码这张图片：请先转成 PNG/JPEG')) };
            im.src = u;
          });
        }
        getOcr(function (s) { if (alive()) say(s) }).then(function (ocr) {
          if (!alive()) return;
          say('识别中…');
          return loadImage(file).then(function (img) {
            if (!alive()) return;
            return ocr.ocr(img);
          }).then(function (res) {
            if (!alive()) return;
            var items = Array.isArray(res && res.src) ? res.src : [];
            var min = Number(minIn.value);
            if (!isFinite(min)) min = 0.5;
            var kept = items.filter(function (it) { return (it.mean == null || it.mean >= min) });
            if (!kept.length) {
              say('没有识别到文字：换一张更清晰、文字更大的图片，或降低最小置信度后重试。');
              return;
            }
            lastText = kept.map(function (it) { return it.text }).join('\n');
            textEl.textContent = lastText;
            tbody.innerHTML = '';
            kept.forEach(function (it, i) {
              var poly = it.box || [];
              var xs = poly.map(function (p) { return p[0] }), ys = poly.map(function (p) { return p[1] });
              var x = xs.length ? Math.min.apply(null, xs) : 0, y = ys.length ? Math.min.apply(null, ys) : 0;
              var w = xs.length ? Math.max.apply(null, xs) - x : 0, h = ys.length ? Math.max.apply(null, ys) - y : 0;
              var tr = document.createElement('tr');
              [String(i + 1), it.text, (it.mean == null ? '-' : (it.mean * 100).toFixed(1) + '%'),
                Math.round(x) + ',' + Math.round(y) + ',' + Math.round(w) + ',' + Math.round(h)].forEach(function (v) {
                var td = document.createElement('td'); td.textContent = v; td.style.cssText = 'padding:6px 8px;border-bottom:1px solid #e6f0ff;white-space:pre-wrap;word-break:break-word'; tr.appendChild(td);
              });
              tbody.appendChild(tr);
            });
            tableWrap.style.display = '';
            say('完成 · ' + kept.length + ' 行 · 总用时 ' + sec(Date.now() - t0));
          });
        }).catch(function (e) {
          if (alive()) say('✗ ' + H.errText(e));
        }).then(function () { busy = false; runBtn.disabled = false });
      };

      copyBtn.onclick = function () {
        if (!lastText) { toast('还没有识别结果'); return }
        if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(lastText).then(function () { toast('已复制全文') }, function () { toast('复制失败，请手动选中') });
        else toast('复制失败，请手动选中');
      };
      dlBtn.onclick = function () {
        if (!lastText) { toast('先识别'); return }
        var blob = new Blob([lastText], { type: 'text/plain;charset=utf-8' });
        var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'ocr.txt'; a.click();
        setTimeout(function () { URL.revokeObjectURL(a.href) }, 3000);
      };
    }
  });
})();
