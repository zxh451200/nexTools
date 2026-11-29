package portalai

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

func newRouter() (*gin.Engine, *Handler) {
	gin.SetMode(gin.TestMode)
	r := gin.New()
	h := NewHandler()
	r.POST("/portal/ai/chat", h.Chat)
	r.POST("/portal/ai/image", h.Image)
	return r, h
}

func TestChat_NotConfigured(t *testing.T) {
	os.Unsetenv("NEXADMIN_PORTAL_AI_KEY")
	r, _ := newRouter()
	req := httptest.NewRequest(http.MethodPost, "/portal/ai/chat", strings.NewReader(`{"prompt":"hi"}`))
	req.Header.Set("Content-Type", "application/json")
	w := httptest.NewRecorder()
	r.ServeHTTP(w, req)
	if w.Code != http.StatusBadRequest {
		t.Fatalf("want 400 got %d body=%s", w.Code, w.Body.String())
	}
	// Message 走 i18n；未注册 key 时原样回吐 portal.ai_not_configured
	if body := w.Body.String(); !strings.Contains(body, "portal.ai_not_configured") {
		t.Fatalf("body should carry portal.ai_not_configured, got %s", body)
	}
}

func TestChat_EmptyPromptRejected(t *testing.T) {
	os.Unsetenv("NEXADMIN_PORTAL_AI_KEY")
	r, _ := newRouter()
	req := httptest.NewRequest(http.MethodPost, "/portal/ai/chat", strings.NewReader(`{}`))
	req.Header.Set("Content-Type", "application/json")
	w := httptest.NewRecorder()
	r.ServeHTTP(w, req)
	if w.Code != http.StatusBadRequest {
		t.Fatalf("want 400 (binding required) got %d", w.Code)
	}
}

func TestImage_NotConfigured(t *testing.T) {
	os.Unsetenv("NEXADMIN_PORTAL_IMG_BASE_URL")
	os.Unsetenv("NEXADMIN_PORTAL_IMG_KEY")
	os.Unsetenv("NEXADMIN_PORTAL_AI_KEY")
	r, _ := newRouter()
	req := httptest.NewRequest(http.MethodPost, "/portal/ai/image", strings.NewReader(`{"prompt":"cat"}`))
	req.Header.Set("Content-Type", "application/json")
	w := httptest.NewRecorder()
	r.ServeHTTP(w, req)
	if w.Code != http.StatusBadRequest {
		t.Fatalf("want 400 got %d body=%s", w.Code, w.Body.String())
	}
}

func TestChat_UpstreamHappyPath(t *testing.T) {
	up := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, req *http.Request) {
		if req.URL.Path != "/v1/chat/completions" {
			http.NotFound(w, req)
			return
		}
		if got := req.Header.Get("Authorization"); got != "Bearer test-key" {
			t.Errorf("upstream saw Authorization=%q", got)
			w.WriteHeader(http.StatusUnauthorized)
			return
		}
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write([]byte(`{"choices":[{"message":{"content":"你好"}}]}`))
	}))
	defer up.Close()
	t.Setenv("NEXADMIN_PORTAL_AI_KEY", "test-key")
	t.Setenv("NEXADMIN_PORTAL_AI_BASE_URL", up.URL+"/v1")
	r, _ := newRouter()
	req := httptest.NewRequest(http.MethodPost, "/portal/ai/chat", strings.NewReader(`{"prompt":"hi"}`))
	req.Header.Set("Content-Type", "application/json")
	w := httptest.NewRecorder()
	r.ServeHTTP(w, req)
	if w.Code != http.StatusOK {
		t.Fatalf("want 200 got %d body=%s", w.Code, w.Body.String())
	}
	var j struct {
		Data struct {
			Content string `json:"content"`
			Model   string `json:"model"`
		} `json:"data"`
	}
	if err := json.Unmarshal(w.Body.Bytes(), &j); err != nil {
		t.Fatal(err)
	}
	if j.Data.Content != "你好" {
		t.Fatalf("content mismatch: %q", j.Data.Content)
	}
	if j.Data.Model != "deepseek-chat" {
		t.Fatalf("default model should be deepseek-chat, got %q", j.Data.Model)
	}
}

