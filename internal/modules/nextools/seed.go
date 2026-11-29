package nextools

import (
	"context"

	"gorm.io/gorm"

	"nextools/core/seed"
	"nextools/core/tenant"
)

// OnStartup 每次启动补齐菜单与出厂工具数据（只增不改，幂等）。
// 由 module 的 Seed / SeedOnStartup 调用，走 setup.StartupSeeder 钩子。
func OnStartup(db *gorm.DB) error {
	if _, err := seed.Menus(db, menuItems()); err != nil {
		return err
	}
	return seedData(db)
}

func menuItems() []seed.MenuItem {
	return []seed.MenuItem{
		{Code: "nextools:list", Type: "menu", Title: "nextools.menu", Icon: "FileText", Path: "/nextools",
			Component: "nextools/NextoolsPage", Perm: "nextools:list", Sort: 100, KeepAlive: true},
		{Parent: "nextools:list", Code: "nextools:edit", Type: "button", Title: "common.edit", Perm: "nextools:edit", Sort: 10},
		{Parent: "nextools:list", Code: "nextools:delete", Type: "button", Title: "common.delete", Perm: "nextools:delete", Sort: 20},
	}
}

// seedDescriptionFixes 修「出厂描述升级」：只有库里的值仍等于旧出厂值时才更新，
// 运营在后台改过的描述不受影响。新增修正时把旧值写在这里。
var seedDescriptionFixes = map[string][2]string{
	"图片去水印":       {"智能处理图片水印区域", "框选区域后用覆盖/像素化/模糊去掉水印"},
	"PDF 扫描页 OCR": {"扫描版 PDF 逐页渲染后本地识别，有文字层默认直接抽取", "扫描版 PDF 优先取内嵌原图本地识别，取不到才渲染；有文字层默认直接抽取"},
	"中西文自动空格":     {"中文与英文数字之间自动补半角空格", "零依赖正则版：中西文之间补空格（要 pangu 完整规则请用「中英文自动排版」）"},
	"课程表纸生成":      {"星期列数、节次数、行高自定义，生成空白课程表打印纸 PDF", "星期列数、节次数、行高自定义，可预填课程或生成空白课程表 PDF"},
}

// seedData 按 name 幂等 upsert 出厂工具（只增不改，升级安全）。
// 表里已有的名字一律不动，允许运营在后台改图标/描述/顺序/状态；缺失的名字补齐。
func seedData(db *gorm.DB) error {
	// 必须写在默认租户下：后台列表按登录租户过滤，无租户上下文会落成 tenant_id=0，超管看到的是空表
	sdb := db.WithContext(tenant.With(context.Background(), tenant.DefaultID))
	for i := range seedTools {
		var c int64
		if err := sdb.Model(&Nextools{}).Where("name = ?", seedTools[i].Name).Count(&c).Error; err != nil {
			return err
		}
		if c > 0 {
			continue
		}
		row := seedTools[i] // 拷一份再建，避免把生成的主键写回包级切片
		if err := sdb.Create(&row).Error; err != nil {
			return err
		}
	}
	for name, pair := range seedDescriptionFixes {
		if err := sdb.Model(&Nextools{}).
			Where("name = ? AND description = ?", name, pair[0]).
			Update("description", pair[1]).Error; err != nil {
			return err
		}
	}
	return nil
}
