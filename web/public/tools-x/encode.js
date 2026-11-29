/* NexTools 门户 · 分组「编码 / 加密 / 安全」（TOOLS.md ②）
 * 全部本地计算：原生 WebCrypto + 已核查授权的本地包（js-md5 MIT、sm-crypto MIT、zxcvbn MIT）。
 * ua-parser-js 因 v1 起为 AGPL-3.0 已剔除，UA 解析改走内置正则表。 */
(function () {
  var H = window.__nexH;
  if (!H) return;
  var B58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';

  function b58enc(u8) {
    var n = 0n;
    for (var i = 0; i < u8.length; i++) n = n * 256n + BigInt(u8[i]);
    var s = '';
    while (n > 0n) { s = B58[Number(n % 58n)] + s; n /= 58n }
    for (var z = 0; z < u8.length && u8[z] === 0; z++) s = '1' + s;
    return s;
  }
  function b58dec(t) {
    var n = 0n;
    for (var i = 0; i < t.length; i++) {
      var d = B58.indexOf(t[i]);
      if (d < 0) throw new Error('非法 Base58 字符：' + t[i] + '（0OIl 不在字母表内）');
      n = n * 58n + BigInt(d);
    }
    var arr = [];
    while (n > 0n) { arr.unshift(Number(n % 256n)); n /= 256n }
    var z = 0; while (z < t.length && t[z] === '1') z++;
    for (var k = 0; k < z; k++) arr.unshift(0);
    return new Uint8Array(arr);
  }
  function fmtBytes(u8) {
    return ['文本      : ' + H.text(u8),
      '十六进制  : ' + H.hx(u8),
      '二进制    : ' + Array.prototype.map.call(u8, function (b) { return b.toString(2).padStart(8, '0') }).join(' '),
      '十进制    : ' + Array.prototype.join.call(u8, ' '),
      'Base64    : ' + H.b64(u8)].join('\n');
  }

  H.def('Base58 编解码', '开发工具', '比特币字母表 Base58，剔除易混字符', '▥', {
    sample: '你好 Base58',
    mount: function (el) {
      el.innerHTML = '<textarea class="tool-in" rows="6" placeholder="输入文本（编码）或 Base58 串（解码）" aria-label="Base58 输入"></textarea>'
        + '<div class="tool-bar"><label class="tool-lbl">方向 <select class="tool-sel"><option value="enc">编码</option><option value="dec">解码</option></select></label>'
        + '<button class="primary tool-run">执行</button><button class="tool-copy">复制结果</button></div><pre class="tool-out"></pre>';
      H.bind(el, function () {
        var v = el.querySelector('.tool-in').value;
        H.set(el, el.querySelector('.tool-sel').value === 'enc' ? b58enc(H.bytes(v)) : H.text(b58dec(v)));
      });
      H.bindCopy(el);
    }
  });

  H.def('二进制 ASCII 互转', '开发工具', '文本与二进制、十六进制、Base64、字节互转', '01', {
    sample: 'Aa 中',
    mount: function (el) {
      el.innerHTML = '<textarea class="tool-in" rows="6" placeholder="文本，或 01000001 这类二进制串（选反向）" aria-label="进制输入"></textarea>'
        + '<div class="tool-bar"><label class="tool-lbl">方向 <select class="tool-sel"><option value="to">文本 → 各进制</option><option value="back">二进制 → 文本</option></select></label>'
        + '<button class="primary tool-run">转换</button><button class="tool-copy">复制结果</button></div><pre class="tool-out"></pre>';
      H.bind(el, function () {
        var v = el.querySelector('.tool-in').value;
        if (el.querySelector('.tool-sel').value === 'to') { H.set(el, fmtBytes(H.bytes(v))); return }
        var bins = v.match(/[01]+/g);
        if (!bins || !bins.length) throw new Error('没找到 0/1 组成的字节');
        var bad = bins.filter(function (b) { return b.length > 8 });
        if (bad.length) throw new Error('单字节超过 8 位：' + bad[0].slice(0, 12) + '…');
        H.set(el, fmtBytes(new Uint8Array(bins.map(function (b) { return parseInt(b.padStart(8, '0'), 2) }))));
      });
      H.bindCopy(el);
    }
  });

  H.def('MD5 哈希', '开发工具', 'MD5 摘要与 HMAC-MD5，仅校验用途勿存密码', '⊙', {
    sample: 'NexTools',
    mount: function (el) {
      el.innerHTML = '<textarea class="tool-in" rows="5" placeholder="输入待摘要文本" aria-label="MD5 输入"></textarea>'
        + '<div class="tool-bar"><label class="tool-lbl">HMAC 密钥（留空为普通 MD5） <input class="tool-num" placeholder="可选" style="width:220px"></label>'
        + '<button class="primary tool-run">计算</button><button class="tool-copy">复制结果</button></div><pre class="tool-out"></pre>';
      H.bind(el, function () {
        return H.need('vendor/md5.js', 'MD5').then(function (MD5) {
          var v = el.querySelector('.tool-in').value, key = el.querySelector('.tool-num').value.trim();
          H.set(el, [
            'MD5 (hex)    : ' + (key ? MD5.hmac(key, v) : MD5(v)),
            'MD5 (Base64) : ' + (key ? MD5(key).update(v).base64() : MD5.create().update(v).base64()),
            '',
            'MD5 已不适合安全场景：碰撞可在普通电脑秒级构造。存密码请用 bcrypt/Argon2，签名请用 SHA-256 以上。'
          ].join('\n'));
        });
      });
      H.bindCopy(el);
    }
  });

  H.def('SHA 哈希族', '开发工具', 'SHA-1/256/384/512 本地摘要，走浏览器 WebCrypto', '⛨', {
    sample: 'NexTools 在线工具箱',
    mount: function (el) {
      el.innerHTML = '<textarea class="tool-in" rows="6" placeholder="输入待摘要文本" aria-label="SHA 输入"></textarea>'
        + '<div class="tool-bar"><label class="tool-lbl">算法 <select class="tool-sel"><option>SHA-1</option><option selected>SHA-256</option><option>SHA-384</option><option>SHA-512</option></select></label>'
        + '<button class="primary tool-run">计算</button><button class="tool-copy">复制结果</button></div><pre class="tool-out"></pre>';
      H.bind(el, function () {
        var name = el.querySelector('.tool-sel').value, data = H.bytes(el.querySelector('.tool-in').value);
        return H.subtle().digest(name, data).then(function (buf) {
          var u8 = new Uint8Array(buf);
          H.set(el, name + '\n\nhex     : ' + H.hx(u8) + '\nbase64  : ' + H.b64(u8) + '\n长度    : ' + u8.length * 8 + ' bit');
        });
      });
      H.bindCopy(el);
    }
  });

  function derive(pw, salt) {
    return H.subtle().importKey('raw', H.bytes(pw), 'PBKDF2', false, ['deriveKey']).then(function (km) {
      return H.subtle().deriveKey({ name: 'PBKDF2', salt: salt, iterations: 150000, hash: 'SHA-256' }, km, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
    });
  }
  H.def('AES-GCM 加解密', '开发工具', 'AES-256-GCM + PBKDF2 派生密钥，密钥不离开浏览器', '⚿', {
    sample: '要加密的机密内容',
    samples: ['要加密的机密内容：2026-10-17 结汇 1,280.50 元', 'NexTools-演示口令-请换成你自己的'],
    mount: function (el) {
      el.innerHTML = '<textarea class="tool-in" rows="6" placeholder="加密：填明文；解密：填本工具生成的密文" aria-label="AES 输入"></textarea>'
        + '<div class="tool-bar"><label class="tool-lbl">口令 <input class="tool-num" type="password" placeholder="自定义口令" style="width:200px"></label>'
        + '<label class="tool-lbl">方向 <select class="tool-sel"><option value="enc">加密</option><option value="dec">解密</option></select></label>'
        + '<button class="primary tool-run">执行</button><button class="tool-copy">复制结果</button></div><pre class="tool-out"></pre>';
      H.bind(el, function () {
        var v = el.querySelector('.tool-in').value, pw = el.querySelector('.tool-num').value;
        if (!pw) throw new Error('请先填口令');
        if (el.querySelector('.tool-sel').value === 'enc') {
          var salt = H.randBytes(16), iv = H.randBytes(12);
          return derive(pw, salt).then(function (key) {
            return H.subtle().encrypt({ name: 'AES-GCM', iv: iv }, key, H.bytes(v));
          }).then(function (cbuf) {
            var c = new Uint8Array(cbuf), pack = new Uint8Array(28 + c.length);
            pack.set(salt, 0); pack.set(iv, 16); pack.set(c, 28);
            H.set(el, H.b64(pack));
          });
        }
        var raw;
        try { raw = H.unb64(v) } catch (e) { throw new Error('密文不是合法 Base64') }
        if (raw.length < 44) throw new Error('密文过短，至少 28 字节头 + 16 字节 GCM 标签');
        var key2;
        return derive(pw, raw.subarray(0, 16)).then(function (k) {
          key2 = k;
          return H.subtle().decrypt({ name: 'AES-GCM', iv: raw.subarray(16, 28) }, key2, raw.subarray(28));
        }).then(function (pt) { H.set(el, H.text(new Uint8Array(pt))) }, function () { throw new Error('解密失败：口令错误或密文被改过') });
      });
      H.bindCopy(el);
    }
  });

  H.def('国密 SM2 SM3 SM4', '开发工具', 'SM2 加签验签、SM3 摘要、SM4 对称加解密', '◈', {
    sample: '国密测试内容',
    mount: function (el) {
      el.innerHTML = '<textarea class="tool-in" rows="5" placeholder="输入原文；解密/验签时按下方提示粘贴对应内容" aria-label="国密输入"></textarea>'
        + '<div class="tool-bar"><label class="tool-lbl">算法 <select class="tool-sel"><option value="sm3">SM3 摘要</option><option value="sm4e">SM4 加密</option><option value="sm4d">SM4 解密</option><option value="sm2g">SM2 生成密钥对并加密</option><option value="sm2d">SM2 解密</option><option value="sign">SM2 签名</option><option value="verify">SM2 验签</option></select></label>'
        + '<label class="tool-lbl">密钥 <input class="tool-num" placeholder="SM4=32位hex / SM2 私钥=64位hex / 公钥=128位hex" style="width:300px"></label>'
        + '<label class="tool-lbl">签名（仅验签） <input class="tool-num" placeholder="粘贴签名结果" style="width:200px"></label></div>'
        + '<div class="tool-bar"><button class="primary tool-run">执行</button><button class="tool-copy">复制结果</button></div><pre class="tool-out"></pre>';
      H.bind(el, function () {
        return H.need('vendor/sm.js', 'SM').then(function (SM) {
          var mode = el.querySelector('.tool-sel').value, v = el.querySelector('.tool-in').value;
          var fields = el.querySelectorAll('.tool-num');
          var key = fields[0].value.trim(), sig = fields[1].value.trim();
          if (mode === 'sm3') { H.set(el, 'SM3: ' + SM.sm3(v)); return }
          if (mode === 'sm4e' || mode === 'sm4d') {
            if (!/^[0-9a-fA-F]{32}$/.test(key)) throw new Error('SM4 需要 32 位十六进制密钥（16 字节）');
            H.set(el, mode === 'sm4e' ? SM.sm4.encrypt(v, key.toLowerCase()) : SM.sm4.decrypt(v.trim(), key.toLowerCase()));
            return;
          }
          if (mode === 'sm2g') {
            var kp = SM.sm2.generateKeyPairHex();
            H.set(el, ['私钥            : ' + kp.privateKey, '公钥            : ' + kp.publicKey,
              '密文(C1C3C2)    : ' + SM.sm2.doEncrypt(v, kp.publicKey, 1), '',
              '把私钥粘到「SM2 解密」即可还原；公钥可公开用于加密与验签。'].join('\n'));
            return;
          }
          if (mode === 'sm2d') {
            if (!/^[0-9a-f]{64}$/i.test(key)) throw new Error('请在密钥框粘贴 64 位十六进制私钥');
            H.set(el, SM.sm2.doDecrypt(v.trim(), key, 1)); return;
          }
          if (mode === 'sign') {
            if (!/^[0-9a-f]{64}$/i.test(key)) throw new Error('签名需要 64 位十六进制私钥');
            H.set(el, SM.sm2.doSignature(v, key, { hash: true })); return;
          }
          if (!/^(04)?[0-9a-f]{128}$/i.test(key)) throw new Error('验签需要 128/130 位十六进制公钥');
          if (!sig) throw new Error('请把签名粘贴到「签名」输入框');
          H.set(el, '验签结果：' + (SM.sm2.doVerifySignature(v, sig, key, { hash: true }) ? '通过' : '不通过（原文或签名被改动，或公钥不配对）'));
        });
      });
      H.bindCopy(el);
    }
  });

  H.def('编码探测', '开发工具', '判断字符串是哪种编码或格式，并给出解码预览', '⚕', {
    sample: '5p6X5aSn5a62IG5vZGVqzbk',
    mount: function (el) {
      el.innerHTML = '<textarea class="tool-in" rows="7" placeholder="粘贴可疑字符串" aria-label="探测输入"></textarea>'
        + '<div class="tool-bar"><button class="primary tool-run">探测</button><button class="tool-copy">复制结果</button></div><pre class="tool-out"></pre>';
      H.bind(el, function () {
        var s = el.querySelector('.tool-in').value.trim(), hits = [];
        if (!s) throw new Error('先粘贴内容');
        if (/^eyJ[\w-]*\.[\w-]*\.[\w-]*$/.test(s)) {
          var p = s.split('.');
          try {
            hits.push('JWT（未验签，载荷仅展示）');
            hits.push('  头部 ' + H.text(H.unb64(p[0].replace(/-/g, '+').replace(/_/g, '/'))));
            hits.push('  载荷 ' + H.text(H.unb64(p[1].replace(/-/g, '+').replace(/_/g, '/'))));
          } catch (e) { hits.push('JWT：三段式但段内非合法 Base64URL') }
        }
        try {
          var j = JSON.parse(s);
          hits.push('JSON：可解析，顶层为 ' + (Array.isArray(j) ? '数组（' + j.length + ' 项）' : typeof j === 'object' ? '对象' : typeof j));
        } catch (e) { }
        if (/(%[0-9a-f]{2}){2,}/i.test(s)) { try { hits.push('URL 编码：' + decodeURIComponent(s).slice(0, 200)) } catch (e) { hits.push('URL 编码：疑似但存在无法解码的字节') } }
        if (/^[0-9a-fA-F\s]+$/.test(s) && s.replace(/[^0-9a-fA-F]/g, '').length % 2 === 0 && s.replace(/\s/g, '').length > 3) {
          hits.push('十六进制：' + H.text(H.unhx(s)).slice(0, 200));
        }
        var bins = s.match(/[01]+/g);
        if (/^[01\s]+$/.test(s) && bins && bins.length > 1) {
          hits.push('二进制：' + H.text(new Uint8Array(bins.map(function (b) { return parseInt(b, 2) }))).slice(0, 200));
        }
        if (/^[A-Za-z0-9+/]+={0,2}$/.test(s) && s.length % 4 === 0 && s.length > 3) {
          try {
            var d = H.unb64(s), t2 = H.text(d);
            hits.push('Base64：' + t2.slice(0, 200) + (d.length * 4 / 3 > s.length ? '' : '  (无填充)'));
          } catch (e) { }
        }
        if (/[<>][a-zA-Z][^<>]*>/.test(s)) hits.push('HTML/XML：含标签，预览 ' + s.replace(/<[^>]*>/g, '').slice(0, 120));
        var utf8ok = true;
        try { new TextDecoder('utf-8', { fatal: true }).decode(H.bytes(s)) } catch (e) { utf8ok = false }
        hits.push(utf8ok ? 'UTF-8：输入本身可编码为合法 UTF-8' : 'UTF-8：含无法编码的码位（可能有代理项残片）');
        hits.push(/[一-龥]/.test(s) ? '含中日韩汉字' : '不含 CJK 汉字');
        if (!hits.length) hits.push('未识别出常见编码，按纯文本处理。');
        H.set(el, '共 ' + s.length + ' 字符 / ' + H.bytes(s).length + ' 字节（UTF-8）\n\n' + hits.join('\n'));
      });
      H.bindCopy(el);
    }
  });

  H.def('数据脱敏掩码', '开发工具', '手机号、身份证、银行卡、邮箱、姓名、IP 一键掩码', '▦', {
    sample: '联系人 张三，手机 13812345678，身份证 110101199003072001，卡号 6222021234567890123，邮箱 hi@nextools.dev，IP 192.168.10.20',
    mount: function (el) {
      el.innerHTML = '<textarea class="tool-in" rows="7" placeholder="粘贴含敏感信息的文本" aria-label="脱敏输入"></textarea>'
        + '<div class="tool-bar"><label class="tool-lbl">强度 <select class="tool-sel"><option value="std">标准（保留可辨识前缀）</option><option value="max">最严（尽量全遮）</option></select></label>'
        + '<button class="primary tool-run">脱敏</button><button class="tool-copy">复制结果</button></div><pre class="tool-out"></pre>';
      H.bind(el, function () {
        var max = el.querySelector('.tool-sel').value === 'max', s = el.querySelector('.tool-in').value, n = 0;
        function bump(x) { n++; return x }
        var out = s
          .replace(/1[3-9]\d{9}/g, function (m) { return bump(max ? '1**********' : m.slice(0, 3) + '****' + m.slice(7)) })
          .replace(/\d{17}[\dXx]/g, function (m) { return bump(max ? '1**************' + m.slice(17) : m.slice(0, 6) + '********' + m.slice(14)) })
          .replace(/\d{15,19}/g, function (m) { return bump(max ? '****' + m.slice(-4) : m.slice(0, 6) + ' **** **** ' + m.slice(-4)) })
          .replace(/([\w.-]+?)@([\w.-]+\.\w+)/g, function (a, b, c) { return bump((b[0] || '*') + new Array(Math.max(1, b.length - 1)).join('*') + '@' + c) })
          .replace(/(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})/g, function (a, b, c, d, e) { return bump(Number(e) <= 255 && Number(b) <= 255 ? b + '.*.*.' + e : a) })
          .replace(/([一-龥])([一-龥]{1,2})/g, function (a, b, c) { if (c.length < 2) return a; n++; return b + new Array(c.length + 1).join('*') });
        H.set(el, out + '\n\n---\n命中并处理 ' + n + ' 处。掩码规则按常见格式匹配，不保证识别全部变体；导出前请人工复核。');
      });
      H.bindCopy(el);
    }
  });

  H.def('URL 百分号转义', '开发工具', 'URL 组件、整串与 JS 字符串的转义与还原', '⌘', {
    sample: 'https://ex.com/search?q=中文 & 符号&tag=a/b',
    mount: function (el) {
      el.innerHTML = '<textarea class="tool-in" rows="7" placeholder="输入待处理文本" aria-label="转义输入"></textarea>'
        + '<div class="tool-bar"><label class="tool-lbl">模式 <select class="tool-sel"><option value="url">URL 组件</option><option value="urlf">URL 整串</option><option value="js">JS 字符串转义</option></select></label>'
        + '<label class="tool-lbl">方向 <select class="tool-sel"><option value="e">编码</option><option value="d">解码</option></select></label>'
        + '<button class="primary tool-run">执行</button><button class="tool-copy">复制结果</button></div><pre class="tool-out"></pre>';
      H.bind(el, function () {
        var sel = el.querySelectorAll('.tool-sel'), mode = sel[0].value, dec = sel[1].value === 'd', v = el.querySelector('.tool-in').value;
        if (mode === 'urlf') {
          if (dec) { H.set(el, v.replace(/(%[0-9a-f]{2})+/gi, function (m) { return decodeURIComponent(m) })) }
          else { H.set(el, v.replace(/[^\w\-.!~*'()/:?#[\]@ $&+,;=]/g, function (c) { return encodeURIComponent(c) })) }
          return;
        }
        if (mode === 'js') { H.set(el, dec ? (function () { try { return JSON.parse(v) } catch (e) { throw new Error('不是合法的 JSON 字符串字面量') } })() : JSON.stringify(v)); return }
        H.set(el, dec ? decodeURIComponent(v) : encodeURIComponent(v));
      });
      H.bindCopy(el);
    }
  });

  H.def('密码强度评估', '开发工具', 'zxcvbn 离线评分，给出破解耗时与改进建议', '⚿', {
    sample: 'Passw0rd!2026',
    mount: function (el) {
      el.innerHTML = '<input class="tool-in" type="text" placeholder="输入待评估口令（只在本地计算，不上传）" aria-label="口令输入">'
        + '<div class="tool-bar"><button class="primary tool-run">评估</button><button class="tool-copy">复制结果</button></div><pre class="tool-out"></pre>';
      H.bind(el, function () {
        return H.need('vendor/zxcvbn.js', 'zxcvbn').then(function (zx) {
          var r = zx(el.querySelector('.tool-in').value), bar = ['很弱 ▁▁▁▁▁', '弱   ▂▂▂▁▁', '一般 ▃▃▃▃▁', '强   ▅▅▅▅▃', '很强 ▇▇▇▇▇'][r.score];
          var lines = ['评分    : ' + r.score + ' / 4  ' + bar,
            '暴力猜测: ' + r.guesses + ' 次',
            '离线慢速哈希: ' + r.crack_times_display.offline_slow_hashing_1e4_per_second,
            '在线限速猜测: ' + r.crack_times_display.online_no_throttling_10_per_second,
            '耗时反馈: ' + (r.feedback && r.feedback.warning || '无明显问题')];
          if (r.feedback && r.feedback.suggestions && r.feedback.suggestions.length) lines.push('建议    : ' + r.feedback.suggestions.join('；'));
          lines.push('', '词频字典较大（首次评估约 800 KB），加载后常驻内存。');
          H.set(el, lines.join('\n'));
        });
      });
      H.bindCopy(el);
    }
  });
})();
