export const USDC_DECIMALS = 6;

interface X402Accept {
  amount?: string;
}

interface X402PaymentBody {
  accepts?: X402Accept[];
}

export async function parseX402PriceUsdc(response: Response): Promise<number> {
  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.includes("json")) {
    throw new Error("402 response is not JSON; cannot parse x402 price.");
  }
  const body = (await response.clone().json()) as X402PaymentBody;
  const amountRaw = body.accepts?.[0]?.amount;
  if (!amountRaw) {
    throw new Error("402 response missing accepts[0].amount.");
  }
  const atomic = BigInt(amountRaw);
  return Number(atomic) / 10 ** USDC_DECIMALS;
}

export function hasPaymentHeaders(headers: HeadersInit | undefined): boolean {
  if (!headers) return false;
  const h = new Headers(headers);
  return h.has("payment-signature") || h.has("x-payment");
}