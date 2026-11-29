// Package share 由 nexadmin add module 生成：Share 的增删改查。
// 模型嵌入 TenantModel（多租户 + 雪花 ID）；业务表不使用 sys_ 前缀。
package share

import (
	"nextools/core/database"
)

// Share 对应表 share。
type Share struct {
	database.TenantModel
	Code      string `gorm:"column:code"`
	Kind      string `gorm:"column:kind"`
	Tool      string `gorm:"column:tool"`
	Payload   string `gorm:"column:payload"`
	ManageKey string `gorm:"column:manage_key"` // 创建时发一次的一次性覆盖凭证；空＝旧数据，只能读
	Hits      int    `gorm:"column:hits"`
}

func (Share) TableName() string { return "share" }
