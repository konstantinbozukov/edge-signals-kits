#!/usr/bin/env node
import { readFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { ENV_PAYER_KEY, vouchShopUrl } from "./catalog.js";
import {
  mergePackageRefs,
  parseExplicitList,
  parseLockOrPackageDiff,
} from "./parse-deps.js";
import { runChecks, worstVerdict } from "./run-checks.js";

function printSummary(json: boolean, data: unknown): void {
  if (json) {
    console.log(JSON.stringify(data, null, 2));
    return;
  }
  const summary = data as import("./types.js").RunSummary;
  console.log(`Mode: ${summary.mode}`);
  console.log(
    `Shop: ${vouchShopUrl()} (screening aid, not a guarantee)`,
  );
  for (const row of summary.packages) {
    if (row.status === "quoted") {
      console.log(
        `  quote ${row.ecosystem}:${row.package} — $${row.quotedUsd?.toFixed(6)}`,
      );
    } else if (row.status === "checked") {
      console.log(
        `  ${row.ecosystem}:${row.package} — ${row.verdict}` +
          (row.reasons?.length
            ? ` (${row.reasons.map((r) => r.code).join(", ")})`
            : ""),
      );
    } else {
      console.log(`  ${row.ecosystem}:${row.package} — ERROR: ${row.error}`);
    }
  }
  if (summary.mode === "dry-run") {
    console.log(`Total quoted: $${summary.totalQuotedUsd.toFixed(6)}`);
    console.log("No USDC spent (dry-run). Use --pay to run paid checks.");
  } else {
    console.log(`Total spent: $${summary.totalSpentUsd.toFixed(6)}`);
  }
  if (summary.stoppedEarly) {
    console.error(`Stopped: ${summary.stopReason}`);
  }
}

async function main(): Promise<number> {
  const { values, positionals } = parseArgs({
    options: {
      diff: { type: "string" },
      npm: { type: "string" },
      pypi: { type: "string" },
      pay: { type: "boolean", default: false },
      "max-spend": { type: "string" },
      "fresh-days": { type: "string" },
      json: { type: "boolean", default: false },
      help: { type: "boolean", short: "h", default: false },
    },
    allowPositionals: true,
  });

  if (values.help) {
    console.log(`vouch-check — dependency screening via Vouch (${vouchShopUrl()})

Default: dry-run (HTTP 402 quotes only, no payment).

Options:
  --diff <file>       Unified diff of package.json or package-lock.json
  --npm <a,b,c>       Explicit npm package names
  --pypi <a,b,c>      Explicit PyPI package names
  --pay               Pay with x402 USDC (requires ${ENV_PAYER_KEY})
  --max-spend <usd>   Session spend cap (required with --pay)
  --fresh-days <n>    Vouch fresh_days param (1–90)
  --json              Machine-readable output
`);
    return 0;
  }

  const lists = [];
  if (values.diff) {
    const text = readFileSync(values.diff, "utf8");
    lists.push(parseLockOrPackageDiff(text, "npm"));
  }
  if (values.npm) lists.push(parseExplicitList("npm", values.npm));
  if (values.pypi) lists.push(parseExplicitList("pypi", values.pypi));

  for (const p of positionals) {
    if (p.endsWith(".diff") || p.includes("package")) {
      lists.push(parseLockOrPackageDiff(readFileSync(p, "utf8"), "npm"));
    }
  }

  const packages = mergePackageRefs(lists);
  if (packages.length === 0) {
    console.error(
      "No packages to check. Pass --diff, --npm, --pypi, or a diff file path.",
    );
    return 2;
  }

  if (values.pay && !values["max-spend"]) {
    console.error("--max-spend is required when using --pay.");
    return 2;
  }

  const maxSpend = values["max-spend"]
    ? Number(values["max-spend"])
    : packages.length * 0.005 + 0.001;

  const privateKey = values.pay
    ? process.env[ENV_PAYER_KEY]?.trim()
    : undefined;

  if (values.pay && !privateKey) {
    console.error(`Missing ${ENV_PAYER_KEY} for paid checks.`);
    return 2;
  }

  const freshDays =
    values["fresh-days"] != null ? Number(values["fresh-days"]) : undefined;

  const summary = await runChecks({
    packages,
    pay: Boolean(values.pay),
    maxSpendUsd: maxSpend,
    freshDays,
    privateKey,
  });

  printSummary(Boolean(values.json), summary);

  if (summary.stoppedEarly) return 3;
  const worst = worstVerdict(summary.packages);
  if (worst === "block") return 1;
  if (worst === "caution") return 0;
  return 0;
}

main()
  .then((code) => process.exit(code))
  .catch((err) => {
    console.error(err instanceof Error ? err.message : err);
    process.exit(3);
  });