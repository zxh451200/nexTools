package share

import (
	"encoding/hex"
	"os"
	"path/filepath"
	"regexp"
	"strings"
	"testing"

	"nextools/core/config"
	"nextools/core/i18n"
)

func TestGenCodeShape(t *testing.T) {
	seen := map[string]bool{}
	for i := 0; i < 200; i++ {
		code, err := genCode(codeLen)
		if err != nil {
			t.Fatal(err)
		}
		if len(code) != codeLen {
			t.Fatalf("长度 %d ≠ %d：%q", len(code), codeLen, code)
		}
		for _, r := range code {
			if !strings.ContainsRune(codeAlphabet, r) {
				t.Fatalf("出现了字母表外的字符 %q（码串 %q）", string(r), code)
			}
		}
		// 形近字符必须在字母表里就被排除掉
		for _, bad := range []rune{'0', 'O', '1', 'l', 'I', 'i'} {
			if strings.ContainsRune(code, bad) {
				t.Fatalf("码串 %q 含易混字符 %q", code, string(bad))
			}
		}
		seen[code] = true
	}
	if len(seen) < 195 {
		t.Errorf("200 次生成只有 %d 个不同值，随机性可疑", len(seen))
	}
}

// TestGenManageKeyShape 钉住覆盖凭证的下限：管理码可预测＝任何人都能改别人的云同步快照，
// 而这条通道是匿名的，没有第二道身份校验兜底。
func TestGenManageKeyShape(t *testing.T) {
	seen := map[string]bool{}
	for i := 0; i < 200; i++ {
		k, err := genManageKey()
		if err != nil {
			t.Fatal(err)
		}
		if len(k) != manageKeyBytes*2 {
			t.Fatalf("管理码长度 %d ≠ %d：%q", len(k), manageKeyBytes*2, k)
		}
		if _, err := hex.DecodeString(k); err != nil {
			t.Fatalf("管理码不是十六进制串：%q", k)
		}
		seen[k] = true
	}
	if len(seen) < 198 {
		t.Errorf("200 次生成出现重复（只有 %d 个不同值），随机源可疑", len(seen))
	}
}

func TestNormalizeCodeAcceptsForms(t *testing.T) {
	ok := map[string]string{
		"AB3K9zQ2":     "AB3K9zQ2",
		"  AB3K9zQ2  ": "AB3K9zQ2",
		"http://127.0.0.1:8097/api/v1/portal/share/AB3K9zQ2": "AB3K9zQ2",
		"https://example.com/api/v1/portal/share/AB3K9zQ2":   "AB3K9zQ2",
		"http://localhost:8097/tools.html#s=AB3K9zQ2":        "AB3K9zQ2",
		"s=AB3K9zQ2": "AB3K9zQ2",
	}
	for in, want := range ok {
		got, err := normalizeCode(in)
		if err != nil || got != want {
			t.Errorf("normalizeCode(%q) = %q,%v；期望 %q,nil", in, got, err, want)
		}
	}
	bad := []string{"", "   ", "short", "AB3K9zQ2AB3K9zQ2", "0O1lIabc", "http://x.com/api/v1/portal/share/不存在", "中文中文中文中文"}
	for _, in := range bad {
		if got, err := normalizeCode(in); err == nil {
			t.Errorf("normalizeCode(%q) 竟然通过了，得到 %q", in, got)
		}
	}
}

func TestCheckShareURL(t *testing.T) {
	allow := []string{
		"https://example.com/a?b=1",
		"http://127.0.0.1:8080/x", // 短链只是转发，指内网是用户自己的选择，不构成 SSRF
		"http://localhost:3000",   // 同上
		"https://例え.jp/ル",         // 中文域名
	}
	for _, u := range allow {
		if err := checkShareURL(u); err != nil {
			t.Errorf("checkShareURL(%q) 不该拒：%v", u, err)
		}
	}
	deny := []string{
		"",
		"example.com/a",
		"javascript:alert(1)",
		"data:text/html,<script>alert(1)</script>",
		"file:///etc/passwd",
		"ftp://example.com/x",
		"https://user:pass@example.com",
	}
	for _, u := range deny {
		if err := checkShareURL(u); err == nil {
			t.Errorf("checkShareURL(%q) 必须拒掉（伪协议/缺协议/带凭据）", u)
		}
	}
}

