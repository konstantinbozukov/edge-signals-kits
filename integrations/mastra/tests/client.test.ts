import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { CATALOG_USD } from "../src/catalog.js";
import {
  buildPayClearanceCompileUrl,
  buildSellerVetUrl,
  buildTokenVerdictBatchUrl,
  buildTradePreflightUrl,
  fetchPayClearanceCompile,
  fetchSellerVet,
  fetchTokenVerdictBatch,
  fetchTradePreflight,
  setPaidFetch,
} from "../src/client.js";

const OPENAPI_EXAMPLES = JSON.parse(
  readFileSync(
    resolve(
      dirname(fileURLToPath(import.meta.url)),
      "../../../shared/fixtures/openapi-examples.json",
    ),
    "utf8",
  ),
) as Record<string, Record<string, unknown>>;

describe("catalog prices", () => {
  it("matches live OpenAPI amounts", () => {
    expect(CATALOG_USD["edge-token-verdict-batch"]).toBe(0.16);
    expect(CATALOG_USD["edge-trade-preflight"]).toBe(0.05);
    expect(CATALOG_USD["pathmint-seller-vet"]).toBe(0.08);
    expect(CATALOG_USD["pathmint-pay-clearance"]).toBe(0.25);
  });
});

describe("shop URLs", () => {
  it("includes ref=mastra", () => {
    expect(buildTokenVerdictBatchUrl("0x1,0x2")).toContain("ref=mastra");
    expect(buildTradePreflightUrl("0xabc")).toContain("ref=mastra");
    expect(buildSellerVetUrl("https://signals.edge.report/v1/gas")).toContain(
      "ref=mastra",
    );
    expect(buildPayClearanceCompileUrl()).toContain("ref=mastra");
  });
});

describe("fixtures", () => {
  it("trade preflight", async () => {
    const token = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913";
    setPaidFetch(async (input) => {
      expect(String(input)).toBe(buildTradePreflightUrl(token));
      return new Response(JSON.stringify(OPENAPI_EXAMPLES.trade_preflight), {
        status: 200,
      });
    });
    const out = await fetchTradePreflight(token);
    expect(out.preflight_verdict).toBe("GO");
  });

  it("seller vet", async () => {
    const endpoint = "https://signals.edge.report/v1/token-verdict";
    setPaidFetch(async (input) => {
      expect(String(input)).toBe(buildSellerVetUrl(endpoint));
      return new Response(JSON.stringify(OPENAPI_EXAMPLES.seller_vet), {
        status: 200,
      });
    });
    const out = await fetchSellerVet(endpoint);
    expect(out.vet_verdict).toBe("CAUTION");
  });

  it("batch verdict", async () => {
    setPaidFetch(async () =>
      new Response(JSON.stringify(OPENAPI_EXAMPLES.token_verdict_batch), {
        status: 200,
      }),
    );
    const out = await fetchTokenVerdictBatch(["0x1", "0x2"]);
    expect(out.count).toBe(2);
  });

  it("pay clearance compile", async () => {
    setPaidFetch(async (_url, init) => {
      expect(init?.method).toBe("POST");
      return new Response(
        JSON.stringify(OPENAPI_EXAMPLES.pay_clearance_compile),
        { status: 200 },
      );
    });
    const out = await fetchPayClearanceCompile({
      payTo: "0xE2520f1497ee47645072a6214304807BC3340D58",
      amountUsd: 5,
    });
    expect(out.verdict).toBe("ABORT");
  });
});