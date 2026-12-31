import { CATALOG_USD, ENV_PAYER_KEY } from "./catalog.js";
import { setPaidFetch } from "./client.js";
import { loadPayingFetch } from "./load-x402-fetch.js";
import { SpendCap } from "./spend-cap.js";
import { edgeSignalsMastraTools } from "./tools.js";

export interface EdgeSignalsMastraOptions {
  /** Base wallet private key; defaults to process.env.X402_PAYER_PRIVATE_KEY */
  privateKey?: string;
  /** Maximum USDC to spend across all tool calls in this session */
  maxSessionUsdc: number;
  /** Per-call ceiling (defaults to highest catalog SKU: $0.25) */
  maxPerCallUsdc?: number;
  /** Inject fetch for tests (fake shop) */
  fetch?: import("./safe-fetch.js").FetchLike;
}

/**
 * Register capped x402 paying fetch and return Mastra tools for higher-ticket
 * Edge Signals / Pathmint routes.
 */
export async function createEdgeSignalsMastraTools(
  options: EdgeSignalsMastraOptions,
) {
  const privateKey =
    options.privateKey?.trim() ?? process.env[ENV_PAYER_KEY]?.trim();
  if (!privateKey) {
    throw new Error(`Missing ${ENV_PAYER_KEY} for paid Mastra tools.`);
  }

  const maxPerCall =
    options.maxPerCallUsdc ??
    Math.max(...Object.values(CATALOG_USD));

  const spendCap = new SpendCap(maxPerCall, options.maxSessionUsdc);
  const paidFetch = await loadPayingFetch(privateKey, spendCap, {
    innerFetch: options.fetch,
    allowHttpLocalhost: Boolean(options.fetch),
  });
  setPaidFetch(paidFetch);

  return {
    tools: [...edgeSignalsMastraTools],
    spendCap,
  };
}

export { edgeSignalsMastraTools } from "./tools.js";
export {
  buildPayClearanceCompileUrl,
  buildSellerVetUrl,
  buildTokenVerdictBatchUrl,
  buildTradePreflightUrl,
  fetchPayClearanceCompile,
  fetchSellerVet,
  fetchTokenVerdictBatch,
  fetchTradePreflight,
  setPaidFetch,
} from "./client.js";
export { CATALOG_USD, ENV_PAYER_KEY, REF_QUERY } from "./catalog.js";
export type { FetchLike } from "./safe-fetch.js";