# Mastra × Edge Signals / Pathmint

[Mastra](https://mastra.ai) tools that pay for higher-ticket shop routes with **x402 USDC on Base**:

| Tool | Route | Price (USD) |
|------|--------|-------------|
| `edge-signals-token-verdict-batch` | [Edge Signals `/v1/token-verdict/batch`](https://signals.edge.report/v1/token-verdict/batch?ref=mastra) | **$0.16** |
| `edge-signals-trade-preflight` | [`/v1/trade/preflight`](https://signals.edge.report/v1/trade/preflight?ref=mastra) | **$0.05** |
| `pathmint-seller-vet` | [Pathmint `/v1/seller/vet`](https://pathmint.edge.report/v1/seller/vet?ref=mastra) | **$0.08** |
| `pathmint-pay-clearance-compile` | [`/v1/paths/x402-pay-clearance/compile`](https://pathmint.edge.report/v1/paths/x402-pay-clearance/compile?ref=mastra) | **$0.25** |

## Setup

```bash
cd integrations/mastra
npm install
npm run build
```

## Use with a Mastra agent

```typescript
import { Agent } from "@mastra/core/agent";
import { createEdgeSignalsMastraTools } from "./dist/index.js";

export async function buildAgent() {
  const { tools, spendCap } = await createEdgeSignalsMastraTools({
    maxSessionUsdc: 0.5,
    // privateKey is optional — defaults to process.env.X402_PAYER_PRIVATE_KEY
  });

  const agent = new Agent({
    id: "trader",
    name: "Trader",
    instructions: "Use trade preflight before swaps; vet unknown x402 sellers.",
    model: "openai/gpt-4o-mini",
    tools: Object.fromEntries(tools.map((t) => [t.id, t])),
  });

  return { agent, spendCap };
}
```

Each `createEdgeSignalsMastraTools()` call returns its **own** fetch client and spend cap (safe for multiple agents). Per-call cap defaults to `min(maxSessionUsdc, highest catalog price)` so small session budgets still work.

Payment terms are validated from **PAYMENT-REQUIRED** via `@x402/core` (Base USDC only). Spend is recorded when the signed payment request is sent.

[hello@edge.report](mailto:hello@edge.report)