package portalnet

import (
	"fmt"
	"net/url"
	"regexp"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
	"golang.org/x/net/html"

	"nextools/core/response"
)

// seo.go 用 x/net/html 真解析 DOM，而不是正则抠字符串：
// 页面里 <script> 内嵌的 "<title>" 会让正则误报，解析器不会。

type linkStats struct {
	Total       int      `json:"total"`
	Internal    int      `json:"internal"`
	External    int      `json:"external"`
	Nofollow    int      `json:"nofollow"`
	NoHref      int      `json:"missingHref"`
	BrokenLike  []string `json:"suspicious"`
	ExtSamples  []string `json:"externalSamples"`
	IntSamples  []string `json:"internalSamples"`
	InsecureRef int      `json:"insecureRefs"`
}

type imageStats struct {
	Total      int      `json:"total"`
	MissingAlt int      `json:"missingAlt"`
	EmptyAlt   int      `json:"emptyAlt"`
	Lazy       int      `json:"lazy"`
	MissingSrc int      `json:"missingSrc"`
	Samples    []string `json:"missingAltSamples"`
}

type textStats struct {
	Runes      int `json:"runes"`
	CJK        int `json:"cjkChars"`
	LatinWords int `json:"latinWords"`
}

// seoReport 的键名就是前端 tools-x/srvnet.js 里读的那套；缺失一律给 ""，不给 "N/A"，
// 否则前端会把占位串当成「已填写」。
type seoReport struct {
	FinalURL       string            `json:"finalUrl"`
	Status         int               `json:"status"`
	StatusText     string            `json:"statusText"`
	Hops           int               `json:"hops"`
	MS             int64             `json:"ms"`
	HTMLBytes      int               `json:"htmlBytes"`
	ContentType    string            `json:"contentType"`
	Title          string            `json:"title"`
	TitleLen       int               `json:"titleLen"`
	Description    string            `json:"description"`
	DescriptionLen int               `json:"descriptionLen"`
	Keywords       string            `json:"keywords"`
	Canonical      string            `json:"canonical"`
	Lang           string            `json:"htmlLang"`
	HTTPCharset    string            `json:"httpCharset"`
	MetaCharset    string            `json:"metaCharset"`
	Viewport       string            `json:"viewport"`
	RobotsMeta     string            `json:"robotsMeta"`
	OG             map[string]string `json:"og"`
	Twitter        map[string]string `json:"twitter"`
	H1             []string          `json:"h1"`
	Headings       map[string]int    `json:"headings"`
	Links          linkStats         `json:"links"`
	Images         imageStats        `json:"images"`
	Text           textStats         `json:"text"`
	LDJSON         int               `json:"ldJson"`
	Microdata      int               `json:"microdata"`
	Iframes        int               `json:"iframes"`
	Notes          []string          `json:"notes"`
}

// ProbeSEO 抓取页面并产出一份可执行的体检结论。
func (h *Handler) ProbeSEO(c *gin.Context) {
	u, ok := h.target(c)
	if !ok {
		return
	}
	start := time.Now()
	resp, body, _, err := h.get(c, u, maxSEOBody)
	if err != nil {
		response.Fail(c, guardError(err))
		return
	}
	ct := resp.Header.Get("Content-Type")
	if !strings.Contains(ct, "html") && !strings.Contains(ct, "text/") && ct != "" {
		response.Fail(c, response.BadRequest("portal.net_not_html", ct))
		return
	}
	rep := analyzeHTML(u, body)
	rep.FinalURL = resp.Request.URL.String()
	rep.Status = resp.StatusCode
	rep.StatusText = statusTextOf(resp.Status)
	rep.HTMLBytes = len(body)
	rep.MS = time.Since(start).Milliseconds()
	rep.Hops = hopCount(resp)
	rep.ContentType = ct
	if i := strings.Index(strings.ToLower(ct), "charset="); i >= 0 {
		rep.HTTPCharset = strings.TrimSpace(ct[i+len("charset="):])
	}
	if len(body) >= maxSEOBody {
		rep.Notes = append(rep.Notes, fmt.Sprintf("页面超过 %d 字节，只解析了前一部分，统计偏低", maxSEOBody))
	}
	response.OK(c, rep)
}

