/**
 * Machine-readable discovery documents: x402, MCP, A2A Agent Card, OpenAPI, llms.txt, robots.txt & sitemap.xml.
 */

import {
  CANONICAL_URL,
  DEFAULT_PUBLIC_VAULT,
  GUIDE_SLUGS,
  PAY_TO_ADDRESS,
  PRICING,
  SERVICE_ID,
  SERVICE_NAME,
  SERVICE_VERSION,
} from "./config.js";
import { buildPaymentRequiredBody } from "./x402.js";

export function buildX402Discovery(baseUrl = CANONICAL_URL) {
  const paidStateChallenge = buildPaymentRequiredBody({
    amountAtomic: PRICING.perpStateAtomic,
    resourceUrl: `${baseUrl}/api/perp-state`,
    description:
      "Live Hyperliquid perpetual account state, open orders, fills & liquidation-distance audit ($0.005 Base USDC).",
    routePath: "/api/perp-state",
  });

  return {
    x402Version: 2,
    service: SERVICE_NAME,
    serviceId: SERVICE_ID,
    version: SERVICE_VERSION,
    payTo: PAY_TO_ADDRESS,
    network: "eip155:8453",
    resources: [
      `${baseUrl}/api/perp-state`,
      `${baseUrl}/api/open-orders`,
      `${baseUrl}/api/trade-fills`,
      `${baseUrl}/api/portfolio`,
      `${baseUrl}/api/funding-arb`,
      `${baseUrl}/api/market-quick`,
      `${baseUrl}/api/sample/funding-arb`,
      `${baseUrl}/api/sample/perp-state`,
      `${baseUrl}/api/sample/open-orders`,
      `${baseUrl}/api/sample/trade-fills`,
      `${baseUrl}/api/sample/portfolio`,
    ],
    sampleUrl: `${baseUrl}/api/sample/funding-arb?coin=BTC&tradeSizeUsd=25000`,
    accepts: paidStateChallenge.accepts,
    extensions: paidStateChallenge.extensions,
    mcp: `${baseUrl}/mcp`,
    agentCard: `${baseUrl}/.well-known/agent-card.json`,
    openapi: `${baseUrl}/openapi.json`,
    llms: `${baseUrl}/llms.txt`,
  };
}

export function buildMcpDiscovery(baseUrl = CANONICAL_URL) {
  return {
    $schema: "https://static.modelcontextprotocol.io/schemas/2025-12-11/server.schema.json",
    name: SERVICE_ID,
    title: SERVICE_NAME,
    version: SERVICE_VERSION,
    description:
      "Real-time Hyperliquid perpetual funding arbitrage, L2 orderbook slippage & whale liquidation-distance oracle.",
    url: baseUrl,
    remotes: [{ type: "streamable-http", url: `${baseUrl}/mcp` }],
  };
}

export function buildAgentCard(baseUrl = CANONICAL_URL) {
  return {
    name: SERVICE_NAME,
    description:
      "Autonomous Hyperliquid perpetual futures intelligence & funding arbitrage oracle. Computes 235-market cash-and-carry APRs, L2 orderbook slippage at custom notional, and real-time account liquidation distances.",
    url: `${baseUrl}/api/perp-state`,
    version: SERVICE_VERSION,
    provider: { organization: "Psyverse", url: "https://psyverse.fun" },
    documentationUrl: `${baseUrl}/llms.txt`,
    capabilities: { streaming: false, pushNotifications: false },
    defaultInputModes: ["application/json", "text/plain"],
    defaultOutputModes: ["application/json"],
    skills: [
      {
        id: "hyperliquid-perp-quant-oracle",
        name: "Hyperliquid Funding Arbitrage, L2 Slippage & Liquidation Audit",
        description:
          "Scan 235+ Hyperliquid perpetuals for annualized funding APRs, simulate L2 book slippage, and audit account margin & liquidation risk.",
        tags: ["hyperliquid", "funding-arbitrage", "liquidation", "l2-slippage", "base-usdc"],
        examples: [
          `address=${DEFAULT_PUBLIC_VAULT}`,
          "coin=BTC&tradeSizeUsd=25000&side=long",
        ],
      },
    ],
    payment: {
      protocol: "x402",
      priceUsd: PRICING.perpStateUsd,
      network: "eip155:8453",
      asset: "USDC",
      payTo: PAY_TO_ADDRESS,
    },
  };
}

