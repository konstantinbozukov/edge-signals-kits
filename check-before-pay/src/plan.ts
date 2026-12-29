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

export function planSellerCheck(
  input: PlanInput,
): PlannedCheck | null {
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
          ? `Stake $${formatUsdc(stake)} qualifies for pay-clearance but maxSpendUsdc is below $${CATALOG_USD["pathmint-pay-clearance"]}; using seller vet bundle.`
          : "Seller vet bundle (ping + listing-check + seller-payments).",
      endpoint: "/v1/seller/vet",
      method: "GET",
    };
  }
  if (max >= CATALOG_USD["pathmint-ping"]) {
    return {
      kind: "pathmint-ping",
      priceUsd: CATALOG_USD["pathmint-ping"],
      rationale: `maxSpendUsdc below seller vet ($${CATALOG_USD["pathmint-seller-vet"]}); using live/dead ping only.`,
      endpoint: "/v1/ping",
      method: "GET",
    };
  }
  return null;
}

export function planTokenCheck(input: PlanInput): PlannedCheck | null {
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
      rationale: `Small trade or tight maxSpendUsdc — honeypot token-risk scan.`,
      endpoint: "/v1/token-risk",
      method: "GET",
    };
  }
  return null;
}

export function planChecks(input: PlanInput): {
  checks: PlannedCheck[];
  unaffordable: string[];
} {
  const checks: PlannedCheck[] = [];
  const unaffordable: string[] = [];

  const seller = planSellerCheck(input);
  const token = planTokenCheck(input);

  if (input.sellerUrl && !seller) {
    unaffordable.push(
      `No Pathmint seller check fits maxSpendUsdc $${formatUsdc(input.maxSpendUsdc)} (ping is $${CATALOG_USD["pathmint-ping"]}).`,
    );
  } else if (seller) {
    checks.push(seller);
  }

  if (input.token && !token) {
    unaffordable.push(
      `No Edge Signals token check fits maxSpendUsdc $${formatUsdc(input.maxSpendUsdc)} (token-risk is $${CATALOG_USD["edge-token-risk"]}).`,
    );
  } else if (token) {
    checks.push(token);
  }

  return { checks, unaffordable };
}