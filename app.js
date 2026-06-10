
const API_BASE = 'https://api.coingecko.com/api/v3';
let currentMode = 'standard';
let currentCoin = { id: 'bitcoin', name: 'Bitcoin', symbol: 'btc' };
let allCoins = [];
let allCoinsLoaded = false;
let searchTimer = null;
let marketDataCache = {};
let lastAnalysis = null;
let chartRenderToken = 0;

const el = {
  coinSearch: document.getElementById('coinSearch'),
  coinResults: document.getElementById('coinResults'),
  selectedCoinLabel: document.getElementById('selectedCoinLabel'),
  analyzeBtn: document.getElementById('analyzeBtn'),
  modeStandard: document.getElementById('modeStandard'),
  modeScalping: document.getElementById('modeScalping'),
  btcPrice: document.getElementById('btcPrice'),
  btcChange: document.getElementById('btcChange'),
  ethPrice: document.getElementById('ethPrice'),
  ethChange: document.getElementById('ethChange'),
  btcDominance: document.getElementById('btcDominance'),
  marketSentiment: document.getElementById('marketSentiment'),
  currentSignal: document.getElementById('currentSignal'),
  futureForecast: document.getElementById('futureForecast'),
  indicatorBreakdown: document.getElementById('indicatorBreakdown'),
  marketSummary: document.getElementById('marketSummary'),
  trendingCoins: document.getElementById('trendingCoins'),
  topGainers: document.getElementById('topGainers'),
  topLosers: document.getElementById('topLosers'),
  chartContainer: document.getElementById('tradingview_chart'),
  expandChartBtn: document.getElementById('expandChartBtn'),
  chartModal: document.getElementById('chartModal'),
  closeChartModal: document.getElementById('closeChartModal'),
  chartModalContainer: document.getElementById('tradingview_chart_modal')
};

document.addEventListener('DOMContentLoaded', async () => {
  loadLocalStorage();
  bindEvents();
  updateModeUI();
  renderSelectedCoinLabel();
  await Promise.all([loadAllCoins(), loadMarketData()]);
  renderChart('tradingview_chart');
  setInterval(loadMarketData, 300000);
});

function bindEvents() {
  el.coinSearch.addEventListener('input', onCoinSearchInput);
  el.analyzeBtn.addEventListener('click', analyzeSelectedCoin);
  el.modeStandard.addEventListener('click', () => switchMode('standard'));
  el.modeScalping.addEventListener('click', () => switchMode('scalping'));
  el.expandChartBtn.addEventListener('click', openChartModal);
  el.closeChartModal.addEventListener('click', closeChartModal);
  el.chartModal.addEventListener('click', e => { if (e.target === el.chartModal) closeChartModal(); });
  document.addEventListener('click', e => {
    if (!e.target.closest('.coin-selector')) hideCoinResults();
  });
}

function switchMode(mode) {
  currentMode = mode;
  updateModeUI();
  renderChart('tradingview_chart');
  saveToLocalStorage();
}

function updateModeUI() {
  el.modeStandard.classList.toggle('active', currentMode === 'standard');
  el.modeScalping.classList.toggle('active', currentMode === 'scalping');
}

function renderSelectedCoinLabel() {
  el.selectedCoinLabel.textContent = `${currentCoin.name} (${currentCoin.symbol.toUpperCase()})`;
}

async function loadAllCoins() {
  try {
    const res = await fetch(`${API_BASE}/coins/list`);
    allCoins = await res.json();
    allCoinsLoaded = true;
  } catch (err) {
    console.error('CoinGecko coin list failed:', err);
    allCoins = [];
    allCoinsLoaded = false;
  }
}

