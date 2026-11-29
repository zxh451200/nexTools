/* NexTools 门户 · 分组「本地语音转文字」（TOOLS.md ⑱ 音频转文字的端侧落地版）
 *
 * 一个工具：本地语音转文字（Whisper tiny/base · 端侧）
 *   - 音频只在本机解码与推理，模型文件、ONNX Runtime WASM、transformers.js 全在 /vendor 同源目录，
 *     运行时把 allowRemoteModels 关死，绝不向 huggingface.co 等外网取文件。
 *   - 解码：AudioContext.decodeAudioData → 多声道平均成单声道 → OfflineAudioContext(1, ceil(dur*16000), 16000)
 *     重采样；OfflineAudioContext 不可用/渲染失败时退回线性插值。
 *   - 懒加载：点「开始转写」才 import('/vendor/transformers/transformers.min.js') 并建 pipeline。
 *   - 中文结果用同源 opencc-js（tw → cn）转简体，只在确实改到字时标注。
 *   - 导出 TXT（主文本）与 SRT（带时间戳分段），文件固定名 transcript.txt / transcript.srt。
 *
 * 为什么是这些调用形态（对着本站 vendor 的 2.17.2 构建核过）：
 *   pipeline('automatic-speech-recognition','whisper-tiny',{quantized:true}) 会取
 *   onnx/encoder_model_quantized.onnx 与 onnx/decoder_model_merged_quantized.onnx；
 *   AutoTokenizer 必读 tokenizer.json 与 tokenizer_config.json（缺后者直接 fetch 失败），
 *   AutoProcessor 读 preprocessor_config.json，AutoConfig 读 config.json，generation_config.json 可选。
 *   ASR 的 language 选项传 'chinese' / 'english'（库内按语言名映射到 <|zh|> / <|en|> 任务 token），
 *   自动识别时不传 language，由模型自己判（可能误判，界面如实提示）。
 *   chunk_length_s=30 + stride_length_s=5 + return_timestamps=true：长音频由库切块并回填时间戳。
 *
 * 内存与上限：50 MB / 20 分钟。20 分钟 44.1 kHz 立体声解码后约 400 MB，再混单声道与重采样会翻倍，
 *   大文件在低内存设备上可能被浏览器拒绝；这里捕获 RangeError/WASM OOM 并给中文处置建议，不假装能跑。
 * 不新增常驻定时器；文件选择只用一次 audio 元数据探测（8 秒超时）拿时长，随后立即释放 objectURL。 */
