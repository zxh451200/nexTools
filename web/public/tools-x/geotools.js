/* NexTools 门户 · 工具「地理面积与质心」（计算转换）
 * TOOLS.md ㉚「地理计算(距离/面积/缓冲)/投影」的落地：面积/质心用 vendor/nex-geo.js
 * （turf 7.4.0 的 @turf/area + @turf/centroid + @turf/helpers，全局 NexGeo），点在内自实现。
 *
 * 与同仓库已有工具的分工：
 *   - 「GeoJSON 多边形面积与质心」(geo3.js) 做球面/椭球/投影多口径对照与逐环体检；
 *   - 本工具做「粘贴 → 校验 → 面积多单位 → turf 质心 → 包围盒 → 顶点闭合 → 点在内」的完整交互，
 *     并把逐面明细导出成 FeatureCollection（下载 .json）。
 *
 * 能力边界（不编造）：
 *   - turf area 是球面口径（平均地球半径 6371008.8 m），不是 WGS84 椭球面积；
 *   - turf centroid 是顶点等权平均，不是面积质心，也不保证落在面内；
 *   - 缓冲带未提供：本机打包的 @turf/buffer 依赖 jsts，在无 window 的沙箱里初始化失败
 *     （实测 Cannot read properties of undefined (reading 'interfaces_')），浏览器内未验证，
 *     所以这里不给假实现。
 *   - 自相交检测未做，只在结果里明确写「未检测」。
 * 纪律：ES5（var/function），不写 let/const/箭头/模板串；Promise 只用 .then；错误文案中文三层。 */
