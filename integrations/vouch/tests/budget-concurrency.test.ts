import { describe, expect, it } from "vitest";
import { encodePaymentRequiredHeader } from "@x402/core/http";
import { createBudgetEnforcingFetch } from "../src/budget-fetch.js";
import { SessionSpendCap } from "../src/session-spend-cap.js";
import { BASE_CHAIN_EIP155, BASE_USDC_ASSET } from "../src/catalog.js";
import type { FetchLike } from "../src/safe-fetch.js";

const PAY_TO = "0x0000000000000000000000000000000000000001";

function quote402(url: string, usd: number): Response {
  const atomic = BigInt(Math.round(usd * 1_000_000));
  const pr = {
    x402Version: 2,
    resource: { url },
    accepts: [
      {
        scheme: "exact",
        network: BASE_CHAIN_EIP155,
        asset: BASE_USDC_ASSET,
        amount: atomic.toString(),
        payTo: PAY_TO,
        maxTimeoutSeconds: 300,
        extra: { name: "USD Coin", version: "2" },
      },
    ],
  };
  return new Response(JSON.stringify(pr), {
    status: 402,
    headers: {
      "PAYMENT-REQUIRED": encodePaymentRequiredHeader(
        pr as Parameters<typeof encodePaymentRequiredHeader>[0],
      ),
      "content-type": "application/json",
    },
  });
}

describe("SessionSpendCap concurrency", () => {
  it("serializes 402 budget checks so parallel calls cannot over-subscribe", async () => {
    const cap = new SessionSpendCap(0.01, 0.015);
    let inFlight = 0;
    let maxInFlight = 0;

    const inner: FetchLike = async () => {
      inFlight += 1;
      maxInFlight = Math.max(maxInFlight, inFlight);
      await new Promise((r) => setTimeout(r, 20));
      inFlight -= 1;
      return quote402("https://shop.test/v1", 0.01);
    };

    const fetch = createBudgetEnforcingFetch(inner, cap);
    await Promise.all([
      fetch("https://shop.test/v1/a").catch(() => undefined),
      fetch("https://shop.test/v1/b").catch(() => undefined),
    ]);
    expect(maxInFlight).toBe(1);
  });
});