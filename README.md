# NexTools

NexAdmin 二开项目：一个**免登录、即开即用、本地优先处理**的在线工具站（`/tools.html`）＋ 一套工具台账后台。
工具清单与授权口径来自业务文档 `TOOLS.md`，框架纪律以 `AGENTS.md` 为准。

## 1. 跑起来

```bash
# 后端（需要 MySQL / MariaDB / PostgreSQL；框架不支持 sqlite）
go run ./cmd/server              # 首次会自动跑 migrations/business/ 并补种工具数据

# 前端
cd web && npm install && npm run dev

# 生产：把 web/dist 内嵌进单二进制
go build -tags embedweb -o nexadmin-server ./cmd/server
```

门户地址 `http://127.0.0.1:8080/tools.html`，后台 `/`（超管在初始化向导里创建）。
门户与门户 API 全程匿名，不需要登录；后台增删工具才需要登录。

**两个实测到的坑**（2026-10-18 在本机 MySQL 上完整跑通一轮）：

1. `go run ./cmd/server` **不服务 `/tools.html`（返回 404）**。门户静态文件只有两条通路：`cd web && npm run dev`（vite 直接服务 `web/public`），或 `go build -tags embedweb` 的二进制（内嵌 `web/dist`）。embedweb 形态下 `/tools.html`、`/tools-x/*.js`、`/vendor/*.js`、`/robots.txt`、门户 API、sitemap 全部 200。
2. 默认端口 8080 可能已被本机其它服务占用（我这台是 `stalwart.exe`，它会用自家的 404 迷惑你）。换端口用 `NEXADMIN_SERVER_PORT=8087`，别把对方的 404 当成我们的路由问题。

其它实测结论：库不存在时 `go run` 直接失败（建库逻辑只在向导里）；全新库需先 `POST /api/v1/setup/execute` 初始化，否则 `/api/v1/portal/*` 返回 503；**该向导会把数据库密码明文写进 `config/config.yaml`**（该文件已在 `.gitignore` 内，不会进版本库，但会落盘）。

## 2. 目录归属（改之前先看这条）

| 位置 | 谁的地盘 | 说明 |
|---|---|---|
| `internal/modules/nextools/`、`internal/modules/portal_ai/` | 用户区 | 业务模块，`init()` 里 `core.RegisterBuiltin`，没动 `cmd/server/main.go` |
| `web/src/pages/nextools/` | 用户区 | 后台台账页（DataTable + 导出 CSV + 预览门户） |
| `migrations/business/{mysql,mariadb,postgres}/` | 用户区 | 只增不改 |
| `web/public/tools.html`、`web/public/tools-x/`、`web/public/vendor/`、`robots.txt` | **框架路径下的新增文件** | 见下方"缺口" |
| `web/public/sw.js`、`manifest.webmanifest`、`icon*.svg`、`offline.html` | 框架区（被 `.nexadmin.files.json` 跟踪） | 一行没改 |
| `.github/scripts/`、`.github/workflows/ci.yml`、`README.md` | 用户区 | 门户静态检查与生成脚本 |

**为什么门户放在 `web/public`**：框架所有页面路由都被 `RequireAuth` 包住（`AppRoutes.tsx`），登录前到不了任何 `web/src/pages/` 页面；
而 `web/vite.config.ts` 属框架区不可改，`web/public/**` 是唯一天然走静态通道、又能被 Gin `NoRoute → staticHandler` 命中的位置。
`web/public/` 整个目录虽然列在框架路径里，但清单只跟踪上面那 5 个文件，我们的新增文件不会被 `nexadmin upgrade` 覆盖——
升级前仍应 `upgrade --dry-run` 看清单。**这是向框架提的真实缺口**：需要一条"公开路由"扩展点，或允许业务侧注册根级静态路由（`/sitemap.xml` 同理只能挂在 `/api/v1/portal/` 下）。

## 3. 门户结构

```
tools.html            内联样式 + 内联脚本（框架页样式 + 49 个内联工具 realTools[]）
tools-x/_core.js      分组公共层：H.def 注册、H.bind 绑主按钮、H.set 输出、H.need 懒加载依赖
tools-x/encode.js     编码 / 加密 / 安全
tools-x/text.js       文本与写作
tools-x/calc.js       换算 / 硬件电子 / 生活 / 无障碍
tools-x/dev.js        开发与代码 / LLM 开发者工具
tools-x/dev3.js       鉴权与配置文件（JWT 签发验签 / TOML / INI / dotenv / 正则模板 / OpenAPI 摘要）
tools-x/docs.js       PDF 与文件处理（部分）
tools-x/kit.js        开发者速查 + PDF 收尾 + 文件校验（HTTP 码 / 魔数 / Token 估算 / MCP 配置 / 数据集转换 / JSONL / robots / 水印 / 页面整理 / SHA-256 / UA 解析）
tools-x/misc.js       设计生成器与实用工具
tools-x/media.js      图片拼接切图 / 字帖表格纸 / SEO 标签生成 / 排序演示
tools-x/media2.js     音频与视频（裁剪 / 合并 / 波形 / 变速变调 / 截帧 / 摄像头 / 录音）
tools-x/seo.js        SEO 与营销 + 主题变量（UTM / SERP 预览 / 长尾矩阵 / 可读性 / A-B 变体 / sitemap 行 / 深浅色 / 断点）
tools-x/elec.js       硬件电子长尾（NE555 / RC / RL / PCB 载流 / LC 储能 / 交流功率 / 波特率 / 罗马数字）
tools-x/ai.js         AI 工具组 15 个（共用后端 /portal/ai/chat 的薄封装）
tools-x/ai2.js        AI 剩余场景 5 个 + 本地 Prompt 模板库（复用 ai.js 暴露的工厂）
tools-x/fmt.js        通用代码格式化（prettier）/ JSON Schema 生成
tools-x/diagram.js    Mermaid 实时渲染 + 图表模板速查
tools-x/gif2.js       多图合成 GIF / 视频转 GIF（gifenc）
tools-x/calc4.js      电商与财务长尾（PayPal-Stripe 手续费 / 五险一金 / 3D 打印成本 / PCB 微带阻抗）
tools-x/paper.js      纸张模板（五线谱 / 课程表 / 田字格一类）
tools-x/bc3.js        二维条码（bwip-js：PDF417 / DataMatrix）
tools-x/doc7.js       Word→HTML/Markdown（mammoth）/ KaTeX 公式 / 中英排版（pangu）
tools-x/codes.js      码制补齐（Code93 / Code 11 / POSTNET·PLESSEY / MaxiCode）
tools-x/geo2.js       坐标投影转换（proj4）/ MAC 厂商查询 / Unicode 码点查询
tools-x/media7.js     媒体信息读取（自写容器头解析）/ 底色替换（色键）/ 音频转 WebM-Opus
tools-x/view3d.js     3D 模型查看（three r169 + GLTF/OBJ/STL/FBX + OrbitControls）/ STL 网格体检与重量估算
tools-x/workbench.js  CSV 透视聚合 / 数据清洗去重 / 我的数据导出（收藏·历史·便签，纯本机）
tools-x/srvnet.js     站长四件套（SEO 体检 / HTTP 响应检查 / robots 远程检查 / DNS 查询，走 portalnet 后端）
tools-x/netflow.js    SSE 流式调试 / 批量 URL 解析 / 分享短链（存到本站，走 share 模块）
tools-x/aiwork.js     文档问答与总结（本地抽正文→本站 AI 代理）/ AI 全能改写（多风格并行）
tools-x/geo3.js       GeoJSON 多边形面积与质心（球面精确式）/ GeoJSON 校验与坐标改写（GCJ/BD）
tools-x/mesh3.js      3D 格式互转（glTF/GLB/OBJ/STL 导出）/ 网格分割与分件导出（连通分量·子节点·等分·JSZip）
tools-x/ocr.js        图片 OCR 文字识别 / PDF 扫描页 OCR（无文字层优先取 PDF 内嵌原图，取不到才渲染；tesseract.js 全本地，语言包按部署投放）
tools-x/pdfimg.js     PDF 提取图片（同样走 getOperatorList 取内嵌原图，不渲染整页；PNG/ZIP 本机内存生成）
tools-x/mockdata.js   测试数据生成器（列定义 → CSV/TSV/JSON/SQL/TS，自写语料 + GB 11643 校验位，不引 faker）
tools-x/ids3.js       ULID 生成器（Crockford Base32 + 同毫秒单调递增自检）/ 雪花 ID 生成器（BigInt 全程 + 位拆解自检）
tools-x/small9.js     色轮取色（HSL 色轮 + 自实现 WCAG 对比度）/ 图片 Token 估算（OpenAI tile／Claude 面积／Gemini 固定档）
tools-x/netinfo.js    IP 归属查询 / WHOIS·RDAP 查询 / 网页源码取回（指定 UA）（走 portalnet 的 ip / rdap / fetch 三个口）
tools-x/agent.js      AI 工具链编排（TOOLS.md ⑰：一句话目标→模型排步骤→本站白名单硬校验→逐步跑 /portal/api/run）
tools-x/syncbox.js    收藏与历史云同步（无账号）（TOOLS.md ㉑：把本机 nex_* 数据存成 /portal/share 的 vault 快照，凭同步码+管理码覆盖与取回）
vendor/*.js           第三方库本地包，绝大多数懒加载（点开工具才下载）
```

分组文件在 `tools.html` 主脚本**之前**同步加载，只往 `window.__nexPre` / `window.__nexRows` 里登记；
主脚本用 `Object.assign({}, window.__nexPre)` 合并。这样某个分组文件写坏了也只影响它自己，不会再像以前那样一处语法错让整站脚本静默失效。

目录列表以后端为准：`/api/v1/portal/tools` 支持匿名访问，按 `use_count DESC, sort ASC` 排序；
**后端没收录的工具不会被丢掉**（同名以后端拿真实 id，方便计数；后端没有的静态工具照常出现，只是不上报使用次数）。
后端 `pageSize` 上限是 200（`core/response`），所以门户是翻页拉的，超过 200 个也不会被静默截断。

