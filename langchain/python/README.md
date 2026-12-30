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

`fetch_*` / `afetch_*` and `build_*_url` functions are exported for custom agents. Pass a payment-enabled client’s `.get` / `.post` directly — the library auto-wraps async httpx (and sync clients) with safe payment/redirect hardening. You can still call `create_safe_async_http_get` / `create_safe_async_http_post` yourself; pre-wrapped callables are not double-wrapped. Use `ref=edge-signals-kits` on URLs as in [quickstarts](https://github.com/konstantinbozukov/edge-signals-kits/tree/main/quickstarts).

**Sync vs async callers:** `fetch_*` and `tool.invoke` are synchronous. They work under `asyncio.run` when no loop is running yet (see the httpx example). If you call them from inside an **already running** event loop (for example from `async def main()`), the library runs the HTTP work on a background thread and **blocks the loop until that call returns**. Prefer `await afetch_*` or `await tool.ainvoke` in async agents and coroutines so the loop stays responsive.

### x402 async httpx (typical agent)

```python
import asyncio
import os

from eth_account import Account
from x402 import x402Client
from x402.http.clients import x402HttpxClient
from x402.mechanisms.evm.exact.register import register_exact_evm_client

from edge_signals_langchain import create_token_verdict_tool, fetch_token_verdict

TOKEN = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913"


async def main() -> None:
    pk = os.environ["X402_PAYER_PRIVATE_KEY"]
    client = register_exact_evm_client(x402Client(), signer=Account.from_key(pk))
    async with x402HttpxClient(client) as http:
        tool = create_token_verdict_tool(http.get)
        print(tool.invoke({"token": TOKEN}))
        verdict = fetch_token_verdict(TOKEN, http_get=http.get)
        print(verdict.band)


asyncio.run(main())
```

### x402 sync requests

```python
import os

import requests
from eth_account import Account
from x402 import x402ClientSync
from x402.http.clients.requests import wrapRequestsWithPayment
from x402.mechanisms.evm.exact.register import register_exact_evm_client

from edge_signals_langchain import create_trade_preflight_tool

pk = os.environ["X402_PAYER_PRIVATE_KEY"]
client = register_exact_evm_client(x402ClientSync(), signer=Account.from_key(pk))
session = wrapRequestsWithPayment(requests.Session(), client)

tool = create_trade_preflight_tool(session.get)
print(tool.invoke({"token": "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913"}))
```

Never commit private keys. Tests mock HTTP without x402.

```bash
pip install -e ".[dev]"
pytest
```

Pack / paid round-trip (wheel, fake shop, README blocks): `scripts/test_pack.sh`.