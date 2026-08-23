// ======================================================================
// MULTI-EXCHANGE PROXY — Binance + Bybit + KuCoin в одном сервисе
// ------------------------------------------------------------
// Один и тот же код деплоится N раз (сейчас 10) как отдельные Render
// Web Service — каждый получает свой IP, скрипт в Google Sheets случайно
// выбирает один из пула на каждый запрос, независимо от того, к какой
// бирже идёт запрос. Обходит гео-блокировку (HTTP 451) при запросах из
// Google Apps Script. Публичные эндпоинты не требуют ключей; для KuCoin
// (полный стакан спота) нужны 3 переменные окружения — см. ниже.
//
// Деплой на Render — New → Web Service → Node, Build: npm install,
// Start: node server.js.
//
// ===================== ПЕРЕМЕННЫЕ ОКРУЖЕНИЯ (только для KuCoin) =====
// В Render: Dashboard → сервис → Environment → Add Environment Variable
//   KUCOIN_API_KEY
//   KUCOIN_API_SECRET
//   KUCOIN_API_PASSPHRASE
// Нужно прописать ЭТИ ТРИ переменные на КАЖДОМ из 10 сервисов отдельно —
// они не хранятся в коде/репозитории (это секреты), Render их не копирует
// автоматически между сервисами. Если не прописать — /kucoin/orderbook
// просто вернёт ошибку авторизации, остальные роуты (Binance, Bybit,
// KuCoin-фьючи, KuCoin tick size) при этом продолжат работать нормально.
//
// ===================== ЭНДПОИНТЫ =====================
// Binance:
//   GET /binance/depth?symbol=BTCUSDT&limit=5000        (спот, стакан)
//   GET /binance/fdepth?symbol=BTCUSDT&limit=1000         (фьючи, стакан)
//   GET /binance/ticker24hr?symbol=BTCUSDT                 (спот, объём/тикер)
//   GET /binance/fticker24hr?symbol=BTCUSDT                 (фьючи, объём/тикер)
//   GET /binance/info?symbol=BTCUSDT                         (спот, точность цены)
//   GET /binance/price?symbol=BTCUSDT                         (спот, цена)
// Bybit:
//   GET /bybit/orderbook?symbol=BTCUSDT&limit=1000            (спот, category захардкожен)
//   GET /bybit/orderbook-linear?symbol=BTCUSDT&limit=1000       (фьючи/linear)
//   GET /bybit/ticker?symbol=BTCUSDT                              (спот, объём/тикер)
//   GET /bybit/instruments?symbol=BTCUSDT&category=spot|linear      (точность цены)
// KuCoin:
//   GET /kucoin/orderbook?symbol=BTC-USDT                          (спот, ПОЛНЫЙ стакан, нужны env-переменные)
//   GET /kucoin/futures?symbol=XBTUSDTM                               (фьючи, публичный, без ключа)
//   GET /kucoin/symbol?symbol=BTC-USDT                                  (спот, точность цены, публичный)
// Health-check:
//   GET /                                                                  (просто "ok")
// ======================================================================

const express = require('express');
const crypto = require('crypto');
const app = express();

async function proxyFetch(res, url, options) {
  try {
    const resp = await fetch(url, options);
    const text = await resp.text();
    res.status(resp.status);
    res.set('Content-Type', 'application/json');
    res.send(text);
  } catch (e) {
    res.status(502).json({ error: 'proxy_fetch_failed', message: e.message });
  }
}

// ==================== BINANCE ====================
const BINANCE_BASE = 'https://api.binance.com';
const BINANCE_FUTURES_BASE = 'https://fapi.binance.com';

app.get('/binance/depth', (req, res) => {
  const symbol = req.query.symbol;
  const limit = req.query.limit || '5000';
  if (!symbol) return res.status(400).json({ error: 'symbol query param is required' });
  proxyFetch(res, `${BINANCE_BASE}/api/v3/depth?symbol=${encodeURIComponent(symbol)}&limit=${encodeURIComponent(limit)}`);
});

app.get('/binance/fdepth', (req, res) => {
  const symbol = req.query.symbol;
  const limit = req.query.limit || '1000';
  if (!symbol) return res.status(400).json({ error: 'symbol query param is required' });
  proxyFetch(res, `${BINANCE_FUTURES_BASE}/fapi/v1/depth?symbol=${encodeURIComponent(symbol)}&limit=${encodeURIComponent(limit)}`);
});

app.get('/binance/ticker24hr', (req, res) => {
  const symbol = req.query.symbol;
  if (!symbol) return res.status(400).json({ error: 'symbol query param is required' });
  proxyFetch(res, `${BINANCE_BASE}/api/v3/ticker/24hr?symbol=${encodeURIComponent(symbol)}`);
});

app.get('/binance/fticker24hr', (req, res) => {
  const symbol = req.query.symbol;
  if (!symbol) return res.status(400).json({ error: 'symbol query param is required' });
  proxyFetch(res, `${BINANCE_FUTURES_BASE}/fapi/v1/ticker/24hr?symbol=${encodeURIComponent(symbol)}`);
});

