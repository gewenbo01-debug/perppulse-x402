/**
 * Hyperliquid Perpetuals Quant Engine (Zero-API-Key, Fixed Allowlisted Endpoint, Zero SSRF).
 * - 235+ perpetual markets funding rate arbitrage & cash-and-carry APR ranking
 * - L2 orderbook slippage simulation across $1k / $10k / $25k / $100k + custom notional
 * - Perp account clearinghouseState, openOrders, recent fills & liquidation-distance guard
 */

import { DEFAULT_PUBLIC_VAULT } from "./config.js";

const HYPERLIQUID_INFO_URL = "https://api.hyperliquid.xyz/info";
const ROUND_TRIP_TAKER_BPS = 9.0; // 4.5 bps * 2 Hyperliquid Tier-0 taker fee

const FALLBACK_META_CTXS = [
  {
    universe: [
      { name: "BTC", szDecimals: 5, maxLeverage: 40 },
      { name: "ETH", szDecimals: 4, maxLeverage: 25 },
      { name: "SOL", szDecimals: 2, maxLeverage: 20 },
      { name: "SAGA", szDecimals: 1, maxLeverage: 5 },
      { name: "WLFI", szDecimals: 0, maxLeverage: 5 },
    ],
  },
  [
    { funding: "0.0000125", openInterest: "18500", markPx: "98420.0", oraclePx: "98405.0", dayNtlVlm: "2850000000", midPx: "98419.5" },
    { funding: "0.0000150", openInterest: "162000", markPx: "3680.0", oraclePx: "3679.2", dayNtlVlm: "1420000000", midPx: "3679.8" },
    { funding: "0.0000210", openInterest: "2150000", markPx: "214.5", oraclePx: "214.4", dayNtlVlm: "680000000", midPx: "214.45" },
    { funding: "0.0004500", openInterest: "156000000", markPx: "0.01243", oraclePx: "0.01240", dayNtlVlm: "14500000", midPx: "0.01243" },
    { funding: "-0.0001915", openInterest: "749000000", markPx: "0.007175", oraclePx: "0.007188", dayNtlVlm: "28500000", midPx: "0.007175" },
  ],
];

const FALLBACK_L2_BOOK = {
  coin: "BTC",
  levels: [
    [
      { px: "98418.0", sz: "1.8", n: 4 },
      { px: "98412.0", sz: "3.5", n: 8 },
      { px: "98400.0", sz: "8.0", n: 15 },
    ],
    [
      { px: "98421.0", sz: "1.9", n: 5 },
      { px: "98428.0", sz: "4.2", n: 9 },
      { px: "98445.0", sz: "9.5", n: 18 },
    ],
  ],
};

function round(val, digits = 2) {
  const n = Number(val);
  if (!Number.isFinite(n)) return 0;
  return Number(n.toFixed(digits));
}

export function validateCoinInput(params = {}) {
  const coinRaw = params.coin === undefined || params.coin === "" ? "BTC" : String(params.coin).trim().toUpperCase();
  if (!/^[A-Z0-9-]{1,16}$/.test(coinRaw)) {
    return { ok: false, error: "Invalid coin symbol. Use uppercase ticker like BTC, ETH, SOL, HYPE." };
  }
  const size = params.tradeSizeUsd === undefined || params.tradeSizeUsd === "" ? 25000 : Number(params.tradeSizeUsd);
  if (!Number.isFinite(size) || size < 10 || size > 5_000_000) {
    return { ok: false, error: "tradeSizeUsd must be between 10 and 5,000,000." };
  }
  const side = String(params.side || "long").toLowerCase();
  if (side !== "long" && side !== "short") {
    return { ok: false, error: "side must be 'long' or 'short'." };
  }
  return { ok: true, coin: coinRaw, tradeSizeUsd: size, side };
}

export function validateAddressInput(params = {}) {
  const addr = String(params.address || "").trim();
  if (!/^0x[0-9a-fA-F]{40}$/.test(addr)) {
    return { ok: false, error: "Invalid EVM address. Provide 0x + 40 hex characters." };
  }
  return { ok: true, address: addr.toLowerCase() };
}

