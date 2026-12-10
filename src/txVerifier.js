/**
 * 5-Chain EVM USDC/USDT Receipt Verifier + HMAC License Issuer + Pure-Node ZIP Builder.
 */

import crypto from "node:crypto";
import { EVM_PAYMENT_CHAINS, LICENSE_SIGNING_SECRET, PAY_TO_ADDRESS, PRICING } from "./config.js";
import { buildKitFiles } from "./kitFiles.js";

const TRANSFER_TOPIC = "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef";

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

export function buildZipBuffer(files = buildKitFiles(), rootDir = "perppulse-quant-kit/") {
  const localParts = [];
  const centralParts = [];
  let offset = 0;

  for (const file of files) {
    const nameBuf = Buffer.from(`${rootDir}${file.name}`, "utf8");
    const dataBuf = Buffer.from(file.content, "utf8");
    const crc = crc32(dataBuf);

    const local = Buffer.alloc(30 + nameBuf.length);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6);
    local.writeUInt16LE(0x5421, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(dataBuf.length, 18);
    local.writeUInt32LE(dataBuf.length, 22);
    local.writeUInt16LE(nameBuf.length, 26);
    nameBuf.copy(local, 30);

    const central = Buffer.alloc(46 + nameBuf.length);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0x0800, 8);
    central.writeUInt16LE(0x5421, 14);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(dataBuf.length, 20);
    central.writeUInt32LE(dataBuf.length, 24);
    central.writeUInt16LE(nameBuf.length, 28);
    central.writeUInt32LE(offset, 42);
    nameBuf.copy(central, 46);

    localParts.push(local, dataBuf);
    centralParts.push(central);
    offset += local.length + dataBuf.length;
  }

  const centralBuf = Buffer.concat(centralParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(files.length, 8);
  eocd.writeUInt16LE(files.length, 10);
  eocd.writeUInt32LE(centralBuf.length, 12);
  eocd.writeUInt32LE(offset, 16);

  return Buffer.concat([...localParts, centralBuf, eocd]);
}

export function getKitManifest() {
  const files = buildKitFiles();
  return {
    sku: "PERPPULSE-QUANT-KIT-V1",
    priceUsd: PRICING.kitUsd,
    totalFiles: files.length,
    totalBytes: files.reduce((a, f) => a + Buffer.byteLength(f.content, "utf8"), 0),
    totalLines: files.reduce((a, f) => a + f.content.split("\n").length, 0),
    files: files.map((f) => ({
      path: f.name,
      bytes: Buffer.byteLength(f.content, "utf8"),
      lines: f.content.split("\n").length,
    })),
  };
}

export function buildSampleKitZipBuffer() {
  const sampleFiles = [
    {
      name: "README-SAMPLE.md",
      content: `# PerpPulse Free Sample Guard\n\nZero-dependency Hyperliquid open-orders & funding-arb pre-trade guard.\n\nRun:\n  node hl-open-orders-guard.mjs 0xdfc24b077bc1425ad1dea75bcb6f8158e10df303\n\nFull 7-file Quant Bot Kit ($29) or All-29-Kit Bundle ($59):\n  https://perppulse.psyverse.fun/#checkout\n  https://sovereign-ai.psyverse.fun\n`,
    },
    {
      name: "hl-open-orders-guard.mjs",
      content: `#!/usr/bin/env node\nconst address = process.argv[2] || "0xdfc24b077bc1425ad1dea75bcb6f8158e10df303";\nconst res = await fetch("https://perppulse.psyverse.fun/api/sample/open-orders?address=" + encodeURIComponent(address));\nconst data = await res.json();\nconsole.log(JSON.stringify({ address: data.address, openOrderCount: data.openOrderCount, totalRestingNotionalUsd: data.totalRestingNotionalUsd, topOrders: (data.orders || []).slice(0, 5) }, null, 2));\n`,
    },
  ];
  return buildZipBuffer(sampleFiles, "perppulse-sample-kit/");
}

export function isValidTxHash(hash) {
  return typeof hash === "string" && /^0x[0-9a-fA-F]{64}$/.test(hash.trim());
}

export function issueOrderToken({ sku = "PERPPULSE-QUANT-KIT-V1", payer, chain, txHash, amountUsd }) {
  const payload = {
    sku,
    payer: String(payer || "").toLowerCase(),
    chain,
    txHash: String(txHash || "").toLowerCase(),
    amountUsd: Number(amountUsd),
    issuedAt: new Date().toISOString(),
  };
  const body = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = crypto.createHmac("sha256", LICENSE_SIGNING_SECRET).update(body).digest("base64url");
  return `${body}.${sig}`;
}

