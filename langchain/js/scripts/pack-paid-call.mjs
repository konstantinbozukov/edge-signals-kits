#!/usr/bin/env node
/**
 * Run from a temp npm project after installing the packed langchain tarball.
 * Env: PACK_TEST_PRIVATE_KEY, PACK_FIXTURES_PATH
 */
import { privateKeyToAccount } from "viem/accounts";
import { x402Client, wrapFetchWithPayment } from "@x402/fetch";
import { registerExactEvmScheme } from "@x402/evm/exact/client";
import {
  createSafeFetch,
  fetchLiveSellerCompile,
  fetchMerchantTruthCompile,
  fetchPayClearanceCompile,
  fetchTokenVerdict,
  fetchTokenVerdictBatch,
  fetchTradePreflight,
} from "@konstantinbozukov/edge-signals-langchain";
import { createPackFakeFetch } from "./pack-fake-shop.mjs";

const pk = process.env.PACK_TEST_PRIVATE_KEY;
const fixtures = process.env.PACK_FIXTURES_PATH;
if (!pk?.startsWith("0x") || pk.length !== 66) {
  throw new Error("PACK_TEST_PRIVATE_KEY must be a 32-byte hex private key");
}
if (!fixtures) throw new Error("PACK_FIXTURES_PATH required");

const stack = createPackFakeFetch(fixtures);
const originalFetch = globalThis.fetch;
globalThis.fetch = stack.fetchFn;

try {
  const client = registerExactEvmScheme(new x402Client(), {
    signer: privateKeyToAccount(pk),
  });
  const paidFetch = wrapFetchWithPayment(
    createSafeFetch(stack.fetchFn),
    client,
  );
  const safePaidFetch = createSafeFetch(paidFetch);
  const opts = { fetchFn: safePaidFetch };

  const token = "0x" + "a".repeat(40);
  const t1 = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913";
  const t2 = "0x4200000000000000000000000000000000000006";

  const verdict = await fetchTokenVerdict(token, { ...opts, chain: "base" });
  if (verdict.band !== "SAFE" || verdict.grade !== "A") {
    throw new Error(`token verdict: ${JSON.stringify(verdict)}`);
  }
  if (!stack.sawPayment("token-verdict")) {
    throw new Error("token-verdict: no payment seen");
  }

  const preflight = await fetchTradePreflight(
    { token: t1, chain: "base", ref: "edge-signals-kits" },
    opts,
  );
  if (preflight.preflight_verdict !== "GO") {
    throw new Error(`trade preflight: ${JSON.stringify(preflight)}`);
  }
  if (!stack.sawPayment("trade-preflight")) {
    throw new Error("trade-preflight: no payment seen");
  }

  const batch = await fetchTokenVerdictBatch(
    { tokens: [t1, t2], chain: "base", ref: "edge-signals-kits" },
    opts,
  );
  if (batch.count !== 2 || batch.result_summary?.ok !== 1) {
    throw new Error(`batch: ${JSON.stringify(batch)}`);
  }
  if (!stack.sawPayment("token-verdict-batch")) {
    throw new Error("token-verdict-batch: no payment seen");
  }

  const payTo = "0xE2520f1497ee47645072a6214304807BC3340D58";
  const clearance = await fetchPayClearanceCompile(
    { payTo, amountUsd: 5 },
    { ...opts, ref: "edge-signals-kits" },
  );
  if (clearance.verdict !== "ABORT" || clearance.path_id !== "x402-pay-clearance") {
    throw new Error(`pay-clearance: ${JSON.stringify(clearance)}`);
  }
  if (!stack.sawPayment("pay-clearance")) {
    throw new Error("pay-clearance: no payment seen");
  }

  const live = await fetchLiveSellerCompile(
    { job: "wallet balance" },
    { ...opts, ref: "edge-signals-kits" },
  );
  if (live.path_id !== "x402-live-seller" || live.scanned !== 6) {
    throw new Error(`live-seller: ${JSON.stringify(live)}`);
  }
  if (!stack.sawPayment("live-seller")) {
    throw new Error("live-seller: no payment seen");
  }

  const truth = await fetchMerchantTruthCompile(
    { payTo },
    { ...opts, ref: "edge-signals-kits" },
  );
  if (truth.path_id !== "x402-merchant-truth" || truth.unique_outside !== 7) {
    throw new Error(`merchant-truth: ${JSON.stringify(truth)}`);
  }
  if (!stack.sawPayment("merchant-truth")) {
    throw new Error("merchant-truth: no payment seen");
  }

  console.log("langchain js pack paid call ok", {
    facilitatorRequests: stack.getFacilitatorRequests(),
  });
} finally {
  globalThis.fetch = originalFetch;
}