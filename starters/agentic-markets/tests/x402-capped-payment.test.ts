import { describe, expect, it } from "vitest";
import { generatePrivateKey } from "viem/accounts";
import { createInitOnlyPaymentMock } from "../../../shared/ts/x402-test-fixtures.js";
import { createCappedPaymentFetch } from "../src/load-x402-payment.js";
import { SpendCap } from "../src/spend-cap.js";

describe("createCappedPaymentFetch", () => {
  it("enforces spend cap and completes x402 payment (init-only downstream)", async () => {
    const url = "https://signals.test/v1/token-verdict";
    const { fetchFn, getCalls } = createInitOnlyPaymentMock(url);

    const originalFetch = globalThis.fetch;
    globalThis.fetch = fetchFn as typeof fetch;
    try {
      const spendCap = new SpendCap(0.05, 1);
      const paid = await createCappedPaymentFetch(generatePrivateKey(), spendCap);
      const res = await paid(url);
      expect(res.status).toBe(200);
      expect(getCalls()).toBe(2);
      expect(spendCap.sessionSpentUsdc).toBeGreaterThan(0);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });
});