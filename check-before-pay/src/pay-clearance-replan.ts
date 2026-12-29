import type { PlannedCheck } from "./plan.js";
import { planChecks, type PlanInput } from "./plan.js";
import type { PaymentRequiredShape } from "./x402-payment-required.js";

export interface ActiveCheckPlan {
  checks: PlannedCheck[];
  plannedChecks: Array<{
    kind: string;
    priceUsd: number;
    rationale: string;
    endpoint: string;
  }>;
  estimatedSpendUsd: number;
  unaffordable: string[];
  skipped: string[];
  sellerPaymentRequired?: PaymentRequiredShape;
}

export function activePlanFromPlanChecks(
  plan: ReturnType<typeof planChecks>,
): ActiveCheckPlan {
  return {
    checks: plan.checks,
    plannedChecks: plan.checks.map((c) => ({
      kind: c.kind,
      priceUsd: c.priceUsd,
      rationale: c.rationale,
      endpoint: c.endpoint,
    })),
    estimatedSpendUsd: plan.checks.reduce((s, c) => s + c.priceUsd, 0),
    unaffordable: plan.unaffordable,
    skipped: plan.skipped,
  };
}

/** Fall back to seller vet when pay-clearance cannot get trusted seller payment terms. */
export function replanWithoutPayClearance(
  planInput: PlanInput,
  reasons: string[],
  reason: string,
): ActiveCheckPlan {
  reasons.push(reason);
  return activePlanFromPlanChecks(
    planChecks({ ...planInput, payClearanceRecommended: false }),
  );
}