const fs   = require('fs');
const path = require('path');
const https = require('https');
const http  = require('http');

// ════════════════════════════════════════
//  工具函式
// ════════════════════════════════════════

const sleep = ms => new Promise(r => setTimeout(r, ms));

/** 通用 JSON 抓取（支援 http / https，帶瀏覽器 UA） */
function fetchJSON(url) {
  return new Promise((resolve, reject) => {
    const lib = url.startsWith('https') ? https : http;
    const req = lib.get(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
        'Accept': 'application/json, text/plain, */*'
      }
    }, res => {
      let raw = '';
      res.on('data', c => raw += c);
      res.on('end', () => {
        try { resolve(JSON.parse(raw)); }
        catch(e) { reject(new Error('JSON 解析失敗：' + raw.substring(0, 80))); }
      });
    });
    req.on('error', reject);
    req.setTimeout(15000, () => { req.destroy(); reject(new Error('請求逾時')); });
  });
}

/** 從民國日期字串（115/03/02）轉西元（2026-03-02） */
function rocToISO(rocDate) {
  const [y, m, d] = rocDate.split('/');
  return `${parseInt(y) + 1911}-${m.padStart(2,'0')}-${d.padStart(2,'0')}`;
}

/** 移除千分位逗號並轉數字 */
const toNum = s => parseFloat((s || '').replace(/,/g, '')) || null;

// ════════════════════════════════════════
//  技術指標計算函式
// ════════════════════════════════════════

function calcMA(closes, period) {
  if (closes.length < period) return null;
  const s = closes.slice(-period);
  return +(s.reduce((a,b)=>a+b,0) / period).toFixed(2);
}

function calcRSI(closes, period = 14) {
  if (closes.length < period + 1) return null;
  const ch = closes.slice(1).map((c,i)=>c-closes[i]).slice(-period);
  const g = ch.filter(x=>x>0).reduce((a,b)=>a+b,0)/period;
  const l = Math.abs(ch.filter(x=>x<0).reduce((a,b)=>a+b,0))/period;
  return l===0 ? 100 : +(100-100/(1+g/l)).toFixed(2);
}

function calcKD(hs, ls, cs, n=9, m1=3, m2=3) {
  if (cs.length < n) return { K: null, D: null };
  const rawK = [];
  for (let i=n-1; i<cs.length; i++) {
    const hi=Math.max(...hs.slice(i-n+1,i+1)), lo=Math.min(...ls.slice(i-n+1,i+1));
    rawK.push(hi===lo ? 50 : (cs[i]-lo)/(hi-lo)*100);
  }
  const sK=[]; for(let i=m1-1;i<rawK.length;i++) sK.push(rawK.slice(i-m1+1,i+1).reduce((a,b)=>a+b,0)/m1);
  const sD=[]; for(let i=m2-1;i<sK.length;i++)  sD.push(sK.slice(i-m2+1,i+1).reduce((a,b)=>a+b,0)/m2);
  return { K: sK.length ? +sK.at(-1).toFixed(2) : null, D: sD.length ? +sD.at(-1).toFixed(2) : null };
}

function calcMACD(closes) {
  if (closes.length < 35) return { macd: null, signal: null, histogram: null };
  const k12=2/13, k26=2/27, k9=2/10;
  let e12=closes.slice(0,12).reduce((a,b)=>a+b,0)/12;
  let e26=closes.slice(0,26).reduce((a,b)=>a+b,0)/26;
  const ml=[];
  for (let i=26; i<closes.length; i++) {
    e12=closes[i]*k12+e12*(1-k12); e26=closes[i]*k26+e26*(1-k26);
    ml.push(+(e12-e26).toFixed(4));
  }
  if (ml.length < 9) return { macd: null, signal: null, histogram: null };
  let sig=ml.slice(0,9).reduce((a,b)=>a+b,0)/9;
  for (let i=9; i<ml.length; i++) sig=ml[i]*k9+sig*(1-k9);
  const macd=ml.at(-1);
  return { macd: +macd.toFixed(4), signal: +sig.toFixed(4), histogram: +(macd-sig).toFixed(4) };
}

function calcBollinger(closes, period=20, mult=2) {
  if (closes.length < period) return { upper:null, middle:null, lower:null, bandwidth:null };
  const sl=closes.slice(-period), mid=sl.reduce((a,b)=>a+b,0)/period;
  const std=Math.sqrt(sl.reduce((a,b)=>a+(b-mid)**2,0)/period);
  return {
    upper:  +(mid+mult*std).toFixed(2),
    middle: +mid.toFixed(2),
    lower:  +(mid-mult*std).toFixed(2),
    bandwidth: +((mult*2*std)/mid*100).toFixed(2)
  };
}

