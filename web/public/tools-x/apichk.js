/* NexTools 门户 · 分组「OpenAPI / Swagger 全量校验」（TOOLS.md ㉚「OpenAPI/Swagger 校验查看」的剩余项）
 * 门户里已有的「OpenAPI 摘要」（tools-x/dev3.js）只数条目、不碰 schema；本文件补全量 schema 校验 + 端点清单 + 本地质检。
 * 依赖两个本地包：vendor/yaml.js（js-yaml，解 YAML/JSON）+ vendor/nex-swagger.js（@apidevtools/swagger-parser 10.1.1 的 esbuild 打包）。
 *
 * 「门户一次对外请求都不许发」在这里是硬约束，做了三层：
 *   1) 输入只吃两条通道：文本框粘贴 + 本地文件（FileReader）；
 *   2) 调库之前先扫全文档的 $ref／$recursiveRef／$dynamicRef，凡不是 `#/` 开头的引用一律整份拒绝。
 *      这一步不能省：2026-10-19 在 vm 沙箱里实测（补上 AbortController 模拟浏览器），把一条 https 的 $ref 交给这个包，
 *      它真的调了 fetch('https://example.com/x.yaml')——空壳 shim 只挡住了 fs，挡不住库里的 http 解析器；
 *   3) 调库时再传 resolve.http.canRead=false / resolve.file.canRead=false 兜住漏网引用（实测同样不发请求），
 *      整条链路挂在 .then 的失败分支上统一 sanitize，任何 fs／网络报错翻成中文，不把英文堆栈吐给用户。
 * 字段名也是实测来的：这份打包抛出的异常对象**没有 `.errors`**，ajv 的错误挂在异常自身的数组下标与 `.details` 上，
 * 位置字段叫 `instancePath`（不是 jsonPointer／location／instancePtr）；库自带的 detail 文本因为 util 空壳变成空行，
 * 所以报告里的每条错误都由本站从 details 逐条拼中文＋原文，绝不用 e.message 糊用户。
 * 输出全部走 H.set（textContent），不拼 HTML；文案一律「结论 → 下一步动作 → 细节」三层中文。 */
