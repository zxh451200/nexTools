package portalnet

import (
	"errors"
	"fmt"
	"net/http"
	"time"

	"github.com/gin-gonic/gin"
)

// DemoSSE 是一个**只在本机产生**的 text/event-stream 端点，用来端到端验证门户的
// 「SSE 流式调试」工具：它故意把一帧拆成两次 flush、混入注释行、多行 data、id 与 retry，
// 覆盖解析器最容易写错的几处。不出网、不读用户数据，所以不受 NEXADMIN_PORTAL_NET_PROBE 约束。
func (h *Handler) DemoSSE(c *gin.Context) {
	n := 4
	if v := c.Query("events"); v != "" {
		if parsed, err := parseIntBounded(v, 1, 50); err == nil {
			n = parsed
		}
	}

	w := c.Writer
	w.Header().Set("Content-Type", "text/event-stream; charset=utf-8")
	w.Header().Set("Cache-Control", "no-cache")
	w.Header().Set("Connection", "keep-alive")
	w.Header().Set("X-Accel-Buffering", "no") // 反向代理下也别缓冲，否则测不出"流式"
	w.WriteHeader(http.StatusOK)
	w.Flush()

	ctx := c.Request.Context()
	send := func(s string) bool {
		select {
		case <-ctx.Done():
			return false
		default:
		}
		if _, err := fmt.Fprint(w, s); err != nil {
			return false
		}
		w.Flush()
		return true
	}

	if !send(": 这是注释行，客户端必须丢掉且不计数\n\n") {
		return
	}
	if !send("retry: 3000\n\n") {
		return
	}
	for i := 1; i <= n; i++ {
		if i == 2 {
			// 故意把一帧劈成两半分两次 flush：验的就是客户端的半截行缓冲。
			if !send("event: split\ndata: 前半段没有") {
				return
			}
			time.Sleep(30 * time.Millisecond)
			if !send("结束\n\n") {
				return
			}
			continue
		}
		if !send(fmt.Sprintf("id: %d\nevent: tick\ndata: 第 %d 帧\ndata: （这是同一帧的第二行 data）\n\n", i, i)) {
			return
		}
		time.Sleep(20 * time.Millisecond)
	}
	send("event: done\ndata: [DONE]\n\n")
}

// parseIntBounded 把查询参数收成整数并钳进区间；非法值由调用方回落到默认。
func parseIntBounded(s string, min, max int) (int, error) {
	n := 0
	if _, err := fmt.Sscanf(s, "%d", &n); err != nil {
		return 0, errors.New("不是数字")
	}
	if n < min {
		n = min
	}
	if n > max {
		n = max
	}
	return n, nil
}
