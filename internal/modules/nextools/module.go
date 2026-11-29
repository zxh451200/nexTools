package nextools

import (
	"time"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"

	"nextools/core"
	"nextools/core/middleware"
)

// 与 internal/modules/modules.go 里的空导入配合：init 注册，main.go 不用再改。
func init() { core.RegisterBuiltin(module{}) }

type module struct{}

func (module) Name() string { return "nextools" }

// 建表不用写代码：migrations/business/<引擎>/001_nextools.sql 由框架迁移运行器在启动时自动执行（重启服务即可）。

// Seed 种入菜单、按钮权限与出厂工具数据（setup.Seeder，初始化向导 / init 时），幂等。
func (module) Seed(db *gorm.DB) error { return OnStartup(db) }

// SeedOnStartup 每次启动补齐缺失的菜单与数据（setup.StartupSeeder）；已齐全时只有一次查询。
func (module) SeedOnStartup(db *gorm.DB) error { return OnStartup(db) }

// Register 注册路由（/api/v1 下，默认要求登录），权限码 nextools:list / nextools:edit / nextools:delete。
// 门户 API 走 d.Public（匿名，跨租户，只读）。
func (module) Register(r *gin.RouterGroup, d *core.Deps) {
	h := NewHandler(NewService(d.DB))
	// 公开门户（匿名）
	d.Public.GET("/portal/tools", h.PortalList)
	d.Public.GET("/portal/tools/:id", h.PortalGet)
	d.Public.GET("/portal/sitemap.xml", h.PortalSitemap)
	d.Public.POST("/portal/tools/:id/use",
		middleware.RateLimit(d.Cache, d.Log, "portal:use", middleware.ByIP(), 30, time.Minute),
		h.RecordUse,
	)
	// 后台管理（登录 + 权限）
	r.GET("/nextoolses", core.Perm("nextools:list"), h.List)
	r.GET("/nextoolses/stats", core.Perm("nextools:list"), h.Stats)
	r.GET("/nextoolses/:id", core.Perm("nextools:list"), h.Get)
	r.POST("/nextoolses", core.Perm("nextools:edit"), h.Create)
	r.PUT("/nextoolses/:id", core.Perm("nextools:edit"), h.Update)
	r.DELETE("/nextoolses/:id", core.Perm("nextools:delete"), h.Delete)
	r.DELETE("/nextoolses", core.Perm("nextools:delete"), h.DeleteBatch)
}
