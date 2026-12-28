"""Token verdict batch (~$0.16) — set X402_PAYER_PRIVATE_KEY. Never commit keys."""
import asyncio
import os
import sys
from pathlib import Path

from eth_account import Account

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "shared" / "python"))
from read_response_json import read_response_json_limited_async  # noqa: E402
from safe_fetch import create_safe_async_http_get  # noqa: E402
from x402 import x402Client
from x402.http.clients import x402HttpxClient
from x402.mechanisms.evm.exact.register import register_exact_evm_client

T1 = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913"
T2 = "0x4200000000000000000000000000000000000006"
URL = (
    "https://signals.edge.report/v1/token-verdict/batch"
    f"?tokens={T1},{T2}&chain=base&ref=edge-signals-kits"
)


async def main() -> None:
    pk = os.environ.get("X402_PAYER_PRIVATE_KEY") or os.environ.get(
        "EDGE_SIGNALS_PAYER_PRIVATE_KEY"
    )
    if not pk:
        raise SystemExit("Set X402_PAYER_PRIVATE_KEY")
    client = register_exact_evm_client(x402Client(), signer=Account.from_key(pk))
    async with x402HttpxClient(client) as http:
        safe_get = create_safe_async_http_get(http.get)
        response = await safe_get(URL)
        print(await read_response_json_limited_async(response))


if __name__ == "__main__":
    asyncio.run(main())