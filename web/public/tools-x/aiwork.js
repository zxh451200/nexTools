/* NexTools 门户 · 分组「文档问答与总结 + AI 全能改写工作流」（TOOLS.md ⑰）
 * 与 ai.js / ai2.js 的差异点：这里先在本机把 PDF/DOCX/TXT/MD 的正文抽出来，再带着正文去问模型；
 * 以及一次点击并行出「多风格多版本」。原始文件不出本机，只有抽出的文本走本站 /api/v1/portal/ai/chat。
 *
 * 后端契约（实测于 http://127.0.0.1:8097，本文件只调用、不改后端）：
 *   成功 200 {code:0,message:'ok',data:{content,model}}
 *   未配置密钥 400 {code:400,message:'AI 上游还没配置：请设置 NEXADMIN_PORTAL_AI_BASE_URL 与 NEXADMIN_PORTAL_AI_KEY 后重启服务'}
 *   prompt 为空或超过 8000 字符 400 {code:400,message:'请求参数不正确'}（不含任何细节，所以超长必须在本机先拦住）
 *   限流 429 + Retry-After，message '请求过于频繁，请稍后再试'；限流按来源 IP 每分钟 20 次，与「AI 生成图片」共用额度
 *
 * 第三方库调用形态照抄已跑通的 tools-x/docs.js（PDF 转纯文本）与 tools-x/doc7.js（Word 转 HTML），不是凭记忆写的：
 *   pdf.js 3.24.1：先 pdfjsLib.GlobalWorkerOptions.workerSrc='vendor/pdf.worker.min.js'；
 *     getDocument({data:new Uint8Array(buf),isEvalSupported:false}).promise（注意返回的是对象，文本抽取要拿它的 .promise）
 *     → doc.numPages → doc.getPage(i)（i 从 1 开始）→ page.getTextContent({normalizeWhitespace:true,disableFontFace:true})
 *     → tc.items[]，每项有 str 与 transform，行分组用 transform[5]=y、[4]=x，同行直接拼接（str 已含词间空格）→ 用完 p.cleanup()
 *   mammoth：只有 extractRawText / convertToHtml / convertToMarkdown（vendor 里没有 convertHtml 这个名字），
 *     入参 {arrayBuffer:buf}，返回 Promise<{value,messages}>；老 .doc 是 OLE 头（D0CF11E0），要先 sniff 再报得中肯。
 *
 * 全程不新增全局定时器；每次写结果前检查容器是否已脱离文档（detached），离开工具后迟到的响应不会再往页面里写东西。 */
