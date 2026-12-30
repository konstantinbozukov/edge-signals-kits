/** Pathmint merchant-truth compile (~$0.55) — set X402_PAYER_PRIVATE_KEY. Never commit keys. */
import { privateKeyToAccount } from "viem/accounts";
import { x402Client, wrapFetchWithPayment } from "@x402/fetch";
import { registerExactEvmScheme } from "@x402/evm/exact/client/register";
import { createSafeFetch } from "../shared/ts/safe-fetch.mjs";

const pk = process.env.X402_PAYER_PRIVATE_KEY ?? process.env.EDGE_SIGNALS_PAYER_PRIVATE_KEY;
if (!pk) throw new Error("Set X402_PAYER_PRIVATE_KEY");
const url =
  "https://pathmint.edge.report/v1/paths/x402-merchant-truth/compile?ref=edge-signals-kits";
const body = {
  payTo: "0xE2520f1497ee47645072a6214304807BC3340D58",
};
const client = registerExactEvmScheme(new x402Client(), { signer: privateKeyToAccount(pk) });
const payingFetch = wrapFetchWithPayment(createSafeFetch(fetch), client);
const res = await createSafeFetch(payingFetch)(url, {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});
console.log(await res.json());