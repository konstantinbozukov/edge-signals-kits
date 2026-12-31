export class SpendCapRefusalError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SpendCapRefusalError";
  }
}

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

  checkBeforeSign(callUsdc: number, label: string): string | null {
    if (!Number.isFinite(callUsdc) || callUsdc < 0) {
      return `Refused x402 payment for ${label}: invalid quoted price.`;
    }
    if (callUsdc > this.maxPerCallUsdc) {
      return (
        `Refused x402 payment for ${label}: quoted $${callUsdc} ` +
        `exceeds per-call cap $${this.maxPerCallUsdc}.`
      );
    }
    const projected = this.spentUsdc + callUsdc;
    if (projected > this.maxSessionUsdc) {
      return (
        `Refused x402 payment for ${label}: session cap $${this.maxSessionUsdc} ` +
        `(already spent $${this.spentUsdc}).`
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