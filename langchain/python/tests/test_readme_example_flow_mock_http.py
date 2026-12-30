"""README example control flow with mocked HTTP (not paid x402).

Paid README snippets against the fake shop run in ``scripts/test_pack.sh`` via
``pack_readme_blocks.py``. These unit tests only assert that the same async/sync
shapes (invoke, fetch, ainvoke) work without blocking the loop incorrectly.
"""

from __future__ import annotations

import asyncio
import json
import os

import pytest

from edge_signals_langchain import create_token_verdict_tool, create_trade_preflight_tool, fetch_token_verdict

TOKEN = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913"

SAMPLE = {
    "grade": "A",
    "band": "SAFE",
    "score": 90,
    "reasons": ["ok"],
    "disclaimer": "NFA",
}

TRADE_SAMPLE = {
    "preflight_verdict": "GO",
    "verdict": "GO",
}


class MockResponse:
    def __init__(self, status_code: int, payload: dict | None = None) -> None:
        self.status_code = status_code
        self._payload = payload or SAMPLE
        self.content = json.dumps(self._payload).encode()

    def json(self):
        return self._payload

    def iter_bytes(self):
        yield self.content

    async def aiter_bytes(self):
        yield self.content


@pytest.fixture
def readme_env(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("X402_PAYER_PRIVATE_KEY", "0x" + "11" * 32)


def test_readme_async_httpx_example_flow_mock_http(readme_env: None) -> None:
    """Same structure as README async httpx block; HTTP is mocked."""

    class MockHttp:
        async def get(self, url: str, **kwargs):
            return MockResponse(200)

    async def main() -> None:
        pk = os.environ["X402_PAYER_PRIVATE_KEY"]
        assert pk
        http = MockHttp()
        async with _AsyncContext(http):
            tool = create_token_verdict_tool(http.get)
            out = tool.invoke({"token": TOKEN})
            assert '"band":"SAFE"' in out.replace(" ", "")
            verdict = fetch_token_verdict(
                TOKEN,
                http_get=http.get,
                base_url="https://signals.test",
            )
            assert verdict.band == "SAFE"
            aout = await tool.ainvoke({"token": TOKEN})
            assert '"band":"SAFE"' in aout.replace(" ", "")

    asyncio.run(main())


class _AsyncContext:
    def __init__(self, http: object) -> None:
        self._http = http

    async def __aenter__(self) -> object:
        return self._http

    async def __aexit__(self, *args: object) -> None:
        return None


def test_readme_sync_requests_example_flow_mock_http(readme_env: None) -> None:
    """Same structure as README sync requests block; HTTP is mocked."""

    class MockSession:
        def get(self, url: str, **kwargs):
            return MockResponse(200, TRADE_SAMPLE)

    pk = os.environ["X402_PAYER_PRIVATE_KEY"]
    assert pk
    session = MockSession()
    tool = create_trade_preflight_tool(session.get)
    out = tool.invoke({"token": TOKEN})
    assert "preflight_verdict" in out