/**
 * Streamable HTTP + stdio MCP Server for PerpPulse x402 (7 read-only annotated tools).
 */

import { DEFAULT_PUBLIC_VAULT, SERVICE_ID, SERVICE_NAME, SERVICE_VERSION } from "./config.js";
import { analyzeCoinMarket, auditAccountState, fetchOpenOrders, fetchPortfolioHistory, fetchTradeFills, scanFundingArbitrage } from "./perpEngine.js";

const READONLY_ANNOTATIONS = {
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: true,
};

export const MCP_TOOLS = [
  {
    name: "audit_hyperliquid_perp",
    description:
      "Audit a Hyperliquid perpetual market (BTC, ETH, SOL, HYPE, etc.) using live mark/oracle prices, annualized funding APR, break-even taker-fee hours, and L2 orderbook slippage at custom USD size.",
    annotations: READONLY_ANNOTATIONS,
    inputSchema: {
      type: "object",
      additionalProperties: false,
      properties: {
        coin: { type: "string", description: "Perp ticker symbol e.g. BTC, ETH, SOL, HYPE (default BTC)." },
        tradeSizeUsd: { type: "number", description: "Target order size in USD (10 to 5000000, default 25000)." },
        side: { type: "string", description: "Order side: long or short (default long)." },
      },
    },
  },
  {
    name: "scan_funding_arbitrage",
    description:
      "Scan 235+ live Hyperliquid perpetual markets to rank the highest positive cash-and-carry and negative reverse-funding APR opportunities filtered by minimum Open Interest.",
    annotations: READONLY_ANNOTATIONS,
    inputSchema: {
      type: "object",
      additionalProperties: false,
      properties: {
        minOiUsd: { type: "number", description: "Minimum Open Interest filter in USD (default 250000)." },
        limit: { type: "number", description: "Number of top ranked pairs to return (3 to 40, default 15)." },
      },
    },
  },
  {
    name: "audit_perp_account_risk",
    description:
      "Audit any Hyperliquid EVM wallet address for clearinghouse equity, margin utilization, open orders, recent fills, and per-position liquidation distance percentage.",
    annotations: READONLY_ANNOTATIONS,
    inputSchema: {
      type: "object",
      additionalProperties: false,
      properties: {
        address: {
          type: "string",
          description: `Hyperliquid EVM wallet address 0x + 40 hex chars (default ${DEFAULT_PUBLIC_VAULT}).`,
        },
      },
    },
  },
  {
    name: "simulate_l2_book_slippage",
    description:
      "Simulate multi-tier ($1k / $10k / $25k / $100k + custom) VWAP execution price and basis-point slippage directly on Hyperliquid's live L2 orderbook.",
    annotations: READONLY_ANNOTATIONS,
    inputSchema: {
      type: "object",
      additionalProperties: false,
      required: ["coin"],
      properties: {
        coin: { type: "string", description: "Hyperliquid perp ticker symbol (e.g. BTC, ETH, SOL)." },
        tradeSizeUsd: { type: "number", description: "Custom clip notional in USD (default 25000)." },
        side: { type: "string", description: "long or short (default long)." },
      },
    },
  },
  {
    name: "audit_hyperliquid_open_orders",
    description:
      "List resting open limit orders for any Hyperliquid EVM wallet address with order notional USD, buy/sell breakdown, and basis-point distance to current mid price.",
    annotations: READONLY_ANNOTATIONS,
    inputSchema: {
      type: "object",
      additionalProperties: false,
      properties: {
        address: {
          type: "string",
          description: `Hyperliquid EVM wallet address 0x + 40 hex chars (default ${DEFAULT_PUBLIC_VAULT}).`,
        },
      },
    },
  },
  {
    name: "audit_hyperliquid_trade_fills",
    description:
      "Audit recent Hyperliquid trade fills (up to 200) for any EVM wallet address with realized closed PnL, fees paid, volume, and maker vs taker fill ratio.",
    annotations: READONLY_ANNOTATIONS,
    inputSchema: {
      type: "object",
      additionalProperties: false,
      properties: {
        address: {
          type: "string",
          description: `Hyperliquid EVM wallet address 0x + 40 hex chars (default ${DEFAULT_PUBLIC_VAULT}).`,
        },
        limit: {
          type: "number",
          description: "Maximum fills to inspect (1 to 200, default 50).",
        },
      },
    },
  },
  {
    name: "audit_hyperliquid_portfolio",
    description:
      "Audit historical Hyperliquid account value, cumulative PnL, max drawdown %, ROI % and volume across day, week, month, allTime and perp-only windows.",
    annotations: READONLY_ANNOTATIONS,
    inputSchema: {
      type: "object",
      additionalProperties: false,
      properties: {
        address: {
          type: "string",
          description: `Hyperliquid EVM wallet address 0x + 40 hex chars (default ${DEFAULT_PUBLIC_VAULT}).`,
        },
        window: {
          type: "string",
          description: "Timeframe filter: all, day, week, month, allTime, perpDay, perpWeek, perpMonth, perpAllTime (default all).",
        },
      },
    },
  },
];

