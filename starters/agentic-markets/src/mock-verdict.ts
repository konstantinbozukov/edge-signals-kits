import type { TokenVerdictBand, TokenVerdictResponse } from "./types.js";

const MOCK_PROFILES: Record<
  TokenVerdictBand,
  Omit<TokenVerdictResponse, "disclaimer">
> = {
  SAFE: {
    grade: "A",
    band: "SAFE",
    score: 92,
    reasons: ["Dry-run: mock scanner OK", "Listed on DEX"],
    summary: "SAFE — grade A (score 92/100) [dry-run]",
  },
  CAUTION: {
    grade: "C",
    band: "CAUTION",
    score: 55,
    reasons: ["Dry-run: elevated sell tax", "Low liquidity"],
    summary: "CAUTION — grade C (score 55/100) [dry-run]",
  },
  AVOID: {
    grade: "F",
    band: "AVOID",
    score: 12,
    reasons: ["Dry-run: honeypot flag", "Unverified contract"],
    summary: "AVOID — grade F (score 12/100) [dry-run]",
  },
};

const DISCLAIMER =
  "Dry-run mock only — not financial advice. Set EDGE_SIGNALS_MODE=live for paid Token Verdict on Base.";

export function mockTokenVerdict(
  band: TokenVerdictBand = "SAFE",
): TokenVerdictResponse {
  const profile = MOCK_PROFILES[band];
  return { ...profile, disclaimer: DISCLAIMER };
}

export function mockBandFromEnv(): TokenVerdictBand {
  const raw = (process.env.MOCK_VERDICT_BAND ?? "SAFE").toUpperCase();
  if (raw === "SAFE" || raw === "CAUTION" || raw === "AVOID") return raw;
  return "SAFE";
}