package portalnet

import (
	"context"
	"crypto/tls"
	"crypto/x509"
	"crypto/x509/pkix"
	"errors"
	"net"
	"net/http"
	"net/http/httptest"
	"net/url"
	"strings"
	"sync/atomic"
	"testing"
	"time"
)

func ip(s string) net.IP {
	v := net.ParseIP(s)
	if v == nil {
		panic("测试里写了非法 IP：" + s)
	}
	return v
}

// TestAllowedIPBoundaries 逐个卡在每个网段的「内侧/外侧」边界上：
// 任何一个前缀判断被改坏（含 off-by-one），这里必红。
func TestAllowedIPBoundaries(t *testing.T) {
	cases := []struct {
		ip   string
		want bool
		why  string
	}{
		{"8.8.8.8", true, "公网"},
		{"1.1.1.1", true, "公网"},
		{"172.32.0.1", true, "已离开 172.16/12"},
		{"9.255.255.255", true, "10/8 外侧"},
		{"100.63.255.255", true, "CGNAT 外侧"},
		{"100.128.0.0", true, "CGNAT 之后"},
		{"192.0.1.0", true, "保留段之后"},
		{"198.17.255.255", true, "基准测试段外侧"},
		{"198.20.0.0", true, "基准测试段之后"},
		{"169.253.0.1", true, "链路本地外侧"},
		{"2001:4860:8888::1", true, "APM/6 公网 IPv6（不能因为 2001::/16 误杀）"},
		{"2606:4700:4700::1111", true, "公网 IPv6"},
		{"2003::1", true, "公网 IPv6"},

		{"0.0.0.0", false, "未指定"},
		{"::", false, "未指定"},
		{"127.0.0.1", false, "环回"},
		{"127.255.255.255", false, "环回段任意地址"},
		{"::1", false, "IPv6 环回"},
		{"10.0.0.1", false, "RFC1918"},
		{"172.16.0.1", false, "RFC1918"},
		{"192.168.1.1", false, "RFC1918"},
		{"169.254.169.254", false, "云厂商元数据"},
		{"fe80::1", false, "链路本地"},
		{"fc00::1", false, "ULA"},
		{"fd12:3456::1", false, "ULA 任意段"},
		{"100.64.0.0", false, "CGNAT 起点"},
		{"100.127.255.255", false, "CGNAT 终点"},
		{"198.18.0.0", false, "基准测试段"},
		{"198.19.0.1", false, "基准测试段"},
		{"192.0.0.1", false, "IETF 协议保留"},
		{"0.1.2.3", false, "0/8"},
		{"224.0.0.1", false, "组播"},
		{"239.255.255.255", false, "SSM 组播"},
		{"240.0.0.0", false, "240/4 保留"},
		{"223.255.255.255", true, "组播段外侧"},
		{"255.255.255.255", false, "广播"},
		{"ff02::1", false, "IPv6 组播"},
		{"2002:c0a8:6401::1", false, "6to4（内嵌 192.168.100.1）"},
		{"2001:0000:4136:e378:8000:63bf:3fff:fdd2", false, "Teredo"},
		{"2001::1", false, "Teredo /32 起点"},
	}
	for _, tc := range cases {
		if got := AllowedIP(ip(tc.ip)); got != tc.want {
			t.Errorf("AllowedIP(%s) = %v, 期望 %v（%s）", tc.ip, got, tc.want, tc.why)
		}
	}
	if AllowedIP(nil) || AllowedIP(net.IP{}) || AllowedIP(net.IP{1}) {
		t.Error("空/畸形地址必须拒绝")
	}
}

