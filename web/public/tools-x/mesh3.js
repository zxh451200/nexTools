/* NexTools 门户 · 分组「3D 格式互转 / 3D 网格分割与分件导出」（TOOLS.md ㉕ 里「格式转换」与「分割」那一半；
 * 「查看」已由 tools-x/view3d.js 完成，本文件不重复做渲染，也不 import 那个文件）。
 *
 * 全程本地：文件用 File.arrayBuffer()（老浏览器回落 FileReader）读进内存，靠 vendor/nex-three.js 里的加载器与
 * 导出器换算，不上传、不发任何外部请求。唯一例外要照实写：文本 .gltf 引用外链 .bin / 外链贴图时，
 * GLTFLoader 会按相对路径自己再发请求（我们传 path=''），本地没有那些附属文件就失败 —— 所以只保证 .glb 或贴图内嵌的 .gltf。
 *
 * 本文件不创建 WebGLRenderer：转换与分割都是纯 CPU 的几何运算（three 的导出器直接读 BufferGeometry），
 * 所以没有 rAF、没有 WebGL 上下文要释放，也不新增长驻定时器；只用一次性的 setTimeout 让进度文字先画出来。
 *
 * 导出器与加载器的形态是在 Node + vm 里实测过的（不是凭记忆）：
 *   STLExporter.parse(obj[, {binary:true}]) → 默认 ASCII 返回 string；binary 返回 DataView（84 + 面数×50 字节）
 *   OBJExporter.parse(obj)                  → string（传 mesh 与传 scene 结果一致；写 o/v/vt/vn/f/usemtl，不写 mtllib）
 *   GLTFExporter.parse(obj, onDone, onError[, opts]) → 回调式，parse() 自身返回 undefined（不是 Promise）
 *       onDone 收到：binary:true → ArrayBuffer（头 4 字节 "glTF"）；否则 → JS 对象（要自己 JSON.stringify）；
 *       文本形态的 buffer 已内嵌成 data:application/octet-stream;base64 URI（自包含，不产生外部 .bin）
 *       options 实测默认值 {binary:false, trs:false, onlyVisible:true, maxTextureSize:Infinity, animations:[], includeCustomExtensions:false}
 *       —— animations 默认是空数组，所以「保留动画」必须显式把 clip 传进去，否则 glTF 里一条动画都不会写。
 *       灯光只支持方向/点/聚三种（KHR_lights_punctual），环境光与半球光会被跳过（实测本包源码如此）。
 *   三个导出器都会应用世界矩阵（实测：mesh 平移 5 + 父组缩放 2 → OBJ 与 STL 的顶点包围盒都是 9..11）。
 *   OBJExporter/STLExporter 不判 visible（隐藏网格照样写出）；GLTFExporter 默认判（onlyVisible:true 会丢隐藏节点）。
 *   GLTFLoader.parse 只认 string / ArrayBuffer / 已解析对象，传 Uint8Array 会走到「Unsupported asset」，所以必须给 ArrayBuffer。
 *   这个包里没有 mergeGeometries（BufferGeometryUtils 只打了 toTrianglesDrawMode），合并几何与拆件全部自己实现。
 */
