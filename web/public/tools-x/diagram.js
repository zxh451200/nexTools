/* NexTools 门户 · Mermaid 两件套（TOOLS.md ⑳「Mermaid 流程图/时序图/架构图 live 编辑器」）
 * 依赖 vendor/nex-mermaid.js（Mermaid 12.2.0 单文件 IIFE，约 5.0 MB，MIT）→ 全局 NexMermaid。
 * 该包把各图类型的解析器全部内联（loader 是 Promise.resolve()，不再发请求），所以：点「渲染」时才懒加载，
 * 之后渲染过程不联网、不外发定义内容。支持哪些图类型不在前端猜——渲染后读
 * NexMermaid.getRegisteredDiagramsMetadata()，把包里真实注册的 detector 名单原样打出来。 */
(function () {
  var H = window.__nexH; if (!H) return;

  var KB = 1024;
  function fmtSize(n) {
    if (!(n >= 0)) return '未知';
    if (n < KB) return n + ' B';
    if (n < KB * KB) return (n / KB).toFixed(1) + ' KB';
    return (n / KB / KB).toFixed(2) + ' MB';
  }

  var LIB = 'vendor/nex-mermaid.js';
  var LIB_VER = 'Mermaid 12.2.0';
  // 当前 vendor/nex-mermaid.js 是 5,257,921 字节；写成固定文案，避免重新打包后数字对不上
  var LIB_SIZE = '约 5.0 MB';
  var libLoaded = false; // 只用于如实区分「本次是首次下载」还是「已在内存/缓存里」

  // 图类型 id → 中文名。id 与 nex-mermaid.js 里 detector 表的 key 逐个核过（见 fallback 名单），
  // 运行时优先用 getRegisteredDiagramsMetadata() 的实际结果，这份字典只负责翻成人话。
  var ID_ZH = {
    'flowchart-v2': '流程图', sequence: '时序图', classDiagram: '类图', stateDiagram: '状态图',
    er: 'ER 图', gantt: '甘特图', pie: '饼图', journey: '用户旅程图', quadrantChart: '象限图',
    timeline: '时间线', mindmap: '思维导图', gitGraph: '提交分支图', requirement: '需求图',
    xychart: 'XY 坐标图', block: '块图', packet: '数据包图', kanban: '看板', radar: '雷达图',
    sankey: '桑基图', c4: 'C4 架构图', architecture: '架构图', eventmodeling: '事件建模图',
    ishikawa: '鱼骨图', venn: '韦恩图', treemap: '矩形树图', treeView: '树视图', info: '信息图',
    usecase: '用例图', wardley: '沃德利地图', cynefin: 'Cynefin 域图', railroad: '铁路图',
    railroadEbnf: '铁路图（EBNF）', railroadAbnf: '铁路图（ABNF）', railroadPeg: '铁路图（PEG）',
    agentflow: '智能体流程', swimlane: '泳道图'
  };

  // 读不到运行时元数据时的兜底名单（同上，按包内 detector 抄的）
  var FALLBACK_IDS = ['agentflow', 'architecture', 'block', 'c4', 'classDiagram', 'cynefin', 'er',
    'eventmodeling', 'flowchart-v2', 'gantt', 'gitGraph', 'info', 'ishikawa', 'journey', 'kanban',
    'mindmap', 'packet', 'pie', 'quadrantChart', 'radar', 'railroad', 'railroadAbnf', 'railroadEbnf',
    'railroadPeg', 'requirement', 'sankey', 'sequence', 'stateDiagram', 'swimlane', 'timeline',
    'treemap', 'treeView', 'usecase', 'venn', 'wardley', 'xychart'];

  // 定义首行关键字 → 图类型 id；扫描时按关键字长度从长到短，保证 railroad-ebnf 不被 railroad 抢先
  var KEY_ID = [['sequenceDiagram', 'sequence'], ['classDiagram', 'classDiagram'], ['stateDiagram', 'stateDiagram'],
    ['erDiagram', 'er'], ['gitGraph', 'gitGraph'], ['quadrantChart', 'quadrantChart'], ['C4Container', 'c4'],
    ['C4Component', 'c4'], ['C4Deployment', 'c4'], ['C4Context', 'c4'], ['C4Dynamic', 'c4'], ['gantt', 'gantt'],
    ['requirement', 'requirement'], ['eventmodeling', 'eventmodeling'], ['architecture', 'architecture'],
    ['railroad-ebnf', 'railroadEbnf'], ['railroad-abnf', 'railroadAbnf'], ['railroad-peg', 'railroadPeg'],
    ['railroad', 'railroad'], ['mindmap', 'mindmap'], ['timeline', 'timeline'], ['journey', 'journey'],
    ['treemap', 'treemap'], ['treeView', 'treeView'], ['xychart', 'xychart'], ['ishikawa', 'ishikawa'],
    ['swimlane', 'swimlane'], ['agentflow', 'agentflow'], ['usecase', 'usecase'], ['cynefin', 'cynefin'],
    ['wardley', 'wardley'], ['kanban', 'kanban'], ['sankey', 'sankey'], ['packet', 'packet'], ['venn', 'venn'],
    ['radar', 'radar'], ['block', 'block'], ['pie', 'pie'], ['info', 'info'], ['flowchart', 'flowchart-v2'],
    ['graph', 'flowchart-v2']];
  var KEY_SORTED = KEY_ID.slice().sort(function (a, b) { return b[0].length - a[0].length });

  // 真正的定义从哪一行开始：跳过空行、%% 注释（含 %%{init}%% 指令行）以及开头的 --- front matter 整段
  function headLine(src) {
    var lines = String(src).replace(/\r\n?/g, '\n').split('\n'), i = 0;
    if (lines[0] && lines[0].trim() === '---') {
      for (i = 1; i < lines.length; i++) { if (lines[i].trim() === '---') { i++; break } }
    }
    for (; i < lines.length; i++) {
      var t = lines[i].trim();
      if (t && t.indexOf('%%') !== 0) return t;
    }
    return '';
  }

  function guessType(src) {
    var h = headLine(src);
    for (var i = 0; i < KEY_SORTED.length; i++) {
      var k = KEY_SORTED[i][0];
      if (h.indexOf(k) === 0) {
        var next = h.charAt(k.length);
        if (!next || !/[A-Za-z0-9_]/.test(next)) return { kw: k, id: KEY_SORTED[i][1], line: h };
      }
    }
    return { kw: '', id: '', line: h };
  }

  var idsFromApi = false; // 名单是从运行时元数据读的还是兜底抄的，提示里要分清，别谎称「实测」
  function registeredIds(M) {
    var ids = null;
    try {
      if (typeof M.getRegisteredDiagramsMetadata === 'function') {
        var meta = M.getRegisteredDiagramsMetadata();
        if (meta && meta.length) ids = meta.map(function (m) { return m && m.id });
      }
    } catch (e) { ids = null }
    if (!ids || !ids.length) { ids = FALLBACK_IDS; idsFromApi = false } else { idsFromApi = true }
    ids = ids.filter(function (x) { return x && x !== 'error' });
    if (!ids.length) { ids = FALLBACK_IDS.slice(); idsFromApi = false }
    return ids.sort();
  }

  function idsBlock(ids) {
    var named = ids.map(function (i) { return ID_ZH[i] ? i + '（' + ID_ZH[i] + '）' : i });
    var out = [];
    for (var i = 0; i < named.length; i += 4) out.push('  ' + named.slice(i, i + 4).join('、'));
    return out;
  }

  // 边界写法统一收在这里，两个工具都提示，别让用户以为本站等价于 mermaid.live
  function edges(typeIds) {
    return ['—— 能力边界 ——',
      '· 本包内置 ' + typeIds.length + ' 种图类型（名单见上，取自包内真实注册的 detector）。表外的类型和实验语法会报 '
        + '"No diagram type detected..."，那是包里没带这个解析器，不是你的写法问题。',
      '· 只做静态渲染：不联网取字体/图标，标签里的图标语法（fa: / icon:）要靠本机已装字体，缺字体就是空白或原样文字。',
      '· click 回调、link 下钻、tooltip 之类的交互不保证可用，也不会真的跳转或发请求。',
      '· 图里的文字由本机浏览器字体现场排版：导出的 SVG 拿到别的软件里，字形、断行、宽高都可能和这里不一样；'
        + 'useMaxWidth 让 SVG 用 width:100% + viewBox 自适应容器，要固定像素请用矢量软件导出。',
      '· 字号通过 themeVariables.fontSize 下发，流程图/时序图/类图/状态图等多数类型跟随；个别图类型自带默认字号，可能不跟着变。',
      '· 节点多时（约 200 个以上）布局会明显变慢甚至卡住标签页，建议拆图或用 subgraph 分组。',
      '· 定义文本只在本机处理，不发接口、不上传；「渲染」按钮之外不会有任何网络请求（除了首次载入这个 5 MB 依赖本身）。'].join('\n');
  }

  function loadLib() {
    return H.need(LIB, 'NexMermaid').then(function (M) {
      if (!M || typeof M.render !== 'function') {
        throw new Error(LIB + ' 加载完了但没拿到 NexMermaid.render，请刷新页面重试（脚本可能被缓存成了旧版本）');
      }
      libLoaded = true;
      return M;
    });
  }

  function copyText(s) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(s).then(function () { return true }, function () { return manualCopy(s) });
    }
    return Promise.resolve(manualCopy(s));
  }
  function manualCopy(s) {
    var ta = document.createElement('textarea');
    ta.value = s; ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select();
    var ok = false;
    try { ok = document.execCommand('copy') } catch (e) { ok = false }
    document.body.removeChild(ta);
    return !!ok;
  }

  var PREVIEW_NAME = 'Mermaid 图表预览';
  var seq = 0; // 渲染 id 必须每次唯一，且不能以数字开头（mermaid 拿它当 CSS 前缀）

  // ———————————————————————————————————————————————————————————————— 1. 实时预览
  H.def(PREVIEW_NAME, '设计工具', '粘贴 Mermaid 定义，本机渲染成 SVG 图（首次载入约 5 MB）', '▩', {
    title: 'Mermaid 图表预览（本机渲染 SVG · 不联网不外发）',
    samples: ['flowchart TD\n    A[开始] --> B{参数校验}\n    B -->|通过| C[写入数据库]\n    B -->|不通过| D[返回 400]\n    C --> E\n    subgraph SG1[后处理]\n        E[汇总统计] --> F[生成报表]\n    end\n    D --> G((结束))\n    F --> G', '16'],
    sampleSel: ['default'],
    mount: function (el) {
      el.innerHTML = '<textarea class="tool-in" rows="12" spellcheck="false" aria-label="Mermaid 定义" '
        + 'placeholder="粘贴 Mermaid 定义，第一行写图类型，例如 flowchart TD / sequenceDiagram / stateDiagram-v2 / erDiagram / gantt / pie / timeline / mindmap / quadrantChart；想拿现成的去「Mermaid 模板速查」"></textarea>'
        + '<div class="tool-bar">'
        + '<label class="tool-lbl">主题 <select class="tool-sel" aria-label="主题">'
        + '<option value="default" selected>default 默认</option><option value="forest">forest 森林</option>'
        + '<option value="dark">dark 深色</option><option value="neutral">neutral 中性</option></select></label>'
        + '<label class="tool-lbl">字号 <input class="tool-num" type="number" value="16" min="10" max="40" step="1" style="width:72px" aria-label="字号像素"> px</label>'
        + '<button class="primary tool-run">渲染</button>'
        + '<button class="tool-copy">复制 SVG</button>'
        + '<button class="tool-dl">下载 SVG</button>'
        + '</div>'
        + '<pre class="tool-out"></pre>'
        + '<div class="tool-out" style="background:#fff;overflow:auto"><div id="mmdPrev" style="min-height:44px"></div></div>';
      // 注意：预览框也带 .tool-out，且刻意排在 <pre> 之后 —— H.set / H.bind 的报错都写在第一个 .tool-out（即 pre）里，
      // 直接 H.set 到预览框会把画好的图一起清掉。
      var ta = el.querySelector('textarea.tool-in'), sel = el.querySelector('select'),
        fsEl = el.querySelector('input.tool-num'), prev = el.querySelector('#mmdPrev');
      var svgText = '', ids = FALLBACK_IDS;

      H.bind(el, function () {
        svgText = '';
        if (prev) prev.innerHTML = ''; // 先清掉上一张，免得校验/渲染失败时旧图还在框里，看着像成功了
        var src = (ta.value || '').trim();
        if (!src) throw new Error('先粘贴一段 Mermaid 定义（第一行是图类型关键字），或到「Mermaid 模板速查」复制一段');
        if (src.length > 20000) {
          throw new Error('定义已 ' + fmtSize(src.length) + '，超过约 20 KB：节点太多会把标签页卡死，请拆成几张图或删掉冗余分支');
        }
        var theme = (sel && sel.value) || 'default';
        var px = Math.round(Number(fsEl && fsEl.value));
        if (!(px >= 10) || px > 40) px = 16; // 「清空输入」会把数字框也清空，这时退回默认 16px
        var wasLoaded = libLoaded; // loadLib 会把它置真，所以要在调用前记下这次到底有没有真的下载
        H.set(el, '正在渲染…\n首次点渲染要现场下载 ' + LIB + '（' + LIB_SIZE + '，' + LIB_VER + '，MIT），慢网请稍候几秒；'
          + '之后走浏览器缓存。定义内容全程在本机处理，不上传。');
        return loadLib().then(function (M) {
          var guess = guessType(src);
          M.initialize({
            startOnLoad: false,
            securityLevel: 'strict',
            theme: theme,
            themeVariables: { fontSize: px + 'px' }
          });
          var id = 'nexmmd' + (++seq).toString(36) + Date.now().toString(36);
          return M.render(id, src).then(function (r) {
            var s = r && r.svg;
            if (!s || s.indexOf('<svg') < 0) {
              throw new Error('Mermaid 只回了空壳、没有 SVG：定义里多半只有图类型关键字却没有节点，请补完整再渲染');
            }
            svgText = s;
            if (prev) prev.innerHTML = s;
            ids = registeredIds(M);
            if (prev && r.bindFunctions) { try { r.bindFunctions(prev) } catch (e) { /* 交互绑定失败不影响静态图 */ } }
            var node = prev && prev.querySelector('svg');
            var vb = (node && node.getAttribute('viewBox')) || '未给出';
            var els = node ? node.querySelectorAll('*').length : 0;
            var type = (r && r.diagramType) || guess.id || '未知';
            var zh = ID_ZH[type] ? '（' + ID_ZH[type] + '）' : '';
            var bytesLen = H.bytes(s).length;
            var dlName = 'mermaid-' + String(type || 'diagram').replace(/[^A-Za-z0-9_-]/g, '') + '.svg';
            H.set(el, [
              '图类型  : ' + type + zh + '；首行「' + (guess.line || '') + '」'
                + (guess.id && guess.id !== type ? '（首行关键字判为 ' + guess.id + '，实际由包内 detector 定为 ' + type + '）' : ''),
              '输出    : SVG ' + fmtSize(bytesLen) + '（' + bytesLen + ' 字节 / ' + s.length + ' 字符），viewBox ' + vb + '，内含 ' + els + ' 个元素',
              '样式    : 主题 ' + theme + '，字号 ' + px + 'px（经 themeVariables.fontSize 下发）',
              '依赖    : ' + LIB + '（' + LIB_VER + '，MIT，' + LIB_SIZE + '）——'
                + (wasLoaded ? '本会话此前已载入，这次走缓存/内存，没有新增下载' : '本次为首次载入，已下载一次'),
              '下载    : 「下载 SVG」存为 ' + dlName + '；「复制 SVG」把整段 <svg> 源码放进剪贴板',
              '',
              '—— 本包内置的图类型（' + ids.length + ' 种，' + (idsFromApi ? '读自 getRegisteredDiagramsMetadata，即运行时真实注册表' : '按包内 detector 抄的兜底名单，运行时 API 没返回数据') + '）——',
              '  ' + ids.join('、'),
              '',
              edges(ids)
            ].join('\n'));
            H.download(el, dlName, function () {
              if (!svgText) throw new Error('先点「渲染」出一张图，再下载');
              return new Blob([svgText], { type: 'image/svg+xml;charset=utf-8' });
            });
          }, function (e) {
            if (prev) prev.innerHTML = '';
            var m = H.errText(e) || '渲染失败';
            ids = registeredIds(M);
            throw new Error(m + '\n\n排查：① 第一行的图类型关键字在不在下面这份清单里；② 括号/引号是否成对（节点写法 A[文字] B{判断} C((结束))）；'
              + '③ mindmap、timeline 靠缩进分层，别混用 Tab；④ 语法细节以 ' + LIB_VER + ' 为准，更新的写法本站可能不支持。'
              + '\n\n本包内置 ' + ids.length + ' 种图类型：\n' + idsBlock(ids).join('\n'));
          });
        });
      });
      H.bindCopy(el, function () { return svgText });

      H.set(el, '用法：粘贴 Mermaid 定义 → 选主题/字号 → 点「渲染」，图显示在下面白色框里，可复制或下载 SVG。\n'
        + '从「Mermaid 模板速查」跳过来的话：模板已在你剪贴板里，直接 Ctrl+V 粘贴到上面的框。\n\n'
        + '体积提醒：' + LIB + ' 是 ' + LIB_VER + ' 的单文件包（' + LIB_SIZE + '），不进首屏，'
        + '只有你点「渲染」才下载一次，之后走浏览器缓存。\n'
        + '边界提醒：纯本地静态渲染，不联网、不外发；能画哪些图以渲染后打印的 detector 清单为准，'
        + '表外的类型会直接报语法错。');
    }
  });

  // ———————————————————————————————————————————————————————————————— 2. 模板速查
  var TPL = [
    {
      v: 'flowchart', label: '流程图 flowchart TD',
      tip: '方框 A[文字]、判断 B{文字}、圆头 C((文字))；箭头 -->，条件写在竖线里 -->|文字|；subgraph id[标题] … end 分组。',
      src: ['flowchart TD',
        '    A[开始] --> B{参数校验}',
        '    B -->|通过| C[写入数据库]',
        '    B -->|不通过| D[返回 400]',
        '    C --> E',
        '    subgraph SG1[后处理]',
        '        E[汇总统计] --> F[生成报表]',
        '    end',
        '    D --> G((结束))',
        '    F --> G'].join('\n')
    },
    {
      v: 'sequence', label: '时序图 sequenceDiagram',
      tip: 'participant U as 名字 起别名；->> 实线请求、-->> 虚线返回；alt/else/end 分支，opt/end 可选，loop/end 循环，Note over A,B: 文字。',
      src: ['sequenceDiagram',
        '    autonumber',
        '    participant U as 用户',
        '    participant G as 网关',
        '    participant S as 订单服务',
        '    U->>G: 提交订单',
        '    G->>S: 校验库存',
        '    S-->>G: 库存充足',
        '    G-->>U: 下单成功',
        '    Note over G,S: 库存扣减走异步任务',
        '    alt 库存不足',
        '        S-->>G: 返回缺货',
        '        G-->>U: 提示库存不足',
        '    end'].join('\n')
    },
    {
      v: 'state', label: '状态图 stateDiagram-v2',
      tip: '[*] 是初/终止态；A --> B: 事件名 写转移；下一行「状态名: 显示文字」给状态加描述。状态 ID 用英文，描述可以中文。',
      src: ['stateDiagram-v2',
        '    [*] --> Draft',
        '    Draft: 草稿',
        '    Review: 待审核',
        '    Published: 已发布',
        '    Archived: 已归档',
        '    Draft --> Review: 提交',
        '    Review --> Published: 审核通过',
        '    Review --> Draft: 退回修改',
        '    Published --> Archived: 下线',
        '    Archived --> [*]'].join('\n')
    },
    {
      v: 'class', label: '类图 classDiagram',
      tip: 'class 名 { … } 列成员，+ 公开 / - 私有，方法写 名(参数) 返回类型；<|-- 继承，--> 关联，..> 依赖。类名与成员建议用英文。',
      src: ['classDiagram',
        '    class Animal {',
        '        +String name',
        '        +int age',
        '        +move() void',
        '    }',
        '    class Dog {',
        '        +bark() void',
        '    }',
        '    class Bone {',
        '        +String flavor',
        '    }',
        '    Animal <|-- Dog',
        '    Dog "1" --> "*" Bone : likes'].join('\n')
    },
    {
      v: 'er', label: 'ER 图 erDiagram',
      tip: '||--o{ 表示「一对零或多」，|o--|| 之类自由组合；实体块里每行「类型 字段名 键」，键可写 PK / FK / UK。实体名与字段建议用英文。',
      src: ['erDiagram',
        '    USER ||--o{ ORDER : places',
        '    ORDER ||--|{ ORDER_ITEM : contains',
        '    USER {',
        '        int id PK',
        '        string name',
        '        string email',
        '    }',
        '    ORDER {',
        '        int id PK',
        '        int userId FK',
        '        date createdAt',
        '        string status',
        '    }',
        '    ORDER_ITEM {',
        '        int qty',
        '        float price',
        '    }'].join('\n')
    },
    {
      v: 'gantt', label: '甘特图 gantt',
      tip: 'dateFormat 定输入格式、axisFormat 定坐标轴；section 分栏；任务行「名称 :标签, 任务id, 开始, 工期」，开始可用 after 某任务id，标签有 done / active / crit。',
      src: ['gantt',
        '    title 项目排期',
        '    dateFormat YYYY-MM-DD',
        '    axisFormat %m-%d',
        '    section 需求',
        '        需求评审 :done, r1, 2026-01-05, 3d',
        '        方案确认 :active, r2, after r1, 2d',
        '    section 开发',
        '        后端接口 :dev1, after r2, 7d',
        '        前端联调 :dev2, after dev1, 5d',
        '    section 上线',
        '        灰度发布 :crit, rel1, after dev2, 2d',
        '        全量上线 :rel2, after rel1, 1d'].join('\n')
    },
    {
      v: 'pie', label: '饼图 pie',
      tip: 'showData 让扇区标签带上数值；每行「名称 : 数值」，数值不必凑成 100，Mermaid 自己按比例算。',
      src: ['pie showData',
        '    title 流量来源',
        '    "搜索" : 42',
        '    "直接访问" : 25',
        '    "外部链接" : 18',
        '    "社交媒体" : 15'].join('\n')
    },
    {
      v: 'timeline', label: '时间线 timeline',
      tip: '「时间 : 事件」，同一时间点多件事就再补一个冒号段；缩进只是可读性，不靠缩进分层。',
      src: ['timeline',
        '    title 产品演进',
        '    2021 : 立项 : 完成原型',
        '    2022 : 内测发布 : 首批 100 个用户',
        '    2023 : 正式版 : 支持多端',
        '    2025 : 重构为工具门户'].join('\n')
    },
    {
      v: 'mindmap', label: '思维导图 mindmap',
      tip: '靠缩进（每级 2 空格，别混 Tab）表达层级；root((文字)) 是中心节点，形状可换 id[文字] / id(文字) / id{{文字}}。',
      src: ['mindmap',
        '  root((NexTools))',
        '    开发工具',
        '      JSON 格式化',
        '      正则测试',
        '    图像处理',
        '      图片压缩',
        '      图片裁剪',
        '    文档处理',
        '      PDF 合并',
        '      PDF 拆分'].join('\n')
    },
    {
      v: 'quadrant', label: '象限图 quadrantChart',
      tip: 'x-axis / y-axis 用「低 --> 高」给两端命名；quadrant-1 右上、2 左上、3 左下、4 右下；点位写「名称: [x, y]」，坐标 0~1。',
      src: ['quadrantChart',
        '    title 需求优先级象限',
        '    x-axis 投入低 --> 投入高',
        '    y-axis 价值低 --> 价值高',
        '    quadrant-1 重点做',
        '    quadrant-2 先做',
        '    quadrant-3 顺手做',
        '    quadrant-4 暂缓',
        '    Login: [0.3, 0.8]',
        '    Export: [0.7, 0.6]',
        '    Theme: [0.2, 0.3]',
        '    Tagging: [0.8, 0.25]'].join('\n')
    }
  ];

  H.def('Mermaid 模板速查', '开发工具', '10 段可直接复制的 Mermaid 定义模板（' + LIB_VER + ' 语法）', '≣', {
    title: 'Mermaid 模板速查（' + LIB_VER + ' · 复制即可渲染）',
    sampleSel: ['gantt'],
    mount: function (el) {
      var opts = TPL.map(function (p) {
        return '<option value="' + H.escHtml(p.v) + '">' + H.escHtml(p.label) + '</option>';
      }).join('');
      el.innerHTML = '<div class="tool-bar">'
        + '<label class="tool-lbl">模板 <select class="tool-sel" aria-label="模板类型">' + opts + '</select></label>'
        + '<button class="primary tool-run">查看模板</button>'
        + '<button class="tool-copy">复制模板</button>'
        + '<button type="button" id="mmdOpen">在「Mermaid 图表预览」里打开</button>'
        + '</div>'
        + '<pre class="tool-out"></pre>';
      var sel = el.querySelector('select'), openBtn = el.querySelector('#mmdOpen');

      function cur() {
        for (var i = 0; i < TPL.length; i++) if (TPL[i].v === sel.value) return TPL[i];
        return TPL[0];
      }
      function show() {
        var p = cur();
        H.set(el, ['【' + p.label + '】', '语法要点：' + p.tip, '', p.src, '', '—— 用法 ——',
          '· 「复制模板」和「在「Mermaid 图表预览」里打开」都只取上面那段定义，不含语法要点与用法说明。',
          '· 点第二个按钮会先把模板写进剪贴板，再跳预览页（页面会重新加载）；到预览页在定义框里 Ctrl+V 粘贴，然后点「渲染」。',
          '· 跳转只带工具名，不带你的内容；模板是本站内置的，不算私密数据。',
          '· 预览页首次渲染要现场下载 ' + LIB + '（' + LIB_SIZE + '，' + LIB_VER + '），之后走浏览器缓存。',
          '· 改文字随意，但别动第一行的图类型关键字；更多类型见预览页渲染后打印的「本包内置图类型」清单。',
          '· 类图 / ER 图的类名、字段名建议保持英文（解析器对这些位置的标识符只认 ASCII），显示中文请改用流程图节点文字或时序图别名。'].join('\n'));
      }
      sel.onchange = show;
      H.bind(el, show);
      H.bindCopy(el, function () { return cur().src });
      openBtn.onclick = function () {
        var t = cur().src;
        copyText(t).then(function (ok) {
          if (!ok) {
            toast('剪贴板不可用：请点「复制模板」或手动选中模板文字，再自己打开「Mermaid 图表预览」');
            return;
          }
          location.href = location.origin + location.pathname + '?t=' + encodeURIComponent(PREVIEW_NAME);
        });
      };
      show();
    }
  });
})();
