import { describe, expect, it } from "vitest";
import { createBudgetEnforcingFetch } from "../src/budget-fetch.js";
import { SessionBudget } from "../src/session-budget.js";
import { createSafeFetch } from "../src/safe-fetch.js";
import { BudgetRefusalError } from "../src/session-budget.js";
import {
  createFakeShopFetch,
  wrapRealX402PayingFetch,
} from "./x402-helpers.js";
import { BASE_CHAIN_EIP155 } from "../src/catalog.js";
import { buildAccept } from "./x402-helpers.js";

const SHOP_URL = "http://127.0.0.1:9/shop";

function payingPipeline(
  inner: ReturnType<typeof createFakeShopFetch>["fetch"],
  maxUsd: number,
) {
  const budget = new SessionBudget(maxUsd);
  const transport = createBudgetEnforcingFetch(
    createSafeFetch(inner, { allowHttpLocalhost: true }),
    budget,
  );
  const paying = wrapRealX402PayingFetch(transport);
  return { paying, budget };
}

describe("x402 e2e (real @x402/fetch + @x402/evm + viem)", () => {
  it("pays once for $0.08 and records actualSpendUsd", async () => {
    const shop = createFakeShopFetch(SHOP_URL, { priceUsd: 0.08 });
    const { paying, budget } = payingPipeline(shop.fetch, 0.1);
    const res = await paying(SHOP_URL);
    expect(res.status).toBe(200);
    expect(shop.sawPayment()).toBe(true);
    expect(budget.actualSpendUsd).toBeCloseTo(0.08, 6);
  });

  it("refuses when PAYMENT-REQUIRED header asks $5 while body advertises $0.08", async () => {
    const shop = createFakeShopFetch(SHOP_URL, {
      priceUsd: 0.08,
      headerPriceUsd: 5,
      bodyPriceUsd: 0.08,
    });
    const { paying, budget } = payingPipeline(shop.fetch, 0.2);
    await expect(paying(SHOP_URL)).rejects.toBeInstanceOf(BudgetRefusalError);
    expect(shop.sawPayment()).toBe(false);
    expect(budget.actualSpendUsd).toBe(0);
  });

  it("refuses when a second accept entry exceeds the cap", async () => {
    const shop = createFakeShopFetch(SHOP_URL, {
      priceUsd: 0.08,
      extraAccepts: [buildAccept(2)],
    });
    const { paying, budget } = payingPipeline(shop.fetch, 0.1);
    await expect(paying(SHOP_URL)).rejects.toBeInstanceOf(BudgetRefusalError);
    expect(shop.sawPayment()).toBe(false);
    expect(budget.actualSpendUsd).toBe(0);
  });

  it("refuses wrong network or asset", async () => {
    const shop = createFakeShopFetch(SHOP_URL, { priceUsd: 0.08 });
    const inner = shop.fetch;
    const wrapped: typeof inner = async (input, init) => {
      const res = await inner(input, init);
      if (res.status !== 402) return res;
      const body = {
        x402Version: 1,
        accepts: [
          {
            scheme: "exact",
            network: "eip155:1",
            asset: "0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48",
            amount: "80000",
            payTo: "0x0000000000000000000000000000000000000001",
            maxTimeoutSeconds: 300,
            extra: { name: "USD Coin", version: "2" },
          },
        ],
      };
      return new Response(JSON.stringify(body), {
        status: 402,
        headers: { "content-type": "application/json" },
      });
    };
    const { paying } = payingPipeline(wrapped, 1);
    await expect(paying(SHOP_URL)).rejects.toMatchObject({
      name: "X402PaymentRejectedError",
    });
    expect(shop.sawPayment()).toBe(false);
  });

  it("refuses missing payment terms", async () => {
    const inner = async () =>
      new Response("{}", {
        status: 402,
        headers: { "content-type": "application/json" },
      });
    const { paying } = payingPipeline(inner, 0.1);
    await expect(paying(SHOP_URL)).rejects.toBeInstanceOf(BudgetRefusalError);
  });

  it("counts spend when paid response errors after payment was sent", async () => {
    const shop = createFakeShopFetch(SHOP_URL, {
      priceUsd: 0.08,
      paidStatus: 500,
    });
    const { paying, budget } = payingPipeline(shop.fetch, 0.1);
    const res = await paying(SHOP_URL);
    expect(res.status).toBe(500);
    expect(shop.sawPayment()).toBe(true);
    expect(budget.actualSpendUsd).toBeCloseTo(0.08, 6);
    expect(budget.paymentSpendUncertain).toBe(true);
  });

  it("never sends payment header when budget refuses header price", async () => {
    const shop = createFakeShopFetch(SHOP_URL, {
      priceUsd: 0.08,
      headerPriceUsd: 5,
      bodyPriceUsd: 0.08,
    });
    const { paying } = payingPipeline(shop.fetch, 0.2);
    await expect(paying(SHOP_URL)).rejects.toBeInstanceOf(BudgetRefusalError);
    expect(shop.sawPayment()).toBe(false);
  });

  it("requires Base USDC network label", () => {
    expect(BASE_CHAIN_EIP155).toBe("eip155:8453");
  });
});