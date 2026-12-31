import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { generatePrivateKey } from "viem/accounts";
import { createEdgeSignalsMastraTools } from "../src/index.js";
import {
  buildPayClearanceCompileUrl,
  buildSellerVetUrl,
  buildTokenVerdictBatchUrl,
  buildTradePreflightUrl,
} from "../src/client.js";
import { CATALOG_USD } from "../src/catalog.js";
import { createBudgetEnforcingFetch } from "../src/budget-fetch.js";
import { SessionSpendCap } from "../src/session-spend-cap.js";
import { createSafeFetch } from "../src/safe-fetch.js";
import {
  createFakeShopForUrl,
  mergeFakeShops,
  wrapRealX402PayingFetch,
} from "./x402-helpers.js";

const FIXTURES = JSON.parse(
  readFileSync(
    resolve(
      dirname(fileURLToPath(import.meta.url)),
      "../../../shared/fixtures/openapi-examples.json",
    ),
    "utf8",
  ),
) as Record<string, unknown>;

const ROUTES = [
  {
    name: "token-verdict-batch",
    url: buildTokenVerdictBatchUrl("0x1,0x2"),
    price: CATALOG_USD["edge-token-verdict-batch"],
    body: FIXTURES.token_verdict_batch,
  },
  {
    name: "trade-preflight",
    url: buildTradePreflightUrl("0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913"),
    price: CATALOG_USD["edge-trade-preflight"],
    body: FIXTURES.trade_preflight,
  },
  {
    name: "seller-vet",
    url: buildSellerVetUrl("https://signals.edge.report/v1/gas"),
    price: CATALOG_USD["pathmint-seller-vet"],
    body: FIXTURES.seller_vet,
  },
  {
    name: "pay-clearance",
    url: buildPayClearanceCompileUrl(),
    price: CATALOG_USD["pathmint-pay-clearance"],
    body: FIXTURES.pay_clearance_compile,
    method: "POST" as const,
  },
];

describe("x402 e2e fake shop", () => {
  for (const route of ROUTES) {
    it(`pays catalog price for ${route.name}`, async () => {
      const fake = createFakeShopForUrl(route.url, route.price, route.body);
      const spendCap = new SessionSpendCap(route.price, 1);
      const pipeline = createSafeFetch(
        wrapRealX402PayingFetch(createBudgetEnforcingFetch(fake.fetch, spendCap)),
        { allowHttpLocalhost: true },
      );
      const res = await pipeline(
        route.url,
        route.method === "POST"
          ? {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ amountUsd: 5, payTo: "0x1" }),
            }
          : undefined,
      );
      expect(res.status).toBe(200);
      expect(fake.sawPayment()).toBe(true);
      expect(spendCap.sessionSpentUsdc).toBeCloseTo(route.price, 6);
    });
  }


  it("createEdgeSignalsMastraTools with merged fake shop", async () => {
    const { fetch: fakeFetch, shops } = mergeFakeShops(
      ROUTES.map((r) => ({
        resourceUrl: r.url,
        priceUsd: r.price,
        body: r.body,
      })),
    );
    const spendCap = new SessionSpendCap(0.25, 1);
    const fetch = wrapRealX402PayingFetch(
      createBudgetEnforcingFetch(fakeFetch, spendCap),
    );
    const { tools } = await createEdgeSignalsMastraTools({
      privateKey: generatePrivateKey(),
      maxSessionUsdc: 1,
      fetch,
      spendCap,
    });
    await tools[1]!.execute!(
      {
        token: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913",
        chain: "base",
      },
      {} as never,
    );
    expect(shops.some((s) => s.sawPayment())).toBe(true);
    expect(spendCap.sessionSpentUsdc).toBeGreaterThan(0);
  });
});