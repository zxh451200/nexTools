package nextools

import (
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/gin-gonic/gin"
)

// requestOrigin 决定写进 sitemap 的域名，Host 头是外部输入，这里按“接受/拒绝”两侧都覆盖。
func TestRequestOrigin(t *testing.T) {
	cases := []struct {
		name       string
		host       string
		forwarded  string
		wantScheme string
		wantOK     bool
	}{
		{"普通域名", "nextools.example.com", "", "http", true},
		{"带端口", "127.0.0.1:8080", "", "http", true},
		{"反代 https", "tools.example.com", "https", "https", true},
		{"空 Host", "", "", "", false},
		{"塞路径", "evil.example.com/tools.html", "", "", false},
		{"塞凭据", "user@evil.example.com", "", "", false},
		{"换行注入", "evil.example.com\r\nX-Foo: 1", "", "", false},
		{"空格", "evil example.com", "", "", false},
		{"超长主机名", strings.Repeat("a", 254), "", "", false},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			gin.SetMode(gin.TestMode)
			c, _ := gin.CreateTestContext(httptest.NewRecorder())
			c.Request = httptest.NewRequest("GET", "/api/v1/portal/sitemap.xml", nil)
			c.Request.Host = tc.host
			if tc.forwarded != "" {
				c.Request.Header.Set("X-Forwarded-Proto", tc.forwarded)
			}
			got, ok := requestOrigin(c)
			if ok != tc.wantOK {
				t.Fatalf("ok = %v, want %v (host=%q)", ok, tc.wantOK, tc.host)
			}
			if ok && !strings.HasPrefix(got, tc.wantScheme+"://") {
				t.Fatalf("origin = %q, want scheme %q", got, tc.wantScheme)
			}
		})
	}
}

func TestSitemapEsc(t *testing.T) {
	got := sitemapEsc.Replace(`A&B<C>="x"&'y'`)
	want := `A&amp;B&lt;C&gt;=&quot;x&quot;&amp;&apos;y&apos;`
	if got != want {
		t.Fatalf("esc = %q, want %q", got, want)
	}
}
