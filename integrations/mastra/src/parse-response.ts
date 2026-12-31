export class ResponseParseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ResponseParseError";
  }
}

function readVerdictField(
  body: Record<string, unknown>,
  primaryKey: string,
  legacyKey: string,
): string {
  const value = body[primaryKey] ?? body[legacyKey];
  if (typeof value !== "string" || !value) {
    throw new ResponseParseError(`missing ${primaryKey}`);
  }
  return value;
}

export function parseTradePreflight(
  body: unknown,
): Record<string, unknown> & { preflight_verdict: string; verdict: string } {
  if (!body || typeof body !== "object") {
    throw new ResponseParseError("response is not an object");
  }
  const record = body as Record<string, unknown>;
  const preflight_verdict = readVerdictField(
    record,
    "preflight_verdict",
    "verdict",
  );
  return { ...record, preflight_verdict, verdict: preflight_verdict };
}

export function parseSellerVet(
  body: unknown,
): Record<string, unknown> & {
  vet_verdict: string;
  verdict: string;
  score: number;
} {
  if (!body || typeof body !== "object") {
    throw new ResponseParseError("response is not an object");
  }
  const record = body as Record<string, unknown>;
  const vet_verdict = readVerdictField(record, "vet_verdict", "verdict");
  const score = record.score;
  if (typeof score !== "number") {
    throw new ResponseParseError("missing score");
  }
  return { ...record, vet_verdict, verdict: vet_verdict, score };
}