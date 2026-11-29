package portalai

import (
	"bytes"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"os"
	"regexp"
	"strings"
	"time"

	"github.com/gin-gonic/gin"

	"nextools/core/response"
)

type Handler struct{}

func NewHandler() *Handler { return &Handler{} }

func envOr(key, def string) string {
	if v := strings.TrimSpace(os.Getenv(key)); v != "" {
		return v
	}
	return def
}

// maxImageBytes 是拍照翻译这一类「把图交给视觉模型」的上限：base64 后的字节数。
// 只收 data: URL 是刻意的——如果允许 http(s) 图片地址，这个匿名接口就变成了一台
// 替调用方去拉任意 URL 的取图机（SSRF + 把别人的内网地址喂给上游），那是另一个风险级别。
const maxImageBytes = 6 << 20 // ≈ 6 MB base64，约 4.5 MB 原图

// visionDataRe 只放常见四种图片；base64 主体必须是标准字母表。
var visionDataRe = regexp.MustCompile(`^data:image/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=\r\n]+$`)

// checkVisionImage 返回空串表示合法；否则是给用户看的中文原因（不含内部细节泄露）。
func checkVisionImage(s string) string {
	s = strings.TrimSpace(s)
	if s == "" {
		return ""
	}
	if !strings.HasPrefix(s, "data:") {
		return "图片只能是浏览器本机的 data: URL（base64）：本站不会替你从某个 http(s) 地址去取图，那样这个匿名接口就成了任意地址取图器。请在本机选图后由页面读成 base64 再发。"
	}
	if !visionDataRe.MatchString(s) {
		return "图片的 data: 头不认识：要 image/png、image/jpeg、image/webp 或 image/gif 之一，且后面必须是 base64 内容（SVG 里可能嵌脚本，本站不当图片上传）。"
	}
	if len(s) > maxImageBytes {
		return fmt.Sprintf("图片 base64 有 %s 字节，超过单次上限 %s 字节：请先把照片压小（门户有「图片压缩」与「图片格式转换」两个本机工具），或只截取要翻译的那块区域。",
			humanBytes(len(s)), humanBytes(maxImageBytes))
	}
	return ""
}

func humanBytes(n int) string {
	switch {
	case n >= 1<<20:
		return fmt.Sprintf("%.1f MB", float64(n)/float64(1<<20))
	case n >= 1<<10:
		return fmt.Sprintf("%.0f KB", float64(n)/float64(1<<10))
	default:
		return fmt.Sprintf("%d B", n)
	}
}

