# @konstantinbozukov/check-before-pay

**Check before you pay** — one library (and MCP stdio server) for AI agents to vet an unfamiliar [x402](https://www.x402.org/) seller or ERC-20 **before** spending USDC. It calls live [**Pathmint**](https://pathmint.edge.report?ref=check-before-pay) and [**Edge Signals**](https://signals.edge.report?ref=check-before-pay) only; those shops are unchanged.

**Modest wording:** a `pass` means upstream heuristics looked OK at call time — **not** a guarantee, audit, or financial advice.

## Quickstart

```bash
npm install @konstantinbozukov/check-before-pay @x402/fetch @x402/evm viem
```

```ts
import { privateKeyToAccount } from "viem/accounts";
import { x402Client, wrapFetchWithPayment } from "@x402/fetch";
import { registerExactEvmScheme } from "@x402/evm/exact/client";
import { checkBeforePay } from "@konstantinbozukov/check-before-pay";

const signer = privateKeyToAccount(process.env.X402_PAYER_PRIVATE_KEY as `0x${string}`);
const client = registerExactEvmScheme(new x402Client(), { signer });
const result = await checkBeforePay(
  {
    sellerUrl: "https://signals.edge.report/v1/token-verdict",
    amountUsd: 2,
    token: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913",
    maxSpendUsdc: 0.15,
  },
  {
    createPayingFetch: (budgetedTransport) =>
      wrapFetchWithPayment(budgetedTransport, client),
  },
);

console.log(result.outcome, result.actualSpendUsd, result.reasons);
```

**Seller URLs are never fetched with the payment-capable client** — only plain `fetch` probes the seller for an optional 402 body. The paying client is restricted to Pathmint and Edge Signals hostnames.

Without `createPayingFetch` (or `X402_PAYER_PRIVATE_KEY` in MCP), you get `outcome: "payment_required"`, **estimatedSpendUsd**, and setup steps — never a fake pass.

## MCP (stdio)

```bash
npx @konstantinbozukov/check-before-pay check-before-pay-mcp
```

```json
{
  "mcpServers": {
    "check-before-pay": {
      "command": "npx",
      "args": ["-y", "@konstantinbozukov/check-before-pay", "check-before-pay-mcp"]
    }
  }
}
```

| Environment | Purpose |
|-------------|---------|
| `X402_PAYER_PRIVATE_KEY` | Optional. Enables paid checks via x402 on Base. Use a **dedicated wallet** with only a few dollars. Never commit. |
| `CHECK_BEFORE_PAY_MAX_SPEND_USDC` | Hard **ceiling** on total USDC per tool call; the agent cannot raise spend above this via `maxSpendUsdc`. |

With no payer key, MCP stays **quote-only** (`payment_required`). The MCP process reads the key only to sign shop requests; it does not log or return the key.

Registry: `server.json` — `mcpName` `io.github.konstantinbozukov/check-before-pay` (not published from this repo).

## Spend cap (total, live 402)

- **`maxSpendUsdc`** (default **0.10**) caps **total** USDC for one `checkBeforePay` call across all checks.
- Planning picks the best seller + token combination whose **catalog estimates** fit that total.
- Before any signature, each HTTP **402** is parsed and must be **Base USDC** (`eip155:8453`, asset `0x833589…2913`) with `amount` ≤ **remaining** budget.
- **`actualSpendUsd`** is recorded when a signed payment leaves the client (before the paid response returns); **`paymentSpendUncertain`** is set when that payment was sent but the HTTP response failed or timed out. **`estimatedSpendUsd`** is pre-call catalog math.

## How checks are chosen (by stake)

| Input | Rule | Route | Catalog (USD) |
|-------|------|-------|----------------|
| Seller + stake ≥ $0.50, room for $0.25, quote → `BUY_COMPILE` | Pay-clearance | `POST /v1/paths/x402-pay-clearance/compile` | 0.25 |
| Seller else | Seller vet | `GET /v1/seller/vet` | 0.08 |
| Seller, tight total | Ping only (live/dead — **not** full trust) | `GET /v1/ping` | 0.01 |
| Token + trade ≥ $1 or token-only | Token verdict | `GET /v1/token-verdict` | 0.01 |
| Token, tight remainder | Token risk | `GET /v1/token-risk` | 0.001 |

Free quote: `GET /v1/paths/x402-pay-clearance/quote?stake_usd=…` (plain fetch).

Prices: [Pathmint OpenAPI](https://pathmint.edge.report/openapi.json), [Edge Signals OpenAPI](https://signals.edge.report/openapi.json).

## Outcomes

| `outcome` | Meaning |
|-----------|---------|
| `pass` | Heuristics OK (e.g. TRUSTED, CLEAR, SAFE, ok) — still not advice |
| `warn` | CAUTION, or **ping-only live** (seller answered, not vetted) |
| `fail` | FAIL, ABORT, AVOID, dead |
| `unknown` | Missing data, errors, timeouts, unpaid 402, skipped checks |
| `payment_required` | No payer configured |

## Security

- Payment fetch **cannot** call arbitrary seller hosts (allowlist).
- Seller URL validation blocks private/link-local/cgnat/mapped addresses and trailing-dot hosts.
- Safe fetch: HTTPS only for shops, no redirect follow, payment headers pinned.

## Develop

```bash
cd check-before-pay && npm install && npm test && npm run build && npm run test:pack
```

See [SKILL.md](./SKILL.md) for agent timing.