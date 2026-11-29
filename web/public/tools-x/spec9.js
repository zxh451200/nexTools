/* NexTools 门户 · 分组「设计尺寸速查」（spec9）
 * 对应 TOOLS.md ⑭「设计尺寸速查 | 内置数据」，此前没有入口。
 * 全部内置数据 + 本地计算：不联网、不引第三方库、不动态加载任何外部脚本。
 * 数据纪律：表里只存平台/标准给的原值（mm 或 px），px 与 mm 一律按 px = mm ÷ 25.4 × dpi 现场算，
 * 绝不把换算结果写进表；每条自带「已核对（出处 + 日期）」或「未经核对」，出处全来自 2026-10-19 的公开检索。 */
(function () {
  var H = (window.__nexH || {});
  if (!H.def) return;

  var CATS = [
    ['all', '全部分类'], ['print', '打印与像素'], ['web', '网页与触控'], ['icon', '应用与图标'],
    ['social', '社交媒体图'], ['ecom', '电商与广告']
  ];
  var TODAY = '2026-10-19';

  // 条目：[名称, 分类码, 宽, 高, 单位, 关联DPI(0=不适用), 用途, 检索别名, 核对状态(1已核对/0未经核对), 出处]
  // 约定：单位 'txt' 时「宽」存的是文字描述（行高、断点组这类没有单一数值的条目）；高为 0 表示只给了单边值。
  var RAW = [
    // ① 打印与像素（存 mm，px 全部现算）
    ['A4', 'print', 210, 297, 'mm', 300, '文档正文、合同、说明书的默认幅面', 'a4 a4纸 iso a4 210x297 打印纸 文稿 .paper', 1, 'ISO 216 通行幅面；' + TODAY + ' 与 printtiler.app《A4 Size in Pixels》、snaptosize.com《A4 at 300 DPI》、pixartprinting.co.uk 三处口径一致'],
    ['A3', 'print', 297, 420, 'mm', 150, '小海报、图纸、画册跨页样稿', 'a3 297x420 iso 大幅面', 1, 'ISO 216 通行幅面；' + TODAY + ' 检索到 snaptosize.com / a4-size.com 的 300 dpi 表同源（px 由本站现算，未采信表内数值）'],
    ['A2', 'print', 420, 594, 'mm', 150, '海报、展架喷绘小样', 'a2 iso 420x594', 1, 'ISO 216：由 A3 对折推导（本站按定义算），' + TODAY + ' 与检索到的 ISO 幅面表一致'],
    ['A5', 'print', 148, 210, 'mm', 300, '手册、传单、随文单据', 'a5 iso 148x210', 1, 'ISO 216：由 A4 对折推导，' + TODAY],
    ['A6', 'print', 105, 148, 'mm', 300, '明信片、小票、吊牌', 'a6 iso 105x148 明信片', 1, 'ISO 216：由 A5 对折推导，' + TODAY],
    ['US Letter', 'print', 215.9, 279.4, 'mm', 300, '北美办公纸（8.5×11 in），A4 的常见错位替代', 'letter us letter 8.5x11 信纸 北美', 1, 'ANSI/常用品规；' + TODAY + ' 与 bluesummitsupplies.com、brokencartons.com 纸型表一致（215.9×279.4 mm）'],
    ['US Legal', 'print', 215.9, 355.6, 'mm', 300, '北美法律与合同长页（8.5×14 in）', 'legal 8.5x14 北美法律纸', 1, 'brokencartons.com 纸型表，' + TODAY + '（8.5×14 in = 215.9×355.6 mm）'],
    ['Tabloid / ANSI B', 'print', 279.4, 431.8, 'mm', 150, '北美小海报、表格大页（11×17 in）', 'tabloid ansi b 11x17 海报', 1, 'brokencartons.com 纸型表，' + TODAY],
    ['名片（英欧成品）', 'print', 85, 55, 'mm', 300, '英/欧名片裁切后尺寸', '名片 card business 85x55', 1, 'discoverprint.co.uk《Business Card Size Guide UK》：85×55 mm 成品 + 3 mm 出血 + 300 dpi CMYK，' + TODAY + ' 复检'],
    ['名片（英欧含出血）', 'print', 91, 61, 'mm', 300, '上机文件尺寸（成品四周各加 3 mm 出血）', '名片 出血 bleed 91x61', 1, 'tradeprint.co.uk 帮助文档：55×85 mm + 3 mm 出血 = 61×91 mm、CMYK 300 dpi、文字离边 3 mm，' + TODAY],
    ['名片（部分厂商成品）', 'print', 90, 55, 'mm', 300, '按 90×55 mm 裁切的厂商规格', '名片 90x55', 1, 'wsprint.co.nz 上传规范：Final size 90×55 mm，300 dpi，' + TODAY],
    ['名片（该厂商含出血）', 'print', 96, 61, 'mm', 300, '同一厂商的出血口径（每边 3 mm）', '名片 出血 96x61', 1, 'wsprint.co.nz：90×55 + 每边 3 mm = 96×61 mm，' + TODAY],
    ['名片（国内常见成品）', 'print', 90, 54, 'mm', 300, '国内印厂最常用的名片成品尺寸', '名片 90x54 国内', 0, '未经核对（行业通行值，本次未取到印厂规范原文；以你的印厂工艺单为准）'],
    ['3 寸照片', 'print', 89, 60, 'mm', 300, '常见快照/证件放大档', '3寸 照片 89x60', 0, '未经核对（通行值，本次未核对相馆口径）'],
    ['5 寸照片', 'print', 127, 89, 'mm', 300, '5R 以下常见冲印幅面', '5寸 照片 127x89', 0, '未经核对（通行值）'],

    // ② 网页与触控
    ['断点 sm', 'web', 640, 0, 'px', 0, 'Tailwind 默认 min-width 断点（手机横屏起步）', '断点 breakpoint sm 640 tailwind 响应式', 1, 'tailwindcss.com《Responsive design》+ sizzy.co《Tailwind CSS Responsive Breakpoints Explained》（2026-06-15）：sm=640，' + TODAY + ' 复检'],
    ['断点 md', 'web', 768, 0, 'px', 0, '平板档断点（Tailwind 与 Bootstrap 都取 768）', '断点 breakpoint md 768 tablet tailwind bootstrap', 1, '同上；webhelpagency.com《Responsive Breakpoints》（2026-08-12）指出两套体系共用 768 作为平板档，' + TODAY],
    ['断点 lg', 'web', 1024, 0, 'px', 0, '小桌面/横屏平板档', '断点 breakpoint lg 1024 desktop', 1, 'tailwindcss.com / sizzy.co（xl 之前的 lg=1024），' + TODAY],
    ['断点 xl', 'web', 1280, 0, 'px', 0, '主流桌面宽度档', '断点 breakpoint xl 1280', 1, 'tailwindcss.com / sizzy.co（xl=1280），' + TODAY],
    ['断点 2xl', 'web', 1536, 0, 'px', 0, '大屏桌面档', '断点 breakpoint 2xl 1536', 1, 'tailwindcss.com / sizzy.co（2xl=1536），' + TODAY],
    ['Bootstrap 5 断点组', 'web', '576 / 768 / 992 / 1200 / 1400 px', 0, 'txt', 0, '栅格容器切换宽度（与 Tailwind 只差首档）', 'bootstrap 断点 breakpoint 576 992 1400 栅格', 0, '未经核对（本次检索只逐字确认到「两套都用 768」，其余档位请以 getbootstrap.com 当前文档为准）'],
    ['正文基准字号', 'web', '16 px（=1 rem）', 0, 'txt', 0, '浏览器默认字号，正文起点', '字号 font-size 16px rem 基准', 0, '未经核对（通行常识，本次未核对规范原文）'],
    ['正文行高基线', 'web', '1.4–1.6 倍字号', 0, 'txt', 0, '中英混排正文的舒适行距区间', '行高 line-height 行距 1.5', 0, '未经核对（排版经验值，非规范条目）'],
    ['正文行长', 'web', '45–75 字符/行（约 66 最佳）', 0, 'txt', 0, '可读性列宽约束，决定容器最大宽度', '行长 行宽 可读性 66 字符 measure', 0, '未经核对（西文排版通行经验值，本次未取到 WCAG 原文）'],
    ['触控目标 iOS', 'web', 44, 44, 'pt', 0, 'Apple 建议的最小可点区域（点，不是 px）', '触控 touch target 44 pt ios 苹果 按钮', 1, 'appetiteui.com《Touch target size》（2026-10-08）：iOS 44×44 pt，' + TODAY + ' 复检'],
    ['触控目标 Android', 'web', 48, 48, 'dp', 0, 'Material 建议的最小可点区域（dp，不是 px）', '触控 touch target 48 dp android material', 1, 'appetiteui.com（2026-10-08）：Android 48×48 dp，' + TODAY + ' 复检'],
    ['WCAG 2.2 目标最小（AA）', 'web', 24, 24, 'px', 0, 'SC 2.5.8：指针目标至少 24×24 CSS 像素（有间距等例外）', 'wcag 2.5.8 target size 24 无障碍 触控 合规', 1, 'w3.org《Understanding SC 2.5.8 Target Size (Minimum)》，' + TODAY + '（原文：at least 24 by 24 CSS pixels）'],
    ['本项目纪律：触控区 ≥44 px', 'web', 44, 44, 'px', 0, '本站二开规范：移动优先，触控区域不小于 44 px', '本项目 纪律 44 触控 移动优先 agents', 1, '本项目 AGENTS.md 前端第 4 节（本站自己的规范，不是外部标准），核对日期 ' + TODAY],
    ['全高清 16:9', 'web', 1920, 1080, 'px', 0, '演示文稿、视频、横版封面基线', '1920x1080 fhd 全高清 1080p 16:9 投屏', 0, '未经核对（常识值；本条目存在的意义是给 1920x1080 这类「宽x高」反查一个落点）'],

    // ③ 应用与网页图标
    ['App Store 营销图标', 'icon', 1024, 1024, 'px', 0, 'iOS 素材目录唯一要交付的大图，系统自行缩放', 'ios 图标 app icon 1024 marketing 营销 苹果', 1, 'developer.apple.com HIG「App icons」（' + TODAY + ' 检索摘要）与 wishkit.io《App Icon Sizes》（2026-10-08）一致：1024×1024、由系统缩放'],
    ['iOS 图标最小可辨识档', 'icon', 29, 29, 'px', 0, '设计校验基准：小到此档仍可认出图形', 'ios 29 spotlight 设置 图标 最小', 1, 'twinr.dev《Apple App Icon Guidelines》（2025-05-20）：最小 29×29、最大 1024×1024，' + TODAY + ' 检索到；具体 pt/倍率档位表未逐条核对'],
    ['iOS 缩放档位族', 'icon', '1024 交付 → 180 / 152 / 120 / 58 / 29（pt×倍率后的 px）', 0, 'txt', 0, 'iPhone/iPad/设置/Spotlight 的历史切图族', 'ios 图标 180 152 120 58 29 切图 @2x @3x', 0, '未经核对（HIG 尺寸表页需要 JS 渲染，本次没取到原文；单文件 1024 交付已是当前主流做法）'],
    ['Android 自适应图标画布', 'icon', 108, 108, 'dp', 0, '前景/背景图层画布，会被启动器蒙版裁切', 'android adaptive 108 dp 自适应 图标 蒙版', 1, 'appicongenerator.org、nasrtech.dev《Android App Icon Sizes》（2026-08-17）、medium Google Design：108 dp 图层，' + TODAY + ' 三处一致'],
    ['Android 自适应安全区', 'icon', 66, 66, 'dp', 0, '主体图形必须留在中央 66 dp 内（蒙版最大裁到 72 dp）', 'android 66 dp 安全区 safe zone 自适应 图标', 1, 'appicongenerator.org（central 66 dp）+ nasrtech.dev（108dp / 66dp safe zone）+ Google Design（masked to max 72dp），' + TODAY],
    ['Android legacy 图标', 'icon', 48, 48, 'dp', 0, '旧版 mipmap 位图基准（mdpi 48 px，逐级 ×1.5/2/3/4）', 'android legacy 48 dp mipmap 图标', 1, 'appicongenerator.org：Legacy bitmaps use a 48 dp，' + TODAY + '（各密度 px 档未逐条核对）'],
    ['Google Play 应用图标', 'icon', 512, 512, 'px', 0, '商店详情页 High Resolution 图标', 'play 商店 512 图标 google 高清', 1, 'nasrtech.dev（The Play Store icon is 512x512）、appicongenerator.org，' + TODAY],
    ['Android 通知小图标', 'icon', 24, 24, 'dp', 0, '状态栏单色图标基准尺寸', 'android 通知 notification 24 dp 图标 状态栏', 0, '未经核对（Google Play 图标与自适应尺寸本次核到，通知档未取到原文）'],
    ['favicon 16', 'icon', 16, 16, 'px', 0, '标签页/书签最老的小图', 'favicon 16 ico 标签页', 1, 'favicontools.com《Favicon Sizes》+ cthedot.de/icongen（favicon.ico 16×16），' + TODAY],
    ['favicon 32', 'icon', 32, 32, 'px', 0, '现代浏览器标签页与地址栏首选 PNG', 'favicon 32 png 标签页', 1, 'favicontools.com（16 与 32 PNG for browser tabs and bookmarks）、static.app，' + TODAY],
    ['Windows 快捷方式图标', 'icon', 48, 48, 'px', 0, 'Windows 桌面/任务栏缩放档', 'windows 48 ico 快捷方式', 1, 'static.app Favicon Generator 说明：48×48 for Windows shortcuts，' + TODAY],
    ['apple-touch-icon', 'icon', 180, 180, 'px', 0, 'iOS「添加到主屏幕」用的图标', 'apple touch icon 180 ios 主屏幕', 1, 'favicontools.com + cthedot.de/icongen + static.app：180×180，' + TODAY + '（三处一致）'],
    ['PWA manifest 192', 'icon', 192, 192, 'px', 0, 'Android 主屏幕安装图（manifest icons 必填档）', 'pwa manifest 192 图标 android 安装', 1, 'favicontools.com（192×192 plus 512×512 PNG）+ cthedot.de/icongen（含 maskable 同尺寸），' + TODAY],
    ['PWA manifest 512', 'icon', 512, 512, 'px', 0, '启动屏与商店图（建议同时给 maskable 版）', 'pwa manifest 512 maskable splash 图标', 1, 'favicontools.com + cthedot.de/icongen：512×512 + maskable，' + TODAY],

    // ④ 社交媒体图
    ['Instagram 方形帖', 'social', 1080, 1080, 'px', 0, '信息流 1:1 帖图', 'instagram ins 1080 方形 帖图 信息流', 1, 'buffer.com《Social Media Image Sizes in 2026》：Square posts 1080×1080（FB/IG/X），' + TODAY + ' 复检'],
    ['Instagram 竖版帖', 'social', 1080, 1350, 'px', 0, '信息流 4:5 帖图（占屏更大的推荐档）', 'instagram 1080x1350 4:5 竖版 帖图', 1, 'sproutsocial.com《2026 Social Media Image Sizes Guide》、we.inc（2026-09-19）：feed posts 1080×1350，' + TODAY],
    ['Instagram Story / Reels', 'social', 1080, 1920, 'px', 0, '9:16 满屏故事与短视频；安全区 1080×1610', 'story reels 1080x1920 9:16 快拍 故事 安全区 1610', 1, 'blog.hootsuite.com《Social media image sizes》（2026-10-01）：1080×1920，safe area 1080×1610，' + TODAY],
    ['Instagram 头像', 'social', 320, 320, 'px', 0, '账号头像（显示远小于此，上传按 320 出）', 'instagram 头像 profile 320', 0, '未经核对（第三方长期流传值，本次检索摘要未逐字确认）'],
    ['Facebook 头像', 'social', 180, 180, 'px', 0, '公共主页/个人头像上传推荐档', 'facebook 头像 profile 180', 1, 'socialbee.com《Social Media Image Sizes & Ad Sizes Cheat Sheet 2026》（2026-10-07）：推荐 180×180，移动端显示约 128，' + TODAY],
    ['Facebook 封面', 'social', 820, 312, 'px', 0, '主页封面图（设备裁切差异大）', 'facebook 封面 cover 820 312', 1, '第三方汇总（FalconIO 尺寸贴、socialbee）：Cover 820×312，' + TODAY + '；来源为汇总而非 Meta 官方页，留 1.5~2 倍高度余量'],
    ['Facebook 帖图', 'social', 1080, 1350, 'px', 0, '信息流 4:5；横版常见 1200×630', 'facebook 帖图 1080x1350 1200x630 信息流', 1, 'buffer.com / we.inc（4:5 1080×1350）+ batchset.com（Facebook posts 1200×630），' + TODAY],
    ['X（Twitter）头像', 'social', 400, 400, 'px', 0, '推荐上传尺寸，上限 2 MB', 'twitter x 头像 profile 400', 1, 'snap.je《Social Media Image Sizes 2026》：400×400 px、≤2 MB、JPG/PNG，' + TODAY],
    ['X（Twitter）头图', 'social', 1500, 500, 'px', 0, '个人主页横幅（不同客户端裁切明显）', 'twitter x banner 头图 1500 500', 1, '第三方汇总（FalconIO 尺寸贴）：1500×500，' + TODAY + '；非官方页原文，改版频繁请复核'],
    ['X（Twitter）帖图', 'social', 1600, 900, 'px', 0, '信息流 16:9 推荐档', 'twitter x 帖图 1600x900 16:9', 1, 'we.inc《Social Media Image Sizes, 2026 Guide》（2026-09-19）、batchset.com：X 1600×900（16:9），' + TODAY],
    ['LinkedIn 头像', 'social', 400, 400, 'px', 0, '个人/公司主页头像推荐档', 'linkedin 头像 profile 400', 1, 'blog.hootsuite.com（2026-10-01）：LinkedIn profile photo 400×400 px or larger，' + TODAY],
    ['LinkedIn 背景图', 'social', 1584, 396, 'px', 0, '个人主页 cover banner', 'linkedin banner 背景 1584 396 cover', 1, 'tilda.education《Social Media Image Size Guide 2026》：Background 1584×396，' + TODAY + '（第三方汇总，未取到 LinkedIn 官方页）'],
    ['LinkedIn 帖图', 'social', 1200, 627, 'px', 0, '链接分享卡片的常见口径（另一来源给 1920×1080）', 'linkedin 帖图 1200x627 1920x1080 分享卡片', 1, 'we.inc / batchset.com：LinkedIn 1200×627；tilda.education 同条目写 1920×1080 —— ' + TODAY + ' 实测两个来源冲突，按投放后台为准'],
    ['YouTube 缩略图', 'social', 1280, 720, 'px', 0, '16:9 封面，最小宽 640 px、文件 ≤2 MB', 'youtube 封面 缩略图 thumbnail 1280x720 16:9', 1, 'thumbmagic.co / krumzi.com / snappa.com（2026）：1280×720、min width 640、<2 MB、JPG/PNG/GIF，' + TODAY + ' 三处一致'],
    ['微信公众号 首图', 'social', 900, 383, 'px', 0, '会话列表大图，比例 2.35:1', '微信 公众号 封面 首图 900 383 2.35', 1, 'canva.cn《微信公众号尺寸》、yiban.io（2025-10-23 称规范未调整）、pictech.cc（2026-04-11）：900×383 / 2.35:1，' + TODAY],
    ['微信公众号 次图', 'social', 200, 200, 'px', 0, '次条 1:1 小图（建议同比例放大到 500 出图）', '微信 公众号 次图 小图 200 1:1', 1, 'canva.cn（200×200）+ yiban.io（次条 200×200）+ gaoding.com（建议 500×500 更清晰），' + TODAY],
    ['微信公众号 头像', 'social', 240, 240, 'px', 0, '公众号头像上传尺寸', '微信 公众号 头像 240', 1, 'canva.cn《微信公众号尺寸》：头像 240×240，' + TODAY + '（另需注意最小边长要求）'],
    ['小红书 竖版笔记图', 'social', 1080, 1440, 'px', 0, '3:4 笔记首图', '小红书 笔记 封面 1080x1440 3:4', 0, '未经核对（运营通行值，本次未取到平台后台规范原文）'],
    ['抖音/快手 竖版封面', 'social', 1080, 1920, 'px', 0, '9:16 竖屏封面与视频基准', '抖音 快手 竖版 封面 1080x1920 9:16', 0, '未经核对（与 IG Story 同比例，但平台裁切与安全区未核对）'],

    // ⑤ 电商与广告
    ['淘宝/天猫 主图', 'ecom', 800, 800, 'px', 0, '1:1 商品主图基线（部分类目下限 700×700）', '淘宝 天猫 主图 800 商品图 1:1', 1, 'biaojixia.com《淘宝/天猫主图尺寸与图片规范（2026）》、focalflow.app（2026-04-03）、gemhues.com（2026-06-19）：800×800，' + TODAY + ' 三处一致'],
    ['淘宝/天猫 放大镜主图', 'ecom', 1000, 1000, 'px', 0, '想要 PC 端放大/高清效果时的推荐起步档', '淘宝 放大镜 高清 1000 主图', 1, 'biaojixia.com：想要放大镜/高清建议 1000×1000 及以上，' + TODAY],
    ['淘宝/天猫 部分类目推荐图', 'ecom', 1440, 1440, 'px', 0, '某些类目被推荐的高清档', '淘宝 类目 1440 高清 主图', 1, 'biaojixia.com：部分类目推荐 1440×1440 px，' + TODAY + '（类目清单会变，以后台实时要求为准）'],
    ['淘宝/天猫 白底图', 'ecom', 800, 800, 'px', 0, '纯白底商品图（常被要求放在第 5 张）', '淘宝 白底图 800 第五张', 1, 'focalflow.app（白底图 800×800 纯白背景）+ biaojixia.com（最多 5 张主图，第 5 张建议纯白底），' + TODAY],
    ['淘宝 详情页宽度', 'ecom', 750, 0, 'px', 0, '无线详情长图的单边宽度（高度不限、分页拼接）', '淘宝 详情 详情页 750 长图', 1, 'focalflow.app（详情页 750×不限）+ csdn 旧文（PC 端首页宽 950、全屏通栏 1920），' + TODAY + '；后者为 2018 年帖，只作历史参考'],
    ['拼多多 主图', 'ecom', 750, 750, 'px', 0, '1:1 主图（800×800 更稳妥）', '拼多多 主图 750 800', 1, 'gemhues.com《电商图片尺寸全平台对照表》（2026-06-19）：750×750（800×800 更稳），' + TODAY],
    ['京东 主图', 'ecom', 800, 800, 'px', 0, '1:1 商品主图（平台已公告放宽尺寸与数量上限）', '京东 主图 800 商品图', 1, 'gemhues.com（2026-06-19）：京东 800×800；京东麦头条公告：主图尺寸/数量放宽（具体上限以后台为准），' + TODAY],
    ['IAB 手机横幅', 'ecom', 320, 50, 'px', 0, 'Smartphone Banner 固定尺寸位', 'iab 广告 320x50 banner 移动 横幅', 1, 'iab.com《IAB New Ad Portfolio — Fixed Size Ad Specifications》：Smartphone Banner 300×50 或 320×50，' + TODAY],
    ['IAB 顶部横幅', 'ecom', 728, 90, 'px', 0, 'Leaderboard，桌面页首通用位', 'iab 728x90 leaderboard 横幅 顶部', 1, 'iab.com 固定尺寸规范 PDF：Leaderboard 728×90，' + TODAY + '（同页给出 2× 双密度交付口径）'],
    ['IAB 超宽横幅', 'ecom', 970, 90, 'px', 0, 'Super Leaderboard / Pushdown', 'iab 970x90 super leaderboard 广告', 1, 'iab.com 固定尺寸规范 PDF：Super Leaderboard/Pushdown 970×90，' + TODAY],
    ['IAB 中方阵', 'ecom', 300, 250, 'px', 0, 'Medium Rectangle，覆盖率最高的内容内广告位', 'iab 300x250 medium rectangle 方块 广告', 1, 'playwire.com《Standard IAB Ad Unit》+ bannersnack.com（300×250 universal），' + TODAY],
    ['IAB 摩天轮', 'ecom', 160, 600, 'px', 0, 'Wide Skyscraper，侧栏竖幅位', 'iab 160x600 skyscraper 摩天轮 侧栏', 1, 'playwire.com + digitaland.tv《IAB Standard Banner Sizes 2026》：160×600，' + TODAY],
    ['IAB 半页', 'ecom', 300, 600, 'px', 0, 'Half Page，内容右侧高位大单位', 'iab 300x600 half page 半页', 1, 'playwire.com 可投放尺寸清单：300×600，' + TODAY],
    ['IAB 大横幅', 'ecom', 970, 250, 'px', 0, 'Billboard，页首超大单位', 'iab 970x250 billboard 大横幅', 1, 'playwire.com 清单：970×250，' + TODAY],
    ['IAB 竖版长条', 'ecom', 300, 1050, 'px', 0, 'Portrait，桌面竖屏大位', 'iab 300x1050 portrait 竖版', 1, 'iab.com 固定尺寸规范 PDF：Portrait 300×1050，' + TODAY],
    ['展示广告出图密度', 'ecom', '固定尺寸按 2× 双密度出图（IAB 例：728×90 按 728×90×4 计像素）', 0, 'txt', 0, '给高清屏留余量的官方口径之一', 'iab 2x 双密度 double density 切图 余量', 1, 'iab.com《Flexible and LEAN Ads》PDF：Sizes for fixed size ad units are calculated based on double density (2x)，' + TODAY],
    ['电商首焦 Banner', 'ecom', 1920, 600, 'px', 0, '店铺首页焦点图常见横版（各店模板差异大）', '电商 首焦 banner 1920x600 首页', 0, '未经核对（模板值随店铺装修版本变化，请以商家后台模板为准）']
  ];

  function mk(r) {
    return { n: r[0], c: r[1], w: r[2], h: r[3], u: r[4], dpi: r[5], use: r[6], al: r[7], v: r[8], src: r[9] };
  }
  var TBL = RAW.map(mk);
  var VER = (function () { var k = 0; for (var i = 0; i < TBL.length; i++) if (TBL[i].v) k++; return k })();

  function catName(code) {
    for (var i = 0; i < CATS.length; i++) if (CATS[i][0] === code) return CATS[i][1];
    return code;
  }

  // ---- 换算：唯一口径 px = mm ÷ 25.4 × dpi ----
  var MM_PER_IN = 25.4;
  function mm2px(mm, dpi) { return mm / MM_PER_IN * dpi }
  function px2mm(px, dpi) { return px / dpi * MM_PER_IN }
  function d1(x) {
    var v = Number(x);
    if (!isFinite(v)) return '—';
    return (Math.round(v * 10) / 10).toFixed(1);
  }
  // 各逻辑单位自己的物理长度基线：pt = 1/72 in（PostScript），dp = 1/160 in（Android mdpi 基准）
  var UNIT_IN = { mm: 1 / MM_PER_IN, in: 1, pt: 1 / 72, dp: 1 / 160 };
  function unitToMm(v, u) { return UNIT_IN[u] ? v * UNIT_IN[u] * MM_PER_IN : NaN }

  // ---- 显示宽度对齐（中文/全角按 2 列）----
  function dw(s) {
    var str = String(s), n = 0;
    for (var i = 0; i < str.length; i++) {
      var c = str.charCodeAt(i);
      var wide = (c >= 0x1100 && c <= 0x115f) || (c >= 0x2e80 && c <= 0x303e) || (c >= 0x3041 && c <= 0x33ff) ||
        (c >= 0x3400 && c <= 0x4dbf) || (c >= 0x4e00 && c <= 0x9fff) || (c >= 0xac00 && c <= 0xd7a3) ||
        (c >= 0xf900 && c <= 0xfaff) || (c >= 0xfe30 && c <= 0xfe6f) || (c >= 0xff00 && c <= 0xff60) || (c >= 0xffe0 && c <= 0xffe6);
      n += wide ? 2 : 1;
    }
    return n;
  }
  function pad(s, n) { s = String(s); var k = n - dw(s); while (k > 0) { s += ' '; k-- } return s }
  function grid(head, rows) {
    var widths = [], i, j;
    for (j = 0; j < head.length; j++) widths[j] = dw(head[j]);
    for (i = 0; i < rows.length; i++) for (j = 0; j < rows[i].length && j < widths.length; j++) widths[j] = Math.max(widths[j], dw(rows[i][j]));
    var out = [], line1 = '', line2 = '';
    for (j = 0; j < widths.length; j++) { line1 += pad(head[j], widths[j] + (j === widths.length - 1 ? 0 : 2)); }
    for (j = 0; j < widths.length; j++) { for (i = 0; i < widths[j]; i++) line2 += '─'; line2 += j < widths.length - 1 ? '──' : ''; }
    out.push(line1); out.push(line2);
    for (i = 0; i < rows.length; i++) {
      var s = '';
      for (j = 0; j < widths.length; j++) s += pad(rows[i][j] == null ? '' : rows[i][j], widths[j] + (j === widths.length - 1 ? 0 : 2));
      out.push(s.replace(/\s+$/, ''));
    }
    return out.join('\n');
  }

  // ---- 查询解析 ----
  function num(v) { var x = parseFloat(String(v).replace(/,/g, '')); return isFinite(x) ? x : NaN }
  function parseDims(s) {
    var m = /^(\d+(?:\.\d+)?)[\s]*[x×*/][\s]*(\d+(?:\.\d+)?)(?:[\s]*(mm|cm|in|inch|px|毫米|厘米|英寸))?$/.exec(String(s).trim().toLowerCase().replace(/／/g, '/'));
    if (!m) return null;
    var u = m[3] || 'mm';
    u = u === '厘米' ? 'cm' : u === '毫米' ? 'mm' : u === '英寸' ? 'in' : u === 'inch' ? 'in' : u;
    var k = u === 'cm' ? 10 : 1;
    return { w: num(m[1]) * k, h: num(m[2]) * k, unit: u === 'cm' ? 'mm' : u };
  }
  function hay(e) { return (e.n + ' ' + (e.al || '') + ' ' + e.use + ' ' + catName(e.c)).toLowerCase() }
  function textHit(e, q) {
    var toks = String(q).toLowerCase().split(/[\s,，、;；|]+/), i, t, alt;
    for (i = 0; i < toks.length; i++) {
      t = toks[i];
      if (!t) continue;
      alt = t.replace(/(纸|尺寸|大小|像素|毫米|图片|图)$/, '');
      if (hay(e).indexOf(t) >= 0 || (alt.length >= 2 && hay(e).indexOf(alt) >= 0)) return true;
      // 反向前缀：用户写「A4 纸」也要命中条目名「A4」
      if (t.length >= 2 && e.n.toLowerCase().indexOf(t) === 0) return true;
    }
    return false;
  }
  function dimsOf(e) {
    if (e.u === 'txt' || !num(e.w)) return null;
    // px 条目没有物理长度（要的是 dpi），只带 pW/pH；mm/in/pt/dp 条目换成物理 mm
    if (e.u === 'px') return { mW: NaN, mH: 0, pW: num(e.w), pH: num(e.h) || 0 };
    var mW = unitToMm(num(e.w), e.u);
    if (!isFinite(mW)) return null;
    return { mW: mW, mH: num(e.h) ? unitToMm(num(e.h), e.u) : 0, pW: 0, pH: 0 };
  }
  function whHit(e, W, Hh, dpi) {
    var d = dimsOf(e);
    if (!d) return false;
    var near = function (a, b) { return a > 0 && b > 0 && Math.abs(a - b) <= Math.max(0.02, b * 0.004) };
    // 同单位直比（mm 条反查 210x297、px 条反查 1920x1080）
    if (e.u === 'px') {
      if (d.pH) return (near(d.pW, W) && near(d.pH, Hh)) || (near(d.pW, Hh) && near(d.pH, W));
      return near(d.pW, W) || near(d.pW, Hh);
    }
    var pw = mm2px(d.mW, dpi), ph = d.mH ? mm2px(d.mH, dpi) : 0;
    if (near(d.mW, W) && (near(d.mH, Hh) || !Hh)) return true;
    if (near(pw, W) && ((ph && near(ph, Hh)) || !Hh)) return true;
    return near(d.mW, Hh) && (near(d.mH, W) || !d.mH);
  }
  function numHit(e, n, dpi) {
    var d = dimsOf(e);
    if (!d) return false;
    var eq = function (a, b) { return a > 0 && Math.abs(a - b) <= Math.max(0.02, b * 0.004) };
    if (eq(num(e.w), n) || eq(num(e.h), n)) return true;
    if (e.u === 'mm' || e.u === 'in') return eq(mm2px(d.mW, dpi), n) || (d.mH ? eq(mm2px(d.mH, dpi), n) : false);
    return false;
  }

  // ---- 单元格文案 ----
  function sizeText(e) {
    if (e.u === 'txt') return String(e.w);
    if (!num(e.h)) return '单边 ' + e.w + ' ' + e.u;
    return e.w + '×' + e.h + ' ' + e.u;
  }
  function convText(e, dpi) {
    if (e.u === 'txt') return '—';
    var d = dimsOf(e);
    if (!d) return '—';
    var wv = num(e.w), hv = num(e.h);
    if (e.u === 'px') {
      // 屏幕尺寸给两件事：占多少像素面积、按当前 DPI 直接印出来是多大
      return hv ? d1(wv * hv / 1e6) + ' Mpx｜印 ' + d1(px2mm(wv, dpi)) + '×' + d1(px2mm(hv, dpi)) + ' mm'
        : '单边值｜印 ' + d1(px2mm(wv, dpi)) + ' mm';
    }
    // mm / in / pt / dp：先换成物理 mm，再按当前 DPI 出 px
    var t = d1(mm2px(d.mW, dpi)) + (d.mH ? '×' + d1(mm2px(d.mH, dpi)) : '') + ' px';
    if (e.u === 'pt' || e.u === 'dp') t += '（1 ' + e.u + ' = ' + d1(UNIT_IN[e.u] * MM_PER_IN) + ' mm）';
    return t;
  }
  function statusText(e) { return e.v ? '已核对' : '未经核对' }

  // ---- CSV（RFC 4180：所有单元加引号、内部双引号翻倍、行尾 CRLF）----
  function cell(v) { return '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"' }
  function csv(hits, dpi) {
    var head = ['分类', '名称', '尺寸', '单位', '关联DPI', '@' + dpi + 'dpi现算', '用途', '核对状态', '出处（含核对日期）'];
    var lines = [head.map(cell).join(',')];
    for (var i = 0; i < hits.length; i++) {
      var e = hits[i];
      lines.push([catName(e.c), e.n, sizeText(e), e.u, e.dpi || '', convText(e, dpi), e.use, statusText(e), e.src].map(cell).join(','));
    }
    return lines.join('\r\n') + '\r\n';
  }

  var CAND = ['A4', '名片', '1080x1920', '断点', '图标', '主图'];
  var PIT = [
    '· CSS px ≠ 设备像素：浏览器里写的是 CSS 像素，物理像素 = CSS 像素 × devicePixelRatio。',
    '  iOS 的 pt、Android 的 dp 又是另一套逻辑单位（pt/dp × 倍率 = px，@2x/@3x 说的就是这个倍率；mdpi 1、hdpi 1.5、xhdpi 2、xxhdpi 3、xxxhdpi 4）。',
    '  后果：1080×1920 物理像素的屏上，44 pt 的按钮只占约 1/3 屏宽——别把「设计稿 1x 尺寸」当成「切图尺寸」，导出时按目标倍率各出一份。',
    '· 打印的 mm 与出血：成品尺寸 ≠ 上机文件尺寸。出血每边 3 mm 是常见值（本次核到：85×55 → 91×61、90×55 → 96×61），文字再往里收 3 mm 安全区，色彩 CMYK、分辨率 300 dpi 是印厂通行要求——但刀版与出血量各家不同，务必以印刷厂工艺单为准。',
    '· 上传会被重压缩：按平台标称尺寸刚好出图最容易糊，建议留 1.5~2 倍余量再让平台缩（IAB 官方就把固定尺寸位按 2× 双密度计像素）。同时留意体积上限（YouTube 缩略图 2 MB、X 头像 2 MB）：大图留源文件，上传前自己压一遍比让平台压更可控。',
    '· 社媒尺寸改版频繁：本表就撞到口径冲突——LinkedIn 帖图两个 2026 年来源分别写 1200×627 与 1920×1080；京东公告过「主图尺寸/数量放宽」。别把这张表当长期规范，投放前用平台后台实时要求复核。'
  ];

  H.def('设计尺寸速查', '设计工具', '内置常见设计尺寸节选表，按 DPI 现算 px 并逐条标注出处', '▦', {
    title: '设计尺寸速查（内置节选表 + 实时换算）',
    // 控件 DOM 顺序：关键词(.tool-in) → 分类(select，走 sampleSel) → 毫米(.tool-num) → DPI(.tool-num)
    samples: ['A4', '210x297', '300'],
    sampleSel: ['print'],
    mount: function (el) {
      el.innerHTML = '<input class="tool-in" id="sp9-q" placeholder="关键词（名片/断点/主图）｜英文别名（a4、adaptive）｜宽x高（1920x1080）｜纯数字（1080）；留空出该分类全表" aria-label="尺寸关键词">'
        + '<div class="tool-bar"><label class="tool-lbl">分类 <select class="tool-sel" id="sp9-cat">'
        + CATS.map(function (c) { return '<option value="' + c[0] + '"' + (c[0] === 'all' ? ' selected' : '') + '>' + H.escHtml(c[1]) + '</option>' }).join('')
        + '</select></label>'
        + '<label class="tool-lbl">毫米 <input class="tool-num" id="sp9-mm" value="210x297" placeholder="210 或 210x297" style="width:120px" aria-label="毫米"></label>'
        + '<label class="tool-lbl">DPI <input class="tool-num" id="sp9-dpi" type="number" min="1" max="10000" step="1" value="300" aria-label="DPI"></label>'
        + '<button class="primary tool-run">查询</button><button class="tool-copy">复制结果</button><button class="tool-dl">下载 CSV</button></div>'
        + '<pre class="tool-out"></pre>'
        + '<div class="tool-bar" id="sp9-chips" style="display:none"></div>';

      var lastText = '', lastCsv = '';
      var chips = el.querySelector('#sp9-chips');

      function val(id) { var n = el.querySelector('#' + id); return n ? n.value : '' }
      function setChips(show) {
        if (!show) { chips.style.display = 'none'; chips.innerHTML = ''; return }
        chips.style.display = '';
        chips.innerHTML = '<span class="tool-lbl">换个词试试：</span>' + CAND.map(function (k, i) {
          return '<button type="button" data-k="' + i + '">' + H.escHtml(k) + '</button>'
        }).join('');
        var bs = chips.querySelectorAll('button');
        for (var i = 0; i < bs.length; i++) {
          bs[i].onclick = function () {
            var idx = parseInt(this.getAttribute('data-k'), 10) || 0;
            el.querySelector('#sp9-q').value = CAND[idx];
            el.querySelector('#sp9-q').focus();
            paint();
          };
        }
      }

      function render() {
        var q = String(val('sp9-q') || '').trim();
        var cat = val('sp9-cat') || 'all';
        var mmRaw = String(val('sp9-mm') || '').trim();
        var dpi = num(val('sp9-dpi'));
        if (!isFinite(dpi) || dpi <= 0 || dpi > 10000) throw new Error('DPI 要填 1–10000 的数字（例：300）。下一步：把 DPI 改回 300 再看一次。');

        var wh = parseDims(q);
        var plainNum = /^\d+(?:\.\d+)?$/.test(q) ? num(q) : NaN;
        var mode = !q ? '未给关键词（按分类列全量）' : wh ? '宽x高 反查用途（含 mm↔px 双向）' :
          isFinite(plainNum) ? '纯数字：按边长匹配（列出所有含该数值的条目）' : '关键词/中英别名 模糊匹配';

        var hits = [], i, e;
        for (i = 0; i < TBL.length; i++) {
          e = TBL[i];
          if (cat !== 'all' && e.c !== cat) continue;
          if (!q) hits.push(e);
          else if (wh) { if (whHit(e, wh.w, wh.h, dpi)) hits.push(e) }
          else if (isFinite(plainNum)) { if (numHit(e, plainNum, dpi)) hits.push(e) }
          else if (textHit(e, q)) hits.push(e);
        }

        var L = [];
        L.push('【① 查询口径】');
        L.push('关键词  : ' + (q || '（空，按分类列全量）'));
        L.push('查法    : ' + mode);
        L.push('分类    : ' + catName(cat) + '｜DPI 口径: ' + d1(dpi) + '（换算式 px = mm ÷ 25.4 × dpi，全部现算）');
        L.push('命中    : ' + hits.length + ' 条｜表规模: 节选 ' + TBL.length + ' 条（其中已核对 ' + VER + ' 条、未经核对 ' + (TBL.length - VER) + ' 条）');

        if (!hits.length) {
          L.push('', '✗ 没有命中任何条目。');
          L.push('下一步：去掉「宽x高」里的单位后缀、只留一个词，或点结果下方的候选词。');
          L.push('可点候选：' + CAND.join('　'));
          L.push('', '（当前分类「' + catName(cat) + '」共 ' + (function () { var k = 0; for (var j = 0; j < TBL.length; j++) if (cat === 'all' || TBL[j].c === cat) k++; return k })() + ' 条，把关键词清空就能看到它们。）');
        } else {
          var rows = [];
          for (i = 0; i < hits.length; i++) {
            e = hits[i];
            // 出处列只放简写（域名/页名），全文见结果末尾的「命中条目出处」与 CSV 最后一列
            var src = e.v ? String(e.src).split(/[（(]/)[0].replace(/[,;；]\s*$/, '') : '未经核对';
            if (dw(src) > 46) src = src.slice(0, 22) + '…';
            rows.push([e.n, sizeText(e), convText(e, dpi), e.use, statusText(e), src]);
          }
          L.push('', '【② 命中清单】（第 3 列：mm/pt/dp 条目给现算 px，px 条目给面积与按当前 DPI 印出的 mm；第 6 列是出处简写）');
          L.push(grid(['名称', '尺寸', '@' + d1(dpi) + 'dpi', '用途', '核对', '出处'], rows));
        }
        setChips(!hits.length);

        // ③ 按 DPI 现算
        L.push('', '【③ 按 DPI 现算】　公式：px = mm ÷ 25.4 × dpi　反向：mm = px ÷ dpi × 25.4（结果保留 1 位小数）');
        var dims = parseDims(mmRaw);
        var solo = dims ? NaN : (/^\d+(?:\.\d+)?$/.test(mmRaw) ? num(mmRaw) : NaN);
        if (!mmRaw) {
          L.push('· 毫米框是空的：填 210、210x297，或带单位 8.27x11.69in / 1080x1920px——三段结果会同时跟着变。');
        } else if (!dims && !isFinite(solo)) {
          L.push('· 「' + mmRaw + '」看不懂：只认单个数字（默认按 mm）或 宽x高（可带 mm / cm / in / px 后缀）。');
          L.push('  下一步：改成 210x297 再点查询。');
        } else {
          var mmW = NaN, mmH = 0, note = '';
          if (dims) {
            if (dims.unit === 'px') { mmW = px2mm(dims.w, dpi); mmH = dims.h ? px2mm(dims.h, dpi) : 0; note = '（数值按 px 读，先按当前 DPI 换成 mm）' }
            else if (dims.unit === 'in') { mmW = dims.w * MM_PER_IN; mmH = dims.h * MM_PER_IN; note = '（数值按 in 读，×25.4 换成 mm）' }
            else { mmW = dims.w; mmH = dims.h; note = '（数值按 mm 读）' }
          } else { mmW = solo; note = '（单个数字按 mm 读）' }

          L.push('· mm→px：' + d1(mmW) + ' mm → ' + d1(mm2px(mmW, dpi)) + ' px' +
            (mmH ? '；' + d1(mmH) + ' mm → ' + d1(mm2px(mmH, dpi)) + ' px' : '（把它当正方形边长：' + d1(mm2px(mmW, dpi)) + '×' + d1(mm2px(mmW, dpi)) + ' px，面积 ' + d1(Math.pow(mm2px(mmW, dpi), 2) / 1e6) + ' Mpx）') +
            ' @' + d1(dpi) + ' dpi ' + note);
          if (mmH) {
            L.push('  成对幅面：' + d1(mmW) + '×' + d1(mmH) + ' mm = ' + d1(mmW / MM_PER_IN) + '×' + d1(mmH / MM_PER_IN) + ' in = ' +
              d1(mm2px(mmW, dpi)) + '×' + d1(mm2px(mmH, dpi)) + ' px @' + d1(dpi) + ' dpi（面积 ' + d1(mm2px(mmW, dpi) * mm2px(mmH, dpi) / 1e6) + ' Mpx）');
          }
          var rev = (dims && dims.unit === 'px')
            ? '（刚才就是按 px 读的，不重复列）'
            : '同一组数值当作 px 反查（不缩放直接印）：' + d1(mmW) + ' px → ' + d1(px2mm(mmW, dpi)) + ' mm' +
            (mmH ? '，' + d1(mmH) + ' px → ' + d1(px2mm(mmH, dpi)) + ' mm' : '');
          L.push('· px→mm：' + d1(dpi) + ' dpi 下 1 px = ' + d1(px2mm(1, dpi)) + ' mm；' + rev +
            '。命中清单里的 px 条目也已按这个口径给了「印出 mm」。');
        }
        var PRE = [['A4', 210, 297], ['A3', 297, 420], ['Letter', 215.9, 279.4]];
        L.push('· A4/A3/Letter 三档在 ' + d1(dpi) + ' dpi 下的 px（本站按公式算，不抄别人表）：');
        for (i = 0; i < PRE.length; i++) {
          L.push('    ' + pad(PRE[i][0], 8) + pad(d1(PRE[i][1]) + '×' + d1(PRE[i][2]) + ' mm', 22) +
            '= ' + pad(d1(mm2px(PRE[i][1], dpi)) + '×' + d1(mm2px(PRE[i][2], dpi)) + ' px', 20) +
            '（横向 ' + d1(mm2px(PRE[i][2], dpi)) + '×' + d1(mm2px(PRE[i][1], dpi)) + ' px）');
        }
        L.push('  注：别处常见的「A4@300dpi = 2480×3508」是把 ' + d1(mm2px(210, 300)) + '×' + d1(mm2px(297, 300)) + ' 取整的结果；取整方向各家不同，差 1 px 属正常。');

        L.push('', '【④ 常见坑】');
        L.push(PIT.join('\n'));

        L.push('', '【⑤ 边界：这是节选表，不是完整规范】');
        L.push('· 覆盖 ' + (CATS.length - 1) + ' 类共 ' + TBL.length + ' 条，已核对 ' + VER + ' 条、未经核对 ' + (TBL.length - VER) + ' 条；出处与核对日期逐条标注（见下表/CSV 最后一列）。');
        L.push('· 「已核对」只代表 ' + TODAY + ' 那天检索到的来源口径一致，多来自第三方汇总页而非平台官方原文；未标核对的当参考、别当规范。');
        L.push('· 本工具不联网、不加载任何第三方库、不会自动更新；平台改版后请重新核对，本表数字失效得很快（社媒尤甚）。');
        L.push('· px 与 mm 一律按 px = mm ÷ 25.4 × dpi 现算，改 DPI 立刻变；不要把某一次输出抄成永久规范。');

        if (hits.length) {
          var srcRows = [];
          for (i = 0; i < hits.length; i++) srcRows.push([hits[i].n, statusText(hits[i]), hits[i].src]);
          L.push('', '【命中条目出处】');
          L.push(grid(['名称', '状态', '出处 / 核对状态'], srcRows));
        }

        lastText = L.join('\n');
        H.set(el, lastText);
        lastCsv = csv(hits.length ? hits : (cat === 'all' ? TBL : (function () { var k = []; for (var j = 0; j < TBL.length; j++) if (TBL[j].c === cat) k.push(TBL[j]); return k })()), dpi);
      }
      function paint() { try { render() } catch (e) { H.set(el, '✗ ' + H.errText(e)) } }

      H.bind(el, paint);
      var ns = ['sp9-q', 'sp9-cat', 'sp9-mm', 'sp9-dpi'];
      for (var k = 0; k < ns.length; k++) {
        var node = el.querySelector('#' + ns[k]);
        node.oninput = paint;
        node.onchange = paint;
      }
      H.bindCopy(el, function () { if (!lastText) throw new Error('还没有结果。下一步：点「查询」。'); return lastText });
      H.download(el, '设计尺寸速查.csv', function () {
        if (!lastCsv) throw new Error('还没有可导出的结果。下一步：先点「查询」。');
        return lastCsv;
      });
      paint();
    }
  });
})();
