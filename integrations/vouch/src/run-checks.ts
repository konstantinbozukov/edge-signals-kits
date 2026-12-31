import {
  PACKAGE_CHECK_PRICE_USD,
  buildPackageCheckUrl,
  type Ecosystem,
} from "./catalog.js";
import type { FetchLike } from "./safe-fetch.js";
import { createSafeFetch } from "./safe-fetch.js";
import { SpendCap } from "./spend-cap.js";
import { parseX402PriceUsdc } from "./x402-price.js";
import { loadPayingFetch } from "./load-x402-fetch.js";
import type { PackageRef } from "./parse-deps.js";
import type { PackageCheckResult, RunSummary } from "./types.js";

const VOUCH_FIXTURE_VERDICT = {
  product: "vouch-package-check",
  schema_version: "1",
  verdict: "block",
  reasons: [{ code: "known_vulnerability_high", severity: "block" }],
} as const;

function isUpstreamError(status: number): boolean {
  return status === 503 || status === 504;
}

async function readVerdictBody(res: Response): Promise<{
  verdict?: string;
  reasons?: Array<{ code: string; severity?: string }>;
}> {
  const text = await res.text();
  if (text.length > 64_000) {
    throw new Error("Vouch response too large.");
  }
  return JSON.parse(text) as {
    verdict?: string;
    reasons?: Array<{ code: string; severity?: string }>;
  };
}

export interface RunChecksOptions {
  packages: PackageRef[];
  pay: boolean;
  maxSpendUsd: number;
  freshDays?: number;
  privateKey?: string;
  fetch?: FetchLike;
  spendCap?: SpendCap;
  allowHttpLocalhost?: boolean;
}

export async function runChecks(
  opts: RunChecksOptions,
): Promise<RunSummary> {
  const packages = opts.packages;
  const results: PackageCheckResult[] = [];
  let totalQuotedUsd = 0;
  let totalSpentUsd = 0;
  let stoppedEarly = false;
  let stopReason: string | undefined;

  let fetchFn: FetchLike;
  const spendCap =
    opts.spendCap ??
    new SpendCap(PACKAGE_CHECK_PRICE_USD, opts.maxSpendUsd);

  if (opts.pay) {
    if (!opts.privateKey && !opts.fetch) {
      throw new Error(
        `Paid checks require ${"X402_PAYER_PRIVATE_KEY"} in the environment.`,
      );
    }
    fetchFn =
      opts.fetch ??
      (await loadPayingFetch(opts.privateKey!, spendCap, {
        allowHttpLocalhost: opts.allowHttpLocalhost,
      }));
  } else {
    fetchFn = createSafeFetch(opts.fetch ?? fetch, {
      allowHttpLocalhost: opts.allowHttpLocalhost,
    });
  }

  for (const pkg of packages) {
    const url = buildPackageCheckUrl(pkg.ecosystem as Ecosystem, pkg.name, {
      version: pkg.version,
      freshDays: opts.freshDays,
    });
    const label = `${pkg.ecosystem}:${pkg.name}`;

    try {
      const res = await fetchFn(url);

      if (!opts.pay) {
        if (res.status !== 402) {
          stoppedEarly = true;
          stopReason = `Expected HTTP 402 quote for ${label}, got ${res.status}.`;
          results.push({
            package: pkg.name,
            ecosystem: pkg.ecosystem,
            status: "error",
            error: stopReason,
          });
          break;
        }
        let quotedUsd: number;
        try {
          quotedUsd = await parseX402PriceUsdc(res.clone());
        } catch {
          quotedUsd = PACKAGE_CHECK_PRICE_USD;
        }
        totalQuotedUsd += quotedUsd;
        results.push({
          package: pkg.name,
          ecosystem: pkg.ecosystem,
          status: "quoted",
          quotedUsd,
        });
        continue;
      }

      if (isUpstreamError(res.status)) {
        stoppedEarly = true;
        stopReason = `Vouch upstream ${res.status} for ${label}; remaining packages not checked.`;
        results.push({
          package: pkg.name,
          ecosystem: pkg.ecosystem,
          status: "error",
          error: stopReason,
        });
        break;
      }

      if (!res.ok) {
        stoppedEarly = true;
        stopReason = `HTTP ${res.status} for ${label}; stopping (not treating as ok).`;
        results.push({
          package: pkg.name,
          ecosystem: pkg.ecosystem,
          status: "error",
          error: stopReason,
        });
        break;
      }

      const body = await readVerdictBody(res);
      const verdict = body.verdict;
      if (
        verdict !== "ok" &&
        verdict !== "caution" &&
        verdict !== "block"
      ) {
        stoppedEarly = true;
        stopReason = `Unknown verdict for ${label}; stopping (not treating as safe).`;
        results.push({
          package: pkg.name,
          ecosystem: pkg.ecosystem,
          status: "error",
          error: stopReason,
        });
        break;
      }

      results.push({
        package: pkg.name,
        ecosystem: pkg.ecosystem,
        status: "checked",
        verdict,
        reasons: body.reasons,
      });
    } catch (err) {
      stoppedEarly = true;
      stopReason =
        err instanceof Error ? err.message : `Check failed for ${label}`;
      results.push({
        package: pkg.name,
        ecosystem: pkg.ecosystem,
        status: "error",
        error: stopReason,
      });
      break;
    }
  }

  totalSpentUsd = spendCap.sessionSpentUsdc;

  return {
    mode: opts.pay ? "pay" : "dry-run",
    packages: results,
    totalQuotedUsd,
    totalSpentUsd,
    stoppedEarly,
    stopReason,
  };
}

/** OpenAPI example shape for tests. */
export const VOUCH_OPENAPI_EXAMPLE = VOUCH_FIXTURE_VERDICT;

export function worstVerdict(
  results: PackageCheckResult[],
): "ok" | "caution" | "block" | "none" {
  let w: "ok" | "caution" | "block" | "none" = "none";
  for (const r of results) {
    if (r.status !== "checked" || !r.verdict) continue;
    if (r.verdict === "block") return "block";
    if (r.verdict === "caution") w = "caution";
    else if (w === "none") w = "ok";
  }
  return w;
}