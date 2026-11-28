import { loadConfig } from "./config.js";
import { fetchTokenVerdict } from "./edge-signals.js";
import { SpendCap } from "./spend-cap.js";
import type { AgentConfig, FetchLike, SwapDecision } from "./types.js";

export interface TradingGuardAgent {
  config: AgentConfig;
  spendCap: SpendCap;
  fetchPaid: FetchLike | null;
}

export async function createTradingGuardAgent(
  overrides: Partial<AgentConfig> = {},
): Promise<TradingGuardAgent> {
  const config = { ...loadConfig(), ...overrides };
  const spendCap = new SpendCap(
    config.spendCapPerCallUsdc,
    config.spendCapSessionUsdc,
  );

  let fetchPaid: FetchLike | null = null;
  if (config.mode === "live" && config.payerPrivateKey) {
    const { createCappedPaymentFetch } = await import("./load-x402-payment.js");
    fetchPaid = await createCappedPaymentFetch(
      config.payerPrivateKey,
      spendCap,
    );
  }

  return { config, spendCap, fetchPaid };
}

/**
 * Example agentic flow for Agentic Markets–style demos:
 * pay for Token Verdict (x402), then simulate a swap only if band is not AVOID.
 */
export async function runTokenVerdictBeforeSwap(
  agent: TradingGuardAgent,
  token: string,
): Promise<SwapDecision> {
  const verdict = await fetchTokenVerdict(
    agent.config,
    agent.fetchPaid,
    token,
  );
  const allowSwap = verdict.band !== "AVOID";

  let simulatedSwap: SwapDecision["simulatedSwap"];
  if (allowSwap) {
    simulatedSwap = {
      status: "executed",
      note: `Simulated swap on ${agent.config.edgeSignalsChain} for ${token} (no on-chain tx in this starter).`,
    };
  } else {
    simulatedSwap = {
      status: "skipped",
      note: "Swap refused — Token Verdict band is AVOID.",
    };
  }

  return {
    token,
    chain: agent.config.edgeSignalsChain,
    verdict,
    allowSwap,
    simulatedSwap,
  };
}