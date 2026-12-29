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

`fetch_*` and `build_*_url` functions are exported for custom agents. Wire `http_get` with a payment-enabled httpx client in production; tests mock HTTP.

```bash
pip install -e ".[dev]"
pytest
```