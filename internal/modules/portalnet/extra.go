package portalnet

import (
	"errors"
	"fmt"
	"io"
	"net"
	"net/http"
	"net/url"
	"os"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/gin-gonic/gin"

	"nextools/core/response"
)

// extra.go 是 TOOLS.md ⑦「IP/归属」「WHOIS / DNS」「UA 模拟」这三行的服务端通道。
// 共同前提：都受 Enabled() 开关约束，都走 guard.go 的白名单客户端，
// 外部 API 的地址只能由运维用环境变量给，绝不接受用户提交的 URL 决定打到哪儿。

const (
	maxIPBodyBytes   = 64 << 10
	maxRDAPBodyBytes = 256 << 10
	maxRawBodyBytes  = 512 << 10
	maxUserAgentLen  = 200
)

// envOrDef 读环境变量，空则用默认值。
func envOrDef(key, def string) string {
	if v := strings.TrimSpace(os.Getenv(key)); v != "" {
		return v
	}
	return def
}

// ProbeIP 查 IP 归属。外部 API 由 NEXADMIN_PORTAL_IP_API 指定，模板里 {ip} 会被 URL 转义后的地址替换。
// 不给 ip 参数时查的是「当前这个请求的来源 IP」，这也是最常见的用法。
func (h *Handler) ProbeIP(c *gin.Context) {
	if !Enabled() {
		response.Fail(c, response.BadRequest("portal.net_disabled"))
		return
	}
	tmpl := envOrDef("NEXADMIN_PORTAL_IP_API", "https://ipapi.co/{ip}/json/")
	target := strings.TrimSpace(c.Query("ip"))
	if target == "" {
		target = c.ClientIP()
	}
	ip := net.ParseIP(target)
	if ip == nil {
		response.Fail(c, response.BadRequest("portal.net_bad_ip", target))
		return
	}
	u, err := buildTemplatedURL(tmpl, "{ip}", url.PathEscape(ip.String()))
	if err != nil {
		response.Fail(c, endpointError(err))
		return
	}
	status, body, note, err := h.fetchRaw(c, u, defaultProbeUA(c), maxIPBodyBytes)
	if err != nil {
		response.Fail(c, guardError(err))
		return
	}
	response.OK(c, gin.H{
		"queriedIp": ip.String(),
		"endpoint":  u.Scheme + "://" + u.Host, // 只回主机，不回带参模板，省得把运维配的地址细节外泄
		"status":    status,
		"body":      string(body),
		"note":      note,
	})
}

// LookupRDAP 走 RDAP（WHOIS 的现代替代）。注册局地址由 NEXADMIN_PORTAL_RDAP 指定，默认 rdap.org 引导。
func (h *Handler) LookupRDAP(c *gin.Context) {
	if !Enabled() {
		response.Fail(c, response.BadRequest("portal.net_disabled"))
		return
	}
	domain, err := ValidateHost(c.Query("domain"))
	if err != nil {
		response.Fail(c, guardError(err))
		return
	}
	tmpl := envOrDef("NEXADMIN_PORTAL_RDAP", "https://rdap.org/domain/{domain}")
	u, err := buildTemplatedURL(tmpl, "{domain}", url.PathEscape(domain))
	if err != nil {
		response.Fail(c, endpointError(err))
		return
	}
	status, body, note, err := h.fetchRaw(c, u, defaultProbeUA(c), maxRDAPBodyBytes)
	if err != nil {
		response.Fail(c, guardError(err))
		return
	}
	response.OK(c, gin.H{
		"domain":   domain,
		"endpoint": u.Scheme + "://" + u.Host,
		"status":   status,
		"json":     string(body),
		"note":     note + "；RDAP 返回的是注册局/注册商公开数据，不同 TLD 字段覆盖度差别很大",
	})
}

