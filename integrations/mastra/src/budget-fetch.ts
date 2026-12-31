import type { FetchLike } from "./safe-fetch.js";
import {
  enforcePaymentRequiredBudget,
  hasOutgoingPaymentHeaders,
  readPaymentRequiredFrom402,
  validateOutgoingSignedPayment,
  type PaymentRequiredShape,
} from "./x402-payment-required.js";
import type { SessionSpendCap } from "./session-spend-cap.js";

export function createBudgetEnforcingFetch(
  inner: FetchLike,
  budget: SessionSpendCap,
): FetchLike {
  let pendingPaymentRequired: PaymentRequiredShape | null = null;
  let pendingFlowKey: string | null = null;

  return async (input, init) => {
    return budget.runExclusive(async () => {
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
          const paymentRequired = await readPaymentRequiredFrom402(res.clone());
          enforcePaymentRequiredBudget(paymentRequired, budget, label);
          pendingPaymentRequired = paymentRequired;
          pendingFlowKey = flowKey;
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
    });
  };
}