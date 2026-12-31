import { describe, expect, it } from "vitest";
import { encodePaymentRequiredHeader } from "@x402/core/http";
import { SessionSpendCap } from "../src/session-spend-cap.js";
import {
  enforcePaymentRequiredBudget,
  readPaymentRequiredFrom402,
} from "../src/x402-payment-required.js";
import { BASE_CHAIN_EIP155, BASE_USDC_ASSET } from "../src/catalog.js";

describe("readPaymentRequiredFrom402", () => {
  it("uses PAYMENT-REQUIRED header when body price differs", async () => {
    const url = "https://vouch.edge.report/v1/package-check";
    const headerUsd = 0.005;
    const bodyUsd = 5;
    const mk = (usd: number) => ({
      scheme: "exact",
      network: BASE_CHAIN_EIP155,
      asset: BASE_USDC_ASSET,
      amount: String(BigInt(Math.round(usd * 1_000_000))),
      payTo: "0x0000000000000000000000000000000000000001",
      maxTimeoutSeconds: 300,
      extra: { name: "USD Coin", version: "2" },
    });
    const pr = {
      x402Version: 2,
      resource: { url },
      accepts: [mk(headerUsd)],
    };
    const res = new Response(
      JSON.stringify({ x402Version: 1, accepts: [mk(bodyUsd)] }),
      {
        status: 402,
        headers: {
          "PAYMENT-REQUIRED": encodePaymentRequiredHeader(
            pr as Parameters<typeof encodePaymentRequiredHeader>[0],
          ),
          "content-type": "application/json",
        },
      },
    );
    const cap = new SessionSpendCap(0.01, 0.01);
    const paymentRequired = await readPaymentRequiredFrom402(res);
    expect(() =>
      enforcePaymentRequiredBudget(paymentRequired, cap, url),
    ).not.toThrow();
    expect(() =>
      enforcePaymentRequiredBudget(
        { accepts: [mk(0.02)] },
        cap,
        url,
      ),
    ).toThrow();
  });
});