import asyncio
import inspect
import json

import pytest

from edge_signals_langchain.read_response_json import (
    MAX_RESPONSE_BYTES,
    ResponseTooLargeError,
    read_response_json_limited,
)
from edge_signals_langchain.safe_fetch import (
    SAFE_HTTP_MARKER,
    SafeFetchError,
    assert_allowed_base_url,
    create_safe_async_http_get,
    create_safe_http_get,
    harden_http_get,
    is_async_http_callable,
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


class _AsyncHttpxLike:
    async def get(self, url: str, **_kwargs):
        return MockResponse(200)


def test_is_async_http_callable_detects_async_client_get():
    client = _AsyncHttpxLike()
    assert is_async_http_callable(client.get) is True


def test_harden_http_get_sync_unchanged():
    calls = {"n": 0}

    def sync_get(url: str, **_kwargs):
        calls["n"] += 1
        return MockResponse(200)

    hardened = harden_http_get(sync_get)
    assert hardened is not sync_get
    assert getattr(hardened, SAFE_HTTP_MARKER, False)
    hardened("https://signals.test/v1/token-verdict")
    assert calls["n"] == 1


def test_harden_http_get_async_wraps():
    async def async_get(url: str, **_kwargs):
        return MockResponse(200)

    hardened = harden_http_get(async_get)
    assert inspect.iscoroutinefunction(hardened)

    async def run():
        return await hardened("https://signals.test/v1/token-verdict")

    asyncio.run(run())


def test_harden_http_get_skips_pre_wrapped():
    async def async_get(url: str, **_kwargs):
        return MockResponse(200)

    wrapped = create_safe_async_http_get(async_get)
    assert getattr(wrapped, SAFE_HTTP_MARKER, False)
    assert harden_http_get(wrapped) is wrapped


def test_fetch_token_verdict_with_raw_async_get():
    class Client:
        async def get(self, url: str, **_kwargs):
            return MockResponse(200)

    client = Client()
    verdict = fetch_token_verdict(
        "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913",
        http_get=client.get,
        base_url="https://signals.test",
    )
    assert verdict.band == "SAFE"


def test_fetch_token_verdict_with_pre_wrapped_safe_get():
    async def async_get(url: str, **_kwargs):
        return MockResponse(200)

    safe = create_safe_async_http_get(async_get)
    verdict = fetch_token_verdict(
        "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913",
        http_get=safe,
        base_url="https://signals.test",
    )
    assert verdict.band == "SAFE"


def test_fetch_inside_running_event_loop():
    class Client:
        async def get(self, url: str, **_kwargs):
            return MockResponse(200)

    async def main() -> None:
        client = Client()
        verdict = fetch_token_verdict(
            "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913",
            http_get=client.get,
            base_url="https://signals.test",
        )
        assert verdict.band == "SAFE"

    asyncio.run(main())


class _RequestsStyleGet:
    """Mimics requests.Session.get redirect + kwarg behavior."""

    def __init__(self) -> None:
        self.calls: list[tuple[str, dict]] = []

    def get(self, url: str, **kwargs):
        if "follow_redirects" in kwargs:
            raise TypeError(
                "Session.request() got an unexpected keyword argument 'follow_redirects'",
            )
        self.calls.append((url, dict(kwargs)))
        allow = kwargs.get("allow_redirects", True)
        headers = kwargs.get("headers") or {}
        if "https://signals.test" in url and allow:
            if headers.get("payment-signature"):
                return MockResponse(200)
            return MockResponse(302)
        if url.startswith("https://evil.example"):
            return MockResponse(200)
        return MockResponse(302)

def test_requests_client_cross_host_redirect_single_request():
    inner = _RequestsStyleGet()

    class Session:
        def get(self, url: str, **kwargs):
            return inner.get(url, **kwargs)

    safe = create_safe_http_get(Session().get)
    with pytest.raises(SafeFetchError):
        safe(
            "https://signals.test/v1/token-verdict",
            headers={"payment-signature": "proof"},
        )
    assert len(inner.calls) == 1
    assert inner.calls[0][0] == "https://signals.test/v1/token-verdict"
    assert inner.calls[0][1].get("allow_redirects") is False


def test_requests_redirect_loop_bounded():
    class LoopSession:
        calls = 0

        def get(self, url: str, **kwargs):
            if "follow_redirects" in kwargs:
                raise TypeError("unexpected follow_redirects")
            type(self).calls += 1
            if kwargs.get("allow_redirects", True):
                return MockResponse(302)
            return MockResponse(302)

    safe = create_safe_http_get(LoopSession().get)
    with pytest.raises(SafeFetchError):
        safe("https://signals.test/x")
    assert LoopSession.calls == 1


class _HttpxStyleGet:
    calls: list[tuple[str, dict]] = []

    def get(self, url: str, **kwargs):
        if "allow_redirects" in kwargs:
            raise TypeError("AsyncClient.get() got an unexpected keyword argument 'allow_redirects'")
        type(self).calls.append((url, dict(kwargs)))
        if kwargs.get("follow_redirects", True):
            return MockResponse(302)
        return MockResponse(302)


def test_httpx_client_redirect_refused_one_call():
    _HttpxStyleGet.calls = []
    safe = create_safe_http_get(_HttpxStyleGet().get)
    with pytest.raises(SafeFetchError):
        safe(
            "https://signals.test/v1",
            headers={"payment-signature": "proof"},
        )
    assert len(_HttpxStyleGet.calls) == 1
    assert _HttpxStyleGet.calls[0][1].get("follow_redirects") is False
    assert "allow_redirects" not in _HttpxStyleGet.calls[0][1]


def test_lambda_async_get_wrapper():
    async def inner(url: str, **_kwargs):
        return MockResponse(200)

    getter = lambda url, **kwargs: inner(url, **kwargs)  # noqa: E731
    verdict = fetch_token_verdict(
        "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913",
        http_get=getter,
        base_url="https://signals.test",
    )
    assert verdict.band == "SAFE"


def test_async_def_wrapper_forwards_only_httpx_kwargs():
    class Inner:
        async def get(self, url: str, *, follow_redirects: bool = True, **kwargs):
            return MockResponse(200)

    inner = Inner()

    async def get(url: str, **kwargs):
        follow = kwargs.pop("follow_redirects", False)
        kwargs.pop("allow_redirects", None)
        return await inner.get(url, follow_redirects=follow, **kwargs)

    verdict = fetch_token_verdict(
        "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913",
        http_get=get,
        base_url="https://signals.test",
    )
    assert verdict.band == "SAFE"