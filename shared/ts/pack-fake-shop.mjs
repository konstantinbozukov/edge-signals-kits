/**
 * Local fake Edge Signals / Pathmint + facilitator for packed-tarball x402 tests.
 * No mainnet — uses throwaway signer from PACK_TEST_PRIVATE_KEY.
 */
import { readFileSync } from "node:fs";
import { encodePaymentRequiredHeader } from "@x402/core/http";

export const BASE_USDC = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913";
export const PAY_TO = "0x0000000000000000000000000000000000000001";
export const FACILITATOR_PREFIX = "https://facilitator.pack-test.local/";

const PRICE_ATOMIC = {
  "token-verdict": 10_000n,
  "trade-preflight": 50_000n,
  "token-verdict-batch": 160_000n,
  "pay-clearance": 250_000n,
  "live-seller": 350_000n,
  "merchant-truth": 550_000n,
};

function loadFixtures(fixturesPath) {
  return JSON.parse(readFileSync(fixturesPath, "utf8"));
}

function buildAccept(resourceUrl, amountAtomic) {
  return {
    scheme: "exact",
    network: "eip155:8453",
    asset: BASE_USDC,
    amount: amountAtomic.toString(),
    payTo: PAY_TO,
    maxTimeoutSeconds: 300,
    extra: { name: "USD Coin", version: "2" },
  };
}

function paymentRequiredFor(resourceUrl, amountAtomic) {
  return {
    x402Version: 2,
    resource: { url: resourceUrl },
    accepts: [buildAccept(resourceUrl, amountAtomic)],
  };
}

function hasPayment(req) {
  return (
    req.headers.has("payment-signature") ||
    req.headers.has("PAYMENT-SIGNATURE") ||
    req.headers.has("x-payment")
  );
}

function json402(resourceUrl, amountAtomic) {
  const pr = paymentRequiredFor(resourceUrl, amountAtomic);
  const header = encodePaymentRequiredHeader(pr);
  return new Response(JSON.stringify(pr), {
    status: 402,
    headers: {
      "PAYMENT-REQUIRED": header,
      "content-type": "application/json",
    },
  });
}

function json200(payload) {
  return new Response(JSON.stringify(payload), {
    status: 200,
    headers: { "content-type": "application/json" },
  });
}

/**
 * @param {string} fixturesPath absolute path to openapi-examples.json
 */
export function createPackFakeFetch(fixturesPath) {
  const F = loadFixtures(fixturesPath);
  const stats = {
    payments: new Map(),
    facilitatorRequests: 0,
  };

  const fetchFn = async (input, init) => {
    const req = new Request(input, init);
    const url = new URL(req.url);

    if (url.href.startsWith(FACILITATOR_PREFIX)) {
      stats.facilitatorRequests += 1;
      return json200({ success: true, status: "ok" });
    }

    const host = url.hostname;
    const path = url.pathname;

    function route(key, amount, paidBody) {
      if (host === "signals.edge.report" || host === "pathmint.edge.report") {
        if (hasPayment(req)) {
          stats.payments.set(key, (stats.payments.get(key) ?? 0) + 1);
          return json200(paidBody);
        }
        return json402(url.href, amount);
      }
      throw new Error(`Unexpected fetch URL in pack test: ${url.href}`);
    }

    if (host === "signals.edge.report" && path === "/v1/token-verdict") {
      return route("token-verdict", PRICE_ATOMIC["token-verdict"], F.token_verdict);
    }
    if (host === "signals.edge.report" && path === "/v1/trade/preflight") {
      return route(
        "trade-preflight",
        PRICE_ATOMIC["trade-preflight"],
        F.trade_preflight,
      );
    }
    if (host === "signals.edge.report" && path === "/v1/token-verdict/batch") {
      return route(
        "token-verdict-batch",
        PRICE_ATOMIC["token-verdict-batch"],
        F.token_verdict_batch,
      );
    }
    if (
      host === "pathmint.edge.report" &&
      path === "/v1/paths/x402-pay-clearance/compile" &&
      req.method === "POST"
    ) {
      return route(
        "pay-clearance",
        PRICE_ATOMIC["pay-clearance"],
        F.pay_clearance_compile,
      );
    }
    if (
      host === "pathmint.edge.report" &&
      path === "/v1/paths/x402-live-seller/compile" &&
      req.method === "POST"
    ) {
      return route(
        "live-seller",
        PRICE_ATOMIC["live-seller"],
        F.live_seller_compile,
      );
    }
    if (
      host === "pathmint.edge.report" &&
      path === "/v1/paths/x402-merchant-truth/compile" &&
      req.method === "POST"
    ) {
      return route(
        "merchant-truth",
        PRICE_ATOMIC["merchant-truth"],
        F.merchant_truth_compile,
      );
    }

    throw new Error(`Unexpected fetch URL in pack test: ${url.href}`);
  };

  return {
    fetchFn,
    stats,
    sawPayment: (key) => (stats.payments.get(key) ?? 0) > 0,
    getFacilitatorRequests: () => stats.facilitatorRequests,
  };
}