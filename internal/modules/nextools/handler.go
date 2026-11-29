package nextools

import (
	"net/url"
	"strings"

	"github.com/gin-gonic/gin"

	"nextools/core/response"
	"nextools/core/tenant"
	"nextools/pkg/idgen"
)

// Handler 是 HTTP 层，只做参数解析和响应。
type Handler struct{ svc *Service }

func NewHandler(svc *Service) *Handler { return &Handler{svc: svc} }

func paramID(c *gin.Context) (idgen.ID, bool) {
	id, err := idgen.Parse(c.Param("id"))
	if err != nil || id == 0 {
		response.Fail(c, response.BadRequest("error.bad_request"))
		return 0, false
	}
	return id, true
}

func respond(c *gin.Context, data any, err error) {
	if err != nil {
		response.Fail(c, err)
		return
	}
	response.OK(c, data)
}

// List GET /nextoolses
func (h *Handler) List(c *gin.Context) {
	page, size := response.ParsePage(c)
	filters := map[string]any{}
	if v := c.Query("category"); v != "" {
		filters["category"] = v
	}
	if v := c.Query("status"); v != "" {
		filters["status"] = v
	}
	q := ListQuery{Keyword: strings.TrimSpace(c.Query("keyword")), Filters: filters, Page: page, PageSize: size}
	list, total, err := h.svc.List(c.Request.Context(), q)
	if err != nil {
		response.Fail(c, err)
		return
	}
	response.Page(c, list, total, page, size)
}

// Get GET /nextoolses/:id
func (h *Handler) Get(c *gin.Context) {
	if id, ok := paramID(c); ok {
		v, err := h.svc.Get(c.Request.Context(), id)
		respond(c, v, err)
	}
}

func (h *Handler) save(c *gin.Context, id idgen.ID) {
	var f Form
	if !response.BindJSON(c, &f) {
		return
	}
	v, err := h.svc.Save(c.Request.Context(), id, f)
	respond(c, v, err)
}

// Create POST /nextoolses
func (h *Handler) Create(c *gin.Context) { h.save(c, 0) }

// Update PUT /nextoolses/:id
func (h *Handler) Update(c *gin.Context) {
	if id, ok := paramID(c); ok {
		h.save(c, id)
	}
}

// Delete DELETE /nextoolses/:id
func (h *Handler) Delete(c *gin.Context) {
	if id, ok := paramID(c); ok {
		respond(c, nil, h.svc.Delete(c.Request.Context(), []idgen.ID{id}))
	}
}

func parseIDs(list []string) ([]idgen.ID, bool) {
	var ids []idgen.ID
	for _, s := range list {
		if s = strings.TrimSpace(s); s == "" {
			continue
		}
		id, err := idgen.Parse(s)
		if err != nil {
			return nil, false
		}
		ids = append(ids, id)
	}
	return ids, true
}

// DeleteBatch DELETE /nextoolses?ids=1,2,3
func (h *Handler) DeleteBatch(c *gin.Context) {
	ids, ok := parseIDs(strings.Split(c.Query("ids"), ","))
	if !ok || len(ids) == 0 {
		response.Fail(c, response.BadRequest("error.bad_request"))
		return
	}
	respond(c, nil, h.svc.Delete(c.Request.Context(), ids))
}

// PortalList GET /portal/tools（匿名；跨租户只返回启用中的工具）
func (h *Handler) PortalList(c *gin.Context) {
	page, size := response.ParsePage(c)
	filters := map[string]any{}
	if v := c.Query("category"); v != "" {
		filters["category"] = v
	}
	q := ListQuery{Keyword: strings.TrimSpace(c.Query("keyword")), Filters: filters, Page: page, PageSize: size}
	list, total, err := h.svc.PortalList(tenant.Skip(c.Request.Context()), q)
	if err != nil {
		response.Fail(c, err)
		return
	}
	response.Page(c, list, total, page, size)
}