深链与分享：`?t=<工具名>` 打开工具，`&d=<base64url(UTF-8 输入)>` 顺带把输入内容带过去（纯 URL、无服务器）。`d` 用掉后立刻从地址里删掉（`history.replaceState`）——不然这一串内容会跟着后续每一个点开的工具，把它们的第一个输入框都灌成同一份 payload（真机串门时才看出来）。
详情页每个工具都有「分享链接」按钮。**内容是明文编码在链接里的**，按钮的提示语已写明不要用它分享私密数据。
`#s=<短码>` 是可分享结果页（TOOLS.md ㉑）：主脚本只把短码交给「分享短链（存到本站）」，由它读回来渲染——读取口径只有一处；读到 `kind=result` 且来源工具名在本机注册表里存在时，界面上会多一个「在「<来源工具>」里打开」按钮，一点就把内容送回产生它的那个工具（走的就是 `?t=&d=`，超长退化为复制，绝不截断内容）。
收藏与历史（TOOLS.md ㉑「一键导出」）：两个弹层各有「导出 Markdown」按钮，产出带 `?t=` 深链的清单，同名自动去重；数据只存 localStorage。
**云同步**（原记「未做」，现已落地）：`tools-x/syncbox.js` 把 `nex_fav`/`nex_his`/`nex_notes`/（可选）`nex_in_*` 存成一条 `kind=vault` 的本站记录，凭 8 位同步码取回、凭创建时发的那一次管理码覆盖同一条——不需要账号，也不需要登录态；`我的数据导出` 那份纯本机视图仍然只读不写。

## 4. 加一个工具

1. 挑分组文件（或新建 `tools-x/xxx.js` 并在 `tools.html` 里加一行 `<script src="tools-x/xxx.js">`，位置在 `tools-x/_core.js` 之后）。
2. 用 `H.def('工具名','分类','描述','图标', { title, sample, mount(el){…} })` 注册；分类只能取门户那 9 类。
2b. 「填入示例」按钮的四种写法（门户 `fillSample()` 统一实现，`tools.html`）：
   - `sample: '文本'` —— 只填**第一个** `textarea.tool-in / input.tool-in`。说明性文字（如「选择一段本地视频」）请继续用它：没有文本框可填时会把这句话 toast 出来，而不是把文字灌进数字框。
   - `samples: ['a', 'b', null]` —— **按 DOM 顺序**逐个填 `textarea.tool-in / input.tool-in / input.tool-num`，`null` 表示跳过该控件。多输入框工具必须用它，否则点完示例点运行只会撞「请填写有效数字」。
   - `samples: { headline: '…', author: '…' }` —— 对象形式，按控件的 `data-k` 填；字段随下拉框动态重建的工具（如 `JSON-LD 生成器`）用这个。
   - `sampleSel: ['rev']` 按 DOM 顺序切 `select`（匹配 option 的 value 或可见文字），可与其他形式同时用；`sampleFill(box)` 是最后兜底，给那些第二输入框用了自定义类名的老工具（如 `正则查找替换` 的 `.tool-re/.tool-rp`）。
3. 结构照现有工具：`.tool-in` + `.tool-bar`（`.tool-lbl` 包 `select.tool-sel`/`input.tool-num`）+ `button.primary.tool-run` + `button.tool-copy` + `pre.tool-out`。**别自造 class**，样式表在 `tools.html` 里，新类名等于没样式。
4. 名字不许与已有工具重复（重复会被内联定义静默覆盖）。
5. 跑校验：`node .github/scripts/portal-check.mjs` → 然后 `node .github/scripts/gen-seed.mjs` 把工具同步进后台种子。

## 5. 后台与 API

- `nextools` 模块：`/api/v1/nextoolses` CRUD（权限码 `nextools:list/edit/delete`），匿名侧 `GET /portal/tools`、`GET /portal/tools/:id`、`POST /portal/tools/:id/use`（`middleware.ByIP()` 限流 30/分钟，防刷）、`GET /portal/sitemap.xml`。
- 跨租户读写一律 `tenant.Skip(ctx)`，公开数据不按租户隔离。
- `seed_tools.go` 是**生成文件**（`node .github/scripts/gen-seed.mjs`），别手改；种子按 name 幂等只补缺失项，运营在后台改过的图标/描述/顺序不会被覆盖。
- `portal-ai` 模块：`POST /portal/ai/chat`、`/portal/ai/image`，Gin 代理任意 OpenAI 兼容端点，未配置时明确返回 `portal.ai_not_configured` 而不是假装成功。密钥走环境变量，**不要写进 `config/config.yaml`**：

```
NEXADMIN_PORTAL_AI_BASE_URL / NEXADMIN_PORTAL_AI_KEY / NEXADMIN_PORTAL_AI_MODEL
NEXADMIN_PORTAL_IMG_BASE_URL / NEXADMIN_PORTAL_IMG_KEY / NEXADMIN_PORTAL_IMG_MODEL
NEXADMIN_PORTAL_NET_PROBE=true        # 站长四件套的服务端出网开关，默认关闭
```

- `portalnet` 模块：`GET /portal/net/{enabled,http,seo,robots,dns,ip,rdap,fetch}`，同样匿名，但**默认关闭**（`enabled` 本身不限流，前端靠它决定是引导配置还是发探测）；`http/seo/robots/dns` 每 IP 每分钟 6 次，`ip/rdap/fetch` 另开一个限流域 12 次，不互相吃配额。出网前先看 `internal/modules/portalnet/guard.go`：那是这个模块存在的理由，也是它最不该被绕过的地方。
  - `ip` / `rdap` 打的是**外部 API**，地址只能由运维用 `NEXADMIN_PORTAL_IP_API`（默认 `https://ipapi.co/{ip}/json/`）与 `NEXADMIN_PORTAL_RDAP`（默认 `https://rdap.org/domain/{domain}`）给出：模板必须含占位符，拼好的地址同样要过守卫（把端点配成 `169.254.169.254` 会被拒），代入值一律 `PathEscape`，模板错误与目标被挡分别给不同文案，绝不把 i18n key 抠进句子里。
  - `fetch` 允许用户指定 UA 取一份源码：UA 先过 `checkUserAgent`（CR/LF、NUL、控制字符、>200 字符全拒）——查询参数如果能进请求头，那就是请求走私。
- `share` 模块（`nexadmin add module share` 生成骨架，我加了公开通道）：`POST /portal/share`（`{kind:'url'|'result'|'vault', payload, tool?}`，payload ≤20000 字符；url 只认完整 http(s)、拒伪协议与带凭据；vault 必须是合法 JSON——它是要被前端 `JSON.parse` 回写 localStorage 的，存进去就验比恢复时才发现强）与 `GET /portal/share/:code`（匿名读、每次 hits+1）。匿名可写 ⇒ 6 次/分钟/IP，响应里固定回一句「内容是公开存储，别放敏感信息」。码表去掉 `0O1lIi` 等形近字符；短链**允许**指向内网地址（那是用户自己的选择），真正拦掉的是 `javascript:`/`data:` 这种在本机执行的东西。
  - **无账号云同步的写凭证**：创建时额外发一次 32 位十六进制 `manageKey`（`crypto/rand`），`PUT /portal/share/:code {payload, manageKey, tool?}`（限流 6 次/分钟/IP）凭它覆盖同一条；`GET` 永不回吐它，所以「能读」不等于「能改」。比对走 `hmac.Equal`；`manage_key` 为空的历史记录（加迁移 `006` 之前建的）一律拒绝覆盖而不是「无码即放行」。Create 与 Update 共用同一个 `payloadProblem(kind, payload)` 判定，避免「新建卡得严、覆盖能塞脏数据」的不对称。
- `portalapi` 模块（TOOLS.md ㉑「开放 Tools API」）：`GET /portal/api/catalog` + `POST /portal/api/run {tool,input,options}`。只收录**标准库能精确复现**的纯计算项（md5/sha1/sha256/sha512 与 HMAC、base64/base32/hex/url、crc32/fnv1a、进制转换、颜色转换、命名风格、UUID v4），30 次/分钟/IP、输入 ≤64 KB；目录里有一条 `honesty` 明说哪些门户能力不在这里（Canvas、媒体、3D 依赖浏览器，本 API 不假装能做）。测试全部用公开标准向量核对（RFC 1321、FIPS 180、RFC 4648、CRC-32 检查值 `0xCBF43926`、FNV-1a 基值），不是"看起来对"的字符串。

## 6. 验证手段

```bash
node .github/scripts/portal-check.mjs      # 语法 + 重名 + 分类 + 挂载/登记一致性（CI 的 portal job 就是它）
node .github/scripts/gen-seed.mjs          # 门户注册表 → 后台种子
cd web && npx tsc --noEmit && npm run build
go build ./... && go vet ./... && go test ./...
```

历史教训：`go build`、`tsc`、`vite build` 都**不解析** `tools.html` 的内联 `<script>`。摩斯电码少写一个冒号那次，构建全绿而整站静默失效。
所以现在有 `portal-check.mjs` 把内联脚本抽出来 `node --check`，并回放注册表查重复名。
更彻底的功能级验证需要真实 DOM：我在仓库外用 jsdom 逐工具 `openTool` → 填入该工具自带 `sample`（无 sample 的用通用探针串）→ 点主按钮 → 读回 `<pre>`，并用 SHA-256/MD5/SM3 三个公开标准向量做数值核对。这套脚本不在仓库里（`web/` 下没有允许放前端开发脚本的用户区，放 `web/public` 会被复制进产物），命令与思路见本节末尾。

**撤回一个旧结论**：我先前写的「200 个工具 180 个产出真实结果、0 个真错」是**基于 jsdom** 的判断，它把没有 canvas／没有媒体解码／没有文件的分支全部当成通过。改用真浏览器（内嵌 dist 的生产二进制）逐个点开并把真文件灌进 `input[type=file]` 之后，同一天里炸出了下面那一批真错。结论要改成：**真浏览器全量点检 200 个工具 = 154 个产出真实结果，20 个 AI 工具在没后端的静态服务上如实报「接口没返回 JSON」，其余是守卫提示（要求填密钥／口令／数字）、无主按钮的实时计算类、以及把结果显示在信息行而非 `<pre>` 的图片类（已逐个手工确认）**。

`portal-check.mjs` 因此多了三条会红的检查，每条都做过变异测试（把错误写法塞回去确认它真的会失败）：
`2.6` pdf-lib 中返回 Promise 的 API（`embedFont/embedPng/embedJpg/copyPages/save/PDFDocument.load|create`）没 `await` 也没接 `.then` 就绑给变量；
`2.7` `color:[...]` 裸数组；
`2.8` 错误文案退回直接拼 `e.message`（应走 `errText`）。
2026-10-19 又加了两条，同样做过「把错误写法塞回去必须红」的验证：
`2.9` bwip 选项里出现 `margin:`——这个构建不实现它（实测全文 0 命中），静区只有 `padding` 生效；`bc3.js` 因此有过一段「白边旋钮空转」的静默缺陷（PDF417/DataMatrix 实际静区 0）。
`2.10` `H.need('vendor/xxx.js')`／`loadVendor` 指向的文件磁盘上不存在——全部门户懒加载路径都核对过；写错只会在点开那个工具时 404，构建链看不见。
`2.12` 绝对 `/vendor/...` 路径（动态 `import()`、`wasmPaths`、模型文件）在磁盘不存在——端侧模型与 ESM 运行时同样不会被 build/tsc 解析，路径写错只在点开工具时 404。
`share` 一侧另有三条会红的检查：`TestPayloadProblem` 把「哪种 kind 的内容能存」逐 kind 打表（vault 必须是合法 JSON、result 不许被 JSON 规则误伤、长度按码点算），`TestGenManageKeyShape` 要求管理码是 32 位十六进制且 200 次生成几乎不重样，`TestPublicRouteContract` 直接读源码断言三个匿名路由与三个限流域都在、并**禁止 `Get` 出现 `manageKey`**——读取接口泄露写凭证这类错，编译器与运行时都不会替你发现。真库上的 UTF-8 往返（中文 payload 逐字符对回、错码被拒、覆盖后读回新内容）另有仓库外脚本跑过一轮。

