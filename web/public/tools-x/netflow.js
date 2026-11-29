/* NexTools 门户 · 分组「流式与链接」（TOOLS.md ㉙ SSE 在线调试 / ⑦ 批量短链与 URL 解析 / ㉑ 可分享结果页）
 *
 * 3 个工具：
 *   1) SSE 流式调试         —— 浏览器原生 fetch + ReadableStream 直连用户填的地址，本地逐帧解析 SSE。
 *                              不经本站后端、不引第三方 SDK；跨域能不能读只取决于目标站的 CORS。
 *   2) 批量 URL 解析与拆分   —— 纯本地 new URL()，逐条解析 + 同源判定 + 伪协议识别；非法地址逐条点名，不整批失败。
 *   3) 分享短链（存到本站）   —— 唯一走后端的一组接口，契约由后端定死，前端不改：
 *        POST /api/v1/portal/share          body {kind:'url'|'result', payload:string, tool?:string}
 *        GET  /api/v1/portal/share/<code>   → data {kind,payload,tool,hits,createdAt}
 *        成功 {code:0,message:'ok',data:{code,shareUrl,pageUrl,hits,createdAt}}；失败 {code:非0,message:"中文"} + 4xx/5xx。
 *
 * 与既有工具不重复：srvnet.js 的「HTTP 响应检查」是一次性 GET，本文件看的是持续流的分帧与间隔；
 * 内联「URL 解析」只解一个地址，本文件是批量 + 同源 + 参数原值/解码值并呈；门户自带的「分享链接」按钮把内容写进
 * query（?d=base64url），本工具是存到本站数据库的短码，两者机制与风险都不同，结果里都写清了。
 *
 * 输出全部走 H.set（textContent）与 input.value，不拼 HTML，没有注入面；除工具 3 外不发任何请求；
 * 不新增常驻定时器：接收期间只有一个总时长兜底 timeout 与 leaveGuard 的 500ms 轮询，均在 free() 里清掉。
 */
