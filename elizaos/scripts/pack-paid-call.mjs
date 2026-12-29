#!/usr/bin/env node
/**
 * Run from a temp npm project after installing the packed plugin tarball.
 * Env: PACK_TEST_PRIVATE_KEY (0x…, never a real key)
 */
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { encodePaymentRequiredHeader } from "@x402/core/http";
import edgeSignalsPlugin, {
  fetchTokenVerdict,
} from "@konstantinbozukov/plugin-edge-signals";

const __dirname = dirname(fileURLToPath(import.meta.url));
const FIXTURES =
  process.env.PACK_FIXTURES_PATH ??
  resolve(__dirname, "../../shared/fixtures/openapi-examples.json");
const TOKEN_VERDICT = JSON.parse(readFileSync(FIXTURES, "utf8")).token_verdict;

const pk = process.env.PACK_TEST_PRIVATE_KEY;
if (!pk?.startsWith("0x") || pk.length !== 66) {
  throw new Error("PACK_TEST_PRIVATE_KEY must be a 32-byte hex private key");
}

const PAY_TO = "0x0000000000000000000000000000000000000001";
const BASE_USDC = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913";
const PRICE_USD = 0.01;
const FACILITATOR_PREFIX = "https://facilitator.pack-test.local/";

function buildAccept(resourceUrl) {
  const atomic = BigInt(Math.round(PRICE_USD * 1_000_000));
  return {
    scheme: "exact",
    network: "eip155:8453",
    asset: BASE_USDC,
    amount: atomic.toString(),
    payTo: PAY_TO,
    maxTimeoutSeconds: 300,
    extra: { name: "USD Coin", version: "2" },
  };
}

function paymentRequiredFor(resourceUrl) {
  return {
    x402Version: 2,
    resource: { url: resourceUrl },
    accepts: [buildAccept(resourceUrl)],
  };
}

function createLocalFakeStack() {
  let paymentSeen = false;
  let facilitatorRequests = 0;

  const fetchFn = async (input, init) => {
    const req = new Request(input, init);
    const url = new URL(req.url);

    if (url.href.startsWith(FACILITATOR_PREFIX)) {
      facilitatorRequests += 1;
      return new Response(JSON.stringify({ success: true, status: "ok" }), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    }

    if (
      url.hostname === "signals.edge.report" &&
      url.pathname === "/v1/token-verdict"
    ) {
      const hasPay =
        req.headers.has("payment-signature") ||
        req.headers.has("PAYMENT-SIGNATURE") ||
        req.headers.has("x-payment");
      if (hasPay) {
        paymentSeen = true;
        return new Response(JSON.stringify(TOKEN_VERDICT), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      }

      const resourceUrl = url.href;
      const pr = paymentRequiredFor(resourceUrl);
      const header = encodePaymentRequiredHeader(pr);
      return new Response(JSON.stringify(pr), {
        status: 402,
        headers: {
          "PAYMENT-REQUIRED": header,
          "content-type": "application/json",
        },
      });
    }

    throw new Error(`Unexpected fetch URL in pack test: ${url.href}`);
  };

  return {
    fetchFn,
    sawPayment: () => paymentSeen,
    getFacilitatorRequests: () => facilitatorRequests,
  };
}

const stack = createLocalFakeStack();
const originalFetch = globalThis.fetch;
globalThis.fetch = stack.fetchFn;

try {
  const runtime = {
    getSetting(name) {
      if (name === "X402_PAYER_PRIVATE_KEY") return pk;
      return undefined;
    },
  };
  await edgeSignalsPlugin.init({}, runtime);

  const token = "0x" + "a".repeat(40);
  const verdict = await fetchTokenVerdict(token, "base");
  if (verdict.grade !== "A" || verdict.band !== "SAFE") {
    throw new Error(
      `Unexpected token verdict payload: ${JSON.stringify(verdict)}`,
    );
  }
  if (!stack.sawPayment()) {
    throw new Error("Fake shop never saw a payment signature");
  }
  console.log("pack paid call ok", {
    grade: verdict.grade,
    band: verdict.band,
    facilitatorRequests: stack.getFacilitatorRequests(),
  });
} finally {
  globalThis.fetch = originalFetch;
}