后端也有一套「会红的检查」，因为构建链同样不解析它们：
`2.11` 主脚本交给分组文件的暗号两头都要在：`tools.html` 里 `window.__nexXxx = …` 赋出去的每一个名字，必须至少被一个分组文件读到。`#s=<短码>` 可分享结果页就靠这个把手把短码交给分享工具——任何一边改名都没有语法错、没有 404，只会让深链静默什么都不做。这条自己也做过变异测试：把 `__nexShareCode` 改成 `__nexShareCodeX` 后门禁立刻报「把手断了」。
`internal/modules/portalnet/handler_test.go` 的 `TestLocaleKeysDeclaredInBothFiles` 扫本包源码用到的每个 `portal.*` key，要求在 `config/locales/zh-CN.yaml` 与 `en-US.yaml` **同时存在且 `%s` 个数一致**——上线当天就抓出 en 文件里两处 `值: 值` 形式的 YAML 语法错（`net_bad_url`、`net_blocked_host`），那种错误会让整份后端语言包加载失败，而 `go build` 一路绿灯。
`withLocaleBundle` 会把真实语言包挂上再断言接口文案，检查的是用户看到的那句话（带判据，例如「只放行 80/443」），不是 i18n key。
SSRF 守卫做过**整表变异测试**：把 16 条判据逐条改坏（私网/环回/链路本地/CGNAT 边界/广播段/Teredo·6to4 前缀/端口白名单/userinfo/裸主机名/拨号期校验/逐跳重定向/跳数上限），要求每一条都变红。第一轮抓到一条幸存者——「解析分支没被覆盖」，于是把解析器做成可注入（`clientWithResolver`）并补假解析器用例：域名解析到 `127.0.0.1` 必须拒、解析到公网地址必须真去拨号（防「全拒」式假绿）、NXDOMAIN 要报「解析失败」而不是被安全策略挡下。改完 16/16 全红才算过。

**2026-10-19 扩到 220 个工具后同一口径复验**：20 个新工具逐个用真文件夹具（真 docx、真 webm、多页 PDF、PNG/BMP）＋真浏览器验到终态——GIF 合成出 1534 字节两帧文件、视频转 GIF 取到 20 帧并按源宽收口、Mermaid 渲出 SVG（流程图/时序图/类图/状态图/ER/甘特/饼 全部实测可渲染）、KaTeX 出 2916 字符 HTML、PDF417 308×135（含中文按 UTF-8 计 66 字节）、DataMatrix 192×192、五线谱/课程表纸各出多页位图 PDF、`代码格式化` 用 prettier 真跑通 JS/CSS/HTML 等 12 种语言。之后再对全部 220 个工具做一轮「点示例→点运行」烟测：**0 个抛异常、0 个撞校验守卫**。这轮也再次确认：只盯「文本变了」的分类器会把中间态判成终态，所以上面的功能结论全部来自带可判定终态特征的定向验证，而不是那轮烟测。

**文件类工具（PDF / 音频 / 图片 / Office）必须用真文件验**，jsdom 跑不到它们，而这正是藏 bug 的地方。做法：用 `pdf-lib` / `exceljs` / `jszip` 在 Node 里造 xlsx·pptx·多页 PDF 夹具，用 `MediaRecorder` 把画布录成 webm 当视频夹具，再用浏览器 `fetch` + `DataTransfer` 把文件塞进 `input[type=file]` 并点主按钮。两轮各炸出一批只在真机才会现形的问题：

- `docs.js` 两个 PDF 工具共用的闭包错误：`chain.then(function (n) { return scan(n) })` 里的 `n` 是上一环的 resolve 值（首轮 `undefined`）→ `getPage(undefined)` 报 `Invalid page request`。已改 IIFE 逐位捕获。
- `kit.js` 调了不存在的 API：`PDFPage` 没有 `rotate()`，只有 `setRotation()`；默认不旋转所以点开时看不出来，把角度改成 90° 才炸。
- **漏 `await`**：`out.embedFont(...)`、`PL.PDFDocument.create()` 返回的都是 Promise，`Excel 转 PDF / PPT 转 PDF / 田字格字帖 / 空白表格纸` 四个工具因此报废，报的是 `options.font must be of type PDFFont` 与 `doc.save is not a function` 这种看不懂的天书。
- **pdf-lib 的颜色不能传裸数组**：`color:[0.05,0.2,0.4]` 会抛 `Invalid color`，必须 `PDFLib.rgb(...)`。
- **标准字体画不出中文**：`WinAnsi cannot encode "价"`。现在先把非 Latin-1 字符换成 `?` 并在结尾如实报「N 个字符已替换」，而不是整份文件失败。
- **库的英文异常**（JSZip `end of central directory`、exifr `Unknown file format`、DOMException `EncodingError`）已统一走 `_core.js` 的 `H.errText()`，翻成「结论 → 下一步动作 → 原文」。
- **「填入示例」只填第一个输入框**：`Meta 标签生成`、`JSON-LD 生成器` 填完示例点运行仍报「缺少必填项」，等于按钮骗人。改为支持 `samples`（数组按 DOM 顺序、对象按 `data-k`）逐个填，另加 `sampleSel`（切 `select`）与 `sampleFill(box)`（自定义类名的老工具）。反向的坑也要防：把集合扩到数字框之后，`摄像头拍照` 那种**把说明文字当 sample** 的工具就把「点「开启摄像头」…」灌进了宽度数字框，反而报「期望宽请在 160 ~ 4096 之间」——同类 13 个文件类工具都中招。现在单个 `sample` 只认 `.tool-in`，没有文本框可填时改为 toast 出这句提示（按钮不再是死键）。
- 夹具本身要断言：`/_fx/sample.pdf` 被清掉后门户拿到的其实是 404 的 HTML，报出 `No PDF header found` —— 看起来像解析 bug，其实是夹具缺失。检查脚本现在会先校验响应字节头。
- **视频类只有真视频能验**：`视频截帧` 里取「秒」用的是控件序号，原来写成第 2 个 `.tool-num`（界面上只有一个）→ 一点就报「界面缺少「秒」输入框」；另外它在 `loadedmetadata` 之前判 `videoWidth`，用户点得快就被报成「没有图像轨」。现在先等元数据到位再判（`metaReady`）。
- **第三方库的调用形态不能靠记忆**：`bwip-js` 这个浏览器构建里 `toCanvas()` 是**同步出图、不返回 Promise**，照 README 写的 `b.toCanvas(...).then(...)` 直接报 `then is not a function`，改成 `Promise.resolve(...)` 包一层两种形态都吃得住。`pangu` 同理——v10 只有 `spaceText()`，网上搜到的 `spacing/spacingText/spacingHtml` 一个都不存在；`gifenc` 的 `writeFrame` 宽高是位置参数、键名是 `dispose` 不是 `disposal`，且 auto 模式下再调 `writeHeader()` 会把 `GIF89a` 写两遍做出解不开的产物。**结论：先用浏览器/Node 把全局与签名探出来，再写调用**（我这一轮就是先跑了一轮 vendor 探针，八个库的 API 面都是实测填进车道的）。
- **有的库能把标签页钉死**：bwip-js/BWIPP 在 `pdf417` 上给 `columns:1` 编 20 多个字符时长时间不返回（主线程同步循环，`await` 也拦不住），我的探测直接把浏览器页面卡死。因此 `PDF417 条码` 与 `DataMatrix 码` 都**不暴露指定行列/版本**，只给自动尺寸 + 缩放/白边/纠错等级，并把这段实测写进工具的能力边界。

## 7. 第三方库与授权

见 `web/public/vendor/LICENSES.md`：逐个登记版本、许可证与来源（含打包命令与全局名），白名单只有 MIT / Apache-2.0 / BSD / ISC / CC0（TOOLS.md 原文含 CC0，之前这里漏写）。
两条硬结论：**ua-parser-js v1 实测是 AGPL-3.0，已剔除**（UA 解析改内置正则表）；crypto-js 官方停止维护，改用 WebCrypto + js-md5。

## 8. 当前状态与已知缺口

