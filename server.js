const express = require('express');
const fs = require('fs');
const path = require('path');
const { execSync, spawn } = require('child_process');

const app = express();
const PORT = 3000;

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// ── API: 讀取 stock-data.json ──────────────────────────
app.get('/api/stocks', (req, res) => {
  const filePath = path.join(__dirname, 'stock-data.json');
  if (!fs.existsSync(filePath)) {
    return res.status(404).json({ error: '尚未抓取資料，請先執行資料更新' });
  }
  const data = JSON.parse(fs.readFileSync(filePath, 'utf8'));
  res.json(data);
});

// ── API: 單支股票歷史 K 線 ─────────────────────────────
app.get('/api/history/:symbol', async (req, res) => {
  try {
    const symbol  = decodeURIComponent(req.params.symbol);
    const days    = parseInt(req.query.days) || 120;
    const isTW    = symbol.endsWith('.TW') || symbol.endsWith('.TWO') || /^\d{4}$/.test(symbol);
    const stockNo = symbol.replace('.TW','').replace('.TWO','');

    // ── 優先：讀本地快取（fetch_data.js 已存好，零網路請求）──
    const histFile = path.join(__dirname, 'history', `${symbol}.json`);
    if (fs.existsSync(histFile)) {
      const cached = JSON.parse(fs.readFileSync(histFile, 'utf8'));
      const data   = (cached.data || []).slice(-days);
      return res.json({ symbol, data, source: 'local-cache' });
    }

    if (isTW) {
      // ── 台股：TWSE 官方 API，不需任何憑證 ──
      const https  = require('https');
      const sleep  = ms => new Promise(r => setTimeout(r, ms));
      const months = Math.ceil(days / 20) + 2; // 多抓兩個月當 buffer
      const all    = [];
      const now    = new Date();

      for (let m = 0; m < months; m++) {
        const d = new Date(now.getFullYear(), now.getMonth() - m, 1);
        const dateStr = `${d.getFullYear()}${String(d.getMonth()+1).padStart(2,'0')}01`;
        const url = `https://www.twse.com.tw/exchangeReport/STOCK_DAY?response=json&date=${dateStr}&stockNo=${stockNo}`;

        await new Promise((resolve) => {
          https.get(url, { headers:{'User-Agent':'Mozilla/5.0'} }, r => {
            let raw=''; r.on('data',c=>raw+=c);
            r.on('end', () => {
              try {
                const json = JSON.parse(raw);
                if (json.stat==='OK' && Array.isArray(json.data)) {
                  for (const row of json.data) {
                    const [y,mo,dy] = row[0].split('/');
                    const time = `${parseInt(y)+1911}-${mo.padStart(2,'0')}-${dy.padStart(2,'0')}`;
                    const toN  = s => parseFloat((s||'').replace(/,/g,'')) || null;
                    const o=toN(row[3]),h=toN(row[4]),l=toN(row[5]),c=toN(row[6]);
                    if (c) all.push({ time, open:o, high:h, low:l, close:c,
                      volume: parseInt((row[1]||'').replace(/,/g,''))||0 });
                  }
                }
              } catch(e) {}
              resolve();
            });
          }).on('error', ()=>resolve());
        });
        await sleep(350);
      }

      const sorted = all
        .sort((a,b)=>a.time.localeCompare(b.time))
        .slice(-days);

      return res.json({ symbol, data: sorted });
    }

    // ── 美股：仍使用 yahoo-finance2 ──
    const yahooFinance = (await import('yahoo-finance2')).default;
    const endDate   = new Date();
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - days - 60);
    const history = await yahooFinance.historical(symbol, {
      period1: startDate.toISOString().split('T')[0],
      period2: endDate.toISOString().split('T')[0],
      interval: '1d'
    });
    const sorted = history
      .sort((a,b) => new Date(a.date)-new Date(b.date))
      .slice(-days)
      .map(d => ({ time:d.date.toISOString().split('T')[0],
        open:+d.open.toFixed(2), high:+d.high.toFixed(2),
        low:+d.low.toFixed(2),  close:+d.close.toFixed(2), volume:d.volume }));
    res.json({ symbol, data: sorted });

  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── API: 觸發資料更新 ─────────────────────────────────
app.post('/api/refresh', (req, res) => {
  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache',
    'Connection': 'keep-alive'
  });

  const child = spawn('node', ['fetch_data.js'], { cwd: __dirname });

  child.stdout.on('data', data => {
    res.write(`data: ${data.toString().trim()}\n\n`);
  });
  child.stderr.on('data', data => {
    res.write(`data: ⚠️ ${data.toString().trim()}\n\n`);
  });
  child.on('close', code => {
    res.write(`data: __DONE__\n\n`);
    res.end();
  });
});

app.listen(PORT, () => {
  console.log('');
  console.log('╔══════════════════════════════════════╗');
  console.log(`║  股市儀表板已啟動                    ║`);
  console.log(`║  → http://localhost:${PORT}              ║`);
  console.log('╚══════════════════════════════════════╝');
  console.log('');
  console.log('按 Ctrl+C 停止伺服器');
});
