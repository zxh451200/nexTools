/* NexTools 门户 · 工具「图片尺寸批量查看」（TOOLS.md ㉚ file-type + image-size）
 * 纯本地：逐张读取宽高/格式/体积，最多 100 张；不上传、不 fetch、不画 canvas。
 * 解码优先 createImageBitmap(File) 并 close()，不支持或失败时回落 Image + objectURL。
 * 诚实边界：HEIC/AVIF 能否解码取决于浏览器；SVG 没有固定 width/height 时明确标「读不到固定尺寸」。 */
(function () {
  var H = window.__nexH; if (!H) return;

  var MAX_FILES = 100;
  var KB = 1024, MB = KB * 1024;
  var IMG_EXT = /\.(png|jpe?g|gif|webp|bmp|avif|heic|heif|svg|ico|tiff?|jfif)$/i;

  function fmtSize(n) {
    if (!(n >= 0)) return '未知';
    if (n < MB) return (n / KB).toFixed(n < 10 * KB ? 2 : 1) + ' KB';
    return (n / MB).toFixed(2) + ' MB';
  }
  function gcd(a, b) {
    a = Math.abs(a); b = Math.abs(b);
    while (b) { var t = a % b; a = b; b = t }
    return a || 1;
  }
  function ratioOf(w, h) {
    var g = gcd(w, h);
    return (w / g) + ':' + (h / g);
  }
  function cssRatioOf(w, h) {
    var g = gcd(w, h);
    return (w / g) + ' / ' + (h / g);
  }
  function extOf(name) {
    var m = /\.([A-Za-z0-9]+)$/.exec(String(name || ''));
    return m ? m[1].toLowerCase() : '';
  }
  function fmtOf(file) {
    var t = String(file.type || '').toLowerCase();
    if (t.indexOf('image/') === 0) return t.slice(6);
    return extOf(file.name) || '未知';
  }
  function isImage(file) {
    var t = String(file.type || '').toLowerCase();
    return t.indexOf('image/') === 0 || IMG_EXT.test(String(file.name || ''));
  }
  function isSvg(file, fmt) {
    return fmt === 'svg' || fmt === 'svg+xml' || /\.svg$/i.test(String(file.name || ''));
  }
  function isHeif(fmt) {
    return fmt === 'heic' || fmt === 'heif' || fmt === 'avif';
  }
  function dimText(r) { return r.w + '×' + r.h }
  function mpText(r) { return (r.w * r.h / 1e6).toFixed(2) + ' MP' }

  function decodeFail(fmt) {
    var extra = isHeif(fmt)
      ? '（' + fmt.toUpperCase() + ' 能否解码取决于当前浏览器：文件可能损坏，也可能浏览器没有该格式解码器）'
      : '（文件可能损坏、扩展名与实际格式不符，或浏览器缺该格式解码器）';
    return '浏览器解不开该格式，先转 PNG/JPEG' + extra;
  }
  function svgNoSize() {
    return '读不到固定尺寸：SVG 的宽高可能来自 viewBox 或自适应布局，浏览器没给出固定像素；请用带 width/height 的 SVG，或先转 PNG/JPEG';
  }

  // SVG 只有 viewBox 时，不同浏览器会给出 300×150 之类的默认尺寸；先看根标签上的固定 width/height，
  // 没有就明确报「读不到固定尺寸」，不把默认值当真实尺寸展示。
  function svgHasFixedSize(file) {
    if (!file.slice || typeof file.text !== 'function') return Promise.resolve(true);
    return file.slice(0, 65536).text().then(function (s) {
      var root = /<svg\b[^>]*>/i.exec(s);
      if (!root) return true;
      var w = /\bwidth\s*=\s*["']([^"']+)["']/i.exec(root[0]);
      var h = /\bheight\s*=\s*["']([^"']+)["']/i.exec(root[0]);
      if (!w || !h) return false;
      var abs = /^\s*(\d+(?:\.\d+)?)\s*(px|pt|pc|mm|cm|in)?\s*$/i;
      var mw = abs.exec(w[1]), mh = abs.exec(h[1]);
      return !!(mw && mh && parseFloat(mw[1]) > 0 && parseFloat(mh[1]) > 0);
    }).catch(function () { return true });
  }

  function viaImage(file, fmt) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(file);
      var img = new Image();
      var done = false;
      function finish(fn, val) {
        if (done) return;
        done = true;
        img.onload = img.onerror = null;
        URL.revokeObjectURL(url);
        fn(val);
      }
      img.onload = function () {
        var w = img.naturalWidth || img.width || 0;
        var h = img.naturalHeight || img.height || 0;
        if (!w || !h) { finish(reject, new Error(isSvg(file, fmt) ? svgNoSize() : decodeFail(fmt))); return }
        finish(resolve, { w: w, h: h });
      };
      img.onerror = function () { finish(reject, new Error(decodeFail(fmt))) };
      img.src = url;
    });
  }

  function viaBitmap(file, fmt) {
    return new Promise(function (resolve, reject) {
      var p;
      try { p = window.createImageBitmap(file) } catch (e) { reject(e); return }
      Promise.resolve(p).then(function (bmp) {
        var w = bmp.width, h = bmp.height;
        if (typeof bmp.close === 'function') bmp.close();
        if (!w || !h) { reject(new Error(isSvg(file, fmt) ? svgNoSize() : decodeFail(fmt))); return }
        resolve({ w: w, h: h });
      }, reject);
    });
  }

  function readOne(file) {
    var fmt = fmtOf(file);
    if (!isImage(file)) {
      return Promise.reject(new Error('不是图片：文件类型「' + (file.type || '空') + '」、扩展名「'
        + (extOf(file.name) || '无') + '」；请选择图片文件'));
    }
    var svg = isSvg(file, fmt);
    var ready = svg ? svgHasFixedSize(file).then(function (ok) { if (!ok) throw new Error(svgNoSize()) }) : Promise.resolve();
    return ready.then(function () {
      if (typeof window.createImageBitmap !== 'function') return viaImage(file, fmt);
      return viaBitmap(file, fmt).catch(function () { return viaImage(file, fmt) });
    }).then(function (d) {
      return {
        name: file.name || '未命名',
        fmt: fmt,
        w: d.w, h: d.h,
        ratio: ratioOf(d.w, d.h),
        css: cssRatioOf(d.w, d.h),
        size: file.size || 0,
        perPixel: (file.size || 0) / (d.w * d.h)
      };
    });
  }

  function csvCell(v) {
    var s = v == null ? '' : String(v);
    return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }

  H.def('图片尺寸批量查看', '图像处理', '批量读取图片宽高/格式/体积/比例，可导出 CSV，图片不上传', '⧉', {
    title: '图片尺寸批量查看（宽高 / 比例 / 体积）',
    mount: function (el) {
      el.innerHTML = '<style>'
        + '.imgsize-table th,.imgsize-table td{padding:7px 9px;border-bottom:1px solid #e6f0ff;text-align:left;vertical-align:top}'
        + '.imgsize-table th{background:#f2f8ff;color:#3c6399;font-weight:700;white-space:nowrap;cursor:pointer;user-select:none}'
        + '.imgsize-table tbody tr:hover{background:#f8fcff}'
        + '.imgsize-name{word-break:break-all;max-width:280px}'
        + '.imgsize-hint{margin-top:8px;font-size:12px;line-height:1.7;color:#587bac}'
        + 'html.dark .imgsize-hint{color:#9fb4cf}'
        + 'html.dark .imgsize-table th,html.dark .imgsize-table td{border-color:#22344a}'
        + 'html.dark .imgsize-table th{background:#16283c;color:#9fc6ff}'
        + 'html.dark .imgsize-table tbody tr:hover{background:#122033}'
        + 'html.dark .imgsize-tablewrap{background:#0e1826!important;border-color:#22344a!important}'
        + 'html.dark .imgsize-dl{background:#16283c!important;color:#9fc6ff!important;border-color:#26405c!important}'
        + '</style>'
        + '<input type="file" class="tool-file" accept="image/*" multiple aria-label="选择图片（最多 100 张）">'
        + '<div class="imgsize-hint">最多 100 张；逐张读取，单张失败不中断。HEIC/AVIF 取决于浏览器解码能力；SVG 若无固定 width/height 会标「读不到固定尺寸」。</div>'
        + '<div class="tool-bar">'
        + '<button type="button" class="primary tool-run">读取尺寸</button>'
        + '<label class="tool-lbl">排序 <select class="tool-sel imgsize-sort" aria-label="排序方式">'
        + '<option value="none">默认（选择顺序）</option>'
        + '<option value="width:desc">宽（大 → 小）</option>'
        + '<option value="width:asc">宽（小 → 大）</option>'
        + '<option value="height:desc">高（大 → 小）</option>'
        + '<option value="height:asc">高（小 → 大）</option>'
        + '<option value="size:desc">体积（大 → 小）</option>'
        + '<option value="size:asc">体积（小 → 大）</option>'
        + '<option value="name:asc">文件名（A → Z）</option>'
        + '<option value="name:desc">文件名（Z → A）</option>'
        + '</select></label>'
        + '<label class="tool-lbl"><input type="checkbox" class="imgsize-ppx" checked> 每像素字节</label>'
        + '<button type="button" class="tool-copy">复制结果（TSV）</button>'
        + '<button type="button" class="tool-dl imgsize-dl" style="background:#eff7ff;color:#1262bb;border:1px solid #d7eaff;border-radius:22px;padding:9px 16px;font-size:12px;font-weight:700">导出 CSV</button>'
        + '</div>'
        + '<div class="imgsize-sum" style="margin-top:12px;font-size:12px;line-height:1.8;color:inherit;opacity:.8"></div>'
        + '<div class="imgsize-tablewrap" style="display:none;margin-top:10px;overflow-x:auto;border:1px solid #d9e8ff;border-radius:12px;background:#fff">'
        + '<table class="imgsize-table" style="width:100%;border-collapse:collapse;font-size:12px;min-width:680px">'
        + '<thead></thead><tbody></tbody></table></div>'
        + '<pre class="tool-out" aria-label="读取状态"></pre>';

      var fileInput = el.querySelector('.tool-file');
      var sortSel = el.querySelector('.imgsize-sort');
      var ppxBox = el.querySelector('.imgsize-ppx');
      var sumBox = el.querySelector('.imgsize-sum');
      var tableWrap = el.querySelector('.imgsize-tablewrap');
      var table = el.querySelector('.imgsize-table');
      var thead = table.querySelector('thead');
      var tbody = table.querySelector('tbody');

      var state = {
        seq: 0, files: [], selectedCount: 0, clipped: 0,
        rows: [], fails: [],
        sortKey: '', sortDir: 1, ppx: true
      };
      renderIdle();

      function renderIdle() {
        sumBox.innerHTML = '<div>选择图片后自动读取；最多 100 张。宽高、比例与体积全部在本机计算，图片不会上传。</div>';
        tableWrap.style.display = 'none';
      }

      function columns() {
        var cols = ['文件名', '格式', '宽×高', '比例', 'CSS aspect-ratio', '文件体积'];
        if (state.ppx) cols.push('每像素字节(B/px)');
        return cols;
      }

      function sortedRows() {
        var key = state.sortKey, dir = state.sortDir;
        if (!key) return state.rows.slice();
        return state.rows.slice().sort(function (a, b) {
          var va, vb;
          if (key === 'name') { va = a.name.toLowerCase(); vb = b.name.toLowerCase() }
          else if (key === 'fmt') { va = a.fmt; vb = b.fmt }
          else if (key === 'size') { va = a.size; vb = b.size }
          else if (key === 'height') { va = a.h; vb = b.h }
          else { va = a.w; vb = b.w }
          var c = typeof va === 'string' ? va.localeCompare(vb, 'zh-CN') : (va - vb);
          if (!c) c = a.name.localeCompare(b.name, 'zh-CN');
          return c * dir;
        });
      }

      function summaryHTML() {
        var ok = state.rows.length, bad = state.fails.length, n = state.files.length;
        var total = state.files.reduce(function (a, f) { return a + (f.size || 0) }, 0);
        var lines = [];
        lines.push('共 ' + n + ' 张（成功 ' + ok + ' 张，失败 ' + bad + ' 张） · 总大小 ' + fmtSize(total));
        if (ok) {
          var max = state.rows[0], min = state.rows[0], sw = 0, sh = 0;
          state.rows.forEach(function (r) {
            sw += r.w; sh += r.h;
            if (r.w * r.h > max.w * max.h) max = r;
            if (r.w * r.h < min.w * min.h) min = r;
          });
          lines.push('最大尺寸 ' + dimText(max) + '（' + mpText(max) + '） · 最小尺寸 ' + dimText(min) + '（' + mpText(min) + '）');
          lines.push('平均宽高 ' + Math.round(sw / ok) + ' × ' + Math.round(sh / ok) + ' px');
        }
        if (state.clipped) {
          lines.push('注意：共选择 ' + state.selectedCount + ' 张，只读取前 ' + MAX_FILES + ' 张（上限 100）');
        }
        if (bad) lines.push('失败项与原因列在表格末尾，不影响其它图片的结果。');
        return lines.map(function (s) { return '<div>' + H.escHtml(s) + '</div>' }).join('');
      }

      function sortArrow(key) {
        if (state.sortKey !== key) return '';
        return state.sortDir > 0 ? ' ▲' : ' ▼';
      }

      function renderTable() {
        var ths = [
          ['name', '文件名'],
          ['fmt', '格式'],
          ['width', '宽 × 高'],
          ['width', '比例'],
          ['size', '文件体积']
        ];
        if (state.ppx) ths.push(['size', '每像素字节']);
        thead.innerHTML = '<tr>' + ths.map(function (c) {
          return '<th data-sort="' + c[0] + '" title="点击切换排序">' + c[1] + sortArrow(c[0]) + '</th>';
        }).join('') + '</tr>';

        var html = sortedRows().map(function (r) {
          return '<tr data-status="ok" data-name="' + H.escHtml(r.name) + '">'
            + '<td class="imgsize-name" title="' + H.escHtml(r.name) + '">' + H.escHtml(r.name) + '</td>'
            + '<td>' + H.escHtml(r.fmt) + '</td>'
            + '<td style="white-space:nowrap">' + r.w + ' × ' + r.h + '</td>'
            + '<td style="white-space:nowrap">' + r.ratio + '<span style="color:#6d8db8"> · aspect-ratio: ' + r.css + '</span></td>'
            + '<td style="white-space:nowrap">' + fmtSize(r.size) + '</td>'
            + (state.ppx ? '<td style="white-space:nowrap">' + r.perPixel.toFixed(3) + ' B/px</td>' : '')
            + '</tr>';
        }).join('');

        html += state.fails.map(function (f) {
          return '<tr data-status="fail" data-name="' + H.escHtml(f.name) + '" style="background:#fff6f6">'
            + '<td class="imgsize-name" title="' + H.escHtml(f.name) + '">' + H.escHtml(f.name) + '</td>'
            + '<td>' + H.escHtml(f.fmt) + '</td>'
            + '<td colspan="' + (state.ppx ? 4 : 3) + '" style="color:#c0392b">读取失败：' + H.escHtml(f.reason) + '</td>'
            + '</tr>';
        }).join('');

        tbody.innerHTML = html;
      }

      function render() {
        var has = state.rows.length || state.fails.length;
        if (!has) { renderIdle(); return }
        sumBox.innerHTML = summaryHTML();
        tableWrap.style.display = '';
        renderTable();
      }

      function syncSortSelect() {
        var v = state.sortKey ? state.sortKey + ':' + (state.sortDir > 0 ? 'asc' : 'desc') : 'none';
        var found = false;
        for (var i = 0; i < sortSel.options.length; i++) {
          if (sortSel.options[i].value === v) { sortSel.value = v; found = true; break }
        }
        if (!found) sortSel.selectedIndex = -1;
      }

      function startRead(manual) {
        var all = Array.prototype.slice.call(fileInput.files || []);
        if (!all.length) {
          if (manual) throw new Error('请先选择图片（可多选，最多 100 张）');
          return Promise.resolve();
        }
        var seq = ++state.seq;
        state.selectedCount = all.length;
        state.files = all.slice(0, MAX_FILES);
        state.clipped = Math.max(0, all.length - MAX_FILES);
        state.rows = [];
        state.fails = [];
        tableWrap.style.display = 'none';
        sumBox.innerHTML = '<div>正在读取 ' + state.files.length + ' 张图片…</div>';

        var i = 0, total = state.files.length;
        function step() {
          if (seq !== state.seq) return Promise.resolve();
          if (i >= total) {
            var msg = '✓ 成功 ' + state.rows.length + ' 张' + (state.fails.length ? '，失败 ' + state.fails.length + ' 张（原因见表末）' : '')
              + '；可复制 TSV 或导出 CSV。全部在本机读取，未上传。';
            if (state.clipped) msg += ' 已选 ' + state.selectedCount + ' 张，只读取前 ' + MAX_FILES + ' 张。';
            H.set(el, msg);
            render();
            return Promise.resolve();
          }
          var f = state.files[i], n = ++i;
          H.set(el, '正在读取 ' + n + '/' + total + '：' + (f.name || '未命名'));
          return Promise.resolve().then(function () { return readOne(f) }).then(function (r) {
            if (seq === state.seq) state.rows.push(r);
          }, function (e) {
            if (seq === state.seq) {
              state.fails.push({ name: f.name || '未命名', fmt: fmtOf(f), reason: H.errText(e) });
            }
          }).then(step);
        }
        return step();
      }

      function tsvText() {
        var lines = [columns().join('\t')];
        sortedRows().forEach(function (r) {
          var vals = [r.name, r.fmt, r.w + '×' + r.h, r.ratio, r.css, fmtSize(r.size)];
          if (state.ppx) vals.push(r.perPixel.toFixed(3));
          lines.push(vals.map(function (v) { return String(v).replace(/[\t\r\n]+/g, ' ') }).join('\t'));
        });
        return lines.join('\n');
      }

      function csvText() {
        var lines = [columns().map(csvCell).join(',')];
        sortedRows().forEach(function (r) {
          var vals = [r.name, r.fmt, r.w + '×' + r.h, r.ratio, r.css, fmtSize(r.size)];
          if (state.ppx) vals.push(r.perPixel.toFixed(3));
          lines.push(vals.map(csvCell).join(','));
        });
        return '\ufeff' + lines.join('\r\n');
      }

      fileInput.addEventListener('change', function () {
        startRead(false).catch(function (e) { H.set(el, '✗ ' + H.errText(e)) });
      });
      sortSel.addEventListener('change', function () {
        var p = String(sortSel.value || '').split(':');
        if (p[0] === 'none') { state.sortKey = ''; state.sortDir = 1; render(); return }
        if (!p[0]) return;
        state.sortKey = p[0];
        state.sortDir = p[1] === 'asc' ? 1 : -1;
        render();
      });
      ppxBox.addEventListener('change', function () {
        state.ppx = !!ppxBox.checked;
        if (state.rows.length || state.fails.length) render();
      });
      table.addEventListener('click', function (e) {
        var t = e.target;
        while (t && t !== table && !(t.tagName === 'TH' && t.getAttribute('data-sort'))) t = t.parentNode;
        if (!t || t === table) return;
        var key = t.getAttribute('data-sort');
        if (!key) return;
        if (state.sortKey === key) state.sortDir = -state.sortDir;
        else { state.sortKey = key; state.sortDir = (key === 'name' || key === 'fmt') ? 1 : -1 }
        syncSortSelect();
        render();
      });

      H.bind(el, function () { return startRead(true) });
      H.bindCopy(el, function () { return state.rows.length ? tsvText() : '' });
      H.download(el, 'image-sizes.csv', function () {
        if (!state.rows.length) throw new Error('还没有可导出的结果：先选择图片，等读取完成后再导出 CSV');
        return new Blob([csvText()], { type: 'text/csv;charset=utf-8' });
      });

      H.set(el, '选择图片后自动读取；最多 100 张；不会上传。');
    }
  });
})();
