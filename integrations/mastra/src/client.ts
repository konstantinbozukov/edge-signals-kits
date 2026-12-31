import {
  PATHMINT_BASE,
  SIGNALS_BASE,
  withRef,
} from "./catalog.js";
import { parseSellerVet, parseTradePreflight } from "./parse-response.js";
import { readResponseJsonLimited } from "./read-response-json.js";
import type { FetchLike } from "./safe-fetch.js";

let fetchFn: FetchLike | null = null;

export function setPaidFetch(fn: FetchLike): void {
  fetchFn = fn;
}

export function getPaidFetch(): FetchLike {
  if (!fetchFn) {
    throw new Error(
      "Paid fetch not configured. Call createEdgeSignalsMastraTools() or setPaidFetch().",
    );
  }
  return fetchFn;
}

export function buildTokenVerdictBatchUrl(
  tokens: string | string[],
  chain = "base",
): string {
  const list = typeof tokens === "string" ? tokens : tokens.join(",");
  const url = new URL("/v1/token-verdict/batch", SIGNALS_BASE);
  url.searchParams.set("ref", "mastra");
  url.searchParams.set("tokens", list);
  url.searchParams.set("chain", chain);
  return url.toString();
}

export async function fetchTokenVerdictBatch(
  tokens: string | string[],
  chain = "base",
): Promise<Record<string, unknown>> {
  const res = await getPaidFetch()(buildTokenVerdictBatchUrl(tokens, chain));
  if (!res.ok) throw new Error(`Token verdict batch HTTP ${res.status}`);
  return readResponseJsonLimited(res);
}

export function buildTradePreflightUrl(
  token: string,
  chain = "base",
  wallet?: string,
): string {
  const url = new URL("/v1/trade/preflight", SIGNALS_BASE);
  url.searchParams.set("ref", "mastra");
  url.searchParams.set("token", token);
  url.searchParams.set("chain", chain);
  if (wallet) url.searchParams.set("wallet", wallet);
  return url.toString();
}

export async function fetchTradePreflight(
  token: string,
  chain = "base",
  wallet?: string,
): Promise<Record<string, unknown>> {
  const res = await getPaidFetch()(buildTradePreflightUrl(token, chain, wallet));
  if (!res.ok) throw new Error(`Trade preflight HTTP ${res.status}`);
  return parseTradePreflight(await readResponseJsonLimited(res));
}

export function buildSellerVetUrl(endpointUrl: string): string {
  const url = new URL("/v1/seller/vet", PATHMINT_BASE);
  url.searchParams.set("ref", "mastra");
  url.searchParams.set("url", endpointUrl);
  return url.toString();
}

export async function fetchSellerVet(
  endpointUrl: string,
): Promise<Record<string, unknown>> {
  const res = await getPaidFetch()(buildSellerVetUrl(endpointUrl));
  if (!res.ok) throw new Error(`Seller vet HTTP ${res.status}`);
  return parseSellerVet(await readResponseJsonLimited(res));
}

export function buildPayClearanceCompileUrl(): string {
  return withRef(PATHMINT_BASE, "/v1/paths/x402-pay-clearance/compile");
}

export async function fetchPayClearanceCompile(
  body: Record<string, unknown>,
): Promise<Record<string, unknown>> {
  const res = await getPaidFetch()(buildPayClearanceCompileUrl(), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`Pay clearance compile HTTP ${res.status}`);
  return readResponseJsonLimited(res);
}