// TestPayloadProblem 是 Create 与 Update 共用的那道判定。它必须逐 kind 分叉，
// 否则「vault 必须是合法 JSON」只在其中一个入口生效，覆盖通道就成了塞脏数据的后门。
func TestPayloadProblem(t *testing.T) {
	cases := []struct {
		kind    string
		payload string
		want    string // 期望的文案 key；空串＝放行
		why     string
	}{
		{"url", "https://example.com/a", "", "正常地址"},
		{"url", "javascript:alert(1)", "portal.share_bad_url", "伪协议"},
		{"url", "", "portal.share_empty", "空内容"},
		{"result", "任意文本，不需要是 JSON", "", "result 不看格式"},
		{"result", `{"不像":"JSON 也无所谓"}`, "", "result 不该被 JSON 规则误伤"},
		{"vault", `{"fav":["SHA 哈希"]}`, "", "合法快照"},
		{"vault", `{"fav":[1,2,]}`, "portal.share_bad_json", "带尾逗号的伪 JSON"},
		{"vault", `{broken`, "portal.share_bad_json", "截断的 JSON"},
		{"vault", "中文快照", "portal.share_bad_json", "纯文本不是 JSON"},
		{"vault", `{"n":"` + strings.Repeat("字", 20001) + `"}`, "portal.share_too_large", "按字符数超限"},
		{"vault", `{"n":"` + strings.Repeat("a", 19990) + `"}`, "", "19995 字符仍在限内"},
	}
	for _, c := range cases {
		key, _, bad := payloadProblem(c.kind, c.payload)
		if c.want == "" {
			if bad {
				t.Errorf("%s：payloadProblem(%q,%q) 不该拒（%s）", c.why, c.kind, clipForTest(c.payload), key)
			}
			continue
		}
		if !bad || key != c.want {
			t.Errorf("%s：期望 %s，实际 key=%q bad=%v", c.why, c.want, key, bad)
		}
	}
}

func clipForTest(s string) string {
	if len(s) > 40 {
		return s[:40] + "…"
	}
	return s
}

func TestValidKind(t *testing.T) {
	for _, k := range []string{"url", "result", "vault"} {
		if !validKind(k) {
			t.Errorf("%q 应允许", k)
		}
	}
	for _, k := range []string{"", "URL", "file", "result ", "note", "Vault", "vault\n"} {
		if validKind(k) {
			t.Errorf("%q 应拒绝（大小写、空白与换行都不放过）", k)
		}
	}
	// kindsAllowed 是报错文案里直接给用户看的清单，必须与 allowedKinds 一致
	if strings.Join(allowedKinds, "|") != kindsAllowed {
		t.Errorf("kindsAllowed=%q 与 allowedKinds=%v 分家了", kindsAllowed, allowedKinds)
	}
}

func TestClipTool(t *testing.T) {
	if got := clipTool("  分享短链（存到本站）  "); got != "分享短链（存到本站）" {
		t.Errorf("正常工具名被改坏了：%q", got)
	}
	if got := clipTool(strings.Repeat("工", 81)); got != "" {
		t.Errorf("超 80 字符应整串丢弃而不是截一半：%q", got)
	}
	if got := clipTool(strings.Repeat("工", 80)); utf8Len(got) != 80 {
		t.Errorf("恰好 80 字符应当保留")
	}
}

func utf8Len(s string) int {
	n := 0
	for range s {
		n++
	}
	return n
}

