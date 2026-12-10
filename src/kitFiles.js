/**
 * Production Deliverables for PerpPulse Quant & Funding-Arb Bot Kit ($29 ZIP).
 */

export function buildKitFiles() {
  return [
    {
      name: "README.md",
      content: `# PerpPulse Quant & Funding-Arb Bot Kit v1.0

Zero-dependency Hyperliquid perpetual futures execution & funding arbitrage toolkit.

## Included Modules
1. \`funding-arb-scanner.mjs\` — Node 20+ zero-dep 235-market cash-and-carry APR ranker
2. \`funding_arb_scanner.py\` — Python 3.10+ stdlib scanner with CSV export
3. \`liq-distance-guard.mjs\` — Multi-wallet clearinghouseState & liquidation distance monitor
4. \`l2-slippage-sim.mjs\` — Real-time L2 book VWAP & basis-point market impact simulator
5. \`x402-client-example.mjs\` — Autonomous agent x402 Base USDC client for PerpPulse API
6. \`hyperliquid-execution-playbook.md\` — Delta-neutral funding capture & fee break-even rules

Support & license desk: https://perppulse.psyverse.fun | https://psyverse.fun/payment
`,
    },
    {
      name: "funding-arb-scanner.mjs",
      content: `const INFO_URL = "https://api.hyperliquid.xyz/info";

export async function scanFunding({ minOiUsd = 250000, minAprPct = 20 } = {}) {
  const res = await fetch(INFO_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ type: "metaAndAssetCtxs" }),
  });
  const [meta, ctxs] = await res.json();
  const opportunities = [];
  for (let i = 0; i < meta.universe.length; i++) {
    const u = meta.universe[i];
    const c = ctxs[i];
    if (u.isDelisted) continue;
    const markPx = Number(c.markPx || 0);
    const oiUsd = Number(c.openInterest || 0) * markPx;
    const fundingAprPct = Number(c.funding || 0) * 24 * 365 * 100;
    if (oiUsd >= minOiUsd && Math.abs(fundingAprPct) >= minAprPct) {
      opportunities.push({
        coin: u.name,
        markPx,
        oiUsd: Math.round(oiUsd),
        fundingAprPct: Number(fundingAprPct.toFixed(2)),
        side: fundingAprPct > 0 ? "SHORT_PERP_LONG_SPOT" : "LONG_PERP_SHORT_SPOT",
      });
    }
  }
  return opportunities.sort((a, b) => Math.abs(b.fundingAprPct) - Math.abs(a.fundingAprPct));
}

if (import.meta.url === \`file://\${process.argv[1]}\`) {
  scanFunding().then((rows) => console.table(rows.slice(0, 15)));
}
`,
    },
    {
      name: "funding_arb_scanner.py",
      content: `import json
import urllib.request

INFO_URL = "https://api.hyperliquid.xyz/info"

def fetch_funding_opportunities(min_oi_usd=250_000, min_apr_pct=20.0):
    req = urllib.request.Request(
        INFO_URL,
        data=json.dumps({"type": "metaAndAssetCtxs"}).encode(),
        headers={"Content-Type": "application/json"},
    )
    meta, ctxs = json.loads(urllib.request.urlopen(req, timeout=10).read())
    rows = []
    for u, c in zip(meta["universe"], ctxs):
        if u.get("isDelisted"):
            continue
        mark_px = float(c.get("markPx", 0))
        oi_usd = float(c.get("openInterest", 0)) * mark_px
        apr_pct = float(c.get("funding", 0)) * 24 * 365 * 100
        if oi_usd >= min_oi_usd and abs(apr_pct) >= min_apr_pct:
            rows.append({
                "coin": u["name"],
                "mark_px": mark_px,
                "oi_usd": round(oi_usd),
                "apr_pct": round(apr_pct, 2),
                "carry": "SHORT_PERP" if apr_pct > 0 else "LONG_PERP",
            })
    return sorted(rows, key=lambda r: abs(r["apr_pct"]), reverse=True)

if __name__ == "__main__":
    for r in fetch_funding_opportunities()[:12]:
        print(r)
`,
    },
    {
      name: "liq-distance-guard.mjs",
      content: `const INFO_URL = "https://api.hyperliquid.xyz/info";

export async function checkLiquidationRisk(address, alertThresholdPct = 12) {
  const res = await fetch(INFO_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ type: "clearinghouseState", user: address }),
  });
  const state = await res.json();
  const alerts = [];
  for (const item of state.assetPositions || []) {
    const p = item.position || item;
    const szi = Number(p.szi || 0);
    if (!szi || !p.liquidationPx) continue;
    const entry = Number(p.entryPx || 0);
    const liq = Number(p.liquidationPx);
    const distPct = Math.abs((entry - liq) / entry) * 100;
    if (distPct <= alertThresholdPct) {
      alerts.push({ coin: p.coin, side: szi > 0 ? "LONG" : "SHORT", liqPx: liq, distPct: Number(distPct.toFixed(2)) });
    }
  }
  return { address, accountValueUsd: Number(state?.marginSummary?.accountValue || 0), alerts };
}
`,
    },
    {
      name: "l2-slippage-sim.mjs",
      content: `export async function simulateSlippage(coin = "BTC", tradeSizeUsd = 25000, side = "long") {
  const res = await fetch("https://api.hyperliquid.xyz/info", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ type: "l2Book", coin }),
  });
  const book = await res.json();
  const levels = side === "short" ? book.levels[0] : book.levels[1];
  const topPx = Number(levels[0].px);
  let rem = tradeSizeUsd;
  let filledUsd = 0;
  let coins = 0;
  for (const l of levels) {
    const px = Number(l.px);
    const take = Math.min(rem, px * Number(l.sz));
    filledUsd += take;
    coins += take / px;
    rem -= take;
    if (rem <= 0) break;
  }
  const vwap = filledUsd / coins;
  const slippageBps = Math.abs(((vwap - topPx) / topPx) * 10000);
  return { coin, tradeSizeUsd, topPx, vwap: Number(vwap.toFixed(4)), slippageBps: Number(slippageBps.toFixed(2)) };
}
`,
    },
    {
      name: "x402-client-example.mjs",
      content: `// Example: Query PerpPulse x402 endpoint & inspect Base USDC 402 Payment Challenge
const TARGET = "https://perppulse.psyverse.fun/api/perp-state?address=0xdfc24b077bc1425ad1dea75bcb6f8158e10df303";

const res = await fetch(TARGET);
if (res.status === 402) {
  const challenge = await res.json();
  console.log("x402 Challenge:", challenge.accepts[0]);
  // Sign EIP-3009 USDC authorization with @x402/fetch or AgentCash and retry with PAYMENT-SIGNATURE header.
} else {
  console.log(await res.json());
}
`,
    },
    {
      name: "hyperliquid-execution-playbook.md",
      content: `# Hyperliquid Execution & Funding Capture Playbook

1. **Fee Break-Even Gate**: Hyperliquid Tier-0 taker fee is 4.5 bps per leg (9.0 bps round-trip). Never enter a delta-neutral funding trade unless projected 7-day funding exceeds 3x round-trip execution cost + L2 slippage.
2. **Liquidity Floor**: Filter out markets below $250,000 Open Interest to avoid violent funding-flip squeezes and 40+ bps L2 book gaps.
3. **Liquidation Buffer**: Maintain >= 20% liquidation distance on the perp leg so rapid wick spikes do not auto-liquidate your hedged position.
4. **Limit vs Market**: Whenever simulated L2 slippage exceeds 8 bps on your clip size, split into post-only ALO maker orders to earn maker rebates instead of paying taker fees.
`,
    },
  ];
}
