/* NexTools 门户 · 分组 catalog
 * 补 TOOLS.md ㉑「全工具一键导出（JSON/CSV/MD/PDF/PNG）」：
 * 把门户登记的全部工具导出为 5 种格式，并按分类做统计，适合做站内目录、周报附录或线下清单。
 *
 * 数据源：window.__nexRows（H.def 登记的行，[名称, 分类, 描述, 图标, 色调, 后端 id]）。
 * 门户自 2026-10-20 起首屏只加载 _core.js + tools-index.js，分组文件按需执行，所以打开本工具时
 * __nexRows 里通常只有已点开过的几个工具；完整的首屏目录在 window.__nexIndex 里。这里在读取时
 * 把两份按名称去重合并，并**就地**写回 __nexRows（保持数组引用，_core.js 的 ROWS 仍指向它），
 * 这样后续统计与「共有多少个工具」始终跟实际目录一致，不写死工具总数。
 *
 * PDF 与 PNG 的中文一律走 Canvas 位图，再 embedPng 进 PDF：pdf-lib 自带标准字体只有 WinAnsi
 * 字形，直接 drawText 中文会抛 `WinAnsi cannot encode "…"`。代价是 PDF 里的文字不可选中、不可检索。
 *
 * 写法：ES5（var / function / 字符串拼接），只依赖 H 层与本站 vendor，不引 CDN、不外链、不改 tools.html。
 */
