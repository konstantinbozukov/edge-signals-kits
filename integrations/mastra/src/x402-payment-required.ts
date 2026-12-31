import { x402Client, x402HTTPClient } from "@x402/core/client";
import { decodePaymentSignatureHeader, readLimitedText } from "@x402/core/http";
import { BASE_CHAIN_EIP155, BASE_USDC_ASSET } from "./catalog.js";
import { PAYMENT_HEADER_NAMES } from "./safe-fetch.js";
import type { SessionSpendCap } from "./session-spend-cap.js";
import { SpendCapRefusalError } from "./session-spend-cap.js";

const http = new x402HTTPClient(new x402Client());
const MAX_RESPONSE_BYTES = 512_000;

export class X402PaymentRejectedError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "X402PaymentRejectedError";
  }
}

export interface X402AcceptTerms {
  scheme?: string;
  network?: string;
  asset?: string;
  amount?: string;
  payTo?: string;
  maxTimeoutSeconds?: number;
  extra?: Record<string, unknown>;
}

export interface PaymentRequiredShape {
  x402Version?: number;
  accepts?: X402AcceptTerms[];
  error?: string;
  resource?: unknown;
}

function normalizeLower(value: string): string {
  return value.toLowerCase();
}

export function atomicUsdcToUsd(amount: string): number {
  return Number(BigInt(amount)) / 1_000_000;
}

export function isStrictBaseUsdcAccept(accept: X402AcceptTerms): boolean {
  if (!accept.network || !accept.asset) return false;
  return (
    normalizeLower(accept.network) === normalizeLower(BASE_CHAIN_EIP155) &&
    normalizeLower(accept.asset) === normalizeLower(BASE_USDC_ASSET)
  );
}

export function validateAcceptTerms(accept: X402AcceptTerms): number {
  if (!accept.network || !accept.asset || !accept.amount || !accept.payTo) {
    throw new X402PaymentRejectedError(
      "402 payment terms missing required network, asset, amount, or payTo.",
    );
  }
  if (!isStrictBaseUsdcAccept(accept)) {
    throw new X402PaymentRejectedError(
      `402 payment must be USDC on Base (${BASE_CHAIN_EIP155}, asset ${BASE_USDC_ASSET}).`,
    );
  }
  if (!accept.extra?.name || !accept.extra?.version) {
    throw new X402PaymentRejectedError(
      "402 payment terms missing EIP-712 extra.name and extra.version.",
    );
  }
  const priceUsd = atomicUsdcToUsd(accept.amount);
  if (!Number.isFinite(priceUsd) || priceUsd < 0) {
    throw new X402PaymentRejectedError("402 payment amount is invalid.");
  }
  return priceUsd;
}

export async function readPaymentRequiredFrom402(
  response: Response,
): Promise<PaymentRequiredShape> {
  const text = await readLimitedText(response.clone(), MAX_RESPONSE_BYTES);
  let body: unknown;
  if (text) {
    try {
      body = JSON.parse(text);
    } catch {
      body = undefined;
    }
  }
  return http.getPaymentRequiredResponse(
    (name) => response.headers.get(name),
    body,
  ) as PaymentRequiredShape;
}

interface Eip3009Authorization {
  to?: string;
  value?: string | number | bigint;
}

function validateEvmAuthorizationMatchesAccepted(
  payload: Record<string, unknown>,
  accepted: X402AcceptTerms,
): void {
  const authorization = payload.authorization as Eip3009Authorization | undefined;
  if (!authorization?.to || authorization.value === undefined) {
    throw new X402PaymentRejectedError(
      "Payment authorization missing to or value.",
    );
  }
  if (
    normalizeLower(String(authorization.to)) !==
    normalizeLower(accepted.payTo ?? "")
  ) {
    throw new X402PaymentRejectedError(
      "Payment authorization.to does not match accepted payTo.",
    );
  }
  if (BigInt(String(authorization.value)) !== BigInt(accepted.amount ?? "0")) {
    throw new X402PaymentRejectedError(
      "Payment authorization.value does not match accepted amount.",
    );
  }
}

function acceptTermsMatch(a: X402AcceptTerms, b: X402AcceptTerms): boolean {
  return (
    a.amount === b.amount &&
    normalizeLower(a.network ?? "") === normalizeLower(b.network ?? "") &&
    normalizeLower(a.asset ?? "") === normalizeLower(b.asset ?? "") &&
    normalizeLower(a.payTo ?? "") === normalizeLower(b.payTo ?? "")
  );
}

export function enforcePaymentRequiredBudget(
  paymentRequired: PaymentRequiredShape,
  budget: SessionSpendCap,
  label: string,
): void {
  const accepts = paymentRequired.accepts ?? [];
  if (!accepts.length) {
    throw new X402PaymentRejectedError(
      "402 response has no payment accepts to validate.",
    );
  }
  for (const accept of accepts) {
    const priceUsd = validateAcceptTerms(accept);
    budget.assertCanPay(priceUsd, label);
  }
}

export function hasOutgoingPaymentHeaders(headers: Headers): boolean {
  return PAYMENT_HEADER_NAMES.some((name) => headers.has(name));
}

export function validateOutgoingSignedPayment(
  headers: Headers,
  paymentRequired: PaymentRequiredShape | null,
  budget: SessionSpendCap,
  label: string,
): number | null {
  const raw =
    headers.get("payment-signature") ?? headers.get("x-payment") ?? null;
  if (!raw) return null;

  let payload: {
    accepted?: X402AcceptTerms;
    payload?: Record<string, unknown>;
  };
  try {
    payload = decodePaymentSignatureHeader(raw) as {
      accepted?: X402AcceptTerms;
      payload?: Record<string, unknown>;
    };
  } catch {
    throw new SpendCapRefusalError(
      `Refused x402 payment for ${label}: could not decode payment-signature header.`,
    );
  }
  const accepted = payload.accepted;
  if (!accepted) {
    throw new X402PaymentRejectedError(
      "Payment signature payload missing accepted terms.",
    );
  }
  const priceUsd = validateAcceptTerms(accepted);
  if (payload.payload) {
    validateEvmAuthorizationMatchesAccepted(payload.payload, accepted);
  }
  if (paymentRequired) {
    const advertised = paymentRequired.accepts ?? [];
    if (!advertised.some((entry) => acceptTermsMatch(entry, accepted))) {
      throw new X402PaymentRejectedError(
        "Signed payment terms do not match any advertised 402 accept entry.",
      );
    }
  }
  budget.assertCanPay(priceUsd, label);
  budget.recordSpend(priceUsd);
  return priceUsd;
}