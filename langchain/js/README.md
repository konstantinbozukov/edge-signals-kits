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

## Quick start (Token Verdict + trade preflight)

Set **`X402_PAYER_PRIVATE_KEY`** (or `EDGE_SIGNALS_PAYER_PRIVATE_KEY`) to a Base wallet funded with USDC. Never commit keys.

```typescript
import { privateKeyToAccount } from "viem/accounts";
import { wrapFetchWithPayment, x402Client } from "@x402/fetch";
import { registerExactEvmScheme } from "@x402/evm/exact/client";
import {
  createSafeFetch,
  createTokenVerdictToolWithFetch,
  createTradePreflightTool,
} from "@konstantinbozukov/edge-signals-langchain";

function requirePayerPrivateKey(): `0x${string}` {
  const key =
    process.env.X402_PAYER_PRIVATE_KEY ??
    process.env.EDGE_SIGNALS_PAYER_PRIVATE_KEY;
  if (!key) {
    throw new Error(
      "Set X402_PAYER_PRIVATE_KEY (Base USDC wallet) before calling paid Edge Signals tools.",
    );
  }
  return key as `0x${string}`;
}

// x402 v2: PAYMENT-SIGNATURE (v1 used X-PAYMENT). Use a safe base fetch (no redirects).
const x402 = registerExactEvmScheme(new x402Client(), {
  signer: privateKeyToAccount(requirePayerPrivateKey()),
});
const paidFetch = wrapFetchWithPayment(createSafeFetch(fetch), x402);
const safePaidFetch = createSafeFetch(paidFetch);

const verdict = createTokenVerdictToolWithFetch(safePaidFetch);
const preflight = createTradePreflightTool({ fetchFn: safePaidFetch });
```

The `examples/paid-fetch-setup.ts` file mirrors this snippet and is typechecked with `npm run lint`.

`npm run build && npm test`