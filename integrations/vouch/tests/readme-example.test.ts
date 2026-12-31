import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { mergePackageRefs, parseExplicitList } from "../src/parse-deps.js";
import { comparePackageJsonFiles } from "../src/parse-deps.js";
import { runChecks } from "../src/run-checks.js";
import { createFakeVouchFetch } from "./x402-helpers.js";

describe("README examples", () => {
  it("dry-run explicit npm list", async () => {
    const packages = parseExplicitList("npm", "lodash");
    const url =
      "https://vouch.edge.report/v1/package-check?ref=vouch-ci&ecosystem=npm&name=lodash";
    const fake = createFakeVouchFetch(url, { priceUsd: 0.005 });
    const summary = await runChecks({
      packages,
      pay: false,
      maxSpendUsd: 0.01,
      fetch: fake.fetch,
    });
    expect(summary.packages.length).toBe(1);
    expect(summary.totalQuotedUsd).toBeGreaterThan(0);
  });

  it("before/after file pair fixture (README heredoc)", async () => {
    const dir = mkdtempSync(join(tmpdir(), "vouch-readme-"));
    try {
      writeFileSync(
        join(dir, "before.json"),
        '{"dependencies":{"lodash":"4.17.20"}}',
      );
      writeFileSync(
        join(dir, "after.json"),
        '{"dependencies":{"lodash":"4.17.21","left-pad":"1.0.0"}}',
      );
      const packages = mergePackageRefs([
        comparePackageJsonFiles(
          '{"dependencies":{"lodash":"4.17.20"}}',
          '{"dependencies":{"lodash":"4.17.21","left-pad":"1.0.0"}}',
        ),
      ]);
      expect(packages.length).toBeGreaterThan(0);
      const generic402: typeof import("../src/safe-fetch.js").FetchLike = async (
        input,
      ) => {
        const url = String(input);
        const fake = createFakeVouchFetch(url, { priceUsd: 0.005 });
        return fake.fetch(input);
      };
      const summary = await runChecks({
        packages,
        pay: false,
        maxSpendUsd: 0.05,
        fetch: generic402,
      });
      expect(summary.packages.length).toBeGreaterThanOrEqual(1);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});