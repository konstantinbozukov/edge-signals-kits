import { DynamicStructuredTool } from "@langchain/core/tools";
import { z } from "zod";
import {
  fetchGasMulti,
  fetchSellerVet,
  fetchTokenHistory,
  fetchTokenVerdict,
  fetchTradePreflight,
  type FetchLike,
  type TokenVerdictClientOptions,
} from "./client.js";

const tokenSchema = z
  .string()
  .regex(/^0x[a-fA-F0-9]{40}$/, "ERC-20 contract address");

export interface EdgeSignalsLangChainOptions extends TokenVerdictClientOptions {
  chain?: string;
}

export function createTokenVerdictTool(options: EdgeSignalsLangChainOptions = {}) {
  return new DynamicStructuredTool({
    name: "edge_signals_token_verdict",
    description:
      "Paid Edge Signals Token Verdict (x402 USDC on Base; price is set by the server's HTTP 402 PAYMENT-REQUIRED response, currently about $0.01): grade A–F, SAFE|CAUTION|AVOID, score, reasons before buy/swap.",
    schema: z.object({
      token: tokenSchema,
      chain: z.string().optional().default(options.chain ?? "base"),
    }),
    func: async ({ token, chain }) => {
      const verdict = await fetchTokenVerdict(token, { ...options, chain });
      return JSON.stringify(verdict);
    },
  });
}

export function createTokenVerdictToolWithFetch(
  fetchFn: FetchLike,
  chain = "base",
): DynamicStructuredTool {
  return createTokenVerdictTool({ fetchFn, chain });
}

export function createTradePreflightTool(
  options: TokenVerdictClientOptions = {},
) {
  return new DynamicStructuredTool({
    name: "edge_signals_trade_preflight",
    description:
      "Paid Edge Signals trade preflight (x402 ~$0.05 USDC on Base): composite GO|CAUTION|BLOCK with live gas, graded token verdict, optional wallet readiness.",
    schema: z.object({
      token: tokenSchema,
      chain: z.string().optional().default("base"),
      wallet: z
        .string()
        .regex(/^0x[a-fA-F0-9]{40}$/, "optional 0x wallet")
        .optional(),
    }),
    func: async ({ token, chain, wallet }) => {
      const out = await fetchTradePreflight(
        { token, chain, wallet },
        options,
      );
      return JSON.stringify(out);
    },
  });
}

export function createGasMultiTool(options: TokenVerdictClientOptions = {}) {
  return new DynamicStructuredTool({
    name: "edge_signals_gas_multi_chain",
    description:
      "Paid Edge Signals multi-chain gas (x402 ~$0.003 USDC on Base): base, priority, and legacy gasPrice in gwei across EVM chains.",
    schema: z.object({
      chains: z
        .string()
        .optional()
        .describe(
          "Comma-separated chains (default base,ethereum,arbitrum,optimism)",
        ),
    }),
    func: async ({ chains }) => {
      const out = await fetchGasMulti({ chains }, options);
      return JSON.stringify(out);
    },
  });
}

export function createTokenHistoryTool(options: TokenVerdictClientOptions = {}) {
  return new DynamicStructuredTool({
    name: "edge_signals_token_price_history",
    description:
      "Paid Edge Signals token USD price history (x402 ~$0.003 USDC on Base): hourly/daily buckets with min/max/change.",
    schema: z.object({
      id: z
        .string()
        .optional()
        .describe('CoinGecko id or Base ERC-20 (default "ethereum")'),
      hours: z.number().int().min(1).max(168).optional(),
    }),
    func: async ({ id, hours }) => {
      const out = await fetchTokenHistory({ id, hours }, options);
      return JSON.stringify(out);
    },
  });
}

export function createSellerVetTool(options: TokenVerdictClientOptions = {}) {
  return new DynamicStructuredTool({
    name: "pathmint_seller_vet",
    description:
      "Paid Pathmint seller vet (x402 ~$0.08 USDC on Base): TRUSTED|CAUTION|FAIL with score 0–100 for an x402 endpoint URL.",
    schema: z.object({
      url: z.string().url().describe("https URL of the x402 endpoint to vet"),
    }),
    func: async ({ url }) => {
      const out = await fetchSellerVet({ url }, options);
      return JSON.stringify(out);
    },
  });
}