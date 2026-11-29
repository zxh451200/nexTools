// Package portalapi 是 TOOLS.md ㉑「开放 Tools API（开发者调用工具能力）」的最小可用面：
// 把门户里那些**纯计算、无副作用**的工具做成服务端接口，第三方不必跑浏览器也能调。
// 刻意只收录能用标准库精确复现的几类，并在目录里写清与浏览器版工具的差异——
// 不做「看起来什么都能调」的万能网关：那既无法保证与门户结果一致，也是匿名接口被刷的首选目标。
package portalapi

import (
	"time"

	"github.com/gin-gonic/gin"

	"nextools/core"
	"nextools/core/middleware"
)

func init() { core.RegisterBuiltin(module{}) }

type module struct{}

func (module) Name() string { return "portalapi" }

func (module) Register(_ *gin.RouterGroup, d *core.Deps) {
	h := NewHandler()
	// 匿名可调 ⇒ 限额先行：单 IP 每分钟 30 次、单次输入 64 KB。
	limit := middleware.RateLimit(d.Cache, d.Log, "portal:api", middleware.ByIP(), 30, time.Minute)

	d.Public.GET("/portal/api/catalog", h.Catalog)
	d.Public.POST("/portal/api/run", limit, h.Run)
}
