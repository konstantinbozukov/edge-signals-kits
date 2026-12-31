import { describe, expect, it } from "vitest";
import { parseExplicitList } from "../src/parse-deps.js";
import { runChecks } from "../src/run-checks.js";
import { createFakeVouchFetch } from "./x402-helpers.js";

/** Verbatim flows from README.md */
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
});