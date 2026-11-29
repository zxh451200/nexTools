/* NexTools 门户 · 分组「无障碍与设计 / 随机实用 / 效率学习 / 速查」（TOOLS.md ③⑫⑬⑭ 未覆盖部分）
 * 全部本地计算：canvas + 原生 WebCrypto + 已核查授权的本地包（jsQR Apache-2.0、bcryptjs BSD-3-Clause、i18n-iso-countries MIT）。 */
(function () {
  var H = window.__nexH;
  if (!H) return;

  function txt(el) { var i = el.querySelector('.tool-in'); return i ? i.value : '' }
  function one(el, cls) { var n = el.querySelector('.' + cls); if (!n) throw new Error('控件缺失：' + cls); return n }
  function many(el, cls) { return Array.prototype.slice.call(el.querySelectorAll('.' + (cls || 'tool-num'))) }
  function nval(list, i, label) {
    var n = list[i], v = n && n.value === '' ? NaN : Number(n && n.value);
    if (!n || isNaN(v)) throw new Error('请填写有效数字：' + label);
    return v
  }
  function clampN(v, lo, hi) { return Math.max(lo, Math.min(hi, v)) }
  // 表格按显示宽度对齐：CJK 与 emoji 记 2 列
  function dispW(s) {
    var w = 0;
    for (var i = 0; i < s.length; i++) {
      var c = s.codePointAt(i);
      if (c > 0xffff) { w += 2; i++ } else {
        w += (c >= 0x1100 && (c <= 0x115f || (c >= 0x2e80 && c <= 0xa4cf) || (c >= 0xac00 && c <= 0xd7a3) || (c >= 0xf900 && c <= 0xfaff) || (c >= 0xfe30 && c <= 0xfe6f) || (c >= 0xff00 && c <= 0xff60) || (c >= 0xffe0 && c <= 0xffe6))) ? 2 : 1
      }
    }
    return w
  }
  function padR(s, n) { s = String(s == null ? '' : s); var w = dispW(s); return w >= n ? s : s + new Array(n - w + 1).join(' ') }
  function padL(s, n, ch) { s = String(s == null ? '' : s); return s.length >= n ? s : new Array(n - s.length + 1).join(ch || ' ') + s }

  var NAMED = {
    black: [0, 0, 0], white: [255, 255, 255], red: [255, 0, 0], green: [0, 128, 0], blue: [0, 0, 255],
    yellow: [255, 255, 0], orange: [255, 165, 0], purple: [128, 0, 128], gray: [128, 128, 128], grey: [128, 128, 128],
    pink: [255, 192, 203], cyan: [0, 255, 255], magenta: [255, 0, 255], lime: [0, 255, 0], teal: [0, 128, 128],
    navy: [0, 0, 128], maroon: [128, 0, 0], olive: [128, 128, 0], silver: [192, 192, 192], gold: [255, 215, 0],
    brown: [165, 42, 42], indigo: [75, 0, 130], violet: [238, 130, 238], coral: [255, 127, 80], tomato: [255, 99, 71],
    crimson: [220, 20, 60], turquoise: [64, 224, 208], salmon: [250, 128, 114], khaki: [240, 230, 140],
    plum: [221, 160, 221], beige: [245, 245, 220], ivory: [255, 255, 240], snow: [255, 250, 250], aqua: [0, 255, 255]
  };
  function hslToRgb(h, s, l) {
    h = ((h % 360) + 360) % 360 / 360;
    function f(p, q, t) {
      if (t < 0) t += 1; if (t > 1) t -= 1;
      if (t < 1 / 6) return p + (q - p) * 6 * t;
      if (t < 1 / 2) return q;
      if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
      return p
    }
    if (s === 0) { return [Math.round(l * 255), Math.round(l * 255), Math.round(l * 255)] }
    var q = l < .5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q;
    return [Math.round(f(p, q, h + 1 / 3) * 255), Math.round(f(p, q, h) * 255), Math.round(f(p, q, h - 1 / 3) * 255)]
  }
  // 只认 hex / rgb()/rgba() / hsl()/hsla() / 36 个常用命名色；其余（如 color-mix、lab）交给浏览器，本工具不校验
  function parseColor(s) {
    s = String(s == null ? '' : s).trim();
    if (!s) return null;
    var low = s.toLowerCase(), m;
    if (low === 'transparent') return { r: 0, g: 0, b: 0, a: 0 };
    if (low[0] === '#') {
      var hx = low.slice(1);
      if (!/^[0-9a-f]{3,8}$/.test(hx)) return null;
      if (hx.length === 3 || hx.length === 4) hx = hx.replace(/./g, function (c) { return c + c });
      if (hx.length !== 6 && hx.length !== 8) return null;
      return {
        r: parseInt(hx.slice(0, 2), 16), g: parseInt(hx.slice(2, 4), 16), b: parseInt(hx.slice(4, 6), 16),
        a: hx.length === 8 ? parseInt(hx.slice(6, 8), 16) / 255 : 1
      }
    }
    if ((m = /^(rgba?|hsla?)\(([^()]*)\)$/.exec(low))) {
      var raw = m[2].split(/[\s,\/]+/).filter(Boolean), nums = [], i;
      for (i = 0; i < raw.length; i++) {
        var t = raw[i], num = parseFloat(t);
        if (isNaN(num)) return null;
        if (/deg$/.test(t)) nums.push(num);
        else if (/%$/.test(t)) nums.push(m[1] === 'hsl' || m[1] === 'hsla' ? (i === 0 ? num : num / 100) : num / 100 * 255);
        else nums.push(num)
      }
      var rgb, a = nums.length > 3 ? clampN(nums[3], 0, 1) : 1;
      if (m[1] === 'rgb' || m[1] === 'rgba') {
        if (nums.length < 3) return null;
        rgb = [clampN(Math.round(nums[0]), 0, 255), clampN(Math.round(nums[1]), 0, 255), clampN(Math.round(nums[2]), 0, 255)]
      } else {
        if (nums.length < 3) return null;
        rgb = hslToRgb(nums[0], clampN(nums[1] > 1 ? nums[1] / 100 : nums[1], 0, 1), clampN(nums[2] > 1 ? nums[2] / 100 : nums[2], 0, 1))
      }
      return { r: rgb[0], g: rgb[1], b: rgb[2], a: a }
    }
    if (NAMED[low]) return { r: NAMED[low][0], g: NAMED[low][1], b: NAMED[low][2], a: 1 };
    return null
  }
  function toHex(c) {
    return '#' + [c.r, c.g, c.b].map(function (v) { return clampN(Math.round(v), 0, 255).toString(16).padStart(2, '0') }).join('')
    + (c.a < 1 ? Math.round(clampN(c.a, 0, 1) * 255).toString(16).padStart(2, '0') : '')
  }
  // 逗号/换行分隔的色标，括号内的逗号不拆（rgb(1,2,3) 不会被切碎）
  function splitStops(s) {
    var out = [], buf = '', depth = 0, i;
    for (i = 0; i < s.length; i++) {
      var c = s[i];
      if (c === '(') depth++; else if (c === ')') depth = Math.max(0, depth - 1);
      if ((c === ',' || c === '\n') && depth === 0) { out.push(buf); buf = '' } else buf += c
    }
    out.push(buf);
    return out.map(function (x) { return x.trim() }).filter(Boolean)
  }
  function parseStops(text) {
    var parts = splitStops(String(text || '')), out = [];
    if (!parts.length) throw new Error('至少写 2 个色标，例如每行一个 #ff5f6d 0%');
    for (var i = 0; i < parts.length; i++) {
      var line = parts[i], pm = /^(.*?)[\s]+(-?\d*\.?\d+(?:%|px|em|rem|vw|vh)|-?\d*\.?\d+)$/.exec(line);
      var color = pm ? pm[1].trim() : line, pos = pm ? pm[2] : '';
      if (!parseColor(color)) throw new Error('第 ' + (i + 1) + ' 个色标无法识别颜色：「' + line + '」（支持 #hex、rgb()/rgba()、hsl()/hsla()、常用英文色名）');
      out.push({ color: color, pos: pos });
    }
    if (out.length < 2) throw new Error('至少需要 2 个色标，单个色标画不出渐变');
    return out
  }
  function ctx2d(cv) {
    var c = cv.getContext && cv.getContext('2d');
    if (!c) throw new Error('当前环境不支持 Canvas');
    return c
  }

  // ---------- ⑭/⑥ 二维码解码 ----------
  H.def('二维码解码', '图像处理', '上传二维码图片，本地解析出原文内容', '⌷', {
    title: '二维码解码（jsQR · 本地不出网）',
    sample: '',
    mount: function (el) {
      el.innerHTML = '<input type="file" accept="image/*" class="tool-file" aria-label="二维码图片">'
        + '<div class="tool-bar"><label class="tool-lbl">放大倍数 <select class="tool-sel"><option value="1">1×</option><option value="2">2×</option><option value="3" selected>3×</option><option value="4">4×</option></select></label>'
        + '<label class="tool-lbl">反色 <select class="tool-sel tool-inv"><option value="dontInvert" selected>正常黑底白码优先</option><option value="attemptBoth">黑白反转也试</option></select></label>'
        + '<button class="primary tool-run">解析</button><button class="tool-copy">复制内容</button></div><pre class="tool-out"></pre>';
      function load(file) {
        return new Promise(function (res, rej) {
          var url = URL.createObjectURL(file), img = new Image();
          img.onload = function () { URL.revokeObjectURL(url); res(img) };
          img.onerror = function () { URL.revokeObjectURL(url); rej(new Error('图片读不出来：格式不支持或文件已损坏')) };
          img.src = url
        })
      }
      H.bind(el, function () {
        var f = one(el, 'tool-file').files[0];
        if (!f) throw new Error('请先选择二维码图片');
        var maxScale = Number(one(el, 'tool-sel').value), inv = one(el, 'tool-inv').value;
        H.set(el, '正在本地解析…（不上传任何数据）');
        return H.need('vendor/jsqr.js', 'jsQR').then(function (jsQR) {
          return load(f).then(function (img) {
            var cv = document.createElement('canvas');
            var w0 = img.naturalWidth || img.width, h0 = img.naturalHeight || img.height;
            if (!w0 || !h0) throw new Error('图片尺寸为 0，无法解析');
            var tries = [], found = null, used = 0, iw = 0, ih = 0;
            var scales = [];
            for (var s = 1; s <= maxScale; s++) scales.push(s);
            for (var k = 0; k < scales.length && !found; k++) {
              var sc = scales[k];
              cv.width = Math.max(1, Math.round(w0 * sc)); cv.height = Math.max(1, Math.round(h0 * sc));
              var ctx = ctx2d(cv);
              ctx.imageSmoothingEnabled = true;
              ctx.drawImage(img, 0, 0, cv.width, cv.height);
              var d;
              try { d = ctx.getImageData(0, 0, cv.width, cv.height) } catch (e) { throw new Error('读不到像素（画布超出浏览器尺寸上限），请换小一点的图或降低放大倍数') }
              iw = d.width; ih = d.height;
              tries.push(sc + '×（' + d.width + '×' + d.height + '）');
              try { found = jsQR(new Uint8ClampedArray(d.data), d.width, d.height, { inversionAttempts: inv }) } catch (e) { throw new Error('解析器报错：' + ((e && e.message) || e)) }
              if (found) used = sc
            }
            if (!found || !found.data) {
              H.set(el, ['✗ 没识别到二维码。', '', '已尝试：' + tries.join('、'), '原图 ' + w0 + '×' + h0 + '，文件 ' + (f.name || '未命名'), '',
                '可以这样试：',
                '1）把「放大倍数」调到 3×～4×（小图靠上采样补齐模块边界）；',
                '2）截图时把整码连同留白（quiet zone）一起截进来，被裁掉一角的码解不出；',
                '3）模糊、倾斜超过 ~15°、强反光的照片建议重新截图；',
                '4）白码黑底（反色）请选「黑白反转也试」。', '',
                '能力边界：只识别 QR 码，不含 DataMatrix / PDF417 / 条形码；一张图只取一个码；不处理加密协议，解出来的就是码里存的原文。'].join('\n'));
              return
            }
            var pts = (found.points || []).map(function (p) { return '(' + Math.round(p.x) + ',' + Math.round(p.y) + ')' }).join(' ');
            var ver = found.version && found.version.dimension ? found.version.dimension : '';
            var lines = ['识别成功', '', '内容：', found.data, '',
              '字符数：' + found.data.length + '　UTF-8 字节数：' + H.bytes(found.data).length,
              '模块数（version）：' + (ver || '未提供'),
              '定位点（' + used + '× 画布）：' + (pts || '未提供'),
              '解码方式：' + (inv === 'attemptBoth' ? '正常 + 反色' : '仅正常') + '，倍率序列 ' + tries.join('、')];
            if (/^https?:\/\//i.test(found.data.trim())) lines.push('', '内容像网址：打开前请确认来源可信，二维码常被用于诱导跳转与钓鱼。');
            else if (/^WIFI:/i.test(found.data.trim())) lines.push('', '内容是 WiFi 配置（WIFI:T:..;S:..;P:..;），可直接连接，注意密码已明文可见。');
            else if (/^mailto:|^tel:/i.test(found.data.trim())) lines.push('', '内容是联系方式，请注意隐私。');
            H.set(el, lines.join('\n'))
          })
        })
      });
      H.bindCopy(el, function () {
        var t = el.querySelector('.tool-out').textContent || '';
        var m = /^识别成功\n\n内容：\n([\s\S]*?)\n\n字符数/.exec(t);
        return m ? m[1] : t
      })
    }
  });

  // ---------- ② bcrypt ----------
  H.def('bcrypt 哈希', '开发工具', '生成或校验 bcrypt 哈希，cost 可调并显示耗时', '⊛', {
    title: 'bcrypt 哈希 / 校验（bcryptjs · 本地）',
    sample: 'MyS3cret!2026',
    mount: function (el) {
      el.innerHTML = '<input class="tool-in" type="text" placeholder="口令；选「校验」时这里填原口令" aria-label="口令">'
        + '<div class="tool-bar"><label class="tool-lbl">模式 <select class="tool-sel"><option value="hash" selected>生成哈希</option><option value="verify">校验哈希</option></select></label>'
        + '<label class="tool-lbl">cost <select class="tool-sel tool-cost"><option value="6">6（快，仅演示）</option><option value="8">8</option><option value="10" selected>10（常用）</option><option value="12">12（慢）</option><option value="14">14（很慢）</option></select></label>'
        + '<label class="tool-lbl">算法版本 <select class="tool-sel tool-ver"><option value="2b" selected>2b</option><option value="2a">2a</option></select></label>'
        + '<label class="tool-lbl">待校验哈希 <input class="tool-num tool-hash" placeholder="$2b$10$…（60 位）" style="width:320px"></label>'
        + '<button class="primary tool-run">执行</button><button class="tool-copy">复制结果</button></div><pre class="tool-out"></pre>';
      H.bind(el, function () {
        var pwd = txt(el);
        if (!pwd) throw new Error('请填写口令');
        var mode = one(el, 'tool-sel').value, cost = Number(one(el, 'tool-cost').value), ver = one(el, 'tool-ver').value;
        var hash = one(el, 'tool-hash').value.trim();
        if (mode === 'verify' && !/^\$2[aby]\$\d{2}\$[./A-Za-z0-9]{53}$/.test(hash)) throw new Error('待校验哈希格式不对：应为 $2x$cost$ + 53 位 salt+摘要，共 60 字符');
        H.set(el, 'bcrypt cost=' + cost + ' 需要 ' + Math.round(Math.pow(2, cost) * 2) + ' 次以上混合轮，正在本地计算…（cost 每 +1 耗时翻倍，期间页面可能短暂无响应）');
        return H.need('vendor/bcrypt.js', 'bcrypt').then(function (bc) {
          var t0 = Date.now();
          if (mode === 'hash') {
            var salt = bc.genSaltSync(cost);
            if (ver !== '2b') salt = '$' + ver + '$' + salt.slice(4);
            return bc.hash(pwd, salt).then(function (h) {
              var ms = Date.now() - t0;
              H.set(el, ['哈希：' + h, 'cost（rounds）：' + bc.getRounds(h) + '　算法版本：$' + ver + '$', '本次耗时：' + ms + ' ms（cost 每 +1 耗时约翻倍）',
                'salt 段：' + h.slice(0, 29), '',
                '说明：',
                '· bcrypt 只取口令前 72 字节，' + (bc.truncates(pwd) ? '⚠ 你这段口令超过 72 字节，超出部分被丢弃，实际强度按前 72 字节算。' : '当前口令未被截断。'),
                '· 同一口令每次哈希结果不同（salt 随机），这是特性不是 bug；判断对错只能用 compare。',
                '· 浏览器端算 bcrypt 只适合「校验已有哈希 / 本地演示」。真正的注册与改密请在服务端计算，前端把哈希当密码传等于自降一层防护。',
                '· cost 建议以单次 100～300 ms 为准，常见 10～12；本次 cost=' + cost + ' 实测 ' + ms + ' ms。',
                '· 新系统更推荐 Argon2id / scrypt，bcrypt 对 GPU 破解的抵抗力弱于它们。'].join('\n'))
            })
          }
          return bc.compare(pwd, hash).then(function (ok) {
            var ms = Date.now() - t0;
            H.set(el, ['校验结果：' + (ok ? '✓ 口令匹配' : '✗ 口令不匹配'),
              '哈希内 cost：' + safe(bc, hash), '本次耗时：' + ms + ' ms', '',
              'compare 做的是恒定时间比较（逐字节异或），只告诉你匹配与否，不会还原口令。',
              '若口令被 bcrypt 截断（>72 字节），末尾多出来的部分同样能匹配上——这是 bcrypt 的已知特性。',
              '浏览器只适合校验/演示：批量爆破式校验请交服务端或专业工具。'].join('\n'))
          }, function (e) { throw new Error('校验失败：' + ((e && e.message) || e) + '（检查哈希是否为完整 60 字符）') })
        })
      });
      H.bindCopy(el);

      function safe(bc, h) { try { return String(bc.getRounds(h)) } catch (e) { return '读不出' } }
    }
  });

  // ---------- ③ ISO 3166 国家代码 ----------
  var POP = ['CN', 'US', 'JP', 'KR', 'SG', 'MY', 'TH', 'VN', 'ID', 'PH', 'IN', 'AE', 'SA', 'IL', 'TR',
    'GB', 'IE', 'FR', 'DE', 'NL', 'BE', 'AT', 'CH', 'IT', 'ES', 'PT', 'SE', 'NO', 'DK', 'FI', 'PL', 'CZ',
    'RU', 'UA', 'AU', 'NZ', 'CA', 'MX', 'BR', 'AR', 'ZA', 'EG', 'NG', 'KE'];
  function flagOf(a2) {
    return a2.replace(/./g, function (c) { return String.fromCodePoint(0x1F1E6 + c.charCodeAt(0) - 65) })
  }
  H.def('国家代码查询', '开发工具', '中文名 ⇄ Alpha-2 / Alpha-3 / 数字码（ISO 3166-1）', '⚖', {
    title: '国家 / 地区代码查询（i18n-iso-countries · 本地词典）',
    sample: '中国',
    mount: function (el) {
      el.innerHTML = '<input class="tool-in" placeholder="国家名或代码：中国 / China / CN / CHN / 156" aria-label="查询词">'
        + '<div class="tool-bar"><label class="tool-lbl">模式 <select class="tool-sel"><option value="q" selected>查询单个</option><option value="pop">常用 45 国速查</option><option value="all">全量列表</option></select></label>'
        + '<label class="tool-lbl">名称语言 <select class="tool-sel tool-lang"><option value="zh" selected>中文</option><option value="en">English</option></select></label>'
        + '<button class="primary tool-run">查询</button><button class="tool-copy">复制结果</button></div><pre class="tool-out"></pre>';
      H.bind(el, function () {
        var mode = one(el, 'tool-sel').value, lang = one(el, 'tool-lang').value;
        return H.need('vendor/countries.js', 'isoCountries').then(function (C) {
          function row(a2) {
            var zh = C.getName(a2, 'zh') || '-', en = C.getName(a2, 'en') || '-';
            return a2 + '  ' + padR(C.alpha2ToAlpha3(a2) || '?', 5) + '  ' + padR(C.alpha2ToNumeric(a2) || '?', 5) + '  '
              + (lang === 'zh' ? (zh + (en !== '-' ? ' / ' + en : '')) : (en + (zh !== '-' ? ' / ' + zh : '')))
          }
          if (mode !== 'q') {
            var list = mode === 'pop' ? POP : Object.keys(C.getAlpha2Codes()).sort();
            var head = ['Alpha2 Alpha3  Num   名称（词典原文）', '——      ——    ——   ——————————————'];
            list.forEach(function (a2) { head.push(row(a2)) });
            head.push('', '共 ' + list.length + ' 条，Alpha-2 按字母序。',
              '词典只有 zh / en 两套名称；条目是 ISO 3166-1 的代码分配表，名称按词典原文输出，本工具不改写。');
            H.set(el, head.join('\n'));
            return
          }
          var q = txt(el).trim();
          if (!q) throw new Error('请输入国家名或代码，例如 中国 / CN / CHN / 156');
          var a2, how = '';
          if (/^[A-Za-z]{2}$/.test(q)) { a2 = q.toUpperCase(); how = 'Alpha-2' }
          else if (/^[A-Za-z]{3}$/.test(q)) { a2 = C.alpha3ToAlpha2(q.toUpperCase()); how = 'Alpha-3' }
          else if (/^\d{1,3}$/.test(q)) { a2 = C.numericToAlpha2(q) || C.numericToAlpha2(padL(q, 3, '0')); how = '数字码' }
          if (!a2) {
            a2 = C.getAlpha2Code(q, 'zh') || C.getAlpha2Code(q, 'en'); how = a2 ? '名称（需与词典完全一致）' : '';
            if (!a2) {
              var guess = Object.keys(C.getAlpha2Codes()).filter(function (k) {
                return (C.getName(k, 'zh') || '').indexOf(q) >= 0 || (C.getName(k, 'en') || '').toLowerCase().indexOf(q.toLowerCase()) >= 0
              });
              if (!guess.length) throw new Error('查不到「' + q + '」。支持中文名/英文名（须与词典一致）、2 位码、3 位码、1～3 位数字码。');
              H.set(el, ['没找到完全匹配「' + q + '」，模糊命中 ' + guess.length + ' 条：', '',
                guess.slice(0, 40).map(row).join('\n'),
                guess.length > 40 ? '（只列前 40 条）' : '', '', '切到「全量列表」可一次导出全部 ' + Object.keys(C.getAlpha2Codes()).length + ' 条对照。'].join('\n'));
              return
            }
          }
          if (!C.isValid(a2)) throw new Error('代码「' + q + '」不是 ISO 3166-1 的有效条目');
          var zh = C.getName(a2, 'zh'), en = C.getName(a2, 'en');
          var lines = [flagOf(a2) + '  ' + (zh || '') + (en ? '　' + en : ''), '',
            'Alpha-2  : ' + a2 + '（域名后缀、locale 后缀、货币码前两位用这个）',
            'Alpha-3  : ' + (C.alpha2ToAlpha3(a2) || '无') + '（证件、数据交换、体育常用）',
            'Numeric  : ' + (C.alpha2ToNumeric(a2) || '无') + '（ISO 3166-1 numeric，老系统常用）',
            '识别依据 : ' + how, '',
            '能力边界：',
            '· 只有国家 / 地区代码，不含语言码（那是 ISO 639）、货币码（ISO 4217）、时区（IANA tz）。',
            '· 词典只注册 zh 与 en，其他语言查不到；名称必须与词典一致，「美利坚」查不到、「美国」查得到。',
            '· ISO 3166-1 是代码分配表，共 ' + Object.keys(C.getAlpha2Codes()).length + ' 条，名称按词典原文（如 TW → ' + (C.getName('TW', 'zh') || '?') + '、' + a2 + ' → ' + (zh || '?') + '）。',
            '· 代码会被 ISO 收回或复用（如 AN/YU 已废），本工具不判断“是否还活着”。'].join('\n');
          H.set(el, lines)
        })
      });
      H.bindCopy(el)
    }
  });

  // ---------- ⑬ Cron 解释 ----------
  var CMON = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
  var CDOW = { sun: 0, mon: 1, tue: 2, wed: 3, thu: 4, fri: 5, sat: 6 };
  var DOWCN = '日一二三四五六';
  var CRON_MACRO = { '@yearly': '0 0 1 1 *', '@annually': '0 0 1 1 *', '@monthly': '0 0 1 * *', '@weekly': '0 0 * * 0', '@daily': '0 0 * * *', '@midnight': '0 0 * * *', '@hourly': '0 * * * *' };
  var CRON_PRESET = ['0 9 * * 1-5', '*/10 * * * *', '0 */2 * * *', '0 0 1 * *', '30 4 1 1 *', '0 30 8,20 * * *', '*/5 9-18 * * 1-5', '0 0 29 2 *', '0 0 * * 6,0', '0 8-20/3 * * *'];
  function cronSpecs() {
    return [
      { k: 'sec', cn: '秒', unit: '秒', min: 0, max: 59 },
      { k: 'min', cn: '分钟', unit: '分', min: 0, max: 59 },
      { k: 'hour', cn: '小时', unit: '时', min: 0, max: 23 },
      { k: 'dom', cn: '日（月内）', unit: '日', min: 1, max: 31 },
      { k: 'mon', cn: '月份', unit: '月', min: 1, max: 12, names: CMON },
      { k: 'dow', cn: '星期', unit: '周', min: 0, max: 7, names: CDOW }
    ]
  }
  function fullSet(spec) {
    var out = [], i;
    if (spec.k === 'dow') { for (i = 0; i < 7; i++) out.push(i); return out }
    for (i = spec.min; i <= spec.max; i++) out.push(i);
    return out
  }
  function normVal(spec, v) { return spec.k === 'dow' && v === 7 ? 0 : v }
  function uniqSort(a) {
    var s = a.slice().sort(function (x, y) { return x - y }), out = [];
    for (var i = 0; i < s.length; i++) if (!i || s[i] !== s[i - 1]) out.push(s[i]);
    return out
  }
  function cronVal(tok, spec, where, ctx) {
    var t = String(tok).trim().toLowerCase();
    if (spec.names && spec.names[t] !== undefined) return spec.names[t];
    if (!/^\d+$/.test(t)) throw new Error(where + '「' + ctx + '」里的「' + tok + '」既不是数字也不是合法缩写（月份可用 jan–dec，星期可用 sun–sat）');
    var v = parseInt(t, 10);
    if (v < spec.min || v > spec.max) throw new Error(where + '「' + ctx + '」的值 ' + v + ' 超出范围 ' + spec.min + '-' + spec.max);
    return v
  }
  function parseCronField(t, spec, ord) {
    var where = ord > 0 ? ('第 ' + ord + ' 段 · ' + spec.cn) : (spec.cn + '（补出来的）');
    var s = String(t).trim();
    if (!s) throw new Error(where + ' 是空的');
    if (s === '?') {
      if (spec.k === 'dom' || spec.k === 'dow') return { spec: spec, set: fullSet(spec), q: true, raw: s, ord: ord, steps: [] };
      throw new Error(where + '「?」只允许用在 日 或 星期 段，表示“这一项不指定”');
    }
    var probe = s.toLowerCase().replace(/jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec|sun|mon|tue|wed|thu|fri|sat/g, '');
    if (/[LW#]/.test(probe)) throw new Error(where + '「' + s + '」用了 L / W / # 扩展语法（Quartz、Spring 专用，如 3#2 = 第 2 个周三）。本工具只解析标准 5/6 段 cron，请改写成具体数字');
    var set = [], steps = [], parts = s.split(',');
    for (var i = 0; i < parts.length; i++) {
      var part = parts[i].trim();
      if (!part) throw new Error(where + '「' + s + '」有连续逗号或末尾逗号（第 ' + (i + 1) + ' 项为空）');
      var body = part, step = 1, sl = part.indexOf('/');
      if (sl >= 0) {
        body = part.slice(0, sl).trim();
        var st = part.slice(sl + 1).trim();
        if (!/^\d+$/.test(st)) throw new Error(where + '「' + part + '」的步长「' + st + '」不是正整数');
        step = parseInt(st, 10);
        if (step < 1 || step > spec.max) throw new Error(where + '「' + part + '」步长 ' + step + ' 不合理（应为 1-' + spec.max + '）');
        if (!body) body = '*'
      }
      var lo, hi, isRange = false, isAll = false;
      if (body === '*' || body === '?') { lo = spec.min; hi = spec.max; isAll = true }
      else if (/^[a-z0-9]+-[a-z0-9]+$/i.test(body)) {
        var rg = body.split('-');
        lo = cronVal(rg[0], spec, where, part); hi = cronVal(rg[1], spec, where, part); isRange = true;
        if (lo > hi) throw new Error(where + '「' + part + '」区间起点 ' + lo + ' 大于终点 ' + hi + '。标准 cron 不支持跨零点回绕，需要请拆成两段（如 星期 22-23,0-2 → 写作 0,1,2,22,23）')
      } else {
        var v = cronVal(body, spec, where, part);
        if (step > 1) { lo = v; hi = spec.max } else { lo = v; hi = v }
      }
      for (var x = lo; x <= hi; x += step) set.push(normVal(spec, x));
      if (step > 1 && !isAll) steps.push('「' + part + '」按 ' + lo + (isRange ? '-' + hi : '-' + spec.max) + '/' + step + ' 展开')
    }
    set = uniqSort(set);
    if (!set.length) throw new Error(where + '「' + s + '」解析后没有任何取值');
    return { spec: spec, set: set, q: false, raw: s, ord: ord, steps: steps }
  }
  function parseCron(expr) {
    var raw0 = String(expr || '').trim();
    if (!raw0) throw new Error('请输入 cron 表达式（如 0 9 * * 1-5）');
    var secImplied = false;
    if (raw0[0] === '@') {
      var mk = raw0.toLowerCase();
      if (!CRON_MACRO[mk]) throw new Error('不认识的系统别名「' + raw0 + '」。支持：' + Object.keys(CRON_MACRO).join(' '));
      raw0 = CRON_MACRO[mk]; secImplied = true
    }
    var arr = raw0.replace(/\s+/g, ' ').split(' '), n = arr.length;
    if (n === 5) { arr.unshift('0'); secImplied = true }
    if (n === 7) throw new Error('第 7 段是年份（Quartz 扩展），本工具不解析年份；请删掉年份写成 6 段（秒 分 时 日 月 星期）');
    if (arr.length !== 6) throw new Error('需要 5 段（分 时 日 月 星期）或 6 段（秒 分 时 日 月 星期），当前读到 ' + n + ' 段：「' + raw0 + '」');
    var specs = cronSpecs(), fields = [];
    for (var i = 0; i < 6; i++) fields.push(parseCronField(arr[i], specs[i], secImplied ? i - 1 : i + 1));
    return { fields: fields, secImplied: secImplied, raw: raw0, input: raw0 }
  }
  function cronBy(p) { var o = {}; p.fields.forEach(function (f) { o[f.spec.k] = f }); return o }
  function isFullField(f) { return !f.q && f.set.length === fullSet(f.spec).length }
  function fieldLabel(f, v) {
    if (f.spec.k === 'dow') return '星期' + DOWCN.charAt(v);
    if (f.spec.k === 'mon') return v + ' 月';
    if (f.spec.k === 'dom') return v + ' 日';
    return v + ' ' + f.spec.unit
  }
  function fieldText(f) {
    if (f.q) return f.spec.cn + '：?（不指定，由另一段决定）';
    var full = fullSet(f.spec);
    if (f.set.length === full.length) return f.spec.cn + '：任意值（每' + f.spec.unit + '都匹配）';
    var gap = 0, uniform = f.set.length >= 3;
    for (var i = 1; i < f.set.length; i++) { var g = f.set[i] - f.set[i - 1]; if (!gap) gap = g; else if (gap !== g) { uniform = false; break } }
    uniform = uniform && gap > 0 && f.set[0] === f.spec.min;
    var body = f.set.length <= 10 ? f.set.map(function (v) { return fieldLabel(f, v) }).join('、')
      : (fieldLabel(f, f.set[0]) + '、' + fieldLabel(f, f.set[1]) + ' …共 ' + f.set.length + ' 个：' + f.set.join(','));
    return f.spec.cn + '：' + (uniform ? '每 ' + gap + ' ' + f.spec.unit + '（' + body + '）' : body)
  }
  function pad2(n) { return (n < 10 ? '0' : '') + n }
  // 等差且从字段最小值开头 → 视为步长（*/n、0/n 的展开结果）
  function stepOf(f) {
    var s = f.set;
    if (s.length < 3 || s[0] !== f.spec.min) return 0;
    var g = s[1] - s[0];
    if (g < 1) return 0;
    for (var i = 2; i < s.length; i++) if (s[i] - s[i - 1] !== g) return 0;
    return g
  }
  function listText(f) {
    return f.set.length <= 8 ? f.set.join('、') : (f.set.slice(0, 8).join(',') + '…共 ' + f.set.length + ' 个')
  }
  // 连续就写成区间，否则列清单，读起来更像人话
  function compact(f) {
    var s = f.set, i, cont = true;
    for (i = 1; i < s.length; i++) if (s[i] - s[i - 1] !== 1) { cont = false; break }
    if (s.length === 1) return String(s[0]);
    return cont ? (s[0] + '-' + s[s.length - 1]) : listText(f)
  }
  function dowName(f) {
    if (f.set.join(',') === '1,2,3,4,5') return '工作日';
    if (f.set.join(',') === '0,6') return '周末（周六、周日）';
    return '星期' + f.set.map(function (v) { return DOWCN.charAt(v) }).join('、')
  }
  function timeSay(b) {
    var sec = b.sec, min = b.min, hour = b.hour;
    var secSimple = isFullField(sec) || (sec.set.length === 1 && sec.set[0] === 0);
    var oneSec = sec.set.length === 1 ? sec.set[0] : -1;
    var ms = stepOf(min), hs = stepOf(hour), ss = stepOf(sec);
    if (isFullField(sec) && isFullField(min) && isFullField(hour)) return '每秒';
    if (secSimple && min.set.length === 1 && hour.set.length === 1) return pad2(hour.set[0]) + ':' + pad2(min.set[0]) + (oneSec > 0 ? ':' + pad2(oneSec) : '') + ' 整';
    if (secSimple && hour.set.length > 1 && min.set.length <= 2 && hour.set.length * min.set.length <= 6) {
      var arr = [];
      hour.set.forEach(function (hh) { min.set.forEach(function (mm) { arr.push(pad2(hh) + ':' + pad2(mm) + (oneSec > 0 ? ':' + pad2(oneSec) : '')) }) });
      return arr.join('、')
    }
    if (isFullField(hour) && isFullField(min) && ss) return '每 ' + ss + ' 秒';
    if (isFullField(hour) && ms) return '每 ' + ms + ' 分钟';
    if (isFullField(hour) && min.set.length === 1) return '每小时的第 ' + min.set[0] + ' 分';
    if (hs && min.set.length === 1) return '每 ' + hs + ' 小时的第 ' + min.set[0] + ' 分' + (oneSec > 0 ? '（第 ' + oneSec + ' 秒）' : '');
    if (ms) return compact(hour) + ' 时的每 ' + ms + ' 分钟';
    if (secSimple) return compact(hour) + ' 时的第 ' + listText(min) + ' 分';
    return '时∈' + listText(hour) + ' 分∈' + listText(min) + ' 秒∈' + listText(sec)
  }
  function cronSay(p) {
    var b = cronBy(p), mon = b.mon, dom = b.dom, dow = b.dow;
    var monTxt = isFullField(mon) ? '' : ('每年 ' + compact(mon) + ' 月');
    var domTxt = (isFullField(dom) || dom.q) ? '' : ('每月 ' + compact(dom) + ' 日');
    var dowTxt = (isFullField(dow) || dow.q) ? '' : dowName(dow);
    var date = domTxt && dowTxt ? (domTxt + ' 或 ' + dowTxt) : (domTxt || dowTxt);
    date = [monTxt, date].filter(Boolean).join(' 的 ');
    if (!date) date = '每天';
    var note = (domTxt && dowTxt) ? '（日与星期同时限定：标准 crontab 取并集，满足任一项即触发；Quartz 要求其中一段写 ?）' : '';
    return date + ' ' + timeSay(b) + ' 触发' + note
  }
  function cronTimes(p) {
    var b = cronBy(p), out = [], cap = 20000, hs = b.hour.set, ms = b.min.set, ss = b.sec.set;
    for (var i = 0; i < hs.length && out.length < cap; i++) for (var j = 0; j < ms.length && out.length < cap; j++) for (var k = 0; k < ss.length && out.length < cap; k++) out.push(hs[i] * 3600 + ms[j] * 60 + ss[k]);
    out.sort(function (a, c) { return a - c });
    return { times: out, truncated: hs.length * ms.length * ss.length > cap }
  }
  function cronNext(p, from, count) {
    var b = cronBy(p), t = cronTimes(p);
    var dowSet = b.dow.q ? null : b.dow.set, domSet = b.dom.q ? null : b.dom.set;
    var both = !!(dowSet && domSet && dowSet.length !== 7 && domSet.length !== fullSet(b.dom.spec).length);
    var res = [], cur = new Date(from.getFullYear(), from.getMonth(), from.getDate()), guard = 0;
    while (res.length < count && guard++ < 1500) {
      var okM = b.mon.set.indexOf(cur.getMonth() + 1) >= 0;
      var okDom = !domSet || domSet.indexOf(cur.getDate()) >= 0, okDow = !dowSet || dowSet.indexOf(cur.getDay()) >= 0;
      if (okM && (both ? (okDom || okDow) : (okDom && okDow))) {
        for (var i = 0; i < t.times.length && res.length < count; i++) {
          var d = new Date(cur.getFullYear(), cur.getMonth(), cur.getDate(), 0, 0, t.times[i]);
          if (d >= from) res.push(d)
        }
      }
      cur = new Date(cur.getFullYear(), cur.getMonth(), cur.getDate() + 1)
    }
    return { runs: res, scannedDays: guard, truncated: t.truncated }
  }
  function fmtRun(d) {
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()) + ' ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes()) + ':' + pad2(d.getSeconds()) + '（周' + DOWCN.charAt(d.getDay()) + '）'
  }
  H.def('Cron 表达式解释', '开发工具', '5/6 段 cron 逐字段中文解释并预测下几次触发', '⏱', {
    title: 'Cron 表达式解释（Linux crontab / 常见调度器）',
    sample: '*/15 9-18 * * 1-5',
    mount: function (el) {
      el.innerHTML = '<input class="tool-in" placeholder="如：0 9 * * 1-5　或 6 段：0 30 9 * * 1-5" aria-label="cron 表达式">'
        + '<div class="tool-bar"><label class="tool-lbl">模式 <select class="tool-sel"><option value="one" selected>解释输入</option><option value="preset">常见写法速查</option></select></label>'
        + '<label class="tool-lbl">预设 <select class="tool-sel tool-pz"><option value="" selected>自定义（用上方输入）</option></select></label>'
        + '<label class="tool-lbl">预测次数 <input class="tool-num" type="number" value="5" min="1" max="20" style="width:70px"></label>'
        + '<button class="primary tool-run">解释</button><button class="tool-copy">复制结果</button></div><pre class="tool-out"></pre>';
      var pz = one(el, 'tool-pz');
      CRON_PRESET.forEach(function (x) { var o = document.createElement('option'); o.value = x; o.textContent = x; pz.appendChild(o) });
      H.bind(el, function () {
        var mode = one(el, 'tool-sel').value;
        var cnt = clampN(nval(many(el), 0, '预测次数') || 5, 1, 20);
        if (mode === 'preset') {
          var lines = ['常见写法（解释与预测都按当前浏览器本地时区算）', ''];
          CRON_PRESET.forEach(function (e) {
            var p = parseCron(e), nx = cronNext(p, new Date(), 2);
            lines.push(e + '　→　' + cronSay(p));
            lines.push('   ' + p.fields.map(function (f) { return f.raw }).join(' | ') + (p.secImplied ? '（5 段，秒按 0）' : '（6 段）'));
            lines.push('   下两次：' + (nx.runs.length ? nx.runs.map(fmtRun).join('、') : '未来约 4 年内无匹配时刻'));
            lines.push('')
          });
          lines.push('字段顺序：', '  5 段 = 分  时  日  月  星期', '  6 段 = 秒  分  时  日  月  星期',
            '取值：* 任意，a-b 区间，a,b 列举，*/n 或 a/n 步长，? 仅用于 日/星期（不指定）；月份可写 jan–dec，星期可写 sun–sat，7 等同 0（周日）。',
            '不支持：L / W / # 等 Quartz 扩展、年份段、@reboot。');
          H.set(el, lines.join('\n'));
          return
        }
        var expr = one(el, 'tool-pz').value || txt(el);
        var p = parseCron(expr);
        var nx = cronNext(p, new Date(), cnt);
        var out = ['表达式：' + p.raw + (p.secImplied ? '　（5 段写法，秒默认 0）' : '　（6 段写法）'), '读法：' + cronSay(p), '', '逐字段：'];
        p.fields.forEach(function (f, i) {
          var ord = f.ord > 0 ? ('第 ' + f.ord + ' 段  ') : (p.secImplied && i === 0 ? '（补的秒）  ' : '');
          out.push('  ' + padR(ord, 10) + padR('「' + f.raw + '」', 12) + fieldText(f))
        });
        var stepNotes = [];
        p.fields.forEach(function (f) { f.steps.forEach(function (s) { if (stepNotes.indexOf(s) < 0) stepNotes.push(s) }) });
        if (stepNotes.length) { out.push('', '步长展开：' + stepNotes.join('；')) }
        out.push('', '未来 ' + cnt + ' 次触发（本地时区）：');
        if (!nx.runs.length) out.push('  扫描 ' + nx.scannedDays + ' 天（约 ' + Math.round(nx.scannedDays / 365) + ' 年）都没有匹配时刻——这个表达式可能永远不触发（例如 2 月 30 日、或月份与日期互相矛盾）。');
        else nx.runs.forEach(function (d, i) { out.push('  ' + (i + 1) + ') ' + fmtRun(d)) });
        if (nx.truncated) out.push('  （每秒级频率，日内时刻只枚举前 20000 个）');
        out.push('', '注意：',
          '· 调度器按它自己进程的时区解释，跨夏令时可能出现 1 小时漂移；生产环境请核对服务器时区。',
          '· 日 与 星期 都限定具体值时，Linux crontab 取并集（任一命中就跑），不是交集——最容易踩的坑。',
          '· Quartz / Spring @Scheduled 用 6～7 段且要求日或星期写 ?，与 Linux 的 5 段约定不完全兼容；本工具按 5/6 段标准解析。',
          '· 分钟级任务里 1-5 与 5-1 不等价，区间不会回绕。');
        H.set(el, out.join('\n'))
      });
      H.bindCopy(el)
    }
  });

  // ---------- ⑫ 尺码对照 ----------
  // [脚长cm, EU, US男, US女, UK]
  var SHOE = [
    ['22.0', '35', '3.5', '5', '3'], ['22.5', '36', '4', '5.5', '3.5'], ['23.0', '36.5', '4.5', '6', '4'],
    ['23.5', '37.5', '5', '6.5', '4.5'], ['24.0', '38', '6', '7.5', '5.5'], ['24.5', '38.5', '6.5', '8', '6'],
    ['25.0', '39', '7', '8.5', '6.5'], ['25.5', '40', '7.5', '9', '7'], ['26.0', '40.5', '8', '9.5', '7.5'],
    ['26.5', '41', '8.5', '10', '7.5'], ['27.0', '42', '9', '10.5', '8'], ['27.5', '42.5', '9.5', '11', '8.5'],
    ['28.0', '43', '9.5', '—', '9'], ['28.5', '44', '10', '12', '9.5'], ['29.0', '44.5', '10.5', '—', '10'],
    ['29.5', '45', '11', '—', '10.5'], ['30.0', '46', '11.5', '—', '11'], ['30.5', '46.5', '12', '—', '11.5'],
    ['31.0', '47', '12.5', '—', '12']
  ];
  // [号, 号型, 胸围, 腰围, 身高, 体重kg]
  var CLOTH = [
    ['XS', '165/84A', '84-88', '74-78', '163-167', '50-57'],
    ['S', '170/88A', '88-92', '78-82', '168-172', '57-65'],
    ['M', '175/92A', '92-97', '82-86', '173-177', '65-72'],
    ['L', '180/96A', '97-102', '86-90', '178-182', '72-80'],
    ['XL', '185/100A', '102-107', '90-94', '183-187', '80-87'],
    ['2XL', '190/104A', '107-113', '94-100', '185-190', '87-95'],
    ['3XL', '195/108A', '113-119', '100-106', '188-195', '95-105']
  ];
  var SHOE_HEAD = ['脚长cm', 'EU 欧码', 'US 男', 'US 女', 'UK 英码'];
  function inRange(v, s) { var a = s.split('-'); return v >= Number(a[0]) && v <= Number(a[1]) }
  function shoeTable(hit) {
    var L = [padR(SHOE_HEAD[0], 9) + padR(SHOE_HEAD[1], 9) + padR(SHOE_HEAD[2], 8) + padR(SHOE_HEAD[3], 8) + SHOE_HEAD[4], '————————————————————————————'];
    SHOE.forEach(function (r) {
      L.push(padR(r[0], 9) + padR(r[1], 9) + padR(r[2], 8) + padR(r[3], 8) + r[4] + (r === hit ? '　← 命中' : ''))
    });
    return L.join('\n')
  }
  function clothTable(hit) {
    var L = [padR('号', 6) + padR('号型', 12) + padR('胸围cm', 10) + padR('腰围cm', 10) + padR('身高cm', 10) + '体重kg', '————————————————————————————————'];
    CLOTH.forEach(function (r) { L.push(padR(r[0], 6) + padR(r[1], 12) + padR(r[2], 10) + padR(r[3], 10) + padR(r[4], 10) + r[5] + (r === hit ? '　← 建议' : '')) });
    return L.join('\n')
  }
  function shoeLookup(q, col) {
    col = col || 'auto';
    if (!String(q || '').trim()) return shoeTable(null);
    var v = Number(String(q).replace(/[^\d.]/g, ''));
    if (!v || isNaN(v)) throw new Error('请填写数字，例如脚长 26 或欧码 42');
    if (col === 'auto') {
      if (v >= 15 && v <= 33) col = 'cm';
      else if (v >= 34 && v <= 48) col = 'eu';
      else throw new Error('「' + q + '」判断不出是哪国码：15-33 当脚长 cm、34-48 当 EU；US/UK 请在「鞋码输入列」指定');
    }
    var idx = { cm: 0, eu: 1, usm: 2, usf: 3, uk: 4 }[col];
    if (idx === undefined) throw new Error('未知的鞋码列：' + col);
    var hit = null, near = null, best = 1e9;
    SHOE.forEach(function (r) {
      var rv = parseFloat(r[idx]);
      if (!isFinite(rv) || r[idx] === '—') return;
      var d = Math.abs(rv - v);
      if (d < 0.26 && !hit) hit = r;
      if (d < best) { best = d; near = r }
    });
    if (!hit) return shoeTable(null) + '\n\n没找到「' + q + '」所在行，最接近：' + near.join(' / ') + '（' + SHOE_HEAD[idx] + ' ' + near[idx] + '，差 ' + best.toFixed(1) + '）\n注：42.5、44.5 这类半码在不同体系里并非都存在。';
    return shoeTable(hit) + '\n\n' + q + '（' + SHOE_HEAD[idx] + '）→ 脚长 ' + hit[0] + ' cm　EU ' + hit[1] + '　US 男 ' + hit[2] + '　US 女 ' + hit[3] + '　UK ' + hit[4];
  }
  function clothLookup(q) {
    if (!String(q || '').trim()) return clothTable(null);
    var v = Number(String(q).replace(/[^\d.]/g, ''));
    if (!v || isNaN(v)) throw new Error('请填写胸围厘米数，例如 96');
    var hit = null;
    CLOTH.forEach(function (r) { if (inRange(v, r[2])) hit = hit || r });
    if (!hit) {
      var first = v < Number(CLOTH[0][2].split('-')[0]);
      hit = first ? CLOTH[0] : CLOTH[CLOTH.length - 1];
      return clothTable(hit) + '\n\n胸围 ' + v + ' cm 不在 XS–3XL 的常规区间内，按' + (first ? '最小' : '最大') + '档给参考：' + hit[0] + '（' + hit[1] + '）。'
    }
    return clothTable(hit) + '\n\n胸围 ' + v + ' cm → 建议 ' + hit[0] + '（号型 ' + hit[1] + '，身高参考 ' + hit[4] + ' cm）';
  }
  var SHOE_NOTE = ['', '口径与局限：',
    '· 这是跨品牌通用对照（运动/休闲鞋常见取整方式），不是任何品牌的数据；同码不同品牌楦型差 ±1 码很普遍。',
    '· 最可靠的办法是量脚长：傍傍晚站直，脚后跟靠墙，量墙到最长脚趾的距离，再加 0.3–0.8 cm 松量后按 cm 选码。',
    '· 脚背高、脚偏宽建议加半码；皮鞋与运动鞋的松量不同（皮鞋贴身、运动鞋留厚袜空间）。',
    '· US 码男女不同（女码约等于男码 +1.5），别只看数字；UK 与 US 男码也不是简单加 1。',
    '· 童装用年龄/身高号，成人表的 S–3XL 不适用于儿童。',
    '· 上衣表按国标号型（如 175/92A，A 为正常体型）整理，欧美版型通常偏大 1 码，日韩偏小。'].join('\n');
  H.def('尺码对照表', '生活工具', '鞋码 EU/US/UK/cm 与上衣 S–3XL 通用对照', '⚞', {
    title: '尺码对照表（鞋码 / 上衣）',
    sample: '26',
    mount: function (el) {
      el.innerHTML = '<input class="tool-in" placeholder="鞋码填脚长 cm 或码数（如 26 / 42）；上衣填胸围 cm；留空出全表" aria-label="尺码数值">'
        + '<div class="tool-bar"><label class="tool-lbl">查哪张 <select class="tool-sel"><option value="both" selected>鞋 + 上衣</option><option value="shoe">只看鞋码</option><option value="cloth">只看上衣</option></select></label>'
        + '<label class="tool-lbl">鞋码输入列 <select class="tool-sel tool-col"><option value="auto" selected>自动判断</option><option value="cm">脚长 cm</option><option value="eu">EU</option><option value="usm">US 男</option><option value="usf">US 女</option><option value="uk">UK</option></select></label>'
        + '<button class="primary tool-run">查表</button><button class="tool-copy">复制对照表</button></div><pre class="tool-out"></pre>';
      H.bind(el, function () {
        var mode = one(el, 'tool-sel').value, col = one(el, 'tool-col').value, q = txt(el).trim();
        var out = [];
        if (mode === 'shoe' || mode === 'both') out.push('【鞋码】', shoeLookup(q, col));
        if (mode === 'cloth' || mode === 'both') out.push('', '【上衣 S–3XL】', clothLookup(mode === 'cloth' ? q : ''));
        out.push(SHOE_NOTE);
        H.set(el, out.join('\n'))
      });
      H.bindCopy(el)
    }
  });

  // ---------- ⑫ 番茄钟 ----------
  var pomoBound = false, POMO_STOP = null;
  H.def('番茄钟', '办公工具', '工作/短休/长休轮次计时，标签页标题显示剩余', '◷', {
    title: '番茄钟（本地计时，不联网）',
    sample: '整理本周周报',
    mount: function (el) {
      el.innerHTML = '<input class="tool-in" value="专注工作" placeholder="本轮任务名，会出现在标签页标题里" aria-label="任务名">'
        + '<div class="tool-bar"><label class="tool-lbl">工作 <input class="tool-num" type="number" min="1" max="180" value="25"> 分</label>'
        + '<label class="tool-lbl">短休 <input class="tool-num" type="number" min="1" max="60" value="5"> 分</label>'
        + '<label class="tool-lbl">长休 <input class="tool-num" type="number" min="1" max="120" value="15"> 分</label>'
        + '<label class="tool-lbl">每几轮长休 <input class="tool-num" type="number" min="2" max="12" value="4"></label>'
        + '<label class="tool-lbl">提醒 <select class="tool-sel"><option value="title" selected>只更新标题</option><option value="sound">标题 + 提示音</option><option value="none">不提醒</option></select></label></div>'
        + '<div class="tool-bar"><button class="primary tool-run">开始 / 暂停</button>'
        + '<button class="tool-now tool-reset">重置</button><button class="tool-now tool-skip">跳过本阶段</button>'
        + '<button class="tool-copy">复制记录</button></div><pre class="tool-out"></pre>';
      var DEF = { work: 25, short: 5, long: 15, every: 4 };
      var st = { phase: 'work', round: 1, endAt: 0, left: 0, running: false, timer: 0, log: [], title0: null, cfg: DEF, done: 0 };
      function cfg() {
        var n = many(el);
        return { work: clampN(nval(n, 0, '工作分钟') || 25, 1, 180), short: clampN(nval(n, 1, '短休分钟') || 5, 1, 60), long: clampN(nval(n, 2, '长休分钟') || 15, 1, 120), every: clampN(Math.round(nval(n, 3, '长休间隔') || 4), 2, 12) }
      }
      function phaseName(p) { return p === 'work' ? '专注' : p === 'short' ? '短休' : '长休' }
      function phaseMin(p) { return p === 'work' ? st.cfg.work : p === 'short' ? st.cfg.short : st.cfg.long }
      function stopTimer() { if (st.timer) { clearInterval(st.timer); st.timer = 0 } }
      // 离开工具时 realBody 会被 innerHTML 换掉，节点脱离文档 → 自己把定时器收掉，绝不留后台轮询
      function detached() { return !document.body || !document.body.contains(el) }
      function baseTitle() { if (st.title0 === null) st.title0 = document.title; return st.title0 }
      function setTitle(s) { try { document.title = s } catch (e) { } }
      function render() {
        var secs = Math.max(0, Math.ceil((st.running ? (st.endAt - Date.now()) : st.left) / 1000));
        var mm = Math.floor(secs / 60), ss = secs % 60;
        var total = phaseMin(st.phase) * 60, pct = total ? Math.round((1 - st.left / (total * 1000 || 1)) * 100) : 0;
        var bar = '';
        var filled = Math.round(pct / 5);
        for (var i = 0; i < 20; i++) bar += i < filled ? '▇' : '▁';
        var L = ['第 ' + st.round + ' 轮 · ' + phaseName(st.phase) + '　' + padL(String(mm), 2, '0') + ':' + pad2(ss) + '　（设定 ' + phaseMin(st.phase) + ' 分钟）',
          '[' + bar + '] ' + clampN(pct, 0, 100) + '%', '',
          st.running ? '进行中：剩余时间按结束时间戳算，标签页被浏览器降频也不会走偏。' : (st.log.length ? '已暂停，点「开始 / 暂停」继续。' : '点「开始 / 暂停」起跑；配置改完记得重置才生效。'), ''];
        if (st.log.length) {
          L.push('记录：');
          st.log.forEach(function (x, i) { L.push('  ' + (i + 1) + ') ' + x) });
          L.push('', '完成专注 ' + st.done + ' 段。')
        }
        L.push('', '边界说明：',
          '· 只在本页面运行，关掉标签页或切到别的工具就停止计时（离开时定时器会被清掉，不占后台）。',
          '· 浏览器不会在后台标签页里跑高精度计时，最小剩余可能有 1 秒左右抖动。',
          '· 无系统通知/震动（需要授权与 Service Worker，本站不接），到点只改标题与提示音。',
          '· 提示音受浏览器自动播放策略限制：从没点过页面的情况下可能被静音。',
          '· 数据不落盘：刷新页面记录就没了，只适合单次专注，长期统计请用专门应用。');
        H.set(el, L.join('\n'));
        if (st.running) setTitle('(' + phaseName(st.phase) + ' ' + padL(String(mm), 2, '0') + ':' + pad2(ss) + ') ' + (txt(el).trim() || '番茄钟'));
      }
      function tick() {
        if (detached()) { st.running = false; stopTimer(); setTitle(baseTitle()); return }
        if (Date.now() >= st.endAt) { finishPhase() } else { st.left = st.endAt - Date.now(); render() }
      }
      function beep() {
        try {
          var AC = window.AudioContext || window.webkitAudioContext;
          if (!AC) return;
          var ac = new AC(), o = ac.createOscillator(), g = ac.createGain();
          o.connect(g); g.connect(ac.destination);
          o.type = 'sine'; o.frequency.value = 880; g.gain.value = 0.08;
          o.start(); o.stop(ac.currentTime + 0.45);
          o.onended = function () { try { ac.close() } catch (e) { } }
        } catch (e) { }
      }
      function finishPhase() {
        var label = phaseName(st.phase), mins = phaseMin(st.phase);
        st.log.push(new Date().toLocaleTimeString() + '　' + label + ' ' + mins + ' 分钟 完成（第 ' + st.round + ' 轮）');
        if (st.phase === 'work') { st.done++; st.phase = (st.round % st.cfg.every === 0) ? 'long' : 'short' }
        else { st.phase = 'work'; st.round++ }
        st.cfg = cfg();
        st.left = phaseMin(st.phase) * 60000; st.endAt = Date.now() + st.left;
        if (one(el, 'tool-sel').value === 'sound') beep();
        render()
      }
      H.bind(el, function () {
        if (detached()) throw new Error('工具已离开页面');
        if (st.running) { st.running = false; st.left = Math.max(0, st.endAt - Date.now()); stopTimer(); setTitle(baseTitle()); render(); return }
        st.cfg = cfg();
        if (st.left <= 0) st.left = phaseMin(st.phase) * 60000;
        st.endAt = Date.now() + st.left; st.running = true;
        stopTimer(); st.timer = setInterval(tick, 1000);
        render()
      });
      one(el, 'tool-reset').onclick = function () {
        st.running = false; stopTimer(); st.phase = 'work'; st.round = 1; st.done = 0; st.log = [];
        st.cfg = cfg(); st.left = st.cfg.work * 60000; st.endAt = 0;
        setTitle(baseTitle()); render()
      };
      one(el, 'tool-skip').onclick = function () {
        if (!st.cfg) { try { st.cfg = cfg() } catch (e) { H.set(el, '✗ ' + H.errText(e)); return } }
        if (st.running) st.log.push(new Date().toLocaleTimeString() + '　' + phaseName(st.phase) + ' 被跳过');
        finishPhase();
        if (!st.running) { st.left = phaseMin(st.phase) * 60000; st.endAt = Date.now() + st.left }
        render()
      };
      H.bindCopy(el, function () { return st.log.join('\n') });
      try { st.cfg = cfg(); st.left = st.cfg.work * 60000 } catch (e) { }
      render();
      // 再次进入本工具时先收掉上一个实例的计时器；pagehide 监听整页只挂一次，永远指向当前实例
      if (POMO_STOP) POMO_STOP();
      POMO_STOP = function () { st.running = false; stopTimer(); setTitle(baseTitle()) };
      if (!pomoBound && window.addEventListener) {
        pomoBound = true;
        window.addEventListener('pagehide', function () { if (POMO_STOP) POMO_STOP() })
      }
    }
  });

  // ---------- ⑭ 设计：渐变 / 阴影 / 流体字号 / 占位图 ----------
  function gradCss(type, angle, stops) {
    var list = stops.map(function (s) { return s.color + (s.pos ? ' ' + s.pos : '') }).join(', ');
    if (type === 'radial') return 'radial-gradient(circle at 50% 50%, ' + list + ')';
    if (type === 'conic') return 'conic-gradient(from ' + angle + 'deg at 50% 50%, ' + list + ')';
    return 'linear-gradient(' + angle + 'deg, ' + list + ')'
  }
  // 往白（pct>0）或往黑（pct<0）推，用来给占位图/图标算同色系的辅助线
  function shadeOf(color, pct) {
    var c = parseColor(color);
    if (!c) return color;
    var t = pct / 100;
    function one(v) { return Math.round(t >= 0 ? v + (255 - v) * t : v * (1 + t)) }
    return 'rgba(' + one(c.r) + ', ' + one(c.g) + ', ' + one(c.b) + ', ' + (Math.round(c.a * 1000) / 1000) + ')'
  }
  function shadowLayers(text) {
    var parts = splitStops(String(text || '')), out = [];
    parts.forEach(function (line, i) {
      var inset = /(^|\s)inset(\s|$)/i.test(line);
      var body = line.replace(/(^|\s)inset(\s|$)/i, ' ').trim();
      var m = /^(-?[\d.]+)(?:px)?\s+(-?[\d.]+)(?:px)?(?:\s+(-?[\d.]+)(?:px)?)?(?:\s+(-?[\d.]+)(?:px)?)?\s+(.+)$/.exec(body);
      if (!m) throw new Error('第 ' + (i + 1) + ' 层看不懂：「' + line + '」，每行写「x  y  模糊  扩散  颜色 [inset]」，例如 0 4px 12px rgba(15,40,80,.18)');
      var color = m[5].trim();
      if (!parseColor(color)) throw new Error('第 ' + (i + 1) + ' 层的颜色认不出来：「' + color + '」（支持 #hex、rgb()/rgba()、hsl()、常用英文色名）');
      out.push({ x: Number(m[1]), y: Number(m[2]), blur: Math.max(0, Number(m[3] || 0)), spread: Number(m[4] || 0), color: color, inset: inset })
    });
    if (!out.length) throw new Error('至少写一层，例如 0 4px 12px rgba(15,40,80,.18)');
    if (out.length > 6) throw new Error('一共 ' + out.length + ' 层，超过 6 层重绘开销明显上升，建议合并');
    return out
  }
  function shadowCss(ls) {
    return ls.map(function (l) { return (l.inset ? 'inset ' : '') + l.x + 'px ' + l.y + 'px ' + l.blur + 'px ' + l.spread + 'px ' + l.color }).join(', ')
  }
  function clampOf(min, max, vMin, vMax) {
    if (!(min > 0) || !(max > 0)) throw new Error('字号要填正数（px）');
    if (!(vMin > 0) || !(vMax > 0)) throw new Error('视口要填正数（px）');
    if (vMax <= vMin) throw new Error('视口区间倒置：最大视口 ' + vMax + 'px 必须大于最小视口 ' + vMin + 'px');
    if (max < min) throw new Error('字号区间倒置：最大字号 ' + max + 'px 不能小于最小字号 ' + min + 'px');
    var slope = (max - min) / (vMax - vMin), inter = min - slope * vMin, vw = slope * 100;
    var rem = function (px) { return Math.round(px / 16 * 10000) / 10000 };
    var pref;
    if (Math.abs(inter) < 0.005) pref = (Math.round(vw * 1000) / 1000) + 'vw';
    else if (Math.abs(vw) < 0.0005) pref = rem(inter) + 'rem';
    else pref = rem(Math.abs(inter)) + 'rem ' + (inter < 0 ? '-' : '+') + ' ' + (Math.round(Math.abs(vw) * 1000) / 1000) + 'vw';
    function at(vp) { return vp <= vMin ? min : (vp >= vMax ? max : inter + slope * vp) }
    return {
      min: min, max: max, vMin: vMin, vMax: vMax, slope: slope, inter: inter, vw: vw, pref: pref,
      at: at
    }
  }
  function dataURLBlob(u) {
    var a = String(u).split(','), mime = (/^data:([^;]+)/.exec(a[0]) || [, 'image/png'])[1];
    var bin = atob(a[1] || ''), arr = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
    return new Blob([arr], { type: mime })
  }

  H.def('CSS 渐变生成器', '设计工具', '线性/径向/锥形渐变与多色标，直接出可粘贴 CSS', '▨', {
    title: 'CSS 渐变生成器（linear / radial / conic）',
    sample: '#168cff 0%\n#8a58ff 45%\n#00d2ff 100%',
    mount: function (el) {
      el.innerHTML = '<textarea class="tool-in" rows="5" placeholder="每行一个色标：#168cff 0%（位置可省略）。也支持 red、rgb(1,2,3)、hsl(200,60%,50%)；同一行用逗号分开也行" aria-label="色标"></textarea>'
        + '<div class="tool-bar"><label class="tool-lbl">类型 <select class="tool-sel"><option value="linear" selected>线性 linear</option><option value="radial">径向 radial</option><option value="conic">锥形 conic</option></select></label>'
        + '<label class="tool-lbl">角度 <input class="tool-num" type="number" value="90" min="-360" max="360" step="5" style="width:80px"> deg</label>'
        + '<label class="tool-lbl">输出 <select class="tool-sel tool-unit"><option value="css" selected>CSS 片段</option><option value="var">CSS 变量写法</option><option value="tw">Tailwind 任意值</option></select></label>'
        + '<button class="primary tool-run">生成</button><button class="tool-copy">复制 CSS</button></div><pre class="tool-out"></pre>';
      var code = '';
      H.bind(el, function () {
        var stops = parseStops(txt(el));
        var type = one(el, 'tool-sel').value, ang = Number(one(el, 'tool-num').value) || 0;
        var unit = one(el, 'tool-unit').value;
        ang = ((ang % 360) + 360) % 360;
        var g = gradCss(type, ang, stops);
        var block;
        if (unit === 'css') {
          code = ['.box {', '  background-color: ' + stops[0].color + ';   /* 不支持渐变时的兜底色 */', '  background-image: ' + g + ';', '}'].join('\n')
        } else if (unit === 'var') {
          code = [':root {', '  --brand-gradient: ' + g + ';', '}', '', '.hero {', '  background-image: var(--brand-gradient);', '}'].join('\n')
        } else {
          code = ['<!-- Tailwind 任意值：方括号里的空格必须写成下划线 -->', '<div class="bg-[' + g.replace(/ /g, '_') + ']">…</div>', '', '/* 也可直接写在 style 里 */', '<div style="background-image: ' + g + '">…</div>'].join('\n')
        }
        var notes = ['色标 ' + stops.length + ' 个：' + stops.map(function (s) { return s.color + (s.pos ? '@' + s.pos : '') }).join(' → '), ''];
        if (type === 'linear') notes.push('角度：CSS 里 0deg 指向正上方、顺时针增大（90deg = 到右，180deg = 到下方）。口语等价写法 to bottom = 180deg。');
        if (type === 'radial') notes.push('固定为 circle at 50% 50%；要椭圆自己改成 ellipse at center。角度参数对径向无效，已忽略。');
        if (type === 'conic') notes.push('conic-gradient 从 from 角度起顺时针扫满一圈；兼容性 Chrome/Edge 85+、Firefox 83+、Safari 12.1+，老浏览器请留兜底色。');
        notes.push('省略位置的色标由浏览器均分；建议首尾显式写 0% 与 100%，避免各引擎插值差异。');
        notes.push('需要半透明就写 rgba() 或 8 位 hex（#rrggbbaa）；不透明→透明的中段会发灰，最好把透明端也设成同色相（如 rgba(22,140,255,0)）。');
        notes.push('无障碍：渐变上的文字要单独验对比度（用「颜色对比度」工具），别把正文压在条纹最密的区域；标题层建议再垫一层半透明遮罩。');
        notes.push('只生成 CSS 文本，不写文件、不外链；预览直接用你填的颜色串，浏览器认不出的写法会显示成没背景。');
        el.querySelector('.tool-out').innerHTML = '<div style="height:96px;border-radius:12px;border:1px solid #d7eaff;background-color:' + H.escHtml(stops[0].color) + ';background-image:' + H.escHtml(g) + '"></div>'
          + '<pre style="margin:10px 0 0;white-space:pre-wrap">' + H.escHtml(code) + '</pre>'
          + '<pre style="margin:10px 0 0;white-space:pre-wrap;color:#456caa">' + H.escHtml(notes.join('\n')) + '</pre>'
      });
      H.bindCopy(el, function () { return code })
    }
  });

  H.def('盒阴影生成器', '设计工具', '多层 box-shadow 参数化，实时预览并出 CSS', '▩', {
    title: '盒阴影生成器（多层 box-shadow）',
    sample: '0 1px 2px rgba(15,40,80,.08)\n0 8px 24px rgba(15,40,80,.16)',
    mount: function (el) {
      el.innerHTML = '<textarea class="tool-in" rows="5" placeholder="每行一层：x 偏移  y 偏移  模糊  扩散  颜色 [inset]，例如&#10;0 8px 24px rgba(15,40,80,.16)&#10;0 2px 4px rgba(15,40,80,.1) inset" aria-label="阴影层"></textarea>'
        + '<div class="tool-bar"><label class="tool-lbl">预设 <select class="tool-sel"><option value="" selected>自定义（用上方每行一层）</option><option value="card">卡片浮起</option><option value="soft">柔和多层</option><option value="press">按下内嵌</option><option value="hard">硬边（无模糊）</option><option value="glow">外发光</option></select></label>'
        + '<label class="tool-lbl">预览底色 <input class="tool-color" type="color" value="#eff7ff"></label>'
        + '<button class="primary tool-run">生成</button><button class="tool-copy">复制 CSS</button></div><pre class="tool-out"></pre>';
      var PRE = {
        card: '0 1px 2px rgba(15,40,80,.06)\n0 8px 20px rgba(15,40,80,.14)',
        soft: '0 2px 4px rgba(20,50,110,.05)\n0 8px 16px rgba(20,50,110,.07)\n0 24px 48px rgba(20,50,110,.10)',
        press: '0 2px 6px rgba(15,40,80,.12) inset\n0 -1px 0 rgba(255,255,255,.6)',
        hard: '6px 6px 0 0 #168cff',
        glow: '0 0 12px 2px rgba(22,140,255,.55)\n0 0 32px 8px rgba(138,88,255,.30)'
      };
      var code = '';
      H.bind(el, function () {
        var key = one(el, 'tool-sel').value;
        var src = key && PRE[key] ? PRE[key] : txt(el);
        var ls = shadowLayers(src), css = shadowCss(ls);
        var bg = one(el, 'tool-color').value;
        code = '.box {\n  background: ' + bg + ';\n  box-shadow: ' + css + ';\n}';
        el.querySelector('.tool-out').innerHTML = '<div style="padding:22px;background:' + H.escHtml(bg) + ';border-radius:14px;display:flex;gap:18px;align-items:center;justify-content:center;flex-wrap:wrap">'
          + '<div style="width:96px;height:64px;border-radius:12px;background:#fff;box-shadow:' + H.escHtml(css) + '"></div>'
          + '<div style="width:64px;height:64px;border-radius:50%;background:#fff;box-shadow:' + H.escHtml(css) + '"></div></div>'
          + '<pre style="margin:10px 0 0;white-space:pre-wrap">' + H.escHtml(code) + '</pre>'
          + '<pre style="margin:10px 0 0;white-space:pre-wrap">' + H.escHtml(['层数：' + ls.length + '（' + ls.map(function (l) { return (l.inset ? 'inset ' : '') + l.x + '/' + l.y + '/blur ' + l.blur + '/spread ' + l.spread }).join('，') + '）', '',
            '要点：',
            '· 顺序由下往上叠：写在前面的层显示在最上面。',
            '· inset 阴影画在元素内侧，需要元素有背景色才明显；inset 与外阴影可混写，但 inset 建议放前面。',
            '· 模糊为 0、扩散为 0、偏移整数 → 硬边阴影（新粗野主义风格），适合装饰不适合层级暗示。',
            '· 阴影不会撑大点击区域也不会被布局看见，别用它做分隔线的替代品（对比度弱的界面上会糊）。',
            '· 无障碍：阴影不能表达「选中/聚焦」这类关键状态，focus 请用 outline 或 border。',
            '· 大量阴影会拖慢低端设备，滚动列表里的项建议只用一层。'].join('\n')) + '</pre>'
      });
      H.bindCopy(el, function () { return code })
    }
  });

  H.def('响应式字号生成器', '设计工具', '最小/最大字号与视口区间 → clamp() 流体字号', '⤢', {
    title: '响应式字号生成器（clamp + rem/vw）',
    sample: '',
    // 控件顺序：最小字号(.tool-in) → 最大字号 / 最小视口 / 最大视口(.tool-num)；「单位」是下拉，不填
    samples: ['16', '28', '375', '1440'],
    mount: function (el) {
      el.innerHTML = '<label class="tool-lbl">最小字号（px） <input class="tool-in" type="number" value="16" min="1" max="200" step="1" style="width:90px" aria-label="最小字号 px"></label>'
        + '<div class="tool-bar"><label class="tool-lbl">最大字号 <input class="tool-num" type="number" value="24" min="1" max="300" style="width:70px"> px</label>'
        + '<label class="tool-lbl">最小视口 <input class="tool-num" type="number" value="375" min="1" max="4000" style="width:80px"> px</label>'
        + '<label class="tool-lbl">最大视口 <input class="tool-num" type="number" value="1440" min="1" max="4000" style="width:80px"> px</label>'
        + '<label class="tool-lbl">单位 <select class="tool-sel"><option value="rem" selected>rem（推荐）</option><option value="px">px</option></select></label>'
        + '<button class="primary tool-run">生成</button><button class="tool-copy">复制 CSS</button></div><pre class="tool-out"></pre>';
      var n = many(el, 'tool-num');
      var code = '';
      H.bind(el, function () {
        var min = Number(one(el, 'tool-in').value);
        var r = clampOf(min, nval(n, 0, '最大字号'), nval(n, 1, '最小视口'), nval(n, 2, '最大视口'));
        var useRem = one(el, 'tool-sel').value === 'rem', u = useRem ? 16 : 1, un = useRem ? 'rem' : 'px';
        var f = function (px) { return (Math.round(px / u * 10000) / 10000) + un };
        var rd = function (v) { return Math.round(v * 1000) / 1000 };
        var a = r.inter / u, b = r.vw, pref;
        if (Math.abs(a) < 0.0005) pref = rd(b) + 'vw';
        else if (Math.abs(b) < 0.0005) pref = rd(a) + un;
        else pref = rd(Math.abs(a)) + un + ' ' + (a < 0 ? '- ' : '+ ') + rd(Math.abs(b)) + 'vw';
        var fluid = 'clamp(' + f(r.min) + ', calc(' + pref + '), ' + f(r.max) + ')';
        code = [':root {',
          '  /* 1rem = 16px 的换算；html 保持 font-size:100% 用户缩放才生效 */',
          '  --fs-min: ' + f(r.min) + ';        /* 最小 ' + r.min + 'px @ ' + r.vMin + 'px 视口 */',
          '  --fs-max: ' + f(r.max) + ';        /* 最大 ' + r.max + 'px @ ' + r.vMax + 'px 视口 */',
          '  --fs-fluid: ' + fluid + ';',
          '}', '',
          '.fluid-title {', '  font-size: var(--fs-fluid);', '  line-height: 1.4;', '}', '',
          '/* 不想用变量时的一行写法 */',
          '.one-liner { font-size: ' + fluid + '; }'].join('\n');
        var pts = [320, r.vMin, 375, 414, 640, 768, 1024, r.vMax, 1280, 1440, 1920].filter(function (v, i, arr) { return v > 0 && arr.indexOf(v) === i }).sort(function (x, y) { return x - y });
        var tab = ['视口 → 实际字号（未计浏览器/系统缩放）'].concat(pts.map(function (vp) {
          var px = r.at(vp);
          var why = vp <= r.vMin ? '锁在最小值' : (vp >= r.vMax ? '锁在最大值' : '线性区间内');
          return padR(vp + ' px', 10) + padR(px.toFixed(1) + ' px', 12) + padR((px / 16).toFixed(3) + ' rem', 12) + why
        }));
        H.set(el, [code, '', tab.join('\n'), '',
          '换算：斜率 ' + (Math.round(r.slope * 1e5) / 1e5) + ' px/px（视口每宽 100px，字号变 ' + (r.slope * 100).toFixed(2) + ' px），截距 ' + r.inter.toFixed(2) + ' px。', '',
          '注意：',
          '· 用 rem 才尊重用户在系统/浏览器里设的基准字号；写 px 会顶掉放大设置，正文别这么干。',
          '· 正文最小值建议 ≥ 1rem（16px），标题也别超 1.5em 的行宽失控；WCAG 只要求能放大 200% 不破版。',
          '· clamp 只管字号：内边距、间距、行高、图片高度要各自 clamp，否则小屏挤、大屏空。',
          '· 低于最小视口 / 高于最大视口时字号固定，不再变化——这是 clamp 上下限的作用，别指望它无限缩放。',
          '· 1rem 按 16px 折算；若你在 :root 上改过 font-size，请把本页数值按你的基准重算。',
          '· 流体字号在 768px 附近增长最快，注意标题换行了没：可配 text-wrap: balance（Chrome 114+ / Safari 17.5+）。'].join('\n'))
      });
      H.bindCopy(el, function () { return code })
    }
  });

  H.def('占位图生成器', '设计工具', '尺寸+底色+文字出图，Canvas 本地生成 PNG 下载', '▦', {
    title: '占位图 / Placeholder 生成器（本地 Canvas）',
    sample: '示例图',
    mount: function (el) {
      el.innerHTML = '<input class="tool-in" placeholder="图上文字，留默认则显示 宽×高" aria-label="图上文字">'
        + '<div class="tool-bar"><label class="tool-lbl">宽 <input class="tool-num" type="number" value="800" min="16" max="4096" style="width:80px"></label>'
        + '<label class="tool-lbl">高 <input class="tool-num" type="number" value="450" min="16" max="4096" style="width:80px"></label>'
        + '<label class="tool-lbl">比例 <select class="tool-sel"><option value="" selected>自定义</option><option value="16:9">16:9</option><option value="4:3">4:3</option><option value="1:1">1:1</option><option value="3:4">3:4</option><option value="9:16">9:16</option><option value="1200:630">OG 1200×630</option></select></label>'
        + '<label class="tool-lbl">底色 <input class="tool-color" type="color" value="#dcecff"></label>'
        + '<label class="tool-lbl">装饰 <select class="tool-sel tool-deco"><option value="none" selected>纯色</option><option value="diag">对角线</option><option value="grid">网格</option><option value="cross">十字标记</option></select></label>'
        + '<label class="tool-lbl">格式 <select class="tool-sel tool-fmt"><option value="image/png" selected>PNG</option><option value="image/jpeg">JPEG</option><option value="image/webp">WebP</option></select></label>'
        + '<button class="primary tool-run">生成</button><button class="tool-dl">下载图片</button><button class="tool-copy">复制 DataURL</button></div><pre class="tool-out"></pre>';
      var last = { url: '', name: 'placeholder.png' };
      H.bind(el, function () {
        var ns = many(el);
        var w = clampN(Math.round(nval(ns, 0, '宽')), 16, 4096), h = clampN(Math.round(nval(ns, 1, '高')), 16, 4096);
        var ratio = one(el, 'tool-sel').value;
        if (ratio) { var pr = ratio.split(':'); h = clampN(Math.round(w * Number(pr[1]) / Number(pr[0])), 16, 4096) }
        var bg = one(el, 'tool-color').value;
        var label = txt(el).trim() || (w + ' × ' + h);
        var deco = one(el, 'tool-deco').value, fmt = one(el, 'tool-fmt').value;
        var cv = document.createElement('canvas');
        cv.width = w; cv.height = h;
        var ctx = ctx2d(cv);
        var bgc = parseColor(bg) || { r: 220, g: 236, b: 255, a: 1 };
        ctx.fillStyle = 'rgb(' + bgc.r + ',' + bgc.g + ',' + bgc.b + ')';
        ctx.fillRect(0, 0, w, h);
        var line = shadeOf(bg, bgc.r + bgc.g + bgc.b > 380 ? -18 : 40);
        ctx.strokeStyle = line; ctx.lineWidth = Math.max(1, Math.round(Math.min(w, h) / 240));
        if (deco === 'diag') { ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(w, h); ctx.moveTo(w, 0); ctx.lineTo(0, h); ctx.stroke() }
        if (deco === 'grid') {
          var step = Math.max(20, Math.round(Math.min(w, h) / 8));
          ctx.beginPath();
          for (var x = step; x < w; x += step) { ctx.moveTo(x, 0); ctx.lineTo(x, h) }
          for (var y = step; y < h; y += step) { ctx.moveTo(0, y); ctx.lineTo(w, y) }
          ctx.stroke()
        }
        if (deco === 'cross') {
          var m2 = Math.round(Math.min(w, h) / 10); ctx.beginPath();
          ctx.moveTo(w / 2 - m2, h / 2); ctx.lineTo(w / 2 + m2, h / 2); ctx.moveTo(w / 2, h / 2 - m2); ctx.lineTo(w / 2, h / 2 + m2); ctx.stroke()
        }
        // 自动字号 + 按测量宽度折行（中文没有空格，逐字断行）
        var fs = Math.max(12, Math.min(h / 4, (w * 0.86) / Math.max(1, label.length * 0.58)));
        ctx.font = '600 ' + Math.round(fs) + 'px ui-sans-serif,system-ui,"PingFang SC","Microsoft YaHei",sans-serif';
        ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
        var maxW = w * 0.86, lines = [], cur = '';
        for (var i = 0; i < label.length; i++) {
          var t = cur + label.charAt(i);
          if (ctx.measureText(t).width > maxW && cur) { lines.push(cur); cur = label.charAt(i) } else cur = t
        }
        if (cur) lines.push(cur);
        var lh = fs * 1.25, total = lines.length * lh, y0 = (h - total) / 2 + lh / 2;
        var dark = (bgc.r * 299 + bgc.g * 587 + bgc.b * 114) / 1000 > 148;
        ctx.fillStyle = dark ? 'rgba(9,43,102,.9)' : 'rgba(255,255,255,.92)';
        lines.forEach(function (ln, k) { ctx.fillText(ln, (w - ctx.measureText(ln).width) / 2, y0 + k * lh) });
        var url = cv.toDataURL(fmt, 0.92);
        var ext = fmt === 'image/png' ? 'png' : (fmt === 'image/jpeg' ? 'jpg' : 'webp');
        last.url = url; last.name = 'placeholder-' + w + 'x' + h + '.' + ext;
        H.download(el, last.name, function () {
          if (!last.url) throw new Error('先点「生成」');
          return dataURLBlob(last.url)
        });
        var raw = atob(url.split(',')[1] || '');
        var kb = Math.round(raw.length / 1024 * 10) / 10;
        el.querySelector('.tool-out').innerHTML = '<div style="background:#fff;border-radius:12px;border:1px solid #d7eaff;padding:10px;text-align:center">'
          + '<img alt="占位图预览" style="max-width:100%;height:auto;border-radius:6px" src="' + url + '"></div>'
          + '<pre style="margin:10px 0 0;white-space:pre-wrap">' + H.escHtml([w + '×' + h + ' px，' + fmt.replace('image/', '') + '，约 ' + kb + ' KB（DataURL 编码后）',
            '尺寸上限 4096×4096（浏览器画布极限，超了会画成空白）；比例选择会按宽度重算高度。',
            'JPEG 不支持透明，带 alpha 的底色会被合成成不透明；要透明背景请用 PNG 并把文字留空。',
            '文字按画布宽度自动折行与居中，字号随尺寸变化，不是所见即所得的排版引擎，中文断行按字而非按词。',
            '纯本地图：不请求任何占位图服务，离线可用，也不会有别人的水印。'].join('\n')) + '</pre>'
      });
      H.bindCopy(el, function () { return last.url || '' })
    }
  });

  // ---------- ⑫ 随机：无偏整数 / 骰子 / 抽签 / 分组 ----------
  // 拒绝采样：丢掉会形成偏置的尾部取值，比 x % n 公平
  function randInt(n) {
    if (!(n > 0)) return 0;
    var limit = 4294967296 - (4294967296 % n), x, guard = 0;
    do {
      var b = H.randBytes(4);
      x = ((b[0] * 256 + b[1]) * 256 + b[2]) * 256 + b[3];
      guard++
    } while (x >= limit && guard < 64);
    return x % n
  }
  function rollExpr(s) {
    var t = String(s || '').trim().toLowerCase().replace(/\s+/g, '');
    if (!t) throw new Error('请填写骰子表达式，例如 2d6+3');
    var m = /^(\d*)d(\d+)([+-]\d+)?$/.exec(t);
    if (!m) throw new Error('看不懂「' + s + '」：应为 [数量]d[面数][±修正]，如 2d6、d20、3d8-1');
    var n = m[1] ? parseInt(m[1], 10) : 1, sides = parseInt(m[2], 10), mod = m[3] ? parseInt(m[3], 10) : 0;
    if (n < 1 || n > 100) throw new Error('骰子个数要在 1-100，当前 ' + n);
    if (sides < 2 || sides > 1000) throw new Error('面数要在 2-1000，当前 ' + sides);
    var dice = [], sum = 0;
    for (var i = 0; i < n; i++) { var v = randInt(sides) + 1; dice.push(v); sum += v }
    return { n: n, sides: sides, mod: mod, dice: dice, total: sum + mod, min: n + mod, max: n * sides + mod }
  }
  function pickSome(items, k, repeat) {
    if (!items.length) throw new Error('名单是空的');
    if (!(k >= 1)) throw new Error('抽取个数至少 1');
    var out = [], i;
    if (repeat) { for (i = 0; i < k; i++) out.push(items[randInt(items.length)]); return out }
    var pool = items.slice();
    for (i = 0; i < Math.min(k, pool.length); i++) out.push(pool.splice(randInt(pool.length), 1)[0]);
    return out
  }
  function splitGroups(items, g) {
    if (items.length < 2) throw new Error('名单至少 2 人才好分组');
    if (!(g >= 2)) throw new Error('组数至少 2');
    if (g > items.length) throw new Error('组数（' + g + '）比人数（' + items.length + '）还多，会有空组');
    var sh = items.slice();
    for (var i = sh.length - 1; i > 0; i--) { var j = randInt(i + 1), t = sh[i]; sh[i] = sh[j]; sh[j] = t }
    var gs = [];
    for (var k = 0; k < g; k++) gs.push([]);
    sh.forEach(function (x, idx) { gs[idx % g].push(x) });
    return gs
  }
  function linesOf(s) {
    return String(s || '').split(/[\n,，;；、|]+/).map(function (x) { return x.trim() }).filter(Boolean)
  }
  var BANKS = {
    eat: ['火锅', '烧烤', '日料', '川菜', '粤菜', '麻辣烫', '牛肉面', '汉堡', '轻食沙拉', '螺蛳粉', '早茶', '韩式烤肉', '云南米线', '饺子', '东南亚菜', '披萨'],
    drink: ['美式', '拿铁', '燕麦拿铁', '手冲', '气泡水', '柠檬茶', '奶茶', '椰子水', '无糖茶', '热牛奶', '抹茶', '可可'],
    team: ['剧本杀', '密室逃脱', '羽毛球', '乒乓球', '桌游', '爬山', '骑行', '城市漫步', 'K 歌', '露营', '电竞对抗', '飞盘', '烘焙工坊', '看电影'],
    truth: ['最近一次说谎是什么时候？', '手机里最舍不得删的照片是什么？', '在场的人里你最想和谁交换一天生活？', '你最想删掉的一段黑历史？', '上一次哭是因为什么？', '如果有 100 万但只能花在别人身上，你怎么花？'],
    dare: ['给第 3 位联系人发一句「在吗」', '用非惯用手签自己的名字', '模仿一种动物叫三声', '说一句全程不带「你」字的夸奖', '原地转 5 圈再报一次今天的日期', '把手机壁纸换成下一位抽到的词'],
    luck: ['先做最难的那件事', '今天适合早点收工', '把手机放到够不着的地方', '去窗边看 5 分钟远处', '约那个人聊十分钟', '把拖延的邮件发出去', '只回必要的消息', '写一页纸的复盘']
  };
  var BANK_CN = { eat: '今天吃什么', drink: '喝什么', team: '团建活动', truth: '真心话', dare: '大冒险', luck: '今日宜' };

  H.def('Favicon 生成器', '设计工具', '文字或 emoji + 底色，出 32/64/180 PNG', '◣', {
    title: 'Favicon / 站点图标生成器（本地 Canvas）',
    sample: 'N',
    mount: function (el) {
      el.innerHTML = '<input class="tool-in" value="N" placeholder="1～2 个字，或一个 emoji" aria-label="图标文字">'
        + '<div class="tool-bar"><label class="tool-lbl">尺寸 <select class="tool-sel"><option value="32" selected>32×32</option><option value="64">64×64</option><option value="180">180×180（Apple touch）</option><option value="all">三张都下（32+64+180）</option></select></label>'
        + '<label class="tool-lbl">底色 <input class="tool-color" type="color" value="#168cff"></label>'
        + '<label class="tool-lbl">字色 <select class="tool-sel tool-fg"><option value="#ffffff" selected>白</option><option value="#092b66">深蓝</option><option value="#111111">黑</option><option value="auto">按底色自动</option></select></label>'
        + '<label class="tool-lbl">圆角 <input class="tool-num" type="number" value="22" min="0" max="50" style="width:64px"> %</label>'
        + '<label class="tool-lbl">留白 <input class="tool-num tool-pad" type="number" value="14" min="0" max="40" style="width:64px"> %</label>'
        + '<button class="primary tool-run">生成</button><button class="tool-dl">下载 PNG</button><button class="tool-copy">复制引用代码</button></div><pre class="tool-out"></pre>';
      var sets = [];
      H.bind(el, function () {
        var label = txt(el).trim();
        if (!label) throw new Error('请写 1～2 个字或一个 emoji');
        if (label.length > 4) throw new Error('图标塞不下这么多：' + label.length + ' 个字符。请压到 1～2 个字（emoji 按 1～2 个码位算）');
        var bg = one(el, 'tool-color').value, fgSel = one(el, 'tool-fg').value;
        var radius = clampN(Number(one(el, 'tool-num').value) || 0, 0, 50) / 100;
        var pad = clampN(Number(many(el)[1].value) || 0, 0, 40) / 100;
        var sizes = one(el, 'tool-sel').value === 'all' ? [32, 64, 180] : [Number(one(el, 'tool-sel').value)];
        var isEmoji = /[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/u.test(label);
        function draw(sz) {
          var cv = document.createElement('canvas');
          cv.width = sz; cv.height = sz;
          var ctx = ctx2d(cv);
          ctx.clearRect(0, 0, sz, sz);
          var r = radius * sz;
          ctx.beginPath();
          if (ctx.roundRect) ctx.roundRect(0, 0, sz, sz, r);
          else {
            ctx.moveTo(r, 0); ctx.lineTo(sz - r, 0); ctx.quadraticCurveTo(sz, 0, sz, r);
            ctx.lineTo(sz, sz - r); ctx.quadraticCurveTo(sz, sz, sz - r, sz);
            ctx.lineTo(r, sz); ctx.quadraticCurveTo(0, sz, 0, sz - r);
            ctx.lineTo(0, r); ctx.quadraticCurveTo(0, 0, r, 0)
          }
          ctx.closePath();
          var bgc = parseColor(bg) || { r: 22, g: 140, b: 255, a: 1 };
          var grd = ctx.createLinearGradient(0, 0, 0, sz);
          grd.addColorStop(0, shadeOf(bg, 14)); grd.addColorStop(1, shadeOf(bg, -10));
          ctx.fillStyle = grd; ctx.fill();
          var base = (bgc.r * 299 + bgc.g * 587 + bgc.b * 114) / 1000 > 148;
          var fg = fgSel === 'auto' ? (base ? '#092b66' : '#ffffff') : fgSel;
          var chars = Array.from(label).length;
          var fs = sz * (1 - pad) * (chars <= 1 ? .72 : (chars === 2 ? .46 : .34));
          ctx.font = '800 ' + Math.round(fs) + 'px ' + (isEmoji ? '"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif' : 'ui-sans-serif,system-ui,"PingFang SC","Microsoft YaHei",sans-serif');
          ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.fillStyle = fg;
          if (!isEmoji) {
            var wTxt = ctx.measureText(label).width, maxW = sz * (1 - pad);
            if (wTxt > maxW && wTxt > 0) { ctx.font = '800 ' + Math.round(fs * maxW / wTxt) + 'px ui-sans-serif,system-ui,"PingFang SC","Microsoft YaHei",sans-serif' }
          }
          ctx.fillText(label, sz / 2, sz / 2 + sz * (isEmoji ? 0 : .02));
          return cv
        }
        sets = sizes.map(function (sz) {
          var cv = draw(sz);
          return { sz: sz, url: cv.toDataURL('image/png'), name: (sz === 180 ? 'apple-touch-icon.png' : 'favicon-' + sz + '.png') }
        });
        var sel = one(el, 'tool-sel').value;
        H.download(el, sets[sets.length - 1].name, function () {
          if (!sets.length) throw new Error('先点「生成」');
          if (sel === 'all' && sets.length > 1) {
            sets.slice(0, sets.length - 1).forEach(function (s, i) {
              setTimeout(function () {
                var a = document.createElement('a'); a.href = s.url; a.download = s.name; a.click()
              }, 220 * (i + 1))
            })
          }
          var lastOne = sets[sets.length - 1];
          return dataURLBlob(lastOne.url)
        });
        var snippet = ['<!-- 放站点根目录，三张都要 -->'].concat(sets.map(function (s) {
          return s.sz === 180 ? '<link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png">'
            : '<link rel="icon" type="image/png" sizes="' + s.sz + 'x' + s.sz + '" href="/favicon-' + s.sz + '.png">'
        })).concat(['<link rel="icon" href="/favicon.ico" sizes="any">  <!-- 老浏览器仍会直接要 /favicon.ico -->', '<meta name="theme-color" content="' + bg + '">', '<link rel="manifest" href="/manifest.webmanifest">']);
        el.querySelector('.tool-out').innerHTML = '<div style="display:flex;gap:18px;align-items:flex-end;flex-wrap:wrap;padding:6px 0 12px">'
          + sets.map(function (s) { return '<span style="text-align:center"><img alt="' + H.escHtml(s.name) + '" src="' + s.url + '" style="width:' + Math.min(s.sz, 96) + 'px;height:auto;border:1px solid #d7eaff;border-radius:8px;background:#fff"><small style="display:block;font-size:10px;color:#3c6399">' + s.sz + 'px</small></span>' }).join('') + '</div>'
          + '<pre style="margin:0;white-space:pre-wrap">' + H.escHtml(snippet.join('\n')) + '</pre>'
          + '<pre style="margin:10px 0 0;white-space:pre-wrap;color:#456caa">' + H.escHtml([
            '已生成：' + sets.map(function (s) { return s.name }).join('、') + '（尺寸选项「三张都下」会连发三个文件，被浏览器拦住的改用逐个下载）。',
            'emoji 字形依赖本机字体：同一枚 emoji 在 Windows / macOS / Android 上画出来不一样，上线前用真机看一眼；纯文字（字母/汉字）跨平台更稳。',
            'maskable 图标要求四周留 40% 安全区，本工具留白最大 40%，做 maskable 时建议 ≥20% 并去掉圆角。',
            '只出 PNG，不生成 .ico（那是多尺寸容器格式）、不生成 SVG（想更小体积请自己转，本站不做）。',
            '标签页与书签栏常在 16px 显示：1～2 个字勉强能认，2 个字以上在小尺寸基本糊成一团。',
            '别忘了老浏览器会直接请求 /favicon.ico，最好放一张真的 ico 或在服务器把它指向 PNG。'].join('\n')) + '</pre>'
      });
      H.bindCopy(el, function () { return el.querySelector('.tool-out').textContent || '' })
    }
  });

  // ---------- ③ HTTP 响应头模板 ----------
  H.def('HTTP 响应头模板', '开发工具', '安全头 / CORS / 缓存，出 Nginx 与中间件片段', '⛓', {
    title: 'HTTP 响应头模板（Nginx / 通用中间件）',
    sample: 'example.com',
    mount: function (el) {
      el.innerHTML = '<input class="tool-in" value="example.com" placeholder="站点域名，用于 HSTS 与 CSP 示例" aria-label="域名">'
        + '<div class="tool-bar"><label class="tool-lbl">分组 <select class="tool-sel"><option value="all" selected>全部</option><option value="sec">只要安全头</option><option value="cors">只要 CORS</option><option value="cache">只要缓存</option></select></label>'
        + '<label class="tool-lbl">强度 <select class="tool-sel tool-strict"><option value="normal" selected>常规（兼容优先）</option><option value="strict">严格</option><option value="dev">开发调试</option></select></label>'
        + '<label class="tool-lbl">CSP <select class="tool-sel tool-csp"><option value="report" selected>Report-Only</option><option value="enforce">强制生效</option><option value="off">不输出</option></select></label>'
        + '<label class="tool-lbl">允许来源 <input class="tool-num" value="https://app.example.com" style="width:230px"></label>'
        + '<button class="primary tool-run">生成</button><button class="tool-copy">复制片段</button></div><pre class="tool-out"></pre>';
      var code = '';
      function cspString(dom, strict) {
        var parts = ["default-src 'self'", "base-uri 'self'", "object-src 'none'", "frame-ancestors 'none'", "form-action 'self'"];
        if (strict === 'strict') parts.push('script-src \'self\'', "style-src 'self' 'unsafe-inline'", 'img-src \'self\' data:', 'connect-src \'self\'', 'upgrade-insecure-requests');
        else parts.push("script-src 'self' 'unsafe-inline'", "style-src 'self' 'unsafe-inline'", 'img-src \'self\' data: https:');
        parts.push('report-uri https://csp.' + (dom || 'example.com') + '/report');
        return parts.join('; ')
      }
      H.bind(el, function () {
        var group = one(el, 'tool-sel').value, strict = one(el, 'tool-strict').value;
        var cspMode = one(el, 'tool-csp').value, origin = many(el)[0].value.trim();
        var dom = txt(el).trim() || 'example.com';
        if (!/[a-z0-9]/i.test(dom)) throw new Error('域名填写有问题');
        var H2 = [], Hd = [], Hs = [];
        if (group === 'sec' || group === 'all') {
          H2.push(['X-Content-Type-Options', 'nosniff', '关掉 MIME 嗅探，必开'])
          if (strict !== 'dev') H2.push(['X-Frame-Options', strict === 'strict' ? 'DENY' : 'SAMEORIGIN', '老浏览器兜底；新浏览器看 CSP 的 frame-ancestors'])
          H2.push(['Referrer-Policy', strict === 'strict' ? 'no-referrer' : 'strict-origin-when-cross-origin', '严格=跨站完全不带 Referer；常规=只带 origin'])
          H2.push(['Permissions-Policy', 'geolocation=(), camera=(), microphone=(), payment=()' + (strict === 'dev' ? ', autoplay=(self)' : ''), '默认关掉不需要的浏览器能力'])
          if (strict !== 'dev') H2.push(['Strict-Transport-Security', 'max-age=' + (strict === 'strict' ? '63072000; includeSubDomains; preload' : '31536000'), '只有全站 HTTPS 且无 http 回源才敢开；preload 提交后很难撤回'])
        }
        if (group === 'cors' || group === 'all') {
          if (!origin) throw new Error('要出 CORS 片段就得填「允许来源」（带协议，如 https://app.example.com）');
          H2.push(['Access-Control-Allow-Origin', origin, '带凭证时绝不能写 *，只能一个源'])
          H2.push(['Vary', 'Origin', '多源回显时必须带 Vary，否则 CDN 会把 A 站的响应喂给 B 站'])
          H2.push(['Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS', '按需收窄'])
          H2.push(['Access-Control-Allow-Headers', 'Authorization, Content-Type, X-Requested-With', '预检要放行的自定义头'])
          H2.push(['Access-Control-Allow-Credentials', 'true', '前端 fetch 需 withCredentials: true'])
          H2.push(['Access-Control-Max-Age', '600', '预检缓存秒数，别设太长，改动生效慢'])
          H2.push(['Access-Control-Expose-Headers', 'X-Total-Count, X-Request-Id', '默认只有 6 个简单头能被 JS 读到'])
          H2.push(['Access-Control-Allow-Private-Network', 'true', '公网页面请求内网地址时的 Private Network Access 预检'])
        }
        if (group === 'cache' || group === 'all') {
          Hd.push(['Cache-Control', 'no-store', 'HTML 入口页：改了要立刻可见，别留旧版'])
          Hd.push(['Vary', 'Accept-Encoding', '入口页也按压缩分开缓存'])
          Hs.push(['Cache-Control', 'public, max-age=31536000, immutable', '仅限文件名带内容 hash 的静态资源'])
          Hs.push(['Vary', 'Accept-Encoding', '按压缩分开缓存'])
          Hs.push(['X-Content-Type-Options', 'nosniff', 'location 里写 add_header 会把 server 层的顶掉，这里必须重列'])
          Hs.push(['Cross-Origin-Resource-Policy', 'cross-origin', '跨站引用字体/图片时不被 CORP 拦掉'])
        }
        var cspLine = cspMode === 'off' ? null : [cspMode === 'enforce' ? 'Content-Security-Policy' : 'Content-Security-Policy-Report-Only', cspString(dom, strict), cspMode === 'enforce' ? '直接拦截，上线前先用 Report-Only 跑一周' : '只上报不拦截，适合灰度观察'];
        if (cspLine && (group === 'sec' || group === 'all')) H2.push(cspLine);

        function head(list, ind) {
          return list.map(function (h) { return ind + 'add_header ' + h[0] + ' "' + h[1] + '" always;' }).join('\n')
        }
        var ng = [], mw = [];
        ng.push('# nginx.conf —— 贴进 server 块', 'server {', '  listen 443 ssl http2;', '  server_name ' + dom + ';', '',
          '  # add_header 默认只随 200/204/301/302/304 下发，加 always 才覆盖 4xx/5xx', head(H2, '  '));
        if (Hd.length) ng.push('', '  # 入口页：不缓存', '  location / {', head(Hd, '    '));
        if (group === 'cors' || group === 'all') ng.push('', '    # 预检：OPTIONS 就地回 204，不要打到后端（注意 nginx 的 if 在 location 里会另起一层，这里显式重列）', '    if ($request_method = OPTIONS) {', '      add_header Access-Control-Allow-Origin      "' + origin + '" always;', '      add_header Access-Control-Allow-Methods     "GET, POST, PUT, PATCH, DELETE, OPTIONS" always;', '      add_header Access-Control-Allow-Headers     "Authorization, Content-Type, X-Requested-With" always;', '      add_header Access-Control-Allow-Credentials "true" always;', '      add_header Access-Control-Max-Age           600 always;', '      add_header Content-Length 0;', '      add_header Content-Type   "text/plain; charset=utf-8";', '      return 204;', '    }', '  }');
        else if (Hd.length) ng.push('  }');
        if (Hs.length) ng.push('', '  # 带 hash 的静态资源：一年不过期', '  location ~* \\.(js|css|woff2?|png|jpe?g|gif|webp|avif|svg|ico)$ {', '    expires 1y;', '    etag on;', head(H2, '    '), head(Hs.filter(function (h) { return h[0] !== 'X-Content-Type-Options' }), '    '), '  }');
        ng.push('}');
        mw.push('// 通用中间件（Express 写法；Koa/Go/Java 同理，只是 setHeader 的调用方式不同）', 'function securityHeaders(req, res, next) {', '  const set = (k, v) => res.setHeader(k, v);   // Go: w.Header().Set / Java: response.addHeader');
        H2.forEach(function (h) { mw.push("  set('" + h[0] + "', '" + h[1].replace(/'/g, "\\'") + "');") });
        if (group === 'cors' || group === 'all') mw.push('', '  if (req.method === "OPTIONS") {   // 预检短路，别进业务逻辑', '    res.statusCode = 204;', '    res.end();', '    return;', '  }');
        mw.push('  next();', '}', '', 'app.use(securityHeaders);', '', '// 缓存要分两处挂：入口页与带 hash 的资源策略正好相反');
        if (Hd.length) mw.push("app.use((req, res, next) => {", "  if (/\\.(js|css|woff2?|png|jpe?g|gif|webp|avif|svg|ico)$/i.test(req.path)) return next();", "  res.setHeader('Cache-Control', 'no-store');   // 其余（HTML / API）都不缓存", '  next();', '});');
        if (Hs.length) mw.push("app.use('/assets', (req, res, next) => {", "  res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');", "  res.setHeader('Vary', 'Accept-Encoding');", '  next();', '});');
        mw.push('', '// 入口页需要 revalidate（不是永不缓存）时，把 no-store 换成 no-cache，并保证 ETag 已开启');
        var notes = ['', '逐条说明：'];
        function noteBlock(title, list) {
          if (!list.length) return;
          notes.push('〔' + title + '〕');
          list.forEach(function (h) { notes.push('  ' + h[0] + ': ' + h[1] + (h[2] ? '　— ' + h[2] : '')) })
        }
        noteBlock('全站响应', H2); noteBlock('入口页 / API', Hd); noteBlock('带 hash 的静态资源', Hs);
        notes.push('', '踩坑清单：',
          '· nginx 的 add_header 有继承陷阱：一旦在某层写了 add_header，上层的全部失效，所以每个 location 要写全（上面已按这条重列）。',
          '· CSP 的 report-uri 正在被 report-to + Reporting-Endpoints 取代；先 Report-Only 跑几天，日志里没有违规再改强制。',
          '· CSP 的 frame-ancestors 会覆盖 X-Frame-Options，两处取值别互相矛盾；要嵌自己的后台就两边都放行。',
          '· CORS 的 Allow-Origin 只允许一个源（或 *）。要多源就按请求 Origin 回显并加 Vary: Origin，CDN 缓存键必须带 Origin，否则会串站。',
          '· Access-Control-Allow-Credentials: true 与 Allow-Origin: * 互斥，浏览器直接判失败；同时 * 也不允许带自定义头。',
          '· immutable 只在文件名带内容 hash 时才安全，否则用户永远拿不到更新；没 hash 就写 max-age=3600 级别。',
          '· HSTS 生效后浏览器会把 http 强制升级到 https，includeSubDomains 与 preload 提交后极难撤回，先确认所有子域证书与协议都就绪。',
          '· Service Worker 的脚本必须 no-cache/no-store，否则新版本发不出去；manifest.webmanifest 同理。',
          '· 本工具只生成模板：不发请求、不检测你现有的响应头，也不判断站点是否真的全站 HTTPS。上线前自己 curl -I 核一遍。');
        code = ng.join('\n') + '\n\n' + mw.join('\n');
        H.set(el, code + '\n' + notes.join('\n'))
      });
      H.bindCopy(el, function () { return code })
    }
  });

  // ---------- ⑬ Markdown 目录 ----------
  function slugHeading(t, keepCase) {
    var s = String(t || '').trim();
    s = s.replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1');
    s = s.replace(/\[([^\]]*)\]\([^)]*\)/g, '$1');
    s = s.replace(/<[^>]+>/g, ' ');
    s = s.replace(/`([^`]*)`/g, '$1').replace(/[*_~]+/g, '');
    s = s.replace(/[^\p{L}\p{N}\s_-]/gu, '');
    s = s.replace(/\s+/g, '-');
    if (!keepCase) s = s.toLowerCase();
    return s
  }
  function tocOf(md, keepCase, maxLevel) {
    var arr = String(md || '').replace(/\r\n/g, '\n').split('\n'), out = [], fence = null;
    for (var i = 0; i < arr.length; i++) {
      var ln = arr[i], fm = /^\s*(`{3,}|~{3,})/.exec(ln);
      if (fm) { if (!fence) fence = fm[1].charAt(0); else if (fence === fm[1].charAt(0)) fence = null; continue }
      if (fence) continue;
      var m = /^ {0,3}(#{1,6})[ \t]+(.*?)[ \t]*#*[ \t]*$/.exec(ln);
      if (m && m[2]) { out.push({ level: m[1].length, text: m[2], line: i + 1 }); continue }
      var prev = i > 0 ? arr[i - 1] : '', tl = ln.trim();
      var badPrev = /^( {0,3}#| *>| *[-*+] |\|| *```|\s*$)/.test(prev);
      if (!fence && !badPrev && /^=+$/.test(tl)) { out.push({ level: 1, text: prev.trim().replace(/#+ *$/, ''), line: i }); continue }
      if (!fence && !badPrev && /^-+$/.test(tl)) { out.push({ level: 2, text: prev.trim().replace(/#+ *$/, ''), line: i }); continue }
    }
    if (maxLevel) out = out.filter(function (h) { return h.level <= maxLevel });
    var seen = {};
    out.forEach(function (h) {
      var s = slugHeading(h.text, keepCase) || 'section';
      if (seen[s] === undefined) { seen[s] = 0; h.id = s } else { seen[s] += 1; h.id = s + '-' + seen[s] }
    });
    return out
  }
  H.def('Markdown 目录提取', '文档处理', '标题层级 → 锚点目录，GitHub 风格 slug', '❑', {
    title: 'Markdown 目录（TOC）提取',
    sample: '# 项目说明\n\n## 快速开始\n\n### 安装\n\n## 配置项\n\n### 环境变量\n\n## 常见问题\n\n### FAQ',
    mount: function (el) {
      el.innerHTML = '<textarea class="tool-in" rows="9" placeholder="粘贴 Markdown 原文（不用管缩进，代码块里的 # 会被跳过）" aria-label="Markdown 原文"></textarea>'
        + '<div class="tool-bar"><label class="tool-lbl">输出 <select class="tool-sel"><option value="md" selected>Markdown 列表</option><option value="num">有序列表</option><option value="html">HTML nav</option><option value="plain">纯文本 标题 → 锚点</option></select></label>'
        + '<label class="tool-lbl">层级 <select class="tool-sel tool-lv"><option value="0" selected>全部</option><option value="2">只到 h2</option><option value="3">只到 h3</option><option value="4">只到 h4</option></select></label>'
        + '<label class="tool-lbl">锚点 <select class="tool-sel tool-case"><option value="gh" selected>GitHub（小写）</option><option value="keep">保留大小写</option></select></label>'
        + '<button class="primary tool-run">提取</button><button class="tool-copy">复制目录</button></div><pre class="tool-out"></pre>';
      var code = '';
      H.bind(el, function () {
        var src = txt(el);
        if (!src.trim()) throw new Error('先粘贴 Markdown 内容');
        var hs = tocOf(src, one(el, 'tool-case').value === 'keep', Number(one(el, 'tool-lv').value) || 0);
        if (!hs.length) throw new Error('一个标题都没找到。标题行要写成「# 标题」（# 后要有空格），或用 === / --- underline 形式紧跟正文');
        var min = Math.min.apply(null, hs.map(function (h) { return h.level }));
        var style = one(el, 'tool-sel').value, lines = [];
        hs.forEach(function (h, i) {
          var ind = new Array((h.level - min) * 2 + 1).join(' ');
          if (style === 'md') lines.push(ind + '- [' + h.text + '](#' + h.id + ')');
          else if (style === 'num') lines.push(ind + (i + 1) + '. [' + h.text + '](#' + h.id + ')');
          else if (style === 'html') lines.push(ind + '  <li><a href="#' + h.id + '">' + H.escHtml(h.text) + '</a></li>');
          else lines.push(ind + 'h' + h.level + '  ' + h.text + '  →  #' + h.id)
        });
        if (style === 'html') { lines = ['<nav class="toc">', '  <ul>'].concat(lines).concat(['  </ul>', '</nav>']) }
        var gaps = [];
        for (var i = 1; i < hs.length; i++) if (hs[i].level - hs[i - 1].level > 1) gaps.push('第 ' + hs[i].line + ' 行附近：h' + hs[i - 1].level + ' 直接跳到 h' + hs[i].level);
        code = lines.join('\n');
        var notes = ['', '共 ' + hs.length + ' 个标题（' + hs.map(function (h) { return 'h' + h.level }).join(' ') + '）。',
          gaps.length ? '结构问题：\n  ' + gaps.join('\n  ') + '（跳级会影响屏幕阅读器的层级朗读，也说明文档结构可以更平）' : '层级连续，没有跳级。',
          '', '锚点规则按 GitHub 常见行为：转小写（可选保留）、去掉除字母/数字/下划线/连字符之外的符号、空格转 -、中文原样保留、同名标题追加 -1/-2。',
          'GitLab、Bitbucket、语雀、CSDN、VuePress 的 id 规则各有差异（保留点号、加序号方式不同等），贴过去后请逐个点开验证。',
          '``` 围栏代码块内的 # 已跳过；HTML 注释里的标题跳不过去（本站不解析 HTML）。',
          '正文中「一行文字 + 下一行 ---」会被 CommonMark 当成二级标题而不是分隔线，想要分隔线请前后空行。',
          '重复标题会产生同名锚点，本工具按 GitHub 方式加 -1/-2；锚点冲突时页面会只跳第一个。',
          '只提取目录，不改原文；也不会替你更新章节编号。'].join('\n');
        H.set(el, code + notes)
      });
      H.bindCopy(el, function () { return code })
    }
  });

  // ---------- ⑫ 抽签与点名 ----------
  H.def('随机点名与抽签', '生活工具', '内置词库或自定义名单，抽取/分组/掷骰，无偏随机', '⚑', {
    title: '随机点名 · 抽签 · 分组 · 掷骰',
    sample: '张三\n李四\n王五\n赵六\n陈七',
    mount: function (el) {
      el.innerHTML = '<textarea class="tool-in" rows="7" placeholder="名单：每行一个（也可用逗号/顿号分隔）。用内置词库时可以留空" aria-label="名单"></textarea>'
        + '<div class="tool-bar"><label class="tool-lbl">玩法 <select class="tool-sel"><option value="draw" selected>抽签（不重复）</option><option value="repeat">抽取（可重复）</option><option value="group">随机分组</option><option value="dice">掷骰子表达式</option></select></label>'
        + '<label class="tool-lbl">词库 <select class="tool-sel tool-bank"><option value="" selected>自定义（用上方名单）</option></select></label>'
        + '<label class="tool-lbl">数量/组数 <input class="tool-num" type="number" value="1" min="1" max="200" style="width:80px"></label>'
        + '<label class="tool-lbl">骰子 <input class="tool-num tool-dice" value="2d6+3" style="width:110px"></label>'
        + '<button class="primary tool-run">开始</button><button class="tool-copy">复制结果</button></div><pre class="tool-out"></pre>';
      var bankSel = one(el, 'tool-bank');
      Object.keys(BANKS).forEach(function (k) { var o = document.createElement('option'); o.value = k; o.textContent = BANK_CN[k] + '（' + BANKS[k].length + ' 项）'; bankSel.appendChild(o) });
      var code = '';
      H.bind(el, function () {
        var mode = one(el, 'tool-sel').value, k = clampN(Math.round(nval(many(el), 0, '数量/组数') || 1), 1, 200);
        if (mode === 'dice') {
          var r = rollExpr(one(el, 'tool-dice').value);
          code = String(r.total);
          H.set(el, [r.n + 'd' + r.sides + (r.mod ? (r.mod > 0 ? '+' + r.mod : r.mod) : '') + ' = ' + r.total,
            '各骰：' + (r.n > 30 ? r.dice.slice(0, 30).join(' ') + ' …（共 ' + r.n + ' 枚，只列前 30）' : r.dice.join(' ')),
            '取值范围：' + r.min + ' ～ ' + r.max + (r.mod ? '（含修正 ' + (r.mod > 0 ? '+' : '') + r.mod + '）' : ''), '',
            '· 每枚骰子独立取 1..面数，用 crypto.getRandomValues + 拒绝采样，没有 % 取模的偏置。',
            '· 与「骰子与抽签」的分工：那个偏通用区间随机，这里带表达式汇总与内置词库。',
            '· 不可审计：本地生成，没人能事后验证这一把没被动过，正式抽奖请用公证方案。'].join('\n'));
          return
        }
        var bank = bankSel.value;
        var items = bank ? BANKS[bank] : linesOf(txt(el));
        if (!items.length) throw new Error(bank ? '词库空了？' : '名单为空：每行写一个名字，或改选一个内置词库');
        if (mode === 'group') {
          var g = Math.max(2, k);
          var gs = splitGroups(items, g);
          code = gs.map(function (x, i) { return '第 ' + (i + 1) + ' 组：' + x.join('、') }).join('\n');
          H.set(el, ['随机分组（' + items.length + ' 人 → ' + gs.length + ' 组' + (k < 2 ? '，「数量/组数」不足 2 已按 2 组' : '') + '，Fisher-Yates 洗牌后按序号轮流入座）', '',
            gs.map(function (g, i) { return '第 ' + (i + 1) + ' 组（' + g.length + ' 人）：' + g.join('、') }).join('\n'), '',
            '· 人数除不尽时前几组各多 1 人，规模尽量均匀。',
            '· 洗牌用无偏随机，理论上每个排列等概率。',
            '· 名单来源：' + (bank ? '内置词库「' + BANK_CN[bank] + '」' : '你的输入') + '；输入按换行/逗号/顿号/分号切分，空行忽略。'].join('\n'));
          return
        }
        var res = pickSome(items, k, mode === 'repeat');
        code = res.join('\n');
        H.set(el, [mode === 'draw' ? '不重复抽取 ' + res.length + ' 个（池子 ' + items.length + ' 项，抽完即移除）' : '可重复抽取 ' + res.length + ' 次（每次独立，可能抽到同一个）', '',
          res.map(function (x, i) { return (i + 1) + ') ' + x }).join('\n'), '',
          '候选池（' + items.length + '）：' + items.slice(0, 30).join('、') + (items.length > 30 ? ' …' : ''),
          '', '· 抽取用 crypto.getRandomValues + 拒绝采样取整数，没有 % 取模带来的概率偏置。',
          '· 「不重复」模式一次抽完就结束：池子比请求个数小时，只返回池子大小的结果。',
          '· 内置词库是本站随手写的通用候选（' + Object.keys(BANKS).map(function (kk) { return BANK_CN[kk] }).join(' / ') + '），不是品牌/活动数据，想准就自己贴名单。',
          '· 本地生成、不出网：结果没人能看到，也没人能保证公平；对外抽奖请上第三方存证。',
          '· 名单去重不会自动做：写了两遍「张三」就是两次机会。'].join('\n'))
      });
      H.bindCopy(el, function () { return code })
    }
  });
})();
