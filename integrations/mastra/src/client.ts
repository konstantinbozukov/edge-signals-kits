import {
  PATHMINT_BASE,
  SIGNALS_BASE,
  withRef,
} from "./catalog.js";
import { parseSellerVet, parseTradePreflight } from "./parse-response.js";
import { readResponseJsonLimited } from "./read-response-json.js";
import type { FetchLike } from "./safe-fetch.js";

export interface ShopClient {
  fetchTokenVerdictBatch(
    tokens: string | string[],
    chain?: string,
  ): Promise<Record<string, unknown>>;
  fetchTradePreflight(
    token: string,
    chain?: string,
    wallet?: string,
  ): Promise<Record<string, unknown>>;
  fetchSellerVet(endpointUrl: string): Promise<Record<string, unknown>>;
  fetchPayClearanceCompile(
    body: PayClearanceBody,
  ): Promise<Record<string, unknown>>;
}

export interface PayClearanceBody {
  payTo?: string;
  amountUsd?: number;
  stakeUsd?: number;
  paymentRequired?: unknown;
  lookbackDays?: number;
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

export function buildSellerVetUrl(endpointUrl: string): string {
  const url = new URL("/v1/seller/vet", PATHMINT_BASE);
  url.searchParams.set("ref", "mastra");
  url.searchParams.set("url", endpointUrl);
  return url.toString();
}

export function buildPayClearanceCompileUrl(): string {
  return withRef(PATHMINT_BASE, "/v1/paths/x402-pay-clearance/compile");
}

export function createShopClient(fetch: FetchLike): ShopClient {
  return {
    async fetchTokenVerdictBatch(tokens, chain = "base") {
      const res = await fetch(buildTokenVerdictBatchUrl(tokens, chain));
      if (!res.ok) throw new Error(`Token verdict batch HTTP ${res.status}`);
      return readResponseJsonLimited(res);
    },
    async fetchTradePreflight(token, chain = "base", wallet) {
      const res = await fetch(buildTradePreflightUrl(token, chain, wallet));
      if (!res.ok) throw new Error(`Trade preflight HTTP ${res.status}`);
      return parseTradePreflight(await readResponseJsonLimited(res));
    },
    async fetchSellerVet(endpointUrl) {
      const res = await fetch(buildSellerVetUrl(endpointUrl));
      if (!res.ok) throw new Error(`Seller vet HTTP ${res.status}`);
      return parseSellerVet(await readResponseJsonLimited(res));
    },
    async fetchPayClearanceCompile(body) {
      const payload: PayClearanceBody = {
        payTo: body.payTo,
        amountUsd: body.amountUsd,
        stakeUsd: body.stakeUsd,
        paymentRequired: body.paymentRequired,
        lookbackDays: body.lookbackDays,
      };
      const res = await fetch(buildPayClearanceCompileUrl(), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) throw new Error(`Pay clearance compile HTTP ${res.status}`);
      return readResponseJsonLimited(res);
    },
  };
}
