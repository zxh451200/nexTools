/* NexTools 门户 · 开发工具：五笔编码查询（@goliapkg/wubi 1.0.2，MIT OR Apache-2.0）
 * 135,822 条五笔86 词库全部在 /vendor/wubi/wubi_wasm_bg.wasm 内，运行时只读同源静态资源。
 * mount 阶段不碰 WASM：点「查询」才 import /vendor/wubi/wubi_wasm.js 并 init。
 * 中文→编码需要全量反查表：首次调用 engine.prefix('') 后建 word→codes 映射并缓存，
 * 先画「正在构建…」文案再 setTimeout 30 让界面刷新，然后同步构建（实测约 1.8s + 0.25s）。 */
(function () {
  var H = window.__nexH;
  if (!H) return;

  var ENGINE = null;
  var ENGINE_P = null;
  var INDEX = null;
  var INDEX_P = null;
  var ENGINE_URL = '/vendor/wubi/wubi_wasm.js';

  // 25 键字根口诀（86 版通行版，Z 为万能键），按字母序排，方便按首键查
  var ROOTS = [
    ['A', '工戈草头右框七'],
    ['B', '子耳了也框向上'],
    ['C', '又巴马，丢矢矣'],
    ['D', '大犬三羊古石厂'],
    ['E', '月彡（衫）乃用家衣底'],
    ['F', '土士二干十寸雨'],
    ['G', '王旁青头戋（兼）五一'],
    ['H', '目具上止卜虎皮'],
    ['I', '水旁兴头小倒立'],
    ['J', '日早两竖与虫依'],
    ['K', '口与川，字根稀'],
    ['L', '田甲方框四车力'],
    ['M', '山由贝，下框几'],
    ['N', '已半巳满不出己，左框折尸心和羽'],
    ['O', '火业头，四点米'],
    ['P', '之字军盖建道底，摘礻（示）衤（衣）'],
    ['Q', '金勺缺点无尾鱼，犬旁留叉儿一点夕，氏无七（妻）'],
    ['R', '白手看头三二斤'],
    ['S', '木丁西'],
    ['T', '禾竹一撇双人立，反文条头共三一'],
    ['U', '立辛两点六门疒（病）'],
    ['V', '女刀九臼山朝西'],
    ['W', '人和八，三四里'],
    ['X', '慈母无心弓和匕，幼无力'],
    ['Y', '言文方广在四一，高头一捺谁人去']
  ];
  // 一级简码 25 个，按横/竖/撇/捺/折五个区排列
  var JIAN1 = [
    ['G', '一'], ['F', '地'], ['D', '在'], ['S', '要'], ['A', '工'],
    ['H', '上'], ['J', '是'], ['K', '中'], ['L', '国'], ['M', '同'],
    ['T', '和'], ['R', '的'], ['E', '有'], ['W', '人'], ['Q', '我'],
    ['Y', '主'], ['U', '产'], ['I', '不'], ['O', '为'], ['P', '这'],
    ['N', '民'], ['B', '了'], ['V', '发'], ['C', '以'], ['X', '经']
  ];

  function codeLevel(n) {
    if (n <= 1) return '一级简码';
    if (n === 2) return '二级简码';
    if (n === 3) return '三级简码';
    return '全码';
  }
  function byLen(a, b) {
    return a.length - b.length || (a < b ? -1 : a > b ? 1 : 0);
  }
  // 去重 + 小写 + 按长度升序（一级简码→二级→三级→全码）
  function uniqSort(arr) {
    var seen = Object.create(null), out = [];
    for (var i = 0; i < arr.length; i++) {
      var c = String(arr[i] == null ? '' : arr[i]).toLowerCase();
      if (!/^[a-z]+$/.test(c) || seen[c]) continue;
      seen[c] = 1;
      out.push(c);
    }
    return out.sort(byLen);
  }

  function ensureEngine(el) {
    if (ENGINE) return Promise.resolve(ENGINE);
    if (ENGINE_P) return ENGINE_P;
    H.set(el, '正在加载五笔引擎：' + ENGINE_URL + '\nWASM 词库约 3 MB（135,822 条），首次需要 1–3 秒…');
    ENGINE_P = import(ENGINE_URL).then(function (mod) {
      if (!mod || typeof mod.default !== 'function' || typeof mod.WubiEngine !== 'function') {
        throw new Error('模块结构不对：缺 default init 或 WubiEngine');
      }
      return mod.default().then(function () {
        ENGINE = new mod.WubiEngine();
        return ENGINE;
      });
    }).catch(function (e) {
      ENGINE_P = null;
      throw new Error('五笔引擎没加载成功：请确认 /vendor/wubi/wubi_wasm.js 与同目录的 wubi_wasm_bg.wasm 都能访问（HTTP 200、未被浏览器拦截）；换新版 Chrome / Edge / Firefox 刷新后重试。详情：' + H.errText(e));
    });
    return ENGINE_P;
  }

  function ensureIndex(el) {
    if (INDEX) return Promise.resolve(INDEX);
    if (INDEX_P) return INDEX_P;
    H.set(el, '正在构建本地反查索引（13.6 万词条）…\n首次约 2 秒，完成后本页内秒回；请稍候。');
    INDEX_P = new Promise(function (resolve, reject) {
      setTimeout(function () {
        try {
          var all = ENGINE.prefix('');
          var map = new Map();
          for (var i = 0; i < all.length; i++) {
            var it = all[i];
            if (!it || !it.word || !it.code) continue;
            var list = map.get(it.word);
            if (!list) { list = []; map.set(it.word, list); }
            if (list.indexOf(it.code) < 0) list.push(it.code);
          }
          INDEX = map;
          INDEX_P = null;
          resolve(map);
        } catch (e) {
          INDEX_P = null;
          reject(new Error('反查索引构建失败（词库 prefix("") 没拿到数据）：请刷新页面重试；持续失败说明 wubi_wasm.js 与 wubi_wasm_bg.wasm 版本不配套。详情：' + H.errText(e)));
        }
      }, 30);
    });
    return INDEX_P;
  }

  function charCodesLine(ch, codes) {
    var arr = uniqSort(codes || []);
    if (!arr.length) return ch + '  （词库未收录该字）';
    var parts = [];
    for (var i = 0; i < arr.length; i++) parts.push(arr[i] + '（' + codeLevel(arr[i].length) + '）');
    return ch + '  ' + parts.join('　');
  }

  // 速查表随结果一起输出，复制结果时一并带走
  function refLines() {
    var L = ['', '──────── 速查（86 版，随结果一起复制）────────', ''];
    L.push('一级简码（25 个）：');
    var row = [];
    for (var i = 0; i < JIAN1.length; i++) {
      row.push(JIAN1[i][0] + ' ' + JIAN1[i][1]);
      if (row.length === 5 || i === JIAN1.length - 1) {
        L.push('  ' + row.join('   '));
        row = [];
      }
    }
    L.push('');
    L.push('25 键字根口诀（键位 A–Y；Z 为万能键）：');
    for (var j = 0; j < ROOTS.length; j++) L.push('  ' + ROOTS[j][0] + '  ' + ROOTS[j][1]);
    L.push('  Z  万能键：可代替任一字根或末笔，专治难拆字');
    return L;
  }

  function encodeCn(eng, el, raw) {
    if (/[A-Za-z0-9]/.test(raw)) {
      throw new Error('中文模式下只接受汉字/词组（输入里含字母或数字「' + raw + '」）：请删掉它们，或切换到「编码 → 汉字」');
    }
    var s = raw.replace(/\s+/g, '');
    if (!/[\u3400-\u9fff\uf900-\ufaff]|[\u{20000}-\u{2fa1f}]/u.test(s)) {
      throw new Error('没识别到汉字：「' + raw + '」里没有中日韩汉字，请重新输入，例如「中国」');
    }
    return ensureIndex(el).then(function (map) {
      var chars = Array.from(s);
      var L = ['五笔86 编码 · ' + s, ''];
      if (chars.length > 1) {
        var pc = map.get(s);
        if (pc && pc.length) {
          var pcs = uniqSort(pc);
          var full = [], short = [];
          for (var i = 0; i < pcs.length; i++) {
            if (pcs[i].length >= 4) full.push(pcs[i]);
            else short.push(pcs[i]);
          }
          if (full.length) L.push('词组「' + s + '」全码：' + full.join(' / '));
          if (short.length) L.push('词组「' + s + '」简码：' + short.join(' / '));
          L.push('');
          L.push('逐字编码：');
        } else {
          L.push('词库未收录词组「' + s + '」的整词编码，下面按单字给出（多字词组一般取每字前几码，可参考单字结果）。');
          L.push('');
          L.push('逐字编码：');
        }
        for (var k = 0; k < chars.length; k++) {
          L.push('  ' + charCodesLine(chars[k], map.get(chars[k])));
        }
      } else {
        var codes = map.get(s);
        if (!codes || !codes.length) {
          L.push('「' + s + '」不在词库的 131,590 个汉字/词组里（生僻字、异体字可能未收录）。');
        } else {
          L.push('「' + s + '」的全部编码（按长度升序）：');
          L.push('');
          L.push(charCodesLine(s, codes));
        }
      }
      return L.concat(refLines());
    });
  }

  function decodeCode(eng, raw) {
    var code = raw.toLowerCase().replace(/\s+/g, '');
    if (!/^[a-z]{1,4}$/.test(code)) {
      throw new Error('编码只能由 1–4 个 a–z 字母组成（例如 khlg）；要查汉字编码请切换到「汉字 / 词组 → 编码」');
    }
    var L = ['五笔86 反查 · ' + code, ''];
    var hits = eng.lookup(code) || [];
    var words = [];
    for (var i = 0; i < hits.length; i++) {
      var w = typeof hits[i] === 'string' ? hits[i] : (hits[i] && hits[i].word);
      if (w) words.push(w);
    }
    if (words.length) {
      L.push('精确命中 ' + words.length + ' 条（编码正好是 ' + code + '）：');
      for (var j = 0; j < words.length; j++) L.push('  ' + (j + 1) + '. ' + words[j]);
      L.push('');
      L.push('提示：同一编码常有多个字/词，上面的顺序就是词库按常用度给出的候选顺序。');
    } else {
      L.push('没有与「' + code + '」完全一致的编码。');
      L.push('下面按前缀检索候选（最多 30 条）——这是前缀候选，不是完整编码。');
      var cand = eng.prefix(code) || [];
      if (!cand.length) {
        L.push('');
        L.push('前缀「' + code + '」也没有任何词条：请确认字母都在 a–z，或减少字母后重试。');
      } else {
        var n = Math.min(cand.length, 30);
        L.push('');
        L.push('前缀候选（共 ' + cand.length + ' 条，显示前 ' + n + ' 条）：');
        for (var k = 0; k < n; k++) {
          var it = cand[k] || {};
          L.push('  ' + String(it.code || '') + '  ' + String(it.word || ''));
        }
        if (cand.length > n) L.push('  …还有 ' + (cand.length - n) + ' 条，请补全更多字母缩小范围。');
      }
    }
    return L.concat(refLines());
  }

  H.def('五笔编码查询', '开发工具', '汉字/词组 ⇄ 五笔86 编码，135k 词库本地 WASM，含简码与反查', '⌨', {
    title: '五笔编码查询（86 版 · 本地 WASM 词库）',
    sample: '中国',
    mount: function (el) {
      el.innerHTML = '<div class="tool-bar">'
        + '<label class="tool-lbl">模式 <select class="tool-sel tool-mode" aria-label="查询模式">'
        + '<option value="cn" selected>汉字 / 词组 → 编码</option>'
        + '<option value="code">编码 → 汉字</option>'
        + '</select></label>'
        + '<label class="tool-lbl">输入 <input class="tool-in tool-q" type="text" autocomplete="off" spellcheck="false" placeholder="一个或多个汉字，例如：中国" aria-label="输入汉字或五笔编码"></label>'
        + '</div>'
        + '<div class="tool-bar"><button class="primary tool-run">查询</button><button class="tool-copy">复制结果</button></div>'
        + '<pre class="tool-out"></pre>';

      var mode = el.querySelector('.tool-mode');
      var q = el.querySelector('.tool-q');
      function applyMode() {
        q.placeholder = mode.value === 'cn' ? '一个或多个汉字，例如：中国' : '1–4 位五笔编码，例如：khlg';
      }
      mode.onchange = applyMode;
      applyMode();

      H.bind(el, function () {
        var raw = String(q.value == null ? '' : q.value).replace(/^\s+|\s+$/g, '');
        var m = mode.value;
        if (!raw) {
          throw new Error(m === 'cn'
            ? '请输入一个或多个汉字，例如「中国」「我」'
            : '请输入 1–4 位五笔编码，例如「khlg」「ipbf」');
        }
        return ensureEngine(el).then(function (eng) {
          return m === 'cn' ? encodeCn(eng, el, raw) : decodeCode(eng, raw);
        }).then(function (lines) {
          H.set(el, lines.join('\n'));
        });
      });
      H.bindCopy(el);
    }
  });
})();
