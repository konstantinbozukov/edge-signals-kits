# Quickstarts — Token Verdict (x402)

Set **`X402_PAYER_PRIVATE_KEY`** to a Base wallet funded with USDC. Never hardcode or commit keys.

| File | Runtime |
| --- | --- |
| `node.mjs` | Node 20+ with `@x402/fetch` + `@x402/evm` |
| `python.py` | Python 3.11+ with `x402` + `httpx` |
| `trade_preflight.mjs` / `trade_preflight.py` | Paid trade preflight (~$0.05) |
| `seller_vet.mjs` / `seller_vet.py` | Paid Pathmint seller vet (~$0.08) |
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