func TestValidateURL(t *testing.T) {
	cases := []struct {
		raw  string
		want error
	}{
		{"https://example.com", nil},
		{"http://example.com:80/x", nil},
		{"https://example.com:443", nil},
		{"  https://example.com/a?b=1  ", nil},
		{"https://8.8.8.8", nil},
		{"ftp://example.com", ErrBadURL},
		{"file:///etc/passwd", ErrBadURL},
		{"example.com", ErrBadURL},
		{"//example.com", ErrBadURL},
		{"", ErrBadURL},
		{"https://user:pw@example.com", ErrBadURL},
		{"https://example.com:8080", ErrBlocked},
		{"https://example.com:22", ErrBlocked},
		{"http://127.0.0.1/", ErrBlocked},
		{"http://169.254.169.254/latest/meta-data/", ErrBlocked},
		{"http://10.0.0.5/", ErrBlocked},
		{"http://intranet/", ErrBlocked},
		{"http://db.internal:443/", ErrBlocked},
		{"https://foo.local", ErrBlocked},
		{"https://localhost.evil.com", nil}, // 公网域名的字符串里带 localhost 不算内网名
		{"https://example.svc", ErrBlocked},
		{"http://" + strings.Repeat("a", 250) + ".com", ErrBadURL},
		{"https://example.com/" + strings.Repeat("x", 2100), ErrBadURL},
		{"https://[::1]/", ErrBlocked},
	}
	for _, tc := range cases {
		_, err := ValidateURL(tc.raw)
		if !errors.Is(err, tc.want) {
			t.Errorf("ValidateURL(%q) err = %v, 期望 %v", tc.raw, err, tc.want)
		}
	}
}

func TestValidateHost(t *testing.T) {
	ok := []struct{ in, want string }{
		{"example.com", "example.com"},
		{"https://example.com/", "example.com"},
		{"http://example.com:443/a?b=1", "example.com"},
		{"www.example.com#frag", "www.example.com"},
		{"sub.example.com/path", "sub.example.com"},
		{"EXAMPLE.COM.", "example.com"},
		{"  Example.COM  ", "example.com"},
	}
	for _, tc := range ok {
		got, err := ValidateHost(tc.in)
		if err != nil || got != tc.want {
			t.Errorf("ValidateHost(%q) = %q, %v；期望 %q, nil", tc.in, got, err, tc.want)
		}
	}
	bad := map[string]error{
		"":                  ErrBadURL,
		"   ":               ErrBadURL,
		"intranet":          ErrBlocked,
		"db.internal":       ErrBlocked,
		"svc.cluster.local": ErrBlocked,
		"8.8.8.8":           ErrBlocked, // 拿 IP 查正向记录没意义
		"[::1]:53":          ErrBlocked,
		"127.0.0.1":         ErrBlocked,
		"a@b.com":           ErrBadURL,
		"a b.com":           ErrBadURL,
	}
	for h, want := range bad {
		if _, err := ValidateHost(h); !errors.Is(err, want) {
			t.Errorf("ValidateHost(%q) err = %v, 期望 %v", h, err, want)
		}
	}
}

func TestEnabledOnlyByEnv(t *testing.T) {
	t.Setenv("NEXADMIN_PORTAL_NET_PROBE", "")
	if Enabled() {
		t.Error("默认必须关闭：匿名接口不能天然是出网代理")
	}
	for _, v := range []string{"true", "TRUE", " 1", "on", "Yes"} {
		t.Setenv("NEXADMIN_PORTAL_NET_PROBE", v)
		if !Enabled() {
			t.Errorf("NEXADMIN_PORTAL_NET_PROBE=%q 应视为开启", v)
		}
	}
	for _, v := range []string{"0", "false", "no", "", "maybe"} {
		t.Setenv("NEXADMIN_PORTAL_NET_PROBE", v)
		if Enabled() {
			t.Errorf("NEXADMIN_PORTAL_NET_PROBE=%q 应视为关闭", v)
		}
	}
}

