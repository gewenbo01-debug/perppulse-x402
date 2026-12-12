import assert from "node:assert/strict";
import http from "node:http";
import { execFileSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { analyzeCoinMarket, auditAccountState, fetchOpenOrders, fetchPortfolioHistory, fetchTradeFills, scanFundingArbitrage, simulateL2Slippage } from "../src/perpEngine.js";
import { buildSampleKitZipBuffer, buildZipBuffer, evaluateReceiptLogs, getKitManifest, verifyOrderToken } from "../src/txVerifier.js";
import { routeRequest } from "../src/router.js";
import { BASE_USDC_ADDRESS, EVM_PAYMENT_CHAINS, PAY_TO_ADDRESS } from "../src/config.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");

function createMockHyperliquidFetch() {
  return async (url, opts = {}) => {
    if (String(url).includes("api.hyperliquid.xyz/info")) {
      const body = JSON.parse(opts.body || "{}");
      if (body.type === "metaAndAssetCtxs") {
        return new Response(
          JSON.stringify([
            {
              universe: [
                { name: "BTC", szDecimals: 5, maxLeverage: 40 },
                { name: "SAGA", szDecimals: 1, maxLeverage: 5 },
                { name: "WLFI", szDecimals: 0, maxLeverage: 5 },
              ],
            },
            [
              { funding: "0.0000125", openInterest: "18500", markPx: "98420.0", oraclePx: "98405.0", dayNtlVlm: "2850000000" },
              { funding: "0.0004500", openInterest: "156000000", markPx: "0.01243", oraclePx: "0.01240", dayNtlVlm: "14500000" },
              { funding: "-0.0001915", openInterest: "749000000", markPx: "0.007175", oraclePx: "0.007188", dayNtlVlm: "28500000" },
            ],
          ]),
          { status: 200 }
        );
      }
      if (body.type === "l2Book") {
        return new Response(
          JSON.stringify({
            coin: body.coin || "BTC",
            levels: [
              [
                { px: "98418.0", sz: "1.8", n: 4 },
                { px: "98412.0", sz: "3.5", n: 8 },
              ],
              [
                { px: "98421.0", sz: "1.9", n: 5 },
                { px: "98428.0", sz: "4.2", n: 9 },
              ],
            ],
          }),
          { status: 200 }
        );
      }
      if (body.type === "clearinghouseState") {
        return new Response(
          JSON.stringify({
            marginSummary: {
              accountValue: "250000.0",
              totalNtlPos: "500000.0",
              totalRawUsd: "250000.0",
              totalMarginUsed: "50000.0",
            },
            withdrawable: "200000.0",
            assetPositions: [
              {
                position: {
                  coin: "BTC",
                  szi: "5.0",
                  entryPx: "96000.0",
                  liquidationPx: "88000.0",
                  positionValue: "492100.0",
                  unrealizedPnl: "12100.0",
                  returnOnEquity: "0.242",
                  leverage: { type: "cross", value: 10 },
                },
              },
            ],
          }),
          { status: 200 }
        );
      }
      if (body.type === "openOrders") return new Response(JSON.stringify([{ coin: "BTC", oid: 1 }]), { status: 200 });
      if (body.type === "userFills") return new Response(JSON.stringify([{ coin: "BTC", px: "96000" }]), { status: 200 });
      if (body.type === "portfolio") {
        return new Response(
          JSON.stringify([
            ["day", { accountValueHistory: [[1796850500000, "100000.0"], [1796900000000, "95000.0"], [1796937700000, "105000.0"]], pnlHistory: [[1796850500000, "0.0"], [1796900000000, "-5000.0"], [1796937700000, "5000.0"]], vlm: "420000.0" }],
            ["allTime", { accountValueHistory: [[1714607900000, "50000.0"], [1796937700000, "105000.0"]], pnlHistory: [[1714607900000, "0.0"], [1796937700000, "55000.0"]], vlm: "25000000.0" }],
          ]),
          { status: 200 }
        );
      }
    }
    if (String(url).includes("/verify")) return new Response(JSON.stringify({ isValid: true, payer: "0x1111111111111111111111111111111111111111" }), { status: 200 });
    if (String(url).includes("/settle")) return new Response(JSON.stringify({ success: true, transaction: "0xabc", payer: "0x1111111111111111111111111111111111111111" }), { status: 200 });
    return new Response("{}", { status: 404 });
  };
}

const mockFetch = createMockHyperliquidFetch();

