/* NexTools 门户 · 分组「开发工具」
 * TOOLS.md ③「JSON Schema 生成 / JSON Diff」的补齐项：站内只有文本 Diff，这里做路径级结构化 Diff。
 * 全程 JSON.parse 严格解析 + 本地比较，不引第三方库、不发请求。
 * 路径：$ / .key / [index]，特殊键用 ["a.b"]；类型变化单列 ≠，null 与「缺失」分开。
 */
(function () {
  var H = window.__nexH;
  if (!H || !H.def) return;

  var MAX_BYTES = 2 * 1024 * 1024;
  var MAX_DIFF_DEFAULT = 1000;
  var MAX_DIFF_CAP = 20000;
  var STR_CLIP = 120;
  var SMALL_ARRAY = 2000;

  var SAMPLE_OLD = '{"id":1001,"name":"NexTools","tags":["json","diff"],"owner":{"name":"Ada","active":true},"score":98.5}';
  var SAMPLE_NEW = '{"id":1001,"name":"NexTools Pro","tags":["diff","json","local"],"owner":{"name":"Ada","active":"yes"},"score":98.5,"stars":42}';

  // ---------- 值类型、路径与展示 ----------
  function typeOf(v) {
    if (v === null) return 'null';
    if (Array.isArray(v)) return 'array';
    return typeof v;
  }

  function hasOwn(o, k) { return Object.prototype.hasOwnProperty.call(o, k) }

  function safeKey(k) { return /^[A-Za-z_$][A-Za-z0-9_$]*$/.test(k) }

  function rootPath() { return { p: null, seg: '' } }
  function keyPath(parent, k) {
    return { p: parent, seg: safeKey(k) ? '.' + k : '[' + JSON.stringify(k) + ']' };
  }
  function idxPath(parent, i) { return { p: parent, seg: '[' + i + ']' } }

  function pathText(path) {
    var segs = [];
    while (path && path.p) { segs.push(path.seg); path = path.p }
    segs.reverse();
    return '$' + segs.join('');
  }

  // 字符串最多展示 120 个字符；截断时补出原长度，避免把「长字符串」误看成「只差一点」
  function quoteStr(s) {
    var cut = s.length > STR_CLIP;
    var body = cut ? s.slice(0, STR_CLIP) : s;
    return JSON.stringify(body) + (cut ? '…（共 ' + s.length + ' 字符）' : '');
  }

  function valueDesc(v) {
    var t = typeOf(v);
    if (t === 'string') return quoteStr(v);
    if (t === 'number') return isFinite(v) ? JSON.stringify(v) : String(v);
    if (t === 'boolean') return v ? 'true' : 'false';
    if (t === 'null') return 'null';
    if (t === 'array') return '数组（' + v.length + ' 项）';
    return '对象（' + Object.keys(v).length + ' 个键）';
  }

  function typedDesc(v) {
    if (v === null) return 'null';
    return typeOf(v) + ' ' + valueDesc(v);
  }

  // 忽略顺序时用来判等的稳定序列化：对象键排序、类型前缀、字符串 JSON 转义，避免 1 与 "1" 相撞
  function stable(v) {
    var t = typeOf(v);
    if (t === 'null') return 'z';
    if (t === 'string') return 's' + JSON.stringify(v);
    if (t === 'number') return 'n' + String(v);
    if (t === 'boolean') return v ? 'bt' : 'bf';
    var i, out;
    if (t === 'array') {
      out = 'a[';
      for (i = 0; i < v.length; i++) out += stable(v[i]) + ',';
      return out + ']';
    }
    var keys = Object.keys(v).sort();
    out = 'o{';
    for (i = 0; i < keys.length; i++) out += JSON.stringify(keys[i]) + ':' + stable(v[keys[i]]) + ',';
    return out + '}';
  }

  // ---------- 结果收集 ----------
  function newCtx(max, showSame) {
    return {
      max: max, showSame: showSame,
      lines: [],
      add: new Set(), del: new Set(), mod: new Set(), type: new Set(),
      diffCount: 0, sameCount: 0,
      stop: false, truncated: false, sameTruncated: false,
      notes: []
    };
  }

  function record(ctx, op, path, oldText, newText, kind) {
    if (op === '=') {
      if (!ctx.showSame) return;
      if (ctx.sameCount >= ctx.max) { ctx.sameTruncated = true; return }
      ctx.sameCount++;
      ctx.lines.push({ op: '=', path: pathText(path), oldText: oldText, newText: '', kind: '' });
      return;
    }
    if (ctx.diffCount >= ctx.max) { ctx.truncated = true; ctx.stop = true; return }
    var set = op === '+' ? ctx.add : op === '-' ? ctx.del : op === '~' ? ctx.mod : ctx.type;
    set.add(pathText(path));
    ctx.diffCount++;
    ctx.lines.push({ op: op, path: pathText(path), oldText: oldText || '', newText: newText || '', kind: kind || '' });
  }

  function renderLine(l) {
    if (l.op === '+') return '+ 新增  ' + l.path + '  ' + l.newText;
    if (l.op === '-') return '- 删除  ' + l.path + '  ' + l.oldText;
    if (l.op === '≠') return '≠ 类型变化  ' + l.path + '  ' + l.oldText + ' → ' + l.newText;
    if (l.op === '=') return '= 未变化  ' + l.path + '  ' + l.oldText;
    return '~ 修改  ' + l.path + '  ' + (l.kind === 'len' ? '数组长度 ' + l.oldText + ' → ' + l.newText : l.oldText + ' → ' + l.newText);
  }

  // ---------- 忽略顺序时的数组配对 ----------
  // 返回 false 表示需要降级为逐索引比较（已在 ctx.notes 里写明原因）
  function pushUnordered(stack, a, b, path, ctx) {
    if (a.length > SMALL_ARRAY || b.length > SMALL_ARRAY) {
      ctx.notes.push('数组 ' + pathText(path) + ' 有 ' + Math.max(a.length, b.length) + ' 项，超过 ' + SMALL_ARRAY + ' 项上限，忽略顺序模式已降级为逐索引比较（避免 O(n²) 与超大字符串键）');
      return false;
    }

    var oldKeys, newKeys, i, j;
    try {
      oldKeys = new Array(a.length);
      for (i = 0; i < a.length; i++) oldKeys[i] = stable(a[i]);
      newKeys = new Array(b.length);
      for (j = 0; j < b.length; j++) newKeys[j] = stable(b[j]);
    } catch (e) {
      ctx.notes.push('数组 ' + pathText(path) + ' 的稳定序列化失败（' + H.errText(e) + '），已降级为逐索引比较');
      return false;
    }

    // 每个序列化值一个桶，按旧数组下标先进先出，保证重复元素也一一配对
    var buckets = new Map();
    for (i = 0; i < a.length; i++) {
      var key = oldKeys[i], bucket = buckets.get(key);
      if (!bucket) { bucket = { idx: [], pos: 0 }; buckets.set(key, bucket) }
      bucket.idx.push(i);
    }
    var usedOld = new Array(a.length), usedNew = new Array(b.length);
    for (j = 0; j < b.length; j++) {
      var hit = buckets.get(newKeys[j]);
      if (hit && hit.pos < hit.idx.length) {
        usedOld[hit.idx[hit.pos]] = true;
        hit.pos++;
        usedNew[j] = true;
      }
    }

    var remOld = [], remNew = [];
    for (i = 0; i < a.length; i++) if (!usedOld[i]) remOld.push(i);
    for (j = 0; j < b.length; j++) if (!usedNew[j]) remNew.push(j);

    // 结果顺序按新数组下标排；同一下标先「删除」后「新增」
    var actions = [];
    if (ctx.showSame) {
      for (j = 0; j < b.length; j++) {
        if (usedNew[j]) actions.push({ key: j, seq: 0, task: { k: 'rec', op: '=', path: idxPath(path, j), oldText: valueDesc(b[j]), newText: '', kind: '' } });
      }
    }
    var paired = Math.min(remOld.length, remNew.length);
    for (i = 0; i < paired; i++) {
      var oi = remOld[i], nj = remNew[i];
      var ov = a[oi], nv = b[nj];
      var ot = typeOf(ov), nt = typeOf(nv);
      if (ot !== nt) {
        // 类型不同仍走 ≠，不因为「忽略顺序」就拆成删除 + 新增
        actions.push({ key: nj, seq: 1, task: { k: 'v', ov: ov, nv: nv, oe: true, ne: true, path: idxPath(path, nj) } });
      } else if (ot === 'object' || ot === 'array') {
        // 容器按索引递归，才能报出对象里具体哪个字段变了
        actions.push({ key: nj, seq: 1, task: { k: 'v', ov: ov, nv: nv, oe: true, ne: true, path: idxPath(path, nj) } });
      } else if (ov === nv) {
        if (ctx.showSame) actions.push({ key: nj, seq: 1, task: { k: 'rec', op: '=', path: idxPath(path, nj), oldText: valueDesc(nv), newText: '', kind: '' } });
      } else {
        // 标量在无序语义下按值认定同一元素：旧值算删除、新值算新增
        actions.push({ key: oi, seq: 2, task: { k: 'rec', op: '-', path: idxPath(path, oi), oldText: valueDesc(ov), newText: '', kind: '' } });
        actions.push({ key: nj, seq: 3, task: { k: 'rec', op: '+', path: idxPath(path, nj), oldText: '', newText: valueDesc(nv), kind: '' } });
      }
    }
    for (i = paired; i < remOld.length; i++) {
      actions.push({ key: remOld[i], seq: 2, task: { k: 'rec', op: '-', path: idxPath(path, remOld[i]), oldText: valueDesc(a[remOld[i]]), newText: '', kind: '' } });
    }
    for (j = paired; j < remNew.length; j++) {
      actions.push({ key: remNew[j], seq: 3, task: { k: 'rec', op: '+', path: idxPath(path, remNew[j]), oldText: '', newText: valueDesc(b[remNew[j]]), kind: '' } });
    }
    actions.sort(function (x, y) { return x.key - y.key || x.seq - y.seq });
    for (i = actions.length - 1; i >= 0; i--) stack.push(actions[i].task);
    return true;
  }

  // ---------- 比较主循环（显式栈，避免深嵌套把调用栈打爆） ----------
  function compareValues(oldVal, newVal, ctx, unordered) {
    var stack = [{ k: 'v', ov: oldVal, nv: newVal, oe: true, ne: true, path: rootPath() }];
    while (stack.length && !ctx.stop) {
      var t = stack.pop();
      if (t.k === 'rec') {
        record(ctx, t.op, t.path, t.oldText, t.newText, t.kind);
        continue;
      }
      var path = t.path;
      if (!t.oe) { record(ctx, '+', path, '', valueDesc(t.nv)); continue }
      if (!t.ne) { record(ctx, '-', path, valueDesc(t.ov), ''); continue }

      var ot = typeOf(t.ov), nt = typeOf(t.nv);
      if (ot !== nt) { record(ctx, '≠', path, typedDesc(t.ov), typedDesc(t.nv)); continue }

      var i, k;
      if (ot === 'object') {
        var ok = Object.keys(t.ov), nk = Object.keys(t.nv);
        if (!ok.length && !nk.length) { record(ctx, '=', path, valueDesc(t.ov)); continue }
        // 新对象独有的键先入栈（后处理），旧键按原顺序处理
        for (i = nk.length - 1; i >= 0; i--) {
          k = nk[i];
          if (!hasOwn(t.ov, k)) stack.push({ k: 'v', ov: undefined, nv: t.nv[k], oe: false, ne: true, path: keyPath(path, k) });
        }
        for (i = ok.length - 1; i >= 0; i--) {
          k = ok[i];
          stack.push({ k: 'v', ov: t.ov[k], nv: t.nv[k], oe: true, ne: hasOwn(t.nv, k), path: keyPath(path, k) });
        }
        continue;
      }

      if (ot === 'array') {
        var a = t.ov, b = t.nv;
        if (!a.length && !b.length) { record(ctx, '=', path, valueDesc(t.ov)); continue }
        if (a.length !== b.length) {
          record(ctx, '~', path, String(a.length), String(b.length), 'len');
          if (ctx.stop) continue;
        }
        if (unordered && pushUnordered(stack, a, b, path, ctx)) continue;
        for (i = Math.max(a.length, b.length) - 1; i >= 0; i--) {
          stack.push({ k: 'v', ov: a[i], nv: b[i], oe: i < a.length, ne: i < b.length, path: idxPath(path, i) });
        }
        continue;
      }

      if (t.ov === t.nv) record(ctx, '=', path, valueDesc(t.ov));
      else record(ctx, '~', path, valueDesc(t.ov), valueDesc(t.nv));
    }
  }

  // ---------- 严格解析与浏览器定位 ----------
  function byteLen(s) { return H.bytes ? H.bytes(s).length : s.length }

  function positionOf(msg, src) {
    var m = /at position (\d+)/.exec(msg);
    if (m) return parseInt(m[1], 10);
    m = /line (\d+) column (\d+)/.exec(msg);
    if (m) {
      var line = parseInt(m[1], 10), col = parseInt(m[2], 10);
      var lines = src.split('\n'), pos = 0;
      for (var i = 0; i < line - 1 && i < lines.length; i++) pos += lines[i].length + 1;
      return pos + col - 1;
    }
    if (/unexpected end of (json )?input|end of data|unexpected end/i.test(msg)) return src.length;
    return -1;
  }

  // 新版 V8 对部分语法错误只报 `Unexpected token '}', "..." is not valid JSON`，不带 position。
  // 正常解析仍只走 JSON.parse；这里仅在原生消息没有位置时，用严格扫描器补出第一个错误点。
  function scanJsonError(s) {
    var i = 0, n = s.length, depth = 0;
    function fail(msg, at) {
      var e = new Error(msg);
      e.jdScan = true;
      e.jdPos = at == null ? i : at;
      throw e;
    }
    function ws() {
      while (i < n) {
        var c = s.charCodeAt(i);
        if (c === 32 || c === 9 || c === 10 || c === 13) i++;
        else break;
      }
    }
    function digit(c) { return c >= 48 && c <= 57 }
    function str() {
      i++;
      while (i < n) {
        var c = s.charCodeAt(i);
        if (c === 34) { i++; return }
        if (c === 92) {
          i++;
          if (i >= n) fail('字符串转义没写完', n);
          var e = s[i];
          if ('"\\/bfnrt'.indexOf(e) >= 0) { i++; continue }
          if (e === 'u') {
            if (!/^[0-9a-fA-F]{4}$/.test(s.substr(i + 1, 4))) fail('\\u 后必须跟 4 位十六进制', i - 1);
            i += 5;
            continue;
          }
          fail('非法转义 \\' + e, i - 1);
        }
        if (c < 32) fail('字符串里不能直接放控制字符', i);
        i++;
      }
      fail('字符串没有闭合（缺右引号）', n);
    }
    function num() {
      var start = i;
      if (s[i] === '-') i++;
      if (s[i] === '0') i++;
      else if (digit(s.charCodeAt(i))) { while (digit(s.charCodeAt(i))) i++ }
      else fail('数字格式不对', start);
      if (s[i] === '.') {
        i++;
        if (!digit(s.charCodeAt(i))) fail('小数点后缺数字', start);
        while (digit(s.charCodeAt(i))) i++;
      }
      if (s[i] === 'e' || s[i] === 'E') {
        i++;
        if (s[i] === '+' || s[i] === '-') i++;
        if (!digit(s.charCodeAt(i))) fail('指数部分缺数字', start);
        while (digit(s.charCodeAt(i))) i++;
      }
    }
    function value() {
      ws();
      if (i >= n) fail('输入意外结束（这里需要一个值）', n);
      var c = s[i];
      if (c === '{') return obj();
      if (c === '[') return arr();
      if (c === '"') return str();
      if (c === '-' || digit(s.charCodeAt(i))) return num();
      if (s.substr(i, 4) === 'true') { i += 4; return }
      if (s.substr(i, 5) === 'false') { i += 5; return }
      if (s.substr(i, 4) === 'null') { i += 4; return }
      fail('这里需要一个值（字符串 / 数字 / 对象 / 数组 / true / false / null）');
    }
    function obj() {
      i++;
      if (++depth > 500) fail('嵌套超过 500 层，本地扫描不再往下定位');
      ws();
      if (s[i] === '}') { i++; depth--; return }
      while (true) {
        ws();
        if (i >= n) fail('对象没有闭合（缺 }）', n);
        if (s[i] !== '"') fail('对象的键必须用双引号');
        str();
        ws();
        if (s[i] !== ':') fail('键后面缺冒号');
        i++;
        value();
        ws();
        if (i >= n) fail('对象没有闭合（缺 }）', n);
        if (s[i] === ',') {
          i++; ws();
          if (s[i] === '}') fail('对象末尾多了逗号', i);
          continue;
        }
        if (s[i] === '}') { i++; depth--; return }
        fail('这里需要逗号或 }');
      }
    }
    function arr() {
      i++;
      if (++depth > 500) fail('嵌套超过 500 层，本地扫描不再往下定位');
      ws();
      if (s[i] === ']') { i++; depth--; return }
      while (true) {
        value();
        ws();
        if (i >= n) fail('数组没有闭合（缺 ]）', n);
        if (s[i] === ',') {
          i++; ws();
          if (s[i] === ']') fail('数组末尾多了逗号', i);
          continue;
        }
        if (s[i] === ']') { i++; depth--; return }
        fail('这里需要逗号或 ]');
      }
    }
    try {
      value();
      ws();
      if (i < n) fail('JSON 结束后还有多余内容');
      return null;
    } catch (e) {
      if (e && e.jdScan) return { pos: Math.max(0, Math.min(e.jdPos, n)), msg: e.message };
      return null;
    }
  }

  function nearSnippet(lineText, col) {
    var expanded = lineText.replace(/\t/g, '  ');
    var caret = lineText.slice(0, Math.max(0, col - 1)).replace(/\t/g, '  ').length;
    var width = 84, start = Math.max(0, caret - 32);
    if (start + width > expanded.length) start = Math.max(0, expanded.length - width);
    var end = Math.min(expanded.length, start + width);
    var pre = start > 0 ? '…' : '', post = end < expanded.length ? '…' : '';
    var frag = pre + expanded.slice(start, end) + post;
    var caretLine = new Array((pre ? 1 : 0) + caret - start + 1).join(' ') + '^';
    return frag + '\n' + caretLine;
  }

  function parseErrText(label, src, e) {
    var msg = (e && e.message) ? e.message : String(e);
    var pos = positionOf(msg, src), scanNote = '';
    if (pos < 0) {
      var hit = scanJsonError(src);
      if (hit) { pos = hit.pos; scanNote = hit.msg }
    }
    var where = '', frag = '';
    if (pos >= 0) {
      pos = Math.max(0, Math.min(pos, src.length));
      var before = src.slice(0, pos).split('\n');
      var line = before.length;
      var col = before[before.length - 1].length + 1;
      var lineText = (src.split('\n')[line - 1] || '').replace(/\r$/, '');
      where = '：第 ' + line + ' 行第 ' + col + ' 列（position ' + pos + '）';
      frag = nearSnippet(lineText, col);
    }
    var lines = [label + ' JSON 解析失败' + where, '浏览器原文：' + msg];
    if (scanNote) lines.push('本地扫描定位：' + scanNote + '（浏览器原文没带 position，行列由本地严格扫描补充）');
    if (frag) lines.push('附近片段：\n  ' + frag.replace(/\n/g, '\n  '));
    lines.push('提示：严格 JSON 不支持注释、单引号、尾逗号；请对照位置检查引号、逗号与括号。');
    return lines.join('\n');
  }

  function parseJson(label, src) {
    try { return JSON.parse(src) }
    catch (e) { throw new Error(parseErrText(label, src, e)) }
  }

  function checkSize(label, src) {
    var n = byteLen(src);
    if (n > MAX_BYTES) {
      throw new Error(label + ' JSON 约 ' + (n / 1048576).toFixed(2) + ' MB（' + n + ' 字节），超过单份 2 MB（2097152 字节）上限。'
        + '下一步：删掉无关字段或拆成两份再对比（工具在浏览器内比较，直接截断输入会误报差异）。');
    }
  }

  // ---------- 输出 ----------
  function buildText(ctx, unordered) {
    var out = [];
    out.push('匹配策略：' + (unordered
      ? '忽略数组顺序 —— 先按稳定序列化（对象键排序）匹配相同元素，剩余按索引配对；标量改值按「删除 + 新增」呈现'
      : '数组逐索引比较（勾选「忽略数组顺序」可改为按值匹配）'));
    if (ctx.notes.length) {
      var shown = Math.min(ctx.notes.length, 4);
      for (var i = 0; i < shown; i++) out.push('提示：' + ctx.notes[i]);
      if (ctx.notes.length > shown) out.push('提示：另有 ' + (ctx.notes.length - shown) + ' 条数组降级提示未显示');
    }

    var stats = '汇总：新增 ' + ctx.add.size + ' / 删除 ' + ctx.del.size + ' / 修改 ' + ctx.mod.size + ' / 类型变化 ' + ctx.type.size;
    if (!ctx.diffCount) {
      out.push('✓ 两份 JSON 结构一致');
      out.push(stats);
      if (ctx.lines.length) {
        out.push('── 未变化项 ──');
        for (i = 0; i < ctx.lines.length; i++) out.push(renderLine(ctx.lines[i]));
      }
    } else {
      out.push(stats);
      out.push('────────────────────────');
      for (i = 0; i < ctx.lines.length; i++) out.push(renderLine(ctx.lines[i]));
    }
    if (ctx.sameTruncated) out.push('… 未变化项超过 ' + ctx.max + ' 条，仅显示前 ' + ctx.max + ' 条。');
    if (ctx.truncated) out.push('… 差异超过 ' + ctx.max + ' 条，已截断；以上汇总只统计已显示的 ' + ctx.diffCount + ' 条，后续差异未计入。');
    return out.join('\n');
  }

  // ---------- UI ----------
  function q(el, sel) { return el.querySelector(sel) }
  function val(el, sel) { var n = q(el, sel); return n ? n.value : '' }
  function checked(el, sel) { var n = q(el, sel); return !!(n && n.checked) }
  function fire(n, type) { try { n.dispatchEvent(new Event(type, { bubbles: true })) } catch (e) { } }

  function maxDiffs(el) {
    var n = parseInt(val(el, '.jd-max'), 10);
    if (!isFinite(n) || n <= 0) n = MAX_DIFF_DEFAULT;
    return Math.min(n, MAX_DIFF_CAP);
  }

  function run(el) {
    var oldText = val(el, '.jd-old'), newText = val(el, '.jd-new');
    if (!oldText.trim()) throw new Error('旧 JSON 为空：请粘贴旧版本，或点「填入示例」');
    if (!newText.trim()) throw new Error('新 JSON 为空：请粘贴新版本，或点「填入示例」');
    checkSize('旧', oldText);
    checkSize('新', newText);
    var oldVal = parseJson('旧', oldText);
    var newVal = parseJson('新', newText);
    var unordered = checked(el, '.jd-order');
    var ctx = newCtx(maxDiffs(el), checked(el, '.jd-same'));
    compareValues(oldVal, newVal, ctx, unordered);
    H.set(el, buildText(ctx, unordered));
  }

  H.def('JSON 结构对比', '开发工具', 'JSON Diff：两份结构差异（新增/删除/修改/类型变化），数组顺序可选', '≠', {
    title: 'JSON 结构对比（路径级 Diff）',
    sample: SAMPLE_OLD,
    sampleFill: function (box) {
      function put(n, v) { if (n) { n.value = v; fire(n, 'input') } }
      put(box.querySelector('.jd-old'), SAMPLE_OLD);
      put(box.querySelector('.jd-new'), SAMPLE_NEW);
    },
    mount: function (el) {
      el.innerHTML = '<div class="jd-pair" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:10px">'
        + '<div><div class="tool-lbl" style="margin-bottom:4px">旧 JSON（原始）</div>'
        + '<textarea class="tool-in jd-old" rows="9" spellcheck="false" autocomplete="off" placeholder="粘贴旧 JSON（严格 JSON，不支持注释）" aria-label="旧 JSON 文本"></textarea></div>'
        + '<div><div class="tool-lbl" style="margin-bottom:4px">新 JSON（目标）</div>'
        + '<textarea class="tool-in jd-new" rows="9" spellcheck="false" autocomplete="off" placeholder="粘贴新 JSON（严格 JSON，不支持注释）" aria-label="新 JSON 文本"></textarea></div>'
        + '</div>'
        + '<div class="tool-bar">'
        + '<label class="tool-lbl"><input class="jd-order" type="checkbox"> 忽略数组顺序（按值匹配）</label>'
        + '<label class="tool-lbl"><input class="jd-same" type="checkbox"> 显示未变化项</label>'
        + '<label class="tool-lbl">最大差异 <input class="jd-max" type="number" min="1" max="20000" value="1000" style="width:82px" aria-label="最大差异条数"> 条</label>'
        + '<button class="primary tool-run" type="button">对比</button>'
        + '<button class="tool-copy" type="button">复制结果</button>'
        + '<button class="tool-copy jd-swap" type="button">交换</button>'
        + '</div>'
        + '<pre class="tool-out" aria-label="JSON 结构差异结果"></pre>';

      H.bind(el, function () { run(el) });
      H.bindCopy(el);

      var swap = q(el, '.jd-swap');
      swap.onclick = function () {
        var a = q(el, '.jd-old'), b = q(el, '.jd-new');
        var t = a.value; a.value = b.value; b.value = t;
        fire(a, 'input'); fire(b, 'input');
        try {
          if (a.value.trim() || b.value.trim()) run(el);
          else H.set(el, '');
        } catch (e) {
          H.set(el, '✗ ' + H.errText(e));
        }
      };
    }
  });
})();
