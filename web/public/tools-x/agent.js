/* NexTools 门户 · 分组「AI 工具链编排」（TOOLS.md ⑰ 工具链 Agent：一句话目标 → AI 自动串联多个工具完成）
 *
 * 三个接口都是本站自己的，不出网、不引第三方库（契约照后端源码，前端只调用、不改后端）：
 *   GET  /api/v1/portal/api/catalog → {code:0,data:{limit,honesty,tools:[{name,params,notes}]}}
 *   POST /api/v1/portal/ai/chat     body {system,prompt,temperature} → {code:0,data:{content,model}}
 *   POST /api/v1/portal/api/run     body {tool,input,options}        → {code:0,data:{tool,inputBytes,output,notes?}}
 *   失败一律 code≠0 + 中文 message；/portal/ai/chat 的 prompt 上限 8000 字符（binding 校验），
 *   /portal/api/run 单 IP 每分钟 30 次、单次输入 65536 字节，未配密钥时回「AI 上游还没配置：…」。
 *
 * 本工具的价值不在「让模型说话」，而在**模型说的话要过本站白名单**：catalog 是唯一合法工具集，
 * 清单里没的名字整条计划拒绝执行；步数上限锁死 8（等于一次点击最多 8 次 run，撞不满 30 次/分钟的额度）；
 * 输入字节数在本机先拦，不把注定被后端拒的请求发出去。
 *
 * 输出全部走 H.set（textContent），不拼 HTML，没有注入面；不新增常驻定时器，只有按钮态在 Promise 收尾时还原；
 * 每次写结果前检查容器是否已脱离文档（detached），离开工具后迟到的响应不再往页面里写东西。 */
