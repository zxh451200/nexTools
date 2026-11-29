/* NexTools 门户 · 分组「收藏与历史云同步（无账号）」（TOOLS.md ㉑「收藏/历史云同步」）
 *
 * 1 个工具：把本机的 收藏 / 历史 / 便签（输入草稿默认不带）打包成一份 JSON 快照，
 * 存成本站 /portal/share 的一条 kind=vault 记录；换设备时凭 8 位同步码读回来。
 * 后端契约（已冻结，前端只按契约调用，不自创字段）：
 *   POST /api/v1/portal/share        body {kind:'vault', payload:'<JSON 字符串>', tool:'…'}
 *        → data {code,kind,tool,shareUrl,pageUrl,hits,createdAt,manageKey,limit}
 *   PUT  /api/v1/portal/share/<code> body {payload:'<JSON 字符串>', manageKey:'…', tool:'…'}
 *        → data {code,kind,tool,hits,updatedAt,limit}
 *   GET  /api/v1/portal/share/<code> → data {code,kind,tool,payload,hits,createdAt,updatedAt,shareUrl}
 *   封套 {code,message,data}；code!==0 即失败，message 已是中文；vault 的 payload 必须是合法 JSON，上限 20000 字符。
 *   manageKey 只在创建时回吐一次、GET 永不回吐 —— 丢了就只能新建一条，无法再覆盖同一条。
 *
 * 本机只读这几个键：nex_fav / nex_his / nex_notes / nex_in_<工具名>；
 * 本工具自己的状态只写一个新键 nex_vault_cloud，其它 localStorage 键一律不碰。
 * ES5 写法；无外链依赖，只用原生 fetch + localStorage；输出全走 H.set（textContent），不拼 HTML。
 */
