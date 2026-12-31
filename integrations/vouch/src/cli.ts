#!/usr/bin/env node
import { existsSync, readFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { ENV_PAYER_KEY, PACKAGE_CHECK_PRICE_USD, vouchShopUrl } from "./catalog.js";
import { packagesFromGitCompare, readTextFile, resolveWorkspacePath } from "./git-resolve.js";
import { ParseDepsError } from "./parse-deps-error.js";
import {
  comparePackageJsonFiles,
  comparePackageLockFiles,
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
  const { values } = parseArgs({
    options: {
      diff: { type: "string" },
      "git-base": { type: "string" },
      "before-package-json": { type: "string" },
      "after-package-json": { type: "string" },
      "before-package-lock": { type: "string" },
      "after-package-lock": { type: "string" },
      "workspace-root": { type: "string" },
      "package-json": { type: "string" },
      "package-lock": { type: "string" },
      npm: { type: "string" },
      pypi: { type: "string" },
      pay: { type: "boolean", default: false },
      "max-spend": { type: "string" },
      "fresh-days": { type: "string" },
      json: { type: "boolean", default: false },
      help: { type: "boolean", short: "h", default: false },
    },
  });

  if (values.help) {
    console.log(`vouch-check — dependency screening via Vouch (${vouchShopUrl()})

Default: dry-run (HTTP 402 quotes only, no payment).

Options:
  --git-base <ref>              Compare package.json / package-lock.json vs git ref
  --before-package-json <path>  Pair with --after-package-json (parsed JSON, not diff)
  --after-package-json <path>
  --before-package-lock <path>  Pair with --after-package-lock
  --after-package-lock <path>
  --workspace-root <dir>        Resolve relative paths (default: cwd)
  --package-json <path>         With --git-base: path in git repo (default: package.json)
  --package-lock <path>         With --git-base: lockfile path (default: package-lock.json)
  --npm <a,b,c>                 Explicit npm package names
  --pypi <a,b,c>                Explicit PyPI package names
  --pay                         Pay with x402 USDC (${ENV_PAYER_KEY})
  --max-spend <usd>             Session spend cap (required with --pay)
  --fresh-days <n>              Vouch fresh_days param (1–90)

Raw --diff is rejected (unreliable).
`);
    return 0;
  }

  const workspaceRoot = values["workspace-root"] ?? process.cwd();
  const lists = [];

  try {
    if (values.diff) {
      const text = readFileSync(values.diff, "utf8");
      lists.push(parseLockOrPackageDiff(text));
    }

    if (values["git-base"]) {
      lists.push(
        packagesFromGitCompare({
          gitBase: values["git-base"],
          workspaceRoot,
          packageJson: values["package-json"],
          packageLock: values["package-lock"],
        }),
      );
    }

    if (values["before-package-json"] && values["after-package-json"]) {
      const before = readTextFile(
        resolveWorkspacePath(values["before-package-json"], workspaceRoot),
        "before package.json",
      );
      const after = readTextFile(
        resolveWorkspacePath(values["after-package-json"], workspaceRoot),
        "after package.json",
      );
      const lockAfter =
        values["after-package-lock"] && existsSync(
          resolveWorkspacePath(values["after-package-lock"], workspaceRoot),
        )
          ? readTextFile(
              resolveWorkspacePath(values["after-package-lock"], workspaceRoot),
              "after package-lock.json",
            )
          : undefined;
      lists.push(comparePackageJsonFiles(before, after, lockAfter));
    }

    if (values["before-package-lock"] && values["after-package-lock"]) {
      lists.push(
        comparePackageLockFiles(
          readTextFile(
            resolveWorkspacePath(values["before-package-lock"], workspaceRoot),
            "before package-lock.json",
          ),
          readTextFile(
            resolveWorkspacePath(values["after-package-lock"], workspaceRoot),
            "after package-lock.json",
          ),
        ),
      );
    }

    if (values.npm) lists.push(parseExplicitList("npm", values.npm));
    if (values.pypi) lists.push(parseExplicitList("pypi", values.pypi));
  } catch (err) {
    console.error(err instanceof Error ? err.message : err);
    return 2;
  }

  const packages = mergePackageRefs(lists);
  if (packages.length === 0) {
    console.error(
      "No dependency changes to check. Use --git-base, before/after JSON file pairs, --npm, or --pypi.",
    );
    return 2;
  }

  if (values.pay && !values["max-spend"]) {
    console.error("--max-spend is required when using --pay.");
    return 2;
  }

  const maxSpend = values["max-spend"]
    ? Number(values["max-spend"])
    : packages.length * PACKAGE_CHECK_PRICE_USD + 0.001;

  const privateKey = values.pay
    ? process.env[ENV_PAYER_KEY]?.trim()
    : undefined;

  if (values.pay && !privateKey) {
    console.error(`Missing ${ENV_PAYER_KEY} for paid checks.`);
    return 2;
  }

  const freshDays =
    values["fresh-days"] != null ? Number(values["fresh-days"]) : undefined;

  try {
    const summary = await runChecks({
      packages,
      pay: Boolean(values.pay),
      maxSpendUsd: maxSpend,
      freshDays,
      privateKey,
    });

    printSummary(Boolean(values.json), summary);

    if (summary.stoppedEarly) return 3;
    if (worstVerdict(summary.packages) === "block") return 1;
    return 0;
  } catch (err) {
    if (err instanceof ParseDepsError) {
      console.error(err.message);
      return 2;
    }
    console.error(err instanceof Error ? err.message : err);
    return 3;
  }
}

main()
  .then((code) => process.exit(code))
  .catch((err) => {
    console.error(err instanceof Error ? err.message : err);
    process.exit(3);
  });