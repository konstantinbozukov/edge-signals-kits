// @ts-nocheck — optional @x402 subpath imports resolved at runtime
import type { FetchLike } from "./safe-fetch.js";

/** Wrap a budget-checked transport with x402 payment. Never logs the private key. */
export async function wrapTransportWithX402(
  budgetedTransport: FetchLike,
  privateKeyEnv = "X402_PAYER_PRIVATE_KEY",
): Promise<FetchLike | null> {
  const privateKey = process.env[privateKeyEnv]?.trim();
  if (!privateKey) return null;
  try {
    const { privateKeyToAccount } = await import("viem/accounts");
    const { x402Client, wrapFetchWithPayment } = await import("@x402/fetch");
    const { registerExactEvmScheme } = await import(
      "@x402/evm/exact/client/register"
    );
    const client = registerExactEvmScheme(new x402Client(), {
      signer: privateKeyToAccount(privateKey as `0x${string}`),
    });
    return wrapFetchWithPayment(budgetedTransport, client);
  } catch {
    throw new Error(
      "X402_PAYER_PRIVATE_KEY is set but x402 payment setup failed (invalid key or dependencies).",
    );
  }
}