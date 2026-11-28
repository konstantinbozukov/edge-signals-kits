export { createTradingGuardAgent, runTokenVerdictBeforeSwap } from "./agent.js";
export type { TradingGuardAgent } from "./agent.js";
export { loadConfig } from "./config.js";
export { SpendCap, SpendCapRefusalError, formatUsdc } from "./spend-cap.js";
export { createCappedBaseFetch } from "./capped-fetch.js";
export { createCappedPaymentFetch } from "./load-x402-payment.js";
export {
  buildCatalogUrl,
  buildTokenVerdictUrl,
  fetchTokenVerdict,
} from "./edge-signals.js";
export {
  catalogPriceUsdcForUrl,
  parseX402PriceUsdc,
} from "./x402-price.js";
export type {
  AgentConfig,
  EdgeSignalsMode,
  SwapDecision,
  TokenVerdictResponse,
} from "./types.js";