function maAlignment(ma5, ma20, ma60) {
  if (!ma5||!ma20||!ma60) return '資料不足';
  if (ma5>ma20 && ma20>ma60) return '多頭排列 ↑';
  if (ma5<ma20 && ma20<ma60) return '空頭排列 ↓';
  return '均線糾結 ↔';
}

// ════════════════════════════════════════
//  TWSE 資料抓取（台股專用）
// ════════════════════════════════════════

/**
 * 抓取多個月份的 TWSE 每日 K 線資料
 * @param {string} stockNo  純代號，例如 "3583"
 * @param {number} months   往回抓幾個月（預設 7，約 140 交易日）
 */
async function fetchTWSEHistory(stockNo, months = 7) {
  const all = [];
  const now = new Date();

  for (let m = 0; m < months; m++) {
    const d = new Date(now.getFullYear(), now.getMonth() - m, 1);
    const dateStr = `${d.getFullYear()}${String(d.getMonth()+1).padStart(2,'0')}01`;
    const url = `https://www.twse.com.tw/exchangeReport/STOCK_DAY?response=json&date=${dateStr}&stockNo=${stockNo}`;

    try {
      const json = await fetchJSON(url);
      if (json.stat === 'OK' && Array.isArray(json.data)) {
        for (const row of json.data) {
          // row: [日期, 成交股數, 成交金額, 開盤, 最高, 最低, 收盤, 漲跌, 筆數, 備註]
          const o=toNum(row[3]), h=toNum(row[4]), l=toNum(row[5]), c=toNum(row[6]);
          if (!c) continue;
          all.push({
            date:   rocToISO(row[0]),
            open:   o, high: h, low: l, close: c,
            volume: parseInt((row[1]||'').replace(/,/g,'')) || 0,
            change: toNum(row[7])
          });
        }
      }
    } catch(e) {
      // 某月失敗不影響其他月
    }
    await sleep(400); // TWSE 要求不要太快
  }

  return all.sort((a,b)=>a.date.localeCompare(b.date));
}

// ════════════════════════════════════════
//  主程式
// ════════════════════════════════════════

