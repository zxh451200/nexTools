/* NexTools 门户 · 生活工具：节假日与调休（chinese-days 1.5.9，MIT，本地数据）
 * 一个 mount 内三种查询：某日判定 / 区间统计 / 下一个假期。
 * 库只收录已公布的年份（实测 2004–2026）；越界一律如实报「库未覆盖」，不按普通周末猜。 */
(function () {
  var H = window.__nexH;
  if (!H) return;

  var NX = null;
  var COVER = {};
  var COVER_RANGE = null;
  var MAX_DAYS = 366;
  var DAY_MS = 86400000;
  var WEEK = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
  var WEEK_EN = {
    Sunday: 1, Monday: 1, Tuesday: 1, Wednesday: 1,
    Thursday: 1, Friday: 1, Saturday: 1
  };
  // 库里写的是「中秋 / 清明 / 端午」，展示时补成日常叫法；比较仍用库里的原名
  var CN_ALIAS = { '中秋': '中秋节', '清明': '清明节', '端午': '端午节' };
  function cnShow(cn) { return CN_ALIAS[cn] || cn }

  function pad2(n) { return (n < 10 ? '0' : '') + n }
  function ymd(y, m, d) { return y + '-' + pad2(m) + '-' + pad2(d) }
  function todayStr() {
    var t = new Date();
    return ymd(t.getFullYear(), t.getMonth() + 1, t.getDate())
  }
  function dayNo(s) {
    var p = s.split('-');
    return Math.round(Date.UTC(+p[0], +p[1] - 1, +p[2]) / DAY_MS)
  }
  function shift(s, n) {
    var d = new Date(dayNo(s) * DAY_MS + n * DAY_MS);
    return ymd(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate())
  }
  function diffDays(a, b) { return dayNo(b) - dayNo(a) }
  function weekIdx(s) {
    var p = s.split('-');
    return new Date(Date.UTC(+p[0], +p[1] - 1, +p[2])).getUTCDay()
  }
  function weekCN(s) { return WEEK[weekIdx(s)] }
  function isWeekend(s) { var w = weekIdx(s); return w === 0 || w === 6 }

  // 库对 2026-02-30 / 2026-13-01 会静默滚到下个月，必须先自己把日期卡死
  function parseYmd(raw, label) {
    var s = String(raw == null ? '' : raw).replace(/^\s+|\s+$/g, '');
    if (!s) throw new Error(label + '没填：请按 YYYY-MM-DD 输入，例如 2026-10-01');
    var m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(s);
    if (!m) throw new Error(label + '格式不对：「' + s + '」不是 YYYY-MM-DD —— 请改成 2026-10-01 这种 4 位年-月-日再查');
    var y = +m[1], mo = +m[2], d = +m[3];
    var t = new Date(Date.UTC(y, mo - 1, d));
    if (t.getUTCFullYear() !== y || t.getUTCMonth() !== mo - 1 || t.getUTCDate() !== d) {
      throw new Error(label + '不存在：' + y + ' 年 ' + mo + ' 月没有 ' + d + ' 日 —— 请核对月份和日期后重试')
    }
    return ymd(y, mo, d)
  }

  function one(el, cls) {
    var n = el.querySelector('.' + cls);
    if (!n) throw new Error('页面控件缺失（' + cls + '）：请刷新页面后重试');
    return n
  }

  function lib() {
    if (NX) return Promise.resolve(NX);
    return H.need('vendor/nex-holidays.js', 'NexHolidays').then(function (nx) {
      if (!nx || typeof nx.getDayDetail !== 'function') {
        throw new Error('节假日库加载后不可用：window.NexHolidays 里没有 getDayDetail —— 请刷新页面；若还失败，说明 vendor/nex-holidays.js 版本不对')
      }
      NX = nx;
      return nx
    }, function (e) {
      throw new Error('节假日库没加载成功：请检查网络后刷新页面重试（详情：' + H.errText(e) + '）')
    })
  }

  // 覆盖判定只看「元旦 1-3」或「国庆 10-1~10-7」：库内每个有数据的年份都至少有其中一段，
  // 整年扫描 365 天太慢，这个探针实测 2004–2026 全部命中、1990–2003 与 2027 以后全部落空。
  function yearHas(nx, y) {
    if (COVER[y] === undefined) {
      COVER[y] = nx.getHolidaysInRange(y + '-01-01', y + '-01-03', false).length > 0
        || nx.getHolidaysInRange(y + '-10-01', y + '-10-07', false).length > 0
    }
    return COVER[y]
  }
  function coverage(nx) {
    if (COVER_RANGE) return COVER_RANGE;
    var lo = null, hi = null, y;
    for (y = 1990; y <= 2060; y++) {
      if (yearHas(nx, y)) { if (lo === null) lo = y; hi = y }
    }
    COVER_RANGE = { lo: lo, hi: hi };
    return COVER_RANGE
  }
  function ensureYear(nx, y, label) {
    if (yearHas(nx, y)) return;
    var c = coverage(nx);
    throw new Error(label + ' ' + y + ' 年未被库覆盖：chinese-days 1.5.9 实测只收录 ' + c.lo + '–' + c.hi
      + ' 年的放假安排 —— 本工具不按普通周末猜测，请换覆盖范围内的日期')
  }

  // getDayDetail().name 形如 "National Day,国庆节,3"；普通日子是 "Sunday"；调休上班日也带节日名
  function parseHol(detail) {
    if (!detail || !detail.name) return null;
    var parts = String(detail.name).split(',');
    if (parts.length === 1 && WEEK_EN[parts[0]]) return null;
    var stat = null;
    if (parts.length >= 3 && /^\d+$/.test(parts[parts.length - 1])) stat = parseInt(parts.pop(), 10);
    var en = parts.length > 1 ? parts[0] : '';
    var cn = parts.length > 1 ? parts.slice(1).join('、') : parts[0];
    if (!cn) return null;
    return { cn: cn, en: en, stat: stat }
  }

  function groupOf(nx, s, cn) {
    var start = s, end = s, i, d, hp;
    for (i = 0; i < 40; i++) {
      d = nx.getDayDetail(shift(start, -1));
      hp = parseHol(d);
      if (d.work || !hp || hp.cn !== cn) break;
      start = shift(start, -1)
    }
    for (i = 0; i < 40; i++) {
      d = nx.getDayDetail(shift(end, 1));
      hp = parseHol(d);
      if (d.work || !hp || hp.cn !== cn) break;
      end = shift(end, 1)
    }
    return { start: start, end: end, days: diffDays(start, end) + 1 }
  }

  // 调休上班日自己不是假期，groupOf 会得到「1 天」；从它两侧找最近的一个同名假期日，再取完整区间
  function groupFor(nx, s, cn) {
    var d = nx.getDayDetail(s), i, cur, dd, hp;
    if (!d.work) return groupOf(nx, s, cn);
    for (i = 1; i <= 40; i++) {
      cur = shift(s, -i);
      dd = nx.getDayDetail(cur);
      hp = parseHol(dd);
      if (!dd.work && hp && hp.cn === cn) return groupOf(nx, cur, cn);
      cur = shift(s, i);
      dd = nx.getDayDetail(cur);
      hp = parseHol(dd);
      if (!dd.work && hp && hp.cn === cn) return groupOf(nx, cur, cn)
    }
    return null
  }

  function makeups(nx, start, end, cn) {
    var from = shift(start, -31), to = shift(end, 31), out = [], cur = from, i, d, hp;
    for (i = 0; i < 140 && cur <= to; i++) {
      d = nx.getDayDetail(cur);
      hp = parseHol(d);
      if (d.work && hp && hp.cn === cn) out.push(cur);
      cur = shift(cur, 1)
    }
    return out
  }

  function fmtMakeup(list) {
    var out = [], i;
    for (i = 0; i < list.length; i++) out.push(list[i] + '（' + weekCN(list[i]) + '）');
    return out.join('、')
  }

  function lunarText(nx, s) {
    try {
      var l = nx.getLunarDate(s);
      return l.lunarYearCN + '年' + (l.isLeap ? '闰' : '') + l.lunarMonCN + l.lunarDayCN
        + '（' + l.yearCyl + ' ' + l.zodiac + '年）'
    } catch (e) {
      return '农历解析失败（库原文：' + H.errText(e) + '）'
    }
  }

  function footer(nx) {
    var c = coverage(nx);
    return ['',
      '口径：按国务院办公厅放假安排（含调休连休）判定；调休上班 = 原本是周末但被安排上班的日子。',
      '数据：chinese-days 1.5.9 · 本地计算不联网 · 只覆盖 ' + c.lo + '–' + c.hi + ' 年，越界不猜。']
  }

  function runDay(nx, raw) {
    var s = parseYmd(raw, '日期');
    ensureYear(nx, +s.slice(0, 4), '日期');
    var det = nx.getDayDetail(s);
    var hp = parseHol(det);
    var out = ['【某日判定】' + s + '（' + weekCN(s) + (s === todayStr() ? '，今天' : '') + '）', ''];
    var g, mk;

    if (det.work) {
      if (hp) {
        g = groupFor(nx, s, hp.cn);
        mk = g ? makeups(nx, g.start, g.end, hp.cn) : [];
        out.push('结论：上班 · 调休上班（' + weekCN(s) + '补班，这天不是正常的周末休息）');
        out.push('节日：' + cnShow(hp.cn) + (hp.en ? '（' + hp.en + '）' : '') + ' —— 为这个假期调休，本日上班');
        out.push('所属假期：' + (g ? g.start + ' ~ ' + g.end + '，连休 ' + g.days + ' 天' : '未能定位（库数据缺口），请直接查该假期的日期'));
        out.push('本假期补班日：' + (mk.length ? fmtMakeup(mk) : '无'))
      } else {
        out.push('结论：上班 · 普通工作日');
        out.push('节日：无（不在法定节假日安排内）')
      }
    } else if (hp) {
      g = groupOf(nx, s, hp.cn);
      mk = makeups(nx, g.start, g.end, hp.cn);
      out.push('结论：放假 · 法定节假日（' + cnShow(hp.cn) + '）');
      out.push('节日：' + cnShow(hp.cn) + (hp.en ? '（' + hp.en + '）' : '') + (hp.stat ? '，法定 ' + hp.stat + ' 天' : ''));
      out.push('假期区间：' + g.start + ' ~ ' + g.end + '，连休 ' + g.days + ' 天');
      if (nx.isInLieu(s)) {
        out.push('调休说明：这天是靠调休换来的假期（连休 ' + g.days + ' 天里法定只有 ' + (hp.stat || '若干') + ' 天）')
      }
      out.push('调休上班：' + (mk.length ? fmtMakeup(mk) : '无（本假期不涉及补班）'))
    } else {
      out.push('结论：休息 · 普通周末');
      out.push('节日：无（不在法定节假日安排内）')
    }
    out.push('农历：' + lunarText(nx, s));
    return out.concat(footer(nx))
  }

  function groupDates(nx, dates) {
    var out = [], i, d, hp, last;
    for (i = 0; i < dates.length; i++) {
      d = dates[i];
      hp = parseHol(nx.getDayDetail(d));
      if (!hp) continue;
      last = out.length ? out[out.length - 1] : null;
      if (last && last.cn === hp.cn && diffDays(last.end, d) === 1) {
        last.end = d;
        last.days++
      } else {
        out.push({ cn: hp.cn, en: hp.en, stat: hp.stat, start: d, end: d, days: 1 })
      }
    }
    return out
  }

  function runRange(nx, rawA, rawB) {
    var a = parseYmd(rawA, '起始日期');
    var b = parseYmd(rawB, '结束日期');
    var span = diffDays(a, b);
    if (span < 0) {
      throw new Error('起止日期颠倒了：起始 ' + a + ' 晚于结束 ' + b + ' —— 请把两个日期对调，或把「起」改成更早的一天')
    }
    var total = span + 1;
    if (total > MAX_DAYS) {
      throw new Error('区间 ' + total + ' 天，超过 ' + MAX_DAYS + ' 天上限 —— 请缩短起止日期（最长约一年）后再查')
    }

    var y1 = +a.slice(0, 4), y2 = +b.slice(0, 4), y, ys = [], uncovered = [], i;
    for (y = y1; y <= y2; y++) {
      if (yearHas(nx, y)) ys.push(y); else uncovered.push(y)
    }
    if (!ys.length) {
      var c0 = coverage(nx);
      throw new Error('区间 ' + a + ' ~ ' + b + ' 完全落在数据覆盖范围之外：库只收录 ' + c0.lo + '–' + c0.hi
        + ' 年 —— 请换覆盖范围内的日期');
    }

    // 取覆盖年份里最长的一段连续区间，避免数据有缺口时把两段拼在一起算
    var segA = ys[0], segB = ys[0], bestA = ys[0], bestB = ys[0];
    for (i = 1; i <= ys.length; i++) {
      if (i < ys.length && ys[i] === segB + 1) { segB = ys[i]; continue }
      if (segB - segA > bestB - bestA) { bestA = segA; bestB = segB }
      if (i < ys.length) { segA = ys[i]; segB = ys[i] }
    }
    var from = a, to = b;
    if (+from.slice(0, 4) < bestA) from = bestA + '-01-01';
    if (+to.slice(0, 4) > bestB) to = bestB + '-12-31';

    var warn = '';
    if (uncovered.length) {
      warn = '⚠ 库未覆盖 ' + uncovered.join('、') + ' 年：以下只统计覆盖范围内的 ' + from + ' ~ ' + to + '，未覆盖部分不计入。'
    } else if (from !== a || to !== b) {
      warn = '⚠ 数据在部分年份有缺口：以下只统计 ' + from + ' ~ ' + to + '。'
    }

    var effTotal = diffDays(from, to) + 1;
    var work = nx.getWorkdaysInRange(from, to);
    var hols = nx.getHolidaysInRange(from, to, false);
    var groups = groupDates(nx, hols);
    var restN = effTotal - work.length;
    var weekendN = restN - hols.length;
    var mk = [];
    for (i = 0; i < work.length; i++) { if (isWeekend(work[i])) mk.push(work[i]) }

    var out = ['【区间统计】' + a + ' → ' + b + '，共 ' + total + ' 天', ''];
    if (warn) out.push(warn, '');
    out.push('统计区间：' + from + ' ~ ' + to + '（' + effTotal + ' 天）');
    out.push('工作日：' + work.length + ' 天');
    out.push('休息日：' + restN + ' 天（法定节假日 ' + hols.length + ' 天 + 普通周末 ' + (weekendN < 0 ? 0 : weekendN) + ' 天）');
    out.push('');
    out.push('区间内法定节假日：' + groups.length + ' 个');
    if (groups.length) {
      var seen = {};
      for (i = 0; i < groups.length; i++) {
        var g = groups[i];
        var full = groupOf(nx, g.start, g.cn);
        var clipped = full.start < from || full.end > to;
        // 同一个节日被库拆成多段时（2025 国庆中间夹中秋），法定天数只报一次，免得 2 天一段也写「法定 3 天」
        var statTxt = g.stat && !seen[g.cn] ? '，法定 ' + g.stat + ' 天' : '';
        seen[g.cn] = 1;
        out.push('  ' + (i + 1) + '. ' + cnShow(g.cn) + '：' + full.start + (full.start === full.end ? '' : ' ~ ' + full.end)
          + '（' + full.days + ' 天' + statTxt
          + (clipped ? '，本次区间内 ' + g.days + ' 天' : '') + '）');
      }
    } else {
      out.push('  无（这段时间正好落在两个假期之间）');
    }
    out.push('');
    out.push('调休上班：' + mk.length + ' 天');
    if (mk.length) {
      for (i = 0; i < mk.length; i++) {
        var hp = parseHol(nx.getDayDetail(mk[i]));
        out.push('  ' + mk[i] + '（' + weekCN(mk[i]) + (hp ? '，' + cnShow(hp.cn) : '') + '）');
      }
    } else {
      out.push('  无（区间内没有需要补班的周末）');
    }
    return out.concat(footer(nx))
  }

  function findNext(nx, from, maxStr) {
    var cur = from, i, d, hp, g;
    for (i = 0; i < 800 && cur <= maxStr; i++) {
      d = nx.getDayDetail(cur);
      hp = parseHol(d);
      if (!d.work && hp) {
        g = groupOf(nx, cur, hp.cn);
        return { start: g.start, end: g.end, days: g.days, cn: hp.cn, en: hp.en, stat: hp.stat }
      }
      cur = shift(cur, 1)
    }
    return null
  }

  function runNext(nx, raw) {
    var s = parseYmd(raw, '起算日期');
    ensureYear(nx, +s.slice(0, 4), '起算日期');
    var cov = coverage(nx);
    var out = ['【下一个假期】从 ' + s + '（' + weekCN(s) + (s === todayStr() ? '，今天' : '') + '）起算', ''];
    var det = nx.getDayDetail(s);
    var hp = parseHol(det);
    var base = s, cur = null, idx;

    if (!det.work && hp) {
      cur = groupOf(nx, s, hp.cn);
      idx = diffDays(cur.start, s) + 1;
      out.push('当前：正处于「' + cnShow(hp.cn) + '」假期中（' + cur.start + ' ~ ' + cur.end + '，共 ' + cur.days + ' 天）');
      out.push('进度：第 ' + idx + ' 天 / 共 ' + cur.days + ' 天；含今天还剩 ' + (cur.days - idx + 1) + ' 天');
      out.push('');
      base = shift(cur.end, 1)
    }

    var found = findNext(nx, base, cov.hi + '-12-31');
    if (found) {
      out.push('下一个假期：' + cnShow(found.cn) + (found.en ? '（' + found.en + '）' : ''));
      out.push('开始：' + found.start + '（' + weekCN(found.start) + '）');
      var dist = diffDays(s, found.start);
      out.push('距离：' + (dist <= 0 ? '已经在假期中（0 天）' : dist + ' 天'));
      out.push('结束：' + found.end + '（' + weekCN(found.end) + '），连休 ' + found.days + ' 天'
        + (found.stat ? '（法定 ' + found.stat + ' 天）' : ''));
      out.push('农历：' + lunarText(nx, found.start) + '（假期首日）');
      var mk = makeups(nx, found.start, found.end, found.cn);
      out.push('调休上班：' + (mk.length ? fmtMakeup(mk) : '无（本假期不涉及补班）'))
    } else {
      out.push('结论：库覆盖范围内（截至 ' + cov.hi + '-12-31）已没有更晚的法定节假日');
      var all = nx.getHolidaysInRange(cov.hi + '-01-01', cov.hi + '-12-31', false);
      if (all.length) {
        var last = all[all.length - 1];
        var lh = parseHol(nx.getDayDetail(last));
        if (lh) {
          var lg = groupOf(nx, last, lh.cn);
          out.push('已收录的最后一个假期：' + cnShow(lh.cn) + ' ' + lg.start + ' ~ ' + lg.end + '（' + lg.days + ' 天）')
        }
      }
      out.push('说明：数据只覆盖 ' + cov.lo + '–' + cov.hi + ' 年，' + (cov.hi + 1)
        + ' 年及以后不猜；' + (cov.hi + 1) + ' 年放假安排通常在前一年 11 月前后公布，届时升级 vendor/nex-holidays.js 即可。')
    }
    return out.concat(footer(nx))
  }

  H.def('节假日与调休', '生活工具', '某日放假 / 上班判定、区间节假日统计、下一个假期', '休', {
    title: '节假日与调休查询（chinese-days 1.5.9 · 本地数据）',
    sample: '2026-10-01',
    // 门户默认只把 sample 填进第一个 .tool-in；这里显式切回「某日判定」再点查询，示例才是真能跑出结果的
    sampleFill: function (box) {
      if (!box) return;
      var mode = box.querySelector('.tool-mode');
      if (mode) {
        mode.value = 'day';
        if (typeof mode.onchange === 'function') mode.onchange()
      }
      var date = box.querySelector('.tool-date');
      if (date) date.value = '2026-10-01';
      var run = box.querySelector('.tool-run');
      if (run && typeof run.click === 'function') run.click();
      else if (run && typeof run.onclick === 'function') run.onclick()
    },
    mount: function (el) {
      var today = todayStr();
      el.innerHTML = '<div class="tool-bar">'
        + '<label class="tool-lbl">查询方式 <select class="tool-sel tool-mode" aria-label="查询方式">'
        + '<option value="day" selected>某日判定</option>'
        + '<option value="range">区间统计</option>'
        + '<option value="next">下一个假期</option>'
        + '</select></label>'
        + '<span class="tool-lbl">日期格式 YYYY-MM-DD，越界年份会明确提示</span>'
        + '</div>'
        + '<div class="tool-bar tool-f-day">'
        + '<label class="tool-lbl">日期 <input class="tool-in tool-date" type="text" autocomplete="off" spellcheck="false" value="' + today + '" placeholder="YYYY-MM-DD" aria-label="日期"></label>'
        + '</div>'
        + '<div class="tool-bar tool-f-range" style="display:none">'
        + '<label class="tool-lbl">起 <input class="tool-in tool-from" type="text" autocomplete="off" spellcheck="false" value="' + shift(today, -29) + '" placeholder="YYYY-MM-DD" aria-label="起始日期"></label>'
        + '<label class="tool-lbl">止 <input class="tool-in tool-to" type="text" autocomplete="off" spellcheck="false" value="' + today + '" placeholder="YYYY-MM-DD" aria-label="结束日期"></label>'
        + '</div>'
        + '<div class="tool-bar tool-f-next" style="display:none">'
        + '<label class="tool-lbl">从 <input class="tool-in tool-nextfrom" type="text" autocomplete="off" spellcheck="false" value="' + today + '" placeholder="YYYY-MM-DD" aria-label="起算日期"></label>'
        + '</div>'
        + '<div class="tool-bar"><button class="primary tool-run">查询</button><button class="tool-copy">复制结果</button></div>'
        + '<pre class="tool-out"></pre>';

      var mode = one(el, 'tool-mode');
      var dayBox = one(el, 'tool-f-day');
      var rangeBox = one(el, 'tool-f-range');
      var nextBox = one(el, 'tool-f-next');
      function apply() {
        dayBox.style.display = mode.value === 'day' ? '' : 'none';
        rangeBox.style.display = mode.value === 'range' ? '' : 'none';
        nextBox.style.display = mode.value === 'next' ? '' : 'none'
      }
      mode.onchange = apply;
      apply();

      H.bind(el, function () {
        var m = mode.value;
        H.set(el, '正在读取本地节假日数据…（首次会加载 chinese-days，之后走缓存）');
        return lib().then(function (nx) {
          var lines;
          if (m === 'range') lines = runRange(nx, one(el, 'tool-from').value, one(el, 'tool-to').value);
          else if (m === 'next') lines = runNext(nx, one(el, 'tool-nextfrom').value);
          else lines = runDay(nx, one(el, 'tool-date').value);
          H.set(el, lines.join('\n'))
        })
      });
      H.bindCopy(el)
    }
  })
})();
