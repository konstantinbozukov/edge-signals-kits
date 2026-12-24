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
  verdict: TradePreflightVerdict;
  disclaimer?: string;
  summary?: string;
  [key: string]: unknown;
}

export interface GasMultiResponse {
  chains?: Record<string, Record<string, unknown>>;
  disclaimer?: string;
  [key: string]: unknown;
}

export interface TokenHistoryResponse {
  id?: string;
  hours?: number;
  disclaimer?: string;
  [key: string]: unknown;
}

export interface SellerVetResponse {
  verdict: SellerVetVerdict;
  score: number;
  disclaimer?: string;
  summary?: string;
  [key: string]: unknown;
}