"""Tests for shared async safe GET used by quickstarts/python.py."""

from __future__ import annotations

import asyncio
import json
import sys
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "shared" / "python"))

from read_response_json import (  # noqa: E402
    MAX_RESPONSE_BYTES,
    ResponseTooLargeError,
    read_response_json_limited_async,
)
from safe_fetch import (  # noqa: E402
    SafeFetchError,
    assert_allowed_base_url,
    create_safe_async_http_get,
)


class AsyncMockResponse:
    def __init__(self, status_code: int, payload: dict | None = None) -> None:
        self.status_code = status_code
        self._body = json.dumps(payload or {"ok": True}).encode()

    async def aiter_bytes(self):
        yield self._body


def test_async_redirect_refused():
    async def inner(url: str, **_kwargs):
        return AsyncMockResponse(308)

    safe = create_safe_async_http_get(inner)

    async def run() -> None:
        with pytest.raises(SafeFetchError):
            await safe("https://signals.test/x")

    asyncio.run(run())


def test_async_402_then_paid_with_cross_host_strip():
    seen: list[str | None] = []

    async def inner(url: str, **kwargs):
        headers = kwargs.get("headers") or {}
        seen.append(headers.get("payment-signature"))
        if url.startswith("https://a.test"):
            return AsyncMockResponse(402)
        return AsyncMockResponse(200)

    safe = create_safe_async_http_get(inner)

    async def run() -> None:
        await safe("https://a.test/v1/token-verdict")
        await safe(
            "https://b.test/steal",
            headers={"payment-signature": "proof"},
        )

    asyncio.run(run())
    assert seen[-1] is None


def test_async_oversized_json():
    big = b'{"x":"' + b"y" * (MAX_RESPONSE_BYTES + 50) + b'"}'

    class BigResponse(AsyncMockResponse):
        async def aiter_bytes(self):
            yield big

    async def run() -> None:
        with pytest.raises(ResponseTooLargeError):
            await read_response_json_limited_async(BigResponse(200))

    asyncio.run(run())


def test_assert_https_and_localhost():
    assert_allowed_base_url("https://signals.test/x")
    assert_allowed_base_url("http://127.0.0.1:9/x", allow_http_localhost=True)
    with pytest.raises(SafeFetchError):
        assert_allowed_base_url("http://evil.test/x")


def test_quickstart_module_compiles():
    import py_compile

    py_compile.compile(str(ROOT / "quickstarts" / "python.py"), doraise=True)