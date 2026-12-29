import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { checkBeforePay } from "../src/check.js";
import type { FetchLike } from "../src/safe-fetch.js";
import { assertSafeSellerUrl, SellerUrlValidationError } from "../src/validate-seller-url.js";
import { planChecks } from "../src/plan.js";
import { combineLevels } from "../src/verdict.js";
import {
  EDGE_TOKEN_RISK_EXAMPLE,
  EDGE_TOKEN_VERDICT_EXAMPLE,
  PATHMINT_PING_EXAMPLE,
  PATHMINT_SELLER_VET_EXAMPLE,
  x402AcceptBody,
} from "./fixtures.js";

const SELLER = "https://api.example.com/paid";
const TOKEN = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913";

function requestUrl(input: RequestInfo | URL): string {
  if (typeof input === "string") return input;
  if (input instanceof URL) return input.href;
  return input.url;
}

function shopHandlers(
  handlers: Record<string, (url: string, init?: RequestInit) => Response | Promise<Response>>,
) {
  return vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = requestUrl(input);
    for (const [prefix, fn] of Object.entries(handlers)) {
      if (url.includes(prefix)) return fn(url, init);
    }
    return new Response("not found", { status: 404 });
  });
}

/** Simulates @x402/fetch retry after a budget-checked 402. */
function withX402Retry(inner: FetchLike): FetchLike {
  return async (input, init) => {
    const first = await inner(input, init);
    if (first.status === 402) {
      return inner(input, init);
    }
    return first;
  };
}

function installGlobalShopMock(
  handler: ReturnType<typeof shopHandlers>,
): void {
  vi.stubGlobal("fetch", handler);
}

function payingOptions() {
  return {
    createPayingFetch: (transport: FetchLike) => withX402Retry(transport),
  };
}

function paidSellerVetMock(body: unknown, priceUsd = 0.08) {
  let calls = 0;
  installGlobalShopMock(
    shopHandlers({
      "/v1/seller/vet": () => {
        calls += 1;
        if (calls === 1) {
          return new Response(JSON.stringify(x402AcceptBody(priceUsd)), {
            status: 402,
            headers: { "content-type": "application/json" },
          });
        }
        return new Response(JSON.stringify(body), { status: 200 });
      },
    }),
  );
}

describe("assertSafeSellerUrl", () => {
  it("rejects http localhost", () => {
    expect(() => assertSafeSellerUrl("http://127.0.0.1/x")).toThrow(
      SellerUrlValidationError,
    );
  });
  it("rejects IPv6 ULA", () => {
    expect(() => assertSafeSellerUrl("https://[fd00::1]/x")).toThrow(
      SellerUrlValidationError,
    );
  });
  it("rejects link-local IPv6", () => {
    expect(() => assertSafeSellerUrl("https://[fe80::1]/x")).toThrow(
      SellerUrlValidationError,
    );
  });
  it("rejects IPv4-mapped private", () => {
    expect(() => assertSafeSellerUrl("https://[::ffff:127.0.0.1]/x")).toThrow(
      SellerUrlValidationError,
    );
  });
  it("rejects CGNAT 100.64.0.0/10", () => {
    expect(() => assertSafeSellerUrl("https://100.64.0.1/x")).toThrow(
      SellerUrlValidationError,
    );
  });
  it("rejects trailing-dot hostname", () => {
    expect(() => assertSafeSellerUrl("https://localhost./x")).toThrow(
      SellerUrlValidationError,
    );
  });
});

describe("combineLevels", () => {
  it("fail wins over unknown", () => {
    expect(combineLevels(["unknown", "fail"])).toBe("fail");
    expect(combineLevels(["fail", "unknown"])).toBe("fail");
  });
});

describe("planChecks total budget", () => {
  it("skips token when no budget remains after seller check", () => {
    const { checks, skipped } = planChecks({
      sellerUrl: SELLER,
      token: TOKEN,
      maxSpendUsdc: 0.08,
    });
    expect(checks.map((c) => c.kind)).toEqual(["pathmint-seller-vet"]);
    expect(skipped.some((s) => /token/i.test(s))).toBe(true);
  });
});

