# @konstantinbozukov/edge-signals-langchain

LangChain tools and x402 HTTP clients for [Edge Signals](https://signals.edge.report) and [Pathmint](https://pathmint.edge.report) on Base (USDC). Fund a wallet and pay per call via HTTP 402 — no API keys.

## Paid tools (x402 on Base)

| Tool factory | Endpoint | Typical price |
| --- | --- | --- |
| `createTokenVerdictTool` | `GET /v1/token-verdict` | ~$0.01 (from HTTP 402) |
| `createTradePreflightTool` | `GET /v1/trade/preflight` | ~$0.05 |
| `createGasMultiTool` | `GET /v1/gas/multi` | ~$0.003 |
| `createTokenHistoryTool` | `GET /v1/token/history` | ~$0.003 |
| `createSellerVetTool` | Pathmint `GET /v1/seller/vet` | ~$0.08 |

Lower-level `fetch*` and `build*Url` helpers are exported for custom agents.

## Quick start (Token Verdict)

```typescript
import { wrapFetchWithPayment, x402Client } from "@x402/fetch";
import {
  createSafeFetch,
  createTokenVerdictToolWithFetch,
  createTradePreflightTool,
} from "@konstantinbozukov/edge-signals-langchain";

// x402 v2: PAYMENT-SIGNATURE (v1 used X-PAYMENT). Use a safe base fetch (no redirects).
const paidFetch = wrapFetchWithPayment(createSafeFetch(fetch), x402Client(/* wallet */));
const verdict = createTokenVerdictToolWithFetch(createSafeFetch(paidFetch));
const preflight = createTradePreflightTool({ fetchFn: createSafeFetch(paidFetch) });
```

`npm run build && npm test`