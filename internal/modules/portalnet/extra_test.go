package portalnet

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"net/url"
	"strings"
	"testing"

	"github.com/gin-gonic/gin"

	"nextools/core/config"
	"nextools/core/i18n"
)

// mustCopy 取「当前语言包里 key 的真实文案」，用来断言接口返回的就是那句话：
// 这样既锁住了 key↔文案的映射，也不会因为我把措辞改了就误报。
func mustCopy(t *testing.T, key string, args ...any) string {
	t.Helper()
	b := i18n.Default()
	if b == nil {
		t.Fatal("没挂语言包，mustCopy 无从取文案")
	}
	got := b.T("zh-CN", key, args...)
	if got == key {
		t.Fatalf("%s 在语言包里缺失", key)
	}
	return got
}

func assertCopy(t *testing.T, target, got, key string, args ...any) {
	t.Helper()
	if want := mustCopy(t, key, args...); got != want {
		t.Errorf("%s 的文案与语言包对不上：得到 %q，期望 %q（key=%s）", target, got, want, key)
	}
}

func extraRouter(t *testing.T) *gin.Engine {
	t.Helper()
	gin.SetMode(gin.TestMode)
	h := NewHandler()
	r := gin.New()
	r.GET("/ip", h.ProbeIP)
	r.GET("/rdap", h.LookupRDAP)
	r.GET("/fetch", h.FetchRawURL)
	r.GET("/enabled", h.Enabled)
	return r
}

func getJSON(t *testing.T, r *gin.Engine, target string) (int, envelope) {
	t.Helper()
	rec := httptest.NewRecorder()
	r.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, target, nil))
	var e envelope
	if err := json.Unmarshal(rec.Body.Bytes(), &e); err != nil {
		t.Fatalf("%s 的响应不是信封：%s", target, rec.Body.String())
	}
	return rec.Code, e
}

func TestCheckUserAgent(t *testing.T) {
	ok := []string{"", "Mozilla/5.0 (X11; Linux x86_64)", "bot/1.0"}
	for _, ua := range ok {
		if bad := checkUserAgent(ua); bad != "" {
			t.Errorf("checkUserAgent(%q) 不该拒：%s", ua, bad)
		}
	}
	reject := map[string]string{
		strings.Repeat("a", 201): "长度",
		strings.Repeat("用", 201): "长度要按字符数算，中文 201 字也要拒",
		"Mozilla\r\nX-Evil: 1":   "换行",
		"Mozilla\nGet: /evil":    "换行",
		"Mozilla\x00":            "空字节",
		"Mozilla\x01abc":         "控制字符",
	}
	for ua, why := range reject {
		if bad := checkUserAgent(ua); bad == "" {
			t.Errorf("checkUserAgent 必须拒掉（%s）：串首 12 字符 %q", why, ua[:min(12, len(ua))])
		}
	}
}

func TestBuildTemplatedURL(t *testing.T) {
	if _, err := buildTemplatedURL("https://api.example.com/json", "{ip}", "8.8.8.8"); err == nil {
		t.Error("模板里没有占位符时必须报错，否则会打到一个固定地址还自以为在查 IP")
	}
	u, err := buildTemplatedURL("https://ipapi.co/{ip}/json/", "{ip}", "8.8.8.8")
	if err != nil || u.Host != "ipapi.co" || u.Path != "/8.8.8.8/json/" {
		t.Errorf("正常模板拼错了：%+v %v", u, err)
	}
	// 运维把端点配成内网地址，也要在这里就被挡住：开关只说明"允许出网"，不说明"可以去内网"。
	if _, err := buildTemplatedURL("http://127.0.0.1/{ip}", "{ip}", "8.8.8.8"); err == nil {
		t.Error("端点指向环回必须拒绝")
	} else if !strings.Contains(err.Error(), ErrBlocked.Error()) {
		t.Errorf("期望 ErrBlocked，实际 %v", err)
	}
	if _, err := buildTemplatedURL("ftp://api.example.com/{ip}", "{ip}", "8.8.8.8"); err == nil {
		t.Error("非 http(s) 端点必须拒绝")
	}
	// 调用方传进来的是已 PathEscape 的值：问号被转义进路径、不会开出新的查询串
	u, err = buildTemplatedURL("https://api.example.com/{ip}/x", "{ip}", url.PathEscape("8.8.8.8?a=1"))
	if err != nil {
		t.Errorf("转义后的值不该被拒：%v", err)
	}
	if u.RawQuery != "" || strings.Contains(u.EscapedPath(), "?") {
		t.Errorf("转义没起作用，查询串被拼进路径：%+v（EscapedPath=%q）", u, u.EscapedPath())
	}
}