(function () {
  var H = window.__nexH;
  if (!H) return;

  /* ---------- 显示层与生命周期（与本仓其他分组同一口径） ---------- */
  function sec(t) { return '【' + t + '】' }
  function L(k, v) { return '  ' + k + ': ' + v }
  function has(v) { return v != null && String(v).trim() !== '' }
  function or(v, alt) { return has(v) ? String(v) : (alt == null ? '—' : alt) }
  function clip(s, n) {
    s = s == null ? '' : String(s);
    if (s.length <= (n || 200)) return s;
    return s.slice(0, n || 200) + '…（截断显示，原长 ' + s.length + ' 字符）';
  }
  function oneLine(s) { return String(s == null ? '' : s).replace(/\s+/g, ' ').trim() }
  function fmtSize(b) {
    if (b == null || isNaN(Number(b))) return '—';
    b = Number(b);
    return b >= 1048576 ? (b / 1048576).toFixed(2) + ' MB' : b >= 1024 ? (b / 1024).toFixed(1) + ' KB' : Math.round(b) + ' B';
  }
  function fmtMs(ms) {
    if (ms == null || isNaN(Number(ms))) return '—';
    ms = Number(ms);
    return ms < 1000 ? ms + ' ms' : ms < 60000 ? (ms / 1000).toFixed(2) + ' s' : Math.floor(ms / 60000) + ' 分 ' + ((ms % 60000) / 1000).toFixed(1) + ' 秒';
  }
  function detached(el) { return !document.body || !document.body.contains(el) }
  // 照 media2.js 的做法：只在流活着时轮询「是否已离开本工具」，离开即中止并把 pagehide 监听一起摘掉
  function leaveGuard(el, stop) {
    var ctl = window.AbortController ? new AbortController() : null;
    function close() { clearInterval(t); if (ctl) { try { ctl.abort() } catch (e) { } } }
    var t = setInterval(function () { if (detached(el)) { close(); try { stop() } catch (e) { } } }, 500);
    window.addEventListener('pagehide', function () { close(); try { stop() } catch (e) { } }, ctl ? { signal: ctl.signal } : { once: true });
    return close;
  }
  function busy(el, label) {
    var b = el.querySelector('.tool-run');
    if (!b) return function () { };
    var old = b.textContent;
    b.disabled = true; b.textContent = label || '处理中…';
    return function () { b.disabled = false; b.textContent = old };
  }
  // 剪贴板在 http 非安全上下文里根本不存在，而 writeText 在 https 下也可能被权限策略拒绝：两条路都要有兜底
  function copyBtn(btn, text, done) {
    if (!text) { if (window.toast) toast('这一项还没有内容可复制'); return }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { done(); }, function () { legacyCopy(btn, text, done) });
    } else legacyCopy(btn, text, done);
  }
  function legacyCopy(btn, text, done) {
    var ta = document.createElement('textarea');
    ta.value = text; ta.style.position = 'fixed'; ta.style.top = '0'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.focus(); ta.select();
    var ok = false;
    try { ok = document.execCommand('copy') } catch (e) { ok = false }
    if (ok) { document.body.removeChild(ta); done(); return }
    // 连 execCommand 都不给用（http 且被策略拦）：把内容摊在页面上选中，让用户自己 Ctrl/⌘+C，不谎报成功
    ta.style.position = 'static'; ta.style.opacity = '1'; ta.style.width = '100%';
    if (btn && btn.parentNode) btn.parentNode.insertBefore(ta, btn.nextSibling);
    ta.select();
    if (window.toast) toast('浏览器不让脚本写剪贴板（http 非安全上下文常见）：内容已选中，请按 Ctrl/⌘+C');
  }

  /* =====================================================================
   * ① SSE 帧解析器（纯逻辑，mount 与自测共用；不碰 DOM、不发请求）
   * 按 WHATWG「interpreting an event stream」：
   *   · 行终止符三选一 \r\n / \n / \r；chunk 末尾的半截 \r 必须等下一块才能判定，不能提前当结束符
   *   · 冒号开头 = 注释行（服务端心跳），整行丢弃
   *   · field:value 只去掉值里的**一个**前导空格（data 值自带缩进是合法的）
   *   · 没有冒号的整行是字段名，值为空串
   *   · 空行 = 一帧结束并派发；data 缓冲为空时按规范不派发（只清掉事件名）
   *   · id 含 U+0000 时忽略；id 一旦设定就沿用，下一帧不写也带着它
   *   · retry 只在值全是十进制数字时生效
   *   · 多字节字符被切在两个 chunk 中间时用 stream:true 续上，不产生乱码
   * ===================================================================== */
  function createSseParser(opt) {
    opt = opt || {};
    var dec = new TextDecoder('utf-8', { fatal: false });
    var t0 = opt.t0 || Date.now();
    var pending = '';
    var st = {
      events: [], chunks: 0, bytesIn: 0, firstByteMs: null,
      comments: 0, unknownFields: 0, noColonFields: 0, dataLines: 0, frames: 0, idsSeen: 0, retrySets: 0,
      lastEventId: opt.lastEventId || '', retryMs: null,
      eventType: '', dataBuf: '', hasData: false,
      bom: false, tail: '', tailDispatched: false, finished: false
    };

    function dispatch(truncated) {
      if (!st.hasData) { st.eventType = ''; return null }
      var data = st.dataBuf;
      if (data.slice(-1) === '\n') data = data.slice(0, -1);   // 去掉每行 data 补上的那一个换行
      st.frames++;
      var ev = {
        n: st.events.length + 1, at: Date.now() - t0,
        type: st.eventType || '', id: st.lastEventId,
        data: data, bytes: H.bytes(data).length, truncated: !!truncated
      };
      st.events.push(ev);
      st.hasData = false; st.dataBuf = ''; st.eventType = '';
      if (truncated) st.tailDispatched = true;
      if (typeof opt.onEvent === 'function') { try { opt.onEvent(ev, st) } catch (e) { } }
      return ev;
    }

    function processLine(line) {
      if (line === '') { dispatch(false); return }
      if (line.charAt(0) === ':') { st.comments++; return }
      var i = line.indexOf(':'), field, value;
      if (i < 0) { field = line; value = ''; st.noColonFields++ }
      else {
        field = line.slice(0, i); value = line.slice(i + 1);
        if (value.slice(0, 1) === ' ') value = value.slice(1);
      }
      if (field === 'data') { st.hasData = true; st.dataBuf += value + '\n'; st.dataLines++ }
      else if (field === 'event') { st.eventType = value }
      else if (field === 'id') { if (value.indexOf('\u0000') < 0) { st.lastEventId = value; st.idsSeen++ } }
      else if (field === 'retry') { if (/^[0-9]+$/.test(value)) { st.retryMs = Number(value); st.retrySets++ } }
      else st.unknownFields++;
    }

    // 只消费「已被换行符终止」的整行，末尾半截留在 pending 里等下一 chunk
    function drain(final) {
      var p = 0, i = 0, n = pending.length;
      while (i < n) {
        var c = pending.charCodeAt(i);
        if (c === 10) { processLine(pending.slice(p, i)); p = i + 1; i = p; continue }
        if (c === 13) {
          if (i + 1 >= n) {
            if (!final) break;                                  // 可能是 "…\r" + "\n…"：不猜，等下一块
            processLine(pending.slice(p, i)); p = i + 1; i = n; continue;
          }
          processLine(pending.slice(p, i));
          p = pending.charCodeAt(i + 1) === 10 ? i + 2 : i + 1;
          i = p; continue;
        }
        i++;
      }
      pending = pending.slice(p);
    }

    return {
      state: st,
      push: function (chunk) {
        var u8 = (typeof chunk === 'string') ? H.bytes(chunk) : chunk;
        st.chunks++; st.bytesIn += u8.length;
        if (st.firstByteMs == null) st.firstByteMs = Date.now() - t0;
        var s;
        try { s = dec.decode(u8, { stream: true }) } catch (e) { s = dec.decode(u8) }
        if (!st.bom && s.slice(0, 1) === '\uFEFF') s = s.slice(1);
        st.bom = true;
        pending += s;
        drain(false);
      },
      // 收尾（流结束或被中止后调用，幂等）：末尾未终止的行按「宽松」口径处理并在事件上打标记，不静默丢弃
      finish: function () {
        if (st.finished) return st;
        drain(true);
        if (pending) { st.tail = pending; processLine(pending); pending = '' }
        if (st.hasData) dispatch(true);
        st.finished = true;
        return st;
      }
    };
  }

  function sseIntervals(st) {
    var ev = st.events, out = { avg: null, max: null, maxAt: null };
    if (ev.length < 2) return out;
    var sum = 0, max = -1, maxAt = null;
    for (var i = 1; i < ev.length; i++) {
      var d = ev[i].at - ev[i - 1].at;
      sum += d;
      if (d > max) { max = d; maxAt = ev[i].n }
    }
    out.avg = Math.round(sum / (ev.length - 1));
    out.max = max; out.maxAt = maxAt;
    return out;
  }

  function lastJsonEvent(st) {
    for (var i = st.events.length - 1; i >= 0; i--) {
      var d = st.events[i].data;
      if (!has(d)) continue;
      try {
        var j = JSON.parse(String(d).trim());
        if (j && typeof j === 'object') return { ev: st.events[i], obj: j };
      } catch (e) { }
    }
    return null;
  }

  var FORBIDDEN_HDRS = ['cookie', 'set-cookie', 'origin', 'host', 'referer', 'content-length', 'date', 'connection', 'upgrade', 'proxy-authorization', 'te', 'sec-websocket-key', 'sec-websocket-version'];

  function parseHdrLines(txt) {
    var map = {}, bad = [];
    String(txt || '').split('\n').forEach(function (ln) {
      ln = String(ln).replace(/\r$/, '');
      var t = ln.trim();
      if (!t || t.charAt(0) === '#') return;
      var i = t.indexOf(':');
      if (i <= 0) { bad.push(clip(t, 60)); return }
      var k = t.slice(0, i).trim(), v = t.slice(i + 1).trim();
      if (!/^[!#$%&'*+\-.^_`|~0-9A-Za-z]+$/.test(k)) { bad.push(clip(k, 40)); return }
      map[k] = v;
    });
    return { map: map, bad: bad };
  }

  function renderSse(st, meta, phase) {
    st = st || { events: [] };
    var iv = sseIntervals(st), ev = st.events || [], out = [];
    var truncated = !!st.tailDispatched || !!st.tail || !meta.closed || !!meta.limit || phase !== 'live';

    out.push(sec('① 结论'));
    if (phase === 'error') out.push('  ✗ ' + oneLine(meta.note));
    else if (phase !== 'live') out.push('  ' + (meta.note || '流已结束') + '：共 ' + ev.length + ' 个事件、' + st.bytesIn + ' 字节。');
    else out.push('  正在接收（原生 fetch 流式读取，已收 ' + ev.length + ' 个事件、' + (st.bytesIn || 0) + ' 字节）…');

    out.push('', sec('② 会话概况'));
    out.push(L('接口', clip(meta.url, 180)));
    out.push(L('方法', meta.method === 'POST' ? 'POST（请求体 ' + H.bytes(meta.body || '').length + ' 字节）' : 'GET'));
    out.push(L('响应状态', meta.status ? meta.status + (meta.statusText ? ' ' + meta.statusText : '') + '　content-type: ' + or(meta.contentType, '未声明') : '—（还没拿到响应头）'));
    out.push(L('事件数', ev.length + '（派发 ' + (st.frames || 0) + ' 次，data 行共 ' + (st.dataLines || 0) + ' 行）'));
    out.push(L('接收字节', (st.bytesIn || 0) + ' 字节（' + fmtSize(st.bytesIn || 0) + '，' + (st.chunks || 0) + ' 个数据块；只算响应体，不含头）'));
    out.push(L('首字节耗时', fmtMs(st.firstByteMs) + '（发起请求 → 拿到第一个数据块）'));
    out.push(L('末事件时间', ev.length ? '第 ' + ev[ev.length - 1].n + ' 个事件 @ ' + fmtMs(ev[ev.length - 1].at) : '—'));
    out.push(L('平均事件间隔', iv.avg == null ? '—（不足 2 个事件算不出）' : fmtMs(iv.avg)));
    out.push(L('最长事件间隔', iv.max == null ? '—' : fmtMs(iv.max) + (iv.maxAt ? '（出现在第 ' + iv.maxAt + ' 个事件之前）' : '')));
    var cutWhy = meta.limit ? '达到你设的事件上限后主动停止'
      : phase === 'stopping' ? '手动停止，尾部可能还有没收完的一帧'
        : phase === 'error' ? '请求出错，流没能读到正常结束'
          : st.tail ? '末尾有未以换行结束的残留（已按宽松口径显示，见 ⑤）'
            : '没读到 done（多半是 abort／断连／服务端直接掐流），最后一帧可能不完整';
    out.push(L('是否被截断', truncated ? '是：' + cutWhy : '否：读到 done 后正常收尾'));
    out.push(L('Last-Event-ID 续传值', st.lastEventId ? st.lastEventId + '（点「填回 Last-Event-ID」后重新发起即可续传）' : '（这条流没用过 id: 字段，续传无从谈起）'));
    if (st.retryMs != null) out.push(L('retry', st.retryMs + ' ms（出现 ' + st.retrySets + ' 次；本工具不自动重连，只报服务端要求的数值）'));

    out.push('', sec('③ 事件列表（共 ' + ev.length + ' 个）'));
    if (!ev.length) out.push('  （空。先看 ⑥ 的排查顺序）');
    var from = ev.length > meta.show ? ev.length - meta.show : 0;
    for (var i = from; i < ev.length; i++) {
      var e = ev[i];
      out.push('  #' + e.n + ' +' + e.at + ' ms　event: ' + (e.type || '（未写，默认 message）') + '　id: ' + (e.id || '—') + '　data: ' + e.bytes + ' 字节' + (e.truncated ? '　⚠ 末尾未闭合' : ''));
      out.push('      ' + clip(e.data, 500).split('\n').join('\n      '));
    }
    if (from > 0) out.push('  ……前面 ' + from + ' 个事件为省篇幅省略，完整内容点「下载事件流」');

    out.push('', sec('④ 最后一个完整 JSON 事件'));
    var lj = lastJsonEvent(st);
    if (!lj) out.push('  （没有一个事件的 data 能按 JSON 解析：多半是纯文本分片，或一段 JSON 被拆在多个事件里还没收完）');
    else {
      out.push('  取第 ' + lj.ev.n + ' 个事件（event: ' + (lj.ev.type || 'message') + '），pretty-print：');
      var p;
      try { p = JSON.stringify(lj.obj, null, 2) } catch (e2) { p = String(lj.ev.data) }
      out.push('  ' + clip(p, 4000).split('\n').join('\n  '));
    }

    out.push('', sec('⑤ 分帧诊断（用来验证解析有没有踩坑）'));
    out.push(L('注释行', (st.comments || 0) + ' 行（冒号开头，按规范丢弃；服务端心跳常长这样）'));
    out.push(L('无冒号行', (st.noColonFields || 0) + ' 行（整行当字段名、值为空串）'));
    out.push(L('未知字段', (st.unknownFields || 0) + ' 行（忽略，但仍算在这一帧里）'));
    out.push(L('id: 行', (st.idsSeen || 0) + ' 次（事件里没写 id 的会沿用上一个值——这是规范行为，不是解析 bug）'));
    out.push(L('末尾残留', st.tail ? clip(st.tail, 160) + '（' + st.tail.length + ' 字符，没有终止换行）' : '无'));
    out.push(L('请求头', meta.hdrNote));
    if (meta.aborted) out.push('  中止方式：' + meta.aborted);

    out.push('', sec('⑥ 能力边界与排查'));
    out.push('  · 示例地址 https://example.com/sse 只是占位，它不会返回 SSE；想立刻看真流式效果可以点「填本站演示流」（本站后端 /api/v1/portal/net/sse-demo 现造事件，不出网）；要测你自己的端点就换掉地址。');
    out.push('  · 用原生 fetch + ReadableStream 而不是 EventSource：EventSource 不能带自定义请求头、只能 GET，');
    out.push('    想把鉴权信息带上只能塞进 URL 查询串（会进服务端与 CDN 日志）；这里用头携带，也不走 POST 之外的猜测。');
    out.push('  · 请求由你的浏览器直连目标地址，不经本站后端、不做转发：目标站必须允许本站来源跨域读（流式响应同样要看');
    out.push('    Access-Control-Allow-Origin；带 authorization 时还不能把 Origin 写成 *）。本站没有代理解封跨域的能力。');
    out.push('  · 浏览器禁止脚本设置的头（Cookie／Origin／Host／Referer／Content-Length 等）填了不生效，⑤ 会点名是哪几个。');
    out.push('  · 只看帧结构，不校验业务语义：不自动重连、不替你判断事件顺序或 data 是否该是 JSON。');
    out.push('  · 离开本工具或关闭页面会自动 abort()；点「停止」同样保留已收到的事件列表。');
    out.push('  · 收不到数据时按这个顺序排查：① 地址能否在浏览器里直接打开 → ② 响应 content-type 是否 text/event-stream');
    out.push('    （不是也能解析，但不少网关会先整包缓冲，流式效果就没了）→ ③ 反向代理是否关了缓冲（如 proxy_buffering off）');
    out.push('    → ④ 是否被 CORS 拦（浏览器控制台有英文原文，这里只能转述成中文）→ ⑤ 服务端是否在等第一个事件才发头部。');
    return out.join('\n');
  }

  H.def('SSE 流式调试', '开发工具', '原生 fetch＋ReadableStream 逐帧解析 SSE，看事件、间隔、截断与续传 id', '≋', {
    title: 'SSE 流式调试（原生 fetch + ReadableStream，不经本站后端）',
    samples: ['https://example.com/sse', 'accept: text/event-stream', '', '', '300', '120'],
    sampleSel: ['GET'],
    mount: function (el) {
      el.innerHTML = '<label class="tool-lbl">接口地址 <input class="tool-in" id="nfsUrl" placeholder="https://你的域名/路径（要带协议的完整地址）" aria-label="SSE 接口地址"></label>'
        + '<label class="tool-lbl">请求方法 <select class="tool-sel" id="nfsMethod" aria-label="请求方法"><option>GET</option><option>POST</option></select></label>'
        + '<label class="tool-lbl">附加请求头（每行 k: v，可选）<textarea class="tool-in" id="nfsHdr" rows="3" placeholder="accept: text/event-stream&#10;authorization: Bearer xxx（只在内存里用一次，本站不留存）" aria-label="附加请求头"></textarea></label>'
        + '<label class="tool-lbl">POST 请求体（方法选 POST 时才用）<textarea class="tool-in" id="nfsBody" rows="2" placeholder=\'{"query":"你好"}\' aria-label="请求体"></textarea></label>'
        + '<label class="tool-lbl">Last-Event-ID（续传，可选） <input class="tool-in" id="nfsLastId" placeholder="上一场流里最后一个 id:" aria-label="Last-Event-ID"></label>'
        + '<label class="tool-lbl">最多接收事件数 <input class="tool-num" type="number" id="nfsMax" value="300" min="1" max="100000" aria-label="最多接收事件数"> 总时长上限（秒） <input class="tool-num" type="number" id="nfsSec" value="120" min="1" max="600" aria-label="总时长上限秒数"></label>'
        + '<div class="tool-bar"><button class="primary tool-run">开始接收</button><button id="nfsStop" type="button">停止</button>'
        + '<button id="nfsDemo" type="button">填本站演示流</button>'
        + '<button class="tool-copy">复制结果</button><button class="tool-dl">下载事件流</button><button id="nfsResume" type="button">填回 Last-Event-ID</button></div>'
        + '<pre class="tool-out"></pre>';

      var q = function (id) { return el.querySelector('#' + id) };
      // 演示流由本站后端现生成（/portal/net/sse-demo），不出网；这样"填入示例"之外还有一条真能跑通的路径。
      q('nfsDemo').onclick = function () {
        q('nfsUrl').value = location.origin + '/api/v1/portal/net/sse-demo?events=6';
        q('nfsMethod').value = 'GET';
        H.set(el, '已填入本站自己的演示流地址：' + q('nfsUrl').value
          + '\n这个端点由本站后端现造事件（含注释行、retry、被劈成两半的一帧、多行 data 与 [DONE]），不访问任何外部站点。'
          + '\n点「开始接收」即可看到逐帧到达；要调你自己的端点，把地址换掉就行。');
      };
      var parser = null, meta = null, running = false, ctl = null, capTimer = null, guard = null, restoreBusy = null;

      function free() {
        running = false;
        if (capTimer) { clearTimeout(capTimer); capTimer = null }
        if (guard) { guard(); guard = null }
        if (ctl) { try { ctl.abort() } catch (e) { } ctl = null }
        if (restoreBusy) { restoreBusy(); restoreBusy = null }
      }
      function liveRender() { if (parser && meta) H.set(el, renderSse(parser.state, meta, 'live')) }
      function showEnd(phase, note) {
        if (!parser || !meta) return;
        if (note) meta.note = note;
        parser.finish();
        try { H.set(el, renderSse(parser.state, meta, phase)) } catch (e) { }
      }

      function cnErr(msg) { var e = new Error(msg); e.__cn = 1; return e }

      H.bind(el, function () {
        if (running) throw new Error('已经有一场流在接收：先点「停止」再重新发起');
        var raw = (q('nfsUrl').value || '').trim();
        if (!raw) throw new Error('还没填接口地址：点「填本站演示流」可以立刻看真流式效果，或换成你自己的 SSE 端点。示例里的 https://example.com/sse 只是占位地址，直接点运行不会返回流');
        var u;
        try { u = new URL(raw) } catch (e) { throw new Error('地址解析不了：「' + clip(raw, 80) + '」。要填带协议的完整地址，例如 https://api.example.com/sse/events') }
        if (!/^https?:$/.test(u.protocol)) throw new Error('只接受 http/https 地址，当前协议是 ' + u.protocol + '：伪协议不能建流，浏览器也会直接拒绝这个请求');
        var method = (q('nfsMethod').value || 'GET').toUpperCase();
        var body = q('nfsBody').value || '';
        if (method === 'POST' && !body) throw new Error('方法选了 POST 但请求体是空的：要么把方法改回 GET，要么填上请求体');
        var hd = parseHdrLines(q('nfsHdr').value);
        var hdr = hd.map, banned = [];
        Object.keys(hdr).forEach(function (k) { if (FORBIDDEN_HDRS.indexOf(k.toLowerCase()) >= 0) banned.push(k) });
        hdr['Accept'] = hdr['Accept'] || hdr['accept'] || 'text/event-stream';
        if (method === 'POST' && !hdr['Content-Type'] && !hdr['content-type']) hdr['Content-Type'] = 'application/json;charset=utf-8';
        var lid = (q('nfsLastId').value || '').trim();
        if (lid) hdr['Last-Event-ID'] = lid;
        var max = Math.max(1, Math.min(100000, Number(q('nfsMax').value) || 300));
        var capMs = Math.max(1, Math.min(600, Number(q('nfsSec').value) || 120)) * 1000;

        meta = {
          url: u.href, method: method, body: body, status: null, statusText: '', contentType: '', closed: false,
          limit: false, aborted: '', note: '', show: 60, hdrNote: ''
        };
        meta.hdrNote = Object.keys(hdr).length ? '已设 ' + Object.keys(hdr).length + ' 项：' + clip(Object.keys(hdr).join(', '), 160) : '（只带浏览器默认头）';
        if (hd.bad.length) meta.hdrNote += '；看不懂这几行「k: v」，已忽略：' + clip(hd.bad.join(' / '), 120);
        if (banned.length) meta.hdrNote += '；这些头浏览器不许脚本设置，填了也不生效：' + banned.join(', ');

        parser = createSseParser({ lastEventId: lid });
        running = true;
        restoreBusy = busy(el, '接收中…');
        q('nfsStop').onclick = function () {
          if (!running) { if (window.toast) toast('当前没有正在接收的流'); return }
          meta.aborted = '你点了「停止」，前端已 abort()';
          showEnd('stopping', '手动停止（已收到的事件保留在下面）');
          free();
        };
        guard = leaveGuard(el, function () {
          if (!running) return;
          meta.aborted = '检测到已离开本工具，自动 abort() 断流';
          showEnd('stopping', '已离开本工具，自动断流（已收到的事件保留在下面）');
          free();
        });
        capTimer = setTimeout(function () {
          capTimer = null;
          if (!running) return;
          meta.aborted = '超过自设总时长上限 ' + Math.round(capMs / 1000) + ' 秒，前端主动 abort()';
          showEnd('stopping', '达到总时长上限后主动断流');
          free();
        }, capMs);

        var init = { method: method, headers: hdr, redirect: 'follow', cache: 'no-store', credentials: 'same-origin' };
        ctl = window.AbortController ? new AbortController() : null;
        if (ctl) init.signal = ctl.signal;
        else meta.hdrNote += '；当前浏览器没有 AbortController：中途停止与「离开自动断开」都做不到，别把页面挂着';
        if (method === 'POST') init.body = body;
        liveRender();

        function pump(reader) {
          if (!running) return Promise.resolve('已停止');
          return reader.read().then(function (r) {
            if (r.done) { meta.closed = true; return 'done' }
            if (r.value) parser.push(r.value);
            if (parser.state.events.length >= max) {
              meta.limit = true;
              meta.aborted = '达到事件上限 ' + max + ' 个，主动 cancel + abort()';
              try { reader.cancel() } catch (e) { }
              return 'limit';
            }
            liveRender();
            return pump(reader);
          });
        }

        return fetch(u.href, init).then(function (res) {
          meta.status = res.status;
          meta.statusText = res.statusText || '';
          try { meta.contentType = res.headers.get('content-type') || '' } catch (e) { }
          if (!res.ok) {
            return res.text().then(function (t) {
              throw cnErr([
                'HTTP ' + res.status + (meta.statusText ? ' ' + meta.statusText : '') + '：这一跳没能建成流。',
                L('响应片段', t ? clip(oneLine(t), 300) : '（空响应体）'),
                L('下一步', '401/403 补 authorization 头；404 检查路径；429 是被限流（等一分钟再试，连点只会一直撞）；5xx 找服务端。')
              ].join('\n'));
            });
          }
          if (!res.body || typeof res.body.getReader !== 'function') {
            throw cnErr([
              '响应没有可读流（res.body 为空），拿不到分帧。',
              L('可能原因', '浏览器或某个扩展把响应整包缓冲了、这一跳的传输方式不支持流式，或该环境不提供 ReadableStream'),
              L('下一步', '换个新版 Chrome/Edge/Firefox 再试；走公司代理时请让代理放行流式响应（关掉缓冲）')
            ].join('\n'));
          }
          return pump(res.body.getReader());
        }).then(function (how) {
          if (!running) return;
          var note = meta.limit ? '达到事件上限 ' + max + ' 个后主动停止'
            : how === 'done' ? '服务端正常关闭了这条流' : '流已结束（' + how + '）';
          showEnd('end', note);
          free();
        }, function (e) {
          if (!running) { free(); return }
          var isAbort = e && (e.name === 'AbortError' || (e.message || '').indexOf('abort') >= 0);
          if (isAbort) { showEnd('stopping', meta.aborted || '请求已中止'); free(); return }
          if (e && e.__cn) { meta.note = e.message; parser.finish(); H.set(el, renderSse(parser.state, meta, 'error')); }
          else {
            var t = H.errText(e);
            meta.note = t;
            parser.finish();
            var lines = ['请求没能建成流：' + t];
            lines.push(L('最可能原因', '目标站没给本站跨域许可（CORS）——流式响应同样要看 Access-Control-Allow-Origin；带 authorization 时 Origin 还不能是 *'));
            lines.push(L('其次', '后端没起／地址写错／DNS 解析不了／这一跳被浏览器或扩展拦截'));
            lines.push(L('下一步', '先在浏览器地址栏直接打开该地址看能否出内容，再确认服务端 CORS；本站不代你转发，绕不过跨域'));
            H.set(el, '✗ ' + lines.join('\n') + '\n\n' + renderSse(parser.state, meta, 'error'));
          }
          free();
        });
      });

      el.querySelector('#nfsResume').onclick = function () {
        var id = (parser && parser.state.lastEventId) || '';
        if (!id) { if (window.toast) toast('这场流里没有 id: 字段，续传值无从填起'); return }
        q('nfsLastId').value = id;
        try { q('nfsLastId').dispatchEvent(new Event('input', { bubbles: true })) } catch (e) { }
        if (window.toast) toast('已把最后一个 id 填进 Last-Event-ID，重新点「开始接收」即按此续传');
      };

      H.bindCopy(el);
      H.download(el, 'sse-events.tsv', function () {
        if (!parser) throw new Error('还没接收过：先点「开始接收」跑一场流');
        var st = parser.state;
        if (!st.events.length) throw new Error('这场流没有可导出的事件（一个完整帧都没解析出来）');
        var rows = ['序号\t相对毫秒\tevent\tid\tdata字节\tdata'];
        st.events.forEach(function (e) {
          rows.push([e.n, e.at, e.type || 'message', e.id, e.bytes, String(e.data).replace(/[\t\r\n]+/g, ' ') + (e.truncated ? ' ⚠未闭合' : '')].join('\t'));
        });
        return rows.join('\n') + '\n';
      });
    }
  });

  /* =====================================================================
   * ② 批量 URL 解析与拆分
   * ===================================================================== */
  // RFC 3492 punycode 解码：只用来把 xn-- 主机名还原成人能读的 unicode，不引第三方包
  var PC_BASE = 36, PC_TMIN = 1, PC_TMAX = 26, PC_SKEW = 38, PC_DAMP = 700, PC_BIAS = 72, PC_N0 = 128;
  function pcAdapt(delta, numPoints, firstTime) {
    delta = firstTime ? Math.floor(delta / PC_DAMP) : (delta >> 1);
    delta += Math.floor(delta / numPoints);
    var k = 0;
    var thresh = ((PC_BASE - PC_TMIN) * PC_TMAX) >> 1;
    while (delta > thresh) { delta = Math.floor(delta / (PC_BASE - PC_TMIN)); k += PC_BASE }
    return k + Math.floor(((PC_BASE - PC_TMIN + 1) * delta) / (delta + PC_SKEW));
  }
  function pcDigit(cp) {
    if (cp >= 97 && cp <= 122) return cp - 97;          // a-z
    if (cp >= 65 && cp <= 90) return cp - 65;           // A-Z（大小写等价）
    if (cp >= 48 && cp <= 57) return cp - 22;           // 0-9 → 26..35
    return PC_BASE;
  }
  function cpToStr(cp) {
    if (cp < 0x10000) return String.fromCharCode(cp);
    cp -= 0x10000;
    return String.fromCharCode(0xD800 + (cp >> 10), 0xDC00 + (cp & 0x3FF));
  }
  function punyDecodeLabel(body) {
    var out = [], i, last = body.lastIndexOf('-');
    if (last < 0) last = 0; else { for (i = 0; i < last; i++) out.push(body.charCodeAt(i)); last += 1 }
    var n = PC_N0, delta = 0, bias = PC_BIAS, pos = last;
    while (pos < body.length) {
      var oldi = delta, w = 1, k = PC_BASE, digit;
      for (; ; k += PC_BASE) {
        if (pos >= body.length) throw new Error('punycode 编码不完整');
        digit = pcDigit(body.charCodeAt(pos++));
        if (digit >= PC_BASE) throw new Error('punycode 含非法字符');
        delta += digit * w;
        var t = k <= bias ? PC_TMIN : (k >= bias + PC_TMAX ? PC_TMAX : k - bias);
        if (digit < t) break;
        w *= (PC_BASE - t);
      }
      bias = pcAdapt(delta - oldi, out.length + 1, oldi === 0);
      n += Math.floor(delta / (out.length + 1));
      delta = delta % (out.length + 1);
      if (n > 0x10FFFF) throw new Error('punycode 解出的码点超出 Unicode 范围');
      out.splice(delta++, 0, n);
    }
    return out.map(cpToStr).join('');
  }
  function hostToUnicode(hostname) {
    if (!hostname) return '';
    return hostname.split('.').map(function (l) {
      if (/^xn--/i.test(l)) {
        // 解不出来就原样返回 punycode：宁可显示能读的 ASCII 形式，也不给一个错的主机名
        try { var d = punyDecodeLabel(l.slice(4)); if (d) return d } catch (e) { return l }
      }
      return l;
    }).join('.');
  }

  function pctDecode(s) {
    try { return decodeURIComponent(s.replace(/%(?![0-9A-Fa-f]{2})/g, '%25')) } catch (e) { return null }
  }
  // 表单口径：先把 + 当空格，再百分号解码——这正是 URLSearchParams 的做法，也是 %2B/+ 最容易读错的地方
  function formDecode(s) { return pctDecode(String(s).replace(/\+/g, ' ')) }

  function splitQuery(search) {
    var s = String(search || '').replace(/^[?#]/, ''), pairs = [];
    if (!s) return pairs;
    s.split('&').forEach(function (seg) {
      if (!seg) return;
      var i = seg.indexOf('='), kRaw = i < 0 ? seg : seg.slice(0, i), vRaw = i < 0 ? '' : seg.slice(i + 1);
      pairs.push({ kRaw: kRaw, vRaw: vRaw, k: pctDecode(kRaw) === null ? kRaw : pctDecode(kRaw), v: pctDecode(vRaw) === null ? vRaw : pctDecode(vRaw), vf: formDecode(vRaw) === null ? vRaw : formDecode(vRaw) });
    });
    return pairs;
  }

  function normalizeUrlInput(s) {
    var raw = String(s == null ? '' : s).trim();
    if (!raw) return { empty: true, raw: raw, value: '' };
    var value = raw.replace(/[\u0009\u000A\u000D]/g, '');           // tab/换行：URL 规范要剥掉的内部空白
    var ctrl = /[\u0000-\u001F\u007F]/.test(value);                   // 其余 C0 控制字符与 DEL：按规范判非法
    var space = /[ \u3000]/.test(value);                              // 普通空格与全角空格：解析器会静默吃掉，必须提示
    var scheme = /^[A-Za-z][A-Za-z0-9+\-.]*:/.test(value);
    return { empty: false, raw: raw, value: value, ctrl: ctrl, space: space, hasScheme: scheme };
  }

  var DEFAULT_PORT = { http: '80', https: '443', ws: '80', wss: '443', ftp: '21' };
  // 主机名里的空格是非法的（解析器直接报错），路径／查询里的空格会被编码成 %20：两种情况必须分开说
  function explicitPort(value) {
    var m = String(value || '').match(/^[A-Za-z][A-Za-z0-9+\-.]*:\/\/(?:[^\/?#@]*@)?[^\/?#:]*:(\d+)(?:[\/?#]|$)/);
    return m ? m[1] : '';
  }
  // 带凭据的地址在展示与导出里都要打码：用户粘进来的原串本身就含密码，照抄出去等于二次泄露
  function maskCreds(s, on) {
    if (!on) return String(s == null ? '' : s);
    return String(s == null ? '' : s).replace(/^([A-Za-z][A-Za-z0-9+\-.]*:\/\/)[^\/@?#]*@/i, '$1***@');
  }

  function parseOneUrl(line, baseVal, paramLimit) {
    var n = normalizeUrlInput(line);
    var rec = { input: n.raw, ok: false, notes: [] };
    if (n.empty) { rec.skip = true; return rec }
    if (n.ctrl) { rec.reason = '含控制字符（转义符一类，肉眼看不见）：这类地址会被解析器直接判非法，请把整行重打一遍'; return rec }

    var u = null, mode = '';
    if (n.hasScheme) {
      try { u = new URL(n.value); mode = 'abs' }
      catch (e) {
        rec.reason = n.space
          ? '不是合法地址：主机名里不允许出现空格（解析器直接拒绝）。把空格删掉，或确认这段本该是查询串的一部分'
          : '协议看着像真的，但解析器还是失败了（多半是缺主机名或格式残缺）：' + clip(e.message, 80);
        return rec;
      }
    } else if (baseVal) {
      try { u = new URL(n.value, baseVal); mode = 'rel' }
      catch (e) { rec.reason = '不是合法地址：既没有协议，也补不上基准地址（把基准地址填完整，或用 //host/path 这种协议相对写法）'; return rec }
      rec.notes.push('相对地址：按基准地址补齐后才成为完整 URL');
    } else {
      rec.reason = '不是合法地址：缺协议（没填基准地址时无从补齐）。补上 http(s)://，或在上面「基准地址」里给一个';
      return rec;
    }
    if (n.space) rec.notes.push('原串里有空格：主机名的空格会直接被拒（这条能解析说明空格在路径／查询里），已被编码成 %20；若你本意是加号或通配符，这里读出来的就和你写的不同');

    var scheme = u.protocol.replace(/:$/, '').toLowerCase();
    rec.ok = true;
    rec.scheme = scheme;
    rec.href = u.href;
    rec.host = u.host;
    rec.hostname = u.hostname;                    // 主机名：IDN 在这里是 punycode
    rec.unicode = /^[a-z0-9.\-:]+$/.test(u.hostname) ? hostToUnicode(u.hostname) : u.hostname;  // 还原成人能读的形式
    rec.port = u.port || '（默认，随协议）';
    rec.pathname = u.pathname;
    rec.search = u.search;
    rec.hash = u.hash;
    rec.relative = mode === 'rel';
    rec.params = splitQuery(u.search);
    rec.hasAuth = !!(u.username || u.password);
    rec.isHttp = scheme === 'http' || scheme === 'https';

    if (rec.hasAuth) rec.notes.push('带凭据（用户名/密码写在地址里）：本工具不回显它们，但这种 URL 一旦粘贴就会被日志、代理与浏览器历史记录，尽快改掉');
    if (rec.unicode !== u.hostname) rec.notes.push('IDN 主机名：punycode ' + u.hostname + ' ↔ unicode ' + rec.unicode + '（同一条地址的两种写法，别在配置里混用）');
    if (DEFAULT_PORT[scheme] && explicitPort(n.value) === DEFAULT_PORT[scheme]) rec.notes.push('端口写的是本协议的默认端口（:' + DEFAULT_PORT[scheme] + '），写与不写等价；解析回来的 port 是空的');
    if (!rec.isHttp) rec.notes.push('✗ ' + scheme + ': 不是可跳转的 http(s) 地址：伪协议不能当分享链接、也不能拿去建流');
    if (scheme === 'blob:' || scheme === 'filesystem:') rec.notes.push('这是当前页面内存里的临时对象地址，换浏览器或刷新即失效');

    // 结果会被复制／下载／贴进表格：带凭据的地址在这里就打码，原串与 href 都不留密码（host/origin 本身不含 userinfo）
    if (rec.hasAuth) { rec.input = maskCreds(rec.input, true); rec.href = maskCreds(rec.href, true) }

    rec.origin = (u.protocol === 'blob:' || u.protocol === 'file:') ? '—（这种地址没有可比较的源）' : u.origin;
    if (baseVal) {
      var same = (u.protocol === 'blob:' || u.protocol === 'file:') ? null : (u.origin === (function () { try { return new URL(baseVal).origin } catch (e) { return null } })());
      if (same === null) { rec.same = '不可比'; rec.notes.push('无源可判：这条地址没有 origin') }
      else { rec.same = same ? '同源' : '跨源'; }
    } else rec.same = '未给基准';

    var lim = paramLimit;
    if (rec.params.length > lim) { rec.notes.push('查询参数 ' + rec.params.length + ' 个，只显示前 ' + lim + ' 个（要全部就调大上面的数字框，下载里也是截断后的）'); }
    rec.shownParams = rec.params.slice(0, lim);
    rec.shownParams.forEach(function (p) {
      if (p.vRaw.indexOf('+') >= 0) p.plus = true;
      if (p.v !== p.vf) p.diff = true;
    });
    return rec;
  }

  function paramsOf(rec) { return rec.shownParams || [] }

  var URL_TSV_HEAD = ['序号', '原串', 'scheme', 'host', 'hostname(punycode)', 'hostname(unicode)', '端口', '路径', '查询串', '哈希', '参数数', '带凭据', '同源', '备注'].join('\t');
  function tsvCell(v) { return String(v == null ? '' : v).replace(/[\t\r\n]+/g, ' ').replace(/\uFFFD/g, '') }

  function urlRecordMap(rec) {
    return {
      n: rec.n, input: rec.input, scheme: rec.scheme || '', host: rec.host || '', hostname: rec.hostname || '',
      hostname_unicode: rec.unicode || '', port: rec.port || '', pathname: rec.pathname || '', search: rec.search || '',
      hash: rec.hash || '', param_count: (rec.params || []).length, credentials: !!rec.hasAuth, origin: rec.origin || '',
      same_origin: rec.same || '', relative: !!rec.relative, http: !!rec.isHttp, href: rec.href || '',
      notes: rec.notes || [], reason: rec.reason || '',
      params: paramsOf(rec).map(function (p) { return { k: p.k, v: p.v, v_form: p.vf, raw: p.kRaw + '=' + p.vRaw, plus: !!p.plus } })
    };
  }

  function renderUrlTool(recs, opt) {
    opt = opt || {};
    var ok = recs.filter(function (r) { return r.ok }), bad = recs.filter(function (r) { return !r.ok && !r.skip });
    var skipped = recs.filter(function (r) { return r.skip }).length;
    var cross = ok.filter(function (r) { return r.same === '跨源' }).length;
    var pseudo = ok.filter(function (r) { return !r.isHttp }).length;
    var authN = ok.filter(function (r) { return r.hasAuth }).length;
    var idn = ok.filter(function (r) { return r.unicode !== r.hostname }).length;
    var out = [];

    out.push(sec('① 结论'));
    out.push('  共 ' + recs.length + ' 行：解析成功 ' + ok.length + ' 条，失败 ' + bad.length + ' 条' + (skipped ? '，另有 ' + skipped + ' 行是空行已跳过' : '') + '。');
    out.push(L('跨源', opt.base ? cross + ' 条（相对基准地址 ' + clip(opt.base, 90) + '）' : '未判定（没填基准地址）'));
    out.push(L('非 http(s)', pseudo ? pseudo + ' 条伪协议／特殊地址，见 ④ 点名' : '0 条，都是 http(s) 可跳转地址'));
    if (authN) out.push(L('带凭据', authN + ' 条：只报「带凭据」，不回显用户名密码'));
    if (idn) out.push(L('IDN', idn + ' 条：同时给出 unicode 与 punycode 两种主机名'));
    out.push('', sec('② 机读结果（' + (opt.fmt === 'json' ? '逐行 JSON' : opt.fmt === 'kv' ? '查询参数展开' : 'TSV 表') + '，可直接复制／下载）'));
    if (opt.fmt === 'json') {
      if (!ok.length) out.push('  （没有成功解析的地址）');
      ok.forEach(function (r) { out.push('  ' + JSON.stringify(urlRecordMap(r))) });
      out.push('  ↑ 一行一条（JSONL）。字段：scheme/host/hostname/hostname_unicode/port/pathname/search/hash/param_count/credentials/origin/same_origin/relative/http/notes/params[]');
    } else if (opt.fmt === 'kv') {
      if (!ok.length) out.push('  （没有成功解析的地址）');
      ok.forEach(function (r) {
        var ps = paramsOf(r);
        if (!ps.length) out.push('  ' + r.n + '\t' + clip(r.href, 120) + '\t（无查询参数）');
        ps.forEach(function (p) {
          out.push('  ' + r.n + '\t' + clip(r.href, 120) + '\t' + p.k + '\t原始值 ' + p.vRaw + '\t百分号解码 ' + p.v + '\t表单解码 ' + p.vf + (p.plus ? '\t⚠ 含 + 号，两种口径不同' : ''));
        });
      });
      out.push('  ↑ 一行一个参数（重复键各自成行，不合并）。「表单解码」= URLSearchParams 的口径，会把 + 当空格；「百分号解码」不动 +。');
    } else {
      out.push('  ' + URL_TSV_HEAD);
      ok.forEach(function (r) {
        out.push('  ' + [r.n, clip(r.input, 120), r.scheme, r.host, r.hostname, r.unicode, r.port, r.pathname, r.search, r.hash,
          (r.params || []).length, r.hasAuth ? '是' : '否', r.same, oneLine((r.notes || []).join('；')) + (r.reason ? '；' + r.reason : '')].map(tsvCell).join('\t'));
      });
      if (!ok.length) out.push('  （没有成功解析的地址）');
      out.push('  ↑ 制表符分隔，复制或下载后粘进表格即成列；备注里的 + 号差异见 ③ 的逐条明细。');
    }

    out.push('', sec('③ 逐条明细'));
    if (!recs.length) out.push('  （输入是空的）');
    recs.forEach(function (r) {
      if (r.skip) return;
      if (!r.ok) { out.push('  #' + r.n + ' ' + clip(r.input, 140) + '　✗ ' + r.reason); return }
      out.push('  #' + r.n + ' ' + clip(r.input, 140));
      out.push('      scheme/host:port : ' + r.scheme + ' // ' + r.hostname + (r.port && r.port.indexOf('默认') < 0 ? ':' + r.port : '') + '　（host=' + r.host + '）');
      out.push('      pathname        : ' + clip(r.pathname, 160));
      out.push('      search          : ' + (r.search ? clip(r.search, 160) : '（无）'));
      out.push('      hash            : ' + (r.hash ? clip(r.hash, 120) : '（无）'));
      out.push('      origin          : ' + r.origin + '　同源判定: ' + r.same);
      if (r.hasAuth) out.push('      凭据            : 带凭据（用户名/密码已隐藏，不回显）');
      if (r.unicode !== r.hostname) out.push('      主机名两种写法  : unicode ' + r.unicode + ' ／ punycode ' + r.hostname);
      if (paramsOf(r).length) {
        out.push('      查询参数（' + r.params.length + ' 个，重复键保留）:');
        paramsOf(r).forEach(function (p) {
          out.push('        · ' + p.k + ' = ' + p.v + '　[原串 ' + p.vRaw + ']' + (p.v !== p.vf ? '　⚠ 表单口径会解成「' + p.vf + '」' : ''));
        });
      } else if (r.search) out.push('      查询参数        : （有 ? 但没有可解析的参数）');
      else out.push('      查询参数        : （无）');
      (r.notes || []).forEach(function (t) { out.push('      ⚠ ' + t) });
    });

    out.push('', sec('④ 非法与可疑清单'));
    if (!bad.length) out.push('  非法地址：0 条');
    else bad.forEach(function (r) { out.push('  ✗ #' + r.n + ' ' + clip(r.input, 120) + '　→　' + r.reason) });
    if (pseudo) {
      out.push('  以下不是可跳转的 http(s) 地址（别拿去当分享链接、也别拿去建流）：');
      ok.filter(function (r) { return !r.isHttp }).forEach(function (r) { out.push('    #' + r.n + ' ' + r.scheme + ':　' + clip(r.input, 100)) });
    } else out.push('  伪协议：0 条');

    out.push('', sec('⑤ 能力边界'));
    out.push('  · 只用浏览器原生 new URL()：不联网、不校验地址是否真的存在，也不看证书。');
    out.push('  · 默认端口会被规范化（http://x.com:80 的 port 字段读回来是空），本工具在备注里点明「写与不写等价」。');
    out.push('  · 参数不自动去重、不自动排序；URLSearchParams 的 sort/合并行为没有采用，因为它会把 + 静默当空格。');
    out.push('  · 凭据不回显：地址里写了「用户名:密码@」的，展示、复制与下载都会打码成 ***@，但你的输入框、浏览器历史与任何上游日志里仍是原文，别把它当安全存储。');
    out.push('  · 同源判定只看 scheme + host + port 三段（origin 比较）：不判 postMessage／CORS 语义，也不管子域归属。');
    out.push('  · data:／blob: 这类地址只给协议与长度，不做内容解码；要看 Data URL 里的文件请用门户的「Data URL 转文件」。');
    out.push('', sec('⑥ 下载与复制'));
    out.push('  · 复制／下载按当前输出格式走：TSV 给表格，JSON 给逐行 JSONL；「查询参数展开」模式下载的也是展开文本。');
    out.push('  · 参数超过上面数字框上限时，导出内容与页面一致（同样截断），要完整就先把上限调大。');
    return out.join('\n');
  }

  H.def('批量 URL 解析与拆分', '开发工具', '一行一个 URL 批量拆解，含同源判定、IDN 双写法与参数原值/解码值', '⧉', {
    title: '批量 URL 解析与拆分（原生 URL API，全程本地）',
    samples: [
      'https://user:pass@example.com:8443/api/v1/tools?page=2&page=%2B3&sort=a+b&q=a%20b#frag\nhttps://xn--fiqs8s.example.cn/p?city=%E4%B8%AD%E5%9B%BD\n//example.com/cdn/a.js?cb=1\nhttps://例え.jp/x\njavascript:alert(1)\nnot a url\n  https://ok.example.org/  ',
      'https://example.com',
      '12'
    ],
    sampleSel: ['tsv'],
    mount: function (el) {
      el.innerHTML = '<label class="tool-lbl">URL 列表（一行一个）<textarea class="tool-in" id="nfuList" rows="8" placeholder="https://example.com/a?x=1&#10;//host/path 也行，但要在下面填基准地址" aria-label="URL 列表"></textarea></label>'
        + '<label class="tool-lbl">输出格式 <select class="tool-sel" id="nfuFmt" aria-label="输出格式"><option value="tsv">TSV 表</option><option value="json">逐行 JSON</option><option value="kv">仅查询参数展开</option></select></label>'
        + '<label class="tool-lbl">基准地址（做同源判定用，可选） <input class="tool-in" id="nfuBase" placeholder="https://example.com" aria-label="基准地址"></label>'
        + '<label class="tool-lbl">每条最多展开参数数 <input class="tool-num" type="number" id="nfuLimit" value="20" min="1" max="500" aria-label="每条最多展开参数数"></label>'
        + '<div class="tool-bar"><button class="primary tool-run">解析</button><button class="tool-copy">复制结果</button><button class="tool-dl">下载</button></div>'
        + '<pre class="tool-out"></pre>';
      var q = function (id) { return el.querySelector('#' + id) };

      function build() {
        var txt = q('nfuList').value || '';
        var baseRaw = (q('nfuBase').value || '').trim();
        var fmt = q('nfuFmt').value || 'tsv';
        var lim = Math.max(1, Math.min(500, Number(q('nfuLimit').value) || 20));
        var base = '';
        if (baseRaw) {
          // 基准地址只用来补齐相对地址与比 origin：new URL() 会把 IDN 主机名自动转成 punycode，这里不必额外校验写法
          try { base = new URL(baseRaw).href } catch (e) { throw new Error('基准地址解析不了：「' + clip(baseRaw, 80) + '」。要填带协议的完整地址（例如 https://example.com），或直接留空跳过同源判定') }
        }
        var lines = txt.split(/\r\n|\r|\n/);
        var recs = [], n = 0;
        lines.forEach(function (ln) {
          n++;
          var r = parseOneUrl(ln, base, lim);
          if (r.skip && !ln.trim()) return;
          r.n = n;
          recs.push(r);
        });
        return { recs: recs, base: base, fmt: fmt, lim: lim };
      }

      var last = null;
      H.bind(el, function () {
        var d = build();
        last = d;
        if (!d.recs.length) throw new Error('一行 URL 都没解析到：在上面的文本框里一行写一个地址再来');
        H.set(el, renderUrlTool(d.recs, { base: d.base, fmt: d.fmt }));
      });

      function exportText() {
        if (!last) throw new Error('先点「解析」');
        if (last.fmt === 'json') return last.recs.filter(function (r) { return r.ok }).map(function (r) { return JSON.stringify(urlRecordMap(r)) }).join('\n') + '\n';
        if (last.fmt === 'kv') {
          var rows = ['序号\t地址\t参数名\t原始值\t百分号解码\t表单解码'];
          last.recs.filter(function (r) { return r.ok }).forEach(function (r) {
            paramsOf(r).forEach(function (p) { rows.push([r.n, r.href, p.k, p.vRaw, p.v, p.vf].map(tsvCell).join('\t')) });
          });
          return rows.join('\n') + '\n';
        }
        var rows2 = [URL_TSV_HEAD];
        last.recs.forEach(function (r) {
          rows2.push([r.n, r.input, r.scheme || '', r.host || '', r.hostname || '', r.unicode || '', r.port || '', r.pathname || '', r.search || '', r.hash || '',
            (r.params || []).length, r.hasAuth ? '是' : '否', r.same || '', oneLine((r.notes || []).join('；')) + (r.reason ? '；' + r.reason : '')].map(tsvCell).join('\t'));
        });
        return rows2.join('\n') + '\n';
      }

      H.bindCopy(el);
      H.download(el, 'url-parse.tsv', function () {
        var t = exportText();
        if (last && last.fmt === 'json') return new Blob([t], { type: 'application/x-ndjson;charset=utf-8' });
        return new Blob([t], { type: 'text/tab-separated-values;charset=utf-8' });
      });
    }
  });

  /* =====================================================================
   * ③ 分享短链（存到本站）—— 本文件唯一走后端的工具
   * ===================================================================== */
  var SHARE_BASE = '/api/v1/portal/share';
  var SHARE_MAX = 20000;
  var SHARE_LIMIT = 6;   // 后端 middleware.RateLimit(..., ByIP(), 6, time.Minute)
  var SHARE_TIMEOUT = 20000;

  var SHARE_DOWN_TEXT = [
    '后端没就绪：请求没能从浏览器发出去（不是你填的内容有问题）。',
    L('常见原因', '本站后端没起或正在重启／这一跳被网络或代理拦下／用离线缓存打开了本页'),
    L('下一步', '确认后端在跑（go run ./cmd/server）后刷新本页再点一次'),
    L('顺带确认', '后端版本要带 portal share 接口，太旧的版本没有 /portal/share 这条路由')
  ].join('\n');

  var SHARE_NEXT = {
    400: '内容或参数不合契约：kind 只能是 url／result（vault 是给「收藏与历史云同步（无账号）」用的快照，本工具不手工粘），url 模式要完整 http(s) 绝对地址，内容别超 ' + SHARE_MAX + ' 字符。',
    403: '这一功能被站长关了，或内容被服务端策略拦下：联系站长，别反复重试。',
    404: '短码不存在（没写过、或已被清理）：核对码是否 8 位、有没有把 O/0、l/1 认错；创建后别手动改地址。',
    413: '内容超过后端允许的长度：把结果精简后再存，或先下载文件不走短链。',
    429: '匿名写入被限流（约每分钟 ' + SHARE_LIMIT + ' 次）：等一分钟再点，不要连点。',
    500: '后端内部错误（多半是数据库写入失败）：稍后重试一次，仍失败就把这段原文给站长。',
    502: '网关到后端这一跳出错：确认后端进程活着；刚重启过就等它起来再点。',
    503: '服务暂不可用：稍后再试，反复出现请看后端日志。'
  };

  // 拿到的不是接口该有的 JSON（静态页／兜底路由吃掉这条路径）时的下一步：
  // 与「短码真的不存在」是两种完全不同的结论，混在一起会让人去核对手里的码。
  var SHARE_NO_ROUTE = '这条路由在当前部署上不存在：拿回来的正文不是接口该有的 {code,message,data}，多半是后端没起、版本没带 /portal/share，或这一级被静态页／兜底路由接管了。先确认后端在跑，再谈短码对不对。';

  // 三类失败要分开：fetch 直接 reject、非 2xx、200 但 code≠0 或 data 缺字段
  function shareReq(method, path, body) {
    var ctl = window.AbortController ? new AbortController() : null;
    var timed = false, timer = null;
    if (ctl) timer = setTimeout(function () { timed = true; try { ctl.abort() } catch (e) { } }, SHARE_TIMEOUT);
    var init = { method: method, headers: { accept: 'application/json' }, credentials: 'same-origin' };
    if (body != null) init.headers['content-type'] = 'application/json;charset=utf-8';
    if (body != null) init.body = typeof body === 'string' ? body : JSON.stringify(body);
    if (ctl) init.signal = ctl.signal;
    return fetch(SHARE_BASE + path, init).then(function (res) {
      return res.text().then(function (txt) {
        if (timer) { clearTimeout(timer); timer = null }
        var j = null, isJson = false;
        try { j = JSON.parse(txt); isJson = true } catch (e) { }
        // JSON.parse 也可能给出一段字符串/数字/true（例如被某个中间层改写）：那同样不是接口应有的对象响应
        var isObj = isJson && j !== null && typeof j === 'object';
        var msg = (isObj && j.message != null) ? oneLine(j.message) : '';
        if (!res.ok || (isObj && j.code != null && Number(j.code) !== 0)) {
          var lines = [];
          lines.push('✗ 创建/读取失败：' + (msg ? '后端中文说明：' + clip(msg, 400)
            : 'HTTP ' + res.status + (res.statusText ? ' ' + res.statusText : '') + (isObj && j.code != null ? '（code=' + j.code + '）' : '') + '，响应里没给出中文原因。'));
          if (!isObj && txt) lines.push(L('响应片段', clip(oneLine(txt.replace(/<[^>]*>/g, ' ')), 200) + '（这不是接口应有的 JSON 对象，多半是路由不存在或被静态页／反向代理接管了）'));
          lines.push(L('下一步', (!isObj && txt) ? SHARE_NO_ROUTE
            : (SHARE_NEXT[res.status] || (isObj && j && Number(j.code) ? (SHARE_NEXT[Number(j.code)] || '这个状态码不在接口约定里：按上面原因处理，反复出现就把原文带给站长排查，别一直重试。') : null) || 'HTTP ' + res.status + ' 不在接口约定里：先确认后端版本带这条路由。')));
          var er = new Error(lines.join('\n')); er.__cn = 1; throw er;
        }
        if (!isObj) {
          var e2 = new Error(['响应不是 JSON 对象（' + res.status + ' ' + (res.statusText || '') + '，拿到的是「' + clip(oneLine(txt.replace(/<[^>]*>/g, ' ')), 120) + '」）：接口没按契约回 {code,message,data}。',
            L('多半是', '这条路由还没部署，或被同域上的静态资源／SPA 兜底路由吃掉了'),
            L('下一步', '确认后端已加 /portal/share（POST 创建、GET 读取）；前端只按契约调用，不会自己编数据')].join('\n'));
          e2.__cn = 1; throw e2;
        }
        if (!j || j.data == null || typeof j.data !== 'object') {
          var e3 = new Error(['后端回了 code=0 但没有 data（接口实现与契约不一致）。',
            L('下一步', '请把「/portal/share 返回缺少 data」反馈给站长，等修好再用；这里不猜字段')].join('\n'));
          e3.__cn = 1; throw e3;
        }
        return j.data;
      }, function () {
        if (timer) { clearTimeout(timer); timer = null }
        var e4 = new Error('响应体没能读完（连接中途断掉）：稍后重试一次；持续失败说明这一跳不稳，换一个网络再试。');
        e4.__cn = 1; throw e4;
      });
    }, function () {
      if (timer) { clearTimeout(timer); timer = null }
      var e = new Error(timed ? '等待超过 ' + Math.round(SHARE_TIMEOUT / 1000) + ' 秒，前端先放弃了这次请求：本站与后端之间某一跳太慢，稍后再试。' : SHARE_DOWN_TEXT);
      e.__cn = 1; throw e;
    });
  }

  // 短码解析：完整短链、#s= 形式、?code= 形式、裸码都要能认出来
  function extractCode(s) {
    var t = String(s == null ? '' : s).trim();
    if (!t) return { code: '', why: '空的' };
    var m;
    if ((m = t.match(/#s=([A-Za-z0-9_-]{4,64})/))) return { code: m[1], why: '从 #s= 片段里取出的' };
    if ((m = t.match(/\/portal\/share\/([A-Za-z0-9_-]{4,64})/))) return { code: m[1], why: '从 /portal/share/ 路径里取出的' };
    if ((m = t.match(/[?&]code=([A-Za-z0-9_-]{4,64})/))) return { code: m[1], why: '从 ?code= 查询串里取出的' };
    if ((m = t.match(/\/share\/([A-Za-z0-9_-]{4,64})/))) return { code: m[1], why: '从 /share/ 路径里取出的' };
    if ((m = t.match(/^https?:\/\/[^\s]+/i))) {
      var seg = t.split(/[\/?#]/).filter(Boolean).pop() || '';
      if (/^[A-Za-z0-9_-]{4,64}$/.test(seg)) return { code: seg, why: '地址认不出标准格式，退而取最后一段（可能取错，请核对）' };
      return { code: '', why: '看着是完整地址，但里面找不到形如 8 位的短码段：确认链接有没有被截断' };
    }
    if (/^[A-Za-z0-9_-]{4,64}$/.test(t)) return { code: t, why: '直接就是短码' };
    return { code: '', why: '既不是可识别的短链也不是短码：里面混了空格或别的字符（短码是 8 位字母数字）' };
  }

  var PSEUDO_RE = /^\s*(javascript|data|vbscript|file|blob|filesystem|about|chrome|view-source)\s*:/i;

  function urlGuard(s) {
    var t = String(s || '').trim();
    if (PSEUDO_RE.test(t)) {
      var p = (t.match(/^\s*([A-Za-z+.\-]+):/i) || [, ''])[1].toLowerCase();
      return '拒绝创建：这是 ' + p + ': 伪协议，不是可跳转的 http(s) 地址。短链打开的是本站生成的跳转页，放进伪协议等于把脚本投递给下一个点它的人。';
    }
    var u;
    try { u = new URL(t) } catch (e) { return '拒绝创建：地址不是合法的完整 URL（' + clip(e.message, 60) + '）。要填带协议的绝对地址，例如 https://example.com/a' }
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return '拒绝创建：协议是 ' + u.protocol.replace(':', '') + '，接口只接受 http/https 绝对地址。';
    if (!u.hostname) return '拒绝创建：地址没有主机名，跳转页会跳到一个不存在的地方。';
    if (u.username || u.password) return '拒绝创建：地址里写了用户名/密码。短链会把它们公开给任何拿到链接的人，且写入日志与浏览器历史；请把凭据从地址里去掉，改用登录页或请求头。';
    return '';
  }

  var SECRET_HINTS = [
    [/(^|[^a-z])password\s*[=:]/i, 'password= 一类键名'],
    [/(^|[^a-z])passwd\s*[=:]/i, 'passwd= 一类键名'],
    [/(^|[^a-z])secret\s*[=:]/i, 'secret= 一类键名'],
    [/(^|[^a-z])api[ _-]?key\s*[=:]/i, 'api_key= 一类键名'],
    [/(^|[^a-z])token\s*[=:]/i, 'token= 一类键名'],
    [/\bBearer\s+[A-Za-z0-9._\-]{10,}/i, 'Bearer 令牌'],
    [/\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\b/, '看着像 JWT 的一串'],
    [/\bsk-[A-Za-z0-9]{16,}\b/, '看着像 API 密钥的 sk- 前缀串'],
    [/-----BEGIN (RSA |EC |OPENSSH |)PRIVATE KEY-----/, '私钥文本']
  ];
  function secretHints(s) {
    var hit = [];
    SECRET_HINTS.forEach(function (p) { if (p[0].test(s)) hit.push(p[1]) });
    return hit;
  }

  function renderShareCreate(d, sent, warnings) {
    var out = [];
    out.push(sec('① 已存到本站'));
    out.push('  ✓ 短链已生成（明文内容写进了本站数据库，任何拿到这条链接的人都能读）。');
    out.push(L('短码', or(d.code) + (String(d.code || '').length !== 8 ? '（接口约定是 8 位，这里长度不同，注意核对）' : '')));
    out.push(L('类型', or(d.kind, sent.kind) + '　内容 ' + H.bytes(sent.payload).length + ' 字节／' + sent.payload.length + ' 字符'));
    if (has(d.tool)) out.push(L('来源工具', d.tool));
    out.push(L('创建时间', or(d.createdAt) + (d.createdAt && !/T/.test(String(d.createdAt)) ? '（接口给的不是 RFC3339，照原样显示）' : '')));
    out.push(L('读取次数', d.hits == null ? '—（接口没回 hits）' : d.hits + ' 次（每次读取 +1）'));
    out.push('', sec('② 两条可复制的串'));
    out.push(L('分享地址 shareUrl', or(d.shareUrl)));
    out.push(L('站内页 pageUrl', or(d.pageUrl)));
    if (!has(d.shareUrl) || !has(d.pageUrl)) out.push('  ⚠ 接口少回了 shareUrl 或 pageUrl 中的一个：上面的空位就是缺的那条，别自己拼。');
    if (has(d.manageKey)) out.push(L('管理码', clip(String(d.manageKey), 80) + '（只有这一条：关掉本页就再也拿不到。持码人能覆盖这条记录——本工具不做覆盖，用得上它的是「收藏与历史云同步（无账号）」。没有码一样能读，撤回则只能让站长删。）'));
    out.push(L('区别', 'shareUrl 打开的是本站生成的跳转页（先给你看目标地址再跳）；pageUrl 是门户详情页带 #s=短码，打开后由本工具读回内容。'));
    out.push('', sec('③ 安全与隐私（如实声明）'));
    out.push('  · 内容是明文存的，没有加密、没有访问口令、不校验是谁在读：链接一旦外流就等于内容公开，撤回只能由站长删记录。');
    out.push('  · 不要放密码、令牌、API Key、身份证号、内部地址等敏感信息；上面的检查只会提醒，拦不住你手滑。');
    out.push('  · 匿名写入按来源 IP 限流（约每分钟 ' + SHARE_LIMIT + ' 次），连点会撞 429。');
    out.push('  · kind=url 的跳转页属于「开放跳转」：它只帮人转一次，不是安全机制，也不是白名单；别拿它证明目标可信。');
    out.push('  · 本工具会拒掉 javascript:／data: 这类伪协议和带凭据的地址，但服务端同样要有这份校验——前端拦截不等于安全。');
    if (warnings.length) { out.push('', sec('④ 本次的内容体检')); warnings.forEach(function (w, i) { out.push('  ' + (i + 1) + '. ' + w) }) }
    return out.join('\n');
  }

  function renderShareRead(d, code) {
    var out = [];
    var kind = String(d.kind || '').toLowerCase();
    out.push(sec('① 读回来了'));
    out.push(L('短码', code));
    out.push(L('类型', or(d.kind)));
    if (has(d.tool)) out.push(L('来源工具', d.tool));
    out.push(L('创建时间', or(d.createdAt)));
    if (has(d.updatedAt) && String(d.updatedAt) !== String(d.createdAt)) out.push(L('最后更新', d.updatedAt + '（这条被覆盖过：无账号同步用的就是持管理码的覆盖写）'));
    out.push(L('读取次数', d.hits == null ? '—（接口没回 hits）' : d.hits + ' 次（刚才这次已经算进去了：后端每读一次 +1）'));
    out.push('', sec('② 内容'));
    var p = d.payload == null ? '' : String(d.payload);
    if (!p) out.push('  （payload 是空的）');
    else out.push('  ' + clip(p, 6000));
    out.push(L('长度', p.length + ' 字符／' + H.bytes(p).length + ' 字节'));
    out.push('', sec('③ 解读'));
    if (kind === 'url') {
      var u = null, err = '';
      try { u = new URL(p) } catch (e) { err = clip(e.message, 60) }
      if (!u) out.push('  ⚠ 存的地址现在解析不了（' + err + '）：多半是当时存的东西被改过，或不是完整 URL。');
      else {
        out.push(L('主机', u.hostname + (u.port ? ':' + u.port : '')));
        out.push(L('路径', clip(u.pathname, 160)));
        out.push(L('协议', u.protocol.replace(':', '')));
        if (u.username || u.password) out.push('  ⚠ 这条地址带凭据（已隐藏不回显）：它被公开存在短链里，请立刻改掉那组凭据。');
        if (!/^https?:$/.test(u.protocol)) out.push('  ✗ 存的不是 http(s) 地址：接口本该拒掉这种内容，反馈给站长。');
        out.push('  跳转提示：这是本站跳转页做的转发，属于开放跳转，不代表目标地址可信；先看清主机名再决定点不点。');
      }
    } else if (kind === 'result') {
      try {
        var j = JSON.parse(p);
        out.push('  内容是 JSON，格式化如下：');
        out.push('  ' + clip(JSON.stringify(j, null, 2), 5000).split('\n').join('\n  '));
      } catch (e) { out.push('  内容按纯文本显示（不是 JSON，或还没写完就被存了）。') }
    } else if (kind === 'vault') {
      var vj = null;
      try { vj = JSON.parse(p) } catch (e) { vj = null }
      if (!vj || typeof vj !== 'object') out.push('  ✗ 标着 vault 却解析不了 JSON：这条快照已经写坏了，别拿它恢复本机数据（「收藏与历史云同步（无账号）」解析失败时会拒绝写入，这是设计而不是bug）。');
      else {
        var vc = [];
        ['fav', 'his', 'notes', 'inputs'].forEach(function (k) { vc.push(k + '=' + (Array.isArray(vj[k]) ? vj[k].length : '—')) });
        out.push('  这是一份收藏／历史快照（' + vc.join('　') + '）：本工具只读不写本机存储，恢复请去「收藏与历史云同步（无账号）」，把上面的短码粘进那里。');
        if (vj.app) out.push(L('快照来源', clip(String(vj.app), 60) + (vj.v == null ? '' : '　格式版本 v' + String(vj.v))));
        if (p.length > 6000) out.push('  ⚠ 快照比显示窗口长：上面截了前 6000 字符，完整内容用「下载结果」取（下载的是接口返回的渲染文本，不是原始 JSON）。');
      }
    } else if (kind) out.push('  类型不在 url／result／vault 之内（后端回了 "' + clip(kind, 40) + '"）：按原文显示，不做猜测解释。');
    else out.push('  接口没回 kind：无法判断内容类型，只按原文显示。');
    out.push('', sec('④ 说明'));
    out.push('  · 这条记录对任何拿到链接的人可读，没有口令；读一次就 +1 次计数。');
    out.push('  · 能不能改这条记录，取决于有没有创建时发的那串管理码：有码（且记录带码）才能覆盖，没码就只能等站长删。');
    out.push('  · 读取接口不会回吐管理码：能读到内容不等于能改内容。');
    return out.join('\n');
  }

  H.def('分享短链（存到本站）', '办公工具', '把地址或结果存到本站换一个 8 位短码，也能按短码读回来', '⇩', {
    title: '分享短链（内容存到本站数据库 · /portal/share）',
    sampleFill: function (box) {
      function setv(n, v) { if (n) { n.value = v; try { n.dispatchEvent(new Event('input', { bubbles: true })) } catch (e) { } } }
      function seto(n, v) { if (n) { n.value = v; try { n.dispatchEvent(new Event('change', { bubbles: true })) } catch (e) { } } }
      seto(box.querySelector('#nfsMode'), 'create');
      seto(box.querySelector('#nfsKind'), 'url');
      setv(box.querySelector('#nfsUrl'), 'https://example.com/reports/q3?utm_source=portal_share');
      setv(box.querySelector('#nfsText'), '');
      setv(box.querySelector('#nfsCode'), '');
    },
    mount: function (el) {
      el.innerHTML = '<div class="tool-bar">'
        + '<label class="tool-lbl">模式 <select class="tool-sel" id="nfsMode" aria-label="模式"><option value="create">创建短链</option><option value="read">读取短链</option></select></label>'
        + '<label class="tool-lbl" id="nfsKindWrap">内容类型 <select class="tool-sel" id="nfsKind" aria-label="内容类型"><option value="url">url（一个完整地址）</option><option value="result">result（一段结果文本）</option></select></label>'
        + '<label class="tool-lbl" id="nfsCacheWrap">带入本机输入缓存 <select class="tool-sel" id="nfsCache" aria-label="带入本机输入缓存"></select></label>'
        + '</div>'
        + '<label class="tool-lbl" id="nfsUrlWrap">要分享的地址 <input class="tool-in" id="nfsUrl" placeholder="https://example.com/page?id=1" aria-label="要分享的地址"></label>'
        + '<div id="nfsTextWrap"><label class="tool-lbl">要分享的结果文本<textarea class="tool-in" id="nfsText" rows="6" placeholder="把上面某个工具的结果粘过来，或点「带入本机输入缓存」" aria-label="要分享的结果文本"></textarea></label>'
        + '<label class="tool-lbl">来源工具名（可选，只是给读的人看的备注） <input class="tool-in" id="nfsTool" placeholder="例如 批量 URL 解析与拆分" aria-label="来源工具名"></label></div>'
        + '<label class="tool-lbl" id="nfsCodeWrap">短链或短码 <input class="tool-in" id="nfsCode" placeholder="https://本站/portal/share/AB3K9zQ2　或　#s=AB3K9zQ2　或　AB3K9zQ2" aria-label="短链或短码"></label>'
        + '<div class="tool-bar"><button class="primary tool-run">执行</button>'
        + '<button id="nfsCpShare" type="button">复制 shareUrl</button><button id="nfsCpPage" type="button">复制 pageUrl</button>'
        + '<button id="nfsOpenTool" type="button" style="display:none">在来源工具里打开</button>'
        + '<button class="tool-copy">复制结果</button><button class="tool-dl">下载结果</button></div>'
        + '<pre class="tool-out"></pre>';
      var q = function (id) { return el.querySelector('#' + id) };
      var lastOut = '', lastShare = '', lastPage = '', lastPayload = '', lastTool = '';

      function cacheOptions() {
        var sel = q('nfsCache'), keep = [];
        try {
          for (var i = 0; i < localStorage.length; i++) {
            var k = localStorage.key(i);
            if (k && k.indexOf('nex_in_') === 0) {
              var nm = k.slice(7);
              var v = localStorage.getItem(k);
              if (nm && typeof v === 'string') keep.push({ name: nm, len: v.length, val: v });
            }
          }
        } catch (e) { }
        keep.sort(function (a, b) { return a.name.localeCompare(b.name, 'zh-CN') });
        sel.innerHTML = '';
        var o0 = document.createElement('option');
        o0.value = '';
        o0.textContent = keep.length ? '（不带入，手填）' : '（本机没有可用的输入缓存）';
        sel.appendChild(o0);
        keep.forEach(function (it) {
          var o = document.createElement('option');
          o.value = it.name;
          o.textContent = it.name + '（' + it.len + ' 字符）';
          sel.appendChild(o);
        });
        return keep.length;
      }

      function syncMode() {
        var read = q('nfsMode').value === 'read';
        q('nfsCodeWrap').style.display = read ? '' : 'none';
        q('nfsKindWrap').style.display = read ? 'none' : '';
        q('nfsCacheWrap').style.display = read ? 'none' : '';
        q('nfsUrlWrap').style.display = (!read && q('nfsKind').value === 'url') ? '' : 'none';
        q('nfsTextWrap').style.display = (!read && q('nfsKind').value === 'result') ? '' : 'none';
        q('nfsCpShare').style.display = read ? 'none' : '';
      }
      q('nfsMode').onchange = syncMode;
      q('nfsKind').onchange = syncMode;
      syncMode();
      cacheOptions();

      // #s=短码 深链：门户主脚本只负责把码交给这里，读回来与渲染的口径只有一处（TOOLS.md ㉑「可分享结果页」）。
      // 取一次就清空，避免用户之后手动进本工具又被旧深链触发一次读取（读取会让 hits 增长）。
      var bootCode = '';
      try { if (window.__nexShareCode) { bootCode = String(window.__nexShareCode); window.__nexShareCode = '' } } catch (e) { }
      if (bootCode) {
        q('nfsMode').value = 'read';
        q('nfsCode').value = bootCode;
        syncMode();
        setTimeout(function () { var b = el.querySelector('.tool-run'); if (b) { try { b.click() } catch (e) { } } }, 0);
      }

      // 从本机输入缓存带入：存的是裸字符串，直接取值，不做 JSON.parse（解析失败也不能报错）
      q('nfsCache').onchange = function () {
        var nm = q('nfsCache').value;
        if (!nm) return;
        var v = '';
        try { v = localStorage.getItem('nex_in_' + nm) } catch (e) { v = '' }
        if (typeof v !== 'string' || !v) { if (window.toast) toast('这条缓存是空的（或浏览器不让读 localStorage）：请手填'); return }
        var kind = q('nfsKind').value;
        if (kind === 'url') {
          var first = v.split(/\r\n|\r|\n/).filter(function (x) { return x.trim() })[0] || '';
          var m = first.match(/https?:\/\/[^\s"'<>()\[\]]+/);
          if (!m) { if (window.toast) toast('这条缓存的第一行里没有 http(s) 地址：改用 result 类型，或手填地址'); return }
          q('nfsUrl').value = m[0];
        } else { q('nfsText').value = v }
        if (window.toast) toast('已从「' + nm + '」的输入缓存带入（' + v.length + ' 字符）');
      };

      H.bind(el, function () {
        var mode = q('nfsMode').value;
        lastShare = ''; lastPage = ''; lastPayload = ''; lastTool = '';
        q('nfsOpenTool').style.display = 'none';
        if (mode === 'read') {
          var ex = extractCode(q('nfsCode').value);
          if (!ex.code) throw new Error('认不出短码：' + ex.why + '。支持三种写法——完整短链（…/portal/share/短码）、站内页地址（…#s=短码）、直接粘 8 位短码');
          if (!/^[A-Za-z0-9_-]{4,64}$/.test(ex.code)) throw new Error('短码里含非法字符：只能有字母、数字、下划线和短横线（拿到的是「' + clip(ex.code, 40) + '」）');
          var restore = busy(el, '读取中…');
          H.set(el, '正在按短码读取…\n' + L('短码', ex.code) + '\n' + L('来源', ex.why));
          return shareReq('GET', '/' + encodeURIComponent(ex.code)).then(function (d) {
            d = d || {};
            lastPayload = d.payload == null ? '' : String(d.payload);
            lastTool = d.tool == null ? '' : String(d.tool);
            // 「可分享结果页」的落点：结果文本 + 来源工具名，就能把内容送回产生它的那个工具里继续编辑。
            if (String(d.kind || '').toLowerCase() === 'result' && lastTool && window.__nexPre && window.__nexPre[lastTool]) {
              q('nfsOpenTool').style.display = '';
              q('nfsOpenTool').textContent = '在「' + clip(lastTool, 24) + '」里打开';
            }
            lastOut = renderShareRead(d, ex.code);
            H.set(el, lastOut);
            restore();
          }, function (e) {
            var msg = (e && e.__cn) ? e.message : ('✗ ' + H.errText(e));
            H.set(el, [msg, '', L('短码', ex.code), L('识别方式', ex.why),
              '', '下一步：若提示「短链不存在」，核对码是否被复制漏位（8 位字母数字）；若提示限流，等一分钟再点一次；若说后端没就绪，先确认服务在跑。'].join('\n'));
            restore();
          });
        }

        var kind = q('nfsKind').value;
        if (kind !== 'url' && kind !== 'result') throw new Error('本工具只创建 url／result（当前选的是「' + clip(kind, 30) + '」）：vault 快照请去「收藏与历史云同步（无账号）」，它才会带管理码。');
        var payload = kind === 'url' ? (q('nfsUrl').value || '').trim() : (q('nfsText').value || '');
        var toolName = (q('nfsTool').value || '').trim();
        if (!payload) throw new Error(kind === 'url' ? '地址是空的：填一个完整 http(s) 地址再创建' : '结果是空的：把要分享的内容粘进来（或点「带入本机输入缓存」）');
        if (kind === 'url') {
          var bad = urlGuard(payload);
          if (bad) throw new Error(bad);
        }
        if (payload.length > SHARE_MAX) throw new Error(['内容超过 ' + SHARE_MAX + ' 字符（当前 ' + payload.length + ' 字符）：后端也会拒掉，这里先拦下省一次请求。',
          L('下一步', '精简后再存；要分享大文件请用下载而不是短链；本工具不替你截断，截断就等于改了内容')].join('\n'));
        var warns = [];
        var sh = kind === 'result' ? secretHints(payload) : [];
        if (sh.length) warns.push('⚠ 内容里看着像凭据的片段：' + sh.join('、') + '。短链内容是明文公开的，建议先脱敏（门户有「数据脱敏掩码」工具）；本工具只提醒，不替你删。');
        var uhost = '';
        if (kind === 'url') { try { uhost = new URL(payload).hostname } catch (e) { } }
        if (uhost && /^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|169\.254\.|\[::1\])/i.test(uhost)) warns.push('⚠ 目标是内网／本机地址（' + clip(uhost, 60) + '）：别人点开跳不到你的机器，只会以为是坏链接。');
        if (!/^https:/i.test(payload) && kind === 'url') warns.push('⚠ 目标是 http（非 https）：跳转后的内容在链路上是明文，别让页面里带敏感查询串。');
        if (payload.length > 4000) warns.push('提示：内容 ' + payload.length + ' 字符偏长，读的人要在小屏上滚动很久；考虑先摘要。');

        var body = { kind: kind, payload: payload };
        if (toolName) body.tool = toolName;
        var restore2 = busy(el, '写入本站…');
        H.set(el, [sec('正在写入'), '  类型 ' + kind + '　' + payload.length + ' 字符／' + H.bytes(payload).length + ' 字节',
          '  这一步会把明文内容写进本站数据库，成功后给一个 8 位短码。'].join('\n'));
        return shareReq('POST', '', body).then(function (d) {
          d = d || {};
          lastShare = d.shareUrl == null ? '' : String(d.shareUrl);
          lastPage = d.pageUrl == null ? '' : String(d.pageUrl);
          lastOut = renderShareCreate(d, { kind: kind, payload: payload }, warns);
          H.set(el, lastOut);
          restore2();
          if (!lastShare && !lastPage) { if (window.toast) toast('接口没回可复制的链接：见结果里的 ⚠'); }
        }, function (e) {
          var msg = (e && e.__cn) ? e.message : ('✗ ' + H.errText(e));
          H.set(el, [msg, '', L('本次尝试', kind === 'url' ? '创建 url 短链：' + clip(payload, 120) : '创建 result 短链：' + payload.length + ' 字符'),
            '', '内容没有被截断后偷偷重发：这次失败就是没写进去，换一个内容或稍后再点一次（连点会撞限流）。'].join('\n'));
          restore2();
        });
      });

      function copyOrToast(s) {
        if (!(navigator.clipboard && navigator.clipboard.writeText)) { if (window.toast) toast('这个浏览器没有剪贴板接口：请用「下载结果」取文本'); return }
        navigator.clipboard.writeText(s).then(
          function () { if (window.toast) toast('已复制内容，请手动粘进目标工具') },
          function () { if (window.toast) toast('浏览器不让复制：请用「下载结果」取文本') }
        );
      }
      q('nfsOpenTool').onclick = function () {
        if (!lastPayload) { if (window.toast) toast('还没有读回来的内容：先点「执行」读取一条短码'); return }
        if (!lastTool) { if (window.toast) toast('这条记录没写来源工具：内容已复制，请自己粘'); copyOrToast(lastPayload); return }
        if (!(window.__nexPre && window.__nexPre[lastTool])) { if (window.toast) toast('本机没有名为「' + clip(lastTool, 40) + '」的工具：内容已复制'); copyOrToast(lastPayload); return }
        var enc = '';
        try { enc = window.nexEnc ? String(window.nexEnc(lastPayload)) : '' } catch (e) { enc = '' }
        var url = location.origin + location.pathname + '?t=' + encodeURIComponent(lastTool) + '&d=' + encodeURIComponent(enc);
        // 通用「分享链接」按钮把内容写在 ?d= 里，长度受地址栏限制；超了就退回复制，不截断内容。
        if (!enc || url.length > 8000) { if (window.toast) toast('内容太长放不进地址（' + url.length + ' 字符）：已改为复制，请手动粘'); copyOrToast(lastPayload); return }
        location.href = url;
      };
      q('nfsCpShare').onclick = function () { copyBtn(q('nfsCpShare'), lastShare, function () { if (window.toast) toast('已复制 shareUrl') }) };
      q('nfsCpPage').onclick = function () { copyBtn(q('nfsCpPage'), lastPage, function () { if (window.toast) toast('已复制 pageUrl') }) };
      H.bindCopy(el, function () { return lastOut });
      H.download(el, 'share-result.txt', function () {
        if (!lastOut) throw new Error('还没有结果：先点「执行」创建或读取一条短链');
        return lastOut;
      });
    }
  });

  // 暴露纯逻辑：便于自测（同 ai.js 暴露 __nexAiFactory 的做法），门户主脚本不读它
  window.__nexNetflow = {
    createSseParser: createSseParser, parseHdrLines: parseHdrLines, renderSse: renderSse,
    parseOneUrl: parseOneUrl, renderUrlTool: renderUrlTool, hostToUnicode: hostToUnicode, splitQuery: splitQuery,
    extractCode: extractCode, urlGuard: urlGuard, renderShareRead: renderShareRead, renderShareCreate: renderShareCreate
  };
})();
