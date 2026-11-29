/* NexTools 门户 · 分组「GIF 制作」（TOOLS.md ㉒：多图合成 GIF / 视频转 GIF）
 * 全程本地：Canvas 取像素 + vendor/nex-gifenc.js（gifenc 1.0.3, MIT）写 GIF89a，不发请求、不上传文件。
 *
 * 用到的 gifenc 导出（已用 node 读打包产物核对真实签名，不是凭记忆写的）：
 *   NexGifenc.quantize(rgba, maxColors)      -> [[r,g,b], …] 调色板（第 2 个参数是色数上限，不是宽高）
 *   NexGifenc.applyPalette(rgba, palette)    -> Uint8Array 索引图（第 3 参是格式，默认 rgb565，与 quantize 默认一致）
 *   NexGifenc.GIFEncoder()                   -> { writeFrame(index, width, height, opts), finish(), bytes() }
 *     writeFrame 的宽/高是第 2、3 个位置参数；选项里用的键是 { palette, delay, repeat }，
 *     delay 单位 ms 且内部按 Math.round(ms/10) 写成厘秒，帧率取不整的除数时播放速度会略偏；
 *     该库里控制移除方式的名字是 dispose（不是 disposal），本实现每帧都写全屏帧、不依赖 dispose。
 *   auto 模式（默认）下首帧会自动补写 GIF89a 头，所以绝不能再调 writeHeader()：实测会把签名写两遍，产物解不开。
 *   repeat:0 会写 NETSCAPE 无限循环扩展、repeat:-1 不写（只播一次）—— 两种字节都已回读确认。 */
