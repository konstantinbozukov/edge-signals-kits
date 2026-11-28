export class SpendCapRefusalError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SpendCapRefusalError";
  }
}

/**
 * Session spend ledger with hard per-call and per-session ceilings.
 * Call {@link assertBeforeSign} before any x402 wallet signature.
 */
export class SpendCap {
  private spentUsdc = 0;

  constructor(
    public readonly maxPerCallUsdc: number,
    public readonly maxSessionUsdc: number,
  ) {
    if (maxPerCallUsdc <= 0 || maxSessionUsdc <= 0) {
      throw new Error("Spend caps must be positive USDC amounts.");
    }
    if (maxPerCallUsdc > maxSessionUsdc) {
      throw new Error("Per-call cap cannot exceed session cap.");
    }
  }

  get sessionSpentUsdc(): number {
    return this.spentUsdc;
  }

  get sessionRemainingUsdc(): number {
    return Math.max(0, this.maxSessionUsdc - this.spentUsdc);
  }

  /** Returns a refusal message, or null if the payment may proceed. */
  checkBeforeSign(callUsdc: number, label: string): string | null {
    if (!Number.isFinite(callUsdc) || callUsdc < 0) {
      return `Refused x402 payment for ${label}: invalid quoted price.`;
    }
    if (callUsdc > this.maxPerCallUsdc) {
      return (
        `Refused x402 payment for ${label}: quoted $${formatUsdc(callUsdc)} ` +
        `exceeds per-call cap $${formatUsdc(this.maxPerCallUsdc)} (adjust SPEND_CAP_PER_CALL_USDC or use a cheaper endpoint).`
      );
    }
    const projected = this.spentUsdc + callUsdc;
    if (projected > this.maxSessionUsdc) {
      return (
        `Refused x402 payment for ${label}: session would reach $${formatUsdc(projected)} ` +
        `(cap $${formatUsdc(this.maxSessionUsdc)}; already spent $${formatUsdc(this.spentUsdc)}). ` +
        `Start a new agent session or raise SPEND_CAP_SESSION_USDC.`
      );
    }
    return null;
  }

  assertBeforeSign(callUsdc: number, label: string): void {
    const refusal = this.checkBeforeSign(callUsdc, label);
    if (refusal) throw new SpendCapRefusalError(refusal);
  }

  recordSpend(callUsdc: number): void {
    if (callUsdc < 0) throw new Error("Cannot record negative spend.");
    this.spentUsdc += callUsdc;
  }
}

export function formatUsdc(amount: number): string {
  return amount.toFixed(4).replace(/\.?0+$/, "") || "0";
}