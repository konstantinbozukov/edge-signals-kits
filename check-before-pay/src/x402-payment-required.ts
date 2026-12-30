import { x402Client, x402HTTPClient } from "@x402/core/client";
import { decodePaymentSignatureHeader } from "@x402/core/http";
import { BASE_CHAIN_EIP155, BASE_USDC_ASSET } from "./catalog.js";
import { readLimitedText } from "@x402/core/http";
import { MAX_RESPONSE_BYTES } from "./read-response-json.js";
import { PAYMENT_HEADER_NAMES } from "./safe-fetch.js";
import type { SessionBudget } from "./session-budget.js";
import { BudgetRefusalError } from "./session-budget.js";
import { X402PaymentRejectedError } from "./x402-price.js";

const http = new x402HTTPClient(new x402Client());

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
  const atomic = BigInt(amount);
  return Number(atomic) / 1_000_000;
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
      "402 payment terms missing EIP-712 extra.name and extra.version (required to sign Base USDC).",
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
  options?: { maxBytes?: number; signal?: AbortSignal },
): Promise<PaymentRequiredShape> {
  const maxBytes = options?.maxBytes ?? MAX_RESPONSE_BYTES;
  if (options?.signal?.aborted) {
    throw options.signal.reason ?? new DOMException("Aborted", "AbortError");
  }
  const text = await readLimitedText(response.clone(), maxBytes);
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
  const authorization = (payload.authorization ?? undefined) as
    | Eip3009Authorization
    | undefined;
  if (!authorization) {
    throw new X402PaymentRejectedError(
      "Payment signature missing EVM authorization payload.",
    );
  }
  if (authorization.to === undefined || authorization.value === undefined) {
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
  const authValue = BigInt(String(authorization.value));
  const acceptedAmount = BigInt(accepted.amount ?? "0");
  if (authValue !== acceptedAmount) {
    throw new X402PaymentRejectedError(
      "Payment authorization.value does not match accepted amount.",
    );
  }
}

/** Every advertised accept must be strict Base USDC and fit the remaining budget. */
export function enforcePaymentRequiredBudget(
  paymentRequired: PaymentRequiredShape,
  budget: SessionBudget,
  label: string,
): { maxUsd: number; paymentRequired: PaymentRequiredShape } {
  const accepts = paymentRequired.accepts ?? [];
  if (!accepts.length) {
    throw new X402PaymentRejectedError(
      "402 response has no payment accepts to validate.",
    );
  }
  let maxUsd = 0;
  for (const accept of accepts) {
    const priceUsd = validateAcceptTerms(accept);
    budget.assertCanPay(priceUsd, label);
    maxUsd = Math.max(maxUsd, priceUsd);
  }
  return { maxUsd, paymentRequired };
}

export function extractPayTo(
  paymentRequired: PaymentRequiredShape,
): string | undefined {
  for (const accept of paymentRequired.accepts ?? []) {
    if (accept.payTo) return accept.payTo;
  }
  return undefined;
}

export function hasOutgoingPaymentHeaders(headers: Headers): boolean {
  return PAYMENT_HEADER_NAMES.some((name) => headers.has(name));
}

function acceptTermsMatch(
  a: X402AcceptTerms,
  b: X402AcceptTerms,
): boolean {
  return (
    a.amount === b.amount &&
    normalizeLower(a.network ?? "") === normalizeLower(b.network ?? "") &&
    normalizeLower(a.asset ?? "") === normalizeLower(b.asset ?? "") &&
    normalizeLower(a.payTo ?? "") === normalizeLower(b.payTo ?? "")
  );
}

/** Validates signed terms, matches advertised accepts, records spend before the retried fetch runs. */
export function validateOutgoingSignedPayment(
  headers: Headers,
  paymentRequired: PaymentRequiredShape | null,
  budget: SessionBudget,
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
    throw new BudgetRefusalError(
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
    if (
      !advertised.some((entry) => acceptTermsMatch(entry, accepted))
    ) {
      throw new X402PaymentRejectedError(
        "Signed payment terms do not match any advertised 402 accept entry.",
      );
    }
  }
  budget.assertCanPay(priceUsd, label);
  budget.recordSpend(priceUsd);
  return priceUsd;
}