import { describe, expect, it } from "vitest";
import { generatePrivateKey } from "viem/accounts";
import { createEdgeSignalsMastraTools } from "../src/index.js";
import { buildTradePreflightUrl } from "../src/client.js";
import { createFakeShopForUrl } from "./x402-helpers.js";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const FIXTURES = JSON.parse(
  readFileSync(
    resolve(
      dirname(fileURLToPath(import.meta.url)),
      "../../../shared/fixtures/openapi-examples.json",
    ),
    "utf8",
  ),
);

describe("README example", () => {
  it("registers tools and runs trade preflight", async () => {
    const token = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913";
    const url = buildTradePreflightUrl(token);
    const fake = createFakeShopForUrl(url, 0.05, FIXTURES.trade_preflight);
    const { tools, spendCap } = await createEdgeSignalsMastraTools({
      privateKey: generatePrivateKey(),
      maxSessionUsdc: 0.25,
      fetch: fake.fetch,
    });
    const tool = tools.find((t) => t.id === "edge-signals-trade-preflight");
    expect(tool).toBeDefined();
    const result = await tool!.execute!(
      { token, chain: "base" },
      {} as never,
    );
    expect((result as { preflight_verdict: string }).preflight_verdict).toBe(
      "GO",
    );
    expect(spendCap.sessionSpentUsdc).toBeCloseTo(0.05, 6);
  });
});