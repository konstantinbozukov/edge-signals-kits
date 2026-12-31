import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import { x402Client, wrapFetchWithPayment } from "@x402/fetch";
import { registerExactEvmScheme } from "@x402/evm/exact/client";
import { encodePaymentRequiredHeader } from "@x402/core/http";
import type { FetchLike } from "../src/safe-fetch.js";
import { resolveRequestUrl } from "../src/safe-fetch.js";
import { BASE_CHAIN_EIP155, BASE_USDC_ASSET } from "../src/catalog.js";

const PAY_TO = "0x0000000000000000000000000000000000000001";
const USDC_EXTRA = { name: "USD Coin", version: "2" };

export function buildAccept(amountUsd: number) {
  const atomic = BigInt(Math.round(amountUsd * 1_000_000));
  return {
    scheme: "exact" as const,
    network: BASE_CHAIN_EIP155 as `eip155:${string}`,
    asset: BASE_USDC_ASSET,
    amount: atomic.toString(),
    payTo: PAY_TO,
    maxTimeoutSeconds: 300,
    extra: USDC_EXTRA,
  };
}

function response402(amountUsd: number, resourceUrl: string): Response {
  const pr = {
    x402Version: 2,
    resource: { url: resourceUrl },
    accepts: [buildAccept(amountUsd)],
  };
  const headers = new Headers({
    "PAYMENT-REQUIRED": encodePaymentRequiredHeader(
      pr as Parameters<typeof encodePaymentRequiredHeader>[0],
    ),
    "content-type": "application/json",
  });
  const body = { x402Version: 1, accepts: [buildAccept(amountUsd)] };
  return new Response(JSON.stringify(body), { status: 402, headers });
}

export function wrapRealX402PayingFetch(inner: FetchLike): FetchLike {
  const account = privateKeyToAccount(generatePrivateKey());
  const client = registerExactEvmScheme(new x402Client(), { signer: account });
  return wrapFetchWithPayment(inner, client);
}

/** Fake shop keyed by pathname; never hits the public internet. */
export function createFakeShopForUrl(
  resourceUrl: string,
  priceUsd: number,
  body: unknown,
): { fetch: FetchLike; sawPayment: () => boolean } {
  const expectedPath = new URL(resourceUrl).pathname;
  let paymentSeen = false;

  const fetchFn: FetchLike = async (input, init) => {
    const reqUrl = resolveRequestUrl(input);
    if (reqUrl.pathname !== expectedPath) {
      return new Response("wrong path", { status: 404 });
    }

    const req = new Request(input, init);
    const hasPay =
      req.headers.has("payment-signature") ||
      req.headers.has("PAYMENT-SIGNATURE") ||
      req.headers.has("x-payment");
    if (hasPay) {
      paymentSeen = true;
      return new Response(JSON.stringify(body), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    }
    return response402(priceUsd, reqUrl.href);
  };

  return { fetch: fetchFn, sawPayment: () => paymentSeen };
}

export function mergeFakeShops(
  specs: Array<{
    resourceUrl: string;
    priceUsd: number;
    body: unknown;
  }>,
): { fetch: FetchLike; shops: ReturnType<typeof createFakeShopForUrl>[] } {
  const shops = specs.map((s) =>
    createFakeShopForUrl(s.resourceUrl, s.priceUsd, s.body),
  );
  const fetch: FetchLike = async (input, init) => {
    for (const s of shops) {
      const res = await s.fetch(input, init);
      if (res.status !== 404) return res;
    }
    return new Response("no fake shop", { status: 404 });
  };
  return { fetch, shops };
}