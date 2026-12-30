import { describe, expect, it, vi, afterEach } from "vitest";
import { checkBeforePay } from "../src/check.js";
import type { FetchLike } from "../src/safe-fetch.js";
import { buildPaymentRequiredV2 } from "./x402-helpers.js";
import { encodePaymentRequiredHeader } from "@x402/core/http";
import { PATHMINT_SELLER_VET_EXAMPLE, x402AcceptBody } from "./fixtures.js";

const SELLER = "https://api.example.com/paid-route";

function requestUrl(input: RequestInfo | URL): string {
  if (typeof input === "string") return input;
  if (input instanceof URL) return input.href;
  return input.url;
}

function withX402Retry(inner: FetchLike): FetchLike {
  return async (input, init) => {
    const first = await inner(input, init);
    if (first.status === 402) return inner(input, init);
    return first;
  };
}

function payingOptions() {
  return {
    createPayingFetch: (transport: FetchLike) => withX402Retry(transport),
    safeFetch: { allowHttpLocalhost: true } as const,
  };
}

async function requestJsonBody(
  input: RequestInfo | URL,
  init?: RequestInit,
): Promise<unknown> {
  const req = input instanceof Request ? input : new Request(input, init);
  return JSON.parse(await req.clone().text());
}

describe("pay-clearance seller probe", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("sends parsed PAYMENT-REQUIRED terms to compile, not an empty JSON body", async () => {
    let compilePaymentRequired: unknown;
    let compileCalls = 0;
    const sellerPr = buildPaymentRequiredV2(0.01, SELLER);
    const header = encodePaymentRequiredHeader(sellerPr);

    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = requestUrl(input);
        if (url.includes("api.example.com")) {
          return new Response("{}", {
            status: 402,
            headers: {
              "PAYMENT-REQUIRED": header,
              "content-type": "application/json",
            },
          });
        }
        if (url.includes("quote")) {
          return new Response(JSON.stringify({ recommend: "BUY_COMPILE" }), {
            status: 200,
          });
        }
        if (url.includes("x402-pay-clearance/compile")) {
          compileCalls += 1;
          const body = (await requestJsonBody(input, init)) as {
            paymentRequired?: unknown;
          };
          compilePaymentRequired = body.paymentRequired;
          return new Response(JSON.stringify({ compile_verdict: "CLEAR" }), {
            status: 200,
          });
        }
        return new Response("not found", { status: 404 });
      }),
    );

    const out = await checkBeforePay(
      { sellerUrl: SELLER, amountUsd: 5, maxSpendUsdc: 0.3, timeoutMs: 10_000 },
      payingOptions(),
    );

    expect(compileCalls).toBe(1);
    expect(compilePaymentRequired).toMatchObject({
      accepts: [{ payTo: sellerPr.accepts[0].payTo }],
    });
    expect(out.plannedChecks.some((c) => c.kind === "pathmint-pay-clearance")).toBe(
      true,
    );
  });

  it("replans to seller vet when the probe throws (no compile call)", async () => {
    let compileCalls = 0;
    let vetCalls = 0;

    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = requestUrl(input);
        if (new URL(url).hostname === "api.example.com") {
          throw new Error("network down");
        }
        if (url.includes("quote")) {
          return new Response(JSON.stringify({ recommend: "BUY_COMPILE" }), {
            status: 200,
          });
        }
        if (url.includes("x402-pay-clearance/compile")) {
          compileCalls += 1;
          return new Response(JSON.stringify({ compile_verdict: "CLEAR" }), {
            status: 200,
          });
        }
        if (url.includes("/v1/seller/vet")) {
          vetCalls += 1;
          const first = vetCalls === 1;
          if (vetCalls === 1) {
            return new Response(JSON.stringify(x402AcceptBody(0.08)), {
              status: 402,
              headers: { "content-type": "application/json" },
            });
          }
          return new Response(JSON.stringify(PATHMINT_SELLER_VET_EXAMPLE), {
            status: 200,
          });
        }
        return new Response("not found", { status: 404 });
      }),
    );

    const out = await checkBeforePay(
      { sellerUrl: SELLER, amountUsd: 5, maxSpendUsdc: 0.3, timeoutMs: 10_000 },
      payingOptions(),
    );

    expect(compileCalls).toBe(0);
    expect(out.plannedChecks[0]?.kind).toBe("pathmint-seller-vet");
    expect(vetCalls).toBeGreaterThanOrEqual(1);
    expect(
      out.reasons.some((r) => /seller vet instead of pay-clearance/i.test(r)),
    ).toBe(true);
  });
});