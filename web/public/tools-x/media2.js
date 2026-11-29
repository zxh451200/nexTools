/* NexTools 门户 · 分组「音频与视频」（TOOLS.md ㉒、⑤ 剩余项）
 * 只用浏览器原生能力：Web Audio 解码 + 自写 PCM 编码、canvas 抓帧、MediaRecorder、getUserMedia；
 * 不引第三方库、不发请求，音频数据全程留在本地内存。 */
(function () {
  var H = window.__nexH;
  if (!H) return;

  var KB = 1024;
  function fmtSize(n) {
    if (!(n >= 0)) return '未知';
    if (n < KB) return n + ' B';
    if (n < KB * KB) return (n / KB).toFixed(1) + ' KB';
    return (n / KB / KB).toFixed(2) + ' MB';
  }
  function fmtSec(s) {
    if (!(s >= 0)) return '0:00.00';
    var m = Math.floor(s / 60), r = s - m * 60;
    return m + ':' + (r < 10 ? '0' : '') + r.toFixed(2);
  }
  function detached(el) { return !document.body || !document.body.contains(el) }
  function nums(el) { return Array.prototype.slice.call(el.querySelectorAll('.tool-num')) }
  function sels(el) { return Array.prototype.slice.call(el.querySelectorAll('.tool-sel')) }
  function num(el, i, name) {
    var box = nums(el), f = box[i];
    if (!f) throw new Error('界面缺少「' + (name || '数值') + '」输入框');
    var v = Number(f.value);
    if (!isFinite(v)) throw new Error((name || '数值') + '请填写数字（当前为「' + f.value + '」）');
    return v;
  }
  function sel(el, i, name) {
    var box = sels(el), f = box[i];
    if (!f) throw new Error('界面缺少「' + (name || '选项') + '」下拉框');
    return f.value;
  }
  function pick(el, what) {
    var box = el.querySelector('.tool-file'), f = box && box.files[0];
    if (!f) throw new Error('请先选择' + (what || '文件'));
    return f;
  }
  function picks(el, what) {
    var box = el.querySelector('.tool-files'), a = box ? Array.prototype.slice.call(box.files || []) : [];
    if (!a.length) throw new Error('请先选择' + (what || '文件'));
    return a;
  }
  function base(name) {
    var s = String(name || '').replace(/\.[^.]*$/, '').replace(/[^\w一-鿿-]+/g, '_').replace(/^_+|_+$/g, '');
    return s.slice(0, 40) || 'nextools';
  }
  function ctx2d(cv) {
    var c = cv.getContext && cv.getContext('2d');
    if (!c) throw new Error('当前环境不支持 Canvas 2D，无法出图');
    return c;
  }
  function blobFrom(cv, type, q) {
    if (!cv.toBlob) throw new Error('当前浏览器不支持 canvas.toBlob，无法导出图片');
    return new Promise(function (res, rej) {
      cv.toBlob(function (b) { b ? res(b) : rej(new Error('画布导出失败（尺寸过大或内存不足）')) }, type, q);
    });
  }

  function ACtor() {
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) throw new Error('当前浏览器不支持 Web Audio（AudioContext），无法解码音频，请换 Chrome / Edge / Firefox / Safari');
    return AC;
  }
  function closeAc(ac) {
    try { var p = ac && ac.close && ac.close(); if (p && p.then) return p.then(function () { }, function () { }) } catch (e) { }
    return Promise.resolve();
  }
  // 解码后立刻把声道拷成普通 Float32Array 并关掉 AudioContext：后续纯数组运算，不长期占着音频设备
  function decodeFile(file) {
    if (!file) return Promise.reject(new Error('文件对象丢失，请重新选择'));
    return file.arrayBuffer().then(function (ab) {
      if (!ab || !ab.byteLength) throw new Error('「' + (file.name || '未命名') + '」是 0 字节空文件，无法解码');
      var ac = new (ACtor())();
      return ac.decodeAudioData(ab).then(function (b) {
        var ch = [];
        for (var c = 0; c < b.numberOfChannels; c++) ch.push(b.getChannelData(c).slice());
        var meta = { ch: ch, rate: b.sampleRate, len: b.length, dur: b.duration, name: file.name, size: file.size };
        return closeAc(ac).then(function () { return meta });
      }, function () {
        return closeAc(ac).then(function () {
          throw new Error('浏览器无法解码「' + (file.name || '未命名') + '」：容器或编码不受支持（如部分 MKV/HE-AAC/DTS），或文件已损坏');
        });
      });
    });
  }
  // 线性插值重采样：to 为「写进文件的目标采样率」
  function resample(src, from, to) {
    if (!(from > 0) || !(to > 0)) throw new Error('采样率必须大于 0（当前 ' + from + ' → ' + to + '）');
    if (!(src && src.length)) return new Float32Array(0);
    if (from === to) return src;
    var outLen = Math.max(0, Math.floor(src.length * to / from));
    if (!outLen) return new Float32Array(0);
    var out = new Float32Array(outLen), step = from / to;
    for (var i = 0; i < outLen; i++) {
      var p = i * step, i0 = Math.floor(p), i1 = Math.min(src.length - 1, i0 + 1), fr = p - i0;
      out[i] = src[i0] + (src[i1] - src[i0]) * fr;
    }
    return out;
  }
  // 半音比例：12 平均律下 n 个半音 = 2^(n/12)，与「磁带变调」同理（升调同时变短）
  function semiRatio(n) {
    if (!isFinite(n)) throw new Error('半音数请填写 -24 ~ 24 之间的数字');
    if (n < -24 || n > 24) throw new Error('半音数超出 -24 ~ 24 范围（再远基本听不出是原来的人了）');
    return Math.pow(2, n / 12);
  }
  function shape(meta, toRate, toCh) {
    if (!(meta.rate > 0)) throw new Error('解码出的采样率异常（' + meta.rate + ' Hz），请换文件');
    if (!meta.ch || !meta.ch.length) throw new Error('解码结果为 0 声道，文件可能已损坏');
    var rate = toRate || meta.rate, n = toCh && toCh > 0 ? toCh : meta.ch.length;
    if (!(rate > 0)) throw new Error('目标采样率必须大于 0');
    var out = [];
    for (var c = 0; c < n; c++) {
      var src;
      if (meta.ch.length === n) src = meta.ch[c];
      else if (meta.ch.length === 1) src = meta.ch[0];
      else {
        var per = Math.ceil(meta.ch.length / n), mix = new Float32Array(meta.ch[0].length);
        for (var g = 0; g < per; g++) {
          var idx = c * per + g;
          if (idx >= meta.ch.length) continue;
          var s = meta.ch[idx];
          for (var i = 0; i < mix.length; i++) mix[i] += s[i] / per;
        }
        src = mix;
      }
      out.push(resample(src, meta.rate, rate));
    }
    return { ch: out, rate: rate, len: out[0].length, dur: out[0].length / rate };
  }
  function wavBlob(chans, rate) {
    if (!(rate > 0)) throw new Error('采样率必须大于 0，无法写 WAV 头');
    var nc = chans.length, len = chans[0] ? chans[0].length : 0;
    if (!nc || !len) throw new Error('没有任何采样点，导出会是个空文件；请检查参数');
    var bytes = 44 + len * nc * 2, view = new DataView(new ArrayBuffer(bytes));
    var wr = function (o, s) { for (var i = 0; i < s.length; i++) view.setUint8(o + i, s.charCodeAt(i)) };
    wr(0, 'RIFF'); view.setUint32(4, 36 + len * nc * 2, true); wr(8, 'WAVE'); wr(12, 'fmt ');
    view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, nc, true);
    view.setUint32(24, rate, true); view.setUint32(28, rate * nc * 2, true);
    view.setUint16(32, nc * 2, true); view.setUint16(34, 16, true); wr(36, 'data'); view.setUint32(40, len * nc * 2, true);
    var o = 44;
    for (var i = 0; i < len; i++) for (var c = 0; c < nc; c++) {
      var s = Math.max(-1, Math.min(1, chans[c][i] || 0));
      view.setInt16(o, s < 0 ? s * 0x8000 : s * 0x7fff, true); o += 2;
    }
    return new Blob([view], { type: 'audio/wav' });
  }
  // 起止秒 → 采样点区间，越界钳制、空区间报错，纯计算便于验证
  function clipRange(start, end, dur, rate) {
    if (!(rate > 0)) throw new Error('采样率必须大于 0');
    if (!(dur > 0)) throw new Error('音频时长为 0 秒，切不出内容');
    if (!(start >= 0)) throw new Error('起始秒数不能是负数或空');
    var s = Math.min(start, dur), e = Math.min(Math.max(end, 0), dur);
    if (e <= s) throw new Error('结束（' + fmtSec(end) + 's）必须晚于起始（' + fmtSec(s) + 's）；本段总长只有 ' + fmtSec(dur) + 's');
    var i0 = Math.floor(s * rate), i1 = Math.min(Math.ceil(e * rate), Math.round(dur * rate));
    if (i1 <= i0) throw new Error('区间太短，不足 1 个采样点（' + fmtSec(e - s) + 's @ ' + rate + 'Hz）');
    return { i0: i0, i1: i1, from: i0 / rate, to: i1 / rate };
  }
  function sliceCh(meta, r) {
    var out = [];
    for (var c = 0; c < meta.ch.length; c++) out.push(meta.ch[c].slice(r.i0, r.i1));
    return { ch: out, rate: meta.rate, len: r.i1 - r.i0, dur: (r.i1 - r.i0) / meta.rate };
  }
  // 只在实时流活着时轮询「是否已离开工具页」，离开即释放轨道；返回的关闭函数也会把 pagehide 监听一起摘掉
  function leaveGuard(el, stop) {
    var ctl = window.AbortController ? new AbortController() : null;
    function close() {
      clearInterval(t);
      if (ctl) { try { ctl.abort() } catch (e) { } }
    }
    var t = setInterval(function () { if (detached(el)) { close(); try { stop() } catch (e) { } } }, 500);
    window.addEventListener('pagehide', function () { close(); try { stop() } catch (e) { } }, ctl ? { signal: ctl.signal } : { once: true });
    return close;
  }
  function mdGuard() {
    if (!window.MediaRecorder) throw new Error('当前浏览器没有 MediaRecorder，无法录制（请用 Chrome / Edge / Firefox 新版）');
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      throw new Error('当前浏览器不提供 getUserMedia；若用 http 访问非本机地址，请改为 https 或 localhost（浏览器只在安全上下文开放麦克风/摄像头）');
    }
  }
  function gumErr(e) {
    var n = (e && e.name) || '';
    if (n === 'NotAllowedError' || n === 'PermissionDeniedError') return '麦克风/摄像头权限被拒绝：请点地址栏的权限图标允许后重试（浏览器可能记住了「阻断」）';
    if (n === 'NotFoundError' || n === 'OverconstrainedError') return '没找到可用的采集设备，请检查是否接了麦克风/摄像头';
    if (n === 'NotReadableError') return '设备被其他程序占用（视频会议、相机应用等），关闭后重试';
    return '无法开启采集设备：' + ((e && e.message) || e);
  }

  H.def('音频裁剪', '音视频处理', '按起止秒切出片段，重编码为 16bit PCM WAV', '✂', {
    title: '音频裁剪（Web Audio · 起止秒 · WAV 下载）',
    sample: '选择一段本地音频或带音轨的视频',
    mount: function (el) {
      el.innerHTML = '<input type="file" accept="audio/*,video/*" class="tool-file" aria-label="音频文件">'
        + '<div class="tool-bar"><label class="tool-lbl">起始（秒） <input class="tool-num" type="number" value="0" min="0" step="0.01" style="width:96px"></label>'
        + '<label class="tool-lbl">结束（秒） <input class="tool-num" type="number" value="10" min="0" step="0.01" style="width:96px"></label>'
        + '<label class="tool-lbl">声道 <select class="tool-sel"><option value="0" selected>保持原样</option><option value="1">合成单声道</option><option value="2">铺成立体声</option></select></label>'
        + '<label class="tool-lbl">淡入淡出 <input class="tool-num" type="number" value="0" min="0" max="5" step="0.05" style="width:80px"> 秒</label>'
        + '<button class="primary tool-run">裁剪</button><button class="tool-copy">复制信息</button><button class="tool-dl">下载 WAV</button></div>'
        + '<pre class="tool-out"></pre>';
      var blob = null, name = 'clip.wav';
      H.download(el, 'clip.wav', function () { if (!blob) throw new Error('先点「裁剪」生成结果'); return blob });
      H.bind(el, function () {
        var f = pick(el, '音频文件'), ns = nums(el);
        var start = num(el, 0, '起始秒'), end = num(el, 1, '结束秒');
        var toCh = Number(sel(el, 0, '声道')) || 0, fade = num(el, 2, '淡入淡出');
        if (fade < 0 || fade > 5) throw new Error('淡入淡出请在 0 ~ 5 秒之间');
        return decodeFile(f).then(function (meta) {
          var r = clipRange(start, end, meta.dur, meta.rate), cut = sliceCh(meta, r);
          var shaped = shape(cut, 0, toCh), ch = shaped.ch;
          var fadeClamped = false;
          if (fade > 0) {
            // 淡入淡出各只能占片段一半，否则两段斜率重叠会把中间也一起压掉
            var n = Math.min(Math.floor(ch[0].length / 2), Math.round(fade * shaped.rate));
            fadeClamped = Math.round(fade * shaped.rate) > n;
            for (var c = 0; n > 0 && c < ch.length; c++) for (var i = 0; i < n; i++) {
              ch[c][i] *= i / n;
              ch[c][ch[c].length - 1 - i] *= i / n;
            }
          }
          blob = wavBlob(ch, shaped.rate);
          name = base(f.name) + '_' + r.from.toFixed(2) + '-' + r.to.toFixed(2) + 's.wav';
          H.download(el, name, function () { return blob });
          H.set(el, [
            '文件    : ' + (f.name || '未命名') + '（' + fmtSize(f.size) + '）',
            '原始    : ' + fmtSec(meta.dur) + 's · ' + meta.rate + ' Hz · ' + meta.ch.length + ' 声道',
            '截取    : ' + fmtSec(r.from) + 's → ' + fmtSec(r.to) + 's，实长 ' + fmtSec(r.to - r.from) + 's（第 ' + r.i0 + ' ~ ' + r.i1 + ' 个采样点）',
            '声道    : ' + (toCh ? toCh + '（原 ' + meta.ch.length + '）' : meta.ch.length + '（保持）'),
            '淡入淡出: ' + (fade > 0 ? (fadeClamped ? '请求 ' + fade + ' 秒，已压到片段长度的一半（' + (ch[0].length / shaped.rate / 2).toFixed(2) + ' 秒）' : fade + ' 秒') : '关'),
            '输出    : ' + name + ' · ' + fmtSize(blob.size) + ' · WAV 16bit PCM，' + (44 + ch[0].length * ch.length * 2) + ' 字节（与实际写出一致）',
            '',
            '能力边界：解码后重编码为 WAV，不保留原容器与原编码（MP3/AAC 的体积优势会丢掉）；',
            '切点按采样对齐（一格约 ' + (1000 / meta.rate).toFixed(3) + ' ms），除淡入淡出外不做别的平滑；视频文件只取音轨，画面丢弃。'
          ].join('\n'));
        });
      });
      H.bindCopy(el);
    }
  });

  H.def('音频合并', '音视频处理', '多段音频按顺序首尾相接，输出单个 WAV', '≡', {
    title: '音频合并（Web Audio · 顺序拼接 · WAV 下载）',
    sample: '按顺序选择 2 个以上音频文件',
    mount: function (el) {
      el.innerHTML = '<input type="file" accept="audio/*,video/*" multiple class="tool-files" aria-label="音频文件列表">'
        + '<div class="tool-bar"><label class="tool-lbl">间隔静音 <input class="tool-num" type="number" value="0" min="0" max="10" step="0.05" style="width:88px"> 秒</label>'
        + '<label class="tool-lbl">声道 <select class="tool-sel"><option value="0" selected>按第一段</option><option value="1">全部单声道</option><option value="2">全部立体声</option></select></label>'
        + '<button class="primary tool-run">合并</button><button class="tool-copy">复制信息</button><button class="tool-dl">下载 WAV</button></div>'
        + '<pre class="tool-out"></pre>';
      var blob = null;
      H.download(el, 'merged.wav', function () { if (!blob) throw new Error('先点「合并」生成结果'); return blob });
      H.bind(el, function () {
        var files = picks(el, '音频文件');
        if (files.length < 2) throw new Error('合并至少需要 2 个文件，当前只选了 ' + files.length + ' 个');
        var gap = num(el, 0, '间隔静音');
        if (gap < 0 || gap > 10) throw new Error('间隔静音请在 0 ~ 10 秒之间');
        var toCh = Number(sel(el, 0, '声道')) || 0;
        var rate = 0, nc = 0, parts = [], lines = [], done = Promise.resolve();
        files.forEach(function (f) {
          done = done.then(function () {
            return decodeFile(f).then(function (meta) {
              if (!rate) rate = meta.rate;
              if (!nc) nc = toCh || meta.ch.length;
              var conv = shape(meta, rate, nc);
              parts.push({ name: f.name || '未命名', dur: meta.dur, rate: meta.rate, ch: meta.ch.length, out: conv.ch });
              lines.push('  · ' + (f.name || '未命名') + '：' + fmtSec(meta.dur) + 's · ' + meta.rate + ' Hz · ' + meta.ch.length + ' 声道'
                + (meta.rate !== rate ? ' → 重采样到 ' + rate + ' Hz（以第一段为准）' : '')
                + (meta.ch.length !== nc ? ' → 声道对齐为 ' + nc + '（混合或复制）' : ''));
            });
          });
        });
        return done.then(function () {
          var gapN = Math.round(gap * rate);
          var total = 0;
          parts.forEach(function (p) { total += p.out[0].length });
          if (!total) throw new Error('所有文件都解码出 0 个采样点，合并结果会是空文件');
          var out = [];
          for (var c = 0; c < nc; c++) out.push(new Float32Array(total + gapN * (parts.length - 1)));
          var pos = 0;
          parts.forEach(function (p, i) {
            if (i) pos += gapN;
            for (var c = 0; c < nc; c++) out[c].set(p.out[c].subarray(0, Math.min(p.out[c].length, out[c].length - pos)), pos);
            pos += p.out[0].length;
          });
          var dur = out[0].length / rate;
          blob = wavBlob(out, rate);
          H.download(el, 'merged.wav', function () { return blob });
          H.set(el, [
            '段数    : ' + parts.length + '（按文件选择顺序拼接）',
            '采样率  : ' + rate + ' Hz（取第一段，其余不一致的已线性重采样，音质略降）',
            '声道    : ' + nc + (toCh ? '（按设置统一）' : '（取第一段）'),
            '总时长  : ' + fmtSec(dur) + 's = 音频 ' + fmtSec(dur - gapN * (parts.length - 1) / rate) + 's + 间隔 ' + fmtSec(gapN * (parts.length - 1) / rate) + 's',
            '输出    : merged.wav · ' + fmtSize(blob.size),
            '',
            lines.join('\n').replace(/^/, '明细：\n'),
            '',
            '能力边界：只拼接音频轨，输出 WAV（不保留原容器/原编码）；浏览器按选中顺序给文件，'
            + '不同采样率混拼会有重采样损失，不同位深与声道数会按第一段对齐。'
          ].join('\n'));
        });
      });
      H.bindCopy(el);
    }
  });

  // 逐列取 min/max：把 len 个采样点均成 cols 段，段内扫极值（无损可视化，不动采样数据）
  function peaksOf(chans, cols) {
    if (!(cols >= 1)) throw new Error('宽度至少 1 像素');
    var len = chans[0] ? chans[0].length : 0, out = [];
    for (var i = 0; i < cols; i++) {
      var a = Math.floor(i * len / cols), b = Math.max(a + 1, Math.floor((i + 1) * len / cols));
      if (b > len) b = len;
      var mn = 0, mx = 0;
      if (len > 0 && a < b) {
        mn = 1; mx = -1;
        for (var c = 0; c < chans.length; c++) for (var k = a; k < b; k++) {
          var v = chans[c][k] || 0;
          if (v < mn) mn = v;
          if (v > mx) mx = v;
        }
      }
      out.push([mn, mx]);
    }
    return { peaks: out, len: len, colSamples: len / cols };
  }
  function svgWave(pk, w, h, line, bg, title) {
    var mid = h / 2, sc = h / 2 * 0.94, d = '';
    for (var i = 0; i < pk.peaks.length; i++) {
      var x = (i + 0.5).toFixed(2), y1 = (mid - pk.peaks[i][1] * sc).toFixed(2), y2 = (mid - pk.peaks[i][0] * sc).toFixed(2);
      d += 'M' + x + 'V' + y1 + 'V' + y2;
    }
    return '<svg xmlns="http://www.w3.org/2000/svg" width="' + w + '" height="' + h + '" viewBox="0 0 ' + w + ' ' + h + '" role="img" aria-label="' + H.escHtml(title) + '">'
      + '<rect width="' + w + '" height="' + h + '" fill="' + bg + '"/>'
      + '<path d="' + d + '" stroke="' + line + '" stroke-width="1" fill="none" shape-rendering="crispEdges"/></svg>';
  }
  function drawWave(cv, pk, line, bg) {
    cv.width = pk.peaks.length; var h = cv.height, mid = h / 2, sc = h / 2 * 0.94, g = ctx2d(cv);
    g.fillStyle = bg; g.fillRect(0, 0, cv.width, h);
    g.strokeStyle = line; g.lineWidth = 1; g.beginPath();
    for (var i = 0; i < pk.peaks.length; i++) {
      var x = i + 0.5;
      g.moveTo(x, mid - pk.peaks[i][1] * sc);
      g.lineTo(x, mid - pk.peaks[i][0] * sc);
    }
    g.stroke();
  }
  // 磁带式：out[i] = src[i*step]，文件头仍写原采样率 → 时长变 1/step、音高同时变 step 倍（二者耦合，非时间拉伸）
  function tapeShift(meta, step) {
    if (!(step > 0)) throw new Error('倍率必须大于 0');
    if (step < 0.2 || step > 8) throw new Error('倍率请在 0.2 ~ 8 之间，再极端就不是处理而是噪声了');
    var out = [];
    for (var c = 0; c < meta.ch.length; c++) out.push(resample(meta.ch[c], meta.rate * step, meta.rate));
    if (!out[0].length) throw new Error('结果不足 1 个采样点，请把倍率调小或先裁一段');
    return { ch: out, rate: meta.rate, len: out[0].length, dur: out[0].length / meta.rate };
  }

  H.def('音频转波形图', '音视频处理', '解码后逐列取峰值，导出 PNG 或 SVG 波形图', '∿', {
    title: '音频 → 波形图（Web Audio 峰值采样 · PNG/SVG）',
    sample: '选择一段本地音频',
    mount: function (el) {
      el.innerHTML = '<input type="file" accept="audio/*,video/*" class="tool-file" aria-label="音频文件">'
        + '<div class="tool-bar"><label class="tool-lbl">宽 <input class="tool-num" type="number" value="1600" min="64" max="8000" style="width:88px"> px</label>'
        + '<label class="tool-lbl">高 <input class="tool-num" type="number" value="240" min="32" max="2000" style="width:88px"> px</label>'
        + '<label class="tool-lbl">格式 <select class="tool-sel"><option value="png" selected>PNG</option><option value="svg">SVG</option></select></label>'
        + '<label class="tool-lbl">声道 <select class="tool-sel"><option value="mix" selected>混合为一条</option><option value="first">仅第一声道</option><option value="rows">每声道一行</option></select></label>'
        + '<label class="tool-lbl">线色 <input class="tool-color" type="color" value="#168cff" aria-label="波形线色"></label>'
        + '<label class="tool-lbl">底色 <input class="tool-color" type="color" value="#ffffff" aria-label="波形底色"></label>'
        + '<button class="primary tool-run">生成波形</button><button class="tool-copy">复制信息</button><button class="tool-dl">下载图片</button></div>'
        + '<pre class="tool-out"></pre>'
        + '<div id="wfPrev" style="background:#fff;padding:6px;overflow:auto"><canvas style="max-width:100%;height:auto" aria-label="波形预览"></canvas></div>'
        + '<pre class="tool-out"></pre>';
      var blob = null, name = 'waveform.png', cv = el.querySelector('canvas'), box = el.querySelector('#wfPrev');
      var EDGE = '\n\n能力边界：无损的可视化，不改动也不导出音频本身；峰值图只反映每列最大/最小值，不等于响度（RMS/LUFS 需另算）；'
        + '要音频文件请用「音频格式转换」，要切区间请用「音频裁剪」。';
      H.download(el, 'waveform.png', function () { if (!blob) throw new Error('先点「生成波形」'); return blob });
      H.bind(el, function () {
        var f = pick(el, '音频文件');
        var w = Math.round(num(el, 0, '宽')), h = Math.round(num(el, 1, '高'));
        if (w < 64 || w > 8000) throw new Error('宽度请在 64 ~ 8000 像素之间');
        if (h < 32 || h > 2000) throw new Error('高度请在 32 ~ 2000 像素之间');
        var mode = sel(el, 0, '格式'), chMode = sel(el, 1, '声道');
        var cc = el.querySelectorAll('.tool-color'), line = cc[0].value, bg = cc[1].value;
        return decodeFile(f).then(function (meta) {
          if (!meta.len) throw new Error('解码结果为 0 个采样点，画不出波形');
          var groups;
          if (chMode === 'first') groups = [meta.ch[0]];
          else if (chMode === 'rows') groups = meta.ch;
          else {
            var mix = new Float32Array(meta.len);
            for (var c = 0; c < meta.ch.length; c++) for (var i = 0; i < meta.len; i++) mix[i] += (meta.ch[c][i] || 0) / meta.ch.length;
            groups = [mix];
          }
          var rows = groups.map(function (g) { return peaksOf([g], w) }), total = rows.length, H2 = h * total;
          name = base(f.name) + '-waveform.' + (mode === 'svg' ? 'svg' : 'png');
          var info = ['文件    : ' + (f.name || '未命名') + '（' + fmtSize(f.size) + '）',
            '原始    : ' + fmtSec(meta.dur) + 's · ' + meta.rate + ' Hz · ' + meta.ch.length + ' 声道',
            '画面    : ' + w + ' × ' + H2 + ' px，' + total + ' 行（' + chMode + '），每列由约 ' + Math.max(1, Math.round(meta.len / w)) + ' 个采样点取极值',
            '输出    : ' + name];
          if (mode === 'svg') {
            var parts = rows.map(function (r, i) { return svgWave(r, w, h, line, bg, (f.name || 'audio') + ' 波形 ' + (i + 1)) });
            var full = total === 1 ? parts[0] : '<svg xmlns="http://www.w3.org/2000/svg" width="' + w + '" height="' + H2 + '" viewBox="0 0 ' + w + ' ' + H2 + '">'
              + parts.map(function (s, i) { return '<g transform="translate(0,' + (i * h) + ')">' + s.replace(/^<svg[^>]*>|<\/svg>$/g, '') + '</g>' }).join('') + '</svg>';
            blob = new Blob([full], { type: 'image/svg+xml;charset=utf-8' });
            box.style.display = 'none';// SVG 模式没有位图画布，留白框会被误认为渲染失败
            info.push('体积    : ' + fmtSize(blob.size) + '（SVG 矢量，放大不糊；每列一条竖线段，路径长度 ' + full.length + ' 字符）');
            box.innerHTML = full.replace('width="' + w + '" height="' + H2 + '"', 'style="max-width:100%;height:auto"');
          } else {
            cv.width = w; cv.height = H2;
            var g = ctx2d(cv), tmp = document.createElement('canvas');
            tmp.height = h;
            rows.forEach(function (r, i) { tmp.width = w; drawWave(tmp, r, line, bg); g.drawImage(tmp, 0, i * h) });
            return blobFrom(cv, 'image/png').then(function (b) {
              blob = b;
              info.push('体积    : ' + fmtSize(b.size) + '（PNG 位图，放大后会有锯齿）');
              box.innerHTML = ''; box.appendChild(cv);
              H.set(el, info.join('\n') + EDGE);// 体积这行是异步才拿到的，必须在画布挂回去之后再写一次
            });
          }
          H.set(el, info.join('\n') + EDGE);
          H.download(el, name, function () { return blob });
        });
      });
      H.bindCopy(el);
    }
  });

  H.def('变调变速', '音视频处理', '重采样实现倍速与半音移调，输出 WAV', '↕', {
    title: '变调变速（Web Audio · 重采样式 · WAV 下载）',
    sample: '选择一段本地音频',
    mount: function (el) {
      el.innerHTML = '<input type="file" accept="audio/*,video/*" class="tool-file" aria-label="音频文件">'
        + '<div class="tool-bar"><label class="tool-lbl">模式 <select class="tool-sel"><option value="both" selected>变速 + 变调</option><option value="speed">只变速</option><option value="pitch">只变调</option></select></label>'
        + '<label class="tool-lbl">倍速 <input class="tool-num" type="number" value="1.2" min="0.2" max="4" step="0.05" style="width:84px"></label>'
        + '<label class="tool-lbl">半音 <input class="tool-num" type="number" value="0" min="-24" max="24" step="1" style="width:80px"></label>'
        + '<button class="primary tool-run">处理</button><button class="tool-copy">复制信息</button><button class="tool-dl">下载 WAV</button></div>'
        + '<pre class="tool-out"></pre>';
      var blob = null, name = 'pitch-speed.wav';
      H.download(el, 'pitch-speed.wav', function () { if (!blob) throw new Error('先点「处理」生成结果'); return blob });
      H.bind(el, function () {
        var f = pick(el, '音频文件'), mode = sel(el, 0, '模式'), sp = num(el, 0, '倍速'), st = num(el, 1, '半音');
        if (sp <= 0) throw new Error('倍速必须大于 0');
        if (!isFinite(st)) throw new Error('半音请填写整数（可负）');
        var pr = semiRatio(Math.round(st));
        var step = mode === 'speed' ? sp : mode === 'pitch' ? pr : sp * pr;
        if (mode === 'pitch' && Math.round(st) === 0) throw new Error('只变调模式下半音不能为 0（那等于什么都不改）');
        if (mode === 'speed' && sp === 1) throw new Error('只变速模式下倍速不能为 1（那等于什么都不改）');
        if (Math.abs(step - 1) < 1e-9) throw new Error('倍速与半音刚好互相抵消，结果与原文件相同，请调整参数');
        return decodeFile(f).then(function (meta) {
          var r = tapeShift(meta, step);
          blob = wavBlob(r.ch, r.rate);
          var semi = Math.log(step) / Math.LN2 * 12;
          name = base(f.name) + '_' + step.toFixed(3) + 'x.wav';
          H.download(el, name, function () { return blob });
          H.set(el, [
            '文件    : ' + (f.name || '未命名') + '（' + fmtSize(f.size) + '）',
            '模式    : ' + ({ both: '变速 + 变调', speed: '只变速', pitch: '只变调' })[mode] + '，倍速 ' + sp + '×，半音 ' + st,
            '采样步长: ' + step.toFixed(6) + '（每输出 1 点取输入的 ' + step.toFixed(6) + ' 点，文件头仍写 ' + r.rate + ' Hz）',
            '时长    : ' + fmtSec(meta.dur) + 's → ' + fmtSec(r.dur) + 's（' + (r.dur > meta.dur ? '变慢变长 ' : '变快变短 ') + (100 * (r.dur / meta.dur - 1)).toFixed(1) + '%）',
            '音高    : 乘 ' + step.toFixed(4) + ' ≈ ' + (semi >= 0 ? '+' : '') + semi.toFixed(2) + ' 半音',
            '声道/率 : ' + r.ch.length + ' 声道 · ' + r.rate + ' Hz',
            '输出    : ' + name + ' · ' + fmtSize(blob.size),
            '',
            '能力边界：朴素的重采样实现，音高与时长是绑死的（step 同时决定两者）——想要「变速不变调」'
            + '或「变调不变速」需要 WSOLA / PhaseVocoder 一类时间拉伸算法，浏览器原生没有，本工具不做。',
            '因此只变调也会改时长（升调变短、降调变长）；重采样用线性插值，高频细节会略糊，'
            + '导出为 16bit WAV，不保留原容器与编码。'
          ].join('\n'));
        });
      });
      H.bindCopy(el);
    }
  });

  function metaReady(v) {
    return new Promise(function (res, rej) {
      if (v.readyState >= 1 && v.videoWidth) return res();
      var tm = setTimeout(function () { off(); rej(new Error('读取容器信息超时：浏览器不认这个封装格式（HEVC/AVI/私有监控流常见），请先转成 MP4(H.264) 或 WebM')) }, 20000);
      function good() { off(); res() }
      function bad() { off(); rej(new Error('浏览器无法打开该视频（编码不受支持或文件损坏）')) }
      function off() { clearTimeout(tm); v.removeEventListener('loadedmetadata', good); v.removeEventListener('error', bad) }
      v.addEventListener('loadedmetadata', good); v.addEventListener('error', bad);
    });
  }
  function seekTo(v, t) {
    return new Promise(function (res, rej) {
      var done = false;
      function off() { clearTimeout(tm); v.removeEventListener('seeked', good); v.removeEventListener('error', bad) }
      function good() { if (done) return; done = true; off(); res(v.currentTime) }
      function bad() { if (done) return; done = true; off(); rej(new Error('取帧失败：该位置的帧解不出来（关键帧间隔过大或编码不支持）')) }
      var tm = setTimeout(function () { if (done) return; done = true; off(); rej(new Error('定位到 ' + t.toFixed(2) + 's 超时，请换个秒数或改用「视频当前播放位置」')) }, 15000);
      v.addEventListener('seeked', good); v.addEventListener('error', bad);
      if (Math.abs(v.currentTime - t) < 1e-3) return good();
      try { v.currentTime = t } catch (e) { if (!done) { done = true; off(); rej(new Error('无法定位：' + ((e && e.message) || e))) } }
    });
  }

  H.def('视频截帧', '音视频处理', '把视频定位到指定秒并抓取该帧为 PNG 或 JPEG', '⬒', {
    title: '视频截帧（video + Canvas · 指定秒取帧）',
    sample: '选择一段本地视频',
    mount: function (el) {
      el.innerHTML = '<input type="file" accept="video/*" class="tool-file" aria-label="视频文件">'
        + '<div class="tool-bar"><label class="tool-lbl">取帧 <select class="tool-sel"><option value="time" selected>指定秒数</option><option value="now">视频当前播放位置</option></select></label>'
        + '<label class="tool-lbl">秒 <input class="tool-num" type="number" value="0" min="0" step="0.05" style="width:96px"></label>'
        + '<label class="tool-lbl">格式 <select class="tool-sel"><option value="png" selected>PNG</option><option value="jpeg">JPEG</option></select></label>'
        + '<button class="primary tool-run">抓取这一帧</button><button class="tool-copy">复制信息</button><button class="tool-dl">下载图片</button></div>'
        + '<pre class="tool-out"></pre>'
        + '<div class="tool-out" style="background:#0e1726;padding:6px;text-align:center">'
        + '<video id="sfVid" controls muted playsinline preload="metadata" style="max-width:100%;max-height:280px" aria-label="视频预览"></video>'
        + '<canvas id="sfCv" style="display:block;max-width:100%;height:auto;margin-top:6px" aria-label="抓帧结果"></canvas></div>';
      var v = el.querySelector('#sfVid'), cv = el.querySelector('#sfCv'), fileBox = el.querySelector('.tool-file');
      var url = '', blob = null, name = 'frame.png', guard = null;
      function free() {
        if (guard) { guard(); guard = null }
        if (url) { URL.revokeObjectURL(url); url = '' }
        try { v.pause(); v.removeAttribute('src'); v.load() } catch (e) { }
      }
      function describe(f) {
        var probe = '';
        try { probe = v.canPlayType(f.type) || '' } catch (e) { }
        return ['文件    : ' + (f.name || '未命名') + '（' + fmtSize(f.size) + '，MIME ' + (f.type || '未声明') + '）',
          '时长    : ' + (isFinite(v.duration) ? fmtSec(v.duration) + 's' : '读不到（容器缺 duration 索引）'),
          '画面    : ' + (v.videoWidth ? v.videoWidth + ' × ' + v.videoHeight + ' px' : '无图像轨（可能纯音频或画面编码不支持）'),
          '自报支持: ' + (probe === 'probably' ? 'probably' : probe === 'maybe' ? 'maybe' : '未声明（以实际能否播放为准）'),
          '',
          '用法：拖播放器到想要的位置后选「视频当前播放位置」，或直接填秒数再点「抓取这一帧」。',
          '能力边界：能否取帧取决于浏览器对该容器/编码的解码能力（MP4-H.264、WebM-VP8/9 一般可用，'
          + 'HEVC/H.265、MKV、AVI、私有监控流多不可用）；抓的是解码后的像素，不含字幕与播放器叠加层。'
        ].join('\n');
      }
      fileBox.onchange = function () {
        var f = fileBox.files[0];
        if (url) { URL.revokeObjectURL(url); url = '' }
        blob = null;
        if (!f) { H.set(el, '未选择文件'); return }
        if (!/^video\//.test(f.type || '') && !/\.(mp4|m4v|webm|og[gv]|mov|mkv|avi)$/i.test(f.name || '')) {
          H.set(el, '✗ 「' + f.name + '」的 MIME 与扩展名都不像视频，请先确认文件类型');
          return;
        }
        url = URL.createObjectURL(f);
        if (!guard) guard = leaveGuard(el, free);
        v.muted = true; v.preload = 'metadata'; v.src = url;
        H.set(el, '已选择 ' + f.name + '（' + fmtSize(f.size) + '），正在读容器信息…');
        metaReady(v).then(function () { H.set(el, describe(f)) }, function (e) { H.set(el, '✗ ' + H.errText(e)) });
      };
      H.download(el, 'frame.png', function () { if (!blob) throw new Error('先点「抓取这一帧」'); return blob });
      H.bind(el, function () {
        var f = pick(el, '视频文件');
        if (!url) throw new Error('先选择视频，并等它读出画面信息');
        // 元数据是异步读出的：点得比 loadedmetadata 快时会误报「没有图像轨」，先等它到位再判
        return metaReady(v).then(function () {
        if (!v.videoWidth) throw new Error('这段视频没有可取的图像轨（画面编码不受支持或纯音频）');
        if (!isFinite(v.duration)) throw new Error('浏览器读不到时长（容器缺 duration 索引）。拖播放器到某位置后改用「视频当前播放位置」，或先把视频转码');
        var mode = sel(el, 0, '取帧方式'), t = mode === 'now' ? v.currentTime : num(el, 0, '秒');
        if (t < 0) throw new Error('秒数不能为负');
        if (t >= v.duration) t = Math.max(0, v.duration - 0.05);
        var isJpg = sel(el, 1, '格式') === 'jpeg';
        return seekTo(v, t).then(function (actual) {
          if (!v.videoWidth) throw new Error('定位后仍拿不到画面，请换个秒数');
          cv.width = v.videoWidth; cv.height = v.videoHeight;
          var g = ctx2d(cv);
          g.fillStyle = '#000'; g.fillRect(0, 0, cv.width, cv.height);
          g.drawImage(v, 0, 0);
          return blobFrom(cv, isJpg ? 'image/jpeg' : 'image/png', isJpg ? 0.92 : undefined).then(function (b) {
            blob = b;
            name = base(f.name) + '_' + actual.toFixed(2) + 's.' + (isJpg ? 'jpg' : 'png');
            H.download(el, name, function () { return blob });
            H.set(el, [
              '源      : ' + (f.name || '未命名') + ' · ' + fmtSec(v.duration) + 's · ' + v.videoWidth + '×' + v.videoHeight,
              '请求秒  : ' + fmtSec(t) + 's，实际停在 ' + fmtSec(actual) + 's（浏览器会吸附到最近的可解码帧，可能与请求差零点几秒）',
              '输出    : ' + name + ' · ' + cv.width + '×' + cv.height + ' · ' + fmtSize(b.size),
              '',
              '能力边界：帧由浏览器解码，容器或编码不支持就取不到；PNG 无损但体积大，JPEG 小而有损；'
              + '只出一张原始静帧，不裁剪不改分辨率（缩放与压缩请用图像处理那组工具）。'
            ].join('\n'));
          });
        });
        });
      });
      H.bindCopy(el);
      window.addEventListener('pagehide', free, { once: true });
    }
  });

  H.def('摄像头拍照', '音视频处理', '授权后本地预览摄像头，抓一帧存为 PNG', '◉', {
    title: '摄像头拍照（getUserMedia · 画面不出本机）',
    sample: '', // 界面上只有下拉框与数字框，没有能承载这段说明的文本框；留空＝不显示会骗人的「填入示例」
    mount: function (el) {
      el.innerHTML = '<div class="tool-bar"><label class="tool-lbl">镜头 <select class="tool-sel"><option value="any" selected>不指定</option><option value="user">前置（自拍）</option><option value="environment">后置</option></select></label>'
        + '<label class="tool-lbl">期望宽 <input class="tool-num" type="number" value="1280" min="160" max="4096" step="10" style="width:96px"> px</label>'
        + '<button class="primary tool-run">开启摄像头</button><button type="button">拍照</button><button class="tool-dl">下载 PNG</button><button class="tool-copy">复制信息</button></div>'
        + '<pre class="tool-out"></pre>'
        + '<div class="tool-out" style="background:#0e1726;padding:6px;text-align:center">'
        + '<video id="camVid" autoplay muted playsinline style="max-width:100%;max-height:320px" aria-label="摄像头预览"></video>'
        + '<canvas id="camCv" style="display:none;max-width:100%;height:auto;margin-top:6px" aria-label="拍照结果"></canvas></div>';
      var v = el.querySelector('#camVid'), cv = el.querySelector('#camCv'), btn = el.querySelectorAll('button')[1];
      var stream = null, guard = null, blob = null, name = 'photo.png', seq = 0;
      function shut(msg) {
        if (guard) { guard(); guard = null }
        if (stream) { stream.getTracks().forEach(function (t) { t.stop() }); stream = null }
        try { v.pause(); v.srcObject = null } catch (e) { }
        var r = el.querySelector('.tool-run'); if (r) r.textContent = '开启摄像头';
        if (msg != null) H.set(el, msg);
      }
      function info() {
        var tr = stream ? stream.getVideoTracks()[0] : null;
        var set = tr && tr.getSettings ? tr.getSettings() : {};
        var req = tr && tr.getConstraints ? tr.getConstraints() : {};
        return ['设备    : ' + (tr ? (tr.label || '未命名摄像头') : '未开启'),
          '实际取到: ' + (v.videoWidth ? v.videoWidth + ' × ' + v.videoHeight + ' px' : '—') + (set.frameRate ? ' · ' + Number(set.frameRate).toFixed(1) + ' fps' : ''),
          '请求条件: ' + JSON.stringify(req),
          '轨道状态: ' + (tr ? tr.readyState : '—') + '（' + (stream ? '预览中，摄像头指示灯会亮' : '已释放') + '）',
          '',
          '能力边界：画面只在本机内存里，不上传、不联网；导出的是传感器原始朝向，未做自拍镜像，'
          + '所以预览看着左右与实拍一致、导出的 PNG 可能是反的。弱光噪点与色彩由设备决定，本工具不做美化。'
        ].join('\n');
      }
      H.bind(el, function () {
        if (stream) { shut('已关闭摄像头：全部轨道 stop()，预览已释放。'); return }
        mdGuard();
        var facing = sel(el, 0, '镜头'), w = Math.round(num(el, 0, '期望宽'));
        if (w < 160 || w > 4096) throw new Error('期望宽请在 160 ~ 4096 像素之间');
        var cons = { audio: false, video: { width: { ideal: w } } };
        if (facing !== 'any') cons.video.facingMode = { ideal: facing };
        return navigator.mediaDevices.getUserMedia(cons).then(function (s) {
          stream = s;
          v.srcObject = s;
          guard = leaveGuard(el, function () { shut('检测到已离开本工具，摄像头已自动关闭并释放轨道。') });
          var r = el.querySelector('.tool-run'); if (r) r.textContent = '关闭摄像头';
          return new Promise(function (res) {
            var tm = setTimeout(function () { res() }, 4000);
            v.onplaying = function () { clearTimeout(tm); v.onplaying = null; res() };
          });
        }).then(function () {
          if (!stream) throw new Error('预览被中断（轨道已释放），请再点一次「开启摄像头」');
          H.set(el, info() + '\n\n点「拍照」抓取当前画面，之后可下载 PNG。');
        }, function (e) { if (stream) shut(); throw new Error(gumErr(e)) });
      });
      btn.onclick = function () {
        try {
          if (!stream) throw new Error('先点「开启摄像头」并允许权限');
          if (!v.videoWidth) throw new Error('还没有画面数据（预览未就绪），稍等半秒再拍');
          cv.width = v.videoWidth; cv.height = v.videoHeight;
          var g = ctx2d(cv);
          g.fillStyle = '#000'; g.fillRect(0, 0, cv.width, cv.height);
          g.drawImage(v, 0, 0);
          cv.style.display = 'block';
          seq++;
          return blobFrom(cv, 'image/png').then(function (b) {
            blob = b;
            name = 'photo_' + new Date().toISOString().replace(/[-:TZ.]/g, '').slice(0, 14) + '_' + seq + '.png';
            H.download(el, name, function () { return blob });
            H.set(el, info() + '\n\n已拍照：' + name + ' · ' + fmtSize(b.size) + '，点「下载 PNG」保存；可继续拍下一张。');
          }, function (e) { H.set(el, '✗ ' + H.errText(e)) });
        } catch (e) { H.set(el, '✗ ' + H.errText(e)) }
      };
      H.download(el, 'photo.png', function () { if (!blob) throw new Error('先点「拍照」'); return blob });
      H.bindCopy(el);
      window.addEventListener('pagehide', function () { shut() }, { once: true });
    }
  });

  function recExt(type) {
    if (/mp4|m4a/.test(type)) return 'm4a';
    if (/ogg/.test(type)) return 'oga';
    return 'webm';
  }
  function stamp14() { return new Date().toISOString().replace(/[-:TZ.]/g, '').slice(0, 14) }

  H.def('录音机', '音视频处理', '录麦克风并显示时长，导出 webm/mp4 音频', '●', {
    title: '录音机（MediaRecorder · 本地录制 · 不上传）',
    sample: '点「开始录音」并允许麦克风权限',
    mount: function (el) {
      el.innerHTML = '<div class="tool-bar"><label class="tool-lbl">容器 <select class="tool-sel"><option value="" selected>浏览器默认</option><option value="audio/webm;codecs=opus">WebM + Opus</option><option value="audio/webm">WebM</option><option value="audio/mp4">MP4 (AAC)</option><option value="audio/ogg;codecs=opus">Ogg + Opus</option></select></label>'
        + '<label class="tool-lbl">最长 <input class="tool-num" type="number" value="0" min="0" max="3600" step="5" style="width:88px"> 秒（0 不限）</label>'
        + '<button class="primary tool-run">开始录音</button><button class="tool-copy">复制信息</button><button class="tool-dl">下载录音</button></div>'
        + '<pre class="tool-out"></pre>'
        + '<div class="tool-out" style="background:#fff"><audio id="recAudio" controls playsinline style="width:100%" aria-label="回放"></audio></div>';
      var au = el.querySelector('#recAudio');
      var rec = null, stream = null, chunks = [], timer = null, guard = null;
      var blob = null, name = 'recording.webm', mime = '', startAt = 0, dur = 0, url = '';
      function label(t) { var r = el.querySelector('.tool-run'); if (r) r.textContent = t }
      // 麦克风轨道与计时器必须在任何出口（手动停、超时停、离开页面、出错）都释放，否则指示灯一直亮
      function release() {
        if (timer) { clearInterval(timer); timer = null }
        if (guard) { guard(); guard = null }
        if (stream) { stream.getTracks().forEach(function (t) { t.stop() }); stream = null }
      }
      function abort(msg) {
        release();
        // 断掉回调再 stop：否则 onstop→finish 会用「成功」文案盖掉这条错误提示
        if (rec) { try { rec.onstop = null; rec.ondataavailable = null } catch (e) { } }
        try { if (rec && rec.state !== 'inactive') rec.stop() } catch (e) { }
        chunks = []; rec = null; label('开始录音');
        H.set(el, '✗ ' + msg);
      }
      function finish() {
        dur = Math.max(0, (Date.now() - startAt) / 1000);
        release();
        var type = (rec && rec.mimeType) || mime || 'audio/webm';
        if (!chunks.length) { rec = null; label('开始录音'); H.set(el, '✗ 一个音频分块都没拿到：可能只录了不到半秒，或系统把麦克风抢走了。再录久一点试试'); return }
        blob = new Blob(chunks, { type: type.split(';')[0] });
        if (!blob.size) { rec = null; label('开始录音'); H.set(el, '✗ 录出来的文件是 0 字节，浏览器没有产出有效数据，换个容器再试'); return }
        name = 'recording_' + stamp14() + '.' + recExt(type);
        if (url) { URL.revokeObjectURL(url); url = '' }
        url = URL.createObjectURL(blob);
        au.src = url;
        rec = null; label('开始录音');
        H.download(el, name, function () { return blob });
        H.set(el, [
          '时长    : ' + fmtSec(dur) + 's（从按下开始到停止的真实墙钟时间）',
          '容器    : ' + type + '，扩展名按此给为 .' + recExt(type),
          '体积    : ' + fmtSize(blob.size) + '，平均码率约 ' + (blob.size * 8 / Math.max(0.001, dur) / 1000).toFixed(1) + ' kbps',
          '分块    : ' + chunks.length + ' 段（MediaRecorder 每 250ms 回调一次，段间无缝拼接）',
          '输出    : ' + name + '，下方播放器可直接试听',
          '',
          '能力边界：录的是麦克风实时时长，停止时正在录的最后不到 250ms 可能没进最后一个分块；'
          + '容器由浏览器决定（Chrome/Firefox 多为 WebM+Opus，Safari 为 MP4+AAC），不支持 LPCM/WAV；'
          + '要 WAV 或改采样率请用「音频格式转换」，要掐头去尾请用「音频裁剪」。'
        ].join('\n'));
      }
      H.download(el, 'recording.webm', function () { if (!blob) throw new Error('先录一段音'); return blob });
      H.bind(el, function () {
        if (rec && rec.state === 'recording') { try { rec.stop() } catch (e) { } return }
        mdGuard();
        var want = sel(el, 0, '容器'), max = num(el, 0, '最长时长');
        if (max < 0 || max > 3600) throw new Error('最长时长请在 0 ~ 3600 秒之间（0 表示不限）');
        if (want && !(MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(want))) {
          throw new Error('当前浏览器不支持「' + want + '」。Chrome / Firefox 选 WebM+Opus，Safari 选 MP4，或直接用「浏览器默认」');
        }
        var pick2 = want;
        if (!pick2) {
          var cands = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg;codecs=opus', 'audio/webm'];
          for (var i = 0; i < cands.length; i++) {
            if (MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(cands[i])) { pick2 = cands[i]; break }
          }
        }
        mime = pick2;
        return navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }).then(function (s) {
          stream = s; chunks = []; startAt = Date.now(); blob = null;
          try { rec = mime ? new MediaRecorder(s, { mimeType: mime }) : new MediaRecorder(s) } catch (e) {
            release(); throw new Error('创建录制器失败：' + ((e && e.message) || e) + '（该编码组合可能不被支持）')
          }
          rec.ondataavailable = function (ev) { if (ev && ev.data && ev.data.size) chunks.push(ev.data) };
          rec.onstop = finish;
          rec.onerror = function (ev) { abort('录制中断：' + ((ev && (ev.error && ev.error.message)) || ev.message || '未知错误')) };
          rec.start(250);
          label('停止录音');
          guard = leaveGuard(el, function () { abort('已离开本工具，录音自动停止并释放麦克风（这段没保存，请重录）'); });
          timer = setInterval(function () {
            if (detached(el)) { abort('已离开本工具，录音已停止并释放麦克风'); return }
            var sec = (Date.now() - startAt) / 1000;
            H.set(el, '● 录音中 ' + fmtSec(sec) + 's · 麦克风轨道 1 条（指示灯亮）'
              + (max ? ' · 到 ' + max + 's 自动停止' : '') + '\n\n点「停止录音」结束并生成可下载文件。');
            if (max && sec >= max) { try { rec.stop() } catch (e) { } }
          }, 250);
        }, function (e) { if (stream) release(); throw new Error(gumErr(e)) });
      });
      H.bindCopy(el);
      window.addEventListener('pagehide', function () {
        release();
        try { if (rec && rec.state !== 'inactive') rec.stop() } catch (e) { }
        if (url) { URL.revokeObjectURL(url); url = '' }
      }, { once: true });
    }
  });
})();
