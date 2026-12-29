import { createShopAllowlistFetch } from "./allowlist-fetch.js";
import type { FetchLike } from "./safe-fetch.js";
import { createSafeFetch } from "./safe-fetch.js";
import {
  validateX402PaymentUsdc,
  X402PaymentRejectedError,
} from "./x402-price.js";
import type { SessionBudget } from "./session-budget.js";
import { BudgetRefusalError } from "./session-budget.js";

/**
 * On HTTP 402, validates Base USDC x402 terms and remaining session budget
 * before @x402/fetch can sign. Records spend after a successful paid 200.
 */
export function createBudgetEnforcingFetch(
  inner: FetchLike,
  budget: SessionBudget,
): FetchLike {
  let pendingCallUsdc: number | null = null;
  let pendingUrl: string | null = null;

  return async (input, init) => {
    const label = String(input);
    const res = await inner(input, init);

    if (res.status === 402) {
      try {
        const { priceUsd } = await validateX402PaymentUsdc(res.clone());
        budget.assertCanPay(priceUsd, label);
        pendingCallUsdc = priceUsd;
        pendingUrl = label;
      } catch (err) {
        pendingCallUsdc = null;
        pendingUrl = null;
        if (err instanceof BudgetRefusalError || err instanceof X402PaymentRejectedError) {
          throw err;
        }
        throw new BudgetRefusalError(
          `Refused x402 payment for ${label}: could not validate 402 (${err instanceof Error ? err.message : String(err)}).`,
        );
      }
    } else if (res.ok && pendingCallUsdc !== null && pendingUrl === label) {
      budget.recordSpend(pendingCallUsdc);
      pendingCallUsdc = null;
      pendingUrl = null;
    } else if (!res.ok && pendingUrl === label) {
      pendingCallUsdc = null;
      pendingUrl = null;
    }

    return res;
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