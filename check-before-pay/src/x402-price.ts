import {
  BASE_CHAIN_EIP155,
  BASE_USDC_ASSET,
  CATALOG_USD,
  type CheckKind,
} from "./catalog.js";

export const USDC_DECIMALS = 6;

export class X402PaymentRejectedError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "X402PaymentRejectedError";
  }
}

interface X402Accept {
  amount?: string;
  asset?: string;
  network?: string;
}

interface X402PaymentBody {
  accepts?: X402Accept[];
  error?: string;
}

function normalizeAsset(asset: string): string {
  return asset.toLowerCase();
}

function acceptMatchesBaseUsdc(accept: X402Accept): boolean {
  const network = (accept.network ?? "").toLowerCase();
  if (network && network !== BASE_CHAIN_EIP155.toLowerCase()) {
    return false;
  }
  const asset = accept.asset;
  if (!asset) return true;
  return normalizeAsset(asset) === normalizeAsset(BASE_USDC_ASSET);
}

export async function parseX402PriceUsdc(response: Response): Promise<number> {
  const { priceUsd } = await validateX402PaymentUsdc(response);
  return priceUsd;
}

export async function validateX402PaymentUsdc(
  response: Response,
): Promise<{ priceUsd: number; accept: X402Accept }> {
  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.includes("json")) {
    throw new X402PaymentRejectedError(
      "402 response is not JSON; cannot parse x402 price.",
    );
  }
  const body = (await response.clone().json()) as X402PaymentBody;
  const accept = body.accepts?.[0];
  if (!accept?.amount) {
    throw new X402PaymentRejectedError(
      "402 response missing accepts[0].amount.",
    );
  }
  if (!acceptMatchesBaseUsdc(accept)) {
    throw new X402PaymentRejectedError(
      `402 payment must be USDC on Base (${BASE_CHAIN_EIP155}, asset ${BASE_USDC_ASSET}).`,
    );
  }
  const atomic = BigInt(accept.amount);
  const priceUsd = Number(atomic) / 10 ** USDC_DECIMALS;
  return { priceUsd, accept };
}

export function catalogEstimateUsdc(kind: CheckKind): number {
  return CATALOG_USD[kind];
}