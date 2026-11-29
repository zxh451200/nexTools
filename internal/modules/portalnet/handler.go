package portalnet

import (
	"crypto/tls"
	"errors"
	"fmt"
	"net"
	"net/http"
	"net/http/httptrace"
	"net/url"
	"strings"
	"sync"
	"time"

	"github.com/gin-gonic/gin"

	"nextools/core/response"
)

const (
	maxHTTPBody   = 256 << 10 // 响应检查只取到 256 KiB
	maxSEOBody    = 1 << 20   // SEO 体检的 HTML 上限 1 MiB
	maxRobotsBody = 64 << 10
	requestTO     = 15 * time.Second
	userAgent     = "NexTools/1.0 (server-side site check)"
)

type Handler struct {
	client *http.Client
}

func NewHandler() *Handler { return &Handler{client: NewClient(requestTO)} }

// Enabled 让前端先问一句「服务端探测开没开」，没开时给出配置引导而不是报错。
func (h *Handler) Enabled(c *gin.Context) {
	response.OK(c, gin.H{
		"enabled": Enabled(),
		"probes":  []string{"http", "seo", "robots", "dns", "ip", "rdap", "fetch"},
		"hint":    "启用需要在服务端设置环境变量 NEXADMIN_PORTAL_NET_PROBE=true 后重启",
	})
}

// target 是所有出网接口共用的前置：开关 + 地址校验。校验失败时已经写好响应。
func (h *Handler) target(c *gin.Context) (*url.URL, bool) {
	if !Enabled() {
		response.Fail(c, response.BadRequest("portal.net_disabled"))
		return nil, false
	}
	u, err := ValidateURL(c.Query("url"))
	if err != nil {
		response.Fail(c, guardError(err))
		return nil, false
	}
	return u, true
}

// guardError 把安全/输入错误翻译成带中文文案的业务错误；抓取本身的失败留给各接口处理。
func guardError(err error) error {
	switch {
	case errors.Is(err, ErrBadURL):
		return response.BadRequest("portal.net_bad_url").Wrap(err)
	case errors.Is(err, ErrBlocked):
		return response.BadRequest("portal.net_blocked_host").Wrap(err)
	default:
		return response.BadRequest("portal.net_fetch_failed", err.Error()).Wrap(err)
	}
}

// get 发一次已校验的 GET；正文最多读 maxBytes，返回时连接已关闭。
// peer 是这次真正连上的地址（由 httptrace 在 ConnectStart 记下），用来回答「连的是 v4 还是 v6」——
// http.Response 上没有这个信息，只能从拨号回调里取。
func (h *Handler) get(c *gin.Context, u *url.URL, maxBytes int64) (*http.Response, []byte, string, error) {
	req, err := http.NewRequestWithContext(c.Request.Context(), http.MethodGet, u.String(), nil)
	if err != nil {
		return nil, nil, "", ErrBadURL
	}
	// ConnectStart 可能在 transport 的并发拨号（happy eyeballs）里被调用，所以加锁而不是裸赋值。
	var peerMu sync.Mutex
	peer := ""
	req = req.WithContext(httptrace.WithClientTrace(req.Context(), &httptrace.ClientTrace{
		ConnectStart: func(_, addr string) {
			peerMu.Lock()
			defer peerMu.Unlock()
			peer = addr
		},
	}))
	req.Header.Set("User-Agent", userAgent)
	req.Header.Set("Accept", "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8")
	resp, err := h.client.Do(req)
	if err != nil {
		return nil, nil, readPeer(&peerMu, &peer), err
	}
	defer resp.Body.Close()
	body, err := fetchLimited(resp, maxBytes)
	if err != nil {
		return resp, nil, readPeer(&peerMu, &peer), err
	}
	return resp, body, readPeer(&peerMu, &peer), nil
}

func readPeer(mu *sync.Mutex, s *string) string {
	mu.Lock()
	defer mu.Unlock()
	return *s
}

// hopCount 顺着 Go 在 resp.Request.Response 上留下的回溯链数重定向跳数。
func hopCount(resp *http.Response) int {
	n := 0
	for req := resp.Request; req != nil && req.Response != nil; req = req.Response.Request {
		if n++; n > 10 {
			break
		}
	}
	return n
}

