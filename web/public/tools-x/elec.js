/* NexTools 门户 · 分组「硬件电子计算 + 生活长尾」（TOOLS.md ㉗、⑮、⑯ 剩余项，8 个工具）
 * 全部本地公式计算，无网络、无外部依赖；每条公式在输出里写明名称、代入算式与标准校验值。
 * 常数：ln2=0.6931471805599453、1/ln2=1.4426950408889634（datasheet 取 1.44）、2π=6.283185307179586、
 * 1 mil=0.0254 mm、1 mm=39.37007874 mil、1 oz 铜≈35 µm≈1.37795 mil。 */
(function () {
  var H = window.__nexH;
  if (!H) return;
  var LN2 = Math.LN2, TWO_PI = 2 * Math.PI, MIL = 0.0254, D2R = Math.PI / 180, R2D = 180 / Math.PI;

  function sig(x, n) {
    if (typeof x !== 'number' || !isFinite(x)) return String(x);
    var a = Math.abs(x);
    if (a !== 0 && (a < 1e-4 || a >= 1e7)) return x.toExponential(3);
    return String(parseFloat(x.toPrecision(n || 6)));
  }
  function txt(el) { var a = el.querySelector('.tool-in'); return a ? a.value : ''; }
  function nAt(el, i, label) {
    var arr = el.querySelectorAll('.tool-num'), inp = arr[i];
    if (!inp) throw new Error('缺少输入框：' + (label || i));
    var v = inp.value.trim();
    if (v === '') throw new Error('请填写' + (label || '数值'));
    var n = Number(v);
    if (!isFinite(n)) throw new Error((label || '数值') + '不是合法数字：' + v);
    return n;
  }
  function uAt(el, i, label) {
    var m = Number(nAt(el, i, label));
    if (!(m > 0)) throw new Error((label || '数值') + '必须大于 0');
    return m;
  }
  function selAt(el, i) { var a = el.querySelectorAll('.tool-sel'); return a[i] ? a[i].value : ''; }
  function opt(el, i) { var a = el.querySelectorAll('.tool-sel'); return a[i] ? a[i].selectedIndex : 0; }

  // ---------- ㉗-1 NE555 无稳态多谐振荡器 ----------
  function ne555(r1, r2, c) {
    if (!(r1 > 0) || !(r2 > 0) || !(c > 0)) throw new Error('R1、R2、C 都必须大于 0');
    var th = LN2 * (r1 + r2) * c, tl = LN2 * r2 * c, T = th + tl;
    return { th: th, tl: tl, T: T, f: 1 / T, f144: 1.44 / ((r1 + 2 * r2) * c), duty: th / T * 100, sum: r1 + 2 * r2 };
  }
  H.def('NE555 无稳态振荡器', '计算转换', 'R1/R2/C 求频率、周期、占空比与高低电平时间', '⏱', {
    title: 'NE555 无稳态多谐振荡器（R1/R2/C → f、T、占空比）',
    sample: '',
    samples: ['1', '10', '10'],
    mount: function (el) {
      el.innerHTML = '<div class="tool-bar">'
        + '<label class="tool-lbl">R1（kΩ） <input class="tool-num" type="number" step="any" value="1" style="width:110px" aria-label="R1"></label>'
        + '<label class="tool-lbl">R2（kΩ） <input class="tool-num" type="number" step="any" value="10" style="width:110px" aria-label="R2"></label>'
        + '<label class="tool-lbl">C <input class="tool-num" type="number" step="any" value="10" style="width:110px" aria-label="C 数值"></label>'
        + '<label class="tool-lbl">C 单位 <select class="tool-sel"><option value="1e-6">µF</option><option value="1e-9">nF</option><option value="1e-3">mF</option><option value="1">F</option></select></label>'
        + '<button class="primary tool-run">计算</button><button class="tool-copy">复制结果</button></div><pre class="tool-out"></pre>';
      H.bind(el, function () {
        var r1 = nAt(el, 0, 'R1') * 1e3, r2 = nAt(el, 1, 'R2') * 1e3, c = nAt(el, 2, 'C') * Number(selAt(el, 0));
        var w = ne555(r1, r2, c), L = [];
        L.push('接法：VCC—R1—(DIS/THTR 节点)—R2—(THTR/TRIG)—C—GND，OUT 为方波。');
        L.push('阈值固定在 1/3·VCC 与 2/3·VCC，电容在两者间充放，故 f 与供电电压无关。');
        L.push('');
        L.push('输入：R1=' + sig(r1) + ' Ω，R2=' + sig(r2) + ' Ω，C=' + sig(c) + ' F');
        L.push('');
        L.push('公式与代入（ln2=' + LN2.toFixed(6) + '）：');
        L.push('  T_high = ln2·(R1+R2)·C = ' + LN2.toFixed(6) + '×' + sig(r1 + r2) + '×' + sig(c) + ' = ' + sig(w.th) + ' s');
        L.push('  T_low  = ln2·R2·C      = ' + LN2.toFixed(6) + '×' + sig(r2) + '×' + sig(c) + ' = ' + sig(w.tl) + ' s');
        L.push('  T      = T_high+T_low  = ln2·(R1+2R2)·C = ' + sig(w.T) + ' s');
        L.push('  f      = 1/T = ' + sig(w.f) + ' Hz');
        L.push('  f      = 1.44/((R1+2R2)·C) = 1.44/(' + sig(w.sum) + '×' + sig(c) + ') = ' + sig(w.f144) + ' Hz');
        L.push('         （1.44 是 1/ln2≈1.442695 的工程近似，两行相差 ' + sig(Math.abs(w.f144 / w.f - 1) * 100, 3) + '%，datasheet 与手算都写这一式）');
        L.push('  占空比 = T_high/T = (R1+R2)/(R1+2R2) = ' + sig(w.duty, 5) + '%');
        L.push('');
        L.push('标准校验：R1=1 kΩ、R2=10 kΩ、C=10 µF → T_high≈0.076246 s、T_low≈0.069315 s、T≈0.145561 s、f≈6.870 Hz（1.44 式 6.857 Hz）、占空比≈52.38%，与本工具同输入的输出一致。');
        L.push('');
        L.push('区间告警（超出只表示误差变大或器件不适，不代表算不出）：');
        var warn = [];
        if (r1 + r2 < 1000) warn.push('✗ R1+R2=' + sig(r1 + r2) + ' Ω < 1 kΩ：放电时 DIS 管电流过大（VCC/R2 也需 <3 mA 左右），双极型 NE555 可能损坏，请增大电阻。');
        else warn.push('✓ R1+R2=' + sig(r1 + r2) + ' Ω，处于 1 kΩ–10 MΩ 推荐区间。');
        if (w.sum > 1e7) warn.push('✗ R1+2R2=' + sig(w.sum) + ' Ω > 10 MΩ：与芯片漏电流（约 50 nA 级）同量级，周期会明显偏长、易受噪声干扰。');
        if (c < 100e-12) warn.push('✗ C=' + sig(c) + ' F < 100 pF：布线/引脚分布电容同量级，实测频率偏低，建议 ≥500 pF 并做地平面。');
        else if (c > 1e-3) warn.push('✗ C=' + sig(c) + ' F > 1000 µF：电解电容漏电流大且容值公差 ±20%，定时不准，宜改用薄膜电容 + 更大电阻。');
        else warn.push('✓ C=' + sig(c) + ' F，处于 500 pF–1000 µF 推荐区间。');
        if (w.f > 50e3) warn.push('✗ f=' + sig(w.f) + ' Hz 偏高：双极型 NE555 传播延时约 100–400 ns，占空比与频率误差放大，上限实条约 100–200 kHz，请换 CMOS LMC555/TLC555（可到 MHz）。');
        else if (w.f < 0.01) warn.push('△ f=' + sig(w.f) + ' Hz 极低（周期 ' + sig(w.T) + ' s）：漏电与阈值偏置误差占比大，长定时建议用计数器/RTC 或专用定时 IC。');
        else warn.push('✓ f=' + sig(w.f) + ' Hz，NE555 常规可用范围（约 mHz–100 kHz）内。');
        if (w.duty > 95) warn.push('△ 占空比 ' + sig(w.duty, 4) + '%：输出几乎恒高，T_low 过短，放电不完全会让周期继续偏长。');
        L.push(warn.join('\n'));
        L.push('· 标准接法占空比恒 ≥50%；要 <50%，在 R2 两端反并联二极管（阳极接 C 侧），此时 T_high≈ln2·R1·C、T_low 不变。');
        L.push('· 输出低电平约 0.1–0.5 V、高电平约 VCC−1.7 V，方波幅度按 VCC 计，不影响频率公式。');
        H.set(el, L.join('\n'));
      });
      H.bindCopy(el);
    }
  });

  // ---------- ㉗-2 RC 一阶低通/高通截止频率 ----------
  function rcFc(r, c) {
    if (!(r > 0) || !(c > 0)) throw new Error('R、C 都必须大于 0');
    return { fc: 1 / (TWO_PI * r * c), tau: r * c };
  }
  function rcResp(f, fc, hp) {
    var k = f / fc, mag = hp ? k / Math.sqrt(1 + k * k) : 1 / Math.sqrt(1 + k * k);
    var ph = hp ? R2D * (Math.PI / 2 - Math.atan(k)) : -R2D * Math.atan(k);
    return { mag: mag, db: 20 * Math.log10(mag), ph: ph };
  }
  H.def('RC 低通截止频率', '计算转换', 'f=1/(2πRC)，附截止点 −3dB、−45° 与频响表', '∿', {
    title: 'RC 一阶低通/高通截止频率（fc=1/(2πRC)）',
    sample: '',
    samples: ['1000', '100', '5000'],
    mount: function (el) {
      el.innerHTML = '<div class="tool-bar">'
        + '<label class="tool-lbl">类型 <select class="tool-sel"><option value="lp">低通（输出取 C）</option><option value="hp">高通（输出取 R）</option></select></label>'
        + '<label class="tool-lbl">R（Ω） <input class="tool-num" type="number" step="any" value="1000" style="width:110px" aria-label="R"></label>'
        + '<label class="tool-lbl">C <input class="tool-num" type="number" step="any" value="100" style="width:110px" aria-label="C 数值"></label>'
        + '<label class="tool-lbl">C 单位 <select class="tool-sel"><option value="1e-9">nF</option><option value="1e-12">pF</option><option value="1e-6">µF</option></select></label>'
        + '<label class="tool-lbl">另算频率 f（Hz，可留空） <input class="tool-num" type="number" step="any" placeholder="可选" style="width:120px" aria-label="f"></label>'
        + '<button class="primary tool-run">计算</button><button class="tool-copy">复制结果</button></div><pre class="tool-out"></pre>';
      H.bind(el, function () {
        var hp = selAt(el, 0) === 'hp', r = uAt(el, 0, 'R'), c = nAt(el, 1, 'C') * Number(selAt(el, 1));
        if (!(c > 0)) throw new Error('C 必须大于 0');
        var w = rcFc(r, c), L = [];
        L.push(hp ? 'RC 高通：串联 C、输出取自 R 两端。' : 'RC 低通：串联 R、输出取自 C 两端。');
        L.push('');
        L.push('公式与代入：');
        L.push('  τ  = R·C = ' + sig(r) + '×' + sig(c) + ' = ' + sig(w.tau) + ' s');
        L.push('  fc = 1/(2πRC) = 1/(' + TWO_PI.toFixed(6) + '×' + sig(r) + '×' + sig(c) + ') = ' + sig(w.fc) + ' Hz');
        L.push('  角频率 ωc = 2πfc = 1/τ = ' + sig(TWO_PI * w.fc) + ' rad/s');
        L.push('');
        L.push(hp ? '  |H(jω)| = (ωRC)/√(1+(ωRC)²)，φ = +90° − arctan(ωRC)' : '  |H(jω)| = 1/√(1+(ωRC)²)，φ = −arctan(ωRC)');
        L.push('  在 f = fc 处 ωRC = 1：|H| = 1/√2 = ' + sig(1 / Math.SQRT2, 5) + ' → 衰减 20·lg(1/√2) = −3.01 dB（半功率点），|φ| = arctan(1) = 45°' + (hp ? '（超前 +45°）' : '（滞后 −45°）') + '。');
        L.push('  远离截止点以 20 dB/十倍频（6 dB/倍频程）滚降，一阶电路斜率固定，相位在 0°↔±90° 间过渡。');
        L.push('');
        var rows = [0.1, 0.5, 1, 2, 10];
        L.push('频响表（相对 fc）：');
        L.push('  f/fc      f(Hz)        |H|         dB         相位°');
        for (var i = 0; i < rows.length; i++) {
          var a = rcResp(rows[i] * w.fc, w.fc, hp);
          L.push('  ' + sig(rows[i], 3) + '        ' + sig(rows[i] * w.fc) + '        ' + sig(a.mag, 5) + '        ' + sig(a.db, 4) + '        ' + sig(a.ph, 4));
        }
        var raw = (el.querySelectorAll('.tool-num')[2] || {}).value || '';
        if (String(raw).trim() !== '') {
          var f = Number(raw);
          if (!isFinite(f) || f <= 0) throw new Error('另算频率必须是大于 0 的数字');
          var b = rcResp(f, w.fc, hp);
          L.push('');
          L.push('指定 f=' + sig(f) + ' Hz（= ' + sig(f / w.fc, 4) + '×fc）：|H|=' + sig(b.mag, 5) + '，' + sig(b.db, 4) + ' dB，相位 ' + sig(b.ph, 4) + '°');
        }
        L.push('');
        L.push('标准校验：R=1 kΩ、C=100 nF → fc=1/(2π×1000×1e-7)=1591.55 Hz（约 1.59 kHz），τ=100 µs，本工具默认输入即该组值。');
        L.push('依据：一阶 RC 传递函数 H(s)=1/(1+sRC)（低通）与 H(s)=sRC/(1+sRC)（高通），令 |H|=1/√2 解得 ωc=1/RC。');
        L.push('局限：实际运放/信号源有输出阻抗与寄生电容，fc 高时（>1 MHz）需把源阻抗并入 R、把线缆电容并入 C。');
        H.set(el, L.join('\n'));
      });
      H.bindCopy(el);
    }
  });

  // ---------- ㉗-3 RL 一阶低通/高通转角频率 ----------
  function rlCalc(r, l) {
    if (!(r > 0) || !(l > 0)) throw new Error('R、L 都必须大于 0');
    return { fc: r / (TWO_PI * l), tau: l / r };
  }
  function rlResp(f, r, l) {
    var xl = TWO_PI * f * l, z = Math.sqrt(r * r + xl * xl);
    return { xl: xl, z: z, magL: xl / z, magR: r / z, phL: R2D * Math.atan2(r, xl), phR: -R2D * Math.atan2(xl, r) };
  }
  H.def('RL 转角频率计算', '计算转换', 'R/L 求 f=R/(2πL)、时间常数与阻抗', '⌒', {
    title: 'RL 一阶低通/高通与转角频率（fc=R/(2πL)）',
    sample: '',
    samples: ['1000', '10', '5000'],
    mount: function (el) {
      el.innerHTML = '<div class="tool-bar">'
        + '<label class="tool-lbl">形式 <select class="tool-sel"><option value="lp">低通（输出取 R 两端）</option><option value="hp">高通（输出取 L 两端）</option><option value="z">只看阻抗/时间常数</option></select></label>'
        + '<label class="tool-lbl">R（Ω） <input class="tool-num" type="number" step="any" value="1000" style="width:110px" aria-label="R"></label>'
        + '<label class="tool-lbl">L <input class="tool-num" type="number" step="any" value="10" style="width:110px" aria-label="L 数值"></label>'
        + '<label class="tool-lbl">L 单位 <select class="tool-sel"><option value="1e-3">mH</option><option value="1e-6">µH</option><option value="1e-9">nH</option><option value="1">H</option></select></label>'
        + '<label class="tool-lbl">另算频率 f（Hz，可留空） <input class="tool-num" type="number" step="any" placeholder="可选" style="width:120px" aria-label="f"></label>'
        + '<button class="primary tool-run">计算</button><button class="tool-copy">复制结果</button></div><pre class="tool-out"></pre>';
      H.bind(el, function () {
        var mode = selAt(el, 0), r = uAt(el, 0, 'R'), l = nAt(el, 1, 'L') * Number(selAt(el, 1));
        if (!(l > 0)) throw new Error('L 必须大于 0');
        var w = rlCalc(r, l), L = [];
        L.push('串联 RL：信号经 L 与 R 到地。取 R 上电压为输出＝低通（低频 L 阻抗≈0，输出≈输入）；取 L 上电压＝高通。');
        L.push('');
        L.push('公式与代入：');
        L.push('  τ  = L/R = ' + sig(l) + '/' + sig(r) + ' = ' + sig(w.tau) + ' s（电感电流升到终值 63.2% 所需时间）');
        L.push('  fc = R/(2πL) = ' + sig(r) + '/(' + TWO_PI.toFixed(6) + '×' + sig(l) + ') = ' + sig(w.fc) + ' Hz');
        L.push('  一致性核对：1/(2πτ) = ' + sig(1 / (TWO_PI * w.tau)) + ' Hz，与 fc 相同（两式等价）');
        L.push('  转角处 X_L = 2π·fc·L = ' + sig(TWO_PI * w.fc * l) + ' Ω = R（这正是 fc 的定义：感抗等于电阻）');
        L.push('  转角处 |Z| = √(R²+X_L²) = R√2 = ' + sig(r * Math.SQRT2) + ' Ω');
        L.push('  品质因数 Q = X_L/R = 1（在 fc 处恒为 1）');
        L.push('');
        if (mode !== 'z') {
          var hp = mode === 'hp';
          L.push(hp ? '  高通（取 L）：|H| = ωL/√(R²+(ωL)²)，φ = 90° − arctan(ωL/R)（超前）' : '  低通（取 R）：|H| = R/√(R²+(ωL)²)，φ = −arctan(ωL/R)（滞后）');
          var a = rlResp(w.fc, r, l);
          L.push('  f = fc 时 |H| = 1/√2 = ' + sig(a.magR, 5) + ' → −3.01 dB，|φ| = 45°，即 −45°/+45° 转角点。');
          L.push('  斜率同为 20 dB/十倍频；一阶电路只有这一个极点。');
        } else {
          L.push('  阻抗 |Z(f)| = √(R² + (2πfL)²)，随频率单调上升；纯电感在 fc 以下近似短路，以上近似开路。');
        }
        var raw = (el.querySelectorAll('.tool-num')[2] || {}).value || '';
        if (String(raw).trim() !== '') {
          var f = Number(raw);
          if (!isFinite(f) || f <= 0) throw new Error('另算频率必须是大于 0 的数字');
          var b = rlResp(f, r, l);
          L.push('');
          L.push('指定 f=' + sig(f) + ' Hz（= ' + sig(f / w.fc, 4) + '×fc）：X_L=' + sig(b.xl) + ' Ω，|Z|=' + sig(b.z) + ' Ω');
          L.push('  取 R 输出（低通）：|H|=' + sig(b.magR, 5) + '，' + sig(20 * Math.log10(b.magR), 4) + ' dB，相位 ' + sig(b.phR, 4) + '°');
          L.push('  取 L 输出（高通）：|H|=' + sig(b.magL, 5) + '，' + sig(20 * Math.log10(b.magL), 4) + ' dB，相位 +' + sig(b.phL, 4) + '°');
        }
        L.push('');
        L.push('标准校验：R=1 kΩ、L=10 mH → fc=1000/(2π×0.01)=15915.5 Hz（约 15.9 kHz），τ=L/R=10 µs，1/(2πτ)=15915.5 Hz 吻合，本工具默认输入即该组值。');
        L.push('依据：V_L = L·di/dt，串联回路 KVL 得一阶微分方程，稳态相量解 H(s)=R/(R+sL) 或 sL/(R+sL)，极点 s=−R/L ⇒ ωc=R/L。');
        L.push('局限：真实电感有串联直流电阻 DCR 与并联寄生电容，f 高于自谐振 SRF 后呈容性、公式失效；小电感（µH 级）配大 R 才能把 fc 推到 MHz，否则 R 需极大。');
        L.push('提示：若只想得到 −3 dB 点，等价判据是「感抗=电阻」，可先算 X_L=2πfL 再与 R 比较。');
        H.set(el, L.join('\n'));
      });
      H.bindCopy(el);
    }
  });

  // ---------- ㉗-4 PCB 走线载流估算（IPC-2221） ----------
  var IPC_K = { outer: 0.048, inner: 0.024, blind: 0.046 };
  function ipcArea(wMil, tMil) {
    if (!(wMil > 0) || !(tMil > 0)) throw new Error('线宽与铜厚都必须大于 0');
    return wMil * tMil;
  }
  function ipcCurrent(k, dt, aMil) {
    if (!(dt > 0)) throw new Error('温升必须大于 0');
    if (!(aMil > 0)) throw new Error('截面积必须大于 0');
    return k * Math.pow(dt, 0.44) * Math.pow(aMil, 0.725);
  }
  function ipcAreaFromI(k, dt, i) { return Math.pow(i / (k * Math.pow(dt, 0.44)), 1 / 0.725) }
  H.def('PCB 走线载流估算', '计算转换', 'IPC-2221 公式算走线能过多少电流或反推最小线宽', '▤', {
    title: 'PCB 走线载流估算（IPC-2221：I = k·ΔT^0.44·A^0.725）',
    sample: '',
    samples: ['0.3', '1', '10', '2'],
    mount: function (el) {
      el.innerHTML = '<div class="tool-bar">'
        + '<label class="tool-lbl">方向 <select class="tool-sel"><option value="i">已知尺寸 → 算电流</option><option value="w">已知电流 → 算最小线宽</option></select></label>'
        + '<label class="tool-lbl">层/铜 <select class="tool-sel"><option value="0.048">外层（k=0.048）</option><option value="0.024">内层（k=0.024）</option><option value="0.046">盲孔外层（k=0.046）</option></select></label>'
        + '<label class="tool-lbl">线宽 <input class="tool-num" type="number" step="any" value="0.3" style="width:100px" aria-label="线宽"></label>'
        + '<label class="tool-lbl">单位 <select class="tool-sel"><option value="39.37007874">mm</option><option value="1">mil</option></select></label>'
        + '<label class="tool-lbl">铜厚 <input class="tool-num" type="number" step="any" value="1" style="width:100px" aria-label="铜厚"></label>'
        + '<label class="tool-lbl">单位 <select class="tool-sel"><option value="1.3779527559">oz（=35 µm）</option><option value="0.039370078740">µm</option><option value="1">mil</option></select></label>'
        + '<label class="tool-lbl">允许温升（℃） <input class="tool-num" type="number" step="any" value="10" style="width:100px" aria-label="温升"></label>'
        + '<label class="tool-lbl">目标电流（A，仅反算） <input class="tool-num" type="number" step="any" placeholder="反算时填" style="width:110px" aria-label="电流"></label>'
        + '<button class="primary tool-run">计算</button><button class="tool-copy">复制结果</button></div><pre class="tool-out"></pre>';
      H.bind(el, function () {
        var dir = selAt(el, 0), k = Number(selAt(el, 1)), wMil = uAt(el, 0, '线宽') * Number(selAt(el, 2));
        var tMil = uAt(el, 1, '铜厚') * Number(selAt(el, 3)), dt = uAt(el, 2, '允许温升'), L = [];
        var mmM = 1 / MIL, AMil2_mm2 = MIL * MIL;
        L.push('公式（IPC-2221 / IPC-2221A 外层与内层导线载流曲线拟合式，图形求解的解析近似）：');
        L.push('  I = k · ΔT^0.44 · A^0.725   —— A 为截面积，单位必须是平方密耳（mil²），ΔT 为℃温升，I 为安培');
        L.push('  k：外层 0.048、内层 0.024、盲孔 0.046（内层被基材包住、散热差，所以同一截面只能过约一半电流）');
        L.push('  换算：1 mil = 0.0254 mm，1 mm = ' + sig(mmM) + ' mil，1 oz 铜 = 35 µm ≈ ' + sig(1 / MIL * 0.035) + ' mil');
        L.push('');
        L.push('输入：线宽 = ' + sig(wMil) + ' mil（' + sig(wMil * MIL) + ' mm），铜厚 = ' + sig(tMil) + ' mil（' + sig(tMil * MIL) + ' mm），ΔT = ' + sig(dt) + ' ℃，k = ' + sig(k) + '，层类型 ' + (k === 0.048 ? '外层' : k === 0.024 ? '内层' : '盲孔'));
        var a = ipcArea(wMil, tMil);
        L.push('  A = 线宽 × 铜厚 = ' + sig(wMil) + ' × ' + sig(tMil) + ' = ' + sig(a) + ' mil²（= ' + sig(a * AMil2_mm2) + ' mm²）');
        L.push('');
        var aChk = a;
        if (dir === 'i') {
          var i = ipcCurrent(k, dt, a);
          L.push('代入：');          L.push('  ΔT^0.44 = ' + sig(dt) + '^0.44 = ' + sig(Math.pow(dt, 0.44)) );
          L.push('  A^0.725 = ' + sig(a) + '^0.725 = ' + sig(Math.pow(a, 0.725)) );
          L.push('  I = ' + sig(k) + ' × ' + sig(Math.pow(dt, 0.44)) + ' × ' + sig(Math.pow(a, 0.725)) + ' = ' + sig(i) + ' A');
          L.push('  降额 80% 后的工程可用值 ≈ ' + sig(i * 0.8) + ' A');
          var rho = 1.72e-8, am2 = (wMil * MIL * 1e-3) * (tMil * MIL * 1e-3);
          L.push('  交叉核对（与温升曲线无关的两个量，ρ(Cu,20℃)=1.72e-8 Ω·m）：');
          L.push('    单位长度电阻 R′ = ρ/(宽×厚) = 1.72e-8/' + sig(am2, 5) + ' = ' + sig(rho / am2) + ' Ω/m，10 cm 压降 ' + sig(i * rho / am2 * 0.1 * 1000) + ' mV、发热 ' + sig(i * i * rho / am2 * 0.1) + ' W');
          L.push('    电流密度 J = I/A = ' + sig(i) + '/' + sig(a * AMil2_mm2, 5) + ' mm² = ' + sig(i / (a * AMil2_mm2)) + ' A/mm²；连续直流一般按 30–60 A/mm² 选，超过就加宽、加厚或铺铜/开窗散热。');
        } else {
          var target = nAt(el, 3, '目标电流');
          if (!(target > 0)) throw new Error('目标电流必须大于 0');
          var aReq = ipcAreaFromI(k, dt, target), wReq = aReq / tMil;
          aChk = aReq;
          L.push('说明：方向为「反算」时线宽输入不参与计算（结果只由电流、铜厚、温升、层类型决定），算出的线宽就是最小值。');
          L.push('反算：A = ( I / (k·ΔT^0.44) )^(1/0.725)');
          L.push('  ΔT^0.44 = ' + sig(dt) + '^0.44 = ' + sig(Math.pow(dt, 0.44)));
          L.push('  A = (' + sig(target) + '/(' + sig(k) + '×' + sig(Math.pow(dt, 0.44)) + '))^(1/0.725) = ' + sig(aReq) + ' mil²（' + sig(aReq * AMil2_mm2) + ' mm²）');
          L.push('  线宽 = A/铜厚 = ' + sig(aReq) + '/' + sig(tMil) + ' = ' + sig(wReq) + ' mil = ' + sig(wReq * MIL) + ' mm');
          L.push('  含 20% 裕量的建议线宽 ≈ ' + sig(wReq * 1.2) + ' mil（' + sig(wReq * 1.2 * MIL) + ' mm）');
          L.push('  核对：把该线宽代回正算得 I = ' + sig(ipcCurrent(k, dt, ipcArea(wReq, tMil))) + ' A，应等于目标 ' + sig(target) + ' A');
        }
        L.push('');
        L.push('标准校验：外层 k=0.048、1 oz 铜（35 µm = 1.37795 mil）、ΔT=10 ℃、线宽 0.3 mm = 11.8110 mil →');
        L.push('  A = 11.811 × 1.378 = 16.28 mil²；10^0.44 = 2.7542；16.28^0.725 = 7.5587；');
        L.push('  I = 0.048 × 2.7542 × 7.5587 = 0.99929 A ≈ 1 A（本工具用未取整的 16.275 mil² 得 ' + sig(ipcCurrent(0.048, 10, ipcArea(0.3 * mmM, 1 / MIL * 0.035))) + ' A，差 0.02% 纯属手算取整），与 IPC-2221 图表同点读数一致。');
        L.push('  单位提醒：式里的 A 只能用 mil²；若按 mm² 直接代入（0.0105^0.725）会得到 5 mA 这种荒谬值，本工具已先换算。');
        L.push('');
        L.push('假设与局限（这些数字是近似，务必留裕量）：');
        var warn = [];
        if (aChk < 10 || aChk > 300) warn.push('△ 截面积 A=' + sig(aChk) + ' mil² 在曲线拟合常用区间 10–300 mil² 之外，属外推，误差可达 ±20% 以上。');
        else warn.push('✓ A=' + sig(aChk) + ' mil²，落在 10–300 mil² 拟合区间内。');
        if (dt < 10 || dt > 70) warn.push('△ ΔT=' + sig(dt) + ' ℃ 超出图表 10–70 ℃ 范围，指数 0.44 的外推不可靠。');
        else warn.push('✓ ΔT=' + sig(dt) + ' ℃，在 10–70 ℃ 图表范围内。');
        warn.push('· 前提是「自由空气、板子竖放、长时间稳态直流」；热风、水平放置、多根并排走线都会改变散热结论。');
        warn.push('· 未计阻焊覆盖（略降载流）、铜箔粗糙度、孔壁铜、连接器与焊点的额定值——这些常比走线本身更先受限。');
        warn.push('· 脉冲电流请按均方根值代入；毫秒级脉冲还可按绝热升温算，允许峰值远高于稳态值。');
        warn.push('· IPC-2152（2009 修订）与实验数据表明 IPC-2221 曲线偏保守，同条件实测能过更大电流；安全件仍按 IPC-2221 的保守值设计。');
        L.push(warn.join('\n'));
        H.set(el, L.join('\n'));
      });
      H.bindCopy(el);
    }
  });

  // ---------- ㉗-5 电感/电容串并联与储能 ----------
  function combine(vals, mode, isL) {
    if (!vals.length) throw new Error('至少填一个元件值');
    var inv = isL ? (mode === 'parallel') : (mode === 'series');
    if (!inv) { var s = 0; for (var i = 0; i < vals.length; i++) s += vals[i]; return { eq: s, rule: (isL ? '串联：L=L1+L2+…（无互感）' : '并联：C=C1+C2+…') } }
    var t = 0; for (var j = 0; j < vals.length; j++) t += 1 / vals[j];
    return { eq: 1 / t, rule: (isL ? '并联：1/L=1/L1+1/L2+…（无互感）' : '串联：1/C=1/C1+1/C2+…') };
  }
  H.def('电感电容串并联储能', '计算转换', '串并联等效值与 ½LI²、½CV² 储能', '⚡', {
    title: '电感/电容 串并联等效与储能（E=½LI²，E=½CV²）',
    sample: '',
    samples: ['10 22', '1'],
    mount: function (el) {
      el.innerHTML = '<textarea class="tool-in" rows="4" placeholder="每行一个元件值，或用空格/逗号分隔，例如：10 22 100" aria-label="元件值列表">' + '10\n22</textarea>'
        + '<div class="tool-bar">'
        + '<label class="tool-lbl">元件 <select class="tool-sel"><option value="l">电感 L</option><option value="c">电容 C</option></select></label>'
        + '<label class="tool-lbl">连接 <select class="tool-sel"><option value="series">串联</option><option value="parallel">并联</option></select></label>'
        + '<label class="tool-lbl">单位 <select class="tool-sel"><option value="1e-6">µ（µH/µF）</option><option value="1e-9">n（nH/nF）</option><option value="1e-3">m（mH/mF）</option><option value="1">H / F</option></select></label>'
        + '<label class="tool-lbl">激励（电感填电流 A / 电容填电压 V，留空只算等效值） <input class="tool-num" type="number" step="any" placeholder="可选" style="width:120px" aria-label="激励"></label>'
        + '<button class="primary tool-run">计算</button><button class="tool-copy">复制结果</button></div><pre class="tool-out"></pre>';
      H.bind(el, function () {
        var isL = selAt(el, 0) === 'l', mode = selAt(el, 1), u = Number(selAt(el, 2));
        var parts = txt(el).split(/[\s,;，、]+/).filter(function (x) { return x !== '' });
        if (!parts.length) throw new Error('请填写至少一个元件值');
        var raw = parts.map(function (x) { var n = Number(x); if (!isFinite(n)) throw new Error('无法解析的元件值：' + x); return n });
        for (var q = 0; q < raw.length; q++) if (!(raw[q] > 0)) throw new Error('元件值必须大于 0：' + raw[q]);
        var vals = raw.map(function (x) { return x * u }), unit = isL ? 'H' : 'F';
        var w = combine(vals, mode, isL), L = [];
        L.push('规则（理想元件、无互感/无漏电）：');
        L.push('  电感：串联相加 L=L1+L2+…；并联倒数相加 1/L=1/L1+1/L2+…（与电阻正好相反）');
        L.push('  电容：串联倒数相加 1/C=1/C1+1/C2+…；并联相加 C=C1+C2+…');
        L.push('  物理原因：串联电感同一电流下磁链相加（λ=ΣL_i·i），串联电容同一电荷下电压相加（V=ΣQ/C_i）；' + (isL ? '有互感时串联还需加 ±2M，本工具按无互感算。' : '串联总耐压升高但各电容分压不均，必须并均压电阻。'));
        L.push('');
        L.push('输入：' + vals.length + ' 个' + (isL ? '电感' : '电容') + ' = ' + vals.map(function (v) { return sig(v) + ' ' + unit }).join('、') + '（' + (mode === 'series' ? '串联' : '并联') + '）');
        var chain = isL
          ? (mode === 'series' ? 'L = ' + vals.map(function (v) { return sig(v) }).join(' + ') : '1/L = ' + vals.map(function (v) { return '1/' + sig(v) }).join(' + '))
          : (mode === 'parallel' ? 'C = ' + vals.map(function (v) { return sig(v) }).join(' + ') : '1/C = ' + vals.map(function (v) { return '1/' + sig(v) }).join(' + '));
        L.push('  ' + w.rule + ' ⇒ ' + chain + ' = ' + sig(w.eq) + ' ' + unit + (vals.length > 1 && w.eq < Math.min.apply(null, vals) ? '（比任何一只都小，倒数相加的必然结果）' : ''));
        var rawV = (el.querySelector('.tool-num') || {}).value || '';
        if (String(rawV).trim() === '') {
          L.push('');
          L.push('填「激励」后再算储能：电感用流过它的电流 I，电容用它两端的电压 V。');
        } else {
          var x = Number(rawV);
          if (!isFinite(x) || x <= 0) throw new Error('激励必须是大于 0 的数字');
          L.push('');
          L.push('储能公式：' + (isL ? 'E = ½·L·I²（磁场能量，与电流平方成正比）' : 'E = ½·C·V²（电场能量，与电压平方成正比）'));
          L.push('  等效元件：E = ' + (isL ? '½×' + sig(w.eq) + '×' + sig(x) + '²' : '½×' + sig(w.eq) + '×' + sig(x) + '²') + ' = ' + sig(0.5 * w.eq * x * x) + ' J');
          if (isL) {
            if (mode === 'series') {
              L.push('  串联电流相同，逐只：' + vals.map(function (v, ix) { return 'E' + (ix + 1) + '=' + sig(0.5 * v * x * x) + ' J' }).join('，') + '，相加 = ' + sig(vals.reduce(function (a, v) { return a + 0.5 * v * x * x }, 0)) + ' J（与等效值一致）');
              L.push('  电流上限取最小那一只的额定电流（' + vals.length + ' 只串联＝' + sig(Math.min.apply(null, vals)) + ' ' + unit + ' 那只先饱和）。');
            } else {
              L.push('  并联同一电压⇒磁链 λ=L_eq·I 相同，各支路电流 I_i=λ/L_i：' + vals.map(function (v, ix) { return 'I' + (ix + 1) + '=' + sig(w.eq * x / v) + ' A' }).join('，') + '（相加=' + sig(vals.reduce(function (a, v) { return a + w.eq * x / v }, 0)) + ' A=总电流）');
              L.push('  逐只储能 ' + vals.map(function (v, ix) { return 'E' + (ix + 1) + '=' + sig(0.5 * v * Math.pow(w.eq * x / v, 2)) + ' J' }).join('，') + '；理想电感并联才可按总电流直接用 ½L_eq·I²，实际支路电阻不同会改变分配。');
            }
          } else if (mode === 'parallel') {
            L.push('  并联电压相同，逐只：' + vals.map(function (v, ix) { return 'E' + (ix + 1) + '=' + sig(0.5 * v * x * x) + ' J' }).join('，') + '，相加 = ' + sig(vals.reduce(function (a, v) { return a + 0.5 * v * x * x }, 0)) + ' J');
            L.push('  逐只电荷 Q_i=C_i·V：' + vals.map(function (v) { return sig(v * x) + ' C' }).join('，'));
          } else {
            var Q = w.eq * x;
            L.push('  串联电荷相同 Q=C_eq·V=' + sig(Q) + ' C，各只电压 V_i=Q/C_i：' + vals.map(function (v) { return sig(Q / v) + ' V' }).join('，') + '（相加=' + sig(vals.reduce(function (a, v) { return a + Q / v }, 0)) + ' V=总电压）');
            L.push('  逐只储能 E_i=Q²/(2C_i)：' + vals.map(function (v) { return sig(Q * Q / (2 * v)) + ' J' }).join('，') + '；容值最小的那只分到最高电压，最先击穿。');
          }
        }
        L.push('');
        L.push('标准校验：');
        L.push('  10 µH + 22 µH 串联 = 32 µH；并联 = 1/(1/10+1/22) = 6.875 µH ✓');
        L.push('  10 µF 与 10 µF 串联 = 5 µF；并联 = 20 µF ✓');
        L.push('  10 mH 电感过 1 A：E = ½×0.01×1² = 5 mJ ✓');
        L.push('  100 µF 电容充到 25 V：E = ½×100e-6×25² = 31.25 mJ ✓');
        L.push('依据：电感 v=L·di/dt、电容 i=C·dv/dt，功率 p=vi 积分得 w=½Li² 与 w=½Cv²；串并联规则直接来自 KVL/KCL。');
        L.push('局限：电解电容有 ESR 与漏电流、电感有饱和电流与 DCR；把上式当理想上限，发热与耐压请按数据手册另算。');
        H.set(el, L.join('\n'));
      });
      H.bindCopy(el);
    }
  });

  // ---------- ㉗-6 交流有效值与功率因数 ----------
  var WAVES = {
    sine: { name: '正弦', rms: 1 / Math.SQRT2, avg: 2 / Math.PI, crest: Math.SQRT2 },
    square: { name: '方波（占空比 50%，双极）', rms: 1, avg: 1, crest: 1 },
    tri: { name: '三角波', rms: 1 / Math.sqrt(3), avg: 0.5, crest: Math.sqrt(3) },
    saw: { name: '锯齿波', rms: 1 / Math.sqrt(3), avg: 0.5, crest: 2 }
  };
  function toRms(v, basis, wv) {
    var pk = basis === 'pk' ? v : basis === 'pp' ? v / 2 : basis === 'avg' ? v / wv.avg : v / wv.rms;
    return { pk: pk, rms: pk * wv.rms, avg: pk * wv.avg, crest: pk / (pk * wv.rms) };
  }
  H.def('交流有效值功率因数', '计算转换', '波形→有效值，P=VIcosφ 与功率三角形、补偿电容', '◺', {
    title: '交流有效值、功率因数与功率三角形（P=V·I·cosφ）',
    sample: '',
    samples: ['220', '5', '0.8', '0.95', '50'],
    mount: function (el) {
      el.innerHTML = '<div class="tool-bar">'
        + '<label class="tool-lbl">波形 <select class="tool-sel"><option value="sine">正弦</option><option value="square">方波</option><option value="tri">三角波</option><option value="saw">锯齿波</option></select></label>'
        + '<label class="tool-lbl">电压 <input class="tool-num" type="number" step="any" value="220" style="width:100px" aria-label="电压"></label>'
        + '<label class="tool-lbl">口径 <select class="tool-sel"><option value="rms">有效值 Vrms</option><option value="pk">峰值 Vpk</option><option value="pp">峰峰 Vpp</option><option value="avg">全波整流平均值</option></select></label>'
        + '<label class="tool-lbl">电流 <input class="tool-num" type="number" step="any" value="5" style="width:100px" aria-label="电流"></label>'
        + '<label class="tool-lbl">口径 <select class="tool-sel"><option value="rms">有效值 Irms</option><option value="pk">峰值 Ipk</option><option value="pp">峰峰 Ipp</option></select></label>'
        + '<label class="tool-lbl">功率因数 cosφ <input class="tool-num" type="number" step="any" value="0.8" style="width:100px" aria-label="功率因数"></label>'
        + '<label class="tool-lbl">目标 cosφ（可留空） <input class="tool-num" type="number" step="any" placeholder="如 0.95" style="width:110px" aria-label="目标功率因数"></label>'
        + '<label class="tool-lbl">频率 Hz（补偿时必填） <input class="tool-num" type="number" step="any" value="50" style="width:100px" aria-label="频率"></label>'
        + '<button class="primary tool-run">计算</button><button class="tool-copy">复制结果</button></div><pre class="tool-out"></pre>';
      H.bind(el, function () {
        var wv = WAVES[selAt(el, 0)] || WAVES.sine, vv = uAt(el, 0, '电压'), vb = selAt(el, 1);
        var iv = uAt(el, 1, '电流'), ib = selAt(el, 2);
        var pf = nAt(el, 2, '功率因数');
        if (!(pf > 0 && pf <= 1)) throw new Error('功率因数必须在 0–1 之间');
        var V = toRms(vv, vb, wv);
        var wvI = wv;
        var I = ib === 'rms' ? { rms: iv, pk: iv * wv.crest } : ib === 'pk' ? { pk: iv, rms: iv * wv.rms } : { pk: iv / 2, rms: iv / 2 * wv.rms };
        var ph = Math.acos(pf), sin = Math.sin(ph), tan = Math.tan(ph);
        var S = V.rms * I.rms, P = S * pf, Q = S * sin;
        var L = [];
        L.push('一、波形口径（相对峰值 Vpk；' + wv.name + '）');
        L.push('  Vrms = ' + sig(wv.rms, 6) + '·Vpk    （正弦 =1/√2=0.70711，方波 =1，三角/锯齿 =1/√3=0.57735）');
        L.push('  Vavg(全波整流) = ' + sig(wv.avg, 6) + '·Vpk    波形因数 = Vrms/Vavg = ' + sig(wv.rms / wv.avg, 5) + '，峰值因数 Vpk/Vrms = ' + sig(wv.crest, 5));
        L.push('  换算链：Vpp = 2·Vpk；Vpk = Vrms/' + sig(wv.rms, 5) + '；Vavg = ' + sig(wv.avg, 5) + '·Vpk');
        L.push('  输入电压 ' + sig(vv) + '（' + vb + '）→ Vpk=' + sig(V.pk) + ' V，Vrms=' + sig(V.rms) + ' V，Vpp=' + sig(2 * V.pk) + ' V，整流平均=' + sig(V.avg) + ' V');
        L.push('  输入电流 ' + sig(iv) + '（' + ib + '）→ Irms=' + sig(I.rms) + ' A（电流默认按同一波形折算，非线性负载的电流波形另算）');
        L.push('');
        L.push('二、功率（单相，正弦稳态）');
        L.push('  视在功率 S = Vrms·Irms = ' + sig(V.rms) + '×' + sig(I.rms) + ' = ' + sig(S) + ' VA');
        L.push('  有功功率 P = V·I·cosφ = ' + sig(S) + '×' + sig(pf) + ' = ' + sig(P) + ' W');
        L.push('  无功功率 Q = S·sinφ，φ = arccos(' + sig(pf) + ') = ' + sig(ph * R2D, 5) + '°，sinφ = ' + sig(sin, 5) + ' → Q = ' + sig(Q) + ' var');
        L.push('  功率三角形核对：√(P²+Q²) = √(' + sig(P * P, 6) + '+' + sig(Q * Q, 6) + ') = ' + sig(Math.sqrt(P * P + Q * Q)) + ' VA，应等于 S = ' + sig(S) + ' VA ✓');
        L.push('  cosφ = P/S = ' + sig(P / S, 5) + '；电流公式 I = P/(V·cosφ) = ' + sig(P / (V.rms * pf)) + ' A');
        L.push('  三相对称负载：P = √3·U线·I线·cosφ = ' + sig(Math.sqrt(3) * V.rms * I.rms * pf) + ' W（若上面填的是线电压/线电流）');
        L.push('');
        var gRaw = (el.querySelectorAll('.tool-num')[3] || {}).value || '';
        if (String(gRaw).trim() !== '') {
          var g = Number(gRaw);
          if (!(g > pf && g <= 1)) throw new Error('目标功率因数必须大于当前 cosφ 且不超过 1');
          var fRaw = (el.querySelectorAll('.tool-num')[4] || {}).value || '';
          var f = String(fRaw).trim() === '' ? 50 : Number(fRaw);
          if (!(f > 0)) throw new Error('频率必须大于 0');
          var gt = Math.tan(Math.acos(g)), Qc = P * (tan - gt), Cc = Qc / (TWO_PI * f * V.rms * V.rms);
          L.push('三、并联电容补偿到 cosφ=' + sig(g, 4) + '（感性负载，压降忽略）');
          L.push('  Qc = P·(tanφ1 − tanφ2) = ' + sig(P) + '×(' + sig(tan, 5) + ' − ' + sig(gt, 5) + ') = ' + sig(Qc) + ' var');
          L.push('  C = Qc/(2πf·V²) = ' + sig(Qc) + '/(' + TWO_PI.toFixed(6) + '×' + sig(f) + '×' + sig(V.rms * V.rms) + ') = ' + sig(Cc) + ' F = ' + sig(Cc * 1e6) + ' µF');
          L.push('  补偿后电流降到 ' + sig(P / (V.rms * g)) + ' A（原 ' + sig(P / (V.rms * pf)) + ' A），线路损耗按平方比降为 ' + sig(Math.pow(pf / g, 2), 4) + ' 倍');
          L.push('  投切电容要串限流电抗器并避开谐波次数（50 Hz 系统 5/7 次谐波最易放大），过补偿会变容性、同样挨罚。');
        } else {
          L.push('三、想算补偿电容请把「目标 cosφ」填上（例：0.95），工具按 Qc=P(tanφ1−tanφ2)、C=Qc/(2πfV²) 出并联电容值。');
        }
        L.push('');
        L.push('标准校验：Vrms=220 V、Irms=5 A、cosφ=0.8 → S=1100 VA、P=880 W、Q=660 var、φ=36.87°（3-4-5 直角三角形）；');
        L.push('  目标 0.95、f=50 Hz → tanφ1−tanφ2=0.75−0.32868=0.42132，Qc=370.76 var，C=370.76/(2π·50·220²)=24.39 µF；');
        L.push('  正弦 220 Vrms 的峰值 =220×√2=311.13 V，峰峰 622.25 V（欧洲市电口径），与「峰值 311.13 V → 220 Vrms」互推一致。');
        L.push('依据：有效值定义 Vrms=√(1/T∫v²dt)，对 v=Vpk·sinωt 积分得 Vpk/√2；P=平均(vi)，v、i 相差 φ 时平均得 VIcosφ；S=VI 为视在功率，Q=VI sinφ。');
        L.push('局限：非正弦（变频器、开关电源）下 cosφ = 位移因数 × 失真因数，基波公式会低估所需补偿；三线/单相三线制另算。');
        H.set(el, L.join('\n'));
      });
      H.bindCopy(el);
    }
  });

  // ---------- ⑮-7 串口波特率与帧时间 ----------
  var STD_BAUD = [110, 300, 600, 1200, 2400, 4800, 9600, 19200, 38400, 57600, 115200, 230400, 460800, 921600, 1000000, 2000000];
  function frameBits(data, par, stop) { return 1 + data + (par > 0 ? 1 : 0) + stop }
  function nearestBaud(b) {
    var best = STD_BAUD[0], bd = Math.abs(b - best);
    for (var i = 1; i < STD_BAUD.length; i++) { var d = Math.abs(b - STD_BAUD[i]); if (d < bd) { bd = d; best = STD_BAUD[i] } }
    return { std: best, err: (b - best) / best * 100 };
  }
  H.def('串口波特率与帧时间', '计算转换', '8N1 之类帧格式算吞吐、耗时、时钟误差与分频', '⇄', {
    title: 'UART 波特率、帧格式与吞吐时间（1 起始位 + 数据 + 校验 + 停止位）',
    sample: '',
    samples: [null, '1024', '0.5', '0.5', '11.0592'],
    mount: function (el) {
      el.innerHTML = '<div class="tool-bar">'
        + '<label class="tool-lbl">波特率 <select class="tool-sel"><option>9600</option><option>1200</option><option>2400</option><option>4800</option><option>19200</option><option>38400</option><option>57600</option><option>115200</option><option>230400</option><option>460800</option><option>921600</option></select></label>'
        + '<label class="tool-lbl">自定义波特率（填了覆盖上面） <input class="tool-num" type="number" step="any" placeholder="可空" style="width:120px" aria-label="自定义波特率"></label>'
        + '<label class="tool-lbl">数据位 <select class="tool-sel"><option>8</option><option>5</option><option>6</option><option>7</option><option>9</option></select></label>'
        + '<label class="tool-lbl">校验 <select class="tool-sel"><option value="0">无（None）</option><option value="1">奇 Odd</option><option value="1">偶 Even</option><option value="1">Mark</option><option value="1">Space</option></select></label>'
        + '<label class="tool-lbl">停止位 <select class="tool-sel"><option value="1">1</option><option value="1.5">1.5</option><option value="2">2</option></select></label>'
        + '<label class="tool-lbl">过采样 <select class="tool-sel"><option value="16">16×</option><option value="8">8×</option></select></label>'
        + '<button class="primary tool-run">计算</button><button class="tool-copy">复制结果</button></div>'
        + '<div class="tool-bar">'
        + '<label class="tool-lbl">要传 N 字节 <input class="tool-num" type="number" step="any" placeholder="如 1024" style="width:110px" aria-label="字节数"></label>'
        + '<label class="tool-lbl">本端时钟偏差 % <input class="tool-num" type="number" step="any" placeholder="如 0.5" style="width:100px" aria-label="本端偏差"></label>'
        + '<label class="tool-lbl">对端时钟偏差 % <input class="tool-num" type="number" step="any" placeholder="如 0.5" style="width:100px" aria-label="对端偏差"></label>'
        + '<label class="tool-lbl">晶振 MHz <input class="tool-num" type="number" step="any" placeholder="如 11.0592" style="width:110px" aria-label="晶振"></label>'
        + '</div><pre class="tool-out"></pre>';
      H.bind(el, function () {
        var raw = (el.querySelectorAll('.tool-num')[0] || {}).value || '';
        var baud = String(raw).trim() === '' ? Number(selAt(el, 0)) : Number(raw);
        if (!(baud > 0)) throw new Error('波特率必须大于 0');
        var data = Number(selAt(el, 1)), par = Number(selAt(el, 2)), stop = Number(selAt(el, 3)), os = Number(selAt(el, 4));
        var bits = frameBits(data, par, stop), tb = 1 / baud, ft = bits * tb;
        var thr = baud / bits, eff = data / bits * 100;
        var L = [];
        L.push('帧格式（异步 UART，空闲为高）：1 位起始 + ' + data + ' 位数据 + ' + (par ? '1 位校验' : '无校验') + ' + ' + stop + ' 位停止。');
        L.push('');
        L.push('公式与代入：');
        L.push('  每帧位数 = 1 + 数据位 + 校验位 + 停止位 = 1 + ' + data + ' + ' + par + ' + ' + stop + ' = ' + sig(bits) + ' bit');
        L.push('  位时间 t = 1/波特率 = 1/' + sig(baud) + ' = ' + sig(tb) + ' s（' + sig(tb * 1e6) + ' µs）');
        L.push('  帧时间 = 每帧位数 × t = ' + sig(bits) + '/' + sig(baud) + ' = ' + sig(ft) + ' s（' + sig(ft * 1e3) + ' ms）');
        L.push('  理论吞吐 = 波特率/每帧位数 = ' + sig(baud) + '/' + sig(bits) + ' = ' + sig(thr) + ' 字节/秒（' + sig(thr / 1024, 5) + ' KiB/s）');
        L.push('  线上比特率 = 波特率 = ' + sig(baud) + ' bit/s，有效比特率 = ' + sig(baud * data / bits) + ' bit/s');
        L.push('  效率 = 数据位/每帧位数 = ' + data + '/' + sig(bits) + ' = ' + sig(eff, 5) + '%（其余都是开销）');
        L.push('');
        var nRaw = (el.querySelectorAll('.tool-num')[1] || {}).value || '';
        if (String(nRaw).trim() !== '') {
          var nB = Number(nRaw);
          if (!(nB > 0)) throw new Error('字节数必须大于 0');
          L.push('传输 ' + sig(nB) + ' 字节：');
          L.push('  时间 = N×每帧位数/波特率 = ' + sig(nB) + '×' + sig(bits) + '/' + sig(baud) + ' = ' + sig(nB * bits / baud) + ' s');
          L.push('  线上总位数 = N×' + sig(bits) + ' = ' + sig(nB * bits) + ' bit，其中净数据 ' + sig(nB * data) + ' bit');
          L.push('  若每帧之间再加 1 个空闲位（有些协议要求），时间变为 ' + sig(nB * (bits + 1) / baud) + ' s');
          L.push('  反过来 ' + sig(baud / 8) + ' 字节/秒是「按 8 bit 直算」的粗糙上限，真实值要除以每帧位数（' + sig(bits) + '），所以是 ' + sig(thr) + ' 字节/秒。');
        }
        // 时钟误差预算
        var e1R = (el.querySelectorAll('.tool-num')[2] || {}).value || '';
        var e2R = (el.querySelectorAll('.tool-num')[3] || {}).value || '';
        var last = 1 + data - 1 + (par ? 1 : 0); // 最后一个采样位的序号（0 基，起始位为 0）
        var budget = 0.5 / (last + 0.5) * 100;
        L.push('');
        L.push('时钟误差预算（接收机在起始位中段对齐，之后按本地时钟逐位采样）：');
        L.push('  最后一个采样点在数据/校验位上，序号 ' + last + '（0 基，起始位是 0），距起始位边沿 ( ' + last + ' + 0.5 )×t = ' + sig((last + 0.5) * tb * 1e6) + ' µs；');
        L.push('  保持在中点 ±½ 位内 ⇒ 允许总偏差 e < 0.5/( ' + last + ' + 0.5 ) = ' + sig(budget, 4) + '%（这是双方时钟偏差之和，含分频误差）');
        if (String(e1R).trim() !== '' || String(e2R).trim() !== '') {
          var a1 = String(e1R).trim() === '' ? 0 : Number(e1R), a2 = String(e2R).trim() === '' ? 0 : Number(e2R);
          if (!isFinite(a1) || !isFinite(a2) || a1 < 0 || a2 < 0) throw new Error('时钟偏差请填非负百分数');
          var tot = a1 + a2;
          L.push('  本端 ' + sig(a1) + '% + 对端 ' + sig(a2) + '% = 合计 ' + sig(tot, 4) + '%，理论预算 ' + sig(budget, 4) + '%：' + (tot >= budget ? '✗ 超出，末位采样会跑到错误的位里，必然乱码' : (tot > 2 ? '△ 在预算内但已超过 2% 的工程红线，长帧、温漂或分频误差叠加后容易失步' : '✓ 低于 2% 工程红线，安全')));
          L.push('  经验阈值 2% 的来历：10 位帧的理论预算约 ' + sig(budget, 4) + '%，扣掉分频取整误差、晶振温漂（普通晶振 ±20 ppm×温度，工业级 ±0.5%）与线间抖动后，业内按每端 ≤1%（合计 2%）设计；超过就丢帧或需要重同步。');
          if (tot > 2 && tot < budget) L.push('  补救：缩短帧（减少停止位以外的开销没法做，可换更高数据位占比）、改用同步时钟（I²C/SPI），或换精度更好的晶振。');
        } else {
          L.push('  填「本端/对端时钟偏差」可逐帧核对；本帧格式的总偏差预算为 ' + sig(budget, 4) + '%，工程上合计偏差超过 2% 就应当心失步（帧越长红线越紧）。');
        }
        // 分频
        var xRaw = (el.querySelectorAll('.tool-num')[4] || {}).value || '';
        if (String(xRaw).trim() !== '') {
          var fosc = Number(xRaw) * 1e6;
          if (!(fosc > 0)) throw new Error('晶振频率必须大于 0');
          var divr = fosc / (os * baud), di = Math.round(divr);
          if (di < 1) throw new Error('分频系数小于 1，该晶振带不动这个波特率');
          var act = fosc / (os * di), err = (act - baud) / baud * 100;
          L.push('');
          L.push('波特率分频（' + sig(fosc / 1e6) + ' MHz 晶振，' + os + '× 过采样）：');
          L.push('  分频值 = f/(过采样×波特率) = ' + sig(fosc) + '/(' + os + '×' + sig(baud) + ') = ' + sig(divr, 6) + ' → 取整 ' + di);
          L.push('  实际波特率 = ' + sig(fosc) + '/(' + os + '×' + di + ') = ' + sig(act) + ' Hz，误差 ' + sig(err, 3) + '%');
          L.push('  ' + (Math.abs(err) < 0.1 ? '✓ 误差可忽略（' + sig(fosc / 1e6) + ' MHz 对 ' + sig(baud) + ' 接近整除）' : Math.abs(err) < 2 ? '△ 误差 ' + sig(err, 3) + '%，单帧没问题，但要计入上面的误差预算' : '✗ 误差 ' + sig(err, 3) + '% 已超 2%，请换晶振（如 11.0592/14.7456/18.432/24.576 MHz 系列）'));
          L.push('  标准校验：11.0592 MHz ÷16 ÷9600 = 72 整除，误差 0%；12 MHz ÷16 ÷9600 = 78.125 → 取 78 → 9615.38 Hz，误差 +0.16%。');
        } else {
          L.push('');
          L.push('填「晶振 MHz」可核对分频取整误差：11.0592 MHz÷16÷9600=72 整除（误差 0），12 MHz 则 78.125 取整后实际 9615.38 Hz（+0.16%）。');
        }
        var nb = nearestBaud(baud);
        L.push('');
        L.push('标准校验：9600 bps、8N1 → 每帧 1+8+0+1=10 bit，位时间 104.17 µs，帧时间 1.0417 ms，理论吞吐 9600/10=960 字节/秒，效率 80%，与 RS-232 常见结论一致。');
        if (nb.std !== baud) L.push('自定义波特率 ' + sig(baud) + ' 不在常用标准表内，最接近 ' + nb.std + '（差 ' + sig(nb.err, 4) + '%）；两边必须设成完全相同的帧格式与波特率。');
        else L.push('波特率 ' + baud + ' 属 RS-232/UART 常用标准值（110/300/600/1200/2400/4800/9600/19200/38400/57600/115200/230400/460800/921600）。');
        if (data === 5 && stop === 1) L.push('△ 5 数据位传统上配 1.5 停止位（电传/Baudot 习惯），配 1 位也能通，但两端必须一致。');
        if (stop === 1.5 && data !== 5) L.push('△ 1.5 停止位只有沿用老式 UART 的芯片在 5 数据位下提供，多数现代外设（含 USB 转串芯片）在 8 位模式下无法设成 1.5，请改 1 或 2。');
        if (data === 9) L.push('△ 9 数据位是 STM32/AVR 多机通信的扩展用法，奇偶校验按前 8 位算，第 9 位常作地址位。');
        if (data === 5) L.push('· 5 数据位 + 1.5 停止位是电传（Baudot）传统格式，' + sig(frameBits(5, 1, 1.5)) + ' bit/帧。');
        L.push('· Mark/Space 校验不检查数据，只把校验位固定为高/低，某些协议用它作第 9 位线路提示。');
        L.push('依据：UART 每帧固定开销（起始 1 位 + 停止 ≥1 位），波特率是符号率；本工具按 1 符号 = 1 bit（常规 NRZ UART）计算，不涉 QAM 类多比特符号。');
        H.set(el, L.join('\n'));
      });
      H.bindCopy(el);
    }
  });

  // ---------- ⑯-8 罗马数字与中文小写互转 ----------
  var ROM = [[1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'], [100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']];
  var ROMV = { I: 1, V: 5, X: 10, L: 50, C: 100, D: 500, M: 1000 };
  var CN = '零一二三四五六七八九';
  function toRoman(n) {
    if (!(n >= 1 && n <= 3999)) throw new Error('罗马数字按古典规则只能表示 1–3999（更大的数需要带上划线的记法，本工具不支持）');
    var s = '';
    for (var i = 0; i < ROM.length; i++) while (n >= ROM[i][0]) { s += ROM[i][1]; n -= ROM[i][0] }
    return s;
  }
  function fromRoman(t) {
    var up = String(t).toUpperCase().replace(/\s/g, ''), sum = 0;
    if (!up) throw new Error('请输入罗马数字');
    for (var i = 0; i < up.length; i++) {
      var v = ROMV[up[i]];
      if (!v) throw new Error('非法罗马字符：' + up[i] + '（只能用 I V X L C D M）');
      var nx = ROMV[up[i + 1]];
      if (nx && nx > v) { sum += nx - v; i++ } else sum += v;
    }
    var back = toRoman(sum);
    if (back !== up) throw new Error('非规范写法：' + up + ' 的规范写法是 ' + back + '（减数只允许 I 放在 V/X 前、X 放在 L/C 前、C 放在 D/M 前，且同一字符不能连写超过 3 次）');
    return sum;
  }
  function cnSection(g) {
    var d = g.padStart(4, '0').split('').map(Number), out = '', units = ['', '十', '百', '千'];
    for (var i = 0; i < 4; i++) {
      var v = d[i], p = 3 - i;
      if (v === 0) { if (out && out[out.length - 1] !== '零') out += '零'; continue }
      out += CN[v] + units[p];
    }
    return out.replace(/零+$/, '');
  }
  function toCn(n) {
    if (!isFinite(n) || Math.floor(n) !== n || n < 0) throw new Error('中文小写只支持非负整数（小数请分段自己拼，负数请写「负」+绝对值）');
    if (n > 999999999999) throw new Error('超出支持范围（最大 9999 亿 = 999999999999）');
    if (n === 0) return '零';
    var BIG = ['', '万', '亿'], secs = [], s = String(n);
    while (s.length) { secs.unshift(s.slice(-4).padStart(4, '0')); s = s.slice(0, -4) }
    secs[0] = secs[0].replace(/^0+/, '');
    var out = '', pending = false;
    for (var i = 0; i < secs.length; i++) {
      var val = Number(secs[i]), idx = secs.length - 1 - i;
      if (val === 0) { if (out) pending = true; continue }
      if (out && (pending || /^0/.test(secs[i]))) out += '零';
      out += cnSection(secs[i]) + BIG[idx];
      pending = false;
    }
    return out.replace(/^一十/, '十');
  }
  function fromCn(t) {
    var U = { 千: 1000, 百: 100, 十: 10 }, D = {};
    for (var i = 0; i <= 9; i++) D[CN[i]] = i;
    var s = String(t).replace(/\s/g, '').replace(/[〇○]/g, '零').replace(/两/g, '二');
    if (!s) throw new Error('请输入中文数字');
    var bad = s.match(/[^零一二三四五六七八九十百千万亿]/g);
    if (bad) throw new Error('非法字符：' + Array.from(new Set(bad)).join('') + '（本工具是小写位值数字；金额大写请用「金额中文大写」）');
    if (!/[十百千万亿]/.test(s) && s.length > 1) throw new Error('「' + s + '」是逐字读法（如 二○二六），没有位值单位，无法还原成整数；这类年份请直接按阿拉伯数字处理');
    var total = 0, section = 0, num = -1, seen = false;
    for (var k = 0; k < s.length; k++) {
      var c = s[k];
      if (c === '零') { if (num >= 0) section += num; num = -1; seen = true; continue }
      if (D[c] !== undefined) { if (num >= 0) throw new Error('连续数字字符：' + c + '（位值中文必须带 十/百/千 等单位）'); num = D[c]; seen = true; continue }
      if (U[c]) { section += (num >= 0 ? num : 1) * U[c]; num = -1; seen = true; continue }
      var v = section + (num >= 0 ? num : 0);
      if (v === 0 && c === '万' && total === 0) throw new Error('「万」前缺少数字');
      if (c === '亿') total = (total + v) * 1e8;
      else total = total >= 1e8 ? total + v * 1e4 : (total + v) * 1e4;
      section = 0; num = -1; seen = true;
    }
    if (!seen) throw new Error('没识别到数字');
    var r = total + section + (num >= 0 ? num : 0);
    if (r > 999999999999) throw new Error('超出支持范围（最大 9999 亿）');
    return r;
  }
  function detect(s) {
    if (/^-?[\d,，]+$/.test(s)) return 'n';
    if (/^[IVXLCDM\s]+$/i.test(s) && s.replace(/\s/g, '').length) return 'r';
    if (/[零一二三四五六七八九十百千万亿两〇○佰壹]/.test(s)) return 'c';
    return '?';
  }
  H.def('罗马数字中文互转', '生活工具', '阿拉伯数字、罗马数字、中文小写三向互转与校验', 'Ⅻ', {
    title: '罗马数字 ↔ 阿拉伯数字 ↔ 中文小写',
    sample: 'MCMXXIV',
    mount: function (el) {
      el.innerHTML = '<input class="tool-in" type="text" placeholder="填 1924 / MCMXXIV / 二千零二十六 任一种" aria-label="数字输入">'
        + '<div class="tool-bar"><label class="tool-lbl">方向 <select class="tool-sel">'
        + '<option value="auto">自动识别并给出全部写法</option><option value="n2r">数字 → 罗马</option><option value="r2n">罗马 → 数字</option>'
        + '<option value="n2c">数字 → 中文小写</option><option value="c2n">中文小写 → 数字</option></select></label>'
        + '<button class="primary tool-run">转换</button><button class="tool-copy">复制结果</button></div><pre class="tool-out"></pre>';
      H.bind(el, function () {
        var s = txt(el).trim(), dir = selAt(el, 0);
        if (!s) throw new Error('请输入数字、罗马数字或中文小写');
        var kind = detect(s);
        var KN = { n: '阿拉伯数字', r: '罗马数字', c: '中文小写' };
        if (dir !== 'auto' && kind !== dir.charAt(0)) throw new Error('所选方向要求输入' + (KN[dir.charAt(0)] || '') + '，但这段内容是' + (KN[kind] || '无法识别的内容') + '，请改选「自动识别」');
        var n = kind === 'n' ? Number(s.replace(/[,，]/g, '')) : kind === 'r' ? fromRoman(s) : kind === 'c' ? fromCn(s) : NaN;
        if (!isFinite(n)) throw new Error('无法识别输入：' + s + '（支持 1924 / MCMXXIV / 二千零二十六）');
        if (Math.floor(n) !== n) throw new Error('只支持整数，收到 ' + n);
        var L = [], rom = n >= 1 && n <= 3999 ? toRoman(n) : null, cn = toCn(n);
        L.push('输入：' + s + '  →  判定为' + ({ n: '阿拉伯数字', r: '罗马数字', c: '中文小写' }[kind]) + '  →  整数 ' + n);
        L.push('');
        L.push('  阿拉伯数字 : ' + n.toLocaleString('zh-CN'));
        L.push('  罗马数字   : ' + (rom || '（超出 1–3999，古典记法写不出来；年份等长数请用上划线扩展记法，本工具不做）'));
        L.push('  中文小写   : ' + cn);
        if (rom) {
          var m = s.toUpperCase().replace(/\s/g, ''), seg = [];
          if (kind === 'r') {
            var rest = m, tot = 0;
            for (var i = 0; i < ROM.length; i++) while (rest.indexOf(ROM[i][1]) === 0) { tot += ROM[i][0]; seg.push(ROM[i][1] + '=' + ROM[i][0]); rest = rest.slice(ROM[i][1].length) }
            L.push('');
            L.push('罗马数字逐段核对：' + seg.join(' + ') + ' = ' + tot + '（' + (tot === n && !rest ? '与结果一致 ✓' : '剩余未匹配 ' + rest) + '）');
          }
          L.push('');
          L.push('罗马数字规则：I=1 V=5 X=10 L=50 C=100 D=500 M=1000；大数在左按加，小数在大数左边按减（IV=4、IX=9、XL=40、XC=90、CD=400、CM=900）。');
          L.push('  减记只许「一位」且只限 I 对 V/X、X 对 L/C、C 对 D/M；同一字符最多连写 3 次（4 写作 IV 不是 IIII，钟表盘上的 IIII 是装饰写法，不被本工具接受）。');
          L.push('  没有 0 的记号：罗马数字里空位就是空着（如 2026 = MMXXVI，中间的「0 十、0 百」不写）；中世纪抄写员另造了 nulla/N 表示零，不进标准。');
          L.push('  上限：古典写法最大 3999 = MMMCMXCIX；更大数值需 x̄（上划线＝乘 1000）等扩展记法，学术之外几乎不用。');
        }
        L.push('');
        L.push('中文小写规则：四位一节（个十百千），节权 万、亿；' + (n === 0 ? '「零」独占一档。' : '本节值 = ' + String(n).replace(/-/g, '') + ' → 分节 ' + (function () { var t = String(n), g = []; while (t.length) { g.unshift(t.slice(-4)); t = t.slice(0, -4) } return g.join(' | ') })() + '。'));
        L.push('  连续的零只读一个（1005 → 一千零五，不写「一千零零五」），节末的零不读（2000 → 二千），十位开头省一十（10 → 十、12 → 十二，但 110 → 一百一十）。');
        L.push('  中文小写（一二三四五六七八九十百千万亿）用于日常计数；大写（壹贰叁…）用于金额防篡改，请到「金额中文大写」工具做。');
        L.push('');
        L.push('标准校验：MCMXXIV = M+CM+XX+IV = 1000+900+20+4 = 1924 ✓；MMXXVI = MM+XX+VI = 2000+20+6 = 2026 ✓；');
        L.push('  2026 → 二千零二十六 ✓（个位 2、十位 2、百位 0 读一个零、千位 2）；1005 → 一千零五；100000 → 十万；3999 → MMMCMXCIX；0 → 零（罗马数字无对应写法）。');
        L.push('依据：位置计数法与减记制两套规则的直接实现，转换过程可逆（转出的罗马/中文再转回应得原值）。');
        H.set(el, L.join('\n'));
      });
      H.bindCopy(el);
    }
  });
})();
