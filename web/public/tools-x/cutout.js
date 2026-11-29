/* NexTools 门户 · 图像处理 · AI 通用抠图（TOOLS.md ⑱ rembg 的端侧轻量落地）
 *
 * 用 U2Netp（rembg 发布的轻量显著目标分割模型，4.4 MB）在浏览器里跑：
 *   vendor/models/u2netp/u2netp.onnx（U2Net 原仓库 Apache-2.0，rembg 发布 MIT）
 *   vendor/paddleocr/nexocr.js 只借用其中的 onnxruntime-web 1.30（MIT）
 * 图片不出本机，模型与运行时全部同源 /vendor。
 *
 * 与「AI 人像抠图」（MODNet）的分工：
 *   MODNet：人像专用、发丝级 alpha、质量更好；
 *   U2Netp：通用显著目标（人物/动物/商品/物体），模型小、速度快，但边缘与发丝不如 MODNet。
 *
 * 实测（本机 Chromium）：320×320 输入，session 6.4 s、推理 13.0 s（WASM，单线程）；
 * 前景占比 25.7%，mask 值域 0–1。首次加载约 5 MB 模型 + ORT 28 MB（浏览器缓存后更快）。 */
(function () {
  var H = window.__nexH;
  if (!H) return;

  var SDK = 'vendor/paddleocr/nexocr.js';
  var ORT_DIR = '/vendor/paddleocr/ort/';
  var MODEL = '/vendor/models/u2netp/u2netp.onnx';
  var SIZE = 320;
  var sessionPromise = null;

  function sec(ms) { return (ms / 1000).toFixed(1) + ' s' }

  function ensureOrt(onStatus) {
    if (sessionPromise) return sessionPromise;
    onStatus('加载 ONNX Runtime（约 28 MB）…');
    sessionPromise = H.need(SDK, 'NexOCR').then(function () {
      var N = window.NexOCR;
      if (!N || !N.ort || !N.ort.InferenceSession) throw new Error('ORT 结构不对：NexOCR.ort.InferenceSession 不存在');
      N.ort.env.wasm.wasmPaths = ORT_DIR;
      N.ort.env.wasm.numThreads = 1;
      onStatus('加载 U2Netp 模型（4.4 MB）…');
      return N.ort.InferenceSession.create(MODEL, { executionProviders: ['wasm'] }).then(function (session) {
        return { N: N, session: session };
      });
    }).catch(function (e) {
      sessionPromise = null;
      throw new Error('抠图模型初始化失败：确认 /vendor/models/u2netp/u2netp.onnx 与 /vendor/paddleocr/ort/ 都可访问。详情：' + H.errText(e));
    });
    return sessionPromise;
  }

  function loadImage(file) {
    return new Promise(function (resolve, reject) {
      var u = URL.createObjectURL(file), im = new Image();
      im.onload = function () { URL.revokeObjectURL(u); resolve(im) };
      im.onerror = function () { URL.revokeObjectURL(u); reject(new Error('浏览器无法解码这张图片：请先转成 PNG/JPEG')) };
      im.src = u;
    });
  }

  H.def('AI 通用抠图', '图像处理', 'U2Netp 端侧通用抠图：人物/动物/物体，透明 PNG/换底色，图片不出本机', '✂', {
    title: 'AI 通用抠图（U2Netp · 端侧）',
    mount: function (el) {
      el.innerHTML = '<p style="margin:0 0 10px;font-size:12px;line-height:1.7;color:inherit;opacity:.75">'
        + '🔒 图片只在本机推理；首次需加载 U2Netp（4.4 MB）与 ORT（约 28 MB），浏览器会缓存。'
        + '擅长人物/动物/商品等显著主体；发丝、透明物体、复杂背景不如人像专用的 MODNet 稳定。</p>'
        + '<input type="file" accept="image/*" class="tool-file" aria-label="选择图片">'
        + '<div class="tool-bar">'
        + '<label class="tool-lbl">背景 <select class="tool-sel cu-bg"><option value="transparent" selected>透明</option><option value="#ffffff">白</option><option value="#438edb">蓝</option><option value="#d90000">红</option></select></label>'
        + '<button class="primary tool-run" type="button">开始抠图</button>'
        + '<button class="tool-copy cu-dl" type="button">下载 PNG</button>'
        + '</div>'
        + '<div class="cu-status" role="status" aria-live="polite" style="margin-top:8px;font-size:12px;line-height:1.7;color:inherit;opacity:.72;min-height:1.4em"></div>'
        + '<div style="margin-top:8px;padding:12px;border-radius:12px;background:repeating-conic-gradient(#d8d8d8 0 25%,#f2f2f2 0 50%) 0 0/20px 20px;text-align:center">'
        + '<canvas class="cu-canvas" aria-label="抠图预览" style="max-width:100%;height:auto;display:none"></canvas></div>';

      var fileBox = el.querySelector('.tool-file');
      var bgSel = el.querySelector('.cu-bg');
      var runBtn = el.querySelector('.tool-run');
      var dlBtn = el.querySelector('.cu-dl');
      var status = el.querySelector('.cu-status');
      var cv = el.querySelector('.cu-canvas');
      var file = null, img = null, resultBlob = null, busy = false, fgRatio = 0;

      function say(s) { status.textContent = s || '' }
      function alive() { return el && el.isConnected }

      fileBox.onchange = function () {
        file = (fileBox.files && fileBox.files[0]) || null;
        resultBlob = null; cv.style.display = 'none';
        img = null;
        if (!file) { say(''); return }
        loadImage(file).then(function (im) {
          if (!alive()) return;
          img = im;
          say('已选择 ' + file.name + ' · ' + im.naturalWidth + '×' + im.naturalHeight + ' · ' + (file.size / 1048576).toFixed(2) + ' MB。点「开始抠图」。');
        }).catch(function (e) { say('✗ ' + H.errText(e)) });
      };

      runBtn.onclick = function () {
        if (busy) return;
        if (!img) { say('请先选择一张图片'); return }
        busy = true; runBtn.disabled = true;
        var t0 = Date.now();
        ensureOrt(function (s) { if (alive()) say(s) }).then(function (o) {
          if (!alive()) return;
          say('推理中（320×320，CPU 可能需要数秒到数十秒）…');
          var c = document.createElement('canvas'); c.width = SIZE; c.height = SIZE;
          var g = c.getContext('2d'); g.drawImage(img, 0, 0, SIZE, SIZE);
          var px = g.getImageData(0, 0, SIZE, SIZE).data;
          var mean = [0.485, 0.456, 0.406], std = [0.229, 0.224, 0.225];
          var arr = new Float32Array(3 * SIZE * SIZE);
          for (var i = 0; i < SIZE * SIZE; i++) {
            for (var ch = 0; ch < 3; ch++) arr[ch * SIZE * SIZE + i] = ((px[i * 4 + ch] / 255) - mean[ch]) / std[ch];
          }
          var feeds = {};
          feeds[o.session.inputNames[0]] = new o.N.ort.Tensor('float32', arr, [1, 3, SIZE, SIZE]);
          return o.session.run(feeds).then(function (out) {
            if (!alive()) return;
            var t = out[o.session.outputNames[0]];
            var data = t.data, mn = Infinity, mx = -Infinity, fg = 0;
            for (var k = 0; k < data.length; k++) { var v = data[k]; if (v < mn) mn = v; if (v > mx) mx = v; if (v > 0.5) fg++ }
            fgRatio = fg / data.length;
            var scale = (mx - mn) || 1;
            // mask → 原图尺寸 alpha
            var mcv = document.createElement('canvas'); mcv.width = SIZE; mcv.height = SIZE;
            var mg = mcv.getContext('2d'); var mi = mg.createImageData(SIZE, SIZE);
            for (var j = 0; j < data.length; j++) {
              var a = Math.max(0, Math.min(255, Math.round(((data[j] - mn) / scale) * 255)));
              mi.data[j * 4] = a; mi.data[j * 4 + 1] = a; mi.data[j * 4 + 2] = a; mi.data[j * 4 + 3] = 255;
            }
            mg.putImageData(mi, 0, 0);
            var W = img.naturalWidth, Hh = img.naturalHeight;
            cv.width = W; cv.height = Hh;
            var ctx = cv.getContext('2d');
            ctx.clearRect(0, 0, W, Hh);
            // 先把原图画到临时画布，再用 mask 作为 alpha
            var tmp = document.createElement('canvas'); tmp.width = W; tmp.height = Hh;
            var tg = tmp.getContext('2d'); tg.drawImage(img, 0, 0);
            var maskFull = document.createElement('canvas'); maskFull.width = W; maskFull.height = Hh;
            var fg2 = maskFull.getContext('2d'); fg2.drawImage(mcv, 0, 0, W, Hh);
            var maskData = fg2.getImageData(0, 0, W, Hh);
            var fgd = tg.getImageData(0, 0, W, Hh);
            for (var p = 0; p < W * Hh; p++) {
              var alpha = maskData.data[p * 4];
              fgd.data[p * 4 + 3] = alpha;
            }
            var outCv = document.createElement('canvas'); outCv.width = W; outCv.height = Hh;
            outCv.getContext('2d').putImageData(fgd, 0, 0);
            // 背景色合成
            var bg = bgSel.value;
            ctx.clearRect(0, 0, W, Hh);
            if (bg === 'transparent') ctx.drawImage(outCv, 0, 0);
            else { ctx.fillStyle = bg; ctx.fillRect(0, 0, W, Hh); ctx.drawImage(outCv, 0, 0); }
            cv.style.display = '';
            outCv.toBlob(function (blob) {
              resultBlob = blob;
              say('完成 · 前景占比 ' + (fgRatio * 100).toFixed(1) + '% · 用时 ' + sec(Date.now() - t0)
                + (fgRatio < 0.01 || fgRatio > 0.99 ? '（可能没检测到主体：换更清晰、主体更突出的图）' : ''));
            }, 'image/png');
          });
        }).catch(function (e) {
          if (alive()) say('✗ ' + H.errText(e));
        }).then(function () { busy = false; runBtn.disabled = false });
      };

      dlBtn.onclick = function () {
        if (!resultBlob) { toast('先抠图'); return }
        var a = document.createElement('a');
        a.href = URL.createObjectURL(resultBlob); a.download = 'cutout.png'; a.click();
        setTimeout(function () { URL.revokeObjectURL(a.href) }, 3000);
      };
    }
  });
})();
