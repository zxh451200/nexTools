/* NexTools 门户 · 分组「可打印纸张 + 文本规范 + 词表检测」
 * 全部本地计算：Canvas 绘制整页位图 → pdf-lib 合成 PDF；文本类用 vendor/pangu.umd.js 与原生字符串匹配。
 * 不联网、不 fetch、不内置任何词库。 */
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
  function pt2mm(pt) { return (pt / 72 * 25.4) }
  function mm(pt) { return pt2mm(pt).toFixed(1) + ' mm' }
  function nums(el) { return Array.prototype.slice.call(el.querySelectorAll('.tool-num')) }
  function sels(el) { return Array.prototype.slice.call(el.querySelectorAll('.tool-sel')) }
  function ins(el) { return Array.prototype.slice.call(el.querySelectorAll('textarea.tool-in, input.tool-in')) }
  function chk(el, s) { var c = el.querySelector(s); return !!(c && c.checked) }
  function numAt(el, i, dflt, lo, hi, name) {
    var box = nums(el), v = box[i] ? Number(box[i].value) : NaN;
    if (!isFinite(v)) v = dflt;
    if (!isFinite(v)) throw new Error((name || '数值') + '请填写数字');
    v = Math.round(v);
    if (lo != null && v < lo) throw new Error((name || '数值') + '不能小于 ' + lo + '（当前 ' + v + '）');
    if (hi != null && v > hi) throw new Error((name || '数值') + '不能大于 ' + hi + '（当前 ' + v + '）');
    return v;
  }
  function numFloat(el, i, dflt, lo, hi, name) {
    var box = nums(el), v = box[i] ? Number(box[i].value) : NaN;
    if (!isFinite(v)) v = dflt;
    if (!isFinite(v)) throw new Error((name || '数值') + '请填写数字');
    if (lo != null && v < lo) throw new Error((name || '数值') + '不能小于 ' + lo);
    if (hi != null && v > hi) throw new Error((name || '数值') + '不能大于 ' + hi);
    return v;
  }
  function ctx2d(cv) {
    var c = cv.getContext && cv.getContext('2d');
    if (!c) throw new Error('当前环境不支持 Canvas 2D，无法绘制页面');
    return c;
  }
  function blobFrom(cv, type) {
    if (!cv.toBlob) throw new Error('当前浏览器不支持 canvas.toBlob，无法导出位图');
    return new Promise(function (res, rej) {
      cv.toBlob(function (b) {
        if (!b) rej(new Error('画布导出失败（位图过大或内存不足，请降低位图倍率或减少页数）'));
        else res(b);
      }, type);
    });
  }
  // 中文字体只能靠 canvas：pdf-lib 内置标准字体是 WinAnsi，drawText 画不出中文，
  // 所以本文件的每个 PDF 都是「整页位图 + embedPng」，不往 PDF 里写文字。
  var FONT_HEAD = '700 15px system-ui,-apple-system,"PingFang SC","Microsoft YaHei","Noto Sans CJK SC",sans-serif';
  var FONT_BODY = '12px system-ui,-apple-system,"PingFang SC","Microsoft YaHei","Noto Sans CJK SC",sans-serif';
  var FONT_SMALL = '9px system-ui,-apple-system,"PingFang SC","Microsoft YaHei",sans-serif';
  function A4() { return [595.28, 841.89] }
  function pageWHRot(land) { var s = A4(); return land ? [s[1], s[0]] : [s[0], s[1]] }

  function newPage(w, h, scale) {
    var cv = document.createElement('canvas');
    cv.width = Math.round(w * scale); cv.height = Math.round(h * scale);
    var ctx = ctx2d(cv);
    ctx.scale(scale, scale);
    ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, w, h);
    return { cv: cv, ctx: ctx, w: w, h: h };
  }
  // 本项目的 pdf-lib 打包版里 create()/embedPng()/save() 全部返回 Promise，逐串 await 后再 save
  function pdfFromPages(pages) {
    return H.need('vendor/pdf-lib.min.js', 'PDFLib').then(function (PL) {
      if (!PL || !PL.PDFDocument) throw new Error('PDF 生成库未加载（vendor/pdf-lib.min.js 缺失）');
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
                p.cv.width = 0; p.cv.height = 0;   // 及时释放画布内存，多页时避免浏览器拒绝再次 toBlob
              });
          });
        });
        return chain.then(function () { return d.save() });
      });
    });
  }
  function inkPageNo(ctx, W, Hh, mar, p, total) {
    ctx.fillStyle = '#8a97a8'; ctx.font = FONT_SMALL;
    ctx.textAlign = 'right'; ctx.textBaseline = 'alphabetic';
    ctx.fillText('第 ' + p + ' / ' + total + ' 页', W - mar, Hh - mar + 2);
  }
  function boundaryBlock(extra) {
    return ['', '能力边界：每页是整幅位图（PNG 内嵌），PDF 里的线与字都不能选中、检索、复制或再编辑；',
      '线距与间距按 pt 计算（1 pt = 1/72 英寸），打印时请在打印对话框选「实际大小 / 100%」，',
      '选「适应页面」会整体缩放，标称尺寸就不准了；页面上出现的中文取决于本机字体，',
      '换一台机器或系统缺该字体时会回退成默认字形，排版位置可能略有偏移。' + (extra || '')].join('\n');
  }

  // ───────────────────────── ① 五线谱纸生成 ─────────────────────────
  var STAFF_KINDS = {
    staff: { label: '五线谱（高音谱表，5 线）', lines: 5, grand: false },
    staffBass: { label: '五线谱（低音谱表，5 线）', lines: 5, grand: false },
    grand: { label: '五线谱（高音 + 低音成对，钢琴谱表）', lines: 5, grand: true },
    tab: { label: '六线谱（吉他 Tab，6 线）', lines: 6, grand: false }
  };

  H.def('五线谱纸生成', '设计工具', '自定义谱表式样与间距，生成可打印的五线谱 / 六线谱空白谱纸 PDF', '♫', {
    title: '五线谱纸生成（Canvas 绘制整页位图 + pdf-lib 合成 A4）',
    samples: ['第 3 课 · C 大调音阶练习', '2', '6', '7', '44'],
    sampleSel: ['staff', '4', 'p', '3'],
    mount: function (el) {
      el.innerHTML = '<input class="tool-in" placeholder="页眉文字，如：第 3 课 · C 大调音阶练习" aria-label="页眉文字">'
        + '<div class="tool-bar">'
        + '<label class="tool-lbl">谱式 <select class="tool-sel">'
        + '<option value="staff" selected>五线谱 · 高音（5 线）</option>'
        + '<option value="staffBass">五线谱 · 低音（5 线）</option>'
        + '<option value="grand">五线谱 · 高低音成对（钢琴）</option>'
        + '<option value="tab">六线谱 · 吉他 Tab（6 线）</option></select></label>'
        + '<label class="tool-lbl">页数 <input class="tool-num" type="number" value="2" min="1" max="20" style="width:70px"></label>'
        + '<label class="tool-lbl">每页谱表 <input class="tool-num" type="number" value="6" min="1" max="14" style="width:70px"> 行</label>'
        + '<label class="tool-lbl">线距 <input class="tool-num" type="number" value="7" min="4" max="16" step="0.5" style="width:76px"> pt</label>'
        + '<label class="tool-lbl">谱表间距 <input class="tool-num" type="number" value="44" min="14" max="140" step="1" style="width:76px"> pt</label>'
        + '<label class="tool-lbl">小节 <select class="tool-sel">'
        + '<option value="none">不画小节线</option>'
        + '<option value="4" selected>每行 4 小节</option>'
        + '<option value="6">每行 6 小节</option>'
        + '<option value="8">每行 8 小节</option>'
        + '<option value="12">每行 12 小节</option></select></label>'
        + '<label class="tool-lbl">纸张 <select class="tool-sel">'
        + '<option value="p" selected>A4 纵向</option><option value="l">A4 横向</option></select></label>'
        + '<label class="tool-lbl">位图 <select class="tool-sel">'
        + '<option value="2">2 倍（≈144 dpi）</option>'
        + '<option value="3" selected>3 倍（≈216 dpi）</option>'
        + '<option value="4">4 倍（≈288 dpi）</option></select></label>'
        + '<label class="tool-lbl"><input class="tool-c1" type="checkbox" checked> 画页码</label>'
        + '<button class="primary tool-run">生成 PDF</button><button class="tool-copy">复制说明</button><button class="tool-dl">下载 PDF</button>'
        + '</div><pre class="tool-out"></pre>';
      var bytesOut = null;
      H.bind(el, function () {
        bytesOut = null;   // 一旦这次生成失败或参数变了，旧的 PDF 立刻不可下载，避免拿到上一张
        var kind = STAFF_KINDS[sels(el)[0].value] ? sels(el)[0].value : 'staff';
        var K = STAFF_KINDS[kind];
        var barSel = sels(el)[1].value;
        var land = sels(el)[2].value === 'l';
        var scale = Math.max(1, Math.round(Number(sels(el)[3].value) || 3));
        var pages = numAt(el, 0, 2, 1, 20, '页数');
        var perPage = numAt(el, 1, 6, 1, 14, '每页谱表数');
        var lineGap = numFloat(el, 2, 7, 4, 16, '线距');
        var gap = numFloat(el, 3, 44, 14, 140, '谱表间距');
        var header = ins(el)[0].value.trim();
        var barsRaw = Number(barSel);
        var bars = isFinite(barsRaw) && barsRaw > 1 ? Math.round(barsRaw) : 0;
        var withNo = chk(el, '.tool-c1');

        var sz = pageWHRot(land), W = sz[0], Hh = sz[1];
        var mar = Math.max(28, Math.min(56, W * 0.065));
        var headH = 24, footH = withNo ? 16 : 4;
        var staffH = (K.lines - 1) * lineGap;
        var pairGap = K.grand ? Math.max(10, lineGap * 2.6) : 0;
        var systemH = K.grand ? staffH * 2 + pairGap : staffH;
        var lineW = 0.8;
        var avail = Hh - mar * 2 - headH - footH - 6;   // 预留 6 pt 起笔空白，最后一行不会压到页码
        var needed = perPage * systemH + (perPage - 1) * gap;
        if (needed > avail) {
          var maxFit = Math.floor((avail + gap) / (systemH + gap));
          throw new Error('每页 ' + perPage + (K.grand ? ' 个高低音系统' : ' 行谱表') + '需要 ' + needed.toFixed(1) + ' pt 高，A4 '
            + (land ? '横向' : '纵向') + ' 去掉页眉页脚只剩 ' + avail.toFixed(1) + ' pt。'
            + '请把每页谱表数改成 ' + Math.max(1, maxFit) + ' 及以下，或把谱表间距（现 ' + gap
            + ' pt）/ 线距（现 ' + lineGap + ' pt）改小'
            + (land ? '（横向比纵向矮，换纵向可多放 ' + Math.round((841.89 - 595.28) / (systemH + gap)) + ' 个）'
                    : '（纵向已是可用高度最大的方向，只能减行数或间距）') + '。');
        }
        if (W - mar * 2 < 120) throw new Error('页边距过大，谱表可用宽度不足 120 pt');

        var list = [];
        for (var p = 0; p < pages; p++) {
          var pg = newPage(W, Hh, scale), ctx = pg.ctx;
          ctx.textBaseline = 'alphabetic';
          ctx.fillStyle = '#222222'; ctx.font = FONT_HEAD; ctx.textAlign = 'left';
          ctx.fillText(header || '空白谱纸', mar, mar + 12);
          ctx.font = FONT_SMALL; ctx.fillStyle = '#8a97a8'; ctx.textAlign = 'right';
          ctx.fillText(K.label + (bars ? ' · 每行 ' + bars + ' 小节' : ' · 无小节线'), W - mar, mar + 11);
          ctx.strokeStyle = '#dfe6ee'; ctx.lineWidth = 0.5;
          ctx.beginPath(); ctx.moveTo(mar, mar + 17); ctx.lineTo(W - mar, mar + 17); ctx.stroke();

          var x0 = mar, x1 = W - mar;
          var y = mar + headH + 6;
          ctx.strokeStyle = '#333333'; ctx.lineWidth = lineW; ctx.setLineDash([]);
          for (var s = 0; s < perPage; s++) {
            drawStaff(ctx, x0, x1, y, K.lines, lineGap, bars, K.grand, pairGap, lineW);
            y += systemH + gap;
          }
          if (withNo) inkPageNo(ctx, W, Hh, mar, p + 1, pages);
          list.push(pg);
        }
        H.set(el, '正在绘制 ' + pages + ' 页 ' + Math.round(W * scale) + '×' + Math.round(Hh * scale) + ' px 位图…');
        return pdfFromPages(list).then(function (b) {
          bytesOut = b;
          var px = Math.round(W * scale) + '×' + Math.round(Hh * scale) + ' px';
          H.set(el, [
            '谱式    : ' + K.label + '，单谱表高 ' + staffH.toFixed(1) + ' pt（线距 ' + lineGap + ' pt）'
              + (K.grand ? '，一对高低音再加 ' + pairGap.toFixed(1) + ' pt 间隙 → 每系统 ' + systemH.toFixed(1) + ' pt' : ''),
            '版面    : ' + pages + ' 页 × 每页 ' + perPage + (K.grand ? ' 个高低音系统（每系统 2 条谱表，全 PDF 共 ' + (pages * perPage * 2) + ' 条）' : ' 行谱表（全 PDF 共 ' + (pages * perPage) + ' 条）')
              + '，谱表间距 ' + gap.toFixed(1) + ' pt（≈ ' + mm(gap) + '）',
            '小节    : ' + (bars ? '每行 ' + bars + ' 小节，已画 ' + (bars - 1) + ' 条内小节线 + 收尾线' : '未画小节线（只有起始竖线）'),
            '线宽    : ' + lineW + ' pt（≈ ' + mm(lineW) + '，位图里为 ' + (lineW * scale).toFixed(1) + ' px）',
            '纸张    : A4 ' + (land ? '横向' : '纵向') + ' ' + W.toFixed(2) + '×' + Hh.toFixed(2) + ' pt，页边距 ' + mm(mar),
            '位图    : ' + scale + ' 倍放大 → ' + px + ' / 页，约 ' + Math.round(72 * scale) + ' dpi 等效',
            'PDF     : ' + fmtSize(b.length) + '（' + pages + ' 页，全部为内嵌 PNG）', '',
            boundaryBlock('本工具只画谱表线，不画谱号、拍号、调号与小节内的任何音符：'
              + '谱号与拍号请打印后手写，或在矢量排版软件里叠加。要能播放/自动移调的乐谱请用制谱软件（MusicXML 类），'
              + '要练字格纸请用「田字格米字格字帖」，要空白行列表格请用「空白表格纸」。')
          ].join('\n'));
        });
      });
      H.bindCopy(el);
      H.download(el, 'staff-paper.pdf', function () {
        if (!bytesOut) throw new Error('先点击「生成 PDF」');
        return new Blob([bytesOut], { type: 'application/pdf' });
      });
    }
  });

  // 单条谱表：lines 条等距横线 + 左侧起始竖线（+ 可选等分小节线与收尾竖线）；grand 时再连一条括弧竖线
  function drawStaff(ctx, x0, x1, yTop, lines, lineGap, bars, grand, pairGap, lineW) {
    var staffH = (lines - 1) * lineGap;
    ctx.strokeStyle = '#333333'; ctx.lineWidth = lineW; ctx.setLineDash([]);
    ctx.beginPath();
    for (var i = 0; i < lines; i++) {
      var y = yTop + i * lineGap;
      ctx.moveTo(x0, y); ctx.lineTo(x1, y);
    }
    ctx.stroke();
    // 起始竖线（跨满本条谱表）
    ctx.lineWidth = Math.max(1, lineW);
    ctx.beginPath(); ctx.moveTo(x0, yTop); ctx.lineTo(x0, yTop + staffH); ctx.stroke();
    // 成对谱表：用一条细竖线把高音与低音连起来（代替花括号）
    if (grand) {
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(x0 - 5, yTop); ctx.lineTo(x0 - 5, yTop + staffH * 2 + pairGap); ctx.stroke();
      ctx.beginPath();
      var y2 = yTop + staffH + pairGap;
      for (var k = 0; k < lines; k++) { ctx.moveTo(x0, y2 + k * lineGap); ctx.lineTo(x1, y2 + k * lineGap) }
      ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x0, y2); ctx.lineTo(x0, y2 + staffH); ctx.stroke();
    }
    var bottom = grand ? yTop + staffH * 2 + pairGap : yTop + staffH;
    if (bars > 1) {
      var w = (x1 - x0) / bars;
      ctx.lineWidth = lineW * 0.9;
      ctx.beginPath();
      for (var b = 1; b < bars; b++) {
        var bx = x0 + b * w;
        if (grand) {
          ctx.moveTo(bx, yTop); ctx.lineTo(bx, yTop + staffH);
          ctx.moveTo(bx, yTop + staffH + pairGap); ctx.lineTo(bx, bottom);
        } else { ctx.moveTo(bx, yTop); ctx.lineTo(bx, bottom) }
      }
      ctx.stroke();
      ctx.lineWidth = Math.max(1, lineW);
      ctx.beginPath(); ctx.moveTo(x1, yTop); ctx.lineTo(x1, bottom); ctx.stroke();
    } else if (bars === 1) {
      ctx.lineWidth = Math.max(1, lineW);
      ctx.beginPath(); ctx.moveTo(x1, yTop); ctx.lineTo(x1, bottom); ctx.stroke();
    }
  }

  // ───────────────────────── ② 课程表纸生成 ─────────────────────────
  var WEEK = ['星期一', '星期二', '星期三', '星期四', '星期五', '星期六', '星期日'];

  H.def('课程表纸生成', '设计工具', '星期列数、节次数、行高自定义，可预填课程或生成空白课程表 PDF', '▦', {
    title: '课程表纸生成（Canvas 绘制整页位图 + pdf-lib 合成 A4）',
    samples: ['三年级 2 班 课程表', null, '语文|数学|英语|物理|化学\n语文|数学|英语|物理|化学\n数学|语文|英语|物理|化学', '5', '8', '46', '32'],
    sampleSel: ['3', 'p', '3'],
    mount: function (el) {
      el.innerHTML = '<input class="tool-in" placeholder="标题文字，如：三年级 2 班 课程表" aria-label="标题文字">'
        + '<div class="tool-bar">'
        + '<label class="tool-lbl">列标题 <input class="tool-in" placeholder="可选，用 , 或 | 分隔覆盖默认星期，如 周一,周二,周三,周四,周五" style="width:340px" aria-label="列标题"></label>'
        + '<textarea class="tool-in" rows="3" placeholder="可选：每行一节课、用 | 分列（留空就生成空白表）。例：语文 王老师|数学|英语|物理|化学" aria-label="课程内容" style="width:100%;margin-top:8px"></textarea>'
        + '<label class="tool-lbl">星期列 <input class="tool-num" type="number" value="5" min="3" max="10" style="width:70px"></label>'
        + '<label class="tool-lbl">节次 <input class="tool-num" type="number" value="8" min="4" max="12" style="width:70px"></label>'
        + '<label class="tool-lbl">行高 <input class="tool-num" type="number" value="46" min="20" max="90" style="width:76px"> pt</label>'
        + '<label class="tool-lbl">页边距 <input class="tool-num" type="number" value="32" min="16" max="70" style="width:76px"> pt</label>'
        + '<label class="tool-lbl">上下午 <select class="tool-sel">'
        + '<option value="none">不分隔</option><option value="2">第 2 节后</option>'
        + '<option value="3" selected>第 3 节后</option><option value="4">第 4 节后</option>'
        + '<option value="5">第 5 节后</option><option value="6">第 6 节后</option></select></label>'
        + '<label class="tool-lbl">纸张 <select class="tool-sel">'
        + '<option value="p" selected>A4 纵向</option><option value="l">A4 横向</option></select></label>'
        + '<label class="tool-lbl">位图 <select class="tool-sel">'
        + '<option value="2">2 倍（≈144 dpi）</option><option value="3" selected>3 倍（≈216 dpi）</option>'
        + '<option value="4">4 倍（≈288 dpi）</option></select></label>'
        + '<label class="tool-lbl"><input class="tool-c1" type="checkbox" checked> 表头下方画姓名/日期填写行</label>'
        + '<label class="tool-lbl"><input class="tool-c2" type="checkbox" checked> 表头底色</label>'
        + '<button class="primary tool-run">生成 PDF</button><button class="tool-copy">复制说明</button><button class="tool-dl">下载 PDF</button>'
        + '</div><pre class="tool-out"></pre>';
      var bytesOut = null;
      H.bind(el, function () {
        bytesOut = null;   // 这次生成失败或改了参数，就别再让用户下到上一张 PDF
        var title = ins(el)[0].value.trim() || '课程表';
        var rawHead = ins(el)[1].value.trim();
        var sepSel = sels(el)[0].value;
        var land = sels(el)[1].value === 'l';
        var scale = Math.max(1, Math.round(Number(sels(el)[2].value) || 3));
        var cols = numAt(el, 0, 5, 3, 10, '星期列数');
        var rows = numAt(el, 1, 8, 4, 12, '节次数');
        var rowH = numAt(el, 2, 46, 20, 90, '行高');
        var mar = numAt(el, 3, 32, 16, 70, '页边距');
        var sepAfterRaw = Number(sepSel);
        var sepAfter = isFinite(sepAfterRaw) && sepAfterRaw > 0 ? Math.max(1, Math.min(rows - 1, Math.round(sepAfterRaw))) : 0;
        var withFill = chk(el, '.tool-c1');
        var rawLessons = ins(el)[2] ? ins(el)[2].value.trim() : '';
        var lessonRows = [], lessonDrawn = 0, lessonTrunc = 0;
        if (rawLessons) {
          var ll = rawLessons.split(/\r?\n/).map(function (x) { return x.trim() }).filter(function (x) { return x !== ''; });
          if (ll.length > rows) throw new Error('课程内容填了 ' + ll.length + ' 行，但节次只有 ' + rows + ' 节：请删掉多余行，或把节次改到 ' + ll.length + ' 以上');
          for (var li = 0; li < ll.length; li++) {
            var cs = ll[li].split(/[|｜]/).map(function (x) { return x.trim() });
            if (cs.length > cols) throw new Error('第 ' + (li + 1) + ' 行课程有 ' + cs.length + ' 列，但星期列只有 ' + cols + ' 列：请用 | 分列并保持列数一致');
            lessonRows.push(cs);
          }
        }
        var headFill = chk(el, '.tool-c2');

        var heads;
        if (rawHead) {
          heads = rawHead.split(/[,，|\n]+/).map(function (x) { return x.trim() }).filter(Boolean);
          if (heads.length !== cols) throw new Error('列标题填了 ' + heads.length + ' 项，但星期列是 ' + cols + ' 列，请让两者一致');
        } else {
          heads = [];
          for (var i = 0; i < cols; i++) heads.push(WEEK[i] || ('第 ' + (i + 1) + ' 列'));
        }
        var sz = pageWHRot(land), W = sz[0], Hh = sz[1];
        var firstW = Math.max(44, Math.min(96, rowH * 1.15));
        var colW = (W - mar * 2 - firstW) / cols;
        if (colW < 34) throw new Error(cols + ' 个星期列（每列最少 34 pt）加 ' + firstW + ' pt 的节次列需要 '
          + (firstW + cols * 34).toFixed(0) + ' pt，可用宽度只有 ' + (W - mar * 2).toFixed(1) + ' pt：请减少星期列数、'
          + '减小页边距（现 ' + mar + ' pt）或改用 A4 ' + (land ? '纵向' : '横向'));
        var titleH = 30, headRowH = Math.max(18, rowH * 0.55), bandH = Math.max(14, rowH * 0.4);
        var fillH = withFill ? Math.max(20, rowH * 0.5) : 0, fillGap = withFill ? 10 : 0;
        var bands = sepAfter ? 2 : 0;
        var needH = titleH + headRowH + rows * rowH + bands * bandH + fillGap + fillH + 4;
        if (needH > Hh - mar * 2) {
          var freeH = Hh - mar * 2 - titleH - headRowH - bands * bandH - fillGap - fillH - 4;
          var fitRowH = Math.floor(freeH / rows);
          var fit = Math.floor(freeH / rowH);
          throw new Error('一张 A4 ' + (land ? '横向' : '纵向') + ' 在页边距 ' + mar + ' pt 下需要 ' + needH.toFixed(0)
            + ' pt，只有 ' + (Hh - mar * 2).toFixed(0) + ' pt：请把节次降到 ' + Math.max(4, Math.min(12, fit))
            + ' 节，或把行高改到 ' + Math.max(20, Math.min(90, fitRowH)) + ' pt 以内，或把页边距从 ' + mar
            + ' pt 减小' + (land ? '；换成 A4 纵向（更高的方向）可多放 ' + Math.floor((841.89 - 595.28) / rowH) + ' 节'
                             : '；纵向已是可用高度最大的方向，换横向只会更矮') + '。');
        }

        var pg = newPage(W, Hh, scale), ctx = pg.ctx;
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#222222'; ctx.font = FONT_HEAD; ctx.textAlign = 'center';
        ctx.fillText(title, W / 2, mar + 10);
        var x0 = mar, y = mar + titleH;
        // 表头行
        ctx.font = '700 11px system-ui,-apple-system,"PingFang SC","Microsoft YaHei",sans-serif';
        if (headFill) { ctx.fillStyle = '#eef3fb'; ctx.fillRect(x0, y, W - mar * 2, headRowH) }
        ctx.strokeStyle = '#6b7f99'; ctx.lineWidth = 1; ctx.strokeRect(x0, y, W - mar * 2, headRowH);
        ctx.fillStyle = '#222222';
        ctx.textAlign = 'center';
        ctx.fillText('节次', x0 + firstW / 2, y + headRowH / 2);
        for (var c = 0; c < cols; c++) {
          var cx = x0 + firstW + c * colW;
          if (c) { ctx.beginPath(); ctx.moveTo(cx, y); ctx.lineTo(cx, y + headRowH); ctx.stroke() }
          ctx.beginPath(); ctx.moveTo(cx + colW, y); ctx.lineTo(cx + colW, y + headRowH); ctx.stroke();
          ctx.textAlign = 'center';
          ctx.fillText(fitLabel(ctx, heads[c], colW - 8), cx + colW / 2, y + headRowH / 2);
        }
        y += headRowH;
        // 内容网格：从上往下单趟绘制，分隔条插在它前面的行序位置（不做任何事后挪动）
        var gridBottom = y, totalW = W - mar * 2;
        ctx.strokeStyle = '#8f9fb4'; ctx.lineWidth = 0.8;
        for (var rr = 1; rr <= rows; rr++) {
          if (sepAfter && rr === 1) gridBottom = drawBand(ctx, x0, gridBottom, totalW, bandH, '上午');
          if (sepAfter && rr === sepAfter + 1) gridBottom = drawBand(ctx, x0, gridBottom, totalW, bandH, '下午');
          drawRowCells(ctx, x0, gridBottom, firstW, colW, cols, rowH, '第 ' + rr + ' 节');
          if (lessonRows[rr - 1]) {
            var lf = Math.max(8, Math.min(13, rowH * 0.26));
            for (var cc2 = 0; cc2 < cols; cc2++) {
              var cell = lessonRows[rr - 1][cc2];
              if (!cell) continue;
              var cx2 = x0 + firstW + cc2 * colW + colW / 2;
              ctx.font = '400 ' + lf + 'px system-ui,-apple-system,"PingFang SC","Microsoft YaHei",sans-serif';
              ctx.fillStyle = '#1d2b3f'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
              var shown = fitLabel(ctx, cell, colW - 8);
              if (shown !== cell) lessonTrunc++;
              ctx.fillText(shown, cx2, gridBottom + rowH / 2);
              lessonDrawn++;
            }
          }
          gridBottom += rowH;
        }
        if (withFill) {
          var fy = gridBottom + 10;
          ctx.strokeStyle = '#c3ccd8'; ctx.lineWidth = 0.8;
          ctx.fillStyle = '#556374'; ctx.font = FONT_BODY; ctx.textAlign = 'left';
          ctx.fillText('姓名：', x0, fy + fillH / 2);
          ctx.fillText('班级：', x0 + (W - mar * 2) / 3, fy + fillH / 2);
          ctx.fillText('日期：', x0 + (W - mar * 2) * 2 / 3, fy + fillH / 2);
          var lx = [x0 + 40, x0 + (W - mar * 2) / 3 + 40, x0 + (W - mar * 2) * 2 / 3 + 40];
          var lw2 = colW * 0.8;
          ctx.beginPath();
          lx.forEach(function (lxp) { ctx.moveTo(lxp, fy + fillH / 2 + 6); ctx.lineTo(lxp + lw2, fy + fillH / 2 + 6) });
          ctx.stroke();
          gridBottom = fy + fillH;
        }
        ctx.fillStyle = '#8a97a8'; ctx.font = FONT_SMALL; ctx.textAlign = 'right'; ctx.textBaseline = 'alphabetic';
        ctx.fillText(cols + ' 列 × ' + rows + ' 节 · ' + (land ? 'A4 横向' : 'A4 纵向'), W - mar, Math.min(Hh - mar + 2, gridBottom + 14));

        bytesOut = null;
        H.set(el, '正在绘制 1 页 ' + Math.round(W * scale) + '×' + Math.round(Hh * scale) + ' px 位图…');
        return pdfFromPages([pg]).then(function (b) {
          bytesOut = b;
          H.set(el, [
            '结构    : ' + cols + ' 个星期列 + 1 个节次列，' + rows + ' 节课' + (sepAfter ? '，含「上午 / 下午」分隔条（第 ' + sepAfter + ' 节后）' : '，无上下午分隔'),
            '表头    : ' + heads.join(' / ') + '（第 1 列固定为「节次」）',
            '课程    : ' + (lessonRows.length ? '填入 ' + lessonDrawn + ' 格' + (lessonTrunc ? '（其中 ' + lessonTrunc + ' 格文字过长已截断）' : '') : '未填，留空手写'),
            '单元格  : 节次列 ' + mm(firstW) + ' 宽，星期列 ' + mm(colW) + ' 宽 × ' + mm(rowH) + ' 高；标题区 ' + mm(titleH) + (withFill ? '，姓名/日期填写行 ' + mm(fillH) : ''),
            '版面    : A4 ' + (land ? '横向' : '纵向') + ' ' + W.toFixed(2) + '×' + Hh.toFixed(2) + ' pt，页边距 ' + mm(mar) + '，用掉 ' + ((gridBottom - mar) / (Hh - mar * 2) * 100).toFixed(0) + '% 版面',
            '位图    : ' + scale + ' 倍放大 → ' + Math.round(W * scale) + '×' + Math.round(Hh * scale) + ' px，约 ' + Math.round(72 * scale) + ' dpi 等效',
            'PDF     : ' + fmtSize(b.length) + '，1 页（内嵌 PNG）', '',
            boundaryBlock('课程内容是可选的：每行一节课、用 | 分列，按行优先填进格子；没填的格子留空手写。'
              + '文字放不下时会按列宽截断（报告里会给截断格数），请缩短或减少列数。'
              + 'PDF 仍是位图：格子里的字不可选中、复制或检索；内容超过一页不会自动分页。'
              + '要能编辑、统计、改课的电子表格，请用「CSV 工具」「Excel 转 PDF」或「空白表格纸」。')
          ].join('\n'));
        });
      });
      H.bindCopy(el);
      H.download(el, 'schedule-paper.pdf', function () {
        if (!bytesOut) throw new Error('先点击「生成 PDF」');
        return new Blob([bytesOut], { type: 'application/pdf' });
      });
    }
  });

  function fitLabel(ctx, s, maxW) {
    if (ctx.measureText(s).width <= maxW) return s;
    var arr = Array.from(s), cut = '';
    for (var i = 0; i < arr.length; i++) {
      if (ctx.measureText(cut + arr[i] + '…').width > maxW) break;
      cut += arr[i];
    }
    return (cut || arr.slice(0, 1).join('')) + '…';
  }
  function drawRowCells(ctx, x, y, firstW, colW, cols, rowH, label) {
    ctx.strokeStyle = '#8f9fb4'; ctx.lineWidth = 0.8;
    ctx.strokeRect(x, y, firstW + colW * cols, rowH);
    ctx.beginPath(); ctx.moveTo(x + firstW, y); ctx.lineTo(x + firstW, y + rowH); ctx.stroke();
    for (var c = 1; c < cols; c++) {
      var cx = x + firstW + c * colW;
      ctx.beginPath(); ctx.moveTo(cx, y); ctx.lineTo(cx, y + rowH); ctx.stroke();
    }
    ctx.fillStyle = '#556374'; ctx.font = FONT_SMALL; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(label, x + firstW / 2, y + rowH / 2);
  }
  function drawBand(ctx, x, y, w, h, text) {
    ctx.fillStyle = '#f4f7fb'; ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = '#c3ccd8'; ctx.lineWidth = 0.8; ctx.strokeRect(x, y, w, h);
    ctx.fillStyle = '#7a8798'; ctx.font = '700 10px system-ui,-apple-system,"PingFang SC",sans-serif';
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.fillText(text, x + 8, y + h / 2);
    return y + h;
  }
  // ───────────────────────── ③ 中英文自动排版 ─────────────────────────
  var SKIP_TAGS = {
    SCRIPT: 1, STYLE: 1, CODE: 1, PRE: 1, KBD: 1, SAMP: 1, TT: 1, TEXTAREA: 1,
    TITLE: 1, NOSCRIPT: 1, IFRAME: 1, SVG: 1, CANVAS: 1
  };

  H.def('中英文自动排版', '办公工具', 'pangu 规则版：中西文加空格与标点规范，纯文本/HTML 双模式并给差异清单', '␦', {
    title: '中英文自动排版（pangu.js spaceText · 本地处理）',
    samples: ['NexTools于2026年发布，支持JSON、CSV、Markdown等格式，详见https://nextools.app/docs 。\n他说“中文mix”很好。注意:括号( 内侧空格 )会被清理，但全角（ 这样 ）不会，两个  连续空格也不会被压缩。'],
    sampleSel: ['text'],
    mount: function (el) {
      el.innerHTML = '<textarea class="tool-in" rows="8" placeholder="粘贴要排版的纯文本或 HTML" aria-label="待排版内容"></textarea>'
        + '<div class="tool-bar">'
        + '<label class="tool-lbl">模式 <select class="tool-sel">'
        + '<option value="text" selected>全文本（逐字处理整段）</option>'
        + '<option value="html">HTML（只改文本节点）</option></select></label>'
        + '<label class="tool-lbl"><input class="tool-c1" type="checkbox" checked> 逐行体检与差异清单</label>'
        + '<label class="tool-lbl"><input class="tool-c2" type="checkbox" checked> HTML 模式跳过 code / pre / script 等</label>'
        + '<button class="primary tool-run">排版</button><button class="tool-copy">复制结果</button>'
        + '</div><pre class="tool-out"></pre>';
      var last = { out: '', mode: 'text' };
      H.bind(el, function () {
        var src = el.querySelector('textarea.tool-in').value;
        if (!src.trim()) throw new Error('请输入要排版的文本');
        var mode = sels(el)[0].value;
        var report = chk(el, '.tool-c1');
        var skip = chk(el, '.tool-c2');
        if (src.length > 60000) throw new Error('输入 ' + src.length + ' 字符超过 60000 上限，请分段处理（纯正则替换请用其它文本工具）');
        return H.need('vendor/pangu.umd.js', 'pangu').then(function (pg) {
          if (!pg || typeof pg.spaceText !== 'function') throw new Error('pangu 已加载但没有 spaceText 方法，vendor/pangu.umd.js 可能不是官方 UMD 版本');
          var lines = src.split('\n');
          var doubleSpaces = (src.match(/ {2,}/g) || []).length;
          var res, notes = [];
          if (mode === 'html') {
            res = spacingHtml(src, pg, skip, notes);
          } else {
            res = { out: pg.spaceText(src), units: 1, skipped: 0, compliant: 0, normalized: false };
          }
          var afterLines = res.out.split('\n');
          var changedLines = 0;
          for (var li = 0; li < Math.max(lines.length, afterLines.length); li++) {
            if (String(lines[li] == null ? '' : lines[li]) !== String(afterLines[li] == null ? '' : afterLines[li])) changedLines++;
          }
          last.out = res.out; last.mode = mode;
          var rows = [];
          rows.push('模式    : ' + (mode === 'html' ? 'HTML（只改文本节点，标签由浏览器解析）' : '全文本（整段交给 spaceText）'));
          rows.push('库版本  : 调用 spaceText / hasProperSpacing（pangu.umd.js 内部标记 version=' + pg.version + '，vendor/LICENSES.md 登记为 pangu.js 4.1.0，两者不一致，以文件实际导出的方法为准）');
          rows.push('长度    : ' + src.length + ' → ' + res.out.length + ' 字符（净增 ' + (res.out.length - src.length) + '）');
          rows.push('改动    : ' + (mode === 'html'
            ? (res.changed ? res.changed + ' / ' + res.units + ' 个文本节点被改写' : '没有文本节点需要改写（共扫描 ' + res.units + ' 个）')
            : (changedLines ? changedLines + ' 行被改写（整段一次调用，净增 ' + (res.out.length - src.length) + ' 字符）' : '整段无改动')));
          rows.push('行级差异: ' + diffLines(lines, afterLines, report && mode !== 'html').join('；')
            + (mode === 'html' ? '（HTML 模式整份常常是一行，逐行对照没有意义，改动数以文本节点计）' : ''));
          rows.push('体检    : ' + (!report ? '未开启（勾选「逐行体检」可给出每行是否已合规）'
            : mode === 'html'
              ? '逐文本节点调用 hasProperSpacing：处理后 ' + res.compliant + ' / ' + res.units + ' 个节点已合规'
              : checkText(pg, src, res.out)));
          rows.push('遗留    : 输入里有 ' + doubleSpaces + ' 处两个及以上连续空格，输出里还有 ' + (res.out.match(/ {2,}/g) || []).length
            + ' 处 —— spaceText 不压缩已有空格，也不重新折行');
          rows.push('跳过块  : ' + (mode === 'html'
            ? (res.skipped ? res.skipped + ' 个文本节点位于 code / pre / script 等标签内，按设置未改动' : (skip ? '没有需要跳过的标签，全部文本节点都处理了' : '「跳过代码类标签」未勾选，脚本与代码块内的文字也会被处理'))
            : '全文本模式没有标签概念，不适用（要保护代码块请用 HTML 模式或自己剔除代码段）'));
          if (!/[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/u.test(src) && res.out === src) {
            notes.push('输入里检不出中日韩文（汉字 / 假名 / 谚文），spaceText 在这时会整段直接返回原文 —— 本次「零改动」是库的前置条件，不是失败');
          }
          if (res.normalized) rows.push('HTML 结构: 标签本身未被改写，但浏览器解析会规范化 HTML（自动补全、空元素写法、属性引号与实体），与输入的字面文本可能不同 —— 这属于解析器行为，不是排版改动');
          notes.forEach(function (n) { rows.push('提示    : ' + n) });
          rows.push('', '—— 排版结果（' + (mode === 'html' ? 'HTML' : '纯文本') + '，可直接点「复制结果」）——');
          rows.push(res.out);
          rows.push('', boundaryText(mode));
          H.set(el, rows.join('\n'));
        });
      });
      H.bindCopy(el, function () { return last.out });
    }
  });

  function boundaryText(mode) {
    return ['能力边界：',
      '1) 它做的是「中西文之间补半角空格 + pangu 内置的若干标点邻接规则」，实测会改的例如：',
      '   使用pangu → 使用 pangu、注意:说明 → 注意: 说明、他说“中文mix” → 他说 “中文 mix”、中文-English → 中文 - English、',
      '   1989年 → 1989 年；间隔号 · 会被替换成日文中点 ・（U+30FB）。',
      '2) 它不会做的：不压缩已存在的连续空格、不重新折行、不改缩进、不把全角字母数字转半角；',
      '   破折号与连接号（– —）两侧不补空格；括号内侧空格的清理只覆盖半角 () [] {} <>（且原文里得有中日韩文字），',
      '   全角（ ）内侧的空格原样保留；CJK_PUNCTUATION 一类规则只在逗号分号等紧跟西文时才补空格，',
      '   所以「，GitHub」这种「全角标点 + 西文」依然不加空格。',
      mode === 'html'
        ? '3) HTML 模式用 template 元素解析后只改文本节点：脚本、样式、代码块（勾选后）不动，'
        + '但输出是经过浏览器规范化的 HTML，标签闭合、属性引号、空元素写法可能与输入不同，'
        + '不适合直接回写进源码或模板文件；要严格保持原样请自己比对 Diff。'
        : '3) 全文本模式会连同 Markdown 语法与行内代码一起处理（反引号内的内容 pangu 会保护，'
        + '但没有闭合的反引号会让一句话被从中间切开），代码注释与 URL 不保证逐字符原样。',
      '4) 词表与规则来自 pangu.js，不等于你们团队的排版规范（例如有的规范要求「中英文间不加空格」），',
      '   上线前请人工抽查。要单纯查中英标点误用请用「中英标点纠错」，要全/半角互转请用「全角半角转换」。'].join('\n');
  }

  // 只用查证过存在的方法：spaceText / hasProperSpacing（本文件实测 vendor 包没导出 spacing / spacingText / spacingHtml / autoSpacing）
  function proper(pg, s) {
    if (typeof pg.hasProperSpacing === 'function') { try { return !!pg.hasProperSpacing(s) } catch (e) { return true } }
    return pg.spaceText(s) === s;
  }
  function spacingHtml(src, pg, skip, notes) {
    var tpl = document.createElement('template');
    try {
      tpl.innerHTML = src;
    } catch (e) {
      throw new Error('浏览器无法把这段内容解析成 HTML 片段：' + (e && e.message || e));
    }
    var parsed = tpl.innerHTML;            // 只解析、只序列化一遍：还没做任何排版
    var normalized = parsed !== src;       // 浏览器解析器规范化了多少（与我们无关）
    var doc = tpl.content || tpl;
    var changed = 0, units = 0, skipped = 0, compliant = 0;
    if (!document.createTreeWalker) {
      notes.push('当前浏览器不支持 TreeWalker，已退回全文本整段处理（代码块内的文字也会被改动）');
      return { out: pg.spaceText(src), units: 1, changed: 1, skipped: 0, compliant: 0, normalized: false };
    }
    var walker = document.createTreeWalker(doc, 4 /* SHOW_TEXT */, null, false);
    var node, edits = [];
    while ((node = walker.nextNode())) {
      var p = node.parentNode, ignored = false;
      if (skip) {
        while (p && p !== doc) {
          if (p.nodeType === 1 && SKIP_TAGS[String(p.nodeName).toUpperCase()]) { ignored = true; break }
          p = p.parentNode;
        }
      }
      if (ignored) { skipped++; continue }
      var v = node.nodeValue;
      if (v == null || !v.length) continue;
      units++;
      var nv = pg.spaceText(v);
      if (nv !== v) { changed++; edits.push([node, nv]) }
      if (proper(pg, nv)) compliant++;
    }
    edits.forEach(function (e) { e[0].nodeValue = e[1] });
    if (/\bscript\b|on(?:error|click|load|mouse\w+)\s*=/i.test(src)) {
      notes.push('输入里疑似有脚本或内联事件属性：本工具只加空格，不做净化，别把结果直接贴回页面，先走 DOMPurify 一类净化流程');
    }
    if (normalized) {
      notes.push('解析器把这段 HTML 规范化了（补闭合、空元素写法、属性引号、实体转义）：'
        + parsed.length + ' 字符 vs 输入 ' + src.length + ' 字符 —— 这部分差异不是排版造成的');
    }
    return { out: tpl.innerHTML, units: units || 1, changed: changed, skipped: skipped, compliant: compliant, normalized: normalized };
  }

  function diffLines(a, b, verbose) {
    var same = 0, changedIdx = [];
    var n = Math.max(a.length, b.length);
    for (var i = 0; i < n; i++) {
      if (String(a[i] == null ? '' : a[i]) === String(b[i] == null ? '' : b[i])) same++;
      else changedIdx.push(i + 1);
    }
    var head = a.length + ' 行 → ' + b.length + ' 行，' + same + ' 行未变，' + changedIdx.length + ' 行有改动';
    if (!verbose || !changedIdx.length) return [head];
    var show = changedIdx.slice(0, 12).map(function (ln) {
      return '第 ' + ln + ' 行：' + String(a[ln - 1] == null ? '' : a[ln - 1]).slice(0, 60) + ' ⇒ ' + String(b[ln - 1] == null ? '' : b[ln - 1]).slice(0, 60);
    });
    if (changedIdx.length > 12) show.push('（其余 ' + (changedIdx.length - 12) + ' 行省略）');
    return [head].concat(show);
  }
  function checkText(pg, before, after) {
    var bl = before.split('\n'), al = after.split('\n');
    var badB = 0, badA = 0, pureCjk = 0;
    for (var i = 0; i < Math.max(bl.length, al.length); i++) {
      var b = String(bl[i] == null ? '' : bl[i]), a = String(al[i] == null ? '' : al[i]);
      if (/[\u4e00-\u9fff]/.test(b) || /[A-Za-z0-9]/.test(b)) {
        if (b && !proper(pg, b)) badB++;
        if (a && !proper(pg, a)) badA++;
      }
      if (/[\u4e00-\u9fff]/.test(b) && !/[A-Za-z0-9]/.test(b)) pureCjk++;
    }
    return '逐行调用 hasProperSpacing：处理前 ' + badB + ' 行不合规 → 处理后 ' + badA + ' 行仍不合规'
      + '，其中 ' + pureCjk + ' 行是纯中文（无西文，本来就不需要加空格）';
  }

  // ───────────────────────── ④ 自定义屏蔽词检测 ─────────────────────────
  H.def('自定义屏蔽词检测', '开发工具', '自备词表做纯字符串命中统计，给出次数、位置与脱敏文本，不内置词库', '▢', {
    title: '自定义屏蔽词检测（自备词表 · 纯字符串匹配 · 本地计算）',
    samples: ['本产品绝对第一，加微信 xxx8888 免费领。This offer is 100% guaranteed 效果。', '第一\n绝对\n免费领\n100%\nguaranteed\nxxx8888', '【已屏蔽】'],
    mount: function (el) {
      el.innerHTML = '<textarea class="tool-in" rows="7" placeholder="待检测文本（粘贴客服对话、评论、商品文案等）" aria-label="待检文本"></textarea>'
        + '<textarea class="tool-in" rows="5" placeholder="词表，每行一个词，如&#10;免费领&#10;加微信&#10;guaranteed&#10;以 # 开头的行会被忽略" aria-label="词表" style="margin-top:10px"></textarea>'
        + '<div class="tool-bar">'
        + '<label class="tool-lbl">替换为 <input class="tool-in" placeholder="留空则用 ***" style="width:150px" aria-label="替换文本"></label>'
        + '<label class="tool-lbl"><input class="tool-c1" type="checkbox" checked> 忽略大小写</label>'
        + '<label class="tool-lbl"><input class="tool-c2" type="checkbox"> 全字匹配（命中两侧不得是字母、数字或下划线）</label>'
        + '<label class="tool-lbl"><input class="tool-c3" type="checkbox"> 比对前逐字符 NFKC 归一（全角转半角）</label>'
        + '<button class="primary tool-run">检测</button><button class="tool-copy">复制报告</button>'
        + '</div><pre class="tool-out"></pre>';
      H.bind(el, function () {
        var boxes = el.querySelectorAll('textarea.tool-in');
        var text = boxes[0].value;
        var rawList = boxes[1].value;
        if (!text) throw new Error('请粘贴待检测文本');
        if (text.length > 200000) throw new Error('待检文本 ' + text.length + ' 字符超过 200000 上限，请分段检测');
        var rep = el.querySelector('input.tool-in').value;
        var mask = rep === '' ? '***' : rep;
        var ic = chk(el, '.tool-c1'), wb = chk(el, '.tool-c2'), nfkc = chk(el, '.tool-c3');
        if (nfkc && typeof ''.normalize !== 'function') throw new Error('当前浏览器不提供 String.prototype.normalize，无法做 NFKC 全/半角归一；请取消该勾选项或换现代浏览器');

        var words = [];
        var ignoredLines = 0;
        rawList.split(/\r?\n/).forEach(function (ln) {
          var w = ln.trim();
          if (!w || w.charAt(0) === '#') { if (w) ignoredLines++; return }
          if (w.length > 60) throw new Error('词表里有超过 60 字符的一行：' + w.slice(0, 20) + '…');
          if (words.indexOf(w) < 0) words.push(w);
        });
        if (!words.length) throw new Error('词表为空 —— 本工具不内置任何词库，请每行填一个你要检的词');
        if (words.length > 500) throw new Error('词表 ' + words.length + ' 条，超过 500 条上限，请拆分后分批检测');

        var units = buildUnits(text, ic, nfkc);
        var lineStarts = lineOffsets(text);
        var rows = [], ranges = [], totalHits = 0, hitWords = 0, missWords = 0;
        var maxScan = units.length * words.length;
        words.forEach(function (w) {
          var pat = Array.from(w).map(function (ch) { return keyOf(ch, ic, nfkc) });
          var hits = [], cur = 0, m;
          // 同一个词按非重叠方式计数：命中后从右端继续扫，下一个词重新从 0 开始（不同词可命中同一位置）
          while (hits.length < 5000 && (m = findFrom(units, pat, text, wb, cur))) {
            hits.push([m.oi, m.oiEnd]);
            cur = m.end;
          }
          if (!hits.length) { missWords++; return }
          hitWords++; totalHits += hits.length;
          ranges = ranges.concat(hits);
          var lc = lineCol(lineStarts, text, hits[0][0]);
          rows.push(pad(w, 18) + ' ' + hits.length + ' 次 · 首次 下标 ' + hits[0][0]
            + '（第 ' + lc[0] + ' 行第 ' + lc[1] + ' 列）· 例：' + context(text, hits[0][0], hits[0][1] - hits[0][0]));
        });
        var masked = maskText(text, ranges, mask);
        var out = [
          '口径    : 忽略大小写=' + (ic ? '开（String.toLowerCase，不做地区规则，土耳其 İ 一类会按 Unicode 默认展开）' : '关')
            + '，全字匹配=' + (wb ? '开（命中左右任一侧是字母/数字/下划线则不计，对纯中文词相当于只防与英数粘连）' : '关')
            + '，NFKC 归一=' + (nfkc ? '开（逐码点归一：全角Ａａ１→半角 Aa1、全角空格 → 半角空格）' : '关')
            + '，同一个词的重复命中按非重叠计数；下标与行列按原文 UTF-16 计，emoji 这类增补平面字符占 2 个字符位',
          '词表    : ' + words.length + ' 条（已去重' + (ignoredLines ? '，忽略注释行 ' + ignoredLines + ' 条' : '') + '）',
          '文本    : ' + text.length + ' 字符位（UTF-16） · ' + units.length + ' 码点 · ' + lineStarts.length + ' 行 · '
            + fmtSize(H.bytes(text).length) + '；比对单元 × 词表 = ' + units.length + ' × ' + words.length
            + (maxScan > 5000000 ? '（' + maxScan + ' 次比较，可能要等几秒）' : ''),
          '命中    : ' + hitWords + ' 个词命中，' + missWords + ' 个词未命中，累计 ' + totalHits + ' 次',
          '',
          totalHits ? rows.join('\n') : '（没有任何词命中：词表与文本可能确实无关，或大小写/全半角口径不对，试试勾上 NFKC 归一或取消全字匹配）',
          '',
          '—— 脱敏后文本（替换为 “' + mask + '”，可点「复制报告」带走整份，含这段文本）——',
          masked.text,
          '',
          totalHits === 0 ? '没有命中任何词，文本原样给出（替换 0 处）。'
            : '本次替换 ' + masked.count + ' 处：' + totalHits + ' 次命中中相邻或重叠的合并成一处一起替换，替换后文本 ' + masked.text.length + ' 字符位。',
          '',
          '能力边界：这是纯字符串匹配，只认你词表里那几行的字面形式；',
          '不做语义识别（识别不出谐音、拆字、火星文、拼音缩写、图片里的文字，也判断不了一句话是不是在违规）；',
          '默认不做繁简转换（“免費領”不会命中“免费领”），除非你自己把两种写法都放进词表；',
          '全半角归一只在勾上 NFKC 时做，且是按码点逐个归一，个别连字或组合序列的结果可能与整串 normalize 略有差异；',
          '词表完全由你自己维护，本工具不带任何词库、不联网、不上传文本。'
        ].join('\n');
        H.set(el, out);
      });
      H.bindCopy(el);
    }
  });

  function keyOf(ch, ic, nfkc) {
    var k = nfkc ? ch.normalize('NFKC') : ch;
    return ic ? k.toLowerCase() : k;
  }
  // 每个码点 → 一个比对单元（NFKC / 小写后可能是多字符串），oi/len 是真正的 UTF-16 下标与长度，
  // 这样 emoji 之类的增补平面字符也不会把位置算偏；下标与脱敏切片全部按原文（未归一）来。
  function buildUnits(text, ic, nfkc) {
    var u = [], i = 0;
    while (i < text.length) {
      var cp = String.fromCodePoint(text.codePointAt(i));
      u.push({ k: keyOf(cp, ic, nfkc), oi: i, len: cp.length });
      i += cp.length;
    }
    return u;
  }
  // 位置推进式扫描：from 之后的第一个命中；调用方用返回的区间右端作为下一次的 from，
  // 因此同一位置不会被重复命中，也绝不依赖任何标记位（避免漏复位造成的死循环）。
  function findFrom(units, pat, text, wb, from) {
    if (!pat.length) return null;
    for (var i = from || 0; i + pat.length <= units.length; i++) {
      var ok = true;
      for (var j = 0; j < pat.length; j++) { if (units[i + j].k !== pat[j]) { ok = false; break } }
      if (!ok) continue;
      if (wb) {
        var L = i > 0 ? units[i - 1] : null;
        var R = i + pat.length < units.length ? units[i + pat.length] : null;
        if (L && WORDC_RE.test(text.charAt(L.oi))) continue;
        if (R && WORDC_RE.test(text.charAt(R.oi))) continue;
      }
      return { start: i, end: i + pat.length, oi: units[i].oi, oiEnd: units[i + pat.length - 1].oi + units[i + pat.length - 1].len };
    }
    return null;
  }
  var WORDC_RE = /[A-Za-z0-9_]/;
  function lineOffsets(text) {
    var a = [0];
    for (var i = 0; i < text.length; i++) if (text.charAt(i) === '\n') a.push(i + 1);
    return a;
  }
  function lineCol(starts, text, oi) {
    var lo = 0, hi = starts.length - 1;
    while (lo < hi) { var mid = (lo + hi + 1) >> 1; if (starts[mid] <= oi) lo = mid; else hi = mid - 1 }
    return [lo + 1, oi - starts[lo] + 1];
  }
  function context(text, oi, len) {
    var from = Math.max(0, oi - 10), to = Math.min(text.length, oi + len + 10);
    var s = text.slice(from, to).replace(/\s+/g, ' ');
    return (from > 0 ? '…' : '') + s + (to < text.length ? '…' : '');
  }
  function pad(s, n) { return s.length >= n ? s : s + ' '.repeat(n - s.length) }
  // 命中区间先按起点排序并合并重叠，再一次性线性重建文本，保证「替换次数」与合并后的块数一致
  function maskText(text, ranges, mask) {
    var sorted = ranges.slice().sort(function (a, b) { return a[0] - b[0] || a[1] - b[1] });
    var merged = [];
    sorted.forEach(function (r) {
      if (merged.length && r[0] <= merged[merged.length - 1][1]) {
        if (r[1] > merged[merged.length - 1][1]) merged[merged.length - 1][1] = r[1];
      } else merged.push([r[0], r[1]]);
    });
    var out = '', last = 0;
    merged.forEach(function (r) {
      if (r[0] > last) out += text.slice(last, r[0]);
      out += mask;
      last = Math.max(last, r[1]);
    });
    out += text.slice(last);
    return { text: out, count: merged.length, blocks: merged.length };
  }
})();