// PortalGet GET /portal/tools/:id（匿名）
func (h *Handler) PortalGet(c *gin.Context) {
	id, err := idgen.Parse(c.Param("id"))
	if err != nil || id == 0 {
		response.Fail(c, response.BadRequest("error.bad_request"))
		return
	}
	v, err := h.svc.PortalGet(tenant.Skip(c.Request.Context()), id)
	respond(c, v, err)
}

// RecordUse POST /portal/tools/:id/use（匿名；限流 ByIP，见 module.Register）
func (h *Handler) RecordUse(c *gin.Context) {
	id, err := idgen.Parse(c.Param("id"))
	if err != nil || id == 0 {
		response.Fail(c, response.BadRequest("error.bad_request"))
		return
	}
	if err := h.svc.IncrUse(tenant.Skip(c.Request.Context()), id); err != nil {
		response.Fail(c, err)
		return
	}
	response.OK(c, gin.H{"ok": true})
}

// Stats GET /nextoolses/stats（登录 + nextools:list）：后台统计面板。
func (h *Handler) Stats(c *gin.Context) {
	v, err := h.svc.Stats(c.Request.Context())
	if err != nil {
		response.Fail(c, err)
		return
	}
	response.OK(c, v)
}

// sitemapEsc 只处理 XML 的 5 个保留字符；数值与布尔都是我们自己生成的，无需转义。
var sitemapEsc = strings.NewReplacer("&", "&amp;", "<", "&lt;", ">", "&gt;", `"`, "&quot;", "'", "&apos;")

// requestOrigin 只接受常规主机名字符，防止 Host 头被伪造成任意域名写进 sitemap。
func requestOrigin(c *gin.Context) (string, bool) {
	host := c.Request.Host
	if host == "" || len(host) > 253 || strings.ContainsAny(host, " \t\r\n/\\@") {
		return "", false
	}
	for _, r := range host {
		switch {
		case r >= 'a' && r <= 'z', r >= 'A' && r <= 'Z', r >= '0' && r <= '9', r == '.', r == '-', r == ':':
		default:
			return "", false
		}
	}
	scheme := "http"
	if c.Request.TLS != nil || c.GetHeader("X-Forwarded-Proto") == "https" {
		scheme = "https"
	}
	return scheme + "://" + host, true
}

// PortalSitemap GET /portal/sitemap.xml（匿名）。
// sitemap 规范要求 <loc> 是绝对地址，静态文件里写相对路径会被搜索引擎判无效，
// 所以这里按请求 origin 现算，同时保证条目与库里的工具永远一致。
func (h *Handler) PortalSitemap(c *gin.Context) {
	list, err := h.svc.PortalAll(tenant.Skip(c.Request.Context()))
	if err != nil {
		response.Fail(c, err)
		return
	}
	origin, ok := requestOrigin(c)
	if !ok {
		response.Fail(c, response.BadRequest("error.bad_request"))
		return
	}
	var b strings.Builder
	b.WriteString(`<?xml version="1.0" encoding="UTF-8"?>` + "\n")
	b.WriteString(`<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">` + "\n")
	write := func(path string, priority string, freq string) {
		b.WriteString("  <url><loc>" + sitemapEsc.Replace(origin+path) + "</loc><changefreq>" + freq +
			"</changefreq><priority>" + priority + "</priority></url>\n")
	}
	write("/tools.html", "1.0", "weekly")
	for _, t := range list {
		// 优先给搜索引擎独立工具页（/tools/<slug>.html，title/description/canonical 都是该工具的），
		// 没有生成到 slug 的工具退回查询参数形式的门户地址。
		if slug, ok := toolSlugs[t.Name]; ok {
			write("/tools/"+slug+".html", "0.7", "monthly")
		} else {
			write("/tools.html?t="+url.QueryEscape(t.Name), "0.7", "monthly")
		}
	}
	b.WriteString("</urlset>\n")
	c.Data(200, "application/sitemap+xml; charset=utf-8", []byte(b.String()))
}