(function () {
  var H = window.__nexH;
  if (!H) return;

  // 1 亩 = 10000/15 m² = 666.666... m²（法定换算）
  var MU_M2 = 10000 / 15;
  // 纬度 1° 的近似长度；经度再乘中纬度 cos（本工具只做量级近似）
  var KM_PER_DEG = 111.32;
  var SELF_AREA_KM2 = 12363.718145180046;

  var NOTES = [
    '面积是球面口径：turf area 用平均地球半径 6,371,008.8 m，不是 WGS84 椭球；与官方测绘/投影面积可差 ±0.7% 量级。',
    '质心是球面质心口径的 turf centroid：经纬度顶点等权平均（多面按顶点数加权），不是面积质心，也不保证落在面内；不能当标注点。',
    '包围盒的 km 是近似：按 111.32 km/°、经度乘中纬度 cos 收缩；不是测地线长度。',
    '点在面内：自实现射线法 + 奇偶规则；洞不特殊处理（所有环一视同仁），多面重叠按奇偶（重叠两次判外），自交时不可靠；边界点单独提示。',
    '自相交检测未做；需要严格检测请用「GeoJSON 校验与坐标改写」。',
    '缓冲带未提供（依赖的几何库在当前构建下不可靠）。',
    '多面面积逐面相加，重叠部分重复计；不做并集/差集。',
    '坐标只按 WGS84 经纬度 [经度, 纬度] 解读；crs 成员被忽略；Z 值忽略。'
  ];

  var SAMPLE = JSON.stringify({
    type: 'Feature',
    properties: { name: '自检方框 1°×1°', note: '面积应 ≈12364 km²，质心 (0.5, 0.5)' },
    geometry: {
      type: 'Polygon',
      coordinates: [[[0, 0], [0, 1], [1, 1], [1, 0], [0, 0]]]
    }
  }, null, 2);

  // ---------- 小工具 ----------
  function trim(s) { return String(s == null ? '' : s).replace(/^\s+|\s+$/g, ''); }
  function isArr(v) { return Object.prototype.toString.call(v) === '[object Array]'; }
  function isNum(v) { return typeof v === 'number' && isFinite(v); }
  function samePos(a, b) { return a && b && a[0] === b[0] && a[1] === b[1]; }

  function valueDesc(v) {
    if (v === null) return 'null';
    if (v === undefined) return 'undefined';
    if (typeof v === 'string') return '字符串 "' + (v.length > 30 ? v.slice(0, 30) + '…' : v) + '"';
    if (typeof v === 'number') return '数字 ' + v;
    if (typeof v === 'boolean') return '布尔 ' + v;
    if (isArr(v)) return '数组（长度 ' + v.length + '）';
    if (typeof v === 'object') return '对象';
    return typeof v;
  }

  // 错误统一三层：结论 → 下一步动作 →（原始信息/位置）
  function err3(head, action, detail) {
    var msg = head + ' → ' + action;
    if (detail) msg += '（' + detail + '）';
    var e = new Error(msg);
    e.__nexGeoUser = true;
    return e;
  }

  function detailOf(e) {
    var s = '';
    try { s = H.errText(e); } catch (x) { s = ''; }
    if (!s) s = (e && e.message) || String(e);
    s = String(s).replace(/[\r\n]+/g, ' ');
    if (s.length > 220) s = s.slice(0, 220) + '…';
    return s;
  }

  // 数字格式化：分组 + 固定小数；-0.000000 显示为 0.000000
  function grouped(n, d) {
    if (!isNum(n)) return '—';
    var s = n.toFixed(d);
    if (/^-0(\.0+)?$/.test(s)) s = s.slice(1);
    var p = s.split('.');
    p[0] = p[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return p.join('.');
  }
  function coord6(v) {
    var s = Number(v).toFixed(6);
    return s === '-0.000000' ? '0.000000' : s;
  }
  function coordText(v) {
    return (v === null || v === undefined || !isNum(v)) ? '—' : coord6(v);
  }

  // ---------- 输入解析 ----------
  function parseJsonText(text) {
    var s = trim(text);
    if (s === '') {
      throw err3('还没有 GeoJSON 输入', '把 Feature / FeatureCollection / Polygon / MultiPolygon 粘贴到第一个输入框，或点「填入示例」', '输入框为空');
    }
    if (s.charCodeAt(0) === 0xFEFF) s = trim(s.slice(1));
    try {
      return JSON.parse(s);
    } catch (e) {
      throw err3(
        'GeoJSON 解析失败：不是合法 JSON',
        '检查括号、逗号、引号是否成对；若是截断或多余逗号，可先用门户里的「JSON 智能修复」修一版再粘贴',
        '浏览器原文：' + detailOf(e)
      );
    }
  }

  function parsePointText(raw) {
    var s = trim(raw);
    if (s === '') return null;
    s = s.replace(/[\[\]()（）]/g, ' ');
    var parts = s.split(/[\s,，]+/);
    var arr = [];
    for (var i = 0; i < parts.length; i++) if (parts[i] !== '') arr.push(parts[i]);
    if (arr.length !== 2) {
      throw err3(
        '点坐标格式不对：需要两个数字（经度,纬度）',
        '按 lng,lat 填写，例如 116.397,39.909；不要带括号、单位或第三个数字',
        '当前输入：' + (s.length > 70 ? s.slice(0, 70) + '…' : s)
      );
    }
    var lng = Number(arr[0]), lat = Number(arr[1]);
    if (!isNum(lng)) {
      throw err3('点坐标的经度不是数字：' + arr[0], '经度必须是不带单位的数字，例如 116.397；顺序是 [经度, 纬度]', '当前输入：' + (s.length > 70 ? s.slice(0, 70) + '…' : s));
    }
    if (!isNum(lat)) {
      throw err3('点坐标的纬度不是数字：' + arr[1], '纬度必须是不带单位的数字，例如 39.909；顺序是 [经度, 纬度]', '当前输入：' + (s.length > 70 ? s.slice(0, 70) + '…' : s));
    }
    if (lng < -180 || lng > 180) {
      throw err3('点坐标的经度 ' + lng + ' 越界', '经度必须在 -180–180 之间；若你把 [纬度,经度] 写反了，请交换后重试', '当前输入：' + (s.length > 70 ? s.slice(0, 70) + '…' : s));
    }
    if (lat < -90 || lat > 90) {
      throw err3('点坐标的纬度 ' + lat + ' 越界', '纬度必须在 -90–90 之间；若你把 [纬度,经度] 写反了，请交换后重试', '当前输入：' + (s.length > 70 ? s.slice(0, 70) + '…' : s));
    }
    return [lng, lat];
  }

  // ---------- GeoJSON 归一化与校验 ----------
  // 读一个位置：只接受 [lng, lat] 数字，越界直接报错（不做静默夹值）
  function readPosition(pos, label, path, meta) {
    if (!isArr(pos)) {
      throw err3(label + '不是坐标数组', '坐标必须是 [经度, 纬度] 数组（GeoJSON 顺序）', '位置 ' + path + '，实际是 ' + valueDesc(pos));
    }
    if (pos.length < 2) {
      throw err3(label + '只有 ' + pos.length + ' 个分量', '至少要有经度和纬度两个数字，例如 [116.397, 39.909]', '位置 ' + path);
    }
    var lng = pos[0], lat = pos[1];
    if (!isNum(lng)) {
      throw err3(label + '的经度不是数字（当前是 ' + valueDesc(lng) + '）', '经度必须是不带引号的数字；顺序是 [经度, 纬度]', '位置 ' + path + '[0]');
    }
    if (!isNum(lat)) {
      throw err3(label + '的纬度不是数字（当前是 ' + valueDesc(lat) + '）', '纬度必须是不带引号的数字；顺序是 [经度, 纬度]', '位置 ' + path + '[1]');
    }
    if (lng < -180 || lng > 180) {
      throw err3(label + '的经度 ' + lng + ' 越界', '经度必须在 -180–180 之间；若你把 [纬度,经度] 写反了，请交换后重试', '位置 ' + path + '[0]');
    }
    if (lat < -90 || lat > 90) {
      throw err3(label + '的纬度 ' + lat + ' 越界', '纬度必须在 -90–90 之间；若你把 [纬度,经度] 写反了，请交换后重试', '位置 ' + path + '[1]');
    }
    if (pos.length > 2) meta.zCount++;
    meta.positions++;
    if (lng < meta.minLng) meta.minLng = lng;
    if (lng > meta.maxLng) meta.maxLng = lng;
    if (lat < meta.minLat) meta.minLat = lat;
    if (lat > meta.maxLat) meta.maxLat = lat;
    return [lng, lat];
  }

  // 去重口径：去掉相邻重复，再把与首点相同的闭合点去掉；只用于统计，不改原数组
  function distinctCount(pts) {
    var arr = [];
    for (var i = 0; i < pts.length; i++) {
      if (i === 0 || !samePos(pts[i], pts[i - 1])) arr.push(pts[i]);
    }
    if (arr.length > 1 && samePos(arr[0], arr[arr.length - 1])) arr.pop();
    return arr.length;
  }

  function readRing(ring, faceLabel, ringIndex, path, meta) {
    var ringLabel = faceLabel + ' 第 ' + (ringIndex + 1) + ' 个环';
    if (!isArr(ring)) {
      throw err3(ringLabel + '不是数组', '一个环是 [经度,纬度] 位置点的数组', '位置 ' + path + '，实际是 ' + valueDesc(ring));
    }
    if (ring.length === 0) {
      throw err3(ringLabel + '是空的', '每个环至少要有 3 个不重复顶点（含闭合点共 4 个位置）', '位置 ' + path);
    }
    var pts = [];
    for (var i = 0; i < ring.length; i++) {
      pts.push(readPosition(ring[i], ringLabel + ' 第 ' + (i + 1) + ' 个点', path + '[' + i + ']', meta));
    }
    var closed = pts.length > 1 && samePos(pts[0], pts[pts.length - 1]);
    var distinct = distinctCount(pts);
    if (distinct < 3) {
      throw err3(
        ringLabel + '只有 ' + distinct + ' 个不重复顶点，围不出面积',
        '一个环至少需要 3 个不重复顶点（外加首尾闭合点共 4 个位置），请补全或检查是否只贴了两个角',
        '位置 ' + path + '，原始点数 ' + pts.length
      );
    }
    var dupAdj = 0;
    for (var j = 1; j < pts.length; j++) if (samePos(pts[j - 1], pts[j])) dupAdj++;
    if (!closed) meta.unclosed++;
    meta.rings++;
    meta.distinct += distinct;
    meta.dupAdj += dupAdj;
    var calc = pts;
    // 未闭合的环：计算时临时补首点；报告里保留 fixed 提示，不悄悄修改用户的原文
    if (!closed) calc = pts.concat([[pts[0][0], pts[0][1]]]);
    return {
      index: ringIndex,
      role: ringIndex === 0 ? '外环' : '内环/洞',
      rawCount: pts.length,
      distinct: distinct,
      closed: closed,
      dupAdj: dupAdj,
      calc: calc,
      firstPoint: [pts[0][0], pts[0][1]],
      lastPoint: [pts[pts.length - 1][0], pts[pts.length - 1][1]],
      fixPoint: closed ? null : [pts[0][0], pts[0][1]]
    };
  }

  function readPolygon(coords, label, path, meta) {
    if (!isArr(coords)) {
      throw err3(label + '的 coordinates 不是数组', 'Polygon 应为环的数组：[[[lng,lat], ...]]', '位置 ' + path + '，实际是 ' + valueDesc(coords));
    }
    if (coords.length === 0) {
      throw err3(label + '是空面：coordinates 里没有环', '至少给一个外环；环是 [lng,lat] 位置点的数组', '位置 ' + path);
    }
    var rings = [], infos = [];
    for (var r = 0; r < coords.length; r++) {
      var info = readRing(coords[r], label, r, path + '[' + r + ']', meta);
      rings.push(info.calc);
      infos.push(info);
    }
    return { rings: rings, infos: infos };
  }

  function collectGeometry(geom, label, path, out, meta) {
    if (!geom || typeof geom !== 'object' || isArr(geom)) {
      throw err3(label + '的 geometry 不是对象', 'Feature 的 geometry 必须是 Polygon / MultiPolygon（或含它们的 GeometryCollection）', '位置 ' + path + '，实际是 ' + valueDesc(geom));
    }
    var t = geom.type;
    if (!t || typeof t !== 'string') {
      throw err3(label + '缺少几何 type 字段', 'Polygon / MultiPolygon 必须有 type 字段，例如 "type":"Polygon"', '位置 ' + path);
    }
    if (t === 'Polygon') {
      var p = readPolygon(geom.coordinates, label, path + '.coordinates', meta);
      out.faces.push({ label: label, rings: p.rings, ringInfos: p.infos, sourceType: t });
      return;
    }
    if (t === 'MultiPolygon') {
      if (!isArr(geom.coordinates)) {
        throw err3(label + '的 MultiPolygon.coordinates 不是数组', 'MultiPolygon 应为「多边形数组」：[[[[lng,lat], ...]], ...]', '位置 ' + path + '.coordinates，实际是 ' + valueDesc(geom.coordinates));
      }
      if (geom.coordinates.length === 0) {
        throw err3(label + '是空 MultiPolygon：coordinates 里没有多边形', '至少给一个多边形；每个多边形由一个或多个环组成', '位置 ' + path + '.coordinates');
      }
      for (var i = 0; i < geom.coordinates.length; i++) {
        var subLabel = label + ' · 面 ' + (i + 1);
        var p2 = readPolygon(geom.coordinates[i], subLabel, path + '.coordinates[' + i + ']', meta);
        out.faces.push({ label: subLabel, rings: p2.rings, ringInfos: p2.infos, sourceType: t });
      }
      return;
    }
    if (t === 'GeometryCollection') {
      if (!isArr(geom.geometries)) {
        throw err3(label + '的 GeometryCollection.geometries 不是数组', 'GeometryCollection 应有 geometries 数组', '位置 ' + path + '.geometries，实际是 ' + valueDesc(geom.geometries));
      }
      if (geom.geometries.length === 0) {
        throw err3(label + '是空 GeometryCollection', 'geometries 里至少放一个 Polygon / MultiPolygon', '位置 ' + path + '.geometries');
      }
      for (var g = 0; g < geom.geometries.length; g++) {
        collectGeometry(geom.geometries[g], label + ' · 几何 ' + (g + 1), path + '.geometries[' + g + ']', out, meta);
      }
      return;
    }
    // 点/线等不参与计算，但记住类型，最后如果全是非面就报错
    out.skipped.push({ type: t, where: path });
  }

  function crsText(crs) {
    if (!crs) return null;
    var s;
    try { s = JSON.stringify(crs); } catch (e) { s = String(crs); }
    if (!s) return String(crs);
    return s.length > 120 ? s.slice(0, 120) + '…' : s;
  }

  function normalizeInput(obj) {
    if (obj === null || obj === undefined) {
      throw err3('顶层是 null / undefined，不是 GeoJSON 对象', '粘贴一个以 { 开头的 GeoJSON 对象（Feature / FeatureCollection / Polygon / MultiPolygon）', '实际值：' + valueDesc(obj));
    }
    if (isArr(obj)) {
      throw err3('顶层是数组，不是 GeoJSON 对象', '如果这是 coordinates 数组，请套上 {"type":"Polygon","coordinates":...}', '数组长度 ' + obj.length);
    }
    if (typeof obj !== 'object') {
      throw err3('顶层是 ' + valueDesc(obj) + '，不是 GeoJSON 对象', '粘贴一个以 { 开头的 GeoJSON 对象（Feature / FeatureCollection / Polygon / MultiPolygon）', '实际类型：' + typeof obj);
    }
    var topType = obj.type;
    if (!topType || typeof topType !== 'string') {
      throw err3('缺少 type 字段', 'GeoJSON 对象必须有 type；例如 {"type":"Feature","geometry":{...},"properties":{}}', '顶层键：' + (Object.keys(obj).slice(0, 8).join(', ') || '（无）'));
    }

    var out = { faces: [], skipped: [], topType: topType, crs: crsText(obj.crs) };
    var meta = {
      faces: 0, rings: 0, positions: 0, distinct: 0, unclosed: 0, dupAdj: 0, zCount: 0,
      minLng: Infinity, minLat: Infinity, maxLng: -Infinity, maxLat: -Infinity
    };

    if (topType === 'Feature') {
      if (!obj.geometry) {
        throw err3('Feature 的 geometry 是空的', '本工具需要 Polygon / MultiPolygon；空几何没有面积可算', 'geometry=' + valueDesc(obj.geometry));
      }
      collectGeometry(obj.geometry, '输入面', 'geometry', out, meta);
    } else if (topType === 'FeatureCollection') {
      if (!isArr(obj.features)) {
        throw err3('FeatureCollection.features 不是数组', 'features 应是 Feature 数组；至少放一个含 Polygon / MultiPolygon 的 Feature', 'features=' + valueDesc(obj.features));
      }
      if (obj.features.length === 0) {
        throw err3('FeatureCollection 是空的：features 里没有要素', '至少放一个含 Polygon / MultiPolygon 的 Feature', 'features 长度 0');
      }
      for (var i = 0; i < obj.features.length; i++) {
        var f = obj.features[i];
        if (!f || typeof f !== 'object' || isArr(f)) {
          throw err3('第 ' + (i + 1) + ' 个要素不是对象', 'FeatureCollection.features 里每个元素都应是 Feature', '位置 features[' + i + ']，实际是 ' + valueDesc(f));
        }
        if (!f.type || typeof f.type !== 'string') {
          throw err3('第 ' + (i + 1) + ' 个要素缺少 type 字段', 'features 里每个元素都应是 Feature（至少带 type / geometry / properties）', '位置 features[' + i + ']');
        }
        if (f.type === 'Feature') {
          if (!f.geometry) {
            out.skipped.push({ type: 'null', where: 'features[' + i + '].geometry' });
            continue;
          }
          collectGeometry(f.geometry, '要素 ' + (i + 1), 'features[' + i + '].geometry', out, meta);
        } else if (f.type === 'Polygon' || f.type === 'MultiPolygon' || f.type === 'GeometryCollection') {
          collectGeometry(f, '要素 ' + (i + 1), 'features[' + i + ']', out, meta);
        } else {
          out.skipped.push({ type: f.type || '未知', where: 'features[' + i + ']' });
        }
      }
    } else if (topType === 'Polygon' || topType === 'MultiPolygon' || topType === 'GeometryCollection') {
      collectGeometry(obj, '输入面', '$', out, meta);
    } else {
      throw err3(
        '输入类型是 ' + topType + '，不是面几何',
        '本工具只接受 Polygon / MultiPolygon（或包含它们的 Feature / FeatureCollection / GeometryCollection）；点、线数据算不了面积',
        '顶层 type=' + topType
      );
    }

    if (out.faces.length === 0) {
      var types = [], seen = {};
      for (var k = 0; k < out.skipped.length; k++) {
        var st = out.skipped[k].type || '未知';
        if (!seen[st]) { seen[st] = 1; types.push(st); }
      }
      throw err3(
        '输入里没有可计算的面' + (types.length ? '（只有 ' + types.join('、') + '）' : ''),
        '请换一份包含 Polygon / MultiPolygon 的 GeoJSON；点、线、纯 GeometryCollection 都算不了面积',
        '跳过 ' + out.skipped.length + ' 个非面几何'
      );
    }

    meta.faces = out.faces.length;
    out.meta = meta;
    return out;
  }

  // ---------- 点是否在多边形内（自实现射线法 + 奇偶规则） ----------
  // 不处理洞的语义：所有环一视同仁做奇偶；边界单独识别。
  function onSegment(px, py, ax, ay, bx, by) {
    var dx = bx - ax, dy = by - ay;
    var len2 = dx * dx + dy * dy;
    if (len2 === 0) return Math.abs(px - ax) < 1e-9 && Math.abs(py - ay) < 1e-9;
    var t = ((px - ax) * dx + (py - ay) * dy) / len2;
    if (t < 0 || t > 1) return false;
    var qx = ax + t * dx, qy = ay + t * dy;
    return Math.abs(px - qx) < 1e-9 && Math.abs(py - qy) < 1e-9;
  }

  function ringHit(lng, lat, ring) {
    var inside = false, boundary = false;
    var n = ring.length;
    for (var i = 0, j = n - 1; i < n; j = i++) {
      var xi = ring[i][0], yi = ring[i][1];
      var xj = ring[j][0], yj = ring[j][1];
      if (onSegment(lng, lat, xi, yi, xj, yj)) boundary = true;
      if ((yi > lat) !== (yj > lat)) {
        var xInt = xi + (lat - yi) * (xj - xi) / (yj - yi);
        if (lng < xInt) inside = !inside;
      }
    }
    return { inside: inside, boundary: boundary };
  }

  function pointInAll(lng, lat, faces) {
    var inside = false, boundary = false, rings = 0;
    for (var f = 0; f < faces.length; f++) {
      for (var r = 0; r < faces[f].rings.length; r++) {
        var hit = ringHit(lng, lat, faces[f].rings[r]);
        rings++;
        if (hit.boundary) boundary = true;
        if (hit.inside) inside = !inside;
      }
    }
    return { inside: inside, boundary: boundary, rings: rings };
  }

  // ---------- 包围盒 ----------
  function bboxOfRings(rings) {
    var b = { minLng: Infinity, minLat: Infinity, maxLng: -Infinity, maxLat: -Infinity };
    for (var r = 0; r < rings.length; r++) {
      for (var i = 0; i < rings[r].length; i++) {
        var p = rings[r][i];
        if (p[0] < b.minLng) b.minLng = p[0];
        if (p[0] > b.maxLng) b.maxLng = p[0];
        if (p[1] < b.minLat) b.minLat = p[1];
        if (p[1] > b.maxLat) b.maxLat = p[1];
      }
    }
    b.spanLng = b.maxLng - b.minLng;
    b.spanLat = b.maxLat - b.minLat;
    return b;
  }

  function scaleBbox(b) {
    var midLat = (b.minLat + b.maxLat) / 2;
    var widthKm = b.spanLng * KM_PER_DEG * Math.cos(midLat * Math.PI / 180);
    var heightKm = b.spanLat * KM_PER_DEG;
    var diagKm = Math.sqrt(widthKm * widthKm + heightKm * heightKm);
    return { midLat: midLat, widthKm: widthKm, heightKm: heightKm, diagKm: diagKm };
  }

  // ---------- 自检：内置 1°×1° 方框 ----------
  function selfCheck(NG) {
    var sq = NG.helpers.polygon([[[0, 0], [0, 1], [1, 1], [1, 0], [0, 0]]]);
    var km2 = NG.area(sq) / 1e6;
    var c = NG.centroid(sq).geometry.coordinates;
    var pass = isNum(km2) && Math.abs(km2 - SELF_AREA_KM2) < 0.5 &&
      isNum(c[0]) && isNum(c[1]) && Math.abs(c[0] - 0.5) < 1e-9 && Math.abs(c[1] - 0.5) < 1e-9;
    return { areaKm2: km2, centroid: [c[0], c[1]], pass: pass };
  }

  // ---------- 计算报告 ----------
  function computeReport(NG, model, probe) {
    if (!NG || !NG.helpers || typeof NG.area !== 'function' || typeof NG.centroid !== 'function') {
      throw err3(
        '几何库加载了，但缺少 area / centroid / helpers',
        '刷新页面重试；若仍失败，检查 vendor/nex-geo.js 是否完整（应为 turf 7.4.0 子集）',
        'NexGeo 的键：' + (NG ? Object.keys(NG).join(', ') : 'null')
      );
    }

    var meta = model.meta;
    var warnings = [];
    var feats = [];
    var totalSum = 0;
    var ringDetail = [];

    for (var i = 0; i < model.faces.length; i++) {
      var face = model.faces[i];
      var feature = NG.helpers.polygon(face.rings, { label: face.label, index: i + 1, source_type: face.sourceType });
      var m2 = NG.area(feature);
      var cFeat = NG.centroid(feature);
      var c = cFeat && cFeat.geometry && cFeat.geometry.coordinates ? cFeat.geometry.coordinates : null;
      if (!isNum(m2) || m2 < 0) {
        throw err3('第 ' + (i + 1) + ' 个面算不出有效面积', '检查环是否退化、点是否共线或自交；可把输入缩到这个面定位', 'turf area 返回 ' + m2);
      }
      if (!c || !isNum(c[0]) || !isNum(c[1])) {
        throw err3('第 ' + (i + 1) + ' 个面算不出质心', '检查环是否退化；可把输入缩到这个面定位', 'turf centroid 返回 ' + valueDesc(c));
      }

      var allClosed = true, closureFixes = [], positionCount = 0, distinctCountSum = 0, adj = 0;
      for (var r = 0; r < face.ringInfos.length; r++) {
        var ri = face.ringInfos[r];
        positionCount += ri.rawCount;
        distinctCountSum += ri.distinct;
        adj += ri.dupAdj;
        if (!ri.closed) {
          allClosed = false;
          closureFixes.push({
            ring: r + 1,
            role: ri.role,
            first_point: ri.firstPoint,
            last_point: ri.lastPoint,
            append_point: ri.fixPoint
          });
        }
        ringDetail.push({
          face: i + 1,
          face_label: face.label,
          ring: r + 1,
          role: ri.role,
          positions: ri.rawCount,
          distinct: ri.distinct,
          closed: ri.closed,
          adjacent_duplicates: ri.dupAdj,
          first_point: ri.firstPoint,
          last_point: ri.lastPoint,
          append_point: ri.fixPoint
        });
      }

      var fb = bboxOfRings(face.rings);
      var fs = scaleBbox(fb);
      var props = {
        index: i + 1,
        label: face.label,
        source_type: face.sourceType,
        area_m2: m2,
        area_km2: m2 / 1e6,
        area_ha: m2 / 1e4,
        area_mu: m2 / MU_M2,
        centroid_lng: c[0],
        centroid_lat: c[1],
        centroid_lng6: coord6(c[0]),
        centroid_lat6: coord6(c[1]),
        ring_count: face.rings.length,
        hole_count: face.rings.length - 1,
        position_count: positionCount,
        distinct_count: distinctCountSum,
        adjacent_duplicates: adj,
        all_rings_closed: allClosed,
        closure_fixes: closureFixes,
        bbox: {
          min_lng: fb.minLng,
          min_lat: fb.minLat,
          max_lng: fb.maxLng,
          max_lat: fb.maxLat,
          span_lng_deg: fb.spanLng,
          span_lat_deg: fb.spanLat,
          mid_lat: fs.midLat,
          approx_width_km: fs.widthKm,
          approx_height_km: fs.heightKm,
          approx_diagonal_km: fs.diagKm
        }
      };
      feature.properties = props;
      feats.push(feature);
      totalSum += m2;
      if (m2 === 0) warnings.push('第 ' + (i + 1) + ' 个面面积为 0：环退化、点共线或自交，面积无意义。');
    }

    var fc = NG.helpers.featureCollection(feats);
    var totalM2 = NG.area(fc);
    if (!isNum(totalM2)) {
      throw err3('合计面积算不出来', '检查几何是否有效；可把输入缩到一个面定位', 'turf area(FeatureCollection) 返回 ' + totalM2);
    }
    if (Math.abs(totalM2 - totalSum) > Math.max(1e-6, Math.abs(totalSum) * 1e-9)) {
      warnings.push('库汇总与逐面相加差 ' + grouped(Math.abs(totalM2 - totalSum), 6) + ' m²（浮点误差量级；以合计为准）。');
    }

    var tcFeat = NG.centroid(fc);
    var tc = tcFeat && tcFeat.geometry && tcFeat.geometry.coordinates ? tcFeat.geometry.coordinates : null;
    var tcOk = tc && isNum(tc[0]) && isNum(tc[1]);
    if (!tcOk) warnings.push('合计质心无法确定（一阶矩为 0 或几何退化）；逐面质心仍见明细。');

    var tb = {
      minLng: meta.minLng,
      minLat: meta.minLat,
      maxLng: meta.maxLng,
      maxLat: meta.maxLat,
      spanLng: meta.maxLng - meta.minLng,
      spanLat: meta.maxLat - meta.minLat
    };
    var bs = scaleBbox(tb);

    if (meta.unclosed) warnings.push('有 ' + meta.unclosed + ' 个环首尾不相同（未闭合）：GeoJSON 规范要求闭合，计算时已临时补上首点；请按「顶点与闭合」里的提示修正。');
    if (meta.dupAdj) warnings.push('有 ' + meta.dupAdj + ' 处相邻重复点（0 长度边），建议清理；本工具照常计算。');
    if (meta.zCount) warnings.push('有 ' + meta.zCount + ' 个位置带第三维（高程等），面积/质心/点在内只用前两位。');
    if (tb.spanLng > 180) warnings.push('包围盒经度跨度 ' + coord6(tb.spanLng) + '° > 180°，可能跨 180° 经线；min/max、km 近似与点在内判定按原始经度平面处理，结果可能不符合地理直觉。');
    if (model.crs) warnings.push('输入含 crs 成员：' + model.crs + '；RFC 7946 已废弃 crs，本工具一律按 WGS84 经纬度解释。');
    if (model.faces.length > 1) warnings.push('检测到多个面：若它们重叠，面积会重复计；本工具不做并集/差集。');

    var sc;
    try {
      sc = selfCheck(NG);
    } catch (e) {
      sc = { areaKm2: NaN, centroid: [NaN, NaN], pass: false };
      warnings.push('自检执行失败：' + detailOf(e));
    }
    if (!sc.pass) warnings.push('自检未通过（内置 1°×1° 方框的面积/质心不符）：几何库版本或加载可能有问题，上面的结果不要直接使用。');

    var pip = null;
    if (probe) {
      var probePt = NG.helpers.point([probe[0], probe[1]]);
      var pc = probePt.geometry.coordinates;
      var hit = pointInAll(pc[0], pc[1], model.faces);
      pip = {
        query: [probe[0], probe[1]],
        inside: hit.inside,
        boundary: hit.boundary,
        rings: hit.rings,
        method: '自实现射线法 + 奇偶规则（遍历全部环）',
        holes: '不区分外环/内环；洞不特殊处理',
        overlap: '多面重叠按奇偶（重叠两次判外）'
      };
      if (hit.boundary) warnings.push('查询点落在多边形边界上：射线法的内/外结果不稳定，本工具单独标出边界；请按业务决定。');
    }

    return {
      tool: '地理面积与质心',
      generated_at: new Date().toISOString(),
      library: 'vendor/nex-geo.js（turf 7.4.0 子集：area + centroid + helpers）',
      axis: 'GeoJSON [longitude, latitude] / WGS84',
      input: {
        top_type: model.topType,
        face_count: model.faces.length,
        skipped_count: model.skipped.length,
        skipped_types: (function () {
          var a = [], seen = {};
          for (var q = 0; q < model.skipped.length; q++) {
            var t = model.skipped[q].type || '未知';
            if (!seen[t]) { seen[t] = 1; a.push(t); }
          }
          return a;
        })(),
        skipped: model.skipped,
        crs: model.crs,
        positions: meta.positions,
        distinct: meta.distinct
      },
      area: {
        m2: totalM2,
        km2: totalM2 / 1e6,
        ha: totalM2 / 1e4,
        mu: totalM2 / MU_M2,
        method: 'turf area：球面多边形面积，平均地球半径 6371008.8 m（不是椭球）'
      },
      centroid: {
        lng: tcOk ? tc[0] : null,
        lat: tcOk ? tc[1] : null,
        coordinates: tcOk ? [tc[0], tc[1]] : null,
        lng6: tcOk ? coord6(tc[0]) : null,
        lat6: tcOk ? coord6(tc[1]) : null,
        method: 'turf centroid：经纬度顶点等权平均（多面按顶点数加权）',
        note: '球面质心口径的 turf centroid（顶点等权平均），不是面积中心，也不保证落在面内；不是标注点'
      },
      bbox: {
        min_lng: tb.minLng,
        min_lat: tb.minLat,
        max_lng: tb.maxLng,
        max_lat: tb.maxLat,
        span_lng_deg: tb.spanLng,
        span_lat_deg: tb.spanLat,
        mid_lat: bs.midLat,
        approx_width_km: bs.widthKm,
        approx_height_km: bs.heightKm,
        approx_diagonal_km: bs.diagKm,
        method: '111.32 km/°；经度按中纬度 cos 收缩；包围盒按顶点计算'
      },
      vertices: {
        faces: meta.faces,
        rings: meta.rings,
        positions: meta.positions,
        distinct: meta.distinct,
        unclosed_rings: meta.unclosed,
        adjacent_duplicates: meta.dupAdj,
        z_positions: meta.zCount,
        rings_detail: ringDetail
      },
      self_intersection: '未检测（本工具不扫描边相交；自交面的面积与点在内语义都不可靠）',
      point_in_polygon: pip,
      faces: fc,
      self_check: sc,
      warnings: warnings,
      notes: NOTES
    };
  }

  // ---------- 文本报告 ----------
  function buildText(rep) {
    var L = [];
    var meta = rep.vertices;
    var feats = rep.faces.features;
    var clng = rep.centroid.lng6 || '—';
    var clat = rep.centroid.lat6 || '—';

    L.push('地理面积与质心 · GeoJSON 球面面积 / 质心 / 包围盒 / 点在内');
    L.push('库：vendor/nex-geo.js（turf 7.4.0 子集，本地计算，不上传）');
    L.push('');
    L.push('【输入】');
    L.push('顶层类型：' + rep.input.top_type + '；识别到面 ' + rep.input.face_count + ' 个');
    if (rep.input.skipped_count) L.push('已跳过 ' + rep.input.skipped_count + ' 个非面几何：' + rep.input.skipped_types.join('、') + '（不参与计算）');
    L.push('坐标轴序：GeoJSON / WGS84 的 [经度, 纬度]；位置点 ' + meta.positions + ' 个，去重后 ' + meta.distinct + ' 个');
    L.push('面/环：' + meta.faces + ' 面 / ' + meta.rings + ' 环' + (meta.unclosed_rings ? '；其中 ' + meta.unclosed_rings + ' 个环未闭合' : '；环都已闭合'));
    L.push('');
    if (rep.warnings.length) {
      L.push('【提醒】');
      for (var w = 0; w < rep.warnings.length; w++) L.push('△ ' + rep.warnings[w]);
      L.push('');
    }

    L.push('【面积】球面口径（turf area，平均地球半径 6,371,008.8 m；不是 WGS84 椭球）');
    L.push('合计：' + grouped(rep.area.km2, 6) + ' km²');
    L.push('      ' + grouped(rep.area.ha, 4) + ' 公顷（ha） = ' + grouped(rep.area.mu, 4) + ' 亩 = ' + grouped(rep.area.m2, 3) + ' m²');
    L.push('口径：多面逐面相加，重叠部分重复计；不做并集。');
    L.push('显示值按固定小数四舍五入；精确 m² 原始值见下载 JSON。');
    if (feats.length > 1) {
      L.push('逐面明细（下载报告的 faces 字段是 FeatureCollection）：');
      var lim = Math.min(feats.length, 12);
      for (var i = 0; i < lim; i++) {
        var p = feats[i].properties;
        L.push('  面 ' + p.index + '：' + p.label);
        L.push('    面积：' + grouped(p.area_km2, 6) + ' km² = ' + grouped(p.area_ha, 4) + ' ha = ' + grouped(p.area_mu, 4) + ' 亩 = ' + grouped(p.area_m2, 3) + ' m²');
        L.push('    质心：' + p.centroid_lng6 + ', ' + p.centroid_lat6 + '　[lng, lat] = [' + p.centroid_lng6 + ', ' + p.centroid_lat6 + ']');
        L.push('    环：' + p.ring_count + ' 个（外环 1、内环 ' + (p.ring_count - 1) + '），位置 ' + p.position_count + ' 个，去重 ' + p.distinct_count + ' 个，' + (p.all_rings_closed ? '闭合 ✓' : '有环未闭合（计算已临时闭合）'));
      }
      if (feats.length > lim) L.push('  …其余 ' + (feats.length - lim) + ' 个面见下载 JSON');
    } else if (feats.length === 1) {
      var p0 = feats[0].properties;
      L.push('单面：' + p0.label + '；环 ' + p0.ring_count + ' 个（内环 ' + p0.hole_count + '），位置 ' + p0.position_count + ' 个，去重 ' + p0.distinct_count + ' 个，' + (p0.all_rings_closed ? '闭合 ✓' : '有环未闭合（计算已临时闭合）'));
    }
    L.push('');

    L.push('【质心】turf centroid（顶点等权平均；多面按顶点数加权）');
    L.push('合计：经度 ' + clng + '，纬度 ' + clat);
    L.push('      [lng, lat] = [' + clng + ', ' + clat + ']');
    L.push('说明：这是球面质心口径的 turf centroid（顶点等权平均），不是面积中心，也不保证落在面内；不是标注点，给地图打标签请另找内部点。');
    if (feats.length > 1) L.push('注意：顶点等权意味着小面/密点会把它拉偏；面积差很大的多面不要拿它当整体中心。');
    L.push('');

    L.push('【包围盒】（按所有顶点）');
    L.push('min [lng, lat] = [' + coord6(rep.bbox.min_lng) + ', ' + coord6(rep.bbox.min_lat) + ']');
    L.push('max [lng, lat] = [' + coord6(rep.bbox.max_lng) + ', ' + coord6(rep.bbox.max_lat) + ']');
    L.push('跨度：经度 ' + coord6(rep.bbox.span_lng_deg) + '°（约 ' + grouped(rep.bbox.approx_width_km, 3) + ' km，按中纬度 ' + coord6(rep.bbox.mid_lat) + '° 的 cos 收缩）');
    L.push('      纬度 ' + coord6(rep.bbox.span_lat_deg) + '°（约 ' + grouped(rep.bbox.approx_height_km, 3) + ' km）');
    L.push('      近似对角线 ' + grouped(rep.bbox.approx_diagonal_km, 3) + ' km');
    L.push('说明：km 为按 111.32 km/° 的近似，不是测地线长度；包围盒按顶点计算，不含大圆边外鼓；跨 180° 经线时 min/max 跨度不具地理意义。');
    L.push('');

    L.push('【顶点与闭合】');
    L.push('合计：' + meta.faces + ' 面 / ' + meta.rings + ' 环 / ' + meta.positions + ' 个位置点 / 去重 ' + meta.distinct + ' 个；未闭合 ' + meta.unclosed_rings + ' 环；相邻重复点 ' + meta.adjacent_duplicates + ' 处。');
    var rd = meta.rings_detail;
    var rlim = Math.min(rd.length, 12);
    for (var r = 0; r < rlim; r++) {
      var d = rd[r];
      var line = '  面 ' + d.face + ' 环 ' + d.ring + '（' + d.role + '）：' + d.positions + ' 个位置点，去重 ' + d.distinct + '，' + (d.closed ? '闭合 ✓' : '未闭合 ✗');
      if (!d.closed) {
        line += '；首点 [' + coord6(d.first_point[0]) + ', ' + coord6(d.first_point[1]) + '] ≠ 末点 [' + coord6(d.last_point[0]) + ', ' + coord6(d.last_point[1]) + ']';
        line += '。修正：在末尾追加首点 [' + coord6(d.append_point[0]) + ', ' + coord6(d.append_point[1]) + ']（首尾相同即闭合，或在 GIS 里 close ring）；计算时已临时补上首点';
      }
      if (d.adjacent_duplicates) line += '；相邻重复 ' + d.adjacent_duplicates + ' 处';
      L.push(line);
    }
    if (rd.length > rlim) L.push('  …其余 ' + (rd.length - rlim) + ' 个环见下载 JSON');
    L.push('自相交：未检测（本工具不扫描边相交；自交面的面积与点在内语义都不可靠）。');
    L.push('');

    L.push('【点是否在多边形内】');
    if (!rep.point_in_polygon) {
      L.push('未填点坐标，跳过（第二输入框格式 lng,lat，例如 116.397,39.909）。');
    } else {
      var q = rep.point_in_polygon;
      L.push('查询点：[lng, lat] = [' + coord6(q.query[0]) + ', ' + coord6(q.query[1]) + ']（NexGeo.helpers.point 构造）');
      if (q.boundary) L.push('结果：落在边界上（射线法对内/外不稳定，本工具单独标出；请按业务决定算内还是外）。');
      else L.push('结果：' + (q.inside ? 'true（在内）' : 'false（在外）'));
      L.push('方法：自实现射线法 + 奇偶规则，遍历 ' + q.rings + ' 个环；不区分外环/内环（洞不特殊处理），多面重叠按奇偶（重叠两次判外）。');
      L.push('边界判定：' + (q.boundary ? '命中边界（精度 1e-9°）' : '未命中边界（精度 1e-9°）'));
    }
    L.push('');

    L.push('【自检】');
    L.push('内置 1°×1° 方框：面积 ' + grouped(rep.self_check.areaKm2, 6) + ' km²（≈12,364）' + (rep.self_check.pass ? ' ✓' : ' ✗') +
      '；质心 (' + coordText(rep.self_check.centroid[0]) + ', ' + coordText(rep.self_check.centroid[1]) + ')' + (rep.self_check.pass ? ' ✓' : ' ✗'));
    if (!rep.self_check.pass) L.push('△ 自检未通过：几何库版本/加载可能有问题，上面的结果不要直接使用。');
    L.push('');

    L.push('【能力边界】');
    for (var n = 0; n < rep.notes.length; n++) L.push('· ' + rep.notes[n]);
    return L.join('\n');
  }

  // ---------- 注册 ----------
  H.def('地理面积与质心', '计算转换', '粘贴 GeoJSON 算球面面积（km²/公顷/亩/m²）、turf 质心、包围盒、顶点闭合与点在内；与「GeoJSON 多边形面积与质心」分工：它做多口径体检', '⌖', {
    title: '地理面积与质心（GeoJSON · 球面面积 · 点在内）',
    sample: SAMPLE,
    samples: [SAMPLE, '0.5,0.5'],
    mount: function (el) {
      el.innerHTML = '<div class="tool-bar"><span class="tool-lbl">GeoJSON（Feature / FeatureCollection / Polygon / MultiPolygon 均可）</span></div>'
        + '<textarea class="tool-in geo-in" rows="10" spellcheck="false" placeholder="粘贴 GeoJSON，例如 {&quot;type&quot;:&quot;Polygon&quot;,&quot;coordinates&quot;:[[[0,0],[0,1],[1,1],[1,0],[0,0]]]}" aria-label="GeoJSON 输入"></textarea>'
        + '<div class="tool-bar">'
        + '<label class="tool-lbl">点坐标 lng,lat（可空） <input class="tool-in geo-pt" type="text" placeholder="例如 116.397,39.909" aria-label="点坐标"></label>'
        + '<button class="primary tool-run">计算</button>'
        + '<button class="tool-copy">复制报告</button>'
        + '<button class="tool-dl">下载 .json</button>'
        + '</div>'
        + '<pre class="tool-out"></pre>';

      var lastReport = null;
      var lastText = '';
      var seq = 0;

      H.bind(el, function () {
        var my = ++seq;
        lastReport = null;
        lastText = '';
        // 先做同步的 JSON 解析与坐标校验：坏输入不必等库加载
        var obj = parseJsonText(el.querySelector('.geo-in').value);
        var model = normalizeInput(obj);
        var probe = parsePointText(el.querySelector('.geo-pt').value);

        H.set(el, '正在加载 vendor/nex-geo.js（turf 7.4.0 子集）…');
        return H.need('vendor/nex-geo.js', 'NexGeo').then(function (NG) {
          if (my !== seq) return;
          try {
            if (!NG || !NG.helpers || typeof NG.area !== 'function' || typeof NG.centroid !== 'function') {
              throw err3(
                '几何库加载了，但缺少 area / centroid / helpers',
                '刷新页面重试；若仍失败，检查 vendor/nex-geo.js 是否完整（应为 turf 7.4.0 子集）',
                'NexGeo 的键：' + (NG ? Object.keys(NG).join(', ') : 'null')
              );
            }
            var rep = computeReport(NG, model, probe);
            var text = buildText(rep);
            lastReport = rep;
            lastText = text;
            H.set(el, text);
          } catch (e) {
            if (e && e.__nexGeoUser) throw e;
            throw err3(
              '计算失败：处理这份几何时出错',
              '先检查坐标轴序、环闭合与类型，再重试；仍失败可把输入缩到一个面定位',
              '原始信息：' + detailOf(e)
            );
          }
        }, function (e) {
          if (my !== seq) return;
          throw err3(
            '几何库加载失败',
            '刷新页面重试；若仍失败，检查 web/public/vendor/nex-geo.js 是否存在且完整',
            '原始信息：' + detailOf(e)
          );
        });
      });

      H.bindCopy(el, function () { return lastText; });
      H.download(el, 'geo-area-centroid-report.json', function () {
        if (!lastReport) {
          throw err3('还没有可下载的报告', '先点「计算」得到结果，再下载', 'lastReport 为空');
        }
        return JSON.stringify(lastReport, null, 2);
      });
    }
  });
})();
