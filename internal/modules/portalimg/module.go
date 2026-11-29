// Package portalimg 提供匿名服务端图片放大（TOOLS.md ⑤ sharp 的 Go 等效实现）。
//
// 只接受 multipart 的 PNG/JPEG/GIF/BMP/TIFF，按用户选择的 2/3/4 倍做 Lanczos 重采样，
// 可选锐化；不接受用户传入的 URL，不写临时文件，全部在内存完成。输出上限 4000 万像素。
package portalimg

import (
	"bytes"
	"image/png"
	"net/http"
	"strconv"
	"time"

	"github.com/disintegration/imaging"
	"github.com/gin-gonic/gin"

	"nextools/core"
	"nextools/core/middleware"
)

func init() { core.RegisterBuiltin(module{}) }

type module struct{}

func (module) Name() string { return "portalimg" }

func (module) Register(r *gin.RouterGroup, d *core.Deps) {
	h := &handler{sem: make(chan struct{}, 2)}
	d.Public.POST("/portal/img/upscale",
		middleware.RateLimit(d.Cache, d.Log, "portal:img", middleware.ByIP(), 10, time.Minute),
		h.upscale,
	)
}

type handler struct{ sem chan struct{} }

func (h *handler) upscale(c *gin.Context) {
	select {
	case h.sem <- struct{}{}:
		defer func() { <-h.sem }()
	default:
		c.JSON(http.StatusTooManyRequests, gin.H{"code": 429, "message": "服务端正在处理其它图片，请稍后重试"})
		return
	}

	c.Request.Body = http.MaxBytesReader(c.Writer, c.Request.Body, 20<<20)
	file, _, err := c.Request.FormFile("file")
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"code": 400, "message": "请用 multipart/form-data 上传图片（字段名 file），单张不超过 20 MB"})
		return
	}
	defer file.Close()

	scale, _ := strconv.Atoi(c.PostForm("scale"))
	if scale < 2 {
		scale = 2
	}
	if scale > 4 {
		scale = 4
	}
	sharpen, _ := strconv.Atoi(c.PostForm("sharpen"))
	if sharpen < 0 {
		sharpen = 0
	}
	if sharpen > 100 {
		sharpen = 100
	}

	src, err := imaging.Decode(file, imaging.AutoOrientation(true))
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"code": 400, "message": "图片解码失败：只支持 PNG / JPEG / GIF / BMP / TIFF，且文件必须完整"})
		return
	}
	b := src.Bounds()
	if b.Dx() <= 0 || b.Dy() <= 0 {
		c.JSON(http.StatusBadRequest, gin.H{"code": 400, "message": "图片尺寸无效"})
		return
	}
	outW, outH := b.Dx()*scale, b.Dy()*scale
	if int64(outW)*int64(outH) > 40000000 {
		c.JSON(http.StatusBadRequest, gin.H{"code": 400, "message": "放大后超过 4000 万像素上限，请降低倍率或先缩小原图"})
		return
	}

	dst := imaging.Resize(src, outW, outH, imaging.Lanczos)
	if sharpen > 0 {
		// sigma 0.3–2.0 之间，按 0–100 线性映射；过大会出白边
		dst = imaging.Sharpen(dst, 0.3+float64(sharpen)/100*1.7)
	}
	var buf bytes.Buffer
	if err := png.Encode(&buf, dst); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"code": 500, "message": "PNG 编码失败，请换一张图片重试"})
		return
	}
	c.Header("Content-Disposition", "inline; filename=upscaled.png")
	c.Data(http.StatusOK, "image/png", buf.Bytes())
}
