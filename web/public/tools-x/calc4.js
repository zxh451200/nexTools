/* NexTools 门户 · 分组「手续费 / 工资 / 3D 打印 / PCB 阻抗」（calc4）
 * 零第三方依赖：只用内置公式与内置参数表，全部本地计算。
 * 纪律：所有内置费率/比例/材料参数都就近注明「依据=公开典型值，需人工复核」，
 *       输出必须带中间量与能力边界，绝不宣称精确。 */
(function () {
  var H = window.__nexH;
  if (!H) return;

  // ---------- 公共小工具 ----------
  function nf(v, n) {
    if (typeof v !== 'number' || !isFinite(v)) return String(v);
    if (Number.isInteger(v) && Math.abs(v) < 1e15) return String(v);
    var a = Math.abs(v);
    if (a !== 0 && (a < 1e-4 || a >= 1e9)) return v.toExponential(3);
    return String(parseFloat(v.toPrecision(n || 6)));
  }
  function money(v) { return (Math.round(v * 100) / 100).toFixed(2); }
  function pct(v) { return nf(v * 100) + '%'; }
  function selAt(el, i) { var a = el.querySelectorAll('.tool-sel'); return a[i] ? a[i].value : ''; }
  function opts(list) {
    var s = '';
    for (var i = 0; i < list.length; i++) s += '<option value="' + list[i][0] + '">' + H.escHtml(list[i][1]) + '</option>';
    return s;
  }
  // 显式范围校验：不做 Math.max(0,…) 这类悄悄夹值，非法输入一定回一条带当前值的中文提示
  function numOf(el, i, label, lo, hi, optional) {
    var arr = el.querySelectorAll('.tool-num'), inp = arr[i];
    if (!inp) throw new Error('缺少输入框：' + label);
    var v = String(inp.value).trim();
    if (v === '') {
      if (optional) return null;
      throw new Error('请填写' + label + '（数字，允许范围 ' + lo + '–' + hi + '）');
    }
    var n = Number(v);
    if (!isFinite(n)) throw new Error(label + '不是合法数字：' + v);
    if (n < lo || n > hi) throw new Error(label + '请填写 ' + lo + '–' + hi + ' 之间的数值（当前为 ' + nf(n) + '）');
    return n;
  }

  /* =====================================================================
   * 内置表 1：支付平台手续费典型档
   * 依据来源 = 各平台「官方公开定价页」上最常见的线上交易档（2024–2025 常见值），
   * 不是签约价：费率随国家/地区、行业类目、月流水、签约时间、是否享受活动价而变，
   * 正式成本一律以商家后台的结算页/合同报价为准。下列每一条都需人工复核。
   *   cur   = 该档固定费所用币种（不做汇率换算）
   *   rate  = 百分比费率（小数）
   *   fixed = 每笔固定费（cur 计）
   *   cap   = 百分比部分封顶金额（0 = 不封顶；银联借记卡有封顶，贷记卡不封顶）
   *   cross = 跨境/国际卡加成（小数，作用于交易金额）
   *   inst  = 分期口径：'sub' 商家贴息按「每期费率×期数」；'bnpl' 整单固定比例
   *   instRate = 对应 inst 的典型费率（'sub' 为每期，'bnpl' 为整单）
   * ===================================================================== */
  var FEE_TIERS = [
    { id: 'stripe-us', name: 'Stripe 美国·线上卡/Link/Apple Pay', cur: 'USD', rate: 0.029, fixed: 0.35, cap: 0, cross: 0.015, inst: 'bnpl', instRate: 0.06,
      src: 'Stripe 美国公开定价页常见档 2.9% + $0.35；国际卡另加 1.5%；先买后付（Klarna/Affirm）商家侧常见 5.5%–7%，此处取 6%' },
    { id: 'stripe-eea', name: 'Stripe 欧洲经济区·本地卡', cur: 'EUR', rate: 0.015, fixed: 0.25, cap: 0, cross: 0.015, inst: 'bnpl', instRate: 0.06,
      src: 'Stripe EEA 公开定价页常见档 1.5% + €0.25；非 EEA 卡另加 1.5%（需复核）' },
    { id: 'stripe-uk', name: 'Stripe 英国·本地卡', cur: 'GBP', rate: 0.014, fixed: 0.20, cap: 0, cross: 0.015, inst: 'bnpl', instRate: 0.06,
      src: 'Stripe UK 公开定价页常见档 1.4% + £0.20；国际卡另加 1.5%（需复核）' },
    { id: 'paypal-us', name: 'PayPal 美国·标准结账', cur: 'USD', rate: 0.0349, fixed: 0.49, cap: 0, cross: 0.03, inst: 'bnpl', instRate: 0.0499,
      src: 'PayPal 美国商家标准结账常见档 3.49% + $0.49；Pay in 4 商家侧约 4.99% + 固定费；跨境货币转换加成 3%–4%，此处取 3%' },
    { id: 'paypal-eu', name: 'PayPal 欧盟/英国·线上结账', cur: 'EUR', rate: 0.029, fixed: 0.35, cap: 0, cross: 0.03, inst: 'bnpl', instRate: 0.03,
      src: 'PayPal 欧洲/英国线上结账典型档约 2.9% + €0.35（各国税率与固定费不同，需按国别复核）' },
    { id: 'ali-cn', name: '支付宝/微信·境内标准收单', cur: 'CNY', rate: 0.006, fixed: 0, cap: 0, cross: 0, inst: 'sub', instRate: 0.006,
      src: '境内标准商户服务费典型 0.6%（贷记卡/花呗分期贴息常见 0.6%/期，属商家贴息典型档，各行报价不同）' },
    { id: 'ali-calc', name: '支付宝/微信·境内优惠档（线上/小额）', cur: 'CNY', rate: 0.0038, fixed: 0, cap: 0, cross: 0, inst: 'sub', instRate: 0.006,
      src: '优惠类目/线上小额典型 0.38%，需资质或活动期，随时可能被取消（需复核）' },
    { id: 'union-db', name: '银联借记卡·境内商户（典型封顶价）', cur: 'CNY', rate: 0.005, fixed: 0, cap: 20, cross: 0, inst: 'none', instRate: 0,
      src: '96 费改后商户侧典型综合价：借记约 0.5%、单笔封顶约 20 元（发卡 0.35%/封顶 13 + 网络 0.0325%/封顶 3.25 + 收单市场调节），各收单机构报价不同' },
    { id: 'union-dj', name: '银联贷记卡·境内商户（不封顶）', cur: 'CNY', rate: 0.006, fixed: 0, cap: 0, cross: 0, inst: 'sub', instRate: 0.006,
      src: '贷记卡商户侧典型 0.6% 且不封顶；分期商家贴息 3/6/12 期常见约 1.8%/3.6%/7.2%（0.6%/期），以银行报价为准' },
    { id: 'ac-plus', name: 'Alipay+/微信境外收单·服务商典型报价', cur: 'USD', rate: 0.01, fixed: 0.10, cap: 0, cross: 0.01, inst: 'none', instRate: 0,
      src: '跨境钱包收单由服务商量级报价，常见 0.3%–1.5% + 小额固定费；此处取 1.0% + $0.10 仅作粗算，务必以服务商合同为准' }
  ];
  var FEE_CURS = [['USD', '美元 USD'], ['EUR', '欧元 EUR'], ['GBP', '英镑 GBP'], ['CNY', '人民币 CNY'], ['HKD', '港币 HKD'], ['SGD', '新币 SGD'], ['JPY', '日元 JPY'], ['AUD', '澳元 AUD'], ['CAD', '加元 CAD']];
  var FX_ADD = 0.03; // 跨境结算的货币转换/汇损加成量级：PayPal 公布 3%–4%，银行卡换汇常见 1%–3%。取 3% 仅作粗算。

  // ---------- 1. PayPal / Stripe 手续费试算 ----------
  H.def('PayPal / Stripe 手续费试算', '计算转换', '按内置典型费率档估算被扣与到手，含跨境与分期', '$', {
    title: 'PayPal / Stripe 手续费试算（内置典型费率档·粗算）',
    sample: '',
    // DOM 顺序：金额、额外调整（两个 tool-num）；下拉顺序：平台、币种、跨境、分期
    samples: ['100', '0'],
    sampleSel: ['stripe-us', 'USD', 'dom', '1'],
    mount: function (el) {
      el.innerHTML = '<div class="tool-bar">'
        + '<label class="tool-lbl">平台/档 <select class="tool-sel">' + opts(FEE_TIERS.map(function (t) { return [t.id, t.name]; })) + '</select></label>'
        + '<label class="tool-lbl">币种 <select class="tool-sel">' + opts(FEE_CURS) + '</select></label>'
        + '<label class="tool-lbl">交易性质 <select class="tool-sel"><option value="dom">本地收单（无跨境加成）</option><option value="xb">跨境交易（按档位加成）</option><option value="xbfx">跨境 + 需货币转换（另加 3%）</option></select></label>'
        + '<label class="tool-lbl">分期 <select class="tool-sel"><option value="1">不分期</option><option value="3">3 期</option><option value="6">6 期</option><option value="12">12 期</option></select></label>'
        + '</div>'
        + '<div class="tool-bar">'
        + '<label class="tool-lbl">交易金额 <input class="tool-num" type="number" step="any" value="100" style="width:120px" aria-label="交易金额"></label>'
        + '<label class="tool-lbl">额外费率调整（%，可为负） <input class="tool-num" type="number" step="any" value="0" style="width:110px" aria-label="额外费率调整"></label>'
        + '<button class="primary tool-run">算一下</button><button class="tool-copy">复制结果</button>'
        + '</div><pre class="tool-out"></pre>';

      H.bind(el, function () {
        var id = selAt(el, 0), cur = selAt(el, 1), mode = selAt(el, 2), per = Number(selAt(el, 3));
        var tier = null;
        for (var i = 0; i < FEE_TIERS.length; i++) if (FEE_TIERS[i].id === id) tier = FEE_TIERS[i];
        if (!tier) throw new Error('未识别的费率档，请重选平台');
        var amt = numOf(el, 0, '交易金额', 0.01, 1e8);
        var adj = numOf(el, 1, '额外费率调整（%）', -5, 20, true); if (adj === null) adj = 0;

        var L = [], sym = tier.cur;
        L.push('档位：' + tier.name + '（固定费以 ' + sym + ' 计）');
        L.push('内置依据：' + tier.src);
        L.push('');
        L.push('输入：交易金额 = ' + money(amt) + ' ' + cur + '（按档位本币 ' + sym + ' 同数值直接计算，未做汇率换算）');
        L.push('金额口径：这里填的是「顾客实付的成交额」（结算前金额），手续费从这笔里扣，到手 = 成交额 − 手续费；不是「你想净收 X」的目标值——后者要用下面的定价反推。');
        if (cur !== tier.cur) L.push('△ 币种不一致：所选 ' + cur + '，但固定费 ' + tier.fixed + ' ' + sym + ' 与费率都是该档本币口径，真实换算需按结算汇率另算，本工具不做汇差。');
        if (cur === 'JPY') L.push('△ 日元通常无小数位，此处仍按两位小数显示，仅作量级参考。');
        L.push('');

        // ① 百分比部分（含额外调整）
        var rate = tier.rate + adj / 100;
        if (rate < 0) throw new Error('调整后费率为负（' + pct(rate) + '），请把额外费率调整改到 -5% 以内');
        var pctPart = amt * rate, capNote = '';
        L.push('① 百分比费 = 金额 × 费率 = ' + money(amt) + ' × ' + nf(rate * 100) + '% = ' + money(pctPart) + ' ' + sym);
        L.push('     费率构成：档位基础 ' + pct(tier.rate) + ' + 调整 ' + nf(adj) + '% = ' + nf(rate * 100) + '%');
        if (tier.cap > 0) {
          if (pctPart > tier.cap) { capNote = '封顶生效：按 ' + tier.cap + ' ' + sym; L.push('     封顶生效（该档百分比部分封顶 ' + tier.cap + ' ' + sym + '），实取 ' + money(tier.cap)); pctPart = tier.cap; }
          else L.push('     未触及封顶（' + money(pctPart) + ' ≤ ' + tier.cap + ' ' + sym + '），按实值');
        }
        // ② 固定费
        var fixedPart = tier.fixed;
        L.push('② 每笔固定费 = ' + money(fixedPart) + ' ' + sym + '（与金额无关，小额交易被它抬高综合费率）');
        // ③ 跨境
        var crossPart = 0, crossNote = '', crossRate = 0;
        if (mode === 'xb') { crossRate = tier.cross; crossNote = '跨境加成 ' + pct(tier.cross) + '（档位内定义，国际卡常见 1.5%）'; }
        else if (mode === 'xbfx') { crossRate = tier.cross + FX_ADD; crossNote = '跨境加成 ' + pct(tier.cross) + ' + 货币转换/汇损 ' + pct(FX_ADD) + '（PayPal 公布 3%–4%、银行卡换汇 1%–3%，取 3% 粗算）'; }
        else crossNote = '本地收单，不计跨境与货币转换加成';
        crossPart = amt * crossRate;
        L.push('③ 跨境部分 = ' + money(amt) + ' × ' + nf(crossRate * 100) + '% = ' + money(crossPart) + ' ' + sym + '　（' + crossNote + '）');
        // ④ 分期
        var instPart = 0, instNote = '不分期';
        if (per > 1) {
          if (tier.inst === 'sub' && tier.instRate > 0) { instPart = amt * tier.instRate * per; instNote = '商家贴息口径：' + pct(tier.instRate) + '/期 × ' + per + ' 期 = ' + nf(tier.instRate * per * 100) + '%（境内银行/花呗分期的典型档，实际报价差异大）'; }
          else if (tier.inst === 'bnpl' && tier.instRate > 0) { instPart = amt * tier.instRate; instNote = '海外 BNPL 口径：整单固定 ' + pct(tier.instRate) + '（Pay in 4 / Klarna / Affirm 商家侧量级，不按分期数线性增长）'; }
          else instNote = '该档未内置分期费率，只算基础手续费——分期/贴息请向收单行或平台单独取报价';
          L.push('④ 分期部分 = ' + money(instPart) + ' ' + sym + '　（' + instNote + '）');
          if (instPart > 0) L.push('     买家侧：' + money(amt) + ' ÷ ' + per + ' = ' + money(amt / per) + ' /期（此处假设买家零息，商家承担全部贴息）');
        } else L.push('④ 分期部分 = 0（不分期）');

        var fee = pctPart + fixedPart + crossPart + instPart;
        var net = amt - fee, eff = amt > 0 ? fee / amt : 0;
        L.push('');
        L.push('合计被扣手续费 = ①+②+③+④ = ' + money(pctPart) + ' + ' + money(fixedPart) + ' + ' + money(crossPart) + ' + ' + money(instPart) + ' = ' + money(fee) + ' ' + sym);
        L.push('到手（净额）    = ' + money(amt) + ' − ' + money(fee) + ' = ' + money(net) + ' ' + sym);
        L.push('综合费率        = ' + money(fee) + ' ÷ ' + money(amt) + ' = ' + nf(eff * 100) + '%');
        var uplift = eff < 1 ? amt / (1 - eff) : Infinity;
        L.push('定价反推        = 想让到手 = ' + money(amt) + '，标价至少 ' + money(amt) + ' ÷ (1 − ' + nf(eff * 100) + '%) = ' + (isFinite(uplift) ? money(uplift) + ' ' + sym : '（费率已达 100%，无法反推）'));
        if (eff >= 0.25) L.push('△ 综合费率 ' + nf(eff * 100) + '% 偏高：多为金额太小（固定费摊不薄）或分期/跨境加成叠加，先确认档位是否选对。');
        L.push('');
        L.push('小额敏感性（同一档位的综合费率随金额变化，便于核对固定费的影响）：');
        var probes = [10, 30, 100, 300, 1000];
        for (var p = 0; p < probes.length; p++) {
          var a2 = probes[p], r2 = a2 * tier.rate;
          if (tier.cap > 0 && r2 > tier.cap) r2 = tier.cap;
          var c2 = (mode === 'xb' ? a2 * tier.cross : mode === 'xbfx' ? a2 * (tier.cross + FX_ADD) : 0);
          var i2 = per > 1 && tier.inst === 'sub' ? a2 * tier.instRate * per : (per > 1 && tier.inst === 'bnpl' ? a2 * tier.instRate : 0);
          L.push('  ' + a2 + ' ' + sym + ' → 扣 ' + money(r2 + tier.fixed + c2 + i2) + '（' + nf((r2 + tier.fixed + c2 + i2) / a2 * 100) + '%），到手 ' + money(a2 - r2 - tier.fixed - c2 - i2));
        }
        L.push('');
        L.push('能力边界（必须一起看，别只抄数字）：');
        L.push('· 上面所有费率与固定费来自文件顶部内置表的「公开定价页常见档」，只用于粗算选型与报价感受；');
        L.push('  实际费率随地区、行业类目、月流水、签约时间、活动价、是否享受优惠档变化，正式报价一律以平台官方结算页/合同为准。');
        L.push('· 本计算不含 VAT/GST/销售税（欧洲、英国等地的平台手续费通常按税前另收增值税），也不含结算汇率差与提现/汇费。');
        L.push('· 拒付争议费（chargeback）、退款不退手续费、月度结算费、币种二次转换、拒付保证金等未计入，实际成本通常更高。');
        L.push('· 跨境与货币转换在很多平台不是明码费率，而是折进汇率点差里，此处以加成百分比近似，误差可达 1–2 个百分点。');
        H.set(el, L.join('\n'));
      });
      H.bindCopy(el);
    }
  });

  /* =====================================================================
   * 内置表 2：五险一金典型比例与基数上下限
   * 依据来源 = 各市人社局/医保局/公积金中心 2024 年度公布口径的常见值（个人缴费部分），
   * 国家法定的个人养老 8%、医疗 2% 是稳定的；失业个人 0.2%–0.5%、公积金个人 5%–12% 因地因单位而异，
   * 「基数上下限」每年 6–7 月调整且每年都不一样，下表数值只是量级示例，一律需人工复核。
   * 单位侧（养老约 16%、医疗约 8%–10%（含已合并的生育）、失业约 0.5%、工伤 0.2%–1.9%、公积金同个人）
   * 只用于展示「企业总用工成本」，不进到手计算。
   * 字段口径：pension/medical = 个人养老 8%、医疗 2%（全国法定口径，稳定）；unemploy = 个人失业 0.2%–0.5%（各省自定）；
   * hf = 公积金个人比例默认值（法定区间 5%–12%，具体取值由单位在区间内定，表里只是常见档）；
   * medExtra = 按月定额的大额医疗/困难补助（少数城市有）；
   * cap/floor = 社保缴费基数上下限（一般为上年度全市社平工资的 300%/60%，每年 6–7 月重新公布——这是表里最容易过期的两列）；
   * u* = 单位侧比例（养老 16% 全国、医疗与工伤按各市口径）。
   * ===================================================================== */
  var CITY = [
    { id: '北京', pension: 0.08, medical: 0.02, medExtra: 3, unemploy: 0.005, hf: 0.12, cap: 33891, floor: 6821, uPension: 0.16, uMedical: 0.098, uUnemploy: 0.005, uInjury: 0.004 },
    { id: '上海', pension: 0.08, medical: 0.02, medExtra: 0, unemploy: 0.005, hf: 0.07, cap: 36921, floor: 7384, uPension: 0.16, uMedical: 0.095, uUnemploy: 0.005, uInjury: 0.004 },
    { id: '深圳', pension: 0.08, medical: 0.02, medExtra: 0, unemploy: 0.003, hf: 0.12, cap: 26421, floor: 4485, uPension: 0.14, uMedical: 0.05, uUnemploy: 0.007, uInjury: 0.002 },
    { id: '广州', pension: 0.08, medical: 0.02, medExtra: 0, unemploy: 0.002, hf: 0.12, cap: 27513, floor: 5284, uPension: 0.16, uMedical: 0.085, uUnemploy: 0.005, uInjury: 0.004 },
    { id: '杭州', pension: 0.08, medical: 0.02, medExtra: 0, unemploy: 0.005, hf: 0.12, cap: 24930, floor: 4462, uPension: 0.16, uMedical: 0.095, uUnemploy: 0.005, uInjury: 0.004 },
    { id: '成都', pension: 0.08, medical: 0.02, medExtra: 0, unemploy: 0.004, hf: 0.05, cap: 22555, floor: 4511, uPension: 0.16, uMedical: 0.085, uUnemploy: 0.005, uInjury: 0.003 }
  ];
  var BASIC = 5000; // 个人所得税月度基本减除费用 5000 元（2019 年新个税法，年度 6 万）
  // 月度税率表 = 综合所得年度七档表 ÷ 12（速算扣除数同除 12），2019-01-01 起口径
  var MBR = [[3000, 0.03, 0], [12000, 0.10, 210], [25000, 0.20, 1410], [35000, 0.25, 2660], [55000, 0.30, 4410], [80000, 0.35, 7160], [Infinity, 0.45, 15160]];
  function monthTax(x) {
    for (var i = 0; i < MBR.length; i++) if (x <= MBR[i][0]) return { idx: i, rate: MBR[i][1], quick: MBR[i][2], tax: x * MBR[i][1] - MBR[i][2] };
    return { idx: MBR.length - 1, rate: 0.45, quick: 15160, tax: x * 0.45 - 15160 };
  }
  // 年度七档（综合所得汇算 / 累计预扣法用）：2019-01-01 起口径，法定值，年度调整只动基数不动税率
  var ANBR = [[36000, 0.03, 0], [144000, 0.10, 2520], [300000, 0.20, 16920], [420000, 0.25, 31920], [660000, 0.30, 52920], [960000, 0.35, 85920], [Infinity, 0.45, 181920]];
  function annualTax(x) {
    for (var i = 0; i < ANBR.length; i++) if (x <= ANBR[i][0]) return { idx: i, rate: ANBR[i][1], quick: ANBR[i][2], tax: x * ANBR[i][1] - ANBR[i][2] };
    return { idx: ANBR.length - 1, rate: 0.45, quick: 181920, tax: x * 0.45 - 181920 };
  }

  // ---------- 2. 五险一金与到手工资估算 ----------
  H.def('五险一金与到手工资估算', '生活工具', '按内置城市典型比例与月度税率表估个人扣额与到手', '¥', {
    title: '五险一金与到手工资估算（典型比例·不是工资单）',
    sample: '',
    // DOM 顺序（tool-num）：月薪、社保基数、专项附加扣除、公积金个人比例、基数上限覆盖
    samples: ['15000', '15000', '2000', '12', '33891'],
    sampleSel: ['北京'],
    mount: function (el) {
      el.innerHTML = '<div class="tool-bar">'
        + '<label class="tool-lbl">城市 <select class="tool-sel">' + opts(CITY.map(function (c) { return [c.id, c.id + '（典型比例）']; })) + '</select></label>'
        + '<label class="tool-lbl">月薪（应发） <input class="tool-num" type="number" step="any" value="15000" style="width:110px" aria-label="月薪"></label>'
        + '<label class="tool-lbl">社保基数（留空=月薪） <input class="tool-num" type="number" step="any" value="" style="width:120px" aria-label="社保基数"></label>'
        + '<label class="tool-lbl">专项附加扣除（月） <input class="tool-num" type="number" step="any" value="0" style="width:110px" aria-label="专项附加扣除"></label>'
        + '</div>'
        + '<div class="tool-bar">'
        + '<label class="tool-lbl">公积金个人比例 %（留空=城市默认） <input class="tool-num" type="number" step="any" value="" style="width:120px" aria-label="公积金个人比例"></label>'
        + '<label class="tool-lbl">基数上限覆盖（留空=内置典型值） <input class="tool-num" type="number" step="any" value="" style="width:140px" aria-label="基数上限"></label>'
        + '<button class="primary tool-run">估算</button><button class="tool-copy">复制结果</button>'
        + '</div><pre class="tool-out"></pre>';

      // 换城市时把内置典型比例与上限直接显示出来，避免用户对着「默认空」猜
      el.querySelector('.tool-sel').onchange = function () {
        var c = cityOf(selAt(el, 0));
        var nums = el.querySelectorAll('.tool-num');
        nums[4].value = String(c.cap);
      };

      H.bind(el, function () {
        var c = cityOf(selAt(el, 0));
        var pay = numOf(el, 0, '月薪', 1, 1e6);
        var baseIn = numOf(el, 1, '社保基数', 1, 1e6, true);
        var extraDeduct = numOf(el, 2, '专项附加扣除（月）', 0, 30000);
        var hfIn = numOf(el, 3, '公积金个人比例（%）', 0, 24, true);
        var capIn = numOf(el, 4, '基数上限', 1000, 1e7, true);

        var base0 = baseIn === null ? pay : baseIn;
        var cap = capIn === null ? c.cap : capIn;
        var hf = (hfIn === null ? c.hf : hfIn / 100);
        var L = [], adj = [];
        L.push('城市：' + c.id + '　本次用的个人比例：养老 ' + pct(c.pension) + '、医疗 ' + pct(c.medical) + (c.medExtra ? ' + ' + money(c.medExtra) + ' 元/月定额' : '') + '、失业 ' + pct(c.unemploy) + '、公积金 ' + pct(hf) + '（比例由你填或取城市默认 ' + pct(c.hf) + '，法定区间 5%–12%）');
        L.push('比例依据：个人养老 8%、医疗 2% 是全国法定口径；失业个人 0.2%–0.5%、公积金 5%–12% 与各城市定额由地方规定——表内数值是各市公布口径的典型值，需人工复核');
        L.push('基数上下限：' + money(cap) + ' / ' + money(c.floor) + '（依据=上年度全市社平工资的 300% / 60% 一类规则，每年 6–7 月重发新数，这两列最容易过期；若你查到当年的新数，直接填进「基数上限覆盖」）');
        L.push('');

        var base = base0;
        if (base > cap) { base = cap; adj.push('△ 申报基数 ' + money(base0) + ' 超过本市上限 ' + money(cap) + '，按上限计（这是社保规定的封顶，不是把数字悄悄改小）：' + money(base0) + ' → ' + money(cap)); }
        if (base < c.floor) { adj.push('△ 申报基数 ' + money(base0) + ' 低于本市下限 ' + money(c.floor) + '，实际会按下限申报，本估算已按下限计：' + money(base0) + ' → ' + money(c.floor)); base = c.floor; }
        L.push('① 计缴基数 = ' + money(base) + '（填入 ' + money(base0) + (baseIn === null ? '，留空故取月薪' : '') + '）');
        if (adj.length) { for (var a = 0; a < adj.length; a++) L.push('   ' + adj[a]); }
        L.push('');

        var vPen = base * c.pension, vMed = base * c.medical + c.medExtra, vUn = base * c.unemploy, vHf = base * hf;
        L.push('② 个人扣额（基数 × 比例，逐项列出便于核对）：');
        L.push('   养老 ' + money(base) + ' × ' + pct(c.pension) + ' = ' + money(vPen));
        L.push('   医疗 ' + money(base) + ' × ' + pct(c.medical) + (c.medExtra ? ' + ' + money(c.medExtra) + '（定额）' : '') + ' = ' + money(vMed));
        L.push('   失业 ' + money(base) + ' × ' + pct(c.unemploy) + ' = ' + money(vUn));
        L.push('   工伤、生育：个人不缴费（生育险 2019 年起并入职工医保，由单位缴）');
        L.push('   公积金 ' + money(base) + ' × ' + pct(hf) + ' = ' + money(vHf) + '（法定区间一般 5%–12%，比例由单位在该区间选）');
        var ssTotal = vPen + vMed + vUn, pf = ssTotal + vHf;
        L.push('   个人五险一金合计 = ' + money(ssTotal) + ' + ' + money(vHf) + ' = ' + money(pf));
        L.push('');

        var tsRaw = pay - pf - BASIC - extraDeduct, taxable = tsRaw, tax = 0, mt = null;
        L.push('③ 应纳税所得额 = 应发 ' + money(pay) + ' − 个人五险一金 ' + money(pf) + ' − 基本减除 ' + BASIC + ' − 专项附加 ' + money(extraDeduct) + ' = ' + money(tsRaw));
        if (taxable <= 0) {
          L.push('   上式为负 → 按 0 计税（不是悄悄夹掉：' + money(tsRaw) + ' 记作 0），本月个税 0；差额不会在这里退，走年度汇算多退少补');
          taxable = 0;
        } else {
          mt = monthTax(taxable);
          tax = Math.max(0, mt.tax);
          L.push('   第 ' + (mt.idx + 1) + ' 档：× ' + pct(mt.rate) + ' − 速算扣除数 ' + money(mt.quick) + ' = ' + money(mt.tax));
          if (mt.tax < 0) L.push('   该档速算扣除数把税额压到负数，按 0 计');
        }
        L.push('   个税 = ' + money(tax));
        L.push('');

        var take = pay - pf - tax;
        L.push('④ 到手（月）= ' + money(pay) + ' − 五险一金 ' + money(pf) + ' − 个税 ' + money(tax) + ' = ' + money(take));
        L.push('   显性扣除率 = (' + money(pf) + ' + ' + money(tax) + ') ÷ ' + money(pay) + ' = ' + nf((pf + tax) / pay * 100, 4) + '%（只算个人扣项与税，不含单位缴的部分）');
        L.push('');

        var uPen = base * c.uPension, uMed = base * c.uMedical, uUn = base * c.uUnemploy, uInj = base * c.uInjury, uHf = base * hf;
        var uTotal = uPen + uMed + uUn + uInj + uHf;
        L.push('⑤ 单位侧（按同一基数，工伤/生育也由单位缴；只反映用工成本，不进你的到手）：');
        L.push('   养老 ' + pct(c.uPension) + ' = ' + money(uPen) + '、医疗(含生育) ' + pct(c.uMedical) + ' = ' + money(uMed) + '、失业 ' + pct(c.uUnemploy) + ' = ' + money(uUn) + '、工伤 ' + pct(c.uInjury) + ' = ' + money(uInj) + '、公积金 ' + pct(hf) + ' = ' + money(uHf));
        L.push('   单位五险一金合计 = ' + money(uTotal) + ' 元/月（企业总用工成本 ≈ 应发 ' + money(pay) + ' + 单位 ' + money(uTotal) + ' = ' + money(pay + uTotal) + ' 元/月）');
        L.push('   公积金双边合计进你个人账户（同基数、同比例，单位那份等额）：个人 ' + money(vHf) + ' + 单位 ' + money(uHf) + ' = ' + money(vHf + uHf) + ' 元/月，年 ' + money((vHf + uHf) * 12) + ' 元。这部分不在「到手现金」里，但确实是你的钱（房租提取、购房贷款、退休提取都走它）。');
        L.push('');

        var cumTaxPrev = 0, janTax = 0, decTax = 0, yearTax = 0, mSteps = [];
        for (var mm = 1; mm <= 12; mm++) {
          var cumTs = Math.max(0, (pay - pf - extraDeduct) * mm - BASIC * mm);
          var cumTax = annualTax(cumTs).tax;                       // 累计所得直接套年度七档
          var mTax = Math.max(0, cumTax - cumTaxPrev);             // 当月应预扣 = 累计应纳税 − 已预扣
          cumTaxPrev = cumTax;
          if (mm === 1) janTax = mTax;
          if (mm === 12) decTax = mTax;
          if (mm === 1 || mm === 2 || mm === 6 || mm === 11 || mm === 12) mSteps.push('     ' + mm + ' 月：累计应纳税所得额 ' + money(cumTs) + ' → 第 ' + (annualTax(cumTs).idx + 1) + ' 档，累计应纳税 ' + money(cumTax) + ' − 已扣 ' + money(cumTax - mTax) + ' = 当月扣 ' + money(mTax));
        }
        yearTax = cumTaxPrev;
        L.push('⑥ 全年口径：');
        L.push('   简单平摊（本月 × 12）：应发 ' + money(pay * 12) + '、五险一金 ' + money(pf * 12) + '、个税 ' + money(tax * 12) + '、到手 ' + money(take * 12));
        L.push('   累计预扣法（更接近真实工资条，年内前低后高）：1 月扣 ' + money(janTax) + ' → 12 月扣 ' + money(decTax) + '，全年个税 ' + money(yearTax) + '，全年到手 ' + money(pay * 12 - pf * 12 - yearTax));
        for (var ms = 0; ms < mSteps.length; ms++) L.push(mSteps[ms]);
        L.push('   两种口径的全年总额相同（月度表本就是年度表 ÷ 12），差别只在月内分布：累计预扣前期少扣、后期跳档多扣，所以逐月到手现金会变，全年应缴总额由年度汇算最终确定（多退少补）');
        L.push('   年度实际代缴总额 = 个人 ' + money((pf + tax) * 12) + '（社保 ' + money(pf * 12) + ' + 个税 ' + money(tax * 12) + '）+ 单位 ' + money(uTotal * 12) + ' = ' + money((pf + tax) * 12 + uTotal * 12) + ' 元');
        L.push('   年度总账单：应发 ' + money(pay * 12) + ' − 个人五险一金 ' + money(pf * 12) + ' − 个税 ' + money(tax * 12) + ' = 到手现金 ' + money(take * 12) + '；再加公积金双边入账 ' + money((vHf + uHf) * 12) + '（含单位那份，进你个人账户）= ' + money(take * 12 + (vHf + uHf) * 12) + ' 元；企业全年总成本 ' + money((pay + uTotal) * 12) + ' 元');
        L.push('');
        L.push('税率表（两套都列出来，便于和工资条/汇算对照）：');
        L.push('   月度七档（= 年度表 ÷ 12，本工具的月税用它）：≤3000 3%(0)｜≤12000 10%(210)｜≤25000 20%(1410)｜≤35000 25%(2660)｜≤55000 30%(4410)｜≤80000 35%(7160)｜>80000 45%(15160)');
        L.push('   年度七档（综合所得汇算用）：≤36000 3%(0)｜≤144000 10%(2520)｜≤300000 20%(16920)｜≤420000 25%(31920)｜≤660000 30%(52920)｜≤960000 35%(85920)｜>960000 45%(181920)');
        L.push('   内置校验：年度应纳税所得额 222222 元套年度表 = 222222×20% − 16920 = ' + money(annualTax(222222).tax) + ' 元（税务教程里的常见示例数）；'
          + '月度 3000 / 3001 元分界 = ' + money(monthTax(3000).tax) + ' / ' + money(monthTax(3001).tax) + ' 元（3% 与 10% 档的接缝，速算扣除数保证这里不断档）');
        L.push('');
        L.push('这是估算，不是工资单（差异主要来自以下几条）：');
        L.push('· 实际工资按月「累计预扣预缴」：把 1–N 月的累计应纳税所得额直接套年度七档、再减年内已扣，所以同样月薪下 1 月扣得少、年底扣得多（见上面 ⑥ 的首末月对比）；月度平摊只是量级参考，年度汇算以个税 APP 为准。');
        L.push('· 比例与基数上下限是内置典型值：每年调整、各城市档次不同（如深圳/广州医保有一档二档之分、公积金比例 5%–12% 由单位定、部分城市另有大病互助、取暖/工会费等扣项）。');
        L.push('· 未含全年一次性奖金单独计税、股权激励、企业年金/职业年金、补充公积金、商业健康险税优、个人养老金扣除、租房/房贷利息等专项附加的月均拆法，也未含加班费、津贴、报销。');
        L.push('· 未含社保年度调基（一般 7 月按上年度月平均工资重核）与单位按最低基数申报的违规情形——后者到手会更高但影响养老/医保待遇。');
        H.set(el, L.join('\n'));
      });
      H.bindCopy(el);
    }
  });
  function cityOf(id) {
    for (var i = 0; i < CITY.length; i++) if (CITY[i].id === id) return CITY[i];
    throw new Error('未识别的城市档位，请重选');
  }

  /* =====================================================================
   * 内置表 3：3D 打印材料密度与典型单价
   * 密度 = 材料学常见值（PLA 1.24、PETG 1.27、ABS 1.04、TPU 约 1.21、PA12 1.01、PC 1.20、树脂 1.10–1.15 g/cm³），
   * 单价 = 国内电商 1 kg 装典型价的中间值（品牌/批量/色系差异 ±50% 都正常），两条都需人工复核。
   * 成形速率与循环参数是经验值：FDM 0.4mm 喷嘴 / 0.2mm 层高 / 50mm/s 的理论挤出约 14.4 cm³/h，
   * 考虑外壳、回抽、空程、降温，实际平均 5–10 cm³/h，默认取 8（保守偏慢）。
   * ===================================================================== */
  var MATS = [
    { id: 'pla', name: 'PLA 聚乳酸', proc: 'fdm', dens: 1.24, price: 80 },
    { id: 'petg', name: 'PETG', proc: 'fdm', dens: 1.27, price: 100 },
    { id: 'abs', name: 'ABS', proc: 'fdm', dens: 1.04, price: 90 },
    { id: 'tpu', name: 'TPU 95A 柔性', proc: 'fdm', dens: 1.21, price: 180 },
    { id: 'pa12', name: 'PA12 / 尼龙', proc: 'fdm', dens: 1.01, price: 260 },
    { id: 'pc', name: 'PC 聚碳酸酯', proc: 'fdm', dens: 1.20, price: 170 },
    { id: 'resin', name: '光固化标准树脂', proc: 'sla', dens: 1.10, price: 150 },
    { id: 'resin-tough', name: '光固化韧性(类ABS)树脂', proc: 'sla', dens: 1.15, price: 220 },
    { id: 'resin-wash', name: '光固化水洗树脂', proc: 'sla', dens: 1.10, price: 180 }
  ];
  var SLA_LAYER = 0.05;   // 默认层高 mm（常见 0.025–0.1）
  var SLA_CYCLE = 6;      // 每层循环秒数：曝光约 2.5s + 抬起/复位/排液约 3.5s（屏显机型差异大）

  // ---------- 3. 3D 打印用料与成本计算 ----------
  H.def('3D 打印用料与成本计算', '开发工具', '按体积或外接尺寸+填充率估克重、耗材与单件成本', '⬢', {
    title: '3D 打印用料与成本估算（几何近似·切片实测会更省或更费）',
    sample: '',
    // tool-num 顺序：体积、长、宽、高、外接盒充满%、填充率%、壁厚mm、支撑加成%、失败率%、速率cm³/h、功率W、电价、手填时间h、其它成本、单价覆盖
    samples: [null, '100', '60', '40', '55', '20', '0.9', '10', '5', '8', '150', '0.6', null, null, null],
    sampleSel: ['pla', 'dims'],
    mount: function (el) {
      el.innerHTML = '<div class="tool-bar">'
        + '<label class="tool-lbl">材料 <select class="tool-sel">' + opts(MATS.map(function (m) { return [m.id, m.name + '（密度 ' + m.dens + ' g/cm³，约 ' + m.price + ' 元/kg）']; })) + '</select></label>'
        + '<label class="tool-lbl">用料来源 <select class="tool-sel"><option value="dims">按外接长宽高 + 填充率</option><option value="vol">直接给体积 cm³（切片软件报告值/实心体积）</option></select></label>'
        + '</div>'
        + '<div class="tool-bar">'
        + '<label class="tool-lbl">体积 cm³ <input class="tool-num" type="number" step="any" value="" style="width:90px" aria-label="体积"></label>'
        + '<label class="tool-lbl">长 mm <input class="tool-num" type="number" step="any" value="100" style="width:80px" aria-label="长"></label>'
        + '<label class="tool-lbl">宽 mm <input class="tool-num" type="number" step="any" value="60" style="width:80px" aria-label="宽"></label>'
        + '<label class="tool-lbl">高 mm <input class="tool-num" type="number" step="any" value="40" style="width:80px" aria-label="高"></label>'
        + '<label class="tool-lbl">模型占外接盒 % <input class="tool-num" type="number" step="any" value="55" style="width:90px" aria-label="模型占外接盒"></label>'
        + '</div>'
        + '<div class="tool-bar">'
        + '<label class="tool-lbl">填充率 % <input class="tool-num" type="number" step="any" value="20" style="width:80px" aria-label="填充率"></label>'
        + '<label class="tool-lbl">壁厚 mm <input class="tool-num" type="number" step="any" value="0.9" style="width:80px" aria-label="壁厚"></label>'
        + '<label class="tool-lbl">支撑/裙边加成 % <input class="tool-num" type="number" step="any" value="10" style="width:90px" aria-label="支撑加成"></label>'
        + '<label class="tool-lbl">失败率 % <input class="tool-num" type="number" step="any" value="5" style="width:80px" aria-label="失败率"></label>'
        + '<label class="tool-lbl">成形速率 cm³/h <input class="tool-num" type="number" step="any" value="8" style="width:90px" aria-label="成形速率"></label>'
        + '</div>'
        + '<div class="tool-bar">'
        + '<label class="tool-lbl">机器平均功率 W <input class="tool-num" type="number" step="any" value="150" style="width:90px" aria-label="功率"></label>'
        + '<label class="tool-lbl">电价 元/kWh <input class="tool-num" type="number" step="any" value="0.6" style="width:90px" aria-label="电价"></label>'
        + '<label class="tool-lbl">手填打印时间 h（留空=用估算） <input class="tool-num" type="number" step="any" value="" style="width:110px" aria-label="打印时间"></label>'
        + '<label class="tool-lbl">每件其它成本 元 <input class="tool-num" type="number" step="any" value="" style="width:100px" aria-label="其它成本"></label>'
        + '<label class="tool-lbl">单价覆盖 元/kg（留空=内置） <input class="tool-num" type="number" step="any" value="" style="width:120px" aria-label="单价覆盖"></label>'
        + '<button class="primary tool-run">估算</button><button class="tool-copy">复制结果</button>'
        + '</div><pre class="tool-out"></pre>';

      H.bind(el, function () {
        var mid = selAt(el, 0), mode = selAt(el, 1), m = null;
        for (var i = 0; i < MATS.length; i++) if (MATS[i].id === mid) m = MATS[i];
        if (!m) throw new Error('未识别的材料，请重选');
        var useDims = mode === 'dims', isFdm = m.proc === 'fdm';
        var vol = numOf(el, 0, '体积（cm³）', 0.01, 1e5, useDims);
        var len = numOf(el, 1, '长（mm）', 0.5, 2000, !useDims);
        var wid = numOf(el, 2, '宽（mm）', 0.5, 2000, !useDims);
        var hei = numOf(el, 3, '高（mm）', 0.5, 2000, !useDims);
        var boxFill = numOf(el, 4, '模型占外接盒（%）', 5, 100, !useDims);
        var infill = numOf(el, 5, '填充率（%）', 5, 100, !(useDims && isFdm));
        var wall = numOf(el, 6, '壁厚（mm）', 0.2, 3, !(useDims && isFdm));
        var sup = numOf(el, 7, '支撑/裙边加成（%）', 0, 100);
        var fail = numOf(el, 8, '失败率（%）', 0, 95);
        var rate = numOf(el, 9, '成形速率（cm³/h）', 0.5, 50, !isFdm);
        var watt = numOf(el, 10, '机器平均功率（W）', 5, 3000);
        var elec = numOf(el, 11, '电价（元/kWh）', 0.01, 10);
        var tFix = numOf(el, 12, '手填打印时间（h）', 0.01, 2000, true);
        var other = numOf(el, 13, '每件其它成本（元）', 0, 1e5, true); if (other === null) other = 0;
        var price = numOf(el, 14, '耗材单价（元/kg）', 1, 5000, true); if (price === null) price = m.price;

        var L = [], solidV, plastV, surf = 0, shellV = 0;
        L.push('材料：' + m.name + '　工艺：' + (m.proc === 'fdm' ? 'FDM 熔融沉积' : 'SLA/DLP 光固化') + '　密度 ' + m.dens + ' g/cm³（依据：材料物性手册典型值，同一牌号不同厂家能差 2%–5%）　单价 ' + money(price) + ' 元/kg'
          + (price === m.price ? '（依据：国内电商 1 kg 装公开售价的常见中位区间，只用于量级比较，随品牌/批量/色系波动 ±50%，需复核）' : '（用了你填的覆盖值，以你手上那卷/那瓶的实际价为准）'));
        L.push('');

        if (mode === 'vol') {
          solidV = vol; plastV = vol;
          L.push('① 体积口径：直接采用 ' + nf(vol) + ' cm³。注意这两个口径差很多：');
          L.push('   · 若填的是「切片软件报告的耗材用量」→ 外壳/填充/支撑已含在内，本工具不再叠加壁厚与填充率，支撑加成可填 0；');
          L.push('   · 若填的是「CAD 实心模型体积」→ 这是最费的情况，FDM 件实际会因填充而远小于它，请改用『按外接尺寸』模式更贴近现实。');
          L.push('   该模式下长/宽/高、充满度、填充率、壁厚不参与计算（树脂件仍需要高度才能估时间）。');
          L.push('');
          L.push('② 塑料体积 V = ' + nf(vol) + ' cm³（该模式下不做外壳/填充拆解）');
        } else {
          var vBox = len * wid * hei / 1000;
          solidV = vBox * boxFill / 100;
          surf = 2 * (len * wid + len * hei + wid * hei) / 100; // cm²
          L.push('① 外接盒体积 = ' + nf(len) + ' × ' + nf(wid) + ' × ' + nf(hei) + ' = ' + nf(len * wid * hei) + ' mm³ = ' + nf(vBox) + ' cm³');
          L.push('   实体体积 ≈ 外接盒 × 充满度 = ' + nf(vBox) + ' × ' + nf(boxFill / 100) + ' = ' + nf(solidV) + ' cm³（充满度是把「盒子」变成「模型」的唯一旋钮：方块/壳体件接近 80–95，人偶、骨架、镂空件 20–50）');
        L.push('     拿不准就填高不填低：充满度填小 → 用料与成本算少，实际打印会更贵而不是更省');
          if (m.proc === 'sla') {
            plastV = solidV;
            L.push('');
            L.push('② 树脂件按实心计：V = ' + nf(plastV) + ' cm³（光固化通常不做填充，抽真空/中空件请自行按壁厚折算，否则成本会被高估）');
          } else {
            shellV = surf * wall / 10;
            L.push('   件表面积近似（取外接盒表面积）S = 2×(长宽+长高+宽高) = ' + nf(surf) + ' cm²（不规则件会高估 10%–40%，因此外壳用量偏高一些）');
            L.push('');
            L.push('② 外壳体积 = S × 壁厚 = ' + nf(surf) + ' cm² × ' + nf(wall / 10) + ' cm = ' + nf(shellV) + ' cm³');
            var coreRaw = solidV - shellV, coreV = Math.max(0, coreRaw);
            L.push('   内部体积 = 实体 − 外壳 = ' + nf(solidV) + ' − ' + nf(shellV) + ' = ' + nf(coreRaw) + ' cm³'
              + (coreRaw < 0 ? '　→ 负数按 0 计：壁厚已经吃掉整个模型，说明件太小/壁厚太厚，塑料体积等于外壳体积，成本只会更高' : '（实体里能被填充的空腔）'));
            plastV = shellV + coreV * infill / 100;
            L.push('   塑料体积 = 外壳 + 内部 × 填充率 = ' + nf(shellV) + ' + ' + nf(coreV) + ' × ' + nf(infill / 100) + ' = ' + nf(plastV) + ' cm³');
          }
        }

        var g0 = plastV * m.dens;
        var gSup = g0 * (1 + sup / 100);
        var gFinal = gSup / (1 - fail / 100);
        L.push('');
        L.push('③ 理论克重 = ' + nf(plastV) + ' cm³ × ' + m.dens + ' g/cm³ = ' + nf(g0) + ' g');
        L.push('   含支撑/裙边 = ×(1 + ' + nf(sup) + '%) = ' + nf(gSup) + ' g（复杂悬空件这个系数能到 30%–80%）');
        L.push('   计入失败率 = ÷(1 − ' + nf(fail) + '%) = ' + nf(gFinal) + ' g（每件合格品要摊掉的耗材，失败率 20% 就是多花 25%）');
        var matCost = gFinal / 1000 * price;

        // 时间
        var hours = tFix, timeHow = '采用你手填的时间';
        if (hours === null) {
          if (m.proc === 'fdm') { hours = plastV / rate; timeHow = '塑料体积 ÷ 平均成形速率 = ' + nf(plastV) + ' ÷ ' + nf(rate) + ' cm³/h'; }
          else {
            var hh = (mode === 'dims') ? hei : 0;
            if (!(hh > 0)) throw new Error('光固化用「直接给体积」模式时无法估时间：请切到『按外接尺寸』填 Z 高度，或在「手填打印时间」里直接给小时数');
            var layers = hh / SLA_LAYER;
            hours = layers * SLA_CYCLE / 3600;
            timeHow = '层数 × 每层循环：' + nf(hh) + ' mm ÷ ' + SLA_LAYER + ' mm = ' + nf(layers) + ' 层 × ' + SLA_CYCLE + ' s';
          }
        }
        var elecCost = watt * hours / 1000 * elec / (1 - fail / 100);
        var otherCost = other / (1 - fail / 100);
        L.push('');
        L.push('④ 时间估算（极其粗糙，只用于横向比较与排产感受）：' + timeHow + ' = ' + nf(hours, 3) + ' h（约 ' + nf(hours * 60, 3) + ' 分钟）');
        L.push('   交叉核对：平均耗材速度 = ' + nf(plastV / hours, 3) + ' cm³/h、=' + nf(gFinal / hours, 3) + ' g/h');
        L.push('   电耗时同样按失败率摊：' + nf(watt) + ' W × ' + nf(hours, 3) + ' h ÷ 1000 × ' + nf(elec) + ' 元/kWh ÷ (1 − ' + nf(fail) + '%) = ' + money(elecCost) + ' 元');
        L.push('');
        L.push('⑤ 单件合格品成本：');
        L.push('   耗材   ' + money(matCost) + ' 元（' + nf(gFinal) + ' g × ' + money(price) + ' 元/kg）');
        L.push('   电费   ' + money(elecCost) + ' 元');
        L.push('   其它   ' + money(otherCost) + ' 元（人工/喷嘴/离型膜/后处理，你填 ' + money(other) + ' 元/件，同样除以良率）');
        L.push('   合计   ' + money(matCost + elecCost + otherCost) + ' 元　其中耗材占 ' + nf(matCost / (matCost + elecCost + otherCost) * 100, 4) + '%');
        L.push('   若按 3 倍加价出货，参考售价 ≈ ' + money((matCost + elecCost + otherCost) * 3) + ' 元（仅示意，定价还要看后处理与失败重试）');
        L.push('');
        L.push('能力边界（这些工具算不出来的东西，别当它算准了）：');
        L.push('· 几何体积 ≠ 切片用量：外壳层数、顶底实心层、桥接、支撑塔、回抽与擦拭都会让切片报告的耗材量比几何值高 10%–80%；请以切片软件（Cura/PrusaSlicer/Bambu Studio）报告的克重为准，本工具用于打之前的量级判断与比价。');
        L.push('· 时间估算误差在 ±2–3 倍很正常：机型、喷嘴直径、层高、打印速度、腔温、多件排布的支撑都未建模。');
        L.push('· 树脂件另计安全与后处理成本：异丙醇/清洗、二次固化、手套与废液处理、料槽与 FEP 膜损耗、机器折旧，且树脂密度与收缩率随批次变；本工具只算料与电。');
        L.push('· 材料参数（密度、单价）是内置典型值，实际以你手上那卷/那瓶的规格书为准；单价差异 50% 会直接搬动成本结论。');
        H.set(el, L.join('\n'));
      });
      H.bindCopy(el);
    }
  });

  /* =====================================================================
   * 内置表 4：板材介电常数典型值（1 MHz–10 GHz 量级的设计值，需复核）
   *   FR-4 4.2/4.4/4.6：常用板材含玻纤布与胶含量不同，同一张板子 厚铜/薄铜、不同方向的实测值都能差 0.2–0.4
   *   FR-4 高 Tg 高速料 3.7：如松香/改性体系的中-loss 料
   *   Rogers RO4350B 3.66、RO4003C 3.38：厂商 Z 轴方向设计值（10 GHz），随频率与铜箔粗糙度上移
   *   PTFE / RT/duroid 类 2.20：高频板材，实测值与频率强相关
   *   聚酰亚胺 3.5、铝基（金属基板）介质 3.0：常见量级值
   * 说明：这些数字只用于选型阶段的量级估算；阻抗控制必须让板厂出叠层图并用场论工具复核。
   * ===================================================================== */
  var SUBSTRATES = [
    ['fr444', 'FR-4 常规　Er≈4.4'], ['fr442', 'FR-4 薄胶/高玻纤　Er≈4.2'], ['fr446', 'FR-4 厚铜/高胶　Er≈4.6'],
    ['fr437', 'FR-4 中损耗高速料　Er≈3.7'], ['ro4350', 'Rogers RO4350B　Er≈3.66'], ['ro4003', 'Rogers RO4003C　Er≈3.38'],
    ['ptfe', 'PTFE / RT/duroid 类　Er≈2.20'], ['pi', '聚酰亚胺　Er≈3.5'], ['mc', '铝基介质　Er≈3.0'],
    ['custom', '自定义（直接用下面的 Er）']
  ];
  var ER_OF = { custom: null, fr444: 4.4, fr442: 4.2, fr446: 4.6, fr437: 3.7, ro4350: 3.66, ro4003: 3.38, ptfe: 2.2, pi: 3.5, mc: 3.0 };
  var MIL_MM = 0.0254;      // 1 mil = 0.0254 mm
  var OZ_MIL = 1.37007874;  // 1 oz 铜 = 34.8 µm ≈ 1.37 mil（裸箔，电镀/蚀刻后成品铜另有出入）

  // 外层微带（Wheeler / Hammerstad–Stepanyk 近似；εe 用 Hammerstad–Østergaard 有效介电常数）
  function microZ(er, w, h) {
    var u = w / h, F = 1 / Math.sqrt(1 + 12 * h / w), ee = (er + 1) / 2 + (er - 1) / 2 * F, z;
    if (u >= 1) z = 120 * Math.PI / (Math.sqrt(ee) * (u + 1.393 + 0.667 * Math.log(u + 1.444)));
    else z = 60 / Math.sqrt(ee) * Math.log(8 / u + 0.25 * u);
    return { z: z, ee: ee, u: u, F: F, broad: u >= 1 };
  }
  // IPC-2141 窄条微带公式（含铜厚，与上式互为交叉核对；标称适用 0.1 ≤ W/H ≤ 1、1 ≤ Er ≤ 15）
  function microIpcZ(er, w, h, t) { return 87 / Math.sqrt(er + 1.414) * Math.log(5.98 * h / (0.8 * w + t)); }
  // 对称带状线（IPC-2141 常用式；b 为走线到单侧参考平面的介质厚）
  function stripZ(er, w, b, t) { return 60 / Math.sqrt(er) * Math.log(1.9 * (2 * b + t) / (0.8 * w + t)); }
  function solveW(f, target) {
    var lo = 0.02, hi = 2000;
    if (f(lo) < target) return { w: null, why: '目标阻抗高于该几何下限所能实现的最高阻抗（W→0 时约 ' + nf(f(lo), 4) + ' Ω），请把介质改薄或 Er 改小' };
    if (f(hi) > target) return { w: null, why: '目标阻抗低于该几何上限所能实现的最低阻抗（W→∞ 时约 ' + nf(f(hi), 4) + ' Ω），请把介质减薄或换低 Er 板材' };
    for (var i = 0; i < 200; i++) { var m = (lo + hi) / 2; if (f(m) > target) lo = m; else hi = m; }
    return { w: (lo + hi) / 2, why: '' };
  }

  // ---------- 4. PCB 微带线阻抗计算 ----------
  H.def('PCB 微带线阻抗计算', '开发工具', '微带/带状线特性阻抗正算，并按目标阻抗反算建议线宽', 'Ω', {
    title: 'PCB 微带/带状线特性阻抗（近似公式·选型参考）',
    sample: '',
    // tool-num 顺序：Er、线宽 mil、介质厚 mil、铜厚 oz、目标阻抗 Ω
    samples: ['4.4', '15', '7.87', '1', '50'],
    sampleSel: ['micro', 'fr444'],
    mount: function (el) {
      el.innerHTML = '<div class="tool-bar">'
        + '<label class="tool-lbl">模式 <select class="tool-sel"><option value="micro">外层微带（单参考平面）</option><option value="strip">内层带状线（上下双参考平面）</option></select></label>'
        + '<label class="tool-lbl">板材 <select class="tool-sel">' + opts(SUBSTRATES) + '</select></label>'
        + '<label class="tool-lbl">Er <input class="tool-num" type="number" step="any" value="4.4" style="width:80px" aria-label="介电常数"></label>'
        + '</div>'
        + '<div class="tool-bar">'
        + '<label class="tool-lbl">线宽 W（mil） <input class="tool-num" type="number" step="any" value="15" style="width:90px" aria-label="线宽"></label>'
        + '<label class="tool-lbl">介质厚 H（mil；带状线时 = 走线到单侧参考平面的厚度） <input class="tool-num" type="number" step="any" value="7.87" style="width:100px" aria-label="介质厚"></label>'
        + '<label class="tool-lbl">铜厚（oz） <input class="tool-num" type="number" step="any" value="1" style="width:80px" aria-label="铜厚"></label>'
        + '<label class="tool-lbl">目标阻抗 Ω（留空=不反算） <input class="tool-num" type="number" step="any" value="" style="width:110px" aria-label="目标阻抗"></label>'
        + '<button class="primary tool-run">算阻抗</button><button class="tool-copy">复制结果</button>'
        + '</div><pre class="tool-out"></pre>';
      // 选板材就顺手把 Er 写进输入框（自定义档不动）
      el.querySelectorAll('.tool-sel')[1].onchange = function () {
        var v = ER_OF[selAt(el, 1)];
        if (v !== null && v !== undefined) el.querySelectorAll('.tool-num')[0].value = String(v);
      };

      H.bind(el, function () {
        var mode = selAt(el, 0), er = numOf(el, 0, '介电常数 Er', 1.2, 25);
        var w = numOf(el, 1, '线宽 W（mil）', 0.5, 500), h = numOf(el, 2, '介质厚 H（mil）', 0.5, 500);
        var oz = numOf(el, 3, '铜厚（oz）', 0.1, 6), t = oz * OZ_MIL, tgt = numOf(el, 4, '目标阻抗（Ω）', 5, 250, true);
        var L = [], A, B;
        L.push('模式：' + (mode === 'micro' ? '外层微带（信号在表层，下方一个参考平面，上方是空气/阻焊）' : '内层带状线（埋在介质里，上下各一个参考平面）') + '　板材 Er = ' + nf(er) + '（内置典型值，实测随频率、玻纤布型号、胶含量与铜箔粗糙度变化）');
        L.push('输入：W = ' + nf(w) + ' mil（' + nf(w * MIL_MM, 4) + ' mm）　H = ' + nf(h) + ' mil（' + nf(h * MIL_MM, 4) + ' mm）　铜厚 = ' + nf(oz) + ' oz = ' + nf(t) + ' mil（' + nf(t * MIL_MM, 4) + ' mm，1 oz≈34.8 µm，电镀/蚀刻后成品铜会偏厚）');
        L.push('');
        if (mode === 'micro') {
          A = microZ(er, w, h); B = microIpcZ(er, w, h, t);
          L.push('主公式（Wheeler 微带 + Hammerstad–Østergaard 有效介电常数，即常称的 Hammerstad–Stepanyk 近似）：');
          L.push('  W/H = ' + nf(w) + ' ÷ ' + nf(h) + ' = ' + nf(A.u, 5) + '　→ 用' + (A.broad ? '宽条式（W/H ≥ 1）' : '窄条式（W/H < 1）'));
          L.push('  F = 1/√(1 + 12·H/W) = ' + nf(A.F, 5));
          L.push('  εe = (Er+1)/2 + (Er−1)/2·F = ' + nf(A.ee, 5));
          if (A.broad) L.push('  Z0 = 120π / [ √εe · (W/H + 1.393 + 0.667·ln(W/H + 1.444)) ] = ' + nf(A.z, 5) + ' Ω');
          else L.push('  Z0 = 60/√εe · ln(8·H/W + 0.25·W/H) = ' + nf(A.z, 5) + ' Ω');
          L.push('');
          L.push('交叉核对（IPC-2141 含铜厚式，窄条标称适用域 0.1 ≤ W/H ≤ 1、1 ≤ Er ≤ 15' + (A.u > 1 ? '，此处 W/H>1 属外推，只作参考' : '') + '）：');
          L.push('  Z0 = 87/√(Er+1.414) · ln(5.98·H/(0.8W+T)) = ' + nf(B, 5) + ' Ω');
          L.push('  两式差 ' + nf(Math.abs(A.z - B) / A.z * 100, 3) + '%（含铜厚的一条通常偏低，因为 0.8W+T 把有效导体变宽了）。'
            + (Math.abs(A.z - B) / A.z > 0.12 ? '△ 相差超过 12%，说明已用到某个式的适用域外，取区间看待，别取单点。' : '这两个独立近似本身就差几个百分点，这就是本工具的固有不确定度量级。'));
          L.push('');
          L.push('铜厚敏感性（同一 IPC-2141 式内把 T 置 0，只留几何）：Z0 = ' + nf(microIpcZ(er, w, h, 0), 5) + ' Ω　→　' + nf(oz) + ' oz 成品铜让阻抗降低约 ' + nf(Math.abs(microIpcZ(er, w, h, t) - microIpcZ(er, w, h, 0)), 3) + ' Ω（铜越厚阻抗越低，因为有效导体变宽）');
        } else {
          A = { z: stripZ(er, w, h, t), u: w / h };
          B = stripZ(er, w, h, 0);
          L.push('主公式（对称带状线，b = 走线到单侧参考平面的介质厚，此处 H 即 b，两平面间总介质 = 2H）：');
          L.push('  Z0 = 60/√Er · ln( 1.9·(2H + T) / (0.8W + T) )');
          L.push('  = 60/√' + nf(er) + ' · ln( 1.9·(' + nf(2 * h) + ' + ' + nf(t) + ') / (' + nf(0.8 * w) + ' + ' + nf(t) + ') )');
          L.push('  = ' + nf(60 / Math.sqrt(er), 5) + ' × ' + nf(Math.log(1.9 * (2 * h + t) / (0.8 * w + t)), 5) + ' = ' + nf(A.z, 5) + ' Ω');
          L.push('');
          L.push('铜厚敏感性（T = 0 的薄导体极限）：Z0 = ' + nf(B, 5) + ' Ω，比含铜厚的主式高 ' + nf(B - A.z, 3) + ' Ω（' + nf((B - A.z) / A.z * 100, 3) + '%）');
          L.push('带状线只有这一条近似式，没有并列的第二条经验式可交叉核对：不对称的偏移带状线（offset stripline）、参考平面被挖走或跨分割时本式一律不适用，只能上极坐标/有限元求解器或要板厂报告。');
          L.push('标称适用域约 0.1 ≤ W/b ≤ 1（此处 b = H）：当前 W/b = ' + nf(w / h, 4) + ' → ' + (w / h > 1 ? '△ 宽线埋层已超出该式标定区间，读数属外推，只可看量级' : '✓ 在标定区间内'));
        }
        var zFinal = A.z;
        L.push('');
        L.push('结论：特性阻抗 Z0 ≈ ' + nf(zFinal, 4) + ' Ω（工程上记作 ' + Math.round(zFinal) + ' Ω ± ' + nf(zFinal * 0.08, 3) + '，即 ±8%——这是近似式误差叠加板厂工艺公差的现实量级，不是小数点后的精度）');
        if (zFinal < 5 || zFinal > 100) L.push('△ Z0 = ' + nf(zFinal, 4) + ' Ω 已超出本组公式有意义的 5–100 Ω 区间，属外推，不要拿这个数字做设计判断。');
        if (w / h < 0.05 || w / h > 20) L.push('△ W/H = ' + nf(w / h, 4) + ' 超出 0.05–20 的常用几何区间（极窄条或极宽条），两式分歧会明显变大，只取区间看。');
        L.push('');
        // 参数敏感度：把「近似式给的单个点」摊成一个带，这才是板厂公差下的真实读数范围
        var sens = mode === 'micro'
          ? [['介质厚 H −10%', microZ(er, w, h * 0.9).z], ['介质厚 H +10%', microZ(er, w, h * 1.1).z],
             ['Er −5%', microZ(er * 0.95, w, h).z], ['Er +5%', microZ(er * 1.05, w, h).z],
             ['线宽 W +1 mil', microZ(er, w + 1, h).z], ['线宽 W −1 mil', microZ(er, Math.max(0.5, w - 1), h).z]]
          : [['介质厚 H −10%', stripZ(er, w, h * 0.9, t)], ['介质厚 H +10%', stripZ(er, w, h * 1.1, t)],
             ['Er −5%', stripZ(er * 0.95, w, h, t)], ['Er +5%', stripZ(er * 1.05, w, h, t)],
             ['线宽 W +1 mil', stripZ(er, w + 1, h, t)], ['线宽 W −1 mil', stripZ(er, Math.max(0.5, w - 1), h, t)]];
        L.push('参数敏感度（板厂介质厚 ±10%、Er ±5%、蚀刻线宽 ±1 mil 是常态，看 Z0 会跟着漂多少）：');
        for (var si = 0; si < sens.length; si++) {
          var dz = sens[si][1] - zFinal;
          L.push('  ' + sens[si][0] + ' → Z0 = ' + nf(sens[si][1], 4) + ' Ω（' + (dz >= 0 ? '+' : '−') + nf(Math.abs(dz) / zFinal * 100, 2) + '%）');
        }
        L.push('  把上面这些漂移叠加，常规板厂交付的阻抗公差一般在标称值的 ±10%（严格工艺 ±7%）；要求更紧就必须换低公差叠层与场论复核。');
        L.push('');

        // 反算线宽（同一近似式，二分搜索）
        if (tgt !== null) {
          var f = mode === 'micro' ? function (x) { return microZ(er, x, h).z; } : function (x) { return stripZ(er, x, h, t); };
          var sol = solveW(f, tgt);
          L.push('反算（给目标阻抗求线宽）：对' + (mode === 'micro' ? '主公式（Wheeler/Hammerstad 微带，不含铜厚）' : '带状线主公式（含铜厚）') + '做数值反解——在 0.02–2000 mil 区间二分 200 次。用的是同一条近似式，所以它的误差与正算完全一样，不是更准的结果');
          if (sol.w === null) L.push('  ✗ ' + sol.why);
          else {
            L.push('  建议线宽 W = ' + nf(sol.w, 4) + ' mil = ' + nf(sol.w * MIL_MM, 4) + ' mm（线宽与阻抗单调反向：越宽阻抗越低，所以同一目标阻抗在这条式上只有唯一解）');
            L.push('  回代校验：Z0(' + nf(sol.w, 4) + ' mil) = ' + nf(f(sol.w), 5) + ' Ω，与目标 ' + nf(tgt) + ' Ω 的残差 ' + (Math.abs(f(sol.w) - tgt) < 1e-6 ? '小于 1e-6（视为收敛）' : nf(Math.abs(f(sol.w) - tgt), 4) + ' Ω'));
            if (mode === 'micro') {
              var altSol = solveW(function (x) { return microIpcZ(er, x, h, t); }, tgt);
              L.push('  改用含铜厚那条式反解：' + (altSol.w === null ? '无解（目标阻抗落在该式可达范围外）'
                : 'W = ' + nf(altSol.w, 4) + ' mil，与上面的差 ' + nf(Math.abs(altSol.w - sol.w), 3) + ' mil——这个差值就是「换一条近似式」本身带来的线宽不确定度'));
            }
            var ipcB = mode === 'micro' ? microIpcZ(er, sol.w, h, t) : stripZ(er, sol.w, h, 0);
            L.push('  换另一条式（' + (mode === 'micro' ? 'IPC-2141 含铜厚' : 'T = 0 薄导体极限') + '）在同一条线宽下给 ' + nf(ipcB, 4) + ' Ω → 板子实际落点大致就压在 ' + nf(Math.min(f(sol.w), ipcB), 3) + '–' + nf(Math.max(f(sol.w), ipcB), 3) + ' Ω 这个带里');
            if (sol.w > 500) L.push('  △ 反算出的线宽已超过正算允许填的 500 mil 上限，说明这个目标阻抗在该叠层上不现实（要减薄介质或降 Er）。');
            var wLo = solveW(f, tgt * 1.1), wHi = solveW(f, tgt * 0.9);
            L.push('  ±10% 阻抗窗对应的线宽范围：' + (wLo.w ? nf(wLo.w, 4) : '—') + ' – ' + (wHi.w ? nf(wHi.w, 4) : '—') + ' mil（差 ' + (wLo.w && wHi.w ? nf(wHi.w - wLo.w, 4) : '—') + ' mil）');
            L.push('  蚀刻侧蚀与线宽公差常有 ±0.5–1 mil，介质厚 ±10%、Er ±5%–10%；若 ±1 mil 的线宽变化就超出你的阻抗窗，说明这个叠层做不了公差控制。');
          }
          L.push('');
        }
        L.push('适用域与能力边界（选型参考，不是阻抗控制的依据）：');
        L.push('· 阻抗有意义区间约 5–100 Ω、1 ≤ Er ≤ 15；几何区间按模式不同：微带看 0.05 ≤ W/H ≤ 20（当前 ' + nf(w / h, 4) + '），带状线看 0.1 ≤ W/b ≤ 1（当前 ' + nf(w / h, 4) + '）；超出就是外推。');
        L.push('· ' + (mode === 'micro'
          ? '微带公式假设走线上方是空气；实际有阻焊（约 0.8–1.2 mil、Er 3.5–4）覆盖，会把阻抗压低约 1%–4%。铜箔粗糙度（反向铜/低 profile）在 1 GHz 以上还会额外抬高损耗并影响有效阻抗。'
          : '带状线公式假设走线上下介质对称、两侧参考平面完整且就近接地；本模式的读数不含阻焊影响（埋层本来也不在表层）。'));
        L.push('· Er 是「板材设计值」，不是叠层实测值：玻纤布型号（1067/1078/3313）、胶含量、树脂流动、层压收缩都会让同一张积层板的有效介电常数漂移，通常 ±0.1–0.3。');
        L.push('· 带状线要求上下两平面到走线的介质厚对称；偏移带状线（不对称）或参考平面被挖走/跨分割时，本公式不适用。');
        L.push('· 真要做阻抗控制：把目标阻抗与该板厂的叠层图（含介质型号、单片厚度、铜厚加成、公差 ±7%/±10%）一起提交，由板厂用其场论工具（如 Polar SI9000）出阻抗报告；本工具只用于选型与预算量级判断。');
        L.push('· 自检参考点：Er = 1（空气微带）、W/H = 0.1 时主公式给 ' + nf(microZ(1, 0.1, 1).z, 4) + ' Ω，与空气微带标准曲线同点读数 260–265 Ω 一致；');
        L.push('  另一点：FR-4 Er=4.4、H=7.87 mil（0.2 mm）、1 oz 铜，W=15 mil 时主公式给 ' + nf(microZ(4.4, 15, 7.87).z, 4) + ' Ω、IPC 式给 ' + nf(microIpcZ(4.4, 15, 7.87, OZ_MIL), 4) + ' Ω，');
        L.push('  反算 50 Ω 需要 W≈' + nf(solveW(function (x) { return microZ(4.4, x, 7.87).z; }, 50).w, 4) + ' mil；两条读数都落在板厂常规 4 层叠层 50 Ω 单端的 ±10% 允许带（45–55 Ω）里，可用于对照，但不等于板厂实测值。');
        H.set(el, L.join('\n'));
      });
      H.bindCopy(el);
    }
  });
})();