- 工具共 299 个：内联 49 + 分组 250，分布在 73 个分组文件里（`node .github/scripts/gen-seed.mjs` 会连文件名一起打出来，那条输出是唯一可信口径）。**分类计数不在文档里写死**：`ai.js` / `ai2.js` 是用 `mkAi` 工厂注册的，用正则数 `H.def(` 只会得到 2 个、真实是 21 个——我这次实测就踩了，所以这里只留方法，不留数字。
- **Wave 6（2026-10-21，+7 个工具 = 共 286 个）**：`五笔编码查询`（@goliapkg/wubi 1.0.2 WASM，135,822 条五笔86 词条；汉字⇄编码双向，首次反查建 13.1 万词条索引约 2 秒；实测 我→q/trn/trnt、中国→khlg、khlg→中国）、`视频压缩与剪切`（Canvas + MediaRecorder 本地转 WebM VP9/VP8，区间/缩放/帧率/码率；实测合成 2 秒视频剪成 0.3–1.3 秒、640×480、约 11 KB）、`工具目录导出`（286 个工具的 JSON / CSV(BOM) / Markdown / PNG 5.5 MB（1600×16289，全量不截断）/ PDF 1.5 MB（8 页 A4，canvas 位图避开中文字体缺失））、`语言代码查询`（ISO 639-1 全量 184 条 + 639-2/B/T 差异 + 24 条 BCP 47 组合，177 条中文名）、`汇率换算`（ECB 2026-10-20 参考汇率离线快照，可编辑并持久化；实测 100 USD @7.2 = 720 CNY）、`随机语录`（80 条公共领域古籍原句，带出处）、`本地语义检索`（BGE-small-zh-v1.5 量化版 24 MB + ORT WASM，512 维，全程同源加载、零外网；实测「照片太大怎么变小」Top1 命中图片压缩，首次加载约 10 秒）。门禁 **286 工具全绿**，`sitemap.xml` **287 个 loc**，静态工具页 **286**；回归 **28 项**。
- **Wave 7（2026-10-21，+5 个工具 = 共 291 个）**：`Excel 工作台`（ExcelJS：XLSX 多表预览，当前表 → JSON/CSV/TSV、全部表 → JSON，JSON/CSV → XLSX；首行加粗/冻结/列宽估算；实测 2 表读取、JSON 反生成 6570 B 并读回；.xls 明确提示另存 .xlsx）、`图片尺寸批量查看`（createImageBitmap 批量读宽高/比例/体积，CSV BOM 导出；坏图不中断）、`JSON 结构对比`（路径级 JSON Diff：新增/删除/修改/类型变化，数组顺序可忽略；实测类型变化走 ≠ 而非 ~）、`ASCII 艺术字`（figlet 1.9.4 + 6 个 .flf 字体，首次生成才 import；中文会明确提示字体不含 CJK 字形）、`CSS 边框与圆角`（边框宽度/线型/颜色 + 四角 border-radius 联动或独立，实时预览并复制 CSS）。静态工具页 **291**、`sitemap.xml` **292 个 loc**；回归扩到 **35 项**。
- **Wave 8（2026-10-22，+2 个 AI 工具 = 共 293 个）**：`本地语音转文字`（Whisper tiny ONNX 量化，encoder 10.1 MB + decoder_merged 30.7 MB；音频只在本机解码推理，中文结果用 opencc-t2cn.js 自动转简体，支持 TXT/SRT 导出）、`AI 人像抠图`（MODNet ONNX 量化 25.9 MB；真实 alpha matting、透明 PNG/换底色，同尺寸输出）。全程同源加载、零外网请求；静态工具页 **293**、`sitemap.xml` **294 个 loc**；`portal-check` **293 工具全绿**；回归 **35/35 全部通过**。
- **Wave 9（2026-10-22，+1 个 AI 工具 = 共 294 个）**：`本地翻译`（中文→English 用 opus-mt-mul-en，English→中文用 opus-mt-en-zh；均为 ONNX 量化、各 113 MB，同源懒加载、零外网；长文按段翻译、保留换行，支持复制/下载）。**授权核实**：Helsinki-NLP/opus-mt-zh-en 的模型卡是 CC-BY-4.0，不在白名单，已弃用；中文→英文改用上游 Apache-2.0 的 opus-mt-mul-en。静态工具页 **294**、`sitemap.xml` **295 个 loc**；回归 **36 项**。
- **Wave 10（2026-10-22，+1 个 AI 工具 = 共 295 个）**：`拍照翻译`（图片 → tesseract.js OCR 中文/英文 → opus-mt-mul-en / opus-mt-en-zh 端侧翻译；自动判断语言与方向，图片和文本都不出本机）。实测：900×260 中文图片 OCR 识别「今天天气很好 / 我们一起去公园散步」→ 翻译「Good day. / We're going to the park together.」，OCR+翻译共 36.2 s。静态工具页 **295**、`sitemap.xml` **296 个 loc**；回归 **37 项**。
- **Wave 11（2026-10-22，+1 个 OCR 工具 = 共 296 个）**：`PaddleOCR 高精度 OCR`（eSearch-OCR 8.5.2 + PP-OCRv5 mobile ONNX，det 4.7 MB + rec 16.5 MB + 字典；端侧 det/rec 全流程，输出文字/置信度/坐标，同源零外网）。**授权替换**：`@paddleocr/paddleocr-js` 功能可用但依赖 `clipper-lib`（BSL-1.0，不在白名单）且无 LICENSE 正文，故不采用；改用 Apache-2.0 的 eSearch-OCR。实测 900×260 中文图两行「今天天气很好 / 我们一起去公园散步」置信度 99.9%/99.8%，模型缓存后 7.8 s。静态工具页 **296**、`sitemap.xml` **297 个 loc**；回归 **38 项**。
- **Wave 12（2026-10-22，+1 个 AI 工具 = 共 297 个）**：`AI 通用抠图`（U2Netp 4.4 MB + ORT；通用显著目标抠图，与 MODNet 人像抠图互补，透明 PNG/换底色）。实测 320×320 推理 13.0 s，前景占比 25.7%，零外网。静态工具页 **297**、`sitemap.xml` **298 个 loc**；回归 **39 项**。
- **Wave 13（2026-10-22，+2 个工具 = 共 299 个）**：`音频转写摘要`（Whisper tiny 端侧转写 + 抽取式摘要/关键词；摘要句全部来自原文，不是生成式总结；视频请先用「视频转音频」）、`图片高清放大`（Canvas 2×/3×/4× 双线性放大 + 可调 unsharp 锐化，非 AI 超分；输出上限 4000 万像素）。实测音频 6.56 s → 转写 21 字、摘要 1 句（无标点转写按 40 字窗口兜底）、关键词 10 个；图片 200×150 → 400×300，0.1 s。静态工具页 **299**、`sitemap.xml` **300 个 loc**；回归 **41 项**。
- **Wave 14（2026-10-22，实时汇率接口，不增工具）**：`汇率换算` 新增「刷新在线汇率」按钮，走同源后端 `GET /api/v1/portal/fx/latest`（`internal/modules/portalfx`）。后端固定访问 Frankfurter/ECB 参考汇率（不接受用户 URL），6 秒超时、1 小时缓存、失败回退上次快照；前端只请求同源接口，失败时继续用离线快照。返回语义统一为「1 单位外币 = X CNY」。
- **Wave 15（2026-10-22，+0 工具，两项增强）**：`本地语音转文字` 增加 tiny / base 模型选择（base 约 77 MB，转写更准；切换时丢弃旧 pipeline）；`图片高清放大` 增加「服务端 Lanczos」引擎，走同源后端 `POST /api/v1/portal/img/upscale`（`internal/modules/portalimg`，Go `disintegration/imaging` v1.6.2 MIT），内存处理、PNG/JPEG/GIF/BMP/TIFF、2/3/4×、可选锐化、输出 ≤4000 万像素、并发 2、每 IP 10 次/分钟。前端只上传同源接口，不经过第三方。
- **上一批：矩阵三项 + 批量 PDF（2026-10-21，+4 个工具 = 当时 279 个）**：`节假日与调休`（chinese-days 1.5.9，覆盖 2004–2026：某日放假/调休上班判定、区间工作日与节假日统计、下一个假期、农历；越界年份明确提示「库未覆盖」）、`地理面积与质心`（@turf 7.4.0：球面面积 km²/公顷/亩、质心、包围盒、点在内；缓冲带因 jsts 在当前构建下初始化失败，**未提供也不假装提供**）、`英语音标速查`（内置 44 音素表：20 元音/24 辅音，搜索支持英式冒号写法归一化与英美差异标注，朗读走系统 speechSynthesis）、`PDF 批量处理`（多份合并 + 可选索引页、逐份逐页加水印并打包 ZIP；上限 20 份/合计 2000 页；水印仅 WinAnsi，中文会明确拦下）。当时门禁 **279 工具全绿**、`sitemap.xml` **280 个 loc**；真机验证：节假日 2026-10-01 出国庆与调休、地理 1°×1° 出 12,364 km²、音标 44 张卡片、PDF 两份合并为 5 页（含索引页）。
- 本轮（2026-10-19）落地的矩阵项：`3D 模型查看`＋`STL 网格体检与重量估算`（three.js r169 + GLTF/OBJ/STL/FBX Loader + OrbitControls）、`坐标投影转换`（proj4js：Web Mercator / UTM / 高斯-克吕格 3°、6° 带）、`MAC 地址厂商查询`（内置 69 条 IEEE MA-L + 5 条协议保留前缀，逐条对过 oui.txt）、`Unicode 码点查询`、Code93 / Code 11 / POSTNET·PLESSEY / MaxiCode 四种码制、`媒体信息读取`（自写 WAV/AIFF/FLAC/OGG/MP3/ID3/MP4/EBML 头解析）、`底色替换（色键）`、`音频转 WebM/Opus`、`CSV 透视与分组聚合`、`数据清洗与去重`、`我的数据导出（收藏/历史/便签）`，以及 4 个走服务端的站长工具（`网页 SEO 体检`、`HTTP 响应检查`、`robots.txt 远程检查`、`DNS 记录查询`）。
- **`internal/modules/portalnet`（新后端模块）**：上面 4 个站长工具的服务器通道，挂在 `d.Public`（匿名可用），默认**关闭**，要设 `NEXADMIN_PORTAL_NET_PROBE=true` 才启用；每 IP 每分钟 6 次限流。出网走 `guard.go` 的自建客户端：只允许 http/https 与 80/443、拒 userinfo、拒裸主机名与 `.local/.internal/.svc` 等后缀，**先解析再逐个 IP 过白名单，只连通过检查的地址**（不用 `net.Dialer.Control`——它在 Windows 上被忽略），环回/私网/链路本地（含 `169.254.169.254`）/组播/广播/未指定/CGNAT `100.64/10`/`198.18/15`/`192.0.0/24`/`240/4`/IPv6 ULA·6to4·Teredo 全部挡掉，重定向逐跳复核、上限 5 跳，响应体按接口限量（http 256 KB / seo 1 MB / robots 64 KB）。`Set-Cookie` 的值不回传浏览器。
- 这个模块的守卫做过**变异测试**（把 16 条判据逐条改坏，测试必须变红）：`AllowedIP` 的每个网段都在「内侧/外侧」边界上有断言，`Control` 缺失导致的 TOCTOU 面用可注入的假解析器覆盖（域名解析到 `127.0.0.1` 必须拒、解析到公网地址必须真去拨号，防止「全拒」式假绿），重定向指向内网与超过 5 跳各自有独立用例。文案 key（`portal.net_*`）另有门禁：`handler_test.go` 会扫本包源码，要求每个 key 在 `config/locales/{zh-CN,en-US}.yaml` 里同时存在且 `%s` 个数一致——这一条当场抓出了 en 文件里两处 `值: 值` 形式的 YAML 语法错。
- 本轮为补齐 TOOLS.md 剩余可本地化项新增 20 个工具，并为此打包 10 个新库：prettier（代码格式化）、svgo（SVG 优化）、mermaid（图表预览 + 模板速查）、mammoth（Word 转 HTML / Markdown）、KaTeX（公式预览）、pangu（中英排版）、bwip-js（PDF417 / DataMatrix / 码制速查）、gifenc（多图合成 GIF / 视频转 GIF），加上零依赖的 PayPal-Stripe 手续费、五险一金、3D 打印成本、PCB 微带阻抗、五线谱纸、课程表纸、自定义屏蔽词检测。**它们全部是点开工具才 `await` 载入**：首屏同步 vendor 仍是 2 个（exifr + jszip，173 KB），新增 10 个库合计约 12 MB 躺在磁盘上但不进首屏。
- 有意并存的一对：`中西文自动空格`（零依赖正则，轻量、离线、可选项控制单位空格）与 `中英文自动排版`（真 pangu.js 规则，另带 HTML 模式与差异清单）。描述里已互指，不再重复第三次。
- 仍未落地的项（客观受限）：Whisper **small**（base 已接入；small 约 150 MB，未随包）、服务端 TTS 音色（仅浏览器 speechSynthesis）、手机归属地/快递（需要外部 API/数据源）、本地**生成式**总结/分类（翻译已落地；摘要为抽取式，不冒充生成式）。已落地：PaddleOCR 端侧高精度 OCR、MODNet 人像抠图 + U2Netp 通用抠图、Whisper tiny/base ASR、音频转写摘要、实时汇率（Wave 14）、服务端 Lanczos 放大（Wave 15，Go imaging；sharp 本身未引入）。已核实**不做**的：转 MP3（lame 是 LGPL）、UA 解析引 ua-parser-js（实测 AGPL）。`figlet` 已在 Wave 7 引入（只取 6 个字体、浏览器 ESM 懒加载，不再需要背整套字形库）；`gpt-tokenizer` 已在「不用管体积」放行后引入（nex-tokenizer.js，真实 BPE 词表）；地理面积/质心已由 turf 落地，缓冲带因 jsts 不可靠仍不提供。
- **2026-10-19 这 19 个新工具的验证全部走真浏览器 + 真数据**（内嵌 dist 的生产二进制、`NEXADMIN_PORTAL_NET_PROBE=true`，端口换到 8095 绕开缓存）：条码四个出图画布 410×173 / 278×173 / 350×167 / 222×212 与预估一致且文案给出真实静区 px；`坐标投影转换` 用 proj4 算出北京 CGCS2000 3° 带 E 448475.8151 / N 4419624.3249 并自检反算；`MAC`、`Unicode` 走内置表出真结果；透视对 6 行样例聚合出华东 3400／华北 1900／华南 950，清洗按「邮箱」列删 1 行、全角转半角 4 处；`我的数据导出` 如实列出 `nex_fav`/`nex_his`/`nex_in_*` 三类键的条数与预览。文件类不用仓库里的夹具——`File` + `DataTransfer` 在页面内直接合成（ASCII/二进制 STL、8 kHz WAV、纯色 PNG），**STL 体检对单位立方体算出体积 1.00 mm³、表面积 6.00 mm²、开口边 0、非流形 0**，`3D 模型查看` 真起 WebGL（571×297 画布、12 三角面/36 顶点）；色键对纯色绿图命中 2560/2560 像素（100%）并按边界如实警告「把主体也吃进去了」；`音频转 WebM/Opus` 录出 2.5 KB / 实测 69.1 kbps（目标 64 kbps）并解释「实时时长」。
- 站长四个工具打通真后端：`DNS` 拿到 example.com 的 A/MX/NS 并区分「没有这类记录」（空数组）与「拿不到别名链」（errors 给中文原因）；`HTTP` 出状态行＋按名排序的头＋TLS；`SEO` 抓 577 字节页面后点名缺 description／canonical／h1；`robots` 正确报 404 + `exists=false`，并说明「真正抓的是根路径下的 robots.txt，这不是跳转」。
- 联调当场修掉三处**只有跑起来才会现形**的口径错配：① 前端把后端已经写成 `IPv4` 的字段又拼一遍前缀，界面显示 `IPvIPv4`；② `statusText` 我回的是 `"200 OK"`，前端已在状态码后面拼一次，界面成「200 200 OK」——后端改成只回原因短语 `OK`；③ MX 的 null 记录（RFC 7505「该域不收邮件」）被格式化成 `"0 "`，看起来像截断，现在写成 `0 .（null MX：该域声明不接受邮件）`。这三处都补了断言或写进了契约注释，防止下一次再漂。（全文 0 命中，传了静默无效），静区只有 `padding` 生效，且实际像素 = `padding × 对应缩放`。早先上线的 `tools-x/bc3.js` 里「白边 px」因此是空转，PDF417 / DataMatrix 出来的静区其实是 0 —— 现在两处都改成 `padding`，标签与结论文案也按「格 → px」的真实换算写出。
- bwip-js 的静区旋钮已修：这个浏览器构建**根本没有 `margin` 选项**（实测全文 0 命中，传了静默无效），只有 `padding` 生效，且实际像素 = padding × 对应缩放。早先上线的 `tools-x/bc3.js` 里「白边 px」因此空转，PDF417 / DataMatrix 出来的静区其实是 0；两处都改成 `padding`，标签与结论按「格 → px」的真实换算写出，并由 portal-check 的 `2.9` 钉住不再回退。
- **Wave 2（2026-10-19 凌晨，+13 个工具）**：`GeoJSON 多边形面积与质心`、`GeoJSON 校验与坐标改写`（球面精确式 + GCJ/BD 逐点改写，赤道 1°×1° 实测 12,392.186 km² 对上公开参考值，质心用球面一阶矩闭合式，八分之一球面三角误差 0.000006 m）、`SSE 流式调试`（原生 fetch + ReadableStream 自研分帧，跨 chunk 半截行/多行 data/注释行/`\r`/id 继承都实测过）、`批量 URL 解析与拆分`、`分享短链（存到本站）`（走新加的 `share` 模块）、`文档问答与总结`（pdf.js/mammoth 本地抽正文 + 词面相关性选块 + 8000 字符预算，分段并发汇总）、`AI 全能改写工作流`（多风格并发上限 2，某一路失败不拖累其它路）、`3D 格式互转`、`3D 网格分割与分件导出`（glTF/GLB/OBJ/STL 导出 + 连通分量/子节点/等分三种拆件 + JSZip 打包，每次转换都做「导出→读回」自检并报出丢了什么）、`图片 OCR 文字识别`、`PDF 扫描页 OCR`、`IP 归属查询`、`WHOIS / RDAP 查询`（这两个是把已上线的 /portal/net/ip 与 /rdap 两个后端口接上界面，之前只有接口没有入口）。**OCR 这一档的真实状态要分开说**：`图片 OCR 文字识别` 与 PDF 的**文字层抽取**两档在真浏览器里跑通（真图认出 23 字符、confidence 93；文字层页 21 字符逐字对得上），但 `PDF 扫描页 OCR` 的**渲染→OCR** 这一支跑不通——本机 pdf.js 3.24.1 的 `RenderTask` 既没有 `finished`，`promise` 在渲染真跑不完时也不 reject（连纯文字页都 12 秒无进展、画布像素不变），这是库/环境的问题不是工具逻辑的问题。处理方式不是假装成功也不是静默卡死：单页渲染加了 25 秒硬超时，超时后给的是中文的「这版 pdf.js 在本机不回报完成信号，不是你的 PDF 坏了 + 下一步走文字层抽取或把该页另存成图片再用图片 OCR」，并且**不指向不存在的工具**（门户没有「PDF 转图片」，最初写错已被真机点检抓到）。要真做扫描页 OCR，得换渲染路径（`getOperatorList` 自己取图或升级 pdf.js），列为已知缺口。**→ 这一条里「本机 pdf.js 的 promise 不回报完成」的判定已于次日被证伪并撤回**：那次实测是在一个 `document.visibilityState='hidden'` 的自动化标签页里做的，浏览器会暂停后台页面的动画帧，而这份 pdf.js 的渲染循环正靠 `requestAnimationFrame` 推进——像素其实 1.8 秒就画上了，只是完成信号永远等不到。把 rAF 临时换成 `setTimeout` 后同一个隐藏页里 `promise` 468 ms 就 resolve。错怪库的那句话原本写在工具的用户文案里，现在也一并改了；修复见下条 Wave 3。
- **Wave 4（2026-10-19 清晨，+6 个工具＝共 261 个）**：`PDF 提取图片`（㉓ 里唯一还缺的一项）、`色轮取色`（⑫）、`图片 Token 估算`（㉔ 的图片那一半）、`测试数据生成器`（④）、`ULID 生成器` + `雪花 ID 生成器`（㉚）。全部零依赖零外链（文档原推荐的 faker / color-convert / gpt-tokenizer 一族都因为体积或「不走 CDN」的硬约束改用自实现，并写进各自的能力边界）。`sitemap.xml` 随之 262 个 `<loc>`。真机逐项验收：
  - `PDF 提取图片`：对 4 页合成件（第 1 页 1 张 1000×400 大图、第 2 页 2 张小图、第 3 页两张掩膜、第 4 页纯文字矢量）跑出 3 张 PNG + 1 条跳过原因（「这一页没有内嵌位图：矢量绘制页」），步长按 `data.length/(w*h)` 反推并报「RGB（无 alpha）=3」。
    **顺手抓一个只有真点才会现形的错**：占位符与文案都写着「留空＝取全部页」，代码里 `parseRange('')` 返回空数组、调用方只补了一句注释，于是点下去得到「本次处理 0 页 · 取到 0 张」，汇总排版还特别漂亮——现在留空真的铺满 `1..total` 再受 12 页上限约束。**「留空/默认/全部」这类字样都得有一条走到底的断言**。
  - `色轮取色`：色轮实测 138 种采样色（画布真在画），`#0080FF` 反查 → H 209.88°、三等分 `#FF0080`/`#80FF00`，白底 3.80:1／黑底 5.53:1（与手算 `L=0.22654` 一致）；`#7F7F7F` 时补了一条「饱和度≈0，转色相还是同一级灰」的说明，不让人以为配色坏了。
  - `图片 Token 估算`：内置回归算式自己核对 1024×1024→765、512×512→255（与 OpenAI 公开示例同值）；四种口径并排时按口径分列汇总，明确写「别把它们相加」。**这里也修掉一个数字框吞字符导致的假结果**：`<input type=number>` 会把 `abc` 静默清成空串，而 `num()` 的下限兜底又把空串当成 1 px 继续算，于是界面上一切正常、结果是编的。现在先看**原始字符串**，空与非法分开报。
  - `测试数据生成器` / `ULID` / `雪花`：用仓库外的**独立实现**复核（不复用车道代码）——17 条身份证逐条过 ISO 7064 MOD 11-2 定义式、改一位必失效；ULID 往返与 48 bit 上限编码一致、同毫秒 200 条字典序严格递增；雪花按位切块反拼等于原值、机器位与序列与打印一致、41 bit 寿命实测 69.7 年。
  - **两次把我自己写错的「已知答案」纠正回来**（这点值得记进纪律）：① 我抄给车道的 ULID 对照（`1174018291234 ↔ 01ARYZ6S41`、`0xFFFFFFFFFF → ZZZZZZZZZZ`）是错的，`01ARYZ6S41` 对应 `1469918176385`，而 `ZZZZZZZZZZ` 已是 2^50−1、越过了 48 bit，合法上限前缀是 `7ZZZZZZZZZ`；② 我自己第一版校验脚本用了网上流传的身份证权重表 `7 9 10 5 8 4 1 6 3 7 9 10 5 8 4 1 6`，据它判定车道生成的 12 条号码「全部校验位不符」——按定义式 `Σ aᵢ·2^(18−i) ≡ 1 (mod 11)` 复核才暴露**错的是我的表**（正确序列第 7 位与第 17 位是 2，不是 1/6）。**结论：判据类「标准向量」必须有出处或直接用定义式，抄表（包括我脑子里那张）不算证据。**
