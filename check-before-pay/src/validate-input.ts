export class InputValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "InputValidationError";
  }
}

export function validateNonNegativeFinite(
  value: number | undefined,
  field: string,
): number | undefined {
  if (value === undefined) return undefined;
  if (!Number.isFinite(value) || value < 0) {
    throw new InputValidationError(`${field} must be a finite number ≥ 0.`);
  }
  return value;
}

export function validatePositiveFinite(
  value: number | undefined,
  field: string,
  defaultValue: number,
): number {
  const v = value === undefined ? defaultValue : value;
  if (!Number.isFinite(v) || v <= 0) {
    throw new InputValidationError(`${field} must be a finite number > 0.`);
  }
  return v;
}

export function resolveMaxSpendUsdc(
  requested: number | undefined,
  envCeiling: string | undefined,
  defaultMax: number,
): number {
  const base = validatePositiveFinite(requested, "maxSpendUsdc", defaultMax);
  if (!envCeiling?.trim()) return base;
  const ceiling = Number(envCeiling);
  if (!Number.isFinite(ceiling) || ceiling <= 0) {
    throw new InputValidationError(
      "CHECK_BEFORE_PAY_MAX_SPEND_USDC must be a finite number > 0 when set.",
    );
  }
  return Math.min(base, ceiling);
}