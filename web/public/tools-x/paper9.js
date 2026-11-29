/* NexTools 门户 · 分组 paper9
 * 补 TOOLS.md ㉑ 第一行「全工具一键导出（JSON/CSV/MD/PDF/PNG）」里 PDF/PNG 那一半：
 * 门户里各工具自己出 txt/csv，但没有「把任意一段文本排成 PDF / 图片」的通用出口，这里补两个。
 *
 * 出图路线与 tools-x/media.js 的『田字格米字格字帖』『空白表格纸』完全一致：
 *   文字 → canvas 逐页位图 → canvas.toBlob('image/png') → pdf-lib embedPng → addPage → save。
 * 绝不用 pdf-lib 的 drawText 画中文：那份内置标准字体只有 WinAnsi 字形，实测直接抛
 *   `WinAnsi cannot encode "价"`（本站 Excel/PPT 转 PDF 翻过车，_core.js 的 BMSG 表里也记着这条）。
 * 中文能出的代价就是「页内是位图」，所以报告里如实写明文字不可选中、不可检索。
 *
 * 单位口径：px = mm ÷ 25.4 × dpi（DPI 默认 150，A4 竖排 = 1240×1754 px）；pt = mm ÷ 25.4 × 72。
 * 写法：ES5（var / function / 字符串拼接），只依赖 H 层与本站 vendor，不引 CDN、不外链、不改 tools.html。
 */
