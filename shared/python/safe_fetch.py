"""Shared x402-safe HTTP helpers for Python buyer clients."""

from __future__ import annotations

import inspect
from typing import Any, Awaitable, Callable
from urllib.parse import urlparse

PAYMENT_HEADER_NAMES = ("payment-signature", "x-payment")
SAFE_HTTP_MARKER = "_edge_signals_safe_http"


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


def _unwrap_callable(http_callable: Callable[..., Any]) -> Callable[..., Any]:
    return getattr(http_callable, "__func__", http_callable)


def _http_client_redirect_profile(http_callable: Callable[..., Any]) -> str:
    bound_self = getattr(http_callable, "__self__", None)
    if bound_self is not None:
        cls = type(bound_self)
        mod = getattr(cls, "__module__", "") or ""
        name = cls.__name__
        if name == "Session" and mod.startswith("requests"):
            return "requests"
        if name in ("Client", "AsyncClient") and mod.startswith("httpx"):
            return "httpx"

    func = _unwrap_callable(http_callable)
    try:
        sig = inspect.signature(func)
    except (TypeError, ValueError):
        return "unknown"

    params = sig.parameters
    named_follow = "follow_redirects" in params
    named_allow = "allow_redirects" in params
    has_varkw = any(p.kind == inspect.Parameter.VAR_KEYWORD for p in params.values())

    if named_allow and not named_follow:
        return "requests"
    if named_follow and not named_allow:
        return "httpx"
    if named_follow and named_allow:
        return "both"
    if has_varkw:
        return "unknown"
    return "minimal"


def _redirect_kwarg_attempts(profile: str) -> list[dict[str, bool]]:
    if profile == "requests":
        return [{"allow_redirects": False}]
    if profile == "httpx":
        return [{"follow_redirects": False}]
    if profile == "both":
        return [
            {"follow_redirects": False, "allow_redirects": False},
            {"allow_redirects": False},
        ]
    if profile == "minimal":
        return []
    return [{"follow_redirects": False}, {"allow_redirects": False}]


def _prepare_request_kwargs(
    url: str,
    kwargs: dict[str, Any],
    state: _PaymentHostState,
    http_callable: Callable[..., Any],
    *,
    allow_http_localhost: bool,
) -> tuple[dict[str, Any], list[dict[str, bool]]]:
    assert_allowed_base_url(url, allow_http_localhost=allow_http_localhost)

    host = urlparse(url).hostname
    call_kw = dict(kwargs)
    headers = dict(call_kw.pop("headers", None) or {})

    if _has_payment_headers(headers):
        if state.host is None:
            state.host = host
        elif host != state.host:
            headers = _strip_payment_headers(headers)

    if headers:
        call_kw["headers"] = headers

    redirect_attempts = _redirect_kwarg_attempts(
        _http_client_redirect_profile(http_callable),
    )
    return call_kw, redirect_attempts


def _call_http(
    http_callable: Callable[..., Any],
    url: str,
    base_kwargs: dict[str, Any],
    redirect_attempts: list[dict[str, bool]],
    *args: Any,
) -> Any:
    if not redirect_attempts:
        return http_callable(url, *args, **base_kwargs)

    last_error: TypeError | None = None
    for redirect_kw in redirect_attempts:
        merged = {**base_kwargs, **redirect_kw}
        try:
            return http_callable(url, *args, **merged)
        except TypeError as exc:
            last_error = exc
    if last_error is not None:
        raise last_error
    return http_callable(url, *args, **base_kwargs)


def _finalize_response(response: Any, url: str, state: _PaymentHostState) -> Any:
    status = getattr(response, "status_code", None)
    if status is not None and 300 <= status < 400:
        raise SafeFetchError(
            f"HTTP {status} redirect refused (x402 paid calls must not follow redirects)",
        )

    if status == 402:
        state.host = urlparse(url).hostname

    return response


async def _finalize_awaitable(
    awaitable: Awaitable[Any],
    url: str,
    state: _PaymentHostState,
) -> Any:
    response = await awaitable
    return _finalize_response(response, url, state)


def is_async_http_callable(http_callable: Callable[..., Any]) -> bool:
    """True for coroutine functions and httpx.AsyncClient `.get` / `.post` bound methods."""

    if getattr(http_callable, SAFE_HTTP_MARKER, False):
        return inspect.iscoroutinefunction(http_callable)

    if inspect.iscoroutinefunction(http_callable):
        return True

    underlying = _unwrap_callable(http_callable)
    if inspect.iscoroutinefunction(underlying):
        return True

    bound_self = getattr(http_callable, "__self__", None)
    if bound_self is not None:
        cls = type(bound_self)
        module = getattr(cls, "__module__", "") or ""
        if cls.__name__ == "AsyncClient" and module.startswith("httpx"):
            return True

    return False