(function () {
  var H = window.__nexH;
  if (!H) return;

  var CAT_API = '/api/v1/portal/api/catalog';
  var RUN_API = '/api/v1/portal/api/run';
  var AI_API = '/api/v1/portal/ai/chat';
  var AI_PROMPT_LIMIT = 8000;   // 后端 binding:"required,max=8000"，超了只回「请求参数不正确」，看不出原因
  var MAX_INPUT_BYTES = 65536;  // 后端 maxInputBytes = 64 << 10
  var MAX_STEPS = 8;            // 与 run 的 30 次/分钟额度对齐，页面上也把这个数写死为上限
  var PREVIEW = 300;            // 未勾「显示完整输出」时每步只摊前 300 字

  var NOT_CFG = /ai_not_configured|上游还没配置|NEXADMIN_PORTAL_AI_KEY/i;

  var CAT_HINT = '下一步：这份目录由本站后端提供（GET /api/v1/portal/api/catalog），先确认服务在跑（go run ./cmd/server）且页面与接口同源。'
    + '后端没起时本页没有可串联的清单——门户里「计算转换」「开发工具」分组的哈希、Base64/Hex/Base32、进制转换、CRC32/FNV、颜色、命名风格、UUID 全在浏览器本机算，'
    + '不需要后端，可以先手动一步步点那些工具。';
  var AI_UNCFG = '站点还没接入模型，排不出计划。\n'
    + '下一步：这是服务器侧配置，你自己在页面上填不了——请站长设置 NEXADMIN_PORTAL_AI_BASE_URL（任一 OpenAI 兼容上游，DeepSeek／豆包／Qwen／Ollama 都行）、'
    + 'NEXADMIN_PORTAL_AI_KEY、NEXADMIN_PORTAL_AI_MODEL（不填则默认 deepseek-chat）后重启服务。\n'
    + '在这之前，请直接用门户里对应的单步工具（哈希／编解码／进制／校验／颜色／命名风格／UUID 都在「计算转换」「开发工具」分组，纯本机计算）。';
  var AI_HINT = '下一步：这一趟的「排计划」只能由模型给，本站不替它兜底编步骤——把目标写得更像流程（先做什么、再做什么、用什么算法），'
    + '或原样重试一次；持续失败请让站长看服务端日志里的上游返回（本工具不碰密钥，也不直连任何外部域名）。';
  var LIMIT_HINT = '下一步：等一分钟再点，连点只会一直撞额度。本站的额度是 /portal/ai/chat 与 /portal/api/run 各按来源 IP 计算，'
    + '一次完整编排最多用 1 次问答 + ' + MAX_STEPS + ' 次执行；想少烧额度就调小「最多步数」，或先用「只看计划不执行」把计划确认好再跑。';

  /* ---------------- 显示层小工具（与本仓其他分组同一口径） ---------------- */
  function sec(t) { return '【' + t + '】' }
  function L(k, v) { return '  ' + k + ': ' + v }
  function oneLine(s) { return String(s == null ? '' : s).replace(/\s+/g, ' ').trim() }
  function clip(s, n) {
    s = s == null ? '' : String(s);
    n = n || 200;
    if (s.length <= n) return s;
    return s.slice(0, n) + '…（截断显示，原长 ' + s.length + ' 字符）';
  }
  function grp(n) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',') }
  function detached(el) { return !document.body || !document.body.contains(el) }

  // 本文件自己写好的中文三层文案要用 __cn 标记：errText 再套一层就会把「（库原文：…）」越叠越长
  function cnErr(msg) { var e = new Error(msg); e.__cn = 1; return e }
  function why(e) { return (e && e.__cn) ? String(e.message) : H.errText(e) }

  // 纯文本表格要按「显示宽度」补空格，否则中文列会错位：CJK 与全角按 2 格算
  function dwidth(s) {
    var n = 0;
    s = String(s == null ? '' : s);
    for (var i = 0; i < s.length; i++) {
      var c = s.charCodeAt(i);
      var wide = (c >= 0x1100 && c <= 0x115f) || (c >= 0x2e80 && c <= 0x303e) || (c >= 0x3041 && c <= 0x33ff)
        || (c >= 0x3400 && c <= 0x4dbf) || (c >= 0x4e00 && c <= 0x9fff) || (c >= 0xa000 && c <= 0xa4cf)
        || (c >= 0xac00 && c <= 0xd7a3) || (c >= 0xf900 && c <= 0xfaff) || (c >= 0xfe30 && c <= 0xfe6f)
        || (c >= 0xff00 && c <= 0xff60) || (c >= 0xffe0 && c <= 0xffe6);
      n += wide ? 2 : 1;
    }
    return n;
  }
  function padTo(s, w) {
    s = String(s == null ? '' : s);
    var gap = w - dwidth(s);
    while (gap-- > 0) s += ' ';
    return s;
  }
  function tableOf(cols, rows) {
    var w = [], i, j;
    for (i = 0; i < cols.length; i++) {
      w[i] = dwidth(cols[i]);
      for (j = 0; j < rows.length; j++) if (dwidth(rows[j][i]) > w[i]) w[i] = dwidth(rows[j][i]);
    }
    function line(cells) {
      var out = '';
      for (var k = 0; k < cells.length; k++) out += padTo(cells[k], w[k]) + (k === cells.length - 1 ? '' : '  ');
      return out.replace(/\s+$/, '');
    }
    var lines = [line(cols)];
    for (i = 0; i < rows.length; i++) lines.push(line(rows[i]));
    return lines.join('\n');
  }

  /* ---------------- 本站接口（本文件唯一的出口，不引任何外部域名） ---------------- */
  // 统一把「请求没发出去 / HTTP 非 2xx / code≠0」三种失败压成一句中文，下一步动作由各调用点补
  function ask(url, method, body) {
    var init = { method: method, headers: { accept: 'application/json' }, cache: 'no-store', credentials: 'same-origin' };
    if (body != null) {
      init.headers['content-type'] = 'application/json;charset=utf-8';
      init.body = JSON.stringify(body);
    }
    return fetch(url, init).catch(function (e) {
      // 这一句已经是「结论＋细节」，标成中文文案，别让调用点再套一层 errText
      throw cnErr('请求没发出去（' + method + ' ' + url + '）：本站后端没起、断网，或被浏览器拦下。细节：' + H.errText(e));
    }).then(function (resp) {
      return resp.text().then(function (txt) {
        var j = null;
        try { j = JSON.parse(txt) } catch (e) { }
        var msg = '';
        if (j && (j.message || j.reason)) msg = String(j.message || j.reason);
        else {
          var ex = oneLine(String(txt || '').replace(/<[^>]*>/g, ' ')).slice(0, 120);
          msg = ex ? '响应不是 JSON（多半被静态服务拦下或后端没起）；原文片段：' + ex : 'HTTP ' + resp.status + ' 空响应';
        }
        if (resp.status === 429 || /过于频繁|too many/i.test(msg)) {
          var ra = '';
          try { ra = resp.headers && resp.headers.get ? (resp.headers.get('Retry-After') || '') : '' } catch (e) { }
          var err = cnErr('接口限流：' + msg + '（请' + (ra ? ' ' + ra + ' 秒后' : ' 1 分钟后') + '再试；连点只会一直撞额度）');
          err.__limited = 1;
          throw err;
        }
        if (!resp.ok || !j || j.code !== 0) {
          var e2 = cnErr('接口这趟没走通：' + msg + '（细节：' + method + ' ' + url + '，HTTP ' + resp.status + '）');
          e2.__backend = msg;
          throw e2;
        }
        return j.data;
      });
    });
  }

  // 目录是唯一合法工具白名单：先拿到清单，再谈计划
  function loadCatalog() {
    return ask(CAT_API, 'GET', null).then(function (d) {
      var arr = (d && d.tools) || null;
      if (!arr || !arr.length) throw cnErr('目录是空的（data.tools 一项都没有）：后端版本可能没带 portalapi 模块。');
      var list = [], seen = {};
      for (var i = 0; i < arr.length; i++) {
        var t = arr[i] || {};
        var n = typeof t.name === 'string' ? t.name.replace(/^\s+|\s+$/g, '') : '';
        if (!n || seen[n]) continue;
        seen[n] = 1;
        list.push({ name: n, params: t.params ? String(t.params) : '', notes: t.notes ? String(t.notes) : '' });
      }
      if (!list.length) throw cnErr('目录里的每一项都没有可用的 name 字段，拿不出白名单。');
      return { list: list, limit: (d && d.limit ? String(d.limit) : ''), honesty: (d && d.honesty ? String(d.honesty) : '') };
    });
  }

  /* ---------------- 计划：给模型的 system、发请求、宽松解析 ---------------- */
  function sysFor(cat, max, allowChain) {
    var lines = [];
    lines.push('你是本站工具门户的「工具链编排器」。你只能使用下面这份接口清单里的工具，一步都不能超出。');
    lines.push('可用工具（tool 名必须逐字来自这份清单，含点号与大小写；参数放 options）：');
    for (var i = 0; i < cat.list.length; i++) {
      var t = cat.list[i];
      lines.push('- ' + t.name + '：' + (t.params || '无 options') + (t.notes ? '（' + t.notes + '）' : ''));
    }
    lines.push('输出格式：只返回一个 JSON 对象，形如');
    lines.push('{"steps":[{"tool":"hash.sha256","input":"要处理的字符串","options":{"key":""},"why":"这一步在做什么"}]}');
    lines.push('规则：');
    lines.push('1) 不要输出任何解释文字，不要用 markdown 代码块围栏，不要加注释——只给 JSON。');
    lines.push('2) tool 必须是上面清单里的名字；清单里没有的名字一律视为编造，本站会整条计划拒绝执行。');
    lines.push('3) input 是字符串，允许两个占位符：{{prev}} 代表上一步的输出，{{input}} 代表用户给的起始输入。第一步没有上一步，不要用 {{prev}}。');
    lines.push('4) options 是普通对象，不需要参数时给 {}；option 的取值必须落在清单写明的范围内，不要自己发明参数名。');
    lines.push('5) 步数不超过 ' + max + ' 步；一步能做完就不要拆成两步，不要为了凑数加无用步骤。');
    lines.push('6) ' + (allowChain
      ? '用户允许把上一步结果接到下一步，需要串联时就用 {{prev}}；不需要接续的步骤照常用 {{input}} 或字面内容。'
      : '用户没允许接续：input 里不要出现 {{prev}}，只能用 {{input}} 或字面内容。'));
    lines.push('7) 目标里若要求依赖浏览器能力的动作（画布绘图、图像/音视频/3D、读写本地文件、发外部请求），这份清单做不到：'
      + '不要编造工具名去假装做了，能省就省掉这一步，并把限制写进最后一步的 why。');
    return lines.join('\n');
  }

  function promptFor(goal, seed, max, cat) {
    return '目标：' + goal
      + '\n起始输入（{{input}} 的取值）：' + (seed === '' ? '（用户没给起始输入，需要内容时请写在 input 字面量里）' : seed)
      + '\n最多步数：' + max
      + '\n可用工具名（只能从这里逐字挑）：' + cat.list.map(function (t) { return t.name }).join(', ')
      + '\n请给出步骤计划，只返回 JSON。';
  }

  // 模型爱把 JSON 包在 ```json 里，先剥围栏；剥完还是解不开才认输
  function unfence(s) {
    s = String(s == null ? '' : s).replace(/^\s+|\s+$/g, '');
    if (s.indexOf('```') !== 0) return s;
    var nl = s.indexOf('\n');
    if (nl < 0) return s;
    s = s.slice(nl + 1);
    var end = s.lastIndexOf('```');
    if (end >= 0) s = s.slice(0, end);
    return s.replace(/^\s+|\s+$/g, '');
  }

  function plainObj(v) { return (v && typeof v === 'object' && !Array.isArray(v)) ? v : {} }

  // 宽松解析：整段 JSON.parse → 抓第一个大括号块 → 仍失败就点名报错并附原文
  function parsePlan(raw) {
    var s = unfence(raw);
    var obj = null;
    try { obj = JSON.parse(s) } catch (e) { obj = null }
    if (obj == null) {
      var m = /\{[\s\S]*\}/.exec(s);
      if (m) { try { obj = JSON.parse(m[0]) } catch (e2) { obj = null } }
    }
    if (!obj || typeof obj !== 'object' || Array.isArray(obj)) {
      throw cnErr('模型没按 JSON 返回，无法排计划。下一步：把目标写得更像流程（「先…再…最后…」），或原样重试一次。'
        + '细节：模型原文如下（最多贴 400 字）——\n' + clip(s, 400));
    }
    var steps = obj.steps;
    if (!steps) throw cnErr('模型返回的 JSON 里没有 steps 数组。下一步：原样重试一次；持续如此说明上游没遵守 system 里的格式约定，请让站长换一个指令跟随更稳的模型。'
      + '细节：拿到的顶层键 = ' + Object.keys(obj).join(', '));
    if (!Array.isArray(steps)) throw cnErr('模型返回的 steps 不是数组（是 ' + typeof steps + '）。下一步：原样重试一次。');
    var out = [];
    for (var i = 0; i < steps.length; i++) {
      var st = steps[i];
      if (!st || typeof st !== 'object') { out.push({ tool: '', input: '', options: {}, why: '（模型给的第 ' + (i + 1) + ' 步不是对象）' }); continue }
      var tool = typeof st.tool === 'string' ? st.tool.replace(/^\s+|\s+$/g, '') : '';
      var inp = st.input == null ? '' : (typeof st.input === 'string' ? st.input : JSON.stringify(st.input));
      out.push({ tool: tool, input: inp, options: plainObj(st.options), why: st.why ? String(st.why) : '' });
    }
    if (!out.length) throw cnErr('模型给了一个空计划（steps 长度为 0）。下一步：把目标写具体些，例如点名要用的算法（SHA-256、Base64、十六进制）。');
    return out;
  }

  // 本地校验：白名单 / options 形态 / 步数上限——这一段是本工具的核心，不接受「模型说了算」
  function validate(plan, cat, max) {
    var names = {}, k;
    for (k = 0; k < cat.list.length; k++) names[cat.list[k].name] = 1;
    var bad = [];
    for (k = 0; k < plan.length; k++) {
      var n = plan[k].tool;
      if (!n) { bad.push('（第 ' + (k + 1) + ' 步没有 tool 名）'); continue }
      if (!names[n] && bad.indexOf(n) < 0) bad.push(n);
    }
    var cut = 0;
    if (plan.length > max) { cut = plan.length - max; plan = plan.slice(0, max) }
    var rows = [];
    for (k = 0; k < plan.length; k++) {
      rows.push({
        index: k + 1, tool: plan[k].tool, input: plan[k].input, options: plan[k].options, why: plan[k].why,
        output: '', ms: null, ok: null, error: '', skipped: false, bytes: null, notes: ''
      });
    }
    return { rows: rows, bad: bad, cut: cut };
  }

  function resolveInput(row, seed, prev) {
    var note = [];
    var s = String(row.input == null ? '' : row.input);
    if (s.indexOf('{{prev}}') >= 0) {
      if (row.index === 1) note.push('第 1 步没有上一步，它写的 {{prev}} 代入了空串');
      s = s.split('{{prev}}').join(prev == null ? '' : prev);
    }
    if (s.indexOf('{{input}}') >= 0) {
      if (seed === '') note.push('第 ' + row.index + ' 步的 {{input}} 代入了空串（起始输入框没填）');
      s = s.split('{{input}}').join(seed);
    }
    var left = /{{(prev|input)}}/.exec(s);
    if (left) note.push('第 ' + row.index + ' 步还留着没替换的占位符 ' + left[0] + '，已按原文送给接口');
    return { text: s, note: note };
  }

  /* ---------------- 渲染（纯文本，全走 H.set） ---------------- */
  function stepTable(rows, ranAny) {
    var cols = ['序号', '工具名', '输入摘要', '输出摘要', '耗时', '结论'];
    var body = [];
    for (var i = 0; i < rows.length; i++) {
      var r = rows[i];
      var outSum = r.ok === true ? clip(oneLine(r.output), 44)
        : r.ok === false ? '—'
          : '（未执行）';
      // 结论列只贴失败的第一句，「下一步」那些留给下面的逐步明细，否则表格会被撑歪
      var failFirst = String(r.error || '').split('\n')[0];
      var concl = r.ok === true ? '成功'
        : r.ok === false ? '失败：' + clip(oneLine(failFirst), 44)
          : r.skipped ? '已跳过（前一步失败后停下）'
            : ranAny ? '未执行' : '仅计划';
      body.push([String(r.index), r.tool || '（无名）', clip(oneLine(r.input), 44) || '（空）', outSum,
        r.ms == null ? '—' : r.ms + ' ms', concl]);
    }
    return tableOf(cols, body);
  }

  function detailBlock(rows, full) {
    var out = [];
    for (var i = 0; i < rows.length; i++) {
      var r = rows[i];
      var seg = ['· 第 ' + r.index + ' 步  ' + (r.tool || '（无名）') + '  ' + (r.ok === true ? '[成功]' : r.ok === false ? '[失败]' : '[未执行]')];
      if (r.why) seg.push('    模型说明: ' + clip(oneLine(r.why), 160));
      seg.push('    实际输入: ' + (full ? r.input : clip(r.input, PREVIEW)));
      if (r.options && Object.keys(r.options).length) seg.push('    options: ' + JSON.stringify(r.options));
      if (r.ok === true) {
        seg.push('    输出: ' + (full ? r.output : clip(r.output, PREVIEW)));
        if (r.bytes != null) seg.push('    接口回执: 本次送出输入 ' + grp(r.bytes) + ' 字节（上限 ' + grp(MAX_INPUT_BYTES) + '）' + (r.notes ? '；' + r.notes : ''));
      } else if (r.ok === false) seg.push('    失败原因: ' + r.error);
      else if (r.skipped) seg.push('    未执行原因: ' + (r.error || '前一步失败后已停下，避免继续撞错误'));
      out.push(seg.join('\n'));
    }
    return out.join('\n');
  }

  function boundaryBlock(cat) {
    return [
      '· 能串联的只有本站开放接口清单里的纯计算项（本次目录 ' + cat.list.length + ' 个：哈希 / HMAC、Base64、Base32、Hex、URL、进制、CRC32、FNV-1a、颜色、命名风格、UUID）。',
      '· 门户里依赖浏览器能力的工具（画布绘图、图像与音视频处理、3D、读写本地文件、麦克风摄像头）不在这份清单里，模型排不出来，本站也不会替它补一个假工具。',
      '· 计划来自模型，只是建议：本站会先按目录白名单硬校验，再逐步执行；清单里没有的工具名会让整条计划拒绝执行。',
      '· AI 上游要服务器侧配置 NEXADMIN_PORTAL_AI_KEY（连同 BASE_URL / MODEL），前端拿不到也碰不到密钥；没配时这一步只能给出引导。',
      '· /portal/api/run 单 IP 每分钟 30 次、单次输入 65536 字节，所以步数上限锁在 ' + MAX_STEPS + ' 步；'
        + '中间一步失败就停下，前面已成功的步骤全部保留。',
      cat.honesty ? '· 后端目录自己的说明：' + cat.honesty : '',
      cat.limit ? '· 后端目录里的限额原文：' + cat.limit : ''
    ].filter(function (x) { return x }).join('\n');
  }

  function render(state) {
    var cat = state.cat, rows = state.rows, L2 = [];
    L2.push(sec('目标'));
    L2.push('  ' + clip(state.goal, 400));
    L2.push('');
    L2.push(sec('本次口径'));
    L2.push(L('执行方式', state.planOnly ? '只看计划不执行（按你选的模式或点了「只出计划」）' : '直接执行'));
    L2.push(L('接续上一步', state.chain ? '允许（计划里的 {{prev}} 会代成上一步输出）' : '不允许（每步只用自己的 input 与起始输入）'));
    L2.push(L('最多步数', state.max + ' 步（本站硬上限 ' + MAX_STEPS + '）'));
    L2.push(L('目录', '从 ' + CAT_API + ' 取到 ' + cat.list.length + ' 个可串联工具'));
    if (state.model) L2.push(L('模型', state.model));
    L2.push(L('总耗时', state.totalMs == null ? '—' : state.totalMs + ' ms'));
    L2.push('');
    L2.push(sec('计划'));
    if (state.cut) L2.push('  模型给了 ' + (rows.length + state.cut) + ' 步，超出你设的上限，已截断掉后面 ' + state.cut + ' 步（下面只列实际保留的）。');
    else L2.push('  共 ' + rows.length + ' 步，逐个都在目录白名单里核过。');
    if (state.independent) L2.push('  注：没有任何一步用到 {{prev}}，各步互相独立——顺序换了对结果没影响，最终结果就是最后一步自己的输出。');
    if (state.notes.length) L2.push('  占位符实况：' + state.notes.join('；'));
    L2.push('');
    L2.push(stepTable(rows, state.ranAny));
    L2.push('');
    if (state.ranAny || state.planOnly) {
      L2.push(sec('逐步明细') + (state.full ? '（完整输出）' : '（每步只摊前 ' + PREVIEW + ' 字，勾「每步都显示完整输出」可看全文）'));
      L2.push(detailBlock(rows, state.full));
      L2.push('');
    }
    if (state.stoppedAt) {
      L2.push(sec('停在第 ' + state.stoppedAt + ' 步'));
      L2.push('  那一步之后没有继续（继续下去只会撞上同一个错误并白烧额度）。前面已成功的步骤与输出都保留在上面。');
      L2.push('');
    }
    L2.push(sec('最终结果'));
    if (state.planOnly) {
      L2.push('  按你选的方式没有执行，所以没有产出结果——上面就是可以直接照做的步骤清单。想跑就切到「直接执行」再点主按钮。');
    } else {
      var lastOk = null;
      for (var i = rows.length - 1; i >= 0; i--) if (rows[i].ok === true) { lastOk = rows[i]; break }
      if (!lastOk) L2.push('  没有任何一步成功，因此没有最终结果。请照着上面第一个失败步骤的原因改输入后重试。');
      else {
        L2.push('  取第 ' + lastOk.index + ' 步（' + lastOk.tool + '）的输出全文：');
        L2.push(lastOk.output);
        if (lastOk.index !== rows.length) L2.push('  （最后一步 ' + rows[rows.length - 1].index + ' 没成功，所以这里给的是最近一次成功的输出。）');
      }
    }
    L2.push('');
    L2.push(sec('计划原文（模型返回）'));
    L2.push(state.raw == null || state.raw === '' ? '  （没有原文：还没走到模型这一步）' : state.raw);
    L2.push('');
    L2.push(sec('能力边界（如实说）'));
    L2.push(boundaryBlock(cat));
    L2.push('');
    L2.push(sec('目录原文（可串联的每一项）'));
    for (var k = 0; k < cat.list.length; k++) {
      L2.push('  ' + cat.list[k].name + ' — ' + (cat.list[k].params || '无 options'));
    }
    return L2.join('\n');
  }

  /* =====================================================================
   * AI 工具链编排
   * ===================================================================== */
  H.def('AI 工具链编排', 'AI 工具', '一句话目标 → 模型排步骤 → 白名单硬校验 → 逐步执行并出表', '🔗', {
    title: 'AI 工具链编排（一句话目标 → 本站开放接口逐步执行）',
    // 控件 DOM 顺序：目标 textarea → 起始输入 textarea → 最多步数 input.tool-num；执行方式是 select，走 sampleSel
    samples: ['把这串文本先转成 Base64，再算它的 SHA-256', 'Hello NexTools', '6'],
    sampleSel: ['直接执行'],
    sample: '写一句目标（例：把这串文本先转成 Base64，再算它的 SHA-256），起始输入可选。',
    mount: function (el) {
      el.innerHTML = '<label class="tool-lbl">目标（一句话说清要做的事）<textarea class="tool-in" id="agGoal" rows="3" aria-label="目标" placeholder="例：把这串文本先转成 Base64，再算它的 SHA-256"></textarea></label>'
        + '<label class="tool-lbl">起始输入（可选，作为 {{input}} 喂给第一步）<textarea class="tool-in" id="agSeed" rows="3" aria-label="起始输入" placeholder="要处理的原文；留空则计划里的第一步得自带内容"></textarea></label>'
        + '<div class="tool-bar">'
        + '<label class="tool-lbl">最多步数 <input class="tool-num" id="agMax" type="number" min="1" max="8" step="1" value="6" aria-label="最多步数"></label>'
        + '<label class="tool-lbl">执行方式 <select class="tool-sel" id="agMode" aria-label="执行方式"><option value="直接执行">直接执行</option><option value="只看计划不执行">只看计划不执行</option></select></label>'
        + '</div>'
        + '<div class="tool-bar">'
        + '<label class="tool-lbl"><input type="checkbox" id="agChain" checked style="width:20px;height:20px;accent-color:#168cff"> 允许把上一步结果接到下一步</label>'
        + '<label class="tool-lbl"><input type="checkbox" id="agFull" style="width:20px;height:20px;accent-color:#168cff"> 每步都显示完整输出</label>'
        + '</div>'
        + '<div class="tool-bar">'
        + '<button class="primary tool-run">生成计划并执行</button>'
        + '<button type="button" id="agPlanOnly">只出计划</button>'
        + '<button class="tool-copy">复制结果</button><button class="tool-dl">下载 JSON</button>'
        + '</div>'
        + '<pre class="tool-out" aria-label="编排结果"></pre>';

      function q(id) { return el.querySelector('#' + id) }
      var restore = null, state = null, lastText = '';

      function setBusy(label) {
        free();
        var b = el.querySelector('.tool-run');
        var p = q('agPlanOnly');
        var ob = b ? b.textContent : '', op = p ? p.textContent : '';
        if (b) { b.disabled = true; b.textContent = label }
        if (p) p.disabled = true;
        restore = function () {
          if (b) { b.disabled = false; b.textContent = ob }
          if (p) p.disabled = false;
          restore = null;
        };
      }
      function free() { if (restore) { try { restore() } catch (e) { } restore = null } }

      // 逐步执行：串行、失败即停但保住已有结果
      function execute(rows, seed) {
        var i = 0, prev = '', stoppedAt = 0, t0 = Date.now();
        function step() {
          if (i >= rows.length) return Promise.resolve();
          var r = rows[i];
          var got = resolveInput(r, seed, prev);
          r.input = got.text;
          if (got.note.length) state.notes = state.notes.concat(got.note);
          var nb = H.bytes(r.input).length;
          if (nb > MAX_INPUT_BYTES) {
            r.ok = false; r.ms = 0; r.output = '';
            r.error = '输入 ' + grp(nb) + ' 字节，超过接口单次 ' + grp(MAX_INPUT_BYTES) + ' 字节上限，已在本机拦下、没有发请求。'
              + '下一步：把这一步换成截断/摘要类操作，或换一个短得多的起始输入（大文件请走浏览器本机的那批门户工具）。';
            stoppedAt = r.index;
            markSkip(i + 1, '第 ' + r.index + ' 步被拦下后没有继续');
            return Promise.resolve();
          }
          setBusy('执行第 ' + r.index + '/' + rows.length + ' 步：' + r.tool + '…');
          var t = Date.now();
          return ask(RUN_API, 'POST', { tool: r.tool, input: r.input, options: r.options }).then(function (d) {
            r.ms = Date.now() - t;
            r.ok = true;
            r.output = (d && d.output != null) ? String(d.output) : '';
            r.bytes = (d && typeof d.inputBytes === 'number') ? d.inputBytes : nb;
            r.notes = (d && d.notes && d.notes.length) ? d.notes.join(' / ') : '';
            prev = r.output;
            i++;
            return step();
          }, function (e) {
            r.ms = Date.now() - t;
            r.ok = false;
            r.output = '';
            r.error = why(e) + '\n      下一步：按这句原因改输入或改这一步的 options（合法取值见文末目录原文）；'
              + '若是限流，请等一分钟再点；前面 ' + (r.index - 1) + ' 步的成功结果已经拿到，没有丢。';
            stoppedAt = r.index;
            markSkip(i + 1, '第 ' + r.index + ' 步失败后停下，避免继续撞同一个错误');
            return Promise.resolve();
          });
        }
        function markSkip(from, reason) {
          for (var k = from; k < rows.length; k++) { rows[k].skipped = true; rows[k].ok = null; if (!rows[k].error) rows[k].error = reason }
        }
        return step().then(function () {
          state.totalMs = Date.now() - t0;
          state.stoppedAt = stoppedAt;
          state.ranAny = true;
          return rows;
        });
      }

      function go(forcePlanOnly) {
        var goal = oneLine(q('agGoal').value || '');
        if (!goal) {
          return Promise.reject(cnErr('还没写目标：一句话说清要做的事，最好带上顺序（例：把这串文本先转成 Base64，再算它的 SHA-256）。'
            + '起始输入可以留空，但目标一空，模型只能凭猜排步骤。'));
        }
        var seed = q('agSeed').value == null ? '' : String(q('agSeed').value);
        var max = parseInt(q('agMax').value, 10);
        if (!(max >= 1)) max = 6;
        if (max > MAX_STEPS) max = MAX_STEPS;
        var mode = (q('agMode').value || '直接执行');
        var planOnly = forcePlanOnly || mode === '只看计划不执行';
        var chain = q('agChain').checked !== false;
        var full = q('agFull').checked === true;

        state = {
          goal: goal, seed: seed, max: max, planOnly: planOnly, chain: chain, full: full,
          cat: null, rows: [], cut: 0, bad: [], notes: [], raw: '', model: '',
          ranAny: false, stoppedAt: 0, totalMs: null, independent: false
        };

        setBusy('读取本站工具目录…');
        return loadCatalog().then(function (cat) {
          state.cat = cat;
          if (detached(el)) throw cnErr('已离开本工具，本次编排没有写出。重新打开页面再点一次即可。');
          H.set(el, sec('进度') + '\n  目录已取到（' + cat.list.length + ' 个可串联工具）。正在请模型排计划——这一步取决于上游模型，可能要几秒到几十秒。');
          setBusy('模型排计划中…');
          var prompt = promptFor(goal, seed, max, cat);
          if (prompt.length > AI_PROMPT_LIMIT) {
            throw cnErr('发给模型的提示词有 ' + grp(prompt.length) + ' 字符，超过后端 ' + AI_PROMPT_LIMIT + ' 字符上限，已在本机拦下、没有发出请求。'
              + '下一步：把「起始输入」缩小（只留一小段代表性的内容，剩下的让计划里的字面量接手），或把目标写短。'
              + '细节：后端对超长 prompt 只回一句「请求参数不正确」，看不出问题在哪。');
          }
          return ask(AI_API, 'POST', { system: sysFor(cat, max, chain), prompt: prompt, temperature: 0.2 }).then(function (d) {
            var content = d && d.content != null ? String(d.content) : '';
            if (!content.replace(/^\s+|\s+$/g, '')) {
              throw cnErr('模型回了空正文，排不出计划。下一步：换个更具体的目标再点一次（写清「先…再…」）；'
                + '连续如此请让站长检查上游是否只回了工具调用而没有正文，或换一个指令跟随更稳的模型（NEXADMIN_PORTAL_AI_MODEL）。');
            }
            state.model = (d && d.model) ? String(d.model) : '';
            state.raw = unfence(content);
            return parsePlan(content);
          }, function (e) {
            // 模型这一步的所有失败都指回「上游配置 + 措辞」，绝不把裸 HTTP 文案丢给用户
            var msg = why(e);
            if (NOT_CFG.test(msg)) throw cnErr(AI_UNCFG);
            if (e && e.__limited) throw cnErr(msg + '\n' + LIMIT_HINT);
            throw cnErr(msg + '\n' + AI_HINT);
          });
        }, function (e) {
          // 目录这一步失败：只可能是后端没起／跨域／模块没挂，指路到本机可跑的分组工具
          throw cnErr(why(e) + '\n' + CAT_HINT);
        }).then(function (plan) {
          if (!state.cat) throw cnErr('目录还没拿到就走到了这一步（内部顺序不对），请重新点一次。');
          var v = validate(plan, state.cat, max);
          state.bad = v.bad;
          if (v.bad.length) {
            state.rows = v.rows;
            state.cut = v.cut;
            var lines = [sec('计划已被本站拒绝'),
              '结论：模型排出了目录里没有的工具，整条计划不执行——这是防幻觉的硬闸，不是「少跑几步」的软提醒。',
              L('被拒的工具名', v.bad.join('、')),
              L('目录', '本次清单共 ' + state.cat.list.length + ' 项，逐字名单见文末')];
            if (v.cut) {
              lines.push(L('另外', '模型给了 ' + plan.length + ' 步，超过上限 ' + max + '（本已打算截掉 ' + v.cut + ' 步）；'
                + '这次因白名单不过而整条拒绝，连保留的部分也没执行。'));
            }
            lines.push('',
              sec('模型给的计划原文'),
              state.raw,
              '',
              sec('下一步'),
              '  1) 把目标改写得更贴近清单里的能力（哈希／编码／进制／校验／颜色／命名风格／UUID），再点一次；',
              '  2) 或点「只出计划」把原文拿去对照文末名单，手动把 tool 名改对后用门户里对应的单步工具逐个跑；',
              '  3) 反复出现同一个假工具名，说明上游不认这份清单，请让站长换一个指令跟随更稳的模型（NEXADMIN_PORTAL_AI_MODEL）。',
              '',
              sec('能力边界（如实说）'),
              boundaryBlock(state.cat));
            writeOut(lines.join('\n'));
            return null;
          }
          state.rows = v.rows;
          state.cut = v.cut;
          var anyPrev = false;
          for (var k = 0; k < state.rows.length; k++) if (String(state.rows[k].input).indexOf('{{prev}}') >= 0) { anyPrev = true; break }
          state.independent = !anyPrev && chain;
          if (planOnly) { writeOut(render(state)); return null }
          return execute(state.rows, seed).then(function () { writeOut(render(state)); return null });
        }).then(function (x) { free(); return x }, function (e) {
          free();
          throw e;
        });
      }

      function writeOut(text) {
        if (detached(el)) return;
        lastText = text;
        H.set(el, text);
      }

      // 顶部空态：把「要点几步、走到哪一步会花钱、没配密钥会怎样」先说清楚
      H.set(el, '写一句目标（例：把这串文本先转成 Base64，再算它的 SHA-256），可选地给出起始输入，然后点「生成计划并执行」。\n'
        + '流程是：先取本站工具目录 → 让模型按目录排步骤 → 本站用白名单硬校验（清单里没有的工具名会整条拒绝）→ 逐步调 /portal/api/run → 出一张步骤表。\n'
        + '只串联本站开放接口里的纯计算项（哈希／编码／进制／校验／颜色／命名风格／UUID），不碰依赖浏览器能力的工具，也不出网。\n'
        + '要后端在跑（go run ./cmd/server），排计划这一步还要服务器配过 NEXADMIN_PORTAL_AI_KEY；没配会给出具体的部署变量清单。');

      H.bind(el, function () {
        return go(false).catch(function (e) {
          free();
          writeOut('✗ ' + why(e));
        });
      });

      q('agPlanOnly').onclick = function () {
        go(true).catch(function (e) {
          free();
          writeOut('✗ ' + why(e));
        });
      };

      H.bindCopy(el, function () { return lastText || '' });

      H.download(el, 'agent-plan.json', function () {
        if (!state || !state.cat) throw cnErr('还没有可导出的编排结果：先点一次「生成计划并执行」或「只出计划」。');
        var steps = [];
        for (var i = 0; i < state.rows.length; i++) {
          var r = state.rows[i];
          var err = '';
          if (r.ok === false) err = r.error || '该步执行失败';
          else if (r.skipped) err = r.error || '前一步失败后已跳过';
          else if (r.ok === null) err = state.bad.length ? '未执行：整条计划因白名单校验没过被拒绝' : '未执行：你选了只看计划';
          steps.push({
            index: r.index,
            tool: r.tool,
            input: r.input,
            output: r.ok === true ? r.output : '',
            ms: r.ms == null ? 0 : r.ms,
            ok: r.ok === true,
            error: err
          });
        }
        return JSON.stringify({ goal: state.goal, plan: state.raw, steps: steps }, null, 2);
      });
    }
  });
})();
