import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import { x402Client, wrapFetchWithPayment } from "@x402/fetch";
import { registerExactEvmScheme } from "@x402/evm/exact/client";
import { encodePaymentRequiredHeader } from "@x402/core/http";
import type { FetchLike } from "../src/safe-fetch.js";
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

export function buildPaymentRequiredV2(
  amountUsd: number,
  resourceUrl: string,
  extraAccepts: ReturnType<typeof buildAccept>[] = [],
) {
  return {
    x402Version: 2,
    resource: { url: resourceUrl },
    accepts: [buildAccept(amountUsd), ...extraAccepts],
  };
}

export function paymentRequired402Headers(
  amountUsd: number,
  resourceUrl: string,
  extraAccepts: ReturnType<typeof buildAccept>[] = [],
): Headers {
  const pr = buildPaymentRequiredV2(amountUsd, resourceUrl, extraAccepts);
  return new Headers({
    "PAYMENT-REQUIRED": encodePaymentRequiredHeader(
      pr as Parameters<typeof encodePaymentRequiredHeader>[0],
    ),
    "content-type": "application/json",
  });
}

export function createTestX402Client() {
  const account = privateKeyToAccount(generatePrivateKey());
  return registerExactEvmScheme(new x402Client(), { signer: account });
}

export function wrapRealX402PayingFetch(inner: FetchLike): FetchLike {
  const client = createTestX402Client();
  return wrapFetchWithPayment(inner, client);
}

/** Fake shop: 402 until PAYMENT-SIGNATURE (or x-payment) is present, then optional status. */
export function createFakeShopFetch(
  resourceUrl: string,
  opts: {
    priceUsd: number;
    paidStatus?: number;
    extraAccepts?: ReturnType<typeof buildAccept>[];
    headerPriceUsd?: number;
    bodyPriceUsd?: number;
  },
): { fetch: FetchLike; sawPayment: () => boolean } {
  let paymentSeen = false;
  const fetchFn: FetchLike = async (input, init) => {
    const req = new Request(input, init);
    const hasPay =
      req.headers.has("payment-signature") ||
      req.headers.has("PAYMENT-SIGNATURE") ||
      req.headers.has("x-payment");
    if (hasPay) {
      paymentSeen = true;
      const status = opts.paidStatus ?? 200;
      return new Response(status === 200 ? "ok" : "error", { status });
    }
    const headerUsd = opts.headerPriceUsd ?? opts.priceUsd;
    const bodyUsd = opts.bodyPriceUsd ?? opts.priceUsd;
    const headers = paymentRequired402Headers(
      headerUsd,
      resourceUrl,
      opts.extraAccepts ?? [],
    );
    const body = {
      x402Version: 1,
      accepts: [buildAccept(bodyUsd), ...(opts.extraAccepts ?? [])],
    };
    return new Response(JSON.stringify(body), { status: 402, headers });
  };
  return { fetch: fetchFn, sawPayment: () => paymentSeen };
}