// 1. Engine & Slippage unit tests
const slip = simulateL2Slippage(
  [
    [{ px: "100", sz: "100" }],
    [{ px: "100.1", sz: "100" }, { px: "100.5", sz: "500" }],
  ],
  "long",
  20000
);
assert.equal(slip.fillRatioPct, 100);
assert.ok(slip.slippageBps > 0);

const mkt = await analyzeCoinMarket({ coin: "BTC", tradeSizeUsd: 25000, side: "long" }, { fetchFn: mockFetch });
assert.equal(mkt.ok, true);
assert.equal(mkt.coin, "BTC");
assert.equal(mkt.slippageLadder.length, 4);

const arb = await scanFundingArbitrage({ minOiUsd: 250000, limit: 10 }, { fetchFn: mockFetch });
assert.equal(arb.ok, true);
assert.equal(arb.topPositiveCarry[0].coin, "SAGA");
assert.equal(arb.topNegativeReverse[0].coin, "WLFI");

const acct = await auditAccountState({ address: "0xdfc24b077bc1425ad1dea75bcb6f8158e10df303" }, { fetchFn: mockFetch });
assert.equal(acct.ok, true);
assert.equal(acct.positions.length, 1);
assert.ok(acct.positions[0].liquidationDistancePct > 5);

const orders = await fetchOpenOrders({ address: "0xdfc24b077bc1425ad1dea75bcb6f8158e10df303" }, { fetchFn: mockFetch });
assert.equal(orders.ok, true);
assert.equal(orders.openOrderCount, 1);

const fills = await fetchTradeFills({ address: "0xdfc24b077bc1425ad1dea75bcb6f8158e10df303", limit: 10 }, { fetchFn: mockFetch });
assert.equal(fills.ok, true);
assert.equal(fills.returnedCount, 1);

const portHist = await fetchPortfolioHistory({ address: "0xdfc24b077bc1425ad1dea75bcb6f8158e10df303" }, { fetchFn: mockFetch });
assert.equal(portHist.ok, true);
assert.equal(portHist.windowsCount, 2);
assert.equal(portHist.windows.day.maxDrawdownPct, 5);
assert.equal(portHist.allTimePnlUsd, 55000);
console.log("PASS 1: Hyperliquid funding arb, open orders, trade fills, portfolio history, L2 slippage & liquidation guard");

// 2. ZIP & 5-chain USDC verifier tests
const manifest = getKitManifest();
assert.equal(manifest.totalFiles, 7);
const zip = buildZipBuffer();
assert.equal(zip.readUInt32LE(0), 0x04034b50);
const sampleZip = buildSampleKitZipBuffer();
assert.equal(sampleZip.readUInt32LE(0), 0x04034b50);

const transferTopic = "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef";
const padAddr = (a) => `0x000000000000000000000000${a.slice(2).toLowerCase()}`;
const evalOk = evaluateReceiptLogs({
  receipt: {
    status: "0x1",
    from: "0x9999999999999999999999999999999999999999",
    logs: [
      {
        address: BASE_USDC_ADDRESS,
        topics: [transferTopic, padAddr("0x9999999999999999999999999999999999999999"), padAddr(PAY_TO_ADDRESS)],
        data: "0x" + (29_000_000n).toString(16),
      },
    ],
  },
  chainCfg: EVM_PAYMENT_CHAINS.base,
});
assert.equal(evalOk.matched, true);
assert.equal(evalOk.amountUsd, 29);
console.log("PASS 2: ZIP structure & 5-chain USDC receipt evaluation");

// 3. HTTP router: GET/HEAD/POST 402-first, pre-settlement 400, paid 200 v1+v2, MCP annotations
const server = http.createServer((req, res) => routeRequest(req, res, { fetchFn: mockFetch }));
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const port = server.address().port;
const base = `http://127.0.0.1:${port}`;

