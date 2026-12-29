# @konstantinbozukov/check-before-pay

**Check before you pay** — one library (and MCP stdio server) for AI agents to vet an unfamiliar [x402](https://www.x402.org/) seller or ERC-20 **before** spending USDC. It calls live [**Pathmint**](https://pathmint.edge.report?ref=check-before-pay) and [**Edge Signals**](https://signals.edge.report?ref=check-before-pay) routes; those shops are unchanged.

A **pass** is not a guarantee, audit, or financial advice. Use your own policy and limits.

## Quickstart

```bash
npm install @konstantinbozukov/check-before-pay @x402/fetch @x402/evm viem
```

```ts
import { privateKeyToAccount } from "viem/accounts";
import { x402Client, wrapFetchWithPayment } from "@x402/fetch";
import { registerExactEvmScheme } from "@x402/evm/exact/client/register";
import { checkBeforePay, createSafeFetch } from "@konstantinbozukov/check-before-pay";

const signer = privateKeyToAccount(process.env.X402_PAYER_PRIVATE_KEY as `0x${string}`);
const client = registerExactEvmScheme(new x402Client(), { signer });
const payingFetch = wrapFetchWithPayment(createSafeFetch(fetch), client);

const result = await checkBeforePay(
  {
    sellerUrl: "https://signals.edge.report/v1/token-verdict",
    amountUsd: 2,
    token: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913",
    chain: "base",
    maxSpendUsdc: 0.15,
  },
  { fetchFn: payingFetch },
);

console.log(result.outcome, result.reasons);
```

Without `fetchFn`, you get `outcome: "payment_required"`, catalog **estimatedSpendUsd**, and **howToPay** — never a fake pass.

## MCP (stdio)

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

Tool: `check_before_you_pay` — same fields as the library. By default MCP does not sign payments; wire x402 in your host or set `CHECK_BEFORE_PAY_USE_GLOBAL_FETCH=1` only if your environment already wraps `globalThis.fetch`.

## How checks are chosen (by stake)

| Your input | Rule | Typical route | Price (USDC) |
|------------|------|---------------|--------------|
| `sellerUrl` + `amountUsd` ≥ **$0.50**, cap ≥ $0.25, [free quote](https://pathmint.edge.report/v1/paths/x402-pay-clearance/quote?stake_usd=5&ref=check-before-pay) recommends `BUY_COMPILE` | Pay-clearance compile | `POST /v1/paths/x402-pay-clearance/compile` | **$0.25** |
| `sellerUrl`, else if cap ≥ $0.08 | Seller vet bundle (ping + listing + payments) | `GET /v1/seller/vet` | **$0.08** |
| `sellerUrl`, else if cap ≥ $0.01 | Live/dead ping only | `GET /v1/ping` | **$0.01** |
| `token` + trade ≥ **$1** (or token only), cap ≥ $0.01 | Graded token verdict | `GET /v1/token-verdict` | **$0.01** |
| `token`, smaller trade / tight cap | Honeypot token-risk | `GET /v1/token-risk` | **$0.001** |

Default **`maxSpendUsdc` is `0.10`** (per invocation). Raise it when you intentionally buy pay-clearance ($0.25).

Prices are from live OpenAPI ([Pathmint](https://pathmint.edge.report/openapi.json), [Edge Signals](https://signals.edge.report/openapi.json)); verify there before budgeting.

## Outcomes

| `outcome` | Meaning |
|-----------|---------|
| `pass` | Upstream signals look OK (TRUSTED / CLEAR / SAFE / ok / live) |
| `warn` | CAUTION — proceed only with human policy |
| `fail` | FAIL / ABORT / AVOID / dead — do not pay or act |
| `unknown` | Missing data, errors, timeouts, HTTP 402 without payment, or unmapped verdict — **not** a pass |
| `payment_required` | No payer `fetchFn`; see `estimatedSpendUsd` and `howToPay` |

Raw shop JSON is returned under `evidence[]`.

## Security

- **No private keys** in this package — ever.
- **Seller URLs** must be `https:` and are blocked for localhost/private hosts (SSRF guard).
- Paid calls use **safe fetch** (no redirect following, payment headers pinned to the 402 host).

## Limits

- Does not modify Pathmint or Edge Signals servers.
- Does not merge paths beyond the tier table above (no listing-check alone, etc.).
- On-chain settlement and x402 signing remain your responsibility.

## Agent skill

See [SKILL.md](./SKILL.md) in this folder for when agents should call the tool.

## Develop

```bash
cd check-before-pay && npm install && npm test && npm run build
```