(function () {
  var H = (window.__nexH || {});
  if (!H.def) return;

  /* ---------- 显示层小工具（与本仓其它分组同一口径） ---------- */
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
  function fmtTs(v) {
    if (v == null || v === '') return '—';
    var n = typeof v === 'number' ? v : Date.parse(String(v));
    if (!isFinite(n)) return String(v) + '（不是可读时间，照原样显示）';
    try { return new Date(n).toLocaleString() } catch (e) { return String(v) }
  }
  // 中文与生僻字要按码点算字符数：后端限的是字符数，用 .length 会把代理对算成 2，本地判定就会偏乐观
  function cps(s) {
    s = String(s == null ? '' : s);
    try { return Array.from(s).length } catch (e) { return s.length }
  }
  // 「结论 → 下一步动作 → 细节」三层：全站错误口径，调用方只写内容，✗ 由 errText 统一加
  function three(concl, next, detail) {
    var lines = [concl, '  下一步：' + next];
    if (has(detail)) lines.push('  细节：' + detail);
    return lines.join('\n');
  }
  function cnError(msg) { var e = new Error(msg); e.__cn = 1; return e }
  function errText(e) {
    var m = (e && e.__cn) ? String((e && e.message) || '')
      : (H.errText ? H.errText(e) : String((e && e.message) || e || '未知错误'));
    return '✗ ' + m;
  }
  // 非本工具产生的错误（浏览器抛的、代码里随手 new Error 的）补一句通用下一步，不留光秃秃的原文
  function failText(e) {
    if (e && e.__cn) return errText(e);
    return errText(e) + '\n  下一步：先点「读取本机」确认本机数据与同步码还在，再重试一次；反复出现就把这段原文带给站长。';
  }

  /* ---------- 常量 ---------- */
  var NAME = '收藏与历史云同步（无账号）';
  var API = '/api/v1/portal/share';
  var LS_STATE = 'nex_vault_cloud';
  var PREFIX_IN = 'nex_in_';
  var APP = 'nextools-vault';
  var SNAP_V = 1;
  var BACKEND_CAP = 20000; // 后端单条 payload 上限（字符）
  var LOCAL_CAP = 19000;   // 本地先拦：给 JSON 包装与转义留余量，也省一次请求和配额
  var IN_CAP = 10000;      // 门户对单个 nex_in_* 的写入上限
  var TIMEOUT = 20000;
  var LIMITS = '新建 6 次/分钟/IP、覆盖 6 次/分钟/IP、读取 60 次/分钟/IP';

  /* ---------- 剪贴板：http 非安全上下文里根本没有 clipboard，https 下 writeText 也可能被策略拒 ---------- */
  function copyText(text, ok, failBack) {
    if (!text) { failBack('这一项还没有内容可复制'); return }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { ok() }, function () { legacyCopy(text, ok, failBack) });
    } else legacyCopy(text, ok, failBack);
  }
  function legacyCopy(text, ok, failBack) {
    var ta = document.createElement('textarea');
    ta.value = text; ta.style.position = 'fixed'; ta.style.top = '0'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.focus(); ta.select();
    var done = false;
    try { done = document.execCommand('copy') } catch (e) { done = false }
    document.body.removeChild(ta);
    if (done) ok(); else failBack('浏览器不让脚本写剪贴板（http 非安全上下文常见）：内容已选中，请按 Ctrl/⌘+C');
  }
  function lsReason(e) {
    var n = e && e.name;
    var head = n === 'QuotaExceededError' ? 'localStorage 空间已满'
      : n === 'SecurityError' ? '浏览器按安全策略拒绝写入（无痕/隐私模式常见）'
        : '浏览器拒绝写入本机存储（可能空间已满或处无痕模式）';
    return head + '（浏览器原文：' + clip(String((e && e.message) || n || e), 60) + '）';
  }

  /* ---------- 本机存储：读四类 + 自己的状态键 ---------- */
  function lsGet(k) { try { return localStorage.getItem(k) } catch (e) { return null } }
  function safeArr(k) {
    var a; try { a = JSON.parse(lsGet(k)) } catch (e) { a = null }
    return Array.isArray(a) ? a : [];
  }
  function lsKeys() {
    var a = [];
    try { for (var i = 0; i < localStorage.length; i++) { var k = localStorage.key(i); if (k != null) a.push(k) } } catch (e) { }
    return a;
  }
  function readLocal() {
    var fav = [];
    safeArr('nex_fav').forEach(function (x) { var s = x == null ? '' : String(x); if (s) fav.push(s) });
    var his = [];
    safeArr('nex_his').forEach(function (x) {
      var n = (x && x.n != null) ? String(x.n) : '';
      if (n) his.push({ n: n, at: (x && typeof x.at === 'number') ? x.at : null });
    });
    var notes = [];
    safeArr('nex_notes').forEach(function (x) {
      var t = (x && x.t != null) ? String(x.t) : '';
      if (t) notes.push({ t: t, at: (x && typeof x.at === 'number') ? x.at : null });
    });
    var inputs = [];
    lsKeys().forEach(function (k) {
      if (k.indexOf(PREFIX_IN) !== 0) return;
      var tool = k.slice(PREFIX_IN.length);
      if (!tool) return;
      var v = lsGet(k); if (typeof v !== 'string') v = '';
      inputs.push({ tool: tool, len: cps(v), value: v });
    });
    inputs.sort(function (a, b) { return String(a.tool) < String(b.tool) ? -1 : String(a.tool) > String(b.tool) ? 1 : 0 });
    return { fav: fav, his: his, notes: notes, inputs: inputs };
  }
  function stateOf() {
    var s; try { s = JSON.parse(lsGet(LS_STATE)) } catch (e) { s = null }
    if (!s || typeof s !== 'object' || Array.isArray(s)) return { code: '', manageKey: '', updatedAt: null, savedAt: null };
    return {
      code: s.code == null ? '' : String(s.code),
      manageKey: s.manageKey == null ? '' : String(s.manageKey),
      updatedAt: (typeof s.updatedAt === 'number') ? s.updatedAt : (s.updatedAt == null ? null : String(s.updatedAt)),
      savedAt: (typeof s.savedAt === 'number') ? s.savedAt : null
    };
  }
  // 只动 nex_vault_cloud 这一个键；失败只写进正文说明原因，不影响其它任何数据
  function saveState(obj) {
    try { localStorage.setItem(LS_STATE, JSON.stringify(obj)); return '' }
    catch (e) {
      return '本机同步码没能存进 ' + LS_STATE + '（' + lsReason(e) + '）：这次操作本身仍然成功，但下次进来要重新粘同步码才能接着覆盖。';
    }
  }

  /* ---------- 快照：组装 / 归一 ---------- */
  function buildSnap(local, f) {
    return {
      app: APP, v: SNAP_V, savedAt: Date.now(),
      fav: f.fav ? local.fav : [],
      his: f.his ? local.his : [],
      notes: f.notes ? local.notes : [],
      inputs: f.inputs ? local.inputs.map(function (x) { return { tool: x.tool, len: x.len, value: x.value } }) : []
    };
  }
  // 远端 payload 可能来自旧版本或被别的实现写过：逐项归一，坏项丢弃并计数，不整批失败
  function normalize(raw) {
    var drop = [];
    var fav = [];
    (Array.isArray(raw.fav) ? raw.fav : (drop.push('fav 不是数组，按空处理'), [])).forEach(function (x) { var s = x == null ? '' : String(x); if (s) fav.push(s) });
    var his = [];
    (Array.isArray(raw.his) ? raw.his : (drop.push('his 不是数组，按空处理'), [])).forEach(function (x) {
      var n = (x && x.n != null) ? String(x.n) : '';
      if (n) his.push({ n: n, at: (x && typeof x.at === 'number') ? x.at : null }); else drop.push('一条历史没有名称');
    });
    var notes = [];
    (Array.isArray(raw.notes) ? raw.notes : (drop.push('notes 不是数组，按空处理'), [])).forEach(function (x) {
      var t = (x && x.t != null) ? String(x.t) : '';
      if (t) notes.push({ t: t, at: (x && typeof x.at === 'number') ? x.at : null }); else drop.push('一条便签没有内容');
    });
    var inputs = [];
    (Array.isArray(raw.inputs) ? raw.inputs : (drop.push('inputs 不是数组，按空处理'), [])).forEach(function (x) {
      var tool = (x && x.tool != null) ? String(x.tool) : '';
      var val = (x && x.value != null) ? String(x.value) : '';
      if (!tool || /[\u0000-\u001f\u007f]/.test(tool) || tool.length > 120) { drop.push('一个草稿键名不合法（空、含控制字符或超 120 字符）'); return }
      inputs.push({ tool: tool, len: cps(val), value: val });
    });
    return {
      fav: fav, his: his, notes: notes, inputs: inputs,
      savedAt: (typeof raw.savedAt === 'number') ? raw.savedAt : null,
      v: raw.v, drop: drop,
      empty: !fav.length && !his.length && !notes.length && !inputs.length
    };
  }

  /* ---------- 合并（只按值去重，重复项本机优先） ---------- */
  function mergeFav(a, b) {
    var list = [], seen = {};
    a.concat(b).forEach(function (s) { if (!seen[s]) { seen[s] = 1; list.push(s) } });
    return list;
  }
  function mergeByKey(a, b, key) {
    var list = [], seen = {};
    a.concat(b).forEach(function (x) { var k = x[key]; if (!seen[k]) { seen[k] = 1; list.push(x) } });
    return list;
  }

  /* ---------- 请求层：三类失败分开（fetch reject / 非 2xx 或 code≠0 / code=0 但 data 缺） ---------- */
  var NEXT_BY_STATUS = {
    400: 'payload 不是合法 JSON、kind 不在 url／result／vault 之内，或字段不在契约里：这里发的是固定契约，出现 400 请把整段正文带给站长核对后端版本。',
    403: '这一功能被站长关了，或内容被服务端策略拦下：联系站长，别反复重试。',
    404: '这条记录不存在或已被清理：核对 8 位码有没有漏位（O/0、l/1 最容易认错），或直接把整条 #s= 链接粘进输入框。',
    413: '快照超过后端 ' + BACKEND_CAP + ' 字符上限：取消勾选「包含输入草稿」（草稿最占体积），或先用「我的数据导出（收藏 / 历史 / 便签）」把数据存成文件。',
    429: '匿名接口限流（' + LIMITS + '）：等一分钟再点一次，不要连点。',
    500: '后端内部错误（多半是数据库写入失败）：稍后重试一次，仍失败就把这段原文给站长看后端日志。',
    502: '网关到后端这一跳出错：确认后端进程活着；刚重启过就等它起来再点。',
    503: '服务暂不可用：稍后再试，反复出现请看后端日志。'
  };

  function req(method, path, body) {
    var ctl = window.AbortController ? new AbortController() : null;
    var timed = false, timer = null;
    if (ctl) timer = setTimeout(function () { timed = true; try { ctl.abort() } catch (e) { } }, TIMEOUT);
    function clearTimer() { if (timer) { clearTimeout(timer); timer = null } }
    var init = { method: method, headers: { accept: 'application/json' }, credentials: 'same-origin' };
    if (body != null) {
      init.headers['content-type'] = 'application/json;charset=utf-8';
      init.body = typeof body === 'string' ? body : JSON.stringify(body);
    }
    if (ctl) init.signal = ctl.signal;
    return fetch(API + path, init).then(function (res) {
      return res.text().then(function (txt) {
        clearTimer();
        var j = null;
        try { j = JSON.parse(txt) } catch (e) { }
        var isObj = (j !== null && typeof j === 'object' && !Array.isArray(j));
        var msg = (isObj && j.message != null) ? oneLine(j.message) : '';
        if (!isObj) {
          throw cnError([
            '接口没按契约回 {code,message,data}（HTTP ' + res.status + ' ' + oneLine(res.statusText || '') + '）。',
            '  下一步：' + (NEXT_BY_STATUS[res.status] || '确认后端版本带 /portal/share 这条路由；本工具只按契约调用，不会自己编数据。'),
            '  细节：响应开头「' + clip(oneLine(String(txt).replace(/<[^>]*>/g, ' ')), 160) + '」'
          ].join('\n'));
        }
        if (!res.ok || (j.code != null && Number(j.code) !== 0)) {
          if (Number(j.code) === 0 && !res.ok) {
            throw cnError([
              '后端回了 code=0，但 HTTP 状态是 ' + res.status + '（实现与契约不一致）。',
              '  下一步：先别当成功——内容可能没落库；把这一句反馈给站长，并重新点一次上传确认。'
            ].join('\n'));
          }
          throw cnError([
            has(msg) ? '后端给的中文原因：' + clip(msg, 400)
              : 'HTTP ' + res.status + (res.statusText ? ' ' + oneLine(res.statusText) : '') + (j.code != null ? '（code=' + j.code + '）' : '') + '，接口没给出中文原因。',
            '  下一步：' + (NEXT_BY_STATUS[res.status] || NEXT_BY_STATUS[Number(j.code)] || '这个状态码不在接口约定里：先确认后端版本带这条路由，反复出现就把原文带给站长排查，别一直重试。'),
            '  细节：' + method + ' ' + API + path
          ].join('\n'));
        }
        if (j.data == null || typeof j.data !== 'object' || Array.isArray(j.data)) {
          throw cnError([
            '后端回了 code=0 但没有 data 对象（实现与契约不一致）。',
            '  下一步：请把「/portal/share 返回缺少 data」反馈给站长，等修好再用；这里不猜字段。'
          ].join('\n'));
        }
        return j.data;
      }, function () {
        clearTimer();
        throw cnError([
          '响应体没能读完（连接中途断掉）。',
          '  下一步：重试一次；持续失败说明这一跳不稳，换一个网络再试。'
        ].join('\n'));
      });
    }, function () {
      clearTimer();
      if (timed) {
        throw cnError([
          '等待超过 ' + Math.round(TIMEOUT / 1000) + ' 秒，前端先放弃了这次请求。',
          '  下一步：本站与后端之间某一跳太慢，稍后再试；反复出现就换一个网络。'
        ].join('\n'));
      }
      throw cnError([
        H.errText ? H.errText(new Error('Failed to fetch')) : '请求没从浏览器发出去（后端没起、跨域或被浏览器拦截）。',
        '  下一步：确认后端在跑（go run ./cmd/server），并且本页由后端同源打开——用 vite dev 直接开 tools.html 时接口在另一个端口，会被同源策略挡住。',
        '  顺带确认：后端版本要带 portal share 接口，太旧的版本没有 /portal/share 这条路由；这不是你填的内容有问题。'
      ].join('\n'));
    });
  }

  // 同步码可以写成三种形态，照原样传给后端归一；这里只负责从输入里认出码来
  function extractCode(s) {
    var t = String(s == null ? '' : s).trim();
    if (!t) return { code: '', why: '输入框是空的' };
    var m;
    if ((m = t.match(/#s=([A-Za-z0-9_-]{4,64})/))) return { code: m[1], why: '从 #s= 片段里取出的' };
    if ((m = t.match(/\/portal\/share\/([A-Za-z0-9_-]{4,64})/))) return { code: m[1], why: '从 /portal/share/ 路径里取出的' };
    if ((m = t.match(/[?&]code=([A-Za-z0-9_-]{4,64})/))) return { code: m[1], why: '从 ?code= 查询串里取出的' };
    if ((m = t.match(/^https?:\/\/[^\s]+/i))) {
      var seg = t.split(/[\/?#]/).filter(Boolean).pop() || '';
      if (/^[A-Za-z0-9_-]{4,64}$/.test(seg)) return { code: seg, why: '地址认不出标准格式，退而取最后一段（可能取错，请核对）' };
      return { code: '', why: '看着是完整地址，但里面找不到形如 8 位的码段：确认链接有没有被截断' };
    }
    if (/^[A-Za-z0-9_-]{4,64}$/.test(t)) return { code: t, why: '直接就是同步码' };
    return { code: '', why: '既不是可识别的链接也不是同步码（里面混了空格或中文；同步码是 8 位字母数字）' };
  }
  function pageUrlFor(code) { return location.origin + location.pathname + '#s=' + code }

  /* ---------- 正文渲染 ---------- */
  function flagsOff(f) {
    var off = [];
    if (!f.fav) off.push('收藏');
    if (!f.his) off.push('历史');
    if (!f.inputs) off.push('输入草稿');
    if (!f.notes) off.push('便签');
    return off;
  }
  function countsText(snap) {
    return '收藏 ' + snap.fav.length + ' 条／历史 ' + snap.his.length + ' 条／便签 ' + snap.notes.length + ' 条／输入草稿 ' + snap.inputs.length + ' 项';
  }
  function modeLabel(m) { return m === 'cloud' ? '以云端为准' : m === 'merge' ? '合并去重' : '以本机为准' }

  function localText(local, st) {
    var inChars = 0;
    local.inputs.forEach(function (x) { inChars += x.value.length });
    var all = JSON.stringify(buildSnap(local, { fav: 1, his: 1, notes: 1, inputs: 1 }));
    var def = JSON.stringify(buildSnap(local, { fav: 1, his: 1, notes: 1, inputs: 0 }));
    var lines = [];
    lines.push(sec('① 本机现在有什么（只读 nex_fav / nex_his / nex_notes / nex_in_*）'));
    lines.push(L('收藏', local.fav.length + ' 条（门户上限 120，存的只是工具名）'));
    lines.push(L('历史', local.his.length + ' 条（上限 30，去重后最新在前）'));
    lines.push(L('输入草稿', local.inputs.length + ' 项，合计 ' + inChars + ' 字符（单项上限 ' + IN_CAP + ' 字符，存的是各工具上次填的内容）'));
    lines.push(L('便签', local.notes.length + ' 条（上限 50）'));
    lines.push(L('四类全带的快照', cps(all) + ' 字符／' + fmtSize(H.bytes(all).length) + '（含 JSON 包装；后端单条上限 ' + BACKEND_CAP + ' 字符）'));
    lines.push(L('按默认勾选（不带草稿）', cps(def) + ' 字符／' + fmtSize(H.bytes(def).length)));
    if (local.inputs.length) lines.push('  草稿键名：' + clip(local.inputs.map(function (x) { return x.tool }).join('、'), 240));
    lines.push('  真正吃体积的是输入草稿，所以默认不勾；收藏与历史本来就很小。');
    lines.push('', sec('② 本机存的同步状态（只动 ' + LS_STATE + ' 这一个键）'));
    if (st.code) {
      lines.push(L('同步码', st.code + '（' + st.code.length + ' 位；接口约定 8 位）'));
      lines.push(L('页面地址', pageUrlFor(st.code)));
      lines.push(L('管理码', st.manageKey ? '本机有 → 点上传会直接覆盖这一条（PUT）' : '本机没有 → 这条只能读，点上传会新建另一条'));
      lines.push(L('云端更新时间', fmtTs(st.updatedAt)));
      lines.push(L('本机那份 savedAt', fmtTs(st.savedAt)));
    } else {
      lines.push('  （没有同步码：下一次「上传/覆盖到云端」是新建一条，不是覆盖）');
    }
    lines.push('', sec('③ 上传之前先把话说清'));
    lines.push('  · 上传会把内容变成一条公开记录：任何人拿到这 8 位同步码（或那条 #s= 链接）都能读，没有账号、没有口令、没有加密，服务端明文存。');
    lines.push('  · 草稿里可能有口令、密钥、内部地址或私密文本：勾上「包含输入草稿」就等于把它们公开给拿到码的人。');
    lines.push('  · 覆盖要用创建时拿到的管理码；丢了就再也无法覆盖同一条，只能新建，而旧那条仍然人人可读。');
    lines.push('  · 匿名接口有配额（' + LIMITS + '），连点会撞 429。');
    lines.push('', sec('④ 下一步'));
    lines.push('  要备份 → 点「上传/覆盖到云端」；要在别的设备取回 → 在那台设备粘同步码点「用同步码恢复」；只想看两边差多少 → 点「只看差异」（它不写任何东西）。');
    lines.push(privacyTail());
    return lines.join('\n');
  }

  function privacyTail() {
    return [
      '', sec('边界与隐私（如实说）'),
      '  · 无账号 = 一个随机 8 位短码 + 一个管理码，仅此而已：没有加密、没有访问口令，服务端明文存 payload，任何拿到码的人都能读。',
      '  · 管理码是这条记录唯一的写凭证，只在创建时返回一次，GET 不会回吐它。丢了就再也无法覆盖同一条，只能新建一条并改用新码。',
      '      本机把它存在 ' + LS_STATE + '：清浏览器数据、换设备、无痕模式都会丢，请另存一份到密码管理器。',
      '  · 同步的是收藏／历史／便签／（可选）输入草稿，不含登录态：恢复不会让你变成已登录用户，也不会带走任何令牌。',
      '  · 限流：新建 6 次/分钟/IP、读取 60 次/分钟/IP、覆盖 6 次/分钟/IP；单条 payload 上限 ' + BACKEND_CAP + ' 字符（这里本地先按 ' + LOCAL_CAP + ' 拦一次，免得白占配额）。',
      '  · 撤回：接口没有删除能力，写进去的内容只能请站长删记录；删掉本机文件、清本机同步码都不等于云端没了。',
      '  · 服务器没起或后端没开这个接口时 fetch 会直接失败（浏览器原文 Failed to fetch），上面会把原因和下一步写清楚，不是你填的内容有问题。',
      '  · 本工具只读 nex_fav / nex_his / nex_notes / nex_in_*，只写 nex_vault_cloud 与恢复回来的那几类；其它 localStorage 键一律不碰。'
    ].join('\n');
  }

  function uploadText(d, method, snap, jsonChars, warns, st) {
    var code = String(or(d.code, st.code || ''));
    var lines = [];
    lines.push(sec('① 已经写到云端（' + (method === 'PUT' ? '覆盖同一条 · PUT' : '新建一条 · POST') + '）'));
    lines.push(L('同步码', code || '—（接口没回 code：这条记录在本机存不下，请反馈站长）'));
    if (code) lines.push(L('同步码长度', code.length + ' 位' + (code.length === 8 ? '' : '（接口约定 8 位，这里不同，注意核对）')));
    lines.push(L('页面地址（拿这个换设备恢复）', code ? pageUrlFor(code) : '—'));
    if (has(d.pageUrl)) lines.push(L('接口 pageUrl', or(d.pageUrl)));
    if (has(d.shareUrl)) lines.push(L('分享地址 shareUrl', or(d.shareUrl)));
    if (method === 'POST') {
      lines.push(L('管理码', has(d.manageKey) ? String(d.manageKey) : '—（接口没回 manageKey：这条记录今后只能读、不能覆盖）'));
    } else {
      lines.push(L('管理码', '沿用本机已有的那一个，不重复回显（它已在 ' + LS_STATE + ' 里）'));
    }
    lines.push(L('类型', or(d.kind, 'vault')));
    lines.push(L('本次包含', countsText(snap)));
    if (snap.__off && snap.__off.length) lines.push(L('本次没包含', snap.__off.join('、') + '（快照里这几类写的是空数组）'));
    lines.push(L('快照字符数', jsonChars + ' 字符（本地按码点统计，上限 ' + BACKEND_CAP + '）'));
    lines.push(L('创建时间', fmtTs(d.createdAt)));
    lines.push(L('更新时间', fmtTs(d.updatedAt)));
    lines.push(L('读取次数', d.hits == null ? '—（接口没回 hits）' : d.hits + ' 次（每次读取 +1）'));
    lines.push('', sec('② 本机已记住这一条（写进 ' + LS_STATE + '）'));
    lines.push('  ' + (st.manageKey ? '同步码与管理码都存下了：下次点上传会覆盖这一条，不再新建。' : '只存下了同步码：下次点上传会新建另一条记录。'));
    lines.push('', sec('③ 一定先看懂再关页面'));
    lines.push('  · 管理码丢了就只能新建一条，永远无法再覆盖这条记录：请现在把「同步码 + 管理码」另存一份到密码管理器或本机文件（下面的下载按钮存的就是这段结果文本）。');
    lines.push('  · 内容是明文公开的：任何拿到同步码的人都能读，没有口令；撤回只能请站长删记录。');
    lines.push('  · 换设备取回：在新设备上打开本工具 → 粘同步码 → 「用同步码恢复」；恢复时 GET 拿不到管理码，新设备只能读。');
    if (warns.length) { lines.push('', sec('④ 本次的提醒')); warns.forEach(function (w, i) { lines.push('  ' + (i + 1) + '. ' + w) }) }
    lines.push(privacyTail());
    return lines.join('\n');
  }

  function restoreText(code, d, snap, rows, stAfter) {
    var lines = [];
    lines.push(sec('① 读回来了（同步码 ' + code + '）'));
    lines.push(L('类型', or(d.kind, 'vault')));
    lines.push(L('快照版本', snap.v == null ? '—（快照没写 v，按 v' + SNAP_V + ' 结构处理）' : String(snap.v)));
    lines.push(L('云端 savedAt', fmtTs(snap.savedAt)));
    lines.push(L('云端创建／更新时间', fmtTs(d.createdAt) + ' ／ ' + fmtTs(d.updatedAt)));
    lines.push(L('读取次数', d.hits == null ? '—' : d.hits + ' 次（刚才这次已经算进去了）'));
    lines.push(L('云端内容', countsText(snap)));
    lines.push('', sec('② 按所选冲突处理写回了本机（只动 nex_fav / nex_his / nex_notes / nex_in_*）'));
    if (!rows.length) lines.push('  （没有可写的类别：云端四类都是空的，本机一律未改动）');
    rows.forEach(function (r) { lines.push('  · ' + r) });
    if (snap.drop.length) {
      lines.push('', sec('③ 云端快照里被丢掉的项'));
      snap.drop.slice(0, 12).forEach(function (x) { lines.push('  · ' + x) });
      if (snap.drop.length > 12) lines.push('  …共 ' + snap.drop.length + ' 条提示');
      lines.push('  丢弃只影响这次恢复，云端记录没被改写；出现这些说明快照来自旧版本或被别的实现写过。');
    }
    lines.push('', sec('④ 这条记录现在能不能覆盖'));
    lines.push('  本机管理码：' + (stAfter.manageKey ? '有（沿用本机创建时存下的那一个）→ 可以直接覆盖' : '无 → 只能读，不能再覆盖；要改内容只能新建一条并用新的同步码'));
    if (!stAfter.manageKey) lines.push('  ⚠ GET 接口不回吐管理码，这是设计如此：管理码只在创建那一次返回。想继续覆盖这一条，得回到当初创建它的那台设备（它的 ' + LS_STATE + ' 里还有）。');
    lines.push('  同步码 ' + code + '　页面地址 ' + pageUrlFor(code));
    lines.push(privacyTail());
    return lines.join('\n');
  }

  function pad(n) { var s = String(n); return s + '  '.repeat(Math.max(0, 8 - s.length)) }

  function diffText(code, d, snap, local, st, mode) {
    var merged = {
      fav: mergeFav(local.fav, snap.fav).length,
      his: mergeByKey(local.his, snap.his, 'n').length,
      notes: mergeByKey(local.notes, snap.notes, 't').length,
      inputs: mergeByKey(local.inputs, snap.inputs, 'tool').length
    };
    var lines = [];
    lines.push(sec('① 差异对照（这一步不写本机、不写云端，看完再决定）'));
    lines.push('  类别            本机        云端        合并后（按值去重、重复项本机优先）');
    lines.push('  收藏            ' + pad(local.fav.length) + pad(snap.fav.length) + merged.fav + ' 条');
    lines.push('  历史            ' + pad(local.his.length) + pad(snap.his.length) + merged.his + ' 条');
    lines.push('  便签            ' + pad(local.notes.length) + pad(snap.notes.length) + merged.notes + ' 条');
    lines.push('  输入草稿        ' + pad(local.inputs.length) + pad(snap.inputs.length) + merged.inputs + ' 项');
    lines.push('', sec('② 时间'));
    lines.push(L('云端 savedAt（打包那一刻）', fmtTs(snap.savedAt)));
    lines.push(L('云端 updatedAt（服务器给的）', fmtTs(d.updatedAt)));
    lines.push(L('本机记录的 savedAt', fmtTs(st.savedAt)));
    lines.push(L('当前冲突处理选项', modeLabel(mode)));
    if (snap.savedAt != null && st.savedAt != null && snap.savedAt > st.savedAt) {
      lines.push('  ⚠ 云端那份比本机记的那份新：这台机器可能有还没上传的改动，选「以云端为准」会把它们换掉。');
    }
    lines.push('', sec('③ 云端这份包含哪些类别'));
    var empty = [];
    if (!snap.fav.length) empty.push('收藏');
    if (!snap.his.length) empty.push('历史');
    if (!snap.notes.length) empty.push('便签');
    if (!snap.inputs.length) empty.push('输入草稿');
    lines.push(empty.length ? '  这几类是空的：' + empty.join('、') + '（上传时没勾，或本来就没数据）。本工具不会用空数组去清本机。' : '  四类都有内容。');
    lines.push('', sec('④ 下一步'));
    lines.push('  · 想把云端刷新成最新本机数据 → 点「上传/覆盖到云端」（需要管理码）。');
    lines.push('  · 想把云端取回来 → 上方选好冲突处理再点「用同步码恢复」。');
    lines.push('  · 这里没有「一键删除云端」：接口不提供删除能力，前端不假装能做。');
    lines.push(privacyTail());
    return lines.join('\n');
  }

  /* ---------- 工具定义 ---------- */
  H.def(NAME, '生活工具', '把本机收藏/历史/便签存成一条云端快照，换设备用同步码取回（无账号）', '☁', {
    title: '收藏与历史云同步（无账号 · /portal/share 的 vault 类型）',
    sample: '示例同步码 aB3K9zQ2 只演示格式，本站没有这条记录：点「用同步码恢复」会返回「不存在」，属正常。',
    // DOM 里唯一的 textarea.tool-in / input.tool-in 是恢复码框；唯一的 select 是冲突处理
    samples: ['aB3K9zQ2'],
    sampleSel: ['local'],
    mount: function (el) {
      el.innerHTML =
        '<div class="tool-bar">'
        + '<button class="primary tool-run" type="button">读取本机</button>'
        + '<button id="vcUp" type="button">上传/覆盖到云端</button>'
        + '<button id="vcPull" type="button">用同步码恢复</button>'
        + '<button id="vcDiff" type="button">只看差异</button>'
        + '<button id="vcCp" type="button">复制同步码</button>'
        + '<button id="vcClr" type="button">清除本机同步码</button>'
        + '<button class="tool-copy" type="button">复制结果</button>'
        + '<button class="tool-dl" type="button">下载结果</button>'
        + '</div>'
        + '<label class="tool-lbl">同步码／链接<textarea class="tool-in" id="vcCode" rows="2" style="width:100%" placeholder="粘 8 位同步码，或整条链接（#s=AB3K9zQ2 与 /portal/share/AB3K9zQ2 都认）" aria-label="同步码或链接"></textarea></label>'
        + '<div class="tool-bar">'
        + '<label class="tool-lbl"><input type="checkbox" id="vcFav" checked> 包含收藏</label>'
        + '<label class="tool-lbl"><input type="checkbox" id="vcHis" checked> 包含历史</label>'
        + '<label class="tool-lbl"><input type="checkbox" id="vcInputs"> 包含输入草稿</label>'
        + '<label class="tool-lbl"><input type="checkbox" id="vcNotes" checked> 包含便签</label>'
        + '</div>'
        + '<div class="tool-bar"><label class="tool-lbl">冲突处理 <select class="tool-sel" id="vcMode" aria-label="冲突处理">'
        + '<option value="local" selected>以本机为准</option>'
        + '<option value="cloud">以云端为准</option>'
        + '<option value="merge">合并去重</option>'
        + '</select></label>'
        + '<span style="font-size:12px;color:#6e8bb6">合并只按值去重：收藏按名字、历史按名称、便签按内容、草稿按工具名且重复项本机优先。</span></div>'
        + '<pre class="tool-out"></pre>';

      function q(id) { return el.querySelector('#' + id) }
      var lastOut = '', lastCode = '';

      function flags() {
        return { fav: q('vcFav').checked, his: q('vcHis').checked, inputs: q('vcInputs').checked, notes: q('vcNotes').checked };
      }
      function mode() { return q('vcMode').value }
      function toast(m) { try { if (window.toast) window.toast(m) } catch (e) { } }
      function busy(btn, label) {
        if (!btn) return function () { };
        var old = btn.textContent;
        btn.disabled = true; btn.textContent = label || '处理中…';
        return function () { btn.disabled = false; btn.textContent = old };
      }
      // 主按钮走 H.bind；其余六个按钮共用这层包装：同步抛错与异步 reject 都落成三层中文
      function run(btn, fn, label) {
        var restoreBtn = busy(btn, label);
        try {
          var r = fn();
          if (r && typeof r.then === 'function') {
            return r.then(function () { restoreBtn() }, function (e) { lastOut = failText(e); H.set(el, lastOut); restoreBtn() });
          }
        } catch (e) { lastOut = failText(e); H.set(el, lastOut) }
        restoreBtn();
        return undefined;
      }

      /* GET + 三道校验：kind、JSON 可解析、app 标记；任一不过都不写本机 */
      function fetchVault(code) {
        return req('GET', '/' + encodeURIComponent(code)).then(function (d) {
          d = d || {};
          if (String(d.kind || '').toLowerCase() !== 'vault') {
            throw cnError(three('这条记录不是云同步快照（kind=「' + or(d.kind, '接口没回 kind') + '」）。',
              '换成本工具「上传」时拿到的 8 位码；「分享短链」建的 url／result 短码读不出快照，本工具也不会替你改写那条记录。'));
          }
          var rawTxt = d.payload == null ? '' : String(d.payload);
          var obj = null;
          try { obj = JSON.parse(rawTxt) } catch (e) {
            throw cnError(three('读到了记录，但 payload 不是合法 JSON：后端本该卡住这种内容。',
              '用「分享短链（存到本站）」的读取模式看原文，再决定是否请站长删掉这条；本工具不会猜测它的结构。',
              '内容开头「' + clip(oneLine(rawTxt), 120) + '」'));
          }
          if (!obj || typeof obj !== 'object' || Array.isArray(obj)) {
            throw cnError(three('payload 解出来不是对象，不是一份快照。',
              '确认这个码对应的是本工具上传出来的记录。'));
          }
          if (obj.app !== APP) {
            throw cnError(three('这不是本门户的快照（app 字段是「' + or(obj.app, '缺失') + '」，应为「' + APP + '」）。',
              '换成自己上传的那条码；字段对不上的快照硬写回本机容易把数据弄坏。'));
          }
          return { data: d, snap: normalize(obj) };
        });
      }

      /* 1) 读取本机（主按钮，纯本地，不发请求） */
      H.bind(el, function () {
        lastOut = localText(readLocal(), stateOf());
        H.set(el, lastOut);
      });

      /* 2) 上传/覆盖到云端：本机已有 {code,manageKey} 走 PUT，否则 POST 新建 */
      q('vcUp').onclick = function () {
        return run(q('vcUp'), function () {
          var local = readLocal(), st = stateOf(), f = flags();
          var snap = buildSnap(local, f);
          snap.__off = flagsOff(f);
          var total = snap.fav.length + snap.his.length + snap.notes.length + snap.inputs.length;
          if (!total) throw cnError(three('快照是空的：所选类别在本机都没有数据。',
            '先在门户里收藏几个工具或写条便签，或勾上「包含输入草稿」；不要为一条空记录占用一个短码。'));
          var json = JSON.stringify(snap);
          var chars = cps(json);
          if (chars > LOCAL_CAP) {
            var draftChars = 0;
            snap.inputs.forEach(function (x) { draftChars += x.value.length });
            throw cnError(three('太长：' + chars + ' 字符，超过本地拦的 ' + LOCAL_CAP + '（后端单条上限 ' + BACKEND_CAP + ' 字符），这里不发请求，免得白占一次配额。',
              '取消勾选输入草稿／历史，或先用「我的数据导出（收藏 / 历史 / 便签）」把数据存成文件，只上传小的那份。',
              '输入草稿 ' + snap.inputs.length + ' 项、合计 ' + draftChars + ' 字符，通常最占体积；本工具不替你截断——截断就等于改了内容。'));
          }
          var warns = [];
          if (f.inputs) warns.push('你勾选了「包含输入草稿」：草稿里可能有口令、密钥、内部地址或私密文本，它们会明文变成任何人可读的公开记录。');
          if (f.notes || f.his) warns.push('便签与历史也在上传范围内：历史里全是工具名，便签常写私人事项，确认过再走下一步。');
          if (!st.code || !st.manageKey) warns.push('本机没有可用的管理码：这一次是新建一条（POST）。如果以前上传过，旧那条会一直留在服务器上，请自行记下这次的码。');

          var method, path, body;
          if (st.code && st.manageKey) {
            method = 'PUT'; path = '/' + encodeURIComponent(st.code);
            body = { payload: json, manageKey: st.manageKey, tool: NAME };
          } else {
            method = 'POST'; path = '';
            body = { kind: 'vault', payload: json, tool: NAME };
          }
          H.set(el, ['正在' + (method === 'PUT' ? '覆盖云端那一条…' : '新建云端记录…'),
            L('请求', method + ' ' + API + path),
            L('大小', chars + ' 字符／' + fmtSize(H.bytes(json).length)),
            L('包含', countsText(snap)),
            '  这一步会把明文快照写进本站数据库，之后任何拿到同步码的人都能读。'].join('\n'));

          return req(method, path, body).then(function (d) {
            d = d || {};
            var next = {
              code: String(or(d.code, st.code || '')),
              manageKey: method === 'POST' ? String(d.manageKey == null ? '' : d.manageKey) : st.manageKey,
              updatedAt: (d.updatedAt == null ? null : d.updatedAt),
              savedAt: snap.savedAt
            };
            lastCode = next.code;
            if (next.code) {
              var w = saveState(next);
              if (w) warns.push(w);
            } else {
              warns.push('接口没回 code：本机无法记住这条记录，下次进来还得重新粘码（' + LS_STATE + ' 未写入）。');
            }
            if (method === 'POST' && !next.manageKey) warns.push('接口这次没回 manageKey：这条记录今后只能读、不能覆盖。');
            if (next.code && next.code.length !== 8) warns.push('拿到的同步码不是 8 位（「' + clip(next.code, 40) + '」）：与接口约定不符，请反馈站长。');
            lastOut = uploadText(d, method, snap, chars, warns, next);
            H.set(el, lastOut);
            toast('已' + (method === 'PUT' ? '覆盖' : '写入') + '云端' + (next.code ? '：同步码 ' + next.code : ''));
          });
        }, '写入中…');
      };

      /* 3) 用同步码恢复：GET → 校验 → 按冲突处理写回本机 */
      q('vcPull').onclick = function () {
        return run(q('vcPull'), function () {
          var raw = q('vcCode').value;
          var ex = extractCode(raw);
          if (!ex.code) {
            throw cnError(three('认不出同步码：' + ex.why + '。',
              '支持三种写法——8 位同步码（AB3K9zQ2）、站内页地址（…#s=AB3K9zQ2）、短链接口地址（…/portal/share/AB3K9zQ2），整条粘进来即可。',
              '当前输入「' + clip(oneLine(raw), 80) + '」'));
          }
          var m = mode();
          H.set(el, ['正在读取并准备写回本机…',
            L('同步码', ex.code), L('识别方式', ex.why), L('冲突处理', modeLabel(m)),
            '  注意：每读一次，云端那条记录的读取计数就 +1。'].join('\n'));

          return fetchVault(ex.code).then(function (r) {
            var snap = r.snap, local = readLocal();
            var cloud = { fav: snap.fav, his: snap.his, notes: snap.notes, inputs: snap.inputs };
            var mine = { fav: local.fav, his: local.his, notes: local.notes, inputs: local.inputs };
            var rows = [], wrote = 0, failed = [];

            [['收藏', 'fav', 'nex_fav'], ['历史', 'his', 'nex_his'], ['输入草稿', 'inputs', ''], ['便签', 'notes', 'nex_notes']].forEach(function (p) {
              var label = p[0], k = p[1], key = p[2];
              var cArr = cloud[k], lArr = mine[k];
              if (!cArr.length) {
                rows.push(label + '：云端这一类是空的（上传时没勾，或本来没数据）→ 跳过，不清本机，本机仍是 ' + lArr.length + ' 条');
                return;
              }
              if (m === 'local' && lArr.length) {
                rows.push(label + '：以本机为准且本机已有 ' + lArr.length + ' 条 → 保留本机，未写入（云端那份 ' + cArr.length + ' 条仍留在云上）');
                return;
              }
              var fin;
              if (m === 'cloud') fin = cArr.slice();
              else if (m === 'merge') fin = k === 'fav' ? mergeFav(lArr, cArr) : mergeByKey(lArr, cArr, k === 'his' ? 'n' : k === 'notes' ? 't' : 'tool');
              else fin = cArr.slice(); // 本机是空的：直接拿云端那份

              if (k === 'inputs') {
                var okN = 0, skipLong = 0, skipKey = 0;
                fin.forEach(function (x) {
                  if (x.value.length > IN_CAP) { skipLong++; return }
                  try { localStorage.setItem(PREFIX_IN + x.tool, x.value); okN++ } catch (e) { skipKey++; failed.push(x.tool) }
                });
                if (okN) wrote++;
                rows.push(label + '：覆盖前本机 ' + lArr.length + ' 项 → 恢复后写入 ' + okN + ' 项（键为 ' + PREFIX_IN + '<工具名>）'
                  + (skipLong ? '；跳过 ' + skipLong + ' 项超 ' + IN_CAP + ' 字符的草稿（门户缓存本来就有这个上限）' : '')
                  + (skipKey ? '；' + skipKey + ' 项写失败（见下方原因）' : ''));
                return;
              }
              try { localStorage.setItem(key, JSON.stringify(fin)) } catch (e) {
                failed.push(label);
                rows.push(label + '：写入失败（' + lsReason(e) + '）→ 本机仍是原来的 ' + lArr.length + ' 条');
                return;
              }
              wrote++;
              rows.push(label + '：覆盖前本机 ' + lArr.length + ' 条 → 恢复后 ' + fin.length + ' 条（写进 ' + key + '）');
            });

            // 状态键：同一个码且本机有管理码就沿用；否则 manageKey 置空（GET 拿不到它）
            var old = stateOf();
            var keepKey = (old.code === ex.code && old.manageKey) ? old.manageKey : '';
            var next = { code: ex.code, manageKey: keepKey, updatedAt: (r.data.updatedAt == null ? null : r.data.updatedAt), savedAt: snap.savedAt };
            var w = saveState(next);
            if (w) rows.push('同步状态：' + w);
            lastCode = ex.code;
            if (failed.length) rows.push('⚠ 有内容没写进去：' + failed.join('、') + '。云端记录没被改动，处理好存储问题后再点一次「用同步码恢复」。');

            lastOut = restoreText(ex.code, r.data, snap, rows, next)
              + (wrote ? '\n\n  结论：本机数据已按「' + modeLabel(m) + '」更新（写入 ' + wrote + ' 类）。门户的收藏与历史列表要刷新页面才会重画。'
                : '\n\n  结论：这次没有写入任何本机数据（云端是空的，或本机在非空类别上全部保留），云端记录也未改动。');
            H.set(el, lastOut);
            toast(keepKey ? '已恢复：' + countsText(snap) : '已恢复；但这条记录在本机没有管理码，只能读、不能再覆盖');
          });
        }, '恢复中…');
      };

      /* 4) 只看差异：GET 远端 + 读本机，不写任何一边 */
      q('vcDiff').onclick = function () {
        return run(q('vcDiff'), function () {
          var ex = extractCode(q('vcCode').value);
          var why = ex.why;
          var code = ex.code;
          if (!code) { code = stateOf().code; why = '输入框为空，用的是本机 ' + LS_STATE + ' 里存的同步码' }
          if (!code) throw cnError(three('没有可比对的同步码：输入框是空的，本机也还没存过记录。',
            '先把同步码粘进上方框（或先点一次「上传/覆盖到云端」建立记录），再来看差异。'));
          H.set(el, ['正在比对云端与本机（不写本机、不写云端）…', L('同步码', code), L('来源', why)].join('\n'));
          return fetchVault(code).then(function (r) {
            lastOut = diffText(code, r.data, r.snap, readLocal(), stateOf(), mode());
            lastCode = code;
            if (r.snap.drop.length) lastOut += '\n  ⚠ 云端快照里有 ' + r.snap.drop.length + ' 项没被认出来，上面的对照表只统计了能认出的部分。';
            H.set(el, lastOut);
          });
        }, '比对中…');
      };

      /* 5) 复制同步码：只复制码本身（管理码不混在里面，免得被随手发到群里） */
      q('vcCp').onclick = function () {
        var code = lastCode || stateOf().code;
        if (!code) {
          lastOut = '⚠ ' + three('还没有可复制的同步码：本机没存过记录，这次也没上传或恢复成功。',
            '先点「读取本机」看状态，或点「上传/覆盖到云端」新建一条，成功后正文里就会给出同步码。');
          H.set(el, lastOut);
          return;
        }
        copyText(code, function () { toast('已复制同步码 ' + code + '（管理码不在这一段里：那是覆盖用的凭证，请单独另存）') },
          function (why2) { H.set(el, errText(cnError(three('复制失败：' + why2, '手动选中结果正文里的同步码，或直接复制那条 #s= 页面地址。', '本机同步码仍是 ' + code)))) });
      };

      /* 6) 清除本机同步码：只删 nex_vault_cloud 这一个键，数据本身一律不碰 */
      q('vcClr').onclick = function () {
        var st = stateOf();
        try { localStorage.removeItem(LS_STATE) } catch (e) {
          H.set(el, errText(cnError(three('本机同步码没清掉：' + lsReason(e),
            '换到普通窗口再点一次，或手动删掉 ' + LS_STATE + ' 这一个键（别删其它键）。'))));
          return;
        }
        lastCode = '';
        lastOut = [sec('已清除本机同步码（只删了 ' + LS_STATE + ' 这一个键）'),
          L('清掉的同步码', or(st.code, '（本来就没有）')),
          L('清掉的管理码', st.manageKey ? '有（随本键一起删除）' : '无'),
          '', '【重要】云端那条记录一点都没被动过：它仍然能被任何拿到 ' + or(st.code, '同步码') + ' 的人读到。',
          '  下一步：如果内容不该再公开，把同步码交给站长删记录（接口没有删除能力）；如果还想继续覆盖它，必须找回当初的同步码与管理码——管理码只在本机这份和创建那一次的响应里出现过。',
          '  收藏／历史／便签／输入草稿都没有被碰：清除同步码不等于清空数据；要清数据请用「我的数据导出」或浏览器的存储管理。'].join('\n');
        H.set(el, lastOut);
      };

      H.bindCopy(el, function () { return lastOut });
      H.download(el, 'nextools-云同步.txt', function () {
        if (!lastOut) throw new Error('还没有结果：先点「读取本机」看看本机有几条数据');
        return lastOut;
      });

      // 首次进来就把本机状态摆出来，不让用户对着空白输出发呆
      lastOut = localText(readLocal(), stateOf());
      H.set(el, lastOut);
    }
  });
})();
