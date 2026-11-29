/* NexTools 门户 · 分组「视频压缩与剪切」（TOOLS.md ㉒ 本地视频转码）
 * 只用浏览器原生能力：<video> 播放 + Canvas 重绘 + captureStream + MediaRecorder。
 * 不做「无损剪切」：MediaRecorder 只能重新编码，画质有损，而且转码按播放实时进行。
 * 全程同源、零外链、零上传；容器/编码能录什么由浏览器决定，界面里如实写明。
 */
(function () {
  'use strict';
  var H = window.__nexH;
  if (!H || !H.def) return;

  var KB = 1024, MB = 1024 * 1024;

  function fmtSize(n) {
    if (!(n >= 0)) return '未知';
    if (n < KB) return Math.round(n) + ' B';
    if (n < MB) return (n / KB).toFixed(1) + ' KB';
    return (n / MB).toFixed(2) + ' MB';
  }
  function fmtSec(s) {
    if (!(s >= 0)) return '未知';
    if (s < 60) return s.toFixed(2) + ' 秒';
    var m = Math.floor(s / 60), r = s - m * 60;
    return m + ' 分 ' + (r < 10 ? '0' : '') + r.toFixed(2) + ' 秒';
  }
  function numTag(n) {
    return String(Math.round(n * 100) / 100);
  }
  function even(n) {
    n = Math.floor(n / 2) * 2;
    return n < 2 ? 2 : n;
  }
  function detached(el) {
    return !document.body || !document.body.contains(el);
  }
  function stopStream(stream) {
    if (!stream) return;
    try {
      stream.getTracks().forEach(function (t) { try { t.stop() } catch (e) { } });
    } catch (e) { }
  }
  function captureFn(v) {
    if (typeof v.captureStream === 'function') return v.captureStream;
    if (typeof v.mozCaptureStream === 'function') return v.mozCaptureStream;
    return null;
  }

  /* ---------------- MediaRecorder 容器探测 ---------------- */

  function mimeSupported(mime) {
    try {
      return !!(window.MediaRecorder && MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(mime));
    } catch (e) { return false }
  }
  function formatMime(key) {
    if (key === 'vp9') return 'video/webm;codecs=vp9,opus';
    if (key === 'vp8') return 'video/webm;codecs=vp8,opus';
    if (key === 'webm') return 'video/webm';
    if (key === 'mp4') return 'video/mp4;codecs=avc1';
    return '';
  }
  function formatState() {
    var s = {};
    ['vp9', 'vp8', 'webm', 'mp4'].forEach(function (k) { s[k] = mimeSupported(formatMime(k)) });
    return s;
  }
  function pickMime(pref) {
    var st = formatState();
    var order = pref === 'auto' ? ['vp9', 'vp8', 'webm', 'mp4'] : [pref];
    for (var i = 0; i < order.length; i++) {
      if (st[order[i]]) return formatMime(order[i]);
    }
    return '';
  }
  function mimeLabel(mime) {
    if (/mp4/.test(mime)) return 'MP4 · H.264';
    if (/vp9/.test(mime)) return 'WebM · VP9';
    if (/vp8/.test(mime)) return 'WebM · VP8';
    return 'WebM（浏览器默认编码）';
  }
  function mimeExt(mime) {
    return /mp4/.test(mime) ? 'mp4' : 'webm';
  }

  /* ---------------- <video> 元数据与时长 ---------------- */

  function mediaError(v) {
    var err = v && v.error;
    if (!err) return new Error('浏览器打不开这个文件：容器或编码不受支持（MKV / HEVC 常见），或文件已损坏。下一步：先用系统播放器确认能播，或转成 MP4(H.264) / WebM 再试');
    var names = { 1: '加载被中止', 2: '网络读取失败', 3: '解码失败', 4: '格式或编码不受支持' };
    return new Error('浏览器无法解码这个视频：' + (names[err.code] || ('MediaError ' + err.code))
      + '（' + (err.message || '无详情') + '）。原视频必须是浏览器能解的编码：H.264 / VP8 / VP9 / AV1；MKV、HEVC/H.265 常见失败');
  }
  function waitMeta(v) {
    return new Promise(function (res, rej) {
      if (v.readyState >= 1) return res();
      if (v.error) return rej(mediaError(v));
      var timer = setTimeout(function () {
        cleanup();
        rej(new Error('读取媒体信息超时（20 秒）：浏览器不认这个封装格式（MKV、AVI、私有监控流常见）。下一步：换 MP4(H.264) 或 WebM 再试'));
      }, 20000);
      function cleanup() {
        clearTimeout(timer);
        v.removeEventListener('loadedmetadata', ok);
        v.removeEventListener('error', bad);
      }
      function ok() { cleanup(); res() }
      function bad() { cleanup(); rej(mediaError(v)) }
      v.addEventListener('loadedmetadata', ok);
      v.addEventListener('error', bad);
    });
  }
  // MediaRecorder 生成的 WebM 常把 duration 写成 Infinity；把它 seek 到极远位置，
  // 浏览器会把 currentTime / seekable 收敛到真实结尾，这时再读 duration 就准了。
  function resolveDuration(v) {
    if (isFinite(v.duration) && v.duration > 0) return Promise.resolve(v.duration);
    return new Promise(function (res) {
      var done = false, timer = null;
      function value() {
        if (isFinite(v.duration) && v.duration > 0) return v.duration;
        try {
          if (v.seekable && v.seekable.length) {
            var e = v.seekable.end(v.seekable.length - 1);
            if (isFinite(e) && e > 0) return e;
          }
        } catch (e) { }
        if (isFinite(v.currentTime) && v.currentTime > 0.05 && v.currentTime < 1e6) return v.currentTime;
        return 0;
      }
      function cleanup() {
        clearTimeout(timer);
        v.removeEventListener('durationchange', check);
        v.removeEventListener('timeupdate', check);
        v.removeEventListener('seeked', check);
      }
      function finish() {
        if (done) return;
        done = true;
        cleanup();
        var d = value();
        if (d > 0) { try { v.currentTime = 0 } catch (e) { } }
        res(d > 0 ? d : 0);
      }
      function check() { if (value() > 0) finish() }
      v.addEventListener('durationchange', check);
      v.addEventListener('timeupdate', check);
      v.addEventListener('seeked', check);
      timer = setTimeout(finish, 3000);
      try { v.currentTime = 1e7 } catch (e) { }
    });
  }
  function seekTo(v, t) {
    return new Promise(function (res, rej) {
      var done = false, timer = null, poll = null;
      function cleanup() {
        clearTimeout(timer);
        clearInterval(poll);
        v.removeEventListener('seeked', maybe);
        v.removeEventListener('loadeddata', maybe);
        v.removeEventListener('canplay', maybe);
        v.removeEventListener('error', onErr);
      }
      function ok() {
        if (done) return;
        done = true; cleanup(); res();
      }
      function bad(err) {
        if (done) return;
        done = true; cleanup(); rej(err);
      }
      function maybe() {
        if (v.error) return bad(mediaError(v));
        if (v.readyState >= 2 && !v.seeking && Math.abs(v.currentTime - t) < 0.06) ok();
      }
      function onErr() { bad(mediaError(v)) }
      timer = setTimeout(function () {
        bad(new Error('定位到 ' + t.toFixed(2) + ' 秒超时（10 秒）：视频可能损坏，或这个容器不支持随机定位。下一步：重新选文件，或先转成 MP4(H.264)'));
      }, 10000);
      poll = setInterval(maybe, 100);
      v.addEventListener('seeked', maybe);
      v.addEventListener('loadeddata', maybe);
      v.addEventListener('canplay', maybe);
      v.addEventListener('error', onErr);
      try { v.currentTime = t } catch (e) {
        bad(new Error('无法定位到 ' + t.toFixed(2) + ' 秒：' + ((e && e.message) || e)));
      }
      maybe();
    });
  }
  // 预热点：从起点前 0.75 秒开始静音播放，等解码器真正跑起来、currentTime 越过起点后再开录。
  // 直接 seek 到起点就开录时，关键帧解码的 100~250 ms 里画布是静止的，编码器会丢掉这段，输出因此变短。
  function waitUntilTime(v, t, timeoutMs, stoppedFn) {
    return new Promise(function (res, rej) {
      var t0 = performance.now();
      var timer = setInterval(function () {
        if (stoppedFn && stoppedFn()) { clearInterval(timer); res(false); return; }
        if (v.ended || v.currentTime >= t) { clearInterval(timer); res(true); return; }
        if (performance.now() - t0 > timeoutMs) {
          clearInterval(timer);
          rej(new Error('预热播放超时：' + (timeoutMs / 1000) + ' 秒内视频没有播到 ' + t.toFixed(2) + ' 秒。下一步：检查视频是否卡住/损坏，或把起点调小后重试'));
        }
      }, 20);
    });
  }
  function probeDuration(url) {
    return new Promise(function (res) {
      var pv = document.createElement('video');
      var done = false, guard = null;
      function finish(d) {
        if (done) return;
        done = true;
        clearTimeout(guard);
        pv.removeAttribute('src');
        try { pv.load() } catch (e) { }
        res(d > 0 && isFinite(d) ? d : 0);
      }
      pv.muted = true;
      pv.playsInline = true;
      pv.preload = 'metadata';
      pv.onloadedmetadata = function () {
        resolveDuration(pv).then(finish, function () { finish(0) });
      };
      pv.onerror = function () { finish(0) };
      guard = setTimeout(function () { finish(0) }, 6000);
      pv.src = url;
    });
  }

  /* ---------------- 工具 ---------------- */

  H.def('视频压缩与剪切', '音视频处理', '本地 WebM 压缩/剪切/缩放转码（MediaRecorder），视频不上传', '🎬', {
    title: '视频压缩 · 剪切 · 转 WebM（全程本地）',
    mount: function (el) {
      el.innerHTML = '<input type="file" accept="video/*" class="tool-file" aria-label="视频文件">'
        + '<div style="font-size:12px;line-height:1.8;color:inherit;opacity:.72;margin:4px 0 10px">'
        + '全程在本机浏览器完成，视频不会上传。转码是实时的（2 分钟视频大约要 2 分钟），结果有画质损失；'
        + '这里没有「无损剪切」，输出是重新编码后的新文件。原视频必须是浏览器能解码的编码（H.264 / VP8 / VP9 / AV1），'
        + 'MKV、HEVC/H.265 常见失败。'
        + '</div>'
        + '<div class="tool-bar">'
        + '<label class="tool-lbl">起点 <input class="tool-num" id="veStart" type="number" value="0" min="0" step="0.01" style="width:96px"> 秒</label>'
        + '<label class="tool-lbl">终点 <input class="tool-num" id="veEnd" type="number" value="0" min="0" step="0.01" style="width:96px"> 秒</label>'
        + '</div>'
        + '<div class="tool-bar">'
        + '<label class="tool-lbl">缩放 <select class="tool-sel" id="veW">'
        + '<option value="src" selected>原尺寸</option><option value="1280">宽 1280 px</option>'
        + '<option value="854">宽 854 px</option><option value="640">宽 640 px</option>'
        + '</select></label>'
        + '<label class="tool-lbl">帧率 <select class="tool-sel" id="veFps">'
        + '<option value="src" selected>原（按 30 fps）</option><option value="30">30 fps</option>'
        + '<option value="24">24 fps</option><option value="15">15 fps</option>'
        + '</select></label>'
        + '</div>'
        + '<div class="tool-bar">'
        + '<label class="tool-lbl">画质 <select class="tool-sel" id="veBr">'
        + '<option value="2500000">2.5 Mbps（较清晰）</option>'
        + '<option value="1200000" selected>1.2 Mbps（均衡）</option>'
        + '<option value="600000">0.6 Mbps（更小）</option>'
        + '</select></label>'
        + '<label class="tool-lbl"><input type="checkbox" id="veAudio" checked> 保留音频</label>'
        + '<label class="tool-lbl">音频码率 <select class="tool-sel" id="veAb">'
        + '<option value="128" selected>128 kbps</option><option value="96">96 kbps</option><option value="64">64 kbps</option>'
        + '</select></label>'
        + '</div>'
        + '<div class="tool-bar">'
        + '<label class="tool-lbl">输出格式 <select class="tool-sel" id="veFmt"></select></label>'
        + '</div>'
        + '<div style="font-size:12px;line-height:1.7;color:inherit;opacity:.72;margin:2px 0 8px">'
        + '输出容器取决于浏览器，默认 WebM；MP4 仅部分浏览器支持。'
        + '</div>'
        + '<div class="tool-bar">'
        + '<button class="primary tool-run" id="veRun">开始转码</button>'
        + '<button type="button" class="tool-copy" id="veCancel" style="display:none">取消</button>'
        + '<button type="button" class="tool-copy" id="veDl" disabled>下载结果</button>'
        + '</div>'
        + '<pre class="tool-out" aria-label="结果"></pre>'
        + '<div id="vePrevWrap" style="display:none;margin-top:10px">'
        + '<video id="vePrev" controls playsinline preload="metadata" style="width:100%;max-height:340px;background:#000;border-radius:12px" aria-label="输出预览"></video>'
        + '</div>'
        + '<video id="veSrc" muted playsinline preload="auto" aria-hidden="true" style="position:fixed;left:-10000px;top:0;width:2px;height:2px;opacity:0.01"></video>';

      var fileBox = el.querySelector('.tool-file');
      var v = el.querySelector('#veSrc');
      var startIn = el.querySelector('#veStart');
      var endIn = el.querySelector('#veEnd');
      var widthSel = el.querySelector('#veW');
      var fpsSel = el.querySelector('#veFps');
      var brSel = el.querySelector('#veBr');
      var audioCb = el.querySelector('#veAudio');
      var abSel = el.querySelector('#veAb');
      var fmtSel = el.querySelector('#veFmt');
      var runBtn = el.querySelector('#veRun');
      var cancelBtn = el.querySelector('#veCancel');
      var dlBtn = el.querySelector('#veDl');
      var prevWrap = el.querySelector('#vePrevWrap');
      var prev = el.querySelector('#vePrev');

      var srcFile = null, srcUrl = '', srcDuration = 0, audioProbe = null;
      var busy = false, cancelled = false, runCtx = null, loadSeq = 0;
      var resultBlob = null, resultUrl = '', resultName = '';
      var pendingNotes = [];

      function buildFormatSelect() {
        var st = formatState();
        var html = '<option value="auto">自动（VP9 → VP8 → WebM）</option>';
        html += '<option value="vp9"' + (st.vp9 ? '' : ' disabled') + '>WebM · VP9 + Opus' + (st.vp9 ? '' : '（本浏览器不支持）') + '</option>';
        html += '<option value="vp8"' + (st.vp8 ? '' : ' disabled') + '>WebM · VP8 + Opus' + (st.vp8 ? '' : '（本浏览器不支持）') + '</option>';
        html += '<option value="webm"' + (st.webm ? '' : ' disabled') + '>WebM（默认编码）' + (st.webm ? '' : '（本浏览器不支持）') + '</option>';
        html += '<option value="mp4"' + (st.mp4 ? '' : ' disabled') + '>MP4 · H.264' + (st.mp4 ? '（仅部分浏览器支持）' : '（本浏览器不支持）') + '</option>';
        fmtSel.innerHTML = html;
      }
      buildFormatSelect();

      function formatSupportText() {
        var st = formatState();
        function mark(ok) { return ok ? '✓ 支持' : '✗ 不支持' }
        return 'WebM VP9+Opus: ' + mark(st.vp9) + '　WebM VP8+Opus: ' + mark(st.vp8)
          + '　WebM: ' + mark(st.webm) + '　MP4 H.264: ' + mark(st.mp4);
      }

      function resetResult() {
        if (resultUrl) { try { URL.revokeObjectURL(resultUrl) } catch (e) { } resultUrl = ''; }
        resultBlob = null;
        resultName = '';
        try { prev.pause() } catch (e) { }
        prev.removeAttribute('src');
        try { prev.load() } catch (e) { }
        prevWrap.style.display = 'none';
        dlBtn.disabled = true;
      }
      function releaseSource() {
        if (srcUrl) { try { URL.revokeObjectURL(srcUrl) } catch (e) { } srcUrl = ''; }
        try { v.pause() } catch (e) { }
        v.removeAttribute('src');
        try { v.load() } catch (e) { }
        stopStream(audioProbe);
        audioProbe = null;
        srcFile = null;
        srcDuration = 0;
      }
      function setBusy(b) {
        busy = b;
        runBtn.disabled = b;
        fileBox.disabled = b;
        cancelBtn.style.display = b ? '' : 'none';
      }
      function probeAudio() {
        var fn = captureFn(v);
        if (!fn) return -1;
        try {
          var s = fn.call(v);
          var n = s.getAudioTracks().length;
          if (n > 0) audioProbe = s;
          else stopStream(s);
          return n;
        } catch (e) {
          audioProbe = null;
          return -1;
        }
      }
      function audioTrackText(n) {
        if (n < 0) return '浏览器未提供轨道枚举（录制时再检测）';
        if (n === 0) return '0 条（输出将没有声音）';
        return n + ' 条（可保留）';
      }
      // 音频轨一旦拿到就留着，跨多次转码复用；停止它会连带结束后续录制的音轨。
      // 上一轮的轨已 ended（例如源视频播放结束）时才重新 captureStream。
      function ensureAudioProbe() {
        if (audioProbe) {
          try {
            var live = audioProbe.getAudioTracks().filter(function (t) { return t.readyState === 'live' });
            if (live.length) return live;
          } catch (e) { }
          stopStream(audioProbe);
          audioProbe = null;
        }
        var fn = captureFn(v);
        if (!fn) return [];
        try {
          var s = fn.call(v);
          var at = s.getAudioTracks();
          if (!at.length) { stopStream(s); return []; }
          audioProbe = s;
          return at.slice();
        } catch (e) { return []; }
      }

      function loadFile(file) {
        var seq = ++loadSeq;
        resetResult();
        releaseSource();
        pendingNotes = [];
        if (!file) { H.set(el, '未选择文件'); return Promise.resolve(); }
        if (!/^video\//.test(file.type || '') && !/\.(mp4|m4v|webm|ogv|ogg|mov|mkv|avi)$/i.test(file.name || '')) {
          H.set(el, '✗ 「' + (file.name || '未命名') + '」的 MIME 与扩展名都不像视频。下一步：选择 video/* 文件');
          return Promise.resolve();
        }
        srcFile = file;
        srcUrl = URL.createObjectURL(file);
        v.src = srcUrl;
        H.set(el, '已选择 ' + (file.name || '未命名') + '（' + fmtSize(file.size) + '），正在读取元数据…\n'
          + '（浏览器不支持的编码/容器会在这里失败：MKV、HEVC 常见）');
        return waitMeta(v).then(function () {
          if (seq !== loadSeq) return null;
          if (!v.videoWidth || !v.videoHeight) {
            throw new Error('这个文件没有可用的视频画面（纯音频，或画面编码浏览器解不了）。下一步：换 MP4(H.264) / WebM(VP8/VP9) 再试');
          }
          return resolveDuration(v);
        }).then(function (d) {
          if (seq !== loadSeq) return;
          if (!(d > 0)) {
            throw new Error('浏览器读不到视频时长（容器缺 duration 索引）。下一步：先用系统播放器确认能否播放，或把视频重封装成 MP4(H.264) / WebM 再试');
          }
          srcDuration = d;
          var endDefault = Math.floor(d * 100) / 100;
          if (!(endDefault > 0)) endDefault = d;
          startIn.value = '0';
          endIn.value = String(endDefault);
          endIn.max = String(d);
          var audioN = probeAudio();
          var lines = [];
          lines.push('【输入文件】');
          lines.push('  文件: ' + (file.name || '未命名'));
          lines.push('  大小: ' + fmtSize(file.size));
          lines.push('  时长: ' + fmtSec(d));
          lines.push('  分辨率: ' + v.videoWidth + ' × ' + v.videoHeight + ' px');
          lines.push('  视频轨: ' + (v.videoTracks ? v.videoTracks.length + ' 条' : '1 条（浏览器已解码）'));
          lines.push('  音频轨: ' + audioTrackText(audioN));
          lines.push('');
          lines.push('【可选输出】');
          lines.push('  ' + formatSupportText());
          lines.push('  输出容器取决于浏览器，默认 WebM；MP4 仅部分浏览器支持。');
          lines.push('');
          lines.push('【默认区间】0 – ' + endDefault.toFixed(2) + ' 秒（整段）');
          lines.push('提示：转码按播放实时录制，2 分钟视频约需 2 分钟；期间请保持标签页在前台。');
          H.set(el, lines.join('\n'));
        }).catch(function (e) {
          if (seq !== loadSeq) return;
          releaseSource();
          H.set(el, '✗ ' + H.errText(e));
        });
      }
      fileBox.onchange = function () {
        try {
          if (busy) {
            H.set(el, '正在转码，不能更换文件：请等完成，或先点「取消」。');
            return;
          }
          var f = fileBox.files && fileBox.files[0];
          if (!f) return;
          loadFile(f);
        } catch (e) {
          H.set(el, '✗ ' + H.errText(e));
        }
      };

      function progressText(mime, W, Hh, fps, vbps, hasAudio, abps, start, end) {
        var expected = end - start;
        var cur = v.currentTime;
        var rel = Math.max(0, Math.min(expected, cur - start));
        var wall = runCtx && runCtx.t0 ? (performance.now() - runCtx.t0) / 1000 : 0;
        var pct = expected > 0 ? Math.min(100, Math.round(rel / expected * 100)) : 0;
        var lines = [];
        if (pendingNotes.length) lines.push('提示：' + pendingNotes.join('；'), '');
        lines.push('【转码中】');
        lines.push('  播放位置: ' + rel.toFixed(2) + ' / ' + expected.toFixed(2) + ' 秒（' + pct + '%）');
        lines.push('  已录时长: ' + wall.toFixed(2) + ' 秒（实时录制，预计还需 ' + Math.max(0, expected - wall).toFixed(2) + ' 秒）');
        lines.push('  区间: ' + start.toFixed(2) + ' – ' + end.toFixed(2) + ' 秒');
        lines.push('  输出: ' + mimeLabel(mime) + ' · ' + W + '×' + Hh + ' @ ' + fps + ' fps · ' + (vbps / 1000000).toFixed(2) + ' Mbps'
          + (hasAudio ? ' · 音频 ' + (abps / 1000) + ' kbps' : ' · 无音频'));
        lines.push('');
        lines.push('点「取消」可立即中止（不生成文件）。请保持本标签页在前台：切走或锁屏会让录制变慢，画布也拿不到新帧。');
        return lines.join('\n');
      }

      async function record(opts) {
        var start = opts.start, end = opts.end, W = opts.W, Hh = opts.Hh, fps = opts.fps;
        var vbps = opts.vbps, keepAudio = opts.keepAudio, abps = opts.abps, mime = opts.mime;
        var expected = end - start;
        var preStart = start > 0.05 ? Math.max(0, start - 0.75) : start;
        var needPre = preStart < start - 0.001;
        var canvas = null, ctx = null, cstream = null, combined = null, rec = null;
        var chunks = [], recError = null, stopped = false, stopReason = '';
        var resolveStop = null, stopPromise = null, safety = null;
        var monitor = null, drawTimer = null, rvfcId = null;
        var onTU = null, onEnded = null;
        var t0 = 0, wall = 0, audioAdded = 0;

        function draw() {
          if (!ctx || stopped) return;
          try { ctx.drawImage(v, 0, 0, W, Hh) } catch (e) { }
        }
        function cleanupPumps() {
          if (monitor) { clearInterval(monitor); monitor = null; }
          if (drawTimer) { clearInterval(drawTimer); drawTimer = null; }
          if (rvfcId != null && typeof v.cancelVideoFrameCallback === 'function') {
            try { v.cancelVideoFrameCallback(rvfcId) } catch (e) { }
          }
          rvfcId = null;
        }
        function requestStop(reason) {
          if (stopped) return;
          stopped = true;
          stopReason = reason || '';
          cleanupPumps();
          try { v.pause() } catch (e) { }
          try { if (rec && rec.state !== 'inactive') rec.stop() } catch (e) { }
          if (safety) clearTimeout(safety);
          safety = setTimeout(function () { if (resolveStop) resolveStop() }, 4000);
        }

        runCtx = { stop: requestStop, t0: 0 };
        try {
          try { v.pause() } catch (e) { }
          await seekTo(v, preStart);
          if (cancelled || stopped) return null;

          canvas = document.createElement('canvas');
          canvas.width = W;
          canvas.height = Hh;
          try {
            ctx = canvas.getContext('2d', { alpha: false });
          } catch (e) {
            ctx = null;
          }
          if (!ctx) throw new Error('浏览器创建不了 2D 画布（可能内存不足，或目标尺寸 ' + W + '×' + Hh + ' 太大）。下一步：换更小的缩放宽度再试');
          try { ctx.drawImage(v, 0, 0, W, Hh) } catch (e) { }
          if (typeof canvas.captureStream !== 'function') {
            throw new Error('这台浏览器不支持 canvas.captureStream，无法把画面交给 MediaRecorder。下一步：换 Chrome / Edge / Firefox 新版');
          }
          try {
            cstream = canvas.captureStream(fps);
          } catch (e) {
            throw new Error('画布取流失败：' + ((e && e.message) || e) + '。下一步：换更小的尺寸或更低的帧率');
          }
          if (!cstream.getVideoTracks().length) throw new Error('画布没有产生视频轨：这台浏览器的 captureStream 不可用。下一步：换 Chrome / Edge / Firefox 新版');
          var tracks = cstream.getVideoTracks().slice();

          if (keepAudio) {
            var at = ensureAudioProbe();
            for (var i = 0; i < at.length; i++) { tracks.push(at[i]); audioAdded++; }
          }
          combined = new MediaStream(tracks);
          var optsObj = { mimeType: mime, videoBitsPerSecond: vbps };
          if (keepAudio && audioAdded) optsObj.audioBitsPerSecond = abps;
          try {
            rec = new MediaRecorder(combined, optsObj);
          } catch (e) {
            throw new Error('MediaRecorder 不接受这个输出配置：' + ((e && e.message) || e)
              + '（容器 ' + mime + '，视频 ' + vbps + ' bps）。下一步：换一个输出格式或降低码率');
          }
          rec.ondataavailable = function (ev) {
            if (ev && ev.data && ev.data.size) chunks.push(ev.data);
          };
          stopPromise = new Promise(function (res) {
            resolveStop = res;
            rec.onstop = function () { res() };
            rec.onerror = function (ev) {
              recError = (ev && ev.error) || new Error('MediaRecorder 内部报错');
              requestStop('error');
              res();
            };
          });
          var startMonitor = function () {
            monitor = setInterval(function () {
              try {
                if (!document.body || !document.body.contains(el)) {
                  cancelled = true;
                  requestStop('detached');
                  return;
                }
                if (stopped) return;
                var now = performance.now();
                var w = (now - t0) / 1000;
                H.set(el, progressText(mime, W, Hh, fps, vbps, keepAudio && audioAdded > 0, abps, start, end));
                if (v.currentTime >= end - 0.02 || v.ended) {
                  requestStop('end');
                } else if (w > expected + 15) {
                  requestStop('timeout');
                }
              } catch (e) { }
            }, 100);
          };
          var startRecorder = function () {
            try {
              rec.start(500);
            } catch (e) {
              throw new Error('启动录制失败：' + ((e && e.message) || e) + '。下一步：换 WebM 格式，或换 Chrome / Edge / Firefox 新版');
            }
            t0 = performance.now();
            runCtx.t0 = t0;
            startMonitor();
          };

          drawTimer = setInterval(draw, Math.max(20, Math.round(1000 / fps)));

          if (typeof v.requestVideoFrameCallback === 'function') {
            var onFrame = function (now, meta) {
              rvfcId = null;
              if (stopped) return;
              draw();
              if (meta && typeof meta.mediaTime === 'number' && meta.mediaTime >= end - 0.01) {
                requestStop('end');
                return;
              }
              try { rvfcId = v.requestVideoFrameCallback(onFrame) } catch (e) { }
            };
            try { rvfcId = v.requestVideoFrameCallback(onFrame) } catch (e) { }
          }

          onTU = function () {
            if (!stopped && (v.currentTime >= end - 0.02 || v.ended)) requestStop('end');
          };
          onEnded = function () { requestStop('end') };
          v.addEventListener('timeupdate', onTU);
          v.addEventListener('ended', onEnded);

          if (!needPre) {
            startRecorder();
          } else {
            H.set(el, '正在从 ' + preStart.toFixed(2) + ' 秒预热解码，到 ' + start.toFixed(2) + ' 秒开始录制…（这段不进入输出）');
          }

          try {
            var p = v.play();
            if (p && typeof p.catch === 'function') {
              p.catch(function (e) {
                recError = new Error('视频无法开始播放：' + ((e && e.message) || e) + '。下一步：再点一次「开始转码」；若仍失败，检查浏览器是否允许静音自动播放');
                requestStop('play');
              });
            }
          } catch (e) {
            recError = new Error('视频无法开始播放：' + ((e && e.message) || e));
            requestStop('play');
          }

          if (needPre) {
            // 目标比起点提前 20 ms：宁可多录 1 帧，也不要因轮询间隔把开头切掉
            var reached = await waitUntilTime(v, Math.max(preStart, start - 0.02), 8000, function () {
              return stopped || cancelled || !document.body || !document.body.contains(el);
            });
            if (recError) throw recError;
            if (!reached || cancelled || stopped) return null;
            startRecorder();
          }

          await stopPromise;
          wall = (performance.now() - t0) / 1000;

          if (recError) throw recError;
          if (cancelled) {
            if (!detached(el)) H.set(el, '已取消，未生成文件。可以调整参数后重新点「开始转码」。');
            return null;
          }
          if (stopReason === 'timeout') {
            throw new Error('录制超时：已经等了 ' + wall.toFixed(1) + ' 秒还没到终点（预期 ' + expected.toFixed(2) + ' 秒）。'
              + '下一步：检查视频是否卡住/损坏，或把区间缩短后重试');
          }
          var blob = new Blob(chunks, { type: mime });
          if (!blob.size) {
            throw new Error('录制结果是 0 字节：浏览器没有写出任何数据。下一步：换一个输出格式（WebM VP8/VP9）、降低分辨率/帧率，或换 Chrome / Edge / Firefox 新版');
          }
          if (wall < 0.1) {
            throw new Error('录制时长异常：只录了 ' + wall.toFixed(2) + ' 秒。下一步：重新点一次「开始转码」');
          }
          if (expected >= 1 && wall < expected * 0.8) {
            throw new Error('录制时长异常：只录了 ' + wall.toFixed(2) + ' 秒，预期 ' + expected.toFixed(2) + ' 秒（视频可能在中途结束或解码卡住）。下一步：把区间改短，或先用系统播放器确认这段视频能正常播放');
          }
          return { blob: blob, wall: wall, audioAdded: audioAdded, mime: mime };
        } finally {
          cleanupPumps();
          if (safety) { clearTimeout(safety); safety = null; }
          if (onTU) v.removeEventListener('timeupdate', onTU);
          if (onEnded) v.removeEventListener('ended', onEnded);
          try { if (rec && rec.state !== 'inactive') rec.stop() } catch (e) { }
          // 只停画布视频轨；audioProbe 要留给下一次转码复用，停掉它后续就取不到声音了
          stopStream(cstream);
          try { v.pause() } catch (e) { }
          runCtx = null;
        }
      }

      async function run() {
        if (busy) throw new Error('正在转码：请等完成，或先点「取消」');
        if (!window.MediaRecorder) {
          throw new Error('当前浏览器没有 MediaRecorder，无法录制转码。下一步：用 Chrome / Edge / Firefox 新版；旧版 Safari 对 WebM 支持有限');
        }
        if (!srcFile) throw new Error('请先选择视频文件，并等它读出时长/分辨率');
        if (!(srcDuration > 0)) throw new Error('视频元数据还没有读完：请等界面显示时长后再点「开始转码」');
        if (!v.videoWidth || !v.videoHeight) {
          throw new Error('这段视频没有可用的画面轨（纯音频，或画面编码不受支持）。下一步：换 MP4(H.264) / WebM(VP8/VP9)');
        }
        var sRaw = String(startIn.value).trim();
        var eRaw = String(endIn.value).trim();
        if (!sRaw || !eRaw) throw new Error('起点和终点都不能为空：起点默认 0，终点默认视频时长');
        var start = Number(sRaw), end = Number(eRaw);
        if (!isFinite(start) || !isFinite(end)) throw new Error('起点/终点请填写数字（当前「' + sRaw + '」「' + eRaw + '」）');
        if (start < 0) throw new Error('起点不能为负（当前 ' + start + ' 秒）');
        pendingNotes = [];
        if (end > srcDuration) {
          end = Math.floor(srcDuration * 100) / 100;
          if (!(end > start)) end = srcDuration;
          endIn.value = String(end);
          pendingNotes.push('终点超出视频时长，已截断为 ' + end.toFixed(2) + ' 秒');
        }
        if (start >= srcDuration) {
          throw new Error('起点 ' + start + ' 秒已经不小于视频总长 ' + srcDuration.toFixed(2) + ' 秒。下一步：把起点调到 0 ~ ' + Math.max(0, srcDuration - 0.2).toFixed(2) + ' 秒');
        }
        if (start >= end) {
          throw new Error('起点必须小于终点（当前起点 ' + start + ' 秒、终点 ' + end + ' 秒）。下一步：把起点调小，或把终点调大');
        }
        if (end - start < 0.1) {
          throw new Error('区间只有 ' + (end - start).toFixed(2) + ' 秒，太短了（至少 0.1 秒）。下一步：把终点调大一些');
        }

        var mime = pickMime(fmtSel.value);
        if (!mime) {
          throw new Error('这台浏览器没有任何可用的输出格式：MediaRecorder 不支持 WebM，也不支持 MP4。下一步：换 Chrome / Edge / Firefox 新版');
        }
        var W, Hh;
        if (widthSel.value === 'src') {
          W = v.videoWidth;
          Hh = v.videoHeight;
        } else {
          W = Number(widthSel.value);
          Hh = Math.round(v.videoHeight * W / v.videoWidth);
        }
        W = even(W);
        Hh = even(Hh);
        if (W > 8192 || Hh > 8192) {
          throw new Error('目标尺寸 ' + W + '×' + Hh + ' 超出浏览器画布上限（8192）。下一步：选更小的缩放宽度');
        }
        var fps = fpsSel.value === 'src' ? 30 : Number(fpsSel.value);
        var vbps = Number(brSel.value);
        var keepAudio = !!audioCb.checked;
        var abps = Number(abSel.value) * 1000;
        var notes = pendingNotes.slice();

        resetResult();
        cancelled = false;
        setBusy(true);
        try {
          var res = await record({
            start: start, end: end, W: W, Hh: Hh, fps: fps,
            vbps: vbps, keepAudio: keepAudio, abps: abps, mime: mime
          });
          cancelBtn.style.display = 'none';
          if (!res) {
            if (!detached(el)) H.set(el, '已取消，未生成文件。可以调整参数后重新点「开始转码」。');
            return;
          }
          if (!detached(el)) H.set(el, '录制完成，正在检查输出文件的时长…');
          if (!res.blob || !res.blob.size) {
            throw new Error('录制结果是 0 字节：浏览器没有写出数据。下一步：换 WebM 格式或换浏览器再试');
          }

          var url = URL.createObjectURL(res.blob);
          var pd = 0;
          try {
            pd = await probeDuration(url);
          } catch (e) { pd = 0; }
          var expected = end - start;
          if (pd > 0 && expected >= 1 && pd < expected * 0.8) {
            try { URL.revokeObjectURL(url) } catch (e) { }
            throw new Error('输出时长异常：探测到 ' + pd.toFixed(2) + ' 秒，预期 ' + expected.toFixed(2) + ' 秒（不足预期的 80%）。下一步：换一个输出格式，或把区间改短后重试');
          }
          if (pd > 0 && pd > expected + 5) {
            try { URL.revokeObjectURL(url) } catch (e) { }
            throw new Error('输出时长异常：探测到 ' + pd.toFixed(2) + ' 秒，比预期 ' + expected.toFixed(2) + ' 秒多出太多。下一步：把区间改短后重试');
          }
          var dur = pd > 0 ? pd : res.wall;
          if (!(dur > 0)) {
            try { URL.revokeObjectURL(url) } catch (e) { }
            throw new Error('输出时长异常：读到 0 秒。下一步：换一个输出格式或换浏览器再试');
          }
          if (!pd) notes.push('浏览器没有给输出文件写时长元数据，下面的时长按录制实测（' + res.wall.toFixed(2) + ' 秒）显示');
          if (keepAudio && !res.audioAdded) notes.push('源视频没有可用音频轨（或浏览器无法从 <video> 取音频），输出是无声视频');
          if (!keepAudio) notes.push('按设置去掉了音频');

          resultBlob = res.blob;
          resultUrl = url;
          resultName = 'video-' + numTag(start) + '-' + numTag(end) + '-' + W + 'x' + Hh + '.' + mimeExt(mime);
          prev.src = url;
          prevWrap.style.display = '';
          dlBtn.disabled = false;

          var realKbps = res.blob.size * 8 / dur / 1000;
          var srcKbps = srcFile && srcFile.size && srcDuration > 0 ? srcFile.size * 8 / srcDuration / 1000 : 0;
          var lines = [];
          if (notes.length) lines.push('提示：' + notes.join('；'), '');
          lines.push('【完成】');
          lines.push('  区间: ' + start.toFixed(2) + ' – ' + end.toFixed(2) + ' 秒（' + expected.toFixed(2) + ' 秒）');
          lines.push('  输出分辨率: ' + W + ' × ' + Hh + ' px @ ' + fps + ' fps');
          lines.push('  输出格式: ' + mimeLabel(mime) + (keepAudio && res.audioAdded ? ' + Opus 音频' : '（无音频）'));
          lines.push('  目标视频码率: ' + (vbps / 1000000).toFixed(2) + ' Mbps' + (keepAudio && res.audioAdded ? ' / 音频 ' + (abps / 1000) + ' kbps' : ''));
          lines.push('  输出大小: ' + fmtSize(res.blob.size) + '（实际平均 ' + realKbps.toFixed(0) + ' kbps）');
          lines.push('  输出时长: ' + fmtSec(dur) + (pd ? '' : '（录制实测）'));
          if (srcKbps > 0) lines.push('  原文件: ' + fmtSize(srcFile.size) + ' · 平均 ' + srcKbps.toFixed(0) + ' kbps');
          lines.push('  文件名: ' + resultName);
          lines.push('');
          lines.push('这是重新编码，不是无损剪切：画质会有损失；体积是否变小取决于原视频码率与分辨率。');
          lines.push('预览在下方，点「下载结果」保存。');
          H.set(el, lines.join('\n'));
        } finally {
          setBusy(false);
        }
      }

      cancelBtn.onclick = function () {
        try {
          if (!busy) return;
          cancelled = true;
          if (runCtx && runCtx.stop) runCtx.stop('cancel');
          H.set(el, '正在取消…');
        } catch (e) {
          H.set(el, '✗ ' + H.errText(e));
        }
      };

      dlBtn.onclick = function () {
        try {
          if (!resultBlob) throw new Error('还没有可下载的结果：先完成一次转码');
          var u = URL.createObjectURL(resultBlob);
          var a = document.createElement('a');
          a.href = u;
          a.download = resultName || 'video.webm';
          a.style.display = 'none';
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
          setTimeout(function () { try { URL.revokeObjectURL(u) } catch (e) { } }, 3000);
        } catch (e) {
          H.set(el, '✗ ' + H.errText(e));
        }
      };

      H.bind(el, function () { return run() });

      window.addEventListener('pagehide', function () {
        try {
          loadSeq++;
          cancelled = true;
          if (runCtx && runCtx.stop) runCtx.stop('pagehide');
        } catch (e) { }
        resetResult();
        releaseSource();
      }, { once: true });
    }
  });
})();
