import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { checkBeforePay } from "../src/check.js";
import { SellerUrlValidationError, assertSafeSellerUrl } from "../src/validate-seller-url.js";
import { planSellerCheck } from "../src/plan.js";

const SELLER = "https://api.example.com/paid";
const TOKEN = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913";

function jsonFetch(handlers: Record<string, (url: string, init?: RequestInit) => Response | Promise<Response>>) {
  return vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input.toString();
    for (const [prefix, fn] of Object.entries(handlers)) {
      if (url.includes(prefix)) return fn(url, init);
    }
    return new Response("not found", { status: 404 });
  });
}

describe("assertSafeSellerUrl", () => {
  it("rejects http localhost", () => {
    expect(() => assertSafeSellerUrl("http://127.0.0.1/x")).toThrow(SellerUrlValidationError);
  });
});

describe("planSellerCheck", () => {
  it("picks pay-clearance when stake and cap allow", () => {
    const p = planSellerCheck({
      sellerUrl: SELLER,
      amountUsd: 5,
      maxSpendUsdc: 0.25,
      payClearanceRecommended: true,
    });
    expect(p?.kind).toBe("pathmint-pay-clearance");
  });
});

describe("checkBeforePay", () => {
  it("returns payment_required without fetchFn", async () => {
    const out = await checkBeforePay({
      sellerUrl: SELLER,
      amountUsd: 1,
    });
    expect(out.outcome).toBe("payment_required");
    expect(out.estimatedSpendUsd).toBeGreaterThan(0);
    expect(out.howToPay).toMatch(/wrapFetchWithPayment/);
    expect(out.evidence).toHaveLength(0);
  });

  it("passes on TRUSTED seller vet", async () => {
    const fetchFn = jsonFetch({
      "/v1/seller/vet": () =>
        new Response(
          JSON.stringify({
            vet_verdict: "TRUSTED",
            score: 90,
            summary: "Looks fine",
          }),
          { status: 200 },
        ),
    });
    const out = await checkBeforePay(
      { sellerUrl: SELLER, amountUsd: 1, maxSpendUsdc: 0.1 },
      { fetchFn },
    );
    expect(out.outcome).toBe("pass");
    expect(out.evidence[0]?.httpStatus).toBe(200);
  });

  it("warns on CAUTION seller vet", async () => {
    const fetchFn = jsonFetch({
      "/v1/seller/vet": () =>
        new Response(
          JSON.stringify({ vet_verdict: "CAUTION", score: 55 }),
          { status: 200 },
        ),
    });
    const out = await checkBeforePay(
      { sellerUrl: SELLER, amountUsd: 2, maxSpendUsdc: 0.1 },
      { fetchFn },
    );
    expect(out.outcome).toBe("warn");
  });

  it("fails on FAIL seller vet", async () => {
    const fetchFn = jsonFetch({
      "/v1/seller/vet": () =>
        new Response(
          JSON.stringify({ vet_verdict: "FAIL", score: 10 }),
          { status: 200 },
        ),
    });
    const out = await checkBeforePay(
      { sellerUrl: SELLER, amountUsd: 2, maxSpendUsdc: 0.1 },
      { fetchFn },
    );
    expect(out.outcome).toBe("fail");
  });

  it("unknown when verdict missing", async () => {
    const fetchFn = jsonFetch({
      "/v1/seller/vet": () =>
        new Response(JSON.stringify({ score: 50 }), { status: 200 }),
    });
    const out = await checkBeforePay(
      { sellerUrl: SELLER, amountUsd: 1, maxSpendUsdc: 0.1 },
      { fetchFn },
    );
    expect(out.outcome).toBe("unknown");
    expect(out.outcome).not.toBe("pass");
  });

  it("unknown on timeout", async () => {
    const fetchFn = vi.fn(
      (_input: RequestInfo | URL, init?: RequestInit) =>
        new Promise<Response>((resolve, reject) => {
          const timer = setTimeout(
            () => resolve(new Response("{}", { status: 200 })),
            500,
          );
          init?.signal?.addEventListener("abort", () => {
            clearTimeout(timer);
            reject(new DOMException("Aborted", "AbortError"));
          });
        }),
    );
    const out = await checkBeforePay(
      {
        sellerUrl: SELLER,
        amountUsd: 1,
        maxSpendUsdc: 0.1,
        timeoutMs: 5,
      },
      { fetchFn },
    );
    expect(out.outcome).toBe("unknown");
    expect(
      out.reasons.some((r) => /timed out|aborted/i.test(r)),
    ).toBe(true);
  });

  it("unknown when no check fits maxSpendUsdc", async () => {
    const out = await checkBeforePay({
      sellerUrl: SELLER,
      amountUsd: 10,
      maxSpendUsdc: 0.005,
    });
    expect(out.outcome).toBe("unknown");
    expect(out.reasons.some((r) => r.includes("maxSpendUsdc"))).toBe(true);
  });

  it("maps token verdict AVOID to fail", async () => {
    const fetchFn = jsonFetch({
      "/v1/token-verdict": () =>
        new Response(
          JSON.stringify({
            grade: "F",
            band: "AVOID",
            score: 12,
            reasons: ["Honeypot signal"],
          }),
          { status: 200 },
        ),
    });
    const out = await checkBeforePay(
      { token: TOKEN, amountUsd: 5, maxSpendUsdc: 0.1 },
      { fetchFn },
    );
    expect(out.outcome).toBe("fail");
  });

  it("returns unknown on HTTP 402 from paid route", async () => {
    const fetchFn = jsonFetch({
      "/v1/seller/vet": () =>
        new Response(
          JSON.stringify({
            accepts: [{ amount: "80000" }],
          }),
          { status: 402, headers: { "content-type": "application/json" } },
        ),
    });
    const out = await checkBeforePay(
      { sellerUrl: SELLER, amountUsd: 1, maxSpendUsdc: 0.1 },
      { fetchFn },
    );
    expect(out.outcome).toBe("unknown");
    expect(out.outcome).not.toBe("pass");
  });
});

describe("pay-clearance path", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("uses compile when stake high and quote recommends BUY", async () => {
    const fetchFn = jsonFetch({
      "/v1/paths/x402-pay-clearance/quote": () =>
        new Response(
          JSON.stringify({ recommend: "BUY_COMPILE" }),
          { status: 200 },
        ),
      [SELLER]: () =>
        new Response(JSON.stringify({ x402: true }), {
          status: 402,
          headers: { "content-type": "application/json" },
        }),
      "/v1/paths/x402-pay-clearance/compile": () =>
        new Response(
          JSON.stringify({ compile_verdict: "CLEAR" }),
          { status: 200 },
        ),
    });
    const out = await checkBeforePay(
      { sellerUrl: SELLER, amountUsd: 5, maxSpendUsdc: 0.3 },
      { fetchFn },
    );
    expect(out.plannedChecks[0]?.kind).toBe("pathmint-pay-clearance");
    expect(out.outcome).toBe("pass");
  });
});