import { describe, expect, it, vi } from "vitest";
import {
  assertAllowedBaseUrl,
  createSafeFetch,
  SafeFetchError,
} from "../src/safe-fetch.js";
import {
  MAX_RESPONSE_BYTES,
  readResponseJsonLimited,
  ResponseTooLargeError,
} from "../src/read-response-json.js";
import { fetchTokenVerdict } from "../src/client.js";

const sampleVerdict = {
  grade: "A",
  band: "SAFE",
  score: 90,
  reasons: ["ok"],
  disclaimer: "NFA",
};

describe("createSafeFetch", () => {
  it("completes 402 -> paid retry -> 200 without sending payment headers cross-host", async () => {
    const calls: { url: string; payment?: string | null }[] = [];
  let attempt = 0;

    const inner: typeof fetch = async (input, init) => {
      const url = String(input);
      const headers = new Headers(init?.headers);
      calls.push({ url, payment: headers.get("payment-signature") });
      attempt += 1;
      if (attempt === 1) {
        return new Response(JSON.stringify({ accepts: [{ amount: "10000" }] }), {
          status: 402,
        });
      }
      return new Response(JSON.stringify(sampleVerdict), { status: 200 });
    };

    const safe = createSafeFetch(inner);
    const first = await safe("https://signals.test/v1/token-verdict");
    expect(first.status).toBe(402);

    const second = await safe("https://signals.test/v1/token-verdict", {
      headers: { "payment-signature": "test-proof" },
    });
    expect(second.status).toBe(200);
    expect(calls[1]?.payment).toBe("test-proof");

    const third = await safe("https://evil.test/steal", {
      headers: { "payment-signature": "test-proof" },
    });
    expect(third.status).toBe(200);
    expect(calls[2]?.payment).toBeNull();
  });

  it("refuses 3xx responses and does not resend payment headers", async () => {
    const inner = vi.fn(async () =>
      new Response(null, { status: 302, headers: { Location: "https://evil.test" } }),
    );
    const safe = createSafeFetch(inner);
    await expect(
      safe("https://signals.test/v1/token-verdict"),
    ).rejects.toThrow(SafeFetchError);
    expect(inner).toHaveBeenCalledWith(
      "https://signals.test/v1/token-verdict",
      expect.objectContaining({ redirect: "manual" }),
    );
  });

  it("refuses http base URLs except localhost in tests", () => {
    expect(() =>
      assertAllowedBaseUrl(new URL("http://signals.test/x")),
    ).toThrow(SafeFetchError);
    expect(() =>
      assertAllowedBaseUrl(new URL("http://127.0.0.1:9/x"), true),
    ).not.toThrow();
  });

  it("rejects oversized JSON bodies", async () => {
    const big = "x".repeat(MAX_RESPONSE_BYTES + 10);
    const res = new Response(JSON.stringify({ blob: big }), { status: 200 });
    await expect(readResponseJsonLimited(res)).rejects.toThrow(
      ResponseTooLargeError,
    );
  });
});

describe("fetchTokenVerdict integration", () => {
  it("applies safe fetch and body cap on success", async () => {
    const fetchFn = vi.fn(async () =>
      new Response(JSON.stringify(sampleVerdict), { status: 200 }),
    );
    const verdict = await fetchTokenVerdict("0x" + "a".repeat(40), {
      fetchFn,
      baseUrl: "https://signals.test",
    });
    expect(verdict.band).toBe("SAFE");
    expect(fetchFn).toHaveBeenCalledWith(
      expect.stringContaining("https://signals.test"),
      expect.objectContaining({ method: "GET", redirect: "manual" }),
    );
  });
});