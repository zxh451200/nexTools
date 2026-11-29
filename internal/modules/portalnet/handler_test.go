package portalnet

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"regexp"
	"strings"
	"testing"

	"github.com/gin-gonic/gin"

	"nextools/core/config"
	"nextools/core/i18n"
)

// withLocaleBundle 把真实的语言包（框架内置 + 本项目 config/locales 覆盖）挂上，
// 这样断言检查的是用户实际看到的那句话，而不是 i18n key。
func withLocaleBundle(t *testing.T) {
	t.Helper()
	prev := i18n.Default()
	dir := filepath.Join("..", "..", "..", "config", "locales")
	b, err := i18n.New([]config.Language{
		{Code: "zh-CN", Name: "简体中文", Dir: "ltr", Default: true},
		{Code: "en-US", Name: "English", Dir: "ltr"},
	}, "zh-CN", dir)
	if err != nil {
		t.Fatalf("加载语言包失败：%v", err)
	}
	i18n.SetDefault(b)
	t.Cleanup(func() { i18n.SetDefault(prev) })
}

func newTestRouter() (*gin.Engine, *Handler) {
	gin.SetMode(gin.TestMode)
	h := NewHandler()
	r := gin.New()
	r.GET("/http", h.ProbeHTTP)
	r.GET("/seo", h.ProbeSEO)
	r.GET("/robots", h.ProbeRobots)
	r.GET("/dns", h.LookupDNS)
	r.GET("/enabled", h.Enabled)
	return r, h
}

type envelope struct {
	Code    int            `json:"code"`
	Message string         `json:"message"`
	Data    map[string]any `json:"data"`
}

func doJSON(t *testing.T, r *gin.Engine, target string) (int, envelope) {
	t.Helper()
	rec := httptest.NewRecorder()
	req := httptest.NewRequest(http.MethodGet, target, nil)
	r.ServeHTTP(rec, req)
	var e envelope
	if err := json.Unmarshal(rec.Body.Bytes(), &e); err != nil {
		t.Fatalf("%s 的响应不是约定信封：%s", target, rec.Body.String())
	}
	return rec.Code, e
}

// TestEnabledProbeIsSilentlyOff 说明默认态：探测口关着，但 enabled 本身仍可匿名读，
// 前端靠它决定「提示去配环境变量」还是「报错」。
func TestEnabledProbeIsSilentlyOff(t *testing.T) {
	t.Setenv("NEXADMIN_PORTAL_NET_PROBE", "")
	r, _ := newTestRouter()
	code, e := doJSON(t, r, "/enabled")
	if code != http.StatusOK || e.Code != 0 {
		t.Fatalf("enabled 应始终 200/code0，得到 %d %+v", code, e)
	}
	if e.Data["enabled"] != false {
		t.Errorf("默认必须是关闭：%+v", e.Data)
	}
	if h, ok := e.Data["hint"].(string); !ok || !strings.Contains(h, "NEXADMIN_PORTAL_NET_PROBE") {
		t.Errorf("hint 要给出可操作的配置名，得到 %q", h)
	}
}

func TestAllProbesRefuseWhenDisabled(t *testing.T) {
	withLocaleBundle(t)
	t.Setenv("NEXADMIN_PORTAL_NET_PROBE", "")
	r, _ := newTestRouter()
	for _, target := range []string{
		"/http?url=https://example.com",
		"/seo?url=https://example.com",
		"/robots?url=https://example.com",
		"/dns?host=example.com",
	} {
		code, e := doJSON(t, r, target)
		if code != http.StatusBadRequest || e.Code != http.StatusBadRequest {
			t.Errorf("%s 未开启时应 400，得到 %d %+v", target, code, e)
		}
		if !strings.Contains(e.Message, "NEXADMIN_PORTAL_NET_PROBE") && !strings.Contains(e.Message, "net_disabled") {
			t.Errorf("%s 的文案要能引导去开开关，得到 %q", target, e.Message)
		}
	}
}

