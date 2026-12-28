# Quickstarts — Token Verdict (x402)

Set **`X402_PAYER_PRIVATE_KEY`** to a Base wallet funded with USDC. Never hardcode or commit keys.

| File | Runtime |
| --- | --- |
| `node.mjs` | Node 20+ with `@x402/fetch` + `@x402/evm` |
| `python.py` | Python 3.11+ with `x402` + `httpx` |
| `trade_preflight.mjs` / `trade_preflight.py` | Paid trade preflight (~$0.05) |
| `seller_vet.mjs` / `seller_vet.py` | Paid Pathmint seller vet (~$0.08) |
| `token_verdict_batch.mjs` / `token_verdict_batch.py` | Paid batch token verdict (~$0.16) |
| `pay_clearance.mjs` / `pay_clearance.py` | Pathmint pay-clearance compile (~$0.25) |
| `live_seller.mjs` / `live_seller.py` | Pathmint live-seller compile (~$0.35) |
| `merchant_truth.mjs` / `merchant_truth.py` | Pathmint merchant-truth compile (~$0.55) |
| `curl.sh` | Unpaid probe (expect HTTP 402); use Node/Python or AgentCash for paid JSON |

Paid URL shape: `GET https://signals.edge.report/v1/token-verdict?token=<0x…>&chain=base`

## Trade preflight & seller vet (with kit ref)

Examples below append `ref=edge-signals-kits` for attribution; omit it in production if you prefer.

```text
GET https://signals.edge.report/v1/trade/preflight?token=0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913&chain=base&ref=edge-signals-kits
GET https://pathmint.edge.report/v1/seller/vet?url=https%3A%2F%2Fsignals.edge.report%2Fv1%2Ftoken-verdict&ref=edge-signals-kits
```

Other new Edge Signals endpoints (also x402 on Base):

- `GET /v1/gas/multi` (~$0.003) — optional `chains=base,ethereum,arbitrum,optimism`
- `GET /v1/token/history` (~$0.003) — optional `id` and `hours` (1–168)
- `GET /v1/token-verdict/batch?tokens=0x…,0x…&chain=base` (~$0.16) — 2–20 ERC-20 contracts

Pathmint compiles (POST JSON, x402 on Base):

```text
POST https://pathmint.edge.report/v1/paths/x402-pay-clearance/compile?ref=edge-signals-kits
POST https://pathmint.edge.report/v1/paths/x402-live-seller/compile?ref=edge-signals-kits
POST https://pathmint.edge.report/v1/paths/x402-merchant-truth/compile?ref=edge-signals-kits
```