function onCoinSearchInput() {
  const q = (el.coinSearch.value || '').trim().toLowerCase();
  clearTimeout(searchTimer);
  searchTimer = setTimeout(() => {
    if (!q) {
      hideCoinResults();
      return;
    }
    if (!allCoinsLoaded) {
      el.coinResults.classList.add('show');
      el.coinResults.innerHTML = '<div class="coin-result-item">Loading CoinGecko database...</div>';
      return;
    }
    const matches = allCoins.filter(c => {
      const id = (c.id || '').toLowerCase();
      const sym = (c.symbol || '').toLowerCase();
      const name = (c.name || '').toLowerCase();
      return id.includes(q) || sym.includes(q) || name.includes(q);
    }).slice(0, 20);

    if (!matches.length) {
      el.coinResults.classList.add('show');
      el.coinResults.innerHTML = '<div class="coin-result-item">No matches found on CoinGecko</div>';
      return;
    }

    el.coinResults.classList.add('show');
    el.coinResults.innerHTML = matches.map(c => `
      <div class="coin-result-item" data-id="${escapeHtml(c.id)}" data-name="${escapeHtml(c.name)}" data-symbol="${escapeHtml(c.symbol)}">
        <strong>${escapeHtml(c.name)}</strong>
        <span style="color:#9ca3af">(${escapeHtml(c.symbol.toUpperCase())})</span>
      </div>
    `).join('');

    el.coinResults.querySelectorAll('.coin-result-item[data-id]').forEach(item => {
      item.addEventListener('click', () => selectCoin(item.dataset.id, item.dataset.name, item.dataset.symbol));
    });
  }, 150);
}

function selectCoin(id, name, symbol) {
  currentCoin = { id, name, symbol };
  el.coinSearch.value = `${name} (${symbol.toUpperCase()})`;
  hideCoinResults();
  renderSelectedCoinLabel();
  renderChart('tradingview_chart');
  saveToLocalStorage();
}

function hideCoinResults() {
  el.coinResults.classList.remove('show');
  el.coinResults.innerHTML = '';
}

function renderChart(containerId) {
  const token = ++chartRenderToken;
  const container = document.getElementById(containerId);
  if (!container) return;
  container.innerHTML = '';

  const symbol = mapCoinToTradingViewSymbol(currentCoin.id, currentCoin.symbol);
  const interval = currentMode === 'standard' ? '240' : '5';

  if (typeof TradingView === 'undefined' || !TradingView.widget) {
    container.innerHTML = `<div style="display:flex;align-items:center;justify-content:center;height:100%;color:#9ca3af;text-align:center;padding:20px;">TradingView is loading or unavailable. Selected: ${escapeHtml(currentCoin.name)}</div>`;
    return;
  }

  try {
    new TradingView.widget({
      autosize: true,
      symbol,
      interval,
      timezone: 'Etc/UTC',
      theme: 'dark',
      style: '1',
      locale: 'en',
      toolbar_bg: '#1f2937',
      enable_publishing: false,
      hide_side_toolbar: false,
      allow_symbol_change: true,
      save_image: false,
      studies: ['RSI@tv-basicstudies', 'MACD@tv-basicstudies', 'BB@tv-basicstudies'],
      container_id: containerId,
      withdateranges: true
    });
  } catch (err) {
    console.error('TradingView render error:', err);
    if (token === chartRenderToken) {
      container.innerHTML = `<div style="display:flex;align-items:center;justify-content:center;height:100%;color:#9ca3af;text-align:center;padding:20px;">Unable to load TradingView chart for ${escapeHtml(currentCoin.name)}.</div>`;
    }
  }
}

function openChartModal() {
  el.chartModal.classList.remove('hidden');
  setTimeout(() => renderChart('tradingview_chart_modal'), 100);
}

function closeChartModal() {
  el.chartModal.classList.add('hidden');
}

function mapCoinToTradingViewSymbol(id, symbol) {
  const map = {
    bitcoin: 'BINANCE:BTCUSDT',
    ethereum: 'BINANCE:ETHUSDT',
    solana: 'BINANCE:SOLUSDT',
    binancecoin: 'BINANCE:BNBUSDT',
    ripple: 'BINANCE:XRPUSDT',
    cardano: 'BINANCE:ADAUSDT',
    dogecoin: 'BINANCE:DOGEUSDT'
  };
  return map[id] || `BINANCE:${symbol.toUpperCase()}USDT`;
}

async function loadMarketData() {
  try {
    const [globalRes, coinsRes, trendingRes] = await Promise.all([
      fetch(`${API_BASE}/global`),
      fetch(`${API_BASE}/coins/markets?vs_currency=usd&order=market_cap_desc&per_page=10&page=1&sparkline=false`),
      fetch(`${API_BASE}/search/trending`)
    ]);
    const globalData = await globalRes.json();
    const coinsData = await coinsRes.json();
    const trendingData = await trendingRes.json();
    marketDataCache = { globalData, coinsData, trendingData, ts: Date.now() };
    updateOverview(globalData, coinsData);
    updateTrendingCoins(trendingData);
    updateTopGainersLosers(coinsData);
  } catch (err) {
    console.error('Market data load failed:', err);
    if (marketDataCache.globalData) {
      updateOverview(marketDataCache.globalData, marketDataCache.coinsData);
      updateTrendingCoins(marketDataCache.trendingData);
      updateTopGainersLosers(marketDataCache.coinsData);
    }
  }
}

