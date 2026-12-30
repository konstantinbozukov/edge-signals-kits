"""Shared x402-safe HTTP helpers for Python buyer clients."""

from __future__ import annotations

import inspect
from typing import Any, Awaitable, Callable
from urllib.parse import urlparse

PAYMENT_HEADER_NAMES = ("payment-signature", "x-payment")


class SafeFetchError(RuntimeError):
    """Refused redirect, scheme, or cross-host payment header."""


def _is_localhost(hostname: str | None) -> bool:
    return hostname in ("localhost", "127.0.0.1", "::1")


def assert_allowed_base_url(url: str, *, allow_http_localhost: bool = False) -> None:
    parsed = urlparse(url)
    if parsed.scheme == "https":
        return
    if allow_http_localhost and parsed.scheme == "http" and _is_localhost(parsed.hostname):
        return
    raise SafeFetchError(f"Refused non-HTTPS URL for paid Edge Signals calls: {url}")


def _strip_payment_headers(headers: dict[str, str]) -> dict[str, str]:
    out = dict(headers)
    for name in list(out):
        if name.lower() in PAYMENT_HEADER_NAMES:
            del out[name]
    return out


def _has_payment_headers(headers: dict[str, str]) -> bool:
    lower = {k.lower() for k in headers}
    return any(name in lower for name in PAYMENT_HEADER_NAMES)


class _PaymentHostState:
    host: str | None = None


def _prepare_get_kwargs(
    url: str,
    kwargs: dict[str, Any],
    state: _PaymentHostState,
    *,
    allow_http_localhost: bool,
) -> dict[str, Any]:
    assert_allowed_base_url(url, allow_http_localhost=allow_http_localhost)

    host = urlparse(url).hostname
    call_kw = dict(kwargs)
    headers = dict(call_kw.pop("headers", None) or {})

    if _has_payment_headers(headers):
        if state.host is None:
            state.host = host
        elif host != state.host:
            headers = _strip_payment_headers(headers)

    redirect_kwargs = {"follow_redirects": False, "allow_redirects": False}
    call_kwargs = {**call_kw, **redirect_kwargs}
    if headers:
        call_kwargs["headers"] = headers
    return call_kwargs


def _finalize_response(response: Any, url: str, state: _PaymentHostState) -> Any:
    status = getattr(response, "status_code", None)
    if status is not None and 300 <= status < 400:
        raise SafeFetchError(
            f"HTTP {status} redirect refused (x402 paid calls must not follow redirects)",
        )

    if status == 402:
        state.host = urlparse(url).hostname

    return response


async def _invoke_get(
    http_get: Callable[..., Any],
    url: str,
    call_kwargs: dict[str, Any],
    fallback_kwargs: dict[str, Any],
    *args: Any,
) -> Any:
    try:
        result = http_get(url, *args, **call_kwargs)
    except TypeError:
        result = http_get(url, *args, **fallback_kwargs)

    if inspect.isawaitable(result):
        return await result
    return result


def create_safe_http_get(
    http_get: Callable[..., Any],
    *,
    allow_http_localhost: bool = False,
) -> Callable[..., Any]:
    """Wrap sync GET callables: no redirects, HTTPS-only, safe payment headers."""

    state = _PaymentHostState()

    def safe_get(url: str, *args: Any, **kwargs: Any) -> Any:
        call_kwargs = _prepare_get_kwargs(url, kwargs, state, allow_http_localhost=allow_http_localhost)
        fallback_kwargs = {k: v for k, v in call_kwargs.items() if k not in ("follow_redirects", "allow_redirects")}
        try:
            response = http_get(url, *args, **call_kwargs)
        except TypeError:
            response = http_get(url, *args, **fallback_kwargs)
        if inspect.isawaitable(response):
            raise TypeError("use create_safe_async_http_get for async http_get")
        return _finalize_response(response, url, state)

    return safe_get


def create_safe_async_http_get(
    http_get: Callable[..., Awaitable[Any] | Any],
    *,
    allow_http_localhost: bool = False,
) -> Callable[..., Awaitable[Any]]:
    """Wrap async GET (e.g. httpx / x402HttpxClient `.get`): same hardening as sync."""

    state = _PaymentHostState()

    async def safe_get(url: str, *args: Any, **kwargs: Any) -> Any:
        call_kwargs = _prepare_get_kwargs(url, kwargs, state, allow_http_localhost=allow_http_localhost)
        fallback_kwargs = {k: v for k, v in call_kwargs.items() if k not in ("follow_redirects", "allow_redirects")}
        response = await _invoke_get(http_get, url, call_kwargs, fallback_kwargs, *args)
        return _finalize_response(response, url, state)

    return safe_get


def _invoke_post(
    http_post: Callable[..., Any],
    url: str,
    call_kwargs: dict[str, Any],
    fallback_kwargs: dict[str, Any],
    *args: Any,
) -> Any:
    try:
        result = http_post(url, *args, **call_kwargs)
    except TypeError:
        result = http_post(url, *args, **fallback_kwargs)

    if inspect.isawaitable(result):
        return result
    return result


def create_safe_http_post(
    http_post: Callable[..., Any],
    *,
    allow_http_localhost: bool = False,
) -> Callable[..., Any]:
    """Wrap sync POST callables: same hardening as create_safe_http_get."""

    state = _PaymentHostState()

    def safe_post(url: str, *args: Any, **kwargs: Any) -> Any:
        call_kwargs = _prepare_get_kwargs(url, kwargs, state, allow_http_localhost=allow_http_localhost)
        fallback_kwargs = {k: v for k, v in call_kwargs.items() if k not in ("follow_redirects", "allow_redirects")}
        try:
            response = http_post(url, *args, **call_kwargs)
        except TypeError:
            response = http_post(url, *args, **fallback_kwargs)
        if inspect.isawaitable(response):
            raise TypeError("use create_safe_async_http_post for async http_post")
        return _finalize_response(response, url, state)

    return safe_post


def create_safe_async_http_post(
    http_post: Callable[..., Awaitable[Any] | Any],
    *,
    allow_http_localhost: bool = False,
) -> Callable[..., Awaitable[Any]]:
    """Wrap async POST (e.g. x402HttpxClient `.post`): same hardening as sync."""

    state = _PaymentHostState()

    async def safe_post(url: str, *args: Any, **kwargs: Any) -> Any:
        call_kwargs = _prepare_get_kwargs(url, kwargs, state, allow_http_localhost=allow_http_localhost)
        fallback_kwargs = {k: v for k, v in call_kwargs.items() if k not in ("follow_redirects", "allow_redirects")}
        response = await _invoke_post(http_post, url, call_kwargs, fallback_kwargs, *args)
        return _finalize_response(response, url, state)

    return safe_post