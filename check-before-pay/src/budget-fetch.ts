import { createShopAllowlistFetch } from "./allowlist-fetch.js";
import type { FetchLike } from "./safe-fetch.js";
import { createSafeFetch, resolveRequestUrl } from "./safe-fetch.js";
import {
  enforcePaymentRequiredBudget,
  hasOutgoingPaymentHeaders,
  readPaymentRequiredFrom402,
  validateOutgoingSignedPayment,
  type PaymentRequiredShape,
} from "./x402-payment-required.js";
import { X402PaymentRejectedError } from "./x402-price.js";
import type { SessionBudget } from "./session-budget.js";
import { BudgetRefusalError } from "./session-budget.js";

/**
 * Validates Base USDC x402 terms (header + body via @x402/core) before signing.
 * Records spend when a signed payment request leaves, not only on HTTP 200.
 */
export function createBudgetEnforcingFetch(
  inner: FetchLike,
  budget: SessionBudget,
): FetchLike {
  let pendingPaymentRequired: PaymentRequiredShape | null = null;
  let pendingFlowKey: string | null = null;

  return async (input, init) => {
    const request = new Request(input, init);
    const flowKey = request.url;
    const label = flowKey;

    let spendSentThisRequest = false;
    if (hasOutgoingPaymentHeaders(request.headers)) {
      const spent = validateOutgoingSignedPayment(
        request.headers,
        pendingPaymentRequired,
        budget,
        label,
      );
      if (spent !== null) {
        spendSentThisRequest = true;
        pendingPaymentRequired = null;
        pendingFlowKey = null;
      }
    }

    try {
      const res = await inner(request);

      if (res.status === 402) {
        try {
          const paymentRequired = await readPaymentRequiredFrom402(res.clone());
          enforcePaymentRequiredBudget(paymentRequired, budget, label);
          pendingPaymentRequired = paymentRequired;
          pendingFlowKey = flowKey;
        } catch (err) {
          pendingPaymentRequired = null;
          pendingFlowKey = null;
          if (
            err instanceof BudgetRefusalError ||
            err instanceof X402PaymentRejectedError
          ) {
            throw err;
          }
          throw new BudgetRefusalError(
            `Refused x402 payment for ${label}: could not validate 402 (${err instanceof Error ? err.message : String(err)}).`,
          );
        }
      } else if (spendSentThisRequest && !res.ok) {
        budget.markPaymentSpendUncertain();
      } else if (pendingFlowKey === flowKey && res.ok && !spendSentThisRequest) {
        pendingPaymentRequired = null;
        pendingFlowKey = null;
      }

      return res;
    } catch (err) {
      if (spendSentThisRequest) {
        budget.markPaymentSpendUncertain();
      }
      throw err;
    }
  };
}

export function wrapPayingPipeline(
  payingFetch: FetchLike,
  budget: SessionBudget,
  allowedHosts: ReadonlySet<string>,
): FetchLike {
  const safe = createSafeFetch(payingFetch);
  const allowlisted = createShopAllowlistFetch(safe, allowedHosts);
  return createBudgetEnforcingFetch(allowlisted, budget);
}

/** Resolve URL for tests / diagnostics. */
export function budgetFetchFlowKey(input: RequestInfo | URL): string {
  return resolveRequestUrl(input).href;
}