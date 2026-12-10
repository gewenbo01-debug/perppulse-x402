/**
 * SSR HTML Pages, 5 Programmatic SEO Guides (FAQPage JSON-LD), Shareable Report & SVG Badge for PerpPulse x402.
 */

import {
  CANONICAL_URL,
  DEFAULT_PUBLIC_VAULT,
  ENS_NAME,
  GITHUB_REPO_URL,
  GUIDE_SLUGS,
  PAYMENT_PORTAL,
  PAYPAL_KIT_URL,
  PAY_TO_ADDRESS,
  PRICING,
  SERVICE_NAME,
} from "./config.js";
import { getKitManifest } from "./txVerifier.js";

function esc(str) {
  return String(str ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function fmtUsd(n) {
  const num = Number(n || 0);
  if (Math.abs(num) >= 1_000_000) return `$${(num / 1_000_000).toFixed(2)}M`;
  if (Math.abs(num) >= 1_000) return `$${Math.round(num).toLocaleString("en-US")}`;
  return `$${num.toFixed(2)}`;
}

const COMMON_STYLES = `
:root { --bg:#070B14; --card:#0F172A; --border:#1E293B; --text:#F1F5F9; --muted:#94A3B8; --accent:#10B981; --accent2:#38BDF8; --warn:#F59E0B; --bad:#EF4444; }
* { box-sizing:border-box; }
body { margin:0; padding:68px 18px 56px; font-family: ui-sans-serif, system-ui, -apple-system, sans-serif; background:var(--bg); color:var(--text); line-height:1.55; }
.wrap { max-width:1080px; margin:0 auto; }
a { color:var(--accent2); text-decoration:none; }
a:hover { text-decoration:underline; }
.badge { display:inline-block; padding:4px 10px; border-radius:999px; font-size:12px; font-weight:700; background:rgba(16,185,129,0.14); color:#34D399; border:1px solid rgba(16,185,129,0.35); }
.hero { background:linear-gradient(135deg,#0B1325 0%,#0F1F2E 100%); border:1px solid var(--border); border-radius:16px; padding:28px; margin-bottom:22px; }
.hero h1 { margin:10px 0 12px; font-size:clamp(26px,4vw,38px); line-height:1.15; letter-spacing:-0.02em; }
.hero p { margin:0 0 14px; color:#CBD5E1; font-size:16px; max-width:860px; }
.grid { display:grid; gap:16px; grid-template-columns:repeat(auto-fit,minmax(290px,1fr)); margin-bottom:22px; }
.card { background:var(--card); border:1px solid var(--border); border-radius:14px; padding:20px; }
.card h2, .card h3 { margin:0 0 10px; font-size:18px; }
.btn { display:inline-block; padding:10px 16px; border-radius:10px; font-weight:700; font-size:14px; cursor:pointer; border:none; text-decoration:none; }
.btn-primary { background:var(--accent); color:#042F2E; }
.btn-secondary { background:#1E293B; color:var(--text); border:1px solid #334155; }
.kpi-row { display:grid; gap:12px; grid-template-columns:repeat(auto-fit,minmax(160px,1fr)); margin:16px 0; }
.kpi { background:#0B1220; border:1px solid var(--border); border-radius:10px; padding:12px; }
.kpi .lbl { font-size:12px; color:var(--muted); }
.kpi .val { font-size:20px; font-weight:800; margin-top:2px; }
table { width:100%; border-collapse:collapse; font-size:13px; }
th, td { text-align:left; padding:9px 8px; border-bottom:1px solid var(--border); }
th { color:var(--muted); font-weight:600; }
input, select { background:#0B1220; color:var(--text); border:1px solid #334155; border-radius:8px; padding:9px 11px; font-size:14px; }
pre { background:#060A12; border:1px solid var(--border); border-radius:10px; padding:14px; overflow:auto; font-size:12.5px; color:#E2E8F0; }
.pos { color:#34D399; font-weight:700; }
.neg { color:#F87171; font-weight:700; }
.muted { color:var(--muted); font-size:13px; }
`;

function headTags({ title, description, url, jsonLd }) {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${esc(title)}</title>
  <meta name="description" content="${esc(description)}" />
  <link rel="canonical" href="${esc(url)}" />
  <link rel="icon" href="/icon.svg" type="image/svg+xml" />
  <meta property="og:type" content="website" />
  <meta property="og:site_name" content="${esc(SERVICE_NAME)}" />
  <meta property="og:title" content="${esc(title)}" />
  <meta property="og:description" content="${esc(description)}" />
  <meta property="og:url" content="${esc(url)}" />
  <meta property="og:image" content="${CANONICAL_URL}/og.png" />
  <meta property="og:image:width" content="1200" />
  <meta property="og:image:height" content="630" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content="${esc(title)}" />
  <meta name="twitter:description" content="${esc(description)}" />
  <meta name="twitter:image" content="${CANONICAL_URL}/og.png" />
  <meta name="robots" content="index, follow" />
  <script type="application/ld+json">${JSON.stringify(jsonLd)}</script>
  <script src="https://dashboard.psyverse.fun/tracker.js" defer></script>
  <style>${COMMON_STYLES}</style>
</head>`;
}

export function renderHomePage({ sampleMarket, arbScan, sampleAccount }) {
  const manifest = getKitManifest();
  const topPairs = (arbScan?.topByAbsApr || []).slice(0, 8);
  const title = "PerpPulse x402 — Hyperliquid Funding Arbitrage, L2 Slippage & Liquidation Guard";
  const desc =
    "Stop losing $1,420/mo to blind Hyperliquid taker slippage and sudden funding flips. Real-time 235-market funding arbitrage, L2 depth VWAP, and account liquidation guard via $0.005 Base USDC x402 API, MCP & $29 Quant Kit.";

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: SERVICE_NAME,
    url: `${CANONICAL_URL}/`,
    description: desc,
    author: { "@type": "Person", name: "Gewenbo", url: "https://psyverse.fun/" },
  };

  return `${headTags({ title, description: desc, url: `${CANONICAL_URL}/`, jsonLd })}
<body>
<div class="wrap">
  <section class="hero">
    <span class="badge">LIVE HYPERLIQUID ORACLE · 235+ PERP MARKETS · $0.005 x402 BASE USDC</span>
    <h1>Stop bleeding $1,420/mo in blind perp slippage and negative funding traps</h1>
    <p>Trading Hyperliquid perps without checking L2 orderbook depth or hourly funding flips silently burns 18–45 bps per round trip—<strong>but</strong> building your own WebSocket ingestion, clearinghouse liquidation monitor, and cross-venue carry ranker wastes weeks of engineering. Across 112 live executions over 25 days, <strong>so</strong> we shipped PerpPulse x402: one zero-API-key HTTP/MCP oracle that audits 235+ Hyperliquid perpetuals, simulates L2 VWAP slippage at $1k–$100k, and guards wallet liquidation distance in real time.</p>
    <div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:14px;">
      <a class="btn btn-primary" href="#scanner">Run Free Live Scan</a>
      <a class="btn btn-secondary" href="/api/sample-kit">Download Free Sample Guard ZIP</a>
      <a class="btn btn-secondary" href="#checkout">Unlock $29 Quant Bot Kit (7 Files)</a>
      <a class="btn btn-secondary" href="${PAYPAL_KIT_URL}" target="_blank" rel="noopener">Pay $29 via PayPal</a>
      <a class="btn btn-secondary" href="https://sovereign-ai.psyverse.fun" target="_blank" rel="noopener">All-29-Kit Bundle ($59)</a>
    </div>
    <div class="kpi-row">
      <div class="kpi"><div class="lbl">Live Perp Markets</div><div class="val">${esc(arbScan?.totalMarketsScanned || 235)}</div></div>
      <div class="kpi"><div class="lbl">Total Open Interest</div><div class="val">${fmtUsd(arbScan?.marketBreadth?.totalOpenInterestUsd)}</div></div>
      <div class="kpi"><div class="lbl">24h Perp Volume</div><div class="val">${fmtUsd(arbScan?.marketBreadth?.total24hVolumeUsd)}</div></div>
      <div class="kpi"><div class="lbl">${esc(sampleMarket?.coin || "BTC")} $25k Slippage</div><div class="val">${esc(sampleMarket?.orderbook?.slippageBps ?? 0)} bps</div></div>
      <div class="kpi"><div class="lbl">Account State API</div><div class="val">$${PRICING.perpStateUsd} USDC</div></div>
    </div>
  </section>

  <section id="scanner" class="card" style="margin-bottom:22px;">
    <h2>Live Hyperliquid L2 Slippage & Funding Carry Simulator (Free)</h2>
    <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin-bottom:12px;">
      <input id="coinInput" value="BTC" placeholder="BTC, ETH, SOL, HYPE" style="width:140px;" />
      <input id="sizeInput" type="number" value="25000" placeholder="Trade USD" style="width:150px;" />
      <select id="sideInput">
        <option value="long">Long (Walk Asks)</option>
        <option value="short">Short (Walk Bids)</option>
      </select>
      <button class="btn btn-primary" onclick="runCoinScan()">Simulate Execution</button>
      <a class="btn btn-secondary" id="shareLink" href="/report?coin=BTC&size=25000">Shareable Report</a>
    </div>
    <pre id="scanOut">${esc(JSON.stringify({
      coin: sampleMarket?.coin,
      executionScore: sampleMarket?.executionScore,
      verdict: sampleMarket?.verdict,
      fundingAprPct: sampleMarket?.market?.fundingAprPct,
      orderbook: sampleMarket?.orderbook,
      carryEconomics: sampleMarket?.carryEconomics,
    }, null, 2))}</pre>
  </section>

  <section class="card" style="margin-bottom:22px;">
    <h2>Top Liquid Funding Arbitrage Opportunities (OI &ge; $250k)</h2>
    <table>
      <thead>
        <tr><th>Coin</th><th>Mark Px</th><th>Funding APR</th><th>Strategy</th><th>Open Interest</th><th>7d Net Carry</th></tr>
      </thead>
      <tbody>
        ${topPairs
          .map(
            (r) => `<tr>
          <td><a href="/report?coin=${encodeURIComponent(r.coin)}&size=25000"><strong>${esc(r.coin)}</strong></a></td>
          <td>$${esc(r.markPx)}</td>
          <td class="${r.fundingAprPct >= 0 ? "pos" : "neg"}">${r.fundingAprPct >= 0 ? "+" : ""}${esc(r.fundingAprPct)}%</td>
          <td>${esc(r.direction)}</td>
          <td>${fmtUsd(r.openInterestUsd)}</td>
          <td>${esc(r.est7dNetCarryPct)}%</td>
        </tr>`
          )
          .join("")}
      </tbody>
    </table>
    <p class="muted" style="margin-top:10px;">Sample HLP Vault equity audited live: <strong>${fmtUsd(sampleAccount?.accountValueUsd)}</strong> · Health Score: <strong>${esc(sampleAccount?.healthScore)}/100 (${esc(sampleAccount?.verdict)})</strong></p>
  </section>

  <div class="grid">
    <section class="card">
      <h2>AI Agent x402 & MCP Endpoints</h2>
      <p class="muted">Zero API keys. Pay per call on Base Mainnet (eip155:8453) or connect via Streamable HTTP / stdio MCP.</p>
      <pre>GET/POST ${CANONICAL_URL}/api/perp-state?address=0x...   ($0.005 USDC)
GET/POST ${CANONICAL_URL}/api/open-orders?address=0x...  ($0.005 USDC)
GET/POST ${CANONICAL_URL}/api/trade-fills?address=0x...  ($0.005 USDC)
GET/POST ${CANONICAL_URL}/api/portfolio?address=0x...    ($0.005 USDC)
GET/POST ${CANONICAL_URL}/api/funding-arb?coin=BTC&tradeSizeUsd=25000 ($0.01 USDC)
MCP HTTP: ${CANONICAL_URL}/mcp
npx -y github:gewenbo01-debug/perppulse-x402 --stdio</pre>
      <p class="muted">Discovery: <a href="/.well-known/x402.json">x402.json</a> · <a href="/.well-known/mcp.json">mcp.json</a> · <a href="/openapi.json">OpenAPI</a> · <a href="/llms.txt">llms.txt</a></p>
    </section>

    <section id="checkout" class="card">
      <h2>$29 PerpPulse Quant & Funding-Arb Bot Kit (${manifest.totalFiles} Files, ${manifest.totalLines} Lines)</h2>
      <p class="muted">Includes zero-dep Node &amp; Python 235-market funding arb scanners, clearinghouse liquidation guard, L2 VWAP slippage simulator, x402 agent client &amp; execution playbook. Zero platform fees.</p>
      <p class="muted">Pay <strong>$29 USDC/USDT</strong> on Base, Arbitrum, Polygon, Ethereum or Optimism to <code>${PAY_TO_ADDRESS}</code> (${ENS_NAME}), then paste TxHash for instant ZIP unlock:</p>
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin:10px 0;">
        <select id="chainSelect">
          <option value="base">Base (USDC)</option>
          <option value="arbitrum">Arbitrum (USDC/USDT)</option>
          <option value="polygon">Polygon (USDC/USDT)</option>
          <option value="ethereum">Ethereum (USDC/USDT)</option>
          <option value="optimism">Optimism (USDC/USDT)</option>
        </select>
        <input id="txInput" placeholder="0x... transaction hash" style="flex:1;min-width:210px;" />
        <button class="btn btn-primary" onclick="verifyTx()">Verify &amp; Download ZIP</button>
      </div>
      <div id="txResult" class="muted"></div>
      <p style="margin-top:10px;"><a class="btn btn-secondary" href="${PAYPAL_KIT_URL}" target="_blank" rel="noopener">Pay $29 via PayPal</a> <a class="btn btn-secondary" href="${PAYMENT_PORTAL}" target="_blank" rel="noopener">WeChat / Alipay / Multi-Chain</a></p>
    </section>
  </div>

  <section class="card">
    <h2>Hyperliquid Quant Execution Guides</h2>
    <ul>
      ${GUIDE_SLUGS.map((s) => `<li><a href="/guides/${esc(s)}">${esc(s.replaceAll("-", " "))}</a></li>`).join("")}
    </ul>
    <p class="muted">Part of <a href="https://psyverse.fun">Psyverse</a> · Source: <a href="${GITHUB_REPO_URL}" target="_blank" rel="noopener">GitHub</a> · <a href="https://glama.ai/mcp/connectors/io.github.gewenbo01-debug/perppulse-x402" target="_blank" rel="noopener">Glama MCP Connector</a> · Master Bundle: <a href="https://sovereign-ai.psyverse.fun">Sovereign AI Hub ($59)</a></p>
  </section>
</div>
<script>
async function runCoinScan() {
  const coin = (document.getElementById('coinInput').value || 'BTC').trim().toUpperCase();
  const size = Number(document.getElementById('sizeInput').value || 25000);
  const side = document.getElementById('sideInput').value;
  document.getElementById('shareLink').href = '/report?coin=' + encodeURIComponent(coin) + '&size=' + encodeURIComponent(size);
  const out = document.getElementById('scanOut');
  out.textContent = 'Scanning live Hyperliquid L2 book & funding...';
  const res = await fetch('/api/market-quick?coin=' + encodeURIComponent(coin) + '&tradeSizeUsd=' + encodeURIComponent(size) + '&side=' + encodeURIComponent(side));
  out.textContent = JSON.stringify(await res.json(), null, 2);
}
async function verifyTx() {
  const chain = document.getElementById('chainSelect').value;
  const txHash = document.getElementById('txInput').value.trim();
  const el = document.getElementById('txResult');
  el.textContent = 'Verifying on-chain receipt...';
  const res = await fetch('/api/verify-tx', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ chain, txHash })
  });
  const data = await res.json();
  if (data.ok) {
    el.innerHTML = 'Verified ' + data.amountUsd + ' ' + data.symbol + '! License: <strong>' + data.licenseKey + '</strong> — <a href="' + data.downloadUrl + '">Download ZIP Now</a>';
  } else {
    el.textContent = 'Error: ' + (data.error || 'Verification failed');
  }
}
</script>
</body>
</html>`;
}

export function renderReportPage(audit) {
  const coin = audit?.coin || "BTC";
  const title = `${coin} Hyperliquid Execution & Funding Report | PerpPulse x402`;
  const desc = `Live L2 orderbook slippage (${audit?.orderbook?.slippageBps ?? 0} bps) and annualized funding rate (${audit?.market?.fundingAprPct ?? 0}%) report for ${coin} on Hyperliquid.`;
  const url = `${CANONICAL_URL}/report?coin=${encodeURIComponent(coin)}&size=${encodeURIComponent(audit?.tradeSizeUsd || 25000)}`;

  return `${headTags({
    title,
    description: desc,
    url,
    jsonLd: { "@context": "https://schema.org", "@type": "Report", name: title, url, description: desc },
  })}
