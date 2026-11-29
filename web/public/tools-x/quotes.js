/* NexTools 门户 · 生活工具 · 随机语录（全部取自公共领域古籍，本地随机，不联网）
 * 数据只收先秦至清代的典籍原句，标注出处；近现代作品有版权，不收录。 */
(function () {
  var H = window.__nexH;
  if (!H) return;

  var Q = [
    ['学而时习之，不亦说乎？', '《论语·学而》'],
    ['三人行，必有我师焉。', '《论语·述而》'],
    ['知之为知之，不知为不知，是知也。', '《论语·为政》'],
    ['己所不欲，勿施于人。', '《论语·卫灵公》'],
    ['工欲善其事，必先利其器。', '《论语·卫灵公》'],
    ['人无远虑，必有近忧。', '《论语·卫灵公》'],
    ['君子和而不同，小人同而不和。', '《论语·子路》'],
    ['不患人之不己知，患不知人也。', '《论语·学而》'],
    ['敏而好学，不耻下问。', '《论语·公冶长》'],
    ['逝者如斯夫，不舍昼夜。', '《论语·子罕》'],
    ['千里之行，始于足下。', '《老子·第六十四章》'],
    ['知人者智，自知者明。', '《老子·第三十三章》'],
    ['祸兮福之所倚，福兮祸之所伏。', '《老子·第五十八章》'],
    ['天下难事，必作于易；天下大事，必作于细。', '《老子·第六十三章》'],
    ['上善若水，水善利万物而不争。', '《老子·第八章》'],
    ['知足不辱，知止不殆。', '《老子·第四十四章》'],
    ['吾生也有涯，而知也无涯。', '《庄子·养生主》'],
    ['井蛙不可以语于海者，拘于虚也。', '《庄子·秋水》'],
    ['相濡以沫，不如相忘于江湖。', '《庄子·大宗师》'],
    ['不以物喜，不以己悲。', '范仲淹《岳阳楼记》'],
    ['先天下之忧而忧，后天下之乐而乐。', '范仲淹《岳阳楼记》'],
    ['天行健，君子以自强不息。', '《周易·乾卦》'],
    ['地势坤，君子以厚德载物。', '《周易·坤卦》'],
    ['穷则变，变则通，通则久。', '《周易·系辞下》'],
    ['满招损，谦受益。', '《尚书·大禹谟》'],
    ['玉不琢，不成器；人不学，不知道。', '《礼记·学记》'],
    ['凡事预则立，不预则废。', '《礼记·中庸》'],
    ['博学之，审问之，慎思之，明辨之，笃行之。', '《礼记·中庸》'],
    ['青，取之于蓝，而青于蓝。', '《荀子·劝学》'],
    ['不积跬步，无以至千里；不积小流，无以成江海。', '《荀子·劝学》'],
    ['锲而舍之，朽木不折；锲而不舍，金石可镂。', '《荀子·劝学》'],
    ['生于忧患，死于安乐。', '《孟子·告子下》'],
    ['得道者多助，失道者寡助。', '《孟子·公孙丑下》'],
    ['尽信书，则不如无书。', '《孟子·尽心下》'],
    ['富贵不能淫，贫贱不能移，威武不能屈。', '《孟子·滕文公下》'],
    ['路漫漫其修远兮，吾将上下而求索。', '屈原《离骚》'],
    ['尺有所短，寸有所长。', '屈原《卜居》'],
    ['前事不忘，后事之师。', '《战国策·赵策一》'],
    ['亡羊而补牢，未为迟也。', '《战国策·楚策四》'],
    ['不飞则已，一飞冲天；不鸣则已，一鸣惊人。', '《史记·滑稽列传》'],
    ['桃李不言，下自成蹊。', '《史记·李将军列传》'],
    ['人固有一死，或重于泰山，或轻于鸿毛。', '司马迁《报任安书》'],
    ['静以修身，俭以养德。', '诸葛亮《诫子书》'],
    ['非淡泊无以明志，非宁静无以致远。', '诸葛亮《诫子书》'],
    ['勿以恶小而为之，勿以善小而不为。', '《三国志·蜀书·先主传》'],
    ['读书百遍，其义自见。', '《三国志·魏书·王肃传》注'],
    ['海内存知己，天涯若比邻。', '王勃《送杜少府之任蜀州》'],
    ['欲穷千里目，更上一层楼。', '王之涣《登鹳雀楼》'],
    ['会当凌绝顶，一览众山小。', '杜甫《望岳》'],
    ['长风破浪会有时，直挂云帆济沧海。', '李白《行路难》'],
    ['天生我材必有用，千金散尽还复来。', '李白《将进酒》'],
    ['沉舟侧畔千帆过，病树前头万木春。', '刘禹锡《酬乐天扬州初逢席上见赠》'],
    ['不畏浮云遮望眼，自缘身在最高层。', '王安石《登飞来峰》'],
    ['纸上得来终觉浅，绝知此事要躬行。', '陆游《冬夜读书示子聿》'],
    ['问渠那得清如许？为有源头活水来。', '朱熹《观书有感》'],
    ['山重水复疑无路，柳暗花明又一村。', '陆游《游山西村》'],
    ['博观而约取，厚积而薄发。', '苏轼《稼说送张琥》'],
    ['不识庐山真面目，只缘身在此山中。', '苏轼《题西林壁》'],
    ['业精于勤，荒于嬉；行成于思，毁于随。', '韩愈《进学解》'],
    ['学如逆水行舟，不进则退。', '《增广贤文》'],
    ['书山有路勤为径，学海无涯苦作舟。', '《增广贤文》'],
    ['一年之计在于春，一日之计在于晨。', '《增广贤文》'],
    ['良药苦口利于病，忠言逆耳利于行。', '《孔子家语·六本》'],
    ['流水不腐，户枢不蠹。', '《吕氏春秋·尽数》'],
    ['察己则可以知人，察今则可以知古。', '《吕氏春秋·察今》'],
    ['独学而无友，则孤陋而寡闻。', '《礼记·学记》'],
    ['他山之石，可以攻玉。', '《诗经·小雅·鹤鸣》'],
    ['如切如磋，如琢如磨。', '《诗经·卫风·淇奥》'],
    ['投我以木桃，报之以琼瑶。', '《诗经·卫风·木瓜》'],
    ['祸患常积于忽微，而智勇多困于所溺。', '欧阳修《伶官传序》'],
    ['忧劳可以兴国，逸豫可以亡身。', '欧阳修《伶官传序》'],
    ['世之奇伟、瑰怪、非常之观，常在于险远。', '王安石《游褒禅山记》'],
    ['人生自古谁无死？留取丹心照汗青。', '文天祥《过零丁洋》'],
    ['风声雨声读书声，声声入耳；家事国事天下事，事事关心。', '顾宪成题东林书院联'],
    ['天下兴亡，匹夫有责。', '顾炎武《日知录》'],
    ['君子坦荡荡，小人长戚戚。', '《论语·述而》'],
    ['岁寒，然后知松柏之后凋也。', '《论语·子罕》'],
    ['德不孤，必有邻。', '《论语·里仁》'],
    ['见贤思齐焉，见不贤而内自省也。', '《论语·里仁》'],
    ['士不可以不弘毅，任重而道远。', '《论语·泰伯》']
  ];

  function idx(n) { return Math.floor(Math.random() * n) }
  function now() { return new Date().toLocaleString('zh-CN', { hour12: false }) }

  H.def('随机语录', '生活工具', '古籍名言随机抽取：论语/道德经/史记/唐诗等 80 条，本地数据不联网', '❝', {
    title: '随机语录（公共领域古籍 · 本地随机）',
    mount: function (el) {
      el.innerHTML = '<div class="tool-bar">'
        + '<label class="tool-lbl">范围 <select class="tool-sel q-source"><option value="all" selected>全部</option><option value="论语">《论语》</option><option value="老子">《老子》</option><option value="孟子">《孟子》</option><option value="庄子">《庄子》</option><option value="诗经">《诗经》</option><option value="诗词">诗词名句</option></select></label>'
        + '<button class="primary tool-run">抽一句</button><button class="tool-copy">复制</button><button class="tool-copy q-all">看全部出处</button>'
        + '</div>'
        + '<div class="tool-out q-card" style="min-height:120px;display:flex;flex-direction:column;justify-content:center;gap:10px">'
        + '<div class="q-text" style="font-size:20px;line-height:1.7"></div>'
        + '<div class="q-src" style="opacity:.65;font-size:13px"></div>'
        + '</div>'
        + '<pre class="tool-out q-list" style="display:none"></pre>';
      var $sel = el.querySelector('.q-source');
      var $run = el.querySelector('.tool-run');
      var $copy = el.querySelector('.tool-copy');
      var $all = el.querySelector('.q-all');
      var $card = el.querySelector('.q-card');
      var $text = el.querySelector('.q-text');
      var $src = el.querySelector('.q-src');
      var $list = el.querySelector('.q-list');
      var last = '';

      function pool() {
        var k = $sel.value;
        if (k === 'all') return Q;
        if (k === '诗词') return Q.filter(function (q) { return /李白|杜甫|王之涣|王勃|刘禹锡|王安石|陆游|朱熹|苏轼|文天祥|屈原/.test(q[1]) && /诗|词|楼|难|望岳|观书|游山|西林壁|零丁洋|离骚|卜居|东林书院/.test(q[1]) });
        if (k === '论语') return Q.filter(function (q) { return q[1].indexOf('论语') >= 0 });
        if (k === '老子') return Q.filter(function (q) { return q[1].indexOf('老子') >= 0 });
        if (k === '孟子') return Q.filter(function (q) { return q[1].indexOf('孟子') >= 0 });
        if (k === '庄子') return Q.filter(function (q) { return q[1].indexOf('庄子') >= 0 });
        if (k === '诗经') return Q.filter(function (q) { return q[1].indexOf('诗经') >= 0 });
        return Q;
      }

      function draw() {
        var P = pool();
        if (!P.length) { $text.textContent = '这个范围暂无条目'; $src.textContent = ''; return }
        var q = P[idx(P.length)];
        if (P.length > 1 && q[0] === last) q = P[(P.indexOf(q) + 1) % P.length];
        last = q[0];
        $text.textContent = '「' + q[0] + '」';
        $src.textContent = '—— ' + q[1];
        $card.style.display = '';
        $list.style.display = 'none';
        $copy.textContent = '复制';
        try { localStorage.setItem('nex_quote_last', JSON.stringify({ t: q[0], s: q[1], at: now() })) } catch (e) { }
      }

      $run.onclick = draw;
      $copy.onclick = function () {
        var s = $text.textContent + ' ' + $src.textContent;
        if ($text.textContent.indexOf('「') < 0) { toast('先抽一句'); return }
        if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(s).then(function () { toast('已复制') }, function () { toast('复制失败，请手动选中') });
        else toast('当前浏览器不支持自动复制，请手动选中');
      };
      $all.onclick = function () {
        var P = pool();
        $card.style.display = 'none';
        $list.style.display = '';
        $list.textContent = P.map(function (q, i) { return String(i + 1).padStart(2, '0') + '  ' + q[0] + '\n    —— ' + q[1] }).join('\n\n')
          + '\n\n共 ' + P.length + ' 条（全部为公共领域古籍，近现代作品未收录）。';
      };
      var saved = null;
      try { saved = JSON.parse(localStorage.getItem('nex_quote_last') || 'null') } catch (e) { }
      if (saved && saved.t) {
        $text.textContent = '「' + saved.t + '」';
        $src.textContent = '—— ' + saved.s + (saved.at ? '（上次 ' + saved.at + '）' : '');
      } else {
        draw();
      }
    }
  });
})();