(function () {
  var H = window.__nexH; if (!H) return;

  var MAX_FRAMES = 60;      // 两个工具共同的帧数天花板：再多单次就要吃掉几百 MB 内存
  var MAX_SIDE_IMG = 1200;  // 多图合成的单边上限
  var MAX_SIDE_VID = 640;   // 视频转 GIF 的单边上限（逐帧 seek + 逐帧量化，比图片更慢）
  var MAX_PIXELS = 6e7;     // 宽×高×帧数的总像素预算，防止一次把页面打挂
  var MAX_SEC = 10;         // 视频取值时长上限
  var COLORS = 256;         // GIF 索引色上限，不是可调项

  var KB = 1024;
  function fmtSize(n) {
    if (!(n >= 0)) return '未知';
    if (n < KB) return n + ' B';
    if (n < KB * KB) return (n / KB).toFixed(1) + ' KB';
    return (n / KB / KB).toFixed(2) + ' MB';
  }
  function fmtSec(s) {
    if (!(s >= 0)) return '0:00.0';
    var m = Math.floor(s / 60), r = s - m * 60;
    return m + ':' + (r < 10 ? '0' : '') + r.toFixed(1);
  }
  function detached(el) { return !document.body || !document.body.contains(el) }
  function nums(el) { return Array.prototype.slice.call(el.querySelectorAll('.tool-num')) }
  function num(el, i, name) {
    var box = nums(el), f = box[i];
    if (!f) throw new Error('界面缺少「' + (name || '数值') + '」输入框');
    var v = Number(f.value);
    if (!isFinite(v)) throw new Error((name || '数值') + '请填写数字（当前为「' + f.value + '」）');
    return v;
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
  function intWithin(v, lo, hi, name) {
    if (!isFinite(v)) throw new Error(name + '请填写数字');
    var n = Math.round(v);
    if (!(n >= lo && n <= hi)) throw new Error(name + '请填 ' + lo + ' ~ ' + hi + ' 之间的整数（当前 ' + v + '）');
    return n;
  }
  function base(name) {
    var s = String(name || '').replace(/\.[^.]*$/, '').replace(/[^\w一-鿿-]+/g, '_').replace(/^_+|_+$/g, '');
    return s.slice(0, 40) || 'nextools';
  }
  function ctx2d(cv) {
    var c = cv.getContext && cv.getContext('2d');
    if (!c) throw new Error('当前环境不支持 Canvas 2D，无法取像素');
    return c;
  }
  // 让出一次宏任务：逐帧量化是同步死循环，不让步的话「第 n/N 帧」的进度文字根本来不及绘制
  function nextTick() { return new Promise(function (r) { setTimeout(r, 0) }) }

  function loadGif() {
    return H.need('vendor/nex-gifenc.js', 'NexGifenc').then(function (G) {
      if (!G || typeof G.GIFEncoder !== 'function' || typeof G.quantize !== 'function' || typeof G.applyPalette !== 'function') {
        throw new Error('GIF 编码器（vendor/nex-gifenc.js）没有按预期暴露 GIFEncoder / quantize / applyPalette，请确认该文件内容');
      }
      return G;
    });
  }

  function commonLimits(sideMax) {
    return [
      '能力边界（如实说明，别当专业 GIF 编辑器用）：',
      '· GIF 只有 256 色索引色。照片、渐变、大面积过渡会出现色带；本工具没做抖动（dither），也不是全局自适应调色板。',
      '· 每帧各自量化、各自一套调色板，帧间调色板不同会带来轻微色彩跳变/闪烁，属正常现象。',
      '· 不做帧间优化（每帧都是全屏帧，不写局部子图、不做差帧透明），同内容体积通常比 gifsicle -O3 大几倍。',
      '· 透明图片（透明 PNG、带 alpha 的 WebP）按白底铺平，不保留透明（GIF 只支持 1 个透明索引色，逐帧处理更容易出错）。',
      '· 硬上限：' + MAX_FRAMES + ' 帧、单边 ' + sideMax + ' px、宽×高×帧数 ≤ ' + (MAX_PIXELS / 1e6) + ' 百万像素。超限直接拒绝并提示怎么改，不做「先跑起来再把页面卡死」的妥协。',
      '· 计算全在本机内存里完成，文件不上传、不发任何网络请求。'
    ].join('\n');
  }
  function budgetCheck(W, Hh, frames) {
    if (W * Hh * frames > MAX_PIXELS) {
      throw new Error('像素预算超限：' + W + '×' + Hh + '×' + frames + ' 帧 = ' + ((W * Hh * frames) / 1e6).toFixed(1)
        + ' 百万像素，超过 ' + (MAX_PIXELS / 1e6) + ' 百万上限。请把宽度调小或减少帧数（一次算完要在内存里放几百 MB）');
    }
  }

  // —— 图片解码：优先 createImageBitmap（不进 DOM、可 close 释放），旧浏览器退回 <img> + objectURL ——
  function loadFrameSrc(f, i) {
    var label = (f && f.name) ? f.name : '第 ' + (i + 1) + ' 个文件';
    function viaImg() {
      return new Promise(function (res, rej) {
        var u = URL.createObjectURL(f), im = new Image();
        im.onload = function () { URL.revokeObjectURL(u); res({ src: im, w: im.naturalWidth || im.width || 0, h: im.naturalHeight || im.height || 0, close: function () { } }) };
        im.onerror = function () { URL.revokeObjectURL(u); rej(new Error('「' + label + '」解不开：浏览器不支持这种图片格式或文件已损坏（动图 GIF/APNG 也只取第一帧）')); };
        im.src = u;
      });
    }
    if (typeof window.createImageBitmap !== 'function') return viaImg();
    return createImageBitmap(f).then(function (b) {
      return { src: b, w: b.width, h: b.height, close: function () { try { if (b.close) b.close() } catch (e) { } } };
    }, function () { return viaImg() });
  }

  // 等元数据到位：本项目踩过「loadedmetadata 没到就判 videoWidth，误报没有图像轨」
  // 快路径只看 readyState（不看 videoWidth）：没有图像轨的视频 readyState 也照样到位，
  // 若这里等 videoWidth 就会白等 20 秒再报一句「容器不受支持」的误导话，真因是「没有图像轨」。
  function metaReady(v) {
    return new Promise(function (res, rej) {
      if (v.readyState >= 1) return res();
      // networkState 3 = NETWORK_NO_SOURCE：上一次加载已经失败，再等也不会有事件，直接给出结论
      if (v.networkState === 3) return rej(new Error('该视频已经加载失败（容器或编码不受支持，或文件已损坏），请换 MP4(H.264) 或 WebM 再试'));
      var tm = setTimeout(function () {
        off();
        rej(new Error('读取容器信息超时：浏览器不认这个封装格式（HEVC/H.265、MKV、AVI、私有监控流常见）。先用系统播放器确认能播，或转成 MP4(H.264)／WebM(VP8/9) 再试'));
      }, 20000);
      function good() { off(); res() }
      function bad() { off(); rej(new Error('浏览器无法打开该视频（容器或编码不受支持，或文件已损坏）')) }
      function off() { clearTimeout(tm); v.removeEventListener('loadedmetadata', good); v.removeEventListener('error', bad) }
      v.addEventListener('loadedmetadata', good); v.addEventListener('error', bad);
    });
  }
  function seekTo(v, t) {
    return new Promise(function (res, rej) {
      var done = false;
      function off() { clearTimeout(tm); v.removeEventListener('seeked', good); v.removeEventListener('error', bad) }
      function good() { if (done) return; done = true; off(); res(v.currentTime) }
      function bad() { if (done) return; done = true; off(); rej(new Error('定位到 ' + t.toFixed(2) + ' s 时这一帧解不出来（关键帧间隔过大或编码不受支持），换个起始秒或先转码')) }
      var tm = setTimeout(function () { if (done) return; done = true; off(); rej(new Error('定位到 ' + t.toFixed(2) + ' s 超时，请换个起始秒或降低帧率')) }, 15000);
      v.addEventListener('seeked', good); v.addEventListener('error', bad);
      if (Math.abs(v.currentTime - t) < 1e-3) { good(); return }
      try { v.currentTime = t } catch (e) { if (!done) { done = true; off(); rej(new Error('无法定位到 ' + t.toFixed(2) + ' s：' + ((e && e.message) || e))) } }
    });
  }

  function seal(g, palMin, palMax) {
    g.finish();
    var bytes = g.bytes();
    if (!bytes || !bytes.length) throw new Error('编码器输出为空（一帧都没写成功），请检查输入图片/视频');
    return { blob: new Blob([bytes], { type: 'image/gif' }), bytes: bytes, palMin: palMin, palMax: palMax };
  }
  function palNote(min, max) {
    return '调色板  : 每帧独立量化，最多 ' + COLORS + ' 色，实际 ' + (min === max ? min : min + ' ~ ' + max) + ' 色';
  }

  /* ——————————————————————————————————————————————————
   * ㉒-1 多图合成 GIF
   * 控件 DOM 顺序：文件多选框 → 帧间隔(tool-num[0]) → 输出宽(tool-num[1]) → 循环复选框
   * 「填入示例」只取样 textarea.tool-in / input.tool-in / input.tool-num，
   * 文件框与复选框不在取样集合里，所以 samples 只有两项、不需要给文件框留 null 位。
   * —————————————————————————————————————————————————— */
  H.def('多图合成 GIF', '音视频处理', '多张图片按顺序逐帧量化，本地编成 GIF89a 动图', '⧉', {
    title: '多图合成 GIF（Canvas + gifenc · 全程本地）',
    // 界面上没有 .tool-in 文本框；这行作为「该准备什么」的说明留着（没配 samples 时门户会 toast 它）
    sample: '该准备 2~60 张本地图片（PNG / JPG / WebP / BMP），宽高比越一致越好看；透明 PNG 会按白底铺',
    samples: ['200', '360'],
    mount: function (el) {
      el.innerHTML = '<input type="file" accept="image/*" multiple class="tool-files" aria-label="图片文件（可多选）">'
        + '<div class="tool-bar">'
        + '<label class="tool-lbl">帧间隔 ms <input class="tool-num" type="number" value="100" min="20" max="10000" step="10" style="width:96px"></label>'
        + '<label class="tool-lbl">输出宽 px <input class="tool-num" type="number" value="480" min="16" max="' + MAX_SIDE_IMG + '" step="8" style="width:96px"></label>'
        + '<label class="tool-lbl"><input class="gif-loop" type="checkbox" checked> 无限循环（不勾＝只播一次）</label>'
        + '</div>'
        + '<div class="tool-bar"><button class="primary tool-run">生成 GIF</button><button class="tool-copy">复制信息</button><button class="tool-dl">下载 GIF</button></div>'
        + '<pre class="tool-out"></pre>'
        + '<div class="tool-out" style="background:#fff"><img class="gifPrev" alt="GIF 预览" style="max-width:100%;display:none"></div>';

      var fileBox = el.querySelector('.tool-files'), prevBox = el.querySelector('.gifPrev');
      var cv = document.createElement('canvas');
      var blob = null, fileName = 'animation.gif', prevUrl = '';

      function clearPrev() {
        if (prevUrl) { URL.revokeObjectURL(prevUrl); prevUrl = '' }
        prevBox.style.display = 'none'; prevBox.removeAttribute('src');
        blob = null;
      }

      fileBox.onchange = function () {
        var a = fileBox.files ? Array.prototype.slice.call(fileBox.files) : [];
        clearPrev();
        if (!a.length) { H.set(el, '未选择文件'); return }
        var total = 0;
        for (var i = 0; i < a.length; i++) total += a[i].size || 0;
        var warn = a.length < 2 ? '\n\n✗ 至少 2 张才叫动图，当前只有 1 张。'
          : a.length > MAX_FRAMES ? '\n\n✗ 超过 ' + MAX_FRAMES + ' 张上限，请减少图片，或分批合成多个 GIF。' : '';
        H.set(el, '已选择 ' + a.length + ' 张图片（合计 ' + fmtSize(total) + '），帧顺序＝下面的列表顺序：\n'
          + a.slice(0, 12).map(function (f, i) { return (i + 1) + '. ' + (f.name || '未命名') + '　' + fmtSize(f.size) }).join('\n')
          + (a.length > 12 ? '\n… 其余 ' + (a.length - 12) + ' 张已省略' : '')
          + '\n\n想换顺序就改文件名（按名称排序选取）。透明 PNG 的透明区按白底铺。' + warn);
      };

      H.download(el, 'animation.gif', function () { if (!blob) throw new Error('先点「生成 GIF」产出结果'); return blob });

      H.bind(el, function () {
        var files = picks(el, '图片文件');
        if (files.length < 2) throw new Error('至少选 2 张图片才能合成动图（当前 ' + files.length + ' 张）');
        if (files.length > MAX_FRAMES) throw new Error('一次最多 ' + MAX_FRAMES + ' 帧，当前选了 ' + files.length + ' 张。请减少图片，或分批合成多个 GIF（再多帧不但慢，逐帧 RGBA 与编码缓冲会吃掉几百 MB 内存）');
        var gap = intWithin(num(el, 0, '帧间隔'), 20, 10000, '帧间隔');
        var targetW = intWithin(num(el, 1, '输出宽'), 16, MAX_SIDE_IMG, '输出宽');
        var loop = !!(el.querySelector('.gif-loop') || {}).checked;
        var cs = Math.round(gap / 10);

        return loadGif().then(function (G) {
          var g = G.GIFEncoder();          // auto 模式：首帧自动写头，此处绝不再调 writeHeader()
          var W = targetW, Hh = 0, palMin = 256, palMax = 0, srcTotal = 0, minSrcW = 0, upscaled = false, t0 = Date.now();

          function step(i) {
            if (i >= files.length) return Promise.resolve();
            if (detached(el)) throw new Error('已离开工具页，任务已中止');
            srcTotal += files[i].size || 0;
            H.set(el, '正在处理第 ' + (i + 1) + ' / ' + files.length + ' 帧：' + (files[i].name || '未命名')
              + ' …（解码 → 白底铺平 → ' + COLORS + ' 色量化 → 写入 GIF）');
            return nextTick().then(function () { return loadFrameSrc(files[i], i) }).then(function (im) {
              if (!(im.w > 0 && im.h > 0)) { im.close(); throw new Error('「' + (files[i].name || '第 ' + (i + 1) + ' 张') + '」读不到有效尺寸（' + im.w + '×' + im.h + '），多半是损坏文件或浏览器不支持的格式') }
              if (i === 0) {
                Hh = Math.max(1, Math.round(W * im.h / im.w));   // 画布比例取第一张：GIF 各帧必须同尺寸
                if (Hh > MAX_SIDE_IMG) { im.close(); throw new Error('按首张比例算出的高 ' + Hh + ' px 超过单边 ' + MAX_SIDE_IMG + ' px 上限（首张是竖长图）。请把输出宽调小到 ' + Math.floor(MAX_SIDE_IMG * im.w / im.h) + ' px 以内') }
                budgetCheck(W, Hh, files.length);
                cv.width = W; cv.height = Hh;
              }
              if (!minSrcW || im.w < minSrcW) minSrcW = im.w;
              if (W > im.w) upscaled = true;                      // 输出宽超过原图宽＝放大，会发虚
              var c = ctx2d(cv);
              c.globalCompositeOperation = 'source-over';
              c.fillStyle = '#fff'; c.fillRect(0, 0, W, Hh);      // 透明区按白底铺
              var sc = Math.min(W / im.w, Hh / im.h);
              var dw = Math.max(1, Math.round(im.w * sc)), dh = Math.max(1, Math.round(im.h * sc));
              c.drawImage(im.src, Math.round((W - dw) / 2), Math.round((Hh - dh) / 2), dw, dh);
              var rgba = c.getImageData(0, 0, W, Hh).data;
              var pal = G.quantize(rgba, COLORS);
              if (!pal || !pal.length) { im.close(); throw new Error('第 ' + (i + 1) + ' 帧量化失败（调色板为空），请检查这张图') }
              if (pal.length < palMin) palMin = pal.length;
              if (pal.length > palMax) palMax = pal.length;
              var idx = G.applyPalette(rgba, pal);
              // 宽高是第 2、3 个位置参数；repeat 只有首帧会被读，统一传即可
              g.writeFrame(idx, W, Hh, { palette: pal, delay: gap, repeat: loop ? 0 : -1 });
              im.close();
              rgba = null; pal = null; idx = null;
              return step(i + 1);
            });
          }

          return step(0).then(function () {
            var r = seal(g, palMin, palMax);
            blob = r.blob;
            fileName = base(files[0].name) + '_' + files.length + 'f.gif';
            if (prevUrl) URL.revokeObjectURL(prevUrl);
            prevUrl = URL.createObjectURL(blob);
            prevBox.src = prevUrl; prevBox.style.display = 'block';
            H.download(el, fileName, function () { return blob });
            var ms = Date.now() - t0;
            H.set(el, [
              '输入    : ' + files.length + ' 张图片（合计 ' + fmtSize(srcTotal) + '），帧顺序＝文件列表顺序',
              '画布    : ' + W + ' × ' + Hh + ' px（比例取第 1 张，其余按比例居中铺在白底上）',
              '节奏    : 每帧 ' + gap + ' ms → GIF 内记 ' + cs + ' 厘秒（格式精度只到 1/100 秒），' + (loop ? '无限循环' : '只播一次') + '，整段约 ' + (cs * 10 * files.length / 1000).toFixed(1) + ' s',
              palNote(r.palMin, r.palMax),
              '产物    : ' + fileName + ' · ' + r.bytes.length + ' 字节（' + fmtSize(r.bytes.length) + '） · ' + files.length + ' 帧',
              '计算量  : ' + W + '×' + Hh + '×' + files.length + ' 帧 = ' + ((W * Hh * files.length) / 1e6).toFixed(1) + ' 百万像素（每帧临时 RGBA 约 ' + fmtSize(W * Hh * 4) + '），本次耗时 ' + (ms / 1000).toFixed(1) + ' s',
              upscaled ? '\n⚠ 输出宽 ' + W + ' px 大于部分原图的原宽（最小的一张 ' + minSrcW + ' px），这些帧是被放大的、会发虚；把输出宽调到 ' + minSrcW + ' px 以内更清晰。\n' : '',
              commonLimits(MAX_SIDE_IMG),
              '· 帧间比例不一致时以第 1 张为准，其余留白边；GIF 无法逐帧改画布尺寸（严格说能写子图，但本实现不做帧间优化）。',
              '· 动图（GIF / APNG）当输入时只取第一帧，不会把原动画展开。'
            ].join('\n'));
          });
        });
      });
      H.bindCopy(el);
      window.addEventListener('pagehide', function () { if (prevUrl) URL.revokeObjectURL(prevUrl); prevUrl = '' }, { once: true });
    }
  });

  /* ——————————————————————————————————————————————————
   * ㉒-2 视频转 GIF
   * 控件 DOM 顺序：单文件框 → 起始秒(tool-num[0]) → 时长秒(tool-num[1]) → 帧率(tool-num[2]) → 输出宽(tool-num[3])
   * samples 同样只对应四个 .tool-num（文件框不占位）。
   * —————————————————————————————————————————————————— */
  H.def('视频转 GIF', '音视频处理', '按起止秒逐帧定位取画面，本地编成 GIF 动图（无声）', '◱', {
    title: '视频转 GIF（video seek 取帧 + gifenc · 全程本地）',
    sample: '该准备一段浏览器能播放的本地视频（MP4/H.264、WebM/VP8-9 最稳）；GIF 只截 ' + MAX_SEC + ' 秒以内的小片段，且没有声音',
    samples: ['1', '2', '10', '240'],
    mount: function (el) {
      el.innerHTML = '<input type="file" accept="video/*" class="tool-file" aria-label="视频文件">'
        + '<div class="tool-bar">'
        + '<label class="tool-lbl">起始秒 <input class="tool-num" type="number" value="0" min="0" step="0.1" style="width:88px"></label>'
        + '<label class="tool-lbl">时长秒 <input class="tool-num" type="number" value="3" min="0.1" max="' + MAX_SEC + '" step="0.1" style="width:88px"></label>'
        + '<label class="tool-lbl">帧率 fps <input class="tool-num" type="number" value="10" min="1" max="25" step="1" style="width:88px"></label>'
        + '<label class="tool-lbl">输出宽 px <input class="tool-num" type="number" value="320" min="16" max="' + MAX_SIDE_VID + '" step="8" style="width:88px"></label>'
        + '</div>'
        + '<div class="tool-bar"><button class="primary tool-run">生成 GIF</button><button class="tool-copy">复制信息</button><button class="tool-dl">下载 GIF</button></div>'
        + '<pre class="tool-out"></pre>'
        + '<div class="tool-out" style="background:#fff"><img class="gifPrev" alt="GIF 预览" style="max-width:100%;display:none"></div>'
        + '<div class="tool-out" style="background:#0e1726;padding:6px;text-align:center">'
        + '<video id="gv2Vid" controls muted playsinline preload="auto" style="max-width:100%;max-height:220px" aria-label="源视频预览"></video></div>';

      var fileBox = el.querySelector('.tool-file'), v = el.querySelector('#gv2Vid'), prevBox = el.querySelector('.gifPrev');
      var cv = document.createElement('canvas');
      var url = '', blob = null, fileName = 'clip.gif', prevUrl = '';

      function free() {
        if (prevUrl) { URL.revokeObjectURL(prevUrl); prevUrl = '' }
        if (url) { URL.revokeObjectURL(url); url = '' }
        blob = null;
        try { v.pause(); v.removeAttribute('src'); v.load() } catch (e) { }
      }

      fileBox.onchange = function () {
        var f = fileBox.files && fileBox.files[0];
        if (url) { URL.revokeObjectURL(url); url = '' }
        if (prevUrl) { URL.revokeObjectURL(prevUrl); prevUrl = '' }
        prevBox.style.display = 'none'; prevBox.removeAttribute('src');
        blob = null;
        if (!f) { H.set(el, '未选择文件'); return }
        if (!/^video\//.test(f.type || '') && !/\.(mp4|m4v|webm|og[gv]|mov|mkv|avi)$/i.test(f.name || '')) {
          H.set(el, '✗ 「' + (f.name || '') + '」的 MIME 与扩展名都不像视频，请先确认文件类型');
          return;
        }
        url = URL.createObjectURL(f);
        v.preload = 'auto'; v.muted = true; v.src = url;
        H.set(el, '已选择 ' + (f.name || '未命名') + '（' + fmtSize(f.size) + '），正在读容器信息…（等 loadedmetadata 才能判画面尺寸，元数据没到时判会误报「没有图像轨」）');
        metaReady(v).then(function () {
          H.set(el, [
            '文件    : ' + (f.name || '未命名') + ' · ' + fmtSize(f.size) + ' · MIME ' + (f.type || '未声明'),
            '时长    : ' + (isFinite(v.duration) ? fmtSec(v.duration) + '（' + v.duration.toFixed(2) + ' s）' : '读不到（容器缺 duration 索引）'),
            '画面    : ' + (v.videoWidth ? v.videoWidth + ' × ' + v.videoHeight + ' px' : '无图像轨（纯音频，或画面编码浏览器解不了）'),
            '默认片段: 起始 0 s、时长 3 s、10 fps、宽 320 px → 30 帧',
            '',
            '用法：填好起始 / 时长 / 帧率 / 宽度后点「生成 GIF」。播放器只用来核对位置，取帧由程序逐帧 seek 完成。',
            '能截多少：时长 ≤ ' + MAX_SEC + ' s，时长×帧率 ≤ ' + MAX_FRAMES + ' 帧，帧率 ≤ 25 fps，宽 ≤ ' + MAX_SIDE_VID + ' px。'
          ].join('\n'));
        }, function (e) { H.set(el, '✗ ' + H.errText(e)) });
      };

      H.download(el, 'clip.gif', function () { if (!blob) throw new Error('先点「生成 GIF」产出结果'); return blob });

      H.bind(el, function () {
        var f = pick(el, '视频文件');
        if (!url) throw new Error('先选择视频，并等它读出画面信息');
        // 元数据是异步读出的：点得比 loadedmetadata 快时 videoWidth 还是 0，会误报「没有图像轨」，先等它到位
        return metaReady(v).then(function () {
          if (!v.videoWidth || !v.videoHeight) throw new Error('这段视频没有可截的图像轨（画面编码不受支持，或是纯音频）。HEVC/H.265、MKV、AVI 在多数浏览器里解不了，请先转成 MP4(H.264) 或 WebM');
          if (!isFinite(v.duration) || !(v.duration > 0)) throw new Error('浏览器读不到时长（容器缺 duration 索引），算不出取帧区间。先把视频重封装成 MP4(H.264) 再试');

          var startIn = num(el, 0, '起始秒'), durIn = num(el, 1, '时长秒'), fpsIn = num(el, 2, '帧率'), widthIn = num(el, 3, '输出宽');
          if (!(startIn >= 0)) throw new Error('起始秒不能为负或空（当前 ' + startIn + '）');
          if (startIn >= v.duration) throw new Error('起始 ' + startIn.toFixed(2) + ' s 已经不小于视频总长 ' + v.duration.toFixed(2) + ' s，截不出任何画面。请把起始秒调到 0 ~ ' + Math.max(0, v.duration - 0.2).toFixed(2) + ' s 之间');
          if (!(durIn > 0)) throw new Error('时长秒必须大于 0（当前 ' + durIn + '）');
          if (durIn > MAX_SEC) throw new Error('时长最多取 ' + MAX_SEC + ' 秒（当前 ' + durIn + ' s）。GIF 不适合长片段：帧数、体积、耗时都会失控，请把时长调小');
          var fps = intWithin(fpsIn, 1, 25, '帧率');
          var targetW = intWithin(widthIn, 16, MAX_SIDE_VID, '输出宽');

          var start = startIn;
          var span = Math.min(durIn, v.duration - start);
          if (!(span > 0)) throw new Error('起始 ' + start.toFixed(2) + ' s 到视频结尾（' + v.duration.toFixed(2) + ' s）之间没有内容可截');
          if (span * fps < 1) {
            // 只剩不到一帧时不静默出 1 帧动图，那是骗人的「成品」
            throw new Error('从 ' + start.toFixed(2) + ' s 起只剩 ' + span.toFixed(2) + ' s，按 ' + fps + ' fps 连 1 帧都取不满。请把起始秒调小，或把时长加到 ' + (1 / fps).toFixed(2) + ' s 以上');
          }
          var frames = Math.max(1, Math.round(span * fps));
          if (frames > MAX_FRAMES) {
            throw new Error('时长 ' + span.toFixed(2) + ' s × ' + fps + ' fps = ' + frames + ' 帧，超过 ' + MAX_FRAMES + ' 帧上限。'
              + '请把时长调到 ' + (Math.floor(MAX_FRAMES / fps * 10) / 10) + ' s 以内，或把帧率降到 ' + Math.floor(MAX_FRAMES / span) + ' fps');
          }

          // 不放大：填的宽度超过源视频宽时按源宽收口；再保证竖屏视频的高也不越过单边上限
          var W = Math.min(targetW, v.videoWidth);
          var Hh = Math.max(1, Math.round(W * v.videoHeight / v.videoWidth));
          var shrunk = false;
          if (Hh > MAX_SIDE_VID) {
            W = Math.max(16, Math.floor(MAX_SIDE_VID * v.videoWidth / v.videoHeight));
            Hh = MAX_SIDE_VID; shrunk = true;
          }
          budgetCheck(W, Hh, frames);
          var delay = Math.round(1000 / fps), cs = Math.round(delay / 10);

          try { v.pause() } catch (e) { }
          H.set(el, '准备生成：' + W + '×' + Hh + ' px、' + frames + ' 帧、每帧 ' + delay + ' ms。开始逐帧定位…');

          return loadGif().then(function (G) {
            var g = G.GIFEncoder();               // auto 模式：首帧自动写头，不要再调 writeHeader()
            cv.width = W; cv.height = Hh;
            var palMin = 256, palMax = 0, actual = [], seekSum = 0, t0 = Date.now();

            function frame(i) {
              if (detached(el)) throw new Error('已离开工具页，任务已中止');
              var t = Math.min(start + i / fps, v.duration - 0.05);
              if (t < 0) t = 0;
              H.set(el, '正在取第 ' + (i + 1) + ' / ' + frames + ' 帧（' + t.toFixed(2) + ' s）…\n每帧要定位一次并做 ' + COLORS + ' 色量化，片段长或帧率高会算很久，请别切走页面');
              var t1 = Date.now();
              return nextTick().then(function () { return seekTo(v, t) }).then(function (at) {
                seekSum += Date.now() - t1;
                if (!v.videoWidth) throw new Error('第 ' + (i + 1) + ' 帧定位后拿不到画面（该位置的帧解不出来），换个起始秒或降低帧率');
                var c = ctx2d(cv);
                c.globalCompositeOperation = 'source-over';
                c.fillStyle = '#000'; c.fillRect(0, 0, W, Hh);   // 视频常见黑边，用黑底比白底更接近原画面
                c.drawImage(v, 0, 0, W, Hh);
                var rgba = c.getImageData(0, 0, W, Hh).data;
                var pal = G.quantize(rgba, COLORS);
                if (!pal || !pal.length) throw new Error('第 ' + (i + 1) + ' 帧量化失败（调色板为空），请换个起始秒');
                if (pal.length < palMin) palMin = pal.length;
                if (pal.length > palMax) palMax = pal.length;
                var idx = G.applyPalette(rgba, pal);
                // GIF 视频片段一律无限循环；repeat 只有首帧会被编码器读到，后续帧写什么都一样
                g.writeFrame(idx, W, Hh, { palette: pal, delay: delay, repeat: 0 });
                actual.push(at);
                rgba = null; pal = null; idx = null;
                if (i + 1 < frames) return frame(i + 1);
                return null;
              });
            }

            return frame(0).then(function () {
              var r = seal(g, palMin, palMax);
              blob = r.blob;
              fileName = base(f.name) + '_' + start.toFixed(1) + 's.gif';
              if (prevUrl) URL.revokeObjectURL(prevUrl);
              prevUrl = URL.createObjectURL(blob);
              prevBox.src = prevUrl; prevBox.style.display = 'block';
              H.download(el, fileName, function () { return blob });
              var ms = Date.now() - t0;
              H.set(el, [
                '源      : ' + (f.name || '未命名') + ' · ' + fmtSec(v.duration) + '（' + v.duration.toFixed(2) + ' s） · ' + v.videoWidth + '×' + v.videoHeight + ' px',
                '区间    : 起始 ' + start.toFixed(2) + ' s 起取 ' + span.toFixed(2) + ' s @ ' + fps + ' fps → ' + frames + ' 帧（视频总长 ' + v.duration.toFixed(2) + ' s）',
                '定位    : 实际停在 ' + (actual.length ? actual[0].toFixed(2) : '-') + ' ~ ' + (actual.length ? actual[actual.length - 1].toFixed(2) : '-') + ' s（浏览器把定位吸附到最近的可解码帧，可能与请求差零点几秒）',
                '输出    : ' + W + ' × ' + Hh + ' px' + (targetW >= v.videoWidth ? '（你填的宽不小于源视频宽，已按源宽 ' + v.videoWidth + ' px 收口，避免放大发虚）' : '')
                  + (shrunk ? '（竖屏画面按高度不超过 ' + MAX_SIDE_VID + ' px 反推宽度，已收窄）' : ''),
                '节奏    : 每帧 ' + delay + ' ms → GIF 内记 ' + cs + ' 厘秒，无限循环，整段约 ' + (cs * 10 * frames / 1000).toFixed(2) + ' s'
                  + (Math.abs(cs * 10 - delay) > 1 ? '（1000÷' + fps + ' 取整后再落到 1/100 秒，会比真实时间略快/略慢）' : ''),
                palNote(r.palMin, r.palMax),
                '产物    : ' + fileName + ' · ' + r.bytes.length + ' 字节（' + fmtSize(r.bytes.length) + '） · ' + frames + ' 帧',
                '计算量  : ' + W + '×' + Hh + '×' + frames + ' 帧 = ' + ((W * Hh * frames) / 1e6).toFixed(1) + ' 百万像素（每帧临时 RGBA 约 ' + fmtSize(W * Hh * 4) + '），本次耗时 ' + (ms / 1000).toFixed(1) + ' s，其中定位占 ' + (seekSum / 1000).toFixed(1) + ' s',
                '',
                commonLimits(MAX_SIDE_VID),
                '· 视频侧额外限制：时长 ≤ ' + MAX_SEC + ' s、帧率 ≤ 25 fps、单边 ≤ ' + MAX_SIDE_VID + ' px；超限会直接拒并告诉你调到多少。',
                '· GIF 没有音轨：原视频的声轨、字幕、播放器叠加层都不会进结果。',
                '· 画面能否解出取决于浏览器对该容器/编码的支持（MP4-H.264、WebM-VP8/9 一般可用，HEVC/H.265、MKV、AVI、私有监控流多不可用）。'
              ].join('\n'));
            });
          });
        });
      });
      H.bindCopy(el);
      window.addEventListener('pagehide', free, { once: true });
    }
  });
})();