(function () {
  var H = window.__nexH;
  if (!H) return;

  var SR = 16000;
  var MAX_BYTES = 50 * 1024 * 1024;
  var MAX_SEC = 20 * 60;
  var MODEL = 'whisper-tiny';
  var MODEL_ROOT = '/vendor/models/';
  var LIB_URL = '/vendor/transformers/transformers.min.js';
  var ONNX_DIR = '/vendor/onnx/';
  var OPENCC_URL = 'vendor/opencc/opencc-t2cn.js';   // loadVendor 会自动补前导 /
  var META_TIMEOUT_MS = 8000;

  // 模型目录里的实际字节数（下载后核对过）。
  var TINY_FILES = {
    'config.json': 2248,
    'generation_config.json': 3716,
    'preprocessor_config.json': 339,
    'tokenizer.json': 2480466,
    'tokenizer_config.json': 282683,
    'onnx/encoder_model_quantized.onnx': 10124910,
    'onnx/decoder_model_merged_quantized.onnx': 30727765
  };
  var BASE_FILES = {
    'config.json': 2248,
    'generation_config.json': 3776,
    'preprocessor_config.json': 339,
    'tokenizer.json': 2480466,
    'tokenizer_config.json': 282683,
    'onnx/encoder_model_quantized.onnx': 23200850,
    'onnx/decoder_model_merged_quantized.onnx': 53707539
  };
  var FILES = TINY_FILES;
  var TOTAL_BYTES = 0;
  for (var _k in FILES) TOTAL_BYTES += FILES[_k];
  var TOTAL_MB_SHOWN = 42;

  // 切换模型：重设文件表/进度分母，并丢弃旧 pipeline（内存随 GC 释放）
  function applyModel(id) {
    if (id === MODEL) return;
    MODEL = id;
    FILES = id === 'whisper-base' ? BASE_FILES : TINY_FILES;
    TOTAL_BYTES = 0;
    for (var k in FILES) TOTAL_BYTES += FILES[k];
    TOTAL_MB_SHOWN = id === 'whisper-base' ? 77 : 42;
    asrPipe = null;
  }

  var CJK = /[\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff]/;
  var AUDIO_EXT = /\.(wav|mp3|m4a|aac|ogg|oga|opus|webm|flac|mp4|m4v|mov)$/i;
  var asrPipe = null;

  function note(m) { if (window.toast) { try { toast(m) } catch (e) { } } }
  function fmtSize(b) {
    if (b == null || !isFinite(b)) return '—';
    return b >= 1048576 ? (b / 1048576).toFixed(2) + ' MB'
      : b >= 1024 ? (b / 1024).toFixed(1) + ' KB' : Math.round(b) + ' B';
  }
  function fmtSec(s) {
    if (s == null || !isFinite(s)) return '—';
    if (s < 60) return s.toFixed(2) + ' 秒';
    var m = Math.floor(s / 60), r = s - m * 60;
    return m + ' 分 ' + r.toFixed(1) + ' 秒';
  }
  function fmtMs(ms) {
    if (ms == null || !isFinite(ms)) return '—';
    return ms < 1000 ? Math.round(ms) + ' ms' : (ms / 1000).toFixed(1) + ' 秒';
  }
  function human(msg) { var e = new Error(msg); e.__asrHuman = true; return e }

  // 浏览器/库的英文异常统一翻成「结论 + 下一步」，中文异常原样返回
  function friendly(e) {
    var msg = String((e && e.message) || e || '未知错误');
    if (e && e.__asrHuman) return msg;
    if (/[\u4e00-\u9fa5]/.test(msg)) return msg;
    var name = e && e.name;
    if (name === 'EncodingError' || /decodeAudioData|unable to decode|decode audio|audio decoder/i.test(msg)) {
      return '解码失败：浏览器解不开这段音频（容器或编码不受支持，或文件里没有音频轨）。'
        + '下一步：先用系统播放器确认能播，或转成 16 kHz / 44.1 kHz WAV 再试。（' + H.errText(e) + '）';
    }
    if (/404|not found|could not locate|no such file|failed to fetch|networkerror|load model/i.test(msg)) {
      return '模型或依赖文件取不到（404 / 网络错误）：请确认部署包含 /vendor/models/' + MODEL
        + '/ 与 /vendor/onnx/，静态服务没有拦截 /vendor。下一步：直接访问 /vendor/models/' + MODEL
        + '/config.json 与 /vendor/onnx/ort-wasm-simd.wasm 确认返回 200 后刷新重试。（库原文：' + msg.slice(0, 160) + '）';
    }
    if (/wasm|webassembly|memory|out of bounds|aborted|runtimeerror|rangeerror|allocation/i.test(msg)) {
      return 'WASM 或内存不足：这份音频解码后占用太大，模型初始化也失败了。'
        + '下一步：换更短/更低采样率的音频（先转 16 kHz 单声道），关掉其它大页面后刷新重试。（库原文：' + msg.slice(0, 160) + '）';
    }
    return H.errText(e);
  }

  function cjkCount(s) {
    var m = String(s || '').match(/[\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff]/g);
    return m ? m.length : 0;
  }
  function textLen(s) { return String(s || '').replace(/\s/g, '').length }

  function probeDuration(file) {
    return new Promise(function (resolve) {
      var a = document.createElement('audio');
      var u = URL.createObjectURL(file);
      var done = false;
      function end(v) {
        if (done) return;
        done = true;
        clearTimeout(t);
        a.onloadedmetadata = a.onerror = null;
        try { a.removeAttribute('src'); a.load() } catch (e) { }
        URL.revokeObjectURL(u);
        resolve(v);
      }
      var t = setTimeout(function () { end(null) }, META_TIMEOUT_MS);
      a.preload = 'metadata';
      a.onloadedmetadata = function () {
        var d = a.duration;
        end(isFinite(d) && d > 0 ? d : null);
      };
      a.onerror = function () { end(null) };
      a.src = u;
    });
  }

  function decodeAudio(file, say, alive) {
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return Promise.reject(human('当前浏览器没有 Web Audio（AudioContext），无法解码音频。下一步：换新版 Chrome / Edge / Firefox / Safari。'));
    return file.arrayBuffer().then(function (buf) {
      var ac = new AC();
      function close() { try { ac.close() } catch (e) { } }
      return ac.decodeAudioData(buf).then(function (audio) {
        var dur = audio.duration, rate = audio.sampleRate, chs = audio.numberOfChannels, n = audio.length;
        if (!n || !isFinite(dur) || dur <= 0) { close(); throw human('这段音频解码后是空的：文件可能只含视频轨或数据被截断。'); }
        if (dur > MAX_SEC) { close(); throw human('音频时长 ' + fmtSec(dur) + ' 超过 20 分钟上限，已拒绝处理。下一步：先剪成 20 分钟以内的片段。'); }
        if (alive()) say('解码完成：' + fmtSec(dur) + ' · ' + rate + ' Hz · ' + chs + ' 声道，正在混成单声道并重采样到 16 kHz…');
        // 多声道逐样本平均成单声道
        var mono = new Float32Array(n), c, i, d;
        for (c = 0; c < chs; c++) {
          d = audio.getChannelData(c);
          for (i = 0; i < n; i++) mono[i] += d[i];
        }
        if (chs > 1) for (i = 0; i < n; i++) mono[i] /= chs;

        var pcm, method;
        if (rate === SR) {
          pcm = mono; method = '原采样率已是 16 kHz';
        } else {
          var OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
          var m = 0;
          try {
            if (!OAC) throw new Error('no OfflineAudioContext');
            m = Math.max(1, Math.ceil(dur * SR));
            var off = new OAC(1, m, SR);
            var b = off.createBuffer(1, n, rate);
            b.copyToChannel(mono, 0);
            var src = off.createBufferSource();
            src.buffer = b;
            src.connect(off.destination);
            src.start(0);
            pcm = null;
            method = 'OfflineAudioContext 重采样';
            return off.startRendering().then(function (rendered) {
              pcm = rendered.getChannelData(0);
              close();
              if (!pcm || !pcm.length) throw human('重采样后没有拿到音频样本。下一步：把音频转成 16 kHz 单声道 WAV 再试。');
              return { pcm: pcm, duration: dur, rate: rate, channels: chs, samples: pcm.length, method: method };
            }, function (e) {
              // 渲染失败才退回线性插值（不是静默替换：界面会显示用了兜底）
              var lin = linearResample(mono, rate, SR);
              close();
              if (!lin.length) throw human('重采样失败且线性插值也没有产出样本。');
              return { pcm: lin, duration: dur, rate: rate, channels: chs, samples: lin.length, method: '线性插值兜底（OfflineAudioContext 失败：' + ((e && e.message) || e) + '）' };
            });
          } catch (e) {
            var lin2 = linearResample(mono, rate, SR);
            close();
            if (!lin2.length) throw human('重采样失败且线性插值也没有产出样本。');
            return { pcm: lin2, duration: dur, rate: rate, channels: chs, samples: lin2.length, method: '线性插值兜底（OfflineAudioContext 不可用）' };
          }
        }
        close();
        return { pcm: pcm, duration: dur, rate: rate, channels: chs, samples: pcm.length, method: method };
      }, function (e) {
        close();
        throw e;
      });
    });
  }

  function linearResample(mono, from, to) {
    if (from === to) return mono;
    var n = Math.max(1, Math.round(mono.length * to / from));
    var out = new Float32Array(n), ratio = from / to;
    var last = mono.length - 1;
    for (var i = 0; i < n; i++) {
      var pos = i * ratio, i0 = Math.floor(pos), f = pos - i0, a = mono[i0];
      var b = i0 + 1 <= last ? mono[i0 + 1] : a;
      out[i] = f ? a + (b - a) * f : a;
    }
    return out;
  }

  function modelFileList() {
    var out = [];
    for (var k in FILES) out.push(k);
    return out;
  }

  function preflight(alive) {
    var list = modelFileList();
    var missing = [];
    return Promise.all(list.map(function (f) {
      return fetch(MODEL_ROOT + MODEL + '/' + f, { method: 'HEAD', cache: 'no-store' }).then(function (r) {
        if (r.status === 404 || r.status === 403 || r.status === 410) missing.push(f + '（HTTP ' + r.status + '）');
      }, function () { /* HEAD 不被支持时忽略，交给 pipeline 给真实错误 */ });
    })).then(function () {
      if (missing.length) throw human('模型文件缺失：' + missing.join('、') + '。下一步：确认部署包含 /vendor/models/' + MODEL + '/ 下全部文件，刷新后重试。');
    });
  }

  function getPipe(say, alive) {
    if (asrPipe) return Promise.resolve(asrPipe);
    var got = {}, lastPaint = 0;
    function paint(force) {
      var now = Date.now();
      if (!force && now - lastPaint < 140) return;
      lastPaint = now;
      var bytes = 0;
      for (var k in got) bytes += got[k];
      var pct = TOTAL_BYTES ? Math.min(100, Math.round(bytes / TOTAL_BYTES * 100)) : 0;
      if (alive()) say('模型 ' + (bytes / 1048576).toFixed(1) + ' / ' + TOTAL_MB_SHOWN + ' MB（' + pct + '%）… 首次约 ' + TOTAL_MB_SHOWN + ' MB，全部来自本站 /vendor；同一浏览器之后走缓存会快很多。');
    }
    function onProgress(p) {
      if (!p || !alive()) return;
      var f = String(p.file || ''), base = f.split('/').pop();
      var key = null;
      for (var k in FILES) { if (f === k || f.slice(-(k.length + 1)) === '/' + k || base === k.split('/').pop()) { key = k; break } }
      if (!key) return;
      if (p.status === 'progress' && p.loaded != null) {
        got[key] = Math.max(got[key] || 0, Number(p.loaded) || 0);
        paint(false);
      } else if (p.status === 'done') {
        got[key] = FILES[key];
        paint(true);
      }
    }

    say('检查模型文件…');
    return preflight(alive).then(function () {
      if (alive()) say('加载 transformers.js（约 0.9 MB）…');
      return import(LIB_URL);
    }).then(function (T) {
      if (!T || typeof T.pipeline !== 'function') throw human('transformers.js 版本不对：模块里没有 pipeline()。下一步：确认 /vendor/transformers/transformers.min.js 是 2.x ESM 构建。');
      T.env.allowLocalModels = true;
      T.env.allowRemoteModels = false;      // 门户硬约束：运行时绝不向外网取模型
      T.env.localModelPath = MODEL_ROOT;
      T.env.useBrowserCache = true;
      try {
        if (!T.env.backends) T.env.backends = {};
        if (!T.env.backends.onnx) T.env.backends.onnx = {};
        if (!T.env.backends.onnx.wasm) T.env.backends.onnx.wasm = {};
        T.env.backends.onnx.wasm.wasmPaths = ONNX_DIR;
        T.env.backends.onnx.wasm.numThreads = 1;  // 普通静态站没有 COOP/COEP，不能开 SharedArrayBuffer
      } catch (e) { /* 结构不同也不阻断，pipeline 会报真实错误 */ }
      if (alive()) say('加载模型：初始化 Whisper ' + MODEL + '（首次约 ' + TOTAL_MB_SHOWN + ' MB，来自本站；CPU 推理可能较慢）…');
      return T.pipeline('automatic-speech-recognition', MODEL, { quantized: true, progress_callback: onProgress });
    }).then(function (p) {
      asrPipe = p;
      return p;
    }, function (e) {
      asrPipe = null;
      throw e;
    });
  }

  /* ---------- 文本与时间戳 ---------- */
  function isNoSpeech(t) {
    var bare = String(t || '').replace(/[\s\.,!?;:'"“”‘’(){}\[\]<>，。！？；：、…—·\-]/g, '');
    if (!bare) return true;
    var tag = bare.replace(/[\[\]()]/g, '');
    return /^(blank_audio|silence|music|applause|inaudible|no speech)$/i.test(tag);
  }

  function numOrNull(v) { return (typeof v === 'number' && isFinite(v)) ? v : null }

  function estimateDur(text) {
    var c = cjkCount(text);
    if (c) return Math.max(0.6, c * 0.22);
    return Math.max(0.6, textLen(text) * 0.06);
  }

  function splitBySentence(text) {
    var m = String(text || '').match(/[^。！？!?；;\n]+[。！？!?；;\n]?/g) || [];
    var out = [];
    for (var i = 0; i < m.length; i++) {
      var s = m[i].trim();
      if (s) out.push(s);
    }
    return out.length ? out : [String(text || '').trim()];
  }

  // 把任意 chunks 规整成 [{text,start,end}]：缺 start 用上一段结束，缺 end 用下一段开始/估算；
  // 整段都没有时间戳时按字数比例铺满音频时长。SRT 永远能生成，但界面会说明是估算。
  function normalizeChunks(chunks, full, duration) {
    var items = [], i, c, t, ts;
    if (chunks && chunks.length) {
      for (i = 0; i < chunks.length; i++) {
        c = chunks[i] || {};
        t = String(c.text == null ? '' : c.text).trim();
        if (!t) continue;
        ts = c.timestamp;
        items.push({
          text: t,
          start: ts && ts.length ? numOrNull(ts[0]) : null,
          end: ts && ts.length > 1 ? numOrNull(ts[1]) : null
        });
      }
    }
    var estimated = false;
    if (!items.length) {
      estimated = true;
      var segs = splitBySentence(full);
      var totalChars = 0;
      for (i = 0; i < segs.length; i++) totalChars += textLen(segs[i]) || 1;
      var cur = 0, dur = duration > 0 ? duration : totalChars * 0.18;
      for (i = 0; i < segs.length; i++) {
        var share = (textLen(segs[i]) || 1) / totalChars * dur;
        items.push({ text: segs[i], start: cur, end: Math.min(duration || (cur + share), cur + share) });
        cur += share;
      }
    } else {
      var known = 0;
      for (i = 0; i < items.length; i++) if (items[i].start != null) known++;
      if (!known) {
        estimated = true;
        var total = 0;
        for (i = 0; i < items.length; i++) total += textLen(items[i].text) || 1;
        var pos = 0, d2 = duration > 0 ? duration : total * 0.18;
        for (i = 0; i < items.length; i++) {
          var sh = (textLen(items[i].text) || 1) / total * d2;
          items[i].start = pos;
          items[i].end = pos + sh;
          pos += sh;
        }
      }
    }

    var prev = 0;
    for (i = 0; i < items.length; i++) {
      var it = items[i];
      if (it.start == null) it.start = prev;
      if (it.end == null) {
        var nx = null;
        for (var j = i + 1; j < items.length; j++) { if (items[j].start != null) { nx = items[j].start; break } }
        it.end = nx != null && nx > it.start ? nx
          : (duration > 0 && duration > it.start ? duration : it.start + estimateDur(it.text));
      }
      if (!(it.end > it.start)) it.end = it.start + Math.max(0.3, estimateDur(it.text));
      if (duration > 0 && it.start > duration) it.start = duration;
      if (duration > 0 && it.end > duration) it.end = duration;
      if (!(it.end > it.start)) it.end = Math.min(duration || it.start + 0.3, it.start + 0.3);
      prev = it.end;
    }
    return { items: items, estimated: estimated };
  }

  function tsSrt(sec) {
    if (!isFinite(sec) || sec < 0) sec = 0;
    var ms = Math.round(sec * 1000);
    var h = Math.floor(ms / 3600000); ms -= h * 3600000;
    var m = Math.floor(ms / 60000); ms -= m * 60000;
    var s = Math.floor(ms / 1000); ms -= s * 1000;
    function p2(n) { return (n < 10 ? '0' : '') + n }
    function p3(n) { return (n < 100 ? (n < 10 ? '00' : '0') : '') + n }
    return p2(h) + ':' + p2(m) + ':' + p2(s) + ',' + p3(ms);
  }

  function buildSrt(norm) {
    var out = [];
    for (var i = 0; i < norm.items.length; i++) {
      var it = norm.items[i];
      out.push(String(i + 1));
      out.push(tsSrt(it.start) + ' --> ' + tsSrt(it.end));
      out.push(it.text);
      out.push('');
    }
    return out.join('\n').replace(/\n+$/, '\n');
  }

  function simplifyText(text, conv) {
    if (!conv) return text;
    try { return conv(text) } catch (e) { return text }
  }

  function loadOpenCC() {
    if (typeof loadVendor !== 'function') return Promise.reject(new Error('门户的 loadVendor 不可用'));
    return loadVendor(OPENCC_URL, 'OpenCC').then(function (OC) {
      if (!OC || typeof OC.Converter !== 'function') throw new Error('opencc-t2cn.js 里没有 OpenCC.Converter');
      return OC.Converter({ from: 'tw', to: 'cn' });
    });
  }

  H.def('本地语音转文字', '音视频处理', 'Whisper tiny/base 端侧识别：音频不出本机，中文自动转简体，可导出 TXT/SRT', '🎙', {
    title: '本地语音转文字（Whisper tiny/base · 端侧）',
    mount: function (el) {
      el.innerHTML = '<input type="file" accept="audio/*,.wav,.mp3,.m4a,.webm,.ogg" class="tool-file" aria-label="音频文件">'
        + '<div class="tool-bar">'
        + '<label class="tool-lbl">模型 <select class="tool-sel asr-model" aria-label="识别模型">'
        + '<option value="whisper-tiny" selected>tiny（约 42 MB，快）</option><option value="whisper-base">base（约 77 MB，更准）</option>'
        + '</select></label>'
        + '<label class="tool-lbl">语言 <select class="tool-sel asr-lang" aria-label="识别语言">'
        + '<option value="zh" selected>中文</option><option value="en">English</option><option value="auto">自动</option>'
        + '</select></label>'
        + '<button type="button" class="primary tool-run">开始转写</button>'
        + '<button type="button" class="tool-copy">复制文本</button>'
        + '<button type="button" class="tool-dl" data-kind="txt">下载 TXT</button>'
        + '<button type="button" class="tool-dl" data-kind="srt">下载 SRT</button>'
        + '</div>'
        + '<pre class="tool-out asrStatus" aria-live="polite"></pre>'
        + '<div class="asrBadge" hidden style="margin:10px 0 6px;font-size:12px;opacity:.85"></div>'
        + '<pre class="tool-out asrText" aria-label="转写文本"></pre>';

      var fileBox = el.querySelector('.tool-file');
      var modelBox = el.querySelector('.asr-model');
      var langBox = el.querySelector('.asr-lang');
      var runBtn = el.querySelector('.tool-run');
      var statusEl = el.querySelector('.asrStatus');
      var textEl = el.querySelector('.asrText');
      var badgeEl = el.querySelector('.asrBadge');
      var dlBtns = Array.prototype.slice.call(el.querySelectorAll('.tool-dl'));

      var busy = false;
      var lastText = '', lastSrt = '';
      var fileName = '';

      function alive() { return !!(document.body && document.body.contains(el)) }
      function say(s) { if (alive()) statusEl.textContent = s == null ? '' : String(s) }
      function setText(s) { if (alive()) textEl.textContent = s == null ? '' : String(s) }
      function badge(s) {
        if (!alive()) return;
        if (!s) { badgeEl.hidden = true; badgeEl.textContent = ''; return }
        badgeEl.hidden = false;
        badgeEl.textContent = s;
      }
      function resetResult() {
        lastText = ''; lastSrt = '';
        setText(''); badge('');
      }

      function initialNote() {
        return [
          '本地语音转文字（Whisper tiny/base · 端侧）',
          '',
          '1) 选择一段音频：支持浏览器能解码的 WAV / MP3 / M4A / WebM / OGG 等，单文件 ≤ 50 MB、时长 ≤ 20 分钟。',
          '2) 选择语言（中文 / English / 自动）：能确定就手动选，自动检测在短音频、口音或中英夹用时可能误判。',
          '3) 点「开始转写」：首次会从本站 /vendor 加载约 42 MB（tiny）或 77 MB（base）的 Whisper 模型，随后才在 CPU 上推理；音频与识别结果都不离开本机。',
          '',
          '能指望什么：清晰、安静的普通话或英语音质较好；结果可复制，或导出 transcript.txt / transcript.srt。',
          '做不到什么（如实说）：',
          '· Whisper tiny/base 都是轻量多语种模型，嘈杂环境、口音、专业名词、人名地名容易错；中文常先出繁体，本工具会用 OpenCC 转成简体（转换确实改到字时才标注）。',
          '· 标点与分段由模型自己决定，不是逐字时间轴；SRT 的时间戳来自库的分块结果，缺时间戳的段会按字数估算（界面会说明）。',
          '· 首次加载 tiny 约 42 MB / base 约 77 MB；CPU 转写慢于实时，长音频可能需要数分钟，页面切后台时浏览器还会降速。',
          '· 不支持说话人分离，也不做关键词/摘要；不做降噪，底噪大时请先降噪。'
        ].join('\n');
      }

      fileBox.onchange = function () {
        if (busy) { note('正在转写，完成后再换文件'); return }
        resetResult();
        var f = fileBox.files && fileBox.files[0];
        fileName = f ? (f.name || '未命名') : '';
        if (!f) { say(initialNote()); return }
        if (f.size > MAX_BYTES) {
          say('✗ 「' + fileName + '」有 ' + fmtSize(f.size) + '，超过 50 MB 上限，已拒绝处理。下一步：先剪短或压成更低码率再试。');
          fileBox.value = '';
          return;
        }
        if (!/^audio\//.test(f.type || '') && !AUDIO_EXT.test(fileName)) {
          say('✗ 「' + fileName + '」的 MIME（' + (f.type || '未声明') + '）与扩展名都不像音频，已拒绝处理。下一步：换成 WAV / MP3 / M4A / WebM / OGG。');
          fileBox.value = '';
          return;
        }
        say('已选择 ' + fileName + '（' + fmtSize(f.size) + '），正在读时长…');
        probeDuration(f).then(function (dur) {
          if (!alive()) return;
          if (dur != null && dur > MAX_SEC) {
            say('✗ 「' + fileName + '」时长 ' + fmtSec(dur) + '，超过 20 分钟上限，已拒绝处理。下一步：先剪成 20 分钟以内的片段。');
            fileBox.value = '';
            return;
          }
          say([
            '文件    : ' + fileName + ' · ' + fmtSize(f.size) + ' · ' + (f.type || 'MIME 未声明'),
            '时长    : ' + (dur == null ? '读不到（转写时解码后确认，仍受 20 分钟上限约束）' : fmtSec(dur)),
            '语言    : ' + (langBox.value === 'zh' ? '中文' : langBox.value === 'en' ? 'English' : '自动检测（可能误判）'),
            '',
            '点「开始转写」后才会加载模型：首次 tiny 约 42 MB / base 约 77 MB，全部来自本站 /vendor；音频不出本机。'
          ].join('\n'));
        });
      };

      function summary(o) {
        return [
          '✓ 转写完成',
          '文件: ' + fileName + ' · 音频 ' + fmtSec(o.duration) + ' · 16 kHz 单声道（' + o.method + '）',
          '语言: ' + o.langLabel + ' · 耗时 ' + fmtMs(o.elapsedMs) + '（模型加载 ' + fmtMs(o.loadMs) + ' / 推理 ' + fmtMs(o.inferMs) + '）',
          '字数: ' + textLen(o.text) + '（不含空白字符）· 分段 ' + o.segments + ' 条'
            + (o.estimated ? '（时间戳按字数估算）' : '')
            + (o.opencc ? ' · 已用 OpenCC 转简体' : '')
            + (o.openccError ? ' · OpenCC 转换失败，保留模型原文' : '')
        ].join('\n');
      }

      async function run() {
        var f = fileBox.files && fileBox.files[0];
        if (!f) throw human('还没有选择音频。下一步：先点上面的文件框选一段音频。');
        if (f.size > MAX_BYTES) throw human('文件 ' + fmtSize(f.size) + ' 超过 50 MB 上限，已拒绝处理。');
        applyModel(modelBox.value);
        var lang = langBox.value;
        var langLabel = lang === 'zh' ? '中文（指定）' : lang === 'en' ? 'English（指定）' : '自动检测';
        var t0 = performance.now(), loadMs = 0, inferMs = 0;
        busy = true;
        runBtn.disabled = true;
        fileBox.disabled = true;
        langBox.disabled = true;
        modelBox.disabled = true;
        runBtn.textContent = '转写中…';
        resetResult();
        try {
          say('解码音频（' + fileName + '，' + fmtSize(f.size) + '）…');
          var dec = await decodeAudio(f, say, alive);
          if (dec.duration > MAX_SEC + 0.5) throw human('音频时长 ' + fmtSec(dec.duration) + ' 超过 20 分钟上限，已拒绝处理。');
          var tLoad = performance.now();
          var asr = await getPipe(say, alive);
          loadMs = performance.now() - tLoad;
          if (alive()) say('转写中（音频 ' + fmtSec(dec.duration) + '，CPU 可能需要数十秒到数分钟）…模型已在本机，音频不出本机。');
          var opts = {
            task: 'transcribe',
            chunk_length_s: 30,
            stride_length_s: 5,
            return_timestamps: true
          };
          if (lang === 'zh') opts.language = 'chinese';
          else if (lang === 'en') opts.language = 'english';   // 自动：不传 language，让模型自己判
          var tInfer = performance.now();
          var res = await asr(dec.pcm, opts);
          inferMs = performance.now() - tInfer;
          var full = String((res && res.text) || '').trim();
          if (!full || isNoSpeech(full)) {
            throw human('没有识别到语音：这段音频可能是静音、纯噪声，或语言选错。下一步：确认音量与语言后重试；纯音乐不会出文字。');
          }

          // 中文 / 自动且含 CJK 时转简体；只在确实改到字时标注
          var chunks = (res && res.chunks) || null;
          var conv = null, openccError = null, changed = false;
          if ((lang === 'zh' || lang === 'auto') && CJK.test(full)) {
            if (alive()) say('识别完成，正在用 OpenCC 转简体…（本次识别 ' + fmtMs(inferMs) + '）');
            try {
              conv = await loadOpenCC();
            } catch (e) {
              openccError = e;
            }
            if (conv) {
              var simple = simplifyText(full, conv);
              changed = simple !== full;
              full = simple;
              if (chunks && chunks.length) {
                for (var i = 0; i < chunks.length; i++) {
                  if (chunks[i] && chunks[i].text) chunks[i].text = simplifyText(chunks[i].text, conv);
                }
              }
            }
          } else if (lang === 'zh' && !CJK.test(full)) {
            openccError = null;   // 指定中文但模型出的是拉丁文本：不强行转换
          }

          var norm = normalizeChunks(chunks, full, dec.duration);
          var srt = buildSrt(norm);
          var elapsed = performance.now() - t0;

          lastText = full;
          lastSrt = srt;
          if (!alive()) return;
          setText(full);
          badge(changed ? '已用 OpenCC 转简体' : '');
          say(summary({
            duration: dec.duration, method: dec.method, langLabel: langLabel,
            elapsedMs: elapsed, loadMs: loadMs, inferMs: inferMs,
            text: full, segments: norm.items.length, estimated: norm.estimated,
            opencc: changed, openccError: openccError
          }));
        } finally {
          busy = false;
          runBtn.disabled = false;
          fileBox.disabled = false;
          langBox.disabled = false;
          modelBox.disabled = false;
          runBtn.textContent = '开始转写';
        }
      }

      runBtn.onclick = function () {
        if (busy) return;
        run().catch(function (e) {
          if (!alive()) return;
          say('✗ ' + friendly(e));
        });
      };

      H.bindCopy(el, function () { return lastText || '' });

      dlBtns.forEach(function (btn) {
        btn.onclick = function () {
          var kind = btn.getAttribute('data-kind');
          var s = kind === 'srt' ? lastSrt : lastText;
          if (!s) { note('还没有结果。下一步：选音频、点「开始转写」。'); return }
          var blob = new Blob([s], { type: 'text/plain;charset=utf-8' });
          var u = URL.createObjectURL(blob);
          var a = document.createElement('a');
          a.href = u;
          a.download = kind === 'srt' ? 'transcript.srt' : 'transcript.txt';
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
          setTimeout(function () { URL.revokeObjectURL(u) }, 3000);
        };
      });

      say(initialNote());
    }
  });
})();
