/* NexTools 门户 · 设计工具 · ASCII 艺术字（figlet 6 种字体，本地渲染，零外网）
 *
 * 依赖只在点「生成」时按需加载：
 *   /vendor/figlet/figlet.mjs（figlet 1.9.4，浏览器 ESM，MIT）
 *   /vendor/figlet/fonts/{Standard,Big,Slant,Doom,Banner3-D,Small}.flf
 * 字体只覆盖 ASCII/Latin：中文等 CJK 字符没有字形，会在结果里被丢弃/替换，
 * 这里提前给出提示，并把能渲染的 ASCII 部分照常输出。
 */
(function () {
  var H = window.__nexH;
  if (!H || !H.def) return;

  var FONTS = ['Standard', 'Big', 'Slant', 'Doom', 'Banner3-D', 'Small'];
  var FONT_DIR = '/vendor/figlet/fonts';
  var CJK = /[\u2E80-\u2EFF\u3000-\u303F\u3040-\u30FF\u3400-\u4DBF\u4E00-\u9FFF\uAC00-\uD7AF\uF900-\uFAFF\uFE30-\uFE4F\uFF00-\uFFEF]/;
  var CJK_HINT = 'figlet 字体不含中文字形，中文会被替换或丢弃；要做中文大字请用『文本转图片』';

  // 模块级缓存：库只 import 一次，字体由 figlet 自己按需 fetch 后缓存
  var figlet = null;
  var figletPromise = null;

  function loadFiglet() {
    if (figlet) return Promise.resolve(figlet);
    if (figletPromise) return figletPromise;
    figletPromise = import('/vendor/figlet/figlet.mjs').then(function (mod) {
      var fig = mod && (mod.default || mod);
      if (!fig || typeof fig.text !== 'function' || typeof fig.defaults !== 'function') {
        throw new Error('模块没有导出可用的 figlet 实例');
      }
      fig.defaults({ fontPath: FONT_DIR, fetchFontIfMissing: true });
      figlet = fig;
      return fig;
    }).catch(function (e) {
      figletPromise = null;
      throw new Error('figlet 运行库加载失败（/vendor/figlet/figlet.mjs 缺失或非 200）：' + ((e && e.message) || e));
    });
    return figletPromise;
  }

  // figlet 的 loadFont 只抛 “Network response was not ok: 404” / “Failed to fetch”，
  // 用户看不出是哪个文件，这里统一补上完整路径和下一步。
  function fontError(e, font) {
    var msg = (e && e.message) ? String(e.message) : String(e || '');
    if (/Network response was not ok|Failed to fetch|NetworkError|Load failed|404/i.test(msg)) {
      return '字体文件加载失败：' + FONT_DIR + '/' + font + '.flf 缺失或非 200（HTTP 响应异常）。请检查静态服务器上的字体文件，或换一种字体再试';
    }
    if (/Invalid font|missing header|cannot be parsed|parse/i.test(msg)) {
      return '字体文件无法解析：' + FONT_DIR + '/' + font + '.flf 内容不完整或格式不对，请重新部署 figlet 原始 .flf 文件';
    }
    return '字体 ' + font + ' 渲染失败：' + msg;
  }

  function hasCJK(s) { return CJK.test(s) }

  H.def('ASCII 艺术字', '设计工具', 'figlet 6 种字体把文字变成 ASCII 艺术字，本地渲染可复制/下载', '▛', {
    title: 'ASCII 艺术字（figlet · 6 种字体）',
    sample: 'NexTools',
    mount: function (el) {
      el.innerHTML = '<style>html.dark .aa-warn{background:#2a2312!important;border-color:#6b5620!important;color:#f0d38a!important}html.dark .aa-status{color:#9fb4cf!important}</style>'
        + '<div class="tool-bar">'
        + '<label class="tool-lbl" style="flex:1 1 260px">文本 <input class="tool-in aa-text" type="text" maxlength="80" value="" autocomplete="off" spellcheck="false" placeholder="输入英文、数字或符号（最多 80 字符）" aria-label="要转换的文本"></label>'
        + '</div>'
        + '<div class="tool-bar">'
        + '<label class="tool-lbl">字体 <select class="tool-sel aa-font" aria-label="figlet 字体">'
        + FONTS.map(function (f) { return '<option value="' + f + '">' + f + '</option>' }).join('')
        + '</select></label>'
        + '<label class="tool-lbl">宽度 <select class="tool-sel aa-width" aria-label="输出宽度">'
        + '<option value="80">80 列</option><option value="120">120 列</option><option value="-1">不换行</option>'
        + '</select></label>'
        + '<button class="primary tool-run" type="button">生成</button>'
        + '<button class="tool-copy" type="button">复制</button>'
        + '<button class="tool-dl" type="button">下载 .txt</button>'
        + '</div>'
        + '<div class="aa-warn" role="status" style="display:none;margin-top:10px;padding:8px 10px;border:1px solid #f0c36d;border-radius:8px;background:#fff8e6;color:#7a5200;font-size:12px;line-height:1.6"></div>'
        + '<pre class="tool-out" tabindex="0" aria-label="ASCII 艺术字结果" style="white-space:pre;word-break:normal;overflow:auto;line-height:1.15"></pre>'
        + '<div class="aa-status" role="status" style="margin-top:8px;min-height:1.2em;font-size:12px;color:inherit;opacity:.72"></div>';

      var $text = el.querySelector('.aa-text');
      var $font = el.querySelector('.aa-font');
      var $width = el.querySelector('.aa-width');
      var $run = el.querySelector('.tool-run');
      var $copy = el.querySelector('.tool-copy');
      var $dl = el.querySelector('.tool-dl');
      var $warn = el.querySelector('.aa-warn');
      var $out = el.querySelector('.tool-out');
      var $status = el.querySelector('.aa-status');

      var lastArt = '';
      var busy = false;

      function status(msg) { $status.textContent = msg || '' }
      function showWarn(on) {
        $warn.style.display = on ? 'block' : 'none';
        $warn.textContent = on ? '⚠ 提示：' + CJK_HINT + '。已尽量保留其中可渲染的 ASCII 部分。' : '';
      }
      function fail(msg) {
        lastArt = '';
        $out.textContent = '✗ ' + msg;
      }
      // 复制失败时把结果选中，用户可直接 Ctrl/Cmd+C
      function selectOut() {
        try {
          var range = document.createRange();
          range.selectNodeContents($out);
          var sel = window.getSelection();
          sel.removeAllRanges();
          sel.addRange(range);
          $out.focus();
        } catch (e) { /* 选区不可用就算了，提示里已给出按键说明 */ }
      }

      async function run() {
        if (busy) return;
        var text = $text.value;
        var font = $font.value;
        var width = Number($width.value);
        if (!text || !text.trim()) {
          showWarn(false);
          fail('请先输入要转换的文本（英文、数字或符号；中文没有 figlet 字形）。');
          $text.focus();
          return;
        }
        var cjk = hasCJK(text);
        showWarn(cjk);
        status('');
        busy = true;
        $run.disabled = true;
        $run.textContent = '生成中…';
        $out.textContent = '正在加载 figlet 与字体（首次约 37 KB + 字体文件）…';
        try {
          var fig = await loadFiglet();
          var art;
          try {
            art = await fig.text(text, { font: font, width: width, horizontalLayout: 'default' });
          } catch (e) {
            throw new Error(fontError(e, font));
          }
          art = art == null ? '' : String(art);
          if (!art.replace(/\s/g, '')) {
            throw new Error('生成结果为空或只有空白：文本里可能全是中文/特殊符号（figlet 只有拉丁字形）。请缩短文本、换用 Standard 字体，或把宽度改为 120 列 /「不换行」再试；中文请改用『文本转图片』');
          }
          lastArt = art;
          $out.textContent = art;
          status('已生成：' + FONTS.length + ' 种字体可选，宽度 ' + (width > 0 ? width + ' 列' : '不换行') + '；输出 ' + art.split('\n').length + ' 行。');
        } catch (e) {
          fail((e && e.message) ? e.message : String(e));
        } finally {
          busy = false;
          $run.disabled = false;
          $run.textContent = '生成';
        }
      }

      $run.addEventListener('click', run);
      $text.addEventListener('keydown', function (e) {
        if (e.key === 'Enter') { e.preventDefault(); run(); }
      });

      $copy.addEventListener('click', function () {
        if (!lastArt) { status('还没有可复制的结果，请先点「生成」。'); return; }
        if (!navigator.clipboard || !navigator.clipboard.writeText) {
          selectOut();
          status('当前浏览器不提供剪贴板 API（需要 HTTPS 或 localhost）：结果已选中，请按 Ctrl/Cmd+C 复制。');
          return;
        }
        navigator.clipboard.writeText(lastArt).then(function () {
          status('已复制 ' + lastArt.length + ' 个字符。');
        }, function () {
          selectOut();
          status('复制失败（浏览器拒绝了剪贴板写入）：结果已选中，请按 Ctrl/Cmd+C 手动复制。');
        });
      });

      $dl.addEventListener('click', function () {
        if (!lastArt) { status('还没有可下载的结果，请先点「生成」。'); return; }
        try {
          var blob = new Blob([lastArt], { type: 'text/plain;charset=utf-8' });
          var url = URL.createObjectURL(blob);
          var a = document.createElement('a');
          a.href = url;
          a.download = 'ascii-art.txt';
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
          setTimeout(function () { URL.revokeObjectURL(url) }, 3000);
          status('已下载 ascii-art.txt（' + lastArt.length + ' 个字符）。');
        } catch (e) {
          status('下载失败：' + ((e && e.message) || e) + '；请改用「复制」再粘贴到文本文件。');
        }
      });

      showWarn(false);
    }
  });
})();