// TestClientRefusesLoopback 是最关键的一条：httptest 的服务就在 127.0.0.1，
// 客户端必须拒连。任何「解析后不校验就拨号」的改动都会让这条红。
func TestClientRefusesLoopback(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		t.Error("安全客户端不该连到环回地址")
	}))
	defer srv.Close()

	t.Setenv("NEXADMIN_PORTAL_NET_PROBE", "true")
	c := NewClient(3 * time.Second)
	// 直接给客户端（绕过 ValidateURL）：模拟「校验与拨号之间存在 TOCTOU」的攻击面，
	// 证明拨号期的 IP 校验独立生效，不依赖上游那道检查。
	u, err := parseRaw(srv.URL)
	if err != nil {
		t.Fatal(err)
	}
	req, _ := http.NewRequest(http.MethodGet, u.String(), nil)
	resp, err := c.Do(req)
	if err == nil {
		resp.Body.Close()
		t.Fatal("期望被 ErrBlocked 挡下，结果请求成功了")
	}
	if !errors.Is(err, ErrBlocked) {
		t.Fatalf("期望 ErrBlocked，实际 %v", err)
	}
}

// TestDialGuardIsIndependentOfRedirectGuard：把逐跳校验摘掉，目标仍是环回，
// 说明「拨号期校验」不是「重定向期校验」的附庸，两者各自能挡住。
func TestDialGuardIsIndependentOfRedirectGuard(t *testing.T) {
	var reached int32
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		atomic.AddInt32(&reached, 1)
		w.Write([]byte("ok"))
	}))
	defer srv.Close()

	c := NewClient(3 * time.Second)
	c.CheckRedirect = func(*http.Request, []*http.Request) error { return nil } // 摘掉逐跳校验，专测拨号期
	req, _ := http.NewRequest(http.MethodGet, srv.URL, nil)
	if resp, err := c.Do(req); err == nil {
		resp.Body.Close()
		t.Fatal("拨号期的 IP 校验必须挡住环回")
	} else if !errors.Is(err, ErrBlocked) {
		t.Fatalf("期望 ErrBlocked，实际 %v", err)
	}
	if atomic.LoadInt32(&reached) != 0 {
		t.Error("服务器不该真的访问到目标")
	}
}

func TestCheckRedirectRejectsPrivateTarget(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(http.ResponseWriter, *http.Request) {}))
	defer srv.Close()
	c := NewClient(3 * time.Second)
	req, _ := http.NewRequest(http.MethodGet, srv.URL, nil)
	if err := c.CheckRedirect(req, []*http.Request{req}); !errors.Is(err, ErrBlocked) {
		t.Fatalf("重定向指向环回时应返回 ErrBlocked，实际 %v", err)
	}
	// 反向用例：指向公网域名的跳转必须放行，否则这层守卫会把正常站点全拦死。
	pub, _ := http.NewRequest(http.MethodGet, "https://example.com/x", nil)
	if err := c.CheckRedirect(pub, []*http.Request{req}); err != nil {
		t.Errorf("指向公网的重定向不该被拦，实际 %v", err)
	}
}

func TestCheckRedirectCapsHops(t *testing.T) {
	c := NewClient(3 * time.Second)
	req, _ := http.NewRequest(http.MethodGet, "https://example.com", nil)
	via := make([]*http.Request, 0, 6)
	for i := 0; i < 5; i++ {
		r, _ := http.NewRequest(http.MethodGet, "https://example.com", nil)
		via = append(via, r)
	}
	if err := c.CheckRedirect(req, via); err == nil {
		t.Fatal("超过 5 跳应停止跟随重定向")
	}
}

func TestFetchLimited(t *testing.T) {
	tests := []struct {
		limits  int64
		wantErr bool
	}{
		{1 << 10, false},
		{4, true},
	}
	for i, tc := range tests {
		rec := httptest.NewRecorder()
		rec.Body.WriteString("hello world")
		resp := rec.Result()
		_, err := fetchLimited(resp, tc.limits)
		if tc.wantErr && err == nil {
			t.Errorf("用例 %d：超过上限时应报错", i)
		}
		if !tc.wantErr && err != nil {
			t.Errorf("用例 %d：不该报错，实际 %v", i, err)
		}
	}
}

