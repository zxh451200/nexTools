package portalnet

import (
	"context"
	"fmt"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/gin-gonic/gin"
)

func collectSSE(t *testing.T, query string) (string, map[string]string) {
	t.Helper()
	gin.SetMode(gin.TestMode)
	r := gin.New()
	h := NewHandler()
	r.GET("/sse", h.DemoSSE)
	rec := httptest.NewRecorder()
	req := httptest.NewRequest("GET", "/sse"+query, nil)
	r.ServeHTTP(rec, req)
	if rec.Code != 200 {
		t.Fatalf("状态码 = %d", rec.Code)
	}
	head := map[string]string{}
	for k, v := range rec.Header() {
		head[strings.ToLower(k)] = strings.Join(v, ",")
	}
	return rec.Body.String(), head
}

func TestDemoSSEFrameShapes(t *testing.T) {
	body, head := collectSSE(t, "?events=3")

	if ct := head["content-type"]; !strings.HasPrefix(ct, "text/event-stream") {
		t.Errorf("Content-Type = %q，SSE 客户端会直接拒绝", ct)
	}
	if head["cache-control"] != "no-cache" {
		t.Errorf("Cache-Control = %q", head["cache-control"])
	}
	if head["x-accel-buffering"] != "no" {
		t.Error("缺 X-Accel-Buffering: no，经过 nginx 就会被缓冲成一次性返回，流式调试测不出真流")
	}

	// 注释行与 retry 都要在，且各自后面要跟空行才算完整帧
	if !strings.Contains(body, ": 这是注释行") || !strings.Contains(body, "retry: 3000\n\n") {
		t.Errorf("注释行或 retry 帧缺失：%q", body[:min(200, len(body))])
	}
	// 第 2 帧是被劈开写的 split 帧，按设计不带 id；其余帧必须带
	for _, i := range []int{1, 3} {
		if !strings.Contains(body, "id: "+itoa(i)+"\n") {
			t.Errorf("缺第 %d 帧的 id 行", i)
		}
	}
	if !strings.Contains(body, "event: split\n") {
		t.Error("缺被劈开写的那一帧，客户端的半截行缓冲就测不到")
	}
	if !strings.Contains(body, "data: [DONE]\n\n") {
		t.Error("结束帧缺失，客户端会一直等")
	}
	// 多行 data 属于同一帧
	if !strings.Contains(body, "data: 第 1 帧\ndata: （这是同一帧的第二行 data）\n\n") {
		t.Error("多行 data 的帧形态不对")
	}
	// 第 2 帧是被劈开写的：拼起来必须恰好是一条合法帧
	if !strings.Contains(body, "data: 前半段没有结束\n\n") {
		t.Error("半截行拼接后的结果不是合法帧，客户端拼接逻辑会拿不到这一帧")
	}
	if strings.Contains(body, "第 4 帧") {
		t.Error("events=3 却发到了第 4 帧")
	}
}

func TestDemoSSEEventsParamBounds(t *testing.T) {
	if body, _ := collectSSE(t, "?events=0"); !strings.Contains(body, "第 1 帧") || strings.Contains(body, "第 2 帧") {
		t.Errorf("events=0 应被钳到 1，实际帧数不对：%q", body[:min(160, len(body))])
	}
	body, _ := collectSSE(t, "?events=999")
	if !strings.Contains(body, "第 50 帧") || strings.Contains(body, "第 51 帧") {
		t.Error("events 上限应钳在 50")
	}
	if body, _ := collectSSE(t, "?events=abc"); !strings.Contains(body, "第 4 帧") {
		t.Error("非法值应回落到默认 4 帧")
	}
}

func TestDemoSSEStopsOnClientCancel(t *testing.T) {
	gin.SetMode(gin.TestMode)
	r := gin.New()
	r.GET("/sse", NewHandler().DemoSSE)

	ctx, cancel := context.WithCancel(context.Background())
	req := httptest.NewRequest("GET", "/sse?events=50", nil).WithContext(ctx)
	rec := httptest.NewRecorder()
	done := make(chan struct{})
	go func() { r.ServeHTTP(rec, req); close(done) }()
	time.Sleep(40 * time.Millisecond)
	cancel()
	select {
	case <-done:
	case <-time.After(3 * time.Second):
		t.Fatal("客户端断开后 handler 没有退出，会漏 goroutine 并占住连接")
	}
	if strings.Contains(rec.Body.String(), "第 50 帧") {
		t.Error("已取消却还发完了全部帧")
	}
}

func TestParseIntBounded(t *testing.T) {
	cases := []struct {
		in       string
		want     int
		wantErr  bool
		min, max int
	}{
		{"7", 7, false, 1, 50},
		{"0", 1, false, 1, 50},
		{"999", 50, false, 1, 50},
		{"-3", 1, false, 1, 50},
		{"abc", 0, true, 1, 50},
		{"", 0, true, 1, 50},
	}
	for _, tc := range cases {
		got, err := parseIntBounded(tc.in, tc.min, tc.max)
		if tc.wantErr {
			if err == nil {
				t.Errorf("parseIntBounded(%q) 应该报错，得到 %d", tc.in, got)
			}
			continue
		}
		if err != nil || got != tc.want {
			t.Errorf("parseIntBounded(%q) = %d,%v；期望 %d", tc.in, got, err, tc.want)
		}
	}
}

func itoa(n int) string { return fmt.Sprintf("%d", n) }
