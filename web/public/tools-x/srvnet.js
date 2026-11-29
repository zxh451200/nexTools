/* NexTools 门户 · 分组「网络与站长」（TOOLS.md ㉦，运行端 = 服务）
 *
 * 这 4 个工具全部经后端 portalnet 模块**真实出网**，与本地粘贴版（kit.js「robots.txt 检查」、
 * seo.js 的各页生成器）不重复：那边只解析你粘进去的内容，这边由本站服务器去访问目标地址。
 * 所以结果取决于本站服务器的出口 IP、DNS、出网策略与 UA，不等于用户本机、也不等于某个爬虫的视角。
 *
 * 本文件不含任何第三方域名与凭据，只调本站 4 个匿名接口（契约由后端定死，前端不改）：
 *   GET /api/v1/portal/net/enabled                      → data {enabled:true|false}
 *   GET /api/v1/portal/net/http?url=                    → data {finalUrl,status,statusText,headers{小写名:值},bytes,ms,ipVersion}
 *   GET /api/v1/portal/net/seo?url=                     → data {finalUrl,status,title,description,canonical,og{title,description,image,url},h1[],headings{h1,h2,h3},links{total,internal,external},images{total,missingAlt},htmlBytes,ms,notes[]}
 *   GET /api/v1/portal/net/robots?url=                  → data {finalUrl,status,exists,body(≤64KB),truncated,ms}   （解析在本文件本地做）
 *   GET /api/v1/portal/net/dns?host=&types=a,aaaa,mx…    → data {host,records{A,AAAA,MX,TXT,NS,CNAME},errors{类型:中文原因},ms}
 * 失败统一 {code:非0,message:"中文原因"} + HTTP 400/403/429/502/503：后端 message 已中文化且可执行，
 * 这里原样显示，再补一句「下一步」；fetch 自身 reject（断网／后端没起）也一律翻成中文，绝不把
 * Failed to fetch 之类的英文原文贴给用户。所有输出走 H.set（textContent），无 HTML 注入面。
 */
