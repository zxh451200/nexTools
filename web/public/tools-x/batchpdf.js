/* NexTools 门户 · 分组「文档处理」· PDF 批量处理
 *
 * 定位：TOOLS.md ㉓ 已有单文件 PDF 工具（PDF 合并 / PDF 拆分 / PDF 提取图片），
 * 这里补「批量」：一次多选最多 20 份 PDF，要么按顺序合并成一个（可选开头索引页），
 * 要么逐份给每一页加文字水印并打包成 ZIP。
 *
 * 实现事实（与 pdfimg.js 同一套工程口径）：
 *   · pdf-lib 用本站 vendor/pdf-lib.min.js（UMD 全局 PDFLib），H.need 懒加载；JSZip 同理。
 *   · 页数读取用 PDFDocument.load 带 updateMetadata:false 逐个解析，不把 20 份文档同时挂在内存里：
 *     第一遍只取页数并丢掉 PDFDocument，处理时按需再 load 一次（字节 ArrayBuffer 留在闭包里）。
 *   · 加密 PDF：pdf-lib 默认 ignoreEncryption=false，遇到 /Encrypt 会抛 EncryptedPDFError；
 *     本工具把它归入失败项，不尝试解密，也不把 ignoreEncryption 打开去产出坏文件。
 *   · 水印只用 PDF 标准字体 Helvetica（WinAnsi）。中日韩/emoji 画不出来，运行前先拦下并给下一步，
 *     绝不让库的 "WinAnsi cannot encode" 英文原文直接糊到用户脸上。
 *   · 索引页同样受标准字体限制：非西文文件名在页面上显示为 ?，完整文件名保留在中文报告里。
 *   · 下载：H.download 的 make 必须同步。合并/水印都先算好 Blob 存起来，make 只做 return；
 *     ZIP 必须先 generateAsync 完成，不能在 make 里现场打包。
 *
 * 写法：ES5（var / function / 字符串拼接），Promise 只用 .then；不引 CDN、不改 tools.html。 */
