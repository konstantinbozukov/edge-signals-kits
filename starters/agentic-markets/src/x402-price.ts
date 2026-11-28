/** USDC on Base uses 6 decimals in x402 `amount` fields. */
export const USDC_DECIMALS = 6;

interface X402Accept {
  amount?: string;
  asset?: string;
}

interface X402PaymentBody {
  accepts?: X402Accept[];
  error?: string;
}

/**
 * Parse the quoted USDC price from an HTTP 402 (or payment-required JSON body).
 */
export async function parseX402PriceUsdc(response: Response): Promise<number> {
  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.includes("json")) {
    throw new Error("402 response is not JSON; cannot parse x402 price.");
  }
  const body = (await response.json()) as X402PaymentBody;
  const amountRaw = body.accepts?.[0]?.amount;
  if (!amountRaw) {
    throw new Error("402 response missing accepts[0].amount.");
  }
  const atomic = BigInt(amountRaw);
  return Number(atomic) / 10 ** USDC_DECIMALS;
}

/** Known catalog prices for Edge Signals paths when probing without a body. */
export function catalogPriceUsdcForUrl(url: string): number | null {
  try {
    const path = new URL(url).pathname;
    if (path === "/v1/token-verdict") return 0.01;
    if (path === "/v1/token-verdict/batch") return 0.16;
    if (path === "/v1/wallet/full") return 0.005;
    if (path === "/v1/signals") return 0.002;
    if (path.startsWith("/v1/")) return 0.001;
  } catch {
    /* ignore */
  }
  return null;
}