var (
	latinWordRe = regexp.MustCompile(`[A-Za-z][A-Za-z'’-]*`)
	metaUTFRe   = regexp.MustCompile(`(?i)charset\s*=\s*["']?([A-Za-z0-9_-]+)`)
)

// analyzeHTML 解析文档并填出所有统计位。
func analyzeHTML(base *url.URL, body []byte) *seoReport {
	rep := &seoReport{
		OG:        map[string]string{},
		Twitter:   map[string]string{},
		Headings:  map[string]int{},
		H1:        []string{},
		Notes:     []string{},
		LDJSON:    0,
		Iframes:   0,
		Microdata: 0,
	}
	doc, err := html.Parse(strings.NewReader(string(body)))
	if err != nil {
		rep.Notes = append(rep.Notes, "HTML 解析失败，只能给出抓到的原始信息")
		return rep
	}
	host := strings.ToLower(stripWww(base.Hostname()))

	var walk func(*html.Node)
	walk = func(n *html.Node) {
		if n.Type == html.ElementNode {
			switch n.Data {
			case "script", "style", "noscript", "template":
				if n.Data == "script" && strings.EqualFold(attr(n, "type"), "application/ld+json") {
					rep.LDJSON++
				}
				return // 脚本与样式的文本不计入正文
			case "title":
				rep.Title = strings.Join(textOf(n), " ")
			case "meta":
				applyMeta(rep, n)
			case "link":
				applyLink(rep, n)
			case "img":
				applyImg(rep, n)
			case "iframe":
				rep.Iframes++
				applyRef(&rep.Links, n, host, attr(n, "src"))
			case "a":
				applyRef(&rep.Links, n, host, attr(n, "href"))
			case "h1", "h2", "h3", "h4", "h5", "h6":
				rep.Headings[n.Data]++
				if n.Data == "h1" {
					if t := strings.Join(textOf(n), " "); t != "" {
						rep.H1 = append(rep.H1, t)
					}
				}
			case "html":
				rep.Lang = attr(n, "lang")
			}
			if hasAttr(n, "itemscope") {
				rep.Microdata++
			}
		}
		if n.Type == html.TextNode {
			collectText(&rep.Text, n.Data)
		}
		for ch := n.FirstChild; ch != nil; ch = ch.NextSibling {
			walk(ch)
		}
	}
	walk(doc)

	rep.TitleLen = runeLen(rep.Title)
	rep.DescriptionLen = runeLen(rep.Description)
	notes(rep, host)
	return rep
}

// textOf 取一个元素下的全部可见文本（已合并空白）。
func textOf(n *html.Node) []string {
	var out []string
	var walk func(*html.Node)
	walk = func(x *html.Node) {
		if x.Type == html.TextNode {
			if t := strings.Join(strings.Fields(x.Data), " "); t != "" {
				out = append(out, t)
			}
		}
		for ch := x.FirstChild; ch != nil; ch = ch.NextSibling {
			if ch.Type == html.ElementNode && (ch.Data == "script" || ch.Data == "style") {
				continue
			}
			walk(ch)
		}
	}
	for ch := n.FirstChild; ch != nil; ch = ch.NextSibling {
		walk(ch)
	}
	return out
}

func attr(n *html.Node, key string) string {
	for _, a := range n.Attr {
		if strings.EqualFold(a.Key, key) {
			return a.Val
		}
	}
	return ""
}

// hasAttr 区分「写了 alt=""（装饰图）」和「压根没写 alt」：前者是合规写法，不该报缺。
func hasAttr(n *html.Node, key string) bool {
	for _, a := range n.Attr {
		if strings.EqualFold(a.Key, key) {
			return true
		}
	}
	return false
}

func applyMeta(rep *seoReport, n *html.Node) {
	name := strings.ToLower(attr(n, "name"))
	prop := strings.ToLower(attr(n, "property"))
	content := attr(n, "content")
	switch {
	case name == "description":
		if rep.Description == "" {
			rep.Description = content
		}
	case name == "keywords":
		rep.Keywords = content
	case name == "robots" || prop == "robots":
		rep.RobotsMeta = content
	case name == "viewport":
		rep.Viewport = content
	case name == "charset":
		rep.MetaCharset = content
	case attr(n, "charset") != "": // <meta charset="utf-8"> 这种简写没有 name
		rep.MetaCharset = attr(n, "charset")
	case strings.EqualFold(attr(n, "http-equiv"), "content-type"):
		if m := metaUTFRe.FindStringSubmatch(content); m != nil {
			rep.MetaCharset = m[1]
		}
	}
	if strings.HasPrefix(prop, "og:") {
		rep.OG[strings.TrimPrefix(prop, "og:")] = content
	}
	if strings.HasPrefix(name, "twitter:") {
		rep.Twitter[strings.TrimPrefix(name, "twitter:")] = content
	}
}

