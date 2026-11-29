/* NexTools 门户 · 分组「Office 文档转换 + 公式预览」（TOOLS.md ⑥ 的 Office 相关 + ㉚ 的 mammoth / KaTeX）
 * mammoth 1.13.0 / turndown / KaTeX 0.19.0 一律 H.need 懒加载：首屏不拉这 405 KB + 267 KB，文件与公式也只在浏览器里算，不发任何请求。
 * 下面各处「能力边界」的文字来自对这两个包实际跑过的样本（标题/加粗/超链接/表格/列表/脚注尾注/内嵌图/外链图/修订/批注/OMML 公式，
 * 以及 KaTeX 的 \\ce、\\begin{CD}、\\includegraphics、\\href、strict 告警），不是照抄上游 README；没验证过的一律写成「不保证」。 */
(function () {
  var H = window.__nexH;
  if (!H) return;

  var KB = 1024;
  function fmtSize(n) {
    if (!(n >= 0)) return '未知';
    if (n < KB) return n + ' B';
    if (n < KB * KB) return (n / KB).toFixed(1) + ' KB';
    return (n / KB / KB).toFixed(2) + ' MB';
  }
  // 长度对比要靠千分位才能一眼看出量级差
  function num(n) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',') }

  var DOCX_ACCEPT = '.docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document';
  // base64 图片能把源码撑到几 MB，源码框只显示这么多，复制与下载仍给完整内容
  var CLIP = 200000;
  function clip(s) {
    return s.length > CLIP
      ? s.slice(0, CLIP) + '\n\n……（源码框只显示前 ' + num(CLIP) + ' 字符，实际 ' + num(s.length) + ' 字符：复制与下载拿的是完整内容）'
      : s;
  }

  function pickDocx(el) {
    var box = el.querySelector('.tool-file'), f = box && box.files && box.files[0];
    if (!f) throw new Error('请先选择 .docx 文件（Word 2007+ 存盘的那种，不是 .doc）');
    if (/\.doc$/i.test(f.name) && !/\.docx$/i.test(f.name)) {
      throw new Error('这是老版 .doc（Word 97-2003 二进制格式），mammoth 读不了：在 Word／WPS 里「另存为 → .docx」再传一次');
    }
    if (!f.size) throw new Error('文件大小 0 字节：多半是没下载全或被其它程序占用，另存一份再试');
    return f;
  }

  // docx 本质是 zip，所以 OLE 头的老 .doc 会一头撞在 jszip 上；这里先看文件头，报得中肯些
  function sniff(buf) {
    var n = Math.min(4, buf.byteLength), v = new Uint8Array(buf.slice(0, n));
    if (n === 4 && v[0] === 0xD0 && v[1] === 0xCF && v[2] === 0x11 && v[3] === 0xE0) {
      throw new Error('文件头是 OLE 复合文档（D0 CF 11 E0）：这是 Word 97-2003 的 .doc（或 .ppt／.xls 改名），不是 .docx。在 Word／WPS 里「另存为 → .docx」再传');
    }
  }

  // mammoth / jszip 抛的是英文原文，逐条落到「怎么办」上；命不中就退回公共口径 H.errText
  var DOCX_ERR = [
    ['end of central directory', '它不是 zip 容器，也就不是 .docx：老 .doc、下载残缺、加密副本都长这样。用 Word／WPS「另存为 → .docx」重新生成一份'],
    ['Could not find main document part', 'zip 里没有 word/document.xml：这不是 Word 文档（.xlsx／.pptx 改了扩展名也报这句），或包体已损坏'],
    ['Cannot read properties of null', 'mammoth 读不到正文引用到的子部件（footnotes／endnotes／image 之类）：包结构不完整或导出时被裁剪过。用 Word 另存一份 .docx 基本都能好'],
    ['There is no item named', 'zip 里缺整条部件：文件被裁剪或压缩方式不受支持，用 Word 另存一份 .docx'],
    ['xmldom', 'document.xml 自身有语法毛病（属性没闭合／标签不配对）：多半是别的程序导出的 docx。回 Word 里「另存为 → .docx」重新导出一份']
  ];
  function docxErr(e) {
    var msg = (e && e.message) || String(e);
    for (var i = 0; i < DOCX_ERR.length; i++) {
      if (msg.indexOf(DOCX_ERR[i][0]) >= 0) return DOCX_ERR[i][1] + '（库原文：' + msg.slice(0, 140) + '）';
    }
    return H.errText(e);
  }

  // mammoth 的 messages 要如实列出来：样式缺失、元素被跳过、图片读不到，都只在这里能看见。
  // 原文是英文且相当含糊，逐条补一句「所以结果里少了什么」，比只贴原文有用。
  var MSG_GLOSS = [
    ['cannot open linked files from a web browser', '这是正文里「链接到文件」的图片：浏览器根本读不到，那张图已经不在结果里。要保留就在 Word 里删掉重插（默认是嵌入）再转。'],
    ['could not open external image', '同上：外链图片读不到，已丢弃。'],
    ['Could not find image file for a:blip element', '图片关系指向的文件在包里找不到，那张图已丢弃。'],
    ['Cannot read properties of null', 'mammoth 取某个部件时拿到空对象——外链图片、包内缺文件都是这个成因；对应的图片／元素已被丢弃，正文其余部分不受影响。'],
    ['is unlikely to display in web browsers', '这个图片类型（EMF／WMF 等）浏览器本来就画不出来，转出去多半是坏图。'],
    ['oMath', 'Word 公式（OMML）不在 mammoth 的元素表里，这段公式已跳过；要在 HTML／Markdown 里保留公式，先在 Word 里转成图片或改用 LaTeX 重写。'],
    ['w:delText', '这是修订里被删除的文字，已按丢弃处理（要保留删除痕迹请先在 Word 里拒绝修订另存一份）。'],
    ['referenced but not defined', '正文引用了样式表里没定义的样式：这段按普通段落输出，标题层级之类会丢，文字不丢。'],
    ['Unrecognised paragraph style', '段落样式名不在默认映射表里，按普通段落输出。'],
    ['unexpected non-row element', '表格里出现了非预期的元素，合并单元格的位置可能错位。'],
    ['Ignoring complex field', '域代码（field）的结束／分隔标记落单，这块域内容可能不完整。'],
    ['without a relationship ID', 'VML 图片没带 relationship id，找不到对应文件，已丢弃。'],
    ['Unsupported break type', '不认识的换行／分页类型，已忽略。'],
    ['A w:sym element', '符号字符（wingdings 类）映射不出来，已跳过。'],
    ['Did not understand this style mapping', '传入的自定义样式映射串语法不对，这条规则被忽略。']
  ];
  function gloss(m) {
    var s = (m && m.message) || '';
    for (var i = 0; i < MSG_GLOSS.length; i++) {
      if (s.indexOf(MSG_GLOSS[i][0]) >= 0) return MSG_GLOSS[i][1];
    }
    return '';
  }
  function msgLines(messages, cap) {
    var list = messages || [], err = 0;
    list.forEach(function (m) { if (m && m.type === 'error') err++ });
    var L = ['告警      : ' + list.length + ' 条（' + err + ' 错误 / ' + (list.length - err) + ' 警告）'];
    list.slice(0, cap).forEach(function (m) {
      L.push('  [' + (m.type || 'notice') + '] ' + (m.message || ''));
      var g = gloss(m);
      if (g) L.push('            → ' + g);
    });
    if (list.length > cap) L.push('  …其余 ' + (list.length - cap) + ' 条省略（同一原因反复出现的最多，比如某个样式没定义）');
    if (!list.length) L.push('  （零告警：正文元素都被映射表接住了，不代表版式没丢，也不代表批注带出来了）');
    return L;
  }

  function count(re, s) { var m = s.match(re); return m ? m.length : 0 }

  function shapeOf(html) {
    var hs = {}, m, re = /<h([1-6])(?=[\s>])/g;
    while ((m = re.exec(html))) hs[m[1]] = (hs[m[1]] || 0) + 1;
    var heads = Object.keys(hs).sort().map(function (k) { return 'h' + k + '×' + hs[k] });
    var b64 = html.match(/base64,[A-Za-z0-9+/=]+/g) || [], b64Len = 0;
    b64.forEach(function (x) { b64Len += x.length - 7 });
    return [
      '结构      : 表格 ' + count(/<table(?=[\s>])/g, html) + ' 个、列表 ' + (count(/<ul(?=[\s>])/g, html) + count(/<ol(?=[\s>])/g, html)) + ' 处、图片 <img> ' + count(/<img(?=[\s>])/g, html) + ' 张、<a> ' + count(/<a (?=[^>]*href)/g, html) + ' 个（含脚注跳转锚）、脚注尾注 ' + count(/<li id="(footnote|endnote)-/g, html) + ' 条',
      '标题      : ' + (heads.length ? heads.join('，') : '一个都没映射出来（多半是文档里的标题样式名不在默认映射表上，看下面的告警）'),
      '内嵌数据  : ' + (b64.length ? 'base64 图片 ' + b64.length + ' 段，约 ' + fmtSize(Math.round(b64Len * 3 / 4)) : '无 base64 数据')
    ];
  }

  var DOCX_NOTE = [
    '',
    '——— 能力边界（对 mammoth 1.13.0 浏览器产物逐项实测，不是上游承诺）———',
    '· 只吃 .docx（WordprocessingML）。老 .doc 是 OLE 二进制，文件头一验就拒；加密／只读副本同理读不了，先去口令。',
    '· 图片：内嵌进包里的（word/media）转成 <img src="data:image/…;base64,…">，输出体积随图片线性膨胀；「链接到文件」的图片浏览器根本读不到，整张消失并留下一条 error 告警。',
    '· 版式：只有样式映射，没有版面还原。实测保留 —— Heading 1-6 → h1-h6、加粗 → strong、斜体 → em、下划线 → u、删除线 → s、上标下标 → sup/sub、表格 → table/tr/td、编号与项目符号 → ol/ul + li、超链接 → a、脚注尾注 → sup 上标 + 文末 ol。',
    '· 实测丢掉 —— 字号、字体、颜色、行距、段落对齐（w:jc 解析到了但输出层没用）、缩进数值、页边距、分栏、文本框、页眉页脚。',
    '· 修订（tracked changes）：插入的内容被当正文保留且不标注它是修订；删除的内容整段丢掉，只留一条「An unrecognised element was ignored: w:delText」告警。要干净稿请先在 Word 里「接受所有修订」再转。',
    '· 批注：实测正文里的 w:commentReference 被静默丢弃——既不带出批注文本，也不产生任何告警。所以「告警为零」不等于「内容完整」，批注必须自己核对。',
    '· Word 公式（OMML）、SmartArt、图表、嵌入的 OLE 对象：元素表里没有，按 unrecognised element 跳过并计入告警。',
    '· 转换在本地完成，文件不上传；样式缺失只影响版式不影响取字，取字完整性看告警。'
  ].join('\n');

  /* ---------- 1. Word 转 HTML ---------- */
  H.def('Word 转 HTML', '文档处理', 'docx 转 HTML 源码，附 mammoth 告警与元素统计', 'W↓', {
    title: 'Word 转 HTML（mammoth 1.13.0 · 浏览器内解析）',
    sample: '准备一个 .docx（Word 2007+ 存盘格式）。想看清楚失真点，就选一份带标题层级、加粗斜体、表格、列表、图片、脚注的文档——修订稿请先在 Word 里接受所有修订。老 .doc 或改名的文件会直接被拒。',
    sampleSel: ['base64', 'fragment'],
    mount: function (el) {
      el.innerHTML = '<input type="file" accept="' + DOCX_ACCEPT + '" class="tool-file" aria-label="DOCX 文件">'
        + '<div class="tool-bar">'
        + '<label class="tool-lbl">图片 <select class="tool-sel" id="wh-img"><option value="base64" selected>内嵌 base64</option><option value="drop">丢弃（输出小很多）</option></select></label>'
        + '<label class="tool-lbl">形态 <select class="tool-sel" id="wh-wrap"><option value="fragment" selected>body 片段</option><option value="page">整页 HTML</option></select></label>'
        + '<button class="primary tool-run">转成 HTML</button><button class="tool-copy">复制 HTML 源码</button><button class="tool-dl">下载 .html</button></div>'
        + '<div id="wh-info" style="margin-top:14px;padding:14px;border:1px solid #d7eaff;border-radius:12px;background:#f8fcff;font-size:12px;line-height:1.75;color:#12233d;white-space:pre-wrap;word-break:break-word;max-height:320px;overflow:auto"></div>'
        + '<pre class="tool-out" aria-label="HTML 源码"></pre>';
      var info = el.querySelector('#wh-info'), html = null, fileName = 'converted.html';
      function blobOf() {
        if (!html) throw new Error('先转换出 HTML 再下载');
        return new Blob([html], { type: 'text/html;charset=utf-8' });
      }
      info.textContent = '选择 .docx 后点「转成 HTML」。首次转换会加载 mammoth（约 405 KB，本地文件）。'
        + '\n这份工具给你的是「结构正确的 HTML」，不是「跟 Word 长得一样的 HTML」——差别全部写在结果末尾的能力边界里。';

      function bad(e) {
        html = null;
        var t = '✗ ' + docxErr(e);
        info.textContent = t;
        H.set(el, t + '\n\n按上面的提示处理完再点一次；mammoth 这一步失败基本都是文件层的事（格式、加密、包体残缺），跟样式和图片选择无关。');
        return null;
      }

      H.bind(el, function () {
        var f;
        try { f = pickDocx(el) } catch (e) { return bad(e) }
        var imgMode = el.querySelector('#wh-img').value, wrap = el.querySelector('#wh-wrap').value;
        html = null;
        H.set(el, '');
        info.textContent = '读取 ' + f.name + '（' + fmtSize(f.size) + '）…';
        var mam = null, kept = 0, dropped = 0;
        return H.need('vendor/mammoth.browser.min.js', 'mammoth').then(function (m) {
          mam = m || window.mammoth;
          if (!mam || typeof mam.convertToHtml !== 'function') throw new Error('mammoth 没挂上来（vendor/mammoth.browser.min.js 缺全局 mammoth），请确认文件在位');
          return f.arrayBuffer();
        }).then(function (buf) {
          sniff(buf);
          var opts = {};
          if (imgMode === 'drop') {
            // 直接返回空数组＝这个位置什么都不输出，mammoth 不会为此记告警，所以自己数
            opts.convertImage = function () { dropped++; return [] };
          } else {
            opts.convertImage = mam.images.imgElement(function (image) {
              kept++;
              return image.readAsBase64String().then(function (b) {
                return { src: 'data:' + (image.contentType || 'application/octet-stream') + ';base64,' + b };
              });
            });
          }
          return mam.convertToHtml({ arrayBuffer: buf }, opts);
        }).then(function (r) {
          var body = r.value || '';
          var full = html0(body, wrap, f.name);
          html = full;
          fileName = (f.name || 'document').replace(/\.[^.]*$/, '') + '.html';
          var L = [
            '文件      : ' + f.name,
            '原始大小  : ' + fmtSize(f.size) + '（' + num(f.size) + ' 字节）',
            'HTML      : 正文 ' + num(body.length) + ' 字符'
              + (wrap === 'page' ? '，整页外壳后合计 ' + num(full.length) + ' 字符（外壳只加了一段最小排版 CSS：宽度、行高、表格边框、图片自适应）' : '（片段形态：不带 <html> 外壳与任何 CSS）'),
            '图片处理  : ' + (imgMode === 'drop'
              ? '拦下 ' + dropped + ' 处图片、一律不写进 HTML（mammoth 不为这种丢弃记告警，数量以本工具计数为准）'
              : '交给 mammoth 内嵌 ' + kept + ' 处，成品里真有 <img> ' + count(/<img(?=[\s>])/g, body) + ' 张（差额是外链图片或包内缺文件，看下面告警）')
          ].concat(shapeOf(body)).concat(msgLines(r.messages, 30)).concat([DOCX_NOTE]);
          info.textContent = L.join('\n');
          H.set(el, clip(full));
          // 下载名要用真实文件名，H.download 的 filename 是绑定时的闭包值，所以重绑一次
          H.download(el, fileName, blobOf);
          if (!body.replace(/<[^>]*>/g, '').trim()) {
            info.textContent += '\n\n⚠ 转出来的 HTML 里没有可见文字：文档可能是纯图片扫描件，或正文在 mammoth 不认的容器里（文本框／SmartArt 等）。';
          }
        }).catch(bad);
      });
      H.bindCopy(el, function () { return html || '' });
      H.download(el, fileName, blobOf);
    }
  });

  function html0(body, wrap, name) {
    if (wrap !== 'page') return body;
    // 整页外壳只补可读性排版，不冒充 Word 版式
    return '<!DOCTYPE html>\n<html lang="zh-CN">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width,initial-scale=1">\n<title>'
      + H.escHtml(name || 'document') + '</title>\n<style>\n'
      + 'body{max-width:46em;margin:2em auto;padding:0 1em;font-family:system-ui,-apple-system,"Segoe UI",sans-serif;line-height:1.7;color:#1a2433}\n'
      + 'img{max-width:100%;height:auto}\ntable{border-collapse:collapse;max-width:100%}\ntd,th{border:1px solid #bbb;padding:.35em .6em;vertical-align:top}\n'
      + '</style>\n</head>\n\n<body>\n' + body + '\n</body>\n</html>\n';
  }

  /* ---------- 2. Word 转 Markdown ---------- */
  H.def('Word 转 Markdown', '文档处理', 'docx 经 HTML 中转出 Markdown，附三段长度', 'W#', {
    title: 'Word 转 Markdown（mammoth → turndown · 浏览器内）',
    sample: '准备一个 .docx（Word 2007+ 存盘格式）。想看清失真点，选一份带标题、表格、图片、脚注的文档：表格与图片引用是最容易走样的两处。',
    sampleSel: ['drop', 'atx'],
    mount: function (el) {
      el.innerHTML = '<input type="file" accept="' + DOCX_ACCEPT + '" class="tool-file" aria-label="DOCX 文件">'
        + '<div class="tool-bar">'
        + '<label class="tool-lbl">图片 <select class="tool-sel" id="wm-img"><option value="drop" selected>丢弃（base64 撑爆 MD）</option><option value="base64">内嵌 base64</option></select></label>'
        + '<label class="tool-lbl">标题 <select class="tool-sel" id="wm-hs"><option value="atx" selected># 井号</option><option value="setext">下划线式</option></select></label>'
        + '<button class="primary tool-run">转成 Markdown</button><button class="tool-copy">复制 Markdown</button><button class="tool-dl">下载 .md</button></div>'
        + '<div id="wm-info" style="margin-top:14px;padding:14px;border:1px solid #d7eaff;border-radius:12px;background:#f8fcff;font-size:12px;line-height:1.75;color:#12233d;white-space:pre-wrap;word-break:break-word;max-height:320px;overflow:auto"></div>'
        + '<pre class="tool-out" aria-label="Markdown 结果"></pre>';
      var info = el.querySelector('#wm-info'), md = null, fileName = 'converted.md';
      function blobOf() {
        if (!md) throw new Error('先转换出 Markdown 再下载');
        return new Blob([md], { type: 'text/markdown;charset=utf-8' });
      }
      info.textContent = '两段式转换：mammoth 先把 .docx 解析成 HTML，再交给 turndown 生成 Markdown。'
        + '\n所以 Word 里被 mammoth 丢掉的排版信息（字号、颜色、对齐、文本框…）在 Markdown 里也不会出现，复杂表格更会退化。';

      function bad(e) {
        md = null;
        var t = '✗ ' + docxErr(e);
        info.textContent = t;
        H.set(el, t + '\n\n这一步分两段（mammoth 解析 docx，turndown 转 Markdown）：文件读不进是前半段的问题，跟标题风格和图片选项无关。');
        return null;
      }

      H.bind(el, function () {
        var f;
        try { f = pickDocx(el) } catch (e) { return bad(e) }
        var imgMode = el.querySelector('#wm-img').value, hs = el.querySelector('#wm-hs').value;
        md = null;
        H.set(el, '');
        info.textContent = '加载 mammoth（约 405 KB）与 turndown 并解析 ' + f.name + '…';
        var mam = null, TD = null, kept = 0, dropped = 0, bodyHtml = '', messages = [];
        return Promise.all([H.need('vendor/mammoth.browser.min.js', 'mammoth'), H.need('vendor/turndown.umd.js', 'TurndownService')])
          .then(function (got) {
            mam = got[0] || window.mammoth;
            TD = got[1] || window.TurndownService;
            if (!mam || typeof mam.convertToHtml !== 'function') throw new Error('mammoth 没挂上来（vendor/mammoth.browser.min.js 缺全局 mammoth）');
            if (typeof TD !== 'function') throw new Error('TurndownService 没挂上来（vendor/turndown.umd.js 缺全局构造器）');
            return f.arrayBuffer();
          })
          .then(function (buf) {
            sniff(buf);
            var opts = {};
            if (imgMode === 'drop') opts.convertImage = function () { dropped++; return [] };
            else {
              opts.convertImage = mam.images.imgElement(function (image) {
                kept++;
                return image.readAsBase64String().then(function (b) {
                  return { src: 'data:' + (image.contentType || 'application/octet-stream') + ';base64,' + b };
                });
              });
            }
            return mam.convertToHtml({ arrayBuffer: buf }, opts);
          })
          .then(function (r) {
            bodyHtml = r.value || '';
            messages = r.messages || [];
            // 本工具不注册表格规则：turndown 默认怎么处理表格，这里就怎么出，别偷偷加规则再宣称还原
            var td = new TD({ headingStyle: hs, codeBlockStyle: 'fenced', hr: '---' });
            return td.turndown(bodyHtml);
          })
          .then(function (out) {
            md = out || '';
            fileName = (f.name || 'document').replace(/\.[^.]*$/, '') + '.md';
            var L = [
              '文件      : ' + f.name,
              '长度三段  : 原始 ' + num(f.size) + ' 字节 → HTML ' + num(bodyHtml.length) + ' 字符 → Markdown ' + num(md.length) + ' 字符',
              '体积走向  : Markdown 相对 HTML 为 ' + (bodyHtml.length ? (md.length / bodyHtml.length * 100).toFixed(0) + '%' : '—')
                + '（标签换成 # 与 - 通常更短；反过来变长的只有一种：图片选了内嵌，base64 整段塞进 ![]()）',
              '图片处理  : ' + (imgMode === 'drop' ? '拦下 ' + dropped + ' 处图片、不写进 Markdown（mammoth 不为这种丢弃记告警，数量以本工具计数为准）' : '交给 mammoth 内嵌 ' + kept + ' 处，成品里真有 <img> ' + count(/<img(?=[\s>])/g, bodyHtml) + ' 张（差额是外链图片或包内缺文件）'),
              'HTML 结构 : 表格 ' + count(/<table(?=[\s>])/g, bodyHtml) + ' 个、列表 ' + (count(/<ul(?=[\s>])/g, bodyHtml) + count(/<ol(?=[\s>])/g, bodyHtml)) + ' 处、标题 ' + count(/<h[1-6](?=[\s>])/g, bodyHtml) + ' 个、脚注尾注 ' + count(/<li id="(footnote|endnote)-/g, bodyHtml) + ' 条',
              'MD 体检   : ATX 标题 ' + count(/^#{1,6} /gm, md) + ' 行（setext 形态下这里会是 0，正常）、列表行 ' + count(/^\s*[-*+] /gm, md) + ' 行、残留 HTML 标签 ' + count(/<[a-zA-Z][^>]*>/g, md) + ' 处'
            ].concat(msgLines(messages, 30)).concat([
              '',
              '——— 会失真的地方（务必先看再往仓库里提交）———',
              '· 复杂表格：实测 turndown 默认没有表格规则，<table> 被拆成一串普通段落（甲、乙 各占一段），表头／列对应关系／合并单元格全部丢失——不是「保留成 HTML」。要进仓库就从 Word 里把表格另存成 CSV，再用门户的「CSV 工具」读、用「MD 表格生成」出管道表。',
              '· 图片引用：选内嵌时 ![](data:image/…;base64,…) 的 URL 长到能占满整篇文件，Git 与编辑器都难受；选丢弃则图片在结果里没有一丝痕迹（连 alt 文字都不留，实测如此）。要进仓库就把图片另存成文件再手写相对路径。',
              '· 结构：套用了 Word 样式名才有对应映射，自定义样式（比如「小标题」）只会变成普通段落；上标下标、脚注尾注会变成 <sup>/<a> 之类的 HTML。',
              '· 内容：字号、颜色、字体、对齐、缩进、页边距、文本框、页眉页脚、SmartArt、图表、Word 公式（OMML）在 mammoth 这一层就没了，Markdown 拿不回来。',
              '· 修订：插入的文字当正文，删除的文字整段消失且不标注；批注实测被静默丢弃、连告警都没有。',
              '· 全部在浏览器里算，文件不上传。'
            ].join('\n'));
            info.textContent = L.join('\n');
            H.set(el, clip(md));
            H.download(el, fileName, blobOf);
            if (!md.trim()) {
              info.textContent += '\n\n⚠ Markdown 是空的：文档正文可能全是图片、文本框或不被 mammoth 识别的容器。';
            }
          })
          .catch(bad);
      });
      H.bindCopy(el, function () { return md || '' });
      H.download(el, fileName, blobOf);
    }
  });

  /* ---------- 3. LaTeX 公式预览 ---------- */
  // KaTeX 的 ParseError 带 position（0 基字符下标）与 rawMessage（不含定位尾巴的原文），行/列自己换算
  function lineCol(src, pos) {
    var lines = src.slice(0, Math.min(pos, src.length)).split('\n');
    return { line: lines.length, col: lines[lines.length - 1].length + 1 };
  }

  var KERR = [
    ['Undefined control sequence', '这个命令不在 KaTeX 内置集合里：外部宏包的命令（mhchem 的 \\ce、AMScd 的 CD 等）没打包，或者是拼写错了'],
    ['can be used only in display mode', '这个环境只能在独立公式里用：勾上「独立公式（displayMode）」再渲染一次'],
    ['Unexpected end of input', '表达式没闭合：少了一个 }，或 \\begin{…} 没配 \\end{…}，或命令的参数只写了一半'],
    ['Unexpected character', '数学模式不接受这个字符：中文要写进 \\text{…}，% # & _ { } 之类要转义'],
    ['Too many expansions', '宏展开次数超限：\\newcommand 里可能有递归，或公式过长'],
    ['Too many tab characters', '矩阵／数组环境里 & 的列数超过了列定义'],
    ['Misaligned', '矩阵／数组环境里 & 或 \\\\ 的位置跟列定义对不上'],
    ["Can't use function", '这个命令在当前模式（数学／文本）里不允许使用'],
    ['Missing \\left', '\\left 缺了配对的 \\right'],
    ['Missing ', '缺必需的定界符或参数（常见于 \\left 没配 \\right、\\frac 只给了半个参数）'],
    ['Expected ', '语法不完整：括号、参数或环境结束符少了一处'],
    ['Unicode text character', '数学模式里直接写了 Unicode 文字（中文），请包进 \\text{…}'],
    ['htmlExtension', '\\htmlClass／\\htmlId／\\htmlStyle 这类 HTML 扩展在未开启 trust 时不可用（本工具固定不开 trust）']
  ];

  function texErr(e, src) {
    var raw = (e && e.rawMessage) ? e.rawMessage : ((e && e.message) || String(e));
    var zh = null;
    for (var i = 0; i < KERR.length; i++) { if (raw.indexOf(KERR[i][0]) >= 0) { zh = KERR[i][1]; break } }
    if (!zh) zh = 'KaTeX 没往下解析：公式语法不在它支持的那个 LaTeX 子集里';
    var where = '', ctx = '';
    if (typeof e.position === 'number' && e.position >= 0) {
      var lc = lineCol(src, e.position);
      where = '第 ' + lc.line + ' 行第 ' + lc.col + ' 列' + (e.length > 1 ? '（起 ' + e.length + ' 个字符）' : '');
      ctx = src.split('\n')[lc.line - 1] || '';
    } else if (/\bat position (\d+)/.test(e.message || '')) {
      var p = parseInt(/at position (\d+)/.exec(e.message)[1], 10) - 1, lc2 = lineCol(src, p);
      where = '第 ' + lc2.line + ' 行第 ' + lc2.col + ' 列';
      ctx = src.split('\n')[lc2.line - 1] || '';
    }
    return {
      short: '公式解析失败' + (where ? '：' + where + '——' : '：') + zh,
      detail: [
        '✗ ' + '公式解析失败' + (where ? '（' + where + '）' : '（KaTeX 没给出位置）'),
        '说明      : ' + zh,
        '出错处    : ' + (ctx ? ctx.slice(0, 200) : '（KaTeX 没给出位置，报不到行列——整段公式都在这类错误里，比如环境用错了模式）'),
        'KaTeX 原文: ' + raw,
        '完整 message: ' + String((e && e.message) || '').replace(/[\u0332]/g, ''),
        '',
        '按说明改一下再点渲染；行号列号是按输入框里的原始文本算的， KaTeX 展开宏后的位置可能略有出入。'
      ].join('\n')
    };
  }

  var TEX_NOTE = [
    '',
    '——— 支持面（KaTeX 0.19.0 浏览器产物 + vendor/katex.min.css 实测）———',
    '· 稳的：分数／根号／上下标、希腊字母与常用关系运算符、\\sum \\int \\lim \\prod 带上下限、\\left( \\right] 定界、pmatrix／bmatrix／vmatrix／array／cases／aligned／align／gathered／substack、\\text{} 里放中文、\\newcommand 定义简单宏。',
    '· 不认的（实测报 Undefined control sequence）：\\ce{} 化学式（mhchem 没打包）、\\begin{CD}（AMScd 没打包）、\\require、\\matrix、\\parbox、\\class、\\cssId、\\unicode。要这些就得换完整的 MathJax 或自行打包扩展，本工具不宣称支持。',
    '· auto-render 也没打包：这里渲染的是「一整段公式」，不会在你粘进去的中文段落里自动识别 $…$。想整页带公式的文档，得另做分段处理。',
    '· \\includegraphics／\\href／\\url：KaTeX 认语法，但本工具不开 trust（不把公式里的 URL 变成能点的链接、不加载外部图片），它们只会显示成红色占位文字。这是安全取舍。',
    '· 排版依赖 CSS：第一次渲染会往 head 里注入一次 vendor/katex.min.css，字体按 CSS 里的相对路径从 vendor/katex-fonts/ 取 woff2（本地文件，不走 CDN）。字体没到位前公式会先用回退字体，看着偏宽或错位；浏览器取到 woff2 后自己重排，不用多点一次渲染。',
    '· 输出只有 HTML 层（output:\'html\'，节点带 aria-hidden）：复制出去能直接贴进任何 HTML，但不含 MathML，屏幕阅读器读不到公式结构；要无障碍得把 output 换成 htmlAndMathml。',
    '· 公式文本不上传，解析与渲染都在本地；出错时把 KaTeX 原文一起贴出来才方便定位。'
  ].join('\n');

  var KATEX_CSS = 'vendor/katex.min.css';
  // 样式表不在 HTML 里预挂（别的工具不渲染公式，没必要为它们拉这 25 KB），所以首次用时幂等地补一次
  function katexCss() {
    var links = document.querySelectorAll('link[rel="stylesheet"], link');
    for (var i = 0; i < links.length; i++) {
      var href = links[i].getAttribute('href') || '';
      if (/(^|\/)katex\.min\.css$/.test(href)) return false;
    }
    var l = document.createElement('link');
    l.rel = 'stylesheet';
    l.id = 'nex-katex-css';
    l.href = KATEX_CSS;
    document.head.appendChild(l);
    return true;
  }

  var SAMPLE_TEX = '\\sum_{i=1}^{n} i^2 = \\frac{n(n+1)(2n+1)}{6}';

  H.def('LaTeX 公式预览', '设计工具', 'TeX 转 KaTeX 渲染并给出生成的 HTML', '∑', {
    title: 'LaTeX 公式预览（KaTeX 0.19.0 · 本地渲染）',
    // 三个字段都要填到位（公式文本 + displayMode + 报错策略），所以走 sampleFill：
    // 用 samples 的话门户只灌 textarea，用户点渲染看到的是行内小公式，示例的展示效果差一半
    sampleFill: function (box) {
      // 门户的 fillSample 会整体 try/catch，但事件派发本身在个别 DOM 实现里会抛，
      // 这里逐个包一层：填了公式却没勾上 displayMode 也算一半骗人
      function fire(n, type) { try { n.dispatchEvent(new Event(type, { bubbles: true })) } catch (e) { } }
      var ta = box.querySelector('textarea.tool-in');
      if (ta) { ta.value = SAMPLE_TEX; fire(ta, 'input') }
      var cb = box.querySelector('#lp-dm');
      if (cb) { cb.checked = true; fire(cb, 'change') }
      var sel = box.querySelector('#lp-err');
      if (sel) { sel.value = 'throw'; fire(sel, 'change') }
    },
    mount: function (el) {
      el.innerHTML = '<textarea class="tool-in" rows="5" aria-label="TeX 公式" placeholder="只写公式本体，不要带 $ 或 \\( \\)：例如 \\frac{\\partial u}{\\partial t} + \\nabla\\cdot\\vec{F} = 0"></textarea>'
        + '<div class="tool-bar">'
        + '<label class="tool-lbl"><input type="checkbox" id="lp-dm" style="width:18px;height:18px;accent-color:#168cff"> 独立公式（displayMode：居中放大，\\[ … \\] 那种）</label>'
        + '<label class="tool-lbl">报错策略 <select class="tool-sel" id="lp-err"><option value="throw" selected>抛错（读中文定位）</option><option value="keep">容错继续</option></select></label>'
        + '<button class="primary tool-run">渲染</button><button class="tool-copy">复制 HTML</button></div>'
        + '<div id="lp-info" style="margin-top:14px;padding:12px 14px;border:1px solid #d7eaff;border-radius:12px;background:#f8fcff;font-size:12px;line-height:1.75;color:#12233d;white-space:pre-wrap;word-break:break-word"></div>'
        + '<div class="tool-out" id="lp-view" style="background:#fff;color:#111;padding:16px;white-space:normal;word-break:normal;font-family:inherit" aria-label="公式预览"></div>'
        + '<pre class="tool-out" aria-label="KaTeX 生成的 HTML"></pre>'
        + '<div id="lp-note" style="margin-top:12px;font-size:11px;line-height:1.7;color:#4a6690;white-space:pre-wrap">' + H.escHtml(TEX_NOTE) + '</div>';
      var view = el.querySelector('#lp-view'), info = el.querySelector('#lp-info'), out = el.querySelectorAll('.tool-out')[1], html = '';
      info.textContent = '输入 TeX 公式本体（不带 $ 包裹），点渲染。预览框是 KaTeX 排出来的效果，下面的框是它生成的 HTML 源码，复制按钮拿的就是这段源码。'
        + '\n首次渲染会加载 KaTeX（约 267 KB JS + 25 KB CSS，都在 vendor 下）并按需取本地字体。';

      // 所有失败都从这一个出口走：预览框给中文结论，源码框给可报障的原文，info 不留着上次的统计误导人
      function bad(e, tex, modeLine) {
        html = '';
        var t = (e && e.rawMessage) ? texErr(e, tex) : { short: H.errText(e), detail: '✗ ' + H.errText(e) + '\n（异常类型：' + ((e && e.name) || 'Error') + '）' };
        view.textContent = '✗ ' + t.short;
        out.textContent = t.detail;
        info.textContent = (modeLine ? modeLine + '\n' : '') + '结果      : 没有产出可用 HTML（原因见预览框，原文错误串在下方源码框里）';
        return null;
      }

      function render() {
        var tex = el.querySelector('.tool-in').value || '';
        var dm = el.querySelector('#lp-dm').checked, strict = el.querySelector('#lp-err').value === 'throw';
        var modeLine = '模式      : ' + (dm ? '独立公式（displayMode）' : '行内公式') + ' · 报错策略：' + (strict ? '抛错' : '容错继续');
        html = '';
        if (!tex.trim()) return bad(new Error('公式是空的：先写 TeX，或点「填入示例」'), tex, modeLine);
        if (tex.length > 20000) return bad(new Error('公式过长（' + num(tex.length) + ' 字符）：这个工具用来验单个公式，整篇文档请拆分后再贴'), tex, modeLine);
        return H.need('vendor/katex.min.js', 'katex').then(function (k) {
          var katex = k || window.katex;
          if (!katex || typeof katex.renderToString !== 'function') throw new Error('KaTeX 没挂上来（vendor/katex.min.js 缺全局 katex），请确认文件在位');
          var injected = katexCss();
          var warns = [];
          var opts = {
            displayMode: dm,
            throwOnError: strict,
            output: 'html',
            // 显式写出错误色：容错模式下 KaTeX 不抛异常，只能靠这个颜色把它没认出来的片段找出来告诉用户
            errorColor: '#cc0000',
            // strict 传函数：KaTeX 的兼容性提示不再刷到控制台，而是收进来看见
            strict: function (code, message) { warns.push('[' + code + '] ' + message); return 'ignore' }
          };
          var res = { html: '', err: null };
          try { res.html = katex.renderToString(tex, opts) } catch (e) { res.err = e }
          var L = ['KaTeX      : v' + (katex.version || '未知') + ' · output:html（无 MathML）' + (injected ? ' · 本次注入样式表' : ' · 样式表已在位'), modeLine];

          if (res.err) return bad(res.err, tex, L.join('\n'));
          html = res.html;
          // 容错模式的两类“没成”：整段被判失败时 KaTeX 塞一个 katex-error 节点；单个命令不认时只把那段标红
          var soft = /class="katex-error"[^>]*title="([^"]*)"/.exec(html);
          var reds = (html.match(/color:#cc0000/gi) || []).length + (html.match(/class="[^"]*katex-error/g) || []).length;
          if (soft || reds) {
            var head = (strict ? '✗ 抛错模式也没拦住它：KaTeX 没抛异常，但公式里有片段没能排出来。' : '✗ 容错模式：这段公式并没有全排出来。');
            if (soft) {
              head += '\n' + (soft[1] || '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#x?27;?/g, "'").replace(/^KaTeX parse error:\s*/, '');
            } else {
              head += '\n输出里有 ' + reds + ' 个标红 span（一段未识别命令常常是嵌套的两层，所以这是个线索不是片段数）：要么是 KaTeX 不认的命令（\\ce、\\begin{CD} 这类外部宏包），要么是它拒绝信任的 \\includegraphics / \\href / \\url（本工具不开 trust）。红字都是原文照抄，不是排版结果。';
            }
            view.innerHTML = '<div style="color:#b00020;font:12px/1.7 ui-monospace,Menlo,Consolas,monospace;white-space:pre-wrap">' + H.escHtml(head) + '</div><hr style="margin:10px 0;border:0;border-top:1px solid #eee">'
              + '<div style="color:#111">' + html + '</div>';
          } else {
            view.innerHTML = html;
          }
          out.textContent = clip(html);
          info.textContent = L.concat([
            'HTML      : ' + num(html.length) + ' 字符（源码见下方框；复制按钮给完整内容，不受显示截断影响）',
            soft ? '标红片段  : 1 处（KaTeX 输出了 katex-error 节点，内容就是原文红字）'
              : reds ? '标红 span   : ' + reds + ' 个（不认的命令，或不被信任的 \\includegraphics/\\href/\\url；红字是原文不是排版结果）' : '标红片段  : 无',
            warns.length ? '兼容提示  : ' + warns.length + ' 条（strict 已接管，不刷控制台）\n  ' + warns.slice(0, 8).join('\n  ') + (warns.length > 8 ? '\n  …其余 ' + (warns.length - 8) + ' 条省略' : '') : '兼容提示  : 无'
          ]).join('\n');
        }).catch(function (e) { return bad(e, tex, modeLine) });
      }

      H.bind(el, render);
      H.bindCopy(el, function () { return html });
    }
  });
})();
