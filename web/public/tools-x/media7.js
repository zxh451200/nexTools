/* NexTools 门户 · 分组「媒体信息与本地转码（零第三方依赖）」（TOOLS.md ㉒）
 * 三个工具全部只用浏览器原生能力：Web Audio 解码、<video> 元数据、Canvas 逐像素、MediaRecorder 录制，
 * 容器头解析是自己按字节读的（不引 exifr/mediainfo/ffmpeg.wasm 之类），因此只能看到「窗口里有的」。
 * 每个工具都分「解码器实测到的」和「从文件头读出的」两栏输出，并写明差异与不确定性。
 */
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
  function pad(label, w) { var s = String(label); while (s.length < w) s += ' '; return s }
  function line(k, v) { return pad(k, 8) + ': ' + v }
  function detached(el) { return !document.body || !document.body.contains(el) }
  function pick(el, what) {
    var box = el.querySelector('.tool-file'), f = box && box.files[0];
    if (!f) throw new Error('请先选择' + (what || '文件'));
    return f;
  }
  function nums(el) { return Array.prototype.slice.call(el.querySelectorAll('.tool-num')) }
  function num(el, i, name) {
    var f = nums(el)[i];
    if (!f) throw new Error('界面缺少「' + (name || '数值') + '」输入框');
    var v = Number(f.value);
    if (!isFinite(v)) throw new Error((name || '数值') + '请填写数字（当前为「' + f.value + '」）');
    return v;
  }
  function base(name) {
    var s = String(name || '').replace(/\.[^.]*$/, '').replace(/[^\w一-鿿-]+/g, '_').replace(/^_+|_+$/g, '');
    return s.slice(0, 40) || 'nextools';
  }
  function hexOf(u8, off, n) {
    var s = '';
    for (var i = 0; i < n && off + i < u8.length; i++) s += u8[off + i].toString(16).padStart(2, '0').toUpperCase() + ' ';
    return s.trim();
  }

  /* ---------------- 浏览器原生异步件（本项目在 loadedmetadata 上翻过车，全部走这里） ---------------- */

  // 等元数据到位：不等就直接判 videoWidth，会把「还没读到」误报成「没有图像轨」
  function metaReady(v) {
    return new Promise(function (res, rej) {
      if (v.readyState >= 1) return res();
      if (v.networkState === 3) return rej(new Error('该文件已经加载失败（容器或编码不受支持，或文件已损坏），请换 MP4(H.264) 或 WebM 再试'));
      var tm = setTimeout(function () {
        off();
        rej(new Error('读取媒体信息超时：浏览器不认这个封装格式（HEVC/H.265、MKV、AVI、私有监控流常见）。先用系统播放器确认能播，或转成 MP4(H.264)／WebM(VP8/9) 再试'));
      }, 20000);
      function good() { off(); res() }
      function bad() { off(); rej(new Error('浏览器无法打开该媒体（容器或编码不受支持，或文件已损坏）')) }
      function off() { clearTimeout(tm); v.removeEventListener('loadedmetadata', good); v.removeEventListener('error', bad) }
      v.addEventListener('loadedmetadata', good); v.addEventListener('error', bad);
    });
  }

  // <video>／<audio> 自己报的时长：部分 MP4/M4A 的时长要等 durationchange 才从 Infinity 变成真值
  function waitDuration(v, ms) {
    return new Promise(function (res) {
      if (isFinite(v.duration) && v.duration > 0) return res(v.duration);
      var done = false;
      function off() { clearTimeout(tm); v.removeEventListener('durationchange', good); v.removeEventListener('timeupdate', good) }
      function good() { if (done) return; if (isFinite(v.duration) && v.duration > 0) { done = true; off(); res(v.duration) } }
      var tm = setTimeout(function () { if (done) return; done = true; off(); res(NaN) }, ms || 4000);
      v.addEventListener('durationchange', good); v.addEventListener('timeupdate', good);
    });
  }

  function mediaErr(v) {
    var e = v && v.error, c = e && e.code;
    if (c === 1) return '浏览器中止了这次加载（多半是中途换了文件），重新选择再点一次';
    if (c === 2) return '网络／读取失败：文件可能被移动、损坏，或一次给太大';
    if (c === 3) return '解码失败：容器能开但里面的编码浏览器解不了（HEVC、DTS、AC-3、MKV 常见）';
    if (c === 4) return '格式不受支持：这个封装格式当前浏览器根本不认（AVI、RM、私有监控流常见）';
    return '元素报错但没有错误码，请换个浏览器或先转成 MP4(H.264)／WebM 再试';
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
  function blobFrom(cv, type, q) {
    if (!cv.toBlob) throw new Error('当前浏览器不支持 canvas.toBlob，无法导出图片');
    return new Promise(function (res, rej) {
      cv.toBlob(function (b) { b ? res(b) : rej(new Error('画布导出失败（尺寸过大或内存不足）')) }, type, q);
    });
  }
  // 解码音频；超过阈值直接拒绝，避免把整页内存打爆
  function decodeAudio(file, maxBytes) {
    if (!file) return Promise.reject(new Error('文件对象丢失，请重新选择'));
    if (maxBytes && file.size > maxBytes) {
      return Promise.reject(new Error('「' + (file.name || '未命名') + '」有 ' + fmtSize(file.size)
        + '，超过本工具 ' + fmtSize(maxBytes) + ' 的解码上限：整段解码会占数倍内存并把页面卡死。'
        + '先用「音频裁剪」切出一段，或只看下方容器头信息'));
    }
    return file.arrayBuffer().then(function (ab) {
      if (!ab || !ab.byteLength) throw new Error('「' + (file.name || '未命名') + '」是 0 字节空文件，无法解码');
      var AC = ACtor(), ac = new AC();
      return ac.decodeAudioData(ab.slice(0), function (b) { return b }, function () { return null }).then(function (b) {
        if (!b) return closeAc(ac).then(function () { throw new Error('浏览器无法解码「' + (file.name || '未命名') + '」：容器或编码不受支持（部分 MKV／HE-AAC／DTS／AIFF-C 常见），或文件已损坏') });
        var out = { dur: b.duration, rate: b.sampleRate, ch: b.numberOfChannels, len: b.length };
        return closeAc(ac).then(function () { return out });
      }, function (e) {
        return closeAc(ac).then(function () { throw e });
      });
    });
  }

  /* ---------------- 容器头解析：纯字节，只读传进来的窗口（默认前 64 KiB） ---------------- */

  function has(u8, off, s) {
    if (off < 0 || off + s.length > u8.length) return false;
    for (var i = 0; i < s.length; i++) if (u8[off + i] !== s.charCodeAt(i)) return false;
    return true;
  }
  // ID3v2 的 size 是 syncsafe：每字节只用低 7 位
  function syncsafe(u8, off) {
    var v = 0;
    for (var i = 0; i < 4; i++) { v = v * 128 + (u8[off + i] & 0x7f) }
    return v;
  }
  // AIFF 的采样率是 80 位 IEEE 754 扩展精度（大端）：1 位符号 + 15 位指数（偏移 16383）+ 63 位显式小数 + 1 位整数位
  function ext80(u8, off) {
    if (off + 10 > u8.length) return NaN;
    var sign = (u8[off] & 0x80) ? -1 : 1;
    var exp = ((u8[off] & 0x7f) << 8) | u8[off + 1];
    var hi = (u8[off + 2] * 256 + u8[off + 3]), lo = 0;
    for (var i = 4; i < 10; i++) lo = lo * 256 + u8[off + i];
    // 尾数一共 64 位：hi 是高 16 位（要乘 2^48），lo 是低 48 位
    var frac = hi * 281474976710656 + lo;
    if (exp === 0x7fff) return NaN;
    if (exp === 0 && frac === 0) return 0;
    var unbiased = exp - 16383;
    if (unbiased < 0 || unbiased > 63) return NaN;  // 采样率不可能这么大，越界即视为坏数据
    return sign * frac * Math.pow(2, unbiased - 63);
  }
  // EBML／Matroska 的可变长整数：元素 ID 保留前导标记位，长度字段要去掉标记位
  function vintId(u8, off) {
    if (off >= u8.length) return null;
    var lead = u8[off];
    if (!lead) return null;
    var len = 1;
    while (len <= 4 && !(lead & (0x80 >> (len - 1)))) len++;
    if (len > 4 || off + len > u8.length) return null;
    var id = 0;
    for (var i = 0; i < len; i++) id = id * 256 + u8[off + i];
    return { len: len, next: off + len, id: id >>> 0 };
  }
  function vintSize(u8, off) {
    if (off >= u8.length) return null;
    var lead = u8[off];
    if (!lead) return null;
    var len = 1;
    while (len <= 8 && !(lead & (0x80 >> (len - 1)))) len++;
    if (len > 8 || off + len > u8.length) return null;
    var val = lead & (0xff >> len);
    for (var i = 1; i < len; i++) val = val * 256 + u8[off + i];
    // 长度位全 1 是「尺寸未知」（Segment 常用这种写法），不是真实长度
    var allOne = (len <= 7) ? (val === Math.pow(2, 7 * len) - 1) : (val >= Math.pow(2, 49) - 1);
    return { len: len, next: off + len, value: val, unknown: allOne };
  }
  function ebmlUint(u8, off, n) {
    var v = 0;
    for (var i = 0; i < n && off + i < u8.length; i++) v = v * 256 + u8[off + i];
    return v;
  }
  function ebmlFloat(u8, off, n) {
    var dv = new DataView(u8.buffer.slice(u8.byteOffset + off, u8.byteOffset + off + n));
    try { return n === 4 ? dv.getFloat32(0) : n === 8 ? dv.getFloat64(0) : NaN } catch (e) { return NaN }
  }
  function asciiOf(u8, off, n) {
    var s = '';
    for (var i = 0; i < n && off + i < u8.length; i++) {
      var c = u8[off + i];
      if (c >= 32 && c < 127) s += String.fromCharCode(c);
    }
    return s;
  }
  // ID3 文本帧的编码字节：0 ISO-8859-1、1 UTF-16 带 BOM、2 UTF-16BE、3 UTF-8
  function id3Text(u8, off, n) {
    if (n <= 0 || off + n > u8.length) return '';
    var enc = u8[off];
    try {
      if (enc === 0) return new TextDecoder('iso-8859-1').decode(u8.subarray(off + 1, off + n)).replace(/\0+$/, '');
      if (enc === 1) return new TextDecoder('utf-16').decode(u8.slice(off + 1, off + n)).replace(/\0+$/, '');
      if (enc === 2) return new TextDecoder('utf-16be').decode(u8.slice(off + 1, off + n)).replace(/\0+$/, '');
      if (enc === 3) return new TextDecoder('utf-8').decode(u8.subarray(off + 1, off + n)).replace(/\0+$/, '');
    } catch (e) { return '' }
    return asciiOf(u8, off + 1, n - 1);
  }
  function cleanText(s) {
    return String(s == null ? '' : s).replace(/[\x00-\x08\x0e-\x1f]/g, '').replace(/\s+/g, ' ').trim().slice(0, 120);
  }

  // RIFF/WAVE：走 fmt / data / fact 块，码率与时长由字节算出（不依赖解码器）
  function parseWav(u8, fileSize) {
    var dv = new DataView(u8.buffer, u8.byteOffset, u8.length);
    var out = [], i;
    var riffSize = dv.getUint32(4, true), form = asciiOf(u8, 8, 4);
    var fmt = null, dataOff = -1, dataSize = 0, factSamples = 0, names = [];
    for (i = 12; i + 8 <= u8.length;) {
      var id = asciiOf(u8, i, 4), sz = dv.getUint32(i + 4, true), body = i + 8;
      if (!isFinite(sz) || sz < 0) break;
      names.push(id);
      if (id === 'fmt ' && body + 16 <= u8.length) {
        fmt = {
          tag: dv.getUint16(body, true), ch: dv.getUint16(body + 2, true), rate: dv.getUint32(body + 4, true),
          byteRate: dv.getUint32(body + 8, true), align: dv.getUint16(body + 12, true), bits: dv.getUint16(body + 14, true), extra: sz
        };
      } else if (id === 'data') { dataOff = body; dataSize = sz; }
      else if (id === 'fact' && sz >= 4 && body + 4 <= u8.length) { factSamples = dv.getUint32(body, true); }
      i = body + sz + (sz % 2);
    }
    var FMT = { 1: 'PCM（整数，无损失）', 2: 'Microsoft ADPCM', 3: 'IEEE float（浮点 PCM）', 6: 'CCITT A-law', 7: 'CCITT μ-law', 16: 'OKI ADPCM', 17: 'IMA ADPCM', 49: 'GSM 6.10', 85: 'MP3（WAV 里装 MP3）', 353: 'IEEE float（大端）', 65534: 'WAVE_FORMAT_EXTENSIBLE（还要看子 GUID）' };
    out.push(line('RIFF', '声明整文件大小 ' + (riffSize + 8) + ' B，实际 ' + fileSize + ' B' + (fileSize && riffSize + 8 !== fileSize ? ' ← 对不上，头里的长度没更新（流式或截断写入常见）' : '')));
    out.push(line('四字符标', form + (form === 'WAVE' ? '（标准波形容器）' : form === 'AVE3' ? '（AVI 音频）' : '（非 WAVE 的 RIFF，本工具只解析 WAVE）')));
    if (!fmt) { out.push(line('fmt 块', '头部窗口里没找到 —— 文件缺 fmt，解码器也多半不认')); return { ok: false, lines: out } }
    out.push(line('编码格式', 'fmt tag = 0x' + fmt.tag.toString(16).toUpperCase() + ' —— ' + (FMT[fmt.tag] || '未登记的形式号，可能是厂商私有 PCM')));
    out.push(line('声道', fmt.ch + '（' + (fmt.ch === 1 ? '单声道' : fmt.ch === 2 ? '立体声' : '多声道') + '）'));
    out.push(line('采样率', fmt.rate + ' Hz'));
    out.push(line('位深', fmt.bits + ' bit/采样' + (fmt.tag === 3 ? '（浮点：' + (fmt.bits === 32 ? 'float32' : fmt.bits === 64 ? 'float64' : '不常见的浮点宽度') + '）' : '')));
    out.push(line('块对齐', fmt.align + ' B/帧（= 声道 × 位深/8，' + (fmt.align === fmt.ch * Math.max(1, fmt.bits / 8) ? '与声道×位深自洽' : '与声道×位深不自洽，头里有矛盾，以解码结果为准') + '）'));
    out.push(line('码率', fmt.byteRate ? (fmt.byteRate * 8 / 1000).toFixed(1) + ' kbps（' + fmt.byteRate + ' B/s）' : '头里写 0，算不出'));
    if (fmt.extra > 16) out.push(line('fmt 长度', fmt.extra + ' B > 16，带扩展字段（EXTENSIBLE 或含额外编解码参数）'));
    var dur = null, durBy = '';
    if (dataSize > 0 && fmt.byteRate > 0) { dur = dataSize / fmt.byteRate; durBy = 'data 块声明长度 ' + dataSize + ' B ÷ 码率' }
    else if (dataSize === 0 || dataSize > fileSize) {
      // 很多流式／录音笔写出的 WAV，data 长度填 0 或填 0xFFFFFFFF：用实际文件尾巴估
      var tail = Math.max(0, fileSize - dataOff);
      if (fmt.byteRate > 0 && tail > 0) { dur = tail / fmt.byteRate; durBy = '按「文件总长 − data 起点」估（头里 data 长度填的是 ' + dataSize + '，不可信）' }
    }
    if (factSamples && fmt.rate > 0) {
      var d2 = factSamples / fmt.rate;
      if (dur == null) { dur = d2; durBy = 'fact 块采样数 ÷ 采样率' }
      else out.push(line('fact 时长', f3(d2) + ' s，与 data 推算的 ' + dur.toFixed(3) + ' s ' + (Math.abs(d2 - dur) > 0.05 ? '相差 ' + Math.abs(d2 - dur).toFixed(3) + ' s（有非音频块或头未同步，取解码器值）' : '一致')));
    }
    out.push(line('data 块', dataOff >= 0 ? ('偏移 ' + dataOff + '，声明 ' + dataSize + ' B') : '头部窗口里没有 data 块（窗口只有 ' + u8.length + ' B，data 在更后面）'));
    out.push(line('头算时长', dur == null ? '算不出：data 长度与 fact 采样数都不可用，只能靠解码器报' : dur.toFixed(3) + ' s（依据：' + durBy + '）'));
    out.push(line('块序列', names.slice(0, 12).join(' / ') + (names.length > 12 ? ' …' : '')));
    if (dataSize > 0 && fileSize && dataOff >= 0 && fileSize - dataOff < dataSize) {
      out.push(line('截断警告', 'data 声称 ' + dataSize + ' B，但文件只剩 ' + Math.max(0, fileSize - dataOff) + ' B —— 文件不完整，解码可能失败或尾部静音'));
    }
    return { ok: true, dur: dur, rate: fmt.rate, ch: fmt.ch, bits: fmt.bits, lines: out };
  }
  function f3(x) { return (x || 0).toFixed(3) }

  // FORM + AIFF／AIFC：采样率是 80 位扩展浮点，这是最容易读错的一处
  function parseAiff(u8, fileSize) {
    var dv = new DataView(u8.buffer, u8.byteOffset, u8.length);
    var out = [], form = asciiOf(u8, 8, 4);
    out.push(line('容器', 'AIFF 家族（' + form + '，大端字节序）'));
    for (var i = 12; i + 8 <= u8.length;) {
      var id = asciiOf(u8, i, 4), sz = dv.getUint32(i + 4, false), body = i + 8;
      if (!isFinite(sz) || sz < 0) break;
      if (id === 'COMM' && body + 18 <= u8.length) {
        var ch = dv.getUint16(body, false), frames = dv.getUint32(body + 2, false), bits = dv.getUint16(body + 6, false);
        var rate = ext80(u8, body + 8);
        out.push(line('声道', ch));
        out.push(line('采样数', frames));
        out.push(line('位深', bits + ' bit'));
        out.push(line('采样率', (isFinite(rate) ? Math.round(rate) : '解析失败') + ' Hz（80 位扩展浮点，原值 ' + (isFinite(rate) ? rate.toFixed(3) : 'NaN') + '）'));
        out.push(line('头算时长', (isFinite(rate) && rate > 0 && frames > 0) ? (frames / rate).toFixed(3) + ' s' : '算不出'));
        if (form === 'AIFC' && body + 22 <= u8.length) out.push(line('压缩类型', asciiOf(u8, body + 18, 4) + '（AIFC 可装非 PCM，浏览器支持很差）'));
      } else if (id === 'NAME' || id === 'AUTH' || id === '(c) ' || id === 'ANNO' || id === '(c)') {
        var t = cleanText(new TextDecoder('utf-8', { fatal: false }).decode(u8.subarray(body, Math.min(u8.length, body + sz))));
        if (t) out.push(line(id.trim() === 'NAME' ? '曲名' : id === 'AUTH' ? '作者' : id === 'ANNO' ? '注释' : '版权', t));
      }
      i = body + sz + (sz % 2);
    }
    return { lines: out };
  }

  // ID3v2 标签 + 紧随其后的 MPEG audio 帧头（MP3 的原生采样率／码率／时长全靠这两处）
  function parseMp3(u8, fileSize, tail) {
    var dv = new DataView(u8.buffer, u8.byteOffset, u8.length);
    var out = [], p = 0, tagEnd = 0;
    if (has(u8, 0, 'ID3')) {
      var ver = u8[3], rev = u8[4], flags = u8[5], size = syncsafe(u8, 6);
      tagEnd = 10 + size;
      out.push(line('ID3v2', '版本 2.' + ver + '.' + rev + '，标签体 ' + size + ' B（syncsafe 编码，每字节只用低 7 位），标志位 0x' + flags.toString(16)));
      if (flags & 0x40) out.push(line('扩展头', '有（实验／自定义）'));
      if (flags & 0x80) out.push(line('页首', '未同步帧标记位已设（有些播放器据此跳过）'));
      var TIT = { TIT2: '标题', TPE1: '艺术家', TALB: '专辑', TRCK: '音轨', TYER: '年份', TDRC: '时间', TCON: '流派', COMM: '注释', APIC: '封面图', TSSE: '编码工具' };
      var fcnt = 0, frStart = 10;
      if (flags & 0x40) {
        // 扩展头长度：v2.3 是 4 字节大端、不含自己的 4 字节；v2.4 是 syncsafe、含自己的 4 字节
        frStart = ver === 4 ? 10 + syncsafe(u8, 10) : 10 + 4 + dv.getUint32(10, false);
      }
      if (ver >= 3) {
        for (var q = frStart; q + 10 <= u8.length && q < tagEnd;) {
          var id = asciiOf(u8, q, 4);
          if (!/^[A-Z0-9]{4}$/.test(id)) break;
          var fsz = ver === 4 ? syncsafe(u8, q + 4) : dv.getUint32(q + 4, false);
          var fb = q + 10;
          if (!isFinite(fsz) || fsz < 0 || fb + fsz > u8.length) break;
          if (id === 'APIC') { out.push(line('封面图', '内嵌 ' + fsz + ' B（本工具不解码图片，请用图片类工具提取）')) }
          else if (TIT[id] !== undefined || id[0] === 'T') {
            var s = cleanText(id[0] === 'T' ? id3Text(u8, fb, fsz) : '');
            if (s) { out.push(line('标签 ' + id, TIT[id] + '＝' + s)); fcnt++ }
          }
          q = fb + fsz;
        }
      } else if (ver === 2) {
        for (var r2 = 10; r2 + 6 <= u8.length && r2 < tagEnd;) {
          var id3 = asciiOf(u8, r2, 3);
          if (!/^[A-Z0-9]{3}$/.test(id3)) break;
          var sz3 = (u8[r2 + 3] << 16) | (u8[r2 + 4] << 8) | u8[r2 + 5], b3 = r2 + 6;
          if (b3 + sz3 > u8.length) break;
          var map2 = { TT2: '标题', TP1: '艺术家', TAL: '专辑', TRK: '音轨', TYE: '年份', TCO: '流派', COM: '注释' };
          if (map2[id3]) { var s2 = cleanText(id3Text(u8, b3, sz3)); if (s2) out.push(line('标签 ' + id3, map2[id3] + '＝' + s2)) }
          r2 = b3 + sz3;
        }
      }
      if (!fcnt) out.push(line('常见文本帧', '窗口里没有 TIT2／TPE1／TALB，或帧格式不认识（图片、歌词、私有帧已跳过）'));
      p = tagEnd;
    }
    // 尾部 ID3v1（128 B，只在能拿到尾巴字节时读）
    if (tail && tail.length >= 128 && has(tail, 0, 'TAG')) {
      out.push(line('ID3v1', '尾部 128 B：标题＝' + cleanText(asciiOf(tail, 3, 30)) + '、艺术家＝' + cleanText(asciiOf(tail, 33, 30)) + '、专辑＝' + cleanText(asciiOf(tail, 63, 30)) + '、年份＝' + cleanText(asciiOf(tail, 93, 4)) + '、流派号＝' + tail[127]));
    }
    // 找第一个 MPEG audio 帧同步：11 位全 1
    var found = -1;
    for (var s = p; s + 4 <= Math.min(u8.length, p + 4096); s++) {
      if (u8[s] === 0xFF && (u8[s + 1] & 0xE0) === 0xE0) {
        var bv = (u8[s + 1] >> 3) & 3, bl = (u8[s + 1] >> 1) & 3;
        if (bv !== 0 && bl !== 0 && (u8[s + 2] & 0x0F) !== 0x0F && (u8[s + 2] >> 4) !== 0) { found = s; break }
      }
    }
    if (found < 0) {
      out.push(line('MPEG 帧', '窗口里没找到音频帧同步（0xFF Ex）：可能是 ATRAC／无损封装在 ID3 里，或文件已损坏'));
      return { lines: out, tagEnd: tagEnd };
    }
    var b1 = u8[found + 1], b2 = u8[found + 2], b3b = u8[found + 3];
    var VER = { 0: 'MPEG 2.5', 2: 'MPEG 2', 3: 'MPEG 1' };
    var LAY = { 1: 'Layer III', 2: 'Layer II', 3: 'Layer I' };
    var vs = (b1 >> 3) & 3, ly = (b1 >> 1) & 3, bri = (b2 >> 4) & 0x0F, sri = (b2 >> 2) & 3, pad = (b2 >> 1) & 1, chm = (b3b >> 6) & 3;
    var BR = { '3|1': [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320, 0], '3|2': [0, 32, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320, 384, 0], '3|3': [0, 32, 64, 96, 128, 160, 192, 224, 256, 288, 320, 352, 384, 416, 448, 0],
      '2|1': [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160, 0], '0|1': [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160, 0] };
    var SR = { 3: [44100, 48000, 32000, 0], 2: [22050, 24000, 16000, 0], 0: [11025, 12000, 8000, 0] };
    var br = (BR[vs + '|' + ly] || [])[bri], rate = (SR[vs] || [])[sri];
    out.push(line('音频帧', '第一个帧头在偏移 ' + found + '（帧同步 0x' + u8[found].toString(16) + u8[found + 1].toString(16) + '）'));
    out.push(line('版本层', (VER[vs] || ('版本号 ' + vs + '（保留值）')) + ' ' + (LAY[ly] || ('层号 ' + ly))));
    out.push(line('原生采样率', (rate || '不合法索引') + ' Hz'));
    out.push(line('声道模式', ['立体声', '联合立体声', '双声道', '单声道'][chm] + '（' + (chm === 3 ? '1 声道' : '2 声道') + '）'));
    out.push(line('码率', br ? br + ' kbps' + (bri === 15 ? '（保留／自由格式，不可信）' : '') : '索引非法，算不出'));
    if (vs === 0 && ly === 1 && rate === 0) out.push(line('注意', 'MPEG 2.5 保留位组合，可能是误同步'));
    var dur = null;
    if (br && fileSize) {
      dur = (fileSize - found) * 8 / (br * 1000);
      out.push(line('头算时长', dur.toFixed(3) + ' s（按「(文件总长 − 帧起点) × 8 ÷ 码率」估，只对 CBR 准；VBR 会明显偏差，下面 Xing 头有真值时以它为准）'));
    }
    // Xing／Info / VBRI：CBR 与 VBR 的帧数、字节数真值在这里
    for (var x = found + 4; x + 4 <= Math.min(u8.length, found + 220); x++) {
      if (has(u8, x, 'Xing') || has(u8, x, 'Info')) {
        var flg = dv.getUint32(x + 4, false), nf = (flg & 1) ? dv.getUint32(x + 8, false) : 0, nb = (flg & 2) ? dv.getUint32(x + 12, false) : 0;
        out.push(line('Xing/Info', '标志 0x' + flg.toString(16) + '：帧数 ' + (nf || '未带') + (nf && rate ? '（每帧 576 采样 → 时长 ' + (nf * 576 / rate).toFixed(3) + ' s）' : '') + '、字节数 ' + (nb || '未带') + '、品牌条 ' + ((flg & 4) ? '有' : '无')));
        if (flg & 8) out.push(line('VBR', '标志位显示这是变码率文件：上面按码率估的时长不可信，请用帧数或解码器值'));
        if (nf && rate) dur = nf * 576 / rate;
        break;
      }
      if (has(u8, x, 'VBRI')) {
        var vf = dv.getUint32(x + 14, false);
        out.push(line('VBRI', '帧数 ' + vf + (rate ? ' → 时长约 ' + (vf * 576 / rate).toFixed(3) + ' s' : '') + '（Fraunhofer 编码器写的 VBR 头）'));
        if (vf && rate) dur = vf * 576 / rate;
        break;
      }
    }
    return { lines: out, dur: dur, rate: rate || null, ch: chm === 3 ? 1 : 2, bits: null, tagEnd: tagEnd };
  }

  // ISO-BMFF（MP4／M4A／MOV／3GP）：盒树 + ftyp 品牌 + moov 里的轨道
  var CONTAINER_BOX = { moov: 1, trak: 1, mdia: 1, minf: 1, stbl: 1, udta: 1, edts: 1 };
  function walkBoxes(u8, start, end, depth, hits, stopFlag) {
    var dv = new DataView(u8.buffer, u8.byteOffset, u8.length);
    var p = start;
    while (p + 8 <= end) {
      var size = dv.getUint32(p, false), type = asciiOf(u8, p + 4, 4), hs = 8;
      if (!/^[a-zA-Z0-9 -]{4}$/.test(type)) break;
      if (size === 1) {
        if (p + 16 > end) break;
        size = dv.getUint32(p + 8, false) * 4294967296 + dv.getUint32(p + 12, false);
        hs = 16;
      } else if (size === 0) { size = end - p }
      if (!isFinite(size) || size < hs) break;
      var payload = p + hs, avail = Math.min(end, p + size) - payload;
      hits.push({ type: type, payload: payload, avail: avail, full: size - hs, clipped: p + size > end });
      if (depth > 0 && CONTAINER_BOX[type] && !stopFlag.f) {
        walkBoxes(u8, payload, Math.min(end, p + size), depth - 1, hits, stopFlag);
      }
      if (p + size > end) break;      // 这个盒（多半是 mdat）比窗口还大，后面的盒读不到
      p += size;
    }
    return { p: p, end: end, hits: hits, stopped: p < end };
  }
  function parseMp4(u8, fileSize) {
    var dv = new DataView(u8.buffer, u8.byteOffset, u8.length);
    var out = [], hits = [];
    walkBoxes(u8, 0, u8.length, 3, hits, { f: false });
    var top = hits.filter(function (h) { return h.type === 'ftyp' || h.type === 'mdat' || h.type === 'moov' || h.type === 'free' || h.type === 'skip' || h.type === 'wide' || h.type === 'pdin' || h.type === 'styp' || h.type === 'sidx' });
    out.push(line('盒序列', hits.slice(0, 14).map(function (h) { return h.type }).join(' / ') + (hits.length > 14 ? ' …' : '')));
    var ftyp = hits.filter(function (h) { return h.type === 'ftyp' })[0];
    if (ftyp && ftyp.avail >= 8) {
      var major = asciiOf(u8, ftyp.payload, 4), minor = dv.getUint32(ftyp.payload + 4, false), comp = [];
      for (var i = 8; i + 4 <= ftyp.avail && comp.length < 8; i += 4) comp.push(asciiOf(u8, ftyp.payload + i, 4));
      var MAP = { isom: 'ISO 基础媒体', iso2: 'ISO 第 2 版', iso4: 'ISO 第 4 版（MP4 主流）', mp41: 'MP4 v1', mp42: 'MP4 v2', avc1: '含 H.264 视频', mp71: 'MPEG-1 系统流', 'qt  ': 'Apple QuickTime MOV', M4A: 'Apple AAC 音频', M4V: 'Apple 视频', m4v: 'Apple 视频', dash: 'DASH 分段', iso6: 'ISO 第 6 版' };
      out.push(line('ftyp 品牌', '主品牌 ' + major + '（' + (MAP[major.replace(/\u0000/g, '')] || '未登记') + '）、次版本 0x' + minor.toString(16) + '、兼容品牌 ' + (comp.join(' / ') || '无')));
      if (/^3gp|mp4v|iso[0-9]$/.test(major)) out.push(line('说明', '手机／3GPP 家族封装，轨道信息结构与 MP4 相同'));
    } else out.push(line('ftyp', '窗口里没读到完整的 ftyp 盒（不是标准 MP4 或头被截断）'));
    var traks = hits.filter(function (h) { return h.type === 'trak' });
    var moov = top.filter(function (h) { return h.type === 'moov' })[0];
    if (!moov) {
      out.push(line('moov', '头部窗口（' + u8.length + ' B）里没有 moov —— 这文件不是 faststart，索引全在文件尾。'
        + '离线只读头部就拿不到轨道表、时长与码率；要精确信息请用「视频截帧」那类整段解析，或先重封装成 faststart'));
      var mdat = top.filter(function (h) { return h.type === 'mdat' })[0];
      if (mdat) out.push(line('mdat', '在偏移 ' + mdat.payload + '，声明 ' + (mdat.full) + ' B（媒体数据本体，本工具不读进去）'));
      return { lines: out, noMoov: true };
    }
    out.push(line('trak 数', traks.length + ' 条轨道（在窗口内的 moov 里数出来的）'));
    var mvhd = hits.filter(function (h) { return h.type === 'mvhd' })[0], mvDur = null;
    if (mvhd && mvhd.avail >= 20) {
      var ver = u8[mvhd.payload], ts, durRaw;
      if (ver === 1) { ts = dv.getUint32(mvhd.payload + 20, false); durRaw = dv.getUint32(mvhd.payload + 24, false) * 4294967296 + dv.getUint32(mvhd.payload + 28, false) }
      else { ts = dv.getUint32(mvhd.payload + 12, false); durRaw = dv.getUint32(mvhd.payload + 16, false) }
      if (ts > 0 && durRaw > 0) mvDur = durRaw / ts;
      out.push(line('mvhd', '时间刻度 ' + ts + '、总时长计数 ' + durRaw + (ts > 0 ? ' → ' + (durRaw / ts).toFixed(3) + ' s' : '')
        + (ver === 1 ? '（v1 盒：时长是 64 位，超长文件用它）' : '（v0 盒：32 位时长，超过 2^32 tick 会回绕）')));
    } else if (mvhd) {
      out.push(line('mvhd', '盒体不完整（窗口在 ' + mvhd.avail + ' B 处截断），拿不到刻度与时长'));
    }
    // 逐条 trak：handler 类型 + 首个采样条目（编码 4cc）+ mdhd 时长
    var codecHits = [];
    traks.forEach(function (tk, idx) {
      var sub = [];
      walkBoxes(u8, tk.payload, tk.payload + tk.avail, 2, sub, { f: false });
      var hdlr = sub.filter(function (h) { return h.type === 'hdlr' })[0];
      var mdhd = sub.filter(function (h) { return h.type === 'mdhd' })[0];
      var stsd = sub.filter(function (h) { return h.type === 'stsd' })[0];
      var kind = hdlr && hdlr.avail >= 12 ? asciiOf(u8, hdlr.payload + 8, 4) : '?';
      var cdc = stsd && stsd.avail >= 16 ? asciiOf(u8, stsd.payload + 12, 4) : '?';
      var mts = mdhd && mdhd.avail >= 20 ? dv.getUint32(mdhd.payload + 12, false) : 0;
      var mdur = mdhd && mdhd.avail >= 24 ? dv.getUint32(mdhd.payload + 16, false) : 0;
      var KIND = { vide: '视频', soun: '音频', hint: '提示流', meta: '元数据', text: '文字/字幕' };
      out.push(line('轨道 ' + (idx + 1), (KIND[kind] || ('处理器类型 ' + kind)) + '，采样条目 4cc = ' + cdc
        + (mts > 0 && mdur > 0 ? '，本轨时长 ' + (mdur / mts).toFixed(3) + ' s' : '')));
      codecHits.push(cdc);
    });
    var CN = { mp4a: 'AAC（有损）', avc1: 'H.264/AVC', avc3: 'H.264 in Annex-B', hev1: 'HEVC/H.265（多数浏览器解不了）', hvc1: 'HEVC/H.265', vp09: 'VP9', vp8: 'VP8', 'mp4v': 'MPEG-4 视觉（Part 2）', opus: 'Opus（MP4 封装）', fLaC: 'FLAC（MP4 封装）', tx3g: '3GPP 字幕', text: '字幕', 'ac-3': 'AC-3（多数浏览器解不了）', 'ec-3': 'E-AC-3（浏览器基本不支持）', alac: 'Apple 无损', mp4s: '合成流', 'utf-': '字幕文本' };
    if (codecHits.length) {
      out.push(line('编码识别', codecHits.map(function (c) { return c + '＝' + (CN[c] || '未登记（可能是私有编码）') }).join('；')));
      out.push(line('能否播放', codecHits.map(function (c) { return c }).join('/') + ' 的播放能力见下方浏览器实测，本行只是容器里写的名字'));
    }
    return { lines: out, codecs: codecHits, tracks: traks.length, dur: mvDur };
  }
  function parseFlac(u8, fileSize) {
    var dv = new DataView(u8.buffer, u8.byteOffset, u8.length);
    var out = [], TYPES = { 0: 'STREAMINFO', 1: 'PADDING', 2: 'APPLICATION', 3: 'SEEKTABLE', 4: 'VORBIS_COMMENT', 5: 'CUESHEET', 6: 'PICTURE' };
    var info = null, comments = null, p = 4, blocks = [];
    while (p + 4 <= u8.length) {
      var last = (u8[p] & 0x80) ? 1 : 0, type = u8[p] & 0x7f;
      var len = (u8[p + 1] << 16) | (u8[p + 2] << 8) | u8[p + 3], body = p + 4;
      blocks.push((last ? '最后一块 ' : '') + (TYPES[type] || ('类型' + type)));
      if (type === 0 && body + 34 <= u8.length) {
        var hi = dv.getUint32(body + 10, false), lo = dv.getUint32(body + 14, false);
        info = {
          minBlock: dv.getUint16(body, false), maxBlock: dv.getUint16(body + 2, false),
          rate: hi >>> 12, ch: ((hi >>> 9) & 7) + 1, bits: ((hi >>> 4) & 31) + 1,
          total: (hi & 15) * 4294967296 + lo
        };
      } else if (type === 4 && body + 8 <= u8.length) {
        comments = {};
        var vp = body, vlen = dv.getUint32(vp, true), q = vp + 4 + vlen;
        if (q + 4 <= u8.length) {
          var cnt = dv.getUint32(q, true); q += 4;
          for (var k = 0; k < cnt && q + 4 <= u8.length; k++) {
            var el = dv.getUint32(q, true); q += 4;
            if (q + el > u8.length) break;
            var s = new TextDecoder('utf-8', { fatal: false }).decode(u8.subarray(q, q + el)); q += el;
            var eq = s.indexOf('=');
            if (eq > 0) {
              var kk = s.slice(0, eq).toUpperCase(), vv = cleanText(s.slice(eq + 1));
              if (vv && !comments[kk]) comments[kk] = vv;
            }
          }
        }
      } else if (type === 6 && body + 32 <= u8.length) {
        out.push(line('封面图', '内嵌一张（类型 ' + dv.getUint32(body, false) + '，宽 ' + dv.getUint32(body + 4, false) + ' × 高 ' + dv.getUint32(body + 8, false) + '）—— 要提出来请用图片类工具'));
      }
      if (last) break;
      p = body + len;
    }
    out.push(line('块序列', blocks.slice(0, 8).join(' / ')));
    if (!info) { out.push(line('STREAMINFO', '头部窗口里没有（文件缺该块或已损坏），FLAC 的采样率与时长全在这一块里')); return { lines: out } }
    out.push(line('块大小', '最小 ' + info.minBlock + ' / 最大 ' + info.maxBlock + ' 采样'));
    out.push(line('采样率', info.rate + ' Hz'));
    out.push(line('声道', info.ch + '（STREAMINFO 的 3 位域 +1，FLAC 上限 8）'));
    out.push(line('位深', info.bits + ' bit（同一 5 位域 +1）'));
    out.push(line('总采样', info.total > 0 ? info.total + (info.total === 0xffffffffffffffff ? '（全 1＝未知）' : '') : '0（编码时未填，流式导出常见）'));
    out.push(line('头算时长', info.total > 0 && info.rate > 0 ? (info.total / info.rate).toFixed(3) + ' s' : '算不出：总采样数为 0，只能靠解码器'));
    if (comments) {
      ['TITLE', 'ARTIST', 'ALBUM', 'DATE', 'GENRE', 'TRACKNUMBER'].forEach(function (k) {
        if (comments[k]) out.push(line('标签 ' + k, comments[k]));
      });
    } else out.push(line('VORBIS_COMMENT', '窗口内没有该块，读不到标签'));
    return { ok: true, dur: info.total > 0 && info.rate > 0 ? info.total / info.rate : null, rate: info.rate, ch: info.ch, lines: out };
  }

  // OggS：只能数页、拿序列号与 OpusHead；时长在「最后一页的 granule」，头部窗口里没有
  function parseOgg(u8) {
    var dv = new DataView(u8.buffer, u8.byteOffset, u8.length);
    var out = [], pages = 0, serial = null, seq = null, granFirst = null, types = [], p = 0, rateForDur = null;
    while (p + 27 <= u8.length && has(u8, p, 'OggS')) {
      var ver = u8[p + 4], ht = u8[p + 5];
      var gl = dv.getUint32(p + 10, true) * 4294967296 + dv.getUint32(p + 6, true);
      var ser = dv.getUint32(p + 14, true), sq = dv.getUint32(p + 18, true), ns = u8[p + 27];
      if (p + 28 + ns > u8.length) break;
      var segSum = 0;
      for (var i = 0; i < ns; i++) segSum += u8[p + 28 + i];
      var body = p + 28 + ns;
      pages++;
      if (serial === null) { serial = ser; granFirst = gl }
      if (seq !== null && sq !== seq + 1) out.push(line('序列号断层', '页序从 ' + seq + ' 跳到 ' + sq + '：流缺页或被截断'));
      seq = sq;
      // 只跳过「接续包(0x01)」与「末包(0x04)」；首包标志 0x02 正是要读编解码标识头的那一页
      if (types.length < 4 && (ht & 0x01) === 0 && (ht & 0x04) === 0 && body + 8 <= u8.length) {
        var head = asciiOf(u8, body, 8);
        if (/^[\x20-\x7e]{8}$/.test(asciiOf(u8, body, 8))) types.push(head);
        if (head.indexOf('OpusHead') === 0 && body + 19 <= u8.length) {
          var och = u8[body + 9], preSkip = dv.getUint16(body + 10, true), isr = dv.getUint32(body + 12, true);
          out.push(line('Opus 标识头', '版本 ' + u8[body + 8] + '、声道 ' + och + '、预跳过 ' + preSkip + ' 采样、声明输入采样率 ' + isr + ' Hz'));
          out.push(line('说明', 'Opus 内部一律按 48 kHz 解码，上面的 ' + isr + ' Hz 只是「原采样率」记录值，不是真实工作采样率'));
          rateForDur = 48000;
        }
      }
      if (granFirst === null) granFirst = gl;
      p = body + segSum;
      if (pages > 400) break;
    }
    if (!pages) { out.push(line('Ogg 页', '第一页头之后立刻断开：文件极小或已损坏')); return { lines: out } }
    out.push(line('容器', 'Ogg（封装层，页边界完整解析 ' + pages + ' 页）'));
    out.push(line('串行号', serial + '（同一逻辑流的所有页必须一致）'));
    out.push(line('页序号', '从 0 读到 ' + seq + '（首抓页标记位用于断流重接）'));
    out.push(line('首页类型', types.length ? types.slice(0, 2).join(' / ') : '窗口太窄，没取到编解码标识头'));
    out.push(line('头算时长', '算不出：Ogg 的时长 = 最后一页的 granule ÷ 采样率，而最后一页在文件尾巴上，本工具只读头部窗口。要精确时长请用「音频裁剪」整段解码后读取'));
    if (rateForDur) out.push(line('工作采样率', rateForDur + ' Hz（解码后浏览器会按此重采样）'));
    return { lines: out };
  }

  // 0x1A45DFA3 = EBML：WebM／MKV 的一切。Info 紧跟 Segment 开头，所以时长常常真在头部窗口里
  var EBML = {
    0x4282: ['DocType', 's'], 0x4287: ['DocTypeVersion', 'u'], 0x4285: ['DocTypeReadVersion', 'u'], 0x4286: ['EBMLVersion', 'u'],
    0x4D80: ['MuxingApp', 's'], 0x5741: ['WritingApp', 's'], 0x2ADFFB: ['TimecodeScale', 'u'], 0x4489: ['Duration', 'f'],
    0xAE: ['TrackEntry', 'c'], 0xD7: ['TrackNumber', 'u'], 0x83: ['TrackType', 'u'], 0x86: ['CodecID', 's'], 0x2586880: ['CodecName', 's'],
    0x23E383: ['DefaultDuration', 'u'], 0x22B59C: ['Language', 's'], 0x63C0: ['CodecPrivate', 'x'],
    0xB0: ['PixelWidth', 'u'], 0xBA: ['PixelHeight', 'u'], 0x54B0: ['DisplayWidth', 'u'], 0x54BA: ['DisplayHeight', 'u'],
    0x9F: ['Channels', 'u'], 0xB5: ['SamplingFrequency', 'f'], 0x78B5: ['OutputSampleFrequency', 'f'], 0x6264: ['BitDepth', 'u'],
    0x45A3: ['TagName', 's'], 0x4487: ['TagString', 's']
  };
  var EBML_CONT = {};
  [0x1A45DFA3, 0x18538067, 0x1549A97F, 0x1654AE67, 0xAE, 0x1E23DDE7, 0x1132A7AE, 0x1254C367, 0x73C4, 0x47B0, 0x1043A770, 0x114D9B74, 0x4DBB].forEach(function (k) { EBML_CONT[k] = 1 });
  function parseEbml(u8, fileSize) {
    var out = [], got = {}, tracks = [], n = 0;
    function val(type, off, len) {
      if (type === 'u') return ebmlUint(u8, off, Math.min(len, 8));
      if (type === 'f') return ebmlFloat(u8, off, len);
      if (type === 's') return cleanText(new TextDecoder('utf-8', { fatal: false }).decode(u8.subarray(off, off + len)));
      return len + ' B';
    }
    function walk(start, end, depth, inTrack) {
      var p = start;
      while (p + 2 <= end && n < 3000) {
        var idv = vintId(u8, p);
        if (!idv) break;
        n++;
        var sv = vintSize(u8, idv.next);
        if (!sv) break;
        var body = sv.next, size = sv.unknown ? (end - body) : Math.min(sv.value, end - body);
        if (size < 0 || body + size > end) break;
        var meta = EBML[idv.id];
        if (EBML_CONT[idv.id] && depth > 0) {
          if (idv.id === 0xAE) { tracks.push({}); walk(body, body + size, depth - 1, true) }
          else walk(body, body + size, depth - 1, inTrack);
        } else if (meta) {
          var bucket = inTrack && tracks.length ? tracks[tracks.length - 1] : got;
          if (bucket[meta[0]] === undefined) bucket[meta[0]] = val(meta[1], body, size);
        }
        p = body + size;
      }
      return p;
    }
    walk(0, u8.length, 3, false);
    out.push(line('文档类型', (got.DocType || '读不到') + (got.DocType === 'webm' ? '（WebM：VP8/VP9/AV1 + Vorbis/Opus）' : got.DocType === 'matroska' ? '（Matroska MKV：可装浏览器不支持的 H.264/HEVC/AC-3）' : '')));
    out.push(line('规范版本', 'DocTypeVersion ' + (got.DocTypeVersion != null ? got.DocTypeVersion : '?') + '／读取需兼容 ' + (got.DocTypeReadVersion != null ? got.DocTypeReadVersion : '?')));
    if (got.MuxingApp) out.push(line('封装器', got.MuxingApp));
    if (got.WritingApp) out.push(line('写入程序', got.WritingApp));
    var tsc = got.TimecodeScale != null && got.TimecodeScale > 0 ? got.TimecodeScale : 1000000;
    out.push(line('时间刻度', tsc + ' ns/tick（缺省 1000000＝1 ms）'));
    if (got.Duration != null && isFinite(got.Duration)) {
      var d = got.Duration * tsc / 1e9;
      out.push(line('头算时长', d.toFixed(3) + ' s（Duration ' + got.Duration + ' × 刻度 ÷ 1e9 —— MKV/WebM 的权威时长就在这里）'));
    } else out.push(line('头算时长', '窗口里没有 Info→Duration：可能是流式写入或 Segment 头不在此。'
      + 'WebM/MKV 的时长不在簇（Cluster）里汇总，浏览器也常常报 Infinity —— 这是容器设计如此，不是文件坏了'));
    var TT = { 1: '视频', 2: '音频', 3: '混合', 4: '无意义', 16: '字幕', 17: '字幕' };
    out.push(line('轨道', tracks.length ? tracks.length + ' 条（TrackEntry 计数）' : '窗口里没数到 TrackEntry（Tracks 元素在更后面）'));
    tracks.slice(0, 8).forEach(function (t, i) {
      var bits = ['#' + (t.TrackNumber != null ? t.TrackNumber : i + 1), (t.TrackType != null ? (TT[t.TrackType] || t.TrackType) : '类型?'), '编码 ' + (t.CodecID || '?')];
      if (t.PixelWidth) bits.push(t.PixelWidth + ' × ' + (t.PixelHeight || '?') + ' px');
      if (t.SamplingFrequency) bits.push(Math.round(t.SamplingFrequency) + ' Hz');
      if (t.Channels) bits.push(t.Channels + ' 声道');
      if (t.BitDepth) bits.push(t.BitDepth + ' bit');
      if (t.DefaultDuration && t.DefaultDuration > 0) bits.push('每帧/块 ' + (t.DefaultDuration / 1e6).toFixed(3) + ' ms' + (t.TrackType === 1 ? ' → 约 ' + (1e9 / t.DefaultDuration).toFixed(2) + ' fps' : ''));
      if (t.Language) bits.push('语言 ' + t.Language);
      out.push(line('轨 ' + (i + 1), bits.join('，')));
    });
    var vids = tracks.filter(function (t) { return t.TrackType === 1 }), auds = tracks.filter(function (t) { return t.TrackType === 2 });
    if (vids.length) out.push(line('视频解码', '浏览器对 VP8/VP9/AV1 支持良好，对 h264 视 Chrome 编译选项而定，对 HEVC／mpeg2／vc1 基本不支持'));
    if (auds.length) out.push(line('音频解码', 'Vorbis/Opus 普遍可解；a_AAC 多数可解；A_MS/ACM（PCM）与 A_MPEG/L3 视浏览器；真正的能不能解要看下面的解码实测'));
    return { lines: out, dur: got.Duration != null && isFinite(got.Duration) ? got.Duration * tsc / 1e9 : null };
  }

  // 其余格式：只做签名识别，不深挖字段（避免给用户半吊子的数字）
  var SIGS = [
    ['3026B2758E66CF11', 'ASF/WMA/WMV（微软封装）', '时长在头里的 PayloadLength/文件时长字段，本工具不解析 ASF 树'],
    ['2E736E64', 'NeXT/Sun .snd', '采样率是普通 u32 大端，但变体太多，只做识别'],
    ['4D546864', 'MIDI（.mid）', '不是录音，是音符事件流：没有采样率／时长概念'],
    ['41444946', 'AAC ADIF（裸 AAC 流）', '无索引，时长只能靠整段解码'],
    ['44534420', 'DSD Diff（.dsf，SACD  rip）', 'DSD 采样率是 2.8/5.6 MHz 级别，浏览器解不了'],
    ['7776706B', 'WavPack 无损', '需要专用解码器，浏览器只能报「解不开」'],
    ['4D414320', 'MAC / Monkey Audio（APE 无损）', '浏览器不支持'],
    ['2321414D52', 'AMR 语音（.amr）', '通话录音常见，浏览器多不支持'],
    ['4341434146', 'CAFF（Apple Lossless 老封装）', 'ALAC 在浏览器里通常解不了'],
    ['4F465220', 'OptimFROG 无损', '浏览器不支持'],
    ['54544120', 'True Audio（TTA）', '浏览器不支持'],
    ['2174414B', 'TAK 无损', '浏览器不支持'],
    ['464F524D', 'IFF FORM（AIFF／其他）', '见 AIFF 分支；其他 FORM 子类只识别'],
    ['52494646', 'RIFF（WAV／AVI／TIFF 看子签名）', '见 WAV 分支'],
    ['1A45DFA3', 'EBML（MKV／WebM）', '见 EBML 分支'],
    ['49443303', 'ID3v2.3（MP3 常见）', '见 MP3 分支'],
    ['49443304', 'ID3v2.4', '见 MP3 分支'],
    ['4F676753', 'Ogg 封装', '见 Ogg 分支'],
    ['664C6143', 'FLAC', '见 FLAC 分支']
  ];
  function parseSig(u8) {
    var out = [], head = hexOf(u8, 0, 8).replace(/ /g, '').toUpperCase();
    for (var i = 0; i < SIGS.length; i++) {
      if (head.indexOf(SIGS[i][0]) === 0) {
        out.push(line('签名', SIGS[i][1] + '（前 ' + (SIGS[i][0].length / 2) + ' 字节 = 0x' + SIGS[i][0] + '）'));
        out.push(line('本工具', SIGS[i][2]));
        return { lines: out, name: SIGS[i][1] };
      }
    }
    // MPEG 传输流：0x47 且每 188 字节重复
    if (u8[0] === 0x47 && u8[188] === 0x47) {
      out.push(line('签名', 'MPEG-TS（.ts／.m2ts，188 字节包，第 0 与 188 字节都是同步字节 0x47）'));
      out.push(line('本工具', 'TS 是流式分段容器，时长要靠全流累加 PCR，头部窗口读不出；浏览器也不能直接播'));
      return { lines: out, name: 'MPEG-TS' };
    }
    // ADTS：0xFF Fx 且带 AAC 特征
    if (u8[0] === 0xFF && (u8[1] & 0xF6) === 0xF0) {
      var prof = (u8[2] >> 6) & 3, sri2 = (u8[2] >> 2) & 3;
      var SR = [96000, 88200, 64000, 48000, 44100, 32000, 24000, 22050, 16000, 12000, 11025, 8000, 7350, 0, 0, 0];
      out.push(line('签名', 'AAC ADTS（裸 AAC 帧流，profile 索引 ' + prof + '）'));
      out.push(line('采样率', (SR[sri2] || '索引非法') + ' Hz（ADTS 无索引，时长只能整段解码后得到）'));
      return { lines: out, name: 'AAC ADTS' };
    }
    out.push(line('签名', '没匹配上任何已知容器（前 8 字节 = 0x' + head + '）'));
    out.push(line('判断', '纯文本／未知格式／被改名的文件／加密或 DRM 容器。若扩展名是音频但浏览器也解不开，基本可以确定不是常规音频'));
    return { lines: out, name: null };
  }

  // 分派：按签名进对应解析器，返回「从文件头读出的」那一栏
  function parseHead(u8, fileSize, tail) {
    if (has(u8, 0, 'RIFF') && has(u8, 8, 'WAVE')) return { name: 'WAV', r: parseWav(u8, fileSize) };
    if (has(u8, 0, 'FORM') && (has(u8, 8, 'AIFF') || has(u8, 8, 'AIFC'))) return { name: 'AIFF', r: parseAiff(u8, fileSize) };
    if (has(u8, 0, 'fLaC')) return { name: 'FLAC', r: parseFlac(u8, fileSize) };
    if (has(u8, 0, 'OggS')) return { name: 'Ogg', r: parseOgg(u8) };
    if (has(u8, 0, 'ID3')) return { name: 'MP3', r: parseMp3(u8, fileSize, tail) };
    // 裸帧同步 0xFF Ex 既是 MP3 也是 ADTS 的开头：层号位为 00 的是 ADTS（AAC），不是 MPEG audio 帧
    if (u8[0] === 0xFF && (u8[1] & 0xF6) === 0xF0) return { name: 'AAC/ADTS', r: parseSig(u8) };
    if (u8[0] === 0xFF && (u8[1] & 0xE0) === 0xE0) return { name: 'MP3', r: parseMp3(u8, fileSize, tail) };
    if (has(u8, 4, 'ftyp') || has(u8, 4, 'mdat') || has(u8, 4, 'moov') || has(u8, 4, 'free') || has(u8, 4, 'skip')) return { name: 'MP4/ISO-BMFF', r: parseMp4(u8, fileSize) };
    if (u8[0] === 0x1A && u8[1] === 0x45 && u8[2] === 0xDF && u8[3] === 0xA3) return { name: 'Matroska/WebM', r: parseEbml(u8, fileSize) };
    return { name: null, r: parseSig(u8) };
  }

  /* ——————————————————————————————————————————————————
   * 1. 媒体信息读取
   * 控件 DOM 顺序：文件框 → 头部窗口下拉（唯一 select）→ 按钮
   * 界面上没有 textarea.tool-in / input.tool-in / input.tool-num，所以只声明 sample
   * （门户点「填入示例」时会把这句话 toast 出来）。
   * —————————————————————————————————————————————————— */
  var HEAD_WIN = 65536, DECODE_MAX = 80 * 1024 * 1024;
  H.def('媒体信息读取', '音视频处理', '读音频／视频的容器头与解码信息，分栏对比时长与采样率', '◉', {
    title: '媒体信息读取（容器字节解析 + 浏览器解码 · 全程本地）',
    sample: '该准备一个本地音频或视频文件（MP3／WAV／FLAC／OGG／Opus／AIFF／MP4／M4A／WebM／MKV）。'
      + '本工具不转码、不上传，只读头部窗口并让浏览器试解一次。',
    mount: function (el) {
      el.innerHTML = '<input type="file" accept="audio/*,video/*" class="tool-file" aria-label="音频或视频文件">'
        + '<div class="tool-bar"><label class="tool-lbl">头部窗口 <select class="tool-sel">'
        + '<option value="1024">1 KiB（最快）</option><option value="65536" selected>64 KiB（推荐）</option>'
        + '<option value="262144">256 KiB（MP4 非 faststart 时更可能碰到 moov）</option></select></label>'
        + '<label class="tool-lbl"><input class="m7-dec" type="checkbox" checked> 让浏览器实际解码（音频更准，但占内存）</label></div>'
        + '<div class="tool-bar"><button class="primary tool-run">读取信息</button><button class="tool-copy">复制报告</button><button class="tool-dl">下载报告</button></div>'
        + '<pre class="tool-out"></pre>'
        + '<div class="tool-out" style="background:#fff;padding:8px;text-align:center">'
        + '<audio class="m7Au" controls style="width:100%;display:none" aria-label="音频预览"></audio>'
        + '<video class="m7Vid" controls muted playsinline style="max-width:100%;max-height:220px;display:none" aria-label="视频预览"></video>'
        + '</div>';

      var fileBox = el.querySelector('.tool-file'), au = el.querySelector('.m7Au'), vid = el.querySelector('.m7Vid');
      var url = '', report = '', repName = 'media-info.txt';

      function free() {
        if (url) { URL.revokeObjectURL(url); url = '' }
        try { au.pause(); au.removeAttribute('src'); au.load() } catch (e) { }
        try { vid.pause(); vid.removeAttribute('src'); vid.load() } catch (e) { }
        au.style.display = 'none'; vid.style.display = 'none';
      }
      fileBox.onchange = function () { free(); report = ''; H.set(el, '') };
      window.addEventListener('pagehide', free, { once: true });

      function looksVideo(f) {
        return /^video\//.test(f.type || '') || /\.(mp4|m4v|webm|ogv|mov|mkv|avi|ts|m2ts|3gp|f4v)$/i.test(f.name || '');
      }
      function canPlay(v) { return v === 'probably' ? '很可能能播' : v === 'maybe' ? '也许能播' : v === '' ? '不支持' : v }
      function probeCodec(el2, list) {
        return list.map(function (c) { return c + ' → ' + canPlay(el2.canPlayType(c)) }).join('； ');
      }

      H.bind(el, function () {
        var f = pick(el, '音频或视频文件');
        var win = Number(el.querySelector('.tool-sel').value) || HEAD_WIN;
        var wantDecode = el.querySelector('.m7-dec').checked;
        var isVid = looksVideo(f);
        free();
        url = URL.createObjectURL(f);
        report = '';

        // 只切头部与尾部两段，绝不把整个文件读进内存（视频文件动辄几百 MB）
        return Promise.all([
          f.slice(0, win).arrayBuffer(),
          f.size > 128 ? f.slice(f.size - 128).arrayBuffer() : Promise.resolve(null)
        ]).then(function (rs) {
          var u8 = new Uint8Array(rs[0]);
          var tail = rs[1] ? new Uint8Array(rs[1]) : null;
          var hd = parseHead(u8, f.size, tail);
          var A = [], B = [], C = [];

          A.push(line('文件', (f.name || '未命名') + ' · ' + fmtSize(f.size) + ' · MIME ' + (f.type || '未声明（浏览器只看扩展名猜）')));
          A.push(line('判定', (isVid ? '按视频处理' : '按音频处理') + '（依据 MIME 与扩展名；两者都缺时按音频试）'));
          A.push(line('识别分支', hd.name ? hd.name : '未知容器'));
          A.push(line('窗口', '前 ' + u8.length + ' B' + (tail ? ' ＋ 末尾 128 B（给 ID3v1 这类尾部标签）' : '')
            + (f.size > u8.length ? '；文件其余 ' + fmtSize(f.size - u8.length) + ' 未读取' : '；整文件已在窗口内')));
          hd.r.lines.forEach(function (s) { A.push('  ' + s) });

          // B 栏：浏览器亲自解码／读元数据，这才是「这台机器能不能播」的答案
          var jobs = [];
          if (isVid) {
            vid.preload = 'auto'; vid.src = url;
            vid.style.display = '';
            jobs.push(metaReady(vid).then(function () {
              return waitDuration(vid, 5000).then(function (dv) {
                B.push(line('元素时长', dv > 0 && isFinite(dv) ? fmtSec(dv) + '（' + dv.toFixed(3) + ' s）' : '报不出来（Infinity／NaN）'));
                B.push(line('画面尺寸', vid.videoWidth ? vid.videoWidth + ' × ' + vid.videoHeight + ' px' : '0 × 0 —— 没有可解的图像轨，或画面编码本机解不了'));
                B.push(line('就绪阶段', 'readyState=' + vid.readyState + '（0 没数据／1 有元数据／2 有当前帧／3 未来几秒／4 基本够播）'));
                if (vid.videoTracks && vid.videoTracks.length != null) B.push(line('轨道接口', 'videoTracks ' + vid.videoTracks.length + ' 条、audioTracks ' + ((vid.audioTracks && vid.audioTracks.length) || 0) + ' 条'));
                else B.push(line('轨道接口', '这台浏览器不暴露 videoTracks／audioTracks（Chrome 就没实现），轨道数只能从容器头数'));
                B.push(line('播放器探测', probeCodec(vid, ['video/mp4;codecs="avc1.42E01E"', 'video/mp4;codecs="hvc1.1.6.L93.B0"', 'video/webm;codecs="vp8"', 'video/webm;codecs="vp9"', 'video/webm;codecs="av01.0.08M.08"'])));
                return { dur: dv, w: vid.videoWidth, h: vid.videoHeight };
              });
            }, function (e) {
              B.push(line('元素读取', '✗ ' + H.errText(e) + (vid.error ? '（媒体错误码 ' + vid.error.code + '：' + mediaErr(vid) + '）' : '')));
              return {};
            }));
          } else if (wantDecode) {
            jobs.push(decodeAudio(f, DECODE_MAX).then(function (d) {
              B.push(line('解码时长', fmtSec(d.dur) + '（' + d.dur.toFixed(3) + ' s）'));
              B.push(line('解码采样率', d.rate + ' Hz —— 这是 AudioContext 的工作采样率，未必是文件原生值'));
              B.push(line('解码声道', d.ch));
              B.push(line('总采样', d.len + ' 帧'));
              au.preload = 'metadata'; au.src = url; au.style.display = '';
              return metaReady(au).then(function () {
                return waitDuration(au, 4000).then(function (dv) {
                  B.push(line('元素时长', dv > 0 && isFinite(dv) ? dv.toFixed(3) + ' s' : '报不出来'));
                  return d;
                });
              }, function () { return d });
            }, function (e) {
              B.push(line('解码结果', '✗ ' + H.errText(e)));
              return null;
            }));
          } else {
            B.push(line('解码', '按界面上的勾选跳过了：只看容器头。要拿权威时长请勾上再点一次'));
          }
          if (isVid && wantDecode) {
            jobs.push(decodeAudio(f, 24 * 1024 * 1024).then(function (d) {
              B.push(line('音频轨解码', '成功：' + fmtSec(d.dur) + '、' + d.rate + ' Hz、' + d.ch + ' 声道 —— 说明这条音轨本机可解'));
              return d;
            }, function () { B.push(line('音频轨解码', '失败，或视频里根本没有音轨（这两件事从外面分不开）')); return null }));
          }

          return Promise.all(jobs).then(function (res) {
            if (!B.length) B.push(line('浏览器实测', '没有可测项'));
            // C 栏：差异与不确定性，这是本工具真正的价值所在
            var dec = res.filter(function (x) { return x && (x.dur || x.rate) })[0] || {};
            var hDur = hd.r.dur, hRate = hd.r.rate, hCh = hd.r.ch;
            if (hDur != null && dec.dur && isFinite(dec.dur)) {
              var dd = Math.abs(hDur - dec.dur);
              C.push(line('时长差异', '头部算的 ' + hDur.toFixed(3) + ' s vs 浏览器报的 ' + dec.dur.toFixed(3) + ' s → 差 ' + dd.toFixed(3) + ' s'
                + (dd <= 0.05 ? '（在正常舍入范围内）' : dd <= 1 ? '（多半是头部/尾部有非音频块或 ID3 填充，被算进了文件大小）' : '（差得有点多：头里的长度字段不可信，以浏览器为准）')));
            } else if (hDur == null && dec.dur && isFinite(dec.dur)) {
              C.push(line('时长差异', '头部窗口算不出时长，浏览器报 ' + dec.dur.toFixed(3) + ' s —— 以浏览器为准（'
                + (hd.name === 'Ogg' ? 'Ogg 的时长必须读最后一页的 granule' : hd.name === 'MP4/ISO-BMFF' ? 'moov 不在窗口里' : '该字段不在头部') + '）'));
            } else if (hDur != null && !(dec.dur > 0)) {
              C.push(line('时长差异', '只有头部算法给出 ' + hDur.toFixed(3) + ' s；浏览器报不出来（MKV／TS／缺 duration 索引的 MP4 常见），这个值来自容器自己写的字段，可信度取决于写入端'));
            }
            if (hRate && dec.rate && hRate !== dec.rate) {
              C.push(line('采样率差异', '文件原生 ' + hRate + ' Hz，浏览器解码给 ' + dec.rate + ' Hz —— decodeAudioData 会重采样到 AudioContext 的工作率，'
                + '这不是文件坏了，也不是两个真值；要「原生采样率」请认头部那一行'));
            } else if (hRate && dec.rate) C.push(line('采样率差异', '两边一致（' + hRate + ' Hz）'));
            if (hCh && dec.ch && hCh !== dec.ch) C.push(line('声道差异', '头部写 ' + hCh + '、解码报 ' + dec.ch + '：编码器把单声道复制成立体声，或反之；听感上通常等价'));
            C.push(line('不确定性', '本工具的字节解析只看 ' + win + ' B 窗口：'
              + 'MP4 的 moov 常在文件尾（非 faststart）、Ogg 的 granule 在最后一页、MKV 的 Cues 也在尾部，这三种情况下「读不到」不等于「文件没有」'));
            C.push(line('不做的事', '不转码、不修坏文件、不解 DRM（加密容器只有头部能读到，内容一律解不开）；'
              + '位率只有「恒定码率」类容器能算准，VBR 的 MP3／Opus 用文件大小除码率必然偏'));
            C.push(line('播不了怎么办', '浏览器解不了 ≠ 文件有问题：HEVC/H.265、AC-3、DTS、AVI、RM、部分 MKV 属授权或专利限制，'
              + '多数桌面浏览器不带这些解码器。先转成 MP4(H.264+AAC)／WebM(VP9+Opus) 再来读'));

            report = ['A. 从文件头读出的（字节解析，与本机解码器无关）'].concat(A, [''],
              ['B. 浏览器解码／实测得到的（能播与否以这一段为准）'], B, [''],
              ['C. 差异与不确定性'], C).join('\n');
            H.set(el, report);
            H.download(el, repName, function () {
              if (!report) throw new Error('先读取信息');
              return new Blob([report], { type: 'text/plain;charset=utf-8' });
            });
          });
        });
      });
      H.bindCopy(el, function () { return report });
    }
  });

  /* ——————————————————————————————————————————————————
   * 2. 底色替换（色键）
   * 控件 DOM 顺序（samples 只数 textarea.tool-in / input.tool-in / input.tool-num）：
   *   文件框 → 参考底色(tool-color，不取样) → 容差(tool-num[0]) → 羽化(tool-num[1]) → 填充底色(tool-color，不取样)
   *   → 模式(tool-sel，由 sampleSel 取样) → 按钮
   * 所以 samples 给两个数（容差、羽化），sampleSel 给一个（模式）。
   * 「替换为纯色」这个模式必须有第二个颜色（抠掉的旧底色 ≠ 要填的新底色），
   * 因此界面里有两个 type=color，都沿用项目里已有的 tool-color 类名，不新造 class。
   * —————————————————————————————————————————————————— */
  var MAX_SIDE = 4096, MAX_PIX = 25000000, MAXD = Math.sqrt(3) * 255;
  function hexToRgb(h) {
    var s = String(h || '').replace('#', '');
    if (s.length === 3) s = s[0] + s[0] + s[1] + s[1] + s[2] + s[2];
    if (!/^[0-9a-fA-F]{6}$/.test(s)) throw new Error('颜色必须是 #RRGGBB（当前「' + h + '」）');
    return [parseInt(s.slice(0, 2), 16), parseInt(s.slice(2, 4), 16), parseInt(s.slice(4, 6), 16)];
  }
  function rgbToHex(r, g, b) {
    return '#' + [r, g, b].map(function (v) { return Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0') }).join('');
  }
  function loadBitmap(f) {
    function viaImg() {
      return new Promise(function (res, rej) {
        var u = URL.createObjectURL(f), im = new Image();
        im.onload = function () { URL.revokeObjectURL(u); res({ src: im, w: im.naturalWidth || im.width || 0, h: im.naturalHeight || im.height || 0, close: function () { } }) };
        im.onerror = function () { URL.revokeObjectURL(u); rej(new Error('「' + (f.name || '图片') + '」解不开：浏览器不支持这种图片格式或文件已损坏（动图 GIF/APNG 只取第一帧）')) };
        im.src = u;
      });
    }
    if (typeof window.createImageBitmap !== 'function') return viaImg();
    return createImageBitmap(f).then(function (b) {
      return { src: b, w: b.width, h: b.height, close: function () { try { if (b.close) b.close() } catch (e) { } } };
    }, function () { return viaImg() });
  }

  H.def('底色替换（色键）', '图像处理', '按欧氏距离抠掉选定的底色，换成纯色或透明', '◈', {
    title: '底色替换（Canvas 逐像素色键 · 本地处理 · 不上传）',
    samples: ['22', '6'],
    sampleSel: ['替换为纯色'],
    mount: function (el) {
      el.innerHTML = '<input type="file" accept="image/*" class="tool-file" aria-label="图片文件">'
        + '<div class="tool-bar">'
        + '<label class="tool-lbl">要抠掉的底色 <input class="tool-color" type="color" value="#ffffff" aria-label="参考底色"></label>'
        + '<label class="tool-lbl">容差 <input class="tool-num" type="number" value="20" min="0" max="100" step="1" style="width:80px"></label>'
        + '<label class="tool-lbl">边缘羽化 <input class="tool-num" type="number" value="8" min="0" max="10" step="0.5" style="width:80px"></label>'
        + '</div>'
        + '<div class="tool-bar">'
        + '<label class="tool-lbl">模式 <select class="tool-sel"><option value="color" selected>替换为纯色</option><option value="alpha">抠成透明</option></select></label>'
        + '<label class="tool-lbl">替换成 <input class="tool-fill" type="color" value="#4a86e8" aria-label="填充底色"></label>'
        + '<button class="primary tool-run">执行替换</button><button class="tool-copy">复制说明</button><button class="tool-dl">下载 PNG</button>'
        + '</div>'
        + '<pre class="tool-out"></pre>'
        + '<div class="tool-out" style="padding:10px;background-image:linear-gradient(45deg,#d7d7d7 25%,transparent 25%),linear-gradient(-45deg,#d7d7d7 25%,transparent 25%),linear-gradient(45deg,transparent 75%,#d7d7d7 75%),linear-gradient(-45deg,transparent 75%,#d7d7d7 75%);background-size:16px 16px;background-position:0 0,0 8px,8px -8px,-8px 0;text-align:center">'
        + '<canvas class="m7Cv" style="max-width:100%;height:auto;display:none" aria-label="结果预览"></canvas></div>';

      var fileBox = el.querySelector('.tool-file'), cv = el.querySelector('.m7Cv');
      var blob = null, outName = 'chroma.png', note = '';

      function ctx2d() {
        var c = cv.getContext && cv.getContext('2d', { willReadFrequently: true });
        if (!c) throw new Error('当前环境不支持 Canvas 2D，无法逐像素处理');
        return c;
      }
      fileBox.onchange = function () { blob = null; H.set(el, '') };
      // 本工具用 samples 声明示例，门户不会再 toast「该准备什么文件」，所以把这句话放到初始输出里
      H.set(el, '该准备一张背景大致纯净的图片（PNG／JPG／WebP）：纯色或接近纯色的背景墙效果最好，'
        + '证件照、绿幕抠图、白底产品图都行；渐变或带纹理的背景会抠出斑块（详见结果里的能力边界）。');
      H.download(el, 'chroma-key.png', function () {
        if (!blob) throw new Error('先执行一次替换');
        return blob;
      });

      H.bind(el, function () {
        var f = pick(el, '图片文件');
        var refIn = el.querySelectorAll('.tool-color')[0], fillIn = el.querySelector('.tool-fill');
        var ref = hexToRgb(refIn.value), fill = hexToRgb(fillIn.value);
        var tol = num(el, 0, '容差'), feather = num(el, 1, '羽化');
        if (!(tol >= 0) || tol > 100) throw new Error('容差请在 0 ~ 100 之间（当前 ' + tol + '）');
        if (!(feather >= 0) || feather > 10) throw new Error('边缘羽化请在 0 ~ 10 之间（当前 ' + feather + '）');
        var mode = el.querySelector('.tool-sel').value;
        blob = null;

        return loadBitmap(f).then(function (bm) {
          if (!bm.w || !bm.h) { bm.close(); throw new Error('读到的图片尺寸是 0，文件可能已损坏') }
          var sc = Math.min(1, MAX_SIDE / Math.max(bm.w, bm.h));
          var W = Math.round(bm.w * sc), Hh = Math.round(bm.h * sc);
          if (W * Hh > MAX_PIX) { bm.close(); throw new Error('图片 ' + bm.w + '×' + bm.h + '（' + (W * Hh) + ' 像素）超过本工具 ' + MAX_PIX + ' 像素上限：'
            + '逐像素循环会长时间占满主线程。先用「图片压缩」或「图片切图」缩小后再来') }
          cv.width = W; cv.height = Hh; cv.style.display = '';
          var g = ctx2d();
          g.clearRect(0, 0, W, Hh);
          g.drawImage(bm.src, 0, 0, W, Hh);
          bm.close();
          var img = g.getImageData(0, 0, W, Hh), px = img.data, n = W * Hh;

          // 四角＋顶边中点的均值：证件照的旧底色几乎总在画面边缘，取样必须在改动像素之前做
          var pts = [[0, 0], [W - 1, 0], [0, Hh - 1], [W - 1, Hh - 1], [Math.floor(W / 2), 0]];
          var cr = 0, cg = 0, cb = 0;
          pts.forEach(function (p) {
            var q = (p[1] * W + p[0]) * 4;
            cr += px[q]; cg += px[q + 1]; cb += px[q + 2];
          });
          var cornerRgb = [cr / pts.length, cg / pts.length, cb / pts.length];
          var cornerHex = rgbToHex(cornerRgb[0], cornerRgb[1], cornerRgb[2]);
          var cornerDist = Math.sqrt(
            Math.pow(cornerRgb[0] - ref[0], 2) + Math.pow(cornerRgb[1] - ref[1], 2) + Math.pow(cornerRgb[2] - ref[2], 2));

          // 掩膜阈值：容差按「占最大欧氏距离的百分比」映射，羽化决定软过渡带宽
          var edge = (tol / 100) * MAXD;
          var band = Math.max(0, (feather / 10) * MAXD * 0.35);
          var lo = edge, hi = edge + band;
          var keyed = 0, touched = 0, transparent = 0;
          for (var i = 0; i < n; i++) {
            var o = i * 4, r = px[o], gg = px[o + 1], b = px[o + 2], a = px[o + 3];
            if (a < 8) { transparent++; continue }                       // 本来就是透明像素，不参与判断
            var dr = r - ref[0], dg = gg - ref[1], db = b - ref[2];
            var d = Math.sqrt(dr * dr + dg * dg + db * db);
            var keep;
            if (band <= 0) keep = d > edge ? 1 : 0;
            else if (d <= lo) keep = 0;
            else if (d >= hi) keep = 1;
            else { var t = (d - lo) / band; keep = t * t * (3 - 2 * t) }  // smoothstep：阈值边界不产生硬锯齿
            var w = 1 - keep;
            if (w > 0.004) touched++;
            if (w > 0.5) keyed++;
            if (mode === 'alpha') {
              px[o + 3] = Math.round(a * keep);
            } else {
              px[o] = Math.round(r * keep + fill[0] * w);
              px[o + 1] = Math.round(gg * keep + fill[1] * w);
              px[o + 2] = Math.round(b * keep + fill[2] * w);
              px[o + 3] = a;                                              // 纯色模式保持不透明
            }
          }
          g.putImageData(img, 0, 0);
          outName = base(f.name) + (mode === 'alpha' ? '_透明底.png' : '_纯色底.png');

          var pctKeyed = n ? keyed / n * 100 : 0;
          var warn = [];
          if (pctKeyed > 65) warn.push('命中了 ' + pctKeyed.toFixed(1) + '% 的画面：底色通常没这么大比例，八成把主体（衣服、脸）也吃进去了，把容差调小或先用「图片裁剪」把人头框紧');
          if (pctKeyed < 0.3) warn.push('几乎没命中（' + pctKeyed.toFixed(2) + '%）：参考色填错了或容差太小；看下面「四角均值」那个色号，那多半才是真的旧底色');
          if (transparent > 0) warn.push('原图里有 ' + transparent + ' 个透明像素（' + (transparent / n * 100).toFixed(1) + '%）已原样保留：色键只按 RGB 距离判断，不看它原本是不是透明');
          if (tol === 0) warn.push('容差 0 只有和参考色一模一样的像素会被抠掉，现实中几乎不可能，建议从 10 起');
          if (mode === 'color' && fill.join() === ref.join()) warn.push('参考色与填充色相同：这个模式下等于什么都没换，只有「抠成透明」或换一个填充色才有意义');
          if (cornerDist > edge + band + 12) warn.push('参考色离四角均值有 ' + cornerDist.toFixed(0) + ' 的欧氏距离（阈值只有 ' + (edge + band).toFixed(0) + '）：这个颜色多半不是这张图的旧底色，建议把「要抠掉的底色」改成 ' + cornerHex + ' 再跑');

          note = [
            line('图片', (f.name || '未命名') + '，原 ' + bm.w + ' × ' + bm.h + (sc < 1 ? ' → 处理尺寸 ' + W + ' × ' + Hh + '（超过 ' + MAX_SIDE + ' px 边长上限，已缩小）' : '')),
            line('参考色', refIn.value + '（rgb ' + ref.join(', ') + '）＝判定为底色的那一支颜色'),
            line('模式', mode === 'alpha' ? '抠成透明（输出 PNG 带 alpha 通道）' : '替换为纯色 ' + fillIn.value),
            line('阈值', '欧氏距离 ≤ ' + edge.toFixed(1) + ' 完全抠掉（容差 ' + tol + '%，满量程 ' + MAXD.toFixed(0) + '，即 RGB 立方体对角线）'),
            line('羽化', band > 0 ? (edge.toFixed(1) + ' ~ ' + hi.toFixed(1) + ' 之间用 smoothstep 过渡（羽化 ' + feather + '）') : '0：硬切边，放大后会有明显锯齿'),
            line('命中', keyed + ' 像素（' + pctKeyed.toFixed(2) + '%）被判定为底色；含半透明过渡的像素共 ' + touched + ' 个'),
            line('四角均值', cornerHex + '（' + Math.round(cornerRgb[0]) + ', ' + Math.round(cornerRgb[1]) + ', ' + Math.round(cornerRgb[2]) + '），与参考色相距 ' + cornerDist.toFixed(0) + ' — 证件照的旧底色通常就是这个色号，可直接抄进「要抠掉的底色」'),
            line('输出', outName + '，' + (mode === 'alpha' ? 'PNG 透明背景' : 'PNG 纯色背景') + '；请用 PNG 不要用 JPG（JPG 没有透明通道，会把透明填成白）')
          ].concat(warn.map(function (s) { return '⚠ ' + s })).concat([
            '',
            '能力边界（务必读）：',
            '这是简单色键（chroma key）：只按「像素到参考色的欧氏距离」建掩膜，没有任何语义理解，不认人、不认物体。',
            '头发丝边缘、半透明阴影、玻璃与烟雾、与背景色接近的衣服或图案，都会被一起吃掉或留下半透明残影；',
            '带渐变／噪点／纹理的背景只会抠成一块一块的斑块，靠调容差不可能干净。',
            '本工具不含人脸检测，也不会自动判断哪一侧是背景：TOOLS.md 里的「AI 抠图」与「证件照自动换底」需要服务端模型（rembg 那一类），浏览器原生 API 做不了。',
            '',
            '证件照换白底／蓝底／红底的可执行流程：',
            '1) 先用「图片裁剪」把人头与肩膀框准，把多余背景裁掉 —— 越少背景要抠，越干净；',
            '2) 参考色先抄上面「四角均值」那个色号；勾「抠成透明」跑一次，看头发边缘吃不吃；',
            '3) 容差从 10 开始，每次 +5 递增；出现主体边缘发虚就回退，并加一点羽化（4 ~ 8）；',
            '4) 干净后切「替换为纯色」，填白 #ffffff / 蓝 #4a86e8 / 红 #d93025，导出 PNG 再按需压成 JPG。'
          ]).join('\n');
          H.set(el, note);
          return blobFrom(cv, 'image/png').then(function (b) {
            if (!b || !b.size) throw new Error('画布导出的 PNG 是空的（尺寸过大或内存不足），请缩小图片后重试');
            blob = b;
            note = note + '\n' + line('实际体积', fmtSize(blob.size) + '（PNG 无损；带透明通道时比同尺寸的纯色底明显更大）');
            H.set(el, note);
            H.download(el, outName, function () { return blob });
          });
        });
      });
      H.bindCopy(el, function () { return note });
    }
  });

  /* ——————————————————————————————————————————————————
   * 3. 音频转 WebM/Opus
   * 控件 DOM 顺序：文件框 → 目标码率（唯一 tool-sel）→ 按钮
   * 同样没有 .tool-in / .tool-num：sample 用来说明该准备什么文件（门户 toast），
   * sampleSel 只有一项，对应那一个码率下拉。
   * —————————————————————————————————————————————————— */
  var REC_MAX_SEC = 900;
  function pickMime() {
    var cands = ['audio/webm;codecs=opus', 'audio/webm;codecs=libopus', 'audio/ogg;codecs=opus', 'audio/ogg'];
    var ok = [];
    for (var i = 0; i < cands.length; i++) {
      try { if (MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(cands[i])) return cands[i] } catch (e) { ok.push(cands[i]) }
    }
    return null;
  }
  function recExt(mime) { return /ogg/.test(mime) ? 'ogg' : 'webm' }
  function decodeToBuffer(file, maxBytes) {
    if (!file) return Promise.reject(new Error('文件对象丢失，请重新选择'));
    if (maxBytes && file.size > maxBytes) {
      return Promise.reject(new Error('「' + (file.name || '未命名') + '」有 ' + fmtSize(file.size) + '，超过整段解码上限 ' + fmtSize(maxBytes) + '：'
        + '转码要把音频全放进内存。先用「音频裁剪」切一段，或改服务端处理'));
    }
    return file.arrayBuffer().then(function (ab) {
      if (!ab || !ab.byteLength) throw new Error('「' + (file.name || '未命名') + '」是 0 字节空文件');
      var AC = ACtor(), ac = new AC();
      return ac.decodeAudioData(ab.slice(0), function (b) { return b }, function () { return null }).then(function (buf) {
        if (!buf) return closeAc(ac).then(function () { throw new Error('浏览器解不开这段音频：容器或编码不受支持（部分 MKV／HE-AAC／DTS／AIFF-C 常见），或文件已损坏') });
        return { ac: ac, buf: buf };
      }, function (e) {
        return closeAc(ac).then(function () { throw e });
      });
    });
  }

  H.def('音频转 WebM/Opus', '音视频处理', '浏览器实时录制转 WebM/Opus，输出与原文件体积对比', '◍', {
    title: '音频转 WebM/Opus（Web Audio + MediaRecorder · 本地转码 · 不上传）',
    sample: '该准备一个浏览器能解码的音频文件（WAV／MP3／FLAC／OGG／M4A 等）。'
      + '转码是「实时录制」：3 分钟的音频就要等 3 分钟，中途请别切走标签页。',
    sampleSel: ['64'],
    mount: function (el) {
      el.innerHTML = '<input type="file" accept="audio/*" class="tool-file" aria-label="音频文件">'
        + '<div class="tool-bar"><label class="tool-lbl">目标码率 <select class="tool-sel">'
        + '<option value="32">32 kbps（语音、播客旁白）</option><option value="64" selected>64 kbps（人声够用）</option>'
        + '<option value="96">96 kbps（一般音乐）</option><option value="128">128 kbps（较满，Opus 到这个以上收益递减）</option>'
        + '</select></label>'
        + '<button class="primary tool-run">开始转码</button><button class="tool-copy">复制说明</button><button class="tool-dl">下载结果</button></div>'
        + '<pre class="tool-out"></pre>'
        + '<div class="tool-out" style="background:#fff;padding:8px">'
        + '<audio class="m7Out" controls style="width:100%;display:none" aria-label="转码结果试听"></audio></div>';

      var fileBox = el.querySelector('.tool-file'), out = el.querySelector('.m7Out');
      var blob = null, outUrl = '', outName = 'converted.webm', note = '', running = null;

      function cleanup() {
        if (running) { try { running.stop() } catch (e) { } running = null }
        if (outUrl) { URL.revokeObjectURL(outUrl); outUrl = '' }
        out.style.display = 'none'; out.removeAttribute('src'); out.load();
      }
      fileBox.onchange = function () { cleanup(); blob = null; note = ''; H.set(el, '') };
      window.addEventListener('pagehide', function () {
        cleanup();
        if (running && running.ac) closeAc(running.ac);
      }, { once: true });

      H.bind(el, function () {
        var f = pick(el, '音频文件');
        if (!window.MediaRecorder) throw new Error('当前浏览器没有 MediaRecorder，无法录制转码（请用 Chrome／Edge／Firefox 新版；Safari 对 audio/webm 支持有限）');
        var mime = pickMime();
        if (!mime) throw new Error('这台浏览器的 MediaRecorder 不肯录 audio/webm 或 audio/ogg＋Opus：'
          + 'Safari 只录 MP4／AAC，部分精简版 Linux 浏览器没带 Opus 编码器。'
          + '请换 Chrome／Edge／Firefox，或改用「音频格式转换」（WAV）与服务端转码');
        var kbps = Number(el.querySelector('.tool-sel').value) || 64;
        cleanup();
        blob = null;
        var headU8 = null;

        return f.slice(0, 4096).arrayBuffer().then(function (hb) {
          headU8 = new Uint8Array(hb);
        }).then(function () {
          H.set(el, '正在整段解码（内存里，不外放）…');
          return decodeToBuffer(f, DECODE_MAX);
        }).then(function (r) {
          var ac = r.ac, buf = r.buf;
          if (buf.duration > REC_MAX_SEC) {
            return closeAc(ac).then(function () {
              throw new Error('音频长 ' + fmtSec(buf.duration) + ' s，超过本工具 ' + REC_MAX_SEC + ' s 上限：'
                + '录制是实时的，等这么久中途切页或锁屏就前功尽弃。先用「音频裁剪」切段，或走服务端')
            });
          }
          var dest, src, rec, chunks = [], t0 = Date.now(), timer = null, done = false;
          try { dest = ac.createMediaStreamDestination() } catch (e) {
            return closeAc(ac).then(function () { throw new Error('这台浏览器没有 createMediaStreamDestination（AudioContext 到 MediaRecorder 的桥）：' + ((e && e.message) || e)) });
          }
          try {
            src = ac.createBufferSource(); src.buffer = buf; src.connect(dest);
            rec = new MediaRecorder(dest.stream, { mimeType: mime, audioBitsPerSecond: kbps * 1000 });
          } catch (e) {
            return closeAc(ac).then(function () {
              throw new Error('创建录制器失败：' + ((e && e.message) || e) + '（' + mime + ' 与 ' + kbps + ' kbps 的组合这台机器可能不接受，换个码率或容器再试）')
            });
          }
          outName = base(f.name) + '.' + recExt(mime);
          var maxDur = buf.duration + 20;
          return new Promise(function (res, rej) {
            function stopAll() {
              if (timer) { clearInterval(timer); timer = null }
              try { if (rec.state !== 'inactive') rec.stop() } catch (e) { }
              try { src.disconnect() } catch (e) { }
              closeAc(ac);
            }
            rec.ondataavailable = function (ev) { if (ev && ev.data && ev.data.size) chunks.push(ev.data) };
            rec.onerror = function (ev) {
              if (done) return; done = true; stopAll();
              rej(new Error('录制中断：' + ((ev && (ev.error && ev.error.message)) || ev.message || '未知错误') + '（中途锁屏、切标签页或系统抢占音频设备都会这样）'));
            };
            rec.onstop = function () {
              if (done) return; done = true;
              if (timer) { clearInterval(timer); timer = null }
              if (!chunks.length) { closeAc(ac); rej(new Error('一个分块都没录到：多半是音频不足半秒或录制器被立刻抢占，请换个文件再试')); return }
              var b = new Blob(chunks, { type: mime.split(';')[0] });
              closeAc(ac);
              res({ blob: b, buf: buf, mime: mime, kbps: kbps, wall: (Date.now() - t0) / 1000, f: f });
            };
            // 先 start 录制器再启源，少这半步会丢掉开头几百毫秒
            try { rec.start(250) } catch (e) { try { rec.start() } catch (e2) { done = true; stopAll(); rej(new Error('录制器启动失败：' + ((e && e.message) || e))); return } }
            try { src.onended = function () { if (!done) setTimeout(function () { if (!done) { try { rec.stop() } catch (e) { } } }, 300) }; src.start() } catch (e) {
              done = true; stopAll(); rej(new Error('音频源启动失败：' + ((e && e.message) || e))); return
            }
            running = { stop: function () { if (!done) { try { rec.stop() } catch (e) { } } }, ac: ac };
            timer = setInterval(function () {
              if (detached(el)) { done = true; stopAll(); rej(new Error('已离开本工具，转码中止（这段没保存）')); return }
              var sec = (Date.now() - t0) / 1000;
              if (sec > maxDur) { done = true; stopAll(); rej(new Error('超过预期时长还没录完（浏览器把录制挂起了？），请重新点一次')); return }
              H.set(el, [
                line('转码中', fmtSec(sec) + ' / ' + fmtSec(buf.duration) + '（' + Math.min(100, sec / buf.duration * 100).toFixed(0) + '%）'),
                line('说明', '这是实时时长：MediaRecorder 只能跟着播放进度录，1 分钟音频就要等 1 分钟。'),
                line('注意', '声音只喂给录制器、没接扬声器，不会外放；这期间请别切走标签页或锁屏，也别在同一个页面开第二个录音／转码。')
              ].join('\n'));
            }, 250);
          });
        }).then(function (x) {
          var b = x.blob, hd = headU8 ? parseHead(headU8, x.f.size, null).r : {};
          var srcRate = hd.rate, srcCh = hd.ch;
          var bits = b.size * 8 / Math.max(0.001, x.buf.duration) / 1000;
          var ratio = x.f.size ? b.size / x.f.size : 0;
          var grow = b.size >= x.f.size;
          var pcmK = Math.round(x.buf.sampleRate * x.buf.numberOfChannels * 2 * 8 / 1000);
          var srcK = x.buf.duration > 0 ? (x.f.size * 8 / x.buf.duration / 1000) : 0;
          var whyHead, why1, why2, why3, why4;
          if (grow) {
            whyHead = '为什么反而变大（照实说）：';
            why1 = '· 通常 WAV/PCM → Opus 会大幅变小（无损 PCM 的码率约 ' + pcmK + ' kbps）。这次没变小，说明源文件本身已经是「有损」编码（MP3／AAC／Opus），'
              + '再转一次只是有损叠有损，画质只会更差，体积还搭上封装开销；';
            why2 = '· 你选的 ' + x.kbps + ' kbps 高于源文件的实际码率（' + fmtSize(x.f.size) + ' ÷ ' + x.buf.duration.toFixed(1) + ' s ≈ ' + srcK.toFixed(0) + ' kbps）：'
              + '这等于「放大着压缩」，必然变大 —— 把码率调低一档再试；';
            why3 = '· 短音频的固定开销占比很高：WebM 的 EBML 头与 Cue 索引、Opus 的每帧头、编码器 priming（预滚动）都要占地儿，几秒长的片段里这些能占到百分之几十；';
            why4 = '· 结论：这一次转换没有意义，保留原文件就好。真要瘦身，先确认源格式，再把目标码率压到源码率以下。';
          } else {
            whyHead = '为什么能变小：';
            why1 = '· 源是 WAV/PCM 时，约 ' + pcmK + ' kbps 的无损码率被压到你选的 ' + x.kbps + ' kbps，体积大致按码率比例缩小（本次实测缩到 ' + (ratio * 100).toFixed(1) + '%）；';
            why2 = '· 反过来说，短音频里 WebM 的 EBML 头与 Cue 索引这些固定开销摊不薄，占比能到百分之几十，'
              + '所以几秒的片段常常「压不动」甚至变大 —— 这是封装开销的账，不是编码器坏了；';
            why3 = '· Opus 在低码率（≤64 kbps）的人声上明显优于同码率的 MP3，中高码率的差距会迅速缩小，128 kbps 以上再涨意义不大；';
            why4 = '· 如果源本来就是 MP3／AAC 这类有损文件，这里的「变小」是拿再一次细节损失换来的，不代表质量没变。';
          }
          var lines = [
            line('输入', (x.f.name || '未命名') + ' · ' + fmtSize(x.f.size) + ' · ' + (x.f.type || 'MIME 未声明')),
            line('原生规格', (srcRate ? srcRate + ' Hz' : '采样率未知（容器头在窗口外）') + '、' + (srcCh ? srcCh + ' 声道' : '声道数未知') + '（这一行是从容器头读的）'),
            line('解码实测', x.buf.sampleRate + ' Hz、' + x.buf.numberOfChannels + ' 声道、' + x.buf.duration.toFixed(3) + ' s（AudioContext 工作率，与原生率可以不同）'),
            line('输出容器', x.mime + ' → 扩展名 .' + recExt(x.mime) + '（这台浏览器不肯录 WebM 时才会落到 ogg）'),
            line('输出体积', fmtSize(b.size) + '，平均码率实测 ' + bits.toFixed(1) + ' kbps（你指定的目标是 ' + x.kbps + ' kbps，'
              + (Math.abs(bits - x.kbps) / x.kbps > 0.25 ? '差得比较多：Opus 是自适应码率，还会算封装与静音压缩的账，不保证精确等于目标值' : '基本吻合') + '）'),
            line('体积对比', grow
              ? '✗ 反而变大了：' + fmtSize(x.f.size) + ' → ' + fmtSize(b.size) + '（×' + ratio.toFixed(2) + '）'
              : '缩小到 ' + (ratio * 100).toFixed(1) + '%（' + fmtSize(x.f.size) + ' → ' + fmtSize(b.size) + '，省 ' + fmtSize(Math.max(0, x.f.size - b.size)) + '）'),
            line('耗时', fmtSec(x.wall) + '，与音频时长 ' + fmtSec(x.buf.duration) + ' 基本一致（实时录制的必然结果）'),
            line('输出', outName + '，下方可直接试听'),
            '',
            whyHead, why1, why2, why3, why4,
            '',
            '能力边界（务必读）：',
            '· WebM/Opus 是有损编码：转完回不去，原文件的每一代细节都丢了。归档请留 WAV 或原文件，别拿转出来的文件再转一次。',
            '· 录制是实时时长，3 分钟就要等 3 分钟；切标签页、锁屏、系统抢占音频设备都会中断（本工具会报中文错，不会静默出半截文件）。',
            '· 采样率由 Opus 固定按 48 kHz 处理，输出不会保留原生 44.1 kHz —— 这不是 bug，是 Opus 的设计。',
            '· 码率只能是「目标」，不是恒定值：Opus 按内容与帧动态分配，CBR 场景（流媒体推流）请走服务端。',
            '· 要精确码率、要 AAC／MP3 请用服务端：本门户不引 lame（LGPL）与 fdkaac 之类，'
              + 'AAC／MP3 输出请用「音频格式转换」的 WAV 路线或后端 ffmpeg。',
            '· 位深／动态范围：浮点源、24 bit 源会被压到 Opus 的 16 bit 等效精度，audiophile 用途不适用。',
            '· 本工具不解密、不修坏文件；DRM 音频（如 .m4a 带加密）在解码那一步就会失败。'
          ];
          note = lines.filter(function (s) { return s !== undefined }).join('\n');
          H.set(el, note);
          blob = b;
          if (outUrl) URL.revokeObjectURL(outUrl);
          outUrl = URL.createObjectURL(blob);
          out.src = outUrl; out.style.display = '';
          H.download(el, outName, function () {
            if (!blob) throw new Error('先转码一次');
            return blob;
          });
        });
      });
      H.bindCopy(el, function () { return note });
      H.download(el, 'converted.webm', function () { if (!blob) throw new Error('先转码一次'); return blob });
    }
  });
})();
