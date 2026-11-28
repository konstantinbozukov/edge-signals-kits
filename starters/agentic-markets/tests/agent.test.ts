import { afterEach, describe, expect, it } from "vitest";
import { createTradingGuardAgent, runTokenVerdictBeforeSwap } from "../src/agent.js";
import type { AgentConfig } from "../src/types.js";

const baseConfig: AgentConfig = {
  mode: "dry-run",
  allowMainnet: false,
  network: "base-sepolia",
  spendCapPerCallUsdc: 0.02,
  spendCapSessionUsdc: 0.25,
  edgeSignalsChain: "base",
  edgeSignalsBaseUrl: "https://signals.edge.report",
};

afterEach(() => {
  delete process.env.MOCK_VERDICT_BAND;
});

describe("runTokenVerdictBeforeSwap", () => {
  it("executes simulated swap when band is SAFE", async () => {
    process.env.MOCK_VERDICT_BAND = "SAFE";
    const agent = await createTradingGuardAgent(baseConfig);
    const result = await runTokenVerdictBeforeSwap(
      agent,
      "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913",
    );
    expect(result.allowSwap).toBe(true);
    expect(result.simulatedSwap?.status).toBe("executed");
  });

  it("skips swap when band is AVOID", async () => {
    process.env.MOCK_VERDICT_BAND = "AVOID";
    const agent = await createTradingGuardAgent(baseConfig);
    const result = await runTokenVerdictBeforeSwap(
      agent,
      "0x0000000000000000000000000000000000000001",
    );
    expect(result.allowSwap).toBe(false);
    expect(result.simulatedSwap?.status).toBe("skipped");
    expect(result.verdict.band).toBe("AVOID");
  });
});