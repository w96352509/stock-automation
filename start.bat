@echo off
chcp 65001 >nul
echo.
echo ╔══════════════════════════════════════╗
echo ║       股市儀表板 啟動中...           ║
echo ╚══════════════════════════════════════╝
echo.
cd /d D:\claude\stock-automation
start http://localhost:3000
node server.js
pause