// TestPublicRoutesMatchContract 钉住前端 tools-x/netflow.js 顶里写死的字段名：
// 少一个键，前端就显示 undefined 而不是报错，这种缺陷构建链看不见。
func TestPublicRouteContract(t *testing.T) {
	src, err := os.ReadFile("public.go")
	if err != nil {
		t.Fatal(err)
	}
	s := string(src)
	for _, key := range []string{`"code"`, `"kind"`, `"payload"`, `"hits"`, `"shareUrl"`, `"pageUrl"`, `"createdAt"`, `"updatedAt"`, `"manageKey"`, `"limit"`} {
		if !strings.Contains(s, key) {
			t.Errorf("响应里少了契约字段 %s", key)
		}
	}
	for _, path := range []string{"/portal/share", "/tools.html#s="} {
		if !strings.Contains(s, path) {
			t.Errorf("路由/链接形态与契约不符：%s", path)
		}
	}
	// 读取通道泄露管理码＝覆盖权限随短码一起公开，这条必须钉死。
	getBody := s[strings.Index(s, "func (p *publicService) Get"):]
	if i := strings.Index(getBody, "func (p *publicService) validKind"); i > 0 {
		getBody = getBody[:i]
	}
	if strings.Contains(getBody, `"manageKey"`) || strings.Contains(getBody, "row.ManageKey,") {
		t.Error("Get 绝不能返回 ManageKey：那是这条记录唯一的写凭证")
	}

	mod, err := os.ReadFile("module.go")
	if err != nil {
		t.Fatal(err)
	}
	ms := string(mod)
	for _, route := range []string{`POST("/portal/share"`, `GET("/portal/share/:code"`, `PUT("/portal/share/:code"`} {
		if !strings.Contains(ms, route) {
			t.Errorf("路由没注册： %s", route)
		}
	}
	for _, scope := range []string{"portal:share:new", "portal:share:get", "portal:share:put"} {
		if !strings.Contains(ms, scope) {
			t.Errorf("匿名写接口少了限流域 %s", scope)
		}
	}
}

// TestLocaleKeysDeclaredInBothFiles 与 portalnet 里同一口径：
// 本包用到的每个 portal.* key 都必须在两份语言包里存在、%s 个数一致，且 YAML 真能解析。
func TestLocaleKeysDeclaredInBothFiles(t *testing.T) {
	re := regexp.MustCompile(`"(portal\.[a-z_0-9]+)"`)
	used := map[string]bool{}
	files, err := os.ReadDir(".")
	if err != nil {
		t.Fatal(err)
	}
	for _, f := range files {
		if !strings.HasSuffix(f.Name(), ".go") || strings.HasSuffix(f.Name(), "_test.go") {
			continue
		}
		src, err := os.ReadFile(filepath.Clean(f.Name()))
		if err != nil {
			t.Fatal(err)
		}
		for _, m := range re.FindAllStringSubmatch(string(src), -1) {
			used[m[1]] = true
		}
	}
	if len(used) == 0 {
		t.Fatal("一个文案 key 都没扫到，说明扫描逻辑坏了")
	}
	dir := filepath.Join("..", "..", "..", "config", "locales")
	// 真解析一次：值里出现「xxx: yyy」却没加引号会让整份覆盖文件加载失败，而 go build 全绿。
	b, err := i18n.New([]config.Language{
		{Code: "zh-CN", Name: "简体中文", Dir: "ltr", Default: true},
		{Code: "en-US", Name: "English", Dir: "ltr"},
	}, "zh-CN", dir)
	if err != nil {
		t.Fatalf("语言包解析失败：%v", err)
	}
	prev := i18n.Default()
	i18n.SetDefault(b)
	defer i18n.SetDefault(prev)
	for key := range used {
		zh := b.T("zh-CN", key)
		en := b.T("en-US", key)
		if zh == key {
			t.Errorf("%s 在 zh-CN.yaml 里缺失（T 原样返回了 key）", key)
		}
		if en == key {
			t.Errorf("%s 在 en-US.yaml 里缺失", key)
		}
		if strings.Count(zh, "%s") != strings.Count(en, "%s") {
			t.Errorf("%s 的占位符个数两份不一致：zh=%q en=%q", key, zh, en)
		}
	}
	// 无占位符的 key 若被带参数调用，fmt 会甩出 %!(EXTRA…)；这里列出必须由 failPayload 单参调用的 key。
	for _, key := range []string{"portal.share_empty", "portal.share_bad_json", "portal.share_bad_key", "portal.share_no_key", "portal.share_not_found", "portal.share_busy"} {
		if strings.Contains(b.T("zh-CN", key), "%s") {
			t.Errorf("%s 本应无占位符（代码里按单参调用），zh=%q", key, b.T("zh-CN", key))
		}
	}
}
