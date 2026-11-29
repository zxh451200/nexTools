/* NexTools 门户 · 分组「条形码扩展」（TOOLS.md ㉚）：Code 93 / Code 11 / POSTNET·Plessey / MaxiCode
 * 全部走 vendor/bwip-js.min.js（bwip-js 4.11.4，内嵌 BWIPP 2026-05-28，均 MIT）→ 全局 bwipjs。
 * 下面这些结论不是照抄文档，是 2026-10-19 拿打包产物离线跑同一段 toCanvas 代码实测出来的，
 * 每条都写进了对应工具的「能力边界」，用户看到的口径与代码行为一致：
 *   1) 这个浏览器构建里 toCanvas 同步出图、不返回 Promise → 一律 Promise.resolve(...) 包一层再往下接；
 *   2) 绝不传 columns/rows/version 之类尺寸参数（BWIPP 在 pdf417 + columns:1 上会长时间不返回，把标签页钉死）；
 *   3) 这个构建里根本没有 margin 选项（全文 0 命中，写了也无效），白边只能用 padding，
 *      且实际像素 = padding × 对应方向缩放（FixupOptions 里 paddingleft×scaleX / paddingtop×scaleY）；
 *   4) BWIPP 的 code93 默认 includecheck=false，不补 C/K 两位校验 → 要标准 Code 93 必须显式传 true；
 *   5) code11 校验位数由数据长度决定（≤9 位补 1 个 C，≥10 位补 C+K），没有「手动指定 I/S」的选项，
 *      包里只有 includecheck 这个开关（symbolList 明写 code11 opts = includetext includecheck includecheckintext）；
 *   6) postnet 只收 5/9/11 位数字（末位校验由库补），plessey 收 0-9 与 A-F 且固定附两位 CRC（包里名字就是 Plessey UK）；
 *   7) maxicode 的 mode 可给 2-6，不给则自动（≤77 字符取 mode 5，78-93 取 mode 4，≥94 报太长）；
 *      mode 2/3 是邮政报文，必须按「邮编 / 国家码 3 位 / 服务等级 3 位 / 正文」给，库内部用 GS(0x1D) 分段。
 * 另外每次都传 sizelimit：尺寸超限由库先抛「Image size over limit」，不至于把画布拉到浏览器画不动。
 */
