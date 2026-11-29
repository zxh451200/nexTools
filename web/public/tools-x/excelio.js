/* NexTools 门户 · 分组「办公工具」· Excel 工作台（TOOLS.md ④ Excel 读/写、㉘ Excel/数据工作台）
 *
 * 定位：门户里已有的 Excel 相关工具要么只做 CSV，要么只做「转 PDF」，没有一个能直接读 .xlsx 的多工作表。
 * 这里补齐读与写：XLSX 预览、当前表/全部表导出 JSON·CSV·TSV、JSON/CSV/TSV 反向生成 XLSX。
 *
 * 实现事实：
 *   · ExcelJS 用本站 vendor/exceljs.min.js（UMD 全局 ExcelJS，约 900 KB），H.need 懒加载，不引 CDN。
 *   · workbook.xlsx.load(arrayBuffer) 与 workbook.xlsx.writeBuffer() 都是 Promise，必须 await。
 *   · ExcelJS 不认 Excel 97-2003 的 .xls（OLE 复合文档），文件头 D0 CF 11 E0 直接拦下并给出「另存为 .xlsx」。
 *   · 单元格 value 的几种包体（公式 / 富文本 / 超链接 / 错误值）在这里统一归一化；row.values 从 1 开始且首元素为空，
 *     改用 row.eachCell({includeEmpty:false}) 逐格取，避免被首元素坑，也避开尾部空白列。
 *   · 预览只画前 100 行 × 30 列，导出仍走完整矩阵；矩阵按表缓存，切表不重复解析。
 *   · CSV 只在一处加 BOM（生成字符串时），字段按 RFC4180 转义；TSV 不加 BOM。
 *   · 文件类工具不设 sample（AGENTS/门户约定），也不上传任何字节。
 *
 * 写法：ES5（var / function / 字符串拼接），Promise 只用 .then；所有异常交给 H.errText 呈现，不抛到控制台。 */
