/* NexTools 门户 · ㉚ 高 star 开源补充：prettier（代码排版）与 svgo（SVG 瘦身）
 * 两个工具都走 vendor 懒加载：不点运行就不拉包，代码/SVG 全程不出本机。
 * 与内置「JSON 格式化」「SQL 格式化」的区别：那两个只处理数据，这里处理源码排版与矢量图体积。 */
(function () {
  var H = window.__nexH; if (!H) return;

  // ============ 公共小工具 ============
  // 数字框留空＝用默认值，填了就必须是范围内的整数：把「静默纠正」换成可读报错，
  // 否则用户以为行宽生效了，实际被改成别的值，排版结果对不上预期更难排查。
  function intVal(input, label, min, max, dft, nullable) {
    var s = (input && input.value != null ? String(input.value) : '').trim();
    if (s === '') return nullable ? null : dft;
    var n = Math.round(Number(s));
    if (!isFinite(n)) throw new Error(label + ' 需要整数，当前填的是「' + s + '」');
    if (n < min || n > max) throw new Error(label + ' 只能在 ' + min + '–' + max + ' 之间，当前 ' + n + '（超出这个范围的结果没有意义，prettier / svgo 也不保证不报错）');
    return n;
  }
  function val(el, sel) { var n = el.querySelector(sel); return n ? n : { value: '' } }
  function codeOf(el) { var n = el.querySelector('textarea.tool-in'); return n ? n.value : '' }
  // 体积变化一律给真数：变大就是变大，不用 Math.max(0,…) 抹平成 0%，那是骗人
  function sizeLine(before, after) {
    var d = before - after;
    if (!before) return '原 0 字节 → 输出 ' + after + ' 字节（输入是空的，比例无法计算）';
    var pct = (d / before * 100);
    var head = '原 ' + before + ' 字节 → 优化后 ' + after + ' 字节，';
    if (d > 0) return head + '省 ' + d + ' 字节（-' + pct.toFixed(1) + '%）';
    if (d === 0) return head + '没有变化（0 字节，输入基本已经是 svgo 认得到的最简写法）';
    return head + '反而变大 ' + (-d) + ' 字节（+' + (-pct).toFixed(1) + '%）';
  }

  // ============ 1. 代码格式化（prettier · 本地） ============
  // parser 名用 prettier 的官方 parser（css/less/scss/json/typescript/vue…），
  // plugins 是打包产物里的键名（postcss 插件负责 css/less/scss，ts 插件负责 typescript），两边不同名，别混用。
  var LANGS = [
    { v: 'js', parser: 'babel', plug: ['babel', 'estree'], label: 'JavaScript / JSX' },
    { v: 'ts', parser: 'typescript', plug: ['ts', 'estree'], label: 'TypeScript' },
    { v: 'json', parser: 'json', plug: ['babel', 'estree'], label: 'JSON' },
    { v: 'css', parser: 'css', plug: ['postcss'], label: 'CSS', noQuote: 1 },
    { v: 'less', parser: 'less', plug: ['postcss'], label: 'Less', noQuote: 1 },
    { v: 'scss', parser: 'scss', plug: ['postcss'], label: 'SCSS', noQuote: 1 },
    { v: 'html', parser: 'html', plug: ['html'], label: 'HTML' },
    { v: 'vue', parser: 'vue', plug: ['html', 'babel', 'estree'], label: 'Vue 单文件组件' },
    { v: 'angular', parser: 'angular', plug: ['html'], label: 'Angular 模板' },
    { v: 'md', parser: 'markdown', plug: ['markdown'], label: 'Markdown', noQuote: 1 },
    { v: 'yaml', parser: 'yaml', plug: ['yaml'], label: 'YAML', noQuote: 1 },
    { v: 'graphql', parser: 'graphql', plug: ['graphql'], label: 'GraphQL', noQuote: 1 }
  ];
  var PRETTIER_VENDOR = 'vendor/nex-prettier.js';
  var PRETTIER_NOTE = '\n— 这个工具只做排版：prettier 不执行你的代码，也不联网，内容全在本机处理。'
    + '\n— 报错会原样贴出 prettier 的解析错误，通常说明源码本身语法不对（括号或引号没闭合、语言选错），此时 prettier 一个字符都没改。'
    + '\n— 首次点击要先载入 ' + PRETTIER_VENDOR + '（约 2.3 MB），之后走浏览器缓存，再点就很快。';

  // 故意排乱的一段 JS：引号不统一、缩进乱、缺分号，点「填入示例」再点格式化能看到明显变化
  var PRETTIER_SAMPLE = [
    "const  users=[",
    "  {name:'张三',age:28,tags:['admin','dev']},",
    "{name:'李四',age:32, tags:[ ] },",
    "]",
    "function describe(u){return  u.name+'（'+u.age+'岁）'+(u.tags.length?'：'+u.tags.join('/'):'：无标签')}",
    "console.log( users.map(describe).filter(s=>s.indexOf('无')<0) )"
  ].join('\n');

  function prettierFail(e) {
    var msg = String((e && e.message) || e);
    if (/缺少|不匹配/.test(msg)) return msg; // 自己抛的依赖形状错误不再包一层
    var first = msg.split('\n')[0];
    if (/Couldn't resolve parser/i.test(msg)) {
      return '这个语言的解析器不在本地包里：当前 vendor 只带 JS / JSX / TS / JSON / CSS / Less / SCSS / HTML / Vue / Angular / Markdown / YAML / GraphQL。'
        + 'PHP、Java、Python、Go 之类需要额外插件，本工具不做（prettier 原文：' + first + '）';
    }
    if (/Syntax Error|Unexpected|Expected|Closing tag/i.test(msg)) {
      return 'prettier 解析失败，源码一个字符都没改（这是语法错误，不是排版问题）。按顺序排查：'
        + '① 语言有没有选对——.vue 要选「Vue 单文件组件」而不是「HTML」，JSX/TSX 选「JavaScript / JSX」；'
        + '② 括号、引号、标签是否都闭合；'
        + '③ 贴进来的是不是完整一份该语言的内容（GraphQL 查询、YAML 文档、CSS 片段别混着贴）。'
        + '\nprettier 原文（含出错行号）：\n' + msg;
    }
    return 'prettier 报错：' + msg + '\n（若是 Comment was not printed / Failed to locate plugin 这类内部错误，说明这段代码触发了 prettier 的已知缺陷，请把文件拆小或换语言再试）';
  }

  H.def('代码格式化', '开发工具', '12 种语言的本地排版，行宽缩进引号可控', '↹', {
    title: '代码格式化（Prettier 3 · 全本地）',
    sample: PRETTIER_SAMPLE,
    // 控件顺序：textarea.tool-in → 行宽 input.tool-num → 缩进 input.tool-num（单引号 checkbox 不在 samples 集合里）
    samples: [PRETTIER_SAMPLE, '80', '2'],
    sampleSel: ['js'],
    mount: function (el) {
      var opts = LANGS.map(function (L) {
        return '<option value="' + L.v + '">' + H.escHtml(L.label) + '</option>';
      }).join('');
      el.innerHTML = '<textarea class="tool-in" rows="12" spellcheck="false" aria-label="代码输入" '
        + 'placeholder="粘贴代码，然后选语言、点格式化。全程本地处理，不上传；首次点击会先载入约 2.3 MB 的 prettier。"></textarea>'
        + '<div class="tool-bar">'
        + '<label class="tool-lbl">语言 <select class="tool-sel" aria-label="语言">' + opts + '</select></label>'
        + '<label class="tool-lbl">行宽 <input class="tool-num" type="number" value="80" min="1" max="320" step="1" aria-label="行宽" style="width:80px"></label>'
        + '<label class="tool-lbl">缩进空格 <input class="tool-num" type="number" value="2" min="0" max="12" step="1" aria-label="缩进空格" style="width:80px"></label>'
        + '<label class="tool-lbl"><input class="tool-c1" type="checkbox"> 单引号</label>'
        + '</div>'
        + '<div class="tool-bar"><button class="primary tool-run">格式化</button><button class="tool-copy">复制结果</button></div>'
        + '<pre class="tool-out"></pre>';

      var last = '';
      H.bind(el, function () {
        var raw = codeOf(el);
        if (!raw.trim()) throw new Error('先粘贴要格式化的代码（或点右上「填入示例」）');
        var lang = null, sel = val(el, '.tool-sel');
        for (var i = 0; i < LANGS.length; i++) if (LANGS[i].v === sel.value) lang = LANGS[i];
        if (!lang) throw new Error('语言选项识别失败，请重新选择');
        var nums = el.querySelectorAll('.tool-num');
        var width = intVal(nums[0], '行宽', 1, 320, 80, false);
        var indent = intVal(nums[1], '缩进空格', 0, 12, 2, false);
        var single = !!val(el, '.tool-c1').checked;
        var loadTip = window.NexPrettier ? null
          : '⏳ 正在载入 prettier（约 2.3 MB，首次稍慢，之后走浏览器缓存）…';
        var start = loadTip ? new Promise(function (res) { H.set(el, loadTip); res() }) : Promise.resolve();
        return start.then(function () { return H.need(PRETTIER_VENDOR, 'NexPrettier') }).then(function (P) {
          if (!P || typeof P.format !== 'function' || !P.plugins) {
            throw new Error(PRETTIER_VENDOR + ' 加载形状异常：全局 NexPrettier 缺少 format 或 plugins，vendor 包可能被换过，请对照打包版本');
          }
          var plugins = [], missing = [];
          for (var k = 0; k < lang.plug.length; k++) {
            if (P.plugins[lang.plug[k]]) plugins.push(P.plugins[lang.plug[k]]);
            else missing.push(lang.plug[k]);
          }
          if (missing.length) throw new Error('vendor/nex-prettier.js 里缺少插件：' + missing.join('、') + '（vendor 与工具版本不匹配，请用打包时的产物）');
          return P.format(raw, {
            parser: lang.parser, plugins: plugins,
            printWidth: width, tabWidth: indent, singleQuote: single,
            endOfLine: 'lf'
          }).then(function (out) {
            last = String(out == null ? '' : out);
            var head = '— ' + lang.label + ' · parser=' + lang.parser + ' · 行宽 ' + width + ' · 缩进 ' + indent + ' 空格'
              + (indent === 0 ? '（0 = 顶格，prettier 不会改用 Tab）' : '')
              // 单引号只对 JS/TS/JSON/HTML 系有意义，CSS / Markdown / YAML / GraphQL 下不显示，免得看着像没生效
              + (lang.noQuote ? '' : ' · ' + (single ? '单引号' : '双引号')) + '\n';
            var body;
            if (!last.trim()) body = '(输出为空：这段内容里没有可排版的语句，prettier 原样返回空)';
            else if (last === raw) body = last + '\n\n（没有变化：输入已经符合 prettier 的这套排版规则）';
            else body = last;
            H.set(el, head + body + '\n' + PRETTIER_NOTE);
          }).catch(function (e) {
            // 解析失败时不改动 last：复制按钮继续给上一次的成功结果，不会把半截错误粘进编辑器
            var msg = prettierFail(e);
            if (msg === String((e && e.message) || e)) throw e; // 自己抛的配置类错误原样透传
            throw new Error(msg);
          });
        });
      });
      // 复制只给代码本体，不把选项行和说明一起粘进编辑器
      H.bindCopy(el, function () { return last });
    }
  });

  // ============ 2. SVG 优化（svgo · 本地） ============
  var SVGO_VENDOR = 'vendor/nex-svgo.js';
  var SVGO_NOTE = '\n— 能力边界（按这份 svgo 4 浏览版 preset-default 的实测行为）：'
    + '\n· 会合并路径、把 rect / circle 改写成 <path>、折叠没有意义的 <g>、删掉与默认值相同的属性（如 fill-opacity="1"、version、多余的 xmlns:xlink）、清掉注释与 <metadata>。'
    + '\n· id 会被改名或直接删除（实测 id="g1" 变成 id="a"，id="bg"、id="layer1" 整个消失），class 会被内联成 style 后丢弃。'
    + '\n· 如果你的 CSS 选择器、JS 查询或 SMIL / CSS 动画依赖这些 id 或 class，请先备份原文件再优化，否则优化后引用会全部失效。'
    + '\n· <title> 这类可见的无障碍文本默认不会被删，但上面那些清理动作不保证语义等价：svgo 不校验渲染结果，请自己把优化前后放进浏览器并排对比。'
    + '\n— 变大怎么办：变小是常态，「没有变化」说明输入已经压过；一旦变大就别用这份输出，直接用原文'
    + '（svgo 的改写里，把 <style> 规则内联到每个元素的 style 属性、折叠 <g> 时把组属性逐个下发给子元素，都会抬高体积；以你这版的实测结果为准）。'
    + '\n— 全本地：' + SVGO_VENDOR + ' 约 554 KB，首次载入后走浏览器缓存，SVG 不上传。';

  // 带注释 + 冗余属性 + id 的一段 SVG：实测 694 → 306 字节（-55.9%），点示例就能跑出体积差
  var SVGO_SAMPLE = [
    '<!-- NexTools 示例：典型的编辑器导出 SVG，带注释与冗余属性 -->',
    '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="64" height="64" viewBox="0 0 64 64" version="1.1">',
    '  <metadata id="meta">demo</metadata>',
    '  <defs>',
    '    <linearGradient id="g1">',
    '      <stop offset="0%" stop-color="#ffffff" stop-opacity="1"/>',
    '      <stop offset="100%" stop-color="#168cff"/>',
    '    </linearGradient>',
    '  </defs>',
    '  <g id="layer1" transform="translate(0,0)">',
    '    <rect id="bg" x="0.000" y="0" width="64.0000" height="64" fill="url(#g1)" fill-opacity="1" stroke="none"></rect>',
    '    <circle cx="32.000000" cy="32" r="12.500000" fill="#ff0000"></circle>',
    '  </g>',
    '</svg>'
  ].join('\n');

  function svgoFail(e) {
    var msg = String((e && e.message) || e).split('\n')[0];
    if (/Non-whitespace before first tag/i.test(msg)) {
      return 'svgo 解析不了这段内容：它要的是单个完整的 XML 文档（从 <svg> 开始，或 <?xml …?> 后跟 <svg>），'
        + '不是 HTML 片段、不是两段拼在一起、也不能有未闭合的标签。请把 <svg> … </svg> 整段贴进来。'
        + '（svgo 原文：' + msg + '）';
    }
    if (/Unknown builtin plugin/i.test(msg)) return 'svgo 插件配置错误：' + msg + '（本工具只用 preset-default，出现这条说明 vendor 包版本不对）';
    if (/Unexpected close tag|not well-formed|no element closed/i.test(msg)) {
      return 'XML 标签没有正确闭合或嵌套（svgo 只吃良构的 XML，浏览器能容错渲染出来的 SVG 它不一定认）。'
        + '常见于复制时漏了尾标签、<g>/<defs> 少闭合、或把两段 SVG 拼在一起。请贴一段完整、单一 <svg> 根的源码。'
        + '（svgo 原文：' + msg + '）';
    }
    return 'svgo 报错：' + msg;
  }

  H.def('SVG 优化', '设计工具', '删注释与冗余属性、合并路径并报体积增减', '⬢', {
    title: 'SVG 优化（SVGO 4 · 全本地）',
    sample: SVGO_SAMPLE,
    // 控件顺序：textarea.tool-in → 精度 input.tool-num（两个 checkbox 不在 samples 集合里，靠 DOM 默认值）
    samples: [SVGO_SAMPLE, '3'],
    mount: function (el) {
      el.innerHTML = '<textarea class="tool-in" rows="10" spellcheck="false" aria-label="SVG 源码" '
        + 'placeholder="粘贴完整 SVG 源码（从 <svg 开始）。全本地处理，不上传；首次点击会先载入约 554 KB 的 svgo。"></textarea>'
        + '<div class="tool-bar">'
        + '<label class="tool-lbl"><input class="tool-c1" type="checkbox" checked> 多趟优化</label>'
        + '<label class="tool-lbl">小数精度 <input class="tool-num" type="number" value="3" min="0" max="8" step="1" aria-label="小数精度" style="width:70px"></label>'
        + '<label class="tool-lbl"><input class="tool-c2" type="checkbox" checked> 移除注释</label>'
        + '<span>精度留空＝用 svgo 默认的 3 位</span>'
        + '</div>'
        + '<div class="tool-bar"><button class="primary tool-run">优化</button><button class="tool-copy">复制结果</button></div>'
        + '<pre class="tool-out"></pre>';

      var last = '';
      H.bind(el, function () {
        var raw = codeOf(el);
        if (!raw.trim()) throw new Error('先粘贴 SVG 源码（或点右上「填入示例」）');
        if (!/<svg[\s>]/i.test(raw)) throw new Error('这段内容里没有 <svg> 根元素：svgo 只处理 SVG 文档，贴 HTML 片段或纯路径数据都不行');
        var multi = !!val(el, '.tool-c1').checked;
        var keepComments = !val(el, '.tool-c2').checked;
        var nums = el.querySelectorAll('.tool-num');
        var fp = intVal(nums[0], '小数精度', 0, 8, 3, true);
        var before = H.bytes(raw).length;
        var loadTip = window.NexSvgo ? null
          : '⏳ 正在载入 svgo（约 554 KB，首次稍慢，之后走浏览器缓存）…';
        var start = loadTip ? new Promise(function (res) { H.set(el, loadTip); res() }) : Promise.resolve();
        return start.then(function () { return H.need(SVGO_VENDOR, 'NexSvgo') }).then(function (S) {
          if (!S || typeof S.optimize !== 'function') {
            throw new Error(SVGO_VENDOR + ' 没有导出 NexSvgo.optimize，vendor 包可能被换过，请对照打包版本');
          }
          // 浏览器产物没有导出 presets，只能按名字引用内置的 preset-default；
          // floatPrecision 走顶层选项（实测多趟 / 单趟都生效），不塞进具体插件的 overrides。
          var opts = {};
          if (multi) opts.multipass = true;
          if (fp != null) opts.floatPrecision = fp;
          if (keepComments) opts.plugins = [{ name: 'preset-default', params: { overrides: { removeComments: false } } }];
          var res;
          try { res = S.optimize(raw, opts) } catch (e) { throw new Error(svgoFail(e)) }
          if (!res || typeof res.data !== 'string') {
            throw new Error('svgo 没有返回结果' + (res && res.error ? '：' + String(res.error).split('\n')[0] : '（输出为空，多半是输入不含可优化的元素）'));
          }
          if (!res.data) throw new Error('svgo 输出为空：这段 SVG 里没有保留下来的可见元素（可能整片被判定为 hidden / 空壳），请检查原文件');
          last = res.data;
          var after = H.bytes(last).length;
          var out = last + '\n\n' + sizeLine(before, after);
          if (res.error) out += '\n（svgo 附带的警告：' + String(res.error).split('\n')[0] + '）';
          out += '\n— 选项：' + (multi ? '多趟优化开' : '单趟') + ' · 小数精度 ' + (fp == null ? '默认 3' : fp) + ' · ' + (keepComments ? '保留注释' : '移除注释');
          H.set(el, out + '\n' + SVGO_NOTE);
        });
      });
      // 只复制优化后的 SVG，体积报告与说明不跟着粘进文件
      H.bindCopy(el, function () { return last });
    }
  });
})();