export async function handleMcpRequest(body, deps = {}) {
  if (!body || typeof body !== "object") {
    return { jsonrpc: "2.0", id: null, error: { code: -32600, message: "Invalid JSON-RPC request" } };
  }

  const { id = null, method, params = {} } = body;
  const fetchFn = deps.fetchFn || fetch;

  if (method === "initialize") {
    return {
      jsonrpc: "2.0",
      id,
      result: {
        protocolVersion: "2025-03-26",
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: SERVICE_NAME, title: SERVICE_ID, version: SERVICE_VERSION },
      },
    };
  }

  if (method === "notifications/initialized" || method === "ping") {
    return { jsonrpc: "2.0", id, result: {} };
  }

  if (method === "tools/list") {
    return { jsonrpc: "2.0", id, result: { tools: MCP_TOOLS } };
  }

  if (method === "tools/call") {
    const toolName = params?.name;
    const args = params?.arguments || {};

    try {
      let payload;
      if (toolName === "audit_hyperliquid_perp" || toolName === "simulate_l2_book_slippage") {
        payload = await analyzeCoinMarket(
          { coin: args.coin || "BTC", tradeSizeUsd: args.tradeSizeUsd ?? 25000, side: args.side || "long" },
          { fetchFn }
        );
      } else if (toolName === "scan_funding_arbitrage") {
        payload = await scanFundingArbitrage(
          { minOiUsd: args.minOiUsd ?? 250000, limit: args.limit ?? 15 },
          { fetchFn }
        );
      } else if (toolName === "audit_perp_account_risk") {
        payload = await auditAccountState(
          { address: args.address || DEFAULT_PUBLIC_VAULT },
          { fetchFn }
        );
      } else if (toolName === "audit_hyperliquid_open_orders") {
        payload = await fetchOpenOrders(
          { address: args.address || DEFAULT_PUBLIC_VAULT },
          { fetchFn }
        );
      } else if (toolName === "audit_hyperliquid_trade_fills") {
        payload = await fetchTradeFills(
          { address: args.address || DEFAULT_PUBLIC_VAULT, limit: args.limit ?? 50 },
          { fetchFn }
        );
      } else if (toolName === "audit_hyperliquid_portfolio") {
        payload = await fetchPortfolioHistory(
          { address: args.address || DEFAULT_PUBLIC_VAULT, window: args.window || "all" },
          { fetchFn }
        );
      } else {
        return { jsonrpc: "2.0", id, error: { code: -32601, message: `Unknown tool: ${toolName}` } };
      }

      if (payload && payload.ok === false) {
        return {
          jsonrpc: "2.0",
          id,
          result: { isError: true, content: [{ type: "text", text: JSON.stringify(payload) }] },
        };
      }

      return {
        jsonrpc: "2.0",
        id,
        result: { content: [{ type: "text", text: JSON.stringify(payload, null, 2) }] },
      };
    } catch (err) {
      return {
        jsonrpc: "2.0",
        id,
        result: { isError: true, content: [{ type: "text", text: err?.message || "Tool execution failed" }] },
      };
    }
  }

  return { jsonrpc: "2.0", id, error: { code: -32601, message: `Method not found: ${method}` } };
}
