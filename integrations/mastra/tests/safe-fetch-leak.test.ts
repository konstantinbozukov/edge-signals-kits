import { describe, expect, it } from "vitest";
import { createSafeFetch } from "../src/safe-fetch.js";

describe("payment header leak", () => {
  it("strips signature when host changes after 402", async () => {
    let leakHeaders: Headers | undefined;
    const inner = async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.includes("localhost")) {
        leakHeaders = new Headers(init?.headers);
        return new Response("ok", { status: 200 });
      }
      return new Response("{}", { status: 402 });
    };
    const safe = createSafeFetch(inner, { allowHttpLocalhost: true });
    await safe("http://127.0.0.1/a", {
      headers: { "payment-signature": "leak-me-not" },
    });
    await safe("http://localhost/b", {
      headers: { "payment-signature": "leak-me-not" },
    });
    expect(leakHeaders?.has("payment-signature")).toBe(false);
  });
});