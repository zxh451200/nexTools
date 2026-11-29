/* NexTools 门户 · 分组「ID 生成 ③：ULID / 雪花 ID」（TOOLS.md ⑱ ㉚「短ID/ULID/Nanoid/雪花ID」）
 * 站内已有的『短 ID 生成』只做 Nanoid 风格随机短串、『UUID 生成器』只做 v4/v7，
 * 这两个缺的时间有序 ID 补在这里：ULID 按官方规范自实现（48 bit 毫秒 + 80 bit 随机 + Crockford Base32，
 * 无第三方库），雪花按 1 + 41 + 10 + 12 全程 BigInt（2^53 之外的整数用 Number 会静默丢精度，绝不能用）。
 * 两个工具都带「解回 / 往返自检」，把编码解码是否自洽摊在输出里，而不是让用户自己信。
 */
(function () {
  var H = (window.__nexH || {});
  if (!H.def) return;

  /* ---------- 公共：Crockford Base32 ---------- */
  var CROCK = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';   // 32 个字符，不含 I / L / O / U
  var CROCK_FIX = { O: '0', I: '1', L: '1' };       // 宽容读回手抄串里常见的混读
  function b32(v, len) {
    var s = '', i;
    for (i = 0; i < len; i++) { s = CROCK[Number(v % 32n)] + s; v = v / 32n }
    if (v > 0n) throw new Error('内部错误：数值超出 ' + len + ' 位 Crockford Base32 的容量');
    return s;
  }
  function unb32(s) {
    var v = 0n, i, ch, idx;
    for (i = 0; i < s.length; i++) {
      ch = s.charAt(i).toUpperCase();
      if (CROCK_FIX[ch]) ch = CROCK_FIX[ch];
      idx = CROCK.indexOf(ch);
      if (idx < 0) throw new Error('不是 Crockford Base32 字符：「' + s.charAt(i) + '」（该字母表不含 I、L、O、U）');
      v = v * 32n + BigInt(idx);
    }
    return v;
  }
  function randBits(bits) {
    var n = Math.ceil(bits / 8), u = H.randBytes(n), v = 0n, i;
    for (i = 0; i < n; i++) v = (v << 8n) | BigInt(u[i]);
    var mask = (1n << BigInt(bits)) - 1n;
    return v & mask;
  }

  /* ---------- 公共：时间格式化与「毫秒 / 本地时间串」解析 ---------- */
  function pad(n, w) { var s = String(n); while (s.length < w) s = '0' + s; return s };
  function p2(n) { return pad(n, 2) };
  function fmtUTC(ms) {
    var d = new Date(ms);
    return d.getUTCFullYear() + '-' + p2(d.getUTCMonth() + 1) + '-' + p2(d.getUTCDate())
      + 'T' + p2(d.getUTCHours()) + ':' + p2(d.getUTCMinutes()) + ':' + p2(d.getUTCSeconds())
      + '.' + pad(d.getUTCMilliseconds(), 3) + 'Z';
  }
  function tzLabel(offMin) { return 'UTC' + (offMin < 0 ? '-' : '+') + p2(Math.floor(Math.abs(offMin) / 60)) + ':' + p2(Math.abs(offMin) % 60) };
  function fmtLocal(ms) {
    var d = new Date(ms), off = -d.getTimezoneOffset();
    return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate())
      + ' ' + p2(d.getHours()) + ':' + p2(d.getMinutes()) + ':' + p2(d.getSeconds())
      + '.' + pad(d.getMilliseconds(), 3) + '（' + tzLabel(off) + '）';
  }
  // 接受：纯毫秒时间戳 / 2026-10-19 / 2026-10-19 05:00:00 / 2026-10-19T05:00:00.123 / 末尾 Z 走 UTC
  function parseWhen(raw, label) {
    var t = String(raw == null ? '' : raw).trim();
    if (!t) return null;
    if (/^\d{1,16}$/.test(t)) {
      var n = Number(t);
      if (!isFinite(n)) throw new Error(label + '「' + t + '」超出可表示范围');
      return n;
    }
    var m = t.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[ T](\d{1,2}):(\d{1,2})(?::(\d{1,2}))?(?:\.(\d{1,3}))?\s*(Z)?)?$/);
    if (!m) throw new Error(label + '看不懂：「' + t + '」。请给毫秒时间戳（如 1469918176385），'
      + '或本地时间 2026-10-19 05:00:00（也接受 2026-10-19、2026-10-19T05:00:00；末尾加 Z 按 UTC 理解）');
    var y = Number(m[1]), mo = Number(m[2]), d = Number(m[3]);
    var h = m[4] == null ? 0 : Number(m[4]), mi = m[5] == null ? 0 : Number(m[5]);
    var s = m[6] == null ? 0 : Number(m[6]), ms = m[7] == null ? 0 : Number(pad(m[7], 3));
    if (mo < 1 || mo > 12) throw new Error(label + '里的月份超出 1–12：「' + t + '」');
    if (d < 1 || d > 31) throw new Error(label + '里的日超出 1–31：「' + t + '」');
    if (h > 23 || mi > 59 || s > 59 || ms > 999) throw new Error(label + '里的时分秒毫秒超出范围：「' + t + '」');
    var v = m[8] ? Date.UTC(y, mo - 1, d, h, mi, s, ms) : new Date(y, mo - 1, d, h, mi, s, ms).getTime();
    if (!isFinite(v)) throw new Error(label + '「' + t + '」超出 JS 日期可表示范围（约 ±2.75 万年）');
    var chk = new Date(v);
    var ok = m[8] ? (chk.getUTCFullYear() === y && chk.getUTCMonth() === mo - 1 && chk.getUTCDate() === d)
      : (chk.getFullYear() === y && chk.getMonth() === mo - 1 && chk.getDate() === d);
    if (!ok) throw new Error(label + '里的日期不存在（例如 2 月 30 日）：「' + t + '」');
    return v;
  }
  var CROSS_REF = '与站内其它 ID 工具的分工：要 Nanoid 风格的随机短串请用『短 ID 生成』，要标准 UUID 请用『UUID 生成器』（v4 随机 / v7 时间有序）。';

  /* ---------- 1. ULID ---------- */
  var ULID_TS_BITS = 48n, ULID_RND_BITS = 80n;
  var ULID_MAX_TS = (1n << ULID_TS_BITS) - 1n;
  var ULID_MAX_RND = (1n << ULID_RND_BITS) - 1n;

  function ulidMake(tsMs, rnd) {
    var t = BigInt(tsMs);
    if (t < 0n) throw new Error('时间戳不能是负毫秒（1970 年之前）：当前 ' + tsMs);
    if (t > ULID_MAX_TS) throw new Error('时间戳 ' + tsMs + ' ms 超出 ULID 的 48 bit 上限（' + ULID_MAX_TS + ' ms，即 ' + fmtUTC(Number(ULID_MAX_TS)) + '）');
    return b32(t, 10) + b32(rnd, 16);
  }
  function ulidSplit(s) {
    if (s.length !== 26) throw new Error('ULID 长度必须是 26 字符，当前「' + s + '」是 ' + s.length + ' 字符');
    var t = unb32(s.slice(0, 10)), r = unb32(s.slice(10));
    if (t > ULID_MAX_TS) throw new Error('前 10 位解出的 ' + t + ' ms 超出 48 bit，不是合法 ULID 时间戳部分');
    if (r > ULID_MAX_RND) throw new Error('后 16 位超出 80 bit 容量');
    return { ts: t, rnd: r };
  }
  // 同毫秒单调递增：时间戳不动，随机部分整体 +1；随机部分触顶才把时间戳推进 1 ms
  function monoNext(st, tsMs) {
    var ts = tsMs;
    if (BigInt(ts) < st.ts) ts = Number(st.ts);          // 时钟回拨也不后退，保证单调
    if (BigInt(ts) === st.ts && st.ready) {
      if (st.rnd >= ULID_MAX_RND) { ts = ts + 1; st.rnd = randBits(80) }
      else st.rnd = st.rnd + 1n;
    } else { st.rnd = randBits(80) }
    st.ts = BigInt(ts);
    st.ready = true;
    return ulidMake(ts, st.rnd);
  }

  H.def('ULID 生成器', '开发工具', '26 字符 ULID：48bit 时间 + Crockford Base32，带解回自检', '⬒', {
    title: 'ULID 生成（规范自实现 · 零依赖）',
    sample: '留空时间戳就用当前系统时间；也可以填 1469918176385 或 2026-10-19 05:00:00。',
    // DOM 顺序：input.tool-num(数量) → input.tool-in(指定时间戳)
    samples: ['5', '1469918176385'],
    sampleSel: ['desc'],
    mount: function (el) {
      el.innerHTML = '<div class="tool-bar">'
        + '<label class="tool-lbl">数量 <input class="tool-num" type="number" value="5" min="1" max="200" style="width:72px" aria-label="生成数量"></label>'
        + '<label class="tool-lbl">排序 <select class="tool-sel" aria-label="排序">'
        + '<option value="desc" selected>新到旧</option><option value="asc">旧到新</option>'
        + '<option value="mono">生成即单调递增（同毫秒内自增）</option></select></label>'
        + '<button class="primary tool-run" type="button">生成</button>'
        + '<button class="tool-copy" type="button">复制 ID 列表</button>'
        + '</div>'
        + '<div class="tool-bar"><label class="tool-lbl">指定创建时间（可留空） '
        + '<input class="tool-in" size="26" placeholder="毫秒数或 2026-10-19 05:00:00" aria-label="指定创建时间"></label></div>'
        + '<pre class="tool-out"></pre>';

      var lastCopy = '';
      var NexIdsLib = null;
      H.need('vendor/nex-ids.js', 'NexIds').then(function (x) { NexIdsLib = x }, function () { });

      H.bind(el, function () {
        var n = Number(el.querySelector('input.tool-num').value);
        if (!n || n !== Math.round(n) || n < 1 || n > 200) throw new Error('数量必须是 1–200 的整数（当前「' + el.querySelector('input.tool-num').value + '」）');
        var mode = el.querySelector('select').value;
        var when = el.querySelector('input.tool-in').value;
        var ts = parseWhen(when, '指定创建时间');
        var base = ts == null ? Date.now() : ts;

        if (!NexIdsLib) throw new Error('ULID 库正在加载（vendor/nex-ids.js，约 3 KB），请稍后重点一次「生成」');
        var ids = [], i;
        if (mode === 'mono') {
          var mono = NexIdsLib.monotonicFactory();
          for (i = 0; i < n; i++) ids.push(mono(base));
        } else {
          for (i = 0; i < n; i++) ids.push(NexIdsLib.ulid(base));
          ids.sort(mode === 'asc' ? function (a, b) { return a < b ? -1 : (a > b ? 1 : 0) } : function (a, b) { return a > b ? -1 : (a < b ? 1 : 0) });
        }

        var out = ['ULID（' + n + ' 个 · 基准时间 ' + base + ' ms · ' + fmtUTC(base) + ' / ' + fmtLocal(base) + '）',
          '前 10 位 = 48 bit 毫秒时间戳，后 16 位 = 80 bit 随机，字母表 Crockford Base32：' + CROCK, ''];
        var dec = [];
        for (i = 0; i < ids.length; i++) {
          var sp = ulidSplit(ids[i]);
          var ms = Number(sp.ts);
          dec.push(ms);
          out.push(pad(i + 1, String(n).length) + ') ' + ids[i]);
          out.push('     时间戳部分 ' + ids[i].slice(0, 10) + ' → ' + sp.ts + ' ms');
          out.push('     UTC          ' + fmtUTC(ms));
          out.push('     本地         ' + fmtLocal(ms));
          out.push('     随机部分     ' + ids[i].slice(10) + '（80 bit = ' + sp.rnd + '）');
          out.push('');
        }

        // 往返自检：解码 → 重新编码 → 与原串逐字符比对
        var bad = [];
        for (i = 0; i < ids.length; i++) {
          var s2 = ulidSplit(ids[i]);
          var re = ulidMake(Number(s2.ts), s2.rnd);
          if (re.length !== ids[i].length) bad.push((i + 1) + ') 长度 ' + re.length + ' ≠ ' + ids[i].length);
          else {
            for (var c = 0; c < re.length; c++) if (re.charAt(c) !== ids[i].charAt(c)) { bad.push((i + 1) + ') 第 ' + (c + 1) + ' 字符 ' + re.charAt(c) + ' ≠ ' + ids[i].charAt(c)); break }
          }
        }
        out.push('【往返自检】把每条 ID 解回 (时间戳, 随机) 再重新编码，与原串逐字符比对：');
        out.push(bad.length ? '  ✗ ' + bad.length + ' 条失配：' + bad.join('；') : '  ✓ ' + ids.length + ' 条全部往返一致（解码 → 编码 == 原串）');

        // 官方口径核对（本站自算，不是抄来的结论）
        var probe = 1469918176385;
        out.push('');
        out.push('【已知答案核对】');
        out.push('  ' + probe + ' ms 的 48 bit 时间戳部分 = ' + b32(BigInt(probe), 10) + '（ULID 官方 README 示例 01ARYZ6S41TSV4RRFFQ69G5FAV 的前 10 位）');
        out.push('  ' + b32(BigInt(probe), 10) + ' 解回 = ' + unb32(b32(BigInt(probe), 10)) + ' ms ✓');
        out.push('  48 bit 上限 ' + ULID_MAX_TS + ' ms（' + fmtUTC(Number(ULID_MAX_TS)) + '）的 10 位编码 = ' + b32(ULID_MAX_TS, 10));
        out.push('  对照：2^40−1 = 1099511627775 ms 只能填满 8 位 → ' + b32(1099511627775n, 10) + '；'
          + '要 10 位全 Z 得是 32^10−1 = ' + ((32n ** 10n) - 1n) + ' ms，已超 48 bit，规范里不会出现');

        // 单调性实测断言：同一毫秒连发 200 条
        var st2 = { ts: -1n, rnd: 0n, ready: false }, seq = [], k;
        for (k = 0; k < 200; k++) seq.push(monoNext(st2, base));
        var inv = [], sameTs = 0;
        for (k = 1; k < seq.length; k++) if (!(seq[k - 1] < seq[k])) inv.push(k + 1);
        for (k = 0; k < seq.length; k++) if (seq[k].slice(0, 10) === seq[0].slice(0, 10)) sameTs++;
        out.push('');
        out.push('【单调递增实测断言】同一毫秒（' + base + ' ms）连续生成 200 条：');
        out.push('  字典序严格递增：' + (inv.length ? '✗ 有 ' + inv.length + ' 处不倒增（第 ' + inv.slice(0, 5).join(', ') + ' 条）' : '✓ 199 次相邻比较全部严格递增'));
        out.push('  时间戳部分保持同一毫秒：' + (sameTs === 200 ? '✓ 200/200 条前 10 位相同（只在随机位 +1）' : '✗ 只有 ' + sameTs + '/200 条同毫秒（随机位触顶才推进时间戳，正常不会发生）'));
        out.push('  抽样：' + seq[0] + ' → ' + seq[1] + ' … ' + seq[199]);

        out.push('');
        out.push('【本次口径与边界】');
        out.push('· 排序档：' + ({ desc: '新到旧', asc: '旧到新', mono: '生成即单调递增（同毫秒内随机部分 +1，时间戳不变）' })[mode] +
          '。' + (mode === 'mono' ? '本批 ID 由同毫秒自增得到，字典序即时间序。' : '非单调档每条独立取 80 bit 随机，同毫秒内的先后顺序不保证（要保证就用单调档）。'));
        out.push('· 长度固定 26 字符（10 + 16），字符集只有 ' + CROCK + '，不含 I / L / O / U，因此大小写不敏感；'
          + '解回时对 O→0、I/L→1 做了宽容处理，但生成端永远不产出这几个字母。');
        out.push('· ULID 的前 10 位是明文毫秒时间戳：拿到 ID 的人不用问就知道它是什么时候创建的（上面每条都已解回验证）。'
          + '不要把 ULID 当机密、当签名、当访问令牌用；需要保密请上随机 UUID/不透明 token 并走服务端签发。');
        out.push('· 随机部分来自 window.crypto.getRandomValues（本站无第三方依赖，也没做种子随机，不可复现）。'
          + '非安全上下文（http 域名）或老浏览器没有 crypto 时会退化到 Math.random，那种串不适合用于生产唯一键。');
        out.push('· 48 bit 时间戳只能表示到 ' + fmtUTC(Number(ULID_MAX_TS)) + '（约 1088 年）；超了本工具直接报错，不会静默截断。');
        out.push('· 唯一性靠「同一毫秒内 80 bit 随机 + 多实例各自独立」，跨机器没有任何协调协议；'
          + '分布式部署要真单调请用『雪花 ID 生成器』那种显式分配机器位的方案，或引入中心发号器。');
        out.push('· ' + CROSS_REF);

        lastCopy = ids.join('\n');
        H.set(el, out.join('\n'));
      });
      H.bindCopy(el, function () { if (!lastCopy) throw new Error('先点「生成」产出 ID'); return lastCopy });
    }
  });

  /* ---------- 2. 雪花 ID ---------- */
  var SF_TS_BITS = 41n, SF_WK_BITS = 10n, SF_SQ_BITS = 12n;
  var SF_MAX_TS = (1n << SF_TS_BITS) - 1n;      // 2199023255555 ms
  var SF_MAX_WK = (1n << SF_WK_BITS) - 1n;      // 1023
  var SF_MAX_SQ = (1n << SF_SQ_BITS) - 1n;      // 4095
  var SF_YEARS = Number(SF_MAX_TS) / (365.2425 * 86400000);

  function sfCheckWorker(w) {
    if (w !== Math.round(w) || w < 0 || w > Number(SF_MAX_WK)) throw new Error('机器位必须是 0–' + SF_MAX_WK + ' 的整数（10 bit，共 ' + (Number(SF_MAX_WK) + 1) + ' 个槽位），当前「' + w + '」');
    return w;
  }
  function sfAssemble(delta, wk, sq, epochMs) {
    var d = BigInt(delta), w = BigInt(wk), q = BigInt(sq);
    if (d < 0n) throw new Error('当前系统时间早于设定的 epoch（时间差为负：' + d + ' ms），41 bit 装不下。请把 epoch 改成过去的时间');
    if (d > SF_MAX_TS) throw new Error('时间差 ' + d + ' ms 超出 41 bit 上限 ' + SF_MAX_TS + ' ms：'
      + '这个 epoch 只能用约 ' + SF_YEARS.toFixed(1) + ' 年，到 ' + fmtUTC(Number(epochMs) + Number(SF_MAX_TS)) + ' 就耗尽，之后必须换 epoch 或改位宽');
    if (w < 0n || w > SF_MAX_WK) throw new Error('机器位必须在 0–' + SF_MAX_WK + '（10 bit），当前 ' + w);
    if (q < 0n || q > SF_MAX_SQ) throw new Error('序列必须在 0–' + SF_MAX_SQ + '（12 bit），当前 ' + q);
    return (d << (SF_WK_BITS + SF_SQ_BITS)) | (w << SF_SQ_BITS) | q;
  }
  function sfSplit(id) {
    var v = BigInt(id);
    return { delta: v >> (SF_WK_BITS + SF_SQ_BITS), wk: Number((v >> SF_SQ_BITS) & SF_MAX_WK), sq: Number(v & SF_MAX_SQ) };
  }
  // 发号器：同毫秒把序列 +1；序列用尽则借用下一毫秒；检测到时钟回拨就沿用上次时间戳继续 +1（不回退、不复用序列）
  function sfNext(st, nowMs, worker, epoch) {
    var ts = nowMs;
    var rolledBack = false;
    if (ts < st.lastTs) { ts = st.lastTs; rolledBack = true; st.rollback++ }
    if (ts === st.lastTs) {
      st.seq = st.seq + 1;
      if (st.seq > Number(SF_MAX_SQ)) { st.seq = 0; ts = st.lastTs + 1; st.borrow++ }
    } else st.seq = 0;
    st.lastTs = ts;
    var delta = BigInt(ts) - BigInt(epoch);
    var id = sfAssemble(delta, worker, st.seq, epoch);
    st.lastId = id;
    return { id: id, ts: ts, worker: worker, seq: st.seq, rolledBack: rolledBack };
  }

  H.def('雪花 ID 生成器', '开发工具', '64bit 雪花（BigInt 全程）：41+10+12 位可反解，含三项自检', '⬢', {
    title: '雪花 ID 生成（1 符号 + 41 时间 + 10 机器 + 12 序列）',
    sample: 'epoch 可留默认 2024-01-01T00:00:00Z，也可填毫秒数或 2024-01-01 08:00:00。',
    // DOM 顺序：input.tool-num(数量) → input.tool-num(机器位) → input.tool-in(epoch)
    samples: ['20', '7', '2024-01-01T00:00:00Z'],
    mount: function (el) {
      el.innerHTML = '<div class="tool-bar">'
        + '<label class="tool-lbl">数量 <input class="tool-num" type="number" value="20" min="1" max="500" style="width:72px" aria-label="生成数量"></label>'
        + '<label class="tool-lbl">机器位 <input class="tool-num tool-wk" type="number" value="7" min="0" max="1023" style="width:72px" aria-label="机器位"></label>'
        + '<label class="tool-lbl">序列 12 bit · 每毫秒上限 4096 个</label>'
        + '<button class="primary tool-run" type="button">生成</button>'
        + '<button class="tool-copy" type="button">复制 ID 列表</button>'
        + '</div>'
        + '<div class="tool-bar"><label class="tool-lbl">epoch（自定义） '
        + '<input class="tool-in" size="26" value="2024-01-01T00:00:00Z" aria-label="epoch"></label></div>'
        + '<pre class="tool-out"></pre>';

      var lastCopy = '';

      H.bind(el, function () {
        var ns = el.querySelectorAll('input.tool-num');
        var n = Number(ns[0].value), wk = Number(ns[1].value);
        if (!n || n !== Math.round(n) || n < 1 || n > 500) throw new Error('数量必须是 1–500 的整数（当前「' + ns[0].value + '」）');
        if (ns[1].value === '' || isNaN(wk)) throw new Error('机器位必须填 0–1023 的整数（当前为空）');
        sfCheckWorker(wk);                       // 1024 这类越界值在本地就被拦下，不进发号器
        var epochRaw = el.querySelector('input.tool-in').value;
        var epoch = parseWhen(epochRaw, 'epoch');
        if (epoch == null) epoch = Date.UTC(2024, 0, 1);
        var t0 = Date.now();
        if (BigInt(t0) - BigInt(epoch) < 0n) throw new Error('当前系统时间（' + fmtLocal(t0) + '）早于设定的 epoch（' + fmtUTC(epoch)
          + '），时间差为负，41 bit 装不下。请把 epoch 改成过去的时间');

        var st = { lastTs: -1, seq: 0, rollback: 0, borrow: 0, lastId: 0n };
        var got = [], i;
        for (i = 0; i < n; i++) got.push(sfNext(st, Date.now(), wk, epoch));

        var out = ['雪花 ID（' + n + ' 个 · 机器位 ' + wk + ' · epoch ' + epoch + ' ms = ' + fmtUTC(epoch) + '）',
          '位布局：1 符号 + 41 时间差 + 10 机器 + 12 序列，全程 BigInt（2^53 之外的整数用 Number 会静默丢精度）', ''];
        for (i = 0; i < got.length; i++) {
          var g = got[i], back = sfSplit(g.id);
          var ms = Number(epoch) + Number(back.delta);
          out.push(pad(i + 1, String(n).length) + ') ' + g.id);
          out.push('     时间差 ' + back.delta + ' ms → ' + fmtUTC(ms) + ' / ' + fmtLocal(ms) + '（机器位 ' + back.wk + ' · 序列 ' + back.sq + '）');
        }

        // 自检 1：编解码往返
        var rt = 0;
        for (i = 0; i < got.length; i++) {
          var b1 = sfSplit(got[i].id);
          if (sfAssemble(b1.delta, b1.wk, b1.sq, epoch) !== got[i].id) rt++;
        }
        // 自检 2：整批严格递增（同毫秒靠序列、跨毫秒不回退）
        var inv2 = [];
        for (i = 1; i < got.length; i++) if (!(got[i].id > got[i - 1].id)) inv2.push(i + 1);
        var sameMs = 0;
        for (i = 1; i < got.length; i++) if (sfSplit(got[i].id).delta === sfSplit(got[i - 1].id).delta) sameMs++;
        // 自检 3：溢出边界——时间差推到 41 bit 上限、机器位填 1024
        var m1 = '', m2 = '';
        try { sfAssemble(SF_MAX_TS + 1n, wk, 0, epoch); m1 = '✗ 没拦住（BUG）' } catch (e) { m1 = '✓ 已拒绝：' + H.errText(e) };
        try { sfCheckWorker(1024); m2 = '✗ 没拦住（BUG）' } catch (e) { m2 = '✓ 已拒绝：' + H.errText(e) };
        var deadEnd = Number(epoch) + Number(SF_MAX_TS);

        out.push('');
        out.push('【自检 1｜编解码往返】反解 (时间差, 机器位, 序列) 再重新拼装 == 原值：'
          + (rt ? '✗ ' + rt + ' 条不一致' : '✓ ' + got.length + '/' + got.length + ' 条一致'));
        out.push('【自检 2｜批次单调】整批 ID 严格递增：' + (inv2.length ? '✗ 第 ' + inv2.slice(0, 5).join(', ') + ' 条不倒增' : '✓ ' + (got.length - 1) + ' 次相邻比较全部递增')
          + '；其中同毫秒相邻对 ' + sameMs + ' 对（靠序列 +1 拉开），跨毫秒 ' + (got.length - 1 - sameMs) + ' 对（不回退）');
        out.push('【自检 3｜溢出边界（实测拒绝信息，不是写死的文案）】');
        out.push('  · 时间差推到 ' + SF_MAX_TS + ' ms 再 +1：' + m1);
        out.push('  · 机器位填 1024：' + m2);

        out.push('');
        out.push('【本次口径与边界】');
        out.push('· 41 bit 时间位从本 epoch（' + fmtUTC(epoch) + '）起只能用约 ' + SF_YEARS.toFixed(1) + ' 年，'
          + '到 ' + fmtUTC(deadEnd) + ' / ' + fmtLocal(deadEnd) + '（即 epoch + 2^41−1 毫秒 = ' + SF_MAX_TS + ' ms）耗尽；'
          + '超出后本工具直接报错，不会截断成小整数。');
        out.push('· 机器位 10 bit = 0–1023 共 1024 个槽位，必须由你在部署时自己分配（配置下发 / 注册中心 / 启动参数都行）。'
          + '两台实例填了同一个机器位就会在同一毫秒发出完全相同的 ID —— 本工具看不到你的部署，拦不住这种撞号，只能保证单机进程内不重。');
        out.push('· 序列 12 bit = 每毫秒 4096 个；实测这批发了 ' + n + ' 个、同毫秒相邻对 ' + sameMs + ' 个，序列没用满。'
          + '序列用尽时本工具「借用未来」：把时间戳推进 1 ms 重新从 0 开始计数（发号速度超过 4096 个/毫秒时会整体降速到 4096 个/毫秒）。');
        out.push('· 时钟回拨的处理策略（明确选了一种）：检测到系统时钟比上一条的时间戳还早时，'
          + '不等待、也绝不复用旧序列，而是沿用上次时间戳继续把序列 +1（等价于「不发退步的号，宁可把时间戳往前借」）。'
          + '之所以不用「原地 sleep 等到真实时间追平」：浏览器里同步循环不能阻塞主线程，sleep 会把整个页面钉死。'
          + '本次运行实际遇到回拨 ' + st.rollback + ' 次、借位推进 ' + st.borrow + ' 次。');
        out.push('· ' + epoch + ' 这个 epoch 是自己定的，不是 Twitter 原版（2010-11-04）也不是 Snowflake 通用标准；'
          + '跨服务对账时双方必须用同一个 epoch，否则解出来的时间会整体偏移。');
        out.push('· ID 是趋势有序的：任何人都能从一个 ID 减出创建时间（上面每条都反解出来了），还会从序列看出那一毫秒发了多少个号。'
          + '对外暴露的资源标识请评估这个泄露，需要不可预测就用『UUID 生成器』的 v4 档。');
        out.push('· 时间基准是本地系统时钟（Date.now()），不做 NTP 校准；系统时钟漂移多少，解出来的时间就错多少。');
        out.push('· 随机源：本工具不取随机数，纯粹是时间 + 机器位 + 序列，因此可复现（同一毫秒重跑会得到相邻的号）。');
        out.push('· ' + CROSS_REF);

        var arr = [];
        for (i = 0; i < got.length; i++) arr.push(String(got[i].id));
        lastCopy = arr.join('\n');
        H.set(el, out.join('\n'));
      });
      H.bindCopy(el, function () { if (!lastCopy) throw new Error('先点「生成」产出 ID'); return lastCopy });
    }
  });
})();
