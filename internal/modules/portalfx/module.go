// Package portalfx 提供匿名实时汇率接口（TOOLS.md ㉘ 汇率）。
//
// 固定访问 Frankfurter（ECB 参考汇率镜像），不接受用户传入 URL；6 秒超时、1 小时缓存。
// 返回「1 单位外币 = X CNY」，与门户「汇率换算」的离线快照语义一致；网络失败时回退上次缓存。
package portalfx

import (
	"encoding/json"
	"io"
	"net/http"
	"sync"
	"time"

	"github.com/gin-gonic/gin"

	"nextools/core"
	"nextools/core/middleware"
)

func init() { core.RegisterBuiltin(module{}) }

type module struct{}

func (module) Name() string { return "portalfx" }

func (module) Register(r *gin.RouterGroup, d *core.Deps) {
	h := &handler{client: &http.Client{Timeout: 6 * time.Second}}
	d.Public.GET("/portal/fx/latest",
		middleware.RateLimit(d.Cache, d.Log, "portal:fx", middleware.ByIP(), 30, time.Minute),
		h.latest,
	)
}

type snapshot struct {
	Date  string             `json:"date"`
	Base  string             `json:"base"`
	Rates map[string]float64 `json:"rates"`
}

type handler struct {
	client *http.Client
	mu     sync.Mutex
	cached *snapshot
	at     time.Time
}

func (h *handler) latest(c *gin.Context) {
	snap := h.get()
	if snap == nil {
		c.JSON(http.StatusBadGateway, gin.H{"code": 502, "message": "汇率服务暂时不可用，请稍后重试"})
		return
	}
	c.JSON(http.StatusOK, gin.H{"code": 0, "message": "ok", "data": snap})
}

// get 读取缓存；过期时请求固定上游；失败则继续用旧快照（stale-if-error）。
func (h *handler) get() *snapshot {
	h.mu.Lock()
	defer h.mu.Unlock()
	if h.cached != nil && time.Since(h.at) < time.Hour {
		return h.cached
	}
	const upstream = "https://api.frankfurter.dev/v1/latest?base=CNY"
	req, err := http.NewRequest(http.MethodGet, upstream, nil)
	if err != nil {
		return h.cached
	}
	req.Header.Set("Accept", "application/json")
	resp, err := h.client.Do(req)
	if err != nil {
		return h.cached
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		return h.cached
	}
	body, err := io.ReadAll(io.LimitReader(resp.Body, 1<<20))
	if err != nil {
		return h.cached
	}
	var raw struct {
		Date  string             `json:"date"`
		Base  string             `json:"base"`
		Rates map[string]float64 `json:"rates"`
	}
	if json.Unmarshal(body, &raw) != nil || len(raw.Rates) == 0 {
		return h.cached
	}
	out := &snapshot{Date: raw.Date, Base: "CNY", Rates: map[string]float64{"CNY": 1}}
	for code, foreignPerCNY := range raw.Rates {
		// 上游是「1 CNY = x 外币」，门户要「1 外币 = x CNY」
		if foreignPerCNY > 0 {
			out.Rates[code] = 1 / foreignPerCNY
		}
	}
	h.cached = out
	h.at = time.Now()
	return out
}
