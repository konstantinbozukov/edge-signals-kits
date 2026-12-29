export type TokenVerdictBand = "SAFE" | "CAUTION" | "AVOID";
export type TokenVerdictGrade = "A" | "B" | "C" | "D" | "F";

export interface TokenVerdictResponse {
  grade: TokenVerdictGrade;
  band: TokenVerdictBand;
  score: number;
  reasons: string[];
  disclaimer: string;
  summary?: string;
}

export type FetchLike = (
  input: RequestInfo | URL,
  init?: RequestInit,
) => Promise<Response>;

export const LAST_VERDICT_KEY = "edgeSignals:lastTokenVerdict";

export type TradePreflightVerdict = "GO" | "CAUTION" | "BLOCK";
export type SellerVetVerdict = "TRUSTED" | "CAUTION" | "FAIL";

export interface TradePreflightResponse {
  preflight_verdict: TradePreflightVerdict;
  verdict: TradePreflightVerdict;
  ok?: boolean;
  blockers?: string[];
  warnings?: string[];
  checked_at?: string;
  disclaimer?: string;
  summary?: string;
  [key: string]: unknown;
}

export interface GasMultiResponse {
  product?: string;
  generatedAt?: string;
  unit?: string;
  chains?: Record<string, Record<string, unknown>>;
  disclaimer?: string;
  [key: string]: unknown;
}

export interface TokenHistoryResponse {
  product?: string;
  query?: string;
  hours?: number;
  changePct?: number;
  count?: number;
  disclaimer?: string;
  [key: string]: unknown;
}

export interface SellerVetResponse {
  vet_verdict: SellerVetVerdict;
  verdict: SellerVetVerdict;
  score: number;
  flags?: string[];
  checked_at?: string;
  disclaimer?: string;
  summary?: string;
  [key: string]: unknown;
}