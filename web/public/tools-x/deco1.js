/* NexTools 门户 · 分组 deco1（设计工具）
 * 零依赖、零外链：ES5, (function(){})(), H.def 注册，中文三层错误文案
 */
(function () {
  var H = (window.__nexH || {});
  if (!H.def) return;

  function sec(t) { return '【' + t + '】' }
  function L(k, v) { return '  ' + k + ': ' + v }
  function clip(s, n) { s = String(s == null ? '' : s); return s.length > n ? s.slice(0, n) + '…' : s }
  function err3(e, layer, note) {
    // 三层：层号 + 原因 + 建议（中文）
    var msg = e && e.message ? String(e.message) : String(e || '');
    return '第 ' + layer + ' 层失败：' + msg + (note ? ' → ' + note : '');
  }

  // ── Unicode 装饰映射表（内嵌，不引入第三方字体/CDN）────────────────
  var DECOCODES = {
    // 花体/手写体（Mathematical Alphanumeric Symbols）
    fraktur: {
      a: '\uD835\uDD38', b: '\uD835\uDD39', c: '\uD835\uDD3A', d: '\uD835\uDD3B', e: '\uD835\uDD3C',
      f: '\uD835\uDD3D', g: '\uD835\uDD3E', h: '\uD835\uDD3F', i: '\uD835\uDD40', j: '\uD835\uDD41',
      k: '\uD835\uDD42', l: '\uD835\uDD43', m: '\uD835\uDD44', n: '\uD835\uDD45', o: '\uD835\uDD46',
      p: '\uD835\uDD47', q: '\uD835\uDD48', r: '\uD835\uDD49', s: '\uD835\uDD4A', t: '\uD835\uDD4B',
      u: '\uD835\uDD4C', v: '\uD835\uDD4D', w: '\uD835\uDD4E', x: '\uD835\uDD4F', y: '\uD835\uDD50', z: '\uD835\uDD51',
      A: '\uD835\uDD04', B: '\uD835\uDD05', C: '\uD835\uDD06', D: '\uD835\uDD07', E: '\uD835\uDD08',
      F: '\uD835\uDD09', G: '\uD835\uDD0A', H: '\uD835\uDD0B', I: '\uD835\uDD0C', J: '\uD835\uDD0D',
      K: '\uD835\uDD0E', L: '\uD835\uDD0F', M: '\uD835\uDD10', N: '\uD835\uDD11', O: '\uD835\uDD12',
      P: '\uD835\uDD13', Q: '\uD835\uDD14', R: '\uD835\uDD15', S: '\uD835\uDD16', T: '\uD835\uDD17',
      U: '\uD835\uDD18', V: '\uD835\uDD19', W: '\uD835\uDD1A', X: '\uD835\uDD1B', Y: '\uD835\uDD1C', Z: '\uD835\uDD1D'
    },
    // 双画线（Blackletter）
    blackletter: {
      a: '\uD835\uDC9C', b: '\uD835\uDC9D', c: '\uD835\uDC9E', d: '\uD835\uDC9F', e: '\uD835\uDCA0',
      f: '\uD835\uDCA1', g: '\uD835\uDCA2', h: '\uD835\uDCA3', i: '\uD835\uDCA4', j: '\uD835\uDCA5',
      k: '\uD835\uDCA6', l: '\uD835\uDCA7', m: '\uD835\uDCA8', n: '\uD835\uDCA9', o: '\uD835\uDCAA',
      p: '\uD835\uDCAB', q: '\uD835\uDCAC', r: '\uD835\uDCAD', s: '\uD835\uDCAE', t: '\uD835\uDCAF',
      u: '\uD835\uDCB0', v: '\uD835\uDCB1', w: '\uD835\uDCB2', x: '\uD835\uDCB3', y: '\uD835\uDCB4', z: '\uD835\uDCB5',
      A: '\uD835\uDC68', B: '\uD835\uDC69', C: '\uD835\uDC6A', D: '\uD835\uDC6B', E: '\uD835\uDC6C',
      F: '\uD835\uDC6D', G: '\uD835\uDC6E', H: '\uD835\uDC6F', I: '\uD835\uDC70', J: '\uD835\uDC71',
      K: '\uD835\uDC72', L: '\uD835\uDC73', M: '\uD835\uDC74', N: '\uD835\uDC75', O: '\uD835\uDC76',
      P: '\uD835\uDC77', Q: '\uD835\uDC78', R: '\uD835\uDC79', S: '\uD835\uDC7A', T: '\uD835\uDC7B',
      U: '\uD835\uDC7C', V: '\uD835\uDC7D', W: '\uD835\uDC7E', X: '\uD835\uDC7F', Y: '\uD835\uDC80', Z: '\uD835\uDC81'
    },
    // 圆圈字符（ circled）
    circled: {
      a: '\u24B6', b: '\u24B7', c: '\u24B8', d: '\u24B9', e: '\u24BA', f: '\u24BB', g: '\u24BC', h: '\u24BD', i: '\u24BE', j: '\u24BF',
      k: '\u24C0', l: '\u24C1', m: '\u24C2', n: '\u24C3', o: '\u24C4', p: '\u24C5', q: '\u24C6', r: '\u24C7', s: '\u24C8', t: '\u24C9',
      u: '\u24CA', v: '\u24CB', w: '\u24CC', x: '\u24CD', y: '\u24CE', z: '\u24CF',
      A: '\u24B6', B: '\u24B7', C: '\u24B8', D: '\u24B9', E: '\u24BA', F: '\u24BB', G: '\u24BC', H: '\u24BD', I: '\u24BE', J: '\u24BF',
      K: '\u24C0', L: '\u24C1', M: '\u24C2', N: '\u24C3', O: '\u24C4', P: '\u24C5', Q: '\u24C6', R: '\u24C7', S: '\u24C8', T: '\u24C9',
      U: '\u24CA', V: '\u24CB', W: '\u24CC', X: '\u24CD', Y: '\u24CE', Z: '\u24CF'
    },
    // 上标数字与字母（Superscripts）
    superscript: {
      '0': '\u2070', '1': '\u00B9', '2': '\u00B2', '3': '\u00B3', '4': '\u2074', '5': '\u2075',
      '6': '\u2076', '7': '\u2077', '8': '\u2078', '9': '\u2079', '+': '\u207A', '-': '\u207B',
      'a': '\u1D62', 'b': '\u1D63', 'e': '\u1D64', 'h': '\u1D65', 'k': '\u1D66', 'm': '\u1D67', 'n': '\u1D68', 'o': '\u1D69'
    },
    // 下标数字
    subscript: {
      '0': '\u2080', '1': '\u2081', '2': '\u2082', '3': '\u2083', '4': '\u2084', '5': '\u2085',
      '6': '\u2086', '7': '\u2087', '8': '\u2088', '9': '\u2089'
    },
    // 放大圈字符（Fullwidth Circled）
    fullcircled: {
      A: '\uFF21', B: '\uFF22', C: '\uFF23', D: '\uFF24', E: '\uFF25', F: '\uFF26', G: '\uFF27', H: '\uFF28', I: '\uFF29', J: '\uFF2A',
      K: '\uFF2B', L: '\uFF2C', M: '\uFF2D', N: '\uFF2E', O: '\uFF2F', P: '\uFF30', Q: '\uFF31', R: '\uFF32', S: '\uFF33', T: '\uFF34',
      U: '\uFF35', V: '\uFF36', W: '\uFF37', X: '\uFF38', Y: '\uFF39', Z: '\uFF3A'
    },
    // 空心圆圈（Parenthesized）
    parenthesized: {
      '0': '\u2460', '1': '\u2461', '2': '\u2462', '3': '\u2463', '4': '\u2464', '5': '\u2465',
      '6': '\u2466', '7': '\u2467', '8': '\u2468', '9': '\u2469',
      A: '\u24DE', B: '\u24DF', C: '\u24E0', D: '\u24E1', E: '\u24E2', F: '\u24E3', G: '\u24E4', H: '\u24E5', I: '\u24E6', J: '\u24E7',
      K: '\u24E8', L: '\u24E9', M: '\u24EA', N: '\u24EB', O: '\u24EC', P: '\u24ED', Q: '\u24EE', R: '\u24EF', S: '\u24F0', T: '\u24F1',
      U: '\u24F2', V: '\u24F3', W: '\u24F4', X: '\u24F5', Y: '\u24F6', Z: '\u24F7'
    }
  };

  function toDecorated(text, style) {
    var map = DECOCODES[style];
    if (!map) return text;
    return text.split('').map(function (ch) {
      var lower = ch.toLowerCase();
      if (map[ch]) return map[ch]; // exact match
      if (map[lower]) return map[lower]; // lowercase fallback
      return ch;
    }).join('');
  }

  // ── 多工具界面 ────────────────────────────────────────────────
  H.def('Unicode 装饰', '设计工具', '花体文本/上下标混合/圈字符等，内嵌字符映射表，零外联', '✒️', {
    title: 'Unicode 装饰（花体、上下标、圈字符 · 纯前端字符映射）',
    samples: ['Hello World', 'H2O + CO2 = H2SO4'],
    sampleSel: ['花体文本', '上下标混合', '圈字符'],
    sample: '输入普通文本后选择样式转换；支持复制与下载 UTF-8 文本\n示例输入："Hello World" 或 "H2O + CO2 = H2SO4"',
    mount: function (el) {
      el.innerHTML = '<label class="tool-lbl">原始文本 <textarea class="tool-in" id="dcText" rows="4" placeholder="输入要装饰的文本..." aria-label="原始文本"></textarea></label>'
        + '<label class="tool-lbl">装饰样式 <select class="tool-sel" id="dcStyle" aria-label="装饰样式">'
        + Object.keys(DECOCODES).map(function (k) { return '<option value="' + k + '">' + k.charAt(0).toUpperCase() + k.slice(1) + '</option>' }).join('')
        + '</select></label>'
        + '<div class="tool-bar"><button class="primary tool-run" id="dcRun">转换</button><button class="tool-copy">复制结果</button><button class="tool-dl">下载 .txt</button></div>'
        + '<pre class="tool-out" aria-label="装饰结果"></pre>';

      var lastText = '';

      function transform() {
        var input = (el.querySelector('#dcText').value || '').trim();
        var style = el.querySelector('#dcStyle').value;
        if (!input) throw new Error('第 1 层参数缺失：原始文本不能为空');
        if (!DECOCODES[style]) throw new Error('第 2 层样式未找到：「' + style + '」不在内置字符映射表中');
        try {
          lastText = toDecorated(input, style);
        } catch (e) {
          throw new Error(err3(e, 3, '字符映射过程出错'));
        }
        return lastText;
      }

      el.querySelector('#dcRun').addEventListener('click', function () {
        try {
          var result = transform();
          H.set(el, '【' + el.querySelector('#dcStyle').options[el.querySelector('#dcStyle').selectedIndex].text + '】\n' + result);
        } catch (e) { H.set(el, '✗ ' + H.errText(e)); }
      });

      H.bindCopy(el, function () {
        if (!lastText) throw new Error('还没有结果：请先点击“转换”');
        return lastText;
      });
      H.download(el, 'decorated-text.txt', function () {
        if (!lastText) throw new Error('还没有结果：请先点击“转换”');
        return lastText;
      });
    }
  });
})();
