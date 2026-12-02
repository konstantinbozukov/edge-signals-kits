// @ts-nocheck — @x402 subpath imports resolve at runtime
import type { FetchLike } from "./types.js";
import type { SpendCap } from "./spend-cap.js";
import { createCappedBaseFetch } from "./capped-fetch.js";
import { createSafeFetch } from "./safe-fetch.js";

export async function createCappedPaymentFetch(
  privateKey: string,
  spendCap: SpendCap,
): Promise<FetchLike> {
  const { privateKeyToAccount } = await import("viem/accounts");
  const { x402Client, wrapFetchWithPayment } = await import("@x402/fetch");
  const { registerExactEvmScheme } = await import(
    "@x402/evm/exact/client/register"
  );

  const cappedFetch = createCappedBaseFetch(spendCap);
  const client = registerExactEvmScheme(new x402Client(), {
    signer: privateKeyToAccount(privateKey),
  });
  const payingFetch = wrapFetchWithPayment(cappedFetch, client);
  return createSafeFetch(payingFetch);
}