import { encodePaymentRequiredHeader } from "@x402/core/http";

export const BASE_USDC = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913";

export function makeV2PaymentRequired(resourceUrl: string) {
  return {
    x402Version: 2 as const,
    resource: { url: resourceUrl },
    accepts: [
      {
        scheme: "exact",
        network: "eip155:8453",
        amount: "10000",
        asset: BASE_USDC,
        payTo: "0x0000000000000000000000000000000000000001",
        maxTimeoutSeconds: 60,
        extra: { name: "USD Coin", version: "2" },
      },
    ],
  };
}

export function paymentRequired402Response(
  paymentRequired: ReturnType<typeof makeV2PaymentRequired>,
): Response {
  const header = encodePaymentRequiredHeader(paymentRequired);
  return new Response(JSON.stringify(paymentRequired), {
    status: 402,
    headers: { "PAYMENT-REQUIRED": header },
  });
}

/** Mock fetch that only honors payment headers present on RequestInit (not Request). */
export function createInitOnlyPaymentMock(resourceUrl: string) {
  const paymentRequired = makeV2PaymentRequired(resourceUrl);
  let calls = 0;
  const fetchFn = async (
    _input: RequestInfo | URL,
    init?: RequestInit,
  ): Promise<Response> => {
    calls += 1;
    const payment = new Headers(init?.headers).get("payment-signature");
    if (!payment) {
      return paymentRequired402Response(paymentRequired);
    }
    return new Response(JSON.stringify({ ok: true }), { status: 200 });
  };
  return { fetchFn, getCalls: () => calls };
}