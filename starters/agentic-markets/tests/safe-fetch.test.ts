import { describe, expect, it } from "vitest";
import { createSafeFetch, SafeFetchError } from "../src/safe-fetch.js";

describe("agentic-markets safe fetch", () => {
  it("refuses redirects on paid endpoints", async () => {
    const safe = createSafeFetch(async () =>
      new Response(null, { status: 308, headers: { Location: "https://other.test" } }),
    );
    await expect(safe("https://signals.test/x")).rejects.toThrow(SafeFetchError);
  });
});