(function () {
  var H = (window.__nexH || {});
  if (!H.def) return;

  var KB = 1024, MB = KB * KB;
  var PDF_LIB_JS = 'vendor/pdf-lib.min.js';
  var ZIP_JS = 'vendor/jszip.min.js';
  var FAMILY = 'system-ui,-apple-system,"PingFang SC","Hiragino Sans GB","Microsoft YaHei","Noto Sans CJK SC",sans-serif';
  var MAX_TEXT_PDF = 60000;    // 工具 1 单次文本上限
  var MAX_TEXT_IMG = 20000;    // 工具 2 单次文本上限
  var MAX_PDF_PAGES = 40;      // 工具 1 页数上限
  var MAX_IMG_PAGES = 20;      // 工具 2 张数上限
  var MAX_PDF_PT = 14400;      // PDF 规范里 MediaBox 单边惯用上限（点）
  var TAB_STOP = 4;            // 制表符按 4 个半角列展开（中日韩字符算 2 列）

  /* ---------- 显示层（与本仓其他分组同一口径） ---------- */
  function sec(t) { return '【' + t + '】' }
  function L(k, v) { return '  ' + k + '：' + v }
  function grp(n) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',') }
  function fmtSize(b) {
    if (b == null || !isFinite(Number(b))) return '—';
    b = Number(b);
    if (b >= MB) return (b / MB).toFixed(2) + ' MB';
    if (b >= KB) return (b / KB).toFixed(1) + ' KB';
    return Math.round(b) + ' B';
  }
  function mpx(w, h) { return (w * h / 1e6).toFixed(2) + ' Mpx' }
  function clip(s, n) {
    s = String(s == null ? '' : s);
    return s.length > n ? s.slice(0, n) + '…' : s;
  }
  function r2(v) { return Math.round(v * 100) / 100 }
  function cn(m) { return new Error(m) }

  /* ---------- 控件读取（DOM 顺序即 samples 数组顺序：文本 → 页宽 → 字号 → 行距 → 边距 → DPI → 版式 → 勾选） ---------- */
  function nums(el) { return Array.prototype.slice.call(el.querySelectorAll('.tool-num')) }
  function sels(el) { return Array.prototype.slice.call(el.querySelectorAll('.tool-sel')) }
  function chks(el) { return Array.prototype.slice.call(el.querySelectorAll('input[type=checkbox]')) }
  function chk(el, i, dflt) {
    var c = chks(el)[i];
    return c ? !!c.checked : !!dflt;
  }
  function numAt(el, i, name, lo, hi, dflt, isFloat) {
    var box = nums(el)[i];
    if (!box) throw cn('界面上没有「' + name + '」这个输入框。下一步：刷新本页再进来一次。');
    var raw = String(box.value == null ? '' : box.value).trim();
    if (!raw) throw cn('「' + name + '」是空的。下一步：填 ' + lo + '~' + hi + '（默认 ' + dflt + '）。');
    var v = Number(raw);
    if (!isFinite(v)) throw cn('「' + name + '」读不出数字，现在是「' + raw + '」。下一步：只填数字，别带单位或全角字符。');
    if (v < lo) throw cn('「' + name + '」不能小于 ' + lo + '，现在是 ' + v + '。下一步：调回 ' + lo + '~' + hi + ' 再试。');
    if (v > hi) throw cn('「' + name + '」不能大于 ' + hi + '，现在是 ' + v + '。下一步：改小一点，再大要么排不出内容要么撑破画布。');
    return isFloat ? v : Math.round(v);
  }
  function textOf(el, max) {
    var box = el.querySelector('textarea.tool-in');
    if (!box) throw cn('界面上没有文本框。下一步：刷新本页再进来一次。');
    var v = String(box.value == null ? '' : box.value);
    if (!v.replace(/\s/g, '')) throw cn('文本是空的（只有空格、空行或制表符也算空）。下一步：粘贴一段文字，或点上面的「填入示例」先跑一遍看效果。');
    if (v.length > max) throw cn('文本 ' + grp(v.length) + ' 字符，超过单次 ' + grp(max) + ' 字符上限（排版后的行数 × 页数都要留在本机内存里）。下一步：按段落切几批分别生成，PDF 再用「PDF 页面整理」合并成一个文件。');
    return v;
  }

  /* ---------- 单位换算 ---------- */
  function mmToPx(mm, dpi) { return mm / 25.4 * dpi }
  function ptToPx(pt, dpi) { return pt / 72 * dpi }
  function mmToPt(mm) { return mm / 25.4 * 72 }

  /* ---------- 画布 ---------- */
  function isMobileish() {
    try {
      var ua = String((window.navigator && navigator.userAgent) || '');
      if (/Android|iPhone|iPad|iPod|iOS|Mobile|Silk|Windows Phone|Harmony/i.test(ua)) return true;
      return !!(navigator.maxTouchPoints && navigator.maxTouchPoints > 1 && window.innerWidth && window.innerWidth < 1100);
    } catch (e) { return false }
  }
  function canvasLim() {
    // 移动端浏览器对单块画布更抠（iOS Safari 老机型约 4~5 Mpx 就给不出像素），这里按保守值挡在前面，
    // 免得等到 toBlob 静默返回 null 才知道失败。
    return isMobileish()
      ? { side: 8192, area: 4 * MB, tag: '移动端' }
      : { side: 16384, area: 16 * MB, tag: '桌面端' };
  }
  function checkCanvas(w, h, what) {
    var lim = canvasLim();
    if (w > lim.side || h > lim.side || w * h > lim.area) {
      throw cn((what || '画布') + ' ' + grp(w) + '×' + grp(h) + ' px（' + mpx(w, h) + '）超出' + lim.tag
        + '浏览器的画布上限（单边 ' + grp(lim.side) + ' px、总面积约 ' + (lim.area / 1e6).toFixed(1) + ' Mpx）。'
        + '下一步：降低 DPI 或字号，或改用分页模式（每页尺寸小得多）再来一次。');
    }
  }
  function newCanvas(w, h, what) {
    checkCanvas(w, h, what);
    var cv = document.createElement('canvas');
    cv.width = w; cv.height = h;
    var ctx = cv.getContext && cv.getContext('2d');
    if (!ctx) throw cn('当前环境拿不到 Canvas 2D 上下文，文字排不出来。下一步：换 Chrome／Edge／Firefox 新版，或关闭「禁止绘制 canvas」的隐私设置后重试。');
    return { cv: cv, ctx: ctx };
  }
  function blobFrom(cv, type) {
    if (!cv.toBlob) throw cn('当前浏览器不支持 canvas.toBlob，导不出 PNG。下一步：换现代浏览器；要看排版报告可以先点「生成」。');
    return new Promise(function (res, rej) {
      cv.toBlob(function (b) {
        if (!b) rej(cn('画布导出 PNG 失败（浏览器给了空对象，多半是尺寸超上限或内存不足）。下一步：降低 DPI／字号，或勾选按页切分后重来。'));
        else res(b);
      }, type);
    });
  }

  /* ---------- 排版引擎（逐字 / 逐词换行） ---------- */
  var CJK_RE = /[\u1100-\u11FF\u2E80-\u2EFF\u3000-\u303F\u3040-\u30FF\u3100-\u312F\u3131-\u318E\u3190-\u319F\u31A0-\u31BF\u31F0-\u31FF\u3400-\u4DBF\u4E00-\u9FFF\uA000-\uA4CF\uAC00-\uD7A3\uF900-\uFAFF\uFE10-\uFE19\uFE30-\uFE6F\uFF00-\uFF60\uFFE0-\uFFE6]/;
  function isCJK(ch) { return CJK_RE.test(ch) }

  // 制表符按列展开：中日韩算 2 列，其余算 1 列，够不到下一站就不动（站距 TAB_STOP）
  function expandTabs(line, stop) {
    if (line.indexOf('\t') < 0) return line;
    var o = '', col = 0;
    for (var i = 0; i < line.length; i++) {
      var c = line.charAt(i);
      if (c === '\t') {
        var n = stop - (col % stop);
        if (!(n > 0)) n = stop;
        for (var k = 0; k < n; k++) o += ' ';
        col += n;
        continue;
      }
      o += c;
      col += isCJK(c) ? 2 : 1;
    }
    return o;
  }

  // 源文本 → 段落数组（这里「段落」= 一个源行，换行是硬换行，不做软换行合并）
  function prep(raw, keepAlign) {
    var s0 = String(raw == null ? '' : raw);
    var st = { srcLines: 0, crlf: 0, cr: 0, tabs: 0, wsRuns: 0, blankFold: 0, leadStrip: 0, leadBlank: 0, trailBlank: 0 };
    st.crlf = (s0.match(/\r\n/g) || []).length;
    st.cr = (s0.match(/\r(?!\n)/g) || []).length;
    var src = s0.replace(/\r\n?/g, '\n').split('\n');
    st.srcLines = src.length;
    var out = [], blankSeen = false;
    for (var i = 0; i < src.length; i++) {
      var line = src[i];
      st.tabs += (line.match(/\t/g) || []).length;
      line = expandTabs(line, TAB_STOP);
      if (!keepAlign) {
        st.wsRuns += (line.match(/ {2,}/g) || []).length;
        line = line.replace(/ {2,}/g, ' ');
        if (/^ /.test(line)) st.leadStrip++;
        line = line.replace(/^ +/, '').replace(/ +$/, '');
      } else {
        line = line.replace(/ +$/, '');
      }
      if (line === '') {
        if (!out.length) { st.leadBlank++; continue }
        if (blankSeen) { st.blankFold++; continue }
        out.push(''); blankSeen = true;
        continue;
      }
      out.push(line); blankSeen = false;
    }
    while (out.length && out[out.length - 1] === '') { out.pop(); st.trailBlank++ }
    return { paras: out, st: st };
  }

  // 断行单元：一个中日韩字 = 一个 token（逐字断），一串非空白非中日韩 = 一个词（整词断）
  function tokensOf(s) {
    var out = [], i = 0, n = s.length;
    while (i < n) {
      var c = s.charAt(i);
      if (/\s/.test(c)) {
        var j = i;
        while (j < n && /\s/.test(s.charAt(j))) j++;
        out.push({ k: 'sp', s: s.slice(i, j) });
        i = j; continue;
      }
      if (isCJK(c)) { out.push({ k: 'cjk', s: c }); i++; continue }
      var q = i;
      while (q < n && !/\s/.test(s.charAt(q)) && !isCJK(s.charAt(q))) q++;
      out.push({ k: 'word', s: s.slice(i, q) });
      i = q;
    }
    return out;
  }

  function makeMeas(ctx, fontPx) {
    var cache = {};
    return function (s) {
      var one = s.length === 1;
      if (one && cache[s] != null) return cache[s];
      var w = NaN;
      try {
        var m = ctx.measureText(s);
        if (m && isFinite(m.width)) w = m.width;
      } catch (e) { w = NaN }
      // 桩环境或字体度量为 0 时按半个 em 估宽：宁可多估，也不让一行撑破版心
      if (!isFinite(w) || w <= 0) w = s.length * fontPx * 0.5;
      if (one) cache[s] = w;
      return w;
    };
  }

  function wrapParagraph(para, meas, P, ws) {
    var toks = tokensOf(para), lines = [], parts = [], pw = 0, ind = P.indentPx;
    function emit() {
      lines.push({ t: parts.join(''), ind: ind });
      parts = []; pw = 0; ind = 0;
    }
    for (var i = 0; i < toks.length; i++) {
      var tk = toks[i], w = meas(tk.s), avail = P.contentW - ind;
      if (tk.k === 'sp') {
        if (i === 0 && P.keepLead) { parts.push(tk.s); pw += w; continue }   // 保留对齐模式下段首空格算内容
        if (parts.length && pw + w <= avail) { parts.push(tk.s); pw += w }
        else ws.spDropped++;
        continue;
      }
      if (w <= avail) { parts.push(tk.s); pw += w; continue }
      if (parts.length) {
        emit(); ws.breaks++; avail = P.contentW;
        if (w <= avail) { parts.push(tk.s); pw += w; continue }
      }
      if (w > P.contentW) {
        ws.oversize++;
        if (tk.s.length > ws.oversizeMax) { ws.oversizeMax = tk.s.length; ws.oversizeSample = tk.s }
      }
      for (var q = 0; q < tk.s.length; q++) {
        var ch = tk.s.charAt(q), cw = meas(ch), a2 = P.contentW - ind;
        if (parts.length && pw + cw > a2) { emit(); ws.breaks++ }
        parts.push(ch); pw += cw;
      }
    }
    if (parts.length) emit();
    if (!lines.length) lines.push({ t: '', ind: 0 });
    return lines;
  }

  function wrapAll(paras, meas, P) {
    var lines = [], ws = { breaks: 0, oversize: 0, oversizeMax: 0, oversizeSample: '', spDropped: 0 };
    for (var i = 0; i < paras.length; i++) {
      if (paras[i] === '') { lines.push({ t: '', ind: 0 }); continue }
      var one = wrapParagraph(paras[i], meas, { contentW: P.contentW, indentPx: (i === 0 ? 0 : P.indentPx), keepLead: P.keepLead }, ws);
      for (var k = 0; k < one.length; k++) lines.push(one[k]);
    }
    if (!lines.length) lines.push({ t: '', ind: 0 });
    return { lines: lines, ws: ws };
  }

  function chunk(lines, perPage) {
    var pages = [];
    for (var i = 0; i < lines.length; i += perPage) pages.push({ start: i, count: Math.min(perPage, lines.length - i) });
    if (!pages.length) pages.push({ start: 0, count: 0 });
    return pages;
  }

  // 共用的排版报告段（数字全部来自上面实测的统计对象，不套模板）
  function typeSection(raw, pr, ws, lines) {
    var chars = raw.length, nonWs = raw.replace(/\s/g, '').length;
    var spPct = chars ? ((chars - nonWs) * 100 / chars).toFixed(1) : '0.0';
    var o = [
      sec('排版统计'),
      L('字符数', grp(chars) + '（含空白）｜去掉空白后 ' + grp(nonWs) + '｜空白占 ' + spPct + '%'),
      L('源行数', grp(pr.st.srcLines) + ' 行（换行按硬换行处理：一个源行就是一个段，不做跨行合并）'),
      L('排版后行数', grp(lines.length) + ' 行（版心宽度下实际占的行位，含空行）'),
      L('换行切断', grp(ws.breaks) + ' 处（一行排不下提前断到下一行）'),
      L('行首丢弃空格', grp(ws.spDropped) + ' 处（断行后不该留在行首的空白）')
    ];
    if (ws.oversize) {
      o.push(L('超长不可断行', ws.oversize + ' 个 token 比整幅版心还宽，已逐字符硬切；最长一个 ' + ws.oversizeMax + ' 字符：' + clip(ws.oversizeSample, 60)));
    } else {
      o.push(L('超长不可断行', '0 个（最长的英文词／URL 都能整段放进版心，没出现硬切）'));
    }
    o.push(L('空白处理', '制表符展开 ' + pr.st.tabs + ' 处（站距 ' + TAB_STOP + ' 列）｜连续空格折叠 ' + pr.st.wsRuns + ' 处｜连续空行折叠 ' + pr.st.blankFold + ' 处｜行首缩进清除 ' + pr.st.leadStrip + ' 行｜段首空行丢弃 ' + pr.st.leadBlank + ' 行｜段尾空行丢弃 ' + pr.st.trailBlank + ' 行'));
    if (pr.st.crlf || pr.st.cr) {
      o.push(L('换行符', 'CRLF ' + pr.st.crlf + ' 处、孤立 CR ' + pr.st.cr + ' 处，已全部按 LF 处理'));
    } else {
      o.push(L('换行符', '全文只有 LF，没有 CRLF／孤立 CR 需要归一'));
    }
    return o;
  }

  function boundaryLines(extra) {
    var lim = canvasLim();
    var base = [
      '· 不做字体子集化，也不嵌入任何 TTF／OTF：PDF 里没有字体对象，只有 PNG 位图。',
      '· 不是排版引擎：没有两端对齐、没有避头点（禁则）处理、没有孤行寡行控制、没有分栏与图文混排；'
      + '缩进只有「首行缩进两字宽」这一档，且第一段顶格。',
      '· 画布按' + lim.tag + '上限挡在前面：单边 ' + grp(lim.side) + ' px、面积约 ' + (lim.area / 1e6).toFixed(1) + ' Mpx，超了直接拒绝（浏览器这时会给不出像素）。'
    ];
    return base.concat(extra || []);
  }

  /* ---------- pdf-lib：位图页 → PDF（写法照抄 media.js 的 pdfFromPages，全部走 Promise 链） ---------- */
  function pdfFromPages(pages, PL) {
    // 本打包里的 pdf-lib 工厂方法也返回 Promise，直接当对象用会拿到 Promise，真点工具时才炸
    return Promise.resolve(PL.PDFDocument.create()).then(function (d) {
      var chain = Promise.resolve();
      pages.forEach(function (p) {
        chain = chain.then(function () {
          return blobFrom(p.cv, 'image/png')
            .then(function (b) { return b.arrayBuffer() })
            .then(function (ab) { return d.embedPng(new Uint8Array(ab)) })
            .then(function (img) {
              var pg = d.addPage([p.wpt, p.hpt]);
              pg.drawImage(img, { x: 0, y: 0, width: p.wpt, height: p.hpt });
              p.cv.width = 0; p.cv.height = 0;   // 尽早放掉位图，40 页 A4 常驻内存太吃紧
            });
        });
      });
      return chain.then(function () { return d.save() });
    });
  }

  /* ---------- 逐页绘制（工具 1 与工具 2 共用同一套排版与绘制代码） ---------- */
  function renderPage(page, G) {
    var lines = G.lines, W = G.w, Hpx = G.h;
    var c = newCanvas(W, Hpx, G.what);
    var ctx = c.ctx;
    if (G.bg) { ctx.fillStyle = G.bg; ctx.fillRect(0, 0, W, Hpx) }
    ctx.textBaseline = 'top';
    ctx.textAlign = 'left';
    ctx.font = G.fontPx + 'px ' + FAMILY;
    ctx.fillStyle = G.ink;
    var y = G.marPx;
    for (var i = 0; i < page.count; i++) {
      var ln = lines[page.start + i];
      if (ln && ln.t) ctx.fillText(ln.t, G.marPx + ln.ind, y);
      y += G.lineH;
    }
    if (G.footer) {
      ctx.font = G.smallPx + 'px ' + FAMILY;
      ctx.fillStyle = G.dim;
      ctx.textAlign = 'center';
      ctx.fillText(G.footer(page.index, page.total), Math.round(W / 2), Hpx - G.marPx - G.smallPx - 2);
      ctx.textAlign = 'left';
    }
    return c.cv;
  }

  /* ================= 工具 1：文本转 PDF ================= */
  var PAPER = {
    a4p: [210, 297, 'A4 竖排'],
    a4l: [297, 210, 'A4 横排'],
    letter: [215.9, 279.4, 'Letter 竖排'],
    phone: [127, 0, '手机长图式单页（高度由行数决定）']
  };

  H.def('文本转 PDF', '文档处理', '把任意文本按字号行距边距排成多页 PDF，中文可排', '▥', {
    title: '文本转 PDF（Canvas 逐页排版 → pdf-lib 位图合成）',
    samples: [
      'NexTools 本地优先工具箱：把任意一段文本排成可打印的 PDF。\n\nEnglish paragraph that has to wrap by words, plus a long link like https://example.com/a/very/long/path/that/does/not/break/easily/and/must/be/split/hard/inside/the/text/area/ok\n中文按逐字换行，标点会跟着字走，本工具不做避头点。',
      '210', '11', '1.6', '20', '150'
    ],
    sampleSel: ['A4 竖排'],
    mount: function (el) {
      el.innerHTML = '<textarea class="tool-in" rows="9" placeholder="粘贴要排版的文本：中文逐字换行、英文按词换行、超长 URL 逐字符硬切" aria-label="待排版文本"></textarea>'
        + '<div class="tool-bar">'
        + '<label class="tool-lbl">页宽 <input class="tool-num" type="number" step="0.1" min="50" max="400" value="210" style="width:88px"> mm</label>'
        + '<label class="tool-lbl">字号 <input class="tool-num" type="number" min="6" max="48" value="11" style="width:70px"> pt</label>'
        + '<label class="tool-lbl">行距 <input class="tool-num" type="number" step="0.1" min="1" max="4" value="1.6" style="width:72px"> 倍</label>'
        + '<label class="tool-lbl">边距 <input class="tool-num" type="number" min="0" max="60" value="20" style="width:70px"> mm</label>'
        + '<label class="tool-lbl">DPI <input class="tool-num" type="number" min="72" max="300" value="150" style="width:78px"></label>'
        + '<label class="tool-lbl">版式 <select class="tool-sel"><option value="a4p" selected>A4 竖排</option><option value="a4l">A4 横排</option><option value="letter">Letter 竖排</option><option value="phone">手机长图式单页</option></select></label>'
        + '<label class="tool-lbl"><input type="checkbox" class="tool-c1" checked> 页脚页码</label>'
        + '<label class="tool-lbl"><input type="checkbox" class="tool-c2" checked> 首行缩进两字</label>'
        + '<label class="tool-lbl"><input type="checkbox" class="tool-c3"> 保留空格与制表符对齐（关掉连续空白折叠）</label>'
        + '<button class="primary tool-run">生成 PDF</button><button class="tool-copy">复制排版报告</button><button class="tool-dl">下载 PDF</button>'
        + '</div><pre class="tool-out"></pre>';

      // 切版式顺手回填页宽，免得选完 A4 还是 210 的横排宽度
      var sel = sels(el)[0];
      if (sel) {
        sel.onchange = function () {
          var p = PAPER[sel.value], box = nums(el)[0];
          if (p && box) box.value = String(p[0]);
        };
      }

      var bytesOut = null, lastReport = '';

      H.bind(el, function () {
        var raw = textOf(el, MAX_TEXT_PDF);
        bytesOut = null; lastReport = '';

        var mode = sels(el)[0].value;
        var paper = PAPER[mode];
        if (!paper) throw cn('版式认不出来（' + clip(mode, 20) + '）。下一步：重新选一次版式。');
        var wmm = numAt(el, 0, '页宽', 50, 400, paper[0], true);
        var fpt = numAt(el, 1, '字号', 6, 48, 11, false);
        var lh = numAt(el, 2, '行距', 1, 4, 1.6, true);
        var mar = numAt(el, 3, '边距', 0, 60, 20, false);
        var dpi = numAt(el, 4, 'DPI', 72, 300, 150, false);
        var useFooter = chk(el, 0, true), indentOn = chk(el, 1, true), keepAlign = chk(el, 2, false);
        var single = mode === 'phone';
        var hmm = paper[1];

        var fontPx = Math.max(1, Math.round(ptToPx(fpt, dpi)));
        var lineH = Math.max(1, Math.round(fontPx * lh));
        var smallPx = Math.max(8, Math.round(fontPx * 0.85));
        var marPx = Math.round(mmToPx(mar, dpi));
        var W = Math.max(1, Math.round(mmToPx(wmm, dpi)));
        var footReserve = useFooter ? smallPx + 8 : 0;
        var contentW = W - marPx * 2;
        if (contentW < fontPx * 2) {
          throw cn('页宽 ' + wmm + ' mm 在 ' + dpi + ' dpi 下只有 ' + W + ' px，扣掉左右各 ' + marPx + ' px 边距后版心只剩 '
            + contentW + ' px，连两个字（字号 ' + fontPx + ' px）都排不下。下一步：把边距降到 ' + Math.max(0, Math.floor((W - fontPx * 2) / 2))
            + ' px 以下，或加大页宽／缩小字号。');
        }
        var indentPx = indentOn ? fontPx * 2 : 0;
        if (contentW - indentPx < fontPx) {
          throw cn('勾了「首行缩进两字」后可用宽度只剩 ' + (contentW - indentPx) + ' px（字号 ' + fontPx + ' px），首行一个字都排不下。'
            + '下一步：取消首行缩进，或减小字号／边距、加大页宽。');
        }

        // 1) 排版（同步）
        var mc = newCanvas(Math.min(W, 512), Math.min(Math.max(32, lineH * 2), 512), '排版度量画布');
        mc.ctx.font = fontPx + 'px ' + FAMILY;
        var meas = makeMeas(mc.ctx, fontPx);
        var pr = prep(raw, keepAlign);
        var wrapped = wrapAll(pr.paras, meas, { contentW: contentW, indentPx: indentPx, keepLead: keepAlign });
        var lines = wrapped.lines, ws = wrapped.ws;

        // 2) 分页
        var Hpx, perPage = 0, pages;
        if (single) {
          Hpx = marPx * 2 + lines.length * lineH + footReserve;
          if (Hpx < marPx * 2 + lineH) Hpx = marPx * 2 + lineH;
          pages = [{ start: 0, count: lines.length, index: 0, total: 1 }];
        } else {
          Hpx = Math.max(1, Math.round(mmToPx(hmm, dpi)));
          var contentH = Hpx - marPx * 2 - footReserve;
          perPage = Math.floor(contentH / lineH);
          if (perPage < 1) {
            throw cn('页面高度 ' + Hpx + ' px 减去上下边距 ' + marPx + ' px' + (useFooter ? ' 和页码区 ' + footReserve + ' px' : '')
              + ' 后只剩 ' + contentH + ' px，装不下 1 行（行距 ' + lineH + ' px）。下一步：把边距调到 '
              + Math.max(0, Math.floor((Hpx - lineH - footReserve) / 2)) + ' px 以下，或减小字号／行距。');
          }
          pages = chunk(lines, perPage);
          for (var pi = 0; pi < pages.length; pi++) { pages[pi].index = pi; pages[pi].total = pages.length }
        }
        if (pages.length > MAX_PDF_PAGES) {
          throw cn('排版后需要 ' + pages.length + ' 页，超过单次 ' + MAX_PDF_PAGES + ' 页上限（每页 ' + (perPage || lines.length)
            + ' 行，上限内约能排 ' + grp((perPage || lines.length) * MAX_PDF_PAGES) + ' 行）。下一步：分几批生成，再用「PDF 页面整理」把这些 PDF 合并成一个文件；'
            + '或加大字号／行距以外的文本裁剪。');
        }
        var wpt = r2(mmToPt(wmm));
        var hpt = single ? r2(Hpx / dpi * 72) : r2(mmToPt(hmm));
        if (hpt > MAX_PDF_PT || wpt > MAX_PDF_PT) {
          throw cn('页面尺寸 ' + wpt + '×' + hpt + ' pt 超过 PDF 惯用上限 ' + grp(MAX_PDF_PT) + ' pt（长图太长了）。'
            + '下一步：改用 A4 竖排／A4 横排／Letter 分页版式，或减小行数（缩小字号、加大页宽）。');
        }
        checkCanvas(W, Hpx, '每页画布');

        var lastCount = pages.length ? pages[pages.length - 1].count : 0;
        var charsPerLine = Math.max(1, Math.floor(contentW / fontPx));
        H.set(el, '已排 ' + grp(lines.length) + ' 行 → ' + pages.length + ' 页（每页 ' + (perPage || lines.length) + ' 行，画布 '
          + W + '×' + Hpx + ' px）。正在生成 PDF…');

        // 3) 依赖 + 合成（pdf-lib 的 API 全是 Promise，必须接住，不能当同步值用）
        return H.need(PDF_LIB_JS, 'PDFLib').catch(function (e) {
          throw cn('PDF 生成库没能加载（' + PDF_LIB_JS + '）：' + H.errText(e) + '。下一步：刷新本页再试一次；'
            + '若一直失败，确认该文件仍在 web/public/vendor/ 下（本站不引 CDN，缺文件就只能离线兜底）。');
        }).then(function (g) {
          var PL = g || window.PDFLib;
          if (!PL || !PL.PDFDocument) throw cn('PDF 生成库加载了但里面没有 PDFDocument 对象：' + PDF_LIB_JS + ' 可能不是 pdf-lib 的浏览器包。下一步：还原该文件后重试。');
          var objs = [];
          for (var i = 0; i < pages.length; i++) {
            objs.push({
              cv: renderPage(pages[i], {
                lines: lines, w: W, h: Hpx, fontPx: fontPx, smallPx: smallPx, lineH: lineH, marPx: marPx,
                bg: '#ffffff', ink: '#1b1f24', dim: '#6b7280', what: '第 ' + (i + 1) + ' 页画布',
                footer: useFooter ? function (idx, total) { return '— ' + (idx + 1) + ' / ' + total + ' —' } : null
              }),
              wpt: wpt, hpt: hpt
            });
          }
          return pdfFromPages(objs, PL);
        }).then(function (bytes) {
          bytesOut = bytes;
          var rep = [];
          rep.push(sec('版式'));
          rep.push(L('纸张', paper[2] + '｜' + wmm + ' × ' + (single ? r2(Hpx / dpi * 25.4) : hmm) + ' mm = ' + wpt + ' × ' + hpt + ' pt（pt = mm ÷ 25.4 × 72）'));
          rep.push(L('DPI 与画布像素', dpi + ' dpi｜px = mm ÷ 25.4 × dpi → 每页 ' + grp(W) + '×' + grp(Hpx) + ' px（' + mpx(W, Hpx) + '），共 '
            + pages.length + ' 页合计 ' + mpx(W * pages.length, Hpx)));
          rep.push(L('字号／行距', fpt + ' pt = ' + fontPx + ' px；行距 ' + lh + ' 倍 = ' + lineH + ' px/行' + (useFooter ? '，页码字号 ' + smallPx + ' px' : '，不画页码')));
          rep.push(L('边距', mar + ' mm = ' + marPx + ' px（四周等宽）｜版心 ' + contentW + ' px 宽' + (indentOn ? '，首行缩进 ' + indentPx + ' px（两字宽，第一段顶格）' : '，不缩进')));
          rep.push(L('每页容量', (perPage || lines.length) + ' 行/页' + (single ? '（单页高度由行数反推，' + grp(lines.length) + ' 行 → ' + grp(Hpx) + ' px）' : '') + '，约 ' + charsPerLine + ' 个整字宽/行'));
          rep.push(L('页数', pages.length + ' 页（末页 ' + lastCount + ' 行）' + (useFooter ? '，页脚页码已画' : '，无页码')));
          rep = rep.concat(typeSection(raw, pr, ws, lines));
          rep.push(sec('生命周期'));
          rep.push(L('PDF 体积', fmtSize(bytes.length) + '（' + grp(bytes.length) + ' 字节），由 ' + pages.length + ' 张 PNG 位图页 embedPng 合成'));
          rep.push(L('中文字形', '页内是位图：中文由本机字体（' + FAMILY.split(',')[2].replace(/"/g, '') + ' 等）光栅化成 PNG 再嵌入，PDF 里没有字体对象，也没有任何 CJK 字体文件。'));
          rep.push('  ⚠ 重点：页内是位图，文字不可选中、不可检索、不可复制，也不能再编辑。'
            + '这是为了在不打包 CJK 字体（一套常用汉字字形动辄 8~10 MB，全塞进浏览器和每个 PDF 都不划算）的前提下保证中文不糊。');
          rep.push('    要可复制／可检索／可编辑的 PDF，请走带文字层的路线：本站「Excel 转 PDF」「PPT 转 PDF」由 Office 文档自带字体信息，'
            + '或在桌面排版软件里嵌入字体后导出；要看回文字请用「PDF 转纯文本」（位图页它会如实报空白页）。');
          rep.push(sec('能力边界'));
          rep.push('· 单次上限：文本 ' + grp(MAX_TEXT_PDF) + ' 字符、PDF ' + MAX_PDF_PAGES + ' 页（每页 ' + (perPage || lines.length) + ' 行时约 ' + grp((perPage || lines.length) * MAX_PDF_PAGES) + ' 行）。'
            + '这次实际用了 ' + pages.length + '/' + MAX_PDF_PAGES + ' 页。');
          rep.push('· 加密 PDF／图片型输入不适用：本工具只吃文本，不读 PDF，也不给输出加密或加签名。');
          rep = rep.concat(boundaryLines([
            '· 换行位置依赖本机字体度量：同一份文本在缺「PingFang SC／微软雅黑」的机器上字形宽度不同，行数与页数可能不一样；要完全可复现请嵌入固定字体（本工具不做）。',
            '· 对齐敏感文本（代码、表格、ASCII 图）不适合这条路线：默认折叠连续空格并清行首缩进；勾选「保留空格与制表符对齐」能保住缩进，但仍不是等宽字体排版，代码请用别的工具。'
          ]));
          lastReport = rep.join('\n');
          H.set(el, lastReport);
        });
      });
      H.bindCopy(el, function () {
        if (!lastReport) throw cn('还没有排版报告。下一步：先点「生成 PDF」（报告与 PDF 是同一次排版出来的）。');
        return lastReport;
      });
      H.download(el, 'text-typeset.pdf', function () {
        if (!bytesOut) throw cn('PDF 还没生成。下一步：先点「生成 PDF」——下载按钮只交已经做好的字节，不在这里现算。');
        return new Blob([bytesOut], { type: 'application/pdf' });
      });
    }
  });

  /* ================= 工具 2：文本转图片 ================= */
  var THEMES = {
    light: { bg: '#ffffff', ink: '#1b1f24', dim: '#6b7280', name: '浅色底（深字）' },
    dark: { bg: '#12161c', ink: '#e6edf3', dim: '#8b98a8', name: '深色底（浅字）' }
  };

  H.def('文本转图片', '文档处理', '把任意文本排成长图 PNG，或按 A4 比例切成多张', '▨', {
    title: '文本转图片（同一套 Canvas 排版 → PNG 长图／分页图）',
    samples: [
      '把这段文字排成长图，方便贴进聊天窗口。\n\nSupports word-wrapped English and a long link https://example.com/some/deep/path/for/vertical/image/layout/testing/purposes/only\n中文逐字换行，深色底也能选。',
      '127', '14', '1.7', '10', '150'
    ],
    sampleSel: ['浅色底（白底深字）'],
    mount: function (el) {
      el.innerHTML = '<textarea class="tool-in" rows="9" placeholder="粘贴要排图的文本：排版规则与「文本转 PDF」一致，输出 PNG" aria-label="待排版文本"></textarea>'
        + '<div class="tool-bar">'
        + '<label class="tool-lbl">图宽 <input class="tool-num" type="number" step="0.1" min="50" max="400" value="127" style="width:88px"> mm</label>'
        + '<label class="tool-lbl">字号 <input class="tool-num" type="number" min="6" max="48" value="14" style="width:70px"> pt</label>'
        + '<label class="tool-lbl">行距 <input class="tool-num" type="number" step="0.1" min="1" max="4" value="1.7" style="width:72px"> 倍</label>'
        + '<label class="tool-lbl">边距 <input class="tool-num" type="number" min="0" max="60" value="10" style="width:70px"> mm</label>'
        + '<label class="tool-lbl">DPI <input class="tool-num" type="number" min="72" max="300" value="150" style="width:78px"></label>'
        + '<label class="tool-lbl">配色 <select class="tool-sel"><option value="light" selected>浅色底（白底深字）</option><option value="dark">深色底（深底浅字）</option></select></label>'
        + '<label class="tool-lbl"><input type="checkbox" class="tool-c1"> 按 A4 比例切成多张（不勾＝一张长图）</label>'
        + '<label class="tool-lbl"><input type="checkbox" class="tool-c2"> 透明背景（深色底同样生效，导出带 alpha 的 PNG）</label>'
        + '<label class="tool-lbl"><input type="checkbox" class="tool-c3" checked> 每张底部标序号（仅切分时）</label>'
        + '<button class="primary tool-run">生成图片</button><button class="tool-copy">复制排版报告</button><button class="tool-dl">下载 PNG（单张）</button>'
        + '</div>'
        + '<div class="pv-wrap" style="display:flex;flex-wrap:wrap;gap:8px;margin:12px 0"></div>'
        + '<pre class="tool-out"></pre>';

      var items = [], lastReport = '', zipBlob = null;

      function clearViews() {
        for (var i = 0; i < items.length; i++) {
          try { URL.revokeObjectURL(items[i].url) } catch (e) { }
        }
        items = []; zipBlob = null; lastReport = '';
        var box = el.querySelector('.pv-wrap');
        if (box) box.innerHTML = '';
      }
      function saveAt(i) {
        var it = items[i];
        if (!it) throw cn('第 ' + (i + 1) + ' 张不在内存里了。下一步：重新点「生成图片」。');
        var a = document.createElement('a');
        a.href = it.url; a.download = it.name; a.click();
      }
      function saveZip() {
        if (!zipBlob) throw cn('没有 ZIP 可下载（只有一张，或打包失败）。下一步：用「逐张下载」按钮一张张存。');
        var a = document.createElement('a');
        a.href = URL.createObjectURL(zipBlob); a.download = 'text-images-' + items.length + '.zip'; a.click();
        setTimeout(function () { URL.revokeObjectURL(a.href) }, 3000);
      }
      function renderViews() {
        var box = el.querySelector('.pv-wrap');
        if (!box) return;
        var h = '';
        if (items.length > 1 && zipBlob) {
          h += '<div style="width:100%">'
            + '<button type="button" class="pv-zip">打包下载 ZIP（' + items.length + ' 张 · ' + fmtSize(zipBlob.size) + '）</button></div>';
        }
        for (var i = 0; i < items.length && i < 8; i++) {
          h += '<div style="display:inline-block;text-align:center">'
            + '<img alt="第 ' + (i + 1) + ' 张预览" src="' + items[i].url + '" style="max-width:110px;max-height:150px;display:block;border:1px solid rgba(128,128,128,.4)">'
            + '<button type="button" class="pv-dl" data-i="' + i + '" style="margin-top:4px">逐张下载 ' + (i + 1) + '</button></div>';
        }
        if (items.length > 8) h += '<div style="align-self:center">另有 ' + (items.length - 8) + ' 张未列预览，用上面的「打包下载 ZIP」一次拿全（ZIP 内含 ' + items.length + ' 张）。</div>';
        box.innerHTML = h;
        var btns = box.querySelectorAll('.pv-dl');
        for (var k = 0; k < btns.length; k++) {
          btns[k].onclick = (function (n) { return function () { try { saveAt(n) } catch (e) { H.set(el, '✗ ' + H.errText(e)) } } })(Number(btns[k].getAttribute('data-i')));
        }
        var zbtn = box.querySelector('.pv-zip');
        if (zbtn) zbtn.onclick = function () { try { saveZip() } catch (e) { H.set(el, '✗ ' + H.errText(e)) } };
      }

      H.bind(el, function () {
        var raw = textOf(el, MAX_TEXT_IMG);
        clearViews();

        var wmm = numAt(el, 0, '图宽', 50, 400, 127, true);
        var fpt = numAt(el, 1, '字号', 6, 48, 14, false);
        var lh = numAt(el, 2, '行距', 1, 4, 1.7, true);
        var mar = numAt(el, 3, '边距', 0, 60, 10, false);
        var dpi = numAt(el, 4, 'DPI', 72, 300, 150, false);
        var split = chk(el, 0, false), transparent = chk(el, 1, false), labelOn = chk(el, 2, true);
        var th = sels(el)[0].value;
        var theme = THEMES[th];
        if (!theme) throw cn('配色认不出来（' + clip(th, 20) + '）。下一步：重新选一次浅色底／深色底。');

        var fontPx = Math.max(1, Math.round(ptToPx(fpt, dpi)));
        var lineH = Math.max(1, Math.round(fontPx * lh));
        var marPx = Math.round(mmToPx(mar, dpi));
        var W = Math.max(1, Math.round(mmToPx(wmm, dpi)));
        var contentW = W - marPx * 2;
        if (contentW < fontPx * 2) {
          throw cn('图宽 ' + wmm + ' mm 在 ' + dpi + ' dpi 下只有 ' + W + ' px，扣掉左右各 ' + marPx + ' px 边距后只剩 '
            + contentW + ' px，两个字都排不下。下一步：把边距降到 ' + Math.max(0, Math.floor((W - fontPx * 2) / 2)) + ' px 以下，或加大图宽／缩小字号。');
        }

        var mc = newCanvas(Math.min(W, 512), Math.min(Math.max(32, lineH * 2), 512), '排版度量画布');
        mc.ctx.font = fontPx + 'px ' + FAMILY;
        var meas = makeMeas(mc.ctx, fontPx);
        var pr = prep(raw, false);
        var wrapped = wrapAll(pr.paras, meas, { contentW: contentW, indentPx: 0, keepLead: false });
        var lines = wrapped.lines, ws = wrapped.ws;

        var Hpx, perPage = 0, pages, footReserve = 0;
        if (split) {
          var hmm = r2(wmm * 297 / 210);   // A4 比例：高 = 宽 × 297/210
          Hpx = Math.max(1, Math.round(mmToPx(hmm, dpi)));
          if (labelOn && lines.length > 1) { footReserve = Math.round(fontPx * 0.85) + 8 }
          var contentH = Hpx - marPx * 2 - footReserve;
          perPage = Math.floor(contentH / lineH);
          if (perPage < 1) {
            throw cn('按 A4 比例每张高 ' + Hpx + ' px，扣掉上下边距 ' + marPx + ' px 后只剩 ' + contentH + ' px，装不下 1 行（行距 ' + lineH + ' px）。'
              + '下一步：加大图宽（A4 比例下高度随宽度长）、减小字号／行距或边距，或改回一张长图。');
          }
          pages = chunk(lines, perPage);
          for (var pi = 0; pi < pages.length; pi++) { pages[pi].index = pi; pages[pi].total = pages.length }
          if (pages.length > MAX_IMG_PAGES) {
            throw cn('按 A4 比例需要 ' + pages.length + ' 张，超过单次 ' + MAX_IMG_PAGES + ' 张上限（每张 ' + perPage + ' 行，上限内约 ' + grp(perPage * MAX_IMG_PAGES) + ' 行）。'
              + '下一步：取消「按 A4 比例切成多张」出一张长图，或减少文本后重来。');
          }
        } else {
          pages = [{ start: 0, count: lines.length, index: 0, total: 1 }];
          Hpx = marPx * 2 + lines.length * lineH;
          if (Hpx < marPx * 2 + lineH) Hpx = marPx * 2 + lineH;
        }
        checkCanvas(W, Hpx, split ? '每张画布' : '长图画布');

        var charsPerLine = Math.max(1, Math.floor(contentW / fontPx));
        H.set(el, '已排 ' + grp(lines.length) + ' 行 → ' + pages.length + ' 张（每张 ' + (perPage || lines.length) + ' 行，画布 ' + W + '×' + Hpx + ' px）。正在导出 PNG…');

        var built = [];
        for (var i = 0; i < pages.length; i++) {
          built.push(renderPage(pages[i], {
            lines: lines, w: W, h: Hpx, fontPx: fontPx, smallPx: Math.max(8, Math.round(fontPx * 0.85)),
            lineH: lineH, marPx: marPx,
            bg: transparent ? null : theme.bg, ink: theme.ink, dim: theme.dim,
            what: '第 ' + (i + 1) + ' 张画布',
            footer: (split && labelOn && pages.length > 1) ? function (idx, total) { return (idx + 1) + ' / ' + total } : null
          }));
        }
        var chain = Promise.resolve(), blobs = [];
        (function () {
          var step = Promise.resolve();
          for (var k = 0; k < built.length; k++) {
            (function (cv, n) {
              step = step.then(function () {
                return blobFrom(cv, 'image/png').then(function (b) { blobs[n] = b; cv.width = 0; cv.height = 0 });
              });
            })(built[k], k);
          }
          chain = step;
        })();

        return chain.then(function () {
          var total = 0;
          for (var k = 0; k < blobs.length; k++) total += blobs[k].size;
          var baseName = 'text-image';
          for (var m = 0; m < blobs.length; m++) {
            items.push({
              blob: blobs[m],
              name: baseName + '-' + (m + 1) + '.png',
              url: URL.createObjectURL(blobs[m])
            });
          }
          if (items.length < 2) return null;
          return H.need(ZIP_JS, 'JSZip').catch(function (e) {
            throw cn('打包库没能加载（' + ZIP_JS + '）：' + H.errText(e) + '。下一步：用下面的「逐张下载」一张张存，或刷新本页重试。');
          }).then(function (g) {
            var Z = g || window.JSZip;
            if (!Z) throw cn('打包库加载了但里面没有 JSZip 对象：' + ZIP_JS + ' 可能不是 JSZip 的浏览器包。下一步：改用「逐张下载」。');
            var zip = new Z();
            for (var k = 0; k < items.length; k++) zip.file(items[k].name, items[k].blob);
            return zip.generateAsync({ type: 'blob' }).catch(function (e) {
              throw cn('ZIP 打包失败：' + H.errText(e) + '。下一步：改用预览里的「逐张下载」按钮一张张存，或减少张数（勾选切分时按行数减少文本）后重来。');
            });
          });
        }).then(function (zb) {
          zipBlob = zb || null;
          var total = 0;
          for (var k = 0; k < items.length; k++) total += items[k].blob.size;
          var rep = [];
          rep.push(sec('图片版式'));
          rep.push(L('输出', split ? '按 A4 比例（宽 × 297/210）切成 ' + items.length + ' 张' : '一张竖长图'));
          rep.push(L('像素尺寸', '每张 ' + grp(W) + '×' + grp(Hpx) + ' px（' + mpx(W, Hpx) + '）｜' + items.length + ' 张合计 ' + mpx(W * items.length, Hpx)));
          rep.push(L('DPI', dpi + ' dpi｜px = mm ÷ 25.4 × dpi，图宽 ' + wmm + ' mm → ' + W + ' px；单边上限按' + canvasLim().tag + '取 ' + grp(canvasLim().side) + ' px'));
          rep.push(L('字号／行距', fpt + ' pt = ' + fontPx + ' px；行距 ' + lh + ' 倍 = ' + lineH + ' px/行；边距 ' + mar + ' mm = ' + marPx + ' px'));
          rep.push(L('每行容量', '约 ' + charsPerLine + ' 个整字宽' + (perPage ? '，每张 ' + perPage + ' 行' : '，本张 ' + lines.length + ' 行')));
          rep.push(L('配色', theme.name + (transparent ? ' → 已勾透明背景，底色不画（深色底只影响文字颜色）' : '')));
          rep = rep.concat(typeSection(raw, pr, ws, lines));
          rep.push(sec('文件'));
          rep.push(L('格式', 'PNG（无损、可带 alpha），MIME image/png'));
          rep.push(L('文件体积', items.length + ' 张合计 ' + fmtSize(total) + '（' + grp(total) + ' 字节）' + (zipBlob ? '｜ZIP 打包后 ' + fmtSize(zipBlob.size) + '（PNG 已无损，ZIP 只是容器，压不动多少）' : '')));
          rep.push(L('透明底', transparent ? '是：底色未 fillRect，未画字处 alpha = 0，深色／浅色背景上都能直接叠' : '否：底色铺满 ' + theme.bg + '，无 alpha 通道'));
          rep.push(L('取文件', items.length === 1 ? '只有 1 张：直接用「下载 PNG（单张）」'
            : '预览区第一行「打包下载 ZIP（' + items.length + ' 张）」一次拿全；每张下面还有「逐张下载」按钮'
              + (items.length > 8 ? '（预览只列出前 8 张，ZIP 里有全部 ' + items.length + ' 张）' : '')));
          rep.push('  ⚠ 图片里的文字同样不可选中、不可检索、不可编辑（PNG 本来就是位图）。要在聊天窗口里看得清，优先把 DPI 调到 150 以上而不是把字号调小。');
          rep.push(sec('能力边界'));
          rep.push('· 单次上限：文本 ' + grp(MAX_TEXT_IMG) + ' 字符、切分时 ' + MAX_IMG_PAGES + ' 张；本次 ' + grp(raw.length) + ' 字符 → ' + items.length + ' 张。');
          rep.push('· 不做首行缩进（与「文本转 PDF」不同的有意取舍）：长图通常贴进聊天窗口，顶格更好读；要缩进排版请用「文本转 PDF」。');
          rep = rep.concat(boundaryLines([
            '· 长图高度靠行数反推，勾「按 A4 比例切成多张」就是为了让单张画布不超上限；被拒时按提示降 DPI 或改切分。',
            '· 深色底 + 透明底同时勾＝只画浅字、不画深底，预览区（门户卡片底色）上可能看不清，导出到深色背景上才正常。'
          ]));
          lastReport = rep.join('\n');
          renderViews();
          H.set(el, lastReport);
        });
      });
      H.bindCopy(el, function () {
        if (!lastReport) throw cn('还没有排版报告。下一步：先点「生成图片」。');
        return lastReport;
      });
      H.download(el, 'text-image.png', function () {
        if (!items.length) throw cn('图片还没生成。下一步：先点「生成图片」——下载按钮只交已经做好的文件，不在这里现算。');
        if (items.length === 1) return items[0].blob;
        throw cn('本次排了 ' + items.length + ' 张，单个 text-image.png 文件名装不下多张。下一步：用预览区第一行的「打包下载 ZIP（' + items.length + ' 张）」一次拿全，或用每张下面的「逐张下载」按钮一张张存。');
      });
    }
  });
})();
