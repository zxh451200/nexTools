/* NexTools 门户 · 分组 fx（汇率换算）
 * 零依赖、零外网：内置离线示例快照 + 可编辑汇率表（1 单位外币 = X CNY）。
 * 汇率表只存 localStorage（nex_fx_rates），不做任何网络请求。
 */
(function () {
  var H = (window.__nexH || {});
  if (!H.def) return;

  var LS_KEY = 'nex_fx_rates';
  var SNAP_DATE = '2026-10-20';
  // 欧洲央行每日参考汇率（欧元基准），经 Frankfurter 公开镜像换算成「1 单位外币 = X CNY」。
  // 只是下载时点的离线快照；ECB 参考价不含 TWD 等币种，跨境结算以银行牌价为准。
  var SNAP_SRC = '欧洲央行参考汇率（经 Frankfurter 获取，2026-10-20）';
  var DEFAULT_TEXT = [
    'CNY 1',
    'USD 6.67824',
    'EUR 7.48952',
    'JPY 0.0422315',
    'GBP 8.91266',
    'HKD 0.850847',
    'SGD 5.22358',
    'AUD 4.66461',
    'CAD 4.75285',
    'CHF 8.10833',
    'KRW 0.00502917',
    'THB 0.198456'
  ].join('\n');

  // 解析并校验汇率表。成功返回 {rates, order, text}，失败抛中文错误（带行号）。
  function parseRates(raw) {
    var lines = String(raw == null ? '' : raw).split(/\r?\n/);
    var rates = {}, order = [], at = {}, out = [];
    for (var i = 0; i < lines.length; i++) {
      var line = lines[i].trim();
      var no = i + 1;
      if (!line || line.charAt(0) === '#') continue;
      var parts = line.split(/\s+/);
      if (parts.length !== 2) {
        throw new Error('第 ' + no + ' 行格式不对：「' + line + '」。每行应为「代码 汇率」，例如 USD 7.10');
      }
      var code = parts[0].toUpperCase();
      if (!/^[A-Z]{3}$/.test(code)) {
        throw new Error('第 ' + no + ' 行：币种代码「' + parts[0] + '」必须是 3 位字母，例如 USD');
      }
      var rateText = parts[1];
      if (!/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(rateText)) {
        throw new Error('第 ' + no + ' 行：汇率「' + rateText + '」不是有效数字，请填大于 0 的数，例如 7.10');
      }
      var rate = Number(rateText);
      if (!isFinite(rate) || !(rate > 0)) {
        throw new Error('第 ' + no + ' 行：汇率「' + rateText + '」必须大于 0（表示 1 单位外币折合多少 CNY）');
      }
      if (at[code]) {
        throw new Error('第 ' + no + ' 行：币种 ' + code + ' 重复（第 ' + at[code] + ' 行已出现）');
      }
      at[code] = no;
      rates[code] = rate;
      order.push(code);
      out.push(code + ' ' + rateText);
    }
    if (!at.CNY) {
      throw new Error('汇率表缺少 CNY（人民币）行：CNY 必须存在，且汇率固定为 1');
    }
    if (rates.CNY !== 1) {
      throw new Error('第 ' + at.CNY + ' 行：CNY 的汇率必须固定为 1（当前 ' + rates.CNY + '）');
    }
    if (order.length < 2) {
      throw new Error('汇率表至少需要 CNY 和另一种币种才能换算');
    }
    return { rates: rates, order: order, text: out.join('\n') };
  }

  // 金额大时 2 位小数，中等 4 位，小于 1 时 6 位；始终落在 2–6 位之间。
  function fmt(v) {
    if (!isFinite(v)) throw new Error('数值超出可表示范围，请缩小金额或检查汇率是否过大');
    var a = Math.abs(v);
    var d = a >= 100 ? 2 : a >= 1 ? 4 : 6;
    return v.toFixed(d);
  }

  H.def('汇率换算', '计算转换', '离线汇率表换算：CNY/USD/EUR/JPY 等多币种，汇率可编辑，不联网', '💱', {
    title: '汇率换算（离线汇率表 · 可编辑）',
    sample: '100',
    mount: function (el) {
      el.innerHTML =
        '<p style="margin:0 0 10px;font-size:12px;line-height:1.7;color:inherit;opacity:.75">'
          + '<b>离线汇率表</b> · 快照日期：' + SNAP_DATE + ' · 来源：' + SNAP_SRC + '。数值为 ECB 参考中间价，仍请按当日银行牌价复核。<br>'
          + '离线快照，不自动更新；跨境结算请以银行牌价为准。</p>'
        + '<div class="tool-bar">'
          + '<label class="tool-lbl">金额 <input id="fxAmount" class="tool-in tool-num" type="number" step="any" min="0" inputmode="decimal" placeholder="如 100" aria-label="金额"></label>'
          + '<label class="tool-lbl">源币种 <select id="fxFrom" class="tool-sel" aria-label="源币种"></select></label>'
          + '<label class="tool-lbl">目标币种 <select id="fxTo" class="tool-sel" aria-label="目标币种"></select></label>'
          + '<button class="tool-copy" type="button" id="fxSwap">⇄ 交换币种</button>'
        + '</div>'
        + '<pre class="tool-out" id="fxOut" aria-live="polite" aria-label="换算结果"></pre>'
        + '<p style="margin:12px 0 6px;font-size:12px;color:inherit;opacity:.75">汇率表（每行：1 单位外币 = X CNY；CNY 固定为 1；# 开头为注释）</p>'
        + '<textarea id="fxRates" class="tool-in" rows="14" spellcheck="false" aria-label="汇率表"></textarea>'
        + '<div class="tool-bar">'
          + '<button class="primary tool-run" type="button" id="fxApply">应用汇率表</button>'
          + '<button class="tool-copy" type="button" id="fxCopy">复制结果</button>'
          + '<button class="tool-copy" type="button" id="fxReset">恢复内置快照</button>'
          + '<button class="tool-copy" type="button" id="fxOnline">刷新在线汇率</button>'
        + '</div>';

      var amount = el.querySelector('#fxAmount');
      var fromSel = el.querySelector('#fxFrom');
      var toSel = el.querySelector('#fxTo');
      var ratesEl = el.querySelector('#fxRates');
      var outEl = el.querySelector('#fxOut');

      var rates = {};
      var order = [];

      function fillSelect(sel, want) {
        sel.innerHTML = '';
        for (var i = 0; i < order.length; i++) {
          var o = document.createElement('option');
          o.value = order[i];
          o.textContent = order[i];
          sel.appendChild(o);
        }
        if (order.indexOf(want) < 0) want = order[0];
        sel.value = want;
      }

      function rebuild(wantFrom, wantTo) {
        var fallbackFrom = rates.USD ? 'USD' : (order[0] === 'CNY' ? order[1] : order[0]);
        fillSelect(fromSel, wantFrom || fallbackFrom);
        fillSelect(toSel, wantTo || 'CNY');
      }

      function convert(showApplied) {
        var raw = String(amount.value == null ? '' : amount.value).trim();
        if (!raw) {
          if (showApplied) H.set(el, '✓ 汇率表已应用（' + order.length + ' 种币种）。输入金额后自动换算。');
          else H.set(el, '');
          return;
        }
        var amt = Number(raw);
        if (!isFinite(amt)) throw new Error('金额「' + raw + '」不是有效数字，请输入如 100 的数值');
        if (amt < 0) throw new Error('金额不能为负数，请输入 0 或正数');
        var from = fromSel.value, to = toSel.value;
        if (!(from in rates) || !(to in rates)) {
          throw new Error('所选币种不在当前汇率表中：请先点「应用汇率表」');
        }
        var cross = rates[from] / rates[to];
        if (!isFinite(cross) || !(cross > 0)) {
          throw new Error('汇率数据异常（' + from + ' → ' + to + '），请检查汇率表');
        }
        var res = amt * cross;
        if (!isFinite(res)) throw new Error('换算结果超出可表示范围，请缩小金额或检查汇率');

        var lines = [];
        lines.push('结果：' + fmt(res) + ' ' + to);
        lines.push('计算：' + fmt(amt) + ' ' + from + ' × ' + fmt(rates[from]) + ' ÷ ' + fmt(rates[to]) + ' = ' + fmt(res) + ' ' + to);
        lines.push('反向：1 ' + to + ' = ' + fmt(1 / cross) + ' ' + from);
        lines.push('交叉汇率：1 ' + from + ' = ' + fmt(cross) + ' ' + to);
        lines.push('汇率表：1 ' + from + ' = ' + fmt(rates[from]) + ' CNY；1 ' + to + ' = ' + fmt(rates[to]) + ' CNY（ECB 离线快照 ' + SNAP_DATE + '）');
        H.set(el, lines.join('\n'));
      }

      function safeConvert(showApplied) {
        try { convert(showApplied) } catch (e) { H.set(el, '✗ ' + H.errText(e)) }
      }

      amount.addEventListener('input', function () { safeConvert(false) });
      fromSel.addEventListener('change', function () { safeConvert(false) });
      toSel.addEventListener('change', function () { safeConvert(false) });

      // 主按钮：解析 textarea → 校验 → 应用 → 存本机 → 重算
      H.bind(el, function () {
        var oldFrom = fromSel.value, oldTo = toSel.value;
        var parsed = parseRates(ratesEl.value);
        rates = parsed.rates;
        order = parsed.order;
        ratesEl.value = parsed.text;
        rebuild(oldFrom, oldTo);
        try { localStorage.setItem(LS_KEY, parsed.text) } catch (e) { /* 隐私模式/配额满：本次仍可用 */ }
        convert(true);
      });

      el.querySelector('#fxSwap').onclick = function () {
        try {
          var a = fromSel.value;
          fromSel.value = toSel.value;
          toSel.value = a;
          convert(false);
        } catch (e) { H.set(el, '✗ ' + H.errText(e)) }
      };

      el.querySelector('#fxReset').onclick = function () {
        try {
          var parsed = parseRates(DEFAULT_TEXT);
          rates = parsed.rates;
          order = parsed.order;
          ratesEl.value = parsed.text;
          rebuild('USD', 'CNY');
          try { localStorage.removeItem(LS_KEY) } catch (e) { /* 忽略 */ }
          convert(true);
        } catch (e) { H.set(el, '✗ ' + H.errText(e)) }
      };

      // 在线汇率：同源后端 /portal/fx/latest（固定 Frankfurter/ECB 上游，后端 1h 缓存）。
      // 前端不直连外网；失败时保留当前离线快照。
      el.querySelector('#fxOnline').onclick = function () {
        var btn = this;
        if (btn.disabled) return;
        btn.disabled = true;
        var old = btn.textContent;
        btn.textContent = '获取中…';
        fetch('/api/v1/portal/fx/latest', { headers: { Accept: 'application/json' } })
          .then(function (r) { return r.json() })
          .then(function (j) {
            if (!j || j.code !== 0 || !j.data || !j.data.rates) throw new Error((j && j.message) || '接口没有返回汇率');
            var lines = ['CNY 1'];
            Object.keys(j.data.rates).filter(function (k) { return k !== 'CNY' })
              .sort().forEach(function (k) { lines.push(k + ' ' + Number(j.data.rates[k]).toFixed(6)) });
            ratesEl.value = lines.join('\n');
            var parsed = parseRates(ratesEl.value);
            rates = parsed.rates; order = parsed.order;
            rebuild('USD', 'CNY');
            try { localStorage.setItem(LS_KEY, parsed.text) } catch (e) { }
            convert(true);
            H.set(el, (outEl.textContent || '') + '\n\n在线汇率日期：' + (j.data.date || '-') + '（ECB 参考价，后端缓存 1 小时）');
          })
          .catch(function (e) {
            H.set(el, '✗ 在线汇率获取失败：' + H.errText(e) + '\n（继续使用当前离线快照；稍后再试）');
          })
          .then(function () { btn.disabled = false; btn.textContent = old; });
      };

      el.querySelector('#fxCopy').onclick = function () {
        try {
          var s = outEl.textContent || '';
          if (!s) { if (window.toast) toast('还没有结果'); return }
          var done = function () { if (window.toast) toast('已复制') };
          var legacy = function () {
            var ta = document.createElement('textarea');
            ta.value = s;
            ta.style.position = 'fixed';
            ta.style.opacity = '0';
            document.body.appendChild(ta);
            ta.select();
            try { document.execCommand('copy'); done() }
            catch (e) { if (window.toast) toast('复制失败，请手动选中结果') }
            document.body.removeChild(ta);
          };
          if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(s).then(done, legacy);
          } else legacy();
        } catch (e) { H.set(el, '✗ ' + H.errText(e)) }
      };

      // 刷新恢复：优先用 nex_fx_rates；损坏时退回内置快照（不静默删用户数据）
      var initial = DEFAULT_TEXT;
      try {
        var saved = localStorage.getItem(LS_KEY);
        if (saved) initial = parseRates(saved).text;
      } catch (e) {
        initial = DEFAULT_TEXT;
      }
      var parsed0 = parseRates(initial);
      rates = parsed0.rates;
      order = parsed0.order;
      ratesEl.value = parsed0.text;
      rebuild('USD', 'CNY');
      safeConvert(false);
    }
  });
})();