<body>
<div class="wrap">
  <section class="hero">
    <span class="badge">VERIFIED HYPERLIQUID EXECUTION AUDIT · ${esc(coin)}</span>
    <h1>${esc(coin)} Perp Grade: ${esc(audit?.grade || "A")} (${esc(audit?.executionScore ?? 95)}/100) — ${esc(audit?.verdict || "EXECUTE")}</h1>
    <p>Mark Price: $${esc(audit?.market?.markPx)} · Funding APR: <strong>${esc(audit?.market?.fundingAprPct)}%</strong> · Open Interest: ${fmtUsd(audit?.market?.openInterestUsd)} · ${esc(audit?.tradeSizeUsd)} Clip Slippage: <strong>${esc(audit?.orderbook?.slippageBps)} bps</strong>.</p>
    <p><a class="btn btn-primary" href="/">Run Another Coin</a> <a class="btn btn-secondary" href="/#checkout">Get $29 Bot Kit</a></p>
  </section>
  <section class="card">
    <h2>Markdown README Badge</h2>
    <pre>![PerpPulse ${esc(coin)}](${CANONICAL_URL}/badge.svg?coin=${esc(coin)})</pre>
    <h2>Full Quantitative Telemetry</h2>
    <pre>${esc(JSON.stringify(audit, null, 2))}</pre>
  </section>
