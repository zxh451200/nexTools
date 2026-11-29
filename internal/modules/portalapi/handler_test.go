package portalapi

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/gin-gonic/gin"

	"nextools/core/config"
	"nextools/core/i18n"
)

type envelope struct {
	Code    int            `json:"code"`
	Message string         `json:"message"`
	Data    map[string]any `json:"data"`
}

type kat struct {
	tool   string
	input  string
	opts   map[string]any
	want   string
	source string
}

// TestKnownAnswerVectors 里的期望值全部来自公开标准或与 Node 的 crypto 对算，
// 不是"看起来对"的字符串：这一类工具错了没人会报错，只会静默给出错摘要。
func TestKnownAnswerVectors(t *testing.T) {
	cases := []kat{
		{"hash.md5", "abc", nil, "900150983cd24fb0d6963f7d28e17f72", "RFC 1321 附录测试串"},
		{"hash.md5", "", nil, "d41d8cd98f00b204e9800998ecf8427e", "RFC 1321 空串"},
		{"hash.sha1", "abc", nil, "a9993e364706816aba3e25717850c26c9cd0d89d", "FIPS 180-1 示例"},
		{"hash.sha256", "abc", nil, "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad", "FIPS 180-2 示例"},
		{"hash.sha256", "", nil, "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855", "空串摘要"},
		{"hash.sha512", "abc", nil, "ddaf35a193617abacc417349ae20413112e6fa4e89a97ea20a9eeee64b55d39a2192992a274fc1a836ba3c23a3feebbd454d4423643ce80e2a9ac94fa54ca49f", "FIPS 180-2 示例"},
		{"hash.sha256", "abc", map[string]any{"key": "key"}, "9c196e32dc0175f86f4b1cb89289d6619de6bee699e4c378e68309ed97a1a6ab", "与 Node crypto.createHmac 对算"},
		{"codec.base64", "foobar", nil, "Zm9vYmFy", "RFC 4648 §10 示例"},
		{"codec.base64", "Zm9vYmFy", map[string]any{"decode": true}, "foobar", "同例反解"},
		{"codec.base64", "ÿÿ", nil, "w7/Dvw==", "非 ASCII 按 UTF-8 字节编码（不是 Latin-1）"},
		{"codec.base32", "foobar", nil, "MZXW6YTBOI======", "RFC 4648 §10 示例（padding 补到 8 的倍数）"},
		{"codec.hex", "abc", nil, "616263", "hex 编码"},
		{"codec.hex", "616263", map[string]any{"decode": true}, "abc", "hex 解码"},
		{"checksum.crc32", "123456789", nil, "CBF43926 (十进制 3421780262)", "CRC-32 标准检查值 0xCBF43926"},
		{"checksum.crc32", "", nil, "00000000 (十进制 0)", "空串"},
		{"checksum.fnv1a64", "", nil, "CBF29CE484222325 (十进制 14695981039346656037)", "FNV-1a 64 偏移基值"},
		{"num.base", "255", map[string]any{"to": 16}, "FF", "十进制→十六进制"},
		{"num.base", "ff", map[string]any{"from": 16, "to": 2}, "11111111", "十六进制→二进制，输入大小写不敏感"},
		{"num.base", "-1000000000000000000000000000000", map[string]any{"from": 2, "to": 16}, "-40000000", "2^30，大数不丢精度"},
		{"color.convert", "#ff8800", map[string]any{"to": "rgb"}, "rgb(255, 136, 0)", "hex→rgb"},
		{"color.convert", "ff8800", nil, "#FF8800", "缺 # 也认"},
		{"color.convert", "#fff", nil, "#FFFFFF", "三位缩写展开"},
		{"color.convert", "rgb(255,136,0)", map[string]any{"to": "hex"}, "#FF8800", "rgb()→hex"},
		{"color.convert", "orange", map[string]any{"to": "hsl"}, "hsl(39, 100%, 50%)", "CSS 规范值"},
		{"color.convert", "#000000", map[string]any{"to": "hsl"}, "hsl(0, 0%, 0%)", "黑"},
		{"color.convert", "#ffffff", map[string]any{"to": "hsl"}, "hsl(0, 0%, 100%)", "白"},
		{"text.case", "userName", map[string]any{"to": "snake"}, "user_name", "驼峰下切"},
		{"text.case", "HTTPRequest", map[string]any{"to": "snake"}, "http_request", "缩写段与后随单词之间要切（易错点）"},
		{"text.case", "user name id2", map[string]any{"to": "kebab"}, "user-name-id-2", "空格与数字边界"},
		{"text.case", "user_name", map[string]any{"to": "camel"}, "userName", "下划线转驼峰"},
		{"text.case", "用户名称 userName", map[string]any{"to": "snake"}, "用户名称_user_name", "中文整段当一个词，不与拉丁字母拼词"},
		{"codec.url", "https://example.com/a b?q=中文", map[string]any{"component": true}, "https%3A%2F%2Fexample.com%2Fa+b%3Fq%3D%E4%B8%AD%E6%96%87", "Go 的 QueryEscape：空格是 + 不是 %20（与 encodeURIComponent 不同）"},
	}
	for _, tc := range cases {
		tool, ok := findTool(tc.tool)
		if !ok {
			t.Fatalf("没有工具 %s", tc.tool)
		}
		got, err := tool.run(tc.input, tc.opts)
		if err != nil {
			t.Errorf("%s(%q) 报错：%v", tc.tool, tc.input, err)
			continue
		}
		if got != tc.want {
			t.Errorf("%s(%q) = %q，期望 %q（%s）", tc.tool, tc.input, got, tc.want, tc.source)
		}
	}
}

