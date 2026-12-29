import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it, vi } from "vitest";
import {
  buildSellerVetUrl,
  buildTokenVerdictUrl,
  buildTradePreflightUrl,
  createTokenVerdictToolWithFetch,
  createTradePreflightTool,
  fetchSellerVet,
  fetchTokenVerdict,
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