try {
  for (const p of ["/", "/sitemap.xml", "/api/health", "/api/market-quick", "/api/sample/perp-state", "/api/sample/open-orders", "/api/sample/trade-fills", "/api/sample/portfolio", "/api/sample/funding-arb", "/api/sample-kit", "/.well-known/x402.json", "/.well-known/mcp.json", "/openapi.json", "/llms.txt", "/robots.txt", "/icon.svg", "/badge.svg", "/report", "/guides/hyperliquid-funding-arbitrage"]) {
    const r = await fetch(`${base}${p}`);
    assert.equal(r.status, 200, `GET ${p} expected 200`);
  }
  assert.equal((await fetch(`${base}/`, { method: "HEAD" })).status, 200);
  assert.equal((await fetch(`${base}/sitemap.xml`, { method: "HEAD" })).status, 200);
  assert.equal((await fetch(`${base}/api/sample-kit`, { method: "HEAD" })).status, 200);

  // 402-first on GET and POST
  for (const ep of ["/api/perp-state", "/api/open-orders", "/api/trade-fills", "/api/portfolio", "/api/funding-arb"]) {
    const rGet = await fetch(`${base}${ep}`);
    assert.equal(rGet.status, 402);
    assert.ok(rGet.headers.get("payment-required"));
    const rPost = await fetch(`${base}${ep}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({}) });
    assert.equal(rPost.status, 402);
    assert.ok(rPost.headers.get("payment-required"));
  }

  // Pre-settlement validation (bad address returns 400 without settling)
  const v2Header = Buffer.from(JSON.stringify({ x402Version: 2, payload: { sig: "0x1" } })).toString("base64");
  const badAddr = await fetch(`${base}/api/perp-state?address=bad`, { headers: { "PAYMENT-SIGNATURE": v2Header } });
  assert.equal(badAddr.status, 400);
  const badWin = await fetch(`${base}/api/portfolio?address=0xdfc24b077bc1425ad1dea75bcb6f8158e10df303&window=bogus`, { headers: { "PAYMENT-SIGNATURE": v2Header } });
  assert.equal(badWin.status, 400);

  // Paid x402 v2 & v1 success
  const paidV2 = await fetch(`${base}/api/perp-state?address=0xdfc24b077bc1425ad1dea75bcb6f8158e10df303`, { headers: { "PAYMENT-SIGNATURE": v2Header } });
  assert.equal(paidV2.status, 200);
  assert.ok(paidV2.headers.get("payment-response"));

  const v1Header = Buffer.from(JSON.stringify({ x402Version: 1, payload: { sig: "0x1" } })).toString("base64");
  const paidV1 = await fetch(`${base}/api/funding-arb`, { method: "POST", headers: { "Content-Type": "application/json", "X-PAYMENT": v1Header }, body: JSON.stringify({ coin: "BTC", tradeSizeUsd: 25000 }) });
  assert.equal(paidV1.status, 200);
  assert.ok(paidV1.headers.get("x-payment-response"));

  const paidOpenOrders = await fetch(`${base}/api/open-orders?address=0xdfc24b077bc1425ad1dea75bcb6f8158e10df303`, { headers: { "PAYMENT-SIGNATURE": v2Header } });
  assert.equal(paidOpenOrders.status, 200);
  assert.ok(paidOpenOrders.headers.get("payment-response"));

  const paidFills = await fetch(`${base}/api/trade-fills?address=0xdfc24b077bc1425ad1dea75bcb6f8158e10df303&limit=10`, { headers: { "X-PAYMENT": v1Header } });
  assert.equal(paidFills.status, 200);
  assert.ok(paidFills.headers.get("x-payment-response"));

  const paidPortfolio = await fetch(`${base}/api/portfolio?address=0xdfc24b077bc1425ad1dea75bcb6f8158e10df303&window=day`, { headers: { "PAYMENT-SIGNATURE": v2Header } });
  assert.equal(paidPortfolio.status, 200);
  assert.ok(paidPortfolio.headers.get("payment-response"));
  const paidPortfolioJson = await paidPortfolio.json();
  assert.equal(paidPortfolioJson.windowsCount, 1);

  // MCP tools/list annotations check
  const mcpList = await (await fetch(`${base}/mcp`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }),
  })).json();
  assert.equal(mcpList.result.tools.length, 7);
  for (const t of mcpList.result.tools) {
    assert.equal(t.annotations.readOnlyHint, true);
    assert.equal(t.inputSchema.additionalProperties, false);
  }
  const x402Doc = await (await fetch(`${base}/.well-known/x402.json`)).json();
  assert.equal(x402Doc.resources.length, 5);
  assert.equal(x402Doc.resources.some((r) => r.includes("/sample/") || r.includes("quick")), false);
  assert.equal((await fetch(`${base}/api/download-kit`)).status, 403);
} finally {
  server.close();
}
console.log("PASS 3: HTTP routes, HEAD, dual GET/POST 402-first, x402 v1+v2, MCP annotations");

// 4. stdio MCP round-trip
const stdioOut = execFileSync("node", [path.join(ROOT, "bin/cli.mjs"), "--stdio"], {
  input: JSON.stringify({ jsonrpc: "2.0", id: 7, method: "tools/list" }) + "\n",
  encoding: "utf8",
});
const parsedStdio = JSON.parse(stdioOut.trim());
assert.equal(parsedStdio.id, 7);
assert.equal(parsedStdio.result.tools.length, 7);
console.log("PASS 4: stdio MCP round-trip verified");