(function () {
  var H = window.__nexH;
  if (!H) return;

  var LIB = 'swagger-parser 10.1.1（本站本地打包的 vendor/nex-swagger.js，Node 内建模块被空壳顶掉，只吃内存里的对象）';
  var METHODS = ['get', 'put', 'post', 'patch', 'delete', 'head', 'options', 'trace'];
  var SAFE_METHODS = ['get', 'delete', 'head', 'options'];
  var ITEM_KEYS = ['parameters', 'summary', 'description', 'servers', '$ref'];
  var REF_KEYS = ['$ref', '$recursiveRef', '$dynamicRef'];
  var MAX_EP = 40;
  var MAX_ERR = 25;
  var PRIVACY = '解析与校验都在你本机浏览器里完成，文档不出这台设备；本站不会替你拉取任何远程 $ref，也不会读你磁盘上的其他文件。';
  // 双保险：就算预扫描被绕过，这两个 canRead=false 也会让库里所有外部读取直接失败（实测不发请求）
  var PARSE_OPTS = { resolve: { http: { canRead: false }, file: { canRead: false } } };

  var EMPTY_MSG = '输入是空的，没有可校验的文档。\n'
    + '下一步：把 OpenAPI 3.x（顶层 openapi 字段）或 Swagger 2.0（顶层 swagger 字段）的 YAML／JSON 粘进上面的文本框，'
    + '或用上面的文件选择器挑一个本地 .yaml/.yml/.json（读文件也在这台机器上做）；懒得手写就先点「填入示例」。\n'
    + '细节：本站不吃 URL，也不会替你去仓库或网上取文件。';

  // ---------- 小工具 ----------
  function isObj(x) { return x !== null && typeof x === 'object' && !Array.isArray(x) }
  function typeName(x) { return Array.isArray(x) ? '数组' : x === null ? '空值' : typeof x }
  function typeZh(x) {
    if (Array.isArray(x)) return '数组';
    if (x === null || x === undefined) return '空值';
    if (typeof x === 'string') return '一段纯文本（字符串）';
    if (typeof x === 'number') return '一个数字';
    if (typeof x === 'boolean') return '布尔值';
    if (typeof x === 'object') return '对象';
    return typeName(x);
  }
  function txt(el) { var n = el.querySelector('.tool-in'); return n ? String(n.value == null ? '' : n.value) : '' }
  function chk(el, id) { var n = el.querySelector('#' + id); return !!(n && n.checked) }
  function fileOf(el) { var n = el.querySelector('.tool-file'); var f = n && n.files; return (f && f.length) ? f[0] : null }
  function firstLine(s) { return String(s == null ? '' : s).split('\n')[0] }
  function escTok(k) { return String(k).replace(/~/g, '~0').replace(/\//g, '~1') }
  function unTok(k) { return String(k).replace(/~1/g, '/').replace(/~0/g, '~') }
  function pad(s, n) { s = String(s); while (s.length < n) s += ' '; return s }
  function cut(s, n) { s = String(s == null ? '' : s); return s.length > n ? s.slice(0, Math.max(1, n - 1)) + '…' : s }
  function fmtSize(b) { b = Number(b) || 0; return b >= 1048576 ? (b / 1048576).toFixed(2) + ' MB' : b >= 1024 ? (b / 1024).toFixed(1) + ' KB' : Math.round(b) + ' B' }
  function nowStr() {
    var d = new Date(), z = function (n) { return n < 10 ? '0' + n : String(n) };
    return d.getFullYear() + '-' + z(d.getMonth() + 1) + '-' + z(d.getDate()) + ' ' + z(d.getHours()) + ':' + z(d.getMinutes()) + ':' + z(d.getSeconds());
  }
  function detached(el) {
    // 工具页会被整块重挂：容器一旦脱离文档，迟到的结果就不该再往页面里写
    try { return !!(el && document && document.body && document.body.contains && !document.body.contains(el)) } catch (e) { return false }
  }
  function mdEsc(s) { return String(s == null ? '' : s).replace(/\|/g, '\\|').replace(/\r?\n/g, ' ／ ') }
  function upper(s) { return String(s).toUpperCase() }
  function wrap(s, width, indent) {
    s = String(s == null ? '' : s);
    var out = [], line = '';                 // 首行接在调用方已有的前缀后面，续行才缩进
    for (var i = 0; i < s.length; i++) {
      line += s.charAt(i);
      if (line.length >= width) { out.push(line); line = indent }
    }
    out.push(line);
    return out.join('\n');
  }
  // 本站自己写好的中文三层错误：打上标记，sanitize 认得就不二次加工（免得把「拒绝外链」的话改写成通用兜底文案）
  function zhErr(msg) { var e = new Error(msg); e.__nexZh = 1; return e }
  function isZh(e) { return !!(e && e.__nexZh) }
  function plain(s) { return String(s == null ? '' : s).replace(/\s+/g, ' ').trim() }

  function needLib(url, name, hint) {
    return H.need(url, name).then(null, function (e) {
      throw zhErr('本地依赖 ' + url + ' 没加载起来（' + firstLine(H.errText(e)) + '）。\n'
        + '下一步：' + hint + '\n'
        + '细节：这个文件只从站内 vendor/ 目录取，本站不会从 CDN 或任何外部域名加载它。');
    });
  }

  // ---------- 输入通道二：本地文件（FileReader） ----------
  function readFileText(f) {
    return new Promise(function (res, rej) {
      if (typeof FileReader !== 'function') {
        rej(zhErr('当前浏览器不提供 FileReader，本地文件读不了。\n下一步：把文件内容复制粘贴到上面的文本框，再点校验。'));
        return;
      }
      var r = new FileReader();
      r.onload = function () { res(String(r.result == null ? '' : r.result)) };
      r.onerror = function () {
        rej(zhErr('本地文件读不出来：可能被别的程序占用、正在云同步，或已被移动/改名。\n'
          + '下一步：重新选一次文件，或把内容复制到上面的文本框里再校验。\n'
          + '细节：本站只用 FileReader 在你本机内存里读你刚选的这一个文件，不会上传，也不会顺带去读同目录的其他文件。'));
      };
      try { r.readAsText(f) } catch (e) {
        rej(zhErr('浏览器拒绝了这次文件读取。\n下一步：把文件内容复制到文本框里再校验。\n细节：' + firstLine(H.errText(e))));
      }
    });
  }

  // ---------- 输入通道一：文本框；两条通道都在这里统一解析 ----------
  function parseText(raw, YAML) {
    if (!YAML || typeof YAML.load !== 'function') {
      throw zhErr('YAML/JSON 解析器（本地 vendor/yaml.js）没提供 load 方法。\n下一步：请让站长核对该文件是否为 js-yaml 的那份打包。');
    }
    var doc;
    try { doc = YAML.load(String(raw)) } catch (e) {
      var m = String((e && e.message) || e).match(/\((\d+):(\d+)\)/);
      throw zhErr('文档没解析成结构：既不是合法 YAML，也不是合法 JSON。\n'
        + '下一步：' + (m ? ('先看第 ' + m[1] + ' 行第 ' + m[2] + ' 列附近；') : '') + 'YAML 不能用 Tab 缩进、键后面要有空格、以 # 开头的值必须整体加引号（例如 $ref: "#/components/schemas/Tool"）；JSON 常见毛病是少引号与多尾逗号。\n'
        + '细节：' + firstLine(H.errText(e)) + '（解析用本地 vendor/yaml.js，js-yaml 口径：yes/no/on/off 一律按字符串读，不当布尔）');
    }
    if (!isObj(doc)) {
      throw zhErr('解析出来的是' + typeZh(doc) + '，不是一份接口文档。\n'
        + '下一步：文档顶层必须是一个映射（对象），里面至少有 openapi（或 swagger）、info、paths 三块；如果你粘的是文档中间的一段，请连顶层一起粘过来。\n'
        + '细节：开头是「' + cut(plain(String(raw)).slice(0, 80), 80) + '」。');
    }
    return doc;
  }

  // ---------- 关键一层：调库之前先扫外链引用，凡不是 #/ 开头的整份拒绝 ----------
  function mkGuard() {
    var arr = [], ws = (typeof WeakSet === 'function') ? new WeakSet() : null;
    return {
      hit: function (n) {
        if (ws) { if (ws.has(n)) return true; ws.add(n); return false }
        for (var i = 0; i < arr.length; i++) if (arr[i] === n) return true;
        if (arr.length < 4000) arr.push(n);
        return false;
      }
    };
  }
  function walk(node, ptr, depth, guard, cb) {
    if (!node || typeof node !== 'object') return;
    if (depth > 90) return;                 // 深到离谱的文档不再下钻（YAML 能写得极深）
    if (guard.hit(node)) return;            // 共享锚点／循环结构：同一个节点只走一次
    var keys = Object.keys(node);
    for (var i = 0; i < keys.length; i++) {
      var k = keys[i], v = node[k], cp = ptr + '/' + escTok(k);
      if (REF_KEYS.indexOf(k) >= 0 && typeof v === 'string') cb(k, v, cp);
      if (v && typeof v === 'object') walk(v, cp, depth + 1, guard, cb);
    }
  }
  function refProblem(v) {
    if (v.indexOf('#/') === 0) return '';
    if (v === '#') return '裸 # 指向整份文档根节点（本站只按 #/ 开头的 JSON Pointer 处理）';
    if (v.charAt(0) === '#') return '同文档锚点写法（OpenAPI 3.1 的 $anchor，如 #item）；本站只认 #/ 开头的 JSON Pointer';
    if (/^https?:/i.test(v)) return '远程地址（http/https）';
    if (/^[a-z][a-z0-9+.\-]*:/i.test(v)) return '带协议的其他 URI（file:／data: 之类）';
    return '跨文档／本地文件引用';
  }
  function scanExternal(doc) {
    var hits = [];
    walk(doc, '', 0, mkGuard(), function (k, v, ptr) {
      var why = refProblem(v);
      if (why) hits.push({ key: k, ref: v, ptr: ptr, why: why });
    });
    return hits;
  }
  function extBlock(hits) {
    var lines = ['文档被拒绝：里面有 ' + hits.length + ' 处引用不是本文档的内部引用，本站没有替你去找它们。',
      '下一步：本站不会替你去拉远程或本地文件引用（前端零外联是硬约束）——把要引用的 schema 粘进同一份文件里，'
      + '改成 #/components/schemas/X（Swagger 2.0 写 #/definitions/X）这种形式，再点一次校验。',
      '细节：需要改写的位置（列出前 ' + Math.min(hits.length, 20) + ' 条）：'];
    for (var i = 0; i < hits.length && i < 20; i++) {
      lines.push('  · ' + humanPtr(hits[i].ptr) + ' 的 ' + hits[i].key + ' → ' + cut(hits[i].ref, 120) + '（' + hits[i].why + '）');
    }
    if (hits.length > 20) lines.push('  …还有 ' + (hits.length - 20) + ' 处同类引用未列出。');
    lines.push('补充：本站只承认以 #/ 开头的同文档 JSON Pointer；#锚点名 虽然也在同一份文档里，但要先解析 $anchor，本站一并拒绝，改成 #/ 路径即可。');
    return lines.join('\n');
  }

  // ---------- 版本判定：顺带把结构问题用中文讲清楚，不拿库那句英文糊用户 ----------
  function versionOf(doc) {
    var top = Object.keys(doc);
    var o = doc.openapi, s = doc.swagger;
    var ver = { line: '', raw: '', title: '', note: '', numVer: false };
    if (typeof o === 'number') { o = String(o); ver.numVer = true }
    if (typeof s === 'number') { s = String(s); ver.numVer = true }
    if (typeof o === 'string') {
      ver.raw = o;
      if (o.indexOf('3.1') === 0) {
        ver.line = '3.1';
        ver.title = 'OpenAPI ' + o;
        ver.note = '按 OpenAPI 3.1 的元模式（@apidevtools/openapi-schemas 的 3.1 版 + ajv 2020-12）校验。'
          + '但要说清口径差异：库里为绕开 ajv 处理 $dynamicRef 的已知 bug 做了手工变通（删掉 $defs.schema 的 $dynamicAnchor，'
          + '再把 components.schemas／header／media-type／parameter 里的 schema 指回那份定义）。'
          + '所以本站对 3.1 校的是「OpenAPI 文档结构」，你 schema 字段里用的 JSON Schema 2020-12 关键字（$defs、$dynamicRef、$anchor 等）本站不校，'
          + '也不保证与官方 3.1 validator 逐条等价——别把这份报告当 3.1 的合规证明。';
      } else if (o.indexOf('3.0') === 0) {
        ver.line = '3.0';
        ver.title = 'OpenAPI ' + o;
        ver.note = '按 OpenAPI 3.0 的元模式（ajv-draft-04，allErrors 一次报全）校验：字段名、必填项、类型、枚举、响应码格式、'
          + '内部 $ref 指向的节点是否存在都会校。你 schema 里的示例值是否真的满足你自己定的约束、接口能否调通，不在校验范围内。';
      } else {
        ver.line = 'other';
        ver.title = 'OpenAPI ' + o + '（这个版本号不在本站能如实支持的范围里）';
        ver.note = '口径偏差要写清楚：库只按「openapi 是否以 3.1 开头」分支，其余版本号一律拿 3.0 的元模式去套。'
          + '也就是说 ' + o + ' 这份文档是被当成 3.0 校的——如果它是 3.2/3.3 之类的新版本，'
          + '新增字段会被误报成「不允许的字段」，3.0 里已废弃的写法也不会被指出。本报告结论只当 3.0 口径参考。';
      }
    } else if (typeof s === 'string') {
      ver.raw = s;
      ver.line = (s.indexOf('2.') === 0) ? '2.0' : 'other';
      ver.title = 'Swagger ' + s;
      ver.note = '按 Swagger 2.0 的元模式校验，另外库里还有一套 2.0 专属私有规则（路径参数必须声明且 required:true、'
        + 'body 与 formData 互斥、响应码取值范围、同名参数不可重复、array 必须带 items 等）。'
        + '这套私有规则只作用于 2.0，3.x 完全不跑——所以 3.x 的路径参数对不上，只靠本报告第四节（本站自查）兜住（实测：3.x 少声明路径参数，库照样判通过）。';
      if (ver.line === 'other') ver.note = 'swagger 字段的值是「' + s + '」，不是 2.x，但库仍按 2.0 的元模式校；本报告结论按 2.0 口径看。' + ver.note;
    } else {
      throw zhErr('认不出版本，也就没敢开始校验：顶层既没有 openapi（3.x 的版本字段）也没有 swagger（2.x 的版本字段）。\n'
        + '下一步：3.x 文档写 openapi: 3.0.3 或 openapi: 3.1.0；2.0 文档写 swagger: "2.0"（版本值是字符串，不能写成数字 2.0）。\n'
        + '细节：当前顶层键是 [' + (top.length ? top.join('、') : '空') + ']。');
    }
    if (ver.numVer) {
      ver.title += '（版本号被写成了数字）';
      ver.note += ' 另外：版本号在文档里是数字而不是字符串（规范里 openapi／swagger 的值都必须是字符串，如 "2.0"、3.0.3）。'
        + '本站按数字转成字符串继续判版本，但校验库会把这一处报成 schema 错误——请给它加上引号。';
    }
    if (!isObj(doc.info)) {
      throw zhErr((doc.info === undefined ? '缺少 info' : 'info 是' + typeZh(doc.info) + '，不是对象') + '：文档标题与版本都写在这里，规范要求必须有。\n'
        + '下一步：补成 info: { title: 你的接口名, version: "1.0.0" }（3.x 的 info.version 是必填字符串）。\n'
        + '细节：顶层现有键 [' + top.join('、') + ']。');
    }
    var hasPaths = isObj(doc.paths) && Object.keys(doc.paths).length > 0;
    var hasHooks = isObj(doc.webhooks) && Object.keys(doc.webhooks).length > 0;
    if (!hasPaths && !hasHooks) {
      var p = doc.paths;
      var pd = p === undefined ? '缺少 paths：接口清单必须写在这里，没有它就没有可校验的端点'
        : (isObj(p) && !Object.keys(p).length ? 'paths 是空对象，一条接口都没有'
          : 'paths 是' + typeZh(p) + '，规范要求它是 { "/路径": { "get": { … } } } 形式的对象');
      throw zhErr(pd + '。\n下一步：按 paths: { "/tools": { "get": { "responses": { "200": { "description": "OK" } } } } } 的形状补至少一条——'
        + '键是 / 开头的路径，值是方法表，每个操作都必须有 responses 且至少一个状态码。\n'
        + '细节：当前 paths 的内容是 ' + cut(JSON.stringify(p === undefined ? null : p), 120) + '，顶层键 [' + top.join('、') + ']。');
    }
    ver.onlyWebhooks = !hasPaths && hasHooks;
    return ver;
  }

  // ---------- 内部引用取值（只吃 #/ 开头，全程在本机内存里） ----------
  function byPtr(doc, ref) {
    if (typeof ref !== 'string' || ref.indexOf('#/') !== 0) return { ok: false, why: '不是 #/ 开头的内部引用' };
    var segs = ref.slice(2).split('/'), cur = doc, i;
    for (i = 0; i < segs.length; i++) {
      var k = unTok(segs[i]);
      if (cur === null || typeof cur !== 'object' || !Object.prototype.hasOwnProperty.call(cur, k)) {
        return { ok: false, why: '按 ' + ref + ' 走到第 ' + (i + 1) + ' 段「' + k + '」时文档里没有这个键' };
      }
      cur = cur[k];
    }
    return { ok: true, value: cur };
  }

  // ---------- 库的异常 → 统一错误清单（实测字段：details／数组下标 + instancePath） ----------
  function libErrors(e) {
    var out = [], i, x;
    if (e && Array.isArray(e.details)) { for (i = 0; i < e.details.length; i++) if (e.details[i]) out.push(e.details[i]) }
    if (!out.length && e && typeof e.length === 'number') {
      for (i = 0; i < e.length; i++) { x = e[i]; if (x && typeof x === 'object' && (x.message || x.keyword)) out.push(x) }
    }
    if (!out.length && e && Array.isArray(e.errors)) { for (i = 0; i < e.errors.length; i++) if (e.errors[i]) out.push(e.errors[i]) }
    if (!out.length) {
      out.push({
        keyword: '', instancePath: '',
        message: String((e && e.message) || H.errText(e) || '未知错误'),
        __name: (e && e.name) || '', __code: (e && e.code) || '', __source: (e && e.source) || '', __path: (e && e.path) || null
      });
    }
    return out;
  }
  function humanPtr(p) {
    if (typeof p !== 'string' || !p) return '（文档根节点）';
    var segs = p.split('/').slice(1), human = '', i;
    for (i = 0; i < segs.length; i++) {
      var k = unTok(segs[i]);
      human += (i === 0 ? '' : '.') + (/^[0-9]+$/.test(k) ? '[' + k + ']' : (/^[\w.@\-]+$/.test(k) ? k : '["' + k + '"]'));
    }
    return p + '（即 ' + (human || '整份文档') + '）';
  }
  var KW_ZH = {
    required: function (p) { return '这里缺了必填字段「' + (p.missingProperty || '?') + '」' },
    additionalProperties: function (p) { return '这一层不接受自定义键，但多出来一个「' + (p.additionalProperty || '?') + '」（最常见是字段名拼错，或把 2.0 的写法混进了 3.x）' },
    enum: function (p) { return '取值不在允许列表里，只能写成：' + (p.allowedValues ? (Array.isArray(p.allowedValues) ? p.allowedValues.join(' / ') : String(p.allowedValues)) : '见原文') },
    const: function (p) { return '这个位置的值必须正好是「' + String(p.allowedValue) + '」' },
    type: function (p) { return '类型不对，应当是 ' + (p.type || '?') + ' 型' },
    oneOf: function () { return '这一段必须正好命中规范里的某一种写法，但一种都没命中'
      + '（最常见的三种：同一个对象里写了 $ref 又带了别的字段；parameters/responses 混用了 2.0 与 3.x 的结构；该给 schema 对象的地方写了裸字符串）' },
    anyOf: function () { return '这一段一种合法写法都没匹配上（anyOf 全不通过）' },
    allOf: function () { return '这一段没有同时满足规范要求的几条约束' },
    not: function () { return '规范明确禁止这里出现这个字段/这种写法' },
    minProperties: function (p) { return '这里是空对象，规范要求至少要有 ' + (p.limit || 1) + ' 个字段（例如 responses 至少要写一个状态码）' },
    maxProperties: function (p) { return '字段太多，这一层最多 ' + (p.limit || '?') + ' 个' },
    minItems: function (p) { return '数组条目太少，至少要 ' + (p.limit || 1) + ' 项' },
    maxItems: function (p) { return '数组条目太多，最多 ' + (p.limit || '?') + ' 项' },
    uniqueItems: function () { return '数组里有重复项' },
    pattern: function (p) { return '写法不符合格式要求（规范用的正则：' + (p.pattern || '?') + '），比如路径要以 / 开头、响应码要写成 200／4XX 这种' },
    format: function (p) { return '这个值不符合 ' + (p.format || '?') + ' 的格式约定' },
    minLength: function (p) { return '字符串太短，至少 ' + (p.limit || 1) + ' 个字符' },
    maxLength: function (p) { return '字符串太长，最多 ' + (p.limit || '?') + ' 个字符' },
    minimum: function (p) { return '数值太小，下限是 ' + (p.limit === undefined ? '?' : p.limit) },
    maximum: function (p) { return '数值太大，上限是 ' + (p.limit === undefined ? '?' : p.limit) },
    dependentRequired: function (p) { return '写了这个字段就必须一起写：' + (p.missingProperty || '?') },
    propertyNames: function () { return '有个键名不符合规范要求的写法' },
    patternProperties: function () { return '有个键名或键值不符合这一层的模式要求' }
  };
  var KW_NEXT = {
    required: '下一步：在这个位置补上缺的那个字段（键必须写出来，值为空字符串不算写了）。',
    additionalProperties: '下一步：把多出来的键删掉或改成规范里的名字；确实要放自己的扩展，请用 x- 开头的字段名。',
    enum: '下一步：换成上面列出的允许值之一（注意大小写；HTTP 状态码在 YAML/JSON 里建议加引号）。',
    type: '下一步：把这个位置改成要求的类型（数字别加引号，对象别写成字符串）。',
    oneOf: '下一步：只保留一种合法写法——用 $ref 就单独一行 $ref，别和别的字段混写在同一层；'
      + '2.0 与 3.x 的结构不要串（3.x 是 requestBody + content，2.0 是 in:body + schema）。',
    minProperties: '下一步：至少填一个条目，比如 responses 里写 "200": { "description": "OK" }。',
    pattern: '下一步：按规范要求的格式改写这个值。'
  };
  function zhAjv(x) {
    var kw = x.keyword || '', p = x.params || {}, f = KW_ZH[kw];
    var zh = f ? f(p) : '规范在这个位置不接受当前写法（关键字 ' + (kw || '未给出') + '）';
    return { zh: zh, kw: kw, next: KW_NEXT[kw] || '下一步：对照位置与原文改这一处；改不动就先用门户里的「OpenAPI 摘要」工具比对整体清单。' };
  }
  var OTHER = [
    [/is not a valid Openapi API definition/i, '顶层结构不像一份接口文档：至少要同时有 openapi（或 swagger）、info 与 paths。'],
    [/missing path parameter/i, '路径里写了 {占位符}，但对应参数没有声明（这是库的 Swagger 2.0 私有规则；3.x 不跑这条，靠第四节兜）。'],
    [/Path parameters cannot be optional/i, '路径参数被写成了可选：规范要求 in: path 的参数必须 required: true。'],
    [/no corresponding \{/i, '声明了 in: path 的参数，但路径串里没有对应的 {占位符}（多半是名字少写字母或占位符漏写）。'],
    [/has duplicate parameters/i, '同一个操作里出现了同名同位置的参数。'],
    [/Found multiple .* parameters named/i, '参数重名：同一个 name + 同一个 in 在一个操作里只能有一个。'],
    [/multiple path placeholders/i, '同一条路径里写了两个一模一样的 {占位符}。'],
    [/body parameters and formData/i, 'body 参数与 formData 参数互斥，只能二选一。'],
    [/Only one is allowed/i, '这一层只允许出现一个，你写了多个。'],
    [/must consume multipart\/form-data/i, '带文件上传的参数必须声明 consumes 为 multipart/form-data 或 application/x-www-form-urlencoded。'],
    [/invalid response code/i, '响应码写得不在 100–599 范围内，也不是 default。'],
    [/so it must include an "items" schema/i, 'type 是 array 的 schema 必须写 items，说明数组元素长什么样。'],
    [/has an invalid type/i, '这个 schema 的 type 不是规范允许的类型名。'],
    [/Unable to resolve/i, '有一条 $ref 指向了本站拿不到的位置（外部引用已被拦住；若它是 #/ 开头的内部引用，说明指错了地方）。'],
    [/does not exist/i, '有一条 #/ 开头的内部引用指向了文档里不存在的节点（引用名写错，或那一段还没写）。'],
    [/Error downloading/i, '库想去下载一个外部引用，被本站拦住了（正常情况下预扫描会先一步拒绝整份文档）。'],
    [/Circular/i, '文档里有循环引用（A 引用 B、B 又指回 A）：本站不做解引用，请先展开成显式写法。'],
    [/uplicate operation id/i, 'operationId 有重名：客户端代码生成器会撞车。'],
    [/Not allowed to read/i, '有一条引用想去读文件或下载，被本站关掉了（预扫描漏掉的新形态；把内容合并进这一份文档再校验）。']
  ];
  function zhOther(msg, name, code, source) {
    var m = String(msg || '');
    for (var i = 0; i < OTHER.length; i++) {
      if (OTHER[i][0].test(m)) return OTHER[i][1] + '（原文：' + cut(plain(m), 220) + '）';
    }
    if (code === 'EUNMATCHEDRESOLVER' || name === 'MissingPointerError') {
      return '内部引用指向的位置在文档里找不到' + (source ? '（来源：' + cut(String(source), 80) + '）' : '') + '（原文：' + cut(plain(m), 220) + '）';
    }
    if (name === 'ResolverError' || code === 'ERESOLVER') {
      return '有一条引用没能解析' + (source ? '（指向：' + cut(String(source), 100) + '）' : '') + '（原文：' + cut(plain(m), 220) + '）';
    }
    return '校验库拒绝了这个位置，但本站没学过这条报错的中文说法（错误类型：' + (name || '未给出') + (code ? '/' + code : '') + '）。原文：' + cut(plain(m), 260);
  }
  function renderErrors(list) {
    var items = [], seen = {}, i;
    for (i = 0; i < list.length; i++) {
      var x = list[i], line, ptr = '';
      if (typeof x.instancePath === 'string') ptr = x.instancePath;
      else if (typeof x.jsonPointer === 'string') ptr = x.jsonPointer;
      else if (typeof x.instancePtr === 'string') ptr = x.instancePtr;
      else if (typeof x.location === 'string') ptr = x.location;
      else if (Array.isArray(x.path)) ptr = '/' + x.path.map(escTok).join('/');
      var msg = String(x.message || '');
      if (x.keyword) { var t = zhAjv(x); line = { ptr: ptr, zh: t.zh, kw: t.kw, next: t.next, en: msg } }
      else line = { ptr: ptr, zh: zhOther(msg, x.__name, x.__code, x.__source), kw: '', en: '', next: '下一步：按上面指出的位置与原因改这一处；看不出问题就把文档减半提交，定位到具体那一段。' };
      var key = line.ptr + '|' + line.zh + '|' + line.en;
      if (seen[key]) continue;            // ajv 的 oneOf 会在同一段刷屏：同位置同话只留一条
      seen[key] = 1;
      items.push(line);
    }
    return items;
  }

  // ---------- 端点抽取 + 本地质检（不依赖 schema） ----------
  function collect(doc, ver) {
    var is2 = ver.line === '2.0';
    var paths = isObj(doc.paths) ? doc.paths : {};
    var names = Object.keys(paths).sort();
    var rows = [], qc = [];
    var idSeen = {}, dupIds = {}, noDesc = [], shape = [], brokenParams = [], bodyOnRead = [];
    var usedTags = {}, declaredTags = {}, refNames = {};
    var secGlobal = Array.isArray(doc.security) && doc.security.length > 0;
    var i, j, k;

    for (i = 0; i < names.length; i++) {
      var p = names[i], item = paths[p];
      if (String(p).charAt(0) !== '/') shape.push('路径「' + p + '」不以 / 开头（规范要求以 / 起始），仍按原样列出');
      if (!isObj(item)) { shape.push('paths["' + p + '"] 是' + typeZh(item) + '，不是方法表，整条跳过'); continue }
      var itemParams = [];
      if (item.parameters !== undefined) {
        if (Array.isArray(item.parameters)) itemParams = resolveList(doc, item.parameters, brokenParams);
        else shape.push('paths["' + p + '"].parameters 是' + typeZh(item.parameters) + '，规范要求数组，本站按 0 个路径级参数计');
      }
      var ph = placeholders(p);
      var found = [];
      for (j = 0; j < METHODS.length; j++) if (item[METHODS[j]] !== undefined) found.push(METHODS[j]);
      var junk = Object.keys(item);
      for (j = 0; j < junk.length; j++) {
        k = junk[j];
        if (METHODS.indexOf(k) < 0 && ITEM_KEYS.indexOf(k) < 0) shape.push('paths["' + p + '"] 下的「' + k + '」既不是 HTTP 方法也不是保留字段（方法名必须小写），已忽略');
      }
      if (!found.length) { shape.push('paths["' + p + '"] 下一条方法都没有（get/put/post/patch/delete/head/options/trace），这个路径不进清单'); continue }
      for (j = 0; j < found.length; j++) {
        var m = found[j], op = item[m];
        if (!isObj(op)) { shape.push(upper(m) + ' ' + p + ' 的定义是' + typeZh(op) + '，跳过'); continue }
        var own = [];
        if (op.parameters !== undefined) {
          if (Array.isArray(op.parameters)) own = resolveList(doc, op.parameters, brokenParams);
          else shape.push(upper(m) + ' ' + p + ' 的 parameters 是' + typeZh(op.parameters) + '，规范要求数组，按 0 计');
        }
        var all = own.concat(itemParams);
        var id = typeof op.operationId === 'string' ? op.operationId : '';
        if (id) { if (idSeen[id] && !dupIds[id]) dupIds[id] = 1; idSeen[id] = 1 }
        var summary = typeof op.summary === 'string' ? op.summary : '';
        var desc = typeof op.description === 'string' ? op.description : '';
        if (!summary && !desc) noDesc.push(upper(m) + ' ' + p + (id ? '（' + id + '）' : ''));
        var codes = isObj(op.responses) ? Object.keys(op.responses) : (op.responses === undefined ? null : []);
        var bodyN = is2 ? countBodyParams(all) : (op.requestBody !== undefined ? 1 : 0);
        if (SAFE_METHODS.indexOf(m) >= 0 && bodyN > 0) bodyOnRead.push(upper(m) + ' ' + p + (id ? '（' + id + '）' : ''));
        var declared = {}, pathPs = [];
        for (k = 0; k < all.length; k++) {
          var q = all[k];
          if (isObj(q) && q.in === 'path' && typeof q.name === 'string') { pathPs.push(q); declared[q.name] = 1 }
        }
        var miss = [], orphan = [], opt = [];
        for (k = 0; k < ph.length; k++) if (!declared[ph[k]]) miss.push(ph[k]);
        for (k = 0; k < pathPs.length; k++) {
          // ph 里存的是占位符的名字（{id} → id），别拿 '{id}' 去比，否则每条路径都会被误判成「多余参数」
          if (ph.indexOf(pathPs[k].name) < 0) orphan.push(pathPs[k].name);
          else if (pathPs[k].required !== true) opt.push(pathPs[k].name);
        }
        var sec = op.security !== undefined
          ? (Array.isArray(op.security) ? (op.security.length ? '操作级有' : '显式免鉴权') : '写了 security')
          : (secGlobal ? '继承全局' : '未声明');
        var tags = [];
        if (Array.isArray(op.tags)) {
          for (k = 0; k < op.tags.length; k++) if (typeof op.tags[k] === 'string') tags.push(op.tags[k]);
        } else if (op.tags !== undefined) shape.push(upper(m) + ' ' + p + ' 的 tags 不是数组（是' + typeZh(op.tags) + '），按无标签计');
        for (k = 0; k < tags.length; k++) usedTags[tags[k]] = (usedTags[tags[k]] || 0) + 1;
        rows.push({
          method: upper(m), path: p, id: id, summary: summary || cut(plain(desc), 40),
          params: all.length, pathLevel: itemParams.length, codes: codes, sec: sec, tags: tags,
          dep: op.deprecated === true, body: bodyN, miss: miss, orphan: orphan, opt: opt
        });
      }
    }

    if (Array.isArray(doc.tags)) {
      for (i = 0; i < doc.tags.length; i++) { var t = doc.tags[i]; if (t && typeof t.name === 'string') declaredTags[t.name] = 1 }
    } else if (doc.tags !== undefined) shape.push('顶层 tags 不是数组（是' + typeZh(doc.tags) + '），标签一致性检查只看操作里的 tags');

    walk(doc, '', 0, mkGuard(), function (key, v) {
      if (key !== '$ref') return;
      var segs = v.split('/');
      if (segs.length >= 4 && segs[1] === 'components' && segs[2] === 'schemas') refNames[segs[3]] = (refNames[segs[3]] || 0) + 1;
      else if (segs.length >= 3 && (segs[1] === 'definitions' || segs[1] === 'parameters' || segs[1] === 'responses')) refNames[segs[2]] = (refNames[segs[2]] || 0) + 1;
    });

    var where = is2 ? 'definitions' : 'components/schemas';
    var schemas = is2 ? (isObj(doc.definitions) ? doc.definitions : {}) : (isObj(doc.components) && isObj(doc.components.schemas) ? doc.components.schemas : {});
    var schemaNames = Object.keys(schemas);
    var unused = schemaNames.filter(function (n) { return !refNames[n] });
    var dupList = Object.keys(dupIds);

    qc.push(dupList.length
      ? [2, 'operationId 是否重名', '这 ' + dupList.length + ' 个名字被多个操作共用：' + dupList.slice(0, 8).join('、') + (dupList.length > 8 ? '…' : '') + '。',
        '下一步：每个操作起唯一名字（客户端生成器直接拿它当方法名，重名会撞车或静默覆盖），习惯用 动词+资源 的驼峰式。']
      : [0, 'operationId 是否重名', rows.length + ' 个操作里没有重名的 operationId。', '下一步：无（operationId 缺省不判失败，只有要生成客户端代码时才必须给）。']);
    qc.push(noDesc.length
      ? [1, '是否写了 summary／description', '这 ' + noDesc.length + ' 个操作既没 summary 也没 description：' + noDesc.slice(0, 8).join('、') + (noDesc.length > 8 ? '…' : '') + '。',
        '下一步：至少给 summary 写一句人话（文档站与 IDE 悬浮提示直接显示它），约束和返回条件写在 description。']
      : [0, '是否写了 summary／description', rows.length + ' 个操作都写了 summary 或 description。', '下一步：无。']);
    qc.push(unused.length
      ? [1, '定义了却没人引用的模型（' + where + '）', '这 ' + unused.length + ' 个模型没有任何 $ref 用到：' + unused.slice(0, 10).join('、') + (unused.length > 10 ? '…' : '') + '（共 ' + schemaNames.length + ' 个）。',
        '下一步：确认是漏了引用（把对应 responses/requestBody 的 schema 指过来）还是历史遗留（删掉，或用 x-internal 标注保留原因）。']
      : [0, '定义了却没人引用的模型（' + where + '）', schemaNames.length ? schemaNames.length + ' 个模型都被文档内部的 $ref 引用过。' : '这份文档没在 ' + where + ' 里定义模型，端点用的是内联 schema。', '下一步：无。']);
    var undeclared = Object.keys(usedTags).filter(function (n) { return !declaredTags[n] });
    var unusedTags = Object.keys(declaredTags).filter(function (n) { return !usedTags[n] });
    if (undeclared.length || unusedTags.length) {
      qc.push([1, 'tags 声明与实际使用是否一致',
        (undeclared.length ? '操作里用了但顶层 tags 没声明：' + undeclared.slice(0, 8).join('、') + '；' : '')
        + (unusedTags.length ? '顶层声明了但没有任何操作用它：' + unusedTags.slice(0, 8).join('、') + '。' : ''),
        '下一步：把用到的分组补进顶层 tags（带上 description，文档站会显示），并删掉没人用的声明。']);
    } else if (!Object.keys(declaredTags).length && !Object.keys(usedTags).length) {
      qc.push([0, 'tags 声明与实际使用是否一致', '文档没用 tags（既没声明也没引用），不存在不一致。', '下一步：接口一多建议按资源分组，顶层 tags 里给每组写 description。']);
    } else {
      qc.push([0, 'tags 声明与实际使用是否一致', '顶层声明的 ' + Object.keys(declaredTags).length + ' 个分组与操作里用到的完全一致。', '下一步：无。']);
    }

    var srvMissing = [], srvPlain = [];
    if (is2) {
      if (doc.host === undefined || doc.host === '') srvMissing.push('2.0 的 host 没写：只有路径拼不出完整地址，代码生成器与文档站都会缺基址');
      var schemes = Array.isArray(doc.schemes) ? doc.schemes : [];
      if (schemes.length && schemes.indexOf('https') < 0) srvPlain.push('schemes 里没有 https（当前：' + schemes.join('、') + '）');
    } else {
      var srv = Array.isArray(doc.servers) ? doc.servers : [];
      if (!srv.length) srvMissing.push('servers 缺失或为空数组：没写服务地址（3.x 用 servers: [{ url: "https://api.example.com/v1" }]）');
      for (i = 0; i < srv.length; i++) {
        var u = (srv[i] && isObj(srv[i])) ? String(srv[i].url == null ? '' : srv[i].url) : String(srv[i]);
        if (!u) srvMissing.push('servers 第 ' + (i + 1) + ' 项没有 url 字段');
        else if (/^http:\/\//i.test(u)) srvPlain.push('servers 第 ' + (i + 1) + ' 项是明文 http（' + cut(u, 80) + '）');
      }
    }
    qc.push(srvPlain.length
      ? [2, '服务地址（' + (is2 ? 'host／schemes' : 'servers') + '）', srvPlain.concat(srvMissing).slice(0, 6).join('；') + '。',
        '下一步：对外发布一律用 https 地址；本地调试的 http 请在发布前换掉，或单独留一份只用于联调的文档。']
      : srvMissing.length
        ? [1, '服务地址（' + (is2 ? 'host／schemes' : 'servers') + '）', srvMissing.join('；') + '。',
          '下一步：补上 servers（或 2.0 的 host + schemes）；只写相对路径时请确认调用方知道基址从哪来。']
        : [0, '服务地址（' + (is2 ? 'host／schemes' : 'servers') + '）',
          is2 ? 'host 已写，schemes 覆盖 https 或没声明明文。' : 'servers 里 ' + (Array.isArray(doc.servers) ? doc.servers.length : 0) + ' 个地址都是 https 或相对路径。', '下一步：无。']);

    var pmFail = [], pmWarn = [];
    for (i = 0; i < rows.length; i++) {
      var r = rows[i];
      if (r.miss.length) pmFail.push(r.method + ' ' + r.path + ' 路径要 ' + r.miss.map(function (n) { return '{' + n + '}' }).join('、') + '，但没有任何参数声明');
      if (r.orphan.length) pmFail.push(r.method + ' ' + r.path + ' 声明了 in: path 的 ' + r.orphan.join('、') + '，但路径串里没有对应的 {占位符}');
      if (r.opt.length) pmWarn.push(r.method + ' ' + r.path + ' 的路径参数 ' + r.opt.join('、') + ' 没写 required: true');
    }
    qc.push(pmFail.length
      ? [2, '路径 {占位符} 与参数声明是否对得上', pmFail.slice(0, 8).join('；') + (pmFail.length > 8 ? '；…共 ' + pmFail.length + ' 处' : '') + '。',
        '下一步：在 paths["/x/{id}"] 这一层的 parameters，或该操作的 parameters 里补 { name: id, in: path, required: true, schema: { type: string } }。'
        + '这条必须本站自己查：实测库对 3.x 完全不检查路径参数（只有 2.0 才查），漏写照样判通过。']
      : [0, '路径 {占位符} 与参数声明是否对得上', rows.length + ' 个操作的占位符与 in: path 参数一一对上。',
        pmWarn.length ? '下一步：见下一项（有路径参数没写 required: true）。' : '下一步：无。']);
    qc.push(pmWarn.length
      ? [1, '路径参数是否标了 required: true', pmWarn.slice(0, 6).join('；') + (pmWarn.length > 6 ? '；…共 ' + pmWarn.length + ' 处' : '') + '。',
        '下一步：给 in: path 的参数加 required: true——路径参数不可能是可选的，规范强制要求。']
      : [0, '路径参数是否标了 required: true', '没有发现可选的路径参数。', '下一步：无。']);
    qc.push(bodyOnRead.length
      ? [1, 'GET／DELETE 这类安全方法却带请求体', bodyOnRead.slice(0, 8).join('、') + (bodyOnRead.length > 8 ? '…共 ' + bodyOnRead.length + ' 个' : '') + '。',
        '下一步：规范没禁止但明确不建议（带 body 的 GET/DELETE 经过代理、缓存与浏览器 fetch 时容易被丢掉）。筛选条件改走 query 参数，或者把这类接口改成 POST。']
      : [0, '安全方法有没有带请求体', 'GET／DELETE／HEAD／OPTIONS 都没挂 requestBody（2.0 里也没有 in:body 参数）。', '下一步：无。']);
    if (brokenParams.length) {
      qc.push([2, '参数的内部引用是否能取到值', '这些 $ref 在文档里找不到：' + brokenParams.slice(0, 8).join('、') + (brokenParams.length > 8 ? '…共 ' + brokenParams.length + ' 处' : '') + '；参数计数只按能取到的算。',
        '下一步：把引用改成文档里真实存在的位置（3.x 用 #/components/parameters/X，2.0 用 #/parameters/X），或者把参数直接内联写全。'])
    } else {
      qc.push([0, '参数的内部引用是否能取到值', '所有 in-path/in-query 的 $ref 参数都按 #/ 路径在本机取到了值（本站不解外部引用）。', '下一步：无。']);
    }
    if (ver.onlyWebhooks) qc.push([1, '只有 webhooks、没有 paths', '这份文档只描述回调；本站的端点清单只看 paths，所以这次是 0 条。', '下一步：把对外提供的接口也写进 paths，本站才出清单。']);
    if (shape.length) qc.push([1, 'paths 结构上的杂项', shape.slice(0, 10).join('；') + (shape.length > 10 ? '；…共 ' + shape.length + ' 处' : '') + '。',
      '下一步：路径以 / 开头；每个路径的值是方法表、方法名小写；自定的扩展键放 x- 开头的位置。']);

    return { rows: rows, qc: qc, where: where, schemaTotal: schemaNames.length, pathTotal: names.length };
  }
  function placeholders(p) {
    var out = [], m, re = /\{([^{}]+)\}/g;
    while ((m = re.exec(String(p)))) out.push(m[1]);
    return out;
  }
  function countBodyParams(list) {
    var n = 0;
    for (var i = 0; i < list.length; i++) if (list[i] && list[i].in === 'body') n++;
    return n;
  }
  function resolveList(doc, arr, broken) {
    var out = [];
    for (var i = 0; i < arr.length; i++) {
      var x = arr[i];
      if (isObj(x) && typeof x.$ref === 'string') {
        var r = byPtr(doc, x.$ref);
        if (r.ok && isObj(r.value)) out.push(r.value);
        else broken.push(x.$ref + '（' + r.why + '）');
      } else if (isObj(x)) out.push(x);
      else broken.push('(第 ' + (i + 1) + ' 项是' + typeZh(x) + '，规范要求参数对象)');
    }
    return out;
  }

  // ---------- 报告 ----------
  function levelTag(lv) { return lv === 2 ? '[失败]' : lv === 1 ? '[警告]' : '[通过]' }
  function buildHead(doc, ver, src, errs, an) {
    var failQc = 0, warnQc = 0, i;
    for (i = 0; i < an.qc.length; i++) { if (an.qc[i][0] === 2) failQc++; else if (an.qc[i][0] === 1) warnQc++ }
    var pass = (errs.length === 0 && failQc === 0);
    return {
      pass: pass,
      verdict: pass ? '通过：schema 错误 0 条，本地质检 0 项失败（警告 ' + warnQc + ' 项）'
        : '未通过：schema 错误 ' + errs.length + ' 条，本地质检 ' + failQc + ' 项失败、' + warnQc + ' 项警告',
      ver: ver, src: src, rows: an.rows, qc: an.qc, errs: errs,
      where: an.where, schemaTotal: an.schemaTotal, pathTotal: an.pathTotal
    };
  }
  function renderTxt(h, allEp, allErr, wide) {
    var L = [], i, e, q, r;
    L.push('OpenAPI / Swagger 全量校验报告　' + nowStr());
    L.push('隐私：' + PRIVACY);
    L.push('输入：' + h.src);
    L.push('引擎：' + LIB);
    L.push('');
    L.push('一、版本判定与校验口径');
    L.push('  判定：' + h.ver.title + '（版本号 ' + h.ver.raw + '）');
    L.push('  口径：' + h.ver.note);
    L.push('  引用：本站在调库之前先扫了一遍全文的 $ref／$recursiveRef／$dynamicRef，'
      + '这次没发现指向远程或其他文件的引用（否则你看到的会是拒绝提示，而不是本报告）。');
    L.push('');
    L.push('二、结论');
    L.push('  ' + (h.pass ? '✓ ' : '✗ ') + h.verdict);
    L.push('  规模：paths ' + h.pathTotal + ' 条 → 端点清单 ' + h.rows.length + ' 个操作；模型定义 ' + h.schemaTotal + ' 个（' + h.where + '）。');
    L.push('  下一步：' + (h.errs.length
      ? '先按第三节逐条改 schema 错误，再看第四节的失败与警告；改完直接重新点校验。'
      : (h.pass ? '结构层面没问题；接口能否调通、示例值是否满足你自己定的约束，还得你实测或在 CI 里跑官方 validator。'
        : '按第四节的失败项与警告项逐条处理（schema 没报错不等于文档没问题）。')));
    L.push('');
    L.push('三、校验错误（' + (h.errs.length ? '共 ' + h.errs.length + ' 条，' : '0 条，')
      + ((allErr || h.errs.length <= MAX_ERR) ? '全部列出' : '下面显示前 ' + MAX_ERR + ' 条，勾「错误全部列出」看完整') + '）');
    if (!h.errs.length) L.push('  ✓ 没有 schema 层面的错误：字段名、必填项、类型、枚举、响应码格式与内部引用都存在。');
    for (i = 0; i < h.errs.length; i++) {
      if (!allErr && i >= MAX_ERR) { L.push('  …还有 ' + (h.errs.length - MAX_ERR) + ' 条没显示（勾「错误全部列出」，或下载 .md 报告看全文——下载内容始终是全文）。'); break }
      e = h.errs[i];
      L.push('  ' + (i + 1) + '）位置：' + humanPtr(e.ptr));
      L.push('      中文：' + e.zh + (e.kw ? '（关键字 ' + e.kw + '）' : ''));
      if (e.en) L.push('      原文：' + e.en);
      L.push('      ' + e.next);
    }
    if (wide) {
      L.push('');
      L.push('四、本地质检（不依赖 schema 的常见问题；每条都给 通过／警告／失败）');
      for (i = 0; i < h.qc.length; i++) {
        q = h.qc[i];
        L.push('  ' + levelTag(q[0]) + ' ' + q[1]);
        L.push('      说明：' + (q[2] || '（无附加细节）'));
        L.push('      ' + q[3]);
      }
    }
    L.push('');
    L.push('五、端点清单（共 ' + h.rows.length + ' 个操作'
      + (allEp || h.rows.length <= MAX_EP ? '' : '，按 path 排序只列前 ' + MAX_EP + ' 条，勾「端点全部列出」看完整') + '）');
    L.push('  ' + pad('方法', 8) + pad('路径', 38) + pad('operationId', 22) + pad('参数', 8) + pad('响应码', 18) + pad('鉴权', 12) + '摘要');
    L.push('  ' + new Array(122).join('-'));
    if (!h.rows.length) L.push('  （paths 下没有可列出的操作）');
    for (i = 0; i < h.rows.length; i++) {
      if (!allEp && i >= MAX_EP) { L.push('  …还有 ' + (h.rows.length - MAX_EP) + ' 个操作没显示；点「下载端点 .json」能拿到全部 ' + h.rows.length + ' 条。'); break }
      r = h.rows[i];
      L.push('  ' + pad(r.method, 8) + pad(cut(r.path, 36), 38) + pad(cut(r.id || '—', 20), 22)
        + pad(r.params + (r.pathLevel ? '(路' + r.pathLevel + ')' : ''), 8)
        + pad(r.codes === null ? '缺 responses' : (r.codes.length ? cut(r.codes.join(','), 16) : '空'), 18)
        + pad(r.sec, 12) + cut(r.summary, 40) + (r.dep ? ' [deprecated]' : '') + (r.body ? '  · 带请求体' : '')
        + (r.miss.length ? '  · 缺路径参数 ' + r.miss.join(',') : '') + (r.orphan.length ? '  · 多余参数 ' + r.orphan.join(',') : ''));
    }
    if (wide) {
      L.push('');
      L.push('六、能力边界（如实说）');
      L.push('  · 校的是文档结构（3.0／3.1／2.0 元模式 + 库的 2.0 私有规则 + 本站第四节补充质检），不是接口行为：不发请求、不测响应、不验证示例值。');
      L.push('  · 3.1 的口径弱于 3.0：库为绕开 ajv 的 $dynamicRef bug 做了手工变通，你 schema 里的 JSON Schema 2020-12 关键字本站不校；'
        + '非 3.0.x／3.1.x 的 openapi 版本号会被当成 3.0 校（第一节已标注）。');
      L.push('  · 外部引用一律不解析：远程地址、其他文件、文档内锚点（$anchor）都会让整份文档被拒绝；参数计数里的 $ref 参数是本站在本机按 #/ 路径取的值。');
      L.push('  · 循环引用（A→B→A）本站不解引用，端点清单看到的是引用名而不是展开后的结构。');
      L.push('  · 要把这些结论当验收依据，请在 CI 里跑官方 validator 或 swagger-cli validate；本报告用来定位问题够用，不能替代规范一致性测试。');
    } else {
      L.push('');
      L.push('（已省略第四节的本地质检与第六节的能力边界：勾上「附本地质检与能力边界」再点一次校验就能看到。）');
    }
    return L.join('\n');
  }
  function renderMd(h) {
    var L = ['# OpenAPI / Swagger 全量校验报告', '',
      '- 判定版本：' + h.ver.title + '（版本号 ' + h.ver.raw + '）',
      '- 输入：' + h.src,
      '- 引擎：' + LIB,
      '- 结论：' + h.verdict,
      '- 规模：paths ' + h.pathTotal + ' 条，端点 ' + h.rows.length + ' 个操作，模型定义 ' + h.schemaTotal + ' 个（' + h.where + '）',
      '- 隐私：' + PRIVACY, '',
      '## 一、版本与校验口径', '', h.ver.note, '',
      '本站在调库之前先扫了一遍全文的引用：任何不是 `#/` 开头的 `$ref`／`$recursiveRef`／`$dynamicRef` 都会让整份文档被拒绝（前端零外联是硬约束）。', '',
      '## 二、校验错误', ''];
    if (!h.errs.length) L.push('没有 schema 层面的错误（0 条）。', '');
    else {
      L.push('共 ' + h.errs.length + ' 条（以下为全文）。', '');
      L.push('| # | 位置（JSON Pointer） | 中文说明 | 原文（保留关键词便于查文档） | 下一步 |', '|---|---|---|---|---|');
      for (var i = 0; i < h.errs.length; i++) {
        var e = h.errs[i];
        L.push('| ' + (i + 1) + ' | `' + (e.ptr || '（根节点）') + '` | ' + mdEsc(e.zh) + (e.kw ? '（关键字 ' + e.kw + '）' : '') + ' | ' + mdEsc(e.en) + ' | ' + mdEsc(e.next) + ' |');
      }
      L.push('');
    }
    L.push('## 三、本地质检（不依赖 schema）', '');
    for (var q = 0; q < h.qc.length; q++) {
      L.push('- **' + levelTag(h.qc[q][0]) + ' ' + h.qc[q][1] + '**');
      L.push('  - 说明：' + (h.qc[q][2] || '（无附加细节）'));
      L.push('  - ' + h.qc[q][3]);
    }
    L.push('', '## 四、端点清单（共 ' + h.rows.length + ' 个操作，按 path 排序；本表是全文）', '',
      '| 方法 | 路径 | operationId | 摘要 | 参数数 | 响应码 | 鉴权 |', '|---|---|---|---|---|---|---|');
    for (var r = 0; r < h.rows.length; r++) {
      var x = h.rows[r];
      L.push('| ' + x.method + ' | `' + x.path + '` | ' + (x.id || '—') + ' | ' + mdEsc(x.summary) + ' | ' + x.params
        + ' | ' + (x.codes === null ? '缺 responses' : x.codes.join(' ')) + ' | ' + x.sec + ' |');
    }
    L.push('', '## 五、能力边界（如实说）', '',
      '- 校的是文档结构，不是接口行为：不发请求、不测响应、不验证示例值。',
      '- 3.1 口径弱于 3.0：库为绕开 ajv 的 `$dynamicRef` bug 做了手工变通，schema 字段里的 JSON Schema 2020-12 关键字本站不校。',
      '- 非 3.0.x／3.1.x 的 openapi 版本号会被按 3.0 元模式校（第一节已标注）。',
      '- 外部引用与循环引用一律不解析；参数计数是本站在本机按 `#/` 路径取的值。',
      '- 要把结论当验收依据，请在 CI 里跑官方 validator 或 swagger-cli validate。', '');
    return L.join('\n');
  }
  function endpointsJson(h) {
    var eps = [], qc = [], er = [], i;
    for (i = 0; i < h.rows.length; i++) {
      var r = h.rows[i];
      eps.push({
        method: r.method, path: r.path, operationId: r.id, summary: r.summary, tags: r.tags,
        parameters: r.params, pathLevelParameters: r.pathLevel, responseCodes: r.codes,
        security: r.sec, hasRequestBody: r.body > 0, deprecated: r.dep,
        missingPathParams: r.miss, orphanPathParams: r.orphan, pathParamsNotRequired: r.opt
      });
    }
    for (i = 0; i < h.qc.length; i++) qc.push({ level: h.qc[i][0] === 2 ? 'fail' : (h.qc[i][0] === 1 ? 'warn' : 'pass'), title: h.qc[i][1], detail: h.qc[i][2], next: h.qc[i][3] });
    for (i = 0; i < h.errs.length; i++) er.push({ instancePath: h.errs[i].ptr, keyword: h.errs[i].kw, zh: h.errs[i].zh, original: h.errs[i].en });
    return JSON.stringify({
      generatedAt: nowStr(), source: h.src, engine: LIB, privacy: PRIVACY,
      detectedVersion: h.ver.raw, versionLine: h.ver.line, versionNote: h.ver.note,
      passed: h.pass, verdict: h.verdict, schemaErrors: er, localChecks: qc, endpoints: eps
    }, null, 2);
  }

  // ---------- 兜底：任何漏网的 fs／网络报错翻成中文 ----------
  var LEAK = /readfilesync|enoent|eisdir|not implemented|no such file|abortcontroller|xmlhttprequest|failed to fetch|networkerror|err_internet|error downloading|not allowed to read|getaddrinfo|ENOTFOUND|ERR_NETWORK/i;
  function sanitize(e) {
    if (isZh(e)) return String(e.message);
    var base = H.errText(e);
    if (LEAK.test(String(base))) {
      return '校验库在你本机被拦住了：它想去读文件或走网络，而本站把这两条路都关着（文件通道只给了你刚选的那一个，网络通道一律没有）。\n'
        + '下一步：检查文档里是否还有指向其他文件或远程地址的引用（$ref／$recursiveRef／$dynamicRef），把要用的内容合并进这一份、写成 #/components/schemas/X 再校验。\n'
        + '细节：' + cut(plain(String(base)), 400);
    }
    if (!firstLine(base)) {
      return '校验没跑完，但本站没拿到可读的错误信息。\n'
        + '下一步：先点「填入示例」确认工具本身能出报告，再把你这份文档减半提交来定位问题；反复出现请带上文档前 20 行来反馈。\n'
        + '细节：错误类型是 ' + typeName(e) + '。';
    }
    return '校验在这一步停了。\n下一步：对照下面的细节改，或先点「填入示例」比对格式；细节里的原文可以拿去搜。\n细节：' + String(base);
  }

  var SAMPLE = [
    'openapi: 3.0.3',
    'info:',
    '  title: NexTools 门户 API（示例文档）',
    '  version: "2.1.0"',
    '  description: 演示用：结构合法，故意留了一个没人引用的模型，好让本地质检出警告',
    'servers:',
    '  - url: https://api.nextools.example.com/v1',
    'tags:',
    '  - name: tools',
    '    description: 工具目录与详情',
    '  - name: admin',
    '    description: 管理动作',
    'security:',
    '  - ApiKeyAuth: []',
    'paths:',
    '  /tools:',
    '    get:',
    '      operationId: listTools',
    '      summary: 列出全部工具',
    '      tags: [tools]',
    '      parameters:',
    '        - name: category',
    '          in: query',
    '          schema:',
    '            type: string',
    '        - name: page',
    '          in: query',
    '          schema:',
    '            type: integer',
    '      responses:',
    '        "200":',
    '          description: 工具列表',
    '          content:',
    '            application/json:',
    '              schema:',
    '                $ref: "#/components/schemas/ToolList"',
    '        "4XX":',
    '          description: 客户端错误',
    '  /tools/{id}:',
    '    parameters:',
    '      - name: id',
    '        in: path',
    '        required: true',
    '        schema:',
    '          type: string',
    '    get:',
    '      operationId: getTool',
    '      summary: 取单个工具',
    '      tags: [tools]',
    '      responses:',
    '        "200":',
    '          description: 单个工具',
    '          content:',
    '            application/json:',
    '              schema:',
    '                $ref: "#/components/schemas/Tool"',
    '        "404":',
    '          description: 不存在',
    '    delete:',
    '      operationId: deleteTool',
    '      summary: 删除工具',
    '      tags: [admin]',
    '      responses:',
    '        "204":',
    '          description: 已删除',
    'components:',
    '  securitySchemes:',
    '    ApiKeyAuth:',
    '      type: apiKey',
    '      in: header',
    '      name: X-API-Key',
    '  schemas:',
    '    Tool:',
    '      type: object',
    '      required: [id, name]',
    '      properties:',
    '        id:',
    '          type: string',
    '        name:',
    '          type: string',
    '        status:',
    '          type: string',
    '          enum: [active, archived]',
    '    ToolList:',
    '      type: object',
    '      properties:',
    '        items:',
    '          type: array',
    '          items:',
    '            $ref: "#/components/schemas/Tool"',
    '        total:',
    '          type: integer',
    '    UnusedMetric:',
    '      type: object',
    '      properties:',
    '        calls:',
    '          type: integer'
  ].join('\n');

  H.def('OpenAPI 全量校验', '开发工具', 'swagger-parser 全量校 OpenAPI 3.0/3.1 与 Swagger 2.0，出错位置＋端点清单', '⛁✓', {
    title: 'OpenAPI / Swagger 全量校验（swagger-parser · 本机运行，零外联）',
    sample: SAMPLE,
    mount: function (el) {
      var lastTxt = '', lastMd = '', lastJson = '';
      el.innerHTML = '<input type="file" accept=".yaml,.yml,.json,.txt,application/yaml,application/json,text/yaml,text/plain" class="tool-file" aria-label="本地 OpenAPI／Swagger 文件">'
        + '<textarea class="tool-in" rows="14" placeholder="粘贴 OpenAPI 3.0／3.1（顶层 openapi 字段）或 Swagger 2.0（顶层 swagger: 2.0）的 YAML / JSON；本地文件请用上面的选择器挑，或粘贴到这里——本站不会去任何 URL 取文档" aria-label="OpenAPI 文档输入"></textarea>'
        + '<div class="tool-bar"><label class="tool-lbl"><input id="acEpAll" type="checkbox" class="tool-cb" style="width:18px;height:18px;accent-color:#168cff"> 端点全部列出（默认前 ' + MAX_EP + ' 条）</label>'
        + '<label class="tool-lbl"><input id="acErrAll" type="checkbox" class="tool-cb" style="width:18px;height:18px;accent-color:#168cff"> 错误全部列出（默认前 ' + MAX_ERR + ' 条）</label>'
        + '<label class="tool-lbl"><input id="acWide" type="checkbox" class="tool-cb" checked style="width:18px;height:18px;accent-color:#168cff"> 附本地质检与能力边界</label></div>'
        + '<div class="tool-bar"><button class="primary tool-run">全量校验</button>'
        + '<button class="tool-copy">复制报告</button><button class="tool-dl">下载报告 .md</button>'
        + '<button class="ac-json">下载端点 .json</button></div>'
        + '<pre class="tool-out"></pre>';

      H.set(el, '把 OpenAPI 3.x 或 Swagger 2.0 文档粘进来（或用上面的选择器挑一个本地 .yaml/.yml/.json），然后点「全量校验」；懒得动手就点「填入示例」。\n'
        + '报告会出四块：① 版本判定与校验口径（3.1 与 2.0 的口径差异如实写）② schema 错误清单（JSON Pointer + 中文说明 + 保留原文关键词）'
        + '③ 本站补充质检（operationId 重名、闲置模型、tags 不一致、servers 明文、路径 {占位符} 对不上、GET 带请求体等，每条给 通过／警告／失败）'
        + '④ 端点清单（method／path／operationId／摘要／参数数／响应码／是否带 security）。\n'
        + '与门户里另一个「OpenAPI 摘要」的分工：那个只数条目、不校验 schema；这个真跑 swagger-parser 的元模式校验。\n'
        + '零外联：' + PRIVACY + '\n'
        + '所以文档里任何指向远程地址、其他文件、或 #锚点 的 $ref 都会让整份文档被直接拒绝——把要引用的 schema 粘进同一份文件、改成 #/components/schemas/X 再来。');

      function write(text) {
        if (detached(el)) return;
        lastTxt = text;
        H.set(el, text);
      }

      function go() {
        var f = fileOf(el), pasted = txt(el);
        var src = f ? ('本地文件 ' + (f.name || '(未命名)') + '（' + fmtSize(f.size || 0) + '，用 FileReader 在本机读取）')
          : ('文本框粘贴（' + fmtSize(H.bytes(pasted).length) + '）');
        var reading;
        if (f) reading = readFileText(f);
        else if (plain(pasted)) reading = Promise.resolve(pasted);
        else throw zhErr(EMPTY_MSG);
        H.set(el, '⏳ 正在本机解析并校验：读入 → 解析 YAML/JSON → 扫引用 → swagger-parser 校验 → 本站质检');
        return reading.then(function (raw) {
          if (!plain(raw)) throw zhErr('内容是空的：' + src + ' 里除了空白什么都没有。\n下一步：换一个文件，或直接在文本框里粘贴文档。\n细节：空文档没法判版本，也没法出端点清单。');
          return needLib('vendor/yaml.js', 'YAML', '这是站内文件（web/public/vendor/yaml.js），刷新页面再试一次；持续失败请让站长确认部署里带上了 vendor 目录。').then(function (YAML) {
            var doc = parseText(raw, YAML);
            var hits = scanExternal(doc);
            if (hits.length) throw zhErr(extBlock(hits));
            var ver = versionOf(doc);
            var clone;
            try { clone = JSON.parse(JSON.stringify(doc)) } catch (ce) {
              throw zhErr('这份文档里有循环或非常规结构（YAML 锚点互相引用等），本站复制一份交给校验库时失败了。\n'
                + '下一步：把循环的那几处引用展开成显式写法再来（本站不做解引用，也不做循环检测）。\n'
                + '细节：' + firstLine(H.errText(ce)));
            }
            return needLib('vendor/nex-swagger.js', 'NexSwaggerParser', '这是站内文件（web/public/vendor/nex-swagger.js，swagger-parser 10.1.1 的本地打包），刷新页面再试；持续失败请让站长核对 vendor/LICENSES.md 里的打包记录。')
              .then(function (P) {
                if (!P || typeof P.validate !== 'function') {
                  throw zhErr('校验库加载起来了但找不到 validate 方法（预期全局 NexSwaggerParser.validate）。\n'
                    + '下一步：请让站长按 vendor/LICENSES.md 里的 esbuild 命令重新打包 @apidevtools/swagger-parser@10.1.1。\n'
                    + '细节：拿到的全局对象上的方法是 [' + Object.keys(P || {}).join('、') + ']。');
                }
                return P.validate(clone, PARSE_OPTS).then(
                  function () { return { errs: [], ver: ver, doc: doc, src: src } },
                  function (e) { return { errs: renderErrors(libErrors(e)), ver: ver, doc: doc, src: src } }
                );
              });
          });
        }).then(function (r) {
          var an = collect(r.doc, r.ver);
          var h = buildHead(r.doc, r.ver, r.src, r.errs, an);
          lastMd = renderMd(h);
          lastJson = endpointsJson(h);
          write(renderTxt(h, chk(el, 'acEpAll'), chk(el, 'acErrAll'), chk(el, 'acWide')));
          return null;
        }, function (e) {
          throw zhErr(sanitize(e));
        });
      }

      H.bind(el, go);
      H.bindCopy(el, function () { return lastTxt });
      H.download(el, 'OpenAPI校验报告.md', function () {
        if (!lastMd) throw new Error('还没有可下载的报告。\n下一步：先点一次「全量校验」（或点「填入示例」再点校验）。\n细节：下载是同步动作，只把已经生成的报告写成 .md，不会为下载重新读文件或联网。');
        return lastMd;
      });

      // 第二个下载按钮：H.download 只认第一个 .tool-dl，这里按同一套做法自己绑（make 依然同步）
      var jb = el.querySelector('.ac-json');
      if (jb) jb.onclick = function () {
        try {
          if (!lastJson) throw new Error('还没有可下载的端点清单。\n下一步：先点一次「全量校验」，出报告之后再下载。\n细节：下载内容就是刚才那次校验的端点全量，不会重新解析。');
          var blob = new Blob([lastJson], { type: 'application/json;charset=utf-8' });
          var u = URL.createObjectURL(blob);
          var a = document.createElement('a');
          a.href = u; a.download = 'OpenAPI端点清单.json'; a.click();
          setTimeout(function () { URL.revokeObjectURL(u) }, 3000);
        } catch (e) { write('✗ ' + sanitize(e)) }
      };
    }
  });
})();
