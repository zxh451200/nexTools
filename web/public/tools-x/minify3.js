/* NexTools 门户 · 分组 minify3（Wave 5）
 * 补 TOOLS.md ③「JS/CSS 压缩」的最后一项：terser（vendor/nex-terser.js，5.44.0，返回 Promise）
 * 与 csso（vendor/nex-csso.js，上游 UMD，实测版本串 5.0.4，同步返回）。两个工具全程本机计算，
 * 输入只吃「粘贴」与「FileReader 本地文件」两条路，一个网络请求都不发（引擎脚本走本站静态目录）。
 * 实测口径（两份 vendor 都过过 vm 冒烟，别信文档不信实物）：
 *   · terser：语法错走 reject，Error 上带 line/col/pos（消息是英文）；warnings 要靠选项开启且这个
 *     打包版极少产出，所以按「条数，没有就如实说没返回」处理。
 *   · csso：5.x 浏览器产物对语法错不再抛异常也不回 warnings——认不出的规则被静默丢掉、整篇丢光就是
 *     空输出。所以本工具把「输出为空」判为非法输入给中文报错；万一将来换包真抛了，也有带行列的中文
 *     翻译分支兜底。绝不把裸 e.message 甩给用户。
 */
(function () {
  var H = window.__nexH; if (!H) return;

  var LIMIT = 2 * 1024 * 1024; // 输入体积上限 2 MiB（UTF-8 字节口径），超限直接中文报错不硬跑

  // ── 共用小工具 ──────────────────────────────────────────────
  // 字节口径统一：UTF-8 编码字节数（1 个 ASCII=1，1 个汉字=3，emoji 这类增补平面=4）。
  // ES5 语法限制不拦 TextEncoder（那是运行时对象不是语法），优先用它；老浏览器没有时
  // 退回下面手写的计数器，口径完全一致：码点分段 <0x80 记 1、<0x800 记 2、BMP 其余记 3、
  // 合法代理对记 4；落单的代理值（坏输入）按 css-tree 之外的常见实现习惯记 3。
  function byteLen(s) {
    if (typeof TextEncoder !== 'undefined') {
      try { return new TextEncoder().encode(s).length } catch (e) { /* 落到手算 */ }
    }
    var n = 0, i, c, c2;
    for (i = 0; i < s.length; i++) {
      c = s.charCodeAt(i);
      if (c < 0x80) n += 1;
      else if (c < 0x800) n += 2;
      else if (c >= 0xd800 && c <= 0xdbff && i + 1 < s.length) {
        c2 = s.charCodeAt(i + 1);
        if (c2 >= 0xdc00 && c2 <= 0xdfff) { n += 4; i++ } else n += 3;
      } else n += 3;
    }
    return n;
  }
  function fmtSize(b) {
    return b >= 1048576 ? (b / 1048576).toFixed(2) + ' MB'
      : b >= 1024 ? (b / 1024).toFixed(1) + ' KB' : b + ' B';
  }
  // 自己抛的中文错误打标记，catch 链上原样透传，别被英文翻译层再包一层
  function ownErr(msg) { var e = new Error(msg); e.nexOwn = 1; return e }
  function isOwn(e) { return !!(e && e.nexOwn) || (/[一-鿿]/.test(String((e && e.message) || ''))) }

  // 体积变化一律给真数：变大就说变大，不用 Math.max(0,…) 抹平成 0%
  function sizeLine(before, after, verb) {
    if (!before) return 'UTF-8 字节：输入是空的，比例无从计算';
    var d = before - after, pct = d / before * 100;
    var head = 'UTF-8 字节：' + before + '（' + fmtSize(before) + '）→ ' + after + '（' + fmtSize(after) + '），';
    if (d > 0) return head + '省 ' + d + ' 字节（-' + pct.toFixed(1) + '%）';
    if (d === 0) return head + '没有变化（输入基本已是 ' + verb + ' 认得到的最简写法）';
    return head + '反而变大 ' + (-d) + ' 字节（+' + (-pct).toFixed(1) + '%）——别用这份输出，直接用原文';
  }
  function overMsg(kind) {
    return '输入太大，本工具拒绝开压：' + kind + ' 上限 2 MiB（UTF-8 字节口径），再大的包在浏览器里压缩会把标签页卡死。'
      + '下一步：把文件拆分成几个小段分别压，或交给构建工具（esbuild/webpack/rollup）在命令行里跑；这不是 bug，是刻意设的护栏。';
  }
  function checkInput(raw, kind, pasteHint) {
    if (!raw || !raw.replace(/\s/g, '')) throw ownErr(pasteHint);
    var before = byteLen(raw);
    if (before > LIMIT) throw ownErr(overMsg(kind) + '（当前输入 ' + before + ' 字节，约 ' + fmtSize(before) + '）');
    return before;
  }
  // 本地文件读取：只走 FileReader，不发任何请求；超上限的文件在读之前就拦下
  function wireFile(el, kind, apply) {
    var fi = el.querySelector('.tool-file');
    if (!fi || !fi.addEventListener) return;
    fi.addEventListener('change', function () {
      var f = fi.files && fi.files[0];
      if (!f) return;
      if (typeof FileReader !== 'function') {
        H.set(el, '✗ 这台浏览器没有 FileReader（太老了），「读本地文件」用不了。下一步：把文本直接粘进上面的输入框，功能不受影响。');
        return;
      }
      if (f.size > LIMIT) {
        H.set(el, '✗ 文件超限：' + f.name + ' 约 ' + fmtSize(f.size) + '，超过 2 MiB 上限，没有读取。浏览器里压这么大的包会把标签页卡死。下一步：拆分文件或走构建工具（命令行 esbuild/terser），本工具的范围只到 2 MiB。');
        return;
      }
      var fr = new FileReader();
      fr.onload = function () {
        apply(String(fr.result == null ? '' : fr.result), f.name);
        H.set(el, '✓ 已把 ' + f.name + '（约 ' + fmtSize(f.size) + '）读进输入框——FileReader 是纯本机读取，内容没出这台设备、没发请求。下一步：调好选项点下面的压缩按钮。');
      };
      fr.onerror = function () {
        H.set(el, '✗ 读取文件失败：文件可能在这期间被移动、改名或删掉了（浏览器没给可读的失败原因，只报了一个读取错误）。下一步：重新选一次；还不行就把文本粘进输入框，或确认文件还在原路径。');
      };
      try { fr.readAsText(f, 'utf-8'); }
      catch (e) {
        H.set(el, '✗ 读取文件失败：这台浏览器的 FileReader 拒绝了这次读取。下一步：重新选一次文件；仍失败就手动粘贴文本。');
      }
    });
  }
  function safeBase(name, dft) {
    var base = String(name || '').replace(/^.*[\/\\]/, '').replace(/\.[A-Za-z0-9]{1,8}$/, '');
    base = base.replace(/[^A-Za-z0-9._\-]/g, '_');
    return base || dft;
  }
  function localHeader() {
    return '✓ 完成。压缩在你本机浏览器里完成，代码不出这台设备；除本站自带的引擎脚本外，全程零网络请求。';
  }

  // ── 1. JS 压缩（terser · 本地） ─────────────────────────────
  // 三档映射 terser 的 compress 预设；保守=关 compress 只做删空白级压缩，
  // 激进=compress.passes:3 多轮折叠。三档都【不开 unsafe 系开关】，语义保持不变。
  var LEVELS = {
    conservative: { label: '保守（compress 关，只删空白/压缩语法树）', opt: false },
    standard: { label: '标准（compress 默认档）', opt: true },
    aggressive: { label: '激进（compress passes=3 多轮折叠，仍不开 unsafe）', opt: { passes: 3 } }
  };
  var CMTS = {
    none: '全删',
    some: '只保留 license 注释（/*!、@license、@preserve 这类）',
    all: '原样全保留'
  };
  var JS_VENDOR = 'vendor/nex-terser.js';
  // 带 license 头注释 + 死分支 + 冗余拼接：三档与注释选项都能看出差异，点示例即可跑
  var JS_SAMPLE = [
    '/*! NexTools 示例文件 · MIT License（注释选「只保留 license」时这行会留下） */',
    'function makeUser(name, age) {',
    '  var intro = "我是 " + name;            // 普通注释：默认会被删',
    '  var tags = ["admin", "dev", "ops"];',
    '  if (false) { intro = intro + "（这段永远不会执行）"; }',
    '  var unusedVar = 42;',
    '  return { intro: intro, age: age, tags: tags.join("/") };',
    '}',
    'var users = [];',
    'for (var i = 0; i < 3; i++) {',
    '  users.push(makeUser("用户" + i, 20 + i));',
    '}',
    'console.log(JSON.stringify(users));'
  ].join('\n');

  // terser 抛的是英文 SyntaxError（带 line/col/pos），翻成「结论 → 下一步 → 位置与细节」三层
  function terserFail(e, src) {
    var msg = String((e && e.message) || e);
    if (!msg || msg === '[object Object]') msg = '（terser 没给出可读的错误文本）';
    var line = e && typeof e.line === 'number' ? e.line : null;
    var col = e && typeof e.col === 'number' ? e.col : null;
    var out = 'JS 压缩失败：terser 判定这段代码本身有语法错误，一个字节都没输出（这是代码的问题，不是压缩选项没配对）。\n'
      + '下一步：到下面标出的位置检查括号/引号/模板字符串/大括号是否闭合；再确认贴的是纯 JavaScript——TypeScript 的类型标注、interface 和 JSX 的 <div/> 混写本工具都不认，请交给构建工具（或试「代码格式化」的 TS 模式）。\n';
    if (line != null) {
      var arr = String(src || '').split(/\r?\n/);
      var text = arr[line - 1];
      var frag = text == null ? '' : (text.length > 120 ? text.slice(0, 120) + '…' : text);
      out += '出错位置：第 ' + line + ' 行'
        + (col != null ? '，第 ' + (col + 1) + ' 列（terser 内部是 0 起算的 ' + col + '，这里换算成 1 起算）' : '（terser 没给列号）')
        + '；该行内容：' + (frag === '' ? '(这一行是空的或不存在)' : JSON.stringify(frag)) + '\n';
    } else {
      out += '出错位置：terser 这次的报错对象里没有行号字段——如实说拿不到行列，别猜。下一步：把文件对半拆开各压一次，用二分定位坏段。\n';
    }
    return out + 'terser 原文（英文，仅供报障对照）：' + msg.slice(0, 300);
  }

  H.def('JS 压缩', '开发工具', 'terser 本机压缩/混淆，三档力度与注释控制，报字节增减', '✂', {
    title: 'JS 压缩（Terser 5.44 · 全本地，代码不出本机）',
    sample: JS_SAMPLE,
    // DOM 里 select 顺序：压缩力度 → 注释 → 输出语法；textarea.tool-in 是唯一文本域
    sampleSel: ['standard', 'some', '2020'],
    samples: [JS_SAMPLE],
    mount: function (el) {
      el.innerHTML = '<textarea class="tool-in" rows="12" spellcheck="false" aria-label="JavaScript 源码输入" '
        + 'placeholder="粘贴 JavaScript 源码（纯 JS，不认 TS/JSX），或读本地文件。全程本机计算：代码不出这台设备，也不走 CDN。首次点压缩会先载入本站自带的 terser（约 478 KB）。"></textarea>'
        + '<div class="tool-bar">'
        + '<label class="tool-lbl">本地文件（读进输入框，不上传） <input type="file" accept=".js,.mjs,.cjs,.json,text/javascript" class="tool-file" aria-label="选择 JS 文件"></label>'
        + '</div>'
        + '<div class="tool-bar">'
        + '<label class="tool-lbl">压缩力度 <select class="tool-sel" id="m3jLevel" aria-label="压缩力度">'
        + '<option value="conservative">保守（只删冗余空白级）</option>'
        + '<option value="standard" selected>标准（terser 默认 compress）</option>'
        + '<option value="aggressive">激进（多轮折叠，不开 unsafe）</option></select></label>'
        + '<label class="tool-lbl"><input class="tool-c1" type="checkbox" id="m3jMangle" checked> 混淆局部变量名（mangle）</label>'
        + '<label class="tool-lbl">注释 <select class="tool-sel" id="m3jCmt" aria-label="注释处理">'
        + '<option value="none" selected>全删</option>'
        + '<option value="some">只保留 license 注释</option>'
        + '<option value="all">原样保留全部</option></select></label>'
        + '<label class="tool-lbl">输出语法 <select class="tool-sel" id="m3jEcma" aria-label="输出语法等级">'
        + '<option value="2015">ES2015</option><option value="2018">ES2018</option>'
        + '<option value="2020" selected>ES2020</option></select></label>'
        + '</div>'
        + '<div class="tool-bar"><button class="primary tool-run">压缩</button>'
        + '<button class="tool-copy">复制结果</button><button class="tool-dl">下载 .min.js</button></div>'
        + '<pre class="tool-out" aria-label="压缩结果与统计"></pre>';

      var last = '';
      var srcName = '';
      wireFile(el, 'JS', function (text, name) {
        el.querySelector('.tool-in').value = text;
        srcName = name;
      });
      // 下载名跟着来源文件走；H.download 的 filename 是绑定时的闭包值，所以成功后按新名字重绑一次
      function bindDl() {
        H.download(el, safeBase(srcName, 'code') + '.min.js', function () {
          if (!last) throw ownErr('还没有可下载的产物：先点一次「压缩」。若上次输出为空，多半是输入只剩注释与空白（注释选「全删」就是空文件），那不算失败。');
          return last;
        });
      }
      bindDl();

      H.bind(el, function () {
        var raw = el.querySelector('.tool-in').value || '';
        var before = checkInput(raw, 'JS',
          '先粘贴要压缩的 JavaScript（或点「读本地文件」/右上「填入示例」）。空输入不处理：本工具不会替你凭空生成结果。');
        var level = el.querySelector('#m3jLevel').value;
        if (!LEVELS[level]) level = 'standard';
        var mangle = !!el.querySelector('#m3jMangle').checked;
        var cmt = el.querySelector('#m3jCmt').value;
        if (!CMTS[cmt]) cmt = 'none';
        var ecma = parseInt(el.querySelector('#m3jEcma').value, 10);
        if (!(ecma === 2015 || ecma === 2018 || ecma === 2020)) ecma = 2020;

        var loadTip = window.NexTerser ? null
          : '⏳ 正在载入本站自带的 terser（约 478 KB，来自门户静态目录、不是外站 CDN；首次稍慢，之后走浏览器缓存）…';
        var start = loadTip ? new Promise(function (res) { H.set(el, loadTip); res(); }) : Promise.resolve();
        return start.then(function () { return H.need(JS_VENDOR, 'NexTerser'); }).then(function (T) {
          if (!T || typeof T.minify !== 'function') {
            throw ownErr(JS_VENDOR + ' 形状异常：全局 NexTerser 上没有 minify 方法，vendor 包可能被换过。下一步：对照 vendor/LICENSES.md 登记的打包入口检查该文件，工具侧不做修补。');
          }
          var opts = { compress: LEVELS[level].opt, mangle: mangle, ecma: ecma, warnings: true };
          if (cmt !== 'none') opts.format = { comments: cmt };
          return T.minify(raw, opts).then(function (res) {
            // 某些形态把错误放进 resolve，兜底也要翻成中文再抛，绝不能让英文原文裸奔到结果区
            if (res && res.error) throw ownErr(terserFail(res.error, raw));
            var code = res && typeof res.code === 'string' ? res.code : null;
            if (code === null) {
              throw ownErr('terser 没有返回 code 字段：这份 vendor 打包与工具预期不符。下一步：换一段几行的小代码复测，仍复现就对照 LICENSES.md 里的打包条目检查 ' + JS_VENDOR + '。');
            }
            last = code;
            var after = byteLen(code);
            var lines = [localHeader(), sizeLine(before, after, 'terser'),
              '选项：' + LEVELS[level].label + ' · ' + (mangle ? '混淆局部变量名开' : '不混淆变量名')
              + ' · 注释' + CMTS[cmt] + ' · 输出语法 ES' + ecma];
            if (res && res.warnings && res.warnings.length) {
              lines.push('terser warnings：' + res.warnings.length + ' 条（这份打包版没有收录这些条目的中文定译，下面按库原文列出，仅报障用）：\n'
                + String(res.warnings.join('\n')).slice(0, 1000));
            } else {
              lines.push('terser warnings：0 条（实测这个 vendor 打包版基本不产出警告列表；上面按「没返回」如实报，不代表你的代码零问题）。');
            }
            if (after > 1048576) {
              lines.push('⚠ 体积提示：压缩后仍超过 1 MB。这么大的产物别塞单页：下一步拆分代码块、按需加载，或干脆回到构建工具管线。');
            }
            if (!code) {
              lines.push('（输出为空：输入里除了注释与空白没有可执行语句，「全删注释」的结果就是空文件。这是预期行为，不是失败；想留注释把注释选项改成「只保留 license」或「原样保留」。）');
            }
            lines.push('— 能力边界：三档都未开启 terser 的 unsafe 系开关，语义保持不变；mangle 只改局部作用域的变量名，'
              + '全局名与 window 挂接不动。terser 不做转译降级：选了 ES2015 输出也不会把 async/箭头函数翻译回 ES5，'
              + '那个请用构建工具的 target 配置。输出语法等级影响的是允许的产物形态与压缩假设。');
            if (code) lines.push('', '—— 以下为压缩后代码 ——', code);
            H.set(el, lines.join('\n'));
            bindDl();
          }, function (e) {
            if (isOwn(e)) throw e;
            if (/加载|load/i.test(String((e && e.message) || ''))) {
              throw ownErr('本地压缩引擎载入失败：' + String((e && e.message) || e).slice(0, 120)
                + '。下一步：刷新页面重试；本工具不走 CDN，离线断网时取不到本站静态文件也会这样报错。');
            }
            throw ownErr(terserFail(e, raw));
          });
        });
      });
      // bindCopy 的取值函数没有 try/catch（_core.js 现状），空结果返回 '' 让核心层 toast「还没有结果」
      H.bindCopy(el, function () { return last; });
    }
  });

  // ── 2. CSS 压缩（csso · 本地） ──────────────────────────────
  var CSS_VENDOR = 'vendor/nex-csso.js';
  // 重复选择器 + 冗余 shorthand + 长色值：restructure 开与关都能看出差异
  var CSS_SAMPLE = [
    '/* NexTools 示例：重复声明、四值全同、冗长颜色 */',
    '.card {',
    '  color: #ff0000;',
    '  margin: 10px 10px 10px 10px;',
    '  background-color: rgb(255, 255, 255);',
    '}',
    '.card { border-width: 0px; border-style: solid; border-color: #000000; }',
    '.card > .title { font-weight: bold; }',
    '@media screen and (min-width: 100px) { .card { padding: 0px } }'
  ].join('\n');

  // csso 万一抛错（这个 5.0.4 浏览器构建实测对语法错静默，属兜底分支）：带行列翻成中文
  function cssoFail(e) {
    var msg = String((e && e.message) || e);
    if (!msg || msg === '[object Object]') msg = '（csso 没给出可读的错误文本）';
    var line = e && e.line != null ? e.line : null;
    var col = e && e.column != null ? e.column : null;
    var out = 'CSS 压缩失败：csso 抛出了语法错误，没有产生输出（这是代码的问题，不是选项没配对）。\n'
      + '下一步：检查大括号/圆括号/引号是否成对闭合；SCSS/Less 的嵌套、变量与 & 拼接要先编译成普通 CSS——本工具只吃纯 CSS。\n';
    out += line != null
      ? '出错位置：第 ' + line + ' 行' + (col != null ? '，第 ' + col + ' 列（csso 的行列按 1 起算）' : '') + '。\n'
      : '出错位置：csso 没给出行列信息（这个构建拿不到，如实说拿不到）。下一步：对半拆分文件各压一次，二分定位坏段。\n';
    return out + 'csso 原文（英文，仅供报障对照）：' + msg.slice(0, 300);
  }
  // 兜底：若将来换的 csso 版本真回了 warnings 列表，已知条目给中文，未知条目如实标原文
  var CSO_WARN = [
    [/cannot resolve|unresolved/i, '自定义属性 var() 解析不到目标（引用的变量不存在或没定义），该处按原样保留'],
    [/unknown at-rule/i, 'csso 不认识这个 at-rule，整条按原样保留、不参与重排'],
    [/unknown property/i, 'csso 不认识这个属性名（拼错或太新），涉及它的合并优化会跳过'],
    [/doesn't merge|not merged|can't merge/i, '两条规则因存在级联风险没有被合并，产物保持分离']
  ];
  function cssWarnLine(list) {
    var i, j, out = [];
    for (i = 0; i < list.length && i < 20; i++) {
      var s = String(list[i]);
      var hit = null;
      for (j = 0; j < CSO_WARN.length; j++) if (CSO_WARN[j][0].test(s)) { hit = CSO_WARN[j][1]; break }
      out.push('· ' + (hit ? hit + '（原文：' + s.slice(0, 120) + '）' : 'csso 警告（未收录中文定译，按库原文列出，仅报障用）：' + s.slice(0, 120)));
    }
    return 'csso warnings：' + list.length + ' 条（最多展示 20 条）：\n' + out.join('\n');
  }

  H.def('CSS 压缩', '开发工具', 'csso 本机压缩，重排开关可控，报字节增减与风险', '❖', {
    title: 'CSS 压缩（CSso · 全本地，代码不出本机）',
    sample: CSS_SAMPLE,
    // DOM 里 select 只有一个：var() 内联建议；textarea.tool-in 是唯一文本域
    sampleSel: ['min'],
    samples: [CSS_SAMPLE],
    mount: function (el) {
      el.innerHTML = '<textarea class="tool-in" rows="12" spellcheck="false" aria-label="CSS 源码输入" '
        + 'placeholder="粘贴 CSS（纯 CSS，不认 SCSS/Less 嵌套语法），或读本地文件。全程本机计算：样式不出这台设备，也不走 CDN。首次点压缩会先载入本站自带的 csso（约 199 KB）。"></textarea>'
        + '<div class="tool-bar">'
        + '<label class="tool-lbl">本地文件（读进输入框，不上传） <input type="file" accept=".css,text/css" class="tool-file" aria-label="选择 CSS 文件"></label>'
        + '</div>'
        + '<div class="tool-bar">'
        + '<label class="tool-lbl"><input class="tool-c1" type="checkbox" id="m3cRe" checked> 规则重排合并（restructure，见下方风险说明）</label>'
        + '<label class="tool-lbl">var() 内联 <select class="tool-sel" id="m3cInline" aria-label="var() 内联建议">'
        + '<option value="min" selected>min（只在不增大时内联）</option>'
        + '<option value="none">none（保留 var() 引用不动）</option></select></label>'
        + '</div>'
        + '<div class="tool-bar"><button class="primary tool-run">压缩</button>'
        + '<button class="tool-copy">复制结果</button><button class="tool-dl">下载 .min.css</button></div>'
        + '<pre class="tool-out" aria-label="压缩结果与统计"></pre>';

      var last = '';
      var srcName = '';
      wireFile(el, 'CSS', function (text, name) {
        el.querySelector('.tool-in').value = text;
        srcName = name;
      });
      function bindDl() {
        H.download(el, safeBase(srcName, 'style') + '.min.css', function () {
          if (!last) throw ownErr('还没有可下载的产物：先点一次「压缩」。若上次输出为空，多半是输入里没有任何 csso 认得的规则（见那次报错的自查步骤）。');
          return last;
        });
      }
      bindDl();

      H.bind(el, function () {
        var raw = el.querySelector('.tool-in').value || '';
        var before = checkInput(raw, 'CSS',
          '先粘贴要压缩的 CSS（或点「读本地文件」/右上「填入示例」）。空输入不处理：本工具不会替你凭空生成结果。');
        var re = !!el.querySelector('#m3cRe').checked;
        var inlineVal = el.querySelector('#m3cInline').value === 'none' ? false : 'min';

        var loadTip = window.csso ? null
          : '⏳ 正在载入本站自带的 csso（约 199 KB，来自门户静态目录、不是外站 CDN；首次稍慢，之后走浏览器缓存）…';
        var start = loadTip ? new Promise(function (res) { H.set(el, loadTip); res(); }) : Promise.resolve();
        return start.then(function () { return H.need(CSS_VENDOR, 'csso'); }).then(function (C) {
          if (!C || typeof C.minify !== 'function') {
            throw ownErr(CSS_VENDOR + ' 形状异常：全局 csso 上没有 minify 方法，vendor 包可能被换过。下一步：对照 vendor/LICENSES.md 登记的来源（csso 上游 dist/csso.js）检查该文件，工具侧不做修补。');
          }
          var res = null;
          try { res = C.minify(raw, { restructure: re, inlineSuggestions: inlineVal, positions: true }); }
          catch (e) {
            if (isOwn(e)) throw e;
            if (/加载|load/i.test(String((e && e.message) || ''))) {
              throw ownErr('本地压缩引擎载入失败：' + String((e && e.message) || e).slice(0, 120)
                + '。下一步：刷新页面重试；本工具不走 CDN，离线断网时取不到本站静态文件也会这样报错。');
            }
            throw ownErr(cssoFail(e));
          }
          if (!res || typeof res.css !== 'string') {
            throw ownErr('csso 没有返回 css 字段：这份 vendor 包与工具预期不符。下一步：换一小段 .a{color:red} 复测，仍复现就对照 LICENSES.md 检查 ' + CSS_VENDOR + '。');
          }
          var code = res.css;
          var after = byteLen(code);
          if (!code.replace(/\s/g, '')) {
            last = '';
            // 整篇只有注释：这是正常压缩结果，不算非法输入
            if (!raw.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\s/g, '')) {
              H.set(el, localHeader() + '\n' + sizeLine(before, after, 'csso')
                + '\n（输出为空：输入里只有注释、没有任何规则，csso 把注释也丢了。这是预期行为，不是失败。下一步：想留住注释就换 prettier 排版或构建工具；想压真规则，把带 selector{property:value} 的内容贴进来再点。）');
              bindDl();
              return;
            }
            throw ownErr('CSS 压缩失败：csso 没从这段输入里认出任何可用规则（输出为空，没有可下载的产物）。\n'
              + '下一步：确认贴进来的是样式表——selector{property:value} 结构；带 HTML <style> 标签先把标签去掉；'
              + '纯文本、SCSS/Less 的嵌套与 $变量语法都会整篇认不出。\n'
              + '定位提示：这份 csso 浏览器构建（实测 5.0.4）对认不出的片段是静默丢弃的，不给出行列——拿不到就如实说拿不到。'
              + '先用一行 .a{color:red} 验证工具本身能跑，再对半拆分原文件定位坏段（语法错误也可能被整段丢掉：结果虽非空但少了规则，同样按这个思路自查）。');
          }
          last = code;
          var lines = [localHeader(), sizeLine(before, after, 'csso'),
            '选项：规则重排（restructure）' + (re ? '开' : '关') + ' · var() 内联 ' + (inlineVal === false ? 'none（保留引用）' : 'min（只在不增大时内联）')];
          if (res.warnings && res.warnings.length) lines.push(cssWarnLine(res.warnings));
          else lines.push('csso warnings：没有返回警告列表（实测这份 csso 5.0.4 浏览器构建根本不出 warnings——认不出的规则被静默丢弃，不报错也不点名；产物少了哪条规则要自己对照源码抽查）。');
          if (re) {
            lines.push('— restructure 的真实风险（不是 bug，必须知道再开）：它会把规则重排、合并、提升来换取更小体积。'
              + '如果你的页面依赖源码顺序——同优先级选择器后者覆盖前者、第三方组件按注入顺序接管样式、或故意用先后写覆盖——'
              + '压缩后顺序变了就可能变样。视觉回归时先关掉重排再压一次对比；csso 没有「保持原顺序只压体积」的开关，保守做法就是重排关。');
          }
          if (after > 1048576) {
            lines.push('⚠ 体积提示：压缩后仍超过 1 MB。这么大的样式表多半该按路由/组件拆分，而不是指望再压一轮。');
          }
          lines.push('— 自查建议：本工具不校验渲染结果，csso 也不保证语义等价。上线前把压缩产物挂到真实页面对比一遍关键样式；'
              + '重点抽查依赖顺序的覆盖规则与 @import/@charset 的位置。');
          lines.push('', '—— 以下为压缩后 CSS ——', code);
          H.set(el, lines.join('\n'));
          bindDl();
        });
      });
      // 同上：空结果返回 ''，由核心层 toast 提示，不在回调里抛错
      H.bindCopy(el, function () { return last; });
    }
  });
})();
