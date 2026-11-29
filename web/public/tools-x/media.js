/* NexTools 门户 · 分组「图片与媒体 + SEO 与营销 + 学习可视化」（TOOLS.md ⑤⑧⑬㉙ 未覆盖部分）
 * 全部本地计算：canvas + 已同步加载的 pdf-lib / jszip / exifr + 原生 Intl.Segmenter，无外链无 fetch。 */
(function () {
  var H = window.__nexH;
  if (!H) return;

  var KB = 1024;
  function fmtSize(n) {
    if (!(n >= 0)) return '未知';
    if (n < KB) return n + ' B';
    if (n < KB * KB) return (n / KB).toFixed(1) + ' KB';
    return (n / KB / KB).toFixed(2) + ' MB';
  }
  function pick(el, what) {
    var box = el.querySelector('.tool-file'), f = box && box.files[0];
    if (!f) throw new Error('请先选择' + (what || '文件'));
    return f;
  }
  function picks(el, what) {
    var box = el.querySelector('.tool-files'), a = box ? Array.prototype.slice.call(box.files || []) : [];
    if (!a.length) throw new Error('请先选择' + (what || '文件'));
    return a;
  }
  function nums(el) { return Array.prototype.slice.call(el.querySelectorAll('.tool-num')) }
  function sels(el) { return Array.prototype.slice.call(el.querySelectorAll('.tool-sel')) }
  function numAt(el, i, dflt, lo, hi, name) {
    var box = nums(el), v = box[i] ? Number(box[i].value) : NaN;
    if (!isFinite(v)) throw new Error((name || '数值') + '请填写数字');
    if (lo != null && v < lo) throw new Error((name || '数值') + '不能小于 ' + lo);
    if (hi != null && v > hi) throw new Error((name || '数值') + '不能大于 ' + hi);
    return Math.round(v);
  }
  function ctx2d(cv) {
    var c = cv.getContext && cv.getContext('2d');
    if (!c) throw new Error('当前环境不支持 Canvas');
    return c;
  }
  function blobFrom(cv, type, q) {
    if (!cv.toBlob) throw new Error('当前浏览器不支持 canvas.toBlob，无法导出图片');
    return new Promise(function (res, rej) {
      cv.toBlob(function (b) {
        if (!b) rej(new Error('画布导出失败（图片过大或内存不足，请减小尺寸）'));
        else res(b);
      }, type, q);
    });
  }
  function loadImage(f) {
    if (!/^image\//.test(f.type || '') && !/\.(png|jpe?g|gif|webp|bmp|avif|svg)$/i.test(f.name || '')) {
      return Promise.reject(new Error('不是图片文件：' + (f.name || '未命名')));
    }
    return new Promise(function (res, rej) {
      var u = URL.createObjectURL(f), im = new Image();
      im.onload = function () { URL.revokeObjectURL(u); res(im) };
      im.onerror = function () { URL.revokeObjectURL(u); rej(new Error('无法解码图片：' + (f.name || '未命名') + '（格式不受浏览器支持或已损坏）')) };
      im.src = u;
    });
  }
  function pdfLib() {
    if (!window.PDFLib) throw new Error('PDF 生成库未加载（vendor/pdf-lib.min.js 缺失）');
    return window.PDFLib;
  }
  function A4() { return [595.28, 841.89] }
  function saveAs(url, name) {
    var a = document.createElement('a'); a.href = url; a.download = name; a.click();
    setTimeout(function () { URL.revokeObjectURL(url) }, 3000);
  }
  function safeName(s, dflt) {
    var base = String(s || '').replace(/\.[^.]*$/, '').replace(/[^\w一-鿿-]+/g, '_').replace(/^_+|_+$/g, '');
    return (base || dflt || 'nextools').slice(0, 40);
  }

  H.def('图片拼图', '图像处理', '多张图片横向、纵向或网格拼接为一张 PNG', '▦', {
    title: '图片拼图（Canvas · 本地拼接 · PNG 下载）',
    sample: '选择 2 张以上本地图片',
    mount: function (el) {
      el.innerHTML = '<input type="file" accept="image/*" multiple class="tool-files" aria-label="图片文件">'
        + '<div class="tool-bar"><label class="tool-lbl">方式 <select class="tool-sel"><option value="row">横向并排</option><option value="col">纵向堆叠</option><option value="grid">网格</option></select></label>'
        + '<label class="tool-lbl">网格每行 <input class="tool-num" type="number" value="3" min="1" max="10" style="width:70px"> 列</label>'
        + '<label class="tool-lbl">间距 <input class="tool-num" type="number" value="12" min="0" max="200" style="width:70px"> px</label>'
        + '<label class="tool-lbl">单元 <input class="tool-num" type="number" value="420" min="40" max="1200" style="width:80px"> px</label>'
        + '<label class="tool-lbl">背景 <input class="tool-color" type="color" value="#ffffff" aria-label="背景色"></label>'
        + '<button class="primary tool-run">拼接</button><button class="tool-copy">复制信息</button><button class="tool-dl">下载 PNG</button></div>'
        + '<div class="tool-out" style="background:#fff;text-align:center"><canvas style="max-width:100%;height:auto"></canvas></div>'
        + '<pre class="tool-out"></pre>';
      var outBlob = null;
      var cv = el.querySelector('canvas');
      H.bind(el, function () {
        var files = picks(el, '图片');
        if (files.length < 2) throw new Error('至少选择 2 张图片才能拼接');
        if (files.length > 40) throw new Error('一次最多 40 张，避免画布超出浏览器上限');
        var mode = sels(el)[0].value, perRow = numAt(el, 0, 3, 1, 10, '每行列数');
        var gap = numAt(el, 1, 12, 0, 200, '间距'), unit = numAt(el, 2, 420, 40, 1200, '单元边长');
        var bg = (el.querySelector('.tool-color') || {}).value || '#ffffff';
        return Promise.all(files.map(loadImage)).then(function (imgs) {
          var n = imgs.length, cols, rows;
          if (mode === 'row') { cols = n; rows = 1 }
          else if (mode === 'col') { cols = 1; rows = n }
          else { cols = Math.min(perRow, n); rows = Math.ceil(n / cols) }
          var W = cols * unit + (cols + 1) * gap, Hh = rows * unit + (rows + 1) * gap;
          if (W * Hh > 33554432) throw new Error('画布 ' + W + '×' + Hh + ' 超过约 3300 万像素上限，请减小单元尺寸或张数');
          cv.width = W; cv.height = Hh;
          var ctx = ctx2d(cv);
          ctx.fillStyle = bg; ctx.fillRect(0, 0, W, Hh);
          var lines = [], area = unit * unit;
          imgs.forEach(function (im, i) {
            var ci = i % cols, ri = Math.floor(i / cols);
            var x0 = gap + ci * (unit + gap), y0 = gap + ri * (unit + gap);
            var sc = Math.min(unit / im.naturalWidth, unit / im.naturalHeight, 1);
            var w = Math.max(1, Math.round(im.naturalWidth * sc)), h = Math.max(1, Math.round(im.naturalHeight * sc));
            ctx.drawImage(im, x0 + Math.round((unit - w) / 2), y0 + Math.round((unit - h) / 2), w, h);
            lines.push((i + 1) + '. ' + (files[i].name || '未命名') + '  ' + im.naturalWidth + '×' + im.naturalHeight
              + ' → ' + w + '×' + h + ' 放在 (' + x0 + ',' + y0 + ')');
          });
          outBlob = null;
          return blobFrom(cv, 'image/png').then(function (b) {
            outBlob = b;
            H.set(el, ['布局 ' + (mode === 'row' ? '横向并排' : mode === 'col' ? '纵向堆叠' : '网格') + '：' + cols + ' 列 × ' + rows + ' 行，单元 ' + unit + ' px，间距 ' + gap + ' px',
              '画布    : ' + W + ' × ' + Hh + ' px（' + fmtSize(b.size) + '）', '', '—— 各图 ——'].concat(lines).join('\n')
              + '\n\n说明：等比缩放放入等大单元并居中，不放大小于单元的图（避免变糊）；透明背景会按所选背景色填充；'
              + 'PNG 无损但体积比 JPEG 大，输出已丢弃原图 EXIF。');
          });
        });
      });
      H.bindCopy(el);
      H.download(el, 'puzzle.png', function () {
        if (!outBlob) throw new Error('先点击「拼接」生成图片');
        return outBlob;
      });
    }
  });

  H.def('图片切图', '图像处理', '把一张图等分为 M×N 小块，可逐张下载或打包 zip', '⊞', {
    title: '图片切图（Canvas · 等分切块 · JSZip 本地打包）',
    sample: '选择一张本地图片',
    mount: function (el) {
      el.innerHTML = '<input type="file" accept="image/*" class="tool-file" aria-label="输入图片">'
        + '<div class="tool-bar"><label class="tool-lbl">列数 <input class="tool-num" type="number" value="3" min="1" max="12" style="width:70px"></label>'
        + '<label class="tool-lbl">行数 <input class="tool-num" type="number" value="3" min="1" max="12" style="width:70px"></label>'
        + '<label class="tool-lbl">格式 <select class="tool-sel"><option value="image/png">PNG</option><option value="image/jpeg">JPEG</option></select></label>'
        + '<button class="primary tool-run">切图</button><button class="tool-copy">复制清单</button><button class="tool-dl">下载 zip</button></div>'
        + '<div class="tool-out" style="background:#fff"><canvas style="max-width:100%;height:auto;display:block;margin:0 auto"></canvas>'
        + '<div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:10px;justify-content:center"></div></div>'
        + '<pre class="tool-out"></pre>';
      var tiles = [], zipBlob = null, urls = [];
      var cv = el.querySelector('canvas'), strip = el.querySelectorAll('.tool-out')[0].lastElementChild;
      H.bind(el, function () {
        var f = pick(el, '图片');
        var cols = numAt(el, 0, 3, 1, 12, '列数'), rows = numAt(el, 1, 3, 1, 12, '行数');
        var mime = sels(el)[0].value, ext = mime === 'image/png' ? 'png' : 'jpg';
        return loadImage(f).then(function (im) {
          var W = im.naturalWidth, Hh = im.naturalHeight;
          if (cols * rows > 144) throw new Error('切块总数超过 144，请减少行列数');
          cv.width = W; cv.height = Hh;
          var ctx = ctx2d(cv); ctx.clearRect(0, 0, W, Hh); ctx.drawImage(im, 0, 0);
          urls.forEach(function (u) { URL.revokeObjectURL(u) }); urls = []; tiles = []; zipBlob = null;
          var cw = Math.floor(W / cols), ch = Math.floor(Hh / rows);
          var jobs = [];
          for (var r = 0; r < rows; r++) for (var c = 0; c < cols; c++) {
            (function (r, c) {
              var x = c * cw, y = r * ch;
              var w = (c === cols - 1 ? W - x : cw), h = (r === rows - 1 ? Hh - y : ch);
              if (w <= 0 || h <= 0) return;
              var t = document.createElement('canvas'); t.width = w; t.height = h;
              var tc = ctx2d(t);
              if (mime === 'image/jpeg') { tc.fillStyle = '#fff'; tc.fillRect(0, 0, w, h) }
              tc.drawImage(cv, x, y, w, h, 0, 0, w, h);
              jobs.push(blobFrom(t, mime, mime === 'image/jpeg' ? 0.92 : undefined).then(function (b) {
                tiles.push({ row: r, col: c, blob: b, w: w, h: h, name: safeName(f.name, 'image') + '_r' + (r + 1) + 'c' + (c + 1) + '.' + ext });
              }));
            })(r, c);
          }
          return Promise.all(jobs).then(function () {
            tiles.sort(function (a, b) { return a.row - b.row || a.col - b.col });
            strip.innerHTML = '';
            tiles.forEach(function (t) {
              var u = URL.createObjectURL(t.blob); urls.push(u);
              var img = document.createElement('img');
              img.src = u; img.alt = t.name; img.title = t.name + '，点击单独下载';
              img.style.cssText = 'width:72px;height:72px;object-fit:cover;border:1px solid #d9e8ff;border-radius:8px;cursor:pointer;background:#f8fcff';
              img.onclick = function () { saveAs(u, t.name) };
              strip.appendChild(img);
            });
            var total = tiles.reduce(function (a, t) { return a + t.blob.size }, 0);
            H.set(el, '原图 ' + W + '×' + Hh + ' → 基础块 ' + cw + '×' + ch + '（右边与下边的块吸收余数，避免裁掉像素）\n'
              + '共 ' + tiles.length + ' 块 · 合计 ' + fmtSize(total) + '（原文件 ' + fmtSize(f.size) + '）\n\n'
              + tiles.map(function (t) { return t.name + '  ' + t.w + '×' + t.h + '  ' + fmtSize(t.blob.size) }).join('\n')
              + '\n\n单张下载：点上方缩略图；全部打包：点「下载 zip」。\n说明：切块数超过原图像素时会得到极小块；JPEG 逐块重编码，总体积可能大于原图。');
            if (window.JSZip) {
              var zip = new window.JSZip();
              tiles.forEach(function (t) { zip.file(t.name, t.blob) });
              return zip.generateAsync({ type: 'blob' }).then(function (b) { zipBlob = b });
            }
          });
        });
      });
      H.bindCopy(el);
      H.download(el, 'slices.zip', function () {
        if (!tiles.length) throw new Error('先点击「切图」生成小块');
        if (!zipBlob) throw new Error('ZIP 打包库未加载（vendor/jszip.min.js 缺失），请改用单张下载');
        return zipBlob;
      });
    }
  });

  H.def('EXIF 清除', '图像处理', '重绘图片以去掉 EXIF、GPS 与相机信息，保护隐私', '⛬', {
    title: '图片 EXIF 清除（Canvas 重绘 · 本地不留原图）',
    sample: '选择一张含位置信息的照片',
    mount: function (el) {
      el.innerHTML = '<input type="file" accept="image/*" class="tool-file" aria-label="输入图片">'
        + '<div class="tool-bar"><label class="tool-lbl">输出 <select class="tool-sel"><option value="auto">跟随原格式</option><option value="image/jpeg">强制 JPEG</option><option value="image/png">强制 PNG</option></select></label>'
        + '<label class="tool-lbl">JPEG 质量 <input class="tool-num" type="number" value="92" min="40" max="100" style="width:80px"></label>'
        + '<button class="primary tool-run">清除元数据</button><button class="tool-copy">复制报告</button><button class="tool-dl">下载干净图</button></div>'
        + '<div class="tool-out" style="background:#fff;text-align:center"><canvas style="max-width:100%;height:auto"></canvas></div>'
        + '<pre class="tool-out"></pre>';
      var outBlob = null, outName = 'clean.jpg';
      var cv = el.querySelector('canvas');
      H.bind(el, function () {
        var f = pick(el, '图片');
        var mode = sels(el)[0].value, q = numAt(el, 0, 92, 40, 100, '质量');
        outBlob = null;
        var metaP = (window.exifr && /^(image\/jpeg|image\/tiff)/.test(f.type || ''))
          ? f.arrayBuffer().then(function (b) { return exifr.parse(b) }).catch(function () { return null })
          : Promise.resolve(null);
        return metaP.then(function (meta) {
          var keys = meta ? Object.keys(meta).filter(function (k) { return meta[k] != null && meta[k] !== '' }) : [];
          return loadImage(f).then(function (im) {
            var png = mode === 'image/png' || (mode === 'auto' && f.type === 'image/png');
            cv.width = im.naturalWidth; cv.height = im.naturalHeight;
            var ctx = ctx2d(cv);
            if (!png) { ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, cv.width, cv.height) }
            ctx.drawImage(im, 0, 0);
            return blobFrom(cv, png ? 'image/png' : 'image/jpeg', png ? undefined : q / 100).then(function (b) {
              outBlob = b;
              outName = safeName(f.name, 'image') + (png ? '-clean.png' : '-clean.jpg');
              H.download(el, outName, function () { return outBlob });
              var L = ['文件    : ' + (f.name || '未命名') + '  ' + f.type + '  ' + fmtSize(f.size),
                '尺寸    : ' + cv.width + ' × ' + cv.height + ' px',
                '输出    : ' + (png ? 'PNG（保留透明）' : 'JPEG 质量 ' + q) + '  ' + fmtSize(b.size) + '（' + (f.size ? (b.size / f.size * 100).toFixed(1) + '% 原体积' : '未知') + '）',
                '', '—— 已随原字节丢弃的字段 ——'];
              if (!keys.length) L.push('（未读到 EXIF；exifr 只解析 JPEG/TIFF 的 EXIF 段，PNG 的 tEXt/iTXt 与 XMP 不在列内）');
              else {
                L.push('共 ' + keys.length + ' 项：' + keys.join('、'));
                var sens = keys.filter(function (k) { return /gps|latitude|longitude|altitude|imgDescription|artist|copyright|ownerName|serialNumber|make$|model$/i.test(k) });
                if (sens.length) L.push('其中可能涉及隐私：' + sens.join('、'));
              }
              L.push('', '隐私说明：位置、拍摄时间、设备型号、序列号、作者与版权注释都写在文件字节里，转发即泄露。本工具把像素重绘到画布再编码，'
                + '输出文件不含任何元数据段。');
              L.push('能力边界：重绘必然损失原始字节 —— JPEG 会二次压缩（细节轻微下降）、无损 PNG 转 JPEG 会变有损、'
                + 'ICC 色彩配置、缩略图、连拍偏移与厂商自定义段一并丢失；如需保留颜色配置请另行存档。');
              H.set(el, L.join('\n'));
            });
          });
        });
      });
      H.bindCopy(el);
      H.download(el, 'clean-image.jpg', function () {
        if (!outBlob) throw new Error('先点击「清除元数据」生成文件');
        return outBlob;
      });
    }
  });

  H.def('首字母头像', '设计工具', '用姓名生成等尺寸 PNG 头像，可自动配色', '◍', {
    title: '首字母头像生成器（Canvas · 本地出图）',
    sample: '张三丰 Alice Chen',
    mount: function (el) {
      el.innerHTML = '<input class="tool-in" placeholder="输入姓名，如 张三丰 或 Alice Chen" aria-label="姓名">'
        + '<div class="tool-bar"><label class="tool-lbl">取字 <select class="tool-sel"><option value="auto">智能（中文名 1 字 / 英文首字母 2 个）</option><option value="1">取 1 字</option><option value="2">取 2 字</option><option value="3">取 3 字</option></select></label>'
        + '<label class="tool-lbl">形状 <select class="tool-sel"><option value="circle">圆形</option><option value="round">圆角方形</option></select></label>'
        + '<label class="tool-lbl">配色 <select class="tool-sel"><option value="auto">按文字自动</option><option value="custom">自选</option></select></label>'
        + '<label class="tool-lbl">格式 <select class="tool-sel"><option value="image/png">PNG</option><option value="image/jpeg">JPEG</option></select></label>'
        + '<label class="tool-lbl">边长 <input class="tool-num" type="number" value="256" min="64" max="1024" style="width:80px"> px</label>'
        + '<label class="tool-lbl">底色 <input class="tool-color" type="color" value="#168cff" aria-label="底色"></label>'
        + '<label class="tool-lbl">字色 <input class="tool-color" type="color" value="#ffffff" aria-label="字色"></label>'
        + '<button class="primary tool-run">生成头像</button><button class="tool-copy">复制 DataURL</button><button class="tool-dl">下载 PNG</button></div>'
        + '<div class="tool-out" style="background:#fff;text-align:center"><canvas style="max-width:180px;height:auto"></canvas></div>'
        + '<pre class="tool-out"></pre>';
      var outBlob = null, dataUrl = '';
      var cv = el.querySelector('canvas');
      function initials(text, mode) {
        var s = String(text || '').trim().replace(/[“”"'`]/g, '');
        if (!s) throw new Error('请先输入姓名或文字');
        if (mode !== 'auto') {
          var got = s.replace(/\s+/g, '').slice(0, Number(mode));
          if (!got) throw new Error('取不到字符');
          return got;
        }
        var cjk = s.match(/[一-鿿]/g), lat = s.match(/[A-Za-zÀ-ÿ]+/g);
        var first = /^[\u4e00-\u9fa5]/.test(s);
        var got2 = first ? (cjk || []).slice(0, 1).join('') : (lat || []).map(function (w) { return w.charAt(0).toUpperCase() }).join('').slice(0, 2);
        if (!got2) got2 = (cjk || [])[0] || (lat || [])[0] || '';
        if (!got2) throw new Error('只找到符号，取不到可显示的字符');
        return got2;
      }
      function autoColor(text) {
        var h = 0;
        for (var i = 0; i < text.length; i++) h = (h * 31 + text.charCodeAt(i)) % 360;
        return ['hsl(' + h + ',62%,42%)', 'hsl(' + ((h + 40) % 360) + ',65%,58%)'];
      }
      H.bind(el, function () {
        var sel = sels(el), mode = sel[0].value, shape = sel[1].value, pal = sel[2].value, mime = sel[3].value;
        var size = numAt(el, 0, 256, 64, 1024, '边长');
        var text = el.querySelector('.tool-in').value;
        var chars = initials(text, mode);
        cv.width = size; cv.height = size;
        var ctx = ctx2d(cv);
        ctx.clearRect(0, 0, size, size);
        var c0 = pal === 'auto' ? autoColor(chars)[0] : (el.querySelectorAll('.tool-color')[0].value || '#168cff');
        var c1 = pal === 'auto' ? autoColor(chars)[1] : c0;
        var fg = pal === 'auto' ? '#ffffff' : (el.querySelectorAll('.tool-color')[1].value || '#ffffff');
        var g = ctx.createLinearGradient ? ctx.createLinearGradient(0, 0, size, size) : null;
        ctx.fillStyle = g ? g : c0;
        if (g) { g.addColorStop(0, c0); g.addColorStop(1, c1) }
        var r = size * 0.18;
        ctx.beginPath();
        if (shape === 'circle') ctx.arc(size / 2, size / 2, size / 2, 0, Math.PI * 2);
        else if (ctx.roundRect) ctx.roundRect(0, 0, size, size, r);
        else { ctx.rect(0, 0, size, size) }
        ctx.fill();
        var fs = Math.round(size / Math.max(1, chars.length) * (chars.length > 2 ? 0.62 : 0.68));
        ctx.font = '700 ' + fs + 'px system-ui,-apple-system,"PingFang SC","Microsoft YaHei",sans-serif';
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillStyle = fg;
        ctx.fillText(chars, size / 2, size / 2 + Math.round(fs * 0.04));
        outBlob = null; dataUrl = '';
        return blobFrom(cv, mime, mime === 'image/jpeg' ? 0.92 : undefined).then(function (b) {
          outBlob = b;
          dataUrl = cv.toDataURL(mime, mime === 'image/jpeg' ? 0.92 : undefined);
          H.set(el, ['显示文字: ' + chars + '（从 ' + H.bytes(text).length + ' 字节输入中取得）',
            '画布    : ' + size + ' × ' + size + ' px，' + (shape === 'circle' ? '圆形' : '圆角方形'),
            '配色    : 底 ' + c0 + (c1 !== c0 ? ' → 渐变 ' + c1 : '') + '，字 ' + fg,
            '输出    : ' + mime + '  ' + fmtSize(b.size) + '，DataURL ' + fmtSize(dataUrl.length), '',
            'DataURL 前 120 字：' + dataUrl.slice(0, 120) + '…', '',
            '说明：圆形 PNG 的四角是透明像素，放到深色背景上才会露出圆边；转 JPEG 时四角会被填成白（画布无背景色可填）。',
            '能力边界：字形取决于当前设备的字体，缺字体会走系统回退字体，跨设备渲染可能不同；文字色不校验与底色的对比度，'
            + '自选配色时建议用「颜色对比度」工具复核。'].join('\n'));
        });
      });
      H.bindCopy(el, function () {
        if (!dataUrl) throw new Error('先生成头像');
        return dataUrl;
      });
      H.download(el, 'avatar.png', function () {
        if (!outBlob) throw new Error('先生成头像');
        return outBlob;
      });
    }
  });

  function newPage(w, h, scale) {
    var cv = document.createElement('canvas');
    cv.width = Math.round(w * scale); cv.height = Math.round(h * scale);
    var ctx = ctx2d(cv);
    ctx.scale(scale, scale);
    ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, w, h);
    return { cv: cv, ctx: ctx, w: w, h: h };
  }
  function pdfFromPages(pages) {
    var PL = pdfLib();
    // create() 在本项目打包的 pdf-lib 里返回 Promise，直接当对象用会得到 doc.save is not a function
    return Promise.resolve(PL.PDFDocument.create()).then(function (d) {
      var chain = Promise.resolve();
      pages.forEach(function (p) {
        chain = chain.then(function () {
          return blobFrom(p.cv, 'image/png')
            .then(function (b) { return b.arrayBuffer() })
            .then(function (ab) { return d.embedPng(new Uint8Array(ab)) })
            .then(function (img) {
              var pg = d.addPage([p.w, p.h]);
              pg.drawImage(img, { x: 0, y: 0, width: p.w, height: p.h });
              p.cv.width = 0; p.cv.height = 0;
            });
        });
      });
      return chain.then(function () { return d.save() });
    });
  }

  H.def('田字格米字格字帖', '文档处理', '生成 A4 田字格、米字格练字纸并可放示范汉字', '田', {
    title: '田字格 / 米字格字帖（Canvas 绘制 + pdf-lib 合成 A4）',
    sample: '一二三四五六七八九十',
    mount: function (el) {
      el.innerHTML = '<input class="tool-in" placeholder="示范汉字，可不填（留空即空白格），如 天地玄黄" aria-label="示范汉字">'
        + '<div class="tool-bar"><label class="tool-lbl">页眉 <input class="tool-in" placeholder="硬笔书法练习" style="width:220px" aria-label="页眉"></label>'
        + '<label class="tool-lbl">格型 <select class="tool-sel"><option value="tian">田字格</option><option value="mi">米字格</option><option value="box">方格（无内线）</option></select></label>'
        + '<label class="tool-lbl">示范 <select class="tool-sel"><option value="none">不写字</option><option value="trace" selected>浅灰描红</option><option value="light">极淡描红</option></select></label>'
        + '<label class="tool-lbl">页数 <input class="tool-num" type="number" value="2" min="1" max="20" style="width:70px"></label>'
        + '<label class="tool-lbl">格子 <input class="tool-num" type="number" value="60" min="30" max="110" style="width:80px"> pt</label>'
        + '<button class="primary tool-run">生成 PDF</button><button class="tool-copy">复制说明</button><button class="tool-dl">下载 PDF</button></div>'
        + '<pre class="tool-out"></pre>';
      var bytesOut = null;
      H.bind(el, function () {
        var sel = sels(el), kind = sel[0].value, show = sel[1].value;
        var pages = numAt(el, 0, 2, 1, 20, '页数'), cell = numAt(el, 1, 60, 30, 110, '格子边长');
        var chars = Array.from(el.querySelectorAll('.tool-in')[0].value || '').filter(function (c) { return c.trim() });
        var title = el.querySelectorAll('.tool-in')[1].value.trim() || '硬笔书法练习';
        var scale = 3, size = A4(), W = size[0], Hh = size[1], mar = 34, head = 30, gap = 6;
        var cols = Math.floor((W - mar * 2 + gap) / (cell + gap));
        var usableRows = Math.floor((Hh - mar * 2 - head + gap) / (cell + gap));
        if (cols < 1 || usableRows < 1) throw new Error('格子 ' + cell + 'pt 放不下，A4 每页需要至少 1 行 1 列，请缩小格子');
        var perPage = cols * usableRows, list = [], used = 0;
        for (var p = 0; p < pages; p++) {
          var pg = newPage(W, Hh, scale), ctx = pg.ctx;
          ctx.fillStyle = '#222222';
          ctx.font = '700 16px system-ui,-apple-system,"PingFang SC","Microsoft YaHei",sans-serif';
          ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
          ctx.fillText(title, mar, mar + 8);
          ctx.textAlign = 'right';
          ctx.font = '12px system-ui,-apple-system,"PingFang SC",sans-serif';
          ctx.fillStyle = '#777777';
          ctx.fillText('第 ' + (p + 1) + ' / ' + pages + ' 页', W - mar, mar + 8);
          var gy = mar + head;
          for (var r = 0; r < usableRows; r++) for (var c = 0; c < cols; c++) {
            var x = mar + c * (cell + gap), y = gy + r * (cell + gap);
            ctx.strokeStyle = '#9aa7b8'; ctx.lineWidth = 1; ctx.setLineDash([]);
            ctx.strokeRect(x, y, cell, cell);
            if (kind !== 'box') {
              ctx.strokeStyle = '#cdd8e6'; ctx.lineWidth = 0.7; ctx.setLineDash([4, 3]);
              ctx.beginPath();
              ctx.moveTo(x + cell / 2, y); ctx.lineTo(x + cell / 2, y + cell);
              ctx.moveTo(x, y + cell / 2); ctx.lineTo(x + cell, y + cell / 2);
              if (kind === 'mi') {
                ctx.moveTo(x, y); ctx.lineTo(x + cell, y + cell);
                ctx.moveTo(x + cell, y); ctx.lineTo(x, y + cell);
              }
              ctx.stroke(); ctx.setLineDash([]);
            }
            if (show !== 'none' && chars.length) {
              var ch = chars[used % chars.length]; used++;
              ctx.fillStyle = show === 'trace' ? '#c3ccd8' : '#e2e8ef';
              ctx.font = Math.round(cell * 0.72) + 'px "Kaiti SC","KaiTi","STKaiti",serif';
              ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
              ctx.fillText(ch, x + cell / 2, y + cell / 2 + cell * 0.02);
            }
          }
          list.push(pg);
        }
        bytesOut = null;
        H.set(el, '正在绘制 ' + pages + ' 页（' + (W * scale | 0) + '×' + (Hh * scale | 0) + ' px 位图）…');
        return pdfFromPages(list).then(function (b) {
          bytesOut = b;
          H.set(el, ['格型    : ' + (kind === 'tian' ? '田字格（十字虚线）' : kind === 'mi' ? '米字格（十字 + 对角虚线）' : '方格（无内线）'),
            '每页    : ' + cols + ' 列 × ' + usableRows + ' 行 = ' + perPage + ' 格，格子 ' + cell + ' pt（≈ ' + (cell / 72 * 25.4).toFixed(1) + ' mm），间距 ' + gap + ' pt',
            '总格数  : ' + (perPage * pages) + '，其中填入示范字 ' + used + ' 个（' + (chars.length ? Array.from(new Set(chars)).join('') + ' 循环' : '未提供汉字，全空白') + '）',
            '纸张    : A4 ' + W + '×' + Hh + ' pt，页面位图 3 倍（≈216 dpi）',
            'PDF     : ' + fmtSize(b.length), '',
            '能力边界：每页是整幅位图，PDF 里的字与格线都不能选中、检索或再编辑；示范字用楷体，系统缺该字体时回退为默认字体，'
            + '打印效果以本机字体为准；格子尺寸按 pt 计算（1 pt = 1/72 英寸），如需严格 1:1 请在打印对话框里选「实际大小」而非「适应页面」。'].join('\n'));
        });
      });
      H.bindCopy(el);
      H.download(el, 'zitie.pdf', function () {
        if (!bytesOut) throw new Error('先点击「生成 PDF」');
        return new Blob([bytesOut], { type: 'application/pdf' });
      });
    }
  });

  H.def('空白表格纸', '文档处理', '自定义行列与表头，生成可打印的 A4 空白表格 PDF', '▦', {
    title: '空白表格纸生成器（Canvas 绘制 + pdf-lib 合成 A4）',
    sample: '序号|项目|负责人|完成时间|备注',
    mount: function (el) {
      el.innerHTML = '<input class="tool-in" placeholder="列标题，用 | 分隔，如 序号|项目|负责人|完成日期|备注" aria-label="列标题">'
        + '<div class="tool-bar"><label class="tool-lbl">标题 <input class="tool-in" placeholder="工作记录表" style="width:180px" aria-label="表格标题"></label>'
        + '<label class="tool-lbl">行数 <input class="tool-num" type="number" value="20" min="1" max="300" style="width:70px"></label>'
        + '<label class="tool-lbl">列数 <input class="tool-num" type="number" value="5" min="1" max="12" style="width:70px"></label>'
        + '<label class="tool-lbl">行高 <input class="tool-num" type="number" value="26" min="14" max="80" style="width:70px"> pt</label>'
        + '<label class="tool-lbl">纸张 <select class="tool-sel"><option value="p" selected>A4 纵向</option><option value="l">A4 横向</option></select></label>'
        + '<label class="tool-lbl">表头 <select class="tool-sel"><option value="rep" selected>每页重复</option><option value="once">仅首页</option><option value="no">不要表头</option></select></label>'
        + '<button class="primary tool-run">生成 PDF</button><button class="tool-copy">复制说明</button><button class="tool-dl">下载 PDF</button></div>'
        + '<pre class="tool-out"></pre>';
      var bytesOut = null;
      H.bind(el, function () {
        var rawCols = el.querySelector('.tool-in').value;
        var head = rawCols.split(/[|\n]+/).map(function (s) { return s.trim() }).filter(function (s) { return s });
        var title = el.querySelectorAll('.tool-in')[1].value.trim();
        var rows = numAt(el, 0, 20, 1, 300, '行数'), cols = numAt(el, 1, 5, 1, 12, '列数');
        var rowH = numAt(el, 2, 26, 14, 80, '行高');
        var land = sels(el)[0].value === 'l', headMode = sels(el)[1].value;
        if (headMode !== 'no' && head.length && head.length !== cols)
          throw new Error('列标题有 ' + head.length + ' 项，但列数为 ' + cols + '，请让它们一致（用 | 分隔）');
        var s = A4(), W = land ? s[1] : s[0], Hh = land ? s[0] : s[1];
        var mar = 36, scale = 2, titleH = title ? 26 : 0;
        var headH = headMode === 'no' ? 0 : 22;
        var usableW = W - mar * 2, usableH = Hh - mar * 2 - titleH;
        var firstRowOnPage = usableH - headH;
        var rpp = Math.floor(firstRowOnPage / rowH);
        if (rpp < 1) throw new Error('行高 ' + rowH + 'pt 时本页放不下任何行，请减小行高或改用横向');
        var pages = Math.ceil(rows / rpp);
        if (pages > 30) throw new Error('需要 ' + pages + ' 页，超过 30 页上限，请减少行数或减小行高');
        var colW = usableW / cols, list = [], done = 0;
        for (var p = 0; p < pages; p++) {
          var pg = newPage(W, Hh, scale), ctx = pg.ctx;
          ctx.fillStyle = '#222222'; ctx.textBaseline = 'middle';
          if (title) {
            ctx.font = '700 16px system-ui,-apple-system,"PingFang SC","Microsoft YaHei",sans-serif';
            ctx.textAlign = 'center'; ctx.fillText(title, W / 2, mar + 10);
          }
          var y0 = mar + titleH, hh = (p === 0 || headMode === 'rep') && headMode !== 'no';
          if (hh) {
            ctx.fillStyle = '#eef3fb'; ctx.fillRect(mar, y0, usableW, headH);
            ctx.strokeStyle = '#6b7f99'; ctx.lineWidth = 1; ctx.strokeRect(mar, y0, usableW, headH);
            ctx.fillStyle = '#222222';
            ctx.font = '700 11px system-ui,-apple-system,"PingFang SC","Microsoft YaHei",sans-serif';
            for (var c = 0; c < cols; c++) {
              if (c) { ctx.beginPath(); ctx.moveTo(mar + c * colW, y0); ctx.lineTo(mar + c * colW, y0 + headH); ctx.stroke() }
              var lab = head.length ? head[c] : String(c + 1);
              ctx.textAlign = 'center';
              ctx.fillText(lab.length * 7 > colW - 8 ? Array.from(lab).slice(0, Math.max(1, Math.floor((colW - 8) / 11))).join('') + '…' : lab, mar + c * colW + colW / 2, y0 + headH / 2);
            }
            y0 += headH;
          }
          var n = Math.min(rpp, rows - done);
          ctx.strokeStyle = '#8f9fb4'; ctx.lineWidth = 0.8;
          for (var r = 0; r <= n; r++) { ctx.beginPath(); ctx.moveTo(mar, y0 + r * rowH); ctx.lineTo(mar + usableW, y0 + r * rowH); ctx.stroke() }
          for (var k = 0; k <= cols; k++) { ctx.beginPath(); ctx.moveTo(mar + k * colW, y0); ctx.lineTo(mar + k * colW, y0 + n * rowH); ctx.stroke() }
          done += n;
          ctx.fillStyle = '#777777'; ctx.font = '9px system-ui,sans-serif'; ctx.textAlign = 'right';
          ctx.fillText('第 ' + (p + 1) + '/' + pages + ' 页 · 行 ' + (done - n + 1) + '-' + done, W - mar, y0 + n * rowH + 12);
          list.push(pg);
        }
        bytesOut = null;
        return pdfFromPages(list).then(function (b) {
          bytesOut = b;
          H.set(el, ['表格    : ' + rows + ' 行 × ' + cols + ' 列，行高 ' + rowH + ' pt（≈ ' + (rowH / 72 * 25.4).toFixed(1) + ' mm），列宽均分 ' + (colW / 72 * 25.4).toFixed(1) + ' mm',
            '标题    : ' + (title || '（无）') + '，表头文字：' + (headMode === 'no' ? '不画' : (head.length ? head.join(' / ') : '仅横线' + (headMode === 'rep' ? '，每页重复' : '，仅首页'))),
            '纸张    : A4 ' + (land ? '横向' : '纵向') + ' ' + W + '×' + Hh + ' pt，位图 2 倍（≈144 dpi）',
            '分页    : 每页 ' + rpp + ' 行，共 ' + pages + ' 页，PDF ' + fmtSize(b.length), '',
            '能力边界：输出为位图型 PDF，格子与文字不能选中或填写，需在 PDF 编辑器里叠加；列宽均分，长表头会截断加省略号；'
            + '要真正可填写/可统计的表格请用 Excel 工具，要 Markdown 文档里的表格请用「MD 表格生成」。'].join('\n'));
        });
      });
      H.bindCopy(el);
      H.download(el, 'blank-table.pdf', function () {
        if (!bytesOut) throw new Error('先点击「生成 PDF」');
        return new Blob([bytesOut], { type: 'application/pdf' });
      });
    }
  });

  var MIME_EXT = {
    'image/png': 'png', 'image/jpeg': 'jpg', 'image/gif': 'gif', 'image/webp': 'webp', 'image/avif': 'avif',
    'image/bmp': 'bmp', 'image/svg+xml': 'svg', 'application/pdf': 'pdf', 'application/zip': 'zip',
    'application/json': 'json', 'application/xml': 'xml', 'text/plain': 'txt', 'text/html': 'html',
    'text/css': 'css', 'text/javascript': 'js', 'text/csv': 'csv', 'text/xml': 'xml',
    'font/woff': 'woff', 'font/woff2': 'woff2', 'application/font-woff': 'woff', 'application/octet-stream': 'bin'
  };
  function parseDataUrl(input) {
    var s = String(input == null ? '' : input).trim().replace(/^['"]|['"]$/g, '').replace(/\r?\n/g, '');
    if (!s) throw new Error('请先粘贴 data: URL');
    if (s.length > 16 * 1024 * 1024) throw new Error('内容超过约 16 MB，DataURL 不适合放这么大的东西，请直接传文件');
    if (!/^data:/i.test(s)) throw new Error('不是 Data URL：开头必须是 data:（当前开头是「' + s.slice(0, 12) + '」）');
    var comma = s.indexOf(',');
    if (comma < 0) throw new Error('格式不完整：头部与数据之间缺少逗号');
    var header = s.slice(5, comma), body = s.slice(comma + 1);
    var parts = header.split(';'), mime = (parts[0] || '').trim().toLowerCase(), b64 = /;?\s*base64\s*$/i.test(header);
    if (!mime) mime = 'text/plain';
    if (!/^[a-z0-9][a-z0-9!#$&^_.+-]*\/[a-z0-9!#$&^_.+-]+$/.test(mime)) {
      throw new Error('MIME 类型不合法：「' + mime + '」（应为 类型/子类型，如 image/png）');
    }
    var bytesArr;
    if (b64) {
      var clean = body.replace(/\s/g, '');
      if (/[^A-Za-z0-9+/=]/.test(clean)) throw new Error('Base64 段含非法字符「' + clean.match(/[^A-Za-z0-9+/=]/)[0] + '」（第 ' + (clean.search(/[^A-Za-z0-9+/=]/) + 1) + ' 位），粘贴时请整段复制、别带引号或多余字符');
      if (clean.length % 4 !== 0) throw new Error('Base64 段字符数 ' + clean.length + ' 不是 4 的倍数，内容大概率被截断了');
      var eq = clean.indexOf('=');
      if (eq >= 0 && /={1,2}$/.test(clean) === false) throw new Error('填充符 = 只能出现在末尾');
      try { bytesArr = H.unb64(clean) } catch (e) { throw new Error('Base64 段无法解码：' + ((e && e.message) || e)) }
    } else {
      var txt = body;
      try { txt = decodeURIComponent(body.replace(/\+/g, '%2B')) } catch (e) { txt = body }
      bytesArr = H.bytes(txt);
    }
    var charset = /charset=([\w-]+)/i.exec(header);
    return {
      mime: mime, base64: b64, bytes: bytesArr, charset: charset ? charset[1] : (mime.indexOf('text/') === 0 ? 'us-ascii（未声明，按 ASCII 百分号编码处理）' : ''),
      ext: MIME_EXT[mime] || (mime.split('/')[1] || 'bin').replace(/[^a-z0-9]/g, '').slice(0, 6) || 'bin',
      headerLen: comma, rawLen: s.length
    };
  }
  function dataUrlName(d, base) { return safeName(base, 'dataurl') + '.' + d.ext }

  H.def('Data URL 转文件', '开发工具', '粘贴 data: 字符串，本地解码预览并还原为文件', '⇣', {
    title: 'Data URL → 文件（原生解码 · 本地还原）',
    sample: 'data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20width%3D%2224%22%20height%3D%2224%22%3E%3Crect%20width%3D%2224%22%20height%3D%2224%22%20fill%3D%22%23168cff%22%2F%3E%3C%2Fsvg%3E',
    mount: function (el) {
      el.innerHTML = '<textarea class="tool-in" rows="7" placeholder="粘贴 data:image/png;base64,iVBORw0… 或百分号编码的 data URL" aria-label="Data URL"></textarea>'
        + '<div class="tool-bar"><label class="tool-lbl">文件名（可选） <input class="tool-num" placeholder="logo" style="width:160px"></label>'
        + '<button class="primary tool-run">解析</button><button class="tool-copy">复制解析结果</button><button class="tool-dl">下载文件</button></div>'
        + '<div class="tool-out" style="background:#fff;text-align:center"><img alt="预览" style="max-width:100%;max-height:300px"></div>'
        + '<pre class="tool-out"></pre>';
      var blob = null, name = 'dataurl.bin';
      var box = el.querySelectorAll('.tool-out')[0], im = box.querySelector('img');
      H.bind(el, function () {
        var d = parseDataUrl(el.querySelector('.tool-in').value);
        var txt = /^text\/|\/(json|xml|javascript|css|xhtml\+html|csv)$/.test(d.mime);
        blob = new Blob([d.bytes], { type: d.mime });
        var nb = nums(el)[0];
        name = dataUrlName(d, nb ? nb.value : '');
        H.download(el, name, function () { return blob });
        var lines = ['MIME    : ' + d.mime + '（扩展名按此推断为 .' + d.ext + '）',
          '编码段  : ' + (d.base64 ? 'Base64' : '百分号 URL 编码'),
          '头部    : data:' + d.mime + (d.base64 ? ';base64' : '') + '，头部 ' + d.headerLen + ' 字符',
          '字符数  : ' + d.rawLen + (d.base64 ? '（Base64 段 ' + (d.rawLen - d.headerLen - 1) + ' 字符）' : ''),
          '解码后  : ' + d.bytes.length + ' 字节（' + fmtSize(d.bytes.length) + '）'
          + (d.base64 && d.rawLen > d.bytes.length ? '，DataURL 比文件本身大 ' + ((d.rawLen / Math.max(1, d.bytes.length) - 1) * 100).toFixed(1) + '%' : ''),
          '文件名  : ' + name, '下载预览: 已就绪（点「下载文件」）'];
        if (d.charset) lines.push('字符集  : ' + d.charset);
        box.style.display = '';
        if (im) {
          if (/^image\//.test(d.mime)) {
            var u = URL.createObjectURL(blob);
            im.onload = function () { URL.revokeObjectURL(u) };
            im.src = u;
          } else { im.removeAttribute('src'); box.style.display = 'none' }
        }
        if (txt) {
          var body = H.text(d.bytes);
          lines.push('', '—— 文本预览（前 1200 字符）——', body.slice(0, 1200) + (body.length > 1200 ? '\n…共 ' + body.length + ' 字符' : ''));
        }
        lines.push('', '说明：DataURL 只带 MIME，不携带文件名与修改时间；Base64 每 3 字节膨胀为 4 字符（约 +33%），'
          + '内联大图会拖慢首屏且无法单独缓存，还常被 CSP 的 img-src/data: 策略限制。超过几十 KB 的资源请改为真实文件；'
          + 'SVG 型 data URL 内含可执行脚本，打开前请确认来源。');
        H.set(el, lines.join('\n'));
      });
      H.bindCopy(el);
      H.download(el, 'dataurl.bin', function () {
        if (!blob) throw new Error('先点击「解析」并确认 Data URL 合法');
        H.download(el, name, function () { return blob });
        return blob;
      });
    }
  });

  var STOP = new Set(('的 了 和 是 在 我 有 就 不 人 都 一 一个 上 也 很 到 说 要 去 你 会 着 没 没有 看 好 自己 这 那 与 及 或 等 之 其 并且 但 而 把 被 为 以 于 我们 你们 他们 这个 那个 可以 通过 关于 一些 the a an and or of to in is are was were be been for on with that this it as at by from not have has had you we they i he she them their our your its will would can could should may might must than then there here what when which who whom whose how why all any both each few more most other some such no nor only own same so too very s t just don now u r'.toLowerCase() + ' ' + '，。、；：？！“”‘’（）《》〈〉【】—…·,.;:?!()"\'').split(' '));
  function tokenize(text, mode) {
    var t = String(text == null ? '' : text), seg = null;
    try { if (window.Intl && Intl.Segmenter) seg = new Intl.Segmenter('zh-Hans', { granularity: 'word' }) } catch (e) { seg = null }
    var out = [], degraded = !seg;
    if (mode === 'char') {
      var m = t.match(/[A-Za-zÀ-ÿ][A-Za-zÀ-ÿ0-9_]*|[0-9]+|[一-鿿]/g);
      out = (m || []).map(function (x) { return x.toLowerCase() });
    } else if (mode === 'ngram') {
      var runs = t.match(/[一-鿿]{2,}/g) || [];
      runs.forEach(function (run) {
        var cs = Array.from(run);
        for (var g = 2; g <= 4; g++) for (var i = 0; i + g <= cs.length; i++) out.push(cs.slice(i, i + g).join(''));
      });
      var lat = t.toLowerCase().match(/[a-z][a-z0-9_]{2,}/g) || [];
      for (var k = 0; k + 1 < lat.length; k++) out.push(lat[k] + ' ' + lat[k + 1]);
      out = out.filter(function (w) { return !STOP.has(w) });
      degraded = false;
    } else if (seg) {
      var it = seg.segment(t);
      for (var x of it) {
        if (x.isWord === false) continue;
        var w = String(x.segment).toLowerCase();
        if (!/^[a-z0-9\u4e00-\u9fa5à-ÿ·_]+$/i.test(w)) continue;
        out.push(w);
      }
    } else {
      var mm = t.match(/[A-Za-zÀ-ÿ][A-Za-zÀ-ÿ0-9_]*|[0-9]+|[一-鿿][一-鿿]?/g);
      out = (mm || []).map(function (y) { return y.toLowerCase() });
    }
    return { tokens: out.filter(function (w) { return w && !STOP.has(w) }), seg: !!seg, degraded: mode === 'ngram' ? false : degraded };
  }
  function densityReport(text, mode, topN) {
    var t = String(text == null ? '' : text);
    if (!t.trim()) throw new Error('请输入要分析的文本');
    var r = tokenize(t, mode), counts = {}, order = [];
    r.tokens.forEach(function (w) {
      if (!counts[w]) { counts[w] = 0; order.push(w) }
      counts[w]++;
    });
    if (!order.length) throw new Error('没有提取到任何词（全是标点或停用词？）');
    var cjk = t.match(/[一-鿿]/g) || [], latinWords = (t.toLowerCase().match(/[a-z0-9]+/g) || []).length;
    var total = r.tokens.length;
    order.sort(function (a, b) { return counts[b] - counts[a] || (b.length - a.length) || (a < b ? -1 : 1) });
    var top = order.slice(0, topN).map(function (w) {
      return { w: w, n: counts[w], d: counts[w] / total * 100, cov: counts[w] * Array.from(w).length / Math.max(1, Array.from(t).length) * 100 };
    });
    return {
      top: top, total: total, uniq: order.length, chars: Array.from(t).length,
      cjk: cjk.length, latin: latinWords, seg: r.seg, mode: mode,
      repeat: total / Math.max(1, order.length)
    };
  }

  H.def('关键词密度分析', '办公工具', '中英混排分词统计词频与密度，给出 SEO 参考', '⌗', {
    title: '关键词密度分析（Intl.Segmenter · 本地统计）',
    sample: 'NexTools 是一个开源的在线工具箱，提供 JSON 格式化、图片压缩、二维码生成等常用工具。在线工具、工具箱与图片压缩是 NexTools 的核心关键词。',
    mount: function (el) {
      el.innerHTML = '<textarea class="tool-in" rows="10" placeholder="粘贴网页正文或文章内容" aria-label="分析文本"></textarea>'
        + '<div class="tool-bar"><label class="tool-lbl">粒度 <select class="tool-sel"><option value="word">词语（分词）</option><option value="ngram">短语（2-4 字组合）</option><option value="char">单字与英文词</option></select></label>'
        + '<label class="tool-lbl">Top <input class="tool-num" type="number" value="15" min="3" max="60" style="width:70px"></label>'
        + '<button class="primary tool-run">分析</button><button class="tool-copy">复制结果</button></div>'
        + '<pre class="tool-out"></pre>';
      H.bind(el, function () {
        var mode = sels(el)[0].value, n = numAt(el, 0, 15, 3, 60, 'Top 数量');
        var r = densityReport(el.querySelector('.tool-in').value, mode, n);
        var pad = function (s, w) { s = String(s); return s + new Array(Math.max(1, w - Array.from(s).length + 1)).join(' ') };
        var L = [(mode === 'word' ? '按词语' : mode === 'ngram' ? '按短语（2-4 字）' : '按单字/英文词')
          + '统计：条目 ' + r.total + '，去重后 ' + r.uniq + '，平均重复 ' + r.repeat.toFixed(2) + ' 次',
          '正文    : ' + r.chars + ' 字符（汉字 ' + r.cjk + '，英文词 ' + r.latin + '）',
          '分词器  : ' + (r.seg ? 'Intl.Segmenter（浏览器内置，中文按词切分）' : '未提供 Intl.Segmenter，已降级为「汉字二元组 + 英文词」正则切分，词界可能不准'), '',
          pad('排名', 6) + pad('条目', 18) + pad('次数', 8) + pad('密度%', 10) + '覆盖%', '',
          '—— Top ' + r.top.length + ' ——'].concat(r.top.map(function (t, i) {
            return pad(i + 1, 6) + pad(t.w, 18) + pad(t.n, 8) + pad(t.d.toFixed(2), 10) + t.cov.toFixed(2);
          }));
        L.push('', '—— 结论 ——');
        r.top.slice(0, 3).forEach(function (t, i) {
          var tag = t.d > 5 ? '偏高，可能被判堆砌' : t.d >= 1 ? '处于常用区间' : '偏低，正文里几乎不突出';
          L.push('第 ' + (i + 1) + ' 位「' + t.w + '」密度 ' + t.d.toFixed(2) + '% → ' + tag);
        });
        L.push('', '能力边界：密度 = 该词出现次数 / 全部条目数，中文没有词典，短语模式靠 2-4 字滑窗枚举，'
          + '会产出无意义组合；停用词表很小，长文档仍会有噪声词；同义与词形变化（压缩/压缩图）不做归并。'
          + '搜索引擎并不公布密度阈值，1%-3% 只是经验区间，请以读起来自然为准，别机械凑词。');
        H.set(el, L.join('\n'));
      });
      H.bindCopy(el);
    }
  });

  function metaBuild(v) {
    var t = String(v.title || '').trim(), d = String(v.desc || '').trim(), u = String(v.url || '').trim(), img = String(v.img || '').trim(), site = String(v.site || '').trim();
    var kw = String(v.kw || '').trim(), type = v.type || 'website', card = v.card || 'auto';
    if (!t) throw new Error('缺少必填项：页面标题（title）');
    if (!d) throw new Error('缺少必填项：页面描述（description）');
    if (u && !/^https?:\/\//i.test(u)) throw new Error('规范链接必须以 http:// 或 https:// 开头，当前是「' + u.slice(0, 30) + '」');
    if (img && !/^(https?:\/\/|data:image\/)/i.test(img)) throw new Error('图片地址需是绝对 http(s) 链接（爬虫不解析相对路径），当前是「' + img.slice(0, 30) + '」');
    var E = H.escHtml, L = [];
    L.push('<meta charset="utf-8">');
    L.push('<meta name="viewport" content="width=device-width, initial-scale=1">');
    L.push('<title>' + E(t) + '</title>');
    L.push('<meta name="description" content="' + E(d) + '">');
    if (kw) L.push('<meta name="keywords" content="' + E(kw) + '">');
    if (site) L.push('<meta name="application-name" content="' + E(site) + '">');
    if (u) L.push('<link rel="canonical" href="' + E(u) + '">');
    L.push('');
    L.push('<meta property="og:type" content="' + E(type) + '">');
    if (site) L.push('<meta property="og:site_name" content="' + E(site) + '">');
    L.push('<meta property="og:title" content="' + E(t) + '">');
    L.push('<meta property="og:description" content="' + E(d) + '">');
    if (u) L.push('<meta property="og:url" content="' + E(u) + '">');
    if (img) L.push('<meta property="og:image" content="' + E(img) + '">');
    L.push('');
    var realCard = card === 'auto' ? (img ? 'summary_large_image' : 'summary') : card;
    L.push('<meta name="twitter:card" content="' + E(realCard) + '">');
    L.push('<meta name="twitter:title" content="' + E(t) + '">');
    L.push('<meta name="twitter:description" content="' + E(d) + '">');
    if (img) L.push('<meta name="twitter:image" content="' + E(img) + '">');
    var warn = [];
    if (Array.from(t).length > 60) warn.push('标题 ' + Array.from(t).length + ' 字符，超过建议 60，搜索结果里会被截断');
    if (Array.from(d).length > 160) warn.push('描述 ' + Array.from(d).length + ' 字符，超过建议 160，摘要可能被省略');
    if (Array.from(t).length < 15) warn.push('标题只有 ' + Array.from(t).length + ' 字符，偏短，难以覆盖关键词');
    if (Array.from(d).length < 50) warn.push('描述只有 ' + Array.from(d).length + ' 字符，建议 80-160');
    if (kw) warn.push('keywords 主流搜索引擎已不作为排名信号，保留只为兼容旧抓取');
    if (!img) warn.push('未填图片：分享出去将没有卡片图（微信、微博、Facebook 会退回纯文字）');
    return { html: L.join('\n'), warn: warn, tl: Array.from(t).length, dl: Array.from(d).length };
  }

  H.def('Meta 标签生成', '开发工具', '填标题描述即产出 title、description 与 Open Graph 片段', '◫', {
    title: 'Meta / Open Graph 标签生成器（本地拼装 · 已转义）',
    sample: 'NexTools 在线工具箱｜免费开发与设计工具',
    // 六个输入框按 DOM 顺序：标题 / 描述 / 规范链接 / 分享图 / 站点名 / 关键词
    samples: ['NexTools 在线工具箱｜免费开发与设计工具', '无需登录的在线工具箱：编码转换、文本处理、PDF 与图片处理全部在浏览器本地完成，文件不上传服务器，覆盖开发与日常办公的常见场景。', 'https://nextools.example.com/tools.html', 'https://nextools.example.com/og.png', 'NexTools', '在线工具,编码转换,PDF 处理,图片压缩'],
    mount: function (el) {
      el.innerHTML = '<input class="tool-in" placeholder="页面标题 title（建议 30-60 字符）" aria-label="标题">'
        + '<textarea class="tool-in" rows="3" placeholder="页面描述 description（建议 80-160 字符）" aria-label="描述"></textarea>'
        + '<input class="tool-in" placeholder="规范链接 https://example.com/page" aria-label="规范链接">'
        + '<input class="tool-in" placeholder="分享图绝对地址 https://example.com/og.png" aria-label="图片">'
        + '<input class="tool-in" placeholder="站点名，如 NexTools" aria-label="站点名">'
        + '<input class="tool-in" placeholder="关键词，逗号分隔（可选）" aria-label="关键词">'
        + '<div class="tool-bar"><label class="tool-lbl">og:type <select class="tool-sel"><option>website</option><option>article</option><option>product</option><option>profile</option><option>video.movie</option><option>book</option></select></label>'
        + '<label class="tool-lbl">twitter:card <select class="tool-sel"><option value="auto">自动（有图即大卡）</option><option value="summary">summary</option><option value="summary_large_image">summary_large_image</option></select></label>'
        + '<button class="primary tool-run">生成 head 片段</button><button class="tool-copy">复制片段</button></div>'
        + '<pre class="tool-out"></pre>';
      var snippet = '';
      H.bind(el, function () {
        var f = el.querySelectorAll('.tool-in'), sel = sels(el);
        var r = metaBuild({
          title: f[0].value, desc: f[1].value, url: f[2].value, img: f[3].value, site: f[4].value, kw: f[5].value,
          type: sel[0].value, card: sel[1].value
        });
        snippet = r.html;
        H.set(el, ['<!-- 直接粘贴进 <head>，' + r.html.split('\n').length + ' 行；标题 ' + r.tl + ' 字符 / 描述 ' + r.dl + ' 字符 -->', r.html, '',
          r.warn.length ? '—— 检查提示 ——\n' + r.warn.map(function (x) { return '· ' + x }).join('\n') : '—— 检查提示 ——\n长度均在建议区间内。', '',
          '说明：所有值都经过 HTML 转义（&、<、>、"、\' 已替换为实体），可直接放进属性里；og:url 与 canonical 要写线上真实地址，'
          + 'og:image 建议 1200×630 且小于 8 MB；robots、验证码等动态项请自行补充，本站不做整页 SEO 评估。'].join('\n'));
      });
      H.bindCopy(el, function () {
        if (!snippet) throw new Error('先点击「生成 head 片段」');
        return snippet;
      });
    }
  });

  var LD_SPEC = {
    Article: { cn: '文章 Article', fields: [
      { k: 'headline', l: '标题', req: 1, ph: '文章标题' },
      { k: 'author', l: '作者', req: 1, ph: '张三 / 组织名' },
      { k: 'datePublished', l: '发布日期', req: 1, ph: '2026-01-15', date: 1 },
      { k: 'dateModified', l: '修改日期', ph: '2026-02-01（可选）', date: 1 },
      { k: 'url', l: '页面 URL', req: 1, ph: 'https://example.com/post' },
      { k: 'image', l: '配图 URL', ph: 'https://example.com/cover.jpg' },
      { k: 'publisher', l: '发布者', ph: 'NexTools' },
      { k: 'description', l: '摘要', ph: '一段话说明正文内容', long: 1 }
    ] },
    Product: { cn: '商品 Product', fields: [
      { k: 'name', l: '商品名', req: 1 },
      { k: 'price', l: '价格', req: 1, ph: '199.00', num: 1 },
      { k: 'currency', l: '币种', req: 1, ph: 'CNY / USD' },
      { k: 'url', l: '购买页 URL', ph: 'https://example.com/item' },
      { k: 'image', l: '商品图 URL' },
      { k: 'sku', l: 'SKU', ph: 'NX-001' },
      { k: 'brand', l: '品牌', ph: 'NexTools' },
      { k: 'availability', l: '库存状态', ph: 'https://schema.org/InStock' },
      { k: 'ratingValue', l: '平均评分', ph: '4.5（0-5）', num: 1 },
      { k: 'ratingCount', l: '评价数', ph: '128（整数）', num: 1 },
      { k: 'description', l: '商品描述', long: 1 }
    ] },
    FAQPage: { cn: '问答 FAQPage', fields: [
      { k: 'faq', l: '问答（每行一条：问题|答案）', req: 1, long: 1, lines: 1, ph: 'NexTools 收费吗|完全免费，代码本地运行。\n数据会上传吗|不会，全部在浏览器内计算。' }
    ] },
    BreadcrumbList: { cn: '面包屑 BreadcrumbList', fields: [
      { k: 'crumbs', l: '层级（每行：名称|URL，首页到当前页）', req: 1, long: 1, lines: 1, ph: '首页|https://example.com/\n开发工具|https://example.com/dev\nJSON 格式化|https://example.com/dev/json' }
    ] },
    Recipe: { cn: '食谱 Recipe', fields: [
      { k: 'name', l: '菜名', req: 1 },
      { k: 'author', l: '作者', req: 1 },
      { k: 'datePublished', l: '发布日期', req: 1, ph: '2026-01-15', date: 1 },
      { k: 'url', l: '页面 URL', ph: 'https://example.com/recipe' },
      { k: 'image', l: '成品图 URL' },
      { k: 'minutes', l: '总耗时（分钟）', num: 1, ph: '30' },
      { k: 'calories', l: '热量（kcal）', num: 1, ph: '320' },
      { k: 'ingredients', l: '配料（每行一项）', req: 1, long: 1, lines: 1, ph: '面粉 200g\n鸡蛋 2 个\n水 100ml' },
      { k: 'steps', l: '步骤（每行一步）', req: 1, long: 1, lines: 1, ph: '揉面 10 分钟\n醒面 20 分钟\n下锅煮熟' }
    ] }
  };
  function ldLines(v) { return String(v || '').split(/\r?\n/).map(function (s) { return s.trim() }).filter(Boolean) }
  function buildJsonLd(type, get) {
    var spec = LD_SPEC[type];
    if (!spec) throw new Error('未知的结构化数据类型：' + type);
    var miss = [];
    function val(k) {
      var f = null;
      spec.fields.forEach(function (x) { if (x.k === k) f = x });
      var v = (get(k) || '').trim();
      if (!v) { if (f && f.req) miss.push(f.l + '（' + f.k + '）'); return '' }
      return v;
    }
    function asUrl(label, v) {
      if (!/^https?:\/\/[^\s"'<>]+$/i.test(v) && !/^data:image\//i.test(v)) throw new Error('「' + type + '」的' + label + '需是 http(s) 绝对地址：' + v.slice(0, 40));
      return v;
    }
    function asDate(label, v) {
      if (!/^\d{4}-\d{2}-\d{2}([T ]\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})?)?$/.test(v)) throw new Error('「' + type + '」的' + label + '不是 ISO 8601 日期：' + v);
      return v.replace(' ', 'T');
    }
    function asNum(label, v, lo, hi) {
      var n = Number(v);
      if (!isFinite(n)) throw new Error('「' + type + '」的' + label + '不是数字：' + v);
      if (lo != null && n < lo) throw new Error('「' + type + '」的' + label + '不能小于 ' + lo + '（当前 ' + n + '）');
      if (hi != null && n > hi) throw new Error('「' + type + '」的' + label + '不能大于 ' + hi + '（当前 ' + n + '）');
      return n;
    }
    var o = { '@context': 'https://schema.org', '@type': type }, d;
    if (type === 'Article') {
      o.headline = val('headline'); o.author = { '@type': 'Person', name: val('author') };
      d = val('datePublished'); if (d) o.datePublished = asDate('发布日期', d);
      d = val('dateModified'); if (d) o.dateModified = asDate('修改日期', d);
      var u = val('url'); if (u) { u = asUrl('页面 URL', u); o.url = u; o.mainEntityOfPage = { '@type': 'WebPage', '@id': u } }
      var im = val('image'); if (im) o.image = asUrl('配图 URL', im);
      var pub = val('publisher'); if (pub) o.publisher = { '@type': 'Organization', name: pub };
      var de = val('description'); if (de) o.description = de;
    } else if (type === 'Product') {
      o.name = val('name');
      var pr = val('price'), cur = val('currency');
      if (pr) o.offers = { '@type': 'Offer', price: asNum('价格', pr, 0, 100000000) };
      if (cur) { o.offers = o.offers || { '@type': 'Offer' }; o.offers.priceCurrency = cur }
      if (o.offers) {
        var ou = val('url'); if (ou) o.offers.url = asUrl('购买页 URL', ou);
        var av = val('availability'); if (av) o.offers.availability = /^https?:\/\/schema\.org\/[A-Za-z]+$/.test(av) ? av : ('https://schema.org/' + av.replace(/^[^\w]*/g, '')) ;
      }
      var pn = val('sku'); if (pn) o.sku = pn;
      var pb = val('brand'); if (pb) o.brand = { '@type': 'Brand', name: pb };
      var pi = val('image'); if (pi) o.image = asUrl('商品图 URL', pi);
      var pd = val('description'); if (pd) o.description = pd;
      var rv = val('ratingValue'), rc = val('ratingCount');
      if (rv || rc) {
        if (!rv || !rc) throw new Error('「Product」的评分需要同时填写：平均评分（ratingValue）与评价数（ratingCount）');
        o.aggregateRating = { '@type': 'AggregateRating', ratingValue: asNum('平均评分', rv, 0, 5), reviewCount: asNum('评价数', rc, 1, 100000000) };
      }
    } else if (type === 'FAQPage') {
      var rows = ldLines(val('faq'));
      if (!rows.length) throw new Error('「FAQPage」至少要有一条问答，格式：问题|答案');
      o.mainEntity = rows.map(function (ln, i) {
        var bar = ln.indexOf('|');
        if (bar < 0) throw new Error('「FAQPage」第 ' + (i + 1) + ' 行缺少竖线分隔符 |：' + ln.slice(0, 40));
        var q = ln.slice(0, bar).trim(), a = ln.slice(bar + 1).trim();
        if (!q || !a) throw new Error('「FAQPage」第 ' + (i + 1) + ' 行的问题或答案为空');
        return { '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } };
      });
    } else if (type === 'BreadcrumbList') {
      var cb = ldLines(val('crumbs'));
      if (cb.length < 2) throw new Error('「BreadcrumbList」至少需要 2 级（首页 + 当前页）');
      o.itemListElement = cb.map(function (ln, i) {
        var parts = ln.split('|');
        var name = (parts[0] || '').trim();
        if (!name) throw new Error('「BreadcrumbList」第 ' + (i + 1) + ' 行缺少名称');
        var item = (parts[1] || '').trim();
        if (i < cb.length - 1 && !item) throw new Error('「BreadcrumbList」第 ' + (i + 1) + ' 行缺少 URL（只有最后一级可以省略）');
        if (item) item = asUrl('第 ' + (i + 1) + ' 行 URL', item);
        var e = { '@type': 'ListItem', position: i + 1, name: name };
        if (item) e.item = item;
        return e;
      });
    } else {
      o.name = val('name'); o.recipeAuthor = val('author');
      d = val('datePublished'); if (d) o.datePublished = asDate('发布日期', d);
      var ru = val('url'); if (ru) o.url = asUrl('页面 URL', ru);
      var ri = val('image'); if (ri) o.image = asUrl('成品图 URL', ri);
      var mn = val('minutes'); if (mn) o.totalTime = 'PT' + asNum('总耗时', mn, 1, 100000) + 'M';
      var cal = val('calories'); if (cal) o.calories = asNum('热量', cal, 1, 100000) + ' kcal';
      var ing = ldLines(val('ingredients'));
      if (ing.length < 2) throw new Error('「Recipe」的配料至少 2 项，每行一项');
      o.recipeIngredient = ing;
      var st = ldLines(val('steps'));
      if (st.length < 2) throw new Error('「Recipe」的步骤至少 2 步，每行一步');
      o.recipeInstructions = st.map(function (s, i) { return { '@type': 'HowToStep', position: i + 1, name: s } });
    }
    if (miss.length) throw new Error('缺少必填字段：' + miss.join('、'));
    var json = JSON.stringify(o, null, 2);
    JSON.parse(json);
    return { json: json, obj: o };
  }

  H.def('JSON-LD 生成器', '开发工具', '按 schema.org 类型填字段，输出可校验的 JSON-LD', '◇', {
    title: 'JSON-LD 结构化数据生成器（schema.org · 本地拼装）',
    sample: 'NexTools 在线工具箱使用指南',
    // 字段随类型动态渲染，所以按 data-k 逐个填；当前类型没有的键会被自动跳过
    samples: {
      headline: 'NexTools 在线工具箱使用指南', name: 'NexTools 在线工具箱', author: 'NexTools 编辑部',
      datePublished: '2026-01-15', dateModified: '2026-02-01',
      url: 'https://nextools.example.com/guide', image: 'https://nextools.example.com/cover.jpg',
      publisher: 'NexTools', description: '免登录、本地运行的在线工具箱使用说明与能力边界。',
      price: '199.00', currency: 'CNY', sku: 'NX-001', brand: 'NexTools',
      availability: 'https://schema.org/InStock', ratingValue: '4.5', ratingCount: '128',
      faq: 'NexTools 收费吗|完全免费，全部在浏览器本地运行\n文件会上传到服务器吗|不会，处理都在本机完成',
      crumbs: '首页|https://nextools.example.com/\n开发工具|https://nextools.example.com/dev',
      minutes: '30', calories: '320',
      ingredients: '面粉 200g\n鸡蛋 2 个\n水 100ml', steps: '揉面 10 分钟\n醒面 20 分钟\n下锅煮熟'
    },
    mount: function (el) {
      el.innerHTML = '<div class="tool-bar"><label class="tool-lbl">类型 <select class="tool-sel">'
        + '<option value="Article">Article 文章</option><option value="Product">Product 商品</option>'
        + '<option value="FAQPage">FAQPage 问答</option><option value="BreadcrumbList">BreadcrumbList 面包屑</option>'
        + '<option value="Recipe">Recipe 食谱</option></select></label><span style="font-size:12px;color:#3c6399">带 * 为必填</span></div>'
        + '<div class="tool-bar"><button class="primary tool-run">生成 JSON-LD</button><button class="tool-copy">复制代码</button></div>'
        + '<pre class="tool-out"></pre>';
      var box = document.createElement('div');
      box.className = 'tool-bar';
      box.style.cssText = 'display:grid;gap:8px;margin-top:12px';
      el.insertBefore(box, el.children[1]);
      var typeSel = el.querySelector('.tool-sel');
      function renderForm() {
        box.innerHTML = LD_SPEC[typeSel.value].fields.map(function (f) {
          var ph = (f.ph || f.l).replace(/"/g, '');
          var ctl = f.long
            ? '<textarea class="tool-in" rows="' + (f.lines ? 4 : 2) + '" data-k="' + f.k + '" placeholder="' + ph + '" aria-label="' + f.l + '"></textarea>'
            : '<input class="tool-in" style="width:300px" data-k="' + f.k + '" placeholder="' + ph + '" aria-label="' + f.l + '">';
          return '<label class="tool-lbl" style="align-items:flex-start;gap:10px"><span style="min-width:120px">' + H.escHtml(f.l)
            + (f.req ? ' *' : '') + '</span>' + ctl + '</label>';
        }).join('');
      }
      renderForm();
      typeSel.onchange = renderForm;
      H.bind(el, function () {
        var type = typeSel.value;
        function get(k) {
          var f = box.querySelector('[data-k="' + k + '"]');
          return f ? f.value : '';
        }
        var r = buildJsonLd(type, get);
        var keys = Object.keys(r.obj).length;
        H.set(el, ['<!-- ' + LD_SPEC[type].cn + ' · ' + keys + ' 个顶层字段 · ' + fmtSize(H.bytes(r.json).length) + ' · 已通过 JSON.parse 回读校验 -->',
          '<script type="application/ld+json">', r.json, '<\/script>', '',
          '用法：整段粘贴进页面 <head> 或 <body> 皆可，一个页面可同时放多个 JSON-LD；',
          '要求：字段值必须与页面可见内容一致（隐藏的评分、看不见的 FAQ 会被判为误导并失去富结果）；',
          '校验：上线后用 Google 富结果测试 / Search Console 增强项报告复核，本工具只保证语法与必填项，不保证该类型当前仍被展示。'].join('\n'));
      });
      H.bindCopy(el);
    }
  });

  var HL_RE = /^(?:x-default|i-[a-z]{2,8}|[a-z]{2,3}(?:-[a-z]{4})?(?:-[a-z]{2}|-[0-9]{3})?(?:-[a-z0-9]{5,8})?)$/i;
  function hlNormalize(raw) {
    var parts = String(raw).trim().toLowerCase().split('-');
    if (parts[0] === 'x' && parts[1] === 'default') return 'x-default';
    if (/^i-/.test(parts[0])) return parts.join('-');
    for (var i = 1; i < parts.length; i++) {
      if (/^[a-z]{4}$/.test(parts[i])) parts[i] = parts[i].charAt(0).toUpperCase() + parts[i].slice(1);
      else if (/^[a-z]{2}$/.test(parts[i])) parts[i] = parts[i].toUpperCase();
    }
    return parts.join('-');
  }
  function hreflangBuild(text, xdef, mode) {
    var lines = String(text || '').split(/\r?\n/).map(function (s) { return s.trim() }).filter(Boolean);
    if (!lines.length) throw new Error('请每行写「语言-地区 空格 绝对URL」，例如：zh-CN https://example.com/cn/');
    if (lines.length > 40) throw new Error('一次最多 40 种语言/地区，当前 ' + lines.length + ' 行');
    var seen = {}, items = [], warn = [], dupUrl = {};
    lines.forEach(function (ln, idx) {
      var parts = ln.split(/[|,\t ]+/).filter(Boolean);
      if (parts.length < 2) throw new Error('第 ' + (idx + 1) + ' 行只有语言没有链接：' + ln);
      if (parts.length > 2) throw new Error('第 ' + (idx + 1) + ' 行有 ' + parts.length + ' 段，请保持「语言 链接」两段：' + ln);
      var norm = hlNormalize(parts[0]), url = parts[1];
      if (!HL_RE.test(norm)) throw new Error('第 ' + (idx + 1) + ' 行语言标签不符合 BCP 47：' + parts[0] + '（示例：en、zh-CN、pt-BR、zh-Hans-CN、x-default）');
      if (!/^https?:\/\/[^\s"'<>]+$/i.test(url)) throw new Error('第 ' + (idx + 1) + ' 行链接必须以 http:// 或 https:// 开头的绝对地址：' + url);
      if (seen[norm]) throw new Error('语言标签重复：' + norm + ' 出现在第 ' + seen[norm] + ' 行与第 ' + (idx + 1) + ' 行');
      seen[norm] = idx + 1;
      if (dupUrl[url]) warn.push('第 ' + (idx + 1) + ' 行与第 ' + dupUrl[url] + ' 行指向同一 URL（' + url + '），多语言必须各语言独立页面');
      else dupUrl[url] = idx + 1;
      items.push({ h: norm, url: url });
    });
    var xd = String(xdef || '').trim();
    if (xd && !/^https?:\/\/[^\s"'<>]+$/i.test(xd)) throw new Error('x-default 链接必须以 http(s):// 开头：' + xd);
    if (!items.some(function (x) { return x.h === 'x-default' }) && !xd) warn.push('没有 x-default：语言列表里没有 x-default，也没有填写兜底地址');
    if (!items.some(function (x) { return /^en\b|^en-/.test(x.h) })) warn.push('没有英文版本：若站点只有中文，hreflang 意义有限（同语言不同地区才需要）');
    if (!seen['x-default'] && xd) items.push({ h: 'x-default', url: xd });
    var order = items.slice().sort(function (a, b) { return a.h === 'x-default' ? 1 : b.h === 'x-default' ? -1 : (a.h < b.h ? -1 : 1) });
    var E = H.escHtml, body;
    if (mode === 'http') body = 'Link: ' + order.map(function (x) { return '<' + E(x.url) + '>; rel="alternate"; hreflang="' + E(x.h) + '"' }).join(', ');
    else body = order.map(function (x) { return '<link rel="alternate" hreflang="' + E(x.h) + '" href="' + E(x.url) + '">' }).join('\n');
    warn.push('自检清单：每个语言页面都要写全部语言（含指向自己的一条）；hreflang 目标页的 canonical 必须等于该 URL；'
      + '不要跨域名重定向；语言+地区要成对（zh-CN 与 zh-TW），只写 zh 会被当作语言而非地区。');
    return { html: body, count: order.length, warn: warn };
  }

  H.def('hreflang 生成器', '开发工具', '按语言清单批量产出多语言 alternate 标注', '⇄', {
    title: 'hreflang / 多语言标注生成器（link 标签与 HTTP 头）',
    sample: 'zh-CN https://example.com/cn/\nen https://example.com/en/\nja https://example.com/jp/\nde https://example.com/de/',
    mount: function (el) {
      el.innerHTML = '<textarea class="tool-in" rows="8" placeholder="每行一条：语言-地区 空格 绝对URL&#10;zh-CN https://example.com/cn/" aria-label="语言清单"></textarea>'
        + '<div class="tool-bar"><label class="tool-lbl">写法 <select class="tool-sel"><option value="head">&lt;link&gt; 放 head</option><option value="http">HTTP Link 头</option></select></label>'
        + '<label class="tool-lbl">x-default <input class="tool-num" style="width:260px" placeholder="兜底页 https://example.com/" aria-label="x-default"></label>'
        + '<button class="primary tool-run">生成</button><button class="tool-copy">复制结果</button></div>'
        + '<pre class="tool-out"></pre>';
      H.bind(el, function () {
        var sel = sels(el)[0], mode = sel.value === 'http' ? 'http' : 'head';
        var r = hreflangBuild(el.querySelector('.tool-in').value, nums(el)[0].value, mode);
        H.set(el, [r.count ? '<!-- 共 ' + r.count + ' 条标注；x-default 指向语言选择页或英文版兜底页 -->' : '', r.html, '',
          '—— 提醒 ——', r.warn.map(function (w) { return '· ' + w }).join('\n'), '',
          mode === 'http' ? '说明：HTTP 头写法用于 PDF/图片等非 HTML 资源，或 CSP 严格站点；每个响应都要带同一组 Link 头。'
            : '说明：链接值已做 HTML 转义，可直接粘贴进 <head>；若语言版本由 sitemap 表达，可改为在 sitemap.xml 里写 <xhtml:link>。']
          .join('\n'));
      });
      H.bindCopy(el);
    }
  });

  function bubbleSteps(input) {
    var a = input.slice(), st = [], done = [], n = a.length;
    function snap(msg, hi, type) { st.push({ a: a.slice(), msg: msg, hi: hi || [], type: type || '', sorted: done.slice() }) }
    snap('初始序列：' + a.join('  ') + '　—　冒泡排序：相邻两个比，大的往后冒', [], 'init');
    for (var i = 0; i < n - 1; i++) {
      var swapped = false;
      for (var j = 0; j < n - 1 - i; j++) {
        snap('第 ' + (i + 1) + ' 趟 · 比较 a[' + j + ']=' + a[j] + ' 与 a[' + (j + 1) + ']=' + a[j + 1] + (a[j] > a[j + 1] ? ' → 前者大，需要交换' : ' → 已升序，不动'), [j, j + 1], 'compare');
        if (a[j] > a[j + 1]) { var t = a[j]; a[j] = a[j + 1]; a[j + 1] = t; swapped = true; snap('交换后：' + a.join('  '), [j, j + 1], 'swap') }
      }
      done.push(n - 1 - i);
      snap('第 ' + (i + 1) + ' 趟结束：位置 ' + (n - 1 - i) + ' 上的 ' + a[n - 1 - i] + ' 已就位', [], 'place');
      if (!swapped) { snap('本趟零交换 → 剩余前段必然有序，算法提前结束（这正是加 swapped 标志的意义）', [], 'done'); break }
    }
    done = []; for (var z = 0; z < n; z++) done.push(z);
    snap('排序完成：' + a.join('  '), [], 'finish');
    return st;
  }
  function insertionSteps(input) {
    var a = input.slice(), st = [], n = a.length, done = [];
    function snap(msg, hi, type) { st.push({ a: a.slice(), msg: msg, hi: hi || [], type: type || '', sorted: done.slice() }) }
    snap('初始序列：' + a.join('  ') + '　—　插入排序：左边保持有序，把下一个插进去', [], 'init');
    for (var i = 1; i < n; i++) {
      var key = a[i], j = i - 1;
      snap('取出待插元素 a[' + i + ']=' + key + '，左边 a[0..' + j + '] 已有序', [i], 'take');
      while (j >= 0) {
        snap('比较 a[' + j + ']=' + a[j] + ' 与 ' + key + (a[j] > key ? ' → 更大，右移一格' : ' → 不大于它，找到插入点'), [j], 'compare');
        if (a[j] <= key) break;
        a[j + 1] = a[j]; j--;
        snap('后移后：' + a.join('  ') + '（空出位置 ' + (j + 1) + '）', [j + 1], 'shift');
      }
      a[j + 1] = key;
      done = []; for (var k = 0; k <= i; k++) done.push(k);
      snap('把 ' + key + ' 插入位置 ' + (j + 1) + ' → ' + a.join('  '), [j + 1], 'insert');
    }
    done = []; for (var z = 0; z < n; z++) done.push(z);
    snap('排序完成：' + a.join('  '), [], 'finish');
    return st;
  }
  function selectionSteps(input) {
    var a = input.slice(), st = [], n = a.length, done = [];
    function snap(msg, hi, type) { st.push({ a: a.slice(), msg: msg, hi: hi || [], type: type || '', sorted: done.slice() }) }
    snap('初始序列：' + a.join('  ') + '　—　选择排序：每轮从未排序区挑最小值放到前面', [], 'init');
    for (var i = 0; i < n - 1; i++) {
      var min = i;
      snap('第 ' + (i + 1) + ' 轮：先假设 a[' + i + ']=' + a[i] + ' 是未排序区最小', [i], 'take');
      for (var j = i + 1; j < n; j++) {
        snap('比较 a[' + j + ']=' + a[j] + ' 与当前最小 a[' + min + ']=' + a[min] + (a[j] < a[min] ? ' → 更小，改记 ' + j : ' → 不小，继续'), [j, min], 'compare');
        if (a[j] < a[min]) min = j;
      }
      if (min !== i) {
        var t = a[i]; a[i] = a[min]; a[min] = t;
        snap('找到最小值 ' + a[i] + '（原在下标 ' + min + '），与 a[' + i + '] 交换 → ' + a.join('  '), [i, min], 'swap');
      } else snap('最小值已在 a[' + i + ']，无需交换', [i], 'place');
      done.push(i);
      snap('位置 ' + i + ' 已定：' + a[i] + '，未排序区缩短为 a[' + (i + 1) + '..' + (n - 1) + ']', [], 'place');
    }
    done = []; for (var z = 0; z < n; z++) done.push(z);
    snap('排序完成：' + a.join('  ') + '（选择排序的比较次数恒为 n(n-1)/2，与初始顺序无关）', [], 'finish');
    return st;
  }
  function quickSteps(input) {
    var a = input.slice(), st = [], fixed = [], n = a.length;
    function snap(msg, hi, type) { st.push({ a: a.slice(), msg: msg, hi: hi || [], type: type || '', sorted: fixed.slice() }) }
    snap('初始序列：' + a.join('  ') + '　—　快速排序：取基准，小的挪到左边，大的留在右边，再递归两侧', [], 'init');
    function part(lo, hi) {
      if (lo > hi) return;
      if (lo === hi) { fixed.push(lo); snap('区间 [' + lo + ',' + hi + '] 只剩 1 个元素，天然就位', [lo], 'place'); return }
      var piv = a[hi], i = lo;
      snap('处理区间 [' + lo + '..' + hi + ']：选末尾 a[' + hi + ']=' + piv + ' 为基准', [hi], 'pivot');
      for (var j = lo; j < hi; j++) {
        snap('比较 a[' + j + ']=' + a[j] + ' 与基准 ' + piv + (a[j] < piv ? ' → 更小，换到左区分界 ' + i : ' → 不小于，留在右侧'), [j, hi], 'compare');
        if (a[j] < piv) {
          if (i !== j) { var t = a[i]; a[i] = a[j]; a[j] = t; snap('与 a[' + i + '] 交换 → ' + a.join('  '), [i, j], 'swap') }
          i++;
        }
      }
      if (i !== hi) { var t2 = a[i]; a[i] = a[hi]; a[hi] = t2; snap('基准落到分界位置 ' + i + ' → ' + a.join('  '), [i, hi], 'swap') }
      fixed.push(i);
      snap('基准 ' + piv + ' 已在最终位置 ' + i + '，左边全 ≤ 它、右边全 ≥ 它', [], 'place');
      part(lo, i - 1); part(i + 1, hi);
    }
    part(0, n - 1);
    fixed = []; for (var z = 0; z < n; z++) fixed.push(z);
    snap('排序完成：' + a.join('  ') + '（平均 O(n log n)，最坏 O(n²)，这里固定取末元素为基准）', [], 'finish');
    return st;
  }
  function sortSteps(algo, arr) {
    if (algo === 'bubble') return bubbleSteps(arr);
    if (algo === 'insert') return insertionSteps(arr);
    if (algo === 'select') return selectionSteps(arr);
    return quickSteps(arr);
  }

  H.def('排序算法分步演示', '计算转换', '冒泡、插入、选择、快排的逐步过程与文字说明', '▮', {
    title: '排序算法分步可视化（纯 SVG · 本地演示）',
    sample: '35 9 18 2 47 12 30 5 26 41',
    mount: function (el) {
      el.innerHTML = '<textarea class="tool-in" rows="3" placeholder="输入数字，用空格或逗号分隔，2-30 个" aria-label="数列"></textarea>'
        + '<div class="tool-bar"><label class="tool-lbl">算法 <select class="tool-sel"><option value="bubble">冒泡排序</option>'
        + '<option value="insert">插入排序</option><option value="select">选择排序</option><option value="quick">快速排序</option></select></label>'
        + '<label class="tool-lbl">节奏 <select class="tool-sel"><option value="800">慢</option><option value="350" selected>中</option>'
        + '<option value="120">快</option><option value="40">极快</option></select></label>'
        + '<button class="primary tool-run">生成步骤</button>'
        + '<button class="tool-now">单步 ›</button><button class="tool-now">自动播放</button><button class="tool-now">停止</button>'
        + '<button class="tool-copy">复制步骤</button></div>'
        + '<div class="tool-out" style="background:#fff;text-align:center"><svg xmlns="http://www.w3.org/2000/svg" style="max-width:100%"></svg></div>'
        + '<pre class="tool-out"></pre>';
      var steps = [], pos = 0, timer = null;
      var svg = el.querySelector('svg'), btns = Array.prototype.slice.call(el.querySelectorAll('.tool-now'));
      var btnStep = btns[0], btnPlay = btns[1], btnStop = btns[2];
      var COL = { compare: '#ed397f', swap: '#f7b500', take: '#8a58ff', shift: '#8a58ff', insert: '#8a58ff', pivot: '#8a58ff', place: '#00b06b', done: '#00b06b', finish: '#00b06b' };
      function stop() { if (timer) { clearInterval(timer); timer = null } if (btnPlay) btnPlay.textContent = '自动播放' }
      function draw() {
        if (!steps.length) return;
        var s = steps[pos], n = s.a.length, W = 720, Hh = 260, pad = 12, base = Hh - 34, gap = n > 20 ? 1 : 3;
        var bw = (W - pad * 2 - gap * (n - 1)) / n, mx = 0;
        s.a.forEach(function (v) { if (v > mx) mx = v });
        if (mx <= 0) mx = 1;
        var out = ['<rect x="0" y="' + base + '" width="' + W + '" height="1" fill="#d9e8ff"/>'];
        s.a.forEach(function (v, i) {
          var h = Math.max(2, Math.round(v / mx * (base - 8))), x = Math.round(pad + i * (bw + gap)), y = base - h;
          var fill = s.sorted.indexOf(i) >= 0 ? '#00b06b' : '#168cff';
          if (s.hi.indexOf(i) >= 0) fill = COL[s.type] || '#ed397f';
          out.push('<rect x="' + x + '" y="' + y + '" width="' + Math.max(1, bw).toFixed(1) + '" height="' + h + '" rx="' + Math.min(3, bw / 4).toFixed(1) + '" fill="' + fill + '"/>');
          if (n <= 24) out.push('<text x="' + (x + bw / 2).toFixed(1) + '" y="' + (base + 14) + '" text-anchor="middle" font-size="' + Math.min(11, Math.max(7, bw * 0.6)).toFixed(1) + '" fill="#092b66">' + v + '</text>');
        });
        out.push('<text x="' + pad + '" y="' + (Hh - 6) + '" font-size="10" fill="#3c6399">第 ' + (pos + 1) + ' / ' + steps.length + ' 步 · ' + s.type + ' · 蓝=未处理 粉=比较 黄=交换 紫=取出/基准 绿=已就位</text>');
        svg.setAttribute('viewBox', '0 0 ' + W + ' ' + Hh);
        svg.setAttribute('width', W); svg.setAttribute('height', Hh);
        svg.innerHTML = out.join('');
        H.set(el, '【' + (pos + 1) + '/' + steps.length + '】' + s.msg + '\n当前序列：' + s.a.join('  '));
      }
      function tick() {
        if (!document.body.contains(el)) { stop(); return }
        if (pos >= steps.length - 1) { stop(); return }
        pos++; draw();
      }
      H.bind(el, function () {
        stop();
        var raw = el.querySelector('.tool-in').value;
        var ns = (raw.match(/-?\d+(?:\.\d+)?/g) || []).map(Number).filter(function (x) { return isFinite(x) });
        if (ns.length < 2) throw new Error('至少需要 2 个数字');
        if (ns.length > 30) throw new Error('最多 30 个数（当前 ' + ns.length + ' 个），否则步骤太长看不清');
        var algo = sels(el)[0].value;
        steps = sortSteps(algo, ns);
        if (steps.length > 4000) throw new Error('步骤达 ' + steps.length + ' 条，超过 4000 上限，请减少数字个数');
        pos = 0;
        draw();
        H.set(el, '算法 ' + ({ bubble: '冒泡', insert: '插入', select: '选择', quick: '快排' })[algo] + '，共 ' + steps.length + ' 步。\n'
          + '【1/' + steps.length + '】' + steps[0].msg + '\n当前序列：' + steps[0].a.join('  ')
          + '\n\n用「单步 ›」逐帧走，「自动播放」按节奏推进，「停止」随时收尾（换页也会自动停止，不残留计时器）。');
      });
      btnStep.onclick = function () {
        if (!steps.length) { toast('先点「生成步骤」'); return }
        stop();
        if (pos >= steps.length - 1) { toast('已经到最后一步'); return }
        pos++; draw();
      };
      btnPlay.onclick = function () {
        if (!steps.length) { toast('先点「生成步骤」'); return }
        if (timer) { stop(); return }
        if (pos >= steps.length - 1) pos = 0;
        var ms = Number(sels(el)[1].value) || 350;
        btnPlay.textContent = '播放中…（再点暂停）';
        timer = setInterval(tick, ms);
      };
      btnStop.onclick = function () { stop(); H.set(el, '已停止在第 ' + (pos + 1) + ' 步（共 ' + steps.length + ' 步）。' + (steps[pos] ? steps[pos].msg : '')) };
      H.bindCopy(el, function () {
        if (!steps.length) throw new Error('先点「生成步骤」');
        return steps.map(function (s, i) { return (i + 1) + '. ' + s.msg + '\n   ' + s.a.join(' ') }).join('\n');
      });
    }
  });
})();
