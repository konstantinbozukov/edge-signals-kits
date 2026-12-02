import { mockBandFromEnv, mockTokenVerdict } from "./mock-verdict.js";
import { readResponseJsonLimited } from "./read-response-json.js";
import type { AgentConfig, FetchLike, TokenVerdictResponse } from "./types.js";

export function buildTokenVerdictUrl(
  baseUrl: string,
  token: string,
  chain: string,
): string {
  const url = new URL("/v1/token-verdict", baseUrl);
  url.searchParams.set("token", token);
  url.searchParams.set("chain", chain);
  return url.toString();
}

export function buildCatalogUrl(baseUrl: string): string {
  return new URL("/v1/catalog", baseUrl).toString();
}

export async function fetchTokenVerdict(
  config: AgentConfig,
  fetchFn: FetchLike | null,
  token: string,
): Promise<TokenVerdictResponse> {
  if (config.mode === "dry-run") {
    return mockTokenVerdict(mockBandFromEnv());
  }

  if (!fetchFn) {
    throw new Error("Live mode requires an x402 payment fetch.");
  }

  const url = buildTokenVerdictUrl(
    config.edgeSignalsBaseUrl,
    token,
    config.edgeSignalsChain,
  );
  const res = await fetchFn(url);
  if (!res.ok) {
    throw new Error(`Token Verdict HTTP ${res.status}`);
  }
  return await readResponseJsonLimited<TokenVerdictResponse>(res);
}