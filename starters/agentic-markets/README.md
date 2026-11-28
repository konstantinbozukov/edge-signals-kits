# Agentic Markets x402 starter

Hackathon starter for [**ETHGlobal Agentic Markets**](https://ethglobal.com/events/agenticmarkets) (Dec 3–10, 2026). Clone this folder, run a **dry-run agent** in minutes, then switch on real **x402 USDC** payments with **hard spend caps** before signing.

This starter is **not affiliated with or sponsored by ETHGlobal**; prize track names below are only orientation for your README/demo pitch.

| Prize track (Agentic Markets) | How this starter helps |
| --- | --- |
| **Uniswap Foundation** | `runTokenVerdictBeforeSwap` — screen an ERC-20, then simulate a swap |
| **ENS** | Give your agent a named policy file; caps + refusal strings are log-friendly |
| **Hedera / Tachi / Finalist** | Generic `createCappedPaymentFetch` works for any x402 HTTP API |

## Disclosure

**Edge Signals** ([signals.edge.report](https://signals.edge.report)) is operated by the maintainers of this repo. Token Verdict is the built-in example ($0.01 USDC on Base via x402). Catalog: `GET /v1/catalog`.

---

## 5-minute quickstart

```bash
cd starters/agentic-markets
cp .env.example .env
npm install
npm run build
npm test
npm run demo
```

Default **`EDGE_SIGNALS_MODE=dry-run`**: no wallet, no network spend. Output is JSON with a mock Token Verdict and a **simulated swap**.

Try a blocked swap:

```bash
MOCK_VERDICT_BAND=AVOID npm run demo
# exit code 2 — swap skipped
```

### Live Token Verdict (Base mainnet, opt-in)

Token Verdict has **no testnet SKU** today (`eip155:8453` only). Real calls use mainnet USDC:

```bash
export EDGE_SIGNALS_MODE=live
export ALLOW_MAINNET=true
export X402_PAYER_PRIVATE_KEY=0x...   # Base wallet with USDC — never commit
npm run demo
```

Fund the wallet on **Base** (not Sepolia). `X402_NETWORK=base-sepolia` remains the default label for **other** x402 APIs you add that support testnets.

---

## Environment variables

| Variable | Default | Purpose |
| --- | --- | --- |
| `EDGE_SIGNALS_MODE` | `dry-run` | `dry-run` (mock) or `live` (x402 pay) |
| `ALLOW_MAINNET` | `false` | Must be `true` for `live` Edge Signals |
| `X402_NETWORK` | `base-sepolia` | Documented default for custom APIs |
| `X402_PAYER_PRIVATE_KEY` | — | Payer key for live x402 (see `.env.example`) |
| `SPEND_CAP_PER_CALL_USDC` | `0.02` | Max USDC per x402 signature |
| `SPEND_CAP_SESSION_USDC` | `0.25` | Max USDC per agent session |
| `EDGE_SIGNALS_CHAIN` | `base` | Chain query param for Token Verdict |
| `DEMO_TOKEN` | USDC on Base | ERC-20 for `npm run demo` |
| `MOCK_VERDICT_BAND` | `SAFE` | `SAFE` \| `CAUTION` \| `AVOID` in dry-run |

---

## Spend cap (enforced before signing)

1. Every paid HTTP call goes through `createCappedBaseFetch` **under** `wrapFetchWithPayment` from `@x402/fetch`.
2. On **HTTP 402**, the quoted USDC amount is parsed from the x402 `accepts[0].amount` field (6 decimals).
3. **`SpendCap.assertBeforeSign`** runs **before** the x402 client can sign. Over-cap calls throw `SpendCapRefusalError` with a plain-English refusal (per-call vs session).
4. After a **successful** paid response, the session ledger records the spend.

Adjust caps via env or construct your own `SpendCap` in code:

```ts
import { SpendCap, createCappedPaymentFetch } from "./dist/index.js";

const cap = new SpendCap(0.02, 0.25);
const fetchPaid = await createCappedPaymentFetch(process.env.X402_PAYER_PRIVATE_KEY!, cap);
```

---

## Example flow (Token Verdict → swap)

```ts
import { createTradingGuardAgent, runTokenVerdictBeforeSwap } from "./dist/index.js";

const agent = await createTradingGuardAgent();
const decision = await runTokenVerdictBeforeSwap(agent, "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913");

if (!decision.allowSwap) {
  console.log("Refused:", decision.verdict.summary);
} else {
  console.log("Proceed:", decision.simulatedSwap);
}
```

---

## Add any other x402 API

1. Discover price from the service’s **402 body** or docs (Edge Signals lists paths in [`/v1/catalog`](https://signals.edge.report/v1/catalog)).
2. Reuse the same `SpendCap` and `createCappedPaymentFetch` — caps apply to all calls on that session fetch.
3. Call your URL with the capped fetch:

```ts
const res = await fetchPaid("https://example.com/v1/your-endpoint");
```

If a quote is above `SPEND_CAP_PER_CALL_USDC`, the agent **refuses before signing** (extend track-specific logic from there).

Dependencies match the rest of **edge-signals-kits**: `@x402/fetch`, `@x402/evm`, and `viem` (^2.31.0).

---

## Project layout

| File | Role |
| --- | --- |
| `src/spend-cap.ts` | Per-call and session USDC ceilings |
| `src/capped-fetch.ts` | 402 price parse + cap gate before x402 sign |
| `src/edge-signals.ts` | Token Verdict URL + dry-run/live fetch |
| `src/agent.ts` | `runTokenVerdictBeforeSwap` demo agent |
| `src/cli.ts` | `npm run demo` entrypoint |

---

## License

MIT