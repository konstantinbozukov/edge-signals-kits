import { CATALOG_USD, type CheckKind } from "./catalog.js";
import {
  readPaymentRequiredFrom402,
  validateAcceptTerms,
} from "./x402-payment-required.js";

export const USDC_DECIMALS = 6;

export class X402PaymentRejectedError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "X402PaymentRejectedError";
  }
}

export async function parseX402PriceUsdc(response: Response): Promise<number> {
  const { priceUsd } = await validateX402PaymentUsdc(response);
  return priceUsd;
}

/** @deprecated Prefer readPaymentRequiredFrom402 + validateAcceptTerms. */
export async function validateX402PaymentUsdc(
  response: Response,
): Promise<{ priceUsd: number; accept: { amount?: string } }> {
  const paymentRequired = await readPaymentRequiredFrom402(response);
  const accept = paymentRequired.accepts?.[0];
  if (!accept) {
    throw new X402PaymentRejectedError(
      "402 response missing payment accepts.",
    );
  }
  const priceUsd = validateAcceptTerms(accept);
  return { priceUsd, accept };
}

export function catalogEstimateUsdc(kind: CheckKind): number {
  return CATALOG_USD[kind];
}