export function buildOpenApiSpec(baseUrl = CANONICAL_URL) {
  return {
    openapi: "3.1.0",
    info: {
      title: `${SERVICE_NAME} API`,
      version: SERVICE_VERSION,
      description:
        "Zero-API-key Hyperliquid perp funding arbitrage, L2 orderbook slippage & account liquidation-distance oracle.",
      "x-guidance":
        "Use FREE GET /api/market-quick or /api/sample/perp-state first. Use PAID GET/POST /api/perp-state ($0.005), /api/open-orders ($0.005), /api/trade-fills ($0.005), /api/portfolio ($0.005), or /api/funding-arb ($0.01) via Base USDC x402.",
      contact: {
        name: "GeWenbo (gewenbo.eth)",
        url: "https://psyverse.fun/payment",
      },
    },
    servers: [{ url: baseUrl }],
    paths: {
      "/api/health": {
        get: { summary: "Health check", security: [], responses: { 200: { description: "Service healthy" } } },
      },
      "/api/market-quick": {
        get: {
          summary: "Free live Hyperliquid coin funding & L2 orderbook slippage check",
          security: [],
          parameters: [
            { name: "coin", in: "query", schema: { type: "string", default: "BTC" } },
            { name: "tradeSizeUsd", in: "query", schema: { type: "number", default: 25000 } },
            { name: "side", in: "query", schema: { type: "string", default: "long" } },
          ],
          responses: { 200: { description: "Live execution & funding metrics" } },
        },
      },
      "/api/sample/perp-state": {
        get: {
          summary: "Free sample Hyperliquid account perpetual state & liquidation risk",
          security: [],
          parameters: [{ name: "address", in: "query", schema: { type: "string", default: DEFAULT_PUBLIC_VAULT } }],
          responses: { 200: { description: "Account risk telemetry" } },
        },
      },
      "/api/sample/open-orders": {
        get: {
          summary: "Free sample Hyperliquid resting open orders with distance-to-mid bps",
          security: [],
          parameters: [{ name: "address", in: "query", schema: { type: "string", default: DEFAULT_PUBLIC_VAULT } }],
          responses: { 200: { description: "Resting limit orders snapshot" } },
        },
      },
      "/api/sample/trade-fills": {
        get: {
          summary: "Free sample Hyperliquid recent trade fills & realized PnL summary",
          security: [],
          parameters: [
            { name: "address", in: "query", schema: { type: "string", default: DEFAULT_PUBLIC_VAULT } },
            { name: "limit", in: "query", schema: { type: "number", default: 25 } },
          ],
          responses: { 200: { description: "Recent fills telemetry" } },
        },
      },
      "/api/sample/portfolio": {
        get: {
          summary: "Free sample Hyperliquid historical account value & PnL across day/week/month/allTime",
          security: [],
          parameters: [
            { name: "address", in: "query", schema: { type: "string", default: DEFAULT_PUBLIC_VAULT } },
            { name: "window", in: "query", schema: { type: "string", default: "all" } },
          ],
          responses: { 200: { description: "Historical equity & PnL curves" } },
        },
      },
      "/api/sample/funding-arb": {
        get: {
          summary: "Free sample 235-market Hyperliquid funding arbitrage leaderboard",
          security: [],
          responses: { 200: { description: "Top funding arbitrage pairs" } },
        },
      },
      "/api/open-orders": {
        get: {
          summary: "Paid ($0.005 Base USDC x402) Hyperliquid Account Resting Open Orders & Distance-to-Mid Audit",
          "x-payment-info": {
            protocols: [{ x402: { network: "eip155:8453", asset: "USDC" } }],
            price: { mode: "fixed", amount: "0.005", currency: "USD" },
          },
          parameters: [{ name: "address", in: "query", required: true, schema: { type: "string" } }],
          responses: {
            200: { description: "Resting open orders & notional breakdown" },
            402: { description: "x402 Payment Required ($0.005 Base USDC)" },
          },
        },
        post: {
          summary: "Paid ($0.005 Base USDC x402) Hyperliquid Account Resting Open Orders (POST)",
          "x-payment-info": {
            protocols: [{ x402: { network: "eip155:8453", asset: "USDC" } }],
            price: { mode: "fixed", amount: "0.005", currency: "USD" },
          },
          requestBody: {
            required: true,
            content: { "application/json": { schema: { type: "object", required: ["address"], properties: { address: { type: "string" } } } } },
          },
          responses: {
            200: { description: "Resting open orders & notional breakdown" },
            402: { description: "x402 Payment Required ($0.005 Base USDC)" },
          },
        },
      },
      "/api/trade-fills": {
        get: {
          summary: "Paid ($0.005 Base USDC x402) Hyperliquid Recent Trade Fills, Maker/Taker & Realized PnL Audit",
          "x-payment-info": {
            protocols: [{ x402: { network: "eip155:8453", asset: "USDC" } }],
            price: { mode: "fixed", amount: "0.005", currency: "USD" },
          },
          parameters: [
            { name: "address", in: "query", required: true, schema: { type: "string" } },
            { name: "limit", in: "query", schema: { type: "number", default: 50 } },
          ],
          responses: {
            200: { description: "Recent fills, fees & realized PnL dossier" },
            402: { description: "x402 Payment Required ($0.005 Base USDC)" },
          },
        },
        post: {
          summary: "Paid ($0.005 Base USDC x402) Hyperliquid Recent Trade Fills (POST)",
          "x-payment-info": {
            protocols: [{ x402: { network: "eip155:8453", asset: "USDC" } }],
            price: { mode: "fixed", amount: "0.005", currency: "USD" },
          },
          requestBody: {
            required: true,
            content: { "application/json": { schema: { type: "object", required: ["address"], properties: { address: { type: "string" }, limit: { type: "number", default: 50 } } } } },
          },
          responses: {
            200: { description: "Recent fills, fees & realized PnL dossier" },
            402: { description: "x402 Payment Required ($0.005 Base USDC)" },
          },
        },
      },
      "/api/portfolio": {
        get: {
          summary: "Paid ($0.005 Base USDC x402) Hyperliquid Historical Account Value, PnL & Max Drawdown Audit",
          "x-payment-info": {
            protocols: [{ x402: { network: "eip155:8453", asset: "USDC" } }],
            price: { mode: "fixed", amount: "0.005", currency: "USD" },
          },
          parameters: [
            { name: "address", in: "query", required: true, schema: { type: "string" } },
            { name: "window", in: "query", schema: { type: "string", default: "all" } },
          ],
          responses: {
            200: { description: "Historical equity, PnL, drawdown & volume dossier" },
            402: { description: "x402 Payment Required ($0.005 Base USDC)" },
          },
        },
        post: {
          summary: "Paid ($0.005 Base USDC x402) Hyperliquid Historical Portfolio & PnL Audit (POST)",
          "x-payment-info": {
            protocols: [{ x402: { network: "eip155:8453", asset: "USDC" } }],
            price: { mode: "fixed", amount: "0.005", currency: "USD" },
          },
          requestBody: {
            required: true,
            content: { "application/json": { schema: { type: "object", required: ["address"], properties: { address: { type: "string" }, window: { type: "string", default: "all" } } } } },
          },
          responses: {
            200: { description: "Historical equity, PnL, drawdown & volume dossier" },
            402: { description: "x402 Payment Required ($0.005 Base USDC)" },
          },
        },
      },
      "/api/perp-state": {
        get: {
          summary: "Paid ($0.005 Base USDC x402) Hyperliquid Account State, Open Orders, Fills & Liquidation Distance",
          "x-payment-info": {
            protocols: [{ x402: { network: "eip155:8453", asset: "USDC" } }],
            price: { mode: "fixed", amount: "0.005", currency: "USD" },
          },
          parameters: [{ name: "address", in: "query", required: true, schema: { type: "string" } }],
          responses: {
            200: { description: "Full account perpetuals risk dossier" },
            402: { description: "x402 Payment Required ($0.005 Base USDC)" },
          },
        },
        post: {
          summary: "Paid ($0.005 Base USDC x402) Hyperliquid Account State (POST)",
          "x-payment-info": {
            protocols: [{ x402: { network: "eip155:8453", asset: "USDC" } }],
            price: { mode: "fixed", amount: "0.005", currency: "USD" },
          },
          requestBody: {
            required: true,
            content: { "application/json": { schema: { type: "object", required: ["address"], properties: { address: { type: "string" } } } } },
          },
          responses: {
            200: { description: "Full account perpetuals risk dossier" },
            402: { description: "x402 Payment Required ($0.005 Base USDC)" },
          },
        },
      },
      "/api/funding-arb": {
        get: {
          summary: "Paid ($0.01 Base USDC x402) 235-Market Funding Rate Arbitrage & L2 Book Slippage Deep Scan",
          "x-payment-info": {
            protocols: [{ x402: { network: "eip155:8453", asset: "USDC" } }],
            price: { mode: "fixed", amount: "0.01", currency: "USD" },
          },
          parameters: [
            { name: "coin", in: "query", schema: { type: "string", default: "BTC" } },
            { name: "tradeSizeUsd", in: "query", schema: { type: "number", default: 25000 } },
            { name: "minOiUsd", in: "query", schema: { type: "number", default: 250000 } },
          ],
          responses: {
            200: { description: "Ranked funding carry pairs + L2 slippage breakdown" },
            402: { description: "x402 Payment Required ($0.01 Base USDC)" },
          },
        },
        post: {
          summary: "Paid ($0.01 Base USDC x402) 235-Market Funding Arbitrage Scan (POST)",
          "x-payment-info": {
            protocols: [{ x402: { network: "eip155:8453", asset: "USDC" } }],
            price: { mode: "fixed", amount: "0.01", currency: "USD" },
          },
          requestBody: {
            required: false,
            content: { "application/json": { schema: { type: "object", properties: { coin: { type: "string", default: "BTC" }, tradeSizeUsd: { type: "number", default: 25000 }, minOiUsd: { type: "number", default: 250000 } } } } },
          },
          responses: {
            200: { description: "Ranked funding carry pairs + L2 slippage breakdown" },
            402: { description: "x402 Payment Required ($0.01 Base USDC)" },
          },
        },
      },
    },
  };
}