func TestHopCount(t *testing.T) {
	first, _ := http.NewRequest(http.MethodGet, "https://a.example", nil)
	mid, _ := http.NewRequest(http.MethodGet, "https://b.example", nil)
	final, _ := http.NewRequest(http.MethodGet, "https://c.example", nil)
	firstResp := &http.Response{StatusCode: 301, Request: first}
	midResp := &http.Response{StatusCode: 302, Request: mid}
	first.Response = nil
	mid.Response = firstResp
	final.Response = midResp
	finalResp := &http.Response{StatusCode: 200, Request: final}
	if got := hopCount(finalResp); got != 2 {
		t.Errorf("hopCount = %d，期望 2", got)
	}
	if got := hopCount(&http.Response{StatusCode: 200, Request: first}); got != 0 {
		t.Errorf("无跳转时 hopCount = %d，期望 0", got)
	}
}

func TestPlainHeadersMasksSetCookie(t *testing.T) {
	h := http.Header{}
	h.Add("Set-Cookie", "session=super-secret-value")
	h.Add("Content-Type", "text/html; charset=utf-8")
	h.Add("Link", "<a>; rel=x")
	h.Add("Link", "<b>; rel=y")
	out := plainHeaders(h)
	if v := out["set-cookie"]; strings.Contains(v, "super-secret") {
		t.Errorf("Set-Cookie 的值必须隐去，实际：%q", v)
	}
	if !strings.Contains(out["set-cookie"], "1 个") {
		t.Errorf("仍要告知有几个 cookie：%q", out["set-cookie"])
	}
	if out["content-type"] != "text/html; charset=utf-8" {
		t.Errorf("头名必须小写且值原样：%+v", out)
	}
	if out["link"] != "<a>; rel=x, <b>; rel=y" {
		t.Errorf("多值头要合成单串（前端按单串读）：%q", out["link"])
	}
}

func TestIPVersionOf(t *testing.T) {
	cases := map[string]string{
		"1.2.3.4:443":      "IPv4",
		"[2001:db8::1]:80": "IPv6",
		"2001:db8::1":      "IPv6",
		"nope":             "",
		"[::1]:80":         "IPv6",
	}
	for in, want := range cases {
		if got := ipVersionOf(in); got != want {
			t.Errorf("ipVersionOf(%q) = %q，期望 %q", in, got, want)
		}
	}
}

func TestTLSTable(t *testing.T) {
	if tlsInfo(nil) != nil {
		t.Error("非 https 时 tls 应为 null")
	}
	for v, want := range map[uint16]string{
		0x0304: "TLS 1.3",
		0x0303: "TLS 1.2",
		0x0302: "TLS 1.1",
		0x0301: "TLS 1.0",
		0x9999: "未知",
	} {
		if got := tlsVersionName(v); got != want {
			t.Errorf("tlsVersionName(%#x) = %q，期望 %q", v, got, want)
		}
	}
	// 只有握手完成、没有已验证链时也要给出结构，不能返回 nil 让前端读空。
	state := &tls.ConnectionState{Version: 0x0303, CipherSuite: tls.TLS_AES_128_GCM_SHA256}
	out := tlsInfo(state)
	if out == nil || out["version"] != "TLS 1.2" || out["verified"] != false {
		t.Errorf("tlsInfo = %+v", out)
	}
	// 证书过期与否要如实算出来，前端按这个字段决定文案。
	expired := &tls.ConnectionState{Version: 0x0303, PeerCertificates: []*x509.Certificate{
		{Subject: pkix.Name{CommonName: "old.example"}, NotAfter: time.Now().Add(-time.Hour)},
	}}
	if got := tlsInfo(expired)["expired"]; got != true {
		t.Errorf("过期证书应标 expired=true，got %v", got)
	}
}

// fakeResolver 把域名指向任意地址，用来测 DNS 重绑定这条真实攻击路径。
type fakeResolver map[string][]string

