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
      `${baseUrl}/api/funding-arb`,
      `${baseUrl}/api/market-quick`,
      `${baseUrl}/api/sample/funding-arb`,
      `${baseUrl}/api/sample/perp-state`,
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
    },
    servers: [{ url: baseUrl }],
    paths: {
      "/api/health": {
        get: { summary: "Health check", responses: { 200: { description: "Service healthy" } } },
      },
      "/api/market-quick": {
        get: {
          summary: "Free live Hyperliquid coin funding & L2 orderbook slippage check",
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
          parameters: [{ name: "address", in: "query", schema: { type: "string", default: DEFAULT_PUBLIC_VAULT } }],
          responses: { 200: { description: "Account risk telemetry" } },
        },
      },
      "/api/sample/funding-arb": {
        get: {
          summary: "Free sample 235-market Hyperliquid funding arbitrage leaderboard",
          responses: { 200: { description: "Top funding arbitrage pairs" } },
        },
      },
      "/api/perp-state": {
        get: {
          summary: "Paid ($0.005 Base USDC x402) Hyperliquid Account State, Open Orders, Fills & Liquidation Distance",
          parameters: [{ name: "address", in: "query", required: true, schema: { type: "string" } }],
          responses: {
            200: { description: "Full account perpetuals risk dossier" },
            402: { description: "x402 Payment Required ($0.005 Base USDC)" },
          },
        },
        post: {
          summary: "Paid ($0.005 Base USDC x402) Hyperliquid Account State (POST)",
          responses: {
            200: { description: "Full account perpetuals risk dossier" },
            402: { description: "x402 Payment Required ($0.005 Base USDC)" },
          },
        },
      },
      "/api/funding-arb": {
        get: {
          summary: "Paid ($0.01 Base USDC x402) 235-Market Funding Rate Arbitrage & L2 Book Slippage Deep Scan",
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
- Free sample funding arb scan: GET ${baseUrl}/api/sample/funding-arb
- Paid x402 account state ($0.005 Base USDC): GET/POST ${baseUrl}/api/perp-state?address=0x...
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
