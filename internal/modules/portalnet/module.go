// Package portalnet 是门户「网络与站长」类工具的服务端通道（TOOLS.md ㉦，运行端=服务）。
//
// 这些接口匿名可访问、但会让服务器真实对外发请求，所以默认关闭：
// 只有设了环境变量 NEXADMIN_PORTAL_NET_PROBE=true（或 1/on）才启用，前端的 enabled 探测会据此提示。
// 出网一律走 guard.go 里的安全客户端：只允许 http/https、只允许 80/443 端口、
// 解析出的 IP 必须是公网单播，拒掉环回/私网/链路本地（含云元数据 169.254.169.254）/组播/未指定/
// CGNAT/基准测试段/保留段与 IPv6 ULA、6to4、Teredo；重定向逐跳复核，响应体限量、超时限量，并按来源 IP 限流。
package portalnet

import (
	"time"

	"github.com/gin-gonic/gin"

	"nextools/core"
	"nextools/core/middleware"
)

func init() { core.RegisterBuiltin(module{}) }

type module struct{}

func (module) Name() string { return "portalnet" }

// Register 全部挂在 d.Public（匿名）：门户的站长工具不需要登录。
// 每个探测口都单独限流（每分钟 6 次/IP），避免匿名接口变成放大器。
func (module) Register(_ *gin.RouterGroup, d *core.Deps) {
	h := NewHandler()
	limit := middleware.RateLimit(d.Cache, d.Log, "portal:net", middleware.ByIP(), 6, time.Minute)
	// 第二组探测单独一个限流域：查 IP/RDAP/取源码这三个不该把 SEO 体检的配额吃光。
	limit2 := middleware.RateLimit(d.Cache, d.Log, "portal:net2", middleware.ByIP(), 12, time.Minute)

	d.Public.GET("/portal/net/enabled", h.Enabled)
	d.Public.GET("/portal/net/http", limit, h.ProbeHTTP)
	d.Public.GET("/portal/net/seo", limit, h.ProbeSEO)
	d.Public.GET("/portal/net/robots", limit, h.ProbeRobots)
	d.Public.GET("/portal/net/dns", limit, h.LookupDNS)
	d.Public.GET("/portal/net/ip", limit2, h.ProbeIP)
	d.Public.GET("/portal/net/rdap", limit2, h.LookupRDAP)
	d.Public.GET("/portal/net/fetch", limit2, h.FetchRawURL)
	// 本机自产的 SSE 测试流：不出网、不读用户数据，所以不受探测开关约束，只限流。
	d.Public.GET("/portal/net/sse-demo",
		middleware.RateLimit(d.Cache, d.Log, "portal:sse", middleware.ByIP(), 30, time.Minute), h.DemoSSE)
}