- **Wave 3（2026-10-19 清晨，+3 个工具＝共 255 个：内联 49 + 分组 206，34 个分组文件）**：`AI 工具链编排`（⑰）、`收藏与历史云同步（无账号）`（㉑）、`网页源码取回（指定 UA）`（⑦，之前 `/portal/net/fetch` 是有接口没入口的孤儿口），外加两处根修与 `#s=` 可分享结果页。`sitemap.xml` 随注册表变成 **256** 个 `<loc>`（首页 + 255），后台目录 `total=255`，`portal-check` 与 `gen-seed` 全绿。逐条真机验收：
  - **扫描页 OCR 根修**（`tools-x/ocr.js`）：无文字层的页不再走「渲染→等完成信号」，改为从 `getOperatorList()` 里取 `paintImageXObject` 的内嵌位图（`objs.get(id, cb)` 带回调取，stride 由字节数反推：实测这份构建给的是每像素 3 字节，透明像素合成到白底）。对基线是页面内用 pdf-lib 现造的两页纯图 PDF（900×260），识别结果 `SCAN ALPHA 12345`／`BRAVO SIX SEVEN` 与画上去的字符串逐字相同，置信度 95.9／96.1，整趟 2 页含引擎就绪只花 2.9 秒，且**不需要标签页在前台**。取不到整页原图（多张图拼版、只有 1 位掩膜、有文字层还硬要对比）才退回渲染；渲染期间把 `requestAnimationFrame` 临时接到 `setTimeout`（实测同一隐藏页 468 ms 就 settle），结束立刻还原。
  - **无账号云同步**：真后端跑通「POST 新建 → PUT 覆盖同一码 → 抹掉本机四类数据 → GET 恢复」，中文收藏名、带花括号的 JSON、便签与草稿键值逐字符回到原值；只写 `nex_fav`/`nex_his`/`nex_notes`/`nex_in_*` 与自己的 `nex_vault_cloud`，别的键一律不碰；默认不含输入草稿，勾上才带并二次确认。
  - **可分享结果页**：`tools.html#s=<码>` 交给分享工具自动读回；`kind=result` 且来源工具名在本机注册表里时给出「在「<来源工具>」里打开」，实测把 `{"a":1,"b":[1,2,3],}` 原样送进 `JSON 智能修复` 的输入框。
  - **工具链 Agent**：AI 未配置时给的是「服务器侧要设哪三个变量 + 现在可改用哪个单步工具」；把 `/portal/ai/chat` 打桩、`/portal/api/run` 走真后端，两步链得到 `SGVsbG8gTmV4VG9vbHM=` 与 `0fd460d6…892ae`，与另开 Node 用 `crypto` 独立算的完全一致；计划里混进目录外的 `magic.saucedown` 时**整条拒绝**并列出被拒名字，不"少跑几步"了事。
  - **UA 取源码**：真出网抓 example.com 得 200／577 字节／8 个响应头并正则抽出 `<title>Example Domain`；选 Googlebot 预设时后端原样回显 `userAgent`，证明参数真的到了那一跳。本地守卫先发请求前就拦下 `javascript:`、`data:`、`file:`、内网与 `169.254.169.254`、端口 8080、>200 字符 UA、含控制字符 UA、以及 200~20000 之外的显示长度。
  - 后端配套：`kind` 白名单加 `vault`（并强制合法 JSON）、新增 `PUT /portal/share/:code` 与一次性 `manageKey`、迁移 `006_share_manage_key.sql`（mysql／mariadb／postgres 各一份）；`go test ./internal/modules/share/...` 通过。同轮修掉两处**只有真机才看得见**的文案缺陷：① 后端的 `limit` 是一句话，前端当数字用，拼出「后端上限 正文最多取 524288 字节；不执行页面脚本… 字节」这种病句——改成独立一行「后端取文口径」；② `javascript:` 这种不带 `://` 的伪协议掉进「地址没有协议头」的错报里，现在先按协议名判，报错说的是真原因。
  - **这一轮最大的教训是「先怀疑测试环境，再定罪产品」**：除了上面撤回的 pdf.js 结论，同一批里还有一次——想验 UA 的 CRLF 注入拦截，结果 `\r\n` 被 `<input>` 按 HTML 规范直接剥掉，看起来像"守卫没生效"，其实换成 `\u0001` 就命中了；环境帮忙挡了一道，不等于代码那道检查多余。（`nexadmin add module share` 生成骨架 + 匿名短链通道，`tool` 列由迁移 `004`（code 索引）与 `005`（tool 列）补上，三引擎各一份）与 `portalapi`（开放 Tools API，公开标准向量做验收）；`portalnet` 多了 `ip`/`rdap`/`fetch` 三个出网口与一条 `sse-demo`（本机自造事件流，专门用来端到端验证 SSE 工具，不出网所以不受探测开关约束）。修掉的缺陷：`ai.js` 里 `if (/ai_not_configured/.test(msg))` **在生产上永远不命中**——后端文案已被 `config/locales` 覆盖成中文，只回译文，所以那 21 个 AI 工具在未配置时看不到站长该设哪个变量；现在两种形态都认并把后端原话一起打出。另：我给 `vendor/nex-three.js` 重新打包加导出器时**漏掉了 `NexThree.THREE` 这个自引用键**，会打断已上线的 `view3d.js`（它读 `THREE.X`）——新包改成"顶层铺开 + 同时挂 `THREE` 键"两种取法都成立，并在真浏览器里回验了「3D 模型查看」仍能出 571×297 画布。教训：**改共享 vendor 产物前要先把所有消费者读取的属性链 grep 出来**，用 `vm` 探全局形状不够。
