package share

import (
	"time"

	"nextools/pkg/idgen"
)

// View 是接口返回的表示（ID 一律是字符串）。
type View struct {
	ID        idgen.ID  `json:"id"`
	Code      string    `json:"code"`
	Kind      string    `json:"kind"`
	Tool      string    `json:"tool"`
	Payload   string    `json:"payload"`
	Hits      int       `json:"hits"`
	CreatedAt time.Time `json:"createdAt"`
	UpdatedAt time.Time `json:"updatedAt"`
}

// Form 是新增 / 修改的请求体。
type Form struct {
	Code    string `json:"code" binding:"required,max=255"`
	Kind    string `json:"kind" binding:"max=255"`
	Tool    string `json:"tool" binding:"max=80"`
	Payload string `json:"payload"`
	Hits    int    `json:"hits"`
}

// ListQuery 是列表查询条件；Filters 的键是固定的列名（来自生成代码，不来自请求）。
type ListQuery struct {
	Keyword  string
	Filters  map[string]any
	Page     int
	PageSize int
}