export function buildLlmsTxt(baseUrl = CANONICAL_URL) {
  return `# ${SERVICE_NAME}
> Real-time Hyperliquid perpetual funding arbitrage, L2 orderbook slippage & account liquidation-distance oracle.

## Endpoints
- Free coin & L2 slippage check: GET ${baseUrl}/api/market-quick?coin=BTC&tradeSizeUsd=25000&side=long
- Free sample account state: GET ${baseUrl}/api/sample/perp-state?address=${DEFAULT_PUBLIC_VAULT}
- Free sample open orders: GET ${baseUrl}/api/sample/open-orders?address=${DEFAULT_PUBLIC_VAULT}
- Free sample trade fills: GET ${baseUrl}/api/sample/trade-fills?address=${DEFAULT_PUBLIC_VAULT}&limit=25
- Free sample portfolio PnL history: GET ${baseUrl}/api/sample/portfolio?address=${DEFAULT_PUBLIC_VAULT}&window=all
- Free sample guard ZIP: GET ${baseUrl}/api/sample-kit
- Free sample funding arb scan: GET ${baseUrl}/api/sample/funding-arb
- Paid x402 account state ($0.005 Base USDC): GET/POST ${baseUrl}/api/perp-state?address=0x...
- Paid x402 resting open orders ($0.005 Base USDC): GET/POST ${baseUrl}/api/open-orders?address=0x...
- Paid x402 recent trade fills ($0.005 Base USDC): GET/POST ${baseUrl}/api/trade-fills?address=0x...&limit=50
- Paid x402 portfolio equity & PnL history ($0.005 Base USDC): GET/POST ${baseUrl}/api/portfolio?address=0x...&window=all
- Paid x402 235-market funding arb & slippage ($0.01 Base USDC): GET/POST ${baseUrl}/api/funding-arb?coin=BTC&tradeSizeUsd=25000
- Remote Streamable HTTP MCP: ${baseUrl}/mcp
- Local stdio MCP / CLI: npx -y github:gewenbo01-debug/perppulse-x402 --stdio
- $29 Quant & Funding-Arb Bot Kit ZIP: ${baseUrl}/#checkout

## Payout Wallet
- Base / EVM USDC & USDT: ${PAY_TO_ADDRESS} (gewenbo.eth)
`;
}

export function buildRobotsTxt(baseUrl = CANONICAL_URL) {
  return `User-agent: *
Allow: /

Sitemap: ${baseUrl}/sitemap.xml
`;
}

export function buildSitemapXml(baseUrl = CANONICAL_URL) {
  const urls = [
    `${baseUrl}/`,
    `${baseUrl}/report`,
    ...GUIDE_SLUGS.map((s) => `${baseUrl}/guides/${s}`),
  ];
  const entries = urls.map((u) => `  <url><loc>${u}</loc><changefreq>daily</changefreq></url>`).join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${entries}
</urlset>
`;
}