(function () {
  var H = window.__nexH;
  if (!H) return;

  var API = '/api/v1/portal/ai/chat', LIMIT = 8000, SAFE = 150, KB = 1024;

  function grp(n) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',') }
  function fmtSize(n) {
    if (!(n >= 0)) return '未知';
    if (n < KB) return n + ' B';
    if (n < KB * KB) return (n / KB).toFixed(1) + ' KB';
    return (n / KB / KB).toFixed(2) + ' MB';
  }
  function detached(el) { return !document.body || !document.body.contains(el) }
  function countOf(re, s) { var m = String(s).match(re); return m ? m.length : 0 }
  function esc(s) { return H.escHtml(s == null ? '' : String(s)) }

  /* ===================== 与后端 AI 代理通信（本文件唯一出口，不引任何外部域名） ===================== */
  // 后端没配密钥时返回的是中文提示，这里原样保留那句话再补「下一步」，绝不吞掉、也不翻译成别的口径
  var NOT_CFG = /ai_not_configured|上游还没配置|NEXADMIN_PORTAL_AI_KEY/i;

  function chat(prompt, system, temp) {
    var p = String(prompt == null ? '' : prompt);
    if (!p.trim()) {
      return Promise.reject(new Error('发给模型的提示词是空的。下一步：先选择文件抽取正文（或在输入框里写清要问什么），再点一次运行。细节：本站不会把空 prompt 发给后端，因为后端只会回「请求参数不正确」，看不出问题在哪。'));
    }
    // 长度用 JS 的 .length（UTF-16 码元）算，恒 >= 后端按 rune 计的校验值，所以过了这道闸就一定不会被 400 拒
    if (p.length > LIMIT) {
      return Promise.reject(new Error('提示词 ' + grp(p.length) + ' 字符，超过后端上限 ' + LIMIT + ' 字符，已在本机拦下、没有发出请求。下一步：把「最多带入段数」调小，或改用「超长时先分段摘要再汇总」，或把文档拆成几份分别提问。细节：后端对超长 prompt 只回一句「请求参数不正确」，不告诉你超了多少。'));
    }
    var body = { prompt: p };
    if (system) body.system = String(system);
    if (temp != null) body.temperature = Number(temp) || 0;
    return fetch(API, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body)
    }).catch(function (e) {
      // fetch 自身 reject 只有两种可能：后端没起 / 断网，跟用户写的内容无关，分开报
      throw new Error('请求没发出去：后端服务未启动或网络不通。下一步：确认本站服务在跑（go run ./cmd/server）后重试。细节：' + H.errText(e));
    }).then(function (resp) {
      return resp.text().then(function (txt) {
        var j = null;
        try { j = JSON.parse(txt) } catch (e) { }
        var msg = '';
        if (j && (j.message || j.reason)) msg = String(j.message || j.reason);
        else {
          var excerpt = String(txt || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120);
          msg = excerpt ? '响应不是 JSON（多半是被静态服务拦下或后端没起）；原文片段：' + excerpt : 'HTTP ' + resp.status + ' 空响应';
        }
        var ra = resp.headers && resp.headers.get ? resp.headers.get('Retry-After') : '';
        if (resp.status === 429 || /too_many|过于频繁/.test(msg)) {
          throw new Error('触发后端限流（按来源 IP 每分钟 20 次，与「AI 生成图片」共用额度）。' + (ra ? '请 ' + ra + ' 秒' : '请过 1 分钟') + '后再点运行。下一步：减少勾选的风格数量，或调大「最多带入段数」以外的并发需求前先看额度。后端原文：' + msg);
        }
        if (NOT_CFG.test(msg)) {
          throw new Error('站点还没接入模型。\n后端原话：' + msg + '\n下一步：请站长设置环境变量 NEXADMIN_PORTAL_AI_BASE_URL 与 NEXADMIN_PORTAL_AI_KEY（任一 OpenAI 兼容上游均可，DeepSeek／豆包／Qwen／Ollama／OpenAI 都行）后重启服务；本工具不需要你提供密钥，也不会把文件上传到第三方。');
        }
        if (resp.status === 400 && /请求参数不正确/.test(msg)) {
          throw new Error('后端拒绝了这个请求：' + msg + '。下一步：本文件已在发出前检查过 prompt 非空且不超 ' + LIMIT + ' 字符，仍报这条请看细节。细节：这条是 Gin 的 binding 校验兜底文案，不含字段名，无法据此定位。');
        }
        if (!resp.ok || (j && j.code !== 0)) {
          throw new Error('服务返回 HTTP ' + resp.status + '：' + msg + '。下一步：若是 500，多半是上游超时或返回体不合预期，请缩小提问范围后重试；持续失败请让站长看服务端日志。');
        }
        var c = j && j.data && j.data.content;
        if (c == null || String(c).trim() === '') {
          // JSON.stringify(undefined) 返回 undefined 而不是字符串，直接 .slice 会当机——先兜成 null
          var dump = JSON.stringify(j && j.data == null ? null : j.data);
          throw new Error('后端返回成功（code:0）但 data.content 是空的。下一步：换个提问方式或减少带入段数再试一次；连续如此请让站长检查上游是否只回了工具调用而没有正文。细节：响应里的 data = ' + String(dump).slice(0, 120));
        }
        return { content: String(c).trim(), model: (j.data && j.data.model) || '' };
      });
    });
  }

  /* ===================== 正文抽取（全部在本机） ===================== */
  var PDF_MIME = 'application/pdf';
  var DOCX_MIME = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
  var ACCEPT = '.pdf,.docx,.txt,.md,.markdown,' + PDF_MIME + ',' + DOCX_MIME + ',text/plain,text/markdown';

  function extOf(name) { var m = /\.([A-Za-z0-9]{1,8})$/.exec(String(name || '')); return m ? m[1].toLowerCase() : '' }

  // pdf.js 的 PasswordException / InvalidPDFException 只有英文，逐条落到「怎么办」
  function pdfErr(e) {
    var n = (e && e.name) || '';
    if (n === 'PasswordException') throw new Error('这个 PDF 设了打开口令，浏览器解不开。下一步：先在阅读器或解密工具里去掉口令再传。细节：pdf.js 原文 ' + ((e && e.message) || e));
    if (n === 'InvalidPDFException') throw new Error('文件不是有效 PDF，或已损坏（文件头／交叉引用表读不出来）。下一步：用「文件类型识别」确认魔数，或重新导出一份。细节：pdf.js 原文 ' + ((e && e.message) || e));
    throw new Error('PDF 解析失败：' + H.errText(e));
  }
  var DOCX_ERR = [
    ['end of central directory', '它不是 zip 容器，也就不是 .docx：老 .doc、下载残缺、加密副本都长这样。在 Word／WPS 里「另存为 → .docx」重新生成一份'],
    ['Could not find main document part', 'zip 里没有 word/document.xml：这不是 Word 文档（.xlsx／.pptx 改名也报这句），或包体已损坏'],
    ['Cannot read properties of null', 'mammoth 取某个部件时拿到空对象（外链图片、包内缺文件都会这样）：用 Word 另存一份 .docx'],
    ['There is no item named', 'zip 里缺整条部件：文件被裁剪过。用 Word 另存一份 .docx'],
    ['xmldom', 'document.xml 自身有 XML 语法毛病：多半是别的程序导出的 docx，回 Word 另存为 .docx']
  ];
  function docxErr(e) {
    var msg = (e && e.message) || String(e);
    for (var i = 0; i < DOCX_ERR.length; i++) {
      if (msg.indexOf(DOCX_ERR[i][0]) >= 0) return DOCX_ERR[i][1] + '（库原文：' + msg.slice(0, 140) + '）';
    }
    return H.errText(e);
  }

  // docx 本质是 zip，老 .doc 是 OLE 二进制；先看头再决定报什么，别让用户撞在库的英文异常上
  function sniff(buf) {
    var n = Math.min(4, buf.byteLength), v = new Uint8Array(buf.slice(0, n));
    if (n === 4 && v[0] === 0xD0 && v[1] === 0xCF && v[2] === 0x11 && v[3] === 0xE0) {
      throw new Error('文件头是 OLE 复合文档（D0 CF 11 E0）：这是 Word 97-2003 的 .doc，mammoth 读不了。下一步：在 Word／WPS 里「另存为 → .docx」再传一次。');
    }
    if (n >= 4 && v[0] === 0x25 && v[1] === 0x50 && v[2] === 0x44 && v[3] === 0x46) {
      throw new Error('文件头是 %PDF：这其实是 PDF，只是扩展名写成了 .docx。下一步：把后缀改回 .pdf 再传，本工具会自动走 pdf.js 那条路。');
    }
  }
  function headIsPdf(buf) {
    var v = new Uint8Array(buf.byteLength < 5 ? buf : buf.slice(0, 5));
    return v[0] === 0x25 && v[1] === 0x50 && v[2] === 0x44 && v[3] === 0x46; // %PDF-
  }

  // 照抄 docs.js 的 pageText：按 transform[5] 的 y 归行、行内按 x 排序，pdf.js 的 str 已含词间空格所以直接拼
  function pageText(tc) {
    var items = (tc && tc.items ? tc.items : []).filter(function (i) { return typeof i.str === 'string' && i.str.length });
    if (!items.length) return '';
    var rows = [];
    for (var i = 0; i < items.length; i++) {
      var t = items[i].transform || [1, 0, 0, 1, 0, 0];
      var y = Math.round(t[5] * 4) / 4, x = t[4], r = null;
      for (var k = 0; k < rows.length; k++) if (rows[k].y === y) { r = rows[k]; break }
      if (!r) { r = { y: y, parts: [] }; rows.push(r) }
      r.parts.push({ x: x, s: items[i].str });
    }
    rows.sort(function (a, b) { return b.y - a.y });
    return rows.map(function (r) {
      r.parts.sort(function (a, b) { return a.x - b.x });
      return r.parts.map(function (p) { return p.s }).join('');
    }).join('\n').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n');
  }

  var MAX_PDF_PAGES = 400;
  function fromPdf(buf) {
    return H.need('vendor/pdf.min.js', 'pdfjsLib').then(function (g) {
      var lib = g || window.pdfjsLib;
      if (!lib || typeof lib.getDocument !== 'function') throw new Error('pdf.js 没挂上来：vendor/pdf.min.js 里没有全局 pdfjsLib。下一步：确认该文件在 web/public/vendor/ 下还在。');
      // worker 必须指向本站自己的 pdf.worker.min.js，否则 pdf.js 会去 CDN 或报 worker 加载失败
      lib.GlobalWorkerOptions.workerSrc = 'vendor/pdf.worker.min.js';
      return lib.getDocument({ data: new Uint8Array(buf), isEvalSupported: false }).promise.catch(pdfErr);
    }).then(function (doc) {
      var total = doc.numPages || 0;
      var lim = Math.min(total, MAX_PDF_PAGES);
      var pages = [], chain = Promise.resolve(), blank = 0;
      function grab(i) {
        return doc.getPage(i).then(function (p) {
          return p.getTextContent({ normalizeWhitespace: true, disableFontFace: true }).then(function (tc) {
            var t = pageText(tc);
            if (!t.trim()) blank++; else pages.push('【第 ' + i + ' 页】\n' + t);
            try { p.cleanup() } catch (e) { }
          });
        });
      }
      for (var i = 1; i <= lim; i++) (function (n) { chain = chain.then(function () { return grab(n) }, function (e) { throw e }) })(i);
      return chain.then(function () {
        return {
          text: pages.join('\n\n'), engine: 'pdf.js ' + ((window.pdfjsLib && window.pdfjsLib.version) || '未知版本'),
          pages: total, read: lim, skipped: total - lim, blank: blank
        };
      });
    });
  }

  function fromDocx(buf) {
    return H.need('vendor/mammoth.browser.min.js', 'mammoth').then(function (g) {
      var mam = g || window.mammoth;
      if (!mam || typeof mam.extractRawText !== 'function') throw new Error('mammoth 没挂上来：vendor/mammoth.browser.min.js 里缺全局 mammoth 或没有 extractRawText。下一步：确认该文件在 web/public/vendor/ 下还在。');
      // extractRawText 只要纯文字，比 convertToHtml 少一层样式映射，正文问答用它最省；
      // 需要表格结构时同一份包里也有 convertToHtml({arrayBuffer:buf},opts) 可换
      return mam.extractRawText({ arrayBuffer: buf });
    }).then(function (r) {
      return { text: (r && r.value) || '', messages: (r && r.messages) || [], engine: 'mammoth extractRawText' };
    }, function (e) { throw new Error(docxErr(e)) });
  }

  function fromText(f) {
    var rd = (typeof f.text === 'function') ? f.text() : f.arrayBuffer().then(function (b) { return H.text(b) });
    return Promise.resolve(rd).then(function (t) {
      return { text: String(t == null ? '' : t), engine: '浏览器直接读文本' };
    });
  }

  // 扩展名和魔数对不上时以魔数为准：改名传上来是最常见的踩坑
  function extract(f) {
    if (!f) throw new Error('还没选择文件。下一步：点文件框选一个 .pdf／.docx／.txt／.md，再点运行。');
    if (!f.size) throw new Error('文件大小 0 字节：多半是没下载全或被别的程序占用。下一步：另存一份再传。');
    if (f.size > 60 * KB * KB) throw new Error('文件 ' + fmtSize(f.size) + ' 超过本机 60 MB 上限：解析会在浏览器里卡死。下一步：先用「PDF 页面整理」拆出需要的页，或把 Word 另存成纯文本。');
    var ext = extOf(f.name), type = String(f.type || '');
    return f.arrayBuffer().then(function (buf) {
      var pdfByHead = headIsPdf(buf);
      if (pdfByHead || (ext === 'pdf' || type === PDF_MIME)) return fromPdf(buf).then(function (r) { r.kind = 'PDF'; return r });
      if (ext === 'docx' || type === DOCX_MIME) { sniff(buf); return fromDocx(buf).then(function (r) { r.kind = 'DOCX'; return r }) }
      if (ext === 'txt' || ext === 'md' || ext === 'markdown' || /^text\//.test(type) || !ext) {
        return fromText(f).then(function (r) {
          r.kind = (ext === 'md' || ext === 'markdown') ? 'Markdown' : '纯文本';
          return r;
        });
      }
      // 扩展名不认识（xlsx、图片、无后缀的二进制）：先按 UTF-8 试读前 4 KB，可读比例够高才当文本收，
      // 否则真二进制解出来全是替换字符，喂给模型只会得到一份胡说八道的答案
      var headTxt = H.text(buf.slice(0, 4096));
      var readable = countOf(/[㐀-䶿一-鿿぀-ヿ가-힯 A-Za-z0-9.,;:(){}\[\]<>"'_\-\/\\=#*+]/g, headTxt);
      var ratio = readable / Math.max(1, headTxt.length);
      if (headTxt.trim() && ratio > 0.6) {
        return fromText(f).then(function (r) {
          r.kind = '按纯文本处理（扩展名 .' + (ext || '无') + ' 不在四种之内）';
          return r;
        });
      }
      throw new Error('「' + f.name + '」认不出是 PDF／DOCX／TXT／MD 中的哪一种：扩展名 .' + (ext || '无') + '，MIME ' + (type || '空')
        + '，文件头没有 %PDF，按 UTF-8 读前 4 KB 只有 ' + (ratio * 100).toFixed(0) + '% 是可读字符（阈值 60%），判断是二进制容器。'
        + '下一步：把要问的内容导成 .txt／.md／.docx／带文字层的 .pdf 再传；图片里的字请走 OCR。');
    });
  }

  /* ===================== 正文体检 ===================== */
  var HAN = /[㐀-䶿一-鿿぀-ヿ가-힯]/g;
  var HAN1 = /[㐀-䶿一-鿿぀-ヿ가-힯]/;
  function health(text) {
    var s = String(text), n = s.length;
    var rep = countOf(/\uFFFD/g, s);                 // 解码失败占位符：编码不对就会成批出现
    var ctrl = countOf(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, s);
    var priv = countOf(/[\uE000-\uF8FF]/g, s);       // 私有区字符：自定义编码字体的字形常落在这里
    var ws = countOf(/[\s　\u00A0]/g, s);
    var han = countOf(HAN, s);
    var lat = countOf(/[A-Za-z0-9]/g, s);
    var usable = han + lat;
    var lines = [
      '字符总数  : ' + grp(n) + '（含空白）',
      '可读字符  : ' + grp(usable) + ' 中日韩字 ' + grp(han) + ' + 西文字母数字 ' + grp(lat)
        + (n ? '，占比 ' + (usable / n * 100).toFixed(1) + '%' : ''),
      '空白占比  : ' + (n ? (ws / n * 100).toFixed(1) : '0') + '%（' + grp(ws) + ' 个）',
      '替换字符  : ' + rep + ' 个 U+FFFD' + (rep ? ' —— 编码不对，TXT/MD 请先另存为 UTF-8' : ''),
      '控制字符  : ' + ctrl + ' 个' + (ctrl ? ' —— 抽取里混进了不可见字符，已按空格清洗' : ''),
      '私有区字符: ' + priv + ' 个' + (priv > han * 0.3 && priv > 20 ? ' —— 大量私有区码位，多半是子集／自定义字体，字抽不出正确形状' : '')
    ];
    var bad = [];
    if (!n) bad.push('正文是空的');
    else if (usable / n < 0.35) bad.push('可读字符占比只有 ' + (usable / n * 100).toFixed(1) + '%，抽出来的多半不是人话');
    if (rep > 50) bad.push('有 ' + rep + ' 个解码失败字符');
    return { lines: lines, bad: bad, usable: usable, chars: n };
  }

  /* ===================== 切块与相关性（纯本地朴素算法，无 embedding、无外部服务） ===================== */
  function splitLong(s, cap) {
    var out = [], rest = s;
    while (rest.length > cap) {
      var cut = -1, lo = Math.floor(cap * 0.5);
      for (var i = cap; i >= lo; i--) {
        var c = rest.charAt(i - 1);
        if (/[。！？；?!;\n]/.test(c)) { cut = i; break }
      }
      if (cut < 0) cut = cap;
      out.push(rest.slice(0, cut).trim());
      rest = rest.slice(cut);
    }
    if (rest.trim()) out.push(rest.trim());
    return out.filter(Boolean);
  }

  // 段落块：空行分段 → 短段（标题、页眉页码）并到前一段 → 超长段按句号级别再切
  function toBlocks(text, cap) {
    var norm = String(text).replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, ' ');
    var paras = norm.split(/\n{2,}/).map(function (s) { return s.replace(/[ \t]+/g, ' ').trim() }).filter(Boolean);
    var merged = [];
    paras.forEach(function (s) {
      if (merged.length && s.length < 40) merged[merged.length - 1] += '\n' + s;
      else merged.push(s);
    });
    var blocks = [];
    merged.forEach(function (s) { splitLong(s, cap).forEach(function (x) { blocks.push(x) }) });
    if (!blocks.length && norm.trim()) blocks.push(norm.trim().slice(0, cap));
    return blocks.map(function (t, i) { return { i: i + 1, text: t, tok: tokens(t) } });
  }

  // 词面命中用两套粒度：西文按词、中日韩按单字 + 相邻二字（bigram）。
  // 只用二字会让四五个字的中文词召不回，只按整句又几乎不命中，所以两层都算；仍然不做任何语义扩展。
  function tokens(s) {
    var set = Object.create(null), low = String(s).toLowerCase(), m;
    var reW = /[a-z0-9_][a-z0-9_.+-]{1,15}/g;
    while ((m = reW.exec(low))) set['w' + m[0]] = 1;
    for (var i = 0; i < low.length; i++) {
      var c = low.charAt(i);
      if (!HAN1.test(c)) continue;
      set['h' + c] = 1;
      var c2 = low.charAt(i + 1);
      if (HAN1.test(c2)) set['h' + c + c2] = 1;
    }
    var keys = Object.keys(set);
    return { set: set, keys: keys, size: keys.length };
  }

  function scoreOf(q, b) {
    if (!q || !q.size) return 0;
    var hit = 0;
    for (var i = 0; i < q.keys.length; i++) if (b.set[q.keys[i]]) hit++;
    if (!hit) return 0;
    var coverage = hit / q.size;
    var density = hit / Math.max(1, b.size);
    return coverage + 0.5 * density;
  }

  /* 装块：按分数从高到低塞进预算；预算按 LIMIT - 安全余量 - 抬头长度算。
   * 只在实际放不下时才截断单个块，并记下被截断／被丢弃的块编号——报告里要能一眼看出少了什么。 */
  function pack(blocks, headLen, maxBlocks) {
    var budget = LIMIT - SAFE - headLen;
    if (budget < 400) budget = 400;
    var pool = blocks.map(function (b) { return { b: b, s: b.score || 0 } });
    pool.sort(function (x, y) { return y.s !== x.s ? y.s - x.s : x.b.i - y.b.i });
    if (maxBlocks > 0) pool = pool.slice(0, maxBlocks);
    var used = 0, take = [], cutIds = [];
    for (var i = 0; i < pool.length; i++) {
      var b = pool[i].b, room = budget - used, cost = b.text.length + 12;
      if (room < 80) break;
      if (cost <= room) { take.push({ i: b.i, text: b.text }); used += cost; continue }
      if (!take.length) {
        // 第一段就放不下：截断它，至少给个能用的结果，并在报告里标出来
        var keep = Math.max(40, room - 30);
        take.push({ i: b.i, text: b.text.slice(0, keep) + '……（本段已截断，原长 ' + grp(b.text.length) + ' 字符）' });
        cutIds.push(b.i);
        break;
      }
      break;
    }
    take.sort(function (x, y) { return x.i - y.i });
    var ids = {}, dropped = [];
    take.forEach(function (t) { ids[t.i] = 1 });
    blocks.forEach(function (b) { if (!ids[b.i]) dropped.push(b.i) });
    return { take: take, dropped: dropped, cut: cutIds, used: used, budget: budget };
  }

  /* ===================== 工具一：文档问答与总结 ===================== */
  var MODES = ['要点列表', '一段话概述', '分层摘要', '只答事实并标注原文依据'];
  var MODE_LINE = {
    '要点列表': '回答形态：要点列表。给 3-8 条，每条一行、以「· 」开头、不超过 45 字，保留原文里的关键数字、主体与结论。',
    '一段话概述': '回答形态：一段话概述。只写一个自然段，不超过 200 字，直接给结论，不要分点、不要小标题。',
    '分层摘要': '回答形态：分层摘要。第一行一句话总述；空一行后按主题分 2-5 组，每组一行小标题（不加 # 号），下面 2-4 条以「· 」开头的要点。',
    '只答事实并标注原文依据': '回答形态：只答事实并标注依据。每条结论一行，行尾用〔块3〕〔块5〕这种编号写明依据来自哪个原文片段编号；原文里找不到依据的内容必须写「原文未提供」，不许凭常识补齐。'
  };
  var SYS_QA = '你是严谨的文档问答与摘要引擎。只依据本次请求里提供的原文片段作答：片段里没有的信息一律写「原文未提供」，禁止用常识补齐、禁止编造数字、机构名与结论。输出纯文本，不使用 Markdown 代码块、不加粗、不复述整段原文，也不要开场白与结尾客套。';
  var SYS_MAP = '你是压缩引擎。只依据给定材料压缩信息要点，禁止补充材料里没有的内容。输出纯文本，每条一行、以「· 」开头，总长不超过 200 字。';

  function askLine(f, r) {
    return ['文件      : ' + (f.name || '未命名'), '大小      : ' + fmtSize(f.size) + '（' + grp(f.size) + ' 字节）',
      '识别为    : ' + r.kind + ' · 抽取引擎 ' + r.engine].join('\n');
  }

  function qaPromptHead(q, mode, total, takeN, name) {
    return q + '\n\n' + MODE_LINE[mode] + '\n\n要求：回答里涉及的具体数字、名称、日期必须能在下面的片段里找到原话。\n\n'
      + '—— 原文片段（《' + name + '》共 ' + total + ' 段，本次带入 ' + takeN + ' 段，段号已标出）——\n';
  }
  function qaBody(take) {
    var s = '';
    for (var i = 0; i < take.length; i++) s += '【块 ' + take[i].i + '】\n' + take[i].text + '\n\n';
    return s;
  }

  function buildQa(q, mode, blocks, take, name) {
    var head = qaPromptHead(q, mode, blocks.length, take.length, name);
    var t = take.slice();
    // 真实数字写进抬头后可能把总长顶过上限，逐段退让直到装得下（宁可少带一段也不让后端整条拒掉）
    var p = head + qaBody(t);
    var back = 0;
    while (p.length > LIMIT && t.length > 1) { t.pop(); back++; p = head.replace(/本次带入 \d+ 段/, '本次带入 ' + t.length + ' 段') + qaBody(t) }
    return { prompt: p, take: t, backed: back };
  }

  function fmtIds(a, cap) {
    if (!a.length) return '无';
    var s = a.slice(0, cap || 40).join(',');
    return s + (a.length > (cap || 40) ? ' …等 ' + a.length + ' 段' : '');
  }

  // 超长时的第二条路：按文档顺序分组先各摘一次，再把摘要合并回答（多次请求，额度与限流要提前说清）
  var GROUP_CAP = 2400, GROUP_MAX = 10;

  function makeGroups(blocks) {
    var groups = [], cur = null;
    for (var i = 0; i < blocks.length; i++) {
      var b = blocks[i];
      if (groups.length >= GROUP_MAX) break;
      if (!cur || cur.text.length + b.text.length + 2 > GROUP_CAP) {
        cur = { from: b.i, to: b.i, text: b.text, ids: [b.i] };
        groups.push(cur);
      } else {
        cur.text += '\n\n' + b.text; cur.to = b.i; cur.ids.push(b.i);
      }
    }
    var covered = 0;
    if (groups.length) covered = groups[groups.length - 1].to;
    return { groups: groups, covered: covered };
  }

  // 并发上限 2 的工作池：不用定时器，靠 worker 链自己推进；单项失败只标注不影响其它项
  function pool(items, limit, worker) {
    var out = new Array(items.length), next = 0;
    var n = Math.max(1, Math.min(limit, items.length));
    var chains = [];
    for (var w = 0; w < n; w++) {
      chains.push(new Promise(function (resolve) {
        function step() {
          var k = next++;
          if (k >= items.length) { resolve(); return }
          Promise.resolve().then(function () { return worker(items[k], k) }).then(function (r) {
            out[k] = r;
          }, function (e) {
            out[k] = { err: e };
          }).then(step);
        }
        step();
      }));
    }
    return Promise.all(chains).then(function () { return out });
  }

  H.def('文档问答与总结', 'AI 工具', '本机抽取 PDF/Word/TXT/MD 正文后带上下文提问或总结', '📄', {
    title: '文档问答与总结（本地抽取正文 + 本站 AI 代理问答）',
    // 控件 DOM 顺序：文件框(.tool-file，不进 samples) → 问题(.tool-in) → 形态/超长策略(两个 select，走 sampleSel) → 最多带入段数(.tool-num)
    samples: ['这份文档的主要结论是什么？请列出关键数字与依据。', 0],
    sampleSel: ['要点列表', '只带相关块（一次请求）'],
    mount: function (el) {
      el.innerHTML = '<input type="file" accept="' + ACCEPT + '" class="tool-file" aria-label="文档文件（PDF/DOCX/TXT/MD）">'
        + '<textarea class="tool-in" rows="3" aria-label="问题或指令" placeholder="想问什么就写什么，例：这份合同的违约责任怎么约定？留空则默认「总结要点」。"></textarea>'
        + '<div class="tool-bar">'
        + '<label class="tool-lbl">回答形态 <select class="tool-sel" id="dq-mode">' + MODES.map(function (m) { return '<option value="' + esc(m) + '">' + esc(m) + '</option>' }).join('') + '</select></label>'
        + '<label class="tool-lbl">超长时 <select class="tool-sel" id="dq-long"><option value="rel" selected>只带相关块（一次请求）</option><option value="map">分段先摘要再汇总（多次请求）</option></select></label>'
        + '<label class="tool-lbl">最多带入段数 <input class="tool-num" id="dq-max" type="number" min="0" max="500" step="1" value="0" style="width:78px" aria-label="最多带入段数，0 为自动"></label>'
        + '<button class="primary tool-run">抽取并提问</button><button class="tool-copy">复制结果</button><button class="tool-dl">下载完整报告</button></div>'
        + '<div class="tool-bar"><button type="button" class="dq-only">只抽取正文（不调模型）</button>'
        + '<span style="font-size:11px;color:#5b7290;line-height:1.7">没配密钥时先用这个按钮验证「字有没有抽出来」，正文统计与截断策略都是同一套。</span></div>'
        + '<div id="dq-stat" style="margin-top:14px;padding:14px;border:1px solid #d7eaff;border-radius:12px;background:#f8fcff;font-size:12px;line-height:1.75;color:#12233d;white-space:pre-wrap;word-break:break-word;max-height:360px;overflow:auto"></div>'
        + '<pre class="tool-out" aria-label="问答结果"></pre>';

      var stat = el.querySelector('#dq-stat'), report = '', baseStat = '';
      stat.textContent = '选择 PDF／DOCX／TXT／MD 后点「抽取并提问」。\n'
        + '正文抽取 100% 在你这台机器的浏览器里完成（pdf.js / mammoth 都从本站 vendor 加载），原文件不上传；只有抽出的文字走本站 /api/v1/portal/ai/chat。\n'
        + '首次处理 PDF 或 DOCX 会懒加载对应依赖（pdf.js 约 340 KB、mammoth 约 405 KB）。';

      function renderStat(f, r, blocks, hl) {
        var pv = blocks.slice(0, 12).map(function (b, k) {
          return '  块 ' + b.i + '（' + grp(b.text.length) + ' 字符）: ' + b.text.replace(/\s+/g, ' ').slice(0, 40) + (b.text.length > 40 ? '…' : '');
        });
        var more = blocks.length > 12 ? '\n  …其余 ' + (blocks.length - 12) + ' 段未在此预览' : '';
        var extra = [];
        if (r.kind === 'PDF') extra.push('PDF 页数  : ' + r.pages + ' 页，实际读取 ' + r.read + ' 页，空白页 ' + r.blank + ' 页'
          + (r.skipped ? '（超出 ' + MAX_PDF_PAGES + ' 页上限，后面 ' + r.skipped + ' 页没读）' : ''));
        if (r.kind === 'DOCX') extra.push('mammoth   : 告警 ' + (r.messages ? r.messages.length : 0) + ' 条（样式缺失、元素跳过、外链图片读不到都记在这里）'
          + (r.messages && r.messages.length ? '\n  ' + r.messages.slice(0, 6).map(function (m) { return '[' + (m.type || 'notice') + '] ' + (m.message || '') }).join('\n  ') : ''));
        var lines = ['【① 抽取】'].concat([askLine(f, r)]).concat(extra).concat(hl.lines).concat(
          ['段落切块  : ' + blocks.length + ' 块（空行分段 → 40 字以下的短段并入前一段 → 超过 900 字符按句号再切）'],
          pv.length ? ['每段前 40 字预览：', pv.join('\n') + more] : []).concat(hl.bad.length ? ['', '⚠ 体检结论: ' + hl.bad.join('；')] : []);
        stat.textContent = lines.join('\n');
        return lines.join('\n');
      }

      function failBox(e) {
        var t = '✗ ' + ((e && e.message) || String(e));
        stat.textContent = t + '\n\n（抽取或问答没走完，正文统计没有更新。）';
        H.set(el, t + '\n\n处理完上面提示的成因再点一次。若失败发生在模型这一步，正文抽取其实已经成功，可先点「只抽取正文（不调模型）」确认字抽出来了没有。');
        report = t;
        return null;
      }

      function run(extractOnly) {
        var f = (el.querySelector('.tool-file') || {}).files;
        f = f && f[0];
        var btn = el.querySelector('.tool-run'), label = btn ? btn.textContent : '';
        if (btn) btn.disabled = true;
        if (btn) btn.textContent = '处理中…';
        var q0 = (el.querySelector('.tool-in').value || '').trim() || '总结要点';
        var mode = el.querySelector('#dq-mode').value;
        var maxB = parseInt(el.querySelector('#dq-max').value, 10);
        if (!(maxB >= 0)) maxB = 0;
        if (maxB > 500) maxB = 500;

        return Promise.resolve().then(function () {
          if (btn) btn.textContent = '抽取正文中…';
          return extract(f);
        }).then(function (r) {
          if (detached(el)) throw new Error('已离开本工具，本次结果不再写出。重新打开页面再点一次即可。');
          var blocks = toBlocks(r.text, 900);
          var hl = health(r.text);
          if (r.kind === 'PDF' && r.pages > 0 && !String(r.text).replace(/\s/g, '').length) {
            throw new Error('这份 PDF 一个字都没抽出来：共 ' + r.pages + ' 页、空白页 ' + r.blank + ' 页，典型是扫描版／图片型 PDF，没有文字层。下一步：先用门户的「图片 OCR 文字识别」把页面转成文字（该工具上线前，可用任一 OCR 导出成 txt 或带文字层的 pdf 再传），或直接粘贴正文到文本框。细节：pdf.js 只读文字层，Type3 与自定义编码字体的字形也抽不出字。');
          }
          if (!blocks.length) throw new Error('抽到了内容但切不出任何段落（全是被清掉的空白）。下一步：确认文件里确有正文，或改用「只抽取正文」看看原始抽取结果。');
          if (!extractOnly && hl.bad.length && hl.chars < 20) throw new Error('正文体检不通过：' + hl.bad.join('；') + '。下一步：TXT/MD 请先另存为 UTF-8；DOCX 用 Word 重新另存；PDF 先看是不是扫描件。想看抽到的到底是什么，点「只抽取正文（不调模型）」。');
          baseStat = renderStat(f, r, blocks, hl);
          stat.textContent = baseStat + '\n\n【② 问答】' + (extractOnly ? '按你的选择没有调用模型——上面就是本机抽出来的全部正文概况，可直接对照原文检查抽得全不全。' : '正文已抽出，正在按相关性装填上下文并请求模型…');
          if (extractOnly) {
            report = stat.textContent;
            if (btn) { btn.disabled = false; btn.textContent = label }
            return;
          }
          var q = tokens(q0);
          blocks.forEach(function (b) { b.score = scoreOf(q, b.tok) });
          var name = (f.name || 'document').replace(/\.[^.]*$/, '');

          if (el.querySelector('#dq-long').value === 'map') return mapReduce(r, blocks, q0, mode, name, btn, label);

          var pk = pack(blocks, qaPromptHead(q0, mode, blocks.length, blocks.length, name).length, maxB);
          if (!pk.take.length) throw new Error('预算不足以带入任何一段（抬头占了 ' + grp(LIMIT - pk.budget) + ' 字符）。下一步：把问题写短一点，或换个回答形态。');
          var built = buildQa(q0, mode, blocks, pk.take, name);
          var body = built.prompt;
          var tReq = Date.now();
          return chat(body, SYS_QA, 0.2).then(function (res) {
            if (detached(el)) return;
            var ms = Date.now() - tReq;
            var lines = ['【① 模型回答】（模型 ' + (res.model || '未知') + '）', res.content, '',
              '【② 上下文与预算】',
              '后端 prompt 上限: ' + LIMIT + ' 字符（本机按 UTF-16 码元计数，恒不低于后端的按 rune 计数，所以能过闸）',
              '本次 prompt 长度: ' + grp(body.length) + ' 字符 · 上下文预算 ' + grp(pk.budget) + ' 字符 · 模型往返 ' + ms + ' ms',
              '总块数 / 带入块数: ' + blocks.length + ' / ' + built.take.length
                + (built.backed ? '（装入抬头真实数字后又退回 ' + built.backed + ' 段）' : ''),
              '段数上限: ' + (maxB ? maxB + '（你指定的「最多带入段数」）' : '不限（按字符预算自动）'),
              '被丢弃的块编号: ' + fmtIds(pk.dropped, 40),
              '被截断的块编号: ' + fmtIds(pk.cut, 40)
                + (!pk.dropped.length && !pk.cut.length ? '\n→ 本次没有丢块也没有截断，全部原文都进了模型。'
                  : '\n→ 上面列出的块要么整段没进模型，要么只进了前半段：答案里若出现这些部分的内容，就是编造。'),
              '相关性排序: ' + (q0 === '总结要点' ? '问题留空按「总结要点」处理，此时分数普遍很低、顺序基本等于文档原序' : '按问题词面命中排序（中文单字+二字、西文按词），命中最多的块先带入'),
              '',
              '【③ 依据片段（请拿来核对有没有编造）】',
              built.take.map(function (t) { return '〔块' + t.i + '〕' + t.text.replace(/\s+/g, ' ').slice(0, 40) + '…（' + grp(t.text.length) + ' 字符）' }).join('\n'),
              '',
              '【④ 抽取与体检】', baseStat.replace(/^【① 抽取】\n?/, ''),
              '',
              QA_NOTE];
            H.set(el, lines.join('\n'));
            stat.textContent = baseStat + '\n\n【② 问答】已完成：带入 ' + built.take.length + ' / ' + blocks.length + ' 段，模型往返 ' + ms + ' ms；回答、依据片段与边界说明见下方结果框。';
            report = lines.join('\n');
            if (btn) { btn.disabled = false; btn.textContent = label }
          });
        }).catch(function (e) {
          if (btn) { btn.disabled = false; btn.textContent = label }
          return failBox(e);
        });
      }

      function mapReduce(r, blocks, q0, mode, name, btn, label) {
        var g = makeGroups(blocks);
        if (!g.groups.length) throw new Error('分段汇总模式下没切出任何分组。');
        var done = 0, partials = [];
        if (btn) btn.textContent = '分段摘要 0/' + g.groups.length + '…';
        return pool(g.groups, 2, function (grp2, k) {
          var p = '请把下面这份材料的第 ' + (k + 1) + '/' + g.groups.length + ' 部分压缩成信息要点，只留事实、数字与结论。\n\n'
            + '—— 原文（块 ' + grp2.from + ' 至 块 ' + grp2.to + '，共 ' + grp(grp2.text.length) + ' 字符）——\n' + grp2.text;
          return chat(p, SYS_MAP, 0.2).then(function (res) {
            done++;
            if (btn && !detached(el)) btn.textContent = '分段摘要 ' + done + '/' + g.groups.length + '…';
            return { ok: true, k: k, grp: grp2, text: res.content, model: res.model };
          });
        }).then(function (res) {
          var failed = [], okN = 0;
          res.forEach(function (x, i) {
            if (!x) { failed.push([g.groups[i].ids[0], '无响应']); return }
            if (x.err) failed.push([g.groups[i].ids[0], (x.err && x.err.message) || String(x.err)]);
            else { okN++; partials.push({ from: x.grp.from, to: x.grp.to, text: x.text }) }
          });
          if (!partials.length) {
            throw new Error('' + g.groups.length + ' 个分段全部失败，没有可汇总的中间摘要。下一步：先按第一条失败原因处理（多为未配密钥或限流），失败原因：' + failed.map(function (f2) { return '组1起块' + f2[0] + '：' + f2[1] }).join(' / ').slice(0, 400));
          }
          var mid = partials.map(function (p) { return '【块 ' + p.from + '-' + p.to + '】\n' + p.text }).join('\n\n');
          var head2 = qaPromptHead(q0, mode, blocks.length, partials.length, name);
          var mid2 = mid, trimmed = false;
          if (head2.length + mid2.length + 40 > LIMIT - SAFE) {
            mid2 = mid2.slice(0, Math.max(200, LIMIT - SAFE - head2.length - 40)) + '\n……（中间摘要合计 ' + grp(mid.length) + ' 字符，已截断到 ' + grp(mid2.length) + '）';
            trimmed = true;
          }
          var p2 = head2 + mid2 + '\n\n注意：以上不是原始文档，而是把原文按 ' + GROUP_CAP + ' 字符分组后由各次模型调用压缩出的中间摘要，请只据此回答。';
          return chat(p2, SYS_QA, 0.2).then(function (res) {
            if (detached(el)) return;
            var lines = ['【① 模型回答】（模型 ' + (res.model || '未知') + '，由 ' + okN + ' 份分段摘要汇总）', res.content, '',
              '【② 分段执行】',
              '分组方式  : 按文档原序每 ≤' + GROUP_CAP + ' 字符一组，最多 ' + GROUP_MAX + ' 组（并发上限 2）',
              '分组数    : ' + g.groups.length + ' 组，成功 ' + okN + '，失败 ' + failed.length,
              '覆盖块    : 块 1 至 块 ' + g.covered + '（共 ' + blocks.length + ' 块）'
                + (g.covered < blocks.length ? '\n→ 未覆盖块编号: ' + fmtIds(range(g.covered + 1, blocks.length), 40) + '，这部分内容根本没进模型，答案里不该有它。' : ''),
              '请求次数  : ' + (g.groups.length + 1) + ' 次（' + g.groups.length + ' 次分段 + 1 次汇总），每 IP 每分钟 20 次的额度一次用掉这么多',
              '中间摘要  : ' + grp(mid.length) + ' 字符' + (trimmed ? ' → 截断到 ' + grp(mid2.length) + ' 字符' : '，未截断'),
              failed.length ? '失败分组原因:\n' + failed.map(function (x) { return '  起于块 ' + x[0] + '：' + x[1] }).join('\n').slice(0, 1200) : '失败分组原因: 无',
              '',
              '【③ 分段中间摘要（核对用）】', partials.map(function (p) { return '〔块 ' + p.from + '-' + p.to + '〕' + p.text.replace(/\s+/g, ' ').slice(0, 60) + '…' }).join('\n'),
              '',
              '【④ 抽取与体检】', baseStat.replace(/^【① 抽取】\n?/, ''), '',
              QA_NOTE];
            stat.textContent = baseStat + '\n\n【② 问答】分段汇总已完成：' + okN + '/' + g.groups.length + ' 组成功，再汇总 1 次；详细统计与中间摘要在下方结果框的【②】【③】里。';
            H.set(el, lines.join('\n'));
            report = lines.join('\n');
            if (btn) { btn.disabled = false; btn.textContent = label }
          });
        });
      }

      function range(a, b) { var o = []; for (var i = a; i <= b; i++) o.push(i); return o }

      var QA_NOTE = [
        '',
        '【⑤ 能力边界】（这不是真正的 RAG，请务必先看）',
        '· 没有向量检索、没有 embedding、没有语义召回：上下文只按「问题词面命中」排序（中文单字+相邻二字、西文按词，Jaccard 式覆盖率打分）。换个说法提问，带进来的块就可能不一样。',
        '· 长文档一定被截断：后端 prompt 硬上限 8000 字符，超出的块根本没进模型。结果里【②】会列出被丢弃与被截断的块编号，别把「文档里写了」当成「模型看到了」。',
        '· 「分段先摘要再汇总」能覆盖更多原文，但代价是 N+1 次请求（每 IP 每分钟 20 次的额度会被吃掉大半），且汇总时看的是模型自己的中间摘要、不是原文，误差会叠加。',
        '· 模型仍可能编造。所以结果给了【③ 依据片段】——只有这些块进了模型，答案里出现块外的数字或名称就是幻觉线索，请回原文核对。',
        '· 抽取只吃文字层：扫描版／图片型 PDF、Word 文本框与 SmartArt 里的字、Type3 与自定义编码字体的字形都抽不出来（会表现为空白页或体检里的高比例替换字符）。需要识别图像里的字请用「图片 OCR 文字识别」（门户里是「图片 OCR 文字识别」）。',
        '· PDF 最多读前 ' + MAX_PDF_PAGES + ' 页；单文件上限 60 MB；DOCX 用 mammoth 的 extractRawText，只拿文字，表格会拍平、页眉页脚与批注不进上下文。',
        '· 文件不出本机：PDF/DOCX 的解析全在浏览器里做（依赖从本站 vendor 目录加载，不发外部请求），只有抽出的正文文本连同问题一起提交给本站 /api/v1/portal/ai/chat，由后端转发到站长配置的上游。没配密钥时后端会直接拒（见结果里的原话）。'
      ].join('\n');

      H.bind(el, function () { return run(false) });
      var only = el.querySelector('.dq-only');
      if (only) {
        only.onclick = function () {
          try { var p = run(true); if (p && p.then) p.then(function () { }, function () { }) } catch (e) { failBox(e) }
        };
      }
      H.bindCopy(el, function () { return report || '' });
      H.download(el, '文档问答报告.txt', function () {
        if (!report) throw new Error('还没有结果可下载：先点「抽取并提问」或「只抽取正文」。');
        return new Blob([report], { type: 'text/plain;charset=utf-8' });
      });
    }
  });

  /* ===================== 工具二：AI 全能改写工作流 ===================== */
  var STYLES = [
    ['正式书面', '公文体陈述，无语气词、无第一人称口语，长句拆短，术语规范。'],
    ['口语', '像当面跟人解释：短句、第二人称、可用语气词，但不改变事实。'],
    ['营销文案', '利益点前置、有节奏、行动号召明确；不得虚构原文没有的数据与承诺。'],
    ['学术', '术语与限定语，含「结果表明／可以观察到」类表述，不夸大、不下无依据结论。'],
    ['技术文档', '面向执行者：条件、步骤、注意事项分段；保留全部参数与取值。'],
    ['儿童读物', '具体名词、短主谓宾、可打生活化的比方；抽象概念要落到能看见的东西上。'],
    ['短视频口播', '适合念出来：开场三秒抓人、一句一个信息点、少用书面连词，总长贴近字数上限。'],
    ['公众号标题党', '一句话标题 + 三个钩子式短句；禁止虚假承诺、禁止堆感叹号、不许编造数字。'],
    ['英文', '翻译成地道英文（不是逐字对译），保留数字、单位与专有名词，语气与原文一致。']
  ];
  var SYS_AW = '你是文本风格转换引擎。只改变表达风格：事实、数字、单位、专有名词与信息点数量不得增减，无法对应时保留原表述而不要编造。输出纯文本，不要任何解释、不要 Markdown、不要代码块、不要「以下是改写结果」这类开场白与结尾。';
  var WORK_LIMIT = 2; // 并发上限：与后端每 IP 每分钟 20 次的额度相处，串行太慢、全并发容易撞限流

  H.def('AI 全能改写工作流', 'AI 工具', '一段原文并行出多种风格版本，附字数耗时与截断标注', '⚡', {
    title: 'AI 改写工作流（多风格并行 · 本站 AI 代理）',
    // 控件 DOM 顺序：原文(.tool-in) → 输出组织(select，走 sampleSel) → 每风格字数上限(.tool-num)；风格勾选保持默认 4 项
    samples: ['网关会拒绝没有有效令牌的请求，请先刷新会话，再重新执行这次部署。', 120],
    sampleSel: ['每种风格一整块'],
    mount: function (el) {
      el.innerHTML = '<textarea class="tool-in" rows="7" aria-label="原文" placeholder="粘贴要改写的原文。注意：原文会分别拼进每个风格的请求里，单条请求上限 8000 字符，所以原文长度要留足余量。"></textarea>'
        + '<div class="tool-bar"><span style="font-size:12px;color:#5b7290">目标风格（勾几个就发几次请求）：</span></div>'
        + '<div class="tool-bar" style="flex-wrap:wrap;gap:6px 14px">' + STYLES.map(function (s, i) {
          return '<label class="tool-lbl" style="min-width:110px"><input type="checkbox" class="aw-st" value="' + esc(s[0]) + '" data-i="' + i + '"' + (i < 4 ? ' checked' : '') + ' style="width:18px;height:18px;accent-color:#168cff"> ' + esc(s[0]) + '</label>';
        }).join('') + '</div>'
        + '<div class="tool-bar">'
        + '<label class="tool-lbl">输出组织 <select class="tool-sel" id="aw-org"><option value="block" selected>每种风格一整块</option><option value="tsv">对照表格 TSV</option></select></label>'
        + '<label class="tool-lbl">每个风格最多字数 <input class="tool-num" id="aw-max" type="number" min="20" max="2000" step="10" value="150" style="width:78px"></label>'
        + '<button class="primary tool-run">一次出全部风格</button><button class="tool-copy">复制结果</button><button class="tool-dl">下载结果</button></div>'
        + '<div id="aw-stat" style="margin-top:14px;padding:14px;border:1px solid #d7eaff;border-radius:12px;background:#f8fcff;font-size:12px;line-height:1.75;color:#12233d;white-space:pre-wrap;word-break:break-word;max-height:320px;overflow:auto"></div>'
        + '<pre class="tool-out" aria-label="多风格结果"></pre>';

      var stat = el.querySelector('#aw-stat'), outText = '', tsvMode = false;
      function blobOf() {
        if (!outText) throw new Error('还没有结果可下载：先点「一次出全部风格」。');
        // TSV 模式只给表格本体（粘进表格不能再混一段说明文字），分块模式才附带统计与边界
        var body = tsvMode ? outText : outText + '\n\n' + stat.textContent;
        return new Blob([body], { type: (tsvMode ? 'text/tab-separated-values' : 'text/plain') + ';charset=utf-8' });
      }
      stat.textContent = '勾好风格后点一次：每个风格是一条独立的 /portal/ai/chat 请求，并发上限 ' + WORK_LIMIT + '，某一路失败只标注它自己、不影响其它风格。\n'
        + '默认勾 4 个风格＝一次吃掉 4 次请求额度（后端按来源 IP 每分钟 20 次，与站里所有 AI 工具、AI 绘图共用）。';

      function checked() {
        return Array.prototype.slice.call(el.querySelectorAll('.aw-st')).filter(function (c) { return c.checked });
      }

      function run() {
        var src = (el.querySelector('.tool-in').value || '').trim();
        if (!src) throw new Error('原文是空的。下一步：粘贴要改写的文本，或点「填入示例」。细节：本工具不会替你想内容。');
        var maxW = parseInt(el.querySelector('#aw-max').value, 10);
        if (!(maxW >= 20 && maxW <= 2000)) throw new Error('每个风格最多字数要填 20 ~ 2000，现在填的是「' + el.querySelector('#aw-max').value + '」。这是软约束：模型可能不听，结果里会如实标出偏差。');
        var cs = checked();
        if (!cs.length) throw new Error('一个风格都没勾。下一步：至少勾一个（正式书面／口语／营销文案／学术／技术文档／儿童读物／短视频口播／公众号标题党／英文）。');
        var org = el.querySelector('#aw-org').value;
        var jobs = cs.map(function (c) {
          var i = Number(c.getAttribute('data-i')), s = STYLES[i];
          var p = '目标风格：' + s[0] + '（' + s[1] + '）\n字数上限：' + maxW + ' 字（尽量不超过；这是软约束，不要为凑字数删事实）\n\n原文：\n' + src;
          return { name: s[0], prompt: p, max: maxW };
        });
        var over = jobs.filter(function (j) { return j.prompt.length > LIMIT });
        if (over.length) {
          throw new Error('原文太长，拼上指令后达 ' + grp(over[0].prompt.length) + ' 字符，超过后端单条上限 ' + LIMIT + '，已在发出前拦下。下一步：把原文截到 ' + grp(LIMIT - over[0].prompt.length + src.length - 40) + ' 字符以内分批改，或先用「文档问答与总结」把长文件拆出要点。');
        }
        var btn = el.querySelector('.tool-run'), label = btn.textContent;
        btn.disabled = true;
        var done = 0;
        btn.textContent = '并行改写 0/' + jobs.length + '…';
        stat.textContent = '【① 执行中】\n共 ' + jobs.length + ' 个风格，并发上限 ' + WORK_LIMIT + '，已回 ' + done + ' 个。';
        var t0 = Date.now();

        return pool(jobs, WORK_LIMIT, function (j) {
          var s = Date.now();
          return chat(j.prompt, SYS_AW, 0.7).then(function (res) {
            done++;
            if (!detached(el)) btn.textContent = '并行改写 ' + done + '/' + jobs.length + '…';
            return { name: j.name, ok: true, text: res.content, model: res.model, ms: Date.now() - s, max: j.max };
          }, function (e) {
            done++;
            if (!detached(el)) btn.textContent = '并行改写 ' + done + '/' + jobs.length + '…';
            return { name: j.name, ok: false, err: (e && e.message) || String(e), ms: Date.now() - s, max: j.max };
          });
        }).then(function (rows) {
          if (detached(el)) { btn.disabled = false; btn.textContent = label; return }
          var okN = rows.filter(function (r) { return r.ok }).length;
          var blocks = rows.map(function (r) {
            if (!r.ok) return '【' + r.name + '】\n✗ 这一路失败：' + r.err + '\n（耗时 ' + r.ms + ' ms）';
            var n = r.text.replace(/\s/g, '').length;
            return '【' + r.name + '】（' + n + ' 字 · ' + r.ms + ' ms' + (n > r.max ? ' · 超出上限 ' + (n - r.max) + ' 字' : '') + '）\n' + r.text;
          });
          var tsv = ['风格\t字数\t耗时ms\t是否超字数\t结果'].concat(rows.map(function (r) {
            var n = r.ok ? r.text.replace(/\s/g, '').length : 0;
            return [r.name, n, r.ms, r.ok ? (n > r.max ? '超出 ' + (n - r.max) : '未超') : '失败',
            (r.ok ? r.text : '✗ ' + r.err).replace(/[\t\r\n]+/g, ' ')].join('\t');
          })).join('\n');
          outText = org === 'tsv' ? tsv : blocks.join('\n\n');
          tsvMode = org === 'tsv';
          // 下载名要跟着输出形态走；H.download 的 filename 是绑定时的闭包值，所以这里按新名字重绑一次
          H.download(el, tsvMode ? '改写对照表-' + jobs.length + '风格.tsv' : '改写工作流-' + jobs.length + '风格.txt', blobOf);
          var statLines = ['【① 执行结论】',
            '成功 / 总数: ' + okN + ' / ' + rows.length + (okN < rows.length ? '（失败的风格在结果里单独标注，没影响其它风格）' : ''),
            '总耗时    : ' + (Date.now() - t0) + ' ms（并发上限 ' + WORK_LIMIT + '，不是纯串行）',
            '请求次数  : ' + rows.length + ' 次 POST /api/v1/portal/ai/chat（每 IP 每分钟 20 次额度，与站内全部 AI 工具、AI 绘图共用）',
            '原文长度  : ' + grp(src.length) + ' 字符 · 每条 prompt 约 ' + grp(jobs[0].prompt.length) + ' 字符（上限 ' + LIMIT + '）',
            '输出形态  : ' + (org === 'tsv' ? '对照表格 TSV，可直接粘进 Excel／WPS／Google 表格（结果列里的换行已压成空格）' : '每种风格一整块'),
            '字数上限  : ' + jobs[0].max + ' 字／风格 —— 这是软约束，本工具不截模型输出，只在超了的时候标注',
            '',
            '【② 逐项明细】'].concat(rows.map(function (r) {
              var n = r.ok ? r.text.replace(/\s/g, '').length : 0;
              return '· ' + r.name + '：' + (r.ok ? n + ' 字（去空白）/ ' + r.text.length + ' 字符，' + r.ms + ' ms，' + (n > r.max ? '超出软上限 ' + (n - r.max) + ' 字' : '在 ' + r.max + ' 字上限内') + '，模型 ' + (r.model || '未知') : '✗ 失败（' + r.ms + ' ms）：' + r.err);
            })).concat(AW_NOTE);
          stat.textContent = statLines.join('\n');
          H.set(el, outText + (org === 'tsv' ? '' : '\n\n' + '——— 明细与边界见上方统计框 ———'));
          btn.disabled = false; btn.textContent = label;
        }).catch(function (e) {
          btn.disabled = false; btn.textContent = label;
          return failBox2(e);
        });
      }

      function failBox2(e) {
        var t = '✗ ' + ((e && e.message) || String(e));
        stat.textContent = t;
        H.set(el, t + '\n\n一条请求都没发出（多半是原文没填、字数上限填错、或拼完 prompt 超了 8000 字符）。按上面那句处理完再点一次。');
        outText = '';
        return null;
      }

      var AW_NOTE = [
        '',
        '【③ 能力边界】',
        '· 这不是 ai.js 里「AI 改写润色」的力度调节：那个一次只出一版（轻／中／深），这里是一次出多种风格多个版本，两者不互相替代。',
        '· 勾 N 个风格就发 N 次请求，会更快触到后端限流（每 IP 每分钟 20 次，与 AI 摘要、AI 翻译、AI 绘图等所有走 /portal/ai 的工具共用）或上游额度。撞到 429 时结果里那一路会写清 Retry-After，其它路正常。',
        '· 未配置密钥时后端回的是中文原话（「AI 上游还没配置：请设置 NEXADMIN_PORTAL_AI_BASE_URL 与 NEXADMIN_PORTAL_AI_KEY 后重启服务」），本工具原样显示并补下一步，不会改写成别的说法。',
        '· 字数上限是软约束：只写进提示词，模型可能不听；本工具不截断模型输出，只在结果里标「超出 N 字」。',
        '· 风格之间互不知情：同一原文各改各的，不会出现「营销版里引用的说法在学术版里没有」这类跨版本一致性保证。要统一口径请改完再挑一版继续加工。',
        '· 原文按明文发给本站后端并由后端转发到站长配置的上游模型，本工具不做脱敏、不引任何第三方域名；涉密内容请自行脱敏后再改写。',
        '· 失败重跑只会重发失败那一路之外没有的能力——本工具一次点击是一批，重跑等于全部再发一遍，注意额度。'
      ].join('\n');

      H.bind(el, run);
      // bindCopy 里没有 try/catch，所以这里绝不抛：没结果时返回空串，让公共层的「还没有结果」提示走
      H.bindCopy(el, function () { return outText || '' });
      H.download(el, '改写工作流.txt', blobOf);
    }
  });
})();
