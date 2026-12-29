export class ResponseParseError extends Error {
  readonly raw: unknown;

  constructor(message: string, raw: unknown) {
    super(message);
    this.name = "ResponseParseError";
    this.raw = raw;
  }
}

function readVerdictField(
  body: Record<string, unknown>,
  primaryKey: string,
  legacyKey: string,
  label: string,
): string {
  const value = body[primaryKey] ?? body[legacyKey];
  if (typeof value !== "string" || !value) {
    throw new ResponseParseError(`missing ${label}`, body);
  }
  return value;
}

/** Normalize live shop JSON; adds `verdict` alias for legacy callers. */
export function parseTradePreflight(
  body: unknown,
): Record<string, unknown> & {
  preflight_verdict: string;
  verdict: string;
} {
  if (!body || typeof body !== "object") {
    throw new ResponseParseError("response is not an object", body);
  }
  const record = body as Record<string, unknown>;
  const preflight_verdict = readVerdictField(
    record,
    "preflight_verdict",
    "verdict",
    "preflight_verdict",
  );
  return { ...record, preflight_verdict, verdict: preflight_verdict };
}

/** Normalize live shop JSON; adds `verdict` alias for legacy callers. */
export function parseSellerVet(
  body: unknown,
): Record<string, unknown> & {
  vet_verdict: string;
  verdict: string;
  score: number;
} {
  if (!body || typeof body !== "object") {
    throw new ResponseParseError("response is not an object", body);
  }
  const record = body as Record<string, unknown>;
  const vet_verdict = readVerdictField(
    record,
    "vet_verdict",
    "verdict",
    "vet_verdict",
  );
  const score = record.score;
  if (typeof score !== "number") {
    throw new ResponseParseError("missing score", body);
  }
  return { ...record, vet_verdict, verdict: vet_verdict, score };
}