func TestRunRejectsBadRequests(t *testing.T) {
	gin.SetMode(gin.TestMode)
	r := gin.New()
	r.POST("/run", NewHandler().Run)

	post := func(body string) (int, envelope) {
		rec := httptest.NewRecorder()
		req := httptest.NewRequest(http.MethodPost, "/run", strings.NewReader(body))
		req.Header.Set("Content-Type", "application/json")
		r.ServeHTTP(rec, req)
		var e envelope
		_ = json.Unmarshal(rec.Body.Bytes(), &e)
		return rec.Code, e
	}

	code, e := post(`{"tool":"nope","input":"x"}`)
	if code != http.StatusBadRequest || !strings.Contains(e.Message, "portal.api_unknown_tool") {
		t.Errorf("未知工具要 400 并点名，得到 %d %+v", code, e)
	}
	code, e = post(`{"tool":"hash.md5","input":"` + strings.Repeat("a", 70000) + `"}`)
	if code != http.StatusBadRequest || !strings.Contains(e.Message, "portal.api_input_too_large") {
		t.Errorf("超大输入要 400，得到 %d %+v", code, e)
	}
	code, e = post(`{"tool":"hash.md5","input":"abc","options":"不是对象"}`)
	if code != http.StatusBadRequest || !strings.Contains(e.Message, "portal.api_bad_options") {
		t.Errorf("options 类型错要 400，得到 %d %+v", code, e)
	}
	code, e = post(`{"tool":"num.base","input":"g!","options":{"from":36,"to":2}}`)
	if code != http.StatusBadRequest {
		t.Errorf("非法数字要 400，得到 %d %+v", code, e)
	}
	code, e = post(`{"tool":"num.base","input":"ff","options":{"from":16,"to":37}}`)
	if code != http.StatusBadRequest {
		t.Errorf("进制越界要 400，得到 %d %+v", code, e)
	}
	code, e = post(`{"tool":"id.uuid","input":"","options":{"count":500}}`)
	if code != http.StatusBadRequest {
		t.Errorf("数量超上限要 400，得到 %d %+v", code, e)
	}
	code, e = post(`{"tool":"hash.md5","input":"abc"}`)
	if code != http.StatusOK || e.Code != 0 || e.Data["output"] != "900150983cd24fb0d6963f7d28e17f72" {
		t.Errorf("正常调用要出标准向量，得到 %d %+v", code, e)
	}
	if e.Data["tool"] != "hash.md5" {
		t.Errorf("响应要回显工具名：%+v", e.Data)
	}
}

