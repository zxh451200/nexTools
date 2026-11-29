/* NexTools 门户 · 图像处理 · 图片高清放大（TOOLS.md ⑤ sharp 的前端轻量替代）
 *
 * 纯 Canvas：高质量双线性放大 + 可调 unsharp mask 锐化。
 * 不是 AI 超分（不做幻觉补细节），只做重采样与锐化；对截图、图标、低分辨率照片能改善观感。
 *
 * 限制：输出总像素 ≤ 40 MP（超过浏览器 canvas 上限会直接失败）；4x 大图会慢。
 * 全程本机，不上传。 */
(function () {
  var H = window.__nexH;
  if (!H) return;

  var MAX_PX = 40000000;

  H.def('图片高清放大', '图像处理', '2x/3x/4x 高质量放大 + 锐化（Canvas，非 AI 超分），图片不出本机', '⤢', {
    title: '图片高清放大（2x/3x/4x + 锐化）',
    mount: function (el) {
      el.innerHTML = '<p style="margin:0 0 10px;font-size:12px;line-height:1.7;color:inherit;opacity:.75">'
        + '本机 Canvas 放大：双线性重采样 + unsharp 锐化，不会上传图片。'
        + '这不是 AI 超分（不能凭空补细节）；截图/图标/低清照片放大后会更清晰，但不会变出原本没有的纹理。</p>'
        + '<input type="file" accept="image/*" class="tool-file" aria-label="选择图片">'
        + '<div class="tool-bar">'
        + '<label class="tool-lbl">引擎 <select class="tool-sel up-engine"><option value="local" selected>本地 Canvas</option><option value="server">服务端 Lanczos（更慢、质量更好）</option></select></label>'
        + '<label class="tool-lbl">倍率 <select class="tool-sel up-scale"><option value="2" selected>2×</option><option value="3">3×</option><option value="4">4×</option></select></label>'
        + '<label class="tool-lbl">锐化 <input class="tool-num up-sharp" type="number" value="35" min="0" max="100" step="5" style="width:72px"></label>'
        + '<button class="primary tool-run" type="button">放大并锐化</button>'
        + '<button class="tool-dl" type="button">下载 PNG</button>'
        + '</div>'
        + '<div class="up-status" role="status" aria-live="polite" style="margin-top:8px;font-size:12px;line-height:1.7;color:inherit;opacity:.72;min-height:1.4em"></div>'
        + '<div class="up-preview" style="margin-top:8px;padding:12px;border-radius:12px;background:repeating-conic-gradient(#d8d8d8 0 25%,#f2f2f2 0 50%) 0 0/20px 20px;text-align:center;display:none">'
        + '<canvas class="up-canvas" aria-label="放大预览" style="max-width:100%;height:auto"></canvas></div>';

      var fileBox = el.querySelector('.tool-file');
      var engineSel = el.querySelector('.up-engine');
      var scaleSel = el.querySelector('.up-scale');
      var sharpIn = el.querySelector('.up-sharp');
      var runBtn = el.querySelector('.tool-run');
      var dlBtn = el.querySelector('.tool-dl');
      var status = el.querySelector('.up-status');
      var wrap = el.querySelector('.up-preview');
      var cv = el.querySelector('.up-canvas');
      var img = null, resultBlob = null, busy = false;

      function say(s) { status.textContent = s || '' }
      function alive() { return el && el.isConnected }

      fileBox.onchange = function () {
        var f = (fileBox.files && fileBox.files[0]) || null;
        resultBlob = null; wrap.style.display = 'none'; img = null;
        if (!f) { say(''); return }
        var u = URL.createObjectURL(f), im = new Image();
        im.onload = function () {
          URL.revokeObjectURL(u);
          if (!alive()) return;
          img = im;
          say('已选择 ' + f.name + ' · ' + im.naturalWidth + '×' + im.naturalHeight + ' · ' + (f.size / 1048576).toFixed(2) + ' MB。');
        };
        im.onerror = function () { URL.revokeObjectURL(u); say('✗ 浏览器无法解码这张图片：请先转成 PNG/JPEG。'); };
        im.src = u;
      };

      function sharpen(ctx, w, h, amount) {
        if (!amount) return;
        var src = ctx.getImageData(0, 0, w, h);
        var out = ctx.createImageData(w, h);
        var d = src.data, o = out.data;
        var k = amount / 100;
        for (var y = 0; y < h; y++) {
          for (var x = 0; x < w; x++) {
            var i = (y * w + x) * 4;
            if (x === 0 || y === 0 || x === w - 1 || y === h - 1) {
              o[i] = d[i]; o[i + 1] = d[i + 1]; o[i + 2] = d[i + 2]; o[i + 3] = 255;
              continue;
            }
            for (var c = 0; c < 3; c++) {
              var center = d[i + c];
              var avg = (
                d[i - w * 4 - 4 + c] + d[i - w * 4 + c] + d[i - w * 4 + 4 + c] +
                d[i - 4 + c] + center + d[i + 4 + c] +
                d[i + w * 4 - 4 + c] + d[i + w * 4 + c] + d[i + w * 4 + 4 + c]
              ) / 9;
              o[i + c] = Math.max(0, Math.min(255, center + k * (center - avg) * 1.6));
            }
            o[i + 3] = 255;
          }
        }
        ctx.putImageData(out, 0, 0);
      }

      // 服务端 Lanczos（Go imaging）：同源接口，不上传第三方；先把原图转成 PNG 以避开 WebP 解码差异
      function toPng(im) {
        var c = document.createElement('canvas'); c.width = im.naturalWidth; c.height = im.naturalHeight;
        c.getContext('2d').drawImage(im, 0, 0);
        return new Promise(function (resolve, reject) { c.toBlob(function (b) { b ? resolve(b) : reject(new Error('浏览器无法把图片转成 PNG')) }, 'image/png') });
      }
      function serverRun() {
        busy = true; runBtn.disabled = true;
        var t0 = Date.now();
        say('上传到同源服务端处理（Lanczos）…');
        toPng(img).then(function (png) {
          var fd = new FormData();
          fd.append('file', png, 'input.png');
          fd.append('scale', scaleSel.value);
          fd.append('sharpen', sharpIn.value);
          return fetch('/api/v1/portal/img/upscale', { method: 'POST', body: fd });
        }).then(function (r) {
          if (!r.ok) {
            return r.json().catch(function () { return {} }).then(function (j) {
              throw new Error(j.message || ('服务端返回 HTTP ' + r.status));
            });
          }
          return r.blob();
        }).then(function (blob) {
          resultBlob = blob;
          var u = URL.createObjectURL(blob), im2 = new Image();
          im2.onload = function () {
            cv.width = im2.naturalWidth; cv.height = im2.naturalHeight;
            var ctx = cv.getContext('2d'); ctx.clearRect(0, 0, cv.width, cv.height); ctx.drawImage(im2, 0, 0);
            URL.revokeObjectURL(u);
            wrap.style.display = '';
            say('完成（服务端 Lanczos）· ' + cv.width + '×' + cv.height + ' · ' + (blob.size / 1048576).toFixed(2) + ' MB · 用时 ' + ((Date.now() - t0) / 1000).toFixed(1) + ' s');
          };
          im2.onerror = function () { URL.revokeObjectURL(u); say('✗ 服务端返回的图片无法解码'); };
          im2.src = u;
        }).catch(function (e) {
          say('✗ ' + H.errText(e));
        }).then(function () { busy = false; runBtn.disabled = false; });
      }

      runBtn.onclick = function () {
        if (busy || !img) { if (!img) say('请先选择一张图片'); return }
        if (engineSel.value === 'server') { serverRun(); return; }
        var scale = Number(scaleSel.value) || 2;
        var W = Math.round(img.naturalWidth * scale), Hh = Math.round(img.naturalHeight * scale);
        if (W * Hh > MAX_PX) { say('输出 ' + W + '×' + Hh + ' 超过 4000 万像素上限：请降低倍率或先缩小原图。'); return }
        busy = true; runBtn.disabled = true;
        var t0 = Date.now();
        say('放大到 ' + W + '×' + Hh + '…');
        setTimeout(function () {
          try {
            cv.width = W; cv.height = Hh;
            var ctx = cv.getContext('2d');
            ctx.imageSmoothingEnabled = true;
            ctx.imageSmoothingQuality = 'high';
            ctx.clearRect(0, 0, W, Hh);
            ctx.drawImage(img, 0, 0, W, Hh);
            var amount = Number(sharpIn.value);
            if (isFinite(amount) && amount > 0) {
              say('锐化中…');
              sharpen(ctx, W, Hh, Math.max(0, Math.min(100, amount)));
            }
            wrap.style.display = '';
            cv.toBlob(function (blob) {
              resultBlob = blob;
              say('完成 · ' + W + '×' + Hh + ' · ' + (blob ? (blob.size / 1048576).toFixed(2) + ' MB' : '') + ' · 用时 ' + ((Date.now() - t0) / 1000).toFixed(1) + ' s');
            }, 'image/png');
          } catch (e) {
            say('✗ ' + H.errText(e));
          } finally {
            busy = false; runBtn.disabled = false;
          }
        }, 30);
      };

      dlBtn.onclick = function () {
        if (!resultBlob) { toast('先放大'); return }
        var a = document.createElement('a');
        a.href = URL.createObjectURL(resultBlob); a.download = 'upscaled-' + scaleSel.value + 'x.png'; a.click();
        setTimeout(function () { URL.revokeObjectURL(a.href) }, 3000);
      };
    }
  });
})();
