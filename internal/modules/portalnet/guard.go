package portalnet

import (
	"context"
	"crypto/tls"
	"errors"
	"fmt"
	"io"
	"net"
	"net/http"
	"net/url"
	"os"
	"strings"
	"time"
)

// guard.go 是本模块的安全边界：匿名接口 + 服务端出网 = 必须先挡住 SSRF 与端口扫描。
// 注意：net.Dialer.Control 在 Windows 上会被忽略，所以这里不用它，
// 而是自己解析域名、逐个 IP 过白名单，再只连通过检查的那个 IP。

// Enabled 由环境变量决定，默认关闭：不开开关时服务器不会对外发任何请求。
func Enabled() bool {
	switch strings.ToLower(strings.TrimSpace(os.Getenv("NEXADMIN_PORTAL_NET_PROBE"))) {
	case "true", "1", "on", "yes":
		return true
	default:
		return false
	}
}

var (
	// ErrBadURL 输入不合法（缺协议、带账号密码、非 http(s)、过长）。
	ErrBadURL = errors.New("portal.net_bad_url")
	// ErrBlocked 目标被安全策略挡下（私网、环回、链路本地、云元数据、裸主机名、非常规端口）。
	ErrBlocked = errors.New("portal.net_blocked_host")
)

// 只放行常规 Web 端口：允许任意端口的探测接口等于内网端口扫描器。
var allowedPorts = map[string]bool{"": true, "80": true, "443": true}

var blockedSuffixes = []string{".local", ".internal", ".localhost", ".localdomain", ".home.arpa", ".svc", ".cluster.local"}

// AllowedIP 判定服务器是否允许连这个地址。
// 挡住：未指定、环回、组播/广播、链路本地（含云元数据 169.254.0.0/16）、
// 私网（IPv4 RFC1918 与 IPv6 ULA fc00::/7）、运营商级 NAT 100.64.0.0/10、
// 基准测试 198.18.0.0/15、IETF 保留 192.0.0.0/24、0.0.0.0/8、IPv4 兼容的 IPv6 前缀。
func AllowedIP(ip net.IP) bool {
	if len(ip) == 0 || ip.IsUnspecified() || ip.IsLoopback() || ip.IsMulticast() {
		return false
	}
	if ip.IsLinkLocalUnicast() || ip.IsLinkLocalMulticast() || ip.IsInterfaceLocalMulticast() {
		return false
	}
	if ip.IsPrivate() {
		return false
	}
	if ip.To4() == nil {
		if len(ip) != net.IPv6len {
			return false
		}
		// 6to4（2002::/16）与 TEREDO（2001::/32）能把内网地址包出去，各自按前缀精确拒。
		// 注意不能一刀切拒掉 2001::/16：2001:4800::/23 是 APM/6 公网段（Google 的 IPv6 就在里面）。
		if ip[0] == 0x20 && ip[1] == 0x02 {
			return false
		}
		if ip[0] == 0x20 && ip[1] == 0x01 && ip[2] == 0x00 && ip[3] == 0x00 {
			return false
		}
		return true
	}
	a := ip.To4()
	if a[0] == 0 { // 0.0.0.0/8
		return false
	}
	if a[0] >= 0xf0 { // 240/4 保留段，含 255.255.255.255 受限广播
		return false
	}
	if a[0] == 100 && a[1] >= 64 && a[1] <= 127 { // CGNAT
		return false
	}
	if a[0] == 198 && a[1] >= 18 && a[1] <= 19 { // 基准测试
		return false
	}
	if a[0] == 192 && a[1] == 0 && a[2] == 0 { // IETF 协议保留
		return false
	}
	return true
}

// ValidateURL 校验用户给的绝对地址；直接写 IP 的情况也在这里判。
func ValidateURL(raw string) (*url.URL, error) {
	raw = strings.TrimSpace(raw)
	if raw == "" || len(raw) > 2000 {
		return nil, ErrBadURL
	}
	u, err := url.Parse(raw)
	if err != nil {
		return nil, ErrBadURL
	}
	if u.Scheme != "http" && u.Scheme != "https" {
		return nil, ErrBadURL
	}
	if u.User != nil { // userinfo 常被用来骗过主机名校验
		return nil, ErrBadURL
	}
	host := strings.ToLower(u.Hostname())
	if host == "" || len(host) > 253 {
		return nil, ErrBadURL
	}
	if !allowedPorts[u.Port()] {
		return nil, ErrBlocked
	}
	if ip := net.ParseIP(host); ip != nil {
		if !AllowedIP(ip) {
			return nil, ErrBlocked
		}
		return u, nil
	}
	host = strings.TrimSuffix(host, ".")
	if !strings.Contains(host, ".") || !suffixAllowed(host) { // 裸主机名＝内网服务名
		return nil, ErrBlocked
	}
	return u, nil
}

