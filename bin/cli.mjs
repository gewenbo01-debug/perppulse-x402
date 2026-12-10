#!/usr/bin/env node
/**
 * PerpPulse x402 CLI & Local stdio MCP Server.
 * Usage:
 *   npx -y github:gewenbo01-debug/perppulse-x402 --stdio
 *   npx -y github:gewenbo01-debug/perppulse-x402 --scan BTC --size 25000
 *   npx -y github:gewenbo01-debug/perppulse-x402 --arb --min-oi 250000
 *   npx -y github:gewenbo01-debug/perppulse-x402 --account 0xdfc24b077bc1425ad1dea75bcb6f8158e10df303
 *   npx -y github:gewenbo01-debug/perppulse-x402 --portfolio 0xdfc24b077bc1425ad1dea75bcb6f8158e10df303 --window allTime
 */

import readline from "node:readline";
import { DEFAULT_PUBLIC_VAULT } from "../src/config.js";
import { handleMcpRequest } from "../src/mcp.js";
import { analyzeCoinMarket, auditAccountState, fetchPortfolioHistory, scanFundingArbitrage } from "../src/perpEngine.js";

function parseArgs(argv) {
  const out = { stdio: false, arb: false, account: "", portfolio: "", window: "all", coin: "BTC", size: 25000, side: "long", minOi: 250000, limit: 15 };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--stdio") out.stdio = true;
    else if (a === "--arb") out.arb = true;
    else if (a === "--account" && argv[i + 1]) out.account = argv[++i];
    else if (a === "--portfolio" && argv[i + 1]) out.portfolio = argv[++i];
    else if (a === "--window" && argv[i + 1]) out.window = argv[++i];
    else if (a === "--coin" && argv[i + 1]) out.coin = argv[++i];
    else if (a === "--scan" && argv[i + 1] && !argv[i + 1].startsWith("--")) out.coin = argv[++i];
    else if (a === "--size" && argv[i + 1]) out.size = Number(argv[++i]);
    else if (a === "--side" && argv[i + 1]) out.side = argv[++i];
    else if (a === "--min-oi" && argv[i + 1]) out.minOi = Number(argv[++i]);
    else if (a === "--limit" && argv[i + 1]) out.limit = Number(argv[++i]);
  }
  return out;
}

const args = parseArgs(process.argv.slice(2));

if (args.stdio) {
  const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
  rl.on("line", async (line) => {
    const trimmed = line.trim();
    if (!trimmed) return;
    try {
      const req = JSON.parse(trimmed);
      const res = await handleMcpRequest(req);
      process.stdout.write(`${JSON.stringify(res)}\n`);
    } catch (err) {
      process.stdout.write(
        `${JSON.stringify({ jsonrpc: "2.0", id: null, error: { code: -32700, message: err.message } })}\n`
      );
    }
  });
} else if (args.portfolio) {
  const out = await fetchPortfolioHistory({ address: args.portfolio || DEFAULT_PUBLIC_VAULT, window: args.window });
  if (!out.ok) {
    console.error(JSON.stringify(out, null, 2));
    process.exit(1);
  }
  console.log(JSON.stringify(out, null, 2));
} else if (args.account) {
  const out = await auditAccountState({ address: args.account || DEFAULT_PUBLIC_VAULT });
  if (!out.ok) {
    console.error(JSON.stringify(out, null, 2));
    process.exit(1);
  }
  console.log(JSON.stringify(out, null, 2));
} else if (args.arb) {
  const out = await scanFundingArbitrage({ minOiUsd: args.minOi, limit: args.limit });
  console.log(JSON.stringify(out, null, 2));
} else {
  const out = await analyzeCoinMarket({ coin: args.coin, tradeSizeUsd: args.size, side: args.side });
  if (!out.ok) {
    console.error(JSON.stringify(out, null, 2));
    process.exit(1);
  }
  console.log(JSON.stringify(out, null, 2));
}
