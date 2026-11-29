/* NexTools 门户 · 分组「站长网络信息（IP 归属 / WHOIS-RDAP）」（TOOLS.md ⑦「IP/归属」「WHOIS / DNS」）
 * 这两个口都会让**服务器**去访问外部 API，所以受后端开关 NEXADMIN_PORTAL_NET_PROBE 约束；
 * 关着的时候不发探测请求，只把开关怎么开说清楚（省限流配额，也避免误以为工具坏了）。
 * 隐私提醒写在结果里：你查的域名/IP 会经本站后端转发给上游，别拿它查别人的隐私地址。 */
(function () {
  var H = window.__nexH;
  var BASE = '/api/v1/portal/net';
  var LIMIT = '每 IP 每分钟 12 次（后端 portal:net2 限流域）';

  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c] }) }
  function has(v) { return v != null && String(v).trim() !== '' && String(v).trim() !== 'null' }
  function g(o, k) { return o && o[k] != null ? o[k] : '' }
  function L(label, val) { return '  ' + label + ': ' + val }
  function sec(t) { return '【' + t + '】' }

  // 后端把上游原文塞在 body/json 字段里（字符串），前端再解一次；解不开就原样给出来。
  function parseMaybe(s) {
    if (typeof s === 'object' && s != null) return { ok: true, v: s };
    var t = String(s == null ? '' : s).trim();
    if (!t) return { ok: false, v: null };
    try { return { ok: true, v: JSON.parse(t) } } catch (e) { return { ok: false, v: t } }
  }

  function gateLine(note) {
    return [
      sec('开关与配额'),
      L('状态', note),
      L('启用方式', '在服务端设置环境变量 NEXADMIN_PORTAL_NET_PROBE=true（或 1/on）后重启服务'),
      L('限额', LIMIT),
      '  · 为什么默认关：这是匿名可访问的接口，开着就等于给所有人一个由本服务器代发的查询口。',
    ].join('\n');
  }

  // 统一的失败口径：后端中文 message + 按状态码补「下一步」，绝不漏英文原文。
  function failText(status, msg, path) {
    var out = ['✗ 查询没成功：' + (has(msg) ? String(msg) : 'HTTP ' + status)];
    var next = {
      400: '下一步：检查输入（IP 要标准 IPv4/IPv6 写法，域名要带点的完整主机名）。',
      401: '下一步：本站这个接口不需要登录，出现 401 说明路由被别中间件拦了，请查网关配置。',
      403: '下一步：可能被 WAF/CDN 拦了查询参数（域名/IP 字符串命中规则），换个写法或看网关日志。',
      404: '下一步：本站后端还没有 ' + path + ' 这个路由（portalnet 模块未启用或版本过旧）。',
      429: '下一步：' + LIMIT + '，等一分钟再试。',
      500: '下一步：服务端异常，看后端日志里同时间点的 error 行。',
      502: '下一步：上游（IP 库 / RDAP 服务）不可用或超时，稍后重试；也可以直接去上游站点查。',
      503: '下一步：服务正在初始化或依赖不可用，稍后重试。',
      504: '下一步：上游响应超时，稍后重试；域名查询可改用「DNS 记录查询」先拿地址。',
    }[status];
    if (next) out.push('  ' + next);
    return out.join('\n');
  }

  async function ask(path, params) {
    var qs = Object.keys(params).filter(function (k) { return String(params[k]).trim() !== '' })
      .map(function (k) { return encodeURIComponent(k) + '=' + encodeURIComponent(String(params[k]).trim()) }).join('&');
    var url = BASE + path + (qs ? '?' + qs : '');
    var res;
    try { res = await fetch(url, { method: 'GET', cache: 'no-store' }); }
    catch (e) {
      return { kind: 'transport', text: '✗ 连不上本站后端（' + (H.errText ? H.errText(e) : String(e && e.message || e)) + '）\n  下一步：确认后端已启动、且本页面是由后端同源提供的（用 vite dev 直接开 tools.html 时，接口在另一个端口，会被同源策略挡住）。' };
    }
    var body = '';
    try { body = await res.text(); } catch (e) { return { kind: 'read', text: '✗ 响应体没读完（连接中断）。下一步：重试一次；持续失败请查服务端是否限制了响应体大小。' } }
    var j = null;
    try { j = JSON.parse(body); } catch (e) {
      return { kind: 'shape', text: '✗ 后端返回的不是 JSON（HTTP ' + res.status + '）：' + body.slice(0, 160).replace(/\s+/g, ' ') + '\n  下一步：多半是路由不存在或被静态兜底吃掉了，确认后端版本带 portalnet 模块。' };
    }
    if (!res.ok || (j.code != null && Number(j.code) !== 0)) {
      return { kind: 'backend', status: res.status, text: failText(res.status, j.message, path), message: j.message };
    }
    if (!j.data || typeof j.data !== 'object') {
      return { kind: 'shape', text: '✗ 接口实现与契约不一致：code=0 却没有 data 对象。下一步：把后端版本反馈给站长。' };
    }
    return { kind: 'ok', data: j.data };
  }

  async function checkGate() {
    var r = await ask('/enabled', {});
    if (r.kind !== 'ok') return { on: false, why: '后端未就绪：' + (r.message || r.kind) };
    var d = r.data;
    if (d.enabled === true) return { on: true };
    if (d.enabled === false) return { on: false, why: '本站 /portal/net/enabled 返回 enabled=false' };
    return { on: false, why: 'enabled 字段不是布尔值（后端版本与前端契约不符）' };
  }

  /* ─────────────── ① IP 归属查询 ─────────────── */
  H.def('IP 归属查询', '开发工具', '查公网 IP 的属地、运营商与 ASN（由本站后端转发，支持留空查自己的出口 IP）', '◎', {
    title: 'IP 归属查询（本站后端 /portal/net/ip · 上游由运维配置）',
    samples: ['8.8.8.8'],
    mount: function (el) {
      el.innerHTML = '<label class="tool-lbl">要查的 IP <input class="tool-in" id="nipAddr" placeholder="留空＝查你自己的出口 IP；也可填 8.8.8.8 这类地址" aria-label="要查的 IP"></label>'
        + '<div class="tool-bar"><button class="primary tool-run">查询归属</button><button class="tool-copy">复制结果</button></div>'
        + '<pre class="tool-out"></pre>';
      var last = '';
      H.bind(el, async function () {
        var gate = await checkGate();
        if (!gate.on) { last = gateLine('探测口未启用（' + gate.why + '）'); H.set(el, last); return; }
        var addr = String(el.querySelector('#nipAddr').value || '').trim();
        var r = await ask('/ip', { ip: addr });
        if (r.kind !== 'ok') { last = r.text; H.set(el, last); return; }
        var d = r.data;
        var p = parseMaybe(d.body);
        var out = [sec('① 结论')];
        if (!p.ok) {
          out.push('  上游返回的不是 JSON（HTTP ' + d.status + '），原文如下：', (p.v || '').slice(0, 600));
        } else if (p.v && (p.v.error === true || p.v.error === 'true' || has(p.v.reason))) {
          out.push('  这个地址查不到归属：' + g(p.v, 'reason') + '（' + g(p.v, 'message') + '）');
          out.push('  下一步：' + (/reserved/i.test(String(p.v.reason || '')) ? '保留/内网地址没有公开归属，换公网 IP 再查。' : '确认地址写法；本站默认上游是 ipapi.co，运维可通过 NEXADMIN_PORTAL_IP_API 换端点。'));
        } else {
          var v = p.v || {};
          out.push('  ' + g(v, 'ip') + '　' + [g(v, 'country_name'), g(v, 'region'), g(v, 'city')].filter(Boolean).join(' / ') + '　' + g(v, 'org'));
          out.push('', sec('② 明细'));
          out.push(L('查询地址', d.queriedIp));
          ['country_name', 'country_code', 'region', 'city', 'postal', 'latitude', 'longitude', 'timezone', 'org', 'asn', 'isp'].forEach(function (k) {
            if (has(v[k])) out.push(L(k, v[k]));
          });
          if (has(v.is_eu)) out.push(L('is_eu', v.is_eu));
          out.push('');
          out.push(sec('③ 口径与边界'));
          out.push('  上游端点：' + g(d, 'endpoint') + '（由运维用 NEXADMIN_PORTAL_IP_API 配置，本站不改它的返回结构）');
          out.push('  HTTP ' + g(d, 'status') + ' · ' + g(d, 'note'));
          out.push('  · 归属是**近似**的：机房/代理/移动网络的定位与运营商常与真实使用地不符，不能当作证据用。');
          out.push('  · 留空查的是「服务器看到的这个请求的来源地址」；如果你走代理/公司出口，那查到的就是代理/出口的地址，不是设备的。');
          out.push('  · 隐私：查询目标会经本站后端转发给上游 API，别拿来查别人的私人地址。');
        }
        last = out.join('\n');
        H.set(el, last);
      });
      H.bindCopy(el, function () { return last });
    },
  });

  /* ─────────────── ② WHOIS / RDAP 查询 ─────────────── */
  H.def('WHOIS / RDAP 查询', '开发工具', '查域名注册状态、到期时间与 DNS 服务器（RDAP，比 WHOIS 结构化）', '⌕', {
    title: 'WHOIS / RDAP 查询（本站后端 /portal/net/rdap · rdap.org 引导到注册局）',
    samples: ['example.com'],
    mount: function (el) {
      el.innerHTML = '<label class="tool-lbl">域名 <input class="tool-in" id="nrdDomain" placeholder="example.com（不带协议与路径）" aria-label="域名"></label>'
        + '<div class="tool-bar"><button class="primary tool-run">查询域名</button><button class="tool-copy">复制结果</button><button class="tool-dl">下载原始 JSON</button></div>'
        + '<pre class="tool-out"></pre>';
      var last = '', raw = '';
      H.bind(el, async function () {
        var gate = await checkGate();
        if (!gate.on) { last = gateLine('探测口未启用（' + gate.why + '）'); H.set(el, last); return; }
        var dom = String(el.querySelector('#nrdDomain').value || '').trim();
        var r = await ask('/rdap', { domain: dom });
        if (r.kind !== 'ok') { last = r.text; H.set(el, last); return; }
        var d = r.data;
        var p = parseMaybe(d.json);
        raw = p.ok ? JSON.stringify(p.v, null, 2) : String(d.json || '');
        var out = [sec('① 结论')];
        if (!p.ok || d.status >= 400) {
          out.push('  没拿到 RDAP 数据（HTTP ' + d.status + '）。常见原因：这个 TLD 不支持 RDAP、域名不存在、或引导服务没找到注册局。');
          out.push('  下一步：先用「DNS 记录查询」确认域名能解析；仍要 WHOIS 原文可以用注册局自己的 whois 端口（本工具不做 TCP 43 明文查询）。');
          if (String(d.json || '').trim()) out.push('', (p.v || '').slice(0, 400));
          last = out.join('\n'); H.set(el, last); return;
        }
        var v = p.v || {};
        var names = (v.nameservers || []).map(function (n) { return has(n.ldhName) ? n.ldhName : String(n.unicodeName || '') }).filter(Boolean);
        var events = (v.events || []).map(function (e) { return { k: e.eventAction || '', t: e.eventDate || '' } }).filter(function (e) { return e.k && e.t });
        var expire = null;
        events.forEach(function (e) { if (/expiration/i.test(e.k)) expire = e.t });
        var days = null;
        if (expire) {
          var ms = Date.parse(String(expire).replace(/\s+/g, ' ').replace(' ', 'T')) - Date.now();
          if (isFinite(ms)) days = Math.round(ms / 86400000);
        }
        var registrar = '';
        (v.entities || []).forEach(function (e) {
          var roles = (e.roles || []).join(',');
          if (/registrar/i.test(roles)) {
            var vn = '';
            (e.vcardArray && e.vcardArray[1] || []).forEach(function (row) { if (row && row[0] === 'fn') vn = row[3] });
            if (!vn && e.publicIds) vn = String(e.publicIds[0] && e.publicIds[0].identifier || '');
            registrar = vn || roles;
          }
        });
        out.push('  域名 ' + g(v, 'ldhName') + '　状态：' + ((v.status || []).join(' / ') || '未提供'));
        out.push('  注册机构：' + (registrar || '未提供') + '　到期：' + (expire || '未提供') + (days != null ? '（还有 ' + days + ' 天）' : ''));
        out.push('  DNS 服务器：' + (names.length ? names.join(', ') : '未提供'));
        if (days != null && days < 30) out.push('  ⚠ 到期不足 30 天：续费窗口很紧，域名过期后会先进 redemptionPeriod，恢复要花更久也更贵。');
        out.push('', sec('② 事件时间线'));
        if (!events.length) out.push('  注册局没给 events');
        events.forEach(function (e) { out.push(L(e.k, e.t)) });
        out.push('', sec('③ 其它字段'));
        ['handle', 'lang', 'title'].forEach(function (k) { if (has(v[k])) out.push(L(k, v[k])) });
        if (v.secureDNS) out.push(L('secureDNS', JSON.stringify(v.secureDNS)));
        if (v.dsData && v.dsData.length) out.push(L('dsData 条数', v.dsData.length));
        out.push('', sec('④ 口径与边界'));
        out.push('  引导服务：' + g(d, 'endpoint') + '（运维可用 NEXADMIN_PORTAL_RDAP 换成自家 RDAP 端点）');
        out.push('  HTTP ' + g(d, 'status') + ' · ' + g(d, 'note'));
        out.push('  · RDAP 只覆盖一部分 TLD；没有 RDAP 的注册局这里会返回 404，此时只能走 WHOIS 端口（本工具不做）。');
        out.push('  · 字段完整度由注册局决定：有的不给 registrant/abuse 联系信息，不代表数据缺失而是政策如此。');
        out.push('  · 原始 JSON 见「下载原始 JSON」，本工具不改它的字段名，方便与注册局口径核对。');
        last = out.join('\n'); H.set(el, last);
      });
      H.bindCopy(el, function () { return last });
      H.download(el, 'rdap.json', function () { return new Blob([raw || '{}'], { type: 'application/json' }) });
    },
  });

  /* ─────────────── ③ 网页源码取回（指定 UA） ─────────────── */
  /* TOOLS.md ⑦「UA 模拟 / Robots 检测」里 UA 模拟那一半：后端 /portal/net/fetch 一直是个没有界面的孤儿口。
   * 与「HTTP 响应检查」的区别是这里能换 UA、并且真的把正文带回来（≤512 KB），所以重点是「对方对我这个 UA 回了什么」。
   * UA 会做注入检查（CR/LF/NUL/控制字符、长度上限 200），前端在发送前先本地拦一次，别白吃限流配额。 */
  var UA_MAX = 200;
  var UA_PRESETS = [
    ['Chrome 桌面', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'],
    ['Googlebot', 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)'],
    ['Bingbot', 'Mozilla/5.0 (compatible; bingbot/2.0; +http://www.bing.com/bingbot.htm)'],
    ['Safari iOS（手机）', 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1'],
    ['Android 微信内置浏览器', 'Mozilla/5.0 (Linux; U; Android 13; Pixel 7 Build/TQ3A.230901.001) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/107.0.5304.141 Mobile Safari/537.36 MicroMessenger/8.0.40 WeChat/arm64'],
    ['curl 默认', 'curl/8.5.0'],
    ['自定义', '']
  ];
  var KEY_HEADERS = ['content-type', 'content-length', 'server', 'cache-control', 'set-cookie', 'x-robots-tag', 'x-frame-options', 'location'];

  function presetUa(k) {
    for (var i = 0; i < UA_PRESETS.length; i++) if (UA_PRESETS[i][0] === k) return UA_PRESETS[i][1];
    return '';
  }
  function trunc(s, n) {
    s = String(s == null ? '' : s).replace(/\s+/g, ' ').trim();
    return s.length <= n ? s : s.slice(0, n) + '…（已截断，原值 ' + s.length + ' 字符）';
  }
  function domainOf(u) {
    try { var x = new URL(String(u)); return x.hostname ? String(x.hostname).toLowerCase() : '' } catch (e) { return '' }
  }

  function privateHost(h) {
    if (h === 'localhost' || /(^|\.)localhost$/.test(h)) return true;
    if (/^::?1$/.test(h) || /^f[cd][0-9a-f]{2}:/i.test(h)) return true;   // IPv6 环回与 ULA fc00::/7
    var m4 = h.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
    if (!m4) return false;
    var a = Number(m4[1]), b = Number(m4[2]);
    if (a > 255 || b > 255 || Number(m4[3]) > 255 || Number(m4[4]) > 255) return false;
    if (a === 127 || a === 10 || a === 0) return true;
    if (a === 192 && b === 168) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 169 && b === 254) return true;                 // 含云元数据 169.254.169.254
    if (a === 100 && b >= 64 && b <= 127) return true;       // 运营商级 NAT 100.64.0.0/10
    if (a >= 224) return true;                               // 组播与保留段
    return false;
  }

  function normTarget(v) {
    var s = String(v == null ? '' : v).trim();
    if (!s) throw new Error('地址是空的：请填写要取回的完整地址，形如 https://example.com/，要带 http:// 或 https:// 协议头');
    if (/\s/.test(s)) throw new Error('地址里有空格：多半是把说明文字一起粘进来了，请只保留地址本身（一行、不带空格）');
    var scheme = (s.match(/^([a-z][a-z0-9+.\-]*):/i) || [null, ''])[1].toLowerCase();
    if (scheme && scheme !== 'http' && scheme !== 'https') {
      // 伪协议不带 ://，不先按协议名判就会掉进下面「没有协议头」那一档，报出来的原因是错的
      throw new Error('只支持 http／https：你填的是 ' + scheme + ': 这种地址。javascript:／data: 点开是在本机执行或本地读取，file:／gopher:／ftp: 后端也不会替它出网，所以这里直接拒掉、不发请求');
    }
    if (!/^[a-z][a-z0-9+.\-]*:\/\//i.test(s)) {
      throw new Error('地址没有协议头：请填写 http:// 或 https:// 开头的完整地址。这里不替你补 https://——补错协议就取回不到你想看的那个版本（http 常会跳 https，CDN 也可能分开处置）');
    }
    var proto = s.slice(0, s.indexOf('://')).toLowerCase();
    if (proto !== 'http' && proto !== 'https') {
      throw new Error('只支持 http／https：你填的是 ' + proto + '://。后端不会用其它协议出网（file、gopher、ftp、内网服务之类一律拒绝），这里就不发请求了');
    }
    var u;
    try { u = new URL(s) } catch (e) { throw new Error('地址解析不了：「' + trunc(s, 90) + '」。请填 http:// 或 https:// 开头、带主机名的完整地址') }
    if (!u.hostname) throw new Error('地址里没有主机名：请填形如 https://example.com/ 的完整地址');
    if (u.port && u.port !== '80' && u.port !== '443') {
      throw new Error('端口 ' + u.port + ' 不在允许范围内：后端只走 80／443，其它端口（数据库、管理面板、内网服务）一律拒。请把端口去掉再试');
    }
    var host = u.hostname.toLowerCase().replace(/^\[|\]$/g, '');
    if (privateHost(host)) {
      throw new Error('这个地址指向本机或内网（' + trunc(host, 60) + '）：后端拒掉环回、私网、链路本地（含云元数据 169.254.169.254）、组播与保留段，重定向的每一跳也会复查。这里先拦下来免得白吃一次配额；请换成公网地址，并且只取你有权访问的站点');
    }
    return u.href;
  }

  function checkUa(s) {
    // 单行 input 会按 HTML 规范剥掉 CR/LF（真机验过：粘进来的换行到不了这里），但 tab、NUL 之类不会被剥掉，
    // 后端 checkUserAgent 对这些一律拒，所以这里同口径先拦，别白吃一次限流配额。
    if (/[\u0000-\u001F\u007F]/.test(s)) {
      throw new Error('UA 里含有换行、回车或不可见控制字符：这种值会被当成 HTTP 头注入来防，后端一律拒绝（可能连带污染整条请求行），所以这里不发送。请只留一行可见字符');
    }
    if (s.length > UA_MAX) {
      throw new Error('UA 太长：' + s.length + ' 字符，后端上限 ' + UA_MAX + ' 字符（再长就有超请求行长度／被中间层截断的风险）。请精简后再填，或直接选一个内置预设');
    }
  }

  function decideUa(preset, custom) {
    var c = String(custom == null ? '' : custom).trim();
    if (preset === '自定义') {
      if (!c) throw new Error('UA 预设选了「自定义」，但自定义框是空的：填一个完整 UA 字符串，或改选一个内置预设');
      checkUa(c);
      return { ua: c, from: '自定义输入（预设「自定义」本身不带 UA 串，以自定义框为准）' };
    }
    var p = presetUa(preset);
    if (!p) throw new Error('UA 预设「' + trunc(preset, 40) + '」在本工具里没有对应字符串：请刷新页面重选一项');
    if (!c) { checkUa(p); return { ua: p, from: '预设「' + preset + '」（自定义框留空，已回落到预设）' } }
    checkUa(c);
    return { ua: c, from: '自定义输入（UA 预设选的是「' + preset + '」，但自定义框非空，以自定义为准）' };
  }

  function readN(v) {
    var s = String(v == null ? '' : v).trim();
    if (!s) return 3000;
    var n = Number(s);
    if (!isFinite(n) || Math.floor(n) !== n) throw new Error('「显示正文前多少字符」要填整数：200～20000 之间的一个数，不要带单位或小数点');
    if (n < 200 || n > 20000) throw new Error('「显示正文前多少字符」只能填 200～20000：你现在填了 ' + n + '。少于 200 看不出内容，多于 20000 只是把屏幕塞满，完整正文请用「下载 HTML 正文」');
    return n;
  }

  /* ---------- 源码摘要：就地正则粗提取，不引第三方解析库 ---------- */
  function decEnt(s) {
    var named = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
    return String(s).replace(/&(#x?[0-9a-fA-F]{1,7}|[a-zA-Z]{2,8});/g, function (all, key) {
      if (key.charAt(0) === '#') {
        var code = (key.charAt(1) === 'x' || key.charAt(1) === 'X') ? parseInt(key.slice(2), 16) : parseInt(key.slice(1), 10);
        if (!isFinite(code) || code <= 0 || code > 0xFFFF) return all;
        return String.fromCharCode(code);
      }
      var v = named[key.toLowerCase()];
      return v == null ? all : v;
    });
  }
  function attrMap(s) {
    var map = {}, re = /([a-zA-Z_:][-a-zA-Z0-9_:.]*)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/g, m;
    while ((m = re.exec(s))) {
      var k = m[1].toLowerCase();
      if (map[k] == null) map[k] = decEnt(m[2] != null ? m[2] : (m[3] != null ? m[3] : (m[4] || '')));
    }
    return map;
  }
  function tagAttrs(html, name, cap) {
    var list = [], re = new RegExp('<' + name + '\\b([^>]*)>', 'gi'), m;
    while (list.length < (cap || 300) && (m = re.exec(html))) list.push(attrMap(m[1]));
    return list;
  }
  function sourceFacts(body) {
    var r = { title: '', desc: '', robots: '', canonical: '', og: [] };
    var t = String(body || '').match(/<title[^>]*>([\s\S]{0,600}?)<\/title>/i);
    if (t) r.title = decEnt(t[1]).replace(/\s+/g, ' ').trim();
    tagAttrs(body, 'meta', 500).forEach(function (a) {
      var key = String(a.name || a.property || '').toLowerCase();
      var val = a.content || '';
      if (!key) return;
      if (!r.desc && key === 'description') r.desc = val;
      if (!r.robots && key === 'robots') r.robots = val;
      if (key.indexOf('og:') === 0 && r.og.length < 6) r.og.push(key + ' = ' + trunc(val, 120));
    });
    tagAttrs(body, 'link', 500).forEach(function (a) {
      if (!r.canonical && String(a.rel || '').toLowerCase().indexOf('canonical') >= 0) r.canonical = a.href || '';
    });
    return r;
  }

  function kindOf(ct, body) {
    var c = String(ct || '').toLowerCase();
    var head = String(body || '').replace(/^[\s\uFEFF]+/, '').slice(0, 240).toLowerCase();
    if (/text\/html|application\/xhtml/.test(c) || /^<!doctype html/.test(head) || /^<html[\s>]/.test(head)) return 'HTML 页面（服务端把它当网页返回。本工具只看源码文本，不渲染、不执行脚本，所以看不到 JS 动态生成的内容）';
    if (/json/.test(c) || /^[\[{]/.test(head)) return 'JSON 或结构化数据（多半是接口返回，不是给人看的网页；源码摘要那一节抽不到标签属正常）';
    if (/^text\/plain/.test(c) || /xml|\/rss|\/atom/.test(c) || /^<\?xml/.test(head)) return '纯文本／XML（不是 HTML 页面）';
    if (/pdf|image\/|audio\/|video\/|zip|octet-stream|font|protobuf|form-data/.test(c) || String(body || '').indexOf('\u0000') >= 0) return '二进制内容（后端按文本带回来，看着会是乱码。这种地址换个 UA 也不会变成网页，请直接访问或用下载类工具拿文件）';
    return '类型不明确（content-type 与正文开头对不上：' + (c ? '头里写的是 ' + trunc(c, 80) : '没有 content-type') + '）。请用「下载 HTML 正文」拿原文自己判断，本工具不替你猜';
  }

  function statusAdvice(st) {
    if (st === 403) return '403 拒绝。很多站点按 UA 与来源 IP 决定放行：你可能被当成爬虫（curl 默认 UA 尤其容易中），也可能对方只放行浏览器 UA 或只放行真实搜索引擎蜘蛛。换一个预设（Chrome 桌面／Googlebot／Safari iOS）再取一次比较；还是 403 就说明限制在 IP 或别的头字段上，换 UA 解决不了。';
    if (st === 404) return '404 找不到。先核对路径与大小写；有些站点在 UA 不像浏览器时刻意回 404（反爬的伪装手段），换一个浏览器预设再取一次就能区分「路径真的错」和「被 UA 挡」。';
    if (st === 429) return '429 是目标站在限流（按 IP 计的居多），不是你点太快触发了本站限额。隔几分钟再试一次；反复重试只会让对方把你的来源 IP 关得更久。';
    if (st >= 500) return '5xx 是对方服务端（或它与上游之间）出了问题，不是你填错地址。稍后再试，或在浏览器里确认同一地址的表现是否一致。';
    return '错误状态码 ' + st + '。先换一个 UA 预设再取一次，对比两次结果就能判断对方是不是在按 UA 区别对待。';
  }

  function extraAdvice(r) {
    if (r.kind !== 'backend') return '';
    var st = Number(r.status);
    if (st === 429) return '\n  补充：HTTP 429 是本站后端这一组 /portal/net/* 的限额（' + LIMIT + '）触发的，不是目标站拒绝你。等一分钟再点，连点只会继续占用同一份配额。';
    if (st === 403) return '\n  补充：这个 403 来自本站后端的出网安全策略——环回、私网、链路本地（含云元数据 169.254.169.254）、组播、保留段、IPv6 ULA，以及非 http/https 与非 80/443 端口都在拦截名单里，重定向的每一跳还会复查。请确认目标是公网且是你有权访问的站点；这条限制不是用来绕的。';
    if (st === 400) return '\n  补充：后端判定这次请求不合规：只允许 http/https 与 80/443 端口，UA 不能带 CR/LF/NUL 等控制字符且不超过 ' + UA_MAX + ' 字符。按上面原因改好再试一次。';
    if (st === 404) return '\n  补充：是本站后端没有 /portal/net/fetch 这个路由（portalnet 模块未启用或版本过旧），不是目标站回了 404。';
    if (st === 502 || st === 503 || st === 504) return '\n  补充：目标站点没答上来（连不上、超时、TLS 有问题都归到这里）。先在浏览器里打开同一地址确认它可访问；浏览器能开而这里失败，多半是对方按来源 IP／UA 做了区别对待，换一个 UA 预设再试一次。';
    return '\n  补充：这一跳是本站后端判定失败（HTTP ' + r.status + '）。请按上面那行原因处理：地址要公网 http/https 且端口只有 80／443，UA 要单行且不超 ' + UA_MAX + ' 字符；对方站点按 UA 区别对待时，换一个预设再取一次。反复出现就把上面这行原文带给站长，别一直重试。';
  }

  function htmlName(u) { var d = domainOf(u); return (d || 'page') + '.html'; }

  var GATE_ALT = [
    '',
    '服务器侧未开启出网探测时，你能做的替代动作：',
    '  · 浏览器里直接看：打开该地址后按 Ctrl+U 查看网页源代码（Safari 需先在「设置→高级」里打开开发菜单）；那是同一个文档，只是 UA 换成你自己的。',
    '  · 本机有 curl 时一条命令就等价：curl -sS -L -A "要模拟的UA" https://example.com/ > page.html',
    '  · 只想核对抓取声明：源码里的 <meta name=robots> 与响应头 X-Robots-Tag 见本工具开启后的输出；robots 规则本身用本地「robots.txt 检查」（粘贴版，不出网）。',
    '  · 想知道某个 UA 串代表什么设备／内核：用「浏览器 UA 解析」，纯本地计算，不需要这个开关。',
    '  · 你是站长：设置环境变量 NEXADMIN_PORTAL_NET_PROBE=true（或 1／on）后重启服务，这里就会真的取回；开启后仍然拦私网与云元数据，并按上面的限额限流。'
  ].join('\n');

  function renderFetch(d, reqUrl, ua, n) {
    d = d || {};
    var h = (d.headers && typeof d.headers === 'object') ? d.headers : {};
    var finalUrl = has(d.finalUrl) ? String(d.finalUrl).trim() : '';
    var body = typeof d.body === 'string' ? d.body : '';
    var ct = h['content-type'];
    var st = Number(d.status);
    var out = [];

    out.push(sec('① 请求'));
    out.push(L('地址', reqUrl));
    out.push(L('实际使用的 UA', ua.ua));
    out.push(L('UA 来源', ua.from));
    out.push(L('接口', 'GET ' + BASE + '/fetch（由本站服务器代你出网，只发这一次 GET）'));
    out.push(L('限额', LIMIT + '；连点只会继续吃配额，不会更快出结果'));

    out.push('', sec('② 响应'));
    out.push(L('状态', (isFinite(st) ? String(st) : '—') + (has(d.statusText) ? ' ' + String(d.statusText).trim() : '') + (isFinite(st) && st >= 400 ? '（对方给这个 UA 回的是错误页）' : '')));
    out.push(L('最终地址', (finalUrl || '（后端没回 finalUrl）') + (finalUrl && finalUrl !== reqUrl
      ? '（发生过重定向：上面填的地址被跳到了这里，下面的正文与摘要都是这一版的内容；重定向由服务端跟随，每一跳后端都重新过一遍安全检查）'
      : '（没有跳转，或跳回同一地址）')));
    out.push(L('耗时', (d.ms == null ? '—' : String(d.ms) + ' ms') + '（含本站服务器出网的往返，不等于你自己浏览器的打开速度）'));
    out.push(L('正文字节', (d.bytes == null ? '—（后端没回 bytes）' : String(d.bytes) + ' 字节')));
    if (has(d.limit)) out.push(L('后端取文口径', trunc(String(d.limit), 160)));
    out.push(L('是否截断', d.truncated === true
      ? '是：正文超出 512 KB，后端只保留前面的部分。下面的字符数与源码摘要都以截断后的内容为准，排在截断点之后的标签一定抽不到。'
      : (d.truncated === false ? '否（正文完整返回）' : '后端未标注')));
    if (isFinite(st) && st >= 400) out.push('  ⚠ ' + statusAdvice(st));

    out.push('', sec('③ 关键响应头'));
    out.push(L('content-type', has(ct) ? trunc(ct, 200) : '（未提供：只能靠正文开头猜类型，浏览器可能猜错）'));
    out.push(L('content-length', has(h['content-length']) ? trunc(h['content-length'], 60) : '（未提供：多半是 gzip／chunked 传输，实际大小看上面的正文字节）'));
    out.push(L('server', has(h['server']) ? trunc(h['server'], 120) : '（未声明）'));
    out.push(L('cache-control', has(h['cache-control']) ? trunc(h['cache-control'], 160) : '（未声明）'));
    if (has(h['set-cookie'])) out.push(L('set-cookie', trunc(h['set-cookie'], 160) + '（值由后端打码，看不到原文；本工具不发送也不保存 Cookie，这里只说明对方有下发意图）'));
    else out.push(L('set-cookie', '（无：对方没有下发 Cookie）'));
    out.push(L('x-robots-tag', has(h['x-robots-tag']) ? trunc(h['x-robots-tag'], 120) + '（头里的 noindex/nofollow 与 <meta name=robots> 同效，且更不容易被模板删掉）' : '（无这个头：若有 noindex 多半写在 <meta name=robots> 里，见下一节）'));
    KEY_HEADERS.forEach(function (k) {
      if (k === 'content-type' || k === 'content-length' || k === 'server' || k === 'cache-control' || k === 'set-cookie' || k === 'x-robots-tag') return;
      if (has(h[k])) out.push(L(k, trunc(h[k], 160)));
    });
    var skip = {};
    KEY_HEADERS.forEach(function (k) { skip[k] = 1 });
    var others = Object.keys(h).filter(function (k) { return !skip[k] && has(h[k]) }).sort(function (a, b) { return String(a).localeCompare(String(b)) });
    if (others.length) {
      out.push('  其余响应头（共 ' + others.length + ' 项，按名排序）：');
      others.slice(0, 30).forEach(function (k) { out.push('    ' + k + ': ' + trunc(h[k], 160)) });
      if (others.length > 30) out.push('    …另有 ' + (others.length - 30) + ' 项没列出');
    } else {
      out.push('  （除了上面几项，后端没有回传其它响应头）');
    }
    out.push(L('判断', '服务器对我这个 UA 的回复看起来是：' + kindOf(ct, body)));

    out.push('', sec('④ 源码摘要（对返回正文就地正则粗提取，不引第三方解析库）'));
    var f = sourceFacts(body);
    out.push(L('title', f.title ? trunc(f.title, 200) : '（没抽到 <title>）'));
    out.push(L('meta description', f.desc ? trunc(f.desc, 240) : '（没有）'));
    out.push(L('meta robots', f.robots ? trunc(f.robots, 120) + '（这是页面里声明的抓取意图，实际是否生效以搜索引擎自己的解析为准）' : '（没有 <meta name=robots>）'));
    out.push(L('link canonical', f.canonical ? trunc(f.canonical, 200) : '（没有）'));
    if (f.og.length) { out.push('  og:* 前 ' + f.og.length + ' 条：'); f.og.forEach(function (x) { out.push('    ' + x) }) }
    else out.push(L('og:*', '（没抽到 og: 开头的 meta）'));
    out.push('  · 提取口径：正则粗提取，只看属性写法规范的前几处。标签没闭合、属性顺序颠倒、引号混写或省略、正文被 512 KB 截断，都会让这里漏抽或抽错——漏了不等于没有，请以原文为准。');
    if (!/text\/html|application\/xhtml/i.test(String(ct || '')) && !/^<!doctype html|^<html/i.test(body.replace(/^[\s\uFEFF]+/, ''))) {
      out.push('  · 这次回来的不是 HTML，上面几项抽不到属正常，不代表站点没有这些标签。');
    }

    out.push('', sec('⑤ 正文前 ' + n + ' 字符'));
    if (!body) {
      out.push('  正文是空的（可能是 204、被对方剪掉的响应，或后端只拿到响应头）。');
    } else {
      out.push('  共 ' + body.length + ' 字符（按后端返回的长度计），这里显示前 ' + Math.min(n, body.length) + ' 字符；完整正文用「下载 HTML 正文」。');
      out.push('  —— 正文开始 ——');
      out.push(body.slice(0, n));
      out.push('  —— 正文结束 ——');
      if (body.length > n) out.push('  （还有 ' + (body.length - n) + ' 字符没显示：把「显示正文前多少字符」调大（上限 20000），或直接用下载拿全文）');
    }

    out.push('', sec('⑥ 边界与隐私'));
    out.push('  · 出网的是本站服务器，不是你的电脑：对方站点日志里记到的是服务器出口 IP 和你上面指定的 UA，不是你的本机 IP 与真实浏览器指纹。请在这个前提下判断该不该查。');
    out.push('  · 只发一次 GET：不提交表单、不执行页面脚本、不加载图片与子资源，也不发送任何 Cookie（既不带你浏览器里的，后端也不替你存会话）。需要登录的页面这里只会拿到登录页或 401/403。');
    out.push('  · 后端安全边界（护栏，不是可以商量的限制）：只允许 http/https；只允许 80/443 端口；拒掉环回、私网、链路本地（含云元数据 169.254.169.254）、组播、保留段与 IPv6 ULA 等；重定向逐跳复核；正文最多 512 KB（超出 truncated=true）。');
    out.push('  · UA 只当请求头值用：后端会检查 UA 里的 CR/LF/NUL 等控制字符与长度（上限 ' + UA_MAX + ' 字符），本工具在发送前先本地拦一次，免得白吃配额。');
    out.push('  · UA 模拟改的是「你是谁」，不是「你有没有权限」：这里拿到的状态码与正文只反映对方对这一组 IP＋UA 的答复，别当作搜索引擎真实收录结果的证据——搜索引擎的抓取 IP、频率与解析都和这次不一样。');
    out.push('  · 本工具不判断能不能抓：robots 语义请配合「robots.txt 远程检查」（服务器真实取远程 robots.txt 并解析）或本地「robots.txt 检查」（粘贴版）看。');
    out.push('  · 不要拿它反复打没有授权的目标：请求由服务器发出，责任在使用者。');

    return out.join('\n');
  }

  H.def('网页源码取回（指定 UA）', '开发工具', '由本站服务器用你指定的 UA 发一次 GET，取回公网页面的源码与关键响应头', '⤓', {
    title: '网页源码取回（指定 UA）（本站后端 /portal/net/fetch · 服务器代发一次 GET）',
    samples: ['https://example.com/', '', 3000],
    sampleSel: ['Chrome 桌面'],
    mount: function (el) {
      var opts = UA_PRESETS.map(function (p) { return '<option value="' + esc(p[0]) + '">' + esc(p[0]) + '</option>' }).join('');
      el.innerHTML = '<label class="tool-lbl">地址 <input class="tool-in" id="nfpUrl" placeholder="要带协议的完整地址，如 https://example.com/（http:// 也收，不要带空格）" aria-label="要取回的地址"></label>'
        + '<div class="tool-bar"><label class="tool-lbl">UA 预设 <select class="tool-sel" id="nfpPreset" aria-label="UA 预设">' + opts + '</select></label>'
        + '<label class="tool-lbl">自定义 UA <input class="tool-in" id="nfpUa" placeholder="填了就覆盖上面的预设；留空则用预设（上限 ' + UA_MAX + ' 字符，不能有换行）" aria-label="自定义 UA"></label>'
        + '<label class="tool-lbl">显示正文前多少字符 <input class="tool-num" id="nfpChars" type="number" min="200" max="20000" step="100" value="3000" style="width:88px" aria-label="显示正文前多少字符"></label></div>'
        + '<div class="tool-bar"><button class="primary tool-run">取回源码</button><button class="tool-copy">复制结果</button><button class="tool-dl">下载 HTML 正文</button></div>'
        + '<pre class="tool-out"></pre>';
      var last = '', bodyText = '';
      H.bind(el, function () {
        var url = normTarget(el.querySelector('#nfpUrl').value);
        var use = decideUa(String(el.querySelector('#nfpPreset').value || ''), el.querySelector('#nfpUa').value);
        var n = readN(el.querySelector('#nfpChars').value);
        last = '正在由本站服务器取回 ' + trunc(url, 140) + '\n（只发一次 GET、不带你的 Cookie；对方看到的是服务器出口 IP 和你选的 UA，可能要几秒）';
        H.set(el, last);
        return checkGate().then(function (gate) {
          if (!gate.on) { last = gateLine('服务器侧未开启出网探测（' + gate.why + '，需要 NEXADMIN_PORTAL_NET_PROBE=true）') + GATE_ALT; H.set(el, last); return; }
          return ask('/fetch', { url: url, ua: use.ua }).then(function (r) {
            if (r.kind !== 'ok') { last = r.text + extraAdvice(r); H.set(el, last); return; }
            var d = r.data || {};
            bodyText = typeof d.body === 'string' ? d.body : '';
            last = renderFetch(d, url, use, n);
            H.set(el, last);
            H.download(el, htmlName(d.finalUrl || url), function () {
              if (!bodyText) throw new Error('这次没有可下载的正文：响应体是空的（可能是 204 或后端只拿到响应头）。换一个地址或 UA 预设再取一次。');
              return bodyText;
            });
          });
        });
      });
      H.bindCopy(el, function () { return last });
      H.download(el, 'page.html', function () {
        throw new Error('还没有取回结果：先点「取回源码」并成功拿到正文，之后这里才会按对方域名导出 HTML 文件。');
      });
    },
  });
})();