(function () {
  var H = window.__nexH; if (!H) return;
  var KB = 1024;
  var MAX_BYTES = 200 * KB * KB;      // 与「3D 模型查看」同口径：整个文件要一次性进内存，还要再拷一份导出结果
  var WARN_TRIS = 2000000;            // 超过这个面数先让用户确认，别把标签页钉死
  var VERIFY_TRIS = 200000;           // 超过这么多就不再做回读自检/容差对比（每一种都等于把全量数据重跑一遍）

  /* ------------------------- 门户通用小件 ------------------------- */
  function fmtSize(n) {
    if (!(n >= 0)) return '未知';
    if (n < KB) return n + ' B';
    if (n < KB * KB) return (n / KB).toFixed(1) + ' KB';
    return (n / KB / KB).toFixed(2) + ' MB';
  }
  function fmtInt(n) {
    if (!isFinite(n)) return '—';
    return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }
  function fmt(n, d) {
    if (n === null || n === undefined || !isFinite(n)) return '—';
    var s = n.toFixed(d === undefined ? 4 : d);
    if (s.indexOf('.') >= 0) s = s.replace(/0+$/, '').replace(/\.$/, '');
    return s;
  }
  // 小零件的体积容易被四舍五入成 0，按量级自动选小数位
  function fmtS(v) {
    if (!isFinite(v)) return '—';
    var a = Math.abs(v);
    if (a === 0) return '0';
    if (a >= 1000) return fmtInt(v);
    if (a >= 100) return v.toFixed(1);
    if (a >= 1) return v.toFixed(2);
    if (a >= 0.01) return v.toFixed(4);
    return String(Number(v.toPrecision(3)));
  }
  function pad(s, n) { s = String(s); while (s.length < n) s += ' '; return s }
  function options(pairs, cur) {
    return pairs.map(function (p) {
      return '<option value="' + p[0] + '"' + (p[0] === cur ? ' selected' : '') + '>' + H.escHtml(p[1]) + '</option>';
    }).join('');
  }
  function selAt(el, i) { var a = el.querySelectorAll('.tool-sel'); return a[i] ? a[i].value : ''; }
  function numAt(el, i) { var a = el.querySelectorAll('.tool-num'); return a[i] ? a[i].value : ''; }
  function chk(el, id) { var n = el.querySelector('#' + id); return !!(n && n.checked); }
  function pick(el, what) {
    var box = el.querySelector('.tool-file'), f = box && box.files && box.files[0];
    if (!f) throw new Error('请先选择' + (what || '模型文件'));
    return f;
  }
  function readBuf(f) {
    if (f.arrayBuffer) return f.arrayBuffer();
    return new Promise(function (res, rej) {
      var r = new FileReader();
      r.onload = function () { res(r.result) };
      r.onerror = function () { rej(new Error('文件读不出来（可能被系统占用、正在同步或已移动）')) };
      r.readAsArrayBuffer(f);
    });
  }
  function say(el, msg) { H.set(el, msg); return new Promise(function (r) { setTimeout(r, 20) }) }
  // 长循环里让出主线程：导出器本身同步、中途让不出去，但至少能让「正在…」这行字先画出来
  function step() { return new Promise(function (r) { setTimeout(r, 0) }) }
  function safeBase(name) {
    var s = String(name || 'model').replace(/\.[^.]*$/, '').replace(/[^\w一-鿿-]+/g, '_').slice(0, 40);
    return s || 'model';
  }
  function extOf(n) { var m = /\.([a-z0-9]+)$/i.exec(String(n || '')); return m ? m[1].toLowerCase() : '' }
  // 实测 JSZip.file() 同名会「静默覆盖」（塞两次 a.txt 只剩最后一条）→ 分件导出时丢一件不可接受，先保证条目名唯一
  function uniqName(used, stem, ext) {
    var name = stem + ext, i = 2;
    while (used.has(name)) name = stem + '-' + (i++) + ext;
    used.add(name);
    return name;
  }
  function disposeAll(set) {
    if (!set) return;
    set.forEach(function (o) { try { if (o && o.dispose) o.dispose() } catch (e) { } });
    try { set.clear() } catch (e) { }
  }

  // three 抛的是英文原文，逐条落到「怎么办」；命不中回落到门户统一口径
  var E3 = [
    ['Unsupported asset', '不是 glTF 2.0（版本过老，或这文件其实不是 gltf/glb），请在源头软件里重新导出为 glTF 2.0 / .glb'],
    ['Unknown file format', '这个 STL 既不是合法二进制也不是 ASCII（头部对不上），可能被截断或改过扩展名'],
    ['Unknown format', '容器头识别不了：FBX 需要 Kaydara 头且版本 ≥ 7000，老 FBX 请另存为 2013/2016 或先转成 .glb'],
    ['FBX version not supported', 'FBX 版本过老（<7000），three 读不了，请在源头软件里另存为 2013/2016 或导成 .glb'],
    ['KHR_DRACO', '这份 GLB 用了 Draco 压缩，本包没内置解码器，导出时请关掉几何压缩'],
    ['KHR_texture_basisu', '这份 GLB 用了 KTX2/Basis 贴图，本包没内置转码器，请导出为普通 PNG/JPG 贴图'],
    ['KHR_mesh_quantization', '这份 GLB 用了 meshopt 量化，本包没内置解码器，请导出时关闭该扩展'],
    ['MeshoptDecoder', '这份 GLB 用了 meshopt 压缩，本包没内置解码器'],
    ['No valid image data', '贴图数据取不到：外链贴图或 .gltf 附属文件缺失，请改用 .glb（贴图内嵌）'],
    ['Could not export animation track', '动画轨道指向的节点不在导出树里（多半勾了「合并为一个网格」又保留动画），取消其中一个再试'],
    ['webgl', '当前浏览器/显卡驱动拿不到 WebGL 上下文。本工具不需要渲染，只解析几何；如果连解析都失败，请先确认文件本身没坏']
  ];
  function err3(e) {
    var msg = (e && e.message) || String(e);
    for (var i = 0; i < E3.length; i++) {
      if (msg.indexOf(E3[i][0]) >= 0) return E3[i][1] + '（原文：' + msg.slice(0, 140) + '）';
    }
    return H.errText(e);
  }

  /* ------------------------- 容器嗅探 ------------------------- */
  // 不靠扩展名（改过名的文件太常见），两者对不上时把「按内容走」写进报告
  function sniff(buf) {
    try {
      var len = buf.byteLength;
      if (len < 4) return '';
      var dv = new DataView(buf);
      var head = H.text(new Uint8Array(buf, 0, Math.min(16, len)));
      if (head.slice(0, 4) === 'glTF') return 'glb';
      if (/^\s*FBX/.test(head) || /Kaydara FBX Binary/.test(head)) return 'fbx';
      var faces = len >= 84 ? dv.getUint32(80, true) : 0;
      if (faces > 0 && 84 + faces * 50 === len) return 'stl-bin';
      var txt = H.text(new Uint8Array(buf, 0, Math.min(len, 4096)));
      if (/facet\s+normal/.test(txt) || /endsolid/.test(txt)) return 'stl-ascii';
      if (/^\s*\{/.test(txt) && /"asset"/.test(txt)) return 'gltf';
      if (/^\s*(v|vn|vt|f|o|g|s|usemtl|mtllib)\s/m.test(txt)) return 'obj';
      return '';
    } catch (e) { return '' }
  }

  /* ------------------------- 解析 ------------------------- */
  function parseModel(NT, name, buf) {
    var det = sniff(buf), ext = extOf(name);
    var how = '扩展名 .' + (ext || '无') + ' + 内容嗅探 ' + (det || '未识别');
    if (det && ext && det !== ext && !(ext === 'stl' && (det === 'stl-bin' || det === 'stl-ascii')) && !(ext === 'glb' && det === 'glb') && !(ext === 'gltf' && det === 'gltf')) {
      how += '（两者不一致 → 按内容嗅探走）';
    }
    if (det === 'glb' || det === 'gltf' || ext === 'glb' || ext === 'gltf') {
      var isBin = det === 'glb' || (det === '' && ext === 'glb');
      // 实测：GLTFLoader.parse 认 string（自己 JSON.parse）与 ArrayBuffer，不认 Uint8Array
      var input = isBin ? buf : H.text(new Uint8Array(buf));
      return new Promise(function (res, rej) {
        try {
          new NT.GLTFLoader().parse(input, '', function (g) {
            res({ root: g.scene || g.scenes[0], clips: (g && g.animations) || [], kind: isBin ? 'GLB（二进制 glTF）' : 'glTF（文本 JSON）', how: how });
          }, rej);
        } catch (e) { rej(e) }
      });
    }
    if (det === 'obj' || ext === 'obj') {
      var grp = new NT.OBJLoader().parse(H.text(new Uint8Array(buf)));
      return Promise.resolve({ root: grp, clips: [], kind: 'OBJ（几何 + 顶点法线 + UV；.mtl 不读）', how: how });
    }
    if (det === 'stl-bin' || det === 'stl-ascii' || ext === 'stl') {
      var geo = new NT.STLLoader().parse(buf);
      var mesh = new NT.Mesh(geo, new NT.MeshStandardMaterial({ name: 'stl-default' }));
      mesh.name = safeBase(name);
      return Promise.resolve({ root: mesh, clips: [], kind: det === 'stl-ascii' ? 'STL（ASCII 文本）' : (det === 'stl-bin' ? 'STL（二进制）' : 'STL（按扩展名走，内容嗅探没定性）'), how: how });
    }
    if (det === 'fbx' || ext === 'fbx') {
      var f = new NT.FBXLoader().parse(buf, '');
      return Promise.resolve({ root: f, clips: (f && f.animations) || [], kind: 'FBX', how: how });
    }
    throw new Error('认不出这个文件的容器：扩展名 .' + (ext || '无') + '，内容嗅探也没命中 glTF/GLB/OBJ/STL/FBX 任何一种。可用：.glb（首选）/ .gltf（贴图需内嵌）/ .obj / .stl / .fbx');
  }

  /* ------------------------- 场景扫描 ------------------------- */
  function scan(NT, root, clips) {
    root.updateMatrixWorld(true);
    var s = {
      meshes: [], names: [], geos: [], verts: 0, tris: 0, indexed: 0, withNormal: 0, withUV: 0, withColor: 0,
      attrs: {}, mats: [], namedMats: 0, texs: 0, lights: 0, cameras: 0, lines: 0, skinned: 0, morph: 0, invisible: 0, clips: (clips || []).length
    };
    var seenG = new Set(), seenM = new Set(), seenT = new Set();
    root.traverse(function (o) {
      if (o.isLight) s.lights++;
      if (o.isCamera) s.cameras++;
      if (o.isLine || o.isPoints || o.isSprite) s.lines++;
      if (o.visible === false) s.invisible++;
      if (o.isSkinnedMesh) s.skinned++;
      if (o.morphTargetInfluences && o.morphTargetInfluences.length) s.morph++;
      if (!o.isMesh || !o.geometry) return;
      s.meshes.push(o);
      s.names.push(o.name || '未命名');
      var g = o.geometry;
      if (!seenG.has(g)) {
        seenG.add(g); s.geos.push(g);
        var p = g.getAttribute('position');
        if (p) { s.verts += p.count; s.tris += g.index ? Math.floor(g.index.count / 3) : Math.floor(p.count / 3) }
        if (g.index) s.indexed++;
        Object.keys(g.attributes).forEach(function (k) { s.attrs[k] = (s.attrs[k] || 0) + 1 });
        if (g.getAttribute('normal')) s.withNormal++;
        if (g.getAttribute('uv') || g.getAttribute('uv2')) s.withUV++;
        if (g.getAttribute('color')) s.withColor++;
      }
      var list = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : [];
      for (var i = 0; i < list.length; i++) {
        var mt = list[i];
        if (!mt || seenM.has(mt)) continue;
        seenM.add(mt); s.mats.push(mt);
        if (mt.name) s.namedMats++;
        ['map', 'emissiveMap', 'normalMap', 'metalnessMap', 'roughnessMap', 'aoMap', 'alphaMap', 'bumpMap', 'displacementMap', 'lightMap', 'specularMap'].forEach(function (k) {
          var t = mt[k]; if (!t || seenT.has(t)) return;
          seenT.add(t); s.texs++;
        });
      }
    });
    var box = new NT.Box3().setFromObject(root);
    s.empty = box.isEmpty();
    s.size = s.empty ? null : box.getSize(new NT.Vector3());
    s.diag = s.empty ? 1 : s.size.length();
    return s;
  }
  function sizeStr(s) { return s.empty ? '读不到（Box3 为空）' : 'X ' + fmt(s.size.x) + ' · Y ' + fmt(s.size.y) + ' · Z ' + fmt(s.size.z) + '（对角线 ' + fmt(s.diag) + '）' }
  function attrSummary(s) {
    var ks = Object.keys(s.attrs || {}).sort();
    return ks.length ? ks.map(function (k) { return k + '(' + s.attrs[k] + ')' }).join(' ') : '无属性';
  }

  /* ------------------------- 几何工具 ------------------------- */
  // 烘世界变换：索引几何先展平（toNonIndexed 返回新几何），非索引的克隆一份，都不动源几何
  function bakeGeo(NT, mesh, owned) {
    var g = mesh.geometry;
    var out = g.index ? g.toNonIndexed() : g.clone();
    out.applyMatrix4(mesh.matrixWorld);
    if (owned) owned.add(out);
    return out;
  }
  // 合并成一份非索引几何：属性只保留「所有输入几何都有」的交集，交集之外的属性会丢（照实写进报告）
  function mergeGeos(NT, gs, owned) {
    var valid = gs.filter(function (g) { return g && g.getAttribute('position') });
    if (!valid.length) return null;
    var names = ['position', 'normal', 'uv', 'uv2', 'color'].filter(function (n) { return valid.every(function (g) { return !!g.getAttribute(n) }) });
    var dropped = [];
    valid.forEach(function (g) {
      Object.keys(g.attributes).forEach(function (n) {
        if (names.indexOf(n) < 0 && dropped.indexOf(n) < 0) dropped.push(n);
      });
    });
    var total = 0;
    valid.forEach(function (g) { total += g.getAttribute('position').count });
    var out = new NT.BufferGeometry();
    names.forEach(function (n) {
      var proto = valid[0].getAttribute(n), arr = new Float32Array(total * proto.itemSize), off = 0;
      valid.forEach(function (g) {
        var a = g.getAttribute(n);
        arr.set(a.array.subarray(a.offset || 0, ((a.offset || 0) + a.count * a.itemSize)), off * a.itemSize);
        off += a.count;
      });
      out.setAttribute(n, new NT.Float32BufferAttribute(arr, proto.itemSize, proto.normalized));
    });
    out.computeBoundingBox();
    if (owned) owned.add(out);
    return { geo: out, kept: names, dropped: dropped, verts: total };
  }
  // 顶点量化：tol = 0 时按坐标原值（严格），tol > 0 时按 round(坐标/容差) 聚类 —— 与「STL 网格体检与重量估算」同一口径
  function quantKey(x, y, z, tol) {
    return tol > 0 ? (Math.round(x / tol) + '|' + Math.round(y / tol) + '|' + Math.round(z / tol)) : (x + '|' + y + '|' + z);
  }
  function vertexIds(geo, tol) {
    var p = geo.getAttribute('position');
    if (!p) return null;
    var A = p.array, s = p.itemSize, o = p.offset || 0, n = p.count;
    var map = new Map(), ids = new Uint32Array(n), ux = new Float64Array(n), uy = new Float64Array(n), uz = new Float64Array(n), uniq = 0, bad = 0;
    for (var i = 0; i < n; i++) {
      var x = A[i * s + o], y = A[i * s + o + 1], z = A[i * s + o + 2];
      if (!(isFinite(x) && isFinite(y) && isFinite(z))) { bad++; ids[i] = 4294967295; continue }
      var k = quantKey(x, y, z, tol);
      var id = map.get(k);
      if (id === undefined) { id = uniq; map.set(k, id); ux[id] = x; uy[id] = y; uz[id] = z; uniq++ }
      ids[i] = id;
    }
    return { ids: ids, ux: ux, uy: uy, uz: uz, uniq: uniq, bad: bad, count: n };
  }
  var BAD = 4294967295;
  function triVerts(geo, t, ids) {
    if (geo.index) return [ids[geo.index.getX(t * 3)], ids[geo.index.getX(t * 3 + 1)], ids[geo.index.getX(t * 3 + 2)]];
    return [ids[t * 3], ids[t * 3 + 1], ids[t * 3 + 2]];
  }
  function triTotal(geo, vi) { return geo.index ? Math.floor(geo.index.count / 3) : Math.floor(vi.count / 3) }
  // 连通分量：并查集，共享同一个（量化后）顶点的三角形归为一件
  function components(geo, triN, vi) {
    var parent = new Uint32Array(vi.uniq), i;
    for (i = 0; i < vi.uniq; i++) parent[i] = i;
    function find(a) { while (parent[a] !== a) { parent[a] = parent[parent[a]]; a = parent[a] } return a }
    function union(a, b) { a = find(a); b = find(b); if (a !== b) parent[b] = a }
    for (i = 0; i < triN; i++) {
      var v = triVerts(geo, i, vi.ids);
      if (v[0] === BAD || v[1] === BAD || v[2] === BAD) continue;
      union(v[0], v[1]); union(v[1], v[2]);
    }
    var buckets = new Map(), order = [];
    for (var k = 0; k < triN; k++) {
      var w = triVerts(geo, k, vi.ids);
      var key = (w[0] === BAD) ? 'bad' : String(find(w[0]));
      var arr = buckets.get(key);
      if (!arr) { arr = []; buckets.set(key, arr); order.push(key) }
      arr.push(k);
    }
    return order.map(function (key) { return { root: key, tris: buckets.get(key) } });
  }
  // 按包围盒在某轴等分：三角形按「重心落进哪一段」整片归属，绝不切开三角形 → 不产生新顶点，但切面是开的
  function sliceAxis(geo, triN, vi, axis, n, bb) {
    var ai = axis === 'x' ? 0 : axis === 'y' ? 1 : 2;
    var lo = ai === 0 ? bb.min.x : ai === 1 ? bb.min.y : bb.min.z;
    var hi = ai === 0 ? bb.max.x : ai === 1 ? bb.max.y : bb.max.z;
    var w = (hi - lo) / n; if (!(w > 0)) w = 1;
    var buckets = [], i;
    for (i = 0; i < n; i++) buckets.push({ root: 'seg' + i, tris: [], lo: lo + i * w, hi: lo + (i + 1) * w });
    var ux = vi.ux, uy = vi.uy, uz = vi.uz, ids = vi.ids;
    for (i = 0; i < triN; i++) {
      var v = triVerts(geo, i, ids);
      var cx = (ux[v[0]] + ux[v[1]] + ux[v[2]]) / 3;
      var cy = (uy[v[0]] + uy[v[1]] + uy[v[2]]) / 3;
      var cz = (uz[v[0]] + uz[v[1]] + uz[v[2]]) / 3;
      var c = ai === 0 ? cx : ai === 1 ? cy : cz;
      var idx = Math.floor((c - lo) / w); if (idx < 0) idx = 0; if (idx >= n) idx = n - 1;
      buckets[idx].tris.push(i);
    }
    return buckets;
  }
  // 从三角形下标表造一份独立的非索引几何（src 必须已烘好世界变换，这里只抄坐标）
  function geoFromTris(NT, src, tris, owned) {
    var np = src.getAttribute('position');
    if (!np) throw new Error('这份几何没有 position 属性，拆不出件');
    var names = Object.keys(src.attributes);
    var per = names.map(function (n) { return src.getAttribute(n) });
    var store = per.map(function (a) { return new Float32Array(tris.length * 3 * a.itemSize) });
    var idx = src.index;
    for (var i = 0; i < tris.length; i++) {
      for (var q = 0; q < 3; q++) {
        var sv = idx ? idx.getX(tris[i] * 3 + q) : (tris[i] * 3 + q);
        for (var j = 0; j < per.length; j++) {
          var a = per[j], isz = a.itemSize, dst = store[j], base = (i * 3 + q) * isz, src0 = sv * isz + (a.offset || 0);
          for (var c = 0; c < isz; c++) dst[base + c] = a.array[src0 + c];
        }
      }
    }
    var out = new NT.BufferGeometry();
    for (var k = 0; k < per.length; k++) out.setAttribute(names[k], new NT.Float32BufferAttribute(store[k], per[k].itemSize, per[k].normalized));
    out.computeBoundingBox();
    out.computeBoundingSphere();
    if (owned) owned.add(out);
    return out;
  }
  // 量一件：面数/顶点数/尺寸/体积（带符号四面体求和，口径与「STL 网格体检」一致）+ 开口边数量
  function measure(NT, geo, tol) {
    var vi = vertexIds(geo, tol);
    if (!vi) throw new Error('这份几何没有 position 属性，量不出来');
    var triN = triTotal(geo, vi), ids = vi.ids, ux = vi.ux, uy = vi.uy, uz = vi.uz;
    var vol6 = 0, area2 = 0, degen = 0, skipped = 0, open = 0, pair = 0, many = 0;
    var span = vi.uniq + 1, edges = new Map();
    for (var t = 0; t < triN; t++) {
      var v = triVerts(geo, t, ids);
      if (v[0] === BAD || v[1] === BAD || v[2] === BAD) { skipped++; continue }
      var ax = ux[v[0]], ay = uy[v[0]], az = uz[v[0]];
      var bx = ux[v[1]], by = uy[v[1]], bz = uz[v[1]];
      var cx = ux[v[2]], cy = uy[v[2]], cz = uz[v[2]];
      var k1 = v[0] < v[1] ? v[0] * span + v[1] : v[1] * span + v[0];
      var k2 = v[1] < v[2] ? v[1] * span + v[2] : v[2] * span + v[1];
      var k3 = v[2] < v[0] ? v[2] * span + v[0] : v[0] * span + v[2];
      edges.set(k1, (edges.get(k1) || 0) + 1);
      edges.set(k2, (edges.get(k2) || 0) + 1);
      edges.set(k3, (edges.get(k3) || 0) + 1);
      var ex = bx - ax, ey = by - ay, ez = bz - az, fx = cx - ax, fy = cy - ay, fz = cz - az;
      var crx = ey * fz - ez * fy, cry = ez * fx - ex * fz, crz = ex * fy - ey * fx;
      vol6 += ax * crx + ay * cry + az * crz;
      area2 += Math.sqrt(crx * crx + cry * cry + crz * crz);
      if (crx === 0 && cry === 0 && crz === 0) degen++;
    }
    edges.forEach(function (c) { if (c === 1) open++; else if (c === 2) pair++; else many++ });
    var bb = geo.boundingBox;
    if (!bb) { geo.computeBoundingBox(); bb = geo.boundingBox }
    var size = { x: bb ? bb.max.x - bb.min.x : 0, y: bb ? bb.max.y - bb.min.y : 0, z: bb ? bb.max.z - bb.min.z : 0 };
    return {
      tris: triN, verts: vi.count, uniq: vi.uniq, bad: vi.bad, skipped: skipped, degen: degen,
      open: open, pair: pair, many: many, vol: vol6 / 6, area: area2 / 2, size: size,
      diag: Math.sqrt(size.x * size.x + size.y * size.y + size.z * size.z)
    };
  }

  /* ------------------------- 导出 ------------------------- */
  function gltfExport(NT, obj, opts) {
    return new Promise(function (res, rej) {
      var settled = false;
      function ok(r) { if (settled) return; settled = true; res(r) }
      function bad(e) { if (settled) return; settled = true; rej(e || new Error('GLTFExporter 报了 onError，但没给原因')) }
      try { new NT.GLTFExporter().parse(obj, ok, bad, opts) } catch (e) { bad(e) }
    });
  }
  function dataViewBytes(dv) {
    var out = new ArrayBuffer(dv.byteLength);
    new Uint8Array(out).set(new Uint8Array(dv.buffer, dv.byteOffset || 0, dv.byteLength));
    return out;
  }
  var TARGETS = [['glb', 'GLB（二进制 glTF，贴图内嵌）'], ['gltf', 'glTF（文本 JSON，buffer 内嵌成 data URI）'], ['obj', 'OBJ（文本几何）'], ['stl', 'STL（ASCII 文本）'], ['stl-bin', 'STL（二进制）']];
  var TARGET_EXT = { glb: '.glb', gltf: '.gltf', obj: '.obj', stl: '.stl', 'stl-bin': '.stl' };
  var TARGET_MIME = { glb: 'model/gltf-binary', gltf: 'model/gltf+json;charset=utf-8', obj: 'text/plain;charset=utf-8', stl: 'text/plain;charset=utf-8', 'stl-bin': 'application/octet-stream' };
  var TARGET_LABEL = { glb: 'GLB', gltf: 'glTF 文本', obj: 'OBJ', stl: 'STL ASCII', 'stl-bin': 'STL 二进制' };
  var TARGET_TAG = { glb: 'glb', gltf: 'gltf', obj: 'obj', stl: 'stl-ascii', 'stl-bin': 'stl-bin' };

  // 造导出树：可选「合并为一个网格」「丢弃材质与贴图」「移除灯光/相机」，外面再套一层缩放 Group。
  // 除合并路径产出新几何（进 owned，用完 dispose）外，一律在 root.clone() 上动刀，绝不改源场景（用户可能连点几次）。
  function buildExportTree(NT, root, cfg, keep, owned) {
    var holder = new NT.Group();
    holder.name = 'converted';
    var plain = null, src;
    var needTree = cfg.merge || cfg.noMat || !keep.aux;
    if (cfg.merge) {
      root.updateMatrixWorld(true);
      var gs = [];
      root.traverse(function (o) { if (o.isMesh && o.geometry && o.geometry.getAttribute('position')) gs.push(bakeGeo(NT, o, owned)) });
      if (!gs.length) throw new Error('这个模型里没有任何带 position 的网格，合不出东西');
      var mg = mergeGeos(NT, gs, owned);
      gs.forEach(function (g) { owned.delete(g) });
      owned.add(mg.geo);
      plain = new NT.MeshStandardMaterial({ name: 'merged' });
      holder.add(new NT.Mesh(mg.geo, plain));
      cfg._mergeInfo = mg;
      src = null;
    } else {
      src = needTree ? root.clone(true) : root;
      if (cfg.noMat) {
        plain = new NT.MeshStandardMaterial({ name: 'plain' });
        src.traverse(function (o) { if (o.isMesh) o.material = plain });
      }
      if (!keep.aux) {
        var kill = [];
        src.traverse(function (o) { if (o.isLight || o.isCamera || o.isLine || o.isPoints || o.isSprite) kill.push(o) });
        kill.forEach(function (o) { if (o.parent) o.parent.remove(o) });
      }
      holder.add(src);
    }
    if (cfg.scale !== 1) holder.scale.set(cfg.scale, cfg.scale, cfg.scale);
    holder.updateMatrixWorld(true);
    return { tree: holder, plain: plain };
  }

  async function doExport(NT, tree, clips, target, keepAnim) {
    if (target === 'stl') return { text: String(new NT.STLExporter().parse(tree)), bytes: null };
    if (target === 'stl-bin') return { text: null, bytes: dataViewBytes(new NT.STLExporter().parse(tree, { binary: true })) };
    if (target === 'obj') return { text: String(new NT.OBJExporter().parse(tree)), bytes: null };
    var opts = { binary: target === 'glb', onlyVisible: true };
    if (keepAnim && clips && clips.length) opts.animations = clips.slice();
    var r = await gltfExport(NT, tree, opts);
    if (target === 'glb') {
      if (!r || (r.byteLength === undefined)) throw new Error('GLTFExporter 的 binary 回调没给 ArrayBuffer（拿到的是 ' + (r && r.constructor ? r.constructor.name : typeof r) + '），这份结果不能用');
      return { text: null, bytes: r instanceof ArrayBuffer ? r : dataViewBytes(new DataView(r.slice(0))) };
    }
    return { text: typeof r === 'string' ? r : JSON.stringify(r, null, 2), bytes: null };
  }

  // 回读自检：把刚导出的结果用对应加载器再读一遍，核对三角面与包围盒（实测过的入口形态）
  async function verify(NT, target, res) {
    var obj;
    if (target === 'stl' || target === 'stl-bin') {
      var buf = res.bytes != null ? res.bytes : (function () { var e = new TextEncoder().encode(res.text); var b = new ArrayBuffer(e.length); new Uint8Array(b).set(e); return b })();
      obj = new NT.Mesh(new NT.STLLoader().parse(buf), null);
    } else if (target === 'obj') {
      obj = new NT.OBJLoader().parse(res.text);
    } else if (target === 'glb') {
      var g = await new Promise(function (ok, bad) { new NT.GLTFLoader().parse(res.bytes, '', ok, bad) });
      obj = g.scene || g.scenes[0];
    } else {
      var g2 = await new Promise(function (ok, bad) { new NT.GLTFLoader().parse(res.text, '', ok, bad) });
      obj = g2.scene || g2.scenes[0];
    }
    return scan(NT, obj, []);
  }

  /* ------------------------- 丢失清单 ------------------------- */
  function losses(src, target, cfg, keep) {
    var L = [];
    var has = {
      mat: src.mats.length > 0, tex: src.texs > 0, uv: src.withUV > 0, color: src.withColor > 0,
      hier: src.meshes.length > 1, anim: src.clips > 0, skin: src.skinned > 0, morph: src.morph > 0,
      light: src.lights > 0, cam: src.cameras > 0, line: src.lines > 0
    };
    function lost(w, why) { L.push('  丢 ' + w + '：' + why) }
    function kept(w, how) { L.push('  留 ' + w + '：' + how) }
    if (target === 'stl' || target === 'stl-bin') {
      if (has.mat && !cfg.noMat) lost('材质 ' + src.mats.length + ' 份（连名字一起）', 'STL 格式里根本没有材质字段');
      if (has.tex) lost('贴图 ' + src.texs + ' 张', 'STL 不存贴图');
      if (has.uv) lost('UV 坐标（' + src.withUV + '/' + src.geos.length + ' 份几何有）', 'STL 不存 UV');
      if (has.color) lost('顶点色', 'STL 不存顶点色');
      if (has.hier) lost('装配层级与节点名', 'STL 只有一串拍平的 facet，' + src.meshes.length + ' 个网格会被合成一份');
      if (has.anim) lost('动画 ' + src.clips + ' 条', 'STL 没有动画概念');
      if (has.skin) lost('骨骼与蒙皮（' + src.skinned + ' 个蒙皮网格）', 'STL 只有静态三角面，导出用的是绑定姿势');
      if (has.morph) lost('形变目标 morph target', 'STL 只有静态三角面');
      if (has.light) lost('灯光 ' + src.lights + ' 盏', 'STL 不存灯光');
      if (has.cam) lost('相机 ' + src.cameras + ' 台', 'STL 不存相机');
      if (has.line) lost('线/点/面片对象 ' + src.lines + ' 个', 'STL 只能表达三角形，非三角面对象无法写出');
      kept('几何（三角面）', '世界变换已烘进顶点坐标；法线变成「每面一条」，顶点平滑（同一顶点多条法线）信息没了');
      L.push('  STL 天生没有的属性（不是这次转换弄丢的，是格式本身没有）：颜色 / 材质 / UV / 贴图 / 顶点色 /');
      L.push('            装配层级 / 骨骼与蒙皮 / 动画 / 相机 / 灯光 / 单位 / 坐标系 —— 它的全部内容就是「一堆带面法线的三角形」。');
      L.push('  单位：STL 不写单位，数值原样搬。切片软件一般按毫米解释，glTF 那一侧按米；源头若是米就差了 1000 倍量级，');
      L.push('        本工具不猜单位也不换算，只报数值本身。');
    } else if (target === 'obj') {
      if (has.tex) lost('贴图与材质参数（' + src.texs + ' 张贴图）', 'OBJExporter 只写一行 usemtl 名字，不生成 .mtl（实测输出里没有 mtllib），粗糙度/金属度/颜色都读不回来');
      if (has.anim) lost('动画 ' + src.clips + ' 条', 'OBJ 没有动画概念');
      if (has.skin) lost('骨骼与蒙皮', 'OBJ 只有静态 v/vt/vn/f；导出用的是绑定姿势');
      if (has.morph) lost('形变目标', 'OBJ 只有静态几何');
      if (has.light) lost('灯光 ' + src.lights + ' 盏', 'OBJ 不存灯光');
      if (has.cam) lost('相机 ' + src.cameras + ' 台', 'OBJ 不存相机');
      if (has.hier) lost('装配层级', 'OBJ 只剩 o 分组名；父子变换已烘进顶点数值（实测：父组缩放 2 + 平移 5 → 顶点直接写成 9..11）');
      kept('几何与顶点法线', 'v / vn / f（非索引三角形展开写）');
      kept('UV', '实测 OBJExporter 会写 vt（一个带 UV 的盒子出 48 行 vt），但没有 .mtl 时下游多半忽略它');
      kept('材质名', 'usemtl 行保留 ' + (src.namedMats || src.mats.length) + ' 个名字，只当分组线索');
      L.push('  单位/坐标系：OBJ 不带单位也没有单位约定，数值原样搬；Z-up 的源文件转完还是 Z-up 的数值。');
    } else {
      kept('几何与层级', 'glTF 用 nodes/meshes/accessors，父子变换保留为节点 TRS（不烘平，除非你勾了「合并」）');
      kept('材质与贴图', target === 'glb' ? '内嵌进 GLB 的 BIN chunk（源里有 ' + src.texs + ' 张贴图）' : '贴图与 buffer 都以 data URI 内嵌进 JSON（实测本包不产生外部 .bin，也不写 .mtl）');
      kept('UV 与顶点法线', 'glTF 的 TEXCOORD_0 / NORMAL');
      if (has.color) kept('顶点色', 'glTF 的 COLOR_0');
      if (has.skin) kept('骨骼与蒙皮（' + src.skinned + ' 个蒙皮网格）', 'glTF 的 skins / joints');
      if (has.morph) kept('形变目标', 'glTF 的 targets');
      if (has.anim) {
        if (keep.anim) kept('动画 ' + src.clips + ' 条', '已把 clip 显式传给导出器（实测 options.animations 默认是 []，不传就一条都不写）');
        else lost('动画 ' + src.clips + ' 条', '按勾选移除（而且 glTFExporter 默认不写动画，必须显式传）');
      }
      if (has.light) {
        if (keep.aux) kept('灯光', '只有方向光/点光/聚光走 KHR_lights_punctual；环境光与半球光会被跳过（实测本包源码只处理这三种）');
        else lost('灯光 ' + src.lights + ' 盏', '按勾选移除');
      }
      if (has.cam) { if (keep.aux) kept('相机', 'glTF 本身有 cameras 节点'); else lost('相机 ' + src.cameras + ' 台', '按勾选移除') }
      if (has.line) lost('线/点/面片对象 ' + src.lines + ' 个', 'glTF 网格只支持三角面 primitive');
      if (cfg.noMat) lost('材质与贴图', '按勾选换成了一份内置无贴图材质');
      if (cfg.merge) lost('层级/材质分组/蒙皮与动画绑定', '已合成一份几何');
      L.push('  单位/坐标系：glTF 的约定是「Y 轴向上、右手系、米」，但约定不是强制字段，文件里没有单位。');
      L.push('            本工具不改数值、不换轴：源文件若是 Z-up（很多 CAD/DCC 默认）转成 glTF 后仍会被查看器按 Y-up 摆，');
      L.push('            要真的改正朝向，请在 Blender 里 Apply Rotation 之后再导出。');
      L.push('  ' + (src.invisible ? '实测差异：这份文件里有 ' + src.invisible + ' 个 visible=false 的节点，GLTFExporter（onlyVisible 默认 true）会把它们丢掉，' : '实测：GLTFExporter 默认 onlyVisible=true，隐藏节点会被丢掉，')
        + '而 OBJ/STL 导出器根本不判可见性，隐藏网格照样写进文件 —— 三种目标对「隐藏」的处理不一致。');
    }
    if (cfg.merge && (target === 'glb' || target === 'gltf' || target === 'obj')) {
      L.push('  勾了「合并为一个网格」：' + src.meshes.length + ' 个网格 → 1 份几何，保留属性 ' + (cfg._mergeInfo ? cfg._mergeInfo.kept.join('、') : '—')
        + (cfg._mergeInfo && cfg._mergeInfo.dropped.length ? '，因并非所有几何都有而被一起丢掉：' + cfg._mergeInfo.dropped.join('、') : '') + '。');
    }
    if (cfg.scale !== 1) {
      L.push('  缩放系数 ' + fmt(cfg.scale) + '：只是把数值乘一遍（glTF 里写成节点缩放，OBJ/STL 里烘进坐标），不是单位换算。'
        + (src.size ? '包围盒从 ' + fmt(src.size.x) + '×' + fmt(src.size.y) + '×' + fmt(src.size.z) + ' 变成 ' + fmt(src.size.x * cfg.scale) + '×' + fmt(src.size.y * cfg.scale) + '×' + fmt(src.size.z * cfg.scale) + '。' : ''));
    }
    return L;
  }

  var CAP_CONV = [
    '能力边界（照实说）：',
    '· 全部在浏览器本地算：文件只读进内存，不上传；本文件不发任何网络请求，three 与导出器都来自本站 vendor。',
    '  唯一例外：带外链 .bin / 外链贴图的 .gltf，GLTFLoader 解析时会按相对路径自己再发请求（本地没有附属文件就失败），',
    '  所以请优先用 .glb，或把贴图内嵌之后再用 .gltf。',
    '· 只保证这几种容器：.glb / 贴图内嵌的 .gltf / .obj（不读 .mtl）/ .stl（二进制与 ASCII 都支持）/ .fbx（Kaydara 头、版本 ≥ 7000）。',
    '· Draco / KTX2(Basis) / meshopt 压缩过的 GLB 需要额外解码器，本包没内置，解析阶段就会失败。',
    '· 不创建 WebGLRenderer：转换是纯 CPU 的几何运算，所以本工具没有 rAF、没有 WebGL 上下文要释放，也不新开定时器。',
    '· STL/OBJ 导出器是同步长循环，几十万面就会占住主线程数秒、百万面几十秒（中途让不出去）。',
    '  所以面数 > 200 万先弹窗让你确认，文件 > 200 MB 直接拒读 —— 这两个是把标签页钉死最常见的路径。',
    '· 不做单位换算、不换轴、不居中、不改朝向：数值原样搬。glTF 约定 Y-up 右手米制，OBJ/STL 连单位都不写。',
    '· 不修复网格：不自交检测、不补洞、不统一法线朝向、不做布尔切割（那属于修复/布尔类工具，本包没有这个能力）。',
    '· 蒙皮网格导出用的是绑定姿势（骨骼形变不会烘进静态文件）。',
    '· 「合并为一个网格」会丢层级、材质分组、动画与蒙皮绑定，且属性只保留所有输入几何的交集（见上面丢失清单）。',
    '· 回读自检只在 ≤ 20 万三角面时执行：自检等于把结果再解析一遍，大文件做两次比重做一次更危险。',
    '· 转换过程中我们自己产生的中间几何（烘平/合并出来的那些）用完就 dispose()；源文件的几何属于本次解析结果，不释放。'
  ].join('\n');

  /* ==================================================================
   * 1) 3D 格式互转
   * 控件 DOM 顺序：.tool-file → .tool-sel[0] 目标格式 → .tool-num[0] 缩放系数
   *   → #m3cMerge → #m3cNoMat → #m3cNoAux → .tool-run / .tool-copy / .tool-dl → pre.tool-out
   * ================================================================== */
  H.def('3D 格式互转', '设计工具', 'GLB/glTF/OBJ/STL/FBX 本地互转，附面数核对与丢失清单', '⇄', {
    title: '3D 格式互转（three r169 导出器 · 全程本地 · 不上传）',
    sample: '该准备什么文件：任意一个模型文件就能开始 —— 首选 .glb（几何与贴图自包含）；.obj 带几何/法线/UV 但不读 .mtl；.stl 二进制或 ASCII 都行；.fbx 要 2013+ 版。想验证往返：先拿 .glb 转成「STL（二进制）」，再把导出的 STL 转回 GLB，报告会告诉你三角面数与包围盒是否一致。',
    sampleSel: ['stl-bin'],
    mount: function (el) {
      el.innerHTML = '<input type="file" class="tool-file" accept=".glb,.gltf,.obj,.stl,.fbx" aria-label="模型文件">'
        + '<div class="tool-bar">'
        + '<label class="tool-lbl">目标格式 <select class="tool-sel">' + options(TARGETS, 'glb') + '</select></label>'
        + '<label class="tool-lbl">缩放系数 <input class="tool-num" type="number" step="any" value="1" min="0.000001" max="1000000" style="width:96px" aria-label="缩放系数"></label>'
        + '<label class="tool-lbl">合并为一个网格 <input type="checkbox" id="m3cMerge" aria-label="合并为一个网格"></label>'
        + '<label class="tool-lbl">丢弃材质与贴图 <input type="checkbox" id="m3cNoMat" aria-label="丢弃材质与贴图"></label>'
        + '<label class="tool-lbl">移除灯光/相机/动画 <input type="checkbox" id="m3cNoAux" checked aria-label="移除灯光相机动画"></label>'
        + '<button class="primary tool-run">转换</button>'
        + '<button class="tool-copy">复制报告</button>'
        + '<button class="tool-dl">下载转换结果</button>'
        + '</div>'
        + '<pre class="tool-out"></pre>';

      var fileBox = el.querySelector('.tool-file');
      var outBlob = null, outName = 'model.glb', report = '';
      fileBox.onchange = function () {
        var f = fileBox.files && fileBox.files[0];
        outBlob = null;
        if (!f) { H.set(el, '未选择文件'); return }
        if (!/^(glb|gltf|obj|stl|fbx)$/.test(extOf(f.name))) { H.set(el, '✗ 「' + f.name + '」的扩展名不在支持列表：请用 .glb（首选）/ .gltf（贴图需内嵌）/ .obj / .stl / .fbx'); return }
        H.set(el, '已选择 ' + f.name + '（' + fmtSize(f.size) + '），点「转换」。');
      };

      H.bind(el, async function () {
        var f = pick(el, '模型文件');
        var target = selAt(el, 0);
        if (TARGET_EXT[target] === undefined) throw new Error('目标格式选不出来，请重新打开这个工具');
        var k = Number(numAt(el, 0));
        if (!isFinite(k) || k <= 0) throw new Error('缩放系数要填大于 0 的数（填 1 就是原尺寸；它只是把数值乘一遍，不是单位换算）');
        if (f.size > MAX_BYTES) throw new Error('文件 ' + fmtSize(f.size) + ' 超过 200 MB：整个模型要一次性读进内存，还要再拷一份导出结果，标签页很容易崩。请先在 Blender 里减面，或用 gltf-transform 压一遍再传');
        var cfg = { merge: chk(el, 'm3cMerge'), noMat: chk(el, 'm3cNoMat'), scale: k };
        var keep = { aux: !chk(el, 'm3cNoAux'), anim: !chk(el, 'm3cNoAux') };
        var notes = [];
        if (cfg.merge && keep.anim) notes.push('「合并为一个网格」+「保留动画」互斥：动画轨道指向的是原来的节点，网格合成一份后绑定就断了，所以这次自动按「移除动画」处理。');

        var owned = new Set();
        await say(el, '正在加载 three.js 本地包（只在这台机器上载入一次）…');
        var NT = await H.need('vendor/nex-three.js', 'NexThree');
        await say(el, '正在读取 ' + f.name + '（' + fmtSize(f.size) + '）…');
        var buf = await readBuf(f);
        await say(el, '正在解析 ' + f.name + '…（这步是同步的，大模型会占住主线程几秒）');
        var m = await parseModel(NT, f.name, buf);
        var src = scan(NT, m.root, m.clips);
        if (!src.meshes.length) throw new Error('解析成功但一个三角面都没有：这个文件里只有节点/相机/灯光或空网格。请在源头软件里确认勾选了「导出网格」');
        if (src.tris > WARN_TRIS) {
          var tip = '这个模型有 ' + fmtInt(src.tris) + ' 个三角面（超过 200 万）。STL/OBJ 导出是同步长循环，在这台机器上'
            + '可能要几十秒到几分钟，期间页面完全不动（看起来像卡死，其实是在算）。要继续吗？\n'
            + '更稳的做法：取消，先在 Blender 里 Decimate 减面，或改用 GLB（支持索引几何，文件也比 STL 小得多）。';
          if (window.confirm && !window.confirm(tip)) throw new Error('已取消：面数 ' + fmtInt(src.tris) + ' 过大。请先减面，或把目标格式换成 GLB 再试');
          await say(el, '已确认继续处理 ' + fmtInt(src.tris) + ' 个三角面 —— 导出这一步不能中断，页面会长时间不动，请耐心等待…');
        }
        var keepAnim = keep.anim && !cfg.merge;
        await step();
        await say(el, '正在导出为 ' + TARGET_LABEL[target] + '…（导出器是同步的，面数越大越久）');

        // 合并路径只把网格合起来，灯光/相机/蒙皮必然带不过去，所以那一项按「已移除」口径写报告
        var eff = { aux: keep.aux && !cfg.merge, anim: keepAnim };
        if (cfg.merge && (src.lights || src.cameras)) notes.push('勾了「合并为一个网格」：灯光 ' + src.lights + ' 盏 / 相机 ' + src.cameras + ' 台不会出现在结果里（合并只搬网格），与上面那个复选框无关。');
        var built = buildExportTree(NT, m.root, cfg, eff, owned);
        var res;
        try {
          res = await doExport(NT, built.tree, m.clips, target, keepAnim);
        } finally {
          if (built.plain) { try { built.plain.dispose() } catch (e) { } }
          disposeAll(owned);          // 只放我们自己做出来的一份份几何；源场景的几何不属于这里
        }
        var bytes = res.bytes != null ? res.bytes.byteLength : new TextEncoder().encode(res.text).length;
        outName = safeBase(f.name) + (cfg.merge ? '-merged' : '') + '-to-' + TARGET_TAG[target] + TARGET_EXT[target];
        outBlob = new Blob([res.bytes != null ? res.bytes : res.text], { type: TARGET_MIME[target] });
        H.download(el, outName, function () {
          if (!outBlob) throw new Error('还没有转换结果：先选好文件、点「转换」');
          return outBlob;
        });

        var L = [];
        L.push('结论：' + ((target === 'stl' || target === 'stl-bin')
          ? '几何搬得过去，但材质/UV/层级/动画这些「STL 根本没有的属性」全部留下不来。'
          : target === 'obj' ? '几何、法线与 UV 搬得过去，材质只剩一个名字（没有 .mtl 配套）。'
            : '属性保留得最完整' + (src.texs ? '（' + src.texs + ' 张贴图内嵌进文件本体）' : '（这份源本身就没有贴图）')
              + (src.clips ? (keepAnim ? '，' + src.clips + ' 条动画已带走' : '，动画按你的勾选没有带走') : '')
              + '，代价是 STL/OBJ 那一侧完全不认这套结构。')
          + '  输出 ' + outName + '（' + fmtSize(bytes) + '）已就绪，点「下载转换结果」保存；数据全程没离开这台机器。');
        L.push('');
        L.push('【① 源文件】');
        L.push('  名称    : ' + (f.name || '未命名') + '（' + fmtSize(f.size) + '，' + buf.byteLength + ' 字节）');
        L.push('  容器判定: ' + m.kind + ' · ' + m.how);
        L.push('  解析器  : three r' + NT.REVISION + '（NexThree 本地包）· 不上传、本工具不发外部请求');
        L.push('');
        L.push('【② 解析得到的几何】');
        L.push('  网格数  : ' + fmtInt(src.meshes.length) + ' 个可渲染 Mesh（' + src.geos.length + ' 份不同的 BufferGeometry）'
          + (src.lines ? ' · 另有 ' + src.lines + ' 个线/点/面片对象' : '')
          + (src.skinned ? ' · 其中 ' + src.skinned + ' 个是蒙皮网格' : '')
          + (src.morph ? ' · ' + src.morph + ' 个带形变目标' : ''));
        L.push('  顶点数  : ' + fmtInt(src.verts) + '（同一份几何只数一次）');
        L.push('  三角面  : ' + fmtInt(src.tris));
        L.push('  索引化  : ' + src.indexed + ' / ' + src.geos.length + ' 份几何带索引（合并或转 STL/OBJ 后会变成非索引，顶点数通常上浮）');
        L.push('  属性    : ' + attrSummary(src) + '（法线 ' + src.withNormal + '/' + src.geos.length + ' · UV ' + src.withUV + '/' + src.geos.length + ' · 顶点色 ' + src.withColor + '/' + src.geos.length + '）');
        L.push('  包围盒  : ' + sizeStr(src) + '（单位未知：这些就是模型里的数值本身）');
        L.push('  材质    : ' + src.mats.length + ' 份（有名字的 ' + src.namedMats + ' 份）· 贴图 ' + src.texs + ' 张');
        L.push('  其他    : 灯光 ' + src.lights + ' · 相机 ' + src.cameras + ' · 动画 clip ' + src.clips + ' · 隐藏节点 ' + src.invisible);
        L.push('');
        L.push('【③ 本次转换设置】');
        L.push('  目标格式: ' + TARGET_LABEL[target] + ' · 缩放系数 ' + fmt(cfg.scale) + '（乘在数值上，不是单位换算）');
        L.push('  合并为一个网格 : ' + (cfg.merge ? '是' : '否') + ' · 丢弃材质与贴图 : ' + (cfg.noMat ? '是' : '否') + ' · 移除灯光/相机/动画 : ' + (keep.aux ? '否' : '是'));
        if (cfg.merge && cfg._mergeInfo) {
          L.push('  合并结果: ' + fmtInt(src.meshes.length) + ' 个网格 → 1 份非索引几何（' + fmtInt(cfg._mergeInfo.verts) + ' 个顶点）；'
            + '保留属性 ' + cfg._mergeInfo.kept.join('、')
            + (cfg._mergeInfo.dropped.length ? '；因并非所有几何都带而被整体丢弃的属性：' + Array.from(new Set(cfg._mergeInfo.dropped)).join('、') : '（各几何属性一致，没有额外丢失）'));
        }
        notes.forEach(function (x) { L.push('  提示：' + x) });
        L.push('');
        L.push('【④ 输出与回读自检】');
        L.push('  目标字节: ' + fmtSize(bytes) + ' · 源文件 ' + fmtSize(buf.byteLength) + '（'
          + (bytes > buf.byteLength ? '大了 ' + fmt(100 * (bytes - buf.byteLength) / Math.max(1, buf.byteLength), 1) + '%' : '小了 ' + fmt(100 * (buf.byteLength - bytes) / Math.max(1, buf.byteLength), 1) + '%') + '）');
        L.push('  结构    : ' + ({
          glb: '单个 .glb：12 字节头 + JSON chunk + BIN chunk（几何与贴图都在里面，没有附属文件）',
          gltf: '单个 .gltf：JSON 里 buffers[].uri 是 data:application/octet-stream;base64（实测内嵌，不需要外部 .bin）',
          obj: '单个 .obj：o/v/vt/vn/f/usemtl 文本，没有 .mtl（实测不写 mtllib）',
          stl: '单个 .stl：solid/facet normal/outer loop/vertex/endsolid 文本，1 个 facet 50 字节级别的等价内容',
          'stl-bin': '单个 .stl：84 字节头（80 注释 + uint32 面数）+ 面数 × 50 字节，长度校验刚好吻合'
        })[target]);
        if (src.tris > VERIFY_TRIS) {
          L.push('  自检    : 跳过 —— 面数 ' + fmtInt(src.tris) + ' 超过 20 万，再解析一遍等于把 CPU 时间翻倍，风险大于收益。');
        } else {
          try {
            var v = await verify(NT, target, res);
            var okT = v.tris === src.tris;
            var exp = src.size ? { x: src.size.x * cfg.scale, y: src.size.y * cfg.scale, z: src.size.z * cfg.scale } : null;
            var okS = !!(exp && v.size) && ['x', 'y', 'z'].every(function (a) { return Math.abs(v.size[a] - exp[a]) <= Math.max(1e-6, Math.abs(exp[a]) * 1e-4) });
            L.push('  自检    : 把导出结果用对应加载器读回来 → 三角面 ' + fmtInt(v.tris) + ' ' + (okT ? '= ' : '≠ ') + fmtInt(src.tris)
              + '；包围盒 ' + (v.empty ? '读不到' : 'X ' + fmt(v.size.x) + ' · Y ' + fmt(v.size.y) + ' · Z ' + fmt(v.size.z))
              + (okS ? ' ✓ 与缩放后的源一致' : (src.empty ? '（源本身就没有包围盒）' : ' ⚠ 与缩放后的源有差异')));
            L.push('  回读侧  : ' + v.geos.length + ' 份几何 / ' + v.meshes.length + ' 个网格 · 属性 ' + attrSummary(v) + ' · 材质 ' + v.mats.length + ' 份 · 贴图 ' + v.texs + ' 张'
              + (okS && okT ? ' → 几何与尺寸没丢、没变形，可以拿这份结果继续用。' : ' → 请把上面的差异对照【⑤ 丢了什么】看，别直接投产。'));
          } catch (e) {
            L.push('  自检    : ✗ 导出的文件读不回来（' + err3(e) + '）。文件仍可下载，但请先用别的软件打开确认，再拿去投产。');
          }
        }
        L.push('');
        L.push('【⑤ 这次丢了什么 / 留了什么】');
        losses(src, target, cfg, eff).forEach(function (x) { L.push(x) });
        L.push('');
        L.push('【⑥ 能力边界】');
        L.push(CAP_CONV);
        report = L.join('\n');
        H.set(el, report);
        return undefined;
      });

      H.bindCopy(el, function () { return report });
      H.download(el, 'model.glb', function () {
        if (!outBlob) throw new Error('还没有转换结果：先选好文件、点「转换」');
        return outBlob;
      });
    }
  });

  /* ==================================================================
   * 2) 3D 网格分割与分件导出
   * 控件 DOM 顺序：.tool-file → .tool-sel[0] 分割模式 → [1] 切分轴 → .tool-num[0] 份数
   *   → [2] 顶点容差 → [3] 导出格式 → [4] 交付方式 → .tool-run / .tool-copy / .tool-dl
   *   → pre.tool-out（报告，H.set 目标）→ div#m3Parts.tool-out（逐件下载按钮）
   * ================================================================== */
  var TOLMODE = [['strict', '严格（坐标完全相同才算同一个点）'], ['std', '标准（容差 = 包围盒对角线 × 1e-7，推荐）'], ['loose', '宽松（容差 = 对角线 × 1e-5，专治接缝与浮点噪声）']];
  function tolFor(mode, diag) { return mode === 'strict' ? 0 : diag * (mode === 'loose' ? 1e-5 : 1e-7) }
  function tolDesc(mode, tol, diag) {
    return tol > 0 ? '≈' + fmt(tol, 8) + '（对角线 ' + fmt(diag) + ' × ' + (mode === 'loose' ? '1e-5' : '1e-7') + '）' : '0（严格按坐标原值比较）';
  }

  var CAP_SPLIT = [
    '边界与口径（照实说）：',
    '· 判定「同一件」只用一条规则：两个三角形是否共享同一个（量化后的）顶点。索引几何直接查索引表；',
    '  非索引几何（STL/OBJ 读进来都是这种，每个三角形自带 3 个顶点）必须先按坐标量化再聚类。',
    '  容差越大合并得越狠 → 拆出的件数越少。这是方法本身带来的差异，不是 bug，所以上面同时给了三种容差的结果。',
    '· 只是「挨着」的两个块如果坐标重合，会被判成同一件；同一块如果被导出器在接缝处留下 1e-6 量级的浮点缝隙，',
    '  「严格」会把它误拆成两件。要精确拆件请在源头软件里按材质/按对象分离，再分别导出。',
    '· 「按包围盒等分」是按三角形重心落进哪一段来整片归属，绝不切开三角形（好处：不产生新顶点、不制造坏面；',
    '  坏处：每段在切面上都是开口的，缺一层皮，直接拿去切片会报开口/非流形）。',
    '· 本工具不修复网格：不补洞、不统一法线朝向、不自交检测、不做布尔运算，也不保证任何一件可打印。',
    '  想让模型水密是另一类工具的事（文档里也明确规避了那类实现），这里一律不做。',
    '· 体积用带符号四面体求和（与「STL 网格体检与重量估算」同一口径）：只有封闭网格才可信。',
    '  开口件（开口边 > 0）算出来的数字等于「在断口处偷偷补了一张面」，只能当量级参考，别拿去报价或算材料。',
    '· 不做单位换算：所有数值就是模型里的数值本身。STL 不带单位（切片软件一般当毫米），glTF 约定是米，',
    '  「按 mm 解释」那一列只是把数值当毫米换算成 cm³，单位搞错就差 1000 倍量级。',
    '· 分件之间不保证能装回去：烘过世界变换、合并过的模型，拆完就回不到原来的层级与材质分组了。',
    '· 逐件导出 = 每件单独跑一遍导出器（件数 × 面数都在计时）；件数上百时请选 ZIP，别一次点几十个大按钮。',
    '· 全程本地：文件只读进内存，ZIP 由本站 vendor/jszip.min.js 在浏览器里生成，不上传、不发外部请求。',
    '· 中间几何（烘平、合并、拆出来的每一片）用完都 dispose()；本工具不建 WebGLRenderer，所以没有 rAF 与 WebGL 上下文要收尾。'
  ].join('\n');

  H.def('3D 网格分割与分件导出', '设计工具', '按连通分量/子节点/包围盒等分拆件，逐件导出并可打 ZIP', '✂', {
    title: '3D 网格分割与分件导出（连通分量 · 子节点 · 等分 · JSZip 本地打包）',
    sample: '该准备什么文件：由多块拼成的模型最能看出效果 —— 例如「两个不相连的盒子」导成的 .glb 或 .obj（连通分量会拆成 2 件）；只有一份 STL 时用「按包围盒等分」，选 Z 轴、份数 2，报告会告诉你每段的切面都是开口的、体积因此不可信。',
    sampleSel: ['comp', 'z', 'std', 'stl-bin', 'zip'],
    mount: function (el) {
      el.innerHTML = '<input type="file" class="tool-file" accept=".glb,.gltf,.obj,.stl,.fbx" aria-label="模型文件">'
        + '<div class="tool-bar">'
        + '<label class="tool-lbl">分割模式 <select class="tool-sel">' + options([['comp', '按连通分量拆件（同一份几何里不相连的块）'], ['node', '按场景子节点拆件（每个网格一件）'], ['axis', '按包围盒在某轴等分 N 份']], 'comp') + '</select></label>'
        + '<label class="tool-lbl">切分轴 <select class="tool-sel">' + options([['x', 'X 轴'], ['y', 'Y 轴'], ['z', 'Z 轴（3D 打印的层高方向）']], 'z') + '</select></label>'
        + '<label class="tool-lbl">份数 <input class="tool-num" type="number" value="2" min="2" max="500" step="1" style="width:72px" aria-label="等分份数"></label>'
        + '<label class="tool-lbl">顶点容差 <select class="tool-sel">' + options(TOLMODE, 'std') + '</select></label>'
        + '<label class="tool-lbl">导出格式 <select class="tool-sel">' + options(TARGETS, 'stl-bin') + '</select></label>'
        + '<label class="tool-lbl">交付方式 <select class="tool-sel">' + options([['zip', '打成一个 ZIP（推荐）'], ['single', '每份单独下载']], 'zip') + '</select></label>'
        + '<button class="primary tool-run">分割并导出</button>'
        + '<button class="tool-copy">复制报告</button>'
        + '<button class="tool-dl">下载 ZIP</button>'
        + '</div>'
        + '<pre class="tool-out"></pre>'
        + '<div class="tool-out" id="m3Parts"></div>';

      var fileBox = el.querySelector('.tool-file'), parts = el.querySelector('#m3Parts');
      var zipBlob = null, zipName = 'parts.zip', report = '';
      fileBox.onchange = function () {
        var f = fileBox.files && fileBox.files[0];
        zipBlob = null; parts.innerHTML = '';
        if (!f) { H.set(el, '未选择文件'); return }
        if (!/^(glb|gltf|obj|stl|fbx)$/.test(extOf(f.name))) { H.set(el, '✗ 「' + f.name + '」的扩展名不在支持列表：请用 .glb（首选）/ .gltf（贴图需内嵌）/ .obj / .stl / .fbx'); return }
        H.set(el, '已选择 ' + f.name + '（' + fmtSize(f.size) + '），点「分割并导出」。');
      };

      // 逐件下载：每次点击现造 objectURL，用完 3 秒回收，不留长驻引用（本工具不建渲染循环，也就没有 rAF 要停）
      function mkBtn(filename, getBlob) {
        var b = document.createElement('button');
        b.type = 'button'; b.className = 'tool-copy'; b.textContent = '↓ ' + filename;
        b.style.margin = '4px'; b.style.minHeight = '44px';
        b.onclick = function () {
          try {
            var blob = getBlob();
            var u = URL.createObjectURL(blob);
            var a = document.createElement('a');
            a.href = u; a.download = filename; a.click();
            setTimeout(function () { try { URL.revokeObjectURL(u) } catch (e) { } }, 3000);
          } catch (e) { H.set(el, report + '\n\n✗ ' + err3(e)) }
        };
        return b;
      }

      H.bind(el, async function () {
        var f = pick(el, '模型文件');
        var mode = selAt(el, 0), axis = selAt(el, 1), tolMode = selAt(el, 2), target = selAt(el, 3), deliver = selAt(el, 4);
        var rawN = numAt(el, 0), n = Math.floor(Number(rawN));
        if (TARGET_EXT[target] === undefined) throw new Error('导出格式选不出来，请重新打开这个工具');
        if (mode === 'axis') {
          if (!(n >= 2)) throw new Error('「按包围盒等分」的份数要填 2 及以上的整数（现在填的是「' + rawN + '」）');
          if (n > 500) throw new Error('份数最多 500：现在要拆 ' + n + ' 件，每件都要各跑一遍导出器与度量，会把标签页钉死');
        }
        if (f.size > MAX_BYTES) throw new Error('文件 ' + fmtSize(f.size) + ' 超过 200 MB：要一次性读进内存，还要逐件再复制一份几何，请先减面');

        var owned = new Set();
        var pieces = [];
        try {
          await say(el, '正在加载 three.js 本地包…');
          var NT = await H.need('vendor/nex-three.js', 'NexThree');
          await say(el, '正在读取 ' + f.name + '（' + fmtSize(f.size) + '）…');
          var buf = await readBuf(f);
          await say(el, '正在解析几何…');
          var m = await parseModel(NT, f.name, buf);
          var src = scan(NT, m.root, m.clips);
          if (!src.meshes.length) throw new Error('解析成功但没有三角面：这个文件里没有可拆的网格');
          if (src.tris > WARN_TRIS) {
            var tip = '这个模型有 ' + fmtInt(src.tris) + ' 个三角面（超过 200 万）。拆件要把每片三角形复制一份再逐件导出，'
              + '内存和时间都会翻倍以上，页面会长时间无响应。要继续吗？';
            if (window.confirm && !window.confirm(tip)) throw new Error('已取消：面数 ' + fmtInt(src.tris) + ' 过大。请先减面，或只把关心的那部分单独导出');
            await say(el, '已确认继续：正在烘世界变换…');
          }
          await step();

          // 1) 烘平：把每个网格的世界变换写进顶点坐标（索引几何展平成非索引，拆件时才能按面搬运）
          m.root.updateMatrixWorld(true);
          var baked = [], i;
          for (i = 0; i < src.meshes.length; i++) {
            baked.push(bakeGeo(NT, src.meshes[i], owned));
            if (i % 8 === 7) await step();
          }
          var workList = [], mergeInfo = null;
          if (mode === 'node') {
            workList = baked.map(function (g, k) { return { geo: g, label: src.names[k] || ('mesh-' + (k + 1)) } });
          } else {
            var mg = mergeGeos(NT, baked, owned);
            if (!mg) throw new Error('合不出几何：这些网格都没有 position 属性');
            mergeInfo = mg;
            baked.forEach(function (g) { owned.delete(g); try { g.dispose() } catch (e) { } });   // 合并后就不再需要，立刻释放
            baked = [];
            workList = [{ geo: mg.geo, label: safeBase(f.name) }];
          }

          // 2) 拆件
          var tolNotes = [];
          for (var w = 0; w < workList.length; w++) {
            var g = workList[w].geo, label = workList[w].label;
            var bb = g.boundingBox;
            if (!bb) { g.computeBoundingBox(); bb = g.boundingBox }
            var diag = Math.sqrt(Math.pow(bb.max.x - bb.min.x, 2) + Math.pow(bb.max.y - bb.min.y, 2) + Math.pow(bb.max.z - bb.min.z, 2)) || 1;
            var tol = tolFor(tolMode, diag);
            var vi = vertexIds(g, tol);                       // 量化后的顶点表：三种模式都用它
            if (!vi) throw new Error('拆件失败：几何里没有 position 属性');
            var triN = triTotal(g, vi);
            if (!triN) continue;
            if (triN > WARN_TRIS) await say(el, '正在拆 ' + fmtInt(triN) + ' 个三角形（已确认继续）…');

            if (mode === 'axis') {
              var segs = sliceAxis(g, triN, vi, axis, n, bb);
              for (var s = 0; s < segs.length; s++) {
                await say(el, '正在切第 ' + (s + 1) + ' / ' + segs.length + ' 段（' + fmtInt(segs[s].tris.length) + ' 个三角形）…');
                if (!segs[s].tris.length) { pieces.push({ empty: true, label: label, idx: s + 1, seg: segs[s] }); continue }
                pieces.push({ geo: geoFromTris(NT, g, segs[s].tris, owned), label: label, idx: s + 1, seg: segs[s] });
              }
              break;
            }
            if (mode === 'node') {
              pieces.push({ geo: g, label: label, idx: pieces.length + 1 });   // 直接接管烘好的那份几何
              continue;
            }
            var comps = components(g, triN, vi);
            comps.sort(function (a, b) { return b.tris.length - a.tris.length });
            var note = '容差「' + tolMode + '」= ' + tolDesc(tolMode, tol, diag) + ' → 拆出 ' + comps.length + ' 件';
            if (triN <= VERIFY_TRIS) {
              var alt = [];
              for (var q = 0; q < TOLMODE.length; q++) {
                if (TOLMODE[q][0] === tolMode) continue;
                var t2 = tolFor(TOLMODE[q][0], diag);
                alt.push(TOLMODE[q][0] + ' → ' + tolDesc(TOLMODE[q][0], t2, diag) + ' 拆出 ' + components(g, triN, vertexIds(g, t2)).length + ' 件');
              }
              note += '；换其余容差实跑：' + alt.join(' · ') + '（容差越大越容易被判成同一个点 → 件数越少）';
            } else {
              note += '；面数超过 20 万，另外两种容差没有实跑（每一种都要把全量顶点重做一遍哈希）';
            }
            tolNotes.push((workList.length > 1 ? '几何#' + (w + 1) + '：' : '') + note);
            await say(el, '正在拆出 ' + comps.length + ' 件…');
            for (var c = 0; c < comps.length; c++) {
              pieces.push({ geo: geoFromTris(NT, g, comps[c].tris, owned), label: label + '-' + (c + 1), idx: pieces.length + 1 });
              if (c % 20 === 19) await step();
            }
          }
          var real = pieces.filter(function (p) { return !!p.geo });
          if (!real.length) throw new Error('一件都没拆出来：这份几何可能是空的，或所有三角形坐标都是 NaN/Inf');

          // 3) 逐件度量（面数/顶点/尺寸/体积/开口边）
          await say(el, '正在度量 ' + real.length + ' 件（顶点去重 + 带符号四面体体积 + 数边）…');
          for (i = 0; i < pieces.length; i++) {
            if (!pieces[i].geo) continue;
            var d = pieces[i].geo.boundingBox;
            if (!d) { pieces[i].geo.computeBoundingBox(); d = pieces[i].geo.boundingBox }
            var dg = d ? Math.sqrt(Math.pow(d.max.x - d.min.x, 2) + Math.pow(d.max.y - d.min.y, 2) + Math.pow(d.max.z - d.min.z, 2)) : 1;
            pieces[i].m = measure(NT, pieces[i].geo, tolFor(tolMode, dg || 1));
            pieces[i].bbox = d;
            if (i % 10 === 9) await step();
          }

          // 4) 逐件导出 + 可选 ZIP
          var used = new Set(), items = [], totalBytes = 0, base = safeBase(f.name);
          var Z = null;
          if (deliver === 'zip') { await say(el, '正在准备打包库（vendor/jszip.min.js，本站已有）…'); Z = await H.need('vendor/jszip.min.js', 'JSZip') }
          var zip = Z ? new Z() : null;
          await say(el, '正在逐件导出为 ' + TARGET_LABEL[target] + '（' + real.length + ' 件，每件都要跑一遍导出器）…');
          for (i = 0; i < pieces.length; i++) {
            var p = pieces[i];
            if (!p.geo) { items.push({ empty: true, idx: p.idx, seg: p.seg }); continue }
            var holder = new NT.Group();
            var mat = new NT.MeshStandardMaterial({ name: 'part' });
            var mm = new NT.Mesh(p.geo, mat);
            mm.name = 'part-' + (i + 1);
            holder.add(mm);
            holder.updateMatrixWorld(true);
            var r;
            try { r = await doExport(NT, holder, [], target, false) } finally { try { mat.dispose() } catch (e) { } }
            var sz = r.bytes != null ? r.bytes.byteLength : new TextEncoder().encode(r.text).length;
            totalBytes += sz;
            var nm = uniqName(used, base + '-' + String(i + 1).padStart(2, '0'), TARGET_EXT[target]);
            var blob = new Blob([r.bytes != null ? r.bytes : r.text], { type: TARGET_MIME[target] });
            items.push({ name: nm, blob: blob, size: sz, m: p.m, idx: i + 1 });
            if (zip) zip.file(nm, blob);
            if (i % 5 === 4) await step();
          }
          var tag = TARGET_TAG[target];
          if (zip) {
            await say(el, '正在生成 ZIP（' + items.filter(function (x) { return !x.empty }).length + ' 个条目，本站本地打包，不上传）…');
            zipBlob = await zip.generateAsync({ type: 'blob' });
            zipName = base + '-parts-' + items.filter(function (x) { return !x.empty }).length + '-' + tag + '.zip';
          } else zipBlob = null;
          H.download(el, zipName, function () {
            if (deliver !== 'zip') throw new Error('你选的是「每份单独下载」：请用下方每件事自己的按钮。想要一个包，把「交付方式」切到「打成一个 ZIP」再点「分割并导出」');
            if (!zipBlob) throw new Error('还没有 ZIP：先点「分割并导出」');
            return zipBlob;
          });

          // 5) 「拆之前」的整份对照量：量 workList 里那份未经拆件的几何（而不是把件再合一次，那样比较是自证的、没有意义）
          var preGeos = workList.map(function (x) { return x.geo }).filter(Boolean);
          var wholeGeo = preGeos.length === 1 ? preGeos[0] : (mergeGeos(NT, preGeos, owned) || {}).geo;
          var whole = wholeGeo ? measure(NT, wholeGeo, tolFor(tolMode, src.diag || 1)) : null;

          var nParts = items.filter(function (x) { return !x.empty }).length;
          var L = [];
          L.push('结论：原来的 ' + fmtInt(src.meshes.length) + ' 个网格 → 拆成 ' + fmtInt(nParts) + ' 件'
            + '（模式：' + ({ comp: '按连通分量', node: '按场景子节点', axis: '按 ' + axis.toUpperCase() + ' 轴等分 ' + n + ' 份' })[mode] + '）· '
            + (deliver === 'zip' ? '已打成一个 ZIP（' + fmtSize(zipBlob ? zipBlob.size : 0) + '，' + nParts + ' 个条目），点「下载 ZIP」保存。' : '已备好逐件下载，请用下方每件事自己的按钮。')
            + ' 合计 ' + fmtSize(totalBytes) + '。数据全程没离开这台机器。');
          L.push('');
          L.push('【① 源文件与解析】');
          L.push('  ' + (f.name || '未命名') + '（' + fmtSize(f.size) + '，' + buf.byteLength + ' 字节）· ' + m.kind + ' · ' + m.how);
          L.push('  网格 ' + fmtInt(src.meshes.length) + ' 个 · 顶点 ' + fmtInt(src.verts) + ' · 三角面 ' + fmtInt(src.tris) + ' · 包围盒 ' + sizeStr(src));
          L.push('  属性 ' + attrSummary(src) + ' · 索引几何 ' + src.indexed + '/' + src.geos.length + ' · 材质 ' + src.mats.length + ' · 贴图 ' + src.texs + ' · 动画 ' + src.clips + ' · 隐藏节点 ' + src.invisible);
          L.push('  解析器 three r' + NT.REVISION + '（NexThree 本地包）· 不建 WebGLRenderer · 不发外部请求');
          if (mergeInfo) L.push('  烘平合并：' + fmtInt(src.meshes.length) + ' 个网格 → 1 份非索引几何（' + fmtInt(mergeInfo.verts) + ' 顶点）；'
            + '保留属性 ' + mergeInfo.kept.join('、') + (mergeInfo.dropped.length ? '；并非所有几何都有、因而整体丢弃：' + Array.from(new Set(mergeInfo.dropped)).join('、') : '（无额外丢弃）')
            + '；材质/层级/动画/蒙皮在这一步不带走（分件只关心几何）。要保材质请用「3D 格式互转」。');
          if (mode === 'node') L.push('  按子节点拆件不做合并：每个带几何的网格各算一件，节点名进件标签，世界变换已烘进坐标。');
          L.push('');
          L.push('【② 拆件口径与容差差异】');
          if (mode === 'comp') {
            tolNotes.forEach(function (x) { L.push('  · ' + x) });
            L.push('  · 「连通」= 两个三角形共享同一个量化后的顶点，仅此而已：');
            L.push('    - 两块只是贴在一起、坐标重合 → 判成同一件（本工具不做相交/包含判断，也不看材质）。');
            L.push('    - 同一块如果在导出时留下 1e-6 量级的顶点缝隙：' + (tolMode === 'strict'
              ? '你现在用的是「严格」，这种缝隙会被误拆成两件 —— 改「标准」或「宽松」再跑一次对比件数。'
              : '「严格」会把它误拆成两件；你现在用的是「' + tolMode + '」，这类缝隙通常已被容差合并掉了。'));
            L.push('    - UV/顶点色/材质不同但坐标相同的两块，会被合并判成同一个点 → 件数偏少（想按材质拆请回源头软件分离）。');
            L.push('    - 索引几何（glTF/FBX 常见）按索引表判共享，非索引几何（STL/OBJ 读进来都是）只能靠坐标量化判，'
              + '所以同一条规则在这两类输入上的结果可能差一件，差异来自数据形态不是算法。');
          } else if (mode === 'node') {
            L.push('  · 一件 = 一个带几何的节点，不看是否相连：几何上连成一体的装配如果只有一个节点，就还是一件；');
            L.push('    反之同一份几何被多个节点复用（实例化）时，按节点各算一件，坐标已烘成各自的位姿。');
          } else {
            L.push('  · 按包围盒在 ' + axis.toUpperCase() + ' 轴等分 ' + n + ' 段：区间宽 ' + fmt((src.diag ? (axis === 'x' ? src.size.x : axis === 'y' ? src.size.y : src.size.z) / n : 0)) + '（源包围盒该轴长度 ÷ ' + n + '）；');
            L.push('    三角形按重心落进哪一段整片归属，绝不切开三角形，所以面数守恒但没有新顶点。');
            L.push('    注意：等分的是「空间」不是「面数」—— 每段拿到多少三角形取决于重心落在哪，各件面数不一定均匀，');
            L.push('    一个只有 2 个三角形的平面片会整片落进某一段（所以明细里会出现尺寸某一轴为 0 的薄片件）。');
            L.push('  · 代价（务必看）：每段在两端的切面上都是开口的 —— 缺一层皮。切片软件会报开口边/非流形，');
            L.push('    这些件不能直接打印。要真·布尔切割（切开并封口）需要 CSG 能力，本工具没有，也不在这里补洞。');
            L.push('  · 空段保留编号并标注「0 面」（模型在这一段本来就没有材料，不是切坏了）。');
          }
          L.push('');
          L.push('【③ 逐件明细】');
          L.push('  ' + pad('件', 4) + pad('三角面', 10) + pad('顶点(文件/去重)', 17) + pad('尺寸 X×Y×Z', 22) + pad('|体积| 单位³', 13) + pad('按mm→cm³', 11) + pad('开口边', 8) + pad('字节', 10) + '文件名');
          for (i = 0; i < items.length; i++) {
            var it = items[i];
            if (it.empty) {
              L.push('  ' + pad(it.idx, 4) + ' 该段没有三角形（' + axis.toUpperCase() + ' 区间 ' + fmt(it.seg ? it.seg.lo : NaN) + ' ~ ' + fmt(it.seg ? it.seg.hi : NaN) + ' 内是空的）');
              continue;
            }
            var mi = it.m;
            L.push('  ' + pad(it.idx, 4) + pad(fmtInt(mi.tris), 10) + pad(fmtInt(mi.verts) + '/' + fmtInt(mi.uniq), 17)
              + pad(fmt(mi.size.x) + '×' + fmt(mi.size.y) + '×' + fmt(mi.size.z), 22)
              + pad(fmtS(Math.abs(mi.vol)), 13) + pad(fmtS(Math.abs(mi.vol) / 1000), 11) + pad(fmtInt(mi.open), 8)
              + pad(fmtSize(it.size), 10) + it.name
              + (mi.open ? ' ← 开口边 ' + fmtInt(mi.open) + ' 条：这一件不封闭，体积只当量级参考' : '')
              + (mi.many ? ' · 非流形边 ' + fmtInt(mi.many) + ' 条' : '')
              + (mi.bad ? ' · NaN/Inf 顶点 ' + fmtInt(mi.bad) + ' 个（相关 ' + fmtInt(mi.skipped) + ' 个面已跳过）' : '')
              + (mi.degen ? ' · 退化面 ' + fmtInt(mi.degen) + ' 个' : '')
              + (mi.vol < 0 ? ' · 体积算出负数 → 绕序/朝向反了，切片多半会报「反转模型」' : ''));
          }
          L.push('');
          L.push('【④ 合计与前后对比】');
          var sumTris = items.reduce(function (a, x) { return a + (x.m ? x.m.tris : 0) }, 0);
          var sumVerts = items.reduce(function (a, x) { return a + (x.m ? x.m.verts : 0) }, 0);
          var sumVol = items.reduce(function (a, x) { return a + (x.m ? Math.abs(x.m.vol) : 0) }, 0);
          var sumArea = items.reduce(function (a, x) { return a + (x.m ? x.m.area : 0) }, 0);
          var sumOpen = items.reduce(function (a, x) { return a + (x.m ? x.m.open : 0) }, 0);
          L.push('  件数    : 原来 1 份几何（' + fmtInt(src.meshes.length) + ' 个网格 / ' + fmtInt(src.tris) + ' 面）→ 现在 ' + fmtInt(nParts) + ' 件（' + (nParts === 1 ? '没拆开：这份模型本来就是一整块，或所有块坐标都重合' : '拆件完成') + '）');
          L.push('  面数守恒: 各件三角形之和 ' + fmtInt(sumTris) + ' vs 源 ' + fmtInt(src.tris) + ' → ' + (sumTris === src.tris
            ? '✓ 完全一致（没切开也没丢掉任何三角形）'
            : '⚠ 差 ' + fmtInt(src.tris - sumTris) + ' 个（NaN/Inf 顶点相关的 ' + fmtInt(items.reduce(function (a, x) { return a + (x.m ? x.m.skipped : 0) }, 0)) + ' 个面被跳过；'
              + (sumTris > src.tris ? '或是索引几何按实例重复计了一次' : '）')));
          L.push('  顶点数  : 各件相加 ' + fmtInt(sumVerts) + ' vs 源 ' + fmtInt(src.verts) + ' → '
            + (sumVerts >= src.verts ? '变多 ' + fmtInt(sumVerts - src.verts) + ' 个（拆件后断口/接缝处的顶点不再共享，每份都得各存一遍）' : '与源持平（没产生新的重复顶点）')
            + '；逐件导出成 STL/OBJ 时更没有索引，每个三角形各存 3 个顶点，件数越多重复得越厉害。');
          L.push('  体积    : 各件 |V| 之和 ' + fmtS(sumVol) + ' 单位³ vs 拆件前整份 ' + (whole ? fmtS(Math.abs(whole.vol)) : '—') + ' 单位³ → '
            + (whole && Math.abs(sumVol - Math.abs(whole.vol)) <= Math.max(1e-6, Math.abs(whole.vol) * 1e-6)
              ? '✓ 数值一致' + (sumOpen ? '：但合计开口边 ' + fmtInt(sumOpen) + ' 条，说明单件的带符号体积是靠「断口自动补面」算出来的，'
                + '相加成同一数字只是巧合的算术结果，不是每件都可信 —— 单件数字只当量级参考。' : '（每件都封闭，拆件没改变占据的空间）')
              : '⚠ 不一致：有件不封闭（开口边合计 ' + fmtInt(sumOpen) + ' 条）时带符号体积本身就不可信 —— 断口等于偷偷补了一张面，体积会被多算或少算'));
          L.push('  表面积  : 各件 ' + fmtS(sumArea) + ' vs 拆件前整份 ' + (whole ? fmtS(whole.area) : '—') + ' 单位² → '
            + (whole && sumArea > whole.area * 1.0001
              ? '增加 ' + fmtS(sumArea - whole.area) + '（+' + fmt(100 * (sumArea - whole.area) / Math.max(1e-9, whole.area), 1) + '%）：本工具没切面却多了面积，请核对上面各件的开口边'
              : whole && mode === 'axis'
                ? '与整份一致。这正说明切面没有被封口：本工具不切开任何三角形、也不补盖子，所以面积一点没涨 ——'
                  + ' 而真实切开会多出 ' + fmtInt(items.length - 1) + ' 组切面。开口件拿去切片一定会报破。'
                : '与整份一致（连通分量/子节点拆法只是分组，没有切断任何三角形，面积不变）'));
          var zipSize = zipBlob ? zipBlob.size : 0;
          L.push('  字节    : 逐件合计 ' + fmtSize(totalBytes)
            + (deliver === 'zip' ? ' → ZIP 文件 ' + fmtSize(zipSize) + '（' + (zipSize >= totalBytes
              ? '比内容合计大 ' + fmt(100 * (zipSize - totalBytes) / Math.max(1, totalBytes), 1) + '%：条目头 + 中央目录的固定开销，件数越多越明显；条目内容本身仍是压过的'
              : '比内容合计小 ' + fmt(100 * (totalBytes - zipSize) / Math.max(1, totalBytes), 1) + '%：DEFLATE 对 STL/OBJ 这类高重复文本很有效') + '）' : '')
            + '；「一次导出整份」是「3D 格式互转」的活，这里不重复算。');
          L.push('  单位说明: 上面所有数值就是模型里的数值本身。STL 不带单位（切片软件一般当毫米），glTF 约定是米。');
          L.push('            「按mm→cm³」那一列假定 1 单位 = 1 mm（除以 1000）；单位选错就差 1000 倍量级，先在源头核对一个已知尺寸。');
          L.push('');
          L.push('【⑤ 交付】');
          L.push('  ' + (deliver === 'zip'
            ? 'ZIP：' + zipName + '（' + fmtSize(zipBlob ? zipBlob.size : 0) + '，' + nParts + ' 个条目）。条目名形如 ' + base + '-01' + TARGET_EXT[target] + ' …，'
              + '已保证不重复 —— 实测 JSZip.file() 同名会静默覆盖，那会让一件从包里凭空消失，所以这里先做了唯一化。'
            : '逐件：下方 ' + nParts + ' 个按钮各存一件（文件名与 ZIP 方案一致）。'));
          L.push('  格式 ' + TARGET_LABEL[target] + '：' + (target === 'glb' || target === 'gltf'
            ? '每件一个独立的节点树，几何已烘世界变换；材质是本工具内置的无贴图材质（分件只关心几何，源材质不带走）'
            : target === 'obj' ? '每件单独一个 o 组，带 vn/（若源有）vt，没有 .mtl' : 'STL 只有三角面 + 每面一条法线，本就没有材质'));
          if (src.mats.length && (target === 'glb' || target === 'gltf')) L.push('  ⚠ 源文件有 ' + src.mats.length + ' 份材质、' + src.texs + ' 张贴图：分件导出没有带走。要保材质请用「3D 格式互转」。');
          if (src.clips) L.push('  ⚠ 源文件有 ' + src.clips + ' 条动画：拆件导出全部用绑定姿势，动画不带走（OBJ/STL 没有动画概念，glTF 侧我们也按几何优先处理）。');
          L.push('');
          L.push('【⑥ 能力边界】');
          L.push(CAP_SPLIT);
          report = L.join('\n');
          H.set(el, report);

          parts.innerHTML = '';
          var tipBar = document.createElement('div');
          tipBar.style.cssText = 'padding:8px;color:#6e8bb6;font-size:12px';
          tipBar.textContent = deliver === 'zip'
            ? '已打成 ZIP：点上方「下载 ZIP」一次取走 ' + nParts + ' 件。需要单独取某一件也可以从这里点。'
            : '已选「每份单独下载」：一共 ' + nParts + ' 个按钮，点一件存一件。';
          parts.appendChild(tipBar);
          items.forEach(function (it) {
            if (it.empty) return;
            parts.appendChild(mkBtn(it.name, function () { return it.blob }));
          });
          return undefined;
        } finally {
          disposeAll(owned);        // 烘平/合并/拆件产出的每一份中间几何都在这里释放（源场景的几何不属于这里，没被放进来）
        }
      });

      H.bindCopy(el, function () { return report });
      H.download(el, 'parts.zip', function () {
        if (selAt(el, 4) !== 'zip') throw new Error('你选的是「每份单独下载」：请用下方每件事自己的按钮。想要一个包，把「交付方式」切到「打成一个 ZIP」再点「分割并导出」');
        if (!zipBlob) throw new Error('还没有 ZIP：先点「分割并导出」');
        return zipBlob;
      });
    }
  });
})();
