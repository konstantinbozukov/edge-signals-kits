import type { CheckKind } from "./catalog.js";

export type OutcomeLevel = "pass" | "warn" | "fail" | "unknown";

export interface CheckVerdictSlice {
  kind: CheckKind;
  level: OutcomeLevel;
  reasons: string[];
}

function lower(s: unknown): string {
  return typeof s === "string" ? s.toLowerCase() : "";
}

export function mapSellerVetLevel(body: Record<string, unknown>): OutcomeLevel {
  const v =
    (body.vet_verdict as string | undefined) ??
    (body.verdict as string | undefined);
  const u = (v ?? "").toUpperCase();
  if (u === "TRUSTED") return "pass";
  if (u === "CAUTION") return "warn";
  if (u === "FAIL") return "fail";
  return "unknown";
}

export function mapPayClearanceLevel(body: Record<string, unknown>): OutcomeLevel {
  const v =
    (body.compile_verdict as string | undefined) ??
    (body.verdict as string | undefined);
  const u = (v ?? "").toUpperCase();
  if (u === "CLEAR") return "pass";
  if (u === "CAUTION") return "warn";
  if (u === "ABORT") return "fail";
  return "unknown";
}

export function mapPingLevel(body: Record<string, unknown>): OutcomeLevel {
  if (body.dead === true || body.live === false) return "fail";
  if (body.live === true) return "pass";
  return "unknown";
}

export function mapTokenVerdictLevel(body: Record<string, unknown>): OutcomeLevel {
  if (body.verdict === "unknown" || body.insufficientData === true) {
    return "unknown";
  }
  const band = (body.band as string | undefined)?.toUpperCase();
  if (band === "SAFE") return "pass";
  if (band === "CAUTION") return "warn";
  if (band === "AVOID") return "fail";
  const grade = body.grade as string | undefined;
  if (grade === "A" || grade === "B") return "pass";
  if (grade === "C") return "warn";
  if (grade === "D" || grade === "F") return "fail";
  return "unknown";
}

export function mapTokenRiskLevel(body: Record<string, unknown>): OutcomeLevel {
  const v = lower(body.verdict);
  if (v === "ok") return "pass";
  if (v === "caution") return "warn";
  if (v === "avoid") return "fail";
  return "unknown";
}

export function mapCheckBody(
  kind: CheckKind,
  body: Record<string, unknown>,
): CheckVerdictSlice {
  let level: OutcomeLevel;
  switch (kind) {
    case "pathmint-seller-vet":
      level = mapSellerVetLevel(body);
      break;
    case "pathmint-pay-clearance":
      level = mapPayClearanceLevel(body);
      break;
    case "pathmint-ping":
      level = mapPingLevel(body);
      break;
    case "edge-token-verdict":
      level = mapTokenVerdictLevel(body);
      break;
    case "edge-token-risk":
      level = mapTokenRiskLevel(body);
      break;
    default:
      level = "unknown";
  }

  const reasons: string[] = [];
  if (Array.isArray(body.reasons)) {
    for (const r of body.reasons) {
      if (typeof r === "string") reasons.push(r);
    }
  }
  if (typeof body.summary === "string") reasons.push(body.summary);
  if (Array.isArray(body.flags)) {
    for (const f of body.flags) {
      if (typeof f === "string") reasons.push(f);
    }
  }

  return { kind, level, reasons };
}

const RANK: Record<OutcomeLevel, number> = {
  unknown: 3,
  fail: 3,
  warn: 2,
  pass: 1,
};

export function combineLevels(slices: OutcomeLevel[]): OutcomeLevel {
  if (slices.length === 0) return "unknown";
  let worst: OutcomeLevel = "pass";
  for (const s of slices) {
    if (RANK[s] > RANK[worst]) worst = s;
  }
  return worst;
}