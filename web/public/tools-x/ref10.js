/* NexTools 门户 · 分组「MIME 类型速查 / 端口号速查」（TOOLS.md ⑦：内置数据 · 本地）
 * 走的是本项目已有的「内置数据 + 检索」范式（见 kit.js 的 HTTP 状态码速查、geo2.js 的 MAC 地址厂商查询）：
 * 自己整理一张节选表 → 检索命中就逐字段吐出 → 命不中就明说「表是节选」并给出权威查法 → 非法输入在本地用中文拦下。
 * 两张表都不对齐 IANA 全量登记，条目口径截至 2026-10；不确定的条目一律不收——条数不写死在文案里，
 * 一律由 MIME.length／PORTS.length 现算并在输出中如实报出（少收几条不算错，收错一条才会误导人）。
 * 全部本地字符串比较，不发任何网络请求。 */
(function () {
  var H = (window.__nexH || {});
  if (!H.def) return;

  var MCOLS = ['典型扩展名', '常见用途', '文本还是二进制', 'charset 参数口径', '在 HTTP 里怎么用', '检索标签'];

  // ── 表 1：MIME 媒体类型（常用节选）────────────────────────────────────────
  // [0] 类型串  [1] 典型扩展名（空格分隔，无点）  [2] 常见用途  [3] 文本还是二进制
  // [4] charset 参数口径  [5] 在 HTTP 里怎么用  [6] 检索标签（中英都放这里，中文关键词靠它）
  // 只收自己确信的条目：带 x. 前缀的一律标「未注册（事实标准）」——依据是 RFC 6838 的树划分规则，
  // 不是逐条去查注册表；其余条目不声明注册状态，要权威口径请到 iana.org。
  var MIME = [
    ['application/json', 'json jsonl jsonc', 'REST／GraphQL 接口正文、配置文件', '文本（内容本身是 Unicode 文本）',
      '不要带：这个媒体类型的注册文档没有定义任何参数；跨系统交换必须用 UTF-8（RFC 8259，注册口径后由 RFC 9535 更新）',
      '请求体写 Content-Type；期望 JSON 响应写 Accept。多数解析器容忍多余的 charset，但严格按注册写法不该带',
      'json api 接口 rest 配置 结构化数据'],
    ['application/problem+json', 'json', 'RFC 9457 的标准错误响应体（Problem Details）', '文本',
      '同上：+json 后缀按 RFC 6839 走，不额外定义参数',
      '响应用；Accept 里并列 application/json 与 application/problem+json，才能区分「业务数据」和「结构化错误」',
      'json 错误 problem 报错 接口 api 后缀'],
    ['application/json-patch+json', 'json', 'RFC 6902 的 JSON Patch 指令数组', '文本', '同上，不带参数',
      'PATCH／PUT 请求体的 Content-Type；带 ops 数组（add／replace／remove／test）', 'json patch 增量 更新 后缀'],
    ['application/merge-patch+json', 'json', 'RFC 7396 的合并补丁（null 表示删字段）', '文本', '同上，不带参数',
      'PATCH 请求体；与 json-patch 的区别是「整对象覆盖」而不是「指令数组」', 'json merge 增量 patch 更新 后缀'],
    ['application/x-ndjson', 'ndjson jsonl', '每行一个完整 JSON：导出、流式接口、大模型语料、批量任务', '文本',
      '没有通用注册口径，实践按 UTF-8；x. 前缀本身就表示未注册（RFC 6838）',
      '响应体配 Transfer-Encoding: chunked 逐行推；请求体用于批量导入。别拿 application/json 装多行——那要求整体是合法 JSON 数组',
      'jsonl ndjson 流式 导出 语料 逐行 批量'],
    ['application/json-seq', 'json-seq', 'RFC 7464 的 JSON 文本序列（每条前置记录分隔符）', '文本', '规范固定 UTF-8',
      '流式接口的标准化替代写法；现实里生态支持薄，NDJSON 仍是事实标准，查表时两个都看一眼', 'json 序列 流式 seq'],
    ['application/vnd.api+json', 'json', 'JSON:API 规范的数据文档', '文本',
      '禁止带：JSON:API 要求类型串不带任何参数，服务端收到带参数（含 charset）的请求体按规范应回 415',
      '请求与响应都用它，Accept 也要显式协商；这是「带参数就会被拒」的典型，别照抄 application/json 的习惯',
      'json api jsonapi 规范 接口 后缀'],
    ['application/hal+json', 'json', 'HAL：用 _links 给出可跳转链接的响应', '文本', '按 +json 口径不带参数',
      '响应体；客户端按 Accept 协商（超媒体 API）。它是草案口径而非正式标准，跨团队先确认', 'json hal 超媒体 链接 接口 后缀'],
    ['application/ld+json', 'jsonld jsonld+json', 'JSON-LD：结构化数据、SEO 标注（schema.org）', '文本',
      '可带 profile 参数；charset 按 +json 口径不必带', '响应体；爬虫与搜索引擎按类型串识别。与 +json 同一族（RFC 6839）',
      'json ld 结构化 标注 seo 语义 后缀'],
    ['application/geo+json', 'geojson', 'GeoJSON：矢量地理数据', '文本', '不带参数，固定 UTF-8',
      '响应体；+json 后缀族。地图前端默认按它取数据', 'geojson 地理 地图 坐标 矢量 后缀'],
    ['application/xml', 'xml', 'XML 载荷：SAML／SOAP／配置文件／接口报文', '文本',
      '可带；没带时按文档自己的 XML 声明（encoding 伪属性）判，两者不一致就出乱码',
      '请求体或响应体的 Content-Type；接口协商优先 JSON 时放 Accept 后位', 'xml 报文 saml 配置 结构化'],
    ['text/xml', 'xml', '历史写法：内嵌在文本类通道里的 XML', '文本',
      '可带，但默认口径是陷阱：text/* 不写 charset 时按 us-ascii（RFC 2046），而 XML 不写声明时默认 UTF-8（RFC 7303）',
      '优先改用 application/xml 并显式写 charset=utf-8', 'xml 文本 乱码 历史'],
    ['application/xhtml+xml', 'xhtml xht', 'XHTML（按 XML 解析的 HTML）', '文本', '可带，建议显式写 utf-8',
      '响应体；浏览器收到它就走 XML 解析器——一个标签没闭合就整页白屏并报解析错误，这是它与 text/html 最大的区别',
      'xhtml 网页 白屏 严格'],
    ['text/html', 'html htm', '网页正文', '文本', '可带，务必显式写：缺省会落到 us-ascii 口径，中文页面直接乱码',
      '响应 Content-Type；页面内 <meta charset> 只是兜底，HTTP 头优先', 'html 网页 页面 正文 乱码'],
    ['text/plain', 'txt log conf', '纯文本：日志、说明文件、导出文本', '文本',
      '可带，建议显式；不写时按 7 位 ASCII 口径（RFC 2046），HTTP 头字段本身也是 ASCII（RFC 9110）',
      '响应体；「我就想要原始文本、别被渲染」时用类型串加 ?_mode=text 这类参数（参数名是媒体类型的自由区，RFC 6838 允许）',
      '文本 纯文本 txt 日志 log 乱码'],
    ['text/css', 'css', '样式表', '文本',
      '可带；编码最终由引用文档或 HTTP 头决定，文件内的 @charset 是历史遗留，别指望它盖过 HTTP 头',
      '响应 Content-Type；字体、图片等相对路径按这个 URL 解析，跨域部署要连 CSS 一起考虑', 'css 样式 表 样式表'],
    ['text/javascript', 'js mjs', '脚本', '文本',
      '不建议带：经典脚本按页面／规范定编码，charset 在这里没用；type="module" 固定按 UTF-8 解析',
      '响应 Content-Type；服务端渲染时脚本编码要与页面一致，否则中文串变成乱码字面量。RFC 9239 把 application/javascript 列为已过时写法',
      'js javascript 脚本 module es 模块'],
    ['application/javascript', 'js', '历史脚本类型', '文本', '不建议带',
      '已过时的写法：给 <script> 用请改 text/javascript（RFC 9239）；fetch／import 时浏览器只看 URL 与资源本身',
      'js javascript 脚本 历史 过时'],
    ['text/csv', 'csv', '逗号分隔表格', '文本', '可带（RFC 4180 只允许 us-ascii 与 utf-8，其它扩展要在文档里写明）',
      '下载响应；带 UTF-8 BOM（EF BB BF）Excel 才稳定认中文，但程序侧解析要把 BOM 剥掉。分隔符是惯例不是协议——换分号就是 TSV 的近亲',
      'csv 表格 导出 excel 分隔 bom 乱码'],
    ['text/tab-separated-values', 'tsv', '制表符分隔表格', '文本', '同 csv 口径',
      '下载响应；比 CSV 抗错（数据里出现制表符的概率低于逗号）', 'tsv 表格 导出 制表符 excel'],
    ['text/markdown', 'md markdown', 'Markdown 文本', '文本', '可带，建议显式 utf-8',
      '响应体；纯文本分发口径。GitHub 扩展（表格／任务列表）没有独立媒体类型，方言差异要在文档里写', 'markdown md 文本 文档'],
    ['text/event-stream', '（无扩展名：这是响应流的类型，不是文件）', 'SSE 服务端事件流（本门户的「SSE 流式调试」就在用）', '文本',
      '不需要也不能靠 charset：流内容固定按 UTF-8 解码，多字节字符可以跨 chunk 拆分，接收端必须缓冲到完整码点',
      '响应用；必须配 Cache-Control: no-cache、禁用中间缓冲（Nginx 的 proxy_buffering off），并定期发注释行或心跳帧保活。请求方向没有这个类型',
      'sse 事件流 流式 推送 长连接 utf 跨块'],
    ['text/calendar', 'ics ifb', '日历数据（RFC 5545）', '文本', '可带；规范固定 US-ASCII 或 UTF-8',
      '下载 .ics 的响应 Content-Type；订阅接口也用它', 'ics 日历 日程 calendar'],
    ['text/vcard', 'vcf vcard', '联系人卡片（RFC 6350）', '文本', '可带，建议显式 utf-8',
      '下载 .vcf 的响应；老写法 text/x-vcard 未注册（x. 前缀）', 'vcf 联系人 名片 vcard'],
    ['text/uri-list', 'uri urls txt', '一行一个 URL 的列表（RFC 2483）', '文本', '可带；规范固定 UTF-8',
      '批量导入／导出链接清单的响应体；带 # 开头的注释行是允许的', 'uri url 列表 链接 批量'],
    ['multipart/form-data', '', '表单／文件上传：每个 part 自带类型', '二进制（按规范是分段文本／二进制混合体）',
      '不适用：必须带 boundary 参数；正文是 MIME part，UTF-8 要自己保证',
      '只用在请求体（表单带文件时必须用它）。响应侧少见——大列表分页要的是分页接口而不是 multipart 响应',
      'form 表单 上传 文件 multipart boundary 上传文件'],
    ['application/x-www-form-urlencoded', '', 'HTML 表单默认提交：键值对百分号编码', '文本（百分号编码的 ASCII）',
      '不适用；body 按 UTF-8 百分号编码，服务端要有对应的解码配置',
      '只用在请求体；值必须先编码——URL 里出现裸 & 或 = 会拆错字段，换行会被编成 %0A%0D 后污染解析（本后端的 UA 校验就吃过这条）',
      'form 表单 url 编码 提交 query 参数 键值'],
    ['multipart/mixed', '', '多段各自独立的负载：邮件多附件、块式批量请求', '二进制', '必须带 boundary',
      '邮件与批处理接口；每段有自己的 Content-Type，整包类型不表达内容', 'multipart mixed 附件 邮件 批量 boundary'],
    ['multipart/alternative', '', '同一内容的多种呈现（纯正文＋HTML）', '二进制', '必须带 boundary',
      '邮件侧规范：段落按客户端偏好从后往前挑；顺序错了客户端会挑错版本', 'multipart alternative 邮件 版本 boundary'],
    ['multipart/byteranges', '', '一次响应里返回多个字节区间（Range 请求）', '二进制', '必须带 boundary',
      '响应侧（206）：请求带多个 Range 时用它；带参数的 Content-Type 一律排在强 ETag 之前参与缓存键（RFC 9110 §8.4）',
      'range 分段 断点续传 206 字节区间 byteranges boundary'],
    ['application/octet-stream', 'bin dat', '未知二进制的兜底类型', '二进制', '不适用（无字符编码可言）',
      '滥用后果：浏览器无从判断怎么处理，一律弹「另存为」、不内联预览，下载文件名只能靠 Content-Disposition；安全侧会把它当不明可执行内容拦截或告警；调试时看不出是什么。真实类型已知就必须写准',
      'octet 二进制 兜底 下载 bin 未知 滥用'],
    ['application/pdf', 'pdf', 'PDF 文档', '二进制', '不适用',
      '响应；浏览器按类型串直接渲染。想强制下载加 Content-Disposition: attachment；内联展示时留意 PDF 里的表单和脚本',
      'pdf 文档 打印 报告 预览'],
    ['application/zip', 'zip', 'ZIP 压缩包', '二进制', '不适用',
      '响应；xlsx／docx／pptx／apk／jar 都是 zip 容器，所以魔数相同（PK\\x03\\x04），要细分得看内部目录（用「文件类型识别」交叉核对）',
      'zip 压缩包 归档 office apk jar pk'],
    ['application/vnd.rar', 'rar', 'RAR 压缩包', '二进制', '不适用',
      '响应；Windows 上常见的 application/x-rar-compressed 是未注册的历史写法（x. 前缀）', 'rar 压缩包 归档 winrar'],
    ['application/x-7z-compressed', '7z', '7-Zip 压缩包', '二进制', '不适用',
      '响应；x. 前缀＝未注册，但已是事实标准。浏览器只能触发下载，不会内联处理', '7z 压缩包 归档 压缩'],
    ['application/gzip', 'gz tgz', 'gzip 流（RFC 6713）', '二进制', '不适用',
      '响应；Content-Encoding: gzip 是传输层压缩，Content-Type 仍要写原始内容的类型串——两者不是同一个头，混用会让下游解错',
      'gzip gz 压缩 内容编码 content-encoding'],
    ['application/x-tar', 'tar', 'tar 归档（无压缩）', '二进制', '不适用',
      '响应与容器镜像层；x. 前缀未注册。镜像层常用组合见 application/vnd.oci.image.layer.v1.tar+gzip', 'tar 归档 镜像层 容器'],
    ['application/vnd.oci.image.layer.v1.tar+gzip', 'tar.gz', 'OCI 容器镜像层（gzip 压缩的 tar）', '二进制',
      '不适用；+gzip 是结构化后缀（RFC 6839）',
      '镜像仓库内部分发用；业务接口不用它。这里作为「+gzip 后缀」的示例：类型串能同时表达结构与编码',
      'oci docker 镜像 容器 层 gzip 后缀'],
    ['application/java-archive', 'jar', 'Java 归档（本质是 ZIP）', '二进制', '不适用',
      '响应；扩展名与类型串都不是浏览器可内联处理的东西，只会触发下载', 'jar java 归档 压缩包'],
    ['application/x-sh', 'sh bash', 'Shell 脚本', '文本', '可带；x. 前缀未注册',
      '下载脚本时用它或干脆 text/plain；重点不是类型串而是权限与来源提示', 'shell sh 脚本 运维'],
    ['application/toml', 'toml', 'TOML 配置文件', '文本', '实践固定 UTF-8；注册情况本表不下判断，需要权威口径请查 iana.org',
      '配置文件与接口载荷；本门户有「TOML JSON 互转」可现场转换，别把类型串当成格式判断依据', 'toml 配置 格式'],
    ['application/yaml', 'yaml yml', 'YAML（RFC 9512）', '文本', '可带；不写时按 UTF-8',
      '配置与接口文档（OpenAPI 常用它）。历史混用的 text/yaml、application/x-yaml 都不是这个口径，换系统时易被当成纯文本',
      'yaml yml 配置 openapi 结构化'],
    ['application/sql', 'sql', 'SQL 脚本', '文本', '可带，建议显式 utf-8',
      '导出建表／迁移脚本的响应；服务端解析脚本的编码要与文件一致，迁移里出现中文注释时特别容易踩', 'sql 脚本 数据库 导出'],
    ['application/jwt', 'jwt', 'JSON Web Token（RFC 7519 §9.1）', '文本（Base64URL 三段）', '不适用；三段自身是 ASCII',
      '放 Authorization: Bearer 头是主流做法；作为请求体提交时才用这个类型串。JWT 内容是可解码的，别在载荷里放私密数据',
      'jwt token 认证 授权 bearer'],
    ['application/pkcs12', 'p12 pfx', 'PKCS#12：私钥＋证书链的加密包', '二进制', '不适用',
      '下载证书包；口令在文件之外另行传递，别写进 URL。未加密的 PEM 常按 text/plain 直接传输，风险更高', 'p12 pfx 证书 私钥 pkcs12'],
    ['application/pgp-encrypted', '', 'PGP 加密负载（RFC 3156）', '二进制', '不适用',
      '响应；签名另有 application/pgp-signature。这类数据一旦当文本走就可能被换行归一化破坏，务必按二进制传输', 'pgp 加密 签名 密钥'],
    ['image/png', 'png', '无损位图，支持透明与 Alpha 通道', '二进制', '不适用',
      '响应；浏览器内联渲染。APNG（动画）的类型串仍是 image/png，靠块区分', 'png 图片 位图 透明 无损 alpha'],
    ['image/jpeg', 'jpg jpeg', '有损位图，照片主力', '二进制', '不适用',
      '响应；EXIF 方向与 GPS 就藏在这里，上传前建议用「EXIF 查看」检查是否要清理', 'jpeg jpg 图片 照片 有损 exif'],
    ['image/gif', 'gif', '8 位调色板位图＋动画', '二进制', '不适用',
      '响应；透明只有 1 位（硬边缘），需要平滑半透明用 PNG 或 WebP', 'gif 图片 动图 动画 调色板'],
    ['image/webp', 'webp', '现代位图：有损／无损／透明／动图', '二进制', '不适用',
      '响应；用 Accept 协商（浏览器带 image/webp 才发），老客户端回退 JPEG／PNG', 'webp 图片 现代 协商 无损'],
    ['image/avif', 'avif', 'AV1 静帧图像：同画质体积更小，支持 HDR', '二进制', '不适用',
      '响应；兼容矩阵比 WebP 窄，仍要 Accept 协商与回退链。编码耗时高，适合离线生成', 'avif 图片 现代 hdr 体积'],
    ['image/heif', 'heif heic', 'HEIF／HEVC 静帧（iPhone 默认照片格式）', '二进制', '不适用；可选参数按 RFC 8918',
      '响应；上传链路要显式放行，否则常被「不是图片」拦下（本门户的文件上传类工具就是按扩展名＋MIME 双判）', 'heic heif 图片 iphone 苹果'],
    ['image/svg+xml', 'svg', 'SVG 矢量图（内容是 XML）', '文本（XML）', '可带（+xml 后缀）',
      '响应；⚠ SVG 能嵌脚本：用户上传的 SVG 直接内联展示等于放 XSS，要沙箱 iframe、清洗或按不可信内容处理',
      'svg 矢量 图标 图片 xml 脚本 xss'],
    ['image/tiff', 'tif tiff', '扫描与出版用位图，可多页', '二进制', '不适用',
      '响应；浏览器基本不内联渲染，走下载或后端转码', 'tiff tif 扫描 印刷 多页 图片'],
    ['image/bmp', 'bmp dib', 'Windows 位图（几乎不压缩）', '二进制', '不适用',
      '响应；体积大，线上换 WebP／AVIF。历史类型串 image/x-ms-bmp 属未注册写法', 'bmp dib 位图 图片 windows'],
    ['image/vnd.microsoft.icon', 'ico', 'Windows 图标（容器，可多尺寸）', '二进制', '不适用',
      'favicon 响应；常见却未注册的 image/x-icon 到处都在发，浏览器容忍，但严格部署按登记名写', 'ico favicon 图标 图片'],
    ['image/apng', 'apng', '动画 PNG（无损动画，保留 Alpha）', '二进制', '不适用',
      '响应；兼容面窄，动图优先 WebP／AVIF', 'apng 动图 png 无损 动画'],
    ['audio/mpeg', 'mp3 m2a', 'MP3 音频', '二进制', '不适用',
      '响应；<audio> 与 Range 播放依赖正确的类型串与 206 支持（见「音频波形」一族工具）', 'mp3 音频 声音'],
    ['audio/aac', 'aac', 'AAC 裸音频', '二进制', '不适用',
      '响应；与视频混流通常进 MP4／ADTS，裸 AAC 浏览器支持有限', 'aac 音频 声音'],
    ['audio/wav', 'wav', 'WAV 未压缩音频', '二进制', '不适用',
      '响应；登记口径里还有 audio/wave 与 audio/vnd.wave，浏览器侧实践是 audio/wav，跨端要实测', 'wav pcm 音频 无损 声音'],
    ['audio/flac', 'flac', 'FLAC 无损压缩音频', '二进制', '不适用',
      '响应；Safari 与部分内核支持不完整，网页播放优先 AAC／Opus', 'flac 音频 无损'],
    ['audio/ogg', 'ogg oga opus spx', 'Ogg 容器内音频（RFC 5334）', '二进制', '不适用',
      '响应；用 codecs 参数声明内部编码（codecs=opus／vorbis），同一容器多种编码时这个参数才让类型串有意义',
      'ogg opus vorbis 音频 容器 codecs'],
    ['audio/mp4', 'm4a', 'MP4 容器内音频（AAC／ALAC）', '二进制', '不适用',
      '响应；别与 application/mp4 混：容器相同、轨道类型不同', 'm4a aac 音频 mp4'],
    ['audio/x-aiff', 'aiff aif', 'AIFF 未压缩音频', '二进制', '不适用；x. 前缀未注册',
      '响应；浏览器基本不内联播放，走下载', 'aiff 音频 无损 apple'],
    ['video/mp4', 'mp4 m4v', 'MP4 视频容器（RFC 4337）', '二进制', '不适用',
      '响应；网页内联播放要看 moov 位置——把 moov 放前面（faststart）才能边下边播', 'mp4 视频 h264 faststart'],
    ['video/webm', 'webm mkv', 'WebM／Matroska 视频（VP8／VP9／AV1）', '二进制', '不适用',
      '响应；本门户「音频转 WebM/Opus」产出的就是它。Safari 对新编解码支持滞后，跨浏览器要实测', 'webm vp9 av1 视频'],
    ['video/quicktime', 'mov', 'QuickTime／MPEG ODE 容器（RFC 4337）', '二进制', '不适用',
      '响应；上传链路常不在默认白名单里，接口要显式放行（本门户的「媒体信息读取」能读它的原子头）', 'mov quicktime 视频 苹果'],
    ['video/x-msvideo', 'avi', 'AVI 容器', '二进制', '不适用；x. 前缀未注册',
      '响应；只能下载，浏览器不内联播放；老监控与剪辑中间格式常见', 'avi 视频 容器'],
    ['font/woff2', 'woff2', 'Web 字体（Broli 预处理器表压缩）', '二进制', '不适用；固定 UTF-8 无关（是二进制格式）',
      '响应；建议长缓存＋immutable（字体文件带版本时），并按 unicode-range 分片。RFC 8081 建立了 font. 顶层类型并登记它',
      'woff2 字体 网页字体 缓存 font'],
    ['font/woff', 'woff', 'Web 字体（上一代）', '二进制', '不适用',
      '响应；旧写法 application/font-woff 已过时（x.／application 混用）', 'woff 字体 font'],
    ['font/ttf', 'ttf', 'TrueType 字体', '二进制', '不适用',
      '响应；直接分发原始字体等于分发可编辑资产，用 woff2 并确认授权', 'ttf 字体 truetype'],
    ['font/otf', 'otf', 'OpenType 字体', '二进制', '不适用', '响应；与 ttf 同族，浏览器支持面略有差异', 'otf 字体 opentype'],
    ['font/collection', 'ttc', '字体集合（多字面打包）', '二进制', '不适用',
      '响应；中日韩常见，体积大，按 unicode-range 拆分更划算', 'ttc 字体 集合 中日韩'],
    ['model/gltf-binary', 'glb', 'glTF 二进制 3D 模型', '二进制', '不适用',
      '响应；本门户「3D 模型查看」按此类型取文件，类型串错了加载器会拒收', 'glb 3d 模型 gltf'],
    ['model/gltf+json', 'gltf', 'glTF 文本描述（外链 bin／贴图）', '文本（JSON）', '+json 后缀，不带参数',
      '响应；+json 后缀（RFC 6839）让解析器直接按 JSON 起手', 'gltf 3d 模型 json 后缀'],
    ['application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'docx', 'Word 文档（OOXML）', '二进制（本质是 ZIP 容器）',
      '不适用；+zip 后缀（RFC 6839）说明它是 zip', '响应与上传请求体；服务端按扩展名放行时记得同时看魔数（与 zip 同头）',
      'docx word 文档 office 压缩包 后缀'],
    ['application/vnd.openxmlformats-officedocument.wordprocessingml.template', 'dotx', 'Word 模板', '二进制（ZIP 容器）', '同上',
      '同上；模板与文档类型串不同，混用会让办公软件按错误模式打开', 'dotx word 模板 office 后缀'],
    ['application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'xlsx', 'Excel 工作簿（OOXML）', '二进制（ZIP 容器）', '同上',
      '响应与上传请求体；导入接口常按类型串判格式，写成 application/zip 会被判「未知」', 'xlsx excel 表格 office 后缀'],
    ['application/vnd.openxmlformats-officedocument.spreadsheetml.template', 'xltx', 'Excel 模板', '二进制（ZIP 容器）', '同上',
      '同上', 'xltx excel 模板 office 后缀'],
    ['application/vnd.openxmlformats-officedocument.presentationml.presentation', 'pptx', 'PowerPoint 演示文稿（OOXML）', '二进制（ZIP 容器）', '同上',
      '响应与上传请求体；本门户「PPT」一族工具产出即它', 'pptx ppt 演示 office 后缀'],
    ['application/vnd.openxmlformats-officedocument.presentationml.template', 'potx', 'PowerPoint 模板', '二进制（ZIP 容器）', '同上',
      '同上', 'potx ppt 模板 office 后缀'],
    ['application/msword', 'doc', 'Word 97–2003 二进制文档', '二进制（OLE 复合文档）', '不适用',
      '老格式分发；上传白名单只写 docx 时，用户手里的 .doc 必须先在办公软件里导出', 'doc word 老格式 office'],
    ['application/vnd.ms-excel', 'xls', 'Excel 97–2003 二进制工作簿', '二进制（OLE 复合文档）', '不适用',
      '同上；魔数与 doc 同为 D0 CF 11 E0，只看文件头分不开', 'xls excel 老格式 office'],
    ['application/vnd.ms-powerpoint', 'ppt', 'PowerPoint 97–2003', '二进制（OLE 复合文档）', '不适用', '同上', 'ppt 演示 老格式 office'],
    ['application/vnd.oasis.opendocument.text', 'odt', 'OpenDocument 文字（ODF，ZIP 容器）', '二进制（ZIP 容器）', '+zip 后缀，不带 charset',
      '响应；LibreOffice 生态主力，办公套件转换链路上别丢类型串', 'odt odf 文档 libreoffice'],
    ['application/vnd.oasis.opendocument.spreadsheet', 'ods', 'OpenDocument 电子表格', '二进制（ZIP 容器）', '同上',
      '响应；与 xlsx 互转时公式与格式会有损', 'ods odf 表格 libreoffice'],
    ['application/vnd.oasis.opendocument.presentation', 'odp', 'OpenDocument 演示', '二进制（ZIP 容器）', '同上', '响应', 'odp odf 演示 libreoffice'],
    ['application/epub+zip', 'epub', 'EPUB 电子书（ZIP 容器）', '二进制', '+zip 后缀（RFC 6839）',
      '响应；阅读器按类型串＋容器判断，写成 application/zip 会被当普通压缩包', 'epub 电子书 书籍 zip 后缀'],
    ['application/vnd.amazon.ebook', 'azw azw3', 'Kindle 电子书', '二进制', '不适用',
      '响应；厂商 vnd. 私有分支，本表只列常见一项', 'azw mobi kindle 电子书'],
    ['application/x-web-app-manifest+json', 'webapp', '已废弃的清单写法', '文本', '别再用（x. 前缀＋历史）',
      '改用 application/manifest+json（PWA 清单，本门户带 manifest.webmanifest）', 'manifest pwa 清单 废弃'],
    ['application/manifest+json', 'webmanifest', 'PWA 应用清单', '文本（JSON）', '不带参数（+json 后缀）',
      '响应；<link rel="manifest"> 取它。清单里的图标路径、display 字段按它解析', 'manifest pwa 清单 webmanifest json 后缀'],
    ['application/grpc', '', 'gRPC-over-HTTP 请求体（可带 +proto／+json 后缀）', '二进制', '不适用',
      '请求与响应都用它；后缀表达载荷编码（application/grpc+json）。它靠 HTTP/2，普通 HTTP/1.1 反向代理不支持——排查 502 时先确认代理层是否走 h2',
      'grpc protobuf http2 rpc 微服务 后缀'],
    ['application/graphql', '', 'GraphQL 查询字符串（另一种风格）', '文本', '可带；不是注册口径，实践按 UTF-8',
      '请求体；现在更主流的做法是 application/json 包裹 {query, variables}——两种风格各服务实现只支持一种，接入前先确认',
      'graphql query 接口 图查询'],
    ['application/soap+xml', 'xml', 'SOAP 1.2（RFC 4822）', '文本（XML）', '可带；规范还定义了 action 参数',
      '请求体；SOAPAction 与 action 参数的关系按 1.2 口径，与 1.1 不通用（1.1 用 text/xml ＋ SOAPAction 头）', 'soap xml webservice action 报文'],
    ['application/rss+xml', 'rss xml', 'RSS 订阅源', '文本（XML）', '+xml 后缀（RFC 6839）',
      '响应；阅读器按类型串发现订阅，页面里用 <link rel="alternate"> 指向它', 'rss 订阅 feed 源 后缀'],
    ['application/atom+xml', 'atom xml', 'Atom 订阅源', '文本（XML）', '+xml 后缀', '响应；与 RSS 的区别在条目字段与更新语义', 'atom 订阅 feed 源 后缀'],
    ['application/atomsvc+xml', 'atomsvc xml', 'Atom 服务端清单（RFC 5023）', '文本（XML）', '+xml 后缀',
      '发布端点描述；发布类客户端才用，普通阅读接口不涉及', 'atom 发布 svc 源 后缀'],
    ['application/mac-binhex40', '', '旧 Mac 二进制编码（RFC 2054）', '二进制（文本外壳）', '不适用',
      '历史归档；现代链路基本遇不到，列出来只为说明「文本外壳装二进制」也算一种历史包袱', 'binhex mac 历史 归档'],
    ['message/rfc822', 'eml msg', '整封邮件（RFC 3801）', '二进制（含头部文本）', '不适用；邮件段内各自声明 charset',
      '响应；转发邮件、.eml 导出与邮件解析接口用它。与 multipart/alternative 的区别是「整条消息」而不是「一段负载」',
      'eml 邮件 message rfc822 转发'],
    ['application/vnd.wap.wbxml', '', '无线二进制 XML（WBXML，历史）', '二进制', '不适用',
      '历史协议栈；列出来是为识别老报文——遇到时别按 UTF-8 XML 解', 'wbxml wap 历史 二进制 xml']
  ];

  // ── MIME 检索：四种查法共用一次遍历，命中判定按查询形态分档 ──────────────
  function escRe(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }

  function mimeMode(globs, subs, exts, words, cjk) {
    var parts = [];
    if (globs.length) parts.push('通配／类型串');
    if (subs.length) parts.push('结构化后缀');
    if (exts.length) parts.push('扩展名');
    if (words.length) parts.push(cjk ? '中文关键词' : '关键词');
    return parts.length ? parts.join(' ＋ ') : '整表';
  }

  function mimeRow(r) {
    var a = ['【' + r[0] + '】'];
    for (var i = 0; i < MCOLS.length; i++) a.push('  ' + MCOLS[i] + '：' + r[i + 1]);
    return a.join('\n');
  }

  function mimeSearch(raw, kind) {
    var q = String(raw == null ? '' : raw).trim().toLowerCase();
    var isAll = !q || q === '*';
    var cjk = /[^\x00-\x7F]/.test(q);
    var globs = [], subs = [], exts = [], words = [];
    if (!isAll && !cjk) {
      var toks = q.split(/[\s,;、]+/).filter(function (x) { return x.length });
      for (var i = 0; i < toks.length; i++) {
        var t = toks[i];
        if (t.indexOf('/') >= 0 || t.indexOf('*') >= 0) {
          globs.push('^' + t.split('*').map(escRe).join('[\\s\\S]*') + '$');
        } else if (t.charAt(0) === '+') {
          subs.push(t);
        } else if (t.charAt(0) === '.') {
          if (t.length > 1) exts.push(t.slice(1));
        } else if (t.indexOf('.') > 0 && /^[a-z0-9.]+$/.test(t)) {
          var ps = t.split('.');
          for (var k = 0; k < ps.length; k++) if (/^[a-z0-9]$/.test(ps[k])) exts.push(ps[k]);
        } else {
          words.push(t);
        }
      }
    } else if (!isAll) {
      words = q.split(/[\s,;、]+/).filter(function (x) { return x.length });
    }
    var hits = [];
    for (var j = 0; j < MIME.length; j++) {
      var r = MIME[j];
      if (kind !== 'all' && kind !== (r[3].indexOf('文本') === 0 ? 'text' : 'bin')) continue;
      if (isAll) { hits.push(r); continue; }
      var ok = false, n = 0;
      for (n = 0; n < globs.length && !ok; n++) if (RegExp(globs[n]).test(r[0])) ok = true;
      for (n = 0; n < subs.length && !ok; n++) if (r[0].indexOf(subs[n]) > 0) ok = true;
      for (n = 0; n < exts.length && !ok; n++) if ((' ' + r[1] + ' ').indexOf(' ' + exts[n] + ' ') >= 0) ok = true;
      if (!ok) {
        var hay = r[0] + ' ' + r[1] + ' ' + r[2] + ' ' + r[4] + ' ' + r[5] + ' ' + r[6];
        for (n = 0; n < words.length; n++) if (words[n] && hay.indexOf(words[n]) >= 0) { ok = true; break; }
      }
      if (ok) hits.push(r);
    }
    return { hits: hits, mode: mimeMode(globs, subs, exts, words, cjk), total: MIME.length };
  }

  var MIME_MISUSE = [
    '· 用 text/plain 发 JSON：字符串本身能读，但客户端按什么解析全靠猜——按 text/plain 的分支处理就丢掉结构，按 JSON 处理又依赖类型串没写对。规范口径是 JSON 就用 application/json（跨系统交换还必须 UTF-8，RFC 8259）；只有「刻意不透明、只给人看」的才用 text/plain。',
    '· application/json 不写 charset ≠ 编码没定：这个媒体类型不定义 charset 参数，跨系统交换固定用 UTF-8。看到「; charset=utf-8」多半是框架习惯，通常被容忍；但少数严格客户端会因为未知参数直接判 Content-Type 不匹配回 415，这时问题就出在多了这一段。',
    '· text/* 不写 charset 才是真雷：RFC 2046 给 text 类型定的默认是 us-ascii，HTTP 头字段本身也是 ASCII（RFC 9110）。中文页面／CSV／SQL 缺这一段就成乱码——要显式 utf-8，CSV 另加 BOM（RFC 7111 只允许 us-ascii 与 utf-8）。',
    '· multipart/form-data 与 application/x-www-form-urlencoded 的边界：表单里出现文件、或值需要保持原字节，用 multipart（每个 part 自带类型，必须带 boundary 参数）；纯短键值对且能百分号编码，用 urlencoded。反过来说：urlencoded 传文件字节要靠编码、体积膨胀，且遇到二进制值与不可见字符（NUL、CR/LF）会被拒或截错——本后端拒绝含控制字符的 UA 就是同一类问题。',
    '· 把 multipart 当响应类型：少见。响应侧要分段时用 multipart/byteranges（Range 多段），别自己拼分隔符。',
    '· application/octet-stream 滥用：真实类型已知还写它，浏览器一律弹「另存为」、不做内联预览，文件名只能靠 Content-Disposition；安全扫描器会把它当不明内容拦；排查时看不出是什么。它属于「确实不知道是什么」的兜底。',
    '· 类型串只决定「怎么解」，不决定「可不可信」：image/svg+xml 能嵌脚本、application/pdf 能含表单与动作、text/html 直接执行——用户上传的内容若按这些类型内联展示，等于把执行环境交给上传者，要清洗或走不可信内容通道。',
    '· 带参数的 Content-Type 必须进缓存键：RFC 9110 §8.4 规定带参数的 Content-Type 一律算变体，哪怕已有强 ETag。给同一 URL 发 application/json 与 application/json; charset=utf-8 两种写法，CDN 可能存成两份、也可能挑错一份。'
  ];

  var MIME_BOUNDS = [
    '· 这是常用节选（当前 ' + MIME.length + ' 条），不是 IANA 完整登记（MIME 媒体类型）；条目口径截至 2026-10，需要权威全量请查 iana.org。',
    '· 查不到时的三条路：① IANA 媒体类型登记 https://www.iana.org/assignments/media-types/media-types.xhtml （按顶层类型分册，页内有纯文本／CSV 下载）；② 服务器实际发出的头最快——`curl -sI https://你的地址/某文件` 看 Content-Type，本站可用「HTTP 响应检查」「网页源码取回（指定 UA）」；③ Web 服务器映射表：nginx 发行自带 mime.types（安装后常见 /etc/nginx/mime.types，配 `types { ... }` 与 `default_type`），Apache 的 mime.types 同理——本工具不替你读它，只给查法。',
    '· 表中口径的来源分三类，混在一张表里读要注意：① 协议／规范（带 RFC 编号的那几条）；② 浏览器与服务器实现事实（如 audio/wav 这类实践写法）；③ 未注册但事实标准（凡是带 x. 前缀的一律标注——依据是 RFC 6838 的树划分规则）。第 ③ 类不等于「不能用」，也不等于「IANA 里有」，别把它当注册口径。',
    '· 结构化后缀（+json／+xml／+zip／+gzip）由 RFC 6839 定义：它让解析器直接起手，所以 vnd.openxmlformats 三件套、epub+zip、geo+json 都靠它表达「本质是那个结构」。vnd. 树是厂商／组织私有分支，同一类东西可以有多个并存口径（RAR 就是 vnd.rar 与 x-rar-compressed 两种）。',
    '· 不写 charset 的默认口径要分两层看：MIME 的 text 类型默认 us-ascii（RFC 2046），HTML 页面则由文档自己声明——这是同一段内容两种编码结论的常见来源，冲突时以 HTTP 头为准。',
    '· 本表不做的事：不校验你贴进来的类型串是否合法（用「Data URL 转文件」那条路径会校验）；不判断某客户端实际支持哪些类型（尤其 image/heic、video/webm 这类兼容矩阵）；不替你决定上传白名单策略——扩展名＋魔数＋类型串三者一起看才可靠，见同分类的「文件类型识别」。'
  ];

  function mimeText(q, kind) {
    var s = mimeSearch(q, kind), L = [];
    if (!s.hits.length) {
      return {
        err: 1,
        text: '内置表（' + s.total + ' 条节选）里没有匹配「' + String(q).slice(0, 60) + '」的条目。下一步：换查法试一次——类型串片段（如 `+json`、`event-stream`）、扩展名（`png`、`.png`）、通配（`image/*`）、中文关键词（图片／字体／表单／事件流／压缩包）；再查不到就按下面「查不到时」的三条路核对 IANA 全量登记，本表不猜。'
      };
    }
    L.push('命中 ' + s.hits.length + ' 条（查法：' + s.mode + (kind === 'all' ? '' : ' ＋ 类别过滤') + '）；本表共 ' + s.total + ' 条。');
    if (s.mode === '整表') L.push('（空输入或 * ＝吐整张表；按具体类型串、扩展名或中文关键词查可缩短结果）');
    L.push('');
    for (var i = 0; i < s.hits.length; i++) { L.push(mimeRow(s.hits[i])); L.push(''); }
    L.push('── 常见误用（改之前先对一遍）────────────────────────');
    for (i = 0; i < MIME_MISUSE.length; i++) L.push(MIME_MISUSE[i]);
    L.push('');
    L.push('── 边界：这张表说明什么、不说明什么 ──────────────────');
    for (i = 0; i < MIME_BOUNDS.length; i++) L.push(MIME_BOUNDS[i]);
    L.push('');
    L.push('· 相关工具：状态码看「HTTP 状态码速查」，真实文件头看「文件类型识别」，事件流看「SSE 流式调试」，响应头模板看「HTTP 响应头模板」。');
    return { text: L.join('\n').replace(/\n{3,}/g, '\n\n') };
  }

  /* ---------- 1. MIME 类型速查 ---------- */
  H.def('MIME 类型速查', '开发工具', '按类型串、扩展名、通配或中文关键词查内置节选表，含 charset 与用法口径', '◈', {
    title: 'MIME 类型速查（内置节选表 · 本地）',
    samples: ['png'],
    sampleSel: ['all'],
    mount: function (el) {
      el.innerHTML = '<input class="tool-in" placeholder="四种查法都行：类型串（application/json、+json）／扩展名（png、.png、tar.gz）／通配（image/*、*/*）／中文关键词（图片、字体、表单、事件流、压缩包）；留空看全表" aria-label="MIME 查询">'
        + '<div class="tool-bar">'
        + '<label class="tool-lbl">类别 <select class="tool-sel"><option value="all">全部</option><option value="text">只看文本类</option><option value="bin">只看二进制类</option></select></label>'
        + '<label class="tool-lbl">常用示例 <select class="tool-sel tool-quick"><option value="">选择填入…</option><option value="application/json">application/json</option><option value="+json">+json（结构化后缀）</option><option value="font/*">font/*（通配）</option><option value="event-stream">事件流</option><option value="表单">表单</option><option value="图片">图片</option><option value="压缩包">压缩包</option></select></label>'
        + '<button class="primary tool-run">查询</button><button class="tool-copy">复制结果</button><button class="tool-dl">下载 txt</button>'
        + '</div><pre class="tool-out"></pre>';
      var lastText = '';
      var quick = el.querySelector('.tool-quick');
      if (quick) {
        quick.onchange = function () {
          var v = quick.value;
          if (!v) return;
          el.querySelector('.tool-in').value = v;
          quick.value = '';
          try { run(v, el.querySelector('.tool-sel').value); } catch (e) { H.set(el, '✗ ' + H.errText(e)); }
        };
      }
      function run(q, kind) {
        var r = mimeText(q, kind);
        lastText = r.text;
        if (r.err) throw new Error(r.text);
        H.set(el, r.text);
      }
      H.bind(el, function () { run(el.querySelector('.tool-in').value, el.querySelector('.tool-sel').value); });
      H.bindCopy(el, function () { if (!lastText) throw new Error('还没有结果：先点「查询」'); return lastText; });
      H.download(el, 'mime-lookup.txt', function () {
        if (!lastText) throw new Error('还没有结果：先点「查询」');
        return 'MIME 类型速查 · 内置节选表（' + MIME.length + ' 条）· 口径截至 2026-10\n'
          + '这不是 IANA 完整登记，权威全量查 iana.org\n\n' + lastText + '\n';
      });
    }
  });

  // ── 表 2：端口号（IANA 登记 ＋ 常见实践，节选）────────────────────────────
  // [0] 端口  [1] 传输（按协议实际怎么跑写）  [2] 服务名（登记名或事实标准名）
  // [3] 用途  [4] 云上／防火墙默认会不会通  [5] 常见坑
  // 本项目自己的端口（后端、前端 dev、Redis 之类跑在本机的那些号）一律不写进这张表：
  // 那是本机现场，不是公开口径；表里只收 IANA 登记与跨项目通用的实践端口。
  var PORTS = [
    [20, 'TCP', 'ftp-data', 'FTP 主动模式的数据通道（控制连接在 21）', '默认不放通，也不需要放',
      '主动模式要求服务器从 20 反向连客户端的临时端口，客户端在 NAT／家用路由后面时必然失败——这是 NAT -era 的经典故障；改用被动模式，并见 5500 那一条'],
    [21, 'TCP', 'ftp', 'FTP 控制连接', '云安全组默认不开；老服务器手工开过',
      '账号口令走明文（含 21 上的握手）；对外请用 SFTP（22）或 FTPS（990）。网页上传别走 FTP'],
    [22, 'TCP', 'ssh', '远程登录、SCP／SFTP、端口转发', '云厂商的镜像与向导常默认放通 22；安全组本身默认全拒',
      '公钥登录、禁密码、Fail2ban／限速都要有；密钥丢失＝入口丢失。22 上的隧道会把内网服务暴露出去（同 1521 的 ssh -L 例子），用 GatewayPorts／PermitOpen 收窄'],
    [23, 'TCP', 'telnet', '明文远程终端', '现代部署一律不开',
      '无加密、无完整性：口令与所有内容都在链路上裸奔；仅在内网隔离设备的历史配置口遇到，用完换 SSH'],
    [25, 'TCP', 'smtp', '邮件服务器之间的投递（MX 目标端口）', '住宅带宽与云主机常默认封出站 25（AWS 要单独申请配额）',
      '这是反垃圾的常规拦截，不是你的服务坏了：出站投递改走 587 提交到服务商，只有做 MX 入站时才需要放 25'],
    [53, 'TCP＋UDP', 'domain', 'DNS 查询走 UDP，大应答与区域传输走 TCP', '公网递归解析器常被运营商劫持改道 53',
      '明文可被观察／劫持；UDP 53 也常被用作反射放大器。要加密走 853（DoT）或 443（DoH）'],
    [67, 'UDP', 'dhcp', 'DHCP 服务端（BOOTP）', '只在链路内广播，路由不转发',
      '跨网段靠中继；同一网段出现两台服务机会发冲突地址'],
    [68, 'UDP', 'dhcp', 'DHCP 客户端', '同上', '客户端收包用广播，抓包时按 UDP 68 过滤'],
    [69, 'UDP', 'tftp', 'TFTP 简单文件传输（RFC 1350）', '只在引导链路里出现',
      '无认证、目录可读：局域网里常沦为配置泄露点；TFTP 自己不分端口，数据段由服务器选临时端口，防火墙要放开一片'],
    [80, 'TCP', 'http', '明文 Web', '几乎总是默认放通',
      '明文＝内容与会话可被中间观察；现代部署用 80 只做跳转到 443，注意跳转环与 ACME 校验必须在 80 可达'],
    [88, 'TCP＋UDP', 'kerberos', 'Kerberos 认证（Active Directory 域环境）', '域内放通，不对公网开放',
      'Windows AD 认证链路依赖它；对外暴露 88／389 就是给 Kerberoasting、AS-REP 抓取送素材'],
    [110, 'TCP', 'pop3', 'POP3 收信', '不默认开', '明文口令；优先 995，且要 IMAP 语义（服务端保留状态）就别用 POP'],
    [123, 'UDP', 'ntp', '时间同步', '出站常通，入站默认不放',
      '时钟漂了先看 NTP；旧实现的 Mode 7 monlist 让 UDP 123 成为放大器，服务端要么关闭老模式要么按来源限。容器与云主机别自建面向公网的 NTP'],
    [135, 'TCP', 'msrpc', 'Windows RPC 端点映射（Endpoint Mapper）', '多数 Windows 防火墙默认拦公网',
      '对外暴露是扫描首选目标之一（与 445 同族攻击面）；只在域内按需放行'],
    [137, 'UDP', 'netbios-ns', 'NetBIOS 名称服务', '边界设备与运营商普遍拦', '名称查询与拓扑信息泄露；现代环境应已由 DNS ＋ SMB 直接端口（445）替代'],
    [138, 'UDP', 'netbios-dgm', 'NetBIOS 数据报服务（浏览／组播报）', '同上，普遍拦', '局域网广播噪声源；不要跨站点转发'],
    [139, 'TCP', 'netbios-ssn', 'NetBIOS 会话服务（老式 SMB 文件共享）', '普遍拦', '与 445 成对出现；只在内网共享域内需要'],
    [143, 'TCP', 'imap', 'IMAP 收信（服务端邮箱状态）', '不默认开', '明文风险同 110；STARTTLS 与证书校验要显式，优先 993'],
    [161, 'UDP', 'snmp', 'SNMP 查询（网管轮询）', '不默认开', 'community（团体名）＝明文口令；public 等于把设备信息与拓扑送出去。另外 UDP 161 也常出现在反射类 DDoS 里'],
    [389, 'TCP＋UDP', 'ldap', 'LDAP 目录查询', '域内开，绝不公网暴露', '明文的简单绑定把口令写在链路里；对外用 LDAPS 636 并启用签名与通道绑定'],
    [443, 'TCP＋UDP', 'https', 'TLS 上的 Web；UDP 443 是 QUIC／HTTP/3', '默认放通（TCP 443）',
      '只放 TCP 443 时 HTTP/3 用不起来（QUIC 走 UDP 443）；部分网络设备会静默丢弃 UDP 443，客户端会退回 H2 而看不出原因——别只盯一个端口判断「网络通」'],
    [445, 'TCP', 'microsoft-ds', 'SMB over TCP：文件与打印共享', '运营商与云默认拦，边界必须拦',
      '历史高危漏洞集中在这（含可远程执行的系列），勒索样本首选；对外暴露＝事故预备。内网分段也要限制'],
    [465, 'TCP', 'smtps（隐式 TLS 提交）', '客户端一连上就握手 TLS 的邮件提交端口', '不默认开',
      '与 587 的分工是历史遗留：465 早年被弃用后又恢复，现实里主流服务商两种都给（含 2465 备用）；配置文档里写清是「隐式 TLS」还是「STARTTLS 升级」，混用会出现握手成功的明文'],
    [515, 'TCP', 'printer（LPR／LPD 行式打印）', '老式打印队列', '不默认开', '无认证、无加密，队列内容可读；现代走 631 IPP'],
    [587, 'TCP', 'submission', '邮件提交（客户端 → 服务商机，要求认证与 STARTTLS）', '云与服务商常封 25、放行 587',
      '出站投递优先它；把 submission 当开放中继转发邮件就是被列黑名单的经典路径'],
    [631, 'TCP＋UDP', 'ipp', '互联网打印协议（CUPS）', '局域网内开，公网不放',
      '历史上把 631 暴露到公网的配置能把打印任务变成信息收集口；共享打印机时先确认监听范围'],
    [636, 'TCP', 'ldaps', 'LDAPS：TLS 上的 LDAP', '域内按需', '与 389 不是自动升级关系，证书与主机名校验要一致；只对一个端口放行不等于流量已加密'],
    [853, 'TCP', 'domain-over-tls（DoT）', 'DNS over TLS（RFC 7858）', '递归出口需专门放行',
      '运营商 DNS 劫持的常见对策之一；排查时记得 DoT 是 TCP，与 UDP 53 的丢包特征完全不同'],
    [990, 'TCP', 'ftps（隐式 TLS 的 FTP 控制）', 'FTPS 控制连接', '不默认开', '被动模式还要另外一片数据端口区间——只放 990 会「登录成功、列目录超时」'],
    [993, 'TCP', 'imaps', 'IMAP over TLS', '不默认开', '证书链不完整时部分客户端静默失败；与 143 的 STARTTLS 行为不同，别混配'],
    [995, 'TCP', 'pop3s', 'POP3 over TLS', '不默认开', '同上；能用 IMAP／JMAP 就别留 POP'],
    [1080, 'TCP', 'socks', 'SOCKS 代理', '不放', '常被用作内网横向出口的隐蔽通道：SOCKS 不区分认证与匿名，匿名开放＝任何能连上的人借你的链路出网'],
    [1194, 'TCP／UDP', 'openvpn', 'OpenVPN 默认端口（实践口径，不是 IANA 知名登记）', '做 VPN 入口时手工放通',
      '两种传输都要在安全组里按需开（协议类型选错会「服务端在跑、客户端连不上」）；UDP 1194 不通时先测 TCP'],
    [1433, 'TCP', 'sqlserver（ms-sql-s）', 'SQL Server 实例', '绝不对公网开',
      '扫描名单常驻端口；实例名浏览另有 UDP 1434。公网暴露数据库端口在云上多半触发合规告警'],
    [1434, 'UDP', 'ms-sql-m', 'SQL Server 实例名解析', '不对公网开', '广播式应答，历史上被用于反射放大'],
    [1521, 'TCP', 'oracle（tns／ listener）', 'Oracle 监听', '不对公网开',
      '从公网运维这类数据库的正确姿势是 SSH 隧道（`ssh -L 1521:内网:1521` 把本地端口转过去），不是把 1521 放通；放通后扫描器一眼认出这是数据库'],
    [1883, 'TCP', 'mqtt（mqtt）', 'MQTT 明文代理端口', 'IoT 场景手工放',
      '无认证开放的 broker 等于公开订阅设备数据；TLS 版本另用 8883，两种端口混用是最常见的设备连不上原因'],
    [2049, 'TCP／UDP', 'nfs', 'NFS 文件共享', '内网分段放通',
      '端口由 portmapper 动态协商，NFS 不是「只开 2049」就够；先固定 mountd／statd 端口再谈防火墙规则'],
    [2181, 'TCP', 'zookeeper（事实标准）', 'ZooKeeper 客户端连接口', '集群内网放',
      '匿名可连时曾出现过四字命令（srvr／ruok 之类）被滥用的信息泄露与放大；新版要白名单。Kafka／HBase 的协调面都在这'],
    [2375, 'TCP', 'docker（docker-api，事实标准）', 'Docker daemon 未加密 API', '绝不暴露',
      '无认证、无 TLS：能连上就等于能用 root 起特权容器 → 直接拿到宿主机；已有多起被投放挖矿程序的公开案例。远程访问走 2376 或 SSH'],
    [2376, 'TCP', 'docker-tls（事实标准）', 'Docker daemon 的 TLS 端口', '同上', '证书要双向校验；只开端口不校验等于没加密'],
    [2379, 'TCP', 'etcd-client', 'etcd 客户端口（Kubernetes 存全部集群状态）', '集群内网放，不对外',
      '未配认证／授权的 etcd 是 K8s 事故清单上的常客：读 Secret、写策略都在这一层'],
    [2380, 'TCP', 'etcd-server（peer）', 'etcd 节点间通信', '集群内网放', '成员间端口对外开会被伪造成员加入；换节点时先看这条'],
    [3000, 'TCP', '（无登记服务名：dev 默认端口约定）', 'Grafana 与多数前端 dev server 的默认端口；不是 IANA 登记口径', '本机监听即可达；对外发布常被拦',
      '同一端口会被多个 Node 服务抢（起第二个 dev server 时常漂到 3001，端口写进配置就被打乱）；生产化时别把 3000 当固定值，改反代到 443 的路径'],
    [3128, 'TCP', 'squid', '代理缓存服务', '企业出口网段放行', '作为开放代理被滥用（匿名转发＋日志缺失）；访问控制与 ACL 要显式配'],
    [3306, 'TCP', 'mysql（msql）', 'MySQL／MariaDB', '不对公网开',
      '云数据库常默认只允许内网访问；把 3306 暴露等于把认证面交给全网扫描器'],
    [3389, 'TCP／UDP', 'ms-wbt-server（RDP）', 'Windows 远程桌面', '默认不放；运维通道常单独放给固定来源',
      '暴露 3389 是勒索软件入口的经典剧本；要用就加网关／MFA／来源 IP 限制（UDP 3389 服务于 RDP 的新传输层，只放 TCP 时性能与画质会退化）'],
    [4222, 'TCP', 'nats（事实标准）', 'NATS 消息服务', '集群内网放', '匿名可连时可读全部主题；TLS 端口 4442、集群端口 6222 是另一组，别只放 4222 就以为通了'],
    [4444, 'TCP', '未登记（事实标准）', '常见渗透工具的回连监听端口（Metasploit handler 的默认值）', '不该放通',
      '在流量里看到 4444 出站连接是强信号，值得单独告警——但这条只是「可疑特征」，不是判据：任何服务都可能占这个端口'],
    [5000, 'TCP', '通用（IANA 登记为「UPnP」等历史条目；macOS 与开发工具都爱用）', '本地服务、AirPlay 接收器、若干 dev server',
      '本机可被系统服务占用：macOS Monterey 起的 AirPlay 接收器就占 5000，Flask／uvicorn 默认端口绑定失败多半是这个原因（关掉「屏幕镜像接收器」或换端口）'],
    [5060, 'TCP／UDP', 'sip', 'SIP 信令', '话机网段放行',
      '明文信令可被窃听／伪造；媒体流走 RTP 的动态端口区间——只放 5060 会「注册成功、通话无声」，NAT 场景还要 SBC／ALG'],
    [5061, 'TCP／UDP', 'sips', 'SIP over TLS', '同上', '与 5060 是两种约定，配错表现是握手失败而不是超时'],
    [5353, 'UDP', 'mdns', 'mDNS 组播服务发现（Bonjour）', '链路本地组播，不跨路由',
      '抓包看到 224.0.0.251:5353 就是它；组播被交换机抑制时服务发现整片失灵，与「应用挂了」完全不同原因'],
    [5432, 'TCP', 'postgresql', 'PostgreSQL', '不对公网开', '监听范围在 postgresql.conf（listen_addresses）与 pg_hba.conf 两层，只改一处常见「配置改了仍连不上」；公网暴露过的库要轮换口令'],
    [5500, 'TCP', '未登记（实践口径：被动模式区间起点）', 'FTP 被动模式端口范围的常见起点（如 vsftpd 的 pasv_min_port 默认值）', '范围要在服务端与防火墙同时配置',
      '被动模式数据连接落在服务器配置的区间里：只放 20／21 会出现「登录成功、列目录或传输超时」——这条几乎每次部署都要踩；区间用一行配置固定下来'],
    [5672, 'TCP', 'amqp', 'RabbitMQ 等 AMQP 服务', '集群内网放', 'guest／guest 默认账号只对 localhost 有效，远端连不上不是防火墙问题；管理面板是另一个端口（15672）'],
    [5900, 'TCP', 'vnc（约定 5900＋显示号）', 'VNC 远程桌面，第 n 个显示为 5900＋n（5901、5902…）', '不放；应急时限定来源',
      '旧 VNC 认证强度弱、易被爆破；优先 SSH 隧道转发到本地再看，别把 59xx 一片开给公网'],
    [5984, 'TCP', 'couchdb（HTTP）', 'CouchDB HTTP API', '不对公网开',
      '未认证暴露时曾出现过整库被删／被勒索的公开案例：数据库的管理接口永远不该进公网'],
    [6379, 'TCP', 'redis（默认端口）', 'Redis／Valkey 键值存储', '内网放，公网绝不开',
      '无认证暴露时历史出现过用 CONFIG／写文件机制植入公钥与计划任务的利用；本项目的 Redis 只在 localhost。另外只写「防火墙开了端口」不代表应用安全——认证与 bind 范围才是'],
    [6443, 'TCP', 'kube-apiserver', 'Kubernetes API Server', '只对管理网段与节点放',
      '集群控制面的入口，apiserver 证书与授权决定一切；公网暴露需严格来源限制与审计'],
    [7000, 'TCP', '通用 dev 端口（非 IANA 知名口径）', '开发服务器、AirPlay 接收器（macOS 12+）、若干管理面', '本机可被系统服务占用',
      '与 5000 同一类：本地起服务报「address already in use」先 `ss -tulpn` 看是不是系统占用，不要先怀疑端口数字写错'],
    [7001, 'TCP', '常见管理面板默认端口（实践口径）', '若干应用服务器的管理控制台默认端口', '不对公网开',
      '管理面板走非 443 端口直暴公网是常见事故；正确做法是把它挂在反代路径后面'],
    [8000, 'TCP', '通用（http-alt 类历史登记名；开发工具大量默认用它）', '本地 dev server（如 Python／uvicorn 默认 8000）、若干代理', '本机可达；对外发布常被拦',
      '与 8080 的选择常写成默认值，端口写死进代码／配置会让多实例部署互相抢；对外仍走 443'],
    [8080, 'TCP', 'http-alt／代理与管理面板常用', 'Tomcat、反向代理与各类管理面板、部分开发工具的默认端口', '云安全组默认不放',
      '「8080 通不通」不代表服务健康：它是常见代理与管理端口，也是扫描器重点探测目标。本门户把服务发布到公网时也是让反代理映射到 443，而不是开放 8080'],
    [8443, 'TCP', 'https-alt', 'TLS 管理面板、内网服务对外映射', '常手工放通', '与 443 同属 TLS，只放 8443 时浏览器要显式写端口；证书链／SNI 与 443 上不一致会出现「命令行通、浏览器不通」'],
    [8883, 'TCP', 'mqtt（TLS，实践口径）', 'MQTT over TLS', 'IoT 场景手工放', '设备端信任的 CA 与主机名校验要一起配，否则端口通了仍是明文级别的风险'],
    [8888, 'TCP', '开发工具默认（非 IANA 知名口径）', '交互式笔记服务等默认端口', '本机可达', '多用户共用一台机器时 8888 会被抢占；它的 token 就在 URL 里，别贴进公开文档'],
    [9000, 'TCP', '对象存储与管理面常用默认端口（非 IANA 知名口径）', 'S3 兼容服务的 API 端口、PHP-FPM 默认监听端口',
      '本机可达；对外常映射到 443', '同一数字有两种主流含义：S3 API 与 PHP-FPM 都在 9000，端口冲突表现为「网站 502」或「客户端连到错的服务」；先 `ss -tulpn` 确认占用者'],
    [9001, 'TCP', 'console／gui（事实标准）', '对象存储服务的控制台端口（与 API 分开的另一个口）', '不对公网开', '管理台与 API 分两个端口：只放 API 端口时控制台打不开，反之只放控制台时 SDK 连不上'],
    [9092, 'TCP', 'kafka-broker（实践口径）', 'Kafka broker 默认监听', '集群内网放',
      '最经典的坑是 advertised.listeners 回给客户端的地址不可达：端口通了、元数据拿到了、生产还是失败——排查看的是这个配置而不是防火墙'],
    [9200, 'TCP', 'elasticsearch（http，实践口径）', '搜索引擎的 HTTP API', '不对公网开',
      '未认证暴露时整库可被读走或删除，历史上有公开的删库勒索事件；节点间传输是另一个端口（9300），集群起不来时两处都要看'],
    [11211, 'TCP／UDP', 'memcache', 'memcached 缓存', '内网放',
      'UDP 11211 无认证、应答远大于请求，是反射放大的常用源；同时它常被用来把任意键值写入应用缓存造成逻辑问题——公网暴露过的实例要全量清缓存'],
    [15672, 'TCP', 'RabbitMQ 管理口（HTTP）', '管理控制台与部分 HTTP API', '不对公网开', '管理口的默认口令曾是公开文档里的固定组合：开了端口没改口令＝入口敞开'],
    [16509, 'TCP＋UDP', 'jmr（事实标准）', '分布式文件系统客户端端口映射（默认 16509 起的一段连续区间）', '集群内外按需放行一段',
      '端口由映射区间动态分配：只放 16509 会出现「连上就断」，需要按区间整体放通；这个区间与 5500 同属「一个服务不止一个端口」的类型'],
    [27017, 'TCP', 'mongodb（默认口）', 'MongoDB', '不对公网开', '无认证暴露过公网的实例在历史上被批量扫过并「要求赎金」；副本集的 internal 端口是另一个口径（27018／27019）'],
    [49152, 'TCP', '动态／私有区间起点（RFC 6335）', '临时端口起点（操作系统自选）', '不手工放通',
      '客户端出口端口落在这里：只放行固定服务端口的策略会让「新连接连不上、老连接正常」——排查端口范围要连这段一起看']
  ];

  // 手输别名 → 表内可命中的检索词（本地便利，不是标准口径；目标词全部来自上面这张表）
  var PALIAS = {
    'pg': 'postgres', 'mssql': 'sqlserver', 'es': 'elasticsearch', 'zk': 'zookeeper', 'zoo': 'zookeeper',
    'memcache': 'memcached', 'elastic': 'elasticsearch', 'k8s': 'kube-apiserver', 'samba': 'smb netbios',
    'rdp': 'ms-wbt-server', 'vnc': 'vnc', 'mail': 'smtp pop3 imap submission message', 'cert': 'x509 pkcs 证书',
    'minio': '对象存储', 's3': '对象存储', 'jupyter': '交互式笔记', 'oracle': 'oracle', 'redis': 'redis',
    'container': 'docker etcd', 'proxy': '代理 socks squid', 'db': 'mysql postgresql sqlserver oracle mariadb mongodb'
  };
  var PSchemes = {
    'http': 80, 'https': 443, 'ws': 80, 'wss': 443, 'ftp': 21, 'ftps': 990, 'sftp': 22, 'ssh': 22,
    'mysql': 3306, 'mariadb': 3306, 'postgres': 5432, 'postgresql': 5432, 'redis': 6379,
    'mongodb': 27017, 'amqp': 5672, 'mqtt': 1883, 'nats': 4222, 'moss': 2125, 'rtmp': 1935,
    'ldap': 389, 'ldaps': 636, 'smtp': 25, 'submission': 587, 'imap': 143, 'pop3': 110,
    'telnet': 23, 'sip': 5060, 'sips': 5061, 'ipp': 631, 'nfs': 2049, 'zookeeper': 2181, 'etcd': 2379
  };

  function pRow(r) {
    var a = ['【端口 ' + r[0] + '　' + r[1] + '】'];
    a.push('  分段：' + pRange(r[0]));
    a.push('  服务名：' + r[2]);
    a.push('  用途：' + r[3]);
    a.push('  云上／防火墙默认会不会通：' + r[4]);
    a.push('  常见坑：' + r[5]);
    return a.join('\n');
  }
  function pRange(p) {
    return p <= 1023 ? '1–1023 Well Known（知名端口）' : (p <= 49151 ? '1024–49151 Registered（登记端口）' : '49152–65535 Dynamic／Private（动态或私有）');
  }
  function transOk(r, want) {
    if (!want) return true;
    var t = r[1];
    if (want === 'tcp') return t.indexOf('TCP') >= 0;
    return t.indexOf('UDP') >= 0;
  }
  function pFind(port, want) {
    var out = [];
    for (var i = 0; i < PORTS.length; i++) if (PORTS[i][0] === port && transOk(PORTS[i], want)) out.push(PORTS[i]);
    return out;
  }
  function pSearch(word, want) {
    var hits = [], tries = [word];
    if (PALIAS[word]) {
      var al = PALIAS[word].split(' ');
      for (var a = 0; a < al.length; a++) if (al[a]) tries.push(al[a]);
    }
    for (var i = 0; i < PORTS.length; i++) {
      var r = PORTS[i];
      if (!transOk(r, want)) continue;
      var svc = String(r[2]).toLowerCase(), ok = false;
      for (var t = 0; t < tries.length; t++) {
        var w = tries[t];
        if (svc === w || (' ' + svc.replace(/[^0-9a-z]+/g, ' ') + ' ').indexOf(' ' + w + ' ') >= 0) { ok = true; break; }
        if (w.length >= 3 && svc.indexOf(w) >= 0) { ok = true; break; }
        var hay = svc + ' ' + r[3] + ' ' + r[4] + ' ' + r[5];
        if (/[^\x00-\x7F]/.test(w) && hay.indexOf(w) >= 0) { ok = true; break; }
      }
      if (ok) hits.push(r);
    }
    return hits;
  }
  function pGlob(q, want) {
    var re = '^' + String(q).split('*').map(escRe).join('[\\s\\S]*') + '$', hits = [];
    for (var i = 0; i < PORTS.length; i++) {
      if (!transOk(PORTS[i], want)) continue;
      if (RegExp(re).test(String(PORTS[i][2]).toLowerCase())) hits.push(PORTS[i]);
    }
    return hits;
  }

  var P_RANGE_TXT = [
    '· 端口号是 16 位无符号整数：合法范围 0–65535，共 65536 个编号。',
    '· 分段口径（RFC 6335）：1–1023 为 Well Known（知名端口，历史上要求 root 权限才能绑定，Linux／macOS 至今如此，Windows 默认不限制）；1024–49151 为 Registered（登记端口）；49152–65535 为 Dynamic／Private（临时或私有，系统给客户端连接自选端口就落在这里）。',
    '· 0 有两层含义：在端口号里表示「不是一个可用端口」；在绑定语义里（`0.0.0.0` 或 `INADDR_ANY`）表示「本机所有地址」。两者都不是「第 0 号服务」，别把它当服务端口查。'
  ];

  var P_TSHOOT = [
    '· ① 服务到底在不在听：`ss -tulpn`（Windows：`netstat -ano` 或 `Get-NetTCPConnection -State Listen`；macOS 还可 `lsof -nP -iTCP -sTCP:LISTEN`）。这一步要顺便看清监听地址——只有 127.0.0.1 的条目，本机才连得上，外部怎么放通都没用，见下面第 6 步。',
    '· ② 本机防火墙：Linux 上 `ufw status numbered` 或 `firewall-cmd --list-all`（或看 nftables／iptables 的规则链：`nft list ruleset`／`iptables -L -n -v`）；Windows 查「高级安全防火墙」的入站规则。服务在听、外部连不上，多半卡在这一步。',
    '· ③ 云端安全组／网络 ACL：控制台里的规则要双向看（入站放行不等于回程允许、NACL 是无状态的要成对配）。云厂商的安全组默认全是拒绝入站，只有向导或镜像里显式放过的端口才通；25 出站、445、数据库端口这类还会被平台级策略另拦一层。',
    '· ④ 反向代理与网关：`nginx -T`／`curl -sI`／网关路由表，看对外端口有没有映射到内部端口（对外 443 → 内部 8080 是常态）；协议也要对上——HTTP/2 与 gRPC 要 h2、QUIC 要放 UDP 443、WebSocket 要升级透传。只测「端口通」会漏掉「代理 200 但后端 502」这一类。',
    '· ⑤ 容器与编排的端口映射：`docker ps --format "{{.Names}} {{.Ports}}"`（没写 -p 就等于只在容器网络里可达）、`docker port <名>`、`kubectl get svc -o wide`／`kubectl describe svc`／`kubectl port-forward`。NodePort 与 LoadBalancer 的对外端口是另一套数字，别把容器里的端口当外部端口。',
    '· ⑥ 0.0.0.0 与 127.0.0.1 的区别（这是监听地址，不是端口）：绑 127.0.0.1 只有本机能连，绑 0.0.0.0 监听本机全部网卡地址（IPv4）——从外部连不上却本地 curl 通，几乎都卡在这一步。改成 0.0.0.0 等于把服务交给所有可达网络，数据库与管理类端口不要这么干，用反代加认证或 SSH 隧道（`ssh -L 5432:127.0.0.1:5432 跳板`）把端口挪回本机。',
    '· ⑦ 连通性怎么测才不失真：`nc -vz 主机 端口`、`curl -v http://主机:端口/`、PowerShell 的 `Test-NetConnection -ComputerName 主机 -Port 端口`、需要看一片端口时用 `nmap -p <端口> 主机`。UDP 不要用「端口探测工具」下结论（无连接、丢包与「不可达」都可能表现为超时）——要看真实往返请用协议自己的客户端，例如 `dig @服务器 -p 端口 域名`、`ntpdate -q`（或 `chronyd` 的查询）。',
    '· ⑧ 出站方向也要查：本机的出口代理、企业网关白名单、云主机的出站规则都可能只允许 80／443——这时「连不上某个 API」的原因不是对方的服务，而是你这侧的出网策略。'
  ];

  var P_BOUNDS = [
    '· 这是常用节选（当前 ' + PORTS.length + ' 条），不是 IANA 完整登记（服务名与端口号）；条目口径截至 2026-10，需要权威全量请查 iana.org。',
    '· 端口与服务的关系是**约定不是协议强制**：任何服务都能占任何合法端口，同一端口也能被自定义程序占用。表里的服务名来自 IANA 登记与常见实践，本机实测以 `ss -tulpn` 为准。',
    '· 本表的「传输」按协议实际怎么跑写（SIP 两种都要、QUIC 走 UDP、mDNS 是组播 UDP），不逐条对齐 IANA 登记里的协议列——登记里不少服务两种都列了，两种含义不一样时以协议本身为准。',
    '· 查不到时的路：IANA 服务名与端口号登记 https://www.iana.org/assignments/service-names-port-numbers/service-names-port-numbers.xhtml （页内提供纯文本／CSV 下载，可用 Ctrl＋F 或 `grep` 按端口与服务名查）；本机端口的权威解释在 `/etc/services`（Linux 上另有 `/usr/share/misc/services` 之类的位置，Windows 对应 system32\\drivers\\etc\\services），那里查得到的服务名才是这台机器认可的口径。',
    '· 数字段的边界口径：0–65535，段划分见上面「端口分段」；端口号写 6 位带前导零、带空格、带斜杠都会被本地拦下（这正是拦在本地才不用白跑一次网络请求）。',
    '· 一个服务不止一个端口的情况很常见，别按单端口下结论：FTP（21 控制 ＋ 被动区间）、SIP（5060 信令 ＋ RTP 媒体区间）、etcd（2379 客户端 ＋ 2380 节点间）、Kafka（监听口 ＋ advertised.listeners 回给客户端的地址）、RabbitMQ（5672 服务 ＋ 15672 管理）、Ceph（一段映射区间）、QUIC（与 HTTPS 同为 443 但走 UDP）。规则里只放主端口，就会出现「连得上却用不了」这种最难查的形态。',
    '· 出网白名单与 SSRF 防护的口径（本项目自身的现场，不是通用协议事实）：本门户走服务端的探测类工具（`网页源码取回（指定 UA）`、`HTTP 响应检查` 等）由后端 `internal/modules/portalnet` 的白名单把关，只允许 http／https 与 80／443，其余端口——数据库、管理面板、内网服务——一律拒；环回、私网、链路本地（含云元数据 169.254.169.254）、组播与保留段也拒，重定向每一跳还会复查。换句话说：**在带这类防护的链路里，80／443 之外的端口通常直接不通**，你要接入新服务时应当让对方暴露到 443 的一个路径，而不是要求开一个自定义端口。另外提醒：云元数据同时用 80 与 443，所以按端口拦不住它，必须按目的地址拦。',
    '· 本表不判的事：不判断某端口在你这台机器上是否真的被占用（那是 `ss`／`netstat` 的活）、不替你决定安全组该放哪些端口（要按服务与来源收窄）、不覆盖 SCTP／DCCP／UDPLite 等其它传输协议（本表只写 TCP／UDP），也不管「同一端口在 IPv4 与 IPv6 上分别监听」这类地址族问题。'
  ];

  function pHostLine(host, port, isIP, hits) {
    var L = [];
    L.push('输入拆解：主机部分「' + host + '」 ＋ 端口 ' + port);
    L.push('  主机名解析 ' + (isIP ? '不适用（这本身就是 IP 地址，不用解析）' : '要走 DNS：A／AAAA 有没有记录、是否解析到预期地址，用同分类的「DNS 记录查询」核实；本机 hostname 用 ping／getent 试'));
    L.push('  端口归属：' + (hits.length ? '见下面命中条目' : '内置表里没有这个端口的条目（表是节选，见下方边界）'));
    L.push('  连不上时先分清两件事：「能不能解析到地址」与「地址上的这个端口通不通」——两者的排查命令与修法完全不同，上面「排查顺序」按这个次序走。');
    return L;
  }

  function portText(raw) {
    var q0 = String(raw == null ? '' : raw).trim();
    if (!q0) {
      var all = [
        '空查询：先给一个端口号、服务名、`主机:端口` 或 `端口/协议`（也可以 `*ftp*` 这样通配服务名）。留空或 * 只吐目录，不看细节。',
        '', '── 内置端口表目录（' + PORTS.length + ' 条节选，按端口升序）──'
      ];
      for (var i = 0; i < PORTS.length; i++) all.push('  ' + String(PORTS[i][0]) + '\t' + PORTS[i][1] + '\t' + PORTS[i][2]);
      all.push(''); all.push('── 端口分段 ──');
      for (i = 0; i < P_RANGE_TXT.length; i++) all.push(P_RANGE_TXT[i]);
      all.push(''); all.push('── 边界 ──');
      for (i = 0; i < P_BOUNDS.length; i++) all.push(P_BOUNDS[i]);
      return { text: all.join('\n') };
    }
    var q = q0.toLowerCase().replace(/\s+/g, ' ');

    // 1) 协议头：剥掉，给默认端口提示（不直接吐表）
    var m = /^([a-z][a-z0-9+.\-]*):\/\/?(.*)$/.exec(q);
    var sch = null, rest = q;
    if (m) { sch = m[1]; rest = m[2]; }
    else {
      var m2 = /^([a-z][a-z0-9+.\-]{1,11}):(\s*)(.*)$/.exec(q);
      if (m2 && PSchemes[m2[1]] != null) { sch = m2[1]; rest = m2[3]; }
    }
    // 2) 传输限定（对任何查法都生效）
    var want = null;
    var mp = /\/(tcp|udp)$/.exec(rest);
    if (mp) { want = mp[1]; rest = rest.slice(0, rest.length - mp[1].length - 1).trim(); }

    // 3) 纯通配服务名
    if (/^[a-z*+\-.\/]+$/.test(rest) && rest.indexOf('*') >= 0 && rest.indexOf('/') < 0 && !/^\d+$/.test(rest)) {
      var g = pGlob(rest, want);
      if (!g.length) return { err: 1, text: '服务名通配「' + rest + '」在内置表（' + PORTS.length + ' 条节选）里没有命中。下一步：去掉 * 换成完整服务名（如 ssh、redis、ms-wbt-server），或直接给端口号；全量口径查 iana.org 的服务名与端口号登记。' };
      return { text: pack('服务名通配 ' + rest + (want ? ' ＋ ' + want.toUpperCase() : ''), g, null) };
    }

    // 4) 带冒号：host:port 或 端口/协议 之外的形态
    if (rest.indexOf(':') >= 0) {
      var hostPart = '', portPart = rest, bracket = false;
      if (rest.charAt(0) === '[') {
        var close = rest.indexOf(']');
        if (close < 0) return { err: 1, text: 'IPv6 写法不完整：方括号没闭合。正确形态是 `[::1]:8080` —— IPv6 地址本身含冒号，不加括号就分不清哪段是端口。' };
        hostPart = rest.slice(1, close); portPart = rest.slice(close + 1).replace(/^:/, ''); bracket = true;
      } else {
        var segs = rest.split(':');
        if (segs.length > 2 && rest.indexOf('.') < 0) {
          return { err: 1, text: '有多个冒号又没有点分四段，像是没加方括号的 IPv6。请写成 `[2001:db8::1]:443` 这种形态，本工具才能分清地址和端口。' };
        }
        var idx = rest.lastIndexOf(':');
        hostPart = rest.slice(0, idx); portPart = rest.slice(idx + 1);
      }
      if (!hostPart) return { err: 1, text: '主机部分是空的：`:' + portPart + '` 只写了端口。请补上主机名或 IP，例如 `localhost:' + portPart + '`、`10.0.0.5:' + portPart + '`。' };
      if (!/^\d{1,5}$/.test(portPart)) {
        return { err: 1, text: '冒号后面这段「' + portPart.slice(0, 20) + '」不是端口号：端口只能是 1–5 位十进制数字（0–65535），不能有字母、不能留空。你要查主机名的解析记录的话，请用「DNS 记录查询」。' };
      }
      var p = parseInt(portPart, 10);
      if (p > 65535) return { err: 1, text: rangeErr(portPart) };
      var h = pFind(p, want), isIP = /^\d{1,3}(\.\d{1,3}){3}$/.test(hostPart) || bracket || hostPart.indexOf(':') >= 0;
      var L = pHostLine(hostPart, p, isIP, h);
      L.unshift('命中 ' + h.length + ' 条（查法：主机:端口）');
      L.push('');
      if (h.length) { for (var i2 = 0; i2 < h.length; i2++) { L.push(pRow(h[i2])); L.push(''); } }
      else L.push(missText(p), '', '  这个号码落在：' + pRange(p) + '。');
      if (sch) {
        var sd = PSchemes[sch];
        L.push('  协议头「' + sch + '」的默认端口是 ' + (sd == null ? '（表内无口径）' : sd) + '，这里显式写了 ' + p + '：以显式值为准。协议与端口是两件事——同一个端口可以跑 http 也可以跑 https，同一个协议也可以换端口，别用端口号倒推协议。');
      }
      if (hostPart === 'localhost') L.push('  localhost 通常解析到环回地址（127.0.0.1 与 ::1，可能两种都有）：环回上的服务只有本机能连，容器里再写 localhost 指的是容器自己那一侧。');
      if (p === 80 || p === 443) L.push('  这条主机:端口的形态请顺便核对：本门户走服务端的探测类工具只允许 80／443（见「排查顺序」第 ⑧ 步与下方边界一节），其它端口即使本机可达也会被后端拒。');
      L.push('');
      L.push('── 端口分段 ──');
      for (var iR = 0; iR < P_RANGE_TXT.length; iR++) L.push(P_RANGE_TXT[iR]);
      L.push('');
      L.push('── 排查顺序（按端口不通的常见成因排，逐步缩小范围）──');
      for (var i3 = 0; i3 < P_TSHOOT.length; i3++) L.push(P_TSHOOT[i3]);
      L.push('');
      L.push('── 边界 ──');
      for (var i4 = 0; i4 < P_BOUNDS.length; i4++) L.push(P_BOUNDS[i4]);
      return { text: L.join('\n') };
    }

    // 5) 只有协议头（scheme 或 scheme://）：给默认端口
    if (sch) {
      var dp = PSchemes[sch];
      var dh = dp ? pFind(dp, want) : [];
      var T = ['输入按协议名理解：「' + q0 + '」——本工具查的是端口表，协议名只用来告诉你它的默认端口。'];
      if (dp) {
        T.push('  ' + sch + ' 的默认端口：' + dp + '（' + (dh.length ? dh[0][2] : '表内无该端口条目') + '）');
        T.push('  下一步：把 ' + dp + ' 当查询再问一次就有完整条目；URL 里显式写的端口与默认值不同时，以显式值为准。');
        if (sch === 'https' || sch === 'wss') T.push('  注意：' + sch + ' 的 443 上还有 QUIC／HTTP/3 走 UDP 443，只放 TCP 时新一代协议用不起来。');
        if (dp === 25) T.push('  注意：SMTP 的 25 只做服务器之间的投递；客户端提交是 587（或隐式 TLS 的 465），住宅与云主机常封出站 25。');
      } else {
        T.push('  内置协议默认端口表里没有「' + sch + '」——这不是端口口径，请用端口号或服务名再查。');
      }
      T.push('');
      T.push('── 边界 ──');
      for (var i5 = 0; i5 < P_BOUNDS.length; i5++) T.push(P_BOUNDS[i5]);
      return { text: T.join('\n') };
    }

    // 6) 纯数字 / 数字变体
    if (/^\d+$/.test(rest)) {
      var pn = parseInt(rest, 10);
      if (rest.length > 5 || pn > 65535) return { err: 1, text: rangeErr(rest) };
      if (pn === 0) return { err: 1, text: '0 不是一个可连接的服务端口（合法范围 1–65535）。它在两种场景里另有含义：绑定地址里的 `0.0.0.0` 表示「本机所有 IPv4 地址」，socket 参数里的 0 表示「请系统自选端口」——都不是「第 0 号服务」。端口分段见下面。' };
      var hh = pFind(pn, want);
      if (!hh.length) return { err: 0, text: pack(pn + (want ? '/' + want : '') + '（端口号）', [], pn) };
      return { text: pack(pn + (want ? '/' + want : '') + '（端口号）', hh, null) };
    }
    if (/^\d+\.\d+$/.test(rest)) return { err: 1, text: '端口号不能是小数：「' + rest + '」。端口是 16 位整数的编号（0–65535），没有小数端口；你要的是两个端口还是一个 IP 的最后一段？' };
    if (/^\d{1,3}(\.\d{1,3}){3}$/.test(rest)) return { err: 1, text: '「' + rest + '」是一个 IP 地址，不是端口号，而且没有冒号带端口。请写成 `IP:端口`（例如 ' + rest + ':443）——要查这个地址的归属请用「IP 归属查询」。' };
    if (/^\d[\d\s_\-]+$/.test(rest)) return { err: 1, text: '这个「数字」里有空格或连字符：「' + rest + '」。端口只能是连续的 1–5 位数字（0–65535）；如果是端口范围，请一次查一个端口，范围放行要在防火墙上按区间配而不是查表。' };

    // 7) 词／关键词／后缀
    if (/^[a-z0-9+.\-]+$/.test(rest)) {
      if (rest.charAt(0) === '+') return { err: 1, text: '+json／+zip 这类是 MIME 的结构化后缀（RFC 6839），端口表里没有这个概念。下一步：改用「MIME 类型速查」查类型串；要查某服务的端口请直接给服务名或端口号。' };
      var wh = pSearch(rest, want);
      if (!wh.length) return { err: 1, text: '内置端口表（' + PORTS.length + ' 条节选）里没有服务名或关键词「' + rest + '」。下一步：① 试试常见登记名（ssh、telnet、domain、http、https、ntp、ldap、smb、ms-wbt-server、redis、mysql、postgresql、mongodb、amqp、kafka 之类）；② 直接给端口号；③ 全量口径查 iana.org 的服务名与端口号登记（页内可按服务名列筛）。表是节选，「查不到」不等于「不存在」。' };
      return { text: pack(rest + '（服务名／关键词）', wh, null) };
    }
    if (/[^\x00-\x7F]/.test(rest)) {
      var zh = [];
      for (var i6 = 0; i6 < PORTS.length; i6++) {
        var rw = PORTS[i6];
        if (!transOk(rw, want)) continue;
        if ((rw[2] + ' ' + rw[3] + ' ' + rw[4] + ' ' + rw[5]).indexOf(rest) >= 0) zh.push(rw);
      }
      if (!zh.length) return { err: 1, text: '中文关键词「' + rest + '」在内置表里没命中。下一步：换端口号（如 6379）、服务名（如 redis），或试「数据库」「代理」「打印」「邮件」「远程桌面」「缓存」「消息」「证书」「管理」这几个词。' };
      return { text: pack(rest + '（中文关键词）', zh, null) };
    }
    return { err: 1, text: '无法理解「' + q0 + '」：支持端口号（如 443）、`端口/协议`（如 53/udp）、服务名（如 ssh、redis）、`主机:端口`（如 localhost:3306，IPv6 用 `[::1]:8080`）或服务名通配（如 *sql*）。中文空格、斜杠组合和其它写法请先归一再查。' };
  }

  function rangeErr(s) {
    return '端口 ' + s + ' 超出范围：端口号是 16 位无符号整数，合法范围 0–65535，最多 5 位十进制数字。下一步：核对是不是多打了一位、把 IP 的最后一段当成了端口，或者粘了带前导零的 6 位数（`00080` 不认，写 80）。端口分段：' + P_RANGE_TXT[1].slice(2);
  }
  function missText(p) {
    return '内置表（' + PORTS.length + ' 条节选）里没有 ' + p + ' 的条目 —— 表是节选，不等于这个端口不存在或没人用。本机谁在用它，以 `ss -tulpn`／`netstat -ano` 的实测为准；全量登记口径查 iana.org 的服务名与端口号登记。';
  }

  // pack：命中列表 ＋ 三段固定说明。missPort 不为 null 时表示「端口合法但表里没有条目」，走如实的未命中口径。
  function pack(modeLabel, hits, missPort) {
    var L = [];
    if (missPort != null) {
      L.push('命中 0 条（查法：' + modeLabel + '）：内置表里没有这个端口的条目。');
      L.push('下一步：' + missText(missPort) + '　换查法可以再试一次——服务名（ssh／redis／ms-wbt-server）、`端口/协议`（53/udp）、`主机:端口`（localhost:3306）或通配（*sql*）。');
      L.push('  这个号码落在：' + pRange(missPort) + '。');
    } else {
      L.push('命中 ' + hits.length + ' 条（查法：' + modeLabel + '）；本表共 ' + PORTS.length + ' 条。');
      L.push('');
      for (var i = 0; i < hits.length; i++) { L.push(pRow(hits[i])); L.push(''); }
      L.push('它在本机／云上常被什么挡住：');
      for (i = 0; i < hits.length; i++) L.push('  · ' + hits[i][0] + '（' + hits[i][1] + '）：' + hits[i][4] + '　→　' + hits[i][5]);
    }
    L.push('');
    L.push('── 端口分段 ──');
    for (var r = 0; r < P_RANGE_TXT.length; r++) L.push(P_RANGE_TXT[r]);
    L.push('');
    L.push('── 排查顺序（按端口不通的常见成因排，逐步缩小范围）──');
    for (var t = 0; t < P_TSHOOT.length; t++) L.push(P_TSHOOT[t]);
    L.push('');
    L.push('── 边界 ──');
    for (var b = 0; b < P_BOUNDS.length; b++) L.push(P_BOUNDS[b]);
    return L.join('\n');
  }

  /* ---------- 2. 端口号速查 ---------- */
  H.def('端口号速查', '开发工具', '按端口号、服务名、主机:端口或端口/协议查内置节选表，并给排查顺序', '⌁', {
    title: '端口号速查（内置节选表 · 本地）',
    samples: ['localhost:3306'],
    mount: function (el) {
      el.innerHTML = '<input class="tool-in" placeholder="端口号（443）／服务名（ssh、redis、ms-wbt-server）／主机:端口（localhost:3306、[::1]:8080）／端口加协议（53/udp、443/tcp）／服务名通配（*sql*）；留空看目录" aria-label="端口查询">'
        + '<div class="tool-bar"><label class="tool-lbl">常用示例 <select class="tool-sel tool-quick"><option value="">选择填入…</option><option value="22">22（SSH）</option><option value="redis">redis（服务名）</option><option value="53/udp">53/udp（带协议）</option><option value="localhost:3306">localhost:3306（主机:端口）</option><option value="6379">6379（Redis）</option><option value="445">445（SMB）</option><option value="*sql*">*sql*（服务名通配）</option><option value="70000">70000（越界演示）</option></select></label>'
        + '<button class="primary tool-run">查询</button><button class="tool-copy">复制结果</button><button class="tool-dl">下载 txt</button></div><pre class="tool-out"></pre>';
      var lastText = '';
      var quick = el.querySelector('.tool-quick');
      if (quick) {
        quick.onchange = function () {
          var v = quick.value;
          if (!v) return;
          el.querySelector('.tool-in').value = v;
          quick.value = '';
          try { run(v); } catch (e) { H.set(el, '✗ ' + H.errText(e)); }
        };
      }
      function run(q) {
        var r = portText(q);
        lastText = r.text;
        if (r.err) throw new Error(r.text);
        H.set(el, r.text);
      }
      H.bind(el, function () { run(el.querySelector('.tool-in').value); });
      H.bindCopy(el, function () { if (!lastText) throw new Error('还没有结果：先点「查询」'); return lastText; });
      H.download(el, 'port-lookup.txt', function () {
        if (!lastText) throw new Error('还没有结果：先点「查询」');
        return '端口号速查 · 内置节选表（' + PORTS.length + ' 条）· 口径截至 2026-10\n'
          + '这不是 IANA 完整登记（服务名与端口号），权威全量查 iana.org\n\n' + lastText + '\n';
      });
    }
  });
})();
