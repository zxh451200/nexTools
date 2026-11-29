/* NexTools 门户 · 分组 shottr（云端协作）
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

  // ── 共享链接工具 ────────────────────────────────────────────────
  H.def('短链分享', '开发工具', '创建与查看短链接 vault，输出 updatedAt ISO 8601；后端路由/api/v1/portal/share/{code}PUT 已存在', '🔗', {
    title: '短链分享（云端协作）',
    samples: ['Xy3z', '管理密钥占位（填入你的 manageKey）'],
    sampleSel: ['创建', '查看'],
    sample: '示例 code：Xy3z，manageKey 填入你拥有权限的密钥；先创建生成分享链接，再查看 vault\n注：后端路由 /api/v1/portal/share/{code} PUT 为通用共享接口，无需新路由',
    mount: function (el) {
      el.innerHTML = '<div class="tool-bar">'
        + '<label class="tool-lbl">模式 <select class="tool-sel" id="stMode" aria-label="操作模式"><option value="create">短链创建</option><option value="view" selected>结果查看</option></select></label>'
        + '</div>'
        + '<label class="tool-lbl">shortCode <input class="tool-in" id="stCode" placeholder="示例：Xy3z" aria-label="短代码"></label>'
        + '<label class="tool-lbl">manageKey <input class="tool-in" id="stKey" placeholder="管理密钥（创建或更新时必须）" aria-label="管理密钥"></label>'
        + '<button class="primary tool-run" id="stRun">执行</button><button class="tool-copy">复制结果</button><button class="tool-dl">下载 .txt</button>'
        + '<pre class="tool-out" aria-label="结果"></pre>';

      var lastText = '', lastOutput = null;

      // 短码只认 [A-Za-z0-9_-]{4,64}：输入框里允许粘完整短链或 #s= 深链，统一抽出短码。
      // 页面上的 #t=<工具名> 是工具深链，不是分享短码——曾经因为没校验前缀，把它当短码 PUT 出去变成 400。
      function normalizeCode(raw) {
        var s = String(raw == null ? '' : raw).trim();
        if (!s) return '';
        var m = s.match(/\/portal\/share\/([A-Za-z0-9_-]{4,64})/);
        if (m) return m[1];
        m = s.match(/(?:^|[#?&])s=([A-Za-z0-9_-]{4,64})$/);
        if (m) return m[1];
        if (/^(?:[#?]|.*[#?&])t=/.test(s)) {
          throw new Error('第 1 层参数问题：这是一条工具深链（#t=工具名），不是分享短码。下一步：换用「短链创建」生成短码，或粘形如 #s=AB3K9zQ2 的分享链接');
        }
        if (!/^[A-Za-z0-9_-]{4,64}$/.test(s)) {
          throw new Error('第 1 层参数问题：短码只能是 4–64 位字母、数字、下划线或连字符，当前是「' + clip(s, 24) + '」。下一步：粘完整分享链接（…/portal/share/短码）或直接填短码');
        }
        return s;
      }
      function codeFromLocation() {
        var m = String(location.hash || '').match(/^#s=([A-Za-z0-9_-]{4,64})$/i);
        return m ? m[1] : '';
      }

      function buildUrl(code) {
        var hash = '#s=' + encodeURIComponent(code);
        try {
          var u = new URL(window.location.href);
          u.hash = ''; var full = u.toString() + hash;
          return full;
        } catch (e) { throw new Error(err3(e, 2, '构建完整 URL 失败')) };
      }

      async function callShare(code, key, payload) {
        // 四层错误文案：网络/协议→后端→鉴权→业务
        var url = '/api/v1/portal/share/' + encodeURIComponent(code);
        var opts = { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) };
        try {
          var resp = await fetch(url, opts);
          if (!resp.ok) {
            var txt = '';
            try { txt = await resp.text() } catch (e) { txt = resp.status + ' ' + resp.statusText }
            if ([401, 403].includes(resp.status)) throw new Error('第 3 层鉴权失败：' + (key ? 'manageKey 校验未通过' : '缺少/manageKey') + '，响应：' + clip(txt, 40));
            if (resp.status === 404) throw new Error('第 4 层数据问题：短代码「' + clip(code, 12) + '」不存在');
            if (resp.status === 400) throw new Error('第 4 层参数问题：' + clip(txt, 50));
            throw new Error('第 2 层后端返回异常：HTTP ' + resp.status + ' → ' + clip(txt, 40));
          }
          var data = {};
          try { data = await resp.json() } catch (e) { throw new Error(err3(e, 2, '解析 JSON 失败，响应头可能不是 application/json')) }
          return data;
        } catch (err) {
          if (/fetch|network/i.test(String(err))) throw new Error('第 1 层网络异常：无法访问 ' + url + '，检查浏览器控制台与代理');
          throw err;
        }
      }

      function renderVault(data) {
        // vault 渲染模式参考 netflow.js：copyOrToast、share code、manageKey 校验，PUT 流程
        var out = [];
        out.push(sec('vault'));
        out.push(L('short_code', data.short_code || data.code || '—'));
        out.push(L('updated_at', data.updated_at || data.updatedAt || data.updated || '—'));
        if (data.share_url || data.shareUrl) out.push(L('share_url', data.share_url || data.shareUrl));
        if (data.manage_key_valid !== undefined) out.push(L('manage_key_valid', data.manage_key_valid ? '是 ✓' : '否 ✗'));
        if (data.owner_id) out.push(L('owner_id', data.owner_id));
        if (data.meta && typeof data.meta === 'object') {
          out.push('  meta:');
          for (var k in data.meta) { out.push('    ' + k + ': ' + String(data.meta[k])); }
        }
        return out.join('\n');
      }

      async function onCreate() {
        var code = normalizeCode(el.querySelector('#stCode').value);
        var key = (el.querySelector('#stKey').value || '').trim();
        if (!code) throw new Error('第 1 层参数缺失：shortCode 不能为空');
        if (!key) throw new Error('第 1 层参数缺失：manageKey 必须填写以创建或更新共享记录');
        var res = await callShare(code, key, { action: 'create', manage_key: key });
        var link = buildUrl(code);
        lastOutput = { code: code, updatedAt: res.updated_at || res.updatedAt || new Date().toISOString(), shareUrl: link };
        var lines = [];
        lines.push(sec('create'));
        lines.push(L('short_code', code));
        lines.push(L('updated_at', lastOutput.updatedAt));
        lines.push(L('share_link', link));
        lines.push('', sec('使用说明'));
        lines.push('• 将该链接分享给他人可查看该 shortCode 的 vault');
        lines.push('• manageKey 用于后续更新或删除该共享记录');
        lines.push('• 后端路由：PUT /api/v1/portal/share/{code} 为通用接口，当前无需新增路由');
        lastText = lines.join('\n');
        return lastText;
      }

      async function onView(deepLinkCode) {
        var code = normalizeCode(deepLinkCode || el.querySelector('#stCode').value);
        if (!code) throw new Error('第 1 层参数缺失：shortCode 不能为空，或从 #s=<code> deep-link 读取');
        var res = await callShare(code, '', { action: 'view' });
        lastOutput = res;
        var lines = renderVault(res);
        lines.push('', sec('分享来自...'));
        lines.push('vault 内容来源于短码 ' + code + ' 的云端共享记录');
        lastText = lines.join('\n');
        return lastText;
      }

      el.querySelector('#stRun').addEventListener('click', async function () {
        try {
          var mode = el.querySelector('#stMode').value;
          var codeFromHash = codeFromLocation();
          var useCode = codeFromHash || el.querySelector('#stCode').value;
          if (mode === 'create') { lastText = await onCreate(); } else { lastText = await onView(useCode); }
          H.set(el, lastText);
        } catch (e) { H.set(el, '✗ ' + H.errText(e)); }
      });

      // Deep link 触发器：只有真的 #s=<短码> 才自动查看；#t=<工具名> 是工具深链，必须忽略
      (function initDeepLink() {
        var code = codeFromLocation();
        if (!code) return;
        location.hash = ''; // 清除 hash 避免重复触发
        el.querySelector('#stMode').value = 'view';
        el.querySelector('#stCode').value = code;
        try { el.querySelector('#stRun').click() } catch (e) { H.set(el, '✗ ' + H.errText(e)) }
      })();

      H.bindCopy(el, function () { if (!lastText) throw new Error('还没有结果：请先点击“执行”'); return lastText });
      H.download(el, 'share.txt', function () {
        if (!lastText) throw new Error('还没有结果：请先点击“执行”');
        return lastText;
      });
    }
  });
})();
