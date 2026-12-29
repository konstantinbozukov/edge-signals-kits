import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const readme = readFileSync(
  join(dirname(fileURLToPath(import.meta.url)), "..", "README.md"),
  "utf8",
);

const IMPORT_SPECS = [
  "viem/accounts",
  "@x402/fetch",
  "@x402/evm/exact/client",
] as const;

describe("README import paths", () => {
  it("does not reference the removed @x402/evm/exact/client/register subpath", () => {
    expect(readme).not.toContain("@x402/evm/exact/client/register");
    expect(readme).toContain("@x402/evm/exact/client");
  });

  for (const spec of IMPORT_SPECS) {
    it(`resolves ${spec}`, async () => {
      const mod = await import(spec);
      expect(mod).toBeTruthy();
    });
  }

  it("resolves check-before-pay entry exports", async () => {
    const mod = await import("../src/index.js");
    expect(typeof mod.checkBeforePay).toBe("function");
    expect(typeof mod.createBudgetEnforcingFetch).toBe("function");
    expect(mod).not.toHaveProperty("wrapPayingPipeline");
  });
});