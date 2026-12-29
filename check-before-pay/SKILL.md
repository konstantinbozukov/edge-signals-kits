---
name: check-before-pay
description: >-
  Before paying an unfamiliar x402 seller or swapping into an ERC-20, call check_before_you_pay
  with sellerUrl + amountUsd and/or token + chain. Returns pass, warn, fail, unknown, or
  payment_required with plain reasons and raw shop evidence. pass is not a guarantee or financial
  advice. Ping-only live is warn, not pass. Without X402_PAYER_PRIVATE_KEY the MCP server only
  quotes (payment_required).
homepage: https://github.com/konstantinbozukov/edge-signals-kits/tree/main/check-before-pay
metadata:
  openclaw:
    category: crypto
    risk: medium
---

# Check before you pay

Call **before**:

1. First payment to an unfamiliar x402 seller URL.
2. Swap, bridge, or treasury move into a new ERC-20.
3. Stake ≥ ~$0.50 USDC — use pay-clearance when total budget allows ($0.25 catalog).

Do not treat `pass` as permission to skip human policy or other controls.

## Inputs

| Field | Role |
|-------|------|
| `sellerUrl` | https x402 resource (never paid directly by this tool’s shop client) |
| `amountUsd` | USDC at stake — tier selection |
| `token` | `0x` + 40 hex |
| `chain` | default `base` |
| `maxSpendUsdc` | Total USDC budget for this call (default 0.10); cannot exceed `CHECK_BEFORE_PAY_MAX_SPEND_USDC` |

## Outputs

- `outcome`, `reasons`, `evidence[]`
- `estimatedSpendUsd` (catalog) vs `actualSpendUsd` (recorded after live 402 payments)
- `payment_required` + `howToPay` when no payer

## Payment

- **Library:** pass `createPayingFetch: (transport) => wrapFetchWithPayment(transport, client)` so the library keeps budget enforcement inside the payment stack (you hold keys).
- **MCP:** set `X402_PAYER_PRIVATE_KEY` in the server environment (dedicated low-balance wallet). Optional `CHECK_BEFORE_PAY_MAX_SPEND_USDC` ceiling.

```bash
npx @konstantinbozukov/check-before-pay check-before-pay-mcp
```

## Live prices (verify OpenAPI)

| Shop | Route | USD |
|------|-------|-----|
| Pathmint | `/v1/ping` | 0.01 |
| Pathmint | `/v1/seller/vet` | 0.08 |
| Pathmint | `/v1/paths/x402-pay-clearance/compile` | 0.25 |
| Edge Signals | `/v1/token-risk` | 0.001 |
| Edge Signals | `/v1/token-verdict` | 0.01 |

Links: [Pathmint](https://pathmint.edge.report?ref=check-before-pay) · [Edge Signals](https://signals.edge.report?ref=check-before-pay)