# CLAUDE.md — 股市自動化系統 背景記憶

> 這個檔案讓 Claude Code 每次啟動都能立刻了解這個專案，不需要重新解釋。

---

## 這個系統是什麼

台股自動化分析系統，每天早上：
1. 從台灣證交所（TWSE）抓取股票資料與 K 線歷史
2. 自動計算技術指標（MA/RSI/KD/MACD/布林通道）
3. 提供本機 Web 儀表板（http://localhost:3000）查看
4. 由 Claude AI 生成股市早報 → 存入 Notion + 寄送 Email

---

## 重要技術決策（不要推翻）

### 為什麼用 TWSE，不用 Yahoo Finance
Yahoo Finance API 有嚴重的 IP Rate Limit（429 Too Many Requests），台股一律改用：
- **今日行情**：`https://openapi.twse.com.tw/v1/exchangeReport/STOCK_DAY_ALL`
- **本益比/殖利率**：`https://openapi.twse.com.tw/v1/exchangeReport/BWIBBU_ALL`
- **歷史 K 線**：`https://www.twse.com.tw/exchangeReport/STOCK_DAY?response=json&date=YYYYMM01&stockNo=代號`

### K 線快取機制
`fetch_data.js` 執行後會把 K 線存成兩份：
- `history/3583.TW.json`（根目錄，供本機 server 讀取）
- `public/history/3583.TW.json`（供 Netlify 靜態部署讀取）

`server.js` 的 `/api/history/:symbol` 路由**優先讀本地快取**，不打網路。
如果快取不存在才 fallback 去抓 TWSE（僅台股）。

### 美股目前不支援
`fetch_data.js` 遇到非 `.TW` / `.TWO` 的代號會跳過，標記錯誤。
`yahoo-finance2` 套件有安裝但只保留做備用（美股支援尚未整合）。

### Netlify 靜態部署
Netlify 沒有後端，所以：
- `netlify.toml` 把 `/api/stocks` redirect 到 `/stock-data.json`
- 把 `/api/history/:symbol` redirect 到 `/history/:symbol.json`
- `fetch_data.js` 每次執行後自動把資料同步到 `public/`
- 更新 Netlify 的流程：`run.bat` → `git add public/ && git commit && git push`

---

## 檔案結構

```
stock-automation/
├── CLAUDE.md              ← 你現在在看的檔案（Claude 記憶）
├── STOCK-CONFIG.md        ← 使用者設定（追蹤哪些股票、警示門檻）← 使用者維護
├── WORKFLOW.md            ← Claude AI 分析流程說明書
├── fetch_data.js          ← 資料抓取 + 技術指標計算（Node.js）
├── server.js              ← 本機 Express Web 伺服器（port 3000）
├── run.bat                ← 雙擊執行資料抓取
├── start.bat              ← 雙擊啟動 Web 伺服器
├── netlify.toml           ← Netlify 部署設定
├── package.json           ← Node.js 套件（express, yahoo-finance2）
├── stock-data.json        ← 最新股票資料快取（自動生成，勿手動編輯）
├── history/               ← K 線歷史快取（自動生成）
│   └── 3583.TW.json
└── public/                ← 靜態前端檔案（Netlify 部署用）
    ├── index.html         ← 主儀表板（篩選 + 股票卡片）
    ├── stock.html         ← 個股 K 線圖頁面
    ├── tutorial.html      ← 系統教學頁面
    ├── stock-data.json    ← 資料快取副本（同步自根目錄）
    └── history/           ← K 線快取副本（同步自根目錄）
```

---

## 常用指令

```bash
# 抓取今日股票資料（每天早上執行）
node fetch_data.js

# 啟動本機儀表板
node server.js
# → 開啟 http://localhost:3000

# 強制停止所有 Node 程序（server 卡住時用）
# PowerShell:
Stop-Process -Name node -Force

# 更新 Netlify（抓完資料後 push 即自動部署）
git add public/stock-data.json public/history/
git commit -m "更新股票資料"
git push
```

---

## MCP 工具設定（Claude Code 已連結）

| 工具 | 用途 |
|------|------|
| **Notion MCP** | 建立/更新股市早報頁面 |
| **Gmail MCP** | 建立草稿、開啟瀏覽器點擊發送 |
| **Claude in Chrome** | 瀏覽器自動化（點擊 Gmail 傳送按鈕） |

Email 收件人：`vichsu38@gmail.com`、`andrew789489@gmail.com`

---

## 部署資訊

| 環境 | 網址 |
|------|------|
| 本機 | http://localhost:3000 |
| GitHub | https://github.com/w96352509/stock-automation |
| Netlify | https://vic-stock-dashboard.netlify.app |

---

## Claude AI 分析提示語（直接複製使用）

```
請讀取以下兩個檔案：
D:\claude\stock-automation/STOCK-CONFIG.md
D:\claude\stock-automation/WORKFLOW.md
依照 WORKFLOW.md 流程執行今日股市分析，
結果存入 Notion，頁面標題為「今天日期 股市早報」
```

---

## 目前追蹤股票

| 代號 | 名稱 | 備註 |
|------|------|------|
| 3583.TW | 辛耘 | 台股上市，半導體設備 |

新增股票：直接編輯 `STOCK-CONFIG.md` 的追蹤清單，再執行 `run.bat`。

---

## 已知問題與解法

| 問題 | 原因 | 解法 |
|------|------|------|
| K 線圖顯示 Too Many Requests | 舊版 server 還在跑 | `Stop-Process -Name node -Force` 再重啟 |
| 技術指標全部顯示 — | 技術面未啟用或快取過期 | 確認 STOCK-CONFIG.md 有 `[x] 技術面`，重新執行 run.bat |
| 抓取失敗 | TWSE 假日不更新 | 正常現象，等下個交易日 |
| Port 3000 被佔用 | 上次 server 沒關 | `Stop-Process -Name node -Force` |

---

## 不要做的事

- ❌ 不要手動編輯 `stock-data.json` 或 `history/*.json`（自動生成）
- ❌ 不要把 Yahoo Finance 改回主要資料源（會被 rate limit）
- ❌ 不要刪除 `public/history/` 和 `public/stock-data.json`（Netlify 需要）
- ❌ server.js 的 `/api/history` 本地快取優先邏輯不要移除
