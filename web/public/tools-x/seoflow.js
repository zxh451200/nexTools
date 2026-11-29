/* NexTools 门户 · 分组 seoflow（SEO 与营销）
 * 零依赖、零外链：ES5, (function(){})(), H.def 注册，中文三层错误文案
 */
(function () {
  var H = (window.__nexH || {});
  if (!H.def) return;

  function sec(t) { return '【' + t + '】' }
  function L(k, v) { return '  ' + k + ': ' + v }
  function clip(s, n) { s = String(s == null ? '' : s); return s.length > n ? s.slice(0, n) + '…' : s }
  function err3(e, layer, note) {
    // 三层：层号 + 原因 + 建议（中文）
    var msg = e && e.message ? String(e.message) : String(e || '');
    return '第 ' + layer + ' 层失败：' + msg + (note ? ' → ' + note : '');
  }

  // ── AI 自动 SEO ────────────────────────────────────────────────
  H.def('AI 自动 SEO', '开发工具', '粘贴网页内容→AI 生成 title/meta/keywords/hreflang/JSON-LD；后端未实现时用 mock 演示完整管线', '🤖', {
    title: '粘贴正文，生成 SEO 元信息',
    samples: ['这是一篇关于人工智能在医疗领域应用的文章。随着深度学习技术的进步，AI 正在改变诊断流程和治疗方案...', '主要关键词用空格分隔'],
    sampleSel: ['生成 SEO 建议'],
    sample: '粘贴网页正文内容后点击“生成 SEO 建议”即可获得完整的 SEO 优化方案\n注：后端路由 /api/v1/portal/ai/seoflow 尚未实现，此处提供本地模拟模式演示完整管线',
    mount: function (el) {
      el.innerHTML = '<label class="tool-lbl">网页内容 <textarea class="tool-in" id="sfContent" rows="8" placeholder="粘贴要优化的网页内容..." aria-label="网页内容"></textarea></label>'
        + '<label class="tool-lbl">页面语言 <select class="tool-sel" id="sfLang" aria-label="页面语言"><option value="zh-CN" selected>简体中文 (zh-CN)</option><option value="en-US">英语 (en-US)</option><option value="ja-JP">日本語 (ja-JP)</option><option value="ko-KR">한국어 (ko-KR)</option></select></label>'
        + '<label class="tool-lbl">域名 <input class="tool-in" id="sfDomain" value="https://example.com" placeholder="当前域名" aria-label="域名"></label>'
        + '<div class="tool-bar"><button class="primary tool-run" id="sfRun">生成 SEO 建议</button><button class="tool-copy">复制结果</button><button class="tool-dl">下载 .md</button></div>'
        + '<pre class="tool-out" aria-label="SEO 建议结果"></pre>';

      var lastText = '', isMock = true;

      // Mock 数据生成器
      function mockSeo(content, lang, domain) {
        // 简单启发式：取前 20 字作为 title，提取常见关键词
        var plain = content.replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();
        var title = plain.slice(0, 25).replace(/[^\w\u4e00-\u9fa5a-zA-Z0-9\-\u3000-\u303f]/g, '') + ' - 专业解析';
        if (title.length > 60) title = title.slice(0, 57) + '...';
        var keywords = plain.match(/[\u4e00-\u9fa5]{2,}|[a-zA-Z0-9]{3,}/g) || [];
        var kwSet = {};
        keywords.forEach(function (k) { if (k.length >= 2 && !kwSet[k]) { kwSet[k] = 1; if (Object.keys(kwSet).length >= 8) return } });
        var kwArr = Object.keys(kwSet).slice(0, 8).join(', ');
        if (!kwArr) kwArr = '示例，关键词，自动生成';

        var metaDesc = plain.slice(0, 150).replace(/[^\w\u4e00-\u9fa5a-zA-Z0-9\-.,;:\u3000-\u303f]/g, '') + '...';
        if (metaDesc.length > 160) metaDesc = metaDesc.slice(0, 157) + '...';
        if (!metaDesc) metaDesc = '欢迎访问本网站，了解更多详细信息。';

        // JSON-LD skeleton（简化版 Article）
        var jsonLd = {
          '@context': 'https://schema.org',
          '@type': 'Article',
          'headline': title,
          'description': metaDesc.slice(0, 100),
          'inLanguage': lang,
          'wordCount': plain.split(/[\s\u4e00-\u9fa5]+/).length
        };

        // hreflang 列表
        var hreflangs = [
          { lang: 'zh-CN', url: domain + '/' },
          { lang: 'en-US', url: domain + '/en/' }
        ];

        return {
          generated_at: new Date().toISOString(),
          mock_mode: true, // 标记为模拟模式
          title: title,
          meta_description: metaDesc,
          keywords: kwArr,
          canonical_url: domain + window.location.pathname,
          og_tags: {
            'og:title': title,
            'og:description': metaDesc,
            'og:type': 'article',
            'og:url': domain + window.location.pathname
          },
          hreflangs: hreflangs,
          json_ld: jsonLd,
          word_count: plain.split(/[\s\u4e00-\u9fa5]+/).length,
          reading_time_min: Math.ceil(plain.split(/[\s\u4e00-\u9fa5]+/).length / 200) // 200 字/分钟
        };
      }

      async function callSeoFlow(content, lang, domain) {
        // 四层错误文案：网络/协议→后端→鉴权→业务
        var url = '/api/v1/portal/ai/seoflow';
        var opts = {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ content: content, language: lang, domain: domain })
        };
        try {
          var resp = await fetch(url, opts);
          if (!resp.ok) {
            var txt = '';
            try { txt = await resp.text() } catch (e) { txt = resp.status + ' ' + resp.statusText }
            if ([401, 403].includes(resp.status)) throw new Error('第 3 层鉴权失败：需要登录或 API Key');
            if (resp.status === 400) throw new Error('第 4 层参数问题：' + clip(txt, 50));
            throw new Error('第 2 层后端返回异常：HTTP ' + resp.status + ' → ' + clip(txt, 40));
          }
          var data = {};
          try { data = await resp.json() } catch (e) { throw new Error(err3(e, 2, '解析 JSON 失败')) }
          return data;
        } catch (err) {
          if (/fetch|network/i.test(String(err))) throw new Error('第 1 层网络异常：无法访问 ' + url + '，检查浏览器控制台与代理');
          throw err;
        }
      }

      async function generate() {
        var content = (el.querySelector('#sfContent').value || '').trim();
        var lang = el.querySelector('#sfLang').value;
        var domain = (el.querySelector('#sfDomain').value || '').trim();
        if (!content) throw new Error('第 1 层参数缺失：网页内容不能为空');
        if (!domain) domain = window.location.origin;

        var result = null;
        // 后端没有 /portal/ai/seoflow 时，第一次 404 后 6 小时内直接走本地模拟，
        // 不重复打一个必然 404 的接口（每次点击都在控制台留一条红字，用户会以为工具坏了）。
        var DOWN_KEY = 'nex_seoflow_down_at', downAt = 0;
        try { downAt = Number(localStorage.getItem(DOWN_KEY) || 0) } catch (e) { }
        if (downAt && Date.now() - downAt < 6 * 36e5) {
          isMock = true;
          result = mockSeo(content, lang, domain);
        } else {
          try {
            result = await callSeoFlow(content, lang, domain);
            isMock = false;
            try { localStorage.removeItem(DOWN_KEY) } catch (e) { }
          } catch (e) {
            var errMsg = String(e || '');
            if (/404|未找到|not found/i.test(errMsg) || /seoflow/i.test(errMsg)) {
              isMock = true;
              try { localStorage.setItem(DOWN_KEY, String(Date.now())) } catch (e2) { }
              result = mockSeo(content, lang, domain);
            } else {
              throw new Error('第 2 层后端异常：' + errMsg);
            }
          }
        }

        var lines = [];
        lines.push(sec('生成结果'));
        if (isMock) {
          lines.push(L('mode', '模拟模式（后端未提供 /api/v1/portal/ai/seoflow）'));
        }
        lines.push(L('generated_at', result.generated_at || new Date().toISOString()));
        lines.push('', sec('① 基础信息'));
        lines.push(L('page_title', result.title || '—'));
        lines.push(L('meta_description', result.meta_description || '—'));
        lines.push(L('keywords', result.keywords || '—'));
        lines.push(L('canonical_url', result.canonical_url || domain + window.location.pathname));
        lines.push('', sec('② Open Graph 标签'));
        if (result.og_tags) {
          for (var k in result.og_tags) { lines.push(L(k, result.og_tags[k])); }
        }
        lines.push('', sec('③ Hreflang（多语言版本）'));
        if (result.hreflangs) {
          result.hreflangs.forEach(function (h) {
            lines.push(L(h.lang, h.url));
          });
        }
        lines.push('', sec('④ JSON-LD 结构化数据（Schema.org Article）'));
        if (result.json_ld) {
          lines.push('  ' + JSON.stringify(result.json_ld, null, 2).split('\n').join('\n  '));
        }
        lines.push('', sec('⑤ 文章统计'));
        lines.push(L('word_count', (result.word_count || 0)));
        lines.push(L('estimated_reading_time', (result.reading_time_min || 1) + ' 分钟'));
        lines.push('', sec('说明'));
        lines.push('• 以上结果为「AI 自动生成」的 SEO 优化建议');
        lines.push('• 真实场景下请启用后端 /api/v1/portal/ai/seoflow 以获得更精准的模型输出');
        lastText = lines.join('\n');
        return lastText;
      }

      el.querySelector('#sfRun').addEventListener('click', async function () {
        try {
          lastText = await generate();
          H.set(el, lastText);
        } catch (e) { H.set(el, '✗ ' + H.errText(e)); }
      });

      H.bindCopy(el, function () { if (!lastText) throw new Error('还没有结果：请先点击“生成 SEO 建议”'); return lastText });
      H.download(el, 'seo-suggestion.md', function () {
        if (!lastText) throw new Error('还没有结果：请先点击“生成 SEO 建议”');
        return '# SEO 优化建议\n\n' + lastText;
      });
    }
  });
})();
