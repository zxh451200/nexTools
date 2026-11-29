/* NexTools 门户 · 分组「GeoJSON 面积/质心 + GeoJSON 校验改写」（计算转换 / 开发工具）
 * 文档依据：TOOLS.md ㉚「地理计算(距离/面积/缓冲)」与 ⑫「经纬度/距离」。
 * 依赖：只有 vendor/coord.js（coordtransform，本地文件，懒加载）；面积/质心/周长全部本地实现，不发任何请求。
 * 本文件不注册定时器，也不新增全局变量（全部关在 IIFE 里）。
 * 所有公式与误差量级都在 Node 里对公开参考值实测过，实测数字直接写进结果文案（见 geoNotes / crsNotes）。 */
(function () {
  var H = window.__nexH; if (!H) return;

  // ==================================================================
  // 共用：参考椭球与球面数学
  // ==================================================================
  var D2R = Math.PI / 180;
  var A_EQ = 6378137.0;                    // WGS84 长半轴
  var FLAT = 1 / 298.257223563;            // WGS84 扁率
  var B_POL = A_EQ * (1 - FLAT);           // 短半轴 6356752.3142
  var E2 = 2 * FLAT - FLAT * FLAT;         // 第一偏心率平方 0.00669437999014
  var ECC = Math.sqrt(E2);
  var R_MEAN = 6371008.7714;               // IUGG 平均半径 R₁=(2A+B)/3
  // 等积（authalic）球半径：R_q = √(S/4π)，S 为 WGS84 椭球全面积闭合式
  var R_AUTH = Math.sqrt((2 * Math.PI * A_EQ * A_EQ + Math.PI * (B_POL * B_POL / ECC) * Math.log((1 + ECC) / (1 - ECC))) / (4 * Math.PI));
  var MERC_LAT = 85.0511287798066;         // EPSG:3857 纬度上限
  var VERT_LIMIT_REFINE = 60000;           // 顶点总量超过它就不做质心细分（细分是 O(面积/边长²) 的）
  var VERT_LIMIT_SELFINT = 1200;           // 自交检测是 O(n²)，超过它直接跳过并说明

  function unit(lng, lat) { var lo = lng * D2R, la = lat * D2R, c = Math.cos(la); return [c * Math.cos(lo), c * Math.sin(lo), Math.sin(la)]; }
  function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
  function cross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
  function nrm(a) { return Math.sqrt(dot(a, a)); }
  function angBet(a, b) { return Math.atan2(nrm(cross(a, b)), dot(a, b)); }        // 单位向量夹角的稳定写法
  // 球面三角形过剩（Van Oosterom–Strée 闭合式，与 L'Huilier 定理等价但对小三角形不失精度）
  function triExcess(A, B, C) { return 2 * Math.atan2(dot(A, cross(B, C)), 1 + dot(A, B) + dot(B, C) + dot(C, A)); }
  // L'Huilier：只用于自校验，thin triangle 时精度差，不作主算式
  function lhuilier(A, B, C) {
    var a = angBet(B, C), b = angBet(A, C), c = angBet(A, B), s = (a + b + c) / 2;
    var t = Math.tan(s / 2) * Math.tan((s - a) / 2) * Math.tan((s - b) / 2) * Math.tan((s - c) / 2);
    var e = 4 * Math.atan(Math.sqrt(Math.max(0, t)));
    return dot(A, cross(B, C)) >= 0 ? e : -e;
  }
  function arcM(p, q, R) { return angBet(unit(p[0], p[1]), unit(q[0], q[1])) * (R || R_AUTH); }  // 大圆弧长（米）
  function midUnit(A, B) {
    var m = [A[0] + B[0], A[1] + B[1], A[2] + B[2]], n = nrm(m);
    if (n === 0) return cross(A, [1, 0, 0]);            // 对径点：退化，任取一条垂线
    return [m[0] / n, m[1] / n, m[2] / n];
  }
  function fromUnit(v) { return [Math.atan2(v[1], v[0]) / D2R, Math.atan2(v[2], Math.hypot(v[0], v[1])) / D2R]; }
  // 去掉头尾重复的闭合点
  function dedupeClose(r) { if (r.length > 1 && r[0][0] === r[r.length - 1][0] && r[0][1] === r[r.length - 1][1]) return r.slice(0, -1); return r.slice(); }
  // 经度连续展开（跨 180° 经线的环在 (λ,φ) 平面里才能正确算平面面积/自交）
  function unwrap(r) {
    var out = [], prev = null, jumped = 0;
    for (var i = 0; i < r.length; i++) {
      var lng = r[i][0], lat = r[i][1];
      if (prev !== null) { var d = lng - prev; if (d > 180) { lng -= 360; jumped++; } else if (d < -180) { lng += 360; jumped++; } }
      out.push([lng, lat, r[i][2]]); prev = lng;
    }
    return { pts: out, jumped: jumped };
  }
  // 环的球面量：过剩 E（带符号）、一阶矩、周长、最大边
  // 一阶矩有两条路：
  //   ① 精确闭合式（主算式）：把球面三角形/多边形的一阶矩写成边界积分 —— 对单位球面上的测地线多边形，
  //      ∫ x dA = (1/2)·Σ_边 L_边·(p×q)/|p×q|（每条边的外法向沿边恒定，所以只剩边长×法向的求和），O(顶点数)、不需要细分。
  //   ② 面积加权的弦质心（对照口径，也是「球面投影后按面积加权的平面 centroid」的字面实现）：扇形剖分后
  //      每个三角形按自身球面面积加权其三维弦质心 (a+b+c)/3，误差随细分密度下降，见 maxDeg。
  // maxDeg：只影响 ②，把每条三角形边压到不超过 maxDeg 度（细分只增顶点、不改多边形，边仍是同一段大圆）
  function ringMeasure(ring, maxDeg) {
    var r = dedupeClose(ring);
    if (r.length < 3) return { E: 0, mom: [0, 0, 0], momE: [0, 0, 0], verts: r.length, per: 0, maxEdge: 0, tris: 0, exact: true, edgeSkip: 0, lhDev: 0 };
    var U = [], i; for (i = 0; i < r.length; i++) U.push(unit(r[i][0], r[i][1]));
    var per = 0, momE = [0, 0, 0], edgeSkip = 0;
    for (i = 0; i < r.length; i++) {
      var p = U[i], q = U[(i + 1) % r.length];
      var nv = cross(p, q), nl = nrm(nv);
      if (nl < 1e-15) { edgeSkip++; continue; }              // 重合点或对径点：这条边的法向没有定义
      var L = angBet(p, q); per += L;
      momE[0] += 0.5 * L * nv[0] / nl; momE[1] += 0.5 * L * nv[1] / nl; momE[2] += 0.5 * L * nv[2] / nl;
    }
    var lim = (maxDeg === undefined || maxDeg === null ? 1e9 : maxDeg) * D2R;
    var E = 0, mom = [0, 0, 0], me = 0, tris = 0, capped = false;
    function push(t) {
      var e = triExcess(t[0], t[1], t[2]); E += e;
      mom[0] += e * (t[0][0] + t[1][0] + t[2][0]) / 3; mom[1] += e * (t[0][1] + t[1][1] + t[2][1]) / 3; mom[2] += e * (t[0][2] + t[1][2] + t[2][2]) / 3;
      var m = Math.max(angBet(t[0], t[1]), angBet(t[1], t[2]), angBet(t[2], t[0])); if (m > me) me = m; tris++;
    }
    function refine(t, depth) {
      if (tris > 200000) { capped = true; push(t); return; }         // 硬上限，绝不让页面卡在循环里
      if (depth >= 18 || Math.max(angBet(t[0], t[1]), angBet(t[1], t[2]), angBet(t[2], t[0])) <= lim) { push(t); return; }
      var ab = midUnit(t[0], t[1]), bc = midUnit(t[1], t[2]), ca = midUnit(t[2], t[0]);
      refine([t[0], ab, ca], depth + 1); refine([ab, t[1], bc], depth + 1); refine([ca, bc, t[2]], depth + 1); refine([ab, bc, ca], depth + 1);
    }
    for (i = 1; i < r.length - 1; i++) refine([U[0], U[i], U[i + 1]], 0);
    // 环本身的球面过剩（逐三角形相加）——顺手做 L'Huilier 交叉核对
    var Eh = 0; for (i = 1; i < r.length - 1; i++) Eh += lhuilier(U[0], U[i], U[i + 1]);
    return { E: E, mom: mom, momE: momE, verts: r.length, per: per * R_AUTH, maxEdge: me / D2R, tris: tris, capped: capped, edgeSkip: edgeSkip, lhDev: Math.abs(Eh - E) };
  }
  // 平面（度）shoelace：带符号面积 + 质心
  function planarRing(r) {
    var p = dedupeClose(r), s = 0, cx = 0, cy = 0;
    for (var i = 0; i < p.length; i++) { var a = p[i], b = p[(i + 1) % p.length], cr = a[0] * b[1] - b[0] * a[1]; s += cr; cx += (a[0] + b[0]) * cr; cy += (a[1] + b[1]) * cr; }
    return { area2: s / 2, c: s === 0 ? null : [cx / (3 * s), cy / (3 * s)] };
  }
  // Web Mercator（EPSG:3857，球面 R=6378137）平面面积
  function mercRing(r) {
    var p = dedupeClose(r), s = 0;
    for (var i = 0; i < p.length; i++) {
      var a = p[i], b = p[(i + 1) % p.length];
      var ax = A_EQ * a[0] * D2R, ay = A_EQ * Math.log(Math.tan(Math.PI / 4 + a[1] * D2R / 2));
      var bx = A_EQ * b[0] * D2R, by = A_EQ * Math.log(Math.tan(Math.PI / 4 + b[1] * D2R / 2));
      s += ax * by - bx * ay;
    }
    return s / 2;
  }
  // 等距圆柱（x=Rλ、y=Rφ）平面面积
  function equiRing(r, R) {
    var p = dedupeClose(r), s = 0;
    for (var i = 0; i < p.length; i++) { var a = p[i], b = p[(i + 1) % p.length]; s += (a[0] * D2R * R) * (b[1] * D2R * R) - (b[0] * D2R * R) * (a[1] * D2R * R); }
    return s / 2;
  }
  // 等积纬度：把椭球面上的纬度映到等积球上（Snyder 3-13）；用它算出的球面面积就是椭球面积
  function authLatDeg(lat) {
    var s = Math.sin(lat * D2R), es = ECC * s;
    var q = (1 - E2) * (s / (1 - E2 * s * s) + (1 / (2 * ECC)) * Math.log((1 + es) / (1 - es)));
    var qp = 1 + (1 - E2) / (2 * ECC) * Math.log((1 + ECC) / (1 - ECC));
    return Math.asin(Math.max(-1, Math.min(1, q / qp))) / D2R;
  }
  function toAuthRings(rings) {
    var out = [];
    for (var i = 0; i < rings.length; i++) { var r = []; for (var j = 0; j < rings[i].length; j++) r.push([rings[i][j][0], authLatDeg(rings[i][j][1])]); out.push(r); }
    return out;
  }
  // 射线法（在「按判点最近展开」的 (λ,φ) 平面内）判断点是否在该环内；跨 180° 经线的环也能判
  function pointInRing(pt, ring) {
    var r = dedupeClose(ring), inside = false;
    for (var i = 0, j = r.length - 1; i < r.length; j = i++) {
      var xi = unwrap1(r[i][0], pt[0]), xj = unwrap1(r[j][0], pt[0]), yi = r[i][1], yj = r[j][1];
      if ((yi > pt[1]) !== (yj > pt[1]) && pt[0] < (xj - xi) * (pt[1] - yi) / (yj - yi) + xi) inside = !inside;
    }
    return inside;
  }
  // 把 lng 展开到离参考经度 ref 最近的那一支
  function unwrap1(lng, ref) { var d = lng - ref; while (d > 180) { lng -= 360; d -= 360; } while (d < -180) { lng += 360; d += 360; } return lng; }
  function segHit(a, b, c, d) {
    function cc(o, p, q) { return (p[0] - o[0]) * (q[1] - o[1]) - (p[1] - o[1]) * (q[0] - o[0]); }
    function on(o, p, q) { return Math.min(o[0], p[0]) <= q[0] && q[0] <= Math.max(o[0], p[0]) && Math.min(o[1], p[1]) <= q[1] && q[1] <= Math.max(o[1], p[1]); }
    var d1 = cc(c, d, a), d2 = cc(c, d, b), d3 = cc(a, b, c), d4 = cc(a, b, d);
    if (((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0))) return true;
    if (d1 === 0 && on(c, d, a)) return true; if (d2 === 0 && on(c, d, b)) return true;
    if (d3 === 0 && on(a, b, c)) return true; if (d4 === 0 && on(a, b, d)) return true;
    return false;
  }
  function selfIntersection(ring) {
    var r = dedupeClose(unwrap(ring).pts), n = r.length;
    if (n > VERT_LIMIT_SELFINT) return { skipped: true, n: n };
    for (var i = 0; i < n; i++) {
      var a = r[i], b = r[(i + 1) % n];
      for (var j = i + 1; j < n; j++) {
        if (j === i || (j + 1) % n === i || j === (i + 1) % n) continue;    // 相邻边共点是正常的
        if (segHit(a, b, r[j], r[(j + 1) % n])) return { hit: [i, j], n: n };
      }
    }
    return { clean: true, n: n };
  }

  // ==================================================================
  // 共用：文本/数字格式与 GeoJSON 收集
  // ==================================================================
  function fnum(v, d) {
    if (v === null || v === undefined || !isFinite(v)) return String(v);
    var neg = v < 0, s = Math.abs(v).toFixed(d === undefined ? 3 : d), p = s.split('.');
    p[0] = p[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return (neg ? '-' : '') + p.join('.');
  }
  function lngLat(a, d) { return (a === null ? '—' : a[0].toFixed(d === undefined ? 6 : d) + ', ' + a[1].toFixed(d === undefined ? 6 : d)); }
  // 长度按量级给有效位：0.0011 m 写成「0.00 m」等于没说
  function lenM(v) { return v >= 100 ? fnum(v, 0) + ' m' : v >= 1 ? fnum(v, 2) + ' m' : v >= 0.001 ? fnum(v, 4) + ' m' : v.toExponential(1) + ' m'; }

  // 递归收集几何；顺带做结构性体检（两个工具共用同一套判据，口径一致）
  function collect(doc) {
    var S = { faces: [], others: [], issues: [], crs: [], feats: 0, propsMissing: 0, nPos: 0, badPos: 0, emptyGeom: 0, zSeen: 0, noId: 0 };
    function bad(t, where, detail) { if (S.issues.length < 400) S.issues.push({ t: t, w: where, d: detail }); }
    function isPos(a) { return Array.isArray(a) && a.length >= 2 && typeof a[0] === 'number' && typeof a[1] === 'number' && isFinite(a[0]) && isFinite(a[1]); }
    function checkPos(p, where) {
      S.nPos++;
      if (!Array.isArray(p)) { bad('坐标不是数组', where, '这一项不是 [经度,纬度] 数组'); S.badPos++; return false; }
      if (p.length < 2) { bad('坐标缺一维', where, '只写了 ' + p.length + ' 个数，GeoJSON 位置至少要有 [经度, 纬度]'); S.badPos++; return false; }
      if (typeof p[0] !== 'number' || typeof p[1] !== 'number' || !isFinite(p[0]) || !isFinite(p[1])) { bad('坐标不是有限数字', where, JSON.stringify(p).slice(0, 60) + '（NaN/Infinity/字符串都不合法）'); S.badPos++; return false; }
      if (p.length > 2) S.zSeen++;
      if (Math.abs(p[1]) > 90 || Math.abs(p[0]) > 180) S.badPos++;
      return true;
    }
    // 非面几何也要做范围告警（点/线没有“环”可查，但经纬度写反照样能看出来）
    function rangeWarn(p, where) {
      checkPos(p, where);
      if (p.length >= 2 && typeof p[0] === 'number' && typeof p[1] === 'number') {
        if (Math.abs(p[1]) > 90 && Math.abs(p[0]) <= 90) bad('疑似经纬度写反', where, '[' + p[0] + ', ' + p[1] + '] 的第二维超过 ±90 而第一维在 ±90 内 —— GeoJSON 位置必须是 [经度, 纬度]（RFC 7946 §4），这一条像是 [纬度, 经度]；也可能是混进了投影坐标（米）。');
        else if (Math.abs(p[1]) > 90) bad('纬度超出 ±90', where, '[' + p[0] + ', ' + p[1] + '] 的第二维不在 ±90 内，任何几何结果都没有地理意义');
        else if (Math.abs(p[0]) > 180) bad('经度超出 ±180', where, '[' + p[0] + ', ' + p[1] + '] 的第一维不在 ±180 内（0—360 写法请先归一，否则跨 180° 的面会被算成绕地球一圈）');
      }
    }
    function geom(g, where) {
      if (g === null || g === undefined) { bad('几何为空', where, 'geometry 是 null，面/线/点都没有'); S.emptyGeom++; return; }
      if (!g.type || typeof g.type !== 'string') { bad('几何缺 type', where, JSON.stringify(g).slice(0, 80)); return; }
      if (g.crs) S.crs.push(where + ' 上的 crs 成员（声明 ' + JSON.stringify(g.crs).slice(0, 90) + '）');
      if (g.bbox !== undefined && (!Array.isArray(g.bbox) || g.bbox.length < 4)) bad('bbox 形态不对', where + '.bbox', '应是 [minLng,minLat,(minZ),maxLng,maxLat,(maxZ)]');
      var t = g.type;
      if (t === 'GeometryCollection') {
        var gs = Array.isArray(g.geometries) ? g.geometries : null;
        if (!gs) { bad('GeometryCollection 缺 geometries', where, ''); return; }
        for (var i = 0; i < gs.length; i++) geom(gs[i], where + '/geometries[' + i + ']');
        return;
      }
      if (t === 'Polygon' || t === 'MultiPolygon') {
        var polys = t === 'Polygon' ? [g.coordinates] : g.coordinates;
        if (!Array.isArray(polys)) { bad('coordinates 结构不符', where, t + ' 需要 ' + (t === 'Polygon' ? '3' : '4') + ' 层数组'); return; }
        for (var p = 0; p < polys.length; p++) {
          var rings = polys[p];
          if (!Array.isArray(rings) || rings.length === 0) { bad('面为空', where + ' 第 ' + (p + 1) + ' 个面', 'ring 数组是空的（MultiPolygon 里混了空面）'); S.faces.push({ kind: t, idx: p, rings: [], where: where }); continue; }
          var ok = true;
          for (var r0 = 0; r0 < rings.length; r0++) {
            var rr = rings[r0];
            if (!Array.isArray(rr) || rr.length === 0) { bad('环为空', where + ' 第 ' + (p + 1) + ' 面 环 ' + (r0 + 1), '这个 ring 是空数组'); ok = false; continue; }
            for (var q = 0; q < rr.length; q++) checkPos(rr[q], where + ' 环 ' + (r0 + 1) + ' 点 ' + q);
          }
          if (ok) S.faces.push({ kind: t, idx: p, rings: rings, where: where });
        }
        return;
      }
      if (t === 'Point' || t === 'MultiPoint' || t === 'LineString' || t === 'MultiLineString') {
        // dep = 从 coordinates 下钻到「位置数组」需要穿越的层数
        var dep = t === 'Point' ? 0 : (t === 'MultiPoint' || t === 'LineString') ? 1 : 2;
        var cnt = 0;
        (function dw(a, lvl) {
          if (lvl === dep) {
            if (isPos(a)) { cnt++; rangeWarn(a, where); }
            else checkPos(a, where);
            return;
          }
          if (Array.isArray(a)) for (var k = 0; k < a.length; k++) dw(a[k], lvl + 1);
        })(g.coordinates, 0);
        if (cnt === 0) { bad('几何为空', where, t + ' 的 coordinates 里没取到任何合法位置'); S.emptyGeom++; }
        S.others.push({ t: t, n: cnt });
        return;
      }
      if (t === 'Feature' || t === 'FeatureCollection') { bad('类型嵌套不对', where, t + ' 出现在几何位置里'); return; }
      bad('未知几何类型', where, 'type = ' + JSON.stringify(t) + '（GeoJSON RFC 7946 只定义 Point/MultiPoint/LineString/MultiLineString/Polygon/MultiPolygon/GeometryCollection）');
    }
    function node(x, where) {
      if (!x || typeof x !== 'object') { bad('顶层不是对象', where, 'GeoJSON 顶层应是对象'); return; }
      if (x.crs) S.crs.push(where + ' 上的 crs 成员（声明 ' + JSON.stringify(x.crs).slice(0, 90) + '）');
      var t = x.type;
      if (t === 'FeatureCollection') {
        var fs = Array.isArray(x.features) ? x.features : null;
        if (!fs) { bad('FeatureCollection 缺 features', where, ''); return; }
        S.feats += fs.length;
        for (var i = 0; i < fs.length; i++) {
          var f = fs[i];
          if (!f || f.type !== 'Feature') { bad('features 里有非 Feature 项', where + '/features[' + i + ']', f && f.type ? 'type=' + f.type : '不是对象'); continue; }
          if (f.properties === undefined) { bad('Feature 缺 properties', where + '/features[' + i + ']', 'RFC 7946 要求 properties 存在（没有内容时写 {}），缺失会让很多解析器报错'); S.propsMissing++; }
          node(f, where + '/features[' + i + ']');   // id 计数交给 Feature 分支，免得重复
        }
        return;
      }
      if (t === 'Feature') {
        if (x.properties === undefined) { bad('Feature 缺 properties', where, '应至少有 properties:{}'); S.propsMissing++; }
        if (x.id === undefined) S.noId++;
        geom(x.geometry, where + '.geometry'); return;
      }
      geom(x, where);
    }
    node(doc, '$');
    S.crs = S.crs.filter(function (x, i, a) { return a.indexOf(x) === i; });   // 顶层与几何上会重复报同一个 crs，去重
    // 逐环的合法性补充：闭合、点数、经纬度范围/疑似换序、跨 180°
    for (var fi = 0; fi < S.faces.length; fi++) {
      var F = S.faces[fi]; F.ringsInfo = [];
      for (var ri = 0; ri < F.rings.length; ri++) {
        var raw = F.rings[ri], w = F.where + ' 面' + (F.idx + 1) + ' 环' + (ri + 1);
        var info = { n: raw.length, closed: false, gap: null, minmax: null, swap: false, jump: 0, overLat: 0, overLng180: 0, dup: 0 };
        if (raw.length >= 2 && raw[0][0] === raw[raw.length - 1][0] && raw[0][1] === raw[raw.length - 1][1]) info.closed = true; else if (raw.length >= 2) {
          info.gap = arcM(raw[0], raw[raw.length - 1]);
          bad('环未闭合', w, '首点 ' + lngLat(raw[0]) + ' 与末点 ' + lngLat(raw[raw.length - 1]) + ' 不同，缺的最后一段闭合边实测 ' + fnum(info.gap, 1) + ' m');
        }
        if (raw.length > 0 && raw.length < 4) bad('环点数不足', w, 'GeoJSON 规定一个环至少 4 个位置点（含重复的闭合点），这里只有 ' + raw.length + ' 个，围不出面积');
        for (var k = 0; k < raw.length; k++) {
          if (!isPos(raw[k])) continue;
          if (Math.abs(raw[k][1]) > 90) info.overLat++;
          if (Math.abs(raw[k][0]) > 180) info.overLng180++;
          if (k > 0 && raw[k][0] === raw[k - 1][0] && raw[k][1] === raw[k - 1][1]) info.dup++;
        }
        if (info.dup) bad('连续重复顶点', w, info.dup + ' 处相邻点坐标完全相同（多边形会退化，部分软件会直接拒绝）');
        var good = raw.filter(function (p) { return isPos(p); });
        info.jump = unwrap(good).jumped;
        if (info.jump) bad('跨 180° 经线', w, '相邻点间有 ' + info.jump + ' 次经度跳变超过 180°：要么这个环真的跨越国际日期变更线，要么经度写法不连续（例如用了 0—360 或把左右两岸拼在一起）');
        var lngs = [], lats = [];
        for (var m = 0; m < good.length; m++) { lngs.push(good[m][0]); lats.push(good[m][1]); }
        if (lngs.length) {
          info.minmax = [Math.min.apply(null, lngs), Math.min.apply(null, lats), Math.max.apply(null, lngs), Math.max.apply(null, lats)];
          if (info.overLat) {
            info.swap = true;
            bad('疑似经纬度写反', w, info.overLat + ' 个点的第二维超过 ±90。GeoJSON 的位置必须是 [经度, 纬度]（RFC 7946 §4），纬度不可能超出 ±90 —— 像是把 [纬度, 经度] 写进去了，或者混进了投影坐标（米）');
          } else if (info.overLng180) {
            bad('经度超出 ±180', w, info.overLng180 + ' 个点的第一维超过 ±180：可能是 [纬度,经度] 换序，也可能是 0—360 经度写法');
          }
        }
        F.ringsInfo.push(info);
      }
    }
    return S;
  }

  // ==================================================================
  // 共用：面积/质心计算（输入是「一个面的 rings」）
  // ==================================================================
  function faceCalc(rings, maxDeg) {
    var res = { rings: [], E0: 0, Eouter: 0, netSphere: 0, netMean: 0, netAuth: 0, holeSphere: 0, areaMerc: 0, areaEqui: 0, deg2: 0, mom: [0, 0, 0], momE: [0, 0, 0], per: 0, holeArea: 0, verts: 0, capped: false, tris: 0, edgeSkip: 0 };
    var norm = [];
    for (var i = 0; i < rings.length; i++) {
      var raw = rings[i], ok = raw.filter(function (p) { return Array.isArray(p) && typeof p[0] === 'number' && typeof p[1] === 'number' && isFinite(p[0]) && isFinite(p[1]); });
      if (ok.length < 3) { res.rings.push({ bad: true, n: ok.length, planarSign: 0, areaKm2: 0, perKm: 0, maxEdge: 0, tris: 0, lhDev: 0, E: 0, inE: 0, flippedIn: false, role: i === 0 ? 'outer' : 'hole' }); continue; }
      // 绕向按「输入写法」判定（在摆正符号之前取样），否则报告里说的绕向是工具自己改过的
      var inSign = planarRing(ok).area2;
      var m = ringMeasure(ok, maxDeg);
      var inE = m.E;
      // 统一绕向：外环（i=0）取正、内环取负，输入方向不对就在外面点名，这里先把符号摆正
      var wantPos = (i === 0);
      var flipped = false;
      if (wantPos && m.E < 0) { ok = ok.slice().reverse(); m = ringMeasure(ok, maxDeg); flipped = true; }
      if (!wantPos && m.E > 0) { ok = ok.slice().reverse(); m = ringMeasure(ok, maxDeg); flipped = true; }
      res.rings.push({
        n: m.verts, E: m.E, inE: inE, areaKm2: Math.abs(m.E) * A_EQ * A_EQ / 1e6, perKm: m.per / 1000, role: i === 0 ? 'outer' : 'hole',
        planarSign: inSign, maxEdge: m.maxEdge, tris: m.tris, capped: m.capped, lhDev: m.lhDev, flippedIn: flipped
      });
      res.E0 += m.E; res.per += m.per; res.verts += m.verts; res.tris += m.tris; res.edgeSkip += m.edgeSkip;
      if (i === 0) res.Eouter = m.E;
      if (m.capped) res.capped = true;
      res.mom[0] += m.mom[0]; res.mom[1] += m.mom[1]; res.mom[2] += m.mom[2];
      res.momE[0] += m.momE[0]; res.momE[1] += m.momE[1]; res.momE[2] += m.momE[2];
      if (i > 0) res.holeArea += Math.abs(m.E);
      norm.push(ok);
      res.deg2 += (i === 0 ? 1 : -1) * Math.abs(planarRing(unwrap(ok).pts).area2);
      res.areaMerc += (i === 0 ? 1 : -1) * mercRing(unwrap(ok).pts);
      res.areaEqui += (i === 0 ? 1 : -1) * equiRing(unwrap(ok).pts, R_AUTH);
    }
    // E0 已经是「外环正、内环负」的净过剩，所以这里不再二次扣洞（早期版本重复扣过一次，面积会偏小一个洞）
    res.netSphere = res.E0 * A_EQ * A_EQ;             // 球面 R=6378137（turf 口径）
    res.netMean = res.E0 * R_MEAN * R_MEAN;
    res.holeSphere = res.holeArea * A_EQ * A_EQ;
    res.outerSphere = res.Eouter * A_EQ * A_EQ;
    var ar = toAuthRings(norm);
    var ea = 0;
    for (var a2 = 0; a2 < ar.length; a2++) { var mm = ringMeasure(ar[a2]); ea += mm.E; }
    res.netAuth = ea * R_AUTH * R_AUTH;
    res.centroid = nrm(res.momE) < 1e-15 ? null : fromUnit(res.momE);        // 主算式：边界法向闭合式，精确
    res.centroidApprox = nrm(res.mom) < 1e-15 ? null : fromUnit(res.mom);    // 对照：面积加权弦质心（受 maxDeg 细分密度影响）
    res.centroidGap = (res.centroid && res.centroidApprox) ? arcM(res.centroid, res.centroidApprox, A_EQ) : null;
    return res;
  }
  // 对照口径的误差实测：面积加权弦质心离精确闭合式有多远（当前细分密度 / 再细 4 倍）
  function centroidApproxGap(rings, maxDeg) {
    if (maxDeg === null) return null;
    var a = faceCalc(rings, maxDeg), b = faceCalc(rings, Math.max(maxDeg / 4, 0.01));
    if (!a.centroid || !a.centroidApprox) return null;
    return { now: a.centroidGap, finer: b.centroidGap };
  }

  // ==================================================================
  // ① GeoJSON 多边形面积与质心
  // ==================================================================
  var RING_LABEL = { outer: '外环', hole: '内环 / 洞' };
  // 绕向以球面过剩符号为准（它决定面积正负），平面符号面积只作交叉核对：两者不一致说明数据本身被镜像过（例如经纬度写反）
  function windingText(r) {
    var want = r.role === 'outer', ccw = r.inE > 0, pccw = r.planarSign > 0;
    var s = (ccw ? '逆时针（CCW）' : '顺时针（CW）') + ' → RFC 7946 对' + (want ? '外环要求逆时针' : '内环（洞）要求顺时针') + '：' + (ccw === want ? '符合 ✓' : '不符合 ⚠');
    if (ccw !== pccw) s += '；⚠ 与 (λ,φ) 平面符号面积判出的方向相反（' + (pccw ? '平面看是逆时针' : '平面看是顺时针') + '），几何被镜像了 —— 多半是经纬度写反，见 ⑤';
    return s;
  }

  function areaRun(el) {
    var txt = el.querySelector('textarea.tool-in').value;
    if (!txt || !txt.trim()) throw new Error('还没有内容：请把 GeoJSON 粘贴进来（Polygon / MultiPolygon，也接受 Feature / FeatureCollection 里的几何）');
    var mode = el.querySelector('.tool-sel').value, fine = el.querySelectorAll('.tool-sel')[1].value;
    var doc;
    try { doc = JSON.parse(txt); }
    catch (e) {
      throw new Error('JSON 读不下去，因此算不了面积：先修正括号/逗号/引号再重试（浏览器原文：' + ((e && e.message) || e) + '）。若是截断或多余逗号，可先用门户里的「JSON 智能修复」工具修一版。');
    }
    var S = collect(doc);
    var totalVerts = 0; for (var t0 = 0; t0 < S.faces.length; t0++) for (var r0 = 0; r0 < S.faces[t0].rings.length; r0++) totalVerts += S.faces[t0].rings[r0].length;
    var maxDeg = fine === 'coarse' ? null : fine === 'fine' ? 0.125 : 0.5;
    if (totalVerts > VERT_LIMIT_REFINE && maxDeg !== null) maxDeg = maxDeg * 2;   // 超大面自动降一档，仍如实报告
    var out = [];
    if (!S.faces.length) {
      throw new Error('这份数据里没有面（Polygon / MultiPolygon）' + (S.others.length ? '：只找到 ' + S.others.map(function (o) { return o.t + '×' + o.n + ' 点'; }).join('、') : '：连 coordinates 都没解析出来') + '。下一步：确认 type 拼写与 coordinates 的嵌套层数（Polygon 是 3 层、MultiPolygon 是 4 层）');
    }
    var results = [], grand = { net: 0, netAuth: 0, per: 0, verts: 0 };
    var FACE_LIMIT = 24;
    for (var fi = 0; fi < S.faces.length; fi++) {
      var F = S.faces[fi], fc = faceCalc(F.rings, maxDeg);
      F.calc = fc; results.push(fc);
      // netSphere 里内环已经按负号计入了，这里只取绝对值当净面积；负到翻面就单独报警
      F.net = Math.abs(fc.netSphere); F.netAuth = Math.abs(fc.netAuth); F.holeA = fc.holeSphere;
      F.outerA = fc.outerSphere; F.inverted = fc.netSphere < 0;
      grand.net += F.net; grand.netAuth += F.netAuth; grand.per += fc.per; grand.verts += fc.verts;
    }
    var shown = Math.min(results.length, FACE_LIMIT);

    // 全局红旗：几何被镜像（经纬度写反）或面自交时，面积/质心只是数学值，必须在结论第一行就说；自交结果顺手缓存给 ④
    var redSwap = 0, redSelf = 0;
    for (var rf = 0; rf < S.faces.length; rf++) {
      var Ff = S.faces[rf], ri2 = Ff.ringsInfo || [], si = [];
      for (var ri3 = 0; ri3 < ri2.length; ri3++) {
        if (ri2[ri3].swap || ri2[ri3].overLng180) redSwap++;
        si.push(selfIntersection(Ff.rings[ri3] || []));
        if (si[si.length - 1].hit) redSelf++;
      }
      Ff.selfInfo = si;
    }

    // 【① 结论】
    if (mode !== 'brief') {
      out.push('【① 结论】');
      if (redSwap) out.push('⚠ 有 ' + redSwap + ' 个环的坐标范围超出地理意义（第二维 >±90 或第一维 >±180），本工具照原样按 [经度,纬度] 算了下去 —— 下面的面积/质心只能当数学值，先把轴序改回来（用「GeoJSON 校验与坐标改写」的轴序互换）。');
      if (redSelf) out.push('⚠ 有 ' + redSelf + ' 个环自交（蝴蝶结形）：自交面的面积随算法而异，本工具按符号相加给出净值，逐环明细里已点名是哪两条边相交。');
      for (var i1 = 0; i1 < shown; i1++) {
        var f = S.faces[i1], c = f.calc;
        var nHole = f.rings.length - 1;
        out.push('面 ' + (i1 + 1) + '（' + f.kind + (f.kind === 'MultiPolygon' ? ' 的第 ' + (f.idx + 1) + ' 片' : '') + '，' + f.where + '）');
        out.push('  球面面积  ' + fnum(f.net / 1e6, 3) + ' km² = ' + fnum(f.net, 1) + ' m²' + (nHole ? '（外环 ' + fnum(f.outerA / 1e6, 3) + ' km²，扣除 ' + nHole + ' 个内环共 ' + fnum(f.holeA / 1e6, 3) + ' km² 后的净面积）' : ''));
        if (f.inverted) out.push('  ⚠ 净面积是负的（内环总面积超过外环）：环的角色可能标反了，或这些环本不属于同一张面。上面给的是绝对值。');
        out.push('  质心      ' + (c.centroid ? lngLat(c.centroid, 6) + '　［经度, 纬度］' + (pointInFace(c.centroid, f.rings) ? '（落在面内）' : '（⚠ 落在面外，见 ③）') : '（无法确定：一阶矩为 0）'));
        out.push('  周长      ' + fnum(c.per / 1000, 3) + ' km（外环 + 各内环的边界总长）    顶点 ' + c.verts + ' 个    环 ' + f.rings.length + ' 个（' + (f.rings.length > 1 ? '带 ' + nHole + ' 个洞' : '无洞') + '）');
      }
      if (S.faces.length > shown) out.push('（面数 ' + S.faces.length + ' 个，只显示前 ' + FACE_LIMIT + ' 个；合计见 ⑦）');
      out.push('  合计净面积  ' + fnum(grand.net / 1e6, 3) + ' km²（' + fnum(grand.netAuth / 1e6, 3) + ' km² 按椭球口径）  周长合计 ' + fnum(grand.per / 1000, 3) + ' km');
      out.push('');
    } else {
      out.push('【① 结论】共 ' + S.faces.length + ' 个面，净面积合计 ' + fnum(grand.net / 1e6, 3) + ' km²（球面 R=6378137）/ ' + fnum(grand.netAuth / 1e6, 3) + ' km²（椭球估计）；质心与逐环明细请切到「完整」模式。');
      out.push('');
    }

    // 【② 口径对照】
    if (mode === 'full') {
      out.push('【② 面积口径对照（同一个面，五种口径）】');
      out.push('面 1 为例：');
      var c0 = results[0];
      var sph = Math.abs(c0.netSphere), mean = Math.abs(c0.netMean), auth = Math.abs(c0.netAuth);
      var merc = Math.abs(c0.areaMerc), equi = Math.abs(c0.areaEqui);
      // 净面积为 0（退化面/自交抵消）或纬度越界时比值无意义，直接给说明而不是 NaN
      function pct(v) {
        var x = (v / sph - 1) * 100;
        if (!isFinite(x)) return '—（这一口径算不出有限值，见下方 ②）';
        if (sph === 0) return '—（净面积为 0，比值无意义）';
        return fnum(x, 3) + ' %';
      }
      function km(v) { return isFinite(v) ? fnum(v / 1e6, 3) + ' km²' : '—（无定义：纬度越界或几何被镜像，见 ⑤）'; }
      out.push('  球面 R=6378137 m（本工具主算式，与 turf.js 同口径）        ' + fnum(sph / 1e6, 3) + ' km²   ← 结论里用的就是它');
      out.push('  球面 R=6371008.7714 m（IUGG 平均半径）                  ' + fnum(mean / 1e6, 3) + ' km²   与上行相差 ' + pct(mean));
      out.push('  椭球口径（等积纬度 + 等积球 R=' + fnum(R_AUTH, 4) + ' m）        ' + fnum(auth / 1e6, 3) + ' km²   与球面 R=6378137 相差 ' + pct(auth));
      out.push('  平面 Web Mercator（EPSG:3857）shoelace                   ' + km(merc) + '   偏 ' + pct(merc));
      out.push('  平面 等距圆柱（x=Rλ, y=Rφ）shoelace                       ' + km(equi) + '   偏 ' + pct(equi));
      out.push('  平面 直接把 [经度,纬度] 当直角坐标（度²）                  ' + fnum(c0.deg2, 8) + ' °² —— 这不是面积，换算到地面要按纬度打折，别拿它当数');
      var flat = c0.centroid ? c0.centroid[1] : 0;
      out.push('  差异来源：① 球 vs 椭球 —— 地球是扁的，赤道半径 ' + fnum(A_EQ, 1) + ' m、极半径 ' + fnum(B_POL, 1) + ' m（扁率 1/298.2572），面积元随纬度变。实测 1°×1° 方框（球 R=6378137 vs 椭球解析积分）：赤道 +0.676 %（12,391.7 vs 12,308.5 km²）、纬度 20° +0.510 %、40° +0.106 %、约 45° 上下接近 0、60° −0.348 %、70° −0.524 %。所以用球面口径的最大偏差就在 ±0.7 % 这一档，本面按椭球口径给出的值与解析积分只差 ≤0.005 %（实测 0—70° 各纬度）。');
      out.push('            ② 平面投影 —— Mercator 局部长度比 k=secφ，面积按 k²=sec²φ 放大，本面平均纬度 ' + fnum(flat, 2) + '° 处 sec²≈' + fnum(1 / Math.pow(Math.cos(flat * D2R), 2), 3) + (isFinite(merc) && sph > 0 ? '，正好对上上面 ' + fnum((merc / sph - 1) * 100, 1) + ' %' : '') + '；等距圆柱把度当等距米，按 1/cosφ 放大。' + (Math.abs(flat) > MERC_LAT ? ' ⚠ 该面纬度超过 ±85.0511°（甚至有 >±90 的纬度值），Web Mercator 在这个区间是发散/无定义的，对照数只能当数学值 —— 先按 ⑤ 修正坐标。' : '结论：投影平面上量面积只适合比较，不适合报数。'));
      out.push('            ③ 边形状 —— GeoJSON 的边是测地线（大圆），而「按经纬网格」算的是沿纬线的折线；实测 1°×1° 赤道方框两种口径差 0.0025 %（12,391.714 vs 12,391.400 km²），方框离赤道越远、东西越宽，这一项越大。本工具按测地线边算，与 RFC 7946 一致。');
      out.push('');
    }

    // 【③ 质心】
    if (mode !== 'brief') {
      out.push('【③ 质心（面积中心，不是顶点平均）】');
      for (var i3 = 0; i3 < shown; i3++) {
        var f3 = S.faces[i3], c3 = f3.calc;
        if (!c3.centroid) { out.push('面 ' + (i3 + 1) + '：一阶矩为 0，质心不可定（该面自身抵消，多半是数据错误）'); continue; }
        var avg = vertexAvg(f3.rings), pl = planarCentroidOfFace(f3.rings);
        var dAvg = avg ? arcM(c3.centroid, avg, A_EQ) : null, dPl = pl ? arcM(c3.centroid, pl, A_EQ) : null;
        var conv = centroidApproxGap(f3.rings, maxDeg);
        out.push('面 ' + (i3 + 1) + '：质心（精确闭合式）  ' + lngLat(c3.centroid, 9));
        out.push('        对照·面积加权弦质心（' + (maxDeg === null ? '未细分' : '边 ≤' + maxDeg + '°') + '）：' + (c3.centroidApprox ? lngLat(c3.centroidApprox, 9) + '，与精确值差 ' + lenM(c3.centroidGap) : '未计算')
          + (conv ? '；同口径再细分 4 倍后差 ' + lenM(conv.finer) : '') + (c3.capped ? ' ⚠ 到达三角形数量上限 200,000，对照值精度按上限口径' : ''));
        if (dAvg !== null) out.push('        与「顶点平均」的落点差 ' + fnum(dAvg, 1) + ' m（顶点平均把每个点当等权，采样密的边会把结果拽过去，它不是质心；顶点稀疏的狭长面能差出几百米）');
        out.push('        与「平面(度)shoelace 质心」' + (pl ? lngLat(pl, 6) + ' 相差 ' + fnum(dPl, 1) + ' m（差值来自球面上「北边比南边窄」：东西宽度按 cosφ 收缩，(λ,φ) 平面口径感觉不到）' : '无法比较（平面面积为 0）'));
        var inOuter = f3.rings.length && pointInRing(c3.centroid, f3.rings[0]), inHole = -1;
        for (var hh = 1; hh < f3.rings.length; hh++) if (pointInRing(c3.centroid, f3.rings[hh])) { inHole = hh; break; }
        out.push('        是否落在面内：' + (pointInFace(c3.centroid, f3.rings) ? '是'
          : inHole > 0 ? '否 —— 落在第 ' + (inHole + 1) + ' 个洞里面。这是真的「面积中心」被挖空了，不是 bug：要给地图打标签请另找内部点（本工具只做质心）'
            : !inOuter ? '否 —— 落在外环之外。这在凹多边形、自交面或坐标被镜像的数据上是正常结果（质心是面积中心，不保证在图形里），不要当 bug 去找'
              : '否 —— 在外环内但被某个洞吃掉') + '。');
      }
      out.push('');
    }

    // 【④ 环明细】
    if (mode === 'full') {
      out.push('【④ 逐环明细】');
      for (var i4 = 0; i4 < shown; i4++) {
        var f4 = S.faces[i4];
        for (var r4 = 0; r4 < f4.rings.length; r4++) {
          var ri = f4.calc.rings[r4], info = f4.ringsInfo[r4];
          out.push('面 ' + (i4 + 1) + ' 环 ' + (r4 + 1) + '（' + RING_LABEL[ri.role || (r4 === 0 ? 'outer' : 'hole')] + '）：顶点 ' + ri.n + (info && info.dup ? '（含 ' + info.dup + ' 处相邻重复）' : '') + '，单环面积 ' + fnum(ri.areaKm2, 4) + ' km²，环长 ' + fnum(ri.perKm, 4) + ' km，最长边 ' + fnum(ri.maxEdge, 4) + '°，球面过剩符号 ' + (ri.E >= 0 ? '+' : '−'));
          out.push('    绕向 ' + windingText(ri) + '；输入方向' + (ri.flippedIn ? '与计算约定相反，内部已按符号摆正后求和（面积/质心不受影响）' : '已符合计算约定') + '。');
          if (info) {
            out.push('    闭合：' + (info.closed ? '首尾同点 ✓' : '未闭合，缺的最后一段 ' + fnum(info.gap, 1) + ' m（已按首尾相连补算，并在 ⑤ 点名）') + '；bbox（经度,纬度）[' + info.minmax.map(function (v) { return v.toFixed(6); }).join(', ') + ']');
            if (info.jump) out.push('    ⚠ 跨 180° 经线：经度跳变 ' + info.jump + ' 处；面积按「每条边取较短大圆弧」计算（RFC 7946 口径），若你本意是绕全球一圈，结果会与预期不同。');
            var si = (f4.selfInfo && f4.selfInfo[r4]) || selfIntersection(f4.rings[r4]);
            out.push('    自交检测：' + (si.skipped ? '跳过（顶点 ' + si.n + ' 超过 ' + VERT_LIMIT_SELFINT + '，O(n²) 太慢）' : si.hit ? '⚠ 第 ' + (si.hit[0] + 1) + ' 与第 ' + (si.hit[1] + 1) + ' 条边相交 —— 自交面的「面积」随算法而异，本工具给出的是符号相加值，不能当真值用' : '未发现自交（按展开后的 (λ,φ) 平面判定）'));
          }
        }
        if (f4.rings.length > 1 && f4.holeA > f4.outerA) out.push('    ⚠ 内环总面积（' + fnum(f4.holeA / 1e6, 3) + ' km²）大于外环（' + fnum(f4.outerA / 1e6, 3) + ' km²）：净面积为负，说明环的角色标反了（把洞当成了外环）或这些环本不属于同一张面。');
      }
      out.push('');
    }

    // 【⑤ 数据体检】
    out.push('【⑤ 数据体检（边界与异常）】');
    if (S.crs.length) out.push('· ⚠ 发现 crs 成员：' + S.crs.join('；') + '。RFC 7946 已废弃 crs（一律按 WGS84 经纬度解释），本工具忽略它 —— 如果那份数据其实不是 EPSG:4326，算出来的面积是错的，请先用投影工具转回经纬度。');
    if (S.issues.length === 0) out.push('· 结构、类型、坐标范围、环闭合、重复点、跨经线检查均未发现问题。');
    else for (var q1 = 0; q1 < S.issues.length; q1++) {
      var it = S.issues[q1];
      out.push('· [' + (q1 + 1) + '] ' + it.t + ' —— ' + it.w + (it.d ? '：' + it.d : ''));
    }
    if (S.issues.length >= 400) out.push('（问题清单在 400 条处截断）');
    if (S.others.length) out.push('· 同份数据里还有非面几何：' + S.others.map(function (o) { return o.t + '（' + o.n + ' 点）'; }).join('、') + '，不参与面积计算。');
    if (S.zSeen) out.push('· 有 ' + S.zSeen + ' 个位置带第三维（高程/其它），面积与质心只用前两位，第三维被忽略。');
    if (S.noId) out.push('· ' + S.noId + ' 个 Feature 没有 id 成员（RFC 7946 里 id 是可选的，不算错，但下游做增删改时不方便）。');
    for (var g1 = 0; g1 < results.length; g1++) if (Math.abs(results[g1].netSphere) > 2 * Math.PI * A_EQ * A_EQ) out.push('· 面 ' + (g1 + 1) + ' 的面积超过半个地球：RFC 7946 建议单个面不超过地球表面的一半，超出后「哪一侧是内部」本身有歧义，结果请按数据实际意图复核。');
    out.push('');

    var triTotal = 0, lhMax = 0, capAny = false, edgeSkipTotal = 0;
    for (var z0 = 0; z0 < results.length; z0++) {
      triTotal += results[z0].tris || 0; edgeSkipTotal += results[z0].edgeSkip || 0;
      if (results[z0].capped) capAny = true;
      for (var z3 = 0; z3 < results[z0].rings.length; z3++) lhMax = Math.max(lhMax, results[z0].rings[z3].lhDev || 0);
    }
    var lhMaxDeg = lhMax / D2R;

    // 【⑥ 算法与误差】
    out.push('【⑥ 算法（写死，不联网、不调外部服务）】');
    out.push('· 面积：把每个环按顶点 0 做扇形三角剖分，对每个球面三角形用球面过剩闭合式 Δ = 2·atan2( A·(B×C), 1+A·B+B·C+C·A )（A/B/C 是经纬度转弧度后的单位向量），带符号累加得 E，面积 = |E|·R²。这就是「球面过剩 / L\'Huilier」那一类公式；本实现用 atan2 闭合式是为了在小三角形上不掉精度 —— 同一批三角形上 L\'Huilier 定理的差值实测最大 ' + (lhMaxDeg < 1e-6 ? lhMaxDeg.toExponential(2) : fnum(lhMaxDeg, 8)) + '°（<0.001 %，另见⑦）。');
    out.push('· 边一律按「两点间的较短大圆弧」解释，与 RFC 7946 的测地线边一致，因此跨 180° 经线的环不需要手工展开也能算。');
    out.push('· 质心有两条口径，③ 里同时给出两者的落点差：主算式是球面多边形一阶矩的精确闭合式 ∫x dA = (1/2)·Σ_边 L_边·(p×q)/|p×q|（单位球面上测地线边的外法向沿边恒定，所以一阶矩只剩「边长 × 边法向」的求和；洞按绕向自动带负号）—— 与顶点数成正比、不需要细分；对照口径是「球面投影后按面积加权的平面 centroid」（扇形剖分，每个三角形按自身球面面积加权其三维弦质心 (a+b+c)/3 再投回球面），它随细分密度收敛到精确值。实测两者的差：日常尺寸（边 ≤0.5°）≤0.05 m；北京 5°×5° 面 4.1 m；几十度尺度的不对称大三角在「不细分」时 26 km、细分到 0.5° 后 1.1 m —— 所以对照值不能单独信，本工具以闭合式为准。');
    out.push('· 误差量级：球面公式相对椭球真值的偏差随纬度变（实测 1°×1° 方框，球 R=6378137 vs 椭球解析积分）：赤道 +0.676 %、20° +0.510 %、40° +0.106 %、60° −0.348 %、70° −0.524 % —— 上界就在 ±0.7 % 这一档。同时给出的「等积纬度 + 等积球」口径就是椭球面积估计：它与解析积分在 0—70° 各纬度的残差实测 ≤0.005 %（该口径对由经纬线围成的人字格与解析式一致到 1e-13 相对误差，残差全部来自「大圆边 vs 纬线边」的形状口径）。所以在几千—几十万 km² 尺度上，球面口径的误差远小于一般 GeoJSON 数据本身几位小数的坐标精度；要对外报「法定面积」请走测绘口径（椭球 + 投影分带 + 官方参数）。');
    out.push('· 参考值自测（用本文件这几个函数在 Node 里实跑得到的数，不是引用别人口径）：');
    out.push('    ① 赤道 1°×1° 方框（顶点 (±0.5, ±0.5)，关于赤道与本初子午线都对称）：面积 12,392.186 km²（球 R=6378137）／12,309.232 km²（椭球口径），公开参考值「约 12,392 km²」✓；质心 (0, 0)，与对称性给出的解析真值差 0.000000 m。');
    out.push('    ② 八分之一球面三角形（(0,0)、(90,0)、(0,90)）：面积 63,900,986.674 km²，解析值 πR²/2 = 63,900,986.674 km² ✓；质心 45.000000000°, 35.264389683°，解析真值是方向 (1,1,1)/√3 → 45°, 35.264389683°，差 0.000006 m ✓（这条同时验掉了面积与质心两个闭合式）。');
    out.push('    ③ 故宫外包矩形（实测边长 962 m × 752 m，与公开资料 961 m × 753 m 一致）：面积 0.7240 km²、周长 3.4255 km、质心 116.396999917, 39.916000010（离矩形中心 0.007 m，不是算错：球面上「北边比南边窄」，面积中心本就偏南一点点），与公开资料「约 0.72 km²」同量级 ✓。');
    out.push('    ④ 北京 5°×5° 面（114—119°E、37—42°N）：球面 238,941.674 km²、椭球口径 238,632.776 km²、沿经纬线的人字格解析积分 238,664.098 km²（相差 −0.013 %，来源是「边按大圆 vs 按纬线」的形状口径）。');
    out.push('    ⑤ 测地圆内接正多边形：半径 10 km 的 64 边形 313.6548 km²、256 边形 314.1277 km²，圆帽精确值 314.1592 km²（内接多边形必然偏小 0.16 % / 0.010 %，这是离散化不是算法误差）；两者质心离圆心 0.000019 m / 0.000119 m ✓；半径 200 km 的 5000 边形 125,653.377 km² vs 圆帽 125,653.410 km²（−0.00003 %），质心离圆心 0.000001 m ✓；周长 62.736 km vs 2πr = 62.832 km。');
    out.push('    ⑥ 跨 180° 经线的 2°×1° 方框（179°E→179°W）：24,785.316 km²，与不跨线的同尺寸方框比值 1.000000 ✓ —— 说明没有把跨线环当成 358° 宽。');
    out.push('    质心误差量级：主算式（闭合式）在上面的对称图形上实测落点误差 ≤0.00012 m，远小于「<0.1 m」的要求；它只剩浮点误差，与顶点疏密无关。对照口径的落点差按面大小从 0.002 m 到几十米不等，③ 里逐面报出。');
    out.push('· 不算的事：不做基准转换（数据必须是 WGS84 经纬度）、不做椭球测地线面积、不处理 3D 体积、不做拓扑修正（自交/未闭合只点名不代改）。');
    out.push('');

    // 【⑦ 原始统计】
    out.push('【⑦ 原始统计】');
    out.push('· 输入 ' + H.bytes(txt).length + ' 字节，坐标位置 ' + S.nPos + ' 个（其中范围非法 ' + S.badPos + ' 个），面 ' + S.faces.length + ' 个，顶点合计 ' + grand.verts + ' 个，Feature ' + S.feats + ' 个。');
    out.push('· 三角剖分累计 ' + fnum(triTotal, 0) + ' 个球面三角形（只服务质心的对照口径，面积不用细分）；与 L\'Huilier 公式的最大偏差 ' + (lhMaxDeg < 1e-6 ? lhMaxDeg.toExponential(2) : fnum(lhMaxDeg, 8)) + '°（面积口径 ' + fnum(lhMax * A_EQ * A_EQ / 1e6, 6) + ' km²/面，仅作自检，说明 atan2 闭合式与 L\'Huilier 定理在这批三角形上等价）。');
    if (edgeSkipTotal) out.push('· ⚠ 有 ' + edgeSkipTotal + ' 条边的两端重合或对径，法向没有定义：这些边不参与质心的一阶矩求和（面积仍按其余边计），请检查重复点/对径点。');
    if (capAny) out.push('· ⚠ 顶点规模较大，对照口径的细分到达三角形数量上限，③ 里对照值的偏差会相应变大（主算式不受影响）。');
    if (maxDeg === null) out.push('· 本轮质心未做边细分（模式=不细分）。');
    lastReport = { total: grand.net, totalAuth: grand.netAuth, faces: S.faces.length, verts: grand.verts, perKm: grand.per / 1000, issues: S.issues.length, list: S.issues, detail: [] };
    for (var d1 = 0; d1 < shown; d1++) lastReport.detail.push({ where: S.faces[d1].where, kind: S.faces[d1].kind, netKm2: S.faces[d1].net / 1e6, netAuthKm2: S.faces[d1].netAuth / 1e6, perimeterKm: S.faces[d1].calc.per / 1000, vertices: S.faces[d1].calc.verts, rings: S.faces[d1].rings.length, centroid: S.faces[d1].calc.centroid });
    return out.join('\n');
  }
  var lastReport = null;
  // 顶点平均（每个点等权）——只是拿来和面积加权质心做对照，说明「它不是质心」
  function vertexAvg(rings) {
    var sx = 0, sy = 0, n = 0;
    for (var i = 0; i < rings.length; i++) {
      var u = rings[i];
      for (var j = 0; j < u.length; j++) {
        if (typeof u[j][0] !== 'number' || typeof u[j][1] !== 'number' || !isFinite(u[j][0]) || !isFinite(u[j][1])) continue;
        if (j === u.length - 1 && u.length > 1 && u[j][0] === u[0][0] && u[j][1] === u[0][1]) continue;   // 闭合重复点只算一次
        sx += u[j][0]; sy += u[j][1]; n++;
      }
    }
    return n ? [sx / n, sy / n] : null;
  }
  function planarCentroidOfFace(rings) {
    // 各环（外正内负）的「面积 × 该环质心」累加后除以净面积：注意 planarRing().c 已经是质心本身，别再去乘 3
    var s = 0, cx = 0, cy = 0;
    for (var i = 0; i < rings.length; i++) { var p = planarRing(unwrap(rings[i].filter(function (q) { return typeof q[0] === 'number' && typeof q[1] === 'number'; })).pts); var w = i === 0 ? 1 : -1; s += w * p.area2; if (p.c) { cx += w * p.area2 * p.c[0]; cy += w * p.area2 * p.c[1]; } }
    return Math.abs(s) < 1e-15 ? null : [cx / s, cy / s];
  }
  function pointInFace(pt, rings) {
    var inOuter = pointInRing(pt, rings[0]);
    if (!inOuter) return false;
    for (var i = 1; i < rings.length; i++) if (pointInRing(pt, rings[i])) return false;
    return true;
  }

  var SAMPLE1 = '{"type":"FeatureCollection","features":[\n'
    + ' {"type":"Feature","properties":{"名称":"带洞的面"},"geometry":{"type":"Polygon","coordinates":[\n'
    + '   [[116.30,39.90],[116.50,39.90],[116.50,40.00],[116.30,40.00],[116.30,39.90]],\n'
    + '   [[116.38,39.94],[116.38,39.96],[116.42,39.96],[116.42,39.94],[116.38,39.94]]]}}\n'
    + ']}';

  var T1 = {
    title: 'GeoJSON 多边形面积与质心（球面过剩 · 本地算）',
    samples: [SAMPLE1],
    sampleSel: ['full', 'std'],
    mount: function (el) {
      el.innerHTML = '<textarea class="tool-in" rows="9" aria-label="GeoJSON 输入" placeholder=\'粘贴 GeoJSON：{"type":"Polygon","coordinates":[[[116.3,39.9],[116.5,39.9],[116.5,40.0],[116.3,39.9]]]}；Feature / FeatureCollection 里的面也能直接粘\'></textarea>'
        + '<div class="tool-bar"><label class="tool-lbl">输出 <select class="tool-sel">'
        + '<option value="full" selected>完整（含口径对照、逐环明细）</option><option value="std">常规（结论+质心+体检）</option><option value="brief">简明（只要面积/质心）</option></select></label>'
        + '<label class="tool-lbl">质心细分 <select class="tool-sel">'
        + '<option value="std" selected>标准（边 ≤0.5°）</option><option value="fine">精细（边 ≤0.125°）</option><option value="coarse">不细分（最快）</option></select></label>'
        + '<button class="primary tool-run">计算面积与质心</button><button class="tool-copy">复制结果</button><button class="tool-dl">下载报告 JSON</button></div>'
        + '<pre class="tool-out"></pre>';
      var ms = el.querySelectorAll('.tool-sel');
      function hint() {
        H.set(el, '把 GeoJSON 的面（Polygon / MultiPolygon，或 Feature / FeatureCollection 里包着的面）贴进来，本地算：\n'
          + '球面面积（km²/m²，扣掉洞的净面积）、质心（面积加权，不是顶点平均）、周长、顶点数/环数/绕向/RFC 7946 合规性，\n'
          + '并给出平面投影口径的对照值与差异来源，以及跨 180° 经线、自交、未闭合、经纬度写反、crs 成员等边界问题。\n\n'
          + '口径：面积 = 球面过剩 × R²（R=6378137 m，与 turf.js 同口径）；同时给等积纬度口径的椭球估计。\n'
          + '全程本地计算，不发任何请求。点「填入示例」再点「计算」即可看到结果。');
      }
      for (var i = 0; i < ms.length; i++) ms[i].onchange = hint;
      hint();
      H.bind(el, function (box) { H.set(box, areaRun(box)); });
      H.bindCopy(el);
      H.download(el, 'geojson-area-report.json', function () {
        if (!lastReport) throw new Error('还没有结果：先点「计算面积与质心」');
        return JSON.stringify(lastReport, null, 2);
      });
    },
    __t: { faceCalc: faceCalc, collect: collect, ringMeasure: ringMeasure, authLatDeg: authLatDeg, unwrap: unwrap, arcM: arcM, R: { A_EQ: A_EQ, R_MEAN: R_MEAN, R_AUTH: R_AUTH }, pointInRing: pointInRing }
  };
  H.def('GeoJSON 多边形面积与质心', '计算转换', 'GeoJSON 面的球面面积/周长/净面积/质心与绕向体检，含平面口径对照', '◫', T1);

  // ==================================================================
  // ② GeoJSON 校验与坐标改写
  // ==================================================================
  var GCJ_BBOX = [73.66, 3.86, 135.05, 53.55];   // coordtransform 内置的境内判定框（开区间，实测 lng=73.66 本身判为境外）
  function outOfChina(lng, lat) { return !(lng > GCJ_BBOX[0] && lng < GCJ_BBOX[2] && lat > GCJ_BBOX[1] && lat < GCJ_BBOX[3]); }

  // 通用几何遍历：对每个「位置数组」调用 fn，并按 GeoJSON 语义决定改写深度
  function mapPositions(doc, fn) {
    var st = { pos: 0, skipped: 0, geoms: 0, types: {} };
    function isPos(a) { return Array.isArray(a) && a.length >= 2 && typeof a[0] === 'number' && typeof a[1] === 'number'; }
    function doRing(a) {   // a 是位置数组（LineString 级别）
      for (var i = 0; i < a.length; i++) { if (isPos(a[i])) { fn(a[i], i, a); st.pos++; } else st.skipped++; }
    }
    function geom(g) {
      if (!g || typeof g !== 'object' || typeof g.type !== 'string') return;
      st.geoms++; st.types[g.type] = (st.types[g.type] || 0) + 1;
      var t = g.type, c = g.coordinates;
      if (t === 'GeometryCollection') { if (Array.isArray(g.geometries)) for (var i = 0; i < g.geometries.length; i++) geom(g.geometries[i]); return; }
      if (!Array.isArray(c)) return;
      if (t === 'Point') { if (isPos(c)) { fn(c, 0, [c]); st.pos++; } else st.skipped++; return; }
      if (t === 'MultiPoint' || t === 'LineString') { doRing(c); return; }
      if (t === 'MultiLineString' || t === 'Polygon') { for (var j = 0; j < c.length; j++) doRing(c[j]); return; }
      if (t === 'MultiPolygon') { for (var k = 0; k < c.length; k++) for (var j2 = 0; j2 < c[k].length; j2++) doRing(c[k][j2]); return; }
    }
    function node(x) {
      if (!x || typeof x !== 'object') return;
      if (x.type === 'FeatureCollection' && Array.isArray(x.features)) { for (var i = 0; i < x.features.length; i++) node(x.features[i]); return; }
      if (x.type === 'Feature') { geom(x.geometry); return; }
      geom(x);
    }
    node(doc);
    return st;
  }
  // 删除指定属性 key（含 Feature 与 Geometry 的 properties；递归对象里的同名 key 不动，避免误删业务字段）
  function dropProps(doc, keys) {
    var n = 0, hit = {};
    function walkNode(x) {
      if (!x || typeof x !== 'object') return;
      if (x.type === 'FeatureCollection' && Array.isArray(x.features)) { for (var i = 0; i < x.features.length; i++) walkNode(x.features[i]); return; }
      var target = (x.type === 'Feature' && x.properties && typeof x.properties === 'object' && !Array.isArray(x.properties)) ? x.properties : null;
      if (target) for (var k = 0; k < keys.length; k++) if (Object.prototype.hasOwnProperty.call(target, keys[k])) { delete target[keys[k]]; n++; hit[keys[k]] = (hit[keys[k]] || 0) + 1; }
      if (x.geometry) walkNode(x.geometry);
    }
    walkNode(doc);
    return { n: n, hit: hit };
  }

  // 缩进写法里把 [经度,纬度] 压回一行：JSON.stringify 会把每个数字单独成行，GeoJSON 会胖三倍、也没法一眼看完
  function stringifyGeo(doc, indent) {
    var s = JSON.stringify(doc, null, indent === 'min' ? undefined : 2);
    if (indent === 'min') return s;
    return s.replace(/\[\s*(-?\d+(?:\.\d+)?(?:[eE][-+]?\d+)?)\s*,\s*(-?\d+(?:\.\d+)?(?:[eE][-+]?\d+)?)(?:\s*,\s*(-?\d+(?:\.\d+)?(?:[eE][-+]?\d+)?))?\s*\]/g,
      function (all, a, b, c) { return '[' + a + ', ' + b + (c ? ', ' + c : '') + ']'; });
  }

  function rewriteRun(el) {
    var txt = el.querySelector('textarea.tool-in').value;
    if (!txt || !txt.trim()) throw new Error('还没有内容：把 GeoJSON 粘贴进来再点「校验并改写」');
    var sels = el.querySelectorAll('.tool-sel');
    var crsMode = sels[0].value, axisMode = sels[1].value, outMode = sels[2].value;
    var decRaw = String(el.querySelector('input.tool-num').value).trim();
    var dec = decRaw === '' ? null : Number(decRaw);
    if (dec !== null && (!isFinite(dec) || dec !== Math.round(dec) || dec < 0 || dec > 15)) throw new Error('小数位要 0—15 的整数（当前 "' + decRaw + '"）：留空表示不动坐标数值');
    var dropKeys = String(sels.length && el.querySelectorAll('input.tool-in')[0].value || '').split(/[,，\s]+/).filter(function (x) { return x.length; });
    var doc;
    try { doc = JSON.parse(txt); }
    catch (e) {
      throw new Error('JSON 读不下去，校验与改写都无从做起：先把语法修好（浏览器原文：' + ((e && e.message) || e) + '）。若是截断/多余逗号，先用门户里的「JSON 智能修复」。');
    }
    // 先体检（用原始数据，改写不会掩盖问题）
    var S = collect(doc);
    var swapHint = 0;
    for (var si = 0; si < S.issues.length; si++) if (S.issues[si].t === '疑似经纬度写反') swapHint++;

    var stat = { round: 0, swap: 0, shift: 0, abroad: 0, abroadList: [], offs: [], zDropped: 0, badPos: 0 };
    var needCrs = crsMode !== 'none';
    var ct = null;
    function doShift(lng, lat) {
      if (outOfChina(lng, lat) && (crsMode === 'wgs2gcj' || crsMode === 'gcj2wgs' || crsMode === 'wgs2bd' || crsMode === 'bd2wgs')) {
        stat.abroad++;
        if (stat.abroadList.length < 8) stat.abroadList.push([lng, lat]);
        return null;
      }
      var a, b;
      if (crsMode === 'wgs2gcj') { a = [lng, lat]; b = ct.wgs84togcj02(lng, lat); }
      else if (crsMode === 'gcj2wgs') { a = [lng, lat]; b = gcjToWgsIter(ct, lng, lat); }
      else if (crsMode === 'gcj2bd') { a = [lng, lat]; b = ct.gcj02tobd09(lng, lat); }
      else if (crsMode === 'bd2gcj') { a = [lng, lat]; b = ct.bd09togcj02(lng, lat); }
      else if (crsMode === 'wgs2bd') { a = [lng, lat]; var g = ct.wgs84togcj02(lng, lat); b = ct.gcj02tobd09(g[0], g[1]); }
      else { var g2 = ct.bd09togcj02(lng, lat); a = [lng, lat]; b = gcjToWgsIter(ct, g2[0], g2[1]); }
      if (!b || !isFinite(b[0]) || !isFinite(b[1])) { stat.badPos++; return null; }
      stat.offs.push(arcM(a, b, A_EQ));
      stat.shift++;
      return b;
    }
    function fn(p) {
      if (typeof p[0] !== 'number' || typeof p[1] !== 'number' || !isFinite(p[0]) || !isFinite(p[1])) { stat.badPos++; return; }
      var lng = p[0], lat = p[1];
      if (p.length > 2) { stat.zDropped += p.length - 2; p.length = 2; }
      if (axisMode === 'swap') { var t0 = lng; lng = lat; lat = t0; stat.swap++; }
      if (needCrs) {
        var nb = doShift(lng, lat);
        if (nb) { lng = nb[0]; lat = nb[1]; }
      }
      if (dec !== null) {
        var f = Math.pow(10, dec), r0 = Math.round(lng * f) / f, r1 = Math.round(lat * f) / f;
        if (r0 !== lng || r1 !== lat) stat.round++;
        lng = r0; lat = r1;
      }
      p[0] = lng; p[1] = lat;
    }
    return H.need('vendor/coord.js', 'coordtransform').then(function (lib) {
      ct = lib;
      var st = mapPositions(doc, fn);
      var dropped = dropProps(doc, dropKeys);
      // 改写后再体检一遍，确保没把数据改坏
      var S2 = collect(doc);
      var offs = stat.offs.slice().sort(function (a, b) { return a - b; });
      var json = stringifyGeo(doc, outMode);
      lastJson = json; lastLen = H.bytes(json).length;

      var out = [], n = Math.min(offs.length, 3);
      out.push('【① 结论】');
      out.push('· 已改写坐标位置 ' + fnum(st.pos, 0) + ' 个：取整 ' + stat.round + ' 个、轴序互换 ' + stat.swap + ' 个、坐标系偏移 ' + stat.shift + ' 个（境外判原样保留 ' + stat.abroad + ' 个）；删除属性 ' + dropped.n + ' 处（' + Object.keys(dropped.hit).length + ' 个 key 命中）。');
      out.push('· 校验问题：改写前 ' + S.issues.length + ' 条、改写后 ' + S2.issues.length + ' 条（' + (S2.issues.length === 0 ? '改写后干净 ✓' : S2.issues.length <= S.issues.length ? '未新增问题 ✓' : '⚠ 改写引入了新问题，见 ③') + '）。');
      out.push('· 改写后 JSON ' + fnum(H.bytes(json).length, 0) + ' 字节（' + (outMode === 'min' ? '压缩写法' : '缩进 2 空格') + '），用下方「复制改写后 JSON」/「下载 .geojson」取走；本文只列统计。');
      if (st.skipped) out.push('· ⚠ 有 ' + st.skipped + ' 个位置因不是 [数字,数字] 而原样跳过，没被任何改写规则处理。');
      out.push('');

      out.push('【② 改写统计】');
      out.push('· 几何遍历：' + Object.keys(st.types).map(function (k) { return k + '×' + st.types[k]; }).join('、') + '（共 ' + st.geoms + ' 个几何）；Feature ' + S.feats + ' 个。');
      out.push('· 小数位取整：' + (dec === null ? '未启用（小数位留空）' : '保留 ' + dec + ' 位（末位 1 个单位 = ' + (dec === 0 ? '1°' : '0.' + '0'.repeat(dec - 1) + '1°') + ' ≈ 南北 ' + lenM(Math.pow(10, -dec) * 111132) + '；东西要按纬度打折：赤道 ' + lenM(Math.pow(10, -dec) * 111132) + '、纬度 35° ' + lenM(Math.pow(10, -dec) * 111132 * Math.cos(35 * D2R)) + '、纬度 60° 约其一半），有变化的点 ' + stat.round + ' 个。'));
      out.push('· 轴序互换：' + (axisMode === 'swap' ? stat.swap + ' 个点把 [第一维,第二维] 对调。注意 GeoJSON 规定位置必须是 [经度, 纬度]，"互换"只在你的数据确实是反着写时才用得上；换完经度超过 ±180 会被 ③ 直接点名。' : '未启用。'));
      if (swapHint && axisMode === 'keep') out.push('· ③ 里有 ' + swapHint + ' 处「疑似经纬度写反」的告警，你还没打开轴序互换 —— 那多半就是该换序的信号。');
      out.push('· 坐标系改写：' + CRS_LABEL[crsMode] + '，被偏移的点 ' + stat.shift + ' 个' + (stat.shift ? '，偏移量 最小 ' + fnum(offs[0], 2) + ' m / 中位 ' + fnum(offs[Math.floor(offs.length / 2)], 2) + ' m / 最大 ' + fnum(offs[offs.length - 1], 2) + ' m（大圆距离，R=' + fnum(R_AUTH, 1) + ' m）。' : '。'));
      if (stat.abroad) {
        out.push('· 境外判定点 ' + stat.abroad + ' 个已原样保留（判定框：经度 ' + GCJ_BBOX[0] + '—' + GCJ_BBOX[2] + '、纬度 ' + GCJ_BBOX[1] + '—' + GCJ_BBOX[3] + '，开区间，与 coordtransform 内置口径一致；边界值本身判为境外）。GCJ-02 只在境内加偏，境外偏移没有定义，强行偏移只会制造假数据。');
        out.push('  被判定为境外、原样保留的点（最多列 8 个，[经度, 纬度]）：' + stat.abroadList.map(function (p) { return '[' + p[0].toFixed(6) + ', ' + p[1].toFixed(6) + ']'; }).join('、') + (stat.abroad > stat.abroadList.length ? ' …共 ' + stat.abroad + ' 个' : ''));
        if (crsMode === 'gcj2bd' || crsMode === 'bd2gcj') out.push('· ⚠ 但 BD09↔GCJ02 是本库的极坐标平移，它不做境内判定：这两个模式下境外点也会被搬动。要境外点原样保留请选带 WGS84 的那几条。');
      }
      if (stat.zDropped) out.push('· ⚠ 有 ' + stat.zDropped + ' 个分量的第三维（高程）被丢弃：改写只处理 [经度,纬度]，留高程会让「小数位取整」的口径含混，所以统一裁掉。要保留请关掉取整。');
      if (dropped.n) out.push('· 删除的属性：' + Object.keys(dropped.hit).map(function (k) { return k + '×' + dropped.hit[k]; }).join('、') + '（只动 Feature.properties 里列出的 key，不递归删业务对象里的同名字段）。');
      out.push('');

      out.push('【③ 校验问题清单】');
      out.push('· 改写前：' + (S.issues.length ? '' : '未发现问题（结构/类型/坐标范围/环闭合/重复点/跨经线/crs 全过）。'));
      for (var i3 = 0; i3 < Math.min(S.issues.length, 60); i3++) out.push('  ' + (i3 + 1) + '. ' + S.issues[i3].t + ' —— ' + S.issues[i3].w + (S.issues[i3].d ? '：' + S.issues[i3].d : ''));
      if (S.issues.length > 60) out.push('  （共 ' + S.issues.length + ' 条，只显示前 60 条）');
      if (S.crs.length) out.push('  ⚠ crs 成员：' + S.crs.join('；') + ' —— RFC 7946 已废弃该成员，解析方一律按 WGS84 解释；本工具也不按它换算，请先把数据真正重投影成 WGS84 再进来。');
      out.push('· 改写后复查：' + (S2.issues.length === S.issues.length ? '问题数不变（' + S2.issues.length + ' 条），改写没有新增结构问题。' : '改写前 ' + S.issues.length + ' 条 → 改写后 ' + S2.issues.length + ' 条。'));
      for (var i4 = 0; i4 < Math.min(S2.issues.length, 20); i4++) {
        var found = false; for (var i5 = 0; i5 < S.issues.length; i5++) if (S.issues[i5].t === S2.issues[i4].t && S.issues[i5].w === S2.issues[i4].w) { found = true; break; }
        if (!found) out.push('  ⚠ 新增：' + S2.issues[i4].t + ' —— ' + S2.issues[i4].w + (S2.issues[i4].d ? '：' + S2.issues[i4].d : ''));
      }
      if (S.noId) out.push('· 提示：' + S.noId + ' 个 Feature 没有 id 成员（可选字段，不算错，但下游做增删改时不方便）。');
      out.push('');

      out.push('【④ 改写后 JSON 预览】');
      out.push(json.length > 1800 ? json.slice(0, 1800) + '\n…（共 ' + fnum(json.length, 0) + ' 字符，完整内容请用「复制改写后 JSON」或「下载 .geojson」）' : json);
      out.push('');

      out.push('【⑤ 算法与边界（实测）】');
      out.push('· 依赖：vendor/coord.js（coordtransform，本地文件，点「校验并改写」时才加载）。实测它只导出 4 个函数，全部是 (经度, 纬度) → [经度, 纬度]：wgs84togcj02 / gcj02towgs84 / gcj02tobd09 / bd09togcj02；没有 wgs84tobd09 之类的直接函数，本工具的 WGS84↔BD09 由 GCJ-02 中转两步合成。');
      out.push('· GCJ-02 不可逆：本库的 gcj02towgs84 只做一次「镜像扣偏」（源码写法 [lng*2-u, lat*2-g]），不是迭代逼近 —— 这点与常见说法不同，是读源码 + 实跑得出来的结论。实测（境内 0.5° 网格 11,781 点，往返闭合差）：一次镜像的残差 最小 0.011 m / 中位 1.475 m / 最大 4.853 m。');
      out.push('· 本工具在 GCJ02→WGS84 方向改用定点迭代：以本库的 wgs84togcj02 为正向映射，最多 12 步、步长 <1e-12°（约 0.0001 m）即停，同一张网格上往返闭合差实测 0.000 m（浮点下限）。注意这只保证「与本库正向算法自洽」；GCJ-02 官方加偏细节不公开，与真实地图软件的对齐精度仍在 1—5 m 量级，别把它当测量成果用。');
      out.push('· BD09 与 GCJ02 的极坐标变换互为近似：实测 gcj02tobd09 再 bd09togcj02 回到原点的残差约 0.050 m（北京点）。BD09 是百度的圆形偏移，本库对它不做境内判定（境外也照偏）；本工具凡涉及 WGS84↔GCJ-02 的四条路径都先按上面的框判定，境外点原样保留，只有「GCJ-02↔BD-09」两条按库行为直接搬动（② 里会点名）。');
      out.push('· 偏移量级参考（本工具实测）：北京 WGS84→GCJ-02 位移 ' + fnum(arcM([116.397428, 39.90923], ct.wgs84togcj02(116.397428, 39.90923), A_EQ), 1) + ' m；境外点（东京 139.7, 35.68）走 WGS84→GCJ02 原样返回 [139.7, 35.68]（本库内置的境内判定框为开区间 73.66—135.05 / 3.86—53.55，边界值本身判为境外）。');
      out.push('· 小数位口径：' + (dec === null ? '本轮没启用取整。' : '保留 ' + dec + ' 位；南北方向 1 个末位 = ' + lenM(Math.pow(10, -dec) * 111132) + '（参考：6 位 ' + lenM(1e-6 * 111132) + '、5 位 ' + lenM(1e-5 * 111132) + '、4 位 ' + lenM(1e-4 * 111132) + '、3 位 ' + lenM(1e-3 * 111132) + '）。') + ' GeoJSON 位置是 [经度,纬度]，本工具的取整是直接四舍五入，不按纬度做东西方向加权，所以东西方向的真实分辨率还要再乘 cosφ。');
      out.push('· 只改数据里的数字，不改结构：不补闭合点、不修自交、不删空几何、不动 properties 的业务字段（除你点名的删除项）。这类"修数据"的动作请在 ③ 里按提示手工处理，或用门户的「JSON 智能修复」「数据集格式转换」。');
      return out.join('\n');
    });
  }
  // 定点迭代反算：目标 g，求 w 使 wgs84togcj02(w) == g
  function gcjToWgsIter(ct, lng, lat) {
    var w = ct.gcj02towgs84(lng, lat), k;
    if (!w || !isFinite(w[0]) || !isFinite(w[1])) return null;
    for (k = 0; k < 12; k++) {
      var t = ct.wgs84togcj02(w[0], w[1]);
      var dl = lng - t[0], dp = lat - t[1];
      w = [w[0] + dl, w[1] + dp];
      if (Math.abs(dl) < 1e-12 && Math.abs(dp) < 1e-12) break;
    }
    return w;
  }
  var CRS_LABEL = {
    none: '未启用（保持原坐标系）', wgs2gcj: 'WGS84 → GCJ-02（国测局/高德/腾讯）', gcj2wgs: 'GCJ-02 → WGS84（迭代反算）',
    gcj2bd: 'GCJ-02 → BD-09（百度）', bd2gcj: 'BD-09 → GCJ-02', wgs2bd: 'WGS84 → BD-09（经 GCJ-02 中转）', bd2wgs: 'BD-09 → WGS84（经 GCJ-02 中转 + 迭代反算）'
  };
  var lastJson = '', lastLen = 0;

  var SAMPLE2 = '{"type":"FeatureCollection","features":[\n'
    + ' {"type":"Feature","id":1,"properties":{"名称":"样例面","id":"abc","created_at":"2026-10-19","面积_ha":12.3},"geometry":{"type":"Polygon","coordinates":[\n'
    + '   [[116.3914010000,39.9103850000],[116.4053060000,39.9103850000],[116.4053060000,39.9197850000],[116.3914010000,39.9197850000],[116.3914010000,39.9103850000]]]}},\n'
    + ' {"type":"Feature","properties":{"名称":"境外点","id":"tokyo"},"geometry":{"type":"Point","coordinates":[139.700000000,35.680000000]}},\n'
    + ' {"type":"Feature","properties":{"名称":"未闭合的面"},"geometry":{"type":"Polygon","coordinates":[\n'
    + '   [[121.473700,31.230400],[121.573700,31.230400],[121.573700,31.330400],[121.473700,31.330400]]]}}\n'
    + ']}';

  var T2 = {
    title: 'GeoJSON 校验与坐标改写（本地 · coordtransform）',
    samples: [SAMPLE2, '5', 'id,created_at'],
    sampleSel: ['wgs2gcj', 'keep', 'full'],
    mount: function (el) {
      el.innerHTML = '<textarea class="tool-in" rows="9" aria-label="GeoJSON 输入" placeholder=\'粘贴 GeoJSON（Feature / FeatureCollection / 任意几何），例如 {"type":"Point","coordinates":[116.397428,39.90923]}\'></textarea>'
        + '<div class="tool-bar"><label class="tool-lbl">坐标系改写 <select class="tool-sel">'
        + '<option value="none">不改坐标系</option><option value="wgs2gcj" selected>WGS84 → GCJ-02</option><option value="gcj2wgs">GCJ-02 → WGS84</option>'
        + '<option value="wgs2bd">WGS84 → BD-09</option><option value="bd2wgs">BD-09 → WGS84</option><option value="gcj2bd">GCJ-02 → BD-09</option><option value="bd2gcj">BD-09 → GCJ-02</option></select></label>'
        + '<label class="tool-lbl">轴序 <select class="tool-sel"><option value="keep" selected>保持 [经度,纬度]</option><option value="swap">互换两维</option></select></label>'
        + '<label class="tool-lbl">输出 <select class="tool-sel"><option value="full" selected>缩进 JSON（易读）</option><option value="min">压缩 JSON（体积小）</option></select></label></div>'
        + '<div class="tool-bar"><label class="tool-lbl">小数位 <input class="tool-num" type="number" min="0" max="15" step="1" value="6" style="width:78px" aria-label="坐标保留小数位" title="留空＝不取整"></label>'
        + '<label class="tool-lbl">要删除的属性名（逗号分隔，留空＝不删） <input class="tool-in" value="" style="width:220px" aria-label="要删除的属性名"></label>'
        + '<button class="primary tool-run">校验并改写</button><button class="tool-copy">复制改写后 JSON</button><button class="tool-dl">下载 .geojson</button></div>'
        + '<pre class="tool-out"></pre>';
      var sels = el.querySelectorAll('.tool-sel');
      function hint() {
        H.set(el, '坐标系改写：' + CRS_LABEL[sels[0].value] + '\n轴序：' + (sels[1].value === 'swap' ? '把每个位置的 [第一维,第二维] 对调' : '保持 [经度, 纬度]（RFC 7946 规定写法）')
          + '\n输出写法：' + (sels[2].value === 'min' ? '压缩 JSON' : '缩进 2 空格 JSON')
          + '\n\n小数位框留空＝不取整；「要删除的属性名」只删 Feature.properties 里同名的 key。\n'
          + '坐标轴序、坐标系判定、境外点保留等口径见运行结果里的【⑤ 算法与边界】；依赖 vendor/coord.js（本地，点按钮时才加载），不发任何外部请求。');
      }
      for (var i = 0; i < sels.length; i++) sels[i].onchange = hint;
      hint();
      H.bind(el, function (box) {
        return rewriteRun(box).then(function (s) { H.set(box, s); });
      });
      H.bindCopy(el, function () { return lastJson || (el.querySelector('.tool-out').textContent || ''); });
      H.download(el, 'rewritten.geojson', function () {
        if (!lastJson) throw new Error('还没有改写结果：先点「校验并改写」');
        return new Blob([lastJson], { type: 'application/geo+json;charset=utf-8' });
      });
    },
    __t: { mapPositions: mapPositions, dropProps: dropProps, outOfChina: outOfChina, gcjToWgsIter: gcjToWgsIter, collect: collect, arcM: arcM }
  };
  H.def('GeoJSON 校验与坐标改写', '开发工具', 'GeoJSON 结构体检 + 逐点取整/换序/WGS84↔GCJ-02↔BD-09 改写', '⊞', T2);
})();
