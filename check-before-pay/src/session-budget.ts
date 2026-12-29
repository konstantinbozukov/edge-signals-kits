import { formatUsdc } from "./format-usdc.js";

export class BudgetRefusalError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "BudgetRefusalError";
  }
}

/** Hard total USDC budget for one checkBeforePay invocation. */
export class SessionBudget {
  private spentUsdc = 0;
  private spendOutcomeUncertain = false;

  constructor(public readonly maxTotalUsdc: number) {
    if (!Number.isFinite(maxTotalUsdc) || maxTotalUsdc <= 0) {
      throw new Error("maxTotalUsdc must be a positive finite number.");
    }
  }

  get actualSpendUsd(): number {
    return this.spentUsdc;
  }

  get remainingUsdc(): number {
    return Math.max(0, this.maxTotalUsdc - this.spentUsdc);
  }

  get paymentSpendUncertain(): boolean {
    return this.spendOutcomeUncertain;
  }

  markPaymentSpendUncertain(): void {
    this.spendOutcomeUncertain = true;
  }

  assertCanPay(quotedUsdc: number, label: string): void {
    if (!Number.isFinite(quotedUsdc) || quotedUsdc < 0) {
      throw new BudgetRefusalError(
        `Refused x402 payment for ${label}: invalid quoted price.`,
      );
    }
    if (quotedUsdc > this.remainingUsdc) {
      throw new BudgetRefusalError(
        `Refused x402 payment for ${label}: quoted $${formatUsdc(quotedUsdc)} exceeds remaining budget $${formatUsdc(this.remainingUsdc)} (max total $${formatUsdc(this.maxTotalUsdc)}; spent $${formatUsdc(this.spentUsdc)}).`,
      );
    }
  }

  recordSpend(usdc: number): void {
    if (usdc < 0) throw new Error("Cannot record negative spend.");
    this.spentUsdc += usdc;
  }
}