(function () {
  var H = window.__nexH;
  if (!H || !H.def) return;

  var KB = 1024;
  var MB = 1024 * 1024;
  var MAX_FILE_BYTES = 20 * MB;
  var MAX_ROWS = 50000;
  var MAX_COLS = 200;
  var PREVIEW_ROWS = 100;
  var PREVIEW_COLS = 30;
  var XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
  var XLS_MSG = '这是老版 .xls（Excel 97-2003 二进制格式），ExcelJS 读不了：请在 Excel／WPS 里「另存为 .xlsx」后再上传（.xlsm 可以直接用）。';
  var XLS_HEAD_MSG = '文件头是 OLE 复合文档（D0 CF 11 E0）：这不是 .xlsx，而是老版 .xls 改了扩展名（或其它老 Office 格式）。ExcelJS 读不了，请在 Excel／WPS 里「另存为 .xlsx」后再上传。';

  function fmtSize(n) {
    if (!(n >= 0)) return '未知';
    if (n < KB) return Math.round(n) + ' B';
    if (n < MB) return (n / KB).toFixed(1) + ' KB';
    return (n / MB).toFixed(2) + ' MB';
  }

  function num(n) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',') }

  function isEmpty(v) { return v === null || v === undefined || v === '' }

  function cellText(v) {
    if (v === null || v === undefined) return '';
    if (typeof v === 'string') return v;
    if (typeof v === 'number' || typeof v === 'boolean') return String(v);
    return String(v);
  }

  // ExcelJS 的单元格包体：普通值 / Date / 公式（取 result）/ richText / hyperlink / error
  function normCell(v) {
    if (v === null || v === undefined) return null;
    if (v instanceof Date) {
      try { return isNaN(v.getTime()) ? String(v) : v.toISOString() } catch (e) { return String(v) }
    }
    var t = typeof v;
    if (t === 'string' || t === 'number' || t === 'boolean') return v;
    if (t !== 'object') return String(v);
    if (v.error !== undefined) return String(v.error);
    if (v.richText && v.richText.length) {
      var s = '';
      for (var i = 0; i < v.richText.length; i++) s += cellText(v.richText[i] && v.richText[i].text);
      return s;
    }
    if (v.formula !== undefined || v.sharedFormula !== undefined || v.arrayFormula !== undefined) {
      return ('result' in v) ? normCell(v.result) : null;
    }
    if (v.text !== undefined) {
      return (v.text && typeof v.text === 'object') ? normCell(v.text) : cellText(v.text);
    }
    if (v.hyperlink !== undefined) return String(v.hyperlink);
    if (v.result !== undefined) return normCell(v.result);
    try { return JSON.stringify(v) } catch (e) { return '' }
  }

  function display(v) {
    if (v === null || v === undefined) return '';
    if (typeof v === 'boolean') return v ? 'true' : 'false';
    return String(v);
  }

  function safeFile(s) {
    var v = String(s == null ? '' : s).replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_').replace(/^\.+$/, '_').slice(0, 80);
    return v || 'sheet';
  }

  // Excel 工作表名：不能含 []:*?/\，长度 ≤31，首尾不能是单引号
  function cleanSheetName(s) {
    var v = String(s == null ? '' : s).replace(/[\u0000-\u001f\[\]:*?\/\\]/g, '_').replace(/^'+|'+$/g, '').trim().slice(0, 31).trim();
    return v || 'Sheet1';
  }

  function uniqueSheetName(s, used) {
    var base = cleanSheetName(s);
    var name = base, n = 2;
    while (used[name.toLowerCase()]) {
      var suffix = '_' + n;
      name = base.slice(0, 31 - suffix.length).trim() + suffix;
      n++;
    }
    used[name.toLowerCase()] = 1;
    return name;
  }

  // 表头重名追加 _2、_3；空表头用「列N」占位，保证 JSON 键唯一
  function makeKeys(headers, cols) {
    var used = Object.create(null), keys = [];
    for (var i = 0; i < cols; i++) {
      var base = cellText(headers[i]);
      if (!base) base = '列' + (i + 1);
      var k = base, n = 2;
      while (used[k]) { k = base + '_' + n; n++ }
      used[k] = 1;
      keys.push(k);
    }
    return keys;
  }

  function matrixToObjects(built) {
    if (!built || !built.rows || !built.cols) return [];
    var keys = makeKeys(built.matrix[0] || [], built.cols);
    var out = [];
    for (var r = 1; r < built.matrix.length; r++) {
      var row = built.matrix[r] || [], o = Object.create(null);
      for (var c = 0; c < built.cols; c++) o[keys[c]] = isEmpty(row[c]) ? null : row[c];
      out.push(o);
    }
    return out;
  }

  function escField(v, delim) {
    var s = cellText(v);
    if (s.indexOf('"') >= 0 || s.indexOf('\n') >= 0 || s.indexOf('\r') >= 0 || s.indexOf(delim) >= 0) {
      return '"' + s.replace(/"/g, '""') + '"';
    }
    return s;
  }

  // RFC4180：含分隔符/引号/换行的字段加引号，引号写成两个；行尾 CRLF
  function toDelimited(headers, rows, cols, delim) {
    var lines = [], c, r, fields;
    fields = [];
    for (c = 0; c < cols; c++) fields.push(escField(headers[c], delim));
    lines.push(fields.join(delim));
    for (r = 0; r < rows.length; r++) {
      fields = [];
      for (c = 0; c < cols; c++) fields.push(escField(rows[r][c], delim));
      lines.push(fields.join(delim));
    }
    return lines.join('\r\n');
  }

  function parseDelimited(text, delim) {
    var rows = [], row = [], field = '', inQ = false, i = 0, n = text.length;
    if (text.charCodeAt(0) === 0xFEFF) i = 1;
    for (; i < n; i++) {
      var ch = text.charAt(i);
      if (inQ) {
        if (ch === '"') {
          if (text.charAt(i + 1) === '"') { field += '"'; i++ } else inQ = false;
        } else field += ch;
      } else if (ch === '"' && field === '') {
        inQ = true;
      } else if (ch === delim) {
        row.push(field); field = '';
      } else if (ch === '\r' || ch === '\n') {
        if (ch === '\r' && text.charAt(i + 1) === '\n') i++;
        row.push(field); rows.push(row); row = []; field = '';
      } else field += ch;
    }
    if (inQ) throw new Error('CSV 引号没有闭合：字段里的双引号要写成两个 ""，并确认引号成对');
    if (field !== '' || row.length) { row.push(field); rows.push(row) }
    // 空行（只有换行的行）忽略，避免把尾部空行当成数据行
    var out = [];
    for (i = 0; i < rows.length; i++) {
      if (!(rows[i].length === 1 && rows[i][0] === '')) out.push(rows[i]);
    }
    return out;
  }

  function typeName(v) {
    if (v === null) return 'null';
    if (Array.isArray(v)) return '数组';
    return typeof v === 'object' ? '对象' : typeof v;
  }

  // 反向生成前的结构校验：必须是对象数组；列取所有对象键的并集；错误指到行号/键名
  function validateJsonRows(rows, label) {
    if (rows.length > MAX_ROWS) {
      throw new Error(label + '有 ' + num(rows.length) + ' 行，超过单表 50,000 行上限：请先删减数据，或拆成多个工作表/文件');
    }
    var keys = [], seen = Object.create(null), i, j, o, ks, k, v;
    for (i = 0; i < rows.length; i++) {
      o = rows[i];
      if (!o || typeof o !== 'object' || Array.isArray(o)) {
        throw new Error('第 ' + (i + 1) + ' 行不是对象（是' + typeName(o) + '）：JSON 必须是对象数组，例如 [{"a":1},{"a":2}]');
      }
      ks = Object.keys(o);
      if (!ks.length) throw new Error('第 ' + (i + 1) + ' 行是空对象，没有可写进表头的键');
      for (j = 0; j < ks.length; j++) {
        k = ks[j];
        if (!k) throw new Error('第 ' + (i + 1) + ' 行的第 ' + (j + 1) + ' 个键为空，无法作为表头');
        v = o[k];
        if (v !== null && typeof v === 'object') {
          throw new Error('第 ' + (i + 1) + ' 行的「' + k + '」是' + typeName(v) + '，XLSX 单元格只能放文本/数字/布尔/空值：请先用 JSON.stringify 转成字符串');
        }
        if (typeof v === 'function' || typeof v === 'symbol') {
          throw new Error('第 ' + (i + 1) + ' 行的「' + k + '」是' + typeName(v) + '，无法写进 XLSX 单元格');
        }
        if (!seen[k]) { seen[k] = 1; keys.push(k) }
      }
    }
    if (keys.length > MAX_COLS) {
      throw new Error(label + '合并后有 ' + num(keys.length) + ' 列，超过单表 200 列上限：请先删减键，或拆成多个工作表');
    }
    return { keys: keys, rows: rows };
  }

  function pickedSheetName(input) {
    return cleanSheetName(input && input.value || 'Sheet1');
  }

  // 顶层是数组 → 单表；顶层是对象 → {工作表名: 对象数组}；否则走 CSV/TSV
  function parseInput(text, defaultName) {
    var s = String(text == null ? '' : text).replace(/^\uFEFF/, '');
    if (!s.trim()) throw new Error('请先粘贴 JSON（对象数组或 {工作表名: 对象数组}）或 CSV/TSV（首行表头）');
    var head = s.replace(/^\s+/, '').charAt(0);
    if (head === '[' || head === '{') {
      var data;
      try { data = JSON.parse(s) } catch (e) {
        throw new Error('JSON 解析失败：' + ((e && e.message) || e) + '。检查引号、逗号与括号是否配对');
      }
      if (Array.isArray(data)) {
        var one = validateJsonRows(data, '输入');
        return [{ name: defaultName, kind: 'json', keys: one.keys, rows: one.rows }];
      }
      if (data && typeof data === 'object') {
        var names = Object.keys(data);
        if (!names.length) throw new Error('JSON 对象是空的：需要 {工作表名: 对象数组}');
        var sheets = [];
        for (var i = 0; i < names.length; i++) {
          if (!names[i]) throw new Error('第 ' + (i + 1) + ' 个工作表名为空');
          if (!Array.isArray(data[names[i]])) {
            throw new Error('工作表「' + names[i] + '」的值不是对象数组（是' + typeName(data[names[i]]) + '）');
          }
          var v = validateJsonRows(data[names[i]], '工作表「' + names[i] + '」');
          sheets.push({ name: names[i], kind: 'json', keys: v.keys, rows: v.rows });
        }
        return sheets;
      }
      throw new Error('JSON 顶层必须是数组或对象，当前是' + typeName(data));
    }

    var firstLine = s.split(/\r?\n/)[0] || '';
    var delim = firstLine.indexOf('\t') >= 0 ? '\t' : ',';
    var table = parseDelimited(s, delim);
    if (!table.length) throw new Error('没有读到任何行');
    var headers = table[0].map(function (h) { return String(h).replace(/^\uFEFF/, '').trim() });
    if (headers.length > MAX_COLS) {
      throw new Error('首行有 ' + num(headers.length) + ' 列，超过单表 200 列上限：请先删减列');
    }
    var hasName = false;
    for (var h = 0; h < headers.length; h++) if (headers[h]) { hasName = true; break }
    if (!hasName) throw new Error('首行表头全是空列名：请把第一行写成字段名');
    var rows = table.slice(1);
    if (!rows.length) throw new Error('只有表头，没有数据行');
    if (rows.length > MAX_ROWS) {
      throw new Error('数据有 ' + num(rows.length) + ' 行，超过单表 50,000 行上限：请先删减数据，或拆成多个文件');
    }
    for (var r = 0; r < rows.length; r++) {
      if (rows[r].length > headers.length) {
        throw new Error('第 ' + (r + 2) + ' 行有 ' + rows[r].length + ' 个字段，首行表头只有 ' + headers.length + ' 列：请补齐表头或删掉多余字段');
      }
    }
    return [{ name: defaultName, kind: 'csv', headers: headers, rows: rows }];
  }

  // 估算列宽：中文/全角按 2 个字符宽，封顶 40、下限 8
  function dispWidth(s, cap) {
    var w = 0;
    for (var i = 0; i < s.length; i++) {
      var c = s.charCodeAt(i);
      if (c >= 0xD800 && c <= 0xDBFF && i + 1 < s.length) { i++; w += 2 }
      else if (c === 0x2329 || c === 0x232A || (c >= 0x2E80 && c <= 0xA4CF && c !== 0x303F) ||
        (c >= 0xAC00 && c <= 0xD7A3) || (c >= 0xF900 && c <= 0xFAFF) ||
        (c >= 0xFE10 && c <= 0xFE19) || (c >= 0xFE30 && c <= 0xFE6F) ||
        (c >= 0xFF00 && c <= 0xFF60) || (c >= 0xFFE0 && c <= 0xFFE6) ||
        (c >= 0x20000 && c <= 0x3FFFD)) w += 2;
      else w += 1;
      if (w >= cap) return cap;
    }
    return w;
  }

  function colWidth(v) {
    var s = cellText(v);
    if (!s) return 8;
    return Math.min(40, Math.max(8, dispWidth(s, 39) + 2));
  }

  function saveBlob(blob, name) {
    var u = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = u;
    a.download = name;
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    setTimeout(function () {
      if (a.parentNode) a.parentNode.removeChild(a);
      URL.revokeObjectURL(u);
    }, 2000);
  }

  function memHint(e) {
    var msg = String((e && e.message) || e || '');
    if ((typeof RangeError !== 'undefined' && e instanceof RangeError) ||
      /out of memory|allocation failed|invalid array length|array buffer allocation/i.test(msg)) {
      return new Error('数据太大，浏览器内存不足：请把文件拆成多个工作簿，或先删掉不需要的工作表/列后再试（单表上限 50,000 行 × 200 列）');
    }
    return e;
  }

  function loadDataError(e) {
    var msg = String((e && e.message) || e || '');
    if (/Unsupported ZIP compression method/i.test(msg)) {
      return new Error('读不进去：这个 .xlsx 可能设置了打开密码，或用了 ExcelJS 不支持的压缩方式。请在 Excel 里取消密码后「另存为 .xlsx」再试');
    }
    if (/Invalid signature|Corrupt zip|end of central directory|central directory/i.test(msg)) {
      return new Error('不是有效的 .xlsx（ZIP 包结构不完整，可能下载残缺或被改过名）：' + H.errText(e));
    }
    return new Error(H.errText(e));
  }

  H.def('Excel 工作台', '办公工具', 'XLSX 多表预览与 JSON/CSV 互转，ExcelJS 本地读写，不上传', '▥', {
    title: 'Excel 工作台（XLSX ⇄ JSON / CSV，多工作表）',
    mount: function (el) {
      el.innerHTML = '<style>'
        + '.xl-hint{font-size:12px;line-height:1.7;color:#587bac;margin:6px 0}'
        + '.xl-h{font-size:14px;margin:18px 0 8px;color:#173c7c}'
        + '.xl-cap{font-size:11px;line-height:1.6;color:#587bac;margin:8px 0 6px}'
        + '.xl-scroll{overflow:auto;max-height:440px;border:1px solid #d7eaff;border-radius:10px;background:#fff}'
        + '.xl-table{border-collapse:collapse;font-size:12px;min-width:100%}'
        + '.xl-table th,.xl-table td{border:1px solid #d7eaff;padding:5px 8px;text-align:left;white-space:pre-wrap;word-break:break-word;max-width:240px;vertical-align:top}'
        + '.xl-table thead th{position:sticky;top:0;z-index:1;background:#eaf4ff;font-weight:700}'
        + '.xl-table tbody tr:nth-child(even) td{background:#f8fcff}'
        + '.xl-empty{padding:14px;font-size:12px;color:#7d94b2;border:1px dashed #cfe2fb;border-radius:10px}'
        + '.xl-input{width:100%;min-height:150px;resize:vertical;font-family:ui-monospace,Menlo,Consolas,monospace;font-size:12px;line-height:1.55}'
        + '.xl-name{width:160px;min-height:36px}'
        + '.xl-rev{border-top:1px dashed rgba(128,160,210,.45);margin-top:16px;padding-top:6px}'
        + 'html.dark .xl-table th,html.dark .xl-table td,html.dark .xl-scroll{border-color:#22344a}'
        + 'html.dark .xl-table thead th{background:#16283c}'
        + 'html.dark .xl-table tbody tr:nth-child(even) td{background:#101c2c}'
        + 'html.dark .xl-hint,html.dark .xl-cap{color:#9fb4cf}'
        + 'html.dark .xl-h{color:#dbe7f7}'
        + '</style>'
        + '<input type="file" accept=".xlsx,.xlsm" class="tool-file xl-file" aria-label="Excel 工作簿（.xlsx / .xlsm）">'
        + '<div class="tool-bar">'
        + '<label class="tool-lbl">工作表 <select class="tool-sel xl-sheet" disabled aria-label="切换工作表"><option value="">（先选择文件）</option></select></label>'
        + '<button type="button" class="tool-copy xl-exp" data-format="json" disabled>导出当前表 JSON</button>'
        + '<button type="button" class="tool-copy xl-exp" data-format="csv" disabled>导出当前表 CSV</button>'
        + '<button type="button" class="tool-copy xl-exp" data-format="tsv" disabled>导出当前表 TSV</button>'
        + '<button type="button" class="tool-copy xl-expall" disabled>导出全部表 JSON</button>'
        + '</div>'
        + '<pre class="tool-out xl-status" aria-label="工作簿信息与操作结果"></pre>'
        + '<div class="xl-preview" aria-live="polite"></div>'
        + '<div class="xl-rev">'
        + '<h3 class="xl-h">反向生成 XLSX</h3>'
        + '<p class="xl-hint">粘贴 JSON 对象数组（如 <code>[{"a":1,"b":"x"}]</code>），或 <code>{"工作表名":[{"a":1}]}</code> 多工作表；也可以直接粘贴 CSV/TSV（首行表头）。整个生成在本机完成，不上传。</p>'
        + '<textarea class="tool-in xl-input" spellcheck="false" aria-label="JSON 或 CSV/TSV 数据" placeholder=\'[{"姓名":"张三","分数":90}]\ndata:key,value\n或\n{"Sheet1":[{"a":1}],"Sheet2":[{"b":2}]}\'></textarea>'
        + '<div class="tool-bar">'
        + '<label class="tool-lbl">工作表名 <input type="text" class="xl-name" value="Sheet1" maxlength="31" aria-label="生成 XLSX 的工作表名"></label>'
        + '<button type="button" class="primary tool-run">生成 XLSX</button>'
        + '</div>'
        + '<p class="xl-hint">JSON 各行的键可以不完全一致，表头按并集列补齐；CSV/TSV 数据行的字段数不能多于表头。生成后首行加粗、冻结首行，列宽按内容估算（上限 40）。</p>'
        + '</div>';

      var fileInput = el.querySelector('.xl-file');
      var sheetSel = el.querySelector('.xl-sheet');
      var previewEl = el.querySelector('.xl-preview');
      var inputEl = el.querySelector('.xl-input');
      var nameEl = el.querySelector('.xl-name');
      var runBtn = el.querySelector('.tool-run');
      var expBtns = Array.prototype.slice.call(el.querySelectorAll('.xl-exp'));
      var allBtn = el.querySelector('.xl-expall');

      var state = {
        wb: null,
        file: null,
        sheets: [],
        cache: Object.create(null),
        base: ''
      };
      var loadSeq = 0;

      function show(extra) {
        H.set(el, state.base + (extra ? (state.base ? '\n' : '') + extra : ''));
      }

      // H.fail 是 _core 内部函数，没有导出；这里按同一口径写「✗ + 可读原因」
      function fail(e) {
        H.set(el, '✗ ' + H.errText(e));
      }

      function setExports(on) {
        expBtns.forEach(function (b) { b.disabled = !on });
        allBtn.disabled = !on;
      }

      function reset() {
        state.wb = null; state.file = null; state.sheets = []; state.cache = Object.create(null); state.base = '';
        sheetSel.disabled = true;
        sheetSel.innerHTML = '<option value="">（先选择文件）</option>';
        previewEl.innerHTML = '';
        setExports(false);
      }

      state.base = '本工具在本机读取 .xlsx / .xlsm：不上传、不联网。\n'
        + '支持多工作表预览（前 100 行 × 30 列）、当前表导出 JSON/CSV/TSV，以及把 JSON/CSV 反向生成 .xlsx。\n'
        + '上限：文件 20 MB、单表 50,000 行 × 200 列；老 .xls 请先在 Excel／WPS 里「另存为 .xlsx」再上传。';
      show('');

      function countOf(a, b) {
        var n = (typeof a === 'number' && isFinite(a)) ? a : b;
        return (typeof n === 'number' && isFinite(n)) ? n : 0;
      }

      function buildSheet(ws) {
        var rc = countOf(ws.actualRowCount, ws.rowCount);
        var cc = countOf(ws.actualColumnCount, ws.columnCount);
        if (rc > MAX_ROWS) {
          throw new Error('工作表「' + ws.name + '」有 ' + num(rc) + ' 行，超过单表 50,000 行上限：请先删掉多余行，或拆成多个文件');
        }
        if (cc > MAX_COLS) {
          throw new Error('工作表「' + ws.name + '」有 ' + num(cc) + ' 列，超过单表 200 列上限：请先删掉多余列，或拆成多个文件');
        }
        var matrix = [], maxRow = 0, maxCol = 0, overRow = false, overCol = false;
        ws.eachRow({ includeEmpty: false }, function (row, rn) {
          if (overRow || overCol) return;
          if (rn > MAX_ROWS) { overRow = true; return }
          var arr = [];
          row.eachCell({ includeEmpty: false }, function (cell, cn) {
            if (cn > MAX_COLS) { overCol = true; return }
            var v = normCell(cell.value);
            if (isEmpty(v)) return;
            arr[cn - 1] = v;
            if (cn > maxCol) maxCol = cn;
          });
          while (arr.length && isEmpty(arr[arr.length - 1])) arr.pop();
          if (arr.length) {
            matrix[rn - 1] = arr;
            if (rn > maxRow) maxRow = rn;
          }
        });
        if (overRow) {
          throw new Error('工作表「' + ws.name + '」超过单表 50,000 行上限：请先删掉多余行，或拆成多个文件');
        }
        if (overCol) {
          throw new Error('工作表「' + ws.name + '」超过单表 200 列上限：请先删掉多余列，或拆成多个文件');
        }
        matrix.length = maxRow;
        for (var i = 0; i < matrix.length; i++) if (!matrix[i]) matrix[i] = [];
        return { matrix: matrix, rows: matrix.length, cols: maxCol };
      }

      function builtOf(idx) {
        var ws = state.sheets[idx];
        if (!ws) throw new Error('请先选择 .xlsx / .xlsm 文件');
        var key = ws.name;
        if (state.cache[key]) return state.cache[key];
        var built;
        try { built = buildSheet(ws) } catch (e) { throw memHint(e) }
        state.cache[key] = built;
        return built;
      }

      function drawPreview(built, ws) {
        var totalRows = built.rows, totalCols = built.cols;
        if (!totalRows || !totalCols) {
          previewEl.innerHTML = '<div class="xl-empty">工作表「' + H.escHtml(ws.name) + '」没有单元格内容，预览与导出都为空。</div>';
          return;
        }
        var showRows = Math.min(totalRows, PREVIEW_ROWS);
        var showCols = Math.min(totalCols, PREVIEW_COLS);
        var headers = built.matrix[0] || [];
        var html = '<div class="xl-cap">' + H.escHtml(ws.name) + ' · 总行数 ' + num(totalRows) + '（含表头）× 总列数 ' + num(totalCols);
        if (totalRows > showRows) html += ' · 只预览前 ' + showRows + ' 行，导出仍处理全部';
        if (totalCols > showCols) html += ' · 只预览前 ' + showCols + ' 列，导出仍包含全部';
        html += '</div><div class="xl-scroll"><table class="xl-table" aria-label="工作表预览"><thead><tr>';
        for (var c = 0; c < showCols; c++) html += '<th>' + H.escHtml(display(headers[c])) + '</th>';
        html += '</tr></thead><tbody>';
        for (var r = 1; r < showRows; r++) {
          var row = built.matrix[r] || [];
          html += '<tr>';
          for (c = 0; c < showCols; c++) html += '<td>' + H.escHtml(display(row[c])) + '</td>';
          html += '</tr>';
        }
        html += '</tbody></table></div>';
        previewEl.innerHTML = html;
      }

      function baseStatus(ws, built) {
        var names = state.sheets.map(function (s) { return s.name });
        var listed = names.slice(0, 10).join('、') + (names.length > 10 ? ' 等' : '');
        var L = [];
        L.push('✓ 已载入 ' + state.file.name + '（' + fmtSize(state.file.size) + '）');
        L.push('工作表：' + state.sheets.length + ' 个 — ' + listed);
        L.push('当前表：' + ws.name + ' · 总行数 ' + num(built.rows) + '（含表头）× 总列数 ' + num(built.cols));
        if (built.rows > PREVIEW_ROWS) L.push('预览：只画前 ' + PREVIEW_ROWS + ' 行；导出处理全部 ' + num(built.rows) + ' 行');
        if (built.cols > PREVIEW_COLS) L.push('预览：只画前 ' + PREVIEW_COLS + ' 列（共 ' + num(built.cols) + ' 列）；导出包含全部列');
        return L.join('\n');
      }

      function render(index) {
        var ws = state.sheets[index];
        if (!ws) return;
        try {
          var built = builtOf(index);
          state.base = baseStatus(ws, built);
          show('');
          drawPreview(built, ws);
          setExports(true);
        } catch (e) {
          state.base = '';
          previewEl.innerHTML = '';
          setExports(false);
          fail(memHint(e));
        }
      }

      function acceptWorkbook(wb) {
        var sheets = (wb.worksheets || []).slice();
        if (!sheets.length) {
          throw new Error('这个工作簿里没有工作表：文件可能已损坏，或只有被 ExcelJS 忽略的图表页');
        }
        for (var i = 0; i < sheets.length; i++) {
          var rc = countOf(sheets[i].actualRowCount, sheets[i].rowCount);
          var cc = countOf(sheets[i].actualColumnCount, sheets[i].columnCount);
          if (rc > MAX_ROWS) {
            throw new Error('工作表「' + sheets[i].name + '」有 ' + num(rc) + ' 行，超过单表 50,000 行上限：请先删掉多余行，或拆成多个文件');
          }
          if (cc > MAX_COLS) {
            throw new Error('工作表「' + sheets[i].name + '」有 ' + num(cc) + ' 列，超过单表 200 列上限：请先删掉多余列，或拆成多个文件');
          }
        }
        state.wb = wb;
        state.sheets = sheets;
        state.cache = Object.create(null);
        sheetSel.innerHTML = '';
        for (i = 0; i < sheets.length; i++) {
          var opt = document.createElement('option');
          opt.value = String(i);
          opt.textContent = sheets[i].name + ((sheets[i].state && sheets[i].state !== 'visible') ? '（隐藏）' : '');
          sheetSel.appendChild(opt);
        }
        sheetSel.disabled = false;
        sheetSel.value = '0';
        render(0);
      }

      function doLoad(f, mySeq) {
        if (!f) return;
        if (f.size > MAX_FILE_BYTES) {
          throw new Error('文件大小 ' + fmtSize(f.size) + '，超过 20 MB 上限：请先在 Excel 里删掉不需要的工作表/列，或拆成多个文件再试');
        }
        if (!f.size) throw new Error('文件是 0 字节：多半是没下载全或被其它程序占用，换一份完整的 .xlsx 再试');
        if (/\.xls$/i.test(f.name)) throw new Error(XLS_MSG);
        show('正在检查 ' + f.name + '…');
        return f.slice(0, 4).arrayBuffer().then(function (head) {
          if (mySeq !== loadSeq) return null;
          var u8 = new Uint8Array(head);
          if (u8[0] === 0xD0 && u8[1] === 0xCF && u8[2] === 0x11 && u8[3] === 0xE0) throw new Error(XLS_HEAD_MSG);
          show('正在加载 ExcelJS（约 900 KB）并解析 ' + f.name + '…');
          return H.need('vendor/exceljs.min.js', 'ExcelJS').then(function (ExcelJS) {
            if (mySeq !== loadSeq) return null;
            if (!ExcelJS || typeof ExcelJS.Workbook !== 'function') {
              throw new Error('ExcelJS 没挂上来：vendor/exceljs.min.js 缺全局 ExcelJS，刷新页面重试');
            }
            return f.arrayBuffer().then(function (buf) {
              var wb = new ExcelJS.Workbook();
              return wb.xlsx.load(buf).then(function () { return wb });
            }).catch(function (e) { throw loadDataError(e) });
          });
        }).then(function (wb) {
          if (mySeq !== loadSeq || !wb) return;
          acceptWorkbook(wb);
        });
      }

      function loadFile(f) {
        reset();
        var mySeq = ++loadSeq;
        if (!f) { show(''); return }
        state.file = f;
        Promise.resolve().then(function () { return doLoad(f, mySeq) }).catch(function (e) {
          if (mySeq !== loadSeq) return;
          state.base = '';
          fail(memHint(e));
        });
      }

      function exportCurrent(kind) {
        try {
          var idx = Number(sheetSel.value);
          var ws = state.sheets[idx];
          if (!ws) throw new Error('请先选择 .xlsx / .xlsm 文件');
          var built = builtOf(idx);
          if (!built.rows) throw new Error('工作表「' + ws.name + '」是空的，没有可导出的内容');
          var base = safeFile((state.file && state.file.name || 'workbook').replace(/\.[^.]+$/, ''));
          var sheet = safeFile(ws.name);
          if (kind === 'json') {
            var objs = matrixToObjects(built);
            var text = JSON.stringify(objs, null, 2);
            saveBlob(new Blob([text], { type: 'application/json;charset=utf-8' }), base + '_' + sheet + '.json');
            show('✓ 已导出「' + ws.name + '」JSON：' + num(objs.length) + ' 个对象 × ' + num(built.cols) + ' 列（首行作键）');
          } else {
            var delim = kind === 'csv' ? ',' : '\t';
            var out = toDelimited(built.matrix[0] || [], built.matrix.slice(1), built.cols, delim);
            if (kind === 'csv') out = '\ufeff' + out;
            saveBlob(new Blob([out], {
              type: kind === 'csv' ? 'text/csv;charset=utf-8' : 'text/tab-separated-values;charset=utf-8'
            }), base + '_' + sheet + '.' + kind);
            show('✓ 已导出「' + ws.name + '」' + kind.toUpperCase() + '：' + num(Math.max(0, built.rows - 1)) + ' 数据行 × ' + num(built.cols) + ' 列'
              + (kind === 'csv' ? '（UTF-8 BOM，RFC4180 转义）' : '（Tab 分隔，无 BOM）'));
          }
        } catch (e) { fail(memHint(e)) }
      }

      function exportAll() {
        try {
          if (!state.sheets.length) throw new Error('请先选择 .xlsx / .xlsm 文件');
          var out = Object.create(null), total = 0;
          for (var i = 0; i < state.sheets.length; i++) {
            var built = builtOf(i);
            out[state.sheets[i].name] = matrixToObjects(built);
            total += Math.max(0, built.rows - 1);
          }
          var base = safeFile((state.file && state.file.name || 'workbook').replace(/\.[^.]+$/, ''));
          saveBlob(new Blob([JSON.stringify(out, null, 2)], { type: 'application/json;charset=utf-8' }), base + '_all.json');
          show('✓ 已导出全部 ' + state.sheets.length + ' 个工作表 JSON：合计 ' + num(total) + ' 个数据对象');
        } catch (e) { fail(memHint(e)) }
      }

      function writeWorkbook(ExcelJS, sheets) {
        var wb = new ExcelJS.Workbook();
        var used = Object.create(null);
        var totalRows = 0, maxCols = 0;
        sheets.forEach(function (s) {
          var name = uniqueSheetName(s.name, used);
          var ws = wb.addWorksheet(name);
          var cols = s.kind === 'json' ? s.keys.length : s.headers.length;
          if (cols > MAX_COLS) {
            throw new Error('工作表「' + name + '」有 ' + num(cols) + ' 列，超过单表 200 列上限');
          }
          var header = s.kind === 'json' ? s.keys : s.headers;
          ws.addRow(header);
          var widths = [], c, r;
          for (c = 0; c < cols; c++) widths[c] = colWidth(header[c]);
          if (s.kind === 'json') {
            for (r = 0; r < s.rows.length; r++) {
              var o = s.rows[r], vals = new Array(cols);
              for (c = 0; c < cols; c++) {
                var v = o[s.keys[c]];
                vals[c] = (v === undefined) ? null : v;
                var w = colWidth(v);
                if (w > widths[c]) widths[c] = w;
              }
              ws.addRow(vals);
            }
          } else {
            for (r = 0; r < s.rows.length; r++) {
              var row = s.rows[r];
              for (c = 0; c < cols; c++) {
                var w2 = colWidth(row[c]);
                if (w2 > widths[c]) widths[c] = w2;
              }
              ws.addRow(row);
            }
          }
          for (c = 0; c < cols; c++) ws.getColumn(c + 1).width = widths[c];
          for (c = 1; c <= cols; c++) ws.getCell(1, c).font = { bold: true };
          ws.views = [{ state: 'frozen', ySplit: 1 }];
          totalRows += s.rows.length + 1;
          if (cols > maxCols) maxCols = cols;
        });
        return wb.xlsx.writeBuffer().then(function (buf) {
          var size = (buf && (buf.byteLength || buf.size)) || 0;
          return {
            blob: new Blob([buf], { type: XLSX_MIME }),
            name: sheets.length === 1 ? safeFile(cleanSheetName(sheets[0].name)) + '.xlsx' : 'Excel工作台_' + sheets.length + '个工作表.xlsx',
            size: size,
            sheets: sheets.length,
            rows: totalRows,
            cols: maxCols
          };
        });
      }

      function generate() {
        var sheets = parseInput(inputEl.value, pickedSheetName(nameEl));
        runBtn.disabled = true;
        show('正在生成 XLSX…');
        return H.need('vendor/exceljs.min.js', 'ExcelJS').then(function (ExcelJS) {
          if (!ExcelJS || typeof ExcelJS.Workbook !== 'function') {
            throw new Error('ExcelJS 没挂上来：vendor/exceljs.min.js 缺全局 ExcelJS，刷新页面重试');
          }
          return writeWorkbook(ExcelJS, sheets);
        }).then(function (r) {
          runBtn.disabled = false;
          saveBlob(r.blob, r.name);
          show('✓ 已生成 ' + r.name + '（' + fmtSize(r.size) + '）· ' + r.sheets + ' 个工作表 · 合计 ' + num(r.rows) + ' 行 × 最多 ' + num(r.cols) + ' 列（含表头）');
        }, function (e) {
          runBtn.disabled = false;
          throw memHint(e);
        });
      }

      fileInput.addEventListener('change', function () {
        loadFile(fileInput.files && fileInput.files[0]);
      });

      sheetSel.addEventListener('change', function () {
        var idx = Number(sheetSel.value);
        if (!isNaN(idx)) render(idx);
      });

      expBtns.forEach(function (b) {
        b.addEventListener('click', function () { exportCurrent(b.getAttribute('data-format')) });
      });
      allBtn.addEventListener('click', exportAll);

      H.bind(el, generate);
    }
  });
})();
