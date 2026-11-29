package portalnet

import (
	"net/url"
	"strings"
	"testing"
)

func mustParse(t *testing.T, raw string) *url.URL {
	t.Helper()
	u, err := url.Parse(raw)
	if err != nil {
		t.Fatalf("解析 %q 失败：%v", raw, err)
	}
	return u
}

const seoPage = `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<title>  示例页面标题  </title>
<meta name="description" content="这是一段用于测试的网页描述。">
<meta name="keywords" content="a,b">
<meta name="viewport" content="width=device-width">
<meta name="robots" content="index,follow">
<meta property="og:title" content="OG 标题">
<meta property="og:image" content="https://cdn.example.com/i.png">
<meta name="twitter:card" content="summary">
<link rel="canonical" href="https://www.example.com/page">
<script type="application/ld+json">{"@context":"https://schema.org"}</script>
<script>var x = "<title>脚本里的假标题</title>";</script>
<style>.a{content:"正文不该数进来"}</style>
</head>
<body>
<h1>唯一的一级标题</h1>
<h2>小节</h2><h2>小节二</h2>
<p>中文正文若干个字符，加上 some english words here。</p>
<a href="/relative">站内相对</a>
<a href="https://www.example.com/other">站内绝对</a>
<a href="https://other.com/x" rel="nofollow">站外</a>
<a href="#top">锚点</a>
<a>没有 href</a>
<img src="/a.png">
<img src="/b.png" alt="">
<img src="/c.png" alt="有替代文本">
<iframe src="https://other.com/embed"></iframe>
<div itemscope itemtype="https://schema.org/Article">微数据</div>
</body>
</html>`

func TestAnalyzeHTML(t *testing.T) {
	base := mustParse(t, "https://www.example.com/page?q=1")
	rep := analyzeHTML(base, []byte(seoPage))

	if rep.Title != "示例页面标题" {
		t.Errorf("Title = %q（应去掉首尾空白、合并中间空白）", rep.Title)
	}
	if strings.Contains(rep.Title, "假标题") {
		t.Error("脚本字符串里的 <title> 不该被当成标题")
	}
	if rep.Description != "这是一段用于测试的网页描述。" || rep.DescriptionLen != 14 {
		t.Errorf("Description = %q / 长度 %d", rep.Description, rep.DescriptionLen)
	}
	if rep.Canonical != "https://www.example.com/page" {
		t.Errorf("Canonical = %q", rep.Canonical)
	}
	if rep.Lang != "zh-CN" {
		t.Errorf("Lang = %q", rep.Lang)
	}
	if rep.MetaCharset != "utf-8" {
		t.Errorf("MetaCharset = %q", rep.MetaCharset)
	}
	if rep.Viewport == "" || !strings.Contains(rep.RobotsMeta, "follow") {
		t.Errorf("viewport/robots 缺失：%q / %q", rep.Viewport, rep.RobotsMeta)
	}
	if rep.OG["title"] != "OG 标题" || rep.OG["image"] == "" {
		t.Errorf("OG = %+v", rep.OG)
	}
	if rep.Twitter["card"] != "summary" {
		t.Errorf("Twitter = %+v", rep.Twitter)
	}
	if len(rep.H1) != 1 || rep.H1[0] != "唯一的一级标题" {
		t.Errorf("H1 = %+v", rep.H1)
	}
	if rep.Headings["h2"] != 2 || rep.Headings["h1"] != 1 {
		t.Errorf("Headings = %+v", rep.Headings)
	}
	if rep.LDJSON != 1 {
		t.Errorf("JSON-LD 计数 = %d", rep.LDJSON)
	}
	if rep.Microdata != 1 {
		t.Errorf("microdata 计数 = %d", rep.Microdata)
	}
	if rep.Iframes != 1 {
		t.Errorf("iframe 计数 = %d", rep.Iframes)
	}
	// 链接：站内 2（相对 + 绝对，www. 归一化后同域）、站外 2（a 一条 + iframe 一条）、锚点与无 href 另计。
	if rep.Links.Internal != 2 || rep.Links.External != 2 {
		t.Errorf("Links 内/外 = %d/%d，期望 2/2：%+v", rep.Links.Internal, rep.Links.External, rep.Links)
	}
	if rep.Links.Nofollow != 1 {
		t.Errorf("Nofollow = %d", rep.Links.Nofollow)
	}
	if rep.Links.NoHref != 1 {
		t.Errorf("缺 href 的 <a> = %d", rep.Links.NoHref)
	}
	if rep.Images.Total != 3 || rep.Images.MissingAlt != 1 || rep.Images.EmptyAlt != 1 {
		t.Errorf("Images = %+v", rep.Images)
	}
	if len(rep.Images.Samples) != 1 || rep.Images.Samples[0] != "/a.png" {
		t.Errorf("缺 alt 的样本 = %+v", rep.Images.Samples)
	}
	if rep.Text.Runes == 0 {
		t.Error("正文统计为空")
	}
	if !strings.Contains(seoPage, "some english words here") {
		t.Fatal("夹具字符串被改过")
	}
	if rep.Text.LatinWords < 4 {
		t.Errorf("英文词数偏低：%d（脚本/样式里的词不该被算进来，正文的词该算）", rep.Text.LatinWords)
	}
	if strings.Contains(strings.Join(rep.Notes, "|"), "正文不该数进来") {
		t.Error("CSS 里的字符串不该进正文")
	}
}