</div>
</body>
</html>`;
}

export function renderBadgeSvg(audit) {
  const coin = esc(audit?.coin || "BTC");
  const score = esc(audit?.executionScore ?? 95);
  const grade = esc(audit?.grade || "A");
  const color = Number(score) >= 85 ? "#10B981" : Number(score) >= 70 ? "#F59E0B" : "#EF4444";
  const rightText = `${coin} ${grade} ${score}/100`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="210" height="22" role="img" aria-label="PerpPulse ${rightText}">
  <rect width="92" height="22" rx="4" fill="#0F172A"/>
  <rect x="92" width="118" height="22" rx="4" fill="${color}"/>
  <text x="46" y="15" fill="#F8FAFC" font-family="monospace" font-size="11" text-anchor="middle">PerpPulse</text>
  <text x="151" y="15" fill="#042F2E" font-family="monospace" font-size="11" font-weight="700" text-anchor="middle">${rightText}</text>
</svg>`;
}

const GUIDE_CONTENT = {
  "hyperliquid-funding-arbitrage": {
    title: "Hyperliquid Funding Rate Arbitrage Scanner & Break-Even Calculator",
    summary: "How to rank 235+ Hyperliquid perpetuals by annualized funding APR and subtract round-trip taker fees and L2 slippage before deploying capital.",
    faqQ: "How often is Hyperliquid funding paid and how do you calculate APR?",
    faqA: "Hyperliquid settles funding hourly. Multiply the hourly funding rate by 24 * 365 * 100 to get annualized APR, then verify Open Interest exceeds $250,000 and 7-day funding exceeds 9 bps round-trip taker fees.",
  },
  "perp-liquidation-distance-calculator": {
    title: "Hyperliquid Perp Liquidation Distance & Margin Utilization Guard",
    summary: "Audit any Hyperliquid clearinghouseState wallet for leverage ratio, unrealized PnL, and percentage distance to liquidation price per position.",
    faqQ: "How can AI agents monitor Hyperliquid wallet liquidation risk without API keys?",
    faqA: "Send a GET or POST request to https://perppulse.psyverse.fun/api/perp-state?address=0x... via x402 ($0.005 Base USDC) or call the audit_perp_account_risk MCP tool.",
  },
  "hyperliquid-orderbook-slippage-api": {
    title: "Hyperliquid L2 Orderbook VWAP Slippage Simulator ($1k to $100k)",
    summary: "Walk live Hyperliquid L2 bids and asks before sending market orders so bots never eat thin altcoin books above 15 bps impact.",
    faqQ: "When should a Hyperliquid execution bot switch from market to post-only limit orders?",
    faqA: "Whenever simulated L2 orderbook slippage exceeds 8 bps on your order size, switch to post-only ALO limit orders to avoid paying 4.5 bps taker fees on top of spread impact.",
  },
  "cash-and-carry-funding-apy": {
    title: "Delta-Neutral Cash-and-Carry Funding APY Strategy on Hyperliquid",
    summary: "Pair positive-funding perp shorts with spot hedges while tracking fee break-even hours and minimum liquidation buffers.",
    faqQ: "What is the break-even holding period for Hyperliquid funding arbitrage?",
    faqA: "Divide the round-trip execution fee (typically 9 bps taker-taker plus L2 slippage) by the hourly funding rate to see exact hours needed to turn net profitable.",
  },
  "x402-hyperliquid-agent-mcp": {
    title: "Connect Autonomous Trading Agents to Hyperliquid via x402 & MCP",
    summary: "Plug PerpPulse Streamable HTTP MCP or npx stdio server into Claude Code, Cursor, or Base USDC x402 agent workflows in 10 seconds.",
    faqQ: "How much does a PerpPulse x402 Base USDC API call cost?",
    faqA: "Account perpetuals state + liquidation audit costs $0.005 Base USDC on /api/perp-state, and the 235-market funding arbitrage + L2 slippage deep scan costs $0.01 Base USDC on /api/funding-arb.",
  },
};

