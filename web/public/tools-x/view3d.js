/* NexTools 门户 · 分组「3D 模型查看 / STL 网格体检」（TOOLS.md ㉕）
 * 依赖 web/public/vendor/nex-three.js（three 0.169.0，含 GLTFLoader/OBJLoader/STLLoader/FBXLoader/OrbitControls），
 * 只在点主按钮时 H.need 懒加载一次；模型文件全程 readAsArrayBuffer 到内存解析，不上传、本文件自己不发请求。
 * 唯一例外要如实写明：GLTFLoader 解析带外链 .bin/贴图的 .gltf 时会按相对路径再发 fetch（我们传 path=''），
 * 本地没有那些附属文件就会失败 —— 所以只保证 .glb 或贴图内嵌的 .gltf 可用。
 * 生命周期：WebGL 渲染循环只在工具在屏时活着，切走/离开页面即停 rAF 并 dispose 几何/材质/贴图/渲染器。 */
(function () {
  var H = window.__nexH; if (!H) return;

  var KB = 1024;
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
  // 小零件的克重/长度容易被四舍五入成「0 g」，这里按量级自动选小数位
  function fmtS(v) {
    if (!isFinite(v)) return '—';
    var a = Math.abs(v);
    if (a === 0) return '0';
    if (a >= 1000) return fmtInt(v);
    if (a >= 100) return v.toFixed(1);
    if (a >= 1) return v.toFixed(2);
    if (a >= 0.01) return v.toFixed(4);
    return String(Number(v.toPrecision(3)));   // 去掉 toPrecision 的补零，0.00100 → 0.001
  }
  function detached(el) { return !document.body || !document.body.contains(el) }
  // 门户切工具时会整体替换 workbench 的 innerHTML，没有卸载回调：只能轮询「还在不在屏上」
  function leaveGuard(el, stop) {
    var ctl = window.AbortController ? new AbortController() : null;
    function close() { clearInterval(t); if (ctl) { try { ctl.abort() } catch (e) { } } }
    var t = setInterval(function () { if (detached(el)) { close(); try { stop() } catch (e) { } } }, 500);
    window.addEventListener('pagehide', function () { close(); try { stop() } catch (e) { } }, ctl ? { signal: ctl.signal } : { once: true });
    return close;
  }
  function selAt(el, i) { var a = el.querySelectorAll('.tool-sel'); return a[i] ? a[i].value : ''; }
  function pick(el, what) {
    var box = el.querySelector('.tool-file'), f = box && box.files[0];
    if (!f) throw new Error('请先选择' + (what || '文件'));
    return f;
  }
  function options(pairs, cur) {
    return pairs.map(function (p) {
      return '<option value="' + p[0] + '"' + (p[0] === cur ? ' selected' : '') + '>' + H.escHtml(p[1]) + '</option>';
    }).join('');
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
  // three 抛的是英文原文，翻成「结论 → 下一步」，其余仍走门户统一口径
  var E3 = [
    ['Unsupported asset', '不是 glTF 2.0（版本过老或文件不是 gltf/glb），请重新导出为 glTF 2.0 / .glb'],
    ['Unknown file format', '这个 STL 既不是合法二进制也不是 ASCII（头部对不上），可能被截断或改过扩展名'],
    ['Unknown format', '容器头识别不了：FBX 需要 Kaydara 头且版本 ≥ 7000，老版本 FBX 请转成 .fbx(ASCII 2013+) 或 .glb'],
    ['FBX version not supported', 'FBX 版本过老（<7000），three 读不了，请在源头软件里另存为 2013/2016 或导成 .glb'],
    ['KHR_DRACO', '这份 GLB 用了 Draco 压缩，需要额外的 draco 解码器（本包未内置），请导出时关掉几何压缩'],
    ['KHR_texture_basisu', '这份 GLB 用了 KTX2/Basis 贴图，需要额外的 ktx2 转码器（本包未内置），请导出为普通 PNG/JPG 贴图'],
    ['KHR_mesh_quantization', '这份 GLB 用了 meshopt 量化，需要额外解码器（本包未内置），请导出时关闭该扩展'],
    ['webgl', '当前浏览器/显卡驱动拿不到 WebGL 上下文，无法显示 3D 画面；请换较新的 Chrome/Edge/Firefox，或在设置里硬件加速打开'],
    ['WebGL', '当前浏览器/显卡驱动拿不到 WebGL 上下文，无法显示 3D 画面；请换较新的 Chrome/Edge/Firefox，或在设置里硬件加速打开'],
    ['MeshoptDecoder', '这份 GLB 用了 meshopt 压缩，需要额外解码器（本包未内置）'],
    ['Unable to find entry-point function', 'GPU 着色器起不来（多半是驱动或浏览器禁用了 WebGL2），请更新驱动或换浏览器']
  ];
  function err3(e) {
    var msg = (e && e.message) || String(e);
    for (var i = 0; i < E3.length; i++) {
      if (msg.indexOf(E3[i][0]) >= 0) return E3[i][1] + '（原文：' + msg.slice(0, 140) + '）';
    }
    return H.errText(e);
  }

  /* =====================================================================
   * 1) 3D 模型查看
   * 支持的入口按扩展名分派：glb/gltf → GLTFLoader.parse(ArrayBuffer,'',onLoad,onError)
   * obj → OBJLoader.parse(text) 返回 Group；stl → STLLoader.parse(ArrayBuffer) 返回 BufferGeometry（自己套材质）；
   * fbx → FBXLoader.parse(ArrayBuffer,'') 返回 Group。
   * ===================================================================== */
  var CAP_VIEW = [
    '能力边界（照实说）：',
    '· 只保证 .glb，或贴图/几何都内嵌的 .gltf 可用。外链 .bin、外链贴图的 .gltf 拿不到附属文件',
    '  （GLTFLoader 会按相对路径自己再发请求，本地没有就报错），请优先用 .glb。',
    '· Draco / KTX2(Basis) / meshopt 压缩过的 GLB 需要额外解码器，本包没内置，会解析失败。',
    '· .obj 只读几何：同目录的 .mtl 与贴图不会被加载，统一套内置灰白材质。',
    '· 动画只播第一条 clip（glTF/FBX 的 animations[0]），其余 clip 不播、不混合、不能拖动时间轴。',
    '· 不算阴影、没有环境反射贴图（金属/粗糙度会偏"塑料"）；光照靠内置的半球光 + 两盏平行光。',
    '· 「点」模式用独立点云对象显示，蒙皮网格会按绑定姿势画（不含骨骼形变）；',
    '  「线框」是切 material.wireframe，密集网格上会有对角线感与闪点，属正常。',
    '· 超大模型会卡：>200 万三角面建议先在 Blender/objtrim 里减面；文件 >200 MB 本工具直接拒读',
    '  （整个文件要一次性进内存，浏览器标签页很容易崩）。',
    '· 截图导出走 canvas.toBlob/toDataURL：渲染器开了 preserveDrawingBuffer，所以「所见即所得」',
    '  （含当前背景色与线框/点模式），代价是显存与带宽略高一点。',
    '· 模型单位未知：下面所有尺寸就是模型里的数值本身，不换算成毫米/米。',
    '· 离开本工具或切到别的工具时会自动停掉渲染循环并释放几何/材质/贴图/渲染器，不需要手动"关闭"。'
  ].join('\n');

  H.def('3D 模型查看', '设计工具', '本地打开 GLB/glTF/OBJ/STL/FBX，转着看并读网格统计', '⬡', {
    title: '3D 模型查看（three.js · 全程本地解析 · 不上传）',
    sample: '该准备什么文件：优先 .glb（几何与贴图都在一个文件里）；.obj 只带几何、.stl 只带几何、.fbx 需 2013/2016 版以后。带外链 .bin 或外链贴图的 .gltf 打不开，请把贴图内嵌后重新导出。',
    mount: function (el) {
      el.innerHTML = '<input type="file" class="tool-file" accept=".glb,.gltf,.obj,.stl,.fbx" aria-label="模型文件">'
        + '<div class="tool-bar">'
        + '<label class="tool-lbl">显示 <select class="tool-sel">' + options([['solid', '实体'], ['wire', '线框'], ['points', '点']], 'solid') + '</select></label>'
        + '<label class="tool-lbl">背景 <select class="tool-sel">' + options([['light', '浅色'], ['dark', '深色'], ['grid', '网格地面对比用']], 'dark') + '</select></label>'
        + '<label class="tool-lbl">自动旋转 <input type="checkbox" id="v3Spin" checked aria-label="自动旋转"></label>'
        + '<button class="primary tool-run">载入并适配视角</button>'
        + '<button class="tool-copy">复制信息</button>'
        + '<button class="tool-copy" id="v3Reset">复位视角</button>'
        + '<button class="tool-dl">下载当前画面 PNG</button>'
        + '</div>'
        + '<pre class="tool-out"></pre>'
        + '<div class="tool-out" id="v3Stage" style="height:clamp(240px,46vh,460px);padding:0;margin:10px 0 0;background:#121821;overflow:hidden">'
        + '<div id="v3Hint" style="display:grid;place-items:center;height:100%;color:#8fb0d8;font-size:12px">选择文件后点「载入并适配视角」；拖拽=转，滚轮/双指=缩放</div></div>';

      var stage = el.querySelector('#v3Stage'), hint = el.querySelector('#v3Hint'), fileBox = el.querySelector('.tool-file');
      var spin = el.querySelector('#v3Spin');
      var NT = null, THREE = null;
      var renderer = null, scene = null, camera = null, controls = null, clock = null;
      var pivot = null, root = null, overlay = null, grid = null, mirrorGroups = null, pairs = null, meshes = [], mats = [];
      var ptsMat = null, ptsMatVC = null, mixer = null, action = null, raf = 0, guard = null, lastW = 0, lastH = 0;
      var report = '', loaded = null;
      function bgSpec() { return selAt(el, 1) }        // light / dark / grid
      function mode() { return selAt(el, 0) }          // solid / wire / points

      function ensureStage() {
        if (renderer) return;
        // 先用一张一次性小画布探上下文：不能在这张正式画布上 probe，否则 three 之后 getContext
        // 拿到的是这个「默认属性」的旧上下文，preserveDrawingBuffer 会被吃掉，截图就是黑图。
        if (!webglOK()) throw new Error('当前浏览器/显卡驱动拿不到 WebGL 上下文，无法显示 3D 画面。统计信息仍可用：点「载入并适配视角」失败前先看「复制信息」之外的字段，或换较新的 Chrome/Edge/Firefox、把设置里的硬件加速打开');
        var cv = document.createElement('canvas');
        cv.setAttribute('aria-label', '3D 视图');
        cv.style.display = 'block';
        cv.style.width = '100%'; cv.style.height = '100%';
        cv.style.touchAction = 'none';
        hint.style.display = 'none';
        stage.appendChild(cv);
        renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: false, preserveDrawingBuffer: true });
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
        renderer.outputColorSpace = THREE.SRGBColorSpace;
        scene = new THREE.Scene();
        camera = new THREE.PerspectiveCamera(45, 1, 1e-4, 1e6);
        camera.position.set(1, 0.75, 1);
        controls = new NT.OrbitControls(camera, cv);
        controls.enableDamping = true;      // 开了 damping 就必须每帧 update()
        controls.dampingFactor = 0.08;
        controls.rotateSpeed = 0.9;
        clock = new THREE.Clock();
        scene.add(new THREE.HemisphereLight(0xffffff, 0x4a5566, 0.75));
        scene.add(new THREE.AmbientLight(0xffffff, 0.35));
        var d1 = new THREE.DirectionalLight(0xffffff, 1.15); d1.position.set(6, 10, 8); scene.add(d1);
        var d2 = new THREE.DirectionalLight(0xffffff, 0.5); d2.position.set(-7, 4, -6); scene.add(d2);
        pivot = new THREE.Group(); scene.add(pivot);
        overlay = new THREE.Group(); overlay.visible = false; pivot.add(overlay);
        ptsMat = new THREE.PointsMaterial({ color: 0x2f7bff, size: 1.6, sizeAttenuation: false });
        ptsMatVC = new THREE.PointsMaterial({ color: 0xffffff, size: 1.6, sizeAttenuation: false, vertexColors: true });
        applyBg();
        resize();
        start();
      }

      function resize() {
        var w = stage.clientWidth || 320, h = stage.clientHeight || 240;
        if (w === lastW && h === lastH) return;
        renderer.setSize(w, h, false);        // false：尺寸交给 CSS，不去写 canvas 内联宽高
        camera.aspect = w / h; camera.updateProjectionMatrix();
        lastW = w; lastH = h;
      }

      function nice(v) {
        if (!(v > 0)) return 1;
        var p = Math.pow(10, Math.floor(Math.log(v) / Math.LN10)), m = v / p;
        return (m >= 5 ? 5 : m >= 2 ? 2 : 1) * p;
      }
      // 探 WebGL 能力用一次性画布，绝不碰要交给渲染器的那张（属性会被第一次 getContext 定死）
      function webglOK() {
        try {
          var c = document.createElement('canvas');
          return !!(c.getContext('webgl2') || c.getContext('webgl') || c.getContext('experimental-webgl'));
        } catch (e) { return false }
      }
      function applyBg() {
        if (!scene) return;
        var spec = bgSpec();
        scene.background = new THREE.Color(spec === 'light' ? 0xf2f6ff : 0x121821);
        if (grid) { pivot.remove(grid); grid.geometry.dispose(); if (grid.material.dispose) grid.material.dispose(); grid = null }
        if (spec === 'grid' && root) {          // 网格地面只在深色底上给对比，浅色底画出来看不清刻度
          var box = new THREE.Box3().setFromObject(root);
          if (!box.isEmpty()) {
            var c = box.getCenter(new THREE.Vector3()), s = box.getSize(new THREE.Vector3());
            var span = nice(Math.max(s.x, s.z) * 2.2);
            grid = new THREE.GridHelper(span, 20, 0x66b8ff, 0x2f4258);
            grid.position.set(c.x, box.min.y, c.z);
            pivot.add(grid);
          }
        }
      }

      /* 点模式：为每个 Mesh 生成一个共享同一 BufferGeometry 的 Points，挂在"镜像层级"里，
         每帧把源对象的局部变换拷给镜像对象，这样动画/父子关系都对得上；
         网格本身用 material.visible=false 关掉绘制（不用 object.visible，否则会把子节点一起藏掉）。
         镜像规则：overlay 自己是恒等变换；root 的局部变换由 overlayRoot 承载，只镜像 root 的后代，
         root 之上的祖先（pivot/scene）一律不镜像 —— 否则自动旋转会被叠两次，点云会转出去。 */
      var overlayRoot = null;
      function underRoot(node) { var p = node; while (p) { if (p === root) return true; p = p.parent } return false }
      function rootMirror() {
        if (!overlayRoot) {
          overlayRoot = new THREE.Group();
          overlay.add(overlayRoot);
          mirrorGroups.set(root, overlayRoot);
          pairs.push([root, overlayRoot]);      // root 自己的局部变换由 overlayRoot 承载
        }
        return overlayRoot;
      }
      function mirrorHost(node) {
        if (node === root) return rootMirror();
        if (!node || !underRoot(node)) return overlay;          // root 之上的祖先（pivot/scene）不镜像，恒等即可
        if (mirrorGroups.has(node)) return mirrorGroups.get(node);
        var host = mirrorHost(node.parent);
        var g = new THREE.Group();
        host.add(g);
        mirrorGroups.set(node, g);
        pairs.push([node, g]);
        return g;
      }
      function buildMirrors() {
        mirrorGroups = new Map(); pairs = []; overlayRoot = null;
        for (var i = 0; i < meshes.length; i++) {
          var m = meshes[i], geo = m.geometry;
          if (!geo || !geo.getAttribute || !geo.getAttribute('position')) continue;
          var pts = new THREE.Points(geo, geo.getAttribute('color') ? ptsMatVC : ptsMat);
          pts.frustumCulled = false;
          mirrorHost(m.parent).add(pts);
          mirrorHost(m);                        // 先把 m 的镜像组建好，m 里嵌套的网格子节点才知道挂哪儿
          pairs.push([m, pts]);
        }
      }
      function syncMirrors() {
        for (var i = 0; i < pairs.length; i++) {
          var s = pairs[i][0], t = pairs[i][1];
          t.position.copy(s.position); t.quaternion.copy(s.quaternion); t.scale.copy(s.scale);
        }
      }
      function applyMode() {
        if (!root) return;
        var md = mode(), isPts = md === 'points';
        if (isPts && !pairs) buildMirrors();
        for (var i = 0; i < mats.length; i++) { mats[i].wireframe = (md === 'wire'); mats[i].visible = !isPts }
        if (overlay) overlay.visible = isPts;
        if (isPts) syncMirrors();
      }

      function start() {
        if (raf) return;
        clock.getDelta();
        raf = requestAnimationFrame(loop);
      }
      function loop() {
        if (detached(el)) { free(); return }
        raf = requestAnimationFrame(loop);
        var dt = Math.min(clock.getDelta(), 0.1);
        if (root && spin && spin.checked) pivot.rotation.y += dt * 0.6;
        if (mixer && action) mixer.update(dt);
        resize();
        if (overlay && overlay.visible && pairs) syncMirrors();
        controls.update();                 // enableDamping 必须每帧 update
        renderer.render(scene, camera);
      }

      function disposeNode(obj) {
        var gs = [], ms = [], seenG = new Set(), seenM = new Set();
        obj.traverse(function (o) {
          if (o.geometry && !seenG.has(o.geometry)) { seenG.add(o.geometry); gs.push(o.geometry) }
          var list = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : [];
          for (var i = 0; i < list.length; i++) {
            var m = list[i];
            if (!m || seenM.has(m)) continue;
            seenM.add(m); ms.push(m);
            ['map', 'emissiveMap', 'normalMap', 'metalnessMap', 'roughnessMap', 'aoMap', 'alphaMap', 'bumpMap', 'displacementMap', 'lightMap', 'specularMap', 'envMap'].forEach(function (k) {
              var t = m[k]; if (t && t.dispose) t.dispose();
            });
            if (m.dispose) m.dispose();
          }
        });
        gs.forEach(function (g) { try { g.dispose() } catch (e) { } });
      }

      function free() {
        if (raf) { cancelAnimationFrame(raf); raf = 0 }
        if (guard) { guard(); guard = null }
        if (action && mixer) { try { mixer.stopAllAction() } catch (e) { } }
        mixer = null; action = null;
        if (root) { pivot && pivot.remove(root); disposeNode(root); root = null }
        if (overlay) { while (overlay.children.length) overlay.remove(overlay.children[0]) }
        mirrorGroups = null; pairs = null; overlayRoot = null; meshes = []; mats = []; loaded = null;
        if (grid) { try { grid.geometry.dispose(); grid.material.dispose() } catch (e) { } grid = null }
        if (ptsMat) { ptsMat.dispose(); ptsMat = null }
        if (ptsMatVC) { ptsMatVC.dispose(); ptsMatVC = null }
        if (controls) { try { controls.dispose() } catch (e) { } controls = null }
        if (renderer) {
          var cv = renderer.domElement;
          try { renderer.dispose() } catch (e) { }
          try { renderer.forceContextLoss() } catch (e) { }
          try { cv.parentNode && cv.parentNode.removeChild(cv) } catch (e) { }
          renderer = null; scene = null; camera = null; pivot = null; overlay = null; clock = null;
          lastW = 0; lastH = 0;
          if (document.body && document.body.contains(el) && hint) hint.style.display = 'grid';
        }
        report = '';
      }

      function extOf(n) { var m = /\.([a-z0-9]+)$/i.exec(String(n || '')); return m ? m[1].toLowerCase() : '' }
      function isGLB(buf) { try { return H.text(new Uint8Array(buf, 0, 4)) === 'glTF' } catch (e) { return false } }

      function parseModel(f, buf) {
        var ext = extOf(f.name);
        if (ext === 'glb' || ext === 'gltf' || isGLB(buf)) {
          return new Promise(function (res, rej) {
            try { new NT.GLTFLoader().parse(buf, '', function (g) { res({ obj: g.scene || g.scenes[0], clips: g.animations || [], kind: isGLB(buf) ? 'GLB（二进制 glTF）' : 'glTF' }) }, rej) } catch (e) { rej(e) }
          });
        }
        if (ext === 'obj') {
          var grp = new NT.OBJLoader().parse(H.text(new Uint8Array(buf)));
          var fb = new THREE.MeshStandardMaterial({ color: 0xbfcbe0, roughness: 0.85, metalness: 0.05 });
          grp.traverse(function (o) { if (o.isMesh) o.material = [fb] });   // .mtl 不存在，统一套内置材质（共享实例，dispose 走同一份）
          return Promise.resolve({ obj: grp, clips: [], kind: 'OBJ（纯几何，无 .mtl/贴图）' });
        }
        if (ext === 'stl') {
          var geo = new NT.STLLoader().parse(buf);
          var mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: 0xbfcbe0, roughness: 0.85, metalness: 0.05, side: THREE.DoubleSide }));
          return Promise.resolve({ obj: mesh, clips: [], kind: 'STL（纯几何，无材质/UV）' });
        }
        if (ext === 'fbx') {
          return Promise.resolve({ obj: new NT.FBXLoader().parse(buf, ''), clips: [], kind: 'FBX' });
        }
        throw new Error('扩展名「' + (ext || '无') + '」不在支持列表里。可用：.glb（首选）/.gltf（需内嵌）/.obj/.stl/.fbx');
      }

      function stats(obj, clips) {
        meshes = []; mats = [];
        var seenM = new Set(), texSeen = new Set(), texReady = 0, texPending = 0;
        var verts = 0, tris = 0, withNormal = 0, withUV = 0, withColor = 0, geos = new Set(), indexed = 0, lineObjs = 0, skinned = 0;
        obj.traverse(function (o) {
          if (o.isLine || o.isPoints || o.isSprite) lineObjs++;
          if (o.isSkinnedMesh) skinned++;
          if (!o.isMesh || !o.geometry) return;
          meshes.push(o);
          var g = o.geometry;
          if (!geos.has(g)) {
            geos.add(g);
            var p = g.getAttribute && g.getAttribute('position');
            if (p) { verts += p.count; tris += g.index ? Math.floor(g.index.count / 3) : Math.floor(p.count / 3) }
            if (g.getAttribute && g.getAttribute('normal')) withNormal++;
            if (g.getAttribute && (g.getAttribute('uv') || g.getAttribute('uv2'))) withUV++;
            if (g.getAttribute && g.getAttribute('color')) withColor++;
            if (g.index) indexed++;
          }
          var list = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : [];
          for (var i = 0; i < list.length; i++) {
            var m = list[i];
            if (!m || seenM.has(m)) continue;
            seenM.add(m); mats.push(m);
            ['map', 'emissiveMap', 'normalMap', 'metalnessMap', 'roughnessMap', 'aoMap', 'alphaMap', 'bumpMap', 'displacementMap', 'lightMap'].forEach(function (k) {
              var t = m[k]; if (!t || texSeen.has(t)) return;
              texSeen.add(t);
              if (t.source && t.source.data) texReady++; else texPending++;
            });
          }
        });
        var box = new THREE.Box3().setFromObject(obj);
        var size = box.isEmpty() ? null : box.getSize(new THREE.Vector3());
        var lines = [];
        lines.push('文件    : ' + (loaded.name || '未命名') + '（' + fmtSize(loaded.size) + '，' + loaded.bytes + ' 字节）');
        lines.push('解析器  : ' + loaded.kind + ' · three r169（NexThree 本地包，数据全程留在浏览器内存）');
        lines.push('网格数  : ' + fmtInt(meshes.length) + ' 个可渲染 Mesh' + (lineObjs ? '，另有 ' + fmtInt(lineObjs) + ' 个线/点/面片对象（不计入下面统计）' : ''));
        lines.push('顶点数  : ' + fmtInt(verts) + '（同一份 BufferGeometry 只数一次）');
        lines.push('三角面  : ' + fmtInt(tris) + (tris > 2000000 ? '  ← 超过 200 万，转着会明显卡，建议先减面' : ''));
        lines.push('索引化  : ' + indexed + ' / ' + geos.size + ' 份几何带索引');
        lines.push('材质数  : ' + fmtInt(mats.length) + (mats.length ? '（' + mats.slice(0, 8).map(function (m, i) { return m.name ? m.name : '未命名#' + (i + 1) }).join('、') + (mats.length > 8 ? '…' : '') + '）' : '（没有任何材质：会看到内置灰白材质兜不上了，多半是空文件）'));
        lines.push('顶点法线: ' + withNormal + ' / ' + geos.size + ' 份几何有 normal 属性' + (withNormal === 0 ? '（没有法线 → 光照会是一片平，必要时源头软件里"正常平滑/重新计算法线"后重导）' : ''));
        lines.push('UV      : ' + withUV + ' / ' + geos.size + ' 份几何有 uv 属性');
        lines.push('顶点色  : ' + withColor + ' / ' + geos.size + ' 份几何有 color 属性（「点」模式会直接用顶点色）');
        lines.push('贴图    : 读到像素的 ' + texReady + ' 张' + (texPending ? '，未就绪/外链取不到 ' + texPending + ' 张' : '') +
          (texReady && !texPending ? '（都内嵌，可用）' : texReady ? '（部分没数据，外链贴图请改用 .glb）' : '（无内嵌贴图）'));
        lines.push('蒙皮网格: ' + skinned + ' 个' + (skinned ? '（「点」模式按绑定姿势显示，不含骨骼形变）' : ''));
        lines.push('动画    : 共 ' + clips.length + ' 条 clip' + (clips.length ? '，正在播第 1 条「' + (clips[0].name || '未命名') + '」，其余不播、不混合' : '（没有动画，静止显示）'));
        if (size) {
          lines.push('包围盒  : 长 X ' + fmt(size.x) + ' · Y ' + fmt(size.y) + ' · Z ' + fmt(size.z) + '（对角线 ' + fmt(size.length()) + '）');
          lines.push('          ↑ 模型单位未知：这些就是模型里的数值本身，不代表毫米/米；导出前请确认单位与朝向（Z 轴朝上还是 Y 轴朝上）。');
        } else lines.push('包围盒  : 读不到（网格是空的，Box3 为空）');
        lines.push('视角    : 拖拽=旋转，滚轮/双指=缩放，右键/两指=平移；「复位视角」= 重新适配当前模型');
        lines.push('');
        lines.push(CAP_VIEW);
        return lines.join('\n');
      }

      function fitView() {
        if (!root || !camera) return;
        var box = new THREE.Box3().setFromObject(root);
        if (box.isEmpty()) return;
        var c = box.getCenter(new THREE.Vector3()), s = box.getSize(new THREE.Vector3());
        var r = Math.max(s.length() / 2, 1e-4);
        var f = camera.fov * Math.PI / 180;
        var hf = 2 * Math.atan(Math.tan(f / 2) * camera.aspect);
        var dist = r / Math.sin(Math.min(f, hf) / 2) * 1.12;
        camera.near = Math.max(r * 1e-4, 1e-4);
        camera.far = (dist + r) * 12;
        camera.updateProjectionMatrix();
        var dir = new THREE.Vector3(1, 0.7, 1).normalize();
        camera.position.copy(c).addScaledVector(dir, dist);
        controls.target.copy(c);
        controls.minDistance = dist * 0.02;
        controls.maxDistance = dist * 30;
        controls.update();
      }

      fileBox.onchange = function () {
        var f = fileBox.files[0];
        report = '';
        if (!f) { H.set(el, '未选择文件'); return }
        var ext = extOf(f.name);
        if (!/^(glb|gltf|obj|stl|fbx)$/.test(ext)) { H.set(el, '✗ 「' + f.name + '」的扩展名 .' + (ext || '无') + ' 不在支持列表：请用 .glb（首选）/ .gltf（贴图需内嵌）/ .obj / .stl / .fbx'); return }
        H.set(el, '已选择 ' + f.name + '（' + fmtSize(f.size) + '），点「载入并适配视角」开始解析。');
      };

      H.bind(el, function () {
        var f = pick(el, '模型文件');
        if (f.size > 200 * KB * KB) throw new Error('文件 ' + fmtSize(f.size) + ' 超过 200 MB：整个模型要一次性读进内存，浏览器标签页很容易崩，请先减面/压缩（Blender「Decimate」或 gltf-transform draco 之外的精简管线）');
        return say(el, '正在加载 three.js（本地包 ' + fmtSize(806 * KB) + ' 左右，只在这台机器上跑一次）…').then(function () {
          return H.need('vendor/nex-three.js', 'NexThree');
        }).then(function (N) {
          NT = N; THREE = N.THREE;
          return say(el, '正在读取 ' + f.name + '（' + fmtSize(f.size) + '）…');
        }).then(function () { return readBuf(f) }).then(function (buf) {
          return say(el, '正在解析几何…（大模型这步会占住主线程几秒）').then(function () {
            // 字节数要带出来：再往后的 then 里已经没有 buf 这个变量了（踩过：ReferenceError: buf is not defined）
            return parseModel(f, buf).then(function (res) { res.bytes = buf.byteLength; return res });
          });
        }).then(function (res) {
          ensureStage();
          if (root) { pivot.remove(root); disposeNode(root); mixer = null; action = null }
          overlay.clear();
          mirrorGroups = null; pairs = null; overlayRoot = null;
          root = res.obj;
          root.frustumCulled = false;
          pivot.rotation.set(0, 0, 0);      // 换模型时把自转的偏角清零，视角才可比
          pivot.add(root);
          loaded = { name: f.name, size: f.size, bytes: res.bytes, kind: res.kind };
          report = stats(root, res.clips);
          applyBg(); applyMode(); fitView();
          if (res.clips.length) {
            mixer = new THREE.AnimationMixer(root);
            action = mixer.clipAction(res.clips[0]);
            action.play();
          }
          // 截图文件名要带模型名，所以每次载入后重新登记一次下载按钮
          H.download(el, pngName(), grabPng);
          H.set(el, report);
          if (!guard) guard = leaveGuard(el, free);
          if (!meshes.length) H.set(el, report + '\n\n✗ 这个文件解析成功但一个三角面都没有：多半是只有节点/相机/空网格，或导出时没勾选「导出网格」。');
        }, function (e) {
          throw new Error(err3(e));
        });
      });

      function pngName() {
        var s = String(loaded ? loaded.name : 'model').replace(/\.[^.]*$/, '').replace(/[^\w一-鿿-]+/g, '_').slice(0, 40);
        return (s || 'model') + '-view.png';
      }
      // H.download 的 make() 必须同步给 Blob：toBlob 是异步的，所以走 toDataURL + 解 base64
      function grabPng() {
        if (!renderer || !root) throw new Error('还没有画面可导出：先点「载入并适配视角」');
        var cv = renderer.domElement;
        if (!cv.toDataURL) throw new Error('当前浏览器不支持 canvas.toDataURL，导不出来');
        var url = cv.toDataURL('image/png');
        if (!/^data:image\/png/.test(url)) throw new Error('导出来的不是 PNG 数据，画面可能被浏览器判定为脏（换一次背景再试）');
        H.set(el, report + '\n\n截图：' + cv.width + ' × ' + cv.height + ' 像素（含当前背景色与实体/线框/点模式；渲染器开了 preserveDrawingBuffer，所以是所见即所得）');
        return new Blob([H.unb64(url.split(',')[1])], { type: 'image/png' });
      }

      el.querySelector('#v3Reset').onclick = function () {
        if (!root) { H.set(el, '还没有模型可复位：先「载入并适配视角」。'); return }
        pivot.rotation.set(0, 0, 0);
        fitView();
        H.set(el, report + '\n\n已复位视角（自动旋转的偏角也清零）。');
      };
      // 模式/背景/自转改了立刻生效，不用重新载入
      el.querySelectorAll('.tool-sel')[0].onchange = function () { if (root) applyMode() };
      el.querySelectorAll('.tool-sel')[1].onchange = function () { applyBg() };
      H.bindCopy(el);
      H.download(el, 'model-view.png', grabPng);
    }
  });

  /* =====================================================================
   * 2) STL 网格体检与重量估算
   * STLLoader.parse(ArrayBuffer) 同时支持二进制与 ASCII STL，返回非索引 BufferGeometry（自带 normal，无 UV）。
   * 水密性 = 数边启发式；体积 = 带符号四面体求和。两者都在去重后的索引网格上算。
   * ===================================================================== */
  var DENS = [
    { id: 'pla', name: 'PLA 聚乳酸', d: 1.24 },
    { id: 'petg', name: 'PETG', d: 1.27 },
    { id: 'abs', name: 'ABS', d: 1.04 },
    { id: 'tpu', name: 'TPU 95A 柔性', d: 1.21 },
    { id: 'pa12', name: 'PA12 / 尼龙', d: 1.01 },
    { id: 'pc', name: 'PC 聚碳酸酯', d: 1.20 },
    { id: 'resin', name: '光固化标准树脂', d: 1.10 },
    { id: 'resin-tough', name: '光固化韧性（类 ABS）树脂', d: 1.15 },
    { id: 'al', name: '铝合金（金属打印/CNC）', d: 2.70 },
    { id: 'ss', name: '不锈钢（金属打印）', d: 7.90 },
    { id: 'ti', name: '钛合金（金属打印）', d: 4.50 },
    { id: 'plaster', name: '石膏/砂岩复合材料', d: 2.31 },
    { id: 'none', name: '只要体积，不算克重', d: 0 }
  ];
  var UNITS = { mm: 1, cm: 10, m: 1000, in: 25.4, ft: 304.8 };
  var CAP_STL = [
    '边界与口径（照实说）：',
    '· 只收 .stl：这格式本身只有三角面，没有材质、UV、单位、装配层级，也没有颜色。',
    '· 二进制与 ASCII 两种 STL 都能读（STLLoader 靠头部 80 字节 + 面数×50 判格式，不靠扩展名）。',
    '· 水密性是启发式：只统计「一条边被几个三角形共用」。真正的水密/流形还要看法线一致、无自交、',
    '  无孤点、无重复面，严格检查请用 Meshmixer / Netfabb / admesh / PrusaSlicer 的"修复"按钮。',
    '· 顶点去重依赖容差（见「顶点合并」）。CAD 导出常在分片接缝处留下 1e-5 量级的缝隙，',
    '  「严格」会把这些接缝算成开口边；先试「标准」，还报开口再试「宽松」。',
    '· 体积 = 带符号四面体求和，只有封闭网格才可信。开口网格给出来的数字没有物理意义，会标红提示。',
    '· 法线朝向整体反了会让体积算成负数：本工具取绝对值并提示，但负值本身就说明绕序有问题，切片软件可能报"反转模型"。',
    '· 单位：STL 不带单位，本工具按你在「模型单位」里选的解释算（默认 mm，这是 3D 打印的事实标准）。',
    '  选错了克重会差 1000 倍量级，务必先在源头软件里核对一个已知尺寸。',
    '· 克重是「实心件」理论值。FDM 有填充率、树脂件有中空/支撑，实际用料远小于它；',
    '  价格、填充率、壁厚、打印时间与电费一律不在这里算 —— 把上面的「体积 cm³」抄进',
    '  「3D 打印用料与成本计算」（用料来源选「直接给体积」）继续算，那张密度表和这里是同一份。'
  ].join('\n');

  H.def('STL 网格体检与重量估算', '开发工具', '查开口/非流形边、算体积与实心克重、估耗材长度', '⬢', {
    title: 'STL 网格体检（水密启发式 · 体积 · 用料估算）',
    sample: '该准备什么文件：一个 .stl（二进制或 ASCII 都行）。想要准确克重，先在导出软件里确认模型单位是毫米；只想看有没有开口，直接把切片前那份 STL 丢进来。',
    mount: function (el) {
      el.innerHTML = '<input type="file" class="tool-file" accept=".stl" aria-label="STL 文件">'
        + '<div class="tool-bar">'
        + '<label class="tool-lbl">模型单位 <select class="tool-sel">' + options([['mm', '毫米 mm（3D 打印常用）'], ['cm', '厘米 cm'], ['m', '米 m'], ['in', '英寸 in'], ['ft', '英尺 ft']], 'mm') + '</select></label>'
        + '<label class="tool-lbl">材料 <select class="tool-sel">' + options(DENS.map(function (m) { return [m.id, m.name + (m.d ? '（' + m.d + ' g/cm³）' : '')] }), 'pla') + '</select></label>'
        + '<label class="tool-lbl">顶点合并 <select class="tool-sel">' + options([['strict', '严格（坐标完全相同才算同一个点）'], ['std', '标准（容差 = 对角线的 1e-7，推荐）'], ['loose', '宽松（容差 = 对角线的 1e-5，专治分片接缝）']], 'std') + '</select></label>'
        + '<label class="tool-lbl">线材直径 <select class="tool-sel">' + options([['1.75', '1.75 mm（主流）'], ['2.85', '2.85 mm / 3.0 mm（Ultimaker 系）'], ['3', '3.00 mm']], '1.75') + '</select></label>'
        + '<button class="primary tool-run">体检并估算</button><button class="tool-copy">复制报告</button>'
        + '</div><pre class="tool-out"></pre>';

      var fileBox = el.querySelector('.tool-file');
      var NT = null;
      fileBox.onchange = function () {
        var f = fileBox.files[0];
        if (!f) { H.set(el, '未选择文件'); return }
        if (!/\.stl$/i.test(f.name || '')) { H.set(el, '✗ 「' + f.name + '」不是 .stl：本工具只处理 STL（其他格式请用「3D 模型查看」，或在源头软件里导出成 STL）'); return }
        H.set(el, '已选择 ' + f.name + '（' + fmtSize(f.size) + '），点「体检并估算」。');
      };

      function dedupAndCount(A, s, o, n, tol) {
        // 逐顶点量化后合并同一点；返回 原始顶点索引 → 唯一点索引 的映射，以及唯一点坐标
        var map = new Map(), vids = new Uint32Array(n), ux = new Float64Array(n), uy = new Float64Array(n), uz = new Float64Array(n);
        var uniq = 0, bad = 0;
        for (var i = 0; i < n; i++) {
          var x = A[i * s + o], y = A[i * s + o + 1], z = A[i * s + o + 2];
          if (!(isFinite(x) && isFinite(y) && isFinite(z))) { bad++; vids[i] = 4294967295; continue }
          var k = tol > 0 ? (Math.round(x / tol) + '|' + Math.round(y / tol) + '|' + Math.round(z / tol)) : (x + '|' + y + '|' + z);
          var id = map.get(k);
          if (id === undefined) { id = uniq; map.set(k, id); ux[id] = x; uy[id] = y; uz[id] = z; uniq++ }
          vids[i] = id;
        }
        return { vids: vids, ux: ux, uy: uy, uz: uz, uniq: uniq, bad: bad };
      }

      H.bind(el, function () {
        var f = pick(el, 'STL 文件');
        if (!/\.stl$/i.test(f.name || '')) throw new Error('只接受 .stl 文件（「3D 模型查看」支持 glb/gltf/obj/fbx，去那边看模型）');
        if (f.size > 200 * KB * KB) throw new Error('文件 ' + fmtSize(f.size) + ' 超过 200 MB，请先减面：STL 是这个体积最常见的坏消息来源');
        return say(el, '正在加载 three.js 的 STL 解析器…').then(function () {
          return H.need('vendor/nex-three.js', 'NexThree');
        }).then(function (N) {
          NT = N;
          return say(el, '正在读取 ' + f.name + '（' + fmtSize(f.size) + '）…');
        }).then(function () { return readBuf(f) }).then(function (buf) {
          return say(el, '正在解析三角面…').then(function () { return buf });
        }).then(function (buf) {
          var geo = new NT.STLLoader().parse(buf);
          var pos = geo.getAttribute('position');
          if (!pos) throw new Error('解析结果里没有 position 属性：这份 STL 是空的（没有任何 facet）');
          var A = pos.array, s = pos.itemSize, o = pos.offset || 0;
          var vcount = pos.count, tri = Math.floor(vcount / 3);
          var odd = vcount % 3;                    // STL 每 3 个顶点一个 facet，多出来的尾巴丢掉
          if (!tri) throw new Error('一个三角形都没有：这份 STL 是空的（或只有零点几个 facet）');
          var noNormal = !(geo.getAttribute && geo.getAttribute('normal'));

          // 包围盒（直接从原始坐标扫一遍，避开 Box3 需要整个 THREE 场景）
          var minx = Infinity, miny = Infinity, minz = Infinity, maxx = -Infinity, maxy = -Infinity, maxz = -Infinity;
          for (var i = 0; i < tri; i++) {
            for (var q = 0; q < 3; q++) {
              var x0 = A[(i * 3 + q) * s + o], y0 = A[(i * 3 + q) * s + o + 1], z0 = A[(i * 3 + q) * s + o + 2];
              if (!(isFinite(x0) && isFinite(y0) && isFinite(z0))) continue;
              if (x0 < minx) minx = x0; if (x0 > maxx) maxx = x0;
              if (y0 < miny) miny = y0; if (y0 > maxy) maxy = y0;
              if (z0 < minz) minz = z0; if (z0 > maxz) maxz = z0;
            }
          }
          if (!isFinite(minx)) throw new Error('全部坐标都不是有限数（NaN/Inf），文件坏了，请重新导出');
          var dx = maxx - minx, dy = maxy - miny, dz = maxz - minz;
          var diag = Math.sqrt(dx * dx + dy * dy + dz * dz);
          var mode = selAt(el, 2);
          var tol = mode === 'strict' ? 0 : diag * (mode === 'loose' ? 1e-5 : 1e-7);

          return say(el, '正在做顶点合并与数边（' + fmtInt(tri) + ' 个三角形，大网格这一步要几秒…）').then(function () {
            var dd = dedupAndCount(A, s, o, vcount, tol);
            var vids = dd.vids, ux = dd.ux, uy = dd.uy, uz = dd.uz, U = dd.uniq;
            var span = U + 1;                       // 边键 = min*span + max，保证 < 2^53
            var edges = new Map();
            var vol6 = 0, area2 = 0, degenerate = 0, skipped = 0, flipVsNormal = 0, withNormal = noNormal ? 0 : 1;
            var nrm = withNormal ? geo.getAttribute('normal') : null;
            var NA = nrm ? nrm.array : null, ns = nrm ? nrm.itemSize : 0, nOff = nrm ? (nrm.offset || 0) : 0;
            for (var t = 0; t < tri; t++) {
              var b = t * 3;
              var ia = vids[b], ib = vids[b + 1], ic = vids[b + 2];
              if (ia === 4294967295 || ib === 4294967295 || ic === 4294967295) { skipped++; continue }
              var ax = ux[ia], ay = uy[ia], az = uz[ia];
              var bx = ux[ib], by = uy[ib], bz = uz[ib];
              var cx = ux[ic], cy = uy[ic], cz = uz[ic];
              // 无向边计数（键 = 小索引×span + 大索引，同一个数只表示一条无向边）
              var k1 = ia < ib ? ia * span + ib : ib * span + ia;
              var k2 = ib < ic ? ib * span + ic : ic * span + ib;
              var k3 = ic < ia ? ic * span + ia : ia * span + ic;
              edges.set(k1, (edges.get(k1) || 0) + 1);
              edges.set(k2, (edges.get(k2) || 0) + 1);
              edges.set(k3, (edges.get(k3) || 0) + 1);
              // n = (b-a)×(c-a)：长度 = 2×三角形面积，方向 = 这片面的几何法线
              var ex = bx - ax, ey = by - ay, ez = bz - az, fx = cx - ax, fy = cy - ay, fz = cz - az;
              var crx = ey * fz - ez * fy, cry = ez * fx - ex * fz, crz = ex * fy - ey * fx;
              // 带符号四面体体积：V = Σ a·((b-a)×(c-a))/6（与 a·(b×c)/6 恒等，原点无关）
              vol6 += ax * crx + ay * cry + az * crz;
              area2 += Math.sqrt(crx * crx + cry * cry + crz * crz);
              if (crx === 0 && cry === 0 && crz === 0) degenerate++;
              // STL 每个 facet 自带的法线 vs 绕序算出的几何法线：点积为负说明这片面朝向反了
              if (NA) {
                var nx = NA[b * ns + nOff], ny = NA[b * ns + nOff + 1], nz = NA[b * ns + nOff + 2];
                if (isFinite(nx) && (nx || ny || nz)) { if (nx * crx + ny * cry + nz * crz < 0) flipVsNormal++ }
              }
            }
            var eTotal = edges.size, ePair = 0, eOpen = 0, eMany = 0;
            edges.forEach(function (c) { if (c === 1) eOpen++; else if (c === 2) ePair++; else eMany++ });
            var ratio = eTotal ? ePair / eTotal : 0;
            var signedVol = vol6 / 6;                       // 模型单位的立方
            var us = UNITS[selAt(el, 0)] || 1;               // 1 个模型单位 = 多少 mm
            var mm3 = Math.abs(signedVol) * us * us * us;
            var cm3 = mm3 / 1000;
            var areaMm2 = (area2 / 2) * us * us;
            var watertight = ratio >= 0.99 && eMany === 0 && eOpen <= Math.max(1, Math.round(eTotal * 0.005));

            var m = null; var mid = selAt(el, 1);
            for (var k = 0; k < DENS.length; k++) if (DENS[k].id === mid) m = DENS[k];
            var dia = Number(selAt(el, 3)) || 1.75;
            var mmLen = dia > 0 ? mm3 / (Math.PI * Math.pow(dia / 2, 2)) : 0;
            var grams = m && m.d ? cm3 * m.d : 0;

            var L = [];
            L.push('文件    : ' + (f.name || '未命名') + '（' + fmtSize(f.size) + '，' + buf.byteLength + ' 字节）');
            L.push('格式    : ' + stlFlavor(buf) + ' · 解析器 three r169 STLLoader（二进制与 ASCII 都支持）');
            L.push('三角面  : ' + fmtInt(tri) + (odd ? '（文件尾部还剩 ' + odd + ' 个不成面的顶点，已忽略）' : ''));
            L.push('顶点    : 文件里写了 ' + fmtInt(vcount) + ' 个（STL 每个三角形各存一份，本来就不共用）');
            L.push('          按' + ({ strict: '严格：坐标完全相同', std: '标准：容差 = 对角线×1e-7', loose: '宽松：容差 = 对角线×1e-5' })[mode] + ' ' + (tol > 0 ? '≈' + fmt(tol, 8) + ' 合并后 ' : '合并后 ')
              + fmtInt(dd.uniq) + ' 个唯一点（压掉 ' + fmtInt(vcount - dd.uniq) + ' 个，压缩率 ' + fmt(100 * (vcount - dd.uniq) / vcount, 1) + '%）');
            if (dd.bad) L.push('          ⚠ 有 ' + fmtInt(dd.bad) + ' 个顶点坐标是 NaN/Inf，相关三角形已从统计里剔除（跳过 ' + fmtInt(skipped) + ' 个面）');
            L.push('包围盒  : X ' + fmt(dx) + ' · Y ' + fmt(dy) + ' · Z ' + fmt(dz) + '（模型单位，对角线 ' + fmt(diag) + '）');
            L.push('          按「1 单位 = ' + fmt(us) + ' mm」解释 → ' + fmt(dx * us) + ' × ' + fmt(dy * us) + ' × ' + fmt(dz * us) + ' mm');
            L.push('退化面  : ' + fmtInt(degenerate) + ' 个（三个点共线/重合，面积为 0，切片软件通常会忽略）');
            L.push('自带法线: ' + (withNormal ? '有（STL 每个面一条）' : '无 —— STLLoader 这次没给出 normal，下面的"法线与绕序一致性"检查跳过'));
            L.push('UV/材质 : 无 —— STL 格式本身不存这些');
            L.push('');
            L.push('【水密性 · 启发式】');
            L.push('  去重后的无向边共 ' + fmtInt(eTotal) + ' 条：');
            L.push('    被 2 个三角形共用（正常）  : ' + fmtInt(ePair) + ' 条 · ' + fmt(100 * ratio, 2) + '%');
            L.push('    只被 1 个三角形共用（开口）: ' + fmtInt(eOpen) + ' 条' + (eOpen ? ' ← 这些边就是洞/破口的边界' : ''));
            L.push('    被 ≥3 个三角形共用（非流形）: ' + fmtInt(eMany) + ' 条' + (eMany ? ' ← 折叠面/内部面/两面贴一面，切片会报"非流形边"' : ''));
            L.push('  判定：' + (watertight
              ? '✓ 看起来水密（≥99% 的边成对、几乎无开口边、无非流形边）。仍不保证没有自交与内部壳。'
              : '✗ 大概率不水密：开口边 ' + fmtInt(eOpen) + ' 条 / 非流形边 ' + fmtInt(eMany) + ' 条。'
                + '先换「顶点合并」到「标准/宽松」再跑一次；还是开口就得在 Meshmixer / Netfabb / PrusaSlicer 里修复。'));
            L.push('  算法说明：这是「每条边是否恰好被两个三角形共用」的比例，属于启发式，不是严格流形检查：');
            L.push('            不查顶点法线一致性以外的自交、嵌套壳、孤立点、重复面，也不做欧拉示性数校验。');
            L.push('');
            L.push('【体积 · 带符号四面体求和】');
            L.push('  原始结果（模型单位的立方）: ' + fmt(signedVol, 6) + '  ← 符号来自三角形绕序');
            if (signedVol < 0) L.push('  ⚠ 算出来是负数：整体法线/绕序反了（切片软件多半会提示"反转模型"）。已取绝对值继续估算，但请把源文件改对。');
            if (flipVsNormal && tri) {
              var fp = 100 * flipVsNormal / tri;
              L.push('  法线与绕序相反的三角形: ' + fmtInt(flipVsNormal) + ' 个（' + fmt(fp, 1) + '%）' + (fp > 1 ? ' ← 朝向不统一，体积与切片都可能出问题' : ''));
            }
            L.push('  采用 |V| = ' + fmt(Math.abs(signedVol), 6) + ' 单位³ = ' + fmtS(mm3) + ' mm³ = ' + fmtS(cm3) + ' cm³（要抄给别的工具就用这个 cm³）');
            if (!watertight) {
              L.push('  ✗ 注意：网格不封闭（开口边 ' + fmtInt(eOpen) + ' 条 / 非流形边 ' + fmtInt(eMany) + ' 条），上面这个体积值不可信：');
              L.push('     开口处等于偷偷补了一张面，非流形处同一段体积可能被数了两次。只能当"量级参考"，别拿去报价或算材料。');
            }
            L.push('  表面积（所有三角形面积之和，不含打印壳厚）: ' + fmtS(areaMm2) + ' mm² = ' + fmtS(areaMm2 / 100) + ' cm²');
            L.push('');
            L.push('【用料估算（按所选单位解释；单位选错会差 1000 倍量级）】');
            if (m && m.d) {
              L.push('  ' + m.name + '：密度 ' + m.d + ' g/cm³（与「3D 打印用料与成本计算」用的是同一张表）');
              L.push('    实心克重 : ' + fmtS(grams) + ' g = ' + fmtS(grams / 1000) + ' kg');
              L.push('    ' + dia + ' mm 耗材长度 : ' + fmtS(mmLen) + ' mm ≈ ' + fmtS(mmLen / 1000) + ' m');
              L.push('    （线材按 ' + dia + ' mm 圆截面连续挤出算，截面积 ' + fmt(Math.PI * Math.pow(dia / 2, 2), 4) + ' mm²；回抽/塔/支撑另计）');
              L.push('  ⚠ 这是「实心件」理论值：FDM 有填充率（20% 常见）、树脂件常做 hollow + 排液孔，');
              L.push('     实际用料会明显小于它。要算钱/时间/填充/壁厚/支撑/失败率，请把这个 cm³ 抄到');
              L.push('     「3D 打印用料与成本计算」，用料来源选「直接给体积 cm³」。价格与费率逻辑一律不在这里重复实现。');
            } else {
              L.push('  选了「只要体积，不算克重」：克重与耗材长度需要材料密度，换一项即可重算（不用重新读文件）。');
            }
            L.push('');
            L.push(CAP_STL);
            H.set(el, L.join('\n'));
            return undefined;
          });
        }).then(undefined, function (e) { throw new Error(err3(e)) });
      });

      // 自己判二进制/ASCII（不靠扩展名）：二进制 = 80 字节头 + uint32 面数，且总长恰好 84 + 面数×50
      function stlFlavor(buf) {
        try {
          var dv = new DataView(buf);
          var head = H.text(new Uint8Array(buf, 0, Math.min(5, dv.byteLength)));
          var faces = dv.byteLength >= 84 ? dv.getUint32(80, true) : 0;
          if (faces > 0 && 84 + faces * 50 === dv.byteLength) {
            return head === 'solid'
              ? '二进制 STL（' + fmtInt(faces) + ' 个 facet；开头是 "solid" 字样，容易被当成 ASCII，靠长度校验才认出来）'
              : '二进制 STL（' + fmtInt(faces) + ' 个 facet，84 + 面数×50 长度校验通过）';
          }
          var txt = H.text(new Uint8Array(buf, 0, Math.min(buf.byteLength, 8192)));
          if (/facet\s+normal/.test(txt)) return 'ASCII STL（文本 solid/facet normal 结构，面数由解析器统计，大文件会比二进制的慢）';
          return 'STL（长度校验与 ASCII 特征都不完全符合，但 STLLoader 仍解出了网格 —— 可能是非标准导出，数值请以实际为准）';
        } catch (e) { return 'STL（格式判定失败，已按 STLLoader 的结果统计）' }
      }

      H.bindCopy(el);
    }
  });
})();
