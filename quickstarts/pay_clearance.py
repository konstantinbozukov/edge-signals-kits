"""Pathmint pay-clearance compile (~$0.25) — set X402_PAYER_PRIVATE_KEY. Never commit keys."""
import asyncio
import os
import sys
from pathlib import Path

from eth_account import Account

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "shared" / "python"))
from read_response_json import read_response_json_limited_async  # noqa: E402
from safe_fetch import create_safe_async_http_post  # noqa: E402
from x402 import x402Client
from x402.http.clients import x402HttpxClient
from x402.mechanisms.evm.exact.register import register_exact_evm_client

URL = "https://pathmint.edge.report/v1/paths/x402-pay-clearance/compile?ref=edge-signals-kits"
BODY = {
    "payTo": "0xE2520f1497ee47645072a6214304807BC3340D58",
    "amountUsd": 5,
}


async def main() -> None:
    pk = os.environ.get("X402_PAYER_PRIVATE_KEY") or os.environ.get(
        "EDGE_SIGNALS_PAYER_PRIVATE_KEY"
    )
    if not pk:
        raise SystemExit("Set X402_PAYER_PRIVATE_KEY")
    client = register_exact_evm_client(x402Client(), signer=Account.from_key(pk))
    async with x402HttpxClient(client) as http:
        safe_post = create_safe_async_http_post(http.post)
        response = await safe_post(URL, json=BODY)
        print(await read_response_json_limited_async(response))


if __name__ == "__main__":
    asyncio.run(main())