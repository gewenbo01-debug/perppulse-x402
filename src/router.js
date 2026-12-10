/**
 * Unified HTTP Router for PerpPulse x402 (Vercel Serverless + Node HTTP).
 * Supports GET, HEAD, POST, OPTIONS cleanly. Paid endpoints enforce 402-first + pre-settlement validation.
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { CANONICAL_URL, DEFAULT_PUBLIC_VAULT, GUIDE_SLUGS, PRICING, SERVICE_ID, SERVICE_VERSION } from "./config.js";
import {
  buildAgentCard,
  buildLlmsTxt,
  buildMcpDiscovery,
  buildOpenApiSpec,
  buildRobotsTxt,
  buildSitemapXml,
  buildX402Discovery,
} from "./discovery.js";
import { handleMcpRequest } from "./mcp.js";
import {
  analyzeCoinMarket,
  auditAccountState,
  fetchOpenOrders,
  fetchPortfolioHistory,
  fetchTradeFills,
  scanFundingArbitrage,
  validateAddressInput,
  validateCoinInput,
  validatePortfolioInput,
} from "./perpEngine.js";
import { renderBadgeSvg, renderGuidePage, renderHomePage, renderReportPage } from "./pages.js";
import {
  buildSampleKitZipBuffer,
  buildZipBuffer,
  getKitManifest,
  verifyOnChainStablecoinOrder,
  verifyOrderToken,
} from "./txVerifier.js";
import { buildPaymentRequiredBody, encodeBase64Json, extractPaymentHeader, verifyAndSettleX402 } from "./x402.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ICON_PATH = path.resolve(__dirname, "../public/icon.svg");
const OG_IMAGE_PATH = path.resolve(__dirname, "../public/og.png");

function corsHeaders(extra = {}) {
  return {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, HEAD, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, PAYMENT-SIGNATURE, X-PAYMENT, Authorization, Mcp-Session-Id",
    "Access-Control-Expose-Headers": "PAYMENT-REQUIRED, PAYMENT-RESPONSE, X-PAYMENT-RESPONSE",
    ...extra,
  };
}

function sendJson(res, status, data, extraHeaders = {}, isHead = false) {
  res.writeHead(status, corsHeaders({ "Content-Type": "application/json; charset=utf-8", ...extraHeaders }));
  res.end(isHead ? undefined : JSON.stringify(data, null, 2));
}

function sendText(res, status, text, contentType = "text/plain; charset=utf-8", isHead = false) {
  res.writeHead(status, corsHeaders({ "Content-Type": contentType }));
  res.end(isHead ? undefined : text);
}

async function readJsonBody(req) {
  if (req.body && typeof req.body === "object") return req.body;
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const raw = Buffer.concat(chunks).toString("utf8").trim();
  if (!raw) return {};
  return JSON.parse(raw);
}

function getBaseUrl(req) {
  const host = req.headers["x-forwarded-host"] || req.headers.host;
  if (!host) return CANONICAL_URL;
  const proto =
    req.headers["x-forwarded-proto"] ||
    (String(host).startsWith("127.0.0.1") || String(host).startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}

export async function routeRequest(req, res, deps = {}) {
  const rawMethod = String(req.method || "GET").toUpperCase();
  if (rawMethod === "OPTIONS") {
    res.writeHead(204, corsHeaders());
    return res.end();
  }
  const isHead = rawMethod === "HEAD";
  const method = isHead ? "GET" : rawMethod;

  const fetchFn = deps.fetchFn || fetch;
  const baseUrl = getBaseUrl(req);
  const urlObj = new URL(req.url || "/", baseUrl);
  const pathname = urlObj.pathname;
  const query = Object.fromEntries(urlObj.searchParams.entries());

  if (pathname === "/icon.svg" && method === "GET") {
    return sendText(res, 200, fs.readFileSync(ICON_PATH, "utf8"), "image/svg+xml; charset=utf-8", isHead);
  }

  if (pathname === "/og.png" && method === "GET" && fs.existsSync(OG_IMAGE_PATH)) {
    res.writeHead(200, corsHeaders({ "Content-Type": "image/png" }));
    return res.end(isHead ? undefined : fs.readFileSync(OG_IMAGE_PATH));
  }

  if (pathname === "/api/health" && method === "GET") {
    return sendJson(res, 200, { ok: true, service: SERVICE_ID, version: SERVICE_VERSION }, {}, isHead);
  }

  if ((pathname === "/.well-known/x402.json" || pathname === "/.well-known/x402" || pathname === "/api/x402/catalog") && method === "GET") {
    return sendJson(res, 200, buildX402Discovery(baseUrl), {}, isHead);
  }

  if (pathname === "/.well-known/mcp.json" && method === "GET") {
    return sendJson(res, 200, buildMcpDiscovery(baseUrl), {}, isHead);
  }

  if ((pathname === "/.well-known/agent-card.json" || pathname === "/.well-known/agent.json") && method === "GET") {
    return sendJson(res, 200, buildAgentCard(baseUrl), {}, isHead);
  }

  if (pathname === "/openapi.json" && method === "GET") {
    return sendJson(res, 200, buildOpenApiSpec(baseUrl), {}, isHead);
  }

  if (pathname === "/llms.txt" && method === "GET") {
    return sendText(res, 200, buildLlmsTxt(baseUrl), "text/plain; charset=utf-8", isHead);
  }

  if (pathname === "/robots.txt" && method === "GET") {
    return sendText(res, 200, buildRobotsTxt(baseUrl), "text/plain; charset=utf-8", isHead);
  }

  if (pathname === "/sitemap.xml" && method === "GET") {
    return sendText(res, 200, buildSitemapXml(baseUrl), "application/xml; charset=utf-8", isHead);
  }

  if (pathname === "/api/kit-manifest" && method === "GET") {
    return sendJson(res, 200, getKitManifest(), {}, isHead);
  }

  if (pathname === "/api/market-quick" && method === "GET") {
    const out = await analyzeCoinMarket(
      { coin: query.coin || "BTC", tradeSizeUsd: query.tradeSizeUsd ?? 25000, side: query.side || "long" },
      { fetchFn }
    );
    return sendJson(res, out.ok ? 200 : 400, out, {}, isHead);
  }

  if (pathname === "/api/sample-kit" && method === "GET") {
    const zip = buildSampleKitZipBuffer();
    res.writeHead(200, corsHeaders({
      "Content-Type": "application/zip",
      "Content-Disposition": 'attachment; filename="perppulse-sample-kit.zip"',
      "Content-Length": String(zip.length),
    }));
    return res.end(isHead ? undefined : zip);
  }

  if (pathname === "/api/sample/perp-state" && method === "GET") {
    const out = await auditAccountState(
      { address: query.address || DEFAULT_PUBLIC_VAULT },
      { fetchFn }
    );
    return sendJson(res, out.ok ? 200 : 400, out, {}, isHead);
  }

  if (pathname === "/api/sample/open-orders" && method === "GET") {
    const out = await fetchOpenOrders(
      { address: query.address || DEFAULT_PUBLIC_VAULT },
      { fetchFn }
    );
    return sendJson(res, out.ok ? 200 : 400, out, {}, isHead);
  }

  if (pathname === "/api/sample/trade-fills" && method === "GET") {
    const out = await fetchTradeFills(
      { address: query.address || DEFAULT_PUBLIC_VAULT, limit: query.limit ?? 25 },
      { fetchFn }
    );
    return sendJson(res, out.ok ? 200 : 400, out, {}, isHead);
  }

  if (pathname === "/api/sample/portfolio" && method === "GET") {
    const out = await fetchPortfolioHistory(
      { address: query.address || DEFAULT_PUBLIC_VAULT, window: query.window || "all" },
      { fetchFn }
    );
    return sendJson(res, out.ok ? 200 : 400, out, {}, isHead);
  }

  if ((pathname === "/api/sample/funding-arb" || pathname === "/api/arb-preview") && method === "GET") {
    const [market, arb] = await Promise.all([
      analyzeCoinMarket({ coin: query.coin || "BTC", tradeSizeUsd: query.tradeSizeUsd ?? 25000 }, { fetchFn }),
      scanFundingArbitrage({ minOiUsd: query.minOiUsd ?? 250000, limit: query.limit ?? 15 }, { fetchFn }),
    ]);
    return sendJson(res, 200, { ok: true, featuredMarket: market, fundingArbitrage: arb }, {}, isHead);
  }

  // Paid x402 address-based routes: /api/perp-state, /api/open-orders, /api/trade-fills ($0.005 Base USDC)
  const addressRoutes = {
    "/api/perp-state": {
      amountAtomic: PRICING.perpStateAtomic,
      description: "Live Hyperliquid perpetual account state, open orders, fills & liquidation-distance audit ($0.005 Base USDC).",
      run: (p) => auditAccountState({ address: p.address }, { fetchFn }),
    },
    "/api/open-orders": {
      amountAtomic: PRICING.openOrdersAtomic,
      description: "Hyperliquid account resting open limit orders with notional & distance-to-mid bps ($0.005 Base USDC).",
      run: (p) => fetchOpenOrders({ address: p.address }, { fetchFn }),
    },
    "/api/trade-fills": {
      amountAtomic: PRICING.tradeFillsAtomic,
      description: "Hyperliquid account recent trade fills, maker/taker ratio, fees & realized PnL ($0.005 Base USDC).",
      validate: (p) => validateAddressInput(p),
      run: (p) => fetchTradeFills({ address: p.address, limit: p.limit ?? 50 }, { fetchFn }),
    },
    "/api/portfolio": {
      amountAtomic: PRICING.portfolioAtomic,
      description: "Hyperliquid historical account value, PnL curve, max drawdown & volume across day/week/month/allTime ($0.005 Base USDC).",
      validate: (p) => validatePortfolioInput(p),
      run: (p) => fetchPortfolioHistory({ address: p.address, window: p.window || "all" }, { fetchFn }),
    },
  };

  if (addressRoutes[pathname] && (method === "GET" || method === "POST")) {
    const cfg = addressRoutes[pathname];
    let params = { ...query };
    if (method === "POST") {
      try {
        const body = await readJsonBody(req);
        params = { ...params, ...(body || {}) };
      } catch {
        // Defer invalid JSON until after 402 challenge
      }
    }

    const resourceUrl = `${baseUrl}${pathname}`;
    const payment = extractPaymentHeader(req.headers);
    if (!payment || payment.__malformed) {
      const challenge = buildPaymentRequiredBody({
        amountAtomic: cfg.amountAtomic,
        resourceUrl,
        description: cfg.description,
        routePath: pathname,
      });
      return sendJson(res, 402, challenge, { "PAYMENT-REQUIRED": encodeBase64Json(challenge) }, isHead);
    }

    const settlement = await verifyAndSettleX402({
      headers: req.headers,
      amountAtomic: cfg.amountAtomic,
      resourceUrl,
      description: cfg.description,
      routePath: pathname,
      preVerifyFn: async () => {
        const check = cfg.validate ? cfg.validate(params) : validateAddressInput(params);
        return check.ok ? { ok: true } : { ok: false, status: 400, error: check.error };
      },
      fetchFn,
    });

    if (!settlement.paid) {
      return sendJson(res, settlement.status, settlement.body, settlement.headers, isHead);
    }
    const result = await cfg.run(params);
    return sendJson(res, result.ok ? 200 : 400, result, settlement.headers, isHead);
  }

  // Paid x402 route #2: /api/funding-arb ($0.01 Base USDC)
  if (pathname === "/api/funding-arb" && (method === "GET" || method === "POST")) {
    let params = { ...query };
    if (method === "POST") {
      try {
        const body = await readJsonBody(req);
        params = { ...params, ...(body || {}) };
      } catch {
        // Defer invalid JSON until after 402 challenge
      }
    }

    const resourceUrl = `${baseUrl}/api/funding-arb`;
    const payment = extractPaymentHeader(req.headers);
    if (!payment || payment.__malformed) {
      const challenge = buildPaymentRequiredBody({
        amountAtomic: PRICING.fundingArbAtomic,
        resourceUrl,
        description: "235-market Hyperliquid funding arbitrage leaderboard & L2 orderbook slippage deep scan ($0.01 Base USDC).",
        routePath: "/api/funding-arb",
      });
      return sendJson(res, 402, challenge, { "PAYMENT-REQUIRED": encodeBase64Json(challenge) }, isHead);
    }

    const settlement = await verifyAndSettleX402({
      headers: req.headers,
      amountAtomic: PRICING.fundingArbAtomic,
      resourceUrl,
      description: "235-market Hyperliquid funding arbitrage leaderboard & L2 orderbook slippage deep scan ($0.01 Base USDC).",
      routePath: "/api/funding-arb",
      preVerifyFn: async () => {
        const check = validateCoinInput(params);
        return check.ok ? { ok: true } : { ok: false, status: 400, error: check.error };
      },
      fetchFn,
    });

    if (!settlement.paid) {
      return sendJson(res, settlement.status, settlement.body, settlement.headers, isHead);
    }
    const [market, arb] = await Promise.all([
      analyzeCoinMarket(
        { coin: params.coin || "BTC", tradeSizeUsd: params.tradeSizeUsd ?? 25000, side: params.side || "long" },
        { fetchFn }
      ),
      scanFundingArbitrage(
        { minOiUsd: params.minOiUsd ?? 250000, limit: params.limit ?? 20 },
        { fetchFn }
      ),
    ]);
    return sendJson(res, market.ok ? 200 : 400, { ok: market.ok, featuredMarket: market, fundingArbitrage: arb }, settlement.headers, isHead);
  }

  if (pathname === "/api/verify-tx" && method === "POST") {
    let body = {};
    try {
      body = await readJsonBody(req);
    } catch {
      return sendJson(res, 400, { ok: false, error: "Invalid JSON body" });
    }
    const result = await verifyOnChainStablecoinOrder(body, { fetchFn });
    return sendJson(res, result.ok ? 200 : 400, result);
  }

  if (pathname === "/api/download-kit" && method === "GET") {
    const claims = verifyOrderToken(query.token || "");
    if (!claims) {
      return sendJson(res, 403, { ok: false, error: "Invalid or missing license download token." }, {}, isHead);
    }
    const zip = buildZipBuffer();
    res.writeHead(200, corsHeaders({
      "Content-Type": "application/zip",
      "Content-Disposition": 'attachment; filename="perppulse-quant-kit-v1.0.zip"',
      "Content-Length": String(zip.length),
    }));
    return res.end(isHead ? undefined : zip);
  }

  if (pathname === "/mcp" && method === "POST") {
    let body;
    try {
      body = await readJsonBody(req);
    } catch {
      return sendJson(res, 400, { jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } });
    }
    const mcpRes = await handleMcpRequest(body, { fetchFn });
    return sendJson(res, 200, mcpRes);
  }

  if (pathname === "/mcp" && method === "GET") {
    return sendJson(res, 200, {
      ok: true,
      service: SERVICE_ID,
      transport: "streamable-http",
      endpoint: `${baseUrl}/mcp`,
      hint: "Send JSON-RPC 2.0 POST requests (initialize, tools/list, tools/call).",
    }, {}, isHead);
  }

  if (pathname === "/badge.svg" && method === "GET") {
    const audit = await analyzeCoinMarket({ coin: query.coin || "BTC" }, { fetchFn });
    return sendText(res, 200, renderBadgeSvg(audit), "image/svg+xml; charset=utf-8", isHead);
  }

  if (pathname === "/report" && method === "GET") {
    const audit = await analyzeCoinMarket(
      { coin: query.coin || "BTC", tradeSizeUsd: query.size || query.tradeSizeUsd || 25000 },
      { fetchFn }
    );
    return sendText(res, 200, renderReportPage(audit), "text/html; charset=utf-8", isHead);
  }

  if (pathname.startsWith("/guides/") && method === "GET") {
    const guideSlug = pathname.replace("/guides/", "").replace(/\/+$/, "");
    if (!GUIDE_SLUGS.includes(guideSlug)) {
      return sendText(res, 404, "Guide not found", "text/plain; charset=utf-8", isHead);
    }
    return sendText(res, 200, renderGuidePage(guideSlug), "text/html; charset=utf-8", isHead);
  }

  if (pathname === "/" && method === "GET") {
    if (isHead) return sendText(res, 200, "", "text/html; charset=utf-8", true);
    const [sampleMarket, arbScan, sampleAccount] = await Promise.all([
      analyzeCoinMarket({ coin: "BTC", tradeSizeUsd: 25000 }, { fetchFn }),
      scanFundingArbitrage({ minOiUsd: 250000, limit: 10 }, { fetchFn }),
      auditAccountState({ address: DEFAULT_PUBLIC_VAULT }, { fetchFn }),
    ]);
    return sendText(res, 200, renderHomePage({ sampleMarket, arbScan, sampleAccount }), "text/html; charset=utf-8", false);
  }

  return sendJson(res, 404, { ok: false, error: `Route not found: ${method} ${pathname}` }, {}, isHead);
}