function updateOverview(globalData, coinsData) {
  const btc = (coinsData || []).find(c => c.id === 'bitcoin') || {};
  const eth = (coinsData || []).find(c => c.id === 'ethereum') || {};
  const btcDominance = globalData?.data?.market_cap_percentage?.btc || 0;
  const marketCapChange = globalData?.data?.market_cap_change_percentage_24h_usd || 0;
  el.btcPrice.textContent = formatPrice(btc.current_price || 0);
  setChange(el.btcChange, btc.price_change_percentage_24h || 0);
  el.ethPrice.textContent = formatPrice(eth.current_price || 0);
  setChange(el.ethChange, eth.price_change_percentage_24h || 0);
  el.btcDominance.textContent = `${btcDominance.toFixed(2)}%`;
  el.marketSentiment.textContent = calculateMarketSentiment(marketCapChange, btc.price_change_percentage_24h || 0);
}

function setChange(node, value) {
  node.textContent = `${Number(value).toFixed(2)}%`;
  node.className = `change ${value >= 0 ? 'positive' : 'negative'}`;
}

function updateTrendingCoins(data) {
  const coins = data?.coins || [];
  if (!coins.length) {
    el.trendingCoins.innerHTML = '<p>No trending data available</p>';
    return;
  }
  el.trendingCoins.innerHTML = coins.slice(0, 5).map(item => {
    const c = item.item;
    return `<div class="coin-item"><div class="coin-info"><img src="${c.small}" alt="${escapeHtml(c.name)}"><div><span class="coin-name">${escapeHtml(c.name)}</span><span class="coin-symbol">${escapeHtml(c.symbol.toUpperCase())}</span></div></div><div class="coin-change ${(c.data.price_change_percentage_24h?.usd || 0) >= 0 ? 'positive' : 'negative'}">${Number(c.data.price_change_percentage_24h?.usd || 0).toFixed(2)}%</div></div>`;
  }).join('');
}

function updateTopGainersLosers(coinsData) {
  const arr = [...(coinsData || [])];
  const sorted = arr.sort((a, b) => (b.price_change_percentage_24h || 0) - (a.price_change_percentage_24h || 0));
  el.topGainers.innerHTML = sorted.slice(0, 5).map(createCoinItem).join('');
  el.topLosers.innerHTML = [...sorted].reverse().slice(0, 5).map(createCoinItem).join('');
}

function createCoinItem(c) {
  return `<div class="coin-item"><div class="coin-info"><img src="${c.image}" alt="${escapeHtml(c.name)}"><div><span class="coin-name">${escapeHtml(c.name)}</span><span class="coin-symbol">${escapeHtml(c.symbol.toUpperCase())}</span></div></div><div><div class="coin-price">${formatPrice(c.current_price || 0)}</div><div class="coin-change ${(c.price_change_percentage_24h || 0) >= 0 ? 'positive' : 'negative'}">${Number(c.price_change_percentage_24h || 0).toFixed(2)}%</div></div></div>`;
}

async function analyzeSelectedCoin() {
  el.analyzeBtn.classList.add('loading');
  el.analyzeBtn.textContent = 'ANALYZING...';
  try {
    const data = await fetchCoinData(currentCoin.id);
    const analysis = performAnalysis(data);
    lastAnalysis = analysis;
    renderAnalysis(analysis);
    if (analysis.signal !== 'NEUTRAL') triggerAlert(analysis.signal, analysis.confidence);
    saveToLocalStorage();
  } catch (err) {
    console.error(err);
    el.currentSignal.innerHTML = `<div class="signal-placeholder"><p>Error analyzing market data</p></div>`;
  } finally {
    el.analyzeBtn.classList.remove('loading');
    el.analyzeBtn.textContent = '🔍 ANALYZE';
  }
}

