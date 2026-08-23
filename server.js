// ======================================================================
// Binance Proxy — LIQUIDITY COMPARE (полная версия, все роуты)
// ------------------------------------------------------------
// Forwarding-прокси для публичных market data эндпоинтов Binance (стакан,
// тикер 24ч, точность цены — и спот, и фьючи). Обход HTTP 451 "restricted
// location" для запросов с серверов Google Apps Script. Авторизация не
// нужна — все эндпоинты публичные.
//
// Деплой на Render — New → Web Service → Node, Build: npm install,
// Start: node server.js.
//
// Эндпоинты:
//   GET /depth?symbol=BTCUSDT&limit=5000        (спот, стакан)
//   GET /fdepth?symbol=BTCUSDT&limit=1000        (фьючи, стакан)
//   GET /ticker24hr?symbol=BTCUSDT                (спот, объём/тикер за 24ч)
//   GET /fticker24hr?symbol=BTCUSDT                (фьючи, объём/тикер за 24ч)
//   GET /info?symbol=BTCUSDT                        (спот, точность цены)
//   GET /price?symbol=BTCUSDT                        (спот, текущая цена)
// Все просто пробрасывают ответ Binance как есть (тот же JSON, что вернул
// бы сам api.binance.com / fapi.binance.com).
// ======================================================================

const express = require('express');
const app = express();

const BINANCE_BASE = 'https://api.binance.com';
const BINANCE_FUTURES_BASE = 'https://fapi.binance.com';

async function proxyFetch(res, url) {
  try {
    const resp = await fetch(url);
    const text = await resp.text();
    res.status(resp.status);
    res.set('Content-Type', 'application/json');
    res.send(text);
  } catch (e) {
    res.status(502).json({ error: 'proxy_fetch_failed', message: e.message });
  }
}

app.get('/depth', (req, res) => {
  const symbol = req.query.symbol;
  const limit = req.query.limit || '5000';
  if (!symbol) return res.status(400).json({ error: 'symbol query param is required' });
  proxyFetch(res, `${BINANCE_BASE}/api/v3/depth?symbol=${encodeURIComponent(symbol)}&limit=${encodeURIComponent(limit)}`);
});

app.get('/fdepth', (req, res) => {
  const symbol = req.query.symbol;
  const limit = req.query.limit || '1000';
  if (!symbol) return res.status(400).json({ error: 'symbol query param is required' });
  proxyFetch(res, `${BINANCE_FUTURES_BASE}/fapi/v1/depth?symbol=${encodeURIComponent(symbol)}&limit=${encodeURIComponent(limit)}`);
});

app.get('/ticker24hr', (req, res) => {
  const symbol = req.query.symbol;
  if (!symbol) return res.status(400).json({ error: 'symbol query param is required' });
  proxyFetch(res, `${BINANCE_BASE}/api/v3/ticker/24hr?symbol=${encodeURIComponent(symbol)}`);
});

app.get('/fticker24hr', (req, res) => {
  const symbol = req.query.symbol;
  if (!symbol) return res.status(400).json({ error: 'symbol query param is required' });
  proxyFetch(res, `${BINANCE_FUTURES_BASE}/fapi/v1/ticker/24hr?symbol=${encodeURIComponent(symbol)}`);
});

app.get('/info', (req, res) => {
  const symbol = req.query.symbol;
  if (!symbol) return res.status(400).json({ error: 'symbol query param is required' });
  proxyFetch(res, `${BINANCE_BASE}/api/v3/exchangeInfo?symbol=${encodeURIComponent(symbol)}`);
});

app.get('/price', (req, res) => {
  const symbol = req.query.symbol;
  if (!symbol) return res.status(400).json({ error: 'symbol query param is required' });
  proxyFetch(res, `${BINANCE_BASE}/api/v3/ticker/price?symbol=${encodeURIComponent(symbol)}`);
});

// Лёгкий health-check — полезно для прогрева после сна на бесплатном тарифе Render
app.get('/', (req, res) => {
  res.json({ status: 'ok', service: 'binance-proxy-liquidity' });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Binance proxy (liquidity) listening on port ${PORT}`);
});
