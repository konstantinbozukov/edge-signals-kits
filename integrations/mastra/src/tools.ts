import { createTool } from "@mastra/core/tools";
import { z } from "zod";
import { CATALOG_USD } from "./catalog.js";
import type { ShopClient } from "./client.js";

const shopNote = (price: number, path: string) =>
  `Paid x402 USDC on Base ($${price.toFixed(2)} per live catalog). Shop links use ?ref=mastra. Not financial advice.`;

export function createEdgeSignalsTools(client: ShopClient) {
  const tokenVerdictBatchTool = createTool({
    id: "edge-signals-token-verdict-batch",
    description: `Batch token verdicts (grades A–F). ${shopNote(CATALOG_USD["edge-token-verdict-batch"], "/v1/token-verdict/batch")}`,
    inputSchema: z.object({
      tokens: z.union([z.string(), z.array(z.string())]),
      chain: z.string().default("base"),
    }),
    execute: async (inputData) =>
      client.fetchTokenVerdictBatch(inputData.tokens, inputData.chain),
  });

  const tradePreflightTool = createTool({
    id: "edge-signals-trade-preflight",
    description: `Trade preflight GO/NO_GO before swap. ${shopNote(CATALOG_USD["edge-trade-preflight"], "/v1/trade/preflight")}`,
    inputSchema: z.object({
      token: z.string(),
      chain: z.string().default("base"),
      wallet: z.string().optional(),
    }),
    execute: async (inputData) =>
      client.fetchTradePreflight(
        inputData.token,
        inputData.chain,
        inputData.wallet,
      ),
  });

  const sellerVetTool = createTool({
    id: "pathmint-seller-vet",
    description: `Bundle ping + listing-check + seller-payments for one x402 URL. ${shopNote(CATALOG_USD["pathmint-seller-vet"], "/v1/seller/vet")}`,
    inputSchema: z.object({
      url: z.string().url(),
    }),
    execute: async (inputData) => client.fetchSellerVet(inputData.url),
  });

  const payClearanceCompileTool = createTool({
    id: "pathmint-pay-clearance-compile",
    description: `Compile pay-clearance CLEAR/CAUTION/ABORT before sending USDC. ${shopNote(CATALOG_USD["pathmint-pay-clearance"], "/v1/paths/x402-pay-clearance/compile")}`,
    inputSchema: z.object({
      payTo: z.string().optional(),
      amountUsd: z.number().optional(),
      stakeUsd: z.number().optional(),
      paymentRequired: z.unknown().optional(),
      lookbackDays: z.number().optional(),
    }),
    execute: async (inputData) =>
      client.fetchPayClearanceCompile({
        payTo: inputData.payTo,
        amountUsd: inputData.amountUsd,
        stakeUsd: inputData.stakeUsd,
        paymentRequired: inputData.paymentRequired,
        lookbackDays: inputData.lookbackDays,
      }),
  });

  return [
    tokenVerdictBatchTool,
    tradePreflightTool,
    sellerVetTool,
    payClearanceCompileTool,
  ] as const;
}