// TestUUIDShape 只核形状（v4 不可能有固定值），但形状必须严格：
// 版本位与变体位写错，客户端会当成非法 UUID 直接拒收。
func TestUUIDShape(t *testing.T) {
	for i := 0; i < 50; i++ {
		v, err := uuidV4()
		if err != nil {
			t.Fatal(err)
		}
		if len(v) != 36 || v[8] != '-' || v[13] != '-' || v[18] != '-' || v[23] != '-' {
			t.Fatalf("不是 8-4-4-4-12：%q", v)
		}
		if v[14] != '4' {
			t.Fatalf("版本位不是 4：%q", v)
		}
		if !strings.ContainsRune("89ab", rune(v[19])) {
			t.Fatalf("变体位不对：%q", v)
		}
	}
	out, err := idUUID("", map[string]any{"count": 3})
	if err != nil || len(strings.Split(out, "\n")) != 3 {
		t.Errorf("count=3 应出三行，得到 %q err=%v", out, err)
	}
	if _, err := idUUID("", map[string]any{"count": 0}); err == nil {
		t.Error("count=0 要报错")
	}
}

func TestToolNamesAreDocumentedAndUnique(t *testing.T) {
	seen := map[string]bool{}
	for _, tl := range tools {
		if seen[tl.name] {
			t.Errorf("工具名重复：%s", tl.name)
		}
		seen[tl.name] = true
		if tl.params == "" && tl.name != "hash.sha512" {
			t.Errorf("%s 没写参数说明，目录就成了摆设", tl.name)
		}
		if strings.Count(tl.name, ".") != 1 {
			t.Errorf("%s 命名不符 <组>.<名> 约定", tl.name)
		}
	}
}

func TestCatalogIsSelfDescribing(t *testing.T) {
	gin.SetMode(gin.TestMode)
	r := gin.New()
	r.GET("/catalog", NewHandler().Catalog)
	rec := httptest.NewRecorder()
	r.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/catalog", nil))
	var e envelope
	if err := json.Unmarshal(rec.Body.Bytes(), &e); err != nil {
		t.Fatal(err)
	}
	list, _ := e.Data["tools"].([]any)
	if len(list) != len(tools) {
		t.Fatalf("目录里的工具数 %d ≠ 实际 %d", len(list), len(tools))
	}
	if _, ok := e.Data["limit"].(string); !ok {
		t.Error("目录必须写明限额，否则调用方以为可以随便刷")
	}
	if _, ok := e.Data["honesty"].(string); !ok {
		t.Error("目录要写清哪些门户工具不在这里")
	}
}

// TestLocaleKeysDeclaredInBothFiles 与其它包同一口径：key 两份都在、占位符个数一致、YAML 真能解析。
func TestLocaleKeysDeclaredInBothFiles(t *testing.T) {
	want := []string{"portal.api_unknown_tool", "portal.api_input_too_large", "portal.api_bad_options", "portal.api_failed"}
	b, err := i18n.New([]config.Language{
		{Code: "zh-CN", Name: "简体中文", Dir: "ltr", Default: true},
		{Code: "en-US", Name: "English", Dir: "ltr"},
	}, "zh-CN", "../../../config/locales")
	if err != nil {
		t.Fatalf("语言包解析失败：%v", err)
	}
	prev := i18n.Default()
	i18n.SetDefault(b)
	defer i18n.SetDefault(prev)
	for _, key := range want {
		zh, en := b.T("zh-CN", key, 65536), b.T("en-US", key, 65536)
		if zh == key {
			t.Errorf("%s 在 zh-CN.yaml 里缺失", key)
		}
		if en == key {
			t.Errorf("%s 在 en-US.yaml 里缺失", key)
		}
		if strings.Count(zh, "%s") != strings.Count(en, "%s") {
			t.Errorf("%s 占位符个数两份不一致：%q / %q", key, zh, en)
		}
	}
}