func applyLink(rep *seoReport, n *html.Node) {
	rel := strings.ToLower(attr(n, "rel"))
	href := attr(n, "href")
	if strings.Contains(rel, "canonical") && rep.Canonical == "" {
		rep.Canonical = href
	}
	if strings.Contains(rel, "alternate") && strings.Contains(rel, "hreflang") {
		rep.Notes = append(rep.Notes, "带 hreflang alternate 链接，适合多语言站点")
	}
}

func applyImg(rep *seoReport, n *html.Node) {
	rep.Images.Total++
	switch {
	case !hasAttr(n, "alt"):
		rep.Images.MissingAlt++
		if src := firstNonEmpty(attr(n, "src"), attr(n, "data-src")); src != "" && len(rep.Images.Samples) < 10 {
			rep.Images.Samples = append(rep.Images.Samples, trim(src, 120))
		}
	case strings.TrimSpace(attr(n, "alt")) == "":
		rep.Images.EmptyAlt++ // alt="" 是「装饰图」的合规写法，单独计数不报缺
	}
	if strings.EqualFold(attr(n, "loading"), "lazy") || attr(n, "data-src") != "" {
		rep.Images.Lazy++
	}
	if firstNonEmpty(attr(n, "src"), attr(n, "data-src")) == "" && attr(n, "srcset") == "" {
		rep.Images.MissingSrc++
	}
}

// applyRef 统计一个引用地址（<a href> 或 <iframe src>）属于站内还是站外。
func applyRef(l *linkStats, n *html.Node, host, raw string) {
	if raw == "" {
		if strings.EqualFold(n.Data, "a") {
			l.NoHref++
		}
		return
	}
	if rel := strings.ToLower(attr(n, "rel")); strings.Contains(rel, "nofollow") {
		l.Nofollow++
	}
	if strings.HasPrefix(raw, "#") || strings.HasPrefix(strings.ToLower(raw), "javascript:") {
		return // 页内锚与伪协议不计入内/外链
	}
	l.Total++
	lu, err := url.Parse(raw)
	if err != nil {
		l.BrokenLike = appendSample(l.BrokenLike, trim(raw, 120))
		return
	}
	switch {
	case strings.HasPrefix(strings.ToLower(raw), "mailto:") || strings.HasPrefix(strings.ToLower(raw), "tel:"):
		return
	case lu.Scheme == "http" && host != "":
		l.InsecureRef++
	}
	if lu.Hostname() == "" { // 相对路径
		l.Internal++
		l.IntSamples = appendSample(l.IntSamples, trim(raw, 120))
		return
	}
	if strings.ToLower(stripWww(lu.Hostname())) == host {
		l.Internal++
		l.IntSamples = appendSample(l.IntSamples, trim(raw, 120))
		return
	}
	l.External++
	l.ExtSamples = appendSample(l.ExtSamples, trim(raw, 120))
}

func appendSample(list []string, v string) []string {
	if len(list) < 15 {
		return append(list, v)
	}
	return list
}

func collectText(t *textStats, data string) {
	t.Runes += runeLen(data)
	for _, r := range data {
		if isCJK(r) {
			t.CJK++
		}
	}
	t.LatinWords += len(latinWordRe.FindAllString(data, -1))
}

func isCJK(r rune) bool {
	return r >= 0x4E00 && r <= 0x9FFF || r >= 0x3400 && r <= 0x4DBF || r >= 0xF900 && r <= 0xFAFF
}

func runeLen(s string) int { return len([]rune(strings.TrimSpace(s))) }

func stripWww(h string) string { return strings.TrimPrefix(strings.ToLower(h), "www.") }

func firstNonEmpty(vals ...string) string {
	for _, v := range vals {
		if v != "" {
			return v
		}
	}
	return ""
}

