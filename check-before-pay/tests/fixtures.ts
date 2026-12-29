/** Live OpenAPI `example` payloads (Pathmint + Edge Signals). */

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

export function x402AcceptBody(amountUsd: number) {
  const atomic = BigInt(Math.round(amountUsd * 1_000_000));
  return {
    accepts: [
      {
        amount: atomic.toString(),
        network: "eip155:8453",
        asset: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913",
      },
    ],
  };
}