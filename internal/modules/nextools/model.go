// Package nextools 由 nexadmin add module 生成：Nextools 的增删改查。
// 模型嵌入 TenantModel（多租户 + 雪花 ID）；业务表不使用 sys_ 前缀。
package nextools

import (
	"nextools/core/database"
)

// Nextools 对应表 nextools。
type Nextools struct {
	database.TenantModel
	Name        string `gorm:"column:name"`
	Category    string `gorm:"column:category"`
	Icon        string `gorm:"column:icon"`
	Description string `gorm:"column:description"`
	Sort        int    `gorm:"column:sort"`
	Status      string `gorm:"column:status"`
	UseCount    int64  `gorm:"column:use_count;not null;default:0"`
}

func (Nextools) TableName() string { return "nextools" }

// ToolUseDaily 门户按天使用统计（匿名日聚合）：只有日期、工具 ID 与次数，不含任何用户标识。
// 独立于 nextools.use_count（累计值）；写入失败不影响主计数。
type ToolUseDaily struct {
	UseDate  string `gorm:"column:use_date;primaryKey"`
	ToolID   int64  `gorm:"column:tool_id;primaryKey"`
	UseCount int64  `gorm:"column:use_count;not null;default:0"`
}

func (ToolUseDaily) TableName() string { return "biz_tool_use_daily" }
