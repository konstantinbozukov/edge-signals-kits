import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it, vi } from "vitest";
import {
  buildLiveSellerCompileUrl,
  buildMerchantTruthCompileUrl,
  buildPayClearanceCompileUrl,
  buildSellerVetUrl,
  buildTokenVerdictBatchUrl,
  buildTokenVerdictUrl,
  buildTradePreflightUrl,
  createTokenVerdictToolWithFetch,
  createTradePreflightTool,
  fetchLiveSellerCompile,
  fetchMerchantTruthCompile,
  fetchPayClearanceCompile,
  fetchSellerVet,
  fetchTokenVerdict,
  fetchTokenVerdictBatch,
  fetchTradePreflight,
} from "../src/index.js";

const OPENAPI_EXAMPLES = JSON.parse(
  readFileSync(
    resolve(
      dirname(fileURLToPath(import.meta.url)),
      "../../../shared/fixtures/openapi-examples.json",
    ),
    "utf8",
  ),
) as Record<string, Record<string, unknown>>;

const sample = OPENAPI_EXAMPLES.token_verdict;

describe("fetchTokenVerdict", () => {
  it("calls injectable fetch and parses JSON", async () => {
    const fetchFn = vi.fn(async () =>
      new Response(JSON.stringify(sample), { status: 200 }),
    );
    const verdict = await fetchTokenVerdict(
      "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913",
      { fetchFn },
    );
    expect(verdict.band).toBe("SAFE");
    expect(fetchFn).toHaveBeenCalledWith(
      buildTokenVerdictUrl("0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913"),
      expect.objectContaining({ method: "GET", redirect: "manual" }),
    );
  });
});

describe("createTokenVerdictToolWithFetch", () => {
  it("returns tool JSON from mocked HTTP", async () => {
    const tool = createTokenVerdictToolWithFetch(
      async () => new Response(JSON.stringify(sample), { status: 200 }),
    );
    const out = await tool.invoke({
      token: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913",
    });
    expect(JSON.parse(out).grade).toBe("A");
  });
});

describe("fetchTradePreflight", () => {
  const preflight = OPENAPI_EXAMPLES.trade_preflight;

  it("calls injectable fetch", async () => {
    const token = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913";
    const fetchFn = vi.fn(async () =>
      new Response(JSON.stringify(preflight), { status: 200 }),
    );
    const out = await fetchTradePreflight({ token }, { fetchFn });
    expect(out.preflight_verdict).toBe("GO");
    expect(out.verdict).toBe("GO");
    expect(fetchFn).toHaveBeenCalledWith(
      buildTradePreflightUrl({ token }),
      expect.objectContaining({ method: "GET" }),
    );
  });
});

describe("createTradePreflightTool", () => {
  it("returns preflight_verdict from mocked HTTP", async () => {
    const tool = createTradePreflightTool({
      fetchFn: async () =>
        new Response(
          JSON.stringify({ ...OPENAPI_EXAMPLES.trade_preflight, preflight_verdict: "CAUTION" }),
          { status: 200 },
        ),
    });
    const out = await tool.invoke({
      token: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913",
    });
    expect(JSON.parse(out).verdict).toBe("CAUTION");
  });
});

describe("fetchSellerVet", () => {
  it("builds Pathmint seller vet URL", async () => {
    const endpoint = "https://signals.edge.report/v1/token-verdict";
    const fetchFn = vi.fn(async () =>
      new Response(JSON.stringify(OPENAPI_EXAMPLES.seller_vet), { status: 200 }),
    );
    const out = await fetchSellerVet({ url: endpoint }, { fetchFn });
    expect(out.vet_verdict).toBe("CAUTION");
    expect(out.verdict).toBe("CAUTION");
    expect(out.score).toBe(55);
    expect(fetchFn).toHaveBeenCalledWith(
      buildSellerVetUrl({ url: endpoint }),
      expect.objectContaining({ method: "GET" }),
    );
  });
});

describe("fetchTokenVerdictBatch", () => {
  it("builds batch URL and GETs", async () => {
    const t1 = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913";
    const t2 = "0x4200000000000000000000000000000000000006";
    const fetchFn = vi.fn(async () =>
      new Response(JSON.stringify({ count: 2 }), { status: 200 }),
    );
    await fetchTokenVerdictBatch({ tokens: [t1, t2] }, { fetchFn });
    expect(fetchFn).toHaveBeenCalledWith(
      buildTokenVerdictBatchUrl({ tokens: `${t1},${t2}` }),
      expect.objectContaining({ method: "GET" }),
    );
  });
});

describe("Pathmint compile clients", () => {
  const payTo = "0xE2520f1497ee47645072a6214304807BC3340D58";

  it("POSTs pay-clearance compile JSON", async () => {
    const fetchFn = vi.fn(async () =>
      new Response(JSON.stringify({ ok: true }), { status: 200 }),
    );
    await fetchPayClearanceCompile(
      { payTo, amountUsd: 5 },
      { fetchFn },
    );
    expect(fetchFn).toHaveBeenCalledWith(
      buildPayClearanceCompileUrl({}),
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({ payTo, amountUsd: 5 }),
      }),
    );
  });

  it("POSTs live-seller compile JSON", async () => {
    const fetchFn = vi.fn(async () =>
      new Response(JSON.stringify({ ok: true }), { status: 200 }),
    );
    await fetchLiveSellerCompile({ job: "wallet balance" }, { fetchFn });
    expect(fetchFn).toHaveBeenCalledWith(
      buildLiveSellerCompileUrl({}),
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({ job: "wallet balance" }),
      }),
    );
  });

  it("POSTs merchant-truth compile JSON", async () => {
    const fetchFn = vi.fn(async () =>
      new Response(JSON.stringify({ ok: true }), { status: 200 }),
    );
    await fetchMerchantTruthCompile({ payTo }, { fetchFn });
    expect(fetchFn).toHaveBeenCalledWith(
      buildMerchantTruthCompileUrl({}),
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({ payTo }),
      }),
    );
  });
});