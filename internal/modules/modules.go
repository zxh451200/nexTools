// Package modules 汇总业务模块。每个业务模块在自己包的 init() 里调用 core.RegisterBuiltin，
// 标记行之间的空导入由 `nexadmin add module` 维护，请勿手改；cmd/server/main.go 已空导入本包。
package modules

import (
	// nexadmin:modules:begin
	_ "nextools/internal/modules/example"
	_ "nextools/internal/modules/nextools"
	_ "nextools/internal/modules/portal_ai"
	_ "nextools/internal/modules/portalapi"
	_ "nextools/internal/modules/portalfx"
	_ "nextools/internal/modules/portalimg"
	_ "nextools/internal/modules/portalnet"
	_ "nextools/internal/modules/share"
	// nexadmin:modules:end
)
