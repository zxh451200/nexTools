/* NexTools 门户 · 设计工具 · CSS 边框与圆角生成器（零依赖，实时预览）
 * 覆盖 TOOLS.md ⑭「色盲模拟/渐变/阴影/边框」里的边框一项；只出标准 CSS，不引入库。 */
(function () {
  var H = window.__nexH;
  if (!H) return;

  var STYLES = ['solid', 'dashed', 'dotted', 'double', 'groove', 'ridge', 'inset', 'outset'];

  H.def('CSS 边框与圆角','设计工具','border 宽度/线型/颜色与四角 border-radius 实时预览，复制现成 CSS','▢', {
    title: 'CSS 边框与圆角生成器（实时预览）',
    mount: function (el) {
      el.innerHTML = '<div class="tool-bar">'
        + '<label class="tool-lbl">宽度 <input class="tool-num bd-w" type="number" value="2" min="0" max="40" step="1" style="width:72px"> px</label>'
        + '<label class="tool-lbl">线型 <select class="tool-sel bd-s">' + STYLES.map(function (s) { return '<option value="' + s + '">' + s + '</option>' }).join('') + '</select></label>'
        + '<label class="tool-lbl">颜色 <input class="bd-c" type="color" value="#3b82f6" aria-label="边框颜色"></label>'
        + '</div>'
        + '<div class="tool-bar">'
        + '<label class="tool-lbl"><input type="checkbox" class="bd-link" checked> 四角联动</label>'
        + '<label class="tool-lbl">圆角 <input class="tool-num bd-r" type="number" value="12" min="0" max="200" step="1" style="width:72px"> px</label>'
        + '<label class="tool-lbl">左上 <input class="tool-num bd-r1" type="number" value="12" min="0" max="200" step="1" style="width:64px"></label>'
        + '<label class="tool-lbl">右上 <input class="tool-num bd-r2" type="number" value="12" min="0" max="200" step="1" style="width:64px"></label>'
        + '<label class="tool-lbl">右下 <input class="tool-num bd-r3" type="number" value="12" min="0" max="200" step="1" style="width:64px"></label>'
        + '<label class="tool-lbl">左下 <input class="tool-num bd-r4" type="number" value="12" min="0" max="200" step="1" style="width:64px"></label>'
        + '</div>'
        + '<div class="tool-bar"><label class="tool-lbl">内边距 <input class="tool-num bd-p" type="number" value="24" min="0" max="120" step="1" style="width:72px"> px</label>'
        + '<button class="tool-copy bd-copy">复制 CSS</button></div>'
        + '<div class="bd-stage" style="display:flex;align-items:center;justify-content:center;min-height:220px;border-radius:12px;background:rgba(127,127,127,.08);padding:16px">'
        + '<div class="bd-box" style="width:min(100%,320px);min-height:120px;display:flex;align-items:center;justify-content:center;font-size:13px;color:inherit">预览</div>'
        + '</div>'
        + '<pre class="tool-out bd-out" aria-live="polite"></pre>';

      var w = el.querySelector('.bd-w'), s = el.querySelector('.bd-s'), c = el.querySelector('.bd-c');
      var link = el.querySelector('.bd-link'), r = el.querySelector('.bd-r');
      var rs = [el.querySelector('.bd-r1'), el.querySelector('.bd-r2'), el.querySelector('.bd-r3'), el.querySelector('.bd-r4')];
      var p = el.querySelector('.bd-p'), box = el.querySelector('.bd-box'), out = el.querySelector('.bd-out');

      function clamp(v, lo, hi, fallback) {
        var n = Number(v);
        if (!isFinite(n)) return fallback;
        return Math.max(lo, Math.min(hi, Math.round(n)));
      }
      function render() {
        var bw = clamp(w.value, 0, 40, 0);
        var pad = clamp(p.value, 0, 120, 0);
        var rad = clamp(r.value, 0, 200, 0);
        var corners;
        if (link.checked) {
          corners = [rad, rad, rad, rad];
          rs.forEach(function (x) { x.value = String(rad); x.disabled = true });
        } else {
          rs.forEach(function (x) { x.disabled = false });
          corners = rs.map(function (x) { return clamp(x.value, 0, 200, 0) });
        }
        var css = 'border: ' + bw + 'px ' + s.value + ' ' + c.value + ';\n'
          + 'border-radius: ' + (corners[0] === corners[1] && corners[1] === corners[2] && corners[2] === corners[3]
            ? corners[0] + 'px'
            : corners.map(function (x) { return x + 'px' }).join(' ')) + ';\n'
          + 'padding: ' + pad + 'px;';
        box.style.border = bw + 'px ' + s.value + ' ' + c.value;
        box.style.borderRadius = corners.map(function (x) { return x + 'px' }).join(' ');
        box.style.padding = pad + 'px';
        out.textContent = css;
      }
      [w, s, c, p, r, link].concat(rs).forEach(function (n) {
        n.addEventListener('input', render);
        n.addEventListener('change', render);
      });
      el.querySelector('.bd-copy').onclick = function () {
        var text = out.textContent;
        if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(function () { toast('CSS 已复制') }, function () { toast('复制失败，请手动选中') });
        else toast('复制失败，请手动选中 CSS');
      };
      render();
    }
  });
})();
