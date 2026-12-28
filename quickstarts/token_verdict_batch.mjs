/** Token verdict batch (~$0.16) — set X402_PAYER_PRIVATE_KEY. Never commit keys. */
import { privateKeyToAccount } from "viem/accounts";
import { x402Client, wrapFetchWithPayment } from "@x402/fetch";
import { registerExactEvmScheme } from "@x402/evm/exact/client/register";
import { createSafeFetch } from "../shared/ts/safe-fetch.mjs";

const pk = process.env.X402_PAYER_PRIVATE_KEY ?? process.env.EDGE_SIGNALS_PAYER_PRIVATE_KEY;
if (!pk) throw new Error("Set X402_PAYER_PRIVATE_KEY");
const t1 = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913";
const t2 = "0x4200000000000000000000000000000000000006";
const url =
  `https://signals.edge.report/v1/token-verdict/batch?tokens=${t1},${t2}&chain=base&ref=edge-signals-kits`;
const client = registerExactEvmScheme(new x402Client(), { signer: privateKeyToAccount(pk) });
const payingFetch = wrapFetchWithPayment(createSafeFetch(fetch), client);
const res = await createSafeFetch(payingFetch)(url);
console.log(await res.json());