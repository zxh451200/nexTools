/* NexTools 门户 · 分组「数学换算 / 硬件电子 / 生活实用 / 无障碍」（TOOLS.md ⑪⑫⑭⑮㉖㉗）
 * 全部本地计算：原生 JS/BigInt/Intl + 已核查授权的本地包（mathjs、big.js、lunar.js、coordtransform）。
 * 财务/税务/校验类均写清口径与局限；数字用已知标准值核对过（见各工具说明）。 */
(function () {
  var H = window.__nexH;
  if (!H) return;

  // 统一数值格式化：整数不拖小数，浮点最多 6 位有效
  function nf(v) {
    if (typeof v !== 'number' || !isFinite(v)) return String(v);
    if (Number.isInteger(v)) return String(v);
    return String(parseFloat(v.toPrecision(10)));
  }
  function money(v) { return (Math.round(v * 100) / 100).toFixed(2); }
  function num(el, cls, i) {
    var arr = el.querySelectorAll('.' + (cls || 'tool-num')), n = Number(arr[i || 0].value);
    if (arr[i || 0].value === '' || isNaN(n)) throw new Error('请填写有效数字');
    return n;
  }
  function txt(el) { return el.querySelector('.tool-in').value; }
  function one(el, cls) { return el.querySelector('.' + cls); }

  // ---------- ⑪ 数学表达式计算 ----------
  H.def('数学表达式计算', '计算转换', 'mathjs 逐行求值，支持函数、常量与单位换算', '∑', {
    title: '数学表达式计算（mathjs · 本地）',
    sample: '(3+4)*2^5\nsqrt(144) + sin(pi/2)\n1000*1.05^10\n5 km to mi',
    mount: function (el) {
      el.innerHTML = '<textarea class="tool-in" rows="8" placeholder="每行一个表达式，逐行求值。幂用 ^，单位换算写「5 km to mi」" aria-label="表达式输入"></textarea>'
        + '<div class="tool-bar"><label class="tool-lbl">模式 <select class="tool-sel"><option value="eval">逐行求值</option><option value="simplify">代数化简</option></select></label>'
        + '<label class="tool-lbl">精度 <input class="tool-num" type="number" value="12" min="1" max="14" title="有效数字"></label>'
        + '<button class="primary tool-run">计算</button><button class="tool-copy">复制结果</button></div><pre class="tool-out"></pre>';
      H.bind(el, function () {
        return H.need('vendor/math.js', 'math').then(function (math) {
          var prec = Math.min(14, Math.max(1, Number(one(el, 'tool-num').value) || 12));
          var mode = one(el, 'tool-sel').value, lines = txt(el).split(/\r?\n/), out = [];
          for (var i = 0; i < lines.length; i++) {
            var line = lines[i].trim(); if (!line) continue;
            try {
              if (mode === 'simplify') { out.push(line + '  =  ' + math.simplify(line).toString()); continue }
              var v = math.evaluate(line);
              var shown = typeof v === 'number' ? math.format(v, { precision: prec }) : String(v);
              out.push(line + '  =  ' + shown);
            } catch (e) { out.push(line + '  ✗  ' + e.message) }
          }
          if (!out.length) throw new Error('没有可计算的行');
          H.set(el, out.join('\n') + '\n\n— 幂运算用 ^（2^10），写 ** 会报错；内置 sin/cos/log/sqrt/factorial 等函数与 pi、e 常量。');
        });
      });
      H.bindCopy(el);
    }
  });

  // ---------- ⑫ 百分比与比例 ----------
  H.def('百分比与比例', '计算转换', '求占比、增减幅与复利终值', '%', {
    title: '百分比与比例换算',
    sample: '',
    samples: ['12', '16', '5'],
    mount: function (el) {
      el.innerHTML = '<input class="tool-in" type="number" step="any" placeholder="A（主值）" aria-label="A">'
        + '<div class="tool-bar"><label class="tool-lbl">模式 <select class="tool-sel"><option value="pct">A 是 B 的百分之几</option><option value="chg">由 A 到 B 的增减幅</option><option value="comp">复利：A 为本金</option></select></label>'
        + '<label class="tool-lbl">B <input class="tool-num" type="number" step="any" placeholder="基准/新值/年利率%" style="width:130px"></label>'
        + '<label class="tool-lbl">期数 N <input class="tool-num tool-n2" type="number" step="1" placeholder="复利用" style="width:100px"></label>'
        + '<button class="primary tool-run">计算</button><button class="tool-copy">复制结果</button></div><pre class="tool-out"></pre>';
      H.bind(el, function () {
        var mode = one(el, 'tool-sel').value, a = num(el, 'tool-in', 0);
        var bEl = el.querySelectorAll('.tool-num')[0];
        if (bEl.value === '') throw new Error('请填写 B');
        var b = Number(bEl.value);
        if (mode === 'pct') {
          if (b === 0) throw new Error('基准 B 不能为 0');
          return H.set(el, a + ' 是 ' + b + ' 的 ' + nf(a / b * 100) + '%\n（= ' + nf(a) + ' ÷ ' + nf(b) + ' × 100）');
        }
        if (mode === 'chg') {
          if (a === 0) throw new Error('原值 A 不能为 0');
          var chg = (b - a) / a * 100;
          return H.set(el, '由 ' + nf(a) + ' 到 ' + nf(b) + '：' + (chg >= 0 ? '增长 ' : '下降 ') + nf(Math.abs(chg)) + '%\n绝对变化 = ' + nf(b - a) + '，倍率 = ' + nf(b / a) + '×');
        }
        if (isNaN(b) ) throw new Error('复利模式请填年利率(%) 作为 B');
        var nEl = el.querySelectorAll('.tool-num')[1];
        if (nEl.value === '') throw new Error('请填写期数 N');
        var n = Number(nEl.value), r = b / 100;
        var fv = a * Math.pow(1 + r, n);
        return H.set(el, ['复利终值（每期利率 ' + nf(r * 100) + '%，共 ' + n + ' 期）',
          '本金 P    : ' + nf(a),
          '终值 FV   : ' + nf(fv),
          '累计利息  : ' + nf(fv - a),
          '公式      : FV = P × (1 + r)^N = ' + nf(a) + ' × (1 + ' + nf(r) + ')^' + n,
          '',
          '注：按期末复利一次计息；若为按月/按季复利，请把年利率换算成每期利率、年数换算成总期数。'].join('\n'));
      });
      H.bindCopy(el);
    }
  });

  // ---------- ⑫ 日期差与年龄 ----------
  function ymd(d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0') }
  function parseDate(v, label) {
    var m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec((v || '').trim());
    if (!m) throw new Error(label + ' 请用 YYYY-MM-DD 格式');
    var d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
    if (isNaN(d.getTime()) || d.getUTCMonth() !== +m[2] - 1 || d.getUTCDate() !== +m[3]) throw new Error(label + ' 不是有效日期');
    return d;
  }
  function workdays(a, b) {
    var sign = 1, s = a, e = b;
    if (a > b) { sign = -1; s = b; e = a }
    var cnt = 0, cur = new Date(s.getTime());
    while (cur < e) { var wd = cur.getUTCDay(); if (wd !== 0 && wd !== 6) cnt++; cur.setUTCDate(cur.getUTCDate() + 1) }
    return sign * cnt;
  }
  H.def('日期差与年龄', '生活工具', '两日期间隔天数、工作日数、精确岁数与倒计时', '◷', {
    title: '日期差与年龄计算',
    sample: '',
    samples: ['1990-05-20'],
    mount: function (el) {
      el.innerHTML = '<input class="tool-in" type="date" value="1990-05-20" aria-label="起始日期">'
        + '<div class="tool-bar"><label class="tool-lbl">至 <input class="tool-hex" type="date" value="2026-10-18" style="width:160px" aria-label="结束日期"></label>'
        + '<button class="primary tool-run">计算</button><button class="tool-now">以今天为结束</button><button class="tool-copy">复制结果</button></div><pre class="tool-out"></pre>';
      H.bind(el, function () {
        var a = parseDate(el.querySelector('.tool-in').value, '起始日期');
        var b = parseDate(el.querySelectorAll('input[type=date]')[1].value, '结束日期');
        var days = Math.round((b - a) / 86400000);
        var wd = workdays(a, b);
        // 精确岁数：从起始日累加到不超过结束日
        var y = b.getUTCFullYear() - a.getUTCFullYear(), mo = b.getUTCMonth() - a.getUTCMonth(), dd = b.getUTCDate() - a.getUTCDate();
        if (dd < 0) { mo--; var pm = new Date(Date.UTC(b.getUTCFullYear(), b.getUTCMonth(), 0)); dd += pm.getUTCDate() }
        if (mo < 0) { y--; mo += 12 }
        var today = new Date(); var t0 = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
        var toEnd = Math.round((b.getTime() - t0) / 86400000);
        H.set(el, [
          '起始：' + ymd(a) + '      结束：' + ymd(b),
          '相差天数：' + days + ' 天（含首尾则为 ' + (Math.abs(days) + 1) + ' 天）',
          '工作日（周一至周五，不含结束当天）：' + wd + ' 天',
          '折合约 ' + nf(days / 7) + ' 周 / ' + nf(days / 30.4368) + ' 月 / ' + nf(days / 365.2425) + ' 年',
          '',
          '精确年龄（起始到结束）：' + y + ' 岁 ' + mo + ' 个月 ' + dd + ' 天',
          '距结束日倒计时（相对今天）：' + (toEnd >= 0 ? '还有 ' + toEnd + ' 天' : '已过去 ' + (-toEnd) + ' 天')
        ].join('\n'));
      });
      var now = one(el, 'tool-now'); if (now) now.onclick = function () {
        var t = new Date(); el.querySelectorAll('input[type=date]')[1].value = ymd(t);
      };
      H.bindCopy(el);
    }
  });

  // ---------- ⑫ BMI 与体脂估算 ----------
  H.def('体重 BMI 估算', '生活工具', 'BMI 指数、理想体重区间与 Deurenberg 体脂估算', '⚖', {
    title: '体重 BMI 与体脂估算',
    sample: '',
    samples: ['170', '65', '30'],
    mount: function (el) {
      el.innerHTML = '<input class="tool-in" type="number" step="0.1" placeholder="身高 cm" value="170" aria-label="身高">'
        + '<div class="tool-bar"><label class="tool-lbl">体重 <input class="tool-num" type="number" step="0.1" value="65" style="width:90px"> kg</label>'
        + '<label class="tool-lbl">年龄 <input class="tool-num tool-n2" type="number" step="1" value="30" style="width:80px"> 岁</label>'
        + '<label class="tool-lbl">性别 <select class="tool-sel"><option value="1">男</option><option value="0">女</option></select></label>'
        + '<button class="primary tool-run">计算</button><button class="tool-copy">复制结果</button></div><pre class="tool-out"></pre>';
      H.bind(el, function () {
        var h = num(el, 'tool-in', 0) / 100; if (h <= 0) throw new Error('身高需大于 0');
        var w = num(el, 'tool-num', 0); if (w <= 0) throw new Error('体重需大于 0');
        var nums = el.querySelectorAll('.tool-num');
        var age = Number(nums[1].value); if (isNaN(age) || age < 0) throw new Error('请填写有效年龄');
        var sex = Number(one(el, 'tool-sel').value);
        var bmi = w / (h * h);
        var cat = bmi < 18.5 ? '偏瘦' : bmi < 24 ? '正常' : bmi < 27 ? '超重' : '肥胖';
        var lo = 18.5 * h * h, hi = 24 * h * h;
        var bf = 1.2 * bmi + 0.23 * age - 10.8 * sex - 5.4;
        H.set(el, [
          'BMI = 体重(kg) / 身高(m)^2 = ' + nf(w) + ' / ' + nf(h) + '^2 = ' + nf(bmi),
          '中国成人分级：偏瘦<18.5 / 正常18.5–23.9 / 超重24–26.9 / 肥胖≥27 → 你属于「' + cat + '」',
          '正常体重区间：' + money(lo) + ' ~ ' + money(hi) + ' kg',
          '',
          '体脂率估算（Deurenberg 1991）：' + nf(Math.max(3, bf)) + '%',
          '  公式 = 1.20×BMI + 0.23×年龄 − 10.8×性别(男1/女0) − 5.4',
          '',
          '局限：BMI 不区分肌肉与脂肪，运动员/水肿者会失真；Deurenberg 体脂为群体回归估算，'
          + '个体误差可达 ±4–5%，不能替代体成分秤或DEXA 测量。孕期、未成年人不适用。'
        ].join('\n'));
      });
      H.bindCopy(el);
    }
  });

  // ---------- ⑫ 房贷计算 ----------
  H.def('房贷计算', '计算转换', '等额本息 / 等额本金月供、总息与前 12 期明细', '⌂', {
    title: '房贷月供与利息对比',
    sample: '',
    samples: ['1000000', '4.9', '30'],
    mount: function (el) {
      el.innerHTML = '<input class="tool-in" type="number" step="any" placeholder="贷款本金 元" value="1000000" aria-label="本金">'
        + '<div class="tool-bar"><label class="tool-lbl">年利率 <input class="tool-num" type="number" step="0.01" value="4.9" style="width:90px"> %</label>'
        + '<label class="tool-lbl">年限 <input class="tool-num tool-n2" type="number" step="1" value="30" style="width:80px"> 年</label>'
        + '<label class="tool-lbl">方式 <select class="tool-sel"><option value="equal">等额本息</option><option value="prin">等额本金</option></select></label>'
        + '<button class="primary tool-run">计算</button><button class="tool-copy">复制结果</button></div><pre class="tool-out"></pre>';
      H.bind(el, function () {
        var P = num(el, 'tool-in', 0); if (P <= 0) throw new Error('本金需大于 0');
        var nums = el.querySelectorAll('.tool-num');
        var r = Number(nums[0].value) / 100 / 12, years = Number(nums[1].value);
        if (isNaN(r) || r < 0) throw new Error('请填写有效年利率');
        if (!Number.isInteger(years) || years <= 0) throw new Error('请填写有效年限（正整数）');
        var n = years * 12, mode = one(el, 'tool-sel').value, lines = [];
        if (r === 0) {
          lines.push('月供：' + money(P / n) + '（0 利率均摊），总利息 0');
          return H.set(el, lines.join('\n'));
        }
        if (mode === 'equal') {
          var f = Math.pow(1 + r, n), M = P * r * f / (f - 1);
          var total = M * n;
          lines.push('【等额本息】 每月固定月供 ' + money(M) + ' 元');
          lines.push('还款总额 ' + money(total) + ' 元，总利息 ' + money(total - P) + ' 元');
          lines.push('公式 M = P×r×(1+r)^n / ((1+r)^n − 1)，r=' + nf(r) + '，n=' + n);
          lines.push('', '前 12 期（本金/利息/余额，元）：');
          var bal = P;
          for (var i = 1; i <= 12; i++) { var it = bal * r, pp = M - it; bal -= pp; lines.push('第' + String(i).padStart(2, '0') + '期  利息 ' + money(it) + '  本金 ' + money(pp) + '  余额 ' + money(Math.max(0, bal))) }
        } else {
          var pp0 = P / n, firstIt = P * r, first = pp0 + firstIt, lastIt = (P / n) * r;
          var totInt = 0; for (var k = 0; k < n; k++) totInt += (P - pp0 * k) * r;
          lines.push('【等额本金】 首月 ' + money(first) + ' 元，逐月递减，每月本金固定 ' + money(pp0) + ' 元');
          lines.push('每月利息递减额（固定）= 每月本金 × 月利率 = ' + money(lastIt) + ' 元');
          lines.push('末月约 ' + money(pp0 + (P - pp0 * (n - 1)) * r) + ' 元');
          lines.push('还款总额 ' + money(P + totInt) + ' 元，总利息 ' + money(totInt) + ' 元');
          lines.push('', '前 12 期（本金/利息/月供，元）：');
          for (var j = 1; j <= 12; j++) { var rm = P - pp0 * (j - 1), it2 = rm * r; lines.push('第' + String(j).padStart(2, '0') + '期  本金 ' + money(pp0) + '  利息 ' + money(it2) + '  月供 ' + money(pp0 + it2)) }
        }
        lines.push('', '假设：按月复利、等额本息月供恒定、利率全程不变（未考虑 LPR 重定价/等额本息尾差四舍五入），仅供参考。');
        H.set(el, lines.join('\n'));
      });
      H.bindCopy(el);
    }
  });

  // ---------- ⑫ 个人所得税（综合所得年度，2019 起口径） ----------
  function annualTax(taxable) {
    var t = [[36000, .03, 0], [144000, .1, 2520], [300000, .2, 16920], [420000, .25, 31920], [660000, .3, 52920], [960000, .35, 85920], [Infinity, .45, 181920]];
    for (var i = 0; i < t.length; i++) if (taxable <= t[i][0]) return { tax: taxable * t[i][1] - t[i][2], rate: t[i][1], quick: t[i][2], top: t[i][0], idx: i };
    return { tax: 0, rate: 0, quick: 0, top: 0, idx: 0 };
  }
  H.def('个人所得税计算', '计算转换', '综合所得年度应纳税额，内置七档税率表与速算扣除数', '¥', {
    title: '个人所得税（综合所得·年度）',
    sample: '',
    samples: ['200000', '30000', '20000'],
    mount: function (el) {
      el.innerHTML = '<input class="tool-in" type="number" step="any" placeholder="年度收入额 元" value="200000" aria-label="收入">'
        + '<div class="tool-bar"><label class="tool-lbl">三险一金 <input class="tool-num" type="number" step="any" value="0" style="width:110px"> 元</label>'
        + '<label class="tool-lbl">专项附加 <input class="tool-num tool-n2" type="number" step="any" value="0" style="width:110px"> 元</label>'
        + '<button class="primary tool-run">计算</button><button class="tool-copy">复制结果</button></div><pre class="tool-out"></pre>';
      H.bind(el, function () {
        var inc = num(el, 'tool-in', 0); if (inc < 0) throw new Error('收入不能为负');
        var nums = el.querySelectorAll('.tool-num');
        var social = Number(nums[0].value) || 0, extra = Number(nums[1].value) || 0;
        var basic = 60000, taxable = Math.max(0, inc - basic - social - extra);
        if (taxable === 0) return H.set(el, '应纳税所得额为 0，无需缴税。\n收入 ' + nf(inc) + ' − 基本减除 ' + basic + ' − 三险一金 ' + nf(social) + ' − 专项附加 ' + nf(extra) + ' ≤ 0');
        var a = annualTax(taxable), lines = [
          '年度收入额      ：' + nf(inc) + ' 元',
          '基本减除费用    ：' + basic + ' 元/年（5000×12）',
          '专项扣除(三险一金)：' + nf(social) + ' 元',
          '专项附加扣除    ：' + nf(extra) + ' 元',
          '应纳税所得额    ：' + nf(taxable) + ' 元',
          '适用第 ' + (a.idx + 1) + ' 档：全额 × ' + nf(a.rate * 100) + '% − 速算扣除数 ' + a.quick,
          '应纳税额        ：' + nf(taxable) + ' × ' + nf(a.rate) + ' − ' + a.quick + ' = ' + money(a.tax) + ' 元',
          '实际税负率      ：' + nf(a.tax / inc * 100) + '%（相对总收入） / ' + nf(a.tax / taxable * 100) + '%（相对应纳税所得额）',
          '',
          '七档年度税率表（2019-01-01 起综合所得口径）：',
          '≤36000 3%(0) | ≤144000 10%(2520) | ≤300000 20%(16920) | ≤420000 25%(31920)',
          '≤660000 30%(52920) | ≤960000 35%(85920) | >960000 45%(181920)',
          '',
          '口径与局限：仅综合所得（工资薪金+劳务报酬+稿酬+特许权使用费）年度汇算，'
          + '未含全年一次性奖金单独计税、经营所得与利息股息；此处收入按已并入综合所得的口径直接输入，'
          + '劳务/稿酬的 80% 或减按计算需在「收入额」中自行折算。实际以个税 APP 汇算为准。'
        ];
        H.set(el, lines.join('\n'));
      });
      H.bindCopy(el);
    }
  });

  // ---------- ⑭ 电阻色环 ----------
  var RD = ['black', 'brown', 'red', 'orange', 'yellow', 'green', 'blue', 'violet', 'grey', 'white'];
  var RCN = ['黑', '棕', '红', '橙', '黄', '绿', '蓝', '紫', '灰', '白'];
  var RTOL = { brown: 1, red: 2, orange: 3, yellow: 4, green: 0.5, blue: 0.25, violet: 0.1, gold: 5, silver: 10 };
  function opt(list, vals) { var s = ''; for (var i = 0; i < list.length; i++) s += '<option value="' + vals[i] + '">' + list[i] + '</option>'; return s }
  function resFmt(o) { if (o >= 1e6) return nf(o / 1e6) + ' MΩ'; if (o >= 1e3) return nf(o / 1e3) + ' kΩ'; return nf(o) + ' Ω' }
  function multName(e) { if (e === -1) return 'gold'; if (e === -2) return 'silver'; return RD[e] }
  function resReverse(v, bands) {
    var lo = bands === 4 ? 10 : 100, hi = bands === 4 ? 99 : 999;
    for (var e = -2; e <= 12; e++) {
      var sig = v / Math.pow(10, e);
      if (sig >= lo && sig <= hi) { var r = Math.round(sig); if (Math.abs(r - sig) <= 1e-6 * Math.abs(sig) && r >= lo && r <= hi) { var s = String(r); var d = bands === 4 ? [+s[0], +s[1]] : [+s[0], +s[1], +s[2]]; return { d: d, e: e } } }
    }
    return null;
  }
  H.def('电阻色环计算', '计算转换', '4/5 色环阻值与误差正算，阻值反算色环', '▤', {
    title: '电阻色环计算（IEC 60062）',
    sample: '',
    samples: ['4700'],
    // 方向默认是「色环 → 阻值」，正算只读色环下拉框；切到反算，示例里那个 4700 才真的用上
    sampleSel: ['rev'],
    mount: function (el) {
      var digitOpts = opt(RCN.map(function (c, i) { return c + ' ' + RD[i] }), [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
      var multOpts = digitOpts + '<option value="-1">金 ×0.1</option><option value="-2">银 ×0.01</option>';
      var tolNames = ['gold', 'silver', 'brown', 'red', 'orange', 'yellow', 'green', 'blue', 'violet'];
      var tolLabel = tolNames.map(function (n) { return (n === 'gold' ? '金' : n === 'silver' ? '银' : RCN[RD.indexOf(n)]) + ' ' + RTOL[n] + '%' });
      var tolOpts = opt(tolLabel, tolNames);
      el.innerHTML = '<input class="tool-in" type="number" step="any" placeholder="反算时填阻值(Ω)" aria-label="阻值">'
        + '<div class="tool-bar"><label class="tool-lbl">方向 <select class="tool-sel tool-dir"><option value="fwd">色环 → 阻值</option><option value="rev">阻值 → 色环</option></select></label>'
        + '<label class="tool-lbl">环数 <select class="tool-sel tool-bands"><option value="4">4 环</option><option value="5">5 环</option></select></label></div>'
        + '<div class="tool-bar"><label class="tool-lbl">1 <select class="tool-sel tool-d1">' + digitOpts + '</select></label>'
        + '<label class="tool-lbl">2 <select class="tool-sel tool-d2">' + digitOpts + '</select></label>'
        + '<label class="tool-lbl">3 <select class="tool-sel tool-d3">' + digitOpts + '</select></label>'
        + '<label class="tool-lbl">倍率 <select class="tool-sel tool-m">' + multOpts + '</select></label>'
        + '<label class="tool-lbl">误差 <select class="tool-sel tool-t">' + tolOpts + '</select></label>'
        + '<button class="primary tool-run">计算</button><button class="tool-copy">复制结果</button></div><pre class="tool-out"></pre>';
      el.querySelector('.tool-d2').value = '0';
      H.bind(el, function () {
        var dir = one(el, 'tool-dir').value;
        if (dir === 'rev') {
          var v = num(el, 'tool-in', 0); if (v <= 0) throw new Error('阻值需大于 0');
          var out = ['阻值 ' + resFmt(v) + ' 的可选色环：'];
          [4, 5].forEach(function (b) { var r = resReverse(v, b); if (r) { var seq = r.d.map(function (d) { return RCN[d] }); seq.push(multName(r.e) === 'gold' ? '金' : multName(r.e) === 'silver' ? '银' : RCN[r.e]); out.push(b + ' 环：' + seq.join('-') + '  （数字 ' + r.d.join('') + ' ×10^' + r.e + '）') } });
          if (out.length === 1) out.push('该阻值无法用两位/三位有效数字精确表示，请靠近标准值。');
          out.push('', '误差环常见棕1% 红2% 金5% 银10%；第六环（金属膜精密电阻）为温度系数，须查具体型号 datasheet，此处不换算。');
          return H.set(el, out.join('\n'));
        }
        var bands = Number(one(el, 'tool-bands').value);
        var d1 = Number(one(el, 'tool-d1').value), d2 = Number(one(el, 'tool-d2').value), d3 = Number(one(el, 'tool-d3').value);
        var e = Number(one(el, 'tool-m').value), tol = RTOL[one(el, 'tool-t').value];
        var sig = bands === 4 ? d1 * 10 + d2 : d1 * 100 + d2 * 10 + d3;
        var ohm = sig * Math.pow(10, e);
        var cols = bands === 4 ? [RCN[d1], RCN[d2], multName(e) === 'gold' ? '金' : multName(e) === 'silver' ? '银' : RCN[e], one(el, 'tool-t').value === 'gold' ? '金' : one(el, 'tool-t').value === 'silver' ? '银' : RCN[RD.indexOf(one(el, 'tool-t').value)]]
          : [RCN[d1], RCN[d2], RCN[d3], multName(e) === 'gold' ? '金' : multName(e) === 'silver' ? '银' : RCN[e], one(el, 'tool-t').value === 'gold' ? '金' : one(el, 'tool-t').value === 'silver' ? '银' : RCN[RD.indexOf(one(el, 'tool-t').value)]];
        H.set(el, [
          '色环：' + cols.join('-'),
          '阻值：' + resFmt(ohm) + ' = ' + sig + ' × 10^' + e,
          '误差：±' + tol + '%  →  ' + resFmt(ohm * (1 - tol / 100)) + ' ~ ' + resFmt(ohm * (1 + tol / 100)),
          '',
          '标准校验：棕-黑-红-金 = 10 × 10^2 = 1kΩ ±5%。'
        ].join('\n'));
      });
      H.bindCopy(el);
    }
  });

  // ---------- ⑭ 欧姆定律与功率 ----------
  H.def('欧姆定律与功率', '计算转换', 'U/I/R/P 任意知二求其余', 'Ω', {
    title: '欧姆定律与功率（P=UI）',
    sample: '',
    samples: ['12', '0.5'],
    mount: function (el) {
      el.innerHTML = '<input class="tool-in" type="number" step="any" placeholder="第一个已知量" aria-label="值1">'
        + '<div class="tool-bar"><label class="tool-lbl">已知组合 <select class="tool-sel"><option value="UI">电压U + 电流I</option><option value="UR">电压U + 电阻R</option><option value="IR">电流I + 电阻R</option><option value="UP">电压U + 功率P</option><option value="IP">电流I + 功率P</option><option value="RP">电阻R + 功率P</option></select></label>'
        + '<label class="tool-lbl">第二个已知量 <input class="tool-num" type="number" step="any" style="width:120px"></label>'
        + '<button class="primary tool-run">求解</button><button class="tool-copy">复制结果</button></div><pre class="tool-out"></pre>';
      H.bind(el, function () {
        var a = num(el, 'tool-in', 0), b = num(el, 'tool-num', 0), pair = one(el, 'tool-sel').value, U, I, R, P;
        if (pair === 'UI') { U = a; I = b; R = U / I; P = U * I }
        else if (pair === 'UR') { U = a; R = b; I = U / R; P = U * U / R }
        else if (pair === 'IR') { I = a; R = b; U = I * R; P = I * I * R }
        else if (pair === 'UP') { U = a; P = b; I = P / U; R = U * U / P }
        else if (pair === 'IP') { I = a; P = b; U = P / I; R = P / (I * I) }
        else { R = a; P = b; U = Math.sqrt(P * R); I = Math.sqrt(P / R) }
        if ([U, I, R, P].some(function (x) { return !isFinite(x) })) throw new Error('出现除零/非法值，请检查输入');
        H.set(el, ['电压 U = ' + nf(U) + ' V', '电流 I = ' + nf(I) + ' A', '电阻 R = ' + nf(R) + ' Ω', '功率 P = ' + nf(P) + ' W', '', '公式：U=IR，P=UI=I²R=U²/R（纯电阻直流电路）。'].join('\n'));
      });
      H.bindCopy(el);
    }
  });

  // ---------- ⑭ LED 限流电阻 ----------
  var E24 = [1.0, 1.1, 1.2, 1.3, 1.5, 1.6, 1.8, 2.0, 2.2, 2.4, 2.7, 3.0, 3.3, 3.6, 3.9, 4.3, 4.7, 5.1, 5.6, 6.2, 6.8, 7.5, 8.2, 9.1];
  function e24Up(v) {
    if (!(v > 0)) return null;
    var best = Infinity;
    for (var e = -6; e <= 9; e++) for (var i = 0; i < E24.length; i++) { var std = E24[i] * Math.pow(10, e); if (std >= v - 1e-9 && std < best) best = std; }
    return isFinite(best) ? best : null;
  }
  H.def('LED 限流电阻', '计算转换', '算限流电阻阻值、耗散功率并推荐 E24 标称值', '◉', {
    title: 'LED 限流电阻计算',
    sample: '',
    samples: ['5', '2', '20'],
    mount: function (el) {
      el.innerHTML = '<input class="tool-in" type="number" step="any" placeholder="电源电压 V" value="5" aria-label="电源电压">'
        + '<div class="tool-bar"><label class="tool-lbl">LED 压降 <input class="tool-num" type="number" step="0.1" value="2.0" style="width:90px"> V</label>'
        + '<label class="tool-lbl">工作电流 <input class="tool-num tool-n2" type="number" step="1" value="20" style="width:90px"> mA</label>'
        + '<button class="primary tool-run">计算</button><button class="tool-copy">复制结果</button></div><pre class="tool-out"></pre>';
      H.bind(el, function () {
        var vs = num(el, 'tool-in', 0), nums = el.querySelectorAll('.tool-num');
        var vf = Number(nums[0].value), imA = Number(nums[1].value);
        if (isNaN(vf) || isNaN(imA)) throw new Error('请填写压降与电流');
        if (vs <= vf) throw new Error('电源电压需大于 LED 压降，否则无法限流');
        if (imA <= 0) throw new Error('电流需大于 0');
        var i = imA / 1000, drop = vs - vf, R = drop / i, Pd = drop * i;
        var rec = e24Up(R);
        H.set(el, ['R = (Vs − Vf) / I = (' + nf(vs) + ' − ' + nf(vf) + ') / ' + nf(i) + ' = ' + nf(R) + ' Ω',
          '电阻耗散 P = (Vs − Vf) × I = ' + nf(Pd * 1000) + ' mW（' + nf(Pd) + ' W）',
          '推荐标称值：≥计算值的最小 E24 = ' + (rec ? resFmt(rec) + '（实际电流约 ' + nf(drop / rec * 1000) + ' mA）' : '超出 E24 常用范围，请用串联组合') ,
          '功率建议留裕量：选 ' + (Pd <= 0.125 ? '1/8W' : Pd <= 0.25 ? '1/4W' : Pd <= 0.5 ? '1/2W' : '1W 以上') + ' 及以上电阻。',
          '',
          '单个 LED 串联一只电阻。若多路可并联各自限流；恒流驱动场合不适用本公式。'].join('\n'));
      });
      H.bindCopy(el);
    }
  });

  // ---------- ⑭ dB 与增益 ----------
  H.def('dB 增益换算', '计算转换', 'dB 与倍数、dBm 与 mW/W 互转', '♫', {
    title: '分贝 dB / dBm 换算',
    sample: '',
    samples: ['2'],
    mount: function (el) {
      el.innerHTML = '<input class="tool-in" type="number" step="any" placeholder="输入数值" value="3" aria-label="数值">'
        + '<div class="tool-bar"><label class="tool-lbl">换算 <select class="tool-sel"><option value="pr2db">功率倍数 → dB</option><option value="db2pr">dB → 功率倍数</option><option value="vr2db">电压倍数 → dB</option><option value="db2vr">dB → 电压倍数</option><option value="dbm2mw">dBm → mW</option><option value="mw2dbm">mW → dBm</option><option value="dbm2w">dBm → W</option></select></label>'
        + '<button class="primary tool-run">换算</button><button class="tool-copy">复制结果</button></div><pre class="tool-out"></pre>';
      H.bind(el, function () {
        var x = num(el, 'tool-in', 0), m = one(el, 'tool-sel').value, out;
        if (m === 'pr2db') { if (x <= 0) throw new Error('倍数需为正'); out = '功率增益 = 10×log10(' + nf(x) + ') = ' + nf(10 * Math.log10(x)) + ' dB' }
        else if (m === 'db2pr') out = nf(x) + ' dB → 功率倍数 = 10^(' + nf(x) + '/10) = ' + nf(Math.pow(10, x / 10)) + ' 倍';
        else if (m === 'vr2db') { if (x <= 0) throw new Error('倍数需为正'); out = '电压增益 = 20×log10(' + nf(x) + ') = ' + nf(20 * Math.log10(x)) + ' dB' }
        else if (m === 'db2vr') out = nf(x) + ' dB → 电压倍数 = 10^(' + nf(x) + '/20) = ' + nf(Math.pow(10, x / 20)) + ' 倍';
        else if (m === 'dbm2mw') out = nf(x) + ' dBm = ' + nf(Math.pow(10, x / 10)) + ' mW = ' + nf(Math.pow(10, x / 10 - 3)) + ' W';
        else if (m === 'mw2dbm') { if (x <= 0) throw new Error('功率需为正'); out = nf(x) + ' mW = ' + nf(10 * Math.log10(x)) + ' dBm'; }
        else { if (x <= 0) throw new Error('W 需为正'); out = nf(x) + ' W = ' + nf(10 * Math.log10(x * 1000)) + ' dBm' }
        H.set(el, out + '\n\n— 功率用 10·log10，电压/电流用 20·log10（同阻抗前提）；0dBm=1mW，3dB≈功率翻倍，10dB=10 倍功率。');
      });
      H.bindCopy(el);
    }
  });

  // ---------- ⑭ CRC 校验 ----------
  function crc8sma(u8) { var c = 0; for (var i = 0; i < u8.length; i++) { c ^= u8[i]; for (var k = 0; k < 8; k++) c = (c & 0x80) ? ((c << 1) ^ 0x07) & 0xff : (c << 1) & 0xff } return c & 0xff }
  function crc16ibm(u8) { var c = 0; for (var i = 0; i < u8.length; i++) { c ^= u8[i]; for (var k = 0; k < 8; k++) c = (c & 1) ? (c >> 1) ^ 0xa001 : c >> 1 } return c & 0xffff }
  function crc16ccitt(u8) { var c = 0xffff; for (var i = 0; i < u8.length; i++) { c ^= (u8[i] << 8) & 0xffff; for (var k = 0; k < 8; k++) c = (c & 0x8000) ? ((c << 1) ^ 0x1021) & 0xffff : (c << 1) & 0xffff } return c & 0xffff }
  function crc32v(u8) { var c = ~0; for (var i = 0; i < u8.length; i++) { c ^= u8[i]; for (var k = 0; k < 8; k++) c = (c & 1) ? ((c >>> 1) ^ 0xedb88320) : (c >>> 1) } return (~c) >>> 0 }
  H.def('CRC 校验计算', '开发工具', 'CRC-8/16-IBM/16-CCITT/32，文本或十六进制输入', '⌗', {
    title: 'CRC 循环冗余校验',
    sample: '123456789',
    mount: function (el) {
      el.innerHTML = '<textarea class="tool-in" rows="5" placeholder="输入文本，或选「十六进制」后粘贴 31 32 33 … 形式的字节" aria-label="CRC 输入"></textarea>'
        + '<div class="tool-bar"><label class="tool-lbl">算法 <select class="tool-sel"><option value="8">CRC-8 (poly 0x07)</option><option value="16ibm">CRC-16/IBM (0x8005 反射)</option><option value="16ccitt">CRC-16/CCITT-FALSE (0x1021)</option><option value="32" selected>CRC-32 (0xEDB88320)</option></select></label>'
        + '<label class="tool-lbl">输入 <select class="tool-sel tool-kind"><option value="text">文本 UTF-8</option><option value="hex">十六进制字节</option></select></label>'
        + '<button class="primary tool-run">计算</button><button class="tool-copy">复制结果</button></div><pre class="tool-out"></pre>';
      H.bind(el, function () {
        var raw = txt(el); if (!raw.trim()) throw new Error('请输入内容');
        var data = one(el, 'tool-kind').value === 'hex' ? H.unhx(raw) : H.bytes(raw);
        var alg = el.querySelectorAll('.tool-sel')[0].value, val, hex, name;
        if (alg === '8') { val = crc8sma(data); hex = ('0' + val.toString(16).toUpperCase()).slice(-2); name = 'CRC-8' }
        else if (alg === '16ibm') { val = crc16ibm(data); hex = ('000' + val.toString(16).toUpperCase()).slice(-4); name = 'CRC-16/IBM (ARC)' }
        else if (alg === '16ccitt') { val = crc16ccitt(data); hex = ('000' + val.toString(16).toUpperCase()).slice(-4); name = 'CRC-16/CCITT-FALSE' }
        else { val = crc32v(data); hex = ('0000000' + val.toString(16).toUpperCase()).slice(-8); name = 'CRC-32' }
        H.set(el, name + ' = 0x' + hex + '  (十进制 ' + val + ')\n字节数：' + data.length +
          '\n\n标准校验（输入 "123456789"）：\nCRC-8=0xF4  CRC-16/IBM=0xBB3D  CRC-16/CCITT-FALSE=0x29B1  CRC-32=0xCBF43926');
      });
      H.bindCopy(el);
    }
  });

  // ---------- ⑮ 位运算与掩码 ----------
  function readInt2(s) {
    s = (s || '').trim(); if (!s) throw new Error('请输入整数');
    var neg = s[0] === '-'; if (neg) s = s.slice(1);
    var radix = 10;
    if (/^0[xX][0-9a-fA-F]+$/.test(s)) { radix = 16; s = s.slice(2) }
    else if (/^0[bB][01]+$/.test(s)) { radix = 2; s = s.slice(2) }
    else if (!/^[0-9]+$/.test(s)) { radix = 16 } // 允许裸十六进制
    var v = parseInt(s, radix);
    if (isNaN(v)) throw new Error('无法解析为整数：' + (neg ? '-' : '') + s);
    return (neg ? -v : v) | 0;
  }
  function bits32(u) { return (u >>> 0).toString(2).padStart(32, '0').replace(/(.{4})(?=.{1})/g, '$1 ') }
  H.def('位运算与掩码', '开发工具', '两个 32 位整数的 AND/OR/XOR/移位，逐位对齐显示', '⌗', {
    title: '位运算与掩码可视化',
    sample: '',
    samples: ['0xF0'],
    mount: function (el) {
      el.innerHTML = '<input class="tool-in" placeholder="整数 A，支持 0x/0b 或十进制" value="0xF0" aria-label="A">'
        + '<div class="tool-bar"><label class="tool-lbl">运算 <select class="tool-sel"><option value="and">A AND B</option><option value="or">A OR B</option><option value="xor">A XOR B</option><option value="shl">A << B</option><option value="shr">A >> B</option><option value="zshr">A >>> B (无符号)</option><option value="not">NOT A</option></select></label>'
        + '<label class="tool-lbl">B / 位移 <input class="tool-hex" placeholder="B" value="0x33" style="width:120px"></label>'
        + '<button class="primary tool-run">计算</button><button class="tool-copy">复制结果</button></div><pre class="tool-out"></pre>';
      H.bind(el, function () {
        var a = readInt2(txt(el)), op = one(el, 'tool-sel').value;
        var b = op === 'not' ? 0 : readInt2(one(el, 'tool-hex').value);
        var r, label;
        if (op === 'and') { r = a & b; label = 'A & B' }
        else if (op === 'or') { r = a | b; label = 'A | B' }
        else if (op === 'xor') { r = a ^ b; label = 'A ^ B' }
        else if (op === 'shl') { r = a << (b & 31); label = 'A << ' + (b & 31) }
        else if (op === 'shr') { r = a >> (b & 31); label = 'A >> ' + (b & 31) }
        else if (op === 'zshr') { r = ((a >>> 0) >>> (b & 31)) | 0; label = 'A >>> ' + (b & 31) }
        else { r = ~a; label = '~A' }
        var rows = ['A    : ' + bits32(a) + '   (有符号 ' + a + ')'];
        if (op !== 'not') rows.push('B    : ' + bits32(b) + '   (有符号 ' + b + ')');
        rows.push('结果 : ' + bits32(r) + '   (有符号 ' + r + ' / 无符号 ' + (r >>> 0) + ' / 0x' + (r >>> 0).toString(16).toUpperCase() + ')');
        H.set(el, [label + ' 的 32 位逐位对齐：', ''].concat(rows).join('\n') + '\n\n— 位运算按 JavaScript 有符号 32 位整数执行；>>> 为无符号右移。');
      });
      H.bindCopy(el);
    }
  });

  // ---------- ⑮ 进制转换与逐位展开 ----------
  var DIGITS = '0123456789abcdefghijklmnopqrstuvwxyz';
  function parseBase(str, base) {
    str = (str || '').trim().toLowerCase(); if (!str) throw new Error('请输入数值');
    var neg = str[0] === '-'; if (neg) str = str.slice(1);
    if (base < 2 || base > 36) throw new Error('进制需在 2~36');
    if (!str.length) throw new Error('请输入数值');
    var v = 0n, B = BigInt(base);
    for (var i = 0; i < str.length; i++) { var d = DIGITS.indexOf(str[i]); if (d < 0 || d >= base) throw new Error('非法字符 ' + str[i] + '（' + base + ' 进制）'); v = v * B + BigInt(d) }
    return neg ? -v : v;
  }
  function toBase(v, base) {
    var neg = v < 0n; if (neg) v = -v; var B = BigInt(base), s = '';
    if (v === 0n) return '0';
    while (v > 0n) { s = DIGITS[Number(v % B)] + s; v = v / B }
    return (neg ? '-' : '') + s;
  }
  H.def('进制转换与展开', '计算转换', '2/8/10/16/36 任意互转，BigInt 支持大数并按位展开', '⎇', {
    title: '进制转换与逐位权展开',
    sample: '255',
    mount: function (el) {
      el.innerHTML = '<input class="tool-in" placeholder="输入整数值（可加 - 负号）" value="255" aria-label="数值">'
        + '<div class="tool-bar"><label class="tool-lbl">源进制 <select class="tool-sel"><option value="10" selected>10 十进制</option><option value="2">2 二进制</option><option value="8">8 八进制</option><option value="16">16 十六进制</option><option value="36">36 全字母</option></select></label>'
        + '<button class="primary tool-run">转换</button><button class="tool-copy">复制结果</button></div><pre class="tool-out"></pre>';
      H.bind(el, function () {
        var base = Number(one(el, 'tool-sel').value), v = parseBase(txt(el), base);
        var out = ['十进制      : ' + toBase(v, 10), '二进制      : ' + toBase(v, 2), '八进制      : ' + toBase(v, 8), '十六进制    : ' + toBase(v, 16).toUpperCase(), '三十六进制 : ' + toBase(v, 36)];
        var s = toBase(v, base), start = s[0] === '-' ? 1 : 0, digits = s.slice(start), pow = digits.length - 1, terms = [];
        for (var i = 0; i < digits.length; i++) terms.push(DIGITS.indexOf(digits[i]) + '×' + base + '^' + (pow - i));
        out.push('', base + ' 进制按位权展开（' + s + '）：', '  ' + s + ' = ' + terms.join(' + '));
        var check = 0n; for (var j = 0; j < digits.length; j++) check += BigInt(DIGITS.indexOf(digits[j])) * BigInt(base) ** BigInt(digits.length - 1 - j);
        out.push('  校验：逐位权求和 = ' + check + '，与十进制一致：' + (check === (v < 0n ? -v : v)));
        H.set(el, out.join('\n') + '\n\n— 用 BigInt，可处理远超 2^53 的大整数；暂不支持小数。');
      });
      H.bindCopy(el);
    }
  });

  // ---------- ⑮ 坐标转换 ----------
  H.def('坐标转换', '计算转换', 'WGS84 / GCJ02 / BD09 坐标系经纬度互转', '◍', {
    title: 'GPS 坐标系互转（coordtransform）',
    sample: '',
    samples: ['116.397428'],
    mount: function (el) {
      el.innerHTML = '<input class="tool-in" type="number" step="any" placeholder="经度 lng" value="116.397428" aria-label="经度">'
        + '<div class="tool-bar"><label class="tool-lbl">纬度 <input class="tool-hex" type="number" step="any" value="39.90923" style="width:120px"></label>'
        + '<label class="tool-lbl">源坐标系 <select class="tool-sel"><option value="wgs">WGS84（GPS 原始）</option><option value="gcj">GCJ02（国测局火星）</option><option value="bd">BD09（百度）</option></select></label>'
        + '<button class="primary tool-run">转换</button><button class="tool-copy">复制结果</button></div><pre class="tool-out"></pre>';
      H.bind(el, function () {
        var lng = num(el, 'tool-in', 0), lat = Number(el.querySelector('.tool-hex').value);
        if (isNaN(lat)) throw new Error('请填写纬度');
        if (lat < -90 || lat > 90 || lng < -180 || lng > 180) throw new Error('经纬度超出范围');
        return H.need('vendor/coord.js', 'coordtransform').then(function (ct) {
          var src = one(el, 'tool-sel').value, wgs, gcj, bd;
          if (src === 'wgs') { gcj = ct.wgs84togcj02(lng, lat); wgs = [lng, lat]; bd = ct.gcj02tobd09(gcj[0], gcj[1]) }
          else if (src === 'gcj') { wgs = ct.gcj02towgs84(lng, lat); gcj = [lng, lat]; bd = ct.gcj02tobd09(lng, lat) }
          else { gcj = ct.bd09togcj02(lng, lat); bd = [lng, lat]; wgs = ct.gcj02towgs84(gcj[0], gcj[1]) }
          H.set(el, ['输入(' + src + ')      : ' + lng + ', ' + lat,
            'WGS84 (GPS 原始)  : ' + wgs[0].toFixed(6) + ', ' + wgs[1].toFixed(6),
            'GCJ02 (国测局火星) : ' + gcj[0].toFixed(6) + ', ' + gcj[1].toFixed(6),
            'BD09  (百度)      : ' + bd[0].toFixed(6) + ', ' + bd[1].toFixed(6),
            '',
            'GCJ02/BD09 仅在中国大陆境内做加密偏移，境外换算无意义；BD09↔GCJ02 为近似算法，误差约 1e-6 度量级。'
            + '地图展示请选对应坐标系（高德/腾讯用 GCJ02，百度用 BD09，原始 GPS 用 WGS84）。'].join('\n'));
        });
      });
      H.bindCopy(el);
    }
  });

  // ---------- ⑮ 经纬度距离与方位角 ----------
  H.def('经纬度距离方位', '计算转换', 'haversine 大圆距离 + 初始方位角', '➤', {
    title: '两点经纬度距离与方位角',
    sample: '',
    samples: ['116.4074'],
    mount: function (el) {
      el.innerHTML = '<input class="tool-in" type="number" step="any" placeholder="起点经度" value="116.4074" aria-label="起点经度">'
        + '<div class="tool-bar"><label class="tool-lbl">起点纬度 <input class="tool-hex" type="number" step="any" value="39.9042" style="width:110px"></label>'
        + '<label class="tool-lbl">终点经度 <input class="tool-hex tool-e" type="number" step="any" value="121.4737" style="width:110px"></label>'
        + '<label class="tool-lbl">终点纬度 <input class="tool-hex tool-f" type="number" step="any" value="31.2304" style="width:110px"></label>'
        + '<button class="primary tool-run">计算</button><button class="tool-copy">复制结果</button></div><pre class="tool-out"></pre>';
      H.bind(el, function () {
        var hx = el.querySelectorAll('.tool-hex');
        var a = [num(el, 'tool-in', 0), Number(hx[0].value)], b = [Number(hx[1].value), Number(hx[2].value)];
        if ([a[0], a[1], b[0], b[1]].some(function (x) { return isNaN(x) })) throw new Error('四个坐标均需填写');
        if (Math.abs(a[1]) > 90 || Math.abs(b[1]) > 90) throw new Error('纬度需在 ±90 内');
        var R = 6371008.8, rad = Math.PI / 180;
        var dLat = (b[1] - a[1]) * rad, dLng = (b[0] - a[0]) * rad;
        var la1 = a[1] * rad, la2 = b[1] * rad;
        var h = Math.pow(Math.sin(dLat / 2), 2) + Math.cos(la1) * Math.cos(la2) * Math.pow(Math.sin(dLng / 2), 2);
        var dist = 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
        var y = Math.sin(dLng) * Math.cos(la2), x = Math.cos(la1) * Math.sin(la2) - Math.sin(la1) * Math.cos(la2) * Math.cos(dLng);
        var brg = (Math.atan2(y, x) / rad + 360) % 360;
        var compass = ['北', '东北', '东', '东南', '南', '西南', '西', '西北'][Math.round(brg / 45) % 8];
        H.set(el, ['起点 ' + a[0] + ',' + a[1] + '  →  终点 ' + b[0] + ',' + b[1],
          '大圆距离：' + nf(dist / 1000) + ' km（' + nf(Math.round(dist)) + ' m，约 ' + nf(dist / 1852) + ' 海里）',
          '初始方位角：' + nf(brg) + '°（' + compass + '）',
          '参考缓冲半径 ' + nf(dist / 1000) + ' km 的圆形覆盖 ≈ ' + nf(Math.PI * Math.pow(dist / 1000, 2)) + ' km²',
          '',
          'haversine 采用平均地球半径 6371.0088 km，为球面近似，未计椭率与地形，误差约 0.3% 内。'].join('\n'));
      });
      H.bindCopy(el);
    }
  });

  // ---------- ⑮ 农历公历互转 ----------
  H.def('农历公历互转', '生活工具', '公历↔农历含干支生肖节气，支持闰月', '☾', {
    title: '农历 / 公历互转（lunar-javascript）',
    sample: '',
    samples: ['2026-10-17'],
    mount: function (el) {
      el.innerHTML = '<input class="tool-in" type="date" value="2026-10-17" aria-label="公历日期">'
        + '<div class="tool-bar"><label class="tool-lbl">方向 <select class="tool-sel tool-dir"><option value="s2l">公历 → 农历</option><option value="l2s">农历 → 公历</option></select></label>'
        + '<label class="tool-lbl">农历年 <input class="tool-hex tool-ly" type="number" value="2026" style="width:80px"></label>'
        + '<label class="tool-lbl">月 <input class="tool-hex tool-lm" type="number" value="9" style="width:60px"></label>'
        + '<label class="tool-lbl">日 <input class="tool-hex tool-ld" type="number" value="8" style="width:60px"></label>'
        + '<label class="tool-lbl">闰月 <select class="tool-sel tool-lp"><option value="0">否</option><option value="1">是</option></select></label>'
        + '<button class="primary tool-run">转换</button><button class="tool-copy">复制结果</button></div><pre class="tool-out"></pre>';
      H.bind(el, function () {
        return H.need('vendor/lunar.js', 'LunarLib').then(function (L) {
          var dir = one(el, 'tool-dir').value;
          if (dir === 's2l') {
            var ds = txt(el); if (!ds) throw new Error('请选择公历日期');
            var p = ds.split('-'); var s = L.Solar.fromYmd(+p[0], +p[1], +p[2]); var lu = s.getLunar();
            var prev = lu.getPrevJieQi(), next = lu.getNextJieQi();
            H.set(el, ['公历：' + s.toYmd() + '（星期' + '日一二三四五六'[s.getWeek()] + '）',
              '农历：' + lu.getYear() + '年 ' + (lu.getMonth() < 0 ? '闰' : '') + lu.getMonthInChinese() + '月' + lu.getDayInChinese(),
              '干支：' + lu.getYearInGanZhi() + '年 ' + lu.getMonthInGanZhi() + '月 ' + lu.getDayInGanZhi() + '日',
              '生肖：' + lu.getYearShengXiao() + '（年）',
              '上一节气：' + prev.getName() + '（' + prev.getSolar().toYmd() + '）',
              '下一节气：' + next.getName() + '（' + next.getSolar().toYmd() + '）'].join('\n'));
            return;
          }
          var hn = el.querySelectorAll('.tool-hex');
          var y = Number(hn[0].value), mo = Number(hn[1].value), d = Number(hn[2].value);
          if (!y || !mo || !d) throw new Error('请填写农历年月日');
          var leap = one(el, 'tool-lp').value === '1';
          var lunar = L.Lunar.fromYmd(y, leap ? -mo : mo, d), sol = lunar.getSolar();
          H.set(el, ['农历' + (leap ? '闰' : '') + lunar.getMonthInChinese() + '月' + lunar.getDayInChinese() + '（' + y + ' 年）',
            '公历：' + sol.toYmd() + '（星期' + '日一二三四五六'[sol.getWeek()] + '）',
            '干支：' + lunar.getYearInGanZhi() + '年  生肖：' + lunar.getYearShengXiao(),
            '',
            '闰月由农历数据自动判定；若该年并无此闰月，结果会落到相邻月份，请对照公历日期确认。'].join('\n'));
        });
      });
      H.bindCopy(el);
    }
  });

  // ---------- ㉖ 身份证校验与解析（GB 11643-1999） ----------
  function idCheckDigit(first17) { var w = [7, 9, 10, 5, 8, 4, 2, 1, 6, 3, 7, 9, 10, 5, 8, 4, 2], m = '10X98765432'; var s = 0; for (var i = 0; i < 17; i++) s += Number(first17[i]) * w[i]; return m[s % 11] }
  H.def('身份证校验与解析', '生活工具', '18 位身份证校验位、生日、性别、地区码与年龄', '☙', {
    title: '身份证号校验与信息解析',
    sample: '11010519491231002X',
    mount: function (el) {
      el.innerHTML = '<input class="tool-in" placeholder="输入 18 位居民身份证号" value="11010519491231002X" aria-label="身份证号">'
        + '<div class="tool-bar"><button class="primary tool-run">校验并解析</button><button class="tool-copy">复制结果</button></div><pre class="tool-out"></pre>';
      H.bind(el, function () {
        var id = txt(el).replace(/\s/g, '').toUpperCase();
        if (!/^\d{17}[\dX]$/.test(id)) throw new Error('格式应为 17 位数字 + 1 位数字或 X');
        var calc = idCheckDigit(id.slice(0, 17)), ok = calc === id[17];
        var y = +id.slice(6, 10), mo = +id.slice(10, 12), d = +id.slice(12, 14);
        var birth = new Date(Date.UTC(y, mo - 1, d)), bdOk = !isNaN(birth.getTime()) && birth.getUTCMonth() === mo - 1 && birth.getUTCDate() === d;
        var seq = +id.slice(15, 17), sex = (+id[16]) % 2 === 1 ? '男' : '女';
        var now = new Date(), age = now.getFullYear() - y; var md = now.getMonth() + 1 - mo; if (md < 0 || (md === 0 && now.getDate() < d)) age--;
        H.set(el, [
          (ok ? '✓ 校验位正确' : '✗ 校验位错误，按算法应为 ' + calc + '（末位 ' + id[17] + '）'),
          '生日：' + y + '-' + String(mo).padStart(2, '0') + '-' + String(d).padStart(2, '0') + (bdOk ? '' : '（日期无效）'),
          '性别：' + sex + '（顺序码第 17 位 ' + id[16] + '，奇男偶女）',
          '地区码：' + id.slice(0, 6) + '（省 2 位 + 市 2 位 + 区县 2 位，对应县级行政区划）',
          '年龄：' + (bdOk ? age + ' 周岁（按今天计）' : '—'),
          '顺序码 / 校验：' + id.slice(15, 17) + ' / ' + id[17],
          '',
          '算法：前 17 位分别乘加权因子 7,9,10,5,8,4,2,1,6,3,7,9,10,5,8,4,2 求和，mod 11 后按下标取校验码表 "10X98765432"。',
          '样例：11010519491231002X（校验位 X，北京）、440524188001010014（校验位 4，广东）均为合法格式。',
          '局限：仅校验结构与校验位，地区码/生日不代表号码真实存在或有效；不含 15 位旧号。'
        ].join('\n'));
      });
      H.bindCopy(el);
    }
  });

  // ---------- ㉖ 银行卡 Luhn ----------
  function luhnStep(digs) {
    var sum = 0, alt = false, rows = [];
    for (var i = digs.length - 1; i >= 0; i--) {
      var d = Number(digs[i]), note = d;
      if (alt) { var x = d * 2; note = x > 9 ? x - 9 : x; }
      rows.unshift((alt ? '×2→' : '  ') + d + '=' + note);
      sum += note; alt = !alt;
    }
    return { sum: sum, ok: sum % 10 === 0, rows: rows };
  }
  H.def('银行卡 Luhn 校验', '开发工具', '逐位展示 Luhn 校验过程并识别发卡行前缀', '▢', {
    title: '银行卡 / 卡号 Luhn 校验',
    sample: '4242424242424242',
    mount: function (el) {
      el.innerHTML = '<input class="tool-in" placeholder="输入卡号（可含空格/横杠，自动忽略）" value="4242 4242 4242 4242" aria-label="卡号">'
        + '<div class="tool-bar"><button class="primary tool-run">校验</button><button class="tool-copy">复制结果</button></div><pre class="tool-out"></pre>';
      H.bind(el, function () {
        var raw = txt(el).replace(/[\s-]/g, '');
        if (!/^\d{9,19}$/.test(raw)) throw new Error('卡号应为 9~19 位纯数字');
        var r = luhnStep(raw), p2 = raw.slice(0, 2), p4 = raw.slice(0, 4), brand = '未知发卡行';
        if (raw[0] === '4') brand = 'Visa';
        else if ((p2 >= '51' && p2 <= '55') || (p4 >= '2221' && p4 <= '2720')) brand = 'Mastercard';
        else if (p2 === '34' || p2 === '37') brand = 'American Express';
        else if (raw.slice(0, 2) === '62') brand = '中国银联 UnionPay';
        else if (raw[0] === '3' && raw[1] === '5') brand = 'JCB';
        else if (p4 === '6011' || p2 === '65' || (p4 >= '6440' && p4 <= '6499')) brand = 'Discover';
        else if (['30', '36', '38'].indexOf(p2) >= 0) brand = 'Diners Club';
        H.set(el, [
          (r.ok ? '✓ 通过 Luhn 校验' : '✗ 不通过：和为 ' + r.sum + '，不能被 10 整除'),
          '卡号：' + raw + '（' + raw.length + ' 位）  推断卡组织：' + brand,
          '',
          '逐位处理（自右向左，偶数位 ×2，>9 再 −9）：',
          r.rows.join('  '),
          '加权总和 = ' + r.sum + '，' + r.sum + ' mod 10 = ' + (r.sum % 10),
          '',
          '标准样例：4242424242424242 通过（校验和 80，可被 10 整除）。Luhn 只验证格式，不代表卡号真实有效或已发行。'
        ].join('\n'));
      });
      H.bindCopy(el);
    }
  });

  // ---------- ㉖ 世界时区时钟 ----------
  function zoneOffsetMin(zone) {
    var now = new Date();
    var tz = new Date(now.toLocaleString('en-US', { timeZone: zone, hour12: false }));
    var utc = new Date(now.toLocaleString('en-US', { timeZone: 'UTC', hour12: false }));
    return Math.round((tz - utc) / 60000);
  }
  H.def('世界时区时钟', '生活工具', '多地当前时间与相对本地的时差', '◷', {
    title: '世界时区时钟（Intl.DateTimeFormat）',
    sample: '',
    samples: ['Asia/Shanghai\nAsia/Tokyo\nEurope/London\nAmerica/New_York\nAmerica/Los_Angeles\nAustralia/Sydney\nEtc/UTC'],
    mount: function (el) {
      el.innerHTML = '<textarea class="tool-in" rows="4" aria-label="时区列表">Asia/Shanghai\nAsia/Tokyo\nEurope/London\nAmerica/New_York\nAmerica/Los_Angeles\nAustralia/Sydney\nEtc/UTC</textarea>'
        + '<div class="tool-bar"><button class="primary tool-run">刷新时间</button><button class="tool-copy">复制结果</button></div><pre class="tool-out"></pre>';
      H.bind(el, function () {
        var zones = txt(el).split(/[\n,]+/).map(function (s) { return s.trim() }).filter(Boolean);
        if (!zones.length) throw new Error('每行填一个 IANA 时区名，如 Asia/Shanghai');
        var localMin = -(new Date().getTimezoneOffset());
        var lines = ['本地时区：' + (Intl.DateTimeFormat().resolvedOptions().timeZone || '(未知)') + '  UTC' + fmtOff(localMin), ''];
        zones.forEach(function (z) {
          try {
            var fmt = new Intl.DateTimeFormat('zh-CN', { timeZone: z, weekday: 'short', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false });
            var off = zoneOffsetMin(z);
            lines.push(z.padEnd(24) + ' ' + fmt.format(new Date()) + '  UTC' + fmtOff(off) + '  比本地' + rel(localMin, off));
          } catch (e) { lines.push(z + '  ✗ 无效时区名（请用 IANA 格式，如 Asia/Shanghai）') }
        });
        H.set(el, lines.join('\n') + '\n\n— 时间以点击「刷新」的那一刻为准，页面不会自动走动；时区名须为浏览器 Intl 支持的 IANA 标识。');
      });
      function fmtOff(min) { var s = min < 0 ? '-' : '+', a = Math.abs(min); return s + String(Math.floor(a / 60)).padStart(2, '0') + ':' + String(a % 60).padStart(2, '0') }
      function rel(base, off) { var d = off - base; if (d === 0) return ' 相同'; return ' ' + (d > 0 ? '早 ' : '晚 ') + Math.abs(d) / 60 + ' 小时' }
      H.bindCopy(el);
    }
  });

  // ---------- ㉖ 文字转语音 ----------
  H.def('文字转语音', '生活工具', '浏览器原生语音合成，本地朗读不上传', '♬', {
    title: '文字转语音（Web Speech API）',
    sample: '你好，NexTools 在线工具箱。Hello from NexTools.',
    mount: function (el) {
      el.innerHTML = '<textarea class="tool-in" rows="5" placeholder="输入要朗读的文字（仅在本地朗读，不上传）" aria-label="朗读文本"></textarea>'
        + '<div class="tool-bar"><label class="tool-lbl">语言 <select class="tool-sel"><option value="zh-CN">中文 zh-CN</option><option value="en-US">English en-US</option><option value="ja-JP">日本語 ja-JP</option><option value="auto">自动</option></select></label>'
        + '<label class="tool-lbl">语速 <input class="tool-num" type="number" step="0.1" value="1" min="0.1" max="10" style="width:70px"></label>'
        + '<label class="tool-lbl">音高 <input class="tool-num tool-n2" type="number" step="0.1" value="1" min="0" max="2" style="width:70px"></label>'
        + '<button class="primary tool-run">朗读</button><button class="tool-copy">复制结果</button></div><pre class="tool-out"></pre>';
      H.bind(el, function () {
        var synth = window.speechSynthesis;
        if (!synth || typeof SpeechSynthesisUtterance === 'undefined') throw new Error('当前浏览器不支持语音合成（speechSynthesis）');
        var t = txt(el); if (!t.trim()) throw new Error('请输入要朗读的文字');
        var lang = one(el, 'tool-sel').value;
        var nums = el.querySelectorAll('.tool-num');
        var rate = Math.min(10, Math.max(0.1, Number(nums[0].value) || 1));
        var pitch = Math.min(2, Math.max(0, Number(nums[1].value) || 1));
        var u = new SpeechSynthesisUtterance(t);
        if (lang !== 'auto') u.lang = lang;
        u.rate = rate; u.pitch = pitch;
        synth.cancel(); synth.speak(u);
        var voices = synth.getVoices ? synth.getVoices().length : 0;
        H.set(el, ['已开始本地朗读。',
          '文本长度：' + t.length + ' 字符   语言：' + lang + '   语速：' + rate + '   音高：' + pitch,
          '可用声音：' + voices + ' 个（部分浏览器首次调用后才填充）。',
          '',
          '内容仅在浏览器内合成，绝不上传；无声音多为系统未安装对应语言的 TTS 语音包。'].join('\n'));
      });
      H.bindCopy(el);
    }
  });

  // ---------- ㉗ 色盲模拟 ----------
  function parseHex(c) {
    c = (c || '').trim().replace(/^#/, '');
    if (/^[0-9a-fA-F]{3}$/.test(c)) c = c.split('').map(function (x) { return x + x }).join('');
    if (!/^[0-9a-fA-F]{6}$/.test(c)) throw new Error('请输入 #RRGGBB 颜色');
    return [parseInt(c.slice(0, 2), 16), parseInt(c.slice(2, 4), 16), parseInt(c.slice(4, 6), 16)];
  }
  function toHex(r, g, b) { return '#' + [r, g, b].map(function (v) { return Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0') }).join('') }
  var CBM = {
    '红色盲 Protanopia': [[0.567, 0.433, 0], [0.558, 0.442, 0], [0, 0.242, 0.758]],
    '绿色盲 Deuteranopia': [[0.625, 0.375, 0], [0.7, 0.3, 0], [0, 0.3, 0.7]],
    '蓝色盲 Tritanopia': [[0.95, 0.05, 0], [0, 0.433, 0.567], [0, 0.475, 0.525]]
  };
  H.def('色盲模拟', '设计工具', '红/绿/蓝盲 RGB 矩阵换算，输出模拟色与对比说明', '◑', {
    title: '色觉障碍（色盲）模拟',
    sample: '#D82148',
    mount: function (el) {
      el.innerHTML = '<input class="tool-in" placeholder="输入颜色 #RRGGBB" value="#D82148" aria-label="颜色">'
        + '<div class="tool-bar"><button class="primary tool-run">模拟</button><button class="tool-copy">复制结果</button></div><pre class="tool-out"></pre>';
      H.bind(el, function () {
        var rgb = parseHex(txt(el));
        var names = Object.keys(CBM), text = ['原色：' + toHex(rgb[0], rgb[1], rgb[2]) + '  RGB(' + rgb.join(',') + ')', ''];
        var blocks = '';
        blocks += '<span style="display:inline-block;width:60px;margin:0 8px 10px 0;vertical-align:top"><span style="display:block;height:40px;border-radius:8px;border:1px solid #d7eaff;background:' + toHex(rgb[0], rgb[1], rgb[2]) + '"></span><small style="font-size:10px;color:#3c6399">原色</small></span>';
        names.forEach(function (n) {
          var m = CBM[n], r = rgb[0], g = rgb[1], b = rgb[2];
          var R = m[0][0] * r + m[0][1] * g + m[0][2] * b;
          var G = m[1][0] * r + m[1][1] * g + m[1][2] * b;
          var B = m[2][0] * r + m[2][1] * g + m[2][2] * b;
          var sim = toHex(R, G, B);
          var delta = Math.round(Math.sqrt((R - r) * (R - r) + (G - g) * (G - g) + (B - b) * (B - b)));
          text.push(n + ' → ' + sim + '  RGB(' + Math.round(R) + ',' + Math.round(G) + ',' + Math.round(B) + ')  色差Δ≈' + delta);
          blocks += '<span style="display:inline-block;width:60px;margin:0 8px 10px 0;vertical-align:top"><span style="display:block;height:40px;border-radius:8px;border:1px solid #d7eaff;background:' + sim + '"></span><small style="font-size:10px;color:#3c6399">' + H.escHtml(n.split(' ')[0]) + '</small></span>';
        });
        text.push('', '矩阵取 Viénot-Brettel 1999 sRGB 近似，仅供设计自检参考，非临床诊断；', '红绿色盲对红/绿最敏感，蓝色盲（罕见）主要影响蓝黄辨别。', '请确保关键信息不止靠颜色区分（加图标/文字），满足 WCAG 可访问性。');
        el.querySelector('.tool-out').innerHTML = blocks + H.escHtml(text.join('\n'));
      });
      H.bindCopy(el, function () { var b = el.querySelector('.tool-out'); return b ? b.textContent : '' });
    }
  });

  // ---------- ㉗ 电池 Wh 与 mAh ----------
  H.def('电池 Wh mAh 换算', '计算转换', '给定电压双向换算能量与容量，含串并联', '▮', {
    title: '电池能量 Wh / 容量 mAh 换算',
    sample: '',
    samples: ['10000', '3.7', '1', '1'],
    mount: function (el) {
      el.innerHTML = '<input class="tool-in" type="number" step="any" placeholder="数值" value="10000" aria-label="数值">'
        + '<div class="tool-bar"><label class="tool-lbl">从 <select class="tool-sel"><option value="mah">mAh</option><option value="wh">Wh</option></select></label>'
        + '<label class="tool-lbl">到 <select class="tool-sel tool-t"><option value="wh">Wh</option><option value="mah">mAh</option></select></label>'
        + '<label class="tool-lbl">电压 <input class="tool-num" type="number" step="0.1" value="3.7" style="width:80px"> V</label>'
        + '<label class="tool-lbl">串联 <input class="tool-num tool-n2" type="number" step="1" value="1" style="width:60px"> S</label>'
        + '<label class="tool-lbl">并联 <input class="tool-num tool-n3" type="number" step="1" value="1" style="width:60px"> P</label>'
        + '<button class="primary tool-run">换算</button><button class="tool-copy">复制结果</button></div><pre class="tool-out"></pre>';
      H.bind(el, function () {
        var v = num(el, 'tool-in', 0), sels = el.querySelectorAll('.tool-sel');
        var from = sels[0].value, to = sels[1].value;
        var nums = el.querySelectorAll('.tool-num');
        var V = Number(nums[0].value), S = Number(nums[1].value) || 1, P = Number(nums[2].value) || 1;
        if (isNaN(V) || V <= 0) throw new Error('请填写电芯电压（如 3.7V）');
        if (from === to) throw new Error('请选择不同的「从/到」单位');
        // 单颗/标称能量
        var cellWh = from === 'mah' ? v / 1000 * V : v;
        var cellMah = from === 'mah' ? v : v / V * 1000;
        var packWh = cellWh * S * P, packV = V * S, packMah = cellMah * P;
        var lines = ['单体：' + nf(cellMah) + ' mAh × ' + nf(V) + ' V = ' + nf(cellWh) + ' Wh',
          '公式：Wh = mAh ÷ 1000 × V；mAh = Wh ÷ V × 1000'];
        if (S > 1 || P > 1) lines.push('组合（' + S + 'S' + P + 'P）：电压 ' + nf(packV) + ' V，容量 ' + nf(packMah) + ' mAh，能量 ' + nf(packWh) + ' Wh');
        lines.push('本次换算：' + nf(v) + ' ' + (from === 'mah' ? 'mAh' : 'Wh') + ' @ ' + nf(V) + ' V = ' + nf(to === 'wh' ? cellWh : cellMah) + ' ' + (to === 'wh' ? 'Wh' : 'mAh'));
        lines.push('', '串联升压、容量 mAh 不变；并联扩容、电压不变；能量 Wh 恒为 mAh/1000×V。',
          '局限：用标称电压估算，实际充放电能量受截止电压与效率影响；航空随身携带以 Wh 为准（≤100Wh 一般免申报）。');
        H.set(el, lines.join('\n'));
      });
      H.bindCopy(el);
    }
  });

  // ---------- ㉗ 骰子与抽签（原生随机） ----------
  H.def('骰子与抽签', '生活工具', '随机数 / 多骰子 / 列表抽签，crypto 随机', '⚄', {
    title: '骰子 · 抽签 · 随机数',
    sample: '甲\n乙\n丙\n丁',
    mount: function (el) {
      el.innerHTML = '<textarea class="tool-in" rows="6" placeholder="抽签：每行一个选项；骰子/随机数可留空" aria-label="抽签选项"></textarea>'
        + '<div class="tool-bar"><label class="tool-lbl">模式 <select class="tool-sel"><option value="dice">掷骰子</option><option value="range">随机整数区间</option><option value="draw">列表抽签</option></select></label>'
        + '<label class="tool-lbl">最小/面数 <input class="tool-num" type="number" value="6" style="width:80px"></label>'
        + '<label class="tool-lbl">最大 <input class="tool-num tool-n2" type="number" value="6" style="width:80px"></label>'
        + '<label class="tool-lbl">个数 <input class="tool-num tool-n3" type="number" value="2" style="width:70px"></label>'
        + '<button class="primary tool-run">生成</button><button class="tool-copy">复制结果</button></div><pre class="tool-out"></pre>';
      H.bind(el, function () {
        var mode = one(el, 'tool-sel').value, nums = el.querySelectorAll('.tool-num');
        var lo = Number(nums[0].value), hi = Number(nums[1].value), cnt = Math.max(1, Math.min(1000, Number(nums[2].value) || 1));
        function rnd(min, max) { var span = max - min + 1, b = H.randBytes(4); var u = ((b[0] * 256 + b[1]) * 256 + b[2]) * 256 + b[3]; return min + u % span }
        if (mode === 'draw') {
          var items = txt(el).split(/\r?\n/).map(function (s) { return s.trim() }).filter(Boolean);
          if (items.length < 2) throw new Error('抽签请每行填至少 2 个选项');
          var pool = items.slice(), res = [];
          for (var i = 0; i < Math.min(cnt, pool.length); i++) res.push(pool.splice(rnd(0, pool.length - 1), 1)[0]);
          return H.set(el, '抽中（' + res.length + '/' + items.length + '）：\n' + res.join('\n'));
        }
        if (mode === 'dice') { var sides = Math.max(2, Math.round(lo)), d = []; for (var k = 0; k < cnt; k++) d.push(rnd(1, sides)); var sum = d.reduce(function (a, b) { return a + b }, 0); return H.set(el, cnt + ' 个 d' + sides + '：' + d.join(', ') + '\n点数和 = ' + sum) }
        if (isNaN(lo) || isNaN(hi) || lo > hi) throw new Error('随机区间需 最小 ≤ 最大');
        var arr = []; for (var j = 0; j < cnt; j++) arr.push(rnd(lo, hi));
        H.set(el, '区间 [' + lo + ',' + hi + '] 随机 ' + cnt + ' 个：\n' + arr.join(', '));
      });
      H.bindCopy(el);
    }
  });
})();
