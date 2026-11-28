import { describe, expect, it } from "vitest";
import {
  catalogPriceUsdcForUrl,
  parseX402PriceUsdc,
} from "../src/x402-price.js";

describe("parseX402PriceUsdc", () => {
  it("converts atomic USDC amount from x402 accepts", async () => {
    const body = {
      accepts: [{ amount: "10000", asset: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913" }],
    };
    const res = new Response(JSON.stringify(body), {
      status: 402,
      headers: { "content-type": "application/json" },
    });
    expect(await parseX402PriceUsdc(res)).toBe(0.01);
  });
});

describe("catalogPriceUsdcForUrl", () => {
  it("maps token-verdict to $0.01", () => {
    expect(
      catalogPriceUsdcForUrl(
        "https://signals.edge.report/v1/token-verdict?token=0x1",
      ),
    ).toBe(0.01);
  });
});