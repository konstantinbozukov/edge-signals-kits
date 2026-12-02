import asyncio
import json

import pytest

from edge_signals_langchain.read_response_json import (
    MAX_RESPONSE_BYTES,
    ResponseTooLargeError,
    read_response_json_limited,
)
from edge_signals_langchain.safe_fetch import (
    SafeFetchError,
    assert_allowed_base_url,
    create_safe_async_http_get,
    create_safe_http_get,
)
from edge_signals_langchain import fetch_token_verdict

SAMPLE = {
    "grade": "A",
    "band": "SAFE",
    "score": 90,
    "reasons": ["ok"],
    "disclaimer": "NFA",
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


def test_assert_https_required():
    assert_allowed_base_url("https://signals.test/x")
    with pytest.raises(SafeFetchError):
        assert_allowed_base_url("http://signals.test/x")
    assert_allowed_base_url("http://127.0.0.1:9/x", allow_http_localhost=True)


def test_redirect_refused():
    calls = {"n": 0}

    def inner(url: str, **_kwargs):
        calls["n"] += 1
        return MockResponse(302)

    safe = create_safe_http_get(inner)
    with pytest.raises(SafeFetchError):
        safe("https://signals.test/x")


def test_402_then_paid_200():
    attempt = {"n": 0}

    def inner(url: str, **kwargs):
        attempt["n"] += 1
        headers = kwargs.get("headers") or {}
        if attempt["n"] == 1:
            return MockResponse(402)
        assert headers.get("payment-signature") == "proof"
        return MockResponse(200)

    safe = create_safe_http_get(inner)
    first = safe("https://signals.test/v1/token-verdict")
    assert first.status_code == 402
    second = safe(
        "https://signals.test/v1/token-verdict",
        headers={"payment-signature": "proof"},
    )
    assert second.status_code == 200


def test_cross_host_strips_payment_header():
    seen: list[str | None] = []

    def inner(url: str, **kwargs):
        headers = kwargs.get("headers") or {}
        seen.append(headers.get("payment-signature"))
        if url.startswith("https://a.test"):
            return MockResponse(402)
        return MockResponse(200)

    safe = create_safe_http_get(inner)
    safe("https://a.test/v1/token-verdict")
    safe(
        "https://b.test/steal",
        headers={"payment-signature": "proof"},
    )
    assert seen[-1] is None


def test_oversized_body():
    class BigResponse(MockResponse):
        def iter_bytes(self):
            chunk = b"x" * (MAX_RESPONSE_BYTES + 1)
            yield chunk

    with pytest.raises(ResponseTooLargeError):
        read_response_json_limited(BigResponse(200))


def test_async_safe_get_refuses_redirect():
    async def inner(url: str, **_kwargs):
        return MockResponse(302)

    safe = create_safe_async_http_get(inner)

    async def run() -> None:
        with pytest.raises(SafeFetchError):
            await safe("https://signals.test/x")

    asyncio.run(run())


def test_fetch_token_verdict_mock_path():
    verdict = fetch_token_verdict(
        "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913",
        http_get=lambda _url: MockResponse(200),
        base_url="https://signals.test",
    )
    assert verdict.band == "SAFE"