func trim(s string, n int) string {
	if len(s) <= n {
		return s
	}
	return s[:n] + "…"
}

// notes 把统计变成「该改什么」的中文结论。这是这个工具的价值所在，不堆数字。
func notes(rep *seoReport, host string) {
	n := &rep.Notes
	if rep.Status >= 400 {
		*n = append(*n, fmt.Sprintf("页面返回 %d，搜索引擎会把它当作低质量或不可用页", rep.Status))
	}
	switch {
	case rep.Title == "":
		*n = append(*n, "缺少 <title>：搜索结果里没有标题，一定要补")
	case rep.TitleLen < 10:
		*n = append(*n, fmt.Sprintf("标题只有 %d 字，偏短（建议 15–30 字）", rep.TitleLen))
	case rep.TitleLen > 60:
		*n = append(*n, fmt.Sprintf("标题 %d 字，偏长，搜索结果里会被截断（建议 15–30 字）", rep.TitleLen))
	}
	switch {
	case rep.Description == "":
		*n = append(*n, "缺少 meta description：搜索结果摘要会被自动抓取正文，控制不了文案")
	case rep.DescriptionLen < 40:
		*n = append(*n, fmt.Sprintf("description 只有 %d 字，偏短（建议 70–120 字）", rep.DescriptionLen))
	case rep.DescriptionLen > 160:
		*n = append(*n, fmt.Sprintf("description %d 字，偏长（建议 70–120 字）", rep.DescriptionLen))
	}
	if rep.Canonical == "" {
		*n = append(*n, "没有 rel=canonical：带参数的重复页面容易分散权重")
	}
	if rep.Lang == "" {
		*n = append(*n, "<html> 没有 lang 属性：影响语言判定与无障碍朗读")
	}
	if rep.Viewport == "" {
		*n = append(*n, "没有 viewport：移动端会按桌面宽度渲染，影响移动搜索排名")
	}
	if rm := strings.ToLower(rep.RobotsMeta); strings.Contains(rm, "noindex") {
		*n = append(*n, "meta robots 里有 noindex：这个页面不会被搜索收录")
	}
	switch {
	case len(rep.H1) == 0:
		*n = append(*n, "页面没有 <h1>")
	case len(rep.H1) > 1:
		*n = append(*n, fmt.Sprintf("页面有 %d 个 <h1>，建议只保留一个（其余降级为 h2）", len(rep.H1)))
	}
	if rep.Images.Total > 0 && rep.Images.MissingAlt > 0 {
		*n = append(*n, fmt.Sprintf("%d 张图片没有 alt（共 %d 张）：图片搜索与无障碍都读不到", rep.Images.MissingAlt, rep.Images.Total))
	}
	if len(rep.OG) == 0 {
		*n = append(*n, "没有 Open Graph 标签：分享到社交/IM 时没有卡片摘要")
	}
	if rep.Text.CJK+rep.Text.LatinWords < 200 {
		*n = append(*n, "正文很少（不足 200 个词/字）：内容太薄的页面排名通常上不去")
	}
	if rep.HTTPCharset != "" && rep.MetaCharset != "" &&
		!strings.EqualFold(rep.HTTPCharset, rep.MetaCharset) {
		*n = append(*n, fmt.Sprintf("HTTP 声明的编码 %s 与页面 meta 的 %s 不一致，浏览器会按 HTTP 头解码，可能乱码", rep.HTTPCharset, rep.MetaCharset))
	}
	if host != "" && !strings.Contains(host, ".") {
		*n = append(*n, "主机名像是内网服务名，这次抓取的结果没有公网意义")
	}
	if rep.Links.InsecureRef > 0 {
		*n = append(*n, fmt.Sprintf("页面里有 %d 个引用仍指向 http://，在 https 页面下会被浏览器拦成混合内容", rep.Links.InsecureRef))
	}
	if rep.Iframes > 0 {
		*n = append(*n, fmt.Sprintf("有 %d 个 iframe：里面加载的文本不计入本页正文", rep.Iframes))
	}
	if rep.LDJSON == 0 && rep.Microdata == 0 {
		*n = append(*n, "没有结构化数据（JSON-LD / microdata）：搜索结果拿不到富摘要")
	}
	if len(*n) == 0 {
		*n = append(*n, "常规项都通过了：标题、摘要、canonical、结构化标记都齐")
	}
}