// ValidateHost 给 DNS 查询用：只要主机名，允许用户把整条 URL 粘进来。
func ValidateHost(raw string) (string, error) {
	s := strings.ToLower(strings.TrimSpace(raw))
	if i := strings.Index(s, "://"); i >= 0 {
		s = s[i+3:]
	}
	if i := strings.IndexAny(s, "/?#"); i >= 0 {
		s = s[:i]
	}
	if h, _, err := net.SplitHostPort(s); err == nil { // 去掉 :443 这类端口
		s = h
	}
	s = strings.TrimSuffix(strings.TrimSuffix(s, "]"), ".")
	if ip := strings.TrimSuffix(strings.TrimPrefix(s, "["), "]"); net.ParseIP(ip) != nil {
		return "", ErrBlocked // 拿 IP 查正向记录没意义
	}
	if s == "" || len(s) > 253 || strings.ContainsAny(s, "@ \t") {
		return "", ErrBadURL
	}
	if !strings.Contains(s, ".") || !suffixAllowed(s) {
		return "", ErrBlocked
	}
	return s, nil
}

func suffixAllowed(host string) bool {
	for _, s := range blockedSuffixes {
		if strings.HasSuffix(host, s) {
			return false
		}
	}
	return true
}

// ipResolver 让「域名解析出来的那批 IP」这一步可以被测试替换掉：
// 否则 DNS 重绑定（域名解析到 127.0.0.1）这条最关键的攻击路径没法验证。
type ipResolver interface {
	LookupIPAddr(ctx context.Context, host string) ([]net.IPAddr, error)
}

// NewClient 返回一个「只连已验证公网 IP」的 HTTP 客户端；总超时 timeout。
func NewClient(timeout time.Duration) *http.Client {
	return clientWithResolver(timeout, net.DefaultResolver)
}

func clientWithResolver(timeout time.Duration, res ipResolver) *http.Client {
	dialer := &net.Dialer{Timeout: 5 * time.Second, KeepAlive: 30 * time.Second}
	tr := &http.Transport{
		Proxy:               nil, // 不吃环境代理，避免被指回内网
		TLSClientConfig:     &tls.Config{MinVersion: tls.VersionTLS12},
		TLSHandshakeTimeout: 5 * time.Second,
		MaxIdleConnsPerHost: 2,
		DialContext: func(ctx context.Context, network, addr string) (net.Conn, error) {
			host, port, err := net.SplitHostPort(addr)
			if err != nil {
				return nil, ErrBlocked
			}
			if port != "80" && port != "443" {
				return nil, ErrBlocked
			}
			if ip := net.ParseIP(host); ip != nil {
				if !AllowedIP(ip) {
					return nil, ErrBlocked
				}
				return dialer.DialContext(ctx, network, net.JoinHostPort(ip.String(), port))
			}
			ips, err := res.LookupIPAddr(ctx, host)
			if err != nil {
				return nil, fmt.Errorf("解析 %s 失败：%w", host, err)
			}
			last := error(ErrBlocked) // 一个公网地址都没有（解析为空或全是内网）时，报的就是这条
			for _, cand := range ips {
				if !AllowedIP(cand.IP) {
					continue // 只跳过被挡的那个地址，绝不拿它去拨号
				}
				conn, derr := dialer.DialContext(ctx, network, net.JoinHostPort(cand.IP.String(), port))
				if derr == nil {
					return conn, nil // 只连第一个通过检查的公网 IP
				}
				last = derr
			}
			return nil, last
		},
	}
	return &http.Client{
		Transport: tr,
		Timeout:   timeout,
		CheckRedirect: func(req *http.Request, via []*http.Request) error {
			if len(via) >= 5 {
				return errors.New("重定向超过 5 跳，已停止")
			}
			// 每一跳都重查：Location 完全可以指向内网地址。
			if _, err := ValidateURL(req.URL.String()); err != nil {
				return err
			}
			return nil
		},
	}
}

// fetchLimited 最多取 maxBytes 字节；超出直接报错，不静默给半份内容。
func fetchLimited(resp *http.Response, maxBytes int64) ([]byte, error) {
	body, err := io.ReadAll(io.LimitReader(resp.Body, maxBytes+1))
	if err != nil {
		return nil, err
	}
	if int64(len(body)) > maxBytes {
		return nil, fmt.Errorf("响应体超过 %d 字节上限，已放弃读取", maxBytes)
	}
	return body, nil
}