// TestStatusTextIsPhraseOnly 钉住一个「前端把码号和短语并排显示」导致的重复：
// 后端必须只回原因短语，否则界面出现「200 200 OK」。
func TestStatusTextIsPhraseOnly(t *testing.T) {
	for in, want := range map[string]string{
		"200 OK":                "OK",
		"404 Not Found":         "Not Found",
		"301 Moved Permanently": "Moved Permanently",
		"599 Weird":             "Weird",
		"204":                   "204",
	} {
		if got := statusTextOf(in); got != want {
			t.Errorf("statusTextOf(%q) = %q，期望 %q", in, got, want)
		}
	}
}

// TestProbesCarryGuardCopy 断言的是「文案里带着判据」：
// 只说「失败」的报错在这个站点上一再被打回，必须给出可行动的细节。
func TestProbesCarryGuardCopy(t *testing.T) {
	withLocaleBundle(t)
	t.Setenv("NEXADMIN_PORTAL_NET_PROBE", "true")
	r, _ := newTestRouter()
	cases := []struct{ target, want string }{
		{"/http?url=http://127.0.0.1/", "80/443"},
		{"/seo?url=http://169.254.169.254/", "80/443"},
		{"/robots?url=http://intranet/", "80/443"},
		{"/http?url=ftp://example.com", "http/https"},
		{"/http?url=", "http/https"},
		{"/dns?host=127.0.0.1", "80/443"},
		{"/dns?host=", "http/https"},
	}
	for _, tc := range cases {
		code, e := doJSON(t, r, tc.target)
		if code != http.StatusBadRequest || e.Code != http.StatusBadRequest {
			t.Errorf("%s 应 400，得到 %d %+v", tc.target, code, e)
			continue
		}
		if !strings.Contains(e.Message, tc.want) {
			t.Errorf("%s 的文案里应出现判据 %q，得到 %q", tc.target, tc.want, e.Message)
		}
	}
}

// TestLocaleKeysDeclaredInBothFiles 是防漂移的门禁：
// 代码里用到的每个 portal.* 文案 key，都必须在 zh-CN 与 en-US 两份里同时存在，且 %s 个数一致。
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
	zh := readPortalLocale(t, filepath.Join("..", "..", "..", "config", "locales", "zh-CN.yaml"))
	en := readPortalLocale(t, filepath.Join("..", "..", "..", "config", "locales", "en-US.yaml"))
	for key := range used {
		short := strings.TrimPrefix(key, "portal.")
		zv, zok := zh[short]
		ev, eok := en[short]
		if !zok {
			t.Errorf("%s 在 zh-CN.yaml 里缺失", key)
		}
		if !eok {
			t.Errorf("%s 在 en-US.yaml 里缺失", key)
		}
		if zok && eok && strings.Count(zv, "%s") != strings.Count(ev, "%s") {
			t.Errorf("%s 的占位符个数两份不一致：zh=%q en=%q", key, zv, ev)
		}
	}
}

// readPortalLocale 只做最小解析：这份文件是扁平的两层结构（portal: 下全是单行 key: value）。
func readPortalLocale(t *testing.T, path string) map[string]string {
	t.Helper()
	raw, err := os.ReadFile(path)
	if err != nil {
		t.Fatalf("读不到 %s：%v", path, err)
	}
	out := map[string]string{}
	inPortal := false
	for _, line := range strings.Split(string(raw), "\n") {
		line = strings.TrimRight(line, "\r")
		if line == "" || strings.HasPrefix(strings.TrimSpace(line), "#") {
			continue
		}
		if !strings.HasPrefix(line, " ") {
			inPortal = strings.TrimSpace(line) == "portal:"
			continue
		}
		if !inPortal {
			continue
		}
		k, v, ok := strings.Cut(strings.TrimSpace(line), ":")
		if !ok {
			continue
		}
		out[k] = strings.TrimSpace(v)
	}
	if len(out) == 0 {
		t.Fatalf("%s 里没解析出 portal 段", path)
	}
	return out
}
