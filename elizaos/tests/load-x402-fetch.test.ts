import { describe, expect, it } from "vitest";
import { createInitOnlyPaymentMock } from "../../shared/ts/x402-test-fixtures.js";
import { loadX402Fetch } from "../src/loadX402Fetch.js";
import { generatePrivateKey } from "viem/accounts";

describe("loadX402Fetch", () => {
  it("completes v2 402 payment through double safe-fetch wrapper", async () => {
    const url = "https://signals.test/v1/token-verdict";
    const { fetchFn, getCalls } = createInitOnlyPaymentMock(url);

  const originalFetch = globalThis.fetch;
    globalThis.fetch = fetchFn as typeof fetch;
    try {
      const paid = await loadX402Fetch(generatePrivateKey());
      const res = await paid(url);
      expect(res.status).toBe(200);
      expect(getCalls()).toBe(2);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });
});