@echo off
chcp 65001 >nul
echo.
echo ╔══════════════════════════════════════╗
echo ║     股市早報自動化系統 啟動中...      ║
echo ╚══════════════════════════════════════╝
echo.

cd /d D:\claude\stock-automation

echo [步驟 1/2] 抓取最新股票資料...
node fetch_data.js
if errorlevel 1 (
    echo ❌ 資料抓取失敗，請檢查網路連線
    pause
    exit /b 1
)

echo.
echo [步驟 2/2] 資料準備完成！
echo 請在 Claude 執行分析：「讀取 stock-data.json 分析股市，存入 Notion 並發送 Email」
echo.
pause
