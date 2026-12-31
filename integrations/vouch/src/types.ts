export type VouchVerdict = "ok" | "caution" | "block";

export interface PackageCheckResult {
  package: string;
  ecosystem: string;
  status: "quoted" | "checked" | "error";
  verdict?: VouchVerdict;
  reasons?: Array<{ code: string; severity?: string }>;
  error?: string;
  quotedUsd?: number;
}

export interface RunSummary {
  mode: "dry-run" | "pay";
  packages: PackageCheckResult[];
  totalQuotedUsd: number;
  totalSpentUsd: number;
  stoppedEarly: boolean;
  stopReason?: string;
}