async function postInfo(body, fetchFn = fetch) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 6500);
  try {
    const res = await fetchFn(HYPERLIQUID_INFO_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json", "User-Agent": "PerpPulse-x402/1.0" },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    if (!res.ok) throw new Error(`Hyperliquid HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

export function simulateL2Slippage(levels, side, tradeSizeUsd) {
  const bids = Array.isArray(levels?.[0]) ? levels[0] : [];
  const asks = Array.isArray(levels?.[1]) ? levels[1] : [];
  const bestBid = bids.length ? Number(bids[0].px) : 0;
  const bestAsk = asks.length ? Number(asks[0].px) : 0;
  const mid = bestBid > 0 && bestAsk > 0 ? (bestBid + bestAsk) / 2 : bestBid || bestAsk || 0;
  const topSpreadBps = mid > 0 && bestAsk > 0 && bestBid > 0 ? ((bestAsk - bestBid) / mid) * 10000 : 0;

  const bookSide = side === "short" ? bids : asks;
  let remainingUsd = Number(tradeSizeUsd);
  let filledUsd = 0;
  let filledCoins = 0;

  for (const lvl of bookSide) {
    const px = Number(lvl.px);
    const sz = Number(lvl.sz);
    if (!Number.isFinite(px) || !Number.isFinite(sz) || px <= 0 || sz <= 0) continue;
    const lvlUsd = px * sz;
    const takeUsd = Math.min(remainingUsd, lvlUsd);
    filledUsd += takeUsd;
    filledCoins += takeUsd / px;
    remainingUsd -= takeUsd;
    if (remainingUsd <= 1e-6) break;
  }

  const vwapPx = filledCoins > 0 ? filledUsd / filledCoins : mid;
  const refPx = side === "short" ? bestBid || mid : bestAsk || mid;
  const slippageBps =
    refPx > 0 && vwapPx > 0
      ? Math.max(0, ((side === "short" ? refPx - vwapPx : vwapPx - refPx) / refPx) * 10000)
      : 0;
  const fillRatioPct = tradeSizeUsd > 0 ? (filledUsd / tradeSizeUsd) * 100 : 100;

  return {
    bestBid: round(bestBid, 6),
    bestAsk: round(bestAsk, 6),
    midPx: round(mid, 6),
    topSpreadBps: round(topSpreadBps, 2),
    vwapPx: round(vwapPx, 6),
    slippageBps: round(slippageBps, 2),
    fillableUsd: round(filledUsd, 2),
    fillRatioPct: round(fillRatioPct, 1),
  };
}

function normalizeMarketRows(metaAndCtxs) {
  const universe = Array.isArray(metaAndCtxs?.[0]?.universe) ? metaAndCtxs[0].universe : [];
  const ctxs = Array.isArray(metaAndCtxs?.[1]) ? metaAndCtxs[1] : [];
  const rows = [];
  for (let i = 0; i < Math.min(universe.length, ctxs.length); i++) {
    const u = universe[i] || {};
    const c = ctxs[i] || {};
    if (u.isDelisted) continue;
    const markPx = Number(c.markPx || 0);
    const oraclePx = Number(c.oraclePx || markPx);
    const oiCoins = Number(c.openInterest || 0);
    const openInterestUsd = oiCoins * markPx;
    const dayNtlVlmUsd = Number(c.dayNtlVlm || 0);
    const hourlyFunding = Number(c.funding || 0);
    const fundingAprPct = hourlyFunding * 24 * 365 * 100;
    const premiumBps = oraclePx > 0 ? ((markPx - oraclePx) / oraclePx) * 10000 : 0;
    const sevenDayGrossPct = Math.abs(fundingAprPct) * (7 / 365);
    const net7dYieldPct = sevenDayGrossPct - ROUND_TRIP_TAKER_BPS / 100;

    rows.push({
      coin: u.name,
      maxLeverage: Number(u.maxLeverage || 1),
      markPx: round(markPx, 6),
      oraclePx: round(oraclePx, 6),
      premiumBps: round(premiumBps, 2),
      hourlyFundingPct: round(hourlyFunding * 100, 5),
      fundingAprPct: round(fundingAprPct, 2),
      absFundingAprPct: round(Math.abs(fundingAprPct), 2),
      direction:
        hourlyFunding >= 0 ? "SHORT_PERP_LONG_SPOT" : "LONG_PERP_SHORT_SPOT",
      openInterestUsd: round(openInterestUsd, 0),
      dayNtlVlmUsd: round(dayNtlVlmUsd, 0),
      est7dNetCarryPct: round(net7dYieldPct, 3),
    });
  }
  return rows;
}

export async function analyzeCoinMarket(params = {}, { fetchFn = fetch } = {}) {
  const check = validateCoinInput(params);
  if (!check.ok) return { ok: false, error: check.error };
  const { coin, tradeSizeUsd, side } = check;

  let sourceMode = "hyperliquid_live";
  let metaCtxs;
  let book;

  try {
    [metaCtxs, book] = await Promise.all([
      postInfo({ type: "metaAndAssetCtxs" }, fetchFn),
      postInfo({ type: "l2Book", coin }, fetchFn),
    ]);
  } catch {
    sourceMode = "calibrated_fallback";
    metaCtxs = FALLBACK_META_CTXS;
    book = { ...FALLBACK_L2_BOOK, coin };
  }

  const rows = normalizeMarketRows(metaCtxs);
  const market = rows.find((r) => r.coin === coin) || rows[0];
  if (!market) {
    return { ok: false, error: `Market '${coin}' not found on Hyperliquid.` };
  }

  const levels = book?.levels || FALLBACK_L2_BOOK.levels;
  const targetSim = simulateL2Slippage(levels, side, tradeSizeUsd);
  const ladder = [1000, 10000, 25000, 100000].map((sz) => ({
    sizeUsd: sz,
    ...simulateL2Slippage(levels, side, sz),
  }));

  const hourlyFundingUsd = Math.abs(market.hourlyFundingPct / 100) * tradeSizeUsd;
  const est30dFundingUsd = hourlyFundingUsd * 24 * 30;
  const roundTripFeeUsd = (tradeSizeUsd * ROUND_TRIP_TAKER_BPS) / 10000;
  const breakEvenHours = hourlyFundingUsd > 0 ? round(roundTripFeeUsd / hourlyFundingUsd, 1) : null;

  let score = 100;
  if (targetSim.fillRatioPct < 99.5) score -= 35;
  score -= Math.min(35, targetSim.slippageBps * 1.4);
  score -= Math.min(15, targetSim.topSpreadBps * 0.8);
  if (market.openInterestUsd < 1_000_000) score -= 12;
  const executionScore = Math.max(10, Math.min(100, Math.round(score)));
  const grade = executionScore >= 85 ? "A" : executionScore >= 70 ? "B" : executionScore >= 50 ? "C" : "D";
  const verdict =
    targetSim.fillRatioPct < 98 || targetSim.slippageBps > 25
      ? "HIGH_SLIPPAGE_TRAP"
      : targetSim.slippageBps > 8
      ? "LIMIT_ONLY"
      : "EXECUTE";

  return {
    ok: true,
    sourceMode,
    timestamp: new Date().toISOString(),
    coin: market.coin,
    side,
    tradeSizeUsd,
    executionScore,
    grade,
    verdict,
    market,
    orderbook: targetSim,
    slippageLadder: ladder,
    carryEconomics: {
      strategy: market.direction,
      hourlyFundingUsd: round(hourlyFundingUsd, 3),
      est30dFundingYieldUsd: round(est30dFundingUsd, 2),
      roundTripTakerFeeUsd: round(roundTripFeeUsd, 2),
      breakEvenHours,
    },
  };
}

export async function scanFundingArbitrage(
  { minOiUsd = 250000, limit = 15 } = {},
  { fetchFn = fetch } = {}
) {
  const cleanLimit = Math.max(3, Math.min(40, Number(limit) || 15));
  const cleanMinOi = Math.max(0, Number(minOiUsd) || 250000);

  let sourceMode = "hyperliquid_live";
  let metaCtxs;
  try {
    metaCtxs = await postInfo({ type: "metaAndAssetCtxs" }, fetchFn);
  } catch {
    sourceMode = "calibrated_fallback";
    metaCtxs = FALLBACK_META_CTXS;
  }

  const allRows = normalizeMarketRows(metaCtxs);
  const liquid = allRows.filter((r) => r.openInterestUsd >= cleanMinOi);
  const pool = liquid.length ? liquid : allRows;

  const topPositiveCarry = [...pool]
    .filter((r) => r.fundingAprPct > 0)
    .sort((a, b) => b.fundingAprPct - a.fundingAprPct)
    .slice(0, cleanLimit);

  const topNegativeReverse = [...pool]
    .filter((r) => r.fundingAprPct < 0)
    .sort((a, b) => a.fundingAprPct - b.fundingAprPct)
    .slice(0, cleanLimit);

  const topByAbsApr = [...pool]
    .sort((a, b) => b.absFundingAprPct - a.absFundingAprPct)
    .slice(0, cleanLimit);

  const totalOpenInterestUsd = allRows.reduce((s, r) => s + r.openInterestUsd, 0);
  const total24hVolumeUsd = allRows.reduce((s, r) => s + r.dayNtlVlmUsd, 0);
  const avgFundingAprPct =
    pool.length > 0 ? pool.reduce((s, r) => s + r.fundingAprPct, 0) / pool.length : 0;

  return {
    ok: true,
    sourceMode,
    timestamp: new Date().toISOString(),
    totalMarketsScanned: allRows.length,
    filteredLiquidMarkets: pool.length,
    minOiUsd: cleanMinOi,
    marketBreadth: {
      totalOpenInterestUsd: round(totalOpenInterestUsd, 0),
      total24hVolumeUsd: round(total24hVolumeUsd, 0),
      avgFundingAprPct: round(avgFundingAprPct, 2),
      extremeFundingCount: pool.filter((r) => r.absFundingAprPct >= 50).length,
    },
    topByAbsApr,
    topPositiveCarry,
    topNegativeReverse,
  };
}

export async function auditAccountState(
  { address = DEFAULT_PUBLIC_VAULT } = {},
  { fetchFn = fetch } = {}
) {
  const check = validateAddressInput({ address });
  if (!check.ok) return { ok: false, error: check.error };
  const target = check.address;

  let sourceMode = "hyperliquid_live";
  let state;
  let openOrders;
  let fills;
  let metaCtxs;

  try {
    [state, openOrders, fills, metaCtxs] = await Promise.all([
      postInfo({ type: "clearinghouseState", user: target }, fetchFn),
      postInfo({ type: "openOrders", user: target }, fetchFn),
      postInfo({ type: "userFills", user: target }, fetchFn),
      postInfo({ type: "metaAndAssetCtxs" }, fetchFn),
    ]);
  } catch {
    sourceMode = "calibrated_fallback";
    state = {
      marginSummary: {
        accountValue: "100000.0",
        totalNtlPos: "0.0",
        totalRawUsd: "100000.0",
        totalMarginUsed: "0.0",
      },
      withdrawable: "100000.0",
      assetPositions: [],
    };
    openOrders = [];
    fills = [];
    metaCtxs = FALLBACK_META_CTXS;
  }

  const markMap = new Map();
  for (const row of normalizeMarketRows(metaCtxs)) {
    markMap.set(row.coin, row.markPx);
  }

  const margin = state?.marginSummary || {};
  const accountValueUsd = Number(margin.accountValue || 0);
  const totalNotionalUsd = Number(margin.totalNtlPos || 0);
  const totalMarginUsedUsd = Number(margin.totalMarginUsed || 0);
  const withdrawableUsd = Number(state?.withdrawable || 0);

  const positions = [];
  let minLiqDistancePct = null;
  let totalUnrealizedPnlUsd = 0;

  for (const item of state?.assetPositions || []) {
    const pos = item?.position || item;
    const szi = Number(pos?.szi || 0);
    if (!szi) continue;
    const coin = pos.coin;
    const entryPx = Number(pos.entryPx || 0);
    const markPx = markMap.get(coin) || entryPx;
    const liqPx = pos.liquidationPx ? Number(pos.liquidationPx) : null;
    const positionValueUsd = Number(pos.positionValue || Math.abs(szi) * markPx);
    const unrealizedPnlUsd = Number(pos.unrealizedPnl || 0);
    totalUnrealizedPnlUsd += unrealizedPnlUsd;

    const liqDistancePct =
      liqPx && markPx > 0 ? Math.abs((markPx - liqPx) / markPx) * 100 : null;
    if (liqDistancePct !== null) {
      minLiqDistancePct =
        minLiqDistancePct === null ? liqDistancePct : Math.min(minLiqDistancePct, liqDistancePct);
    }

    const riskLevel =
      liqDistancePct === null
        ? "SAFE"
        : liqDistancePct < 5
        ? "CRITICAL_LIQ_RISK"
        : liqDistancePct < 15
        ? "WATCH"
        : "SAFE";

    positions.push({
      coin,
      side: szi > 0 ? "LONG" : "SHORT",
      sizeCoins: szi,
      entryPx: round(entryPx, 6),
      markPx: round(markPx, 6),
      liquidationPx: liqPx ? round(liqPx, 6) : null,
      liquidationDistancePct: liqDistancePct !== null ? round(liqDistancePct, 2) : null,
      positionValueUsd: round(positionValueUsd, 2),
      unrealizedPnlUsd: round(unrealizedPnlUsd, 2),
      roePct: round(Number(pos.returnOnEquity || 0) * 100, 2),
      leverageValue: Number(pos.leverage?.value || 0),
      riskLevel,
    });
  }

  const marginUtilizationPct =
    accountValueUsd > 0 ? (totalMarginUsedUsd / accountValueUsd) * 100 : 0;
  const accountLeverage = accountValueUsd > 0 ? totalNotionalUsd / accountValueUsd : 0;

  let healthScore = 100;
  healthScore -= Math.min(45, marginUtilizationPct * 0.7);
  if (minLiqDistancePct !== null && minLiqDistancePct < 15) {
    healthScore -= Math.min(45, (15 - minLiqDistancePct) * 3.5);
  }
  healthScore = Math.max(5, Math.min(100, Math.round(healthScore)));

  const verdict =
    healthScore < 50 ? "CRITICAL_LIQ_RISK" : healthScore < 75 ? "ELEVATED_LEVERAGE" : "HEALTHY";

  const ordersArr = Array.isArray(openOrders) ? openOrders : [];
  const fillsArr = Array.isArray(fills) ? fills : [];

  return {
    ok: true,
    sourceMode,
    timestamp: new Date().toISOString(),
    address: target,
    accountValueUsd: round(accountValueUsd, 2),
    totalNotionalUsd: round(totalNotionalUsd, 2),
    accountLeverage: round(accountLeverage, 2),
    marginUtilizationPct: round(marginUtilizationPct, 2),
    withdrawableUsd: round(withdrawableUsd, 2),
    totalUnrealizedPnlUsd: round(totalUnrealizedPnlUsd, 2),
    minLiqDistancePct: minLiqDistancePct !== null ? round(minLiqDistancePct, 2) : null,
    healthScore,
    verdict,
    openOrderCount: ordersArr.length,
    openOrdersSample: ordersArr.slice(0, 10),
    recentFillCount: fillsArr.length,
    recentFillsSample: fillsArr.slice(0, 10),
    positions,
  };
}

/**
 * Audit resting open orders for any Hyperliquid address, enriched with distance to mid price.
 */
export async function fetchOpenOrders(
  { address = DEFAULT_PUBLIC_VAULT } = {},
  { fetchFn = fetch } = {}
) {
  const check = validateAddressInput({ address });
  if (!check.ok) return { ok: false, error: check.error };
  const target = check.address;

  let sourceMode = "hyperliquid_live";
  let openOrders;
  let metaCtxs;

  try {
    [openOrders, metaCtxs] = await Promise.all([
      postInfo({ type: "openOrders", user: target }, fetchFn),
      postInfo({ type: "metaAndAssetCtxs" }, fetchFn),
    ]);
  } catch {
    sourceMode = "calibrated_fallback";
    openOrders = [];
    metaCtxs = FALLBACK_META_CTXS;
  }

  const markMap = new Map();
  for (const row of normalizeMarketRows(metaCtxs)) {
    markMap.set(row.coin, row.markPx);
  }

  const ordersArr = Array.isArray(openOrders) ? openOrders : [];
  let totalRestingNotionalUsd = 0;
  let buyOrders = 0;
  let sellOrders = 0;

  const orders = ordersArr.slice(0, 100).map((o) => {
    const limitPx = Number(o.limitPx || o.px || 0);
    const sz = Math.abs(Number(o.sz || o.origSz || 0));
    const midPx = markMap.get(o.coin) || limitPx;
    const notionalUsd = limitPx * sz;
    totalRestingNotionalUsd += notionalUsd;
    const isBuy = String(o.side || "").toUpperCase() === "B" || String(o.side || "").toLowerCase() === "buy";
    if (isBuy) buyOrders += 1;
    else sellOrders += 1;
    const distanceToMidBps = midPx > 0 && limitPx > 0 ? ((limitPx - midPx) / midPx) * 10000 : 0;
    return {
      coin: o.coin || "UNKNOWN",
      oid: o.oid ?? null,
      side: isBuy ? "BUY" : "SELL",
      limitPx: round(limitPx, 6),
      midPx: round(midPx, 6),
      distanceToMidBps: round(distanceToMidBps, 2),
      sz: round(sz, 6),
      notionalUsd: round(notionalUsd, 2),
      reduceOnly: Boolean(o.reduceOnly),
      timestamp: o.timestamp ?? null,
    };
  });

  return {
    ok: true,
    sourceMode,
    timestamp: new Date().toISOString(),
    address: target,
    openOrderCount: ordersArr.length,
    returnedCount: orders.length,
    buyOrders,
    sellOrders,
    totalRestingNotionalUsd: round(totalRestingNotionalUsd, 2),
    orders,
  };
}

/**
 * Audit recent trade fills (up to 200) for any Hyperliquid address with realized PnL & fee stats.
 */
export async function fetchTradeFills(
  { address = DEFAULT_PUBLIC_VAULT, limit = 50 } = {},
  { fetchFn = fetch } = {}
) {
  const check = validateAddressInput({ address });
  if (!check.ok) return { ok: false, error: check.error };
  const target = check.address;
  const cleanLimit = Math.max(1, Math.min(200, Number(limit) || 50));

  let sourceMode = "hyperliquid_live";
  let fills;

  try {
    fills = await postInfo({ type: "userFills", user: target }, fetchFn);
  } catch {
    sourceMode = "calibrated_fallback";
    fills = [];
  }

  const fillsArr = Array.isArray(fills) ? fills : [];
  const sliced = fillsArr.slice(0, cleanLimit);

  let totalVolumeUsd = 0;
  let totalFeesUsd = 0;
  let totalClosedPnlUsd = 0;
  let makerCount = 0;
  const coins = new Set();

  const normalized = sliced.map((f) => {
    const px = Number(f.px || 0);
    const sz = Math.abs(Number(f.sz || 0));
    const notionalUsd = px * sz;
    const feeUsd = Number(f.fee || 0);
    const closedPnlUsd = Number(f.closedPnl || 0);
    const crossed = Boolean(f.crossed);
    if (!crossed) makerCount += 1;
    totalVolumeUsd += notionalUsd;
    totalFeesUsd += feeUsd;
    totalClosedPnlUsd += closedPnlUsd;
    if (f.coin) coins.add(f.coin);

    return {
      coin: f.coin || "UNKNOWN",
      side: String(f.side || "").toUpperCase() === "B" ? "BUY" : "SELL",
      dir: f.dir || null,
      px: round(px, 6),
      sz: round(sz, 6),
      notionalUsd: round(notionalUsd, 2),
      feeUsd: round(feeUsd, 4),
      closedPnlUsd: round(closedPnlUsd, 2),
      liquidity: crossed ? "TAKER" : "MAKER",
      time: f.time ?? null,
      hash: f.hash || null,
    };
  });

  const makerFillRatioPct =
    normalized.length > 0 ? round((makerCount / normalized.length) * 100, 1) : 0;

  return {
    ok: true,
    sourceMode,
    timestamp: new Date().toISOString(),
    address: target,
    totalAvailableFills: fillsArr.length,
    returnedCount: normalized.length,
    coinsTraded: Array.from(coins),
    totalVolumeUsd: round(totalVolumeUsd, 2),
    totalFeesUsd: round(totalFeesUsd, 4),
    totalClosedPnlUsd: round(totalClosedPnlUsd, 2),
    makerFillRatioPct,
    fills: normalized,
  };
}

export const PORTFOLIO_WINDOWS = [
  "all",
  "day",
  "week",
  "month",
  "allTime",
  "perpDay",
  "perpWeek",
  "perpMonth",
  "perpAllTime",
];

const FALLBACK_PORTFOLIO = [
  [
    "day",
    {
      accountValueHistory: [[1796850500000, "140000.0"], [1796937700000, "142500.0"]],
      pnlHistory: [[1796850500000, "0.0"], [1796937700000, "2500.0"]],
      vlm: "850000.0",
    },
  ],
  [
    "week",
    {
      accountValueHistory: [[1796330600000, "135000.0"], [1796937700000, "142500.0"]],
      pnlHistory: [[1796330600000, "0.0"], [1796937700000, "7500.0"]],
      vlm: "4200000.0",
    },
  ],
  [
    "allTime",
    {
      accountValueHistory: [[1714607900000, "50000.0"], [1796937700000, "142500.0"]],
      pnlHistory: [[1714607900000, "0.0"], [1796937700000, "92500.0"]],
      vlm: "64000000.0",
    },
  ],
];

export function validatePortfolioInput(params = {}) {
  const addrCheck = validateAddressInput(params);
  if (!addrCheck.ok) return addrCheck;
  const rawWin = params.window === undefined || params.window === "" ? "all" : String(params.window).trim();
  const matchedWin = PORTFOLIO_WINDOWS.find((w) => w.toLowerCase() === rawWin.toLowerCase());
  if (!matchedWin) {
    return {
      ok: false,
      error: `Invalid window '${rawWin}'. Allowed: ${PORTFOLIO_WINDOWS.join(", ")}.`,
    };
  }
  return { ok: true, address: addrCheck.address, window: matchedWin };
}

function downsampleIndices(len, maxPoints = 24) {
  if (len <= maxPoints) return Array.from({ length: len }, (_, i) => i);
  const idxs = new Set([0, len - 1]);
  for (let i = 1; i < maxPoints - 1; i++) {
    idxs.add(Math.round((i * (len - 1)) / (maxPoints - 1)));
  }
  return Array.from(idxs).sort((a, b) => a - b);
}

function summarizePortfolioWindow(windowName, payload = {}) {
  const avh = Array.isArray(payload.accountValueHistory) ? payload.accountValueHistory : [];
  const pnlh = Array.isArray(payload.pnlHistory) ? payload.pnlHistory : [];
  const pnlByTs = new Map(pnlh.map(([ts, v]) => [Number(ts), Number(v || 0)]));

  let peak = -Infinity;
  let trough = Infinity;
  let runningPeak = -Infinity;
  let maxDrawdownPct = 0;

  for (const [ts, valRaw] of avh) {
    const val = Number(valRaw || 0);
    if (!Number.isFinite(val)) continue;
    if (val > peak) peak = val;
    if (val < trough) trough = val;
    if (val > runningPeak) runningPeak = val;
    if (runningPeak > 0) {
      const dd = ((runningPeak - val) / runningPeak) * 100;
      if (dd > maxDrawdownPct) maxDrawdownPct = dd;
    }
    if (!pnlByTs.has(Number(ts))) pnlByTs.set(Number(ts), 0);
  }

  const startAccountValueUsd = avh.length ? Number(avh[0][1] || 0) : 0;
  const latestAccountValueUsd = avh.length ? Number(avh[avh.length - 1][1] || 0) : 0;
  const netPnlUsd = pnlh.length ? Number(pnlh[pnlh.length - 1][1] || 0) : 0;
  const roiPct = startAccountValueUsd > 0 ? round((netPnlUsd / startAccountValueUsd) * 100, 2) : null;
  const volumeUsd = Number(payload.vlm || 0);

  const sampledIndices = downsampleIndices(avh.length, 24);
  const sampledSeries = sampledIndices.map((idx) => {
    const [ts, valRaw] = avh[idx];
    const pnlVal = pnlh[idx] ? Number(pnlh[idx][1] || 0) : pnlByTs.get(Number(ts)) ?? 0;
    return {
      ts: Number(ts),
      accountValueUsd: round(Number(valRaw || 0), 2),
      pnlUsd: round(pnlVal, 2),
    };
  });

  return {
    window: windowName,
    pointsCount: avh.length,
    startTimestampMs: avh.length ? Number(avh[0][0]) : null,
    endTimestampMs: avh.length ? Number(avh[avh.length - 1][0]) : null,
    startAccountValueUsd: round(startAccountValueUsd, 2),
    latestAccountValueUsd: round(latestAccountValueUsd, 2),
    peakAccountValueUsd: peak === -Infinity ? 0 : round(peak, 2),
    troughAccountValueUsd: trough === Infinity ? 0 : round(trough, 2),
    maxDrawdownPct: round(maxDrawdownPct, 2),
    netPnlUsd: round(netPnlUsd, 2),
    roiPct,
    volumeUsd: round(volumeUsd, 2),
    sampledSeries,
  };
}

/**
 * Audit historical account value, PnL curve, max drawdown & volume across Hyperliquid timeframes.
 */
export async function fetchPortfolioHistory(
  { address = DEFAULT_PUBLIC_VAULT, window = "all" } = {},
  { fetchFn = fetch } = {}
) {
  const check = validatePortfolioInput({ address, window });
  if (!check.ok) return { ok: false, error: check.error };
  const target = check.address;

  let sourceMode = "hyperliquid_live";
  let rawEntries;

  try {
    rawEntries = await postInfo({ type: "portfolio", user: target }, fetchFn);
    if (!Array.isArray(rawEntries)) throw new Error("Unexpected Hyperliquid portfolio response");
  } catch {
    sourceMode = "calibrated_fallback";
    rawEntries = FALLBACK_PORTFOLIO;
  }

  const allWindows = {};
  for (const entry of rawEntries) {
    if (!Array.isArray(entry) || entry.length < 2) continue;
    const [winKey, winPayload] = entry;
    allWindows[String(winKey)] = summarizePortfolioWindow(String(winKey), winPayload || {});
  }

  const filteredWindows =
    check.window === "all"
      ? allWindows
      : allWindows[check.window]
        ? { [check.window]: allWindows[check.window] }
        : {};

  const currentAccountValueUsd =
    allWindows.allTime?.latestAccountValueUsd ??
    allWindows.day?.latestAccountValueUsd ??
    Object.values(allWindows)[0]?.latestAccountValueUsd ??
    0;

  return {
    ok: true,
    sourceMode,
    timestamp: new Date().toISOString(),
    address: target,
    requestedWindow: check.window,
    currentAccountValueUsd,
    dayPnlUsd: allWindows.day?.netPnlUsd ?? null,
    weekPnlUsd: allWindows.week?.netPnlUsd ?? null,
    monthPnlUsd: allWindows.month?.netPnlUsd ?? null,
    allTimePnlUsd: allWindows.allTime?.netPnlUsd ?? null,
    perpAllTimePnlUsd: allWindows.perpAllTime?.netPnlUsd ?? null,
    windowsCount: Object.keys(filteredWindows).length,
    windows: filteredWindows,
  };
}
