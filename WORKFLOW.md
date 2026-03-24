# WORKFLOW.md
# 執行流程檔 — 這個檔案通常不需要修改

> 這是 Claude 的執行說明書，讀完 STOCK-CONFIG.md 之後照這裡的步驟跑
> 如果想改變「怎麼做」，才需要修改這個檔案

---

## 執行前準備

1. 讀取同目錄下的 STOCK-CONFIG.md
2. 確認今天日期與執行時間
3. 確認輸出位置設定

---

## 第一步：資訊收集

### 【優先】讀取本地快取資料（快速模式）

先檢查同目錄下是否存在 `stock-data.json`：

- **有 stock-data.json 且為今日日期** → 直接讀取，略過基本面網路搜尋，跳至「新聞搜尋」
- **沒有或日期不是今天** → 提示使用者先執行 `run.bat` 或 `node fetch_data.js`，再繼續；若使用者希望直接跑則 fallback 至網路搜尋模式

`stock-data.json` 提供的欄位（直接使用，不需再搜尋）：
- `currentPrice`：今日股價
- `changePercent`：漲跌幅（已格式化）
- `peRatio`：本益比
- `trailingEPS`：EPS（近四季）
- `dividendYield`：殖利率
- `fiftyTwoWeekHigh` / `fiftyTwoWeekLow`：52週高低點
- `fiftyDayAverage` / `twoHundredDayAverage`：均線支撐壓力參考
- `grossMargins`：毛利率
- `revenueGrowth`：營收成長率

### 【仍需搜尋】新聞與籌碼（本地無法取得）

針對 STOCK-CONFIG.md 中每一支股票，仍需搜尋：

- 搜尋「{股票名稱} 今日新聞 {今天日期}」
- 搜尋是否有財報/法說會相關消息
- 搜尋籌碼面（法人買賣超）
- 依股票類型選擇優先參考網站：
  - 美股：https://www.nasdaq.com/ 、 https://hotstocks.heartspace.casa/us
  - 台股：https://www.moneydj.com/ 、 https://www.cnyes.com/ 、 https://tw.stock.yahoo.com/

---

## 第二步：逐一分析

每支股票依序完成（依 STOCK-CONFIG.md 中 [x] 啟用的項目執行）：

1. 整理今日新聞（最多 3 則，只要重要的）
2. 判斷新聞對股價的方向（利多 / 利空 / 中性）
3. 檢查是否觸發 STOCK-CONFIG.md 中的警示條件
4. 基本面摘要：EPS（當季/年度）、本益比、殖利率、是否股價新高、法人持股變化
5. 企業簡介：這家公司主要業務是什麼（一句話）
6. 籌碼面：有無內部人買入、主力動向
7. 營收：近一季或年度是否創高
8. 支撐／壓力位：列出關鍵價格區間
9. 產出該股票的摘要段落

---

## 第三步：彙整報告

格式：

```
📅 {今天日期} 股市早報

━━━━━━━━━━━━━━━━
📌 {股票名稱}（{代號}）
🏢 企業：{主要業務一句話}
📰 新聞：{重點一句話}
📊 方向：{利多 / 利空 / 中性}
💰 基本面：EPS {當季} / 本益比 {值} / 殖利率 {值}
🔖 籌碼：{內部人動向 / 法人動向}
📈 營收：{是否創高，一句話}
📐 支撐／壓力：{關鍵價格區間}
{如有警示則顯示}

（其他股票重複以上格式）

━━━━━━━━━━━━━━━━
🌐 今日整體市場氣氛：{一句話}
👀 最值得關注：{股票名稱}，原因：{一句話}
```

---

## 第四步：輸出

依照 STOCK-CONFIG.md 的輸出位置設定執行：

- Notion：建立新頁面，標題「{日期} 股市早報」
- Excel：<!-- TODO: 如果要存 Excel，補充檔案路徑 -->
- Email：依照以下步驟直接發送至 vichsu38@gmail.com
  1. 用 Gmail MCP 建立草稿（`gmail_create_draft`），收件人 vichsu38@gmail.com和 andrew789489@gmail.com ，主旨「{日期} 股市早報」，格式 text/html
  2. 用瀏覽器工具（`tabs_context_mcp`）取得目前分頁 ID
  3. 導覽至草稿連結
  4. 截圖確認草稿內容正確後，點擊「傳送」按鈕發送
  5. 截圖確認左下角出現「郵件已送出」提示

---

## 錯誤處理

- 找不到某股票新聞 → 標注「今日無重大消息」，繼續執行
- 搜尋失敗 → 標注「資料獲取失敗」，不中斷整個流程
- 基本面/籌碼資料找不到 → 標注「資料暫無」，繼續執行其他項目
- Email 草稿建立失敗 → 標注錯誤，改為只輸出至 Notion，不中斷流程
- Email 瀏覽器找不到「傳送」按鈕 → 截圖回報畫面，請使用者手動確認後發送
- stock-data.json 不存在或日期不符 → 提示使用者執行 `run.bat`，或詢問是否改用網路搜尋模式（較慢）
- yahoo-finance2 rate limit（429錯誤）→ 等待 5-10 分鐘後重試，或改用網路搜尋 fallback

---

## 通用說明

這個 WORKFLOW.md 可以套用到任何任務
只要換不同的 CONFIG.md（例如 COMPETITOR-CONFIG.md）
流程邏輯完全一樣，不需要重寫
