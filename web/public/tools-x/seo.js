/* NexTools 门户 · 分组「SEO 与营销 + 设计变量」（TOOLS.md ⑧⑭ 剩余项）
 * 全部本地计算：无网络请求、无外部依赖、不读剪贴板之外的任何用户数据。
 * 凡「估算 / 近似」一律在输出里写清依据与局限，不编造平台规则数字。 */
(function () {
  var H = window.__nexH;
  if (!H) return;

  function sel(el, i) { var a = el.querySelectorAll('.tool-sel'); if (!a.length) throw new Error('缺少选项'); return a[i || 0] }
  function nums(el) { return Array.prototype.slice.call(el.querySelectorAll('.tool-num')) }
  function ins(el, i) { var a = el.querySelectorAll('.tool-in'); return a[i || 0] }
  // 数字框：留空返回 null（表示用默认值），非数字或越界直接抛中文错误
  function numOpt(input, label, lo, hi) {
    var raw = (input.value || '').trim();
    if (!raw) return null;
    if (!/^-?\d+(\.\d+)?$/.test(raw)) throw new Error(label + '请填数字：' + raw);
    var v = Number(raw);
    if (lo != null && (v < lo || v > hi)) throw new Error(label + '需在 ' + lo + '–' + hi + ' 之间，当前 ' + raw);
    return v;
  }
  function req(input, label) {
    var v = (input.value || '').trim();
    if (!v) throw new Error('请填写' + label);
    return v;
  }
  function lines(s) {
    return String(s).replace(/\r\n?/g, '\n').split('\n').map(function (x) { return x.trim() }).filter(Boolean);
  }
  function padR(s, n) { s = String(s); while (s.length < n) s += ' '; return s }

  /* ---------- 公共：近似字符宽度模型（em 为单位） ---------- */
  var NARROW = 'iIljtfr.,;:\'"`!|()[]{}/\\-–—_<>?';
  var WIDE = 'mwMW@&%';
  function relWidth(ch) {
    var c = ch.codePointAt(0);
    if ((c >= 0x1100 && c <= 0x115f) || (c >= 0x2e80 && c <= 0xa4cf) || (c >= 0xac00 && c <= 0xd7a3)
      || (c >= 0xf900 && c <= 0xfaff) || (c >= 0xfe30 && c <= 0xfe6f) || (c >= 0xff00 && c <= 0xff60)
      || (c >= 0xffe0 && c <= 0xffe6) || (c >= 0x20000 && c <= 0x3fffd)) return 1.0;
    if (ch === ' ') return 0.28;
    if (NARROW.indexOf(ch) >= 0) return 0.34;
    if (WIDE.indexOf(ch) >= 0) return 0.90;
    if (/[A-Z]/.test(ch)) return 0.70;
    if (/[0-9]/.test(ch)) return 0.55;
    return 0.50;
  }
  function widthEm(s) {
    var t = 0;
    for (var i = 0; i < s.length; i++) t += relWidth(s[i]);
    return t;
  }

  H.def('UTM 链接构建器', '办公工具', '填来源/媒介/活动/词/内容拼跟踪链接，合并已有参数并查重', '⛳', {
    title: 'UTM 链接构建器',
    sample: 'https://example.com/pricing?src=cms',
    mount: function (el) {
      el.innerHTML = '<input class="tool-in" placeholder="落地页绝对地址，如 https://example.com/pricing?src=cms" aria-label="落地页地址">'
        + '<div class="tool-bar"><label class="tool-lbl">utm_source <input class="tool-num" value="newsletter" style="width:130px" aria-label="utm_source"></label>'
        + '<label class="tool-lbl">utm_medium <select class="tool-sel"><option selected>cpc</option><option>email</option><option>social</option><option>referral</option><option>display</option><option>organic</option><option>affiliate</option></select></label>'
        + '<label class="tool-lbl">utm_campaign <input class="tool-num" value="spring_sale" style="width:130px" aria-label="utm_campaign"></label>'
        + '<label class="tool-lbl">utm_term <input class="tool-num" placeholder="可选，付费词" style="width:120px" aria-label="utm_term"></label>'
        + '<label class="tool-lbl">utm_content <input class="tool-num" placeholder="可选，区分素材" style="width:120px" aria-label="utm_content"></label>'
        + '</div><div class="tool-bar"><label class="tool-lbl">链接里已有 utm_ <select class="tool-sel"><option value="override">覆盖成新值</option><option value="keep">保留原值不覆盖</option><option value="error">直接报错</option></select></label>'
        + '<label class="tool-lbl">站内链接自检 <select class="tool-sel"><option value="on">开启（落地页同域时提醒）</option><option value="off">关闭</option></select></label>'
        + '<label class="tool-lbl"><input type="checkbox" checked> 小写规范化</label>'
        + '<button class="primary tool-run">生成链接</button><button class="tool-copy">复制结果</button></div><pre class="tool-out"></pre>';
      var code = '';
      H.bind(el, function () {
        var raw = (ins(el, 0).value || '').trim();
        if (!raw) throw new Error('请先填落地页地址');
        var u;
        try { u = new URL(raw) } catch (e) { throw new Error('地址无法解析，必须是 http(s) 绝对地址：' + raw) }
        if (!/^https?:$/.test(u.protocol)) throw new Error('只支持 http/https，当前协议 ' + u.protocol);
        var sels = el.querySelectorAll('.tool-sel');
        var conflict = sels[1].value, sameSite = sels[2].value === 'on', lower = el.querySelector('input[type=checkbox]').checked;
        var boxes = nums(el);
        var order = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content'];
        var vals = [req(boxes[0], 'utm_source（必填）'), sel(el, 0).value, req(boxes[1], 'utm_campaign（必填）'),
        (boxes[2].value || '').trim(), (boxes[3].value || '').trim()];
        if (lower) vals = vals.map(function (v) { return v.toLowerCase() });
        var existing = [];
        u.searchParams.forEach(function (v, k) { existing.push([k, v]) });
        var dup = existing.filter(function (p) { return /^utm_/i.test(p[0]) }).map(function (p) { return p[0] });
        if (dup.length && conflict === 'error')
          throw new Error('链接已带 utm 参数：' + dup.join(', ') + '。请改用「覆盖」或「保留原值」');
        var kept = {}, out = [];
        existing.forEach(function (p) {
          if (/^utm_/i.test(p[0])) {
            if (conflict === 'keep') { kept[p[0].toLowerCase()] = 1; out.push(p) }
            return;
          }
          out.push(p);
        });
        order.forEach(function (k, i) {
          if (kept[k]) return;
          if (vals[i]) out.push([k, vals[i]]);
        });
        var q = out.map(function (p) { return enc(p[0]) + '=' + enc(p[1]) }).join('&');
        u.search = q;
        var final = u.toString();
        code = final;
        var report = ['最终链接（' + H.bytes(final).length + ' 字节 / ' + final.length + ' 字符）：', final, '',
          '参数明细：', out.map(function (p) { return '  ' + padR(p[0], 14) + (p[1] || '（空）') + (/^utm_/i.test(p[0]) ? '  ← utm' : '  ← 原有') }).join('\n'), '',
          '依据：Google 官方对 UTM 参数的说明里，utm_source / utm_medium / utm_campaign 是三个必须填写的推荐项，utm_term 与 utm_content 可选；本工具只做拼接与百分号编码，不校验取值是否合规。'];
        if (dup.length) report.push('提示：原链接自带 ' + dup.length + ' 个 utm 参数，按「' + (conflict === 'keep' ? '保留原值' : '覆盖') + '」处理。同一次投放别叠两套 utm，否则报表维度会互相顶掉。');
        if (sameSite) {
          try {
            var base = new URL((ins(el, 0).value || '').trim(), location.href);
            if (base.host && base.host === location.host) report.push('注意：这条地址与本站同域，utm 不该出现在站内链接上（见下方说明）。');
          } catch (e) { }
        }
        report.push('', '为什么站内链接不要带 utm：',
          '· utm 是给「外部来源」打的标签，站内跳转带它会让分析工具把内部流量重新归因给外部渠道，自反会话（self-referral）把真实路径切断。',
          '· 同一页面出现 ?utm_… 与干净地址两种 URL，等于多份可索引副本，容易和 canonical 设置打架。',
          '· 参数会污染落地页 PV、跳出率与转化路径，也会进历史记录与分享链接，越传越长。',
          '· 站内区分位置请用 hash、data-* 属性或独立路径，而不是 utm_content。', '',
          '局限：本工具不访问网络，无法验证落地页是否可访问、是否已被 noindex，也不代替 Google URL 构建工具的域名白名单检查。');
        H.set(el, report.join('\n'));
      });
      function enc(s) { return encodeURIComponent(s).replace(/%20/g, '+') }
      H.bindCopy(el, function () { return code });
    }
  });

  H.def('SERP 标题与摘要预览', '办公工具', '按近似像素宽度估算标题/摘要会不会被搜索结果截断并给改写', '▤', {
    title: 'SERP 标题与摘要预览（近似估算）',
    sample: 'NexTools 在线工具箱：图片压缩、PDF 合并、JSON 格式化等 60 多个工具免登录使用',
    mount: function (el) {
      el.innerHTML = '<input class="tool-in" placeholder="页面标题（<title> 或 H1 文案）" aria-label="标题">'
        + '<textarea class="tool-in" rows="4" placeholder="摘要 / meta description 文案" aria-label="摘要"></textarea>'
        + '<div class="tool-bar"><label class="tool-lbl">设备 <select class="tool-sel"><option value="desktop" selected>桌面</option><option value="mobile">移动</option></select></label>'
        + '<label class="tool-lbl">标题字号覆盖 <input class="tool-num" placeholder="px，默认按设备" style="width:110px"></label>'
        + '<label class="tool-lbl">标题宽度覆盖 <input class="tool-num" placeholder="px，默认按设备" style="width:110px"></label>'
        + '<label class="tool-lbl">摘要字号覆盖 <input class="tool-num" placeholder="px" style="width:90px"></label>'
        + '<label class="tool-lbl">摘要宽度覆盖 <input class="tool-num" placeholder="px" style="width:90px"></label>'
        + '</div><div class="tool-bar"><label class="tool-lbl">摘要行数 <select class="tool-sel"><option value="2" selected>2 行（桌面常见）</option><option value="3">3 行</option><option value="4">4 行（移动常见）</option></select></label>'
        + '<button class="primary tool-run">预览估算</button><button class="tool-copy">复制报告</button></div><pre class="tool-out"></pre>';
      var PRESET = { desktop: [20, 600, 14, 940], mobile: [16, 430, 14, 520] };
      var report = '';
      H.bind(el, function () {
        var title = (ins(el, 0).value || '').trim(), desc = (ins(el, 1).value || '').trim();
        if (!title && !desc) throw new Error('标题和摘要至少填一个');
        var dev = sel(el, 0).value, preset = PRESET[dev], nb = nums(el);
        var over = [0, 1, 2, 3].map(function (i) { return numOpt(nb[i], '覆盖值', 6, 4000) });
        var cfg = preset.map(function (v, i) { return over[i] == null ? v : over[i] });
        var rows = Number(sel(el, 1).value);
        var out = ['设备：' + (dev === 'desktop' ? '桌面' : '移动') + '　取值为：' + (over.some(function (x) { return x != null }) ? '含你的自定义覆盖' : '内置近似默认'), '',
          '┌ 搜索结果条目（文字示意，非像素级还原）',
          '│ ' + (title ? clip(title, cfg[1] / cfg[0], 1) : '（标题为空）'),
          '│ ' + (desc ? clip(desc, cfg[3] * rows / cfg[2], rows) : '（摘要为空）'),
          '└ 链接显示文本由搜索引擎自行决定，可能改写，本预览不模拟这一步', ''];
        out.push(evalLine('标题', title, cfg[0], cfg[1], 1));
        out.push(evalLine('摘要', desc, cfg[2], cfg[3] * rows, rows));
        out.push('', '估算依据与局限（重要）：',
          '· Google 从未公布标题/摘要的字符数或像素上限；截断是按渲染宽度发生的，本工具用「每字符相对宽（ASCII 0.28–0.90 em、中日韩与全角 1 em）× 字号」近似求和。',
          '· 默认像素 桌面 ' + PRESET.desktop[1] + '/' + PRESET.desktop[3] + '、移动 ' + PRESET.mobile[1] + '/' + PRESET.mobile[3] + ' 取自社区 SERP 预览观测（Moz、RYTE、Sistrix 一类研究），不是官方值，可在上方输入框改成你自己的量测结果。',
          '· 同一份文案在不同字体（Roboto / Arial / 系统中文黑体）、缩放、语言、结果版式（站点链接、FAQ、图片、富结果）下可用宽度不同。',
          '· 官方文档说明标题链接可能被 Google 用 H1、锚文本、DMOZ 等替代改写；摘要也可能从正文里自动挑句子，不保证用你写的 description。',
          '· 结论只用于「长度是否偏长」的粗筛。要精确判断，请在真实搜索结果里用开发者工具量测标题容器宽度。', '',
          '通用做法（与宽度无关，始终成立）：标题把核心词放前面、避免堆叠同义词；摘要一句话说清「是什么 + 给谁 + 差异点」，别写成关键词清单。');
        report = out.join('\n');
        H.set(el, report);
      });
      function evalLine(label, text, fs, budget, rows_) {
        if (!text) return label + '：未填写，跳过。';
        var em = widthEm(text), px = em * fs, cap = budget;
        var ok = px <= cap;
        var ratio = px / cap;
        var unit = /[\u3040-\u9fff\uff00-\uffef]/.test(text) ? '（含中日韩/全角字符，按 1 em 计）' : '';
        return [label + '：',
          '  字符数 ' + text.length + unit,
          '  估算宽度 ≈ ' + Math.round(px) + ' px（' + em.toFixed(2) + ' em × ' + fs + ' px），可用宽度按 ' + Math.round(cap) + ' px（约 ' + (cap / fs).toFixed(1) + ' em' + (rows_ > 1 ? '，' + rows_ + ' 行合计' : '') + '）',
          '  判定：' + (ok ? '大概率完整显示' : '可能截断，超出约 ' + Math.round(px - cap) + ' px（约为可用宽度的 ' + Math.round(ratio * 100 - 100) + '%）'),
          '  建议：' + (ok ? '长度尚可；如需更稳，可再压缩 10–20% 以留出字体差异余量。' : shortenAdvice(text, cap / fs, label))
        ].join('\n');
      }
      function shortenAdvice(text, emBudget, label) {
        var cut = takeToEm(text, emBudget - 1);
        var back = lastSpaceCut(cut);
        return '参考改写（按近似宽度截断，语义请自己复核）：「' + (back.length > 6 ? back : cut) + '…」。'
          + label + '被截的部分通常是句尾，请把关键信息前移而不是简单砍短。';
      }
      function takeToEm(text, budgetEm) {
        var t = 0, i;
        for (i = 0; i < text.length; i++) { t += relWidth(text[i]); if (t > budgetEm) break }
        return text.slice(0, i);
      }
      function lastSpaceCut(s) {
        var k = s.lastIndexOf(' ');
        return k > s.length * 0.5 ? s.slice(0, k) : s;
      }
      function clip(text, emBudget, rows_) {
        var shown = takeToEm(text, emBudget);
        shown = lastSpaceCut(shown);
        var parts = shown.split('\n');
        return parts.slice(0, rows_).join(' ') + (parts.length > rows_ ? ' …' : (shown.length < text.length ? ' …' : ''));
      }
      H.bindCopy(el, function () { return report });
    }
  });

  H.def('长尾词矩阵', '办公工具', '种子词 × 修饰模板批量组合，可去重、可限条数', '⧉', {
    title: '长尾词矩阵（种子词 × 修饰词模板）',
    sample: '在线图片压缩\nPDF 合并\nJSON 格式化',
    mount: function (el) {
      el.innerHTML = '<textarea class="tool-in" rows="6" placeholder="种子词，一行一个（重复的会自动去掉）" aria-label="种子词"></textarea>'
        + '<div class="tool-bar"><label class="tool-lbl">自定义修饰词 <input class="tool-num" placeholder="逗号分隔，如 免费,2026,手机版" style="width:220px" aria-label="自定义修饰词"></label>'
        + '<label class="tool-lbl">最大条数 <input class="tool-num" type="number" value="200" min="1" max="5000" style="width:80px"></label></div>'
        + '<div class="tool-bar"><label class="tool-lbl">模板组 <select class="tool-sel"><option value="all" selected>全部（疑问+购买+对比+场景）</option><option value="ask">只要疑问型</option><option value="buy">只要购买意图</option><option value="vs">只要对比型</option><option value="scene">只要场景后缀</option><option value="none">只用自定义修饰词</option></select></label>'
        + '<label class="tool-lbl">修饰词位置 <select class="tool-sel"><option value="both" selected>前后都试</option><option value="pre">只放前面</option><option value="post">只放后面</option></select></label>'
        + '<label class="tool-lbl">去重 <select class="tool-sel"><option value="norm" selected>忽略大小写与空格</option><option value="exact">严格区分</option><option value="off">不去重</option></select></label>'
        + '<label class="tool-lbl">输出 <select class="tool-sel"><option value="list">纯词表</option><option value="csv">CSV（词,种子词,模板）</option></select></label>'
        + '<button class="primary tool-run">生成矩阵</button><button class="tool-copy">复制词表</button></div><pre class="tool-out"></pre>';
      var GROUPS = {
        ask: ['怎么', '如何', '是什么', '有哪些', '为什么', '能不能', '可以吗', '教程', '步骤', '常见问题', '入口', '官网'],
        buy: ['多少钱', '价格', '报价', '费用', '优惠', '折扣', '推荐', '哪个好', '好用吗', '替代品', '下载', '模板', '多少钱一年'],
        vs: ['对比', '区别', '和', 'VS', '哪个更', '优缺点', '评测', '排名', '榜单'],
        scene: ['在线', '免费', '手机版', '电脑端', '企业版', '新手', '进阶', '批量', '高清', '无水印', '案例', '方案', '2026']
      };
      var result = '';
      H.bind(el, function () {
        var seeds = lines(ins(el, 0).value);
        if (!seeds.length) throw new Error('请至少填一个种子词（一行一个）');
        var maxN = numOpt(nums(el)[1], '最大条数', 1, 5000);
        if (maxN == null) maxN = 200;
        var customs = lines((nums(el)[0] || { value: '' }).value.split(/[,，、]/).join('\n'));
        var sels = el.querySelectorAll('.tool-sel');
        var group = sels[0].value, pos = sels[1].value, dedupe = sels[2].value, fmt = sels[3].value;
        var mods = [];
        if (group !== 'none') {
          var pick = group === 'all' ? ['ask', 'buy', 'vs', 'scene'] : [group];
          pick.forEach(function (g) { GROUPS[g].forEach(function (m) { mods.push([m, g]) }) });
        }
        customs.forEach(function (m) { mods.push([m, '自定义']) });
        if (!mods.length) throw new Error('模板组选了「只用自定义修饰词」却没填自定义修饰词');
        var seen = {}, rows = [], dropped = 0, seedDup = 0, sseen = {};
        seeds.forEach(function (s) {
          var key = dedupe === 'exact' ? s : s.toLowerCase().replace(/\s+/g, '');
          if (sseen[key]) { seedDup++; return }
          sseen[key] = 1;
          mods.forEach(function (pair) {
            var m = pair[0];
            var cands = pos === 'pre' ? [m + s] : (pos === 'post' ? [s + m] : [m + s, s + m]);
            cands.forEach(function (c) {
              var k = dedupe === 'off' ? '\u0000' + rows.length : (dedupe === 'exact' ? c : c.toLowerCase().replace(/\s+/g, ''));
              if (seen[k]) { dropped++; return }
              seen[k] = 1;
              rows.push([c, s, m, pair[1]]);
            });
          });
        });
        var total = rows.length, cut = total > maxN ? rows.slice(0, maxN) : rows;
        if (fmt === 'csv') {
          result = ['长尾词,种子词,修饰词,模板组'].concat(cut.map(function (r) {
            return r.map(function (x) { return /[",]/.test(x) ? '"' + x.replace(/"/g, '""') + '"' : x }).join(',')
          })).join('\n');
        } else {
          result = cut.map(function (r) { return r[0] }).join('\n');
        }
        H.set(el, [result, '',
          '统计：种子词 ' + seeds.length + ' 个（去重掉 ' + seedDup + '）× 修饰模板 ' + mods.length + ' 项 → 生成 ' + total + ' 条，'
          + (total > maxN ? '按上限截断到 ' + maxN + ' 条（剩余 ' + (total - maxN) + ' 条未输出，可调大上限或分组）。' : '未触发上限。')
          + (dropped ? '组合内重复 ' + dropped + ' 条已丢弃。' : ''), '',
          '这些词怎么来的、有什么用：',
          '· 纯模板拼装：把「种子词 × 修饰词」按字面拼接，用来铺开选题清单，不是从任何搜索日志里统计出来的。',
          '· 条数与真实需求无关：常见情况是绝大多数组合没人搜，少数词带来主要流量，别按条数判断价值。', '',
          '局限（重要）：',
          '· 本工具离线运行，不给搜索量、竞争度、CPC——这类数字只能来自 Google Keyword Planner、百度指数、平台创作者后台等真实数据源，离线猜出来的数都是假的。',
          '· 拼接会产生「能不能PDF合并」这类不通顺短语，需要人工清洗；中文建议加空格或按平台习惯改写。',
          '· 模板表是通用问法清单，不区分行业：垂直领域的专用后缀（型号、症状、法规名）要自己填到自定义修饰词里。',
          '· 上限是输出条数限制，不是抓取配额，导出的表可直接粘进表格工具继续筛选。'].join('\n'));
      });
      H.bindCopy(el, function () { return result });
    }
  });

  /* ---------- 颜色推导公共件 ---------- */
  function hex2rgb(h) {
    var s = String(h).trim().replace(/^#/, '');
    if (/^[0-9a-fA-F]{3}$/.test(s)) s = s.split('').map(function (c) { return c + c }).join('');
    if (!/^[0-9a-fA-F]{6}$/.test(s)) throw new Error('颜色需为 #RGB 或 #RRGGBB：' + h);
    return [parseInt(s.slice(0, 2), 16), parseInt(s.slice(2, 4), 16), parseInt(s.slice(4, 6), 16)];
  }
  function rgb2hex(c) {
    return '#' + c.map(function (v) { return Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0') }).join('');
  }
  function clamp255(v) { return Math.max(0, Math.min(255, v)) }
  function rgb2hsl(c) {
    var r = c[0] / 255, g = c[1] / 255, b = c[2] / 255;
    var mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn, h = 0;
    var l = (mx + mn) / 2;
    var s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
    if (d !== 0) {
      if (mx === r) h = ((g - b) / d) % 6;
      else if (mx === g) h = (b - r) / d + 2;
      else h = (r - g) / d + 4;
      h *= 60; if (h < 0) h += 360;
    }
    return [h, s, l];
  }
  function hsl2rgb(hsl) {
    var h = ((hsl[0] % 360) + 360) % 360, s = Math.max(0, Math.min(1, hsl[1])), l = Math.max(0, Math.min(1, hsl[2]));
    var c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs((h / 60) % 2 - 1)), m = l - c / 2, t;
    if (h < 60) t = [c, x, 0]; else if (h < 120) t = [x, c, 0]; else if (h < 180) t = [0, c, x];
    else if (h < 240) t = [0, x, c]; else if (h < 300) t = [x, 0, c]; else t = [c, 0, x];
    return [clamp255((t[0] + m) * 255), clamp255((t[1] + m) * 255), clamp255((t[2] + m) * 255)];
  }
  function mix(a, b, k) { return a.map(function (v, i) { return v + (b[i] - v) * k }) }
  function lum(c) {
    var f = function (v) { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4) };
    return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]);
  }
  function contrast(a, b) {
    var l1 = lum(a), l2 = lum(b), hi = Math.max(l1, l2), lo = Math.min(l1, l2);
    return (hi + 0.05) / (lo + 0.05);
  }
  function waive(r) { return r >= 7 ? 'AAA 正文可' : (r >= 4.5 ? 'AA 正文可' : (r >= 3 ? '仅大字号/图形达 AA(3:1)' : '不达标，正文别用')) }
  function px(v, u) { return (Math.round(v * 100) / 100) + (u || '') }

  H.def('深浅色主题变量生成', '设计工具', '一组基础色 → light/dark 两套 CSS 变量与切换片段', '◐', {
    title: '深浅色主题变量生成（light / dark CSS 自定义属性）',
    sample: '',
    // 三个取色器是 input[type=color].tool-color，不属填入集合（保持默认色）；可填控件只有 hex 覆盖与变量前缀
    samples: ['#2563eb', 'brand'],
    mount: function (el) {
      el.innerHTML = '<div class="tool-bar"><label class="tool-lbl">主色 <input type="color" class="tool-color" value="#168cff" aria-label="主色"></label>'
        + '<label class="tool-lbl">浅色底 <input type="color" class="tool-color" value="#f7fbff" aria-label="浅色底"></label>'
        + '<label class="tool-lbl">深色底 <input type="color" class="tool-color" value="#0d1729" aria-label="深色底"></label></div>'
        + '<div class="tool-bar"><label class="tool-lbl">主色 hex 覆盖 <input class="tool-num" placeholder="留空用取色器" style="width:130px"></label>'
        + '<label class="tool-lbl">变量前缀 <input class="tool-num" value="nt" style="width:90px" aria-label="变量前缀"></label>'
        + '<label class="tool-lbl">输出方式 <select class="tool-sel"><option value="media" selected>@media 跟随系统</option><option value="class">.dark 类手动切换</option><option value="both">两者都要</option></select></label>'
        + '<label class="tool-lbl">中性色 <select class="tool-sel"><option value="tinted" selected>掺主色色相</option><option value="pure">纯灰阶</option></select></label>'
        + '<label class="tool-lbl">深色主色 <select class="tool-sel"><option value="lift" selected>提亮并降饱和</option><option value="same">与浅底同一支</option></select></label>'
        + '<button class="primary tool-run">生成变量</button><button class="tool-copy">复制 CSS</button></div>'
        + '<pre class="tool-out"></pre>';
      var css = '';
      H.bind(el, function () {
        var cs = el.querySelectorAll('.tool-color'), nb = nums(el);
        var over = (nb[0].value || '').trim();
        var brand = hex2rgb(over || cs[0].value);
        var lightBg = hex2rgb(cs[1].value), darkBg = hex2rgb(cs[2].value);
        var prefix = (nb[1].value || '').trim().replace(/[^0-9a-zA-Z_-]/g, '');
        if (!prefix) throw new Error('变量前缀只能用字母、数字、连字符、下划线');
        var mode = sel(el, 0).value, tint = sel(el, 1).value === 'tinted', lift = sel(el, 2).value === 'lift';
        var hue = rgb2hsl(brand)[0];
        var gray = function (l, s) { return hsl2rgb([tint ? hue : 0, s, l]) };

        function theme(bgHex, dark) {
          var bgRgb = hex2rgb(bgHex), hsl = rgb2hsl(bgRgb);
          var surface = hsl2rgb([hsl[0], hsl[1], Math.min(0.97, Math.max(0.02, hsl[2] + (dark ? 0.07 : 0.05)))]);
          var elevated = dark ? hsl2rgb([hsl[0], hsl[1], Math.min(0.97, hsl[2] + 0.13)]) : hsl2rgb([hsl[0], hsl[1], Math.max(0, hsl[2] - 0.035)]);
          var text = dark ? gray(0.95, 0.06) : gray(0.15, 0.25);
          var muted = dark ? gray(0.72, 0.08) : gray(0.42, 0.18);
          var border = dark ? hsl2rgb([hsl[0], hsl[1] * 0.6, Math.min(0.95, hsl[2] + 0.20)]) : hsl2rgb([hsl[0], Math.min(1, hsl[1] + 0.1), Math.max(0, hsl[2] - 0.10)]);
          var bHsl = rgb2hsl(brand);
          var primary = (lift && dark) ? hsl2rgb([bHsl[0], Math.max(0.2, bHsl[1] * 0.72), Math.max(0.62, bHsl[2])]) : brand;
          var pHsl = rgb2hsl(primary);
          var hover = hsl2rgb([pHsl[0], pHsl[1], Math.max(0.05, Math.min(0.95, pHsl[2] + (dark ? 0.08 : -0.08)))]);
          var onPrimary = contrast(primary, [255, 255, 255]) >= contrast(primary, [17, 24, 39]) ? [255, 255, 255] : [17, 24, 39];
          var ring = hsl2rgb([pHsl[0], pHsl[1], dark ? 0.5 : 0.72]);
          return { bg: bgRgb, surface: surface, elevated: elevated, text: text, muted: muted, border: border, primary: primary, 'primary-hover': hover, 'on-primary': onPrimary, 'focus-ring': ring };
        }
        var L = theme(rgb2hex(lightBg), false), D = theme(rgb2hex(darkBg), true);
        var vars = ['bg', 'surface', 'elevated', 'text', 'muted', 'border', 'primary', 'primary-hover', 'on-primary', 'focus-ring'];
        function decls(P, ind) {
          return vars.map(function (k) { return ind + '--' + prefix + '-' + k + ': ' + rgb2hex(P[k]) + ';' }).join('\n');
        }
        var body = ['/* 浅色主题（默认）：由「浅色底 + 主色」机械推导，成品请人工再校 */',
          ':root {', '  color-scheme: light;', decls(L, '  '), '}', ''];
        if (mode !== 'class') {
          body.push('/* 跟随系统深色 */', '@media (prefers-color-scheme: dark) {', '  :root {', '    color-scheme: dark;', decls(D, '    '), '  }', '}', '');
        }
        if (mode !== 'media') {
          body.push('/* 手动切换：给 <html> 加 class="dark"；三态（浅/深/跟随系统）时用它配合 JS */', '.dark {', '  color-scheme: dark;', decls(D, '  '), '}', '');
        }
        body.push('/* 用法示例 */',
          'body { background: var(--' + prefix + '-bg); color: var(--' + prefix + '-text); }',
          '.card { background: var(--' + prefix + '-surface); border: 1px solid var(--' + prefix + '-border); }',
          '.btn { background: var(--' + prefix + '-primary); color: var(--' + prefix + '-on-primary); }',
          '.btn:hover { background: var(--' + prefix + '-primary-hover); }',
          '.btn:focus-visible { outline: 2px solid var(--' + prefix + '-focus-ring); outline-offset: 2px; }');
        css = body.join('\n');
        var checks = [['正文 / 浅底', contrast(L.text, L.bg)], ['次要文字 / 浅底', contrast(L.muted, L.bg)],
        ['按钮文字 / 主色', contrast(L['on-primary'], L.primary)],
        ['主色 / 浅底', contrast(L.primary, L.bg), '按钮底、图标等非文本元素按 3:1 判（WCAG 1.4.11）；正文别直接用它'],
        ['正文 / 深底', contrast(D.text, D.bg)], ['次要文字 / 深底', contrast(D.muted, D.bg)],
        ['主色 / 深底', contrast(D.primary, D.bg), '非文本元素按 3:1 判'],
        ['边框 / 浅底', contrast(L.border, L.bg), '边框本就该弱于正文，低于 3:1 是正常设计'],
        ['边框 / 深底', contrast(D.border, D.bg), '同上，只作可见度参考']];
        H.set(el, [css, '',
          '对比度自检（按 WCAG 相对亮度公式本地实算，不是估算）：',
          checks.map(function (c) { return '  ' + padR(c[0], 16) + px(c[1], ':1') + '　' + (c[2] || waive(c[1])) }).join('\n'), '',
          '推导规则：',
          '· surface / elevated = 底色明度 ±5% / +7% / +13%（深色）与 −3.5%（浅色），border = 底色明度挪 10%–20% 并保留主色色相。',
          '· text / muted = 同色相两端（掺主色时饱和 6–25%，选纯灰阶时为 0），避免 #000 与 #fff 的极端对比振动。',
          '· 深色主题的 primary 默认提到明度 ≥62%、饱和 ×0.72：同支高饱和主色直接放暗底会刺眼且掉可读性。',
          '· on-primary 在主色上取白或 #111827 中对比更高的一支。', '',
          '局限（重要）：',
          '· HSL 的 L 不等于感知亮度（不同色相同明度看上去差很多，严谨做法是 OKLCH 按感知均匀分档）；这里只用 HSL 是不引外部依赖的折中，成图必须人工校。',
          '· 只出颜色 token：间距、圆角、阴影、字号、层级、状态色（成功/警告/错误）得各自成套。',
          '· 深色下阴影几乎看不见，elevation 要靠 surface 层级差或 1px 边框表达；渐变、插图、图表色板通常需要另备一套。',
          '· color-scheme 只影响浏览器原生控件、表单默认色与滚动条，不会自动改你写的颜色。',
          '· 跟随系统方案不能让访客手动切；要三态就选「两者都要」并自己把选择存进 localStorage。',
          '· 首屏防闪烁：在 <head> 内联一小段脚本先决定 class，否则浅色与深色之间会闪一下。',
          '· 4.5:1（正文）与 3:1（大字号/图形）是 WCAG 公开阈值，是否适用你的场景请自行核对条款。'].join('\n'));
      });
      H.bindCopy(el, function () { return css });
    }
  });

  H.def('响应式断点与容器查询生成', '设计工具', '断点列表 → 移动优先 @media、@container 与 Tailwind 配置片段', '▥', {
    title: '响应式断点与容器查询生成',
    sample: '',
    // 控件顺序：自定义 px / 容器选择器 / 容器名（四个下拉不属填入集合，默认 Tailwind 档＋@media＋min-width）
    samples: ['480,900,1440', '.card', 'card'],
    mount: function (el) {
      el.innerHTML = '<div class="tool-bar"><label class="tool-lbl">断点 <select class="tool-sel"><option value="tw" selected>Tailwind 默认</option><option value="custom">自定义（下方填 px）</option><option value="common">常见三档 640/768/1024</option></select></label>'
        + '<label class="tool-lbl">自定义 px <input class="tool-num" placeholder="如 480,900,1400" style="width:180px" aria-label="自定义断点"></label>'
        + '<label class="tool-lbl">片段 <select class="tool-sel"><option value="mq" selected>@media 媒体查询</option><option value="cq">@container 容器查询</option><option value="both">两种都要</option><option value="tw">Tailwind screens 配置</option></select></label>'
        + '<label class="tool-lbl">方向 <select class="tool-sel"><option value="min" selected>min-width（移动优先）</option><option value="max">max-width（桌面优先）</option></select></label></div>'
        + '<div class="tool-bar"><label class="tool-lbl">容器选择器 <input class="tool-num" value=".card" style="width:110px" aria-label="容器选择器"></label>'
        + '<label class="tool-lbl">容器名 <input class="tool-num" value="card" style="width:110px" aria-label="容器名"></label>'
        + '<label class="tool-lbl">命名 <select class="tool-sel"><option value="size" selected>sm/md/lg/xl/2xl</option><option value="px">直接按 px 命名</option></select></label>'
        + '<button class="primary tool-run">生成片段</button><button class="tool-copy">复制 CSS</button></div><pre class="tool-out"></pre>';
      var TW = [[640, 'sm'], [768, 'md'], [1024, 'lg'], [1280, 'xl'], [1536, '2xl']];
      var COMMON = [[640, 'sm'], [768, 'md'], [1024, 'lg']];
      var code = '';
      H.bind(el, function () {
        var sels = el.querySelectorAll('.tool-sel'), nb = nums(el);
        var kind = sels[0].value, out = sels[1].value, dir = sels[2].value, naming = sels[3].value;
        var pts = kind === 'tw' ? TW.slice() : (kind === 'common' ? COMMON.slice() : []);
        if (kind === 'custom') {
          var raw = (nb[0].value || '').trim();
          if (!raw) throw new Error('选了自定义，请在「自定义 px」里填断点，如 480,900,1400');
          var arr = raw.split(/[,，;；\s]+/).filter(Boolean);
          pts = arr.map(function (v) {
            if (!/^\d+(\.\d+)?$/.test(v)) throw new Error('断点必须是 px 数值（不带单位也可以），当前是：' + v);
            var n = Number(v);
            if (n < 1 || n > 10000) throw new Error('断点范围 1–10000 px，当前 ' + v);
            return n;
          });
          pts = pts.filter(function (v, i) { return pts.indexOf(v) === i }).sort(function (a, b) { return a - b });
          pts = pts.map(function (n) { return [n, naming === 'px' ? n + 'px' : 'bp' + n] });
        }
        if (!pts.length) throw new Error('没有可用断点');
        var cname = (nb[2].value || '').trim().replace(/[^0-9a-zA-Z_-]/g, '') || 'card';
        var csel = (nb[1].value || '').trim() || '.card';
        var unit = dir === 'min' ? 'min-width' : 'max-width';
        var order = dir === 'min' ? pts.slice() : pts.slice().reverse();
        function clsName(p) {
          var n = String(p[1]).replace(/[^0-9a-zA-Z]/g, '');
          return /^[0-9]/.test(n) ? 'b' + n : (n || 'bp');
        }
        var L = [];
        function block(p, indent) {
          return [indent + '/* ' + p[1] + '：' + unit + ' ' + p[0] + 'px */',
          indent + '.' + clsName(p) + '-grid {',
          indent + '  grid-template-columns: repeat(2, minmax(0, 1fr));',
          indent + '}',
          indent + '.' + clsName(p) + '-stack {',
          indent + '  flex-direction: row;',
          indent + '}'].join('\n');
        }
        if (out === 'mq' || out === 'both') {
          L.push('/* ===== @media 断点（' + (dir === 'min' ? '移动优先 min-width，默认样式即手机样式' : '桌面优先 max-width，默认样式是大屏样式') + '）===== */',
            '/* ' + pts.length + ' 档：' + pts.map(function (p) { return p[1] + ' ' + p[0] + 'px' }).join('、') + ' */', '');
          order.forEach(function (p, i) {
            if (i) L.push('');
            L.push('@media (' + unit + ': ' + p[0] + 'px) {', block(p, '  '), '}');
          });
          if (dir === 'max') L.push('', '/* 桌面优先要按从大到小写，条件相同的后一条会覆盖前一条 */');
          L.push('', '/* 相邻档之间没有间隙吗：min-width: 640px 与上一条 max-width: 639.98px 才不重叠；混用两种方向最容易在整数宽度上打架 */');
        }
        if (out === 'cq' || out === 'both') {
          L.push('', '/* ===== @container 容器查询（按组件自己的宽度，而不是整个视口）===== */',
            csel + ' {',
            '  container-type: inline-size;',
            '  container-name: ' + cname + ';',
            '}', '');
          order.forEach(function (p, i) {
            if (i) L.push('');
            L.push('@container ' + cname + ' (' + unit + ': ' + p[0] + 'px) {', block(p, '  '), '}');
          });
          L.push('', '/* 容器查询单位：cqi/cqb = 容器尺寸 1%，cqw 同上；比 vw 更适合可复用卡片 */',
            csel + '__title {',
            '  font-size: clamp(15px, 4cqi, 22px);',
            '  padding-inline: 4cqi;',
            '}');
        }
        if (out === 'tw') {
          L.push('/* ===== Tailwind screens 配置（键值与上面断点一致）===== */',
            '/** @type {import(\'tailwindcss\').Config} */',
            'export default {',
            '  theme: {',
            '    screens: {',
            pts.map(function (p) { return "      '" + p[1] + "': '" + p[0] + 'px\'' }).join(',\n'),
            '    },',
            '  },',
            '};', '',
            '/* 用法示例：class="grid grid-cols-1 md:grid-cols-2" —— md: 前缀对应的就是上面 screens 里的 md 档 */',
            '/* 提示：本项目 web/tailwind.config.ts 属框架区（升级会覆盖），不要直接改它；自定义断点放自己的样式文件或用 CSS 变量 */');
        }
        code = L.join('\n');
        H.set(el, [code, '',
          '断点取值的出处：',
          '· 「Tailwind 默认」= Tailwind CSS 官方文档的 screens 默认值（sm 640 / md 768 / lg 1024 / xl 1280 / 2xl 1536，单位 px）。',
          '· 「常见三档」是社区习惯的粗分，不是任何标准；设备真实宽度是连续分布的（折叠屏、分屏、窗口拖拽），别指望某个 px 值刚好等于某类设备。',
          '· 没有「iPhone 宽度」这类标准： viewport 由用户窗口与缩放决定，写死设备宽度会漏掉窗口化的桌面浏览器。', '',
          '用法与局限：',
          '· 移动优先（min-width）里默认样式就是手机样式，媒体查询只做「更大时怎么变」；反过来写 max-width 时要把大档放前面。',
          '· 断点管视口，容器查询管组件所在容器宽度：卡片被放进侧栏时它比视口窄，@media 看不见这件事，@container 才能。',
          '· container-type: inline-size 会让容器成为格式化上下文，内部百分比与 auto 布局行为随之改变，老组件加上去要回归测一遍。',
          '· 容器查询需要现代浏览器（Chrome 105 / Safari 16 / Firefox 110 起支持， caniuse 为准）；@media 那套片段可以直接给不支持的环境用。',
          '· 生成的规则名与属性是占位示例，用来告诉你片段该长什么样，粘进项目前请替换成真实选择器。',
          '· 单位统一用 px（Tailwind 也是 px）；若你用 rem 基准断点，把数值除以 16 自己换算，媒体查询的 rem 尊重浏览器根字号设置。',
          '· 别堆太多档：每加一档，测试矩阵就乘以一份，通常 3–5 档够用。'].join('\n'));
      });
      H.bindCopy(el, function () { return code });
    }
  });

  H.def('网页可读性评分', '办公工具', '句长、词长、长句占比等指标 + 简化阅读难度分与改写建议', '✍', {
    title: '网页可读性评分（简化指标）',
    sample: '本工具集无需登录即可使用，所有处理都在你的浏览器本地完成，文件不会上传到服务器。我们把常见的图片压缩、PDF 合并、格式转换和编码加密需求做成了互相独立的小工具，你可以按需组合使用，也能把结果直接复制走，遇到不清楚的字段含义时请先看每个工具页面下方的局限说明再决定是否用于生产环境。',
    mount: function (el) {
      el.innerHTML = '<textarea class="tool-in" rows="9" placeholder="粘贴网页正文（纯文本，去掉标签与导航文案更准）" aria-label="正文"></textarea>'
        + '<div class="tool-bar"><label class="tool-lbl">语言 <select class="tool-sel"><option value="auto" selected>自动判断</option><option value="zh">按中文算</option><option value="en">按英文算</option></select></label>'
        + '<label class="tool-lbl">长句阈值 <input class="tool-num" type="number" value="41" min="10" max="200" style="width:80px"></label>'
        + '<label class="tool-lbl">目标读者 <select class="tool-sel"><option value="general" selected>普通访客</option><option value="tech">技术读者</option><option value="kids">低龄/入门</option></select></label>'
        + '<button class="primary tool-run">评分</button><button class="tool-copy">复制报告</button></div><pre class="tool-out"></pre>';
      var rep = '';
      function splitSent(s, lang) {
        var t = s.replace(/\s+/g, ' ');
        var parts = lang === 'en' ? t.split(/(?<=[.!?])\s+(?=[A-Z0-9"'])|[\r\n]+/) : t.split(/(?<=[。！？；?!;])|[\r\n]+/);
        return parts.map(function (x) { return x.trim() }).filter(function (x) { return /[^\s\p{P}]/u.test(x) });
      }
      function zhWords(s) {
        var han = s.match(/[\u4e00-\u9fff\u3400-\u4dbf]/g) || [];
        var latin = (s.match(/[A-Za-z]+/g) || []).length;
        var digits = (s.match(/\d+(?:[.,]\d+)?/g) || []).length;
        return { han: han.length, latin: latin, digits: digits, total: han.length + latin + digits };
      }
      function enWords(s) { return (s.match(/[A-Za-z][A-Za-z'’-]*|\d+(?:[.,]\d+)?/g) || []) }
      function syllableEN(w) {
        w = w.toLowerCase().replace(/[^a-z]/g, '');
        if (!w) return 0;
        if (w.length <= 3) return 1;
        w = w.replace(/(?:[^laeiouy]es|ed|[^laeiouy]e)$/, '').replace(/^y/, '');
        var m = w.match(/[aeiouy]{1,2}/g);
        return m ? m.length : 1;
      }
      H.bind(el, function () {
        var raw = (ins(el, 0).value || '').replace(/\r\n?/g, '\n');
        if (!raw.trim()) throw new Error('请先粘贴正文');
        var langSel = sel(el, 0).value;
        var hanCount = (raw.match(/[\u4e00-\u9fff]/g) || []).length;
        var latinCount = (raw.match(/[A-Za-z]/g) || []).length;
        var lang = langSel === 'auto' ? (hanCount >= latinCount * 0.3 ? 'zh' : 'en') : langSel;
        var longLimit = numOpt(nums(el)[0], '长句阈值', 10, 200);
        if (longLimit == null) longLimit = 41;
        var goal = el.querySelectorAll('.tool-sel')[1].value;
        var sents = splitSent(raw, lang);
        if (!sents.length) throw new Error('没切出句子，检查是否只有标点或空白');
        var stats = sents.map(function (s) { return lang === 'zh' ? zhWords(s).total : enWords(s).length });
        var lens = stats.slice().sort(function (a, b) { return a - b });
        var totalUnits = stats.reduce(function (a, b) { return a + b }, 0);
        var avg = totalUnits / sents.length;
        var median = lens.length % 2 ? lens[(lens.length - 1) / 2] : (lens[lens.length / 2 - 1] + lens[lens.length / 2]) / 2;
        var longN = stats.filter(function (n) { return n > longLimit }).length;
        var longPct = longN / sents.length * 100;
        var shortN = stats.filter(function (n) { return n <= (lang === 'zh' ? 15 : 10) }).length;
        var paras = raw.split(/\n{2,}/).map(function (p) { return p.trim() }).filter(Boolean);
        var avgPara = paras.length ? paras.reduce(function (a, p) { return a + (lang === 'zh' ? zhWords(p).total : enWords(p).length) }, 0) / paras.length : avg;
        var longestSent = sents[stats.indexOf(Math.max.apply(null, stats))] || '';
        var out = [];
        out.push('判定语言：' + (lang === 'zh' ? '中文（按汉字 + 英文单词 + 数字串计数）' : '英文（按空格与标点切词）') + (langSel === 'auto' ? '，自动判断' : '，你手动指定'));
        out.push('', '基础指标：',
          '  句子数        : ' + sents.length,
          '  总词/字数     : ' + totalUnits,
          '  平均句长      : ' + avg.toFixed(1) + (lang === 'zh' ? ' 字/句' : ' 词/句'),
          '  句长中位数    : ' + median + (lang === 'zh' ? ' 字' : ' 词') + '，最长句 ' + Math.max.apply(null, stats) + (lang === 'zh' ? ' 字' : ' 词') + '，最短句 ' + Math.min.apply(null, stats),
          '  超阈值(' + longLimit + ')长句 : ' + longN + ' 句（' + longPct.toFixed(1) + '%）',
          '  ≤' + (lang === 'zh' ? 15 : 10) + ' 短句 : ' + shortN + ' 句（' + (shortN / sents.length * 100).toFixed(1) + '%）',
          '  自然段        : ' + paras.length + ' 段，平均 ' + avgPara.toFixed(1) + (lang === 'zh' ? ' 字/段' : ' 词/段'),
          '  最长自然段    : ' + (paras.length ? Math.max.apply(null, paras.map(function (p) { return lang === 'zh' ? zhWords(p).total : enWords(p).length })) : 0));
        var other = [];
        if (lang === 'zh') {
          var z = zhWords(raw);
          other.push('  汉字 / 英文词 / 数字串 : ' + z.han + ' / ' + z.latin + ' / ' + z.digits);
          other.push('  英文与数字占比 : ' + ((z.latin + z.digits) / z.total * 100).toFixed(1) + '%（术语与数字太多会明显加难度）');
          other.push('  括注/括号出现 : ' + ((raw.match(/[（(〔［【]/g) || []).length) + ' 处（长括注会打断句子主干）');
          other.push('  「的」字密度 : ' + (((raw.match(/的/g) || []).length) / totalUnits * 100).toFixed(1) + '%（多层「…的…」定语是中文长句的头号成因）');
        } else {
          var ws = enWords(raw), syl = ws.reduce(function (a, w) { return a + syllableEN(w) }, 0);
          var perWord = ws.length ? syl / ws.length : 0;
          var flesch = 206.835 - 1.015 * (ws.length / sents.length) - 84.6 * perWord;
          other.push('  平均音节/词 : ' + perWord.toFixed(2) + '，多音节词占比 ' + (ws.filter(function (w) { return syllableEN(w) >= 3 }).length / ws.length * 100).toFixed(1) + '%');
          other.push('  Flesch Reading Ease ≈ ' + flesch.toFixed(1) + ' / 100（越高越易读，官方公式）');
          other.push('  被动语态线索（be + 过去分词）: ' + ((raw.match(/\b(is|are|was|were|been|being)\s+\w+ed\b/gi) || []).length) + ' 处');
        }
        out.push('', '语言特征：', other.join('\n'));
        var score = Math.max(0, Math.min(100, Math.round(100
          - Math.max(0, avg - (lang === 'zh' ? 25 : 15)) * (lang === 'zh' ? 2.2 : 3.0)
          - longPct * 0.45
          - Math.max(0, avgPara - (lang === 'zh' ? 120 : 80)) * 0.12
          - Math.max(0, ((lang === 'zh' ? (z_ratio(raw) * 100) : otherRatio(raw)) - 12)) * 0.8)));
        function z_ratio(s) { var z = zhWords(s); return z.total ? (z.latin + z.digits) / z.total : 0 }
        function otherRatio(s) { var ws = enWords(s); return ws.length ? ws.filter(function (w) { return syllableEN(w) >= 3 }).length / ws.length : 0 }
        var level = score >= 80 ? '容易' : (score >= 65 ? '尚可' : (score >= 45 ? '偏难' : '很难'));
        var target = goal === 'kids' ? 85 : (goal === 'tech' ? 60 : 72);
        out.push('', '简化可读性分：' + score + ' / 100　档次：' + level + '（目标读者「' + (goal === 'kids' ? '低龄/入门' : goal === 'tech' ? '技术读者' : '普通访客') + '」参考线 ' + target + '）');
        out.push('  算式（本工具自定，非任何官方指数）：100 − max(0, 平均句长−' + (lang === 'zh' ? 25 : 15) + ')×' + (lang === 'zh' ? 2.2 : 3)
          + ' − 长句占比%×0.45 − max(0, 平均段长−' + (lang === 'zh' ? 120 : 80) + ')×0.12 − max(0, 外来词占比−12%)×0.8，结果截到 0–100。');
        out.push('  为什么这么设计：长句与长段是网页阅读里最先崩的两项，句长用线性惩罚、占比用百分比惩罚，权重是拍定的经验值，只用于同一次粘贴前后的对比，不能跨工具横向比分数。');
        if (longestSent) {
          var ls = longestSent.length > 160 ? longestSent.slice(0, 160) + '…' : longestSent;
          out.push('', '最长一句（' + Math.max.apply(null, stats) + (lang === 'zh' ? ' 字' : ' 词') + '，建议拆成 2–3 句）：', '  ' + ls);
        }
        out.push('', '改写建议（按影响大小排）：',
          '· 一句只说一件事：把超 ' + longLimit + ' 的 ' + longN + ' 句先拆掉，通常在「，」「、」处切，或把因果/条件从句拎成独立句。',
          '· 一段 2–4 句：屏幕上每段超过 5–6 行就没人读，用列表替掉「第一…第二…第三…」的排比。',
          '· 中文少用连环「的」：「用于配置用户的权限的规则的界面」→「权限规则配置页」。',
          '· 主动语态 + 具体动词，删掉「进行」「实现」「相关」「的基础上」这类空转词。',
          '· 术语第一次出现给一句白话解释；数字、单位、版本号单独成行，别埋在句子里。',
          '· 小屏上每行 30–40 个汉字 / 60–75 个拉丁字符最省力，这靠版式（max-width、行高、字号）而不是靠改文字。', '',
          '局限（重要）：',
          '· 这只是「长度指标」，不判断句法嵌套、逻辑连贯、事实准确性，也不认识表格、代码块、图片说明。',
          '· 句子切分靠标点：正文少了句号、或用「；」当换行的富文本，句数与平均句长都会失真；先清掉导航、页脚、cookie 提示再算。',
          '· 中文分词按「汉字逐个 + 英文词」近似，不是真分词，词长类指标尤其粗糙。',
          '· 英文音节按拼写启发式估算，Flesch 分数因此也是近似；官方公式针对英语母语读者，套中文语境只能当参考。',
          '· 分数高低不等于 SEO 表现，也不等于转化率；可读性是「让访客不跑」的必要条件之一，不是排名因子。',
          '· 无障碍上更稳的做法是提供简化版正文（WCAG 有「阅读水平」相关条款但没规定分数）。');
        rep = out.join('\n');
        H.set(el, rep);
      });
      H.bindCopy(el, function () { return rep });
    }
  });

  H.def('营销文案 A/B 变体生成', '办公工具', '按句式模板批量拼标题/卖点句/CTA 变体并去重（非 AI）', 'Ⓐ', {
    title: '营销文案 A/B 变体生成（模板拼装，不调用 AI）',
    sample: 'NexTools 在线工具箱',
    mount: function (el) {
      el.innerHTML = '<input class="tool-in" placeholder="产品或主题名，如：在线图片压缩" aria-label="产品名">'
        + '<textarea class="tool-in" rows="4" placeholder="卖点，一行一个（最多取 6 条参与拼装）" aria-label="卖点列表">免登录，打开就能用\n文件不上传，全程本地处理\n支持批量，一次处理几十张</textarea>'
        + '<div class="tool-bar"><label class="tool-lbl">用途 <select class="tool-sel"><option value="title" selected>标题 / 广告语</option><option value="body">副标题 / 段落首句</option><option value="cta">按钮与行动号召</option><option value="all">三类都要</option></select></label>'
        + '<label class="tool-lbl">人群 <input class="tool-num" value="设计师" style="width:110px" aria-label="目标人群"></label>'
        + '<label class="tool-lbl">变体上限 <input class="tool-num" type="number" value="24" min="1" max="500" style="width:80px"></label></div>'
        + '<div class="tool-bar"><label class="tool-lbl">句式 <select class="tool-sel"><option value="mix" selected>混合（利益/痛点/数字/时限/提问）</option><option value="benefit">只要利益直给</option><option value="pain">只要痛点提问</option><option value="num">只要数字清单</option><option value="urgency">只要时限稀缺</option></select></label>'
        + '<label class="tool-lbl">去重 <select class="tool-sel"><option value="norm" selected>忽略大小写与空白</option><option value="off">不去重</option></select></label>'
        + '<label class="tool-lbl"><input type="checkbox" checked> 标注所用句式，便于分组对照</label>'
        + '<button class="primary tool-run">生成变体</button><button class="tool-copy">复制变体</button></div><pre class="tool-out"></pre>';
      var T = {
        benefit: ['{p}：{s}', '{s}，就用{p}', '{aud}都在用的{p}', '{p}，{s}', '把{aud}的活儿交给{p}'],
        pain: ['还在为「{s}」发愁？{p}已经解决', '{aud}最常卡在{f1}，{p}怎么绕开', '为什么{f1}这么麻烦？{p}只要一步', '{aud}的{f1}问题，{p}给个答案'],
        num: ['{n} 个理由：{p}适合{aud}', '{p}：{s}，还免登录', '{f1}、{f2}、{f3}，{p}一次搞定', '选{p}的{n}条理由，第 1 条是{s}'],
        urgency: ['今天把{f1}做完：{p}免注册即用', '不用等审核，{p}现在就能{f1}', '{aud}别再把{f1}拖到明天，{p}上手 30 秒', '限时整理：{p}的{f1}用法'],
        cta: ['免费试用{p}', '立即打开{p}', '{f1}，现在就开始', '把{p}加进你的工作流', '{aud}马上试一下']
      };
      var OUT = {
        benefit: '利益直给', pain: '痛点提问', num: '数字清单', urgency: '时限稀缺', cta: '行动号召'
      };
      var result = '';
      H.bind(el, function () {
        var p = (ins(el, 0).value || '').trim();
        if (!p) throw new Error('请填写产品或主题名');
        var pts = lines(ins(el, 1).value).slice(0, 6);
        if (!pts.length) throw new Error('请至少填一条卖点（一行一个）');
        var sels = el.querySelectorAll('.tool-sel');
        var scope = sels[0].value, style = sels[1].value, dedupe = sels[2].value;
        var aud = (nums(el)[0].value || '').trim();
        if (!aud) throw new Error('请填写目标人群，否则文案会空泛');
        var cap = numOpt(nums(el)[1], '变体上限', 1, 500);
        if (cap == null) cap = 24;
        var tagged = el.querySelector('input[type=checkbox]').checked;
        var keys = scope === 'all' ? ['benefit', 'pain', 'num', 'urgency', 'cta'] : scope === 'cta' ? ['cta'] : (style === 'mix' ? ['benefit', 'pain', 'num', 'urgency'] : [style]);
        if (scope === 'body') keys = ['benefit', 'pain', 'num'];
        var pool = [];
        keys.forEach(function (k) { T[k].forEach(function (tpl) { pool.push([tpl, k]) }) });
        var seen = {}, rows = [], dup = 0;
        pool.forEach(function (pair) {
          var tpl = pair[0], k = pair[1];
          pts.forEach(function (one_, idx) {
            var txt = tpl
              .replace(/\{p\}/g, p).replace(/\{aud\}/g, aud)
              .replace(/\{s\}/g, one_)
              .replace(/\{n\}/g, String(pts.length))
              .replace(/\{f1\}/g, pts[0]).replace(/\{f2\}/g, pts[1] || pts[0]).replace(/\{f3\}/g, pts[2] || pts[1] || pts[0]);
            if (/\{[a-z0-9]+\}/i.test(txt)) return;
            var key = dedupe === 'off' ? '\u0000' + rows.length : txt.toLowerCase().replace(/\s+/g, '');
            if (seen[key]) { dup++; return }
            seen[key] = 1;
            rows.push([txt, OUT[k], idx + 1]);
          });
        });
        if (!rows.length) throw new Error('模板没拼出内容，请检查卖点是否为空');
        var cut = rows.slice(0, cap);
        result = cut.map(function (r, i) { return (i + 1) + '. ' + r[0] + (tagged ? '　[句式：' + r[1] + ']' : '') }).join('\n');
        H.set(el, [result, '',
          '共拼出 ' + rows.length + ' 条不重复变体（丢弃重复 ' + dup + ' 条），输出前 ' + cut.length + ' 条；'
          + (rows.length > cap ? '剩余 ' + (rows.length - cap) + ' 条可调大上限再取。' : ''),
          '', 'A/B 怎么分组：',
          '· 一次只测一个变量（标题、副标题、按钮文字分开），同时改多处就分不清是谁带来的差异。',
          '· 变体按句式标注分组，同一句式取 2 条最顺手的即可，别把 20 条全上（样本被切碎，多久都跑不出结果）。',
          '· 判定要看样本量与转化基线，别用「今天点击多了一点」下结论；小流量站更适合先做大改动（换主视觉、换价值主张）。', '',
          '这是模板拼装，不是 AI：',
          '· 上面每一条都是把 {产品}{人群}{卖点} 填进固定句式得到的字符串，工具不理解语义、不知道你的行业、也判断不了哪条更打动人。',
          '· 因此必然出现不通顺或夸大（例如「今天把免登录做完」这类搭配），必须人工筛掉与改写，别直接投放。',
          '· 本工具离线运行，不联网、不调用任何模型，也不保存你填的产品与卖点。',
          '· 合规自己把关：「最」「第一」「限时」等表述受广告法与平台规则约束，离线工具无法替你判断。'].join('\n'));
      });
      H.bindCopy(el, function () { return result });
    }
  });

  H.def('sitemap 行生成器', '办公工具', 'URL 列表 → <url> 片段或完整 sitemap.xml，带绝对地址与上限校验', '⛃', {
    title: 'sitemap 行生成器',
    sample: 'https://example.com/\nhttps://example.com/tools/json\nhttps://example.com/tools/pdf',
    mount: function (el) {
      el.innerHTML = '<textarea class="tool-in" rows="8" placeholder="一行一个 URL，必须是以 http:// 或 https:// 开头的绝对地址" aria-label="URL 列表"></textarea>'
        + '<div class="tool-bar"><label class="tool-lbl">输出 <select class="tool-sel"><option value="urls" selected>仅 &lt;url&gt; 片段</option><option value="full">完整 sitemap.xml</option><option value="index">sitemapindex 条目</option></select></label>'
        + '<label class="tool-lbl">changefreq <select class="tool-sel"><option value="">不输出</option><option>daily</option><option selected>weekly</option><option>monthly</option><option>yearly</option><option>never</option><option>hourly</option><option>always</option></select></label>'
        + '<label class="tool-lbl">priority <select class="tool-sel"><option value="on" selected>输出 priority</option><option value="off">不输出</option></select></label>'
        + '</div><div class="tool-bar"><label class="tool-lbl">priority <input class="tool-num" type="number" value="0.8" min="0" max="1" step="0.1" style="width:80px"></label>'
        + '<label class="tool-lbl">lastmod <input class="tool-num" placeholder="留空不输出，如 2026-10-17" style="width:170px"></label>'
        + '<button class="primary tool-run">生成</button><button class="tool-copy">复制 XML</button><button class="tool-dl">下载 sitemap.xml</button></div><pre class="tool-out"></pre>';
      var NS = 'http://www.sitemaps.org/schemas/sitemap/0.9';
      var xml = '';
      H.bind(el, function () {
        var raw = (ins(el, 0).value || '').replace(/\r\n?/g, '\n');
        if (!raw.trim()) throw new Error('请粘贴至少一个 URL');
        var sels = el.querySelectorAll('.tool-sel');
        var mode = sels[0].value, freq = sels[1].value, usePri = sels[2].value === 'on';
        var nb = nums(el);
        var pri = numOpt(nb[0], 'priority', 0, 1);
        if (pri == null) pri = 0.8;
        var lastmod = (nb[1].value || '').trim();
        if (lastmod) {
          if (!/^\d{4}-\d{2}-\d{2}(T[\d:.+Z-]+)?$/.test(lastmod)) throw new Error('lastmod 要用 W3C 日期，如 2026-10-17 或 2026-10-17T08:30:00+08:00，当前：' + lastmod);
          if (isNaN(Date.parse(lastmod))) throw new Error('lastmod 不是有效日期：' + lastmod);
        }
        var input = lines(raw);
        var ok = [], bad = [], seen = {}, dup = 0, host = {};
        input.forEach(function (u0) {
          var u = u0.replace(/^["'<]|["'>]$/g, '');
          if (!/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(u)) { bad.push([u0, '不是绝对地址（缺 http:// 或 https://）']); return }
          var parsed;
          try { parsed = new URL(u) } catch (e) { bad.push([u0, 'URL 无法解析：' + e.message]); return }
          if (!/^https?:$/.test(parsed.protocol)) { bad.push([u0, '协议只能是 http/https，当前 ' + parsed.protocol]); return }
          if (/\s/.test(u)) { bad.push([u0, '含空白字符，URL 里不能有空格（需要就百分号编码）']); return }
          host[parsed.host] = (host[parsed.host] || 0) + 1;
          var key = parsed.origin + parsed.pathname.replace(/\/$/, '') + parsed.search;
          if (seen[key]) { dup++; return }
          seen[key] = 1;
          ok.push(parsed.toString());
        });
        if (!ok.length) throw new Error('没有一条 URL 通过校验：\n' + bad.slice(0, 8).map(function (b) { return '  ' + b[0] + ' → ' + b[1] }).join('\n'));
        var hosts = Object.keys(host);
        var body = ok.map(function (u) {
          var l = ['  <url>', '    <loc>' + H.escHtml(u) + '</loc>'];
          if (lastmod) l.push('    <lastmod>' + H.escHtml(lastmod) + '</lastmod>');
          if (freq) l.push('    <changefreq>' + freq + '</changefreq>');
          if (usePri) l.push('    <priority>' + pri.toFixed(1) + '</priority>');
          l.push('  </url>');
          return l.join('\n');
        }).join('\n');
        var full = '';
        if (mode === 'urls') full = body;
        else if (mode === 'index') {
          full = '<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="' + NS + '">\n'
            + ok.map(function (u) {
              return ['  <sitemap>', '    <loc>' + H.escHtml(u) + '</loc>', lastmod ? '    <lastmod>' + H.escHtml(lastmod) + '</lastmod>' : null].filter(Boolean).join('\n');
            }).join('\n') + '\n</sitemapindex>';
        } else {
          full = '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="' + NS + '">\n' + body + '\n</urlset>';
        }
        xml = full;
        var size = H.bytes(full).length;
        var LIMIT_N = 50000, LIMIT_B = 50 * 1024 * 1024;
        var rep = [full, '',
          '校验：输入 ' + input.length + ' 行 → 有效 ' + ok.length + ' 条，忽略同页重复 ' + dup + ' 条，拒绝 ' + bad.length + ' 条。',
          bad.length ? bad.slice(0, 15).map(function (b) { return '  ✗ ' + b[0] + '　→ ' + b[1] }).join('\n') + (bad.length > 15 ? '\n  …共 ' + bad.length + ' 条未列出' : '') : '  ✓ 全部通过（绝对地址、无空格、协议合法）',
          '', '站点地图约束（sitemaps.org 协议与 Google 站点地图文档公开的限制）：',
          '  · 单个 sitemap 最多 ' + LIMIT_N.toLocaleString() + ' 条 URL：当前 ' + ok.length + ' 条，' + (ok.length > LIMIT_N ? '✗ 超限，必须拆成多个子 sitemap 并用 sitemapindex 汇总（上面选 sitemapindex 条目可生成索引体）。' : '✓ 未超。'),
          '  · 未压缩大小不超过 ' + (LIMIT_B / 1024 / 1024) + ' MB：当前 ' + (size / 1024).toFixed(1) + ' KB，' + (size > LIMIT_B ? '✗ 超限，请拆分并启用 gzip。' : '✓ 未超。'),
          '  · 涉及域名：' + hosts.join('、') + (hosts.length > 1 ? '　✗ 出现多个 host——一份 sitemap 只能声明与自身同域的 URL，跨域要走 sitemapindex 嵌套或改域名归属。' : '　✓ 单一 host。'),
          '  · sitemap 文件本身必须 UTF-8 编码、放在本站可访问路径，并在 robots.txt 用 Sitemap: 行声明或到控制台提交。',
          '  · <loc> 需要百分号编码保留字面字符；含 & 的地址在 XML 里必须写成 &amp;（本工具已做 XML 转义）。', '',
          '关于 changefreq / priority：',
          '· Google 的站点地图帮助文档把这两个属性描述为提示值，其抓取调度基本不参考 changefreq 与 priority（请以官方文档当前表述为准）。写与不写都不等于收录保证，别指望把 priority 调到 1.0 就能提权。',
          '· 真正影响抓取的是 lastmod 是否准确：给假日期会让引擎降低对你整份文件的信任，拿不准就留空。', '',
          '局限：本工具不联网，无法验证 URL 是否 200、是否被 noindex、是否与 canonical 冲突，也不检查重复内容；提交前请先爬一遍。'].join('\n');
        H.set(el, rep);
      });
      H.bindCopy(el, function () { return xml });
      H.download(el, 'sitemap.xml', function () {
        if (!xml) throw new Error('先生成再下载');
        return xml;
      });
    }
  });
})();

