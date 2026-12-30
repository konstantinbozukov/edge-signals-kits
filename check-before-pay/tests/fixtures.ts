/** Live OpenAPI `example` payloads (Pathmint + Edge Signals). */

import { BASE_CHAIN_EIP155, BASE_USDC_ASSET } from "../src/catalog.js";

export const PATHMINT_SELLER_VET_EXAMPLE = {
  ok: true,
  shop: "pathmint",
  route: "/v1/seller/vet",
  product: "pathmint-seller-vet",
  vet_verdict: "CAUTION",
  score: 55,
  flags: ["no_outside_settlements"],
  checked_at: "2026-08-08T12:00:00.000Z",
} as const;

export const PATHMINT_PING_EXAMPLE = {
  product: "pathmint-ping",
  path_id: "x402-ping",
  live: true,
  dead: false,
  http_status: 402,
} as const;

export const EDGE_TOKEN_VERDICT_EXAMPLE = {
  product: "edge-signals-token-verdict",
  grade: "A",
  band: "SAFE",
  score: 92,
  reasons: ["On scanner trust list (+5)", "Listed on DEX"],
  summary: "SAFE — grade A (score 92/100)",
  disclaimer:
    "Not financial advice. Heuristic grades from public scanner and on-chain reads; data may be incomplete, stale, or wrong. Do your own research.",
} as const;

export const EDGE_TOKEN_RISK_EXAMPLE = {
  product: "edge-signals-token-risk",
  verdict: "ok",
  risks: [],
  flags: { isHoneypot: false },
  summary: "OK — no critical honeypot/blacklist/sell-lock flags from scanner",
} as const;

const DEFAULT_PAY_TO = "0x0000000000000000000000000000000000000001";
const USDC_EXTRA = { name: "USD Coin", version: "2" } as const;

export function x402AcceptBody(
  amountUsd: number,
  opts?: {
    payTo?: string;
    network?: string;
    asset?: string;
    extraAccepts?: Array<{
      amountUsd: number;
      network?: string;
      asset?: string;
      payTo?: string;
    }>;
  },
) {
  const atomic = BigInt(Math.round(amountUsd * 1_000_000));
  const accept = {
    scheme: "exact" as const,
    amount: atomic.toString(),
    network: opts?.network ?? BASE_CHAIN_EIP155,
    asset: opts?.asset ?? BASE_USDC_ASSET,
    payTo: opts?.payTo ?? DEFAULT_PAY_TO,
    maxTimeoutSeconds: 300,
    extra: { ...USDC_EXTRA },
  };
  const extraAccepts = (opts?.extraAccepts ?? []).map((e) => {
    const a = BigInt(Math.round(e.amountUsd * 1_000_000));
    return {
      scheme: "exact" as const,
      amount: a.toString(),
      network: e.network ?? BASE_CHAIN_EIP155,
      asset: e.asset ?? BASE_USDC_ASSET,
      payTo: e.payTo ?? DEFAULT_PAY_TO,
      maxTimeoutSeconds: 300,
      extra: { ...USDC_EXTRA },
    };
  });
  return {
    x402Version: 1 as const,
    accepts: [accept, ...extraAccepts],
  };
}