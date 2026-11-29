/* NexTools 门户 · 分组「测试数据生成器」（TOOLS.md ④ 随机测试数据(多语言) / 表数据生成器 / Mock 类型）
 * 零第三方依赖：文档原本想用 @faker-js/faker，这里改成本站自研 + 自写语料，理由已写进工具边界——
 *   1) 门户是纯静态单文件加载，faker 连同语料 600 KB+，为一个造数据的功能不值；
 *   2) 授权白名单每多引一个依赖就多一条要复核的授权链（且要避免 GPL/LGPL/AGPL 传染）；
 *   3) 语料自己写才能把「哪些是合成数据」逐条写清（号段、区划、身份证都不是真实数据），
 *      第三方库的人名/区划表来源授权链不清，也不告诉用户这些值不该被当成真号。
 * 全部随机走 window.crypto.getRandomValues + 拒绝采样；没有做种子随机（边界里明确说了不可复现）。
 */
(function () {
  var H = (window.__nexH || {});
  if (!H.def) return;

  /* ---------- 随机源：拒绝采样，避免 % 取模带来的概率偏置 ---------- */
  function bits32() {
    var u = H.randBytes(4);
    return ((((u[0] << 24) >>> 0) + (u[1] << 16) + (u[2] << 8) + u[3]) >>> 0);
  }
  function ri(a, b) {
    var n = b - a + 1;
    if (!(n > 0)) throw new Error('内部错误：随机区间倒挂');
    if (n > 4294967295) n = 4294967295;
    var lim = Math.floor(4294967296 / n) * n, x;
    do { x = bits32() } while (x >= lim);
    return a + (x % n);
  }
  function pick(arr) { return arr[ri(0, arr.length - 1)] };
  function pad(n, w) { var s = String(n); while (s.length < w) s = '0' + s; return s };
  function p2(n) { return pad(n, 2) };

  /* ---------- 语料：以下全部本站自写，不复制任何第三方库的数据表 ---------- */
  // 常用汉字姓氏（按户籍用字的公开统计常识手敲，非任何库的导出）
  var SUR = ('王 李 张 刘 陈 杨 黄 赵 吴 周 徐 孙 马 朱 胡 郭 何 高 林 罗 郑 梁 谢 宋 唐 许 韩 冯 邓 曹 彭 曾 肖 田 董 袁 潘 蔡 余 杜 叶 程 苏 魏 吕 丁 任 沈 姚 卢 姜 崔 钟 谭 陆 汪 范 金 廖 贾 夏 韦 方 白 邹 孟 熊 秦 邱 江 尹 薛 段 雷 侯 龙 史 陶 黎 贺 顾 毛 郝 龚 邵 万 钱 严 武 戴 莫 孔 向 汤').split(' ');
  var GIV1 = ('伟 芳 娜 敏 静 丽 强 磊 军 洋 勇 艳 杰 娟 涛 明 超 霞 平 刚 辉 力 成 康 悦 冠 柏 泓 斌 茵 楠 勤').split(' ');
  var GIV2 = ('建国 建华 志强 海涛 晓峰 文静 雅婷 雨欣 思远 嘉怡 子轩 梓涵 浩然 欣怡 若曦 明轩 一鸣 佳琪 立诚 怀瑾 沐辰 清越 行知 致远 凌云 向晚 牧野 星野 柏舟 南乔').split(' ');
  var EN_FIRST = ('James Mary John Patricia Robert Jennifer Michael Linda William Elizabeth David Barbara Richard Susan Joseph Jessica Thomas Sarah Charles Karen Daniel Nancy Matthew Lisa Mark Betty Donald Sandra Paul Andrew Emma George Kimberly Anthony Donna Melissa Diane').split(' ');
  var EN_LAST = ('Smith Johnson Williams Brown Jones Miller Davis Wilson Moore Taylor Anderson Thomas Jackson White Harris Martin Thompson Garcia Martinez Robinson Clark Rodriguez Lewis Lee Walker Hall Allen Young King Wright Scott Hill').split(' ');
  // 4 个直辖市 + 27 个省会：内置节选，不是完整行政区划表（不含地级市/自治州/盟/港澳台）
  var CITIES = [['北京', 'Beijing'], ['天津', 'Tianjin'], ['上海', 'Shanghai'], ['重庆', 'Chongqing'],
  ['石家庄', 'Shijiazhuang'], ['太原', 'Taiyuan'], ['呼和浩特', 'Hohhot'], ['沈阳', 'Shenyang'],
  ['长春', 'Changchun'], ['哈尔滨', 'Harbin'], ['南京', 'Nanjing'], ['杭州', 'Hangzhou'],
  ['合肥', 'Hefei'], ['福州', 'Fuzhou'], ['南昌', 'Nanchang'], ['济南', 'Jinan'],
  ['郑州', 'Zhengzhou'], ['武汉', 'Wuhan'], ['长沙', 'Changsha'], ['广州', 'Guangzhou'],
  ['南宁', 'Nanning'], ['海口', 'Haikou'], ['成都', 'Chengdu'], ['贵阳', 'Guiyang'],
  ['昆明', 'Kunming'], ['拉萨', 'Lhasa'], ['西安', "Xi'an"], ['兰州', 'Lanzhou'],
  ['西宁', 'Xining'], ['银川', 'Yinchuan'], ['乌鲁木齐', 'Urumqi']];
  var IND_CN = ('科技 信息技术 网络 软件 数据 智能装备 电子 机械制造 建材 商贸 物流 食品 医药 教育培训 文化传媒 环保 新能源 农业科技 管理咨询 设计').split(' ');
  var IND_EN = ('Tech Data Network Software Robotics Electronics Logistics Trading Bio Energy Media Consulting Design Materials').split(' ');
  var CO_SUF_CN = ('有限公司 股份有限公司 集团有限公司 工作室 中心 合伙企业 研究院').split(' ');
  var CO_SUF_EN = ['Co., Ltd.', 'Inc.', 'Group', 'LLC', 'Studio', 'Partners'];
  // 身份证地区码前两位：内置节选的省级码（11–65），不是完整区划表
  var PROV = ('11 12 13 14 15 21 22 23 31 32 33 34 35 36 37 41 42 43 44 45 46 50 51 52 53 54 61 62 63 64 65').split(' ');
  var LOREM_CN = ('系统 数据 用户 订单 配置 接口 日志 权限 模板 批次 备注 流程 项目 任务 结果 校验 同步 归档 摘要 阈值 草稿 清单 版本 快照').split(' ');
  var LOREM_EN = ('system record batch summary workflow threshold archive module preview release pipeline ledger manifest quota handoff rollback draft checklist sample placeholder snapshot').split(' ');
  // 邮箱域名只用 RFC 2606 / RFC 6761 保留域，永远不会真投递
  var MAIL_DOM = ['example.com', 'example.org', 'example.net'];

  /* ---------- GB 11643 校验位：ISO 7064 MOD 11-2 加权，本站自实现 ---------- */
  var ID_W = [7, 9, 10, 5, 8, 4, 2, 1, 6, 3, 7, 9, 10, 5, 8, 4, 2];
  var ID_MAP = ['1', '0', 'X', '9', '8', '7', '6', '5', '4', '3', '2'];
  function idCheckCode(s17) {
    var sum = 0;
    for (var i = 0; i < 17; i++) {
      var d = Number(s17.charAt(i));
      if (isNaN(d)) throw new Error('内部错误：身份证前 17 位含非数字');
      sum += d * ID_W[i];
    }
    return ID_MAP[sum % 11];
  }

  /* ---------- 各类型取值 ---------- */
  function nameOf(lang) {
    if (lang === 'en') return pick(EN_FIRST) + ' ' + pick(EN_LAST);
    if (lang === 'mix') return ri(0, 1) ? pick(EN_FIRST) + ' ' + pick(EN_LAST) : pick(SUR) + pick(GIV2);
    return pick(SUR) + (ri(0, 2) === 0 ? pick(GIV1) : pick(GIV2));
  }
  function cityOf(lang) { var c = CITIES[ri(0, CITIES.length - 1)]; return lang === 'en' ? c[1] : c[0] };
  function companyOf(lang) {
    if (lang === 'en') return pick(CITIES)[1] + ' ' + pick(IND_EN) + ' ' + pick(CO_SUF_EN);
    if (lang === 'mix') return ri(0, 1) ? pick(CITIES)[0] + pick(IND_CN) + pick(CO_SUF_CN) : pick(CITIES)[1] + ' ' + pick(IND_EN) + ' ' + pick(CO_SUF_EN);
    return pick(CITIES)[0] + pick(IND_CN) + pick(CO_SUF_CN);
  }
  function emailOf(lang) {
    var u = lang === 'zh' ? ('user' + ri(100, 99999)) : (pick(EN_LAST) + ri(1, 999)).toLowerCase().replace(/[^a-z0-9._]/g, '');
    return u + '@' + pick(MAIL_DOM);
  }
  function phoneOf() { return pick(PRE) + pad(ri(0, 99999999), 8) };
  var PRE = ['130', '131', '132', '135', '136', '138', '139', '150', '151', '154', '157', '158', '159', '176', '178', '182', '184', '188', '198', '199'];
  function idCardOf() {
    var area = pick(PROV) + p2(ri(1, 99)) + p2(ri(1, 60));
    var y = ri(1940, 2006), mo = ri(1, 12), d = ri(1, dimOf(y, mo));
    var bday = pad(y, 4) + p2(mo) + p2(d);
    var head = area + bday + pad(ri(0, 999), 3);
    return head + idCheckCode(head);
  }
  function dimOf(y, m) {
    var last = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1];
    if (m === 2 && ((y % 4 === 0 && y % 100 !== 0) || y % 400 === 0)) last = 29;
    return last;
  }
  function dateOf(years) {
    var maxDays = Math.min(36500, years * 366);
    var d = new Date(Date.now() - ri(0, maxDays) * 86400000);
    return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate());
  }
  function moneyOf() { var e = ri(0, 6); return (Math.pow(10, e) * (ri(1, 9999) / 1000)).toFixed(2) };
  function intOf() { var e = ri(1, 6), lo = Math.pow(10, e - 1); return String(lo + ri(0, lo * 9 - 1)) };
  function floatOf() { return (ri(-500000, 500000) / 1000).toFixed(3) };
  function loremOf(lang, n) {
    var k = ri(6, 14), o = [], i;
    for (i = 0; i < k; i++) o.push(lang === 'en' ? pick(LOREM_EN) : pick(LOREM_CN));
    if (lang === 'en') { o[0] = o[0].charAt(0).toUpperCase() + o[0].slice(1); return o.join(' ') + '.' }
    return o.join(lang === 'mix' ? ' ' : '') + '。';
  }

  /* ---------- 列定义 ---------- */
  var TYPE_DOC = 'name(姓名) / phone(手机号) / idcard(身份证) / email(邮箱) / money(金额) / date(日期) / int(整数) / float(小数) / bool(布尔) / enum(枚举，写成 状态(a|b|c):enum) / lorem(文本) / seq(自增) / city(城市) / company(公司)';
  var ALIAS = {
    name: 'name', person: 'name', username: 'name', '姓名': 'name', '人名': 'name',
    phone: 'phone', mobile: 'phone', tel: 'phone', '手机号': 'phone', '电话': 'phone',
    idcard: 'idcard', '身份证': 'idcard',
    email: 'email', mail: 'email', '邮箱': 'email',
    money: 'money', amount: 'money', price: 'money', '金额': 'money',
    date: 'date', '日期': 'date', int: 'int', integer: 'int', '整数': 'int',
    float: 'float', number: 'float', decimal: 'float', '小数': 'float',
    bool: 'bool', boolean: 'bool', '布尔': 'bool', enum: 'enum', '枚举': 'enum',
    lorem: 'lorem', text: 'lorem', '文本': 'lorem', seq: 'seq', serial: 'seq', '自增': 'seq',
    city: 'city', '城市': 'city', company: 'company', '公司': 'company'
  };

  function unesc(s) {
    return String(s).replace(/\\(.)/g, function (m, c) { return c === 'n' ? '\n' : (c === 't' ? '\t' : c) });
  }

  function parseCols(raw) {
    var lines = String(raw || '').split(/\r?\n/), cols = [], bad = [];
    for (var i = 0; i < lines.length; i++) {
      var t = lines[i].trim();
      if (!t || t.charAt(0) === '#') continue;
      var sep = -1;
      for (var k = 0; k < t.length; k++) { var c = t.charAt(k); if (c === ':' || c === '：') { sep = k; break } }
      if (sep < 0) { bad.push('「' + t + '」缺冒号'); continue }
      var label = t.slice(0, sep).trim(), typeKey = t.slice(sep + 1).trim().toLowerCase();
      var kind = ALIAS[typeKey];
      if (!kind) { bad.push('「' + t + '」的类型 ' + (typeKey || '(空)') + ' 不认识'); continue }
      var opts = null, disp = label;
      if (kind === 'enum') {
        var m = label.match(/\(([^()]*)\)/);
        if (!m) { bad.push('「' + t + '」：枚举列必须写成 名称(a|b|c)，用竖线分隔至少 2 个取值'); continue }
        opts = [];
        var ps = m[1].split('|');
        for (var q = 0; q < ps.length; q++) { var cand = ps[q].trim(); if (cand) opts.push(unesc(cand)) }
        if (opts.length < 2) { bad.push('「' + t + '」：枚举取值不足 2 个'); continue }
        disp = label.replace(/\s*\([^()]*\)\s*/, '');
      }
      cols.push({ label: label, disp: disp || label, kind: kind, opts: opts });
    }
    if (bad.length) throw new Error('这些列定义没认出来：\n· ' + bad.join('\n· ') +
      '\n\n支持的类型（冒号右边那一小段，中英文都认）：' + TYPE_DOC +
      '\n一行一列，形如「姓名:name」「手机号:phone」「状态(启用|停用|草稿):enum」；以 # 开头的行按注释忽略。');
    if (!cols.length) throw new Error('没有有效的列定义。请至少写一列，例如「姓名:name」或「手机号:phone」。支持类型：' + TYPE_DOC);
    return cols;
  }

  function genValue(col, idx, o) {
    var s, v;
    switch (col.kind) {
      case 'name': s = nameOf(o.lang); v = s; break;
      case 'city': s = cityOf(o.lang); v = s; break;
      case 'company': s = companyOf(o.lang); v = s; break;
      case 'phone': s = phoneOf(); v = s; break;
      case 'idcard': s = idCardOf(); v = s; break;
      case 'email': s = emailOf(o.lang); v = s; break;
      case 'date': s = dateOf(o.years); v = s; break;
      case 'lorem': s = loremOf(o.lang, idx); v = s; break;
      case 'money': s = moneyOf(); v = Number(s); break;
      case 'int': s = intOf(); v = Number(s); break;
      case 'float': s = floatOf(); v = Number(s); break;
      case 'bool':
        v = ri(0, 1) === 1;
        s = o.lang === 'zh' ? (v ? '是' : '否') : (v ? 'true' : 'false');
        break;
      case 'seq': s = String(idx + 1); v = idx + 1; break;
      case 'enum': s = pick(col.opts); v = s; break;
      default: throw new Error('内部错误：未知列类型 ' + col.kind);
    }
    return { s: s, v: v };
  }

  /* ---------- 序列化 ---------- */
  function csvCell(x, sep) {
    var s = String(x);
    if (s.indexOf(sep) >= 0 || s.indexOf('"') >= 0 || s.indexOf('\r') >= 0 || s.indexOf('\n') >= 0) return '"' + s.replace(/"/g, '""') + '"';
    return s;
  }
  function lineOf(arr, sep) {
    var o = [];
    for (var i = 0; i < arr.length; i++) o.push(csvCell(arr[i], sep));
    return o.join(sep);
  }
  function sqlLit(v) {
    if (typeof v === 'number') return String(v);
    if (typeof v === 'boolean') return v ? '1' : '0';
    return "'" + String(v).replace(/'/g, "''") + "'";
  }
  function ident(label, i, kind) {
    return /^[A-Za-z_][A-Za-z0-9_]*$/.test(label) ? label : (kind + '_' + (i + 1));
  }
  function tsKey(label) { return /^[A-Za-z_$][A-Za-z0-9_$]*$/.test(label) || /^[^\x00-\x7F][\w\u00a0-\uffff]*$/.test(label) ? label : null }
  function tsType(col) {
    if (col.kind === 'enum') { var o = []; for (var i = 0; i < col.opts.length; i++) o.push("'" + col.opts[i] + "'"); return o.join(' | ') }
    if (col.kind === 'money' || col.kind === 'int' || col.kind === 'float' || col.kind === 'seq') return 'number';
    if (col.kind === 'bool') return 'boolean';
    return 'string';
  }

  var KIND_NOTE = {
    name: '常用姓 + 本站自写名字池拼装', phone: '11 位占位号，形状正确但不代表真实号段规划',
    idcard: '18 位 + 自实现 GB 11643 校验位，合成数据', email: 'RFC 2606 保留域 example.com/.org/.net，不会真投递',
    money: '10^0–10^6 元混合数量级，2 位小数', date: '近 N 天内随机取一天，ISO 格式 YYYY-MM-DD',
    int: '10^0–10^6 混合数量级的正整数', float: '±500 内均匀，3 位小数', bool: '各 50%（中文档输出 是/否，其余档 true/false，SQL 档写 1/0）',
    enum: '在括号里的候选中等概率取一个；候选里可写 \\n 或 \\t 造出真含换行/Tab 的值，专门用来验 CSV 转义', lorem: '本站自写的词池拼句', seq: '从 1 递增',
    city: '4 直辖市 + 27 省会的内置节选', company: '地名 + 行业 + 后缀拼装，与真实工商登记无关'
  };

  H.def('测试数据生成器', '办公工具', '按列定义造多行假数据，CSV/TSV/JSON/SQL/TS 五档输出', '⊞', {
    title: '测试数据生成器（零依赖 · 语料本站自写）',
    sample: '列定义每行一列，形如「姓名:name」「手机号:phone」「状态(启用|停用):enum」。',
    // DOM 顺序：input.tool-num(行数) → input.tool-num(近 N 年) → input.tool-in(表名) → textarea.tool-in(列定义)
    samples: ['20', '3', 'demo_user', '编号:seq\n姓名:name\n手机号:phone\n身份证:idcard\n邮箱:email\n城市:city\n公司:company\n金额:money\n日期:date\n状态(启用|停用|草稿):enum\n是否加急:bool\n备注:lorem'],
    // 两个 select：语言 → zh，输出格式 → csv
    sampleSel: ['zh', 'csv'],
    mount: function (el) {
      el.innerHTML = '<div class="tool-bar">'
        + '<label class="tool-lbl">行数 <input class="tool-num" type="number" value="20" min="1" max="500" style="width:72px" aria-label="行数"></label>'
        + '<label class="tool-lbl">近 N 年（日期列区间） <input class="tool-num" type="number" value="3" min="1" max="50" style="width:72px" aria-label="日期区间年数"></label>'
        + '<label class="tool-lbl">语言 <select class="tool-sel" aria-label="语言"><option value="zh" selected>中文</option><option value="en">英文</option><option value="mix">中英混合</option></select></label>'
        + '<label class="tool-lbl">表名 <input class="tool-in" size="14" value="demo_table" aria-label="SQL 表名"></label>'
        + '</div>'
        + '<textarea class="tool-in" rows="8" aria-label="列定义" placeholder="每行一列，形如 姓名:name / 手机号:phone / 身份证:idcard / 邮箱:email / 金额:money / 日期:date / 整数:int / 小数:float / 布尔:bool / 状态(a|b|c):enum / 文本:lorem / 自增:seq / 城市:city / 公司:company。# 开头是注释。"></textarea>'
        + '<div class="tool-bar">'
        + '<label class="tool-lbl">输出格式 <select class="tool-sel" aria-label="输出格式"><option value="csv" selected>CSV</option><option value="tsv">TSV</option><option value="json">JSON 数组</option><option value="sql">SQL INSERT</option><option value="ts">TypeScript 类型 + 数据</option></select></label>'
        + '<button class="primary tool-run" type="button">生成</button>'
        + '<button class="tool-copy" type="button">复制数据</button><button class="tool-dl" type="button">下载</button>'
        + '</div>'
        + '<pre class="tool-out"></pre>';

      var lastCopy = '', lastDl = '';

      H.bind(el, function () {
        var nums = el.querySelectorAll('input.tool-num');
        var sels = el.querySelectorAll('select');
        var rowN = Number(nums[0].value);
        var years = Number(nums[1].value);
        if (!rowN || rowN !== Math.round(rowN) || rowN < 1 || rowN > 500) throw new Error('行数必须是 1–500 的整数（当前「' + nums[0].value + '」）');
        if (!years || years !== Math.round(years) || years < 1 || years > 50) throw new Error('日期区间的「近 N 年」必须是 1–50 的整数（当前「' + nums[1].value + '」）');
        var lang = sels[0].value;
        var fmt = sels[1].value;
        var table = el.querySelector('input.tool-in').value.trim() || 'demo_table';
        if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(table)) throw new Error('表名请只用字母/数字/下划线且以字母或下划线开头（当前「' + table + '」）');
        var cols = parseCols(el.querySelector('textarea.tool-in').value);
        var o = { lang: lang, years: years };

        // 造数据：rows[i][j] = {s,v}
        var rows = [], i, j;
        for (i = 0; i < rowN; i++) {
          var line = [];
          for (j = 0; j < cols.length; j++) line.push(genValue(cols[j], i, o));
          rows.push(line);
        }

        var head = [];
        for (j = 0; j < cols.length; j++) head.push(cols[j].disp);
        var data = '', dlName = '';

        if (fmt === 'csv' || fmt === 'tsv') {
          var sep = fmt === 'csv' ? ',' : '\t';
          var eol = fmt === 'csv' ? '\r\n' : '\n';
          var out = [lineOf(head, sep)];
          for (i = 0; i < rows.length; i++) {
            var cells = [];
            for (j = 0; j < rows[i].length; j++) cells.push(rows[i][j].s);
            out.push(lineOf(cells, sep));
          }
          data = out.join(eol) + eol;
          dlName = fmt === 'csv' ? '测试数据.csv' : '测试数据.tsv';
        } else if (fmt === 'json') {
          var arr = [];
          for (i = 0; i < rows.length; i++) {
            var ob = {};
            for (j = 0; j < cols.length; j++) ob[cols[j].disp] = rows[i][j].v;
            arr.push(ob);
          }
          data = JSON.stringify(arr, null, 2);
          dlName = '测试数据.json';
        } else if (fmt === 'sql') {
          var names = [];
          for (j = 0; j < cols.length; j++) names.push(ident(cols[j].disp, j, cols[j].kind));
          var vs = [];
          for (i = 0; i < rows.length; i++) {
            var lit = [];
            for (j = 0; j < rows[i].length; j++) lit.push(sqlLit(rows[i][j].v));
            vs.push('  (' + lit.join(', ') + ')');
          }
          data = '-- 合成数据，只给人看：别直接对生产库执行（没有建表/主键/索引，也没做列宽截断）\n'
            + 'INSERT INTO ' + table + ' (' + names.join(', ') + ') VALUES\n'
            + vs.join(',\n') + ';\n';
          dlName = table + '.sql';
        } else {
          var fields = [];
          for (j = 0; j < cols.length; j++) {
            var key = tsKey(cols[j].disp);
            fields.push('  ' + (key === null ? JSON.stringify(cols[j].disp) : key) + ': ' + tsType(cols[j]) + ';');
          }
          var tobj = [];
          for (i = 0; i < rows.length; i++) {
            var o2 = {};
            for (j = 0; j < cols.length; j++) o2[cols[j].disp] = rows[i][j].v;
            tobj.push('  ' + JSON.stringify(o2));
          }
          data = 'interface Row {\n' + fields.join('\n') + '\n}\n\nconst rows: Row[] = [\n' + tobj.join(',\n') + '\n];\n';
          dlName = 'rows.ts';
        }

        var fmtCN = { csv: 'CSV', tsv: 'TSV', json: 'JSON 数组', sql: 'SQL INSERT', ts: 'TypeScript 类型 + 数据' }[fmt];
        var langCN = { zh: '中文', en: '英文', mix: '中英混合' }[lang];
        var bounds = ['', '【本次口径与边界】',
          '· 规模：' + rowN + ' 行 × ' + cols.length + ' 列；语言档：' + langCN + '；输出格式：' + fmtCN + '。',
          '· 随机源：window.crypto.getRandomValues + 拒绝采样（无取模偏置）。不可复现——本工具没做种子随机，'
          + '再点一次就是另一批数据。要可复现的固定样本，请把这次的结果存档/下载，或在后端脚本里自带种子的 PRNG。',
          '· 列的类型与本次示例值：'];
        for (j = 0; j < cols.length; j++) {
          bounds.push('    ' + (j + 1) + '. ' + cols[j].disp + ' → ' + cols[j].kind + (cols[j].opts ? '[' + cols[j].opts.join('|') + ']' : '')
            + '：例「' + rows[0][j].s + '」｜' + (KIND_NOTE[cols[j].kind] || ''));
        }
        var used = {};
        for (j = 0; j < cols.length; j++) used[cols[j].kind] = 1;
        bounds.push('· 日期列：近 ' + years + ' 年内随机取一天（按 ' + Math.min(36500, years * 366) + ' 天回溯到今天），固定输出 ISO 的 YYYY-MM-DD，不带时区。');
        if (used.phone) {
          bounds.push('· 手机号：中国大陆没有官方保留给文档/测试的号段（不像美国 555、也不像 RFC 2606 的 example.com）。'
            + '这里生成的是形状正确的 11 位占位号，前缀是本站随手列的一串，不是真实号段规划，也别拿去外呼/发短信/填进真实业务系统。');
        }
        if (used.email) bounds.push('· 邮箱：只用 RFC 2606 / RFC 6761 保留域 example.com、example.org、example.net，地址不存在、不会真投递。');
        if (used.idcard) {
          bounds.push('· 身份证：18 位，校验位是本站按 GB 11643 引用的 ISO 7064 MOD 11-2 自己实现的'
            + '（前 17 位加权 7 9 10 5 8 4 2 1 6 3 7 9 10 5 8 4 2，求和后模 11 查表 1 0 X 9 8 7 6 5 4 3 2），所以能通过校验。'
            + '地区码取内置省级码节选（11–65）后 4 位随机填充、不保证对应真实区县，出生日期在 1940–2006 随机。'
            + '这些号码是合成数据，不是真实公民号码；万一和真人撞号纯属概率巧合，禁止用于任何真实场景。');
        }
        if (used.city || used.company) bounds.push('· 城市：内置「4 直辖市 + 27 省会」共 ' + CITIES.length + ' 项节选，不是完整行政区划表（没有地级市、自治州、盟、港澳台），行政区划请以民政部公布为准。');
        if (used.company) bounds.push('· 公司名：按「地名 + 行业 + 后缀」拼装，与真实工商登记无关，出现同名纯属拼字巧合。');
        if (used.name) bounds.push('· 姓名：常用汉字姓氏与本站自写的名字池组合，英文档是常见名 + 常见姓，未从 faker 等第三方库复制数据表。');
        if (used.money || used.int) bounds.push('· 金额/整数：先在 10^0–10^6 里随机取数量级再乘系数，是账单/小票级别的混合分布，不是真实业务数据。');
        if (used.bool) bounds.push('· 布尔：中文档输出 是/否，英文与混合档输出 true/false，SQL 档落库写成 1/0。');
        if (fmt === 'csv') bounds.push('· CSV 按 RFC 4180：单元里含分隔符/双引号/换行时整格加双引号，内部双引号写成两个；行尾用 CRLF。TSV 用同一套转义口径（Tab 作分隔符、行尾 LF）。'
          + '想现场验证：把枚举列写成 标记(含"引号,逗号|换行\\n测试) 就能造出必须转义的单元（候选里的 \\n / \\t 会解成真换行/Tab）。');
        if (fmt === 'sql') {
          bounds.push('· SQL 只给人看：一条 INSERT INTO ' + table + '（没带建表语句、主键/外键/索引、列宽截断），'
            + '列名不是 ASCII 标识符时退化为「类型_序号」（如 name_2）；字符串用单引号并翻倍内部单引号。'
            + '不要直接对生产库执行，也不要在没核对列类型的前提下拷进任何迁移脚本。');
        }
        if (fmt === 'ts') bounds.push('· TS：枚举列推成字面量联合类型，金额/整数/小数/自增是 number，布尔是 boolean，其余是 string；'
          + '列名不是合法标识符时给键加引号。number 是 IEEE 754 double，超过 2^53 的 ID 请用『短 ID 生成』或字符串列。');
        bounds.push('· 为什么不引 @faker-js/faker：门户按纯静态单文件加载，faker 连语料 600 KB+ 不划算；'
          + '多一个依赖就多一条要复核的授权链（本项目授权白名单要避开 GPL/LGPL/AGPL 传染）；'
          + '语料自己写才能把上面这些「不是真实号段 / 不是完整区划 / 身份证是合成数据」写进边界，'
          + '第三方库不会替你声明这件事。');
        bounds.push('· 复制/下载给的都是上面的纯数据本体，不含本段说明（说明只在屏幕上看）。');

        lastCopy = data;
        lastDl = data;
        H.set(el, data + '\n' + bounds.join('\n'));

        // 下载名要跟着所选格式走；H.download 的 filename 是绑定时的闭包值，所以这里按新名字重绑一次
        H.download(el, dlName, function () { if (!lastDl) throw new Error('先点「生成」产出数据'); return lastDl });
      });

      H.bindCopy(el, function () { if (!lastCopy) throw new Error('先点「生成」产出数据'); return lastCopy });
      H.download(el, '测试数据.csv', function () { if (!lastDl) throw new Error('先点「生成」产出数据'); return lastDl });
    }
  });
})();
