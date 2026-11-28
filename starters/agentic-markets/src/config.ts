import type { AgentConfig, EdgeSignalsMode } from "./types.js";

function envBool(key: string, defaultValue: boolean): boolean {
  const raw = process.env[key];
  if (raw === undefined) return defaultValue;
  return /^(1|true|yes)$/i.test(raw);
}

function envNumber(key: string, defaultValue: number): number {
  const raw = process.env[key];
  if (raw === undefined) return defaultValue;
  const n = Number(raw);
  if (!Number.isFinite(n)) throw new Error(`Invalid number for ${key}: ${raw}`);
  return n;
}

function parseMode(): EdgeSignalsMode {
  const raw = (process.env.EDGE_SIGNALS_MODE ?? "dry-run").toLowerCase();
  if (raw === "live" || raw === "real") return "live";
  if (raw === "dry-run" || raw === "mock") return "dry-run";
  throw new Error(`EDGE_SIGNALS_MODE must be dry-run or live (got ${raw}).`);
}

export function loadConfig(): AgentConfig {
  const mode = parseMode();
  const allowMainnet = envBool("ALLOW_MAINNET", false);
  const network = process.env.X402_NETWORK ?? "base-sepolia";

  if (mode === "live" && !allowMainnet) {
    throw new Error(
      "EDGE_SIGNALS_MODE=live requires ALLOW_MAINNET=true. Token Verdict settles on Base mainnet (eip155:8453); there is no testnet SKU yet.",
    );
  }

  const payerPrivateKey =
    process.env.X402_PAYER_PRIVATE_KEY ??
    process.env.EDGE_SIGNALS_PAYER_PRIVATE_KEY;

  if (mode === "live" && !payerPrivateKey) {
    throw new Error(
      "Live mode requires X402_PAYER_PRIVATE_KEY (Base wallet with USDC). Never commit this value.",
    );
  }

  return {
    mode,
    allowMainnet,
    network,
    spendCapPerCallUsdc: envNumber("SPEND_CAP_PER_CALL_USDC", 0.02),
    spendCapSessionUsdc: envNumber("SPEND_CAP_SESSION_USDC", 0.25),
    edgeSignalsChain: process.env.EDGE_SIGNALS_CHAIN ?? "base",
    edgeSignalsBaseUrl:
      process.env.EDGE_SIGNALS_BASE_URL ?? "https://signals.edge.report",
    payerPrivateKey,
  };
}