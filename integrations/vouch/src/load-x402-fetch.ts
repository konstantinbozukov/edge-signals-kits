// @ts-nocheck
import type { FetchLike } from "./safe-fetch.js";
import type { SessionSpendCap } from "./session-spend-cap.js";
import { createBudgetEnforcingFetch } from "./budget-fetch.js";
import { createSafeFetch } from "./safe-fetch.js";

export async function loadPayingFetch(
  privateKey: string,
  spendCap: SessionSpendCap,
  options?: { allowHttpLocalhost?: boolean; innerFetch?: FetchLike },
): Promise<FetchLike> {
  const { privateKeyToAccount } = await import("viem/accounts");
  const { x402Client, wrapFetchWithPayment } = await import("@x402/fetch");
  const { registerExactEvmScheme } = await import("@x402/evm/exact/client");

  const inner = createSafeFetch(options?.innerFetch ?? fetch, {
    allowHttpLocalhost: options?.allowHttpLocalhost,
  });
  const budgetFetch = createBudgetEnforcingFetch(inner, spendCap);
  const client = registerExactEvmScheme(new x402Client(), {
    signer: privateKeyToAccount(privateKey),
  });
  const paying = wrapFetchWithPayment(budgetFetch, client);
  return createSafeFetch(paying, {
    allowHttpLocalhost: options?.allowHttpLocalhost,
  });
}