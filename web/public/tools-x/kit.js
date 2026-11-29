/* NexTools 门户 · 分组「开发者速查 + PDF 收尾 + 文件校验」
 * 补齐 TOOLS.md ③⑦㉔㉓⑤ 里前两条并行任务停滞未交付的部分；全部本地计算，无网络请求。 */
(function () {
  var H = window.__nexH;
  if (!H) return;

  var CODES = [
    [100, 'Continue', '客户端已收到初步响应，继续发送'], [101, 'Switching Protocols', '协议升级，常见于 WebSocket 握手'],
    [200, 'OK', '请求成功'], [201, 'Created', '资源已创建，常见于 POST'], [202, 'Accepted', '已接受但尚未处理完，异步任务常用'],
    [204, 'No Content', '成功但无响应体，注意前端别按 JSON 解析'], [206, 'Partial Content', ' Range 分段返回，断点续传依赖它'],
    [301, 'Moved Permanently', '永久跳转，浏览器会缓存，上线改路径要谨慎'], [302, 'Found', '临时跳转'],
    [304, 'Not Modified', '命中协商缓存，正文不重复传输'], [307, 'Temporary Redirect', '临时跳转且强制保持原方法'],
    [308, 'Permanent Redirect', '永久跳转且保持原方法'],
    [400, 'Bad Request', '请求体或参数格式不对，先看反序列化报错'], [401, 'Unauthorized', '未认证：缺 token 或已过期'],
    [403, 'Forbidden', '已认证但无权限，和 401 别混'], [404, 'Not Found', '资源不存在；路由被鉴权拦截也可能伪装成它'],
    [405, 'Method Not Allowed', '方法不对，看 Allow 响应头'], [406, 'Not Acceptable', '无法提供客户端要求的内容类型'],
    [408, 'Request Timeout', '服务端等超时'], [409, 'Conflict', '状态冲突，常见于重复创建或并发编辑'],
    [410, 'Gone', '资源永久移除'], [413, 'Payload Too Large', '上传超上限，先查网关体积限制'], [415, 'Unsupported Media Type', 'Content-Type 不对'],
    [422, 'Unprocessable Entity', '语法对但语义校验失败'], [429, 'Too Many Requests', '触发限流，按 Retry-After 退避重试'],
    [451, 'Unavailable For Legal Reasons', '因法务原因不可用'],
    [500, 'Internal Server Error', '服务端异常，查服务日志'], [501, 'Not Implemented', '服务端不支持该方法'],
    [502, 'Bad Gateway', '上游返回无效响应，常见于反向代理'], [503, 'Service Unavailable', '过载或维护中，应具备重试与降级'],
    [504, 'Gateway Timeout', '上游超时，先分清是代理还是应用耗时'],
  ];

  var MAGIC = [
    ['89504e470d0a1a0a', 'PNG 图片', 'png'],
    ['424d', 'BMP 位图', 'bmp'], ['00000100', 'Windows 图标', 'ico'], ['49492a00', 'TIFF（小端）', 'tif'], ['4d4d002a', 'TIFF（大端）', 'tif'], ['ffd8ff', 'JPEG 图片', 'jpg'], ['474946383761', 'GIF87a', 'gif'],
    ['474946383961', 'GIF89a', 'gif'], ['52494646', 'RIFF 容器（WAV/AVI/TIFF 看子签名）', 'wav/avi'],
    ['57656250', 'WebP（需 RIFF 头）', 'webp'], ['255044462d', 'PDF 文档', 'pdf'], ['504b0304', 'ZIP 容器（docx/xlsx/pptx/apk/jar 都是它）', 'zip'],
    ['1f8b08', 'gzip 压缩', 'gz'], ['425a68', 'bzip2 压缩', 'bz2'], ['fd377a585a', 'xz 压缩', 'xz'],
    ['377abf6c', '7z 压缩包', '7z'], ['52617221', 'RAR 压缩包', 'rar'], ['7f454c46', 'ELF 可执行文件', 'elf'],
    ['4d5a', 'Windows PE（exe/dll）', 'exe'], [' cafebab e'.replace(/\s/g, ''), 'Java class', 'class'],
    ['0061736d', 'WebAssembly 模块', 'wasm'], ['49443303', 'MP3（ID3v2）', 'mp3'], ['49443304', 'MP3（ID3v2.4）', 'mp3'],
    ['66747970', 'ISO MP4 家族（ftyp 子类型再细分）', 'mp4'], ['1a45dfa3', 'Matroska/WebM', 'mkv'],
    ['00000010', 'ISO MP4（ftyp 前置长度）', 'mp4'], ['80000000', 'Apple HFS+ 镜像头', 'dmg'],
  ];

  function hexOfHead(buf, n) { var v = new Uint8Array(buf.slice(0, n)), s = ''; for (var i = 0; i < v.length; i++) s += v[i].toString(16).padStart(2, '0'); return s }

  function detectType(hex, name) {
    var hits = MAGIC.filter(function (m) { return hex.indexOf(m[0]) === 0 });
    if (!hits.length) return null;
    var hit = hits[0];
    var ext = (name || '').toLowerCase().split('.').pop();
    var known = /[^a-z0-9]/.test(ext) || !ext;
    return { label: hit[1], expect: hit[2], ext: ext, matched: known ? null : hit[2].indexOf(ext) >= 0 };
  }

  // "3,5-7,12-last" → 升序去重页码数组；越界或空集直接报错，不静默丢页
  function parsePages(s, total) {
    var out = [], seen = {};
    var parts = String(s || '').split(',').map(function (x) { return x.trim() }).filter(Boolean);
    if (!parts.length) throw new Error('页码不能为空，例：1-3,7');
    parts.forEach(function (p) {
      var m = p.match(/^(\d+|-?\d+|last)(?:\s*-\s*(\d+|last))?$/i);
      if (!m) throw new Error('无法理解「' + p + '」，只支持 3、5-7、last');
      var num = function (v) { return String(v).toLowerCase() === 'last' ? total : Math.abs(parseInt(v, 10)) };
      var a = num(m[1]);
      var b = m[2] ? num(m[2]) : a;
      if (b < a) { var t = a; a = b; b = t }
      for (var i = a; i <= b; i++) {
        if (i < 1 || i > total) throw new Error('第 ' + i + ' 页越界（共 ' + total + ' 页）');
        if (!seen[i]) { seen[i] = 1; out.push(i) }
      }
    });
    return out;
  }

  function estTokens(s) {
    var han = (s.match(/[㐀-䶿一-鿿぀-ヿ가-힯]/g) || []).length;
    var ascii = s.length - han;
    var code = (s.match(/[{}()<>\[\];=_+\-*/\\]/g) || []).length;
    return { han: han, ascii: ascii, code: code, tokens: Math.round(han * 1.4 + ascii / 4 + code * 0.35) };
  }

  /* ---------- 1. HTTP 状态码速查 ---------- */
  H.def('HTTP 状态码速查', '开发工具', '按数字或中文关键词查含义与排障提示', '⚡', {
    title: 'HTTP 状态码速查（内置表）',
    sample: '429',
    mount: function (el) {
      el.innerHTML = '<input class="tool-in" placeholder="输入数字（429）或关键词（限流/跳转/超时）" aria-label="状态码查询">'
        + '<div class="tool-bar"><label class="tool-lbl">类别 <select class="tool-sel"><option value="all">全部</option><option value="1">1xx</option><option value="2">2xx</option><option value="3">3xx</option><option value="4">4xx</option><option value="5">5xx</option></select></label>'
        + '<button class="primary tool-run">查询</button><button class="tool-copy">复制结果</button></div><pre class="tool-out"></pre>';
      H.bind(el, function () {
        var q = el.querySelector('.tool-in').value.trim().toLowerCase(), cls = el.querySelector('.tool-sel').value;
        var rows = CODES.filter(function (c) { return (cls === 'all' || String(c[0])[0] === cls) && (!q || String(c[0]) === q || c[1].toLowerCase().indexOf(q) >= 0 || c[2].indexOf(q) >= 0) });
        if (!rows.length) throw new Error('没匹配到，试试 429、404、限流、跳转');
        H.set(el, rows.map(function (c) { return c[0] + ' ' + c[1] + '\n      ' + c[2] }).join('\n\n') + '\n\n---\n命中 ' + rows.length + ' 条。表内只收常见码，完整清单见 RFC 9110 与 IANA HTTP 状态码注册表。');
      });
      H.bindCopy(el);
    }
  });

  /* ---------- 2. 文件类型识别 ---------- */
  H.def('文件类型识别', '开发工具', '读前 24 字节魔数判断真实类型，并核对扩展名', '◍', {
    title: '文件类型识别（magic number）',
    mount: function (el) {
      el.innerHTML = '<input type="file" class="tool-file" aria-label="待识别文件">'
        + '<div class="tool-bar"><button class="primary tool-run">识别</button><button class="tool-copy">复制结果</button></div><pre class="tool-out"></pre>';
      H.bind(el, function () {
        var f = el.querySelector('.tool-file').files[0];
        if (!f) throw new Error('请先选择文件');
        return f.slice(0, 24).arrayBuffer().then(function (buf) {
          var hex = hexOfHead(buf, 24), d = detectType(hex, f.name);
          var lines = ['文件名  : ' + f.name, '大小    : ' + (f.size / 1024).toFixed(1) + ' KB', '前 24 字节: ' + hex.replace(/(..)/g, '$1 ').trim()];
          if (!d) { lines.push('', '未命中内置魔数：可能是文本、未知格式，或嵌套在容器里的子流。'); }
          else {
            lines.push('判定类型: ' + d.label, '期望扩展名: ' + d.expect);
            lines.push(d.matched === null ? '扩展名缺失或异常，建议补上' : (d.matched ? '✓ 扩展名与内容一致' : '✗ 扩展名 .' + d.ext + ' 与内容不符（改名或重传时留意，浏览器可能据此选错 MIME）'));
          }
          lines.push('', '表内只覆盖常见 20 余项；ZIP 容器家族（docx/xlsx/pptx/apk）需再看内部目录才能细分。');
          H.set(el, lines.join('\n'));
        });
      });
      H.bindCopy(el);
    }
  });

  /* ---------- 3. Token 用量估算 ---------- */
  H.def('Token 用量估算', '开发工具', '按所选 BPE 编码器精确计数（o200k / cl100k / r50k）并算成本', '∑', {
    title: 'Token 计数（官方 BPE 词表 · 本地）',
    sample: '帮我总结这段需求：登录接口需要限流，按 IP 与用户两个维度。The API should return 429 when exceeded.',
    mount: function (el) {
      el.innerHTML = '<textarea class="tool-in" rows="7" placeholder="粘贴要计数的文本" aria-label="计数文本"></textarea>'
        + '<div class="tool-bar"><label class="tool-lbl">编码器 <select class="tool-sel" id="tkEnc">'
        + '<option value="o200k" selected>o200k_base（GPT-4o / o 系列）</option>'
        + '<option value="cl100k">cl100k_base（GPT-4 / 3.5-turbo）</option>'
        + '<option value="r50k">r50k_base（GPT-3 / davinci）</option>'
        + '<option value="estimate">通用估算（不加载词表）</option></select></label>'
        + '<label class="tool-lbl">千 token 单价（元） <input class="tool-num" id="px" type="number" value="0.002" step="0.0001" style="width:110px"></label>'
        + '<button class="primary tool-run">计数</button><button class="tool-copy">复制结果</button></div><pre class="tool-out"></pre>';
      H.bind(el, function () {
        var s = el.querySelector('.tool-in').value;
        if (!s.trim()) throw new Error('请先输入内容');
        var price = parseFloat(el.querySelector('#px').value) || 0;
        var enc = el.querySelector('#tkEnc').value;
        var est = estTokens(s);
        if (enc === 'estimate') {
          H.set(el, ['字符数  : ' + s.length, '中日韩字: ' + est.han + '（按 1.4 token/字）', '其余字符: ' + est.ascii + '（按 4 字符/token）',
            '符号计数: ' + est.code + '（额外加权 0.35）', '', '估算 token: ' + est.tokens, '估算成本: ' + (est.tokens / 1000 * price).toFixed(6) + ' 元（按你填的千 token 单价 ' + price + '）',
            '', '⚠ 这是粗略估算，不是真 BPE。要精确结果请把编码器切到 o200k / cl100k / r50k（本站已内置官方词表）。'].join('\n'));
          return;
        }
        var label = { o200k: 'o200k_base（GPT-4o / o 系列）', cl100k: 'cl100k_base（GPT-4 / 3.5-turbo）', r50k: 'r50k_base（GPT-3）' }[enc];
        H.set(el, '正在加载词表（vendor/nex-tokenizer.js，约 4.1 MB，首次稍慢）…');
        return H.need('vendor/nex-tokenizer.js', 'NexTokenizer').then(function (T) {
          var n = T[enc](s).length;
          var diff = est.tokens ? Math.round((n - est.tokens) / est.tokens * 100) : 0;
          H.set(el, [
            '编码器    : ' + label,
            '字符数    : ' + s.length,
            'token 数  : ' + n + '（BPE 精确计数，词表在本机）',
            'token/字符: ' + (n / s.length).toFixed(3),
            '成本      : ' + (n / 1000 * price).toFixed(6) + ' 元（按你填的千 token 单价 ' + price + '）',
            '',
            '粗估对照  : ' + est.tokens + '（本站启发式，差 ' + (diff >= 0 ? '+' : '') + diff + '%）',
            '说明      : 只统计这段文本，不含 system / 工具定义 / 图片；官方计费以接口返回的 usage 为准。'
          ].join('\n'));
        });
      });
      H.bindCopy(el);
    }
  });

  /* ---------- 4. MCP 配置生成 ---------- */
  function envMap(s) {
    var o = {};
    String(s || '').split(/[;\n]/).map(function (x) { return x.trim() }).filter(Boolean).forEach(function (kv) {
      var i = kv.indexOf('=');
      if (i < 1) throw new Error('环境变量「' + kv + '」应写成 KEY=value');
      o[kv.slice(0, i).trim()] = kv.slice(i + 1).trim();
    });
    return o;
  }
  function mcpConfig(target, name, transport, cmd, args, env, url) {
    if (!name) throw new Error('服务器名不能为空');
    if (!/^[A-Za-z0-9_.\-]+$/.test(name)) throw new Error('服务器名只能用字母数字与 _ . -');
    var entry = transport === 'sse' ? { type: 'sse', url: url || 'http://127.0.0.1:8080/sse' } : { command: cmd || 'npx', args: String(args || '').split(/\s+/).filter(Boolean) };
    var e = envMap(env);
    if (Object.keys(e).length) entry.env = e;
    var servers = {};
    if (target === 'vscode') { servers[name] = entry; return JSON.stringify({ servers: servers }, null, 2) }
    servers[name] = entry;
    return JSON.stringify({ mcpServers: servers }, null, 2);
  }

  H.def('MCP 配置生成', '开发工具', '填服务器名与启动参数，产出编辑器 mcpServers 片段', '⎙', {
    title: 'MCP 服务器配置生成',
    // 控件顺序：服务器名(.tool-in) → 命令/参数/环境变量/SSE 地址(.tool-num)；两个下拉不属填入集合，默认 stdio＋Claude 目标
    samples: ['gmaps', 'npx', '-y @modelcontextprotocol/server-google-maps', 'GOOGLE_MAPS_API_KEY=替换成你的密钥', 'http://127.0.0.1:8080/sse'],
    mount: function (el) {
      el.innerHTML = '<input class="tool-in" placeholder="服务器名，如 weather" value="weather" aria-label="服务器名">'
        + '<div class="tool-bar"><label class="tool-lbl">目标 <select class="tool-sel" id="mc-t"><option value="claude">Claude Desktop / Cursor</option><option value="vscode">VS Code</option></select></label>'
        + '<label class="tool-lbl">传输 <select class="tool-sel" id="mc-x"><option value="stdio">stdio</option><option value="sse">sse</option></select></label></div>'
        + '<div class="tool-bar"><label class="tool-lbl">命令 <input class="tool-num" id="mc-c" placeholder="npx" value="npx" style="width:120px"></label>'
        + '<label class="tool-lbl">参数 <input class="tool-num" id="mc-a" placeholder="-y @org/mcp-weather" style="width:220px"></label>'
        + '<label class="tool-lbl">环境变量 <input class="tool-num" id="mc-e" placeholder="KEY=值; K2=值2" style="width:200px"></label>'
        + '<label class="tool-lbl">SSE 地址 <input class="tool-num" id="mc-u" placeholder="http://127.0.0.1:8080/sse" style="width:200px"></label>'
        + '<button class="primary tool-run">生成</button><button class="tool-copy">复制结果</button></div><pre class="tool-out"></pre>';
      H.bind(el, function () {
        var g = function (i) { return el.querySelector('#' + i).value };
        H.set(el, mcpConfig(g('mc-t'), el.querySelector('.tool-in').value.trim(), g('mc-x'), g('mc-c'), g('mc-a'), g('mc-e'), g('mc-u'))
          + '\n\n---\n字段名按各编辑器当前文档生成（Claude/Cursor 用 mcpServers，VS Code 用 servers）。以你使用版本的官方 schema 为准；密钥建议走 env 引用而非明文写进文件。');
      });
      H.bindCopy(el);
    }
  });

  /* ---------- 5. 数据集格式转换 ---------- */
  function toMessages(raw, from) {
    var out = [];
    if (from === 'openai') {
      if (!Array.isArray(raw)) throw new Error('OpenAI 格式应是数组，每项含 messages');
      raw.forEach(function (item, i) {
        var ms = item.messages || item;
        if (!Array.isArray(ms)) throw new Error('第 ' + (i + 1) + ' 条没有 messages 数组');
        ms.forEach(function (m, j) {
          if (!m.role || typeof m.content !== 'string') throw new Error('第 ' + (i + 1) + ' 条第 ' + (j + 1) + ' 项缺 role 或 content');
          out.push({ role: m.role, content: m.content });
        });
        if (out.length) out.push({ role: '__sep__', content: '' });
      });
    } else if (from === 'sharegpt') {
      if (!Array.isArray(raw)) throw new Error('ShareGPT 格式应是数组');
      raw.forEach(function (item, i) {
        var cs = item.conversations;
        if (!Array.isArray(cs)) throw new Error('第 ' + (i + 1) + ' 条缺 conversations');
        cs.forEach(function (c, j) {
          var role = c.from === 'human' ? 'user' : c.from === 'gpt' ? 'assistant' : c.from === 'system' ? 'system' : null;
          if (!role) throw new Error('第 ' + (i + 1) + ' 条第 ' + (j + 1) + ' 项 from 只支持 human/gpt/system，收到「' + c.from + '」');
          if (typeof c.value !== 'string') throw new Error('第 ' + (i + 1) + ' 条第 ' + (j + 1) + ' 项缺 value');
          out.push({ role: role, content: c.value });
        });
        out.push({ role: '__sep__', content: '' });
      });
    } else if (from === 'alpaca') {
      if (!Array.isArray(raw)) throw new Error('Alpaca 格式应是数组');
      raw.forEach(function (item, i) {
        if (typeof item.instruction !== 'string' || typeof item.output !== 'string') throw new Error('第 ' + (i + 1) + ' 条需含 instruction 与 output');
        out.push({ role: 'user', content: item.instruction + (item.input ? '\n' + item.input : '') });
        out.push({ role: 'assistant', content: item.output });
        out.push({ role: '__sep__', content: '' });
      });
    } else {
      var text = typeof raw === 'string' ? raw : '';
      var parts = text.split(/(?=<\|im_start\|>(?:system|user|assistant)\n)/);
      parts.forEach(function (p, i) {
        var m = p.match(/^<\|im_start\|>(\w+)\n([\s\S]*?)(?:<\|im_end\|>|$)/);
        if (!m) { if (p.trim()) throw new Error('第 ' + (i + 1) + ' 段不是合法 ChatML 轮次'); return }
        out.push({ role: m[1], content: m[2].replace(/\n$/, '') });
      });
    }
    while (out.length && out[out.length - 1].role === '__sep__') out.pop();
    if (!out.length) throw new Error('没解析出任何轮次');
    return out;
  }
  function groups(msgs) {
    var g = [], cur = null;
    msgs.forEach(function (m) { if (m.role === '__sep__') { cur = null; return } if (!cur) { cur = []; g.push(cur) } cur.push(m) });
    return g;
  }

  H.def('数据集格式转换', '开发工具', 'OpenAI / ShareGPT / Alpaca / ChatML 四种训练格式互转', '⇄', {
    title: '数据集格式转换（多轮对话）',
    sample: '[{"messages":[{"role":"user","content":"1+1?"},{"role":"assistant","content":"2"}]}]',
    mount: function (el) {
      el.innerHTML = '<textarea class="tool-in" rows="9" placeholder="粘贴数据集（JSON 数组或 ChatML 文本）" aria-label="数据集"></textarea>'
        + '<div class="tool-bar"><label class="tool-lbl">源 <select class="tool-sel" id="ds-f"><option value="openai">OpenAI messages</option><option value="sharegpt">ShareGPT</option><option value="alpaca">Alpaca</option><option value="chatml">ChatML</option></select></label>'
        + '<label class="tool-lbl">目标 <select class="tool-sel" id="ds-t"><option value="openai">OpenAI messages</option><option value="sharegpt">ShareGPT</option><option value="alpaca">Alpaca</option><option value="chatml">ChatML</option></select></label>'
        + '<button class="primary tool-run">转换</button><button class="tool-copy">复制结果</button></div><pre class="tool-out"></pre>';
      H.bind(el, function () {
        var raw = el.querySelector('.tool-in').value, f = el.querySelector('#ds-f').value, t = el.querySelector('#ds-t').value;
        if (!raw.trim()) throw new Error('请先粘贴数据');
        var parsed = f === 'chatml' ? raw : (function () { try { return JSON.parse(raw) } catch (e) { throw new Error('源不是合法 JSON：' + e.message) } })();
        var msgs = toMessages(parsed, f), gs = groups(msgs);
        if (t === 'chatml') {
          H.set(el, gs.map(function (g) { return g.map(function (m) { return '<|im_start|>' + m.role + '\n' + m.content + '<|im_end|>' }).join('\n') + '\n' }).join('\n'));
          return;
        }
        var out;
        if (t === 'openai') out = gs.map(function (g) { return { messages: g.map(function (m) { return { role: m.role, content: m.content } }) } });
        else if (t === 'sharegpt') out = gs.map(function (g) { return { conversations: g.map(function (m) { return { from: m.role === 'user' ? 'human' : m.role === 'assistant' ? 'gpt' : m.role, value: m.content } }) } });
        else {
          out = gs.map(function (g, i) {
            var u = g.filter(function (m) { return m.role === 'user' }), a = g.filter(function (m) { return m.role === 'assistant' });
            if (!u.length || !a.length) throw new Error('第 ' + (i + 1) + ' 组缺 user 或 assistant，无法转 Alpaca（Alpaca 只支持单轮指令-回答）');
            return { instruction: u[0].content, input: u.length > 1 ? u.slice(1).map(function (m) { return m.content }).join('\n') : '', output: a.map(function (m) { return m.content }).join('\n') };
          });
        }
        H.set(el, JSON.stringify(out, null, 2) + '\n\n---\n共 ' + gs.length + ' 组 / ' + msgs.length + ' 轮。角色只有 user/assistant/system 能完整映射；Alpaca 会把多余 user 轮并入 input。');
      });
      H.bindCopy(el);
    }
  });

  /* ---------- 6. JSONL 互转 ---------- */
  H.def('JSONL 互转', '开发工具', 'JSON 数组与逐行 JSONL 互转，报错定位到行', '∥', {
    title: 'JSONL ⇄ JSON 数组',
    sample: '{"a":1}\n{"b":2}\n{"c":3}',
    mount: function (el) {
      el.innerHTML = '<textarea class="tool-in" rows="9" placeholder="JSONL（每行一个对象）或 JSON 数组" aria-label="JSONL 输入"></textarea>'
        + '<div class="tool-bar"><label class="tool-lbl">方向 <select class="tool-sel"><option value="to-arr">JSONL → JSON 数组</option><option value="to-jsonl">JSON 数组 → JSONL</option></select></label>'
        + '<button class="primary tool-run">转换</button><button class="tool-copy">复制结果</button></div><pre class="tool-out"></pre>';
      H.bind(el, function () {
        var s = el.querySelector('.tool-in').value, dir = el.querySelector('.tool-sel').value;
        if (!s.trim()) throw new Error('请先输入内容');
        if (dir === 'to-arr') {
          var rows = [], bad = [];
          s.split(/\r?\n/).forEach(function (line, i) {
            if (!line.trim()) return;
            try { rows.push(JSON.parse(line)) } catch (e) { bad.push('第 ' + (i + 1) + ' 行：' + e.message) }
          });
          if (bad.length) throw new Error(bad.slice(0, 3).join('\n') + (bad.length > 3 ? '\n…共 ' + bad.length + ' 行有问题' : ''));
          H.set(el, JSON.stringify(rows, null, 2) + '\n\n---\n' + rows.length + ' 行全部解析成功；空行已跳过。');
          return;
        }
        var arr;
        try { arr = JSON.parse(s) } catch (e) { throw new Error('不是合法 JSON：' + e.message) }
        if (!Array.isArray(arr)) throw new Error('顶层需要是数组');
        H.set(el, arr.map(function (o) { return JSON.stringify(o) }).join('\n') + '\n\n---\n' + arr.length + ' 条，每条一行且不含换行，可直接喂给流式读取。');
      });
      H.bindCopy(el);
    }
  });

  /* ---------- 7. robots.txt 检查 ---------- */
  function parseRobots(text) {
    var groups = [], cur = null, sitemap = [], lines = String(text).split(/\r?\n/);
    lines.forEach(function (line, i) {
      var s = line.replace(/#.*$/, '').trim();
      if (!s) return;
      var m = s.match(/^(user-agent|allow|disallow|sitemap|crawl-delay|host)\s*[:=]?\s*(.*)$/i);
      if (!m) throw new Error('第 ' + (i + 1) + ' 行无法理解：「' + line + '」');
      var k = m[1].toLowerCase(), v = m[2].trim();
      if (k === 'sitemap') { sitemap.push(v); return }
      if (k === 'user-agent') { if (!cur || cur.rules.length) { cur = { ua: v, rules: [], delay: null }; groups.push(cur) } else cur.ua = v; return }
      if (!cur) throw new Error('第 ' + (i + 1) + ' 行的 ' + k + ' 出现在任何 user-agent 组之前');
      if (k === 'crawl-delay') { cur.delay = v; return }
      cur.rules.push({ allow: k === 'allow', path: v, line: i + 1 });
    });
    return { groups: groups, sitemap: sitemap };
  }
  function robotsRuleRe(p) {
    var end = /\$$/.test(p), body = end ? p.slice(0, -1) : p;
    var esc = body.split('*').map(function (seg) { return seg.replace(/[.+?^${}()|[\]\\]/g, '\\$&') }).join('.*');
    return new RegExp('^' + esc + (end ? '$' : ''));
  }
  function robotsMatch(path, ua, parsed) {
    var uaL = (ua || '*').toLowerCase();
    var g = parsed.groups.filter(function (x) { return x.ua.toLowerCase() === uaL }).concat(parsed.groups.filter(function (x) { return x.ua === '*' }));
    if (!g.length) return { verdict: '没有匹配的 user-agent 组，默认允许', rule: '' };
    var hit = null;
    g[0].rules.forEach(function (r) {
      if (!r.path) return;
      if (robotsRuleRe(r.path).test(path)) { if (!hit || r.path.length >= hit.path.length) hit = r }
    });
    if (!hit) return { verdict: '✓ 允许（未被任何 Disallow 命中）', rule: '' };
    return { verdict: hit.allow ? '✓ 允许' : '✗ 禁止', rule: (hit.allow ? 'Allow: ' : 'Disallow: ') + hit.path + '（第 ' + hit.line + ' 行；命中多条时按最长路径优先）' };
  }

  H.def('robots.txt 检查', '开发工具', '粘贴 robots 内容，判定某 URL 对某 UA 能否抓取', '⛔', {
    title: 'robots.txt 规则检查',
    sample: 'User-agent: *\nDisallow: /admin\nAllow: /admin/public\nDisallow: /*.pdf$\nSitemap: https://example.com/sitemap.xml',
    mount: function (el) {
      el.innerHTML = '<textarea class="tool-in" rows="8" placeholder="粘贴 robots.txt 内容" aria-label="robots"></textarea>'
        + '<div class="tool-bar"><label class="tool-lbl">待检查 URL <input class="tool-num" id="rb-u" placeholder="/admin/public/x.html" style="width:230px"></label>'
        + '<label class="tool-lbl">User-Agent <input class="tool-num" id="rb-a" placeholder="Googlebot" style="width:150px"></label>'
        + '<button class="primary tool-run">检查</button><button class="tool-copy">复制结果</button></div><pre class="tool-out"></pre>';
      H.bind(el, function () {
        var src = el.querySelector('.tool-in').value;
        if (!src.trim()) throw new Error('请先粘贴 robots.txt');
        var url = el.querySelector('#rb-u').value.trim() || '/';
        var path;
        if (/^https?:\/\//i.test(url)) { try { path = new URL(url).pathname } catch (e) { throw new Error('URL 无法解析：' + url) } }
        else path = url.charAt(0) === '/' ? url : '/' + url.split(/[?#]/)[0];
        var parsed = parseRobots(src), r = robotsMatch(path, el.querySelector('#rb-a').value.trim(), parsed);
        var lines = ['检查路径: ' + path, '判定    : ' + r.verdict, r.rule ? '命中规则: ' + r.rule : '', '', '共 ' + parsed.groups.length + ' 个规则组：' + parsed.groups.map(function (g) { return g.ua + '(' + g.rules.length + ' 条' + (g.delay ? ', delay ' + g.delay : '') + ')' }).join('、')];
        if (parsed.sitemap.length) lines.push('Sitemap : ' + parsed.sitemap.join(' , '));
        lines.push('', '按主流爬虫通用语义（最长前缀优先、* 通配、$ 结尾精确匹配）实现，个别厂商实现有差异；实际以目标站点现行 robots 为准。');
        H.set(el, lines.join('\n'));
      });
      H.bindCopy(el);
    }
  });

  /* ---------- 8. PDF 加水印 ---------- */
  H.def('PDF 加水印', '文档处理', '逐页平铺文字水印，可调字号与透明度', '▨', {
    title: 'PDF 加水印（pdf-lib · 本地）',
    mount: function (el) {
      el.innerHTML = '<input type="file" accept="application/pdf" class="tool-file" aria-label="PDF 文件">'
        + '<div class="tool-bar"><label class="tool-lbl">水印文字 <input class="tool-in" value="CONFIDENTIAL" placeholder="仅西文与数字，标准字体无中文字形"></label>'
        + '<label class="tool-lbl">字号 <input class="tool-num" id="w-sz" type="number" value="28" min="6" max="200" style="width:72px"></label>'
        + '<label class="tool-lbl">透明度 <input class="tool-num" id="w-op" type="number" value="0.18" min="0.02" max="1" step="0.02" style="width:80px"></label>'
        + '<label class="tool-lbl">排布 <select class="tool-sel" id="w-md"><option value="tile">斜向平铺</option><option value="center">页面中央</option></select></label>'
        + '<button class="primary tool-run">加水印</button><button class="tool-dl">下载 PDF</button></div><pre class="tool-out"></pre>';
      var blob = null;
      H.bind(el, function () {
        var f = el.querySelector('.tool-file').files[0];
        if (!f) throw new Error('请先选择 PDF');
        if (typeof PDFLib === 'undefined') throw new Error('pdf-lib 未加载');
        var text = el.querySelector('.tool-in').value.trim();
        if (!text) throw new Error('水印文字不能为空');
        if (/[^\x20-\x7E]/.test(text)) throw new Error('内置标准字体没有 CJK 字形，中文水印请改用「图片加水印」先转图，或嵌入自定义字体');
        var size = Math.min(200, Math.max(6, parseFloat(el.querySelector('#w-sz').value) || 28));
        var op = Math.min(1, Math.max(0.02, parseFloat(el.querySelector('#w-op').value) || 0.18));
        var tile = el.querySelector('#w-md').value === 'tile';
        return f.arrayBuffer().then(function (buf) {
          return PDFLib.PDFDocument.load(new Uint8Array(buf), { ignoreEncryption: true });
        }).then(function (doc) {
          return doc.embedFont(PDFLib.StandardFonts.HelveticaBold).then(function (font) { return { doc: doc, font: font } });
        }).then(function (x) {
          var pages = x.doc.getPages(), rgb = PDFLib.rgb;
          pages.forEach(function (p) {
            var sz = p.getSize(), step = Math.max(size * 4, 120);
            var put = function (px, py) { p.drawText(text, { x: px, y: py, size: size, font: x.font, color: rgb(0.55, 0.55, 0.55), opacity: op, rotate: PDFLib.degrees(tile ? 35 : 0) }) };
            if (tile) { for (var yy = -sz.height; yy < sz.height * 2; yy += step) for (var xx = -sz.width; xx < sz.width * 2; xx += step) put(xx, yy) }
            else put((sz.width - text.length * size * 0.55) / 2, sz.height / 2);
          });
          return x.doc.save();
        }).then(function (bytes) {
          blob = new Blob([bytes], { type: 'application/pdf' });
          H.set(el, '已处理 ' + pages2len(el, f) + '（输出体积 ' + fmtSize(blob.size) + '）\n\n页面尺寸取自原 PDF；扫描件是图片，文字水印会压在图像之上但不会改变图像内容。');
        });
      });
      H.download(el, 'watermarked.pdf', function () { if (!blob) throw new Error('先生成'); return blob });
    }
  });

  /* ---------- 9. PDF 页面整理 ---------- */
  H.def('PDF 页面整理', '文档处理', '按页码序列抽页、重排、旋转，输出新 PDF', '⊞', {
    title: 'PDF 页面整理（pdf-lib · 抽页 / 重排 / 旋转）',
    mount: el => {
      el.innerHTML = '<input type="file" accept="application/pdf" class="tool-file" aria-label="PDF 文件">'
        + '<div class="tool-bar"><label class="tool-lbl">保留页序 <input class="tool-in" placeholder="例 3,1-2,5-last（按此顺序输出）" value="1-last"></label>'
        + '<label class="tool-lbl">旋转 <select class="tool-sel" id="p-rt"><option value="0">不旋转</option><option value="90">90°</option><option value="180">180°</option><option value="270">270°</option></select></label>'
        + '<button class="primary tool-run">整理</button><button class="tool-dl">下载 PDF</button></div><pre class="tool-out"></pre>';
      var blob = null;
      H.bind(el, function () {
        var f = el.querySelector('.tool-file').files[0];
        if (!f) throw new Error('请先选择 PDF');
        if (typeof PDFLib === 'undefined') throw new Error('pdf-lib 未加载');
        var deg = parseInt(el.querySelector('#p-rt').value, 10) || 0;
        return f.arrayBuffer().then(function (buf) {
          return PDFLib.PDFDocument.load(new Uint8Array(buf), { ignoreEncryption: true });
        }).then(function (src) {
          var total = src.getPageCount(), keep = parsePages(el.querySelector('.tool-in').value, total);
          return PDFLib.PDFDocument.create().then(function (out) {
            return out.copyPages(src, keep.map(function (n) { return n - 1 })).then(function (copied) {
              copied.forEach(function (p, i) {
                out.addPage(p);
                if (deg) p.setRotation(PDFLib.degrees(deg));
              });
              return out.save();
            }).then(function (bytes) {
              blob = new Blob([bytes], { type: 'application/pdf' });
              H.set(el, '原 ' + total + ' 页 → 输出 ' + keep.length + ' 页\n保留页序: ' + keep.join(',') + (deg ? '\n每页旋转 ' + deg + '°' : '') + '\n\n加密 PDF 用 ignoreEncryption 尝试读取，若原文件带权限限制，产出可能仍不可编辑。');
            });
          });
        });
      });
      H.download(el, 'picked.pdf', function () { if (!blob) throw new Error('先整理'); return blob });
    }
  });

  /* ---------- 10. 文件 SHA-256 清单 ---------- */
  function pages2len(el, f) { return f.name + ' 共 ' + (f.size / 1024).toFixed(1) + ' KB' }
  H.def('文件 SHA-256 清单', '开发工具', '批量算摘要与大小，产出可粘贴的校验清单', '⛨', {
    title: '文件 SHA-256 批量校验（WebCrypto）',
    mount: function (el) {
      el.innerHTML = '<input type="file" class="tool-files" multiple aria-label="待校验文件">'
        + '<div class="tool-bar"><button class="primary tool-run">计算</button><button class="tool-copy">复制清单</button></div><pre class="tool-out"></pre>';
      H.bind(el, function () {
        var files = Array.prototype.slice.call(el.querySelector('.tool-files').files || []);
        if (!files.length) throw new Error('请先选择文件');
        if (files.length > 50) throw new Error('一次最多 50 个，避免长时间无响应');
        var subtle = H.subtle();
        H.set(el, '计算中… ' + files.length + ' 个');
        return files.reduce(function (chain, f) {
          return chain.then(function (acc) {
            return f.arrayBuffer().then(function (b) { return subtle.digest('SHA-256', b) }).then(function (d) {
              acc.push(H.hx(new Uint8Array(d)) + '  ' + f.name + '  (' + f.size + ' B)');
              return acc;
            });
          });
        }, Promise.resolve([])).then(function (rows) {
          H.set(el, rows.join('\n') + '\n\n---\n格式为「sha256  文件名  (字节)」。发布校验时建议只保留摘要与文件名两列，配合 sha256sum -c 使用；SHA-256 只能证明完整性，不能证明来源可信。');
        });
      });
      H.bindCopy(el);
    }
  });

  /* ---------- 11. 浏览器 UA 解析 ---------- */
  // 内置规则表，原生实现：ua-parser-js v1 的 LICENSE 是 AGPL-3.0，与本项目许可证白名单冲突，不引入
  var UA_B = [['Edge', /Edg(?:e|A|iOS)?\/([\d.]+)/], ['微信浏览器', /MicroMessenger\/([\d.]+)/], ['Chrome iOS', /CriOS\/([\d.]+)/],
    ['Firefox iOS', /FxiOS\/([\d.]+)/], ['OPPO/OnePlus', /HiBrowser\/([\d.]+)/], ['Samsung Internet', /SamsungBrowser\/([\d.]+)/],
    ['Brave', /Brave\/([\d.]+)/], ['Vivaldi', /Vivaldi\/([\d.]+)/], ['Opera', /OPR\/([\d.]+)/], ['UC 浏览器', /UCBrowser\/([\d.]+)/],
    ['QQ 浏览器', /QQ\/([\d.]+)/], ['Quark', /Quark\/([\d.]+)/], ['Firefox', /Firefox\/([\d.]+)/], ['Chrome', /Chrome\/([\d.]+)/],
    ['Safari', /Version\/([\d.]+).*Safari/], ['IE', /MSIE ([\d.]+)/]];
  // CriOS/FxiOS 不能算 Blink：iOS 上所有浏览器都被强制使用 WebKit，UA 里的 Chrome 只是产品名
  var UA_E = [['Blink', /AppleWebKit\/[\d.]+.*(?:Edg|Chrome\/|OPR|SamsungBrowser|HiBrowser|UCBrowser)/], ['Gecko', /Gecko\/\d{8}/], ['WebKit', /AppleWebKit\/([\d.]+)/]];
  var UA_O = [['HarmonyOS', /HarmonyOS/], ['Windows 10/11', /Windows NT 10\.0/], ['Windows 8.1', /Windows NT 6\.3/],
    ['Windows 7', /Windows NT 6\.1/], ['Windows', /Windows NT [\d.]+/],
    ['iPadOS', /iPad/], ['iOS', /iPhone|iPod|CPU (?:iPhone )?OS/], ['Android', /Android ([\d.]+)/],
    ['macOS', /Mac OS X ([\d_]+)/], ['ChromeOS', /CrOS/], ['Linux', /Linux|X11/]];
  function pick(tbl, ua) { for (var i = 0; i < tbl.length; i++) { var m = ua.match(tbl[i][1]); if (m) return { name: tbl[i][0], version: m[1] ? m[1].replace(/_/g, '.') : '' } } return null }

  H.def('浏览器 UA 解析', '开发工具', '拆出浏览器、内核、系统与设备类型', '◉', {
    title: '浏览器 UA 解析（内置规则表，本地计算）',
    sample: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36 Edg/124.0.0.0',
    mount: function (el) {
      el.innerHTML = '<textarea class="tool-in" rows="4" placeholder="粘贴 User-Agent 字符串" aria-label="UA 输入"></textarea>'
        + '<div class="tool-bar"><button class="tool-copy" id="ua-mine">填入本机 UA</button>'
        + '<button class="primary tool-run">解析</button><button class="tool-copy">复制结果</button></div><pre class="tool-out"></pre>';
      el.querySelector('#ua-mine').onclick = function () {
        var t = el.querySelector('.tool-in');
        if (!navigator.userAgent) { toast('本机没有可读的 UA'); return }
        t.value = navigator.userAgent; t.dispatchEvent(new Event('input', { bubbles: true })); toast('已填入');
      };
      H.bind(el, function () {
        var ua = el.querySelector('.tool-in').value.trim();
        if (!ua) throw new Error('请先粘贴 UA');
        if (ua.length > 1000) throw new Error('UA 过长，请确认粘贴完整字符串');
        var b = pick(UA_B, ua), e = pick(UA_E, ua), o = pick(UA_O, ua);
        var mobile = /Mobile|Android|iPhone|iPod|Windows Phone/.test(ua), tablet = /iPad|Tablet|PlayBook/.test(ua) && !/iPhone/.test(ua);
        var dev = tablet ? '平板' : mobile ? '手机' : '桌面/服务器';
        var arch = /aarch64|arm64|ARM64/.test(ua) ? 'arm64' : /Win64|x64|x86_64|amd64/.test(ua) ? 'x86-64' : /i386|i686/.test(ua) ? 'x86' : /arm/i.test(ua) ? 'ARM' : '未标注';
        H.set(el, ['原始 UA : ' + ua, '', '浏览器  : ' + (b ? b.name + (b.version ? ' ' + b.version : '') : '未识别'),
          '渲染内核: ' + (e ? e.name + (e.version ? ' ' + e.version : '') : '未识别'), '系统    : ' + (o ? o.name + (o.version ? ' ' + o.version : '') : '未识别'),
          '设备    : ' + dev + ' · 架构 ' + arch, '',
          '规则来源：内置 UA_B/UA_E/UA_O 三张表按优先级首个命中，顺序有讲究（Edge 先于 Chrome、iPadOS 先于 iOS、HarmonyOS 先于 Android）。',
          '局限：Windows 10 与 11 的 UA 都是 NT 10.0，无法区分；iOS 上第三方浏览器实际仍走 WebKit；iPadOS 13+ 会伪装成 Macintosh；UA 可被任意改写（含指纹混淆），只做参考，不能用于安全判定或计费分流。'].join('\n'));
      });
      H.bindCopy(el);
    }
  });
})();
