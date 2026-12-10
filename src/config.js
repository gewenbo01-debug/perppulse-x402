/**
 * Configuration & Pricing Constants for PerpPulse x402.
 */

export const SERVICE_ID = "io.github.gewenbo01-debug/perppulse-x402";
export const SERVICE_NAME = "PerpPulse x402";
export const SERVICE_VERSION = "1.1.0";
export const CANONICAL_URL = process.env.CANONICAL_URL || "https://perppulse.psyverse.fun";
export const GITHUB_REPO_URL = "https://github.com/gewenbo01-debug/perppulse-x402";
export const GLAMA_CONNECTOR_URL = "https://glama.ai/mcp/connectors/io.github.gewenbo01-debug/perppulse-x402";

export const PAY_TO_ADDRESS = "0x240C74A953Fc04Fe8cD713c68b53e94d9b449F8C";
export const ENS_NAME = "gewenbo.eth";
export const BASE_USDC_ADDRESS = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913";
export const FACILITATOR_URL = process.env.X402_FACILITATOR_URL || "https://facilitator.payapi.market";
export const PAYMENT_PORTAL = "https://psyverse.fun/payment";
export const PAYPAL_KIT_URL = "https://paypal.me/gewenbo888/29";
export const LICENSE_SIGNING_SECRET =
  process.env.PERPPULSE_LICENSE_SECRET || "perppulse-psyverse-sovereign-kit-v1";

export const DEFAULT_PUBLIC_VAULT = "0xdfc24b077bc1425ad1dea75bcb6f8158e10df303";

export const PRICING = {
  perpStateUsd: 0.005,
  perpStateAtomic: "5000",
  openOrdersUsd: 0.005,
  openOrdersAtomic: "5000",
  tradeFillsUsd: 0.005,
  tradeFillsAtomic: "5000",
  portfolioUsd: 0.005,
  portfolioAtomic: "5000",
  fundingArbUsd: 0.01,
  fundingArbAtomic: "10000",
  kitUsd: 29,
  kitMinAtomic: 29_000_000n,
};

export const EVM_PAYMENT_CHAINS = {
  base: {
    name: "Base",
    chainId: 8453,
    rpc: "https://mainnet.base.org",
    tokens: { USDC: { address: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913", decimals: 6 } },
  },
  arbitrum: {
    name: "Arbitrum One",
    chainId: 42161,
    rpc: "https://arb1.arbitrum.io/rpc",
    tokens: {
      USDC: { address: "0xaf88d065e77c8cC2239327C5EDb3A432268e5831", decimals: 6 },
      USDT: { address: "0xFd086bC7CD5C481DCC9C85ebE478A1C0b69FCbb9", decimals: 6 },
    },
  },
  polygon: {
    name: "Polygon",
    chainId: 137,
    rpc: "https://polygon-bor-rpc.publicnode.com",
    tokens: {
      USDC: { address: "0x3c499c542cEF5E3811e1192ce70d8cC03d5c3359", decimals: 6 },
      USDT: { address: "0xc2132D05D31c914a87C6611C10748AEb04B58e8F", decimals: 6 },
    },
  },
  ethereum: {
    name: "Ethereum",
    chainId: 1,
    rpc: "https://ethereum-rpc.publicnode.com",
    tokens: {
      USDC: { address: "0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48", decimals: 6 },
      USDT: { address: "0xdAC17F958D2ee523a2206206994597C13D831ec7", decimals: 6 },
    },
  },
  optimism: {
    name: "Optimism",
    chainId: 10,
    rpc: "https://mainnet.optimism.io",
    tokens: {
      USDC: { address: "0x0b2C639c533813f4Aa9D7837CAf62653d097Ff85", decimals: 6 },
      USDT: { address: "0x94b008aA00579c1307B0EF2c499aD98a8ce58e58", decimals: 6 },
    },
  },
};

export const GUIDE_SLUGS = [
  "hyperliquid-funding-arbitrage",
  "perp-liquidation-distance-calculator",
  "hyperliquid-orderbook-slippage-api",
  "cash-and-carry-funding-apy",
  "x402-hyperliquid-agent-mcp",
];
