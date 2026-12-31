import { CATALOG_USD, ENV_PAYER_KEY } from "./catalog.js";
import { createShopClient } from "./client.js";
import { loadPayingFetch } from "./load-x402-fetch.js";
import {
  defaultPerCallCap,
  SessionSpendCap,
} from "./session-spend-cap.js";
import { createEdgeSignalsTools } from "./tools.js";

export interface EdgeSignalsMastraOptions {
  /** Optional; when omitted, uses `process.env.X402_PAYER_PRIVATE_KEY`. */
  privateKey?: string;
  maxSessionUsdc: number;
  maxPerCallUsdc?: number;
  /** Pre-built paying fetch (tests); must use the same spendCap if provided. */
  fetch?: import("./safe-fetch.js").FetchLike;
  spendCap?: SessionSpendCap;
}

export async function createEdgeSignalsMastraTools(
  options: EdgeSignalsMastraOptions,
) {
  const privateKey =
    options.privateKey?.trim() ?? process.env[ENV_PAYER_KEY]?.trim();
  if (!privateKey && !options.fetch) {
    throw new Error(`Missing ${ENV_PAYER_KEY} for paid Mastra tools.`);
  }

  const catalogMax = Math.max(...Object.values(CATALOG_USD));
  const maxPerCall =
    options.maxPerCallUsdc ??
    defaultPerCallCap(options.maxSessionUsdc, catalogMax);

  const spendCap =
    options.spendCap ??
    new SessionSpendCap(maxPerCall, options.maxSessionUsdc);

  const paidFetch = options.fetch
    ? options.fetch
    : await loadPayingFetch(privateKey!, spendCap, {
        allowHttpLocalhost: Boolean(options.fetch),
      });

  const client = createShopClient(paidFetch);
  const tools = createEdgeSignalsTools(client);

  return {
    tools: [...tools],
    spendCap,
    client,
  };
}

export { createEdgeSignalsTools } from "./tools.js";
export {
  buildPayClearanceCompileUrl,
  buildSellerVetUrl,
  buildTokenVerdictBatchUrl,
  buildTradePreflightUrl,
  createShopClient,
} from "./client.js";
export type { ShopClient, PayClearanceBody } from "./client.js";
export { CATALOG_USD, ENV_PAYER_KEY, REF_QUERY } from "./catalog.js";
export type { FetchLike } from "./safe-fetch.js";