describe("checkBeforePay", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("returns payment_required without fetchFn", async () => {
    const out = await checkBeforePay({
      sellerUrl: SELLER,
      amountUsd: 1,
    });
    expect(out.outcome).toBe("payment_required");
    expect(out.actualSpendUsd).toBe(0);
    expect(out.howToPay).toMatch(/X402_PAYER_PRIVATE_KEY/);
  });

  it("paying fetch never requests the seller host", async () => {
    const payingUrls: string[] = [];
    installGlobalShopMock(
      shopHandlers({
        "/v1/paths/x402-pay-clearance/compile": () =>
          new Response(JSON.stringify({ compile_verdict: "CLEAR" }), {
            status: 200,
          }),
      }),
    );
    const orig = globalThis.fetch;
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = requestUrl(input);
        if (url.includes("pathmint.edge.report")) {
          payingUrls.push(url);
        }
        if (url.includes("api.example.com")) {
          return new Response(JSON.stringify({ x: 1 }), {
            status: 402,
            headers: { "content-type": "application/json" },
          });
        }
        if (url.includes("quote")) {
          return new Response(JSON.stringify({ recommend: "BUY_COMPILE" }), {
            status: 200,
          });
        }
        return orig(input, init);
      }),
    );

    await checkBeforePay(
      { sellerUrl: SELLER, amountUsd: 5, maxSpendUsdc: 0.3 },
      payingOptions(),
    );

    expect(
      payingUrls.some((u) => {
        try {
          return new URL(u).hostname === "api.example.com";
        } catch {
          return false;
        }
      }),
    ).toBe(false);
  });

  it("passes with OpenAPI seller vet TRUSTED fixture", async () => {
    const body = { ...PATHMINT_SELLER_VET_EXAMPLE, vet_verdict: "TRUSTED" as const };
    paidSellerVetMock(body);
    const out = await checkBeforePay(
      { sellerUrl: SELLER, amountUsd: 1, maxSpendUsdc: 0.1 },
      payingOptions(),
    );
    expect(out.outcome).toBe("pass");
    expect(out.actualSpendUsd).toBe(0);
  });

  it("warns with OpenAPI CAUTION fixture", async () => {
    paidSellerVetMock(PATHMINT_SELLER_VET_EXAMPLE);
    const out = await checkBeforePay(
      { sellerUrl: SELLER, amountUsd: 2, maxSpendUsdc: 0.1 },
      payingOptions(),
    );
    expect(out.outcome).toBe("warn");
  });

  it("fails on FAIL vet_verdict", async () => {
    paidSellerVetMock({
      ...PATHMINT_SELLER_VET_EXAMPLE,
      vet_verdict: "FAIL",
    });
    const out = await checkBeforePay(
      { sellerUrl: SELLER, amountUsd: 2, maxSpendUsdc: 0.1 },
      payingOptions(),
    );
    expect(out.outcome).toBe("fail");
  });

  it("unknown when vet_verdict missing", async () => {
    const { vet_verdict: _, ...noVerdict } = PATHMINT_SELLER_VET_EXAMPLE;
    paidSellerVetMock(noVerdict);
    const out = await checkBeforePay(
      { sellerUrl: SELLER, amountUsd: 1, maxSpendUsdc: 0.1 },
      payingOptions(),
    );
    expect(out.outcome).toBe("unknown");
    expect(out.outcome).not.toBe("pass");
  });

  it("ping live alone is warn not pass", async () => {
    installGlobalShopMock(
      shopHandlers({
        "/v1/ping": () =>
          new Response(JSON.stringify(PATHMINT_PING_EXAMPLE), { status: 200 }),
      }),
    );
    const out = await checkBeforePay(
      { sellerUrl: SELLER, amountUsd: 0.001, maxSpendUsdc: 0.02 },
      payingOptions(),
    );
    expect(out.outcome).toBe("warn");
  });

  it("unknown on timeout", async () => {
    const fetchFn = vi.fn(
      (input: RequestInfo | URL, init?: RequestInit) =>
        new Promise<Response>((resolve, reject) => {
          const signal =
            init?.signal ??
            (input instanceof Request ? input.signal : undefined);
          const timer = setTimeout(
            () => resolve(new Response("{}", { status: 200 })),
            500,
          );
          signal?.addEventListener("abort", () => {
            clearTimeout(timer);
            reject(new DOMException("Aborted", "AbortError"));
          });
        }),
    );
    installGlobalShopMock(fetchFn);
    const out = await checkBeforePay(
      {
        sellerUrl: SELLER,
        amountUsd: 1,
        maxSpendUsdc: 0.1,
        timeoutMs: 5,
      },
      payingOptions(),
    );
    expect(out.outcome).toBe("unknown");
    expect(out.reasons.some((r) => /timed out|aborted/i.test(r))).toBe(true);
  });

  it("refuses when live 402 price exceeds remaining budget", async () => {
    installGlobalShopMock(
      shopHandlers({
        "/v1/seller/vet": () =>
          new Response(JSON.stringify(x402AcceptBody(0.09)), {
            status: 402,
            headers: { "content-type": "application/json" },
          }),
      }),
    );
    const out = await checkBeforePay(
      { sellerUrl: SELLER, amountUsd: 1, maxSpendUsdc: 0.08 },
      payingOptions(),
    );
    expect(out.outcome).toBe("unknown");
    expect(out.actualSpendUsd).toBe(0);
    expect(out.reasons.join(" ")).toMatch(/remaining budget/i);
  });

  it("maps token verdict AVOID with OpenAPI-shaped body", async () => {
    installGlobalShopMock(
      shopHandlers({
        "/v1/token-verdict": () =>
          new Response(
            JSON.stringify({
              ...EDGE_TOKEN_VERDICT_EXAMPLE,
              grade: "F",
              band: "AVOID",
            }),
            { status: 200 },
          ),
      }),
    );
    const out = await checkBeforePay(
      { token: TOKEN, amountUsd: 5, maxSpendUsdc: 0.1 },
      payingOptions(),
    );
    expect(out.outcome).toBe("fail");
  });

  it("uses token-risk fixture", async () => {
    let calls = 0;
    installGlobalShopMock(
      shopHandlers({
        "/v1/token-risk": () => {
          calls += 1;
          if (calls === 1) {
            return new Response(JSON.stringify(x402AcceptBody(0.001)), {
              status: 402,
              headers: { "content-type": "application/json" },
            });
          }
          return new Response(JSON.stringify(EDGE_TOKEN_RISK_EXAMPLE), {
            status: 200,
          });
        },
      }),
    );
    const out = await checkBeforePay(
      { token: TOKEN, amountUsd: 0.5, maxSpendUsdc: 0.01 },
      payingOptions(),
    );
    expect(out.outcome).toBe("pass");
    expect(out.actualSpendUsd).toBe(0);
  });

  it("does not throw when pay-clearance quote fails", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new Error("network down");
      }),
    );
    const out = await checkBeforePay({
      sellerUrl: SELLER,
      amountUsd: 5,
      maxSpendUsdc: 0.1,
    });
    expect(out.outcome).toBe("payment_required");
    vi.unstubAllGlobals();
  });

  it("rejects invalid amountUsd", async () => {
    const out = await checkBeforePay({
      sellerUrl: SELLER,
      amountUsd: Number.NaN,
    });
    expect(out.outcome).toBe("unknown");
  });

  it("fail wins when one check errors and another fails", async () => {
    installGlobalShopMock(
      shopHandlers({
        "/v1/seller/vet": () =>
          new Response(
            JSON.stringify({
              ...PATHMINT_SELLER_VET_EXAMPLE,
              vet_verdict: "FAIL",
            }),
            { status: 200 },
          ),
        "/v1/token-verdict": () =>
          new Response(JSON.stringify(x402AcceptBody(0.01)), {
            status: 402,
            headers: { "content-type": "application/json" },
          }),
      }),
    );
    const out = await checkBeforePay(
      {
        sellerUrl: SELLER,
        token: TOKEN,
        amountUsd: 5,
        maxSpendUsdc: 0.2,
      },
      payingOptions(),
    );
    expect(out.outcome).toBe("fail");
  });
});

describe("pay-clearance verdict aliases", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("accepts compile_verdict CLEAR", async () => {
    installGlobalShopMock(
      shopHandlers({
        "/v1/paths/x402-pay-clearance/compile": () =>
          new Response(JSON.stringify({ compile_verdict: "CLEAR" }), {
            status: 200,
          }),
      }),
    );
    const orig = globalThis.fetch;
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = requestUrl(input);
        if (url.includes("api.example.com")) {
          return new Response(JSON.stringify(x402AcceptBody(0.01)), {
            status: 402,
            headers: { "content-type": "application/json" },
          });
        }
        if (url.includes("quote")) {
          return new Response(JSON.stringify({ recommend: "BUY_COMPILE" }), {
            status: 200,
          });
        }
        return orig(input, init);
      }),
    );
    const out = await checkBeforePay(
      { sellerUrl: SELLER, amountUsd: 5, maxSpendUsdc: 0.3 },
      payingOptions(),
    );
    expect(out.outcome).toBe("pass");
  });
});