/* NexTools 门户 · 生活工具「英语音标速查」
 * 44 个英语音素（20 元音 / 24 辅音）的静态速查表：符号、例词、发音要点、常见拼写。
 * 零依赖：只查本表，不查任意单词；朗读用浏览器原生 speechSynthesis，不加载任何 vendor。
 * 本文件是 ES5 语法（var/function），供 tools.html 的旧内核与 node --check 直接校验。 */
(function () {
  var H = window.__nexH;
  if (!H) return;

  var VOWEL = 'vowel';
  var CONS = 'consonant';
  function W(w, ipa, cn) { return { w: w, ipa: ipa, cn: cn } }

  var DATA = [
    // ---------- 20 元音：7 短 + 4 长 + 8 双 + 1 三 ----------
    {
      sym: 'ɪ', type: '短元音', cat: VOWEL,
      words: [W('ship', '/ʃɪp/', '船'), W('sit', '/sɪt/', '坐')],
      tip: '短促、松弛：舌前部略抬，比 /iː/ 低一档；嘴角微展，不要拖长。',
      spell: 'i（ship）、y（city）、e（pretty）、ui（build）',
      note: '最小对立：ship /ʃɪp/ 船 ≠ sheep /ʃiːp/ 羊；别把短音读成长音。'
    },
    {
      sym: 'e', type: '短元音', cat: VOWEL,
      words: [W('bed', '/bed/', '床'), W('ten', '/ten/', '十')],
      tip: '舌前部中等抬起，开口比 /ɪ/ 大、比 /æ/ 小；嘴角略向两边。',
      spell: 'e（bed）、ea（head）、a（many）、ie（friend）',
      note: '美式音标通常写作 /ɛ/；英式教材多写 /e/，是同一个音。'
    },
    {
      sym: 'æ', type: '短元音', cat: VOWEL,
      words: [W('cat', '/kæt/', '猫'), W('hand', '/hænd/', '手')],
      tip: '下巴放低，舌前部低抬，嘴角向两边拉开；开口明显大于 /e/。',
      spell: 'a（cat）；英式在 f、s、θ 等前常写 /ɑː/（bath、dance）',
      extra: 'dance',
      note: 'dance 英 /dɑːns/、美 /dæns/；英式部分词用长 /ɑː/，美式统一用 /æ/。'
    },
    {
      sym: 'ʌ', type: '短元音', cat: VOWEL,
      words: [W('cup', '/kʌp/', '杯子'), W('love', '/lʌv/', '爱')],
      tip: '短促、不卷舌：舌中部居中略后，开口中等；唇自然放松。',
      spell: 'u（cup）、o（come）、ou（country）、oo（blood）',
      note: '美式 /ʌ/ 与 /ə/ 舌位接近，但 /ʌ/ 出现在重读音节；英式不发卷舌音。'
    },
    {
      sym: 'ɒ', type: '短元音', cat: VOWEL,
      words: [W('hot', '/hɒt/', '热的'), W('dog', '/dɒɡ/', '狗')],
      tip: '英式短元音：舌后部低，唇稍圆但不紧张；开口大于 /ɔː/。',
      spell: 'o（hot）、a（want）、au（because）',
      note: '英式 hot /hɒt/、dog /dɒɡ/；美式多读 /hɑːt/、/dɔːɡ/，即 /ɒ/ 并入 /ɑː/ 或 /ɔː/。'
    },
    {
      sym: 'ʊ', type: '短元音', cat: VOWEL,
      words: [W('book', '/bʊk/', '书'), W('good', '/ɡʊd/', '好的')],
      tip: '短促、松弛：舌后部略抬，唇稍圆但不前突；与 /uː/ 构成长短对。',
      spell: 'oo（book）、u（put）、ou（could）、o（woman）',
      note: '不要把 book 读成 /buːk/；/ʊ/ 短而松，/uː/ 长而紧。'
    },
    {
      sym: 'ə', type: '短元音', cat: VOWEL,
      words: [W('about', '/əˈbaʊt/', '关于'), W('teacher', '/ˈtiːtʃə/', '老师')],
      tip: '最放松的央元音：舌、唇都不用力，声音短而轻；只出现在非重读音节。',
      spell: 'a（about）、e（teacher）、o（today）、er（water）、or（doctor）',
      note: '同舌位的重读长音是 /ɜː/：bird 英 /bɜːd/ 美 /bɝːd/、work /wɜːk/；本表并入本条展示。',
      altLabel: '同舌位重读长音 /ɜː/',
      alt: [W('bird', '英 /bɜːd/ 美 /bɝːd/', '鸟'), W('work', '/wɜːk/', '工作')],
      extra: 'bird work ɜː ɝ'
    },
    {
      sym: 'iː', type: '长元音', cat: VOWEL,
      words: [W('see', '/siː/', '看见'), W('tea', '/tiː/', '茶')],
      tip: '舌前部高抬，嘴角向两边展开，声音拉长且紧张；比 /ɪ/ 更高更前。',
      spell: 'ee（see）、ea（tea）、ie（field）、e（he）、y（city）',
      extra: 'sheep',
      note: '美式也常把长音记作 /i/；ship /ʃɪp/ 与 sheep /ʃiːp/ 只差长短，要拉开。'
    },
    {
      sym: 'ɑː', type: '长元音', cat: VOWEL,
      words: [W('car', '英 /kɑː/ 美 /kɑːr/', '汽车'), W('father', '英 /ˈfɑːðə/ 美 /ˈfɑːðər/', '父亲')],
      tip: '口张大，舌后部低，声带振动；英式不卷舌，美式词尾常带 r。',
      spell: 'a（father）、ar（car）、al（calm）、ear（heart）',
      extra: 'dance',
      note: 'dance 英 /dɑːns/、美 /dæns/；car 英 /kɑː/、美 /kɑːr/。美式 hot 也用 /ɑː/，英式则是 /ɒ/。'
    },
    {
      sym: 'ɔː', type: '长元音', cat: VOWEL,
      words: [W('law', '/lɔː/', '法律'), W('thought', '/θɔːt/', '想法')],
      tip: '舌后部抬起，双唇收圆并略前突，声音拉长；比 /ɒ/ 更紧、更圆。',
      spell: 'aw（law）、or（fork）、au（author）、ough（thought）、oor（door）',
      extra: 'door',
      note: '美式常读 /ɔː/ 或并入 /ɑː/（cot-caught merger）；door 美 /dɔːr/ 带卷舌。'
    },
    {
      sym: 'uː', type: '长元音', cat: VOWEL,
      words: [W('food', '/fuːd/', '食物'), W('blue', '/bluː/', '蓝色')],
      tip: '舌后部高抬，双唇收圆前突，声音拉长且紧张；与 /ʊ/ 构成长短对。',
      spell: 'oo（food）、u（rule）、ue（blue）、ew（new）、o（do）',
      extra: 'news',
      note: 'news 英 /njuːz/、美 /nuːz/（美式常省 /j/）；短音 /ʊ/ 见 book /bʊk/。'
    },
    {
      sym: 'eɪ', type: '双元音', cat: VOWEL,
      words: [W('day', '/deɪ/', '天'), W('name', '/neɪm/', '名字')],
      tip: '从 /e/ 滑向 /ɪ/，前重后轻，整体一个音节；不要读成单 /e/。',
      spell: 'a_e（name）、ai（rain）、ay（day）、ea（break）、eigh（eight）',
      note: '美式 /eɪ/ 的起点更靠前、更接近 /ɛ/；结尾不要拖成 /iː/。'
    },
    {
      sym: 'aɪ', type: '双元音', cat: VOWEL,
      words: [W('time', '/taɪm/', '时间'), W('my', '/maɪ/', '我的')],
      tip: '从低央 /a/ 滑向 /ɪ/，口型由大变小，前重后轻。',
      spell: 'i_e（time）、i（hi）、y（my）、igh（night）、uy（buy）',
      note: '美式起点更靠前；后面接 /ə/ 时可组成三元音 /aɪə/（fire）。'
    },
    {
      sym: 'ɔɪ', type: '双元音', cat: VOWEL,
      words: [W('boy', '/bɔɪ/', '男孩'), W('coin', '/kɔɪn/', '硬币')],
      tip: '从圆唇的 /ɔ/ 滑向扁唇的 /ɪ/，唇形由圆到展。',
      spell: 'oi（coin）、oy（boy）、uoy（buoy）',
      note: '英美差异不大；不要读成 /ɔː/ 或 /aɪ/。'
    },
    {
      sym: 'aʊ', type: '双元音', cat: VOWEL,
      words: [W('now', '/naʊ/', '现在'), W('house', '/haʊs/', '房子')],
      tip: '从低央 /a/ 滑向 /ʊ/，口型由大收到圆，前重后轻。',
      spell: 'ou（house）、ow（now）、ough（plough）',
      note: '美式起点更靠前；本表按通用音标，不列地方口音的升调变体。'
    },
    {
      sym: 'əʊ', type: '双元音', cat: VOWEL,
      words: [W('go', '/ɡəʊ/', '去'), W('home', '/həʊm/', '家')],
      tip: '从 /ə/ 滑向 /ʊ/，起始轻而中性，结尾收圆；前轻后重。',
      spell: 'o（go）、o_e（home）、oa（boat）、ow（know）',
      note: '美式写作 /oʊ/，起始更圆、更靠后；英式 /əʊ/ 起点更中性。'
    },
    {
      sym: 'ɪə', type: '双元音', cat: VOWEL,
      words: [W('near', '英 /nɪə/ 美 /nɪr/', '近的'), W('idea', '英 /aɪˈdɪə/ 美 /aɪˈdiːə/', '主意')],
      tip: '从 /ɪ/ 滑向 /ə/，前重后轻；英式结尾不卷舌。',
      spell: 'ea（near）、ear（hear）、ere（here）、ier（bier）',
      note: '美式常带 r：near /nɪr/、here /hɪr/；英式不卷舌。idea 在美式常读 /aɪˈdiːə/。'
    },
    {
      sym: 'eə', type: '双元音', cat: VOWEL,
      words: [W('hair', '英 /heə/ 美 /her/', '头发'), W('care', '英 /keə/ 美 /ker/', '关心')],
      tip: '从 /e/ 滑向 /ə/，开口由中到大再放松；英式结尾不卷舌。',
      spell: 'air（hair）、are（care）、ear（bear）、ere（there）',
      note: '美式带 r：hair /her/、care /ker/；现代英式也有并入 /ɔː/ 的口音。'
    },
    {
      sym: 'ʊə', type: '双元音', cat: VOWEL,
      words: [W('tour', '英 /tʊə/ 美 /tʊr/', '旅行'), W('sure', '英 /ʃʊə/ 美 /ʃʊr/', '确定的')],
      tip: '从 /ʊ/ 滑向 /ə/，双唇由圆到放松；现代英式常并入 /ɔː/。',
      spell: 'oor（poor）、our（tour）、ure（sure）',
      note: '现代英式 tour /tɔː/、sure /ʃɔː/ 很常见；美式 /tʊr/、/ʃʊr/ 带卷舌。'
    },
    {
      sym: 'aɪə', type: '三元音', cat: VOWEL,
      words: [W('fire', '英 /ˈfaɪə/ 美 /ˈfaɪr/', '火'), W('tired', '英 /ˈtaɪəd/ 美 /ˈtaɪərd/', '累的')],
      tip: '/a/→/ɪ/→/ə/ 三连滑，中间的 /ɪ/ 很短，整体仍是一个音节；前重后轻。',
      spell: 'ire（fire）、yre（pyre）、ier（flier）',
      note: '美式带 r：fire /ˈfaɪr/；同类 /aʊə/（our /ˈaʊə/）未单列，可与 /aʊ/、/ə/ 对照。三元音不在「双元音」筛选里，请用「全部」或「元音」。'
    }
    ,
    // ---------- 24 辅音：6 爆破 + 9 摩擦 + 2 破擦 + 3 鼻 + 1 边 + 2 半元音 + 1 近音 ----------
    {
      sym: 'p', type: '爆破音', cat: CONS,
      words: [W('pen', '/pen/', '钢笔'), W('apple', '/ˈæpl/', '苹果')],
      tip: '双唇紧闭后突然放开，词首送气明显；声带不振动。',
      spell: 'p（pen）、pp（apple）',
      note: '词尾 /p/ 常只做口型、轻微送气（stop）；不要多加元音读成 /pə/。'
    },
    {
      sym: 'b', type: '爆破音', cat: CONS,
      words: [W('book', '/bʊk/', '书'), W('job', '/dʒɒb/', '工作')],
      tip: '双唇闭合后放开，不送气；声带振动，喉部有麻感。',
      spell: 'b（book）、bb（rabbit）',
      note: '词尾 /b/ 要收住，不要拖成 /bə/；job 美 /dʒɑːb/。'
    },
    {
      sym: 't', type: '爆破音', cat: CONS,
      words: [W('tea', '/tiː/', '茶'), W('water', '英 /ˈwɔːtə/ 美 /ˈwɔːtər/', '水')],
      tip: '舌尖抵上齿龈后突然放开，词首送气；声带不振动。',
      spell: 't（tea）、tt（letter）、ed（worked）',
      note: '美式 water 的 t 常读闪音 [ɾ]，听感接近 d；英式词尾 t 常用喉塞音。'
    },
    {
      sym: 'd', type: '爆破音', cat: CONS,
      words: [W('dog', '/dɒɡ/', '狗'), W('dad', '/dæd/', '爸爸')],
      tip: '舌尖抵上齿龈后放开，不送气；声带振动。',
      spell: 'd（dog）、dd（ladder）、ed（played）',
      note: 'dog 英 /dɒɡ/、美 /dɔːɡ/；词尾 /d/ 要轻收，不要加 /ə/。'
    },
    {
      sym: 'k', type: '爆破音', cat: CONS,
      words: [W('cat', '/kæt/', '猫'), W('book', '/bʊk/', '书')],
      tip: '舌后部抵软腭后放开，词首送气；声带不振动。',
      spell: 'k（key）、c（cat）、ck（book）、ch（school）、q（queen）',
      note: '词首 /k/ 送气；/s/ 后的 /k/ 不送气（sky 听起来接近 /sk/ 而非 /skʰ/）。'
    },
    {
      sym: 'ɡ', type: '爆破音', cat: CONS,
      words: [W('go', '/ɡəʊ/', '去'), W('big', '/bɪɡ/', '大的')],
      tip: '舌后部抵软腭后放开，不送气；声带振动。',
      spell: 'g（go）、gg（bigger）、gh（ghost）',
      note: 'go 美 /ɡoʊ/；注意字母 g 在 giant 中读 /dʒ/，不是 /ɡ/。'
    },
    {
      sym: 'f', type: '摩擦音', cat: CONS,
      words: [W('fish', '/fɪʃ/', '鱼'), W('coffee', '/ˈkɒfi/', '咖啡')],
      tip: '上齿轻触下唇，气流从窄缝摩擦而出；声带不振动。',
      spell: 'f（fish）、ff（coffee）、ph（phone）、gh（laugh）',
      note: 'coffee 美 /ˈkɔːfi/ 或 /ˈkɑːfi/；下唇不要咬太紧，否则容易发成 /p/。'
    },
    {
      sym: 'v', type: '摩擦音', cat: CONS,
      words: [W('very', '/ˈveri/', '非常'), W('love', '/lʌv/', '爱')],
      tip: '上齿轻触下唇，摩擦出声且声带振动；唇齿位置与 /f/ 相同。',
      spell: 'v（very）、f（of）、vv（navvy）',
      note: '不要读成 /w/（very ≠ wery）；词尾 /v/ 要出声，love 不要读成 /lʌf/。'
    },
    {
      sym: 'θ', type: '摩擦音', cat: CONS,
      words: [W('think', '/θɪŋk/', '想'), W('bath', '英 /bɑːθ/ 美 /bæθ/', '洗澡')],
      tip: '舌尖轻放在上下齿之间，气流从缝隙摩擦而出；声带不振动。',
      spell: 'th（think、bath）',
      note: '不要读成 /s/ 或 /f/；bath 英 /bɑːθ/、美 /bæθ/。'
    },
    {
      sym: 'ð', type: '摩擦音', cat: CONS,
      words: [W('this', '/ðɪs/', '这个'), W('mother', '英 /ˈmʌðə/ 美 /ˈmʌðər/', '母亲')],
      tip: '舌尖轻放上下齿之间，摩擦且声带振动；与 /θ/ 口型相同。',
      spell: 'th（this、mother）',
      note: 'this 的 th 要出声；不要读成 /z/ 或 /d/。'
    },
    {
      sym: 's', type: '摩擦音', cat: CONS,
      words: [W('sun', '/sʌn/', '太阳'), W('bus', '/bʌs/', '公交车')],
      tip: '舌尖接近上齿龈，气流从窄缝摩擦；声带不振动。',
      spell: 's（sun）、ss（class）、c（city）、sc（science）',
      note: '词尾 -s 在清音后读 /s/（cats），在浊音后读 /z/（dogs）。'
    },
    {
      sym: 'z', type: '摩擦音', cat: CONS,
      words: [W('zoo', '/zuː/', '动物园'), W('rose', '英 /rəʊz/ 美 /roʊz/', '玫瑰')],
      tip: '舌位同 /s/，但声带振动；摩擦声更浊。',
      spell: 'z（zoo）、zz（buzz）、s（is）、se（rose）',
      note: 'rose 英 /rəʊz/、美 /roʊz/；不要读成 /s/，否则 rose 会变成 ross。'
    },
    {
      sym: 'ʃ', type: '摩擦音', cat: CONS,
      words: [W('she', '/ʃiː/', '她'), W('fish', '/fɪʃ/', '鱼')],
      tip: '舌前部靠近硬腭，双唇略前突，气流摩擦；声带不振动。',
      spell: 'sh（she）、ti（nation）、ci（special）、s（sure）',
      extra: 'sure',
      note: '不要读成 /s/；sure 英式常读 /ʃɔː/，美式 /ʃʊr/。'
    },
    {
      sym: 'ʒ', type: '摩擦音', cat: CONS,
      words: [W('measure', '英 /ˈmeʒə/ 美 /ˈmeʒər/', '测量'), W('vision', '/ˈvɪʒn/', '视力')],
      tip: '舌位同 /ʃ/，但声带振动；多出现在词中，词首很少。',
      spell: 's（measure）、si（vision）、ge（beige）',
      note: 'measure 英 /ˈmeʒə/、美 /ˈmeʒər/；不要读成 /z/ 或 /dʒ/。'
    },
    {
      sym: 'h', type: '摩擦音', cat: CONS,
      words: [W('hat', '/hæt/', '帽子'), W('hello', '英 /həˈləʊ/ 美 /həˈloʊ/', '你好')],
      tip: '声门打开，气流呼出，口型随后面元音变化；声带不振动。',
      spell: 'h（hat）、wh（who）',
      note: 'hello 英 /həˈləʊ/、美 /həˈloʊ/；hour、honest 的 h 不发音。'
    },
    {
      sym: 'tʃ', type: '破擦音', cat: CONS,
      words: [W('chair', '英 /tʃeə/ 美 /tʃer/', '椅子'), W('watch', '/wɒtʃ/', '手表')],
      tip: '舌尖抵齿龈后部，先完全堵住再摩擦放开，像 /t/ + /ʃ/ 连读；声带不振动。',
      spell: 'ch（chair）、tch（watch）、t（nature）',
      note: 'chair 英 /tʃeə/、美 /tʃer/；watch 英 /wɒtʃ/、美 /wɑːtʃ/。'
    },
    {
      sym: 'dʒ', type: '破擦音', cat: CONS,
      words: [W('job', '英 /dʒɒb/ 美 /dʒɑːb/', '工作'), W('bridge', '/brɪdʒ/', '桥')],
      tip: '口型同 /tʃ/，但声带振动，像 /d/ + /ʒ/ 连读；不送气。',
      spell: 'j（job）、g（giant）、dge（bridge）、d（soldier）',
      note: 'job 英 /dʒɒb/、美 /dʒɑːb/；字母 j 永远读 /dʒ/，不读 /j/。'
    },
    {
      sym: 'm', type: '鼻音', cat: CONS,
      words: [W('man', '/mæn/', '男人'), W('summer', '英 /ˈsʌmə/ 美 /ˈsʌmər/', '夏天')],
      tip: '双唇闭合，气流从鼻腔出，声带振动；词尾要闭住双唇。',
      spell: 'm（man）、mm（summer）、mb（lamb）',
      note: 'summer 英 /ˈsʌmə/、美 /ˈsʌmər/；lamb 的 b 不发音。'
    },
    {
      sym: 'n', type: '鼻音', cat: CONS,
      words: [W('no', '英 /nəʊ/ 美 /noʊ/', '不'), W('sun', '/sʌn/', '太阳')],
      tip: '舌尖抵上齿龈，气流从鼻腔出，声带振动。',
      spell: 'n（no）、nn（dinner）、kn（know）',
      note: 'no 英 /nəʊ/、美 /noʊ/；know 的 k 不发音。'
    },
    {
      sym: 'ŋ', type: '鼻音', cat: CONS,
      words: [W('sing', '/sɪŋ/', '唱歌'), W('long', '英 /lɒŋ/ 美 /lɔːŋ/', '长的')],
      tip: '舌后部抵软腭，气流从鼻腔出；词尾 -ng 只发鼻音，不再发 /ɡ/。',
      spell: 'ng（sing）、n（bank）',
      extra: 'finger singer',
      note: 'long 英 /lɒŋ/、美 /lɔːŋ/；finger /ˈfɪŋɡə/ 中间有 /ɡ/，与 singer /ˈsɪŋə/ 不同。'
    },
    {
      sym: 'l', type: '边音', cat: CONS,
      words: [W('leg', '/leɡ/', '腿'), W('milk', '/mɪlk/', '牛奶')],
      tip: '舌尖抵上齿龈，气流从舌两侧出；词尾暗 l 舌后部抬起，声音更沉。',
      spell: 'l（leg）、ll（bell）',
      note: '英式 milk 的 l 常弱化；美式词尾 l 更暗（feel 接近 /fiːɫ/）。'
    },
    {
      sym: 'j', type: '半元音', cat: CONS,
      words: [W('yes', '/jes/', '是'), W('music', '/ˈmjuːzɪk/', '音乐')],
      tip: '舌前部接近硬腭，快速滑向后面的元音，像很短的 /i/；声带振动。',
      spell: 'y（yes）、i（onion）、u（music）',
      extra: 'tune news',
      note: 'news 英 /njuːz/、美 /nuːz/；美式常省 /j/，tune 英 /tjuːn/、美 /tuːn/。'
    },
    {
      sym: 'w', type: '半元音', cat: CONS,
      words: [W('we', '/wiː/', '我们'), W('water', '英 /ˈwɔːtə/ 美 /ˈwɔːtər/', '水')],
      tip: '双唇收圆前突，快速滑向后面的元音，像很短的 /u/；声带振动。',
      spell: 'w（we）、wh（what）、u（quick）',
      note: 'water 英 /ˈwɔːtə/、美 /ˈwɔːtər/；wh 在多数口音中与 w 同音。'
    },
    {
      sym: 'r', type: '近音', cat: CONS,
      words: [W('red', '/red/', '红色'), W('car', '英 /kɑː/ 美 /kɑːr/', '汽车')],
      tip: '舌尖卷起或后缩但不碰上腭，气流不摩擦；声带振动。',
      spell: 'r（red）、rr（carrot）、wr（write）',
      note: '英式 car /kɑː/ 词尾不卷舌，美式 /kɑːr/ 卷舌；red 在英美都发 /r/。'
    }
  ];

  // ---------- 数据自检（导出给测试与页面状态用） ----------
  function auditData() {
    var seen = {}, dup = [], badWords = [], empty = [], byType = {}, byCat = { vowel: 0, consonant: 0 };
    var i, j, r, list, w;
    for (i = 0; i < DATA.length; i++) {
      r = DATA[i];
      if (seen[r.sym]) dup.push(r.sym);
      seen[r.sym] = true;
      if (!r.words || r.words.length < 2) badWords.push(r.sym);
      list = (r.words || []).concat(r.alt || []);
      for (j = 0; j < list.length; j++) {
        w = list[j];
        if (!w || !w.w || !w.ipa || !w.cn) empty.push(r.sym + '#' + (j + 1));
      }
      byType[r.type] = (byType[r.type] || 0) + 1;
      byCat[r.cat] = (byCat[r.cat] || 0) + 1;
    }
    var mono = (byType['短元音'] || 0) + (byType['长元音'] || 0);
    var vowels = byCat.vowel || 0, consonants = byCat.consonant || 0;
    var ok = DATA.length === 44 && vowels === 20 && consonants === 24 && mono === 11 &&
      (byType['双元音'] || 0) === 8 && (byType['三元音'] || 0) === 1 &&
      !dup.length && !badWords.length && !empty.length;
    return {
      count: DATA.length, uniqueSymbols: Object.keys(seen).length,
      vowels: vowels, consonants: consonants,
      monophthongs: mono, diphthongs: byType['双元音'] || 0, triphthongs: byType['三元音'] || 0,
      duplicates: dup, rowsWithLessThan2Words: badWords, emptyFields: empty,
      byType: byType, ok: ok
    };
  }

  var AUDIT = auditData();
  if (!AUDIT.ok && window.console && window.console.error) window.console.error('英语音标数据自检失败', AUDIT);

  var TYPE_KEY = {
    '短元音': 'short', '长元音': 'long', '双元音': 'diph', '三元音': 'tri',
    '爆破音': 'plosive', '摩擦音': 'fric', '破擦音': 'affr', '鼻音': 'nasal',
    '边音': 'lat', '半元音': 'semi', '近音': 'approx'
  };

  var FILTERS = {
    all: { label: '全部', test: function () { return true } },
    vowel: { label: '元音', test: function (r) { return r.cat === VOWEL } },
    consonant: { label: '辅音', test: function (r) { return r.cat === CONS } },
    diph: { label: '双元音', test: function (r) { return r.type === '双元音' } }
  };

  window.__phonetics = {
    COUNT: DATA.length, data: DATA, audit: auditData, filters: FILTERS
  };

  H.def('英语音标速查', '生活工具', '44 个英语音素的符号、例词、发音要点与常见拼写，可搜索可朗读', 'ɪ', {
    title: '英语音标速查（44 音素 · 20 元音 / 24 辅音）',
    sample: 'ship',
    mount: function (el) {
      if (!el) return;
      while (el.firstChild) el.removeChild(el.firstChild);

      var CSS = [
        '.ph-wrap{display:block;color:#0b2a55;font-family:inherit}',
        '.real-body .ph-search{display:flex;align-items:center;gap:8px;margin:0;font-size:12px;color:#3c6399;white-space:normal}',
        '.ph-search-label{font-weight:800;color:#1262bb;white-space:nowrap}',
        '.real-body .ph-search input.ph-q{flex:1 1 auto;min-width:0;width:auto;min-height:44px;padding:11px 12px;font-size:16px;border-radius:10px}',
        '.real-body .ph-filters .ph-filter{min-height:44px;padding:10px 14px;border-radius:22px;border:1px solid #d7eaff;background:#eff7ff;color:#1262bb;font-size:12px;font-weight:700;cursor:pointer;touch-action:manipulation}',
        '.real-body .ph-filters .ph-filter[aria-pressed="true"]{background:linear-gradient(100deg,#218cff,#2f7bff);color:#fff;border-color:transparent;box-shadow:0 6px 14px rgba(49,138,255,.22)}',
        '.real-body .ph-filters .tool-copy{min-height:44px;padding:10px 12px}',
        '.ph-status{margin:10px 0 0;font-size:12px;line-height:1.7;color:#3c6399;background:#f3f9ff;border:1px solid #d7eaff;border-radius:10px;padding:9px 11px}',
        '.ph-status-err{color:#a32121;background:#fff1f1;border-color:#ffc9c9}',
        '.ph-grid{display:grid;grid-template-columns:1fr;gap:10px;margin-top:12px}',
        '@media(min-width:720px){.ph-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}',
        '@media(min-width:1180px){.ph-grid{grid-template-columns:repeat(3,minmax(0,1fr))}}',
        '.ph-card{border:1px solid #d7eaff;border-radius:14px;background:rgba(255,255,255,.88);padding:12px;min-width:0;box-shadow:0 3px 12px rgba(40,103,201,.06)}',
        '.ph-card-head{display:flex;align-items:center;gap:8px;flex-wrap:wrap}',
        '.ph-ipa{font-size:24px;font-weight:800;letter-spacing:.5px;line-height:1.2;font-family:ui-monospace,Menlo,Consolas,"Segoe UI",monospace;color:#0b2a55}',
        '.ph-badge{font-size:11px;font-weight:700;border-radius:999px;padding:3px 8px;border:1px solid transparent;white-space:nowrap}',
        '.ph-badge-short,.ph-badge-long{background:#e7f1ff;color:#1262bb;border-color:#cfe4ff}',
        '.ph-badge-diph,.ph-badge-tri{background:#f0e9ff;color:#6236c9;border-color:#ddcfff}',
        '.ph-badge-plosive,.ph-badge-fric,.ph-badge-affr{background:#e6faf4;color:#007a63;border-color:#c6f0e6}',
        '.ph-badge-nasal,.ph-badge-lat,.ph-badge-semi,.ph-badge-approx{background:#fff1e2;color:#a65100;border-color:#ffdfc0}',
        '.real-body .ph-card button.ph-say{margin-left:auto;min-height:44px;padding:10px 12px;border-radius:10px;border:1px solid #cfe4ff;background:#f3f9ff;color:#1262bb;font-size:12px;font-weight:700;cursor:pointer}',
        '.real-body .ph-card button.ph-say:disabled{opacity:.55;cursor:not-allowed}',
        '.ph-words{list-style:none;margin:10px 0 0;padding:0;display:grid;gap:5px}',
        '.ph-words li{font-size:13px;line-height:1.55;display:flex;flex-wrap:wrap;gap:6px;align-items:baseline;min-width:0}',
        '.ph-word{font-weight:800;color:#0b2a55}',
        '.ph-word-ipa{font-family:ui-monospace,Menlo,Consolas,monospace;color:#2f6fb5;font-size:12px}',
        '.ph-cn{color:#55769c;font-size:12px}',
        '.ph-line{margin:8px 0 0;font-size:12px;line-height:1.7;color:#3c6399}',
        '.ph-k{font-weight:800;color:#1262bb;margin-right:4px}',
        '.ph-note{color:#6a4a12}',
        '.ph-alt{margin:6px 0 0;font-size:12px;line-height:1.6;color:#6236c9}',
        '.ph-hl{background:#ffe58a;color:inherit;border-radius:3px;padding:0 2px}',
        '.ph-empty{margin-top:12px;padding:12px;border:1px dashed #cfe4ff;border-radius:12px;background:#f8fcff;color:#55769c;font-size:12px;line-height:1.7}',
        '.ph-empty[hidden]{display:none}',
        '.ph-foot{margin-top:12px;font-size:12px;line-height:1.75;color:#55769c;background:#f8fcff;border:1px solid #e3f0ff;border-radius:12px;padding:10px 12px}',
        '.ph-voice-err{color:#a32121;background:#fff1f1;border-color:#ffc9c9}',
        '.ph-foot b{color:#0b2a55}',
        'html.dark .ph-card{background:rgba(15,26,40,.9);border-color:#24384f}',
        'html.dark .ph-ipa,html.dark .ph-word{color:#dbe7f7}',
        'html.dark .ph-status,html.dark .ph-foot,html.dark .ph-empty{background:#0f1a28;border-color:#24384f;color:#9fb4cf}',
        'html.dark .real-body .ph-filters .ph-filter{background:#16283c;color:#9fc6ff;border-color:#26405c}',
        'html.dark .real-body .ph-filters .ph-filter[aria-pressed="true"]{background:linear-gradient(100deg,#218cff,#2f7bff);color:#fff}',
        'html.dark .real-body .ph-card button.ph-say{background:#16283c;color:#9fc6ff;border-color:#26405c}',
        'html.dark .ph-note{color:#e7c27a}',
        'html.dark .ph-hl{background:#8a6a00;color:#fff}'
      ].join('\n');

      var state = { filter: 'all' };
      var voiceOK = false;
      try {
        voiceOK = !!(window.speechSynthesis && typeof window.speechSynthesis.speak === 'function' &&
          typeof window.SpeechSynthesisUtterance === 'function');
      } catch (e) { voiceOK = false }

      function E(tag, cls, text) {
        var n = document.createElement(tag);
        if (cls) n.className = cls;
        if (text != null) n.textContent = String(text);
        return n;
      }
      function add(parent, child) { parent.appendChild(child); return child }
      function attr(n, k, v) { n.setAttribute(k, v); return n }
      function clear(n) { while (n.firstChild) n.removeChild(n.firstChild) }

      // 归一化：大小写、i: → iː、/…/ 括号、IPA 的 ɡ/ɹ 变体、空格与重音符号
      function norm(s) {
        s = String(s == null ? '' : s).toLowerCase();
        s = s.replace(/[：:]/g, 'ː');
        s = s.replace(/ɡ/g, 'g').replace(/ɹ/g, 'r');
        s = s.replace(/[\s\/\[\]]+/g, '');
        s = s.replace(/^[ˈˌ']+/, '').replace(/[ˈˌ']+$/, '');
        return s;
      }
      function looksLikeSym(q) {
        // /ɜː/ 并入了 /ə/ 卡片（bird、work 在 alt 里），要允许它走例词/IPA 匹配
        if (/^ɜ/.test(q)) return false;
        return /[ːæɪʊəɒʌʃʒθðŋɡɜɑɔɹɾ]/.test(q);
      }

      function scoreRow(r, q, symOnly) {
        if (!q) return 0;
        var sym = norm(r.sym), best = -1, i, w, t;
        if (sym === q) return 0;
        if (sym.indexOf(q) >= 0) return 1;
        if (symOnly) return -1;
        for (i = 0; i < r.words.length; i++) {
          w = r.words[i];
          t = norm(w.w);
          if (t === q) return 2;
          if (t.indexOf(q) === 0) best = best < 0 ? 3 : Math.min(best, 3);
          else if (t.indexOf(q) >= 0) best = best < 0 ? 4 : Math.min(best, 4);
          t = norm(w.ipa);
          if (t.indexOf(q) >= 0) best = best < 0 ? 5 : Math.min(best, 5);
        }
        if (r.alt) {
          for (i = 0; i < r.alt.length; i++) {
            w = r.alt[i];
            t = norm(w.w);
            if (t === q) best = best < 0 ? 2 : Math.min(best, 2);
            else if (t.indexOf(q) >= 0) best = best < 0 ? 4 : Math.min(best, 4);
            t = norm(w.ipa);
            if (t.indexOf(q) >= 0) best = best < 0 ? 5 : Math.min(best, 5);
          }
        }
        if (r.extra) {
          t = norm(r.extra);
          if (t.indexOf(q) >= 0) best = best < 0 ? 4 : Math.min(best, 4);
        }
        t = norm(r.spell);
        if (t.indexOf(q) >= 0) best = best < 0 ? 6 : Math.min(best, 6);
        t = norm(r.type);
        if (t.indexOf(q) >= 0) best = best < 0 ? 7 : Math.min(best, 7);
        return best;
      }

      function selectRows(filterKey, q) {
        var f = FILTERS[filterKey], symOnly = looksLikeSym(q), out = [], rows = [], i, r, s;
        for (i = 0; i < DATA.length; i++) {
          r = DATA[i];
          if (f && !f.test(r)) continue;
          s = scoreRow(r, q, symOnly);
          if (q && s < 0) continue;
          out.push({ r: r, s: s, i: i });
        }
        if (q) out.sort(function (a, b) { return a.s - b.s || a.i - b.i });
        for (i = 0; i < out.length; i++) rows.push(out[i].r);
        return rows;
      }

      function countFilter(key) {
        var f = FILTERS[key], n = 0, i;
        for (i = 0; i < DATA.length; i++) if (f.test(DATA[i])) n++;
        return n;
      }

      // 把命中的子串包成 <mark>，其余仍用文本节点，避免 innerHTML 拼接
      function putText(parent, text, q) {
        text = String(text == null ? '' : text);
        if (!q) { parent.appendChild(document.createTextNode(text)); return }
        var low = text.toLowerCase(), from = 0, idx;
        while ((idx = low.indexOf(q, from)) >= 0) {
          if (idx > from) parent.appendChild(document.createTextNode(text.slice(from, idx)));
          var mark = document.createElement('mark');
          mark.className = 'ph-hl';
          mark.textContent = text.slice(idx, idx + q.length);
          parent.appendChild(mark);
          from = idx + q.length;
        }
        if (from < text.length) parent.appendChild(document.createTextNode(text.slice(from)));
      }

      function pickVoice(syn) {
        try {
          var vs = syn.getVoices ? syn.getVoices() : [], i;
          for (i = 0; i < vs.length; i++) {
            if (vs[i] && /^en([-_]|$)/i.test(vs[i].lang || '')) return vs[i];
          }
        } catch (e) { }
        return null;
      }

      function voiceFail(e) {
        var name = (e && e.name) ? e.name : 'SpeechError';
        var msg = (e && e.message) ? e.message : String(e);
        setVoiceNote('朗读失败：浏览器没有完成语音合成。下一步：先点一下页面再试；仍失败请检查系统英语语音包，或换 Chrome / Edge。原始信息：' + name + '：' + msg, true);
      }

      function speakRow(row) {
        if (!voiceOK) {
          setVoiceNote('朗读不可用：当前浏览器没有 speechSynthesis 或 SpeechSynthesisUtterance，按钮已禁用。下一步：换 Chrome、Edge 或 Safari，或改用系统词典听发音。', true);
          return;
        }
        var syn = window.speechSynthesis;
        try {
          if (syn.cancel) syn.cancel();
          var v = pickVoice(syn), words = [], i, word, u;
          for (i = 0; i < row.words.length; i++) {
            word = row.words[i].w;
            words.push(word);
            u = new window.SpeechSynthesisUtterance(word);
            u.lang = (v && v.lang) ? v.lang : 'en-US';
            u.rate = 0.8;
            u.pitch = 1;
            if (v) u.voice = v;
            u.onerror = function (ev) {
              var code = (ev && ev.error) ? ev.error : 'unknown';
              if (code === 'interrupted' || code === 'canceled') return;
              voiceFail({ name: 'SpeechSynthesisError', message: '语音合成返回 ' + code });
            };
            syn.speak(u);
          }
          setVoiceNote('正在朗读：' + words.join('、') + '。若没有声音，请检查系统是否安装英语语音包，或先点一下页面再试。');
        } catch (e) {
          voiceFail(e);
        }
      }

      function card(r, q) {
        var i;
        var c = E('article', 'ph-card');
        attr(c, 'role', 'listitem');
        attr(c, 'data-sym', r.sym);
        attr(c, 'data-type', r.type);
        attr(c, 'data-cat', r.cat);

        var head = add(c, E('div', 'ph-card-head'));
        var ipa = add(head, E('span', 'ph-ipa'));
        putText(ipa, '/' + r.sym + '/', q);
        var badge = add(head, E('span', 'ph-badge ph-badge-' + (TYPE_KEY[r.type] || 'other')));
        putText(badge, r.type, q);
        var say = add(head, E('button', 'ph-say', '朗读例词'));
        say.type = 'button';
        attr(say, 'aria-label', '朗读例词 ' + r.words.map(function (w) { return w.w }).join('、'));
        say.disabled = !voiceOK;
        say.title = voiceOK ? '用浏览器语音合成朗读例词' : '当前浏览器不支持 speechSynthesis';
        say.onclick = function () { speakRow(r) };

        var ul = add(c, E('ul', 'ph-words'));
        for (i = 0; i < r.words.length; i++) {
          var li = add(ul, E('li'));
          putText(add(li, E('b', 'ph-word')), r.words[i].w, q);
          putText(add(li, E('span', 'ph-word-ipa')), r.words[i].ipa, q);
          putText(add(li, E('span', 'ph-cn')), r.words[i].cn, q);
        }
        if (r.alt) {
          var alt = add(c, E('p', 'ph-alt'));
          add(alt, E('span', 'ph-k', r.altLabel || '另见'));
          for (i = 0; i < r.alt.length; i++) {
            if (i) alt.appendChild(document.createTextNode('；'));
            putText(alt, r.alt[i].w + ' ' + r.alt[i].ipa + '（' + r.alt[i].cn + '）', q);
          }
        }
        var tip = add(c, E('p', 'ph-line'));
        add(tip, E('span', 'ph-k', '发音要点'));
        putText(tip, r.tip, q);
        var sp = add(c, E('p', 'ph-line'));
        add(sp, E('span', 'ph-k', '常见拼写'));
        putText(sp, r.spell, q);
        if (r.note) {
          var nt = add(c, E('p', 'ph-line ph-note'));
          add(nt, E('span', 'ph-k', '英美 / 提示'));
          putText(nt, r.note, q);
        }
        return c;
      }

      var wrap = add(el, E('div', 'ph-wrap'));
      var style = add(wrap, E('style'));
      style.textContent = CSS;

      var search = add(wrap, E('label', 'ph-search'));
      add(search, E('span', 'ph-search-label', '搜索'));
      var input = add(search, E('input', 'tool-in ph-q'));
      input.type = 'search';
      input.value = '';
      attr(input, 'placeholder', '符号或例词：iː / i: / ship / dance');
      attr(input, 'aria-label', '按音标符号或例词搜索');
      input.oninput = function () { render() };

      var bar = add(wrap, E('div', 'tool-bar ph-filters'));
      attr(bar, 'role', 'group');
      attr(bar, 'aria-label', '按类别筛选');
      var buttons = {}, keys = ['all', 'vowel', 'consonant', 'diph'], bi;
      for (bi = 0; bi < keys.length; bi++) {
        (function (key) {
          var b = add(bar, E('button', 'ph-filter'));
          b.type = 'button';
          attr(b, 'data-filter', key);
          attr(b, 'aria-pressed', key === 'all' ? 'true' : 'false');
          b.textContent = FILTERS[key].label + ' ' + countFilter(key);
          b.onclick = function () { setFilter(key) };
          buttons[key] = b;
        })(keys[bi]);
      }

      var status = add(wrap, E('p', 'ph-status'));
      attr(status, 'role', 'status');
      attr(status, 'aria-live', 'polite');
      var voiceNote = add(wrap, E('p', 'ph-foot ph-voice-note'));
      var grid = add(wrap, E('div', 'ph-grid'));
      attr(grid, 'role', 'list');
      var empty = add(wrap, E('p', 'ph-empty'));
      empty.hidden = true;
      var foot = add(wrap, E('p', 'ph-foot'));
      foot.textContent = '这是音素速查表，不是词典：只能按表内 44 个音素符号或例词检索，不能查任意单词的音标；同一个字母或拼写可能对应多个音素，具体单词请查词典。例词以英式音标为主，美式差异写在卡片里；朗读声音取决于系统语音包。音标体系：20 元音（11 单元音 + 8 双元音 + 1 三元音）+ 24 辅音；/ɜː/ 与 /ə/ 舌位相同，合并展示在 /ə/ 卡片。';

      function setVoiceNote(msg, isErr) {
        voiceNote.className = 'ph-foot ph-voice-note' + (isErr ? ' ph-voice-err' : '');
        voiceNote.textContent = msg;
      }

      function updateStatus(hits, pool, qDisplay) {
        status.className = 'ph-status';
        status.textContent = '命中 ' + hits + ' / ' + pool + ' 条 · 当前筛选：' + FILTERS[state.filter].label +
          ' · 搜索：' + (qDisplay ? '「' + qDisplay + '」' : '无') +
          '　（按符号或例词匹配；这是音素速查表，不是词典，不能查任意单词的音标）';
      }

      function render() {
        var raw = input.value == null ? '' : String(input.value);
        var q = norm(raw);
        var qDisplay = q ? raw.replace(/^\s+|\s+$/g, '') : '';
        var rows = selectRows(state.filter, q);
        var pool = countFilter(state.filter), i, k;
        clear(grid);
        for (i = 0; i < rows.length; i++) grid.appendChild(card(rows[i], q));
        empty.hidden = rows.length > 0;
        if (!rows.length) {
          empty.textContent = '没有匹配的音素或例词。试试只输入符号（iː / i: / ʃ）、表内例词（ship / dance），或切换上方筛选。本表只有 44 个音素，不能查任意单词的音标。';
        }
        updateStatus(rows.length, pool, qDisplay);
        for (k in buttons) {
          if (buttons.hasOwnProperty(k)) attr(buttons[k], 'aria-pressed', k === state.filter ? 'true' : 'false');
        }
      }

      function setFilter(key) {
        if (!Object.prototype.hasOwnProperty.call(FILTERS, key)) {
          status.className = 'ph-status ph-status-err';
          status.textContent = '筛选值「' + String(key) + '」无效：只支持 全部、元音、辅音、双元音 四个选项；列表未改变。';
          return false;
        }
        state.filter = key;
        render();
        return true;
      }

      render();
      if (voiceOK) {
        setVoiceNote('朗读：点卡片上的「朗读例词」，用浏览器内置 speechSynthesis 依次读例词；声音取决于系统英语语音包。');
      } else {
        setVoiceNote('朗读不可用：当前浏览器没有 speechSynthesis 或 SpeechSynthesisUtterance，朗读按钮已全部禁用。下一步：换 Chrome、Edge 或 Safari，或改用系统词典听发音。', true);
      }

      // 供 DOM 桩回放与人工调试；不影响门户正常使用
      el.__phonetics = {
        setFilter: setFilter,
        search: function (v) { input.value = v == null ? '' : String(v); render() },
        getFilter: function () { return state.filter },
        getRows: function () { return selectRows(state.filter, norm(input.value)) },
        input: input,
        grid: grid,
        status: status,
        voiceNote: voiceNote
      };
    }
  });
})();