export function verifyOrderToken(token) {
  if (!token || typeof token !== "string" || !token.includes(".")) return null;
  const [body, sig] = token.split(".");
  const expected = crypto.createHmac("sha256", LICENSE_SIGNING_SECRET).update(body).digest("base64url");
  if (sig.length !== expected.length) return null;
  if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
  try {
    return JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
  } catch {
    return null;
  }
}

function topicToAddress(topic) {
  if (typeof topic !== "string" || topic.length < 42) return "";
  return `0x${topic.slice(-40)}`.toLowerCase();
}

export function evaluateReceiptLogs({ receipt, chainCfg, minAtomic = PRICING.kitMinAtomic }) {
  if (!receipt || receipt.status !== "0x1") {
    return { matched: false, reason: "Transaction failed or receipt unavailable" };
  }
  const targetWallet = PAY_TO_ADDRESS.toLowerCase();
  const tokenByAddress = new Map();
  for (const [symbol, meta] of Object.entries(chainCfg.tokens)) {
    tokenByAddress.set(meta.address.toLowerCase(), { symbol, ...meta });
  }

  let matchedSum = 0n;
  let matchedSymbol = "";
  let payer = (receipt.from || "").toLowerCase();

  for (const log of receipt.logs || []) {
    const tokenMeta = tokenByAddress.get(String(log.address || "").toLowerCase());
    if (!tokenMeta) continue;
    const topics = log.topics || [];
    if (String(topics[0] || "").toLowerCase() !== TRANSFER_TOPIC || topics.length < 3) continue;
    const toAddr = topicToAddress(topics[2]);
    if (toAddr !== targetWallet) continue;
    try {
      const value = BigInt(log.data || "0x0");
      matchedSum += value;
      matchedSymbol = tokenMeta.symbol;
      payer = topicToAddress(topics[1]) || payer;
    } catch {
      // ignore malformed log
    }
  }

  if (matchedSum < minAtomic) {
    return {
      matched: false,
      reason: `Transferred amount ($${(Number(matchedSum) / 1e6).toFixed(2)}) is below minimum $${(Number(minAtomic) / 1e6).toFixed(2)} USD`,
    };
  }

  return {
    matched: true,
    symbol: matchedSymbol,
    payer,
    amountUsd: Number((Number(matchedSum) / 1e6).toFixed(2)),
  };
}

export async function verifyOnChainStablecoinOrder(
  { chain = "base", txHash },
  { fetchFn = fetch } = {}
) {
  const cleanChain = String(chain || "base").toLowerCase();
  const chainCfg = EVM_PAYMENT_CHAINS[cleanChain];
  if (!chainCfg) {
    return { ok: false, error: `Unsupported chain '${chain}'. Use base, arbitrum, polygon, ethereum, or optimism.` };
  }
  if (!isValidTxHash(txHash)) {
    return { ok: false, error: "Invalid txHash format. Expect 0x + 64 hex chars." };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 7000);
  try {
    const rpcRes = await fetchFn(chainCfg.rpc, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "eth_getTransactionReceipt",
        params: [txHash.trim()],
      }),
      signal: controller.signal,
    });
    const rpcJson = await rpcRes.json();
    const receipt = rpcJson?.result;
    if (!receipt) {
      return { ok: false, error: `Transaction receipt not found on ${chainCfg.name}. Wait for confirmation and retry.` };
    }
    const evalRes = evaluateReceiptLogs({ receipt, chainCfg, minAtomic: PRICING.kitMinAtomic });
    if (!evalRes.matched) {
      return { ok: false, error: evalRes.reason };
    }
    const token = issueOrderToken({
      payer: evalRes.payer,
      chain: cleanChain,
      txHash: txHash.trim(),
      amountUsd: evalRes.amountUsd,
    });
    return {
      ok: true,
      chain: chainCfg.name,
      symbol: evalRes.symbol,
      amountUsd: evalRes.amountUsd,
      payer: evalRes.payer,
      licenseKey: `PERPPULSE-PRO-${txHash.trim().slice(2, 10).toUpperCase()}`,
      downloadToken: token,
      downloadUrl: `/api/download-kit?token=${encodeURIComponent(token)}`,
    };
  } catch (err) {
    return { ok: false, error: `RPC verification error: ${err?.message || "timeout"}` };
  } finally {
    clearTimeout(timer);
  }
}
