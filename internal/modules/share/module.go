package share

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

func (module) Name() string { return "share" }

// 建表不用写代码：migrations/business/<引擎>/003_share.sql 由框架迁移运行器在启动时自动执行（重启服务即可）。

// Seed 种入菜单与按钮权限（setup.Seeder，初始化向导 / init 时），幂等。
func (module) Seed(db *gorm.DB) error { return seedMenus(db) }

// SeedOnStartup 每次启动补齐缺失的菜单（setup.StartupSeeder）；已齐全时只有一次查询。
func (module) SeedOnStartup(db *gorm.DB) error { return seedMenus(db) }

// Register 注册路由（/api/v1 下，默认要求登录），权限码 share:list / share:edit / share:delete。
// 另外两条 /portal/share/* 是匿名通道（门户工具用），单独按 IP 限流：匿名可写接口不设限额等于开放存储。
func (module) Register(r *gin.RouterGroup, d *core.Deps) {
	h := NewHandler(NewService(d.DB))
	r.GET("/shares", core.Perm("share:list"), h.List)
	r.GET("/shares/:id", core.Perm("share:list"), h.Get)
	r.POST("/shares", core.Perm("share:edit"), h.Create)
	r.PUT("/shares/:id", core.Perm("share:edit"), h.Update)
	r.DELETE("/shares/:id", core.Perm("share:delete"), h.Delete)
	r.DELETE("/shares", core.Perm("share:delete"), h.DeleteBatch)

	pub := NewPublicService(NewService(d.DB))
	d.Public.POST("/portal/share",
		middleware.RateLimit(d.Cache, d.Log, "portal:share:new", middleware.ByIP(), 6, time.Minute), pub.Create)
	d.Public.GET("/portal/share/:code",
		middleware.RateLimit(d.Cache, d.Log, "portal:share:get", middleware.ByIP(), 60, time.Minute), pub.Get)
	// 覆盖写：匿名可写接口里唯一会改已有数据的一条，所以按 IP 限到 6 次/分钟，且必须凭管理码。
	d.Public.PUT("/portal/share/:code",
		middleware.RateLimit(d.Cache, d.Log, "portal:share:put", middleware.ByIP(), 6, time.Minute), pub.Update)
}
