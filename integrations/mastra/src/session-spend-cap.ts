export class SpendCapRefusalError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SpendCapRefusalError";
  }
}

/** Session + per-call USDC budget with serialized access for concurrent agent calls. */
export class SessionSpendCap {
  private spentUsdc = 0;
  private spendUncertain = false;
  private lock: Promise<void> = Promise.resolve();

  constructor(
    public readonly maxPerCallUsdc: number,
    public readonly maxSessionUsdc: number,
  ) {
    if (maxPerCallUsdc <= 0 || maxSessionUsdc <= 0) {
      throw new Error("Spend caps must be positive USDC amounts.");
    }
    if (maxPerCallUsdc > maxSessionUsdc) {
      throw new Error(
        `Per-call cap ($${maxPerCallUsdc}) cannot exceed session cap ($${maxSessionUsdc}).`,
      );
    }
  }

  get sessionSpentUsdc(): number {
    return this.spentUsdc;
  }

  get remainingUsdc(): number {
    return Math.max(0, this.maxSessionUsdc - this.spentUsdc);
  }

  get paymentSpendUncertain(): boolean {
    return this.spendUncertain;
  }

  markPaymentSpendUncertain(): void {
    this.spendUncertain = true;
  }

  assertCanPay(quotedUsdc: number, label: string): void {
    if (!Number.isFinite(quotedUsdc) || quotedUsdc < 0) {
      throw new SpendCapRefusalError(
        `Refused x402 payment for ${label}: invalid quoted price.`,
      );
    }
    if (quotedUsdc > this.maxPerCallUsdc) {
      throw new SpendCapRefusalError(
        `Refused x402 payment for ${label}: quoted $${quotedUsdc} exceeds per-call cap $${this.maxPerCallUsdc}.`,
      );
    }
    if (quotedUsdc > this.remainingUsdc) {
      throw new SpendCapRefusalError(
        `Refused x402 payment for ${label}: quoted $${quotedUsdc} exceeds remaining session budget $${this.remainingUsdc}.`,
      );
    }
  }

  recordSpend(usdc: number): void {
    if (usdc < 0) throw new Error("Cannot record negative spend.");
    this.spentUsdc += usdc;
  }

  /** Serialize budget checks and spend recording across concurrent fetches. */
  async runExclusive<T>(fn: () => Promise<T>): Promise<T> {
    const previous = this.lock;
    let release!: () => void;
    this.lock = new Promise<void>((resolve) => {
      release = resolve;
    });
    await previous;
    try {
      return await fn();
    } finally {
      release();
    }
  }
}

export function defaultPerCallCap(
  maxSessionUsdc: number,
  catalogMaxUsd: number,
): number {
  return Math.min(maxSessionUsdc, catalogMaxUsd);
}