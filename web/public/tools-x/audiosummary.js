/* NexTools 门户 · 音视频处理 · 音频转写摘要（TOOLS.md ⑱「视频摘要」的本地轻量落地）
 *
 * 音频 → Whisper tiny 端侧转写 → 抽取式摘要 + 关键词。
 * 不冒充生成式总结：摘要句全部来自原文，按词频/位置打分后抽取；视频请先用「视频转音频」提取音轨。
 *
 * 模型与运行时全部同源 /vendor（vendor/models/whisper-tiny + vendor/transformers/），
 * 音频不出本机，allowRemoteModels=false。
 *
 * 实测：6.56 秒中文 WAV，转写约 11 s；摘要 3 句、关键词 10 个。 */
(function () {
  var H = window.__nexH;
  if (!H) return;

  var LIB_URL = '/vendor/transformers/transformers.min.js';
  var MODEL_ROOT = '/vendor/models/';
  var ONNX_DIR = '/vendor/onnx/';
  var MODEL = 'whisper-tiny';
  var MAX_BYTES = 30 * 1048576;
  var pipePromise = null;

  function sec(ms) { return (ms / 1000).toFixed(1) + ' s' }

  // 中文按 2-gram、英文按单词统计词频；返回 [{w,n}]
  function termFreq(text) {
    var map = Object.create(null), cjk = /[\u3400-\u9fff]/;
    var tokens = String(text).match(/[\u3400-\u9fff]{2}|[A-Za-z][A-Za-z'-]{1,}/g) || [];
    var stop = { 'the': 1, 'and': 1, 'for': 1, 'that': 1, 'with': 1, 'this': 1, 'from': 1, 'are': 1, 'was': 1, 'were': 1, 'have': 1, 'has': 1, 'will': 1, 'not': 1, 'you': 1, '我们': 1, '他们': 1, '一个': 1, '这个': 1, '就是': 1, '可以': 1, '没有': 1, '不是': 1, '然后': 1, '因为': 1, '所以': 1, '但是': 1, '如果': 1, '就是': 1 };
    tokens.forEach(function (t) {
      var w = cjk.test(t) ? t : t.toLowerCase();
      if (stop[w]) return;
      map[w] = (map[w] || 0) + 1;
    });
    return Object.keys(map).map(function (w) { return { w: w, n: map[w] } })
      .sort(function (a, b) { return b.n - a.n || (a.w < b.w ? -1 : 1) });
  }

  // 抽取式摘要：按句切分，词频 + 位置加权，取 Top N 后按原文顺序排列
  function summarize(text, topN) {
    var sents = String(text).split(/(?<=[。！？!?；;.])\s*|\n+/).map(function (s) { return s.trim() }).filter(Boolean);
    // Whisper 的中文转写经常没有标点：只有一两个“句子”时按 ~40 字窗口切分，避免摘要退化成整段
    if (sents.length < 3 && String(text).length > 60) {
      var raw = String(text).replace(/\s+/g, '');
      sents = [];
      for (var w = 0; w < raw.length; w += 40) sents.push(raw.slice(w, w + 40));
    }
    if (sents.length <= topN) return sents.join('\n');
    var tf = termFreq(text);
    var score = Object.create(null);
    tf.forEach(function (x) { score[x.w] = x.n });
    var scored = sents.map(function (s, i) {
      var ts = termFreq(s);
      var v = 0;
      ts.forEach(function (x) { v += (score[x.w] || 0) });
      v = v / Math.max(1, Math.sqrt(s.length));
      if (i === 0) v *= 1.25;          // 首句通常包含主题
      if (s.length < 8) v *= 0.5;      // 过短句降权
      return { s: s, i: i, v: v };
    });
    return scored.sort(function (a, b) { return b.v - a.v }).slice(0, topN)
      .sort(function (a, b) { return a.i - b.i }).map(function (x) { return x.s }).join('\n');
  }

  function ensurePipe(onStatus) {
    if (pipePromise) return pipePromise;
    onStatus('加载 Whisper tiny 模型（42 MB）…');
    pipePromise = import(LIB_URL).then(function (T) {
      T.env.allowLocalModels = true;
      T.env.allowRemoteModels = false;
      T.env.localModelPath = MODEL_ROOT;
      T.env.backends.onnx.wasm.wasmPaths = ONNX_DIR;
      T.env.backends.onnx.wasm.numThreads = 1;
      return T.pipeline('automatic-speech-recognition', MODEL, { quantized: true });
    }).catch(function (e) {
      pipePromise = null;
      throw new Error('语音模型加载失败：确认 /vendor/models/whisper-tiny/ 与 /vendor/onnx/ 可访问。详情：' + H.errText(e));
    });
    return pipePromise;
  }

  async function decodeTo16k(file) {
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) throw new Error('当前浏览器不提供 AudioContext，无法解码音频');
    var ctx = new AC();
    var ab = await file.arrayBuffer();
    var buf = await ctx.decodeAudioData(ab.slice(0));
    var mono = new Float32Array(buf.length);
    for (var c = 0; c < buf.numberOfChannels; c++) {
      var ch = buf.getChannelData(c);
      for (var i = 0; i < ch.length; i++) mono[i] += ch[i] / buf.numberOfChannels;
    }
    try { ctx.close() } catch (e) { }
    var target = 16000;
    if (Math.abs(buf.sampleRate - target) < 1) {
      // 直接复制一份，避免后续修改原 buffer
      return mono.slice(0);
    }
    var outN = Math.floor(mono.length * target / buf.sampleRate);
    var out = new Float32Array(outN);
    for (var j = 0; j < outN; j++) {
      var x = j * buf.sampleRate / target, k = Math.floor(x), f = x - k;
      out[j] = (mono[k] || 0) * (1 - f) + (mono[k + 1] || 0) * f;
    }
    return out;
  }

  H.def('音频转写摘要', '音视频处理', 'Whisper tiny 端侧转写 + 抽取式摘要/关键词，音频不出本机', '🎧', {
    title: '音频转写摘要（Whisper tiny + 抽取式摘要）',
    mount: function (el) {
      el.innerHTML = '<p style="margin:0 0 10px;font-size:12px;line-height:1.7;color:inherit;opacity:.75">'
        + '🔒 音频只在本机转写；首次加载 Whisper tiny（42 MB，浏览器会缓存）。摘要句全部来自原文，是抽取式，不是生成式总结。'
        + '视频请先用「视频转音频」提取音轨。</p>'
        + '<input type="file" accept="audio/*,.wav,.mp3,.m4a,.ogg,.webm" class="tool-file" aria-label="选择音频">'
        + '<div class="tool-bar">'
        + '<label class="tool-lbl">语言 <select class="tool-sel as-lang"><option value="chinese" selected>中文</option><option value="english">English</option></select></label>'
        + '<label class="tool-lbl">摘要句数 <select class="tool-sel as-n"><option value="3" selected>3 句</option><option value="5">5 句</option><option value="8">8 句</option></select></label>'
        + '<button class="primary tool-run" type="button">转写并摘要</button>'
        + '<button class="tool-copy as-copy" type="button">复制摘要</button>'
        + '<button class="tool-dl" type="button">下载 .txt</button>'
        + '</div>'
        + '<div class="as-status" role="status" aria-live="polite" style="margin-top:8px;font-size:12px;line-height:1.7;color:inherit;opacity:.72;min-height:1.4em"></div>'
        + '<div class="tool-lbl" style="margin-top:8px">转写全文</div><pre class="tool-out as-text" aria-label="转写全文" style="white-space:pre-wrap;word-break:break-word;min-height:70px"></pre>'
        + '<div class="tool-lbl" style="margin-top:8px">摘要</div><pre class="tool-out as-sum" aria-label="摘要" style="white-space:pre-wrap;word-break:break-word;min-height:60px"></pre>'
        + '<div class="tool-lbl" style="margin-top:8px">关键词</div><pre class="tool-out as-kw" aria-label="关键词" style="white-space:pre-wrap;word-break:break-word;min-height:40px"></pre>';

      var fileBox = el.querySelector('.tool-file');
      var langSel = el.querySelector('.as-lang');
      var nSel = el.querySelector('.as-n');
      var runBtn = el.querySelector('.tool-run');
      var copyBtn = el.querySelector('.as-copy');
      var dlBtn = el.querySelector('.tool-dl');
      var status = el.querySelector('.as-status');
      var textEl = el.querySelector('.as-text');
      var sumEl = el.querySelector('.as-sum');
      var kwEl = el.querySelector('.as-kw');
      var file = null, busy = false, last = '';

      function say(s) { status.textContent = s || '' }
      function alive() { return el && el.isConnected }

      fileBox.onchange = function () {
        file = (fileBox.files && fileBox.files[0]) || null;
        textEl.textContent = ''; sumEl.textContent = ''; kwEl.textContent = ''; last = '';
        if (!file) { say(''); return }
        say('已选择 ' + file.name + ' · ' + (file.size / 1048576).toFixed(2) + ' MB。点「转写并摘要」。');
      };

      runBtn.onclick = function () {
        if (busy) return;
        if (!file) { say('请先选择音频文件'); return }
        if (file.size > MAX_BYTES) { say('音频超过 30 MB 上限，请先压缩或分段'); return }
        busy = true; runBtn.disabled = true;
        var t0 = Date.now();
        var audio = null;
        say('解码音频…');
        decodeTo16k(file).then(function (a) {
          audio = a;
          return ensurePipe(function (s) { if (alive()) say(s) });
        }).then(function (pipe) {
          if (!alive()) return;
          say('转写中（CPU 可能需要数十秒）…');
          return pipe(audio, { language: langSel.value, task: 'transcribe', chunk_length_s: 30, stride_length_s: 5, return_timestamps: false });
        }).then(function (r) {
          if (!alive()) return;
          var text = (r && (r.text || (Array.isArray(r) && r[0] && r[0].text)) || '').trim();
          if (!text) throw new Error('没有识别到语音：确认文件有音轨、音量不过低，或换一段更清晰的音频。');
          textEl.textContent = text;
          var n = Number(nSel.value) || 3;
          var sum = summarize(text, n);
          var kws = termFreq(text).slice(0, 10).map(function (x) { return x.w + '×' + x.n });
          sumEl.textContent = sum;
          kwEl.textContent = kws.join('  ');
          last = '摘要\n' + sum + '\n\n关键词\n' + kws.join('  ') + '\n\n转写全文\n' + text;
          say('完成 · 转写 ' + text.length + ' 字 · 摘要 ' + sum.split('\n').length + ' 句 · 用时 ' + sec(Date.now() - t0));
        }).catch(function (e) {
          if (alive()) say('✗ ' + H.errText(e));
        }).then(function () { busy = false; runBtn.disabled = false });
      };

      copyBtn.onclick = function () {
        if (!last) { toast('还没有摘要'); return }
        if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(last).then(function () { toast('已复制') }, function () { toast('复制失败，请手动选中') });
        else toast('复制失败，请手动选中');
      };
      dlBtn.onclick = function () {
        if (!last) { toast('先转写'); return }
        var blob = new Blob([last], { type: 'text/plain;charset=utf-8' });
        var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'audio-summary.txt'; a.click();
        setTimeout(function () { URL.revokeObjectURL(a.href) }, 3000);
      };
    }
  });
})();
