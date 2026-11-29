/* NexTools 门户 · 分组「Excel/数据工作台：透视 + 清洗 + 我的数据」（TOOLS.md ㉘ 透视/清洗部分）
 * 依赖：vendor/papa.js（papaparse 5.7.0，MIT → 全局 Papa）。只用已核实的 API：
 *   Papa.parse(text,{header:true,skipEmptyLines:true,delimiter?}) → {data:[对象], errors:[...], meta:{fields:[列名], delimiter:分隔符}}
 * 不依赖 Papa.unparse：透视要输出「可直接粘进 Excel 的 TSV」、清洗要按选分隔符精确控制转义，
 * 所以两处都自己写分隔符拼接（见 esc/tod），行为可预期、不靠未逐项核对的 unparse 选项。
 * 全程本地计算，不联网、不上传。 */
(function () {
  var H = window.__nexH;
  if (!H) return;

  /* ---------- 共享小工具 ---------- */
  // 把任意值转成「可粘进表格」的单元：TSV 里的制表/换行压成空格；逗号/分号按 RFC 4180 加引号。
  function esc(v, d) {
    var s = v == null ? '' : String(v);
    if (d === '\t') return s.replace(/[\t\r\n]+/g, ' ');
    if (s.indexOf(d) >= 0 || /["\r\n]/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
    return s;
  }
  function tod(rows, d) { return rows.map(function (r) { return r.map(function (c) { return esc(c, d) }).join(d) }).join('\n') }
  // 数值解析：允许 +/-、科学计数、1.5、.5、合规千分位 1,234,567；Infinity/NaN 一律判非数值。返回数字或 NaN。
  function toNum(v) {
    var t = String(v == null ? '' : v).trim();
    if (t === '') return NaN;
    if (/^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(t)) t = t.replace(/,/g, '');
    if (/^[+-]?(inf|infinity|nan)$/i.test(t)) return NaN;
    if (!/^[+-]?(\d+(\.\d*)?|\.\d+)([eE][+-]?\d+)?$/.test(t)) return NaN;
    var n = Number(t);
    return isFinite(n) ? n : NaN;
  }
  function classifyVal(v) {
    var t = String(v == null ? '' : v).trim();
    if (t === '') return '空';
    var n = toNum(t);
    if (!isNaN(n)) return /^[+-]?\d+$/.test(t) ? '整数' : '浮点';
    if (/^(true|false)$/i.test(t)) return '布尔';
    if (/^\d{4}[-/]\d{1,2}[-/]\d{1,2}$/.test(t) || /^\d{1,2}[-/]\d{1,2}[-/]\d{4}$/.test(t)) return '日期';
    return '文本';
  }
  function columnType(vals) {
    var c = { 整数: 0, 浮点: 0, 布尔: 0, 日期: 0, 文本: 0, 空: 0 }, i, t, nonEmpty = 0;
    for (i = 0; i < vals.length; i++) { t = classifyVal(vals[i]); c[t]++; if (t !== '空') nonEmpty++ }
    var numeric = c.整数 + c.浮点;
    var isNum = nonEmpty > 0 && numeric / nonEmpty >= 0.5;
    var dom = '';
    ['整数', '浮点', '布尔', '日期', '文本'].forEach(function (k) { if (!dom || c[k] > c[dom]) dom = k });
    var label = nonEmpty === 0 ? '空列' : (isNum ? (c.整数 >= c.浮点 ? '数值(整数)' : '数值(浮点)') : dom);
    return { counts: c, nonEmpty: nonEmpty, numeric: numeric, isNum: isNum, label: label };
  }
  function fmtNum(n) {
    if (!isFinite(n)) return String(n);
    if (Number.isInteger(n)) return String(n);
    var r = Math.round(n * 1e6) / 1e6;
    return String(r);
  }
  function firstSample(vals) { for (var i = 0; i < vals.length; i++) if (String(vals[i]).trim() !== '') return vals[i]; return '' }
  // 列名匹配：先精确，再按去空格后不区分大小写，兜底避免用户大小写敲错就报错。
  function pickField(fields, want) {
    var w = String(want == null ? '' : want).trim();
    if (!w) return null;
    var i;
    for (i = 0; i < fields.length; i++) if (fields[i] === w) return fields[i];
    for (i = 0; i < fields.length; i++) if (String(fields[i]).trim().toLowerCase() === w.toLowerCase()) return fields[i];
    return null;
  }
  function splitList(s) { return String(s || '').split(/[,，]/).map(function (x) { return x.trim() }).filter(Boolean) }

  function parseErrs(errs, limit) {
    if (!errs || !errs.length) return '';
    return errs.slice(0, limit).map(function (x) {
      var r = (x.row == null ? '?' : x.row + 1);
      return '第 ' + r + ' 行：' + (x.message || x.code || '解析提示');
    }).join('\n') + (errs.length > limit ? ('\n…共 ' + errs.length + ' 条解析提示') : '');
  }

  function probeLines(fields, data, headerErr, dlm) {
    if (!fields.length) throw new Error('没识别出表头（第一行需是列名）');
    var lines = [];
    lines.push('识别到 ' + fields.length + ' 列，分隔符：' + (dlm === '\t' ? '制表符 Tab' : dlm === ';' ? '分号 ;' : dlm === ',' ? '逗号 ,' : dlm) + (headerErr ? '，解析提示 ' + headerErr : ''));
    lines.push('');
    var numericCols = [];
    fields.forEach(function (f) {
      var vals = data.map(function (r) { return r[f] });
      var info = columnType(vals);
      if (info.isNum) numericCols.push(f);
      lines.push('· ' + f + '  →  ' + info.label);
      lines.push('    ' + '数值 ' + info.numeric + '／文本 ' + info.counts.文本 + '／布尔 ' + info.counts.布尔 + '／日期 ' + info.counts.日期 + '／空 ' + info.counts.空 + '，示例「' + String(firstSample(vals)).slice(0, 24) + '」');
    });
    return { lines: lines, numericCols: numericCols };
  }

  /* ---------- 1. CSV 透视与分组聚合 ---------- */
  var P1_BOUND =
    '\n\n边界：\n'
    + '· 只做单层分组聚合，不支持多级/合并表头；第一行固定当列名。\n'
    + '· 不读取 .xlsx——Excel 文件请先用门户「Excel 读入」相关工具（如「数据集格式转换」「CSV 工具」）导出成 CSV 再进来。\n'
    + '· 字段里的逗号/引号/换行由 Papa 处理，但粘贴文本必须是 UTF-8，出现乱码先用「编码探测」类工具确认可读再粘。\n'
    + '· 只聚合一个数值列，多个数值列同时透视请分别运行。\n'
    + '· 分组键或列名里若含制表符/换行，TSV 输出会把它们压成空格（TSV 单元不能有 Tab/换行）。';

  H.def('CSV 透视与分组聚合', '办公工具', '按列分组做求和/计数/平均等聚合，导出可粘进 Excel 的 TSV', '⌗', {
    title: 'CSV 透视与分组聚合（本地 · Papa 解析）',
    sample: '粘贴 CSV（第一行为列名），填分组列与数值列即可分组聚合。',
    // DOM 顺序：textarea.tool-in → input.tool-in(分组列) → input.tool-in(数值列)，共 3 个占位框。
    samples: [
      '地区,品类,销售额,备注\n华东,家电,1200,促销\n华北,家电,800,\n华东,数码,1500,新品\n华南,家电,950,\n华北,数码,1100,促销\n华东,家电,700,',
      '地区', '销售额'
    ],
    // 唯一的 select 是聚合方式，取 value='sum'。
    sampleSel: ['sum'],
    mount: function (el) {
      el.innerHTML =
        '<textarea class="tool-in" rows="9" aria-label="CSV 文本" placeholder="粘贴 CSV（第一行是列名）。字段里有逗号/引号/换行都可，Papa 会处理；编码请为 UTF-8。"></textarea>'
        + '<div class="tool-bar">'
        + '<label class="tool-lbl">分组列 <input class="tool-in" size="16" aria-label="分组列" placeholder="列名，多个用逗号分隔"></label>'
        + '<label class="tool-lbl">数值列 <input class="tool-in" size="12" aria-label="数值列" placeholder="留空自动取首个数值列"></label>'
        + '<label class="tool-lbl">聚合 <select class="tool-sel" aria-label="聚合方式">'
        + '<option value="sum" selected>求和</option><option value="count">计数</option><option value="avg">平均</option>'
        + '<option value="min">最小</option><option value="max">最大</option><option value="distinct">去重计数</option></select></label>'
        + '<button class="wb-probe" type="button">自动识别数值列</button>'
        + '<button class="primary tool-run" type="button">透视聚合</button>'
        + '<button class="tool-copy" type="button">复制 TSV</button><button class="tool-dl" type="button">下载 TSV</button>'
        + '</div>'
        + '<pre class="tool-out"></pre>';

      var lastTsv = '';
      function loadPapa() { return H.need('vendor/papa.js', 'Papa') }

      function doProbe(Papa, v) {
        var res = Papa.parse(v, { header: true, skipEmptyLines: true });
        var fields = res.meta.fields || [];
        var d = res.meta.delimiter || ',';
        var info = probeLines(fields, res.data, (res.errors || []).length, d);
        var out = info.lines.slice();
        out.push('');
        out.push('数值列：' + (info.numericCols.length ? info.numericCols.join(' | ') : '（没识别出数值列：可能都是文本，或数值里混了单位/千分位写法）'));
        out.push('把上面列名之一填进「数值列」再点「透视聚合」即可。');
        var pe = parseErrs(res.errors, 6); if (pe) { out.push(''); out.push('解析提示：'); out.push(pe) }
        return out.join('\n');
      }

      function doPivot(Papa, v, gsel, vsel, agg) {
        var res = Papa.parse(v, { header: true, skipEmptyLines: true });
        var fields = res.meta.fields || [], d = res.meta.delimiter || ',', data = res.data;
        if (!fields.length) throw new Error('没识别出表头（第一行需是列名）');
        var info = probeLines(fields, data, (res.errors || []).length, d);

        var groupCols = [];
        splitList(gsel).forEach(function (name) {
          var f = pickField(fields, name);
          if (!f) throw new Error('分组列「' + name + '」不存在。可选列：' + fields.join(' | '));
          if (groupCols.indexOf(f) < 0) groupCols.push(f);
        });
        if (!groupCols.length) throw new Error('请填写至少一个分组列（多个用逗号分隔）');

        var aggLabel = { sum: '求和', count: '计数', avg: '平均', min: '最小', max: '最大', distinct: '去重计数' }[agg];
        var needVal = (agg === 'sum' || agg === 'avg' || agg === 'min' || agg === 'max' || agg === 'distinct');
        var valCol = pickField(fields, vsel);
        var autoNote = '';
        if (!valCol) {
          if (agg === 'count') { autoNote = ''; }
          else if (needVal && info.numericCols.length) { valCol = info.numericCols[0]; autoNote = '数值列留空，已自动选用第一个数值列「' + valCol + '」。'; }
          else if (needVal) { throw new Error('聚合「' + aggLabel + '」需要一个数值列，但没识别出数值列。请把列名填进「数值列」，或先点「自动识别数值列」看看。'); }
        } else if (needVal) {
          autoNote = (vsel && vsel !== valCol && String(vsel).trim().toLowerCase() !== valCol.toLowerCase()) ? '数值列按「' + String(vsel).trim() + '」匹配到列「' + valCol + '」。' : '';
        }

        // 聚合累加
        var order = [], map = {};
        data.forEach(function (row) {
          var parts = groupCols.map(function (f) { return String(row[f] == null ? '' : row[f]).trim() });
          var key = '\u0001' + parts.join('\u0001');
          var g = map[key];
          if (!g) { g = map[key] = { parts: parts, n: 0, nums: [], nonNum: 0, blank: 0, set: {} }; order.push(key) }
          g.n++;
          var raw = valCol == null ? '' : String(row[valCol] == null ? '' : row[valCol]).trim();
          if (raw === '') g.blank++;
          var nn = toNum(raw);
          if (!isNaN(nn)) g.nums.push(nn); else g.nonNum++;
          if (raw !== '') g.set[raw] = 1;
        });

        function aggOne(g) {
          if (agg === 'count') return String(g.n);
          if (agg === 'distinct') return String(Object.keys(g.set).length);
          if (!g.nums.length) return '';
          var s = 0, i;
          for (i = 0; i < g.nums.length; i++) s += g.nums[i];
          if (agg === 'sum') return fmtNum(s);
          if (agg === 'avg') return fmtNum(s / g.nums.length);
          if (agg === 'min') return fmtNum(Math.min.apply(null, g.nums));
          if (agg === 'max') return fmtNum(Math.max.apply(null, g.nums));
          return '';
        }

        var tsvRows = [groupCols.concat([valCol ? (aggLabel + '(' + valCol + ')') : aggLabel])];
        order.forEach(function (key) { var g = map[key]; var cells = g.parts.slice(); cells.push(aggOne(g)); tsvRows.push(cells) });
        lastTsv = tod(tsvRows, '\t');

        var used = groupCols.slice(); if (valCol) used.push(valCol);
        var discarded = fields.filter(function (f) { return used.indexOf(f) < 0 });

        var out = [];
        out.push('输入 ' + data.length + ' 行 → 输出 ' + order.length + ' 组；分组列：' + groupCols.join(' + ') + (valCol ? '；聚合列：' + valCol + '（' + aggLabel + '）' : ''));
        if (autoNote) out.push(autoNote);
        out.push('');
        out.push('【透视结果 TSV：整段复制后可直接粘进 Excel】');
        out.push(lastTsv);
        out.push('');
        out = out.concat(info.lines);
        out.push('');
        if (discarded.length) out.push('未参与分组/聚合、被丢弃的列：' + discarded.join(' | ') + '（透视只保留分组列与聚合结果，其它列的每行取值无法同时放进一个聚合单元，故整体丢弃；要保留它们请把它们加进分组列后重新聚合）。');
        else out.push('所有列都参与了分组或聚合，无列被丢弃。');
        // 数值列被跳过的单元提示（仅当确有跳过）
        if (valCol && (agg === 'sum' || agg === 'avg' || agg === 'min' || agg === 'max')) {
          var skipped = 0; order.forEach(function (k) { skipped += map[k].nonNum });
          if (skipped) out.push('注：「' + valCol + '」有 ' + skipped + ' 个单元不是数值（含空/文本），已按 ' + aggLabel + ' 规则跳过不计。');
        }
        var pe = parseErrs(res.errors, 6); if (pe) { out.push(''); out.push('解析提示：'); out.push(pe) }
        out.push(P1_BOUND);
        return out.join('\n');
      }

      H.bind(el, function () {
        var v = el.querySelector('textarea.tool-in').value;
        if (!v.trim()) throw new Error('请先粘贴 CSV 文本');
        return loadPapa().then(function (Papa) {
          var ins = el.querySelectorAll('input.tool-in');
          var agg = el.querySelector('.tool-sel').value;
          var text = doPivot(Papa, v, ins[0] ? ins[0].value : '', ins[1] ? ins[1].value : '', agg);
          H.set(el, text);
        });
      });

      el.querySelector('.wb-probe').onclick = function () {
        var v = el.querySelector('textarea.tool-in').value;
        if (!v.trim()) { H.set(el, '✗ 请先粘贴 CSV 文本，再点「自动识别数值列」'); return }
        try {
          var r = loadPapa().then(function (Papa) { H.set(el, doProbe(Papa, v)) });
          r.catch(function (e) { H.set(el, '✗ ' + H.errText(e)) });
        } catch (e) { H.set(el, '✗ ' + H.errText(e)) }
      };
      H.bindCopy(el, function () { if (!lastTsv) throw new Error('先点「透视聚合」生成结果'); return lastTsv });
      H.download(el, '透视结果.tsv', function () {
        if (!lastTsv) throw new Error('先点「透视聚合」生成结果');
        return new Blob([lastTsv], { type: 'text/tab-separated-values;charset=utf-8' });
      });
    }
  });

  /* ---------- 2. 数据清洗与去重 ---------- */
  var P2_BOUND =
    '\n\n边界：\n'
    + '· 全角转半角只转换 U+FF01–U+FF5E 的 ASCII 全角形式与全角空格 U+3000；不动中日韩汉字，也不碰 ￥ ℃ ㎡ 这类歧义符号（宁可漏转，不可错转）。\n'
    + '· 去重是清洗后的精确匹配（区分大小写、区分空格），不是模糊匹配——只有想合并大小写时才勾「大小写归一」。\n'
    + '· 不改数字写法或精度，也不做日期归一；本工具只处理空格/全半角/大小写与整行去重，数值语义请交给透视/计算类工具。\n'
    + '· 规则顺序：先逐格（去首尾空格 → 全半角 → 压缩连续空格 → 大小写归一），再整行（去空行 → 删重复表头行 → 按列去重）。\n'
    + '· 输出一律用所选分隔符重新序列化：原始引号会被 Papa 解开再按规范回写（含分隔符/引号/换行的单元才加引号）。';

  function fullHalf(s) {
    var out = '', changed = false, i, c;
    for (i = 0; i < s.length; i++) {
      c = s.charCodeAt(i);
      if (c === 0x3000) { out += ' '; changed = true }
      else if (c >= 0xFF01 && c <= 0xFF5E) { out += String.fromCharCode(c - 0xFEE0); changed = true }
      else out += s.charAt(i);
    }
    return { s: out, changed: changed };
  }

  H.def('数据清洗与去重', '办公工具', 'CSV/TSV 按规则清洗并给可核对的逐条命中统计', '⌫', {
    title: '数据清洗与去重（本地 · Papa 解析）',
    sample: '粘贴 CSV/TSV（第一行为列名），勾规则后点清洗，输出带每条规则命中数。',
    // DOM 顺序：textarea.tool-in(CSV) → input.tool-in(去重列)，共 2 个占位框；checkbox 不占位。
    samples: [
      '姓名,邮箱,城市,备注\nAlice , alice@x.com ,北京, 编号\uFF11\uFF12\nbob,bob@y.com,上海,\nAlice, alice@x.com,北京, 编号\uFF11\uFF12\n\u8521\u3000\u6587,  z@example.com ,广州,电话\uFF10\uFF11\uFF10',
      '邮箱'
    ],
    // 唯一的 select 是分隔符，取 'auto'。
    sampleSel: ['auto'],
    mount: function (el) {
      el.innerHTML =
        '<textarea class="tool-in" rows="9" aria-label="CSV/TSV 文本" placeholder="粘贴 CSV 或 TSV（第一行是列名）。编码请为 UTF-8。"></textarea>'
        + '<div class="tool-bar">'
        + '<label class="tool-lbl"><input class="cl-trim" type="checkbox" checked> 去首尾空格</label>'
        + '<label class="tool-lbl"><input class="cl-comp" type="checkbox"> 压缩连续空格</label>'
        + '<label class="tool-lbl"><input class="cl-full" type="checkbox" checked> 全角转半角</label>'
        + '<label class="tool-lbl"><input class="cl-blank" type="checkbox" checked> 去空行</label>'
        + '<label class="tool-lbl"><input class="cl-case" type="checkbox"> 大小写归一</label>'
        + '<label class="tool-lbl"><input class="cl-duphead" type="checkbox" checked> 删重复表头行</label>'
        + '<label class="tool-lbl"><input class="cl-dedup" type="checkbox" checked> 按指定列去重</label>'
        + '<label class="tool-lbl">去重列 <input class="tool-in" size="10" aria-label="去重列" placeholder="留空=整行"></label>'
        + '<label class="tool-lbl">分隔符 <select class="tool-sel" aria-label="分隔符">'
        + '<option value="auto" selected>自动</option><option value=",">逗号 ,</option><option value="&#9;">制表符 Tab</option><option value=";">分号 ;</option></select></label>'
        + '<button class="primary tool-run" type="button">清洗</button>'
        + '<button class="tool-copy" type="button">复制结果</button><button class="tool-dl" type="button">下载</button>'
        + '</div>'
        + '<pre class="tool-out"></pre>';

      var lastText = '';

      H.bind(el, function () {
        var v = el.querySelector('textarea.tool-in').value;
        if (!v.trim()) throw new Error('请先粘贴 CSV/TSV 文本');
        return H.need('vendor/papa.js', 'Papa').then(function (Papa) {
          var dsel = el.querySelector('.tool-sel').value;
          var opt = { header: true, skipEmptyLines: true };
          if (dsel !== 'auto') opt.delimiter = dsel;
          var res = Papa.parse(v, opt);
          var fields = res.meta.fields || [];
          if (!fields.length) throw new Error('没识别出表头（第一行需是列名）');
          var inD = res.meta.delimiter || ',';

          var on = function (cls) { var c = el.querySelector('.' + cls); return !!(c && c.checked) };
          var use = { trim: on('cl-trim'), comp: on('cl-comp'), full: on('cl-full'), blank: on('cl-blank'), caseN: on('cl-case'), duphead: on('cl-duphead'), dedup: on('cl-dedup') };
          var dedupName = el.querySelector('input.tool-in').value.trim();
          var dedupCol = null;
          if (use.dedup && dedupName) { dedupCol = pickField(fields, dedupName); if (!dedupCol) throw new Error('去重列「' + dedupName + '」不存在。可选列：' + fields.join(' | ')) }
          if (!use.trim && !use.comp && !use.full && !use.blank && !use.caseN && !use.duphead && !use.dedup) throw new Error('请至少勾选一条清洗规则');

          var cnt = { trim: 0, full: 0, comp: 0, caseN: 0, blank: 0, duphead: 0, dedup: 0 };

          function cleanCell(orig) {
            var s = orig == null ? '' : String(orig), o;
            if (use.trim) { o = s.trim(); if (o !== s) cnt.trim++; s = o }
            if (use.full) { var r = fullHalf(s); if (r.changed) cnt.full++; s = r.s }
            if (use.comp) { o = s.replace(/[ \t]{2,}/g, ' '); if (o !== s) cnt.comp++; s = o }
            if (use.caseN) { o = s.toLowerCase(); if (o !== s) cnt.caseN++; s = o }
            return s;
          }

          // 表头也走一遍逐格清洗（不计入统计，避免把表头改动混进数据命中数里）
          var cleanHeader = fields.map(function (f) { return String(f == null ? '' : f).trim() });

          var rows = res.data.map(function (r) { return fields.map(function (f) { return cleanCell(r[f]) }) });

          // 整行级规则
          if (use.blank) {
            var kept0 = rows.filter(function (r) { var e = r.every(function (c) { return c === '' }); if (e) cnt.blank++; return !e });
            rows = kept0;
          }
          if (use.duphead) {
            var headKey = cleanHeader.join('\u0001');
            var kept1 = rows.filter(function (r) { var dup = r.join('\u0001') === headKey; if (dup) cnt.duphead++; return !dup });
            rows = kept1;
          }
          if (use.dedup) {
            var seen = {};
            var kept2 = rows.filter(function (r) {
              var key = dedupCol ? r[fields.indexOf(dedupCol)] : r.join('\u0001');
              if (key in seen) { cnt.dedup++; return false }
              seen[key] = 1; return true;
            });
            rows = kept2;
          }

          var outDlm = inD;
          var all = [cleanHeader].concat(rows);
          lastText = tod(all, outDlm);

          var ruleLines = [];
          function rl(label, n, done) { if (done) ruleLines.push('· ' + label + '：' + n) }
          var cellTotal = res.data.length * fields.length;
          rl('去首尾空格', cnt.trim + ' 处', use.trim);
          rl('全角转半角', cnt.full + ' 处', use.full);
          rl('压缩连续空格', cnt.comp + ' 处', use.comp);
          rl('大小写归一', cnt.caseN + ' 处', use.caseN);
          rl('去空行', cnt.blank + ' 行', use.blank);
          rl('删重复表头行', cnt.duphead + ' 行', use.duphead);
          if (use.dedup) ruleLines.push('· ' + (dedupCol ? ('按「' + dedupCol + '」列去重') : '按整行去重') + '：删除 ' + cnt.dedup + ' 行（保留首次出现）');
          var notOn = [];
          if (!use.trim) notOn.push('去首尾空格'); if (!use.comp) notOn.push('压缩连续空格'); if (!use.full) notOn.push('全角转半角');
          if (!use.blank) notOn.push('去空行'); if (!use.caseN) notOn.push('大小写归一'); if (!use.duphead) notOn.push('删重复表头行'); if (!use.dedup) notOn.push('按指定列去重');

          var out = [];
          out.push('输入 ' + res.data.length + ' 行 × ' + fields.length + ' 列（识别分隔符：' + (inD === '\t' ? '制表符 Tab' : inD) + '）→ 输出 ' + rows.length + ' 行');
          out.push('');
          out.push('【清洗后文本（' + (outDlm === '\t' ? 'TSV' : 'CSV') + '，可整段复制粘进表格）】');
          out.push(lastText);
          out.push('');
          out.push('规则命中统计（可核对，共扫描 ' + cellTotal + ' 个数据单元）：');
          out = out.concat(ruleLines.length ? ruleLines : ['· （本次没有规则产生命中）']);
          if (notOn.length) out.push('未启用：' + notOn.join('、'));
          var pe = parseErrs(res.errors, 6); if (pe) { out.push(''); out.push('解析提示：'); out.push(pe) }
          out.push(P2_BOUND);
          H.set(el, out.join('\n'));
        });
      });

      H.bindCopy(el, function () { if (!lastText) throw new Error('先点「清洗」生成结果'); return lastText });
      H.download(el, '清洗结果.csv', function () {
        if (!lastText) throw new Error('先点「清洗」生成结果');
        return new Blob([lastText], { type: 'text/csv;charset=utf-8' });
      });
    }
  });

  /* ---------- 3. 我的数据导出（收藏 / 历史 / 便签） ---------- */
  var IN_PREFIX = 'nex_in_', IN_MAX = 10000, NOTE_MAX = 50;

  function safeArr(k) { var a; try { a = JSON.parse(localStorage.getItem(k)) } catch (e) { a = null } return Array.isArray(a) ? a : [] }
  function lsKeys() { var a = []; try { for (var i = 0; i < localStorage.length; i++) { var k = localStorage.key(i); if (k != null) a.push(k) } } catch (e) { } return a }

  function readMyData() {
    var fav = safeArr('nex_fav');
    var his = safeArr('nex_his').map(function (x) { return { n: (x && x.n) || '', at: (x && typeof x.at === 'number') ? x.at : null } });
    var inputs = lsKeys().filter(function (k) { return k.indexOf(IN_PREFIX) === 0 }).map(function (k) {
      var v = ''; try { v = localStorage.getItem(k) || '' } catch (e) { }
      return { tool: k.slice(IN_PREFIX.length), len: v.length, value: v };
    }).sort(function (a, b) { return a.tool.localeCompare(b.tool) });
    var notes = safeArr('nex_notes').map(function (x) { return { t: (x && typeof x.t === 'string') ? x.t : '', at: (x && typeof x.at === 'number') ? x.at : null } });
    return { fav: fav, his: his, inputs: inputs, notes: notes };
  }

  function iso(a) { return a && typeof a.at === 'number' ? new Date(a.at).toLocaleString() : '' }
  function short(s, n) { s = String(s == null ? '' : s).replace(/[\r\n]+/g, ' '); return s.length > n ? s.slice(0, n) + '…' : s }

  function listingText(d) {
    var lines = [];
    lines.push('收藏 nex_fav：' + d.fav.length + ' 条（上限 120，仅工具名数组）');
    lines.push(d.fav.length ? d.fav.map(function (n, i) { return '  ' + (i + 1) + '. ' + short(n, 40) }).join('\n') : '  （空）');
    lines.push('');
    lines.push('历史 nex_his：' + d.his.length + ' 条（上限 30，去重后最新在前）');
    lines.push(d.his.length ? d.his.map(function (x, i) { return '  ' + (i + 1) + '. ' + short(x.n, 30) + '  ' + iso(x) }).join('\n') : '  （空）');
    lines.push('');
    lines.push('输入缓存 nex_in_<工具名>：' + d.inputs.length + ' 项（每项上限 10000 字符，存的是各工具上次填过的内容）');
    lines.push(d.inputs.length ? d.inputs.map(function (x) { return '  · ' + short(x.tool, 30) + '（' + x.len + ' 字）：「' + short(x.value, 60) + '」' }).join('\n') : '  （空）');
    lines.push('');
    lines.push('便签 nex_notes：' + d.notes.length + ' 条（上限 50，本工具新增，仅存本机）');
    lines.push(d.notes.length ? d.notes.map(function (x, i) { return '  ' + (i + 1) + '. ' + short(x.t, 50) + '  ' + iso(x) }).join('\n') : '  （空，可在下方框里加）');
    lines.push('');
    lines.push('【隐私与边界】');
    lines.push('· 以上全部只存在本机浏览器 localStorage：不上传、不同步（文档里提到的云同步属服务端功能，未实现）。清浏览器数据 / 换设备 / 无痕模式都会丢失。');
    lines.push('· 输入缓存可能含敏感内容（口令、密钥、私密文本），导出前请先自检，别把它粘进可分享的链接或发给别人。');
    lines.push('· 本工具的写操作只动 nex_notes（增/删/清空），绝不改 nex_fav / nex_his / nex_in_*。');
    return lines.join('\n');
  }

  function buildExport(d, fmt) {
    if (fmt === 'csv') {
      var rows = [['类别', '名称/键', '内容', '时间']];
      d.fav.forEach(function (n) { rows.push(['收藏', n, n, '']) });
      d.his.forEach(function (x) { rows.push(['历史', x.n, '', x && typeof x.at === 'number' ? new Date(x.at).toISOString() : '']) });
      d.inputs.forEach(function (x) { rows.push(['输入缓存', x.tool, x.value, '']) });
      d.notes.forEach(function (x) { rows.push(['便签', '', x.t, x && typeof x.at === 'number' ? new Date(x.at).toISOString() : '']) });
      return tod(rows, ',');
    }
    if (fmt === 'md') {
      var s = ['# NexTools 我的数据（本机 localStorage 导出）', ''];
      s.push('## 收藏（' + d.fav.length + '）');
      s.push(d.fav.length ? d.fav.map(function (n) { return '- ' + n }).join('\n') : '- （空）'); s.push('');
      s.push('## 历史（' + d.his.length + '）');
      s.push(d.his.length ? d.his.map(function (x) { return '- ' + x.n + (x && typeof x.at === 'number' ? '　' + new Date(x.at).toLocaleString() : '') }).join('\n') : '- （空）'); s.push('');
      s.push('## 输入缓存（' + d.inputs.length + '）');
      s.push(d.inputs.length ? d.inputs.map(function (x) { return '- ' + x.tool + '（' + x.len + ' 字）：' + String(x.value).replace(/[\r\n]+/g, ' ') }).join('\n') : '- （空）'); s.push('');
      s.push('## 便签（' + d.notes.length + '）');
      s.push(d.notes.length ? d.notes.map(function (x) { return '- ' + String(x.t).replace(/[\r\n]+/g, ' ') + (x && typeof x.at === 'number' ? '　' + new Date(x.at).toLocaleString() : '') }).join('\n') : '- （空）'); s.push('');
      s.push('— 仅本机导出，不含任何上传；导出文件请自行保管，别公开分享。');
      return s.join('\n');
    }
    // json
    return JSON.stringify({
      收藏: d.fav,
      历史: d.his,
      输入缓存: d.inputs.map(function (x) { return { tool: x.tool, len: x.len, value: x.value } }),
      便签: d.notes
    }, null, 2);
  }

  function fmtExt(fmt) { return fmt === 'csv' ? 'csv' : fmt === 'md' ? 'md' : 'json' }
  function fmtMime(fmt) { return fmt === 'csv' ? 'text/csv;charset=utf-8' : fmt === 'md' ? 'text/markdown;charset=utf-8' : 'application/json;charset=utf-8' }

  // 用同一个常量拼 H.def 名与 nex_in_ 缓存键，免得日后改名时清错键或漏清自己的草稿。
  var NAME3 = '我的数据导出（收藏 / 历史 / 便签）';
  H.def(NAME3, '生活工具', '查看本机收藏/历史/输入缓存/便签并导出，便签可增删', '🗂', {
    title: '我的数据导出（收藏 / 历史 / 便签 · 仅本机）',
    sample: '点「读取我的数据」列出四类本地数据；在下方框里可加便签；可导出 JSON/CSV/Markdown。',
    // 唯一 textarea.tool-in 是便签草稿框。
    samples: ['示例便签：买牛奶；周五前交报表'],
    sampleSel: ['json'],
    mount: function (el) {
      el.innerHTML =
        '<div class="tool-bar">'
        + '<label class="tool-lbl">导出格式 <select class="tool-sel" aria-label="导出格式"><option value="json" selected>JSON</option><option value="csv">CSV</option><option value="md">Markdown</option></select></label>'
        + '<button class="primary tool-run" type="button">读取我的数据</button>'
        + '<button class="tool-copy" type="button">复制导出内容</button><button class="tool-dl" type="button">下载导出文件</button>'
        + '</div>'
        + '<pre class="tool-out"></pre>'
        + '<div class="tool-bar">'
        + '<label class="tool-lbl">新增便签 <textarea class="tool-in" rows="2" style="width:100%" aria-label="新增便签" placeholder="写一句话，点「添加便签」存进本机 nex_notes"></textarea></label>'
        + '</div>'
        + '<div class="tool-bar"><button class="wb-note-add" type="button">添加便签</button><button class="wb-note-clear" type="button">清空便签（仅 nex_notes）</button></div>'
        + '<div class="wb-notes"></div>';

      function currentFmt() { var s = el.querySelector('.tool-sel'); return s ? s.value : 'json' }

      function renderNotes() {
        var box = el.querySelector('.wb-notes');
        var notes = safeArr('nex_notes');
        var html = '<div style="margin:6px 0;font-size:12px;color:#6e8bb6">便签（' + notes.length + '/' + NOTE_MAX + '，删除/清空只动 nex_notes）：</div>';
        if (!notes.length) html += '<div style="font-size:13px;color:#6e8bb6">（还没有便签，在上方框里写一句再点「添加便签」）</div>';
        else {
          html += '<ul style="list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:6px">';
          notes.forEach(function (x, i) {
            var t = (x && typeof x.t === 'string') ? x.t : '';
            var at = (x && typeof x.at === 'number') ? new Date(x.at).toLocaleString() : '';
            html += '<li style="display:flex;align-items:flex-start;gap:8px;padding:8px 10px;border:1px solid rgba(0,0,0,.08);border-radius:8px">'
              + '<span style="flex:1;white-space:pre-wrap;word-break:break-word">' + H.escHtml(t) + (at ? '<small style="display:block;color:#6e8bb6">' + H.escHtml(at) + '</small>' : '') + '</span>'
              + '<button class="wb-note-del" type="button" data-i="' + i + '" style="padding:6px 10px">删除</button></li>';
          });
          html += '</ul>';
        }
        box.innerHTML = html;
        Array.prototype.forEach.call(box.querySelectorAll('.wb-note-del'), function (btn) {
          btn.onclick = function () {
            var i = parseInt(btn.getAttribute('data-i'), 10);
            var arr = safeArr('nex_notes');
            if (!(i >= 0 && i < arr.length)) return;
            arr.splice(i, 1);
            try { localStorage.setItem('nex_notes', JSON.stringify(arr)) } catch (e) { H.set(el, '✗ 浏览器不让写本机存储（可能空间已满或处隐私模式）') }
            refresh();
          };
        });
      }

      function refresh() {
        var d = readMyData();
        H.set(el, listingText(d));
        renderNotes();
        return d;
      }

      H.bind(el, function () { refresh() });

      el.querySelector('.wb-note-add').onclick = function () {
        var ta = el.querySelector('textarea.tool-in');
        var t = ta ? ta.value.trim() : '';
        if (!t) { H.set(el, '✗ 先在「新增便签」框里写点内容'); return }
        var arr = safeArr('nex_notes');
        arr.unshift({ t: t, at: Date.now() });
        if (arr.length > NOTE_MAX) arr = arr.slice(0, NOTE_MAX);
        try { localStorage.setItem('nex_notes', JSON.stringify(arr)) } catch (e) { H.set(el, '✗ 浏览器不让写本机存储（可能空间已满或处隐私模式）'); return }
        if (ta) { ta.value = ''; try { ta.dispatchEvent(new Event('input', { bubbles: true })) } catch (e) { } }
        // 草稿已落库，顺手清掉本工具自己的输入缓存（只动 nex_in_<本工具名>，不碰其它）。
        try { localStorage.removeItem(IN_PREFIX + NAME3) } catch (e) { }
        try { if (window.toast) window.toast('已添加便签（' + arr.length + '/' + NOTE_MAX + '）') } catch (e) { }
        refresh();
      };

      el.querySelector('.wb-note-clear').onclick = function () {
        try { localStorage.removeItem('nex_notes') } catch (e) { H.set(el, '✗ 浏览器不让写本机存储'); return }
        try { if (window.toast) window.toast('已清空便签（仅 nex_notes）') } catch (e) { }
        refresh();
      };

      // 复制走「当前导出格式」，读的是刷新后的存储；不产生任何写操作。
      H.bindCopy(el, function () {
        var d = readMyData();
        var total = d.fav.length + d.his.length + d.inputs.length + d.notes.length;
        if (!total) throw new Error('本机还没有可导出的数据');
        return buildExport(d, currentFmt());
      });

      // 下载文件名后缀要跟着所选格式走：切换下拉时重新绑定下载按钮（H.download 只是重写 onclick）。
      function bindDl() {
        H.download(el, 'nextools-我的数据.' + fmtExt(currentFmt()), function () {
          var d = readMyData();
          var total = d.fav.length + d.his.length + d.inputs.length + d.notes.length;
          if (!total) throw new Error('本机还没有可导出的数据');
          var fmt = currentFmt();
          return new Blob([buildExport(d, fmt)], { type: fmtMime(fmt) });
        });
      }
      bindDl();
      el.querySelector('.tool-sel').addEventListener('change', bindDl);

      refresh();
    }
  });
})();