// ProbeHTTP 返回状态码、头、TLS 与跳转信息。键名按前端 tools-x/srvnet.js 的契约：
// headers 是小写头名→单串值，bytes 只算响应体，ms 是整次抓取耗时。
func (h *Handler) ProbeHTTP(c *gin.Context) {
	u, ok := h.target(c)
	if !ok {
		return
	}
	start := time.Now()
	resp, body, peer, err := h.get(c, u, maxHTTPBody)
	if err != nil {
		response.Fail(c, guardError(err))
		return
	}
	response.OK(c, gin.H{
		"finalUrl":   resp.Request.URL.String(),
		"status":     resp.StatusCode,
		"statusText": statusTextOf(resp.Status),
		"ms":         time.Since(start).Milliseconds(),
		"bytes":      len(body),
		"truncated":  int64(len(body)) >= maxHTTPBody,
		"headers":    plainHeaders(resp.Header),
		"ipVersion":  ipVersionOf(peer),
		"proto":      resp.Proto,
		"hops":       hopCount(resp),
		"tls":        tlsInfo(resp.TLS),
		"limit":      fmt.Sprintf("响应体最多读 %d 字节，不含请求/响应头", maxHTTPBody),
	})
}

// statusTextOf 只取原因短语：resp.Status 形如 "200 OK"，而前端会把状态码单独排一遍，
// 直接给整串会显示成「200 200 OK」。
func statusTextOf(status string) string {
	if i := strings.IndexByte(status, ' '); i >= 0 {
		return status[i+1:]
	}
	return status
}

// plainHeaders 把响应头压成「小写名 → 单串值」，并隐去 Set-Cookie 的内容：
// 探测口不该把别人站点的会话 cookie 搬回浏览器。
func plainHeaders(h http.Header) map[string]string {
	out := make(map[string]string, len(h))
	for k, v := range h {
		name := strings.ToLower(k)
		if name == "set-cookie" {
			out[name] = fmt.Sprintf("%d 个（值已隐去）", len(v))
			continue
		}
		if len(v) > 20 {
			v = v[:20]
		}
		out[name] = strings.Join(v, ", ")
	}
	return out
}

// ipVersionOf 从 RemoteAddr（形如 1.2.3.4:443 或 [::1]:443）判断这次连的是 v4 还是 v6。
func ipVersionOf(remote string) string {
	host, _, err := net.SplitHostPort(remote)
	if err != nil {
		host = remote
	}
	addr := net.ParseIP(host)
	if addr == nil {
		return ""
	}
	if addr.To4() != nil {
		return "IPv4"
	}
	return "IPv6"
}

func tlsInfo(state *tls.ConnectionState) map[string]any {
	if state == nil {
		return nil
	}
	out := map[string]any{
		"version":  tlsVersionName(state.Version),
		"cipher":   tls.CipherSuiteName(state.CipherSuite),
		"verified": len(state.VerifiedChains) > 0,
	}
	if len(state.PeerCertificates) > 0 {
		leaf := state.PeerCertificates[0]
		out["subject"] = leaf.Subject.CommonName
		out["issuer"] = leaf.Issuer.CommonName
		out["notAfter"] = leaf.NotAfter.Format(time.RFC3339)
		out["expired"] = time.Now().After(leaf.NotAfter)
		out["dnsNames"] = leaf.DNSNames
	}
	return out
}

func tlsVersionName(v uint16) string {
	switch v {
	case tls.VersionTLS13:
		return "TLS 1.3"
	case tls.VersionTLS12:
		return "TLS 1.2"
	case tls.VersionTLS11:
		return "TLS 1.1"
	case tls.VersionTLS10:
		return "TLS 1.0"
	case tls.VersionSSL30:
		return "SSL 3.0"
	default:
		return "未知"
	}
}

// robotsURL 由已校验地址推出该站根目录下的 robots.txt。
func robotsURL(u *url.URL) *url.URL {
	return &url.URL{Scheme: u.Scheme, Host: u.Host, Path: "/robots.txt"}
}

// ProbeRobots 只负责「由服务器去取 robots.txt」，解析在门户本地做（tools-x/srvnet.js）。
// 两边各解析一遍会给出两个可能互相打脸的结论，所以解析只留一份。
func (h *Handler) ProbeRobots(c *gin.Context) {
	u, ok := h.target(c)
	if !ok {
		return
	}
	robots := robotsURL(u)
	start := time.Now()
	resp, body, _, err := h.get(c, robots, maxRobotsBody)
	if err != nil {
		response.Fail(c, guardError(err))
		return
	}
	response.OK(c, gin.H{
		"finalUrl":   resp.Request.URL.String(),
		"status":     resp.StatusCode,
		"statusText": statusTextOf(resp.Status),
		"exists":     resp.StatusCode == http.StatusOK,
		"body":       string(body),
		"bytes":      len(body),
		"truncated":  int64(len(body)) >= maxRobotsBody,
		"ms":         time.Since(start).Milliseconds(),
		"limit":      fmt.Sprintf("最多读 %d 字节", maxRobotsBody),
	})
}
