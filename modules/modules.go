// Package modules 汇总框架内置模块。每个内置模块在自己的 init() 里调用 core.RegisterBuiltin，
// 并在此文件加一行空导入，例如：
//
//	_ "nexadmin/modules/system/user"
//
// 这样 core 不需要反向依赖 modules（避免循环引用），main.go 也不用改。
package modules

import (
	_ "nextools/modules/about"
	_ "nextools/modules/ai"
	_ "nextools/modules/apimonitor"
	_ "nextools/modules/cachemonitor"
	_ "nextools/modules/clienterror"
	_ "nextools/modules/dashboard"
	_ "nextools/modules/exportcenter"
	_ "nextools/modules/file"
	_ "nextools/modules/log"
	_ "nextools/modules/message"
	_ "nextools/modules/notice"
	_ "nextools/modules/online"
	_ "nextools/modules/openapi"
	_ "nextools/modules/plugin"
	_ "nextools/modules/profile"
	_ "nextools/modules/recycle"
	_ "nextools/modules/region"
	_ "nextools/modules/servermonitor"
	_ "nextools/modules/sso"
	_ "nextools/modules/system/backup"
	_ "nextools/modules/system/config"
	_ "nextools/modules/system/dept"
	_ "nextools/modules/system/dict"
	_ "nextools/modules/system/menu"
	_ "nextools/modules/system/post"
	_ "nextools/modules/system/role"
	_ "nextools/modules/system/tenant"
	_ "nextools/modules/system/user"
)
