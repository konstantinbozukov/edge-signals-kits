/**
 * README quick-start — typechecked by `npm run lint` (not executed in CI).
 */
import { privateKeyToAccount } from "viem/accounts";
import { wrapFetchWithPayment, x402Client } from "@x402/fetch";
import { registerExactEvmScheme } from "@x402/evm/exact/client";
import {
  createSafeFetch,
  createTokenVerdictToolWithFetch,
  createTradePreflightTool,
} from "../src/index.js";

function requirePayerPrivateKey(): `0x${string}` {
  const key =
    process.env.X402_PAYER_PRIVATE_KEY ??
    process.env.EDGE_SIGNALS_PAYER_PRIVATE_KEY;
  if (!key) {
    throw new Error(
      "Set X402_PAYER_PRIVATE_KEY (Base USDC wallet) before calling paid Edge Signals tools.",
    );
  }
  return key as `0x${string}`;
}

const x402 = registerExactEvmScheme(new x402Client(), {
  signer: privateKeyToAccount(requirePayerPrivateKey()),
});
const paidFetch = wrapFetchWithPayment(createSafeFetch(fetch), x402);
const safePaidFetch = createSafeFetch(paidFetch);

export const verdictTool = createTokenVerdictToolWithFetch(safePaidFetch);
export const preflightTool = createTradePreflightTool({ fetchFn: safePaidFetch });