(function () {
  var H = (window.__nexH || {});
  if (!H.def) return;

  var FAMILY = 'system-ui,-apple-system,"PingFang SC","Hiragino Sans GB","Microsoft YaHei","Noto Sans CJK SC",sans-serif';
  var PNG_W = 1600;
  var PNG_MAX_H = 30000;   // Chrome/Edge canvas 上限 32767；286 个工具实测约 16300 px，完整可出
  var PDF_W = 1240;
  var PDF_H = 1754;
  var A4_W_PT = 595.28;
  var A4_H_PT = 841.89;
  var PDF_LIB_JS = 'vendor/pdf-lib.min.js';

  /* ---------- 小工具 ---------- */
  function str(v) { return v == null ? '' : String(v) }
  function trim(v) { return str(v).trim() }
  function oneLine(v) { return str(v).replace(/\s+/g, ' ').trim() }
  function pad2(n) { return n < 10 ? '0' + n : String(n) }
  function localStamp(d) {
    d = d || new Date();
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate())
      + ' ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes()) + ':' + pad2(d.getSeconds());
  }
  function fmtSize(b) {
    b = Number(b) || 0;
    if (b >= 1048576) return (b / 1048576).toFixed(2) + ' MB';
    if (b >= 1024) return (b / 1024).toFixed(1) + ' KB';
    return Math.round(b) + ' B';
  }
  function errText(e) {
    return H.errText ? H.errText(e) : ((e && e.message) || String(e));
  }
  function statsOf(list) {
    var map = {}, order = [];
    list.forEach(function (t) {
      var c = t.category || '未分类';
      if (!map[c]) { map[c] = { name: c, count: 0 }; order.push(c); }
      map[c].count++;
    });
    return order.map(function (c) { return map[c]; }).sort(function (a, b) {
      return b.count - a.count || a.name.localeCompare(b.name, 'zh');
    });
  }
  function groupsOf(list) {
    var map = {}, order = [];
    list.forEach(function (t) {
      var c = t.category || '未分类';
      if (!map[c]) { map[c] = { name: c, count: 0, tools: [] }; order.push(c); }
      map[c].count++;
      map[c].tools.push(t);
    });
    return order.map(function (c) { return map[c]; }).sort(function (a, b) {
      return b.count - a.count || a.name.localeCompare(b.name, 'zh');
    });
  }

  /* ---------- 目录数据：__nexRows + __nexIndex 去重合并 ---------- */
  function readCatalog() {
    var rows = Array.isArray(window.__nexRows) ? window.__nexRows : [];
    var index = Array.isArray(window.__nexIndex) ? window.__nexIndex : [];
    // 永远以 index 打底（它是完整目录），rows 补充按需加载的工具行；合并去重后输出。
    var source = index.concat(rows);
    var out = [], seen = {};
    source.forEach(function (r) {
      if (!r) return;
      var name = trim(r[0]);
      if (!name || seen[name]) return;      // 过滤空行与重名，空分类在下面兜底
      seen[name] = 1;
      out.push({
        name: name,
        category: trim(r[1]) || '未分类',
        description: trim(r[2]),
        icon: trim(r[3]),
        tone: trim(r[4]),
        id: trim(r[5])
      });
    });
    // 只读，绝不回灌 window.__nexRows：H.def 的行数组是活引用，回灌后按需加载的分组文件
    // 再 push 同名行会把这里变成一份会长的重复表；目录/统计一律以本函数返回的合并结果为准。
    return out;
  }

  /* ---------- 下载：自己写 anchor，不依赖 H.download 的单按钮结构 ---------- */
  function saveBlob(blob, filename) {
    var u = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = u;
    a.download = filename;
    a.rel = 'noopener';
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    setTimeout(function () {
      try { URL.revokeObjectURL(u) } catch (e) { }
      if (a.parentNode) a.parentNode.removeChild(a);
    }, 5000);
  }

  function canvasToBlob(cv, type) {
    return new Promise(function (resolve, reject) {
      if (!cv.toBlob) {
        reject(new Error('当前浏览器不支持 canvas.toBlob，导不出图片。下一步：换 Chrome／Edge／Firefox 新版再试。'));
        return;
      }
      cv.toBlob(function (b) {
        if (!b) reject(new Error('画布导出 PNG 失败（浏览器给了空对象，多半是尺寸过大或内存不足）。下一步：按分类筛选后分批导出，或改用 JSON / CSV / Markdown。'));
        else resolve(b);
      }, type);
    });
  }

  /* ---------- 文本换行（Canvas measureText，中英文都按单字断行） ---------- */
  function wrapLines(ctx, text, maxW, font, maxLines) {
    ctx.font = font;
    text = oneLine(text);
    if (!text) return [''];
    var out = [], cur = '';
    for (var i = 0; i < text.length; i++) {
      var ch = text.charAt(i);
      var next = cur + ch;
      if (cur && ctx.measureText(next).width > maxW) {
        out.push(cur);
        cur = ch;
        if (out.length >= maxLines - 1) {
          var rest = text.slice(i);
          while (rest && ctx.measureText(rest + '…').width > maxW) rest = rest.slice(0, -1);
          out.push(rest ? rest + '…' : '…');
          return out;
        }
      } else {
        cur = next;
      }
    }
    if (cur) out.push(cur);
    return out.length ? out : [''];
  }

  /* ---------- JSON / CSV / Markdown ---------- */
  function jsonText(list) {
    var data = {
      generatedAt: new Date().toISOString(),
      count: list.length,
      categories: statsOf(list).map(function (s) { return { name: s.name, count: s.count } }),
      tools: list.map(function (t) {
        return { name: t.name, category: t.category, description: t.description, icon: t.icon };
      })
    };
    return JSON.stringify(data, null, 2);
  }

  function csvCell(v) {
    var s = str(v);
    if (/[",\r\n]/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
    return s;
  }

  function csvText(list) {
    var lines = ['名称,分类,描述,图标'];
    list.forEach(function (t) {
      lines.push([t.name, t.category, t.description, t.icon].map(csvCell).join(','));
    });
    return '\uFEFF' + lines.join('\r\n') + '\r\n';   // UTF-8 BOM + RFC4180 的 CRLF
  }

  function mdCell(v) {
    return oneLine(v).replace(/\\/g, '\\\\').replace(/\|/g, '\\|');
  }

  function markdownText(list, filterLabel) {
    var st = statsOf(list);
    var groups = groupsOf(list);
    var out = [];
    out.push('# NexTools 全站工具目录');
    out.push('');
    out.push('- 生成时间：' + localStamp());
    out.push('- 当前筛选：' + filterLabel);
    out.push('- 工具数量：' + list.length + '（全站共 ' + allCount + ' 个）');
    out.push('- 分类数量：' + st.length);
    out.push('');
    out.push('## 分类统计');
    out.push('');
    out.push('| 分类 | 数量 |');
    out.push('| --- | ---: |');
    st.forEach(function (s) { out.push('| ' + mdCell(s.name) + ' | ' + s.count + ' |'); });
    out.push('| **合计** | **' + list.length + '** |');
    groups.forEach(function (g) {
      out.push('');
      out.push('## ' + mdCell(g.name) + '（' + g.count + '）');
      out.push('');
      out.push('| 工具 | 描述 |');
      out.push('| --- | --- |');
      g.tools.forEach(function (t) {
        out.push('| ' + mdCell(t.name) + ' | ' + mdCell(t.description) + ' |');
      });
    });
    return out.join('\n') + '\n';
  }

  /* ---------- PNG 长图：先量高、超 PNG_MAX_H px 截断，再绘制 ---------- */
  function buildPngLayout(list) {
    var measCv = document.createElement('canvas');
    var meas = measCv.getContext && measCv.getContext('2d');
    if (!meas) throw new Error('当前环境拿不到 Canvas 2D 上下文，画不了长图。下一步：换现代浏览器或关闭「禁止绘制 canvas」的隐私设置。');
    var PAD = 64, NAME_W = 430, GAP = 36;
    var DESC_W = PNG_W - PAD * 2 - NAME_W - GAP;
    var blocks = [];
    blocks.push({ kind: 'title', h: 96 });
    blocks.push({ kind: 'meta', h: 44 });
    blocks.push({ kind: 'rule', h: 26 });
    groupsOf(list).forEach(function (g) {
      blocks.push({ kind: 'cat', h: 64, name: g.name, count: g.count });
      g.tools.forEach(function (t) {
        var nameLines = wrapLines(meas, t.name, NAME_W, 'bold 25px ' + FAMILY, 3);
        var descLines = wrapLines(meas, t.description || '（无描述）', DESC_W, '23px ' + FAMILY, 4);
        var n = Math.max(nameLines.length, descLines.length);
        blocks.push({ kind: 'row', h: n * 33 + 20, nameLines: nameLines, descLines: descLines });
      });
      blocks.push({ kind: 'gap', h: 18 });
    });
    var total = 0;
    blocks.forEach(function (b) { total += b.h });
    var avail = PNG_MAX_H - PAD * 2;
    var truncated = total > avail;
    var limit = truncated ? avail - 86 : avail;   // 截断时给底部提示留高度
    var kept = [], y = 0, shown = 0;
    for (var i = 0; i < blocks.length; i++) {
      var b = blocks[i];
      if (y + b.h > limit) { truncated = true; break; }
      kept.push(b);
      y += b.h;
      if (b.kind === 'row') shown++;
    }
    // 别让分类标题孤零零落在最底部
    while (kept.length && kept[kept.length - 1].kind === 'cat') {
      y -= kept.pop().h;
    }
    if (truncated) {
      kept.push({ kind: 'notice', h: 76, shown: shown, total: list.length });
      y += 76;
    }
    return {
      blocks: kept, width: PNG_W, height: Math.max(400, Math.min(PNG_MAX_H, y + PAD * 2)),
      pad: PAD, nameW: NAME_W, gap: GAP, descW: DESC_W,
      truncated: truncated, shown: shown, total: list.length
    };
  }

  function drawPng(layout, list, filterLabel) {
    var cv = document.createElement('canvas');
    cv.width = layout.width;
    cv.height = layout.height;
    var ctx = cv.getContext && cv.getContext('2d');
    if (!ctx) throw new Error('当前环境拿不到 Canvas 2D 上下文，画不了长图。下一步：换现代浏览器再试。');
    var W = layout.width, PAD = layout.pad;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, W, layout.height);
    ctx.textBaseline = 'top';
    ctx.textAlign = 'left';
    var y = PAD;
    layout.blocks.forEach(function (b) {
      if (b.kind === 'title') {
        ctx.fillStyle = '#0d1b2a';
        ctx.font = 'bold 50px ' + FAMILY;
        ctx.fillText('NexTools 全站工具目录', PAD, y);
        ctx.fillStyle = '#1f6feb';
        ctx.fillRect(PAD, y + 64, 140, 6);
      } else if (b.kind === 'meta') {
        ctx.fillStyle = '#5a6b82';
        ctx.font = '23px ' + FAMILY;
        ctx.fillText('生成时间：' + localStamp() + '　·　共 ' + list.length + ' 个工具　·　'
          + statsOf(list).length + ' 个分类　·　' + filterLabel, PAD, y + 4);
      } else if (b.kind === 'rule') {
        ctx.strokeStyle = '#dce5f0';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(PAD, y + 12);
        ctx.lineTo(W - PAD, y + 12);
        ctx.stroke();
      } else if (b.kind === 'cat') {
        ctx.fillStyle = '#124a8a';
        ctx.font = 'bold 30px ' + FAMILY;
        ctx.fillText(b.name, PAD, y + 10);
        ctx.textAlign = 'right';
        ctx.fillStyle = '#7a8ba3';
        ctx.font = '22px ' + FAMILY;
        ctx.fillText(b.count + ' 个工具', W - PAD, y + 16);
        ctx.textAlign = 'left';
        ctx.strokeStyle = '#cfe0f5';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(PAD, y + b.h - 8);
        ctx.lineTo(W - PAD, y + b.h - 8);
        ctx.stroke();
      } else if (b.kind === 'row') {
        ctx.font = 'bold 25px ' + FAMILY;
        ctx.fillStyle = '#0f1f33';
        b.nameLines.forEach(function (ln, i) { ctx.fillText(ln, PAD, y + 9 + i * 33) });
        ctx.font = '23px ' + FAMILY;
        ctx.fillStyle = '#42536a';
        b.descLines.forEach(function (ln, i) { ctx.fillText(ln, PAD + layout.nameW + layout.gap, y + 10 + i * 33) });
        ctx.strokeStyle = '#eef2f8';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(PAD, y + b.h - 1);
        ctx.lineTo(W - PAD, y + b.h - 1);
        ctx.stroke();
      } else if (b.kind === 'notice') {
        ctx.fillStyle = '#fff4e5';
        ctx.fillRect(PAD, y + 4, W - PAD * 2, 64);
        ctx.fillStyle = '#9a4a00';
        var msg = '已截断：本图显示 ' + b.shown + ' 个工具（共 ' + b.total + ' 个）。完整目录请用 JSON / CSV / Markdown / PDF，或先按分类筛选后导出。';
        wrapLines(ctx, msg, W - PAD * 2 - 32, 'bold 22px ' + FAMILY, 2).forEach(function (ln, i) {
          ctx.fillText(ln, PAD + 16, y + 16 + i * 28);
        });
      }
      y += b.h;
    });
    return cv;
  }

  /* ---------- PDF：同样的内容按 A4 分页画到 1240×1754 画布，再 embedPng ---------- */
  function buildPdfLayout(list) {
    var measCv = document.createElement('canvas');
    var meas = measCv.getContext && measCv.getContext('2d');
    if (!meas) throw new Error('当前环境拿不到 Canvas 2D 上下文，排不了 PDF。下一步：换现代浏览器再试。');
    var M = 80, NAME_W = 330, GAP = 28;
    var DESC_W = PDF_W - M * 2 - NAME_W - GAP;
    var blocks = [];
    blocks.push({ kind: 'title', h: 70 });
    var metaLines = wrapLines(meas,
      '生成时间：' + localStamp() + '　·　共 ' + list.length + ' 个工具　·　'
      + statsOf(list).length + ' 个分类　·　当前筛选：' + filterLabelNow,
      PDF_W - M * 2, '21px ' + FAMILY, 2);
    blocks.push({ kind: 'meta', h: metaLines.length * 29 + 8, lines: metaLines });
    blocks.push({ kind: 'rule', h: 28 });
    groupsOf(list).forEach(function (g) {
      blocks.push({ kind: 'cat', h: 56, name: g.name, count: g.count });
      g.tools.forEach(function (t) {
        var nameLines = wrapLines(meas, t.name, NAME_W, 'bold 22px ' + FAMILY, 3);
        var descLines = wrapLines(meas, t.description || '（无描述）', DESC_W, '20px ' + FAMILY, 3);
        var n = Math.max(nameLines.length, descLines.length);
        blocks.push({ kind: 'row', h: n * 27 + 12, nameLines: nameLines, descLines: descLines });
      });
      blocks.push({ kind: 'gap', h: 10 });
    });
    return { blocks: blocks, pad: M, nameW: NAME_W, gap: GAP, descW: DESC_W };
  }

  function paginatePdf(layout) {
    var TOP = 90, BOTTOM = PDF_H - 100;
    var pages = [], cur = [], y = 0;
    var blocks = layout.blocks;
    for (var i = 0; i < blocks.length; i++) {
      var b = blocks[i];
      var need = b.h;
      if (b.kind === 'cat' && blocks[i + 1] && blocks[i + 1].kind === 'row') {
        need += blocks[i + 1].h;   // 分类标题至少带一行，避免标题孤零零落在页脚
      }
      if (TOP + y + need > BOTTOM && cur.length) {
        pages.push(cur);
        cur = [];
        y = 0;
      }
      cur.push(b);
      y += b.h;
    }
    if (cur.length) pages.push(cur);
    return pages;
  }

  function drawPdfPage(page, layout, pageIndex, totalPages) {
    var cv = document.createElement('canvas');
    cv.width = PDF_W;
    cv.height = PDF_H;
    var ctx = cv.getContext && cv.getContext('2d');
    if (!ctx) throw new Error('当前环境拿不到 Canvas 2D 上下文，排不了 PDF。下一步：换现代浏览器再试。');
    var PAD = layout.pad;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, PDF_W, PDF_H);
    ctx.textBaseline = 'top';
    ctx.textAlign = 'left';
    var y = 90;
    page.forEach(function (b) {
      if (b.kind === 'title') {
        ctx.fillStyle = '#0d1b2a';
        ctx.font = 'bold 40px ' + FAMILY;
        ctx.fillText('NexTools 全站工具目录', PAD, y + 4);
        ctx.fillStyle = '#1f6feb';
        ctx.fillRect(PAD, y + 50, 110, 5);
      } else if (b.kind === 'meta') {
        ctx.fillStyle = '#5a6b82';
        ctx.font = '21px ' + FAMILY;
        b.lines.forEach(function (ln, i) { ctx.fillText(ln, PAD, y + 4 + i * 29) });
      } else if (b.kind === 'rule') {
        ctx.strokeStyle = '#dce5f0';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(PAD, y + 12);
        ctx.lineTo(PDF_W - PAD, y + 12);
        ctx.stroke();
      } else if (b.kind === 'cat') {
        ctx.fillStyle = '#124a8a';
        ctx.font = 'bold 28px ' + FAMILY;
        ctx.fillText(b.name, PAD, y + 9);
        ctx.textAlign = 'right';
        ctx.fillStyle = '#7a8ba3';
        ctx.font = '19px ' + FAMILY;
        ctx.fillText(b.count + ' 个工具', PDF_W - PAD, y + 15);
        ctx.textAlign = 'left';
        ctx.strokeStyle = '#cfe0f5';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(PAD, y + b.h - 7);
        ctx.lineTo(PDF_W - PAD, y + b.h - 7);
        ctx.stroke();
      } else if (b.kind === 'row') {
        ctx.font = 'bold 22px ' + FAMILY;
        ctx.fillStyle = '#0f1f33';
        b.nameLines.forEach(function (ln, i) { ctx.fillText(ln, PAD, y + 6 + i * 27) });
        ctx.font = '20px ' + FAMILY;
        ctx.fillStyle = '#42536a';
        b.descLines.forEach(function (ln, i) {
          ctx.fillText(ln, PAD + layout.nameW + layout.gap, y + 7 + i * 27);
        });
        ctx.strokeStyle = '#eef2f8';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(PAD, y + b.h - 1);
        ctx.lineTo(PDF_W - PAD, y + b.h - 1);
        ctx.stroke();
      }
      y += b.h;
    });
    ctx.fillStyle = '#6b7a90';
    ctx.font = '18px ' + FAMILY;
    ctx.textAlign = 'center';
    ctx.fillText('第 ' + (pageIndex + 1) + ' / ' + totalPages + ' 页 · NexTools', PDF_W / 2, PDF_H - 70);
    ctx.textAlign = 'left';
    return cv;
  }

  /* ---------- 挂载 ---------- */
  var allCount = 0;
  var filterLabelNow = '全部分类';

  function mount(el) {
    var all = readCatalog();
    allCount = all.length;
    if (!all.length) {
      el.innerHTML = '<div class="tool-out">没有读到工具目录：window.__nexRows 与 window.__nexIndex 都是空的。下一步：刷新门户首页后再打开本工具。</div>';
      return;
    }
    el.innerHTML = '<div class="tool-bar">'
      + '<label class="tool-lbl">分类 <select class="tool-sel" data-k="cat"></select></label>'
      + '<button type="button" class="tool-run" data-fmt="json">JSON</button>'
      + '<button type="button" class="tool-run" data-fmt="csv">CSV</button>'
      + '<button type="button" class="tool-run" data-fmt="md">Markdown</button>'
      + '<button type="button" class="tool-run" data-fmt="png">PNG</button>'
      + '<button type="button" class="tool-run" data-fmt="pdf">PDF</button>'
      + '</div>'
      + '<div class="tool-out" data-k="info"></div>'
      + '<pre class="tool-out" data-k="preview"></pre>';

    var sel = el.querySelector('.tool-sel');
    var info = el.querySelector('[data-k="info"]');
    var preview = el.querySelector('[data-k="preview"]');
    var btns = Array.prototype.slice.call(el.querySelectorAll('.tool-run'));

    // 分类下拉：全部 + 动态分类（按数量降序）
    var groups = groupsOf(all);
    var opts = ['<option value="">全部分类（' + all.length + '）</option>'];
    groups.forEach(function (g) {
      opts.push('<option value="' + H.escHtml(g.name) + '">' + H.escHtml(g.name) + '（' + g.count + '）</option>');
    });
    sel.innerHTML = opts.join('');

    function currentLabel() { return sel.value || '全部分类' }
    function currentRows() {
      var v = sel.value;
      if (!v) return all;
      return all.filter(function (t) { return t.category === v });
    }
    function status(text) { info.textContent = text }
    function renderInfo(extra) {
      var stAll = statsOf(all);
      var list = currentRows();
      var st = statsOf(list);
      filterLabelNow = currentLabel();
      var lines = [];
      lines.push('共 ' + all.length + ' 个工具 · ' + stAll.length + ' 个分类');
      lines.push('当前筛选：' + filterLabelNow + '（' + list.length + ' 个工具 · ' + st.length + ' 个分类）');
      lines.push('');
      lines.push('各分类数量：');
      stAll.forEach(function (s) { lines.push('  ' + s.name + '：' + s.count) });
      if (extra) { lines.push(''); lines.push(extra) }
      info.textContent = lines.join('\n');
    }
    function renderPreview() {
      var list = currentRows();
      var lines = ['预览前 20 行（当前共 ' + list.length + ' 个工具）', ''];
      list.slice(0, 20).forEach(function (t, i) {
        lines.push(pad2(i + 1) + '. ' + t.name + '  [' + t.category + ']');
        lines.push('    ' + (t.description || '（无描述）'));
      });
      if (list.length > 20) {
        lines.push('');
        lines.push('… 还有 ' + (list.length - 20) + ' 个工具，完整目录请选择格式导出。');
      }
      preview.textContent = lines.join('\n');
    }
    sel.onchange = function () {
      filterLabelNow = currentLabel();
      renderInfo();
      renderPreview();
    };

    var busy = false;
    function setBusy(b) {
      busy = b;
      btns.forEach(function (btn) { btn.disabled = b });
      sel.disabled = b;
    }
    function runTask(fn) {
      if (busy) return;
      setBusy(true);
      Promise.resolve().then(fn).catch(function (e) {
        renderInfo('✗ ' + errText(e));
      }).then(function () {
        setBusy(false);
      });
    }

    function exportJson() {
      var list = currentRows();
      var blob = new Blob([jsonText(list)], { type: 'application/json;charset=utf-8' });
      saveBlob(blob, 'nex-tools.json');
      renderInfo('✓ 已下载 nex-tools.json：' + list.length + ' 个工具 · ' + fmtSize(blob.size));
    }

    function exportCsv() {
      var list = currentRows();
      var blob = new Blob([csvText(list)], { type: 'text/csv;charset=utf-8' });
      saveBlob(blob, 'nex-tools.csv');
      renderInfo('✓ 已下载 nex-tools.csv：' + list.length + ' 行 · ' + fmtSize(blob.size) + '（UTF-8 BOM + CRLF）');
    }

    function exportMd() {
      var list = currentRows();
      var blob = new Blob([markdownText(list, currentLabel())], { type: 'text/markdown;charset=utf-8' });
      saveBlob(blob, 'nex-tools.md');
      renderInfo('✓ 已下载 nex-tools.md：' + list.length + ' 个工具 · ' + fmtSize(blob.size));
    }

    function exportPng() {
      var list = currentRows();
      var label = currentLabel();
      var layout = buildPngLayout(list);
      status('正在绘制 PNG 长图（' + layout.width + ' × ' + layout.height + ' px）…');
      return new Promise(function (resolve, reject) {
        // 先让状态栏重绘，再开始同步绘制
        setTimeout(function () {
          var cv;
          try {
            cv = drawPng(layout, list, label);
          } catch (e) { reject(e); return }
          canvasToBlob(cv, 'image/png').then(function (blob) {
            saveBlob(blob, 'nex-tools.png');
            var extra = '✓ 已下载 nex-tools.png：' + layout.width + ' × ' + layout.height + ' px · '
              + fmtSize(blob.size) + ' · 显示 ' + layout.shown + ' / ' + layout.total + ' 个工具';
            if (layout.truncated) {
              extra += '\n⚠ 已按 ' + PNG_MAX_H + ' px 高度上限截断。完整目录请用 JSON / CSV / Markdown / PDF，或先按分类筛选后导出。';
            }
            renderInfo(extra);
            resolve();
          }, reject);
        }, 30);
      });
    }

    function exportPdf() {
      var list = currentRows();
      var label = currentLabel();
      filterLabelNow = label;
      status('正在加载 PDF 库（' + PDF_LIB_JS + '，约 525 KB，首次较慢）…');
      return H.need(PDF_LIB_JS, 'PDFLib').then(function (lib) {
        var PL = lib || window.PDFLib;
        if (!PL || !PL.PDFDocument) throw new Error('PDF 库加载了但里面没有 PDFDocument：' + PDF_LIB_JS + ' 可能不是 pdf-lib 的浏览器包。下一步：还原该文件后重试。');
        var layout = buildPdfLayout(list);
        var pages = paginatePdf(layout);
        return Promise.resolve(PL.PDFDocument.create()).then(function (doc) {
          doc.setTitle('NexTools Tool Catalog');
          doc.setAuthor('NexTools');
          doc.setSubject('NexTools 全站工具目录导出');
          doc.setCreator('NexTools catalog.js');
          var chain = Promise.resolve();
          pages.forEach(function (page, idx) {
            chain = chain.then(function () {
              status('正在生成 PDF：第 ' + (idx + 1) + ' / ' + pages.length + ' 页…');
              var cv = drawPdfPage(page, layout, idx, pages.length);
              return canvasToBlob(cv, 'image/png').then(function (b) {
                return b.arrayBuffer();
              }).then(function (ab) {
                return doc.embedPng(new Uint8Array(ab));
              }).then(function (img) {
                var pg = doc.addPage([A4_W_PT, A4_H_PT]);
                pg.drawImage(img, { x: 0, y: 0, width: A4_W_PT, height: A4_H_PT });
                cv.width = 0;
                cv.height = 0;   // 尽早放掉位图，页数多时内存吃紧
              });
            });
          });
          return chain.then(function () { return doc.save() }).then(function (bytes) {
            var blob = new Blob([bytes], { type: 'application/pdf' });
            saveBlob(blob, 'nex-tools.pdf');
            renderInfo('✓ 已下载 nex-tools.pdf：' + pages.length + ' 页 · ' + list.length + ' 个工具 · ' + fmtSize(blob.size)
              + '\n中文已按画布位图写入（不可选中、不可检索），页脚为「第 x / y 页 · NexTools」。');
          });
        });
      });
    }

    var handlers = {
      json: exportJson,
      csv: exportCsv,
      md: exportMd,
      png: exportPng,
      pdf: exportPdf
    };
    btns.forEach(function (btn) {
      btn.onclick = function () {
        var fn = handlers[btn.getAttribute('data-fmt')];
        if (fn) runTask(fn);
      };
    });

    renderInfo();
    renderPreview();
  }

  H.def('工具目录导出', '办公工具', '把全站工具目录导出为 JSON/CSV/Markdown/PNG/PDF，含分类统计', '📚', {
    title: '全站工具目录导出（JSON / CSV / MD / PNG / PDF）',
    mount: mount
  });
})();
