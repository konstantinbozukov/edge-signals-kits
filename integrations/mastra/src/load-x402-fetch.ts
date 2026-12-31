// @ts-nocheck
import type { FetchLike } from "./safe-fetch.js";
import type { SpendCap } from "./spend-cap.js";
import { createCappedBaseFetch } from "./capped-fetch.js";
import { createSafeFetch } from "./safe-fetch.js";

export async function loadPayingFetch(
  privateKey: string,
  spendCap: SpendCap,
  options?: { allowHttpLocalhost?: boolean; innerFetch?: FetchLike },
): Promise<FetchLike> {
  const { privateKeyToAccount } = await import("viem/accounts");
  const { x402Client, wrapFetchWithPayment } = await import("@x402/fetch");
  const { registerExactEvmScheme } = await import("@x402/evm/exact/client");

  const inner = options?.innerFetch ?? fetch;
  const capped = createCappedBaseFetch(spendCap, inner);
  const client = registerExactEvmScheme(new x402Client(), {
    signer: privateKeyToAccount(privateKey),
  });
  const paying = wrapFetchWithPayment(capped, client);
  return createSafeFetch(paying, {
    allowHttpLocalhost: options?.allowHttpLocalhost,
  });
}