(function () {
  var H = window.__nexH;
  if (!H) return;

  var fmtSize = function (b) { return b >= 1048576 ? (b / 1048576).toFixed(2) + ' MB' : b >= 1024 ? (b / 1024).toFixed(1) + ' KB' : Math.round(b) + ' B' };
  var GS = '\u001d';                 // BWIPP 给 maxicode mode 2/3 分段用的分组分隔符（0x1D）
  var SIZE_LIMIT = 3000000, MAX_1D = 500;
  var DEPS = '依赖    : bwip-js 4.11.4（MIT，内嵌 BWIPP 2026-05-28 同为 MIT），首次生成需载入约 1.1 MB，之后走浏览器缓存。';
  var NOHANG = '本版没有「指定列数/行数/版本」这类旋钮：实测 BWIPP 在 pdf417 + columns:1 这种不合理组合下会长时间不返回，'
    + '整个标签页被同步循环钉死，await 也拦不住。尺寸一律交给编码器自己算，安全得多。';

  // 「结论 → 下一步 → 库原文」三层；键名用的是实测到的 bwipp.* 错误名，不是猜的
  var ERRS = [
    [/code93BadCharacter/i, 'Code 93 的字符集只有数字、大写字母、空格和 - . $ / +，内容里有它不接受的字符',
      '把字母全部转成大写（小写、中文、重音字母都进不了 Code 93）；确实要大小写或任意 ASCII，请改用「条形码生成」里的 CODE128'],
    [/code93inputTooLong|code11inputTooLong|plesseyInputTooLong/i, '这个码制一次最多编 500 个字符',
      '拆成多段分别生成，或改二维码'],
    [/code11badCharacter/i, 'Code 11 的字符集只有 0-9 与连字符 -，其他字符一律拒绝',
      '删掉字母、空格和别的符号；需要字母就换 Code 39 / CODE128'],
    [/postnetBadLength/i, 'POSTNET 只接受 5、9 或 11 位数字（末位校验位由库自己补，所以位数别算上它）',
      '5 位 = ZIP，9 位 = ZIP+4，11 位 = ZIP+4+投递点；中间的空格和连字符都去掉，位数还是对不上就说明这不是 POSTNET'],
    [/postnetBadCharacter/i, 'POSTNET 只允许纯数字',
      '去掉连字符、空格和字母（ZIP+4 里那个 - 不要写进来）'],
    [/postnetBadCheckDigit/i, '内容末位与算出来的 POSTNET 校验位不一致',
      '本工具是自动补校验位的，出现这条说明把带校验位的旧码又当内容填了一遍，去掉末位再试'],
    [/plesseyBadCharacter/i, 'Plessey（本包里的码制名是 Plessey UK）只接受 0-9 与大写字母 A-F',
      '小写转成大写；含 A-F 以外的字母就说明该单据用的不是 Plessey'],
    [/plesseyBadCheckDigits|postnetBadCheck/i, '校验位与内容对不上', '本工具默认由库生成校验位，请把末位校验去掉再试'],
    [/maxicodeBadMode/i, 'MaxiCode 的 mode 只能是 2 到 6',
      '不确定就选「自动」，库里会自动挑 mode 5 或 4'],
    [/maxicode(ExpectedPostCode|BadMode2PostCode|BadMode3PostCode|ExpectedCountryCode|BadCountryCode|ExpectedServiceClass|BadServiceClass)/i,
      'mode 2 / mode 3 是邮政报文，必须按四行填：邮编 / 国家码（3 位数字）/ 服务等级（3 位数字）/ 正文',
      'mode 2 的邮编是 1-9 位纯数字，mode 3 的邮编是 1-6 位（大写字母、数字与常见标点）；只想编一段普通文本就选「自动」或 mode 4/5/6'],
    [/maxicode(Mode23TooLong|Mode56TooLong|InputTooLong)/i, '超出 MaxiCode 的容量了：mode 5 最多 77 字符，mode 4 最多 93，mode 2/3 的正文最多 84',
      '缩短内容，或改用「二维码生成」——MaxiCode 是给分拣中心高速读码用的，本来就不打算装长内容'],
    [/empty|no data/i, '内容是空的', '先填要编码的数据再生成'],
    [/Image size over/i, '画布超过本工具设的上限（sizelimit = 3,000,000 像素）',
      '把缩放调小或缩短内容；要更大尺寸请分段生成或多台打印机拼打'],
    [/not a canvas|canvas/i, '页面里的画布没挂上', '刷新页面重试；仍不行就换个现代浏览器']
  ];
  function bcErr(e, bcid) {
    var raw = String((e && e.message) || e || '未知错误').replace(/\s+/g, ' ').trim();
    var hit = null;
    for (var i = 0; i < ERRS.length; i++) { if (ERRS[i][0].test(raw)) { hit = ERRS[i]; break } }
    if (!hit) hit = [/./, '编码器拒绝了这组参数', '先只留内容本身、其余选项回到默认再试一次'];
    return fmtErr(bcid, hit[1], hit[2], raw);
  }
  // 自己抛的校验错误也走同一套三层口径，只是没有「库原文」
  function nxErr(bcid, concl, next) { return fmtErr(bcid, concl, next, null) }
  function fmtErr(bcid, concl, next, raw) {
    var e = new Error('结论：' + concl + '\n下一步：' + next + (raw ? '\n库原文：' + raw.slice(0, 160) : ''));
    e.__nexBc = true;
    return e;
  }
  function pngOf(cv) {
    return new Promise(function (res, rej) {
      cv.toBlob(function (b) { b ? res(b) : rej(nxErr('canvas', '浏览器没能生成 PNG', '多半是画布太大，把缩放调小再生成')) }, 'image/png');
    });
  }

  // 数字框按 DOM 顺序取，统一夹到安全区间（缩放必须是整数，库里 scale 会 |0 截断）
  function num(el, i, dft, min, max) {
    var n = el.querySelectorAll('.tool-num')[i];
    var v = parseInt(n && n.value, 10);
    if (isNaN(v)) v = dft;
    return Math.min(max, Math.max(min, v));
  }
  function sizeInfo(s) { var b = new TextEncoder().encode(s); return s.length + ' 字符 / ' + b.length + ' 字节' + (s.length !== b.length ? '（含非 ASCII，按 UTF-8 占多字节）' : '') }
  // 白边是「格」不是像素：库里 paddingleft×scaleX、paddingtop×scaleY，实测确认，所以直接把真实像素写出来
  function quietInfo(mg, sx, sy) { return '白边 ' + mg + ' 格 → 实际左右各 ' + (mg * sx) + ' px、上下各 ' + (mg * sy) + ' px（这个构建只认 padding，margin 传了也没实现）' }

  /* ---------- 1. Code93 条码 ---------- */
  H.def('Code93 条码', '办公工具', 'Code 93 字母数字条码，自动补 C/K 双校验', '▍▍', {
    title: 'Code93 条码（bwip-js · 本地生成）',
    samples: ['NEXTOOLS-2026-0417', '2', '2', '3'],
    mount: function (el) {
      el.innerHTML = '<textarea class="tool-in" rows="3" placeholder="要编码的内容：只能用数字、大写字母、空格和 - . $ / +" aria-label="条码内容"></textarea>'
        + '<div class="tool-bar"><label class="tool-lbl">横向缩放 <input class="tool-num" type="number" value="2" min="1" max="10" step="1"></label>'
        + '<label class="tool-lbl">纵向缩放 <input class="tool-num" type="number" value="2" min="1" max="20" step="1"></label>'
        + '<label class="tool-lbl">白边(格) <input class="tool-num" type="number" value="3" min="0" max="40" step="1"></label>'
        + '<label class="tool-lbl"><input class="bc-txt" type="checkbox" checked> 含可读文字</label>'
        + '<button class="primary tool-run">生成条码</button><button class="tool-copy">复制说明</button><button class="tool-dl">下载 PNG</button></div>'
        + '<pre class="tool-out"></pre>'
        + '<div class="tool-out" style="background:#fff;padding:12px;text-align:center;overflow:auto"><canvas id="c93Cv" style="max-width:100%;height:auto"></canvas></div>';
      var blob = null;
      H.bind(el, function () {
        var t = el.querySelector('.tool-in').value;
        if (!t) throw nxErr('code93', '内容是空的', '先填要编码的数据');
        if (t.length > MAX_1D) throw nxErr('code93', 'Code 93 一次最多 500 字符，当前 ' + t.length + ' 字符', '拆成多段分别生成，或改二维码');
        var bad = t.match(/[^0-9A-Z\-. $/+%]/g);
        if (bad) throw nxErr('code93', '内容里有 Code 93 不接受的字符：' + Array.from(new Set(bad)).slice(0, 12).join(' '),
          'Code 93 只有数字、大写字母、空格和 - . $ / +；把字母全转大写，需要小写或任意 ASCII 请用「条形码生成」的 CODE128');
        var sx = num(el, 0, 2, 1, 10), sy = num(el, 1, 2, 1, 20), mg = num(el, 2, 3, 0, 40);
        var withText = el.querySelector('.bc-txt').checked;
        // includecheck 必须显式给 true：实测 BWIPP 的 code93 缺省不补 C/K 两位校验，画出来是扫不出的残码
        return draw(el, '#c93Cv', { bcid: 'code93', text: t, includecheck: true, scaleX: sx, scaleY: sy, padding: mg, sizelimit: SIZE_LIMIT, includetext: withText, textsize: 10 }, 'code93')
          .then(function (cv) {
            return pngOf(cv).then(function (png) {
              blob = png;
              H.set(el, [
                '码制    : Code 93（一维连续码，字符集 = 数字 + 大写字母 + 空格 - . $ / +）',
                '内容    : ' + sizeInfo(t),
                '校验    : C/K 双校验字符已由库追加（includecheck: true）',
                '出图    : ' + cv.width + ' × ' + cv.height + ' px，横向 ' + sx + '×／纵向 ' + sy + '×，' + quietInfo(mg, sx, sy),
                'PNG     : ' + fmtSize(png.size) + '，可直接打印或嵌进标签',
                '',
                DEPS,
                '',
                '能力边界：',
                ' · Code 93 只有 43 个常规字符加 4 个移位字符，小写字母、中文、重音字母一律拒绝（库里另有 $ % / + 移位转义能凑出全部 128 ASCII，但要按规范写转义序列，本工具没开放，别乱填）。',
                ' · 「含可读文字」画的是原始内容，末尾不带 C/K 两位校验字符（库里有 includecheckintext 这个开关，本工具没开放）。',
                ' · 位图输出放大就发虚，需要矢量请用支持 SVG 的桌面排版工具。',
                ' · 静区留白不足会扫不出：白边别填 0，标签尺寸紧张时至少留 2 格。',
                ' · ' + NOHANG,
                ' · 扫码端识别率取决于打印机与扫码枪，正式投产前务必用目标设备实机验证。'
              ].join('\n'));
            });
          });
      });
      H.download(el, 'code93.png', function () { if (!blob) throw nxErr('code93', '还没有生成结果', '先点「生成条码」'); return blob });
      H.bindCopy(el);
    }
  });

  /* ---------- 2. Code 11 条码 ---------- */
  H.def('Code 11 条码', '办公工具', 'Code 11 数字与连字符条码，电信/电路板旧码', '¦¦', {
    title: 'Code 11 条码（bwip-js · 本地生成）',
    samples: ['0123456789', '2', '2', '3'],
    mount: function (el) {
      el.innerHTML = '<input class="tool-in" type="text" placeholder="只能是 0-9 与连字符 -，例如 0123456789 或 12-3456" aria-label="条码内容">'
        + '<div class="tool-bar"><label class="tool-lbl">横向缩放 <input class="tool-num" type="number" value="2" min="1" max="10" step="1"></label>'
        + '<label class="tool-lbl">纵向缩放 <input class="tool-num" type="number" value="2" min="1" max="20" step="1"></label>'
        + '<label class="tool-lbl">白边(格) <input class="tool-num" type="number" value="3" min="0" max="40" step="1"></label>'
        + '<label class="tool-lbl"><input class="bc-chk" type="checkbox" checked> 加校验位</label>'
        + '<label class="tool-lbl"><input class="bc-txt" type="checkbox" checked> 含可读文字</label>'
        + '<button class="primary tool-run">生成条码</button><button class="tool-copy">复制说明</button><button class="tool-dl">下载 PNG</button></div>'
        + '<pre class="tool-out"></pre>'
        + '<div class="tool-out" style="background:#fff;padding:12px;text-align:center;overflow:auto"><canvas id="c11Cv" style="max-width:100%;height:auto"></canvas></div>';
      var blob = null;
      H.bind(el, function () {
        var t = el.querySelector('.tool-in').value;
        if (!t) throw nxErr('code11', '内容是空的', '先填要编码的数据');
        if (t.length > MAX_1D) throw nxErr('code11', 'Code 11 一次最多 500 字符，当前 ' + t.length + ' 字符', '拆成多段，或改用 CODE128');
        if (/[^0-9\-]/.test(t)) throw nxErr('code11', '内容里有 Code 11 不接受的字符：' + Array.from(new Set(t.match(/[^0-9\-]/g))).slice(0, 12).join(' '),
          'Code 11 的字符集只有 0-9 和连字符 -；需要字母请换 Code 39 或 CODE128');
        var sx = num(el, 0, 2, 1, 10), sy = num(el, 1, 2, 1, 20), mg = num(el, 2, 3, 0, 40);
        var chk = el.querySelector('.bc-chk').checked, withText = el.querySelector('.bc-txt').checked;
        return draw(el, '#c11Cv', { bcid: 'code11', text: t, includecheck: chk, scaleX: sx, scaleY: sy, padding: mg, sizelimit: SIZE_LIMIT, includetext: withText, textsize: 10 }, 'code11')
          .then(function (cv) {
            return pngOf(cv).then(function (png) {
              blob = png;
              H.set(el, [
                '码制    : Code 11（一维码，字符集只有 0-9 与连字符 -）',
                '内容    : ' + sizeInfo(t),
                '校验    : ' + (chk ? (t.length <= 9 ? '1 位 C（库按长度决定，实测 ≤9 位只补 C）' : '2 位 C+K（库按长度决定，实测 ≥10 位补 C+K）') : '未加校验位（includecheck: false）'),
                '出图    : ' + cv.width + ' × ' + cv.height + ' px，横向 ' + sx + '×／纵向 ' + sy + '×，' + quietInfo(mg, sx, sy),
                'PNG     : ' + fmtSize(png.size),
                '',
                DEPS,
                '',
                '能力边界：',
                ' · Code 11 主要用在电信零件与印刷电路板（PCB）计数这类旧场景，字符集只有 0-9 与 -，装不下字母。',
                ' · 规范里校验位有两种（只补 C / 补 C+K），但本包实测 BWIPP 是按数据长度自己决定：≤9 位补 1 位 C，≥10 位补 C+K 两位，'
                  + '没有「手动指定用哪一种」的选项——包里能选的只有「加不加校验位」（includecheck）。所以别指望在这里复现某种特定的旧版校验组合。',
                ' · 不加校验位画出来的是不完整码，只适合对着旧单据辨认样式，别当标准 Code 11 投产。',
                ' · 旧规范里「数据 11 位 + 校验位」是禁忌组合，库里只在「校验位已经写在内容里」（validatecheck）那种模式下才拦，本工具由库生成校验位，不会撞这条。',
                ' · 位图放大即糊；静区不足会扫不出。',
                ' · ' + NOHANG,
                ' · 正式投产前用目标扫码设备实测。'
              ].join('\n'));
            });
          });
      });
      H.download(el, 'code11.png', function () { if (!blob) throw nxErr('code11', '还没有生成结果', '先点「生成条码」'); return blob });
      H.bindCopy(el);
    }
  });

  /* ---------- 3. POSTNET / PLESSEY 邮编条码 ---------- */
  var POSTAL = {
    postnet: { desc: 'USPS POSTNET（美国邮政，靠「长条/短条」两种高度记数，不是靠条宽）', ph: '美国 ZIP：5 位、9 位（ZIP+4）或 11 位（ZIP+4+投递点），纯数字，别写空格和 -', sx: 2, sy: 8, chk: '末位校验位由库自动补（模 10 补数），内容里不要自己写' },
    plessey: { desc: 'Plessey UK（英国 Plessey 公司的旧码制，药房／内部库存一类单据见过）', ph: '只接受 0-9 与大写 A-F，例如 01234ABCD', sx: 2, sy: 2, chk: '末尾固定附 2 位 CRC 校验，库里没开关可关' }
  };
  H.def('POSTNET / PLESSEY 邮编条码', '办公工具', '美国 POSTNET 与英国 Plessey 旧单据补打', '✉', {
    title: 'POSTNET / Plessey 邮编条码（bwip-js · 本地生成）',
    samples: ['951296789', '2', '8', '2'],
    sampleSel: ['postnet'],
    mount: function (el) {
      el.innerHTML = '<div class="tool-bar"><label class="tool-lbl">码制 <select class="tool-sel">'
        + '<option value="postnet" selected>POSTNET（美国 ZIP，5/9/11 位数字）</option>'
        + '<option value="plessey">Plessey UK（0-9 与 A-F）</option></select></label></div>'
        + '<input class="tool-in" type="text" aria-label="条码内容">'
        + '<div class="tool-bar"><label class="tool-lbl">横向缩放 <input class="tool-num" type="number" value="2" min="1" max="10" step="1"></label>'
        + '<label class="tool-lbl">纵向缩放 <input class="tool-num" type="number" value="8" min="1" max="20" step="1"></label>'
        + '<label class="tool-lbl">白边(格) <input class="tool-num" type="number" value="2" min="0" max="40" step="1"></label>'
        + '<label class="tool-lbl"><input class="bc-txt" type="checkbox" checked> 含可读文字</label>'
        + '<button class="primary tool-run">生成条码</button><button class="tool-copy">复制说明</button><button class="tool-dl">下载 PNG</button></div>'
        + '<pre class="tool-out"></pre>'
        + '<div class="tool-out" style="background:#fff;padding:12px;text-align:center;overflow:auto"><canvas id="postalCv" style="max-width:100%;height:auto"></canvas></div>';
      var blob = null, sel = el.querySelector('.tool-sel'), inp = el.querySelector('.tool-in'), nums = el.querySelectorAll('.tool-num');
      // 切码制时把占位说明和推荐缩放一起换掉：POSTNET 的条高本来只有 0.125 英寸，纵向 1× 出来只有几个像素，没法打印
      function applyMode() {
        var m = POSTAL[sel.value] || POSTAL.postnet;
        inp.placeholder = m.ph;
        nums[0].value = m.sx; nums[1].value = m.sy;
      }
      sel.onchange = applyMode; applyMode();
      H.bind(el, function () {
        var mode = sel.value, meta = POSTAL[mode] || POSTAL.postnet;
        var t = inp.value.replace(/[\s-]/g, '');       // 邮编里的空格与连字符是给人看的，编码前一律去掉（实测带着会直接被库拒）
        if (!t) throw nxErr(mode, '内容是空的', '先填邮编或旧单据上的编号');
        if (t.length > MAX_1D) throw nxErr(mode, '内容 ' + t.length + ' 字符，超过这个码制的 500 字符上限', '旧单据不会这么长，请确认抄对了内容');
        if (mode === 'postnet') {
          if (/[^0-9]/.test(t)) throw nxErr(mode, 'POSTNET 只允许纯数字，当前内容有非数字字符', '把 ZIP+4 中间的 - 和空格去掉；仍然报错说明这串不是美国 ZIP');
          if ([5, 9, 11].indexOf(t.length) < 0) throw nxErr(mode, 'POSTNET 只接受 5、9 或 11 位数字，当前 ' + t.length + ' 位',
            '5 位 = ZIP，9 位 = ZIP+4，11 位 = ZIP+4+投递点；末位校验位由库补，别自己写上');
        } else if (/[^0-9A-F]/.test(t)) {
          throw nxErr(mode, 'Plessey UK 只接受 0-9 与大写 A-F，当前内容里有别的字符', '小写先转大写；含 G-Z 就说明这单用的不是 Plessey');
        }
        var nums2 = el.querySelectorAll('.tool-num');
        var sx = Math.min(10, Math.max(1, parseInt(nums2[0].value, 10) || meta.sx));
        var sy = Math.min(20, Math.max(1, parseInt(nums2[1].value, 10) || meta.sy));
        var mg = Math.min(40, Math.max(0, parseInt(nums2[2].value, 10) || 0));
        var withText = el.querySelector('.bc-txt').checked;
        return draw(el, '#postalCv', { bcid: mode, text: t, scaleX: sx, scaleY: sy, padding: mg, sizelimit: SIZE_LIMIT, includetext: withText, textsize: 10 }, mode)
          .then(function (cv) {
            return pngOf(cv).then(function (png) {
              blob = png;
              H.set(el, [
                '码制    : ' + meta.desc,
                '内容    : ' + sizeInfo(t),
                '校验    : ' + meta.chk,
                '出图    : ' + cv.width + ' × ' + cv.height + ' px，横向 ' + sx + '×／纵向 ' + sy + '×，' + quietInfo(mg, sx, sy),
                'PNG     : ' + fmtSize(png.size),
                '',
                DEPS,
                '',
                '能力边界：',
                ' · POSTNET 是「二种高度」编码（长条/短条），条宽一律相同，所以别的扫码枪靠条宽的读法读不了它，必须用支持 USPS 邮政码的读头。',
                ' · Plessey UK 的字符集是 0-9 与 A-F（十六进制），末尾两位 CRC 由库固定附加，本包没有开关可以关；它不是邮政码制，别当邮编条码用。',
                ' · 两者现代物流里都已经基本停用：USPS 早年就放弃 POSTNET/ZIPBAR，改走 Intelligent Mail（OneCode）条码；德国邮政那边用的是 Code 128 / GS1 DataMatrix，'
                  + '「德国邮政的邮编条码」并不是 Plessey（本包 symbolList 里它的名字就写作 Plessey UK）。',
                ' · 所以本工具只用于识别旧单据、补打旧标签；查不到对应扫码规范（或扫码端已经不支持这个码制）就不要用于新业务。',
                ' · 位图放大即糊，静区不足扫不出；补打旧单据时先用手边的读头确认能读出原码，再按同样尺寸打。',
                ' · ' + NOHANG
              ].join('\n'));
            });
          });
      });
      H.download(el, 'postal-code.png', function () { if (!blob) throw nxErr('postnet', '还没有生成结果', '先点「生成条码」'); return blob });
      H.bindCopy(el);
    }
  });

  /* ---------- 4. MaxiCode 条码 ---------- */
  H.def('MaxiCode 条码', '办公工具', '邮政分拣用 MaxiCode 蜂窝码，PNG 出图', '⬡', {
    title: 'MaxiCode 条码（bwip-js · 本地生成）',
    samples: ['NEXTOOLS-PARCEL-2026', '2', '2', '3'],
    sampleSel: ['auto'],
    mount: function (el) {
      el.innerHTML = '<textarea class="tool-in" rows="3" aria-label="码内容" placeholder="普通文本（选「自动」或 mode 4/5/6）。\nmode 2/3 请按四行填：邮编 / 国家码 3 位数字 / 服务等级 3 位数字 / 正文"></textarea>'
        + '<div class="tool-bar"><label class="tool-lbl">模式 <select class="tool-sel">'
        + '<option value="auto" selected>自动（库按长度取 mode 5 或 4）</option>'
        + '<option value="2">mode 2（美国 ZIP 报文，四行）</option>'
        + '<option value="3">mode 3（国际邮编报文，四行）</option>'
        + '<option value="4">mode 4（客户自定义，≤93 字符）</option>'
        + '<option value="5">mode 5（生产/仓储跟踪，≤77 字符）</option>'
        + '<option value="6">mode 6（受限自定义）</option></select></label></div>'
        + '<div class="tool-bar"><label class="tool-lbl">模块缩放 <input class="tool-num" type="number" value="2" min="1" max="10" step="1"></label>'
        + '<label class="tool-lbl">纵向缩放 <input class="tool-num" type="number" value="2" min="1" max="10" step="1"></label>'
        + '<label class="tool-lbl">白边(格) <input class="tool-num" type="number" value="3" min="0" max="40" step="1"></label>'
        + '<button class="primary tool-run">生成码</button><button class="tool-copy">复制说明</button><button class="tool-dl">下载 PNG</button></div>'
        + '<pre class="tool-out"></pre>'
        + '<div class="tool-out" style="background:#fff;padding:12px;text-align:center;overflow:auto"><canvas id="maxiCv" style="max-width:100%;height:auto"></canvas></div>';
      var blob = null;
      H.bind(el, function () {
        var raw = el.querySelector('.tool-in').value, mode = el.querySelector('.tool-sel').value;
        if (!raw) throw nxErr('maxicode', '内容是空的', '先填要编码的数据');
        var t = raw, layout = '整段按所选模式直接交给库';
        if (mode === '2' || mode === '3') {
          var lines = raw.split(/\r?\n/);
          if (lines.length < 4) throw nxErr('maxicode', 'mode ' + mode + ' 是邮政报文，需要四行：邮编 / 国家码（3 位数字）/ 服务等级（3 位数字）/ 正文，当前只有 ' + lines.length + ' 行',
            '按四行补齐；只想编一段普通文本就把模式换回「自动」或 mode 4/5/6');
          var pc = lines[0].trim(), cc = lines[1].trim(), sc = lines[2].trim(), msg = lines.slice(3).join('\n');
          if (mode === '2' && !/^[0-9]{1,9}$/.test(pc)) throw nxErr('maxicode', 'mode 2 的邮编必须是 1-9 位纯数字，当前是「' + pc + '」', '美国 ZIP（5 位）或 ZIP+4（9 位）；国际邮编请用 mode 3');
          if (mode === '3' && !/^.{1,6}$/.test(pc)) throw nxErr('maxicode', 'mode 3 的邮编必须是 1-6 个字符，当前是「' + pc + '」', '缩写到 6 个字符以内，只能用大写字母、数字和常见标点');
          if (!/^[0-9]{3}$/.test(cc)) throw nxErr('maxicode', '国家码必须是 3 位数字（当前「' + cc + '」）', '用 GS1/ISO 3166 数字码，例如美国 840、英国 826');
          if (!/^[0-9]{3}$/.test(sc)) throw nxErr('maxicode', '服务等级必须是 3 位数字（当前「' + sc + '」）', '照旧单据上的服务等级三位数字填');
          t = pc + GS + cc + GS + sc + GS + msg;
          layout = '四行已拼成库要求的报文结构：邮编 ⟨GS⟩ 国家码 ⟨GS⟩ 服务等级 ⟨GS⟩ 正文';
        }
        var cap = mode === '2' || mode === '3' ? 84 : mode === '5' ? 77 : mode === '4' ? 93 : mode === '6' ? 93 : 93;
        var bodyLen = mode === '2' || mode === '3' ? raw.split(/\r?\n/).slice(3).join('\n').length : raw.length;
        if (bodyLen > cap) throw nxErr('maxicode', '超出 MaxiCode 的容量：mode ' + (mode === 'auto' ? '自动（≤77 取 5，78-93 取 4）' : mode) + ' 最多装 ' + cap + ' 字符，当前正文 ' + bodyLen + ' 字符',
          '缩短内容，或改用「二维码生成」——MaxiCode 本来就是小容量的分拣码');
        var sx = num(el, 0, 2, 1, 10), sy = num(el, 1, 2, 1, 10), mg = num(el, 2, 3, 0, 40);
        var opts = { bcid: 'maxicode', text: t, scaleX: sx, scaleY: sy, padding: mg, sizelimit: SIZE_LIMIT };
        if (mode !== 'auto') opts.mode = parseInt(mode, 10);
        return draw(el, '#maxiCv', opts, 'maxicode')
          .then(function (cv) {
            return pngOf(cv).then(function (png) {
              blob = png;
              H.set(el, [
                '码制    : MaxiCode（圆形蜂窝阵列：中心靶标 + 6 环六边形单元，符号尺寸固定，靠分拣中心高速读码设计）',
                '模式    : ' + (mode === 'auto' ? '自动（实测本包 ≤77 字符取 mode 5，78-93 取 mode 4）' : 'mode ' + mode) + '；' + layout,
                '内容    : ' + sizeInfo(raw) + (mode === '2' || mode === '3' ? '（正文部分 ' + bodyLen + ' 字符，另加邮编/国家码/服务等级三段）' : ''),
                '出图    : ' + cv.width + ' × ' + cv.height + ' px，模块 ' + sx + '×／纵向 ' + sy + '×，' + quietInfo(mg, sx, sy),
                'PNG     : ' + fmtSize(png.size),
                '',
                DEPS,
                '',
                '能力边界：',
                ' · 容量很小，实测数字：mode 5 最多 77 字符、mode 4 最多 93、mode 2/3 的正文最多 84（另外还要留邮编/国家码/服务等级三段）；再长库就直接拒。',
                ' · mode 2/3 必须是「邮编 / 国家码 3 位 / 服务等级 3 位 / 正文」四行结构，本工具会转成库要求的分组分隔符 GS(0x1D)；少一行或国家码不是 3 位数字都会被拦。',
                ' · mode 4/5/6 与「自动」接受普通 ASCII 文本，这些出图路径在本包里逐个验证过；非 ASCII（中文）本包只验证了「能编出来」，没有做扫码回读验证，别用于中文数据。',
                ' · MaxiCode 是圆形蜂窝，模块比二维码大得多，缩小打印很容易糊；离线读码端还必须支持 USPS 邮政码制，普通手机摄像头基本读不了。',
                ' · 非邮政分拣场景请直接使用「二维码生成」；需要方阵又省面积的场景用「DataMatrix 码」。',
                ' · ' + NOHANG
              ].join('\n'));
            });
          });
      });
      H.download(el, 'maxicode.png', function () { if (!blob) throw nxErr('maxicode', '还没有生成结果', '先点「生成码」'); return blob });
      H.bindCopy(el);
    }
  });

  // 统一出图：懒加载依赖 → 同步 toCanvas（包 Promise.resolve）→ 库错误转三层文案
  function draw(el, cvSel, opts, bcid) {
    return H.need('vendor/bwip-js.min.js', 'bwipjs').then(function (b) {
      var cv = el.querySelector(cvSel);
      if (!cv) throw nxErr(bcid, '页面里的画布没挂上', '刷新页面重试');
      // 这个浏览器构建里 toCanvas 同步出图且不返回 Promise（实测），包一层两种形态都吃得住
      return Promise.resolve(b.toCanvas(cv, opts)).then(function () { return cv });
    }).catch(function (e) { throw e && e.__nexBc ? e : bcErr(e, bcid) });
  }
})();
