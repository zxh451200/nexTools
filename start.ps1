#!/usr/bin/env pwsh
# NexTools 一键启动脚本
# 双击运行或在 PowerShell 中执行：.\start.ps1

$env:NEXADMIN_SERVER_PORT = "8096"
$env:NEXADMIN_PORTAL_NET_PROBE = "true"

Write-Host "========================================" -ForegroundColor Cyan
Write-Host "NexTools · 在线工具箱平台" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""
Write-Host "配置信息:" -ForegroundColor Yellow
Write-Host "  - 服务器端口：$env:NEXADMIN_SERVER_PORT"
Write-Host "  - 网络探测：$env:NEXADMIN_PORTAL_NET_PROBE (enabled)"
Write-Host ""
Write-Host "启动服务..." -ForegroundColor Green

# 执行二进制文件
if (Test-Path ".\nexadmin-server.exe") {
    & .\nexadmin-server.exe
} else {
    Write-Host "错误：未找到 nexadmin-server.exe，请先构建！" -ForegroundColor Red
    Write-Host "构建命令：go build -tags embedweb -o nexadmin-server.exe ./cmd/server" -ForegroundColor Yellow
}

Write-Host ""
Write-Host "========================================" -ForegroundColor Cyan
Write-Host "访问地址：" -ForegroundColor Green
Write-Host "  - 门户首页：http://localhost:$env:NEXADMIN_SERVER_PORT/tools.html"
Write-Host "  - 后台管理：http://localhost:$env:NEXADMIN_SERVER_PORT/"
Write-Host "========================================" -ForegroundColor Cyan
