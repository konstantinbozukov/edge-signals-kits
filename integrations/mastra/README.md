# Mastra × Edge Signals / Pathmint

[Mastra](https://mastra.ai) tools that pay for higher-ticket shop routes with **x402 USDC on Base**, using live catalog prices:

| Tool | Route | Price (USD) |
|------|--------|-------------|
| `edge-signals-token-verdict-batch` | [Edge Signals `/v1/token-verdict/batch`](https://signals.edge.report/v1/token-verdict/batch?ref=mastra) | **$0.16** |
| `edge-signals-trade-preflight` | [`/v1/trade/preflight`](https://signals.edge.report/v1/trade/preflight?ref=mastra) | **$0.05** |
| `pathmint-seller-vet` | [Pathmint `/v1/seller/vet`](https://pathmint.edge.report/v1/seller/vet?ref=mastra) | **$0.08** |
| `pathmint-pay-clearance-compile` | [`/v1/paths/x402-pay-clearance/compile`](https://pathmint.edge.report/v1/paths/x402-pay-clearance/compile?ref=mastra) | **$0.25** |

All URLs include `?ref=mastra`. Prices match live OpenAPI `x-payment-info` as of integration tests.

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
    // privateKey defaults to process.env.X402_PAYER_PRIVATE_KEY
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

Paid calls enforce **session** and **per-call** spend caps. Payer key is read **only** from `X402_PAYER_PRIVATE_KEY` (never commit it).

Not financial advice. Uses the real `@x402/fetch` stack with HTTPS enforcement and redirect blocking so payment headers are not sent across hosts.

## Contact

[hello@edge.report](mailto:hello@edge.report)