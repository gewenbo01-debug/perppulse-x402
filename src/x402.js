/**
 * x402 Payment Required (v2 + v1 normalized) verification & settlement via PayAI Facilitator on Base Mainnet.
 */

import { BASE_USDC_ADDRESS, FACILITATOR_URL, PAYMENT_PORTAL, PAY_TO_ADDRESS } from "./config.js";

export function buildPaymentRequirements({ amountAtomic, resourceUrl, description }) {
  return {
    scheme: "exact",
    network: "eip155:8453",
    amount: String(amountAtomic),
    asset: BASE_USDC_ADDRESS,
    payTo: PAY_TO_ADDRESS,
    maxTimeoutSeconds: 120,
    extra: {
      name: "USD Coin",
      version: "2",
      resource: resourceUrl,
      description,
    },
  };
}

export function buildPaymentRequiredBody({
  amountAtomic,
  resourceUrl,
  description,
  routePath = "/api/funding-arb",
}) {
  const requirements = buildPaymentRequirements({ amountAtomic, resourceUrl, description });
  const priceUsd = (Number(amountAtomic) / 1e6).toFixed(4).replace(/0+$/, "").replace(/\.$/, "");
  const isState = routePath.includes("perp-state");
  const isOrders = routePath.includes("open-orders");
  const isFills = routePath.includes("trade-fills");
  const isAddressRoute = isState || isOrders || isFills;

  const queryParams = isAddressRoute
    ? isFills
      ? { address: "0xdfc24b077bc1425ad1dea75bcb6f8158e10df303", limit: 50 }
      : { address: "0xdfc24b077bc1425ad1dea75bcb6f8158e10df303" }
    : { coin: "BTC", tradeSizeUsd: 25000, side: "long", minOiUsd: 250000 };

  const outputExample = isOrders
    ? {
        ok: true,
        address: "0xdfc24b077bc1425ad1dea75bcb6f8158e10df303",
        openOrderCount: 4,
        totalRestingNotionalUsd: 125400,
        orders: [{ coin: "BTC", side: "BUY", limitPx: 98100, distanceToMidBps: -32.5, sz: 0.5 }],
      }
    : isFills
    ? {
        ok: true,
        address: "0xdfc24b077bc1425ad1dea75bcb6f8158e10df303",
        returnedCount: 25,
        totalVolumeUsd: 420500,
        totalClosedPnlUsd: 1842.5,
        makerFillRatioPct: 68,
      }
    : isState
    ? {
        ok: true,
        address: "0xdfc24b077bc1425ad1dea75bcb6f8158e10df303",
        accountValueUsd: 3985980.8,
        marginUtilizationPct: 0.01,
        healthScore: 98,
        verdict: "HEALTHY",
      }
    : {
        ok: true,
        coin: "BTC",
        fundingAprPct: 10.95,
        slippageBps: 0.9,
        executionScore: 96,
        topPositiveCarry: [],
      };

  const querySchema = isAddressRoute
    ? {
        type: "object",
        properties: {
          address: { type: "string", description: "Hyperliquid EVM address (0x + 40 hex chars)" },
          ...(isFills ? { limit: { type: "number", description: "Max fills to return (1-200, default 50)" } } : {}),
        },
        required: ["address"],
      }
    : {
        type: "object",
        properties: {
          coin: { type: "string", description: "Perp symbol e.g. BTC, ETH, SOL, HYPE" },
          tradeSizeUsd: { type: "number", description: "Order notional in USD (default 25000)" },
          side: { type: "string", description: "long or short" },
          minOiUsd: { type: "number", description: "Minimum Open Interest USD filter (default 250000)" },
        },
      };

  return {
    x402Version: 2,
    error: "Payment Required",
    message: `This endpoint requires $${priceUsd} USDC on Base (eip155:8453) via x402.`,
    resource: {
      url: resourceUrl,
      description,
      mimeType: "application/json",
    },
    accepts: [requirements],
    extensions: {
      bazaar: {
        name: "PerpPulse x402",
        discoverable: true,
        category: "finance",
        tags: [
          "hyperliquid",
          "funding-arbitrage",
          "open-orders",
          "trade-fills",
          "perpetual-futures",
          "liquidation-monitor",
          "l2-orderbook",
          "base-usdc",
          "mcp",
          "x402",
        ],
        info: {
          input: {
            type: "http",
            method: "GET",
            queryParams,
            headers: {
              "PAYMENT-SIGNATURE": "x402 EIP-3009 USDC payment signature (Base mainnet)",
            },
          },
          output: {
            type: "json",
            example: outputExample,
          },
        },
        schema: {
          $schema: "https://json-schema.org/draft/2020-12/schema",
          type: "object",
          properties: {
            input: {
              type: "object",
              properties: {
                method: { type: "string", const: "GET" },
                queryParams: querySchema,
              },
              required: ["method"],
            },
            output: {
              type: "object",
              properties: { type: { type: "string", const: "json" }, example: { type: "object" } },
            },
          },
        },
      },
    },
    human_fallback: {
      payment_portal: PAYMENT_PORTAL,
      ens: "gewenbo.eth",
      wallet: PAY_TO_ADDRESS,
      note: "For the $29 PerpPulse Quant & Funding-Arb Bot Kit ZIP, visit https://perppulse.psyverse.fun/#checkout or https://psyverse.fun/payment.",
    },
  };
}

export function encodeBase64Json(obj) {
  return Buffer.from(JSON.stringify(obj), "utf8").toString("base64");
}

