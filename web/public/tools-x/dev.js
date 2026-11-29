/* NexTools 门户 · 分组「开发与代码 + LLM 时代开发者工具」（TOOLS.md ③㉔）
 * 全部本地计算：原生 JS + 已核查授权的本地包（js-yaml 风格 YAML、Papaparse MIT、jsonrepair MIT、sql-formatter MIT）。
 * ua-parser-js 是 AGPL-3.0 不引入，UA 解析用内置正则表；prettier/Mermaid 体积过大未接。 */
(function () {
  var H = window.__nexH;
  if (!H) return;

  function txt(el) { return el.querySelector('.tool-in').value }
  function one(el, cls) { return el.querySelector('.' + cls) }
  function firstLine(e) { return String((e && e.message) || e).split('\n')[0] }

  // 嵌套对象拍平成 a.b / a.0 列名：数组按下标，空容器留 JSON 字面量，标量原样
  function flatRow(o, pre, out) {
    Object.keys(o).forEach(function (k) {
      var key = pre ? pre + '.' + k : k, v = o[k];
      if (v && typeof v === 'object') {
        var ks = Object.keys(v);
        if (!ks.length) { out[key] = Array.isArray(v) ? '[]' : '{}'; return }
        flatRow(v, key, out);
        return;
      }
      out[key] = v == null ? '' : String(v);
    });
    return out;
  }

  // 按点号还原；纯数字段还原成数组下标
  function unflatRow(names, vals) {
    var root = {};
    for (var i = 0; i < names.length; i++) {
      if (!names[i]) continue;
      var parts = names[i].split('.'), cur = root;
      for (var j = 0; j < parts.length - 1; j++) {
        var p = parts[j];
        if (cur[p] === undefined) cur[p] = /^\d+$/.test(parts[j + 1]) ? [] : {};
        if (typeof cur[p] !== 'object' || cur[p] === null) throw new Error('列名冲突：「' + names[i] + '」与「' + parts.slice(0, j + 1).join('.') + '」不能同时是容器和值');
        cur = cur[p];
      }
      var last = parts[parts.length - 1];
      if (cur[last] !== undefined) throw new Error('列名重复：「' + names[i] + '」');
      cur[last] = vals[i];
    }
    return root;
  }

  H.def('JSON YAML 互转', '开发工具', 'JSON ↔ YAML 双向转换，失败给出行列原因', '⇄', {
    title: 'JSON ↔ YAML 互转（浏览器本地计算）',
    sample: '{"name":"NexTools","tools":["json","csv"],"meta":{"free":true,"count":200,"note":null}}',
    mount: function (el) {
      el.innerHTML = '<textarea class="tool-in" rows="10" placeholder="粘贴 JSON 或 YAML（选下面的方向）" aria-label="JSON/YAML 输入"></textarea>'
        + '<div class="tool-bar"><label class="tool-lbl">方向 <select class="tool-sel"><option value="j2y">JSON → YAML</option><option value="y2j">YAML → JSON</option></select></label>'
        + '<button class="primary tool-run">转换</button><button class="tool-copy">复制结果</button></div><pre class="tool-out"></pre>';
      H.bind(el, function () {
        return H.need('vendor/yaml.js', 'YAML').then(function (YAML) {
          var v = txt(el);
          if (!v.trim()) throw new Error('先粘贴内容');
          var note = '\n\n— 能力边界：yes/no/on/off 读入是字符串不是布尔（只有 true/false 是布尔）；010 读作 10（无八进制）；日期串读作字符串不转 Date；'
            + '重复键、Tab 缩进、空文档会直接报错；&锚点/∗引用展开成副本；BigInt 无法 dump。YAML 的类型远比 JSON 丰富，转 JSON 只保留标量/对象/数组。';
          if (one(el, 'tool-sel').value === 'j2y') {
            var obj;
            try { obj = JSON.parse(v) } catch (e) { throw new Error('JSON 解析失败：' + firstLine(e)) }
            var y;
            try { y = YAML.dump(obj) } catch (e) { throw new Error('YAML 序列化失败：' + firstLine(e)) }
            H.set(el, y + note);
            return;
          }
          var back;
          try { back = YAML.load(v) } catch (e) { throw new Error('YAML 解析失败：' + String(e.message || e).trim()) }
          if (back === undefined || typeof back === 'string' || typeof back === 'number' || typeof back === 'boolean') {
            H.set(el, '顶层不是对象/数组，读到 ' + typeof back + '：\n' + JSON.stringify(back) + note);
            return;
          }
          H.set(el, JSON.stringify(back, null, 2) + note);
        });
      });
      H.bindCopy(el);
    }
  });

  H.def('JSON CSV 互转', '开发工具', 'JSON ↔ CSV，嵌套对象自动拍平成 a.b 列', '▤', {
    title: 'JSON ↔ CSV（嵌套拍平 / 还原）',
    sample: '[{"id":1,"name":{"first":"Ada","last":"Lovelace"},"tags":["a","b"],"meta":null},{"id":2,"name":{"first":"林","last":"微"},"tags":[],"meta":{"k":"v"}}]',
    mount: function (el) {
      el.innerHTML = '<textarea class="tool-in" rows="10" placeholder="JSON → CSV 填对象数组（单个对象也可）；CSV → JSON 填含表头的 CSV" aria-label="JSON/CSV 输入"></textarea>'
        + '<div class="tool-bar"><label class="tool-lbl">方向 <select class="tool-sel"><option value="j2c">JSON → CSV</option><option value="c2j">CSV → JSON</option></select></label>'
        + '<label class="tool-lbl">分隔符 <select class="tool-sel tool-dlm"><option value=",">逗号 ,</option><option value=";">分号 ;</option><option value="&#9;">制表符 Tab</option></select></label>'
        + '<button class="primary tool-run">转换</button><button class="tool-copy">复制结果</button></div><pre class="tool-out"></pre>';
      H.bind(el, function () {
        return H.need('vendor/papa.js', 'Papa').then(function (Papa) {
          var v = txt(el), dlm = one(el, 'tool-dlm').value;
          var rule = '\n\n— 拍平规则：嵌套对象用「父.子」，数组用下标「父.0、父.1」，空对象/空数组写成 {} / []，null 写成空单元格。'
            + 'CSV 没有类型，还原后所有值都是字符串（含 {} / [] 这两个字面量），数字/布尔要自己转；列名本身含点号会被当成层级拆开。'
            + '若某行 a 是空数组、另一行 a 有元素，会同时出现「a」和「a.0」两列——这是拍平的固有代价。';
          if (one(el, 'tool-sel').value === 'j2c') {
            var data;
            try { data = JSON.parse(v) } catch (e) { throw new Error('JSON 解析失败：' + firstLine(e)) }
            var rows = Array.isArray(data) ? data : (data && typeof data === 'object' ? [data] : null);
            if (!rows) throw new Error('JSON → CSV 需要对象或对象数组，收到 ' + (data === null ? 'null' : typeof data));
            if (!rows.length) throw new Error('数组是空的，没有可写的行');
            var cols = [], seen = {};
            rows.forEach(function (r, i) {
              if (!r || typeof r !== 'object' || Array.isArray(r)) throw new Error('第 ' + (i + 1) + ' 项不是对象，无法作为一行');
              var f = flatRow(r, '', {});
              Object.keys(f).forEach(function (k) { if (!seen[k]) { seen[k] = 1; cols.push(k) } });
            });
            var out = rows.map(function (r) {
              var f = flatRow(r, '', {}), line = {};
              cols.forEach(function (c) { line[c] = f[c] === undefined ? '' : f[c] });
              return line;
            });
            var text = Papa.unparse(out, { columns: cols, delimiter: dlm });
            H.set(el, text + '\n\n---\n' + rows.length + ' 行 × ' + cols.length + ' 列' + rule);
            return;
          }
          if (!v.trim()) throw new Error('先粘贴 CSV');
          var res = Papa.parse(v, { delimiter: dlm, header: true, skipEmptyLines: 'greedy' });
          var names = res.meta.fields || [];
          if (!names.length) throw new Error('没识别出表头（第一行需是列名）');
          var arr = [];
          res.data.forEach(function (r, i) {
            try { arr.push(unflatRow(names, cols2vals(r, names))) }
            catch (e) { throw new Error('第 ' + (i + 2) + ' 行（含表头）：' + firstLine(e)) }
          });
          var warns = (res.errors || []).map(function (x) { return '第 ' + (x.row + 1) + ' 行：' + x.message });
          H.set(el, JSON.stringify(arr, null, 2)
            + '\n\n---\n' + arr.length + ' 行 × ' + names.length + ' 列：' + names.join(' | ')
            + (warns.length ? '\n解析提示 ' + warns.length + ' 条：\n' + warns.slice(0, 8).join('\n') : '') + rule);
        });
      });
      H.bindCopy(el);
    }
  });

  function cols2vals(row, names) { return names.map(function (n) { return row[n] }) }

  // ---------- ③ 代码生成：把若干样本值合并成一个类型表达式 ----------
  function pascal(s) {
    return String(s).split(/[^A-Za-z0-9]+/).filter(Boolean).map(function (w) { return w[0].toUpperCase() + w.slice(1) }).join('');
  }
  function uniqName(base, used) {
    var b = pascal(base) || 'Node', n = b, i = 2;
    while (used[n]) n = b + (i++);
    used[n] = 1;
    return n;
  }
  function kindOf(v) {
    if (v === null) return 'null';
    if (Array.isArray(v)) return 'array';
    return typeof v;
  }
  // vals: 同一位置上出现过的所有值；reg: 已生成的接口列表
  function mergeType(vals, path, reg, used, mode) {
    var buckets = {}, order = [];
    vals.forEach(function (v) {
      var k = kindOf(v);
      if (!(k in buckets)) { buckets[k] = []; order.push(k) }
      buckets[k].push(v);
    });
    var parts = order.map(function (k) {
      if (k === 'null') return mode === 'go' ? 'interface{}' : 'null';
      if (k === 'string') return mode === 'go' ? 'string' : 'string';
      if (k === 'boolean') return mode === 'go' ? 'bool' : 'boolean';
      if (k === 'number') {
        if (mode !== 'go') return 'number';
        var allInt = buckets.number.every(function (n) { return Number.isFinite(n) && Math.floor(n) === n && Math.abs(n) < 9007199254740992 });
        return allInt ? 'int64' : 'float64';
      }
      if (k === 'array') {
        var kids = [];
        buckets.array.forEach(function (a) { kids = kids.concat(a) });
        if (!kids.length) return mode === 'go' ? '[]interface{}' : 'unknown[]';
        var t = mergeType(kids, path.concat(['Item']), reg, used, mode);
        return mode === 'go' ? '[]' + t : (/[|&()]/.test(t) ? '(' + t + ')[]' : t + '[]');
      }
      var objs = buckets.object, keyOrder = [], count = {};
      objs.forEach(function (o) {
        Object.keys(o).forEach(function (kk) { if (!(kk in count)) { count[kk] = 0; keyOrder.push(kk) } count[kk]++ })
      });
      if (!keyOrder.length) return mode === 'go' ? 'map[string]interface{}' : 'Record<string, unknown>';
      var name = uniqName(path.join(''), used);
      var entry = { name: name, fields: [] };
      reg.push(entry);
      keyOrder.forEach(function (kk) {
        var sub = [];
        objs.forEach(function (o) { if (kk in o) sub.push(o[kk]) });
        var ftype = mergeType(sub, path.concat([pascal(kk) || 'Field']), reg, used, mode);
        var opt = mode === 'go' ? (count[kk] < objs.length || sub.some(function (x) { return x === null })) : count[kk] < objs.length;
        entry.fields.push({ key: kk, type: ftype, opt: opt, go: mode === 'go' });
      });
      return name;
    });
    if (mode === 'go') {
      // Go 无联合类型：null 分支交给 omitempty/指针处理，真混型才退化成 interface{}
      var real = parts.filter(function (p) { return p !== 'interface{}' });
      return real.length === 1 ? real[0] : 'interface{}';
    }
    return parts.length === 1 ? parts[0] : parts.join(' | ');
  }
  function safeKey(k) { return /^[A-Za-z_$][A-Za-z0-9_$]*$/.test(k) ? k : JSON.stringify(k) }

  H.def('JSON 智能修复', '开发工具', '坏 JSON 先原生解析，失败再自动修补并说明边界', '⚕', {
    title: 'JSON 智能修复（原生解析 + jsonrepair · 本地）',
    sample: '{name: "NexTools", tools: ["json", "csv",], // 行尾注释\ncount: 200, note: None, extra: undefined}',
    mount: function (el) {
      el.innerHTML = '<textarea class="tool-in" rows="10" placeholder="粘贴坏 JSON（单引号、裸键、尾逗号、注释、缺括号都行；连续两个逗号修不了）" aria-label="坏 JSON 输入"></textarea>'
        + '<div class="tool-bar"><label class="tool-lbl">输出 <select class="tool-sel"><option value="pretty">修复 + 缩进 2</option><option value="min">修复 + 压缩一行</option></select></label>'
        + '<button class="primary tool-run">修复</button><button class="tool-copy">复制结果</button></div><pre class="tool-out"></pre>';
      H.bind(el, function () {
        var v = txt(el);
        if (!v.trim()) throw new Error('先粘贴内容');
        var cap = '\n\n— 实测能修：裸键补引号、缺少的逗号、数组/对象尾逗号、单引号、// 与 /* */ 注释、未闭合的括号自动补全、'
          + '字符串里的裸换行、Python 的 True/False/None、undefined/NaN/Infinity。\n'
          + '— 实测修不了（会报错）：连续两个逗号 {a:1,,}、相邻两个对象 {}{}、空输入。'
          + '注意它会「猜」：key: value 这种整体可能被当成一个字符串，相邻的 {...},{...} 会被包成数组，缺值补 null——修复结果请人工过一遍再用。';
        try {
          var direct = JSON.parse(v);
          H.set(el, (one(el, 'tool-sel').value === 'min' ? JSON.stringify(direct) : JSON.stringify(direct, null, 2))
            + '\n\n---\n✓ 原文本身就是合法 JSON，未做任何改动。' + cap);
          return;
        } catch (e) { var why = firstLine(e) }
        return H.need('vendor/jsonrepair.js', 'jsonrepair').then(function (repair) {
          var fixed;
          try { fixed = repair(v) } catch (e2) { throw new Error('修复失败：' + firstLine(e2) + '\n（原生解析报错：' + why + '）' + cap) }
          var obj;
          try { obj = JSON.parse(fixed) } catch (e3) { throw new Error('修复后仍无法解析：' + firstLine(e3) + cap) }
          H.set(el, (one(el, 'tool-sel').value === 'min' ? JSON.stringify(obj) : JSON.stringify(obj, null, 2))
            + '\n\n---\n原文 ' + v.length + ' 字符 → 修复后 ' + fixed.length + ' 字符（原生报错：' + why + '）' + cap);
        });
      });
      H.bindCopy(el);
    }
  });

  H.def('JSON 转 TypeScript', '开发工具', '由 JSON 样本推导 interface，嵌套与可选字段自动合并', 'TS', {
    title: 'JSON → TypeScript interface / type',
    sample: '{"id":"1873920173","name":"NexTools","tags":["json","csv"],'
      + '"meta":{"free":true,"count":200},"list":[{"k":"a"},{"k":"b","v":1}],"note":null}',
    mount: function (el) {
      el.innerHTML = '<textarea class="tool-in" rows="10" placeholder="粘贴 JSON（对象/数组均可，多份样本会合并推断）" aria-label="JSON 输入"></textarea>'
        + '<div class="tool-bar"><label class="tool-lbl">根类型名 <input class="tool-num" style="width:130px" value="Root" placeholder="Root"></label>'
        + '<label class="tool-lbl">导出 <select class="tool-sel"><option value="export">export（可 import）</option><option value="plain">不导出（贴进单文件）</option></select></label>'
        + '<button class="primary tool-run">生成</button><button class="tool-copy">复制结果</button></div><pre class="tool-out"></pre>';
      H.bind(el, function () {
        var v = txt(el);
        if (!v.trim()) throw new Error('先粘贴 JSON');
        var root;
        try { root = JSON.parse(v) } catch (e) { throw new Error('JSON 解析失败：' + firstLine(e)) }
        var name = one(el, 'tool-num').value.trim() || 'Root';
        var kw = one(el, 'tool-sel').value === 'export' ? 'export ' : '';
        var reg = [], used = {};
        var t = mergeType([root], [name], reg, used, 'ts');
        var lines = [];
        reg.forEach(function (r) {
          lines.push(kw + 'interface ' + r.name + ' {');
          r.fields.forEach(function (f) { lines.push('  ' + safeKey(f.key) + (f.opt ? '?' : '') + ': ' + f.type + ';') });
          lines.push('}', '');
        });
        var rootName = pascal(name);
        if (!(t === rootName && reg.some(function (r) { return r.name === rootName }))) lines.push(kw + 'type ' + rootName + ' = ' + t + ';');
        H.set(el, lines.join('\n').replace(/\n+$/, '') + '\n\n---\n'
          + '推断规则：同一位置出现多种类型 → 联合类型（number | string）；某些样本缺这个键 → 加 ?；恒为 null 的字段推成 null（需手工收敛）；空对象 → Record<string, unknown>；空数组 → unknown[]。\n'
          + '局限：类型只由你粘贴的这一份样本决定，接口里没出现的取值组合不会生成；TS 的 number 是 double，雪花 ID/超大整数请保持字符串再转。');
      });
      H.bindCopy(el);
    }
  });

  H.def('SQL 格式化', '开发工具', 'sql-formatter 多方言美化，关键字大小写与缩进可选', '▦', {
    title: 'SQL 格式化 / 缩进（本地，当文本处理不连库）',
    sample: 'select u.id,u.name,count(o.id) as c from users u left join orders o on o.uid=u.id where u.status=1 and u.name like \'%张%\' group by u.id having c>3 order by c desc limit 20;',
    mount: function (el) {
      el.innerHTML = '<textarea class="tool-in" rows="10" placeholder="粘贴 SQL（可多条，用分号分隔）" aria-label="SQL 输入"></textarea>'
        + '<div class="tool-bar"><label class="tool-lbl">方言 <select class="tool-sel"><option value="sql">sql（通用）</option><option value="mysql">mysql</option><option value="postgresql">postgresql</option><option value="sqlite">sqlite</option><option value="transactsql">transactsql</option><option value="bigquery">bigquery</option></select></label>'
        + '<label class="tool-lbl">关键字 <select class="tool-sel tool-kc"><option value="upper">大写</option><option value="lower">小写</option><option value="preserve">保留原样</option></select></label>'
        + '<label class="tool-lbl">缩进 <select class="tool-sel tool-in2"><option value="2">2 空格</option><option value="4">4 空格</option><option value="tab">Tab</option></select></label>'
        + '<button class="primary tool-run">格式化</button><button class="tool-copy">复制结果</button></div><pre class="tool-out"></pre>';
      H.bind(el, function () {
        var v = txt(el);
        if (!v.trim()) throw new Error('先粘贴 SQL');
        return H.need('vendor/sql.js', 'sqlFormatter').then(function (fmt) {
          var sel = el.querySelectorAll('.tool-sel'), dl = sel[0], kc = sel[1], ind = sel[2];
          if (!el.__dl) {
            el.__dl = 1;
            dl.innerHTML = fmt.supportedDialects.map(function (d) {
              return '<option value="' + d + '"' + (d === dl.value ? ' selected' : '') + '>' + d + '</option>';
            }).join('');
          }
          var tabs = ind.value === 'tab';
          var res;
          try {
            res = fmt.format(v, {
              language: dl.value, keywordCase: kc.value, useTabs: tabs,
              indentSize: tabs ? 1 : Number(ind.value)
            });
          } catch (e) {
            throw new Error(firstLine(e) + (firstLine(e).indexOf('dialect') >= 0 ? '（可选：' + fmt.supportedDialects.join(', ') + '）'
              : '\nsql-formatter 只按所选方言做词法重排，不做语法校验之外的补全；报错位置就是它读不懂的地方。'));
          }
          if (!res.trim()) throw new Error('结果是空的：这段内容里没有可识别的语句');
          H.set(el, res + '\n\n---\n方言 ' + dl.value + '，输出 ' + res.split('\n').length + ' 行。'
            + '说明：只做排版重排，不校验语义、不美化注释位置（注释跟着原 token 走），也不会改写你的字面量；'
            + '把 ' + fmt.supportedDialects.length + ' 种方言之一选错时，专有语法（如 T-SQL 的 top、Postgres 的 ::）可能被当成意外 token。');
        });
      });
      H.bindCopy(el);
    }
  });

  // 正则片段逐条中文解释：只覆盖常见语法，遇到不认识的按原文标出
  function rxExplain(src) {
    var items = [], i = 0, CH = {
      d: '一个数字 [0-9]', D: '一个非数字', w: '一个单词字符 [A-Za-z0-9_]', W: '一个非单词字符',
      s: '一个空白字符（空格/制表/换行）', S: '一个非空白字符', b: '单词边界（零宽，不消耗字符）', B: '非单词边界',
      n: '换行符 \\n', r: '回车 \\r', t: '制表符 \\t', f: '换页符', v: '垂直制表符', 0: 'NUL 字符',
      '.': '字面量英文句号', '*': '字面量星号', '+': '字面量加号', '?': '字面量问号', '(': '字面量左括号',
      ')': '字面量右括号', '[': '字面量左方括号', ']': '字面量右方括号', '{': '字面量左花括号', '}': '字面量右花括号',
      '|': '字面量竖线', '\\': '字面量反斜杠', '/': '字面量斜杠', '^': '字面量脱字符', $: '字面量美元符'
    };
    function push(s, d) { items.push({ s: s, d: d }); return items[items.length - 1] }
    function qItem(txt, meaning) { push(txt, '量词，作用于紧邻的前一个元素：' + meaning) }
    while (i < src.length) {
      var c = src[i];
      if (c === '|') { push('|', '或：左边或右边任选一边匹配'); i++; continue }
      if (c === '^') { push('^', '串开头（开了 m 标志则是每行开头）'); i++; continue }
      if (c === '$') { push('$', '串结尾（开了 m 标志则是每行结尾）'); i++; continue }
      if (c === '.') { push('.', '除换行外的任意一个字符（开 s 标志则包含换行）'); i++; continue }
      if (c === '\\') {
        var nx = src[i + 1];
        if (/[1-9]/.test(nx || '')) { var n2 = (src.slice(i + 1).match(/^[0-9]+/) || [''])[0]; push('\\' + n2, '反向引用：必须与第 ' + n2 + ' 个捕获组匹配到的内容完全相同'); i += 1 + n2.length; continue }
        if (nx === 'k') { var kn = (src.slice(i + 2).match(/^<([^>]*)>/) || ['', ''])[1]; push('\\k<' + kn + '>', '反向引用命名组「' + kn + '」'); i += 2 + kn.length + 3; continue }
        if (nx === 'p' || nx === 'P') {
          var ub = (src.slice(i + 2).match(/^\{([^}]*)\}/) || ['', ''])[1];
          push('\\' + nx + '{' + ub + '}', (nx === 'p' ? 'Unicode 类别 ' : '非 Unicode 类别 ') + ub + '（需 u 标志）');
          i += 2 + ub.length + 2; continue;
        }
        if (nx === 'u' || nx === 'x') {
          var hx2 = nx === 'u' ? ((src.slice(i + 2).match(/^\{([0-9a-fA-F]+)\}/) || [, ''])[1] || (src.slice(i + 2).match(/^[0-9a-fA-F]{4}/) || [''])[0])
            : (src.slice(i + 2).match(/^[0-9a-fA-F]{2}/) || [''])[0];
          push('\\' + nx + hx2, '十六进制码位 \\u{...}/\\xHH 转义的字符'); i += 2 + hx2.length; continue;
        }
        if (nx === 'c') { push('\\c' + (src[i + 2] || ''), '控制字符（Ctrl+字母）'); i += 3; continue }
        if (nx in CH) { push('\\' + nx, CH[nx]); i += 2; continue }
        if (nx === undefined) { push('\\', '结尾多了一个反斜杠（语法错误）'); i++; continue }
        push('\\' + nx, '转义的「' + nx + '」按字面量匹配'); i += 2; continue;
      }
      if (c === '[') {
        var j = i + 1, neg = false;
        if (src[j] === '^') { neg = true; j++ }
        if (src[j] === ']') j++;            // 放在最前面的 ] 是字面量
        var body = '';
        while (j < src.length && src[j] !== ']') {
          if (src[j] === '\\') { body += src.slice(j, j + 2); j += 2; continue }
          body += src[j]; j++;
        }
        var closed = j < src.length;
        var rawClass = src.slice(i, closed ? j + 1 : src.length);
        var bits = [], toks = [], tp = 0;
        while (tp < body.length) {
          if (body[tp] === '\\') {
            var em = /^\\(?:u\{[0-9a-fA-F]+\}|u[0-9a-fA-F]{4}|x[0-9a-fA-F]{2}|c[a-zA-Z]|p\{[^}]*\}|P\{[^}]*\}|.)/.exec(body.slice(tp));
            toks.push(em ? em[0] : '\\'); tp += em ? em[0].length : 1; continue;
          }
          toks.push(body[tp]); tp++;
        }
        var z2 = 0;
        while (z2 < toks.length) {
          if (toks[z2] === '-') { bits.push({ c: '-' }); z2++; continue }
          if (toks[z2 + 1] === '-' && toks[z2 + 2] !== undefined && toks[z2 + 2] !== '-') { bits.push({ r: [toks[z2], toks[z2 + 2]] }); z2 += 3; continue }
          bits.push({ c: toks[z2] }); z2++;
        }
        var named = function (t) {
          if (/^\\[dDsSwWbB]$/.test(t)) return CH[t[1]];
          var mm2 = /^\\u\{([0-9a-fA-F]+)\}$/.exec(t) || /^\\u([0-9a-fA-F]{4})$/.exec(t) || /^\\x([0-9a-fA-F]{2})$/.exec(t);
          if (mm2) { var cp = parseInt(mm2[1], 16); return '字符「' + String.fromCodePoint(cp) + '」（' + t + '）' }
          if (/^\\[pP]\{/.test(t)) return t + ' 指定的 Unicode 类别';
          if (t[0] === '\\') return '字符「' + t.slice(1) + '」（转义）';
          return '字符「' + t + '」';
        };
        var desc = (neg ? '不属于' : '属于') + '字符集合：' + (bits.length ? bits.map(function (b) {
          return b.r ? '区间 ' + named(b.r[0]) + ' … ' + named(b.r[1]) : named(b.c);
        }).join('、') : (neg ? '除 ] 外的任意字符（[^]] 是这种写法）' : '空集合，永远匹配不上'))
          + (closed ? '' : '，缺少 ] —— 后半段被当成集合内容吞掉了');
        push(rawClass, desc); i = closed ? j + 1 : src.length; continue;
      }
      if (c === '{') {
        var qm = src.slice(i).match(/^\{(\d+)(,(\d+)?)?\}/);
        if (qm) {
          var mx = qm[3] ? qm[3] : (qm[2] ? '不限' : qm[1]);
          qItem(qm[0], '重复 ' + qm[1] + (qm[2] ? ' 到 ' + mx : '') + ' 次');
          i += qm[0].length; continue;
        }
        push('{', '字面量左花括号（后面不是数字，不构成量词）'); i++; continue;
      }
      if (c === '*' || c === '+' || c === '?') {
        if (!items.length) { push(c, '量词出现在开头，前面没有可重复的元素（写法有误）'); i++; continue }
        var mm = c === '*' ? '重复 0 次或多次' : c === '+' ? '重复 1 次或多次' : '出现 0 次或 1 次（可选）';
        if (src[i + 1] === '?') { qItem(c + '?', mm + '，非贪婪（尽量少匹配）'); i += 2; continue }
        if (src[i + 1] === '+') { qItem(c + '+', mm + '，独占式（匹配后不回溯）'); i += 2; continue }
        qItem(c, mm + '（贪婪：先尽量多吞再回退）'); i++; continue;
      }
      if (c === '(') {
        var rest = src.slice(i);
        var nm = /^\(\?<([^>]+)>/.exec(rest);
        if (nm) { push(nm[0], '命名捕获组「' + nm[1] + '」开始（结果里用 groups.' + nm[1] + ' 取，占一个编号）'); i += nm[0].length; continue }
        var nc = /^\(\?(?:<=|<!|[:=!])/.exec(rest);
        if (nc) {
          var kd = { '?:': '非捕获分组：只分组不占编号', '?=': '正向预查（零宽）：右边必须匹配得上，但不消耗字符',
            '?!': '负向预查（零宽）：右边必须匹配不上', '?<=': '后向预查（零宽）：左边必须是指定内容', '?<!': '负向后向预查（零宽）：左边不能是指定内容' };
          push(nc[0], (kd[nc[0].slice(1)] || '分组修饰符') + '；到下一个 ) 之间是它的范围');
          i += nc[0].length; continue;
        }
        var fl = /^\(\?[a-zA-Z-]+\)/.exec(rest) || /^\(\#[^\n]*\)/.exec(rest);
        if (fl) { push(fl[0], '内联标志开关 / 注释组：JS 不支持这种写法，会直接报语法错'); i += fl[0].length; continue }
        push('(', '捕获组开始（占用一个编号）'); i++; continue;
      }
      if (c === ')') { push(')', '分组/预查结束'); i++; continue }
      var lit = '';
      while (i < src.length && '[]{}()|^$.?*+\\'.indexOf(src[i]) < 0) { lit += src[i]; i++ }
      push(lit, '字面量文本「' + lit + '」');
    }
    return items;
  }
  function countGroups(src) {
    var n = 0, names = [], i = 0;
    while (i < src.length) {
      var ch = src[i];
      if (ch === '\\') { i += 2; continue }
      if (ch === '[') {
        i++;
        if (src[i] === '^') i++;
        if (src[i] === ']') i++;
        while (i < src.length && src[i] !== ']') i += (src[i] === '\\') ? 2 : 1;
        i++; continue;
      }
      if (ch === '(') {
        var rest = src.slice(i);
        var nm = /^\(\?<([^>]+)>/.exec(rest);
        if (nm) { names.push(nm[1]); n++; i += nm[0].length; continue }
        if (/^\(\?(?:<=|<!|[:=!])/.test(rest)) { i += /^\(\?(?:<=|<!|[:=!])/.exec(rest)[0].length; continue }
        n++; i++; continue;
      }
      i++;
    }
    return { n: n, names: names };
  }

  H.def('正则表达式解释', '开发工具', '把正则拆成片段逐条中文解释，并跑示例串给命中', 'RE', {
    title: '正则表达式解释 + 试跑（纯本地，无后台）',
    sample: '(?<year>\\d{4})-(0[1-9]|1[0-2])-(\\d{2})\\s\\d+:\\d+(?::\\d+)?',
    mount: function (el) {
      el.innerHTML = '<textarea class="tool-in" rows="4" placeholder="只写正则本体，不要前后的 / 斜杠；例如 \\d+(?:px|em)?&#8243;" aria-label="正则本体"></textarea>'
        + '<div class="tool-bar"><label class="tool-lbl">标志 <input class="tool-num" style="width:90px" value="g" placeholder="gimsuyd"></label></div>'
        + '<div class="tool-bar"><label class="tool-lbl">示例串 <textarea class="tool-in tool-src" rows="4" placeholder="要试匹配的文本（最多 2000 字符）" aria-label="示例文本"></textarea></label>'
        + '<button class="primary tool-run">解释并试跑</button><button class="tool-copy">复制结果</button></div><pre class="tool-out"></pre>';
      H.bind(el, function () {
        var raw = txt(el).trim();
        var lit = /^\/([\s\S]+)\/([dgimsuy]*)$/.exec(raw);
        var src = lit ? lit[1] : raw;
        if (!src) throw new Error('先写正则（只写本体；整串 /re/g 粘进来也能认）');
        var fEl = el.querySelector('.tool-num'), ins = el.querySelectorAll('.tool-in');
        var rawFlags = (fEl.value || '').trim().toLowerCase();
        if (rawFlags.replace(/[dgimsuy]/g, '')) throw new Error('不认识的标志：' + rawFlags.replace(/[dgimsuy]/g, '').trim() + '（可用：d g i m s u y）');
        var flags = rawFlags || (lit && lit[2]) || '';
        if (flags.indexOf('g') < 0) flags += 'g';
        var re;
        try { re = new RegExp(src, flags) } catch (e) { throw new Error('正则语法错：' + firstLine(e) + '\n（JS 的 RegExp 与 grep/Python 不完全一样：\\A \\Z \\h、(?i) 内联标志、条件式 (?(1)...) 这里都不支持）') }
        var items = rxExplain(src), g = countGroups(src);
        var lines = ['本体：' + src + (rawFlags || (lit && lit[2]) ? '  /' + (rawFlags || lit[2]) : ''), '捕获组：' + g.n + ' 个' + (g.names.length ? '，命名组 ' + g.names.join(', ') : ''), '（解释与试跑都按加了 g 标志扫描全部命中）', '', '片段解释：'];
        items.forEach(function (it, k) { lines.push('  ' + String(k + 1).padStart(2, ' ') + '. ' + it.s + '\t' + it.d) });
        if (/[\\][pP]\{/.test(src) && flags.indexOf('u') < 0) lines.push('', '注意：\\p{...} / \\P{...} 必须开 u 标志才有效，否则 JS 把它当字面量字母 p。');
        if (/(\+|\*|\{\d+(,\d*)?\})[^|)]*\)[+*]|\[[^\]]*\][+*]\)?[+*]/.test(src)) lines.push('', '⚠ 疑似嵌套量词（形如 (a+)+ ）：碰上不匹配的长文本可能指数级回溯，直接把页面卡死。建议改成具体字符类或用占位符。');
        var sc = ins[1] ? ins[1].value : '';
        if (!sc) { lines.push('', '（没填示例串，只做了静态解释）'); H.set(el, lines.join('\n') + '\n\n---\n' + note); return }
        var cut = sc.length > 2000 ? sc.slice(0, 2000) : sc;
        var gr = new RegExp(src, flags.indexOf('g') >= 0 ? flags : flags + 'g'), hits = [], m, guard = 0;
        while ((m = gr.exec(cut)) && guard++ < 500) {
          hits.push({ at: m.index, text: m[0], groups: m.slice(1), named: m.groups });
          if (m.index === gr.lastIndex) gr.lastIndex++;
          if (m[0] === '' && hits.length > 60) break;
        }
        lines.push('', '示例串（' + cut.length + ' 字符' + (sc.length > 2000 ? '，已截到 2000' : '') + '）命中 ' + hits.length + ' 处：');
        if (!hits.length) lines.push('  没有命中。检查是否需要 g/i 标志，或转义层级（在 JS 字符串里写正则时 \\d 要写成 \\\\d）。');
        hits.slice(0, 30).forEach(function (h, k) {
          lines.push('  #' + (k + 1) + ' 下标 ' + h.at + ' →「' + h.text + '」' + (h.groups.length ? '\n      组：' + h.groups.map(function (x, gi) { return (gi + 1) + '=' + (x === undefined ? '未参与匹配' : x) }).join('  |  ') : '')
            + (h.named ? '\n      命名：' + Object.keys(h.named).map(function (kk) { return kk + '=' + h.named[kk] }).join('  |  ') : ''));
        });
        if (hits.length > 30) lines.push('  …其余 ' + (hits.length - 30) + ' 处省略');
        H.set(el, lines.join('\n') + '\n\n---\n' + note);
      });
      H.bindCopy(el);
    }
  });
  var note = '解释覆盖：字符类、分组/命名组/预查、量词与贪婪/非贪婪/独占、锚点、反向引用、Unicode 类别；'
    + '未覆盖的写法按原文列出，不保证解释正确。JS 正则没有 \\A \\Z \\h、没有 Python 的命名组重复编号规则。';
  H.def('JSON 转 Go 结构体', '开发工具', 'JSON 样本生成 Go struct，含 json tag 与 omitempty', 'Go', {
    title: 'JSON → Go struct（encoding/json 可直接 Unmarshal）',
    sample: '{"id":"1873920173","name":"NexTools","count":200,"ratio":1.5,"tags":["a","b"],'
      + '"meta":{"free":true,"inner":{"k":"v"}},"list":[{"n":1},{"n":2,"x":null}]}',
    mount: function (el) {
      el.innerHTML = '<textarea class="tool-in" rows="10" placeholder="粘贴 JSON（对象/对象数组均可）" aria-label="JSON 输入"></textarea>'
        + '<div class="tool-bar"><label class="tool-lbl">包名 <input class="tool-num" style="width:110px" value="main"></label>'
        + '<label class="tool-lbl">根类型名 <input class="tool-num tool-n2" style="width:120px" value="Root"></label>'
        + '<label class="tool-lbl">指针 <select class="tool-sel"><option value="val">字段用值类型</option><option value="ptr">可选字段用指针（区分 0 与缺失）</option></select></label>'
        + '<button class="primary tool-run">生成</button><button class="tool-copy">复制结果</button></div><pre class="tool-out"></pre>';
      H.bind(el, function () {
        var v = txt(el);
        if (!v.trim()) throw new Error('先粘贴 JSON');
        var root;
        try { root = JSON.parse(v) } catch (e) { throw new Error('JSON 解析失败：' + firstLine(e)) }
        var inputs = el.querySelectorAll('.tool-num');
        var pkg = (inputs[0].value || 'main').trim().replace(/[^A-Za-z0-9_]/g, '') || 'main';
        var rn = pascal((inputs[1].value || 'Root').trim()) || 'Root';
        var ptr = one(el, 'tool-sel').value === 'ptr';
        var reg = [], used = {};
        var t = mergeType([root], [rn], reg, used, 'go');
        var lines = ['package ' + pkg, ''];
        reg.forEach(function (r) {
          lines.push('type ' + r.name + ' struct {');
          var take = {};
          r.fields.forEach(function (f, idx) {
            var ascii = pascal(f.key), fname = ascii || 'Field' + (idx + 1);
            if (/^[0-9]/.test(fname)) fname = 'F' + fname;
            while (take[fname]) fname += 'X';
            take[fname] = 1;
            var ty = f.type;
            // interface{} 本身就是可空引用，再加指针没有意义
            if (ptr && f.opt && ty !== 'interface{}') ty = '*' + ty;
            var tag = f.key + (f.opt ? ',omitempty' : '');
            var cmt = /[",`\\]/.test(f.key) ? '\t// 键名含 " , ` 或反斜杠，生成的 json tag 需手工确认'
              : !ascii ? '\t// 键名「' + f.key + '」没有 ASCII 字母，无法映射成导出字段，请手改'
                : f.type === 'interface{}' ? '\t// 类型混合或恒为 null，退化成 interface{}' : '';
            lines.push('\t' + fname + ' ' + ty + ' `json:"' + tag + '"`' + cmt);
          });
          lines.push('}', '');
        });
        if (!(t === rn && reg.some(function (r) { return r.name === rn }))) lines.push('type ' + rn + ' = ' + t);
        H.set(el, lines.join('\n').replace(/\n+$/, '') + '\n\n---\n'
          + '推断规则：整数→int64、出现小数→float64、字符串→string、布尔→bool、null→interface{}、数组→[]T（元素类型合并）、对象→嵌套 struct、空对象→map[string]interface{}。\n'
          + '字段名一律 PascalCase（小写在 encoding/json 里不导出，会解不出来），原名靠 json tag 对齐；样本里缺失或为 null 的字段带 omitempty，选「指针」才能区分「没填」和「填了 0」。\n'
          + '局限：只反映粘贴样本；Go 没有联合类型，同位置多类型会写成 interface{} 并加注释，需要手工收敛。');
      });
      H.bindCopy(el);
    }
  });

  var GI = [
    { k: 'node', n: 'Node.js', on: 1, l: ['node_modules/', 'dist/', 'build/', 'coverage/', '.nyc_output/', 'npm-debug.log*', 'yarn-debug.log*', 'yarn-error.log*', 'pnpm-debug.log*', '.yarn/*', '!.yarn/patches', '.pnp.cjs', '.pnp.data.json', '.parcel-cache/', '.temp/', '*.tsbuildinfo'] },
    { k: 'nextjs', n: 'Next.js', l: ['.next/', 'out/', 'next-env.d.ts', '.swc/', '.vercel/', 'netlify/', '.env*.local'] },
    { k: 'python', n: 'Python', l: ['__pycache__/', '*.py[cod]', '*$py.class', '.venv/', 'venv/', 'env/', 'ENV/', '*.egg', '*.egg-info/', '.eggs/', 'build/', 'dist/', '.pytest_cache/', '.mypy_cache/', '.ruff_cache/', '.tox/', '.coverage', 'htmlcov/', '.ipynb_checkpoints/', 'site/'] },
    { k: 'go', n: 'Go', l: ['bin/', 'build/', '*.exe', '*.exe~', '*.dll', '*.so', '*.dylib', '*.test', '*.out', 'coverage.out', 'vendor/', 'go.work', 'go.work.sum'] },
    { k: 'java', n: 'Java / Maven / Gradle', l: ['target/', 'build/', 'out/', '*.class', '*.jar', '*.war', '*.ear', '*.iml', '.gradle/', '.idea/', 'settings/', '.classpath', '.project', '.settings/', 'dependency-reduced-pom.xml', 'hs_err_pid*', 'replay_pid*', '.factorypath'] },
    { k: 'rust', n: 'Rust', l: ['target/', '**/*.rs.bk', '*.pdb', '.cargo/credentials'] },
    { k: 'php', n: 'PHP / Composer', l: ['/vendor/', '/composer.phar', '/.phpunit.cache/', '/.phpunit.result.cache', '/node_modules/', '/wp-content/uploads/', '/.env'] },
    { k: 'ide', n: 'IDE / 编辑器', l: ['.idea/workspace.xml', '.idea/tasks.xml', '.idea/usage.statistics.xml', '.idea/dictionaries', '.idea/shelf', '.vscode/*', '!.vscode/settings.json', '!.vscode/extensions.json', '.vim/', '*.swp', '*.swo', '*~', '.sublime-workspace', '.history/'] },
    { k: 'os', n: '操作系统垃圾', l: ['.DS_Store', '._*', '.AppleDouble', '.LSOverride', 'Thumbs.db', 'ehthumbs.db', 'Desktop.ini', '$RECYCLE.BIN/', 'VolumeIcon.icns', '.Spotlight-V100', '.Trashes'] },
    { k: 'log', n: '日志 / 临时文件', l: ['logs/', '*.log', 'log/', 'tmp/', 'temp/', '*.tmp', '*.bak', '*.cache', '.cache/'] },
    { k: 'env', n: '环境与密钥（强烈建议勾）', l: ['.env', '.env.*', '!.env.example', '!.env.test', '*.pem', '*.key', 'id_rsa*', 'credentials.json', 'secrets.*', '*.p12', '*.pfx'] }
  ];

  H.def('.gitignore 生成', '开发工具', '勾选技术栈生成 .gitignore，附已跟踪文件的补救命令', '▣', {
    title: '.gitignore 生成（多栈组合）',
    sample: '',
    // 受控集合只有「自定义规则」这一个 textarea（栈勾选框是 .tool-cb，不在填入范围内）：整段规则一次写入，每行一条原样写到末尾
    samples: ['# 本机与部署覆盖：每行一条，! 开头是反向例外\ndocker-compose.override.yml\n/deploy/local/\nbackups/\ncoverage/*\n!coverage/lcov.info\n*.pid'],
    mount: function (el) {
      el.innerHTML = '<textarea class="tool-in" rows="3" placeholder="可选：追加自定义规则，每行一条，原样写在末尾（支持 ! 反向例外）" aria-label="自定义规则"></textarea>'
        + '<div class="tool-bar">' + GI.map(function (g) {
          return '<label class="tool-lbl"><input type="checkbox" class="tool-cb" value="' + g.k + '"' + (g.on ? ' checked' : '') + ' style="width:16px;height:16px">' + g.n + '</label>';
        }).join('') + '</div>'
        + '<div class="tool-bar"><button class="primary tool-run">生成</button><button class="tool-copy">复制结果</button></div><pre class="tool-out"></pre>';
      H.bind(el, function () {
        var boxes = el.querySelectorAll('.tool-cb');
        var on = GI.filter(function (g) {
          for (var i = 0; i < boxes.length; i++) if (boxes[i].value === g.k) return boxes[i].checked;
          return false;
        });
        if (!on.length && !txt(el).trim()) throw new Error('至少勾一个栈，或在输入框里写自定义规则');
        var extra = txt(el).split(/\r?\n/).map(function (s) { return s.trim() }).filter(Boolean);
        var lines = ['# 由 NexTools「.gitignore 生成」产出，只对未跟踪文件生效', ''];
        on.forEach(function (g) {
          lines.push('# ---- ' + g.n + ' ----');
          g.l.forEach(function (x) { lines.push(x) });
          lines.push('');
        });
        if (extra.length) { lines.push('# ---- 自定义 ----'); extra.forEach(function (x) { lines.push(x) }); lines.push('') }
        var picked = on.map(function (g) { return g.k });
        if (picked.indexOf('rust') >= 0) lines.push('# 提示：Rust 的 Cargo.lock —— 库 crate 常忽略，二进制/应用建议提交（可删掉上面的忽略）');
        if (picked.indexOf('go') >= 0) lines.push('# 提示：Go 的 vendor/ —— 只在用 go mod vendor 复现构建时才需要提交，此处按默认忽略');
        if (picked.indexOf('php') >= 0) lines.push('# 提示：PHP 的 /vendor/ —— 应用项目若要锁版本可改为提交');
        lines.push('', '--- 用法 ---',
          '1) 已跟踪的文件不会被新规则影响，需要先取消跟踪（保留本地文件）：git rm -r --cached <路径>，再 git add .',
          '2) 查某个文件被哪条规则忽略：git check-ignore -v <路径>；列全部：git status --ignored -s',
          '3) 规则是后写覆盖先写，! 开头是反向例外；目录必须带结尾斜杠（node_modules/）才不会误伤同名文件',
          '4) 只想本机生效：写在 .git/info/exclude 或 git config core.excludesFile 指向的全局忽略里，不必提交');
        H.set(el, lines.join('\n'));
      });
      H.bindCopy(el);
    }
  });

  function cmdLine(s) {
    if (/[&|$`<>()*]/.test(s)) return { shell: true, text: 'CMD ' + s };
    return { shell: false, text: 'CMD [' + s.split(/\s+/).filter(Boolean).map(function (p) { return JSON.stringify(p) }).join(', ') + ']' };
  }

  H.def('Dockerfile 生成', '开发工具', 'node / go / python 多阶段 Dockerfile + 配套 .dockerignore', '⌗', {
    title: 'Dockerfile 生成（多阶段构建模板）',
    sample: 'node dist/server.js',
    mount: function (el) {
      el.innerHTML = '<input class="tool-in" value="node dist/server.js" placeholder="启动命令（Go 填包路径，如 ./cmd/server）" aria-label="启动命令">'
        + '<div class="tool-bar"><label class="tool-lbl">运行时 <select class="tool-sel"><option value="node">Node.js</option><option value="go">Go</option><option value="python">Python</option></select></label>'
        + '<label class="tool-lbl">阶段 <select class="tool-sel"><option value="multi">多阶段（推荐）</option><option value="single">单阶段</option></select></label>'
        + '<label class="tool-lbl">基础镜像版本 <input class="tool-num" style="width:110px" value="20" title="node 20 / go 1.23 / python 3.12"></label>'
        + '<label class="tool-lbl">端口 <input class="tool-num tool-n2" style="width:80px" value="3000"></label>'
        + '<button class="primary tool-run">生成</button><button class="tool-copy">复制结果</button></div><pre class="tool-out"></pre>';
      H.bind(el, function () {
        var sels = el.querySelectorAll('.tool-sel'), rt = sels[0].value, multi = sels[1].value === 'multi';
        var nums = el.querySelectorAll('.tool-num'), ver = (nums[0].value || '').trim(), port = (nums[1].value || '').trim();
        if (!ver) throw new Error('填基础镜像版本号（node 20 / go 1.23 / python 3.12），别用 latest');
        if (port && !/^\d{1,5}$/.test(port)) throw new Error('端口只能写数字');
        if (port && (Number(port) < 1 || Number(port) > 65535)) throw new Error('端口范围 1-65535');
        var cmd = txt(el).trim();
        if (!cmd) throw new Error('填启动命令（Go 填包路径）');
        var dl = cmdLine(cmd);
        var out = [], ign = ['# 与 Dockerfile 同目录、构建上下文根下，文件名 .dockerignore', '# 不在这里排除的东西会被 COPY 进上下文，既拖慢构建也可能泄密钥', '.git', '.gitignore', '*.md', 'Dockerfile', '.dockerignore', '.env', '.env.*', '!.env.example', '*.log', 'logs/', 'tmp/', '.DS_Store'];
        if (rt === 'node') {
          ign.push('node_modules', 'npm-debug.log*', '.npmrc', 'coverage/', 'dist/', 'build/', '.next/', '.vscode/');
          out.push('# syntax=docker/dockerfile:1', 'FROM node:' + ver + '-alpine' + (multi ? ' AS build' : ''), 'WORKDIR /app', 'COPY package*.json ./');
          if (multi) { out.push('RUN npm ci', 'COPY . .', '', 'FROM node:' + ver + '-alpine AS runtime', 'WORKDIR /app', 'ENV NODE_ENV=production', 'COPY package*.json ./', 'RUN npm ci --omit=dev && npm cache clean --force', 'COPY --from=build /app/dist ./dist'); }
          else { out.push('RUN npm ci --omit=dev && npm cache clean --force', 'COPY . .'); }
          out.push('RUN addgroup -S app && adduser -S app -G app', 'USER app');
          if (port) out.push('EXPOSE ' + port);
          if (dl.shell) out.push('# 命令里有 shell 元字符，改用 shell 形式：PID 1 是 /bin/sh，信号不会直接传给你的进程');
          out.push(dl.text);
          out.push('', multi ? '# 产出目录不是 dist（如 .next/、build/）就改 COPY --from=build 那行；\n# 有原生依赖（sharp/bcrypt/sqlite3）时 alpine 要先 RUN apk add --no-cache python3 make g++ 再 npm ci。'
            : '# 单阶段：先 npm ci --omit=dev 再 COPY 代码，所以构建期不跑 npm run build；需要预编译产物请改多阶段。\n# 有原生依赖（sharp/bcrypt/sqlite3）时 alpine 要先 RUN apk add --no-cache python3 make g++ 再 npm ci。');
        } else if (rt === 'go') {
          ign.push('bin/', 'vendor/', '*.test', 'coverage.out');
          out.push('FROM golang:' + ver + '-alpine' + (multi ? ' AS build' : ''), 'WORKDIR /src', 'COPY go.mod go.sum ./', 'RUN go mod download', 'COPY . .',
            'RUN CGO_ENABLED=0 GOOS=linux go build -trimpath -ldflags="-s -w" -o /out/app ' + cmd);
          if (multi) out.push('', 'FROM alpine:3.20 AS runtime', 'RUN apk add --no-cache ca-certificates tzdata && addgroup -S app && adduser -S app -G app', 'USER app', 'WORKDIR /app', 'COPY --from=build /out/app ./app', 'ENTRYPOINT ["./app"]');
          else out.push('WORKDIR /out', 'USER root', 'ENTRYPOINT ["/out/app"]');
          if (port) out.push('EXPOSE ' + port);
          out.push('', '# 入口那一栏填的是包路径（默认 ./cmd/server 请改成你项目的实际路径）；产物固定在 /out/app；', '# CGO_ENABLED=0 才能换成 scratch/distroless 静态运行；要 cgo（sqlite、部分 DNS）就别关，并改用 debian 运行阶段。');
        } else {
          ign.push('__pycache__/', '*.py[cod]', '.venv/', 'venv/', '.pytest_cache/', 'tests/');
          out.push('FROM python:' + ver + '-slim' + (multi ? ' AS build' : ''), 'ENV PYTHONUNBUFFERED=1 PIP_NO_CACHE_DIR=1', 'WORKDIR /app', 'COPY requirements.txt ./');
          if (multi) out.push('RUN python -m venv /opt/venv && /opt/venv/bin/pip install --no-cache-dir -r requirements.txt', '',
            'FROM python:' + ver + '-slim AS runtime', 'ENV PATH="/opt/venv/bin:$PATH" PYTHONUNBUFFERED=1', 'WORKDIR /app', 'COPY --from=build /opt/venv /opt/venv', 'COPY . .');
          else out.push('RUN pip install --no-cache-dir -r requirements.txt', 'COPY . .');
          out.push('RUN groupadd -r app && useradd -r -g app -d /app app', 'USER app');
          if (port) out.push('EXPOSE ' + port);
          out.push(dl.text);
          out.push('', '# 装不了纯 Python？带 C 扩展的包（psycopg2、numpy）在 slim 上可能要 apt install build-essential libpq-dev，'
            + '或改用 psycopg[binary] 这类 wheel；多阶段时把编译依赖只留在 build 阶段。');
        }
        H.set(el, out.join('\n').replace(/\n{3,}/g, '\n\n')
          + '\n\n===== .dockerignore =====\n' + ign.join('\n')
          + '\n\n--- 说明 ---\n'
          + '这是通用模板，工具不读你的项目也不验证能否构建（本站纯浏览器运行，没有 Docker 可用），落地必须自己 docker build 跑一遍。\n'
          + '层顺序刻意先 COPY 依赖清单再装依赖：只改代码时不会重装依赖。别把 .env 或私钥 COPY 进镜像，运行时用 -e / --mount type=secret 注入。\n'
          + '多阶段的价值是运行镜像不含编译器与 devDependencies；tag 固定小版本并定期重建，避免 latest 漂移。\n'
          + '健康检查、日志目录挂载、信号处理（PID 1）等按需要再加，这里没写是为了不过度承诺。');
      });
      H.bindCopy(el);
    }
  });

  // curl 命令行切词：支持单双引号、反斜杠续行与转义；`&` 与 && 视为命令分隔（不支持多条）
  function shellTokens(s) {
    s = s.replace(/\\\r?\n/g, ' ').replace(/^\s*(?:curl|&+)\s+/gim, function (m) { return /curl/.test(m) ? ' ' : ' ' });
    var toks = [], cur = '', q = null, has = false;
    for (var i = 0; i < s.length; i++) {
      var c = s[i];
      if (q) {
        if (c === '\\' && (q === '"' || q === '`') && '\\`$'.indexOf(s[i + 1]) >= 0) { cur += s[i + 1]; i++; continue }
        if (c === q) { q = null; continue }
        cur += c; continue;
      }
      if (c === '"' || c === "'" || c === '`') { q = c; has = true; continue }
      if (c === '\\') { cur += (s[i + 1] === undefined ? '' : s[i + 1]); i++; has = true; continue }
      if (/[ \t]/.test(c)) { if (cur || has) { toks.push(cur); cur = ''; has = false } continue }
      if (c === '\n' || c === ';' || c === '|') { if (cur || has) { toks.push(cur); cur = ''; has = false } toks.push('⟨分隔⟩' + c); continue }
      cur += c; has = true;
    }
    if (cur || has) toks.push(cur);
    return toks.filter(function (t) { return t !== '&&' && t !== '&' });
  }
  function parseCurl(s) {
    var toks = shellTokens(s), url = null, method = null, headers = [], datas = [], user = null, cookie = null,
      known = 0, maxTime = null, follow = false, insecure = false, form = [], skipped = [], seenCurl = false;
    for (var i = 0; i < toks.length; i++) {
      var t = toks[i];
      if (t.indexOf('⟨分隔⟩') === 0) throw new Error('命令里有 ; | && 串了多条命令，只粘一条 curl（管道后面的 jq 之类请去掉）');
      if (t === 'curl') { seenCurl = true; continue }
      var nv = null, eq = t.indexOf('=');
      if (/^--[\w-]+=/.test(t)) { nv = t.slice(eq + 1); t = t.slice(0, eq) }
      var next = function (name) {
        if (nv !== null) return nv;
        if (i + 1 >= toks.length) throw new Error(name + ' 后面缺参数');
        return toks[++i];
      };
      if (/^-{1,2}[A-Za-z]/.test(t)) {
        known++;
        if (t === '-X' || t === '--request') { method = (nv !== null ? nv : toks[++i] || '').toUpperCase(); continue }
        if (t === '-H' || t === '--header') {
          var hv = next('-H');
          if (/^:?$/.test(hv.trim())) throw new Error('-H 参数格式应为 「名: 值」');
          var col = hv.indexOf(':');
          if (col < 0) throw new Error('-H 参数缺少冒号：' + hv);
          headers.push({ k: hv.slice(0, col).trim(), v: hv.slice(col + 1).trim() });
          continue;
        }
        if (t === '-d' || t === '--data' || t === '--data-raw' || t === '--data-binary' || t === '--data-urlencode' || t === '--data-ascii') {
          var dv = nv !== null ? nv : (toks[i + 1] === undefined ? '' : toks[++i]);
          if (dv.charAt(0) === '@') throw new Error('「' + dv + '」这种 @文件 形式读不到本地文件（浏览器没有 curl 的读盘权限），请把内容粘进来或用 FormData 上传');
          if (t === '--data-urlencode') { skipped.push('--data-urlencode：未自动做 URL 编码，请自行 encodeURIComponent'); datas.push(dv); continue }
          datas.push(dv); continue;
        }
        if (t === '--url') { url = next('--url'); continue }
        if (t === '-u' || t === '--user') { user = next('-u'); continue }
        if (t === '-b' || t === '--cookie') { cookie = next('-b'); continue }
        if (t === '-A' || t === '--user-agent') { headers.push({ k: 'User-Agent', v: next(t) }); continue }
        if (t === '-e' || t === '--referer') { headers.push({ k: 'Referer', v: next(t) }); continue }
        if (t === '-F' || t === '--form') { form.push(next(t)); continue }
        if (t === '-m' || t === '--max-time') { maxTime = Number(next(t)); if (!isFinite(maxTime) || maxTime <= 0) throw new Error('-m 需要正数秒'); continue }
        if (t === '-L' || t === '--location') { follow = true; continue }
        if (t === '-k' || t === '--insecure') { insecure = true; continue }
        if (t === '-I' || t === '--head') { method = 'HEAD'; continue }
        if (t === '-G' || t === '--get') { method = method || 'GET'; continue }
        if (/^(?:-(?:s|S|v|N|f|#|sS|Lk)|--(?:silent|show-error|verbose|no-buffer|fail|fail-with-body|compressed|http1\.1|http2|any-authority|expect100continue|head|location|insecure|get|proto-any))/.test(t)) { skipped.push(t + '：终端行为开关，代码里没有对应概念，已忽略'); continue }
        skipped.push('不认识的选项 ' + t + '（未实现，参数可能被当成位置值，请人工核对这一段）');
        continue;
      }
      if (nv !== null) { skipped.push('游离参数 ' + t + '=' + nv + ' 未识别'); continue }
      if (url === null) url = t; else skipped.push('多余的位置参数 ' + t + '（只用第一个当 URL）');
    }
    if (!seenCurl) skipped.push('没看到 curl 关键字，按参数列表解析');
    if (!url) throw new Error('没解析出 URL（curl 命令里要有地址，或用 --url 指定）');
    return { url: url, method: method, headers: headers, datas: datas, user: user, cookie: cookie, form: form, maxTime: maxTime, follow: follow, insecure: insecure, skipped: skipped };
  }
  function goStr(s) {
    return (/`/.test(s) || /[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(s)) ? JSON.stringify(s) : '`' + s + '`';
  }
  function b64Expr(s) {
    return /[\x80-\uffff]/.test(s)
      ? "btoa(String.fromCharCode(...new TextEncoder().encode(" + JSON.stringify(s) + ")))"
      : 'btoa(' + JSON.stringify(s) + ')';
  }

  H.def('curl 转代码', '开发工具', 'curl 命令转 fetch / axios / Go，未知选项显式警告', '↻', {
    title: 'curl → fetch / axios / Go net/http',
    sample: 'curl -X POST "https://api.nextools.dev/v1/items?page=2" -H \'Content-Type: application/json\' -H \'X-标签: 中文"值"\' -u demo:secret -d \'{"name":"a,b","n":1}\' --max-time 30 -sS',
    mount: function (el) {
      el.innerHTML = '<textarea class="tool-in" rows="8" placeholder="粘贴一条 curl 命令（可带续行反斜杠、单双引号）" aria-label="curl 命令"></textarea>'
        + '<div class="tool-bar"><label class="tool-lbl">目标 <select class="tool-sel"><option value="fetch">浏览器 fetch</option><option value="axios">axios</option><option value="go">Go net/http</option><option value="all">三种都要</option></select></label>'
        + '<button class="primary tool-run">转换</button><button class="tool-copy">复制结果</button></div><pre class="tool-out"></pre>';
      H.bind(el, function () {
        var v = txt(el);
        if (!v.trim()) throw new Error('先粘贴 curl 命令');
        var p = parseCurl(v), body = p.datas.length ? p.datas.join('&') : null, hdr = p.headers.slice();
        if (p.cookie) hdr.push({ k: 'Cookie', v: p.cookie });
        var method = p.method || (body !== null ? 'POST' : 'GET'), jsonBody = null;
        if (body !== null) {
          var ct = hdr.filter(function (h) { return /^content-type$/i.test(h.k) }).map(function (h) { return h.v }).join(',');
          if (/json/i.test(ct)) { try { jsonBody = JSON.parse(body) } catch (e) { p.skipped.push('Content-Type 写了 json 但请求体解析不过：' + firstLine(e) + '，已按字符串发出') } }
        }
        if (p.form.length) p.skipped.push('-F 共 ' + p.form.length + ' 项没自动展开（multipart 在 fetch 里要用 FormData，Go 用 multipart.Writer）：' + p.form.slice(0, 3).join(' / '));
        if (/[\x80-\uffff]/.test(p.user || '')) p.skipped.push('-u 里有非 ASCII 字符，浏览器 btoa 会抛错，已改用 TextEncoder 兜底');
        var target = one(el, 'tool-sel').value, want = function (k) { return target === 'all' || target === k }, out = [];
        var head = ['解析结果',
          '  方法   : ' + method + (p.method ? '' : (body !== null ? '（没写 -X，按 -d 推断为 POST）' : '（没写 -X，默认 GET）')),
          '  URL    : ' + p.url,
          '  头部   : ' + (hdr.length ? hdr.map(function (h) { return h.k + ': ' + h.v }).join('  │  ') : '（无）'),
          '  请求体 : ' + (body === null ? '（无）' : (jsonBody !== null ? 'JSON ' + Object.keys(jsonBody).length + ' 个顶层键' : '文本 ' + body.length + ' 字符')),
          '  认证   : ' + (p.user ? 'Basic ' + p.user : '（无）'),
          '  超时   : ' + (p.maxTime ? p.maxTime + ' 秒' : '未设置'),
          '  重定向 : ' + (p.follow ? '跟随（-L）' : '不跟随（curl 默认）'),
          p.insecure ? '  ⚠ -k/--insecure：跳过证书校验。浏览器里做不到；Go 代码给了 InsecureSkipVerify，生产环境请删掉' : ''
        ].filter(Boolean).join('\n');
        if (want('fetch') || want('all')) {
          var f = ['// 浏览器 fetch：跨域与 Cookie 归浏览器管，-b 的 Cookie 头在页面脚本里通常发不出去',
            'const res = await fetch(' + JSON.stringify(p.url) + ', {',
            '  method: ' + JSON.stringify(method) + ','];
          var hh = hdr.map(function (h) { return '  ' + JSON.stringify(h.k) + ': ' + JSON.stringify(h.v) });
          if (p.user) hh.push('  Authorization: "Basic " + ' + b64Expr(p.user));
          if (hh.length) { f.push('  headers: {'); f.push(hh.join(',\n')); f.push('  },') }
          if (body !== null) f.push('  body: ' + (jsonBody !== null ? JSON.stringify(jsonBody) : JSON.stringify(body)) + ',');
          f.push('  redirect: ' + JSON.stringify(p.follow ? 'follow' : 'manual') + ',');
          if (p.maxTime) f.push('  signal: AbortSignal.timeout(' + Math.round(p.maxTime * 1000) + '),');
          f.push('});', 'if (!res.ok) throw new Error("HTTP " + res.status + " " + res.statusText);', 'console.log(await res.text());');
          out.push('===== 浏览器 fetch =====\n' + f.join('\n'));
        }
        if (want('axios') || want('all')) {
          var a = ['import axios from "axios";', '', 'const { data } = await axios.request({',
            '  url: ' + JSON.stringify(p.url) + ',', '  method: ' + JSON.stringify(method.toLowerCase()) + ','];
          if (hdr.length) { a.push('  headers: {'); a.push(hdr.map(function (h) { return '    ' + JSON.stringify(h.k) + ': ' + JSON.stringify(h.v) }).join(',\n')); a.push('  },') }
          if (p.user) { var up = String(p.user).split(':'); a.push('  auth: { username: ' + JSON.stringify(up[0] || '') + ', password: ' + JSON.stringify(up.slice(1).join(':')) + ' },') }
          if (body !== null) a.push('  data: ' + (jsonBody !== null ? JSON.stringify(jsonBody, null, 2) : JSON.stringify(body)) + ',');
          a.push('  timeout: ' + (p.maxTime ? Math.round(p.maxTime * 1000) : '30000  // curl 本不限时，这里按常见做法补 30s') + ',');
          a.push('  maxRedirects: ' + (p.follow ? 5 : 0) + ',');
          a.push('  transitional: { silentJSONParsing: true },');
          a.push('  validateStatus: (s) => s >= 200 && s < 300,  // 非 2xx 抛错，接近 curl -f');
          a.push('});', 'console.log(data);');
          if (p.insecure) a.push('// -k：Node 侧可加 agentOptions: { rejectUnauthorized: false }；浏览器里关不掉证书校验');
          out.push('===== axios =====\n' + a.join('\n'));
        }
        if (want('go') || want('all')) {
          var imp = ['\t"fmt"', '\t"io"', '\t"net/http"'];
          if (body !== null) imp.push('\t"strings"');
          if (p.maxTime) imp.push('\t"time"');
          if (p.insecure) imp.push('\t"crypto/tls"');
          imp.sort();
          var g = ['package main', '', 'import (', imp.join('\n'), ')', '', 'func main() {'];
          g.push(body !== null ? '\tbody := strings.NewReader(' + goStr(body) + ')' : '\tvar body io.Reader');
          g.push('\treq, err := http.NewRequest(' + goStr(method) + ', ' + goStr(p.url) + ', body)');
          g.push('\tif err != nil {\n\t\tpanic(err)\n\t}');
          hdr.forEach(function (h) { g.push('\treq.Header.Set(' + goStr(h.k) + ', ' + goStr(h.v) + ')') });
          if (p.user) {
            var gu = String(p.user).split(':');
            g.push('\treq.SetBasicAuth(' + goStr(gu[0] || '') + ', ' + goStr(gu.slice(1).join(':')) + ')');
          }
          var cf = [];
          if (p.maxTime) cf.push('Timeout: ' + Math.round(p.maxTime) + ' * time.Second');
          if (p.insecure) cf.push('Transport: &http.Transport{TLSClientConfig: &tls.Config{InsecureSkipVerify: true}}');
          g.push('\tclient := &http.Client{' + cf.join(', ') + '}');
          if (p.insecure) g.push('\t// 上一行的 InsecureSkipVerify 来自 -k/--insecure：生产环境请删掉');
          g.push('\tresp, err := client.Do(req)');
          g.push('\tif err != nil {\n\t\tpanic(err)\n\t}');
          g.push('\tdefer resp.Body.Close()');
          g.push('\tdata, err := io.ReadAll(resp.Body)');
          g.push('\tif err != nil {\n\t\tpanic(err)\n\t}');
          g.push('\tfmt.Println(resp.Status, string(data))');
          g.push('}');
          out.push('===== Go net/http =====\n' + g.join('\n')
            + '\n\n// 差别：curl 自带 User-Agent，Go 不带（头部照抄你给的）；Go 的 http.Client 默认跟随重定向，'
            + (p.follow ? '与 -L 一致。' : '而这条 curl 没加 -L，需要严格一致就检查 3xx 自己处理。'));
        }
        H.set(el, head + '\n\n' + out.join('\n\n')
          + (p.skipped.length ? '\n\n⚠ 需要人工确认（' + p.skipped.length + ' 条）\n' + p.skipped.map(function (x) { return '  · ' + x }).join('\n')
            : '\n\n✓ 所有选项都已识别')
          + '\n\n— 不做的事：多条命令串联（; | &&）、shell 变量展开（$TOKEN 按字面量）、-x 代理、--resolve、-o 存文件、-F 的 multipart 展开、上传文件（@file 在浏览器读不到）。');
      });
      H.bindCopy(el);
    }
  });
})();
