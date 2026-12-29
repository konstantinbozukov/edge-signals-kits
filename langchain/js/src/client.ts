import { createSafeFetch, type SafeFetchOptions } from "./safe-fetch.js";
import { parseSellerVet, parseTradePreflight } from "./parse-response.js";
import { readResponseJsonLimited } from "./read-response-json.js";

export const SIGNALS_BASE = "https://signals.edge.report";
export const PATHMINT_BASE = "https://pathmint.edge.report";

export const EDGE_SIGNALS_KITS_REF = "edge-signals-kits";

export type TokenVerdictBand = "SAFE" | "CAUTION" | "AVOID";
export type TokenVerdictGrade = "A" | "B" | "C" | "D" | "F";

export interface TokenVerdictResponse {
  product?: string;
  grade: TokenVerdictGrade;
  band: TokenVerdictBand;
  score: number;
  reasons: string[];
  disclaimer: string;
  summary?: string;
  metrics?: Record<string, unknown>;
}

export type FetchLike = (
  input: RequestInfo | URL,
  init?: RequestInit,
) => Promise<Response>;

export type TradePreflightVerdict = "GO" | "CAUTION" | "BLOCK";
export type SellerVetVerdict = "TRUSTED" | "CAUTION" | "FAIL";

export interface TradePreflightResponse {
  preflight_verdict: TradePreflightVerdict;
  /** Convenience alias of `preflight_verdict` for 0.1.2 callers. */
  verdict: TradePreflightVerdict;
  ok?: boolean;
  shop?: string;
  route?: string;
  product?: string;
  token?: string;
  chain?: string;
  wallet?: string | null;
  blockers?: string[];
  warnings?: string[];
  checked_at?: string;
  disclaimer?: string;
  summary?: string;
  gas?: Record<string, unknown>;
  tokenVerdict?: Record<string, unknown>;
  walletReadiness?: Record<string, unknown>;
  [key: string]: unknown;
}

export interface GasMultiChainFees {
  ok?: boolean;
  chainId?: number;
  blockNumber?: number;
  blockTimestamp?: string;
  baseFeePerGasGwei?: string;
  maxPriorityFeePerGasGwei?: string;
  gasPriceGwei?: string;
  [key: string]: unknown;
}

export interface GasMultiResponse {
  product?: string;
  version?: number;
  generatedAt?: string;
  cached?: boolean;
  ageSec?: number;
  unit?: string;
  chains?: Record<string, GasMultiChainFees>;
  cheapest_l2_by_gasPrice?: string;
  notes?: string[];
  disclaimer?: string;
  [key: string]: unknown;
}

export interface TokenHistoryResponse {
  product?: string;
  version?: number;
  /** CoinGecko id or contract echoed from the request (`id` query param). */
  query?: string;
  hours?: number;
  interval?: string;
  currency?: string;
  count?: number;
  changePct?: number;
  source?: string;
  cached?: boolean;
  cacheTtlSec?: number;
  minUsd?: number;
  maxUsd?: number;
  series?: Array<Record<string, unknown>>;
  disclaimer?: string;
  [key: string]: unknown;
}

export interface SellerVetResponse {
  vet_verdict: SellerVetVerdict;
  /** Convenience alias of `vet_verdict` for 0.1.2 callers. */
  verdict: SellerVetVerdict;
  score: number;
  flags?: string[];
  ok?: boolean;
  shop?: string;
  route?: string;
  product?: string;
  checked_at?: string;
  url?: string;
  disclaimer?: string;
  reasons?: string[];
  summary?: string;
  [key: string]: unknown;
}

export interface TokenVerdictClientOptions {
  /** Injectable fetch (e.g. `wrapFetchWithPayment(createSafeFetch(fetch), x402Client)`). */
  fetchFn?: FetchLike;
  baseUrl?: string;
  pathmintBaseUrl?: string;
  /** When true (default), applies {@link createSafeFetch} unless `fetchFn` is provided. */
  hardenFetch?: boolean;
  safeFetch?: SafeFetchOptions;
}

export function buildTokenVerdictUrl(
  token: string,
  chain = "base",
  baseUrl = SIGNALS_BASE,
): string {
  const url = new URL("/v1/token-verdict", baseUrl);
  url.searchParams.set("token", token);
  url.searchParams.set("chain", chain);
  return url.toString();
}

export async function fetchTokenVerdict(
  token: string,
  options: TokenVerdictClientOptions & { chain?: string } = {},
): Promise<TokenVerdictResponse> {
  const baseFetch = options.fetchFn ?? globalThis.fetch.bind(globalThis);
  const fetchFn =
    options.hardenFetch === false
      ? baseFetch
      : createSafeFetch(baseFetch, options.safeFetch);
  const target = buildTokenVerdictUrl(token, options.chain, options.baseUrl);
  const res = await fetchFn(target, { method: "GET" });
  if (!res.ok) {
    throw new Error(`Token Verdict failed: HTTP ${res.status}`);
  }
  return (await readResponseJsonLimited<TokenVerdictResponse>(res));
}

