---
name: check-before-pay
description: >-
  Before an AI agent pays an unfamiliar x402 seller or swaps/bridges into an ERC-20,
  call check_before_you_pay (or @konstantinbozukov/check-before-pay) with the seller URL
  and USDC amount about to be sent, and/or token address + chain. Returns pass, warn, fail,
  unknown, or payment_required with plain reasons and raw shop evidence. Never treat unknown
  or payment_required as approval to pay.
homepage: https://github.com/konstantinbozukov/edge-signals-kits/tree/main/check-before-pay
metadata:
  openclaw:
    category: crypto
    risk: medium
---

# Check before you pay

Use this skill **immediately before**:

1. **First payment** to an x402 URL you have not paid before (new seller, new payTo, bazaar listing).
2. **Any ERC-20 swap, bridge, or treasury move** where you only have a contract address.
3. **Stake ≥ ~$0.50 USDC** to a seller — prefer Pathmint pay-clearance when `maxSpendUsdc` allows ($0.25).
4. **Smaller dust payments** — seller vet ($0.08) or ping ($0.01) via the library’s tier logic.

Do **not** use this as the only control for regulated finance, custody, or large treasury moves.

## Inputs

| Field | When |
|-------|------|
| `sellerUrl` | https x402 resource you are about to pay |
| `amountUsd` | USDC you are about to send (selects Pathmint tier) |
| `token` | `0x` + 40 hex ERC-20 contract |
| `chain` | `base` (default), `ethereum`, `bsc`, `arbitrum`, `optimism`, `polygon` |
| `maxSpendUsdc` | Hard cap on check spend (default **0.10**) |

## Outputs

- `outcome`: `pass` \| `warn` \| `fail` \| `unknown` \| `payment_required`
- `reasons`: plain language
- `evidence`: raw JSON from [Pathmint](https://pathmint.edge.report?ref=check-before-pay) / [Edge Signals](https://signals.edge.report?ref=check-before-pay)
- `plannedChecks` + `estimatedSpendUsd` before you pay

If `outcome` is `payment_required`, configure x402 (`@x402/fetch` + signer) and pass `fetchFn` — this skill does not hold keys.

## Prices (verify live)

| Shop | Route | USD |
|------|-------|-----|
| Pathmint | `GET /v1/ping` | $0.01 |
| Pathmint | `GET /v1/seller/vet` | $0.08 |
| Pathmint | `POST /v1/paths/x402-pay-clearance/compile` | $0.25 |
| Edge Signals | `GET /v1/token-risk` | $0.001 |
| Edge Signals | `GET /v1/token-verdict` | $0.01 |

Source: `/openapi.json` on each shop. A **pass is not a guarantee** or investment advice.

## Install

```bash
npm install @konstantinbozukov/check-before-pay
```

MCP: `npx @konstantinbozukov/check-before-pay check-before-pay-mcp` — tool name `check_before_you_pay`.

Copy this `SKILL.md` into your agent’s skills directory or reference this path in the repo.