func (f fakeResolver) LookupIPAddr(_ context.Context, host string) ([]net.IPAddr, error) {
	list, ok := f[host]
	if !ok {
		return nil, &net.DNSError{Err: "no such host", Name: host, IsNotFound: true}
	}
	out := make([]net.IPAddr, 0, len(list))
	for _, s := range list {
		out = append(out, net.IPAddr{IP: ip(s)})
	}
	return out, nil
}

// TestResolvedLoopbackBlocked：域名解析到 127.0.0.1（重绑定）。
// 上游 ValidateURL 只看字符串，拦不住这种；拨号期的解析结果校验必须挡住。
func TestResolvedLoopbackBlocked(t *testing.T) {
	res := fakeResolver{
		"rebind.example": {"127.0.0.1"},
		"v6.example":     {"::1"},
		"meta.example":   {"169.254.169.254"},
		"mixed.example":  {"127.0.0.1", "10.0.0.5", "192.168.1.1"},
		"empty.example":  {},
	}
	c := clientWithResolver(2*time.Second, res)
	for _, host := range []string{"rebind.example", "v6.example", "meta.example", "mixed.example", "empty.example"} {
		req, _ := http.NewRequest(http.MethodGet, "http://"+host+"/", nil)
		resp, err := c.Do(req)
		if err == nil {
			resp.Body.Close()
			t.Fatalf("%s 解析到内网地址却请求成功", host)
		}
		if !errors.Is(err, ErrBlocked) {
			t.Errorf("%s 期望 ErrBlocked，实际 %v", host, err)
		}
	}
}

// TestResolvedPublicIsDialled 是反向用例：公网 IP 必须真的去拨号，
// 否则这条守卫会把所有正常站点也拦死（只有正向用例的守卫是「全拒」，测试却照样绿）。
func TestResolvedPublicIsDialled(t *testing.T) {
	res := fakeResolver{"pub.example": {"192.0.2.1"}} // TEST-NET-1：文档保留段，判公网但不可达
	c := clientWithResolver(400*time.Millisecond, res)
	for _, target := range []string{"http://pub.example/", "http://192.0.2.1/"} {
		req, _ := http.NewRequest(http.MethodGet, target, nil)
		resp, err := c.Do(req)
		if err == nil {
			resp.Body.Close()
			t.Skipf("居然连通了 %s，跳过", target)
		}
		if errors.Is(err, ErrBlocked) {
			t.Errorf("%s 是公网地址，不该被守卫拦下，实际 %v", target, err)
		}
	}
}

// TestDialPortWhitelist：绕过 ValidateURL 直接给一个非常规端口，拨号期也得拒。
func TestDialPortWhitelist(t *testing.T) {
	res := fakeResolver{"www.example": {"192.0.2.1"}}
	c := clientWithResolver(400*time.Millisecond, res)
	for _, port := range []string{"8080", "6379", "22"} {
		req, _ := http.NewRequest(http.MethodGet, "http://www.example:"+port+"/", nil)
		if resp, err := c.Do(req); err == nil {
			resp.Body.Close()
			t.Errorf("端口 %s 不该被拨号", port)
		} else if !errors.Is(err, ErrBlocked) {
			t.Errorf("端口 %s 期望 ErrBlocked，实际 %v", port, err)
		}
	}
}

func TestResolverFailureIsNotBlocked(t *testing.T) {
	c := clientWithResolver(2*time.Second, fakeResolver{})
	req, _ := http.NewRequest(http.MethodGet, "http://nx.example/", nil)
	_, err := c.Do(req)
	if err == nil {
		t.Fatal("解析不到地址时不该成功")
	}
	if errors.Is(err, ErrBlocked) {
		t.Errorf("NXDOMAIN 应报解析失败而不是被安全策略挡下，实际 %v", err)
	}
	if !strings.Contains(err.Error(), "解析") {
		t.Errorf("错误文案要说明是解析问题，实际 %v", err)
	}
}

func parseRaw(raw string) (*url.URL, error) {
	return url.Parse(strings.TrimSpace(raw))
}
