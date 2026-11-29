package nextools

import (
	"context"
	"errors"
	"strings"
	"time"

	"gorm.io/gorm"

	"nextools/core/response"
	"nextools/pkg/idgen"
)

// Service 是 Nextools 的业务层：只经 gorm 参数化查询，租户隔离由 TenantModel 自动追加。
type Service struct{ db *gorm.DB }

func NewService(db *gorm.DB) *Service { return &Service{db: db} }

func badReq(msg string) error { return response.BadRequest("error.bad_request").WithMsg(msg) }

func ids64(ids []idgen.ID) []int64 {
	out := make([]int64, len(ids))
	for i, v := range ids {
		out[i] = int64(v)
	}
	return out
}

func toView(m *Nextools) View {
	return View{
		ID:          m.ID,
		Name:        m.Name,
		Category:    m.Category,
		Icon:        m.Icon,
		Description: m.Description,
		Sort:        m.Sort,
		Status:      m.Status,
		UseCount:    m.UseCount,
		CreatedAt:   m.CreatedAt,
		UpdatedAt:   m.UpdatedAt,
	}
}

// apply 把请求体写到模型上。
func (f Form) apply(m *Nextools) error {
	m.Name = strings.TrimSpace(f.Name)
	m.Category = f.Category
	m.Icon = strings.TrimSpace(f.Icon)
	m.Description = f.Description
	m.Sort = f.Sort
	m.Status = f.Status
	return nil
}

func (s *Service) get(ctx context.Context, id idgen.ID) (*Nextools, error) {
	var m Nextools
	err := s.db.WithContext(ctx).First(&m, "id = ?", int64(id)).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, response.NotFound("error.not_found")
	}
	return &m, err
}

// List 分页列表，支持关键字与筛选；按 sort 升序（小的在前）。
func (s *Service) List(ctx context.Context, q ListQuery) ([]View, int64, error) {
	base := s.db.WithContext(ctx).Model(&Nextools{})
	if kw := strings.TrimSpace(q.Keyword); kw != "" {
		like := likeArg(kw)
		base = base.Where("(name LIKE ? OR icon LIKE ? OR description LIKE ?)", like, like, like)
	}
	for col, v := range q.Filters {
		base = base.Where(col+" = ?", v)
	}
	base = base.Session(&gorm.Session{})
	var total int64
	if err := base.Count(&total).Error; err != nil {
		return nil, 0, err
	}
	var rows []Nextools
	err := base.Order("sort ASC").
		Offset((q.Page - 1) * q.PageSize).Limit(q.PageSize).Find(&rows).Error
	if err != nil {
		return nil, 0, err
	}
	out := make([]View, len(rows))
	for i := range rows {
		out[i] = toView(&rows[i])
	}
	return out, total, nil
}

// Get 返回详情。
func (s *Service) Get(ctx context.Context, id idgen.ID) (*View, error) {
	m, err := s.get(ctx, id)
	if err != nil {
		return nil, err
	}
	v := toView(m)
	return &v, nil
}

// Save 新增（id 为 0）或修改。
func (s *Service) Save(ctx context.Context, id idgen.ID, f Form) (*View, error) {
	var m Nextools
	if id != 0 {
		cur, err := s.get(ctx, id)
		if err != nil {
			return nil, err
		}
		m = *cur
	}
	if err := f.apply(&m); err != nil {
		return nil, err
	}
	db := s.db.WithContext(ctx)
	if id == 0 {
		if err := db.Create(&m).Error; err != nil {
			return nil, err
		}
	} else if err := db.Save(&m).Error; err != nil {
		return nil, err
	}
	v := toView(&m)
	return &v, nil
}

// Delete 删除（不存在的 ID 忽略）。
func (s *Service) Delete(ctx context.Context, ids []idgen.ID) error {
	return s.db.WithContext(ctx).Where("id IN ?", ids64(ids)).Delete(&Nextools{}).Error
}

// toPortalView 输出匿名门户用的精简视图。
func toPortalView(m *Nextools) PortalView {
	return PortalView{ID: m.ID, Name: m.Name, Category: m.Category, Icon: m.Icon, Description: m.Description, Sort: m.Sort, UseCount: m.UseCount}
}

// PortalList 公开列表：调用方应传入已 tenant.Skip 的 ctx；只返回 status='1'，按使用次数降序 + sort 升序。
func (s *Service) PortalList(ctx context.Context, q ListQuery) ([]PortalView, int64, error) {
	base := s.db.WithContext(ctx).Model(&Nextools{}).Where("status = ?", "1")
	if kw := strings.TrimSpace(q.Keyword); kw != "" {
		like := likeArg(kw)
		base = base.Where("(name LIKE ? OR icon LIKE ? OR description LIKE ?)", like, like, like)
	}
	for col, v := range q.Filters {
		base = base.Where(col+" = ?", v)
	}
	base = base.Session(&gorm.Session{})
	var total int64
	if err := base.Count(&total).Error; err != nil {
		return nil, 0, err
	}
	var rows []Nextools
	err := base.Order("use_count DESC, sort ASC").Offset((q.Page - 1) * q.PageSize).Limit(q.PageSize).Find(&rows).Error
	if err != nil {
		return nil, 0, err
	}
	out := make([]PortalView, len(rows))
	for i := range rows {
		out[i] = toPortalView(&rows[i])
	}
	return out, total, nil
}