func TestChat_UpstreamErrorMappedTo500(t *testing.T) {
	up := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.WriteHeader(http.StatusTooManyRequests)
		_, _ = w.Write([]byte(`{"error":"rate limited"}`))
	}))
	defer up.Close()
	t.Setenv("NEXADMIN_PORTAL_AI_KEY", "test-key")
	t.Setenv("NEXADMIN_PORTAL_AI_BASE_URL", up.URL+"/v1")
	r, _ := newRouter()
	req := httptest.NewRequest(http.MethodPost, "/portal/ai/chat", strings.NewReader(`{"prompt":"hi"}`))
	req.Header.Set("Content-Type", "application/json")
	w := httptest.NewRecorder()
	r.ServeHTTP(w, req)
	if w.Code != http.StatusInternalServerError {
		t.Fatalf("want 500 mapped got %d body=%s", w.Code, w.Body.String())
	}
}

// TestCheckVisionImage 钉住 ⑤「拍照翻译」的输入面：只收本机 base64 图片。
// 放 http(s) 地址进来，这个匿名接口就成了「替调用方拉任意 URL」的取图器——那是 SSRF，不是功能。
func TestCheckVisionImage(t *testing.T) {
	allow := []string{
		"",
		"data:image/png;base64,iVBORw0KGgo=",
		"data:image/jpeg;base64,/9j/4AAQSkZJRgABAQ==",
		"data:image/webp;base64,UklGRiQ=",
		"data:image/gif;base64,R0lGODdh",
	}
	for _, s := range allow {
		if bad := checkVisionImage(s); bad != "" {
			t.Errorf("合法图片被拒了：%q → %s", s[:min(40, len(s))], bad)
		}
	}
	reject := map[string]string{
		"https://evil.example.com/a.png":                                 "远程地址必须拒（data: 之外一律不收）",
		"http://127.0.0.1:8080/x.png":                                    "环回地址必须拒",
		"data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=":                     "SVG 必须拒（可嵌脚本）",
		"data:application/pdf;base64,AAAA":                               "非图片 MIME 必须拒",
		"data:image/png;base64,!!!!not-base64!!!!":                       "非法 base64 必须拒",
		"data:image/png;base64," + strings.Repeat("A", maxImageBytes+10): "超长必须拒",
	}
	for s, why := range reject {
		if bad := checkVisionImage(s); bad == "" {
			t.Errorf("%s：%q 必须被拒", why, s[:min(48, len(s))])
		} else if !strings.Contains(bad, "）") && !strings.Contains(bad, "：") {
			t.Errorf("拒绝原因要能读（含下一步动作），实际：%s", bad)
		}
	}
}

