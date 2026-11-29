# vendor 第三方库与授权登记

TOOLS.md 的授权白名单只允许 **MIT / Apache-2.0 / BSD / ISC / CC0**，禁 GPL / LGPL / AGPL。
本目录内所有代码都在浏览器里跑，不上传任何用户数据。

## 一、由我们打包的库（esbuild IIFE，全部懒加载，只有点开对应工具才下载）

| 文件 | 上游包 | 版本 | 授权 | 用途 |
|---|---|---|---|---|
| `md5.js` | [js-md5](https://github.com/emn178/js-md5) | 0.9.2 | MIT | MD5 / HMAC-MD5 |
| `yaml.js` | [js-yaml](https://github.com/nodeca/js-yaml) | 5.5.0 | MIT | JSON ⇄ YAML |
| `fxp.js` | [fast-xml-parser](https://github.com/NaturalIntelligence/fast-xml-parser) | 5.11.2 | MIT | JSON ⇄ XML |
| `jsonrepair.js` | [jsonrepair](https://github.com/josdejong/jsonrepair) | 3.15.0 | ISC | JSON 修复 |
| `papa.js` | [papaparse](https://github.com/mholt/PapaParse) | 5.7.0 | MIT | CSV 解析/生成 |
| `slugify.js` | [slugify](https://github.com/simov/slugify) | 1.6.9 | MIT | Slug 生成 |
| `big.js` | [big.js](https://github.com/MikeMcl/big.js) | 7.0.1 | MIT | 精确小数 |
| `coord.js` | [coordtransform](https://github.com/wandergis/coordtransform) | 2.1.2 | MIT | 国测局/百度坐标互转 |
| `sm.js` | [sm-crypto](https://github.com/JuneAndGreen/sm-crypto) | 0.5.7 | MIT | 国密 SM2/SM3/SM4 |
| `change-case.js` | [change-case](https://github.com/blakeembrey/change-case) | 5.4.4 | MIT | 变量命名风格 |
| `sql.js` | [sql-formatter](https://github.com/sql-formatter-org/sql-formatter) | 15.9.0 | MIT | SQL 格式化 |
| `lunar.js` | [lunar-javascript](https://github.com/6tail/lunar-javascript) | 1.7.7 | MIT | 农历/干支/生肖/节气 |
| `math.js` | [mathjs](https://github.com/josdejong/mathjs) | 15.2.0 | Apache-2.0 | 表达式与单位计算 |
| `zxcvbn.js` | [zxcvbn](https://github.com/dropbox/zxcvbn) | 4.4.2 | MIT | 密码强度评估 |
| `pinyin.js` | [pinyin-pro](https://github.com/zh-lx/pinyin-pro) | 3.29.5 | MIT | 中文转拼音 |
| `jsqr.js` | [jsQR](https://github.com/cozmo/jsQR) | 1.4.0 | Apache-2.0 | 二维码识别 |
| `bcrypt.js` | [bcryptjs](https://github.com/dcodeIO/bcrypt.js) | 3.0.3 | BSD-3-Clause | bcrypt 哈希与校验 |
| `countries.js` | [i18n-iso-countries](https://github.com/wooorm/i18n-iso-countries) | 7.14.0 | MIT | 国家/语言代码查询（只注册 zh+en 两套词典） |
| `nex-prettier.js` | [prettier](https://github.com/prettier/prettier)（standalone + babel/typescript/postcss/html/markdown/graphql/yaml 插件） | 3.9.10 | MIT | 通用代码格式化 |
| `nex-mermaid.js` | [mermaid](https://github.com/mermaid-js/mermaid) | 12.2.0 | MIT | 流程图/时序图/甘特图渲染（5.1 MB，只在点开该工具时载入） |
| `nex-svgo.js` | [svgo](https://github.com/svg/svgo)（`svgo/browser`） | 4.1.0 | MIT | SVG 优化/压缩 |
| `nex-gifenc.js` | [gifenc](https://github.com/mattdesl/gifenc) | 1.0.3 | MIT | GIF 编码（多图合成、视频转 GIF） |

`nex-*` 的入口就是「import 后挂到 window」，全局名分别是 `NexPrettier` `NexMermaid` `NexSvgo` `NexGifenc`；重打包命令同上（esbuild `--bundle --format=iife --minify --legal-comments=linked`）。

打包时带 `--legal-comments=linked`：上游若声明了版权注释，会落在同名 `*.js.LEGAL.txt` 里（当前有 `math.js`、`md5.js`、`papa.js`、`yaml.js` 四个）。
没有 sidecar 的包，其上游源码未使用 `/*! */` 注释标记，授权信息以上表与上游仓库为准。

重新打包（在一次性构建目录里执行，产物只进 `web/public/vendor/`）：

```bash
npm i js-md5 js-yaml fast-xml-parser jsonrepair papaparse slugify big.js coordtransform \
      sm-crypto change-case sql-formatter lunar-javascript mathjs zxcvbn pinyin-pro esbuild
echo "import md5 from 'js-md5'; window.MD5 = md5;" > src/md5.js      # 每个库一个入口，赋值到 window.<全局名>
./node_modules/.bin/esbuild src/md5.js --bundle --format=iife --minify --legal-comments=linked --outfile=vendor/md5.js
```

入口与全局名对照：`MD5` `YAML` `FXP` `jsonrepair` `Papa` `slugify` `Big` `coordtransform` `SM` `changeCase` `sqlFormatter` `LunarLib` `math` `zxcvbn` `pinyinPro`。

## 二、上游自带浏览器产物的库（直接取官方 dist/UMD，未二次打包）

| 文件 | 上游 | 授权 |
|---|---|---|
| `qrcode.min.js` | qrcode | MIT |
| `pdf-lib.min.js` | pdf-lib | MIT |
| `pdf.min.js` / `pdf.worker.min.js` | pdf.js | Apache-2.0 |
| `docx.umd.js` | docx | MIT |
| `exceljs.min.js` | ExcelJS | MIT |
| `jszip.min.js` | JSZip 3.10.1 | MIT（上游另给 GPL-3.0 备选，我们取 MIT） |
| `jsbarcode.min.js` | JsBarcode 3.11.6 | MIT |
| `exifr.umd.js` | ExifReader | MIT |
| `turndown.umd.js` | Turndown | MIT |
| `marked.min.js` | marked 11.2.0 | MIT |
| `purify.min.js` | DOMPurify 3.0.11 | Apache-2.0（上游为 Apache-2.0 / MPL-2.0 双授权，取 Apache-2.0） |
| `diff.min.js` | jsdiff | BSD-3-Clause |

上游 UMD 全局名：`sqlFormatter`（sql.js）、`pangu`（pangu.umd.js）、`mammoth`、`katex`、`bwipjs`。

## 二b、本轮为矩阵剩余项新增的库（全部懒加载，点开工具才取）

| 文件 | 上游 | 版本 | 授权 | 备注（含核实过程） |
|---|---|---|---|---|
| `nex-prettier.js` | prettier standalone + 8 个插件 | 3.9.10 | MIT | esbuild 打包，2.3 MB；`LICENSE` 正文核实为 MIT（James Long and contributors） |
| `nex-mermaid.js` | mermaid | 12.2.0 | MIT | esbuild 打包成单文件 IIFE（mermaid 官方只出 ESM），5.1 MB；首屏不取，工具内 `await` 载入并如实提示体积 |
| `nex-svgo.js` | svgo（`svgo/browser`） | 4.1.0 | MIT | esbuild 打包 554 KB；上游 `exports."./browser"` 只导出 `optimize`，`presets` 在浏览器产物里没有，未使用 |
| `nex-gifenc.js` | gifenc | 1.0.3 | MIT | esbuild 打包 9 KB；授权看的是 `LICENSE.md` 正文（MIT，Matt DesLauriers） |
| `mammoth.browser.min.js` | mammoth | 1.13.0 | BSD-2-Clause | 上游自带浏览器产物 405 KB；用于 DOCX → HTML / Markdown |
| `katex.min.js` + `katex.min.css` + `katex-fonts/` | KaTeX | 0.19.0 | MIT | 272 KB + 25 KB + 字体 1.2 MB（60 个 woff2/woff/ttf，只在渲染公式时按需下载）；CSS 里的 `fonts/` 已改写为 `katex-fonts/` |
| `pangu.umd.js` | pangu.js | 10.4.1 | MIT | 上游 UMD 41 KB；中英文之间自动加空格。注意 v10 的 API 是 `spaceText()` / `hasProperSpacing()`，**没有** 老文档里的 `spacing/spacingText/spacingHtml`；HTML 模式门户自己用 `TreeWalker` 遍历文本节点，不调没提供的方法 |
| `bwip-js.min.js` | bwip-js | 4.11.4 | MIT | 1.1 MB，补 JsBarcode 做不了的 PDF417 / DataMatrix / MaxiCode / Code93 / Code11 / POSTNET / PLESSEY。**逐件核过正文**：`LICENSE`=MIT（Mark Warren）；内嵌的 BWIPP（`barcode.ps`，Terry Burton）正文同为 MIT；`LICENSE.CANVASTOBLOB`/`LICENSE.FILESAVER`=MIT/X11。上游 `fonts/` 里的 Inconsolata 是 **SIL OFL 1.1，不在白名单 → 不打包字体**，浏览器端用系统字体画可读文字 |
| `proj4.js` | [proj4js](https://github.com/proj4js/proj4js) | 2.15.0 | MIT | 上游自带 UMD 234 KB；经纬度 ⇄ Web Mercator / UTM / 高斯-克吕格（3°、6° 带）。授权看 `LICENSE.md` 正文（七位作者署名 + MIT 条款），与 `package.json` 的 `license: MIT` 字段一致 |
| `nex-three.js` | [three.js](https://github.com/mrdoob/three.js) + `examples/jsm` 的 GLTF/OBJ/STL/FBX Loader、OrbitControls 与 GLTF/OBJ/STL Exporter | 0.169.0 | MIT | esbuild 打包成单文件 IIFE（全局 `NexThree`），含 `fflate 0.8.2`（MIT，已在 `.LEGAL.txt` sidecar 里逐条登记）；只在点开 3D 类工具时载入 |
| `ocr/tesseract.min.js` + `ocr/worker.min.js` | [tesseract.js](https://github.com/naptha/tesseract.js) | 5.1.1 | Apache-2.0 | 67 KB + 124 KB；看的是包内 `LICENSE.md` **正文**（Apache-2.0），不是 npm 字段 |
| `ocr/tesseract-core-simd-lstm.wasm.js` + `ocr/tesseract-core-simd-lstm.wasm` | [tesseract.js-core](https://github.com/naptha/tesseract.js-core) | 5.1.1 | Apache-2.0 | 3.9 MB + 2.9 MB；`LICENSE` 正文 Apache-2.0。注意 **`oem=1`（LSTM）只会去取 `*-simd-lstm.*` 这套核**，换 oem 就得连对应的核一起打包 |
| `ocr/lang/*.traineddata.gz` | [tessdata_fast](https://github.com/tesseract-ocr/tessdata_fast) | 4.0.0 | Apache-2.0 | **已随包发布**：`eng.traineddata.gz` 2.95 MB、`chi_sim.traineddata.gz` 1.72 MB（gzip 后；解压约 10.4 / 20 MB）。上游仓库 `LICENSE` 正文是 Apache-2.0。npm 的语言包 `@tesseract.js-data/eng` 实测**带 `LICENSE.md`，正文是 Apache-2.0**，而它的 `package.json` 写 `license: MIT`——两个口径冲突时按本文件纪律取正文、不取字段（早先此处记成「包里根本没有 LICENSE 文件」，2026-10-19 打开实物后已更正）。OCR 工具探测这两个文件，缺失时给投放指引而不是假成功 |
| `nex-terser.js` | [terser](https://github.com/terser/terser) | 5.44.0 | BSD-2-Clause | esbuild 打包 478 KB（全局 `NexTerser.minify`，返回 Promise）。授权看 `node_modules/terser/LICENSE` **正文**：BSD-2 条款（Copyright Mihai Bazon），与 `package.json` 的 `BSD-2-Clause` 字段一致；上游自带的 `dist/bundle.min.js` 是官方浏览器产物，我们仍走 esbuild 统一形态并保留 `--legal-comments` |
| `nex-csso.js` | [csso](https://github.com/css/csso) | 5.0.5 | MIT | 直接取上游 `dist/csso.js`（UMD，全局 `csso`，199 KB），未二次打包。`LICENSE` 正文 = MIT（Roman Dvornov / Sergey Kryzhanovsky 署名 + MIT 条款） |
| `nex-swagger.js` | [@apidevtools/swagger-parser](https://github.com/APIDevTools/swagger-parser) | 10.1.1 | MIT | esbuild 打包 288 KB（全局 `NexSwaggerParser`：`validate/parse/dereference`）。`LICENSE` 正文 = MIT（James Messinger）。**上游没有浏览器产物**，是拿自写的 `util/path/fs/os/process` 空壳 shim 顶掉 Node 内建模块后打出来的：所以 `fs`/`readFileSync` 一律抛中文错（门户只吃「粘贴文本」与「本地文件」两条输入），且工具必须**关掉远程 $ref 解析**——否则点一次校验就会让浏览器对外发请求，违反「不走 CDN、不外联」的硬约束。冒烟：合法 3.0 文档通过、缺 `info.version`／空 `responses`／路径参数不匹配 三种情况按 schema 报错 |

打包 `nex-*` 的入口与命令（一次性构建目录里执行，产物只进 `web/public/vendor/`）：

```bash
npm i prettier mermaid gifenc svgo esbuild
echo "import prettier from 'prettier/standalone'; import babel from 'prettier/plugins/babel'; /* …其余插件… */ window.NexPrettier={format:prettier.format,plugins:{babel,estree,ts,postcss,html,markdown,graphql,yaml}};" > ent/prettier.js
echo "import mermaid from 'mermaid'; window.NexMermaid=mermaid;" > ent/mermaid.js
echo "import * as g from 'gifenc'; window.NexGifenc=g;" > ent/gifenc.js
echo "import { optimize } from 'svgo/browser'; window.NexSvgo={optimize};" > ent/svgo.js
esbuild ent/<名字>.js --bundle --format=iife --minify --legal-comments=linked --target=es2020 --outfile=vendor/nex-<名字>.js
```

2026-10-19 为 ③「JS/CSS 压缩」与 ㉚「OpenAPI/Swagger 校验查看」新增的三个包（terser 与 swagger-parser 需要 `ent/shims/` 里的 Node 内建模块空壳，csso 直接取上游 UMD）：

```bash
npm i --save-exact terser@5.44.0 @apidevtools/swagger-parser@10.1.1   # csso 用上游 dist，不二次打包
echo "import { minify } from 'terser'; window.NexTerser={minify};" > ent/terser.js
echo "import SwaggerParser from '@apidevtools/swagger-parser'; window.NexSwaggerParser=SwaggerParser;" > ent/swagger.js
esbuild ent/terser.js --bundle --format=iife --minify --legal-comments=linked --target=es2020 --outfile=vendor/nex-terser.js
esbuild ent/swagger.js --bundle --format=iife --minify --target=es2020 \
  --alias:util=./ent/shims/util.js --alias:path=./ent/shims/path.js --alias:fs=./ent/shims/fs.js \
  --alias:os=./ent/shims/os.js --alias:process=./ent/shims/process.js \
  --define:process.env.NODE_DEBUG='"production"' --outfile=vendor/nex-swagger.js
cp node_modules/csso/dist/csso.js vendor/nex-csso.js
```
打完必须在「有浏览器全局的 vm 沙箱」里跑一遍（要带 `location`/`document`，否则 `ono` 会报 `location is not defined`），确认合法文档通过、非法文档被拒，才叫产物可用。

## 三、审计中被排除的候选（结论，不是建议）

- **ua-parser-js**：v1 的 `LICENSE.md` 实测为 **AGPL-3.0**，与白名单冲突 → 不引入，UA 解析改用内置正则表。
- **crypto-js**：官方已声明停止维护 → 不用；SHA/AES 走浏览器原生 WebCrypto，MD5 用 js-md5。
- **lame / 转 MP3**：LGPL → 前端不做，与 TOOLS.md ㉒ 的结论一致。
- **bwip-js 的 `fonts/Inconsolata.otf`**：SIL OFL 1.1，不在白名单 → 只取 `dist/bwip-js-min.js`，不随包分发字体（已确认字体没有被内嵌进该文件）。
- **gpt-tokenizer / js-tiktoken**：最初以「词表 9 MB、首次整份取」为由不做；2026-10-20 用户明确「不用管体积 效果好就行」后改为引入 **gpt-tokenizer 4.1.0**（MIT 正文已核），打包成 `nex-tokenizer.js`（4.1 MB，全局 `NexTokenizer`），Token 估算从启发式改为真实 BPE 词表、仍全部本地计算。`js-tiktoken` 未引入。
- **tesseract.js（TOOLS.md ⑤ 的「OCR 轻量/离线」）——已不再排除**：许可已核实通过（引擎、tesseract 核心与 `tessdata_fast` 的 LICENSE 正文均为 **Apache-2.0**）；用户明确「不用管体积 效果好就行」后，`eng` / `chi_sim` 两个 gzip 语言包已随包（见二b 表）。体积口径：`4.0.0/eng.traineddata.gz` 解压 **10.4 MiB**、`chi_sim` 约 20 MiB；gzip 后 2.95 / 1.72 MB，进 `web/public/vendor/ocr/lang/` 并随 `embedweb` 内嵌。工具在语言包缺失时给投放指引而不是假成功。
- **figlet**（TOOLS.md ① 的 ASCII 艺术字）：MIT，但它的字形库是「运行时按名字异步取 JSON 文件」的形态，离线单文件化要把整套字体打包进去，体积/收益不匹配 → 仍不做，属已知缺口。
- **撤回一条旧结论**：本文件之前写着「mammoth、figlet、prettier standalone、mermaid：无可用浏览器 UMD 或体积过大 → 暂不做」。其中 mammoth / prettier / mermaid 已被推翻——mammoth 官方就有浏览器产物，prettier 与 mermaid 用 esbuild 单文件 IIFE 打包后可用，全部懒加载，首屏不受影响；figlet 的结论保留但理由换成上面那条。

## 四、CI 门禁现状

`docs/licenses.md` 与 `license-checker` 门禁在框架 `docs/` 下（框架区，二开不可改），
所以本登记文件放在 `web/public/vendor/`。要加自动化校验，只能在 `.github/workflows/`（用户区）里加一步扫描上表授权字段，目前尚未添加。

| `nex-ids.js` | [ulid](https://github.com/ulid/javascript) 3.0.2 / [nanoid](https://github.com/ai/nanoid) 6.0.2 | MIT | esbuild 打包 2.9 KB（全局 `NexIds`：`ulid` / `monotonicFactory` / `nanoid` / `customAlphabet`）。两份 LICENSE 正文均为 MIT（ulid © 2017 Alizain Feerasta；nanoid © 2017 Andrey Sitnik），2026-10-20 核对；「ULID 生成器」「短 ID 生成」改用此包 |
| `nex-imgcomp.js` | [browser-image-compression](https://github.com/Donaldcwl/browser-image-compression) 2.0.2 | MIT | esbuild 打包 51.7 KB（全局 `NexImageCompression`）。LICENSE 正文为 MIT（© 2019 Donald Chan）；「图片压缩」的目标体积/质量压缩改由该库执行（内部二分质量 + 缩尺寸） |

| `nex-geo.js` | [@turf/area](https://github.com/Turfjs/turf) / @turf/centroid / @turf/buffer / @turf/helpers 7.4.0 | MIT | esbuild 打包 290 KB（全局 `NexGeo`）。LICENSE 正文为 MIT（© 2017 TurfJS）。面积/质心为球面实现（1°×1° ≈ 12364 km² 与实测一致）；**buffer 依赖 jsts，本机沙箱初始化失败（interfaces_）且浏览器未验证，因此不对外提供缓冲带**，工具里如实标注 |
| `nex-holidays.js` | [chinese-days](https://github.com/vsme/chinese-days) 1.5.9 | MIT | esbuild 打包 25 KB（全局 `NexHolidays`）。LICENSE 正文为 MIT（© 2024 Yawei sun）；提供法定节假日、调休与农历节气，库覆盖年份有限，工具对越界年份提示「库未覆盖」 |
| `nex-tokenizer.js` | [gpt-tokenizer](https://github.com/niieani/gpt-tokenizer) | 4.1.0 | MIT | esbuild 打包 4.1 MB（全局 `NexTokenizer`，点开「Token 用量估算」才取）。LICENSE 正文为 MIT（© 2023-2024 Bazyli Brzoska）。词表随包内联，首次使用无需再取数据；只做本地估算，不联网校准 |
| `wubi/wubi_wasm.js` + `wubi/wubi_wasm_bg.wasm` + `wubi/LICENSE-MIT` | [@goliapkg/wubi](https://github.com/goliajp/inputx) | 1.0.2 | MIT（上游 MIT OR Apache-2.0，取 MIT） | 3.0 MB WASM，内嵌 135,822 条五笔86 词条（字根/简码/词组/自动拆字）。两份 LICENSE 正文均随包；这里按 MIT 分发并保留 `LICENSE-MIT`。用于「五笔编码查询」 |
| `transformers/transformers.min.js` + `transformers/LICENSE` | [@xenova/transformers](https://github.com/xenova/transformers.js) | 2.17.2 | Apache-2.0 | 0.9 MB ESM（动态 `import()`，只在「本地语义检索」首次运行时取）；LICENSE 正文为 Apache-2.0。模型与 wasm 全部同源 `/vendor` 加载，`allowRemoteModels=false`，运行时不访问 HuggingFace |
| `onnx/ort-wasm-simd.wasm` + `onnx/ort-wasm-simd-threaded.wasm` | [ONNX Runtime](https://github.com/microsoft/onnxruntime)（onnxruntime-web，随 transformers.js 分发） | 随 @xenova/transformers 2.17.2 | MIT | 各约 10 MB；上游 `LICENSE` 正文为 MIT（© Microsoft Corporation）。单线程与多线程两份都放，`numThreads=1` 时走 simd 版，避免 SharedArrayBuffer/COOP 要求 |
| `figlet/figlet.mjs` + `figlet/fonts/*.flf` | [figlet](https://github.com/patorjk/figlet.js) | 1.9.4 | MIT | 36 KB 浏览器 ESM + 6 个字体（Standard / Big / Slant / Doom / Banner3-D / Small，合计约 104 KB）；`LICENSE.txt` 正文 MIT（© 2014-present Patrick Gillespie and other contributors）。字体文件头各自写明可修改/分发，随包保留在 `FONTS-NOTICE.txt`。只在「ASCII 艺术字」首次生成时 `import()`，同源加载 |
| `transformers3/transformers.min.js` | [@huggingface/transformers](https://github.com/huggingface/transformers.js) | 3.7.0 | Apache-2.0 | 0.87 MB ESM，为「AI 人像抠图」的 `background-removal` 管线单独保留的 v3 运行时（不替换 v2，避免影响既有工具）；`LICENSE` 正文 Apache-2.0。同源懒加载，`allowRemoteModels=false` |
| `onnx3/ort-wasm-simd-threaded.jsep.wasm` + `.mjs` | [ONNX Runtime](https://github.com/microsoft/onnxruntime) | 随 @huggingface/transformers 3.7.0 | MIT | 21.6 MB + 44 KB；`LICENSE` 正文 MIT（© Microsoft）。`numThreads=1`，普通静态站不需要 COOP/COEP；只在人像抠图工具首次运行时取 |
| `opencc/opencc-t2cn.js` | [opencc-js](https://github.com/nk2028/opencc-js) | 1.4.2 | MIT AND Apache-2.0 | 109 KB UMD（全局 `OpenCC`），只带 `t2cn` 繁体→简体词典；两种授权都在白名单内，`LICENSE` 与 `LICENSES/` 正文随包保留。ASR 中文结果转简体时按需加载 |
| `server: github.com/disintegration/imaging` | [imaging](https://github.com/disintegration/imaging) | 1.6.2 | MIT | Go 服务端 Lanczos 放大 + 锐化（`internal/modules/portalimg`）；LICENSE 正文 MIT（© 2012 Grigory Dryapak）。`golang.org/x/image` 由 20190802 升到 20191009（BSD-3，白名单内）作为它的间接依赖；只用于服务端图片处理，不进前端首屏 |

## 二c、端侧模型（不联网，同源 `/vendor/models/`）

| 目录 | 模型 | 授权 | 用途与核实 |
|---|---|---|---|
| `models/bge-small-zh-v1.5/` | [BAAI/bge-small-zh-v1.5](https://huggingface.co/BAAI/bge-small-zh-v1.5)（Transformers.js 量化版 [Xenova/bge-small-zh-v1.5](https://huggingface.co/Xenova/bge-small-zh-v1.5)） | MIT | 24.0 MB `model_quantized.onnx` + 0.44 MB tokenizer + config；512 维中文句向量。上游模型卡与 FlagEmbedding 仓库 LICENSE 正文均为 MIT（© 2023 BAAI）；版权与 MIT 全文随目录放在 `MODEL-LICENSE.txt`。只在「本地语义检索」首次运行时懒加载，计算全在本机 |
| `models/whisper-tiny/` | [OpenAI Whisper tiny](https://huggingface.co/openai/whisper-tiny)（Transformers.js 量化版 [Xenova/whisper-tiny](https://huggingface.co/Xenova/whisper-tiny)） | 上游 MIT；转换仓库模型卡 apache-2.0（两者都在白名单） | 42 MB：encoder 10.1 MB + decoder_merged 30.7 MB（均为 quantized ONNX）+ tokenizer 2.5 MB + config/preprocessor/generation。来源与两份授权写在 `MODEL-LICENSE.txt`。只在「本地语音转文字」首次转写时同源加载 |
| `models/whisper-base/` | [OpenAI Whisper base](https://huggingface.co/openai/whisper-base)（Transformers.js 量化版 [Xenova/whisper-base](https://huggingface.co/Xenova/whisper-base)） | 上游 MIT；转换仓库模型卡 apache-2.0（两者都在白名单） | 77 MB：encoder 23.2 MB + decoder_merged 53.7 MB（quantized ONNX）+ tokenizer/config。用于「本地语音转文字」的 base 高音质选项；首次切换时同源加载 |
| `transformers3/transformers.min.js` | [@huggingface/transformers](https://github.com/huggingface/transformers.js) | 3.7.0 | Apache-2.0 | 864 KB ESM，端侧 AI 人像抠图管线；LICENSE 正文随包；只在「AI 人像抠图」首次加载 |
| `onnx3/ort-wasm-simd-threaded.jsep.wasm` +  | [ONNX Runtime](https://github.com/microsoft/onnxruntime) | 随 @huggingface/transformers 3.7.0 | MIT | 21.6 MB + 44 KB；numThreads=1；只在人像抠图工具首次运行时取 |
| `models/modnet/` | [ZHKKKe/MODNet](https://github.com/ZHKKKe/MODNet)（Transformers.js 版 [Xenova/modnet](https://huggingface.co/Xenova/modnet)） | Apache-2.0 | 25.9 MB `onnx/model.onnx` + config/preprocessor；人像/主体 alpha matting。上游仓库与转换模型卡 license 均为 Apache-2.0，全文与来源写在 `MODEL-LICENSE.txt`。只在「AI 人像抠图」首次运行时加载 |
| `models/opus-mt-mul-en/` | [Helsinki-NLP/opus-mt-mul-en](https://huggingface.co/Helsinki-NLP/opus-mt-mul-en)（ONNX 转换版 [Xenova/opus-mt-mul-en](https://huggingface.co/Xenova/opus-mt-mul-en)） | Apache-2.0（上游模型卡） | 113 MB：encoder 50 MB + decoder_merged 57 MB（quantized）+ tokenizer 5.8 MB；多语言→英文。转换版 README 明确 base_model 为 Helsinki-NLP/opus-mt-mul-en，按上游 Apache-2.0 口径；**不用 Helsinki-NLP/opus-mt-zh-en：其模型卡是 CC-BY-4.0，不在白名单**。只在「本地翻译」中→英方向首次运行时加载 |
| `models/opus-mt-en-zh/` | [Helsinki-NLP/opus-mt-en-zh](https://huggingface.co/Helsinki-NLP/opus-mt-en-zh)（ONNX 转换版 [Xenova/opus-mt-en-zh](https://huggingface.co/Xenova/opus-mt-en-zh)） | Apache-2.0 | 113 MB：encoder 50 MB + decoder_merged 57 MB（quantized）+ tokenizer 5.8 MB；英文→中文。上游模型卡 license: apache-2.0；只在「本地翻译」英→中方向首次运行时加载 |
| `paddleocr/nexocr.js` | [eSearch-OCR](https://github.com/xushengfeng/eSearch-OCR) | 8.5.2 | Apache-2.0 | 431 KB IIFE（esbuild 打包，含 onnxruntime-web 1.30 JS；`LICENSE-esearch-ocr.txt` 正文为 Apache-2.0）。浏览器里跑 PaddleOCR 前处理/后处理，不依赖 clipper-lib / OpenCV.js；只在「PaddleOCR 高精度 OCR」首次运行时加载 |
| `paddleocr/det.onnx` + `rec.onnx` + `dict.txt` | [PaddleOCR PP-OCRv5 mobile](https://github.com/PaddlePaddle/PaddleOCR)（eSearch-OCR 转换/打包） | Apache-2.0 | det 4.7 MB + rec 16.5 MB + 字典 74 KB；PaddleOCR 官方 PP-OCRv5 移动版模型，转换包来自 eSearch-OCR 4.0.0 release。只在本机识别，不上传图片 |
| `paddleocr/ort/ort-wasm-simd-threaded.jsep.wasm` + `.mjs` | [ONNX Runtime](https://github.com/microsoft/onnxruntime) | 1.30.0 | MIT | 28 MB + 46 KB；`numThreads=1`，普通静态站无 COOP/COEP 时用 ArrayBuffer 兜底 SharedArrayBuffer；只在 PaddleOCR 工具首次运行时加载 |
| `models/u2netp/u2netp.onnx` | [rembg](https://github.com/danielgatis/rembg) 发布的 U2Netp（上游 [U-2-Net](https://github.com/xuebinqin/U-2-Net)） | 上游 Apache-2.0；rembg 发布仓库 MIT | 4.4 MB 轻量显著目标分割模型；rembg v0.0.0 release。用于「AI 通用抠图」，与 MODNet 人像抠图互补；只在首次运行时同源加载 |
| — 排除 | `@paddleocr/paddleocr-js` | 0.4.2 | **未采用** | 功能可用（已实测），但它依赖 `clipper-lib`（**BSL-1.0**，不在 MIT/Apache-2.0/BSD/ISC/CC0 白名单），且包内没有 LICENSE 正文；按项目纪律不随包分发，改用 eSearch-OCR（Apache-2.0）+ PP-OCRv5 ONNX |

