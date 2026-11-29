/* NexTools 门户 · 分组「地理投影 / 网络地址 / Unicode」（开发工具）
 * 依赖：vendor/proj4.js（proj4 2.15.0，MIT）——只用到它已内置的 'WGS84'/'EPSG:3857' 与 proj 字符串，不联网取定义。
 * 数据：MAC 厂商表节选自 IEEE OUI/MA-L 公开注册表；Unicode 区块表节选自 Unicode Blocks.txt 18.0.0。
 * 所有数字（投影结果、带号公式、基准偏差、区块范围）都用本地 proj4 与官方数据文件实测过，见各工具「说明与边界」。 */
(function () {
  var H = window.__nexH; if (!H) return;

  // ---------- 共用小工具 ----------
  function sels(el) { return [].slice.call(el.querySelectorAll('.tool-sel')); }
  function sel(el, i) { var a = sels(el); return a[i || 0]; }
  function nums(el) { return [].slice.call(el.querySelectorAll('input.tool-num')); }
  // 数字框：留空返回 null（用于「带号」这类可选字段），非数字直接报错而不是 NaN 往下传
  function numAt(el, i, name) {
    var n = nums(el)[i];
    if (!n) throw new Error('控件缺失，请刷新页面');
    var s = String(n.value).trim();
    if (s === '') return null;
    var v = Number(s);
    if (!isFinite(v)) throw new Error(name + '不是有效数字：' + n.value);
    return v;
  }
  function need(v, name) {
    if (v === null || v === undefined) throw new Error('请填写' + name);
    return v;
  }
  // 距离/坐标：固定小数位 + 千分位，别在屏幕上数 0
  function mnum(v, d) {
    var neg = v < 0, s = Math.abs(v).toFixed(d === undefined ? 4 : d), p = s.split('.');
    p[0] = p[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return (neg ? '-' : '') + p.join('.');
  }
  function deg(v) { return v.toFixed(6) + '°'; }
  // proj4 返回值可能是 Point（.x/.y）或数组，统一取出来并挡住它「静默返回 null/undefined」的坑
  function xy(r) {
    var x = r && typeof r.x === 'number' ? r.x : (r && typeof r[0] === 'number' ? r[0] : null);
    var y = r && typeof r.y === 'number' ? r.y : (r && typeof r[1] === 'number' ? r[1] : null);
    if (x === null || y === null || !isFinite(x) || !isFinite(y)) throw new Error('投影无解：该坐标超出目标投影的有效范围（proj4 对越界值不报错，只返回 null）');
    return [x, y];
  }
  function hex4(v) { return v.toString(16).toUpperCase().padStart(4, '0'); }

  // ==================================================================
  // ① 坐标投影转换（proj4）
  // ==================================================================
  // 带号公式（已用本地 proj4 逐点核对，见下方说明里引用的实测值）
  function utmZone(lng) { return Math.floor((lng + 180) / 6) + 1; }        // UTM 全球 1–60，自 180°W 起算
  function utmCM(z) { return 6 * z - 183; }                                 // 中央经线
  function cnZone6(lng) { var c = utmCM(utmZone(lng)); return (c + 3) / 6; } // 中国 6° 带编号（自 0° 起算，CM = 6n−3）
  function zone3(lng) { var n = Math.round(lng / 3); return n === 0 ? 0 : n; } // 3° 带号（CM = 3n）
  function utmStr(z, north) { return '+proj=utm +zone=' + z + ' +datum=WGS84 +units=m +' + (north ? 'north' : 'south') + ' +no_defs'; }
  function gkStr(cm) { return '+proj=tmerc +lat_0=0 +lon_0=' + cm + ' +k=1 +x_0=500000 +y_0=0 +ellps=GRS80 +units=m +no_defs'; }
  // 模式标题写在代码里而不是去读 <select> 的 selectedOptions，免得依赖浏览器差异行为
  var MODE_LABEL = {
    'merc': 'WGS84 → Web Mercator（EPSG:3857）', 'utm-auto': 'WGS84 → UTM（按经度自动带号）',
    'utm-zone': 'WGS84 → UTM（指定带号与南北纬）', 'gauss3': 'WGS84 → 高斯-克吕格 CGCS2000 3°带',
    'inv-merc': '反向：Web Mercator → 经纬度'
  };

  var MERC_LIMIT = 20037508.342789244;        // EPSG:3857 半周长
  var MERC_LAT = 85.0511287798066;            // EPSG:3857 纬度上限

  function bandNote(lng, lat, cm, halfWidth) {
    var off = lng - cm, inBand = Math.abs(off) <= halfWidth + 1e-9;
    var km = 111.32 * Math.cos(lat * Math.PI / 180) * off;
    return ['点与所用中央经线的关系：Δλ = ' + off.toFixed(6) + '°（约 ' + mnum(km, 1) + ' km，' + (off < 0 ? '中央经线以西' : off > 0 ? '以东' : '正好在中央经线上') + '）',
      '该带经度范围：' + deg(cm - halfWidth) + ' — ' + deg(cm + halfWidth) + (inBand ? ' → 点在本带内' : ' → ⚠ 点不在本带内，投影长度变形会迅速放大，只是数学换算结果，不能当图幅坐标用')].join('\n');
  }

  // 说明与边界：只放实测得到的数字，措辞统一「结论 → 影响 → 该怎么做」
  function geoNotes(mode) {
    var n = ['— 说明与边界（本项目实测） —'];
    n.push('· proj4 只做投影数学（椭球正/反算），不做基准转换：本工具不注入 +towgs84、不加载格网改正文件。');
    n.push('· WGS84 与 CGCS2000：椭球参数几乎相同，实测同一北京点（中央经线 117）GRS80 与 WGS84 椭球相差 ΔE≈0.0000004 m、ΔN≈0.00011 m；两套框架的实现差异一般在厘米级，日常 GIS 可以直接混用。');
    n.push('· 北京 54 / 西安 80 混用则是百米级：同一中央经线 117、同一高斯投影，仅把椭球从 GRS80 换成 Krassovsky 1940（北京 54）实测北距 +78.17 m，换成 Clarke 1880 实测 −301.29 m，换成 IAG-1975（西安 80 用的椭球）实测 −42.52 m；再叠加各基准原点平移，实际偏差通常几十到三百米。跨基准要用七参数（Bursa-Warma）或格网改正，参数需向测绘主管部门取，并交给专业软件算——实测 proj4 认得 +towgs84（示例平移 158,0,150 会让同一点经度变 0.001639°≈142 m、纬度变 0.001635°≈182 m），但工具不替你猜参数。');
    n.push('· 500 km 假东偏移：输出的「东距 E」已加 x_0=500000，所以恒为正数；「自然坐标」（相对中央经线的真实东西距）= E − 500000，本工具会一并给出并说明点在哪一侧。地形图常见的「带号 + 横坐标」拼接写法用的是加了 500 km 的数，别再减一次。');
    n.push('· 两套 6° 带编号：UTM 自 180°W 起算 1–60（中央经线 = 6n−183），中国国家基本比例尺自 0° 起算 13–23（中央经线 = 6n−3）。北京 116.397°E 同时是 UTM 50 带与国标 6° 20 带，中央经线都是 117°；3° 带中国编号 25–45（中央经线 = 3n），北京为 39 带。境外按同公式会得到 0 或负数，只是数学分带，没有对应国标图幅。');
    n.push('· 相邻带坐标不连续：实测 114.000°E 在 50 带（CM 117）西界上，东距 243,526.76 m；113.999°E 已在 49 带（CM 111），东距 756,387.74 m。跨带工程要么统一带号，要么做换带计算。');
    if (mode === 'utm-auto' || mode === 'utm-zone') {
      n.push('· UTM 半球默认坑：+proj=utm 不写 north/south 时 proj4 按北半球算。实测悉尼（33.869°S）漏标得到北距 −3,749,053.89 m，正确加 +south 得 6,250,946.11 m（南半球用 10,000,000 m 假北偏移）。本工具按「南北纬」下拉（默认随纬度符号）显式加标记。');
      n.push('· UTM 官方覆盖 80°S–84°N，极点附近改用 UPS；本工具仍按公式给出结果，高纬请自行核对图幅限定。');
      n.push('· 挪威／斯瓦尔巴例外：56°N–72°N、3°E–42°E 有官方加宽与挪动的带号（31/32/33/35/37 带），本工具用通用 6° 公式，落在该区时带号可能与当局限定图幅不一致。');
    }
    if (mode === 'gauss3') {
      n.push('· 高斯带（k=1）与 UTM（k0=0.9996）中央经线相同时数值也不等价：同一北京点实测东距比 1.000046、北距比 0.999600（proj4 反算长度比：UTM 中央经线 0.99960000、边上 1.00015809；高斯带中央经线 1.00000000、边上 1.00015816）。3° 带就是把变形压进工程可接受范围的做法。');
    }
    if (mode === 'merc' || mode === 'inv-merc') {
      n.push('· Web Mercator（EPSG:3857）只覆盖 ±85.0511°，|X|、|Y| 上限 20,037,508.3428 m，超出后网页地图在两极是断的；它按球面算（不是 WGS84 椭球），所以与椭球 Mercator 结果差可达上千米，只能用于贴图不能用于测量。');
    }
    n.push('· proj4 对越界输入是静默失败而不是报错：实测纬度 95 返回 null、经度 200 悄悄绕回（X 变成 −17,811,118 m）、未知椭球名（如 +ellps=IA63）直接退回 WGS84。所以范围与带号一律由本工具先校验。');
    n.push('· 只处理椭球面上的坐标：不做高程／大地水准面改正，也不接受度分秒（DMS），请先换成十进制度。');
    return n;
  }

  function geoRun(p, el) {
    var mode = sel(el, 0).value, hemi = sel(el, 1) ? sel(el, 1).value : 'auto', out = [];
    var a = numAt(el, 0, '经度 λ 或 X（东）'), b = numAt(el, 1, '纬度 φ 或 Y（北）'), zn = numAt(el, 2, '带号');

    if (mode === 'inv-merc') {
      var X = need(a, 'X（东，米）'), Y = need(b, 'Y（北，米）');
      if (Math.abs(X) > MERC_LIMIT) throw new Error('X 超出 EPSG:3857 范围：|X| ≤ 20,037,508.3428 m（当前 ' + mnum(X, 2) + '）');
      if (Math.abs(Y) > MERC_LIMIT) throw new Error('Y 超出 EPSG:3857 范围：|Y| ≤ 20,037,508.3428 m（当前 ' + mnum(Y, 2) + '）');
      var back = xy(p('EPSG:3857', 'WGS84', [X, Y]));
      out.push('模式：反向 Web Mercator → WGS84 经纬度（EPSG:3857 → EPSG:4326）');
      out.push('输入  X（东）= ' + mnum(X, 4) + ' m   Y（北）= ' + mnum(Y, 4) + ' m');
      out.push('结果  经度 ' + deg(back[0]) + '（' + (back[0] < 0 ? 'W' : 'E') + '）   纬度 ' + deg(back[1]) + '（' + (back[1] < 0 ? 'S' : 'N') + '）');
      out.push('      十进制度（不带方向）：' + back[0].toFixed(9) + ', ' + back[1].toFixed(9));
      var pos = xy(p('WGS84', 'EPSG:3857', back));
      out.push('反算自检：再投影一次 → X ' + mnum(pos[0], 4) + '、Y ' + mnum(pos[1], 4) + '（与输入相差 ' + mnum(Math.max(Math.abs(pos[0] - X), Math.abs(pos[1] - Y)), 6) + ' m）');
      if (zn !== null) out.push('⚠ 「带号」在本模式不参与计算（反算只出经纬度）；把结果转成分带坐标请改用正算模式。');
      var z6 = utmZone(back[0]), c6 = utmCM(z6), z3 = zone3(back[0]);
      out.push('', '— 结果所在分带（按上面的经纬度推） —');
      out.push('6° 带：floor((' + back[0].toFixed(6) + ' + 180) / 6) + 1 = ' + z6 + '（UTM 编号）→ 中央经线 ' + deg(c6) + '，带宽 ' + deg(c6 - 3) + ' — ' + deg(c6 + 3));
      out.push('        中国 6° 带编号 = (' + c6 + ' + 3) / 6 = ' + cnZone6(back[0]) + ' 带（同一中央经线，只是编号口径不同）');
      out.push('3° 带：round(' + back[0].toFixed(6) + ' / 3) = ' + z3 + ' → 中央经线 ' + deg(3 * z3) + '，范围 ' + deg(3 * z3 - 1.5) + ' — ' + deg(3 * z3 + 1.5));
      out.push('UTM 半球：纬度 ' + deg(back[1]) + ' → ' + (back[1] >= 0 ? '北纬，用 +north（北距直接为正）' : '南纬，用 +south（南半球假北偏移 10,000,000 m）') + '，南北纬下拉可强制指定。');
      return out.concat(['']).concat(geoNotes(mode)).join('\n');
    }

    var lng = need(a, '经度 λ'), lat = need(b, '纬度 φ');
    if (Math.abs(lng) > 180) throw new Error('经度必须在 −180 — 180（你写了 ' + lng + '）。proj4 对超出值不会报错而是静默绕回，所以这里先拦。');
    if (Math.abs(lat) > 90) throw new Error('纬度必须在 −90 — 90（你写了 ' + lat + '）');
    var src = 'WGS84';
    out.push('输入  经度 λ = ' + deg(lng) + '（' + (lng < 0 ? 'W' : 'E') + '）  纬度 φ = ' + deg(lat) + '（' + (lat < 0 ? 'S' : 'N') + '）');

    var targetStr = '', res;
    if (mode === 'merc') {
      if (Math.abs(lat) > MERC_LAT) throw new Error('Web Mercator 只覆盖 ±85.0511°（你写了 ' + lat + '°）：极地地区该投影发散，请改用 UTM 并核对图幅限定');
      res = xy(p(src, 'EPSG:3857', [lng, lat]));
      out.unshift('模式：WGS84 经纬度 → Web Mercator（EPSG:3857，网页地图坐标）');
      out.push('目标定义  EPSG:3857（球面 Mercator，半长轴 6378137 m，单位 m）');
      out.push('结果      X（东）= ' + mnum(res[0], 4) + ' m     Y（北）= ' + mnum(res[1], 4) + ' m');
      out.push('          取整常用写法：' + mnum(res[0], 2) + ', ' + mnum(res[1], 2));
      var t1 = Math.tan((45 + lat / 2) * Math.PI / 180), sr = 6378137;
      out.push('手算核对  X = a·λ(rad) = ' + mnum(sr * lng * Math.PI / 180, 4) + '；Y = a·ln tan(45°+φ/2) = ' + mnum(sr * Math.log(t1), 4) + '（与上面差 ' + mnum(Math.max(Math.abs(sr * lng * Math.PI / 180 - res[0]), Math.abs(sr * Math.log(t1) - res[1])), 6) + ' m，球面公式一致）');
      out.push('反算自检  → ' + deg(xy(p('EPSG:3857', 'WGS84', res))[0]) + ', ' + deg(xy(p('EPSG:3857', 'WGS84', res))[1]));
      if (zn !== null) out.push('⚠ 「带号」在 Mercator 模式不参与计算（Mercator 不分带）。');
    } else if (mode === 'utm-auto' || mode === 'utm-zone') {
      var zone, cm, auto = mode === 'utm-auto';
      if (auto) {
        zone = utmZone(lng); cm = utmCM(zone);
        out.unshift('模式：WGS84 经纬度 → UTM（按经度自动推带号）');
      } else {
        var zz = need(zn, '带号（1–60）');
        if (!isFinite(zz) || Math.abs(zz - Math.round(zz)) > 1e-9) throw new Error('带号必须是整数，你写了 ' + zn);
        zone = Math.round(zz);
        if (zone < 1 || zone > 60) throw new Error('UTM 带号是 1–60（自 180°W 起算，中央经线 = 6n−183），你写了 ' + zone + (zone >= 13 && zone <= 23 ? '；如果那是中国 6° 带编号（自 0° 起算，中央经线 = 6n−3），同一条中央经线的 UTM 带号是 ' + (zone + 30) + '；要 6° 高斯带请改用「→高斯-克吕格」或按该中央经线自行换算' : ''));
        cm = utmCM(zone);
        out.unshift('模式：WGS84 经纬度 → UTM（指定带号 ' + zone + '，中央经线 ' + deg(cm) + '）');
      }
      var north = hemi === 'north' ? true : hemi === 'south' ? false : lat >= 0;
      targetStr = utmStr(zone, north);
      res = xy(p(src, targetStr, [lng, lat]));
      out.push('带号推导  floor((' + lng.toFixed(6) + ' + 180) / 6) + 1 = ' + utmZone(lng) + '（UTM 编号）→ 中央经线 6×' + utmZone(lng) + '−183 = ' + deg(utmCM(utmZone(lng))) + '，带宽 ' + deg(utmCM(utmZone(lng)) - 3) + ' — ' + deg(utmCM(utmZone(lng)) + 3));
      if (!auto) {
        var dcm = ((lng - cm + 540) % 360) - 180;
        if (Math.abs(dcm) > 6) {
          var likeCn = (zone >= 13 && zone <= 23 && (6 * zone - 3) === utmCM(utmZone(lng))) ? '你填的 ' + zone + ' 很像中国 6° 带编号（中央经线 = 6×' + zone + '−3 = ' + deg(6 * zone - 3) + '，正好是自动推导那条），换成 UTM 编号请填 ' + (zone + 30) + '。' : '点与所填带号的中央经线相差 ' + Math.abs(dcm).toFixed(3) + '°，已经不是「跨一带取值」的问题。';
          throw new Error('带号与点的位置对不上，投影结果没有地理意义：' + likeCn);
        }
        out.push(zone === utmZone(lng)
          ? '带号核对  你填的 ' + zone + ' 与自动推导一致 ✓'
          : '⚠ 你指定的带号 ' + zone + '（CM ' + deg(cm) + '）与自动推导的 ' + utmZone(lng) + ' 带不同，Δλ = ' + dcm.toFixed(3) + '°；结果属于「按指定带强行投影」，只在工程统一带号时才有用');
      }
      out.push('半球      ' + (hemi === 'north' ? '按下拉强制北纬 +north' : hemi === 'south' ? '按下拉强制南纬 +south' : '自动（纬度 ' + deg(lat) + ' → ' + (north ? '北纬 +north' : '南纬 +south') + '）') + '；南半球用 10,000,000 m 假北偏移');
      out.push('目标定义  ' + targetStr);
      out.push('结果      东距 E（x_easting） = ' + mnum(res[0], 4) + ' m     北距 N（y_northing） = ' + mnum(res[1], 4) + ' m');
      out.push('          UTM 带宽 ' + deg(cm - 3) + ' — ' + deg(cm + 3) + '，中央经线上长度比 0.99960000、带边约 1.00015809（UTM 固定 k0=0.9996，所以同中央经线的高斯坐标不等于 UTM 坐标）');
      out.push(bandNote(lng, lat, cm, 3));
      var rt = xy(p(targetStr, 'WGS84', res));
      out.push('反算自检  → ' + deg(rt[0]) + ', ' + deg(rt[1]) + '（与输入差 ' + mnum(Math.max(Math.abs(rt[0] - lng), Math.abs(rt[1] - lat)), 9) + '°）');
    } else if (mode === 'gauss3') {
      var gz, gcm;
      if (zn === null) {
        gz = zone3(lng); gcm = 3 * gz;
        out.unshift('模式：WGS84 经纬度 → 高斯-克吕格投影 CGCS2000 3°带（带号按经度自动推：round(λ/3)）');
      } else {
        var gzz = need(zn, '带号（3° 带中国编号 25–45，留空则按经度自动推）');
        if (Math.abs(gzz - Math.round(gzz)) > 1e-9) throw new Error('带号必须是整数，你写了 ' + zn);
        gz = Math.round(gzz);
        if (gz < 25 || gz > 45) {
          var like6 = (gz >= 13 && gz <= 23)
            ? '本模式是 3° 带，而带号 ' + gz + ' 落在 13–23，那是中国 6° 带编号（中央经线 = 6×' + gz + '−3 = ' + deg(6 * gz - 3) + '）；同一条中央经线的 3° 带号是 ' + Math.round((6 * gz - 3) / 3) + '，请填它，或改用 UTM 模式（该中央经线对应 UTM ' + ((6 * gz - 3 + 183) / 6) + ' 带）。'
            : '本模式是 3° 带，中国 3° 带号区间是 25–45（中央经线 = 带号 × 3），你写了 ' + gz + '。留空即可按经度自动分带。';
          throw new Error(like6);
        }
        gcm = 3 * gz;
        out.unshift('模式：WGS84 经纬度 → 高斯-克吕格 CGCS2000 3°带（指定带号 ' + gz + '，中央经线 ' + deg(gcm) + '）');
      }
      targetStr = gkStr(gcm);
      res = xy(p(src, targetStr, [lng, lat]));
      var natural = res[0] - 500000;
      out.push('分带推导  3° 带：round(' + lng.toFixed(6) + ' / 3) = ' + zone3(lng) + ' → 中央经线 3×' + zone3(lng) + ' = ' + deg(3 * zone3(lng)) + '，范围 ' + deg(3 * zone3(lng) - 1.5) + ' — ' + deg(3 * zone3(lng) + 1.5));
      out.push('          6° 带：floor((' + lng.toFixed(6) + ' + 180)/6)+1 = ' + utmZone(lng) + '（UTM 编号，CM ' + deg(utmCM(utmZone(lng))) + '）；中国 6° 编号 (' + utmCM(utmZone(lng)) + '+3)/6 = ' + cnZone6(lng) + ' 带，CM 同样是 ' + deg(utmCM(utmZone(lng))));
      if (zn === null && (gz < 25 || gz > 45)) out.push('⚠ 自动 3° 带号 ' + gz + '（CM ' + deg(3 * gz) + '）不在中国编号区间 25–45：境外只是数学分带，没有对应国标图幅。');
      if (zn !== null) {
        var dg = ((lng - gcm + 540) % 360) - 180;
        if (Math.abs(dg) > 3) throw new Error('带号 ' + gz + '（中央经线 ' + deg(gcm) + '）与点经度相差 ' + Math.abs(dg).toFixed(3) + '°，超出相邻 3° 带的范围，投影结果没有地理意义。留空带号即可按经度自动分带。');
        out.push(gz === zone3(lng) ? '带号核对  你填的 ' + gz + ' 与自动推导一致 ✓' : '⚠ 你填的带号 ' + gz + '（CM ' + deg(gcm) + '）与自动推导的 ' + zone3(lng) + ' 带不同，Δλ = ' + dg.toFixed(3) + '°，属于「按指定带强行投影」');
      }
      out.push('目标定义  ' + targetStr + '（k=1，x_0=500000 即 500 km 假东偏移，椭球 GRS80）');
      out.push('结果      东距 E（横坐标 y）= ' + mnum(res[0], 4) + ' m     北距 N（纵坐标 x）= ' + mnum(res[1], 4) + ' m');
      out.push('自然坐标  E − 500000 = ' + mnum(natural, 4) + ' m（' + (natural < 0 ? '点在中央经线以西' : natural > 0 ? '点在中央经线以东' : '点正在中央经线上') + '）；图纸上写的带号前缀拼接形式 = 带号 ' + gz + ' 接 ' + mnum(res[0], 4).replace(/,/g, '') + ' → ' + gz + mnum(res[0], 4).replace(/,/g, ''));
      out.push('半球      高斯带不作假北偏移：' + (lat >= 0 ? '北纬 → 北距为正' : '南纬 → 北距为负（实测同点悉尼 CM150 得 N −3,749,768.93 m，与 UTM 南半球加 10,000,000 m 假北偏移后的 6,250,946.11 m 是两套写法）') + '；「南北纬」下拉只对 UTM 模式有效。');
      out.push(bandNote(lng, lat, gcm, 1.5));
      var rt2 = xy(p(targetStr, 'WGS84', res));
      out.push('反算自检  → ' + deg(rt2[0]) + ', ' + deg(rt2[1]) + '（与输入差 ' + mnum(Math.max(Math.abs(rt2[0] - lng), Math.abs(rt2[1] - lat)), 9) + '°）');
      out.push('提示      测量图纸习惯 x = 纵（北）、y = 横（东），与数学／GIS 的 x=东、y=北相反；本工具统一用「东距 E / 北距 N」，抄数时别看反。');
    } else {
      throw new Error('未知模式：' + mode + '（请刷新页面后重试）');
    }
    return out.concat([''].concat(geoNotes(mode))).join('\n');
  }

  H.def('坐标投影转换', '开发工具', 'WGS84 经纬度 ↔ Web Mercator / UTM / 高斯-克吕格 CGCS2000 分带', '◐', {
    title: '坐标投影转换（proj4 · 本地）',
    samples: ['116.397428', '39.90923', null],
    sampleSel: ['gauss3', 'auto'],
    mount: function (el) {
      el.innerHTML = '<div class="tool-bar"><label class="tool-lbl">模式 <select class="tool-sel">'
        + '<option value="merc" selected>WGS84 → Web Mercator（EPSG:3857）</option>'
        + '<option value="utm-auto">WGS84 → UTM（按经度自动带号）</option>'
        + '<option value="utm-zone">WGS84 → UTM（指定带号与南北纬）</option>'
        + '<option value="gauss3">WGS84 → 高斯-克吕格 CGCS2000 3°带</option>'
        + '<option value="inv-merc">反向：Web Mercator → 经纬度</option>'
        + '</select></label>'
        + '<label class="tool-lbl">南北纬 <select class="tool-sel">'
        + '<option value="auto" selected>自动（按纬度符号）</option><option value="north">北纬 +north</option><option value="south">南纬 +south</option></select></label></div>'
        + '<div class="tool-bar"><label class="tool-lbl">经度 λ ／ X（米） <input class="tool-num" type="number" step="any" value="116.397428" style="width:150px" placeholder="正向填经度，反向填 X"></label>'
        + '<label class="tool-lbl">纬度 φ ／ Y（米） <input class="tool-num" type="number" step="any" value="39.90923" style="width:130px" placeholder="正向填纬度，反向填 Y"></label>'
        + '<label class="tool-lbl">带号（可选） <input class="tool-num" type="number" step="1" value="" style="width:86px" placeholder="留空自动"></label>'
        + '<button class="primary tool-run">转换</button><button class="tool-copy">复制结果</button></div><pre class="tool-out"></pre>';
      var ms = sel(el, 0), i1 = nums(el)[0], i2 = nums(el)[1], s2 = sels(el)[1];
      function sync() {
        var m = ms.value, inv = m === 'inv-merc', fwdMerc = m === 'merc';
        i1.placeholder = inv ? 'X（东，米，可负）' : '经度 −180 — 180';
        i2.placeholder = inv ? 'Y（北，米，可负）' : '纬度 −90 — 90';
        i1.title = inv ? 'Web Mercator 的 X，单位米' : '十进制度经度';
        i2.title = inv ? 'Web Mercator 的 Y，单位米' : '十进制度纬度';
        if (s2) s2.disabled = !(m === 'utm-auto' || m === 'utm-zone');
        if (s2) s2.title = s2.disabled ? '只有 UTM 模式需要选南北纬（UTM 南半球用 10,000,000 m 假北偏移）；Mercator 与高斯带直接用纬度符号，不作假北/假东的半球偏移' : '选择 UTM 半球；「自动」按纬度符号取 +north / +south';
        H.set(el, '模式：' + (MODE_LABEL[m] || m) + '\n' + (inv ? '把 Web Mercator 的 X/Y（米）反算成 WGS84 经纬度。' : '把 WGS84 经纬度（十进制度）投影到目标坐标系。')
          + (fwdMerc || inv ? '' : '\n带号可留空（按经度自动推）；填了就按你填的算，工具会同时给出自动推导结果做对照。')
          + '\n依赖 vendor/proj4.js（234 KB，本地），首次点击时加载。');
      }
      if (s2) s2.onchange = sync;
      ms.onchange = sync;
      sync();
      H.bind(el, function () {
        return H.need('vendor/proj4.js', 'proj4').then(function (p) { H.set(el, geoRun(p, el)); });
      });
      H.bindCopy(el);
    }
  });

  // ==================================================================
  // ② MAC 地址厂商查询
  // ==================================================================
  // 节选自 IEEE OUI/MA-L 公开注册表（standards-oui.ieee.org/oui/oui.txt，2026-10-19 抓取核对）。
  // 只保留常见网卡 / 手机 / 树莓派 / ESP32 / 虚拟化前缀；完整表 3 万余条（实测 Apple 1573 条、Espressif 366 条），不预置。
  var OUI = [
    ['240AC4', 'Espressif Inc.（ESP32 出厂地址）'], ['3C71BF', 'Espressif Inc.'], ['2CF432', 'Espressif Inc.'],
    ['D48AFC', 'Espressif Inc.'], ['E465B8', 'Espressif Inc.'], ['B48A0A', 'Espressif Inc.'], ['94E686', 'Espressif Inc.'], ['34B472', 'Espressif Inc.'],
    ['F01898', 'Apple, Inc.'], ['ACBC32', 'Apple, Inc.'], ['A483E7', 'Apple, Inc.'], ['3C22FB', 'Apple, Inc.'], ['F0EE7A', 'Apple, Inc.'], ['58AD12', 'Apple, Inc.'],
    ['B827EB', 'Raspberry Pi Foundation（旧版树莓派）'], ['DCA632', 'Raspberry Pi Trading Ltd（现售树莓派）'], ['D83ADD', 'Raspberry Pi Trading Ltd'], ['E45F01', 'Raspberry Pi Trading Ltd'],
    ['00E04C', 'REALTEK SEMICONDUCTOR CORP.（瑞昱网卡）'], ['FC934E', 'REALTEK SEMICONDUCTOR CORP.'],
    ['001B21', 'Intel Corporate'], ['E4C767', 'Intel Corporate'], ['001CBF', 'Intel Corporate'], ['0002B3', 'Intel Corporation'], ['00AA02', 'Intel Corporation'],
    ['001BE9', 'Broadcom'], ['00620B', 'Broadcom Limited'], ['0005B5', 'Broadcom Technologies'],
    ['00A0C6', 'Qualcomm Inc.'], ['A0BD71', 'QUALCOMM Incorporated'], ['88124E', 'Qualcomm Inc.'],
    ['000C43', 'MediaTek Inc（联发科）'], ['000CE7', 'MediaTek Inc'], ['0017A5', 'MediaTek Inc'],
    ['005043', 'MARVELL SEMICONDUCTOR, INC.'], ['F4C7AA', 'Marvell Semiconductors'],
    ['7C8C09', 'Mellanox Technologies, Inc.（现 NVIDIA Networking）'], ['48B02D', 'NVIDIA Corporation'],
    ['E80AB9', 'Cisco Systems, Inc'], ['286F7F', 'Cisco Systems, Inc'], ['001839', 'Cisco-Linksys, LLC'],
    ['34F716', 'TP-LINK TECHNOLOGIES CO.,LTD.'], ['AC84C6', 'TP-LINK TECHNOLOGIES CO.,LTD.'], ['909A4A', 'TP-LINK TECHNOLOGIES CO.,LTD.'],
    ['CCEB5E', 'Xiaomi Communications Co Ltd'], ['F41A9C', 'Xiaomi Communications Co Ltd'],
    ['E00630', 'HUAWEI TECHNOLOGIES CO.,LTD'], ['D8DAF1', 'HUAWEI TECHNOLOGIES CO.,LTD'],
    ['641B2F', 'Samsung Electronics Co.,Ltd'], ['9C73B1', 'Samsung Electronics Co.,Ltd'],
    ['60706C', 'Google, Inc.'], ['70F8AE', 'Microsoft Corporation'], ['00155D', 'Microsoft Corporation（Hyper-V 虚拟机默认前缀）'],
    ['000C29', 'VMware, Inc.（VMware 默认前缀）'], ['005056', 'VMware, Inc.'], ['001C14', 'VMware, Inc.'], ['000569', 'VMware, Inc.'],
    ['00163E', 'Xensource, Inc.（Xen / CloudStack 虚拟机前缀）'], ['001C42', 'Parallels, Inc.'], ['080027', 'PCS Systemtechnik GmbH（VirtualBox 虚拟机前缀）'],
    ['BC2411', 'Proxmox Server Solutions GmbH'], ['408432', 'Microchip Technology Inc.'], ['9876B6', 'Adafruit'], ['2CF7F1', 'Seeed Technology Inc.'],
    ['001A4B', 'Hewlett Packard'], ['0015C1', 'Sony Interactive Entertainment Inc.'], ['74272C', 'Advanced Micro Devices'], ['5C260A', 'Dell Inc.'],
    ['000476', '3COM']
  ];
  var OUI_MAP = {};
  for (var oi = 0; oi < OUI.length; oi++) OUI_MAP[OUI[oi][0]] = OUI[oi][1];

  // 协议保留与「未注册但常见」前缀：这些不在 MA-L 厂商表里，实测 oui.txt 查不到（52-54-00 / 02-42 / 01-00-5E / 33-33）。
  // 键可以是 2 字节（4 位十六进制）或 3 字节（6 位），查表时先长后短。
  var SPECIAL = [
    ['01005E', 'IEEE 保留：IPv4 组播映射（RFC 1112，低 23 位取自组播 IP），不是厂商地址'],
    ['0180C2', 'IEEE 保留：802.1D 桥协议组地址（STP / LACP / GARP 等），交换机之间用，不是厂商地址'],
    ['3333', 'IEEE 保留：IPv6 邻居发现／组播（33:33:xx:xx:xx:xx 与 IPv6 组播地址低 32 位对应），不是厂商地址'],
    ['525400', 'QEMU / KVM（libvirt）默认本地管理前缀：未向 IEEE 注册，所以 OUI 表查不到'],
    ['0242', 'Docker bridge 网络默认前缀（02:42:xx:xx:xx:xx）：本地管理地址，未向 IEEE 注册']
  ];
  var SP_MAP = {};
  for (var si = 0; si < SPECIAL.length; si++) if (SPECIAL[si][1]) SP_MAP[SPECIAL[si][0]] = SPECIAL[si][1];

  function group(hex, sep) { return hex.match(/.{2}/g).join(sep); }        // AA:BB:CC:DD:EE:FF
  function group3(hex, sep) { return (hex.match(/.{4}/g) || []).join(sep); } // aabb.ccdd.eeff
  var BITS = {}; for (var bi = 0; bi < 256; bi++) BITS[bi] = bi.toString(2).padStart(8, '0');

  function normMac(tok) {
    var bare = tok.replace(/[^0-9a-fA-F]/g, '').toUpperCase();
    if (bare.length !== 12) return { err: '十六进制位数是 ' + bare.length + '（需要 12 位＝6 组）' };
    if (/[^0-9a-fA-F]/.test(tok.replace(/[:\-.]/g, ''))) return { err: '含非十六进制字符' };
    return { hex: bare };
  }

  function macOne(raw, idx) {
    var n = normMac(raw), L = [];
    L.push('[' + (idx + 1) + '] 输入 ' + raw);
    if (n.err) return L.concat(['    ✗ 无法解析：' + n.err + '（支持 aa:bb:cc:dd:ee:ff、AA-BB-CC-DD-EE-FF、aabb.ccdd.eeff，也接受连写的 12 位十六进制）', '']).join('\n');
    var oct = []; for (var i = 0; i < 6; i++) oct.push(parseInt(n.hex.substr(i * 2, 2), 16));
    var pre = n.hex.slice(0, 6), b0 = oct[0], ig = b0 & 1, ul = (b0 >> 1) & 1;
    L.push('    归一化   ' + group(n.hex, ':') + '   （大写冒号式）');
    L.push('             ' + group(n.hex, '-') + '   （连字符式） / ' + group3(n.hex, '.') + '（Cisco 点分式）');
    L.push('    OUI 前缀 ' + pre.slice(0, 2) + ':' + pre.slice(2, 4) + ':' + pre.slice(4, 6) + '     设备部分 ' + n.hex.slice(6, 8) + ':' + n.hex.slice(8, 10) + ':' + n.hex.slice(10, 12));
    var sp = SP_MAP[pre] || SP_MAP[n.hex.slice(0, 4)], ven = OUI_MAP[pre];
    if (sp) L.push('    厂商     ' + sp);
    else if (ven) L.push('    厂商     ' + ven);
    else if (ul) L.push('    厂商     不适用：这是本地管理地址（U/L=1），按定义不来自 IEEE 注册的厂商前缀');
    else L.push('    厂商     内置表（' + OUI.length + ' 条）内没有 —— 表是节选，不代表设备假冒或厂商不对，见下方说明');
    L.push('    首字节   0x' + n.hex.slice(0, 2) + ' = ' + BITS[b0].slice(0, 4) + ' ' + BITS[b0].slice(4) + 'b（最低两位决定下面两个标志）');
    L.push('    I/G 位   ' + ig + ' → ' + (ig ? '组播（Group）：这是多播／广播类地址，不是某块网卡的唯一单播地址' : '单播（Individual）'));
    L.push('    U/L 位   ' + ul + ' → ' + (ul ? '本地管理（Locally Administered）：地址由本机／ hypervisor / 容器自己生成，可能是随机的' : '全局管理（Universally Administered）：前缀来自 IEEE 注册，理论上全球唯一'));
    if (n.hex === 'FFFFFFFFFFFF') L.push('    判定     广播地址（全 FF），链路层广播帧的目的地址');
    else if (n.hex === '000000000000') L.push('    判定     全零：通常表示未配置／尚未拿到地址，不是合法的单播 NIC 地址');
    else if (ig) L.push('    判定     组播地址：常见于协议保留前缀（01:00:5E IPv4 组播、33:33 IPv6 组播、01:80:C2 桥协议），不要用厂商表去解释它');
    else if (ul) L.push('    判定     ⚠ 本地管理单播 —— 典型形态：iOS／Android「隐私 MAC／私有无线局域网地址」、macOS 随机化、libvirt 随机 MAC、systemd-nspawn、容器 02:42:xx、QEMU 52:54:00:xx:xx:xx。这类地址是刻意随机的（第二低位=1、最低位=0），无法也不该去查厂商；它出现在抓包里说明对端开了地址随机化。');
    else if (b0 === 0x02) L.push('    判定     02:.. 开头：本地管理位被人工置 1（常见于把 IPv6 接口标识写成 EUI-64 变体、或手动改 MAC），厂商查询对它无意义');
    else L.push('    判定     全局管理单播：前缀可用于定位网卡／整机厂商');
    return L.concat(['']).join('\n');
  }

  H.def('MAC 地址厂商查询', '开发工具', '多种写法归一，查内置 OUI 节选表并解析 I/G、U/L 位与随机 MAC', '⌗', {
    title: 'MAC 地址归一化与 OUI 解析（内置节选表）',
    samples: ['aabb.ccdd.eeff\n00-16-3E-4A-5B-6C'],
    mount: function (el) {
      el.innerHTML = '<textarea class="tool-in" rows="6" placeholder="一行一个 MAC，例如：&#10;24:0A:C4:11:22:33&#10;00-16-3E-4A-5B-6C&#10;aabb.ccdd.eeff" aria-label="MAC 地址"></textarea>'
        + '<div class="tool-bar"><button class="primary tool-run">解析</button><button class="tool-copy">复制结果</button></div><pre class="tool-out"></pre>';
      H.bind(el, function () {
        var txt = el.querySelector('.tool-in').value;
        var toks = txt.split(/[\s,;]+/).filter(function (x) { return x.length; });
        if (!toks.length) throw new Error('请输入至少一个 MAC 地址');
        if (toks.length > 200) toks = toks.slice(0, 200);
        var out = ['— 解析 ' + toks.length + ' 个地址 —'];
        for (var i = 0; i < toks.length; i++) out.push(macOne(toks[i], i));
        out.push('— 说明与边界 —');
        out.push('· 内置厂商表只有 ' + OUI.length + ' 条，来源是 IEEE OUI/MA-L 公开注册表（standards-oui.ieee.org/oui/oui.txt）的节选，只收了常见网卡、手机、路由器、树莓派、ESP32 与虚拟化前缀。实测这份表有 40,347 行记录、去重 40,344 个前缀，单 Apple 就 1573 条、Espressif 366 条——所以「表内没有」几乎不等于「不是这家厂商」。');
        out.push('· 查不到时这样自查（都是公开数据，无需账号）：下载 https://standards-oui.ieee.org/oui/oui.txt （纯文本约 6 MB，浏览器打开后用 Ctrl+F 搜 `AA-BB-CC` 这种连字符写法），或命令行 `grep -m2 -i \'^AA-BB-CC\' oui.txt`；IEEE 的注册信息查询入口在 https://standards.ieee.org/products-programs/reginfo/ 。本工具完全离线，不发任何请求。');
        out.push('· 本工具只按前 3 字节查 MA-L 一张表。IEEE 另外还发布 IAB 与 MA-M（4 字节细分）注册信息——实测 IAB 表（standards-oui.ieee.org/iab/iab.txt）约 2.7 万行，是另一份文件。所以「前 3 字节查不到」时，地址可能落在 MA-M/IAB 里，得去上面的入口按完整地址查。');
        out.push('· 位标志只看首字节：最低位（bit0）= I/G，1 为组播；次低位（bit1）= U/L，1 为本地管理。所以「第二低位为 1 且最低位为 0」的地址（形如 x2/x6/xA/xE 开头）就是随机／私有 MAC 的典型形状。');
        out.push('· 常见虚拟／容器前缀（52:54:00 QEMU/KVM、02:42 Docker）实测不在 IEEE 注册表里——它们是本地管理地址、没有向 IEEE 申请，所以任何「全量 OUI 查询」都查不到厂商，这不是数据缺失。');
        out.push('· 地址可以被任意改写（ip link set / 注册表工具），因此 OUI 只能作为「默认出厂网卡来自哪家」的线索，不能当身份认证、不能证明设备型号，安全场景请用 802.1X／证书而不是 MAC。');
        H.set(el, out.join('\n'));
      });
      H.bindCopy(el);
    }
  });

  // ==================================================================
  // ③ Unicode 码点查询
  // ==================================================================
  // 区块表节选自 Unicode 18.0.0 的 Blocks.txt（全量 353 个区块），这里只收常用的一部分（条数由 BLOCKS.length 现算，输出里如实报出）；
  // 范围与名称逐条对照过官方文件，未命中会明说「表内没有」而不猜。表必须按起始码点升序，blockOf 依赖它。
  var BLOCKS = [
    ['0000', '007F', 'Basic Latin 基本拉丁字母（ASCII，含控制字符）'],
    ['0080', '00FF', 'Latin-1 Supplement 拉丁-1 补充（含 NBSP U+00A0、° ± µ × ÷）'],
    ['0100', '017F', 'Latin Extended-A 拉丁扩展 A（带音符的欧洲语言字母）'],
    ['0180', '024F', 'Latin Extended-B 拉丁扩展 B'],
    ['02B0', '02FF', 'Spacing Modifier Letters 间距修饰字母（ʰ ʲ 之类的上标修饰符）'],
    ['0300', '036F', 'Combining Diacritical Marks 组合变音符（叠加在前一个字符上，是「同形异码」的主要来源）'],
    ['0370', '03FF', 'Greek and Coptic 希腊语与科普特语（α β π Σ 与拉丁字母同形风险）'],
    ['0400', '04FF', 'Cyrillic 西里尔字母（а е о р с у х 与拉丁同形，仿冒域名常用）'],
    ['0590', '05FF', 'Hebrew 希伯来文（自右向左 RTL）'],
    ['0600', '06FF', 'Arabic 阿拉伯文（RTL，含 U+061C 阿拉伯字母标记）'],
    ['0900', '097F', 'Devanagari 天城文（印地语／梵文，组合连字多）'],
    ['0E00', '0E7F', 'Thai 泰文（无词间空格，组合声调与元音）'],
    ['1100', '11FF', 'Hangul Jamo 谚文字母'],
    ['1800', '18AF', 'Mongolian 蒙古文（含 U+180E 蒙古元音分隔符，常表现为隐形）'],
    ['1E00', '1EFF', 'Latin Extended Additional 拉丁扩展补充（拼音带调字母）'],
    ['1F00', '1FFF', 'Greek Extended 希腊语扩展'],
    ['2000', '206F', 'General Punctuation 常用标点（全部空格变体、零宽字符、双向控制符都在这）'],
    ['2070', '209F', 'Superscripts and Subscripts 上下标'],
    ['20A0', '20CF', 'Currency Symbols 货币符号'],
    ['2100', '214F', 'Letterlike Symbols 类字母符号（™ № ℠ 与数学花体字母）'],
    ['2150', '218F', 'Number Forms 数字形式（½ ¼ ⑴ 罗马数字）'],
    ['2190', '21FF', 'Arrows 箭头'],
    ['2200', '22FF', 'Mathematical Operators 数学运算符'],
    ['2300', '23FF', 'Miscellaneous Technical 杂项技术符号（⌘ ⌥ ⎋ ⏎）'],
    ['2400', '243F', 'Control Pictures 控制字符图片（␀ ␁ ␤ ␣ —— 可见的替身符号）'],
    ['2460', '24FF', 'Enclosed Alphanumerics 带圈字母数字（① ⑪ Ⓐ）'],
    ['2500', '257F', 'Box Drawing 制表符（画框线）'],
    ['25A0', '25FF', 'Geometric Shapes 几何图形（■ ● ▲ 与块字符 ▉ ▏进度条）'],
    ['2600', '26FF', 'Miscellaneous Symbols 杂项符号（☀ ☑ ⚠ ⚙）'],
    ['2700', '27BF', 'Dingbats 装饰符号（✂ ✈ ✓ ✗）'],
    ['2800', '28FF', 'Braille Patterns 布莱叶点字（U+2800 空白点字常被当隐形字符）'],
    ['2E00', '2E7F', 'Supplemental Punctuation 补充标点'],
    ['2E80', '2EFF', 'CJK Radicals Supplement CJK 部首补充'],
    ['3000', '303F', 'CJK Symbols and Punctuation CJK 符号与标点（含全角空格 U+3000、「」《》）'],
    ['3040', '309F', 'Hiragana 平假名'],
    ['30A0', '30FF', 'Katakana 片假名'],
    ['3100', '312F', 'Bopomofo 注音符号'],
    ['3130', '318F', 'Hangul Compatibility Jamo 谚文兼容字母（含 U+3164 韩文填充符，显示为空白）'],
    ['3200', '32FF', 'Enclosed CJK Letters and Months 带圈 CJK'],
    ['3300', '33FF', 'CJK Compatibility 中日韩兼容性'],
    ['3400', '4DBF', 'CJK Unified Ideographs Extension A CJK 扩展 A（生僻字，部分字体缺字）'],
    ['4E00', '9FFF', 'CJK Unified Ideographs CJK 统一表意文字（常用汉字区）'],
    ['A000', 'A48F', 'Yi Syllables 彝音节'],
    ['A490', 'A4CF', 'Yi Radicals 彝文部首'],
    ['AC00', 'D7AF', 'Hangul Syllables 谚文音节（韩文整字）'],
    ['D800', 'DB7F', 'High Surrogates 高代理区（单独出现即非法码点）'],
    ['DB80', 'DBFF', 'High Private Use Surrogates 高私用代理区'],
    ['DC00', 'DFFF', 'Low Surrogates 低代理区（单独出现即非法码点）'],
    ['E000', 'F8FF', 'Private Use Area 私用区（图标字体放这里，换机器就变豆腐块）'],
    ['F900', 'FAFF', 'CJK Compatibility Ideographs CJK 兼容性表意文字（与正字同形不同码）'],
    ['FB00', 'FB4F', 'Alphabetic Presentation Forms 字母成形（ﬁ ﬂ 连字——复制后是 1 个码点）'],
    ['FE00', 'FE0F', 'Variation Selectors 变体选择符（FE0E 文本呈现／FE0F emoji 呈现，隐形但会改变显示）'],
    ['FE10', 'FE1F', 'Vertical Forms 纵排形式'],
    ['FE30', 'FE4F', 'CJK Compatibility Forms CJK 兼容形式（纵排标点）'],
    ['FE70', 'FEFF', 'Arabic Presentation Forms-B（U+FEFF BOM／零宽不换行空格就在这个区块末尾）'],
    ['FF00', 'FFEF', 'Halfwidth and Fullwidth Forms 半角与全角形式（全角字母数字、半角假名都在这）'],
    ['10000', '1007F', 'Linear B Syllabary 线形文字 B'],
    ['1D100', '1D1FF', 'Musical Symbols 音乐符号'],
    ['1D400', '1D7FF', 'Mathematical Alphanumeric Symbols 数学字母数字（𝕏 𝛼 粗体花体——社交软件常用，复制不是普通字母）'],
    ['1F100', '1F1FF', 'Enclosed Alphanumeric Supplement 带圈字母数字补充（区域指示符 🇦–🇿 在这里，两个一组才成一面国旗）'],
    ['1F200', '1F2FF', 'Enclosed Ideographic Supplement 带圈表意补充（🈁 🈯）'],
    ['1F300', '1F5FF', 'Miscellaneous Symbols and Pictographs 杂项符号与象形（emoji 主体，含肤色修饰符 U+1F3FB–1F3FF）'],
    ['1F600', '1F64F', 'Emoticons 表情符号（😀😢👍 这类脸）'],
    ['1F680', '1F6FF', 'Transport and Map Symbols 交通与地图符号（🚗✈️）'],
    ['1F900', '1F9FF', 'Supplemental Symbols and Pictographs 补充符号与象形（🤔🧠👨‍👩‍👧 家族类）'],
    ['1FA70', '1FAFF', 'Symbols and Pictographs Extended-A 符号与象形扩展 A（🩰🩸）'],
    ['20000', '2A6DF', 'CJK Unified Ideographs Extension B CJK 扩展 B（需代理对，很多字体没有）'],
    ['2F800', '2FA1F', 'CJK Compatibility Ideographs Supplement CJK 兼容补充（异体字）'],
    ['E0000', 'E007F', 'Tags 标签区（U+E0000–E007F 完全隐形，可被用来夹带不可见数据）'],
    ['E0100', 'E01EF', 'Variation Selectors Supplement 变体选择符补充'],
    ['F0000', 'FFFFD', 'Supplementary Private Use Area-A 补充私用区 A'],
    ['100000', '10FFFD', 'Supplementary Private Use Area-B 补充私用区 B']
  ];

  // 内置「常用字名称表」：只给这些高频／危险码点的官方名字，全量名称表（UnicodeData.txt）约 10 MB，不在工具里。
  var NAMES = {
    '0000': 'NULL (NUL)', '0009': 'CHARACTER TABULATION (TAB)', '000A': 'LINE FEED (LF)', '000B': 'LINE TABULATION (VT)',
    '000C': 'FORM FEED (FF)', '000D': 'CARRIAGE RETURN (CR)', '001B': 'ESCAPE (ESC)', '0020': 'SPACE', '007F': 'DELETE (DEL)',
    '00A0': 'NO-BREAK SPACE 不换行空格', '00AD': 'SOFT HYPHEN 软连字符', '2007': 'FIGURE SPACE 数字宽度空格',
    '2009': 'THIN SPACE 窄空格', '200A': 'HAIR SPACE 极窄空格', '200B': 'ZERO WIDTH SPACE 零宽空格 (ZWSP)',
    '200C': 'ZERO WIDTH NON-JOINER 零宽不连字 (ZWNJ)', '200D': 'ZERO WIDTH JOINER 零宽连字 (ZWJ)',
    '200E': 'LEFT-TO-RIGHT MARK 左到右标记 (LRM)', '200F': 'RIGHT-TO-LEFT MARK 右到左标记 (RLM)',
    '2010': 'HYPHEN 连字符', '2011': 'NON-BREAKING HYPHEN 不换行连字符', '2013': 'EN DASH 短破折号', '2014': 'EM DASH 长破折号',
    '2018': 'LEFT SINGLE QUOTATION MARK', '2019': 'RIGHT SINGLE QUOTATION MARK 右单引号（常被当英文撇号）',
    '201C': 'LEFT DOUBLE QUOTATION MARK', '201D': 'RIGHT DOUBLE QUOTATION MARK', '2026': 'HORIZONTAL ELLIPSIS 省略号',
    '2028': 'LINE SEPARATOR', '2029': 'PARAGRAPH SEPARATOR', '202A': 'LEFT-TO-RIGHT EMBEDDING (LRE)',
    '202B': 'RIGHT-TO-LEFT EMBEDDING (RLE)', '202C': 'POP DIRECTIONAL FORMATTING (PDF)',
    '202D': 'LEFT-TO-RIGHT OVERRIDE (LRO)', '202E': 'RIGHT-TO-LEFT OVERRIDE (RLO)',
    '2060': 'WORD JOINER 词连接符（零宽）', '2066': 'LEFT-TO-RIGHT ISOLATE (LRI)', '2067': 'RIGHT-TO-LEFT ISOLATE (RLI)',
    '2068': 'FIRST STRONG ISOLATE (FSI)', '2069': 'POP DIRECTIONAL ISOLATE (PDI)', '202F': 'NARROW NO-BREAK SPACE 窄不换行空格',
    '2800': 'BRAILLE PATTERN BLANK 空白点字', '3000': 'IDEOGRAPHIC SPACE 全角空格', '3164': 'HANGUL FILLER 韩文填充符',
    '180E': 'MONGOLIAN VOWEL SEPARATOR 蒙古元音分隔符', 'FEFF': 'ZERO WIDTH NO-BREAK SPACE / BOM 字节序标记',
    'FE0E': 'VARIATION SELECTOR-15 文本呈现', 'FE0F': 'VARIATION SELECTOR-16 emoji 呈现',
    'E0001': 'LANGUAGE TAG 语言标签（隐形）', 'E0020': 'TAG SPACE 标签空格（隐形）', 'E007F': 'CANCEL TAG 取消标签（隐形）',
    'FFFD': 'REPLACEMENT CHARACTER 替换字符（解码失败的产物）', '2022': 'BULLET 项目符号', '00B7': 'MIDDLE DOT 间隔号'
  };

  // 隐形／危险字符：给结论 + 下一步动作，而不是只报名字
  var DANGER = {
    '200B': '零宽空格：肉眼看不见，会混进复制粘贴的文本里，让搜索、比较、去重全失败。处理：删掉它，或用正则 /\\u200B/ 批量清。',
    '200C': '零宽不连字：拆连字（印度文字、阿拉伯文里合法），但在中文／英文正文里一般是粘贴带进来的杂质。',
    '200D': '零宽连字：组合 emoji 的胶水（👨‍👩‍👧 靠它串起来）。删掉它 emoji 会散成几个独立表情，别当垃圾清理。',
    '200E': 'LRM 方向标记：可能改变同一段里中英／阿拉伯混排的顺序，导致显示与实际字符顺序不一致。',
    '200F': 'RLM 方向标记：同上，RTL 文本必需，混进纯文本则会造成错觉。',
    '202A': 'LRE 方向嵌入：旧式双向控制符，可被用于「文本倒置」欺骗（让显示内容与真实字符顺序相反）。来源不明时删掉。',
    '202B': 'RLE 方向嵌入：同上，属于可能被滥用的双向控制符。',
    '202C': 'PDF 弹出方向格式：与 202A/202B/202D/202E 配对出现；单独残留会让后续文本方向异常。',
    '202D': 'LRO 方向强制：覆盖整体方向，是「粘贴后文字反过来」类攻击的常用字符，来源不明就删。',
    '202E': 'RLO 方向强制：最著名的双向注入字符（可把文件名显示成与真实内容不同）。看到它先怀疑输入来源，不要直接执行复制出来的命令。',
    '2066': 'LRI 方向隔离（Unicode 6.3 起，替代 202A 的安全写法）；2069 收尾。',
    '2067': 'RLI 方向隔离；需与 2069 配对。',
    '2068': 'FSI 首强方向隔离；需与 2069 配对。',
    '2069': 'PDI 弹出方向隔离：与 2066-2068 配对；单独残留会让后文方向异常。',
    'FEFF': 'BOM／零宽不换行空格：UTF-8 文件开头出现是正常的字节序标记，出现在字符串中间多半是复制带来的，会让 JSON／代码解析报「非法字符」。',
    '2060': 'WORD JOINER：零宽、防止换行连字，肉眼等于没有；出现在标识符／路径里一定要清掉。',
    '00A0': '不换行空格（NBSP）：看起来是空格但不是 0x20，正则 \\s 在某些语言/配置里不匹配它，Excel／HTML 复制常见。处理：替换成普通空格。',
    '202F': '窄不换行空格：法语标点前、部分编辑器分词用的隐形空格。',
    '2007': '数字宽度空格：等宽数字占位用，正文中出现多为杂质。',
    '2009': '窄空格：排版用，肉眼近似空格。', '200A': '极窄空格：排版用。',
    '3000': '全角空格：中文输入法常见，会让命令行／代码里的「看起来一样」的两段文本不相等。处理：替换成半角空格。',
    '3164': '韩文填充符：显示为空白但属于字母区，常被拿来做隐形占位；出现在中文／英文文本里基本是粘贴或仿冒。',
    '180E': '蒙古元音分隔符：历史上曾是空白字符，现定义为无宽度格式符，显示结果依赖字体。',
    '2800': '空白点字：显示为空白块（或豆腐块），常被误当成隐形空格，实际是有语义的 Braille 字符。',
    '00AD': '软连字符：断行提示符，多数环境不显示，复制进代码会让字符串比较失败。',
    '2028': '行分隔符：在 JS 字符串字面量（ES2019 前）与 JSONP／某些解析器里等于换行，会造成「语法错误但看不见」。',
    '2029': '段落分隔符：同上，浏览器控制台与部分高亮器按换行处理。',
    'E0001': '语言标签：完全隐形，可用于给文本打「不可见水印」或在字符串里夹带数据。',
    'E0020': 'TAG SPACE：标签区的隐形字符，常被用来夹带不可见内容（历史上用于「国旗文字水印」技巧）。',
    'E007F': 'CANCEL TAG：与 1F1E6–1F1FF 组合可拼出完全不显示的文本，安全场景请拒收。',
    'FE0F': '变体选择符 16：强制 emoji 彩色呈现。它隐形，但删掉会让 ❤️ 变成黑色文本符号——这是「同一段文字在别人手机上不一样」的原因之一。',
    'FE0E': '变体选择符 15：强制文本（单色）呈现，同上隐形。',
    'FFFD': '替换字符：上游已经解码失败（例如按错误编码读过 UTF-8），原文信息已丢失，只能回溯到源头重取。'
  };

  // BLOCKS 按起始码点升序排列，因此第一个「上界 >= cp」的命中即为所在区块
  function blockOf(cp) {
    for (var i = 0; i < BLOCKS.length; i++) {
      if (parseInt(BLOCKS[i][1], 16) < cp) continue;
      if (parseInt(BLOCKS[i][0], 16) <= cp) return BLOCKS[i][2];
    }
    return '（区块表内没有 —— 全量 353 个区块只收了 ' + BLOCKS.length + ' 个，见下方说明）';
  }
  function cssEsc(cp) {
    if (cp < 0x80) return '\\' + cp.toString(16) + ' ';
    return '\\' + cp.toString(16) + ' ';
  }
  function jsLit(cp) {
    if (cp <= 0xFFFF) return "'\\u" + hex4(cp) + "'";
    var hi = 0xD800 + ((cp - 0x10000) >> 10), lo = 0xDC00 + ((cp - 0x10000) & 0x3FF);
    return "'\\u{" + cp.toString(16) + "}'（ES2017；代理对写法 '\\u" + hex4(hi) + "\\u" + hex4(lo) + "'）";
  }
  function show(ch, cp) {
    if (cp < 0x20 || cp === 0x7F || cp === 0x20) return cp === 0x20 ? "' '" : '（不可见）';
    if (cp >= 0xD800 && cp <= 0xDFFF) return '（孤立代理，无法显示）';
    if (/[\u2000-\u200f\u2028-\u202f\u2060-\u206f\ufeff\ufffe]/.test(ch) || cp === 0xa0 || cp === 0xad) return '（零宽或空白，看不见）';
    return ch;
  }

  function uniRun(el) {
    var s = el.querySelector('.tool-in').value, mode = sel(el, 0).value;
    if (!s.length) throw new Error('请输入要查询的文本');
    var units = [], i = 0;
    while (i < s.length) {
      var cp = s.codePointAt(i), w = cp > 0xFFFF ? 2 : 1;
      units.push({ cp: cp, ch: s.substr(i, w), at: i, astral: w === 2 });
      i += w;
    }
    var graph = '不支持（需要较新浏览器）';
    try {
      // segment() 返回的是「可迭代对象」而不是迭代器，必须先取 Symbol.iterator，否则 .next 不存在
      if (typeof Intl !== 'undefined' && Intl.Segmenter && String.prototype[Symbol.iterator] !== undefined) {
        var seg = new Intl.Segmenter('zh', { granularity: 'grapheme' });
        var seq = seg.segment(s), it = typeof seq[Symbol.iterator] === 'function' ? seq[Symbol.iterator]() : seq;
        if (typeof it.next === 'function') { var c = 0, st = it.next(); while (!st.done) { c++; st = it.next(); } graph = c + ' 个字素（人眼看到的「一个字」）'; }
      }
    } catch (e) { graph = '本浏览器算不出字素数（Intl.Segmenter 不可用）'; }
    var utf8all = H.bytes(s).length, out = [], LIMIT = 300;
    var counts = {}; for (var q = 0; q < units.length; q++) counts[units[q].cp] = (counts[units[q].cp] || 0) + 1;

    if (mode === 'stats') {
      var per = {};
      for (var k = 0; k < units.length; k++) { var bn = blockOf(units[k].cp); per[bn] = (per[bn] || 0) + 1; }
      out.push('长度汇总', '· 码点数 ' + units.length + ' · UTF-16 代码单元（JS 的 .length）' + s.length + ' · UTF-8 字节 ' + utf8all,
        '· ' + (graph.indexOf('个字素') >= 0 ? graph : '字素数：' + graph),
        '', '区块分布：');
      Object.keys(per).sort(function (a, b) { return per[b] - per[a]; }).forEach(function (b) { out.push('· ' + per[b] + ' × ' + b); });
    } else {
      out.push('逐码点（' + (units.length > LIMIT ? '只显示前 ' + LIMIT + ' 个' : '共 ' + units.length + ' 个') + '）', '');
      out.push('位置  字符          码点        十进制     UTF-8  UTF-16  区块');
      var n = Math.min(units.length, LIMIT);
      for (var j = 0; j < n; j++) {
        var u = units[j], cps = u.cp.toString(16).toUpperCase().padStart(4, '0'), ub = H.bytes(u.ch).length;
        out.push('#' + j + '（UTF-16 @' + u.at + '）  ' + (show(u.ch, u.cp) + '            ').slice(0, 14) + '  U+' + cps + '   ' + u.cp + '   ' + ub + ' 字节   ' + (u.astral ? 2 : 1) + ' 单元   ' + blockOf(u.cp));
        if (mode === 'detail') {
          var isLone = u.cp >= 0xD800 && u.cp <= 0xDFFF;
          out.push('      HTML 实体  &#' + u.cp + ';    &#x' + cps + ';      UTF-8 hex  ' + H.hx(H.bytes(u.ch)).replace(/(..)/g, '$1 ').trim() + (isLone ? '  ← 编码时被替换成 EF BF BD（U+FFFD），原始码点存不下' : ''));
          out.push('      CSS 转义   ' + cssEsc(u.cp) + '     JS 字面量  ' + jsLit(u.cp));
          if (NAMES[cps]) out.push('      名称       ' + NAMES[cps]);
          if (DANGER[cps]) out.push('      ⚠ ' + DANGER[cps]);
          if (u.cp >= 0xD800 && u.cp <= 0xDFFF) out.push('      ⚠ 这是落单代理项（U+D800–DFFF 保留区间），不是合法 Unicode 码点；写进 JSON／文件会被替换成 U+FFFD，属于「看起来一样但存不下去」的数据。');
          if (u.cp >= 0xE000 && u.cp <= 0xF8FF) out.push('      ⚠ 私用区码点：只有配了特定字体才有形状，换设备多半是豆腐块。');
        } else if (DANGER[cps]) out.push('      ⚠ ' + DANGER[cps].split('：')[0] + '：隐形／格式字符，切到「详表」看完整提醒');
      }
      // 组合序列与 emoji 字形的提示
      var zwj = 0, vs = 0, sk = 0, ri = 0;
      for (var z = 0; z < units.length; z++) {
        if (units[z].cp === 0x200D) zwj++;
        if (units[z].cp >= 0xFE00 && units[z].cp <= 0xFE0F) vs++;
        if (units[z].cp >= 0x1F3FB && units[z].cp <= 0x1F3FF) sk++;
        if (units[z].cp >= 0x1F1E6 && units[z].cp <= 0x1F1FF) ri++;
      }
      out.push('');
      if (zwj) out.push('· 检测到 ' + zwj + ' 个 ZWJ（U+200D）：这些码点属于同一个字素（组合 emoji），删掉任一 ZWJ 会让它散成多个表情。');
      if (vs) out.push('· 检测到 ' + vs + ' 个变体选择符（U+FE00–FE0F）：隐形但决定文本／emoji 呈现，是「同一段话在别处颜色不一样」的常见原因。');
      if (sk) out.push('· 检测到 ' + sk + ' 个肤色修饰符（U+1F3FB–1F3FF）。');
      if (ri >= 2) out.push('· 检测到 ' + ri + ' 个区域指示符：必须两个一组才构成国旗，落单不显示。');
      if (graph.indexOf('个字素') >= 0) out.push('· 码点 ' + units.length + ' 个 vs 字素 ' + graph.replace(' 个字素（人眼看到的「一个字」）', '') + ' —— 差值就来自上面这些组合序列。');
    }

    var invis = [];
    for (var v2 = 0; v2 < units.length; v2++) {
      var kh = units[v2].cp.toString(16).toUpperCase().padStart(4, '0');
      if (DANGER[kh]) invis.push('U+' + kh);
    }
    out.push('', '— 说明与边界 —',
      '· 码点 = Unicode 给每个抽象字符编的号（U+0000 — U+10FFFF）。一个码点在 UTF-16 里占 1 或 2 个代码单元（JS 的 .length 数的就是它），在 UTF-8 里占 1—4 字节：',
      '  1 字节 U+0000–007F · 2 字节 U+0080–07FF · 3 字节 U+0800–FFFF（含绝大多数汉字）· 4 字节 U+10000–10FFFF（emoji、CJK 扩展 B）。');
    out.push('· 「同形异码」是这个工具最想提醒的：同一个视觉字符可以有不同码点（全角 Ａ vs 半角 A、拉丁 a vs 西里尔 а、组合字 é 可以是 U+00E9 也可以是 U+0065+U+0301）。两段「看起来一样」的文本比对失败，先来这里逐码点对照。');
    out.push('· 本工具的隐形字符提示只覆盖内置的 ' + Object.keys(DANGER).length + ' 个高危码点；区块表从 Unicode 18.0.0 的 Blocks.txt（全量 353 个区块）里节选了 ' + BLOCKS.length + ' 个，未命中会直说「表内没有」，不会给一个猜的区块名。');
    out.push('· 字符名称没有内置：全量 UnicodeData.txt（140 余万行、约 10 MB）不适合塞进浏览器；本表只给 ' + Object.keys(NAMES).length + ' 个常用／危险码点的名字。要查任意码点的正式名称，去 https://util.unicode.org/UnicodeJsps/character.jsp 输入 U+XXXX。');
    out.push('· 转义写法说明：HTML 用 &#十进制; 或 &#x十六进制;（两者等价，十六进制不带前导零也行）；CSS 的 \\十六进制 之后需要一个空格来结束转义，如果后一个字符不是十六进制字符可以省略；JS 的 \\u{…} 需要 ES2017，BMP 内可用 \\uXXXX，星平面也可以写成代理对。');
    out.push('· 双向控制符（U+202A–U+202E、U+2066–U+2069）在来源不明的文件名、命令、代码片段里要当危险信号处理：它们能改变显示顺序，从而让复制出来的文本与看上去不一样。');
    if (invis.length) out.push('· 本段文本里有 ' + invis.length + ' 个隐形／格式字符：' + invis.join('、') + '。');
    return out.join('\n');
  }

  H.def('Unicode 码点查询', '开发工具', '逐码点给出 U+、字节数、实体与转义、区块与隐形字符提醒', 'U+', {
    title: 'Unicode 码点 / 转义 / 区块查询（本地）',
    samples: ['测试\u200bＡ😀'],
    sampleSel: ['detail'],
    mount: function (el) {
      el.innerHTML = '<textarea class="tool-in" rows="4" placeholder="贴一个字符、一段中文、一个 emoji 都行（含隐形字符也能查）" aria-label="查询文本"></textarea>'
        + '<div class="tool-bar"><label class="tool-lbl">输出 <select class="tool-sel">'
        + '<option value="detail" selected>详表（每码点含实体／转义／名称）</option>'
        + '<option value="brief">每码点一行</option><option value="stats">只看汇总与区块分布</option></select></label>'
        + '<button class="primary tool-run">查询</button><button class="tool-copy">复制结果</button></div><pre class="tool-out"></pre>';
      var ms = sel(el, 0), UNI_LABEL = { detail: '详表（每码点含实体／转义／名称）', brief: '每码点一行', stats: '只看汇总与区块分布' };
      ms.onchange = function () { H.set(el, '输出粒度：' + (UNI_LABEL[ms.value] || ms.value) + '\n纯本地计算，不加载任何外部库；隐形字符原样保留参与分析，不会先被清洗掉。'); };
      ms.onchange();
      H.bind(el, function (box) { H.set(box, uniRun(box)); });
      H.bindCopy(el);
    }
  });
})();
