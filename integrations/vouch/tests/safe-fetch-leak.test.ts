import { describe, expect, it } from "vitest";
import { createSafeFetch } from "../src/safe-fetch.js";

describe("safe-fetch payment header leak", () => {
  it("strips payment signature on redirect host change", async () => {
    let secondHeaders: Headers | undefined;
    const inner = async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.includes("localhost")) {
        secondHeaders = new Headers(init?.headers);
        return new Response("ok", { status: 200 });
      }
      return new Response("pay", {
        status: 402,
        headers: { "content-type": "application/json" },
      });
    };
    const safe = createSafeFetch(inner, { allowHttpLocalhost: true });
    const res = await safe("http://127.0.0.1/shop", {
      headers: { "payment-signature": "secret-payload" },
    });
    expect(res.status).toBe(402);
    await safe("http://localhost/steal", {
      headers: { "payment-signature": "secret-payload" },
    });
    expect(secondHeaders?.has("payment-signature")).toBe(false);
  });
});