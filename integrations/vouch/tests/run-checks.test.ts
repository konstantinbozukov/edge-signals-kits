import { describe, expect, it } from "vitest";
import { generatePrivateKey } from "viem/accounts";
import { buildPackageCheckUrl } from "../src/catalog.js";
import { createCappedBaseFetch } from "../src/capped-fetch.js";
import { SpendCap } from "../src/spend-cap.js";
import { runChecks, VOUCH_OPENAPI_EXAMPLE } from "../src/run-checks.js";
import {
  createFakeVouchFetch,
  wrapRealX402PayingFetch,
} from "./x402-helpers.js";
import { createSafeFetch } from "../src/safe-fetch.js";

const SHOP =
  "https://vouch.edge.report/v1/package-check?ref=vouch-ci&ecosystem=npm&name=lodash";

describe("runChecks dry-run", () => {
  it("quotes 402 without payment", async () => {
    const fake = createFakeVouchFetch(SHOP, { priceUsd: 0.005 });
    const summary = await runChecks({
      packages: [{ ecosystem: "npm", name: "lodash" }],
      pay: false,
      maxSpendUsd: 0.1,
      fetch: fake.fetch,
    });
    expect(summary.mode).toBe("dry-run");
    expect(summary.packages[0]?.status).toBe("quoted");
    expect(summary.totalQuotedUsd).toBeCloseTo(0.005, 6);
    expect(fake.sawPayment()).toBe(false);
  });
});

describe("runChecks pay e2e (fake shop)", () => {
  it("pays and parses OpenAPI example verdict", async () => {
    const fake = createFakeVouchFetch(SHOP, {
      priceUsd: 0.005,
      verdictBody: VOUCH_OPENAPI_EXAMPLE,
    });
    const spendCap = new SpendCap(0.005, 0.02);
    const capped = createCappedBaseFetch(spendCap, fake.fetch);
    const transport = createSafeFetch(wrapRealX402PayingFetch(capped), {
      allowHttpLocalhost: true,
    });
    const summary = await runChecks({
      packages: [{ ecosystem: "npm", name: "lodash" }],
      pay: true,
      maxSpendUsd: 0.02,
      privateKey: generatePrivateKey(),
      fetch: transport,
      spendCap,
    });
    expect(fake.sawPayment()).toBe(true);
    expect(summary.packages[0]?.verdict).toBe("block");
    expect(summary.totalSpentUsd).toBeCloseTo(0.005, 6);
  });

  it("stops on 503 without marking unchecked as ok", async () => {
    const fake = createFakeVouchFetch(SHOP, {
      priceUsd: 0.005,
      upstreamStatus: 503,
    });
    const spendCap = new SpendCap(0.005, 0.02);
    const capped = createCappedBaseFetch(spendCap, fake.fetch);
    const transport = createSafeFetch(wrapRealX402PayingFetch(capped), {
      allowHttpLocalhost: true,
    });
    const summary = await runChecks({
      packages: [
        { ecosystem: "npm", name: "lodash" },
        { ecosystem: "npm", name: "left-pad" },
      ],
      pay: true,
      maxSpendUsd: 0.05,
      privateKey: generatePrivateKey(),
      fetch: transport,
      spendCap,
    });
    expect(summary.stoppedEarly).toBe(true);
    expect(summary.packages).toHaveLength(1);
    expect(summary.packages[0]?.status).toBe("error");
  });
});

describe("openapi fixture", () => {
  it("matches live Vouch example verdict", () => {
    expect(VOUCH_OPENAPI_EXAMPLE.verdict).toBe("block");
    expect(VOUCH_OPENAPI_EXAMPLE.reasons[0]?.code).toBe(
      "known_vulnerability_high",
    );
  });
});

describe("buildPackageCheckUrl", () => {
  it("includes ref=vouch-ci", () => {
    const url = buildPackageCheckUrl("npm", "lodash");
    expect(url).toContain("ref=vouch-ci");
    expect(url).toContain("ecosystem=npm");
  });
});