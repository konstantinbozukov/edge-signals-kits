#!/usr/bin/env node
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from "@modelcontextprotocol/sdk/types.js";
import { z } from "zod";
import { checkBeforePay } from "./check.js";
import { createSafeFetch, type FetchLike } from "./safe-fetch.js";

const CheckArgs = z.object({
  sellerUrl: z.string().optional(),
  amountUsd: z.number().optional(),
  token: z.string().optional(),
  chain: z.string().optional(),
  maxSpendUsdc: z.number().optional(),
  timeoutMs: z.number().optional(),
});

function resolveFetch(): FetchLike | undefined {
  if (process.env.CHECK_BEFORE_PAY_USE_GLOBAL_FETCH === "1") {
    return createSafeFetch(globalThis.fetch.bind(globalThis));
  }
  return undefined;
}

async function main(): Promise<void> {
  const server = new Server(
    {
      name: "check-before-pay",
      version: "0.1.0",
    },
    {
      capabilities: {
        tools: {},
      },
    },
  );

  server.setRequestHandler(ListToolsRequestSchema, async () => ({
    tools: [
      {
        name: "check_before_you_pay",
        description:
          "Run Pathmint seller and/or Edge Signals token checks before paying an x402 seller or acting on a token. Returns pass, warn, fail, unknown, or payment_required with catalog prices. Supply x402 via CHECK_BEFORE_PAY_USE_GLOBAL_FETCH only if your host injects payment into global fetch.",
        inputSchema: {
          type: "object",
          properties: {
            sellerUrl: {
              type: "string",
              description: "https URL of the x402 resource you are about to pay",
            },
            amountUsd: {
              type: "number",
              description: "USDC stake about to be sent (selects check tier)",
            },
            token: {
              type: "string",
              description: "ERC-20 contract address (0x + 40 hex)",
            },
            chain: {
              type: "string",
              description: "EVM chain for token checks (default base)",
            },
            maxSpendUsdc: {
              type: "number",
              description: "Hard cap on USDC spent per check (default 0.10)",
            },
            timeoutMs: {
              type: "number",
              description: "Per-request timeout in ms (default 30000)",
            },
          },
        },
      },
    ],
  }));

  server.setRequestHandler(CallToolRequestSchema, async (request) => {
    if (request.params.name !== "check_before_you_pay") {
      throw new Error(`Unknown tool: ${request.params.name}`);
    }
    const args = CheckArgs.parse(request.params.arguments ?? {});
    const result = await checkBeforePay(args, { fetchFn: resolveFetch() });
    return {
      content: [
        {
          type: "text",
          text: JSON.stringify(result, null, 2),
        },
      ],
    };
  });

  const transport = new StdioServerTransport();
  await server.connect(transport);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});