// TestChat_VisionShapeAndModel 验两件事：带了图就发多模态数组并走视觉模型；没带图形状一字不变。
func TestChat_VisionShapeAndModel(t *testing.T) {
	var got map[string]any
	up := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		_ = json.NewDecoder(r.Body).Decode(&got)
		w.Header().Set("content-type", "application/json")
		_, _ = w.Write([]byte(`{"choices":[{"message":{"content":"translated"}}]}`))
	}))
	defer up.Close()
	t.Setenv("NEXADMIN_PORTAL_AI_KEY", "test-key")
	t.Setenv("NEXADMIN_PORTAL_AI_BASE_URL", up.URL+"/v1")
	t.Setenv("NEXADMIN_PORTAL_AI_MODEL", "text-model")
	t.Setenv("NEXADMIN_PORTAL_AI_VISION_MODEL", "vision-model")
	r, _ := newRouter()

	// 纯文本：content 必须是字符串（回归：我改成了 []any 之后，这一形状不能变）
	req := httptest.NewRequest(http.MethodPost, "/portal/ai/chat", strings.NewReader(`{"prompt":"hi","system":"sys"}`))
	req.Header.Set("Content-Type", "application/json")
	w := httptest.NewRecorder()
	r.ServeHTTP(w, req)
	if w.Code != 200 {
		t.Fatalf("纯文本 200 期待，实际 %d %s", w.Code, w.Body.String())
	}
	if strings.Contains(w.Body.String(), `"vision":true`) {
		t.Error("没带图时不能报 vision=true")
	}
	msgs, _ := got["messages"].([]any)
	if _, ok := msgs[len(msgs)-1].(map[string]any)["content"].(string); !ok {
		t.Fatalf("纯文本的 user.content 必须还是字符串，实际 %T", msgs[len(msgs)-1].(map[string]any)["content"])
	}
	if got["model"] != "text-model" {
		t.Errorf("纯文本应走 NEXADMIN_PORTAL_AI_MODEL，实际 %v", got["model"])
	}

	// 带图：content 变数组，且默认模型换成视觉模型
	body := `{"prompt":"翻成中文","image":"data:image/png;base64,iVBORw0KGgo="}`
	req2 := httptest.NewRequest(http.MethodPost, "/portal/ai/chat", strings.NewReader(body))
	req2.Header.Set("Content-Type", "application/json")
	w2 := httptest.NewRecorder()
	r.ServeHTTP(w2, req2)
	if w2.Code != 200 {
		t.Fatalf("带图应 200，实际 %d %s", w2.Code, w2.Body.String())
	}
	if !strings.Contains(w2.Body.String(), `"vision":true`) {
		t.Errorf("响应要如实标出这次走了视觉： %s", w2.Body.String())
	}
	if got["model"] != "vision-model" {
		t.Errorf("带图必须走 VISION_MODEL，实际 %v", got["model"])
	}
	msgs2, _ := got["messages"].([]any)
	last := msgs2[len(msgs2)-1].(map[string]any)
	parts, ok := last["content"].([]any)
	if !ok || len(parts) != 2 {
		t.Fatalf("多模态 content 必须是 [text, image_url] 两段，实际 %#v", last["content"])
	}
	if m, _ := parts[0].(map[string]any); m["type"] != "text" {
		t.Errorf("第一段应是 text，实际 %#v", parts[0])
	}
	img, _ := parts[1].(map[string]any)
	if img["type"] != "image_url" {
		t.Fatalf("第二段应是 image_url，实际 %#v", parts[1])
	}
	if u, _ := img["image_url"].(map[string]any); u["url"] != "data:image/png;base64,iVBORw0KGgo=" {
		t.Errorf("data URL 被改写了：%v", u["url"])
	}
}

// TestLocaleKeysDeclaredInBothFiles 与 portalnet/portalapi 同口径：本包用到的 portal.* key
// 必须在两份语言包里都在、%s 个数一致（值里出现「xxx: yyy」没加引号会让整份 YAML 加载失败，而 go build 全绿）。
func TestLocaleKeysDeclaredInBothFiles(t *testing.T) {
	src, err := os.ReadFile("handler.go")
	if err != nil {
		t.Fatal(err)
	}
	re := regexp.MustCompile(`"(portal\.[a-z_0-9]+)"`)
	used := map[string]bool{}
	for _, m := range re.FindAllStringSubmatch(string(src), -1) {
		used[m[1]] = true
	}
	if len(used) == 0 {
		t.Fatal("一个文案 key 都没扫到，说明扫描逻辑坏了")
	}
	dir := filepath.Join("..", "..", "..", "config", "locales")
	b, err := i18n.New([]config.Language{
		{Code: "zh-CN", Name: "简体中文", Dir: "ltr", Default: true},
		{Code: "en-US", Name: "English", Dir: "ltr"},
	}, "zh-CN", dir)
	if err != nil {
		t.Fatalf("语言包解析失败（多半是值里有冒号没加引号）：%v", err)
	}
	prev := i18n.Default()
	i18n.SetDefault(b)
	defer i18n.SetDefault(prev)
	for key := range used {
		zh, en := b.T("zh-CN", key), b.T("en-US", key)
		if zh == key {
			t.Errorf("%s 在 zh-CN.yaml 里缺失", key)
		}
		if en == key {
			t.Errorf("%s 在 en-US.yaml 里缺失", key)
		}
		if strings.Count(zh, "%s") != strings.Count(en, "%s") {
			t.Errorf("%s 占位符个数两份不一致：zh=%q en=%q", key, zh, en)
		}
	}
	// ai_image_bad 是带 %s 的：漏了参数会把「图片不能用来问模型：%!s(MISSING)」推给用户。
	if n := strings.Count(b.T("zh-CN", "portal.ai_image_bad"), "%s"); n != 1 {
		t.Errorf("portal.ai_image_bad 应该正好一个 %%s，实际 %d", n)
	}
}
