import { formatUsdc } from "./format-usdc.js";

export class SpendCapRefusalError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SpendCapRefusalError";
  }
}

export function assertWithinSpendCap(
  quotedUsdc: number,
  maxSpendUsdc: number,
  label: string,
): void {
  if (!Number.isFinite(quotedUsdc) || quotedUsdc < 0) {
    throw new SpendCapRefusalError(
      `Refused check ${label}: invalid quoted price.`,
    );
  }
  if (quotedUsdc > maxSpendUsdc) {
    throw new SpendCapRefusalError(
      `Refused check ${label}: quoted $${formatUsdc(quotedUsdc)} exceeds maxSpendUsdc $${formatUsdc(maxSpendUsdc)}.`,
    );
  }
}