async function fetchStockData() {
  console.log('📊 股票資料抓取系統啟動（TWSE 官方 API）');
  console.log('━'.repeat(50));

  // 讀取設定
  const configPath = path.join(__dirname, 'STOCK-CONFIG.md');
  const configContent = fs.readFileSync(configPath, 'utf8');
  const techEnabled = /- \[x\] 技術面/.test(configContent);
  console.log(`⚙️  技術面：${techEnabled ? '✅ 啟用' : '⬜ 關閉'}`);

  // 解析股票清單
  const stocks = [];
  let inTable = false;
  for (const line of configContent.split('\n')) {
    if (line.includes('| 代號 |')) { inTable=true; continue; }
    if (line.includes('|---')) continue;
    if (inTable && line.startsWith('|')) {
      const parts = line.split('|').map(s=>s.trim()).filter(Boolean);
      if (parts.length>=3 && parts[0] && !parts[0].startsWith('<!--') && !parts[0].includes('TODO')) {
        stocks.push({ symbol: parts[0], name: parts[1], type: parts[2] });
      }
    } else if (inTable && !line.startsWith('|')) { inTable=false; }
  }
  console.log(`📋 共 ${stocks.length} 支：${stocks.map(s=>s.symbol).join(', ')}\n`);

  // ── 批次抓取 TWSE 全市場資料（一次 API 搞定全部股票今日行情）
  console.log('🌐 載入 TWSE 今日行情...');
  let priceMap = {}, fundamentalMap = {};
  try {
    const [priceAll, fundAll] = await Promise.all([
      fetchJSON('https://openapi.twse.com.tw/v1/exchangeReport/STOCK_DAY_ALL'),
      fetchJSON('https://openapi.twse.com.tw/v1/exchangeReport/BWIBBU_ALL')
    ]);
    for (const r of priceAll)  priceMap[r.Code]       = r;
    for (const r of fundAll)   fundamentalMap[r.Code] = r;
    console.log(`  ✅ 行情：${priceAll.length} 支 ／ 基本面：${fundAll.length} 支\n`);
  } catch(e) {
    console.log(`  ⚠️ TWSE 全市場資料載入失敗：${e.message}\n`);
  }

  const result = {
    fetchedAt:   new Date().toISOString(),
    fetchedDate: new Date().toLocaleDateString('zh-TW'),
    source:      'TWSE 台灣證券交易所',
    techEnabled,
    stocks: {}
  };

  for (const stock of stocks) {
    console.log(`🔍 處理 ${stock.name}（${stock.symbol}）...`);

    // 判斷是台股還是美股
    const isTW = stock.symbol.endsWith('.TW') || stock.symbol.endsWith('.TWO') || /^\d{4}$/.test(stock.symbol);
    const stockNo = stock.symbol.replace('.TW','').replace('.TWO','');

    try {
      if (isTW) {
        // ── 台股：TWSE API ────────────────────────────────
        const pr  = priceMap[stockNo]       || {};
        const fu  = fundamentalMap[stockNo] || {};

        const closePrice  = toNum(pr.ClosingPrice);
        const changeVal   = toNum(pr.Change);
        const prevClose   = closePrice && changeVal !== null ? +(closePrice - changeVal).toFixed(2) : null;
        const changePct   = prevClose  ? +((changeVal / prevClose)*100).toFixed(2) : null;

        const stockData = {
          symbol: stock.symbol, name: stock.name, type: stock.type,
          // 價格
          currentPrice:           closePrice,
          previousClose:          prevClose,
          change:                 changeVal,
          changePercent:          changePct ? changePct/100 : null,
          changePercentFormatted: changePct ? (changePct>0?'+':'')+changePct+'%' : null,
          volume:                 parseInt((pr.TradeVolume||'').replace(/,/g,'')) || null,
          openPrice:              toNum(pr.OpeningPrice),
          highPrice:              toNum(pr.HighestPrice),
          lowPrice:               toNum(pr.LowestPrice),
          // 基本面
          peRatio:      toNum(fu.PEratio),
          dividendYield: fu.DividendYield ? toNum(fu.DividendYield)/100 : null,
          pbRatio:      toNum(fu.PBratio),
          // 以下 TWSE 無提供，留空
          trailingEPS:  null,
          forwardEPS:   null,
          marketCap:    null,
          revenueGrowth: null,
          grossMargins: null,
          marketState:  'CLOSED',
          fetchSuccess: true,
          technical:    null
        };

        // ── 技術面：抓歷史 K 線並計算指標 ────────────────
        if (techEnabled) {
          console.log(`  📈 抓取歷史 K 線（約 7 個月）...`);
          const history = await fetchTWSEHistory(stockNo, 7);

          if (history.length >= 20) {
            const closes  = history.map(d=>d.close);
            const highs   = history.map(d=>d.high);
            const lows    = history.map(d=>d.low);
            const volumes = history.map(d=>d.volume);

            const ma5   = calcMA(closes,5);
            const ma10  = calcMA(closes,10);
            const ma20  = calcMA(closes,20);
            const ma60  = calcMA(closes,60);
            const ma120 = calcMA(closes,120);
            const rsi14 = calcRSI(closes,14);
            const kd    = calcKD(highs,lows,closes);
            const macd  = calcMACD(closes);
            const bb    = calcBollinger(closes,20,2);
            const avgVol5 = volumes.length>=5
              ? Math.round(volumes.slice(-5).reduce((a,b)=>a+b,0)/5) : null;

            const rsiStatus  = !rsi14 ? null : rsi14>=80?'超買 🔴':rsi14>=70?'偏強 🟡':rsi14<=20?'超賣 🟢':rsi14<=30?'偏弱 🟡':'中性';
            const kdStatus   = kd.K&&kd.D ? kd.K>kd.D&&kd.K<20?'黃金交叉（低檔）🟢':kd.K<kd.D&&kd.K>80?'死亡交叉（高檔）🔴':kd.K>kd.D?'K在D上（偏多）':'K在D下（偏空）' : null;
            const macdStatus = macd.macd&&macd.signal ? macd.macd>macd.signal&&macd.histogram>0?'MACD 多頭 ↑':macd.macd<macd.signal&&macd.histogram<0?'MACD 空頭 ↓':macd.macd>macd.signal?'即將翻多 ↗':'即將翻空 ↘' : null;
            const bbPosition = bb.upper&&bb.lower&&closePrice ? +((closePrice-bb.lower)/(bb.upper-bb.lower)*100).toFixed(1) : null;

            // 52週高低（從歷史計算）
            const recentCloses = closes.slice(-252);
            stockData.fiftyTwoWeekHigh = recentCloses.length ? +Math.max(...recentCloses).toFixed(2) : null;
            stockData.fiftyTwoWeekLow  = recentCloses.length ? +Math.min(...recentCloses).toFixed(2) : null;

            stockData.technical = {
              ma5, ma10, ma20, ma60, ma120,
              maAlignment: maAlignment(ma5,ma20,ma60),
              rsi14, rsiStatus,
              K: kd.K, D: kd.D, kdStatus,
              macd: macd.macd, signal: macd.signal, histogram: macd.histogram, macdStatus,
              bbUpper: bb.upper, bbMiddle: bb.middle, bbLower: bb.lower,
              bbBandwidth: bb.bandwidth, bbPosition,
              avgVolume5: avgVol5,
              tradingDays: history.length,
              lastCandle: history.at(-1) || null
            };

            // ── 同時把 K 線存成獨立快取，供 server.js 直接讀檔 ──
            const histDir = path.join(__dirname, 'history');
            if (!fs.existsSync(histDir)) fs.mkdirSync(histDir);
            const histFile = path.join(histDir, `${stock.symbol}.json`);
            fs.writeFileSync(histFile, JSON.stringify({
              symbol: stock.symbol,
              savedAt: new Date().toISOString(),
              data: history.map(d => ({
                time:   d.date,
                open:   d.open,
                high:   d.high,
                low:    d.low,
                close:  d.close,
                volume: d.volume
              }))
            }, null, 2));
            console.log(`  💾 K 線已存至 history/${stock.symbol}.json（${history.length} 筆）`);

            console.log(`  📐 MA: ${stockData.technical.maAlignment} | RSI: ${rsi14}（${rsiStatus}）| KD: ${kd.K}/${kd.D}`);
          } else {
            console.log(`  ⚠️ 歷史資料不足（${history.length} 筆）`);
          }
        }

        result.stocks[stock.symbol] = stockData;
        const cp = stockData.changePercentFormatted ?? 'N/A';
        console.log(`  ✅ ${stock.name}：${closePrice ?? 'N/A'} 元（${cp}）`);

      } else {
        // ── 美股：暫用 yahoo-finance2，或提示用其他方式 ──
        console.log(`  ⚠️ ${stock.symbol} 為美股，目前台股版本暫不支援，請改用 yahoo-finance2 或另行設定`);
        result.stocks[stock.symbol] = {
          symbol: stock.symbol, name: stock.name, type: stock.type,
          fetchSuccess: false, error: '美股支援尚未整合，請改用 Yahoo Finance'
        };
      }

    } catch(err) {
      console.log(`  ❌ ${stock.name} 失敗：${err.message}`);
      result.stocks[stock.symbol] = {
        symbol: stock.symbol, name: stock.name, type: stock.type,
        fetchSuccess: false, error: err.message
      };
    }

    await sleep(1000); // 每支股票間隔 1 秒
  }

  // 輸出 JSON（根目錄 + public/ 雙份，供本機 server 及 Netlify 靜態部署使用）
  const jsonStr = JSON.stringify(result, null, 2);
  fs.writeFileSync(path.join(__dirname, 'stock-data.json'), jsonStr, 'utf8');

  const pubDir = path.join(__dirname, 'public');
  if (fs.existsSync(pubDir)) {
    fs.writeFileSync(path.join(pubDir, 'stock-data.json'), jsonStr, 'utf8');

    // 同步 history/*.json 到 public/history/
    const srcHist  = path.join(__dirname, 'history');
    const destHist = path.join(pubDir, 'history');
    if (!fs.existsSync(destHist)) fs.mkdirSync(destHist);
    if (fs.existsSync(srcHist)) {
      for (const f of fs.readdirSync(srcHist)) {
        fs.copyFileSync(path.join(srcHist, f), path.join(destHist, f));
      }
    }
    console.log('  📂 資料已同步至 public/（供 Netlify 部署）');
  }

  console.log('\n' + '━'.repeat(50));
  console.log(`✅ 完成！存至 stock-data.json`);
  console.log(`📅 ${result.fetchedDate}｜來源：${result.source}`);
  console.log(`📊 成功 ${Object.values(result.stocks).filter(s=>s.fetchSuccess).length} / ${stocks.length} 支`);
  if (techEnabled) console.log(`📈 技術指標：MA/RSI/KD/MACD/布林通道`);
}

fetchStockData().catch(console.error);
