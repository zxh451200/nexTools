/* NexTools 门户 · 分组「JSON → Java / C# 代码生成」（TOOLS.md ③「JSON→TS/Go/Java/C#」里 Java 与 C# 这两半）
 * 推导口径与 dev.js 的「JSON 转 TypeScript」「JSON 转 Go 结构体」同一套：
 * 同名字段合并、缺失键推断成可选、嵌套对象拆子类型、数组元素合并、数字/布尔/字符串判定、字段名归一化成合法标识符。
 * 分组文件之间没有模块系统，dev.js 里的 mergeType/pascal 在本文件调不到，按同一规则自写一份（再补上按语言的类型映射与逐字段依据）。
 * 零第三方库、纯本地计算；本文件只注册「JSON 转 Java」与「JSON 转 C#」两条工具，不引用任何外链、不用 H.need。 */
(function () {
  var H = (window.__nexH || {});
  if (!H.def) return;

  var INT_MAX = 2147483647, INT_MIN = -2147483648, SAFE_INT = 9007199254740992;
  // 撞上关键字就给标识符加后缀：Java 的 var/record、C# 的 object/string/record 都是真实的编译风险，宁可名字丑一点
  var JKW = ('abstract,assert,boolean,break,byte,case,catch,char,class,const,continue,default,do,double,else,enum,extends,final,finally,float,for,goto,if,implements,'
    + 'import,instanceof,int,interface,long,native,new,package,private,protected,public,return,short,static,strictfp,super,switch,synchronized,this,throw,throws,transient,'
    + 'try,void,volatile,var,record').split(',');
  var CKW = ('abstract,as,base,bool,break,byte,case,catch,char,checked,class,const,decimal,default,delegate,do,double,else,enum,event,explicit,extern,false,finally,fixed,'
    + 'float,for,foreach,goto,if,implicit,in,int,interface,internal,is,lock,long,namespace,new,null,object,operator,out,override,params,private,protected,public,readonly,'
    + 'ref,return,sbyte,sealed,short,sizeof,static,string,struct,switch,this,throw,true,try,typeof,uint,ulong,unchecked,unsafe,ushort,using,var,virtual,void,volatile,while,record').split(',');

  function txt(el) { return el.querySelector('.tool-in').value }
  function one(el, cls) { return el.querySelector('.' + cls) }
  function firstLine(e) { return String((e && e.message) || e).split('\n')[0] }
  function chk(el, sel) { var c = el.querySelector(sel); return !!(c && c.checked) }
  // input.tool-in 只有类名/包名两个框（textarea 的 .tool-in 不在这个集合里），所以 0=类名、1=包名
  function field(el, i) { var a = el.querySelectorAll('input.tool-in'); return a[i] ? a[i].value : '' }

  // ---------- 名称归一化：与 dev.js 的 pascal/uniqName 同规则，多拆了驼峰边界，对齐 text.js「命名风格转换」 ----------
  function words(s) {
    return String(s)
      .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
      .replace(/([A-Z][A-Z0-9])([A-Z][a-z])/g, '$1 $2')
      .split(/[^A-Za-z0-9]+/).filter(function (x) { return x });
  }
  function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1) }
  function pascal(s) { var a = words(s), o = ''; for (var i = 0; i < a.length; i++) o += cap(a[i]); return o }
  function camel(s) {
    var a = words(s);
    if (!a.length) return '';
    var o = a[0].toLowerCase();
    for (var i = 1; i < a.length; i++) o += cap(a[i]);
    return o;
  }
  function uniqName(base, used) {
    var b = pascal(base) || 'Node', n = b, i = 2;
    while (used[n]) n = b + (i++);
    used[n] = 1;
    return n;
  }
  // 下载文件名：沿用门户现有做法（media.js / mesh3.js 的 safeName）——去扩展名、非 word 字符转下划线、截 40
  function dlName(name, ext) {
    var s = String(name || '').replace(/\.[^.]*$/, '').replace(/[^\w一-鿿-]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 40);
    return (s || 'Root') + ext;
  }

  // ---------- 类型推导：把同一位置上出现过的所有值合并成一个类型描述（同 dev.js mergeType 的桶合并） ----------
  function kindOf(v) {
    if (v === null) return 'null';
    if (Array.isArray(v)) return 'array';
    return typeof v;
  }
  function show(v) {
    if (v === null) return 'null';
    var t = typeof v;
    if (t === 'string') return '"' + (v.length > 20 ? v.slice(0, 20) + '…' : v) + '"';
    if (t === 'number' || t === 'boolean') return String(v);
    if (Array.isArray(v)) return v.length ? '[' + v.length + ' 个元素]' : '[]';
    var n = Object.keys(v).length;
    return n ? '{' + n + ' 个键}' : '{}';
  }
  // 「看到过的值」摘要写进注释与推导说明，用户能核对工具究竟基于什么下的结论
  function seen(vals) {
    var out = [], dup = {};
    for (var i = 0; i < vals.length && out.length < 3; i++) {
      var s = show(vals[i]);
      if (dup[s]) continue;
      dup[s] = 1; out.push(s);
    }
    return out.join(' / ') + (vals.length > out.length ? ' 等 ' + vals.length + ' 个值' : '');
  }
  function infer(vals, path, ctx) {
    var kinds = [], by = {}, nullSeen = false;
    for (var i = 0; i < vals.length; i++) {
      var k = kindOf(vals[i]);
      if (k === 'null') nullSeen = true;
      if (!by[k]) { by[k] = []; kinds.push(k) }
      by[k].push(vals[i]);
    }
    var nonNull = kinds.filter(function (x) { return x !== 'null' });
    var T = {
      path: path, kinds: kinds, nonNull: nonNull, nullSeen: nullSeen, seen: seen(vals),
      conflict: nonNull.length > 1, num: null, item: null, cls: null, emptyObj: false, emptyArr: false, unsafe: false
    };
    if (!nonNull.length) return T;                    // 只见过 null：不猜类型
    if (T.conflict) {                                 // 混型：逐类型留证据，交由上层退化 + 点名
      T.conflictKinds = nonNull;
      T.conflictShow = {};
      for (var c = 0; c < nonNull.length; c++) T.conflictShow[nonNull[c]] = seen(by[nonNull[c]]);
      return T;
    }
    var k0 = nonNull[0];
    if (k0 === 'number') {
      var ns = by.number, frac = 0, ints = 0, mn = ns[0], mx = ns[0];
      for (var j = 0; j < ns.length; j++) {
        var n = ns[j];
        if (!isFinite(n) || n % 1 !== 0) frac++; else ints++;
        if (n < mn) mn = n;
        if (n > mx) mx = n;
      }
      T.num = { count: ns.length, frac: frac, ints: ints, min: mn, max: mx, maxAbs: Math.max(Math.abs(mn), Math.abs(mx)) };
      if (T.num.maxAbs > SAFE_INT) T.unsafe = true;
    } else if (k0 === 'array') {
      var kids = [];
      for (var b = 0; b < by.array.length; b++) kids = kids.concat(by.array[b]);
      T.arrays = by.array.length;
      T.elemCount = kids.length;
      if (!kids.length) T.emptyArr = true; else T.item = infer(kids, path.concat(['Item']), ctx);
    } else if (k0 === 'object') {
      var objs = by.object, keyOrder = [], count = {};
      for (var q = 0; q < objs.length; q++) {
        var ks = Object.keys(objs[q]);
        for (var z = 0; z < ks.length; z++) {
          var kk = ks[z];
          if (!(kk in count)) { count[kk] = 0; keyOrder.push(kk) }
          count[kk]++;
        }
      }
      T.objects = objs.length;
      if (!keyOrder.length) { T.emptyObj = true; return T }
      var cls = { name: uniqName(path.join('_'), ctx.used), fields: [], path: path };
      ctx.classes.push(cls);
      for (var m = 0; m < keyOrder.length; m++) {
        var key = keyOrder[m], sub = [];
        for (var w = 0; w < objs.length; w++) if (Object.prototype.hasOwnProperty.call(objs[w], key)) sub.push(objs[w][key]);
        cls.fields.push({
          key: key, type: infer(sub, path.concat([key]), ctx),
          optional: count[key] < objs.length, count: count[key], total: objs.length
        });
      }
      T.cls = cls;
    }
    return T;
  }
  // 数组套数组套对象时，类型链上可能挂着好几个类节点
  function nodesOf(T, acc) {
    if (!T) return acc;
    if (T.cls) acc.push(T.cls);
    if (T.item) nodesOf(T.item, acc);
    return acc;
  }
  // 需要人工确认的情形：混型 / 恒 null / 空容器退化（含数组元素里的这些情形）
  function needHuman(T) {
    var t = T;
    while (t) {
      if (t.conflict || !t.nonNull.length || t.emptyObj || t.emptyArr) return true;
      t = t.item;
    }
    return false;
  }

  // ---------- 按语言映射类型 ----------
  function javaType(T, o, use) {
    if (T.conflict || !T.nonNull.length) return 'Object';
    var k = T.nonNull[0];
    if (k === 'string') return 'String';
    if (k === 'boolean') return 'Boolean';
    if (k === 'number') return T.num.frac ? 'Double' : (T.num.min >= INT_MIN && T.num.max <= INT_MAX ? 'Integer' : 'Long');
    if (k === 'array') {
      use.list = 1;
      return o.list + '<' + (T.emptyArr ? 'Object' : javaType(T.item, o, use)) + '>';
    }
    if (T.emptyObj) {
      if (!o.mapEmpty) return 'Object';
      use.map = 1;
      return o.map + '<String, Object>';
    }
    return T.cls.name;
  }
  var CS_VAL = { long: 1, double: 1, bool: 1 };
  function csType(T, o, use) {
    if (T.conflict || !T.nonNull.length) return 'object';
    var k = T.nonNull[0];
    if (k === 'string') return 'string';
    if (k === 'boolean') return 'bool';
    if (k === 'number') return T.num.frac ? 'double' : 'long';
    if (k === 'array') {
      use.list = 1;
      return o.list + '<' + (T.emptyArr ? 'object' : csType(T.item, o, use)) + '>';
    }
    if (T.emptyObj) { use.map = 1; return o.map + '<string, object>' }
    return T.cls.name;
  }
  // 依据文字：每个字段都要能回答「样本里看到什么 → 为什么是这个类型」
  function describe(T, lang, o, use) {
    var ty = lang === 'java' ? javaType(T, o, use) : csType(T, o, use), why, L = lang === 'java' ? 'Java' : 'C#';
    if (T.conflict) {
      var parts = [];
      for (var i = 0; i < T.conflictKinds.length; i++) parts.push(T.conflictKinds[i] + '（' + T.conflictShow[T.conflictKinds[i]] + '）');
      why = '同一位置混现 ' + parts.join('、') + '：' + L + ' 没有联合类型，退化成 ' + ty + '，未静默取其一';
    } else if (!T.nonNull.length) {
      why = '样本里这个字段只出现过 null：无法判定类型，' + ty + ' 需人工确认（补一份该字段有值的样本再看）';
    } else {
      var k = T.nonNull[0];
      if (k === 'number') {
        if (T.num.frac && T.num.ints) why = '小数 ' + T.num.frac + ' 个 / 整数 ' + T.num.ints + ' 个，统一按浮点收';
        else if (T.num.frac) why = '出现小数（' + T.num.frac + ' 个）';
        else if (lang === 'java') {
          why = T.num.min >= INT_MIN && T.num.max <= INT_MAX
            ? '整数且 ' + T.num.min + ' ≤ v ≤ ' + T.num.max + '，落在 int 范围（±2147483647）内'
            : '整数但 ' + T.num.min + ' … ' + T.num.max + ' 超出 int 范围（±2147483647），升一档';
        } else why = '整数（' + T.num.min + ' … ' + T.num.max + '）；C# 侧不分 int/long 档，一律 long';
      } else if (k === 'string') why = 'JSON 字符串' + (lang === 'java' ? '（原样保留，不做编码或截断）' : '（引用类型，天然可空）');
      else if (k === 'boolean') why = 'JSON 布尔 true/false';
      else if (k === 'array') {
        if (T.emptyArr) why = '空数组：没有元素可推，元素类型需人工确认';
        else {
          why = '数组元素合并（' + T.arrays + ' 个数组共 ' + T.elemCount + ' 个元素）';
          var d = describe(T.item, lang, o, use);
          if (T.item.cls) why += '，元素对象拆成' + (lang === 'java' ? '静态内部类 ' : '子类型 ') + d.ty;
          else why += '；元素：' + d.why;
        }
      } else why = T.emptyObj ? '空对象：没有任何键可推，只能按上面的口径退化承接，需人工确认'
        : '嵌套对象拆成' + (lang === 'java' ? '静态内部类 ' : '子类型 ') + ty + '（' + T.objects + ' 个样本对象的同名键已合并）';
    }
    return { ty: ty, why: why };
  }
  function pathText(path) {
    var s = '';
    for (var i = 0; i < path.length; i++) {
      if (path[i] === 'Item') s += '[]';
      else s += (s ? '.' : '') + path[i];
    }
    return s || '(根)';
  }

  // ---------- 公共生成侧：字段列表（标识符归一化 + 撞名/关键字处理 + 逐字段推导说明） ----------
  function fields(cls, lang, o, use, ctx) {
    var take = {}, out = [];
    for (var i = 0; i < cls.fields.length; i++) {
      var f = cls.fields[i], d = describe(f.type, lang, o, use), notes = [];
      var name = lang === 'java' ? camel(f.key) : pascal(f.key);
      if (!name) name = (lang === 'java' ? 'field' : 'Field') + (i + 1);   // 键名没有 ASCII 字母（纯中文）时兜底，注释里保留原名
      if (lang === 'java' ? isInKeyword(name) : isCsKeyword(name)) name += 'Value';
      while (take[name]) name += 'X';
      take[name] = 1;
      if (f.optional) notes.push('可选：此键只在 ' + f.count + '/' + f.total + ' 个样本对象里出现');
      if (f.type.nullSeen && !f.type.conflict && f.type.nonNull.length) notes.push('样本里也出现过 null');
      if (f.type.unsafe) notes.push('整数绝对值超过 JS 安全整数 2^53，JSON.parse 阶段就可能失真（这类字段建议接口用字符串传）');
      if (!/^[A-Za-z0-9_]+$/.test(f.key)) notes.push('原键名「' + f.key + '」不能直接当标识符');
      if (lang === 'cs' && CS_VAL[d.ty] && (f.optional || f.type.nullSeen)) d.ty += '?';
      var row = { path: pathText(cls.path) + '.' + f.key, seen: f.type.seen, ty: d.ty, why: d.why + (notes.length ? '；' + notes.join('；') : '') };
      ctx.rows.push(row);
      if (needHuman(f.type)) ctx.flags.push(row);
      out.push({ f: f, name: name, ty: d.ty, seen: f.type.seen, why: row.why, cap: cap(name) });
    }
    return out;
  }
  function isInKeyword(n) { return JKW.indexOf(n) >= 0 }
  function isCsKeyword(n) { return CKW.indexOf(n) >= 0 }
  function pad(s, n) { s = String(s); while (s.length < n) s += ' '; return s }
  function short(s, n) { return s.length > n ? s.slice(0, n) + '…' : s }
  function ind(n) { var s = ''; for (var i = 0; i < n; i++) s += '    '; return s }
  function fsOf(cls) { return cls._fs || [] }

  // ---------- Java：嵌套对象一律挂在父类体内（静态内部类 / 嵌套 record），单文件可编译 ----------
  function jCmt(f) { return '   // ' + short(f.seen + ' → ' + f.ty + '：' + f.why, 200) }
  function jRender(cls, o, top) {
    var i0 = ind(o.indent), fs = fsOf(cls), L = [], step = o.step;
    if (o.record) {
      L.push(i0 + 'public record ' + cls.name + '(');
      for (var i = 0; i < fs.length; i++) L.push(ind(step) + fs[i].ty + ' ' + fs[i].name + (i === fs.length - 1 ? '' : ',') + jCmt(fs[i]));
      if (!fs.length) L.push(ind(step) + '/* 样本里没有键：空 record */');
      L.push(i0 + ') {');
    } else {
      L.push(i0 + 'public ' + (top ? 'class' : 'static class') + ' ' + cls.name + ' {');
      for (var k = 0; k < fs.length; k++) L.push(ind(step) + 'private ' + fs[k].ty + ' ' + fs[k].name + ';' + jCmt(fs[k]));
      if (o.getters && fs.length) {
        L.push('');
        for (var g = 0; g < fs.length; g++) {
          var getter = (fs[g].ty === 'Boolean' ? 'is' : 'get') + fs[g].cap;
          L.push(ind(step) + 'public ' + fs[g].ty + ' ' + getter + '() {');
          L.push(ind(step + 4) + 'return ' + fs[g].name + ';');
          L.push(ind(step) + '}');
          L.push(ind(step) + 'public void set' + fs[g].cap + '(' + fs[g].ty + ' ' + fs[g].name + ') {');
          L.push(ind(step + 4) + 'this.' + fs[g].name + ' = ' + fs[g].name + ';');
          L.push(ind(step) + '}');
        }
      }
    }
    var kids = [];
    for (var q = 0; q < cls.fields.length; q++) nodesOf(cls.fields[q].type, kids);
    for (var n = 0; n < kids.length; n++) {
      L.push('');
      L.push(ind(step) + '// 由嵌套对象「' + pathText(kids[n].path) + '」拆出的' + (o.record ? '嵌套 record' : '静态内部类'));
      L = L.concat(jRender(kids[n], { indent: step, step: step + 4, record: o.record, getters: o.getters }, false));
    }
    L.push(i0 + '}');
    return L;
  }
  function javaFile(rootCls, o, use, ctx, data) {
    var head = [
      '/*',
      ' * 由 NexTools「JSON 转 Java」生成 · 纯浏览器本地计算',
      ' * 依据只是你粘贴的这一份样本里出现过的值，不是接口的完备 Schema：样本没出现的取值组合不会体现在类型上',
      ' *（例如 status 样本里只有 1，仍推成 Integer，并不代表接口只会返回 1）。落地前请对着接口文档复核。',
      ' * 空值：字段只出现过 null → Object 并注释「需人工确认」，工具不替你猜；某些样本对象缺某键 → 注释标「可选」（Java 没有可选标记）。',
      ' * 类型冲突：同一位置混现多种类型 → Java 没有联合类型，退化成 Object 并在「本次推导说明」里逐条点名，绝不静默取其一。',
      ' * 数字口径：出现小数 → Double；整数且落在 ±2147483647 → Integer；更大 → Long；布尔 → Boolean；字符串 → String；',
      ' *           数组 → ' + o.list + '<元素类型>；对象 → 嵌套静态类；空数组 → ' + o.list + '<Object>；空对象 → '
      + (o.mapEmpty ? o.map + '<String, Object>' : 'Object') + '，两种退化都在注释里点名。',
      ' * 容器：' + o.list + ' / ' + o.map + ' 走 java.util 导入（需要哪个就生成哪个 import，见下）。',
      ' * 与 TS/Go 版同一套推导规则：同名字段合并、可选字段推断、嵌套对象拆子类型、数组元素合并、字段名归一化成合法标识符',
      ' *（即门户里的「JSON 转 TypeScript」「JSON 转 Go 结构体」），只是这里按 Java 的类型系统落到 Integer/Long/Double/List/内部类。'
    ];
    if (o.record) head.push(' * 当前是 record 模式（Java 16+）：访问器是组件名 id() 而不是 getId()，record 体内不能声明实例字段，'
      + (o.getters ? '你同时勾了 getters/setters —— 以 record 为准，getters 已忽略。' : 'getters/setters 未参与生成。'));
    else head.push(' * 当前是普通 class 模式：字段 private' + (o.getters ? '，已生成 getter/setter（Boolean 用 is 前缀，符合 JavaBean）。' : '，未勾 getters/setters，需要就回头勾上。'));
    head.push(' */');
    var L = head.concat(['']);
    if (o.pkg) L.push('package ' + o.pkg + ';');
    else L.push('// 未填包名：这个类落在默认包，实际项目入库前请补 package（多数构建工具不接受默认包）');
    L.push('');
    if (use.list || use.map) {
      if (use.list) L.push('import java.util.' + o.list + ';');
      if (use.map) L.push('import java.util.' + o.map + ';');
    } else L.push('// 样本里没有数组、也没有改用 Map 承接的空对象，因此没有 java.util 的 import');
    L.push('');
    L = L.concat(jRender(rootCls, { indent: 0, step: 4, record: o.record, getters: o.getters }, true));
    var itemCls = rootCls.fields.length ? rootCls.fields[0].type.item : null;
    if (Array.isArray(data)) {
      L.push('', '// 根不是对象而是数组：这里生成的是包装类 ' + rootCls.name + '，数组本身挂在字段 items 上。',
        '// 只想要元素类型的话，直接看 ' + (itemCls && itemCls.cls ? itemCls.cls.name : '（本份样本的元素是标量）') + '。');
    } else if (data === null || typeof data !== 'object') {
      L.push('', '// 根不是对象而是标量/null：这里生成的是包装类 ' + rootCls.name + '，值挂在字段 value 上（Java 不能给裸标量建类）。');
    }
    return L.join('\n');
  }

  // ---------- C#：属性 PascalCase，原 JSON 名靠属性标注保留；嵌套对象拍平成同命名空间的独立类型 ----------
  function csAttr(key, o, rec) {
    // record 的位置参数必须带 [property: ...] 目标，标注才会落到生成的属性上（否则只落在参数上，反序列化读不到）
    if (o.attr === 'stj') return (rec ? '[property: JsonPropertyName("' : '[JsonPropertyName("') + key.replace(/"/g, '\\"') + '")]';
    if (o.attr === 'njs') return (rec ? '[property: JsonProperty("' : '[JsonProperty("') + key.replace(/"/g, '\\"') + '")]';
    return '';
  }
  function csRender(cls, o) {
    var i0 = ind(o.indent), fs = fsOf(cls), L = [];
    if (o.record) {
      L.push(i0 + 'public record ' + cls.name + '(');
      for (var i = 0; i < fs.length; i++) {
        var a1 = csAttr(fs[i].f.key, o, true);
        L.push(ind(o.step) + (a1 ? a1 + ' ' : '') + fs[i].ty + ' ' + fs[i].name + (i === fs.length - 1 ? '' : ',') + jCmt(fs[i]));
      }
      if (!fs.length) L.push(ind(o.step) + '/* 样本里没有键：空 record */');
      L.push(i0 + ')');
      L.push(i0 + '{');
      L.push(i0 + '}');
      return L;
    }
    L.push(i0 + 'public class ' + cls.name);
    L.push(i0 + '{');
    for (var k = 0; k < fs.length; k++) {
      var at = csAttr(fs[k].f.key, o, false), cmts = [];
      if (at) L.push(ind(o.step) + at);
      else cmts.push('原 JSON 键 "' + fs[k].f.key + '"：未选属性标注，默认序列化器不会按原名匹配（System.Text.Json 用 PropertyNamingPolicy，Newtonsoft 用 ContractResolver）');
      cmts.push(fs[k].seen + ' → ' + fs[k].ty + '：' + fs[k].why);
      L.push(ind(o.step) + 'public ' + fs[k].ty + ' ' + fs[k].name + ' { get; set; }   // ' + short(cmts.join('；'), 220));
      L.push('');
    }
    L.push(i0 + '}');
    return L;
  }
  function csFile(rootCls, o, use, ctx, data) {
    var head = [
      '/*',
      ' * 由 NexTools「JSON 转 C#」生成 · 纯浏览器本地计算',
      ' * 依据只是你粘贴的这一份样本里出现过的值，不是接口的完备 Schema；样本没出现的取值组合不会体现在类型上，落地前对着接口文档复核。',
      ' * 空值：字段只出现过 null → object 并注释「需人工确认」；值类型字段（long/double/bool）在可选或见过 null 时加 ?，否则反序列化遇到 null 会炸。',
      ' * 类型冲突：同一位置混现多种类型 → C# 没有联合类型，退化成 object 并在「本次推导说明」里逐条点名，不静默取其一。',
      ' * 数字口径：出现小数 → double；整数 → long；布尔 → bool；字符串 → string；数组 → List<T>；空数组 → List<object>；',
      ' *           对象 → 独立类型；空对象 → Dictionary<string, object>（键未知时用映射表承接，与 Go 版 map[string]interface{} 同一取舍）。',
      ' * 字段名一律 ' + (o.record ? 'PascalCase（record 位置参数）' : 'PascalCase（属性）') + '，原 JSON 名靠'
      + (o.attr === 'stj' ? ' [JsonPropertyName]（System.Text.Json）' : o.attr === 'njs' ? ' [JsonProperty]（Newtonsoft.Json）' : ' 每行注释（未选属性标注）') + '保留。',
      ' * 与 TS/Go 版同一套推导规则：同名字段合并、可选字段推断、嵌套对象拆子类型、数组元素合并、字段名归一化成合法标识符',
      ' *（即门户里的「JSON 转 TypeScript」「JSON 转 Go 结构体」），只是这里按 C# 的类型系统落到 long/double/bool/List/Dictionary。',
      ' * 形态说明：嵌套对象拍平成同命名空间下的独立类型（不是内部类），与 TS/Go 版的扁平输出一致，也避开嵌套类型在 record 主构造里的作用域争议；需要内部类形态请手工内联。'
    ];
    if (o.record) head.push(' * 当前是 record 模式（C# 9+）：属性由位置参数生成，标注带 [property: ...] 目标；不用 getters/setters 样板。');
    if (!o.attr) head.push(' * 本文件没写属性标注：反序列化要靠命名策略或手工改，每行注释里留了原 JSON 键名做对照。');
    head.push(' */');
    var L = head.concat(['']);
    // using 必须在 namespace 之前，否则是编译错误
    if (use.list || use.map) L.push('using System.Collections.Generic;');
    if (o.attr === 'stj') L.push('using System.Text.Json.Serialization;');
    if (o.attr === 'njs') L.push('using Newtonsoft.Json;   // 需要 NuGet 包 Newtonsoft.Json');
    if (o.ns) L.push('namespace ' + o.ns);
    else L.push('// 未填命名空间：类型会落在全局命名空间，实际项目请补 namespace');
    var base = o.ns ? 4 : 0;
    if (o.ns) { L.push(''); L.push('{'); }
    L.push('');
    L = L.concat(csRender(rootCls, { indent: base, step: base + 4, record: o.record, attr: o.attr }));
    for (var i = 0; i < ctx.classes.length; i++) {
      if (ctx.classes[i] === rootCls) continue;
      L.push('');
      L.push(ind(base) + '// ---- 由嵌套对象「' + pathText(ctx.classes[i].path) + '」拆出的类型 ----');
      L = L.concat(csRender(ctx.classes[i], { indent: base, step: base + 4, record: o.record, attr: o.attr }));
    }
    if (o.ns) L.push('}');
    var itemCls = rootCls.fields.length ? rootCls.fields[0].type.item : null;
    if (Array.isArray(data)) {
      L.push('', '// 根不是对象而是数组：这里生成的是包装类 ' + rootCls.name + '，数组挂在 Items 上；',
        '// 想要裸数组的话把字段类型改成 List<' + (itemCls && itemCls.cls ? itemCls.cls.name : 'object') + '> 即可。');
    } else if (data === null || typeof data !== 'object') {
      L.push('', '// 根不是对象而是标量/null：这里生成的是包装类 ' + rootCls.name + '，值挂在 Value 上。');
    }
    return L.join('\n');
  }

  // ---------- 结果末尾的「本次推导说明」 ----------
  function explain(ctx, lang) {
    var L = ['', '===== 本次推导说明（样本里看到的值 → 推断类型 → 依据）====='];
    if (!ctx.rows.length) L.push('（样本里没有可推导的字段）');
    for (var i = 0; i < ctx.rows.length; i++) {
      L.push(pad(ctx.rows[i].path, 24) + pad(short(ctx.rows[i].seen, 18), 20) + '→ ' + pad(ctx.rows[i].ty, 24) + ctx.rows[i].why);
    }
    L.push('');
    if (ctx.flags.length) {
      L.push('—— 必须人工确认（工具没有替你猜）——');
      for (var k = 0; k < ctx.flags.length; k++) L.push(' - ' + ctx.flags[k].path + '（' + ctx.flags[k].seen + '）→ ' + ctx.flags[k].ty + '：' + ctx.flags[k].why);
    } else L.push('—— 未发现类型冲突、恒 null 或空容器退化：本份样本的推导链没有需要你手工收敛的字段。');
    L.push('');
    L.push('—— 能力边界 ——');
    L.push(' · 只按粘贴样本推断；同一字段多份样本（把样本写成对象数组贴进来）会合并，缺失的键标成可选。');
    L.push(' · ' + (lang === 'java' ? 'Java' : 'C#') + ' 没有联合类型，混型一律退化成 ' + (lang === 'java' ? 'Object' : 'object')
      + ' 并逐条点名，不做「一会 int 一会 string 就取第一个」的静默取舍。');
    L.push(' · 键名归一化：' + (lang === 'java' ? '字段 camelCase、类型 PascalCase' : '属性与类型一律 PascalCase')
      + '（与门户「命名风格转换」同口径）；撞名或撞上关键字时加后缀，原键名保留在注释/标注里。');
    if (lang === 'java') L.push(' · record 与 getters 同时勾选时以 record 为准；嵌套对象在两种模式下都挂在父类体内，一个 .java 文件即可编译。');
    return L.join('\n');
  }

  function analyze(v, lang, o) {
    if (!v || !v.trim()) throw new Error('先粘贴 JSON → 下一步：把接口返回的样本原样贴进来（同类样本可以写成数组一次贴多份，同名键会合并）→ 细节：输入框为空');
    var data;
    try { data = JSON.parse(v) } catch (e) {
      throw new Error('JSON 解析失败 → 下一步：先用门户里的『JSON 智能修复』把裸键、尾逗号、注释、单引号修好再粘回来 → 细节：' + firstLine(e));
    }
    var ctx = { used: {}, classes: [], rows: [], flags: [] };
    var t = infer([data], [o.name], ctx), rootCls;
    if (t.cls) rootCls = t.cls;
    else {
      // 根是数组/标量：包一层，字段名固定 items / value，并在代码尾部明说这只是包装
      ctx.used[o.name] = 1;
      rootCls = { name: o.name, path: [o.name], fields: [{ key: Array.isArray(data) ? 'items' : 'value', type: t, optional: false, count: 1, total: 1 }] };
      ctx.classes.unshift(rootCls);
    }
    var use = { list: 0, map: 0 };
    for (var i = 0; i < ctx.classes.length; i++) ctx.classes[i]._fs = fields(ctx.classes[i], lang, o, use, ctx);
    var code = lang === 'java' ? javaFile(rootCls, o, use, ctx, data) : csFile(rootCls, o, use, ctx, data);
    return { code: code, ex: explain(ctx, lang), clsName: rootCls.name };
  }

  // ================= 工具 1：JSON 转 Java =================
  H.def('JSON 转 Java', '开发工具', 'JSON 样本生成 Java 类或 record，逐字段附类型依据', 'J', {
    title: 'JSON → Java（class / record · 与 TS、Go 版同一套推导规则）',
    samples: ['{"id":42,"big":9000000000000,"price":9.9,"ok":true,"tag":null,"name":"张三","list":[1,2],"mixed":[1,"a"],'
      + '"obj":{"a":{"b":1}},"empty":{},"arr":[{"x":1},{"y":"2"}]}', 'Root', 'com.example.demo'],
    sampleSel: ['iface'],
    mount: function (el) {
      var last = { code: '' };
      el.innerHTML = '<textarea class="tool-in" rows="10" placeholder="粘贴 JSON 样本（对象最顺；根是数组或标量会生成包装类并说明）" aria-label="JSON 输入"></textarea>'
        + '<div class="tool-bar"><label class="tool-lbl">类名 <input class="tool-in" value="Root" placeholder="Root" aria-label="类名"></label>'
        + '<label class="tool-lbl">包名（可空） <input class="tool-in" value="" placeholder="com.example.demo" aria-label="包名"></label></div>'
        + '<div class="tool-bar">'
        + '<label class="tool-lbl"><input type="checkbox" class="tool-g" checked style="width:16px;height:16px"> 生成 getters/setters</label>'
        + '<label class="tool-lbl"><input type="checkbox" class="tool-r" style="width:16px;height:16px"> 用 record（Java 16+，勾了以 record 为准）</label>'
        + '<label class="tool-lbl"><input type="checkbox" class="tool-m" style="width:16px;height:16px"> 空对象改用 Map&lt;String, Object&gt;（默认退化成 Object）</label>'
        + '<label class="tool-lbl">容器类型 <select class="tool-sel"><option value="iface">java.util.List / java.util.Map（接口，推荐）</option>'
        + '<option value="impl">java.util.ArrayList / java.util.HashMap（实现类）</option></select></label>'
        + '</div>'
        + '<div class="tool-bar"><button class="primary tool-run">生成</button><button class="tool-copy">复制结果</button>'
        + '<button class="tool-dl">下载 .java</button></div><pre class="tool-out"></pre>';
      H.bind(el, function () {
        var cn = pascal((field(el, 0) || 'Root').trim());
        if (!cn) throw new Error('类名不能用 → 下一步：换成含 ASCII 字母的名字（如 OrderItem），Java 类名不能是纯中文或数字开头 → 细节：' + field(el, 0).trim());
        var rawPkg = (field(el, 1) || '').trim(), pkg = '';
        if (rawPkg) {
          if (!/^[A-Za-z_$][A-Za-z0-9_$]*(\.[A-Za-z_$][A-Za-z0-9_$]*)*$/.test(rawPkg)) {
            throw new Error('包名不合法 → 下一步：写成「小写段.小写段」，例如 com.example.demo（不能以数字或关键字开头、不能带连字符） → 细节：' + rawPkg);
          }
          pkg = rawPkg;
        }
        var impl = one(el, 'tool-sel').value === 'impl';
        var r = analyze(txt(el), 'java', {
          name: cn, pkg: pkg, getters: chk(el, '.tool-g'), record: chk(el, '.tool-r'), mapEmpty: chk(el, '.tool-m'),
          list: impl ? 'ArrayList' : 'List', map: impl ? 'HashMap' : 'Map'
        });
        last.code = r.code;
        H.set(el, r.code + '\n' + r.ex);
        // 文件名取类名：嵌套对象是内部类，不单独成文件，所以一个 .java 就够
        H.download(el, dlName(r.clsName, '.java'), function () {
          if (!last.code) throw new Error('还没有结果 → 下一步：先点「生成」 → 细节：下载按钮在首次生成前无内容可写');
          return last.code;   // 必须同步返回字符串
        });
      });
      H.bindCopy(el, function () { return last.code });
      H.download(el, 'Root.java', function () { throw new Error('还没有结果 → 下一步：先点「生成」再下载') });
    }
  });

  // ================= 工具 2：JSON 转 C# =================
  H.def('JSON 转 C#', '开发工具', 'JSON 样本生成 C# 类或 record，属性保留原 JSON 名', 'C', {
    title: 'JSON → C#（class / record · 与 TS、Go 版同一套推导规则）',
    samples: ['{"id":42,"big":9000000000000,"price":9.9,"ok":true,"tag":null,"name":"张三","list":[1,2],"mixed":[1,"a"],'
      + '"obj":{"a":{"b":1}},"empty":{},"arr":[{"x":1},{"y":"2"}]}', 'Root', 'NexTools.Demo'],
    sampleSel: ['stj'],
    mount: function (el) {
      var last = { code: '' };
      el.innerHTML = '<textarea class="tool-in" rows="10" placeholder="粘贴 JSON 样本（对象最顺；根是数组或标量会生成包装类并说明）" aria-label="JSON 输入"></textarea>'
        + '<div class="tool-bar"><label class="tool-lbl">类名 <input class="tool-in" value="Root" placeholder="Root" aria-label="类名"></label>'
        + '<label class="tool-lbl">命名空间（可空） <input class="tool-in" value="" placeholder="NexTools.Demo" aria-label="命名空间"></label></div>'
        + '<div class="tool-bar">'
        + '<label class="tool-lbl"><input type="checkbox" class="tool-r" style="width:16px;height:16px"> 用 record（C# 9+）</label>'
        + '<label class="tool-lbl">原 JSON 名标注 <select class="tool-sel"><option value="stj">[JsonPropertyName]（System.Text.Json）</option>'
        + '<option value="njs">[JsonProperty]（Newtonsoft.Json）</option><option value="none">不加标注（只在注释里保留原名）</option></select></label>'
        + '</div>'
        + '<div class="tool-bar"><button class="primary tool-run">生成</button><button class="tool-copy">复制结果</button>'
        + '<button class="tool-dl">下载 .cs</button></div><pre class="tool-out"></pre>';
      H.bind(el, function () {
        var cn = pascal((field(el, 0) || 'Root').trim());
        if (!cn) throw new Error('类名不能用 → 下一步：换成含 ASCII 字母的名字（如 OrderItem），C# 类型名不能是纯中文或数字开头 → 细节：' + field(el, 0).trim());
        var rawNs = (field(el, 1) || '').trim(), ns = '';
        if (rawNs) {
          if (!/^[A-Za-z_][A-Za-z0-9_]*(\.[A-Za-z_][A-Za-z0-9_]*)*$/.test(rawNs)) {
            throw new Error('命名空间不合法 → 下一步：用 PascalCase 分段，例如 NexTools.Demo（不能以数字开头、不能带连字符或空格） → 细节：' + rawNs);
          }
          ns = rawNs;
        }
        // C# 侧容器不给选项（List<T> / Dictionary<string, object> 是惯例写法），固定这两个名字
        var o = { name: cn, ns: ns, record: chk(el, '.tool-r'), attr: one(el, 'tool-sel').value, list: 'List', map: 'Dictionary' };
        var r = analyze(txt(el), 'cs', o);
        last.code = r.code;
        H.set(el, r.code + '\n' + r.ex);
        H.download(el, dlName(r.clsName, '.cs'), function () {
          if (!last.code) throw new Error('还没有结果 → 下一步：先点「生成」 → 细节：下载按钮在首次生成前无内容可写');
          return last.code;   // 必须同步返回字符串
        });
      });
      H.bindCopy(el, function () { return last.code });
      H.download(el, 'Root.cs', function () { throw new Error('还没有结果 → 下一步：先点「生成」再下载') });
    }
  });
})();
