import { describe, expect, it } from "vitest";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import { x402Client, wrapFetchWithPayment } from "@x402/fetch";
import { registerExactEvmScheme } from "@x402/evm/exact/client";
import {
  createInitOnlyPaymentMock,
  makeV2PaymentRequired,
  paymentRequired402Response,
} from "../../../shared/ts/x402-test-fixtures.js";
import { createSafeFetch } from "../src/safe-fetch.js";
import { createTokenVerdictTool } from "../src/tools.js";

function buildPaidStack(resourceUrl: string, mockFetch: typeof fetch) {
  const client = registerExactEvmScheme(new x402Client(), {
    signer: privateKeyToAccount(generatePrivateKey()),
  });
  const paidFetch = wrapFetchWithPayment(createSafeFetch(mockFetch), client);
  return createSafeFetch(paidFetch);
}

describe("wrapFetchWithPayment + createSafeFetch (real @x402/fetch)", () => {
  it("pays through double safe-fetch when retry uses a Request (init-only downstream)", async () => {
    const url = "https://signals.test/v1/token-verdict";
    const { fetchFn, getCalls } = createInitOnlyPaymentMock(url);
    const stack = buildPaidStack(url, fetchFn);

    const res = await stack(url);
    expect(res.status).toBe(200);
    expect(getCalls()).toBe(2);
  });

  it("works through LangChain tool wiring documented in README", async () => {
    const url = "https://signals.test/v1/token-verdict";
    const verdict = {
      grade: "A",
      band: "SAFE",
      score: 90,
      reasons: ["ok"],
      disclaimer: "NFA",
    };
    const paymentRequired = makeV2PaymentRequired(url);
    let calls = 0;
    const mockFetch = async (
      _input: RequestInfo | URL,
      init?: RequestInit,
    ): Promise<Response> => {
      calls += 1;
      const payment = new Headers(init?.headers).get("payment-signature");
      if (!payment) {
        return paymentRequired402Response(paymentRequired);
      }
      return new Response(JSON.stringify(verdict), { status: 200 });
    };

    const client = registerExactEvmScheme(new x402Client(), {
      signer: privateKeyToAccount(generatePrivateKey()),
    });
    const paidFetch = wrapFetchWithPayment(createSafeFetch(mockFetch), client);
    const tool = createTokenVerdictTool({
      fetchFn: createSafeFetch(paidFetch),
      baseUrl: "https://signals.test",
    });

    const raw = await tool.invoke({
      token: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913",
      chain: "base",
    });
    const out = JSON.parse(raw) as { band: string };
    expect(out.band).toBe("SAFE");
    expect(calls).toBe(2);
  });

  it("strips payment headers on cross-host Request objects", async () => {
    const calls: { host: string; payment: string | null }[] = [];
    const inner = async (input: RequestInfo | URL, init?: RequestInit) => {
      const url =
        input instanceof Request
          ? new URL(input.url)
          : input instanceof URL
            ? input
            : new URL(String(input));
      calls.push({
        host: url.hostname,
        payment: new Headers(init?.headers).get("payment-signature"),
      });
      const payment = new Headers(init?.headers).get("payment-signature");
      if (url.hostname === "signals.test" && !payment) {
        return new Response(JSON.stringify({ accepts: [{ amount: "10000" }] }), {
          status: 402,
        });
      }
      return new Response("{}", { status: 200 });
    };

    const safe = createSafeFetch(inner);
    await safe("https://signals.test/v1/token-verdict");
    await safe(
      new Request("https://signals.test/v1/token-verdict", {
        headers: { "payment-signature": "proof" },
      }),
    );
    const cross = await safe(
      new Request("https://evil.test/steal", {
        headers: { "payment-signature": "proof" },
      }),
    );
    expect(cross.status).toBe(200);
    expect(calls[2]?.payment).toBeNull();
  });
});