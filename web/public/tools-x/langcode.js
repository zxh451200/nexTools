/* NexTools 门户 · 开发工具「语言代码查询」
 * ISO 639-1 全量 184 个两字母代码 ⇄ ISO 639-2/B（附 639-2/T）⇄ 英文名 / 本地名 / 中文名，
 * 并内置 BCP 47 常用「语言-文字-地区」组合解释。零依赖、零运行时请求，数据全部内联。
 * 数据来源：ISO 639-1 / ISO 639-2 公开代码表（代码本身不受版权保护）；本地名取各语言自称
 * （autonym），中文名参考 CLDR 中文语言名与通行译名校对。未收录中文名的条目留空并在界面标注。
 * 本文件是 ES5 语法（var/function），供 tools.html 的旧内核与 node --check 直接校验。 */
(function () {
  var H = window.__nexH;
  if (!H || !H.def) return;

  /* ---------- ISO 639-1 全量 184 条 ----------
   * 每行：[两字母码, 639-2/B, 639-2/T（与 B 相同则留空）, 英文名, 本地名, 中文名（可空）]
   * 按两字母码升序排列；中文名为空表示本表未收录，界面会明确写「中文名未收录」。 */
  var LANGS = [
    ["aa", "aar", "", "Afar", "Afaraf", "阿法尔语"],
    ["ab", "abk", "", "Abkhazian", "аҧсуа", "阿布哈兹语"],
    ["ae", "ave", "", "Avestan", "avesta", "阿维斯塔语"],
    ["af", "afr", "", "Afrikaans", "Afrikaans", "南非荷兰语"],
    ["ak", "aka", "", "Akan", "Akan", "阿肯语"],
    ["am", "amh", "", "Amharic", "አማርኛ", "阿姆哈拉语"],
    ["an", "arg", "", "Aragonese", "aragonés", "阿拉贡语"],
    ["ar", "ara", "", "Arabic", "العربية", "阿拉伯语"],
    ["as", "asm", "", "Assamese", "অসমীয়া", "阿萨姆语"],
    ["av", "ava", "", "Avaric", "авар мацӀ", "阿瓦尔语"],
    ["ay", "aym", "", "Aymara", "Aymar aru", "艾马拉语"],
    ["az", "aze", "", "Azerbaijani", "azərbaycan", "阿塞拜疆语"],
    ["ba", "bak", "", "Bashkir", "башҡорт", "巴什基尔语"],
    ["be", "bel", "", "Belarusian", "беларуская", "白俄罗斯语"],
    ["bg", "bul", "", "Bulgarian", "български", "保加利亚语"],
    ["bh", "bih", "", "Bihari languages", "बिहारी", "比哈尔语（集合）"],
    ["bi", "bis", "", "Bislama", "Bislama", "比斯拉马语"],
    ["bm", "bam", "", "Bambara", "bamanakan", "班巴拉语"],
    ["bn", "ben", "", "Bengali", "বাংলা", "孟加拉语"],
    ["bo", "tib", "bod", "Tibetan", "བོད་སྐད་", "藏语"],
    ["br", "bre", "", "Breton", "brezhoneg", "布列塔尼语"],
    ["bs", "bos", "", "Bosnian", "bosanski", "波斯尼亚语"],
    ["ca", "cat", "", "Catalan", "català", "加泰罗尼亚语"],
    ["ce", "che", "", "Chechen", "нохчийн", "车臣语"],
    ["ch", "cha", "", "Chamorro", "Chamoru", "查莫罗语"],
    ["co", "cos", "", "Corsican", "corsu", "科西嘉语"],
    ["cr", "cre", "", "Cree", "ᓀᐦᐃᔭᐍᐏᐣ", "克里语"],
    ["cs", "cze", "ces", "Czech", "čeština", "捷克语"],
    ["cu", "chu", "", "Church Slavic", "словѣньскъ", "教会斯拉夫语"],
    ["cv", "chv", "", "Chuvash", "чӑваш чӗлхи", "楚瓦什语"],
    ["cy", "wel", "cym", "Welsh", "Cymraeg", "威尔士语"],
    ["da", "dan", "", "Danish", "dansk", "丹麦语"],
    ["de", "ger", "deu", "German", "Deutsch", "德语"],
    ["dv", "div", "", "Divehi", "ދިވެހި", "迪维希语"],
    ["dz", "dzo", "", "Dzongkha", "རྫོང་ཁ", "宗卡语"],
    ["ee", "ewe", "", "Ewe", "eʋegbe", "埃维语"],
    ["el", "gre", "ell", "Greek", "Ελληνικά", "希腊语"],
    ["en", "eng", "", "English", "English", "英语"],
    ["eo", "epo", "", "Esperanto", "Esperanto", "世界语"],
    ["es", "spa", "", "Spanish", "español", "西班牙语"],
    ["et", "est", "", "Estonian", "eesti", "爱沙尼亚语"],
    ["eu", "baq", "eus", "Basque", "euskara", "巴斯克语"],
    ["fa", "per", "fas", "Persian", "فارسی", "波斯语"],
    ["ff", "ful", "", "Fulah", "Fulfulde", "富拉语"],
    ["fi", "fin", "", "Finnish", "suomi", "芬兰语"],
    ["fj", "fij", "", "Fijian", "vosa Vakaviti", "斐济语"],
    ["fo", "fao", "", "Faroese", "føroyskt", "法罗语"],
    ["fr", "fre", "fra", "French", "français", "法语"],
    ["fy", "fry", "", "Western Frisian", "Frysk", "西弗里西亚语"],
    ["ga", "gle", "", "Irish", "Gaeilge", "爱尔兰语"],
    ["gd", "gla", "", "Gaelic (Scottish)", "Gàidhlig", "苏格兰盖尔语"],
    ["gl", "glg", "", "Galician", "galego", "加利西亚语"],
    ["gn", "grn", "", "Guarani", "Avañe'ẽ", "瓜拉尼语"],
    ["gu", "guj", "", "Gujarati", "ગુજરાતી", "古吉拉特语"],
    ["gv", "glv", "", "Manx", "Gaelg", "马恩语"],
    ["ha", "hau", "", "Hausa", "Hausa", "豪萨语"],
    ["he", "heb", "", "Hebrew", "עברית", "希伯来语"],
    ["hi", "hin", "", "Hindi", "हिन्दी", "印地语"],
    ["ho", "hmo", "", "Hiri Motu", "Hiri Motu", ""],
    ["hr", "hrv", "", "Croatian", "hrvatski", "克罗地亚语"],
    ["ht", "hat", "", "Haitian Creole", "Kreyòl ayisyen", "海地克里奥尔语"],
    ["hu", "hun", "", "Hungarian", "magyar", "匈牙利语"],
    ["hy", "arm", "hye", "Armenian", "հայերեն", "亚美尼亚语"],
    ["hz", "her", "", "Herero", "Otjiherero", ""],
    ["ia", "ina", "", "Interlingua", "Interlingua", "国际语"],
    ["id", "ind", "", "Indonesian", "Bahasa Indonesia", "印度尼西亚语"],
    ["ie", "ile", "", "Interlingue", "Interlingue", ""],
    ["ig", "ibo", "", "Igbo", "Igbo", "伊博语"],
    ["ii", "iii", "", "Sichuan Yi", "ꆈꌠꉙ", "凉山彝语"],
    ["ik", "ipk", "", "Inupiaq", "Iñupiaq", "伊努皮克语"],
    ["io", "ido", "", "Ido", "Ido", "伊多语"],
    ["is", "ice", "isl", "Icelandic", "íslenska", "冰岛语"],
    ["it", "ita", "", "Italian", "italiano", "意大利语"],
    ["iu", "iku", "", "Inuktitut", "ᐃᓄᒃᑎᑐᑦ", "因纽特语"],
    ["ja", "jpn", "", "Japanese", "日本語", "日语"],
    ["jv", "jav", "", "Javanese", "Jawa", "爪哇语"],
    ["ka", "geo", "kat", "Georgian", "ქართული", "格鲁吉亚语"],
    ["kg", "kon", "", "Kongo", "Kikongo", "刚果语"],
    ["ki", "kik", "", "Kikuyu", "Gikuyu", "吉库尤语"],
    ["kj", "kua", "", "Kuanyama", "Oshikwanyama", ""],
    ["kk", "kaz", "", "Kazakh", "қазақ тілі", "哈萨克语"],
    ["kl", "kal", "", "Kalaallisut", "kalaallisut", "格陵兰语"],
    ["km", "khm", "", "Khmer", "ខ្មែរ", "高棉语"],
    ["kn", "kan", "", "Kannada", "ಕನ್ನಡ", "卡纳达语"],
    ["ko", "kor", "", "Korean", "한국어", "韩语"],
    ["kr", "kau", "", "Kanuri", "Kanuri", "卡努里语"],
    ["ks", "kas", "", "Kashmiri", "کٲشُر", "克什米尔语"],
    ["ku", "kur", "", "Kurdish", "kurdî (kurmancî)", "库尔德语"],
    ["kv", "kom", "", "Komi", "коми кыв", "科米语"],
    ["kw", "cor", "", "Cornish", "kernewek", "康沃尔语"],
    ["ky", "kir", "", "Kyrgyz", "кыргызча", "吉尔吉斯语"],
    ["la", "lat", "", "Latin", "Latina", "拉丁语"],
    ["lb", "ltz", "", "Luxembourgish", "Lëtzebuergesch", "卢森堡语"],
    ["lg", "lug", "", "Ganda", "Luganda", "卢干达语"],
    ["li", "lim", "", "Limburgan", "Limburgs", "林堡语"],
    ["ln", "lin", "", "Lingala", "lingála", "林加拉语"],
    ["lo", "lao", "", "Lao", "ລາວ", "老挝语"],
    ["lt", "lit", "", "Lithuanian", "lietuvių", "立陶宛语"],
    ["lu", "lub", "", "Luba-Katanga", "Tshiluba", "鲁巴加丹加语"],
    ["lv", "lav", "", "Latvian", "latviešu", "拉脱维亚语"],
    ["mg", "mlg", "", "Malagasy", "Malagasy", "马达加斯加语"],
    ["mh", "mah", "", "Marshallese", "Kajin M̧ajeļ", ""],
    ["mi", "mao", "mri", "Maori", "Māori", "毛利语"],
    ["mk", "mac", "mkd", "Macedonian", "македонски", "马其顿语"],
    ["ml", "mal", "", "Malayalam", "മലയാളം", "马拉雅拉姆语"],
    ["mn", "mon", "", "Mongolian", "монгол", "蒙古语"],
    ["mr", "mar", "", "Marathi", "मराठी", "马拉地语"],
    ["ms", "may", "msa", "Malay", "Melayu", "马来语"],
    ["mt", "mlt", "", "Maltese", "Malti", "马耳他语"],
    ["my", "bur", "mya", "Burmese", "မြန်မာ", "缅甸语"],
    ["na", "nau", "", "Nauru", "Dorerin Naoero", ""],
    ["nb", "nob", "", "Norwegian Bokmål", "norsk bokmål", "书面挪威语"],
    ["nd", "nde", "", "North Ndebele", "isiNdebele", "北恩德贝勒语"],
    ["ne", "nep", "", "Nepali", "नेपाली", "尼泊尔语"],
    ["ng", "ndo", "", "Ndonga", "Oshindonga", ""],
    ["nl", "dut", "nld", "Dutch", "Nederlands", "荷兰语"],
    ["nn", "nno", "", "Norwegian Nynorsk", "norsk nynorsk", "新挪威语"],
    ["no", "nor", "", "Norwegian", "norsk", "挪威语"],
    ["nr", "nbl", "", "South Ndebele", "isiNdebele", "南恩德贝勒语"],
    ["nv", "nav", "", "Navajo", "Diné bizaad", "纳瓦霍语"],
    ["ny", "nya", "", "Chichewa", "chiChewa", "齐切瓦语"],
    ["oc", "oci", "", "Occitan", "occitan", "奥克语"],
    ["oj", "oji", "", "Ojibwa", "Anishinaabemowin", "奥吉布瓦语"],
    ["om", "orm", "", "Oromo", "Oromoo", "奥罗莫语"],
    ["or", "ori", "", "Oriya (Odia)", "ଓଡ଼ିଆ", "奥里亚语"],
    ["os", "oss", "", "Ossetian", "ирон", "奥塞梯语"],
    ["pa", "pan", "", "Punjabi", "ਪੰਜਾਬੀ", "旁遮普语"],
    ["pi", "pli", "", "Pali", "पालि", "巴利语"],
    ["pl", "pol", "", "Polish", "polski", "波兰语"],
    ["ps", "pus", "", "Pashto", "پښتو", "普什图语"],
    ["pt", "por", "", "Portuguese", "português", "葡萄牙语"],
    ["qu", "que", "", "Quechua", "Runasimi", "克丘亚语"],
    ["rm", "roh", "", "Romansh", "rumantsch", "罗曼什语"],
    ["rn", "run", "", "Rundi", "Ikirundi", "隆迪语"],
    ["ro", "rum", "ron", "Romanian", "română", "罗马尼亚语"],
    ["ru", "rus", "", "Russian", "русский", "俄语"],
    ["rw", "kin", "", "Kinyarwanda", "Ikinyarwanda", "卢旺达语"],
    ["sa", "san", "", "Sanskrit", "संस्कृत भाषा", "梵语"],
    ["sc", "srd", "", "Sardinian", "sardu", "萨丁语"],
    ["sd", "snd", "", "Sindhi", "سنڌي", "信德语"],
    ["se", "sme", "", "Northern Sami", "davvisámegiella", "北方萨米语"],
    ["sg", "sag", "", "Sango", "Sängö", "桑戈语"],
    ["si", "sin", "", "Sinhala", "සිංහල", "僧伽罗语"],
    ["sk", "slo", "slk", "Slovak", "slovenčina", "斯洛伐克语"],
    ["sl", "slv", "", "Slovenian", "slovenščina", "斯洛文尼亚语"],
    ["sm", "smo", "", "Samoan", "Gagana Samoa", "萨摩亚语"],
    ["sn", "sna", "", "Shona", "chiShona", "绍纳语"],
    ["so", "som", "", "Somali", "Soomaali", "索马里语"],
    ["sq", "alb", "sqi", "Albanian", "shqip", "阿尔巴尼亚语"],
    ["sr", "srp", "", "Serbian", "српски", "塞尔维亚语"],
    ["ss", "ssw", "", "Swati", "siSwati", "斯瓦蒂语"],
    ["st", "sot", "", "Southern Sotho", "Sesotho", "南索托语"],
    ["su", "sun", "", "Sundanese", "Basa Sunda", "巽他语"],
    ["sv", "swe", "", "Swedish", "svenska", "瑞典语"],
    ["sw", "swa", "", "Swahili", "Kiswahili", "斯瓦希里语"],
    ["ta", "tam", "", "Tamil", "தமிழ்", "泰米尔语"],
    ["te", "tel", "", "Telugu", "తెలుగు", "泰卢固语"],
    ["tg", "tgk", "", "Tajik", "тоҷикӣ", "塔吉克语"],
    ["th", "tha", "", "Thai", "ไทย", "泰语"],
    ["ti", "tir", "", "Tigrinya", "ትግርኛ", "提格利尼亚语"],
    ["tk", "tuk", "", "Turkmen", "türkmen dili", "土库曼语"],
    ["tl", "tgl", "", "Tagalog", "Tagalog", "他加禄语"],
    ["tn", "tsn", "", "Tswana", "Setswana", "茨瓦纳语"],
    ["to", "ton", "", "Tongan", "lea fakatonga", "汤加语"],
    ["tr", "tur", "", "Turkish", "Türkçe", "土耳其语"],
    ["ts", "tso", "", "Tsonga", "Xitsonga", "聪加语"],
    ["tt", "tat", "", "Tatar", "татар", "鞑靼语"],
    ["tw", "twi", "", "Twi", "Twi", "契维语"],
    ["ty", "tah", "", "Tahitian", "reo Tahiti", "塔希提语"],
    ["ug", "uig", "", "Uyghur", "ئۇيغۇرچە", "维吾尔语"],
    ["uk", "ukr", "", "Ukrainian", "українська", "乌克兰语"],
    ["ur", "urd", "", "Urdu", "اردو", "乌尔都语"],
    ["uz", "uzb", "", "Uzbek", "o‘zbek", "乌兹别克语"],
    ["ve", "ven", "", "Venda", "Tshivenḓa", "文达语"],
    ["vi", "vie", "", "Vietnamese", "Tiếng Việt", "越南语"],
    ["vo", "vol", "", "Volapük", "Volapük", "沃拉普克语"],
    ["wa", "wln", "", "Walloon", "walon", "瓦隆语"],
    ["wo", "wol", "", "Wolof", "Wolof", "沃洛夫语"],
    ["xh", "xho", "", "Xhosa", "IsiXhosa", "科萨语"],
    ["yi", "yid", "", "Yiddish", "ייִדיש", "意第绪语"],
    ["yo", "yor", "", "Yoruba", "Èdè Yorùbá", "约鲁巴语"],
    ["za", "zha", "", "Zhuang", "Vahcuengh", "壮语"],
    ["zh", "chi", "zho", "Chinese", "中文", "中文"],
    ["zu", "zul", "", "Zulu", "isiZulu", "祖鲁语"]
  ];

  var NOTES = {
    bh: "ISO 639-1 的 bh 是比哈里语集合代码，已被弃用；具体语言建议用 ISO 639-2/B 的 bih。",
    zh: "zh 是上位中文代码，不区分官话、粤语、闽南语等；这些变体在 ISO 639-3 中另有代码。",
    no: "no 是挪威语上位代码；书面挪威语用 nb，新挪威语用 nn。",
    nb: "书面挪威语（Bokmål），与 nn（新挪威语）并列。",
    nn: "新挪威语（Nynorsk），与 nb（书面挪威语）并列。",
    tl: "Tagalog 是他加禄语；菲律宾国语「菲律宾语」常用 ISO 639-2 的 fil（无 639-1 对码）。",
    tw: "Twi 是阿肯语支语言；部分库会把 tw 显示成 Akan（ak），注意区分。",
    ff: "Fulah 是宏语言，包含 Pulaar、Fulfulde 等变体。",
    ku: "Kurdish 是宏语言，包含 Kurmanji、Sorani 等变体（kmr、ckb 等 639-3 代码）。",
    ms: "马来语（ms）与印度尼西亚语（id）接近，但代码与规范不同。",
    hr: "克罗地亚语、塞尔维亚语、波斯尼亚语互通，但各有独立代码。",
    mi: "英文常写 Maori；Māori 是带长音符号的本地写法。"
  };

  var BY_CODE = {};
  var i;
  for (i = 0; i < LANGS.length; i++) {
    var a = LANGS[i];
    var obj = {
      code: a[0], b: a[1], t: a[2], en: a[3], native: a[4], zh: a[5],
      note: NOTES[a[0]] || ""
    };
    LANGS[i] = obj;
    BY_CODE[obj.code] = obj;
  }

  /* ---------- ISO 639-3 补充：没有 639-1 对码的常见中文语言 ---------- */
  var EXTRA = [
    {
      code: "yue", en: "Cantonese", native: "粵語", zh: "粤语",
      tags: "yue-HK、yue-CN",
      aliases: ["cantonese", "yue", "粤语", "粵語"],
      note: "ISO 639-1 没有两字母对码；中文的上位代码是 zh，但 zh 不区分粤语。ISO 639-3 代码为 yue，ISO 639-2 通常并入中文集合 chi/zho。"
    },
    {
      code: "cmn", en: "Mandarin Chinese", native: "普通话 / 官话", zh: "普通话（官话）",
      tags: "cmn-CN、cmn-TW",
      aliases: ["mandarin", "mandarin chinese", "普通话", "官话", "國語", "国语"],
      note: "ISO 639-1 没有两字母对码；通常用上位代码 zh 表示中文。ISO 639-3 代码为 cmn。"
    },
    {
      code: "nan", en: "Min Nan Chinese", native: "閩南語", zh: "闽南语",
      tags: "nan-TW、nan-CN",
      aliases: ["min nan", "minnan", "闽南语", "閩南語", "台语", "台語"],
      note: "ISO 639-1 没有两字母对码；通常归入中文 zh。ISO 639-3 代码为 nan。"
    },
    {
      code: "wuu", en: "Wu Chinese", native: "吴语", zh: "吴语",
      tags: "wuu-CN",
      aliases: ["wu", "wu chinese", "吴语", "吳語", "上海话", "上海話"],
      note: "ISO 639-1 没有两字母对码；通常归入中文 zh。ISO 639-3 代码为 wuu。"
    },
    {
      code: "hak", en: "Hakka Chinese", native: "客家話", zh: "客家话",
      tags: "hak-CN、hak-TW",
      aliases: ["hakka", "hakka chinese", "客家话", "客家話"],
      note: "ISO 639-1 没有两字母对码；通常归入中文 zh。ISO 639-3 代码为 hak。"
    }
  ];

  /* ---------- BCP 47 常用组合 ---------- */
  var BCP = [
    ["zh-CN", "简体中文（中国大陆）", "语言 zh + 地区 CN；中国大陆默认使用简体字，口语以普通话为主。"],
    ["zh-TW", "繁体中文（台湾）", "语言 zh + 地区 TW；默认繁体字，口语以国语为主。"],
    ["zh-HK", "繁体中文（香港）", "语言 zh + 地区 HK；书面多用繁体，口语常为粤语。粤语本身应写 yue-HK。"],
    ["zh-Hant-HK", "繁体中文（香港，完整三段）", "语言 zh + 脚本 Hant + 地区 HK；演示 language-script-region 的完整顺序。"],
    ["zh-Hans", "简体中文（文字子标签）", "用脚本子标签 Hans 明确简体，不绑定国家/地区。"],
    ["zh-Hant", "繁体中文（文字子标签）", "用脚本子标签 Hant 明确繁体，不绑定国家/地区。"],
    ["en-US", "美式英语", "语言 en + 地区 US；拼写、日期与度量习惯为美式。"],
    ["en-GB", "英式英语", "语言 en + 地区 GB；拼写 colour、organise 等为英式。英国的国家代码是 GB，不是 UK。"],
    ["ja-JP", "日语（日本）", "语言 ja + 地区 JP；书面语混用汉字与假名。"],
    ["ko-KR", "韩语（韩国）", "语言 ko + 地区 KR；朝鲜使用的同类语言常标 ko-KP。"],
    ["pt-BR", "巴西葡萄牙语", "语言 pt + 地区 BR；与欧洲葡萄牙语在发音和用词上差异明显。"],
    ["pt-PT", "欧洲葡萄牙语", "语言 pt + 地区 PT；葡萄牙本土规范。"],
    ["es-ES", "西班牙西班牙语", "语言 es + 地区 ES；即卡斯蒂利亚西班牙语。"],
    ["es-419", "拉丁美洲西班牙语", "语言 es + 地区 419；419 是 UN M.49 的「拉丁美洲与加勒比」地区码。"],
    ["fr-FR", "法语（法国）", "语言 fr + 地区 FR；加拿大法语另标 fr-CA。"],
    ["de-DE", "德语（德国）", "语言 de + 地区 DE；奥地利、瑞士德语分别用 de-AT、de-CH。"],
    ["ru-RU", "俄语（俄罗斯）", "语言 ru + 地区 RU；使用西里尔字母。"],
    ["ar-SA", "阿拉伯语（沙特阿拉伯）", "语言 ar + 地区 SA；阿拉伯语地区差异大，埃及常用 ar-EG。"],
    ["hi-IN", "印地语（印度）", "语言 hi + 地区 IN；使用天城文。"],
    ["sr-Latn", "塞尔维亚语（拉丁转写）", "语言 sr + 脚本 Latn；塞尔维亚语同时使用西里尔与拉丁两种文字。"],
    ["sr-Cyrl", "塞尔维亚语（西里尔字母）", "语言 sr + 脚本 Cyrl；塞尔维亚官方常用的文字。"],
    ["az-Arab", "阿塞拜疆语（阿拉伯字母）", "语言 az + 脚本 Arab；伊朗的阿塞拜疆人使用。"],
    ["az-Latn", "阿塞拜疆语（拉丁字母）", "语言 az + 脚本 Latn；阿塞拜疆共和国现行文字。"],
    ["yue-HK", "粤语（香港）", "yue 是 ISO 639-3 三字母代码，没有 ISO 639-1 两字母对码；不要用 zh-HK 代替粤语。"]
  ];

  var SCRIPTS = {
    Latn: "拉丁字母", Cyrl: "西里尔字母", Arab: "阿拉伯字母", Hans: "简体中文", Hant: "繁体中文",
    Hira: "平假名", Kana: "片假名", Hang: "谚文", Deva: "天城文", Beng: "孟加拉文",
    Guru: "古木基文", Gujr: "古吉拉特文", Orya: "奥里亚文", Taml: "泰米尔文", Telu: "泰卢固文",
    Knda: "卡纳达文", Mlym: "马拉雅拉姆文", Sinh: "僧伽罗文", Thai: "泰文", Laoo: "老挝文",
    Mymr: "缅甸文", Khmr: "高棉文", Tibt: "藏文", Mong: "蒙古文", Ethi: "埃塞俄比亚文",
    Hebr: "希伯来字母", Grek: "希腊字母", Armn: "亚美尼亚字母", Geor: "格鲁吉亚字母",
    Hani: "汉字", Bopo: "注音符号", Yiii: "彝文", Cher: "切罗基文", Cans: "加拿大原住民音节文字",
    Zyyy: "通用文字", Zinh: "继承文字", Zzzz: "未编码文字"
  };

  var REGIONS = {
    CN: "中国大陆", TW: "台湾", HK: "香港", MO: "澳门", SG: "新加坡",
    US: "美国", GB: "英国", CA: "加拿大", AU: "澳大利亚", NZ: "新西兰", IE: "爱尔兰",
    JP: "日本", KR: "韩国", KP: "朝鲜", IN: "印度", PK: "巴基斯坦", BD: "孟加拉国",
    BR: "巴西", PT: "葡萄牙", ES: "西班牙", MX: "墨西哥", AR: "阿根廷", CL: "智利", CO: "哥伦比亚", PE: "秘鲁",
    FR: "法国", DE: "德国", AT: "奥地利", CH: "瑞士", BE: "比利时", NL: "荷兰", LU: "卢森堡",
    RU: "俄罗斯", UA: "乌克兰", PL: "波兰", CZ: "捷克", SK: "斯洛伐克", HU: "匈牙利",
    RO: "罗马尼亚", BG: "保加利亚", GR: "希腊", TR: "土耳其",
    SA: "沙特阿拉伯", AE: "阿联酋", EG: "埃及", IL: "以色列", IR: "伊朗", IQ: "伊拉克",
    ZA: "南非", NG: "尼日利亚", KE: "肯尼亚", ET: "埃塞俄比亚",
    SE: "瑞典", NO: "挪威", DK: "丹麦", FI: "芬兰", IS: "冰岛",
    "419": "拉丁美洲与加勒比（UN M.49）"
  };

  var LEGACY = {
    iw: { code: "he", old: "iw", note: "旧版希伯来语代码" },
    "in": { code: "id", old: "in", note: "旧版印度尼西亚语代码" },
    ji: { code: "yi", old: "ji", note: "旧版意第绪语代码" },
    jw: { code: "jv", old: "jw", note: "旧版爪哇语代码" },
    mo: { code: "ro", old: "mo", note: "旧版摩尔多瓦语代码，现行并入罗马尼亚语" }
  };

  var COMMON = ["zh", "en", "es", "ar", "hi", "pt", "ru", "ja", "de", "fr",
    "ko", "it", "tr", "vi", "th", "id", "nl", "pl", "uk", "fa",
    "he", "sv", "da", "fi", "no", "cs", "el", "hu", "ro", "ms"];

  /* ---------- 小工具 ---------- */
  function norm(s) {
    s = String(s == null ? "" : s).toLowerCase();
    if (s.normalize) s = s.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    return s.replace(/[‘’]/g, "'").trim();
  }

  function width(s) {
    s = String(s == null ? "" : s);
    var n = 0;
    for (var k = 0; k < s.length; k++) {
      var c = s.charCodeAt(k);
      if (c >= 0x1100 && (
        c <= 0x115f || c === 0x2329 || c === 0x232a ||
        (c >= 0x2e80 && c <= 0xa4cf && c !== 0x303f) ||
        (c >= 0xac00 && c <= 0xd7a3) || (c >= 0xf900 && c <= 0xfaff) ||
        (c >= 0xfe10 && c <= 0xfe19) || (c >= 0xfe30 && c <= 0xfe6f) ||
        (c >= 0xff00 && c <= 0xff60) || (c >= 0xffe0 && c <= 0xffe6) ||
        (c >= 0x1f300 && c <= 0x1f64f) || (c >= 0x1f900 && c <= 0x1f9ff)
      )) n += 2;
      else n += 1;
    }
    return n;
  }

  function pad(s, n) {
    s = String(s == null ? "" : s);
    var d = n - width(s);
    return d > 0 ? s + new Array(d + 1).join(" ") : s;
  }

  function canonScript(s) {
    if (!s) return "";
    return s.charAt(0).toUpperCase() + s.slice(1).toLowerCase();
  }

  function canonRegion(s) { return s ? s.toUpperCase() : ""; }

  function findByCode(q) {
    q = norm(q);
    if (!q) return null;
    for (var k = 0; k < LANGS.length; k++) {
      var l = LANGS[k];
      if (l.code === q || norm(l.b) === q || (l.t && norm(l.t) === q)) return l;
    }
    return null;
  }

  function findExtra(q) {
    var nq = norm(q);
    if (!nq) return null;
    for (var k = 0; k < EXTRA.length; k++) {
      var e = EXTRA[k];
      if (norm(e.code) === nq || norm(e.en) === nq || norm(e.native) === nq || norm(e.zh) === nq) return e;
      for (var m = 0; m < e.aliases.length; m++) {
        if (norm(e.aliases[m]) === nq) return e;
      }
    }
    return null;
  }

  function findBcp(tag) {
    var nq = norm(tag);
    for (var k = 0; k < BCP.length; k++) {
      if (norm(BCP[k][0]) === nq) return BCP[k];
    }
    return null;
  }

  function bcpFor(code) {
    var out = [];
    for (var k = 0; k < BCP.length; k++) {
      if (BCP[k][0] === code || BCP[k][0].indexOf(code + "-") === 0) out.push(BCP[k][0]);
    }
    return out;
  }

  function score(l, nq) {
    var s = 0;
    if (norm(l.code) === nq) s += 100;
    if (norm(l.b) === nq) s += 95;
    if (l.t && norm(l.t) === nq) s += 95;
    if (norm(l.en) === nq) s += 90;
    if (norm(l.native) === nq) s += 90;
    if (norm(l.zh) === nq) s += 90;
    if (norm(l.code).indexOf(nq) === 0) s += 50;
    if (norm(l.en).indexOf(nq) === 0) s += 40;
    if (norm(l.native).indexOf(nq) === 0) s += 30;
    if (norm(l.zh).indexOf(nq) === 0) s += 30;
    if (norm(l.en).indexOf(nq) >= 0) s += 10;
    return s;
  }

  function search(q) {
    var nq = norm(q);
    var exact = [], loose = [];
    for (var k = 0; k < LANGS.length; k++) {
      var l = LANGS[k];
      var fields = [l.code, l.b, l.t, l.en, l.native, l.zh];
      var hit = false, ex = false;
      for (var m = 0; m < fields.length; m++) {
        var v = norm(fields[m]);
        if (!v) continue;
        if (v === nq) ex = true;
        if (v.indexOf(nq) >= 0) hit = true;
      }
      if (ex) exact.push(l);
      else if (hit) loose.push(l);
    }
    loose.sort(function (x, y) {
      return score(y, nq) - score(x, nq) || (x.code < y.code ? -1 : x.code > y.code ? 1 : 0);
    });
    return { exact: exact, loose: loose };
  }

  function row(l) {
    return pad(l.code, 6) + pad(l.b, 9) + pad(l.en, 26) + pad(l.native, 26) + (l.zh || "中文名未收录");
  }

  function header() {
    return pad("代码", 6) + pad("639-2/B", 9) + pad("英文名", 26) + pad("本地名", 26) + "中文名";
  }

  function detail(l) {
    var L = [];
    L.push("语言代码详情");
    L.push("");
    L.push("ISO 639-1      " + l.code);
    L.push("ISO 639-2/B    " + l.b + (l.t ? "（T 码：" + l.t + "）" : ""));
    L.push("英文名          " + l.en);
    L.push("本地名          " + l.native);
    L.push("中文名          " + (l.zh || "中文名未收录（本表只有 ISO 英文名与本地名，不臆造译名）"));
    if (l.note) L.push("备注            " + l.note);
    var combos = bcpFor(l.code);
    if (combos.length) L.push("BCP 47 常用     " + combos.join("、"));
    L.push("");
    L.push("下一步：需要「语言-地区/文字」精确写法时，直接用 BCP 47 标签（如 zh-CN、sr-Latn）；");
    L.push("输入 yue 可查看 639-3 粤语说明，输入 zh-CN 可看标签结构解释。");
    return L.join("\n");
  }

  function extraDetail(e) {
    var L = [];
    L.push("未在 ISO 639-1 的 184 个两字母代码中找到「" + e.code + "」，");
    L.push("但它是常见的 ISO 639-3 语言（不是 ISO 639-1 代码）：");
    L.push("");
    L.push("语言            " + e.zh + " / " + e.en);
    L.push("ISO 639-3       " + e.code);
    L.push("ISO 639-1       无对码（中文的上位代码是 zh，但 zh 不区分方言/变体）");
    L.push("本地名          " + e.native);
    L.push("BCP 47 可写     " + e.tags);
    L.push("说明            " + e.note);
    L.push("");
    L.push("下一步：如果系统只接受 ISO 639-1，只能写 zh，语义会变宽；若支持 BCP 47，");
    L.push("优先写 " + e.tags + "（能否识别取决于所用库是否支持 639-3）。");
    return L.join("\n");
  }

  function notFound(q) {
    var L = [];
    L.push("未找到「" + q + "」。");
    L.push("");
    L.push("下一步建议：");
    L.push("· ISO 639-1 只有两字母代码（本表 184 条）；三字母可能是 639-2/B 或 639-2/T，如 chi/zho 都指向中文。");
    L.push("· 粤语 yue、闽南语 nan、吴语 wuu、客家话 hak、普通话 cmn 属于 ISO 639-3，没有 ISO 639-1 两字母对码。");
    L.push("· 旧代码：iw→he（希伯来语）、in→id（印尼语）、ji→yi（意第绪语）、jw→jv（爪哇语）；");
    L.push("  sh（塞尔维亚-克罗地亚语）已弃用，改用 sr/hr/bs；mo（摩尔多瓦语）已并入 ro。");
    L.push("· 换英文名、本地名或中文名的一部分再试，例如 Japanese、日本語、中文。");
    L.push("· 输入留空后点「查询」看全量 184 条；或把视图切到「BCP 47 组合」。");
    return L.join("\n");
  }

  function explainTag(tag) {
    var parts = tag.split("-").filter(function (x) { return !!x; });
    var langRaw = parts[0] || "";
    var script = "", region = "", extra = [];
    for (var k = 1; k < parts.length; k++) {
      var p = parts[k];
      if (!script && /^[A-Za-z]{4}$/.test(p)) script = canonScript(p);
      else if (!region && (/^[A-Za-z]{2}$/.test(p) || /^[0-9]{3}$/.test(p))) region = canonRegion(p);
      else extra.push(p);
    }
    var l = findByCode(langRaw);
    var e = l ? null : findExtra(langRaw);
    if (!l && !e) {
      var N = [];
      N.push("BCP 47 标签：" + tag);
      N.push("");
      N.push("无法解析语言子标签「" + langRaw + "」：它不是本表收录的 ISO 639-1 代码，");
      N.push("也不在常见 639-3 扩展表里。");
      N.push("");
      N.push("下一步：检查是否把地区写在了第一位（正确顺序是 language-script-region）；");
      N.push("语言代码用 ISO 639-1 两字母或 ISO 639-3 三字母，地区用 ISO 3166-1 两字母或 UN M.49 三位数字。");
      return N.join("\n");
    }

    var L = [];
    L.push("BCP 47 标签：" + tag);
    L.push("");
    if (l) {
      L.push("语言            " + l.code + "（" + l.en + " / " + (l.zh || "中文名未收录") + "）");
    } else {
      L.push("语言            " + e.code + "（" + e.en + " / " + e.zh + "，ISO 639-3）");
      L.push("说明            " + e.note);
    }
    if (script) {
      L.push("脚本            " + script + "（" + (SCRIPTS[script] || "未收录的脚本子标签，结构仍有效") + "）");
    }
    if (region) {
      L.push("地区            " + region + "（" + (REGIONS[region] || "未收录的地区子标签，结构仍有效") + "）");
    }
    if (extra.length) L.push("其他子标签      " + extra.join("-"));
    L.push("");
    var known = findBcp(tag);
    if (known) {
      L.push("常用名称        " + known[1]);
      L.push("常用解释        " + known[2]);
    } else {
      L.push("说明            这不是本表内置的常用组合，但结构可解析；请再核对语言/地区代码是否符合 ISO 639 与 ISO 3166。");
    }
    L.push("");
    L.push("结构：language[-script][-region][-variant]");
    L.push("规范写法：语言小写、脚本首字母大写、地区大写；子标签用连字符分隔，大小写不敏感。");
    L.push("例：zh-Hant-HK = 语言 zh + 脚本 Hant + 地区 HK。");
    return L.join("\n");
  }

  function fullList() {
    var L = [];
    L.push("ISO 639-1 全量语言代码（184 条，按两字母代码排序）");
    L.push("");
    L.push(header());
    L.push(pad("----", 6) + pad("-------", 9) + pad("------", 26) + pad("------", 26) + "------");
    for (var k = 0; k < LANGS.length; k++) L.push(row(LANGS[k]));
    L.push("");
    L.push("总计 184 条（ISO 639-1 全量，按两字母代码排序）");
    return L.join("\n");
  }

  function bcpList() {
    var L = [];
    L.push("BCP 47 常用「语言-文字-地区」组合（" + BCP.length + " 条）");
    L.push("");
    for (var k = 0; k < BCP.length; k++) {
      L.push(pad(BCP[k][0], 14) + BCP[k][1]);
      L.push("  " + BCP[k][2]);
      if (k < BCP.length - 1) L.push("");
    }
    L.push("");
    L.push("结构：language[-script][-region][-variant]");
    L.push("· language：语言子标签，优先 ISO 639-1 两字母（zh、en）；没有两字母时用 ISO 639-2/3 三字母（yue、cmn）。");
    L.push("· script：文字/脚本子标签，ISO 15924 四字母，首字母大写（Latn 拉丁、Cyrl 西里尔、Arab 阿拉伯、Hans 简体、Hant 繁体）。");
    L.push("· region：地区子标签，ISO 3166-1 两字母大写（CN、US、GB）或 UN M.49 三位数字（419 拉丁美洲与加勒比）。");
    L.push("· variant：变体子标签（如 1996、valencia），可选，排在地区之后。");
    L.push("· 顺序固定；子标签用连字符分隔，大小写不敏感；通行写法是语言小写、脚本首字母大写、地区大写。");
    L.push("· 例：zh-Hant-HK = 语言 zh + 脚本 Hant + 地区 HK；sr-Latn = 塞尔维亚语拉丁转写。");
    L.push("· 英国的国家代码是 GB 而不是 UK，所以英式英语写 en-GB。");
    L.push("· yue 是 ISO 639-3，没有 ISO 639-1 两字母对码；粤语不要用 zh-HK 代替。");
    return L.join("\n");
  }

  function helpText() {
    var L = [];
    L.push("输入语言代码、英文名、本地名或中文名，查 ISO 639-1 / 639-2 对照。");
    L.push("");
    L.push("可以这样查：");
    L.push("· zh / zho / chi → 中文（两字母 / 639-2 T 码 / 639-2 B 码）");
    L.push("· Japanese / 日本語 → 日语");
    L.push("· 粤语 / yue → ISO 639-3 说明（639-1 无对码）");
    L.push("· zh-CN / sr-Latn → BCP 47 标签结构解释");
    L.push("");
    L.push("常用 30 种可直接点下面的按钮；全量 184 条把视图切到「全量列表」。");
    return L.join("\n");
  }

  /* ---------- 工具定义 ---------- */
  H.def("语言代码查询", "开发工具", "ISO 639 语言代码 ⇄ 中文/英文名，附 BCP 47 常用地区组合", "🌐", {
    title: "语言代码查询（ISO 639-1 / BCP 47）",
    sample: "zh",
    mount: function (el) {
      var html = '<input class="tool-in" type="text" autocomplete="off" spellcheck="false" '
        + 'placeholder="输入两字母码 / 三字母码 / 英文名 / 本地名 / 中文名，如 zh、zho、Chinese、中文；留空看全量列表" '
        + 'aria-label="语言代码查询">'
        + '<div class="tool-bar">'
        + '<label class="tool-lbl">视图 <select class="tool-sel" data-role="view">'
        + '<option value="query">单条查询</option>'
        + '<option value="all">全量列表（184 条）</option>'
        + '<option value="bcp">BCP 47 组合</option>'
        + '</select></label>'
        + '<button class="primary tool-run" type="button">查询</button>'
        + '<button class="tool-copy" type="button">复制结果</button>'
        + '</div>'
        + '<div class="tool-bar"><span class="tool-lbl">常用 30 种</span>';
      for (var k = 0; k < COMMON.length; k++) {
        var l = BY_CODE[COMMON[k]];
        if (!l) continue;
        html += '<button class="tool-copy" type="button" data-code="' + H.escHtml(l.code) + '">'
          + H.escHtml(l.zh || l.en) + " " + H.escHtml(l.code) + "</button>";
      }
      html += '</div><pre class="tool-out"></pre>';
      el.innerHTML = html;

      var input = el.querySelector(".tool-in");
      var view = el.querySelector('[data-role="view"]');
      var out = el.querySelector(".tool-out");
      var lastText = "";

      function setText(s) {
        lastText = s || "";
        out.textContent = lastText;
      }

      function renderQuery() {
        var q = input.value.trim();
        if (!q) { setText(fullList()); return; }

        if (q.indexOf("-") > 0 && /^[A-Za-z0-9-]+$/.test(q)) {
          setText(explainTag(q));
          return;
        }

        var extra = findExtra(q);
        if (extra) { setText(extraDetail(extra)); return; }

        var legacy = LEGACY[norm(q)];
        if (legacy) {
          var old = BY_CODE[legacy.code];
          if (old) {
            setText(detail(old) + "\n\n备注：" + legacy.old + " 是" + legacy.note + "，现行代码为 " + old.code + "。");
            return;
          }
        }

        var res = search(q);
        if (res.exact.length === 1) { setText(detail(res.exact[0])); return; }
        if (res.exact.length > 1) { setText(matchesText(q, res.exact, 30)); return; }
        if (res.loose.length) { setText(matchesText(q, res.loose, 30)); return; }
        setText(notFound(q));
      }

      function matchesText(q, list, limit) {
        var L = [];
        L.push("匹配「" + q + "」：找到 " + list.length + " 条" + (list.length > limit ? "（显示前 " + limit + " 条）" : ""));
        L.push("");
        L.push(header());
        L.push(pad("----", 6) + pad("-------", 9) + pad("------", 26) + pad("------", 26) + "------");
        for (var k = 0; k < list.length && k < limit; k++) L.push(row(list[k]));
        L.push("");
        L.push("下一步：点常用按钮或输入更精确的代码/名称；留空看全量 184 条。");
        return L.join("\n");
      }

      function renderView() {
        var v = view.value;
        if (v === "all") { setText(fullList()); return; }
        if (v === "bcp") { setText(bcpList()); return; }
        var q = input.value.trim();
        if (q) renderQuery(); else setText(helpText());
      }

      view.onchange = function () {
        try { renderView(); } catch (e) { H.set(el, "✗ " + H.errText(e)); }
      };

      input.addEventListener("keydown", function (e) {
        if (e.key === "Enter") {
          e.preventDefault();
          try { renderQuery(); } catch (err) { H.set(el, "✗ " + H.errText(err)); }
        }
      });

      // 常用 30 种按钮：填入代码并立即查询
      var chips = el.querySelectorAll("button[data-code]");
      for (var c = 0; c < chips.length; c++) {
        chips[c].onclick = function () {
          input.value = this.getAttribute("data-code");
          view.value = "query";
          try { renderQuery(); } catch (e) { H.set(el, "✗ " + H.errText(e)); }
        };
      }

      H.bind(el, function () {
        view.value = "query";
        renderQuery();
      });
      H.bindCopy(el, function () { return lastText; });

      setText(helpText());
    }
  });
})();
