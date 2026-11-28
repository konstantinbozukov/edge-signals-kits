#!/usr/bin/env node
import { createTradingGuardAgent, runTokenVerdictBeforeSwap } from "./agent.js";

async function main(): Promise<void> {
  const token =
    process.env.DEMO_TOKEN ??
    "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913";

  const agent = await createTradingGuardAgent();
  const result = await runTokenVerdictBeforeSwap(agent, token);

  console.log(
    JSON.stringify(
      {
        mode: agent.config.mode,
        network: agent.config.network,
        spendCap: {
          perCallUsdc: agent.spendCap.maxPerCallUsdc,
          sessionUsdc: agent.spendCap.maxSessionUsdc,
          spentUsdc: agent.spendCap.sessionSpentUsdc,
        },
        result,
      },
      null,
      2,
    ),
  );

  if (!result.allowSwap) {
    process.exitCode = 2;
  }
}

main().catch((err: unknown) => {
  console.error(err instanceof Error ? err.message : String(err));
  process.exitCode = 1;
});