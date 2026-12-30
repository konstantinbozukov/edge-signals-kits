import { describe, expect, it, vi } from "vitest";
import { createSafeFetch, type FetchLike } from "../src/safe-fetch.js";

describe("createSafeFetch", () => {
  it("preserves payment headers when @x402/fetch retries with Request only (no init)", async () => {
    const seen: string[] = [];
    const inner: FetchLike = vi.fn(async (input: RequestInfo | URL) => {
      const req = input instanceof Request ? input : new Request(input);
      seen.push(req.headers.get("payment-signature") ?? "(none)");
      if (seen.length === 1) {
        return new Response("pay", { status: 402 });
      }
      return new Response("ok", { status: 200 });
    });

    const safe = createSafeFetch(inner, { allowHttpLocalhost: true });

    const first = new Request("http://127.0.0.1/resource", { method: "GET" });
    await safe(first);

    const retry = new Request("http://127.0.0.1/resource", { method: "GET" });
    retry.headers.set("payment-signature", "fake-sig");
    await safe(retry);

    expect(seen).toEqual(["(none)", "fake-sig"]);
  });
});