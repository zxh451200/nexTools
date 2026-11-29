/* NexTools 门户 · 分组「文本与写作 / 效率与学习」（TOOLS.md ①⑬）
 * 全部本地计算：原生 JS（Intl.Segmenter / Intl.Collator）+ 已核查授权的本地包（change-case、pinyin，均 MIT）。
 * 未使用 slugify（本组工具不改 URL）；繁简转换需要大字典，本轮未做。 */
(function () {
  var H = window.__nexH;
  if (!H) return;

  function q(el, sel) { return el.querySelector(sel) }
  function v(el, sel) { var x = q(el, sel); return x ? x.value : '' }
  function num(el, sel, dft) {
    var x = q(el, sel), n = parseFloat(x && x.value);
    return isFinite(n) ? n : dft;
  }
  function chk(el, sel) { var x = q(el, sel); return !!(x && x.checked) }
  function needInput(el) {
    var s = v(el, '.tool-in');
    if (!s) throw new Error('请先输入内容');
    return s;
  }

  // ---------- ① 全角 / 半角 ----------
  function conv(s, half, onlyAN) {
    var out = '', n = 0;
    for (var i = 0; i < s.length; i++) {
      var c = s.charCodeAt(i), ch = s[i];
      if (half) {
        if (c === 0x3000) ch = ' ';
        else if (c >= 0xff01 && c <= 0xff5e) ch = String.fromCharCode(c - 0xfee0);
      } else {
        if (c === 0x20) ch = '　';
        else if (c >= 0x21 && c <= 0x7e) ch = String.fromCharCode(c + 0xfee0);
      }
      // 「仅字母数字」模式下空白与标点回退原字符，避免正文版式被整体撑开
      if (ch !== s[i] && onlyAN && !/[0-9A-Za-z]/.test(ch)) ch = s[i];
      if (ch !== s[i]) n++;
      out += ch;
    }
    return { text: out, count: n };
  }
  H.def('全角半角转换', '办公工具', '中日韩全角字符与 ASCII 半角互转', 'Ａa', {
    title: '全角 / 半角转换',
    sample: 'ＮｅｘＴｏｏｌｓ ２０２６：查询余额 1,000.00 元',
    mount: function (el) {
      el.innerHTML = '<textarea class="tool-in" rows="7" placeholder="粘贴待转换文本" aria-label="宽度转换输入"></textarea>'
        + '<div class="tool-bar"><label class="tool-lbl">方向 <select class="tool-sel"><option value="h">全角 → 半角</option><option value="f">半角 → 全角</option></select></label>'
        + '<label class="tool-lbl"><input class="tool-c1" type="checkbox"> 仅转字母与数字（保留空格与标点）</label>'
        + '<button class="primary tool-run">转换</button><button class="tool-copy">复制结果</button></div><pre class="tool-out"></pre>';
      H.bind(el, function () {
        var s = needInput(el), half = v(el, '.tool-sel') === 'h';
        var r = conv(s, half, chk(el, '.tool-c1'));
        if (!r.count) throw new Error('没有可转换的字符');
        H.set(el, r.text + '\n\n---\n共转换 ' + r.count + ' 个字符（' + (half ? '全角→半角' : '半角→全角') + '）');
      });
      H.bindCopy(el);
    }
  });

  // ---------- ② 词频统计 ----------
  var STOP = '的了和是在有也就不都而与或这那你我他她它们一个没有上但被把从其对于为及着过给让向只更最很太些个';
  function tokenize(s) {
    if (typeof Intl !== 'undefined' && Intl.Segmenter) {
      try {
        var seg = new Intl.Segmenter('zh', { granularity: 'word' });
        var arr = [];
        for (var it of seg.segment(s)) if (it.isWordLike) arr.push(it.segment);
        return { words: arr, engine: 'Intl.Segmenter（中文分词）' };
      } catch (e) { /* 部分内核无 zh 数据，退回正则 */ }
    }
    var out = [], re = /[\p{Script=Han}]|[0-9A-Za-z_']+/gu;
    var m; while ((m = re.exec(s))) out.push(m[0]);
    return { words: out, engine: '正则回退（中文按单字统计）' };
  }
  function wordFreq(s, top, keepStop) {
    var t = tokenize(s), map = {};
    for (var i = 0; i < t.words.length; i++) {
      var w = t.words[i], key = w.toLowerCase();
      if (!keepStop && key.length === 1 && STOP.indexOf(key) >= 0) continue;
      if (/^\s*$/.test(key)) continue;
      map[key] = (map[key] || 0) + 1;
    }
    var list = Object.keys(map).map(function (k) { return { w: k, n: map[k] } });
    list.sort(function (a, b) { return b.n - a.n || (a.w < b.w ? -1 : 1) });
    return { list: list, total: t.words.length, engine: t.engine, top: top };
  }

  H.def('词频统计', '办公工具', '中英混排分词并统计高频词与占比', '✧', {
    title: '词频统计',
    sample: '文本分析要把文本里的词统计出来。文本的词频能反映主题，主题词越集中文本越聚焦。',
    mount: function (el) {
      el.innerHTML = '<textarea class="tool-in" rows="8" placeholder="粘贴文章或段落" aria-label="词频输入"></textarea>'
        + '<div class="tool-bar"><label class="tool-lbl">显示前 <input class="tool-num" type="number" value="20" min="1" max="500" style="width:80px"> 项</label>'
        + '<label class="tool-lbl"><input class="tool-c1" type="checkbox"> 保留常见虚词</label>'
        + '<button class="primary tool-run">统计</button><button class="tool-copy">复制结果</button></div><pre class="tool-out"></pre>';
      H.bind(el, function () {
        var s = needInput(el), top = Math.round(num(el, '.tool-num', 20));
        if (top < 1) throw new Error('显示数量至少为 1');
        var r = wordFreq(s, top, chk(el, '.tool-c1'));
        if (!r.list.length) throw new Error('没识别出任何词');
        var sum = 0; r.list.forEach(function (x) { sum += x.n });
        var lines = ['分词引擎  : ' + r.engine, '词次总计  : ' + sum, '不重复词数: ' + r.list.length, '', '词次  占比    词', '────────────────────'];
        r.list.slice(0, top).forEach(function (x) {
          var pct = (x.n / sum * 100).toFixed(2);
          lines.push(String(x.n).padStart(4) + '  ' + pct.padStart(5) + '%  ' + x.w);
        });
        if (r.list.length > top) lines.push('… 其余 ' + (r.list.length - top) + ' 个词未显示');
        H.set(el, lines.join('\n'));
      });
      H.bindCopy(el);
    }
  });

  // ---------- ③ 文本去重与排序 ----------
  H.def('文本去重排序', '办公工具', '按行去重并按字典序、拼音、数字序排列', '≡', {
    title: '文本去重 / 排序',
    sample: 'banana\n苹果\nbanana\n\n橙子10\ncherry\n橙子2',
    mount: function (el) {
      el.innerHTML = '<textarea class="tool-in" rows="9" placeholder="每行一条，重复行会被合并" aria-label="去重输入"></textarea>'
        + '<div class="tool-bar"><label class="tool-lbl">排序 <select class="tool-sel"><option value="none">保持原顺序</option><option value="asc">字典序 A→Z</option><option value="desc">字典序 Z→A</option><option value="num">数字优先</option><option value="zh">中文拼音</option><option value="rand">随机打乱</option><option value="rev">整体逆序</option></select></label>'
        + '<label class="tool-lbl"><input class="tool-c1" type="checkbox" checked> 忽略大小写去重</label>'
        + '<label class="tool-lbl"><input class="tool-c2" type="checkbox"> 保留空行</label>'
        + '<button class="primary tool-run">处理</button><button class="tool-copy">复制结果</button></div><pre class="tool-out"></pre>';
      H.bind(el, function () {
        var s = needInput(el), mode = v(el, '.tool-sel'), ci = chk(el, '.tool-c1'), keepBlank = chk(el, '.tool-c2');
        var lines = s.replace(/\r\n?/g, '\n').split('\n');
        var seen = {}, out = [], dup = 0;
        lines.forEach(function (ln) {
          if (!keepBlank && !ln.trim()) { return }
          var key = ci ? ln.trim().toLowerCase() : ln.trim();
          if (seen[key]) { dup++; return }
          seen[key] = 1; out.push(ln);
        });
        var coll = new Intl.Collator(ci ? undefined : 'zh-Hans-CN', { numeric: true, sensitivity: 'base', caseFirst: 'lower' });
        if (mode === 'asc') out.sort(coll.compare);
        else if (mode === 'desc') out.sort(function (a, b) { return coll.compare(b, a) });
        else if (mode === 'num') out.sort(function (a, b) {
          var na = parseFloat(a.replace(/[^\d.\-]/g, '')), nb = parseFloat(b.replace(/[^\d.\-]/g, ''));
          var va = isFinite(na), vb = isFinite(nb);
          if (va && vb && na !== nb) return na - nb;
          return coll.compare(a, b);
        });
        else if (mode === 'zh') { var zh = new Intl.Collator('zh-Hans-CN', { sensitivity: 'base' }); out.sort(zh.compare) }
        else if (mode === 'rand') {
          for (var i = out.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), t = out[i]; out[i] = out[j]; out[j] = t }
        } else if (mode === 'rev') out.reverse();
        if (!out.length) throw new Error('处理后没有剩余行');
        H.set(el, out.join('\n') + '\n\n---\n原 ' + lines.length + ' 行，保留 ' + out.length + ' 行，去重移除 ' + dup + ' 行');
      });
      H.bindCopy(el);
    }
  });

  // ---------- ④ 行首加序号 ----------
  function addIndex(s, opt) {
    var lines = s.replace(/\r\n?/g, '\n').split('\n');
    var n = opt.start, out = [], idx = '';
    for (var i = 0; i < lines.length; i++) {
      if (opt.skipBlank && !lines[i].trim()) { out.push(lines[i]); continue }
      idx = opt.pad ? String(n).padStart(opt.padWidth, '0') : String(n);
      out.push(opt.prefix + idx + opt.sep + lines[i]);
      n += opt.step;
    }
    return { text: out.join('\n'), last: n - opt.step };
  }
  function stripIndex(s) {
    var lines = s.replace(/\r\n?/g, '\n').split('\n'), hit = 0;
    var re = /^\s*(?:[\(（【\[]?\s*(?:第|No\.?|No|#|NUM)?\s*\d+\s*(?:[)）\].、:：\-]|\s{1,2})\s*)/;
    var out = lines.map(function (ln) { return re.test(ln) ? (hit++, ln.replace(re, '')) : ln });
    return { text: out.join('\n'), count: hit };
  }

  H.def('行首加序号', '办公工具', '批量加行号或反向往行号，支持前缀与补零', 'Ⓡ', {
    title: '行号添加 / 移除',
    sample: '需求评审\n接口联调\n灰度发布',
    mount: function (el) {
      el.innerHTML = '<textarea class="tool-in" rows="8" placeholder="每行一条待编号内容" aria-label="序号输入"></textarea>'
        + '<div class="tool-bar"><label class="tool-lbl">方向 <select class="tool-sel"><option value="add">添加序号</option><option value="del">移除序号</option></select></label>'
        + '<label class="tool-lbl">分隔符 <select class="tool-del"><option value=". ">1. 内容</option><option value="、">1、内容</option><option value=") ">1) 内容</option><option value=" ">1 内容</option><option value=".  ">1.&nbsp;&nbsp;内容</option></select></label>'
        + '<label class="tool-lbl">前缀 <input class="tool-hex" value="" placeholder="如 第 / - " style="width:90px"></label>'
        + '<label class="tool-lbl">起始 <input class="tool-num" type="number" value="1" style="width:70px"></label>'
        + '<label class="tool-lbl">步长 <input class="tool-n" type="number" value="1" style="width:64px"></label>'
        + '<button class="primary tool-run">执行</button><button class="tool-copy">复制结果</button></div><pre class="tool-out"></pre>';
      H.bind(el, function () {
        var s = needInput(el);
        if (v(el, '.tool-sel') === 'del') {
          var d = stripIndex(s);
          if (!d.count) throw new Error('没识别出行首序号');
          H.set(el, d.text + '\n\n---\n已移除 ' + d.count + ' 行序号');
          return;
        }
        var start = num(el, '.tool-num', 1), step = num(el, '.tool-n', 1);
        if (!step) throw new Error('步长不能为 0');
        var r = addIndex(s, { prefix: v(el, '.tool-hex'), sep: v(el, '.tool-del'), start: Math.round(start), step: Math.round(step), skipBlank: true, pad: false, padWidth: 2 });
        H.set(el, r.text + '\n\n---\n共 ' + r.last + ' 条');
      });
      H.bindCopy(el);
    }
  });

  // ---------- ⑤ 正则查找替换 ----------
  H.def('正则查找替换', '开发工具', '正则批量替换并预览命中数与结果', '⚑', {
    title: '正则查找 / 替换',
    sample: '订单 2026-10-17 金额 1,280.50 元',
    // 查找／替换两个框用的是 .tool-re/.tool-rp 自定义类，不在通用 samples 的控件集合里，
    // 所以自带 sampleFill 把三个框一起填，否则点完示例点替换只会报「请填写查找正则」。
    sampleFill: function (box) {
      var put = function (n, v) { if (n) { n.value = v; n.dispatchEvent(new Event('input', { bubbles: true })) } };
      put(box.querySelector('.tool-in'), '订单 2026-10-17 金额 1,280.50 元');
      put(box.querySelector('.tool-re'), '\\d[\\d,]*\\.\\d{2}');
      put(box.querySelector('.tool-rp'), '￥$&');
    },
    mount: function (el) {
      el.innerHTML = '<textarea class="tool-in" rows="6" placeholder="待处理文本" aria-label="正则替换文本"></textarea>'
        + '<div class="tool-bar"><label class="tool-lbl">查找 <input class="tool-re" placeholder="如 \\d+" style="flex:1;min-width:140px;border:1px solid #d9e8ff;border-radius:8px;padding:6px 10px;font-size:12px"></label>'
        + '<label class="tool-lbl">替换 <input class="tool-rp" placeholder="如 #$1，$1 引用分组" style="flex:1;min-width:140px;border:1px solid #d9e8ff;border-radius:8px;padding:6px 10px;font-size:12px"></label>'
        + '<label class="tool-lbl">标志 <input class="tool-flag" value="g" placeholder="gi" style="width:60px;border:1px solid #d9e8ff;border-radius:8px;padding:6px 10px;font-size:12px"></label>'
        + '<label class="tool-lbl"><input class="tool-c1" type="checkbox" checked> 显示命中</label>'
        + '<button class="primary tool-run">替换</button><button class="tool-copy">复制结果</button></div><pre class="tool-out"></pre>';
      H.bind(el, function () {
        var s = needInput(el), pat = v(el, '.tool-re');
        if (!pat) throw new Error('请填写查找正则');
        var flags = (v(el, '.tool-flag') || 'g').replace(/[^gimsuy]/g, '');
        if (flags.indexOf('g') < 0) flags += 'g';
        var re;
        try { re = new RegExp(pat, flags) } catch (e) { throw new Error('正则语法错误：' + e.message) }
        var hits = [], m, guard = 0;
        while ((m = re.exec(s)) !== null) {
          if (m[0] === '') { re.lastIndex++; if (++guard > 200000) throw new Error('疑似零宽循环，请检查正则') ; continue }
          hits.push(m);
          if (hits.length > 20000) throw new Error('命中超过 2 万，结果过于庞大');
          if (!re.global && !re.sticky) break;
        }
        var rep = v(el, '.tool-rp');
        var out = s.replace(new RegExp(pat, flags), rep);
        var lines = ['命中 ' + hits.length + ' 处，标志 ' + flags, '', out];
        if (chk(el, '.tool-c1') && hits.length) {
          lines.push('', '前 20 处命中：');
          hits.slice(0, 20).forEach(function (h, i) {
            lines.push('  #' + (i + 1) + ' @' + h.index + '  ' + h[0] + (h.length > 1 ? '  分组 ' + h.slice(1).map(function (g) { return g === undefined ? '∅' : g }).join(' | ') : ''));
          });
        }
        H.set(el, lines.join('\n'));
      });
      H.bindCopy(el);
    }
  });

  // ---------- ⑥ 文本转 HTML ----------
  function textToHtml(s, opt) {
    var lines = s.replace(/\r\n?/g, '\n').split('\n');
    var blocks = [], cur = [], pre = null, n = 0;
    function flushPara() { if (cur.length) { blocks.push({ t: 'p', v: cur.slice() }); cur = [] } }
    function flushPre() { if (pre) { blocks.push({ t: 'pre', v: pre.slice() }); pre = null } }
    lines.forEach(function (ln) {
      var indented = opt.pre && /^(\t| {2,})/.test(ln);
      if (indented) { flushPara(); (pre = pre || []).push(ln.replace(/^\t/, '    ').replace(/^ {2,}/, '')); n++; return }
      if (!ln.trim()) { flushPre(); flushPara(); blocks.push({ t: 'blank' }); return }
      flushPre(); cur.push(ln);
    });
    flushPara(); flushPre();
    var out = [];
    blocks.forEach(function (b) {
      if (b.t === 'blank') return;
      if (b.t === 'pre') { out.push('<pre><code>' + H.escHtml(b.v.join('\n')) + '</code></pre>'); return }
      var body = b.v.map(function (x) { return H.escHtml(x) }).join(opt.br ? '<br>' : '\n');
      out.push(opt.wrap ? '<p>' + body + '</p>' : body);
    });
    var frag = out.join('\n\n');
    if (opt.page) {
      frag = '<!DOCTYPE html>\n<html lang="zh-CN">\n<head>\n<meta charset="utf-8">\n<title>文档</title>\n</head>\n<body>\n'
        + frag + '\n</body>\n</html>';
    }
    return { html: frag, paras: out.length, preLines: n };
  }

  H.def('文本转 HTML', '开发工具', '纯文本智能分段转段落、换行与代码块', '¶', {
    title: '纯文本 → HTML',
    sample: '第一段第一行\n第一段第二行\n\n    这里是缩进的代码\n    第二行代码\n\n结尾段落',
    mount: function (el) {
      el.innerHTML = '<textarea class="tool-in" rows="8" placeholder="输入纯文本，空行分段，缩进行视为代码" aria-label="转 HTML 输入"></textarea>'
        + '<div class="tool-bar"><label class="tool-lbl"><input class="tool-c1" type="checkbox" checked> 段内软换行转 &lt;br&gt;</label>'
        + '<label class="tool-lbl"><input class="tool-c2" type="checkbox" checked> 缩进行转 &lt;pre&gt;</label>'
        + '<label class="tool-lbl"><input class="tool-c3" type="checkbox" checked> 段落用 &lt;p&gt; 包裹</label>'
        + '<label class="tool-lbl"><input class="tool-c4" type="checkbox"> 输出完整页面骨架</label>'
        + '<button class="primary tool-run">转换</button><button class="tool-copy">复制结果</button></div><pre class="tool-out"></pre>';
      H.bind(el, function () {
        var s = needInput(el);
        var r = textToHtml(s, { br: chk(el, '.tool-c1'), pre: chk(el, '.tool-c2'), wrap: chk(el, '.tool-c3'), page: chk(el, '.tool-c4') });
        if (!r.paras) throw new Error('输入里没有有效内容');
        H.set(el, r.html + '\n\n---\n生成 ' + r.paras + ' 个块（含 ' + r.preLines + ' 行缩进代码）');
      });
      H.bindCopy(el);
    }
  });

  // ---------- ⑦ Unicode 上下标 / 带圈 / 数学字体 ----------
  var SUP_DIG = [0x2070, 0xB9, 0xB2, 0xB3, 0x2074, 0x2075, 0x2076, 0x2077, 0x2078, 0x2079];
  var SUP_CH = { '+': 0x207A, '-': 0x207B, '=': 0x207C, '(': 0x207D, ')': 0x207E };
  var SUP_L = { a: 0x1D43, b: 0x1D47, c: 0x1D9C, d: 0x1D48, e: 0x1D49, f: 0x1DA0, g: 0x1D4D, h: 0x2B0, i: 0x2071, j: 0x2B2, k: 0x1D4F, l: 0x2E1, m: 0x1D50, n: 0x207F, o: 0x1D52, p: 0x1D56, r: 0x2B3, s: 0x2E2, t: 0x1D57, u: 0x1D58, v: 0x1D5B, w: 0x2B7, x: 0x2E3, y: 0x2B8, z: 0x1DBB };
  var SUB_DIG = [0x2080, 0x2081, 0x2082, 0x2083, 0x2084, 0x2085, 0x2086, 0x2087, 0x2088, 0x2089];
  var SUB_CH = { '+': 0x208A, '-': 0x208B, '=': 0x208C, '(': 0x208D, ')': 0x208E };
  var SUB_L = { a: 0x2090, e: 0x2091, h: 0x2095, i: 0x1D62, j: 0x2C7C, k: 0x2096, l: 0x2097, m: 0x2098, n: 0x2099, o: 0x2092, p: 0x209A, r: 0x1D63, s: 0x209B, t: 0x209C, u: 0x1D64, v: 0x1D65, x: 0x2093 };

  function buildScript(type) {
    var fwd = {}, i;
    if (type === 'sup' || type === 'sub') {
      var dig = type === 'sup' ? SUP_DIG : SUB_DIG, ch = type === 'sup' ? SUP_CH : SUB_CH, ls = type === 'sup' ? SUP_L : SUB_L;
      for (i = 0; i < 10; i++) fwd[String(i)] = String.fromCodePoint(dig[i]);
      Object.keys(ch).forEach(function (k) { fwd[k] = String.fromCodePoint(ch[k]) });
      Object.keys(ls).forEach(function (k) { fwd[k] = String.fromCodePoint(ls[k]); fwd[k.toUpperCase()] = String.fromCodePoint(ls[k]) });
      return fwd;
    }
    if (type === 'circ') return null;
    var spec = {
      bold: [0x1D400, 0x1D41A, 0x1D7CE, {}, {}],
      dbl: [0x1D538, 0x1D552, 0x1D7D8, { C: 0x2102, H: 0x210D, N: 0x2115, P: 0x2119, Q: 0x211A, R: 0x211D, Z: 0x2124 }, {}],
      script: [0x1D49C, 0x1D4B6, null, { B: 0x212C, E: 0x2130, F: 0x2131, H: 0x210B, I: 0x2110, L: 0x2112, M: 0x2133, R: 0x211B }, { e: 0x212F, g: 0x210A, o: 0x2134 }],
      fraktur: [0x1D504, 0x1D51E, null, { C: 0x212D, H: 0x210C, I: 0x2111, R: 0x211C, Z: 0x2128 }, {}],
      mono: [0x1D670, 0x1D68A, 0x1D7F6, {}, {}]
    }[type];
    if (!spec) throw new Error('未知的转换类型');
    for (i = 0; i < 26; i++) {
      var u = String.fromCharCode(65 + i), l2 = String.fromCharCode(97 + i);
      fwd[u] = String.fromCodePoint(spec[3][u] || spec[0] + i);
      fwd[l2] = String.fromCodePoint(spec[4][l2] || spec[1] + i);
    }
    if (spec[2] != null) for (i = 0; i < 10; i++) fwd[String(i)] = String.fromCodePoint(spec[2] + i);
    return fwd;
  }
  var CACHE = {};
  function scriptMap(type) {
    if (!CACHE[type]) { var f = buildScript(type), r = {}; Object.keys(f).forEach(function (k) { if (!r[f[k]]) r[f[k]] = k }); CACHE[type] = { fwd: f, rev: r } }
    return CACHE[type];
  }
  function circOf(n) {
    if (n === 0) return 0x24EA;
    if (n >= 1 && n <= 20) return 0x2460 + n - 1;
    if (n >= 21 && n <= 35) return 0x3251 + n - 21;
    if (n >= 36 && n <= 50) return 0x32B1 + n - 36;
    return null;
  }
  function circBack(cp) {
    if (cp === 0x24EA) return 0;
    if (cp >= 0x2460 && cp <= 0x2473) return cp - 0x2460 + 1;
    if (cp >= 0x3251 && cp <= 0x325F) return cp - 0x3251 + 21;
    if (cp >= 0x32B1 && cp <= 0x32BF) return cp - 0x32B1 + 36;
    return null;
  }
  function circConvert(s, back) {
    var cps = Array.from(s), out = '', skip = 0, i = 0;
    if (back) {
      for (i = 0; i < cps.length; i++) {
        var n = circBack(cps[i].codePointAt(0));
        if (n == null) { out += cps[i]; continue }
        out += String(n);
      }
      return { text: out, skip: 0 };
    }
    while (i < cps.length) {
      if (!/^\d$/.test(cps[i])) { out += cps[i]; i++; continue }
      var j = i;
      while (j < cps.length && /^\d$/.test(cps[j])) j++;
      var run = cps.slice(i, j).join(''), val = parseInt(run, 10);
      if (run.length <= 2 && val <= 50) out += String.fromCodePoint(circOf(val));
      else for (var k = i; k < j; k++) out += String.fromCodePoint(circOf(+cps[k]));
      i = j;
    }
    return { text: out, skip: skip };
  }
  function scriptConvert(s, type, back) {
    if (type === 'circ') return circConvert(s, back);
    var out = '', skip = 0, mp = scriptMap(type), tbl = back ? mp.rev : mp.fwd;
    Array.from(s).forEach(function (c) {
      if (tbl[c]) out += tbl[c];
      else { if (/[0-9A-Za-z]/.test(c)) skip++; out += c }
    });
    return { text: out, skip: skip };
  }

  H.def('Unicode 上下标', '办公工具', '上标、下标、带圈数字与花体字母互转', 'x²', {
    title: '上下标 / 带圈 / 数学字体',
    sample: 'H2O = 1.5m x 3, E=mc2, 第 12 条',
    mount: function (el) {
      el.innerHTML = '<textarea class="tool-in" rows="6" placeholder="如 H2O、x2、CO2、第 5 名" aria-label="上下标输入"></textarea>'
        + '<div class="tool-bar"><label class="tool-lbl">样式 <select class="tool-sel"><option value="sup">上标</option><option value="sub">下标</option><option value="circ">带圈数字</option><option value="bold">粗体字母</option><option value="dbl">双线字母</option><option value="script">花体字母</option><option value="fraktur">哥特字母</option><option value="mono">等宽字母</option></select></label>'
        + '<label class="tool-lbl">方向 <select class="tool-dir"><option value="f">普通 → 特殊</option><option value="b">特殊 → 普通</option></select></label>'
        + '<button class="primary tool-run">转换</button><button class="tool-copy">复制结果</button></div><pre class="tool-out"></pre>';
      H.bind(el, function () {
        var s = needInput(el), sel = el.querySelectorAll('.tool-sel, .tool-dir');
        var r = scriptConvert(s, sel[0].value, sel[1].value === 'b');
        if (!r.text) throw new Error('转换结果为空');
        var note = sel[0].value === 'sup' || sel[0].value === 'sub'
          ? '（上下标缺 q 等字母且无独立大写形，大写会被并成小写；未收录字符原样保留）' : '';
        H.set(el, r.text + '\n\n---\n' + (r.skip ? r.skip + ' 个字符无法映射，已原样保留' : '全部字符成功映射') + note);
      });
      H.bindCopy(el);
    }
  });

  // ---------- ⑧ 金额中文大写 ----------
  var RD = '零壹贰叁肆伍陆柒捌玖', RU = ['', '拾', '佰', '仟'], RS = ['', '万', '亿', '万亿'];
  function fourDigits(str) {
    var out = '', zero = false;
    for (var i = 0; i < str.length; i++) {
      var d = +str[i], pos = str.length - i - 1;
      if (d === 0) { if (out) zero = true; continue }
      out += (zero ? '零' : '') + RD[d] + RU[pos];
      zero = false;
    }
    return out;
  }
  function rmbUpper(input) {
    var s = String(input).trim().replace(/[,\s￥¥]/g, '');
    if (!/^-?\d+(\.\d{1,2})?$/.test(s)) throw new Error('请输入合法金额（最多两位小数，不带单位）');
    var neg = s.charAt(0) === '-';
    if (neg) s = s.slice(1);
    var dot = s.indexOf('.'), intStr = dot < 0 ? s : s.slice(0, dot);
    var dec = dot < 0 ? '00' : (s.slice(dot + 1) + '00').slice(0, 2);
    var jiao = +dec.charAt(0), fen = +dec.charAt(1);
    intStr = intStr.replace(/^0+(?=\d)/, '');
    if (intStr.length > 16) throw new Error('整数部分最多支持 16 位（万亿级）');
    var res = '';
    if (intStr !== '0') {
      var groups = [];
      for (var end = intStr.length; end > 0; end -= 4) groups.unshift(intStr.slice(Math.max(0, end - 4), end));
      var pending = false;
      for (var gi = 0; gi < groups.length; gi++) {
        var idx = groups.length - gi - 1, val = fourDigits(groups[gi]);
        if (val) {
          if (res && (pending || groups[gi].charAt(0) === '0')) res += '零';
          res += val + RS[idx];
          pending = false;
        } else if (res) pending = true;
      }
    }
    var tail;
    if (!jiao && !fen) tail = (res || '零') + '元整';
    else if (!res) tail = (jiao ? RD[jiao] + '角' : '') + (fen ? RD[fen] + '分' : '整');
    else {
      tail = res + '元' + (jiao ? RD[jiao] + '角' : '零') + (fen ? RD[fen] + '分' : '整');
    }
    return (neg ? '负' : '') + tail;
  }

  // ---------- ⑨ 中西文自动空格 ----------
  function pangu(s, opt) {
    var guard = /(```[\s\S]*?```|`[^`\n]*`|https?:\/\/[^\s]+)/g;
    var parts = [], last = 0, m;
    while ((m = guard.exec(s))) { parts.push({ p: 1, v: s.slice(last, m.index) }, { p: 0, v: m[0] }); last = m.index + m[0].length }
    parts.push({ p: 1, v: s.slice(last) });
    parts.forEach(function (x) {
      if (!x.p) return;
      var o = x.v;
      if (opt.keep) o = o.replace(/([\p{Script=Han}]) +([A-Za-z0-9])/gu, '$1$2').replace(/([A-Za-z0-9]) +([\p{Script=Han}])/gu, '$1$2');
      o = o.replace(/([\p{Script=Han}])([A-Za-z0-9])/gu, '$1 $2');
      o = o.replace(/([A-Za-z0-9])([\p{Script=Han}])/gu, '$1 $2');
      if (opt.unit) { o = o.replace(/(\d)([A-Za-z])/g, '$1 $2') }
      x.v = o;
    });
    var out = parts.map(function (x) { return x.v }).join('');
    return { text: out, added: Math.max(0, out.length - s.length) };
  }

  H.def('中西文自动空格', '办公工具', '零依赖正则版：中西文之间补空格（要 pangu 完整规则请用「中英文自动排版」）', '␣', {
    title: '中西文自动加空格（pangu 风格）',
    sample: 'NexTools于2026年发布3GB版本文档，详见https://nextools.app/docs 页面。',
    mount: function (el) {
      el.innerHTML = '<textarea class="tool-in" rows="7" placeholder="粘贴中英混排文本" aria-label="加空格输入"></textarea>'
        + '<div class="tool-bar"><label class="tool-lbl"><input class="tool-c1" type="checkbox" checked> 数字与英文单位之间也加（3GB → 3 GB）</label>'
        + '<label class="tool-lbl"><input class="tool-c2" type="checkbox"> 先清掉已有的中西文空格</label>'
        + '<button class="primary tool-run">处理</button><button class="tool-copy">复制结果</button></div><pre class="tool-out"></pre>';
      H.bind(el, function () {
        var s = needInput(el);
        var r = pangu(s, { unit: chk(el, '.tool-c1'), keep: chk(el, '.tool-c2') });
        if (r.text === s) throw new Error('没有需要补空格的地方');
        H.set(el, r.text + '\n\n---\n新增 ' + r.added + ' 个空格（代码段与链接内部未改动）');
      });
      H.bindCopy(el);
    }
  });

  // ---------- ⑩ 变量命名风格 ----------
  function allCases(raw, cc, opts) {
    var rows = [
      ['camelCase', cc.camelCase], ['PascalCase', cc.pascalCase], ['snake_case', cc.snakeCase],
      ['kebab-case', cc.kebabCase], ['CONSTANT_CASE', cc.constantCase], ['no case', cc.noCase],
      ['dot.case', cc.dotCase], ['path/case', cc.pathCase], ['Sentence case', cc.sentenceCase],
      ['Capital Case', cc.capitalCase], ['Train-Case', cc.trainCase], ['Pascal_Snake', cc.pascalSnakeCase]
    ];
    return rows.filter(function (r) { return typeof r[1] === 'function' })
      .map(function (r) { return r[0].padEnd(15) + ': ' + r[1](raw, opts) });
  }

  H.def('命名风格转换', '开发工具', '一个名称同时给出 12 种变量命名风格', '⌗', {
    title: '变量命名风格转换（change-case）',
    sample: 'user login name 2026',
    mount: function (el) {
      el.innerHTML = '<input class="tool-in" type="text" placeholder="如 user login name / getUserInfo / order_no" aria-label="命名输入">'
        + '<div class="tool-bar"><label class="tool-lbl"><input class="tool-c1" type="checkbox"> 数字单独成词（order2 → order_2）</label>'
        + '<button class="primary tool-run">转换</button><button class="tool-copy">复制结果</button></div><pre class="tool-out"></pre>';
      H.bind(el, function () {
        var raw = needInput(el).trim();
        return H.need('vendor/change-case.js', 'changeCase').then(function (cc) {
          var list = allCases(raw, cc, { separateNumbers: chk(el, '.tool-c1') });
          H.set(el, list.join('\n') + '\n\n---\n默认不拆数字，勾选后 order2 会变成 order_2');
        });
      });
      H.bindCopy(el);
    }
  });

  // ---------- ⑪ 中文拼音变量名 ----------
  function hanRuns(s) {
    var out = [], re = /[\p{Script=Han}]+/gu, m;
    while ((m = re.exec(s))) out.push(m[0]);
    return out;
  }
  H.def('拼音变量名', '开发工具', '中文词转拼音再生成多种变量命名风格', '拼', {
    title: '中文 → 拼音变量名',
    sample: '变量名',
    mount: function (el) {
      el.innerHTML = '<input class="tool-in" type="text" placeholder="如 变量名 / 订单编号 / 用户地址" aria-label="拼音变量名输入">'
        + '<div class="tool-bar"><label class="tool-lbl"><input class="tool-c1" type="checkbox" checked> 提示多音字其他读音</label>'
        + '<button class="primary tool-run">生成</button><button class="tool-copy">复制结果</button></div><pre class="tool-out"></pre>';
      H.bind(el, function () {
        var raw = needInput(el).trim();
        if (!/[\p{Script=Han}]/u.test(raw)) throw new Error('请输入含中文的名称');
        return Promise.all([H.need('vendor/pinyin.js', 'pinyinPro'), H.need('vendor/change-case.js', 'changeCase')])
          .then(function (g) {
            var py = g[0].pinyin, cc = g[1];
            var syl = py(raw, { toneType: 'none', type: 'array' }).filter(function (x) { return x });
            if (!syl.length) throw new Error('没识别出汉字读音');
            var words = syl.join(' ');
            var list = allCases(words, cc);
            var hints = [];
            if (chk(el, '.tool-c1')) hanRuns(raw).forEach(function (run) {
              Array.from(run).forEach(function (ch) {
                var all = py(ch, { multiple: true, type: 'array' }).filter(Boolean);
                if (all.length > 1) hints.push(ch + '：' + all.join(' / '));
              });
            });
            var uniq = hints.filter(function (x, i) { return hints.indexOf(x) === i });
            H.set(el, ['拼音音节    : ' + words, '推荐（小驼峰）: ' + cc.camelCase(words), ''].concat(list)
              .concat(['', uniq.length ? '多音字（按词组自动选音，如不符请手工替换）：' + uniq.join('；') : '未发现多音字']).join('\n'));
          });
      });
      H.bindCopy(el);
    }
  });

  // ---------- ⑫ 汉字转拼音 ----------
  H.def('汉字转拼音', '办公工具', '输出带声调、无声调与首字母三套拼音', 'ī', {
    title: '汉字转拼音',
    sample: '中文拼音真难',
    mount: function (el) {
      el.innerHTML = '<textarea class="tool-in" rows="5" placeholder="输入要注音的中文，可中英混排" aria-label="拼音输入"></textarea>'
        + '<div class="tool-bar"><label class="tool-lbl">分隔 <select class="tool-sel"><option value=" ">空格</option><option value="">连写</option><option value="-">连字符</option></select></label>'
        + '<label class="tool-lbl"><input class="tool-c1" type="checkbox" checked> 列出可能的多音字</label>'
        + '<button class="primary tool-run">转换</button><button class="tool-copy">复制结果</button></div><pre class="tool-out"></pre>';
      H.bind(el, function () {
        var s = needInput(el);
        if (!/[\p{Script=Han}]/u.test(s)) throw new Error('输入里没有汉字');
        return H.need('vendor/pinyin.js', 'pinyinPro').then(function (P) {
          var py = P.pinyin, sep = v(el, '.tool-sel');
          var toned = [], flat = [], first = [], poly = [];
          s.replace(/[^\p{Script=Han}]+/gu, ' ').split(/\s+/).filter(Boolean).forEach(function (run) {
            var a = py(run, { toneType: 'symbol', type: 'array' });
            var b = py(run, { toneType: 'none', type: 'array' });
            var c = py(run, { pattern: 'first', type: 'array' });
            toned = toned.concat(a); flat = flat.concat(b); first = first.concat(c);
            if (chk(el, '.tool-c1')) {
              Array.from(run).forEach(function (ch) {
                var all = py(ch, { multiple: true, type: 'array' }).filter(Boolean);
                if (all.length > 1) poly.push(ch + '：' + all.join(' / '));
              });
            }
          });
          var uniq = poly.filter(function (x, i) { return poly.indexOf(x) === i }).slice(0, 15);
          H.set(el, ['带声调 : ' + toned.join(sep), '无声调 : ' + flat.join(sep), '首字母 : ' + first.join(sep === '' ? '' : sep), '',
            uniq.length ? '多音字提示（取词组中的默认读音）：\n  ' + uniq.join('\n  ') : '未发现多音字'].join('\n'));
        });
      });
      H.bindCopy(el);
    }
  });

  // ---------- ⑬ 中英标点纠错 ----------
  var P2F = { ',': '，', '.': '。', '?': '？', '!': '！', ';': '；', ':': '：', '(': '（', ')': '）' };
  var F2P = { '，': ',', '。': '.', '？': '?', '！': '!', '；': ';', '：': ':', '（': '(', '）': ')', '“': '"', '”': '"', '‘': "'", '’': "'", '、': ',' };
  var HANRE = /[\p{Script=Han}]/u;
  function hanNear(str, i, dir) {
    for (var step = 1; step <= 3; step++) {
      var c = str.charAt(i + dir * step);
      if (!c) return false;
      if (c === ' ' || c === '\t') continue;
      return HANRE.test(c);
    }
    return false;
  }
  function fixPunct(s, opt) {
    var lines = s.replace(/\r\n?/g, '\n').split('\n'), hits = [], out = [];
    lines.forEach(function (ln, li) {
      // 括号成对判定：任一侧贴着汉字，整对连同其后紧跟的句读都按中文语境处理
      var forced = {}, stack = [];
      for (var b = 0; b < ln.length; b++) {
        var cb = ln.charAt(b);
        if (cb === '(') stack.push(b);
        else if (cb === ')' && stack.length) {
          var op = stack.pop();
          if (hanNear(ln, op, -1) || hanNear(ln, b, 1)) {
            forced[op] = 1; forced[b] = 1;
            for (var k = b + 1; k < ln.length && '?!.,;:'.indexOf(ln.charAt(k)) >= 0; k++) forced[k] = 1;
          }
        }
      }
      var res = '', open = true;
      for (var i = 0; i < ln.length; i++) {
        var c = ln.charAt(i), to = null;
        if (!opt.toHalf) {
          var near = forced[i] || hanNear(ln, i, -1) || hanNear(ln, i, 1);
          if (P2F[c] && near) {
            var p = ln.charAt(i - 1), nx = ln.charAt(i + 1);
            // 小数、千分位、版本号、省略号、域名里的点与逗号属于西文用法，不动
            if ((c === '.' || c === ',') && /[\dA-Za-z]/.test(p) && /[\dA-Za-z]/.test(nx)) { res += c; continue }
            if (c === '.' && (p === '.' || nx === '.')) { res += c; continue }
            to = P2F[c];
          } else if (c === '"' && opt.quotes && near) to = open ? '“' : '”';
          else if (c === "'" && opt.quotes && near && hanNear(ln, i, -1) && !/[A-Za-z]/.test(nx)) to = open ? '‘' : '’';
        } else if (F2P[c]) {
          to = F2P[c];
        }
        if (to == null) { res += c; continue }
        if (c === '"' || c === "'") open = !open;
        hits.push('第 ' + (li + 1) + ' 行第 ' + (i + 1) + ' 列：' + c + ' → ' + to);
        res += to;
      }
      out.push(res);
    });
    return { text: out.join('\n'), hits: hits };
  }

  H.def('中英标点纠错', '办公工具', '中文语境半角标点转全角，反向亦可并列出命中', '，。', {
    title: '中英标点纠错',
    sample: '你好，world(测试). 价格 1,000.50 元 www.nextools.app 是官网!',
    mount: function (el) {
      el.innerHTML = '<textarea class="tool-in" rows="7" placeholder="粘贴待校对文本" aria-label="标点输入"></textarea>'
        + '<div class="tool-bar"><label class="tool-lbl">方向 <select class="tool-sel"><option value="f">半角 → 全角（中文语境）</option><option value="h">全角 → 半角</option></select></label>'
        + '<label class="tool-lbl"><input class="tool-c1" type="checkbox" checked> 引号转中文引号</label>'
        + '<button class="primary tool-run">校对</button><button class="tool-copy">复制结果</button></div><pre class="tool-out"></pre>';
      H.bind(el, function () {
        var s = needInput(el);
        var r = fixPunct(s, { toHalf: v(el, '.tool-sel') === 'h', quotes: chk(el, '.tool-c1') });
        if (!r.hits.length) throw new Error('没有发现需要纠正的标点');
        var show = r.hits.slice(0, 40);
        H.set(el, r.text + '\n\n---\n命中 ' + r.hits.length + ' 处：\n' + show.join('\n') + (r.hits.length > show.length ? '\n… 其余 ' + (r.hits.length - show.length) + ' 处未列出' : ''));
      });
      H.bindCopy(el);
    }
  });

  // ---------- ⑭ Emoji 与特殊符号速查 ----------
  var SYM = [
    ['表情', [['😀', '笑脸'], ['😄', '开口笑'], ['😁', '咧嘴笑'], ['😅', '笑出汗'], ['🤣', '笑倒'], ['😊', '含笑'], ['🙂', '轻笑'], ['😉', '眨眼'], ['😍', '花痴'], ['🤔', '思考'], ['😐', '面无表情'], ['😴', '睡着'], ['😪', '困倦'], ['😭', '大哭'], ['😡', '生气'], ['🤯', '震惊'], ['😱', '惊恐'], ['🥳', '庆祝'], ['😇', '天使'], ['🤗', '拥抱']]],
    ['手势', [['👍', '赞'], ['👎', '踩'], ['👌', 'OK'], ['✌️', '胜利'], ['🤝', '握手'], ['🙏', '合十'], ['💪', '肌肉'], ['👏', '鼓掌'], ['✍️', '写字'], ['👀', '注视']]],
    ['符号箭头', [['←', '左箭头'], ['→', '右箭头'], ['↑', '上箭头'], ['↓', '下箭头'], ['↔', '双向箭头'], ['⇒', '推出'], ['⇐', '反推'], ['➜', '粗箭头'], ['✔', '对勾'], ['✘', '叉号'], ['✓', '轻对勾'], ['✗', '轻叉'], ['★', '实心星'], ['☆', '空心星'], ['※', '重点号'], ['§', '章节号'], ['¶', '段落号'], ['©', '版权'], ['®', '注册'], ['™', '商标']]],
    ['数学单位', [['±', '正负'], ['×', '乘号'], ['÷', '除号'], ['≠', '不等'], ['≈', '约等'], ['≤', '小于等'], ['≥', '大于等'], ['∞', '无穷'], ['π', '圆周率'], ['∑', '求和'], ['√', '根号'], ['°', '度'], ['µ', '微'], ['Ω', '欧姆'], ['‰', '千分号'], ['℃', '摄氏'], ['∥', '平行'], ['∠', '角']]],
    ['办公标记', [['▪', '小方块'], ['▫', '空心方块'], ['◆', '菱形'], ['◈', '花纹菱形'], ['●', '实心圆'], ['○', '空心圆'], ['◎', '同心圆'], ['▲', '上三角'], ['▼', '下三角'], ['—', '长破折'], ['…', '省略号'], ['·', '间隔号'], ['【', '方头括号'], ['〖', '书名套括号']]],
    ['物体与自然', [['💡', '灯泡'], ['📌', '图钉'], ['📎', '回形针'], ['🔥', '火焰'], ['⚡', '闪电'], ['❄️', '雪花'], ['🌙', '月亮'], ['☀️', '太阳'], ['🚀', '火箭'], ['📊', '图表'], ['🗂️', '归档'], ['⏰', '闹钟']]],
    ['状态标记', [['✅', '完成'], ['❌', '失败'], ['⚠️', '警告'], ['🔴', '红点'], ['🟡', '黄点'], ['🟢', '绿点'], ['🔵', '蓝点'], ['⏳', '等待'], ['🎯', '目标'], ['🏁', '终点旗']]]
  ];

  H.def('Emoji 符号速查', '生活工具', '分类速查表，可搜索可点选可复制', '☺', {
    title: 'Emoji / 特殊符号速查',
    sample: '箭头',
    mount: function (el) {
      el.innerHTML = '<input class="tool-in" type="text" placeholder="搜索名称或符号，如 箭头 / ★ / 警告" aria-label="符号搜索">'
        + '<div class="tool-bar"><label class="tool-lbl">分类 <select class="tool-sel"><option value="">全部分类</option>'
        + SYM.map(function (c) { return '<option value="' + H.escHtml(c[0]) + '">' + H.escHtml(c[0]) + '</option>' }).join('')
        + '</select></label><button class="tool-clear">清空已选</button>'
        + '<button class="primary tool-run">生成清单</button><button class="tool-copy">复制结果</button></div>'
        + '<pre class="tool-out"></pre>';
      var grid = document.createElement('div');
      grid.className = 'tool-bar';
      grid.style.cssText = 'display:flex;flex-wrap:wrap;gap:6px;max-height:260px;overflow:auto;margin-top:12px';
      el.appendChild(grid);
      function pick(q) {
        var cat = el.querySelector('.tool-sel').value, kw = q.trim().toLowerCase(), out = [];
        SYM.forEach(function (c) {
          if (cat && c[0] !== cat) return;
          c[1].forEach(function (it) {
            if (!kw || it[0].toLowerCase().indexOf(kw) >= 0 || it[1].toLowerCase().indexOf(kw) >= 0 || c[0].toLowerCase().indexOf(kw) >= 0) out.push([it[0], it[1], c[0]]);
          });
        });
        return out;
      }
      function draw() {
        var list = pick(el.querySelector('.tool-in').value);
        grid.innerHTML = list.length
          ? list.map(function (x) { return '<button type="button" data-sym="' + H.escHtml(x[0]) + '" title="' + H.escHtml(x[1]) + '" style="min-width:44px;min-height:44px;border:1px solid #d9e8ff;border-radius:10px;background:#fff;font-size:18px">' + H.escHtml(x[0]) + '</button>' }).join('')
          : '<span style="color:#6e8bb6">没有匹配符号，换个关键词。</span>';
      }
      el.querySelector('.tool-in').oninput = draw;
      el.querySelector('.tool-sel').onchange = draw;
      grid.onclick = function (e) {
        var b = e.target.closest('[data-sym]');
        if (!b) return;
        var pre = el.querySelector('.tool-out');
        pre.textContent = (pre.textContent || '') + b.getAttribute('data-sym');
      };
      el.querySelector('.tool-clear').onclick = function () { el.querySelector('.tool-out').textContent = '' };
      H.bind(el, function () {
        var list = pick(el.querySelector('.tool-in').value);
        if (!list.length) throw new Error('没有匹配符号');
        H.set(el, list.map(function (x) { return x[0] + '  ' + x[1] + '（' + x[2] + '）' }).join('\n') + '\n\n---\n共 ' + list.length + ' 项，点击上方图标可直接拼到结果框');
      });
      H.bindCopy(el);
      draw();
    }
  });

  H.def('金额中文大写', '办公工具', '阿拉伯金额转人民币大写，含角分与零的合并', '¥', {
    title: '金额中文大写',
    sample: '1234.56',
    mount: function (el) {
      el.innerHTML = '<input class="tool-in" type="text" placeholder="如 1234.56 / 10000000 / -9.05" aria-label="金额输入">'
        + '<div class="tool-bar"><label class="tool-lbl">场景 <select class="tool-sel"><option value="rmb">人民币（元角分）</option><option value="pref">发票格式（加「人民币」前缀）</option></select></label>'
        + '<button class="primary tool-run">转换</button><button class="tool-copy">复制结果</button></div><pre class="tool-out"></pre>';
      H.bind(el, function () {
        var s = needInput(el);
        var up = rmbUpper(s);
        var head = v(el, '.tool-sel') === 'pref' ? '人民币' : '';
        H.set(el, head + up + '\n\n---\n负数以「负」开头；整数中间的零按财务习惯合并；无角分时以「整」结尾');
      });
      H.bindCopy(el);
    }
  });

  // ---------- ⑮ 打字测速 ----------
  var PASSAGE = {
    en: 'The quick brown fox jumps over the lazy dog while NexTools keeps counting every keystroke locally in your browser.',
    zh: '打字测速只在浏览器本地计时，输入第一个字符就开始，不需要登录也不会上传任何内容。'
  };
  function typeStats(ref, typed, sec) {
    var mins = Math.max(sec, 0.2) / 60;
    var correct = 0, limit = Math.min(typed.length, ref.length), wrongAt = -1;
    for (var i = 0; i < limit; i++) {
      if (typed.charAt(i) === ref.charAt(i)) correct++;
      else if (wrongAt < 0) wrongAt = i;
    }
    return {
      wpm: typed.length / 5 / mins,
      cpm: typed.length / mins,
      acc: typed.length ? correct / typed.length * 100 : 100,
      correct: correct, wrongAt: wrongAt,
      done: typed.length >= ref.length && ref.length > 0
    };
  }

  H.def('打字测速', '生活工具', '本地计时测输入速度与准确率，含 WPM 与字/分', '⌨', {
    title: '打字测速（WPM / 准确率）',
    sample: 'NexTools 让你在几秒内知道自己的打字速度，输入即开始计时。',
    mount: function (el) {
      el.innerHTML = '<textarea class="tool-in" rows="3" placeholder="练习文本：留空则用下方内置段落" aria-label="题目文本"></textarea>'
        + '<div class="tool-bar"><label class="tool-lbl">题目 <select class="tool-sel"><option value="self">用上方自题文本</option><option value="en">内置英文段落</option><option value="zh">内置中文段落</option></select></label>'
        + '<button class="primary tool-run">开始测试</button><button class="tool-copy">复制成绩</button></div>'
        + '<textarea class="tool-in tool-type" rows="4" placeholder="点击下方按钮后，在此输入上面的文本（第一个字符即开始计时）" aria-label="打字输入" style="margin-top:10px"></textarea>'
        + '<pre class="tool-out"></pre>';
      var type = el.querySelector('.tool-type'), start = 0, done = false, ref = '';
      function report() {
        var sec = (Date.now() - start) / 1000;
        var s = typeStats(ref, type.value, sec);
        var lines = ['用时    : ' + sec.toFixed(1) + ' 秒',
          '速度    : ' + s.wpm.toFixed(1) + ' WPM（按 5 字符 = 1 词） / ' + s.cpm.toFixed(0) + ' 字符每分钟',
          '准确率  : ' + s.acc.toFixed(1) + '%（' + s.correct + '/' + Math.max(1, type.value.length) + ' 字符正确）',
          '进度    : ' + type.value.length + ' / ' + ref.length];
        if (s.wrongAt >= 0) lines.push('首个错误: 第 ' + (s.wrongAt + 1) + ' 个字符，应为「' + ref.charAt(s.wrongAt) + '」');
        if (s.done) lines.push('', '✓ 已完成，计时停止。');
        H.set(el, lines.join('\n'));
        return s;
      }
      type.oninput = function () {
        if (done) return;
        if (!start) start = Date.now();
        done = typeStats(ref, type.value, (Date.now() - start) / 1000).done;
        report();
      };
      H.bind(el, function () {
        var sel = v(el, '.tool-sel'), own = v(el, '.tool-in').trim();
        ref = sel === 'self' ? own : PASSAGE[sel];
        if (!ref) throw new Error('请输入练习文本，或改选内置段落');
        type.value = ''; start = 0; done = false; type.focus();
        H.set(el, '题目已载入（' + ref.length + ' 字符）。开始输入即计时，中途不要粘贴。');
      });
      H.bindCopy(el);
    }
  });

  // ---------- ⑯ 空白与空行清理 ----------
  function cleanSpace(s, o) {
    var rep = [];
    if (/^\uFEFF/.test(s)) { s = s.slice(1); rep.push('移除 BOM 1 个') }
    if (/\r\n?/.test(s)) { s = s.replace(/\r\n?/g, '\n'); rep.push('统一换行为 LF') }
    if (o.full) { var fw = (s.match(/　/g) || []).length; s = s.replace(/　/g, ' '); if (fw) rep.push('全角空格转半角 ' + fw + ' 个') }
    if (o.tab) { var tn = (s.match(/\t/g) || []).length; s = s.replace(/\t/g, new Array(o.tabN + 1).join(' ')); if (tn) rep.push('Tab 转空格 ' + tn + ' 个') }
    var lines = s.split('\n');
    if (o.trailing) {
      var tw = 0;
      lines = lines.map(function (ln) { var t = ln.replace(/[ \t\u00a0]+$/, ''); if (t !== ln) tw++; return t });
      if (tw) rep.push('去除行尾空白 ' + tw + ' 行');
    }
    if (o.blank) {
      var rm = 0, out = [], run = 0;
      lines.forEach(function (ln) {
        if (!ln.trim()) { run++; if (run > (o.one ? 1 : 0)) { rm++; return } }
        else run = 0;
        out.push(ln);
      });
      lines = out;
      if (rm) rep.push('删除多余空行 ' + rm + ' 行');
    }
    if (o.edges) {
      var e0 = lines.length;
      while (lines.length && !lines[0].trim()) lines.shift();
      while (lines.length && !lines[lines.length - 1].trim()) lines.pop();
      if (lines.length !== e0) rep.push('去掉首尾空行 ' + (e0 - lines.length) + ' 行');
    }
    return { text: lines.join('\n'), report: rep };
  }

  H.def('空白与空行清理', '办公工具', '去行尾空格、压缩空行、转 Tab 与 BOM', '␠', {
    title: '空白与空行清理',
    sample: '第一行   \n\n\n\n第二行\t制表符\n\n  结尾有空行  \n\n',
    mount: function (el) {
      el.innerHTML = '<textarea class="tool-in" rows="8" placeholder="粘贴待清理文本" aria-label="清理输入"></textarea>'
        + '<div class="tool-bar"><label class="tool-lbl"><input class="tool-c1" type="checkbox" checked> 去行尾空白</label>'
        + '<label class="tool-lbl"><input class="tool-c2" type="checkbox" checked> 压缩连续空行</label>'
        + '<label class="tool-lbl"><input class="tool-c3" type="checkbox" checked> 去首尾空行</label>'
        + '<label class="tool-lbl"><input class="tool-c4" type="checkbox"> 全角空格转半角</label>'
        + '<label class="tool-lbl"><input class="tool-c5" type="checkbox"> Tab 转空格 <input class="tool-num" type="number" value="2" min="1" max="8" style="width:64px"></label>'
        + '<button class="primary tool-run">清理</button><button class="tool-copy">复制结果</button></div><pre class="tool-out"></pre>';
      H.bind(el, function () {
        var s = needInput(el), n = Math.round(num(el, '.tool-num', 2));
        var r = cleanSpace(s, { trailing: chk(el, '.tool-c1'), blank: chk(el, '.tool-c2'), edges: chk(el, '.tool-c3'), full: chk(el, '.tool-c4'), tab: chk(el, '.tool-c5'), tabN: n < 1 ? 2 : n, one: chk(el, '.tool-c2') });
        if (!r.report.length && r.text === s) throw new Error('文本已经很干净，没有可清理的内容');
        H.set(el, r.text + '\n\n---\n' + (r.report.join('；') || '无需改动'));
      });
      H.bindCopy(el);
    }
  });

  // ---------- ⑰ 文本反转 ----------
  function reverseText(s, mode) {
    if (mode === 'char') return Array.from(s).reverse().join('');
    if (mode === 'line') return s.replace(/\r\n?/g, '\n').split('\n').reverse().join('\n');
    if (typeof Intl !== 'undefined' && Intl.Segmenter) {
      try {
        var words = [];
        for (var it of new Intl.Segmenter('zh', { granularity: 'word' }).segment(s)) words.push(it.segment);
        return words.reverse().join('');
      } catch (e) { /* 退回按空格切 */ }
    }
    return s.split(/(\s+)/).reverse().join('');
  }

  H.def('文本反转', '办公工具', '按字符、词或行把文本倒过来', '⇄', {
    title: '文本反转',
    sample: 'NexTools 在线工具箱 2026',
    mount: function (el) {
      el.innerHTML = '<textarea class="tool-in" rows="6" placeholder="输入待反转文本" aria-label="反转输入"></textarea>'
        + '<div class="tool-bar"><label class="tool-lbl">粒度 <select class="tool-sel"><option value="char">按字符（ emoji 不拆）</option><option value="word">按词</option><option value="line">按行</option></select></label>'
        + '<button class="primary tool-run">反转</button><button class="tool-copy">复制结果</button></div><pre class="tool-out"></pre>';
      H.bind(el, function () {
        var r = reverseText(needInput(el), v(el, '.tool-sel'));
        H.set(el, r);
      });
      H.bindCopy(el);
    }
  });

  // ---------- ⑱ 便签待办勾选 ----------
  function toTodo(s) {
    var lines = s.replace(/\r\n?/g, '\n').split('\n'), out = [], n = 0, d = 0;
    lines.forEach(function (ln) {
      var t = ln.trim();
      if (!t) { out.push(ln); return }
      if (/^[-*]\s*\[[ xX✓]?\]/.test(t) || /^\d+[.、]\s*[-*]\s*\[/.test(t)) { out.push(ln); return }
      var done = /(完成|已做|done|DONE|✓|\[x\])/.test(t);
      out.push('- [' + (done ? 'x' : ' ') + '] ' + t.replace(/^[-*·•]\s*/, ''));
      n++; if (done) d++;
    });
    return { text: out.join('\n'), added: n, done: d };
  }
  function fromTodo(s) {
    var out = [], n = 0;
    s.replace(/\r\n?/g, '\n').split('\n').forEach(function (ln) {
      var m = ln.match(/^(\s*)[-*]\s*\[( |x|X|✓)?\]\s*(.*)$/);
      if (!m) { out.push(ln); return }
      n++;
      out.push(m[1] + (m[2] && m[2] !== ' ' ? '✓ ' : '□ ') + m[3]);
    });
    return { text: out.join('\n'), count: n };
  }

  H.def('待办勾选转换', '办公工具', '普通清单转 Markdown 复选框，反向亦可', '☑', {
    title: '便签清单 ↔ Markdown 待办',
    sample: '买牛奶\n寄快递（完成）\n写周报',
    mount: function (el) {
      el.innerHTML = '<textarea class="tool-in" rows="7" placeholder="每行一条待办；转回时粘贴 - [ ] 形式的 Markdown" aria-label="待办输入"></textarea>'
        + '<div class="tool-bar"><label class="tool-lbl">方向 <select class="tool-sel"><option value="to">清单 → - [ ]</option><option value="back">- [ ] → 带勾选符号</option></select></label>'
        + '<button class="primary tool-run">转换</button><button class="tool-copy">复制结果</button></div><pre class="tool-out"></pre>';
      H.bind(el, function () {
        var s = needInput(el);
        if (v(el, '.tool-sel') === 'back') {
          var b = fromTodo(s);
          if (!b.count) throw new Error('没找到 - [ ] 形式的待办行');
          H.set(el, b.text + '\n\n---\n转换 ' + b.count + ' 行');
          return;
        }
        var r = toTodo(s);
        if (!r.added) throw new Error('已经是待办格式或没有有效行');
        H.set(el, r.text + '\n\n---\n生成 ' + r.added + ' 条待办，其中 ' + r.done + ' 条标记为完成');
      });
      H.bindCopy(el);
    }
  });
})();
