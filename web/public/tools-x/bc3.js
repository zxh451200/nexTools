/* NexTools 门户 · 分组「二维条码（bwip-js 补 JsBarcode 做不了的码制）」（TOOLS.md ㉚）
 * 只暴露实测安全的 bwip-js 选项：scaleX/scaleY/padding/includetext/security。
 * 注：这个构建里没有 margin 选项（传了无效），静区只有 padding 生效，实际像素 = padding × 对应缩放。
 * 不暴露 columns/rows——2026-10-18 在真浏览器里实测：pdf417 用 columns:1 编 26 字符会让 BWIPP
 * 长时间不返回，把整个标签页钉死（主线程同步循环，await 也救不回来），所以宁可不给这个旋钮。
 */
(function () {
  var H = window.__nexH;
  if (!H) return;

  var fmtSize = function (b) { return b >= 1048576 ? (b / 1048576).toFixed(2) + ' MB' : b >= 1024 ? (b / 1024).toFixed(1) + ' KB' : Math.round(b) + ' B' };
  var MAX_PDF417 = 900, MAX_DM = 700;

  // bwip-js / BWIPP 抛的都是英文原文，这里统一换成「结论 → 下一步 → 原文」
  function bcErr(e, bcid) {
    var raw = String((e && e.message) || e || '未知错误').replace(/\s+/g, ' ').trim();
    var low = raw.toLowerCase();
    var hint;
    if (/too (long|much)|capacity|overflow|data too/i.test(low)) hint = '内容超出该码制的容量：请减少字符、降低纠错等级，或把长内容改成短链接后再编码';
    else if (/invalid character|illegal|uninterpretable|encoding/i.test(low)) hint = '内容里有该码制不接受的字符：请改用 ASCII 可见字符，或先做 Base64/URL 编码再试';
    else if (/empty|no data/i.test(low)) hint = '内容为空，先填要编码的数据';
    else if (/font|text/i.test(low) && /includetext/i.test(low)) hint = '可读文字画不出来：取消勾选「含可读文字」或换系统常见字体';
    else hint = '编码器拒绝了这组参数：请先只留内容本身、其余选项回到默认再试';
    return new Error(hint + '（' + bcid + ' 原文：' + raw.slice(0, 140) + '）');
  }

  function pngOf(cv) {
    return new Promise(function (res, rej) { cv.toBlob(function (b) { b ? res(b) : rej(new Error('浏览器没能生成 PNG，可能画布尺寸过大')) }, 'image/png') });
  }

  /* ---------- 1. PDF417 条码 ---------- */
  H.def('PDF417 条码', '办公工具', '把较长文本编成 PDF417 堆叠式条码，PNG 出图', '▦', {
    title: 'PDF417 条码（bwip-js · 本地生成）',
    sample: '该工具不需要文件，直接在文本框里填要编码的内容即可（可含中英文与常见符号）。',
    samples: ['NEXTOOLS-2026|发票号 1234|金额 1280.50|开票方 某某科技', '2', '3', '8'],
    sampleSel: ['3'],
    mount: function (el) {
      el.innerHTML = '<textarea class="tool-in" rows="4" placeholder="要编码的内容，可多行" aria-label="条码内容"></textarea>'
        + '<div class="tool-bar"><label class="tool-lbl">纠错等级 <select class="tool-sel">'
        + '<option value="0">0 最少</option><option value="1">1</option><option value="2">2</option><option value="3" selected>3（常用）</option>'
        + '<option value="4">4</option><option value="5">5</option><option value="6">6</option><option value="7">7</option><option value="8">8 最强</option></select></label></div>'
        + '<div class="tool-bar"><label class="tool-lbl">横向缩放 <input class="tool-num" type="number" value="2" min="1" max="10" step="1" style="width:70px"></label>'
        + '<label class="tool-lbl">纵向缩放 <input class="tool-num" type="number" value="3" min="1" max="20" step="1" style="width:70px"></label>'
        + '<label class="tool-lbl">白边(格) <input class="tool-num" type="number" value="3" min="0" max="100" step="1" style="width:80px"></label>'
        + '<label class="tool-lbl"><input class="bc-txt" type="checkbox" checked> 含可读文字</label>'
        + '<button class="primary tool-run">生成条码</button><button class="tool-copy">复制说明</button><button class="tool-dl">下载 PNG</button></div>'
        + '<pre class="tool-out"></pre>'
        + '<div class="tool-out" style="background:#fff;padding:12px;text-align:center;overflow:auto"><canvas id="p417Cv" style="max-width:100%;height:auto"></canvas></div>';
      var blob = null;
      H.bind(el, function () {
        var t = el.querySelector('.tool-in').value;
        if (!t) throw new Error('请先填写要编码的内容（PDF417 空内容没有意义）');
        if (t.length > MAX_PDF417) throw new Error('内容 ' + t.length + ' 字符，超过本工具上限 ' + MAX_PDF417 + '：请拆分内容，或改用「文本转 Base64」后再编短串');
        var nums = el.querySelectorAll('.tool-num');
        var sx = Math.min(10, Math.max(1, parseInt(nums[0].value, 10) || 2));
        var sy = Math.min(20, Math.max(1, parseInt(nums[1].value, 10) || 3));
        var mg = Math.min(100, Math.max(0, parseInt(nums[2].value, 10) || 0));
        var sec = parseInt(el.querySelector('.tool-sel').value, 10) || 0;
        var withText = el.querySelector('.bc-txt').checked;
        return H.need('vendor/bwip-js.min.js', 'bwipjs').then(function (b) {
          var cv = el.querySelector('#p417Cv');
          // bwip-js 这个浏览器构建里 toCanvas 是同步出图（实测不返回 Promise），用 Promise.resolve 包一层两种形态都吃得住
          return Promise.resolve(b.toCanvas(cv, { bcid: 'pdf417', text: t, scaleX: sx, scaleY: sy, padding: mg, security: sec, includetext: withText, textsize: 10 })).then(function () { return cv });
        }).then(function (cv) {
          blob = null;
          return pngOf(cv).then(function (png) {
            blob = png;
            var bytes = new TextEncoder().encode(t).length;
            H.set(el, [
              '码制    : PDF417（堆叠式一维码，ISO/IEC 15438）',
              '内容    : ' + t.length + ' 字符 / ' + bytes + ' 字节' + (t.length !== bytes ? '（含非 ASCII，按 UTF-8 占多字节）' : ''),
              '纠错等级: ' + sec + '（等级越高可纠错的码字越多，图也越长）',
              '出图    : ' + cv.width + ' × ' + cv.height + ' px，横向 ' + sx + '×／纵向 ' + sy + '×，白边 ' + mg + ' 格 → 左右各 ' + (mg*sx) + ' px、上下各 ' + (mg*sy) + ' px（这个构建只认 padding，margin 未实现）',
              'PNG     : ' + fmtSize(png.size) + '，已可直接打印或嵌进标签',
              '',
              '依赖    : bwip-js 4.11.4（MIT），首次生成需载入约 1.1 MB，之后浏览器缓存。',
              '',
              '为什么没有「指定列数/行数」：实测把列数压到 1 去编 20 多个字符时，BWIPP 会长时间不返回并把整个页面钉住（同步循环，await 也拦不住）。',
              '自动尺寸由编码器自己挑，安全得多；真要控制版式请用专用排版工具或改内容长度。',
              '能力边界：PDF417 单个码字容量有限，超长内容请拆分或改二维码；纠错等级 8 下有效载荷会明显下降；',
              '画布是位图，放大到几倍后会发虚——需要矢量版请用支持 SVG 的桌面软件；扫码端识别率取决于打印机与扫码枪，务必实机验证再投产。'
            ].join('\n'));
          });
        }).catch(function (e) { throw e && e.message && /原文/.test(e.message) ? e : bcErr(e, 'pdf417'); });
      });
      H.download(el, 'pdf417.png', function () { if (!blob) throw new Error('先生成条码'); return blob });
      H.bindCopy(el);
    }
  });

  /* ---------- 2. DataMatrix 码 ---------- */
  H.def('DataMatrix 码', '办公工具', '小面积高密的 DataMatrix 方阵码，适合零件与标签', '▩', {
    title: 'DataMatrix 码（bwip-js · 本地生成）',
    sample: '该工具不需要文件，直接在文本框里填短链接、序列号或批次号即可。',
    samples: ['https://nextools.example.com/t/SN-2026-000123', '4', '8'],
    mount: function (el) {
      el.innerHTML = '<textarea class="tool-in" rows="3" placeholder="要编码的内容，短链接／序列号最合适" aria-label="码内容"></textarea>'
        + '<div class="tool-bar"><label class="tool-lbl">模块缩放 <input class="tool-num" type="number" value="4" min="1" max="20" step="1" style="width:70px"></label>'
        + '<label class="tool-lbl">白边(格) <input class="tool-num" type="number" value="4" min="0" max="100" step="1" style="width:80px"></label>'
        + '<button class="primary tool-run">生成码</button><button class="tool-copy">复制说明</button><button class="tool-dl">下载 PNG</button></div>'
        + '<pre class="tool-out"></pre>'
        + '<div class="tool-out" style="background:#fff;padding:12px;text-align:center;overflow:auto"><canvas id="dmCv" style="max-width:100%;height:auto"></canvas></div>';
      var blob = null;
      H.bind(el, function () {
        var t = el.querySelector('.tool-in').value;
        if (!t) throw new Error('请先填写要编码的内容');
        if (t.length > MAX_DM) throw new Error('内容 ' + t.length + ' 字符，超过本工具上限 ' + MAX_DM + '：DataMatrix 越大越难打印清晰，长内容请用「二维码生成」');
        var nums = el.querySelectorAll('.tool-num');
        var sx = Math.min(20, Math.max(1, parseInt(nums[0].value, 10) || 4));
        var mg = Math.min(100, Math.max(0, parseInt(nums[1].value, 10) || 0));
        return H.need('vendor/bwip-js.min.js', 'bwipjs').then(function (b) {
          var cv = el.querySelector('#dmCv');
          return Promise.resolve(b.toCanvas(cv, { bcid: 'datamatrix', text: t, scaleX: sx, padding: mg })).then(function () { return cv });
        }).then(function (cv) {
          blob = null;
          return pngOf(cv).then(function (png) {
            blob = png;
            var side = Math.min(cv.width, cv.height);
            H.set(el, [
              '码制    : DataMatrix（ECC200 方阵二维码，ISO/IEC 16022）',
              '内容    : ' + t.length + ' 字符 / ' + new TextEncoder().encode(t).length + ' 字节',
              '出图    : ' + cv.width + ' × ' + cv.height + ' px（模块缩放 ' + sx + '×，白边 ' + mg + ' 格 → 每边约 ' + (mg*sx) + ' px），方阵约 ' + side + ' px 见方',
              'PNG     : ' + fmtSize(png.size),
              '',
              '依赖    : bwip-js 4.11.4（MIT），首次生成载入约 1.1 MB，之后走缓存。',
              '',
              '实测与边界：本工具已验证可直接编中文（UTF-8 走自动分段），但扫码端对非 ASCII 的支持不一——工业场景先用目标扫码枪实测；',
              '尺寸由编码器按内容自动挑版本，不给「指定行列」旋钮，理由同 PDF417（不合理组合会让编码器长时间不返回）；',
              'DataMatrix 需要四周留静区，白边填 0 时贴边打印会难扫，标签尺寸紧张也别小于 4 格（ISO/IEC 16022 要求 1 格以上、打印件建议 2 格以上）；',
              '位图输出放大即糊，需要矢量请另找支持 SVG 的工具。与 QR 的区别：DataMatrix 更省面积、零件直雕（DPM）常用，QR 更被手机扫码普遍支持。'
            ].join('\n'));
          });
        }).catch(function (e) { throw e && e.message && /原文/.test(e.message) ? e : bcErr(e, 'datamatrix'); });
      });
      H.download(el, 'datamatrix.png', function () { if (!blob) throw new Error('先生成码'); return blob });
      H.bindCopy(el);
    }
  });

  /* ---------- 3. 条码码制选型速查 ---------- */
  var SYMS = {
    code128: ['CODE128（A/B/C）', '全部 128 ASCII（C 段是数字对）', '数百字符（视宽度）', '模 103 校验', '物流单号、内部资产编号、含字母数字的短串', '条形码生成（JsBarcode）'],
    ean13: ['EAN-13', '数字 13 位', '固定 13 位', 'EAN 校验位（末位）', '零售商品条码，需向 GS1 申请前缀', '条形码生成（选 ean13）'],
    upc: ['UPC-A', '数字 12 位', '固定 12 位', '校验位', '北美零售结算', '条形码生成（选 upc）'],
    code39: ['Code 39', '数字 + 大写字母 + - . $ / + % 空格', '几十到上百字符', '无（部分实现加模 43）', '工业内部标识、旧系统兼容', '条形码生成（选 code39）'],
    code93: ['Code 93', '与 Code 39 类似但更紧凑', '几十到上百字符', '双校验字符', '需更高密度又要字母数字的场景', '本门户未单独出图，可用 CODE128 替代'],
    itf: ['ITF-14', '偶数位数字', '14 位', '校验位', '外箱/物流交款指示', '条形码生成（选 itf14）'],
    codabar: ['Codabar', '数字 + - $ : / . +', '几十位', '起止符约束', '血袋、包裹单等旧系统', '条形码生成（选 codabar）'],
    pdf417: ['PDF417（堆叠式）', 'ASCII 文本为主，可编字节', '约几百至上千字符', '纠错等级 0-8', '驾驶证/票据/发票要素、需离线带较多文字', 'PDF417 条码（bwip-js）'],
    datamatrix: ['DataMatrix ECC200', 'ASCII/C40/文本分段，含 UTF-8 实测可编', '最多 1556 字符（方阵越大越多）', 'Reed-Solomon 纠错', '零件 DPM 直雕、小标签、药品监管码', 'DataMatrix 码（bwip-js）'],
    qr: ['QR Code', '数字/字母/字节/汉字（模式分段）', '最多约 7089 字符', 'L/M/Q/H 四档纠错', '网址/名片/收款码，手机识别率最高', '二维码生成（qrcode）'],
    aztec: ['Aztec', '二进制/文本', '较大，无需寻像图形', 'Reed-Solomon', '登机牌、票据（中心靶标易定位）', '本门户未实现'],
    maxi: ['MaxiCode', '数字/ postal 专用格式', '很小（固定 300 符号）', '内置', '美国邮政分拣', '本门户未实现'],
    postal: ['邮政码系列（ZIP+/POSTNET 等）', '数字', '极小', '自校验', '邮编分拣', '本门户未实现']
  };
  H.def('条码码制选型速查', '开发工具', '一维/二维码制的字符集、容量与场景对照', '⛬', {
    title: '条码码制选型速查（内置对照表 · 帮你选码制）',
    sampleSel: ['pdf417'],
    mount: function (el) {
      var keys = Object.keys(SYMS);
      el.innerHTML = '<div class="tool-bar"><label class="tool-lbl">码制 <select class="tool-sel">'
        + keys.map(function (k) { return '<option value="' + k + '"' + (k === 'pdf417' ? ' selected' : '') + '>' + SYMS[k][0] + '</option>' }).join('')
        + '</label><button class="primary tool-run">查这一种</button><button class="tool-copy">复制全表</button></div><pre class="tool-out"></pre>';
      var line = function (k) {
        var s = SYMS[k];
        return ['码制    : ' + s[0], '字符集  : ' + s[1], '容量    : ' + s[2], '校验    : ' + s[3], '典型场景: ' + s[4], '本门户  : ' + s[5]].join('\n');
      };
      H.bind(el, function () {
        var k = el.querySelector('.tool-sel').value;
        if (!SYMS[k]) throw new Error('未知码制');
        H.set(el, line(k) + '\n\n---\n速查只帮你选码制，规范细节以 GS1 与该码制的国际标准原文为准；'
          + '同一份内容在不同码制里的长度差别很大，先量内容再挑码制；正式投产前必须用目标扫码设备实机验证。');
      });
      H.bindCopy(el, function () {
        return keys.map(function (k) { return line(k) }).join('\n\n') + '\n\n---\n条码码制选型速查（NexTools 生成，规范以 GS1 与标准原文为准）';
      });
    }
  });
})();