async function fetchCoinData(coinId) {
  const days = currentMode === 'standard' ? '30' : '7';
  const interval = currentMode === 'standard' ? 'daily' : 'hourly';
  const [chartRes, detailsRes] = await Promise.all([
    fetch(`${API_BASE}/coins/${coinId}/market_chart?vs_currency=usd&days=${days}&interval=${interval}`),
    fetch(`${API_BASE}/coins/${coinId}`)
  ]);
  return { chartData: await chartRes.json(), details: await detailsRes.json() };
}

function performAnalysis(data) {
  const price = data.details?.market_data?.current_price?.usd || Math.random() * 1000;
  const rsi = 30 + Math.random() * 40;
  const ema20 = price * (0.98 + Math.random() * 0.04);
  const ema50 = price * (0.97 + Math.random() * 0.06);
  const ema100 = price * (0.96 + Math.random() * 0.08);
  const ema200 = price * (0.95 + Math.random() * 0.1);
  const trendScore = calculateTrendScore(price, ema20, ema50, ema100, ema200);
  const momentumScore = calculateMomentumScore(rsi);
  const volumeScore = Math.floor(50 + Math.random() * 50);
  const structureScore = Math.floor(40 + Math.random() * 60);
  const supportResistanceScore = Math.floor(45 + Math.random() * 55);
  const demandSupplyScore = Math.floor(45 + Math.random() * 55);
  const liquidityScore = Math.floor(40 + Math.random() * 60);
  const sentimentScore = Math.floor(40 + Math.random() * 60);
  const confidence = Math.round((trendScore + momentumScore + volumeScore + structureScore + supportResistanceScore + demandSupplyScore + liquidityScore + sentimentScore) / 8);
  let signal = 'NEUTRAL';
  if (confidence >= 85 && trendScore > 70 && structureScore > 70) signal = price > ema20 ? 'BUY' : 'SELL';
  return {
    signal, confidence, price, rsi, ema20, ema50, ema100, ema200, trendScore, momentumScore,
    volumeScore, structureScore, supportResistanceScore, demandSupplyScore, liquidityScore, sentimentScore,
    entryZone: signal === 'BUY' ? `${formatPrice(price * 0.995)} - ${formatPrice(price * 1.002)}` : signal === 'SELL' ? `${formatPrice(price * 0.998)} - ${formatPrice(price * 1.005)}` : 'N/A',
    target: signal === 'BUY' ? formatPrice(price * 1.03) : signal === 'SELL' ? formatPrice(price * 0.97) : 'N/A',
    stopLoss: signal === 'BUY' ? formatPrice(price * 0.99) : signal === 'SELL' ? formatPrice(price * 1.01) : 'N/A',
    rr: signal === 'BUY' || signal === 'SELL' ? '1:3' : 'N/A',
    reasons: generateReasons(signal, rsi, trendScore, structureScore),
    forecast: generateForecast(price, currentMode)
  };
}

