/* NexTools 门户 · 分组 small9（Wave 4）
 * 补 TOOLS.md 里两行还没落地的项，全部零依赖、零外链：
 *   ⑫「色轮取色」   —— 文档原推荐 color-convert；本站硬约束「不走 CDN、数据不出本机」，
 *                      而 color-convert 的浏览器单文件打包要为两个换算再背几十 KB，
 *                      所以这里自实现 HSL/HSV/WCAG，并把「算法是自写的、与库末位可能有差」写进边界。
 *   ㉔「图片Token」 —— 各家公开的视觉 token 口径做量级估算（文本那一半在 kit.js 的『Token 用量估算』）。
 */
(function () {
  var H = (window.__nexH || {});
  if (!H.def) return;

  function sec(t) { return '【' + t + '】' }
  function L(k, v) { return '  ' + k + ': ' + v }
  function clip(s, n) { s = String(s == null ? '' : s); return s.length > n ? s.slice(0, n) + '…' : s }
  function num(v, lo, hi, def) {
    var n = Number(v);
    if (!isFinite(n)) return def;
    return Math.min(hi, Math.max(lo, n));
  }
  function dec(v) { return Math.round(num(v, 0, 6, 3)) }
  function f(v, d) { return isFinite(v) ? Number(v).toFixed(d) : '—' }

  // ── 自写的颜色换算（口径全在下面的「边界」里写清）────────────────────────
  function clamp255(x) { return Math.max(0, Math.min(255, Math.round(x))) }
  function hexToRgb(s) {
    var t = String(s == null ? '' : s).trim().replace(/^#/, '');
    if (/^[0-9a-fA-F]{3}$/.test(t)) t = t.split('').map(function (c) { return c + c }).join('');
    if (!/^[0-9a-fA-F]{6}$/.test(t)) return null;
    return { r: parseInt(t.slice(0, 2), 16), g: parseInt(t.slice(2, 4), 16), b: parseInt(t.slice(4, 6), 16) };
  }
  function rgbToHex(c) {
    function p(x) { var s = clamp255(x).toString(16); return s.length === 1 ? '0' + s : s }
    return ('#' + p(c.r) + p(c.g) + p(c.b)).toUpperCase();
  }
  // HSL(0-360,0-100,0-100) → RGB：标准分段式，hsl(0,100,50)=#FF0000、hsl(210,100,50)=#0080FF
  function hslToRgb(h, s, l) {
    h = ((h % 360) + 360) % 360; s = Math.max(0, Math.min(100, s)) / 100; l = Math.max(0, Math.min(100, l)) / 100;
    var c = (1 - Math.abs(2 * l - 1)) * s;
    var x = c * (1 - Math.abs(((h / 60) % 2) - 1));
    var m = l - c / 2, r = 0, g = 0, b = 0;
    if (h < 60) { r = c; g = x } else if (h < 120) { r = x; g = c } else if (h < 180) { g = c; b = x }
    else if (h < 240) { g = x; b = c } else if (h < 300) { r = x; b = c } else { r = c; b = x }
    return { r: clamp255((r + m) * 255), g: clamp255((g + m) * 255), b: clamp255((b + m) * 255) };
  }
  function rgbToHsl(c) {
    var r = c.r / 255, g = c.g / 255, b = c.b / 255;
    var mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn, l = (mx + mn) / 2, h = 0, s = 0;
    if (d > 0) {
      s = d / (1 - Math.abs(2 * l - 1));
      if (mx === r) h = 60 * (((g - b) / d) % 6);
      else if (mx === g) h = 60 * ((b - r) / d + 2);
      else h = 60 * ((r - g) / d + 4);
    }
    if (h < 0) h += 360;
    return { h: h, s: d > 0 ? s * 100 : 0, l: l * 100 };
  }
  function rgbToHsv(c) {
    var r = c.r / 255, g = c.g / 255, b = c.b / 255;
    var mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn, h = 0;
    if (d > 0) {
      if (mx === r) h = 60 * (((g - b) / d) % 6); else if (mx === g) h = 60 * ((b - r) / d + 2); else h = 60 * ((r - g) / d + 4);
    }
    if (h < 0) h += 360;
    return { h: h, s: mx > 0 ? (d / mx) * 100 : 0, v: mx * 100 };
  }
  // WCAG 2.x 相对亮度：sRGB 线性化用官方分段式，不用「近似公式」
  function lin(v) { var c = v / 255; return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4) }
  function relLum(c) { return 0.2126 * lin(c.r) + 0.7152 * lin(c.g) + 0.0722 * lin(c.b) }
  function contrast(a, b) { var hi = Math.max(a, b), lo = Math.min(a, b); return (hi + 0.05) / (lo + 0.05) }
  function wcagTag(cr) {
    var t = [];
    if (cr >= 7) t.push('AAA 正文通过');
    else if (cr >= 4.5) t.push('AA 正文通过（AAA 不够）');
    else if (cr >= 3) t.push('只够 AA 大字／图形组件，正文不合格');
    else t.push('连大字都不够，正文别用这组');
    return t.join('');
  }

  var SCHEMES = {
    none: { name: '无', off: [] },
    comp: { name: '互补', off: [180] },
    split: { name: '分裂互补', off: [150, 210] },
    triad: { name: '三等分', off: [120, 240] },
    tetrad: { name: '四等分（矩形）', off: [90, 180, 270] },
    analog: { name: '类似色', off: [-30, 30] }
  };

  H.def('色轮取色', '设计工具', 'HSL 色轮点选主色，出 HEX/RGB/HSL/HSV、配色方案与白底黑底对比度', '◑', {
    title: '色轮取色（HSL 色轮 · 本站自实现换算与 WCAG 对比度，不引 color-convert）',
    // DOM 里 tool-in / tool-num 的出现顺序：明度 L、小数位、反查 HEX
    samples: ['50', '3', '#2b6cb0'],
    sampleSel: ['三等分'],
    sample: '在色轮上点一下选主色；想从已有 HEX 反查，把 HEX 粘进「反查 HEX」框再点主按钮',
    mount: function (el) {
      el.innerHTML = '<div class="tool-bar">'
        + '<label class="tool-lbl">明度 L % <input class="tool-num" id="s9L" type="number" min="0" max="100" step="1" value="50" aria-label="明度 L"></label>'
        + '<label class="tool-lbl">小数位 <input class="tool-num" id="s9D" type="number" min="0" max="6" step="1" value="3" aria-label="小数位"></label>'
        + '<label class="tool-lbl">配色 <select class="tool-sel" id="s9Sch" aria-label="配色方案">'
        + Object.keys(SCHEMES).map(function (k) { return '<option value="' + k + '"' + (k === 'triad' ? ' selected' : '') + '>' + SCHEMES[k].name + '</option>' }).join('')
        + '</select></label>'
        + '</div>'
        + '<label class="tool-lbl">反查 HEX（可空；填了就以此色为准） <input class="tool-in" id="s9Hex" placeholder="#2b6cb0 或 2B6CB0" aria-label="反查 HEX"></label>'
        + '<canvas id="s9W" width="280" height="280" style="display:block;max-width:100%;touch-action:manipulation;cursor:crosshair" aria-label="HSL 色轮，点击取色"></canvas>'
        + '<div class="tool-bar"><button class="primary tool-run">出配色</button><button class="tool-copy">复制结果</button>'
        + '<button class="tool-dl">下载 CSS 片段</button></div>'
        + '<pre class="tool-out" aria-label="配色与对比度"></pre>';

      var cv = el.querySelector('#s9W'), ctx = null;
      try { ctx = cv.getContext('2d') } catch (e) { ctx = null }
      var st = { h: 211, s: 64, l: 50, src: '默认' };
      var lastText = '';

      function wheel() {
        if (!ctx) return;
        var w = cv.width, cy0 = cv.height / 2, cx0 = w / 2, R = Math.min(cx0, cy0) - 6;
        ctx.fillStyle = '#0b0f18'; ctx.fillRect(0, 0, w, cv.height);
        for (var deg = 0; deg < 360; deg += 1) {
          for (var rr = 0; rr <= R; rr += 2) {
            var a = deg * Math.PI / 180;
            var px = Math.round(cx0 + Math.cos(a) * rr), py = Math.round(cy0 - Math.sin(a) * rr);
            var c = hslToRgb(deg, (rr / R) * 100, st.l);
            ctx.fillStyle = 'rgb(' + c.r + ',' + c.g + ',' + c.b + ')';
            ctx.fillRect(px, py, 2, 2);
          }
        }
        ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.arc(cx0, cy0, R, 0, Math.PI * 2); ctx.stroke();
        var sa = st.h * Math.PI / 180, sr = (st.s / 100) * R;
        ctx.strokeStyle = '#fff'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(cx0 + Math.cos(sa) * sr, cy0 - Math.sin(sa) * sr, 6, 0, Math.PI * 2); ctx.stroke();
        ctx.fillStyle = 'rgba(255,255,255,.75)'; ctx.font = '11px system-ui,sans-serif';
        ctx.fillText('角度＝色相　半径＝饱和度　明度锁在 ' + Math.round(st.l) + '%', 8, cv.height - 8);
      }
      function base() {
        var t = (el.querySelector('#s9Hex').value || '').trim();
        if (!t) return hslToRgb(st.h, st.s, st.l);
        var c = hexToRgb(t);
        if (!c) throw new Error('反查 HEX 认不出来：「' + clip(t, 24) + '」。要填 3 位或 6 位十六进制（可带 #），例如 #2B6CB0 或 2b6。');
        var hsl = rgbToHsl(c);
        st.h = hsl.h; st.s = hsl.s; st.src = '反查 HEX ' + rgbToHex(c);
        return c;
      }
      function render() {
        var d = dec(el.querySelector('#s9D').value);
        st.l = num(el.querySelector('#s9L').value, 0, 100, 50);
        var rgb = base(), hex = rgbToHex(rgb);
        var hsl = rgbToHsl(rgb), hsv = rgbToHsv(rgb);
        var lum = relLum(rgb);
        var cW = contrast(lum, 1), cB = contrast(lum, 0);   // 1＝纯白相对亮度，0＝纯黑
        var out = [];
        out.push(sec('① 主色'));
        out.push(L('来源', st.src + '　色轮位置 H ' + f(hsl.h, 1) + '° / S ' + f(hsl.s, 1) + '% / L ' + f(hsl.l, 1) + '%'));
        out.push(L('HEX', hex));
        out.push(L('RGB', rgb.r + ' ' + rgb.g + ' ' + rgb.b + '　（0–255 整数）'));
        out.push(L('HSL', 'hsl(' + f(hsl.h, d) + ', ' + f(hsl.s, d) + '%, ' + f(hsl.l, d) + '%)'));
        out.push(L('HSV', f(hsv.h, d) + '° ' + f(hsv.s, d) + '% ' + f(hsv.v, d) + '%'));
        out.push(L('CSS 变量', '--c: ' + hex + ';　' + '　hsl() 写法：hsl(' + f(hsl.h, d) + ' ' + f(hsl.s, d) + '% ' + f(hsl.l, d) + '%)'));
        out.push('', sec('② 配色方案（' + (SCHEMES[el.querySelector('#s9Sch').value] || SCHEMES.triad).name + '）'));
        var offs = (SCHEMES[el.querySelector('#s9Sch').value] || SCHEMES.none).off;
        if (!offs.length) out.push('  （选了「无」：只出主色）');
        offs.forEach(function (o) {
          var hh = hsl.h + o, c2 = hslToRgb(hh, hsl.s, hsl.l);
          out.push('  ' + rgbToHex(c2) + '　H ' + (((hh % 360) + 360) % 360).toFixed(0) + '°（主色 ' + (o >= 0 ? '+' : '') + o + '°）　rgb(' + c2.r + ' ' + c2.g + ' ' + c2.b + ')'
            + '　白底 ' + f(contrast(relLum(c2), 1), 2) + ':1　黑底 ' + f(contrast(relLum(c2), 0), 2) + ':1');
        });
        if (hsl.s < 1) out.push('  注：主色饱和度≈0（灰阶），转色相得到的还是同一个灰——这是 HSL 的性质，不是配色算错。要方案先加饱和度。');
        out.push('', sec('③ 可读性体检（本站自算的 WCAG 相对亮度）'));
        out.push(L('主色相对亮度 L', f(lum, 5)));
        out.push(L('白字压在主色上', f(cW, 2) + ':1 → ' + wcagTag(cW)));
        out.push(L('黑字压在主色上', f(cB, 2) + ':1 → ' + wcagTag(cB)));
        out.push(L('结论', cB > cW ? '这块底色该用**黑字**（差距 ' + f(Math.abs(cB - cW), 2) + ':1）' : '这块底色该用**白字**（差距 ' + f(Math.abs(cW - cB), 2) + ':1）'));
        out.push('', sec('④ 口径与边界（如实说）'));
        out.push('· 色轮画的是 HSL 模型在固定明度下的截面：角度＝色相、半径＝饱和度。它是模型图，不是物理色卡，也不保证相邻像素可辨。');
        out.push('· 圆心（S=0）没有色相：那里取到的 H 只是残留值，换 HEX 会正好是同一级灰，属正常。');
        out.push('· L=0 整轮全黑、L=100 整轮全白：色轮退化不是画错。');
        out.push('· 点选受画布栅格限制（这里按 1°×2px 扫格），与 HEX 精确值可能有 ±1 级末位差；要精确就用「反查 HEX」那条路。');
        out.push('· **本站没有引入 color-convert**：HSL/HSV/HEX 与相对亮度全部是本文件里的自实现公式（sRGB 线性化按标准分段式，L=0.2126R+0.7152G+0.0722B，CR=(L1+0.05)/(L2+0.05)）。与库实现可能有小数位差异，需要"业界口径一致"请配合『颜色对比度』工具交叉核对。');
        out.push('· 不做 oklch／Lab：那要额外的感知色空间公式，本工具不假装支持。');
        out.push('· 要看这张色在红/绿/蓝盲下长什么样，请用同分类的『色盲模拟』；本工具不重复实现那套矩阵。');
        lastText = out.join('\n');
        wheel();
        H.set(el, lastText);
        return lastText;
      }
      function pick(ev) {
        if (!ctx) return;
        var rect = cv.getBoundingClientRect();
        if (!rect.width) return;
        var x = (ev.clientX - rect.left) * (cv.width / rect.width) - cv.width / 2;
        var y = (ev.clientY - rect.top) * (cv.height / rect.height) - cv.height / 2;
        var R = Math.min(cv.width, cv.height) / 2 - 6;
        var ang = Math.atan2(-y, x) * 180 / Math.PI; if (ang < 0) ang += 360;
        var r = Math.min(R, Math.sqrt(x * x + y * y));
        st.h = ang; st.s = (r / R) * 100; st.src = '色轮点选';
        el.querySelector('#s9Hex').value = '';
        render();
      }
      cv.addEventListener('click', pick);
      el.querySelector('#s9L').addEventListener('input', function () { render() });
      el.querySelector('#s9Sch').addEventListener('change', function () { render() });
      el.querySelector('#s9D').addEventListener('input', function () { render() });

      try { render() } catch (e) { H.set(el, '✗ ' + H.errText(e)) }
      H.bind(el, function () { render() });
      H.bindCopy(el, function () { if (!lastText) throw new Error('还没有结果：先点「出配色」'); return lastText });
      H.download(el, 'color-tokens.css', function () {
        if (!lastText) throw new Error('还没有配色：先点「出配色」');
        return lastText;
      });
    }
  });

  // ── 图片 Token 估算 ─────────────────────────────────────────────────────
  var CALIBERS = {
    openai: {
      name: 'OpenAI GPT-4V／4o 系列（base + tile）',
      calc: function (w, h) {
        // 官方公开的 high-detail 口径：先收进 2048 方框，再把短边缩到 768，然后 512 分块
        var sw = w, sh = h, m = Math.max(w, h);
        if (m > 2048) { var k = 2048 / m; sw = Math.round(w * k); sh = Math.round(h * k) }
        var s = Math.min(sw, sh);
        if (s > 768 && s > 0) { var k2 = 768 / s; sw = Math.round(sw * k2); sh = Math.round(sh * k2) }
        var tile = Math.ceil(sw / 512) * Math.ceil(sh / 512);
        return {
          steps: ['缩放后 ' + sw + '×' + sh + '（先 ≤2048 方框，再短边 768）',
            'tile = ceil(' + sw + '/512) × ceil(' + sh + '/512) = ' + Math.ceil(sw / 512) + ' × ' + Math.ceil(sh / 512) + ' = ' + tile],
          tokens: 85 + 170 * tile,
          note: '低清晰度（detail: low）另算：不论尺寸都是 85 + 170×1 里的单 tile 口径，官方表述为「512×512 缩略图，固定 85 + 170」。'
        };
      }
    },
    claude: {
      name: 'Anthropic Claude 系列（面积 / 750）',
      calc: function (w, h) {
        var raw = (w * h) / 750;
        return {
          steps: ['tokens ≈ (宽 × 高) / 750 = (' + w + ' × ' + h + ') / 750 = ' + (raw).toFixed(2)],
          tokens: Math.ceil(Math.min(1600, raw)),
          note: '官方把这条写成近似式，并给出单图上限（约 1568 token 起算的档位，长边超 8000 px 会被拒）；这里按公开说法取 ≤1600 封顶并如实标出。'
        };
      }
    },
    gemini: {
      name: 'Google Gemini 系列（固定档）',
      calc: function () {
        return {
          steps: ['Gemini 的公开口径是**按张计固定 token**，与像素尺寸基本无关：1.5 系列常见为 258／图，2.x 与开启高保真度的档改为 768／图',
            '两个常数都列出来，用哪一个取决于你调的模型版本——本工具不替你猜'],
          tokens: 258,
          note: '低/高两档：258 tokens／图（1.5 系）与 768 tokens／图（2.x 系与高保真档）。官方改过这条，务必以你所用模型的文档为准。'
        };
      }
    },
    qwen: {
      name: '国产常见视觉档（按 tile 近似）',
      calc: function (w, h) {
        var tile = Math.ceil(w / 512) * Math.ceil(h / 512);
        return {
          steps: ['没有统一公开的定则，这里沿用「512 分块 + base」这一族近似式：tile = ' + tile],
          tokens: 85 + 170 * tile,
          note: '国产模型的视觉 token 口径各家不同且常改版；这一档**只是量级近似**，请以你实际调用模型的官方计数为准。'
        };
      }
    }
  };
  function parsePair(line) {
    var m = String(line).trim().match(/^(\d{1,6})\s*[x×X*,]\s*(\d{1,6})$/);
    if (!m) return null;
    return { w: Number(m[1]), h: Number(m[2]) };
  }

  H.def('图片 Token 估算', '开发工具', '按宽高估一张图吃多少 token，含缩放与 tile 推导、单价换算与批量对照', '▦', {
    title: '图片 Token 估算（OpenAI／Claude／Gemini／国产近似 · 公式来自各家公开文档 · 结果是估算）',
    // DOM 顺序：宽 tool-num、高 tool-num、单价 tool-num、批量 textarea
    samples: ['1024', '768', '', '1024x1024\n512x512\n600x400\n2048x4096'],
    sampleSel: ['openai'],
    sample: '填宽与高（像素）即可；选一个计费口径，要算价就填每千 token 单价',
    mount: function (el) {
      el.innerHTML = '<div class="tool-bar">'
        + '<label class="tool-lbl">宽 px <input class="tool-num" id="s9Tw" type="number" min="1" max="20000" step="1" value="1024" aria-label="图片宽度"></label>'
        + '<label class="tool-lbl">高 px <input class="tool-num" id="s9H" type="number" min="1" max="20000" step="1" value="768" aria-label="图片高度"></label>'
        + '<label class="tool-lbl">每千 token 单价（元，可空） <input class="tool-num" id="s9P" type="number" min="0" step="0.01" placeholder="如 0.01" aria-label="每千 token 单价"></label>'
        + '<label class="tool-lbl">口径 <select class="tool-sel" id="s9C" aria-label="计费口径">'
        + Object.keys(CALIBERS).map(function (k) { return '<option value="' + k + '">' + CALIBERS[k].name + '</option>' }).join('')
        + '<option value="all">四种全给（对照）</option></select></label>'
        + '<button class="primary tool-run">估算</button><button class="tool-copy">复制结果</button><button class="tool-dl">下载报告</button>'
        + '</div>'
        + '<label class="tool-lbl">批量（一行一个「宽x高」，可空）<textarea class="tool-in" id="s9B" rows="4" placeholder="1024x1024&#10;512,512&#10;2048×4096" aria-label="批量尺寸清单"></textarea></label>'
        + '<pre class="tool-out" aria-label="估算结果"></pre>';

      var lastText = '';
      function money(n, p) {
        if (!(p > 0)) return '';
        return '　金额 ≈ ' + (n / 1000 * p).toFixed(6) + ' 元';
      }
      H.bind(el, function () {
        var key = el.querySelector('#s9C').value;
        var keys = key === 'all' ? Object.keys(CALIBERS) : [key];
        if (!keys.length || keys.some(function (k) { return !CALIBERS[k] })) {
          throw new Error('计费口径不在表里（「' + clip(key, 20) + '」）：下拉里的项和本站实现的对应关系断了，请刷新页面重选一项。');
        }
        var pRaw = el.querySelector('#s9P').value;
        var price = null;
        if (String(pRaw).trim() !== '') {
          price = Number(pRaw);
          if (!isFinite(price) || price < 0) throw new Error('单价要填 0 或正数（每千 token 多少元）：现在填的是「' + clip(pRaw, 20) + '」。留空就只出 token 数。');
        }
        var rows = [], out = [];
        var batch = String(el.querySelector('#s9B').value || '').trim();
        if (batch) {
          rows = batch.split(/\r\n|\r|\n/).filter(function (x) { return x.trim() !== '' });
        } else {
          // `<input type=number>` 会把「abc」这类值直接吞成空串：不能让 num() 兜底成 1 px 继续算下去（真机点检时就这么出过一次假结果）
          var wRaw = String(el.querySelector('#s9Tw').value).trim(), hRaw = String(el.querySelector('#s9H').value).trim();
          if (!/^\d+$/.test(wRaw) || !/^\d+$/.test(hRaw)) {
            throw new Error('宽与高都要填 1 ~ 20000 的整数像素：现在填的是「' + clip(wRaw || '（空）', 12) + '」×「' + clip(hRaw || '（空）', 12) + '」。'
              + '数字框会把非数字字符吃掉，所以这里看着像没填；要么填纯整数（如 1024），要么改用下面的「批量」框一行一个「宽x高」。');
          }
          var w2 = Number(wRaw), h2 = Number(hRaw);
          if (!(w2 >= 1 && w2 <= 20000) || !(h2 >= 1 && h2 <= 20000)) {
            throw new Error('宽或高超出 1 ~ 20000 px：' + w2 + '×' + h2 + '。真要算超大图，请按实际送进模型的尺寸算（上游多半还会先缩放）。');
          }
          rows = [w2 + 'x' + h2];
        }
        var parsed = [], errs = [];
        rows.forEach(function (line, i) {
          var m = parsePair(line);
          if (!m) { errs.push('第 ' + (i + 1) + ' 行「' + clip(line, 24) + '」看不懂：要 宽x高（支持 x、×、逗号，例如 1024x512）'); return }
          if (!(m.w >= 1 && m.w <= 20000 && m.h >= 1 && m.h <= 20000)) { errs.push('第 ' + (i + 1) + ' 行的尺寸超出 1 ~ 20000 px：' + m.w + '×' + m.h); return }
          parsed.push(m);
        });
        if (!parsed.length) throw new Error('一行可用的尺寸都没有：' + (errs[0] || '请把宽和高填成数字，或在批量框里写「宽x高」'));

        out.push(sec('① 口径'));
        out.push(L('计费口径', keys.length === 1 ? CALIBERS[keys[0]].name : ('四种全给：' + keys.map(function (k) { return CALIBERS[k].name }).join('　'))));
        out.push(L('单价', price == null ? '没填 → 只出 token 数' : '每千 token ' + price + ' 元'));
        out.push(L('可用行', parsed.length + ' 条' + (errs.length ? '（另有 ' + errs.length + ' 条被拒，见文末）' : '')));
        out.push('', sec('② 逐条估算'));
        var perCal = {};
        keys.forEach(function (k) { perCal[k] = [] });
        parsed.forEach(function (m, i) {
          out.push('第 ' + (i + 1) + ' 条　' + m.w + '×' + m.h + ' px（' + (m.w * m.h / 1e6).toFixed(2) + ' Mpx）');
          keys.forEach(function (k) {
            var r = CALIBERS[k].calc(m.w, m.h);
            perCal[k].push(r.tokens);
            if (keys.length > 1) out.push('    ▸ ' + CALIBERS[k].name);
            var pad = keys.length > 1 ? '      ' : '    ';
            out.push(pad + r.steps.join('\n' + pad));
            out.push(pad + 'tokens = ' + r.tokens + money(r.tokens, price));
            out.push(pad + '口径说明：' + (r.note || '（这条口径没有额外说明）'));
          });
        });
        out.push('', sec('③ 汇总（按口径分列，别把它们相加）'));
        keys.forEach(function (k) {
          var vals = perCal[k];
          if (!vals.length) return;
          var tot = vals.reduce(function (a, b) { return a + b }, 0);
          var mn = Math.min.apply(null, vals), mx = Math.max.apply(null, vals);
          out.push('  ' + CALIBERS[k].name);
          out.push('    ' + L('总 token', tot + money(tot, price)));
          out.push('    ' + L('平均', (tot / vals.length).toFixed(1) + '／条'));
          out.push('    ' + L('区间', '最小 ' + mn + '（约 ' + (mn / 1000).toFixed(2) + 'k）· 最大 ' + mx + '（约 ' + (mx / 1000).toFixed(2) + 'k）'));
        });
        if (keys.length > 1) out.push('  注：同一条图在四个口径下的数差别可以很大（固定档 vs 面积 vs 分块），这不是谁算错，是各家计费形状本就不同。');
        out.push('', sec('④ 参考算式（回归核对用）'));
        var chk = CALIBERS.openai.calc(1024, 1024, 'openai');
        out.push('  OpenAI 口径 1024×1024 → 缩放 768×768 → tile=ceil(768/512)²=4 → 85+170×4 = ' + chk.tokens + '（应为 765）' + (chk.tokens === 765 ? ' ✓' : ' ✗ 实现与算式不符，请报障'));
        var chk2 = CALIBERS.openai.calc(512, 512, 'openai');
        out.push('  OpenAI 口径 512×512 → tile=1 → 85+170 = ' + chk2.tokens + '（应为 255）' + (chk2.tokens === 255 ? ' ✓' : ' ✗ 实现与算式不符，请报障'));
        out.push('', sec('⑤ 这些数字是估算，不是账单'));
        out.push('· 公式来自各家**公开文档**（OpenAI 的 base+tile、Anthropic 的面积/750 近似、Gemini 的固定档）。各家会随模型版本改这些常量，'
          + '价格与上下文窗口也一律以你供应商的控制台为准。');
        out.push('· 真实请求里还有文本、系统提示、工具定义与输出 token：这里只算**一张图进模型时占多少输入 token**。');
        out.push('· 本站不联网、也不读任何 tokenizer。要精确计数需要各家词表，体积以 MB 计且与「不走 CDN、数据不出本机」冲突，有意不引入；'
          + '要数文本请用『Token 用量估算』，它同样标明是估算。');
        out.push('· 「国产常见视觉档」那一档是拿 512 分块套出来的近似，只给量级；不同厂商的 patch 尺寸与合并方式差异很大。');
        if (errs.length) {
          out.push('', sec('⑥ 被拒的行'));
          errs.forEach(function (e) { out.push('  ✗ ' + e) });
        }
        lastText = out.join('\n');
        H.set(el, lastText);
      });
      H.bindCopy(el, function () { if (!lastText) throw new Error('还没有结果：先点「估算」'); return lastText });
      H.download(el, 'image-token-estimate.txt', function () {
        if (!lastText) throw new Error('还没有结果：先点「估算」');
        return lastText;
      });
    }
  });
})();
