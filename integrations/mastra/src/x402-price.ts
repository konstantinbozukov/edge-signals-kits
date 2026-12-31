import { CATALOG_USD } from "./catalog.js";

export const USDC_DECIMALS = 6;

export async function parseX402PriceUsdc(response: Response): Promise<number> {
  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.includes("json")) {
    throw new Error("402 response is not JSON; cannot parse x402 price.");
  }
  const body = (await response.json()) as {
    accepts?: Array<{ amount?: string }>;
  };
  const amountRaw = body.accepts?.[0]?.amount;
  if (!amountRaw) {
    throw new Error("402 response missing accepts[0].amount.");
  }
  return Number(BigInt(amountRaw)) / 10 ** USDC_DECIMALS;
}

export function catalogPriceUsdcForUrl(url: string): number | null {
  try {
    const u = new URL(url);
    if (u.pathname === "/v1/token-verdict/batch") {
      return CATALOG_USD["edge-token-verdict-batch"];
    }
    if (u.pathname === "/v1/trade/preflight") {
      return CATALOG_USD["edge-trade-preflight"];
    }
    if (u.pathname === "/v1/seller/vet") {
      return CATALOG_USD["pathmint-seller-vet"];
    }
    if (u.pathname === "/v1/paths/x402-pay-clearance/compile") {
      return CATALOG_USD["pathmint-pay-clearance"];
    }
  } catch {
    /* ignore */
  }
  return null;
}