func TestNotesAreActionable(t *testing.T) {
	base := mustParse(t, "https://example.com/")
	rep := analyzeHTML(base, []byte(`<html><head><title>短</title></head><body><h1>A</h1><h1>B</h1><img src="x.png">`+
		strings.Repeat("字", 400)+`</body></html>`))
	joined := strings.Join(rep.Notes, "|")
	for _, want := range []string{"偏短", "2 个 <h1>", "没有 alt", "canonical", "viewport", "Open Graph"} {
		if !strings.Contains(joined, want) {
			t.Errorf("结论里缺少「%s」这条提示，实际：%s", want, joined)
		}
	}
}

func TestNotesPraiseWhenClean(t *testing.T) {
	base := mustParse(t, "https://example.com/")
	var b strings.Builder
	b.WriteString(`<html lang="zh-CN"><head><title>一个长度合适的中文页面标题示例</title>`)
	b.WriteString(`<meta name="description" content="这一段描述写得中规中矩，长度落在建议区间内，正好用来验证体检结论会给出正面反馈。">`)
	b.WriteString(`<link rel="canonical" href="https://example.com/">`)
	b.WriteString(`<meta name="viewport" content="width=device-width">`)
	b.WriteString(`<meta property="og:title" content="x">`)
	b.WriteString(`<script type="application/ld+json">{}</script></head><body><h1>标题</h1>`)
	b.WriteString(strings.Repeat("足够长度的中文正文用来跨过阈值线。", 20))
	b.WriteString(`</body></html>`)
	rep := analyzeHTML(base, []byte(b.String()))
	joined := strings.Join(rep.Notes, "|")
	if strings.Contains(joined, "缺少") || strings.Contains(joined, "偏短") {
		t.Errorf("页面本身没这些问题，结论不该报缺：%s", joined)
	}
	if !strings.Contains(joined, "常规项都通过了") {
		t.Errorf("全部通过时应给出正面结论，实际：%s", joined)
	}
}

func TestAnalyzeHTTPOriginMarksInsecureRefs(t *testing.T) {
	base := mustParse(t, "https://example.com/")
	rep := analyzeHTML(base, []byte(`<html><body>`+
		`<img src="http://example.com/a.png"><a href="http://example.com/x">http 链接</a>`+
		strings.Repeat("正文", 200)+`</body></html>`))
	if rep.Links.InsecureRef != 1 {
		t.Errorf("InsecureRef = %d，期望 1", rep.Links.InsecureRef)
	}
	if !strings.Contains(strings.Join(rep.Notes, "|"), "混合内容") {
		t.Errorf("应提示混合内容，实际：%s", strings.Join(rep.Notes, " | "))
	}
}

func TestAnalyzeNoIndex(t *testing.T) {
	base := mustParse(t, "https://example.com/")
	rep := analyzeHTML(base, []byte(`<html lang="zh"><head><title>长度合适的标题示例内容一段</title>`+
		`<meta name="robots" content="noindex,nosnippet">`+
		`<link rel="canonical" href="https://example.com/">`+
		`<meta name="description" content="这是一段长度合适的描述文本用来避开长度告警逻辑的检查。">`+
		`<meta name="viewport" content="width=device-width">`+
		`<meta property="og:title" content="x"><script type="application/ld+json">{}</script></head>`+
		`<body><h1>A</h1>`+strings.Repeat("正文", 200)+`</body></html>`))
	if !strings.Contains(strings.Join(rep.Notes, "|"), "noindex") {
		t.Errorf("noindex 必须显式提醒，实际：%s", strings.Join(rep.Notes, " | "))
	}
}

func TestParseTypesAndHost(t *testing.T) {
	if got := parseTypes(""); len(got) != 6 {
		t.Errorf("默认类型数 = %d，期望 6：%v", len(got), got)
	}
	if got := parseTypes("a, A ,BOGUS,a"); len(got) != 1 || got[0] != "A" {
		t.Errorf("去重与过滤失败：%v", got)
	}
	if got := parseTypes("SOA,CAA"); strings.Join(got, ",") != "SOA,CAA" {
		t.Errorf("允许的扩展类型被丢掉了：%v", got)
	}
	if !validType("MX") || validType("ANY") {
		t.Error("类型白名单判定错")
	}
}

func TestStripWwwAndTrim(t *testing.T) {
	if stripWww("WWW.Example.com") != "example.com" {
		t.Error("stripWww 应同时归一化大小写与 www 前缀")
	}
	if trim("abcdef", 3) != "abc…" {
		t.Error("trim 截断不对")
	}
	if trim("ab", 3) != "ab" {
		t.Error("trim 不该动短串")
	}
}
