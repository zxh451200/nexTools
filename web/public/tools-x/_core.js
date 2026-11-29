/* NexTools 门户 · 工具分组公共层
 * 本文件在 tools.html 的主脚本之前同步执行，只提供注册与工具函数，不依赖主脚本的任何变量。
 * 分组文件（encode/text/dev/calc）统一用 window.__nexH.def(...) 注册，避免各文件重复样板。 */
(function () {
  var R = (window.__nexPre = window.__nexPre || {});
  var ROWS = (window.__nexRows = window.__nexRows || []);

  var TONES = {
    'AI 工具': 'blue', '图像处理': 'green', '文档处理': 'pink', '音视频处理': 'violet',
    '开发工具': 'blue', '计算转换': 'orange', '设计工具': 'green', '办公工具': 'pink', '生活工具': 'orange'
  };

  // 行数据第 6 位（后端 id）留空：后台 /portal/tools 收录同名工具后才接管计数，防止计数串到别的工具上
  function def(name, cat, desc, icon, definition) {
    ROWS.push([name, cat, desc, icon, TONES[cat] || 'blue', '']);
    definition.title = definition.title || name;
    R[name] = definition;
  }

  var te = new TextEncoder();
  function bytes(s) { return te.encode(s) }
  function text(b) { return new TextDecoder('utf-8', { fatal: false }).decode(b) }
  function hx(u8) { var s = ''; for (var i = 0; i < u8.length; i++) s += u8[i].toString(16).padStart(2, '0'); return s }
  function unhx(s) {
    s = s.replace(/[^0-9a-fA-F]/g, '');
    if (s.length % 2) throw new Error('十六进制长度需为偶数');
    var out = new Uint8Array(s.length / 2);
    for (var i = 0; i < out.length; i++) out[i] = parseInt(s.substr(i * 2, 2), 16);
    return out
  }
  function b64(u8) { var s = ''; for (var i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s) }
  function unb64(str) {
    var bin = atob(str.replace(/\s/g, '')), u8 = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
    return u8
  }
  function randBytes(n) {
    var u8 = new Uint8Array(n);
    (window.crypto || {}).getRandomValues ? crypto.getRandomValues(u8) : (function () { for (var i = 0; i < n; i++) u8[i] = Math.floor(Math.random() * 256) })();
    return u8
  }

  // 区分两种失败：非安全上下文（http 域名）浏览器根本不暴露 subtle；以及老浏览器缺算法
  function subtle() {
    if (!(window.crypto && crypto.subtle)) {
      if (window.isSecureContext === false) throw new Error('当前是 http 非安全上下文，浏览器未开放 WebCrypto；请用 https 或 localhost 访问');
      throw new Error('当前浏览器不提供 WebCrypto（crypto.subtle），请换现代浏览器');
    }
    return crypto.subtle
  }

  function out(el) { return el.querySelector('.tool-out') }
  function set(el, s) { out(el).textContent = s == null ? '' : String(s) }
  // 浏览器抛的 DOMException 只有英文名（EncodingError / NotAllowedError…），直接贴出来用户读不懂。
  // 这里统一转成「结论 → 下一步动作 → 浏览器原文」三层，各分组与内联工具共用同一个口径。
  var BERR = {
    EncodingError: '浏览器解不开这段媒体：容器或编码不受支持，或文件里没有需要的轨道。先用系统播放器确认能播，或转成 44.1 kHz WAV / H.264 MP4 再试',
    NotSupportedError: '浏览器不支持这个操作或编码（HEVC、MKV、私有监控流常见）。换个浏览器或先转码',
    NotAllowedError: '浏览器拒绝了该权限（摄像头／麦克风／剪贴板），或页面不在 HTTPS／localhost 安全上下文里',
    InvalidStateError: '元素还没准备好：等它读出媒体信息后再点一次',
    AbortError: '操作被打断（多半是中途换了文件或元素重新加载），重新选择文件再试',
    NetworkError: '读取数据失败：文件可能已被移动、损坏，或一次给太大',
    DataCloneError: '数据无法交给浏览器处理，请换个文件或缩小范围'
  };
  // 第三方库（JSZip / exifr / pdf.js / pdf-lib）抛的也是英文原文，这里按关键字翻成「结论＋下一步」，
  // 保留原文放在括号里，便于报障时对照。
  var BMSG = [
    ['end of central directory', '这不是 zip 容器：.xlsx／.pptx／.docx 本质是 zip 打包，请确认文件没被改名、没下载残缺'],
    ['Unknown file format', '读不到元数据：exifr 只解析 JPEG／TIFF／HEIC 的 EXIF 段，PNG／BMP／WebP／音频里没有 EXIF'],
    ['No PDF header found', '这不是 PDF：文件头缺 %PDF-，可能被改名、截断或换过容器'],
    ['Invalid page request', 'PDF 页码请求越界，请缩小页范围后重试'],
    ['Invalid canvas size', '画布超出浏览器上限，请缩小尺寸或减少格子'],
    ['Failed to fetch', '请求没发出去：后端没起、跨域或被浏览器拦截'],
    ['WinAnsi cannot encode', '内置 PDF 标准字体只有 WinAnsi 字形，中日韩字符画不出来']
  ];
  function errText(e) {
    var n = e && e.name, msg = (e && e.message) || String(e);
    if (BERR[n]) return BERR[n] + '（浏览器原文：' + msg + '）';
    for (var i = 0; i < BMSG.length; i++) {
      if (msg.indexOf(BMSG[i][0]) >= 0) return BMSG[i][1] + '（库原文：' + msg.slice(0, 120) + '）';
    }
    return msg;
  }
  function fail(el, e) { set(el, '✗ ' + errText(e)) }

  // 绑主按钮：同步抛错与异步 reject 都转成可读输出，绝不让异常穿透到控制台
  function bind(el, fn) {
    var btn = el.querySelector('.tool-run');
    if (!btn) return;
    btn.onclick = function () {
      try {
        var r = fn(el);
        if (r && typeof r.then === 'function') r.then(function () { }, function (e) { fail(el, e) });
      } catch (e) { fail(el, e) }
    };
  }

  function bindCopy(el, getText) {
    var cp = el.querySelector('.tool-copy');
    if (!cp) return;
    cp.onclick = function () {
      var s = getText ? getText() : out(el).textContent || '';
      if (!s) { toast('还没有结果'); return }
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(s).then(function () { toast('已复制') }, function () { legacyCopy(el, s) });
      } else legacyCopy(el, s);
    };
  }

  function legacyCopy(el, s) {
    var ta = document.createElement('textarea');
    ta.value = s; ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select();
    try { document.execCommand('copy'); toast('已复制') } catch (e) { toast('复制失败，请手动选中') }
    document.body.removeChild(ta);
  }

  function download(el, filename, make) {
    var b = el.querySelector('.tool-dl');
    if (!b) return;
    b.onclick = function () {
      try {
        var r = make();
        var blob = r instanceof Blob ? r : new Blob([r], { type: 'text/plain;charset=utf-8' });
        var u = URL.createObjectURL(blob);
        var a = document.createElement('a'); a.href = u; a.download = filename; a.click();
        setTimeout(function () { URL.revokeObjectURL(u) }, 3000);
      } catch (e) { fail(el, e) }
    };
  }

  // 懒加载依赖 + 一次性提示，分组文件不必各自处理「库未加载」
  function need(url, globalName) {
    return loadVendor(url, globalName).catch(function (e) { throw new Error((e && e.message) || '依赖加载失败') });
  }

  window.__nexH = {
    def: def, bytes: bytes, text: text, hx: hx, unhx: unhx, b64: b64, unb64: unb64, randBytes: randBytes,
    subtle: subtle, set: set, bind: bind, bindCopy: bindCopy, download: download, need: need, escHtml: escHtml, errText: errText
  };

  function escHtml(s) {
    return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] });
  }
})();