(function () {
  var H = window.__nexH;
  if (!H) return;

  var BASE = '/api/v1/portal/net';
  var TIMEOUT = 60000;     // 前端兜底：后端自己有更短的超时，这里只防请求永久挂住
  var CLIP = 300;          // 单个字段/头的显示上限
  var RAW_CLIP = 4000;     // robots 原文显示上限（复制仍给全文）
  var LIMIT_PER_MIN = 6;   // 后端 middleware.RateLimit(..., ByIP(), 6, time.Minute)

  /* ---------- 显示层小工具 ---------- */
  function has(v) { return v != null && String(v).trim() !== '' }
  function tx(v) { return String(v).trim() }
  function or(v, alt) { return has(v) ? tx(v) : (alt == null ? '—' : alt) }
  function num(v, unit) {
    if (v == null || v === '' || isNaN(Number(v))) return '—';
    return String(Number(v)) + (unit || '');
  }
  function fmtSize(b) {
    if (b == null || isNaN(Number(b))) return '—';
    b = Number(b);
    return b >= 1048576 ? (b / 1048576).toFixed(2) + ' MB' : b >= 1024 ? (b / 1024).toFixed(1) + ' KB' : Math.round(b) + ' B';
  }
  function clip(s, n) {
    s = has(s) ? tx(s) : '';
    if (s.length <= (n || CLIP)) return s;
    return s.slice(0, n || CLIP) + '…（已截断，原值 ' + s.length + ' 字符）';
  }
  function oneLine(s) { return tx(s).replace(/\s+/g, ' ') }
  function L(k, v) { return '  ' + k + ': ' + v }
  function sec(t) { return '【' + t + '】' }
  function ratio(part, total) {
    part = Number(part); total = Number(total);
    if (!total || isNaN(part)) return '';
    return '（占 ' + (part / total * 100).toFixed(0) + '%）';
  }

  // 处理中的按钮态：探测要几秒到几十秒，不给反馈用户会连点，连点就撞限流
  function busy(el, label) {
    var b = el.querySelector('.tool-run');
    if (!b) return function () { };
    var old = b.textContent;
    b.disabled = true; b.textContent = label || '处理中…';
    return function () { b.disabled = false; b.textContent = old };
  }

  /* ---------- 输入清洗：后端要绝对地址，用户爱省协议头，这里替他补齐并把补齐说清楚 ---------- */
  function normUrl(v, what) {
    var s = has(v) ? tx(v) : '';
    if (!s) throw new Error('请先填写' + (what || '网址') + '，形如 https://example.com/ 的完整地址');
    if (/\s/.test(s)) throw new Error('地址里有空格，多半是没粘贴完整或带了多余说明文字：请只保留地址本身');
    if (/^\/\//.test(s)) s = 'https:' + s;
    if (!/^https?:\/\//i.test(s)) {
      if (/^[a-z][a-z0-9+.\-]*:\/\//i.test(s)) {
        throw new Error('只支持 http／https 地址：你填的是 ' + s.slice(0, s.indexOf('://')) + ':// 协议，后端不会用其它协议出网（file、gopher、内网服务之类一律拒绝）');
      }
      s = 'https://' + s;
    }
    var u;
    try { u = new URL(s) } catch (e) { throw new Error('地址解析不了：「' + clip(s, 80) + '」。请填 http:// 或 https:// 开头的完整公网地址（要有主机名）') }
    if (!u.hostname) throw new Error('地址里没有主机名：请填形如 https://example.com/ 的完整地址');
    return u.href;
  }
  function originOf(href) { try { return new URL(href).origin } catch (e) { return href } }

  function normHost(v) {
    var s = has(v) ? tx(v) : '';
    if (!s) throw new Error('请先填写要查询的主机名，例如 example.com 或 www.example.com');
    if (/\s/.test(s)) throw new Error('主机名里有空格：请只保留一个主机名，例如 www.example.com');
    // 用户常整段粘 URL，这里剥掉协议、路径、端口与尾点，只留主机名
    if (/^[a-z][a-z0-9+.\-]*:\/\//i.test(s)) {
      try { s = new URL(s).hostname } catch (e) { throw new Error('粘贴的地址解析不了：' + clip(s, 80)) }
    } else {
      s = s.split('/')[0].split('?')[0].split('#')[0];
      s = s.replace(/:\d+$/, '');
    }
    s = s.replace(/\.+$/, '').toLowerCase();
    if (!s) throw new Error('主机名是空的：请填 example.com 这类完整主机名');
    if (s.length > 253) throw new Error('主机名过长（' + s.length + ' 字符，DNS 单名上限 253）：请确认没把整段路径粘进来');
    if (/^[0-9.]+$/.test(s)) throw new Error('这里要的是主机名，不是 IP 地址：本接口查 DNS 记录，反查 IP 请用 whois 类工具');
    // 中日韩主机名不在这里拦：punycode 转换交给后端，前端拦了只会挡住本来能查的域名
    return s;
  }

  /* ---------- 后端错误：message 原样 + 补一句人话下一步 ---------- */
  var DOWN_TEXT = [
    '后端未就绪：请求没能从浏览器发出去（不是你的地址写错了）。',
    L('常见原因', '本站后端没起、正在重启，或这一跳被网络／代理拦下'),
    L('下一步', '确认后端在跑（go run ./cmd/server）后刷新本页再点一次；用离线缓存打开本页时也要先联网'),
    L('顺带确认', '后端版本要带 portalnet 模块，太旧的版本没有这几个 /portal/net/* 接口')
  ].join('\n');

  var NEXT = {
    400: '先自查地址：必须是 http:// 或 https:// 开头的完整公网地址（有主机名、没有空格）。本机、内网与保留地址（127.0.0.1、10.x、192.168.x、172.16-31.x、169.254.x、::1、fc00::/7）后端一律拒绝，改成公网域名再试。',
    403: '这个目标被后端的安全策略挡在门外：只允许访问公网可单播地址，内网、环回、链路本地与云元数据（169.254.169.254）都在拦截名单里，重定向的每一跳也会复查。请确认你要查的是自己有权访问的公网站点，别试图绕过这条限制。',
    429: '本接口按来源 IP 限流，每分钟 ' + LIMIT_PER_MIN + ' 次：1 分钟后再试。连点只会继续占用配额，也不会更快出结果。',
    404: '接口路径没找到：多半是本站后端版本还没有 portalnet 模块。请站长更新后端并重启，再回来重试。',
    405: '后端不接受这个请求方法：本工具只发 GET。请刷新页面重试，仍失败就把上面这行原文带给站长。',
    500: '后端处理时出错（不是你输入的错）：请把上面这行原文、你填的地址和大致时间一起反馈给站长。',
    501: '后端缺少实现这个能力的依赖或配置：请站长核对 portalnet 模块是否完整部署后重启。',
    502: '目标站点没答上来：连不上、超时、TLS 证书有问题或返回了非法响应，后端都归到这里。先在浏览器里打开同一个地址确认它能访问；反复失败通常是目标站的事，不是本站的。',
    503: '站长未在配置里打开 net_probe：这四个工具默认关闭，需要服务端设置环境变量 NEXADMIN_PORTAL_NET_PROBE=true（或 1／on）并重启服务才可用。开了之后仍然拦私网地址并按来源 IP 限流。',
    504: '后端等目标站点响应超时：目标太慢或已经挂了。稍后再试，或换一个地址。'
  };

  function excerpt(t) {
    return String(t || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 160);
  }

  // 统一 GET：把「传输失败 / HTTP 非 2xx / code≠0」三类都翻成可读中文并 reject，交给 H.bind 渲染成 ✗ 开头
  function apiGet(path, params) {
    var qs = [];
    Object.keys(params || {}).forEach(function (k) {
      var v = params[k];
      if (v == null || String(v) === '') return;
      qs.push(encodeURIComponent(k) + '=' + encodeURIComponent(String(v)));
    });
    var url = BASE + path + (qs.length ? '?' + qs.join('&') : '');
    var ctl = window.AbortController ? new AbortController() : null;
    var timed = false, timer = null;
    if (ctl) timer = setTimeout(function () { timed = true; try { ctl.abort() } catch (e) { } }, TIMEOUT);

    return fetch(url, { method: 'GET', headers: { accept: 'application/json' }, signal: ctl ? ctl.signal : undefined })
      .then(function (res) {
        return res.text().then(function (txtBody) {
          if (timer) clearTimeout(timer);
          var j = null;
          try { j = JSON.parse(txtBody) } catch (e) { }
          var msg = j && j.message != null ? tx(j.message) : '';
          if (!res.ok || (j && j.code != null && Number(j.code) !== 0)) {
            var lines = [];
            lines.push(msg ? '后端返回：' + clip(msg, 600)
              : 'HTTP ' + res.status + (res.statusText ? ' ' + res.statusText : '')
              + (j && j.code != null ? '（code=' + j.code + '）' : '')
              + '，响应里没给出中文原因。' + (txtBody ? '响应片段：' + excerpt(txtBody) + '（不是标准 JSON 时，多半是页面被静态服务或反向代理拦下）' : '响应体为空。'));
            // 下一步按 HTTP 状态取；HTTP 200 但 code≠0 的站点会拿 code 表达语义，那就退回按 code 取
            var next = NEXT[res.status] || NEXT[Number(j && j.code)] || null;
            lines.push('');
            lines.push('下一步：' + (next || 'HTTP ' + res.status + (j && j.code != null ? '（code=' + j.code + '）' : '') + ' 是这套接口没预料到的状态：按上面那行原因处理，反复出现就把原文带给站长排查，别一直重试。'));
            throw new Error(lines.join('\n'));
          }
          if (!j || j.data == null) {
            throw new Error('后端返回了 code=0 但没有 data（接口实现与契约不一致）：请把「' + path + ' 返回空数据」反馈给站长，等修好再用。');
          }
          return j.data;
        }, function () {
          if (timer) clearTimeout(timer);
          throw new Error('响应体没能读完（连接中途断掉或目标过大）：稍后重试一次；持续失败请换一个地址。');
        });
      }, function () {
        if (timer) clearTimeout(timer);
        if (timed) throw new Error('等待超过 ' + Math.round(TIMEOUT / 1000) + ' 秒，前端先放弃了这次请求。目标和本站之间某一跳太慢：稍后再试，或换一个地址。');
        throw new Error(DOWN_TEXT);
      });
  }

  /* ---------- 开关探测：载入时静默跑一次，失败也只在结果区留提示，绝不抛错 ---------- */
  var gate = 'unknown';   // unknown | ok | off | down
  var gatePending = null;

  function readEnabled(force) {
    if (!force && gate === 'ok') return Promise.resolve('ok');
    if (!force && gatePending) return gatePending;
    gatePending = fetch(BASE + '/enabled', { method: 'GET', headers: { accept: 'application/json' } })
      .then(function (res) { return res.text().then(function (t) {
        var j = null;
        try { j = JSON.parse(t) } catch (e) { }
        if (!res.ok || !j || (j.code != null && Number(j.code) !== 0) || !j.data || typeof j.data.enabled !== 'boolean') { gate = 'down'; return gate }
        gate = j.data.enabled ? 'ok' : 'off';
        return gate;
      }) })
      .catch(function () { gate = 'down'; return gate })
      .then(function (g) { gatePending = null; return g }, function (e) { gatePending = null; throw e });
    return gatePending;
  }

  function gateText() {
    if (gate === 'off') {
      return [
        '站长探测未启用（这是站长的开关，不是你填的地址有问题）',
        L('现状', '本站 /portal/net/enabled 返回 enabled=false'),
        L('为什么', '这几个工具会让服务器真实对外发请求，默认关闭，免得匿名接口被当成探测放大器'),
        L('启用', '请站长在服务端设置环境变量 NEXADMIN_PORTAL_NET_PROBE=true（或 1／on），然后重启服务'),
        L('启用后', '仍然只放行公网 http/https 地址、拦掉私网与云元数据、并按来源 IP 每分钟 ' + LIMIT_PER_MIN + ' 次限流'),
        '',
        '如果你不是站长：可以先把要检查的内容用本地工具做（粘贴版在「robots.txt 检查」「HTTP 状态码速查」「浏览器 UA 解析」里）。'
      ].join('\n');
    }
    if (gate === 'down') {
      return [
        '后端未就绪：探测通道状态没能读到',
        L('下一步', '确认本站后端已启动（go run ./cmd/server）且网络通畅，刷新页面再点一次'),
        L('也检查一下', '后端版本是否带 portalnet 模块（没有 /portal/net/enabled 这个接口时会这样）')
      ].join('\n');
    }
    return '';
  }

  // 载入即静默探测：只在「未启用／后端没就绪」时占住结果区，正常时什么都不写（不打扰用户）；
  // 用户已经点了按钮（结果区有内容）时也不覆盖他的结果。
  function bootGate(el) {
    readEnabled().then(function (g) {
      if (g === 'ok') return;
      var o = el.querySelector('.tool-out');
      if (o && !tx(o.textContent)) H.set(el, gateText());
    }).catch(function () { /* 静默：探测本身失败不报错，等用户点按钮时再给中文提示 */ });
  }

  // 点按钮时：gate 不是 ok 就先复核一次（站长可能刚打开），仍不通就把引导写在结果区，不发探测请求浪费限流
  function withGate(el, label, run) {
    var done = busy(el, label);
    return readEnabled(gate !== 'ok').then(function (g) {
      if (g !== 'ok') { done(); H.set(el, gateText()); return; }
      return run();
    }).then(function (v) { done(); return v }, function (e) { done(); throw e });
  }

  function usageLines(extra) {
    var base = [
      sec('用量与合规'),
      L('真实出网', '这次调用由本站服务器向你填写的地址发起请求，不是浏览器本地模拟；目标站的访问日志里会留下本站出口 IP 与后端的 UA。'),
      L('只查有权限的', '自己的站点、客户书面授权代管的站点，或纯公开信息核对。不要拿它压测、批量轮询、扫内网或探测他人站点，也不要用来绕过访问控制——后端拦私网不等于你有权打别人。'),
      L('频率', '匿名接口按来源 IP 限流，每分钟 ' + LIMIT_PER_MIN + ' 次；超时、非公网地址、过大响应都会被后端拒掉。')
    ];
    return base.concat(extra || []);
  }

  /* ============================================================
   * 1. 网页 SEO 体检（服务端真实抓取）
   * ========================================================== */
  H.def('网页 SEO 体检', '开发工具', '服务端抓取一个页面，体检标题描述、OG、标题层级与图片 alt', '◎', {
    title: '网页 SEO 体检（后端真实抓取 · /portal/net/seo）',
    samples: ['https://example.com/'],
    mount: function (el) {
      el.innerHTML = '<label class="tool-lbl">页面地址 <input class="tool-in" placeholder="https://example.com/ 或你的任意一个页面" aria-label="页面地址"></label>'
        + '<div class="tool-bar"><button class="primary tool-run">抓取并体检</button><button class="tool-copy">复制结果</button></div>'
        + '<pre class="tool-out"></pre>';
      bootGate(el);

      H.bind(el, function () {
        var reqUrl = normUrl(el.querySelector('.tool-in').value, '页面地址');
        return withGate(el, '抓取中…', function () {
          H.set(el, '正在由本站服务器抓取 ' + clip(reqUrl, 120) + '\n（含一次真实出网请求，通常几秒内返回；后端超时或目标不可达会给中文原因）');
          return apiGet('/seo', { url: reqUrl }).then(function (d) { H.set(el, renderSeo(d, reqUrl)) });
        });
      });
      H.bindCopy(el);
    }
  });

  function metaLine(label, val, missing, extra) {
    return L(label, has(val) ? clip(oneLine(val), 220) + (extra || '') : '✗ 缺失（' + missing + '）');
  }

  function renderSeo(d, reqUrl) {
    d = d || {};
    var og = d.og || {};
    var hd = d.headings || {};
    var lk = d.links || {};
    var im = d.images || {};
    var h1s = Array.isArray(d.h1) ? d.h1 : [];
    var notes = Array.isArray(d.notes) ? d.notes : [];
    var out = [];

    out.push(sec('① 抓取结果'));
    out.push(L('请求地址', clip(reqUrl, 200)));
    var redirect = has(d.finalUrl) && tx(d.finalUrl) !== tx(reqUrl);
    out.push(L('最终地址', or(d.finalUrl) + (redirect ? '（与请求不同：发生了重定向，重定向由服务端跟随，最多 5 跳）' : '')));
    out.push(L('状态', or(d.status) + (has(d.statusText) ? ' ' + tx(d.statusText) : '')));
    out.push(L('耗时', num(d.ms, ' ms')));
    out.push(L('HTML 大小', fmtSize(d.htmlBytes) + (d.htmlBytes == null ? '' : '（' + d.htmlBytes + ' 字节，指后端拿到的 HTML 源码）')));

    out.push('', sec('② 元信息（缺哪个点名哪个）'));
    var miss = [];
    var check = [
      ['title', d.title, 'title', '搜索结果里的标题就来自这里，缺了引擎只能自己猜'],
      ['description', d.description, 'description', '摘要位常被留空或抓正文，建议 50-160 字符且面向点击'],
      ['canonical', d.canonical, 'canonical', '重复内容与带参数 URL 的归一化全靠它，缺失容易分散权重'],
      ['og:title', og.title, 'og:title', '分享到社交／聊天平台时的标题'],
      ['og:description', og.description, 'og:description', '分享卡片里的说明文字'],
      ['og:image', og.image, 'og:image', '分享卡片图（建议 1200×630）'],
      ['og:url', og.url, 'og:url', '分享时对外声明的规范链接']
    ];
    check.forEach(function (c) {
      out.push(metaLine(c[0], c[1], c[3]));
      if (!has(c[1])) miss.push(c[2]);
    });
    out.push(L('缺失项', miss.length ? '✗ ' + miss.length + ' 项：' + miss.join('、') : '✓ 上述 7 项都取到了'));
    out.push(L('提醒', '本行只说明源码里有没有，不判断写得好不好；title 长度与描述文案要人来看。'));

    out.push('', sec('③ 结构'));
    out.push(L('标题层级', 'h1 ' + or(hd.h1, 0) + ' 个 / h2 ' + or(hd.h2, 0) + ' 个 / h3 ' + or(hd.h3, 0) + ' 个'));
    if (h1s.length) {
      out.push(L('h1 文本', clip(h1s.map(function (x) { return oneLine(x) }).join(' ｜ '), 400)));
      if (Number(hd.h1) !== 1) {
        out.push(L('h1 建议', (Number(hd.h1) > 1 ? '多个 h1：一个页面留一个主标题更清晰，多余的降级为 h2。'
          : 'h1 计数与文本不一致或为 0：请对照源码确认（有的站点用 aria 或样式伪装标题）。')));
      }
    } else {
      out.push(L('h1 文本', '✗ 没有 h1：正文缺少主标题，抓不到页面主旨'));
    }
    out.push(L('链接', '共 ' + or(lk.total, 0) + ' 个，内部 ' + or(lk.internal, 0) + ratio(lk.internal, lk.total) + '，外部 ' + or(lk.external, 0) + ratio(lk.external, lk.total)));
    out.push(L('图片', '共 ' + or(im.total, 0) + ' 张，缺 alt ' + or(im.missingAlt, 0) + ' 张' + ratio(im.missingAlt, im.total)
      + (Number(im.missingAlt) > 0 ? '（缺 alt 对读屏软件与图片搜索都不利）' : '')));

    out.push('', sec('④ 后端提示'));
    if (notes.length) notes.forEach(function (n, i) { out.push('  ' + (i + 1) + '. ' + clip(oneLine(n), 400)) });
    else out.push('  （后端没有给出额外提示）');

    out.push('', sec('⑤ 能力边界与免责声明'));
    out.push('  · 只看 HTML 源码：后端不执行 JavaScript。SPA／客户端渲染的站点首屏源码里常常什么都没有，'
      + '这时本工具会报一堆「缺失」，那反映的是源码，不是搜索引擎渲染后的结果。');
    out.push('  · 不做性能与 Core Web Vitals：LCP／INP／CLS 需要真实浏览器渲染与田野数据，那是 Lighthouse／CrUX 的活，这里一个数字都不给。');
    out.push('  · 不判权重、不预测排名：没有外链质量、历史、索引与竞对数据，任何「SEO 得分」都是编的，本工具只报源码里读得到的事实。');
    out.push('  · robots 与 noindex 的**实际影响以搜索引擎自身的抓取为准**：这里只是把源码里声明的东西念给你听，不代表某家引擎的执行结果。');
    out.push('  · 抓到的是本站服务器视角的一次请求：出口 IP、UA、语言头与目标站的限流／地域策略都会影响结果，'
      + '换网络或换时间抓可能不同。');
    out.push('');
    usageLines([
      L('本次动作', '本站服务器向 ' + clip(originOf(reqUrl), 120) + ' 发起了一次 GET 请求并解析返回的 HTML。')
    ]).forEach(function (x) { out.push(x) });

    return out.join('\n');
  }

  /* ============================================================
   * 2. HTTP 响应检查（服务端真实 GET）
   * ========================================================== */
  H.def('HTTP 响应检查', '开发工具', '服务端发一次 GET，回状态行、全部响应头与耗时', '⇅', {
    title: 'HTTP 响应检查（后端真实 GET · /portal/net/http）',
    samples: ['https://example.com/'],
    mount: function (el) {
      el.innerHTML = '<label class="tool-lbl">目标地址 <input class="tool-in" placeholder="https://example.com/（要完整公网地址）" aria-label="目标地址"></label>'
        + '<div class="tool-bar"><button class="primary tool-run">发起检查</button><button class="tool-copy">复制结果</button></div>'
        + '<pre class="tool-out"></pre>';
      bootGate(el);

      H.bind(el, function () {
        var reqUrl = normUrl(el.querySelector('.tool-in').value, '地址');
        return withGate(el, '请求中…', function () {
          H.set(el, '正在由本站服务器请求 ' + clip(reqUrl, 140) + '\n（只发 GET、不带你的 Cookie；重定向最多跟随 5 跳）');
          return apiGet('/http', { url: reqUrl }).then(function (d) { H.set(el, renderHttp(d, reqUrl)) });
        });
      });
      H.bindCopy(el);
    }
  });

  function renderHttp(d, reqUrl) {
    d = d || {};
    var h = d.headers && typeof d.headers === 'object' ? d.headers : {};
    var names = Object.keys(h).sort(function (a, b) { return a.localeCompare(b) });
    var finalUrl = has(d.finalUrl) ? tx(d.finalUrl) : '';
    var isHttps = /^https:\/\//i.test(finalUrl || reqUrl);
    var out = [], warn = [];

    out.push(sec('① 状态行'));
    out.push(L('请求地址', clip(reqUrl, 200)));
    out.push(L('最终地址', or(d.finalUrl) + (finalUrl && tx(finalUrl) !== tx(reqUrl) ? '（发生过重定向；重定向由服务端跟随，最多 5 跳，超限后端会直接报错）' : '（没有跳转，或跳回同一地址）')));
    out.push(L('状态', or(d.status) + (has(d.statusText) ? ' ' + tx(d.statusText) : '')));
    out.push(L('耗时', num(d.ms, ' ms')));
    out.push(L('实收字节', fmtSize(d.bytes) + (d.bytes == null ? '' : '（' + d.bytes + ' 字节，只算响应体，不含请求/响应头）')));
    out.push(L('IP 版本', d.ipVersion == null ? '—' : (/^IPv[46]$/i.test(String(d.ipVersion)) ? String(d.ipVersion) : 'IPv' + d.ipVersion)));

    out.push('', sec('② 响应头（按名排序，共 ' + names.length + ' 项）'));
    if (!names.length) out.push('  （后端没有回传任何响应头，可能是代理剥掉了或接口实现有偏差）');
    names.forEach(function (n) { out.push('  ' + n + ': ' + clip(oneLine(h[n]), CLIP)) });

    out.push('', sec('③ 关键项解读'));
    out.push(L('Content-Type', or(h['content-type'], '✗ 缺失：浏览器会自行猜测类型，既影响渲染也可能带来安全风险')));
    out.push(L('Content-Length', or(h['content-length'], '（没有这个头：多半是分块传输 gzip 或流式输出，实际大小看上面的实收字节）')));
    if (has(h['content-length']) && d.bytes != null && String(h['content-length']).replace(/[^0-9]/g, '') !== String(d.bytes).replace(/[^0-9]/g, '')) {
      out.push(L('对账', 'Content-Length 与实收字节不一致：常见于 gzip／chunked 压缩传输或响应被中途截断，两者都别当成文件真实大小。'));
    }
    out.push(L('Server', or(h['server'], '（未声明）')));
    out.push(L('X-Powered-By', or(h['x-powered-by'], '（未声明，很好）')));
    out.push(L('缓存', or(h['cache-control'], '（未声明 Cache-Control：由浏览器与中间代理自行决定，容易误缓存）')));
    out.push(L('编码', or(h['content-encoding'], '（未压缩，或传输层没声明）')));

    out.push('', sec('④ 暴露与加固提示'));
    if (has(h['server']) && /[0-9]/.test(tx(h['server']))) warn.push('Server 头带出版本号：暴露组件版本等于给扫描器递线索，建议在网关／服务里去掉或只留软件名（Nginx 用 server_tokens off）。');
    if (has(h['x-powered-by'])) warn.push('X-Powered-By 暴露技术栈与版本：建议直接移除（Express 用 app.disable("x-powered-by")，其他框架在网关层剥掉）。');
    if (has(h['set-cookie'])) {
      var sc = String(h['set-cookie']).toLowerCase();
      var miss = [];
      if (sc.indexOf('secure') < 0) miss.push('Secure');
      if (sc.indexOf('httponly') < 0) miss.push('HttpOnly');
      if (sc.indexOf('samesite') < 0) miss.push('SameSite');
      warn.push(miss.length ? 'Set-Cookie 里看不到 ' + miss.join('/') + '：登录类 Cookie 建议三者齐全（多个 Cookie 合并成一串时这里可能判不准，以真实响应为准）。'
        : 'Set-Cookie 的 Secure／HttpOnly／SameSite 都能看到，符合预期。');
    }
    if (isHttps && !has(h['strict-transport-security'])) warn.push('https 站点没设 Strict-Transport-Security（HSTS）：确认全站都能走 https 后再开启，并从短 max-age 起步，别一步到位写长周期。');
    if (!has(h['x-content-type-options'])) warn.push('缺 X-Content-Type-Options: nosniff：可防浏览器 MIME 猜测带来的风险，成本很低，建议补。');
    if (!has(h['content-security-policy']) && !has(h['x-frame-options'])) warn.push('既没有 CSP 也没有 X-Frame-Options：页面可能被嵌套或注入脚本，至少先把 frame-ancestors／X-Frame-Options 定下来。');
    else if (!has(h['content-security-policy'])) warn.push('有防嵌套头但没有 CSP：CSP 需要按站点资源清单设计，先报告模式（Content-Security-Policy-Report-Only）跑一段再强制。');
    if (!has(h['referrer-policy'])) warn.push('未声明 Referrer-Policy：外链跳转时可能带上完整来源地址，建议按需设置。');
    if (!warn.length) out.push('  ✓ 常见暴露点与加固项没查出问题。');
    else warn.forEach(function (w, i) { out.push('  ' + (i + 1) + '. ' + w) });
    out.push('  清单范围：只看 Server／X-Powered-By／Set-Cookie／HSTS／nosniff／CSP／frame／Referrer-Policy 这几项常用头，不是完整安全审计，'
      + '也不检查证书链、协议版本与具体策略写得对不对。');

    out.push('', sec('⑤ 能力边界'));
    out.push('  · 只发 GET：不提交表单、不带你的登录头与 Cookie，所以需要鉴权的内部页面这里看不到真实响应（会拿到登录页或 401/403）。');
    out.push('  · 请求由后端发出：UA、Accept、Accept-Language 等都是后端设定的，与你自己浏览器的请求头不完全一致；差异本身可能改变 CDN 与 WAF 的判定。');
    out.push('  · 重定向由服务端跟随，最多 5 跳：中间各跳的具体状态看不到，只能比较请求地址与最终地址。');
    out.push('  · 不执行 JS、不加载子资源、不做性能与证书链分析，也不测 TLS 协议版本；证书有问题时后端直接报错。');
    out.push('  · 响应体有限，超大文件只统计实际读取到的字节数（见实收字节），不等于目标文件真实大小。');
    out.push('');
    usageLines([
      L('特别要求', '不要拿它探测内网地址或他人站点。后端确实拦了私网、环回、链路本地与云元数据地址，但那是护栏，不是许可：'
        + '对没有授权的地址反复请求，可能构成未授权访问或骚扰，责任在使用者。')
    ]).forEach(function (x) { out.push(x) });

    return out.join('\n');
  }

  /* ============================================================
   * 3. robots.txt 远程检查（服务端拉取 + 本地解析）
   * ========================================================== */
  function parseRobots(body) {
    var groups = [], sitemaps = [], junk = [], cur = null;
    String(body == null ? '' : body).split(/\r?\n/).forEach(function (line, i) {
      var s = line.replace(/#.*$/, '').trim();
      if (!s) return;
      var m = s.match(/^([A-Za-z][A-Za-z0-9_-]*)\s*[:=]\s*(.*)$/);
      if (!m) { if (junk.length < 8) junk.push('第 ' + (i + 1) + ' 行「' + clip(oneLine(line), 60) + '」不是「指令: 值」写法，已忽略'); return }
      var k = m[1].toLowerCase(), v = tx(m[2]);
      if (k === 'sitemap') { sitemaps.push({ v: v, line: i + 1 }); return }
      if (k === 'user-agent') {
        if (!cur || cur.rules.length || cur.delay != null || cur.others.length) {
          cur = { ua: v || '*', uaLine: i + 1, rules: [], delay: null, others: [] };
          groups.push(cur);
        } else cur.ua = (cur.ua ? cur.ua + ' / ' : '') + (v || '*');
        return;
      }
      if (!cur) { if (junk.length < 8) junk.push('第 ' + (i + 1) + ' 行的 ' + k + ' 出现在任何 User-agent 组之前，已忽略'); return }
      if (k === 'crawl-delay') { cur.delay = v; return }
      if (k === 'allow' || k === 'disallow') { cur.rules.push({ allow: k === 'allow', path: v, line: i + 1 }); return }
      if (cur.others.length < 12) cur.others.push(k + ': ' + clip(v, 60) + '（第 ' + (i + 1) + ' 行）');
    });
    return { groups: groups, sitemaps: sitemaps, junk: junk };
  }

  function ruleRe(p) {
    var end = /\$$/.test(p), body = p.slice(0, -1);
    var esc = body.split('*').map(function (seg) { return seg.replace(/[.+?^${}()|[\]\\]/g, '\\$&') }).join('.*');
    return new RegExp('^' + esc + (end ? '$' : ''));
  }
  function matchPath(group, path) {
    var hit = null;
    (group ? group.rules : []).forEach(function (r) {
      if (!r.path) return;                       // Disallow:（空值）在通用语义里是「全部允许」
      try { if (ruleRe(r.path).test(path)) { if (!hit || r.path.length >= hit.path.length) hit = r } } catch (e) { }
    });
    return hit;
  }
  function starGroup(parsed) {
    var hit = null;
    parsed.groups.forEach(function (g) {
      String(g.ua).split('/').forEach(function (u) {
        if (tx(u) === '*') hit = hit || g;
      });
    });
    return hit;
  }
  function pathOf(href) { try { return new URL(href).pathname } catch (e) { return '/' } }
  function normPath(v) {
    var s = has(v) ? tx(v) : '';
    if (!s) return '/';
    if (/^https?:\/\//i.test(s)) return pathOf(s);
    if (/\s/.test(s)) throw new Error('待检查路径里不要有空格：填 /admin/ 这样的路径即可');
    return s.charAt(0) === '/' ? s : '/' + s;
  }

  H.def('robots.txt 远程检查', '开发工具', '服务端拉取目标站 robots.txt，本地解析规则与通配生效结果', '⚑', {
    title: 'robots.txt 远程检查（后端抓取 + 本地解析 · /portal/net/robots）',
    samples: ['https://example.com/', '/admin/'],
    mount: function (el) {
      el.innerHTML = '<label class="tool-lbl">站点地址 <input class="tool-in" placeholder="https://example.com（填首页或任意页面都行，本工具抓它的 /robots.txt）" aria-label="站点地址"></label>'
        + '<label class="tool-lbl">待检查路径 <input class="tool-in" placeholder="可选，如 /admin/secret.html；留空只列规则" aria-label="待检查路径"></label>'
        + '<div class="tool-bar"><button class="primary tool-run">拉取并解析</button><button class="tool-copy">复制完整结果</button></div>'
        + '<pre class="tool-out"></pre>';
      bootGate(el);

      var lastFull = '';
      H.bind(el, function () {
        var ins = el.querySelectorAll('input.tool-in');
        var reqUrl = normUrl(ins[0].value, '站点地址');
        var want = normPath(ins[1].value);
        return withGate(el, '拉取中…', function () {
          H.set(el, '正在请本站服务器取回 ' + clip(originOf(reqUrl), 120) + ' 的 robots.txt\n（原文最多回传 64 KB，规则解析全部在这个页面本地完成）');
          return apiGet('/robots', { url: reqUrl }).then(function (d) {
            var r = renderRobots(d, reqUrl, want);
            lastFull = r.full;
            H.set(el, r.shown);
          });
        });
      });
      // 原文可能远超显示上限：复制给完整结果，显示只截断，避免用户以为「内容就这么长」
      H.bindCopy(el, function () { return lastFull || (el.querySelector('.tool-out').textContent || '') });
    }
  });

  function renderRobots(d, reqUrl, wantPath) {
    d = d || {};
    var body = d.body == null ? '' : String(d.body);
    var finalUrl = has(d.finalUrl) ? tx(d.finalUrl) : '';
    var origin = originOf(finalUrl || reqUrl);
    var exists = d.exists === true;
    var st = Number(d.status);
    var parsed = parseRobots(body);
    var star = starGroup(parsed);
    var head = [], out = [], full = [];

    var moved = !!finalUrl && originOf(finalUrl) !== originOf(reqUrl);
    head.push(sec('① 拉取结果'));
    head.push(L('你填的地址', clip(reqUrl, 200)));
    head.push(L('站点根', clip(origin, 200) + '（robots.txt 约定放在站点根；真正抓的是哪一条以下一行为准）'));
    head.push(L('实际地址', or(d.finalUrl) + (finalUrl
      ? (moved ? '（与请求不同源：后端跟随了跨站重定向，下面解析的是重定向之后的文件）'
        : '（与请求同源；路径落到 /robots.txt 是本工具的预期补全，不代表发生过跳转）')
      : '（后端没回 finalUrl，下面只能按你填的地址解释）')));
    head.push(L('状态', or(d.status) + (isNaN(st) ? '' : st === 200 ? '（存在并返回内容）'
      : st === 404 ? '（文件不存在）'
      : st === 403 ? '（禁止访问／被 WAF 或权限规则拦下）'
      : st >= 300 && st < 400 ? '（重定向没能定住）'
      : st >= 500 ? '（目标站服务端错误）' : '')));
    head.push(L('是否存在', exists ? '✓ 存在' : '✗ 不存在／不可读（后端给的 exists=false；404 与 403 都归到这里，具体看上面的状态码）'));
    head.push(L('原文长度', body.length + ' 字符'
      + (H.bytes ? '（UTF-8 约 ' + fmtSize(H.bytes(body).length) + '）' : '')
      + (body.length ? '' : '（空）')));
    head.push(L('截断', d.truncated === true ? '⚠ 是：robots.txt 超过 64 KB 已被后端截断，下面的解析结果可能不完整（正常的 robots.txt 不该这么大）' : '否'));
    head.push(L('耗时', num(d.ms, ' ms')));

    if (!exists || !body.length) {
      head.push('', '这一步的含义（如实说明，不做保证）：');
      if (!exists) {
        head.push('  · 没有 robots.txt ＝ 没有声明任何抓取限制：常规理解下，通用爬虫可以请求全站可匿名访问的路径。');
        head.push('  · 404 与 403 都显示为「不存在／不可读」：403 往往是 WAF、CDN 或目录权限拦住了爬虫，也可能是反爬策略，'
          + '这时引擎各自的容忍度不同，请到对应搜索引擎的控制台看抓取记录确认。');
        head.push('  · 文件不存在不代表安全：需要保密的路径必须靠鉴权与访问控制保护，robots 只是给爬虫的建议，'
          + '已经被收录的 URL 光加 robots 也撤不下来。');
      } else {
        head.push('  · 文件存在但内容为空：等同于没有抓取限制。');
      }
    }

    head.push('', sec('② 规则组（本页本地解析，共 ' + parsed.groups.length + ' 组）'));
    if (!parsed.groups.length) head.push(exists && body.length ? '  ✗ 原文里没有任何 User-agent 组，规则无法成组解析（见下面的原文）' : '  （没有可解析的内容）');
    parsed.groups.forEach(function (g, i) {
      head.push('  组 ' + (i + 1) + '　User-agent: ' + clip(g.ua, 120) + '（第 ' + g.uaLine + ' 行）');
      if (!g.rules.length) head.push('        （该组没有 Allow/Disallow 规则：默认不限制路径）');
      g.rules.forEach(function (r) {
        head.push('        ' + (r.allow ? 'Allow' : 'Disallow') + ': ' + (r.path === '' ? '（空值＝允许全部）' : clip(r.path, 200)) + '　第 ' + r.line + ' 行');
      });
      if (g.delay != null) head.push('        Crawl-delay: ' + g.delay + '（并非所有引擎都遵守，见第 ⑥ 段）');
      if (g.others.length) head.push('        其他指令：' + g.others.join('　'));
    });
    if (parsed.sitemaps.length) {
      head.push('', L('Sitemap 声明', parsed.sitemaps.length + ' 条'));
      parsed.sitemaps.forEach(function (s) { head.push('  · ' + clip(s.v, 200) + '（第 ' + s.line + ' 行）') });
      head.push(L('提醒', '声明了 Sitemap 不等于已提交：到各引擎控制台核对收录，本工具不去抓 sitemap 内容。'));
    } else if (exists && body.length) {
      head.push('', L('Sitemap 声明', '（原文里没有 Sitemap: 行）'));
    }
    if (parsed.junk.length) {
      head.push('', L('无法识别的行', parsed.junk.length + ' 条（真实站点的 robots 里很常见，本工具只忽略不猜）'));
      parsed.junk.forEach(function (j) { head.push('  · ' + j) });
    }

    head.push('', sec('③ 命中 User-agent: * 的规则'));
    if (!parsed.groups.length || !body.length) head.push('  （没有可判定的规则组）');
    else if (!star) head.push('  · 原文里没有 User-agent: * 这一组：'
      + '对不点名自己的通用爬虫而言，没有显式限制，按默认允许理解；但请确认是否本来就只针对 Googlebot／Bingbot 等具名爬虫设过规则。');
    else {
      star.rules.forEach(function (r) {
        head.push('  · ' + (r.allow ? 'Allow' : 'Disallow') + ': ' + (r.path === '' ? '（空值＝允许全部）' : clip(r.path, 200)) + '　第 ' + r.line + ' 行');
      });
      if (star.delay != null) head.push('  · Crawl-delay: ' + star.delay);
      var allHit = matchPath(star, '/');
      head.push(L('是否完全禁止', allHit && !allHit.allow && tx(allHit.path) === '/'
        ? '✗ 是：命中 Disallow: /，对 User-agent: * 而言整站都不该抓'
        : allHit && !allHit.allow ? '✗ 根路径被 ' + clip(allHit.path, 120) + ' 这条 Disallow 覆盖（第 ' + allHit.line + ' 行）'
        : '✓ 否：根路径未被 Disallow 命中（未被限制，或限制只覆盖更深的子路径）'));
    }

    out = head.slice();
    out.push('', sec('④ 路径判定（按 User-agent: * ，多条命中取最长路径优先）'));
    out.push(L('待检查路径', wantPath || '/'));
    if (!body.length) out.push('  （没有原文可判，跳过）');
    else if (!star) out.push('  · 没有 * 组，无法判定：请对照第 ② 段里具名组的规则自己看，或告诉我要按哪个 User-agent 判定。');
    else {
      var hit = matchPath(star, wantPath);
      out.push(L('判定', !hit ? '✓ 未被任何规则命中 → 允许抓取'
        : (hit.allow ? '✓ 允许（命中 Allow: ' + clip(hit.path, 120) + '，第 ' + hit.line + ' 行）'
          : '✗ 禁止（命中 Disallow: ' + clip(hit.path, 120) + '，第 ' + hit.line + ' 行）')));
    }

    var shownBody = body.length > RAW_CLIP ? body.slice(0, RAW_CLIP) : body;
    var shownLines = shownBody.split(/\r?\n/).length;
    var totalLines = body.split(/\r?\n/).length;
    // 这三串要先固定下来：下面「完整版」要靠 indexOf 定位替换原文段，标题写成即时拼接会永远匹配不上，
    // 结果就是「显示截断了、复制也只剩截断内容」——那等于骗人。
    var H_RAW = sec('⑤ 原文（显示前 ' + RAW_CLIP + ' 字符，完整原文请用「复制完整结果」）');
    var H_RAW_FULL = sec('⑤ 原文（完整 ' + body.length + ' 字符）');
    var H_CAP = sec('⑥ 能力边界与免责');

    out.push('', H_RAW);
    out.push(shownBody === '' ? '  （没有原文）' : shownBody);
    if (body.length > RAW_CLIP) {
      out.push('', '…… 此处省略 ' + (totalLines - shownLines) + ' 行 / ' + (body.length - RAW_CLIP) + ' 字符，复制按钮给完整内容。');
    }

    out.push('', H_CAP);
    out.push('  · 本工具只做语法解析与最长前缀判定，不替你判断各家搜索引擎的实际执行差异：'
      + 'Crawl-delay 这类指令并非所有引擎都遵守（例如 Bing 一类的实现会忽略它），Google 的 allow/disallow 优先级也有其自身规则；'
      + '**本工具不保证各家引擎行为一致**，结论请以对应引擎官方文档与实际抓取记录为准。');
    out.push('  · 抓取用的是本站服务器与后端的 UA：有的站点按 UA 区分对待，给后端的内容可能和给 Googlebot 的不一样；'
      + '需要爬虫视角请用引擎控制台自己的 robots 测试工具。');
    out.push('  · 只判定 User-agent: * 这一组：具名爬虫（Googlebot、Bingbot、Bytespider 之类）的规则在第 ② 段列着，需要自己按组判断。');
    out.push('  · 原文超过 64 KB 会被后端截断，截断后的解析可能漏规则（第 ① 段的「截断」会告诉你有没有发生）。');
    out.push('  · robots.txt 不是访问控制：文件里写明的路径依然能被直接请求，敏感内容请上鉴权；'
      + '而且把敏感目录写进公开的 robots 等于对外公告。');
    out.push('  · 404 与 403 一律归为「不存在／不可读」，第 ① 段的状态码是唯一线索，本工具不去猜原因。');
    out.push('');
    usageLines([
      L('本次动作', '本站服务器为 ' + clip(origin, 120) + ' 真实取了一次 robots.txt；规则解析全在浏览器本地完成，不会为同一个站点再补第二次请求。')
    ]).forEach(function (x) { out.push(x) });

    full = out.join('\n');
    if (body.length > RAW_CLIP) {
      // 完整版把「截断的原文段」整块换成完整原文，其余段落保持一致：显示可以截断，复制绝不能截断
      var idx = full.indexOf(H_RAW);
      var tailIdx = idx >= 0 ? full.indexOf(H_CAP, idx) : -1;
      if (idx >= 0 && tailIdx > idx) {
        full = full.slice(0, idx) + H_RAW_FULL + '\n' + body + '\n\n' + full.slice(tailIdx);
      } else {
        full += '\n\n' + sec('⑤ 原文（完整 ' + body.length + ' 字符，接在末尾）') + '\n' + body;
      }
    }
    return { shown: out.join('\n'), full: full };
  }

  /* ============================================================
   * 4. DNS 记录查询（后端系统解析器）
   * ========================================================== */
  var DNS_TYPES = [
    ['a', 'A', 'IPv4 地址'],
    ['aaaa', 'AAAA', 'IPv6 地址'],
    ['mx', 'MX', '邮件服务器'],
    ['txt', 'TXT', 'SPF／验证文本'],
    ['ns', 'NS', '权威服务器'],
    ['cname', 'CNAME', '别名']
  ];

  H.def('DNS 记录查询', '开发工具', '服务端解析主机名，按类型列出 A／AAAA／MX／TXT／NS／CNAME', '⌬', {
    title: 'DNS 记录查询（后端系统解析器 · /portal/net/dns）',
    samples: ['example.com'],
    mount: function (el) {
      var opts = DNS_TYPES.map(function (t) {
        return '<option value="' + t[0] + '" selected>' + t[1] + '（' + t[2] + '）</option>';
      }).join('');
      el.innerHTML = '<label class="tool-lbl">主机名 <input class="tool-in" placeholder="www.example.com（不要带协议头与路径）" aria-label="主机名"></label>'
        + '<div class="tool-bar"><label class="tool-lbl">记录类型（可多选） <select class="tool-sel" multiple size="6" aria-label="记录类型">' + opts + '</select></label>'
        + '<button class="primary tool-run">查询</button><button class="tool-copy">复制结果</button></div>'
        + '<pre class="tool-out"></pre>';
      bootGate(el);

      H.bind(el, function () {
        var host = normHost(el.querySelector('.tool-in').value);
        var sel = el.querySelector('.tool-sel');
        var picked = [];
        Array.prototype.forEach.call(sel.options, function (o) { if (o.selected) picked.push(o.value) });
        if (!picked.length) throw new Error('至少勾选一种记录类型：一个都没勾就没有可查的东西（A 与 MX 是最常用的两项）');
        return withGate(el, '查询中…', function () {
          H.set(el, '正在由本站服务器解析 ' + clip(host, 120) + '\n（走后端所在主机的系统解析器：结果是它的递归 DNS 给的，可能和你本机不同）');
          return apiGet('/dns', { host: host, types: picked.join(',') }).then(function (d) {
            H.set(el, renderDns(d, host, picked));
          });
        });
      });
      H.bindCopy(el);
    }
  });

  function mxExplain(v) {
    var s = tx(v), m = s.match(/^(\d+)\s+(.*)$/);
    return m ? '优先级 ' + m[1] + ' → ' + clip(m[2], 200) : clip(s, 220);
  }

  function renderDns(d, host, picked) {
    d = d || {};
    var rec = d.records && typeof d.records === 'object' ? d.records : {};
    var errs = d.errors && typeof d.errors === 'object' ? d.errors : {};
    var out = [], total = 0;
    var want = DNS_TYPES.filter(function (t) { return picked.indexOf(t[0]) >= 0 });

    out.push(sec('① 查询'));
    out.push(L('主机名', clip(tx(d.host) || host, 200)));
    out.push(L('记录类型', want.map(function (t) { return t[1] }).join('、')));
    out.push(L('耗时', num(d.ms, ' ms')));

    out.push('', sec('② 记录'));
    want.forEach(function (t) {
      var vals = list(t[1]);
      total += vals.length;
      out.push('  ' + t[1] + '　' + t[2] + '（' + vals.length + ' 条）');
      if (!vals.length) {
        out.push('    （没有该类型的应答）');
        return;
      }
      vals.forEach(function (v, i) {
        var s = v == null ? '' : String(v);
        out.push('    ' + (i + 1) + '. ' + (t[1] === 'MX' ? mxExplain(s) : (t[1] === 'TXT' ? clip(oneLine(s), 400) : clip(oneLine(s), 220))));
      });
    });
    out.push('', L('合计', total + ' 条记录'));

    var errKeys = Object.keys(errs);
    var pickedUpper = want.map(function (t) { return t[1] });
    var stray = errKeys.filter(function (k) { return pickedUpper.indexOf(k.toUpperCase()) < 0 });
    var mine = errKeys.filter(function (k) { return pickedUpper.indexOf(k.toUpperCase()) >= 0 });
    out.push('', sec('③ 查询失败的类型'));
    if (!mine.length) out.push('  ✓ 勾选的 ' + pickedUpper.join('/') + ' 都没报错（第 ② 段的「0 条」是没记录，不是失败）');
    else mine.forEach(function (k) { out.push('  ✗ ' + k + ' 查询失败：' + clip(oneLine(errs[k]), 300)) });
    if (stray.length) {
      out.push(L('顺带一提', '后端还回了没勾选类型的错误（' + stray.join('、') + '），本工具按勾选范围不展开：'
        + '这通常说明后端对所有类型统一查了一遍，勾选只影响下面的记录清单。'));
    }

    out.push('', sec('④ 怎么读这些结果'));
    // 后端可能顺带回传没勾选的类型：解读只讲用户勾过的那几类，否则会说些「没查过的东西」
    function wantType(k) { return want.some(function (t) { return t[1] === k }) }
    // 契约里 records 的键是大写类型名；后端哪天回成小写也不该显示成「0 条」这种假结论
    function list(key) {
      var v = rec[key];
      if (!Array.isArray(v)) v = rec[key.toLowerCase()];
      return Array.isArray(v) ? v : [];
    }
    var aList = list('A'), aaaa = list('AAAA'), ns = list('NS'), cname = list('CNAME'), mx = list('MX');
    if (wantType('A') && aList.length > 1) out.push('  · A 有 ' + aList.length + ' 条：常见于负载均衡、多机房或 CDN，同一时刻不同递归器／不同地域拿到的顺序与内容可能不同，别把它当成「解析不稳定」。');
    if (wantType('AAAA') && !aaaa.length) out.push('  · 勾了 AAAA 但一条没有：这个主机名大概率没配 IPv6（也可能是后端那台机器的解析链路拿不到），要定论请去权威侧确认。');
    if (wantType('CNAME') && wantType('A') && cname.length && aList.length) out.push('  · 同时列出 CNAME 与 A：通常是解析器沿别名链取到了最终地址，并不代表区文件真这么写；权威侧一般不允许 CNAME 与其他记录共存。');
    if (wantType('MX') && mx.length) out.push('  · MX 前面的数字是优先级，越小越优先；同一优先级多条属于并列投递。这里不测试这些邮件服务器是否真的可达。');
    if (wantType('NS') && ns.length) out.push('  · NS 列出的是该域的权威服务器：要拿权威应答，请直接向它提问，例如 dig @' + clip(oneLine(String(ns[0])).replace(/\s.*$/, ''), 60) + ' ' + clip(host, 60) + ' A（本工具不做这一步）。');
    if (wantType('TXT') && !list('TXT').length) out.push('  · TXT 为 0 条：SPF／域名验证之类的记录通常挂在裸域而不是 www 这类子域，换个主机名再查一次。');

    out.push('', sec('⑤ 能力边界'));
    out.push('  · 走后端所在主机的系统解析器：结果由那台机器的 /etc 解析配置（hosts、nsswitch、resolv.conf）、它的递归 DNS 与缓存决定，'
      + '**不等于权威应答**。排查线上问题时以 NS 给出的权威结果为准。');
    out.push('  · 不能指定 DNS 服务器、不能强制走 TCP、不做 DNSSEC 校验，也拿不到 TTL（契约里没有这个字段）。');
    out.push('  · 不做 GeoDNS 多出口对比：想知道「北京和广州解析到不同 IP」这类问题，需要多个探测点，这里只给你一个出口的视角。');
    out.push('  · 后端与你的网络位置不同，本站服务器可能被目标 DNS 限流或视图化，导致这里查不到而你本机能查到（反之也一样）。');
    out.push('  · 出错的具体原因（不存在、无该类记录、超时、被拒）由后端给出中文说明，粒度取决于它的解析器能不能分辨，本工具不额外推断。');
    out.push('');
    usageLines([
      L('本次动作', '本站服务器向它配置的 DNS 查询了 ' + clip(host, 120) + '，不会向目标主机发起连接。查询本身无害，'
        + '但请不要拿它批量枚举域名或子域名——那是扫描行为，接口也会先被限流打断。')
    ]).forEach(function (x) { out.push(x) });

    return out.join('\n');
  }
})();
