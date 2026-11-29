/* NexTools 门户 · 分组「鉴权与配置文件」（TOOLS.md ②③㉔ 剩余项）
 * 7 个工具一律本地计算：不发任何网络请求，密钥/配置内容只在本机内存里参与运算。
 * 依赖：浏览器 WebCrypto（JWT 的 HMAC-SHA256）+ 已打包的本地 vendor/yaml.js（OpenAPI 摘要）。 */
(function () {
  var H = window.__nexH;
  if (!H) return;

  function txt(el) { return el.querySelector('.tool-in').value }
  function num(el, i) { var a = el.querySelectorAll('.tool-num'); return a[i || 0] }
  function sel(el, i) { var a = el.querySelectorAll('.tool-sel'); return a[i || 0] }
  function firstLine(e) { return String((e && e.message) || e).split('\n')[0] }

  // ---- JWT 公共件 ----
  function b64u(u8) { return H.b64(u8).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '') }
  function b64uEnc(s) { return b64u(H.bytes(s)) }
  function b64uDec(seg) {
    if (!seg) throw new Error('空段');
    if (/[^A-Za-z0-9_\-]/.test(seg)) throw new Error('含 Base64URL 之外的字符（不能有 + / = 或空格）');
    var b = seg.replace(/-/g, '+').replace(/_/g, '/');
    while (b.length % 4) b += '=';
    try { return H.unb64(b) } catch (e) { throw new Error('Base64URL 解码失败') }
  }
  function hmacSha256(key, msg) {
    var S = H.subtle();
    return S.importKey('raw', H.bytes(key), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify'])
      .then(function (k) { return S.sign('HMAC', k, H.bytes(msg)) })
      .then(function (buf) { return new Uint8Array(buf) });
  }
  // 定长比较：先长度后逐字节异或，不因提前返回暴露差异位置
  function ctEq(a, b) {
    if (a.length !== b.length) return false;
    var diff = 0;
    for (var i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
    return diff === 0;
  }
  function claimTime(u) {
    if (typeof u !== 'number' || !isFinite(u)) return '不是数字秒级时间戳，无法换算';
    var d = new Date(u * 1000);
    if (isNaN(d.getTime())) return '时间戳越界，无法换算';
    return d.toISOString().replace('T', ' ').slice(0, 19) + ' UTC（本地 ' + d.toLocaleString() + '）';
  }
  function pretty(o) { return JSON.stringify(o, null, 2) }
  var JWT_NOTE = '\n— 安全说明：密钥与令牌只在本机内存里参与运算，未发出任何请求。HS256 是对称算法，'
    + '任何持有同一密钥的人都能伪造令牌；对外发牌请改用 RS256/ES256 等非对称算法，并给令牌设置较短 exp。';

  H.def('JWT 签发', '开发工具', 'HS256 本地签发，头部载荷密钥输入即出三段令牌', '⚷', {
    title: 'JWT 签发（HS256 · 本地 WebCrypto）',
    sample: '{\n  "sub": "1234567890",\n  "name": "John Doe",\n  "iat": 1516239022,\n  "exp": 4102444800\n}',
    // 密钥框是 .tool-num（在 samples 的控件集合里），不一起填就点完示例报「密钥不能为空」
    samples: ['{\n  "sub": "1234567890",\n  "name": "John Doe",\n  "iat": 1516239022,\n  "exp": 4102444800\n}', 'NexTools-演示密钥-请换成你自己的', null],
    mount: function (el) {
      el.innerHTML = '<textarea class="tool-in" rows="9" placeholder=\'载荷 JSON，如 {"sub":"42","exp":1893456000}\' aria-label="JWT 载荷输入"></textarea>'
        + '<div class="tool-bar"><label class="tool-lbl">密钥 <input class="tool-num" type="text" placeholder="HS256 共享密钥（必填）" style="width:260px"></label>'
        + '<label class="tool-lbl">头部 JSON（留空用默认 alg/typ） <input class="tool-num" type="text" placeholder=\'{"alg":"HS256","typ":"JWT"}\' style="width:240px"></label></div>'
        + '<div class="tool-bar"><button class="primary tool-run">签发</button><button class="tool-copy">复制结果</button></div><pre class="tool-out"></pre>';
      H.bind(el, function () {
        var raw = txt(el), key = num(el, 0).value;
        if (!key) throw new Error('密钥不能为空：HS256 必须有共享密钥，留空无法签名');
        if (!raw.trim()) throw new Error('先填载荷 JSON');
        var pay;
        try { pay = JSON.parse(raw) } catch (e) { throw new Error('载荷不是合法 JSON：' + firstLine(e)) }
        if (!pay || typeof pay !== 'object' || Array.isArray(pay)) throw new Error('载荷必须是 JSON 对象（不能是数组、字符串或数字）');
        var head = { alg: 'HS256', typ: 'JWT' };
        var hr = num(el, 1).value.trim();
        if (hr) {
          try { head = JSON.parse(hr) } catch (e) { throw new Error('头部不是合法 JSON：' + firstLine(e)) }
          if (!head || typeof head !== 'object' || Array.isArray(head)) throw new Error('头部必须是 JSON 对象');
        }
        if (String(head.alg) !== 'HS256') throw new Error('只支持 HS256：头部 alg 当前是 ' + JSON.stringify(head.alg) + '（none / RS256 / ES256 等本工具不做）');
        var h = b64uEnc(JSON.stringify(head)), p = b64uEnc(JSON.stringify(pay));
        return hmacSha256(key, h + '.' + p).then(function (sig) {
          var token = h + '.' + p + '.' + b64u(sig);
          var lines = [token, '', '头部：' + pretty(head), '载荷：' + pretty(pay), '签名：' + b64u(sig) + '（' + sig.length * 8 + ' bit，HMAC-SHA256 全长）'];
          if (typeof pay.exp === 'number') lines.push('过期 exp：' + claimTime(pay.exp));
          if (typeof pay.iat === 'number') lines.push('签发 iat：' + claimTime(pay.iat));
          if (typeof pay.exp === 'number' && pay.exp * 1000 <= Date.now()) lines.push('注意：这个 exp 已经过期，签发成功不代表可用。');
          if (key.length < 16) lines.push('', '警告：密钥只有 ' + key.length + ' 字符，强度不足，建议至少 32 字节随机值。');
          lines.push(JWT_NOTE);
          H.set(el, lines.join('\n'));
        });
      });
      H.bindCopy(el, function () { return (el.querySelector('.tool-out').textContent || '').split('\n')[0] });
    }
  });

  H.def('JWT 验签', '开发工具', '用密钥重算 HMAC-SHA256 并定长比较，明确四种结论', '⚿', {
    title: 'JWT 验签（只支持 HS256 · 本地重算签名）',
    sample: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIiwibmFtZSI6IkpvaG4gRG9lIiwiaWF0IjoxNTE2MjM5MDIyfQ.SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV_adQssw5c',
    // 这是一枚用下面这个演示密钥真签出来的令牌（exp=2000000000），点示例即可验出「签名有效」，不是假样本
    samples: ['eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIiwibmFtZSI6IkpvaG4gRG9lIiwiaWF0IjoxNzAwMDAwMDAwLCJleHAiOjIwMDAwMDAwMDB9.dCvR-sZOT9Ulre5ARWttXxehbkxyOClhHk-8ODd9A54', 'NexTools-演示密钥-请换成你自己的', null],
    mount: function (el) {
      el.innerHTML = '<textarea class="tool-in" rows="7" placeholder="粘贴 header.payload.signature 三段令牌" aria-label="JWT 令牌输入"></textarea>'
        + '<div class="tool-bar"><label class="tool-lbl">密钥 <input class="tool-num" type="text" placeholder="HS256 共享密钥（必填）" style="width:260px"></label>'
        + '<label class="tool-lbl">当前时间（可选，测试过期用） <input class="tool-num" type="text" placeholder="留空取本机时间，或填 2030-01-01" style="width:200px"></label></div>'
        + '<div class="tool-bar"><button class="primary tool-run">验签</button><button class="tool-copy">复制结果</button></div><pre class="tool-out"></pre>';
      H.bind(el, function () {
        var token = txt(el).trim(), key = num(el, 0).value;
        if (!token) throw new Error('先粘贴要验证的 JWT');
        if (!key) throw new Error('HS256 是对称算法，必须填共享密钥才能验签（空密钥或「不验签只看载荷」都是不安全做法）');
        var now = Date.now();
        var nt = num(el, 1).value.trim();
        if (nt) {
          var parsed = Date.parse(nt);
          if (isNaN(parsed)) throw new Error('当前时间无法识别：' + nt + '（可用 2030-01-01 这类可被 Date.parse 识别的写法）');
          now = parsed;
        }
        return verify(token, key, now).then(function (r) {
          H.set(el, '结论：' + r.status + '\n\n' + r.body);
        });
      });
      H.bindCopy(el);
    }
  });

  function verify(token, key, now) {
    var parts = token.split('.');
    function bad(detail, extra) {
      return { status: '格式错误（未做任何信任判断）', body: detail + '\n\n' + (extra || '提示：JWT 是 base64url(header) + "." + base64url(payload) + "." + base64url(HMAC-SHA256 签名)，三段都要存在。') + JWT_NOTE };
    }
    if (parts.length !== 3) return Promise.resolve(bad('段数为 ' + parts.length + '，需要正好 3 段（用 . 分隔，签名段可以为空字符串但不能缺位）。'));
    if (!parts[0] || !parts[1]) return Promise.resolve(bad('头部段或载荷段为空。'));
    var headU8, payU8, sigU8;
    try { headU8 = b64uDec(parts[0]) } catch (e) { return Promise.resolve(bad('头部段解码失败：' + e.message + '。')) }
    try { payU8 = b64uDec(parts[1]) } catch (e) { return Promise.resolve(bad('载荷段解码失败：' + e.message + '。')) }
    try { sigU8 = b64uDec(parts[2]) } catch (e) { return Promise.resolve(bad('签名段解码失败：' + e.message + '。')) }
    var head, pay;
    try { head = JSON.parse(H.text(headU8)) } catch (e) { return Promise.resolve(bad('头部不是合法 JSON：' + firstLine(e) + '。')) }
    try { pay = JSON.parse(H.text(payU8)) } catch (e) { return Promise.resolve(bad('载荷不是合法 JSON：' + firstLine(e) + '。')) }
    if (!head || typeof head !== 'object' || Array.isArray(head)) return Promise.resolve(bad('头部 JSON 顶层不是对象。'));
    if (!pay || typeof pay !== 'object' || Array.isArray(pay)) return Promise.resolve(bad('载荷 JSON 顶层不是对象。'));

    var base = ['头部：' + pretty(head), '载荷：' + pretty(pay)];
    var alg = String(head.alg || '');
    if (alg.toLowerCase() === 'none' || alg === '') {
      return Promise.resolve({
        status: '格式错误（拒绝：alg=none 属算法混淆攻击面）',
        body: base.join('\n') + '\n\n头部 alg 是 ' + JSON.stringify(head.alg) + '：本工具一律视为无效令牌，不做任何「无签名即放行」。'
          + '\n正确服务端的常见事故就是接受 alg:none 的令牌，把签名校验整个跳过。' + JWT_NOTE
      });
    }
    if (alg !== 'HS256') {
      return Promise.resolve({
        status: '格式错误（拒绝：算法不受支持，疑似算法混淆）',
        body: base.join('\n') + '\n\n头部 alg 是 ' + JSON.stringify(head.alg) + '，本工具只支持 HS256：'
          + '不尝试按 RS256/ES256 公钥验签，也不接受 HS384/HS512 —— 混用算法族是经典的「降级/混淆」绕过。'
          + '\n若确实需要非对称算法，请在服务端用受控库完成。' + JWT_NOTE
      });
    }
    return hmacSha256(key, parts[0] + '.' + parts[1]).then(function (expect) {
      var ok = ctEq(expect, sigU8);
      var detail = base.concat(['', '签名（令牌内）：' + b64u(sigU8), '签名（本机重算）：' + b64u(expect), '比对方式：等长后逐字节异或（定长比较，长度不同直接判负）',
        '本机 HMAC-SHA256 = ' + H.hx(expect)]);
      var claims = [];
      ['iat', 'exp', 'nbf'].forEach(function (k) {
        if (pay[k] === undefined) return;
        if (typeof pay[k] !== 'number') { claims.push(k + '：' + JSON.stringify(pay[k]) + '（不是数字秒级时间戳，本工具不据此判定有效期）'); return }
        claims.push(k + '：' + pay[k] + ' → ' + claimTime(pay[k]));
      });
      if (claims.length) detail.push('', '时间声明：', '  ' + claims.join('\n  '));
      detail.push('判定基准时间：' + claimTime(Math.floor(now / 1000)));
      if (!ok) {
        return {
          status: '签名不匹配（令牌不可信，载荷内容仅供参考）',
          body: detail.join('\n') + '\n\n重算结果与令牌签名段不一致：密钥不对，或头部/载荷被改过（哪怕只改一个字符）。'
            + '\n这种令牌必须直接拒绝；不要因为载荷「看起来正常」就放行。' + JWT_NOTE
        };
      }
      if (typeof pay.exp === 'number' && pay.exp * 1000 <= now) {
        return {
          status: '已过期（签名正确，但 exp 已过）',
          body: detail.join('\n') + '\n\n签名校验通过，exp=' + pay.exp + ' 对应 ' + claimTime(pay.exp) + '，早于判定时间，属过期令牌。'
            + '\n过期与伪造要分开处理：这个令牌确实由合法密钥签发，只是该刷新了。' + JWT_NOTE
        };
      }
      if (typeof pay.nbf === 'number' && pay.nbf * 1000 > now) {
        return {
          status: '签名正确（但 nbf 未到，当前尚不可用）',
          body: detail.join('\n') + '\n\nnbf=' + pay.nbf + ' 对应 ' + claimTime(pay.nbf) + '，晚于判定时间。' + JWT_NOTE
        };
      }
      return {
        status: '签名正确（HS256 重算一致' + (typeof pay.exp === 'number' ? '，且在有效期内' : '，未声明 exp 不过期') + '）',
        body: detail.join('\n') + (typeof pay.exp === 'number' ? '\n\nexp=' + pay.exp + ' → ' + claimTime(pay.exp) + '，尚未过期。' : '\n\n载荷没有 exp：一旦签发就长期有效，风险较高，建议补 exp。') + JWT_NOTE
      };
    });
  }

  // ---------- 配置文件解析：只支持写明的子集，越界一律报错并给行号，绝不静默丢弃 ----------
  function cut(s) { s = String(s); return s.length > 26 ? s.slice(0, 26) + '…' : s }
  function lineOf(src, idx) { var n = 1; for (var i = 0; i < idx && i < src.length; i++) if (src[i] === '\n') n++; return n }
  function norm(src) { return String(src).replace(/\r\n/g, '\n').replace(/\r/g, '\n').replace(/^﻿/, '') }
  var RESERVED = { __proto__: 1, constructor: 1, prototype: 1 };
  function guardKey(k, no) {
    if (RESERVED[k]) throw new Error('第 ' + no + ' 行：键名「' + k + '」与 JS 内置属性同名（原型污染风险），已拒绝');
  }

  // ---- TOML：把源码切成「逻辑行」（合并跨行数组、剥掉注释、保留字符串内的 #） ----
  function tomlLines(src) {
    var res = [], buf = '', start = 1, depth = 0, q = null, i = 0, line = 1;
    while (i < src.length) {
      var ch = src[i];
      if (q) {
        if (q === '"' && ch === '\\') {
          if (i + 1 >= src.length) throw new Error('第 ' + line + ' 行：字符串以孤立反斜杠结尾');
          buf += ch + src[i + 1]; i += 2; continue;
        }
        if (ch === q) { q = null; buf += ch; i++; continue }
        if (ch === '\n') throw new Error('第 ' + line + ' 行：字符串没有闭合（跨行字符串要用三引号，本工具不支持）');
        buf += ch; i++; continue;
      }
      if (ch === '#') { while (i < src.length && src[i] !== '\n') i++; continue }
      if (ch === '"' || ch === "'") { q = ch; buf += ch; i++; continue }
      if (ch === '[' || ch === '{') { depth++; buf += ch; i++; continue }
      if (ch === ']' || ch === '}') { depth--; if (depth < 0) throw new Error('第 ' + line + ' 行：多了一个 ] 或 }，括号不配对'); buf += ch; i++; continue }
      if (ch === '\n') {
        if (depth > 0) { buf += ' '; i++; line++; continue }
        res.push({ no: start, text: buf }); buf = ''; i++; line++; start = line; continue;
      }
      buf += ch; i++;
    }
    if (buf.trim()) res.push({ no: start, text: buf });
    if (q) throw new Error('第 ' + line + ' 行：文件结束时仍有未闭合的引号');
    if (depth !== 0) throw new Error('第 ' + start + ' 行起的括号没有闭合');
    return res;
  }
  function unescapeToml(body, no) {
    var out = '', i = 0, MAP = { '"': '"', '\\': '\\', b: '\b', t: '\t', n: '\n', f: '\f', r: '\r', '/': '/' };
    while (i < body.length) {
      var c = body[i];
      if (c !== '\\') { out += c; i++; continue }
      var n = body[i + 1];
      if (n === undefined) throw new Error('第 ' + no + ' 行：字符串以孤立反斜杠结尾');
      i += 2;
      if (n === 'u' || n === 'U') {
        var len = n === 'u' ? 4 : 8, hex = body.substr(i, len);
        if (hex.length !== len || !/^[0-9a-fA-F]+$/.test(hex)) throw new Error('第 ' + no + ' 行：\\' + n + ' 后需要 ' + len + ' 位十六进制');
        var cp = parseInt(hex, 16);
        if (cp > 0x10FFFF || (cp >= 0xD800 && cp <= 0xDFFF)) throw new Error('第 ' + no + ' 行：\\' + n + hex + ' 不是可用的 Unicode 码位');
        out += String.fromCodePoint(cp); i += len; continue;
      }
      if (!Object.prototype.hasOwnProperty.call(MAP, n)) throw new Error('第 ' + no + ' 行：不支持的转义 \\' + n + '（可用 \\b \\t \\n \\f \\r \\" \\\\ \\/ \\uXXXX \\UXXXXXXXX）');
      out += MAP[n];
    }
    return out;
  }
  function tomlKeyPath(s, no) {
    var parts = [], i = 0;
    while (i < s.length) {
      while (i < s.length && /\s/.test(s[i])) i++;
      if (i >= s.length) break;
      var c = s[i];
      if (c === '"' || c === "'") {
        var j = i + 1, seg = '';
        while (j < s.length && s[j] !== c) {
          if (c === '"' && s[j] === '\\') { if (j + 1 >= s.length) break; seg += s[j] + s[j + 1]; j += 2; continue }
          seg += s[j]; j++;
        }
        if (j >= s.length) throw new Error('第 ' + no + ' 行：键名的引号没有闭合');
        parts.push(c === '"' ? unescapeToml(seg, no) : seg);
        i = j + 1;
      } else {
        var k = i;
        while (i < s.length && !/[\s."',]/.test(s[i])) i++;
        var bare = s.slice(k, i);
        if (!/^[A-Za-z0-9_-]+$/.test(bare)) throw new Error('第 ' + no + ' 行：键名「' + cut(bare) + '」不合法：裸键只允许字母、数字、下划线、连字符，其他字符请用双/单引号包起来');
        parts.push(bare);
      }
      while (i < s.length && /\s/.test(s[i])) i++;
      if (i < s.length) {
        if (s[i] !== '.') throw new Error('第 ' + no + ' 行：键名「' + cut(s.slice(i)) + '」无法识别；多层键请用点号连接（a.b = 1）');
        i++;
      }
    }
    if (!parts.length) throw new Error('第 ' + no + ' 行：键名为空');
    for (var z = 0; z < parts.length; z++) guardKey(parts[z], no);
    return parts;
  }
  function splitKV(t, no) {
    var i = 0, q = null;
    while (i < t.length) {
      var c = t[i];
      if (q) { if (q === '"' && c === '\\') { i += 2; continue } if (c === q) q = null; i++; continue }
      if (c === '"' || c === "'") { q = c; i++; continue }
      if (c === '=') { if (i === 0) throw new Error('第 ' + no + ' 行：= 号左边的键名为空'); return [t.slice(0, i), t.slice(i + 1)] }
      i++;
    }
    throw new Error('第 ' + no + ' 行：这一行没有 = 号，不能当键值对（表头写 [名字]，注释写 # 开头）：' + cut(t));
  }
  function matchWrap(v, open, close, no) {
    var depth = 0, q = null;
    for (var i = 0; i < v.length; i++) {
      var c = v[i];
      if (q) { if (q === '"' && c === '\\') { i++; continue } if (c === q) q = null; continue }
      if (c === '"' || c === "'") { q = c; continue }
      if (c === open) depth++;
      else if (c === close) { depth--; if (depth === 0) { if (i !== v.length - 1) throw new Error('第 ' + no + ' 行：' + close + ' 之后还有多余内容：' + cut(v.slice(i + 1))); return } }
      if (depth < 0) break;
    }
    if (depth !== 0 || q) throw new Error('第 ' + no + ' 行：' + open + ' 与 ' + close + ' 没有配对（括号或引号未闭合）：' + cut(v));
    return v;
  }
  function splitTop(body, no) {
    var inner = body.slice(1, -1), out = [], buf = '', depth = 0, q = null;
    for (var i = 0; i < inner.length; i++) {
      var c = inner[i];
      if (q) {
        if (q === '"' && c === '\\') { buf += c + (inner[i + 1] || ''); i++; continue }
        buf += c;
        if (c === q) q = null;
        continue;
      }
      if (c === '"' || c === "'") { q = c; buf += c; continue }
      if (c === '[' || c === '{') { depth++; buf += c; continue }
      if (c === ']' || c === '}') { depth--; if (depth < 0) throw new Error('第 ' + no + ' 行：括号不配对：' + cut(body)); buf += c; continue }
      if (c === ',' && depth === 0) { out.push(buf); buf = ''; continue }
      buf += c;
    }
    if (q) throw new Error('第 ' + no + ' 行：引号没有闭合：' + cut(body));
    out.push(buf);
    return out;
  }
  function tomlArray(v, no) {
    matchWrap(v, '[', ']', no);
    var items = splitTop(v, no), out = [];
    for (var k = 0; k < items.length; k++) {
      var t = items[k].trim();
      if (!t) { if (k === items.length - 1) continue; throw new Error('第 ' + no + ' 行：数组第 ' + (k + 1) + ' 项是空的（两个逗号之间没有值）') }
      out.push(tomlValue(t, no));
    }
    return out;
  }
  function tomlInline(v, no) {
    matchWrap(v, '{', '}', no);
    var items = splitTop(v, no), obj = {}, seen = {};
    for (var k = 0; k < items.length; k++) {
      var t = items[k].trim();
      if (!t) { if (k === items.length - 1 && k > 0) throw new Error('第 ' + no + ' 行：行内表结尾不允许逗号'); continue }
      var kv = splitKV(t, no), path = tomlKeyPath(kv[0], no), cur = obj;
      for (var d = 0; d < path.length - 1; d++) {
        if (cur[path[d]] === undefined) cur[path[d]] = {};
        if (typeof cur[path[d]] !== 'object') throw new Error('第 ' + no + ' 行：行内表里「' + path.slice(0, d + 1).join('.') + '」不能同时是值和表');
        cur = cur[path[d]];
      }
      var last = path[path.length - 1], full = path.join('.');
      if (seen[full]) throw new Error('第 ' + no + ' 行：行内表里重复键「' + full + '」');
      seen[full] = 1;
      cur[last] = tomlValue(kv[1], no);
    }
    return obj;
  }
  function tomlValue(v, no) {
    v = String(v).trim();
    if (!v) throw new Error('第 ' + no + ' 行：= 号右边是空的，TOML 不允许没有值');
    var c = v[0];
    if (c === '"' || c === "'") {
      var okQ = c === '"' ? /^"((?:\\.|[^"\\])*)"$/.test(v) : /^'([^']*)'$/.test(v);
      if (!okQ) throw new Error('第 ' + no + ' 行：' + (c === '"' ? '基本字符串' : '字面量字符串') + '没有闭合，或闭合引号后还有多余内容：' + cut(v));
      return c === '"' ? unescapeToml(v.slice(1, -1), no) : v.slice(1, -1);
    }
    if (c === '[') return tomlArray(v, no);
    if (c === '{') return tomlInline(v, no);
    if (v === 'true') return true;
    if (v === 'false') return false;
    if (/^[-+]?(inf|nan)$/i.test(v)) throw new Error('第 ' + no + ' 行：不支持 inf / nan（JSON 里没有这个类型），需要请写成字符串');
    if (/^0[xXbBoO]/.test(v)) throw new Error('第 ' + no + ' 行：不支持 0x/0o/0b 进制整数，请用十进制或字符串');
    if (v.indexOf('_') >= 0) throw new Error('第 ' + no + ' 行：不支持数字里的下划线分隔符（如 1_000），请直接写数字');
    if (/^\d{4}-\d{1,2}-\d{1,2}/.test(v) || /^\d{1,2}:\d{2}/.test(v)) throw new Error('第 ' + no + ' 行：不支持日期/时间字面量（转 JSON 会变成字符串或数字，语义不清），请用引号包成字符串');
    if (/^[-+]?0\d/.test(v)) throw new Error('第 ' + no + ' 行：不支持带前导零的整数（' + cut(v) + '）');
    if (/^[-+]?(0|[1-9]\d*)$/.test(v)) {
      var n = Number(v);
      if (!Number.isSafeInteger(n)) throw new Error('第 ' + no + ' 行：整数 ' + cut(v) + ' 超出安全整数范围（±2^53-1），请写成字符串');
      return n;
    }
    if (/^[-+]?(0|[1-9]\d*)?\.\d+([eE][-+]?\d+)?$/.test(v) || /^[-+]?(0|[1-9]\d*)[eE][-+]?\d+$/.test(v)) {
      var f = Number(v);
      if (!isFinite(f)) throw new Error('第 ' + no + ' 行：浮点数 ' + cut(v) + ' 超出可表示范围');
      return f;
    }
    throw new Error('第 ' + no + ' 行：无法识别的值 ' + cut(v) + '。支持字符串/整数/浮点/布尔/数组/行内表；不支持日期时间、inf/nan、0x 进制、下划线数字');
  }
  function tomlDescend(node, path, no) {
    var cur = node;
    for (var i = 0; i < path.length; i++) {
      var k = path[i], v = cur[k];
      if (v === undefined) { cur[k] = {}; cur = cur[k]; continue }
      if (Array.isArray(v)) {
        if (!v.length || typeof v[v.length - 1] !== 'object') throw new Error('第 ' + no + ' 行：「' + path.slice(0, i + 1).join('.') + '」是标量数组，不能再当表使用');
        cur = v[v.length - 1]; continue;
      }
      if (v && typeof v === 'object') { cur = v; continue }
      throw new Error('第 ' + no + ' 行：「' + path.slice(0, i + 1).join('.') + '」已经有值，不能同时作为表');
    }
    return cur;
  }
  function tomlParse(src) {
    src = norm(src);
    var tri = Math.max(src.indexOf('"""'), src.indexOf("'''"));
    if (tri >= 0) throw new Error('第 ' + lineOf(src, tri) + ' 行：不支持三引号跨行字符串（' + (src[tri] === '"' ? '"""' : "'''") + '），请把内容压成一行或改用 JSON');
    var root = {}, cur = root, seenHeader = {}, stmts = tomlLines(src);
    for (var si = 0; si < stmts.length; si++) {
      var no = stmts[si].no, t = stmts[si].text.trim();
      if (!t) continue;
      if (t[0] === '[') {
        var ma = t.match(/^\[\[\s*([^\[\]]+?)\s*\]\]$/), mt = ma ? null : t.match(/^\[\s*([^\[\]]+?)\s*\]$/);
        if (!ma && !mt) throw new Error('第 ' + no + ' 行：表头无法识别：' + cut(t) + '（只支持 [表名] 与 [[数组表名]]）');
        var path = tomlKeyPath(ma ? ma[1] : mt[1], no), key = path.join('.');
        if (ma) {
          var parent = tomlDescend(root, path.slice(0, -1), no), lastK = path[path.length - 1];
          if (parent[lastK] === undefined) parent[lastK] = [{}];
          else if (Array.isArray(parent[lastK])) {
            if (typeof parent[lastK][parent[lastK].length - 1] !== 'object') throw new Error('第 ' + no + ' 行：[[「' + key + '」」与前面的标量数组冲突');
            parent[lastK].push({});
          } else throw new Error('第 ' + no + ' 行：「' + key + '」已经是普通表，不能用 [[...]] 追加数组表');
          cur = parent[lastK][parent[lastK].length - 1];
          continue;
        }
        if (seenHeader[key]) throw new Error('第 ' + no + ' 行：重复的表头 [' + key + ']');
        seenHeader[key] = 1;
        cur = tomlDescend(root, path, no);
        continue;
      }
      var kv = splitKV(t, no), kp = tomlKeyPath(kv[0], no);
      var host = tomlDescend(cur, kp.slice(0, -1), no), lk = kp[kp.length - 1];
      if (Object.prototype.hasOwnProperty.call(host, lk)) throw new Error('第 ' + no + ' 行：重复键「' + kp.join('.') + '」');
      host[lk] = tomlValue(kv[1], no);
    }
    return root;
  }
  function tomlKey(k) { return /^[A-Za-z0-9_-]+$/.test(k) ? k : JSON.stringify(k) }
  function tomlStr(s) {
    var out = '"', MAP = { '\\': '\\\\', '"': '\\"', '\b': '\\b', '\t': '\\t', '\n': '\\n', '\f': '\\f', '\r': '\\r' };
    for (var i = 0; i < s.length; i++) {
      var c = s[i];
      if (MAP[c]) { out += MAP[c]; continue }
      var code = s.charCodeAt(i);
      if (code < 0x20) out += '\\u' + code.toString(16).padStart(4, '0');
      else out += c;
    }
    return out + '"';
  }
  function elType(x) { return x === null ? 'null' : Array.isArray(x) ? 'array' : typeof x }
  function tomlScalar(v, pathName) {
    if (v === null || v === undefined) throw new Error('不支持 null（TOML 里没有 null，键「' + pathName + '」）：请改成空字符串或删除该键');
    var t = typeof v;
    if (t === 'string') return tomlStr(v);
    if (t === 'boolean') return v ? 'true' : 'false';
    if (t === 'number') {
      if (!isFinite(v)) throw new Error('不支持 NaN / Infinity（键「' + pathName + '」），JSON 与 TOML 都无法原样表示');
      if (!Number.isSafeInteger(Number(v))) throw new Error('数字 ' + v + '（键「' + pathName + '」）超出安全整数范围，请转成字符串');
      return String(v);
    }
    if (Array.isArray(v)) {
      if (!v.length) return '[]';
      var first = elType(v[0]);
      for (var i = 0; i < v.length; i++) {
        var et = elType(v[i]);
        if (et === 'object') throw new Error('不支持数组里直接放对象（键「' + pathName + '」第 ' + (i + 1) + ' 项）：对象列表请用数组表 [[名字]] 表达，本工具会在转换时自动处理最外层这种写法');
        if (et !== first) throw new Error('不支持混合类型数组（键「' + pathName + '」：第 1 项是 ' + first + '，第 ' + (i + 1) + ' 项是 ' + et + '）；TOML 要求数组元素同类型');
      }
      return '[' + v.map(function (x) { return tomlScalar(x, pathName) }).join(', ') + ']';
    }
    if (t === 'object') {
      if (!Object.keys(v).length) return '{}';
      throw new Error('不支持在这种位置写嵌套表（键「' + pathName + '」）');
    }
    throw new Error('不支持的值类型 ' + t + '（键「' + pathName + '」）');
  }
  function tomlEmitTable(obj, path, out) {
    var keys = Object.keys(obj), subs = [], aots = [];
    for (var i = 0; i < keys.length; i++) {
      var k = keys[i], v = obj[k], full = path.concat(k).join('.');
      if (RESERVED[k]) throw new Error('键名「' + k + '」与 JS 内置属性同名（原型污染风险），已拒绝');
      if (Array.isArray(v) && v.length && v.every(function (x) { return x && typeof x === 'object' && !Array.isArray(x) })) { aots.push([k, v]); continue }
      if (v && typeof v === 'object' && !Array.isArray(v) && Object.keys(v).length) { subs.push([k, v]); continue }
      out.push(tomlKey(k) + ' = ' + tomlScalar(v, full));
    }
    subs.forEach(function (p) {
      var np = path.concat(p[0]);
      out.push('');
      out.push('[' + np.map(tomlKey).join('.') + ']');
      tomlEmitTable(p[1], np, out);
    });
    aots.forEach(function (p) {
      var np = path.concat(p[0]);
      p[1].forEach(function (item, idx) {
        out.push('');
        out.push('[[' + np.map(tomlKey).join('.') + ']]');
        tomlEmitTable(item, np.concat(''), out);
      });
    });
    return out;
  }
  function tomlEmit(o) {
    if (!o || typeof o !== 'object' || Array.isArray(o)) {
      throw new Error('TOML 的根必须是表（对象），当前 JSON 顶层是' + (Array.isArray(o) ? '数组' : o === null ? 'null' : typeof o) + '：请在外面包一层 { }');
    }
    if (!Object.keys(o).length) return '';
    var out = tomlEmitTable(o, [], []);
    return out.join('\n').replace(/\n{3,}/g, '\n\n').replace(/^\n/, '') + '\n';
  }

  // ---- INI：只有 section + key=value 一层，值一律按字符串处理 ----
  function iniQuoteVal(raw, no, k) {
    if (!raw) return '';
    var c = raw[0];
    if (c === '"' || c === "'") {
      var end = -1;
      for (var i = 1; i < raw.length; i++) {
        if (c === '"' && raw[i] === '\\') { i++; continue }
        if (raw[i] === c) { end = i; break }
      }
      if (end < 0) throw new Error('第 ' + no + ' 行：键「' + k + '」的值引号没有闭合（INI 不支持跨行的值）');
      var tail = raw.slice(end + 1).trim();
      if (tail && tail[0] !== ';' && tail[0] !== '#') throw new Error('第 ' + no + ' 行：键「' + k + '」的值在闭合引号后还有多余内容：' + cut(tail));
      if (c === "'") return raw.slice(1, end);
      var body = raw.slice(1, end), out = '', j = 0, MAP = { '"': '"', '\\': '\\', n: '\n', t: '\t', r: '\r' };
      while (j < body.length) {
        var ch = body[j];
        if (ch !== '\\') { out += ch; j++; continue }
        var n2 = body[j + 1];
        if (n2 === undefined) throw new Error('第 ' + no + ' 行：值以孤立反斜杠结尾');
        if (!Object.prototype.hasOwnProperty.call(MAP, n2)) throw new Error('第 ' + no + ' 行：不支持的转义 \\' + n2 + '（值里只支持 \\" \\\\ \\n \\t \\r）');
        out += MAP[n2]; j += 2;
      }
      return out;
    }
    if (/\\$/.test(raw)) throw new Error('第 ' + no + ' 行：不支持用反斜杠把值续到下一行');
    var cm = raw.search(/[;#]/);
    if (cm >= 0) raw = raw.slice(0, cm);
    return raw.trim();
  }
  function iniParse(src) {
    var lines = norm(src).split('\n'), out = {}, cur = null, curName = '', hits = 0;
    for (var i = 0; i < lines.length; i++) {
      var t = lines[i].trim(), no = i + 1;
      if (!t || t[0] === ';' || t[0] === '#') continue;
      if (t[0] === '[') {
        var m = t.match(/^\[\s*([^\[\]]*?)\s*\](.*)$/);
        if (!m) throw new Error('第 ' + no + ' 行：section 头无法识别：' + cut(t) + '（应写成 [段名]）');
        var rest = m[2].trim();
        if (rest && rest[0] !== ';' && rest[0] !== '#') throw new Error('第 ' + no + ' 行：section 头的 ] 之后还有多余内容：' + cut(rest));
        curName = m[1];
        if (!curName) throw new Error('第 ' + no + ' 行：section 名为空（应写成 [段名]）');
        if (/["']/.test(curName)) throw new Error('第 ' + no + ' 行：不支持带引号的 section 名：' + cut(curName));
        guardKey(curName, no);
        if (out[curName] === undefined) out[curName] = {};
        cur = out[curName];
        continue;
      }
      if (!cur) throw new Error('第 ' + no + ' 行：出现了不在任何 [section] 里的键值对（缺少 section）：全局项请放到 [global] 这样的段内');
      var eq = t.indexOf('=');
      if (eq < 0) throw new Error('第 ' + no + ' 行：缺少 = 号，INI 每行都要写成 key=value：' + cut(t));
      var k = t.slice(0, eq).trim();
      if (!k) throw new Error('第 ' + no + ' 行：= 号左边的键名为空');
      guardKey(k, no);
      if (Object.prototype.hasOwnProperty.call(cur, k)) throw new Error('第 ' + no + ' 行：段 [' + curName + '] 里键「' + k + '」重复');
      var v2 = iniQuoteVal(t.slice(eq + 1).trim(), no, k);
      cur[k] = v2; hits++;
    }
    if (!Object.keys(out).length) throw new Error('没解析出任何 section：至少要有一个 [段名] 和一行 key=value');
    if (!hits) throw new Error('解析出 ' + Object.keys(out).length + ' 个 section，但一个键值对都没有');
    return out;
  }
  function iniKeyOut(k, where) {
    if (!k) throw new Error('不支持空键名（' + where + '）');
    if (/[[\]=\r\n]/.test(k)) throw new Error('无法写成 INI：「' + cut(k) + '」里含 [ ] = 或换行（' + where + '）');
    return k;
  }
  function iniValOut(v, where) {
    if (/[\r\n]/.test(v)) throw new Error('不支持含换行的值（' + where + '）：INI 没有多行值');
    if (v === '') return '""';
    if (/^[\s]|[\s]$/.test(v) || /[;#=]/.test(v) || v[0] === '"' || v[0] === "'") {
      return '"' + v.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\t/g, '\\t') + '"';
    }
    return v;
  }
  function iniEmit(o) {
    if (!o || typeof o !== 'object' || Array.isArray(o)) {
      throw new Error('JSON → INI 顶层必须是对象（每个键写成一个 [section]），当前是' + (Array.isArray(o) ? '数组' : o === null ? 'null' : typeof o));
    }
    var keys = Object.keys(o);
    if (!keys.length) throw new Error('对象是空的，没有可写的 section');
    var out = [];
    keys.forEach(function (k) {
      var v = o[k], sk = iniKeyOut(k, 'section 名');
      if (v === null || v === undefined) throw new Error('不支持 null 值：[' + k + ']（INI 没有 null 类型）');
      if (Array.isArray(v)) throw new Error('不支持数组值：[' + k + ']（INI 只有 key=value，请把数组拆成多个键）');
      if (typeof v !== 'object') throw new Error('[' + k + '] 的值是 ' + typeof v + ' 而不是对象：INI 的每项内容必须归到 section 里，请再包一层 { }');
      out.push('[' + sk + ']');
      Object.keys(v).forEach(function (kk) {
        var vv = v[kk], full = '[' + k + '].' + kk;
        if (vv === null || vv === undefined) throw new Error('不支持 null 值：' + full);
        if (typeof vv === 'object') throw new Error('不支持两层以上嵌套：' + full + '（INI 只有 section 一层；要保留结构请继续用 JSON）');
        out.push(iniKeyOut(kk, '键名') + ' = ' + iniValOut(String(vv), full));
      });
      out.push('');
    });
    return out.join('\n').replace(/\n+$/, '') + '\n';
  }

  var TOML_TOOL_NOTE = '\n— TOML 子集：支持 [表]、[[数组表]]、裸键/引号键/点号键、基本字符串（\\t \\n \\uXXXX 等转义）、字面量字符串（单引号不转义）、整数、浮点、布尔、数组（可跨行、可嵌套、允许结尾逗号）、行内表、# 注释。'
    + '不支持：三引号跨行字符串、日期时间字面量、inf/nan、0x/0o/0b 进制、数字下划线、多行行内表、null（JSON 侧的 null 也会报错而不是丢弃）。'
    + '所有不支持项都会带行号明确报错，不做静默丢弃。';
  var INI_TOOL_NOTE = '\n— INI 说明：只有 [section] 与 key=value 一层结构；注释用 ; 或 #（整行，或未加引号值里的行内注释）；值可用双引号（支持 \\" \\\\ \\n \\t \\r）或单引号（原样）。'
    + '类型一律不猜：解析出的值全部是字符串，"1.10" 不会变成 1.1、"yes" 不会变成布尔；反向导出时数字/布尔会先 String() 成字符串。'
    + '不支持：跨行的值、反斜杠续行、两层以上嵌套、数组值、null 值、重复键。';

  H.def('TOML JSON 互转', '开发工具', 'TOML ↔ JSON 双向，子集外写法报错并给行号', '▤', {
    title: 'TOML ↔ JSON（本地子集解析，不联网）',
    sample: '# 服务配置\ntitle = "NexTools"\ncount = 200\nratio = 1.5\nenabled = true\ntags = ["dev", "tools"]\n\n[owner]\nname = \'Ada\'\nemail = "ada@example.com"\n\n[[tools]]\nid = "jwt"\nfree = true\n\n[[tools]]\nid = "toml"\nfree = true\n',
    mount: function (el) {
      el.innerHTML = '<textarea class="tool-in" rows="12" placeholder="TOML → JSON 粘贴 TOML；JSON → TOML 粘贴 JSON 对象" aria-label="TOML 输入"></textarea>'
        + '<div class="tool-bar"><label class="tool-lbl">方向 <select class="tool-sel"><option value="t2j">TOML → JSON</option><option value="j2t">JSON → TOML</option></select></label>'
        + '<button class="primary tool-run">转换</button><button class="tool-copy">复制结果</button></div><pre class="tool-out"></pre>';
      H.bind(el, function () {
        var v = txt(el);
        if (!v.trim()) throw new Error('先粘贴内容');
        if (sel(el, 0).value === 'j2t') {
          var o;
          try { o = JSON.parse(v) } catch (e) { throw new Error('JSON 解析失败：' + firstLine(e)) }
          var t = tomlEmit(o);
          H.set(el, (t || '(空对象，无内容可写)') + '\n---\n' + TOML_TOOL_NOTE);
          return;
        }
        var parsed = tomlParse(v);
        var count = Object.keys(parsed).length;
        if (!count) throw new Error('解析成功但一个键都没有（全文只有注释或空行）');
        H.set(el, JSON.stringify(parsed, null, 2) + '\n---\n根级键 ' + count + ' 个' + TOML_TOOL_NOTE);
      });
      H.bindCopy(el);
    }
  });

  H.def('INI JSON 互转', '开发工具', 'INI ↔ JSON，section 与 key=value，值恒为字符串', '☰', {
    title: 'INI ↔ JSON（本地解析，不联网）',
    sample: '; 应用配置\n[app]\nname = NexTools\nport = 8080\ndebug = true\ntitle = "带 空格 与 = 号 的值"\n\n[database]\nhost = 127.0.0.1\npassword = \'p@ss;word\'  ; 单引号内分号不算注释\n',
    mount: function (el) {
      el.innerHTML = '<textarea class="tool-in" rows="12" placeholder="INI → JSON 粘贴 INI；JSON → INI 粘贴「section: { key: value }」两层对象" aria-label="INI 输入"></textarea>'
        + '<div class="tool-bar"><label class="tool-lbl">方向 <select class="tool-sel"><option value="i2j">INI → JSON</option><option value="j2i">JSON → INI</option></select></label>'
        + '<button class="primary tool-run">转换</button><button class="tool-copy">复制结果</button></div><pre class="tool-out"></pre>';
      H.bind(el, function () {
        var v = txt(el);
        if (!v.trim()) throw new Error('先粘贴内容');
        if (sel(el, 0).value === 'j2i') {
          var o;
          try { o = JSON.parse(v) } catch (e) { throw new Error('JSON 解析失败：' + firstLine(e)) }
          H.set(el, iniEmit(o) + '\n---\n' + INI_TOOL_NOTE);
          return;
        }
        var obj = iniParse(v), secs = Object.keys(obj), total = 0;
        secs.forEach(function (s) { total += Object.keys(obj[s]).length });
        H.set(el, JSON.stringify(obj, null, 2) + '\n---\n' + secs.length + ' 个 section / ' + total + ' 个键（值全部是字符串）' + INI_TOOL_NOTE);
      });
      H.bindCopy(el);
    }
  });

  // ---- dotenv：KEY=value，支持 export / 引号 / 注释 / 引号内的跨行值 ----
  function envKey(s, no) {
    var k = s.trim();
    if (!k) throw new Error('第 ' + no + ' 行：= 号左边的键名为空');
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(k)) {
      throw new Error('第 ' + no + ' 行：键名「' + cut(k) + '」不合法：dotenv 的键只允许字母、数字、下划线，且不能以数字开头（不支持反引号或引号包裹的键名）');
    }
    guardKey(k, no);
    return k;
  }
  function envExpand(body, no) {
    var out = '', i = 0, MAP = { '"': '"', '\\': '\\', n: '\n', t: '\t', r: '\r', b: '\b', f: '\f', '/': '/', '$': '$' };
    while (i < body.length) {
      var c = body[i];
      if (c !== '\\') { out += c; i++; continue }
      var n = body[i + 1];
      if (n === undefined) { out += '\\'; break }
      if (!Object.prototype.hasOwnProperty.call(MAP, n)) throw new Error('第 ' + no + ' 行：不支持的转义 \\' + n + '（双引号值里支持 \\" \\\\ \\n \\t \\r \\$）');
      out += MAP[n]; i += 2;
    }
    return out;
  }
  function envParse(src) {
    var lines = norm(src).split('\n'), out = {}, seen = {}, i = 0, hits = 0;
    while (i < lines.length) {
      var no = i + 1, t = lines[i];
      var trimmed = t.trim();
      if (!trimmed || trimmed[0] === '#') { i++; continue }
      if (/^export\s+/.test(trimmed)) trimmed = trimmed.replace(/^export\s+/, '');
      var eq = trimmed.indexOf('=');
      if (eq < 0) throw new Error('第 ' + no + ' 行：缺少 = 号，dotenv 每行要写成 KEY=value（注释请用 # 单独一行）：' + cut(trimmed));
      var k = envKey(trimmed.slice(0, eq), no);
      var raw = trimmed.slice(eq + 1);
      var value, startNo = no;
      var q = raw.trim()[0];
      if (q === '"' || q === "'") {
        var body = raw.trim().slice(1), closed = false, parts = [];
        var j = i;
        while (j < lines.length) {
          var scan = j === i ? body : norm(lines[j]);
          for (var c2 = 0; c2 < scan.length; c2++) {
            if (q === '"' && scan[c2] === '\\') { c2++; continue }
            if (scan[c2] === q) {
              parts.push(scan.slice(0, c2));
              var tail = scan.slice(c2 + 1).trim();
              if (tail && tail[0] !== '#') throw new Error('第 ' + (j + 1) + ' 行：闭合引号后还有多余内容：' + cut(tail));
              closed = true; break;
            }
          }
          if (closed) { i = j + 1; break }
          parts.push(scan + '\n');
          j++;
          if (j - i > 200) throw new Error('第 ' + startNo + ' 行起的引号值超过 200 行，疑似漏写闭合引号');
        }
        if (!closed) throw new Error('第 ' + startNo + ' 行：' + (q === '"' ? '双' : '单') + '引号值到文件末尾都没有闭合');
        value = parts.join('');
        if (q === '"') value = envExpand(value, startNo);
      } else {
        var cm = raw.search(/(^|\s)#/);
        value = (cm >= 0 ? raw.slice(0, cm) : raw).trim();
        if (/\\$/.test(raw.trim()) && !/\\\\$/.test(raw.trim())) throw new Error('第 ' + no + ' 行：不支持用反斜杠把未加引号的值续到下一行（要跨行请改用双引号包裹）');
        i++;
      }
      if (seen[k]) throw new Error('第 ' + no + ' 行：键「' + k + '」重复（第 ' + seen[k] + ' 行已定义）：本工具拒绝静默覆盖，请删掉其中一个');
      seen[k] = no;
      out[k] = value; hits++;
    }
    if (!hits) throw new Error('没解析出任何键值对（至少要有一行 KEY=value）');
    return out;
  }
  function envEmit(o) {
    if (!o || typeof o !== 'object' || Array.isArray(o)) {
      throw new Error('JSON → dotenv 顶层必须是对象（键名 → 值），当前是' + (Array.isArray(o) ? '数组' : o === null ? 'null' : typeof o) + '；嵌套结构请先展平');
    }
    var keys = Object.keys(o);
    if (!keys.length) throw new Error('对象是空的，没有可写的键');
    var out = [];
    keys.forEach(function (k) {
      var v = o[k];
      if (v === null || v === undefined) throw new Error('不支持 null / undefined（键「' + k + '」）：dotenv 没有空值语义，需要就写空字符串 ""');
      if (typeof v === 'object') throw new Error('不支持数组或嵌套对象（键「' + k + '」）：dotenv 只有扁平的字符串键值，请改用 JSON / INI');
      var kk = k.trim();
      if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(kk)) throw new Error('键名「' + cut(k) + '」不合法：只允许字母、数字、下划线，且不能以数字开头');
      if (RESERVED[kk]) throw new Error('键名「' + kk + '」与 JS 内置属性同名（原型污染风险），已拒绝');
      var s = String(v);
      if (s === '') { out.push(kk + '=""'); return }
      if (/["'\\\r\n]/.test(s) || /^\s|\s$/.test(s) || /\s#/.test(s)) {
        out.push(kk + '="' + s.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '\\n').replace(/\r/g, '\\r').replace(/\t/g, '\\t') + '"');
        return;
      }
      out.push(kk + '=' + s);
    });
    return out.join('\n') + '\n';
  }

  var ENV_TOOL_NOTE = '\n— dotenv 说明：支持 KEY=value、export KEY=value、双引号值（\\n \\t \\" \\\\ 等转义、可跨行）、单引号值（原样、可跨行）、# 整行注释与未加引号值的行内注释（# 前需空白或行首）。'
    + '限制：不做变量插值（${VAR} 原样保留），不支持未加引号值的反斜杠续行，不支持引号包裹的键名，不做类型推断（值一律是字符串），键重复直接报错而不是后者覆盖。'
    + '反向导出时含空格/#/引号/换行的值会自动加双引号并转义，空值写成 KEY=""。';

  H.def('dotenv JSON 互转', '开发工具', '.env ↔ JSON 双向，支持 export 引号与多行值', '◫', {
    title: 'dotenv ↔ JSON（本地解析，不联网）',
    sample: '# 数据库\nDB_HOST=127.0.0.1\nexport DB_PORT=5432\nDB_NAME="nex tools"\nDB_PASS=\'p@ss #word\'\nPRIVATE_KEY="-----BEGIN KEY-----\nline2\n-----END KEY-----\n"\nEMPTY=\nTOKEN=abc123  # 行内注释\n',
    mount: function (el) {
      el.innerHTML = '<textarea class="tool-in" rows="12" placeholder=".env → JSON 粘贴 dotenv 内容；JSON → .env 粘贴扁平对象" aria-label="dotenv 输入"></textarea>'
        + '<div class="tool-bar"><label class="tool-lbl">方向 <select class="tool-sel"><option value="e2j">dotenv → JSON</option><option value="j2e">JSON → dotenv</option></select></label>'
        + '<button class="primary tool-run">转换</button><button class="tool-copy">复制结果</button></div><pre class="tool-out"></pre>';
      H.bind(el, function () {
        var v = txt(el);
        if (!v.trim()) throw new Error('先粘贴内容');
        if (sel(el, 0).value === 'j2e') {
          var o;
          try { o = JSON.parse(v) } catch (e) { throw new Error('JSON 解析失败：' + firstLine(e)) }
          H.set(el, envEmit(o) + '\n---\n' + ENV_TOOL_NOTE);
          return;
        }
        var obj = envParse(v), ks = Object.keys(obj), ml = 0;
        ks.forEach(function (k) { if (/\n/.test(obj[k])) ml++ });
        H.set(el, JSON.stringify(obj, null, 2) + '\n---\n' + ks.length + ' 个键' + (ml ? '，其中 ' + ml + ' 个是跨行值' : '') + '；值一律是字符串' + ENV_TOOL_NOTE);
      });
      H.bindCopy(el);
    }
  });

  // ---- 正则模板速查：内置分组模板，每条自带测试串并现场跑出命中 ----
  var RE_GROUPS = [
    ['联系方式', [
      { n: '电子邮箱（常用近似）', p: '^[\\w.!#$%&\'*+/=?^`{|}~-]+@[\\w-]+(?:\\.[\\w-]+)+$', f: '', s: 'ada.lovelace@example.com', note: '这是工程上常用的近似写法，不是 RFC 5322 全文规范；引号本地部分、IP 字面量域名等没有覆盖。' },
      { n: '中国大陆手机号', p: '1[3-9]\\d{9}', f: 'g', s: '联系 13812345678 或 15900001111，12345678901 不算', note: '只看号段前缀，不判断是否真实放号。' },
      { n: '固定电话（可带区号/分机）', p: '(?:0\\d{2,3}-)?\\d{7,8}(?:-\\d{1,6})?', f: 'g', s: '010-88776655 转 802，0755-12345678', note: '分隔符写法多样，跨运营商格式不统一。' },
      { n: '国际号码 E.164', p: '^\\+[1-9]\\d{6,14}$', f: '', s: '+8613812345678', note: '要求带 + 前缀且无空格/连字符。' }
    ]],
    ['网络地址', [
      { n: 'URL（http/https）', p: 'https?:\\/\\/[^\\s\/?#]+(?:[\/?#][^\\s]*)?', f: 'g', s: '看 https://a.cn/x?y=1#z 和 http://localhost:3000', note: '只截到下一个空白，中文 URL 需先转义或加 [^\\s] 白名单。' },
      { n: 'IPv4（宽松四段）', p: '\\b\\d{1,3}(?:\\.\\d{1,3}){3}\\b', f: 'g', s: '192.168.1.10 与 999.1.1.1 都会命中', note: '宽松版不校验 0-255，严格版见下一条。' },
      { n: 'IPv4（严格 0-255）', p: '\\b(?:25[0-5]|2[0-4]\\d|1\\d\\d|[1-9]?\\d)(?:\\.(?:25[0-5]|2[0-4]\\d|1\\d\\d|[1-9]?\\d)){3}\\b', f: 'g', s: '10.0.0.1 ok，256.1.1.1 不命中', note: '仍不排除前导零写法（01.2.3.4 视实现而定）。' },
      { n: 'IPv6（完整 8 组）', p: '\\b(?:[0-9a-fA-F]{1,4}:){7}[0-9a-fA-F]{1,4}\\b', f: 'g', s: '2001:0db8:0000:0000:0000:0000:0000:0001', note: '不处理 :: 缩写，缩写版需要另外判（一条正则写不干净）。' },
      { n: 'MAC 地址', p: '\\b(?:[0-9a-fA-F]{2}[:-]){5}[0-9a-fA-F]{2}\\b', f: 'g', s: 'aa-bb-cc-dd-ee-ff / 00:1A:2B:3C:4D:5E', note: '不校验厂商前缀。' },
      { n: '域名', p: '\\b(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\\.)+[a-z]{2,24}\\b', f: 'gi', s: 'api.nextools.dev 与 x--y.bad.cn', note: '不校验 IDN/ punycode，也不判断 TLD 是否真实存在。' },
      { n: 'CIDR 网段', p: '^\\d{1,3}(?:\\.\\d{1,3}){3}\\/(?:[12]?\\d|3[0-2])$', f: '', s: '10.0.0.0/8', note: '前缀长度只判 0-32 范围。' }
    ]],
    ['文本处理', [
      { n: '中日韩汉字', p: '[\\u4e00-\\u9fff]', f: 'g', s: 'NexTools 在线工具箱 2026', note: '只覆盖基本区，扩展 A/B 区与兼容表意文字不在内。' },
      { n: '全角字符（标点/假名）', p: '[\\uff01-\\uff60\\uffe0-\\uffe6]', f: 'g', s: '全角：，！（），请检查', note: '用于中英标点混排体检。' },
      { n: '空白行', p: '^[ \\t]*$', f: 'gm', s: '第一行\n   \n第三行\t\t', note: '配合多行标志，命中即空行或只含空白。' },
      { n: 'HTML 标签', p: '<\\/?[a-z][a-z0-9-]*(?:\\s+[^<>]*?)?\\/?>', f: 'gi', s: '<p class="a">x</p><br/><div>y', note: '正则解析 HTML 本质上不可靠（注释、脚本里的标签会误判），只做粗略统计。' },
      { n: '连续 3 个及以上重复字', p: '(\\S)\\1{2,}', f: 'g', s: '哈哈哈太好了!!!', note: '常用于清洗表情/结巴输入。' }
    ]],
    ['数字与金额', [
      { n: '整数（可带符号）', p: '^[-+]?\\d+$', f: '', s: '-2026', note: '不含千分位与下划线。' },
      { n: '小数（可省略整数位）', p: '^[-+]?(?:\\d+(?:\\.\\d+)?|\\.\\d+)$', f: '', s: '3.14', note: '不接受 1. 这种结尾点。' },
      { n: '千分位金额（两位小数可选）', p: '^[-+]?(?:\\d{1,3}(?:,\\d{3})+|\\d+)(?:\\.\\d{1,2})?$', f: '', s: '1,234,567.89', note: '不校验分组是否规范之外的币种符号。' },
      { n: '科学计数法', p: '^[-+]?\\d+(?:\\.\\d+)?[eE][-+]?\\d+$', f: '', s: '1.5e-9', note: '' },
      { n: 'HEX 颜色（3/6/8 位）', p: '^#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$', f: 'i', s: '#168CFF', note: '不含 rgb()/hsl() 函数写法。' },
      { n: '十六进制串（可带 0x）', p: '^(?:0[xX])?[0-9a-fA-F]+$', f: '', s: '0xDEADBEEF', note: '' }
    ]],
    ['日期时间', [
      { n: '日期 YYYY-MM-DD', p: '^(?:\\d{4}-(?:0[1-9]|1[0-2])-(?:0[1-9]|[12]\\d|3[01]))$', f: '', s: '2026-02-28', note: '不判断大小月与闰年（02-30 这种要靠代码）。' },
      { n: '时间 HH:mm:ss（24 小时）', p: '^([01]\\d|2[0-3]):[0-5]\\d:[0-5]\\d$', f: '', s: '23:59:59', note: '不含小数秒，不含 24:00:00。' },
      { n: 'ISO 8601 时刻', p: '^\\d{4}-\\d{2}-\\d{2}[T ]\\d{2}:\\d{2}:\\d{2}(?:\\.\\d+)?(?:Z|[+-]\\d{2}:?\\d{2})?$', f: '', s: '2026-02-28T09:30:00+08:00', note: '宽松接受空格分隔与无冒号偏移。' },
      { n: '年月 YYYY-MM', p: '^\\d{4}-(0[1-9]|1[0-2])$', f: '', s: '2026-10', note: '' }
    ]],
    ['开发与命名', [
      { n: 'SemVer 版本号', p: '^\\d+\\.\\d+\\.\\d+(?:-[0-9A-Za-z.-]+)?(?:\\+[0-9A-Za-z.-]+)?$', f: '', s: '1.22.3-beta.1+build.7', note: '不实现 2.0 规范里的预发布优先级比较。' },
      { n: 'Git 分支名（宽松）', p: '^[A-Za-z0-9._\\/-]+$', f: '', s: 'feature/nex-3', note: 'Git 实际规则更严（不许 ..、不许结尾 .lock 等）。' },
      { n: 'UUID（v1-v5）', p: '^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$', f: 'i', s: '3f2504e0-4f89-11d3-9a0c-0305e82c3301', note: '不收 NIL/全零与非标 variant。' },
      { n: '小驼峰命名', p: '^[a-z][a-z0-9]*(?:[A-Z][a-z0-9]*)*$', f: '', s: 'maxRetryCount', note: '不判连续大写（HTTPServer 不命中）。' },
      { n: '下划线命名 snake_case', p: '^[a-z][a-z0-9]*(?:_[a-z0-9]+)*$', f: '', s: 'max_retry_count', note: '不收以数字开头的段。' },
      { n: '常量名 SCREAMING_SNAKE', p: '^[A-Z][A-Z0-9]*(?:_[A-Z0-9]+)*$', f: '', s: 'MAX_RETRY_COUNT', note: '' },
      { n: 'Base64（带可选填充）', p: '^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$', f: '', s: 'aGVsbG8=', note: '不判长度必须是 4 的倍数之外的字符集变体（Base64URL 要换 - _）。' },
      { n: '行号式 diff 头', p: '^@@ -\\d+(?:,\\d+)? \\+\\d+(?:,\\d+)? @@', f: 'm', s: '@@ -12,7 +12,9 @@', note: '' }
    ]],
    ['安全与口令', [
      { n: '口令强度（8 位四类字符）', p: '^(?=.*[a-z])(?=.*[A-Z])(?=.*\\d)(?=.*[^A-Za-z0-9]).{8,}$', f: '', s: 'Passw0rd!2026', note: '用了前瞻（lookahead），IE 不支持；这是格式检查，不等于口令强度评估。' },
      { n: '连续 3 位相同或递增（弱口令特征）', p: '(.)\\1{2,}|012|123|234|345|456|567|678|789|abc|bcd|cde|def', f: 'g', s: 'abc111', note: '命中即建议拒绝；模式表可自行扩充。' },
      { n: 'JWT（三段 base64url）', p: '^eyJ[\\w-]*\\.[\\w-]*\\.[\\w-]*$', f: '', s: 'eyJhbGciOiJIUzI1NiJ9.eyJhIjox.sig_x1', note: '只判形状，判真伪请用「JWT 验签」。' },
      { n: 'PEM 私钥头', p: '^-----BEGIN (?:RSA |EC |OPENSSH |)PRIVATE KEY-----$', f: 'm', s: '-----BEGIN OPENSSH PRIVATE KEY-----', note: '不解析 ASN.1 内容。' }
    ]],
    ['证件与编码', [
      { n: '身份证号 18 位（形状）', p: '^[1-9]\\d{5}(?:19|20)\\d{2}(?:0[1-9]|1[0-2])(?:0[1-9]|[12]\\d|3[01])\\d{3}[\\dXx]$', f: '', s: '110101199003072001', note: '只判形状与出生日期范围，不校验末位 ISO 7064 校验码，也不判行政区划是否存在。' },
      { n: '统一社会信用代码 18 位', p: '^[0-9A-HJ-NPQRTUWXY]{2}\\d{6}[0-9A-HJ-NPQRTUWXY]{10}$', f: '', s: '91350100M000100Y43', note: '去掉了易混的 I O S Z V；不校验最后一位校验码。' },
      { n: '中国车牌（普通 + 新能源）', p: '[京津沪渝冀豫云辽黑湘皖鲁新苏浙赣鄂桂甘晋蒙陕吉闽贵粤青藏川宁琼][A-HJ-NP-Z](?:[DF][A-HJ-NP-Z0-9]|[A-HJ-NP-Z0-9])[A-HJ-NP-Z0-9]{3}[A-HJ-NP-Z0-9挂学警港澳]', f: 'g', s: '京A12345 粤BD12345', note: '新能源第 3/6 位规则简化，判真需查号牌库。' },
      { n: '邮政编码（6 位）', p: '^[1-9]\\d{5}$', f: '', s: '518000', note: '不校验是否真实存在。' },
      { n: '银行卡号（13-19 位形状）', p: '^\\d{13,19}$', f: '', s: '6222021234567890123', note: '形状检查，卡号真伪要跑 Luhn（见「银行卡 Luhn 校验」）。' }
    ]]
  ];

  function reRun(entry, custom) {
    var flags = entry.f.indexOf('g') >= 0 ? entry.f : entry.f + 'g';
    var hits = [], re = new RegExp(entry.p, flags);
    var subject = custom != null && custom !== '' ? custom : entry.s;
    var m, last = -1, guard = 0;
    while ((m = re.exec(subject)) !== null) {
      if (m.index === last) { re.lastIndex++; continue }
      last = m.index;
      hits.push(m[0] === '' ? '(空匹配)' : m[0]);
      if (hits.length >= 12) break;
      if (++guard > 5000) throw new Error('匹配次数过多，已中止（正则可能有回溯爆炸风险）');
    }
    var whole = false;
    try { whole = new RegExp(entry.p, entry.f.replace(/g/g, '')).test(subject) } catch (e) { whole = false }
    return { subject: subject, hits: hits, whole: whole, anchored: /^\^[\s\S]*\$/.test(entry.p) };
  }

  H.def('正则模板速查', '开发工具', '按场景分组的常用正则，每条现场跑测试串给命中', '⌕', {
    title: '正则模板速查（内置模板集，本地执行）',
    sample: '订单号 2026-10-18，手机 13812345678，邮箱 dev@nextools.dev，IP 10.0.0.8',
    mount: function (el) {
      el.innerHTML = '<textarea class="tool-in" rows="5" placeholder="可选：粘贴你自己的文本，用下面每条模板去跑一遍（留空则用每条自带测试串）" aria-label="正则测试文本"></textarea>'
        + '<div class="tool-bar"><label class="tool-lbl">分组 <select class="tool-sel">'
        + RE_GROUPS.map(function (g) { return '<option value="' + g[0] + '">' + g[0] + '</option>' }).join('')
        + '<option value="__all">全部（' + RE_GROUPS.reduce(function (n, g) { return n + g[1].length }, 0) + ' 条）</option></select></label>'
        + '<label class="tool-lbl">整串校验 <input class="tool-num" type="text" placeholder="可选：单独校验一个值" style="width:220px"></label></div>'
        + '<div class="tool-bar"><button class="primary tool-run">查模板</button><button class="tool-copy">复制结果</button></div><pre class="tool-out"></pre>';
      H.bind(el, function () {
        var custom = txt(el), pick = sel(el, 0).value, single = num(el, 0).value;
        if (custom.length > 4000) throw new Error('自定义文本超过 4000 字符，请截短（避免正则回溯耗时过久）');
        var groups = pick === '__all' ? RE_GROUPS : RE_GROUPS.filter(function (g) { return g[0] === pick });
        if (!groups.length) throw new Error('分组不存在：' + pick);
        var out = [], total = 0;
        if (single.trim()) out.push('整串校验目标：' + single.trim(), '');
        groups.forEach(function (g) {
          out.push('【' + g[0] + '】');
          g[1].forEach(function (e) {
            total++;
            var r = reRun(e, single.trim() || custom.trim() || null);
            out.push('  · ' + e.n);
            out.push('    正则  /' + e.p + '/' + e.f);
            out.push('    串    ' + r.subject.replace(/\n/g, '\\n').slice(0, 120));
            out.push('    命中  ' + (r.hits.length ? r.hits.length + ' 处：' + r.hits.map(function (x) { return '「' + x.replace(/\n/g, '\\n') + '」' }).join(' ') : (r.anchored ? '无（本条是整串校验型 ^…$，看下一条判定）' : '无')) + (r.whole ? '  ／整串匹配 ✓' : (r.anchored ? '  ／整串匹配 ✗' : '')));
            if (e.note) out.push('    说明  ' + e.note);
          });
          out.push('');
        });
        out.push('---');
        out.push('共 ' + total + ' 条模板。这是一套「常用近似模板」速查表，不是权威规范：正则的引擎是 JS（ECMAScript），'
          + 'PCRE/Java/.NET 里的写法（\\d 的 Unicode 行为、命名组、(?i) 内联标志）与此并不完全一致；'
          + '证件号、车牌、邮箱这类字段的真值需查官方规则或用代码校验。粘贴自己的文本可现场看命中效果。');
        H.set(el, out.join('\n'));
      });
      H.bindCopy(el);
    }
  });

  // ---------- ㉔ OpenAPI / Swagger 摘要：只读，不发请求，不校验 schema ----------
  var API_METHODS = ['get', 'put', 'post', 'patch', 'delete', 'head', 'options', 'trace'];
  var API_ITEM_KEYS = ['parameters', 'summary', 'description', 'servers', '$ref'];
  function kindOf(x) { return Array.isArray(x) ? '数组' : x === null ? 'null' : typeof x }
  function pad(s, n) { s = String(s); return s.length >= n ? s + ' ' : s + new Array(n - s.length + 1).join(' ') }

  function apiSummary(doc, verbose, kw) {
    if (!doc || typeof doc !== 'object' || Array.isArray(doc)) throw new Error('文档顶层必须是对象（YAML 映射或 JSON 对象），当前是' + kindOf(doc) + '：这种写法不是接口文档');
    var topKeys = Object.keys(doc);
    var ver = doc.openapi !== undefined ? 'OpenAPI ' + doc.openapi : (doc.swagger !== undefined ? 'Swagger ' + doc.swagger : null);
    if (!ver) throw new Error('不像 OpenAPI/Swagger 文档：顶层既没有 openapi（3.x）也没有 swagger（2.x）字段。当前顶层键：' + (topKeys.length ? topKeys.join('、') : '（空对象）'));
    var info = doc.info && typeof doc.info === 'object' && !Array.isArray(doc.info) ? doc.info : {};
    if (doc.info !== undefined && typeof doc.info !== 'object') throw new Error('info 必须是对象，当前是' + kindOf(doc.info));
    var paths = doc.paths;
    if (paths === undefined) throw new Error('缺少 paths：顶层只有 [' + topKeys.join('、') + ']。接口表 paths 必须存在，且是 { "/路径": { "get": {...} } } 形式的对象');
    if (paths === null || typeof paths !== 'object' || Array.isArray(paths)) throw new Error('paths 必须是对象（键为 / 开头的路径），当前是' + kindOf(paths));
    var pnames = Object.keys(paths);
    if (!pnames.length) throw new Error('paths 是空对象：一个接口都没有。请在 paths 里写至少一条，如 "/tools": { "get": { "summary": "列表", "responses": { "200": {} } } }');

    var warns = [], rows = [], methodCount = {}, refParams = 0, seenOp = {};
    pnames.forEach(function (p) {
      if (String(p).charAt(0) !== '/') warns.push('路径「' + p + '」不以 / 开头（规范要求以 / 起始），仍按原样列出');
      var item = paths[p];
      if (!item || typeof item !== 'object' || Array.isArray(item)) { warns.push('paths["' + p + '"] 不是对象（是' + kindOf(item) + '），整条跳过'); return }
      var common = [];
      if (item.parameters !== undefined) {
        if (Array.isArray(item.parameters)) common = item.parameters;
        else warns.push('paths["' + p + '"].parameters 不是数组（是' + kindOf(item.parameters) + '），路径级参数按 0 计');
      }
      var found = API_METHODS.filter(function (m) { return item[m] !== undefined });
      Object.keys(item).forEach(function (k) {
        if (API_METHODS.indexOf(k) < 0 && API_ITEM_KEYS.indexOf(k) < 0) warns.push('paths["' + p + '"] 里的「' + k + '」既不是标准 HTTP 方法也不是保留字段，已忽略（方法名要小写：get/post/…）');
      });
      if (!found.length) { warns.push('paths["' + p + '"] 下没有任何方法定义（get/put/post/patch/delete/head/options/trace），跳过'); return }
      found.forEach(function (m) {
        var op = item[m];
        if (!op || typeof op !== 'object' || Array.isArray(op)) { warns.push(m.toUpperCase() + ' ' + p + ' 的定义不是对象（是' + kindOf(op) + '），跳过'); return }
        methodCount[m] = (methodCount[m] || 0) + 1;
        var own = [];
        if (op.parameters !== undefined) {
          if (Array.isArray(op.parameters)) own = op.parameters;
          else warns.push(m.toUpperCase() + ' ' + p + ' 的 parameters 不是数组（是' + kindOf(op.parameters) + '），按 0 计');
        }
        var all = own.concat(common);
        var names = all.map(function (x) {
          if (x && typeof x === 'object' && !Array.isArray(x) && typeof x.$ref === 'string') { refParams++; return 'ref:' + x.$ref.split('/').pop() }
          if (!x || typeof x !== 'object' || Array.isArray(x)) return '(无法识别的参数项)';
          return (x.name || '(无名)') + (x.in ? '(' + x.in + (x.required ? ',必填' : '') + ')' : '');
        });
        var resp = null;
        if (op.responses === undefined) warns.push(m.toUpperCase() + ' ' + p + ' 缺 responses（规范要求每个操作都声明）');
        else if (!op.responses || typeof op.responses !== 'object' || Array.isArray(op.responses)) { warns.push(m.toUpperCase() + ' ' + p + ' 的 responses 不是对象（是' + kindOf(op.responses) + '）'); resp = []; }
        else resp = Object.keys(op.responses);
        if (op.operationId) {
          if (seenOp[op.operationId]) warns.push('operationId 重复：「' + op.operationId + '」（生成客户端时会冲突）');
          else seenOp[op.operationId] = 1;
        }
        var body = '';
        if (op.requestBody !== undefined) {
          var rb = op.requestBody;
          body = 'body' + (rb && typeof rb === 'object' && rb.required ? '(必填)' : '');
          if (rb && rb.content && typeof rb.content === 'object') body += '[' + Object.keys(rb.content).join(',') + ']';
        } else if (op.consumes && Array.isArray(op.consumes)) body = 'body[' + op.consumes.join(',') + ']';
        rows.push({
          m: m.toUpperCase(), p: String(p), sum: op.summary || (typeof op.description === 'string' ? op.description.split('\n')[0].slice(0, 46) : ''),
          own: own.length, common: common.length, total: all.length, names: names, resp: resp, body: body,
          sec: op.security !== undefined ? (Array.isArray(op.security) && op.security.length ? '有' : '显式无') : (doc.security !== undefined ? '继承全局' : ''),
          dep: op.deprecated ? ' [deprecated]' : '', id: op.operationId || ''
        });
      });
    });

    var kwv = String(kw || '').trim().toLowerCase();
    var shown = kwv ? rows.filter(function (r) { return (r.p + ' ' + r.sum + ' ' + r.m + ' ' + r.id).toLowerCase().indexOf(kwv) >= 0 }) : rows;
    var lines = [ver + (info.title ? ' · ' + info.title : '') + (info.version ? ' v' + info.version : '')];
    if (Array.isArray(doc.servers) && doc.servers.length) {
      lines.push('servers : ' + doc.servers.map(function (s) { return s && typeof s === 'object' && s.url ? s.url : String(s) }).join(' , '));
    }
    lines.push('paths   : ' + pnames.length + ' 条 ｜ 操作 ' + rows.length + ' 个 ｜ ' + API_METHODS.filter(function (m) { return methodCount[m] }).map(function (m) { return m.toUpperCase() + ' ' + methodCount[m] }).join('  ') + (refParams ? ' ｜ 引用型参数 ' + refParams + ' 个（只计数，未展开 $ref）' : ''));
    if (doc.components && typeof doc.components === 'object' && doc.components.schemas && typeof doc.components.schemas === 'object') {
      lines.push('components.schemas : ' + Object.keys(doc.components.schemas).length + ' 个（摘要不展开，$ref 只按引用名计数）');
    }
    if (Array.isArray(doc.tags) && doc.tags.length) lines.push('tags    : ' + doc.tags.map(function (t) { return t && t.name ? t.name : String(t) }).join(', '));
    if (kwv) lines.push('筛选    : 关键字「' + kwv + '」命中 ' + shown.length + ' / ' + rows.length + ' 个操作');
    lines.push('');
    lines.push(pad('METHOD', 8) + pad('路径', 44) + pad('参数', 10) + pad('响应码', 20) + '说明');
    lines.push(new Array(110).join('-'));
    if (!shown.length) lines.push('(没有符合筛选条件的操作)');
    shown.forEach(function (r) {
      lines.push(pad(r.m, 8) + pad(r.p.length > 42 ? r.p.slice(0, 41) + '…' : r.p, 44)
        + pad(r.total + (r.common ? ' (路径级 ' + r.common + ')' : ''), 10)
        + pad(r.resp === null ? '(缺)' : (r.resp.length ? r.resp.join(',') : '(空)'), 20)
        + r.sum + r.dep + (r.body ? '  · ' + r.body : '') + (r.sec ? '  · 鉴权:' + r.sec : '') + (r.id ? '  · id:' + r.id : ''));
      if (verbose) {
        if (r.names.length) lines.push('        参数: ' + r.names.join(', '));
        if (r.resp === null) lines.push('        注意: 未声明 responses');
      }
    });
    if (warns.length) {
      lines.push('');
      lines.push('— 文档里的问题（' + warns.length + ' 条，只列出，不修）：');
      warns.slice(0, 40).forEach(function (w) { lines.push('  · ' + w) });
      if (warns.length > 40) lines.push('  …还有 ' + (warns.length - 40) + ' 条未显示');
    }
    return lines.join('\n');
  }

  var OPENAPI_NOTE = '\n— 这是只读摘要：统计 method / path / summary / 参数数量 / 响应码，不做 schema 校验（不验证类型、必填、枚举、$ref 是否存在、示例是否合规），'
    + '也不检查接口能否调通；要用它当验收依据，请另跑 swagger-cli validate 或 OpenAPI 校验器。'
    + '解析走本地已打包的 vendor/yaml.js（js-yaml 风格），JSON 同样是 YAML 的合法子集所以一并处理；'
    + '注意 YAML 里 yes/no/on/off 会被读成字符串而不是布尔、Tab 缩进会直接报错。内容全程留在本机，不发任何请求。';

  H.def('OpenAPI 摘要', '开发工具', 'YAML/JSON 接口文档本地出清单，含问题项提示', '⛁', {
    title: 'OpenAPI / Swagger 摘要（本地解析，不校验 schema）',
    sample: 'openapi: 3.0.1\ninfo:\n  title: NexTools API\n  version: 1.4.0\nservers:\n  - url: https://api.nextools.dev/v1\ntags:\n  - name: tools\npaths:\n  /tools:\n    get:\n      summary: 列出全部工具\n      operationId: listTools\n      tags: [tools]\n      parameters:\n        - name: category\n          in: query\n          schema: { type: string }\n        - name: page\n          in: query\n      responses:\n        "200":\n          description: OK\n        "4XX":\n          description: 客户端错误\n    post:\n      summary: 新建工具\n      requestBody:\n        required: true\n        content:\n          application/json:\n            schema: { $ref: \'#/components/schemas/Tool\' }\n      responses:\n        "201":\n          description: created\n  /tools/{id}:\n    parameters:\n      - name: id\n        in: path\n        required: true\n    delete:\n      summary: 删除工具\n      responses: {}\n',
    mount: function (el) {
      el.innerHTML = '<textarea class="tool-in" rows="14" placeholder="粘贴 OpenAPI（3.x 的 openapi 字段）或 Swagger（2.x 的 swagger 字段）的 YAML / JSON" aria-label="OpenAPI 输入"></textarea>'
        + '<div class="tool-bar"><label class="tool-lbl">详细度 <select class="tool-sel"><option value="n">精简清单</option><option value="v">含参数名明细</option></select></label>'
        + '<label class="tool-lbl">路径/说明筛选 <input class="tool-num" type="text" placeholder="可选，如 tools" style="width:200px"></label></div>'
        + '<div class="tool-bar"><button class="primary tool-run">解析</button><button class="tool-copy">复制结果</button></div><pre class="tool-out"></pre>';
      H.bind(el, function () {
        var v = txt(el);
        if (!v.trim()) throw new Error('先粘贴 OpenAPI / Swagger 文档');
        return H.need('vendor/yaml.js', 'YAML').then(function (YAML) {
          var doc;
          try { doc = YAML.load(v) } catch (e) {
            var m = String((e && e.message) || e).match(/line (\d+)/i);
            throw new Error('YAML/JSON 解析失败' + (m ? '（第 ' + m[1] + ' 行附近）' : '') + '：' + String((e && e.message) || e).split('\n')[0] + '。注意 YAML 不能用 Tab 缩进');
          }
          var out = apiSummary(doc, sel(el, 0).value === 'v', num(el, 0).value);
          H.set(el, out + '\n' + OPENAPI_NOTE);
        });
      });
      H.bindCopy(el);
    }
  });
})();