- **OCR 这一项：授权与引擎都解决了，语言包按部署投放**。核实过程留在 `web/public/vendor/LICENSES.md`：`tesseract.js` 包内 `LICENSE.md` 正文、`tesseract.js-core` 的 `LICENSE` 正文、上游模型仓库 `tessdata_fast` 的 `LICENSE` 正文**都是 Apache-2.0**；npm 语言包 `@tesseract.js-data/eng` 里**确实带 `LICENSE.md`，正文是 Apache-2.0**，可它的 `package.json` 却写 `license: MIT`——按本项目的纪律取正文不取字段（与 ua-parser-js 那次同一类问题；本文件与 LICENSES.md 早先「npm 包里根本没有 LICENSE 文件」的说法已于 2026-10-19 更正）。引擎四个文件（6.8 MB）已进仓库；`*.traineddata.gz` 不放仓库，因为 `embedweb` 会把 `web/dist` 整个内嵌进 Go 二进制——实测一枚不含语言包的二进制是 **63 MB**，塞进 10.4 MiB 的英文包就奔 74 MB，再加中文更多。**部署时把语言包丢进 `web/public/vendor/ocr/lang/` 再 `npm run build` 即可**，工具会探测并只列出已安装的语言，一个都没有时给的是这条投放指引而不是假成功。
- 早期三条并行任务（`dev.js` 10/16、`docs.js` 2/12、一条 `net.js` 完全没产出）留下的缺口，已由后续四条车道 + 我自己写的 `kit.js`/`ai2.js` 补齐；那条任务残留的 `file.js`（`PDF 加水印`、`PDF 删除与重排页`）与 `kit.js` 功能重复，已移出仓库以免目录出现两个同名工具，需要时可从 `…\8d554778\parked\file.js.redundant` 取回。
- **Wave 5（2026-10-19 晚间，+13 个工具＝共 274 个）**：`JS/CSS压缩`（minify3, terser+csso 真库压缩）、`OpenAPI 全量校验`（apichk, 外链预检→swagger-parser→端点清单）、`短链分享结果页`（shottr, vault 视图 + updatedAt）、`AI 自动 SEO 演示`（seoflow, 后端未实现时的本地 mock 管线）、`Unicode 装饰`（deco1, 花体/上下标/圈字符）。同时补上三档已就绪但未挂标签的文件：`paper9.js`（文本转 PDF/图片，pdf-lib 排版引擎）、`ref10.js`（MIME/端口速查，内置表）、`spec9.js`（设计尺寸速查，A4/A3 标准）。全部通过门户门禁 `portal-check.mjs` 与种子生成器 `gen-seed.mjs` 验证，注册表 **274** = 内联 49 + 分组 225。后门端的共享管理键闭环（`manageKey` + `updatedAt`）已在 `share` 模块落地（迁移 006_share_manage_key.sql，go test ./internal/modules/share/... 通过）。
- **UX 去重与动效（2026-10-20）**：门户此前有三套功能重复的分类导航——左侧主菜单、目录视图里 JS 动态生成的白色 `#directorySide`、顶部 `#filterChips` 标签条，以及首页的 `#categoryStrip` 卡片条。现在只保留左侧主菜单一套：删掉 `renderDirectory()` 里生成 side 列表的代码、删掉两处静态标签条与 `#filterChips` 的监听（元素移除后保留监听会抛 TypeError）。另外加了：Hero 区 canvas 粒子连线背景、标题流光渐变（`gradient-flow`）、鼠标视差、列表 hover 上浮（`scale(1.02) translateX(5px)`）、`IntersectionObserver` 滚动淡入、骨架屏、Toast 毛玻璃；全部走 `transform`，并有 `prefers-reduced-motion` 降级。真机截图（Playwright，1440×900 与 390×844）验证首页/工具详情页/移动端布局均正常，HTTP 返回的 HTML 中 `categoryStrip` 与 `filterChips` 命中数为 0。**两条工程教训**：① `web/public/tools.html` 是纯静态页，改完必须 `npm run build` + 重建 embedweb 二进制并重启，光刷浏览器看到的还是内嵌旧版；② 别在 shell 里内联带 `$(` 的 JS 正则——bash 会把它当命令替换，曾把整份 tools.html 清成 0 字节，恢复自 `web/dist/tools.html`，此后这类脚本一律写成独立 `.mjs` 文件执行。
- **半成品排查（2026-10-20）**：全量扫描 `mock / 演示 / 占位 / 尚未 / 简化版` 并检测 `renderDemo` 兜底是否还有工具落到它——**当时 274 个工具都有真实 mount，没有假功能**；抽查「图片去水印 / 视频转音频 / PDF 转 Word / Excel 转 PDF / 图片压缩 / PDF 拆分」六个"听起来很神"的工具，实现分别是 Canvas 覆盖/像素化/模糊、Web Audio 抽音轨转 WAV、pdf.js 抽取 + docx 生成、exceljs + pdf-lib、Canvas 编码、pdf-lib 逐页拆分，都是真处理。补掉三处真实缺口：
  1. **课程表纸生成支持预填课程**：新增「课程内容」多行输入（每行一节课、用 `|` 分列，行优先填格），报告给出「填入 N 格 / 其中 M 格过长已截断」，能力边界同步改写（不再是"空白模板"口径）；
  2. **PDF 拆分加「下载全部 N 页（ZIP）」**：pdf-lib 逐页导出 + JSZip 打包，真机验证 3 页文档下载出 `split-pages.zip`；
  3. **文案与真实能力对齐**：图片去水印从"智能处理水印区域"改为"框选区域后用覆盖/像素化/模糊去掉水印"；文档问答里"OCR 工具尚未注册"的过期说法改为指向「图片 OCR 文字识别」。
  另外发现**数据库里的工具描述会落后于门户**：种子按 name 只增不改，门户改过描述后旧库不会更新。新增 `seedDescriptionFixes`（`internal/modules/nextools/seed.go`）：仅当库里的值仍等于旧出厂值时才更新，运营在后台改过的描述不受影响；本轮校正了 4 条。