def _mark_safe_http(wrapper: Callable[..., Any]) -> Callable[..., Any]:
    setattr(wrapper, SAFE_HTTP_MARKER, True)
    return wrapper


def harden_http_get(
    http_get: Callable[..., Any],
    *,
    allow_http_localhost: bool = False,
    harden_http: bool = True,
) -> Callable[..., Any]:
    """Apply safe GET wrapping; auto-select async vs sync based on the callable."""

    if not harden_http:
        return http_get
    if getattr(http_get, SAFE_HTTP_MARKER, False):
        return http_get
    if is_async_http_callable(http_get):
        return create_safe_async_http_get(http_get, allow_http_localhost=allow_http_localhost)
    return create_safe_http_get(http_get, allow_http_localhost=allow_http_localhost)


def harden_http_post(
    http_post: Callable[..., Any],
    *,
    allow_http_localhost: bool = False,
    harden_http: bool = True,
) -> Callable[..., Any]:
    """Apply safe POST wrapping; auto-select async vs sync based on the callable."""

    if not harden_http:
        return http_post
    if getattr(http_post, SAFE_HTTP_MARKER, False):
        return http_post
    if is_async_http_callable(http_post):
        return create_safe_async_http_post(http_post, allow_http_localhost=allow_http_localhost)
    return create_safe_http_post(http_post, allow_http_localhost=allow_http_localhost)


async def _invoke_get(
    http_get: Callable[..., Any],
    url: str,
    base_kwargs: dict[str, Any],
    redirect_attempts: list[dict[str, bool]],
    *args: Any,
) -> Any:
    result = _call_http(http_get, url, base_kwargs, redirect_attempts, *args)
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
        base_kwargs, redirect_attempts = _prepare_request_kwargs(
            url, kwargs, state, http_get, allow_http_localhost=allow_http_localhost,
        )
        result = _call_http(http_get, url, base_kwargs, redirect_attempts, *args)
        if inspect.isawaitable(result):
            return _finalize_awaitable(result, url, state)
        return _finalize_response(result, url, state)

    return _mark_safe_http(safe_get)


def create_safe_async_http_get(
    http_get: Callable[..., Awaitable[Any] | Any],
    *,
    allow_http_localhost: bool = False,
) -> Callable[..., Awaitable[Any]]:
    """Wrap async GET (e.g. httpx / x402HttpxClient `.get`): same hardening as sync."""

    state = _PaymentHostState()

    async def safe_get(url: str, *args: Any, **kwargs: Any) -> Any:
        base_kwargs, redirect_attempts = _prepare_request_kwargs(
            url, kwargs, state, http_get, allow_http_localhost=allow_http_localhost,
        )
        response = await _invoke_get(http_get, url, base_kwargs, redirect_attempts, *args)
        return _finalize_response(response, url, state)

    return _mark_safe_http(safe_get)


async def _invoke_post(
    http_post: Callable[..., Any],
    url: str,
    base_kwargs: dict[str, Any],
    redirect_attempts: list[dict[str, bool]],
    *args: Any,
) -> Any:
    result = _call_http(http_post, url, base_kwargs, redirect_attempts, *args)
    if inspect.isawaitable(result):
        return await result
    return result


def create_safe_http_post(
    http_post: Callable[..., Any],
    *,
    allow_http_localhost: bool = False,
) -> Callable[..., Any]:
    """Wrap sync POST callables: same hardening as create_safe_http_get."""

    state = _PaymentHostState()

    def safe_post(url: str, *args: Any, **kwargs: Any) -> Any:
        base_kwargs, redirect_attempts = _prepare_request_kwargs(
            url, kwargs, state, http_post, allow_http_localhost=allow_http_localhost,
        )
        result = _call_http(http_post, url, base_kwargs, redirect_attempts, *args)
        if inspect.isawaitable(result):
            return _finalize_awaitable(result, url, state)
        return _finalize_response(result, url, state)

    return _mark_safe_http(safe_post)


def create_safe_async_http_post(
    http_post: Callable[..., Awaitable[Any] | Any],
    *,
    allow_http_localhost: bool = False,
) -> Callable[..., Awaitable[Any]]:
    """Wrap async POST (e.g. x402HttpxClient `.post`): same hardening as sync."""

    state = _PaymentHostState()

    async def safe_post(url: str, *args: Any, **kwargs: Any) -> Any:
        base_kwargs, redirect_attempts = _prepare_request_kwargs(
            url, kwargs, state, http_post, allow_http_localhost=allow_http_localhost,
        )
        response = await _invoke_post(http_post, url, base_kwargs, redirect_attempts, *args)
        return _finalize_response(response, url, state)

    return _mark_safe_http(safe_post)