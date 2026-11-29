/* NexTools 门户 · 分组「图像处理」· 证件照尺寸（一寸/二寸/护照等固定毫米尺寸，按 DPI 出精确像素）
 * 全程本地 Canvas：不依赖 rembg / AI 抠图，背景替换只对「纯色背景」做色键近似，换复杂背景请用专业工具。
 * 输出：单张照片（PNG/JPEG）+ 6 寸相纸排版（带裁切线），两者都可直接打印。 */
(function () {
  var H = window.__nexH;
  if (!H) return;

  var SPECS = [
    ['一寸', 25, 35],
    ['小一寸', 22, 32],
    ['二寸', 35, 49],
    ['小二寸', 33, 48],
    ['大一寸', 33, 48],
    ['护照', 33, 48],
    ['签证', 35, 45],
    ['驾照', 22, 32]
  ];

  function px(mm, dpi) { return Math.round(mm / 25.4 * dpi) }
  function mmOf(pxv, dpi) { return (pxv / dpi * 25.4).toFixed(1) }

  H.def('证件照尺寸', '图像处理', '一寸/二寸/护照等固定毫米规格，按 300dpi 出精确像素，可换纯色底并排出 6 寸相纸', '▣', {
    title: '证件照尺寸（毫米规格 · DPI 精确像素）',
    sample: '选择白底或蓝底的正面照，头部居中、肩部完整，效果最好；背景不是纯色时「换底色」不会精准。',
    mount: function (el) {
      el.innerHTML = '<input type="file" accept="image/*" class="tool-file" aria-label="选择照片">'
        + '<div class="tool-bar">'
        + '<label class="tool-lbl">规格 <select class="tool-sel" id="idSpec">' + SPECS.map(function (s) { return '<option value="' + s[0] + '">' + s[0] + '（' + s[1] + '×' + s[2] + ' mm）</option>' }).join('') + '</select></label>'
        + '<label class="tool-lbl">分辨率 <select class="tool-sel" id="idDpi"><option value="300" selected>300 dpi（打印）</option><option value="150">150 dpi</option><option value="72">72 dpi（屏幕）</option></select></label>'
        + '<label class="tool-lbl">缩放 <input class="tool-num" id="idZoom" type="number" value="100" min="50" max="300" style="width:70px"> %</label>'
        + '<label class="tool-lbl">垂直偏移 <input class="tool-num" id="idOffY" type="number" value="0" min="-50" max="50" style="width:70px"> %</label>'
        + '</div>'
        + '<div class="tool-bar">'
        + '<label class="tool-lbl"><input type="checkbox" id="idBgOn"> 换纯色底</label>'
        + '<label class="tool-lbl">底色 <select class="tool-sel" id="idBgColor"><option value="#ffffff">白</option><option value="#438edb">蓝</option><option value="#d90000">红</option><option value="#dcdcdc">灰</option></select></label>'
        + '<label class="tool-lbl">容差 <input class="tool-num" id="idTol" type="number" value="38" min="0" max="120" style="width:64px"></label>'
        + '<label class="tool-lbl">格式 <select class="tool-sel" id="idFmt"><option value="image/jpeg" selected>JPEG</option><option value="image/png">PNG</option></select></label>'
        + '</div>'
        + '<div class="tool-bar"><button class="primary tool-run" id="idRun">生成照片</button><button class="tool-copy" id="idDl">下载单张</button><button class="tool-copy" id="idSheet">下载 6 寸排版</button></div>'
        + '<div class="tool-out" style="background:#fff;text-align:center"><canvas id="idCanvas" style="max-width:100%;height:auto"></canvas></div>'
        + '<pre class="tool-out" id="idOut"></pre>';

      var $f = el.querySelector('.tool-file');
      var $spec = el.querySelector('#idSpec'), $dpi = el.querySelector('#idDpi'), $zoom = el.querySelector('#idZoom'), $offY = el.querySelector('#idOffY');
      var $bgOn = el.querySelector('#idBgOn'), $bgColor = el.querySelector('#idBgColor'), $tol = el.querySelector('#idTol'), $fmt = el.querySelector('#idFmt');
      var $run = el.querySelector('#idRun'), $dl = el.querySelector('#idDl'), $sheet = el.querySelector('#idSheet');
      var cv = el.querySelector('#idCanvas'), $out = el.querySelector('#idOut');

      var say = function (s) { $out.textContent = s };
      var img = null, singleBlob = null, sheetBlob = null, lastSpec = null;

      $f.onchange = function (e) {
        var file = e.target.files[0];
        if (!file) return;
        singleBlob = null; sheetBlob = null;
        var url = URL.createObjectURL(file);
        img = new Image();
        img.onload = function () {
          lastSpec = null;
          say( '已载入 ' + img.naturalWidth + '×' + img.naturalHeight + '（' + (file.size / 1024).toFixed(0) + ' KB）。点「生成照片」按所选规格裁剪。');
          URL.revokeObjectURL(url);
        };
        img.onerror = function () {
          img = null;
          say( '✗ 无法读取这张图：浏览器可能不支持该格式。下一步：先转成 JPEG/PNG 再试。');
          URL.revokeObjectURL(url);
        };
        img.src = url;
      };

      function spec() {
        var name = $spec.value;
        for (var i = 0; i < SPECS.length; i++) if (SPECS[i][0] === name) return SPECS[i];
        return SPECS[0];
      }

      // 目标画布：严格按 mm×dpi 计算像素，再 cover 裁剪（可缩放/垂直偏移），可选色键换底
      function render(target) {
        var sp = spec(), dpi = Number($dpi.value);
        var w = px(sp[1], dpi), h = px(sp[2], dpi);
        target.width = w; target.height = h;
        var ctx = target.getContext('2d');
        ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, w, h);
        var zoom = Math.max(0.5, Math.min(3, Number($zoom.value) / 100 || 1));
        var scale = Math.max(w / img.naturalWidth, h / img.naturalHeight) * zoom;
        var dw = img.naturalWidth * scale, dh = img.naturalHeight * scale;
        var dx = (w - dw) / 2;
        var dy = (h - dh) / 2 + (Number($offY.value) || 0) / 100 * h;
        ctx.drawImage(img, dx, dy, dw, dh);

        var replaced = 0, total = 0;
        if ($bgOn.checked) {
          // 色键：取四角中位色作为「背景色」，把距离在容差内的像素换成目标色。
          // 这是纯色背景证件照的常用做法，不是人像分割——复杂背景/相近肤色会被误换，报告里如实给出替换比例。
          var sample = ctx.getImageData(0, 0, Math.max(1, Math.min(8, w)), Math.max(1, Math.min(8, h))).data;
          var sr = 0, sg = 0, sb = 0, n = 0;
          for (var i = 0; i < sample.length; i += 4) { sr += sample[i]; sg += sample[i + 1]; sb += sample[i + 2]; n++ }
          sr = Math.round(sr / n); sg = Math.round(sg / n); sb = Math.round(sb / n);
          var hex = $bgColor.value;
          var tr = parseInt(hex.slice(1, 3), 16), tg = parseInt(hex.slice(3, 5), 16), tb = parseInt(hex.slice(5, 7), 16);
          var tol = Math.max(0, Math.min(120, Number($tol.value) || 0));
          var lim = tol * tol;
          var data = ctx.getImageData(0, 0, w, h);
          var d = data.data;
          for (var p = 0; p < d.length; p += 4) {
            total++;
            var dr = d[p] - sr, dg = d[p + 1] - sg, db = d[p + 2] - sb;
            if (dr * dr + dg * dg + db * db <= lim) {
              d[p] = tr; d[p + 1] = tg; d[p + 2] = tb;
              replaced++;
            }
          }
          ctx.putImageData(data, 0, 0);
        }
        return { w: w, h: h, dpi: dpi, sp: sp, replaced: replaced, total: total, zoom: zoom };
      }

      function toBlob(target, mime) {
        return new Promise(function (res, rej) {
          target.toBlob(function (b) { b ? res(b) : rej(new Error('浏览器未能编码出文件（图过大或格式不支持）')) }, mime, mime === 'image/jpeg' ? 0.92 : undefined);
        });
      }

      $run.onclick = function () {
        if (!img) { say( '✗ 先选择一张照片'); return }
        singleBlob = null; sheetBlob = null;
        var info = render(cv);
        lastSpec = info;
        toBlob(cv, $fmt.value).then(function (b) {
          singleBlob = b;
          var pct = info.total ? (info.replaced / info.total * 100).toFixed(1) : '0.0';
          say( [
            '规格    : ' + info.sp[0] + '（' + info.sp[1] + '×' + info.sp[2] + ' mm）',
            '像素    : ' + info.w + '×' + info.h + ' px @ ' + info.dpi + ' dpi（按 mm÷25.4×dpi 精确取整）',
            '裁剪    : cover 居中 + 缩放 ' + Math.round(info.zoom * 100) + '% + 垂直偏移 ' + $offY.value + '%',
            '底色    : ' + ($bgOn.checked ? '已把 ' + pct + '% 的像素换成 ' + $bgColor.value + '（色键近似，复杂背景会误换）' : '未换底'),
            '文件    : ' + (b.size / 1024).toFixed(1) + ' KB（' + ($fmt.value === 'image/png' ? 'PNG' : 'JPEG 质量 0.92') + '）',
            '',
            '下一步：点「下载单张」保存；要一次打印多张，点「下载 6 寸排版」（152×102 mm 相纸，自动排列并画裁切线）。'
          ].join('\n'));
        }).catch(function (e) { say( '✗ ' + H.errText(e)) });
      };

      // 6 寸相纸排版：152×102 mm，按当前规格自动算行列，画 0.2mm 灰色裁切线
      $sheet.onclick = function () {
        if (!img) { say( '✗ 先选择一张照片'); return }
        if (!lastSpec) { say( '✗ 先点「生成照片」确定规格，再排相纸'); return }
        var dpi = lastSpec.dpi;
        var SW = px(152, dpi), SH = px(102, dpi);
        var pw = lastSpec.w, ph = lastSpec.h;
        var gap = px(2, dpi), margin = px(4, dpi);
        var cols = Math.floor((SW - margin * 2 + gap) / (pw + gap));
        var rows = Math.floor((SH - margin * 2 + gap) / (ph + gap));
        if (cols < 1 || rows < 1) { say( '✗ 6 寸相纸（152×102 mm）放不下 ' + lastSpec.sp[0] + '：照片 ' + lastSpec.sp[1] + '×' + lastSpec.sp[2] + ' mm 比可用版面大'); return }
        var sheet = document.createElement('canvas');
        sheet.width = SW; sheet.height = SH;
        var c = sheet.getContext('2d');
        c.fillStyle = '#ffffff'; c.fillRect(0, 0, SW, SH);
        var used = 0;
        for (var r = 0; r < rows; r++) {
          for (var col = 0; col < cols; col++) {
            var x = margin + col * (pw + gap), y = margin + r * (ph + gap);
            c.drawImage(cv, x, y);
            c.strokeStyle = '#c9d3df'; c.lineWidth = Math.max(1, Math.round(dpi / 300));
            c.strokeRect(x + 0.5, y + 0.5, pw - 1, ph - 1);
            used++;
          }
        }
        toBlob(sheet, 'image/png').then(function (b) {
          sheetBlob = b;
          say( '6 寸相纸排版：' + lastSpec.sp[0] + ' × ' + used + ' 张（' + cols + ' 列 × ' + rows + ' 行）· '
            + SW + '×' + SH + ' px @ ' + dpi + ' dpi · ' + (b.size / 1024).toFixed(1) + ' KB'
            + '\n打印时选「6 寸 / 4×6 相纸，实际大小 100%，不要缩放」，沿灰线裁开即可。');
          save(b, 'id-photo-sheet-6inch.png');
        }).catch(function (e) { say( '✗ ' + H.errText(e)) });
      };

      function save(blob, name) {
        var a = document.createElement('a');
        a.href = URL.createObjectURL(blob); a.download = name; a.click();
        setTimeout(function () { URL.revokeObjectURL(a.href) }, 3000);
      }
      $dl.onclick = function () {
        if (!singleBlob) { say( '✗ 还没有可下载的照片：先点「生成照片」'); return }
        var ext = $fmt.value === 'image/png' ? 'png' : 'jpg';
        save(singleBlob, 'id-photo-' + lastSpec.sp[0] + '-' + lastSpec.w + 'x' + lastSpec.h + '.' + ext);
      };
    }
  });
})();