- **图片能力补强（2026-10-20，275 个工具）**：① 「图片压缩」新增**目标体积模式**——二分搜质量（0.12–0.95），仍超标就按 0.85 递缩宽度到 200px 下限，达不到时明确报「压不到 X KB」并给 WebP/放宽目标/裁剪三条出路；真机实测 1600×1200 噪声图 1.86 MB → **50.9 KB（目标 ≤60 KB，质量 0.60）**。② 新增「**证件照尺寸**」（`tools-x/idphoto.js`）：一寸/小一寸/二寸/小二寸/大一寸/护照/签证/驾照 8 种毫米规格，按 300/150/72 dpi 精确换算像素（`mm÷25.4×dpi` 四舍五入），cover 居中裁剪 + 缩放/垂直偏移，可选**纯色色键换底**（取四角中位色 + 距离容差，报告给出实际替换比例，并明说"复杂背景会误换"），支持下载单张与 **6 寸相纸排版**（152×102 mm 自动行列 + 裁切线）；实测一寸 @300dpi 出图 295×413、换底命中 81.7% 像素、单张与排版均下载成功，报告 100 ms 内出现。
- **依赖原则落地（2026-10-20，2026-10-21 更新）**：按「有开源就不自己写」重新盘了一遍——门户共引入 **50+ 个开源库**（`web/public/vendor/*.js`，`LICENSES.md` 60 条登记，全部核对过 LICENSE 正文）。本轮把三处自写换成了官方库：**短 ID → nanoid 6.0.2**、**ULID 生成 → ulid 3.0.2**（单调档用 `monotonicFactory`，往返自检保留本站编码器做比对）、**图片压缩 → browser-image-compression 2.0.2**（目标体积/质量二分由库执行）。真机复验：短 ID 5 条 × 21 字符、ULID 26 字符且单调断言与往返自检均通过、噪声图 1.86 MB → **57.4 KB ≤ 60 KB**，无 JS 错误。后又补了 `@turf`（面积/质心，buffer 因 jsts 不可靠未提供）、`chinese-days`（节假日/调休/农历）、`gpt-tokenizer`（真实 BPE）、`@goliapkg/wubi`（五笔 135k 词库）、`@xenova/transformers` + BGE 量化模型（端侧向量），见 `LICENSES.md`。仍然自写的只剩三类：① 授权/体积不允许（ua-parser-js 是 AGPL、ffmpeg.wasm 是 LGPL/GPL、faker 约 1 MB 未引入）；② 没有合适开源（雪花 ID 无权威小库、证件照/纸张排版、课程表 Canvas 排版）；③ 校验/教学代码（ULID 往返自检的编码器、身份证 ISO 7064 校验、Luhn）——这些是断言工具而非重复造轮子。
- **效果优先补强（2026-10-20）**：体积不再是约束后补了三件直接影响效果的件：① **OCR 语言包内置**（`vendor/ocr/lang/eng.traineddata.gz` 2.9 MB + `chi_sim.traineddata.gz` 1.7 MB，Apache-2.0），真机识别合成图「NexTools 2026 / 你好工具」成功，引擎就绪 3.12 s、总计 4.32 s；探测缓存改为「全未装时 5 分钟过期」，部署后不用等 24 小时。② **Token 计数改用 gpt-tokenizer 4.1.0**（4.1 MB，MIT，o200k/cl100k/r50k 三套官方词表），`hello world` = 2 tokens（与官方一致），中文 8 tokens，并给出与旧启发式估算的偏差。③ 二进制随之涨到 **120 MB**（含下面 275 个静态工具页）。
- **交互增强（2026-10-20，全部真机验证）**：修掉三个真 bug——**搜索不过滤**（删标签条时把过滤条件一起删了）、**收藏不持久化**（`toggleFav` 只改内存 Set，从未写 localStorage）、**键盘打不开条目**（`div[data-tool]` 无 keydown）。增强：搜索改为**评分排序**（名称前缀 100 / 包含 95 / 拼音首字母 70 / 全拼 68 / 字符乱序 60 / 描述 40），拼音索引懒加载（450 KB，仅在搜索时载入）；首页新增「**最近使用**」面板（空则隐藏，点击直达）；收藏/历史弹窗加**筛选框**（支持拼音首字母）与历史**按名称/时间排序**。实测：「压缩图片」命中图片压缩、「tpys」「tupian」均命中、收藏 3 条筛出 1 条、历史按名称排序正确、最近使用 3 条可点开。
- **SEO 结构化（2026-10-20）**：生成了 **275 个独立工具页**（`web/public/tools/<拼音 slug>.html`，49 MB），每页替换了 `<title>`、description、og:title/description，注入 `canonical` 与 `window.__autoTool`；打开工具时地址栏用 `history.replaceState` 换成对应静态页（刷新仍落在该工具），分享按钮直接用当前语义 URL；`sitemap.xml` 改为输出 `/tools/<slug>.html`，映射由生成脚本写入 `internal/modules/nextools/tool_slugs.go`。实测 `/tools/tu-pian-ya-suo.html` 返回 200、title 为「图片压缩 - NexTools 在线工具」、打开即进入该工具、刷新保持、sitemap 含该地址。**每次增删工具后要按顺序跑**：`node .github/scripts/gen-seed.mjs` → `node .github/scripts/gen-tool-index.mjs` → `node .github/scripts/gen-tool-pages.mjs` → `cd web && npm run build` → `go build -tags embedweb`。
- **首屏按需加载与视觉收口（2026-10-20）**：首屏不再同步加载 50 个分组脚本。新增 `web/public/tools-index.js`（39.5 KB：275 条工具元数据 + `__nexFile` 名称→实现文件映射，由 `.github/scripts/gen-tool-index.mjs` 逐文件沙箱执行精确生成），tools.html 首屏只加载 `_core.js` + 索引；`openTool` 遇到未加载的实现时先显示「正在加载…」，再按映射载入对应 `tools-x/*.js` 后重入。`exifr / jszip / pdf-lib / pdf.js` 也从首屏移除，改为 `PRELOAD` 表按工具加载（PDF 合并/拆分/图片转 PDF/Excel 转 PDF/PPT 转 PDF/PDF 转 Word/EXIF/ZIP）。门禁 2.5 升级为**双通道校验**：分组文件必须被 script 标签或 `__nexFile` 索引引用，且索引里的文件必须存在；所有路径改为绝对（静态工具页在 `/tools/` 子目录也能加载）。实测首屏传输 **1186 KB → 145 KB（脚本 48 KB）**，目录仍 275 行；点开 ULID 才请求 `ids3.js`、点开 PDF 合并才请求 `pdf-lib`+`jszip`、点开 EXIF 才请求 `exifr`，均正常。视觉上统一主色为一种蓝（按钮不再蓝紫渐变）、次要文字加深到 `rgb(91,120,153)`/11px、侧栏背景提亮一档；同时修掉启动时「全部工具」被误标选中的残留。
- **批量处理（2026-10-20，新功能第二项）**：「图片压缩」升级为**多文件队列**——最多 50 张、统一参数（目标体积/质量/最大宽/格式）、逐张处理并显示进度、单张失败不中断且列入报告；结果按张给出前后体积（未达目标会标注），单张直接下载、多张自动打包 `compressed-N.zip`（jszip 按需加载）。实测 3 张不同尺寸噪声图 3.38 MB → **224 KB（每张 ≤80 KB 目标，节省 94%）**，ZIP 下载成功。回归脚本新增该用例，当时 **15/15 通过**（现为 35 项，见下）。
- **私有部署管理面板（2026-10-20，新功能第三项）**：后台「工具管理」顶部新增统计区——**工具总数 / 已启用 / 总使用次数**三个指标卡、**分类分布**（工具数与使用量横条）、**使用 Top 10**、**近 14 天趋势**（CSS 柱状）。数据来源：`GET /nextoolses/stats`（登录 + `nextools:list`），新增迁移 `007_tool_use_daily.sql`（mysql/mariadb/postgres）建 `biz_tool_use_daily` 表，门户匿名计数在原有累计值之外按天聚合（只存日期 + 工具 ID + 次数，不含 IP/UA；写入失败不影响主计数）。文案进页面级 `locales/{zh-CN,en-US}.json`，全部使用语义 token。验证：`go vet ./internal/modules/nextools/...`、`go test`、`npx tsc --noEmit`、`npm run build` 均通过；未登录访问统计接口返回 **401**，服务启动即完成迁移。**注意：按天数据从本次部署开始累积，历史用量只在累计值里。**
- **批量格式转换（2026-10-20）**：「图片格式转换」升级为多文件队列（与压缩同一套交互）——最多 50 张、目标格式 PNG/JPEG/WebP、质量与「最大宽（0=不改）」、逐张进度、失败不中断；单张直下、多张打包 `converted-N.zip`。实测 3 张 PNG→WebP、最大宽 500 生效（600/800 均缩到 500）、ZIP 下载成功。
- **意图搜索（2026-10-20，新功能第一项）**：在关键词/拼音之上加了一层**同义词意图扩展**（20 组：变小→压缩/瘦身/减体积、拆开→拆分/分开、朗读→语音/TTS、真假→校验、证件照→一寸/二寸…），并自动把查询里的英文/数字 token 拆出来参与匹配（`合并两个pdf` 能同时命中「合并」与「pdf」），多词命中加权（每多命中一个词 +10，上限 +20）。实测：`图片变小`→图片压缩、`把 PDF 拆开`→PDF 拆分、`朗读文字`→文字转语音、`身份证真假`→身份证校验与解析、`做个证件照`→证件照尺寸、`合并两个pdf`→PDF 合并/拆分。**为什么当时不是向量检索**：2026-10-20 本机到 HuggingFace 不可达（`huggingface.co` 与 CDN 都超时），模型权重下不来，于是先落同义词层，接口不变。**2026-10-21 复测已可达**：BGE-small-zh-v1.5 量化模型（24 MB）已随包落地为「本地语义检索」，运行时只读同源 `/vendor`、零外网请求；意图搜索保留为零下载的快速召回层，两者并存。回归脚本已加两条意图用例。
- **暗色主题、移动端分类与回归脚本（2026-10-20）**：主题切换不再用 `hue-rotate`，改为真正的 `html.dark` CSS 变量覆盖（背景/卡片/输入框/结果区/弹窗/侧栏共 20 组），选择持久化到 `localStorage.nex_theme`，并在 `<head>` 提前套用避免刷新闪白；实测切换后卡片 `rgba(18,30,48,.74)`、刷新保持。移动端目录新增横向分类条（≤760px 显示，桌面沿用左侧菜单），实测 10 个按钮、点击「图像处理」筛出 14 个工具。新增 `.github/scripts/regression.mjs`（Playwright，需后端已启动）：**35 项**断言覆盖目录完整性（291）、首屏只加载 `_core.js`、词序/拼音/意图搜索、收藏持久化、键盘 Enter、分组与 PDF 库懒加载、批量压缩/转换 ZIP、节假日/地理/音标/PDF 批量、五笔编码、语言代码、汇率、目录导出 JSON、随机语录、目录读取不污染全局行、视频转码、端侧语义检索 Top1、Excel 读写、图片尺寸 CSV、JSON 结构 Diff、ASCII 艺术字、CSS 边框、暗色持久化、暗色下自定义表格不白底浅字、移动分类条、运行期零外网请求与零 JS 错误；实测 **35/35 通过**（2026-10-21），失败时退出码 1，可直接接 CI。
- **全站暗色 + 移动巡检（2026-10-21）**：242 个分组工具直接挂载、49 个内联工具真开，在 390×844 暗色视口下 **0 未捕获异常、0 页面横向溢出、0 低对比文本**（静态初始态；图片尺寸表格的动态白底问题是定向审计发现的，已修并固化成回归断言）。






  1. **短链分享把工具深链当短码**：`shottr.js` 的深链初始化用 `replace(/^#s=/i,'')` 取码，遇到 `#t=短链分享` 时原样保留，于是 PUT 出 `/portal/share/%23t%3D短链分享`（400）。现在只认 `/^#s=([A-Za-z0-9_-]{4,64})$/`，并对输入框做归一化（支持完整短链 / `#s=` / 裸短码）与格式校验；非法输入本地拦下、不发请求，`#t=` 会提示「这是工具深链，不是分享短码」。
  2. **OCR 每次打开探测 12 个语言包**：全缺时就是 12 条 404（`vendor/ocr/lang/*.traineddata.gz`），控制台一片红。探测结果现在缓存到 `localStorage` 24 小时，第一次之后不再发 HEAD。
  3. **AI 自动 SEO 每次点击都打一个必然 404 的接口**：后端没有 `/portal/ai/seoflow`，原实现每次生成都先 fetch 再降级。现在首次 404 后记 `nex_seoflow_down_at`，6 小时内直接走本地模拟。
  其余非 2xx 均为预期：`/portal/ai/chat` 400（未配置上游，界面给的是中文配置指引）、429（遍历速度远超每分钟 20 次限流）。

