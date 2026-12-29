#!/usr/bin/env node
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from "@modelcontextprotocol/sdk/types.js";
import { z } from "zod";
import { checkBeforePay, type CheckBeforePayOptions } from "./check.js";
import { wrapTransportWithX402 } from "./load-x402-fetch.js";
import type { FetchLike } from "./safe-fetch.js";
import { ENV_MAX_SPEND } from "./catalog.js";

const CheckArgs = z.object({
  sellerUrl: z.string().optional(),
  amountUsd: z.number().optional(),
  token: z.string().optional(),
  chain: z.string().optional(),
  maxSpendUsdc: z.number().optional(),
  timeoutMs: z.number().optional(),
});

function mcpCheckOptions(): CheckBeforePayOptions {
  const envMaxSpendUsdc = process.env[ENV_MAX_SPEND];
  const hasKey = Boolean(process.env.X402_PAYER_PRIVATE_KEY?.trim());
  if (!hasKey) {
    return { envMaxSpendUsdc };
  }
  return {
    envMaxSpendUsdc,
    createPayingFetch: (budgetedTransport: FetchLike): FetchLike => {
      let payingPromise: Promise<FetchLike> | null = null;
      return async (input, init) => {
        payingPromise ??= wrapTransportWithX402(budgetedTransport).then((pay) => {
          if (!pay) {
            throw new Error("X402 payer misconfigured");
          }
          return pay;
        });
        const paying = await payingPromise;
        return paying(input, init);
      };
    },
  };
}

async function main(): Promise<void> {
  const server = new Server(
    {
      name: "io.github.konstantinbozukov/check-before-pay",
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
          "Before paying an unfamiliar x402 seller or acting on a token: pass, warn, fail, unknown, or payment_required with reasons and shop evidence. Heuristic only — not a guarantee or financial advice. Set X402_PAYER_PRIVATE_KEY for paid checks (dedicated low-balance wallet). CHECK_BEFORE_PAY_MAX_SPEND_USDC is a hard ceiling agents cannot exceed.",
        inputSchema: {
          type: "object",
          properties: {
            sellerUrl: { type: "string" },
            amountUsd: { type: "number" },
            token: { type: "string" },
            chain: { type: "string" },
            maxSpendUsdc: { type: "number" },
            timeoutMs: { type: "number" },
          },
        },
      },
    ],
  }));

  const baseOpts = mcpCheckOptions();

  server.setRequestHandler(CallToolRequestSchema, async (request) => {
    if (request.params.name !== "check_before_you_pay") {
      throw new Error(`Unknown tool: ${request.params.name}`);
    }
    const args = CheckArgs.parse(request.params.arguments ?? {});
    const result = await checkBeforePay(args, baseOpts);
    return {
      content: [{ type: "text", text: JSON.stringify(result, null, 2) }],
    };
  });

  const transport = new StdioServerTransport();
  await server.connect(transport);
}

main().catch(() => {
  process.exit(1);
});