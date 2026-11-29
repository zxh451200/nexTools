// Package portalai 是 NexTools 门户的 AI 服务代理：走 OpenAI 兼容协议，
// 支持 DeepSeek / 豆包 / Qwen / Ollama / OpenAI 等。密钥从环境变量注入，不入库、不硬编码。
package portalai

import (
	"time"

	"github.com/gin-gonic/gin"

	"nextools/core"
	"nextools/core/middleware"
)

func init() { core.RegisterBuiltin(module{}) }

type module struct{}

func (module) Name() string { return "portal-ai" }

// Register 挂 2 个匿名 API：/portal/ai/chat 与 /portal/ai/image。
// 每 IP 20 请求 / 分钟，防刷爆上游配额；缓存或后端故障时中间件本身放行（fail-open）。
func (module) Register(r *gin.RouterGroup, d *core.Deps) {
	h := NewHandler()
	rl := middleware.RateLimit(d.Cache, d.Log, "portal:ai", middleware.ByIP(), 20, time.Minute)
	d.Public.POST("/portal/ai/chat", rl, h.Chat)
	d.Public.POST("/portal/ai/image", rl, h.Image)
}
