# @konstantinbozukov/plugin-edge-signals

ElizaOS plugin: **`TOKEN_VERDICT_BEFORE_SWAP`** action (paid Edge Signals Token Verdict, ~$0.01 USDC on Base from HTTP 402) and **`EDGE_SIGNALS_TOKEN_VERDICT`** provider.

Configure `X402_PAYER_PRIVATE_KEY` via `agentConfig` (sensitive) — never commit keys.

## Install

```bash
npm install @konstantinbozukov/plugin-edge-signals @elizaos/core
```

x402 payment libraries (`viem`, `@x402/fetch`, `@x402/evm`) ship with the plugin. `@elizaos/core` is a peer dependency (your ElizaOS app already includes it).

## Plugin vs library exports

The plugin registers only Token Verdict action/provider. Since 0.1.2 (vs npm 0.1.1), the package also exports **HTTP clients** you can call from custom code when the plugin has configured x402 fetch:

| Client | Endpoint | Typical price |
| --- | --- | --- |
| `fetchTokenVerdict` | `GET /v1/token-verdict` | ~$0.01 (from HTTP 402) |
| `fetchTradePreflight` | `GET /v1/trade/preflight` | ~$0.05 |
| `fetchGasMulti` | `GET /v1/gas/multi` | ~$0.003 |
| `fetchTokenHistory` | `GET /v1/token/history` | ~$0.003 |
| `fetchSellerVet` | Pathmint `GET /v1/seller/vet` | ~$0.08 |

Matching `build*Url` helpers and `PATHMINT_BASE` are exported; there are no new ElizaOS actions for these routes yet.

```typescript
import edgeSignalsPlugin from "@konstantinbozukov/plugin-edge-signals";

export default {
  plugins: [edgeSignalsPlugin],
};
```