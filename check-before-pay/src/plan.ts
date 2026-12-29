import {
  CATALOG_USD,
  PAY_CLEARANCE_MIN_STAKE_USD,
  TOKEN_VERDICT_MIN_TRADE_USD,
  type CheckKind,
} from "./catalog.js";
import { formatUsdc } from "./format-usdc.js";

export interface PlannedCheck {
  kind: CheckKind;
  priceUsd: number;
  rationale: string;
  endpoint: string;
  method: "GET" | "POST";
}

export interface PlanInput {
  sellerUrl?: string;
  amountUsd?: number;
  token?: string;
  chain?: string;
  maxSpendUsdc: number;
  payClearanceRecommended?: boolean;
}

function planSellerCheckForBudget(input: PlanInput): PlannedCheck | null {
  if (!input.sellerUrl) return null;
  const stake = input.amountUsd ?? 0;
  const max = input.maxSpendUsdc;

  if (
    stake >= PAY_CLEARANCE_MIN_STAKE_USD &&
    max >= CATALOG_USD["pathmint-pay-clearance"] &&
    input.payClearanceRecommended !== false
  ) {
    return {
      kind: "pathmint-pay-clearance",
      priceUsd: CATALOG_USD["pathmint-pay-clearance"],
      rationale:
        `Stake $${formatUsdc(stake)} ≥ $${PAY_CLEARANCE_MIN_STAKE_USD} — Pathmint pay-clearance compile (CLEAR/CAUTION/ABORT).`,
      endpoint: "/v1/paths/x402-pay-clearance/compile",
      method: "POST",
    };
  }
  if (max >= CATALOG_USD["pathmint-seller-vet"]) {
    return {
      kind: "pathmint-seller-vet",
      priceUsd: CATALOG_USD["pathmint-seller-vet"],
      rationale:
        stake >= PAY_CLEARANCE_MIN_STAKE_USD
          ? `Stake $${formatUsdc(stake)} qualifies for pay-clearance but remaining budget is below $${CATALOG_USD["pathmint-pay-clearance"]}; using seller vet bundle.`
          : "Seller vet bundle (ping + listing-check + seller-payments).",
      endpoint: "/v1/seller/vet",
      method: "GET",
    };
  }
  if (max >= CATALOG_USD["pathmint-ping"]) {
    return {
      kind: "pathmint-ping",
      priceUsd: CATALOG_USD["pathmint-ping"],
      rationale: `Budget below seller vet ($${CATALOG_USD["pathmint-seller-vet"]}); using live/dead ping only (not a full trust check).`,
      endpoint: "/v1/ping",
      method: "GET",
    };
  }
  return null;
}

function planTokenCheckForBudget(input: PlanInput): PlannedCheck | null {
  if (!input.token) return null;
  const trade = input.amountUsd ?? 0;
  const max = input.maxSpendUsdc;

  if (
    max >= CATALOG_USD["edge-token-verdict"] &&
    (trade === 0 || trade >= TOKEN_VERDICT_MIN_TRADE_USD)
  ) {
    return {
      kind: "edge-token-verdict",
      priceUsd: CATALOG_USD["edge-token-verdict"],
      rationale:
        trade >= TOKEN_VERDICT_MIN_TRADE_USD
          ? `Trade stake $${formatUsdc(trade)} — graded token verdict (A–F / SAFE|CAUTION|AVOID).`
          : "Token supplied without trade size — defaulting to graded token verdict.",
      endpoint: "/v1/token-verdict",
      method: "GET",
    };
  }
  if (max >= CATALOG_USD["edge-token-risk"]) {
    return {
      kind: "edge-token-risk",
      priceUsd: CATALOG_USD["edge-token-risk"],
      rationale: `Tight remaining budget — honeypot token-risk scan.`,
      endpoint: "/v1/token-risk",
      method: "GET",
    };
  }
  return null;
}

export function planSellerCheck(input: PlanInput): PlannedCheck | null {
  return planSellerCheckForBudget(input);
}

export function planTokenCheck(input: PlanInput): PlannedCheck | null {
  return planTokenCheckForBudget(input);
}

/** Choose the best checks whose catalog estimates fit the total maxSpendUsdc. */
export function planChecks(input: PlanInput): {
  checks: PlannedCheck[];
  unaffordable: string[];
  skipped: string[];
} {
  const checks: PlannedCheck[] = [];
  const unaffordable: string[] = [];
  const skipped: string[] = [];
  let remaining = input.maxSpendUsdc;

  if (input.sellerUrl) {
    const seller = planSellerCheckForBudget({
      ...input,
      maxSpendUsdc: remaining,
    });
    if (seller) {
      checks.push(seller);
      remaining -= seller.priceUsd;
    } else {
      unaffordable.push(
        `No Pathmint seller check fits remaining budget $${formatUsdc(input.maxSpendUsdc)} (ping is $${CATALOG_USD["pathmint-ping"]}).`,
      );
    }
  }

  if (input.token) {
    const token = planTokenCheckForBudget({
      ...input,
      maxSpendUsdc: remaining,
    });
    if (token && token.priceUsd <= remaining) {
      checks.push(token);
      remaining -= token.priceUsd;
    } else if (input.sellerUrl && checks.length > 0) {
      skipped.push(
        `Token check skipped — only $${formatUsdc(remaining)} USDC left in maxSpendUsdc after the Pathmint seller check.`,
      );
    } else if (remaining < CATALOG_USD["edge-token-risk"]) {
      unaffordable.push(
        `No Edge Signals token check fits remaining budget $${formatUsdc(remaining)}.`,
      );
    }
  }

  const total = checks.reduce((s, c) => s + c.priceUsd, 0);
  if (total > input.maxSpendUsdc) {
    return {
      checks: [],
      unaffordable: [
        `Planned catalog total $${formatUsdc(total)} exceeds maxSpendUsdc $${formatUsdc(input.maxSpendUsdc)}.`,
      ],
      skipped,
    };
  }

  return { checks, unaffordable, skipped };
}