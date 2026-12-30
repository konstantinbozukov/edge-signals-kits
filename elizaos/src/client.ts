import type {
  FetchLike,
  GasMultiResponse,
  SellerVetResponse,
  TokenHistoryResponse,
  TokenVerdictResponse,
  TradePreflightResponse,
} from "./types.js";
import { parseSellerVet, parseTradePreflight } from "./parse-response.js";
import { readResponseJsonLimited } from "./read-response-json.js";

const BASE = "https://signals.edge.report";
export const PATHMINT_BASE = "https://pathmint.edge.report";

let fetchFn: FetchLike | null = null;

export function setEdgeSignalsFetch(fn: FetchLike): void {
  fetchFn = fn;
}

export function getEdgeSignalsFetch(): FetchLike {
  if (!fetchFn) {
    throw new Error(
      "Edge Signals fetch not configured. Set X402_PAYER_PRIVATE_KEY in plugin init or call setEdgeSignalsFetch in tests.",
    );
  }
  return fetchFn;
}

export function buildTokenVerdictUrl(token: string, chain = "base"): string {
  const url = new URL("/v1/token-verdict", BASE);
  url.searchParams.set("token", token);
  url.searchParams.set("chain", chain);
  return url.toString();
}

export async function fetchTokenVerdict(
  token: string,
  chain = "base",
): Promise<TokenVerdictResponse> {
  const res = await getEdgeSignalsFetch()(buildTokenVerdictUrl(token, chain));
  if (!res.ok) throw new Error(`Token Verdict HTTP ${res.status}`);
  return await readResponseJsonLimited<TokenVerdictResponse>(res);
}

export function extractErc20Address(text: string): string | null {
  const match = text.match(/0x[a-fA-F0-9]{40}/);
  return match?.[0] ?? null;
}

export function buildTradePreflightUrl(
  token: string,
  chain = "base",
  wallet?: string,
): string {
  const url = new URL("/v1/trade/preflight", BASE);
  url.searchParams.set("token", token);
  url.searchParams.set("chain", chain);
  if (wallet) url.searchParams.set("wallet", wallet);
  return url.toString();
}

export async function fetchTradePreflight(
  token: string,
  chain = "base",
  wallet?: string,
): Promise<TradePreflightResponse> {
  const res = await getEdgeSignalsFetch()(
    buildTradePreflightUrl(token, chain, wallet),
  );
  if (!res.ok) throw new Error(`Trade preflight HTTP ${res.status}`);
  const body = await readResponseJsonLimited<unknown>(res);
  return parseTradePreflight(body) as TradePreflightResponse;
}

export function buildGasMultiUrl(chains?: string): string {
  const url = new URL("/v1/gas/multi", BASE);
  if (chains) url.searchParams.set("chains", chains);
  return url.toString();
}

export async function fetchGasMulti(chains?: string): Promise<GasMultiResponse> {
  const target = buildGasMultiUrl(chains);
  const res = await getEdgeSignalsFetch()(target);
  if (!res.ok) throw new Error(`Gas multi HTTP ${res.status}`);
  return await readResponseJsonLimited<GasMultiResponse>(res);
}

export function buildTokenHistoryUrl(id?: string, hours?: number): string {
  const url = new URL("/v1/token/history", BASE);
  if (id) url.searchParams.set("id", id);
  if (hours != null) url.searchParams.set("hours", String(hours));
  return url.toString();
}

export async function fetchTokenHistory(
  id?: string,
  hours?: number,
): Promise<TokenHistoryResponse> {
  const target = buildTokenHistoryUrl(id, hours);
  const res = await getEdgeSignalsFetch()(target);
  if (!res.ok) throw new Error(`Token history HTTP ${res.status}`);
  return await readResponseJsonLimited<TokenHistoryResponse>(res);
}

export function buildSellerVetUrl(endpointUrl: string): string {
  const url = new URL("/v1/seller/vet", PATHMINT_BASE);
  url.searchParams.set("url", endpointUrl);
  return url.toString();
}

export async function fetchSellerVet(
  endpointUrl: string,
): Promise<SellerVetResponse> {
  const res = await getEdgeSignalsFetch()(buildSellerVetUrl(endpointUrl));
  if (!res.ok) throw new Error(`Seller vet HTTP ${res.status}`);
  const body = await readResponseJsonLimited<unknown>(res);
  return parseSellerVet(body) as SellerVetResponse;
}

export function buildTokenVerdictBatchUrl(
  tokens: string | string[],
  chain = "base",
): string {
  const list = typeof tokens === "string" ? tokens : tokens.join(",");
  const url = new URL("/v1/token-verdict/batch", BASE);
  url.searchParams.set("tokens", list);
  url.searchParams.set("chain", chain);
  return url.toString();
}

export async function fetchTokenVerdictBatch(
  tokens: string | string[],
  chain = "base",
): Promise<Record<string, unknown>> {
  const target = buildTokenVerdictBatchUrl(tokens, chain);
  const res = await getEdgeSignalsFetch()(target);
  if (!res.ok) throw new Error(`Token verdict batch HTTP ${res.status}`);
  return await readResponseJsonLimited<Record<string, unknown>>(res);
}

export function buildPayClearanceCompileUrl(): string {
  return new URL(
    "/v1/paths/x402-pay-clearance/compile",
    PATHMINT_BASE,
  ).toString();
}

export async function fetchPayClearanceCompile(
  body: Record<string, unknown>,
): Promise<Record<string, unknown>> {
  const res = await getEdgeSignalsFetch()(buildPayClearanceCompileUrl(), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`Pay clearance compile HTTP ${res.status}`);
  return await readResponseJsonLimited<Record<string, unknown>>(res);
}

export function buildLiveSellerCompileUrl(): string {
  return new URL(
    "/v1/paths/x402-live-seller/compile",
    PATHMINT_BASE,
  ).toString();
}

export async function fetchLiveSellerCompile(
  body: Record<string, unknown>,
): Promise<Record<string, unknown>> {
  const res = await getEdgeSignalsFetch()(buildLiveSellerCompileUrl(), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`Live seller compile HTTP ${res.status}`);
  return await readResponseJsonLimited<Record<string, unknown>>(res);
}

export function buildMerchantTruthCompileUrl(): string {
  return new URL(
    "/v1/paths/x402-merchant-truth/compile",
    PATHMINT_BASE,
  ).toString();
}

export async function fetchMerchantTruthCompile(
  body: Record<string, unknown>,
): Promise<Record<string, unknown>> {
  const res = await getEdgeSignalsFetch()(buildMerchantTruthCompileUrl(), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`Merchant truth compile HTTP ${res.status}`);
  return await readResponseJsonLimited<Record<string, unknown>>(res);
}