// PortalAll 返回全部启用工具（sitemap 用，绕开分页上限）。调用方应传入已 tenant.Skip 的 ctx。
func (s *Service) PortalAll(ctx context.Context) ([]PortalView, error) {
	var rows []Nextools
	if err := s.db.WithContext(ctx).Where("status = ?", "1").Order("sort ASC").Find(&rows).Error; err != nil {
		return nil, err
	}
	out := make([]PortalView, len(rows))
	for i := range rows {
		out[i] = toPortalView(&rows[i])
	}
	return out, nil
}

// PortalGet 公开详情；未启用或不存在一律 404。
func (s *Service) PortalGet(ctx context.Context, id idgen.ID) (*PortalView, error) {
	var m Nextools
	err := s.db.WithContext(ctx).Where("status = ?", "1").First(&m, "id = ?", int64(id)).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, response.NotFound("error.not_found")
	}
	if err != nil {
		return nil, err
	}
	v := toPortalView(&m)
	return &v, nil
}

// IncrUse 原子 +1；只计启用中的工具，其他一律 404。调用方需传已 tenant.Skip 的 ctx。
func (s *Service) IncrUse(ctx context.Context, id idgen.ID) error {
	res := s.db.WithContext(ctx).Model(&Nextools{}).
		Where("id = ? AND status = ?", int64(id), "1").
		UpdateColumn("use_count", gorm.Expr("use_count + 1"))
	if res.Error != nil {
		return res.Error
	}
	if res.RowsAffected == 0 {
		return response.NotFound("error.not_found")
	}
	// 按天累计（后台统计面板用）：best-effort，写失败不影响门户主计数
	day := time.Now().Format("2006-01-02")
	dr := s.db.WithContext(ctx).Model(&ToolUseDaily{}).
		Where("use_date = ? AND tool_id = ?", day, int64(id)).
		UpdateColumn("use_count", gorm.Expr("use_count + 1"))
	if dr.Error == nil && dr.RowsAffected == 0 {
		_ = s.db.WithContext(ctx).Create(&ToolUseDaily{UseDate: day, ToolID: int64(id), UseCount: 1}).Error
	}
	return nil
}

// StatsView 是后台统计面板的数据：总量、分类分布、Top 10、近 14 天趋势。
type StatsView struct {
	TotalTools int64          `json:"totalTools"`
	Enabled    int64          `json:"enabled"`
	TotalUses  int64          `json:"totalUses"`
	Categories []CategoryStat `json:"categories"`
	Top        []TopToolStat  `json:"top"`
	Daily      []DailyStat    `json:"daily"`
}

type CategoryStat struct {
	Category string `json:"category"`
	Tools    int64  `json:"tools"`
	Uses     int64  `json:"uses"`
}

type TopToolStat struct {
	Name     string `json:"name"`
	Category string `json:"category"`
	Uses     int64  `json:"uses"`
}

type DailyStat struct {
	Date string `json:"date"`
	Uses int64  `json:"uses"`
}

// Stats 汇总后台统计面板的数据。租户隔离与列表查询一致（由 TenantModel scope 追加）。
func (s *Service) Stats(ctx context.Context) (*StatsView, error) {
	db := s.db.WithContext(ctx)
	out := &StatsView{Categories: []CategoryStat{}, Top: []TopToolStat{}, Daily: []DailyStat{}}
	if err := db.Model(&Nextools{}).Count(&out.TotalTools).Error; err != nil {
		return nil, err
	}
	if err := db.Model(&Nextools{}).Where("status = ?", "1").Count(&out.Enabled).Error; err != nil {
		return nil, err
	}
	if err := db.Model(&Nextools{}).Select("COALESCE(SUM(use_count),0)").Scan(&out.TotalUses).Error; err != nil {
		return nil, err
	}
	if err := db.Model(&Nextools{}).
		Select("category, COUNT(*) AS tools, COALESCE(SUM(use_count),0) AS uses").
		Group("category").Order("uses DESC").Scan(&out.Categories).Error; err != nil {
		return nil, err
	}
	if err := db.Model(&Nextools{}).
		Select("name, category, use_count AS uses").
		Order("use_count DESC, sort ASC").Limit(10).Scan(&out.Top).Error; err != nil {
		return nil, err
	}
	since := time.Now().AddDate(0, 0, -13).Format("2006-01-02")
	if err := db.Model(&ToolUseDaily{}).
		Select("use_date AS date, SUM(use_count) AS uses").
		Where("use_date >= ?", since).Group("use_date").Order("use_date").
		Scan(&out.Daily).Error; err != nil {
		return nil, err
	}
	return out, nil
}