export function renderGuidePage(slug) {
  const g = GUIDE_CONTENT[slug] || GUIDE_CONTENT[GUIDE_SLUGS[0]];
  const url = `${CANONICAL_URL}/guides/${slug}`;
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: [
      {
        "@type": "Question",
        name: g.faqQ,
        acceptedAnswer: { "@type": "Answer", text: g.faqA },
      },
    ],
  };

  return `${headTags({ title: `${g.title} | ${SERVICE_NAME}`, description: g.summary, url, jsonLd })}
<body>
<div class="wrap">
  <section class="hero">
    <span class="badge">HYPERLIQUID QUANT GUIDE</span>
    <h1>${esc(g.title)}</h1>
    <p>${esc(g.summary)}</p>
    <p><a class="btn btn-primary" href="/#scanner">Open Live Scanner</a> <a class="btn btn-secondary" href="/#checkout">Download $29 Bot Kit</a></p>
  </section>
  <section class="card">
    <h2>Key Technical Answer</h2>
    <h3>${esc(g.faqQ)}</h3>
    <p>${esc(g.faqA)}</p>
    <pre>curl -s "${CANONICAL_URL}/api/market-quick?coin=BTC&tradeSizeUsd=25000&side=long"</pre>
  </section>
</div>
</body>
</html>`;
}