- 下一轮缺口：`拍照翻译`（后端需 vision 模型）、`AI 抠图 / ASR / 服务端 TTS`（rembg / Whisper 容器）、本地**生成式**小模型（总结/翻译/分类；当前只随包 BGE 做向量检索）。OCR 语言包已随包（eng 2.95 MB + chi_sim 1.72 MB gzip），不再需要部署时投放。这些不阻塞当前 291 工具的上线验收。
- 后端 `go test ./...` 目前有一项**框架自带**失败：`core/ctl` 的 `TestVerifySHA256` 断言 sidecar 权限为 `0600`，Windows 上 chmod 是模拟的（实际报 `0666`），属于平台差异，不是本项目代码问题；框架区不可改，遇到请先确认自己在 Linux/macOS 上跑。
- 内联老工具里仍有 28 个不显示「填入示例」：文件类（图片 / PDF / ZIP / EXIF / 音视频）与纯生成器（UUID、密码、Lorem Ipsum、屏幕尺寸检测等）——它们没有可填的文本框，硬塞示例只会误导。文件类工具若写了说明性 `sample`，点按钮会把那句话 toast 出来。本轮新补了 30 多个工具的示例，并逐个在真浏览器里「点示例 → 点运行」验证过：200 个工具中 137 个由示例直接产出真实结果，34 个给出如实的环境依赖提示（没后端的 AI、需要选文件的工具、需要摄像头权限的），0 个把示例填完还报错。
- **首屏的真实代价要把话说全**：上一轮讲的「首屏同步 vendor 只剩 2 个 173 KB」只算了第三方库，**没算 28 个分组脚本本身**。它们是同步 `<script>`（目录、搜索、命令面板、计数都要靠注册表，注册表就在这些文件里），合计 1.27 MB 原文 / **约 450 KB gzip**，加上 `tools.html` 50 KB gzip。所以门户首屏实际约 500 KB 传输量——比单文件时代大了两个数量级，换来的是「加一个工具只碰一个文件」。真要再降，就得把「名字索引」和「实现体」拆成两层（索引进首屏、实现体点开才取），那是一次结构性改动，本轮没做。
- 门户没有离线缓存：`sw.js` 是框架跟踪文件，未改。要让 `/tools.html` 与 `/vendor/` 进 shell 缓存，需要框架开放该扩展点（改本地文件会在升级时生成 `.bak` 并 WARN）。
- `AI 写作助手 / AI 文案生成 / AI 绘图` 与 `ai.js` 的 15 个工具都依赖上面那组环境变量，没配就明确提示未配置。
- 站点没提交过 git commit（仓库无 `user.name/user.email`，是否设置由你决定）。

### 真后端已验证的行为（2026-10-18，phpStudy MySQL + `-tags embedweb` 产物）

> 下面这组数字是 **2026-10-18 那一轮**的现场（当时 200 个工具）。2026-10-19 扩到 239 后用同一枚 `-tags embedweb` 二进制复验：`total=239`、`pageSize` 仍被框架钳在 200、`sitemap.xml` 变成 **240** 个 `<loc>`、门户目录去重后 239 行、`/tools-x/*.js` 全部 200，并且四个 `/portal/net/*` 接口在真后端上跑通（默认关闭时 `enabled=false` 且探测返回中文引导；开了 `NEXADMIN_PORTAL_NET_PROBE=true` 才真出网）。历史结论本身不改，避免把「当时的现场」和「现在的规模」混成一句。

- 种子 200 条入库；`GET /api/v1/portal/tools?pageSize=200` 一次返回 `total=200` 且行满 200；重启不产生重复。后台台账同样数到 200（早期那次是 164 条）。
- 门户静态资源由二进制内嵌提供：`/tools.html` 200、`/tools-x/kit.js` 200（内容校验过 `setRotation` 只在修复版里出现），`/robots.txt` 与 `/sw.js` 200。
- `GET /api/v1/portal/sitemap.xml` 200 且 201 个 `<loc>`（首页 + 200 工具），全部绝对地址；`Host: bad host`（含空格）与 300 字符超长 Host 都被 **400** 拒绝。取舍要讲清楚：**语法合法但陌生**的 Host（如 `evil.example.com`）会被照抄进 `<loc>` 并返回 200 —— 这只污染攻击者自己收到的那份，且值已做 XML 转义；要做严格白名单需要框架暴露站点域名配置，目前 `config` 里没有可复用的字段。
- 匿名计数与限流：`POST /portal/tools/:id/use` 打满 30 次/分钟后第 31 次起 429，`useCount` 与热度排序跟着变。
- AI 未配置时，前端经真实后端拿到的是中文化的可执行提示（指明 `NEXADMIN_PORTAL_AI_BASE_URL` / `NEXADMIN_PORTAL_AI_KEY`），不是裸 key 也不是英文异常。
- **修掉一个只有真库才能暴露的 bug**：业务种子原来不带租户上下文，`tenant_id` 落成 0，而后台列表按登录租户过滤 → 「门户有目录、后台空表」。现在 `seedData` 走 `tenant.With(ctx, tenant.DefaultID)`。多租户部署时出厂目录只落默认租户，这是已知取舍。
- 首屏瘦身已做两轮。第一轮：`pdf-lib.min.js`(525 KB) 与 `pdf.min.js`(366 KB) 不再同步加载，改为空闲预加载 + 挂载内 `typeof` 兜底；实测用懒加载的 pdf-lib 生成 PDF、再用懒加载的 pdf.js 回读得到 `pages=1 text=NexTools lazy ok`。第二轮：`qrcode`(55 KB)、`jsbarcode`(61 KB)、`marked`(35 KB)、`purify`(21 KB)、`turndown`(26 KB)、`diff`(17 KB) 共 214 KB 改为**点工具时才 await 载入**，首屏同步 vendor 从 8 个脚本 390 KB 降到 2 个 173 KB（只剩 `exifr` 与 `jszip`——它们在多个同步 handler 里被直接调用，改 async 的爆炸半径大，留作下一步）。这六个工具逐个在真浏览器里点过：二维码画出 512×512 画布、条形码出 SVG、Markdown 编辑器出渲染 DOM、HTML 转 Markdown 与文本 Diff 出文本结果；Markdown 编辑器在库到位前先显示「预览库加载中…」而不是静默空白。
- 「使用次数」列在窄视口下由 `mobile:'hidden'` 隐藏（移动优先设计），不是缺列。
