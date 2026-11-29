package share

import (
	"gorm.io/gorm"

	"nextools/core/seed"
)

// seedMenus 补齐菜单与按钮权限：按业务键 code 匹配，不存在才插入，已存在（哪怕被改过）一律不动。
// 新增的菜单超管默认可见，普通角色需要到「角色管理」里分配。
func seedMenus(db *gorm.DB) error {
	_, err := seed.Menus(db, []seed.MenuItem{
		{Code: "share:list", Type: "menu", Title: "share.menu", Icon: "FileText", Path: "/share",
			Component: "share/SharePage", Perm: "share:list", Sort: 100, KeepAlive: true},
		{Parent: "share:list", Code: "share:edit", Type: "button", Title: "common.edit", Perm: "share:edit", Sort: 10},
		{Parent: "share:list", Code: "share:delete", Type: "button", Title: "common.delete", Perm: "share:delete", Sort: 20},
	})
	return err
}
