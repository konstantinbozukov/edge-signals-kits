export const SIGNALS_BASE = "https://signals.edge.report";
export const PATHMINT_BASE = "https://pathmint.edge.report";
export const REF_QUERY = "check-before-pay";

/** x402 USDC on Base (from live shop OpenAPI). */
export const BASE_CHAIN_EIP155 = "eip155:8453";
export const BASE_USDC_ASSET =
  "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913";

/** Fixed catalog prices (USD) from live OpenAPI / x-payment-info. */
export const CATALOG_USD = {
  "pathmint-ping": 0.01,
  "pathmint-seller-vet": 0.08,
  "pathmint-pay-clearance": 0.25,
  "edge-token-risk": 0.001,
  "edge-token-verdict": 0.01,
} as const;

export type CheckKind = keyof typeof CATALOG_USD;

export const PAY_CLEARANCE_MIN_STAKE_USD = 0.5;
export const TOKEN_VERDICT_MIN_TRADE_USD = 1;

export const DEFAULT_MAX_SPEND_USDC = 0.1;
export const DEFAULT_TIMEOUT_MS = 30_000;

export const ENV_MAX_SPEND = "CHECK_BEFORE_PAY_MAX_SPEND_USDC";
export const ENV_PAYER_KEY = "X402_PAYER_PRIVATE_KEY";