// FetchRawURL 是「按指定 UA 抓一份原始响应」：TOOLS.md ⑦「UA 模拟」那一行。
// 只发 GET、不带 cookie、不执行 JS，正文限 512 KB。
func (h *Handler) FetchRawURL(c *gin.Context) {
	u, ok := h.target(c)
	if !ok {
		return
	}
	ua := defaultProbeUA(c)
	if bad := checkUserAgent(ua); bad != "" {
		response.Fail(c, response.BadRequest("portal.net_bad_ua", bad))
		return
	}
	start := time.Now()
	status, hdr, body, final, err := h.fetchRawFull(c, u, ua, maxRawBodyBytes)
	if err != nil {
		response.Fail(c, guardError(err))
		return
	}
	truncated := int64(len(body)) >= maxRawBodyBytes
	response.OK(c, gin.H{
		"finalUrl":   final,
		"status":     status,
		"statusText": statusTextFromHeader(status),
		"headers":    plainHeaders(hdr),
		"bytes":      len(body),
		"truncated":  truncated,
		"body":       string(body),
		"ms":         time.Since(start).Milliseconds(),
		"userAgent":  ua,
		"limit":      fmt.Sprintf("正文最多取 %d 字节；不执行页面脚本，也不发送任何 cookie", maxRawBodyBytes),
	})
}

func defaultProbeUA(c *gin.Context) string {
	if v := strings.TrimSpace(c.Query("ua")); v != "" {
		return v
	}
	return userAgent
}

// checkUserAgent 挡 header 注入：CR/LF 能把一个查询参数变成任意响应头甚至请求走私。
func checkUserAgent(ua string) string {
	if ua == "" {
		return ""
	}
	if utf8.RuneCountInString(ua) > maxUserAgentLen {
		return "长度超过 200 字符"
	}
	if strings.ContainsAny(ua, "\r\n\x00") {
		return "不允许包含换行或空字节"
	}
	for _, r := range ua {
		if r < 0x20 {
			return "不允许包含控制字符"
		}
	}
	return ""
}

// endpointError 分两档：模板本身写错（运维问题，要告诉他哪个环境变量）
// 与模板指向了不该去的地方（安全判定，必须走 net_blocked_host / net_bad_url 的正常文案），
// 否则用户看到的是把 i18n key 抠进句子里的怪话。
func endpointError(err error) error {
	if errors.Is(err, ErrBadURL) || errors.Is(err, ErrBlocked) {
		return guardError(err)
	}
	return response.BadRequest("portal.net_bad_endpoint", err.Error())
}

// buildTemplatedURL 把占位符换成已转义的值，再整体过一遍地址校验：
// 运维模板写错（比如 {ip} 被塞进 scheme 位置）要在这里就报错，而不是让请求乱打。
func buildTemplatedURL(tmpl, placeholder, value string) (*url.URL, error) {
	if !strings.Contains(tmpl, placeholder) {
		return nil, errors.New("环境变量里的地址模板缺少 " + placeholder + " 占位符")
	}
	raw := strings.ReplaceAll(tmpl, placeholder, value)
	u, err := ValidateURL(raw)
	if err != nil {
		return nil, err
	}
	return u, nil
}

func (h *Handler) fetchRaw(c *gin.Context, u *url.URL, ua string, maxBytes int64) (int, []byte, string, error) {
	status, hdr, body, _, err := h.fetchRawFull(c, u, ua, maxBytes)
	if err != nil {
		return 0, nil, "", err
	}
	note := ""
	if ct := hdr.Get("Content-Type"); ct != "" {
		note = "返回类型 " + ct
	}
	return status, body, note, nil
}

func (h *Handler) fetchRawFull(c *gin.Context, u *url.URL, ua string, maxBytes int64) (int, http.Header, []byte, string, error) {
	req, err := http.NewRequestWithContext(c.Request.Context(), http.MethodGet, u.String(), nil)
	if err != nil {
		return 0, nil, nil, "", ErrBadURL
	}
	req.Header.Set("User-Agent", ua)
	req.Header.Set("Accept", "application/json,text/plain;q=0.9,*/*;q=0.5")
	resp, err := h.client.Do(req)
	if err != nil {
		return 0, nil, nil, "", err
	}
	defer resp.Body.Close()
	body, err := io.ReadAll(io.LimitReader(resp.Body, maxBytes+1))
	if err != nil {
		return resp.StatusCode, resp.Header, nil, resp.Request.URL.String(), err
	}
	if int64(len(body)) > maxBytes {
		body = body[:maxBytes]
	}
	return resp.StatusCode, resp.Header, body, resp.Request.URL.String(), nil
}

// statusTextFromHeader 给一个人类可读的状态说明；这里没有 http.Response，只能按码号取标准短语。
func statusTextFromHeader(code int) string {
	if s := http.StatusText(code); s != "" {
		return s
	}
	return ""
}
