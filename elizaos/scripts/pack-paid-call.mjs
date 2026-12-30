#!/usr/bin/env node
/**
 * Run from a temp npm project after installing the packed plugin tarball.
 * Env: PACK_TEST_PRIVATE_KEY (0x…, never a real key)
 */
import edgeSignalsPlugin, {
  fetchPayClearanceCompile,
  fetchTokenVerdict,
  fetchTokenVerdictBatch,
  fetchTradePreflight,
} from "@konstantinbozukov/plugin-edge-signals";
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
  const runtime = {
    getSetting(name) {
      if (name === "X402_PAYER_PRIVATE_KEY") return pk;
      return undefined;
    },
  };
  await edgeSignalsPlugin.init({}, runtime);

  const token = "0x" + "a".repeat(40);
  const t1 = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913";
  const t2 = "0x4200000000000000000000000000000000000006";

  const verdict = await fetchTokenVerdict(token, "base");
  if (verdict.grade !== "A" || verdict.band !== "SAFE") {
    throw new Error(`Unexpected token verdict: ${JSON.stringify(verdict)}`);
  }
  if (!stack.sawPayment("token-verdict")) {
    throw new Error("Fake shop never saw payment for token-verdict");
  }

  const preflight = await fetchTradePreflight(t1, "base");
  if (preflight.preflight_verdict !== "GO") {
    throw new Error(`Unexpected preflight: ${JSON.stringify(preflight)}`);
  }
  if (!stack.sawPayment("trade-preflight")) {
    throw new Error("Fake shop never saw payment for trade-preflight");
  }

  const batch = await fetchTokenVerdictBatch(`${t1},${t2}`, "base");
  if (batch.count !== 2) {
    throw new Error(`Unexpected batch: ${JSON.stringify(batch)}`);
  }
  if (!stack.sawPayment("token-verdict-batch")) {
    throw new Error("Fake shop never saw payment for token-verdict-batch");
  }

  const clearance = await fetchPayClearanceCompile({
    payTo: "0xE2520f1497ee47645072a6214304807BC3340D58",
    amountUsd: 5,
  });
  if (clearance.verdict !== "ABORT") {
    throw new Error(`Unexpected pay-clearance: ${JSON.stringify(clearance)}`);
  }
  if (!stack.sawPayment("pay-clearance")) {
    throw new Error("Fake shop never saw payment for pay-clearance");
  }

  console.log("pack paid call ok", {
    facilitatorRequests: stack.getFacilitatorRequests(),
  });
} finally {
  globalThis.fetch = originalFetch;
}