export interface TradePreflightParams {
  token: string;
  chain?: string;
  wallet?: string;
  ref?: string;
}

export function buildTradePreflightUrl(
  params: TradePreflightParams,
  baseUrl = SIGNALS_BASE,
): string {
  const url = new URL("/v1/trade/preflight", baseUrl);
  url.searchParams.set("token", params.token);
  url.searchParams.set("chain", params.chain ?? "base");
  if (params.wallet) url.searchParams.set("wallet", params.wallet);
  if (params.ref) url.searchParams.set("ref", params.ref);
  return url.toString();
}

export async function fetchTradePreflight(
  params: TradePreflightParams,
  options: TokenVerdictClientOptions = {},
): Promise<TradePreflightResponse> {
  const baseFetch = options.fetchFn ?? globalThis.fetch.bind(globalThis);
  const fetchFn =
    options.hardenFetch === false
      ? baseFetch
      : createSafeFetch(baseFetch, options.safeFetch);
  const target = buildTradePreflightUrl(params, options.baseUrl);
  const res = await fetchFn(target, { method: "GET" });
  if (!res.ok) {
    throw new Error(`Trade preflight failed: HTTP ${res.status}`);
  }
  const body = await readResponseJsonLimited<unknown>(res);
  return parseTradePreflight(body) as TradePreflightResponse;
}

export interface GasMultiParams {
  chains?: string;
  ref?: string;
}

export function buildGasMultiUrl(
  params: GasMultiParams = {},
  baseUrl = SIGNALS_BASE,
): string {
  const url = new URL("/v1/gas/multi", baseUrl);
  if (params.chains) url.searchParams.set("chains", params.chains);
  if (params.ref) url.searchParams.set("ref", params.ref);
  return url.toString();
}

export async function fetchGasMulti(
  params: GasMultiParams = {},
  options: TokenVerdictClientOptions = {},
): Promise<GasMultiResponse> {
  const baseFetch = options.fetchFn ?? globalThis.fetch.bind(globalThis);
  const fetchFn =
    options.hardenFetch === false
      ? baseFetch
      : createSafeFetch(baseFetch, options.safeFetch);
  const target = buildGasMultiUrl(params, options.baseUrl);
  const res = await fetchFn(target, { method: "GET" });
  if (!res.ok) {
    throw new Error(`Gas multi failed: HTTP ${res.status}`);
  }
  return await readResponseJsonLimited<GasMultiResponse>(res);
}

export interface TokenHistoryParams {
  id?: string;
  hours?: number;
  ref?: string;
}

export function buildTokenHistoryUrl(
  params: TokenHistoryParams = {},
  baseUrl = SIGNALS_BASE,
): string {
  const url = new URL("/v1/token/history", baseUrl);
  if (params.id) url.searchParams.set("id", params.id);
  if (params.hours != null) url.searchParams.set("hours", String(params.hours));
  if (params.ref) url.searchParams.set("ref", params.ref);
  return url.toString();
}

export async function fetchTokenHistory(
  params: TokenHistoryParams = {},
  options: TokenVerdictClientOptions = {},
): Promise<TokenHistoryResponse> {
  const baseFetch = options.fetchFn ?? globalThis.fetch.bind(globalThis);
  const fetchFn =
    options.hardenFetch === false
      ? baseFetch
      : createSafeFetch(baseFetch, options.safeFetch);
  const target = buildTokenHistoryUrl(params, options.baseUrl);
  const res = await fetchFn(target, { method: "GET" });
  if (!res.ok) {
    throw new Error(`Token history failed: HTTP ${res.status}`);
  }
  return await readResponseJsonLimited<TokenHistoryResponse>(res);
}

export interface SellerVetParams {
  url: string;
  ref?: string;
}

export function buildSellerVetUrl(
  params: SellerVetParams,
  baseUrl = PATHMINT_BASE,
): string {
  const url = new URL("/v1/seller/vet", baseUrl);
  url.searchParams.set("url", params.url);
  if (params.ref) url.searchParams.set("ref", params.ref);
  return url.toString();
}

export async function fetchSellerVet(
  params: SellerVetParams,
  options: TokenVerdictClientOptions = {},
): Promise<SellerVetResponse> {
  const baseFetch = options.fetchFn ?? globalThis.fetch.bind(globalThis);
  const fetchFn =
    options.hardenFetch === false
      ? baseFetch
      : createSafeFetch(baseFetch, options.safeFetch);
  const target = buildSellerVetUrl(
    params,
    options.pathmintBaseUrl ?? PATHMINT_BASE,
  );
  const res = await fetchFn(target, { method: "GET" });
  if (!res.ok) {
    throw new Error(`Seller vet failed: HTTP ${res.status}`);
  }
  const body = await readResponseJsonLimited<unknown>(res);
  return parseSellerVet(body) as SellerVetResponse;
}