app.get('/binance/info', (req, res) => {
  const symbol = req.query.symbol;
  if (!symbol) return res.status(400).json({ error: 'symbol query param is required' });
  proxyFetch(res, `${BINANCE_BASE}/api/v3/exchangeInfo?symbol=${encodeURIComponent(symbol)}`);
});

app.get('/binance/price', (req, res) => {
  const symbol = req.query.symbol;
  if (!symbol) return res.status(400).json({ error: 'symbol query param is required' });
  proxyFetch(res, `${BINANCE_BASE}/api/v3/ticker/price?symbol=${encodeURIComponent(symbol)}`);
});

// ==================== BYBIT ====================
const BYBIT_BASE = 'https://api.bybit.com';

app.get('/bybit/orderbook', (req, res) => {
  const symbol = req.query.symbol;
  const limit = req.query.limit || '1000';
  if (!symbol) return res.status(400).json({ error: 'symbol query param is required' });
  const url = `${BYBIT_BASE}/v5/market/orderbook?category=spot&symbol=${encodeURIComponent(symbol)}&limit=${encodeURIComponent(limit)}`;
  proxyFetch(res, url);
});

app.get('/bybit/orderbook-linear', (req, res) => {
  const symbol = req.query.symbol;
  const limit = req.query.limit || '1000';
  if (!symbol) return res.status(400).json({ error: 'symbol query param is required' });
  const url = `${BYBIT_BASE}/v5/market/orderbook?category=linear&symbol=${encodeURIComponent(symbol)}&limit=${encodeURIComponent(limit)}`;
  proxyFetch(res, url);
});

app.get('/bybit/ticker', (req, res) => {
  const symbol = req.query.symbol;
  if (!symbol) return res.status(400).json({ error: 'symbol query param is required' });
  const url = `${BYBIT_BASE}/v5/market/tickers?category=spot&symbol=${encodeURIComponent(symbol)}`;
  proxyFetch(res, url);
});

app.get('/bybit/instruments', (req, res) => {
  const symbol = req.query.symbol;
  const category = req.query.category || 'spot';
  if (!symbol) return res.status(400).json({ error: 'symbol query param is required' });
  const url = `${BYBIT_BASE}/v5/market/instruments-info?category=${encodeURIComponent(category)}&symbol=${encodeURIComponent(symbol)}`;
  proxyFetch(res, url);
});

// ==================== KUCOIN ====================
// Спот-стакан — авторизованный (полный, без лимита в 100), нужны env-переменные:
// KUCOIN_API_KEY, KUCOIN_API_SECRET, KUCOIN_API_PASSPHRASE
app.get('/kucoin/orderbook', async (req, res) => {
  const symbol = req.query.symbol;
  if (!symbol) {
    return res.status(400).json({ error: 'Параметр symbol обязателен, например ?symbol=BTC-USDT' });
  }
  try {
    const endpoint = `/api/v3/market/orderbook/level2?symbol=${symbol}`;
    const timestamp = Date.now().toString();
    const strToSign = timestamp + 'GET' + endpoint;

    const sign = crypto
      .createHmac('sha256', process.env.KUCOIN_API_SECRET)
      .update(strToSign)
      .digest('base64');
    const passphrase = crypto
      .createHmac('sha256', process.env.KUCOIN_API_SECRET)
      .update(process.env.KUCOIN_API_PASSPHRASE)
      .digest('base64');

    const response = await fetch(`https://api.kucoin.com${endpoint}`, {
      method: 'GET',
      headers: {
        'KC-API-KEY': process.env.KUCOIN_API_KEY,
        'KC-API-SIGN': sign,
        'KC-API-TIMESTAMP': timestamp,
        'KC-API-PASSPHRASE': passphrase,
        'KC-API-KEY-VERSION': '2',
      },
    });

    const data = await response.json();
    res.status(response.status).json(data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Фьючи — публичный эндпоинт, ключ не нужен
app.get('/kucoin/futures', async (req, res) => {
  const symbol = req.query.symbol;
  if (!symbol) {
    return res.status(400).json({ error: 'Параметр symbol обязателен, например ?symbol=XBTUSDTM' });
  }
  try {
    const response = await fetch(`https://api-futures.kucoin.com/api/v1/level2/depth100?symbol=${symbol}`);
    const data = await response.json();
    res.status(response.status).json(data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Точность цены спота — публичный эндпоинт, ключ не нужен
app.get('/kucoin/symbol', async (req, res) => {
  const symbol = req.query.symbol;
  if (!symbol) {
    return res.status(400).json({ error: 'Параметр symbol обязателен, например ?symbol=BTC-USDT' });
  }
  try {
    const response = await fetch(`https://api.kucoin.com/api/v2/symbols/${symbol}`);
    const data = await response.json();
    res.status(response.status).json(data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ==================== HEALTH-CHECK ====================
app.get('/', (req, res) => {
  res.json({ status: 'ok', service: 'multi-exchange-proxy' });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Multi-exchange proxy listening on port ${PORT}`);
});