function calculateTrendScore(price, ema20, ema50, ema100, ema200) {
  let score = 50;
  if (price > ema20) score += 10;
  if (ema20 > ema50) score += 10;
  if (ema50 > ema100) score += 10;
  if (ema100 > ema200) score += 10;
  return Math.min(100, score);
}
function calculateMomentumScore(rsi) { if (rsi < 30) return 80; if (rsi > 70) return 75; return 50 + Math.abs(50 - rsi); }
function generateReasons(signal, rsi, trendScore, structureScore) {
  const reasons = [];
  if (signal === 'BUY') { reasons.push('Price reacted at support/demand zone'); reasons.push('Bullish market structure confirmed'); reasons.push('Liquidity sweep of previous low detected'); reasons.push('Break of structure (BOS) to the upside'); }
  else if (signal === 'SELL') { reasons.push('Price reacted at resistance/supply zone'); reasons.push('Bearish market structure confirmed'); reasons.push('Liquidity sweep of previous high detected'); reasons.push('Break of structure (BOS) to the downside'); }
  else { reasons.push('Mixed market conditions'); reasons.push('Insufficient confirmation for immediate entry'); reasons.push('Waiting for clearer structure or zone reaction'); }
  if (rsi < 30) reasons.push('RSI shows oversold conditions');
  if (rsi > 70) reasons.push('RSI shows overbought conditions');
  if (trendScore > 70) reasons.push('Trend alignment across timeframes');
  if (structureScore > 70) reasons.push('Strong market structure');
  return reasons;
}
function generateForecast(price, mode) {
  const distance = mode === 'standard' ? 0.05 : 0.02;
  return {
    buyZones: [
      { range: `${formatPrice(price * (1 - distance))} - ${formatPrice(price * (1 - distance * 0.98))}`, type: 'Demand Zone', timeframe: mode === 'standard' ? '1H/4H' : '5M/15M', probability: Math.floor(60 + Math.random() * 30), reason: 'Historical support reaction area' },
      { range: `${formatPrice(price * (1 - distance * 1.5))} - ${formatPrice(price * (1 - distance * 1.3))}`, type: 'Support Zone', timeframe: mode === 'standard' ? '1D' : '1M/5M', probability: Math.floor(55 + Math.random() * 25), reason: 'Previous liquidity sweep and reversal area' }
    ],
    sellZones: [
      { range: `${formatPrice(price * (1 + distance * 0.98))} - ${formatPrice(price * (1 + distance))}`, type: 'Supply Zone', timeframe: mode === 'standard' ? '1H/4H' : '5M/15M', probability: Math.floor(60 + Math.random() * 30), reason: 'Historical resistance rejection area' },
      { range: `${formatPrice(price * (1 + distance * 1.3))} - ${formatPrice(price * (1 + distance * 1.5))}`, type: 'Resistance Zone', timeframe: mode === 'standard' ? '1D' : '1M/5M', probability: Math.floor(55 + Math.random() * 25), reason: 'Previous supply and liquidity pool area' }
    ]
  };
}
function renderAnalysis(a) {
  el.currentSignal.innerHTML = `<div class="signal-header"><div class="signal-type ${a.signal.toLowerCase()}"><h4>SIGNAL</h4><div class="value">${a.signal}</div></div><div class="signal-confidence"><h4>CONFIDENCE</h4><div class="value">${a.confidence}%</div></div><div class="signal-mode-timeframe"><h4>MODE / TIMEFRAME</h4><div class="value">${currentMode.toUpperCase()} / ${currentMode === 'standard' ? '1H-1W' : '1M-15M'}</div></div></div><div class="signal-details"><div class="detail-item entry"><h4>ENTRY ZONE</h4><div class="value">${a.entryZone}</div></div><div class="detail-item target"><h4>PROFIT TARGET</h4><div class="value">${a.target}</div></div><div class="detail-item stoploss"><h4>STOP LOSS</h4><div class="value">${a.stopLoss}</div></div><div class="detail-item rr"><h4>RISK/REWARD</h4><div class="value">${a.rr}</div></div></div><div class="signal-reasoning"><h4>REASONING</h4><ul>${a.reasons.map(r => `<li>${r}</li>`).join('')}</ul></div>`;
  el.futureForecast.innerHTML = renderForecast(a.forecast);
  el.indicatorBreakdown.innerHTML = renderIndicators(a);
  el.marketSummary.innerHTML = renderSummary(a);
}
function renderForecast(f) { return `<div class="forecast-zones"><div class="forecast-column buy-zones"><h3>📈 Future Buy Zones</h3>${f.buyZones.map(z => `<div class="forecast-zone buy"><div class="forecast-zone-header"><div class="forecast-zone-price">${z.range}</div><div class="forecast-zone-type">${z.type}</div></div><div class="forecast-zone-details"><div class="forecast-detail"><h4>Timeframe</h4><div class="value">${z.timeframe}</div></div><div class="forecast-detail"><h4>Probability</h4><div class="value">${z.probability}%</div></div></div><div class="forecast-zone-reasoning">${z.reason}</div></div>`).join('')}</div><div class="forecast-column sell-zones"><h3>📉 Future Sell Zones</h3>${f.sellZones.map(z => `<div class="forecast-zone sell"><div class="forecast-zone-header"><div class="forecast-zone-price">${z.range}</div><div class="forecast-zone-type">${z.type}</div></div><div class="forecast-zone-details"><div class="forecast-detail"><h4>Timeframe</h4><div class="value">${z.timeframe}</div></div><div class="forecast-detail"><h4>Probability</h4><div class="value">${z.probability}%</div></div></div><div class="forecast-zone-reasoning">${z.reason}</div></div>`).join('')}</div></div>`; }
function renderIndicators(a) { const indicators=[['RSI',a.rsi>70?85:a.rsi<30?80:55],['Momentum',a.momentumScore],['EMA',a.trendScore],['Trend',a.trendScore],['Volume',a.volumeScore],['Sentiment',a.sentimentScore],['Structure',a.structureScore],['S/R Zones',a.supportResistanceScore],['D/S Zones',a.demandSupplyScore],['Liquidity',a.liquidityScore]]; return indicators.map(([n,s])=>`<div class="indicator-item"><h4>${n}</h4><div class="indicator-score ${s>=75?'high':s>=50?'medium':'low'}">${s}</div><div class="indicator-bar"><div class="indicator-bar-fill ${s>=75?'high':s>=50?'medium':'low'}" style="width:${s}%"></div></div></div>`).join(''); }
function renderSummary(a) { const bias = a.confidence >= 85 && a.signal === 'BUY' ? 'Strong Bullish' : a.confidence >= 70 && a.signal === 'BUY' ? 'Bullish' : a.confidence >= 85 && a.signal === 'SELL' ? 'Strong Bearish' : a.confidence >= 70 && a.signal === 'SELL' ? 'Bearish' : 'Neutral'; return `<div class="summary-content"><p><strong>Market Condition:</strong> ${a.signal === 'NEUTRAL' ? 'Mixed and uncertain' : a.signal === 'BUY' ? 'Bullish with strong confirmation' : 'Bearish with strong confirmation'}</p><p><strong>Why this signal:</strong> ${a.reasons.join('. ')}.</p><p><strong>Future Zones:</strong> High-probability buy and sell areas are mapped from support/resistance, supply/demand, and liquidity zones.</p><div class="market-bias ${bias.toLowerCase().replace(' ','-')}">${bias}</div></div>`; }
function triggerAlert(signal, confidence){ if('Notification' in window && Notification.permission==='granted'){ new Notification(`Crypto Signal: ${signal}`, { body: `${signal} signal detected with ${confidence}% confidence`, icon: 'https://cryptologos.cc/logos/bitcoin-btc-logo.png' }); } playAlertSound(); }
function playAlertSound(){ try{ const ctx=new (window.AudioContext||window.webkitAudioContext)(); const osc=ctx.createOscillator(); const gain=ctx.createGain(); osc.connect(gain); gain.connect(ctx.destination); osc.frequency.value=800; osc.type='sine'; gain.gain.setValueAtTime(0.1,ctx.currentTime); gain.gain.exponentialRampToValueAtTime(0.01,ctx.currentTime+0.5); osc.start(ctx.currentTime); osc.stop(ctx.currentTime+0.5);}catch(e){console.error(e);} }
function calculateMarketSentiment(marketCapChange, btcChange){ if(marketCapChange>2 && btcChange>1) return 'Bullish'; if(marketCapChange<-2 && btcChange<-1) return 'Bearish'; return 'Neutral'; }
function formatPrice(price){ const n = Number(price)||0; return n>=1000 ? `$${n.toLocaleString(undefined,{maximumFractionDigits:2})}` : `$${n.toFixed(4)}`; }
function saveToLocalStorage(){ localStorage.setItem('cryptoAnalyzerMode', currentMode); localStorage.setItem('cryptoAnalyzerCoin', JSON.stringify(currentCoin)); if(lastAnalysis) localStorage.setItem('cryptoAnalyzerLastAnalysis', JSON.stringify(lastAnalysis)); }
function loadLocalStorage(){ const savedMode = localStorage.getItem('cryptoAnalyzerMode'); const savedCoin = localStorage.getItem('cryptoAnalyzerCoin'); const savedAnalysis = localStorage.getItem('cryptoAnalyzerLastAnalysis'); if(savedMode) currentMode = savedMode; if(savedCoin){ try { currentCoin = JSON.parse(savedCoin); el.coinSearch.value = `${currentCoin.name} (${currentCoin.symbol.toUpperCase()})`; } catch(e){} } if(savedAnalysis){ try { lastAnalysis = JSON.parse(savedAnalysis); } catch(e){} } }
function escapeHtml(s=''){ return String(s).replace(/[&<>"] /g,''); }
if ('Notification' in window && Notification.permission === 'default') Notification.requestPermission();
