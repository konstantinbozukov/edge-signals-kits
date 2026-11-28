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

export type EdgeSignalsMode = "dry-run" | "live";

export interface AgentConfig {
  mode: EdgeSignalsMode;
  allowMainnet: boolean;
  network: string;
  spendCapPerCallUsdc: number;
  spendCapSessionUsdc: number;
  edgeSignalsChain: string;
  edgeSignalsBaseUrl: string;
  payerPrivateKey?: string;
}

export interface SwapDecision {
  token: string;
  chain: string;
  verdict: TokenVerdictResponse;
  allowSwap: boolean;
  simulatedSwap?: { status: "executed" | "skipped"; note: string };
}