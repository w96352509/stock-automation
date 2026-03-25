# 📊 股市自動早報系統

每天自動搜尋台美股新聞、供應鏈連動分析，報告自動存入 Notion。
由 Claude + CoWORK 驅動，不需要寫程式。

## 快速開始

1. 在 Claude Code 貼上：
```
請讀取 config/STOCK-CONFIG.md 和 config/WORKFLOW.md，執行今日股市分析，結果存入 Notion
```

2. 或在 Claude Desktop → Scheduled Tasks 設定每天自動執行

## 資料夾結構

```
stock-automation/
├── config/
│   ├── STOCK-CONFIG.md   ← 你只需要改這個
│   └── WORKFLOW.md       ← 執行流程（不用動）
├── companies/            ← 公司資料庫（Timeverse 風格）
│   ├── semiconductors/
│   ├── etf/
│   └── us/
├── reports/              ← 每日報告備份
├── web/                  ← Netlify 儀表板
│   └── index.html
└── netlify.toml
```

## 特色功能

- 🔗 供應鏈 wikilink 連動分析（借鑑 Timeverse/My-TW-Coverage）
- ✅ 品質驗證：確保每份報告有實質內容
- 📁 按產業分類的公司資料庫
- 🌐 Netlify 網頁儀表板

## 修改追蹤股票

只需編輯 `config/STOCK-CONFIG.md` 中的股票清單表格即可。
