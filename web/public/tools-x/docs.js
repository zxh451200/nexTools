/* NexTools 门户 · 分组「文档与文件处理 + 网络速查」（TOOLS.md ⑥㉓㉚㉞ 未覆盖部分）
 * 全部本地计算：已同步加载的 pdf.js / pdf-lib / exifr + 原生 WebCrypto、canvas、媒体元素，无任何外链与 fetch。 */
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
  function pick(el) {
    var box = el.querySelector('.tool-file'), f = box && box.files[0];
    if (!f) throw new Error('请先选择文件');
    return f;
  }
  function picks(el) {
    var box = el.querySelector('.tool-files'), a = box ? Array.prototype.slice.call(box.files || []) : [];
    if (!a.length) throw new Error('请先选择文件');
    return a;
  }
  function extOf(name) { var m = /\.([A-Za-z0-9]{1,8})$/.exec(name || ''); return m ? m[1].toLowerCase() : '' }

  function pdfJs() {
    if (!window.pdfjsLib) throw new Error('PDF 解析库未加载（vendor/pdf.min.js 缺失）');
    pdfjsLib.GlobalWorkerOptions.workerSrc = 'vendor/pdf.worker.min.js';
    return pdfjsLib;
  }
  function pdfLib() {
    if (!window.PDFLib) throw new Error('PDF 生成库未加载（vendor/pdf-lib.min.js 缺失）');
    return window.PDFLib;
  }
  function pdfErr(e) {
    var n = (e && e.name) || '';
    if (n === 'PasswordException') throw new Error('该 PDF 设置了打开口令，浏览器无法解析；请先在阅读器或解密工具中去密');
    if (n === 'InvalidPDFException') throw new Error('文件不是有效 PDF，或已损坏（文件头/交叉引用表读不出）');
    throw new Error('PDF 解析失败：' + ((e && e.message) || e));
  }
  function openPdfJs(buf) {
    return pdfJs().getDocument({ data: new Uint8Array(buf), isEvalSupported: false }).promise.catch(pdfErr);
  }

  function pdfDate(v) {
    var s = String(v == null ? '' : v).trim();
    if (!s) return '';
    if (/^D:/i.test(s)) s = s.slice(2);
    var m = /^(\d{4})(\d{2})?(\d{2})?(?:\s*T?(\d{2})?(\d{2})?(\d{2})?)?(Z|[+-]\d{2})?'?(\d{2})?'?/.exec(s);
    if (!m) return String(v);
    var out = m[1] + '-' + (m[2] || '01') + '-' + (m[3] || '01') + ' ' + (m[4] || '00') + ':' + (m[5] || '00') + ':' + (m[6] || '00');
    if (m[7]) out += ' ' + (/^Z$/i.test(m[7]) ? 'UTC' : m[7] + ':' + (m[8] || '00'));
    return out;
  }
  var STD = [['A4', 595, 842], ['Letter', 612, 792], ['A3', 842, 1191], ['A5', 421, 595], ['Legal', 612, 1008], ['B4', 709, 1001], ['B5', 499, 709], ['Tabloid', 792, 1224]];
  function pageSizeName(w, h) {
    for (var i = 0; i < STD.length; i++) {
      var s = STD[i];
      if ((Math.abs(w - s[1]) <= 6 && Math.abs(h - s[2]) <= 6) || (Math.abs(h - s[1]) <= 6 && Math.abs(w - s[2]) <= 6)) return '（近似 ' + s[0] + '）';
    }
    return '';
  }
  // 行分组用 transform[5]=y、[4]=x；pdf.js 的 str 已含词间空格，故同行直接拼接
  function pageText(tc) {
    var items = (tc && tc.items ? tc.items : []).filter(function (i) { return typeof i.str === 'string' && i.str.length });
    if (!items.length) return '';
    var rows = [];
    for (var i = 0; i < items.length; i++) {
      var t = items[i].transform || [1, 0, 0, 1, 0, 0];
      var y = Math.round(t[5] * 4) / 4, x = t[4], r = null;
      for (var k = 0; k < rows.length; k++) if (rows[k].y === y) { r = rows[k]; break }
      if (!r) { r = { y: y, parts: [] }; rows.push(r) }
      r.parts.push({ x: x, s: items[i].str });
    }
    rows.sort(function (a, b) { return b.y - a.y });
    return rows.map(function (r) {
      r.parts.sort(function (a, b) { return a.x - b.x });
      return r.parts.map(function (p) { return p.s }).join('');
    }).join('\n').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n');
  }

  H.def('PDF 信息查看', '文档处理', '读取 PDF 的页数、元数据与页面尺寸统计', '▤', {
    title: 'PDF 信息查看（pdf.js · 本地读取元数据）',
    sample: '任何本地 PDF 文件',
    mount: function (el) {
      el.innerHTML = '<input type="file" accept="application/pdf,.pdf" class="tool-file" aria-label="PDF 文件">'
        + '<div class="tool-bar"><label class="tool-lbl">详细度 <select class="tool-sel"><option value="std">常用字段</option><option value="full">全部字段（含 XMP）</option></select></label>'
        + '<button class="primary tool-run">读取信息</button><button class="tool-copy">复制结果</button></div>'
        + '<pre class="tool-out"></pre>';
      H.bind(el, function () {
        var f = pick(el), full = el.querySelector('.tool-sel').value === 'full';
        return f.arrayBuffer().then(function (buf) {
          return openPdfJs(buf).then(function (doc) {
            var meta = doc.getMetadata();
            var pages = doc.numPages, chain = Promise.resolve(), res = [];
            function scan(i) {
              return doc.getPage(i).then(function (p) {
                var vp = p.getViewport({ scale: 1 });
                res.push([Math.round(vp.width * 100) / 100, Math.round(vp.height * 100) / 100, Math.round(((p.rotate || 0) % 360 + 360) % 360)]);
                try { p.cleanup(); } catch (e) { }
              });
            }
            for (var i = 1; i <= pages; i++) (function (n) {
              chain = chain.then(function () { return scan(n) }, function (e) { throw e });
            })(i);
            return chain.then(function () {
              var info = (meta && meta.info) || {};
              var mime = f.type || (extOf(f.name) ? '按扩展名 ' + extOf(f.name).toUpperCase() : '未知');
              var L = ['文件      : ' + (f.name || '未命名'), '大小      : ' + fmtSize(f.size) + '（' + f.size + ' 字节）',
                'MIME      : ' + mime,
                '页数      : ' + pages, 'PDF 版本  : ' + (info.PDFFormatVersion || '未标注'),
                '线性化    : ' + (info.IsLinearized ? '是' : '否/未标注'),
                '文本可读  : ' + (info.IsTagged ? '标记标签（Tagged）' : '未标注可访问性标签'), '', '—— 文档元数据 ——'];
              var fields = [['标题', info.Title], ['作者', info.Author], ['主题', info.Subject], ['关键词', info.Keywords],
                ['创建程序', info.CCreator || info.Creator], ['生成程序', info.Producer], ['创建时间', pdfDate(info.CreationDate)],
                ['修改时间', pdfDate(info.ModDate)]];
              fields.forEach(function (x) { L.push(pad(x[0]) + (x[1] ? x[1] : '（空）')) });
              var sizes = {}, order = [];
              res.forEach(function (r) {
                var k = r[0] + ' x ' + r[1];
                if (!sizes[k]) { sizes[k] = { n: 0, w: r[0], h: r[1] }; order.push(k) }
                sizes[k].n++;
              });
              L.push('', '—— 页面尺寸统计（pt，1 pt = 1/72 英寸）——');
              order.forEach(function (k) { L.push('  ' + k + ' pt ' + pageSizeName(sizes[k].w, sizes[k].h) + '  ' + sizes[k].n + ' 页') });
              var rots = {};
              res.forEach(function (r) { rots[r[2]] = (rots[r[2]] || 0) + 1 });
              L.push('旋转分布  : ' + Object.keys(rots).sort(function (a, b) { return a - b }).map(function (k) { return k + '° x ' + rots[k] + ' 页' }).join('，'));
              if (full && meta.metadata && typeof meta.metadata.getAll === 'function') {
                L.push('', '—— XMP 元数据 ——');
                try {
                  var all = meta.metadata.getAll();
                  Object.keys(all).sort().forEach(function (k) {
                    var v = all[k];
                    if (v == null) return;
                    var s = typeof v === 'object' ? JSON.stringify(v) : String(v);
                    if (s.length > 160) s = s.slice(0, 160) + '…';
                    L.push('  ' + k + ' = ' + s);
                  });
                } catch (e) { L.push('  读取 XMP 失败：' + e.message) }
              }
              L.push('', '说明：元数据由生成方写入，可缺失也可伪造；本工具只读，带打开口令的 PDF 需先解密；'
                + '页面尺寸取 MediaBox（裁剪框）四舍五入到 0.01 pt。');
              H.set(el, L.join('\n'));
            });
          });
        });
      });
      H.bindCopy(el);
    }
  });

  function pad(s) { return s + new Array(Math.max(1, 10 - s.length * 2) + 1).join(' ') }

  H.def('PDF 转纯文本', '文档处理', '逐页抽取 PDF 文字层并保留页分隔标记', '≣', {
    title: 'PDF 转纯文本（pdf.js · 只抽文字层）',
    sample: '任何带文字层的本地 PDF',
    mount: function (el) {
      el.innerHTML = '<input type="file" accept="application/pdf,.pdf" class="tool-file" aria-label="PDF 文件">'
        + '<div class="tool-bar"><label class="tool-lbl">页分隔 <select class="tool-sel"><option value="mark">【第 N 页】标记</option><option value="rule">---- 分页线 ----</option><option value="none">不插标记</option></select></label>'
        + '<label class="tool-lbl">排版 <select class="tool-sel"><option value="line">按视觉行</option><option value="raw">尽量保留原间距</option></select></label>'
        + '<button class="primary tool-run">抽取文本</button><button class="tool-copy">复制结果</button></div>'
        + '<pre class="tool-out"></pre>';
      H.bind(el, function () {
        var f = pick(el), sel = el.querySelectorAll('.tool-sel'), mode = sel[0].value, raw = sel[1].value === 'raw';
        var chars = 0, empty = [];
        return f.arrayBuffer().then(function (buf) {
          return openPdfJs(buf).then(function (doc) {
            var out = [], chain = Promise.resolve();
            function grab(i) {
              return doc.getPage(i).then(function (p) {
                return p.getTextContent({ normalizeWhitespace: !raw, disableFontFace: true }).then(function (tc) {
                  var t = pageText(tc);
                  if (!t.trim()) empty.push(i); else chars += t.length;
                  out.push((mode === 'mark' ? '【第 ' + i + ' 页】' : mode === 'rule' ? '-------- 第 ' + i + ' 页 --------' : '') + (mode === 'none' ? '' : '\n') + t);
                  try { p.cleanup(); } catch (e) { }
                });
              });
            }
            for (var i = 1; i <= doc.numPages; i++) (function (n) {
              chain = chain.then(function () { return grab(n) }, function (e) { throw e });
            })(i);
            return chain.then(function () {
              var tail = '\n\n———\n共 ' + doc.numPages + ' 页，抽取 ' + chars + ' 字符'
                + (empty.length ? '；空白页 ' + empty.length + ' 页：' + empty.slice(0, 40).join(',') + (empty.length > 40 ? '…' : '') : '')
                + '\n能力边界：只能抽文字层。扫描件/图片型 PDF、Type3 与自定义编码字体的字形抽不出字（会显示为空白页），需要 OCR；'
                + '分栏、表格与脚注的阅读顺序按 y/x 坐标近似还原，不保证与原文版面一致。';
              H.set(el, out.join('\n\n') + tail);
            });
          });
        });
      });
      H.bindCopy(el);
    }
  });
})();
