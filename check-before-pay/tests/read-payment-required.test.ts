import { describe, expect, it } from "vitest";
import { readPaymentRequiredFrom402 } from "../src/x402-payment-required.js";
import { ResponseBodyTooLargeError } from "@x402/core/http";

describe("readPaymentRequiredFrom402 size limit", () => {
  it("refuses oversized untrusted seller 402 bodies", async () => {
    const huge = "x".repeat(16 * 1024);
    const res = new Response(huge, {
      status: 402,
      headers: { "content-type": "application/json" },
    });
    await expect(readPaymentRequiredFrom402(res, { maxBytes: 4096 })).rejects.toBeInstanceOf(
      ResponseBodyTooLargeError,
    );
  });
});