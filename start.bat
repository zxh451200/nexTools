@echo off
setlocal
cd /d "%~dp0"

set PORT=8096
set NEXADMIN_SERVER_PORT=%PORT%
set NEXADMIN_PORTAL_NET_PROBE=true
title NexTools Server - Port %PORT%

if not exist "nexadmin-server.exe" (
    echo [ERROR] nexadmin-server.exe not found.
    echo Build first: go build -tags embedweb -o nexadmin-server.exe ./cmd/server
    pause
    exit /b 1
)

rem stop a previous instance listening on the same port
for /f "tokens=5" %%p in ('netstat -ano ^| findstr ":%PORT% " ^| findstr "LISTENING"') do (
    taskkill /f /pid %%p >nul 2>&1
)

echo ========================================
echo  NexTools server starting
echo  Portal: http://localhost:%PORT%/tools.html
echo  Admin : http://localhost:%PORT%/
echo  Press Ctrl+C to stop
echo ========================================
echo.

rem open the browser after 3 seconds without spawning an extra window
rem cb token busts the 1-hour static cache so a rebuilt portal always shows up
start /b cmd /c "ping -n 4 127.0.0.1 >nul & start http://localhost:%PORT%/tools.html?cb=%RANDOM%%RANDOM%"

.\nexadmin-server.exe