export function extractPaymentHeader(headers = {}) {
  const normalized = {};
  for (const [k, v] of Object.entries(headers || {})) {
    normalized[k.toLowerCase()] = Array.isArray(v) ? v[0] : v;
  }
  const rawV2 = normalized["payment-signature"] || "";
  const rawV1 = normalized["x-payment"] || "";
  const raw = rawV2 || rawV1;
  if (!raw || typeof raw !== "string") return null;
  try {
    const trimmed = raw.trim();
    const jsonText = trimmed.startsWith("{")
      ? trimmed
      : Buffer.from(trimmed, "base64").toString("utf8");
    const parsed = JSON.parse(jsonText);
    if (!parsed || typeof parsed !== "object") return null;
    return { version: Number(parsed.x402Version || (rawV2 ? 2 : 1)), payload: parsed };
  } catch {
    return { __malformed: true };
  }
}

export async function verifyAndSettleX402({
  headers,
  amountAtomic,
  resourceUrl,
  description,
  routePath,
  preVerifyFn,
  fetchFn = fetch,
}) {
  const challengeBody = buildPaymentRequiredBody({
    amountAtomic,
    resourceUrl,
    description,
    routePath,
  });
  const extracted = extractPaymentHeader(headers);

  if (!extracted || extracted.__malformed) {
    return {
      paid: false,
      status: 402,
      headers: {
        "PAYMENT-REQUIRED": encodeBase64Json(challengeBody),
        "Access-Control-Expose-Headers": "PAYMENT-REQUIRED, PAYMENT-RESPONSE, X-PAYMENT-RESPONSE",
      },
      body: extracted?.__malformed
        ? { ...challengeBody, error: "Malformed payment header" }
        : challengeBody,
    };
  }

  if (typeof preVerifyFn === "function") {
    const preCheck = await preVerifyFn();
    if (preCheck && preCheck.ok === false) {
      return {
        paid: false,
        status: preCheck.status || 400,
        headers: {},
        body: { ok: false, error: preCheck.error || "Invalid request input before settlement" },
      };
    }
  }

  const version = extracted.version;
  const payloadObj = extracted.payload;
  const requirements = buildPaymentRequirements({ amountAtomic, resourceUrl, description });
  const normalizedPayload =
    version === 2 && !payloadObj.accepted
      ? {
          ...payloadObj,
          x402Version: 2,
          accepted: requirements,
        }
      : payloadObj;

  const paymentRequirements =
    version === 1
      ? {
          scheme: "exact",
          network: "base",
          maxAmountRequired: String(amountAtomic),
          resource: resourceUrl,
          description,
          mimeType: "application/json",
          payTo: PAY_TO_ADDRESS,
          maxTimeoutSeconds: 120,
          asset: BASE_USDC_ADDRESS,
          extra: { name: "USD Coin", version: "2" },
        }
      : requirements;

  try {
    const facilitatorPayload = JSON.stringify({
      x402Version: version,
      paymentPayload: normalizedPayload,
      paymentRequirements,
    });

    const verifyRes = await fetchFn(`${FACILITATOR_URL}/verify`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: facilitatorPayload,
    });
    const verifyJson = await verifyRes.json().catch(() => ({}));
    if (!verifyRes.ok || !verifyJson.isValid) {
      return {
        paid: false,
        status: 402,
        headers: {
          "PAYMENT-REQUIRED": encodeBase64Json(challengeBody),
          "Access-Control-Expose-Headers": "PAYMENT-REQUIRED, PAYMENT-RESPONSE, X-PAYMENT-RESPONSE",
        },
        body: {
          ...challengeBody,
          error: "Payment verification failed",
          invalidReason: verifyJson.invalidReason || verifyJson.error || `HTTP ${verifyRes.status}`,
        },
      };
    }

    const settleRes = await fetchFn(`${FACILITATOR_URL}/settle`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: facilitatorPayload,
    });
    const settleJson = await settleRes.json().catch(() => ({}));
    if (!settleRes.ok || settleJson.success === false) {
      return {
        paid: false,
        status: 402,
        headers: {
          "PAYMENT-REQUIRED": encodeBase64Json(challengeBody),
          "Access-Control-Expose-Headers": "PAYMENT-REQUIRED, PAYMENT-RESPONSE, X-PAYMENT-RESPONSE",
        },
        body: {
          ...challengeBody,
          error: "Payment settlement failed",
          invalidReason: settleJson.errorReason || settleJson.error || `HTTP ${settleRes.status}`,
        },
      };
    }

    const encodedReceipt = encodeBase64Json({
      success: true,
      transaction: settleJson.transaction || settleJson.txHash || "",
      network: "eip155:8453",
      payer: settleJson.payer || verifyJson.payer || "",
    });
    return {
      paid: true,
      payer: settleJson.payer || verifyJson.payer || "",
      transaction: settleJson.transaction || settleJson.txHash || "",
      headers: {
        "PAYMENT-RESPONSE": encodedReceipt,
        "X-PAYMENT-RESPONSE": encodedReceipt,
        "Access-Control-Expose-Headers": "PAYMENT-REQUIRED, PAYMENT-RESPONSE, X-PAYMENT-RESPONSE",
      },
    };
  } catch (err) {
    return {
      paid: false,
      status: 502,
      headers: {},
      body: { ok: false, error: `Facilitator unreachable: ${err?.message || "network error"}` },
    };
  }
}
