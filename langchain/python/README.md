# edge-signals-langchain

LangChain `StructuredTool` factories and x402 HTTP clients for [Edge Signals](https://signals.edge.report) and [Pathmint](https://pathmint.edge.report) on Base (USDC).

## Paid tools (x402 on Base)

| Factory | Endpoint | Typical price |
| --- | --- | --- |
| `create_token_verdict_tool` | `GET /v1/token-verdict` | ~$0.01 (from HTTP 402) |
| `create_trade_preflight_tool` | `GET /v1/trade/preflight` | ~$0.05 |
| `create_gas_multi_tool` | `GET /v1/gas/multi` | ~$0.003 |
| `create_token_history_tool` | `GET /v1/token/history` | ~$0.003 |
| `create_seller_vet_tool` | Pathmint `GET /v1/seller/vet` | ~$0.08 |
| `create_token_verdict_batch_tool` | `GET /v1/token-verdict/batch` | ~$0.16 |
| `create_pay_clearance_compile_tool` | Pathmint `POST /v1/paths/x402-pay-clearance/compile` | ~$0.25 |
| `create_live_seller_compile_tool` | Pathmint `POST /v1/paths/x402-live-seller/compile` | ~$0.35 |
| `create_merchant_truth_compile_tool` | Pathmint `POST /v1/paths/x402-merchant-truth/compile` | ~$0.55 |

`fetch_*` and `build_*_url` functions are exported for custom agents. Wire `http_get` / `http_post` with a payment-enabled httpx client in production; tests mock HTTP. Use `ref=edge-signals-kits` on URLs as in [quickstarts](https://github.com/konstantinbozukov/edge-signals-kits/tree/main/quickstarts).

```bash
pip install -e ".[dev]"
pytest
```