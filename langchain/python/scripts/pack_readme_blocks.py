#!/usr/bin/env python3
"""Run README code blocks against the pack fake shop (call from pack_paid_call)."""
from __future__ import annotations

import asyncio
import os
from typing import Any

import httpx
import requests
from eth_account import Account
from httpx import AsyncBaseTransport, Request, Response
from x402 import x402Client, x402ClientSync
from x402.http.clients import x402HttpxClient
from x402.http.clients.httpx import x402AsyncTransport
from x402.http.clients.requests import wrapRequestsWithPayment
from x402.mechanisms.evm.exact.register import register_exact_evm_client

from edge_signals_langchain import create_token_verdict_tool, create_trade_preflight_tool, fetch_token_verdict

TOKEN = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913"


class PackFakeHttpxTransport(AsyncBaseTransport):
    """Routes httpx through the same in-memory fake shop as requests pack tests."""

    def __init__(self, fake_adapter: Any) -> None:
        self._adapter = fake_adapter

    async def handle_async_request(self, request: Request) -> Response:
        prep = requests.Request(
            request.method,
            str(request.url),
            headers=dict(request.headers),
            data=request.content,
        ).prepare()
        resp = self._adapter.send(prep)
        return Response(
            status_code=resp.status_code,
            headers=resp.headers,
            content=resp.content,
            request=request,
        )

    async def aclose(self) -> None:
        return None


def run_readme_sync_requests_example(*, pk: str, fake_adapter: Any) -> None:
    """README block: x402 sync requests."""

    client = register_exact_evm_client(x402ClientSync(), signer=Account.from_key(pk))
    session = requests.Session()
    session.mount("https://", fake_adapter)
    session = wrapRequestsWithPayment(session, client)

    os.environ["X402_PAYER_PRIVATE_KEY"] = pk
    tool = create_trade_preflight_tool(session.get)
    out = tool.invoke({"token": TOKEN})
    assert "preflight_verdict" in out


def run_readme_async_httpx_example(*, pk: str, fake_adapter: Any) -> None:
    """README block: x402 async httpx (x402HttpxClient; fake shop via inner transport)."""

    os.environ["X402_PAYER_PRIVATE_KEY"] = pk
    orig_init = x402HttpxClient.__init__

    def _httpx_client_with_fake(
        self: x402HttpxClient,
        x402_client: Any,
        **kwargs: Any,
    ) -> None:
        inner = PackFakeHttpxTransport(fake_adapter)
        transport = x402AsyncTransport(x402_client, transport=inner)
        httpx.AsyncClient.__init__(self, transport=transport, **kwargs)

    x402HttpxClient.__init__ = _httpx_client_with_fake  # type: ignore[method-assign]
    try:

        async def main() -> None:
            client = register_exact_evm_client(x402Client(), signer=Account.from_key(pk))
            async with x402HttpxClient(client) as http:
                tool = create_token_verdict_tool(http.get)
                invoke_out = tool.invoke({"token": TOKEN})
                assert "SAFE" in invoke_out
                verdict = fetch_token_verdict(TOKEN, http_get=http.get)
                assert verdict.band == "SAFE"
                await tool.ainvoke({"token": TOKEN})

        asyncio.run(main())
    finally:
        x402HttpxClient.__init__ = orig_init  # type: ignore[method-assign]