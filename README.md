# 股票資料自動抓取系統

使用 Node.js + yahoo-finance2 自動抓取台股/美股資料。

## 快速開始

```bash
# 第一次使用：安裝相依套件
npm install

# 執行資料抓取
npm run fetch
# 或
node fetch_data.js

# Windows 使用者也可以直接雙擊
run.bat
```

## 檔案說明

| 檔案 | 說明 |
|------|------|
| `STOCK-CONFIG.md` | 股票清單與設定（唯一需要手動編輯的檔案） |
| `fetch_data.js` | 核心抓取腳本 |
| `run.bat` | Windows 一鍵執行批次檔 |
| `stock-data.json` | 輸出結果（每次執行後產生/更新） |

## 追蹤股票設定

編輯 `STOCK-CONFIG.md` 的股票清單表格：

```markdown
| 代號 | 名稱 | 類型 | 備註 |
|------|------|------|------|
| 3583.TW | 辛耘 | 台股 | |
| AAPL    | 蘋果 | 美股 | |
```

- 台股格式：`XXXX.TW`
- 美股格式：`XXXX`（直接用 ticker）

## 輸出資料 (stock-data.json)

每支股票包含：
- 即時股價、漲跌幅、成交量
- 本益比 (PE)、股價淨值比 (PB)
- 殖利率、股利
- EPS（trailing / forward）
- 52 週高低點、50/200 日均線
- 毛利率、營業利益率、營收成長率
- 市值

## 後續分析

抓取完成後，在 Claude 輸入：

> 讀取 stock-data.json 分析股市，存入 Notion 並發送 Email
