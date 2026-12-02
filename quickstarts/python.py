"""Token Verdict — set X402_PAYER_PRIVATE_KEY (Base USDC). Never commit keys."""
import asyncio
import os
import sys
from pathlib import Path

from eth_account import Account

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "shared" / "python"))
from safe_fetch import assert_allowed_base_url  # noqa: E402
from x402 import x402Client
from x402.http.clients import x402HttpxClient
from x402.mechanisms.evm.exact.register import register_exact_evm_client

TOKEN = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913"
URL = f"https://signals.edge.report/v1/token-verdict?token={TOKEN}&chain=base"

async def main() -> None:
    pk = os.environ.get("X402_PAYER_PRIVATE_KEY") or os.environ.get("EDGE_SIGNALS_PAYER_PRIVATE_KEY")
    if not pk:
        raise SystemExit("Set X402_PAYER_PRIVATE_KEY")
    client = register_exact_evm_client(x402Client(), signer=Account.from_key(pk))
    assert_allowed_base_url(URL)
    async with x402HttpxClient(client) as http:
        response = await http.get(URL, follow_redirects=False)
        print(response.json())

asyncio.run(main())