/** Live OpenAPI prices (signals.edge.report + pathmint.edge.report). */
export const SIGNALS_BASE = "https://signals.edge.report";
export const PATHMINT_BASE = "https://pathmint.edge.report";
export const REF_QUERY = "mastra";
export const ENV_PAYER_KEY = "X402_PAYER_PRIVATE_KEY";

export const BASE_CHAIN_EIP155 = "eip155:8453";
export const BASE_USDC_ASSET =
  "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913";

/** Fixed USD prices from live x-payment-info. */
export const CATALOG_USD = {
  "edge-token-verdict-batch": 0.16,
  "edge-trade-preflight": 0.05,
  "pathmint-seller-vet": 0.08,
  "pathmint-pay-clearance": 0.25,
} as const;

export type PaidSku = keyof typeof CATALOG_USD;

export function withRef(base: string, path: string): string {
  const url = new URL(path, base);
  url.searchParams.set("ref", REF_QUERY);
  return url.toString();
}