(function () {
  var H = (window.__nexH || {});
  if (!H.def) return;

  var KB = 1024, MB = 1024 * 1024;
  var MAX_FILES = 20;
  var MAX_FILE_BYTES = 100 * MB;
  var MAX_TOTAL_BYTES = 300 * MB;
  var MAX_TOTAL_PAGES = 2000;
  var PDF_JS = 'vendor/pdf-lib.min.js';
  var ZIP_JS = 'vendor/jszip.min.js';

  /* ---------- 显示层 ---------- */
  function sec(t) { return '【' + t + '】' }
  function L(k, v) { return '  ' + k + ': ' + v }
  function grp(n) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',') }
  function fmtSize(b) {
    if (b == null || isNaN(Number(b))) return '—';
    b = Number(b);
    return b >= MB ? (b / MB).toFixed(2) + ' MB' : b >= KB ? (b / KB).toFixed(1) + ' KB' : Math.round(b) + ' B';
  }
  function clip(s, n) {
    s = s == null ? '' : String(s);
    if (s.length <= (n || 200)) return s;
    return s.slice(0, n || 200) + '…（截断显示，原长 ' + s.length + ' 字符）';
  }
  function cnError(msg) { var e = new Error(msg); e.__cn = 1; return e }
  function hasCn(s) { return /[\u4e00-\u9fa5]/.test(String(s)) }
  function kindLabel(k) {
    return k === 'encrypted' ? '加密' : k === 'corrupt' ? '损坏' : k === 'notpdf' ? '非 PDF'
      : k === 'empty' ? '空文件/0 页' : k === 'read' ? '读取失败' : k === 'merge' ? '合并失败'
        : k === 'watermark' ? '水印失败' : k ? '失败' : '';
  }

  /* ---------- 字节与文件 ---------- */
  function bytesOf(buf) {
    if (buf && typeof buf.byteLength === 'number' && buf.buffer && typeof buf.byteOffset === 'number') {
      return new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength);
    }
    return new Uint8Array(buf);
  }
  function readBuf(f) {
    if (typeof f.arrayBuffer === 'function') {
      return f.arrayBuffer().then(function (b) { return b }, function (e) {
        throw cnError('文件读取失败：浏览器没交出字节。下一步：重新选择一次；若仍失败，把文件复制到本地磁盘再试。细节：'
          + clip((e && (e.message || e)) || '未知错误', 140));
      });
    }
    return new Promise(function (res, rej) {
      var r = new FileReader();
      r.onload = function () { res(r.result) };
      r.onerror = function () {
        rej(cnError('文件读取失败：浏览器没交出字节。下一步：重新选择一次；若仍失败，把文件复制到本地磁盘再试。细节：FileReader 读不出「'
          + clip(f.name, 60) + '」。'));
      };
      r.readAsArrayBuffer(f);
    });
  }
  function isPdf(u8) {
    var n = Math.min(u8.length, 1024), s = '';
    for (var i = 0; i < n; i++) s += String.fromCharCode(u8[i]);
    return s.indexOf('%PDF-') >= 0;
  }
  function hexHead(u8, n) {
    var k = Math.min(u8.length, n || 8), out = [];
    for (var i = 0; i < k; i++) out.push((u8[i] < 16 ? '0' : '') + u8[i].toString(16));
    return out.length ? out.join(' ').toUpperCase() : '（0 字节）';
  }
  // 索引页只用 ASCII：PDF 标准字体只有 WinAnsi 字形，中文文件名画出来会抛错
  function safePdfText(s) {
    var t = String(s == null ? '' : s), out = '', i, c;
    for (i = 0; i < t.length; i++) {
      c = t.charCodeAt(i);
      out += (c >= 32 && c <= 126) ? t.charAt(i) : '?';
    }
    return out.replace(/\?{3,}/g, '?');
  }
  function fitText(font, s, size, maxW) {
    var t = String(s);
    if (font.widthOfTextAtSize(t, size) <= maxW) return t;
    while (t.length > 1 && font.widthOfTextAtSize(t + '...', size) > maxW) t = t.slice(0, -1);
    return t + '...';
  }

  /* ---------- 依赖 ---------- */
  function ensurePdf() {
    return H.need(PDF_JS, 'PDFLib').then(function (g) {
      var lib = g || window.PDFLib;
      if (!lib || !lib.PDFDocument) {
        throw cnError('PDF 库没挂上来：' + PDF_JS + ' 里没有全局 PDFLib。下一步：确认该文件在 web/public/vendor/ 下还在，再刷新页面。细节：拿到的值类型是 ' + typeof lib + '。');
      }
      return lib;
    }, function (e) {
      throw cnError('依赖没加载成功：pdf-lib。下一步：确认 web/public/' + PDF_JS + ' 存在并刷新页面。细节：'
        + clip((e && (e.message || e)) || '未知错误', 140));
    });
  }
  function ensureZip() {
    return H.need(ZIP_JS, 'JSZip').then(function (g) {
      var Z = g || window.JSZip;
      if (!Z) {
        throw cnError('打包库没加载成功：' + ZIP_JS + ' 里没有全局 JSZip。下一步：确认该文件在 web/public/vendor/ 下还在，再刷新页面。细节：拿到的值类型是 ' + typeof Z + '。');
      }
      return Z;
    }, function (e) {
      throw cnError('依赖没加载成功：jszip。下一步：确认 web/public/' + ZIP_JS + ' 存在并刷新页面。细节：'
        + clip((e && (e.message || e)) || '未知错误', 140));
    });
  }

  /* ---------- PDF 失败分类：结论 → 下一步 → 细节 ---------- */
  function classify(e, lib) {
    var msg = String((e && e.message) || e || '');
    if ((lib && lib.EncryptedPDFError && e instanceof lib.EncryptedPDFError) || /encrypt/i.test(msg)) {
      return {
        kind: 'encrypted',
        why: '加密 PDF：读不出页数或内容。下一步：用阅读器打开后「另存为」一份无密码副本（或打印成 PDF）再选。细节：pdf-lib 报 EncryptedPDFError（检测到 /Encrypt；本工具不解密，避免产出损坏文件）。'
      };
    }
    if (/Failed to parse PDF|No PDF header|Invalid PDF|Expected instance of PDFDict|Expected instance of PDFArray|Invalid object|Invalid xref|Cannot read propert/i.test(msg)) {
      return {
        kind: 'corrupt',
        why: 'PDF 损坏或结构不完整：解析器读不出页树。下一步：用阅读器确认能正常翻页，再「另存为」一份新 PDF 重试。细节：'
          + clip(msg, 160)
      };
    }
    return {
      kind: 'corrupt',
      why: 'PDF 解析失败。下一步：换一份能正常打开的 PDF；若所有文件都失败，刷新页面重试。细节：'
        + clip(msg || '库没有给出原因', 160)
    };
  }
  function notPdfWhy(f, u8) {
    return '不是 PDF：文件头前 1 KB 里没有 %PDF- 标记。下一步：确认扩展名没被改；Word/Excel/图片请先导出成 PDF。细节：文件「'
      + clip(f.name || '未命名', 60) + '」开头字节 ' + hexHead(u8, 8) + '。';
  }

  /* ---------- 工具注册 ---------- */
  H.def('PDF 批量处理', '文档处理', '多份 PDF 合并 / 逐份加水印（pdf-lib · 本机）', '⧉', {
    title: 'PDF 批量处理（合并 / 逐份水印 · 最多 20 份 · 本机 pdf-lib）',
    sample: '文件类工具：先在文件框里多选 1~20 份 PDF（单份 ≤100 MB、合计 ≤300 MB、页数合计 ≤2000），再选「合并」或「逐份加水印」。整个处理在本机浏览器内完成，不会上传。',
    mount: function (el) {
      el.innerHTML = '<style>'
        + '.bp-hint{margin:8px 0;font-size:12px;color:#587bac;line-height:1.6}'
        + '.bp-list{margin-top:10px;font-size:12px;line-height:1.6}'
        + '.bp-row{display:flex;gap:8px;flex-wrap:wrap;padding:5px 0;border-bottom:1px dashed rgba(128,160,210,.35)}'
        + '.bp-row .bp-name{word-break:break-all;flex:1 1 220px;min-width:0}'
        + '.bp-row .bp-meta{color:#587bac;white-space:nowrap}'
        + '.bp-row .bp-st{white-space:nowrap}'
        + '.bp-row .bp-bad{color:#c0392b}'
        + '.bp-empty{color:#7d94b2;padding:6px 0}'
        + '</style>'
        + '<input type="file" class="tool-file" accept="application/pdf,.pdf" multiple aria-label="选择 PDF（最多 20 个）">'
        + '<div class="bp-hint">单份 ≤100 MB · 合计 ≤300 MB · 页数合计 ≤2000 · 最多 20 份；加密/损坏/非 PDF 会单独列入失败项。</div>'
        + '<div class="tool-bar">'
        + '<label class="tool-lbl">模式 <select class="tool-sel bp-mode" aria-label="处理模式">'
        + '<option value="merge">合并为一个 PDF</option>'
        + '<option value="watermark">逐份加水印（ZIP）</option>'
        + '</select></label>'
        + '<button type="button" class="primary tool-run">开始处理</button>'
        + '<button type="button" class="tool-dl">下载结果</button>'
        + '</div>'
        + '<div class="tool-bar bp-merge">'
        + '<label class="tool-lbl"><input type="checkbox" class="bp-index" checked> 加书签索引页（开头列出每份文件名与起始页）</label>'
        + '</div>'
        + '<div class="tool-bar bp-wm" style="display:none">'
        + '<label class="tool-lbl">水印文字 <input type="text" class="bp-text" value="CONFIDENTIAL" maxlength="120" aria-label="水印文字"></label>'
        + '<label class="tool-lbl">字号 <input type="number" class="bp-size" value="48" min="8" max="200" aria-label="水印字号"></label>'
        + '<label class="tool-lbl">透明度 <select class="tool-sel bp-opacity" aria-label="水印透明度">'
        + '<option value="0.1">10%</option><option value="0.2">20%</option><option value="0.3" selected>30%</option>'
        + '<option value="0.5">50%</option><option value="0.8">80%</option></select></label>'
        + '<label class="tool-lbl">旋转 <select class="tool-sel bp-rotate" aria-label="水印旋转">'
        + '<option value="0">0°</option><option value="45" selected>45°</option><option value="-45">-45°</option></select></label>'
        + '<label class="tool-lbl">颜色 <select class="tool-sel bp-color" aria-label="水印颜色">'
        + '<option value="white">白</option><option value="gray" selected>灰</option><option value="black">黑</option></select></label>'
        + '</div>'
        + '<div class="bp-list" role="list"><div class="bp-empty">尚未选择文件</div></div>'
        + '<pre class="tool-out" aria-label="批量处理报告"></pre>';

      var fileInput = el.querySelector('.tool-file');
      var modeSel = el.querySelector('.bp-mode');
      var runBtn = el.querySelector('.tool-run');
      var dlBtn = el.querySelector('.tool-dl');
      var mergeBox = el.querySelector('.bp-merge');
      var wmBox = el.querySelector('.bp-wm');
      var indexChk = el.querySelector('.bp-index');
      var textInput = el.querySelector('.bp-text');
      var sizeInput = el.querySelector('.bp-size');
      var opacitySel = el.querySelector('.bp-opacity');
      var rotateSel = el.querySelector('.bp-rotate');
      var colorSel = el.querySelector('.bp-color');
      var listBox = el.querySelector('.bp-list');

      var meta = null;
      var inspectSeq = 0;
      var inspectPromise = null;
      var inspectToken = -1;
      var busy = false;
      var outBlob = null;
      var outName = '';
      var zipBlob = null;

      /* ---------- 小工具 ---------- */
      function setOut(s) { H.set(el, s) }
      function showFatal(e, m) {
        var msg = String((e && e.message) || e || '处理失败');
        var body = /[\u4e00-\u9fa5]/.test(msg) ? msg
          : '处理失败。下一步：换一份能正常打开的 PDF 或刷新页面重试。细节：' + H.errText(e);
        var text = '✗ ' + body;
        if (m && m.entries && m.entries.length) text += '\n\n' + inputLines(m);
        setOut(text);
      }
      function resetDownload() {
        outBlob = null;
        outName = '';
        zipBlob = null;
        if (dlBtn) {
          dlBtn.textContent = '下载结果';
          dlBtn.onclick = function () {
            setOut('✗ 还没有生成结果。下一步：选好 PDF，点「开始处理」，成功后再下载。细节：下载按钮在成功生成文件后才绑定。');
          };
        }
      }
      function bindDownload(name, getBlob) {
        if (!dlBtn) return;
        H.download(el, name, function () {
          var b = getBlob();
          if (!b) throw cnError('结果还没准备好。下一步：点「开始处理」成功后再下载。细节：当前内存里没有可下载的 Blob。');
          return b;
        });
        dlBtn.textContent = '下载 ' + name;
      }
      function setMode() {
        var wm = modeSel && modeSel.value === 'watermark';
        if (mergeBox) mergeBox.style.display = wm ? 'none' : '';
        if (wmBox) wmBox.style.display = wm ? '' : 'none';
      }

      /* ---------- 输入清单 / 失败项 ---------- */
      function inputLines(m) {
        var a = [sec('输入清单（' + m.entries.length + ' 个）')];
        for (var i = 0; i < m.entries.length; i++) {
          var en = m.entries[i];
          a.push(L((i + 1) + '. ' + clip(en.name, 70),
            (en.pages ? en.pages + ' 页' : '—') + ' · ' + fmtSize(en.size) + ' · '
            + (en.ok ? '✓ 可处理' : '✗ ' + (kindLabel(en.kind) || '失败'))));
        }
        return a.join('\n');
      }
      function failureLines(m) {
        var a = [], n = 0;
        for (var i = 0; i < m.entries.length; i++) {
          var en = m.entries[i];
          if (en.ok) continue;
          n++;
          a.push('✗ ' + (i + 1) + '. ' + clip(en.name, 80) + '\n  '
            + (en.why || '原因不明。下一步：换一份文件重试。细节：工具没有拿到失败原因。'));
        }
        return n ? sec('失败项（' + n + ' 个，未进入输出）') + '\n' + a.join('\n') : '';
      }
      function overview(m) {
        var a = [inputLines(m)];
        if (m.fatal) {
          a.push(sec('不能开始') + '\n  ✗ ' + m.fatal);
          return a.join('\n\n');
        }
        a.push(sec('汇总') + '\n' + L('可处理', m.good.length + ' 个 · ' + grp(m.totalPages) + ' 页 · 输入合计 ' + fmtSize(m.totalBytes)));
        if (failureLines(m)) a.push(failureLines(m));
        a.push(sec('下一步') + '\n  · 合并：按上面的顺序拼成 merged.pdf'
          + (indexChk && indexChk.checked ? '，并在开头插入索引页' : '') + '。'
          + '\n  · 逐份水印：每份 PDF 的每一页加文字水印，结果打包成 watermarked-N.zip。'
          + '\n  · 选好模式与参数后，点「开始处理」。');
        return a.join('\n\n');
      }
      function noUsable(m) {
        var kinds = [], i, en;
        for (i = 0; i < m.entries.length; i++) {
          en = m.entries[i];
          if (en.ok) continue;
          var k = kindLabel(en.kind) || '失败';
          if (kinds.indexOf(k) < 0) kinds.push(k);
        }
        var text = sec('结论') + ' ✗ 没有可处理的 PDF：' + m.entries.length + ' 个文件全部失败。'
          + '下一步：按下面每个文件的原因修好或换文件，再重新选择。细节：本批没有产出任何结果；失败类型 '
          + (kinds.join('、') || '未知') + '。';
        var f = failureLines(m);
        return f ? text + '\n\n' + f : text;
      }
      function renderList(m) {
        if (!listBox) return;
        if (!m || !m.entries || !m.entries.length) {
          listBox.innerHTML = '<div class="bp-empty">尚未选择文件</div>';
          return;
        }
        var html = '';
        for (var i = 0; i < m.entries.length; i++) {
          var en = m.entries[i];
          html += '<div class="bp-row" role="listitem">'
            + '<span class="bp-name">' + (i + 1) + '. ' + H.escHtml(en.name) + '</span>'
            + '<span class="bp-meta">' + (en.pages ? en.pages + ' 页' : '—') + ' · ' + fmtSize(en.size) + '</span>'
            + '<span class="bp-st' + (en.ok ? '' : ' bp-bad') + '">' + (en.ok ? '✓ 可处理' : '✗ ' + H.escHtml(kindLabel(en.kind) || '失败')) + '</span>'
            + '</div>';
        }
        listBox.innerHTML = html;
      }

      /* ---------- 读页数 ---------- */
      function inspectOne(lib, f, idx) {
        var en = {
          index: idx + 1, name: (f && f.name) || ('文件' + (idx + 1)), size: (f && f.size) || 0,
          pages: 0, ok: false, kind: '', why: '', bytes: null
        };
        if (!en.size) {
          en.kind = 'empty';
          en.why = '空文件：大小 0 字节，读不出任何内容。下一步：重新下载或重新导出这个文件；0 字节文件不能处理。细节：文件「'
            + clip(en.name, 60) + '」大小为 0。';
          return Promise.resolve(en);
        }
        return readBuf(f).then(function (buf) {
          var u8 = bytesOf(buf);
          en.size = u8.length || en.size;
          if (!isPdf(u8)) {
            en.kind = 'notpdf';
            en.why = notPdfWhy(f, u8);
            return en;
          }
          return lib.PDFDocument.load(u8, { updateMetadata: false }).then(function (doc) {
            var pages = doc.getPageCount();
            if (!pages) {
              en.kind = 'empty';
              en.why = 'PDF 读出 0 页：空文档或页树损坏。下一步：在阅读器里确认能正常翻页，或换一份文件。细节：文件「'
                + clip(en.name, 60) + '」解析成功但页数为 0。';
              return en;
            }
            en.pages = pages;
            en.ok = true;
            en.bytes = u8;
            return en;
          }, function (e) {
            var c = classify(e, lib);
            en.kind = c.kind;
            en.why = c.why;
            return en;
          });
        }, function (e) {
          en.kind = 'read';
          en.why = hasCn(e && e.message) ? e.message
            : '文件读取失败。下一步：重新选择一次；若仍失败，把文件复制到本地磁盘再试。细节：'
              + clip((e && (e.message || e)) || '未知错误', 140);
          return en;
        });
      }

      function inspect(files, seq) {
        var i, f, totalBytes = 0, basics = [], overs = [];
        for (i = 0; i < files.length; i++) {
          f = files[i];
          totalBytes += (f && f.size) || 0;
          basics.push({
            index: i + 1, name: (f && f.name) || ('文件' + (i + 1)), size: (f && f.size) || 0,
            pages: 0, ok: false, kind: '', why: '', bytes: null
          });
          if (f && f.size > MAX_FILE_BYTES) overs.push(f);
        }
        function pack(fatal) {
          return { token: seq, entries: basics, good: [], failures: basics, totalPages: 0, totalBytes: totalBytes, fatal: fatal || '' };
        }
        if (!files.length) {
          return Promise.resolve(pack('还没有选择 PDF。下一步：点文件框多选 1~20 份 PDF，再点「开始处理」。细节：当前选择为空。'));
        }
        if (files.length > MAX_FILES) {
          return Promise.resolve(pack('一次最多 ' + MAX_FILES + ' 个 PDF，现在选了 ' + files.length + ' 个。下一步：分批处理（每批 ≤' + MAX_FILES + ' 个），或先合并/删除不需要的文件。细节：本批 ' + files.length + ' 个；没有读取任何文件。'));
        }
        if (overs.length) {
          var os = [];
          for (i = 0; i < overs.length; i++) os.push('「' + clip(overs[i].name, 60) + '」' + fmtSize(overs[i].size));
          return Promise.resolve(pack('单份文件超过 ' + fmtSize(MAX_FILE_BYTES) + '：' + os.join('、') + '。下一步：先用「PDF 拆分」或压缩工具把它变小，再重新选择。细节：单份上限 ' + fmtSize(MAX_FILE_BYTES) + '；没有读取任何文件。'));
        }
        if (totalBytes > MAX_TOTAL_BYTES) {
          return Promise.resolve(pack('本批合计 ' + fmtSize(totalBytes) + '，超过上限 ' + fmtSize(MAX_TOTAL_BYTES) + '。下一步：分批选择（每批合计 ≤300 MB），或先压缩/合并。细节：' + files.length + ' 个文件合计 ' + fmtSize(totalBytes) + '；没有读取任何文件。'));
        }
        return ensurePdf().then(function (lib) {
          var chain = Promise.resolve();
          for (i = 0; i < files.length; i++) (function (idx) {
            chain = chain.then(function () {
              return inspectOne(lib, files[idx], idx).then(function (en) {
                basics[idx] = en;
              }, function (e) {
                basics[idx].kind = 'read';
                basics[idx].why = hasCn(e && e.message) ? e.message
                  : '文件读取失败。下一步：重新选择一次；若仍失败，把文件复制到本地磁盘再试。细节：'
                    + clip((e && (e.message || e)) || '未知错误', 140);
              });
            });
          })(i);
          return chain.then(function () {
            var good = [], fails = [], pages = 0;
            for (i = 0; i < basics.length; i++) {
              if (basics[i].ok) { good.push(basics[i]); pages += basics[i].pages; }
              else fails.push(basics[i]);
            }
            var fatal = '';
            if (pages > MAX_TOTAL_PAGES) {
              fatal = '本批可处理文件合计 ' + grp(pages) + ' 页，超过上限 ' + grp(MAX_TOTAL_PAGES)
                + ' 页。下一步：分批处理（每批 ≤2000 页），或先用「PDF 拆分」拆出需要的页。细节：可处理 '
                + good.length + ' 个文件；没有生成任何输出。';
            }
            return { token: seq, entries: basics, good: good, failures: fails, totalPages: pages, totalBytes: totalBytes, fatal: fatal };
          });
        }, function (e) {
          return pack(hasCn(e && e.message) ? e.message
            : '读取 PDF 页数失败。下一步：刷新页面重试。细节：' + clip((e && (e.message || e)) || '未知错误', 140));
        }).then(null, function (e) {
          return pack(hasCn(e && e.message) ? e.message
            : '读取 PDF 页数失败。下一步：刷新页面重试。细节：' + clip((e && (e.message || e)) || '未知错误', 140));
        });
      }

      /* ---------- 合并 ---------- */
      function newDoc(lib) { return Promise.resolve(lib.PDFDocument.create()) }
      function drawIndex(pg, font, rows, lib) {
        var ink = lib.rgb(0.12, 0.2, 0.32), sub = lib.rgb(0.45, 0.52, 0.62), line = lib.rgb(0.76, 0.81, 0.88);
        pg.drawText('Merge index', { x: 48, y: 792, size: 18, font: font, color: ink });
        pg.drawText('NexTools - PDF batch process', { x: 48, y: 772, size: 9, font: font, color: sub });
        pg.drawRectangle({ x: 48, y: 762, width: 499, height: 0.8, color: line });
        pg.drawText('#', { x: 48, y: 742, size: 10, font: font, color: sub });
        pg.drawText('Source file', { x: 72, y: 742, size: 10, font: font, color: sub });
        pg.drawText('Start page', { x: 470, y: 742, size: 10, font: font, color: sub });
        var y = 720;
        for (var i = 0; i < rows.length; i++) {
          if (y < 90) break;
          var nm = fitText(font, safePdfText(rows[i].name), 10, 380);
          pg.drawText(String(rows[i].index), { x: 48, y: y, size: 10, font: font, color: ink });
          pg.drawText(nm, { x: 72, y: y, size: 10, font: font, color: ink });
          pg.drawText(String(rows[i].start), { x: 470, y: y, size: 10, font: font, color: ink });
          y -= 20;
        }
        pg.drawText('Standard font (WinAnsi) is used; non-Latin file names are shown as ?.', { x: 48, y: 60, size: 8, font: font, color: sub });
        pg.drawText('Full names are listed in the tool report.', { x: 48, y: 48, size: 8, font: font, color: sub });
      }
      function buildMergeReport(m, rows, outPages, outBytes, withIndex) {
        var a = [inputLines(m)];
        var fl = failureLines(m);
        if (fl) a.push(fl);
        var b = [sec('输出')];
        b.push(L('文件', 'merged.pdf · ' + grp(outPages) + ' 页 · ' + fmtSize(outBytes)));
        b.push(L('来源', rows.length + ' 份 PDF' + (withIndex ? ' + 1 页书签索引页（第 1 页）' : '') + ' · 按输入清单顺序拼接'));
        var starts = [];
        for (var i = 0; i < rows.length; i++) {
          starts.push((i + 1) + '. ' + clip(rows[i].name, 50) + ' → 第 ' + rows[i].start + ' 页（' + rows[i].pages + ' 页）');
        }
        b.push(L('起始页', starts.join('；')));
        if (withIndex) b.push(L('索引页字体', 'PDF 标准字体 Helvetica（WinAnsi）：非西文文件名在索引页显示为 ?，完整文件名以本报告与输入清单为准'));
        b.push(L('上限', '单批 20 个 · 单份 100 MB · 合计 300 MB · 页数合计 2000'));
        b.push(L('本机', 'pdf-lib 在浏览器内合并，文件不上传；点「下载 merged.pdf」保存'));
        a.push(b.join('\n'));
        if (rows.length < m.good.length) {
          a.push(sec('注意') + '\n  有 ' + (m.good.length - rows.length) + ' 份在合并阶段失败，已列在失败项里；输出只包含成功的 ' + rows.length + ' 份。');
        }
        return a.join('\n\n');
      }
      function runMerge(m) {
        var withIndex = !!(indexChk && indexChk.checked);
        setOut('正在合并 ' + m.good.length + ' 份 PDF…（本机解析，不上传）');
        return ensurePdf().then(function (lib) {
          return newDoc(lib).then(function (out) {
            var rows = [], start = withIndex ? 2 : 1;
            var chain = Promise.resolve();
            for (var i = 0; i < m.good.length; i++) (function (en) {
              chain = chain.then(function () {
                return lib.PDFDocument.load(en.bytes, { updateMetadata: false }).then(function (src) {
                  return out.copyPages(src, src.getPageIndices()).then(function (pages) {
                    for (var k = 0; k < pages.length; k++) out.addPage(pages[k]);
                    rows.push({ index: en.index, name: en.name, start: start, pages: en.pages });
                    start += en.pages;
                    en.ok = true;
                    en.kind = '';
                    en.why = '';
                  });
                }).then(null, function (e) {
                  var c = classify(e, lib);
                  en.ok = false;
                  en.kind = 'merge';
                  en.why = hasCn(e && e.message) ? '合并失败：' + e.message : c.why;
                });
              });
            })(m.good[i]);
            return chain.then(function () {
              if (!rows.length) throw cnError(noUsable(m));
              if (withIndex) {
                return out.embedFont(lib.StandardFonts.Helvetica).then(function (font) {
                  var pg = out.insertPage(0);
                  drawIndex(pg, font, rows, lib);
                });
              }
            }).then(function () {
              return out.save();
            }).then(function (bytes) {
              var u8 = bytesOf(bytes);
              outBlob = new Blob([u8], { type: 'application/pdf' });
              outName = 'merged.pdf';
              var big = u8.length >= 50 * MB;
              bindDownload(outName, function () { return outBlob; });
              setOut(buildMergeReport(m, rows, out.getPageCount(), u8.length, withIndex)
                + (big ? '\n\n' + sec('提示') + '\n  输出 50 MB 以上，下载与打开会稍慢；若浏览器标签页内存吃紧，可分批合并。' : ''));
            });
          });
        });
      }

      /* ---------- 逐份水印 ---------- */
      function readWmOptions() {
        var text = String(textInput ? textInput.value : '').replace(/[\r\n\t]+/g, ' ').trim();
        if (!text) {
          setOut('✗ 水印文字是空的。下一步：填 1~120 个字符（如 CONFIDENTIAL），再点「开始处理」。细节：空白文字画不出可见水印。');
          return null;
        }
        if (text.length > 120) {
          setOut('✗ 水印文字太长：最多 120 个字符，现在有 ' + text.length + ' 个。下一步：删到 120 个字符以内再试。细节：过长的文字会超出页面，且标准字体宽度计算更慢。');
          return null;
        }
        var bad = null, i, c;
        for (i = 0; i < text.length; i++) {
          c = text.charCodeAt(i);
          if (c < 32 || c > 255) { bad = text.charAt(i); break; }
        }
        if (bad) {
          setOut('✗ 水印文字含中文/emoji/特殊字符：PDF 标准字体 Helvetica 只支持 WinAnsi（西文）字符，画不出来。'
            + '下一步：把水印改成英文/数字（如 DRAFT、INTERNAL），或先把页面转成图片再用「图片加水印」。细节：字符「'
            + bad + '」（U+' + ('0000' + c.toString(16).toUpperCase()).slice(-4) + '）超出 WinAnsi。');
          return null;
        }
        var size = Number(String(sizeInput ? sizeInput.value : '').trim());
        if (!isFinite(size) || Math.floor(size) !== size || size < 8 || size > 200) {
          setOut('✗ 水印字号不对：要填 8~200 的整数。下一步：改成 48 之类的整数再试。细节：当前值是「'
            + clip(sizeInput ? sizeInput.value : '', 20) + '」。');
          return null;
        }
        var op = Number(opacitySel ? opacitySel.value : 0.3);
        if (!isFinite(op) || op < 0.05 || op > 1) {
          setOut('✗ 水印透明度不对：要在 5%~100% 之间。下一步：重新选一个透明度。细节：当前值是「'
            + clip(opacitySel ? opacitySel.value : '', 20) + '」。');
          return null;
        }
        var rotate = Number(rotateSel ? rotateSel.value : 45);
        if (rotate !== 0 && rotate !== 45 && rotate !== -45) {
          setOut('✗ 水印旋转只支持 0°、45°、-45°。下一步：重新选一个角度。细节：当前值是「'
            + clip(rotateSel ? rotateSel.value : '', 20) + '」。');
          return null;
        }
        var color = colorSel ? colorSel.value : 'gray';
        var colorName = color === 'white' ? '白' : color === 'black' ? '黑' : '灰';
        return { text: text, size: size, opacity: op, rotate: rotate, color: color, colorName: colorName, wide: false };
      }
      function drawWatermark(page, font, opt, lib, pageNo) {
        var w = page.getWidth(), h = page.getHeight();
        var tw = font.widthOfTextAtSize(opt.text, opt.size);
        if (tw > w * 1.15) opt.wide = true;
        var rad = opt.rotate * Math.PI / 180;
        var x = w / 2 - (tw / 2) * Math.cos(rad);
        var y = h / 2 - (tw / 2) * Math.sin(rad) - opt.size * 0.35;
        var color = opt.color === 'white' ? lib.rgb(1, 1, 1)
          : opt.color === 'black' ? lib.rgb(0, 0, 0) : lib.rgb(0.45, 0.45, 0.45);
        try {
          page.drawText(opt.text, {
            x: x, y: y, size: opt.size, font: font, color: color,
            opacity: opt.opacity, rotate: lib.degrees(opt.rotate)
          });
        } catch (e) {
          var msg = hasCn(e && e.message) ? e.message : H.errText(e);
          throw cnError('第 ' + pageNo + ' 页的水印画不出来。下一步：把水印改成英文/数字，或调小字号后重新处理。细节：'
            + clip(msg, 160));
        }
      }
      function uniqueName(name, used) {
        var base = String(name || 'file.pdf'), ext = '', dot = base.lastIndexOf('.');
        if (dot > 0) { ext = base.slice(dot); base = base.slice(0, dot); }
        var n = base + ext, k = 2;
        while (used[n]) { n = base + '-' + k + ext; k++; }
        used[n] = true;
        return n;
      }
      function buildWatermarkReport(m, done, outBytes, opt, totalPages) {
        var a = [inputLines(m)];
        var fl = failureLines(m);
        if (fl) a.push(fl);
        var b = [sec('输出')];
        b.push(L('文件', 'watermarked-' + done.length + '.zip · ' + done.length + ' 份 PDF · ' + grp(totalPages) + ' 页 · ' + fmtSize(outBytes)));
        var items = [];
        for (var i = 0; i < done.length; i++) {
          items.push((i + 1) + '. ' + clip(done[i].zipName, 60) + '（' + done[i].pages + ' 页 · ' + fmtSize(done[i].bytes) + '）'
            + (done[i].zipName !== done[i].orig ? ' · 原文件名重复，已改名；原文件名：' + clip(done[i].orig, 60) : ''));
        }
        b.push(L('压缩包内容', items.join('；')));
        b.push(L('水印参数', '文字「' + clip(opt.text, 60) + '」· 字号 ' + opt.size + ' · 透明度 '
          + Math.round(opt.opacity * 100) + '% · 旋转 ' + opt.rotate + '° · 颜色 ' + opt.colorName));
        if (opt.wide) b.push(L('提示', '水印宽度超过部分页面宽度，边缘可能被裁切。下一步：调小字号或缩短文字。'));
        if (opt.color === 'white') b.push(L('提示', '白色水印适合深色底图/扫描件；白底页面上几乎看不见，属正常现象。'));
        b.push(L('上限', '单批 20 个 · 单份 100 MB · 合计 300 MB · 页数合计 2000'));
        b.push(L('本机', 'pdf-lib + JSZip 在浏览器内完成，文件不上传；点「下载 watermarked-' + done.length + '.zip」保存'));
        a.push(b.join('\n'));
        return a.join('\n\n');
      }
      function runWatermark(m) {
        var opt = readWmOptions();
        if (!opt) return Promise.resolve();
        setOut('正在给 ' + m.good.length + ' 份 PDF 逐页加水印…（本机处理，不上传）');
        return ensurePdf().then(function (lib) {
          return ensureZip().then(function (Z) {
            var zip = new Z();
            var done = [], used = {}, totalPages = 0;
            var chain = Promise.resolve();
            for (var i = 0; i < m.good.length; i++) (function (en) {
              chain = chain.then(function () {
                return lib.PDFDocument.load(en.bytes, { updateMetadata: false }).then(function (doc) {
                  return doc.embedFont(lib.StandardFonts.Helvetica).then(function (font) {
                    var pages = doc.getPages();
                    for (var k = 0; k < pages.length; k++) drawWatermark(pages[k], font, opt, lib, k + 1);
                    return doc.save().then(function (bytes) {
                      var u8 = bytesOf(bytes);
                      var zipName = uniqueName(en.name, used);
                      zip.file(zipName, u8);
                      done.push({ zipName: zipName, orig: en.name, pages: pages.length, bytes: u8.length });
                      totalPages += pages.length;
                      en.ok = true;
                      en.kind = '';
                      en.why = '';
                    });
                  });
                }).then(null, function (e) {
                  var c = classify(e, lib);
                  en.ok = false;
                  en.kind = 'watermark';
                  en.why = hasCn(e && e.message) ? '水印失败：' + e.message : c.why;
                });
              });
            })(m.good[i]);
            return chain.then(function () {
              if (!done.length) throw cnError(noUsable(m));
              return zip.generateAsync({ type: 'blob' }).then(function (b) {
                zipBlob = b;
                outBlob = b;
                outName = 'watermarked-' + done.length + '.zip';
                bindDownload(outName, function () { return zipBlob; });
                setOut(buildWatermarkReport(m, done, b.size, opt, totalPages));
              });
            });
          });
        });
      }

      /* ---------- 选择与运行 ---------- */
      resetDownload();
      setMode();
      setOut('选好 PDF 再点「开始处理」。\n'
        + '· 合并：按列表顺序拼成一个 merged.pdf；勾选「加书签索引页」会在开头插入一页，列出每份文件名与起始页。\n'
        + '· 逐份水印：每份 PDF 的每一页加文字水印，结果打包成 watermarked-N.zip，包内保留原文件名。\n'
        + '全程本机：pdf-lib 读页数/合并/加水印，JSZip 打包，文件不上传。');

      if (modeSel) {
        modeSel.onchange = function () {
          setMode();
          resetDownload();
          if (meta && !meta.fatal) setOut(overview(meta));
        };
      }
      if (fileInput) {
        fileInput.onchange = function () {
          var arr = Array.prototype.slice.call(fileInput.files || []);
          meta = null;
          resetDownload();
          renderList(null);
          if (!arr.length) {
            setOut('还没有选择 PDF。下一步：点文件框多选 1~20 份 PDF，再点「开始处理」。细节：当前选择为空。');
            return;
          }
          inspectSeq++;
          var seq = inspectSeq;
          inspectToken = seq;
          setOut('正在读取 ' + arr.length + ' 个文件的页数…（pdf-lib 在本机解析，文件不出浏览器）');
          inspectPromise = inspect(arr, seq);
          inspectPromise.then(function (m) {
            if (seq !== inspectSeq) return;
            meta = m;
            renderList(m);
            if (m.fatal) setOut('✗ ' + m.fatal);
            else setOut(overview(m));
          }, function (e) {
            if (seq === inspectSeq) showFatal(e, null);
          });
        };
      }

      H.bind(el, function () {
        if (busy) {
          setOut('正在处理中…请等这一轮跑完再点。');
          return;
        }
        var files = Array.prototype.slice.call((fileInput && fileInput.files) || []);
        if (!files.length) {
          showFatal(cnError('还没有选择 PDF。下一步：点文件框多选 1~20 份 PDF，再点「开始处理」。细节：当前选择为空。'), null);
          return;
        }
        busy = true;
        var seq = inspectSeq;
        var start;
        if (meta && meta.token === seq && meta.entries.length === files.length) {
          start = Promise.resolve(meta);
        } else if (inspectPromise && inspectToken === seq) {
          start = inspectPromise;
        } else {
          inspectSeq++;
          seq = inspectSeq;
          inspectToken = seq;
          inspectPromise = inspect(files, seq);
          start = inspectPromise;
        }
        return start.then(function (m) {
          meta = m;
          renderList(m);
          if (m.fatal) { setOut('✗ ' + m.fatal); return null; }
          if (!m.good.length) { setOut(noUsable(m)); return null; }
          var mode = modeSel ? modeSel.value : 'merge';
          return mode === 'watermark' ? runWatermark(m) : runMerge(m);
        }).then(function () {
          busy = false;
        }, function (e) {
          busy = false;
          showFatal(e, meta);
        });
      });
    }
  });
})();