// Chat 走 OpenAI 兼容 /v1/chat/completions；未配置时返回 400，前端展示引导文案。
// 带了 image 就发多模态 content 数组（TOOLS.md ⑤「拍照翻译」= AI 视觉 + 翻译管线），文本请求的形状保持不变。
func (h *Handler) Chat(c *gin.Context) {
	var r struct {
		Prompt      string  `json:"prompt" binding:"required,max=8000"`
		System      string  `json:"system"`
		Model       string  `json:"model"`
		Temperature float64 `json:"temperature"`
		Image       string  `json:"image"`
	}
	if !response.BindJSON(c, &r) {
		return
	}
	if bad := checkVisionImage(r.Image); bad != "" {
		response.Fail(c, response.BadRequest("portal.ai_image_bad", bad))
		return
	}
	base := envOr("NEXADMIN_PORTAL_AI_BASE_URL", "https://api.deepseek.com/v1")
	key := strings.TrimSpace(os.Getenv("NEXADMIN_PORTAL_AI_KEY"))
	if key == "" {
		response.Fail(c, response.BadRequest("portal.ai_not_configured"))
		return
	}
	model := r.Model
	if model == "" {
		if strings.TrimSpace(r.Image) != "" {
			// 视觉与纯文本默认模型经常不是同一个：让运维能分开配，不强行用 deepseek-chat 去读图。
			model = envOr("NEXADMIN_PORTAL_AI_VISION_MODEL", envOr("NEXADMIN_PORTAL_AI_MODEL", "gpt-4o-mini"))
		} else {
			model = envOr("NEXADMIN_PORTAL_AI_MODEL", "deepseek-chat")
		}
	}
	temp := r.Temperature
	if temp == 0 {
		temp = 0.7
	}
	msgs := []any{}
	if r.System != "" {
		msgs = append(msgs, map[string]string{"role": "system", "content": r.System})
	}
	user := map[string]any{"role": "user"}
	if img := strings.TrimSpace(r.Image); img != "" {
		// OpenAI 兼容的多模态形状：content 变数组，text 在前、image_url 在后（各家视觉模型都吃这一套）。
		user["content"] = []any{
			map[string]any{"type": "text", "text": r.Prompt},
			map[string]any{"type": "image_url", "image_url": map[string]string{"url": strings.TrimSpace(r.Image)}},
		}
	} else {
		user["content"] = r.Prompt
	}
	msgs = append(msgs, user)
	payload, _ := json.Marshal(map[string]any{
		"model":       model,
		"messages":    msgs,
		"temperature": temp,
		"stream":      false,
	})
	req, err := http.NewRequestWithContext(c.Request.Context(), http.MethodPost, strings.TrimRight(base, "/")+"/chat/completions", bytes.NewReader(payload))
	if err != nil {
		response.Fail(c, response.Internal())
		return
	}
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Authorization", "Bearer "+key)
	client := &http.Client{Timeout: 60 * time.Second}
	resp, err := client.Do(req)
	if err != nil {
		response.Fail(c, response.Internal())
		return
	}
	defer resp.Body.Close()
	data, _ := io.ReadAll(resp.Body)
	if resp.StatusCode >= 400 {
		response.Fail(c, response.Internal())
		return
	}
	var parsed struct {
		Choices []struct {
			Message struct {
				Content string `json:"content"`
			} `json:"message"`
		} `json:"choices"`
	}
	if err := json.Unmarshal(data, &parsed); err != nil || len(parsed.Choices) == 0 {
		response.Fail(c, response.Internal())
		return
	}
	response.OK(c, gin.H{"content": parsed.Choices[0].Message.Content, "model": model, "vision": strings.TrimSpace(r.Image) != ""})
}

// Image 走 OpenAI 兼容 /v1/images/generations；上游返回 b64 或 url 均可透传。
func (h *Handler) Image(c *gin.Context) {
	var r struct {
		Prompt string `json:"prompt" binding:"required,max=2000"`
		Model  string `json:"model"`
		Size   string `json:"size"`
	}
	if !response.BindJSON(c, &r) {
		return
	}
	base := envOr("NEXADMIN_PORTAL_IMG_BASE_URL", "")
	if base == "" {
		response.Fail(c, response.BadRequest("portal.image_not_configured"))
		return
	}
	key := envOr("NEXADMIN_PORTAL_IMG_KEY", envOr("NEXADMIN_PORTAL_AI_KEY", ""))
	if key == "" {
		response.Fail(c, response.BadRequest("portal.image_key_missing"))
		return
	}
	model := r.Model
	if model == "" {
		model = envOr("NEXADMIN_PORTAL_IMG_MODEL", "dall-e-3")
	}
	size := r.Size
	if size == "" {
		size = "1024x1024"
	}
	payload, _ := json.Marshal(map[string]any{
		"model":           model,
		"prompt":          r.Prompt,
		"size":            size,
		"n":               1,
		"response_format": "b64_json",
	})
	req, err := http.NewRequestWithContext(c.Request.Context(), http.MethodPost, strings.TrimRight(base, "/")+"/images/generations", bytes.NewReader(payload))
	if err != nil {
		response.Fail(c, response.Internal())
		return
	}
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Authorization", "Bearer "+key)
	client := &http.Client{Timeout: 120 * time.Second}
	resp, err := client.Do(req)
	if err != nil {
		response.Fail(c, response.Internal())
		return
	}
	defer resp.Body.Close()
	data, _ := io.ReadAll(resp.Body)
	if resp.StatusCode >= 400 {
		response.Fail(c, response.Internal())
		return
	}
	var parsed struct {
		Data []struct {
			B64 string `json:"b64_json"`
			URL string `json:"url"`
		} `json:"data"`
	}
	if err := json.Unmarshal(data, &parsed); err != nil || len(parsed.Data) == 0 {
		response.Fail(c, response.Internal())
		return
	}
	img := parsed.Data[0]
	response.OK(c, gin.H{"model": model, "b64": img.B64, "url": img.URL})
}
