import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  buildLiveSellerCompileUrl,
  buildMerchantTruthCompileUrl,
  buildPayClearanceCompileUrl,
  buildSellerVetUrl,
  buildTokenVerdictBatchUrl,
  buildTradePreflightUrl,
  fetchLiveSellerCompile,
  fetchMerchantTruthCompile,
  fetchPayClearanceCompile,
  fetchSellerVet,
  fetchTokenVerdictBatch,
  fetchTradePreflight,
  setEdgeSignalsFetch,
} from "../src/client.js";

const OPENAPI_EXAMPLES = JSON.parse(
  readFileSync(
    resolve(
      dirname(fileURLToPath(import.meta.url)),
      "../../shared/fixtures/openapi-examples.json",
    ),
    "utf8",
  ),
) as Record<string, Record<string, unknown>>;

describe("trade preflight client", () => {
  it("fetches GO verdict", async () => {
    const token = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913";
    setEdgeSignalsFetch(async (input) => {
      expect(String(input)).toBe(buildTradePreflightUrl(token));
      return new Response(
        JSON.stringify(OPENAPI_EXAMPLES.trade_preflight),
        { status: 200 },
      );
    });
    const out = await fetchTradePreflight(token);
    expect(out.preflight_verdict).toBe("GO");
    expect(out.verdict).toBe("GO");
  });
});

describe("seller vet client", () => {
  it("fetches Pathmint vet score", async () => {
    const endpoint = "https://signals.edge.report/v1/token-verdict";
    setEdgeSignalsFetch(async (input) => {
      expect(String(input)).toBe(buildSellerVetUrl(endpoint));
      return new Response(JSON.stringify(OPENAPI_EXAMPLES.seller_vet), {
        status: 200,
      });
    });
    const out = await fetchSellerVet(endpoint);
    expect(out.vet_verdict).toBe("CAUTION");
    expect(out.verdict).toBe("CAUTION");
    expect(out.score).toBe(55);
  });
});

describe("new higher-ticket clients", () => {
  it("batch verdict GET", async () => {
    const tokens = "0x1,0x2";
    setEdgeSignalsFetch(async (input) => {
      expect(String(input)).toBe(buildTokenVerdictBatchUrl(tokens));
      return new Response(JSON.stringify({ count: 2 }), { status: 200 });
    });
    const out = await fetchTokenVerdictBatch(tokens);
    expect(out.count).toBe(2);
  });

  it("Pathmint compile POSTs", async () => {
    const payTo = "0xE2520f1497ee47645072a6214304807BC3340D58";
    const calls: Array<{ url: string; init?: RequestInit }> = [];
    setEdgeSignalsFetch(async (input, init) => {
      calls.push({ url: String(input), init });
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    });
    await fetchPayClearanceCompile({ payTo, amountUsd: 5 });
    await fetchLiveSellerCompile({ job: "wallet" });
    await fetchMerchantTruthCompile({ payTo });
    expect(calls[0].url).toBe(buildPayClearanceCompileUrl());
    expect(calls[0].init?.method).toBe("POST");
    expect(calls[1].url).toBe(buildLiveSellerCompileUrl());
    expect(calls[2].url).toBe(buildMerchantTruthCompileUrl());
  });
});