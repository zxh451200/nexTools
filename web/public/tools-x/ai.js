/* NexTools 门户 · 分组「AI 工具」（TOOLS.md ⑨）：15 个工具共用同一个后端代理 /api/v1/portal/ai/chat，
 * 每个只做「固定 system + 用户输入」的薄封装；模型、密钥、限流都在后端，本文件不含任何凭据或外部域名。 */
(function () {
  var H = window.__nexH;
  if (!H) return;
  var API = '/api/v1/portal/ai/chat', LIMIT = 8000;

  function ask(prompt, system, temp) {
    return fetch(API, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ prompt: prompt, system: system, temperature: temp })
    }).catch(function () {
      // fetch 本身 reject 只可能是后端没起或断网，与业务错误分开报，否则用户会以为提示词写错了
      throw new Error('后台服务未启动或网络不通：请确认后端已运行（go run ./cmd/server）后重试');
    }).then(function (resp) {
      return resp.text().then(function (txt) {
        var j = null;
        try { j = JSON.parse(txt) } catch (e) { }
        var msg;
        if (j && (j.message || j.reason)) msg = j.message || j.reason;
        else {
          var excerpt = txt ? txt.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120) : '';
          msg = excerpt ? '响应不是 JSON（多半是后端没起或请求被静态服务拦下）；原文片段：' + excerpt : 'HTTP ' + resp.status;
        }
        if (resp.status === 429 || /too_many|频繁/.test(msg)) {
          var ra = resp.headers && resp.headers.get('Retry-After');
          throw new Error('触发限流：本接口按来源 IP 计数，每分钟 20 次。' + (ra ? '请 ' + ra + ' 秒' : '请过 1 分钟') + '后再点「生成」。后端原文：' + msg);
        }
        // 后端文案已被 config/locales 覆盖成中文，只测 key 名永远不会命中（2026-10-19 实测）。
        // 两种都认：命中就把"站长该设哪个变量"这句可执行指引说清楚，而不是笼统一句 400。
        if (/ai_not_configured|上游还没配置|NEXADMIN_PORTAL_AI_KEY/i.test(msg)) {
          throw new Error('站点还没接入模型：请站长在服务端配置 NEXADMIN_PORTAL_AI_KEY，按需再加 NEXADMIN_PORTAL_AI_BASE_URL 与 NEXADMIN_PORTAL_AI_MODEL，然后重启服务；任一 OpenAI 兼容上游均可。（后端原话：' + msg + '）');
        }
        if (!resp.ok || (j && j.code !== 0)) throw new Error('服务返回 ' + resp.status + '：' + msg);
        var c = j && j.data && j.data.content;
        if (c == null || String(c).trim() === '') throw new Error('上游返回空内容，请调整输入后重试');
        return String(c).trim();
      });
    });
  }

  function selHtml(s) {
    return '<label class="tool-lbl">' + H.escHtml(s.label) + ' <select class="tool-sel">'
      + s.items.map(function (it) { return '<option>' + H.escHtml(it) + '</option>' }).join('')
      + '</select></label>';
  }

  function mountFor(system, opts) {
    return function (el) {
      el.innerHTML = '<textarea class="tool-in" rows="' + (opts.rows || 6) + '" placeholder="'
        + H.escHtml(opts.ph || '输入内容后点击生成') + '" aria-label="AI 输入"></textarea>'
        + '<div class="tool-bar">' + (opts.sel ? selHtml(opts.sel) : '')
        + '<label class="tool-lbl">温度 <input class="tool-num" type="number" min="0" max="2" step="0.1" value="'
        + (opts.temp == null ? 0.7 : opts.temp) + '" style="width:70px"></label>'
        + '<button class="primary tool-run">生成</button><button class="tool-copy">复制结果</button></div>'
        + '<pre class="tool-out"></pre>';
      H.bind(el, function () {
        var raw = el.querySelector('.tool-in').value.trim();
        if (!raw) throw new Error('请先输入内容');
        var extra = opts.sel ? el.querySelector('.tool-sel').value : '';
        var prompt = opts.build ? opts.build(raw, extra) : (extra ? raw + '\n\n【' + opts.sel.label + '】' + extra : raw);
        if (prompt.length > LIMIT) throw new Error('内容太长（' + prompt.length + ' 字，上限 ' + LIMIT + '）：请拆成几段分别生成');
        var tv = Number(el.querySelector('.tool-num').value), def = opts.temp == null ? 0.7 : opts.temp;
        var temp = (el.querySelector('.tool-num').value.trim() !== '' && tv >= 0 && tv <= 2) ? tv : def;
        var btn = el.querySelector('.tool-run'), label = btn.textContent;
        btn.disabled = true; btn.textContent = '生成中…';
        H.set(el, '生成中…（通常 3-30 秒）');
        return ask(prompt, system, temp).then(function (r) {
          btn.disabled = false; btn.textContent = label;
          H.set(el, opts.footer ? r + '\n\n' + opts.footer : r);
        }, function (e) {
          btn.disabled = false; btn.textContent = label;
          throw e;
        });
      });
      H.bindCopy(el);
    };
  }

  function mkAi(name, desc, icon, system, opts) {
    H.def(name, 'AI 工具', desc, icon, {
      title: opts.title || name + '（后端代理 /portal/ai/chat）',
      sample: opts.sample,
      mount: mountFor(system, opts)
    });
  }

  mkAi('AI 摘要', '长文一键提炼要点，可选列表、一句话或分层结构', '≡',
    '你是严谨的摘要引擎。只依据给定原文概括，禁止编造原文没有的信息、禁止评价原文。输出纯文本：先一行「字数：原文约 N 字」，再按用户指定的形态给出摘要，不要开场白与结尾客套。',
    {
      ph: '粘贴需要摘要的文章、会议记录或长消息', rows: 10, temp: 0.2,
      sel: { label: '形态', items: ['要点列表（3-5 条）', '一句话概述（不超过 40 字）', '分层摘要（总述 + 分支要点）'] },
      sample: '本周产品例会结论：新版门户首屏加载从 2.4 秒降到 1.1 秒，主要靠静态资源分包和接口合并；工具目录已有 120 余个工具上线，其中文档处理类反馈最多，集中在 PDF 拆分失败；移动端访问量占比升到 47%，因此所有新工具必须先保证手机上可用。技术侧提出两个风险，一是第三方依赖许可证还没逐一核查，二是 AI 代理端点没有密钥的情况下会被刷接口。下周优先级：先补齐依赖许可证清单，再给代理端点加按 IP 限流，最后启动第二批工具的文案校对。',
      build: function (v, m) { return '摘要形态：' + m + '\n\n原文：\n' + v }
    });

  mkAi('AI 改写润色', '保持原意重写，修顺语病、统一语气与句式', '✎',
    '你是中文编辑。在不改变原意、不增删事实的前提下润色文本：消除语病与重复、统一人称与语气、把长句拆短、被动改主动。输出纯文本，第一段为润色后的全文，然后空一行以「改动说明：」逐条列出主要改动（不超过 5 条），不要额外客套。',
    {
      ph: '粘贴需要润色的段落', rows: 8, temp: 0.4,
      sel: { label: '力度', items: ['轻度：只修语病和标点', '中度：调整句式与段落', '深度：重写表达但保留原意'] },
      sample: '对于这个问题的话，我们这边是觉得可以被考虑的，因为如果说用户的体验不好的话，那么其实就是会造成一个比较明显的流失的情况发生，所以说建议是需要去进行优化处理的。',
      build: function (v, m) { return '润色力度：' + m + '\n\n待润色文本：\n' + v }
    });

  mkAi('AI 翻译', '中英互译，自动判断方向并保留术语与格式', '文',
    '你是中英互译译者。先判断方向：中文为主译成英文，英文为主译成中文；同一段混排时只翻译占少数的语言。要求：忠实原意，术语首次出现用「译法（原文）」标注，保留列表、编号、代码与占位符等格式，不解释语法。输出纯文本：第一行「方向：中 → 英」或「方向：英 → 中」，空一行后给出译文全文，不再附加其他内容。',
    {
      ph: '粘贴中文或英文原文（自动判断方向）', rows: 8, temp: 0.3,
      sample: '网关会拒绝没有有效令牌（bearer token）的请求，请先刷新会话，再重新执行这次部署。'
    });

  mkAi('AI 语法纠错', '挑出拼写、标点、语病并给出修正后的全文', '✓',
    '你是校对员，检查中文与英文混排文本的拼写、标点、错别字、语法搭配与格式不一致。只改语言错误，不改写风格、不增删信息。输出纯文本三段：第一段「修正后」给出完整改正文本；第二段「问题清单」逐条写成「原文 → 修正：原因」，没有问题时写「未发现语言错误」；不要输出任何前言。',
    {
      ph: '粘贴需要校对的稿件', rows: 8, temp: 0.1,
      sample: '他使我的完成了这份报告，并且把结果发给了客户那边。其实现阶段最大的困难是,人员不足;不过我们相信只要努里就一定额可以克服的。',
      footer: '纠错只看语言层面，事实与专业术语仍需人工确认。'
    });

  mkAi('AI 扩写', '把要点、短句或大纲补足成成段文字', '⊕',
    '你是扩写助手。基于用户给出的素材补足细节、例子、数据占位（用「示例数据」标注，不得伪装成真实数字）与过渡句，让成文逻辑完整。不得改变立场、不得引入素材之外的新主张。输出纯文本：先一行「扩写方向」，再给出正文；正文按用户指定的长度控制，偏差不超过 20%。',
    {
      ph: '写一句要点、一段话或大纲，让模型补足', rows: 6, temp: 0.8,
      sel: { label: '长度', items: ['约 150 字', '约 300 字', '约 600 字'] },
      sample: '静态门户改版后首屏更快、移动端占比上升，但第三方依赖许可证没查完，存在合规风险。',
      build: function (v, m) { return '目标长度：' + m + '\n\n素材：\n' + v }
    });

  mkAi('AI 标题生成', '一次给 5 条候选标题，覆盖不同切入角度', '⚑',
    '你是标题策划。为同一主题产出 5 条候选标题，每条不超过 22 个字，5 条切入角度必须不同（如数字式、疑问式、利益点式、悬念式、直述式）。禁止标题党虚假承诺、禁止堆砌感叹号、不使用 Markdown。输出纯文本 5 行，格式「1. 标题 —— 角度说明」，不要其他内容。',
    {
      ph: '写清主题与受众，例如「给技术站长写门户性能优化文章的标题」', rows: 4, temp: 0.9,
      sample: '主题：中小团队如何把官网首屏加载从 2 秒压到 1 秒；受众：站长和前端同事；发布渠道：技术公众号。'
    });

  mkAi('AI 风格转换', '同一内容改成正式、口语、学术或营销风格', '⇄',
    '你是语体转换引擎。把用户文本整体改写为目标风格，事实与信息点保持不变：正式=公文式陈述、无语气词；口语=短句、第二人称、像当面解释；学术=术语与限定语、含「结果表明」类表述、不夸大；营销=利益点前置、有节奏、避免空洞形容词。输出纯文本：第一行「目标风格：X」，空一行给出改写全文，最后空一行以「风格要点：」列 2-3 条。',
    {
      ph: '粘贴需要转换风格的原文', rows: 7, temp: 0.6,
      sel: { label: '目标风格', items: ['正式', '口语', '学术', '营销'] },
      sample: '我们这个降噪耳机在地铁环境下能把背景噪音降低大约 28 分贝，续航 30 小时，充电 10 分钟能听 4 小时。',
      build: function (v, m) { return '目标风格：' + m + '\n\n原文：\n' + v }
    });

  mkAi('AI 口吻转换', '调整说话人的态度与温度，用于回复客户或同事', '☺',
    '你是措辞顾问。只调整文本的口吻与情绪温度，信息、诉求和立场不变；不添加未提供的承诺、时间或赔偿。输出纯文本：改写后的文本，然后空一行以「口吻提示：」说明 1-2 处关键措辞变化及原因。',
    {
      ph: '粘贴要改口吻的话，例如一句生硬的回复', rows: 5, temp: 0.7,
      sel: { label: '口吻', items: ['亲切共情', '专业克制', '幽默轻松', '坚定直接', '鼓励推动'] },
      sample: '这个需求做不了，你们提交的资料太少，我们也懒得再问了，等你们补齐了再说。',
      build: function (v, m) { return '目标口吻：' + m + '\n\n原文：\n' + v }
    });

  mkAi('AI 变量与项目命名', '把中文语义变成规范的代码标识符与项目名', 'λ',
    '你是命名规范助手。根据中文语义给出标识符，必须符合所选风格且只使用 ASCII 字母、数字与分隔符，不使用拼音缩写歧义项（必要时在说明里给出中文对应）。语义不明的地方选择最通用的词，禁止无意义后缀如 Data2、UtilEx。输出纯文本：先给 3 个候选（每行一个，主推荐放第一行，不加编号），空一行后「说明：」逐条写各候选适用语境与词义拆解。',
    {
      ph: '用中文描述这个名字要表达什么，例如「用户下单后待支付的订单集合」', rows: 4, temp: 0.3,
      sel: { label: '风格', items: ['小驼峰（JS/Java 变量）', '大驼峰（类与组件）', '下划线（Python/数据库列）', '短横线（CSS 类名/文件名）', '全大写（常量与枚举）'] },
      sample: '用户下单之后还没付款、需要超时自动取消的那批订单',
      build: function (v, m) { return '命名风格：' + m + '\n\n语义：' + v }
    });

  mkAi('AI 正则生成', '描述匹配需求，直接得到可用正则与一句说明', '∑',
    '你是正则表达式生成器。按用户描述的匹配需求写出一个正则，使用 JavaScript（ES2020）语法，字符串用单引号示例，需要全局匹配时带 g 标志。只输出两行：第一行仅放正则本身（不含斜杠、不含代码块标记、不含任何解释），第二行以「说明：」开头用一句话讲清匹配范围与关键分组。禁止输出第三行，禁止举例测试数据。',
    {
      ph: '描述要匹配什么，例如「中国大陆手机号，可带 +86 前缀」', rows: 4, temp: 0.1,
      sample: '匹配形如 2026-10-18 的日期，要求月份 01-12、日期 01-31，允许用 / 或 - 分隔，且能整段独占一行时匹配',
      footer: '用法：复制到「正则测试」工具里验证；行首行尾锚点与大小写标志请按实际数据调整。'
    });

  mkAi('AI SQL 生成', '自然语言描述查询，产出可读 SQL 草稿', '⌗',
    '你是 SQL 生成器，默认方言 MySQL 8。根据用户的中文需求写查询：表名列名用反引号，包含必要 JOIN、WHERE、GROUP BY、ORDER BY 与 LIMIT；字段不明确时用合理命名并在末尾注释标注假设。只输出 SQL 语句本身（不写解释段落），最后一条注释行固定为「-- 草稿：请在只读环境人工复核后再执行」。涉及 UPDATE/DELETE 时必须带 WHERE 条件并加一行注释提醒先用 SELECT 验证影响行数。',
    {
      ph: '描述表结构与要查什么，例如「订单表按月份统计已支付金额」', rows: 6, temp: 0.2,
      sel: { label: '语句类型', items: ['SELECT 查询', '聚合统计', '建表 DDL', '索引优化建议'] },
      sample: '表 biz_order(id, user_id, status, amount, paid_at) 与表 biz_user(id, dept_id)，要按部门统计上季度已支付订单的总金额和订单数，从大到小取前 20 个部门。',
      build: function (v, m) { return '期望产出：' + m + '\n\n需求：' + v },
      footer: '⚠ 结果是草稿：先人工复核（尤其 UPDATE/DELETE 的 WHERE 与影响行数），在只读或测试库中验证，不要在未经确认的情况下直接执行。'
    });

  mkAi('AI 代码解释', '贴代码，得到这段在做什么与关键风险', '⌬',
    '你是代码审查讲师。解释用户粘贴的代码：先一句话概括整体意图，再按执行顺序讲关键步骤，最后指出可读性、边界条件、并发与安全上的具体风险（引用代码中的标识符定位，不要泛泛而谈）。只依据代码本身推断，不臆测未给出的上下文；无法确定时明确写「取决于调用方」。输出纯文本三段，标题行分别为「意图：」「步骤：」「风险：」，不使用 Markdown 代码块。',
    {
      ph: '粘贴需要解释的代码片段', rows: 12, temp: 0.2,
      sel: { label: '详细度', items: ['只要要点', '逐行讲解', '含改进建议'] },
      sample: '// 求 1..n 中能被 3 或 5 整除的数之和\nfunc sum(n int) int {\n  total := 0\n  for i := 1; i <= n; i++ {\n    if i%3 == 0 || i%5 == 0 {\n      total += i\n    }\n  }\n  return total\n}',
      build: function (v, m) { return '详细度：' + m + '\n\n代码：\n' + v }
    });

  mkAi('AI 邮件撰写', '给出背景与诉求，产出可直接发送的邮件正文', '✉',
    '你是职场邮件写手。产出可发送的邮件：主题一行以「主题：」开头，正文含称呼、诉求段、必要事实、明确的时间或行动请求、结尾敬语与署名占位「（署名）」。语气按邮件类型调整，礼貌但不卑微，不编造未提供的承诺、金额与日期，缺失信息用方括号占位如 [附件名]。全文控制在 200 字以内，输出纯文本，不写任何说明性前言。',
    {
      ph: '写清收件人、背景和你想要对方做什么', rows: 5, temp: 0.6,
      sel: { label: '类型', items: ['请求协助', '催促进度', '说明延期', '致谢', '拒绝请求', '合作邀约'] },
      sample: '收件人是运维同事，我们的发布窗口定在本周五 20:00，需要他提前准备好回滚方案并在当晚值守，希望他周二前确认。',
      build: function (v, m) { return '邮件类型：' + m + '\n\n背景与诉求：' + v }
    });

  mkAi('AI 测试用例生成', '从需求或函数出发列出可执行用例表', '⚗',
    '你是测试设计工程师。针对用户给出的功能、接口或代码设计用例，覆盖正常流、边界值、异常流与幂等/并发等风险点。每条用例必须可判定：一行格式为「编号 | 前置条件 | 步骤 | 预期结果」，预期结果写成能直接断言的具体值或状态，禁止「正常显示」这类含糊表述。先输出用例表，再空一行以「未覆盖：」说明需要真实环境才能验证的点。不使用 Markdown 表格。',
    {
      ph: '描述被测功能或粘贴函数签名与规则', rows: 6, temp: 0.3,
      sel: { label: '侧重', items: ['边界值', '等价类', '异常与错误码', '场景串联'] },
      sample: '接口 POST /api/v1/portal/ai/chat，body 字段 prompt 必填且最长 8000 字符，system 可选，temperature 可选浮点；按来源 IP 限流每分钟 20 次（与「AI 绘图」共用同一个窗口），超出返回 429；未配置上游密钥时返回 400，message 是中文的"AI 上游还没配置…"（i18n key 是 portal.ai_not_configured，生产上只会看到译文）。',
      build: function (v, m) { return '设计侧重：' + m + '\n\n被测对象：' + v }
    });

  mkAi('AI Prompt 优化', '把模糊指令重写成结构清晰可复用的提示词', '◐',
    '你是提示词工程师。把用户的原始指令重写为高质量提示词：包含角色与目标、输入说明、约束、输出格式、验收标准与必要的反例边界，用简短分行陈述而非长段落；保留用户原意，不擅自更换模型或增加未要求的工具能力。输出纯文本：第一段为可直接复制使用的优化后提示词；空一行后以「改动点：」列出 3-5 条为什么这样改。不要输出解释性的开场白。',
    {
      ph: '粘贴你现在用的提示词，或描述你希望模型做什么', rows: 6, temp: 0.5,
      sel: { label: '加固方向', items: ['提高输出稳定性', '减少幻觉与编造', '压缩 Token 用量', '适配小模型'] },
      sample: '帮我写一下产品的介绍，要好看一点，能让客户看懂，别太长。',
      build: function (v, m) { return '优化重点：' + m + '\n\n原始指令：' + v }
    });

  // 暴露工厂：后续分组文件复用同一套 loading / 限流 / 未配置处理，避免出现第二份不一致的实现
  window.__nexAiFactory = mkAi;
})();