func TestIPAndRDAPValidateInputs(t *testing.T) {
	withLocaleBundle(t)
	t.Setenv("NEXADMIN_PORTAL_NET_PROBE", "true")
	r := extraRouter(t)

	_, e := getJSON(t, r, "/ip?ip=abc")
	assertCopy(t, "/ip?ip=abc", e.Message, "portal.net_bad_ip", "abc")
	_, e = getJSON(t, r, "/ip?ip=999.1.1.1")
	assertCopy(t, "/ip?ip=999.1.1.1", e.Message, "portal.net_bad_ip", "999.1.1.1")

	// 故意把端点配成元数据地址：守卫必须覆盖运维模板，开关只代表"允许出网"，不代表"可以去内网"。
	t.Setenv("NEXADMIN_PORTAL_IP_API", "http://169.254.169.254/{ip}")
	_, e = getJSON(t, r, "/ip?ip=8.8.8.8")
	assertCopy(t, "端点指向元数据", e.Message, "portal.net_blocked_host")

	t.Setenv("NEXADMIN_PORTAL_IP_API", "https://api.example.com/json")
	_, e = getJSON(t, r, "/ip?ip=8.8.8.8")
	assertCopy(t, "模板缺占位符", e.Message, "portal.net_bad_endpoint", "环境变量里的地址模板缺少 {ip} 占位符")

	t.Setenv("NEXADMIN_PORTAL_RDAP", "https://rdap.org/domain/{domain}")
	_, e = getJSON(t, r, "/rdap?domain=")
	assertCopy(t, "/rdap?domain=", e.Message, "portal.net_bad_url")
	_, e = getJSON(t, r, "/rdap?domain=127.0.0.1")
	assertCopy(t, "/rdap?domain=127.0.0.1", e.Message, "portal.net_blocked_host")
	_, e = getJSON(t, r, "/rdap?domain=intranet")
	assertCopy(t, "/rdap?domain=intranet", e.Message, "portal.net_blocked_host")
}

func TestFetchRejectsHeaderInjection(t *testing.T) {
	withLocaleBundle(t)
	t.Setenv("NEXADMIN_PORTAL_NET_PROBE", "true")
	r := extraRouter(t)

	_, e := getJSON(t, r, "/fetch?url=https://example.com&ua=Mozilla%0D%0AX-Evil%3A%201")
	assertCopy(t, "UA 带 CR/LF", e.Message, "portal.net_bad_ua", "不允许包含换行或空字节")

	_, e = getJSON(t, r, "/fetch?url=http://127.0.0.1/&ua=Mozilla")
	assertCopy(t, "目标指向环回", e.Message, "portal.net_blocked_host")

	_, e = getJSON(t, r, "/fetch?url=https://example.com&ua="+url.QueryEscape(strings.Repeat("u", 250)))
	assertCopy(t, "UA 超长", e.Message, "portal.net_bad_ua", "长度超过 200 字符")
}

func TestEnabledListsAllProbes(t *testing.T) {
	r := extraRouter(t)
	_, e := getJSON(t, r, "/enabled")
	list, _ := e.Data["probes"].([]any)
	joined := make([]string, 0, len(list))
	for _, v := range list {
		joined = append(joined, v.(string))
	}
	for _, want := range []string{"http", "seo", "robots", "dns", "ip", "rdap", "fetch"} {
		found := false
		for _, v := range joined {
			if v == want {
				found = true
			}
		}
		if !found {
			t.Errorf("enabled 的 probes 少了 %s（前端据此判断能力面）：%v", want, joined)
		}
	}
}

// TestExtraLocaleKeys 保证新加的 key 也在两份语言包里（同 handler_test 的口径，但覆盖 extra.go）。
func TestExtraLocaleKeys(t *testing.T) {
	b, err := i18n.New([]config.Language{
		{Code: "zh-CN", Name: "简体中文", Dir: "ltr", Default: true},
		{Code: "en-US", Name: "English", Dir: "ltr"},
	}, "zh-CN", "../../../config/locales")
	if err != nil {
		t.Fatalf("语言包解析失败：%v", err)
	}
	for _, key := range []string{"portal.net_bad_ip", "portal.net_bad_endpoint", "portal.net_bad_ua"} {
		if b.T("zh-CN", key, "x") == key {
			t.Errorf("%s 在 zh-CN.yaml 里缺失", key)
		}
		if b.T("en-US", key, "x") == key {
			t.Errorf("%s 在 en-US.yaml 里缺失", key)
		}
	}
}
